import type { CustomAsset } from '../types/customAsset'
import type { FloorType, HouseInteriorSpace } from '../types/map'
import { readSpriteFrame, spriteFrame } from './spriteFrame'

// AxulArt Basic Top-down Interior. One Lira tile corresponds to 8 atlas pixels.
// The last rows contain modular variants assembled from the individual pieces.
const scale = 4 // Nearest-neighbor atlas at the native 32px map scale.
const pieces = {
  trim: ['Moldura clara', 96, 120, 2, 1, 'floor'],
  edge: ['Rodapé violeta', 112, 120, 2, 1, 'floor'],
  parquet: ['Tacos diagonais', 32, 144, 2, 2, 'floor'],
  wood: ['Tábuas claras', 48, 144, 2, 2, 'floor'],
  blue: ['Xadrez azul', 112, 160, 2, 2, 'floor'],
  white: ['Cerâmica branca', 0, 144, 2, 2, 'floor'],
  pink: ['Xadrez rosa', 128, 160, 2, 2, 'floor'],
  gold: ['Xadrez damasco', 144, 160, 2, 2, 'floor'],
  limePanel: ['Painel verde', 112, 128, 2, 2],
  woodPanel: ['Painel de madeira', 32, 128, 2, 2],
  bluePanel: ['Painel azul', 64, 128, 2, 2],
  whitePanel: ['Painel lilás', 0, 128, 2, 2],
  pinkPanel: ['Painel rosa', 80, 128, 2, 2],
  goldPanel: ['Painel damasco', 96, 128, 2, 2],
  window: ['Janela alta', 64, 112, 2, 2, 'decor'],
  vent: ['Janela baixa', 80, 112, 2, 2, 'decor'],
  door: ['Porta de madeira', 16, 112, 2, 2, 'decor'],
  whiteDoor: ['Porta branca', 0, 112, 2, 2, 'decor'],
  light: ['Portal iluminado', 48, 112, 2, 2, 'decor'],
  clock: ['Relógio', 176, 80, 2, 2, 'decor'],
  picture: ['Quadro floral', 176, 48, 2, 2, 'decor'],
  sign: ['Placa', 176, 64, 2, 2, 'decor'],
  sink: ['Pia', 48, 16, 2, 3],
  stove: ['Fogão', 64, 16, 2, 3],
  counter: ['Bancada', 48, 160, 2, 4],
  left: ['Cadeira à esquerda', 112, 192, 2, 2, 'seat'],
  side: ['Cadeira lateral', 48, 64, 2, 2, 'seat'],
  stool: ['Banquinho', 64, 80, 2, 2, 'seat'],
  chair: ['Cadeira', 48, 48, 2, 2, 'seat'],
  back: ['Cadeira de costas', 64, 64, 2, 2, 'seat'],
  gamer: ['Poltrona', 64, 48, 2, 2, 'seat'],
  plant: ['Samambaia', 112, 48, 2, 2],
  tree: ['Palmeira', 112, 64, 2, 4],
  flowers: ['Floreira', 128, 80, 2, 2],
  pot: ['Vaso', 128, 72, 2, 1],
  shelf: ['Estante estreita', 0, 160, 2, 4],
  books: ['Biblioteca', 16, 160, 4, 4],
  desk: ['Escrivaninha', 64, 160, 2, 1],
  endDesk: ['Mesa lateral', 32, 48, 2, 1],
  wideDesk: ['Rack', 80, 160, 4, 1],
  monitor: ['Monitor', 96, 192, 2, 2, 'decor'],
  tv: ['Televisão', 144, 56, 4, 3, 'decor'],
  book: ['Livro aberto', 160, 88, 2, 1, 'decor'],
  bed: ['Cama de solteiro', 112, 16, 2, 3],
  rug: ['Tapete verde', 160, 160, 4, 4, 'rug'],
  lowerBox: ['Caixa fechada', 80, 192, 2, 2],
  box: ['Caixa', 136, 16, 2, 2],
  boxes: ['Caixas empilhadas', 128, 16, 4, 3],
  table: ['Mesa de vidro', 80, 168, 4, 2],
} as const

type Piece = keyof typeof pieces
type Placement = [Piece, number, number]
interface RoomPreset {
  id: string
  name: string
  floor: Piece
  panel: Piece
  items: Placement[]
}

export const roomPresets: RoomPreset[] = [
  { id: 'kitchen', name: 'Cozinha', floor: 'parquet', panel: 'limePanel', items: [
    ['window', 0, 1], ['door', 2, 1], ['sink', 4, 1], ['stove', 6, 1],
    ['counter', 0, 4], ['side', 2, 5], ['stool', 0, 7], ['plant', 6, 7],
  ] },
  { id: 'bedroom', name: 'Quarto', floor: 'wood', panel: 'woodPanel', items: [
    ['rug', 0, 3], ['shelf', 0, 0], ['desk', 2, 3], ['monitor', 2, 1], ['door', 4, 1],
    ['vent', 6, 1], ['gamer', 2, 3], ['bed', 6, 5],
  ] },
  { id: 'lounge', name: 'Sala de TV', floor: 'blue', panel: 'bluePanel', items: [
    ['box', 0, 1], ['lowerBox', 0, 2], ['wideDesk', 2, 3], ['tv', 2, 0], ['clock', 6, 1],
    ['gamer', 4, 3], ['stool', 2, 5], ['boxes', 4, 5], ['pot', 0, 8],
  ] },
  { id: 'office', name: 'Escritório', floor: 'white', panel: 'whitePanel', items: [
    ['books', 0, 0], ['whiteDoor', 4, 1], ['clock', 6, 1], ['box', 0, 6],
    ['desk', 4, 7], ['book', 4, 6], ['endDesk', 6, 7], ['monitor', 6, 5], ['side', 6, 7],
  ] },
  { id: 'dining', name: 'Sala de jantar', floor: 'pink', panel: 'pinkPanel', items: [
    ['vent', 0, 1], ['vent', 4, 1], ['picture', 6, 1], ['back', 2, 3], ['back', 4, 3],
    ['table', 2, 4], ['flowers', 0, 7], ['flowers', 4, 7], ['flowers', 6, 7],
  ] },
  { id: 'garden', name: 'Jardim', floor: 'gold', panel: 'goldPanel', items: [
    ['window', 0, 1], ['sign', 2, 1], ['light', 4, 1], ['window', 6, 1],
    ['tree', 0, 5], ['chair', 2, 7], ['chair', 4, 7], ['tree', 6, 5],
  ] },
]

