import { createRoundVoxelRig } from './koromonModel'
import { createVoxelBipedProjectile } from './voxelBipedProjectile'
import { createVoxelBipedRig } from './voxelBipedRig'
import { VoxelGrid } from './voxelBuilder'
import { ellipsoid, named, sweptWing, voxelLine } from './voxelSculpt'

type EnergyColors = readonly [core: string, mid: string, edge: string]

// Motimon desenhado em grade 2x mais fina (voxel 0,0625): corpo alto e
// macio de fantasminha, saia ondulada de protuberâncias na base, bracinhos
// curtos com garrinhas escuras e olhos grandes marrom-escuros, como na
// folha de referência do anime.
export function createMotimonVoxelRig() {
  const pink = '#F6B7CD'
  const pinkLight = '#FBD9E6'
  const pinkMid = '#F09FBE'
  const pinkDark = '#E483A9'
  const claw = '#6E5A64'
  const eyeOutline = '#3E1E2E'
  const eyeDark = '#4A2438'
  const eyeBrown = '#6E3549'
  const pupil = '#160A10'
  const white = '#FFFFFF'
  const mouthDark = '#7E2A44'
  const tongue = '#E85D75'

  // z da superfície frontal do corpo em (x, y), a partir dos elipsoides.
  const frontZ = (x: number, y: number): number => {
    const main = 8.5 * Math.sqrt(Math.max(0, 1 - (x / 8.5) ** 2 - ((y - 12.5) / 10.5) ** 2))
    const lower = 9 * Math.sqrt(Math.max(0, 1 - (x / 9) ** 2 - ((y - 6) / 6) ** 2))
    const belly = 6 + 4 * Math.sqrt(Math.max(0, 1 - (x / 5) ** 2 - ((y - 7) / 4) ** 2))
    return Math.round(Math.max(main, lower, belly))
  }

  const body = ellipsoid(new VoxelGrid(), [0, 12.5, 0], [8.5, 10.5, 8.5], pink)
  ellipsoid(body, [0, 6, 0], [9, 6, 9], pink)
  ellipsoid(body, [0, 7, 6], [5, 4, 4], pink)
  // luz suave no topo/frente e sombra na base
  ellipsoid(body, [0, 18, 1], [5, 4.5, 5], pinkLight)
  ellipsoid(body, [0, 2.2, 0], [8.6, 2.6, 8.6], pinkMid)

  // saia ondulada: protuberâncias ao redor da base (ele "anda" sobre elas)
  for (let i = 0; i < 9; i++) {
    const angle = (i / 9) * Math.PI * 2 + 0.35
    const x = Math.cos(angle) * 7.4
    const z = Math.sin(angle) * 7.2
    ellipsoid(body, [x, 1.1, z], [2.5, 1.9, 2.5], i % 2 ? pinkMid : pink)
  }

  // bracinhos curtos inclinados para baixo/fora, com 3 garrinhas escuras
  for (const side of [-1, 1] as const) {
    voxelLine(body, [side * 7.2, 10.5, 0.5], [side * 11.2, 7.8, 1.6], pink, 2.1)
    ellipsoid(body, [side * 11.4, 7.6, 1.7], [2, 1.8, 2], pink)
    for (const spread of [-1, 0, 1]) {
      voxelLine(
        body,
        [side * 12.4, 7.2, 1.7 + spread * 1.3],
        [side * 13.6, 6.2, 1.7 + spread * 1.7],
        claw,
        0.65,
      )
    }
  }

  // olhos grandes e redondos marrom-escuros, pupila e brilhos
  for (const side of [-1, 1] as const) {
    const cx = side * 3.8
    const rows: Array<[number, number]> = [
      [17, 1],
      [16, 2],
      [15, 2.4],
      [14, 2.4],
      [13, 2],
      [12, 1],
    ]
    for (const [y, half] of rows) {
      for (let dx = -Math.floor(half); dx <= Math.floor(half); dx++) {
        const x = Math.round(cx + dx)
        const edge = Math.abs(dx) >= half - 0.5 || y === 17 || y === 12
        const color = edge ? eyeOutline : y >= 15 ? eyeDark : eyeBrown
        body.set(x, y, frontZ(x, y), color)
      }
    }
    const px = Math.round(cx)
    for (const y of [13, 14, 15]) body.set(px, y, frontZ(px, y), pupil)
    body.set(px - side, 16, frontZ(px - side, 16), white)
    body.set(px + side, 13, frontZ(px + side, 13), white)
  }

  // narizinho saliente entre os olhos e a boca
  ellipsoid(body, [0, 11.8, frontZ(0, 12) - 0.3], [1.2, 0.9, 1], pinkLight)

  // boca aberta e feliz: interior escuro com língua vermelha
  for (let x = -2; x <= 2; x++) {
    body.set(x, 10, frontZ(x, 10), Math.abs(x) <= 1 ? mouthDark : pinkDark)
    body.set(x, 9, frontZ(x, 9), Math.abs(x) <= 1 ? tongue : mouthDark)
  }
  body.set(0, 8, frontZ(0, 8), pinkDark)

  const jaw = new VoxelGrid()
  ellipsoid(jaw, [0, 2, 2.4], [3.4, 1.6, 2.2], pink)
  jaw.box(-2, 3, 1, 2, 3, 3, tongue)

  return createRoundVoxelRig({
    body,
    jaw,
    voxelSize: 0.0625,
    groundLift: -0.03125,
    bubbleColors: ['#FFFFFF', '#FBCFE8', '#F472B6'],
    bubbleTravel: 7.5,
  })
}

