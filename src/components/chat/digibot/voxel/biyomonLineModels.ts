import { createRoundVoxelRig } from './koromonModel'
import { createVoxelBipedProjectile } from './voxelBipedProjectile'
import { createVoxelBipedRig } from './voxelBipedRig'
import { VoxelGrid } from './voxelBuilder'
import { ellipsoid, named, sweptWing, voxelLine } from './voxelSculpt'

type EnergyColors = readonly [core: string, mid: string, edge: string]

// Yokomon desenhado em grade 2x mais fina (voxel 0,0625), fiel à folha de
// referência oficial do Adventure (frente/lado/costas + detalhe do olho):
// bulbo rosa-pálido afunilando no caule, flor azul de pétalas caídas como
// chapéu com estrelas amarelas, gavinha laranja enrolada e estames amarelos
// no centro, olhos verdes grandes com cílios pontudos e 8 raizinhas na base.
const YOKOMON = {
  body: '#F7B8D4',
  bodyLight: '#FBD9E8',
  bodyShade: '#EE9CC2',
  root: '#F2A3C6',
  petal: '#3355C8',
  petalLight: '#5B83E8',
  petalDeep: '#24408C',
  star: '#F7E08A',
  stamen: '#F2C230',
  curl: '#F06414',
  curlTip: '#D63A12',
  eyeDark: '#1E9E4A',
  eye: '#35C759',
  eyeLight: '#8FE8A0',
  pupil: '#10240F',
  outline: '#1E3A24',
  white: '#FFFFFF',
  mouth: '#A63A5E',
  tongue: '#F06A8A',
} as const

/** z da superfície frontal do bulbo em (x, y). */
function yokomonFrontZ(x: number, y: number): number {
  const main = 8.5 * Math.sqrt(Math.max(0, 1 - (x / 9.5) ** 2 - ((y - 8) / 8) ** 2))
  const cheek = 3 + 5.5 * Math.sqrt(Math.max(0, 1 - (x / 7.5) ** 2 - ((y - 6.5) / 5.5) ** 2))
  return Math.round(Math.max(main, cheek))
}

function buildYokomonBody(): VoxelGrid {
  const g = new VoxelGrid()
  // Bulbo redondo e macio, afunilando para o caule no topo (silhueta da folha)
  ellipsoid(g, [0, 8, 0], [9.5, 8, 8.5], YOKOMON.body)
  ellipsoid(g, [0, 6.5, 3], [7.5, 5.5, 5.5], YOKOMON.bodyLight)
  ellipsoid(g, [0, 2.5, 0], [8, 2.8, 7], YOKOMON.bodyShade)
  ellipsoid(g, [0, 14.5, 0], [5, 3.5, 4.5], YOKOMON.body)
  ellipsoid(g, [0, 17, 0], [2.6, 2.6, 2.4], YOKOMON.bodyShade)

  // 8 raizinhas ao redor da base (anotação da folha); as duas da frente
  // são mais longas e levantam a ponta, como bracinhos.
  for (let index = 0; index < 8; index++) {
    const angle = (index + 0.5) * Math.PI / 4
    const dx = Math.sin(angle)
    const dz = Math.cos(angle)
    const arm = dz > 0.6
    const reach = arm ? 9.6 : 8.4
    voxelLine(g, [dx * 5, 2, dz * 4.6], [dx * 7.4, 0.9, dz * 6.9], YOKOMON.root, 1.15)
    voxelLine(g, [dx * 7.4, 0.9, dz * 6.9], [dx * reach, arm ? 1.6 : 0.4, dz * reach * 0.93], YOKOMON.body, 0.8)
    g.set(Math.round(dx * reach), arm ? 2 : 0, Math.round(dz * reach * 0.93), YOKOMON.bodyLight)
  }

  // Flor: 6 pétalas azuis caídas como chapéu, pontas apontando para baixo,
  // estrela amarela perto da base de cada pétala (vistas da folha).
  for (let petalIndex = 0; petalIndex < 6; petalIndex++) {
    const angle = (petalIndex + 0.5) * Math.PI / 3
    const dx = Math.sin(angle)
    const dz = Math.cos(angle)
    const px = Math.cos(angle)
    const pz = -Math.sin(angle)
    for (let step = 0; step <= 24; step++) {
      const t = step / 24
      const r = 1.2 + 12.2 * t
      const y = 19.6 - 1.2 * t - 4.6 * t * t
      const halfWidth = 4.3 * Math.sin(Math.PI * Math.min(1, 0.15 + t * 0.95)) ** 0.8 * (1 - t * 0.38)
      for (let o = -halfWidth; o <= halfWidth; o += 0.5) {
        const x = Math.round(dx * r + px * o)
        const z = Math.round(dz * r + pz * o)
        const edge = Math.abs(o) > halfWidth - 0.6
        const top = t < 0.3 && Math.abs(o) < 1.1
          ? YOKOMON.star
          : edge || t > 0.82
            ? YOKOMON.petalLight
            : YOKOMON.petal
        g.set(x, Math.round(y), z, top)
        g.set(x, Math.round(y) - 1, z, YOKOMON.petalDeep)
      }
    }
  }
  ellipsoid(g, [0, 19.6, 0], [3.1, 1.7, 3.1], YOKOMON.petalDeep)

  // Estames amarelos enrolados ao redor do centro
  for (let index = 0; index < 5; index++) {
    const angle = (index + 0.5) * Math.PI * 2 / 5
    const dx = Math.sin(angle)
    const dz = Math.cos(angle)
    const points: Array<[number, number, number]> = [
      [dx * 0.8, 20.2, dz * 0.8],
      [dx * 2.2, 21.8, dz * 2.2],
      [dx * 4.2, 22.6, dz * 4.2],
      [dx * 5.8, 22.2, dz * 5.8],
      [dx * 6.5, 21.2, dz * 6.5],
      [dx * 6.2, 20.3, dz * 6.2],
      [dx * 5.4, 20.1, dz * 5.4],
    ]
    for (let i = 0; i < points.length - 1; i++) {
      voxelLine(g, points[i], points[i + 1], YOKOMON.stamen, 0.5)
    }
  }

  // Gavinha laranja central subindo e enrolando em espiral (marca do Yokomon)
  const curlPath: Array<[number, number, number]> = [
    [0, 19.8, 0],
    [0.2, 21.8, 0],
    [0.7, 23.8, 0],
    [1.6, 25.4, 0],
  ]
  for (let step = 1; step <= 20; step++) {
    const t = step / 20
    const a = -Math.PI / 2 + t * Math.PI * 1.85
    const radius = 2.6 - 1.9 * t
    curlPath.push([1.6 + Math.cos(a) * radius + 0.4, 25.4 + 2.6 + Math.sin(a) * radius, 0])
  }
  for (let i = 0; i < curlPath.length - 1; i++) {
    const t = i / (curlPath.length - 1)
    voxelLine(g, curlPath[i], curlPath[i + 1], t > 0.75 ? YOKOMON.curlTip : YOKOMON.curl, 0.85 - 0.35 * t)
  }

  // Olhos verdes grandes com gradiente, pupila, brilho e cílios pontudos
  // em cima e embaixo (detalhe do olho na folha).
  for (const side of [-1, 1] as const) {
    const cx = side * 4.4
    for (let y = 6; y <= 11; y++) {
      for (let x = Math.round(cx - 3); x <= Math.round(cx + 3); x++) {
        if (((x - cx) / 2.7) ** 2 + ((y - 8.3) / 2.7) ** 2 <= 1) {
          const edge = ((x - cx) / 2.7) ** 2 + ((y - 8.3) / 2.7) ** 2 > 0.72
          const color = edge
            ? YOKOMON.outline
            : y >= 10
              ? YOKOMON.eyeDark
              : y >= 7
                ? YOKOMON.eye
                : YOKOMON.eyeLight
          g.set(x, y, yokomonFrontZ(x, y), color)
          g.set(x, y, yokomonFrontZ(x, y) - 1, color)
        }
      }
    }
    const px = Math.round(cx)
    for (const y of [7, 8, 9]) { g.set(px, y, yokomonFrontZ(px, y), YOKOMON.pupil); g.set(px - side, y, yokomonFrontZ(px - side, y), YOKOMON.pupil) }
    g.set(px - side, 10, yokomonFrontZ(px - side, 10), YOKOMON.white)
    g.set(px - side * 2, 9, yokomonFrontZ(px - side * 2, 9), YOKOMON.white)
    g.set(px + side, 6, yokomonFrontZ(px + side, 6), YOKOMON.white)
    // cílios pontudos: um para cima, um para baixo, no centro do olho
    g.set(px, 11, yokomonFrontZ(px, 11), YOKOMON.outline)
    g.set(px, 12, yokomonFrontZ(px, 12), YOKOMON.outline)
    g.set(px, 5, yokomonFrontZ(px, 5), YOKOMON.outline)
  }

  // Boquinha pequena em sorriso
  for (const [x, y] of [[-2, 5], [-1, 4], [0, 4], [1, 4], [2, 5]] as const) {
    g.set(x, y, yokomonFrontZ(x, y), YOKOMON.mouth)
  }

  return g
}

