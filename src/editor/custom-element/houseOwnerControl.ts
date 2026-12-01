import {
  canPlayerEditHouse,
  findOwnedHouse,
  getCanonicalPlayerUserId,
  getHouseOwner,
  isPlayerHouseOwner,
  resolveHouseOwnerDisplayName,
} from '../../engine/houseOwnership'
import { PeerManager } from '../../p2p/PeerManager'
import { useGameStore } from '../../store/useGameStore'
import { useMapStore } from '../../store/useMapStore'
import type { FriendProfile, Player } from '../../types/game'
import type { MapData } from '../../types/map'
import type { HouseOwnerCandidate, HouseOwnerControlProps } from './HouseConfigControls'

export function broadcastRootMapSync(): void {
  const pm = PeerManager.getInstance()
  pm.broadcast({
    type: 'MAP_SYNC',
    senderId: pm.getPeerId() || useGameStore.getState().localPlayer.id,
    payload: { mapData: useMapStore.getState().mapData },
    timestamp: Date.now(),
  })
}

export function buildHouseOwnerControlProps(params: {
  houseId: string
  mapData: MapData
  localPlayer: Player
  remotePlayers: Record<string, Player>
  friendProfiles?: Record<string, FriendProfile>
  onSetOwner: (owner: { ownerId: string; ownerName?: string } | null) => void
}): HouseOwnerControlProps {
  const { houseId, mapData, localPlayer, remotePlayers, friendProfiles, onSetOwner } = params
  const owner = getHouseOwner(mapData, houseId)
  const ownerName = owner
    ? resolveHouseOwnerDisplayName(owner, localPlayer, remotePlayers, friendProfiles)
    : undefined
  const canEditOwner = canPlayerEditHouse(mapData, houseId, localPlayer)
  const isLocalOwner = Boolean(owner && isPlayerHouseOwner(owner.ownerId, localPlayer))
  const localOwnedHouse = findOwnedHouse(mapData, localPlayer)
  const localCanonicalId = getCanonicalPlayerUserId(localPlayer) || localPlayer.id

  const seenIds = new Set<string>()
  const candidates: HouseOwnerCandidate[] = []

  const addCandidate = (player: Player, isLocal: boolean) => {
    const id = getCanonicalPlayerUserId(player)
    if (!id || seenIds.has(id)) return
    seenIds.add(id)
    const owned = findOwnedHouse(mapData, id)
    candidates.push({
      id,
      name: player.name || 'Jogador',
      isLocal,
      ownedHouseId: owned?.houseId,
      ownedHouseName: owned?.name,
    })
  }

  addCandidate(localPlayer, true)
  for (const remote of Object.values(remotePlayers)) {
    if (remote.isDjBot || remote.id.startsWith('dj-')) continue
    addCandidate(remote, false)
  }

  if (owner && !seenIds.has(owner.ownerId)) {
    candidates.push({
      id: owner.ownerId,
      name: ownerName || owner.ownerId,
      isLocal: isLocalOwner,
      ownedHouseId: houseId,
    })
  }

  return {
    houseId,
    ownerId: owner?.ownerId,
    ownerName,
    isLocalOwner,
    canEditOwner,
    localUserId: localCanonicalId,
    localUserName: localPlayer.name || 'Você',
    localOwnedHouseId: localOwnedHouse?.houseId,
    localOwnedHouseName: localOwnedHouse?.name,
    candidates,
    onSetOwner,
  }
}
