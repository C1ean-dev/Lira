import { afterEach, describe, expect, it, vi } from 'vitest'
import { buildLibrary, imageDataUrl, librarySheetPath } from '../../assets/individualLibrary'
import { loadBundledLibrary, loadStoredLibrary, saveStoredLibrary } from '../../assets/individualLibraryStorage'
vi.mock('virtual:lira-individual-library', () => ({ default: true }))
const hero = { id: 'hero', name: 'Hero', type: 'avatar' as const, category: 'People', width: 1, height: 1, frames: ['data:image/png;base64,aGVybw=='], createdAt: 1 }
afterEach(() => vi.unstubAllGlobals())
describe('individual library renderer storage', () => {
  it('loads desktop library images through the dev server when the renderer uses HTTP', async () => {
    const packet = await buildLibrary({ assets: [hero], categories: [] })
    vi.stubGlobal('window', { location: { protocol: 'http:', href: 'http://localhost:5173/' }, electronAPI: { loadIndividualLibrary: async () => ({ catalog: packet.catalog, baseUrl: 'file:///project/public/assets/library/' }) } })
    const document = (await loadStoredLibrary())!
    expect(document.assets[0].frames[0]).toBe(`http://localhost:5173/assets/library/${librarySheetPath(packet.catalog.images[0])}`)
  })
  it('keeps desktop images usable after saving in the HTTP renderer', async () => {
    const packet = await buildLibrary({ assets: [hero], categories: [] })
    vi.stubGlobal('window', { location: { protocol: 'http:', href: 'http://localhost:5173/' }, electronAPI: { saveIndividualLibrary: async () => ({ catalog: packet.catalog, baseUrl: 'file:///project/public/assets/library/' }) } })
    const document = await saveStoredLibrary({ assets: [hero], categories: [] })
    expect(document.assets[0].frames[0]).toBe(`http://localhost:5173/assets/library/${librarySheetPath(packet.catalog.images[0])}`)
  })
  it('loads bundled metadata with no image requests or decoding', async () => {
    const packet = await buildLibrary({ assets: [hero], categories: ['People'] })
    const fetch = vi.fn(async () => ({ ok: true, json: async () => packet.catalog }))
    const Image = vi.fn()
    vi.stubGlobal('window', { location: { protocol: 'file:', href: 'file:///app/dist/index.html' } })
    vi.stubGlobal('fetch', fetch); vi.stubGlobal('Image', Image)
    const document = await loadBundledLibrary()
    expect(fetch).toHaveBeenCalledOnce()
    expect(String(fetch.mock.calls[0][0])).toBe('file:///app/dist/assets/library/catalog.json')
    expect(fetch).toHaveBeenCalledWith(expect.any(URL), { cache: 'no-store' })
    expect(document?.assets[0].frames[0]).toBe(`file:///app/dist/assets/library/${librarySheetPath(packet.catalog.images[0])}`)
    expect(Image).not.toHaveBeenCalled()
    expect(document?.assets.find(asset => asset.id === 'lira_romantic_bed_v1')).toMatchObject({ name: 'Cama do Amor', bedAnimation: { frameRateMs: 180 } })
    expect(document?.categories).toContain('Quarto')
    expect(document?.categories).toContain('Comidas')
    expect(document?.categories).toContain('Bebidas')
    const tabletop = document?.assets.filter(asset => asset.isTabletopDecoration)
    expect(tabletop?.filter(asset => !asset.id.startsWith('lira_city_'))).toHaveLength(30)
    expect(tabletop?.filter(asset => asset.id.startsWith('lira_city_'))).toHaveLength(8)
  })
  it('uses native file URLs and saves only new bytes through the desktop bridge', async () => {
    const packet = await buildLibrary({ assets: [hero], categories: [] })
    const load = vi.fn(async () => ({ catalog: packet.catalog, baseUrl: 'file:///profile/library/' }))
    const save = vi.fn(async (next: typeof packet) => ({ catalog: next.catalog, baseUrl: 'file:///profile/library/' }))
    vi.stubGlobal('window', { electronAPI: { loadIndividualLibrary: load, saveIndividualLibrary: save } })
    const document = (await loadStoredLibrary())!
    expect(document.assets[0].frames[0]).toBe(`file:///profile/library/${librarySheetPath(packet.catalog.images[0])}`)
    await saveStoredLibrary({ ...document, assets: [{ ...document.assets[0], name: 'Renamed' }] })
    expect(save.mock.calls[0][0].images).toEqual({})
    expect(load).toHaveBeenCalledOnce()
  })
})

it('rejects a successful HTML fallback instead of caching it as PNG', async () => {
  vi.stubGlobal('fetch', async () => new Response('<!doctype html><html></html>', { status: 200 }))
  await expect(imageDataUrl('/assets/absent.png')).rejects.toThrow()
})