// Tentomon desenhado em grade 2x mais fina (voxel 0,0335), fiel à folha
// de referência do anime: carapaça vermelha com manchas cinza e espinho
// no topo, olhos ovais verde-lima, antenas laranja onduladas como raios,
// mandíbulas cinza segmentadas, abdômen bege segmentado e três pares de
// patas vermelhas com garras cinza.
export function createTentomonVoxelRig() {
  const size = 0.0335
  const red = '#DE3A4C'
  const redLight = '#F0566A'
  const redShadow = '#B02A3E'
  const redDark = '#8E2436'
  const gray = '#7E8894'
  const grayLight = '#9AA3AE'
  const grayDark = '#565E68'
  const tan = '#C2A257'
  const tanLight = '#DCC078'
  const tanShadow = '#85682C'
  const lime = '#B9D92E'
  const limeLight = '#D8EE6B'
  const limeShadow = '#8FBF2A'
  const orange = '#F59A1B'
  const yellow = '#FFC21F'
  const ink = '#2B2329'
  const wingPale = '#C9CFDA'

  // corpo/abdômen bege segmentado, visível na frente abaixo da cabeça
  const body = ellipsoid(new VoxelGrid(), [0, 9, 0], [7.8, 9.5, 6.8], tan)
  ellipsoid(body, [0, 12, 2.6], [6.9, 6.4, 5], tanLight)
  for (const y of [3.5, 7, 10.5, 14]) {
    ellipsoid(body, [0, y, 4.6], [6.5 - Math.abs(y - 9) * 0.22, 0.85, 3.2], tanShadow)
  }
  voxelLine(body, [0, 1, 6.8], [0, 15, 7.4], tanShadow, 0.55)

  // carapaça: cúpula vermelha atrás/acima, manchas cinza e espinhos
  const carapace = ellipsoid(new VoxelGrid(), [0, 14, -5], [13, 14, 9], red)
  ellipsoid(carapace, [0, 19, -4], [10.5, 9.5, 7.6], redLight)
  ellipsoid(carapace, [0, 4.5, -5.5], [11.5, 5, 8], redShadow)
  // costura central nas costas
  for (let y = 3; y <= 25; y++) {
    const t = (y - 14) / 14
    const z = Math.round(-5 - 9 * Math.sqrt(Math.max(0, 1 - t * t)))
    carapace.set(0, y, z, redDark)
  }
  for (const side of [-1, 1]) {
    // três manchas cinza redondas de cada lado
    ellipsoid(carapace, [side * 9.2, 20, -6], [2.6, 3.4, 3.4], gray)
    ellipsoid(carapace, [side * 10.4, 12.5, -7.5], [2.6, 3.6, 3.6], gray)
    ellipsoid(carapace, [side * 8.8, 5.5, -9], [2.4, 3, 3.2], gray)
    ellipsoid(carapace, [side * 10.2, 21, -5.4], [1.4, 1.8, 1.8], grayLight)
    // espinhos cinza nos cantos frontais superiores
    voxelLine(carapace, [side * 9.5, 23.5, -2], [side * 10.6, 26.6, -2.8], gray, 1.35)
    voxelLine(carapace, [side * 10.6, 26.6, -2.8], [side * 10.9, 27.8, -3.2], grayDark, 0.8)
  }
  // espinho cônico cinza no topo central
  voxelLine(carapace, [0, 26.8, -5], [0, 30, -5.5], gray, 2)
  voxelLine(carapace, [0, 30, -5.5], [0, 31.8, -5.8], grayDark, 0.95)

  // cabeça vermelha com olhos ovais verde-lima enormes
  const head = ellipsoid(new VoxelGrid(), [0, 2, 2], [10.5, 8.5, 8], red)
  ellipsoid(head, [0, 5.5, 3.5], [8.6, 5.4, 6.4], redLight)
  ellipsoid(head, [0, -4.5, 3], [8.8, 3.6, 6.6], redShadow)
  for (const side of [-1, 1]) {
    ellipsoid(head, [side * 5.6, 2.6, 7.6], [3.9, 5.4, 3.4], limeShadow)
    ellipsoid(head, [side * 5.6, 3, 8.6], [3.5, 5, 2.8], lime)
    ellipsoid(head, [side * 4.9, 5.6, 10.2], [1.7, 2.2, 1.2], limeLight)
    head.set(side * 4, 7, 10.6, '#F4FAD0').set(side * 5, 7.6, 10.2, '#F4FAD0')
    // mandíbulas cinza segmentadas abaixo dos olhos
    for (let i = 0; i < 3; i++) {
      voxelLine(
        head,
        [side * (2.6 + i * 0.5), -3.4 - i * 1.7, 8.6 - i * 0.4],
        [side * (6.4 - i * 0.4), -3.8 - i * 1.7, 8.2 - i * 0.4],
        i % 2 ? grayDark : gray,
        1.05,
      )
    }
  }
  // marquinhas pretas entre os olhos
  for (const side of [-1, 1]) {
    head.box(side > 0 ? 1 : -2, 1, 10, side > 0 ? 2 : -1, 1, 10, ink)
    head.box(side > 0 ? 1 : -2, -1, 10, side > 0 ? 2 : -1, -1, 10, ink)
  }
  const jaw = ellipsoid(new VoxelGrid(), [0, 0, 1.5], [3.4, 1.5, 3.4], tan)
    .set(0, 0, 4, tanShadow)

  // antenas laranja onduladas como raios
  const antenna = (side: number) => {
    const grid = new VoxelGrid()
    const points: Array<[number, number, number]> = [
      [0, 0, 0],
      [side * 1.6, 4.5, -0.4],
      [side * 4.6, 7.5, -0.8],
      [side * 3.4, 11.5, -1.2],
      [side * 6.4, 15, -1.6],
      [side * 10.5, 17.5, -2],
      [side * 13.5, 20.5, -2.4],
    ]
    for (let i = 0; i < points.length - 1; i++) {
      voxelLine(grid, points[i], points[i + 1], i >= 4 ? yellow : orange, 0.82 - i * 0.07)
    }
    return grid
  }
  // patas dianteiras: segmento vermelho longo e uma garra cinza grande
  const foreleg = (side: number) => {
    const grid = voxelLine(new VoxelGrid(), [0, 0, 0], [side * 5.5, -2.5, 2.5], red, 2.7)
    ellipsoid(grid, [side * 6, -3, 3], [3, 2.8, 3], redLight)
    voxelLine(grid, [side * 6, -3, 3], [side * 9, -8, 5], red, 2.9)
    voxelLine(grid, [side * 9, -8, 5], [side * 10.4, -11, 6], gray, 2.1)
    voxelLine(grid, [side * 10.4, -11, 6], [side * 11.2, -14, 6.6], grayDark, 1.15)
    return grid
  }
  // patas do meio: bracinhos curtos com mãozinha de dedos cinza
  const middleLeg = (side: number) => {
    const grid = voxelLine(new VoxelGrid(), [0, 0, 0], [side * 4.5, -3.5, 2.5], red, 2.3)
    ellipsoid(grid, [side * 5.2, -4.2, 3.2], [2.7, 2.4, 2.7], redLight)
    for (const finger of [-1.8, -0.6, 0.6, 1.8]) {
      voxelLine(
        grid,
        [side * 5.2 + finger, -5.8, 4.6],
        [side * 5.6 + finger * 1.25, -9, 5.8],
        gray,
        0.85,
      )
      grid.set(Math.round(side * 5.6 + finger * 1.25), -10, 6, grayDark)
    }
    return grid
  }
  // patas traseiras: perna vermelha e pé com quatro dedos cinza
  const hindleg = (side: number) => {
    const grid = voxelLine(new VoxelGrid(), [0, 0, 0], [side * 2.5, -5, 1], red, 3.1)
    voxelLine(grid, [side * 2.5, -5, 1], [side * 3.2, -9.5, 2], redShadow, 2.8)
    ellipsoid(grid, [side * 3.4, -10.4, 2.6], [3.4, 1.8, 3.6], red)
    for (const toe of [-2.6, -0.9, 0.9, 2.6]) {
      voxelLine(grid, [side * 3.4 + toe, -11.4, 4.6], [side * 3.8 + toe * 1.4, -12, 7.8], gray, 0.9)
      grid.set(Math.round(side * 3.8 + toe * 1.45), -12, 9, grayDark)
    }
    voxelLine(grid, [side * 1, -11.2, 0.5], [side * 0.2, -11.6, -2.6], gray, 0.85)
    return grid
  }
  // asas translúcidas recolhidas sob a carapaça, só espiando atrás
  const wing = (side: number) => {
    const grid = new VoxelGrid()
    for (let i = 0; i <= 6; i++) {
      const chord = Math.round(3.2 * Math.sin((i / 6) * Math.PI * 0.92))
      grid.box(side * i * 0.55, -i * 0.85 - chord, -i, side * i * 0.55, -i * 0.85, -i, wingPale)
      grid.set(side * i * 0.55, -i * 0.85, -i, grayLight)
    }
    return grid
  }

  return createVoxelBipedRig(
    (root, add) => {
      const torso = add(root, [0, 12, 0], body)
      const h = add(torso, [0, 15, 3], head)
      named(add(torso, [0, 0, 0], carapace), 'spotted-carapace')
      for (const side of [-1, 1]) {
        add(h, [side * 3.5, 8.5, 5], antenna(side))
        named(add(torso, [side * 8.6, 15, 3.5], foreleg(side)), 'hooked-foreleg')
      }
      return {
        torso,
        head: h,
        jaw: add(h, [0, -6.5, 6], jaw),
        arms: [
          named(add(torso, [9.2, 7.5, 2.5], middleLeg(1)), 'middle-hand'),
          named(add(torso, [-9.2, 7.5, 2.5], middleLeg(-1)), 'middle-hand'),
        ],
        legs: [
          named(add(root, [5.2, 12.5, 0], hindleg(1)), 'clawed-hindleg'),
          named(add(root, [-5.2, 12.5, 0], hindleg(-1)), 'clawed-hindleg'),
        ],
        wings: [
          add(torso, [8.5, 15, -9], wing(1)),
          add(torso, [-8.5, 15, -9], wing(-1)),
        ],
      }
    },
    {
      voxelSize: size,
      propScale: 2,
      mouth: [0, -4, 13],
      chest: [0, 10, 9],
      grip: [0, 1, 9],
      special: insectSpecial(size * 2, ['#FEF08A', '#38BDF8', '#2563EB'], 4),
    }
  )
}

