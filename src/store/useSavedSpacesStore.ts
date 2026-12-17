import { z } from 'zod'
import { savedSpaceSchema } from '../validation/schemas'
import { createStoredState } from './persistedState'
import { create } from 'zustand'
import { MapData, StoredMapData } from '../types/map'
import { RoomChannel } from '../types/chat'
import type { SpaceSummary } from '../types/spaces'
import { createEmptyWorkspace } from '../editor/templates'
import nativeSpacesData from '../data/nativeSpaces.json'
import vilaFriendsSpace from '../data/vilaFriendsSpace.json'
import { generateUUID } from '../utils/uuid'
import { generateRoomCode, isGeneratedRoomCode } from '../utils/roomCode'
import { hydrateMapData, compressMapDataForStorage } from '../utils/mapSerialization'
import { reportStorageFailure } from '../utils/storageReport'
import {
  getSpacesStorageAdapter,
  parseImportedSpacesPayload,
  serializeSpaceForExport,
  type SpacesStorageAdapter,
} from '../services/spacesStorage'

export interface SavedSpace {
  id: string
  roomCode: string
  name: string
  description?: string
  createdAt: number
  updatedAt: number
  mapData: MapData
  color?: string
  picture?: string | null
  channels?: RoomChannel[]
  zonesCount?: number
  furnitureCount?: number
  mapLoaded?: boolean
  isPublished?: boolean
  publishedOwnerKeyFp?: string
  publishedAt?: number
  publishedRevision?: number
}

const STORAGE_KEY = 'lira_saved_spaces'
const ACTIVE_SPACE_ID_KEY = 'lira_active_space_id'
const NATIVE_SYNC_SIGNATURE_KEY = 'lira_native_spaces_sig'
const MAP_SAVE_DEBOUNCE_MS = 350
const savedSpaceStorage = createStoredState<unknown[] | null>(STORAGE_KEY, z.array(z.unknown()), null)
const vilaFriendsPreference = createStoredState<{ removed: boolean; roomCode?: string }>(
  'lira_vila_friends',
  z.object({ removed: z.boolean(), roomCode: z.string().optional() }),
  { removed: false },
)

let activeAdapter: SpacesStorageAdapter | null = null
const pendingMapSaves = new Map<string, { timer: ReturnType<typeof setTimeout>; summary: SpaceSummary; mapData: StoredMapData }>()

const computeSpacesSignature = (records: unknown[]): string => {
  const serialized = JSON.stringify(records)
  let hash = 0x811c9dc5
  for (let i = 0; i < serialized.length; i += 1) {
    hash ^= serialized.charCodeAt(i)
    hash = Math.imul(hash, 0x01000193)
  }
  return `${serialized.length}:${(hash >>> 0).toString(16)}`
}

const readNativeSyncSignature = (): string | null => {
  try {
    return typeof window === 'undefined' ? null : window.localStorage?.getItem(NATIVE_SYNC_SIGNATURE_KEY) ?? null
  } catch {
    return null
  }
}

const writeNativeSyncSignature = (signature: string): void => {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(NATIVE_SYNC_SIGNATURE_KEY, signature)
    }
  } catch {}
}

const toSpaceSummary = (space: SavedSpace): SpaceSummary => ({
  id: space.id,
  roomCode: space.roomCode,
  name: space.name || 'Meu Espaço',
  description: space.description || '',
  color: space.color || '#4c6ef5',
  picture: space.picture ?? null,
  createdAt: space.createdAt || Date.now(),
  updatedAt: space.updatedAt || Date.now(),
  zonesCount: space.mapLoaded !== false
    ? space.mapData?.zones?.length ?? space.zonesCount ?? 0
    : space.zonesCount ?? space.mapData?.zones?.length ?? 0,
  furnitureCount: space.mapLoaded !== false
    ? space.mapData?.furniture?.length ?? space.furnitureCount ?? 0
    : space.furnitureCount ?? space.mapData?.furniture?.length ?? 0,
  ...(Array.isArray(space.channels) ? { channels: space.channels } : {}),
  ...(space.isPublished !== undefined ? { isPublished: space.isPublished } : {}),
  ...(space.publishedOwnerKeyFp ? { publishedOwnerKeyFp: space.publishedOwnerKeyFp } : {}),
  ...(space.publishedAt !== undefined ? { publishedAt: space.publishedAt } : {}),
  ...(space.publishedRevision !== undefined ? { publishedRevision: space.publishedRevision } : {}),
})