function buildYokomonLowerJaw(): VoxelGrid {
  const g = new VoxelGrid()
  // Queixo arredondado sob a boca (coordenadas 2x; âncora do rig inalterada)
  ellipsoid(g, [0, -2, 0.5], [4.5, 1.8, 3], YOKOMON.body)
  ellipsoid(g, [0, -3, 0.8], [3.2, 1.1, 2.4], YOKOMON.bodyShade)
  g.box(-2, 0, -1, 2, 0, 1, YOKOMON.tongue)
  return g
}

export function createYokomonVoxelRig() {
  return createRoundVoxelRig({
    body: buildYokomonBody(),
    jaw: buildYokomonLowerJaw(),
    voxelSize: 0.0625,
    groundLift: -0.03125,
    bubbleColors: ['#FFFFFF', '#FBCFE8', '#EC4899'],
    bubbleTravel: 7.5,
  })
}

// Biyomon desenhada em grade 2x mais fina (voxel 0,0345), fiel à folha de
// referência oficial do Adventure (frente/lado/costas + detalhe do olho):
// cabeça grande rosa com penas-orelha de pontas azuis e bochechas espetadas,
// gavinha listrada rosa/azul enrolada em espiral no topo, olhos azuis
// grandes, bico laranja-avermelhado curvo, gola de penas no pescoço, asas-
// braço rosas com 3 garras vermelhas, penas das costas/cauda com pontas
// azuis, pernas amarelas curtas com pés grandes de garras vermelhas e anel
// prateado no tornozelo esquerdo.
const BIYOMON = {
  pink: '#F6A8C9',
  pinkLight: '#FBC9DE',
  pinkShade: '#EE8FB8',
  pinkDeep: '#E276A6',
  blue: '#2B5FC7',
  blueLight: '#4A86E8',
  blueDeep: '#1D4396',
  beak: '#F2764A',
  beakLight: '#F79B6E',
  beakDeep: '#D94F30',
  claw: '#E84A3A',
  clawDeep: '#C23327',
  leg: '#F7C948',
  legLight: '#FBD96B',
  legShade: '#E8A93D',
  eyeDeep: '#14649E',
  eye: '#1FA2DD',
  eyeLight: '#9BE7F7',
  pupil: '#0B1E2A',
  outline: '#17384A',
  white: '#FFFFFF',
  silver: '#B9C0CC',
  silverLight: '#E3E8F0',
  silverShade: '#8B94A6',
  mouth: '#B03A5B',
  tongue: '#F06A8A',
} as const

/** Pena achatada e afunilada de `from` até `to`, com ponta de outra cor. */
function biyomonFeather(
  g: VoxelGrid,
  from: readonly [number, number, number],
  to: readonly [number, number, number],
  baseColor: string,
  tipColor: string,
  width: number,
  tipStart = 0.68
) {
  const steps = 28
  for (let i = 0; i <= steps; i++) {
    const t = i / steps
    const x = from[0] + (to[0] - from[0]) * t
    const y = from[1] + (to[1] - from[1]) * t
    const z = from[2] + (to[2] - from[2]) * t
    const w = width * Math.sin(Math.PI * Math.min(1, 0.12 + t * 0.95)) ** 0.7 * (1 - t * 0.55)
    const color = t >= tipStart ? tipColor : baseColor
    for (let o = -w; o <= w; o += 0.5) {
      for (let dz = -1; dz <= 1; dz++) {
        if (Math.abs(o) > w - 0.4 && dz !== 0) continue
        g.set(Math.round(x + o), Math.round(y), Math.round(z + dz), color)
      }
    }
  }
}

/** z da superfície frontal da cabeça em (x, y). */
function biyomonHeadFrontZ(x: number, y: number): number {
  return Math.round(0.6 + 9.5 * Math.sqrt(Math.max(0, 1 - (x / 10.5) ** 2 - ((y - 5.5) / 10.2) ** 2)))
}

function buildBiyomonTorso(): VoxelGrid {
  const g = new VoxelGrid()
  // Corpo redondo de barriga, rosa com frente mais clara
  ellipsoid(g, [0, 7.2, -0.7], [8.7, 8.1, 7.1], BIYOMON.pink)
  ellipsoid(g, [0, 6.4, 3.2], [6.6, 6.4, 4.2], BIYOMON.pinkLight)
  ellipsoid(g, [0, 1.6, 0], [7.4, 3.2, 6.2], BIYOMON.pinkShade)
  // Gola de penas espetadas ao redor do pescoço (vistas da folha)
  for (let index = 0; index < 12; index++) {
    const angle = (index / 12) * Math.PI * 2
    const dx = Math.sin(angle)
    const dz = Math.cos(angle)
    const front = dz > 0.3
    const length = front ? 7 : 4.6
    voxelLine(g, [dx * 5.8, 13.4, dz * 5.2], [dx * (5.8 + length * 0.8), 13.4 - length, dz * (5.2 + length * 0.72)], BIYOMON.pinkLight, 1.5)
    voxelLine(g, [dx * (5.8 + length * 0.8), 13.4 - length, dz * (5.2 + length * 0.72)], [dx * (5.8 + length * 1.05), 13.4 - length - 1.8, dz * (5.2 + length * 0.95)], BIYOMON.pink, 0.85)
  }
  // Penas espetadas das costas com pontas azuis (vista de costas da folha)
  for (const side of [-1, 0, 1]) {
    biyomonFeather(g, [side * 3.4, 8.5, -6.4], [side * 6.2, 17.6, -10.2], BIYOMON.pink, BIYOMON.blue, 3, 0.62)
  }
  return g
}

