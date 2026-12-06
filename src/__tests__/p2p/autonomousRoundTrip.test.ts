import { afterEach, beforeEach, expect, it, vi } from 'vitest'

// Model the PeerJS signaling protocol while keeping every packet inside this
// test. Neither a browser nor a network socket is started.
const { TestPeer } = vi.hoisted(() => {
  const peers = new Map<string, any>()
  class Events {
    handlers = new Map<string, Function[]>()
    on(name: string, fn: Function) { this.handlers.set(name, [...this.handlers.get(name) || [], fn]); return this }
    emit(name: string, ...args: any[]) { for (const fn of this.handlers.get(name) || []) fn(...args) }
    removeAllListeners() { this.handlers.clear() }
  }
  class Conn extends Events {
    open = false
    sent: any[] = []
    readonly peerConnection: EventTarget
    constructor(readonly provider: any, readonly peer: string, readonly connectionId: string, readonly metadata: any, inbound = false) {
      super()
      this.peerConnection = Object.assign(new EventTarget(), {
        localDescription: { sdp: `a=fingerprint:sha-256 ${inbound ? '22:22' : '11:11'}` },
        remoteDescription: { sdp: `a=fingerprint:sha-256 ${inbound ? '11:11' : '22:22'}` },
      })
    }
    send(value: any) {
      this.sent.push(value)
      queueMicrotask(() => peers.get(this.peer)?.links.get(this.connectionId)?.emit('data', value))
    }
    close() { this.open = false; this.emit('close') }
  }
  class TestPeer extends Events {
    static networkAttempts = 0
    _disconnected = false
    _id: string
    open = false
    destroyed = false
    links = new Map<string, Conn>()
    socket: any
    get id() { return this._id }
    get disconnected() { return this._disconnected }
    constructor(id: string) {
      super(); this._id = id; peers.set(id, this)
      this.socket = (this as any)._createServerConnection()
      this.socket.start()
    }
    _createServerConnection() { TestPeer.networkAttempts++; throw new Error('No signaling server is available') }
    _handleMessage(message: any) {
      if (message.type === 'OPEN') { this.open = true; this.emit('open', this.id) }
      if (message.type === 'OFFER') {
        const conn = new Conn(this, message.src, message.payload.connectionId, message.payload.metadata, true)
        this.links.set(conn.connectionId, conn)
        this.emit('connection', conn)
        this.socket.send({ type: 'ANSWER', dst: conn.peer, payload: { connectionId: conn.connectionId } })
        conn.open = true; conn.emit('open')
      }
      if (message.type === 'ANSWER') { const conn = this.links.get(message.payload.connectionId)!; conn.open = true; conn.emit('open') }
    }
    connect(remote: string, options: any) {
      if (this.disconnected) throw new Error('PeerJS refuses calls while disconnected')
      const conn = new Conn(this, remote, `dc_${Math.random()}`, options.metadata)
      this.links.set(conn.connectionId, conn)
      this.socket.send({ type: 'OFFER', dst: remote, payload: { type: 'data', serialization: 'json', connectionId: conn.connectionId, metadata: options.metadata } })
      return conn
    }
    call = vi.fn()
    disconnect() { this._disconnected = true; this._id = null as any; this.emit('disconnected') }
    destroy() { this.destroyed = true; this.socket.close(); this.removeAllListeners(); peers.delete(this.id) }
  }
  return { TestPeer }
})
vi.mock('peerjs', () => ({ default: TestPeer }))
vi.mock('../../p2p/cloudflareTurn', () => ({ loadCloudflareIceServers: vi.fn(async () => []) }))
vi.mock('../../p2p/meteredTurn', () => ({ loadMeteredIceServers: vi.fn(async () => []) }))
import { PeerManager } from '../../p2p/PeerManager'
import { useGameStore } from '../../store/useGameStore'
import { decodeAllInvite, decodeDirectInvite, encodeDirectInvite, type DirectInvite } from '../../p2p/directInvite'
import { loadCloudflareIceServers } from '../../p2p/cloudflareTurn'
import { loadMeteredIceServers } from '../../p2p/meteredTurn'
import { createEphemeralIdentityForTests } from '../../crypto/identityStore'
import { createRoomOwnerProof } from '../../p2p/hostTransferAuth'
import { E2EESessionManager } from '../../crypto/sessionManager'

