import { create } from 'zustand'
import { normalizeSpaceInvite } from '../utils/spaceInviteLink'

interface RoomJoinStore {
  pendingRoomCode: string | null
  pendingFriendId?: string
  requestJoin: (roomCode: string, friendId?: string) => void
  clear: () => void
}

export const useRoomJoinStore = create<RoomJoinStore>((set) => ({
  pendingRoomCode: null,
  requestJoin: (roomCode, friendId) => {
    try {
      const code = normalizeSpaceInvite(roomCode)
      set({ pendingRoomCode: code, pendingFriendId: friendId })
    } catch { /* Ignore malformed external invitations without leaving the current space. */ }
  },
  clear: () => set({ pendingRoomCode: null, pendingFriendId: undefined }),
}))
