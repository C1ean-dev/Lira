import { z } from 'zod'
import { getLocalUserId, readAccountProfile, restoreAccountFriend, restoreAccountProfile, useGameStore } from '../../store/useGameStore'
import { readAccountGraphics, restoreAccountGraphics, useSettingsStore } from '../../store/useSettingsStore'
import { readAccountAudioSettings, restoreAccountAudioSettings, subscribeAccountAudioSettings } from '../../store/useMediaStore'
import { readAccountSpace, restoreAccountSpace, useSavedSpacesStore } from '../../store/useSavedSpacesStore'
import { readAccountNotes, restoreAccountNotes, useProfileModalStore } from '../../store/useProfileModalStore'
import { readAccountDigimon, restoreAccountDigimon, subscribeDigibotState } from '../bots/digimonStore'
import { readAccountPokemon, restoreAccountPokemon, subscribePokemonCollection } from '../pokemon/pokemonCollection'
import { getLocalStorage } from '../../store/persistedState'
import { useThemeStore } from '../../store/useThemeStore'
import { FriendsPresenceService } from '../friendsPresenceService'
import { generateRoomCode } from '../../utils/roomCode'
import type { FriendProfile } from '../../types/game'
import type { AccountData } from './reconcile'
import {
  deviceMetaKey,
  devicePreferencesKey,
  deviceSaveMetaSchema,
  type DeviceSaveMeta,
} from './deviceSaves'

const preferenceSchema = z.object({
  theme: z.enum(['night', 'day', 'nature']).optional(),
  mapViewMode: z.enum(['immersive', 'simplified']).optional(),
  cameraZoom: z.number().min(0.4).max(4).nullable().optional(),
  graphics: z.unknown().optional(),
  audio: z.unknown().optional(),
})

export interface DeviceSaveBinding {
  readMeta(): DeviceSaveMeta | null
  restoreMeta(meta: DeviceSaveMeta | null): boolean
}

export interface LocalAccountDataHooks {
  onBeforeRestorePreferences?: () => void
  onAfterRestorePreferences?: () => void
}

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

export function readLocalPreferences() {
  const storage = getLocalStorage()
  const { mapViewMode, cameraZoom } = useGameStore.getState()
  const audio = readAccountAudioSettings()
  return {
    graphics: readAccountGraphics(),
    ...(Object.keys(audio).length > 0 ? { audio } : {}),
    theme: storage?.getItem('lira-theme') ? useThemeStore.getState().theme : undefined,
    mapViewMode: storage?.getItem('lira_map_view_mode') ? mapViewMode : undefined,
    cameraZoom,
  }
}

export function restoreLocalPreferences(payload: unknown): void {
  const preferences = preferenceSchema.parse(payload ?? {})
  const game = useGameStore.getState()
  restoreAccountGraphics(preferences.graphics ?? {})
  restoreAccountAudioSettings(preferences.audio ?? {})
  useThemeStore.getState().setTheme(preferences.theme ?? 'night')
  game.setMapViewMode(preferences.mapViewMode ?? 'immersive', true)
  game.setCameraZoom(preferences.cameraZoom ?? null)
}

