import { afterEach, describe, expect, it, vi } from 'vitest'
import { createEphemeralIdentityForTests } from '../../crypto/identityStore'
import { E2EESessionManager } from '../../crypto/sessionManager'
import { PeerManager } from '../../p2p/PeerManager'
import { useGameStore } from '../../store/useGameStore'
import { useSecurityStore } from '../../store/useSecurityStore'
import { CURRENT_LIRA_VERSION, type NetworkMessage } from '../../types/p2p'

vi.mock('../../data/nativeAssets.json', () => ({ default: { categories: [], assets: [] } }))

const HOST = 'lira-INTRO-host'
const GUEST = 'lira-INTRO-peer-guest'
const roomCode = 'INTRO'
const initialGame = useGameStore.getState()
const initialSecurity = useSecurityStore.getState()

function connection(peer: string, local: string, remote: string) {
  return {
    peer, open: true, send: vi.fn<(packet: NetworkMessage) => void>(),
    peerConnection: {
      localDescription: { sdp: `a=fingerprint:sha-256 ${local}` },
      remoteDescription: { sdp: `a=fingerprint:sha-256 ${remote}` },
    },
  }
}

function player(id: string, isHost: boolean) {
  return { ...initialGame.localPlayer, id, gameId: `game-${id}`, name: isHost ? 'Ana' : 'Bruno',
    isHost, appVersion: CURRENT_LIRA_VERSION, role: isHost ? 'host' as const : 'member' as const }
}

function packets(conn: ReturnType<typeof connection>) {
  return conn.send.mock.calls.map(([packet]) => packet)
}

function activateHost() {
  useGameStore.setState({ localPlayer: player(HOST, true), remotePlayers: { [GUEST]: player(GUEST, false) },
    roomId: roomCode, isHost: true, isConnected: true, connectionHostId: HOST })
}

function activateGuest() {
  useGameStore.setState({ localPlayer: player(GUEST, false), remotePlayers: {},
    roomId: roomCode, isHost: false, isConnected: true, connectionHostId: HOST })
}

async function authenticatedPair() {
  const [hostIdentity, guestIdentity] = await Promise.all([
    createEphemeralIdentityForTests(), createEphemeralIdentityForTests(),
  ])
  const hostSessions = new E2EESessionManager(async () => hostIdentity)
  const guestSessions = new E2EESessionManager(async () => guestIdentity)
  const host = new (PeerManager as any)()
  const guest = new (PeerManager as any)()
  const hostConnection = connection(GUEST, '22:22', '11:11')
  const guestConnection = connection(HOST, '11:11', '22:22')
  Object.assign(host, { peer: { id: HOST }, roomCode, isHost: true,
    localIdentity: hostIdentity, e2eeSessions: hostSessions, connections: new Map([[GUEST, hostConnection]]),
    mediaE2EE: null })
  Object.assign(guest, { peer: { id: GUEST }, roomCode, isHost: false,
    localIdentity: guestIdentity, e2eeSessions: guestSessions, connections: new Map([[HOST, guestConnection]]),
    expectedHostFingerprint: hostIdentity.fingerprint, requireFreshHostProof: true, mediaE2EE: null })
  vi.spyOn(host, 'updateHostTransferAvailability').mockImplementation(() => {})
  vi.spyOn(host, 'broadcastFailoverRoster').mockResolvedValue(undefined)
  vi.spyOn(host, 'sendRoomChatHistoryToPeer').mockResolvedValue(undefined)
  vi.spyOn(guest, 'checkZoneCallEligibility').mockImplementation(() => {})
  vi.spyOn(guest, 'handlePeerZoneChange').mockImplementation(() => {})
  vi.spyOn(guest, 'ensurePeerE2EESession').mockImplementation(() => {})
  vi.spyOn(PeerManager, 'getInstance').mockReturnValue(guest)

  // The first open-event PLAYER_JOIN is deliberately not delivered.
  // Complete a real signed, DTLS-bound handshake over the existing connection.
  activateHost()
  const init = await guestSessions.startHandshake(HOST, GUEST, { local: 'sha-256:11:11', remote: 'sha-256:22:22' })
  await host.handleIncomingE2EEHandshake(init, GUEST)
  const sent = packets(hostConnection)
  const ack = sent.find(packet => packet.type === 'E2EE_HANDSHAKE')
  if (ack?.type !== 'E2EE_HANDSHAKE') throw new Error('Expected signed host acknowledgement')
  activateGuest()
  await guest.handleIncomingE2EEHandshake(ack.payload, HOST)
  expect(guest.isAuthenticatedRoomHost(HOST)).toBe(true)
  expect(useGameStore.getState().remotePlayers[HOST]).toBeUndefined()
  expect(host.roomControlChannels.get(hostConnection)?.session?.dtlsBound).toBe(true)
  return { host, guest, hostConnection, guestConnection, sent }
}

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
  useGameStore.setState(initialGame, true)
  useSecurityStore.setState(initialSecurity, true)
})

