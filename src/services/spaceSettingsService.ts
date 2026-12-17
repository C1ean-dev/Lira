import { PeerManager } from '../p2p/PeerManager'
import { useGameStore } from '../store/useGameStore'
import { useMapStore } from '../store/useMapStore'
import { useSavedSpacesStore } from '../store/useSavedSpacesStore'
import { canManageRoom } from '../utils/roomPermissions'
import { sanitizeRoomCode } from '../utils/roomCode'
import { isSpacePicture } from '../utils/spacePicture'
import { PublishedRoomsService } from './publishedRoomsService'
import { PublicRoomsService } from './publicRoomsService'
import type { PublicRoomInfo } from '../types/game'

export interface SpaceSettings {
  name: string
  description: string
  color: string
  picture: string | null
}

export async function saveSpaceSettings(roomId: string, draft: SpaceSettings): Promise<void> {
  const state = useGameStore.getState()
  if (!canManageRoom(state) || state.roomId !== roomId) throw new Error('Somente o host do espaço pode alterar estas configurações.')
  const name = draft.name.trim()
  const description = draft.description.trim()
  const { color, picture } = draft
  if (!name || name.length > 160 || description.length > 512 || !/^#[a-f0-9]{6}$/i.test(color) || (picture !== null && !isSpacePicture(picture))) {
    throw new Error('Confira o nome, a descrição, a cor e a foto do espaço.')
  }
  const metadata = { name, description, color }
  let published: PublicRoomInfo | null = null
  if (state.isServerPublished) {
    const service = PublishedRoomsService.getInstance()
    await service.flushPendingMapSaves()
    if (!canManageRoom(useGameStore.getState()) || useGameStore.getState().roomId !== roomId) throw new Error('Você não é mais o host deste espaço.')
    const shouldSendPicture = picture !== null || state.roomPicture !== null
    published = await service.savePublishedMap(roomId, useMapStore.getState().mapData, { ...metadata, ...(shouldSendPicture ? { picture } : {}) })
    if (shouldSendPicture && (!published || published.picture !== picture)) throw new Error('O servidor Lira não confirmou a foto do espaço. Tente novamente após a atualização do servidor.')
  }
  const current = useGameStore.getState()
  if (!canManageRoom(current) || current.roomId !== roomId) throw new Error('Você não é mais o host deste espaço.')
  current.updatePublicRoomDetails({ roomName: name, roomDescription: description, color, picture })
  const saved = useSavedSpacesStore.getState()
  const matching = saved.savedSpaces.find(space => sanitizeRoomCode(space.roomCode) === sanitizeRoomCode(roomId))
  if (matching) saved.updateSavedSpace(matching.id, { ...metadata, picture, ...(published?.revision !== undefined ? { publishedRevision: published.revision } : {}) })
  if (published) PublicRoomsService.getInstance().upsertServerPublishedRoom(published)
  PeerManager.getInstance().sendRoomDetails()
}
