import { z } from 'zod'
import { createStoredState, getLocalStorage } from './persistedState'
import { playerSchema } from '../validation/schemas'
import { create } from 'zustand'
import { avatarWithAssetReferences } from '../assets/avatarReferences'
import { Player, PresenceStatus, PresenceInfo, sanitizePresence, STATUS_META, ReactionItem, AvatarConfig, UserRole, PlayerPermissions, ConnectionStatus, RoomKnockRequest, KnockStatus, FriendProfile } from '../types/game'
import { UserProfile } from '../types/profile'
import { DEFAULT_USER_PROFILE } from '../data/profileCatalog'
import { resolveProfile } from '../utils/profileUtils'
import { SignalingTier, CURRENT_LIRA_VERSION, MIN_COMPATIBLE_VERSION } from '../types/p2p'
import { DEFAULT_AVATAR } from '../engine/Constants'
import { PublicRoomsService } from '../services/publicRoomsService'
import { generateUserId, isUserId, getPlayerUserId, getFriendUserId, findFriendKey } from '../utils/userId'
import { registerReportContext } from '../utils/reportContext'
import { diagLog } from '../utils/diagnosticLogger'
import { reportStorageFailure } from '../utils/storageReport'
import { playSoundEffect } from '../utils/soundEffects'

const PROFILE_STORAGE_KEY = 'lira_user_profile'
const AVAILABLE_ROOMS_KEY = 'lira_available_rooms'
const FRIENDS_STORAGE_KEY = 'lira_friends_list'
const FRIEND_PROFILES_STORAGE_KEY = 'lira_friend_profiles'

export interface SavedProfile {
  id?: string
  name?: string
  profilePicture?: string
  profile?: UserProfile
  avatar?: AvatarConfig
  status?: PresenceStatus
  statusText?: string
  statusEmoji?: string
}

const getStorage = getLocalStorage
const profilePreferences = createStoredState<SavedProfile>(PROFILE_STORAGE_KEY, playerSchema, {})
const friendsPreferences = createStoredState(FRIENDS_STORAGE_KEY, z.array(z.string()), [])
const friendProfileSchema = z.custom<FriendProfile>(value => !!value && typeof value === 'object' && typeof (value as FriendProfile).id === 'string' && typeof (value as FriendProfile).name === 'string')
const friendProfilesPreferences = createStoredState(FRIEND_PROFILES_STORAGE_KEY, z.record(z.string(), friendProfileSchema), {})
const loadSavedProfile = () => profilePreferences.getState()
const saveProfile = (data: Partial<SavedProfile>) => {
  profilePreferences.setState(Object.fromEntries(Object.entries(data).filter(([, value]) => value !== undefined)))
}

const syncPublicRoomRegistration = (roomId: string | null, isPublic: boolean, roomName?: string) => {
  if (!roomId) return
  try {
    const storage = getStorage()
    if (!storage) return

    const raw = storage.getItem(AVAILABLE_ROOMS_KEY)
    let rooms: any[] = raw ? JSON.parse(raw) : []
    if (!Array.isArray(rooms)) rooms = []

    if (isPublic) {
      const existingIdx = rooms.findIndex((r) => r.code === roomId)
      const roomEntry = {
        id: 'avail-' + roomId,
        name: roomName || `Espaço Público (${roomId})`,
        code: roomId,
        color: '#3b82f6',
        description: 'Sala pública aberta para todos',
      }
      if (existingIdx >= 0) {
        rooms[existingIdx] = roomEntry
      } else {
        rooms.unshift(roomEntry)
      }
    } else {
      rooms = rooms.filter((r) => r.code !== roomId)
    }
    storage.setItem(AVAILABLE_ROOMS_KEY, JSON.stringify(rooms))
  } catch (e) {
    reportStorageFailure('write', AVAILABLE_ROOMS_KEY, e)
  }
}

const saved = loadSavedProfile() || {}

const savedUserId = isUserId(saved.id) ? saved.id : generateUserId()
const initialProfile: UserProfile = {
  ...resolveProfile(saved.profile),
  memberSince: saved.profile?.memberSince || Date.now(),
}
if (saved.id !== savedUserId) {
  saveProfile({ id: savedUserId, profile: initialProfile })
}

interface RoomSessionOptions {
  roomName?: string
  roomDescription?: string
  picture?: string | null
  isPublic?: boolean
  maxPlayers?: number
  color?: string
  isServerPublished?: boolean
  publishedOwnerKeyFp?: string | null
}