const summaryToLazySpace = (summary: SpaceSummary): SavedSpace => ({
  id: summary.id,
  roomCode: summary.roomCode || '',
  name: summary.name || 'Meu Espaço',
  description: summary.description || '',
  createdAt: summary.createdAt || Date.now(),
  updatedAt: summary.updatedAt || Date.now(),
  color: summary.color || '#4c6ef5',
  picture: summary.picture ?? null,
  channels: summary.channels,
  zonesCount: summary.zonesCount,
  furnitureCount: summary.furnitureCount,
  isPublished: summary.isPublished,
  publishedOwnerKeyFp: summary.publishedOwnerKeyFp,
  publishedAt: summary.publishedAt,
  publishedRevision: summary.publishedRevision,
  mapData: createEmptyWorkspace(),
  mapLoaded: false,
})

const serializeSpacesForStorage = (spaces: SavedSpace[]) => {
  return spaces.map((s) => ({
    ...s,
    mapData: compressMapDataForStorage(s.mapData),
  }))
}

const syncSpacesToNativeFile = async (serialized: unknown[]): Promise<boolean> => {
  try {
    if (typeof window === 'undefined') return false
    let saved = false
    if ((window as any).electronAPI?.saveNativeSpaces) {
      try {
        saved = await (window as any).electronAPI.saveNativeSpaces(serialized)
      } catch (err) {
        console.warn('[useSavedSpacesStore] Electron save error:', err)
      }
    }
    if (typeof fetch !== 'undefined') {
      try {
        const res = await fetch('/api/save-native-spaces', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(serialized, null, 2),
        })
        if (res.ok) {
          saved = true
        }
      } catch {}
    }
    if (saved) {
      writeNativeSyncSignature(computeSpacesSignature(serialized))
    }
    return saved
  } catch (err) {
    console.error('Failed to sync native spaces to file:', err)
    return false
  }
}

const isMinimalDefaultSpace = (space: SavedSpace): boolean => {
  const furnitureCount = space.furnitureCount ?? space.mapData?.furniture?.length ?? 0
  const zoneCount = space.zonesCount ?? space.mapData?.zones?.length ?? 0
  return space.name === 'Espaço #1' && furnitureCount <= 2 && zoneCount <= 1
}

const parseSpaceRecords = (records: unknown[], reportErrors: boolean, useStoredRoomCode = false) => {
  const spaces: SavedSpace[] = []
  const unreadableSpaces: unknown[] = []

  for (const [index, entry] of records.entries()) {
    try {
      const space = savedSpaceSchema.parse(entry)
      if (space.id === 'space-default' || space.name === 'Meu Espaço Principal') continue

      const hydrated = hydrateMapData(space.mapData)
      spaces.push({
        id: space.id || 'space-' + Math.random().toString(36).substring(2, 9),
        roomCode: useStoredRoomCode ? space.roomCode || '' : '',
        name: space.name || 'Meu Espaço',
        description: space.description || '',
        createdAt: space.createdAt || Date.now(),
        updatedAt: space.updatedAt || Date.now(),
        mapData: hydrated,
        color: space.color || '#4c6ef5',
        picture: space.picture ?? null,
        channels: space.channels,
        zonesCount: hydrated.zones?.length ?? 0,
        furnitureCount: hydrated.furniture?.length ?? 0,
        isPublished: useStoredRoomCode ? Boolean(space.isPublished) : false,
        publishedOwnerKeyFp: useStoredRoomCode ? space.publishedOwnerKeyFp : undefined,
        publishedAt: useStoredRoomCode ? space.publishedAt : undefined,
        publishedRevision: useStoredRoomCode ? space.publishedRevision : undefined,
        mapLoaded: true,
      })
    } catch (error) {
      if (reportErrors && unreadableSpaces.length === 0) {
        reportStorageFailure('read', STORAGE_KEY, error, { roomIndex: index })
      }
      unreadableSpaces.push(entry)
    }
  }

  return { spaces, unreadableSpaces }
}