interface InsectDesign {
  tier: 'champion' | 'ultimate' | 'mega'
  voxelSize: number
  legLength: number
  shoulder: number
  shellHeight: number
  shell: string
  shellShade: string
  bodyColor: string
  limbColor: string
  hornColor: string
  metalEdge: string
  eyeColor: string
  wingColor: string
  energy: EnergyColors
  spin: number
}

const HERCULES_KABUTERIMON: InsectDesign = {
  tier: 'mega',
  voxelSize: 0.076,
  legLength: 8.5,
  shoulder: 6.35,
  shellHeight: 6.25,
  shell: '#D6A348',
  shellShade: '#865B34',
  bodyColor: '#5C503F',
  limbColor: '#956839',
  hornColor: '#C49448',
  metalEdge: '#F6D98A',
  eyeColor: '#AD5360',
  wingColor: '#D8C39A',
  energy: ['#FFFFFF', '#FDE047', '#F59E0B'],
  spin: 2,
}

function insectTorso(d: InsectDesign): VoxelGrid {
  const g = ellipsoid(new VoxelGrid(), [0, 4.5, 0], [d.shoulder - 0.6, 5.1, 3.48], d.bodyColor)
  ellipsoid(g, [0, 5.1, -3.05], [d.shoulder + 0.75, d.shellHeight, 4.7], d.shell)
  voxelLine(g, [0, 1.15, -6.2], [0, 8.5, -7.4], d.shellShade, 1.06)
  voxelLine(g, [0, 8.5, -7.4], [0, 10.65, -4.35], d.shellShade, 1.06)
  for (const side of [-1, 1]) {
    voxelLine(g, [side * 2.2, 9.3, -4.85], [side * (d.shoulder - 0.45), 6.45, -5.4], d.shellShade, 1.13)
    voxelLine(g, [side * (d.shoulder - 0.4), 6.55, -5.4], [side * (d.shoulder - 0.95), 3.1, -5.1], d.shellShade)
    ellipsoid(g, [side * (d.shoulder - 1.14), 7.55, 1.1], [2.05, 2.15, 2.5], d.shell)
    voxelLine(g, [side * 1.17, 7.95, 3.02], [side * (d.shoulder - 0.7), 6.58, 2.85], d.hornColor, 1.1)
  }
  for (const [height, width] of [[6.2, 3.5], [4.72, 3.2], [3.1, 2.72], [1.55, 2.1]]) {
    ellipsoid(g, [0, height - 0.35, 2.85], [width, 1.21, 1.15], d.shellShade)
    ellipsoid(g, [0, height, 3.34], [width - 0.4, 0.75, 0.96], d.tier === 'ultimate' ? '#B68891' : d.shell)
  }
  return g
}

function insectHead(d: InsectDesign): VoxelGrid {
  const g = ellipsoid(new VoxelGrid(), [0, 2.65, -0.35], [4.15, 3.65, 3.65], d.shellShade)
  ellipsoid(g, [0, 2.9, 1.45], [3.51, 3.23, 2.85], d.hornColor)
  ellipsoid(g, [0, 0.7, 2.9], [2.52, 1.7, 1.92], d.bodyColor)

  for (const side of [-1, 1]) {
    voxelLine(g, [side * 1.2, 3.1, 3.95], [side * 3.1, 4.15, 3.2], '#383244', 1.06)
    g.set(side * 2, 3, 5, d.eyeColor).set(side * 3, 4, 4, d.eyeColor)
    voxelLine(g, [side * 1.1, 4.05, 3.85], [side * 3.2, 5.06, 2.28], d.metalEdge, 1.11)
    voxelLine(g, [side * 2.05, 0.3, 3.75], [side * 3.28, 0.9, 4.8], d.hornColor, 1.11)
    voxelLine(g, [side * 3.28, 0.9, 4.8], [side * 2.6, 1.7, 5.79], d.metalEdge)
    g.set(side, 0, 5, d.metalEdge)
  }
  return g
}

function insectHorn(d: InsectDesign): VoxelGrid {
  const heavy = d.tier === 'ultimate'
  const g = voxelLine(new VoxelGrid(), [0, 4, 1.4], [0, 7.0, 3.5], d.hornColor, heavy ? 2.1 : 1.52)
  if (d.tier === 'champion') {
    voxelLine(g, [0, 6.8, 3.5], [0, 9.0, 5.85], d.hornColor, 1.18)
    for (const side of [-1, 1]) {
      voxelLine(g, [0, 8.8, 5.9], [side * 1.5, 10.5, 7.05], d.metalEdge, 1.06)
      g.set(side * 2, 11, 7, d.metalEdge)
    }
  } else {
    const tip = heavy ? 10.4 : 7.8
    voxelLine(g, [0, 6.7, 3.45], [0, 8.15, tip - 2.0], d.hornColor, heavy ? 1.56 : 1.25)
    voxelLine(g, [0, 8.1, tip - 2], [0, heavy ? 10.45 : 9.15, tip], d.metalEdge, 1.16)
    voxelLine(g, [0, 6, 4.4], [0, 7.35, tip - 0.35], d.shellShade)
    g.set(0, heavy ? 11 : 10, tip + 0.8, d.metalEdge)
  }
  return g
}

