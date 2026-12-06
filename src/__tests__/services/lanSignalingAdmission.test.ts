import { once } from 'node:events'
import { X509Certificate } from 'node:crypto'
import { createServer } from 'node:http'
import { Agent, type Server } from 'node:https'
import { createConnection, Socket, type AddressInfo } from 'node:net'
import { PeerServer } from 'peer'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import WebSocket, { type WebSocketServer } from 'ws'
import { startLocalSignalingServer } from '../../../electron/lanSignaling'
import { createLanTls } from '../../../electron/lanTls'
import { createHostPeerId } from '../../p2p/lanProtocol'

const invitationKey = 'a'.repeat(64)
const registrationKey = 'b'.repeat(64)
const guestIp = '192.168.1.2'
const hostId = createHostPeerId('ROOM')
const guestId = () => `lira-ROOM-peer-${crypto.randomUUID()}`

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'performance'] })
  vi.spyOn(console, 'warn').mockImplementation(() => {})
})

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

async function startServer() {
  const { ssl, certificate } = await createLanTls()
  const agent = new Agent({
    ca: new X509Certificate(Buffer.from(certificate, 'base64url')).toString(),
    checkServerIdentity: () => undefined,
  })
  let server!: Server
  let webSocketServer!: WebSocketServer
  let remoteAddress = guestIp
  const addressesByPort = new Map<number, string>()
  let ready!: () => void
  let onError!: (error: unknown) => void
  const listening = new Promise<void>((resolve, reject) => { ready = resolve; onError = reject })
  const keyForTarget = vi.fn(() => invitationKey)
  const controller = startLocalSignalingServer((options, onListening) => PeerServer({
    ...options,
    createWebSocketServer: wsOptions => {
      server = wsOptions.server as Server
      // Model separate clients on both the accepted TCP socket and its TLS wrapper.
      server.prependListener('connection', socket => {
        const port = socket.remotePort!
        addressesByPort.set(port, remoteAddress)
        Object.defineProperty(socket, 'remoteAddress', { value: remoteAddress })
        socket.once('close', () => addressesByPort.delete(port))
      })
      server.prependListener('secureConnection', socket => {
        const address = addressesByPort.get(socket.remotePort!)
        if (address) Object.defineProperty(socket, 'remoteAddress', { value: address })
      })
      webSocketServer = options.createWebSocketServer!(wsOptions)
      return webSocketServer
    },
  }, onListening), { onReady: ready, onError, ssl, keyForTarget, registrationKey }, 0)
  await listening
  const port = (server.address() as AddressInfo).port

  const connect = (id: string, key: string, ip = guestIp, forwarded = '127.0.0.1') => {
    remoteAddress = ip
    return new Promise<{ socket: WebSocket } | { status: number; retryAfter: string | undefined }>((resolve, reject) => {
      const params = new URLSearchParams({ key: 'peerjs', id, token: `${key}.random` })
      if (key !== registrationKey) params.set('target', hostId)
      const socket = new WebSocket(`wss://127.0.0.1:${port}/peerjs?${params}`, {
        agent,
        headers: { 'X-Forwarded-For': forwarded },
      })
      socket.once('open', () => resolve({ socket }))
      socket.on('error', reject)
      socket.once('unexpected-response', (_, response) => {
        resolve({ status: response.statusCode!, retryAfter: response.headers['retry-after'] })
        response.resume()
        socket.terminate()
      })
    })
  }

  const open = async (id: string, key: string, ip?: string) => {
    const result = await connect(id, key, ip)
    if (!('socket' in result)) throw new Error(`Expected WebSocket admission, got ${result.status}`)
    return result.socket
  }

  return { server, webSocketServer, port, keyForTarget, connect, open, close: async () => {
    const closed = once(server, 'close')
    controller.close()
    agent.destroy()
    await closed
  } }
}

it('limits token checks by socket IP, backs off and resumes admission after a quiet period', async () => {
  const f = await startServer()
  const id = guestId()
  const invalidKey = 'f'.repeat(64)
  try {
    await f.open(hostId, registrationKey, '::1')
    expect(await f.connect(id, invalidKey)).toMatchObject({ status: 401 })
    vi.advanceTimersByTime(59_000)
    for (let i = 0; i < 9; i++) {
      expect(await f.connect(id, invalidKey, guestIp, `192.168.1.${i + 10}`)).toMatchObject({ status: 401 })
    }
    vi.advanceTimersByTime(1_000)
    expect(await f.connect(id, invalidKey)).toMatchObject({ status: 401 })
    expect(await f.connect(id, invitationKey, `::ffff:${guestIp}`)).toEqual({ status: 429, retryAfter: '60' })
    expect(f.keyForTarget).toHaveBeenCalledTimes(11)
    expect(console.warn).toHaveBeenCalledTimes(2)
    expect(console.warn).not.toHaveBeenCalledWith(expect.stringContaining(invalidKey))
    await f.open(guestId(), invitationKey, '192.168.1.3')

    vi.advanceTimersByTime(59_000)
    expect(await f.connect(id, invitationKey)).toEqual({ status: 429, retryAfter: '1' })
    vi.advanceTimersByTime(1_000)
    for (let i = 0; i < 10; i++) {
      expect(await f.connect(id, invalidKey)).toMatchObject({ status: 401 })
    }
    expect(await f.connect(id, invitationKey)).toEqual({ status: 429, retryAfter: '120' })
    vi.advanceTimersByTime(420_000)
    await f.open(id, invitationKey)
  } finally {
    await f.close()
  }
})

