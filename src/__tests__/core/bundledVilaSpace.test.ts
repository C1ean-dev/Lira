import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import 'fake-indexeddb/auto'
import { IDBFactory } from 'fake-indexeddb'
import { afterEach, expect, it, vi } from 'vitest'
import { libraryImagePath, openLibrary, type LibraryCatalog } from '../../assets/individualLibrary'
import { readSpriteFrame } from '../../assets/spriteFrame'
import { createEmptyWorkspace } from '../../editor/templates'
import { FURNITURE_CATALOG } from '../../engine/Constants'
import type { StoredMapData } from '../../types/map'
import type { SpaceSummary } from '../../types/spaces'
import { isGeneratedRoomCode } from '../../utils/roomCode'

const vilaId = 'space-93njzft'
const existingRoom: SpaceSummary = {
  id: 'space-existing', name: 'Meu espaço', roomCode: 'existing-code',
  createdAt: 1, updatedAt: 1, zonesCount: 0, furnitureCount: 0,
}

function stubProfile() {
  const items = new Map<string, string>()
  vi.stubGlobal('window', {
    localStorage: {
      getItem: (key: string) => items.get(key) ?? null,
      setItem: (key: string, value: string) => items.set(key, value),
      removeItem: (key: string) => items.delete(key),
    },
  })
}

afterEach(() => {
  vi.unstubAllGlobals()
  vi.resetModules()
})

it('installs Vila friends with the complete map in a clean Electron profile', async () => {
  stubProfile()
  const spaces: SpaceSummary[] = []
  const maps = new Map<string, StoredMapData>()
  const spacesSave = vi.fn(async (summary: SpaceSummary, map: StoredMapData) => {
    spaces.push(summary)
    maps.set(summary.id, map)
    return summary
  })
  window.electronAPI = {
    spacesList: async () => ({ version: 1, importedLegacyDigest: 'empty', spaces }),
    spacesLoadMap: async (id) => maps.get(id) ?? null,
    spacesSave,
    spacesUpdateMeta: async () => null,
    spacesDelete: async () => false,
  } as Window['electronAPI']

  const { initializeSavedSpaces, useSavedSpacesStore } = await import('../../store/useSavedSpacesStore')
  await Promise.all([initializeSavedSpaces(), initializeSavedSpaces()])

  const vila = useSavedSpacesStore.getState().getSpaceById(vilaId)
  expect(vila).toMatchObject({ name: 'Vila friends', furnitureCount: 367, zonesCount: 0 })
  expect(isGeneratedRoomCode(vila?.roomCode ?? '')).toBe(true)
  expect(spacesSave).toHaveBeenCalledOnce()
  const map = await useSavedSpacesStore.getState().loadSpaceMap(vilaId)
  expect(map).toMatchObject({ width: 68, height: 40, spawnPoint: { x: 34, y: 20 } })
  expect(map?.floors[14][16]).toBe('custom_1795744030246_6gnqh')
  expect(map?.furniture).toContainEqual(expect.objectContaining({ defId: 'custom_1795465526491_eb2g9', x: 64, y: 0 }))
  expect(map?.furniture).toHaveLength(367)
  const interiors = Object.values(map?.houseInteriors ?? {})
  expect(interiors).toHaveLength(8)
  expect(interiors.map((interior) => interior.furniture.length)).toContain(39)
  expect(interiors.every((interior) => !interior.ownerId && !interior.ownerName)).toBe(true)
  expect(map?.furniture.every((furniture) => !furniture.houseOwnerId && !furniture.houseOwnerName)).toBe(true)
})

it('adds Vila friends on update and preserves edits and intentional removal across reloads', async () => {
  stubProfile()
  vi.stubGlobal('indexedDB', new IDBFactory())
  const { createIndexedDbSpacesAdapter } = await import('../../services/spacesStorage')
  const adapter = createIndexedDbSpacesAdapter()!
  await adapter.saveSpace(existingRoom, createEmptyWorkspace())

  const first = await import('../../store/useSavedSpacesStore')
  await first.initializeSavedSpaces()
  const vila = first.useSavedSpacesStore.getState().getSpaceById(vilaId)
  expect(vila?.name).toBe('Vila friends')
  expect(first.useSavedSpacesStore.getState().getSpaceById(existingRoom.id)?.roomCode).toBe(existingRoom.roomCode)

  await adapter.updateMetadata(vilaId, { name: 'Minha Vila' })
  vi.resetModules()
  const restarted = await import('../../store/useSavedSpacesStore')
  await restarted.initializeSavedSpaces()
  const state = restarted.useSavedSpacesStore.getState()
  expect(state.getSpaceById(vilaId)).toMatchObject({ name: 'Minha Vila', roomCode: vila?.roomCode })
  expect((await state.loadSpaceMap(vilaId))?.furniture).toHaveLength(367)

  state.deleteSavedSpace(vilaId)
  await vi.waitFor(async () => expect(await adapter.loadMap(vilaId)).toBeNull())
  vi.resetModules()
  const afterRemoval = await import('../../store/useSavedSpacesStore')
  await afterRemoval.initializeSavedSpaces()
  expect(afterRemoval.useSavedSpacesStore.getState().getSpaceById(vilaId)).toBeUndefined()
})

it('keeps a private room code for each legacy profile across reloads', async () => {
  vi.stubGlobal('indexedDB', undefined)
  stubProfile()
  const boot = async () => {
    vi.resetModules()
    const { initializeSavedSpaces, useSavedSpacesStore } = await import('../../store/useSavedSpacesStore')
    await initializeSavedSpaces()
    return useSavedSpacesStore.getState().getSpaceById(vilaId)?.roomCode
  }

  const firstCode = await boot()
  expect(isGeneratedRoomCode(firstCode ?? '')).toBe(true)
  expect(await boot()).toBe(firstCode)

  stubProfile()
  const secondCode = await boot()
  expect(isGeneratedRoomCode(secondCode ?? '')).toBe(true)
  expect(secondCode).not.toBe(firstCode)
})

it('ships the Vila sprites and the original window used by the bundled map', () => {
  const root = new URL('../../../public/assets/library/', import.meta.url)
  const catalog: LibraryCatalog = JSON.parse(readFileSync(new URL('catalog.json', root), 'utf8'))
  const library = openLibrary(catalog, (name) => name, false)
  for (const [id, type] of [
    ['custom_1795465526491_eb2g9', 'furniture'],
    ['custom_1795744030246_6gnqh', 'floor'],
  ]) {
    const asset = library.assets.find((entry) => entry.id === id)
    expect(asset).toMatchObject({ type })
    const frame = asset!.frames[0]
    const image = readSpriteFrame(frame)?.source ?? frame
    const bytes = readFileSync(new URL(libraryImagePath(catalog, image), root))
    expect(createHash('sha256').update(bytes).digest('hex') + '.png').toBe(image)
  }
  expect(FURNITURE_CATALOG).toContainEqual(expect.objectContaining({
    id: 'window_grid_large', spriteKey: 'window_grid_large', width: 3, height: 1,
  }))
})