const loadSavedSpaces = (storedSpaces: unknown[], useStoredRoomCode = true) => {
  const nativeParsed = parseSpaceRecords(Array.isArray(nativeSpacesData) ? nativeSpacesData : [], false)
  const storedParsed = parseSpaceRecords(storedSpaces, true, useStoredRoomCode)

  const map = new Map<string, SavedSpace>()
  nativeParsed.spaces.forEach((s) => map.set(s.id, s))
  storedParsed.spaces.forEach((localSpace) => {
    const bundled = map.get(localSpace.id)
    // If a project nativeSpaces.json replaces the minimal default starter space under the same ID,
    // prefer the populated native space instead of overwriting it with the empty placeholder.
    if (bundled && isMinimalDefaultSpace(localSpace) && !isMinimalDefaultSpace(bundled)) {
      map.set(localSpace.id, { ...bundled, roomCode: localSpace.roomCode })
      return
    }
    map.set(localSpace.id, localSpace)
  })
  return { spaces: Array.from(map.values()), unreadableSpaces: storedParsed.unreadableSpaces }
}

function resolveActiveSpaceId(spaces: SavedSpace[]): string | null {
  let savedActiveId: string | null = null
  try {
    savedActiveId = typeof window === 'undefined' ? null : window.localStorage?.getItem(ACTIVE_SPACE_ID_KEY) ?? null
  } catch (error) {
    reportStorageFailure('read', ACTIVE_SPACE_ID_KEY, error)
  }
  return spaces.some(space => space.id === savedActiveId) ? savedActiveId : spaces[0]?.id ?? null
}

const accountMapCache = new WeakMap<SavedSpace, Promise<SpaceSummary & { mapData: StoredMapData }>>()

export function readAccountSpace(spaceId: string) {
  const space = useSavedSpacesStore.getState().getSpaceById(spaceId)
  if (!space) return Promise.resolve(null)
  const cached = accountMapCache.get(space)
  if (cached) return cached
  const pending = (async () => {
    const mapData = space.mapLoaded === false
      ? await activeAdapter?.loadMap(spaceId)
      : compressMapDataForStorage(space.mapData)
    if (!mapData) throw new Error('Não foi possível ler o mapa salvo.')
    return { ...toSpaceSummary(space), mapData }
  })()
  accountMapCache.set(space, pending)
  void pending.catch(() => accountMapCache.delete(space))
  return pending
}

export async function restoreAccountSpace(id: string, value: unknown, canRestore: () => boolean): Promise<boolean> {
  const state = useSavedSpacesStore.getState()
  const original = state.getSpaceById(id)
  if (value === null && !original) return true
  const replacement = value === null ? undefined : parseSpaceRecords([value], false, true).spaces[0]
  if (value !== null && (!replacement || replacement.id !== id || !savedSpaceSchema.parse(value).mapData)) {
    throw new Error('Mapa da conta inválido.')
  }

  const adapter = activeAdapter
  if (adapter) {
    await flushPendingSpaceSaves()
    if (!canRestore() || useSavedSpacesStore.getState().getSpaceById(id) !== original) return false
    const saved = replacement
      ? await adapter.saveSpace(toSpaceSummary(replacement), compressMapDataForStorage(replacement.mapData))
      : await adapter.deleteSpace(id)
    if (!saved) throw new Error('Não foi possível restaurar o mapa neste dispositivo.')

    const latest = useSavedSpacesStore.getState().getSpaceById(id)
    if (!canRestore() || latest !== original) {
      // Local edits may have happened while the native write was in progress.
      const previous = await readAccountSpace(id)
      if (previous) await adapter.saveSpace(previous, previous.mapData)
      else await adapter.deleteSpace(id)
      return false
    }
  } else {
    if (!canRestore()) return false
    const remaining = state.savedSpaces.filter(space => space.id !== id)
    if (replacement) remaining.push(replacement)
    savedSpaceStorage.setState([...unreadableSpaces, ...serializeSpacesForStorage(remaining)], true)
  }

  if (!replacement && id === vilaFriendsSpace.id) vilaFriendsPreference.setState({ removed: true })
  if (replacement && id === vilaFriendsSpace.id) vilaFriendsPreference.setState({ removed: false, roomCode: replacement.roomCode })
  const current = useSavedSpacesStore.getState()
  const spaces = current.savedSpaces.filter(space => space.id !== id)
  if (replacement) {
    const position = current.savedSpaces.findIndex(space => space.id === id)
    spaces.splice(position < 0 ? spaces.length : position, 0, replacement)
  }
  useSavedSpacesStore.setState({ savedSpaces: spaces })
  if (!spaces.some(space => space.id === current.activeSpaceId)) current.setActiveSpaceId(spaces[0]?.id ?? null)
  return true
}

