import { createVoxelBipedRig } from './voxelBipedRig'
import { createVoxelBipedProjectile } from './voxelBipedProjectile'
import { VoxelGrid } from './voxelBuilder'
import { ellipsoid } from './voxelSculpt'

const bone = '#E4DFCE'
const ivory = '#FCF0D9'
const boneShadow = '#948E86'
const ink = '#262635'
const tooth = '#FFF0DD'
const metal = '#9AABBD'
const steel = '#4C5B70'
const nickel = '#CFDBDF'
const copper = '#A6553D'

interface DinosaurPalette {
  skin: string
  shade: string
  belly: string
  crest: string
  crestLight: string
  eye: string
}

const tyrannomon: DinosaurPalette = {
  skin: '#CC433C', shade: '#912E3A', belly: '#85A95D',
  crest: '#42718B', crestLight: '#75A3B4', eye: '#F4D661',
}
const darkTyrannomon: DinosaurPalette = {
  skin: '#374457', shade: '#242C42', belly: '#4E7892',
  crest: '#A04649', crestLight: '#E27264', eye: '#FFA54F',
}

function dinosaurTorso(p: DinosaurPalette) {
  const grid = new VoxelGrid()
    .box(-4, 0, -3, 4, 8, 3, p.skin)
    .box(-3, 0, -4, 3, 7, 4, p.skin)
    .box(-3, 1, 4, 3, 6, 4, p.belly)
    .box(-2, 0, 4, 2, 1, 4, p.shade)
    .box(-3, 8, -2, 3, 10, 2, p.skin)
  for (let y = 2; y <= 8; y += 3) {
    grid.box(-1, y, -5, 1, y + 1, -4, p.crest)
    grid.set(0, y + 1, -6, p.crestLight)
    grid.set(-4, y, -1, p.shade).set(4, y, -1, p.shade)
  }
  return grid
}

function dinosaurHead(p: DinosaurPalette) {
  const grid = new VoxelGrid()
    .box(-4, 2, -4, 4, 7, 2, p.skin)
    .box(-3, 7, -3, 3, 8, 2, p.skin)
    .box(-3, 2, 3, 3, 5, 7, p.skin)
    .box(-2, 2, 8, 2, 4, 8, p.shade)
    .box(-2, 5, 3, 2, 5, 6, p.skin)
    .box(-2, 1, 3, 2, 1, 6, ink)
    .box(-1, 7, -4, 1, 8, -3, p.crest)
    .box(0, 8, -5, 0, 9, -4, p.crestLight)
  for (const side of [-1, 1]) {
    grid.clear(side * 4, 7, -4)
    grid.box(side * 4, 3, 0, side * 4, 5, 3, ink)
    grid.set(side * 4, 4, 2, p.eye)
    grid.set(side * 4, 5, 2, tooth)
    grid.box(side * 4, 6, 0, side * 4, 6, 2, p.shade)
    grid.set(side, 4, 8, ink)
    grid.set(side * 2, 1, 5, tooth)
    grid.set(side * 2, 1, 7, tooth)
  }
  return grid
}

