import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createEphemeralIdentityForTests, resetLocalIdentityForTests } from '../../crypto/identityStore'
import { E2EESessionManager } from '../../crypto/sessionManager'
import { PeerManager } from '../../p2p/PeerManager'
import { processNetworkMessage } from '../../p2p/messageHandlers'
import { RoomControlChannel, RoomKnocks } from '../../p2p/roomControl'
import { useGameStore } from '../../store/useGameStore'
import { useMapStore } from '../../store/useMapStore'
import { useSecurityStore } from '../../store/useSecurityStore'
import type { RoomKnockRequest } from '../../types/game'
import type { MapData, PrivateZone } from '../../types/map'
import type { NetworkMessage } from '../../types/p2p'

vi.mock('../../data/nativeAssets.json', () => ({ default: { categories: [], assets: [] } }))

const HOST = 'lira-ROOM42-host'
const GUEST_A = 'lira-ROOM42-peer-alice'
const GUEST_MOD = 'lira-ROOM42-peer-mod'
const GUEST_EVIL = 'lira-ROOM42-peer-evil'
const ZONE_ID = 'locked-zone-auth'

function makeZone(overrides: Partial<PrivateZone> = {}): PrivateZone {
  return {
    id: ZONE_ID,
    name: 'Sala Segura',
    color: '#ef4444',
    x: 10,
    y: 10,
    width: 8,
    height: 8,
    hasWalls: true,
    isLocked: true,
    allowKnock: true,
    authorizedPeers: [],
    admins: ['Mod'],
    ...overrides,
  }
}

function makeMap(zone: PrivateZone): MapData {
  return {
    id: 'map-auth',
    name: 'Map Auth',
    width: 30,
    height: 30,
    tileSize: 32,
    spawnPoint: { x: 2, y: 2 },
    floors: Array(30).fill(null).map(() => Array(30).fill('wood_parquet')),
    walls: Array(30).fill(null).map(() => Array(30).fill(null)),
    furniture: [],
    zones: [zone],
  }
}

async function linkSessions(aId: string, bId: string) {
  const aIdentity = await createEphemeralIdentityForTests()
  const bIdentity = await createEphemeralIdentityForTests()
  const aMgr = new E2EESessionManager(async () => aIdentity)
  const bMgr = new E2EESessionManager(async () => bIdentity)
  const aDtls = { local: `dtls-${aId}`, remote: `dtls-${bId}` }
  const bDtls = { local: `dtls-${bId}`, remote: `dtls-${aId}` }
  const init = await aMgr.startHandshake(bId, aId, aDtls)
  const bRes = await bMgr.handleHandshake(init, { localId: bId, remotePeerId: aId, dtls: bDtls })
  if (!bRes.ok || !bRes.reply) throw new Error('handshake B failed')
  const aRes = await aMgr.handleHandshake(bRes.reply, { localId: aId, remotePeerId: bId, dtls: aDtls })
  if (!aRes.ok) throw new Error('handshake A failed')
  return { aIdentity, bIdentity, aSession: aRes.session, bSession: bRes.session }
}

const originalGame = useGameStore.getState()
const originalMap = useMapStore.getState()

