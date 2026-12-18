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

export function createDarkTyrannomonVoxelRig() {
  // Grade fina (voxel 0,038, propScale 2): T-rex negro da referência
  // composta oficial (arte do Reference Book + página do artbook
  // Digital Monster Art Work + cartas EX3-059/BT1-019): corpo negro/
  // cinza escuro, peito e barriga brancos com linhas onduladas,
  // listras vermelhas no rosto/braços/pernas/cauda, placas verdes em
  // forma de folha na cabeça/costas/cauda, olhos azuis, bocão vermelho
  // de dentes, braçadeiras de couro marrom com fivelas prateadas nos
  // antebraços, três garras prateadas enormes por mão e pé e cauda
  // grossa curvando para cima com cicatriz costurada. O Tyrannomon
  // segue no rig compartilhado antigo, intacto.
  const size = 0.038
  const black = '#23262B'
  const blackD = '#14161A'
  const gray = '#3A3F47'
  const grayL = '#5A616B'
  const belly = '#EDEDE6'
  const bellyS = '#B7BAB2'
  const red = '#D92B25'
  const redD = '#8E1618'
  const green = '#1FA84A'
  const greenL = '#4ED06A'
  const greenD = '#0E662C'
  const leather = '#6E4B28'
  const leatherD = '#453016'
  const claw = '#C7CDD4'
  const clawL = '#F0F3F6'
  const clawD = '#7E8894'
  const eyeBlue = '#2E8FE8'
  const mouthRed = '#B01E24'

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
      const steps = Math.max(2, Math.ceil(3.4 * Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), Math.abs(z1 - z0))))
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
  // Placa verde em forma de folha: lâmina achatada com pontas
  const leaf = (grid: VoxelGrid, cx: number, cy: number, cz: number, scale = 1, tilt = 0) => {
    ellipsoid(grid, [cx, cy, cz], [1.35 * scale, 3.4 * scale, 2.6 * scale], green)
    ellipsoid(grid, [cx, cy + 0.7 * scale, cz + 0.4 * scale], [1.45 * scale, 2.4 * scale, 1.8 * scale], greenL)
    tube(grid, [[cx, cy + 2.4 * scale, cz - 0.6 * scale], [cx, cy + 4.6 * scale, cz - 2.2 * scale + tilt]], 0.95 * scale, 0.16, green)
    tube(grid, [[cx, cy + 1.8 * scale, cz + 1.5 * scale], [cx, cy + 3.6 * scale, cz + 3 * scale]], 0.8 * scale, 0.14, greenD)
    tube(grid, [[cx, cy - 0.6 * scale, cz - 2 * scale], [cx, cy + 1.2 * scale, cz - 4 * scale]], 0.75 * scale, 0.14, greenD)
    return grid
  }

  // Tronco musculoso negro, peito/barriga brancos ondulados, placas
  // verdes nas costas e listras vermelhas nos ombros/laterais
  const torso = new VoxelGrid()
  ellipsoid(torso, [0, 2, 0], [9.6, 10.5, 6.4], black)
  ellipsoid(torso, [0, 8.5, 0.6], [8.6, 5.6, 5.8], gray)
  ellipsoid(torso, [0, -6.5, 0.4], [8.8, 5.8, 5.9], black)
  ellipsoid(torso, [0, 11.5, 1.6], [6.4, 3.6, 4.8], black)
  for (const side of [-1, 1]) {
    // Ombro/braço superior fundido e peitoral
    ellipsoid(torso, [side * 8.6, 7.5, 1.2], [3.9, 5, 4.2], black)
    ellipsoid(torso, [side * 8.2, 10, 2.4], [3.2, 3, 3.2], gray)
    ellipsoid(torso, [side * 4.4, 6.8, 5], [4.1, 4.4, 2.6], belly)
    // Listras vermelhas do ombro e da lateral
    tube(torso, [[side * 9.8, 11.4, 3.4], [side * 11.6, 8.2, 3.8]], 0.85, 0.7, red)
    tube(torso, [[side * 8.6, 12, 4.6], [side * 10.6, 9.4, 5]], 0.7, 0.6, redD)
    tube(torso, [[side * 9.4, 0.5, 3.4], [side * 9, -3.2, 3.8]], 0.75, 0.65, red)
    // Sombra lateral e quadril
    ellipsoid(torso, [side * 7.4, -7.6, 0.8], [4.2, 4.6, 4.4], gray)
  }
  // Peito e barriga brancos com linhas onduladas cinza (referência)
  ellipsoid(torso, [0, 1.5, 4.9], [6.3, 8.6, 2.7], belly)
  ellipsoid(torso, [0, -6.8, 4.6], [5.6, 3.8, 2.5], belly)
  ellipsoid(torso, [0, 9.6, 4.9], [4.6, 3, 2.2], belly)
  for (let i = 0; i < 6; i++) {
    const y = 7.6 - i * 2.9
    const w = 5.4 - Math.abs(i - 2.4) * 0.55
    tube(
      torso,
      [[-w, y, 7.9], [-w * 0.45, y - 1.15, 8.55], [0, y - 0.25, 8.75], [w * 0.45, y - 1.15, 8.55], [w, y, 7.9]],
      0.38,
      0.38,
      '#A3A79D'
    )
  }
  // Placas-folha verdes descendo pelas costas
  leaf(torso, 0, 13.2, -3.4, 1.05)
  leaf(torso, 0, 8.6, -5.6, 1.1)
  leaf(torso, 0, 3.6, -6.4, 1.05)
  leaf(torso, 0, -1.6, -6.5, 0.95)
  leaf(torso, 0, -6.6, -6, 0.85)

  // Cabeça: crânio negro, focinho largo, listras vermelhas, olhos
  // azuis, placas verdes atrás e dentes superiores
  const head = new VoxelGrid()
  ellipsoid(head, [0, 3.6, -1.8], [7.1, 6.1, 6.4], black)
  ellipsoid(head, [0, 7.2, 0.4], [5.9, 3.5, 5.2], gray)
  for (let z = 2; z <= 15; z++) {
    const t = (z - 2) / 13
    ellipsoid(head, [0, lerp(3.4, 2, t), z], [lerp(6.4, 3.9, t), lerp(4.6, 2.8, t), 1.35], z > 12 ? gray : black)
  }
  ellipsoid(head, [0, 4.6, 14.6], [3.5, 1.9, 2.1], grayL)
  // Interior vermelho/negro da boca escancarada
  ellipsoid(head, [0, -1.6, 7], [4.8, 2.5, 7.6], mouthRed)
  ellipsoid(head, [0, -2, 13.4], [3.1, 1.8, 3], redD)
  // Placas-folha atrás da cabeça
  leaf(head, 0, 9.4, -5.2, 1.25)
  leaf(head, -5.2, 7.6, -5.6, 0.95)
  leaf(head, 5.2, 7.6, -5.6, 0.95)
  for (const side of [-1, 1]) {
    // Sobrancelha pesada e olho azul grande
    tube(head, [[side * 6, 7.2, 0.2], [side * 6.5, 6.7, 4.8]], 1.25, 1.05, blackD)
    ellipsoid(head, [side * 6.7, 5.1, 3.6], [1.1, 1.65, 1.75], eyeBlue)
    ellipsoid(head, [side * 7.55, 5.2, 4.1], [0.6, 1.2, 1.2], blackD)
    head.set(side * 7.85, 6, 4.7, '#DFF2FF')
    // Listras vermelhas da bochecha e do focinho
    tube(head, [[side * 6.7, 3.1, 1.2], [side * 5.9, 0.6, 5]], 0.8, 0.66, red)
    tube(head, [[side * 5.4, 3.6, 7], [side * 4.6, 1.4, 10.6]], 0.7, 0.58, red)
    tube(head, [[side * 3.8, 5, 12], [side * 3.4, 3.1, 14.6]], 0.62, 0.5, redD)
    tube(head, [[side * 6.9, 7.5, -1.4], [side * 7.1, 5.8, 0.8]], 0.66, 0.56, red)
    // Narina e bochecha musculosa
    head.set(side * 1.9, 4.8, 16.2, blackD).set(side * 1.9, 4, 16.4, blackD)
    ellipsoid(head, [side * 6.1, 0.8, -0.6], [2.3, 3.2, 3.4], gray)
    // Dentes superiores triangulares
    for (const [tz, len] of [[15, 2.6], [13, 3.9], [11, 2.9], [9, 3.5], [7, 2.7], [5, 3.1], [3, 2.3]] as const) {
      tube(head, [[side * (tz > 10 ? 3.4 : 5), -0.5, tz], [side * (tz > 10 ? 3.4 : 5), -0.5 - len, tz]], 0.7, 0.14, belly)
    }
  }
  // Fio de baba no canto da boca (detalhe da arte oficial)
  tube(head, [[-5.8, -2.4, 10.6], [-6.1, -5, 11]], 0.3, 0.2, '#BFE3F2')
  head.set(-6.1, -5.7, 11, '#BFE3F2')

  // Mandíbula inferior com dentes para cima e interior vermelho
  const jaw = new VoxelGrid()
  for (const side of [-1, 1]) {
    tube(
      jaw,
      [[side * 5.7, 0.8, -3.8], [side * 5.3, -1, 3], [side * 4.2, -1.3, 9.5], [side * 2.6, -0.8, 14.8]],
      1.9,
      1.35,
      black
    )
    tube(jaw, [[side * 5.6, 0.1, 0.5], [side * 4.7, -0.5, 6]], 0.6, 0.52, red)
    for (const tz of [13.8, 11.8, 9.8, 7.8, 5.8, 3.8]) {
      tube(jaw, [[side * (tz > 10 ? 3 : 4.6), 0.2, tz], [side * (tz > 10 ? 3 : 4.6), 2.9, tz]], 0.78, 0.15, belly)
    }
  }
  tube(jaw, [[-2.6, -0.8, 14.8], [0, -1.1, 15.9], [2.6, -0.8, 14.8]], 1.35, 1.35, gray)
  ellipsoid(jaw, [0, 0.15, 7.5], [3.8, 1, 6.4], mouthRed)
  ellipsoid(jaw, [0, 0.45, 12.2], [2.5, 0.85, 3], red)

  // Braço musculoso com listras vermelhas, braçadeira de couro com
  // duas fivelas prateadas e três garras prateadas enormes
  const arm = (side: number) => {
    const grid = new VoxelGrid()
    ellipsoid(grid, [0, 0.6, 0], [4, 4.4, 4], black)
    tube(grid, [[side * 0.6, -1, 0.4], [side * 2.8, -8.5, 2.2]], 3.7, 3.1, black)
    ellipsoid(grid, [side * 1.8, -4.6, 2.8], [2.9, 3.6, 2.2], gray)
    tube(grid, [[side * 3.9, -2.6, 3.2], [side * 4.9, -6, 3.8]], 0.72, 0.62, red)
    tube(grid, [[side * 2.4, -1.6, 4.3], [side * 3.6, -5.2, 4.8]], 0.62, 0.54, redD)
    ellipsoid(grid, [side * 3, -9.4, 2.6], [3.2, 2.9, 3.2], blackD)
    // Braçadeira de couro marrom no antebraço
    tube(grid, [[side * 3.1, -10.2, 2.9], [side * 3.9, -16.8, 4.6]], 3.85, 3.45, leather)
    tube(grid, [[side * 3.35, -12.4, 3.5], [side * 3.55, -13.8, 3.9]], 4.05, 4.05, leatherD)
    tube(grid, [[side * 3.7, -15.6, 4.3], [side * 3.9, -16.9, 4.6]], 3.8, 3.8, leatherD)
    // Fivelas prateadas frontais com pino
    for (const [fy, fz] of [[-12.4, 8.2], [-16.6, 8.8]] as const) {
      const fx = Math.round(side * 3.6)
      for (let dx = -2; dx <= 2; dx++) {
        grid.set(fx + dx, Math.round(fy) - 1, Math.round(fz), claw)
        grid.set(fx + dx, Math.round(fy) + 1, Math.round(fz), claw)
      }
      for (let dy = 0; dy <= 0; dy++) {
        grid.set(fx - 2, Math.round(fy) + dy, Math.round(fz), claw)
        grid.set(fx + 2, Math.round(fy) + dy, Math.round(fz), claw)
      }
      grid.set(fx, Math.round(fy), Math.round(fz) + 1, clawD)
      grid.set(fx + 1, Math.round(fy), Math.round(fz) + 1, clawD)
    }
    // Mão negra e três garras prateadas gigantes curvando para baixo
    ellipsoid(grid, [side * 4.1, -18.4, 5.2], [3.5, 2.8, 3.4], black)
    for (const [off, len] of [[-3.9, 11], [0, 12.8], [3.9, 10.5]] as const) {
      const fx = side * 4.1 + off
      tube(
        grid,
        [[fx, -19.6, 6.4], [fx + off * 0.26, -24.5, 9.8], [fx + off * 0.36, -19.6 - len, 12.6]],
        2.45,
        0.3,
        (t) => (t > 0.72 ? clawL : t > 0.34 ? claw : clawD)
      )
      ellipsoid(grid, [fx, -19.2, 6.8], [2, 1.7, 2], gray)
    }
    return grid
  }

  // Perna grossa negra com listras vermelhas e pé de três garras
  const leg = (side: number) => {
    const grid = new VoxelGrid()
    ellipsoid(grid, [0, -3.4, 0.4], [5, 6.2, 5], black)
    ellipsoid(grid, [side * 1.2, -6.8, 2.6], [3.9, 4.4, 3], gray)
    tube(grid, [[side * 4.4, -1.8, 3.2], [side * 4.9, -6.4, 3.8]], 0.78, 0.66, red)
    tube(grid, [[side * 2.8, -0.8, 4.9], [side * 3.8, -5.4, 5.2]], 0.66, 0.56, redD)
    ellipsoid(grid, [0, -11.4, 1.4], [3.9, 3.5, 3.9], blackD)
    tube(grid, [[0, -12.2, 1.2], [0, -17.8, 2]], 3.4, 2.9, black)
    tube(grid, [[side * 3.1, -13.6, 3.4], [side * 3, -16.8, 4]], 0.62, 0.54, red)
    // Pé largo com três dedos de garras prateadas e esporão
    ellipsoid(grid, [0, -19.2, 3.6], [5, 2.5, 5.6], black)
    for (const [off, len] of [[-3.9, 5.8], [0, 7], [3.9, 5.8]] as const) {
      tube(
        grid,
        [[off, -19.8, 7.4], [off * 1.14, -20.9, 7.4 + len * 0.58], [off * 1.2, -19.9, 7.4 + len]],
        1.85,
        0.24,
        (t) => (t > 0.62 ? clawL : clawD)
      )
      ellipsoid(grid, [off, -19.1, 7.8], [1.95, 1.5, 1.95], gray)
    }
    tube(grid, [[0, -19.4, -1.2], [0, -20.4, -4.8]], 1.35, 0.22, clawD)
    return grid
  }

  // Cauda grossa curvando pela lateral e para cima, com listras
  // vermelhas, placas verdes e cicatriz costurada
  const tail = new VoxelGrid()
  const tailPoints: Pt[] = [
    [0, 0, 0], [-1.2, -2.4, -7.5], [-4, -3.8, -14.5], [-8.5, -3.2, -19.5],
    [-13.5, -0.5, -21.5], [-17, 4.5, -19.5], [-18.6, 10.5, -15.5], [-19, 16.5, -11.5],
  ]
  tube(tail, tailPoints, 5.2, 1.3, (t) => (t > 0.82 ? gray : black))
  tube(tail, [[-19, 16.5, -11.5], [-19.2, 21.5, -9]], 1.15, 0.16, grayL)
  // Listras vermelhas em anel
  for (const [x, y, z, r] of [[-5.6, -3.7, -16.8, 3.5], [-11.2, -1.7, -21, 2.9], [-16.2, 3.4, -20.2, 2.3], [-18.4, 9.4, -16.2, 1.8]] as const) {
    ellipsoid(tail, [x, y, z], [r, r, 1.05], red)
    ellipsoid(tail, [x, y, z + 1.15], [r * 0.94, r * 0.94, 0.8], redD)
  }
  // Cicatriz costurada perto da ponta (referência)
  tube(tail, [[-18.9, 12.2, -13.4], [-18.7, 16.8, -11.2]], 0.4, 0.4, bellyS)
  for (const [sx, sy, sz] of [[-19.6, 13.2, -12.9], [-19.5, 14.8, -12.1], [-19.4, 16.2, -11.4]] as const) {
    tube(tail, [[sx - 0.9, sy - 0.7, sz], [sx + 0.9, sy + 0.7, sz]], 0.34, 0.34, bellyS)
    tube(tail, [[sx - 0.9, sy + 0.7, sz], [sx + 0.9, sy - 0.7, sz]], 0.34, 0.34, bellyS)
  }
  leaf(tail, -3.4, 1.8, -13.6, 0.9)
  leaf(tail, -9.8, 1.6, -19.8, 0.8)
  leaf(tail, -15.8, 6.8, -19.6, 0.68)

  return createVoxelBipedRig(
    (body, add) => {
      const t = add(body, [0, 24.5, 0], torso)
      const h = add(t, [0, 14.8, 5], head)
      const jawJoint = add(h, [0, -4.8, 0.4], jaw)
      return {
        torso: t,
        head: h,
        jaw: jawJoint,
        arms: [add(t, [11.6, 7.6, 1.4], arm(1)), add(t, [-11.6, 7.6, 1.4], arm(-1))],
        legs: [add(body, [7.4, 21.5, 0.8], leg(1)), add(body, [-7.4, 21.5, 0.8], leg(-1))],
        tail: add(t, [0, -7.8, -4.8], tail),
      }
    },
    {
      voxelSize: size,
      propScale: 2,
      mouth: [0, -2.2, 15.5],
      chest: [0, 28.5, 8.8],
      grip: [0, 2.5, 11],
      special: createVoxelBipedProjectile({
        // Bola de chamas do Fire Blast saindo da boca
        grid: (() => {
          const grid = new VoxelGrid()
          ellipsoid(grid, [0, 0, 1], [3.3, 3.3, 4.4], '#D92B25')
          ellipsoid(grid, [0, 0, 3.2], [2.3, 2.3, 3.2], '#F06423')
          ellipsoid(grid, [0, 0, 5.6], [1.25, 1.25, 2.3], '#FFC21C')
          tube(grid, [[0, 2.6, -1], [0, 4.6, -3.6]], 1.1, 0.2, '#F06423')
          tube(grid, [[-2.6, -1.4, -0.5], [-4.4, -2.6, -3.4]], 1, 0.2, '#D92B25')
          tube(grid, [[2.6, 1.2, -0.5], [4.6, 2, -3.2]], 1, 0.2, '#FF9A3C')
          return grid
        })(),
        size: size * 1.7,
        colors: ['#FFC21C', '#F06423', '#D92B25'],
        joint: 'head',
        origins: [[0, -0.02, 0.85]],
        range: 1.05,
      }),
    }
  )
}