interface GameStore {
  localPlayer: Player
  setLocalPlayer: (player: Partial<Player>) => void
  setLocalPosition: (x: number, y: number, direction: 'up' | 'down' | 'left' | 'right', isMoving: boolean) => void
  setLocalStatus: {
    (status: PresenceStatus, statusText?: string, statusEmoji?: string, persist?: boolean): void
    (presence: Partial<PresenceInfo>, persist?: boolean): void
  }
  setCurrentZoneId: (zoneId: string | null) => void
  setCurrentHouseId: (houseId: string | null) => void

  remotePlayers: Record<string, Player>
  setRemotePlayer: (player: Player) => void
  updateRemotePlayerPosition: (id: string, x: number, y: number, direction: 'up' | 'down' | 'left' | 'right', isMoving: boolean) => void
  removeRemotePlayer: (id: string) => void
  clearRemotePlayers: () => void

  callStates: Record<string, 'idle' | 'connecting' | 'connected' | 'reconnecting' | 'failed'>
  setCallState: (peerId: string, state: 'idle' | 'connecting' | 'connected' | 'reconnecting' | 'failed') => void
  clearCallStates: () => void
  proximityPeerIds: string[]
  setProximityState: (peerIds: string[]) => void

  roomId: string | null
  isHost: boolean
  connectionHostId: string | null
  hostTransferAvailable: boolean
  isConnected: boolean
  connectionStatus: ConnectionStatus
  setConnectionStatus: (status: ConnectionStatus) => void
  signalingTier: SignalingTier
  setSignalingTier: (tier: SignalingTier) => void
  isRoomPublic: boolean
  isServerPublished: boolean
  publishedOwnerKeyFp: string | null
  roomName: string
  roomDescription: string
  maxPlayers: number
  roomColor: string
  roomPicture: string | null
  setRoomSession: (roomId: string, isHost: boolean, options?: RoomSessionOptions) => void
  setConnected: (connected: boolean) => void
  setIsRoomPublic: (isPublic: boolean) => void
  setServerPublishedState: (isServerPublished: boolean, ownerKeyFp?: string | null) => void
  toggleRoomPrivacy: () => void
  updatePublicRoomDetails: (details: Partial<RoomSessionOptions>) => void
  setConnectionHostId: (id: string | null) => void

  reactions: ReactionItem[]
  addReaction: (reaction: ReactionItem) => void
  removeReaction: (id: string) => void

  isOnlineUsersOpen: boolean
  setOnlineUsersOpen: (open: boolean) => void
  toggleOnlineUsers: () => void
  friends: string[]
  friendProfiles: Record<string, FriendProfile>
  toggleFriend: (playerId: string, profile?: Partial<FriendProfile>) => void
  addFriend: (profile: FriendProfile) => void
  removeFriend: (playerId: string) => void
  updateFriendProfile: (playerId: string, partial: Partial<FriendProfile>) => void
  updateRemotePlayer: (id: string, partial: Partial<Player>) => void
  updatePlayerPing: (id: string, ping: number) => void
  updatePlayerRole: (id: string, role: UserRole, permissions?: PlayerPermissions) => void
  teleportToPlayer: (targetId: string) => void
  kickPlayer: (targetId: string) => void

  mapViewMode: 'immersive' | 'simplified'
  isManualSimplified: boolean
  setMapViewMode: (mode: 'immersive' | 'simplified', isManual?: boolean) => void

  cameraZoom: number | null
  setCameraZoom: (zoom: number | null) => void

  pendingKnocks: RoomKnockRequest[]
  addKnockRequest: (request: RoomKnockRequest) => void
  removeKnockRequest: (id: string) => void
  myKnockStatus: Record<string, KnockStatus>
  setMyKnockStatus: (zoneId: string, status: KnockStatus) => void
}

const MAP_VIEW_STORAGE_KEY = 'lira_map_view_mode'
const CAMERA_ZOOM_STORAGE_KEY = 'lira_camera_zoom_v2'
const MIN_CAMERA_ZOOM = 0.4
const MAX_CAMERA_ZOOM = 4.0

const loadSavedCameraZoom = (): number | null => {
  try {
    const storage = getStorage()
    if (storage) {
      const raw = storage.getItem(CAMERA_ZOOM_STORAGE_KEY)
      if (raw !== null) {
        const parsed = Number(raw)
        if (Number.isFinite(parsed) && parsed >= MIN_CAMERA_ZOOM && parsed <= MAX_CAMERA_ZOOM) {
          return Math.round(parsed * 100) / 100
        }
      }
    }
  } catch (e) {
    reportStorageFailure('read', CAMERA_ZOOM_STORAGE_KEY, e)
  }
  return null
}

const loadSavedMapViewMode = (): 'immersive' | 'simplified' => {
  try {
    const storage = getStorage()
    if (storage) {
      const raw = storage.getItem(MAP_VIEW_STORAGE_KEY)
      if (raw === 'simplified' || raw === 'immersive') return raw
    }
  } catch (e) {
    reportStorageFailure('read', MAP_VIEW_STORAGE_KEY, e)
  }
  return 'immersive'
}

