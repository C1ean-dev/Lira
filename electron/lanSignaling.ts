import { networkInterfaces, type NetworkInterfaceInfo } from 'node:os'
import { timingSafeEqual } from 'node:crypto'
import { WebSocketServer, type ServerOptions } from 'ws'
import { isLiraLanAddress } from '../src/p2p/directInvite'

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

export function allowLanClient(
  remoteAddress: string | undefined, request: string | undefined, keyForRoom: (room: string) => string,
  registrationKey?: string,
): boolean {
  if (!request || request.length > 1024 || !request.startsWith('/peerjs?')) return false
  try {
    const { searchParams } = new URL(request, 'http://localhost')
    if (searchParams.getAll('id').length !== 1 || searchParams.getAll('token').length !== 1 ||
        searchParams.getAll('key').length > 1) return false
    const token = /^([a-f0-9]{64})\.[a-zA-Z0-9_-]{1,80}$/.exec(searchParams.get('token') ?? '')
    if (!token) return false
    const supplied = Buffer.from(token[1], 'hex')
    const loopback = remoteAddress === '127.0.0.1' || remoteAddress === '::1' || remoteAddress === '::ffff:127.0.0.1'
    if (loopback && registrationKey && timingSafeEqual(supplied, Buffer.from(registrationKey, 'hex'))) return true
    const guest = /^lira-([A-Z0-9][A-Z0-9_-]{0,99})-peer-[a-zA-Z0-9_-]{1,80}$/.exec(searchParams.get('id') ?? '')
    return !!guest && timingSafeEqual(supplied, Buffer.from(keyForRoom(guest[1]), 'hex'))
  } catch {
    return false
  }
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
    const onError = (error: NodeJS.ErrnoException) => {
      if (stopped || ticket !== generation) return
      if (listening) { callbacks.onError(error); return }
      if (error.code === 'EADDRINUSE' && port < Math.min(initialPort + 31, 65535)) attempt(port + 1, host)
      else if (host === '::' && ['EAFNOSUPPORT', 'EADDRNOTAVAIL', 'EPROTONOSUPPORT'].includes(error.code || '')) attempt(port, '0.0.0.0')
      else callbacks.onError(error)
    }
    try {
      const keyForRoom = callbacks.keyForRoom
      const server = create({ host, port, path: '/', allow_discovery: false,
        ...(keyForRoom ? {
          createWebSocketServer: (options: ServerOptions) => new WebSocketServer({
            ...options,
            maxPayload: 128_000,
            verifyClient: ({ req }: { req: import('node:http').IncomingMessage }) =>
              allowLanClient(req.socket.remoteAddress, req.url, keyForRoom, callbacks.registrationKey),
          }),
        } : {}),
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
