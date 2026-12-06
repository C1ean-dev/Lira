import { networkInterfaces, type NetworkInterfaceInfo } from 'node:os'
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto'
import type { IncomingMessage } from 'node:http'
import type { ServerOptions as TlsOptions } from 'node:https'
import type { Socket } from 'node:net'
import WebSocket, { WebSocketServer, type RawData, type ServerOptions, type VerifyClientCallbackAsync } from 'ws'
import { isLiraLanAddress } from '../src/p2p/directInvite'
import { RANDOM_HOST_PEER_ID, SIGNALING_PEER_ID } from '../src/p2p/lanProtocol'

const ATTEMPT_WINDOW_MS = 60_000
const MAX_ATTEMPTS_PER_IP = 10
const MAX_BACKOFF_MS = 5 * ATTEMPT_WINDOW_MS
const MAX_TRACKED_IPS = 1024
const OVERFLOW_BUCKETS = 1024
const MAX_TCP_CONNECTIONS = 128
const MAX_TCP_PER_IP = 16
const MAX_WEBSOCKETS = 64
const MAX_WEBSOCKETS_PER_IP = 8
const HANDSHAKE_TIMEOUT_MS = 5_000

export function getLanAddresses(interfaces: Record<string, NetworkInterfaceInfo[] | undefined> = networkInterfaces(), ipv6 = true): string[] {
  return [...new Set(Object.values(interfaces).flatMap(items => (items || []).flatMap(item => {
    if (item.internal) return []
    if (item.family === 'IPv4' && isLiraLanAddress(item.address)) return [item.address]
    // Global unicast and ULA addresses need no interface-specific zone ID.
    // Link-local addresses cannot be used in a portable internet invitation.
    if (ipv6 && item.family === 'IPv6' && isLiraLanAddress(`[${item.address}]`)) return [`[${item.address}]`]
    return []
  })))]
}

type GuestAdmission = { kind: 'guest'; id: string; token: string; target: string; room: string }
type LanAdmission = { kind: 'registration'; id: string; token: string } | GuestAdmission

function classifyLanClient(
  loopback: boolean, request: string | undefined, keyForTarget: (target: string) => string, registrationKey: string,
): LanAdmission | undefined {
  if (!request || request.length > 1024 || !request.startsWith('/peerjs?')) return
  try {
    const { searchParams } = new URL(request, 'https://localhost')
    if (['id', 'token', 'key'].some(key => searchParams.getAll(key).length !== 1) ||
        searchParams.getAll('target').length > 1 || searchParams.get('key') !== 'peerjs') return
    const id = searchParams.get('id') ?? ''
    if (!SIGNALING_PEER_ID.test(id)) return
    const token = /^([a-f0-9]{64})\.[a-zA-Z0-9_-]{1,80}$/.exec(searchParams.get('token') ?? '')
    if (!token) return
    const supplied = Buffer.from(token[1], 'hex')
    const target = searchParams.get('target')
    if (target === null && loopback && timingSafeEqual(supplied, Buffer.from(registrationKey, 'hex'))) {
      return { kind: 'registration', id, token: token[0] }
    }
    const room = target && RANDOM_HOST_PEER_ID.exec(target)?.[1]
    const prefix = `lira-${room}-peer-`
    if (!target || !room || !id.startsWith(prefix) || !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(id.slice(prefix.length)) ||
        !timingSafeEqual(supplied, Buffer.from(keyForTarget(target), 'hex'))) return
    return { kind: 'guest', id, token: token[0], target, room }
  } catch { /* Invalid request or key. */ }
}

type AttemptWindow = {
  attempts: number[]
  blockedUntil: number
  backoff: number
  expiresAt: number
}

type ConnectionCounts = { tcp: number; webSockets: number }

function newAttemptWindow(): AttemptWindow {
  return { attempts: [], blockedUntil: 0, backoff: 0, expiresAt: 0 }
}

export function createAdmissionLimiter() {
  const windows = new Map<string, AttemptWindow>()
  const overflow = new Map<number, AttemptWindow>()
  const overflowKey = randomBytes(16)
  let nextSweep = 0
  return (ip: string, now: number): number => {
    if (now >= nextSweep) {
      for (const [address, window] of windows) if (now >= window.expiresAt) windows.delete(address)
      for (const [bucket, window] of overflow) if (now >= window.expiresAt) overflow.delete(bucket)
      nextSweep = now + ATTEMPT_WINDOW_MS
    }
    let window = windows.get(ip)
    if (window && now >= window.expiresAt) {
      windows.delete(ip)
      window = undefined
    }
    if (!window && (windows.size >= MAX_TRACKED_IPS || overflow.size > 0)) {
      // Keep a live overflow window even when a dedicated IP slot becomes available.
      const bucket = createHmac('sha256', overflowKey).update(ip).digest().readUInt16BE(0) % OVERFLOW_BUCKETS
      const candidate = overflow.get(bucket)
      if (candidate && now < candidate.expiresAt) window = candidate
      else if (windows.size >= MAX_TRACKED_IPS) {
        window = newAttemptWindow()
        overflow.set(bucket, window)
      }
    }
    if (!window) {
      window = newAttemptWindow()
      windows.set(ip, window)
    }
    if (now < window.blockedUntil) return window.blockedUntil - now
    const { attempts } = window
    while (attempts.length && now - attempts[0] >= ATTEMPT_WINDOW_MS) attempts.shift()
    if (attempts.length < MAX_ATTEMPTS_PER_IP) {
      attempts.push(now)
      window.expiresAt = now + ATTEMPT_WINDOW_MS + (window.backoff ? MAX_BACKOFF_MS : 0)
      return 0
    }

    window.backoff = Math.min(MAX_BACKOFF_MS, Math.max(ATTEMPT_WINDOW_MS, 2 * window.backoff))
    window.blockedUntil = now + window.backoff
    window.expiresAt = window.blockedUntil + MAX_BACKOFF_MS
    return window.backoff
  }
}