const loadSavedFriends = () => friendsPreferences.getState()
const loadSavedFriendProfiles = () => friendProfilesPreferences.getState()

export const useGameStore = create<GameStore>((set, get) => ({
  mapViewMode: loadSavedMapViewMode(),
  isManualSimplified: false,
  setMapViewMode: (mapViewMode, isManual = false) => {
    try {
      const storage = getStorage()
      if (storage) storage.setItem(MAP_VIEW_STORAGE_KEY, mapViewMode)
    } catch (e) {
      reportStorageFailure('write', MAP_VIEW_STORAGE_KEY, e)
    }
    set({
      mapViewMode,
      isManualSimplified: mapViewMode === 'simplified' ? (isManual ?? false) : false,
    })
  },
  cameraZoom: loadSavedCameraZoom(),
  setCameraZoom: (cameraZoom) => {
    const normalized =
      cameraZoom === null
        ? null
        : (() => {
            const clamped = Math.max(MIN_CAMERA_ZOOM, Math.min(MAX_CAMERA_ZOOM, cameraZoom))
            return Math.round(clamped * 100) / 100
          })()
    try {
      const storage = getStorage()
      if (storage) {
        if (normalized === null) storage.removeItem(CAMERA_ZOOM_STORAGE_KEY)
        else storage.setItem(CAMERA_ZOOM_STORAGE_KEY, String(normalized))
      }
    } catch (e) {
      reportStorageFailure('write', CAMERA_ZOOM_STORAGE_KEY, e)
    }
    set({ cameraZoom: normalized })
  },
  isOnlineUsersOpen: false,
  setOnlineUsersOpen: (isOnlineUsersOpen) => set({ isOnlineUsersOpen }),
  toggleOnlineUsers: () => set((state) => ({ isOnlineUsersOpen: !state.isOnlineUsersOpen })),
  friends: loadSavedFriends(),
  friendProfiles: loadSavedFriendProfiles(),
  toggleFriend: (playerId, profileData) =>
    set((state) => {
      const exists = state.friends.includes(playerId)
      const nextFriends = exists
        ? state.friends.filter((id) => id !== playerId)
        : [...state.friends, playerId]

      const nextProfiles = { ...state.friendProfiles }
      if (exists) {
        delete nextProfiles[playerId]
      } else {
        const remote = state.remotePlayers[playerId]
        nextProfiles[playerId] = {
          id: playerId,
          name: profileData?.name || remote?.name || 'Amigo',
          profilePicture: profileData?.profilePicture || remote?.profilePicture,
          avatar: profileData?.avatar || remote?.avatar,
          profile: profileData?.profile || remote?.profile,
          gameId: profileData?.gameId || remote?.gameId,
          friendSince: Date.now(),
          lastSeen: Date.now(),
          ...profileData,
        }
      }

      try {
        const storage = getStorage()
        if (storage) {
          friendsPreferences.setState(nextFriends, true)
          friendProfilesPreferences.setState(nextProfiles, true)
        }
      } catch (e) {
        reportStorageFailure('write', FRIENDS_STORAGE_KEY, e)
      }

      return { friends: nextFriends, friendProfiles: nextProfiles }
    }),
  addFriend: (profile) =>
    set((state) => {
      let nextFriends = state.friends.includes(profile.id)
        ? state.friends
        : [...state.friends, profile.id]
      const nextProfiles = {
        ...state.friendProfiles,
        [profile.id]: {
          ...state.friendProfiles[profile.id],
          ...profile,
          friendSince: state.friendProfiles[profile.id]?.friendSince ?? profile.friendSince ?? Date.now(),
          lastSeen: profile.lastSeen || Date.now(),
        },
      }

      const userId = getFriendUserId(profile)
      if (userId) {
        const nameLower = (profile.name || '').trim().toLowerCase()
        const superseded = nextFriends.filter((key) => {
          if (key === profile.id) return false
          const other = state.friendProfiles[key]
          const otherUserId = getFriendUserId(other || { id: key })
          if (otherUserId) return otherUserId === userId
          return !!nameLower && (other?.name || '').trim().toLowerCase() === nameLower
        })
        if (superseded.length > 0) {
          for (const key of superseded) {
            const old = nextProfiles[key]
            if (old) {
              nextProfiles[profile.id] = {
                ...nextProfiles[profile.id],
                profilePicture: nextProfiles[profile.id].profilePicture ?? old.profilePicture,
                avatar: nextProfiles[profile.id].avatar ?? old.avatar,
                profile: nextProfiles[profile.id].profile ?? old.profile,
                friendSince: nextProfiles[profile.id].friendSince ?? old.friendSince,
              }
            }
            delete nextProfiles[key]
          }
          nextFriends = nextFriends.filter((key) => !superseded.includes(key))
        }
      }
      try {
        const storage = getStorage()
        if (storage) {
          friendsPreferences.setState(nextFriends, true)
          friendProfilesPreferences.setState(nextProfiles, true)
        }
      } catch (e) {
        reportStorageFailure('write', FRIENDS_STORAGE_KEY, e)
      }
      return { friends: nextFriends, friendProfiles: nextProfiles }
    }),
  removeFriend: (playerId) =>
    set((state) => {
      const nextFriends = state.friends.filter((id) => id !== playerId)
      const nextProfiles = { ...state.friendProfiles }
      delete nextProfiles[playerId]
      try {
        const storage = getStorage()
        if (storage) {
          friendsPreferences.setState(nextFriends, true)
          friendProfilesPreferences.setState(nextProfiles, true)
        }
      } catch (e) {
        reportStorageFailure('write', FRIENDS_STORAGE_KEY, e)
      }
      return { friends: nextFriends, friendProfiles: nextProfiles }
    }),
  updateFriendProfile: (playerId, partial) =>
    set((state) => {
      const existing = state.friendProfiles[playerId]
      if (!existing) return state
      const nextProfiles = {
        ...state.friendProfiles,
        [playerId]: { ...existing, ...partial },
      }
      try {
        const storage = getStorage()
        if (storage) {
          friendProfilesPreferences.setState(nextProfiles, true)
        }
      } catch (e) {
        reportStorageFailure('write', FRIEND_PROFILES_STORAGE_KEY, e)
      }
      return { friendProfiles: nextProfiles }
    }),
  updateRemotePlayer: (id, partial) =>
    set((state) => {
      const existing = state.remotePlayers[id]
      if (!existing) return state
      return {
        remotePlayers: {
          ...state.remotePlayers,
          [id]: { ...existing, ...partial },
        },
      }
    }),
  updatePlayerPing: (id, ping) =>
    set((state) => {
      if (id === state.localPlayer.id) {
        return { localPlayer: { ...state.localPlayer, ping } }
      }
      const existing = state.remotePlayers[id]
      if (!existing) return state
      return {
        remotePlayers: {
          ...state.remotePlayers,
          [id]: { ...existing, ping },
        },
      }
    }),
  setConnectionHostId: (connectionHostId) =>
    set((state) => ({
      connectionHostId,
      isHost: state.localPlayer.id === connectionHostId,
      localPlayer: {
        ...state.localPlayer,
        isHost: state.localPlayer.id === connectionHostId,
      },
    })),
  updatePlayerRole: (id, role, permissions) => {
    const state = get()
    if (id === state.localPlayer.id) {
      set({
        localPlayer: {
          ...state.localPlayer,
          role,
          permissions: permissions || state.localPlayer.permissions,
        },
      })
    } else {
      const target = state.remotePlayers[id]
      if (target) {
        set({
          remotePlayers: {
            ...state.remotePlayers,
            [id]: {
              ...target,
              role,
              permissions: permissions || target.permissions,
            },
          },
        })
      }
    }
  },
  teleportToPlayer: (targetId) => {
    const state = get()
    const target = state.remotePlayers[targetId]
    if (target) {
      state.setLocalPlayer({
        x: target.x + (target.direction === 'left' ? 1 : target.direction === 'right' ? -1 : 0),
        y: target.y + (target.direction === 'up' ? 1 : target.direction === 'down' ? -1 : 0),
        currentHouseId: target.currentHouseId ?? null,
      })
    }
  },
  kickPlayer: (targetId) => {
    const { removeRemotePlayer } = get()
    removeRemotePlayer(targetId)
  },
  localPlayer: {
    id: savedUserId,
    gameId: savedUserId,
    name: saved.name || 'Player',
    x: 18,
    y: 11,
    direction: 'down',
    isMoving: false,
    role: 'member' as UserRole,
    isHost: false,
    ping: 15,
    permissions: {
      canEditMap: false,
      canManageRoles: false,
      canMuteOthers: false,
      canKick: false,
    },
    avatar: saved.avatar ? { ...DEFAULT_AVATAR, ...saved.avatar } : { ...DEFAULT_AVATAR },
    profilePicture: saved.profilePicture || '',
    profile: initialProfile,
    ...sanitizePresence(saved, { allowManualAway: true }),
    currentZoneId: null,
    currentHouseId: null,
    lastUpdated: Date.now(),
    isMuted: true,
    isCameraOff: true,
    isScreenSharing: false,
    appVersion: CURRENT_LIRA_VERSION,
    minCompatibleVersion: MIN_COMPATIBLE_VERSION,
    isOutdated: false,
  },

  setLocalPlayer: (data) => {
    if (data.avatar) data = { ...data, avatar: avatarWithAssetReferences(data.avatar) }
    const currentProfile = get().localPlayer.profile || DEFAULT_USER_PROFILE
    const nextProfile =
      data.profile !== undefined
        ? {
            ...resolveProfile({
              ...currentProfile,
              ...data.profile,
            }),
            memberSince: data.profile.memberSince ?? currentProfile.memberSince ?? Date.now(),
          }
        : undefined
    const nextData = nextProfile !== undefined ? { ...data, profile: nextProfile } : data
    if (
      nextData.name !== undefined ||
      nextData.avatar !== undefined ||
      nextData.profilePicture !== undefined ||
      nextData.profile !== undefined
    ) {
      saveProfile({
        name: nextData.name,
        avatar: nextData.avatar,
        profilePicture: nextData.profilePicture,
        profile: nextData.profile,
      })
    }
    set((state) => ({
      localPlayer: { ...state.localPlayer, ...nextData, lastUpdated: Date.now() },
    }))
  },

  setLocalPosition: (x, y, direction, isMoving) =>
    set((state) => {
      const p = state.localPlayer
      if (
        p.x === x &&
        p.y === y &&
        p.direction === direction &&
        p.isMoving === isMoving
      ) {
        return state
      }
      return {
        localPlayer: {
          ...state.localPlayer,
          x,
          y,
          direction,
          isMoving,
          ...(isMoving ? { seatedOn: null } : {}),
          lastUpdated: Date.now(),
        },
      }
    }),

  setLocalStatus: (
    statusOrPresence: PresenceStatus | Partial<PresenceInfo>,
    statusTextOrPersist?: string | boolean,
    statusEmoji?: string,
    persist = true
  ) => {
    let finalStatus: PresenceStatus
    let finalStatusText: string | undefined
    let finalStatusEmoji: string | undefined
    let shouldPersist = persist

    if (typeof statusOrPresence === 'object' && statusOrPresence !== null) {
      finalStatus = statusOrPresence.status || 'available'
      finalStatusText = statusOrPresence.statusText
      finalStatusEmoji = statusOrPresence.statusEmoji
      if (typeof statusTextOrPersist === 'boolean') {
        shouldPersist = statusTextOrPersist
      }
    } else {
      finalStatus = statusOrPresence
      finalStatusText = typeof statusTextOrPersist === 'string' ? statusTextOrPersist : undefined
      finalStatusEmoji = statusEmoji
    }

    const currentLocal = get().localPlayer
    const defaultLabel = STATUS_META[finalStatus]?.label || 'Disponível'
    const resolvedStatusText =
      finalStatusText !== undefined
        ? finalStatusText
        : currentLocal.status === finalStatus && currentLocal.statusText !== 'Ausente (AFK)'
          ? currentLocal.statusText
          : defaultLabel
    const resolvedStatusEmoji =
      finalStatusEmoji !== undefined
        ? finalStatusEmoji
        : currentLocal.statusEmoji === '💤'
          ? ''
          : currentLocal.statusEmoji

    if (shouldPersist) {
      saveProfile({
        status: finalStatus,
        statusText: resolvedStatusText,
        statusEmoji: resolvedStatusEmoji,
      })
    }
    set((state) => ({
      localPlayer: {
        ...state.localPlayer,
        status: finalStatus,
        statusText: resolvedStatusText,
        statusEmoji: resolvedStatusEmoji,
        lastUpdated: Date.now(),
      },
    }))
  },

  setCurrentZoneId: (zoneId) =>
    set((state) => {
      const prevZoneId = state.localPlayer.currentZoneId
      if (prevZoneId === zoneId) return state
      if (prevZoneId === null && zoneId !== null) {
        playSoundEffect('user_join')
      } else if (prevZoneId !== null && zoneId === null) {
        playSoundEffect('user_leave')
      }
      const clearProximity = zoneId !== null && state.proximityPeerIds.length > 0
      return {
        localPlayer: {
          ...state.localPlayer,
          currentZoneId: zoneId,
          lastUpdated: Date.now(),
        },
        ...(clearProximity ? { proximityPeerIds: [] } : {}),
      }
    }),

  setCurrentHouseId: (houseId) =>
    set((state) => {
      if ((state.localPlayer.currentHouseId ?? null) === houseId) return state
      return {
        localPlayer: {
          ...state.localPlayer,
          currentHouseId: houseId,
          lastUpdated: Date.now(),
        },
      }
    }),

  remotePlayers: {},

  setRemotePlayer: (player) =>
    set((state) => {
      const nextRemote = { ...state.remotePlayers, [player.id]: player }
      const key = findFriendKey(state.friends, state.friendProfiles, [player.id, player.gameId])
      const existingFp = key ? state.friendProfiles[key] : undefined
      if (key && existingFp) {
        const invisible = player.status === 'invisible'
        const becameVisible = !invisible && state.remotePlayers[player.id]?.status === 'invisible'
        const activity = invisible
          ? { status: player.status, statusText: 'Offline', lastRoomCode: undefined, lastRoomName: undefined }
          : existingFp.status !== 'invisible' || becameVisible ? { lastSeen: Date.now() } : {}
        const nextProfiles = {
          ...state.friendProfiles,
          [key]: {
            ...existingFp,
            name: player.name || existingFp.name,
            profilePicture: player.profilePicture !== undefined ? player.profilePicture : existingFp.profilePicture,
            avatar: player.avatar || existingFp.avatar,
            profile: player.profile !== undefined ? player.profile : existingFp.profile,
            ...activity,
            ...(becameVisible ? {
              status: player.status,
              statusText: player.statusText || STATUS_META[player.status]?.label,
            } : {}),
          },
        }
        try {
          const storage = getStorage()
          if (storage) {
            friendProfilesPreferences.setState(nextProfiles, true)
          }
        } catch (e) {
          reportStorageFailure('write', FRIEND_PROFILES_STORAGE_KEY, e)
        }
        return { remotePlayers: nextRemote, friendProfiles: nextProfiles }
      }
      return { remotePlayers: nextRemote }
    }),

  updateRemotePlayerPosition: (id, x, y, direction, isMoving) =>
    set((state) => {
      const existing = state.remotePlayers[id]
      if (!existing) return state
      if (
        existing.x === x &&
        existing.y === y &&
        existing.direction === direction &&
        existing.isMoving === isMoving
      ) {
        return state
      }
      return {
        remotePlayers: {
          ...state.remotePlayers,
          [id]: {
            ...existing,
            x,
            y,
            direction,
            isMoving,
            ...(isMoving ? { seatedOn: null } : {}),
            lastUpdated: Date.now(),
          },
        },
      }
    }),

  removeRemotePlayer: (id) =>
    set((state) => {
      const next = { ...state.remotePlayers }
      delete next[id]
      if (state.isHost && state.isRoomPublic) {
        PublicRoomsService.getInstance().updateHosting({
          playerCount: Object.keys(next).length + 1,
        })
      }
      const pruneProximity = state.proximityPeerIds.includes(id)
      const proximityPatch = pruneProximity
        ? { proximityPeerIds: state.proximityPeerIds.filter((pid) => pid !== id) }
        : {}
      return { remotePlayers: next, ...proximityPatch }
    }),

  clearRemotePlayers: () => {
    const { isHost, isRoomPublic } = get()
    if (isHost && isRoomPublic) {
      PublicRoomsService.getInstance().updateHosting({
        playerCount: 1,
      })
    }
    set({ remotePlayers: {}, callStates: {}, proximityPeerIds: [] })
  },

  callStates: {},
  setCallState: (peerId, state) =>
    set((store) => {
      const prev = store.callStates[peerId]
      if (state === 'connected' && prev !== 'connected') {
        playSoundEffect('user_join')
      } else if (
        prev === 'connected' &&
        (state === 'idle' || state === 'failed') &&
        store.localPlayer.currentZoneId !== null
      ) {
        playSoundEffect('user_leave')
      }
      if (state === 'idle') {
        if (prev === undefined) return store
        const next = { ...store.callStates }
        delete next[peerId]
        return { callStates: next }
      }
      if (prev === state) return store
      return { callStates: { ...store.callStates, [peerId]: state } }
    }),
  clearCallStates: () => set({ callStates: {} }),

  proximityPeerIds: [],
  setProximityState: (peerIds) =>
    set((state) => {
      const idsChanged =
        peerIds.length !== state.proximityPeerIds.length ||
        peerIds.some((id, idx) => state.proximityPeerIds[idx] !== id)
      if (!idsChanged) return state
      return { proximityPeerIds: peerIds }
    }),

  roomId: null,
  isHost: false,
  connectionHostId: null,
  hostTransferAvailable: false,
  isConnected: false,
  connectionStatus: 'disconnected',
  setConnectionStatus: (status) => set({ connectionStatus: status }),
  signalingTier: 'render',
  setSignalingTier: (signalingTier) => set({ signalingTier }),
  isRoomPublic: false,
  isServerPublished: false,
  publishedOwnerKeyFp: null,
  roomName: 'Espaço Principal',
  roomDescription: 'Sala aberta e compartilhada',
  maxPlayers: 20,
  roomColor: '#3b82f6',
  roomPicture: null,

  setRoomSession: (roomId, isHost, options) => {
    const isPublic = options?.isPublic ?? false
    const isServerPublished = options?.isServerPublished ?? false
    const publishedOwnerKeyFp = options?.publishedOwnerKeyFp ?? null
    const name = options?.roomName || `Espaço de ${get().localPlayer.name}`
    const description = options?.roomDescription ?? 'Espaço virtual Lira'
    const maxPlayers = options?.maxPlayers || 20
    const color = options?.color || '#3b82f6'

    set((state) => ({
      roomId,
      isHost,
      connectionHostId: isHost ? state.localPlayer.id : null,
      hostTransferAvailable: false,
      pendingKnocks: [],
      myKnockStatus: {},
      isRoomPublic: isPublic,
      isServerPublished: roomId ? isServerPublished : false,
      publishedOwnerKeyFp: roomId ? publishedOwnerKeyFp : null,
      roomName: name,
      roomDescription: description,
      maxPlayers,
      roomColor: color,
      roomPicture: options?.picture ?? null,
      localPlayer: {
        ...state.localPlayer,
        isHost,
        role: isHost ? 'host' : 'member',
        permissions: isHost
          ? { canEditMap: true, canManageRoles: true, canMuteOthers: true, canKick: true }
          : { canEditMap: false, canManageRoles: false, canMuteOthers: false, canKick: false },
      },
    }))

    syncPublicRoomRegistration(roomId, isPublic, name)

    if (isHost && isPublic) {
      const local = get().localPlayer
      PublicRoomsService.getInstance().startHosting({
        id: 'room-' + roomId,
        code: roomId,
        name,
        description,
        picture: options?.picture,
        hostId: local.id,
        hostName: local.name,
        hostAvatar: local.avatar,
        hostColor: local.avatar?.shirtColor || '#4c6ef5',
        playerCount: 1,
        maxPlayers,
        color,
      }, local.status === 'invisible')
    } else {
      PublicRoomsService.getInstance().stopHosting()
    }
  },

  setConnected: (isConnected) => {
    set({ isConnected, connectionStatus: isConnected ? 'connected' : 'disconnected' })
    if (!isConnected) {
      PublicRoomsService.getInstance().stopHosting()
    }
  },

  setIsRoomPublic: (isRoomPublic) => {
    const state = get()
    if (!state.roomId || !state.isHost) return

    set({ isRoomPublic })
    syncPublicRoomRegistration(state.roomId, isRoomPublic, state.roomName)

    if (isRoomPublic) {
      PublicRoomsService.getInstance().startHosting({
        id: 'room-' + state.roomId,
        code: state.roomId,
        name: state.roomName,
        description: state.roomDescription,
        picture: state.roomPicture,
        hostId: state.localPlayer.id,
        hostName: state.localPlayer.name,
        hostAvatar: state.localPlayer.avatar,
        hostColor: state.localPlayer.avatar?.shirtColor || '#4c6ef5',
        playerCount: Object.keys(state.remotePlayers).length + 1,
        maxPlayers: state.maxPlayers,
        color: state.roomColor,
      }, state.localPlayer.status === 'invisible')
    } else {
      PublicRoomsService.getInstance().stopHosting()
    }
  },

  setServerPublishedState: (isServerPublished, ownerKeyFp) =>
    set((state) => ({
      isServerPublished,
      publishedOwnerKeyFp: ownerKeyFp !== undefined ? ownerKeyFp : (isServerPublished ? state.publishedOwnerKeyFp : null),
    })),

  toggleRoomPrivacy: () => {
    const { isRoomPublic, setIsRoomPublic } = get()
    setIsRoomPublic(!isRoomPublic)
  },

  updatePublicRoomDetails: (details) => {
    set((state) => ({
      roomName: details.roomName ?? state.roomName,
      roomDescription: details.roomDescription ?? state.roomDescription,
      maxPlayers: details.maxPlayers ?? state.maxPlayers,
      roomColor: details.color ?? state.roomColor,
      roomPicture: details.picture !== undefined ? details.picture : state.roomPicture,
    }))

    const state = get()
    if (state.isHost && state.isRoomPublic) {
      PublicRoomsService.getInstance().updateHosting({
        name: state.roomName,
        description: state.roomDescription,
        picture: state.roomPicture,
        maxPlayers: state.maxPlayers,
        color: state.roomColor,
      })
    }
  },

  reactions: [],

  addReaction: (reaction) =>
    set((state) => ({
      reactions: [...state.reactions.filter((r) => Date.now() - r.createdAt < 3000), reaction],
    })),

  removeReaction: (id) =>
    set((state) => ({
      reactions: state.reactions.filter((r) => r.id !== id),
    })),

  pendingKnocks: [],
  addKnockRequest: (request) =>
    set((state) => ({
      pendingKnocks: [
        ...state.pendingKnocks.filter((k) => k.id !== request.id && (k.requesterId !== request.requesterId || k.zoneId !== request.zoneId)),
        request,
      ],
    })),
  removeKnockRequest: (id) =>
    set((state) => ({
      pendingKnocks: state.pendingKnocks.filter((k) => k.id !== id),
    })),
  myKnockStatus: {},
  setMyKnockStatus: (zoneId, status) =>
    set((state) => ({
      myKnockStatus: {
        ...state.myKnockStatus,
        [zoneId]: status,
      },
    })),
}))