describe('ROOM_KNOCK_REQUEST / ROOM_KNOCK_RESPONSE authentication & abuse logging (Issue #284)', () => {
  beforeEach(() => {
    resetLocalIdentityForTests()
    useSecurityStore.getState().reset()
    useMapStore.setState({ mapData: makeMap(makeZone()), activeHouseId: null })
    useGameStore.setState({
      isHost: false,
      isOwner: false,
      connectionHostId: HOST,
      localPlayer: {
        ...originalGame.localPlayer,
        id: GUEST_A,
        gameId: 'u-alice',
        name: 'Alice',
        currentZoneId: null,
      },
      remotePlayers: {},
      pendingKnocks: [],
      myKnockStatus: {},
    })
  })

  afterEach(() => {
    useGameStore.setState(originalGame, true)
    useMapStore.setState(originalMap, true)
    useSecurityStore.getState().reset()
    resetLocalIdentityForTests()
    vi.restoreAllMocks()
  })

  it('rejects unverified knock messages in processNetworkMessage and records abuse attempts', () => {
    const broadcast = vi.fn()
    const unsignedReq: NetworkMessage = {
      type: 'ROOM_KNOCK_REQUEST',
      senderId: GUEST_EVIL,
      timestamp: Date.now(),
      payload: {
        id: 'forged-req-1',
        zoneId: ZONE_ID,
        zoneName: 'Sala Segura',
        requesterId: GUEST_EVIL,
        requesterName: 'Evil',
        timestamp: Date.now(),
      },
    }
    const unsignedResp: NetworkMessage = {
      type: 'ROOM_KNOCK_RESPONSE',
      senderId: HOST,
      timestamp: Date.now(),
      payload: {
        requestId: 'forged-req-1',
        zoneId: ZONE_ID,
        requesterId: GUEST_EVIL,
        approved: true,
      },
    }

    processNetworkMessage(unsignedReq, HOST, false, broadcast, vi.fn(), vi.fn())
    processNetworkMessage(unsignedResp, HOST, false, broadcast, vi.fn(), vi.fn())

    expect(broadcast).not.toHaveBeenCalled()
    expect(useMapStore.getState().isPeerAuthorizedForZone(ZONE_ID, GUEST_EVIL)).toBe(false)
    const rejections = useSecurityStore.getState().knockRejections
    expect(rejections).toHaveLength(2)
    expect(rejections.map((r) => r.reason)).toEqual(['unverified_context', 'unverified_context'])
    expect(useSecurityStore.getState().alerts.some((a) => a.reason === 'knock_auth_rejected')).toBe(true)
  })

  it('logs missing, invalid, replayed, and untrusted knock signatures in PeerManager', async () => {
    const hostEvil = await linkSessions(HOST, GUEST_EVIL)
    const hostAlice = await linkSessions(HOST, GUEST_A)
    const manager = new (PeerManager as any)()
    const evilConn = { peer: GUEST_EVIL, open: true, send: vi.fn() }
    const aliceConn = { peer: GUEST_A, open: true, send: vi.fn() }
    Object.assign(manager, {
      isHost: true,
      peer: { id: HOST },
      roomCode: 'ROOM42',
      localIdentity: hostEvil.aIdentity,
      connections: new Map([
        [GUEST_EVIL, evilConn],
        [GUEST_A, aliceConn],
      ]),
    })
    manager.bindRoomControl(evilConn, hostEvil.aSession)
    manager.bindRoomControl(aliceConn, hostAlice.aSession)
    useGameStore.setState({
      isHost: true,
      localPlayer: { ...originalGame.localPlayer, id: HOST, name: 'Host', currentZoneId: ZONE_ID },
      remotePlayers: {
        [GUEST_EVIL]: { ...originalGame.localPlayer, id: GUEST_EVIL, name: 'Evil' },
        [GUEST_A]: { ...originalGame.localPlayer, id: GUEST_A, name: 'Alice' },
      },
    })

    const evilChannel = new RoomControlChannel()
    evilChannel.session = hostEvil.bSession

    async function deliver(peerId: string, message: NetworkMessage) {
      manager.handleNetworkMessage(message, peerId)
      await manager.e2eeInboundQueues.get(peerId)
    }

    const baseKnock: RoomKnockRequest = {
      id: 'knock-pm-1',
      zoneId: ZONE_ID,
      zoneName: 'Sala Segura',
      requesterId: GUEST_EVIL,
      requesterName: 'Evil',
      timestamp: Date.now(),
    }

    // 1. Missing roomControlProof
    await deliver(GUEST_EVIL, {
      type: 'ROOM_KNOCK_REQUEST',
      senderId: GUEST_EVIL,
      timestamp: Date.now(),
      payload: baseKnock,
    })
    expect(useSecurityStore.getState().knockRejections.at(-1)?.reason).toBe('missing_signature')

    // 2. Sender mismatch (spoofed senderId on host connection)
    const spoofSenderSigned = await evilChannel.sign('ROOM42', GUEST_EVIL, HOST, hostEvil.bIdentity.privateKey, {
      type: 'ROOM_KNOCK_REQUEST',
      senderId: GUEST_A,
      timestamp: Date.now(),
      payload: baseKnock,
    })
    await deliver(GUEST_EVIL, spoofSenderSigned)
    expect(useSecurityStore.getState().knockRejections.at(-1)?.reason).toBe('sender_mismatch')

    // 3. Tampered payload (invalid signature)
    const validSigned = await evilChannel.sign('ROOM42', GUEST_EVIL, HOST, hostEvil.bIdentity.privateKey, {
      type: 'ROOM_KNOCK_REQUEST',
      senderId: GUEST_EVIL,
      timestamp: Date.now(),
      payload: baseKnock,
    })
    await deliver(GUEST_EVIL, {
      ...validSigned,
      payload: { ...baseKnock, requesterId: GUEST_A },
    })
    expect(useSecurityStore.getState().knockRejections.at(-1)?.reason).toBe('invalid_signature')

    // 4. Valid signed request succeeds, replay of same signed packet is rejected & logged
    await deliver(GUEST_EVIL, validSigned)
    expect(useGameStore.getState().pendingKnocks).toHaveLength(1)
    await deliver(GUEST_EVIL, validSigned)
    expect(useSecurityStore.getState().knockRejections.at(-1)?.reason).toBe('invalid_signature')

    // 5. Signed knock request with spoofed requesterId inside payload is rejected & logged
    const spoofedRequesterPacket = await evilChannel.sign('ROOM42', GUEST_EVIL, HOST, hostEvil.bIdentity.privateKey, {
      type: 'ROOM_KNOCK_REQUEST',
      senderId: GUEST_EVIL,
      timestamp: Date.now(),
      payload: { ...baseKnock, id: 'knock-pm-spoof-req', requesterId: GUEST_A },
    })
    await deliver(GUEST_EVIL, spoofedRequesterPacket)
    expect(useSecurityStore.getState().knockRejections.at(-1)?.reason).toBe('requester_mismatch')
  })

  it('logs unauthorized moderators and unbound knock responses while granting knockGrants to legitimate moderator approval', async () => {
    const modFp = 'b'.repeat(64)
    const evilFp = 'e'.repeat(64)
    const aliceFp = 'a'.repeat(64)
    useMapStore.setState({
      mapData: makeMap(makeZone({ admins: ['Evil', 'Mod'], moderatorIdentities: { Mod: modFp } })),
    })
    useGameStore.setState({
      isHost: true,
      localPlayer: { ...originalGame.localPlayer, id: HOST, name: 'Host' },
      remotePlayers: {
        [GUEST_A]: { ...originalGame.localPlayer, id: GUEST_A, name: 'Alice' },
        [GUEST_MOD]: { ...originalGame.localPlayer, id: GUEST_MOD, name: 'Mod', currentZoneId: ZONE_ID },
        [GUEST_EVIL]: {
          ...originalGame.localPlayer,
          id: GUEST_EVIL,
          name: 'Evil',
          currentZoneId: ZONE_ID,
          permissions: { canManageRoles: true },
        },
      },
    })

    const knocks = new RoomKnocks()
    const broadcast = vi.fn()
    const req: RoomKnockRequest = {
      id: 'knock-mod-1',
      zoneId: ZONE_ID,
      zoneName: 'Sala Segura',
      requesterId: GUEST_A,
      requesterName: 'Alice',
      timestamp: Date.now(),
    }

    // Alice sends knock to host
    processNetworkMessage(
      { type: 'ROOM_KNOCK_REQUEST', senderId: GUEST_A, timestamp: req.timestamp, payload: req },
      GUEST_A,
      true,
      broadcast,
      vi.fn(),
      vi.fn(),
      HOST,
      undefined,
      undefined,
      { knocks, fingerprint: aliceFp }
    )

    // Duplicate knock id is rejected & logged
    processNetworkMessage(
      { type: 'ROOM_KNOCK_REQUEST', senderId: GUEST_A, timestamp: req.timestamp, payload: req },
      GUEST_A,
      true,
      broadcast,
      vi.fn(),
      vi.fn(),
      HOST,
      undefined,
      undefined,
      { knocks, fingerprint: aliceFp }
    )
    expect(useSecurityStore.getState().knockRejections.at(-1)?.reason).toBe('replay_detected')

    // Evil (even with admins name + spoofed canManageRoles) cannot approve
    processNetworkMessage(
      {
        type: 'ROOM_KNOCK_RESPONSE',
        senderId: GUEST_EVIL,
        timestamp: Date.now(),
        payload: { requestId: 'knock-mod-1', zoneId: ZONE_ID, requesterId: GUEST_A, approved: true },
      },
      GUEST_EVIL,
      true,
      broadcast,
      vi.fn(),
      vi.fn(),
      HOST,
      undefined,
      undefined,
      { knocks, fingerprint: evilFp, requesterFingerprint: (id) => (id === GUEST_A ? aliceFp : undefined) }
    )
    expect(useMapStore.getState().mapData.zones[0].knockGrants).toBeUndefined()
    expect(useSecurityStore.getState().knockRejections.at(-1)?.reason).toBe('unauthorized_moderator')

    // Mod tries unbound requestId -> rejected & logged
    processNetworkMessage(
      {
        type: 'ROOM_KNOCK_RESPONSE',
        senderId: GUEST_MOD,
        timestamp: Date.now(),
        payload: { requestId: 'wrong-id', zoneId: ZONE_ID, requesterId: GUEST_A, approved: true },
      },
      GUEST_MOD,
      true,
      broadcast,
      vi.fn(),
      vi.fn(),
      HOST,
      undefined,
      undefined,
      { knocks, fingerprint: modFp, requesterFingerprint: (id) => (id === GUEST_A ? aliceFp : undefined) }
    )
    expect(useSecurityStore.getState().knockRejections.at(-1)?.reason).toBe('unbound_knock_response')

    // Mod approves exact request -> succeeds and grants knockGrants
    broadcast.mockClear()
    processNetworkMessage(
      {
        type: 'ROOM_KNOCK_RESPONSE',
        senderId: GUEST_MOD,
        timestamp: Date.now(),
        payload: { requestId: 'knock-mod-1', zoneId: ZONE_ID, requesterId: GUEST_A, approved: true },
      },
      GUEST_MOD,
      true,
      broadcast,
      vi.fn(),
      vi.fn(),
      HOST,
      undefined,
      undefined,
      { knocks, fingerprint: modFp, requesterFingerprint: (id) => (id === GUEST_A ? aliceFp : undefined) }
    )
    expect(useMapStore.getState().mapData.zones[0].knockGrants).toEqual([aliceFp])
    expect(broadcast).toHaveBeenCalledWith(expect.objectContaining({ type: 'MAP_SYNC' }))
  })
})