function createTyrannomonRig(p: DinosaurPalette, colors: readonly [string, string, string]) {
  const size = 0.086
  return createVoxelBipedRig((body, add) => {
    const torso = add(body, [0, 6.5, 0], dinosaurTorso(p))
    const head = add(torso, [0, 10, 0.8], dinosaurHead(p))
    const jaw = add(head, [0, 0.7, 1.3], new VoxelGrid()
      .box(-3, -1, 0, 3, 0, 5, p.shade)
      .box(-2, -1, 5, 2, 0, 7, p.belly)
      .box(-1, 0, 1, 1, 0, 5, '#9B4853'))
    const arm = (side: number) => new VoxelGrid()
      .box(0, -3, -1, side, 1, 1, p.skin)
      .box(0, -4, 1, side * 2, -2, 3, p.skin)
      .box(side, -4, 3, side * 2, -3, 4, p.shade)
      .set(side, -3, 5, tooth).set(side * 2, -4, 5, tooth)
    const leg = () => new VoxelGrid()
      .box(-2, -4, -2, 2, 0, 2, p.skin)
      .box(-2, -6, -1, 2, -4, 3, p.shade)
      .box(-2, -6, 2, 2, -5, 4, p.skin)
      .set(-2, -6, 5, tooth).set(0, -6, 5, tooth).set(2, -6, 5, tooth)
    const tail = add(torso, [0, 2, -3.7], new VoxelGrid()
      .box(-2, -1, -4, 2, 2, 0, p.skin)
      .box(-1, 0, -8, 1, 2, -4, p.skin)
      .box(0, 1, -11, 0, 2, -8, p.shade)
      .box(0, 2, -12, 0, 3, -10, p.crest)
      .set(0, 3, -7, p.crest).set(0, 3, -3, p.crestLight))
    return {
      torso, head, jaw, tail,
      arms: [add(torso, [4.2, 6.8, 0.8], arm(1)), add(torso, [-4.2, 6.8, 0.8], arm(-1))],
      legs: [add(body, [3.25, 6.5, 0], leg()), add(body, [-3.25, 6.5, 0], leg())],
    }
  }, {
    voxelSize: size, mouth: [0, 0.8, 11], chest: [0, 12.9, 12.8], grip: [0, 4.1, 9.8],
    special: createVoxelBipedProjectile({
      grid: new VoxelGrid()
        .box(-2, -1, -2, 2, 1, 2, colors[1])
        .box(-1, -1, 2, 1, 1, 4, colors[0])
        .box(-1, -2, 0, 1, 2, 1, colors[1])
        .box(-1, -1, -4, 1, 0, -2, colors[2])
        .set(0, 2, -1, colors[2]).set(0, 0, 5, colors[0]),
      size, colors, joint: 'head', origins: [[0, 0.13, 0.85]], range: 0.94, spin: 5,
    }),
  })
}

export const createTyrannomonVoxelRig = () => createTyrannomonRig(tyrannomon, ['#FFF5CF', '#FFAD41', '#D44B2E'])
export const createDarkTyrannomonVoxelRig = () => createTyrannomonRig(darkTyrannomon, ['#FFE4CB', '#F4715D', '#A42E50'])

function fossilRibCage() {
  const grid = new VoxelGrid()
    .box(-2, 0, -2, 2, 2, 2, bone)
    .box(-1, 2, -3, 1, 9, -1, boneShadow)
    .box(0, 2, -4, 0, 9, -3, ivory)
    .box(0, 4, 2, 0, 8, 3, bone)
    .box(-2, 9, -2, 2, 10, 1, bone)
    .box(-1, 10, -1, 1, 11, 2, ivory)
  for (let y = 3; y <= 8; y += 2) {
    for (const side of [-1, 1]) {
      grid.box(side, y, -2, side * 3, y, 0, bone)
      grid.box(side * 3, y, 0, side * 4, y, 2, ivory)
      grid.box(side * 2, y, 2, side * 3, y, 3, ivory)
      grid.set(side, y, 3, boneShadow)
    }
  }
  grid.box(-1, 7, -6, 1, 8, -4, steel)
    .box(-1, 8, -7, 1, 9, -5, '#546B71')
    .box(0, 8, -8, 0, 8, -8, '#E86459')
  return grid
}