describe('authenticated room introduction recovery', () => {
  it('publishes the host again after signing the handshake if the opening announcement was lost', async () => {
    const { guest, sent } = await authenticatedPair()
    const ackIndex = sent.findIndex(packet => packet.type === 'E2EE_HANDSHAKE')
    const introIndex = sent.findIndex(packet => packet.type === 'PLAYER_JOIN')
    expect(introIndex).toBeGreaterThan(ackIndex)
    guest.handleNetworkMessage(sent[introIndex], HOST)
    expect(useGameStore.getState().remotePlayers[HOST]).toMatchObject({ id: HOST, name: 'Ana', isHost: true, role: 'host' })
  })

  it('repairs an empty roster on the existing heartbeat and stops requesting once the host is known', async () => {
    const { host, guest, hostConnection, guestConnection } = await authenticatedPair()
    // Also lose the post-handshake introduction, reproducing an open connection
    // with an empty guest roster rather than changing the E2E test timeout.
    hostConnection.send.mockClear()
    guestConnection.send.mockClear()
    vi.useFakeTimers()
    try {
      const guestControl = guest.roomControlChannels.get(guestConnection)
      guest.roomControlChannels.delete(guestConnection)
      guest.startHeartbeat()
      vi.advanceTimersByTime(3000)
      expect(packets(guestConnection).some(packet => packet.type === 'HEARTBEAT' && packet.payload.requestIntroduction)).toBe(false)
      guest.roomControlChannels.set(guestConnection, guestControl)
      guestConnection.send.mockClear()
      vi.advanceTimersByTime(3000)
      const request = packets(guestConnection).find(packet => packet.type === 'HEARTBEAT')
      expect(request).toMatchObject({ senderId: GUEST, payload: { requestIntroduction: true } })

      activateHost()
      const control = host.roomControlChannels.get(hostConnection)
      host.roomControlChannels.delete(hostConnection)
      host.handleNetworkMessage(request, GUEST)
      expect(packets(hostConnection).some(packet => packet.type === 'PLAYER_JOIN')).toBe(false)
      host.roomControlChannels.set(hostConnection, control)
      hostConnection.send.mockClear()
      host.handleNetworkMessage({ ...request, senderId: 'spoofed-guest' }, GUEST)
      expect(packets(hostConnection).some(packet => packet.type === 'PLAYER_JOIN')).toBe(false)
      hostConnection.send.mockClear()

      host.handleNetworkMessage(request, GUEST)
      host.handleNetworkMessage(request, GUEST)
      const introductions = packets(hostConnection).filter(packet => packet.type === 'PLAYER_JOIN')
      expect(introductions).toHaveLength(1) // bounded response on the requesting connection
      expect(packets(hostConnection).some(packet => packet.type === 'HEARTBEAT_ACK')).toBe(true)
      vi.advanceTimersByTime(2000)
      host.handleNetworkMessage(request, GUEST)
      expect(packets(hostConnection).filter(packet => packet.type === 'PLAYER_JOIN')).toHaveLength(2)

      activateGuest()
      guest.handleNetworkMessage(introductions[0], HOST)
      expect(useGameStore.getState().remotePlayers[HOST]).toMatchObject({ id: HOST, isHost: true, name: 'Ana' })
      guestConnection.send.mockClear()
      vi.advanceTimersByTime(3000)
      expect(packets(guestConnection).find(packet => packet.type === 'HEARTBEAT')).toMatchObject({ payload: {} })
      expect(packets(guestConnection).some(packet => packet.type === 'HEARTBEAT' && packet.payload.requestIntroduction)).toBe(false)
    } finally {
      guest.stopHeartbeat()
      vi.clearAllTimers()
    }
  })
})