function headPincer(d: InsectDesign, side: number): VoxelGrid {
  const g = voxelLine(new VoxelGrid(), [side * 2.7, 0.45, 1.65], [side * 5.1, 1.25, 4.15], d.hornColor, 1.84)
  voxelLine(g, [side * 5.1, 1.25, 4.15], [side * 5.2, 2.55, 7.15], d.hornColor, 1.49)
  voxelLine(g, [side * 5.2, 2.55, 7.15], [side * 3.1, 4.1, 9.3], d.metalEdge, 1.09)
  for (const tooth of [4, 6, 8]) g.set(side * (tooth === 8 ? 3 : 4), 2, tooth, d.metalEdge)
  return g
}

function insectArm(d: InsectDesign, side: number, upper: boolean): VoxelGrid {
  const reach = upper ? (d.tier === 'champion' ? 3.5 : 4.7) : 2.9
  const wrist = upper ? -1.12 : -3.72
  const thickness = upper && d.tier !== 'champion' ? 1.93 : 1.45
  const g = ellipsoid(new VoxelGrid(), [side * 0.4, 0.1, 0.1], [thickness, 1.85, 1.85], d.shell)
  voxelLine(g, [side * 0.68, 0, 0], [side * reach, wrist, 2.7], d.limbColor, thickness)
  ellipsoid(g, [side * reach, wrist, 2.6], [1.8, 1.44, 1.82], d.shellShade)
  for (const finger of [-1, 0, 1]) {
    const x = side * reach + finger
    voxelLine(g, [x, wrist - 0.1, 3], [x + side * 0.65, wrist + (upper ? 0.55 : -0.65), 4.6], d.hornColor, 1.01)
    g.set(x + side * 0.5, wrist + (upper ? 1.55 : -0.3), 5.5 - Math.abs(finger), d.metalEdge)
  }
  return g
}

function insectLeg(d: InsectDesign, side: number): VoxelGrid {
  const ankle = -d.legLength + 0.5
  const g = ellipsoid(new VoxelGrid(), [side * 0.55, -1.8, 0], [2.25, 3.04, 2.1], d.shellShade)
  voxelLine(g, [side * 0.5, -2.9, -0.15], [side * 0.55, ankle + 1.6, 1.15], d.limbColor, 1.55)
  ellipsoid(g, [side * 0.35, ankle + 0.9, 1.45], [2.2, 1.59, 2.67], d.shell)
  for (const toe of [-1, 0, 1]) {
    const reach = 4.25 - Math.abs(toe)
    voxelLine(g, [toe, ankle + 1, 2.4], [toe * 2, ankle, reach], d.hornColor)
    g.set(toe * 2, ankle, reach + 1, d.metalEdge)
  }
  return g
}

function insectWing(d: InsectDesign, side: number): VoxelGrid {
  const span = d.tier === 'champion' ? 12 : 15
  const rise = d.tier === 'mega' ? 9 : 6
  const g = sweptWing(side, span, rise, 6, d.shellShade, d.wingColor, d.hornColor, 'membrane')
  for (let x = 4; x <= span; x += 4) {
    const y = Math.round(rise * Math.sin(x / span * Math.PI * 0.58))
    const z = -Math.floor(x * 0.37)
    voxelLine(g, [side * (x - 2), y - 1, z], [side * (x + 1), y - 5, z - 2], d.shellShade)
  }
  return g
}

function insectSpecial(size: number, energy: EnergyColors, spin: number) {
  return createVoxelBipedProjectile({
    grid: new VoxelGrid()
      .box(-2, -2, -2, 2, 2, 2, energy[1])
      .box(-3, 0, 0, 3, 0, 0, energy[0])
      .box(0, -3, 0, 0, 3, 0, energy[0])
      .set(0, 0, 3, energy[2]),
    size,
    colors: energy,
    joint: 'torso',
    origins: [[0, 0.48, 0.56]],
    range: 0.92,
    spin,
  })
}

function createInsectRig(d: InsectDesign) {
  return createVoxelBipedRig(
    (body, add) => {
      const torso = add(body, [0, d.legLength, 0], insectTorso(d))
      const head = add(torso, [0, 9.65, 1.18], insectHead(d))
      const hornName = d.tier === 'champion' ? 'forked-horn' : d.tier === 'ultimate' ? 'heavy-horn' : 'crown-horn'
      named(add(head, [0, 0, 0], insectHorn(d)), hornName)
      const jaw = add(
        head,
        [0, -0.8, 2.6],
        ellipsoid(new VoxelGrid(), [0, 0, 1.44], [1.68, 0.8, 1.85], d.bodyColor)
          .set(0, 0, 3, '#804758')
      )
      for (const side of [-1, 1]) {
        named(add(torso, [side * (d.shoulder - 1), 4.2, 0.42], insectArm(d, side, false)), 'middle-claw')
        if (d.tier === 'mega') named(add(head, [0, 0, 0], headPincer(d, side)), 'head-pincer')
      }
      const arm = (side: number) => named(
        add(torso, [side * (d.shoulder - 0.6), 8.0, 0.25], insectArm(d, side, true)),
        'upper-claw'
      )
      const leg = (side: number) => add(body, [side * (d.shoulder * 0.6), d.legLength, 0], insectLeg(d, side))
      return {
        torso,
        head,
        jaw,
        arms: [arm(1), arm(-1)],
        legs: [leg(1), leg(-1)],
        wings: [
          add(torso, [d.shoulder - 0.9, 7.7, -4.45], insectWing(d, 1)),
          add(torso, [-d.shoulder + 0.9, 7.7, -4.45], insectWing(d, -1)),
        ],
      }
    },
    {
      voxelSize: d.voxelSize,
      mouth: [0, 0.4, 7.15],
      chest: [0, d.legLength + 5.3, 8.8],
      grip: [0, 5.75, 8.25],
      special: insectSpecial(d.voxelSize, d.energy, d.spin),
    }
  )
}