const initial = loadSavedSpaces(typeof window === 'undefined' ? [] : savedSpaceStorage.getState() ?? [])
let unreadableSpaces = initial.unreadableSpaces

export function flushPendingSpaceSaves(): Promise<void> {
  const adapter = activeAdapter
  const jobs: Promise<unknown>[] = []
  for (const [spaceId, entry] of pendingMapSaves.entries()) {
    clearTimeout(entry.timer)
    pendingMapSaves.delete(spaceId)
    if (adapter) {
      jobs.push(adapter.saveSpace(entry.summary, entry.mapData).catch((err) => {
        console.warn('[useSavedSpacesStore] Flush save error:', err)
      }))
    }
  }
  return Promise.all(jobs).then(() => {})
}

if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
  window.addEventListener('beforeunload', () => {
    void flushPendingSpaceSaves()
  })
  if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') {
        void flushPendingSpaceSaves()
      }
    })
  }
}

interface SavedSpacesState {
  savedSpaces: SavedSpace[]
  activeSpaceId: string | null
  setActiveSpaceId: (id: string | null) => void
  loadSpaceMap: (spaceId: string) => Promise<MapData | null>
  createSavedSpace: (name: string, mapData: MapData, description?: string) => SavedSpace
  updateSavedSpace: (id: string, partial: Partial<SavedSpace>) => void
  saveCurrentMapToSpace: (spaceId: string, mapData: MapData) => void
  duplicateSavedSpace: (id: string) => SavedSpace | null
  deleteSavedSpace: (id: string) => void
  getSpaceById: (id: string) => SavedSpace | undefined
  exportSavedSpace: (id: string) => Promise<{ filename: string; bytes: Uint8Array; mimeType: string } | null>
  importSpacesFromBytes: (bytes: Uint8Array) => Promise<{ imported: SavedSpace[]; skipped: number }>
}