export function createSkullGreymonVoxelRig() {
  // Grade fina (voxel 0,038, propScale 2): esqueleto da referência
  // composta oficial (Reference Book + artbook + New Century + anime):
  // ossos brancos/cinzentos, crânio longo com chifre único enorme, olhos
  // verdes, mandíbula escancarada de dentes, caixa torácica vazada com
  // núcleo orgânico vermelho/laranja, dragãozinho orgânico terracota
  // (o míssil Ground Zero) nas costas, braços longuíssimos de garras
  // gigantes, pernas de
  // três dedos enormes e cauda segmentada curvando para cima.
  const size = 0.038
  const boneW = '#F2EFE6'
  const boneM = '#D8D2C4'
  const boneD = '#A79E8E'
  const boneS = '#6E675C'
  const black = '#14100E'
  const green = '#18C86B'
  const red = '#D92B25'
  const redD = '#8E1618'
  const orange = '#F06423'
  const orangeL = '#FF9A3C'
  const yellow = '#FFC21C'
  const flesh = '#C94A2E'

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
      const steps = Math.max(2, Math.ceil(3.4 * Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), Math.abs(z1 - z0))))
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
  // Osso longo com pontas (côndilos) mais grossas que o meio
  const longBone = (grid: VoxelGrid, from: Pt, to: Pt, r: number, color = boneW) => {
    tube(grid, [from, to], r, r, color)
    ellipsoid(grid, from, [r * 1.55, r * 1.55, r * 1.55], boneM)
    ellipsoid(grid, to, [r * 1.5, r * 1.5, r * 1.5], boneM)
    return grid
  }

  // Tronco: coluna, caixa torácica vazada, núcleo orgânico, pelve,
  // espinhos dorsais e o míssil orgânico nas costas
  const torso = new VoxelGrid()
  // Coluna vertebral segmentada
  for (let y = -9; y <= 12; y += 2) {
    ellipsoid(torso, [0, y, -2.6], [2.5, 1.25, 2.1], y % 4 === 0 ? boneM : boneW)
    tube(torso, [[0, y + 0.6, -4.2], [0, y + 2.6, -6.4]], 0.95, 0.18, boneD)
  }
  // Costelas curvando da coluna para a frente, vazadas
  for (let i = 0; i < 6; i++) {
    const y = 9.5 - i * 2.7
    const spread = 8.6 - Math.abs(i - 2) * 0.85
    for (const side of [-1, 1]) {
      tube(
        torso,
        [
          [side * 1.8, y + 1.2, -3.2],
          [side * spread, y + 0.4, -1.6],
          [side * (spread + 0.6), y - 1.6, 2.2],
          [side * 4.6, y - 2.6, 4.8],
          [side * 1.4, y - 2.9, 5.4],
        ],
        1.05,
        0.8,
        i % 2 ? boneM : boneW
      )
    }
  }
  // Esterno e clavículas
  tube(torso, [[0, 8.6, 5.4], [0, -3.4, 5]], 1.15, 0.95, boneW)
  for (const side of [-1, 1]) {
    tube(torso, [[side * 1.2, 9.4, 5], [side * 8.8, 10.6, 2.4]], 1, 1.25, boneW)
    // Escápula e osso curvo enorme saindo do ombro para trás (referência)
    ellipsoid(torso, [side * 7.6, 8.8, -3.4], [3.2, 4.6, 1.5], boneM)
    tube(
      torso,
      [[side * 8.4, 11.4, -3.4], [side * 15.5, 15.5, -5.4], [side * 20.5, 14.6, -6.4], [side * 22.6, 10.6, -6.8]],
      1.5,
      0.35,
      boneW
    )
    tube(
      torso,
      [[side * 8.8, 6.4, -3.8], [side * 15.8, 6.8, -6], [side * 20.2, 4.6, -6.6]],
      1.15,
      0.3,
      boneM
    )
  }
  // Núcleo orgânico vermelho/laranja dentro da caixa torácica
  ellipsoid(torso, [0, 3.4, 2.6], [3.7, 5.4, 3.1], redD)
  ellipsoid(torso, [0, 4.6, 4.4], [2.8, 3.9, 1.9], red)
  ellipsoid(torso, [-0.8, 6.2, 5.6], [1.5, 2.1, 1], orange)
  ellipsoid(torso, [1.1, 2.6, 5.7], [1.25, 1.8, 0.95], orangeL)
  ellipsoid(torso, [0, 0.4, 5.4], [1.4, 1.6, 0.9], yellow)
  for (const side of [-1, 1]) {
    tube(torso, [[side * 2.6, 7.8, 3.4], [side * 4.4, 3.4, 4.2], [side * 3, -1.6, 3.8]], 0.72, 0.55, flesh)
  }
  // Pelve: dois ilíacos e sacro
  for (const side of [-1, 1]) {
    ellipsoid(torso, [side * 4.8, -8.6, -0.6], [3.9, 3.6, 3.4], boneW)
    tube(torso, [[side * 6.8, -6.2, 1.6], [side * 7.4, -10.4, 0.4], [side * 4.6, -12, -1.4]], 1.25, 1, boneM)
  }
  ellipsoid(torso, [0, -9.4, -2.8], [3, 3.2, 2.2], boneM)
  // Dragãozinho orgânico nas costas (o míssil Ground Zero da
  // referência): corpo terracota sóbrio emergindo atrás do ombro
  // esquerdo, barriga creme segmentada, asinhas dobradas, bracinhos
  // com garras, cauda enrolada na base e cabeça de dragão com
  // focinho, olhos, chifres e dentes espiando ao lado do crânio.
  const hide = '#B46436'
  const hideD = '#6E3B26'
  const belly = '#D9C49A'
  const wing = '#5A4034'
  // Base fundida nas costas e corpo curvando para cima
  ellipsoid(torso, [-3.6, 6.2, -7.4], [3.6, 3.2, 2.6], hideD)
  tube(torso, [[-3.8, 6.5, -7.8], [-4.4, 12.5, -8.2], [-4.6, 18.5, -7.8]], 3.1, 2.35, hide)
  tube(torso, [[-4.6, 18.5, -7.8], [-5.4, 22.5, -7], [-6, 25.2, -6.2]], 2.35, 1.95, hide)
  // Barriga creme em placas na frente do corpo/pescoço
  for (const by of [9.5, 12.5, 15.5, 18.5, 21.5]) {
    ellipsoid(torso, [-4.55, by, -5.55], [1.65, 1.15, 0.95], belly)
  }
  // Escamas discretas em tom mais escuro nas laterais
  for (const [sx, sy] of [[-7.1, 11], [-1.9, 14], [-7, 16.5], [-2.1, 19.5]] as const) {
    ellipsoid(torso, [sx, sy, -7.6], [0.65, 1.5, 1.5], hideD)
  }
  // Espinhos dorsais de osso ao longo das costas do dragãozinho
  for (const [sy, sz] of [[10, -10.6], [13.5, -10.9], [17, -10.5], [20.5, -9.8], [23.5, -8.9]] as const) {
    tube(torso, [[-4.7, sy, sz + 1.6], [-4.7, sy + 3.1, sz - 1.6]], 0.85, 0.14, boneM)
  }
  // Asinhas dobradas dos dois lados do corpo
  for (const side of [-1, 1]) {
    const cx = -4.6 + side * 3.9
    ellipsoid(torso, [cx, 16.8, -9.7], [2.5, 3.5, 0.72], wing)
    ellipsoid(torso, [cx + side * 1.6, 20.4, -10], [1.8, 2.6, 0.65], wing)
    tube(torso, [[-4.6 + side * 1.8, 19.8, -9.2], [cx + side * 2.9, 23.6, -10.3]], 0.72, 0.2, hideD)
    tube(torso, [[-4.6 + side * 1.8, 19.8, -9.2], [cx + side * 2.2, 16.4, -10.2]], 0.55, 0.16, hideD)
    tube(torso, [[-4.6 + side * 1.8, 19.8, -9.2], [cx + side * 1.2, 13.8, -10.1]], 0.5, 0.14, hideD)
    // Bracinho com três garrinhas agarrando o ombro
    tube(torso, [[-4.6 + side * 2.4, 15.8, -6.2], [-4.6 + side * 4.4, 13.2, -5.2]], 0.95, 0.72, hide)
    for (const off of [-1.1, 0, 1.1]) {
      tube(
        torso,
        [[-4.6 + side * 4.4 + off, 13.1, -5.1], [-4.6 + side * 4.7 + off * 1.25, 11.7, -4.2]],
        0.42,
        0.1,
        boneW
      )
    }
  }
  // Cauda enrolando pela lateral da base, com ponta de lança
  tube(torso, [[-5.5, 7.2, -8.4], [-9.4, 6.4, -7.4], [-10.8, 9.2, -5.8]], 1.55, 0.75, hide)
  tube(torso, [[-10.8, 9.2, -5.8], [-11.3, 12.2, -5]], 0.72, 0.14, boneM)
  // Cabeça de dragão: crânio grande, focinho longo para a
  // frente/esquerda em perfil, mandíbula, narinas, dentes, olhos
  // claros com pupila, chifres longos e barbatanas
  ellipsoid(torso, [-6.2, 27.2, -5.2], [3, 2.6, 3], hide)
  ellipsoid(torso, [-8, 26.7, -3.6], [2.3, 1.8, 2.2], hide)
  ellipsoid(torso, [-9.6, 26.4, -2.2], [1.7, 1.35, 1.7], hide)
  ellipsoid(torso, [-10.8, 26.6, -1.4], [1.1, 1, 1.1], hideD)
  tube(torso, [[-6, 25.2, -4.6], [-8.6, 24.9, -2.6], [-10.4, 25.1, -1.6]], 1.1, 0.68, belly)
  torso.set(-11, 27.3, -1, black).set(-10, 27.3, 0, black)
  for (const [tx, tz] of [[-10.6, -1.6], [-9.2, -2.4], [-10.2, -3.4], [-8.4, -4.2]] as const) {
    tube(torso, [[tx, 25.5, tz], [tx, 24.3, tz]], 0.4, 0.08, boneW)
  }
  for (const side of [-1, 1]) {
    const ex = -6.2 + side * 2.6
    // Olho claro com pupila escura, sob sobrancelha óssea
    ellipsoid(torso, [ex, 28.2, -3.4], [0.72, 0.92, 0.92], '#FFF3D6')
    torso.set(Math.round(ex + side * 0.45), 28.2, -3, black)
    tube(torso, [[ex - side * 0.8, 29.3, -4.6], [ex + side * 0.6, 29.1, -2.9]], 0.55, 0.44, hideD)
    // Chifre longo varrido para trás/cima e barbatana lateral
    tube(torso, [[-6.2 + side * 1.8, 29.3, -6.4], [-6.2 + side * 3.4, 31.6, -9]], 0.82, 0.14, boneM)
    ellipsoid(torso, [-6.2 + side * 3.3, 26.6, -6.4], [0.55, 1.8, 2], wing)
  }
  // Crista de espinhos no topo da cabeça
  for (const cz of [-4.2, -5.6, -7]) {
    tube(torso, [[-6.2, 29.6, cz], [-6.2, 31.1, cz - 0.9]], 0.58, 0.12, boneM)
  }
  // Crânio longo: focinho afunilando, chifre único enorme, olhos verdes
  // em órbitas negras e dentes superiores
  const head = new VoxelGrid()
  ellipsoid(head, [0, 2.6, -2.2], [5.6, 5, 5.6], boneW)
  ellipsoid(head, [0, 5.2, 0.4], [4.7, 3.2, 4.6], boneM)
  for (let z = 1; z <= 14; z++) {
    const t = (z - 1) / 13
    ellipsoid(head, [0, lerp(2.4, 0.9, t), z], [lerp(4.9, 2.35, t), lerp(3.9, 2.1, t), 1.25], z > 10 ? boneM : boneW)
  }
  // Interior negro da boca escancarada
  ellipsoid(head, [0, -1.9, 5.5], [3.7, 2.4, 6.4], black)
  ellipsoid(head, [0, -2.4, 11.5], [2.4, 1.7, 2.6], black)
  // Chifre único longo saindo da testa, inclinado para trás
  tube(head, [[0, 5.4, 3.2], [0, 12.5, 0.6], [0, 19.5, -2.8]], 1.85, 0.22, (t) => (t > 0.55 ? boneW : boneM))
  tube(head, [[-0.9, 6.4, 3.6], [-0.75, 13.5, 0.4]], 0.42, 0.2, boneD)
  // Crista e espinhos atrás do crânio
  for (const side of [-1, 1]) {
    tube(head, [[side * 3.6, 6.2, -4.6], [side * 5.4, 9.6, -8.6]], 1.25, 0.22, boneM)
    tube(head, [[side * 4.8, 3.4, -5], [side * 7.6, 4.6, -9]], 1, 0.22, boneD)
    // Órbita negra com olho verde
    ellipsoid(head, [side * 4.9, 3.4, 2.4], [1.25, 2.05, 2.35], black)
    ellipsoid(head, [side * 5.55, 3.5, 3], [0.72, 1.05, 1.05], green)
    head.set(side * 6.15, 3.9, 3.4, '#C8FFD8')
    // Sobrancelha óssea e bochecha
    tube(head, [[side * 4.4, 5.9, 0.6], [side * 4.9, 5.6, 4.4]], 0.95, 0.8, boneW)
    tube(head, [[side * 4.7, 0.6, -1.4], [side * 4.2, -0.9, 3.4]], 1.05, 0.85, boneM)
    // Narina
    head.set(side * 1.35, 2.2, 14.6, black)
    // Dentes superiores
    for (const [tz, len] of [[13.6, 2.6], [11.8, 3.8], [10, 2.9], [8.2, 3.5], [6.4, 2.7], [4.6, 3.1], [2.8, 2.3]] as const) {
      tube(head, [[side * (tz > 9 ? 2.15 : 3.7), -0.9, tz], [side * (tz > 9 ? 2.15 : 3.7), -0.9 - len, tz]], 0.72, 0.14, boneW)
    }
  }
  // Rachaduras do crânio
  tube(head, [[-2.6, 7.6, -1], [-1.2, 6.4, 1.6], [-2, 5.2, 3.4]], 0.34, 0.3, boneS)
  tube(head, [[2.8, 6.8, 5.4], [1.9, 5.6, 7.6]], 0.32, 0.28, boneS)

  // Mandíbula inferior longa e fina com dentes para cima
  const jaw = new VoxelGrid()
  for (const side of [-1, 1]) {
    tube(
      jaw,
      [[side * 4.3, 0.6, -3.4], [side * 4, -0.8, 2.5], [side * 3, -1.1, 8.5], [side * 1.7, -0.7, 13.2]],
      1.3,
      0.95,
      boneM
    )
    for (const tz of [12.2, 10.4, 8.6, 6.8, 5, 3.2]) {
      tube(jaw, [[side * (tz > 9 ? 2 : 3.3), 0, tz], [side * (tz > 9 ? 2 : 3.3), 2.3, tz]], 0.62, 0.13, boneW)
    }
  }
  tube(jaw, [[-1.7, -0.7, 13.2], [0, -0.9, 14.2], [1.7, -0.7, 13.2]], 0.95, 0.95, boneW)

  // Braços longuíssimos de ossos finos com mão-garra gigante
  const arm = (side: number) => {
    const grid = new VoxelGrid()
    ellipsoid(grid, [0, 0.6, 0], [3.1, 3.3, 3.1], boneW)
    longBone(grid, [side * 0.8, -0.8, 0.4], [side * 4.6, -10.5, 2.6], 1.45)
    longBone(grid, [side * 4.6, -10.5, 2.6], [side * 6.4, -19.5, 5.2], 1.2)
    // Ossos do carpo/metacarpo em leque
    for (const off of [-2.7, 0, 2.7]) {
      longBone(grid, [side * 6.4, -19.5, 5.2], [side * 6.9 + off, -23.4, 6.8], 0.95, boneM)
    }
    // Três dedos-garra enormes curvando para baixo/frente
    for (const [off, len] of [[-3.6, 11.5], [0, 13.5], [3.6, 11]] as const) {
      const fx = side * 6.9 + off
      tube(
        grid,
        [[fx, -23.2, 6.8], [fx + off * 0.3, -27.5, 9.6], [fx + off * 0.42, -23.2 - len, 11.8]],
        1.55,
        0.2,
        (t) => (t > 0.6 ? boneW : boneM)
      )
    }
    return grid
  }

  // Pernas ósseas com joelho, canela dupla e pé de três dedos enormes
  const leg = (side: number) => {
    const grid = new VoxelGrid()
    longBone(grid, [0, 0.4, 0], [side * 0.8, -9.6, 1.2], 1.85)
    ellipsoid(grid, [side * 0.8, -10.4, 1.6], [2.7, 2.5, 2.7], boneW)
    longBone(grid, [side * 0.8, -11, 1.2], [side * 0.4, -18.6, 1.8], 1.35)
    tube(grid, [[side * 2.5, -10.8, 0.2], [side * 2.2, -18.2, 0.6]], 0.72, 0.62, boneD)
    ellipsoid(grid, [side * 0.4, -19.4, 2], [2.3, 1.9, 2.6], boneM)
    for (const [off, len] of [[-3.8, 8.6], [0, 10.2], [3.8, 8.6]] as const) {
      const fx = side * 0.4 + off
      tube(
        grid,
        [[fx, -19.8, 3.6], [fx + off * 0.24, -21.2, 3.6 + len * 0.58], [fx + off * 0.34, -20.2, 3.6 + len]],
        1.6,
        0.22,
        (t) => (t > 0.62 ? boneW : boneM)
      )
      ellipsoid(grid, [fx, -19.5, 4.6], [1.65, 1.35, 1.65], boneW)
    }
    // Esporão traseiro
    tube(grid, [[side * 0.4, -19.6, 0.4], [side * 0.4, -20.6, -3.6]], 1.05, 0.2, boneM)
    return grid
  }

  // Cauda de vértebras segmentadas curvando pela lateral e para cima
  const tail = new VoxelGrid()
  const tailPoints: Pt[] = [
    [0, 0, 0], [-1.5, -2.6, -7], [-4.5, -4.2, -13.5], [-9.5, -3.8, -18],
    [-15, -1.2, -19.5], [-19, 3.4, -17], [-20.6, 9, -13],
  ]
  for (let s = 0; s < tailPoints.length - 1; s++) {
    const r = lerp(2.5, 0.95, s / (tailPoints.length - 2))
    longBone(tail, tailPoints[s], tailPoints[s + 1], r, s % 2 ? boneM : boneW)
  }
  tube(tail, [[-20.6, 9, -13], [-21.2, 14.5, -10.5]], 0.95, 0.16, boneW)
  for (let i = 1; i < tailPoints.length - 1; i++) {
    const [x, y, z] = tailPoints[i]
    tube(tail, [[x, y + 1.8, z], [x, y + 4.6 - i * 0.3, z - 1.8]], 0.95 - i * 0.09, 0.16, boneD)
  }

  return createVoxelBipedRig(
    (body, add) => {
      const t = add(body, [0, 24.5, 0], torso)
      const h = add(t, [0, 12.7, 4.4], head)
      const jawJoint = add(h, [0, -5.6, 0.2], jaw)
      return {
        torso: t,
        head: h,
        jaw: jawJoint,
        arms: [add(t, [9.4, 10.4, 1.6], arm(1)), add(t, [-9.4, 10.4, 1.6], arm(-1))],
        legs: [add(body, [6.2, 22.5, 0], leg(1)), add(body, [-6.2, 22.5, 0], leg(-1))],
        tail: add(t, [0, -8.6, -4.2], tail),
      }
    },
    {
      voxelSize: size,
      propScale: 2,
      mouth: [0, -2.5, 14],
      chest: [0, 28.5, 8.6],
      grip: [0, 3, 10.5],
      special: createVoxelBipedProjectile({
        // Dragãozinho do Ground Zero voando das costas: cabeça com
        // focinho/chifres/olhos, corpo terracota, barriga creme e
        // asinhas abertas — mesmo desenho do das costas
        grid: (() => {
          const grid = new VoxelGrid()
          const hide = '#A85A32'
          const hideD = '#6E3B26'
          const belly = '#D9C49A'
          tube(grid, [[0, 0, -7], [0, 0.3, -1], [0, 0.6, 3.5]], 2.5, 1.9, hide)
          ellipsoid(grid, [0, -1.5, -1.5], [1.55, 1, 3.2], belly)
          tube(grid, [[0, 0, -7], [0, 0.8, -10.5]], 1.7, 0.35, hide)
          tube(grid, [[0, 0.8, -10.5], [0, 2.4, -12]], 0.6, 0.12, boneM)
          ellipsoid(grid, [0, 0.9, 5.2], [2.35, 2.05, 2.4], hide)
          ellipsoid(grid, [0, 0.55, 7.6], [1.55, 1.3, 1.9], hide)
          ellipsoid(grid, [0, 0.7, 9.4], [1.02, 0.9, 1.05], hideD)
          tube(grid, [[0, -0.7, 4.6], [0, -0.9, 8.6]], 0.95, 0.6, belly)
          grid.set(-1, 1.5, 10, black).set(1, 1.5, 10, black)
          for (const side of [-1, 1]) {
            ellipsoid(grid, [side * 2.05, 1.7, 6.6], [0.58, 0.78, 0.78], black)
            grid.set(side * 2.4, 2.1, 7.1, '#FFF3D6')
            tube(grid, [[side * 1.4, 2.7, 4.4], [side * 2.4, 4.6, 1.6]], 0.7, 0.13, boneM)
            tube(grid, [[side * 1.3, 0.9, 8.2], [side * 1.3, -0.2, 8.2]], 0.36, 0.08, boneW)
            ellipsoid(grid, [side * 4.6, 1.8, -2.6], [2.7, 0.62, 3.1], '#5A4034')
            tube(grid, [[side * 1.8, 1.6, -0.4], [side * 7.2, 2.2, -4.6]], 0.68, 0.18, hideD)
            tube(grid, [[side * 2, -0.6, 1.8], [side * 3.8, -2.4, 3.4]], 0.78, 0.5, hide)
          }
          return grid
        })(),
        size: size * 1.7,
        colors: ['#D9C49A', '#A85A32', '#6E3B26'],
        joint: 'torso',
        origins: [[0, 0.72, -0.3]],
        range: 1.35,
        arc: 0.45,
      }),
    }
  )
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