export const getLocalUserId = (): string => getPlayerUserId(useGameStore.getState().localPlayer)

export function readAccountProfile(): SavedProfile {
  const { id, name, profilePicture, profile, avatar, status, statusText, statusEmoji } = loadSavedProfile()
  return { id, name, profilePicture, profile, avatar, status, statusText, statusEmoji }
}

export function restoreAccountProfile(value: unknown): boolean {
  const { id, name, profilePicture, profile, avatar, status, statusText, statusEmoji } = playerSchema.parse(value)
  if (!isUserId(id)) throw new Error('Identificador do perfil inválido.')
  const state = useGameStore.getState()
  if (state.roomId && id !== getLocalUserId()) return false
  const saved = { id, name, profilePicture, profile, avatar, status, statusText, statusEmoji }
  profilePreferences.setState(saved, true)
  useGameStore.setState({ localPlayer: {
    ...state.localPlayer,
    ...(state.roomId ? {} : { id }),
    gameId: id,
    name: name || 'Player',
    profilePicture: profilePicture || '',
    profile: resolveProfile(profile),
    avatar: { ...DEFAULT_AVATAR, ...avatar },
    ...sanitizePresence(saved, { allowManualAway: true }),
  } })
  return true
}

export function restoreAccountFriend(id: string, value: unknown): void {
  const { friends, friendProfiles } = useGameStore.getState()
  const nextProfiles = { ...friendProfiles }
  const nextFriends = value === null ? friends.filter(friend => friend !== id) : [...new Set([...friends, id])]
  if (value === null) delete nextProfiles[id]
  else {
    const profile = friendProfileSchema.parse(value)
    if (profile.id !== id) throw new Error('Identificador do contato inválido.')
    const local = Object.prototype.hasOwnProperty.call(friendProfiles, id) ? friendProfiles[id] : undefined
    const { identityKey, identityKeyFingerprint, identityKeyVerified, lastSeen } = local ?? {}
    Object.defineProperty(nextProfiles, id, {
      value: { ...profile, identityKey, identityKeyFingerprint, identityKeyVerified, lastSeen: lastSeen ?? 0 },
      enumerable: true, configurable: true, writable: true,
    })
  }
  friendsPreferences.setState(nextFriends, true)
  friendProfilesPreferences.setState(nextProfiles, true)
  useGameStore.setState({ friends: nextFriends, friendProfiles: nextProfiles })
}

