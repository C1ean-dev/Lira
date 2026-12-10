import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { createEphemeralIdentityForTests } from '../../crypto/identityStore'
import { E2EESessionManager } from '../../crypto/sessionManager'
import { signData } from '../../crypto/primitives'
import { PeerManager } from '../../p2p/PeerManager'
import { hostTransferBytes } from '../../p2p/hostTransferAuth'
import { RoomControlChannel } from '../../p2p/roomControl'
import { useChatStore } from '../../store/useChatStore'
import { useGameStore } from '../../store/useGameStore'
import { useMapStore } from '../../store/useMapStore'
import { useMediaStore } from '../../store/useMediaStore'
import { CURRENT_LIRA_VERSION, type NetworkMessage } from '../../types/p2p'

vi.mock('../../data/nativeAssets.json', () => ({ default: { categories: [], assets: [] } }))

const hostId = 'lira-ROOM-host'
const guestId = 'guest'
const zone = { id: 'zone', name: 'Privada', color: '#000', x: 2, y: 2, width: 4, height: 4, isLocked: true, admins: ['Original'] }
const originalChat = useChatStore.getState()
const originalGame = useGameStore.getState()
const originalMap = useMapStore.getState()
const originalMedia = useMediaStore.getState()

beforeEach(() => {
  useGameStore.setState({ connectionHostId: hostId, remotePlayers: {}, pendingKnocks: [], myKnockStatus: {},
    localPlayer: { ...originalGame.localPlayer, id: guestId, currentZoneId: zone.id } })
  useMapStore.setState({ mapData: { ...originalMap.mapData, zones: [zone] }, activeHouseId: null })
  useMediaStore.setState({ isMuted: false, isDeafened: false })
})

afterEach(() => {
  useChatStore.setState(originalChat, true)
  useGameStore.setState(originalGame, true)
  useMapStore.setState(originalMap, true)
  useMediaStore.setState(originalMedia, true)
  vi.restoreAllMocks()
})

async function linked(roomHostId = hostId, roomGuestId = guestId) {
  const hostIdentity = await createEphemeralIdentityForTests()
  const guestIdentity = await createEphemeralIdentityForTests()
  const host = new E2EESessionManager(async () => hostIdentity)
  const guest = new E2EESessionManager(async () => guestIdentity)
  const hostDtls = { local: 'host-dtls', remote: 'guest-dtls' }
  const guestDtls = { local: 'guest-dtls', remote: 'host-dtls' }
  const init = await host.startHandshake(roomGuestId, roomHostId, hostDtls)
  const guestResult = await guest.handleHandshake(init, { localId: roomGuestId, remotePeerId: roomHostId, dtls: guestDtls })
  if (!guestResult.ok || !guestResult.reply) throw new Error('Expected signed handshake acknowledgement')
  const hostResult = await host.handleHandshake(guestResult.reply, { localId: roomHostId, remotePeerId: roomGuestId, dtls: hostDtls })
  if (!hostResult.ok) throw new Error(hostResult.message)
  return { hostIdentity, guestIdentity, hostSession: hostResult.session, guestSession: guestResult.session }
}

const toggle: NetworkMessage = { type: 'ROOM_LOCK_TOGGLE', senderId: hostId, timestamp: 1,
  payload: { zoneId: zone.id, isLocked: false } }