function buildBiyomonHead(): VoxelGrid {
  const g = new VoxelGrid()
  // Cabeça grande e redonda
  ellipsoid(g, [0, 5.5, 0.6], [10.5, 10.2, 9.5], BIYOMON.pink)
  ellipsoid(g, [0, 2.2, 4.6], [8.6, 6.6, 5.6], BIYOMON.pinkLight)
  ellipsoid(g, [0, 12.8, -0.6], [7.6, 4.6, 7], BIYOMON.pink)
  for (const side of [-1, 1] as const) {
    // Pena-orelha grande no topo, ponta azul (silhueta da folha)
    biyomonFeather(g, [side * 5.2, 12.6, -0.6], [side * 14.6, 22.2, -3.2], BIYOMON.pink, BIYOMON.blue, 5.3, 0.62)
    // Bochecha espetada lateral
    biyomonFeather(g, [side * 8.2, 4.6, 0.4], [side * 14.6, 1.2, -1.4], BIYOMON.pink, BIYOMON.pinkShade, 3.1, 0.8)
    biyomonFeather(g, [side * 8.6, 8.6, -0.4], [side * 14.4, 8.6, -2.2], BIYOMON.pink, BIYOMON.pinkShade, 2.8, 0.8)

    // Olho azul grande com gradiente, pupila, brilhos, contorno e
    // pontinha no canto externo (detalhe do olho na folha)
    const cx = side * 6
    const cy = 6.6
    for (let y = 1; y <= 12; y++) {
      for (let x = Math.round(cx - 4.8); x <= Math.round(cx + 4.8); x++) {
        const d = ((x - cx) / 3.9) ** 2 + ((y - cy) / 4.4) ** 2
        if (d <= 1) {
          const color = d > 0.74
            ? BIYOMON.outline
            : y >= 8
              ? BIYOMON.eyeDeep
              : y >= 5
                ? BIYOMON.eye
                : BIYOMON.eyeLight
          const z = biyomonHeadFrontZ(x, y)
          g.set(x, y, z, color)
          g.set(x, y, z - 1, color)
        }
      }
    }
    const px = Math.round(cx)
    for (const y of [4, 5, 6, 7, 8]) {
      for (const dx of [0, -side]) {
        g.set(px + dx, y, biyomonHeadFrontZ(px + dx, y), BIYOMON.pupil)
      }
    }
    g.set(px - side, 9, biyomonHeadFrontZ(px - side, 9), BIYOMON.white)
    g.set(px - side * 2, 8, biyomonHeadFrontZ(px - side * 2, 8), BIYOMON.white)
    g.set(px + side, 3, biyomonHeadFrontZ(px + side, 3), BIYOMON.white)
    const cornerX = Math.round(cx + side * 5)
    g.set(cornerX, 8, biyomonHeadFrontZ(cornerX, 8), BIYOMON.outline)
  }
  return g
}

function buildBiyomonCrest(): VoxelGrid {
  const g = new VoxelGrid()
  // Gavinha listrada rosa/azul subindo e enrolando em espiral (marca dela)
  const path: Array<[number, number, number]> = [
    [0, 13.8, -0.4],
    [0.3, 15.8, -0.7],
    [1, 17.8, -1],
    [2.2, 19.6, -1.2],
  ]
  for (let step = 1; step <= 26; step++) {
    const t = step / 26
    const a = -Math.PI / 2 + t * Math.PI * 1.95
    const radius = 4.1 - 3 * t
    const curl = Math.cos(a) * radius
    path.push([2.2 + curl * 0.72 + 0.6, 19.6 + 4.1 + Math.sin(a) * radius, -1.2 + curl * 0.72])
  }
  for (let i = 0; i < path.length - 1; i++) {
    const stripe = Math.floor(i / 4) % 2 === 0 ? BIYOMON.pink : BIYOMON.blue
    const t = i / (path.length - 1)
    voxelLine(g, path[i], path[i + 1], stripe, 1.95 - 0.75 * t)
  }
  return g
}

function buildBiyomonBeak(): VoxelGrid {
  const g = new VoxelGrid()
  // Bico superior laranja-avermelhado, largo na base e curvo para baixo
  ellipsoid(g, [0, 1.8, 1.6], [4.9, 3.6, 4.6], BIYOMON.beak)
  ellipsoid(g, [0, 3.4, 1.2], [3.9, 2.4, 3.6], BIYOMON.beakLight)
  ellipsoid(g, [0, 0.6, 4.6], [3.7, 2.9, 3.2], BIYOMON.beak)
  ellipsoid(g, [0, -0.9, 6.4], [2.6, 2.3, 2.2], BIYOMON.beakDeep)
  voxelLine(g, [0, -1.4, 7.2], [0, -3.1, 7.6], BIYOMON.beakDeep, 1.5)
  // Narinas discretas no topo do bico
  for (const side of [-1, 1]) {
    g.set(side * 2, 4, 4, BIYOMON.beakDeep)
    g.set(side * 2, 4, 5, BIYOMON.beakDeep)
  }
  return g
}

function buildBiyomonJaw(): VoxelGrid {
  const g = new VoxelGrid()
  // Bico inferior menor e mais claro, com língua dentro
  ellipsoid(g, [0, -0.4, 2.6], [3.6, 1.5, 4.4], BIYOMON.beakLight)
  ellipsoid(g, [0, -1.1, 5.2], [2.5, 1.1, 2.4], BIYOMON.beak)
  g.box(-2, 0, 0, 2, 0, 3, BIYOMON.tongue)
  return g
}

function buildBiyomonWing(side: number): VoxelGrid {
  const g = new VoxelGrid()
  // Asa-braço rosa longa, mão com 3 garras vermelhas (folha: sem azul aqui)
  voxelLine(g, [0, 0, 0], [side * 2.6, -5.4, 0.2], BIYOMON.pink, 3.1)
  voxelLine(g, [side * 2.6, -5.4, 0.2], [side * 5.6, -13, 1.2], BIYOMON.pink, 2.55)
  ellipsoid(g, [side * 1.4, -2.8, -0.6], [3, 4.4, 2.6], BIYOMON.pinkShade)
  // Peninhas recortadas na borda traseira da asa
  for (const [y, z] of [[-4.5, -2.6], [-7.5, -2.2], [-10.2, -1.4]] as const) {
    voxelLine(g, [side * 3.4, y, z + 1.4], [side * 4.4, y - 2.2, z], BIYOMON.pinkShade, 1.15)
  }
  // Três garras vermelhas afiadas na ponta
  for (const [dx, dz, len] of [[0.6, 2.8, 6.4], [1.8, 0.4, 7], [2.6, -2, 6]] as const) {
    voxelLine(g, [side * 5.6, -13, 1.2], [side * (5.6 + dx * 0.55), -13 - len * 0.62, 1.2 + dz * 0.55], BIYOMON.claw, 1.3)
    voxelLine(g, [side * (5.6 + dx * 0.55), -13 - len * 0.62, 1.2 + dz * 0.55], [side * (5.6 + dx), -13 - len, 1.2 + dz], BIYOMON.clawDeep, 0.8)
  }
  return g
}

