import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { PeerManager } from '../../p2p/PeerManager'
import { installDirectSignaling } from '../../p2p/directSignaling'
import { useGameStore } from '../../store/useGameStore'
import { useMapStore } from '../../store/useMapStore'
vi.mock('peerjs', () => ({ default: class { on() {}; destroy() {} } }))
vi.mock('../../data/nativeAssets.json', () => ({ default: { categories: [], assets: [] } }))

function connection(peer = 'remote') {
  const handlers = new Map<string, (...args: any[]) => void>()
  const states = new Map<string, () => void>()
  const conn: any = {
    peer, open: true, send: vi.fn(),
    on: (event: string, fn: (...args: any[]) => void) => { handlers.set(event, fn) },
    emit: (event: string, ...args: any[]) => handlers.get(event)?.(...args),
    peerConnection: {
      connectionState: 'connected', iceConnectionState: 'connected',
      addEventListener: (event: string, fn: () => void) => { states.set(event, fn) },
    },
    state: (event: string) => states.get(event)?.(),
  }
  conn.close = vi.fn(() => conn.emit('close'))
  return conn
}

const originalGame = useGameStore.getState()
let pm: any
beforeEach(() => {
  vi.useFakeTimers()
  pm = new (PeerManager as any)()
  pm.peer = { id: 'local' }
  pm.roomCode = 'ROOM'
  vi.spyOn(pm, 'endMediaCallWithPeer').mockImplementation(() => {})
  vi.spyOn(pm, 'handleHostDisconnected').mockImplementation(() => {})
  vi.spyOn(useMapStore.getState(), 'checkAndUnlockEmptyZones').mockImplementation(() => {})
  useGameStore.setState({ remotePlayers: { remote: { ...originalGame.localPlayer, id: 'remote', name: 'Remote' } } })
})
afterEach(() => {
  vi.clearAllTimers()
  vi.useRealTimers()
  vi.restoreAllMocks()
  useGameStore.setState(originalGame)
})
function open(conn: any) { pm.setupDataConnection(conn); conn.emit('open') }

describe('data connection ownership', () => {
  it('sends the initial player and queues the map for authentication after an early data event', () => {
    pm.isHost = true
    const current = connection()
    current.open = false
    pm.setupDataConnection(current)
    current.emit('data', { type: 'HEARTBEAT', senderId: 'remote', timestamp: 1, payload: {} })
    current.open = true
    current.emit('open')
    expect(current.send.mock.calls.map(([packet]: any[]) => packet.type)).toContain('PLAYER_JOIN')
    expect(current.send.mock.calls.map(([packet]: any[]) => packet.type)).not.toContain('MAP_SYNC')
    expect(pm.roomControlChannels.get(current).pending).toContainEqual(expect.objectContaining({ type: 'MAP_SYNC' }))
  })
  it.each(['close', 'failed', 'ice-failed', 'timer'])('ignores %s from a connection replaced by a healthy one', (event) => {
    const old = connection()
    open(old)
    if (event === 'timer') {
      old.peerConnection.connectionState = 'disconnected'
      old.state('connectionstatechange')
    }
    const current = connection()
    open(current)
    if (event === 'close') old.emit('close')
    if (event === 'failed') { old.peerConnection.connectionState = 'failed'; old.state('connectionstatechange') }
    if (event === 'ice-failed') { old.peerConnection.iceConnectionState = 'failed'; old.state('iceconnectionstatechange') }
    vi.advanceTimersByTime(9000)
    expect(pm.connections.get('remote')).toBe(current)
    expect(current.close).not.toHaveBeenCalled()
    expect(useGameStore.getState().remotePlayers.remote).toBeDefined()
  })
  it('ignores late data and open events from an earlier room session', () => {
    const stale = connection()
    pm.setupDataConnection(stale)
    pm.peer = { id: 'new-local' }
    stale.emit('open')
    stale.emit('data', { type: 'PLAYER_JOIN', senderId: 'ghost', payload: { player: { id: 'ghost', name: 'Ghost' } } })
    expect(pm.connections.has('remote')).toBe(false)
    expect(useGameStore.getState().remotePlayers.ghost).toBeUndefined()
  })
  it('removes a current connection once without recursive close callbacks', () => {
    const current = connection()
    open(current)
    pm.removePeer('remote')
    expect(current.close).toHaveBeenCalledTimes(1)
    expect(pm.endMediaCallWithPeer).toHaveBeenCalledTimes(1)
    expect(useGameStore.getState().remotePlayers.remote).toBeUndefined()
  })
  it('does not run host election while intentionally leaving', () => {
    const current = connection('lira-ROOM-host')
    open(current)
    pm.isIntentionalDisconnect = true
    current.emit('close')
    expect(pm.handleHostDisconnected).not.toHaveBeenCalled()
  })
})
describe('current connection cleanup', () => {
  it('still removes a player when the current connection fails', () => {
    const current = connection()
    open(current)
    current.peerConnection.connectionState = 'failed'
    current.state('connectionstatechange')
    expect(pm.connections.has('remote')).toBe(false)
    expect(useGameStore.getState().remotePlayers.remote).toBeUndefined()
    expect(pm.endMediaCallWithPeer).toHaveBeenCalledTimes(1)
  })
  it('keeps the current player when a transient disconnect recovers within the grace period', () => {
    const current = connection()
    open(current)
    current.peerConnection.connectionState = 'disconnected'
    current.state('connectionstatechange')
    vi.advanceTimersByTime(4000)
    current.peerConnection.connectionState = 'connected'
    current.state('connectionstatechange')
    vi.advanceTimersByTime(5000)
    expect(pm.connections.get('remote')).toBe(current)
    expect(useGameStore.getState().remotePlayers.remote).toBeDefined()
  })
  it.each(['createRoom', 'joinRoom'])('does not trigger host election when %s replaces a previous session', (method) => {
    const host = connection('lira-ROOM-host')
    open(host)
    pm.peer.removeAllListeners = vi.fn()
    pm.peer.destroy = vi.fn(() => host.emit('close'))
    void pm[method]('NEW-ROOM', useGameStore.getState().localPlayer).catch(() => {})
    expect(pm.handleHostDisconnected).not.toHaveBeenCalled()
  })
})

