import type { CustomAsset, FurnitureLightConfig } from '../types/customAsset'
import { readSpriteFrame, spriteFrame } from './spriteFrame'

const CREATED_AT = 1795000000000

function resolveAssetBase(base = import.meta.env.BASE_URL): string {
  return base === '/' && typeof window !== 'undefined' && window.location?.protocol === 'file:' ? './' : base
}

interface PropOptions {
  width: number
  height: number
  isObstacle?: boolean
  isTabletopDecoration?: boolean
  seatGrid?: boolean[][]
  collisionGrid?: boolean[][]
  frameRateMs?: number
  light?: FurnitureLightConfig
  iconColor: string
}

/**
 * Built-in Dungeon floors, walls and props sliced from
 * `public/assets/packs/dungeon/tileset_2x.png` (a nearest-neighbour 2x bake of
 * the 16px `dungeon.png`), plus the animated frames under
 * `public/assets/packs/dungeon/{torch,chest,mini_chest,box_*,mini_box_*,flag}`
 * and the idle undead creatures under `public/assets/packs/dungeon/monsters`.
 * Every frame is baked at the final 32px map scale so one 16px source tile
 * fills exactly one 32px Lira tile.
 */
export function createDungeonPackAssets(base = import.meta.env.BASE_URL): CustomAsset[] {
  const assetBase = resolveAssetBase(base)
  const sprites = `${assetBase}assets/packs/dungeon`
  const sheet = `${sprites}/tileset_2x.png`

  const tile = (col: number, row: number, width = 1, height = 1): string =>
    spriteFrame(sheet, col * 32, row * 32, width * 32, height * 32)

  const animation = (folder: string, count: number, prefix: string): string[] =>
    Array.from({ length: count }, (_, index) => `${sprites}/${folder}/${prefix}${index + 1}.png`)

  const floorAsset = (id: string, name: string, col: number, row: number, iconColor: string): CustomAsset => {
    const frame = tile(col, row)
    return {
      id, name, type: 'floor', category: 'Dungeon',
      width: 1, height: 1, isObstacle: false,
      frames: [frame], thumbnail: frame, iconColor, createdAt: CREATED_AT,
    }
  }

  const wallAsset = (id: string, name: string, url: string, iconColor: string): CustomAsset => ({
    id, name, type: 'wall', category: 'Dungeon',
    width: 1, height: 1, isObstacle: true,
    frames: [url], thumbnail: url, iconColor, createdAt: CREATED_AT,
  })

  const propAsset = (id: string, name: string, frames: string[], opts: PropOptions): CustomAsset => ({
    id, name, type: 'furniture', category: 'Dungeon',
    width: opts.width, height: opts.height,
    pixelWidth: opts.width * 32, pixelHeight: opts.height * 32,
    isObstacle: opts.isObstacle ?? true,
    ...(opts.isTabletopDecoration ? { isTabletopDecoration: true } : {}),
    ...(opts.seatGrid ? { seatGrid: opts.seatGrid } : {}),
    ...(opts.collisionGrid ? { collisionGrid: opts.collisionGrid } : {}),
    ...(opts.frameRateMs ? { frameRateMs: opts.frameRateMs } : {}),
    ...(opts.light ? { light: opts.light } : {}),
    frames, thumbnail: frames[0], iconColor: opts.iconColor, createdAt: CREATED_AT,
  })

  // Rects stay authored in the original 16px tileset coordinates; the 2x sheet
  // and the doubled crop make every frame land at its final 32px-per-tile size.
  const sheetProp = (
    id: string,
    name: string,
    rect: readonly [number, number, number, number],
    opts: PropOptions
  ): CustomAsset =>
    propAsset(id, name, [spriteFrame(sheet, rect[0] * 2, rect[1] * 2, rect[2] * 2, rect[3] * 2)], opts)

  const fireLight = (color: string, radius: number, intensity: number): FurnitureLightConfig =>
    ({ enabled: true, color, radius, intensity, flicker: true })

  const floors: CustomAsset[] = [
    floorAsset('lira_floor_dungeon_stone_v1', 'Pedra da Dungeon', 1, 1, '#6b3f63'),
    floorAsset('lira_floor_dungeon_stone_worn_v1', 'Pedra Gasta da Dungeon', 1, 3, '#5b3654'),
    floorAsset('lira_floor_dungeon_stone_cracked_v1', 'Pedra Rachada da Dungeon', 2, 2, '#4c2f47'),
    floorAsset('lira_floor_dungeon_stone_old_v1', 'Pedra Antiga da Dungeon', 7, 2, '#57324f'),
    floorAsset('lira_floor_dungeon_stone_marks_v1', 'Pedra Marcada da Dungeon', 3, 7, '#633a5b'),
  ]

  const walls: CustomAsset[] = [
    wallAsset('lira_wall_dungeon_brick_v1', 'Parede de Tijolos da Dungeon', `${sprites}/wall_brick.png`, '#8a5a4a'),
    wallAsset('lira_wall_dungeon_brick_alt_v1', 'Parede de Tijolos Antiga', `${sprites}/wall_brick_alt.png`, '#7a4d40'),
  ]

  const animatedProps: CustomAsset[] = [
    propAsset('lira_pack_dungeon_torch_v1', 'Tocha da Dungeon', animation('torch', 4, 'torch_'), {
      width: 1, height: 1, frameRateMs: 130, iconColor: '#f97316',
      light: fireLight('#ff9d4d', 165, 0.92),
    }),
    propAsset('lira_pack_dungeon_torch_side_v1', 'Tocha Inclinada', animation('torch', 4, 'side_torch_'), {
      width: 1, height: 1, frameRateMs: 130, iconColor: '#fb923c',
      light: fireLight('#ff9d4d', 145, 0.88),
    }),
    propAsset('lira_pack_dungeon_candelabra_v1', 'Candelabro da Dungeon', animation('torch', 4, 'candlestick_1_'), {
      width: 1, height: 1, frameRateMs: 150, iconColor: '#fbbf24',
      light: fireLight('#ffd166', 125, 0.8),
    }),
    propAsset('lira_pack_dungeon_candlestick_v1', 'Castiçal da Dungeon', animation('torch', 4, 'candlestick_2_'), {
      width: 1, height: 1, frameRateMs: 150, iconColor: '#fcd34d',
      light: fireLight('#ffd166', 105, 0.72),
    }),
    propAsset('lira_pack_dungeon_chest_v1', 'Baú da Dungeon', animation('chest', 4, 'chest_'), {
      width: 1, height: 1, frameRateMs: 220, iconColor: '#b45309',
    }),
    propAsset('lira_pack_dungeon_chest_open_v1', 'Baú da Dungeon Aberto', animation('chest', 4, 'chest_open_'), {
      width: 1, height: 1, frameRateMs: 180, iconColor: '#fbbf24',
      light: fireLight('#ffd166', 90, 0.55),
    }),
    propAsset('lira_pack_dungeon_mini_chest_v1', 'Baú Pequeno da Dungeon', animation('mini_chest', 4, 'mini_chest_'), {
      width: 1, height: 1, frameRateMs: 240, iconColor: '#a16207',
    }),
    propAsset('lira_pack_dungeon_mini_chest_open_v1', 'Baú Pequeno Aberto', animation('mini_chest', 4, 'mini_chest_open_'), {
      width: 1, height: 1, frameRateMs: 200, iconColor: '#facc15',
      light: fireLight('#ffd166', 80, 0.5),
    }),
    propAsset('lira_pack_dungeon_box_v1', 'Caixote da Dungeon', animation('box_1', 4, 'box_1_'), {
      width: 1, height: 1, frameRateMs: 260, iconColor: '#92400e',
    }),
    propAsset('lira_pack_dungeon_box_alt_v1', 'Caixote Reforçado', animation('box_2', 4, 'box_2_'), {
      width: 1, height: 1, frameRateMs: 260, iconColor: '#78350f',
    }),
    propAsset('lira_pack_dungeon_mini_box_v1', 'Caixote Pequeno', animation('mini_box_1', 4, 'mini_box_1_'), {
      width: 1, height: 1, frameRateMs: 280, iconColor: '#a16207',
    }),
    propAsset('lira_pack_dungeon_mini_box_alt_v1', 'Caixote Pequeno Reforçado', animation('mini_box_2', 4, 'mini_box_2_'), {
      width: 1, height: 1, frameRateMs: 280, iconColor: '#854d0e',
    }),
    propAsset('lira_pack_dungeon_flag_v1', 'Estandarte Tremulante', animation('flag', 4, 'flag_'), {
      width: 1, height: 1, isObstacle: false, frameRateMs: 200, iconColor: '#dc2626',
    }),
  ]

  // Idle creature animations shipped with the pack. They are placed as
  // animated furniture so dungeon scenes can include living (or undead) set dressing.
  const creatureProps: CustomAsset[] = [
    propAsset('lira_pack_dungeon_skeleton_reaper_v1', 'Esqueleto Ceifador', animation('monsters/skeleton1/v1', 4, 'skeleton_v1_'), {
      width: 1, height: 1, frameRateMs: 220, iconColor: '#e7e5e4',
    }),
    propAsset('lira_pack_dungeon_skeleton_reaper_v2', 'Esqueleto Ceifador Sombrio', animation('monsters/skeleton1/v2', 4, 'skeleton_v2_'), {
      width: 1, height: 1, frameRateMs: 220, iconColor: '#d6d3d1',
    }),
    propAsset('lira_pack_dungeon_skeleton_warrior_v1', 'Esqueleto Guerreiro', animation('monsters/skeleton2/v1', 4, 'skeleton2_v1_'), {
      width: 1, height: 1, frameRateMs: 220, iconColor: '#d6d3d1',
    }),
    propAsset('lira_pack_dungeon_skeleton_warrior_v2', 'Esqueleto Guerreiro Sombrio', animation('monsters/skeleton2/v2', 4, 'skeleton2_v2_'), {
      width: 1, height: 1, frameRateMs: 220, iconColor: '#a8a29e',
    }),
    propAsset('lira_pack_dungeon_spectral_skull_v1', 'Crânio Espectral', animation('monsters/skull/v1', 4, 'skull_v1_'), {
      width: 1, height: 1, frameRateMs: 180, iconColor: '#7dd3fc',
      light: { enabled: true, color: '#7dd3fc', radius: 85, intensity: 0.5 },
    }),
    propAsset('lira_pack_dungeon_spectral_skull_v2', 'Crânio Espectral Sombrio', animation('monsters/skull/v2', 4, 'skull_v2_'), {
      width: 1, height: 1, frameRateMs: 180, iconColor: '#38bdf8',
      light: { enabled: true, color: '#38bdf8', radius: 80, intensity: 0.45 },
    }),
    propAsset('lira_pack_dungeon_vampire_v1', 'Vampiro', animation('monsters/vampire/v1', 4, 'vampire_v1_'), {
      width: 1, height: 1, frameRateMs: 240, iconColor: '#4ade80',
    }),
    propAsset('lira_pack_dungeon_vampire_v2', 'Vampiro Sombrio', animation('monsters/vampire/v2', 4, 'vampire_v2_'), {
      width: 1, height: 1, frameRateMs: 240, iconColor: '#22c55e',
    }),
    propAsset('lira_pack_dungeon_priest_v1', 'Sacerdote Esqueleto', animation('monsters/priest1/v1', 4, 'priest1_v1_'), {
      width: 1, height: 1, frameRateMs: 260, iconColor: '#cbd5e1',
    }),
    propAsset('lira_pack_dungeon_priest_v2', 'Sacerdote Esqueleto Sombrio', animation('monsters/priest1/v2', 4, 'priest1_v2_'), {
      width: 1, height: 1, frameRateMs: 260, iconColor: '#94a3b8',
    }),
    propAsset('lira_pack_dungeon_priest_sage_v1', 'Sacerdote Sábio', animation('monsters/priest2/v1', 4, 'priest2_v1_'), {
      width: 1, height: 1, frameRateMs: 260, iconColor: '#e2e8f0',
    }),
    propAsset('lira_pack_dungeon_priest_sage_v2', 'Sacerdote Sábio Sombrio', animation('monsters/priest2/v2', 4, 'priest2_v2_'), {
      width: 1, height: 1, frameRateMs: 260, iconColor: '#a8a29e',
    }),
    propAsset('lira_pack_dungeon_priest_reaper_v1', 'Sacerdote Ceifador', animation('monsters/priest3/v1', 4, 'priest3_v1_'), {
      width: 1, height: 1, frameRateMs: 260, iconColor: '#f1f5f9',
    }),
    propAsset('lira_pack_dungeon_priest_reaper_v2', 'Sacerdote Ceifador Sombrio', animation('monsters/priest3/v2', 4, 'priest3_v2_'), {
      width: 1, height: 1, frameRateMs: 260, iconColor: '#cbd5e1',
    }),
  ]

  const staticProps: CustomAsset[] = [
    sheetProp('lira_pack_dungeon_double_door_v1', 'Porta Dupla da Dungeon', [96, 48, 32, 16], {
      width: 2, height: 1, iconColor: '#92400e',
      collisionGrid: [[true, true]],
    }),
    propAsset('lira_pack_dungeon_ladder_v1', 'Escada de Madeira', [`${sprites}/ladder.png`], {
      width: 1, height: 2, isObstacle: false, iconColor: '#b45309',
    }),
    sheetProp('lira_pack_dungeon_beam_v1', 'Viga de Madeira', [96, 64, 16, 32], {
      width: 1, height: 2, iconColor: '#78350f',
    }),
    sheetProp('lira_pack_dungeon_gate_v1', 'Pórtico de Madeira', [112, 64, 32, 32], {
      width: 2, height: 2, iconColor: '#92400e',
    }),
    sheetProp('lira_pack_dungeon_banner_v1', 'Estandarte da Dungeon', [64, 112, 16, 16], {
      width: 1, height: 1, isObstacle: false, iconColor: '#e11d48',
    }),
    sheetProp('lira_pack_dungeon_spider_web_v1', 'Teia de Aranha', [64, 96, 16, 16], {
      width: 1, height: 1, isObstacle: false, iconColor: '#e5e7eb',
    }),
    sheetProp('lira_pack_dungeon_broken_wood_v1', 'Fragmento de Madeira', [80, 96, 16, 16], {
      width: 1, height: 1, isObstacle: false, iconColor: '#a16207',
    }),
    sheetProp('lira_pack_dungeon_crossed_bones_v1', 'Ossos Cruzados', [128, 96, 16, 16], {
      width: 1, height: 1, isObstacle: false, iconColor: '#d6d3d1',
    }),
    sheetProp('lira_pack_dungeon_skull_v1', 'Crânio', [112, 112, 16, 16], {
      width: 1, height: 1, isObstacle: false, iconColor: '#e7e5e4',
    }),
    sheetProp('lira_pack_dungeon_key_v1', 'Chave Antiga', [80, 112, 16, 16], {
      width: 1, height: 1, isObstacle: false, iconColor: '#94a3b8',
    }),
    sheetProp('lira_pack_dungeon_key_tag_v1', 'Chave com Corda', [96, 112, 16, 16], {
      width: 1, height: 1, isObstacle: false, iconColor: '#cbd5e1',
    }),
    sheetProp('lira_pack_dungeon_debris_v1', 'Entulho de Madeira', [144, 80, 16, 16], {
      width: 1, height: 1, isObstacle: false, iconColor: '#7f1d1d',
    }),
    sheetProp('lira_pack_dungeon_broken_table_v1', 'Mesa Quebrada', [144, 64, 16, 16], {
      width: 1, height: 1, iconColor: '#7c2d12',
    }),
    sheetProp('lira_pack_dungeon_stump_v1', 'Toco de Madeira', [32, 144, 16, 16], {
      width: 1, height: 1, seatGrid: [[true]], iconColor: '#a16207',
    }),
    sheetProp('lira_pack_dungeon_pedestal_v1', 'Pedestal de Pedra', [64, 144, 16, 16], {
      width: 1, height: 1, iconColor: '#94a3b8',
    }),
    sheetProp('lira_pack_dungeon_pedestal_alt_v1', 'Pedestal de Pedra Vazio', [96, 144, 16, 16], {
      width: 1, height: 1, iconColor: '#cbd5e1',
    }),
    sheetProp('lira_pack_dungeon_crate_iron_v1', 'Caixote com Ferro', [32, 128, 16, 16], {
      width: 1, height: 1, iconColor: '#78716c',
    }),
    sheetProp('lira_pack_dungeon_chest_wood_v1', 'Baú de Madeira', [0, 128, 16, 16], {
      width: 1, height: 1, iconColor: '#b45309',
    }),
    sheetProp('lira_pack_dungeon_chest_silver_v1', 'Baú de Prata', [16, 128, 16, 16], {
      width: 1, height: 1, iconColor: '#cbd5e1',
    }),
    sheetProp('lira_pack_dungeon_chest_old_v1', 'Baú Antigo', [48, 128, 16, 16], {
      width: 1, height: 1, iconColor: '#78350f',
    }),
    sheetProp('lira_pack_dungeon_chest_open_wood_v1', 'Baú de Madeira Aberto', [64, 128, 16, 16], {
      width: 1, height: 1, iconColor: '#d97706',
    }),
    sheetProp('lira_pack_dungeon_chest_open_stone_v1', 'Baú de Pedra Aberto', [80, 128, 16, 16], {
      width: 1, height: 1, iconColor: '#a8a29e',
    }),
    sheetProp('lira_pack_dungeon_iron_crate_v1', 'Caixote Blindado', [128, 48, 16, 16], {
      width: 1, height: 1, iconColor: '#64748b',
    }),
  ]

  return [...floors, ...walls, ...animatedProps, ...creatureProps, ...staticProps]
}

