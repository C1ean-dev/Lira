import type { FriendProfile } from '../types/game'
import type { FloorType, HouseInteriorSpace, MapData, PlacedFurniture, WallType } from '../types/map'

export interface PlayerIdentityLike {
  id?: string | null
  gameId?: string | null
  name?: string | null
}

export interface HouseOwnerInfo {
  ownerId: string
  ownerName?: string
}

export interface OwnedHouseSummary {
  houseId: string
  name: string
  ownerId: string
  ownerName?: string
}

export type SetHouseOwnerResult =
  | { ok: true; mapData: MapData }
  | {
      ok: false
      reason: 'house_not_found' | 'not_owner' | 'user_already_owns_house' | 'invalid_owner'
      existingHouseId?: string
    }

function cleanString(value: unknown): string {
  return typeof value === 'string' ? value.trim() : ''
}

function isPlainEqual(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true
  if (typeof a !== typeof b || a === null || b === null) return false
  if (typeof a !== 'object') return false
  if (Array.isArray(a) || Array.isArray(b)) {
    if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false
    for (let i = 0; i < a.length; i++) {
      if (!isPlainEqual(a[i], b[i])) return false
    }
    return true
  }
  const objA = a as Record<string, unknown>
  const objB = b as Record<string, unknown>
  const keysA = Object.keys(objA).filter((k) => objA[k] !== undefined)
  const keysB = Object.keys(objB).filter((k) => objB[k] !== undefined)
  if (keysA.length !== keysB.length) return false
  for (const key of keysA) {
    if (!Object.prototype.hasOwnProperty.call(objB, key)) return false
    if (!isPlainEqual(objA[key], objB[key])) return false
  }
  return true
}

export function getCanonicalPlayerUserId(player?: PlayerIdentityLike | null): string | null {
  if (!player) return null
  const gameId = cleanString(player.gameId)
  if (gameId) return gameId
  const id = cleanString(player.id)
  return id || null
}

export function isPlayerHouseOwner(
  ownerId: string | null | undefined,
  player?: PlayerIdentityLike | null
): boolean {
  const normalizedOwner = cleanString(ownerId)
  if (!normalizedOwner || !player) return false
  const canonical = getCanonicalPlayerUserId(player)
  if (canonical && canonical === normalizedOwner) return true
  const rawId = cleanString(player.id)
  if (rawId && rawId === normalizedOwner) return true
  const rawGameId = cleanString(player.gameId)
  return Boolean(rawGameId && rawGameId === normalizedOwner)
}

export function getHouseOwner(mapData: MapData | null | undefined, houseId: string): HouseOwnerInfo | null {
  if (!mapData || !houseId) return null
  const interior = mapData.houseInteriors?.[houseId]
  const furniture = Array.isArray(mapData.furniture) ? mapData.furniture : []
  const furn = furniture.find((f) => f.id === houseId)
  const ownerId = cleanString(interior?.ownerId) || cleanString(furn?.houseOwnerId)
  if (!ownerId) return null
  const ownerName = cleanString(interior?.ownerName) || cleanString(furn?.houseOwnerName)
  return ownerName ? { ownerId, ownerName } : { ownerId }
}

export function canPlayerEditHouse(
  mapData: MapData | null | undefined,
  houseId: string,
  player?: PlayerIdentityLike | null
): boolean {
  const owner = getHouseOwner(mapData, houseId)
  if (!owner) return true
  return isPlayerHouseOwner(owner.ownerId, player)
}

function matchesOwnerTarget(
  ownerId: string,
  playerOrOwnerId?: PlayerIdentityLike | string | null
): boolean {
  if (!playerOrOwnerId) return false
  if (typeof playerOrOwnerId === 'string') {
    const trimmed = cleanString(playerOrOwnerId)
    return Boolean(trimmed && trimmed === ownerId)
  }
  return isPlayerHouseOwner(ownerId, playerOrOwnerId)
}

export function findOwnedHouse(
  mapData: MapData | null | undefined,
  playerOrOwnerId?: PlayerIdentityLike | string | null
): OwnedHouseSummary | null {
  if (!mapData || !Array.isArray(mapData.furniture) || !playerOrOwnerId) return null
  for (const furn of mapData.furniture) {
    const owner = getHouseOwner(mapData, furn.id)
    if (!owner) continue
    if (matchesOwnerTarget(owner.ownerId, playerOrOwnerId)) {
      const interior = mapData.houseInteriors?.[furn.id]
      const name = cleanString(furn.houseName) || cleanString(interior?.name) || 'Casa'
      return {
        houseId: furn.id,
        name,
        ownerId: owner.ownerId,
        ...(owner.ownerName ? { ownerName: owner.ownerName } : {}),
      }
    }
  }
  return null
}

