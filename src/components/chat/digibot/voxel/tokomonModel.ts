import { createRoundVoxelRig } from './koromonModel'
import { VoxelGrid } from './voxelBuilder'
import { ellipsoid } from './voxelSculpt'

// Tokomon desenhado em grade 2x mais fina (voxel 0,0625), fiel à folha de
// referência oficial (frente/lado/costas + boca aberta): corpo redondo
// rosa-pálido, focinho saliente, olhos de conta pretos, bochechas rosadas,
// sorriso com fileiras de dentinhos e apêndices longos em fita zigue-zague.
const PALETTE = {
  body: '#FBDCE6',
  bodyLight: '#FFF3F6',
  bodyShade: '#F2BFD2',
  foot: '#F4B8CC',
  innerEar: '#F8CDDC',
  blush: '#F7B1C8',
  eye: '#1B1216',
  white: '#FFFFFF',
  mouth: '#A62B52',
  tongue: '#E85D8A',
  tooth: '#FFFDF4',
} as const

/** z da superfície frontal do corpo (elipsoides principais + focinho) em (x, y). */
function bodyFrontZ(x: number, y: number): number {
  const main = -1 + 9.5 * Math.sqrt(Math.max(0, 1 - (x / 10) ** 2 - ((y - 9) / 9) ** 2))
  const cheek = 8.5 * Math.sqrt(Math.max(0, 1 - (x / 9.5) ** 2 - ((y - 6) / 6.5) ** 2))
  const muzzle = 7.5 + 3.4 * Math.sqrt(Math.max(0, 1 - (x / 4.6) ** 2 - ((y - 7.5) / 3) ** 2))
  return Math.round(Math.max(main, cheek, muzzle))
}

function buildTokomonBody(): VoxelGrid {
  const g = new VoxelGrid()
  // Corpo redondo e macio, mais largo embaixo (silhueta da folha)
  ellipsoid(g, [0, 9, -1], [10, 9, 9.5], PALETTE.body)
  ellipsoid(g, [0, 6, 0], [9.5, 6.5, 8.5], PALETTE.body)
  ellipsoid(g, [0, 2, -0.5], [8, 2.5, 7], PALETTE.bodyShade)
  // Focinho saliente no centro do rosto
  ellipsoid(g, [0, 7.5, 7.5], [4.6, 3, 3.4], PALETTE.body)
  // Patinhas curtas (4, como nas vistas da folha)
  for (const side of [-1, 1] as const) {
    ellipsoid(g, [side * 5.5, 1.2, 4], [2, 1.6, 2.6], PALETTE.foot)
    ellipsoid(g, [side * 5.5, 1.2, -4.5], [2, 1.6, 2.6], PALETTE.foot)
  }

  for (const side of [-1, 1] as const) {
    // Olho de conta preto, grande e redondo, com brilho branco
    const cx = side * 5.2
    for (let y = 10; y <= 15; y++) {
      for (let x = Math.round(cx - 3); x <= Math.round(cx + 3); x++) {
        if (((x - cx) / 2.6) ** 2 + ((y - 12.5) / 2.9) ** 2 <= 1) {
          const z = bodyFrontZ(x, y)
          g.set(x, y, z, PALETTE.eye)
          g.set(x, y, z - 1, PALETTE.eye)
        }
      }
    }
    g.set(Math.round(cx) - side, 14, bodyFrontZ(Math.round(cx) - side, 14), PALETTE.white)
    // Bochecha rosada circular
    const bx = side * 7
    for (let y = 6; y <= 10; y++) {
      for (let x = Math.round(bx - 2); x <= Math.round(bx + 2); x++) {
        if (Math.abs(x) <= 8 && ((x - bx) / 1.5) ** 2 + ((y - 8) / 1.2) ** 2 <= 1) {
          g.set(x, y, bodyFrontZ(x, y), PALETTE.blush)
        }
      }
    }
  }

  // Sorriso largo sob o focinho, com dentinhos superiores pontudos
  // (a boca cheia de dentes é a marca do Tokomon; fileira inferior na mandíbula)
  for (let x = -5; x <= 5; x++) {
    const arcY = 5 + Math.round(2 * (x / 5) ** 2)
    g.set(x, arcY + 1, bodyFrontZ(x, arcY + 1), PALETTE.mouth)
    g.set(x, arcY, bodyFrontZ(x, arcY), PALETTE.tooth)
    g.set(
      x,
      arcY - 1,
      bodyFrontZ(x, arcY - 1),
      Math.abs(x) <= 5 && x % 2 !== 0 ? PALETTE.tooth : PALETTE.mouth
    )
  }

  return g
}

function buildTokomonLowerJaw(): VoxelGrid {
  const g = new VoxelGrid()
  // Queixo arredondado sob a boca (coordenadas 2x; âncora do rig inalterada)
  ellipsoid(g, [0, -2.5, 1], [6, 2, 3.2], PALETTE.body)
  ellipsoid(g, [0, -3.5, 1.5], [4.5, 1.2, 2.6], PALETTE.bodyShade)
  // Língua e fileira de dentinhos inferiores, visíveis ao abrir a boca
  g.box(-3, -1, -2, 3, -1, 0, PALETTE.tongue)
  for (let x = -4; x <= 4; x += 2) {
    g.set(x, 0, 0, PALETTE.tooth)
  }
  return g
}

function buildAppendage(side: 1 | -1): VoxelGrid {
  const g = new VoxelGrid()
  // Apêndice longo em fita fina com dobras em zigue-zague, varrendo para
  // cima e para fora (vistas frontal/lateral da folha); face interna rosa.
  const path: Array<[number, number, number, number]> = [
    // x, y, z, meia-largura da fita
    [0, -2, 0, 1.4],
    [side * 1, 1, -0.5, 1.4],
    [side * 2, 4, -1, 1.3],
    [side * 4.5, 6, -1.5, 1],
    [side * 3.5, 9, -2, 0.9],
    [side * 6, 11, -2.5, 0.8],
    [side * 9, 12, -3, 0.6],
    [side * 11, 14, -3, 0],
  ]
  for (let i = 0; i < path.length - 1; i++) {
    const [x0, y0, z0, w0] = path[i]
    const [x1, y1, z1, w1] = path[i + 1]
    const steps = Math.max(2, Math.ceil(2 * Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0))))
    for (let sIdx = 0; sIdx <= steps; sIdx++) {
      const t = sIdx / steps
      const x = x0 + (x1 - x0) * t
      const y = y0 + (y1 - y0) * t
      const z = Math.round(z0 + (z1 - z0) * t)
      const w = w0 + (w1 - w0) * t
      const dx = x1 - x0
      const dy = y1 - y0
      const len = Math.hypot(dx, dy) || 1
      const nx = -dy / len
      const ny = dx / len
      for (let o = -w; o <= w; o += 0.5) {
        const vx = Math.round(x + nx * o)
        const vy = Math.round(y + ny * o)
        const inner = Math.abs(o) < 0.6
        g.set(vx, vy, z, inner ? PALETTE.innerEar : PALETTE.bodyLight)
        g.set(vx, vy, z - 1, PALETTE.body)
      }
    }
  }
  return g
}

export function createTokomonVoxelRig() {
  return createRoundVoxelRig({
    body: buildTokomonBody(),
    jaw: buildTokomonLowerJaw(),
    jawName: 'toothed-jaw',
    ears: buildAppendage,
    voxelSize: 0.0625,
    groundLift: -0.03125,
    bubbleColors: ['#FFF5FF', '#E2A5E4', '#A067B6'],
    bubbleTravel: 8,
  })
}