// Kabuterimon desenhado em grade 2x mais fina (voxel 0,03), fiel à
// referência composta oficial (arte do Reference Book + modelos DSR,
// Encounters, Survive, New Century e Source Code): capacete metálico
// escuro com chifre único enorme e curvo, boca vermelha enorme com
// presas e língua, corpo azul royal esguio com abdômen segmentado
// escuro, quatro braços finos com garras longas, pernas digitígradas
// com pés enormes de três dedos e quatro asas creme de borda azul.
export function createKabuterimonVoxelRig() {
  const size = 0.03
  const blue = '#3346B4'
  const blueLight = '#5A6EDC'
  const blueShadow = '#27398C'
  const blueDark = '#141F52'
  const helmet = '#4A5058'
  const helmetLight = '#707882'
  const helmetDark = '#22262D'
  const segment = '#3D434D'
  const segmentLight = '#454C57'
  const mouthRed = '#C1273D'
  const mouthDark = '#7E1626'
  const tongue = '#E85D8A'
  const fang = '#F5EFE0'
  const eyeRed = '#E8382A'
  const wingCream = '#F2E3BC'
  const wingPale = '#FAF0D4'
  const wingVein = '#DCC79C'

  // tronco esguio: peito azul, cintura segmentada escura, quadril azul
  const torsoGrid = ellipsoid(new VoxelGrid(), [0, 19, 0], [8.6, 6.4, 6.2], blue)
  ellipsoid(torsoGrid, [0, 21.5, 1.6], [7.4, 4.6, 5], blueLight)
  ellipsoid(torsoGrid, [0, 3.5, 0], [7.2, 5, 5.6], blue)
  ellipsoid(torsoGrid, [0, 1, 1.2], [5.6, 3.4, 4.4], blueShadow)
  // abdômen segmentado escuro na frente da cintura
  for (let i = 0; i < 4; i++) {
    const y = 7.5 + i * 2.9
    ellipsoid(torsoGrid, [0, y, 2.2], [5.4 - Math.abs(i - 1.5) * 0.5, 1.7, 3.6], i % 2 ? segment : segmentLight)
  }
  voxelLine(torsoGrid, [0, 6, 5.6], [0, 17, 6], helmetDark, 0.5)
  // placas do peito com sulco central
  for (const side of [-1, 1]) {
    ellipsoid(torsoGrid, [side * 3.9, 19.5, 4.6], [3.9, 4.4, 2.6], blueLight)
    ellipsoid(torsoGrid, [side * 9.4, 22, 0.4], [3.4, 3.8, 3.8], blue)
    ellipsoid(torsoGrid, [side * 9.8, 23.6, 1.2], [2.5, 2.4, 2.8], blueLight)
  }
  voxelLine(torsoGrid, [0, 15.5, 6.4], [0, 23, 6], blueDark, 0.6)
  // carapaça das costas segmentada
  ellipsoid(torsoGrid, [0, 14, -4.6], [7.8, 10.5, 3.8], blueShadow)
  for (const y of [7, 11, 15, 19]) {
    voxelLine(torsoGrid, [-6.4, y, -7.2], [6.4, y, -7.2], blueDark, 0.75)
  }
  voxelLine(torsoGrid, [0, 4.5, -7.8], [0, 23.5, -7], blueDark, 0.8)
  // ferrão cinza apontando para baixo entre as pernas
  voxelLine(torsoGrid, [0, 0.5, 2.6], [0, -4.5, 3.4], helmetLight, 1.15)
  voxelLine(torsoGrid, [0, -4.5, 3.4], [0, -7, 3.8], helmet, 0.6)

  // cabeça: capacete metálico escuro sobre boca vermelha enorme
  const head = ellipsoid(new VoxelGrid(), [0, 4.5, -0.8], [8.6, 7, 8], helmet)
  ellipsoid(head, [0, 7.8, 0.6], [7, 4.2, 6.2], helmetLight)
  ellipsoid(head, [0, 1.2, -3.4], [7, 4.6, 4.6], helmetDark)
  // crista traseira do capacete e espinho pequeno atrás do chifre
  voxelLine(head, [0, 8.5, -4.5], [0, 12.5, -6.5], helmet, 1.5)
  voxelLine(head, [0, 12.5, -6.5], [0, 14.5, -7.4], helmetDark, 0.75)
  for (const side of [-1, 1]) {
    // respiradouros laterais do capacete
    for (let i = 0; i < 3; i++) {
      head.box(side * 7.2, 5.6 - i * 1.9, 1.6, side * 7.2, 6.4 - i * 1.9, 4.6, helmetDark)
    }
    // espinhos das bochechas
    voxelLine(head, [side * 6.8, 0.5, 2.5], [side * 9.2, -0.6, 3.4], helmet, 1.05)
    // olhos vermelhos brilhantes sob a borda do capacete
    ellipsoid(head, [side * 5.2, 2.7, 6.1], [1.25, 1.5, 1.2], eyeRed)
    head.set(side * 4.9, 3.4, 7.1, '#FFB199')
  }
  // boca aberta: interior vermelho, língua rosa e presas
  ellipsoid(head, [0, -0.8, 4.8], [5.9, 4.6, 3.8], mouthDark)
  ellipsoid(head, [0, -0.2, 6.4], [5, 3.7, 2.8], mouthRed)
  ellipsoid(head, [0, -2.6, 6.6], [2.5, 1.5, 2.2], tongue)
  for (const side of [-1, 1]) {
    voxelLine(head, [side * 4.4, 1.8, 7.8], [side * 4.6, -0.6, 8.4], fang, 0.58)
    voxelLine(head, [side * 1.9, 2.2, 8.2], [side * 2, 0.8, 8.6], fang, 0.45)
  }
  const jaw = ellipsoid(new VoxelGrid(), [0, 0, 1.6], [4.2, 1.7, 3.8], helmetDark)
  ellipsoid(jaw, [0, 0.9, 3.4], [2.4, 1.1, 2.2], tongue)
  for (const side of [-1, 1]) {
    voxelLine(jaw, [side * 3.6, 0.8, 4.6], [side * 3.8, 2.8, 5.2], fang, 0.55)
    voxelLine(jaw, [side * 1.6, 0.9, 5.2], [side * 1.7, 2.4, 5.6], fang, 0.42)
  }

  // chifre único enorme, curvo para cima e para a frente, com nervuras
  const horn = new VoxelGrid()
  const hornPath: Array<[number, number, number, number]> = [
    [0, 6.5, 4.2, 3.5],
    [0, 10.5, 6.4, 3],
    [0, 14.5, 8.2, 2.45],
    [0, 18.5, 9.6, 1.9],
    [0, 22, 10, 1.25],
    [0, 25, 10.2, 0.8],
    [0, 27.2, 10, 0.42],
  ]
  for (let i = 0; i < hornPath.length - 1; i++) {
    const [x0, y0, z0, r0] = hornPath[i]
    voxelLine(horn, [x0, y0, z0], hornPath[i + 1].slice(0, 3) as [number, number, number], i % 2 ? helmet : helmetLight, r0)
  }

  // braços finos e longos com mãos de garras compridas
  const arm = (side: number, upper: boolean) => {
    const grid = new VoxelGrid()
    const elbow: [number, number, number] = upper ? [side * 12, -7, 2.5] : [side * 11, -8.5, 3.5]
    const wrist: [number, number, number] = upper ? [side * 19, -15, 6] : [side * 17.5, -17, 7]
    ellipsoid(grid, [0, 0, 0], [3.1, 3.3, 3.3], blue)
    voxelLine(grid, [0, 0, 0], elbow, blue, 1.85)
    ellipsoid(grid, elbow, [2.5, 2.5, 2.5], blueShadow)
    voxelLine(grid, elbow, wrist, blue, 1.55)
    ellipsoid(grid, wrist, [2.7, 2.2, 3], blueShadow)
    // quatro dedos-garra longos e curvos
    for (const spread of [-2.6, -0.9, 0.9, 2.6]) {
      const base: [number, number, number] = [wrist[0] + spread, wrist[1] - 1.4, wrist[2] + 2.2]
      const mid: [number, number, number] = [wrist[0] + spread * 1.5 + side * 1.2, wrist[1] - 5.5, wrist[2] + 5]
      const tip: [number, number, number] = [wrist[0] + spread * 1.45 + side * 1.2, wrist[1] - 9, wrist[2] + 6.8]
      voxelLine(grid, base, mid, blueShadow, 0.95)
      voxelLine(grid, mid, tip, '#707A8C', 0.58)
    }
    // garra do polegar para dentro
    voxelLine(
      grid,
      [wrist[0] - side * 2.4, wrist[1] - 0.8, wrist[2] + 1.6],
      [wrist[0] - side * 5.4, wrist[1] - 4.6, wrist[2] + 4.6],
      helmetDark,
      0.66,
    )
    return grid
  }

  // pernas digitígradas musculosas com pés enormes de três dedos
  const leg = (side: number) => {
    const grid = new VoxelGrid()
    const knee: [number, number, number] = [side * 3.8, -15, 4.2]
    const ankle: [number, number, number] = [side * 1, -27.5, -0.6]
    ellipsoid(grid, [0, -2.5, 0], [4.4, 6.4, 4.8], blue)
    voxelLine(grid, [0, -3, 0.6], knee, blue, 3.3)
    // mancha segmentada escura na frente da coxa
    ellipsoid(grid, [side * 1.4, -8.5, 4.3], [2.3, 4.4, 1.5], segment)
    for (const y of [-12, -9.4, -6.8]) {
      voxelLine(grid, [side * 1.4 - 2.2, y, 5.6], [side * 1.4 + 2.2, y, 5.6], helmetDark, 0.5)
    }
    ellipsoid(grid, knee, [3.2, 3, 3.4], blueShadow)
    voxelLine(grid, knee, ankle, blue, 2.35)
    ellipsoid(grid, [side * 2.2, -21.5, 2.8], [1.9, 4.2, 1.5], segment)
    ellipsoid(grid, ankle, [2.9, 2.2, 3.2], blueShadow)
    // três dedos longos para a frente e um esporão atrás
    for (const toe of [-3.4, 0, 3.4]) {
      const base: [number, number, number] = [ankle[0] + toe, -29.2, 2.6]
      const mid: [number, number, number] = [ankle[0] + toe * 1.45, -29.8, 8.6]
      const tip: [number, number, number] = [ankle[0] + toe * 1.7, -29.6, 13.6 - Math.abs(toe) * 0.7]
      voxelLine(grid, base, mid, blue, 1.55)
      voxelLine(grid, mid, tip, blueShadow, 1.02)
      grid.set(Math.round(tip[0]), -29.4, Math.round(tip[2] + 1.4), helmetDark)
    }
    voxelLine(grid, [ankle[0], -29, -1.6], [ankle[0] - side * 0.8, -29.6, -6.4], blueShadow, 1.15)
    return grid
  }

  // quatro asas creme translúcidas de borda azul, em dois pares
  const wingPair = (side: number) => {
    const grid = new VoxelGrid()
    const membrane = (originY: number, span: number, rise: number, chord: number) => {
      for (let x = 0; x <= span; x++) {
        const ratio = x / span
        const top = originY + Math.round(rise * Math.sin(ratio * Math.PI * 0.62))
        const depth = Math.round(chord * Math.sin((0.16 + 0.84 * ratio) * Math.PI))
        const z = -Math.floor(x * 0.42)
        grid.box(side * x, top - depth, z, side * x, top, z, ratio > 0.55 ? wingPale : wingCream)
        // borda dianteira azul
        grid.set(side * x, top, z, blue)
        if (x % 2 === 0) grid.set(side * x, top + 1, z, blueLight)
        if (x % 6 === 0 && x > 0) {
          voxelLine(grid, [side * x, top - 2, z + 1], [side * (x - 3), top - depth + 1, z + 1], wingVein, 0.32)
        }
      }
    }
    membrane(2, 31, 17, 13)
    membrane(-6, 23, -3, 9)
    ellipsoid(grid, [0, 0, 0], [3, 4.4, 3], blueShadow)
    return grid
  }

  return createVoxelBipedRig(
    (root, add) => {
      const torso = add(root, [0, 30, 0], torsoGrid)
      const h = add(torso, [0, 25.5, 1.4], head)
      named(add(h, [0, 0, 0], horn), 'forked-horn')
      for (const side of [-1, 1]) {
        named(add(torso, [side * 8.2, 13.5, 1.2], arm(side, false)), 'middle-claw')
      }
      return {
        torso,
        head: h,
        jaw: add(h, [0, -4.6, 3.2], jaw),
        arms: [
          named(add(torso, [9.6, 21, 1], arm(1, true)), 'upper-claw'),
          named(add(torso, [-9.6, 21, 1], arm(-1, true)), 'upper-claw'),
        ],
        legs: [add(root, [6.4, 31.5, 0], leg(1)), add(root, [-6.4, 31.5, 0], leg(-1))],
        wings: [
          add(torso, [6.4, 21.5, -5.4], wingPair(1)),
          add(torso, [-6.4, 21.5, -5.4], wingPair(-1)),
        ],
      }
    },
    {
      voxelSize: size,
      propScale: 2.3,
      mouth: [0, -1.5, 10.5],
      chest: [0, 48, 8.5],
      grip: [0, 5, 13],
      special: insectSpecial(size * 2.3, ['#F0F9FF', '#38BDF8', '#1D4ED8'], 2.5),
    },
  )
}
// MegaKabuterimon (vermelho) desenhado em grade 2x mais fina (voxel
// 0,03), fiel à referência composta oficial (arte do Reference Book +
// modelos DSR, Encounters, New Century e Adventure PSP): chifre
// vermelho gigante em garfo/tridente, cabeça vermelha de focinho
// alongado com boca enorme de presas e língua, peito musculoso rosado,
// abdômen de costelas brancas com placa pélvica em V, carapaça vermelha
// em cúpula com domo ciano no topo, quatro braços vermelhos segmentados
// com garras azul-escuras enormes e pés azuis grandes de três dedos.
export function createMegaKabuterimonVoxelRig() {
  const size = 0.027
  const red = '#C1272D'
  const redLight = '#E0443A'
  const redShadow = '#8E1B26'
  const redDark = '#5E1220'
  const muscle = '#D96A72'
  const muscleLight = '#E88A90'
  const muscleShadow = '#B44A56'
  const bone = '#F2EAD8'
  const boneShadow = '#C4B393'
  const clawBlue = '#27356E'
  const clawBlueLight = '#3D519E'
  const clawDark = '#141D42'
  const cyan = '#57D6E8'
  const cyanLight = '#B2F2FA'
  const mouthDark = '#6E1220'
  const tongue = '#D95F7E'
  const fang = '#FFF6E0'
  const ink = '#2A0E14'
  const wingCream = '#EFE3C2'

  // tronco: peito musculoso rosado, costelas brancas e placa em V
  const torsoGrid = ellipsoid(new VoxelGrid(), [0, 20, 0], [9.6, 7, 6.6], muscle)
  ellipsoid(torsoGrid, [0, 22.5, 2], [8.2, 5.2, 5.2], muscleLight)
  for (const side of [-1, 1]) {
    ellipsoid(torsoGrid, [side * 4.6, 20.5, 4.8], [4.4, 4.8, 2.8], muscleLight)
    ellipsoid(torsoGrid, [side * 10.4, 23, 0.6], [3.8, 4.4, 4.2], muscle)
    ellipsoid(torsoGrid, [side * 10.8, 24.8, 1.4], [2.8, 2.6, 3], muscleLight)
  }
  voxelLine(torsoGrid, [0, 16.5, 6.8], [0, 24.5, 6.4], muscleShadow, 0.6)
  // abdômen de costelas brancas segmentadas
  for (let i = 0; i < 4; i++) {
    const y = 8 + i * 2.8
    ellipsoid(torsoGrid, [0, y, 1.8], [6.2 - Math.abs(i - 1.5) * 0.45, 1.65, 4.2], i % 2 ? boneShadow : bone)
    voxelLine(torsoGrid, [-5.6, y - 1.35, 5.2], [5.6, y - 1.35, 5.2], redDark, 0.5)
  }
  voxelLine(torsoGrid, [0, 6.5, 6], [0, 17, 6.6], boneShadow, 0.55)
  // quadril vermelho e placa pélvica branca em V
  ellipsoid(torsoGrid, [0, 2.5, 0], [7.6, 4.6, 5.8], red)
  ellipsoid(torsoGrid, [0, 0.5, 1.4], [5.8, 3.2, 4.6], redShadow)
  for (const side of [-1, 1]) {
    voxelLine(torsoGrid, [side * 5.6, 5.2, 5], [0, -0.6, 6.2], bone, 1.5)
    voxelLine(torsoGrid, [side * 5.6, 5.2, 5], [side * 2.8, 2.2, 6], bone, 1.1)
  }
  torsoGrid.set(0, -1.6, 6.2, bone)
  // carapaça em cúpula nas costas, até a metade das coxas
  ellipsoid(torsoGrid, [0, 13, -7.5], [14.2, 20, 8.6], redShadow)
  ellipsoid(torsoGrid, [0, 17, -8.6], [11.6, 15.5, 7], red)
  ellipsoid(torsoGrid, [0, 23, -8], [9, 9.5, 6.4], redLight)
  voxelLine(torsoGrid, [0, -5, -14.6], [0, 26, -14.2], redDark, 0.85)
  for (const side of [-1, 1]) {
    voxelLine(torsoGrid, [side * 6.5, -3, -13.6], [side * 7.5, 22, -13], redDark, 0.6)
    voxelLine(torsoGrid, [side * 11.8, 0, -10.5], [side * 12, 18, -10], redDark, 0.6)
  }
  // domo ciano no topo da carapaça, atrás da cabeça
  ellipsoid(torsoGrid, [0, 32.5, -5], [7.4, 4.8, 7.2], cyan)
  ellipsoid(torsoGrid, [-1.8, 35, -3.2], [3.8, 2.4, 4], cyanLight)

  // cabeça vermelha de focinho alongado, boca enorme e presas
  const head = ellipsoid(new VoxelGrid(), [0, 4, -1], [8.8, 7.2, 8.4], red)
  ellipsoid(head, [0, 7, 0.4], [6.2, 3.8, 6], redLight)
  ellipsoid(head, [0, 0.6, 6], [6, 4.8, 7], red)
  ellipsoid(head, [0, 2.6, 7.6], [4, 3, 4.4], redLight)
  // espinho pequeno no topo traseiro da cabeça
  voxelLine(head, [0, 8.6, -3.4], [0, 13.4, -6.4], red, 1.35)
  voxelLine(head, [0, 13.4, -6.4], [0, 15.2, -7.6], redShadow, 0.7)
  for (const side of [-1, 1]) {
    // respiradouros laterais da cabeça
    for (let i = 0; i < 3; i++) {
      head.box(side * 6.9, 5.8 - i * 2, 1.8, side * 6.9, 6.5 - i * 2, 5.2, redDark)
    }
    // crista sobre os olhos e olhos escuros com brilho vermelho
    voxelLine(head, [side * 3.4, 6.2, 6.4], [side * 6.6, 5.2, 4.6], redShadow, 1.1)
    ellipsoid(head, [side * 5.4, 3.4, 6.2], [1.35, 1.6, 1.3], ink)
    head.set(side * 5.1, 4.2, 7.3, '#E8382A')
    // bochechas musculosas
    ellipsoid(head, [side * 6.4, -0.6, 2.6], [2.6, 3.6, 3.6], muscle)
  }
  // boca aberta: interior escuro, língua e presas superiores
  ellipsoid(head, [0, -3, 7.4], [5.7, 4.2, 4.4], mouthDark)
  ellipsoid(head, [0, -4.6, 8.6], [2.5, 1.9, 3.4], tongue)
  for (const side of [-1, 1]) {
    voxelLine(head, [side * 3.9, -0.4, 9.4], [side * 4.1, -3.6, 10], fang, 0.62)
    voxelLine(head, [side * 1.7, -0.2, 10], [side * 1.8, -2.4, 10.4], fang, 0.48)
  }
  const jaw = ellipsoid(new VoxelGrid(), [0, 0, 2.4], [4, 1.8, 4.6], redShadow)
  ellipsoid(jaw, [0, 1, 4.6], [2.2, 1.2, 3], tongue)
  for (const side of [-1, 1]) {
    voxelLine(jaw, [side * 3.3, 0.9, 6], [side * 3.5, 3.6, 6.6], fang, 0.58)
    voxelLine(jaw, [side * 1.4, 1, 6.8], [side * 1.5, 3, 7.2], fang, 0.44)
  }

  // chifre gigante em garfo: haste longa e duas pontas com farpas
  const horn = new VoxelGrid()
  const stem: Array<[number, number, number, number]> = [
    [0, 4.5, 7.5, 3.3],
    [0, 8.5, 10.6, 2.8],
    [0, 12.5, 12.6, 2.35],
    [0, 16.5, 13.6, 2],
    [0, 19.5, 14, 1.85],
  ]
  for (let i = 0; i < stem.length - 1; i++) {
    voxelLine(horn, stem[i].slice(0, 3) as [number, number, number], stem[i + 1].slice(0, 3) as [number, number, number], i % 2 ? red : redLight, stem[i][3])
  }
  for (const side of [-1, 1]) {
    const prong: Array<[number, number, number, number]> = [
      [0, 19.5, 14, 2],
      [side * 5.6, 23, 14.2, 1.8],
      [side * 9.4, 27.5, 14.2, 1.45],
      [side * 11.2, 32.5, 14, 1],
      [side * 11.8, 36.5, 13.8, 0.5],
    ]
    for (let i = 0; i < prong.length - 1; i++) {
      voxelLine(horn, prong[i].slice(0, 3) as [number, number, number], prong[i + 1].slice(0, 3) as [number, number, number], i % 2 ? red : redLight, prong[i][3])
    }
    // farpas internas do garfo
    voxelLine(horn, [side * 6.8, 24.8, 14.2], [side * 4.4, 28.2, 14.2], red, 0.85)
    voxelLine(horn, [side * 9.8, 29.5, 14.2], [side * 7.6, 32.4, 14.2], red, 0.72)
  }
  // espinho central pequeno entre as pontas
  voxelLine(horn, [0, 19.5, 14], [0, 25, 14.1], red, 1.1)
  voxelLine(horn, [0, 25, 14.1], [0, 27.8, 14.1], redLight, 0.6)

  // braços vermelhos segmentados com garras azul-escuras enormes
  const arm = (side: number, upper: boolean) => {
    const grid = new VoxelGrid()
    const elbow: [number, number, number] = upper ? [side * 11, -8, 2.5] : [side * 10.5, -8.5, 3.5]
    const wrist: [number, number, number] = upper ? [side * 18, -17, 6.5] : [side * 16.5, -16.5, 7.5]
    ellipsoid(grid, [0, 0, 0], [3.6, 3.8, 3.8], muscle)
    // segmentos alternados do braço
    const segments = 4
    for (let i = 0; i < segments; i++) {
      const t0 = i / segments
      const t1 = (i + 1) / segments
      const a: [number, number, number] = [elbow[0] * t0, elbow[1] * t0, elbow[2] * t0]
      const b: [number, number, number] = [elbow[0] * t1, elbow[1] * t1, elbow[2] * t1]
      voxelLine(grid, a, b, i % 2 ? redShadow : red, 2.85 - i * 0.2)
      const c: [number, number, number] = [
        elbow[0] + (wrist[0] - elbow[0]) * t0,
        elbow[1] + (wrist[1] - elbow[1]) * t0,
        elbow[2] + (wrist[2] - elbow[2]) * t0,
      ]
      const d: [number, number, number] = [
        elbow[0] + (wrist[0] - elbow[0]) * t1,
        elbow[1] + (wrist[1] - elbow[1]) * t1,
        elbow[2] + (wrist[2] - elbow[2]) * t1,
      ]
      voxelLine(grid, c, d, i % 2 ? red : redShadow, 2.5 - i * 0.18)
    }
    ellipsoid(grid, elbow, [2.9, 2.9, 2.9], redShadow)
    ellipsoid(grid, wrist, [4, 3.2, 4.2], clawBlue)
    ellipsoid(grid, [wrist[0], wrist[1] + 1.6, wrist[2] + 0.6], [2.7, 1.8, 2.8], clawBlueLight)
    // quatro dedos-garra azuis longos e curvos
    for (const spread of [-3.9, -1.3, 1.3, 3.9]) {
      const base: [number, number, number] = [wrist[0] + spread, wrist[1] - 1.8, wrist[2] + 2.6]
      const mid: [number, number, number] = [wrist[0] + spread * 1.55 + side * 1.4, wrist[1] - 6.8, wrist[2] + 6]
      const tip: [number, number, number] = [wrist[0] + spread * 1.6 + side * 1.4, wrist[1] - 13, wrist[2] + 9]
      voxelLine(grid, base, mid, clawBlue, 1.42)
      voxelLine(grid, mid, tip, clawDark, 0.88)
    }
    // garra do polegar para dentro
    voxelLine(
      grid,
      [wrist[0] - side * 3, wrist[1] - 1, wrist[2] + 1.8],
      [wrist[0] - side * 6.8, wrist[1] - 5.8, wrist[2] + 5.6],
      clawDark,
      0.82,
    )
    return grid
  }

  // pernas vermelhas segmentadas com pés azuis enormes
  const leg = (side: number) => {
    const grid = new VoxelGrid()
    const knee: [number, number, number] = [side * 4, -15.5, 4.4]
    const ankle: [number, number, number] = [side * 1.2, -28, -0.4]
    ellipsoid(grid, [0, -2.5, 0], [5, 7, 5.4], red)
    ellipsoid(grid, [side * 1, -6, 2.6], [3.8, 5, 3.4], redLight)
    voxelLine(grid, [0, -3, 0.6], knee, red, 4.3)
    for (const t of [0.32, 0.58, 0.84]) {
      ellipsoid(
        grid,
        [knee[0] * t, -3 + (knee[1] + 3) * t, 0.6 + (knee[2] - 0.6) * t],
        [3.55 - t * 0.5, 1.1, 3.55 - t * 0.5],
        redShadow,
      )
    }
    ellipsoid(grid, knee, [3.6, 3.4, 3.8], redShadow)
    voxelLine(grid, knee, ankle, red, 3.2)
    for (const t of [0.3, 0.55, 0.8]) {
      ellipsoid(
        grid,
        [knee[0] + (ankle[0] - knee[0]) * t, knee[1] + (ankle[1] - knee[1]) * t, knee[2] + (ankle[2] - knee[2]) * t],
        [2.65 - t * 0.4, 1, 2.65 - t * 0.4],
        redShadow,
      )
    }
    ellipsoid(grid, ankle, [3.4, 2.6, 3.8], clawBlue)
    // três dedos azuis longos para a frente e um esporão atrás
    for (const toe of [-4.7, 0, 4.7]) {
      const base: [number, number, number] = [ankle[0] + toe, -29.8, 3]
      const mid: [number, number, number] = [ankle[0] + toe * 1.5, -30.6, 9.6]
      const tip: [number, number, number] = [ankle[0] + toe * 1.8, -30.3, 16.6 - Math.abs(toe) * 0.8]
      voxelLine(grid, base, mid, clawBlue, 2.2)
      voxelLine(grid, mid, tip, clawDark, 1.45)
    }
    voxelLine(grid, [ankle[0], -29.6, -2], [ankle[0] - side * 1, -30.2, -7.6], clawDark, 1.35)
    return grid
  }

  // pontas de asa creme recolhidas sob a carapaça, espiando atrás
  const wingTip = (side: number) => {
    const grid = new VoxelGrid()
    for (let i = 0; i <= 7; i++) {
      const chord = Math.round(3.6 * Math.sin((i / 7) * Math.PI * 0.9))
      grid.box(side * i * 0.5, -i * 1.15 - chord, -i * 0.8, side * i * 0.5, -i * 1.15, -i * 0.8, wingCream)
      grid.set(side * i * 0.5, -i * 1.15, -i * 0.8, redShadow)
    }
    return grid
  }

  return createVoxelBipedRig(
    (root, add) => {
      const torso = add(root, [0, 33, 0], torsoGrid)
      const h = add(torso, [0, 28, 3.2], head)
      named(add(h, [0, 0, 0], horn), 'heavy-horn')
      for (const side of [-1, 1]) {
        named(add(torso, [side * 9.4, 13.5, 1.6], arm(side, false)), 'middle-claw')
      }
      return {
        torso,
        head: h,
        jaw: add(h, [0, -6.2, 3.8], jaw),
        arms: [
          named(add(torso, [10.8, 22.5, 1.4], arm(1, true)), 'upper-claw'),
          named(add(torso, [-10.8, 22.5, 1.4], arm(-1, true)), 'upper-claw'),
        ],
        legs: [add(root, [7, 33.5, 0], leg(1)), add(root, [-7, 33.5, 0], leg(-1))],
        wings: [
          add(torso, [10.5, 10, -11], wingTip(1)),
          add(torso, [-10.5, 10, -11], wingTip(-1)),
        ],
      }
    },
    {
      voxelSize: size,
      propScale: 2.6,
      mouth: [0, -3.5, 12.5],
      chest: [0, 52, 9],
      grip: [0, 6, 14],
      special: insectSpecial(size * 2.6, ['#FFFBEB', '#FBBF24', '#DC2626'], 3),
    },
  )
}
export const createHerculesKabuterimonVoxelRig = () => createInsectRig(HERCULES_KABUTERIMON)