function buildBiyomonLeg(): VoxelGrid {
  const g = new VoxelGrid()
  // Coxa rosa curta, canela amarela e pé grande com garras vermelhas
  ellipsoid(g, [0, -1.6, 0], [3.4, 3.6, 3.4], BIYOMON.pink)
  voxelLine(g, [0, -3.4, 0.2], [0, -8.6, 0.7], BIYOMON.leg, 2.05)
  ellipsoid(g, [0, -10.2, 2.2], [3.5, 2, 4.4], BIYOMON.leg)
  ellipsoid(g, [0, -9.2, 1.2], [2.9, 1.7, 3.2], BIYOMON.legLight)
  for (const toe of [-1, 0, 1]) {
    const spread = toe * 3.1
    const reach = 8.6 - Math.abs(toe) * 1.1
    voxelLine(g, [toe * 1.7, -10.6, 4.6], [spread, -11.4, reach - 2.2], BIYOMON.leg, 1.45)
    voxelLine(g, [spread, -11.4, reach - 2.2], [spread * 1.12, -11.9, reach], BIYOMON.claw, 1.05)
    g.set(Math.round(spread * 1.12), -12, Math.round(reach + 0.8), BIYOMON.clawDeep)
  }
  // Dedo traseiro pequeno
  voxelLine(g, [0, -10.8, -1.4], [0, -11.6, -3.4], BIYOMON.legShade, 1.1)
  g.set(0, -12, -4, BIYOMON.clawDeep)
  return g
}

function buildBiyomonAnkleRing(): VoxelGrid {
  const g = new VoxelGrid()
  // Anel prateado largo no tornozelo (marca da Biyomon)
  for (let step = 0; step < 40; step++) {
    const angle = (step / 40) * Math.PI * 2
    const x = Math.cos(angle) * 3.05
    const z = Math.sin(angle) * 3.05
    for (const y of [-1.3, -0.45, 0.45, 1.3]) {
      g.set(Math.round(x), Math.round(y), Math.round(z), y > 0.8 ? BIYOMON.silverLight : y < -0.8 ? BIYOMON.silverShade : BIYOMON.silver)
    }
  }
  return g
}

function buildBiyomonTail(): VoxelGrid {
  const g = new VoxelGrid()
  // Leque de penas da cauda apontando para trás/cima, pontas azuis
  for (const ray of [-2, -1, 0, 1, 2]) {
    const spread = ray * 5.2
    const rise = 13 - Math.abs(ray) * 1.7
    biyomonFeather(g, [ray * 1.1, 0, 0], [spread, rise, -15 + Math.abs(ray) * 1.2], BIYOMON.pink, BIYOMON.blue, 3.1, 0.64)
  }
  return g
}

export function createBiyomonVoxelRig() {
  const size = 0.0345
  const twister = new VoxelGrid()
  for (let y = -3; y <= 3; y++) {
    const r = Math.abs(y) >= 2 ? 2 : 1
    twister.box(-r, y, -r, r, y, r, y % 2 === 0 ? '#34D399' : '#059669')
  }
  twister.box(0, -1, -1, 0, 1, 2, '#ECFDF5')

  return createVoxelBipedRig(
    (body, add) => {
      const t = add(body, [0, 13, 0], buildBiyomonTorso())
      const h = add(t, [0, 15.2, 0.9], buildBiyomonHead())
      named(add(h, [0, 0, 0], buildBiyomonCrest()), 'crest-feathers')
      named(add(h, [0, 0, 9.3], buildBiyomonBeak()), 'hooked-beak')
      const leftLeg = add(body, [4.7, 13.5, 0.5], buildBiyomonLeg())
      named(add(leftLeg, [0, -7.6, 0.6], buildBiyomonAnkleRing()), 'ankle-ring')
      return {
        torso: t,
        head: h,
        jaw: add(h, [0, -2.68, 9.2], buildBiyomonJaw()),
        arms: [
          named(add(t, [6.7, 10.9, 0.2], buildBiyomonWing(1)), 'feathered-wing'),
          named(add(t, [-6.7, 10.9, 0.2], buildBiyomonWing(-1)), 'feathered-wing'),
        ],
        legs: [leftLeg, add(body, [-4.7, 13.5, 0.5], buildBiyomonLeg())],
        tail: named(add(t, [0, 3, -5.5], buildBiyomonTail()), 'fan-tail'),
      }
    },
    {
      voxelSize: size,
      propScale: 2,
      mouth: [0, -1.3, 19.2],
      chest: [0, 20.6, 15.4],
      grip: [0, 7.2, 15.2],
      special: createVoxelBipedProjectile({
        grid: twister,
        size: size * 2,
        colors: ['#ECFDF5', '#34D399', '#059669'],
        joint: 'torso',
        origins: [[0, 0.42, 0.56]],
        range: 0.9,
        spin: 6,
      }),
    }
  )
}

// Birdramon desenhado em grade 2x mais fina (voxel 0,038), fiel à arte do
// Reference Book e aos modelos DSR/Encounters (frente/lado/costas): ave de
// fogo laranja/vermelha de pescoço longo, cabeça pequena com focinho creme
// cheio de dentes afiados (sem bico), olhos azuis, duas antenas longas de
// chama saindo da cabeça, asas enormes de penas flamejantes com pontas
// amarelas, cauda longa de penas de fogo e pernas pálidas com garras
// enormes cor de marfim.
const BIRDRAMON_FINE = {
  flame: '#F06414',
  flameLight: '#FA9340',
  flamePale: '#FFB45C',
  flameDeep: '#C23327',
  flameDark: '#9F2A20',
  yellow: '#FFC93C',
  yellowPale: '#FFE099',
  cream: '#F7D9C4',
  creamShade: '#EDB894',
  claw: '#FFF0D0',
  clawShade: '#E8CF9E',
  eyeDeep: '#14649E',
  eye: '#2FA8DD',
  eyeLight: '#9BE7F7',
  pupil: '#0B1E2A',
  outline: '#4A1E14',
  white: '#FFFFFF',
  mouth: '#8E2A1E',
  tongue: '#D94F30',
} as const

type BirdPoint = readonly [number, number, number]

/** Pena de chama achatada de `from` até `to`, largura no plano xy. */
function birdramonFeather(
  g: VoxelGrid,
  from: BirdPoint,
  to: BirdPoint,
  baseColor: string,
  midColor: string,
  tipColor: string,
  width: number
) {
  const dx = to[0] - from[0]
  const dy = to[1] - from[1]
  const length = Math.hypot(dx, dy) || 1
  const px = -dy / length
  const py = dx / length
  const steps = 34
  for (let i = 0; i <= steps; i++) {
    const t = i / steps
    const x = from[0] + dx * t
    const y = from[1] + dy * t
    const z = from[2] + (to[2] - from[2]) * t
    const w = width * Math.sin(Math.PI * Math.min(1, 0.1 + t * 0.98)) ** 0.75 * (1 - t * 0.6)
    const color = t > 0.82 ? tipColor : t > 0.5 ? midColor : baseColor
    for (let o = -w; o <= w; o += 0.5) {
      for (let dz = -1; dz <= 1; dz++) {
        if (Math.abs(o) > w - 0.4 && dz !== 0) continue
        g.set(Math.round(x + px * o), Math.round(y + py * o), Math.round(z + dz), color)
      }
    }
  }
}