export function createSkullGreymonVoxelRig() {
  const size = 0.083
  return createVoxelBipedRig((body, add) => {
    const torso = add(body, [0, 7.5, 0], fossilRibCage())
    const skull = new VoxelGrid()
      .box(-4, 2, -3, 4, 6, 3, bone)
      .box(-3, 6, -2, 3, 7, 3, ivory)
      .box(-3, 2, 4, 3, 5, 7, bone)
      .box(-2, 3, 8, 2, 4, 8, ivory)
      .box(0, 4, 7, 0, 6, 7, ivory)
      .set(0, 6, 8, boneShadow)
    for (const side of [-1, 1]) {
      skull.clear(side * 4, 6, -3)
      skull.box(side * 4, 3, 0, side * 4, 5, 2, ink)
      skull.set(side * 4, 4, 2, '#F15A42')
      skull.box(side * 3, 5, 1, side * 4, 6, 2, ivory)
      skull.box(side * 3, 6, -3, side * 4, 7, -2, bone)
      skull.box(side * 4, 7, -4, side * 4, 8, -3, ivory)
      skull.set(side, 4, 8, ink)
      skull.set(side * 2, 1, 5, tooth).set(side * 2, 1, 7, tooth)
    }
    const head = add(torso, [0, 10.6, 1], skull)
    const jaw = add(head, [0, 0.52, 0.8], new VoxelGrid()
      .box(-3, -1, 0, 3, 0, 6, boneShadow)
      .box(-2, -1, 5, 2, 0, 7, bone)
      .set(-2, 1, 6, tooth).set(2, 1, 6, tooth))
    const arm = (side: number) => new VoxelGrid()
      .box(-1, -1, -1, 1, 1, 1, bone)
      .box(side, -5, 0, side, -1, 1, boneShadow)
      .box(side, -6, 1, side * 2, -4, 2, bone)
      .set(side, -6, 3, tooth).set(side * 2, -5, 3, tooth)
    const leg = () => new VoxelGrid()
      .box(-1, -4, -1, 1, 0, 1, boneShadow)
      .box(-2, -3, 0, 2, -2, 1, bone)
      .box(-1, -6, 0, 1, -4, 1, bone)
      .box(-2, -7, 0, 2, -6, 3, bone)
      .set(-2, -7, 4, tooth).set(0, -7, 4, tooth).set(2, -7, 4, tooth)
    const tailGrid = new VoxelGrid()
    for (let z = 0; z >= -12; z--) {
      const y = Math.floor(-z / 4)
      tailGrid.box(-1, y, z, 1, y + 1, z, z % 2 ? boneShadow : bone)
      if (z % 2 === 0) tailGrid.set(0, y + 2, z, ivory)
    }
    return {
      torso, head, jaw,
      tail: add(torso, [0, 1.2, -2.7], tailGrid),
      arms: [add(torso, [3.6, 8.3, 0.5], arm(1)), add(torso, [-3.6, 8.3, 0.5], arm(-1))],
      legs: [add(body, [3.1, 7.5, 0], leg()), add(body, [-3.1, 7.5, 0], leg())],
    }
  }, {
    voxelSize: size, mouth: [0, 0.5, 10.4], chest: [0, 13.8, 12.2], grip: [0, 4.4, 9.7],
    special: createVoxelBipedProjectile({
      grid: new VoxelGrid()
        .box(-1, -1, -3, 1, 1, 2, '#557178')
        .box(0, -1, 3, 0, 1, 3, '#F49565')
        .set(0, 0, 4, '#FFEAC4')
        .box(0, 0, -5, 0, 0, -4, '#E4504B')
        .set(-2, 0, -3, metal).set(2, 0, -3, metal),
      size, colors: ['#FFF1BD', '#ED8B56', '#C94850'],
      joint: 'torso', origins: [[0, 1.12, -0.17]], range: 1.93, arc: 0.4,
    }),
  })
}