/**
 * Local libraries created before the 2x bake still hold 16px crops with the
 * old per-tile pixel size. Replace just those frames, keeping names, lights,
 * collision and deliberately larger user sizes intact. Directional creature
 * frames (already exported at 32px) are never touched.
 */
export function upgradeLegacyDungeonPackFrames(assets: CustomAsset[], base = import.meta.env.BASE_URL): CustomAsset[] {
  const current = new Map(createDungeonPackAssets(base).map(asset => [asset.id, asset]))
  let changed = false
  const upgraded = assets.map(asset => {
    if (asset.type !== 'furniture' || asset.directionalFrames) return asset
    const replacement = current.get(asset.id)
    if (!replacement || replacement.directionalFrames) return asset
    const legacy = asset.frames?.[0] ? readSpriteFrame(asset.frames[0]) : null
    if (!legacy) return asset
    const targetWidth = asset.width * 32
    const targetHeight = asset.height * 32
    if (legacy.width >= targetWidth && legacy.height >= targetHeight) return asset
    changed = true
    return {
      ...asset,
      pixelWidth: Math.max(asset.pixelWidth || 0, targetWidth),
      pixelHeight: Math.max(asset.pixelHeight || 0, targetHeight),
      frames: replacement.frames,
      thumbnail: replacement.thumbnail,
    }
  })
  return changed ? upgraded : assets
}