function buildBirdramonTorso(): VoxelGrid {
  const g = new VoxelGrid()
  // Corpo de ave, peito cheio e pescoço subindo para a cabeça
  ellipsoid(g, [0, 7, -1], [7.6, 9.4, 7.2], BIRDRAMON_FINE.flame)
  ellipsoid(g, [0, 5.6, 3.4], [5.9, 7.6, 4.4], BIRDRAMON_FINE.flameLight)
  ellipsoid(g, [0, 0.6, 0.4], [6.6, 4.6, 6], BIRDRAMON_FINE.flameDeep)
  ellipsoid(g, [0, 13.6, 0.8], [5.6, 6.2, 5.2], BIRDRAMON_FINE.flame)
  voxelLine(g, [0, 12, 1.4], [0, 20.4, 3.4], BIRDRAMON_FINE.flame, 3.9)
  voxelLine(g, [0, 13, 3.8], [0, 20.2, 5.6], BIRDRAMON_FINE.flameLight, 2.7)
  // Tufos de chama espetados no peito e nas costas
  for (const side of [-1, 0, 1]) {
    birdramonFeather(g, [side * 2.6, 9.5, 5.6], [side * 4.4, 2.6, 7], BIRDRAMON_FINE.flameLight, BIRDRAMON_FINE.flamePale, BIRDRAMON_FINE.yellow, 2.5)
    birdramonFeather(g, [side * 3.2, 11, -6.4], [side * 5.6, 3.4, -9.4], BIRDRAMON_FINE.flame, BIRDRAMON_FINE.flameLight, BIRDRAMON_FINE.yellow, 2.7)
  }
  return g
}

function buildBirdramonHead(): VoxelGrid {
  const g = new VoxelGrid()
  // Crânio pequeno e alongado, focinho creme comprido com dentes
  ellipsoid(g, [0, 3.4, -0.6], [4.7, 4.9, 5.4], BIRDRAMON_FINE.flame)
  ellipsoid(g, [0, 5.6, -1.6], [3.9, 3.4, 4.2], BIRDRAMON_FINE.flameLight)
  ellipsoid(g, [0, 1.6, 3.8], [3.5, 2.9, 4.6], BIRDRAMON_FINE.cream)
  ellipsoid(g, [0, 0.7, 7.6], [2.7, 2.1, 2.9], BIRDRAMON_FINE.cream)
  ellipsoid(g, [0, 2.9, 6.4], [2.9, 1.7, 2.6], BIRDRAMON_FINE.creamShade)
  // Narinas no topo do focinho
  for (const side of [-1, 1]) {
    g.set(side * 1.4, 2.4, 9.6, BIRDRAMON_FINE.outline)
  }
  // Dentes superiores afiados pendendo do focinho
  for (const [x, z, len] of [[-2.4, 6.2, 2.6], [-1.2, 8.2, 3.2], [0, 9.6, 2.4], [1.2, 8.2, 3.2], [2.4, 6.2, 2.6]] as const) {
    voxelLine(g, [x, -0.4, z], [x, -0.4 - len, z + 0.3], BIRDRAMON_FINE.white, 0.72)
  }
  for (const side of [-1, 1] as const) {
    // Olho azul vivo na lateral da cabeça, sob a crista de chama
    const cx = side * 4.1
    for (let y = 1.6; y <= 6.4; y += 0.5) {
      for (let z = 0.2; z <= 5; z += 0.5) {
        const d = ((z - 2.6) / 2.2) ** 2 + ((y - 4) / 2.3) ** 2
        if (d <= 1) {
          const color = d > 0.72
            ? BIRDRAMON_FINE.outline
            : y >= 4.8
              ? BIRDRAMON_FINE.eyeDeep
              : y >= 3.2
                ? BIRDRAMON_FINE.eye
                : BIRDRAMON_FINE.eyeLight
          g.set(cx, Math.round(y), Math.round(z), color)
          g.set(cx - side, Math.round(y), Math.round(z), color)
        }
      }
    }
    g.set(cx, 4, 3, BIRDRAMON_FINE.pupil)
    g.set(cx, 5, 2, BIRDRAMON_FINE.white)
    // Sobrancelha de chama e tufo da bochecha varrendo para trás
    birdramonFeather(g, [side * 3.6, 6.2, 3.4], [side * 5.6, 8.6, -3.4], BIRDRAMON_FINE.flameLight, BIRDRAMON_FINE.flamePale, BIRDRAMON_FINE.yellow, 1.9)
    birdramonFeather(g, [side * 4, 1.4, -0.6], [side * 6.4, -1.8, -6.8], BIRDRAMON_FINE.flame, BIRDRAMON_FINE.flameLight, BIRDRAMON_FINE.yellow, 2.2)
    // Antena longa de chama saindo do topo, ondulando para trás com
    // ponta bifurcada (marca do Birdramon nas vistas de lado/costas)
    const path: Array<[number, number, number]> = [
      [side * 1.6, 7.6, -1.8],
      [side * 2.4, 11.4, -3.6],
      [side * 2.1, 15.2, -6.4],
      [side * 3.2, 18.6, -9.8],
      [side * 5.2, 21, -13],
    ]
    for (let i = 0; i < path.length - 1; i++) {
      const t = i / (path.length - 1)
      voxelLine(g, path[i], path[i + 1], t > 0.6 ? BIRDRAMON_FINE.flamePale : BIRDRAMON_FINE.flameLight, 1.45 - 0.65 * t)
    }
    voxelLine(g, path[4], [side * 8.2, 23.4, -16.4], BIRDRAMON_FINE.yellow, 0.62)
    voxelLine(g, path[4], [side * 4.2, 24.6, -15.6], BIRDRAMON_FINE.yellowPale, 0.55)
  }
  // Crista central de chamas entre as antenas
  birdramonFeather(g, [0, 7.2, -2.4], [0, 14.6, -8.6], BIRDRAMON_FINE.flame, BIRDRAMON_FINE.flameLight, BIRDRAMON_FINE.yellow, 2.4)
  return g
}

function buildBirdramonJaw(): VoxelGrid {
  const g = new VoxelGrid()
  // Mandíbula creme com dentes inferiores e língua vermelha
  ellipsoid(g, [0, -0.6, 3.6], [2.9, 1.6, 4.6], BIRDRAMON_FINE.creamShade)
  ellipsoid(g, [0, -1.1, 7.2], [2.1, 1.2, 2.4], BIRDRAMON_FINE.cream)
  g.box(-2, 0, 1, 2, 0, 6, BIRDRAMON_FINE.tongue)
  for (const [x, z] of [[-1.8, 6.8], [0, 8.6], [1.8, 6.8]] as const) {
    voxelLine(g, [x, 0.2, z], [x, 2, z + 0.2], BIRDRAMON_FINE.white, 0.62)
  }
  return g
}

