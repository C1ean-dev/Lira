import { existsSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { createDungeonPackAssets, upgradeLegacyDungeonPackFrames } from '../../assets/dungeonPackAssets'
import { addBuiltInFurniture } from '../../assets/builtInFurniture'
import { readSpriteFrame, spriteFrame } from '../../assets/spriteFrame'

const publicFile = (url: string) => `public/${url.replace(/^\.\//, '')}`
const pngSize = (file: string) => {
  const png = readFileSync(file)
  return [png.readUInt32BE(16), png.readUInt32BE(20)] as const
}

describe('Dungeon pack floors, walls and furniture', () => {
  const assets = createDungeonPackAssets('./')

  it('ships floors, walls, animated props, undead creatures and static dungeon furniture', () => {
    expect(assets.filter(asset => asset.type === 'floor')).toHaveLength(5)
    expect(assets.filter(asset => asset.type === 'wall')).toHaveLength(2)
    expect(assets.filter(asset => asset.frameRateMs !== undefined)).toHaveLength(27)
    expect(assets.every(asset => asset.category === 'Dungeon')).toBe(true)
    expect(new Set(assets.map(asset => asset.id)).size).toBe(assets.length)

    const torches = assets.filter(asset => asset.light?.enabled)
    expect(torches.map(asset => asset.id)).toEqual([
      'lira_pack_dungeon_torch_v1',
      'lira_pack_dungeon_torch_side_v1',
      'lira_pack_dungeon_candelabra_v1',
      'lira_pack_dungeon_candlestick_v1',
      'lira_pack_dungeon_chest_open_v1',
      'lira_pack_dungeon_mini_chest_open_v1',
      'lira_pack_dungeon_spectral_skull_v1',
      'lira_pack_dungeon_spectral_skull_v2',
    ])

    const creatures = [
      ['lira_pack_dungeon_skeleton_reaper_v1', 'Esqueleto Ceifador'],
      ['lira_pack_dungeon_skeleton_reaper_v2', 'Esqueleto Ceifador Sombrio'],
      ['lira_pack_dungeon_skeleton_warrior_v1', 'Esqueleto Guerreiro'],
      ['lira_pack_dungeon_skeleton_warrior_v2', 'Esqueleto Guerreiro Sombrio'],
      ['lira_pack_dungeon_spectral_skull_v1', 'Crânio Espectral'],
      ['lira_pack_dungeon_spectral_skull_v2', 'Crânio Espectral Sombrio'],
      ['lira_pack_dungeon_vampire_v1', 'Vampiro'],
      ['lira_pack_dungeon_vampire_v2', 'Vampiro Sombrio'],
      ['lira_pack_dungeon_priest_v1', 'Sacerdote Esqueleto'],
      ['lira_pack_dungeon_priest_v2', 'Sacerdote Esqueleto Sombrio'],
      ['lira_pack_dungeon_priest_sage_v1', 'Sacerdote Sábio'],
      ['lira_pack_dungeon_priest_sage_v2', 'Sacerdote Sábio Sombrio'],
      ['lira_pack_dungeon_priest_reaper_v1', 'Sacerdote Ceifador'],
      ['lira_pack_dungeon_priest_reaper_v2', 'Sacerdote Ceifador Sombrio'],
    ] as const
    for (const [id, name] of creatures) {
      expect(assets.find(asset => asset.id === id)).toMatchObject({ name, type: 'furniture', width: 1, height: 1 })
      expect(assets.find(asset => asset.id === id)!.frames.every(url => url.includes('/monsters/'))).toBe(true)
    }

    for (const animated of assets.filter(asset => asset.frameRateMs !== undefined)) {
      expect(animated.frames).toHaveLength(4)
      expect(animated.thumbnail).toBe(animated.frames[0])
    }

    expect(assets.find(asset => asset.id === 'lira_pack_dungeon_double_door_v1')).toMatchObject({ width: 2, height: 1 })
    expect(assets.find(asset => asset.id === 'lira_pack_dungeon_ladder_v1')).toMatchObject({ width: 1, height: 2, isObstacle: false })
    expect(assets.find(asset => asset.id === 'lira_pack_dungeon_stump_v1')?.seatGrid).toEqual([[true]])
  })

  it('keeps every frame at the final 32px map scale inside the 2x tileset', () => {
    const sourceSheet = pngSize('public/assets/packs/dungeon.png')
    const [sheetWidth, sheetHeight] = pngSize('public/assets/packs/dungeon/tileset_2x.png')
    expect([sheetWidth, sheetHeight]).toEqual([sourceSheet[0] * 2, sourceSheet[1] * 2])

    for (const asset of assets) {
      expect(asset.frames.length).toBeGreaterThan(0)
      if (asset.type === 'furniture') {
        expect([asset.pixelWidth, asset.pixelHeight]).toEqual([asset.width * 32, asset.height * 32])
      }
      for (const url of asset.frames) {
        const frame = readSpriteFrame(url)
        if (frame) {
          expect(frame.source).toBe('./assets/packs/dungeon/tileset_2x.png')
          expect(frame.x + frame.width).toBeLessThanOrEqual(sheetWidth)
          expect(frame.y + frame.height).toBeLessThanOrEqual(sheetHeight)
          expect([frame.width, frame.height]).toEqual([asset.width * 32, asset.height * 32])
        } else {
          expect(url).toMatch(/^\.\/assets\/packs\/dungeon\//)
          expect(existsSync(publicFile(url))).toBe(true)
          expect(pngSize(publicFile(url))).toEqual([asset.width * 32, asset.height * 32])
        }
      }
    }
  })

  it('is added to built-in libraries without duplicating or restoring deletions', () => {
    const merged = addBuiltInFurniture([])
    expect(merged.some(asset => asset.id === 'lira_pack_dungeon_torch_v1')).toBe(true)
    expect(merged.some(asset => asset.id === 'lira_floor_dungeon_stone_v1')).toBe(true)
    expect(merged.some(asset => asset.id === 'lira_wall_dungeon_brick_v1')).toBe(true)

    const chest = assets.find(asset => asset.id === 'lira_pack_dungeon_chest_v1')!
    const edited = { ...chest, name: 'Meu baú' }
    const libraries = addBuiltInFurniture([edited], ['lira_pack_dungeon_torch_v1'])
    expect(libraries.find(asset => asset.id === edited.id)).toBe(edited)
    expect(libraries.some(asset => asset.id === 'lira_pack_dungeon_torch_v1')).toBe(false)
    expect(addBuiltInFurniture(libraries, ['lira_pack_dungeon_torch_v1'])).toBe(libraries)
  })

  it('upgrades legacy 16px cached frames while preserving user metadata and directional creatures', () => {
    const torch = assets.find(asset => asset.id === 'lira_pack_dungeon_torch_v1')!
    const oldFrame = () => spriteFrame('old-library.png', 0, 0, 16, 16)
    const legacyTorch = {
      ...torch,
      name: 'Minha tocha',
      pixelWidth: 16,
      pixelHeight: 16,
      frames: [oldFrame()],
      thumbnail: oldFrame(),
      light: { ...torch.light!, radius: 999 },
    }
    const monster = assets.find(asset => asset.id === 'lira_pack_dungeon_vampire_v2')!
    const directionalMonster = {
      ...monster,
      directionalFrames: { down: [oldFrame()], left: [oldFrame()], up: [oldFrame()], right: [oldFrame()] },
    }

    const [upgradedTorch, unchangedMonster] = upgradeLegacyDungeonPackFrames([legacyTorch, directionalMonster], './')
    expect(upgradedTorch).toMatchObject({
      name: 'Minha tocha',
      pixelWidth: 32,
      pixelHeight: 32,
      frames: torch.frames,
      thumbnail: torch.thumbnail,
      light: { radius: 999 },
    })
    expect(unchangedMonster).toBe(directionalMonster)
    expect(upgradeLegacyDungeonPackFrames([upgradedTorch, unchangedMonster], './')).toEqual([upgradedTorch, unchangedMonster])
  })
})