export const useSavedSpacesStore = create<SavedSpacesState>((set, get) => {
  const persistLegacySpaces = (spaces: SavedSpace[]) => {
    // Keep unreadable records available for recovery when another room is saved.
    const serialized = serializeSpacesForStorage(spaces)
    savedSpaceStorage.setState([...unreadableSpaces, ...serialized], true)
    const nativeMaps = serialized.map(({ roomCode: _code, ...space }) => space)
    void syncSpacesToNativeFile([...unreadableSpaces, ...nativeMaps])
  }

  const scheduleModularMapSave = (space: SavedSpace, immediate = false) => {
    const adapter = activeAdapter
    if (!adapter) return
    const summary = toSpaceSummary(space)
    const compressed = compressMapDataForStorage(space.mapData)
    const previous = pendingMapSaves.get(space.id)
    if (previous) {
      clearTimeout(previous.timer)
      pendingMapSaves.delete(space.id)
    }
    if (immediate) {
      void adapter.saveSpace(summary, compressed).catch((err) => {
        console.warn('[useSavedSpacesStore] Modular save error:', err)
      })
      return
    }
    const entry = {
      summary,
      mapData: compressed,
      timer: setTimeout(() => {
        pendingMapSaves.delete(space.id)
        void adapter.saveSpace(entry.summary, entry.mapData).catch((err) => {
          console.warn('[useSavedSpacesStore] Debounced save error:', err)
        })
      }, MAP_SAVE_DEBOUNCE_MS),
    }
    pendingMapSaves.set(space.id, entry)
  }

  return {
    savedSpaces: initial.spaces,
    activeSpaceId: resolveActiveSpaceId(initial.spaces),

    setActiveSpaceId: (id) => {
      if (typeof window !== 'undefined' && window.localStorage) {
        if (id) {
          window.localStorage.setItem(ACTIVE_SPACE_ID_KEY, id)
        } else {
          window.localStorage.removeItem(ACTIVE_SPACE_ID_KEY)
        }
      }
      set({ activeSpaceId: id })
    },

    loadSpaceMap: async (spaceId) => {
      const target = get().savedSpaces.find((s) => s.id === spaceId)
      if (!target) return null
      if (target.mapLoaded !== false) return target.mapData

      const adapter = activeAdapter
      if (!adapter) return target.mapData

      try {
        const stored = await adapter.loadMap(spaceId)
        if (!stored) return target.mapData
        const parsed = savedSpaceSchema.safeParse({ id: target.id, mapData: stored })
        const hydrated = hydrateMapData(parsed.success ? parsed.data.mapData : stored)
        set((state) => ({
          savedSpaces: state.savedSpaces.map((s) =>
            s.id === spaceId
              ? {
                  ...s,
                  mapData: hydrated,
                  zonesCount: hydrated.zones?.length ?? s.zonesCount ?? 0,
                  furnitureCount: hydrated.furniture?.length ?? s.furnitureCount ?? 0,
                  mapLoaded: true,
                }
              : s,
          ),
        }))
        return hydrated
      } catch (error) {
        reportStorageFailure('read', STORAGE_KEY, error, { source: `spaces/${spaceId}` })
        return target.mapData
      }
    },

    createSavedSpace: (name, mapData, description) => {
      const randomColors = ['#4c6ef5', '#20c997', '#fa5252', '#fab005', '#be4bdb', '#15aabf', '#e8590c']
      const color = randomColors[Math.floor(Math.random() * randomColors.length)]
      const clonedMap: MapData = JSON.parse(JSON.stringify(mapData))

      const newSpace: SavedSpace = {
        id: 'space-' + Math.random().toString(36).substring(2, 9),
        roomCode: generateRoomCode(),
        name: name.trim() || `Novo Espaço ${get().savedSpaces.length + 1}`,
        description: description || 'Espaço virtual completo salvo',
        createdAt: Date.now(),
        updatedAt: Date.now(),
        mapData: clonedMap,
        color,
        zonesCount: clonedMap.zones?.length ?? 0,
        furnitureCount: clonedMap.furniture?.length ?? 0,
        mapLoaded: true,
      }

      const updated = [newSpace, ...get().savedSpaces]
      if (activeAdapter) {
        scheduleModularMapSave(newSpace, true)
      } else {
        persistLegacySpaces(updated)
      }
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.setItem(ACTIVE_SPACE_ID_KEY, newSpace.id)
      }
      set({ savedSpaces: updated, activeSpaceId: newSpace.id })
      return newSpace
    },

    updateSavedSpace: (id, partial) => {
      let updatedSpace: SavedSpace | undefined
      const updated = get().savedSpaces.map((s) => {
        if (s.id === id) {
          const nextMap = partial.mapData ?? s.mapData
          updatedSpace = {
            ...s,
            ...partial,
            updatedAt: Date.now(),
            ...(partial.mapData
              ? {
                  zonesCount: nextMap.zones?.length ?? 0,
                  furnitureCount: nextMap.furniture?.length ?? 0,
                  mapLoaded: true,
                }
              : {}),
          }
          return updatedSpace
        }
        return s
      })
      if (activeAdapter && updatedSpace) {
        if (partial.mapData) {
          scheduleModularMapSave(updatedSpace, true)
        } else {
          const { mapData: _m, mapLoaded: _ml, ...metaPartial } = partial
          const pending = pendingMapSaves.get(id)
          if (pending) pending.summary = toSpaceSummary(updatedSpace)
          void activeAdapter.updateMetadata(id, { ...metaPartial, updatedAt: updatedSpace.updatedAt }).catch((err) => {
            console.warn('[useSavedSpacesStore] Metadata update error:', err)
          })
        }
      } else {
        persistLegacySpaces(updated)
      }
      set({ savedSpaces: updated })
    },

    saveCurrentMapToSpace: (spaceId, mapData) => {
      let updatedSpace: SavedSpace | undefined
      const clonedMap: MapData = JSON.parse(JSON.stringify(mapData))
      const updated = get().savedSpaces.map((s) => {
        if (s.id === spaceId) {
          updatedSpace = {
            ...s,
            mapData: clonedMap,
            zonesCount: clonedMap.zones?.length ?? 0,
            furnitureCount: clonedMap.furniture?.length ?? 0,
            mapLoaded: true,
            updatedAt: Date.now(),
          }
          return updatedSpace
        }
        return s
      })
      if (activeAdapter && updatedSpace) {
        scheduleModularMapSave(updatedSpace, false)
      } else {
        persistLegacySpaces(updated)
      }
      set({ savedSpaces: updated })
    },

    duplicateSavedSpace: (id) => {
      const original = get().savedSpaces.find((s) => s.id === id)
      if (!original) return null

      const newId = 'space-' + Math.random().toString(36).substring(2, 9)
      const now = Date.now()
      const duplicated: SavedSpace = {
        ...JSON.parse(JSON.stringify(original)),
        id: newId,
        roomCode: generateRoomCode(),
        name: `${original.name} (Cópia)`,
        createdAt: now,
        updatedAt: now,
        isPublished: false,
        publishedOwnerKeyFp: undefined,
        publishedAt: undefined,
        publishedRevision: undefined,
      }

      const updated = [duplicated, ...get().savedSpaces]
      set({ savedSpaces: updated })

      if (activeAdapter) {
        if (original.mapLoaded === false) {
          void get().loadSpaceMap(original.id).then((loadedMap) => {
            const finalMap = loadedMap ? JSON.parse(JSON.stringify(loadedMap)) : duplicated.mapData
            const ready: SavedSpace = {
              ...duplicated,
              mapData: finalMap,
              zonesCount: finalMap.zones?.length ?? duplicated.zonesCount ?? 0,
              furnitureCount: finalMap.furniture?.length ?? duplicated.furnitureCount ?? 0,
              mapLoaded: true,
            }
            set((state) => ({
              savedSpaces: state.savedSpaces.map((s) => (s.id === newId ? ready : s)),
            }))
            scheduleModularMapSave(ready, true)
          })
        } else {
          scheduleModularMapSave(duplicated, true)
        }
      } else {
        persistLegacySpaces(updated)
      }
      return duplicated
    },

    deleteSavedSpace: (id) => {
      if (id === vilaFriendsSpace.id) {
        vilaFriendsPreference.setState({ removed: true })
      }
      const pending = pendingMapSaves.get(id)
      if (pending) {
        clearTimeout(pending.timer)
        pendingMapSaves.delete(id)
      }
      const updated = get().savedSpaces.filter((s) => s.id !== id)
      if (activeAdapter) {
        void activeAdapter.deleteSpace(id).catch((err) => {
          console.warn('[useSavedSpacesStore] Delete error:', err)
        })
      } else {
        persistLegacySpaces(updated)
      }
      const nextActiveId = get().activeSpaceId === id ? updated[0]?.id || null : get().activeSpaceId
      if (typeof window !== 'undefined' && window.localStorage) {
        if (nextActiveId) {
          window.localStorage.setItem(ACTIVE_SPACE_ID_KEY, nextActiveId)
        } else {
          window.localStorage.removeItem(ACTIVE_SPACE_ID_KEY)
        }
      }
      set({
        savedSpaces: updated,
        activeSpaceId: nextActiveId,
      })
    },

    getSpaceById: (id) => {
      return get().savedSpaces.find((s) => s.id === id)
    },

    exportSavedSpace: async (id) => {
      const space = get().savedSpaces.find((s) => s.id === id)
      if (!space) return null
      const fullMap = (await get().loadSpaceMap(id)) ?? space.mapData
      const hydratedSpace: SavedSpace = {
        ...space,
        mapData: fullMap,
        zonesCount: fullMap.zones?.length ?? space.zonesCount ?? 0,
        furnitureCount: fullMap.furniture?.length ?? space.furnitureCount ?? 0,
        mapLoaded: true,
      }
      return serializeSpaceForExport(toSpaceSummary(hydratedSpace), compressMapDataForStorage(fullMap))
    },

    importSpacesFromBytes: async (bytes) => {
      const rawRecords = await parseImportedSpacesPayload(bytes)
      const parsed = parseSpaceRecords(rawRecords, false)
      if (parsed.spaces.length === 0) {
        return { imported: [], skipped: parsed.unreadableSpaces.length }
      }

      const copies = parsed.spaces.map((candidate) => ({
        ...candidate,
        id: `space-${generateUUID()}`,
        roomCode: generateRoomCode(),
        isPublished: false,
        publishedOwnerKeyFp: undefined,
        publishedAt: undefined,
        publishedRevision: undefined,
      }))
      const adapter = activeAdapter
      let imported: SavedSpace[] = copies
      if (adapter) {
        const saved = await Promise.allSettled(
          copies.map((space) =>
            adapter.saveSpace(toSpaceSummary(space), compressMapDataForStorage(space.mapData)),
          ),
        )
        imported = copies.filter((_, index) => {
          const result = saved[index]
          return result.status === 'fulfilled' && result.value !== null
        })
        if (imported.length === 0) throw new Error('Não foi possível salvar os espaços importados.')
      }

      const merged = [...get().savedSpaces, ...imported]
      if (!adapter) persistLegacySpaces(merged)
      const nextActive = get().activeSpaceId ?? imported[0]?.id ?? null
      set({ savedSpaces: merged, activeSpaceId: nextActive })
      return { imported, skipped: parsed.unreadableSpaces.length + copies.length - imported.length }
    },
  }
})

