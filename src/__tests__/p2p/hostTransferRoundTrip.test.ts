import { AsyncLocalStorage } from 'node:async_hooks'
import { afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest'

const wire = vi.hoisted(() => ({
  peers: new Map<string, any>(),
  reserved: new Map<string, number>(),
  releaseDelay: 15_000,
  registrations: [] as { actor: any; id: string; at: number }[],
  run: (actor: any, callback: () => any): any => callback(),
}))

vi.mock('peerjs', () => {
  class Connection {
    open = false
    closed = false
    other: Connection | null = null
    metadata: any
    handlers = new Map<string, ((...args: any[]) => void)[]>()
    constructor(public actor: any, public peer: string) {}
    on(event: string, callback: (...args: any[]) => void) {
      this.handlers.set(event, [...(this.handlers.get(event) || []), callback])
      return this
    }
    emit(event: string, ...args: any[]) {
      wire.run(this.actor, () => {
        for (const callback of this.handlers.get(event) || []) callback(...args)
      })
    }
    send(message: any) {
      if (!this.open) throw new Error('Connection closed')
      const copy = structuredClone(message)
      setTimeout(() => { if (this.other?.open) this.other.emit('data', copy) }, 5)
    }
    close() {
      if (this.closed) return
      this.closed = true
      this.open = false
      this.emit('close')
      const other = this.other
      if (other && !other.closed) setTimeout(() => other.close(), 5)
    }
  }
  class Peer {
    destroyed = false
    open = false
    actor = context.getStore()!
    registered = false
    connections: Connection[] = []
    handlers = new Map<string, ((...args: any[]) => void)[]>()
    constructor(public id: string) {
      wire.registrations.push({ actor: this.actor, id, at: Date.now() })
      setTimeout(() => {
        if (this.destroyed) return
        if (wire.peers.has(id) || (wire.reserved.get(id) || 0) > Date.now()) {
          this.emit('error', { type: 'unavailable-id', message: 'ID is taken' })
          return
        }
        wire.peers.set(id, this)
        this.registered = true
        this.open = true
        this.emit('open', id)
      }, 5)
    }
    on(event: string, callback: (...args: any[]) => void) {
      this.handlers.set(event, [...(this.handlers.get(event) || []), callback])
      return this
    }
    emit(event: string, ...args: any[]) {
      wire.run(this.actor, () => {
        for (const callback of this.handlers.get(event) || []) callback(...args)
      })
    }
    removeAllListeners() { this.handlers.clear() }
    destroy() {
      if (this.destroyed) return
      this.destroyed = true
      if (this.registered && wire.peers.get(this.id) === this) {
        wire.peers.delete(this.id)
        // Model the delayed release observed in the signaling logs for both
        // the former host ID and the selected participant's retired client ID.
        wire.reserved.set(this.id, Date.now() + wire.releaseDelay)
      }
      for (const connection of this.connections) connection.close()
      this.emit('close')
    }
    connect(id: string, options?: any) {
      const outbound = new Connection(this.actor, id)
      this.connections.push(outbound)
      setTimeout(() => {
        const recipient = wire.peers.get(id) as Peer | undefined
        if (!recipient || this.destroyed || outbound.closed) return
        const inbound = new Connection(recipient.actor, this.id)
        inbound.metadata = options?.metadata
        recipient.connections.push(inbound)
        outbound.other = inbound
        inbound.other = outbound
        bindTestSession(this.actor, outbound, recipient.actor)
        bindTestSession(recipient.actor, inbound, this.actor)
        recipient.emit('connection', inbound)
        outbound.open = inbound.open = true
        inbound.emit('open')
        outbound.emit('open')
      }, 5)
      return outbound
    }
  }
  return { default: Peer }
})
vi.mock('../../services/publicRoomsService', () => ({
  PublicRoomsService: { getInstance: () => ({ stopHosting: vi.fn(), startHosting: vi.fn(), updateHosting: vi.fn() }) },
}))

import Peer from 'peerjs'
import { PeerManager } from '../../p2p/PeerManager'
import { useGameStore } from '../../store/useGameStore'
import { createEphemeralIdentityForTests, type LocalIdentity } from '../../crypto/identityStore'
import { createRoomOwnerProof, type RoomOwnerProof } from '../../p2p/hostTransferAuth'
import { RoomControlChannel } from '../../p2p/roomControl'

const HOST = 'lira-TEST-host'
const CLIENT = 'lira-TEST-peer-selected'
const GUEST = 'lira-TEST-peer-guest'
type Actor = { state: ReturnType<typeof useGameStore.getState>; manager: any }
const actors: Actor[] = []
const context = new AsyncLocalStorage<Actor>()
const initialState = useGameStore.getState()
const getState = useGameStore.getState
const setState = useGameStore.setState
let ownerIdentity: LocalIdentity
let selectedIdentity: LocalIdentity
let guestIdentity: LocalIdentity
let proof: RoomOwnerProof

function bindTestSession(recipient: Actor, connection: { peer: string }, sender: Actor) {
  const { publicKeyB64, fingerprint } = sender.manager.localIdentity as LocalIdentity
  const session = { remoteIdentityPub: publicKeyB64, remoteFingerprint: fingerprint, rootKey: new Uint8Array(32) }
  const channel = new RoomControlChannel()
  channel.session = session as NonNullable<RoomControlChannel['session']>
  recipient.manager.roomControlChannels.set(connection, channel)
  recipient.manager.testSessions.set(connection.peer, session)
}

beforeAll(async () => {
  [ownerIdentity, selectedIdentity, guestIdentity] = await Promise.all([
    createEphemeralIdentityForTests(), createEphemeralIdentityForTests(), createEphemeralIdentityForTests(),
  ])
  proof = await createRoomOwnerProof('TEST', ownerIdentity)
})

beforeEach(() => {
  vi.useFakeTimers()
  vi.setSystemTime(100_000)
  for (const method of ['log', 'warn', 'error', 'debug'] as const) vi.spyOn(console, method).mockImplementation(() => {})
  actors.length = 0
  wire.peers.clear(); wire.reserved.clear(); wire.registrations.length = 0
  wire.releaseDelay = 15_000
  function withStore<T>(actor: Actor, callback: () => T) {
    const previousState = getState()
    setState(actor.state, true)
    try { return callback() }
    finally {
      actor.state = getState()
      setState(previousState, true)
    }
  }
  wire.run = (actor, callback) => context.run(actor, callback)
  // Each simulated renderer keeps its own state through the async signature checks.
  vi.spyOn(useGameStore, 'getState').mockImplementation(() => {
    const actor = context.getStore()
    if (!actor) return getState()
    return new Proxy(actor.state, { get: (state, key: keyof Actor['state']) => {
      const value = state[key]
      return typeof value === 'function' ? (...args: any[]) => withStore(actor, () => (value as Function)(...args)) : value
    } })
  })
  vi.spyOn(useGameStore, 'setState').mockImplementation(((...args: Parameters<typeof setState>) => {
    const actor = context.getStore()
    if (actor) withStore(actor, () => setState(...args))
    else setState(...args)
  }) as typeof setState)
  const timeout = globalThis.setTimeout
  const interval = globalThis.setInterval
  vi.spyOn(globalThis, 'setTimeout').mockImplementation(((callback: any, delay: number, ...args: any[]) => {
    const actor = context.getStore()
    return timeout(() => actor ? wire.run(actor, () => callback(...args)) : callback(...args), delay)
  }) as typeof setTimeout)
  vi.spyOn(globalThis, 'setInterval').mockImplementation(((callback: any, delay: number, ...args: any[]) => {
    const actor = context.getStore()
    return interval(() => actor ? wire.run(actor, () => callback(...args)) : callback(...args), delay)
  }) as typeof setInterval)
})

afterEach(() => {
  for (const actor of actors) wire.run(actor, () => actor.manager.disconnect())
  vi.clearAllTimers()
  vi.restoreAllMocks()
  vi.useRealTimers()
  useGameStore.setState(initialState, true)
})

function renderer(id: string, isHost: boolean, hasInvite = true) {
  const actor = { state: { ...initialState, remotePlayers: {}, isOwner: isHost, isHost, isConnected: true,
    connectionStatus: 'connected' as const, connectionHostId: HOST, roomId: 'TEST', isRoomPublic: false,
    localPlayer: { ...initialState.localPlayer, id, gameId: `game-${id}`, name: isHost ? 'Owner' : 'Selected',
      isOwner: isHost, isHost, role: isHost ? 'owner' as const : 'member' as const } }, manager: null as any }
  actors.push(actor)
  wire.run(actor, () => {
    const sessions = new Map()
    actor.manager = Object.assign(Object.create(PeerManager.prototype), {
      peer: new Peer(id), roomCode: 'TEST', isHost, isIntentionalDisconnect: false,
      manualConnections: new Set(), manualGeneration: 0,
      connections: new Map(), mediaCalls: new Map(), peerLastSeen: new Map(), pendingHeartbeats: new Map(),
      roomControlChannels: new WeakMap(),
      liveVoiceCalls: new Map(), incomingLiveVoiceCalls: new Map(), liveVoiceRetryTimers: new Map(),
      liveVoiceReadyTimers: new Map(), liveVoiceRetryCounts: new Map(), pendingZoneCalls: new Map(),
      zoneCallTimer: null, heartbeatInterval: null, staleCheckInterval: null, hostRecovery: null,
      hostTransfer: null, preparedHostTransfer: null, signalingReconnectTimer: null, signalingReconnectAttempts: 0,
      roomOwnerProof: isHost ? proof : null, expectedHostKeyFp: isHost ? null : ownerIdentity.fingerprint,
      expectedOwnerKeyFp: !isHost && hasInvite ? ownerIdentity.fingerprint : null,
      acceptedHostTransfers: new Map(), e2eeInboundQueues: new Map(),
      ownerReadyConnections: new WeakMap(),
      localIdentity: isHost ? ownerIdentity : id === GUEST ? guestIdentity : selectedIdentity,
      testSessions: sessions, e2eeSessions: { getSession: sessions.get.bind(sessions), removePeer: sessions.delete.bind(sessions), clear: sessions.clear.bind(sessions) },
      currentSignalingTier: 'render', djPeer: null, djMediaCalls: new Map(),
      individualLibrarySessions: new WeakMap(), individualLibraryPeers: new WeakSet(),
      individualLibraryVersions: new WeakMap(), individualLibraryReady: new WeakMap(), assetTransferQueue: Promise.resolve(),
    })
    vi.spyOn(actor.manager, 'checkZoneCallEligibility').mockImplementation(() => {})
    vi.spyOn(actor.manager, 'endMediaCallWithPeer').mockImplementation(() => {})
    vi.spyOn(actor.manager, 'initiateE2EEHandshake').mockImplementation((_: string, connection: any) => {
      if (actor.manager.isHost && actor.manager.roomOwnerProof) actor.manager.sendToPeer(connection, {
        type: 'HOST_TRANSFER', senderId: HOST, timestamp: Date.now(), payload: { ...actor.manager.roomOwnerProof, id: 'room-owner' },
      })
    })
    actor.manager.setupPeerListeners()
    actor.manager.startHeartbeat()
  })
  return actor
}

async function connectedRenderers() {
  const owner = renderer(HOST, true)
  const selected = renderer(CLIENT, false)
  await vi.advanceTimersByTimeAsync(10)
  wire.run(selected, () => selected.manager.setupDataConnection(selected.manager.peer.connect(HOST)))
  await vi.advanceTimersByTimeAsync(30)
  await vi.waitFor(() => expect(selected.state.hostTransferAvailable).toBe(true))
  expect(owner.state.remotePlayers[CLIENT]?.gameId).toBe(`game-${CLIENT}`)
  expect(selected.state.remotePlayers[HOST]?.gameId).toBe(`game-${HOST}`)
  return { owner, selected }
}

it('keeps the room connected when a guest joins by code and restores transfer availability on departure', async () => {
  const { owner, selected } = await connectedRenderers()
  const guest = renderer(GUEST, false, false)
  guest.manager.expectedHostKeyFp = null
  await vi.advanceTimersByTimeAsync(10)
  wire.run(guest, () => guest.manager.setupDataConnection(guest.manager.peer.connect(HOST)))
  await vi.waitFor(() => expect(owner.state.remotePlayers[GUEST]).toBeDefined())
  expect(guest.manager.roomOwnerProof).toBeNull()
  expect(owner.state.hostTransferAvailable).toBe(false)
  await expect(wire.run(owner, () => owner.manager.transferConnectionHost(CLIENT))).rejects.toThrow('convite')
  expect(owner.state).toMatchObject({ isHost: true, isConnected: true })
  expect(selected.manager.preparedHostTransfer).toBeNull()

  wire.run(guest, () => guest.manager.disconnect())
  await vi.waitFor(() => expect(owner.state.hostTransferAvailable).toBe(true))
})

it.each([0, 15_000, 30_000])('completes a two-renderer handoff when signaling reserves retired IDs for %i ms', async releaseDelay => {
  wire.releaseDelay = releaseDelay
  const { owner, selected } = await connectedRenderers()
  let outcome = 'pending'
  const pending = wire.run(owner, () => owner.manager.transferConnectionHost(CLIENT))
    .then(() => { outcome = 'confirmed' }, (error: Error) => { outcome = error.message })
  await vi.waitFor(() => expect(selected.manager.preparedHostTransfer?.targetPeerId).toBe(CLIENT))
  const selectedConn = selected.manager.connections.get(HOST)
  await selected.manager.roomControlChannels.get(selectedConn)?.outbound
  await vi.advanceTimersByTimeAsync(10)
  await owner.manager.e2eeInboundQueues.get(CLIENT)
  await vi.advanceTimersByTimeAsync(50_000)
  expect(outcome).toBe('confirmed')
  await pending
  expect(selected.state).toMatchObject({ isHost: true, isOwner: false, connectionHostId: HOST,
    localPlayer: { id: HOST, gameId: `game-${CLIENT}` } })
  expect(owner.state).toMatchObject({ isHost: false, isOwner: true, connectionHostId: HOST })
  expect(owner.state.remotePlayers[HOST]).toMatchObject({ gameId: `game-${CLIENT}`, isHost: true })
  expect(Object.values(selected.state.remotePlayers)).toContainEqual(expect.objectContaining({ gameId: `game-${HOST}`, isOwner: true }))
})

it('recovers the room without confirming a handoff if the selected renderer exits while registration is blocked', async () => {
  const { owner, selected } = await connectedRenderers()
  let outcome = 'pending'
  const pending = wire.run(owner, () => owner.manager.transferConnectionHost(CLIENT))
    .then(() => { outcome = 'confirmed' }, () => { outcome = 'failed' })
  await vi.waitFor(() => expect(selected.manager.preparedHostTransfer?.targetPeerId).toBe(CLIENT))
  await vi.advanceTimersByTimeAsync(2000)
  wire.run(selected, () => selected.manager.disconnect())
  const claimsAtExit = wire.registrations.filter(entry => entry.actor === selected).length
  await vi.advanceTimersByTimeAsync(60_000)
  await pending
  expect(outcome).toBe('failed')
  expect(owner.state).toMatchObject({ isConnected: true, isHost: true, isOwner: true, connectionHostId: HOST })
  expect(selected.state.isConnected).toBe(false)
  expect(wire.registrations.filter(entry => entry.actor === selected)).toHaveLength(claimsAtExit)
})