export function findOwnedHouseId(
  mapData: MapData,
  playerOrOwnerId?: PlayerIdentityLike | string | null
): string | null {
  return findOwnedHouse(mapData, playerOrOwnerId)?.houseId ?? null
}

export function resolveHouseOwnerDisplayName(
  owner: HouseOwnerInfo | null | undefined,
  localPlayer: PlayerIdentityLike,
  remotePlayers: Record<string, PlayerIdentityLike>,
  friendProfiles?: Record<string, Pick<FriendProfile, 'id' | 'actualUserId' | 'gameId' | 'name'>>
): string {
  if (!owner) return ''
  if (isPlayerHouseOwner(owner.ownerId, localPlayer)) {
    return cleanString(localPlayer.name) || owner.ownerName || owner.ownerId
  }
  for (const remote of Object.values(remotePlayers)) {
    if (isPlayerHouseOwner(owner.ownerId, remote)) {
      return cleanString(remote.name) || owner.ownerName || owner.ownerId
    }
  }
  if (friendProfiles) {
    for (const friend of Object.values(friendProfiles)) {
      if (
        cleanString(friend.actualUserId) === owner.ownerId ||
        cleanString(friend.gameId) === owner.ownerId ||
        cleanString(friend.id) === owner.ownerId
      ) {
        return cleanString(friend.name) || owner.ownerName || owner.ownerId
      }
    }
  }
  return owner.ownerName || owner.ownerId
}

function stripFurnitureOwner(furn: PlacedFurniture): PlacedFurniture {
  if (furn.houseOwnerId === undefined && furn.houseOwnerName === undefined) return furn
  const { houseOwnerId: _id, houseOwnerName: _name, ...rest } = furn
  return rest
}

function withFurnitureOwner(furn: PlacedFurniture, owner: HouseOwnerInfo | null): PlacedFurniture {
  if (!owner) return stripFurnitureOwner(furn)
  const cleanName = cleanString(owner.ownerName)
  if (cleanName) {
    if (furn.houseOwnerId === owner.ownerId && furn.houseOwnerName === cleanName) return furn
    return { ...furn, houseOwnerId: owner.ownerId, houseOwnerName: cleanName }
  }
  if (furn.houseOwnerId === owner.ownerId && furn.houseOwnerName === undefined) return furn
  const { houseOwnerName: _name, ...rest } = furn
  return { ...rest, houseOwnerId: owner.ownerId }
}

function stripInteriorOwner(interior: HouseInteriorSpace): HouseInteriorSpace {
  if (interior.ownerId === undefined && interior.ownerName === undefined) return interior
  const { ownerId: _id, ownerName: _name, ...rest } = interior
  return rest
}

function withInteriorOwner(interior: HouseInteriorSpace, owner: HouseOwnerInfo | null): HouseInteriorSpace {
  if (!owner) return stripInteriorOwner(interior)
  const cleanName = cleanString(owner.ownerName)
  if (cleanName) {
    if (interior.ownerId === owner.ownerId && interior.ownerName === cleanName) return interior
    return { ...interior, ownerId: owner.ownerId, ownerName: cleanName }
  }
  if (interior.ownerId === owner.ownerId && interior.ownerName === undefined) return interior
  const { ownerName: _name, ...rest } = interior
  return { ...rest, ownerId: owner.ownerId }
}

export function sanitizeHouseOwnerships(mapData: MapData): MapData {
  if (!mapData || typeof mapData !== 'object') return mapData
  const furniture = Array.isArray(mapData.furniture) ? mapData.furniture : null
  const seenOwners = new Set<string>()
  const furnitureIds = new Set<string>()
  let furnitureChanged = false
  let interiorsChanged = false

  const nextInteriors: Record<string, HouseInteriorSpace> = mapData.houseInteriors
    ? { ...mapData.houseInteriors }
    : {}

  const nextFurniture = furniture
    ? furniture.map((furn) => {
        furnitureIds.add(furn.id)
        const interior = mapData.houseInteriors?.[furn.id]
        const rawOwnerId = cleanString(interior?.ownerId) || cleanString(furn.houseOwnerId)
        const rawOwnerName = cleanString(interior?.ownerName) || cleanString(furn.houseOwnerName)

        let resolvedOwner: HouseOwnerInfo | null = null
        if (rawOwnerId && !seenOwners.has(rawOwnerId)) {
          seenOwners.add(rawOwnerId)
          resolvedOwner = rawOwnerName ? { ownerId: rawOwnerId, ownerName: rawOwnerName } : { ownerId: rawOwnerId }
        }

        const updatedFurn = withFurnitureOwner(furn, resolvedOwner)
        if (updatedFurn !== furn) furnitureChanged = true

        if (interior) {
          const updatedInt = withInteriorOwner(interior, resolvedOwner)
          if (updatedInt !== interior) {
            nextInteriors[furn.id] = updatedInt
            interiorsChanged = true
          }
        }

        return updatedFurn
      })
    : []

  if (mapData.houseInteriors) {
    for (const [houseId, interior] of Object.entries(mapData.houseInteriors)) {
      if (furnitureIds.has(houseId)) continue
      const stripped = stripInteriorOwner(interior)
      if (stripped !== interior) {
        nextInteriors[houseId] = stripped
        interiorsChanged = true
      }
    }
  }

  if (!furnitureChanged && !interiorsChanged) return mapData
  return {
    ...mapData,
    ...(furnitureChanged ? { furniture: nextFurniture } : {}),
    ...(interiorsChanged ? { houseInteriors: nextInteriors } : {}),
  }
}