function buildBirdramonWing(side: number): VoxelGrid {
  const g = new VoxelGrid()
  // Braço da asa subindo para fora, coberto de penas de cobertura
  voxelLine(g, [0, 0, 0], [side * 13, 9.5, -1.6], BIRDRAMON_FINE.flame, 3.4)
  voxelLine(g, [side * 13, 9.5, -1.6], [side * 27, 15.5, -4.6], BIRDRAMON_FINE.flameLight, 2.5)
  voxelLine(g, [side * 27, 15.5, -4.6], [side * 35, 18.6, -7.4], BIRDRAMON_FINE.flamePale, 1.7)
  // Penas primárias longas em leque, pontas amarelas de chama
  const primaries: Array<[number, number, number, number]> = [
    // [baseX, baseY, tipX, tipY]
    [32, 17.6, 43, 13.5],
    [27.5, 15.8, 41.5, 6.5],
    [23, 13.8, 39, -0.5],
    [18.5, 11.6, 35.5, -7],
    [14, 9.4, 31, -12.5],
    [10, 7.2, 25.5, -16.5],
    [6, 4.8, 19.5, -19],
  ]
  for (const [bx, by, tx, ty] of primaries) {
    birdramonFeather(
      g,
      [side * bx, by, -3.4 - bx * 0.09],
      [side * tx, ty, -6.4 - tx * 0.1],
      BIRDRAMON_FINE.flame,
      BIRDRAMON_FINE.flameLight,
      BIRDRAMON_FINE.yellow,
      4.6
    )
  }
  // Coberturas em duas fileiras sobre a base das primárias
  for (let index = 0; index < 7; index++) {
    const bx = 5 + index * 4.6
    const by = 3.4 + index * 2.05
    birdramonFeather(g, [side * bx, by + 3.4, -1.2], [side * (bx + 8.5), by - 3.6, -4.4], BIRDRAMON_FINE.flameLight, BIRDRAMON_FINE.flamePale, BIRDRAMON_FINE.yellowPale, 3.6)
    birdramonFeather(g, [side * bx, by + 6.4, -0.4], [side * (bx + 6.4), by + 0.6, -3], BIRDRAMON_FINE.flamePale, BIRDRAMON_FINE.yellow, BIRDRAMON_FINE.yellowPale, 2.9)
  }
  // Ombro flamejante
  ellipsoid(g, [side * 1.6, 1.6, -0.6], [4.6, 4.8, 4], BIRDRAMON_FINE.flameLight)
  birdramonFeather(g, [side * 0.6, 4.4, -2.6], [side * 3.4, 11.5, -7.6], BIRDRAMON_FINE.flame, BIRDRAMON_FINE.flamePale, BIRDRAMON_FINE.yellow, 2.6)
  return g
}

function buildBirdramonLeg(side: number): VoxelGrid {
  const g = new VoxelGrid()
  // Coxa de penas de chama, canela pálida e pé enorme com garras marfim
  ellipsoid(g, [0, -2.4, 0], [4.4, 5.6, 4.4], BIRDRAMON_FINE.flame)
  birdramonFeather(g, [side * 2.4, -0.6, -2.8], [side * 4.6, -9.6, -6.4], BIRDRAMON_FINE.flame, BIRDRAMON_FINE.flameLight, BIRDRAMON_FINE.yellow, 2.7)
  voxelLine(g, [0, -5.6, 0.4], [0, -11.6, 1.2], BIRDRAMON_FINE.cream, 2)
  ellipsoid(g, [0, -13.2, 2.6], [3.9, 2.1, 4.6], BIRDRAMON_FINE.cream)
  for (const toe of [-1, 0, 1]) {
    const spread = toe * 3.9
    const reach = 11.4 - Math.abs(toe) * 1.6
    voxelLine(g, [toe * 1.9, -13.6, 5], [spread, -14.4, reach - 3.4], BIRDRAMON_FINE.cream, 1.65)
    voxelLine(g, [spread, -14.4, reach - 3.4], [spread * 1.14, -15, reach], BIRDRAMON_FINE.claw, 1.25)
    voxelLine(g, [spread * 1.14, -15, reach], [spread * 1.2, -15.4, reach + 2.6], BIRDRAMON_FINE.clawShade, 0.8)
  }
  // Garra traseira curva
  voxelLine(g, [0, -13.8, -1.2], [0, -14.8, -4.6], BIRDRAMON_FINE.creamShade, 1.4)
  voxelLine(g, [0, -14.8, -4.6], [0, -15.4, -7.6], BIRDRAMON_FINE.claw, 0.95)
  return g
}

function buildBirdramonTail(): VoxelGrid {
  const g = new VoxelGrid()
  // Cauda longa de penas de chama fluindo para trás e para baixo
  for (const ray of [-2, -1, 0, 1, 2]) {
    const spread = ray * 6.4
    const drop = -10.5 - (2 - Math.abs(ray)) * 2.6
    birdramonFeather(
      g,
      [ray * 1.5, 0, 0],
      [spread, drop, -24 + Math.abs(ray) * 2.4],
      BIRDRAMON_FINE.flameDeep,
      BIRDRAMON_FINE.flame,
      BIRDRAMON_FINE.yellow,
      2.6
    )
  }
  return g
}

export function createBirdramonFineVoxelRig() {
  const size = 0.038
  const meteor = new VoxelGrid()
  meteor
    .box(-3, -2, -3, 3, 2, 3, '#FDBA74')
    .box(-2, -3, -2, 2, 3, 2, '#DC2626')
    .box(-2, -2, 3, 2, 2, 5, '#FFFBEB')

  return createVoxelBipedRig(
    (body, add) => {
      const torso = add(body, [0, 15.4, 0], buildBirdramonTorso())
      const head = add(torso, [0, 20.2, 3.6], buildBirdramonHead())
      const shoulder = (side: number) => {
        const g = new VoxelGrid()
        birdramonFeather(g, [0, 0, 0], [side * 3.4, -7.6, -4.2], BIRDRAMON_FINE.flame, BIRDRAMON_FINE.flameLight, BIRDRAMON_FINE.yellow, 2.6)
        return named(add(torso, [side * 6.2, 12.6, -0.8], g), 'shoulder-plumage')
      }
      return {
        torso,
        head,
        jaw: add(head, [0, -1.7, 0.6], buildBirdramonJaw()),
        arms: [shoulder(1), shoulder(-1)],
        legs: [
          add(body, [5.2, 16.5, 0.4], buildBirdramonLeg(1)),
          add(body, [-5.2, 16.5, 0.4], buildBirdramonLeg(-1)),
        ],
        wings: [
          named(add(torso, [5.4, 14.6, -3.4], buildBirdramonWing(1)), 'meteor-wing'),
          named(add(torso, [-5.4, 14.6, -3.4], buildBirdramonWing(-1)), 'meteor-wing'),
        ],
        tail: add(torso, [0, 3.4, -6.2], buildBirdramonTail()),
      }
    },
    {
      voxelSize: size,
      propScale: 2,
      mouth: [0, 0.4, 11.4],
      chest: [0, 12, 9.6],
      grip: [0, 4, 9.2],
      special: createVoxelBipedProjectile({
        grid: meteor,
        size: size * 2,
        colors: ['#FFFBEB', '#FDBA74', '#DC2626'],
        joint: 'torso',
        origins: [
          [0.24, 0.48, 0.56],
          [-0.24, 0.48, 0.56],
        ],
        range: 0.92,
        spin: 4,
      }),
    }
  )
}