describe('direct signaling link recovery on authenticated data connections', () => {
  it('delivers direct ANSWER signaling and binds the link even if __liraSignalHello was missed', () => {
    const localId = 'lira-ROOM-peer-guest'
    const hostId = 'lira-ROOM-host'
    const socketSend = vi.fn()
    const handleMessage = vi.fn()
    pm.peer = {
      id: localId,
      _id: localId,
      _disconnected: false,
      destroyed: false,
      socket: { send: socketSend },
      _handleMessage: handleMessage,
      connect: vi.fn(),
      call: vi.fn(),
      disconnect: vi.fn(),
      destroy: vi.fn(),
    }
    pm.isHost = false
    pm.roomHostId = hostId
    const router = installDirectSignaling(pm.peer, localId)
    router.setHost(hostId)

    const conn = connection(hostId)
    open(conn)
    // Simulate completed DTLS-bound host verification on this connection
    pm.roomControlChannels.set(conn, { session: { dtlsBound: true, remoteFingerprint: 'fp-host' }, pending: [], outbound: Promise.resolve() })
    conn.send.mockClear()

    // Host sends ANSWER over the DataChannel without the guest having received __liraSignalHello first
    const answerPacket = {
      __liraSignal: 1,
      message: {
        type: 'ANSWER',
        src: hostId,
        dst: localId,
        payload: { type: 'media', connectionId: 'mc_call1', sdp: { type: 'answer', sdp: 'v=0' } },
      },
    }
    conn.emit('data', answerPacket)

    expect(handleMessage).toHaveBeenCalledWith(answerPacket.message)

    // Subsequent outbound OFFER from guest now routes over the bound DataChannel too
    pm.peer.socket.send({
      type: 'OFFER',
      dst: hostId,
      payload: { type: 'media', connectionId: 'mc_call2', sdp: { type: 'offer', sdp: 'v=0' } },
    })
    expect(conn.send).toHaveBeenCalledWith(expect.objectContaining({
      __liraSignal: 1,
      message: expect.objectContaining({ type: 'OFFER', src: localId, dst: hostId }),
    }))
    expect(socketSend).not.toHaveBeenCalled()
  })

  it('rejects direct signaling and does not bind the link on an unauthenticated host transport', () => {
    const localId = 'lira-ROOM-peer-guest'
    const hostId = 'lira-ROOM-host'
    const socketSend = vi.fn()
    const handleMessage = vi.fn()
    pm.peer = {
      id: localId,
      _id: localId,
      _disconnected: false,
      destroyed: false,
      socket: { send: socketSend },
      _handleMessage: handleMessage,
      connect: vi.fn(),
      call: vi.fn(),
      disconnect: vi.fn(),
      destroy: vi.fn(),
    }
    pm.isHost = false
    pm.roomHostId = hostId
    pm.expectedHostFingerprint = 'expected-fp'
    pm.requireFreshHostProof = true
    const router = installDirectSignaling(pm.peer, localId)
    router.setHost(hostId)

    const conn = connection(hostId)
    open(conn)
    conn.send.mockClear()

    conn.emit('data', {
      __liraSignal: 1,
      message: {
        type: 'ANSWER',
        src: hostId,
        dst: localId,
        payload: { type: 'media', connectionId: 'mc_spoof', sdp: { type: 'answer', sdp: 'v=0' } },
      },
    })

    expect(handleMessage).not.toHaveBeenCalled()
    expect(router.hasLinks()).toBe(false)
  })
})
