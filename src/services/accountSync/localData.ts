import { z } from 'zod'
import { getLocalUserId, readAccountProfile, restoreAccountFriend, restoreAccountProfile, useGameStore } from '../../store/useGameStore'
import { readAccountGraphics, restoreAccountGraphics, useSettingsStore } from '../../store/useSettingsStore'
import { readAccountSpace, restoreAccountSpace, useSavedSpacesStore } from '../../store/useSavedSpacesStore'
import { readAccountNotes, restoreAccountNotes, useProfileModalStore } from '../../store/useProfileModalStore'
import { readAccountDigimon, restoreAccountDigimon, subscribeDigibotState } from '../bots/digimonStore'
import { getLocalStorage } from '../../store/persistedState'
import { useThemeStore } from '../../store/useThemeStore'
import { FriendsPresenceService } from '../friendsPresenceService'
import { generateRoomCode } from '../../utils/roomCode'
import type { FriendProfile } from '../../types/game'
import type { AccountData } from './reconcile'

const preferenceSchema = z.object({
  theme: z.enum(['night', 'day', 'nature']).optional(),
  mapViewMode: z.enum(['immersive', 'simplified']).optional(),
  cameraZoom: z.number().min(0.4).max(4).nullable().optional(),
  graphics: z.unknown().optional(),
})

function spaceIsOpen(id: string): boolean {
  const { roomId } = useGameStore.getState()
  if (!roomId) return false
  const { activeSpaceId, getSpaceById } = useSavedSpacesStore.getState()
  return activeSpaceId === id || getSpaceById(id)?.roomCode.toUpperCase() === roomId.toUpperCase()
}

function hasSyncedFriendProfileChange(
  friends: string[],
  nextProfiles: Record<string, FriendProfile>,
  prevProfiles: Record<string, FriendProfile>,
): boolean {
  for (const id of friends) {
    const next = Object.prototype.hasOwnProperty.call(nextProfiles, id) ? nextProfiles[id] : undefined
    const prev = Object.prototype.hasOwnProperty.call(prevProfiles, id) ? prevProfiles[id] : undefined
    if (next === prev) continue
    if (!next || !prev) return true
    if (
      next.name !== prev.name ||
      next.profilePicture !== prev.profilePicture ||
      next.avatar !== prev.avatar ||
      next.profile !== prev.profile ||
      next.gameId !== prev.gameId ||
      next.actualUserId !== prev.actualUserId ||
      next.friendSince !== prev.friendSince
    ) {
      return true
    }
  }
  return false
}