interface AvianDesign {
  tier: 'champion' | 'ultimate' | 'mega'
  voxelSize: number
  primary: string
  secondary: string
  deep: string
  belly: string
  beak: string
  crest: string
  claw: string
  eye: string
  energy: EnergyColors
  origins: [number, number, number][]
  spin: number
}

const GARUDAMON: AvianDesign = {
  tier: 'ultimate',
  voxelSize: 0.079,
  primary: '#B4414B',
  secondary: '#D45A55',
  deep: '#763344',
  belly: '#F3DFCD',
  beak: '#DCA454',
  crest: '#F7C66B',
  claw: '#3E3546',
  eye: '#C9E7F3',
  energy: ['#FFFBEB', '#F97316', '#DC2626'],
  origins: [[0, 0.54, 0.6]],
  spin: 5,
}

const PHOENIXMON: AvianDesign = {
  tier: 'mega',
  voxelSize: 0.074,
  primary: '#D8A147',
  secondary: '#F0BE55',
  deep: '#AB6842',
  belly: '#FFDA76',
  beak: '#E4AD5D',
  crest: '#B94749',
  claw: '#F6E2B6',
  eye: '#82B1CF',
  energy: ['#FFFFFF', '#FDE047', '#F59E0B'],
  origins: [[0, 0.56, 0.6]],
  spin: 2.5,
}

function avianTorso(d: AvianDesign): VoxelGrid {
  const warrior = d.tier === 'ultimate'
  const width = warrior ? 5.25 : 4.1
  const g = ellipsoid(new VoxelGrid(), [0, 4.7, -0.3], [width, 5.25, warrior ? 3.15 : 3.95], d.primary)
  ellipsoid(g, [0, 7.2, 0.3], [warrior ? 5.6 : 3.5, 3.15, 2.8], d.secondary)
  ellipsoid(g, [0, 4.75, 2.18], [3.28, 4.12, 2.08], d.belly)
  if (warrior) {
    ellipsoid(g, [0, 1.1, 0.4], [3.47, 2.9, 2.8], d.deep)
    for (const side of [-1, 1]) {
      voxelLine(g, [side * 1.2, 8.8, 1.5], [side * 4.8, 8.15, 2.45], d.belly, 1.29)
      voxelLine(g, [side * 4.5, 8.25, 2.48], [side * 5.39, 6.15, 2.75], '#B9A4A9', 1.15)
    }
  } else {
    voxelLine(g, [0, 5.6, 3.7], [0, 9.25, 1.5], d.belly, 1.58)
    for (const side of [-1, 1]) {
      voxelLine(g, [side * 3.35, 5.1, 0.65], [side * 1.2, 1.25, 2.85], d.secondary, 1.12)
      voxelLine(g, [side * 3.5, 3.85, -0.15], [side * 1.5, 0.65, 1.7], d.deep)
    }
    if (d.tier === 'mega') g.set(0, 7, 4, d.crest).set(0, 6, 5, '#E36652')
  }
  return g
}

function garudaHarness(d: AvianDesign) {
  const grid = new VoxelGrid()
  for (const side of [-1, 1]) {
    voxelLine(grid, [side * 3.8, 7.7, 3.05], [0, 4.6, 4.4], '#392F43', 1.05)
    voxelLine(grid, [side * 3.6, 7.3, 3.15], [side * 0.6, 4.5, 4.48], '#557C8D')
    grid.set(side * 2, 6, 4, d.crest)
  }
  grid.set(0, 4, 5, '#78A8B0').set(0, 5, 5, d.crest).box(-2, 1, 2, 2, 1, 3, '#372E42')
  return grid
}

function avianHead(d: AvianDesign): VoxelGrid {
  const sacred = d.tier === 'mega'
  const warrior = d.tier === 'ultimate'
  const skull = sacred ? '#E9DBB9' : d.primary
  const g = ellipsoid(new VoxelGrid(), [0, 2.3, -0.3], [3.35, 3.75, 3.42], skull)
  ellipsoid(g, [0, 1.82, 3.4], [2.5, 1.6, 2.6], d.beak)
  voxelLine(g, [0, 2.1, 4.2], [0, 1.9, sacred ? 5.8 : 6.65], d.beak, 1.18)
  g.set(0, 1, sacred ? 6 : 7, d.deep)
  voxelLine(g, [0, 4.1, 0.85], [0, 6.7, -2.8], sacred ? d.crest : d.secondary, 1.42)
  voxelLine(g, [0, 6.6, -2.8], [0, 8.35, -6.35], d.crest, 1.12)
  for (const side of [-1, 1]) {
    ellipsoid(g, [side * 2.25, 3, 2.55], [1.48, 1.3, 1.25], warrior ? '#40526E' : '#583D42')
    g.set(side * 2, 3, 4, d.eye).set(side * 3, 3, 3, '#2D2736')
    voxelLine(g, [side * 1.75, 4, 1.3], [side * 3.3, 4.35, -0.9], skull, 1.12)
    voxelLine(g, [side * 2.15, 3.8, 0.65], [side * 4.15, 5.78, -3.55], warrior ? d.belly : d.secondary, 1.17)
    voxelLine(g, [side * 3.57, 5.15, -2.5], [side * 4.65, 6.0, -4.25], d.crest)
    if (d.tier === 'champion') {
      g.set(side * 2, 0, 4, '#FFF0D0').set(side, 0, 5, '#FFF0D0')
      g.set(side, 0, 6, '#FFF0D0')
    }
  }
  if (sacred) {
    voxelLine(g, [-2.1, 4.35, 2.4], [2.1, 4.35, 2.4], '#FFE0A0')
    g.set(0, 4, 4, d.crest).set(0, 5, 3, '#E57260')
  }
  return g
}

function avianArm(d: AvianDesign, side: number): VoxelGrid {
  if (d.tier !== 'ultimate') {
    return voxelLine(new VoxelGrid(), [0, 0, 0], [side * 1.5, -2.7, -0.75], d.primary, 1.18)
  }
  const g = voxelLine(new VoxelGrid(), [0, 0, 0], [side * 1.1, -4.2, -0.05], d.primary, 1.79)
  ellipsoid(g, [side * 0.7, -0.7, 0.15], [2.15, 2, 1.95], d.secondary)
  voxelLine(g, [side * 1.1, -3.95, 0.05], [side * 1.38, -6.1, 1.55], d.deep, 1.68)
  ellipsoid(g, [side * 1.35, -5.13, 1.05], [1.85, 0.85, 1.85], d.belly)
  for (const x of [-1, 0, 1]) {
    voxelLine(g, [side + x, -6.1, 2.1], [side + x, -7.7, 3.2], d.beak)
    g.set(side + x, -8, 3, d.claw)
  }
  g.set(0, -6, 3, d.beak)
  return g
}