export const roomWidth = 8
export const roomHeight = 12
const assetId = (key: Piece) => `lira_axulart_${key}_v1`
export const roomSheet = (base = import.meta.env.BASE_URL) =>
  (base === '/' && typeof window !== 'undefined' && window.location?.protocol === 'file:' ? './' : base) + 'assets/packs/axulart.png'

export function createRoomAssets(base = import.meta.env.BASE_URL): CustomAsset[] {
  return (Object.keys(pieces) as Piece[]).map(key => {
    const [name, x, y, width, height, kind] = pieces[key]
    const frame = spriteFrame(roomSheet(base), x * scale, y * scale, width * 32, height * 32)
    return {
      id: assetId(key), name, width, height, category: 'pokemon',
      pixelWidth: width * 32, pixelHeight: height * 32,
      type: kind === 'floor' ? 'floor' : 'furniture',
      isObstacle: !kind || kind === 'seat',
      ...(kind === 'seat' && {
        seatGrid: key === 'back' ? [[true, false], [false, false]] : [[false, false], [true, false]],
      }),
      // The front-facing chairs share a row with planters. Keep a walkable aisle beside each seat.
      ...(key === 'chair' && { collisionGrid: [[true, false], [true, false]] }),
      ...(kind === 'rug' && { isFloorRug: true }),
      frames: [frame], thumbnail: frame, createdAt: 1793000000000,
    }
  })
}

function placements(room: RoomPreset): Placement[] {
  return [[room.panel, 0, 1], [room.panel, 2, 1], [room.panel, 4, 1], [room.panel, 6, 1], ...room.items]
}

function floorAt(room: RoomPreset, y: number): Piece {
  if (room.id === 'dining' && (y === 7 || y === 8)) return 'white'
  return y === 0 ? 'trim' : y === roomHeight - 1 ? 'edge' : room.floor
}

export function furnishRoom(interior: HouseInteriorSpace, room: RoomPreset): HouseInteriorSpace {
  const floors = Array.from({ length: roomHeight }, (_, y) =>
    Array<FloorType>(roomWidth).fill(assetId(floorAt(room, y)) as FloorType))
  return {
    ...interior, floors, defaultFloor: assetId(room.floor) as FloorType,
    furniture: placements(room).map(([key, x, y], index) => ({
      id: `${interior.houseId}-${room.id}-${index}`, defId: assetId(key), x, y,
    })),
  }
}

export function roomPreview(room: RoomPreset) {
  const layers: Placement[] = []
  for (let y = 0; y < roomHeight; y += pieces[floorAt(room, y)][4]) {
    for (let x = 0; x < roomWidth; x += 2) layers.push([floorAt(room, y), x, y])
  }
  return [...layers, ...placements(room)].map(([key, left, top]) => {
    const [, x, y, width, height] = pieces[key]
    return { x: x * scale, y: y * scale, width: width * 32, height: height * 32, left: left * 32, top: top * 32 }
  })
}

export const oldRoomCategory = 'Quartos · AxulArt'

// A saved catalog wins over the bundled sheet. Upgrade its original 8px cuts
// without replacing custom artwork, names, or user-defined categories.
export function upgradeRoomAssets(assets: CustomAsset[], base = import.meta.env.BASE_URL): CustomAsset[] {
  const defaults = new Map(createRoomAssets(base).map(asset => [asset.id, asset]))
  let changed = false
  const result = assets.map(asset => {
    const current = defaults.get(asset.id)
    if (!current || asset.type !== current.type) return asset
    const category = asset.category === oldRoomCategory ? current.category : asset.category
    const frame = asset.frames?.length === 1 && !asset.directionalFrames ? readSpriteFrame(asset.frames[0]) : null
    const legacy = frame && frame.width === current.width * 8 && frame.height === current.height * 8
    if (!legacy && category === asset.category) return asset
    changed = true
    if (!legacy) return { ...asset, category }
    return {
      ...asset, category, frames: current.frames, thumbnail: current.thumbnail,
      pixelWidth: Math.max(asset.pixelWidth ?? 0, asset.width * 32),
      pixelHeight: Math.max(asset.pixelHeight ?? 0, asset.height * 32),
      ...(current.collisionGrid && !asset.collisionGrid && { collisionGrid: current.collisionGrid }),
    }
  })
  return changed ? result : assets
}