it('limits guest WebSockets and releases scoped connections when the host unregisters', async () => {
  const f = await startServer()
  try {
    const hostAccepted = once(f.webSocketServer, 'connection')
    const host = await f.open(hostId, registrationKey, '::1')
    const [hostOnServer] = await hostAccepted
    const firstAccepted = once(f.webSocketServer, 'connection')
    const firstGuest = await f.open(guestId(), invitationKey)
    const [firstGuestOnServer] = await firstAccepted
    for (let i = 1; i < 8; i++) await f.open(guestId(), invitationKey)
    expect(await f.connect(guestId(), invitationKey)).toMatchObject({ status: 429 })

    for (let ip = 3; ip < 9; ip++) {
      for (let i = 0; i < 8; i++) await f.open(guestId(), invitationKey, `192.168.1.${ip}`)
    }
    for (let i = 0; i < 7; i++) await f.open(guestId(), invitationKey, '192.168.1.9')
    expect(await f.connect(guestId(), invitationKey, '192.168.1.10')).toMatchObject({ status: 503 })
    expect(await f.connect(guestId(), invitationKey, '::1')).toMatchObject({ status: 503 })
    expect(await f.connect(createHostPeerId('OTHER'), registrationKey, '::1')).toMatchObject({ status: 503 })

    const closed = once(firstGuestOnServer, 'close')
    firstGuest.close()
    await closed
    const replacement = await f.open(guestId(), invitationKey)
    expect(replacement.readyState).toBe(WebSocket.OPEN)
    const hostClosed = once(hostOnServer, 'close')
    const guestClosed = once(replacement, 'close')
    host.close()
    await Promise.all([hostClosed, guestClosed])
    expect(await f.connect(guestId(), invitationKey, '192.168.1.10')).toMatchObject({ status: 503 })
    await f.open(hostId, registrationKey, '::1')
    await f.open(guestId(), invitationKey, '192.168.1.10')
  } finally {
    await f.close()
  }
})

it('keeps a TCP slot for loopback within the global cap', () => {
  const server = createServer()
  // Drive connection admission in memory without running the HTTP parser.
  server.removeAllListeners('connection')
  const controller = startLocalSignalingServer((options, listening) => {
    options.createWebSocketServer!({ server })
    listening(server)
    return server
  }, { onReady: vi.fn(), onError: vi.fn(), ssl: { cert: 'cert', key: 'key' }, keyForTarget: () => invitationKey, registrationKey })
  const accept = (address: string) => {
    const socket = new Socket()
    Object.defineProperty(socket, 'remoteAddress', { value: address })
    server.emit('connection', socket)
    return socket
  }
  try {
    for (let i = 0; i < 127; i++) expect(accept(`2001:db8::${i.toString(16)}`).destroyed).toBe(false)
    expect(accept('192.0.2.10').destroyed).toBe(true)
    expect(accept('::ffff:127.0.0.1').destroyed).toBe(false)
    expect(accept('::1').destroyed).toBe(true)
  } finally {
    controller.close()
  }
})

it('limits pending TCP connections and closes incomplete handshakes while keeping WebSockets open', async () => {
  const f = await startServer()
  try {
    await f.open(hostId, registrationKey, '::1')
    const active = await f.open(guestId(), invitationKey)
    const pending = []
    for (let i = 0; i < 16; i++) {
      const accepted = once(f.server, 'connection')
      const socket = createConnection({ host: '127.0.0.1', port: f.port })
      pending.push(once(socket, 'close'))
      await accepted
    }
    await pending[15]
    vi.advanceTimersByTime(5_000)
    await Promise.all(pending)
    expect(active.readyState).toBe(WebSocket.OPEN)
    await f.open(guestId(), invitationKey)
  } finally {
    await f.close()
  }
})

it('relays the admitted PeerJS identity and keeps host registration on loopback', async () => {
  const f = await startServer()
  try {
    expect(await f.connect(hostId, registrationKey)).toMatchObject({ status: 401 })
    const host = await f.open(hostId, registrationKey, '::ffff:127.0.0.1')
    const id = guestId()
    const guest = await f.open(id, invitationKey)
    const relayed = once(host, 'message')
    guest.send(JSON.stringify({ type: 'CANDIDATE', src: 'lira-ROOM-peer-other', dst: hostId }))
    const [message] = await relayed
    expect(JSON.parse(message.toString())).toMatchObject({ type: 'CANDIDATE', src: id, dst: hostId })
  } finally {
    await f.close()
  }
})