export function applyHouseOwnerAssignment(
  mapData: MapData,
  houseId: string,
  owner: { ownerId: string; ownerName?: string } | null,
  actor: PlayerIdentityLike | null,
  isHost: boolean,
  ensureInterior?: () => HouseInteriorSpace | null
): SetHouseOwnerResult {
  if (!mapData || !Array.isArray(mapData.furniture)) {
    return { ok: false, reason: 'house_not_found' }
  }
  const furnIndex = mapData.furniture.findIndex((f) => f.id === houseId)
  if (furnIndex < 0) {
    return { ok: false, reason: 'house_not_found' }
  }

  const existingOwner = getHouseOwner(mapData, houseId)
  // The active host may transfer an occupied house directly, but cannot release it for public editing.
  if (existingOwner && !isPlayerHouseOwner(existingOwner.ownerId, actor) && !(isHost && owner)) {
    return { ok: false, reason: 'not_owner' }
  }

  let normalizedOwner: HouseOwnerInfo | null = null
  if (owner !== null) {
    const ownerId = cleanString(owner.ownerId)
    if (!ownerId) {
      return { ok: false, reason: 'invalid_owner' }
    }
    const existingHouseId = findOwnedHouseId(mapData, ownerId)
    if (existingHouseId && existingHouseId !== houseId) {
      return { ok: false, reason: 'user_already_owns_house', existingHouseId }
    }
    const ownerName = cleanString(owner.ownerName)
    normalizedOwner = ownerName ? { ownerId, ownerName } : { ownerId }
  }

  const nextFurniture = mapData.furniture.map((f, idx) =>
    idx === furnIndex ? withFurnitureOwner(f, normalizedOwner) : f
  )

  let nextInteriors = mapData.houseInteriors
  const existingInterior = nextInteriors?.[houseId] ?? (normalizedOwner ? ensureInterior?.() ?? undefined : undefined)
  if (existingInterior) {
    nextInteriors = {
      ...(nextInteriors || {}),
      [houseId]: withInteriorOwner(existingInterior, normalizedOwner),
    }
  }

  return {
    ok: true,
    mapData: {
      ...mapData,
      furniture: nextFurniture,
      ...(nextInteriors !== mapData.houseInteriors ? { houseInteriors: nextInteriors } : {}),
    },
  }
}

