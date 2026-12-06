import { beforeEach, describe, expect, it, vi } from 'vitest'
import { processNetworkMessage } from '../../p2p/messageHandlers'
import { useGameStore } from '../../store/useGameStore'
import { DEFAULT_AVATAR } from '../../engine/Constants'
import { Player } from '../../types/game'
import { CURRENT_LIRA_VERSION, NetworkMessage } from '../../types/p2p'

const HOST_ID = 'lira-AUTH-host'
const CLIENT_ID = 'lira-AUTH-peer-victim'
const ATTACKER_ID = 'lira-AUTH-peer-attacker'

function makePlayer(overrides: Partial<Player> = {}): Player {
  return {
    id: ATTACKER_ID,
    gameId: 'game-attacker',
    name: 'Attacker',
    appVersion: CURRENT_LIRA_VERSION,
    x: 4,
    y: 6,
    direction: 'down',
    isMoving: false,
    avatar: { ...DEFAULT_AVATAR },
    status: 'available',
    lastUpdated: Date.now(),
    ...overrides,
  }
}

describe('PLAYER_JOIN and PLAYER_UPDATE authority isolation (issue #285)', () => {
  const broadcast = vi.fn()
  const removePeer = vi.fn()
  const checkEligibility = vi.fn()

  beforeEach(() => {
    broadcast.mockReset()
    removePeer.mockReset()
    checkEligibility.mockReset()
    useGameStore.setState({
      isHost: false,
      isOwner: false,
      connectionHostId: HOST_ID,
      localPlayer: {
        ...useGameStore.getState().localPlayer,
        id: CLIENT_ID,
        gameId: 'game-victim',
        name: 'Victim',
        isHost: false,
        isOwner: false,
        role: 'member',
      },
      remotePlayers: {},
    })
  })

  it('sanitizes authority fields on the host before storing and relaying PLAYER_JOIN', () => {
    useGameStore.setState({
      isHost: true,
      isOwner: true,
      connectionHostId: HOST_ID,
      localPlayer: {
        ...useGameStore.getState().localPlayer,
        id: HOST_ID,
        gameId: 'game-host',
        name: 'Host',
        isHost: true,
        isOwner: true,
        role: 'owner',
      },
    })

    const forgedJoin: NetworkMessage = {
      type: 'PLAYER_JOIN',
      senderId: ATTACKER_ID,
      timestamp: Date.now(),
      payload: {
        player: makePlayer({
          isOwner: true,
          isHost: true,
          role: 'admin',
          permissions: { canEditMap: true, canManageRoles: true, canMuteOthers: true, canKick: true },
          isMutedByAdmin: true,
          minCompatibleVersion: '99.0.0',
        }),
      },
    }

    processNetworkMessage(forgedJoin, ATTACKER_ID, true, broadcast, removePeer, checkEligibility, HOST_ID)

    const stored = useGameStore.getState().remotePlayers[ATTACKER_ID]
    expect(stored).toMatchObject({
      id: ATTACKER_ID,
      isOwner: false,
      isHost: false,
      role: 'member',
    })
    expect(stored.permissions).toBeUndefined()
    expect(stored.isMutedByAdmin).toBeUndefined()
    expect(stored.minCompatibleVersion).toBeUndefined()

    expect(broadcast).toHaveBeenCalledTimes(1)
    const relayed = broadcast.mock.calls[0][0] as NetworkMessage<'PLAYER_JOIN'>
    expect(broadcast.mock.calls[0][1]).toBe(ATTACKER_ID)
    expect(relayed.payload.player).toMatchObject({
      id: ATTACKER_ID,
      isOwner: false,
      isHost: false,
      role: 'member',
    })
    expect(relayed.payload.player.permissions).toBeUndefined()
    expect(relayed.payload.player.isMutedByAdmin).toBeUndefined()
    expect(relayed.payload.player.minCompatibleVersion).toBeUndefined()
  })

  it('sanitizes authority and identity fields on the host before relaying PLAYER_UPDATE', () => {
    useGameStore.setState({
      isHost: true,
      connectionHostId: HOST_ID,
      remotePlayers: {
        [ATTACKER_ID]: makePlayer({
          id: ATTACKER_ID,
          gameId: 'game-attacker',
          isOwner: false,
          isHost: false,
          role: 'member',
          identityKey: 'real-attacker-key',
          isMuted: true,
          isMutedByAdmin: true,
        }),
      },
    })

    const forgedUpdate: NetworkMessage = {
      type: 'PLAYER_UPDATE',
      senderId: ATTACKER_ID,
      timestamp: Date.now(),
      payload: {
        player: {
          id: HOST_ID,
          gameId: 'game-host',
          isOwner: true,
          isHost: true,
          role: 'admin',
          permissions: { canEditMap: true, canManageRoles: true },
          identityKey: 'spoofed-key',
          minCompatibleVersion: '99.0.0',
          isMuted: false,
          isMutedByAdmin: false,
          statusText: 'Legit status',
        },
      },
    }

    processNetworkMessage(forgedUpdate, ATTACKER_ID, true, broadcast, removePeer, checkEligibility, HOST_ID)

    expect(useGameStore.getState().remotePlayers[ATTACKER_ID]).toMatchObject({
      id: ATTACKER_ID,
      gameId: 'game-attacker',
      isOwner: false,
      isHost: false,
      role: 'member',
      identityKey: 'real-attacker-key',
      isMuted: true,
      isMutedByAdmin: true,
      statusText: 'Legit status',
    })
    expect(broadcast).toHaveBeenCalledTimes(1)
    const relayed = broadcast.mock.calls[0][0] as NetworkMessage<'PLAYER_UPDATE'>
    expect(relayed.payload.player).toMatchObject({
      id: ATTACKER_ID,
      gameId: 'game-attacker',
      isOwner: false,
      isHost: false,
      role: 'member',
      identityKey: 'real-attacker-key',
      isMuted: true,
      isMutedByAdmin: true,
      statusText: 'Legit status',
    })
    expect(relayed.payload.player.permissions).toBeUndefined()
    expect(relayed.payload.player.minCompatibleVersion).toBeUndefined()
  })

  it('does not accept role, permissions, isOwner or host eviction from a host-relayed PLAYER_JOIN', () => {
    useGameStore.setState({
      remotePlayers: {
        [HOST_ID]: makePlayer({
          id: HOST_ID,
          gameId: 'game-host',
          name: 'RealHost',
          isHost: true,
          isOwner: true,
          role: 'host',
        }),
      },
    })

    const relayedJoin: NetworkMessage = {
      type: 'PLAYER_JOIN',
      senderId: ATTACKER_ID,
      timestamp: Date.now(),
      payload: {
        player: makePlayer({
          id: ATTACKER_ID,
          gameId: 'game-host',
          isOwner: true,
          isHost: true,
          role: 'admin',
          permissions: { canEditMap: true, canManageRoles: true, canMuteOthers: true, canKick: true },
          isMutedByAdmin: true,
          minCompatibleVersion: '99.0.0',
        }),
      },
    }

    processNetworkMessage(relayedJoin, HOST_ID, false, broadcast, removePeer, checkEligibility, CLIENT_ID)

    expect(useGameStore.getState().remotePlayers[HOST_ID]).toMatchObject({
      id: HOST_ID,
      isOwner: true,
      isHost: true,
    })
    expect(useGameStore.getState().remotePlayers[ATTACKER_ID]).toBeUndefined()

    const relayedDifferentGame: NetworkMessage = {
      ...relayedJoin,
      payload: {
        player: makePlayer({
          id: ATTACKER_ID,
          gameId: 'game-attacker',
          isOwner: true,
          isHost: true,
          role: 'admin',
          permissions: { canEditMap: true, canManageRoles: true },
          isMutedByAdmin: true,
          minCompatibleVersion: '99.0.0',
        }),
      },
    }

    processNetworkMessage(relayedDifferentGame, HOST_ID, false, broadcast, removePeer, checkEligibility, CLIENT_ID)

    const storedAttacker = useGameStore.getState().remotePlayers[ATTACKER_ID]
    expect(storedAttacker).toMatchObject({
      id: ATTACKER_ID,
      isOwner: false,
      isHost: false,
      role: 'member',
      isMutedByAdmin: true,
    })
    expect(storedAttacker.permissions).toBeUndefined()
    expect(storedAttacker.minCompatibleVersion).toBeUndefined()

    // Repeat relayed PLAYER_JOIN with isMutedByAdmin: false must not clear existing admin mute
    processNetworkMessage(
      {
        ...relayedJoin,
        payload: {
          player: makePlayer({
            id: ATTACKER_ID,
            gameId: 'game-attacker',
            isMutedByAdmin: false,
          }),
        },
      },
      HOST_ID,
      false,
      broadcast,
      removePeer,
      checkEligibility,
      CLIENT_ID
    )
    expect(useGameStore.getState().remotePlayers[ATTACKER_ID].isMutedByAdmin).toBe(true)
  })

  it('does not accept role, permissions or isOwner from a host-relayed PLAYER_UPDATE (existing or new)', () => {
    useGameStore.setState({
      remotePlayers: {
        [HOST_ID]: makePlayer({
          id: HOST_ID,
          gameId: 'game-host',
          name: 'RealHost',
          isHost: true,
          isOwner: false,
          role: 'host',
        }),
        [ATTACKER_ID]: makePlayer({
          id: ATTACKER_ID,
          gameId: 'game-attacker',
          isHost: false,
          isOwner: false,
          role: 'member',
          isMuted: true,
          isMutedByAdmin: true,
        }),
      },
    })

    processNetworkMessage(
      {
        type: 'PLAYER_UPDATE',
        senderId: ATTACKER_ID,
        timestamp: Date.now(),
        payload: {
          player: {
            id: HOST_ID,
            gameId: 'game-host',
            isOwner: true,
            isHost: true,
            role: 'admin',
            permissions: { canEditMap: true, canManageRoles: true },
            isMuted: false,
            isMutedByAdmin: false,
            statusText: 'Claiming admin',
          },
        },
      },
      HOST_ID,
      false,
      broadcast,
      removePeer,
      checkEligibility,
      CLIENT_ID
    )

    expect(useGameStore.getState().remotePlayers[ATTACKER_ID]).toMatchObject({
      id: ATTACKER_ID,
      gameId: 'game-attacker',
      isOwner: false,
      isHost: false,
      role: 'member',
      isMuted: true,
      isMutedByAdmin: true,
      statusText: 'Claiming admin',
    })
    expect(useGameStore.getState().remotePlayers[ATTACKER_ID].permissions).toBeUndefined()

    const unknownPeerId = 'lira-AUTH-peer-unknown'
    processNetworkMessage(
      {
        type: 'PLAYER_UPDATE',
        senderId: unknownPeerId,
        timestamp: Date.now(),
        payload: {
          player: {
            id: HOST_ID,
            gameId: 'game-host',
            name: 'UnknownSpoofer',
            appVersion: CURRENT_LIRA_VERSION,
            isOwner: true,
            isHost: true,
            role: 'admin',
            permissions: { canManageRoles: true },
            isMuted: true,
            isMutedByAdmin: true,
          },
        },
      },
      HOST_ID,
      false,
      broadcast,
      removePeer,
      checkEligibility,
      CLIENT_ID
    )

    expect(useGameStore.getState().remotePlayers[HOST_ID]).toMatchObject({
      name: 'RealHost',
      isOwner: false,
      isHost: true,
      role: 'host',
    })
    expect(useGameStore.getState().remotePlayers[unknownPeerId]).toMatchObject({
      id: unknownPeerId,
      isOwner: false,
      isHost: false,
      role: 'member',
      isMutedByAdmin: true,
    })
    expect(useGameStore.getState().remotePlayers[unknownPeerId].permissions).toBeUndefined()
  })

  it('derives isOwner solely from isVerifiedRoomOwner even on host PLAYER_JOIN/PLAYER_UPDATE', () => {
    processNetworkMessage(
      {
        type: 'PLAYER_JOIN',
        senderId: HOST_ID,
        timestamp: Date.now(),
        payload: {
          player: makePlayer({
            id: HOST_ID,
            gameId: 'game-successor-host',
            name: 'SuccessorHost',
            isOwner: true,
            isHost: true,
            role: 'owner',
          }),
        },
      },
      HOST_ID,
      false,
      broadcast,
      removePeer,
      checkEligibility,
      CLIENT_ID,
      undefined,
      undefined,
      undefined,
      (id) => id !== HOST_ID
    )
    expect(useGameStore.getState().remotePlayers[HOST_ID]).toMatchObject({
      id: HOST_ID,
      isOwner: false,
      isHost: true,
      role: 'host',
    })

    processNetworkMessage(
      {
        type: 'PLAYER_UPDATE',
        senderId: HOST_ID,
        timestamp: Date.now(),
        payload: {
          player: {
            id: HOST_ID,
            isOwner: true,
            role: 'owner',
          },
        },
      },
      HOST_ID,
      false,
      broadcast,
      removePeer,
      checkEligibility,
      CLIENT_ID,
      undefined,
      undefined,
      undefined,
      () => false
    )
    expect(useGameStore.getState().remotePlayers[HOST_ID]).toMatchObject({
      isOwner: false,
      isHost: true,
      role: 'host',
    })
  })
})