export const localAccountData: AccountData = {
  supports: key =>
    key === 'profile' ||
    key === 'preferences' ||
    key === 'digimon' ||
    key === 'notes' ||
    /^(space|friend):.{1,512}$/s.test(key),
  keys: () => [
    'profile',
    'preferences',
    'digimon',
    'notes',
    ...useGameStore.getState().friends.map(id => `friend:${id}`),
    ...useSavedSpacesStore.getState().savedSpaces.map(space => `space:${space.id}`),
  ],
  async read(key) {
    if (key === 'profile') return { ...readAccountProfile() }
    if (key === 'preferences') {
      const storage = getLocalStorage()
      const { mapViewMode, cameraZoom } = useGameStore.getState()
      return {
        graphics: readAccountGraphics(),
        theme: storage?.getItem('lira-theme') ? useThemeStore.getState().theme : undefined,
        mapViewMode: storage?.getItem('lira_map_view_mode') ? mapViewMode : undefined,
        cameraZoom,
      }
    }
    if (key === 'digimon') return readAccountDigimon(getLocalUserId())
    if (key === 'notes') return readAccountNotes()

    const id = key.slice(key.indexOf(':') + 1)
    if (key.startsWith('space:')) return readAccountSpace(id)

    const { friends, friendProfiles } = useGameStore.getState()
    if (!friends.includes(id)) return null
    const profile = Object.prototype.hasOwnProperty.call(friendProfiles, id) ? friendProfiles[id] : undefined
    return {
      id, name: profile?.name ?? 'Amigo', profilePicture: profile?.profilePicture,
      avatar: profile?.avatar, profile: profile?.profile, gameId: profile?.gameId,
      actualUserId: profile?.actualUserId, friendSince: profile?.friendSince,
    }
  },
  async restore(key, payload, isCurrent) {
    if (!isCurrent()) return false
    if (key === 'profile') {
      const previousId = useGameStore.getState().localPlayer.gameId
      if (!restoreAccountProfile(payload)) return false
      if (previousId !== useGameStore.getState().localPlayer.gameId) FriendsPresenceService.getInstance().connectFriendsNetwork()
    } else if (key === 'preferences') {
      const preferences = preferenceSchema.parse(payload)
      const game = useGameStore.getState()
      restoreAccountGraphics(preferences.graphics ?? {})
      useThemeStore.getState().setTheme(preferences.theme ?? 'night')
      game.setMapViewMode(preferences.mapViewMode ?? 'immersive', true)
      game.setCameraZoom(preferences.cameraZoom ?? null)
    } else if (key === 'digimon') {
      const tamerId =
        payload && typeof payload === 'object' && 'tamer' in payload
          ? (payload as { tamer?: { id?: unknown } | null }).tamer?.id
          : undefined
      if (useGameStore.getState().roomId && typeof tamerId === 'string' && tamerId && tamerId !== getLocalUserId()) {
        return false
      }
      return restoreAccountDigimon(payload, getLocalUserId())
    } else if (key === 'notes') {
      restoreAccountNotes(payload)
    } else if (key.startsWith('space:')) {
      const id = key.slice('space:'.length)
      return restoreAccountSpace(id, payload, () => isCurrent() && !spaceIsOpen(id))
    } else {
      restoreAccountFriend(key.slice('friend:'.length), payload)
    }
    return true
  },
  async preserveConflict(key, value, digest, isCurrent) {
    const original = useSavedSpacesStore.getState().getSpaceById(key.slice('space:'.length))
    if (!original || spaceIsOpen(original.id)) return false
    const id = `space-sync-${digest}`
    if (useSavedSpacesStore.getState().getSpaceById(id)) return true
    return restoreAccountSpace(id, {
      ...value, id, name: `${original.name} (cópia local)`, roomCode: generateRoomCode(),
    }, isCurrent)
  },
}

export function watchAccountData(onChange: () => void): () => void {
  const unsubscribers = [
    useGameStore.subscribe((state, previous) => {
      const player = state.localPlayer
      const before = previous.localPlayer
      if (
        state.friends !== previous.friends ||
        (state.friendProfiles !== previous.friendProfiles &&
          hasSyncedFriendProfileChange(state.friends, state.friendProfiles, previous.friendProfiles)) ||
        state.roomId !== previous.roomId ||
        state.mapViewMode !== previous.mapViewMode ||
        state.cameraZoom !== previous.cameraZoom ||
        player.profile !== before.profile ||
        player.avatar !== before.avatar ||
        player.name !== before.name ||
        player.profilePicture !== before.profilePicture ||
        player.status !== before.status ||
        player.statusText !== before.statusText ||
        player.statusEmoji !== before.statusEmoji
      ) {
        onChange()
      }
    }),
    useSavedSpacesStore.subscribe((state, previous) => {
      if (state.savedSpaces !== previous.savedSpaces) onChange()
    }),
    useSettingsStore.subscribe((state, previous) => {
      if (state.currentFps === previous.currentFps) onChange()
    }),
    useThemeStore.subscribe(onChange),
    subscribeDigibotState(onChange),
    useProfileModalStore.subscribe((state, previous) => {
      if (state.notes !== previous.notes) onChange()
    }),
  ]
  return () => {
    for (const unsubscribe of unsubscribers) unsubscribe()
  }
}