function restoreProtectedHouses(
  authoritativeMap: MapData,
  candidateMap: MapData,
  actor: PlayerIdentityLike | null | undefined
): { mapData: MapData; rejectedUnauthorizedChange: boolean } {
  let nextMap = sanitizeHouseOwnerships(candidateMap)
  let rejectedUnauthorizedChange = false

  const protectedFurns = new Map<string, PlacedFurniture>()
  const protectedInteriors = new Map<string, HouseInteriorSpace | undefined>()
  const protectedOwners = new Map<string, string>()

  const authFurniture = Array.isArray(authoritativeMap?.furniture) ? authoritativeMap.furniture : []
  for (const prevFurn of authFurniture) {
    const prevOwner = getHouseOwner(authoritativeMap, prevFurn.id)
    if (!prevOwner) continue
    if (isPlayerHouseOwner(prevOwner.ownerId, actor)) continue
    protectedFurns.set(prevFurn.id, prevFurn)
    protectedInteriors.set(prevFurn.id, authoritativeMap.houseInteriors?.[prevFurn.id])
    protectedOwners.set(prevOwner.ownerId, prevFurn.id)
  }

  if (protectedFurns.size === 0) {
    return { mapData: nextMap, rejectedUnauthorizedChange: false }
  }

  const nextMapFurniture = Array.isArray(nextMap?.furniture) ? nextMap.furniture : []
  let nextFurniture = nextMapFurniture.map((furn) => {
    const furnOwner = getHouseOwner(nextMap, furn.id)
    if (furnOwner && !protectedFurns.has(furn.id)) {
      const protectedHouseId = protectedOwners.get(furnOwner.ownerId)
      if (protectedHouseId && protectedHouseId !== furn.id) {
        rejectedUnauthorizedChange = true
        return stripFurnitureOwner(furn)
      }
    }
    return furn
  })

  const nextInteriors: Record<string, HouseInteriorSpace> = nextMap.houseInteriors
    ? { ...nextMap.houseInteriors }
    : {}

  for (const [houseId, interior] of Object.entries(nextInteriors)) {
    const intOwner = cleanString(interior.ownerId)
    if (intOwner && !protectedFurns.has(houseId)) {
      const protectedHouseId = protectedOwners.get(intOwner)
      if (protectedHouseId && protectedHouseId !== houseId) {
        rejectedUnauthorizedChange = true
        nextInteriors[houseId] = stripInteriorOwner(interior)
      }
    }
  }

  for (const [houseId, prevFurn] of protectedFurns) {
    const existingIdx = nextFurniture.findIndex((f) => f.id === houseId)
    const prevInterior = protectedInteriors.get(houseId)
    const nextInterior = nextInteriors[houseId]

    if (existingIdx < 0) {
      rejectedUnauthorizedChange = true
      nextFurniture.push(prevFurn)
    } else if (!isPlainEqual(prevFurn, nextFurniture[existingIdx])) {
      rejectedUnauthorizedChange = true
      nextFurniture[existingIdx] = prevFurn
    }

    if (!isPlainEqual(prevInterior, nextInterior)) {
      rejectedUnauthorizedChange = true
      if (prevInterior) {
        nextInteriors[houseId] = prevInterior
      } else {
        delete nextInteriors[houseId]
      }
    }
  }

  if (rejectedUnauthorizedChange) {
    let expandedWidth = nextMap.width
    let expandedHeight = nextMap.height
    let expandedFloors = nextMap.floors
    let expandedWalls = nextMap.walls

    let maxProtectedX = 0
    let maxProtectedY = 0
    for (const furn of protectedFurns.values()) {
      if (furn.x > maxProtectedX) maxProtectedX = furn.x
      if (furn.y > maxProtectedY) maxProtectedY = furn.y
    }

    if (
      protectedFurns.size > 0 &&
      (maxProtectedX + 6 >= nextMap.width || maxProtectedY + 6 >= nextMap.height)
    ) {
      const targetW = Math.max(nextMap.width, authoritativeMap.width || 0, Math.ceil(maxProtectedX) + 6)
      const targetH = Math.max(nextMap.height, authoritativeMap.height || 0, Math.ceil(maxProtectedY) + 6)
      const oldW = nextMap.width
      const oldH = nextMap.height
      const fillFloor: FloorType = nextMap.defaultFloor || 'wood_parquet'
      const borderWall: WallType | null = nextMap.walls?.[0]?.[0] ?? 'drywall_white'

      const floors: FloorType[][] = []
      const walls: (WallType | null)[][] = []
      for (let y = 0; y < targetH; y++) {
        const floorRow: FloorType[] = []
        const wallRow: (WallType | null)[] = []
        for (let x = 0; x < targetW; x++) {
          const existingFloor = y < oldH && x < oldW ? nextMap.floors?.[y]?.[x] : undefined
          floorRow.push(existingFloor ?? fillFloor)

          const isNewPerimeter = y === 0 || y === targetH - 1 || x === 0 || x === targetW - 1
          if (isNewPerimeter) {
            wallRow.push(borderWall)
          } else if (y < oldH && x < oldW) {
            const wasOldBottomOrRightPerimeter = x === oldW - 1 || y === oldH - 1
            wallRow.push(wasOldBottomOrRightPerimeter ? null : (nextMap.walls?.[y]?.[x] ?? null))
          } else {
            wallRow.push(null)
          }
        }
        floors.push(floorRow)
        walls.push(wallRow)
      }
      expandedWidth = targetW
      expandedHeight = targetH
      expandedFloors = floors
      expandedWalls = walls
    }

    nextMap = {
      ...nextMap,
      width: expandedWidth,
      height: expandedHeight,
      floors: expandedFloors,
      walls: expandedWalls,
      furniture: nextFurniture,
      ...(Object.keys(nextInteriors).length > 0 ? { houseInteriors: nextInteriors } : { houseInteriors: undefined }),
    }
  }

  return {
    mapData: sanitizeHouseOwnerships(nextMap),
    rejectedUnauthorizedChange,
  }
}

export function enforceHouseOwnershipOnMapSync(
  prevMap: MapData,
  incomingMap: MapData,
  sender?: PlayerIdentityLike | null
): { mapData: MapData; rejectedUnauthorizedChange: boolean } {
  return restoreProtectedHouses(prevMap, incomingMap, sender)
}

export function preserveOtherOwnersHouses(
  currentMap: MapData,
  nextMap: MapData,
  localPlayer?: PlayerIdentityLike | null
): MapData {
  return restoreProtectedHouses(currentMap, nextMap, localPlayer).mapData
}