// Node exposes different socket objects at TCP accept and at the HTTPS upgrade.
function socketKey(socket: Socket): string {
  return JSON.stringify([socket.localAddress, socket.localPort, socket.remoteAddress, socket.remotePort])
}

function createLimitedWebSocketServer(options: ServerOptions, keyForTarget: (target: string) => string, registrationKey: string) {
  const httpServer = options.server
  if (!httpServer) throw new Error('LAN signaling requires an HTTPS server')

  const limitAdmission = createAdmissionLimiter()
  const limitLoopbackAdmission = createAdmissionLimiter()
  const reservedSlots = 1
  const connections = new Map<string, {
    socket: Socket; ip: string; loopback: boolean; counts: ConnectionCounts; deadline: NodeJS.Timeout; admission?: LanAdmission
  }>()
  const activeByIp = new Map<string, ConnectionCounts>()
  const localPeers = new Map<string, { socket: WebSocket; token: string }>()
  const socketsByTarget = new Map<string, Set<WebSocket>>()

  class ScopedSocket extends WebSocket {
    guest?: GuestAdmission

    emit(event: string | symbol, ...args: any[]): boolean {
      if (event === 'message' && this.guest) {
        try {
          const message = JSON.parse((args[0] as RawData).toString())
          if (message.type !== 'HEARTBEAT') {
            if (typeof message.dst !== 'string' || !['OFFER', 'ANSWER', 'CANDIDATE'].includes(message.type)) return false
            const djPrefix = `dj-${this.guest.room}-`
            const roomDj = message.dst.startsWith(djPrefix) && /^[a-zA-Z0-9_-]{1,8}-[a-z0-9]{5,8}$/.test(message.dst.slice(djPrefix.length))
            if ((message.dst !== this.guest.target && !roomDj) || localPeers.get(message.dst)?.socket.readyState !== WebSocket.OPEN) return false
          }
        } catch { return false }
      }
      return super.emit(event, ...args)
    }
  }

  let remoteTcpConnections = 0
  let guestWebSockets = 0
  let nextWarning = 0
  let rejections = 0
  const verifyClient: VerifyClientCallbackAsync<IncomingMessage> = ({ req }, done) => {
    const connection = connections.get(socketKey(req.socket))
    if (!connection) { done(false, 503); return }
    const { ip, loopback, counts } = connection
    const now = performance.now()
    const retryAfter = (loopback ? limitLoopbackAdmission : limitAdmission)(ip, now)
    const admission = retryAfter === 0 ? classifyLanClient(loopback, req.url, keyForTarget, registrationKey) : undefined
    if (!admission) {
      rejections++
      if (now >= nextWarning) {
        console.warn(`[P2P Server] LAN WebSocket admission rejected (${rejections} since the last warning).`)
        rejections = 0
        nextWarning = now + 30_000
      }
      if (retryAfter > 0) done(false, 429, 'Too Many Requests', { 'Retry-After': String(Math.ceil(retryAfter / 1000)) })
      else done(false, 401)
      return
    }

    if (server.clients.size >= MAX_WEBSOCKETS || (admission.kind === 'guest' && (
      guestWebSockets >= MAX_WEBSOCKETS - reservedSlots || localPeers.get(admission.target)?.socket.readyState !== WebSocket.OPEN
    ))) {
      done(false, 503)
      return
    }
    if (counts.webSockets >= MAX_WEBSOCKETS_PER_IP) { done(false, 429); return }
    connection.admission = admission
    done(true)
  }
  const server = new WebSocketServer({ ...options, WebSocket: ScopedSocket, clientTracking: true, maxPayload: 128_000, verifyClient })

  // Apply the TCP cap after identifying loopback so remote peers cannot take its reserved slot.
  httpServer.on('connection', socket => {
    const ip = socket.remoteAddress?.split('%', 1)[0].replace(/^::ffff:/, '')
    if (!ip) { socket.destroy(); return }
    const loopback = ip === '127.0.0.1' || ip === '::1'
    if (connections.size >= MAX_TCP_CONNECTIONS ||
        (!loopback && remoteTcpConnections >= MAX_TCP_CONNECTIONS - reservedSlots)) {
      socket.destroy()
      return
    }
    const counts = activeByIp.get(ip) ?? { tcp: 0, webSockets: 0 }
    if (counts.tcp >= MAX_TCP_PER_IP) { socket.destroy(); return }

    // Start the deadline at TCP accept, including clients that never finish HTTP headers.
    const deadline = setTimeout(() => socket.destroy(), HANDSHAKE_TIMEOUT_MS).unref()
    counts.tcp++
    if (!loopback) remoteTcpConnections++
    activeByIp.set(ip, counts)
    const key = socketKey(socket)
    connections.set(key, { socket, ip, loopback, counts, deadline })
    socket.once('close', () => {
      clearTimeout(deadline)
      if (connections.get(key)?.socket === socket) connections.delete(key)
      if (!loopback) remoteTcpConnections--
      if (--counts.tcp === 0) activeByIp.delete(ip)
    })
  })
  server.on('connection', (socket: ScopedSocket, req) => {
    const { counts, deadline, admission } = connections.get(socketKey(req.socket))!
    clearTimeout(deadline)
    counts.webSockets++
    socket.once('close', () => { counts.webSockets-- })
    if (admission?.kind === 'guest') {
      const { target } = admission
      socket.guest = admission
      guestWebSockets++
      const guests = socketsByTarget.get(target) ?? new Set<WebSocket>()
      guests.add(socket)
      socketsByTarget.set(target, guests)
      socket.once('close', () => {
        guestWebSockets--
        guests.delete(socket)
        if (!guests.size && socketsByTarget.get(target) === guests) socketsByTarget.delete(target)
      })
    } else if (admission && (RANDOM_HOST_PEER_ID.test(admission.id) || admission.id.startsWith('dj-'))) {
      const { id, token } = admission
      const previous = localPeers.get(id)
      if (previous && previous.token !== token) return
      localPeers.set(id, { socket, token })
      socket.once('close', () => {
        if (localPeers.get(id)?.socket !== socket) return
        localPeers.delete(id)
        for (const guest of socketsByTarget.get(id) ?? []) guest.close()
      })
    }
  })

  const close = () => {
    server.close()
    for (const { socket } of connections.values()) socket.destroy()
  }
  return { server, close }
}

