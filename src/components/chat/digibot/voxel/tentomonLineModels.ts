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

export function createTentomonVoxelRig() {
  const size = 0.067
  const shellRed = '#D74245'
  const redShadow = '#9B3342'
  const redLight = '#F4665D'
  const plum = '#51495B'
  const ink = '#332E41'
  const gray = '#A9A2B1'
  const ivory = '#E6D8D0'

  const body = ellipsoid(new VoxelGrid(), [0, 4.65, 0.05], [4.1, 5.15, 3.15], plum)
  const abdomen = [
    { height: 7.3, width: 3.4, depth: 2.6 },
    { height: 5.25, width: 3.6, depth: 2.7 },
    { height: 3.15, width: 3.25, depth: 2.62 },
    { height: 1.15, width: 2.65, depth: 2.32 },
  ]
  for (const { height, width, depth } of abdomen) {
    ellipsoid(body, [0, height - 0.42, depth], [width, 1.25, 1.15], '#C58E45')
    ellipsoid(body, [0, height, depth + 0.28], [width - 0.24, 1.0, 1.25], '#F0C46B')
  }

  const carapace = ellipsoid(new VoxelGrid(), [0, 4.9, -2.55], [5.65, 5.75, 3.85], shellRed)
  const spots = [[2.85, 8.2, 1.42], [4.05, 5, 1.45], [2.25, 2.1, 1.37]]
  for (const { x, y, z } of carapace.toCells()) {
    if (z > -2) continue
    if (x === 0 && z < -3) {
      carapace.set(x, y, z, '#632A3B')
    } else if (spots.some(([sx, sy, radius]) => (Math.abs(x) - sx) ** 2 + (y - sy) ** 2 <= radius ** 2)) {
      carapace.set(x, y, z, ink)
    } else if (y <= 2) {
      carapace.set(x, y, z, redShadow)
    }
  }

  const head = ellipsoid(new VoxelGrid(), [0, 2.7, 0.35], [5.25, 4.3, 4.25], shellRed)
  ellipsoid(head, [0, 3.7, 1.55], [4.45, 2.9, 3.12], redLight)
  ellipsoid(head, [0, -0.05, 2.35], [3.1, 1.85, 2.02], plum)
  for (const side of [-1, 1]) {
    ellipsoid(head, [side * 2.95, 2.75, 3.6], [2.16, 2.66, 1.91], ink)
    ellipsoid(head, [side * 3.06, 2.75, 4.19], [1.87, 2.27, 1.62], '#43975D')
    ellipsoid(head, [side * 3.13, 3.1, 4.72], [1.56, 1.82, 1.22], '#7DDC84')
    head.set(side * 3, 4, 6, '#D2F5AF').set(side * 4, 3, 6, '#9DEC9F')
    voxelLine(head, [side * 0.95, -0.2, 3.8], [side * 2.8, 0.05, 5.0], gray, 1.09)
    voxelLine(head, [side * 2.8, 0.05, 5.0], [side * 3.15, 1.25, 5.45], ivory)
  }
  const jaw = ellipsoid(new VoxelGrid(), [0, -0.08, 1], [1.55, 0.75, 1.82], ink)
    .set(0, 0, 2, '#7E4353')

  const antenna = (side: number) => {
    const grid = voxelLine(new VoxelGrid(), [0, 0, 0], [side, 2.5, 0], plum, 1.1)
    voxelLine(grid, [side, 2.5, 0], [side * 2.8, 4.05, -0.9], ink)
    voxelLine(grid, [side * 2.8, 4.05, -0.9], [side * 4.4, 4.2, -1.1], ink)
    grid.set(side * 5, 4, -1, plum)
    return grid
  }
  const foreleg = (side: number) => {
    const grid = voxelLine(new VoxelGrid(), [0, 0, 0], [side * 2.4, 0.25, 2.15], plum, 1.42)
    ellipsoid(grid, [side * 2.5, 0.2, 2.4], [1.63, 1.38, 1.64], gray)
    voxelLine(grid, [side * 2.65, 0.18, 2.6], [side * 3.25, 1.32, 4.2], gray, 1.15)
    voxelLine(grid, [side * 3.25, 1.32, 4.2], [side * 2.65, 2.6, 4.5], ivory)
    return grid
  }
  const middleLeg = (side: number) => {
    const grid = voxelLine(new VoxelGrid(), [0, 0, 0], [side * 2.25, -2.4, 1.7], plum, 1.3)
    ellipsoid(grid, [side * 2.35, -2.8, 2.05], [1.65, 1.55, 1.52], gray)
    for (const finger of [-1, 0, 1]) {
      voxelLine(grid, [side * 2 + finger, -3.2, 2.95], [side * 2 + finger, -4.15, 3.85], ivory)
    }
    grid.set(side, -2, 3, ivory)
    return grid
  }
  const hindleg = (side: number) => {
    const grid = voxelLine(new VoxelGrid(), [0, 0, -0.35], [side * 0.75, -2.9, 0.1], plum, 1.43)
    voxelLine(grid, [side * 0.75, -2.9, 0.1], [side * 0.5, -5.15, 0.9], plum, 1.22)
    ellipsoid(grid, [side * 0.3, -5.23, 1.53], [1.9, 1.27, 2.05], gray)
    for (const toe of [-1, 0, 1]) {
      voxelLine(grid, [toe, -5.1, 2.6], [toe * 2, -6, 4.0 - Math.abs(toe)], ivory)
    }
    grid.set(side * 2, -5, 1, ivory)
    return grid
  }
  const wing = (side: number) => {
    const grid = new VoxelGrid()
    for (let offset = 0; offset <= 7; offset++) {
      const rise = Math.floor(offset * 0.63)
      const chord = 3 - Math.floor(offset / 3)
      const depth = -Math.floor(offset / 3)
      grid.box(side * offset, rise - chord, depth, side * offset, rise, depth, '#C3BCD7')
      grid.set(side * offset, rise, depth, '#827994')
      if (chord > 1) grid.set(side * offset, rise - chord + 1, depth, '#A599B8')
    }
    return grid
  }

  return createVoxelBipedRig(
    (root, add) => {
      const torso = add(root, [0, 6.5, 0], body)
      const h = add(torso, [0, 8.1, 0.65], head)
      named(add(torso, [0, 0, 0], carapace), 'spotted-carapace')
      for (const side of [-1, 1]) {
        add(h, [side * 2.5, 5.52, 0.15], antenna(side))
        named(add(torso, [side * 3.45, 7.0, 0.35], foreleg(side)), 'hooked-foreleg')
      }
      return {
        torso,
        head: h,
        jaw: add(h, [0, -0.7, 3.2], jaw),
        arms: [
          named(add(torso, [3.65, 4.3, 0.3], middleLeg(1)), 'middle-hand'),
          named(add(torso, [-3.65, 4.3, 0.3], middleLeg(-1)), 'middle-hand'),
        ],
        legs: [
          named(add(root, [2.45, 6.5, 0.1], hindleg(1)), 'clawed-hindleg'),
          named(add(root, [-2.45, 6.5, 0.1], hindleg(-1)), 'clawed-hindleg'),
        ],
        wings: [
          add(torso, [3.4, 7.25, -3.6], wing(1)),
          add(torso, [-3.4, 7.25, -3.6], wing(-1)),
        ],
      }
    },
    {
      voxelSize: size,
      mouth: [0, 0.05, 6.3],
      chest: [0, 10.9, 8.2],
      grip: [0, 3.5, 7.0],
      special: insectSpecial(size, ['#FEF08A', '#38BDF8', '#2563EB'], 4),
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

const KABUTERIMON: InsectDesign = {
  tier: 'champion',
  voxelSize: 0.07,
  legLength: 7.5,
  shoulder: 4.7,
  shellHeight: 5.4,
  shell: '#475F99',
  shellShade: '#263C69',
  bodyColor: '#3B4763',
  limbColor: '#39485F',
  hornColor: '#A4ADBD',
  metalEdge: '#DBDEE2',
  eyeColor: '#D8AA60',
  wingColor: '#9AADD5',
  energy: ['#F0F9FF', '#38BDF8', '#1D4ED8'],
  spin: 2.5,
}

const MEGA_KABUTERIMON: InsectDesign = {
  tier: 'ultimate',
  voxelSize: 0.078,
  legLength: 8.5,
  shoulder: 5.55,
  shellHeight: 6.1,
  shell: '#B74050',
  shellShade: '#6A2F46',
  bodyColor: '#573D55',
  limbColor: '#823548',
  hornColor: '#ACA6AE',
  metalEdge: '#E0C9AD',
  eyeColor: '#F0C267',
  wingColor: '#BBABD2',
  energy: ['#FFFBEB', '#FBBF24', '#DC2626'],
  spin: 3,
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

export const createKabuterimonVoxelRig = () => createInsectRig(KABUTERIMON)
export const createMegaKabuterimonVoxelRig = () => createInsectRig(MEGA_KABUTERIMON)
export const createHerculesKabuterimonVoxelRig = () => createInsectRig(HERCULES_KABUTERIMON)
