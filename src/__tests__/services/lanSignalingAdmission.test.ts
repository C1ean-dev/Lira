import { once } from 'node:events'
import type { Server } from 'node:http'
import { createConnection, type AddressInfo } from 'node:net'
import { PeerServer } from 'peer'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import WebSocket from 'ws'
import { startLocalSignalingServer } from '../../../electron/lanSignaling'

const invitationKey = 'a'.repeat(64)
const registrationKey = 'b'.repeat(64)
const guestIp = '192.168.1.2'
const hostId = 'lira-ROOM-host'

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'performance'] })
  vi.spyOn(console, 'warn').mockImplementation(() => {})
})

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

async function startServer() {
  let server!: Server
  let remoteAddress = guestIp
  let ready!: () => void
  let onError!: (error: unknown) => void
  const listening = new Promise<void>((resolve, reject) => { ready = resolve; onError = reject })
  const keyForRoom = vi.fn(() => invitationKey)
  const controller = startLocalSignalingServer((options, onListening) => PeerServer({
    ...options,
    createWebSocketServer: wsOptions => {
      server = wsOptions.server as Server
      // Model separate clients while exercising the real HTTP and WebSocket servers on loopback.
      server.prependListener('connection', socket => {
        Object.defineProperty(socket, 'remoteAddress', { value: remoteAddress })
      })
      return options.createWebSocketServer!(wsOptions)
    },
  }, onListening), { onReady: ready, onError, keyForRoom, registrationKey }, 0)
  await listening
  const port = (server.address() as AddressInfo).port

  const connect = (id: string, key: string, ip = guestIp, forwarded = '127.0.0.1') => {
    remoteAddress = ip
    return new Promise<{ socket: WebSocket } | { status: number; retryAfter: string | undefined }>((resolve, reject) => {
      const params = new URLSearchParams({ key: 'peerjs', id, token: `${key}.random` })
      const socket = new WebSocket(`ws://127.0.0.1:${port}/peerjs?${params}`, {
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

  return { server, port, keyForRoom, connect, open, close: async () => {
    const closed = once(server, 'close')
    controller.close()
    await closed
  } }
}

it('limits token checks by socket IP, backs off and resumes admission after a quiet period', async () => {
  const f = await startServer()
  const id = 'lira-ROOM-peer-guest'
  const invalidKey = 'f'.repeat(64)
  try {
    expect(await f.connect(id, invalidKey)).toMatchObject({ status: 401 })
    vi.advanceTimersByTime(59_000)
    for (let i = 0; i < 9; i++) {
      expect(await f.connect(id, invalidKey, guestIp, `192.168.1.${i + 10}`)).toMatchObject({ status: 401 })
    }
    vi.advanceTimersByTime(1_000)
    expect(await f.connect(id, invalidKey)).toMatchObject({ status: 401 })
    expect(await f.connect(id, invitationKey, `::ffff:${guestIp}`)).toEqual({ status: 429, retryAfter: '60' })
    expect(f.keyForRoom).toHaveBeenCalledTimes(11)
    expect(console.warn).toHaveBeenCalledTimes(2)
    expect(console.warn).not.toHaveBeenCalledWith(expect.stringContaining(invalidKey))
    await f.open('lira-ROOM-peer-another', invitationKey, '192.168.1.3')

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

it('limits simultaneous WebSockets per IP and in total, and frees slots on close', async () => {
  const f = await startServer()
  try {
    const connections = []
    for (let i = 0; i < 8; i++) connections.push(await f.open(`lira-ROOM-peer-first-${i}`, invitationKey))
    expect(await f.connect('lira-ROOM-peer-over', invitationKey)).toMatchObject({ status: 429 })

    for (let ip = 3; ip < 10; ip++) {
      for (let i = 0; i < 8; i++) await f.open(`lira-ROOM-peer-${ip}-${i}`, invitationKey, `192.168.1.${ip}`)
    }
    expect(await f.connect(hostId, registrationKey, '::1')).toMatchObject({ status: 503 })
    const closed = once(connections[0], 'close')
    connections[0].close()
    await closed
    const replacement = await f.open('lira-ROOM-peer-replacement', invitationKey)
    expect(replacement.readyState).toBe(WebSocket.OPEN)
  } finally {
    await f.close()
  }
})

it('limits pending TCP connections and closes incomplete handshakes while keeping WebSockets open', async () => {
  const f = await startServer()
  try {
    const active = await f.open('lira-ROOM-peer-registered', invitationKey)
    const pending = []
    for (let i = 0; i < 16; i++) {
      const accepted = once(f.server, 'connection')
      const socket = createConnection({ host: '127.0.0.1', port: f.port })
      pending.push(once(socket, 'close'))
      await accepted
    }
    expect(f.server.maxConnections).toBe(128)
    await pending[15]
    vi.advanceTimersByTime(5_000)
    await Promise.all(pending)
    expect(active.readyState).toBe(WebSocket.OPEN)
    await f.open('lira-ROOM-peer-new', invitationKey)
  } finally {
    await f.close()
  }
})

it('relays the admitted PeerJS identity and keeps host registration on loopback', async () => {
  const f = await startServer()
  try {
    expect(await f.connect(hostId, registrationKey)).toMatchObject({ status: 401 })
    const host = await f.open(hostId, registrationKey, '::ffff:127.0.0.1')
    const guestId = 'lira-ROOM-peer-registered'
    const guest = await f.open(guestId, invitationKey)
    const relayed = once(host, 'message')
    guest.send(JSON.stringify({ type: 'CANDIDATE', src: 'lira-ROOM-peer-other', dst: hostId }))
    const [message] = await relayed
    expect(JSON.parse(message.toString())).toMatchObject({ type: 'CANDIDATE', src: guestId, dst: hostId })
  } finally {
    await f.close()
  }
})
