import { afterEach, describe, expect, it, vi } from 'vitest'
import { createEmptyWorkspace } from '../../editor/templates'
import type { StoredMapData } from '../../types/map'
import type { SpaceSummary } from '../../types/spaces'
import { generateRoomCode, isGeneratedRoomCode } from '../../utils/roomCode'

afterEach(() => {
  vi.clearAllTimers()
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.resetModules()
})

describe('modular spaces store (lazy load, per-space save, export/import)', () => {
  it('loads only lightweight summaries at startup and lazily hydrates maps on demand', async () => {
    vi.resetModules()
    const summaryA: SpaceSummary = {
      id: 'space-a',
      roomCode: 'ROOM-A',
      name: 'teste',
      color: '#4c6ef5',
      createdAt: 100,
      updatedAt: 200,
      zonesCount: 7,
      furnitureCount: 245,
    }
    const storedMapA: StoredMapData = {
      ...createEmptyWorkspace(),
      zones: [{ id: 'z1', name: 'Sala', color: '#4c6ef5', x: 2, y: 2, width: 6, height: 6 }],
      furniture: [{ id: 'f1', defId: 'chair', x: 3, y: 3 }],
    }

    const spacesList = vi.fn(async () => ({ version: 1 as const, spaces: [summaryA] }))
    const spacesLoadMap = vi.fn(async () => storedMapA)
    const spacesSave = vi.fn(async (s: SpaceSummary) => s)
    const spacesUpdateMeta = vi.fn(async (id: string, p: Partial<SpaceSummary>) => ({ ...summaryA, ...p, id }))
    const spacesDelete = vi.fn(async () => true)
    const setItem = vi.fn()

    vi.stubGlobal('window', {
      localStorage: { getItem: () => null, setItem, removeItem: vi.fn() },
      addEventListener: vi.fn(),
      electronAPI: { spacesList, spacesLoadMap, spacesSave, spacesUpdateMeta, spacesDelete },
    })

    const { initializeSavedSpaces, useSavedSpacesStore } = await import('../../store/useSavedSpacesStore')
    await initializeSavedSpaces()

    expect(spacesList).toHaveBeenCalledOnce()
    expect(spacesLoadMap).not.toHaveBeenCalled()
    expect(setItem).not.toHaveBeenCalled()

    const initialSpace = useSavedSpacesStore.getState().getSpaceById('space-a')!
    expect(initialSpace.name).toBe('teste')
    expect(initialSpace.zonesCount).toBe(7)
    expect(initialSpace.furnitureCount).toBe(245)
    expect(initialSpace.mapLoaded).toBe(false)
    spacesSave.mockClear()

    // Metadata rename updates only index.json without writing the map file.
    useSavedSpacesStore.getState().updateSavedSpace('space-a', { name: 'Escritório Principal' })
    expect(spacesUpdateMeta).toHaveBeenCalledOnce()
    expect(spacesSave).not.toHaveBeenCalled()

    // Lazy map load hydrates on first call and caches subsequent calls.
    const map1 = await useSavedSpacesStore.getState().loadSpaceMap('space-a')
    expect(spacesLoadMap).toHaveBeenCalledOnce()
    expect(map1?.zones[0].name).toBe('Sala')
    expect(useSavedSpacesStore.getState().getSpaceById('space-a')?.mapLoaded).toBe(true)

    const map2 = await useSavedSpacesStore.getState().loadSpaceMap('space-a')
    expect(spacesLoadMap).toHaveBeenCalledOnce()
    expect(map2).toBe(map1)
  })

  it('debounces per-space map saves and flushes pending saves without writing maps to localStorage', async () => {
    vi.resetModules()
    vi.useFakeTimers()
    const summary: SpaceSummary = {
      id: 'space-edit',
      roomCode: 'EDIT-1',
      name: 'Mapa Editável',
      createdAt: 1,
      updatedAt: 1,
      zonesCount: 0,
      furnitureCount: 0,
    }
    const spacesList = vi.fn(async () => ({ version: 1 as const, spaces: [summary] }))
    const spacesLoadMap = vi.fn(async () => createEmptyWorkspace())
    const spacesSave = vi.fn(async (s: SpaceSummary) => s)
    const spacesUpdateMeta = vi.fn(async () => summary)
    const spacesDelete = vi.fn(async () => true)
    const setItem = vi.fn()

    vi.stubGlobal('window', {
      localStorage: { getItem: () => null, setItem, removeItem: vi.fn() },
      addEventListener: vi.fn(),
      electronAPI: { spacesList, spacesLoadMap, spacesSave, spacesUpdateMeta, spacesDelete },
    })

    const { flushPendingSpaceSaves, initializeSavedSpaces, useSavedSpacesStore } = await import('../../store/useSavedSpacesStore')
    await initializeSavedSpaces()
    spacesSave.mockClear()

    const mapA = { ...createEmptyWorkspace(), name: 'v1' }
    const mapB = { ...createEmptyWorkspace(), name: 'v2' }
    useSavedSpacesStore.getState().saveCurrentMapToSpace('space-edit', mapA)
    useSavedSpacesStore.getState().saveCurrentMapToSpace('space-edit', mapB)
    const roomCode = generateRoomCode()
    useSavedSpacesStore.getState().updateSavedSpace('space-edit', { roomCode })
    expect(spacesSave).not.toHaveBeenCalled()

    await flushPendingSpaceSaves()
    expect(spacesSave).toHaveBeenCalledOnce()
    expect(spacesSave.mock.calls[0][0].roomCode).toBe(roomCode)
    expect(spacesSave.mock.calls[0][1].name).toBe('v2')
    // Modular adapter must not serialize full maps into localStorage['lira_saved_spaces'].
    expect(setItem).not.toHaveBeenCalledWith('lira_saved_spaces', expect.anything())
  })

  it('reopens created, edited, and duplicated spaces after a restart', async () => {
    const legacy: SpaceSummary = {
      id: 'space-legacy', roomCode: 'LEGACY', name: 'Sala antiga', createdAt: 1, updatedAt: 1,
      zonesCount: 1, furnitureCount: 0,
    }
    const workspace = createEmptyWorkspace()
    const legacyZone = { id: 'z-legacy', name: 'Diretoria', color: '#fff', x: 2, y: 2, width: 4, height: 4 }
    const summaries = new Map([[legacy.id, legacy]])
    const files = new Map([[legacy.id, JSON.stringify({
      ...workspace, id: undefined, zones: [{ ...legacyZone, welcomeMessage: null }],
    })]])
    vi.stubGlobal('window', {
      localStorage: { getItem: () => null, setItem: vi.fn(), removeItem: vi.fn() },
      addEventListener: vi.fn(),
      electronAPI: {
        spacesList: vi.fn(async () => ({ version: 1, spaces: [...summaries.values()] })),
        spacesLoadMap: vi.fn(async (id: string) => files.has(id) ? JSON.parse(files.get(id)!) : null),
        spacesSave: vi.fn(async (summary: SpaceSummary, map: StoredMapData) => {
          summaries.set(summary.id, summary)
          files.set(summary.id, JSON.stringify(map))
          return summary
        }),
        spacesUpdateMeta: vi.fn(),
        spacesDelete: vi.fn(),
      },
    })

    const { initializeSavedSpaces, useSavedSpacesStore, flushPendingSpaceSaves } = await import('../../store/useSavedSpacesStore')
    await initializeSavedSpaces()
    const store = useSavedSpacesStore.getState()
    const furniture = { id: 'chair', defId: 'chair_office', x: 2, y: 3, tintColor: undefined }
    const input = { ...workspace, furniture: [furniture] }
    const created = store.createSavedSpace('Sala nova', input)
    const currentCopy = store.duplicateSavedSpace(created.id)!
    input.furniture[0].x = 5
    expect(created.mapData.furniture[0].x).toBe(2)
    expect(currentCopy.mapData.furniture[0]).not.toBe(created.mapData.furniture[0])

    store.saveCurrentMapToSpace(created.id, input)
    input.furniture[0].x = 9
    await flushPendingSpaceSaves()
    expect(JSON.parse(files.get(created.id)!).furniture).toStrictEqual([{ id: 'chair', defId: 'chair_office', x: 5, y: 3 }])

    expect(useSavedSpacesStore.getState().getSpaceById(legacy.id)?.mapLoaded).toBe(false)
    const legacyCopy = store.duplicateSavedSpace(legacy.id)!
    await vi.waitFor(() => expect(files.has(legacyCopy.id)).toBe(true))

    vi.resetModules()
    const reopened = await import('../../store/useSavedSpacesStore')
    await reopened.initializeSavedSpaces()
    const { loadSpaceMap } = reopened.useSavedSpacesStore.getState()
    for (const [id, x] of [[created.id, 5], [currentCopy.id, 2]] as const) {
      expect((await loadSpaceMap(id))?.furniture[0]).toMatchObject({ id: 'chair', x, y: 3 })
    }
    for (const id of [legacy.id, legacyCopy.id]) {
      const map = await loadSpaceMap(id)
      expect(map?.id).toBe('custom_map')
      expect(map?.zones[0]).toMatchObject(legacyZone)
      expect(map?.zones[0].welcomeMessage).toBeUndefined()
    }
  })

  it('omits undefined furniture fields in the uncompressed IndexedDB record', async () => {
    await import('fake-indexeddb/auto')
    const { IDBFactory } = await import('fake-indexeddb')
    vi.stubGlobal('indexedDB', new IDBFactory())
    vi.stubGlobal('CompressionStream', undefined)
    vi.stubGlobal('window', {
      localStorage: { getItem: () => null, setItem: vi.fn(), removeItem: vi.fn() },
      addEventListener: vi.fn(),
    })

    const { createIndexedDbSpacesAdapter } = await import('../../services/spacesStorage')
    const adapter = createIndexedDbSpacesAdapter()!
    const { initializeSavedSpaces, useSavedSpacesStore } = await import('../../store/useSavedSpacesStore')
    await initializeSavedSpaces()

    const furniture = { id: 'chair', defId: 'chair_office', x: 2, y: 3 }
    const created = useSavedSpacesStore.getState().createSavedSpace('Sala IndexedDB', {
      ...createEmptyWorkspace(), furniture: [{ ...furniture, tintColor: undefined }],
    })
    await vi.waitFor(async () => expect(await adapter.loadMap(created.id)).not.toBeNull())
    expect((await adapter.loadMap(created.id))?.furniture).toStrictEqual([furniture])
  })

  it('exports a single space bundle and imports both single bundles and legacy nativeSpaces.json arrays', async () => {
    vi.resetModules()
    const summary: SpaceSummary = {
      id: 'space-exp',
      roomCode: 'EXP-1',
      name: 'Sala Exportável',
      createdAt: 10,
      updatedAt: 20,
      zonesCount: 1,
      furnitureCount: 1,
    }
    const storedMap: StoredMapData = {
      ...createEmptyWorkspace(),
      zones: [{ id: 'z-exp', name: 'Reunião', color: '#20c997', x: 3, y: 3, width: 5, height: 5 }],
      furniture: [{ id: 'f-exp', defId: 'desk', x: 4, y: 4 }],
    }
    const spacesSave = vi.fn(async (s: SpaceSummary) => s)
    vi.stubGlobal('window', {
      localStorage: { getItem: () => null, setItem: vi.fn(), removeItem: vi.fn() },
      addEventListener: vi.fn(),
      electronAPI: {
        spacesList: vi.fn(async () => ({ version: 1 as const, spaces: [summary] })),
        spacesLoadMap: vi.fn(async () => storedMap),
        spacesSave,
        spacesUpdateMeta: vi.fn(async () => summary),
        spacesDelete: vi.fn(async () => true),
      },
    })

    const { initializeSavedSpaces, useSavedSpacesStore } = await import('../../store/useSavedSpacesStore')
    await initializeSavedSpaces()

    const initialSpaceCount = useSavedSpacesStore.getState().savedSpaces.length
    const exported = await useSavedSpacesStore.getState().exportSavedSpace('space-exp')
    expect(exported).not.toBeNull()
    expect(exported!.filename).toMatch(/^sala-exportavel\.lira-space\.json(\.gz)?$/)
    const { parseImportedSpacesPayload } = await import('../../services/spacesStorage')
    const [exportedSpace] = await parseImportedSpacesPayload(exported!.bytes)
    expect(exportedSpace).not.toHaveProperty('roomCode')

    const reimport = await useSavedSpacesStore.getState().importSpacesFromBytes(exported!.bytes)
    expect(reimport.imported).toHaveLength(1)
    expect(reimport.imported[0].id).not.toBe('space-exp')
    expect(reimport.imported[0].mapData.id).toBe(storedMap.id)
    expect(reimport.imported[0].mapData.zones[0].name).toBe('Reunião')
    expect(isGeneratedRoomCode(reimport.imported[0].roomCode)).toBe(true)

    const legacyArray = [
      {
        id: 'space-exp',
        roomCode: summary.roomCode,
        name: 'Outro Mapa Mesmo ID e Código',
        mapData: createEmptyWorkspace(),
      },
      {
        id: 'space-legacy-2',
        roomCode: reimport.imported[0].roomCode,
        name: 'Legado #2',
        mapData: createEmptyWorkspace(),
      },
    ]
    const legacyImport = await useSavedSpacesStore.getState().importSpacesFromBytes(
      new TextEncoder().encode(JSON.stringify(legacyArray)),
    )
    expect(legacyImport.imported).toHaveLength(2)
    const spaces = useSavedSpacesStore.getState().savedSpaces
    expect(useSavedSpacesStore.getState().getSpaceById('space-exp')).toMatchObject({ name: summary.name, roomCode: summary.roomCode })
    expect(legacyImport.imported.map(space => space.name)).toEqual(legacyArray.map(space => space.name))
    expect(spaces).toHaveLength(initialSpaceCount + 3)
    expect(new Set(spaces.map(space => space.id)).size).toBe(spaces.length)
    expect(new Set(spaces.map(space => space.roomCode)).size).toBe(spaces.length)
  })
})