export function createLocalAccountData(
  deviceSave: DeviceSaveBinding | null,
  hooks?: LocalAccountDataHooks,
): AccountData {
  const activeSaveId = () => deviceSave?.readMeta()?.id ?? null

  return {
    supports: key => {
      if (
        key === 'profile' ||
        key === 'digimon' ||
        key === 'pokemon' ||
        key === 'notes' ||
        /^(space|friend):.{1,512}$/s.test(key)
      ) {
        return true
      }
      const saveId = activeSaveId()
      if (!saveId) return false
      return key === deviceMetaKey(saveId) || key === devicePreferencesKey(saveId)
    },
    keys: () => {
      const saveId = activeSaveId()
      return [
        'profile',
        'digimon',
        'pokemon',
        'notes',
        ...(saveId ? [deviceMetaKey(saveId), devicePreferencesKey(saveId)] : []),
        ...useGameStore.getState().friends.map(id => `friend:${id}`),
        ...useSavedSpacesStore.getState().savedSpaces.map(space => `space:${space.id}`),
      ]
    },
    async read(key) {
      if (key === 'profile') return { ...readAccountProfile() }
      if (key === 'digimon') return readAccountDigimon(getLocalUserId())
      if (key === 'pokemon') return readAccountPokemon(getLocalUserId())
      if (key === 'notes') return readAccountNotes()

      const saveId = activeSaveId()
      if (saveId && key === deviceMetaKey(saveId)) {
        const meta = deviceSave?.readMeta()
        return meta ? { ...meta } : null
      }
      if (saveId && key === devicePreferencesKey(saveId)) {
        return readLocalPreferences()
      }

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
      const saveId = activeSaveId()

      if (saveId && key === deviceMetaKey(saveId)) {
        if (payload === null) return deviceSave!.restoreMeta(null)
        const parsed = deviceSaveMetaSchema.parse(payload)
        if (parsed.id !== saveId) return false
        return deviceSave!.restoreMeta(parsed)
      }
      if (saveId && key === devicePreferencesKey(saveId)) {
        if (payload === null) return false
        hooks?.onBeforeRestorePreferences?.()
        try {
          restoreLocalPreferences(payload)
        } finally {
          hooks?.onAfterRestorePreferences?.()
        }
        return true
      }

      if (key === 'profile') {
        const previousId = useGameStore.getState().localPlayer.gameId
        if (!restoreAccountProfile(payload)) return false
        if (previousId !== useGameStore.getState().localPlayer.gameId) FriendsPresenceService.getInstance().connectFriendsNetwork()
      } else if (key === 'digimon') {
        const tamerId =
          payload && typeof payload === 'object' && 'tamer' in payload
            ? (payload as { tamer?: { id?: unknown } | null }).tamer?.id
            : undefined
        if (useGameStore.getState().roomId && typeof tamerId === 'string' && tamerId && tamerId !== getLocalUserId()) {
          return false
        }
        return restoreAccountDigimon(payload, getLocalUserId())
      } else if (key === 'pokemon') {
        return restoreAccountPokemon(payload, getLocalUserId())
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
}

export const localAccountData: AccountData = createLocalAccountData(null)

export type AccountDataChangeScope = 'account' | 'preferences'

export function watchAccountData(onChange: (scope: AccountDataChangeScope) => void): () => void {
  const unsubscribers = [
    useGameStore.subscribe((state, previous) => {
      const player = state.localPlayer
      const before = previous.localPlayer
      const preferencesChanged =
        state.mapViewMode !== previous.mapViewMode ||
        state.cameraZoom !== previous.cameraZoom
      const accountChanged =
        state.friends !== previous.friends ||
        (state.friendProfiles !== previous.friendProfiles &&
          hasSyncedFriendProfileChange(state.friends, state.friendProfiles, previous.friendProfiles)) ||
        state.roomId !== previous.roomId ||
        player.profile !== before.profile ||
        player.avatar !== before.avatar ||
        player.name !== before.name ||
        player.profilePicture !== before.profilePicture ||
        player.status !== before.status ||
        player.statusText !== before.statusText ||
        player.statusEmoji !== before.statusEmoji

      if (preferencesChanged) onChange('preferences')
      if (accountChanged) onChange('account')
    }),
    useSavedSpacesStore.subscribe((state, previous) => {
      if (state.savedSpaces !== previous.savedSpaces) onChange('account')
    }),
    useSettingsStore.subscribe((state, previous) => {
      if (state.currentFps === previous.currentFps) onChange('preferences')
    }),
    useThemeStore.subscribe(() => onChange('preferences')),
    subscribeAccountAudioSettings(() => onChange('preferences')),
    subscribeDigibotState(() => onChange('account')),
    subscribePokemonCollection(() => onChange('account')),
    subscribePokemonCollection(() => onChange('account')),
    useProfileModalStore.subscribe((state, previous) => {
      if (state.notes !== previous.notes) onChange('account')
    }),
  ]
  return () => {
    for (const unsubscribe of unsubscribers) unsubscribe()
  }
}