type BoundServer = { close: () => unknown }
type LanTlsOptions = TlsOptions & { cert: string; key: string }
type CreateServer = (options: { host: string; port: number; path: string; allow_discovery: boolean; concurrent_limit: number;
  ssl: LanTlsOptions; createWebSocketServer: (options: ServerOptions) => WebSocketServer },
  listening: (server: BoundServer) => void) => { on: (event: 'error', listener: (error: NodeJS.ErrnoException) => void) => unknown }

export function startLocalSignalingServer(create: CreateServer, callbacks: {
  onReady: (state: { port: number; ipv6: boolean }) => void
  onError: (error: unknown) => void
  ssl: LanTlsOptions
  keyForTarget: (target: string) => string
  registrationKey: string
}, initialPort = 9000) {
  if (!callbacks.ssl?.cert || !callbacks.ssl.key) throw new Error('O servidor LAN requer certificado e chave TLS.')
  let stopped = false, generation = 0
  let bound: BoundServer | undefined
  const closeBound = () => { try { bound?.close() } catch { } bound = undefined }
  function attempt(port: number, host: '::' | '0.0.0.0') {
    const ticket = ++generation
    let listening = false
    let closeWebSockets: (() => void) | undefined
    const onError = (error: NodeJS.ErrnoException) => {
      if (stopped || ticket !== generation) return
      if (listening) { callbacks.onError(error); return }
      closeWebSockets?.()
      if (error.code === 'EADDRINUSE' && port < Math.min(initialPort + 31, 65535)) attempt(port + 1, host)
      else if (host === '::' && ['EAFNOSUPPORT', 'EADDRNOTAVAIL', 'EPROTONOSUPPORT'].includes(error.code || '')) attempt(port, '0.0.0.0')
      else callbacks.onError(error)
    }
    try {
      const server = create({ host, port, path: '/', allow_discovery: false, concurrent_limit: MAX_WEBSOCKETS, ssl: callbacks.ssl,
        createWebSocketServer: options => {
          const limited = createLimitedWebSocketServer(options, callbacks.keyForTarget, callbacks.registrationKey)
          closeWebSockets = limited.close
          limited.server.on('error', error => { if (!listening) onError(error) })
          return limited.server
        },
      }, httpServer => {
        const close = () => { closeWebSockets?.(); httpServer.close() }
        if (stopped || ticket !== generation) { close(); return }
        listening = true
        bound = { close }
        callbacks.onReady({ port, ipv6: host === '::' })
      })
      server.on('error', onError)
    } catch (error) { onError(error as NodeJS.ErrnoException) }
  }
  // Node's IPv6 wildcard listener accepts IPv4-mapped clients by default.
  attempt(initialPort, '::')
  return { close: () => { stopped = true; generation++; closeBound() } }
}