function avianLeg(d: AvianDesign, side: number): VoxelGrid {
  const g = ellipsoid(new VoxelGrid(), [side * 0.36, -0.8, 0], [1.87, 2.83, 1.94], d.primary)
  voxelLine(g, [0, -1.2, -0.65], [side * 0.4, -4.6, 0.1], d.deep, 1.21)
  voxelLine(g, [side * 0.4, -3.45, 0.1], [side * 0.27, -6.15, 1.1], d.beak, 1.13)
  ellipsoid(g, [side * 0.21, -6.02, 1.54], [1.75, 1.32, 2.03], d.beak)
  for (const toe of [-1, 0, 1]) {
    const reach = 5 - Math.abs(toe)
    voxelLine(g, [toe, -6, 2], [toe * 2, -6, reach], d.beak)
    g.set(toe * 2, -7, reach + 1, d.claw)
  }
  g.set(side, -6, -1, d.claw)
  if (d.tier === 'ultimate') {
    voxelLine(g, [-1.05, -2.05, 1], [1.05, -2.05, 1], d.belly, 1.08)
  }
  return g
}

function avianWing(d: AvianDesign, side: number, lower = false): VoxelGrid {
  const span = lower ? 12 : d.tier === 'ultimate' ? 14 : 17
  const rise = lower ? 2 : d.tier === 'ultimate' ? 7 : 11
  const tip = d.tier === 'mega' ? '#FFE7A0' : d.crest
  const g = sweptWing(side, span, rise, lower ? 6 : 8, d.primary, d.secondary, tip, 'feather')
  for (let x = 3; x <= span; x += 2) {
    const y = Math.round(rise * Math.sin(x / span * Math.PI * 0.58))
    const z = -Math.floor(x * 0.37)
    const arrow = Math.min(5, span - x + 2)
    voxelLine(g, [side * x, y - 2, z], [side * (x + 1), y - arrow - 2, z - 2], d.secondary, 1.18)
    voxelLine(g, [side * (x + 1), y - arrow - 1, z - 2], [side * (x + 3), y - arrow - 3, z - 4], lower ? d.deep : tip)
  }
  return g
}

function avianTail(d: AvianDesign): VoxelGrid {
  const g = new VoxelGrid()
  const length = d.tier === 'mega' ? 13 : d.tier === 'champion' ? 10 : 7
  for (const ray of [-2, -1, 0, 1, 2]) {
    const x = ray * 2
    const end = -length + Math.abs(ray)
    voxelLine(g, [ray, 0, 0], [x, Math.abs(ray) - 1, end + 2], ray % 2 === 0 ? d.primary : d.deep, 1.13)
    voxelLine(g, [x, Math.abs(ray) - 1, end + 2], [x + Math.sign(ray), Math.abs(ray) - 2, end], d.crest)
  }
  return g
}

function avianEffect(d: AvianDesign): VoxelGrid {
  const [core, mid, edge] = d.energy
  const g = new VoxelGrid()
  if (d.tier === 'champion') {
    // Meteor fireball
    return g
      .box(-2, -1, -2, 2, 1, 2, mid)
      .box(-1, -2, -1, 1, 2, 1, edge)
      .box(-1, -1, 2, 1, 1, 3, core)
  }
  if (d.tier === 'ultimate') {
    // Wing Blade crescent
    for (let x = -4; x <= 4; x++) {
      const z = 3 - Math.floor(Math.abs(x) * 0.8)
      g.box(x, -1, z - 1, x, 1, z, Math.abs(x) <= 1 ? core : mid)
      g.set(x, 0, z - 2, edge)
    }
    return g
  }
  // Phoenixmon Starlight Explosion starburst cross
  return g
    .box(-1, -1, -1, 1, 1, 1, core)
    .box(-4, 0, 0, 4, 0, 0, mid)
    .box(0, -4, 0, 0, 4, 0, mid)
    .box(0, 0, -4, 0, 0, 4, core)
    .set(-4, 0, 0, edge)
    .set(4, 0, 0, edge)
    .set(0, -4, 0, edge)
    .set(0, 4, 0, edge)
}

function phoenixRing() {
  const ring = new VoxelGrid()
  for (let step = 0; step < 24; step++) {
    const angle = (step * Math.PI) / 12
    const x = Math.cos(angle) * 2.15
    const z = Math.sin(angle) * 2.1
    ring.set(x, 0, z, '#B87932').set(x, 1, z, '#F8D785')
  }
  return ring.set(0, 0, 2, '#7FB3CA')
}

function createAvianVoxelRig(d: AvianDesign) {
  const sacred = d.tier === 'mega'
  const warrior = d.tier === 'ultimate'
  const wingName = sacred ? 'golden-wing' : d.tier === 'champion' ? 'meteor-wing' : 'warrior-wing'
  return createVoxelBipedRig(
    (body, add) => {
      const torso = add(body, [0, 7.5, 0], avianTorso(d))
      const head = add(torso, [0, warrior ? 10.15 : 9.75, warrior ? 0.9 : 1.88], avianHead(d))
      const jaw = add(
        head,
        [0, -0.45, 2.9],
        ellipsoid(new VoxelGrid(), [0, 0, 1.65], [1.6, 0.85, 2.15], d.beak).set(0, 0, 3, '#8E453B')
      )
      const arm = (side: number) => named(
        add(torso, [side * (warrior ? 4.45 : 3), warrior ? 7.25 : 6.3, 0.35], avianArm(d, side)),
        warrior ? 'warrior-arm' : 'shoulder-plumage'
      )
      const leg = (side: number) => {
        const foot = add(body, [side * (warrior ? 3.3 : 2.65), 7.5, 0], avianLeg(d, side))
        if (sacred) named(add(foot, [0, -4.3, 0.05], phoenixRing()), 'holy-ring')
        return foot
      }
      const wing = (side: number) => {
        const upper = named(add(torso, [side * 2.9, 8.1, -3.25], avianWing(d, side)), wingName)
        if (sacred) named(add(upper, [side * 0.85, -3.9, 0.85], avianWing(d, side, true)), wingName)
        return upper
      }
      if (warrior) named(add(torso, [0, 0, 0], garudaHarness(d)), 'tribal-harness')

      return {
        torso,
        head,
        jaw,
        arms: [arm(1), arm(-1)],
        legs: [leg(1), leg(-1)],
        wings: [wing(1), wing(-1)],
        tail: add(torso, [0, 1.8, -3.65], avianTail(d)),
      }
    },
    {
      voxelSize: d.voxelSize,
      mouth: [0, 0.45, 8.3],
      chest: [0, 13.0, 10.4],
      grip: [0, 3.6, 9.2],
      special: createVoxelBipedProjectile({
        grid: avianEffect(d),
        size: d.voxelSize,
        colors: d.energy,
        joint: 'torso',
        origins: d.origins,
        range: 0.92,
        spin: d.spin,
      }),
    }
  )
}

export const createBirdramonVoxelRig = () => createBirdramonFineVoxelRig()
export const createGarudamonVoxelRig = () => createAvianVoxelRig(GARUDAMON)
export const createPhoenixmonVoxelRig = () => createAvianVoxelRig(PHOENIXMON)