class Channel extends EventTarget {
  readyState = 'connecting'
  bufferedAmount = 0
  remote?: Channel
  label = 'lira-direct-signaling'
  send(data: string) { queueMicrotask(() => this.remote?.dispatchEvent(new MessageEvent('message', { data }))) }
  close() {
    if (this.readyState === 'closed') return
    this.readyState = 'closed'; this.dispatchEvent(new Event('close')); this.remote?.close()
  }
}
const pcs = new Map<string, PC>()
class PC extends EventTarget {
  id = crypto.randomUUID()
  iceGatheringState = 'complete'
  connectionState = 'new'
  localDescription: any
  remoteDescription: any
  channel?: Channel
  constructor(readonly config: RTCConfiguration) { super(); pcs.set(this.id, this) }
  createDataChannel() { return this.channel = new Channel() }
  async createOffer() { return { type: 'offer', sdp: `v=0\r\ns=${this.id}` } }
  async createAnswer() { return { type: 'answer', sdp: `v=0\r\ns=${this.id}` } }
  async setLocalDescription(value: any) { this.localDescription = value }
  async setRemoteDescription(value: any) {
    this.remoteDescription = value
    if (value.type === 'offer') {
      const host = pcs.get(value.sdp.split('s=')[1])!
      this.channel = new Channel()
      this.channel.remote = host.channel; host.channel!.remote = this.channel
      const event = Object.assign(new Event('datachannel'), { channel: this.channel })
      this.dispatchEvent(event)
    } else {
      for (const channel of [this.channel!, this.channel!.remote!]) {
        channel.readyState = 'open'; channel.dispatchEvent(new Event('open'))
      }
    }
  }
  close() { this.connectionState = 'closed'; this.channel?.close() }
}
const original = useGameStore.getState()
let host: PeerManager, guest: PeerManager
beforeEach(() => {
  vi.useFakeTimers()
  vi.stubGlobal('RTCPeerConnection', PC)
  host = new (PeerManager as any)(); guest = new (PeerManager as any)()
  for (const manager of [host, guest]) vi.spyOn(manager as any, 'startHeartbeat').mockImplementation(() => {})
  TestPeer.networkAttempts = 0
})
afterEach(() => {
  host.disconnect(); guest.disconnect(); pcs.clear()
  vi.clearAllTimers(); vi.useRealTimers(); vi.unstubAllGlobals(); vi.restoreAllMocks(); useGameStore.setState(original)
})

it('connects two room managers by offer/answer, synchronizes room data and uses no signaling server', async () => {
  for (const manager of [host, guest]) {
    const identity = await createEphemeralIdentityForTests()
    ;(manager as any).localIdentity = identity
    ;(manager as any).e2eeSessions = new E2EESessionManager(async () => identity)
  }
  await host.createRoom('ROOM', { ...original.localPlayer, name: 'Host' }, { connectionMode: 'direct' })
  const offer = await host.createDirectInvite()
  expect(decodeDirectInvite(offer).hostKeyFp).toBeDefined()
  const applyRoomControl = vi.spyOn(guest as any, 'applyRoomControl')
  const sessions = host.getE2EESessionManager()
  const handleHandshake = sessions.handleHandshake.bind(sessions)
  let releaseProof!: () => void
  const proofGate = new Promise<void>(resolve => { releaseProof = resolve })
  const proveIdentity = vi.spyOn(sessions, 'handleHandshake').mockImplementation(async (payload, context) => {
    if (payload.phase === 'init') await proofGate
    return handleHandshake(payload, context)
  })
  const result = await guest.prepareDirectJoin(offer, { ...original.localPlayer, name: 'Guest' })
  const finished = vi.fn()
  void result.connected.then(finished, finished)
  expect((guest as any).connections.size).toBe(0)
  await host.acceptDirectAnswer(result.answer)
  await vi.waitFor(() => expect(proveIdentity).toHaveBeenCalledWith(expect.objectContaining({ phase: 'init' }), expect.any(Object)))
  expect(useGameStore.getState().isConnected).toBe(false)
  expect(finished).not.toHaveBeenCalled()
  releaseProof()
  await expect(result.connected).resolves.toBeUndefined()
  const { guest: guestId, host: hostId } = decodeDirectInvite(offer)
  expect((host as any).connections.get(guestId).open).toBe(true)
  expect((guest as any).connections.get(hostId).open).toBe(true)
  await vi.waitFor(() => expect(applyRoomControl).toHaveBeenCalledWith(
    expect.objectContaining({ type: 'MAP_SYNC', roomControlProof: expect.any(Object) }), hostId, expect.any(Object)))
  expect(TestPeer.networkAttempts).toBe(0)
})

