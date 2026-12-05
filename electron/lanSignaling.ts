import { networkInterfaces, type NetworkInterfaceInfo } from 'node:os'
import { timingSafeEqual } from 'node:crypto'
import type { IncomingMessage } from 'node:http'
import type { ServerOptions as TlsOptions } from 'node:https'
import WebSocket, { WebSocketServer, type RawData, type ServerOptions } from 'ws'
import { isLiraLanAddress } from '../src/p2p/directInvite'
import { RANDOM_HOST_PEER_ID, SIGNALING_PEER_ID } from '../src/p2p/lanProtocol'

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

type Admission = { id: string; token: string; target?: string; room?: string }

function admitLanClient(req: Pick<IncomingMessage, 'url' | 'socket'>, keyForTarget: (target: string) => string,
  registrationKey: string): Admission | undefined {
  const { url, socket: { remoteAddress } } = req
  if (!url || url.length > 1024 || !url.startsWith('/peerjs?')) return
  try {
    const { searchParams } = new URL(url, 'https://localhost')
    if (['id', 'token', 'key'].some(key => searchParams.getAll(key).length !== 1) ||
        searchParams.getAll('target').length > 1 || searchParams.get('key') !== 'peerjs') return
    const id = searchParams.get('id') ?? ''
    if (!SIGNALING_PEER_ID.test(id)) return
    const token = /^([a-f0-9]{64})\.[a-zA-Z0-9_-]{1,80}$/.exec(searchParams.get('token') ?? '')
    if (!token) return
    const supplied = Buffer.from(token[1], 'hex')
    const loopback = remoteAddress === '127.0.0.1' || remoteAddress === '::1' || remoteAddress === '::ffff:127.0.0.1'
    const target = searchParams.get('target')
    if (!target && loopback && timingSafeEqual(supplied, Buffer.from(registrationKey, 'hex'))) return { id, token: token[0] }
    const room = target && RANDOM_HOST_PEER_ID.exec(target)?.[1]
    const prefix = `lira-${room}-peer-`
    if (!target || !room || !id.startsWith(prefix) || !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(id.slice(prefix.length))
      || !timingSafeEqual(supplied, Buffer.from(keyForTarget(target), 'hex'))) return
    return { id, token: token[0], target, room }
  } catch { /* Reject malformed upgrades. */ }
}

const AUTH_WINDOW = 60_000
function createUpgradeGate(keyForTarget: (target: string) => string, registrationKey: string) {
  const failures = new Map<string, { count: number; expiresAt: number }>()
  const admissions = new WeakMap<IncomingMessage, Admission>()
  const localPeers = new Map<string, { socket: WebSocket; token: string }>()
  const socketsByTarget = new Map<string, Set<WebSocket>>()

  class ScopedSocket extends WebSocket {
    guest?: Admission
    emit(event: string | symbol, ...args: any[]): boolean {
      if (event === 'message' && this.guest) {
        try {
          const message = JSON.parse((args[0] as RawData).toString())
          if (message.type !== 'HEARTBEAT') {
            if (typeof message.dst !== 'string' || !['OFFER', 'ANSWER', 'CANDIDATE'].includes(message.type)) return false
            const roomDj = message.dst.startsWith(`dj-${this.guest.room}-`) &&
              /^[a-zA-Z0-9_-]{1,8}-[a-z0-9]{5,8}$/.test(message.dst.slice(`dj-${this.guest.room}-`.length))
            if ((message.dst !== this.guest.target && !roomDj) || localPeers.get(message.dst)?.socket.readyState !== WebSocket.OPEN) return false
          }
        } catch { return false }
      }
      return super.emit(event, ...args)
    }
  }

  return (options: ServerOptions) => {
    const wss = new WebSocketServer({ ...options, WebSocket: ScopedSocket, maxPayload: 128_000,
      verifyClient: ({ req }, done) => {
        const address = req.socket.remoteAddress?.replace(/^::ffff:/, '') ?? ''
        const now = Date.now()
        const record = failures.get(address)
        if (record && record.expiresAt <= now) failures.delete(address)
        if (record && record.expiresAt > now && record.count >= 8) { done(false, 429); return }
        const admission = admitLanClient(req, keyForTarget, registrationKey)
        if (admission) {
          if (admission.target && localPeers.get(admission.target)?.socket.readyState !== WebSocket.OPEN) { done(false, 503); return }
          admissions.set(req, admission)
          done(true)
          return
        }
        if (failures.size >= 1024) for (const [ip, failure] of failures) if (failure.expiresAt <= now) failures.delete(ip)
        if (failures.size >= 1024 && !failures.has(address)) { done(false, 429); return }
        const current = failures.get(address)
        failures.set(address, { count: (current?.count ?? 0) + 1, expiresAt: current?.expiresAt ?? now + AUTH_WINDOW })
        done(false, 403)
      },
    })
    wss.on('connection', (socket: ScopedSocket, req) => {
      const admission = admissions.get(req)!
      const { id, target } = admission
      if (target) {
        socket.guest = admission
        const guests = socketsByTarget.get(target) ?? new Set<WebSocket>()
        guests.add(socket)
        socketsByTarget.set(target, guests)
        socket.on('close', () => {
          guests.delete(socket)
          if (!guests.size && socketsByTarget.get(target) === guests) socketsByTarget.delete(target)
        })
      } else if (RANDOM_HOST_PEER_ID.test(id) || id.startsWith('dj-')) {
        const previous = localPeers.get(id)
        if (previous && previous.token !== admission.token) return
        localPeers.set(id, { socket, token: admission.token })
        socket.on('close', () => {
          if (localPeers.get(id)?.socket !== socket) return
          localPeers.delete(id)
          for (const guest of socketsByTarget.get(id) ?? []) guest.close()
        })
      }
    })
    return wss
  }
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
  let websocketServer: WebSocketServer | undefined
  const closeBound = () => {
    for (const client of websocketServer?.clients ?? []) client.terminate()
    websocketServer?.close()
    try { bound?.close() } catch { }
    bound = undefined
  }
  const createGate = createUpgradeGate(callbacks.keyForTarget, callbacks.registrationKey)
  function attempt(port: number, host: '::' | '0.0.0.0') {
    const ticket = ++generation
    let listening = false
    const onError = (error: NodeJS.ErrnoException) => {
      if (stopped || ticket !== generation) return
      if (listening) { callbacks.onError(error); return }
      if (error.code === 'EADDRINUSE' && port < Math.min(initialPort + 31, 65535)) attempt(port + 1, host)
      else if (host === '::' && ['EAFNOSUPPORT', 'EADDRNOTAVAIL', 'EPROTONOSUPPORT'].includes(error.code || '')) attempt(port, '0.0.0.0')
      else callbacks.onError(error)
    }
    try {
      const server = create({ host, port, path: '/', allow_discovery: false, concurrent_limit: 192, ssl: callbacks.ssl,
        createWebSocketServer: options => {
          const wss = createGate(options)
          wss.on('error', error => { if (!listening) onError(error) })
          options.server?.once('error', () => wss.close())
          websocketServer = wss
          return wss
        },
      }, httpServer => {
        if (stopped || ticket !== generation) { httpServer.close(); return }
        listening = true
        bound = httpServer
        callbacks.onReady({ port, ipv6: host === '::' })
      })
      server.on('error', onError)
    } catch (error) { onError(error as NodeJS.ErrnoException) }
  }
  // Node's IPv6 wildcard listener accepts IPv4-mapped clients by default.
  attempt(initialPort, '::')
  return { close: () => { stopped = true; generation++; closeBound() } }
}
