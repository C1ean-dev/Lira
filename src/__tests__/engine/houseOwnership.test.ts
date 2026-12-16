import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createVillagePackAssets } from '../../assets/villagePackAssets'
import { createEmptyWorkspace } from '../../editor/templates'
import { preserveOtherOwnersHouses, sanitizeHouseOwnerships } from '../../engine/houseOwnership'
import { processNetworkMessage } from '../../p2p/messageHandlers'
import { enterHouse } from '../../services/houseNavigation'
import { useCustomAssetsStore } from '../../store/useCustomAssetsStore'
import { useGameStore } from '../../store/useGameStore'
import { houseZoneIdForFurniture, useMapStore } from '../../store/useMapStore'
import { useSavedSpacesStore } from '../../store/useSavedSpacesStore'
import type { Player } from '../../types/game'
import { compressMapDataForStorage, hydrateMapData } from '../../utils/mapSerialization'
import { storedMapSchema } from '../../validation/schemas'

const originalAssets = useCustomAssetsStore.getState()
const originalMap = useMapStore.getState().mapData
const originalLocalPlayer = useGameStore.getState().localPlayer
const originalRemotePlayers = useGameStore.getState().remotePlayers
const originalSavedSpaces = useSavedSpacesStore.getState()

function makePlayer(id: string, name: string): Player {
  return {
    ...originalLocalPlayer,
    id,
    gameId: id,
    name,
    x: 10,
    y: 10,
    currentZoneId: null,
    currentHouseId: null,
  }
}