let initializingSavedSpaces: Promise<void> | undefined

export function initializeSavedSpaces(): Promise<void> {
  if (!initializingSavedSpaces) {
    initializingSavedSpaces = restoreSavedSpaces().then(addBundledVilaFriends).finally(() => {
      initializingSavedSpaces = undefined
    })
  }
  return initializingSavedSpaces
}

async function addBundledVilaFriends(): Promise<void> {
  const state = useSavedSpacesStore.getState()
  const preference = vilaFriendsPreference.getState()
  if (
    typeof window === 'undefined' ||
    preference.removed ||
    state.getSpaceById(vilaFriendsSpace.id)
  ) return

  const [space] = parseSpaceRecords([vilaFriendsSpace], true).spaces
  if (!space) return
  space.roomCode = preference.roomCode && isGeneratedRoomCode(preference.roomCode)
    ? preference.roomCode
    : generateRoomCode()

  if (activeAdapter) {
    try {
      const saved = await activeAdapter.saveSpace(toSpaceSummary(space), compressMapDataForStorage(space.mapData))
      if (!saved) throw new Error('Não foi possível salvar o espaço pré-feito.')
    } catch (error) {
      reportStorageFailure('write', STORAGE_KEY, error, { source: 'bundled Vila friends' })
    }
  } else if (preference.roomCode !== space.roomCode) {
    vilaFriendsPreference.setState({ roomCode: space.roomCode })
  }

  useSavedSpacesStore.setState((current) => ({
    savedSpaces: [...current.savedSpaces, space],
    activeSpaceId: current.activeSpaceId ?? space.id,
  }))
}

