import { createRoundVoxelRig } from './koromonModel'
import { VoxelGrid } from './voxelBuilder'
import { ellipsoid } from './voxelSculpt'

// Tsunomon desenhado em grade 2x mais fina (voxel 0.0625), como o Koromon,
// a partir da folha de referência composta do Adventure (frente/lado/costas):
// corpo em domo de pelagem laranja felpuda, máscara facial creme com bico
// central entre os olhos, olhos âmbar com canto externo pontudo, boquinha
// em "ω" e um único chifre-lâmina alto cinza-ardósia curvado para trás.
const PALETTE = {
  fur: '#F59A3C',
  furLight: '#F7AC54',
  furDark: '#E07F2E',
  furDeep: '#C96A24',
  face: '#FDEBD2',
  faceShade: '#F3D3AC',
  blush: '#F6C79B',
  eyeAmber: '#D94F16',
  eyeAmberBright: '#F07B2D',
  eyeAmberDark: '#A83A10',
  eyeOutline: '#2B1A12',
  pupil: '#160B06',
  white: '#FFFFFF',
  mouthLine: '#A9745A',
  tongue: '#E87A7A',
  horn: '#4A5A66',
  hornDark: '#35434D',
  hornLight: '#5D6E7A',
} as const

// Corpo: união de elipsoides (domo principal + bochechas baixas largas).
const BODY_SHAPES: Array<{ c: [number, number, number]; r: [number, number, number] }> = [
  { c: [0, 8.5, -1], r: [13, 8.5, 10] },
  { c: [0, 5.5, 0], r: [13, 6.5, 9.5] },
]

function insideBody(x: number, y: number, z: number): boolean {
  return BODY_SHAPES.some(
    ({ c, r }) => ((x - c[0]) / r[0]) ** 2 + ((y - c[1]) / r[1]) ** 2 + ((z - c[2]) / r[2]) ** 2 <= 1
  )
}

/** z da superfície frontal do corpo em (x, y). */
function bodyFrontZ(x: number, y: number): number {
  let best = -Infinity
  for (const { c, r } of BODY_SHAPES) {
    const rest = 1 - ((x - c[0]) / r[0]) ** 2 - ((y - c[1]) / r[1]) ** 2
    if (rest >= 0) best = Math.max(best, c[2] + r[2] * Math.sqrt(rest))
  }
  return Math.round(best)
}

/** Máscara facial creme: elipsoide frontal com bico laranja descendo no centro. */
function insideFace(x: number, y: number, z: number): boolean {
  if (z < 0) return false
  const inMask = (x / 9.4) ** 2 + ((y - 7) / 6.4) ** 2 + ((z - 5) / 5.5) ** 2 <= 1
  if (!inMask) return false
  // bico central da pelagem entre os olhos (vista frontal da folha)
  if (y >= 10 && Math.abs(x) < (y - 9) * 0.8) return false
  return true
}