it('waits for the host handshake before applying room messages in a room joined by code', async () => {
  const hostIdentity = await createEphemeralIdentityForTests()
  const guestIdentity = await createEphemeralIdentityForTests()
  const host = new E2EESessionManager(async () => hostIdentity)
  const guest = new E2EESessionManager(async () => guestIdentity)
  const manager = new (PeerManager as any)()
  const connection = { peer: hostId, open: true, send: vi.fn(), peerConnection: {
    localDescription: { sdp: 'a=fingerprint:sha-256 11:11' },
    remoteDescription: { sdp: 'a=fingerprint:sha-256 22:22' },
  } }
  Object.assign(manager, { peer: { id: guestId }, roomCode: 'ROOM', connections: new Map([[hostId, connection]]),
    localIdentity: guestIdentity, e2eeSessions: guest })
  const hostPackets: NetworkMessage[] = [
    { type: 'PLAYER_JOIN', senderId: hostId, timestamp: 1,
      payload: { player: { id: hostId, name: 'Host', appVersion: CURRENT_LIRA_VERSION } } },
    { type: 'CHANNELS_SYNC', senderId: hostId, timestamp: 2,
      payload: { channels: [{ id: 'work', name: 'Work' }] } },
    { type: 'VERSION_INCOMPATIBLE', senderId: hostId, timestamp: 3,
      payload: { minVersion: CURRENT_LIRA_VERSION } },
    { type: 'CHAT_MESSAGE', senderId: hostId, timestamp: 4,
      payload: { message: { id: 'welcome', senderId: hostId, senderName: 'Host', channelId: 'general', content: 'Welcome', timestamp: 4 } } },
    { type: 'WHITEBOARD_STATE', senderId: hostId, timestamp: 5,
      payload: { schemaVersion: 2, roomId: 'ROOM', to: guestId, operations: [] } },
  ]
  const initialChannels = useChatStore.getState().channels
  for (const packet of hostPackets) manager.handleNetworkMessage(packet, hostId)
  expect(manager.pendingHostMessages.get(connection)?.map((packet: NetworkMessage) => packet.type))
    .toEqual(hostPackets.map(packet => packet.type))
  expect(useGameStore.getState().remotePlayers[hostId]).toBeUndefined()
  expect(useChatStore.getState().channels).toBe(initialChannels)

  const guestDtls = { local: 'sha-256:11:11', remote: 'sha-256:22:22' }
  const hostDtls = { local: guestDtls.remote, remote: guestDtls.local }
  const hostInit = await host.startHandshake(guestId, hostId, hostDtls)
  await manager.handleIncomingE2EEHandshake(hostInit, hostId)
  expect(useGameStore.getState().remotePlayers[hostId]).toBeUndefined()

  const guestInit = await guest.startHandshake(hostId, guestId, guestDtls)
  const result = await host.handleHandshake(guestInit, { localId: hostId, remotePeerId: guestId, dtls: hostDtls })
  if (!result.ok || !result.reply) throw new Error('Expected signed handshake acknowledgement')

  const hostControl = new RoomControlChannel()
  hostControl.session = result.session
  const privilegedPackets: NetworkMessage[] = [
    { type: 'MAP_SYNC', senderId: hostId, timestamp: 6,
      payload: { mapData: { ...useMapStore.getState().mapData, zones: [{ ...zone, isLocked: false }] } } },
    { type: 'ADMIN_MUTE_PARTICIPANT', senderId: hostId, timestamp: 7,
      payload: { targetUserId: guestId, mute: true } },
    { type: 'ADMIN_DEAFEN_PARTICIPANT', senderId: hostId, timestamp: 8,
      payload: { targetUserId: guestId, deafen: true } },
  ]
  for (const packet of privilegedPackets) {
    manager.handleNetworkMessage(await hostControl.sign('ROOM', hostId, guestId, hostIdentity.privateKey, packet), hostId)
  }
  expect(manager.roomControlChannels.get(connection)?.session).toBeUndefined()
  expect(useMapStore.getState().mapData.zones[0].isLocked).toBe(true)
  expect(useMediaStore.getState()).toMatchObject({ isMuted: false, isDeafened: false })

  await manager.handleIncomingE2EEHandshake(result.reply, hostId)
  await manager.e2eeInboundQueues.get(hostId)

  expect(useGameStore.getState().remotePlayers[hostId]).toMatchObject({ isHost: true, role: 'host' })
  expect(manager.authenticatedHostFingerprint).toBe(hostIdentity.fingerprint)
  expect(useChatStore.getState().channels).toContainEqual(expect.objectContaining({ id: 'work' }))
  expect(useMapStore.getState().mapData.zones[0].isLocked).toBe(false)
  expect(useMediaStore.getState()).toMatchObject({ isMuted: true, isDeafened: true })
})

it('accepts host controls only after identity verification and rejects duplicate or modified packets', async () => {
  const keys = await linked()
  const manager = new (PeerManager as any)()
  const outgoing = new RoomControlChannel()
  outgoing.session = keys.hostSession
  const connection = { peer: hostId, open: true, send: vi.fn() }
  Object.assign(manager, { peer: { id: guestId }, roomCode: 'ROOM', connections: new Map([[hostId, connection]]) })
  manager.bindRoomControl(connection, keys.guestSession)

  async function deliver(message: NetworkMessage) {
    manager.handleNetworkMessage(message, hostId)
    await manager.e2eeInboundQueues.get(hostId)
  }

  await deliver(toggle)
  expect(useMapStore.getState().mapData.zones[0].isLocked).toBe(true)
  const valid = await outgoing.sign('ROOM', hostId, guestId, keys.hostIdentity.privateKey, toggle)
  await deliver({ ...valid, payload: { ...toggle.payload, zoneId: 'different-zone' } })
  expect(useMapStore.getState().mapData.zones[0].isLocked).toBe(true)

  const wrongChannel = new RoomControlChannel('another-connection')
  wrongChannel.session = keys.hostSession
  await deliver(await wrongChannel.sign('ROOM', hostId, guestId, keys.hostIdentity.privateKey, toggle))
  expect(useMapStore.getState().mapData.zones[0].isLocked).toBe(true)
  await deliver(valid)
  expect(useMapStore.getState().mapData.zones[0].isLocked).toBe(false)
  useMapStore.getState().updateZone(zone.id, { isLocked: true })
  await deliver(valid)
  expect(useMapStore.getState().mapData.zones[0].isLocked).toBe(true)

  const replacement = await linked()
  const nextConnection = { ...connection }
  manager.connections.set(hostId, nextConnection)
  manager.bindRoomControl(nextConnection, replacement.guestSession)
  const nextSender = new RoomControlChannel()
  nextSender.session = replacement.hostSession
  await deliver(await nextSender.sign('ROOM', hostId, guestId, replacement.hostIdentity.privateKey, toggle))
  expect(useMapStore.getState().mapData.zones[0].isLocked).toBe(true)
})