async function restoreSavedSpaces(): Promise<void> {
  const adapter = getSpacesStorageAdapter()
  if (adapter) {
    activeAdapter = adapter
    try {
      const index = await adapter.list()
      const localStored = savedSpaceStorage.getState()

      if (adapter.kind === 'electron') {
        let doc = index
        // One-time migration of any localStorage spaces when the modular store has no spaces yet
        // (unless the user explicitly cleared localStorage to '[]').
        if (
          (!doc || doc.spaces.length === 0) &&
          Array.isArray(localStored) &&
          localStored.length > 0
        ) {
          doc = (await adapter.importLegacy(localStored)) ?? doc
        }
        if (doc && (doc.spaces.length > 0 || doc.importedLegacyDigest)) {
          const lazySpaces = doc.spaces.map(summaryToLazySpace)
          if (doc.unreadableRecords && doc.unreadableRecords.length > 0) {
            unreadableSpaces = doc.unreadableRecords
          }
          useSavedSpacesStore.setState({
            savedSpaces: lazySpaces,
            activeSpaceId: resolveActiveSpaceId(lazySpaces),
          })
          return
        }
      } else if (adapter.kind === 'indexeddb') {
        let doc = index
        if (doc === null) {
          // First launch on IndexedDB: migrate from localStorage + bundled nativeSpaces.json
          // without deleting localStorage (keeps recovery copy).
          const isExplicitEmpty = Array.isArray(localStored) && localStored.length === 0
          const seedRecords = isExplicitEmpty
            ? []
            : [...(Array.isArray(nativeSpacesData) ? nativeSpacesData : []), ...(Array.isArray(localStored) ? localStored : [])]
          if (seedRecords.length > 0) {
            const loaded = loadSavedSpaces(Array.isArray(localStored) ? localStored : [])
            const toImport = [...loaded.unreadableSpaces, ...serializeSpacesForStorage(loaded.spaces)]
            doc = await adapter.importLegacy(toImport)
          }
        }
        if (doc) {
          const lazySpaces = doc.spaces.map(summaryToLazySpace)
          if (doc.unreadableRecords && doc.unreadableRecords.length > 0) {
            unreadableSpaces = doc.unreadableRecords
          }
          useSavedSpacesStore.setState({
            savedSpaces: lazySpaces,
            activeSpaceId: resolveActiveSpaceId(lazySpaces),
          })
          return
        }
      }
    } catch (error) {
      reportStorageFailure('read', STORAGE_KEY, error, { source: `spaces:${adapter.kind}` })
      activeAdapter = null
    }
  }

  // Legacy fallback (environments without modular Electron IPC or IndexedDB).
  const electron = typeof window === 'undefined' ? undefined : window.electronAPI
  if (!electron?.loadNativeSpaces) return

  const localStored = savedSpaceStorage.getState()
  // An empty array is a valid save and may reflect an intentional deletion.
  if (Array.isArray(localStored) && localStored.length === 0) return

  try {
    const records = await electron.loadNativeSpaces()
    if (!Array.isArray(records) || records.length === 0) return

    if (localStored === null) {
      if (savedSpaceStorage.getState() !== null) return
      const recovered = loadSavedSpaces(records, false)
      unreadableSpaces = recovered.unreadableSpaces
      useSavedSpacesStore.setState({
        savedSpaces: recovered.spaces,
        activeSpaceId: resolveActiveSpaceId(recovered.spaces),
      })
      return
    }

    // Reconcile externally placed or updated nativeSpaces.json files even when
    // localStorage already contains previous spaces.
    const diskSignature = computeSpacesSignature(records)
    const localSignature = computeSpacesSignature(localStored)
    const lastSyncedSignature = readNativeSyncSignature()
    if (diskSignature === localSignature || (lastSyncedSignature !== null && diskSignature === lastSyncedSignature)) {
      return
    }

    const diskParsed = parseSpaceRecords(records, false)
    if (diskParsed.spaces.length === 0) return

    const currentSpaces = useSavedSpacesStore.getState().savedSpaces
    const mergedMap = new Map<string, SavedSpace>()
    currentSpaces.forEach((s) => mergedMap.set(s.id, s))
    diskParsed.spaces.forEach((diskSpace) => {
      const roomCode = mergedMap.get(diskSpace.id)?.roomCode || ''
      mergedMap.set(diskSpace.id, { ...diskSpace, roomCode })
    })

    const merged = Array.from(mergedMap.values())
    if (diskParsed.unreadableSpaces.length > 0) {
      unreadableSpaces = [...unreadableSpaces, ...diskParsed.unreadableSpaces]
    }
    useSavedSpacesStore.setState({
      savedSpaces: merged,
      activeSpaceId: resolveActiveSpaceId(merged),
    })
  } catch (error) {
    reportStorageFailure('read', STORAGE_KEY, error, { source: 'nativeSpaces.json' })
  }
}