it('automatically creates a direct room when constructing every server transport fails', async () => {
  await expect(host.createRoom('ROOM', original.localPlayer)).resolves.toBe('ROOM')
  expect(host.getSignalingTier()).toBe('direct')
  expect(TestPeer.networkAttempts).toBe(2)
})

it('preserves the creator identity when a successor host recreates its signaling connection', async () => {
  const creator = await createEphemeralIdentityForTests()
  const proof = await createRoomOwnerProof('ROOM', creator)
  await host.createRoom('ROOM', original.localPlayer, { connectionMode: 'direct' })
  const manager = host as any
  const oldPeer = manager.peer
  manager.roomOwnerProof = proof
  manager.roomOwnerProofPending = null
  manager.currentSignalingTier = 'render'
  useGameStore.setState(state => ({ isOwner: false, localPlayer: { ...state.localPlayer, isOwner: false } }))

  vi.spyOn(TestPeer.prototype as any, '_createServerConnection').mockImplementationOnce(function (this: any) {
    return {
      start: () => queueMicrotask(() => this._handleMessage({ type: 'OPEN' })),
      send: vi.fn(),
      close: vi.fn(),
    }
  })
  oldPeer.destroy()
  host.reconnect()
  await vi.advanceTimersByTimeAsync(0)
  expect(manager.peer).not.toBe(oldPeer)
  expect(useGameStore.getState()).toMatchObject({ isConnected: true, isHost: true, isOwner: false })
  const invite = decodeAllInvite(await host.createAllInvite())
  expect(invite.ownerKeyFp).toBe(creator.fingerprint)
  expect(invite.hostKeyFp).toBe(host.getRoomHostKeyFp())
  expect(invite.hostKeyFp).not.toBe(invite.ownerKeyFp)
})

it('keeps a copied complete invitation usable after opening and closing the manual invitation panel', async () => {
  await host.createRoom('ROOM', original.localPlayer, { connectionMode: 'direct' })
  const first = decodeAllInvite(await host.createAllInvite())
  const second = decodeAllInvite(await host.createAllInvite())
  expect(first.ownerKeyFp).toBe(host.getRoomHostKeyFp())
  expect(first.direct?.ownerKeyFp).toBe(first.ownerKeyFp)
  expect(first.direct?.session).not.toBe(second.direct?.session)
  await host.createDirectInvite()
  host.cancelDirectInvite()
  expect(first.hostKeyFp).toBeDefined()
  const offer = await guest.joinAllInvite({ ...first, direct: { ...first.direct!, hostKeyFp: undefined } }, original.localPlayer)
  expect(decodeDirectInvite(offer!).hostKeyFp).toBe(first.hostKeyFp)
  expect(decodeDirectInvite(offer!).ownerKeyFp).toBe(first.ownerKeyFp)
  const result = await guest.prepareDirectJoin(offer!, original.localPlayer)
  expect((guest as any).expectedOwnerKeyFp).toBe(first.ownerKeyFp)
  await host.acceptDirectAnswer(result.answer)
  await vi.advanceTimersByTimeAsync(0)
  await expect(result.connected).resolves.toBeUndefined()
  expect((host as any).connections.get(first.direct?.guest).open).toBe(true)
})

