import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { PairwiseRatchetManager } from '../../crypto/ratchet'
import { encodeAllInvite } from '../../p2p/directInvite'
import { PeerManager } from '../../p2p/PeerManager'
import { FriendsPresenceService } from '../../services/friendsPresenceService'
import { useGameStore } from '../../store/useGameStore'

const ME = 'u-mmmmmmmmmmmmmmmmmmmm'
const FRIEND = 'u-bbbbbbbbbbbbbbbbbbbb'
const ROOM = 'ROOM-PRIVATE'
const invite = encodeAllInvite({ version: 1, room: ROOM, signaling: 'render', hostKeyFp: 'a'.repeat(64) })
const originalGame = useGameStore.getState()
const service = FriendsPresenceService.getInstance()
const internals = service as any

describe('authenticated entry into a friend’s private room', () => {
  const friendRatchet = new PairwiseRatchetManager()
  const send = vi.fn()

  const packetFromFriend = async (payload: unknown) => ({
    t: 'e2ee',
    payload: { kind: 'room-entry', envelope: await friendRatchet.encryptJson(ME, FRIEND, ME, payload) },
  })

  const receive = async (packet: unknown) => {
    internals.handleLinkPacket(FRIEND, packet)
    await internals.e2eeInboundQueues.get(FRIEND)
  }

  beforeEach(() => {
    useGameStore.setState({
      localPlayer: { ...originalGame.localPlayer, id: ME, gameId: ME },
      roomId: ROOM,
      isRoomPublic: false,
      friends: [FRIEND],
      friendProfiles: { [FRIEND]: { id: FRIEND, actualUserId: FRIEND, name: 'Bia', lastSeen: 0 } },
    })
    send.mockReset().mockReturnValue(true)
    internals.network = { isLinked: () => true, getLinkedUserIds: () => [], send, syncContacts: vi.fn(), refresh: vi.fn(), stop: vi.fn() }
    const toFriend = new Uint8Array(32).fill(1)
    const fromFriend = new Uint8Array(32).fill(2)
    internals.authenticatedFriends.add(FRIEND)
    internals.pairwiseRatchets.initSession(FRIEND, toFriend, fromFriend)
    friendRatchet.initSession(ME, fromFriend, toFriend)
    vi.spyOn(PeerManager.getInstance(), 'getOnlineRoomInvite').mockReturnValue(invite)
  })

  afterEach(() => {
    vi.restoreAllMocks()
    internals.authenticatedFriends.clear()
    internals.pairwiseRatchets.clear()
    internals.e2eeInboundQueues.clear()
    internals.network = null
    useGameStore.setState(originalGame)
  })

  it('sends the current private room invite only through the authenticated friend link', async () => {
    await receive(await packetFromFriend({ type: 'request', requestId: 'req-1', roomCode: ROOM }))

    expect(send).toHaveBeenCalledTimes(1)
    const [recipient, packet] = send.mock.calls[0]
    expect(recipient).toBe(FRIEND)
    expect(packet).toMatchObject({ t: 'e2ee', payload: { kind: 'room-entry' } })
    expect(JSON.stringify(packet)).not.toContain(invite)
    expect(await friendRatchet.decryptJson(ME, packet.payload.envelope)).toEqual({
      type: 'response', requestId: 'req-1', invite,
    })
  })

  it('refuses to share an invitation with a peer who is not a friend', async () => {
    useGameStore.setState({ friends: [] })
    await receive(await packetFromFriend({ type: 'request', requestId: 'req-2', roomCode: ROOM }))
    const [, packet] = send.mock.calls[0]
    expect(await friendRatchet.decryptJson(ME, packet.payload.envelope)).toEqual({
      type: 'response', requestId: 'req-2', error: 'not-friends',
    })
    expect(PeerManager.getInstance().getOnlineRoomInvite).not.toHaveBeenCalled()
  })

  it('rejects a stale request to join while the local user is invisible', async () => {
    useGameStore.getState().setLocalStatus('invisible', undefined, undefined, false)
    await receive(await packetFromFriend({ type: 'request', requestId: 'req-3', roomCode: ROOM }))
    const [, packet] = send.mock.calls[0]
    expect(await friendRatchet.decryptJson(ME, packet.payload.envelope)).toEqual({
      type: 'response', requestId: 'req-3', error: 'room-changed',
    })
    expect(PeerManager.getInstance().getOnlineRoomInvite).not.toHaveBeenCalled()
  })

  it.each([
    { target: ROOM, valid: true },
    { target: 'ROOM-OTHER', valid: false },
  ])('checks that the returned invitation is for the requested room ($target)', async ({ target, valid }) => {
    const responseInvite = encodeAllInvite({ version: 1, room: target, signaling: 'render', hostKeyFp: 'a'.repeat(64) })
    send.mockImplementation((recipient, packet) => {
      if (recipient === FRIEND && packet.payload?.kind === 'room-entry') {
        void (async () => {
          const request = await friendRatchet.decryptJson<{ requestId: string; roomCode: string }>(ME, packet.payload.envelope)
          expect(request.roomCode).toBe(ROOM)
          await receive(await packetFromFriend({ type: 'response', requestId: request.requestId, invite: responseInvite }))
        })()
      }
      return true
    })

    const joining = service.requestRoomInvite(FRIEND, ROOM)
    if (valid) await expect(joining).resolves.toBe(responseInvite)
    else await expect(joining).rejects.toThrow(/convite inválido para esta sala/i)
  })

  it('explains the failure when the friend link has no authenticated session', async () => {
    internals.authenticatedFriends.clear()
    await expect(service.requestRoomInvite(FRIEND, ROOM)).rejects.toThrow(/conexão autenticada/i)
    expect(send).not.toHaveBeenCalled()
  })

  it('preserves the reason when the single authenticated online route is rejected', async () => {
    const manager = PeerManager.getInstance()
    const reason = 'A identidade do anfitrião diverge do convite.'
    vi.spyOn(manager, 'joinRoom').mockRejectedValue(new Error(reason))
    await expect(manager.joinAllInvite({ version: 1, room: ROOM, signaling: 'render', hostKeyFp: 'a'.repeat(64) }, originalGame.localPlayer))
      .rejects.toThrow(reason)
  })
})