registerReportContext('room', () => {
  const state = useGameStore.getState()
  const calls: Record<string, number> = {}
  for (const callState of Object.values(state.callStates)) calls[callState] = (calls[callState] ?? 0) + 1
  return {
    inRoom: !!state.roomId,
    roomId: state.roomId,
    role: state.roomId ? (state.isHost ? 'host' : 'guest') : undefined,
    connected: state.isConnected,
    status: state.connectionStatus,
    hostId: state.connectionHostId,
    public: state.isRoomPublic,
    players: Object.keys(state.remotePlayers).length,
    calls,
    zone: state.localPlayer.currentZoneId ?? null,
    me: state.localPlayer.id,
    mapView: state.mapViewMode,
  }
})

useGameStore.subscribe((state, previous) => {
  const invisible = state.localPlayer.status === 'invisible'
  if (state.isHost && state.isRoomPublic && invisible !== (previous.localPlayer.status === 'invisible')) {
    PublicRoomsService.getInstance().setHostingHidden(invisible)
  }
  if (state.roomId !== previous.roomId) {
    if (state.roomId) diagLog('room', 'entered', { roomId: state.roomId, host: state.isHost }, state.roomId)
    else diagLog('room', 'left', { roomId: previous.roomId })
  } else if (state.roomId && state.isHost !== previous.isHost) {
    diagLog('room', 'role', { host: state.isHost }, String(state.isHost))
  }
  if (state.connectionStatus !== previous.connectionStatus) {
    diagLog('room', 'connection', { status: state.connectionStatus }, state.connectionStatus)
  }
  if (state.remotePlayers !== previous.remotePlayers) {
    const count = Object.keys(state.remotePlayers).length
    const before = Object.keys(previous.remotePlayers).length
    if (count !== before) diagLog('room', 'players', { count, change: count - before })
  }
})
