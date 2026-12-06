import { describe, it, expect, beforeEach, vi } from 'vitest'
import { useMapStore } from '../../store/useMapStore'
import { useGameStore } from '../../store/useGameStore'
import { checkCollision, isPlayerInZone } from '../../engine/physics/collision'
import { processNetworkMessage } from '../../p2p/messageHandlers'
import { PrivateZone, MapData } from '../../types/map'
import { RoomKnockRequest } from '../../types/game'
import { NetworkMessage } from '../../types/p2p'
import { RoomKnocks } from '../../p2p/roomControl'
import { PeerManager } from '../../p2p/PeerManager'
import { knockOnLockedDoor } from '../../utils/doorKnockHelper'

describe('Door Knocking & Room Locking System', () => {
  const testZone: PrivateZone = {
    id: 'locked-zone-1',
    name: 'Sala de Diretoria',
    color: '#ef4444',
    x: 10,
    y: 10,
    width: 10,
    height: 8,
    hasWalls: true,
    isLocked: true,
    authorizedPeers: [],
    admins: ['admin-user'],
  }

  const testMap: MapData = {
    id: 'test-map',
    name: 'Test Map',
    width: 40,
    height: 40,
    tileSize: 32,
    spawnPoint: { x: 5, y: 5 },
    floors: Array(40).fill(null).map(() => Array(40).fill('wood_parquet')),
    walls: Array(40).fill(null).map(() => Array(40).fill(null)),
    furniture: [],
    zones: [testZone],
  }

  beforeEach(() => {
    useMapStore.setState({
      mapData: JSON.parse(JSON.stringify(testMap)),
    })
    useGameStore.setState({
      localPlayer: {
        id: 'outsider-peer-1',
        name: 'Visitante',
        x: 15,
        y: 18.5,
        direction: 'up',
        isMoving: false,
        avatar: { shirtColor: '#3b82f6' } as any,
        currentZoneId: null,
      },
      remotePlayers: {},
      pendingKnocks: [],
      myKnockStatus: {},
      connectionHostId: 'host-1',
      isHost: false,
    })
  })

  describe('useMapStore: Locking & Authorization', () => {
    it('does not let an ordinary participant replace a zone access list through a map edit', () => {
      const broadcast = vi.fn()
      processNetworkMessage({ type: 'MAP_EDIT', senderId: 'guest', timestamp: 1,
        payload: { action: 'update_zone', data: { id: testZone.id, partial: { isLocked: false, admins: ['guest'] } } } },
      'guest', true, broadcast, vi.fn(), vi.fn())
      expect(useMapStore.getState().mapData.zones[0]).toMatchObject({ isLocked: true, admins: ['admin-user'] })
      expect(broadcast).not.toHaveBeenCalled()
    })
    it('toggleZoneLock toggles isLocked state', () => {
      const { toggleZoneLock } = useMapStore.getState()
      expect(useMapStore.getState().mapData.zones[0].isLocked).toBe(true)

      const result1 = toggleZoneLock('locked-zone-1')
      expect(result1).toBe(false)
      expect(useMapStore.getState().mapData.zones[0].isLocked).toBe(false)

      const result2 = toggleZoneLock('locked-zone-1')
      expect(result2).toBe(true)
      expect(useMapStore.getState().mapData.zones[0].isLocked).toBe(true)
    })

    it('captures the locker and current occupants as authorized members', () => {
      useMapStore.setState({
        mapData: {
          ...useMapStore.getState().mapData,
          zones: [{ ...testZone, isLocked: false, admins: ['RoomAdmin'] }],
        },
      })
      useGameStore.setState({
        localPlayer: {
          ...useGameStore.getState().localPlayer,
          id: 'locker-id',
          name: 'Locker',
          currentZoneId: 'locked-zone-1',
        },
        remotePlayers: {
          'connection-occupant': {
            ...useGameStore.getState().localPlayer,
            id: 'connection-occupant',
            gameId: 'stable-occupant',
            name: 'Occupant',
            currentZoneId: 'locked-zone-1',
          },
          'connection-outside': {
            ...useGameStore.getState().localPlayer,
            id: 'connection-outside',
            gameId: 'stable-outside',
            name: 'Outside',
            currentZoneId: null,
          },
        },
      })

      expect(useMapStore.getState().toggleZoneLock('locked-zone-1')).toBe(true)
      const zone = useMapStore.getState().mapData.zones[0]

      expect(zone.members).toEqual(expect.arrayContaining(['Locker', 'Occupant']))
      expect(zone.members).not.toContain('Outside')
      expect(zone.authorizedPeers).toEqual(
        expect.arrayContaining(['locker-id', 'Locker', 'connection-occupant', 'stable-occupant', 'Occupant'])
      )
      expect(useMapStore.getState().isPeerAuthorizedForZone('locked-zone-1', 'stable-occupant')).toBe(true)
      expect(useMapStore.getState().isPeerAuthorizedForZone('locked-zone-1', 'unknown', 'RoomAdmin')).toBe(true)
    })

    it('authorizePeerInZone adds peer to authorizedPeers and members without duplicate', () => {
      const { authorizePeerInZone, isPeerAuthorizedForZone } = useMapStore.getState()
      expect(isPeerAuthorizedForZone('locked-zone-1', 'peer-123', 'Carlos')).toBe(false)

      authorizePeerInZone('locked-zone-1', 'peer-123', 'Carlos')
      expect(isPeerAuthorizedForZone('locked-zone-1', 'peer-123')).toBe(true)
      expect(isPeerAuthorizedForZone('locked-zone-1', 'other-id', 'Carlos')).toBe(true)

      const zone = useMapStore.getState().mapData.zones[0]
      expect(zone.authorizedPeers?.includes('peer-123')).toBe(true)
      expect(zone.members?.includes('Carlos')).toBe(true)

      authorizePeerInZone('locked-zone-1', 'peer-123', 'Carlos')
      const zoneAfter = useMapStore.getState().mapData.zones[0]
      expect(zoneAfter.authorizedPeers?.filter((p) => p === 'peer-123').length).toBe(1)
      expect(zoneAfter.members?.filter((m) => m === 'Carlos').length).toBe(1)
    })

    it('isPeerAuthorizedForZone recognizes admins and members', () => {
      const { isPeerAuthorizedForZone } = useMapStore.getState()
      expect(isPeerAuthorizedForZone('locked-zone-1', 'random-id', 'admin-user')).toBe(true)
      expect(isPeerAuthorizedForZone('locked-zone-1', 'random-id', 'stranger')).toBe(false)
    })

    it('checkAndUnlockEmptyZones unlocks room when no occupants are left inside', () => {
      useGameStore.setState({ isHost: true })
      useGameStore.setState({
        localPlayer: { ...useGameStore.getState().localPlayer, currentZoneId: 'locked-zone-1' },
      })
      useMapStore.getState().checkAndUnlockEmptyZones()
      expect(useMapStore.getState().mapData.zones[0].isLocked).toBe(true)

      useGameStore.setState({
        localPlayer: { ...useGameStore.getState().localPlayer, currentZoneId: null },
      })
      useMapStore.getState().checkAndUnlockEmptyZones()
      expect(useMapStore.getState().mapData.zones[0].isLocked).toBe(false)
    })

    it('checkAndUnlockEmptyZones keeps room locked if remote players are still inside', () => {
      useGameStore.setState({ isHost: true })
      useGameStore.setState({
        localPlayer: { ...useGameStore.getState().localPlayer, currentZoneId: null },
        remotePlayers: {
          'peer-remote-1': {
            id: 'peer-remote-1',
            name: 'Remote User',
            x: 12,
            y: 12,
            direction: 'down',
            isMoving: false,
            avatar: {} as any,
            currentZoneId: 'locked-zone-1',
          },
        },
      })
      useMapStore.getState().checkAndUnlockEmptyZones()
      expect(useMapStore.getState().mapData.zones[0].isLocked).toBe(true)

      useGameStore.setState({
        remotePlayers: {
          'peer-remote-1': {
            ...useGameStore.getState().remotePlayers['peer-remote-1'],
            currentZoneId: null,
          },
        },
      })
      useMapStore.getState().checkAndUnlockEmptyZones()
      expect(useMapStore.getState().mapData.zones[0].isLocked).toBe(false)
    })
  })

  describe('useGameStore: Knock State Management', () => {
    it('addKnockRequest and removeKnockRequest work correctly', () => {
      const req: RoomKnockRequest = {
        id: 'knock-1',
        zoneId: 'locked-zone-1',
        zoneName: 'Sala de Diretoria',
        requesterId: 'outsider-peer-1',
        requesterName: 'Visitante',
        timestamp: Date.now(),
      }

      useGameStore.getState().addKnockRequest(req)
      expect(useGameStore.getState().pendingKnocks.length).toBe(1)
      expect(useGameStore.getState().pendingKnocks[0].id).toBe('knock-1')

      useGameStore.getState().removeKnockRequest('knock-1')
      expect(useGameStore.getState().pendingKnocks.length).toBe(0)
    })

    it('setMyKnockStatus tracks status per zone', () => {
      useGameStore.getState().setMyKnockStatus('locked-zone-1', 'knocking')
      expect(useGameStore.getState().myKnockStatus['locked-zone-1']).toBe('knocking')

      useGameStore.getState().setMyKnockStatus('locked-zone-1', 'approved')
      expect(useGameStore.getState().myKnockStatus['locked-zone-1']).toBe('approved')
    })
  })

  describe('Collision & Zone Entry with Room Lock', () => {
    it('blocks doorway entry when zone is locked and player is unauthorized', () => {
      const map = useMapStore.getState().mapData
      const isColliding = checkCollision(14.5, 16.5, map)
      expect(isColliding).toBe(true)
    })

    it('allows doorway entry when zone is unlocked', () => {
      useMapStore.getState().toggleZoneLock('locked-zone-1')
      const map = useMapStore.getState().mapData
      const isColliding = checkCollision(14.5, 16.5, map)
      expect(isColliding).toBe(false)
    })

    it('allows doorway entry when player is authorized', () => {
      useMapStore.getState().authorizePeerInZone('locked-zone-1', 'outsider-peer-1')
      const map = useMapStore.getState().mapData
      const isColliding = checkCollision(14.5, 16.5, map)
      expect(isColliding).toBe(false)
    })

    it('isPlayerInZone returns false for unauthorized player in locked room', () => {
      const zone = useMapStore.getState().mapData.zones[0]
      expect(isPlayerInZone(14.5, 13.5, zone)).toBe(false)

      useMapStore.getState().authorizePeerInZone('locked-zone-1', 'outsider-peer-1')
      expect(isPlayerInZone(14.5, 13.5, zone)).toBe(true)
    })
  })

  describe('P2P Message Handlers: Lock & Knocking', () => {
    const requesterFingerprint = 'a'.repeat(64)
    const dispatch = (message: NetworkMessage, knocks = new RoomKnocks(), isHost = false) => {
      const broadcast = vi.fn()
      processNetworkMessage(message, 'host-1', isHost, broadcast, vi.fn(), vi.fn(), undefined, undefined, undefined,
        { knocks, fingerprint: 'host', local: isHost,
          requesterFingerprint: id => id === request.requesterId ? requesterFingerprint : undefined })
      return broadcast
    }
    const request: RoomKnockRequest = {
      id: 'knock-abc', zoneId: 'locked-zone-1', zoneName: 'Sala de Diretoria',
      requesterId: 'outsider-peer-1', requesterName: 'Visitante', timestamp: 1,
    }

    it('applies a verified lock toggle without changing access lists', () => {
      dispatch({ type: 'ROOM_LOCK_TOGGLE', senderId: 'host-1', timestamp: 1,
        payload: { zoneId: testZone.id, isLocked: false } })
      expect(useMapStore.getState().mapData.zones[0]).toMatchObject({ isLocked: false, admins: ['admin-user'] })
    })

    it('shows a verified knock notification only inside the room', () => {
      const knocks = new RoomKnocks()
      const message: NetworkMessage = { type: 'ROOM_KNOCK_REQUEST', senderId: 'outsider-peer-1', payload: request, timestamp: 1 }
      dispatch(message, knocks)
      expect(useGameStore.getState().pendingKnocks).toEqual([])
      useGameStore.getState().setLocalPlayer({ currentZoneId: testZone.id })
      dispatch({ ...message, payload: { ...request, id: 'knock-new' } }, knocks)
      expect(useGameStore.getState().pendingKnocks).toMatchObject([{ id: 'knock-new', requesterName: 'Visitante' }])
    })

    it('grants access through the host only after an exact pending request is approved', () => {
      const knocks = new RoomKnocks()
      const message: NetworkMessage = { type: 'ROOM_KNOCK_RESPONSE', senderId: 'host-1', timestamp: 2,
        payload: { requestId: request.id, zoneId: request.zoneId, requesterId: request.requesterId, approved: true } }
      expect(dispatch(message, knocks, true)).not.toHaveBeenCalled()
      knocks.add(request, requesterFingerprint)
      expect(dispatch({ ...message, payload: { ...message.payload, requesterId: 'other' } }, knocks, true)).not.toHaveBeenCalled()
      const broadcast = dispatch(message, knocks, true)
      expect(broadcast).toHaveBeenCalledWith(expect.objectContaining({ type: 'MAP_SYNC' }))
      const identity = vi.spyOn(PeerManager.getInstance(), 'getRoomControlFingerprint').mockImplementation(id =>
        id === request.requesterId ? requesterFingerprint : undefined)
      expect(useMapStore.getState().isPeerAuthorizedForZone(request.zoneId, request.requesterId)).toBe(true)
      expect(useMapStore.getState().isPeerAuthorizedForZone(request.zoneId, 'different-peer', 'Visitante')).toBe(false)
      identity.mockRestore()
      expect(useGameStore.getState().myKnockStatus[request.zoneId]).toBe('approved')
      expect(dispatch(message, knocks, true)).not.toHaveBeenCalled()
    })

    it('marks a matching request denied without granting access', () => {
      const knocks = new RoomKnocks()
      knocks.add(request)
      dispatch({ type: 'ROOM_KNOCK_RESPONSE', senderId: 'host-1', timestamp: 2,
        payload: { requestId: request.id, zoneId: request.zoneId, requesterId: request.requesterId, approved: false } }, knocks)
      expect(useMapStore.getState().isPeerAuthorizedForZone(request.zoneId, request.requesterId)).toBe(false)
      expect(useGameStore.getState().myKnockStatus[request.zoneId]).toBe('denied')
    })
  })

  describe('Simplified Map & Teleportation Prevention for Locked Rooms', () => {
    it('knockOnLockedDoor stops teleport, places player at doorway outside room, and triggers knock', () => {
      useGameStore.setState({
        localPlayer: {
          ...useGameStore.getState().localPlayer,
          x: 2,
          y: 2,
          currentZoneId: null,
        },
      })

      const zone = useMapStore.getState().mapData.zones[0]
      expect(zone.isLocked).toBe(true)

      knockOnLockedDoor(zone)

      const updatedPlayer = useGameStore.getState().localPlayer

      expect(updatedPlayer.x).toBe(15)
      expect(updatedPlayer.y).toBe(18.8)

      expect(updatedPlayer.currentZoneId).toBe(null)
      expect(isPlayerInZone(updatedPlayer.x, updatedPlayer.y, zone)).toBe(false)

      expect(useGameStore.getState().myKnockStatus[zone.id]).toBe('knocking')
    })

    it('knockOnLockedDoor clears previous zone calls if player was in another room', () => {
      useGameStore.setState({
        localPlayer: {
          ...useGameStore.getState().localPlayer,
          currentZoneId: 'some-other-zone',
        },
      })

      const zone = useMapStore.getState().mapData.zones[0]
      knockOnLockedDoor(zone)

      expect(useGameStore.getState().localPlayer.currentZoneId).toBe(null)
    })
  })
})