it('rejects a complete invitation with conflicting host identities before trying a route', async () => {
  await host.createRoom('ROOM', original.localPlayer, { connectionMode: 'direct' })
  const invite = decodeAllInvite(await host.createAllInvite())
  const conflicting = { ...invite, signaling: 'render' as const, hostKeyFp: 'a'.repeat(64),
    direct: { ...invite.direct!, hostKeyFp: 'b'.repeat(64) } }

  await expect(guest.joinAllInvite(conflicting, original.localPlayer)).rejects.toThrow(/identidade do anfitrião diverge/i)
  expect(TestPeer.networkAttempts).toBe(0)
})

it('closes the manual transport when the host does not match the expected identity', async () => {
  await host.createRoom('ROOM', original.localPlayer, { connectionMode: 'direct' })
  const offer = decodeDirectInvite(await host.createDirectInvite())
  const result = await guest.prepareDirectJoin(encodeDirectInvite({ ...offer, hostKeyFp: 'f'.repeat(64) }), original.localPlayer)
  const rejected = expect(result.connected).rejects.toThrow(/identidade do anfitrião/i)
  const guestPc = [...pcs.values()].at(-1)!

  await host.acceptDirectAnswer(result.answer)
  await rejected

  expect(guestPc.connectionState).toBe('closed')
  expect(guest.getPeerId()).toBeNull()
  expect(useGameStore.getState().isConnected).toBe(false)
})

it('expires individual and complete invitations without closing an established direct connection', async () => {
  await host.createRoom('ROOM', original.localPlayer, { connectionMode: 'direct' })
  const connectedOffer = await host.createDirectInvite()
  const result = await guest.prepareDirectJoin(connectedOffer, original.localPlayer)
  await host.acceptDirectAnswer(result.answer)
  await vi.advanceTimersByTimeAsync(0)
  await expect(result.connected).resolves.toBeUndefined()

  const individual = decodeDirectInvite(await host.createDirectInvite())
  const complete = decodeAllInvite(await host.createAllInvite())
  expect(complete.direct).toBeDefined()
  expect(host.expirePendingDirectInvites()).toBe(2)
  const answer = (offer: DirectInvite) => encodeDirectInvite({ ...offer, kind: 'answer', description: { type: 'answer', sdp: 'v=0' } })
  await expect(host.acceptDirectAnswer(answer(individual))).rejects.toThrow(/convite/i)
  await expect(host.acceptDirectAnswer(answer(complete.direct!))).rejects.toThrow(/convite/i)
  expect((host as any).connections.get(decodeDirectInvite(connectedOffer).guest).open).toBe(true)
  expect(host.expirePendingDirectInvites()).toBe(0)
})

it('expires a complete invitation while its relay credentials are still loading', async () => {
  await host.createRoom('ROOM', original.localPlayer, { connectionMode: 'direct' })
  let finish!: (servers: RTCIceServer[]) => void
  vi.mocked(loadCloudflareIceServers).mockImplementationOnce(() => new Promise(resolve => { finish = resolve }))
  const pending = host.createAllInvite()
  const rejected = expect(pending).rejects.toThrow(/gerar um convite/i)
  host.expirePendingDirectInvites()
  finish([])
  await rejected
  expect((host as any).manualConnections.size).toBe(0)
})

it('offers manual connection instead of silently creating a separate room when all join servers fail', async () => {
  await expect(guest.joinRoom('ROOM', original.localPlayer)).rejects.toThrow(/convite.*diret|rede local/i)
  expect(TestPeer.networkAttempts).toBe(2)
  expect((guest as any).isHost).toBe(false)
})

it('cancels a guest waiting for the host to paste its answer and releases the bootstrap channel', async () => {
  await host.createRoom('ROOM', original.localPlayer, { connectionMode: 'direct' })
  const offer = await host.createDirectInvite()
  const result = await guest.prepareDirectJoin(offer, original.localPlayer)
  const outcome = result.connected.catch(error => error)
  guest.disconnect()
  expect((await outcome).message).toContain('cancelada')
  expect([...pcs.values()].some(pc => pc.connectionState === 'closed')).toBe(true)
  expect(TestPeer.networkAttempts).toBe(0)
})