it('rejects guest ACL changes and derives lock authority from the assigned fingerprint', async () => {
  const keys = await linked()
  const manager = new (PeerManager as any)()
  const outgoing = new RoomControlChannel()
  outgoing.session = keys.guestSession
  const connection = { peer: guestId, open: true, send: vi.fn() }
  Object.assign(manager, { isHost: true, peer: { id: hostId }, roomCode: 'ROOM',
    connections: new Map([[guestId, connection]]), localIdentity: keys.hostIdentity })
  manager.bindRoomControl(connection, keys.hostSession)
  useMapStore.getState().updateZone(zone.id, { admins: [guestId] })

  async function deliver(message: NetworkMessage) {
    manager.handleNetworkMessage(await outgoing.sign('ROOM', guestId, hostId, keys.guestIdentity.privateKey, message), guestId)
    await manager.e2eeInboundQueues.get(guestId)
  }

  await deliver({ ...toggle, senderId: guestId })
  expect(useMapStore.getState().mapData.zones[0].isLocked).toBe(true)
  await deliver({ type: 'MAP_EDIT', senderId: guestId, timestamp: 2, payload: { action: 'update_zone',
    data: { id: zone.id, partial: { moderatorIdentities: { [guestId]: keys.guestIdentity.fingerprint } } } } })
  expect(useMapStore.getState().mapData.zones[0].moderatorIdentities).toBeUndefined()

  useMapStore.getState().updateZone(zone.id, { moderatorIdentities: { [guestId]: keys.guestIdentity.fingerprint } })
  await deliver({ ...toggle, senderId: guestId })
  expect(useMapStore.getState().mapData.zones[0].isLocked).toBe(false)
  expect(useMapStore.getState().mapData.zones[0].admins).toEqual([guestId])
  await manager.roomControlChannels.get(connection).outbound
  expect(connection.send).toHaveBeenCalledWith(expect.objectContaining({ type: 'ROOM_LOCK_TOGGLE', roomControlProof: expect.any(Object) }))
})

it('requires current host signature and an authenticated room-control envelope for host transfer', async () => {
  const keys = await linked()
  const outsider = await createEphemeralIdentityForTests()
  const manager = new (PeerManager as any)()
  const connection = { peer: hostId, open: true, send: vi.fn() }
  Object.assign(manager, { peer: { id: guestId }, roomCode: 'ROOM', connections: new Map([[hostId, connection]]),
    localIdentity: keys.guestIdentity })
  const sender = new RoomControlChannel()
  sender.session = keys.hostSession
  manager.bindRoomControl(connection, keys.guestSession)

  const plan = { kind: 'proposal' as const, id: 'handoff', targetPeerId: guestId,
    targetGameId: useGameStore.getState().localPlayer.gameId || guestId, hostFingerprint: keys.hostIdentity.fingerprint,
    targetFingerprint: keys.guestIdentity.fingerprint, expiresAt: Date.now() + 15_000,
    room: { roomName: 'Room', roomDescription: '', isPublic: false, maxPlayers: 12, color: '#000' } }
  const forgedTransfer: NetworkMessage = { type: 'HOST_TRANSFER', senderId: hostId, timestamp: 1,
    payload: { ...plan, kind: 'prepare', signature: await signData(outsider.privateKey, hostTransferBytes('ROOM', plan)) } }
  const transfer: NetworkMessage = { type: 'HOST_TRANSFER', senderId: hostId, timestamp: 1,
    payload: { ...plan, kind: 'prepare', signature: await signData(keys.hostIdentity.privateKey, hostTransferBytes('ROOM', plan)) } }

  // Unsigned room-control envelope is rejected even with valid host signature
  manager.handleNetworkMessage(transfer, hostId)
  expect(manager.preparedHostTransfer).toBeNull()
  // Valid room-control envelope with wrong transfer signer is rejected
  manager.handleNetworkMessage(await sender.sign('ROOM', hostId, guestId, keys.hostIdentity.privateKey, forgedTransfer), hostId)
  await manager.e2eeInboundQueues.get(hostId)
  expect(manager.preparedHostTransfer).toBeNull()
  // Valid room-control envelope AND valid current host signature is accepted
  manager.handleNetworkMessage(await sender.sign('ROOM', hostId, guestId, keys.hostIdentity.privateKey, transfer), hostId)
  await manager.e2eeInboundQueues.get(hostId)
  expect(manager.preparedHostTransfer).toMatchObject({ id: 'handoff', targetFingerprint: keys.guestIdentity.fingerprint })
  await manager.roomControlChannels.get(connection).outbound
  expect(connection.send).toHaveBeenCalledWith(expect.objectContaining({ type: 'HOST_TRANSFER',
    roomControlProof: expect.any(Object), payload: expect.objectContaining({ kind: 'ready', id: 'handoff' }) }))
})