export function createMachinedramonVoxelRig() {
  // Grade fina (voxel 0,038, propScale 2): dragão máquina da referência
  // composta oficial (arte do Reference Book + New Century): corpo 100%
  // metal prateado/cinza, dois canhões enormes nas costas, cabeça de
  // T-rex metálica escura com olhos laranja e luz vermelha na bochecha,
  // cabos vermelhos/azuis no pescoço e na cintura, luzes laranja nos
  // ombros, braço de garra gigante (Booster Claw), braço com arma
  // hexagonal de três espinhos e caveira, pés escuros de três garras
  // prateadas e cauda segmentada.
  const size = 0.038
  const silver = '#B9C2CC'
  const silverLight = '#E8EDF2'
  const silverMid = '#8E9AA6'
  const gunmetal = '#5A6672'
  const darkMetal = '#39424C'
  const nearBlack = '#20262E'
  const black = '#11151B'
  const white = '#FFFFFF'
  const red = '#D92B25'
  const redDark = '#9E1B1E'
  const blue = '#2456C8'
  const orange = '#FF7A1A'
  const orangeLight = '#FFB347'
  const yellow = '#FFC21C'
  const boneWhite = '#EDEAE2'

  type Pt = [number, number, number]
  const lerp = (a: number, b: number, t: number) => a + (b - a) * t
  const tube = (
    grid: VoxelGrid,
    points: Pt[],
    r0: number,
    r1: number,
    color: string | ((t: number) => string)
  ) => {
    for (let s = 0; s < points.length - 1; s++) {
      const [x0, y0, z0] = points[s]
      const [x1, y1, z1] = points[s + 1]
      const steps = Math.max(
        2,
        Math.ceil(3.4 * Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), Math.abs(z1 - z0)))
      )
      for (let i = 0; i <= steps; i++) {
        const t = (s + i / steps) / (points.length - 1)
        const r = lerp(r0, r1, t)
        ellipsoid(
          grid,
          [lerp(x0, x1, i / steps), lerp(y0, y1, i / steps), lerp(z0, z1, i / steps)],
          [r, r, r],
          typeof color === 'function' ? color(t) : color
        )
      }
    }
    return grid
  }
  // Caixa chanfrada: camadas com recuo nos cantos (blindagem de máquina)
  const plate = (
    grid: VoxelGrid,
    cx: number,
    cy: number,
    cz: number,
    rx: number,
    ry: number,
    rz: number,
    color: string,
    edge?: string
  ) => {
    for (let x = Math.ceil(cx - rx); x <= cx + rx; x++) {
      for (let y = Math.ceil(cy - ry); y <= cy + ry; y++) {
        for (let z = Math.ceil(cz - rz); z <= cz + rz; z++) {
          const nx = Math.abs(x - cx) / rx
          const ny = Math.abs(y - cy) / ry
          const nz = Math.abs(z - cz) / rz
          if (nx + ny + nz > 2.35) continue
          const isEdge = edge && (nx > 0.82 || ny > 0.86)
          grid.set(x, y, z, isEdge ? edge : color)
        }
      }
    }
    return grid
  }
  // Cilindro ao longo de z (cano do canhão), com anéis e boca escura
  const cannon = (grid: VoxelGrid, cx: number, cy: number) => {
    for (let z = -14; z <= 3; z++) {
      const r = z >= 1 ? 5 : z >= -2 ? 4.4 : z <= -12 ? 3.6 : 4.1
      for (let x = Math.ceil(cx - r); x <= cx + r; x++) {
        for (let y = Math.ceil(cy - r); y <= cy + r; y++) {
          const d = Math.hypot(x - cx, y - cy)
          if (d > r) continue
          let color = silver
          if (y > cy + r - 1.6) color = silverLight
          if (y < cy - r + 1.8 || x < cx - r + 1.4) color = gunmetal
          if (z === -2 || z === -8) color = darkMetal
          if (z >= 2 && d > 3.4) color = silverLight
          if (z >= 2 && d <= 3.4) color = black
          if (z === 3 && d <= 1.6) color = nearBlack
          grid.set(x, y, z, color)
        }
      }
    }
    // Triângulos de respiro na lateral da boca e brilho no topo
    for (const side of [-1, 1]) {
      grid.set(cx + side * 5, cy - 1, 1, darkMetal)
      grid.set(cx + side * 5, cy, 1, black)
      grid.set(cx + side * 4, cy - 3, 1, darkMetal)
    }
    tube(grid, [[cx - 1.6, cy + 4.2, -10], [cx - 1.6, cy + 4.6, 0]], 0.55, 0.55, white)
    // Suporte e tanque lateral com luz laranja
    tube(grid, [[cx, cy - 3.5, -9], [cx * 0.72, cy - 10, -5]], 2.2, 2.8, gunmetal)
    tube(grid, [[cx + Math.sign(cx) * 4.6, cy - 2, -5], [cx + Math.sign(cx) * 4.6, cy - 7.5, -5]], 1.7, 1.7, silverMid)
    ellipsoid(grid, [cx + Math.sign(cx) * 4.6, cy - 1.2, -5], [1.7, 1, 1.7], orange)
    grid.set(cx + Math.sign(cx) * 4.6, cy - 0.6, -4, orangeLight)
  }

  // Tronco blindado: peito largo em placas, cintura com cabos, ombros
  // com luz laranja e os dois canhões nas costas
  const torso = new VoxelGrid()
  plate(torso, 0, 3, 0, 9.5, 8.5, 5.6, silver, gunmetal)
  plate(torso, 0, -7.5, 0, 8, 5, 5, silverMid, darkMetal)
  plate(torso, 0, 6.5, 4.6, 7.5, 5.5, 1.8, silverLight, silverMid)
  plate(torso, 0, -1, 5, 5.5, 3.4, 1.4, silver, gunmetal)
  // Sulcos de placa e rebites do peito
  for (const side of [-1, 1]) {
    tube(torso, [[side * 7.6, 10.5, 4.4], [side * 7.9, 1, 4.8]], 0.4, 0.4, darkMetal)
    tube(torso, [[side * 3.4, -4.6, 5.6], [side * 3.4, 2.4, 6]], 0.38, 0.38, gunmetal)
    for (const ry of [9, 5, 1]) torso.set(side * 6.4, ry, 6.2, darkMetal)
    // Ombro blindado com luz laranja frontal
    plate(torso, side * 10.5, 7, 0.5, 3.6, 4.6, 4.4, silver, gunmetal)
    ellipsoid(torso, [side * 10.5, 8.6, 4.6], [1.9, 2.5, 1.1], orange)
    ellipsoid(torso, [side * 10.5, 9.3, 5.4], [1, 1.5, 0.6], orangeLight)
    torso.set(side * 13.6, 4, 1, darkMetal).set(side * 13.6, 7, 1, darkMetal)
    // Caixa de luzes amarelas na cintura
    plate(torso, side * 7.8, -6.5, 4.4, 1.9, 2.4, 1.2, darkMetal, black)
    torso.set(side * 7.8, -5.6, 5.7, yellow).set(side * 7.8, -7.4, 5.7, yellow)
  }
  tube(torso, [[-6.8, 3.2, 6.3], [6.8, 3.2, 6.3]], 0.4, 0.4, gunmetal)
  plate(torso, 0, 7.8, 6.1, 2.4, 2, 0.9, gunmetal, darkMetal)
  for (const vx of [-1.2, 0, 1.2]) tube(torso, [[vx, 9.2, 7], [vx, 6.4, 7]], 0.4, 0.4, black)
  ellipsoid(torso, [0, 0.8, 6.6], [1.5, 1.5, 0.8], red)
  torso.set(0, 1.3, 7.3, orangeLight)
  for (const side of [-1, 1]) {
    tube(torso, [[side * 6.9, 10.8, 5.6], [side * 4.2, 4.4, 6.5]], 0.45, 0.45, silverMid)
    plate(torso, side * 5.6, -0.6, 5.9, 2.2, 1.7, 0.8, silverMid, gunmetal)
  }
  // Cabos vermelho e azul da cintura e do pescoço
  tube(torso, [[-5.5, -3.4, 5.4], [-2.5, -5.6, 6.2], [1.5, -5.9, 6.2], [5.5, -4, 5.4]], 0.85, 0.85, red)
  tube(torso, [[-5.5, -4.6, 5.2], [-2, -6.9, 6], [2, -7.1, 6], [5.5, -5.2, 5.2]], 0.8, 0.8, blue)
  for (const side of [-1, 1]) {
    tube(torso, [[side * 4.6, 15, -3.5], [side * 4.2, 10.5, -0.5], [side * 3.4, 8, 2.6]], 0.95, 0.95, red)
    tube(torso, [[side * 5.8, 14, -4.5], [side * 5.4, 9.5, -1.5]], 0.8, 0.8, redDark)
  }
  // Gola/blindagem atrás da cabeça e canhões
  plate(torso, 0, 11.5, -2.5, 6.5, 3.6, 3.4, silverMid, gunmetal)
  cannon(torso, 9.6, 20)
  cannon(torso, -9.6, 20)

  // Cabeça de T-rex metálica escura: focinho longo, chifres para trás,
  // olho laranja, luz vermelha na bochecha e dentes superiores
  const head = new VoxelGrid()
  plate(head, 0, 3.6, -2.5, 6.4, 5.2, 5.6, gunmetal, darkMetal)
  plate(head, 0, 6.2, 1.5, 5.4, 3.4, 5, silverMid, gunmetal)
  // Focinho afunilando
  for (let z = 3; z <= 14; z++) {
    const t = (z - 3) / 11
    plate(head, 0, lerp(3.8, 2.2, t), z, lerp(5.2, 2.7, t), lerp(3.5, 2, t), 0.9, z > 10 ? darkMetal : gunmetal, nearBlack)
  }
  plate(head, 0, 0.9, 13.4, 2.6, 1.2, 1.8, darkMetal, black)
  // Crista/chifres traseiros e espinhos do topo
  for (const side of [-1, 1]) {
    tube(head, [[side * 3.4, 7.4, -4.5], [side * 4.6, 10.6, -8.5]], 1.5, 0.25, nearBlack)
    tube(head, [[side * 1.6, 8.2, -2], [side * 2, 10.4, -5]], 1.1, 0.25, darkMetal)
    // Sobrancelha blindada, olho laranja e luz vermelha da bochecha
    plate(head, side * 6.2, 6.4, 2.6, 1.2, 1.6, 3.4, nearBlack, black)
    ellipsoid(head, [side * 6.6, 4.6, 3.8], [1.05, 1.6, 1.6], orange)
    head.set(side * 7.3, 5.1, 4, orangeLight)
    ellipsoid(head, [side * 6.6, 1.5, 0.8], [0.9, 1.7, 1.7], red)
    head.set(side * 7.4, 2, 1.2, orangeLight)
    // Dentes superiores ao longo da boca
    for (const [tz, len] of [[13, 2.8], [11.2, 3.6], [9.4, 2.7], [7.6, 3.3], [5.8, 2.5], [4, 2]] as const) {
      tube(head, [[side * (tz > 9 ? 2.5 : 4), 0.8, tz], [side * (tz > 9 ? 2.5 : 4), 0.8 - len, tz]], 0.8, 0.16, boneWhite)
    }
    // Narina
    head.set(side * 1.6, 3.4, 14.6, black)
  }
  tube(head, [[0, 8.6, 1], [0, 10.2, -3]], 1.15, 0.3, nearBlack)
  tube(head, [[0, 6.9, 4], [0, 4.6, 13.5]], 0.85, 0.55, silverMid)
  // Cabos e engrenagens expostas na nuca/bochecha
  for (const side of [-1, 1]) {
    tube(head, [[side * 5, 2.6, -3], [side * 5.6, 0.4, -0.5], [side * 4.8, -0.8, 2.4]], 0.62, 0.62, silverMid)
    ellipsoid(head, [side * 5.2, -0.6, -2.6], [1.15, 1.15, 1.15], silver)
    head.set(side * 6.2, -0.6, -2.6, darkMetal)
  }
  // Mandíbula inferior longa com dentes
  const jaw = new VoxelGrid()
  for (let z = -1; z <= 12; z++) {
    const t = (z + 1) / 13
    plate(jaw, 0, lerp(-0.4, 0.4, t), z, lerp(4.8, 2.4, t), 1.3, 0.9, darkMetal, black)
  }
  for (const side of [-1, 1]) {
    for (const tz of [11.4, 9.6, 7.8, 6, 4.2]) {
      tube(jaw, [[side * (tz > 8 ? 2.2 : 3.6), 1.2, tz], [side * (tz > 8 ? 2.2 : 3.6), 2.9, tz]], 0.68, 0.14, boneWhite)
    }
  }

  // Braço da garra gigante (Booster Claw): antebraço enorme e três
  // talões longos prateados
  const clawArm = (side: number) => {
    const grid = new VoxelGrid()
    tube(grid, [[0, 1, 0], [side * 2.4, -7, 1.2]], 4.3, 3.6, silver)
    plate(grid, side * 1.4, -3.4, 2.8, 3.4, 4.4, 2.2, silverLight, silverMid)
    ellipsoid(grid, [side * 2.8, -8.6, 1.6], [3.4, 3.2, 3.4], gunmetal)
    tube(grid, [[side * 2.8, -9.5, 1.8], [side * 3.6, -15.5, 3.4]], 4.6, 4.1, silver)
    plate(grid, side * 3.4, -13, 6.4, 3.8, 3.6, 1.8, silverLight, silverMid)
    for (const ly of [-11.4, -14.6]) grid.set(side * 5.6, ly, 7.6, yellow)
    grid.set(side * 1.4, -13, 8.2, darkMetal)
    // Três talões curvos
    for (const [off, len, drop] of [[-3.4, 12.5, 7.5], [0, 14.5, 9], [3.4, 12, 7.2]] as const) {
      const fx = side * 3.6 + off
      tube(
        grid,
        [[fx, -16.5, 4.6], [fx + off * 0.22, -18.6, 4.6 + len * 0.55], [fx + off * 0.3, -16.5 - drop, 4.6 + len]],
        2.05,
        0.22,
        (t) => (t > 0.72 ? silverLight : t > 0.35 ? silver : gunmetal)
      )
    }
    return grid
  }
  // Braço da arma hexagonal: placa escura de seis lados com três
  // espinhos enormes e caveira no antebraço
  const hexArm = (side: number) => {
    const grid = new VoxelGrid()
    tube(grid, [[0, 1, 0], [side * 2.2, -7, 1]], 4.2, 3.5, silver)
    plate(grid, side * 1.2, -3.2, 2.6, 3.2, 4.2, 2.1, silverMid, gunmetal)
    ellipsoid(grid, [side * 2.6, -8.4, 1.4], [3.3, 3.1, 3.3], gunmetal)
    tube(grid, [[side * 2.6, -9.2, 1.6], [side * 3.4, -14.5, 3]], 4.2, 3.8, darkMetal)
    // Caveira clara no antebraço
    ellipsoid(grid, [side * 3.2, -9.8, 6.8], [2.5, 2.7, 1.5], boneWhite)
    for (const eyeSide of [-1, 1]) {
      ellipsoid(grid, [side * 3.2 + eyeSide * 1.1, -9.4, 8.1], [0.75, 0.95, 0.5], black)
    }
    grid.set(side * 3.2, -10.8, 8.3, black)
    for (const tx of [-1.2, -0.4, 0.4, 1.2]) grid.set(side * 3.2 + tx, -12.3, 7.8, boneWhite)
    // Placa hexagonal frontal
    const hx = side * 3.6
    const hy = -14
    for (let x = -7; x <= 7; x++) {
      for (let y = -7; y <= 7; y++) {
        if (Math.abs(x) + Math.abs(y) * 0.72 > 7.4) continue
        const d = Math.hypot(x, y)
        const color = d < 2.1 ? black : d < 3 ? nearBlack : Math.abs(x) > 5.6 || Math.abs(y) > 5.6 ? gunmetal : darkMetal
        grid.set(hx + x, hy + y, 7.4, color)
        if (d >= 3) grid.set(hx + x, hy + y, 6.4, nearBlack)
      }
    }
    // Três espinhos da arma (cima, baixo e lateral externa)
    tube(grid, [[hx - side * 2, hy + 5.5, 7], [hx - side * 5.5, hy + 13.5, 7]], 2.5, 0.2, silver)
    tube(grid, [[hx - side * 2, hy - 5.5, 7], [hx - side * 5, hy - 12.5, 7]], 2.4, 0.2, silver)
    tube(grid, [[hx + side * 5.5, hy - 1, 7], [hx + side * 12.5, hy - 3.4, 7]], 2.4, 0.2, silverMid)
    tube(grid, [[hx - side * 3.4, hy + 8.5, 6.2], [hx - side * 5.2, hy + 13, 6.2]], 0.5, 0.2, white)
    return grid
  }

  // Pernas grossas de máquina e pés escuros enormes de três garras
  const leg = (side: number) => {
    const grid = new VoxelGrid()
    plate(grid, 0, -4.5, 0, 5, 5.6, 4.6, silver, gunmetal)
    plate(grid, 0, -4, 4, 3.8, 4.4, 1.7, silverLight, silverMid)
    ellipsoid(grid, [0, -10.6, 0.8], [3.9, 3.4, 3.9], gunmetal)
    tube(grid, [[0, -11.5, 0.6], [0, -16.5, 1]], 3.7, 3.2, silverMid)
    plate(grid, 0, -14, 3.6, 3, 3.2, 1.5, silver, gunmetal)
    grid.set(side * 3.6, -10.6, 2.6, darkMetal)
    // Pé escuro largo
    plate(grid, 0, -19.2, 3.4, 5.4, 2.3, 6.4, darkMetal, black)
    plate(grid, 0, -17.6, 1.8, 4.2, 1.6, 4.4, gunmetal, darkMetal)
    for (const [off, len] of [[-3.6, 5.6], [0, 6.8], [3.6, 5.6]] as const) {
      tube(
        grid,
        [[off, -19.6, 8.6], [off * 1.12, -20.4, 8.6 + len * 0.6], [off * 1.18, -19.4, 8.6 + len]],
        1.65,
        0.25,
        (t) => (t > 0.6 ? silverLight : silver)
      )
      ellipsoid(grid, [off, -18.9, 8.2], [1.7, 1.3, 1.7], silverMid)
    }
    return grid
  }

  // Cauda segmentada grossa enrolando pela lateral, ponta em espinho
  const tail = new VoxelGrid()
  const tailPoints: Pt[] = [
    [0, 0, 0], [-1, -2.5, -7], [-3.5, -4.5, -14], [-8, -5.5, -19.5],
    [-14, -4.5, -21], [-19.5, -1.5, -18], [-22, 3, -12],
  ]
  tube(tail, tailPoints, 4.4, 1.5, (t) => (Math.floor(t * 14) % 2 ? gunmetal : silverMid))
  tube(tail, [[-22, 3, -12], [-23, 7.5, -8.5]], 1.5, 0.2, darkMetal)
  for (let i = 1; i < tailPoints.length - 1; i++) {
    const [x, y, z] = tailPoints[i]
    tube(tail, [[x, y + 3.4 - i * 0.32, z], [x, y + 6 - i * 0.4, z - 1.6]], 1.15 - i * 0.1, 0.2, darkMetal)
  }

  return createVoxelBipedRig(
    (body, add) => {
      const t = add(body, [0, 23.5, 0], torso)
      const h = add(t, [0, 14.5, 5.2], head)
      const jawJoint = add(h, [0, -1.6, 0.6], jaw)
      return {
        torso: t,
        head: h,
        jaw: jawJoint,
        arms: [add(t, [13, 5.5, 1.6], clawArm(1)), add(t, [-15.5, 5.5, 5], hexArm(-1))],
        legs: [add(body, [6.4, 21.5, 0], leg(1)), add(body, [-6.4, 21.5, 0], leg(-1))],
        tail: add(t, [0, -7.5, -4.6], tail),
      }
    },
    {
      voxelSize: size,
      propScale: 2,
      mouth: [0, -0.5, 13.5],
      chest: [0, 28, 8.6],
      grip: [0, 2, 10.5],
      special: createVoxelBipedProjectile({
        // Esfera de energia do Infinity Cannon saindo das duas bocas
        grid: (() => {
          const grid = new VoxelGrid()
          ellipsoid(grid, [0, 0, 1], [3.4, 3.4, 4.6], '#FF7A1A')
          ellipsoid(grid, [0, 0, 3.4], [2.2, 2.2, 3], '#FFC21C')
          ellipsoid(grid, [0, 0, 5.6], [1.15, 1.15, 2.2], '#FFF3C4')
          tube(grid, [[0, 0, -3.5], [0, 0, 0.5]], 1.7, 2.8, '#D92B25')
          return grid
        })(),
        size: size * 1.7,
        colors: ['#FFF3C4', '#FFC21C', '#D92B25'],
        joint: 'torso',
        origins: [
          [0.365, 0.76, 0.14],
          [-0.365, 0.76, 0.14],
        ],
        range: 1.05,
      }),
    }
  )
}