it('rejects a manual join immediately if the bootstrap fails', async () => {
  await host.createRoom('ROOM', original.localPlayer, { connectionMode: 'direct' })
  const offer = await host.createDirectInvite()
  const result = await guest.prepareDirectJoin(offer, original.localPlayer)
  const outcome = result.connected.catch(error => error)
  const guestPc = [...pcs.values()].at(-1)!
  guestPc.connectionState = 'failed'
  guestPc.dispatchEvent(new Event('connectionstatechange'))
  await vi.advanceTimersByTimeAsync(0)
  expect((await outcome).message).toMatch(/direta|rede|conexão/i)
  expect(guest.getPeerId()).toBeNull()
})

it('does not publish an invitation cancelled while relay credentials were loading', async () => {
  await host.createRoom('ROOM', original.localPlayer, { connectionMode: 'direct' })
  let finish!: (servers: RTCIceServer[]) => void
  vi.mocked(loadCloudflareIceServers).mockImplementationOnce(() => new Promise(resolve => { finish = resolve }))
  const pending = host.createDirectInvite()
  host.cancelDirectInvite()
  finish([])
  await expect(pending).rejects.toThrow(/cancelad/i)
  expect((host as any).manualConnections.size).toBe(0)
})

it('does not disconnect a newer room when an older manual join finishes loading late', async () => {
  await host.createRoom('ROOM', original.localPlayer, { connectionMode: 'direct' })
  const offer = await host.createDirectInvite()
  let finish!: (servers: RTCIceServer[]) => void
  vi.mocked(loadCloudflareIceServers).mockImplementationOnce(() => new Promise(resolve => { finish = resolve }))
  const pending = guest.prepareDirectJoin(offer, original.localPlayer)
  await guest.createRoom('NEW', original.localPlayer, { connectionMode: 'direct' })
  finish([])
  await expect(pending).rejects.toThrow()
  expect(guest.getPeerId()).toMatch(/^lira-NEW-s-[a-f0-9]{32}-host$/)
  expect((guest as any).peer.destroyed).toBe(false)
})

it('does not wait for Metered in manual connections or ALM ICE when Cloudflare responds, and falls back when Cloudflare is empty', async () => {
  await host.createRoom('ROOM', original.localPlayer, { connectionMode: 'direct' })
  const cfServer: RTCIceServer = { urls: 'turn:turn.cloudflare.com:3478?transport=udp', username: 'cf', credential: 'pw' }
  const meteredServer: RTCIceServer = { urls: 'turn:global.relay.metered.ca:80', username: 'mt', credential: 'pw' }

  try {
    vi.mocked(loadCloudflareIceServers).mockResolvedValue([cfServer])
    vi.mocked(loadMeteredIceServers).mockImplementation(() => new Promise(() => {}))
    vi.mocked(loadMeteredIceServers).mockClear()

    await host.createDirectInvite()
    const invitePc = [...pcs.values()].at(-1)!
    expect(invitePc.config.iceServers).toContainEqual(cfServer)
    expect(loadMeteredIceServers).not.toHaveBeenCalled()

    const almConfig = await (host as any).alm.deps.ice()
    expect(almConfig.iceServers).toContainEqual(cfServer)
    expect(loadMeteredIceServers).not.toHaveBeenCalled()

    vi.mocked(loadCloudflareIceServers).mockResolvedValue([])
    vi.mocked(loadMeteredIceServers).mockResolvedValue([meteredServer])

    await host.createDirectInvite()
    const fallbackInvitePc = [...pcs.values()].at(-1)!
    expect(fallbackInvitePc.config.iceServers).toContainEqual(meteredServer)

    const fallbackAlmConfig = await (host as any).alm.deps.ice()
    expect(fallbackAlmConfig.iceServers).toContainEqual(meteredServer)
  } finally {
    vi.mocked(loadCloudflareIceServers).mockResolvedValue([])
    vi.mocked(loadMeteredIceServers).mockResolvedValue([])
  }
})