describe('House ownership & owner-only editing system', () => {
  beforeEach(() => {
    const packAssets = createVillagePackAssets('./')
    useCustomAssetsStore.setState({ customAssets: packAssets })
    useMapStore.getState().setActiveHouseId(null)
    useMapStore.getState().setEditorOpen(false)
    useMapStore.getState().resetEmptyWorkspace()
    useGameStore.setState({
      localPlayer: makePlayer('u-user1', 'Alice'),
      remotePlayers: {
        'u-user2': makePlayer('u-user2', 'Bob'),
      },
    })
  })

  afterEach(() => {
    useMapStore.getState().setActiveHouseId(null)
    useMapStore.getState().setEditorOpen(false)
    useMapStore.getState().setMapData(originalMap)
    useCustomAssetsStore.setState(originalAssets)
    useGameStore.setState({
      localPlayer: originalLocalPlayer,
      remotePlayers: originalRemotePlayers,
      roomId: null,
      isHost: false,
    })
    useSavedSpacesStore.setState(originalSavedSpaces)
    vi.restoreAllMocks()
  })

  it('assigns a single owner per house and enforces at most one house per user', () => {
    useMapStore.getState().addFurniture({ id: 'house-a', defId: 'lira_house_village_red_v1', x: 10, y: 10 })
    useMapStore.getState().addFurniture({ id: 'house-b', defId: 'lira_house_village_red_v1', x: 20, y: 10 })

    // Assign Alice as owner of house-a
    const res1 = useMapStore.getState().setHouseOwner('house-a', { ownerId: 'u-user1', ownerName: 'Alice' })
    expect(res1.ok).toBe(true)

    const mapAfterClaim = useMapStore.getState().mapData
    expect(mapAfterClaim.furniture.find((f) => f.id === 'house-a')?.houseOwnerId).toBe('u-user1')
    expect(mapAfterClaim.houseInteriors?.['house-a']?.ownerId).toBe('u-user1')
    expect(mapAfterClaim.houseInteriors?.['house-a']?.ownerName).toBe('Alice')

    // Alice cannot also own house-b (1 house per user)
    const resDupUser = useMapStore.getState().setHouseOwner('house-b', { ownerId: 'u-user1', ownerName: 'Alice' })
    expect(resDupUser).toEqual({
      ok: false,
      reason: 'user_already_owns_house',
      existingHouseId: 'house-a',
    })

    // A regular participant cannot steal or release Alice's house.
    useGameStore.getState().setLocalPlayer(makePlayer('u-user2', 'Bob'))
    const resSteal = useMapStore.getState().setHouseOwner('house-a', { ownerId: 'u-user2', ownerName: 'Bob' })
    expect(resSteal).toEqual({ ok: false, reason: 'not_owner' })
    const resClearByBob = useMapStore.getState().setHouseOwner('house-a', null)
    expect(resClearByBob).toEqual({ ok: false, reason: 'not_owner' })

    // Alice can remove her own ownership and then claim house-b
    useGameStore.getState().setLocalPlayer(makePlayer('u-user1', 'Alice'))
    expect(useMapStore.getState().setHouseOwner('house-a', null).ok).toBe(true)
    expect(useMapStore.getState().mapData.furniture.find((f) => f.id === 'house-a')?.houseOwnerId).toBeUndefined()
    expect(useMapStore.getState().mapData.houseInteriors?.['house-a']?.ownerId).toBeUndefined()

    const resClaimB = useMapStore.getState().setHouseOwner('house-b', { ownerId: 'u-user1', ownerName: 'Alice' })
    expect(resClaimB.ok).toBe(true)
    expect(useMapStore.getState().mapData.furniture.find((f) => f.id === 'house-b')?.houseOwnerId).toBe('u-user1')
  })

  it('lets only the current host reassign another player’s house without changing the interior', () => {
    const map = useMapStore.getState()
    map.addFurniture({ id: 'home', defId: 'lira_house_village_red_v1', x: 10, y: 10 })
    map.addFurniture({ id: 'other', defId: 'lira_house_village_red_v1', x: 20, y: 10 })
    map.setHouseOwner('home', { ownerId: 'u-user1', ownerName: 'Alice' })
    map.setHouseOwner('other', { ownerId: 'u-other' })
    map.setActiveHouseId('home')
    map.addFurniture({ id: 'desk', defId: 'desk', x: 3, y: 3 })
    map.setActiveHouseId(null)
    const before = useMapStore.getState().mapData.houseInteriors!.home
    useGameStore.setState({ localPlayer: makePlayer('u-host', 'Host'), isHost: true })

    expect(map.canEditHouse('home')).toBe(false)
    expect(map.setHouseOwner('home', null)).toEqual({ ok: false, reason: 'not_owner' })
    expect(map.setHouseOwner('home', { ownerId: 'u-other' })).toMatchObject({
      ok: false, reason: 'user_already_owns_house',
    })
    const newOwner = { ownerId: 'u-user2', ownerName: 'Bob' }
    expect(map.setHouseOwner('home', newOwner).ok).toBe(true)
    const after = useMapStore.getState().mapData
    expect(after.houseInteriors!.home).toEqual({ ...before, ...newOwner })
    expect(after.furniture.find(f => f.id === 'home')).toMatchObject({ houseOwnerId: 'u-user2', houseOwnerName: 'Bob' })
    expect(map.canEditHouse('home')).toBe(false)

    useGameStore.setState({ isHost: false, localPlayer: { ...makePlayer('u-host', 'Host'), role: 'host' } })
    expect(map.setHouseOwner('home', { ownerId: 'u-host' })).toEqual({ ok: false, reason: 'not_owner' })
    useGameStore.setState({ localPlayer: makePlayer('u-user1', 'Alice') })
    expect(map.canEditHouse('home')).toBe(false)
    useGameStore.setState({ localPlayer: makePlayer('u-user2', 'Bob') })
    expect(map.canEditHouse('home')).toBe(true)
  })

  it('blocks all local edits to an owned house by non-owners while allowing unowned and owner edits', () => {
    useMapStore.getState().addFurniture({ id: 'house-alice', defId: 'lira_house_village_red_v1', x: 10, y: 10 })
    useMapStore.getState().addFurniture({ id: 'house-public', defId: 'lira_house_village_red_v1', x: 20, y: 10 })
    useMapStore.getState().setHouseOwner('house-alice', { ownerId: 'u-user1', ownerName: 'Alice' })

    // Alice can edit her own house and reset interior while keeping ownership
    useMapStore.getState().setActiveHouseId('house-alice')
    useMapStore.getState().setEditorOpen(true)
    expect(useMapStore.getState().isEditorOpen).toBe(true)

    useMapStore.getState().setFloorTile(3, 3, 'tile_checker')
    useMapStore.getState().setWallTile(3, 4, 'brick_red')
    useMapStore.getState().addFurniture({ id: 'chair-owner', defId: 'chair_blue', x: 4, y: 4 })
    useMapStore.getState().addOrUpdateZone({
      id: 'zone-in-house',
      name: 'Quarto',
      color: '#4c6ef5',
      x: 2,
      y: 2,
      width: 3,
      height: 3,
    })

    const aliceInterior = useMapStore.getState().mapData.houseInteriors!['house-alice']
    expect(aliceInterior.floors[3][3]).toBe('tile_checker')
    expect(aliceInterior.walls[3]?.[4] ?? aliceInterior.walls[4]?.[3]).toBeDefined()
    expect(aliceInterior.furniture.some((f) => f.id === 'chair-owner')).toBe(true)
    expect(aliceInterior.zones.some((z) => z.id === 'zone-in-house')).toBe(true)

    // Switch to Bob (non-owner) on the outside map with editor open, then enter Alice's house
    useMapStore.getState().setActiveHouseId(null)
    useGameStore.getState().setLocalPlayer(makePlayer('u-user2', 'Bob'))
    expect(useMapStore.getState().canEditHouse('house-alice')).toBe(false)
    expect(useMapStore.getState().canEditHouse('house-public')).toBe(true)

    // Entering Alice's house auto-closes the editor and prevents reopening it
    expect(useMapStore.getState().isEditorOpen).toBe(true)
    expect(enterHouse('house-alice', { skipTransition: true })).toBe(true)
    expect(useMapStore.getState().isEditorOpen).toBe(false)
    useMapStore.getState().setEditorOpen(true)
    expect(useMapStore.getState().isEditorOpen).toBe(false)
    useMapStore.getState().toggleEditor()
    expect(useMapStore.getState().isEditorOpen).toBe(false)

    // Direct store mutations inside Alice's house must be ignored
    useMapStore.getState().setFloorTile(2, 2, 'concrete')
    useMapStore.getState().setWallTile(2, 3, 'stone_dark')
    useMapStore.getState().addFurniture({ id: 'chair-bob', defId: 'chair_blue', x: 5, y: 5 })
    useMapStore.getState().updateFurniture('chair-owner', { x: 6 })
    useMapStore.getState().removeFurnitureById('chair-owner')
    useMapStore.getState().updateZone('zone-in-house', { name: 'Hacked' })
    useMapStore.getState().removeZone('zone-in-house')
    useMapStore.getState().resetActiveHouseInterior()
    useMapStore.getState().updateHouseInteriorConfig('house-alice', { name: 'Casa do Bob', width: 20 })

    const afterBobAttempts = useMapStore.getState().mapData.houseInteriors!['house-alice']
    expect(afterBobAttempts.floors[2][2]).not.toBe('concrete')
    expect(afterBobAttempts.furniture.map((f) => f.id)).toEqual(['chair-owner'])
    expect(afterBobAttempts.furniture[0].x).toBe(4)
    expect(afterBobAttempts.zones[0].name).toBe('Quarto')
    expect(afterBobAttempts.name).not.toBe('Casa do Bob')

    // Root map actions by Bob cannot move, edit, or delete Alice's house
    useMapStore.getState().setActiveHouseId(null)
    useMapStore.getState().updateFurniture('house-alice', { x: 1, y: 1 })
    useMapStore.getState().removeFurnitureById('house-alice')
    useMapStore.getState().removeFurnitureAt(10, 10)
    useMapStore.getState().removeFurnitureByDefId('lira_house_village_red_v1')

    const rootAfterBob = useMapStore.getState().mapData
    const aliceRoot = rootAfterBob.furniture.find((f) => f.id === 'house-alice')
    expect(aliceRoot).toBeDefined()
    expect(aliceRoot?.x).toBe(10)
    expect(aliceRoot?.y).toBe(10)
    // Unowned house-public WAS removed by removeFurnitureByDefId
    expect(rootAfterBob.furniture.some((f) => f.id === 'house-public')).toBe(false)

    // Alice resetting her own interior preserves ownership
    useGameStore.getState().setLocalPlayer(makePlayer('u-user1', 'Alice'))
    useMapStore.getState().setActiveHouseId('house-alice')
    useMapStore.getState().resetActiveHouseInterior()
    expect(useMapStore.getState().mapData.houseInteriors?.['house-alice']?.ownerId).toBe('u-user1')
    expect(useMapStore.getState().mapData.houseInteriors?.['house-alice']?.furniture).toEqual([])
  })

  it('persists ownership across serialization and sanitizes duplicate ownership', () => {
    useMapStore.getState().addFurniture({ id: 'h-1', defId: 'lira_house_village_red_v1', x: 8, y: 8 })
    useMapStore.getState().addFurniture({ id: 'h-2', defId: 'lira_house_village_red_v1', x: 16, y: 8 })
    useMapStore.getState().setHouseOwner('h-1', { ownerId: 'u-user1', ownerName: 'Alice' })

    const compressed = compressMapDataForStorage(useMapStore.getState().mapData)
    const parsed = storedMapSchema.parse(compressed)
    const hydrated = hydrateMapData(parsed)

    expect(hydrated.furniture.find((f) => f.id === 'h-1')?.houseOwnerId).toBe('u-user1')
    expect(hydrated.houseInteriors?.['h-1']?.ownerId).toBe('u-user1')
    expect(hydrated.houseInteriors?.['h-1']?.ownerName).toBe('Alice')

    // Corrupt map with duplicate ownership for u-user1 on h-2 gets sanitized
    const corrupted = {
      ...hydrated,
      furniture: hydrated.furniture.map((f) =>
        f.id === 'h-2' ? { ...f, houseOwnerId: 'u-user1', houseOwnerName: 'Alice' } : f
      ),
    }
    const sanitized = sanitizeHouseOwnerships(corrupted)
    expect(sanitized.furniture.find((f) => f.id === 'h-1')?.houseOwnerId).toBe('u-user1')
    expect(sanitized.furniture.find((f) => f.id === 'h-2')?.houseOwnerId).toBeUndefined()
  })

  it('enforces house ownership on P2P MAP_EDIT and MAP_SYNC messages', () => {
    useMapStore.getState().addFurniture({ id: 'h-owned', defId: 'lira_house_village_red_v1', x: 10, y: 10 })
    useMapStore.getState().setHouseOwner('h-owned', { ownerId: 'u-user1', ownerName: 'Alice' })
    useMapStore.getState().ensureHouseInterior('h-owned')

    const broadcast = vi.fn()
    const removePeer = vi.fn()
    const checkZone = vi.fn()

    // Bob (peer 'u-user2') attempts MAP_EDIT inside Alice's house -> rejected, NOT broadcast
    processNetworkMessage(
      {
        type: 'MAP_EDIT',
        senderId: 'u-user2',
        timestamp: Date.now(),
        payload: {
          action: 'add_furniture',
          data: {
            houseId: 'h-owned',
            furniture: { id: 'bob-chair', defId: 'chair_blue', x: 3, y: 3 },
          },
        },
      },
      'u-user2',
      true,
      broadcast,
      removePeer,
      checkZone
    )
    expect(useMapStore.getState().mapData.houseInteriors?.['h-owned']?.furniture).toHaveLength(0)
    expect(broadcast).not.toHaveBeenCalled()

    // Bob attempts MAP_EDIT to delete Alice's house on root map -> rejected
    processNetworkMessage(
      {
        type: 'MAP_EDIT',
        senderId: 'u-user2',
        timestamp: Date.now(),
        payload: {
          action: 'remove_furniture',
          data: { id: 'h-owned' },
        },
      },
      'u-user2',
      true,
      broadcast,
      removePeer,
      checkZone
    )
    expect(useMapStore.getState().mapData.furniture.some((f) => f.id === 'h-owned')).toBe(true)
    expect(broadcast).not.toHaveBeenCalled()

    // Alice (owner) sends MAP_EDIT inside her house -> accepted & broadcast
    processNetworkMessage(
      {
        type: 'MAP_EDIT',
        senderId: 'u-user1',
        timestamp: Date.now(),
        payload: {
          action: 'add_furniture',
          data: {
            houseId: 'h-owned',
            furniture: { id: 'alice-chair', defId: 'chair_blue', x: 3, y: 3 },
          },
        },
      },
      'u-user1',
      true,
      broadcast,
      removePeer,
      checkZone
    )
    expect(useMapStore.getState().mapData.houseInteriors?.['h-owned']?.furniture.map((f) => f.id)).toEqual([
      'alice-chair',
    ])
    expect(broadcast).toHaveBeenCalledTimes(1)

    // Bob sends MAP_SYNC removing Alice's house -> host restores Alice's house and rebroadcasts to correct Bob
    broadcast.mockClear()
    const currentMap = useMapStore.getState().mapData
    const maliciousMap = {
      ...currentMap,
      furniture: currentMap.furniture.filter((f) => f.id !== 'h-owned'),
      houseInteriors: {},
    }
    processNetworkMessage(
      {
        type: 'MAP_SYNC',
        senderId: 'u-user2',
        timestamp: Date.now(),
        payload: { mapData: maliciousMap },
      },
      'u-user2',
      true,
      broadcast,
      removePeer,
      checkZone,
      'lira-host'
    )
    expect(useMapStore.getState().mapData.furniture.some((f) => f.id === 'h-owned')).toBe(true)
    expect(useMapStore.getState().mapData.houseInteriors?.['h-owned']?.ownerId).toBe('u-user1')
    expect(broadcast).toHaveBeenCalledTimes(1)
    expect(broadcast.mock.calls[0][1]).toBeUndefined()
    expect(houseZoneIdForFurniture('h-owned')).toBe('house-zone-h-owned')
  })

  it('does not overwrite an unrelated saved space when a guest claims a house in another room', () => {
    const previousMap = createEmptyWorkspace()
    previousMap.id = 'previous-local-map'
    previousMap.name = 'Meu Espaço Anterior'

    const saveCurrentMapSpy = vi.fn()
    const createSavedSpaceSpy = vi.fn()

    useSavedSpacesStore.setState({
      activeSpaceId: 'space-prev',
      savedSpaces: [
        {
          id: 'space-prev',
          roomCode: 'MYROOM01',
          name: 'Meu Espaço Anterior',
          createdAt: 1,
          updatedAt: 1,
          mapData: previousMap,
        },
      ],
      saveCurrentMapToSpace: saveCurrentMapSpy,
      createSavedSpace: createSavedSpaceSpy,
    })

    useGameStore.setState({
      roomId: 'HOST9999',
      isHost: false,
    })

    useMapStore.getState().addFurniture({ id: 'h-guest-room', defId: 'lira_house_village_red_v1', x: 10, y: 10 })
    const res = useMapStore.getState().setHouseOwner('h-guest-room', { ownerId: 'u-user1', ownerName: 'Alice' })
    expect(res.ok).toBe(true)
    expect(saveCurrentMapSpy).not.toHaveBeenCalled()
    expect(createSavedSpaceSpy).not.toHaveBeenCalled()
  })

  it('attributes relayed P2P MAP_EDIT on non-host guests to msg.senderId while host still trusts peerId', () => {
    useMapStore.getState().addFurniture({ id: 'h-alice', defId: 'lira_house_village_red_v1', x: 10, y: 10 })
    useMapStore.getState().setHouseOwner('h-alice', { ownerId: 'u-user1', ownerName: 'Alice' })
    useMapStore.getState().ensureHouseInterior('h-alice')

    const broadcast = vi.fn()
    const removePeer = vi.fn()
    const checkZone = vi.fn()

    // Guest 3 (Charlie) receives a MAP_EDIT relayed by the host (peerId = 'lira-room-host')
    // whose original author is Alice (msg.senderId = 'peer-alice' with gameId = 'u-user1').
    useGameStore.setState({
      localPlayer: makePlayer('u-user3', 'Charlie'),
      remotePlayers: {
        'lira-room-host': makePlayer('u-host', 'Host'),
        'peer-alice': { ...makePlayer('u-user1', 'Alice'), id: 'peer-alice', gameId: 'u-user1' },
      },
    })

    processNetworkMessage(
      {
        type: 'MAP_EDIT',
        senderId: 'peer-alice',
        timestamp: Date.now(),
        payload: {
          action: 'add_furniture',
          data: {
            houseId: 'h-alice',
            furniture: { id: 'relayed-sofa', defId: 'chair_blue', x: 4, y: 4 },
          },
        },
      },
      'lira-room-host',
      false,
      broadcast,
      removePeer,
      checkZone
    )

    expect(
      useMapStore.getState().mapData.houseInteriors?.['h-alice']?.furniture.some((f) => f.id === 'relayed-sofa')
    ).toBe(true)

    // Meanwhile, a host receiving a spoofed senderId from non-owner peer-bob must still reject it.
    useGameStore.setState({
      localPlayer: makePlayer('u-host', 'Host'),
      remotePlayers: {
        'peer-bob': { ...makePlayer('u-user2', 'Bob'), id: 'peer-bob', gameId: 'u-user2' },
        'peer-alice': { ...makePlayer('u-user1', 'Alice'), id: 'peer-alice', gameId: 'u-user1' },
      },
    })

    processNetworkMessage(
      {
        type: 'MAP_EDIT',
        senderId: 'peer-alice',
        timestamp: Date.now(),
        payload: {
          action: 'add_furniture',
          data: {
            houseId: 'h-alice',
            furniture: { id: 'spoofed-chair', defId: 'chair_blue', x: 5, y: 5 },
          },
        },
      },
      'peer-bob',
      true,
      broadcast,
      removePeer,
      checkZone
    )

    expect(
      useMapStore.getState().mapData.houseInteriors?.['h-alice']?.furniture.some((f) => f.id === 'spoofed-chair')
    ).toBe(false)
    expect(broadcast).not.toHaveBeenCalled()
  })

  it('auto-saves the new map (not the previous map) when setMapData closes the editor on ownership change', () => {
    useMapStore.getState().addFurniture({ id: 'h-claimed', defId: 'lira_house_village_red_v1', x: 10, y: 10 })
    useMapStore.getState().setActiveHouseId('h-claimed')
    useMapStore.getState().setEditorOpen(true)
    expect(useMapStore.getState().isEditorOpen).toBe(true)

    const saveCurrentMapSpy = vi.fn()
    useSavedSpacesStore.setState({
      activeSpaceId: 'space-host',
      savedSpaces: [
        {
          id: 'space-host',
          roomCode: 'ROOM1234',
          name: 'Espaço Host',
          createdAt: 1,
          updatedAt: 1,
          mapData: useMapStore.getState().mapData,
        },
      ],
      saveCurrentMapToSpace: saveCurrentMapSpy,
    })
    useGameStore.setState({
      roomId: 'ROOM1234',
      isHost: true,
    })

    const incomingMap = {
      ...useMapStore.getState().mapData,
      furniture: useMapStore.getState().mapData.furniture.map((f) =>
        f.id === 'h-claimed' ? { ...f, houseOwnerId: 'u-user2', houseOwnerName: 'Bob' } : f
      ),
      houseInteriors: {
        ...useMapStore.getState().mapData.houseInteriors,
        'h-claimed': {
          ...useMapStore.getState().mapData.houseInteriors!['h-claimed'],
          ownerId: 'u-user2',
          ownerName: 'Bob',
        },
      },
    }

    useMapStore.getState().setMapData(incomingMap)

    expect(useMapStore.getState().isEditorOpen).toBe(false)
    expect(saveCurrentMapSpy).toHaveBeenCalledTimes(1)
    const savedMapArg = saveCurrentMapSpy.mock.calls[0][1]
    expect(savedMapArg.furniture.find((f: any) => f.id === 'h-claimed')?.houseOwnerId).toBe('u-user2')
    expect(savedMapArg.houseInteriors?.['h-claimed']?.ownerId).toBe('u-user2')
  })

  it('expands reset map bounds when preserving another owner house positioned beyond default workspace dimensions', () => {
    const baseLarge = createEmptyWorkspace()
    const largeMap = {
      ...baseLarge,
      width: 100,
      height: 60,
      floors: Array.from({ length: 60 }, () => Array.from({ length: 100 }, () => 'wood_parquet' as const)),
      walls: Array.from({ length: 60 }, (_, y) =>
        Array.from({ length: 100 }, (_, x) =>
          y === 0 || y === 59 || x === 0 || x === 99 ? ('drywall_white' as const) : null
        )
      ),
    }

    useMapStore.getState().setMapData(largeMap)
    useGameStore.getState().setLocalPlayer(makePlayer('u-user2', 'Bob'))
    useMapStore.getState().addFurniture({ id: 'h-far', defId: 'lira_house_village_red_v1', x: 80, y: 45 })
    useMapStore.getState().setHouseOwner('h-far', { ownerId: 'u-user2', ownerName: 'Bob' })

    // Alice (not owner of h-far) resets map to createEmptyWorkspace() (68x40)
    useGameStore.getState().setLocalPlayer(makePlayer('u-user1', 'Alice'))
    const resetResult = preserveOtherOwnersHouses(
      useMapStore.getState().mapData,
      createEmptyWorkspace(),
      useGameStore.getState().localPlayer
    )

    const preserved = resetResult.furniture.find((f) => f.id === 'h-far')
    expect(preserved).toBeDefined()
    expect(preserved?.x).toBe(80)
    expect(preserved?.y).toBe(45)
    expect(resetResult.width).toBeGreaterThanOrEqual(86)
    expect(resetResult.height).toBeGreaterThanOrEqual(51)
    expect(resetResult.floors[45][80]).toBe('wood_parquet')
    // Old 68x40 perimeter walls at x=67 / y=39 must not bisect the expanded playable area
    expect(resetResult.walls[20][67]).toBeNull()
    expect(resetResult.walls[39][20]).toBeNull()
  })
})
