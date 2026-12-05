import { networkInterfaces, type NetworkInterfaceInfo } from 'node:os'
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto'
import type { IncomingMessage } from 'node:http'
import type { Socket } from 'node:net'
import { WebSocketServer, type ServerOptions, type VerifyClientCallbackAsync } from 'ws'
import { isLiraLanAddress } from '../src/p2p/directInvite'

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

function isLoopbackAddress(address: string | undefined): boolean {
  return address === '127.0.0.1' || address === '::1' || address === '::ffff:127.0.0.1'
}

type LanAdmission = 'registration' | 'guest'

function classifyLanClient(
  remoteAddress: string | undefined, request: string | undefined, keyForRoom: (room: string) => string,
  registrationKey?: string,
): LanAdmission | undefined {
  if (!request || request.length > 1024 || !request.startsWith('/peerjs?')) return
  try {
    const { searchParams } = new URL(request, 'http://localhost')
    if (searchParams.getAll('id').length !== 1 || searchParams.getAll('token').length !== 1 ||
        searchParams.getAll('key').length > 1) return
    const token = /^([a-f0-9]{64})\.[a-zA-Z0-9_-]{1,80}$/.exec(searchParams.get('token') ?? '')
    if (!token) return
    const supplied = Buffer.from(token[1], 'hex')
    if (isLoopbackAddress(remoteAddress) && registrationKey &&
        timingSafeEqual(supplied, Buffer.from(registrationKey, 'hex'))) return 'registration'
    const guest = /^lira-([A-Z0-9][A-Z0-9_-]{0,99})-peer-[a-zA-Z0-9_-]{1,80}$/.exec(searchParams.get('id') ?? '')
    if (guest && timingSafeEqual(supplied, Buffer.from(keyForRoom(guest[1]), 'hex'))) return 'guest'
  } catch { /* Invalid request or key. */ }
}

export function allowLanClient(
  remoteAddress: string | undefined, request: string | undefined, keyForRoom: (room: string) => string,
  registrationKey?: string,
): boolean {
  return classifyLanClient(remoteAddress, request, keyForRoom, registrationKey) !== undefined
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

function createLimitedWebSocketServer(
  options: ServerOptions, keyForRoom: (room: string) => string, registrationKey?: string,
) {
  const httpServer = options.server
  if (!httpServer) throw new Error('LAN signaling requires an HTTP server')

  const limitAdmission = createAdmissionLimiter()
  const limitLoopbackAdmission = createAdmissionLimiter()
  const reservedSlots = registrationKey ? 1 : 0
  const connections = new Map<Socket, {
    ip: string; loopback: boolean; counts: ConnectionCounts; deadline: NodeJS.Timeout; admission?: LanAdmission
  }>()
  const activeByIp = new Map<string, ConnectionCounts>()
  let remoteTcpConnections = 0
  let guestWebSockets = 0
  let nextWarning = 0
  let rejections = 0
  const verifyClient: VerifyClientCallbackAsync<IncomingMessage> = ({ req }, done) => {
    const connection = connections.get(req.socket)
    if (!connection) { done(false, 503); return }
    const { ip, loopback, counts } = connection
    const now = performance.now()
    const retryAfter = (loopback ? limitLoopbackAdmission : limitAdmission)(ip, now)
    const admission = retryAfter === 0 ? classifyLanClient(ip, req.url, keyForRoom, registrationKey) : undefined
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

    if (server.clients.size >= MAX_WEBSOCKETS ||
        (admission === 'guest' && guestWebSockets >= MAX_WEBSOCKETS - reservedSlots)) {
      done(false, 503)
      return
    }
    if (counts.webSockets >= MAX_WEBSOCKETS_PER_IP) { done(false, 429); return }
    connection.admission = admission
    done(true)
  }
  const server = new WebSocketServer({ ...options, clientTracking: true, maxPayload: 128_000, verifyClient })

  // Apply the TCP cap after identifying loopback so remote peers cannot take its reserved slot.
  httpServer.on('connection', socket => {
    const ip = socket.remoteAddress?.split('%', 1)[0].replace(/^::ffff:/, '')
    if (!ip) { socket.destroy(); return }
    const loopback = isLoopbackAddress(ip)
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
    connections.set(socket, { ip, loopback, counts, deadline })
    socket.once('close', () => {
      clearTimeout(deadline)
      connections.delete(socket)
      if (!loopback) remoteTcpConnections--
      if (--counts.tcp === 0) activeByIp.delete(ip)
    })
  })
  server.on('connection', (socket, req) => {
    const { counts, deadline, admission } = connections.get(req.socket)!
    clearTimeout(deadline)
    counts.webSockets++
    if (admission === 'guest') guestWebSockets++
    socket.once('close', () => {
      counts.webSockets--
      if (admission === 'guest') guestWebSockets--
    })
  })

  const close = () => {
    server.close()
    for (const socket of connections.keys()) socket.destroy()
  }
  return { server, close }
}

type BoundServer = { close: () => unknown }
type CreateServer = (options: { host: string; port: number; path: string; allow_discovery: boolean;
  createWebSocketServer?: (options: ServerOptions) => WebSocketServer },
  listening: (server: BoundServer) => void) => { on: (event: 'error', listener: (error: NodeJS.ErrnoException) => void) => unknown }

export function startLocalSignalingServer(create: CreateServer, callbacks: {
  onReady: (state: { port: number; ipv6: boolean }) => void
  onError: (error: unknown) => void
  keyForRoom?: (room: string) => string
  registrationKey?: string
}, initialPort = 9000) {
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
      const keyForRoom = callbacks.keyForRoom
      const server = create({ host, port, path: '/', allow_discovery: false,
        ...(keyForRoom ? {
          createWebSocketServer: (options: ServerOptions) => {
            const limited = createLimitedWebSocketServer(options, keyForRoom, callbacks.registrationKey)
            closeWebSockets = limited.close
            return limited.server
          },
        } : {}),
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