function buildTsunomonBody(): VoxelGrid {
  const g = new VoxelGrid()
  for (let x = -13; x <= 13; x++) {
    for (let y = 0; y <= 19; y++) {
      for (let z = -12; z <= 12; z++) {
        if (!insideBody(x, y, z)) continue
        let color: string
        if (insideFace(x, y, z)) {
          color = y <= 2 ? PALETTE.faceShade : PALETTE.face
        } else if (y >= 16) {
          color = PALETTE.furLight
        } else if (y <= 2 || z <= -8) {
          color = PALETTE.furDark
        } else {
          color = PALETTE.fur
        }
        g.set(x, y, z, color)
      }
    }
  }

  // Pelagem felpuda: tufos espetados ao redor das laterais/costas e na
  // borda inferior, como o contorno serrilhado da folha de referência.
  for (let i = 0; i < 44; i++) {
    const angle = (i / 44) * Math.PI * 2
    const dirX = Math.sin(angle)
    const dirZ = Math.cos(angle)
    if (dirZ > 0.55) continue // frente é a máscara facial, sem tufos
    const y = 2 + (i % 4)
    // ponto na superfície do domo nessa direção/altura
    let r = 13
    while (r > 0 && !insideBody(Math.round(dirX * r), y, Math.round(dirZ * r - 0.5))) r -= 0.5
    const len = i % 3 === 0 ? 2 : 1
    for (let s = 1; s <= len; s++) {
      const tx = Math.round(dirX * (r + s * 0.8))
      const tz = Math.round(dirZ * (r + s * 0.8) - 0.5)
      g.set(tx, y - (s - 1), tz, PALETTE.furDark)
    }
  }

  // Olhos grandes âmbar, canto externo pontudo, íris em gradiente, pupila
  // e brilhos — detalhe do olho na folha de referência.
  for (const side of [-1, 1] as const) {
    const cx = side * 5
    const rows: Array<[number, number]> = [
      [13, 1.5],
      [12, 2.5],
      [11, 2.5],
      [10, 2.5],
      [9, 2],
      [8, 1],
    ]
    for (const [y, half] of rows) {
      for (let dx = -Math.floor(half); dx <= Math.floor(half); dx++) {
        const x = Math.round(cx + dx)
        const edge = y === 13 || (Math.abs(dx) >= half - 0.5 && dx * side > 0 && y >= 10)
        const color = edge
          ? PALETTE.eyeOutline
          : y >= 12
            ? PALETTE.eyeAmberDark
            : y >= 10
              ? PALETTE.eyeAmber
              : PALETTE.eyeAmberBright
        g.set(x, y, bodyFrontZ(x, y), color)
      }
    }
    // canto externo pontudo (flick) e pálpebra superior
    const tipX = Math.round(cx + side * 3.5)
    g.set(tipX, 12, bodyFrontZ(tipX, 12), PALETTE.eyeOutline)
    g.set(Math.round(cx + side * 3), 13, bodyFrontZ(Math.round(cx + side * 3), 13), PALETTE.eyeOutline)
    for (let dx = -2; dx <= 2; dx++) {
      const x = Math.round(cx + dx)
      g.set(x, 14, bodyFrontZ(x, 14), PALETTE.furDark)
    }
    // pupila + brilhos
    const px = Math.round(cx)
    for (const y of [9, 10, 11]) g.set(px, y, bodyFrontZ(px, y), PALETTE.pupil)
    g.set(px - side, 12, bodyFrontZ(px - side, 12), PALETTE.white)
    g.set(px + side, 9, bodyFrontZ(px + side, 9), PALETTE.white)
    // bochecha levemente rosada
    const bx = side * 8
    g.set(bx, 6, bodyFrontZ(bx, 6), PALETTE.blush)
  }

  // Boquinha em "ω" (dois arcos), como na vista frontal da folha.
  for (const [x, y] of [[-3, 5], [-2, 4], [-1, 4], [0, 5], [1, 4], [2, 4], [3, 5]] as const) {
    g.set(x, y, bodyFrontZ(x, y), PALETTE.mouthLine)
  }

  return g
}

function buildTsunomonJaw(): VoxelGrid {
  const g = new VoxelGrid()
  // Queixo creme arredondado sob a boca (coordenadas 2x; âncora inalterada)
  ellipsoid(g, [0, -3, 0.5], [5.5, 2.5, 3], PALETTE.face)
  ellipsoid(g, [0, -4, 1], [4.5, 1.5, 2.5], PALETTE.faceShade)
  // língua visível ao abrir
  g.box(-2, -1, -1, 2, -1, 2, PALETTE.tongue)
  return g
}

function buildHorn(): VoxelGrid {
  const g = new VoxelGrid()
  // Chifre-lâmina único: fino de frente, profundo de perfil, alto (quase a
  // altura do corpo), ponta afiada e curvatura para trás (vista lateral).
  for (let y = 15; y <= 33; y++) {
    const t = (y - 15) / 18
    const centerZ = 0.5 - t * t * 3.2
    const halfDepth = Math.max(0.6, 4.2 * (1 - t * 0.85))
    const halfThick = Math.max(0.55, 3.0 * (1 - t * 0.8))
    for (let x = -3; x <= 3; x++) {
      for (let z = -6; z <= 5; z++) {
        const e = (x / halfThick) ** 2 + ((z - centerZ) / halfDepth) ** 2
        if (e > 1) continue
        // faixa de brilho na aresta frontal, sombra na traseira
        const color =
          z - centerZ < -halfDepth + 1.1
            ? PALETTE.hornDark
            : Math.abs(x) <= 1
              ? PALETTE.hornLight
              : PALETTE.horn
        g.set(x, y, z, color)
      }
    }
  }
  return g
}

export function createTsunomonVoxelRig() {
  return createRoundVoxelRig({
    body: buildTsunomonBody(),
    jaw: buildTsunomonJaw(),
    crest: { name: 'curved-steel-horn', grid: buildHorn() },
    voxelSize: 0.0625,
    groundLift: 0.00625,
    bubbleColors: ['#FFF9DC', '#F7CB73', '#E2893A'],
  })
}
