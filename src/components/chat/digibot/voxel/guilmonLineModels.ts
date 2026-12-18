import { createVoxelBipedProjectile } from './voxelBipedProjectile'
import { createVoxelBipedRig } from './voxelBipedRig'
import { VoxelGrid } from './voxelBuilder'
import { ellipsoid, named, voxelLine, voxelRing } from './voxelSculpt'

const red = '#C8474B'
const lightRed = '#E86658'
const darkRed = '#8C303B'
const black = '#382B37'
const ivory = '#F4DFCC'
const warmShade = '#CAADAD'
const steel = '#B7BFCE'
const steelLight = '#E3E3E2'
const steelShade = '#6A7389'
const fireColors = ['#FFF6D7', '#FFAC59', '#E75640'] as const
const sides = [1, -1] as const

export function addDigitalHazard(grid: VoxelGrid, y: number, z: number, color: string, inner: string) {
  grid.set(0, y, z, inner)
  grid.set(-1, y, z, color).set(1, y, z, color)
  grid.set(0, y + 1, z, color).set(0, y - 1, z, color)
  grid.box(-2, y + 1, z, -1, y + 2, z, color)
  grid.box(1, y + 1, z, 2, y + 2, z, color)
  grid.box(-1, y - 2, z, 1, y - 2, z, color)
  return grid
}

function amberEye(head: VoxelGrid, side: number, x: number, y: number, z: number) {
  ellipsoid(head, [side * x, y, z], [1.17, 1.48, 1.61], '#472A37')
  head.box(side * (x + 0.92), y - 0.5, z - 0.4, side * (x + 0.92), y + 0.38, z + 1.02, '#ECA84D')
  head.set(side * (x + 0.9), y + 0.84, z + 0.85, '#FFF1B8')
  head.set(side * (x + 1), y, z + 0.42, '#56343F')
}

function clawedFoot(side: number, length: number, bulk: number) {
  const g = ellipsoid(new VoxelGrid(), [side * 0.5, -2.5, 0], [bulk, 3.17, 2.1], red)
  voxelLine(g, [side * 0.54, -3.36, 0], [side * 0.74, -length + 1.74, -0.23], darkRed, 1.45)
  ellipsoid(g, [side * 0.72, -length + 0.75, 1.14], [bulk, 1.68, 2.32], red)
  g.box(0, -length, -1, side * 2, -length, 2, darkRed)
  for (const x of [side - 1, side + 1]) {
    g.set(x, -length + 1, 2, warmShade).set(x, -length + 1, 3, ivory)
    g.set(x, -length, 3, warmShade).set(x, -length, 4, ivory)
  }
  g.set(side, -length + 1, -2, ivory)
  voxelLine(g, [side * bulk, -length + 2, -0.1], [side * (bulk - 0.57), -length + 2, 2.15], black)
  return g
}

function stripedHand(side: number, length: number, heavy: boolean) {
  const reach = heavy ? 2.03 : 1.36
  const g = voxelLine(new VoxelGrid(), [0, 0, 0], [side * reach, -length * 0.6, 1.25], red, heavy ? 1.74 : 1.54)
  ellipsoid(g, [side * reach, -length + 1.61, 1.7], [heavy ? 2.33 : 1.89, 2.25, 1.95], lightRed)
  voxelLine(g, [side * (reach + 1), -length + 2.5, 0.53], [side * (reach - 0.65), -length + 2.64, 3.26], black)
  for (const digit of [-1, 0, 1]) {
    const x = Math.round(side * reach) + digit * 1.5
    voxelLine(g, [x, -length + 1, 2.43], [x, -length + 0.5, 3.45], warmShade)
    voxelLine(g, [x, -length + 0.5, 3.45], [x + digit * 0.42, -length - 0.55, 4.71 - Math.abs(digit) * 0.52], ivory)
  }
  return g
}

function stripedTail(length: number, bulk: number) {
  const g = voxelLine(new VoxelGrid(), [0, 0, 0], [0, -0.75, -length * 0.38], darkRed, bulk)
  voxelLine(g, [0, -0.75, -length * 0.38], [1.3, -0.5, -length * 0.73], red, bulk * 0.76)
  voxelLine(g, [1.3, -0.5, -length * 0.73], [2.7, 0.9, -length], lightRed, bulk * 0.53)
  for (const f of [0.38, 0.7]) {
    const x = f < 0.5 ? 0 : 1.3
    voxelLine(g, [x - 1.3, 0.08, -length * f], [x + 1.5, 0.12, -length * f], black, 1.03)
  }
  g.set(3, 1, -length - 1, darkRed)
  return g
}

function dragonMuzzle(wide: number, reach: number, brow: number) {
  const head = ellipsoid(new VoxelGrid(), [0, 2.63, -0.43], [wide, brow, 3.76], red)
  ellipsoid(head, [0, 1.87, reach * 0.59], [wide * 0.85, 2.22, reach * 0.64], lightRed)
  ellipsoid(head, [0, 0.83, reach * 0.79], [wide * 0.7, 1.17, reach * 0.46], red)
  for (const side of sides) {
    amberEye(head, side, wide - 0.93, 3.22, 2.26)
    voxelLine(head, [side * (wide - 1.4), 4.7, 1.64], [side * (wide - 1.03), 4.45, 4.28], darkRed, 1.04)
    head.set(side, 2, reach + 0.8, darkRed)
    head.set(side * (wide - 0.87), 1, reach * 0.79, black)
    head.set(side * (wide - 1.33), -0.2, reach * 0.91, ivory)
  }
  return head
}

function fireball(size: number, range: number) {
  const grid = ellipsoid(new VoxelGrid(), [0, 0, 0.77], [2.22, 2.55, 3], fireColors[1])
  voxelLine(grid, [0, 0, 0.6], [0, 0, 5], fireColors[0], 1.28)
  grid.set(-2, -1, -2, fireColors[2]).set(2, 1, -3, fireColors[2])
  return createVoxelBipedProjectile({
    grid, size, colors: fireColors, joint: 'head', origins: [[0, 0.08, size * 7.65]], range, spin: 2.5,
  })
}

export function createGuilmonVoxelRig() {
  const size = 0.092
  const body = ellipsoid(new VoxelGrid(), [0, 2.95, -0.62], [3.87, 5.2, 3.38], darkRed)
  ellipsoid(body, [0, 4.2, -0.1], [3.75, 4.94, 3.38], red)
  ellipsoid(body, [0, 2.81, 1.55], [3, 4.03, 2.61], ivory)
  const emblem = addDigitalHazard(new VoxelGrid(), 4, 4, '#62444B', '#D77C6C')
  const head = dragonMuzzle(4.51, 5.4, 4.32)
  head.set(0, 4, 4, black).set(-1, 3, 5, black).set(1, 3, 5, black)
  const ear = (side: number) => {
    const g = voxelLine(new VoxelGrid(), [0, 0, 0], [side * 2.38, 1.76, -2.06], red, 1.38)
    voxelLine(g, [side * 2.38, 1.76, -2.06], [side * 3.9, 2.48, -4.59], darkRed, 1.1)
    voxelLine(g, [side * 0.7, 0.23, 0.48], [side * 3.36, 1.61, -2.4], '#F18B79')
    return g
  }

  return createVoxelBipedRig((root, add) => {
    const torso = add(root, [0, 7.5, 0], body)
    named(add(torso, [0, 0, 0.2], emblem), 'digital-hazard')
    const face = add(torso, [0, 7.6, 0.82], head)
    for (const side of sides) named(add(face, [side * 3.02, 4.15, -1.87], ear(side)), 'wing-ear')
    return {
      torso, head: face,
      jaw: add(face, [0, -0.38, 1.45],
        ellipsoid(new VoxelGrid(), [0, 0, 2.05], [2.77, 1.23, 3.63], ivory).set(0, 0, 5, warmShade)),
      arms: [add(torso, [3.1, 5.18, 0.24], stripedHand(1, 6.5, false)),
        add(torso, [-3.1, 5.18, 0.24], stripedHand(-1, 6.5, false))],
      legs: [add(root, [2.27, 7.5, 0], clawedFoot(1, 7, 1.96)),
        add(root, [-2.27, 7.5, 0], clawedFoot(-1, 7, 1.96))],
      tail: named(add(torso, [0, 0.56, -2.85], stripedTail(9, 1.96)), 'striped-tail'),
    }
  }, { voxelSize: size, mouth: [0, 0.5, 8.05], chest: [0, 10.6, 8.8], grip: [0, 3.38, 8], special: fireball(size, 0.85) })
}

export function createGrowlmonVoxelRig() {
  // Grade fina (voxel 0,04, propScale 2): Growlmon da referência composta —
  // corpo vermelho vivo, peito/barriga brancos estreitos, crina branca em
  // espinhos atrás da cabeça, dois chifres altos de ponta preta, garras
  // enormes brancas de ponta preta, faixas pretas com glifos amarelos nos
  // antebraços e coxas, Digital Hazard nos ombros, lâmina de plasma no
  // cotovelo e cauda longa curvada para cima com faixas pretas.
  const size = 0.04
  const skin = '#D63A2F'
  const skinLight = '#E8543F'
  const skinDark = '#A82A2E'
  const white = '#F7F2E8'
  const maneWhite = '#FFFFFF'
  const maneShade = '#C9CDD6'
  const ink = '#26202B'
  const glyph = '#F2C230'
  const clawWhite = '#F4F6F8'
  const clawShade = '#B9C2CC'
  const eyeYellow = '#F5C518'

  // Torso: quadril, peito largo e barriga branca estreita subindo ao pescoço.
  const body = ellipsoid(new VoxelGrid(), [0, 1, -1], [9, 7.5, 7], skinDark)
  ellipsoid(body, [0, 10, -0.5], [10.5, 9.5, 7.5], skin)
  ellipsoid(body, [0, 14, 0.5], [9.5, 6.5, 7], skinLight)
  ellipsoid(body, [0, 7, 4.4], [4.6, 8, 4], white)
  ellipsoid(body, [0, 0, 3.8], [4, 4.5, 3.8], white)
  ellipsoid(body, [0, 14.5, 4], [4.2, 6, 3.6], white)
  ellipsoid(body, [0, 19, 2.5], [3.6, 3.5, 3.2], white)
  // Triângulos pretos nas laterais do peito/barriga.
  for (const side of sides) {
    body.set(side * 5, 13, 7.2, ink).set(side * 6, 12, 6.6, ink).set(side * 5, 11, 7.4, ink)
    body.set(side * 6, 4, 6.4, ink).set(side * 5, 3, 7.2, ink)
    // Ombro musculoso com Digital Hazard preto na face externa.
    ellipsoid(body, [side * 10.5, 15, 0], [5, 5.5, 5.2], skin)
    ellipsoid(body, [side * 11.5, 16.5, 0.5], [4, 4, 4.4], skinLight)
    const hx = side * 15.2
    body.set(hx, 15, 0, ink)
    for (const [dy, dz] of [[2, 0], [-2, 0], [0, 2], [0, -2], [2, 2], [2, -2], [-2, 2], [-2, -2]] as const) {
      body.set(hx, 15 + dy, dz, ink)
    }
    body.set(hx, 15, 0, skinDark)
  }

  // Cabeça: crânio, focinho longo, chifres, crina, orelhas e marcas.
  const head = ellipsoid(new VoxelGrid(), [0, 3, -1], [7, 6, 6.5], skin)
  ellipsoid(head, [0, 5, 0], [6.2, 4.5, 5.5], skinLight)
  ellipsoid(head, [0, 1.2, 6.5], [5.4, 3.6, 7], skin)
  ellipsoid(head, [0, 0.2, 11.5], [4.4, 2.6, 4.5], skinLight)
  ellipsoid(head, [0, -1.8, 8], [4.6, 2.2, 6], white)
  for (const side of sides) {
    // Chifre alto: base vermelha, ponta preta longa.
    voxelLine(head, [side * 3.5, 7, -1], [side * 5, 13, -2.5], skinDark, 1.7)
    voxelLine(head, [side * 5, 13, -2.5], [side * 6.2, 19, -4], ink, 1.15)
    voxelLine(head, [side * 5.8, 16.5, -3.4], [side * 6.6, 21, -4.4], ink, 0.55)
    // Orelha-asa pequena vermelha atrás da bochecha.
    voxelLine(head, [side * 6, 4, -2], [side * 11, 6.5, -5], skin, 1.5)
    voxelLine(head, [side * 11, 6.5, -5], [side * 13, 5, -7], skinDark, 0.8)
    voxelLine(head, [side * 7, 3.4, -2.4], [side * 11.5, 5.4, -5.4], skinLight, 0.7)
    // Olho amarelo pequeno e afiado, embutido na lateral do crânio sob a
    // sobrancelha (como na referência), sem saltar da cabeça: as células
    // externas ficam rentes à superfície (x=5 atrás, x=4 na quina do focinho).
    head.set(side * 5, 6, 2, ink).set(side * 5, 6, 3, ink).set(side * 4, 6, 4, ink)
    head.set(side * 5, 5, 2, ink).set(side * 4, 4, 5, ink)
    head.set(side * 5, 4, 3, eyeYellow).set(side * 4, 5, 4, eyeYellow)
    head.set(side * 4, 4, 4, eyeYellow).set(side * 5, 5, 3, ink)
    voxelLine(head, [side * 3, 7.2, 3.6], [side * 5, 6.6, 3], ink, 0.7)
    // Listras pretas na bochecha e narina.
    voxelLine(head, [side * 6.4, 1.8, 5.4], [side * 5.2, -0.6, 7.6], ink, 0.8)
    voxelLine(head, [side * 6.6, 0.4, 4.6], [side * 5.6, -1.8, 6.4], ink, 0.7)
    head.set(side * 2, 1.8, 15.2, ink)
    // Presas superiores brancas.
    for (const z of [14, 11, 8]) {
      head.set(side * 4.2, -1.6, z, clawWhite).set(side * 4.2, -2.6, z, clawWhite)
    }
    head.set(side * 3.4, -2.4, 15, clawWhite).set(side * 3.4, -3.8, 15, clawWhite)
  }
  // Crina branca em espinhos atrás da cabeça e do pescoço (não um bloco).
  const mane = new VoxelGrid()
  const spikes: Array<[number, number, number, number, number, number]> = [
    [0, 8, -4, 0, 14, -8], [-3, 7.5, -4, -6, 13, -8.5], [3, 7.5, -4, 6, 13, -8.5],
    [-5.5, 6, -4.5, -10, 10.5, -9], [5.5, 6, -4.5, 10, 10.5, -9],
    [-6.5, 3.5, -5, -12, 6, -10], [6.5, 3.5, -5, 12, 6, -10],
    [-6, 0.5, -5.5, -11.5, 1, -11], [6, 0.5, -5.5, 11.5, 1, -11],
    [-4.5, -2.5, -6, -9, -3.5, -12], [4.5, -2.5, -6, 9, -3.5, -12],
    [0, 6, -6, 0, 11, -11], [0, 2, -7, 0, 6, -13], [0, -2, -7.5, 0, 1, -14],
  ]
  for (const [x0, y0, z0, x1, y1, z1] of spikes) {
    voxelLine(mane, [x0, y0, z0], [x1, y1, z1], maneWhite, 1.65)
    voxelLine(mane, [(x0 + x1) / 2, (y0 + y1) / 2 - 0.8, (z0 + z1) / 2],
      [x1, y1 - 0.6, z1 - 0.6], maneShade, 0.7)
  }

  // Crista vermelha entre os chifres e sobrancelhas marcadas.
  voxelLine(head, [0, 8.5, 3], [0, 10, -3], skinDark, 1.1)
  for (const side of sides) {
    voxelLine(head, [side * 2.5, 7.6, 4.2], [side * 5, 6.9, 3.2], skinDark, 0.9)
  }

  // Braço: antebraço enorme, faixa preta com glifos, 3 garras gigantes.
  const armGrid = (side: number) => {
    const g = new VoxelGrid()
    voxelLine(g, [0, 0, 0], [side * 3.5, -8, 0.5], skin, 3.6)
    ellipsoid(g, [side * 1.5, -3, 0], [4.2, 5, 4.2], skinLight)
    voxelLine(g, [side * 3.5, -8, 0.5], [side * 5, -15, 2], skin, 4.1)
    ellipsoid(g, [side * 5, -16, 2.5], [4.6, 4.2, 4.4], skinLight)
    // Faixa preta com glifos amarelos no antebraço.
    ellipsoid(g, [side * 4.6, -12.5, 1.6], [4.7, 1.9, 4.7], ink)
    for (const dz of [-2.5, 0, 2.5]) g.set(side * 9, -12.5, 1.6 + dz, glyph)
    for (const dx of [-2, 1]) g.set(side * 4.6 + dx, -12.5, 6.1, glyph)
    // Triângulos pretos no dorso da mão.
    g.set(side * 5, -14.5, 6.6, ink).set(side * 3.6, -15.8, 6.6, ink).set(side * 6.4, -15.8, 6.6, ink)
    // Três garras enormes brancas de ponta preta, apontando p/ baixo/frente.
    for (const digit of [-1, 0, 1]) {
      const x = side * 5 + digit * 3.4
      voxelLine(g, [x, -18, 4.5], [x + digit * 0.9, -22, 8], clawWhite, 1.8)
      voxelLine(g, [x + digit * 0.9, -22, 8], [x + digit * 1.3, -25, 10.5], clawShade, 1.2)
      voxelLine(g, [x + digit * 1.3, -25, 10.5], [x + digit * 1.6, -27.5, 12], ink, 0.7)
    }
    return g
  }
  // Lâmina de plasma: fina, prateada, saindo do cotovelo para trás/cima.
  const plasmaBlade = (side: number) => {
    const g = new VoxelGrid()
    for (const off of [-0.9, 0, 0.9]) {
      voxelLine(g, [side * 3.5 + off, -8.5, -1], [side * 6.5 + off, -3, -11], steel, 0.85)
      voxelLine(g, [side * 6.5 + off, -3, -11], [side * 8 + off * 0.5, 1.5, -19], steelLight, 0.6)
    }
    voxelLine(g, [side * 4.5, -7, -3], [side * 7.6, 0.5, -17.5], '#DFF4FF', 0.45)
    return g
  }

  // Perna: coxa grossa com faixa, joelho marcado, pé com 3 garras gigantes.
  const legGrid = (side: number) => {
    const g = new VoxelGrid()
    ellipsoid(g, [0, -3, 0], [5.6, 7, 5.6], skin)
    ellipsoid(g, [side * 0.8, -1, 1], [5, 5.5, 5], skinLight)
    ellipsoid(g, [0, -9.5, 0.6], [5.4, 1.8, 5.4], ink)
    for (const dz of [-2.5, 0.5]) g.set(side * 5.2, -9.5, dz, glyph)
    g.set(0, -9.5, 5.8, glyph).set(2.4, -9.5, 5.2, glyph)
    voxelLine(g, [0, -11, 0.5], [0, -15.5, 1.5], skin, 3.4)
    // Triângulo preto no joelho.
    g.set(0, -12.5, 4.6, ink).set(-1.6, -14, 4.4, ink).set(1.6, -14, 4.4, ink)
    ellipsoid(g, [0, -16.5, 3.5], [5, 2.6, 6], skin)
    g.set(0, -14.8, 6.5, ink).set(-2, -15.2, 8, ink).set(2, -15.2, 8, ink)
    for (const digit of [-1, 0, 1]) {
      const x = digit * 3.6
      voxelLine(g, [x, -16.8, 7], [x + digit * 0.8, -17.6, 11], clawWhite, 2.05)
      voxelLine(g, [x + digit * 0.8, -17.6, 11], [x + digit * 1.2, -18.2, 13.8], clawShade, 1.35)
      voxelLine(g, [x + digit * 1.2, -18.2, 13.8], [x + digit * 1.5, -18.6, 15.8], ink, 0.75)
    }
    // Garra traseira do calcanhar.
    voxelLine(g, [0, -17.5, -2], [0, -18.4, -5.5], clawWhite, 1.1)
    g.set(0, -18.6, -6.6, ink)
    return g
  }

  // Cauda longa curvada para cima, faixas pretas e ponta preta.
  const tail = new VoxelGrid()
  voxelLine(tail, [0, 0, 0], [-2, -1, -9], skinDark, 4.4)
  voxelLine(tail, [-2, -1, -9], [-6, 2, -16], skin, 3.7)
  voxelLine(tail, [-6, 2, -16], [-11, 9, -19], skin, 3.2)
  voxelLine(tail, [-11, 9, -19], [-13.5, 18, -20], skinLight, 2.6)
  voxelLine(tail, [-13.5, 18, -20], [-14.5, 27, -19], skin, 2)
  ellipsoid(tail, [-6.8, 3.6, -16.8], [3.4, 3.4, 1.6], ink)
  ellipsoid(tail, [-12, 12.5, -19.6], [3, 3, 1.6], ink)
  ellipsoid(tail, [-14.2, 22.5, -19.6], [2.4, 2.4, 1.5], ink)
  voxelLine(tail, [-14.5, 27, -19], [-15, 32, -18], ink, 1.25)
  voxelLine(tail, [-15, 32, -18], [-15.3, 35.5, -17.4], ink, 0.6)

  return createVoxelBipedRig((root, add) => {
    const torso = add(root, [0, 19, -1], body)
    const face = add(torso, [0, 20, 3.5], head)
    named(add(face, [0, 0, 0], mane), 'white-mane')
    const arm = (side: number) => {
      const joint = add(torso, [side * 13, 15, 0.5], armGrid(side))
      named(add(joint, [0, 0, 0], plasmaBlade(side)), 'plasma-blade')
      return joint
    }
    return {
      torso, head: face,
      jaw: add(face, [0, -2.8, 5],
        ellipsoid(new VoxelGrid(), [0, -0.6, 4.5], [3.9, 1.7, 5.5], white)
          .box(-2, 0.8, 6, 2, 0.8, 9, '#7A3040')),
      arms: [arm(1), arm(-1)],
      legs: [add(root, [6.5, 20.5, -0.5], legGrid(1)),
        add(root, [-6.5, 20.5, -0.5], legGrid(-1))],
      tail: named(add(torso, [0, 2, -6], tail), 'striped-tail'),
    }
  }, {
    voxelSize: size, propScale: 2,
    mouth: [0, -1, 19], chest: [0, 26, 11], grip: [0, 6, 12],
    special: fireball(size * 2, 0.91),
  })
}

export function createWarGrowlmonVoxelRig() {
  // Grade fina (voxel 0,04, propScale 2): WarGrowlmon da referência composta —
  // Growlmon mecanizado em Chrome Digizoid: placa peitoral prateada com topo
  // vermelho e símbolo de radiação, canhões duplos no peito, verniers enormes
  // nos ombros apontando para trás, antebraços cinza com lâminas pêndulo
  // gigantes, focinho com restrição metálica, crina branca, barriga branca,
  // faixas com glifos nas coxas e cauda laranja listrada.
  const size = 0.04
  const skin = '#D63A2F'
  const skinLight = '#E8543F'
  const skinDark = '#A82A2E'
  const white = '#F7F2E8'
  const maneWhite = '#FFFFFF'
  const maneShade = '#C9CDD6'
  const ink = '#26202B'
  const glyph = '#F2C230'
  const clawWhite = '#F4F6F8'
  const clawShade = '#B9C2CC'
  const eyeYellow = '#F5C518'
  const armor = '#D8DCE2'
  const armorLight = '#F2F4F6'
  const armorShade = '#8E97A6'
  const armorDark = '#565E6E'
  const gunmetal = '#3E4450'
  const plateRed = '#B03040'

  // Torso: quadril vermelho, barriga branca estreita, placa peitoral.
  const body = ellipsoid(new VoxelGrid(), [0, 1, -1], [9.5, 7.5, 7], skinDark)
  ellipsoid(body, [0, 6, 0], [9, 6, 6.5], skin)
  ellipsoid(body, [0, 5, 4.2], [4.4, 7.5, 3.8], white)
  ellipsoid(body, [0, -1, 3.6], [3.8, 4, 3.6], white)
  // Placa peitoral prateada larga, abaulada, com borda inferior.
  ellipsoid(body, [0, 13.5, 1.5], [13, 6.5, 7.5], armorShade)
  ellipsoid(body, [0, 14.5, 2.5], [12.5, 6, 7], armor)
  ellipsoid(body, [0, 16.5, 3], [11.5, 4.5, 6.5], armorLight)
  // Topo vermelho da placa (como na referência), inclinado p/ os ombros.
  ellipsoid(body, [0, 19, 1], [12.5, 2.8, 7], plateRed)
  ellipsoid(body, [0, 20.2, 0], [10.5, 1.8, 6], plateRed)
  for (const side of sides) {
    ellipsoid(body, [side * 11, 18, 0.5], [4.5, 3.2, 5.5], plateRed)
    // Botões brancos no topo vermelho.
    body.set(side * 7, 21.6, 2.5, armorLight).set(side * 7, 21.6, 0.5, armorLight)
    body.set(side * 7, 21.6, -1.5, armorLight)
    // Espinho central inferior da placa.
    voxelLine(body, [side * 4.5, 10, 8.2], [side * 4.5, 8, 9], armorLight, 0.8)
  }
  // Símbolo de radiação preto no centro do peito.
  body.set(0, 12.2, 9.8, ink)
  for (const [dx, dy] of [[-2.6, 1.8], [2.6, 1.8], [0, -3]] as const) {
    voxelLine(body, [dx * 0.35, 12.2 + dy * 0.35, 9.8], [dx, 12.2 + dy, 9.6], ink, 1.05)
  }
  voxelRing(body, [0, 12.2, 9.9], [1.5, 1.5], ink)
  // Pescoço branco acima da placa.
  ellipsoid(body, [0, 21.5, 2], [4, 3, 3.6], white)

  // Canhões duplos do peito (Atomic Blaster): cilindros brancos c/ boca escura.
  const cannon = (side: number) => {
    const g = new VoxelGrid()
    for (let z = 0; z <= 6; z++) {
      ellipsoid(g, [side * 9.2, 13.5, 6 + z], [2.45, 2.45, 1.2], z > 4 ? armorLight : armor)
    }
    ellipsoid(g, [side * 9.2, 13.5, 12.6], [2.65, 2.65, 0.9], armorLight)
    ellipsoid(g, [side * 9.2, 13.5, 13.2], [1.5, 1.5, 0.7], gunmetal)
    g.set(side * 9.2, 13.5, 13.8, ink)
    voxelRing(g, [side * 9.2, 13.5, 13.4], [2.05, 2.05], armorShade)
    return g
  }

  // Verniers dos ombros: asas mecânicas enormes apontando para trás,
  // topo vermelho, corpo prateado, ponta afiada e bocais.
  const vernier = (side: number) => {
    const g = new VoxelGrid()
    // Lâmina principal: larga na base, afinando até a ponta traseira.
    for (let i = 0; i <= 10; i++) {
      const t = i / 10
      const x = side * (8 + t * 13)
      const z = 2 - t * 18
      const y = 18.5 + t * 5
      const w = 5.5 * (1 - t * 0.72)
      ellipsoid(g, [x, y, z], [w, 2.1 - t * 1.1, 3.2], armor)
      ellipsoid(g, [x, y + 1.9 - t, z], [w * 0.96, 1.15, 3], plateRed)
      ellipsoid(g, [x, y - 1.9 + t * 0.8, z], [w * 0.9, 1, 2.8], armorShade)
    }
    voxelLine(g, [side * 21, 23.5, -16], [side * 24, 25, -21], armorLight, 0.75)
    voxelLine(g, [side * 18, 22.6, -13], [side * 23.5, 24.6, -20.5], armorLight, 0.45)
    // Bocais do propulsor na face inferior/traseira da base.
    for (const dz of [-3, 0, 3]) {
      ellipsoid(g, [side * 10.5, 15.2, -2 + dz], [2, 1.6, 1.8], gunmetal)
      g.set(side * 10.5, 14, -2 + dz, ink)
    }
    // Detalhes: parafusos e faixa escura.
    for (const dz of [3, 0, -3, -6]) g.set(side * 13.5, 19.8, dz, armorDark)
    voxelLine(g, [side * 8, 16.4, 4], [side * 14, 18.6, -12], armorDark, 0.55)
    return g
  }

  // Cabeça: crânio vermelho, focinho com restrição metálica, crina, chifres.
  const head = ellipsoid(new VoxelGrid(), [0, 3, -1], [6.8, 5.8, 6.2], skin)
  ellipsoid(head, [0, 5, 0], [6, 4.4, 5.4], skinLight)
  ellipsoid(head, [0, 1.4, 6], [5.2, 3.4, 6.5], skin)
  ellipsoid(head, [0, 0.6, 11], [4.2, 2.4, 4.2], skinLight)
  for (const side of sides) {
    // Chifre-lâmina vermelho alto e afiado.
    voxelLine(head, [side * 3.2, 7, -0.5], [side * 5.2, 13.5, -2.5], skinDark, 1.6)
    voxelLine(head, [side * 5.2, 13.5, -2.5], [side * 6.8, 19.5, -4.5], plateRed, 1.05)
    voxelLine(head, [side * 6.2, 16.5, -3.6], [side * 7.4, 21.5, -5], plateRed, 0.5)
    // Espinho lateral da bochecha.
    voxelLine(head, [side * 6, 4.5, -1], [side * 10.5, 7, -4], skinDark, 1.25)
    voxelLine(head, [side * 10.5, 7, -4], [side * 12.5, 6, -6.5], plateRed, 0.65)
    // Olho amarelo embutido sob a sobrancelha (sem esbugalhar).
    head.set(side * 5, 6, 2, ink).set(side * 5, 6, 3, ink).set(side * 4, 6, 4, ink)
    head.set(side * 5, 5, 2, ink).set(side * 4, 4, 5, ink)
    head.set(side * 5, 4, 3, eyeYellow).set(side * 4, 5, 4, eyeYellow)
    head.set(side * 4, 4, 4, eyeYellow).set(side * 5, 5, 3, ink)
    voxelLine(head, [side * 2.6, 7.4, 4], [side * 5, 6.7, 3], skinDark, 0.85)
    // Listras pretas na bochecha e narina.
    voxelLine(head, [side * 6.2, 2, 5], [side * 5, -0.4, 7.2], ink, 0.75)
    voxelLine(head, [side * 6.4, 0.6, 4.2], [side * 5.4, -1.6, 6], ink, 0.65)
    head.set(side * 1.8, 1.6, 14.6, ink)
  }
  // Restrição metálica do focinho: cinta prateada sobre o focinho e
  // mandíbula mecânica cinza com dentes vermelhos em zigue-zague.
  const restraint = new VoxelGrid()
  ellipsoid(restraint, [0, 1.8, 9.5], [5.6, 1.5, 3.4], armorShade)
  ellipsoid(restraint, [0, 2.6, 10.5], [5.2, 1.1, 2.6], armor)
  for (const side of sides) {
    voxelLine(restraint, [side * 5.4, 1.5, 8], [side * 6.4, -1, 3], armorShade, 1.15)
    voxelLine(restraint, [side * 6.4, -1, 3], [side * 6.2, -3.4, 5.5], gunmetal, 1.3)
    restraint.set(side * 5.6, 2.2, 11.5, ink)
  }
  // Crina branca em espinhos atrás da cabeça/pescoço.
  const mane = new VoxelGrid()
  const spikes: Array<[number, number, number, number, number, number]> = [
    [0, 8, -4, 0, 14, -8], [-3, 7.5, -4, -6, 13, -8.5], [3, 7.5, -4, 6, 13, -8.5],
    [-5.5, 6, -4.5, -10, 10.5, -9], [5.5, 6, -4.5, 10, 10.5, -9],
    [-6.5, 3.5, -5, -12, 6, -10], [6.5, 3.5, -5, 12, 6, -10],
    [-6, 0.5, -5.5, -11.5, 1, -11], [6, 0.5, -5.5, 11.5, 1, -11],
    [-4.5, -2.5, -6, -9, -3.5, -12], [4.5, -2.5, -6, 9, -3.5, -12],
    [0, 6, -6, 0, 11, -11], [0, 2, -7, 0, 6, -13], [0, -2, -7.5, 0, 1, -14],
  ]
  for (const [x0, y0, z0, x1, y1, z1] of spikes) {
    voxelLine(mane, [x0, y0, z0], [x1, y1, z1], maneWhite, 1.65)
    voxelLine(mane, [(x0 + x1) / 2, (y0 + y1) / 2 - 0.8, (z0 + z1) / 2],
      [x1, y1 - 0.6, z1 - 0.6], maneShade, 0.7)
  }

  // Braço: ombro mecânico, antebraço cinza enorme, 3 garras prateadas.
  const armGrid = (side: number) => {
    const g = new VoxelGrid()
    ellipsoid(g, [0, -1, 0], [5, 4.6, 5], armorShade)
    ellipsoid(g, [side * 1, 0.5, 0.5], [4.4, 3.6, 4.4], armor)
    voxelLine(g, [0, -2, 0], [side * 2.5, -8, 0.5], gunmetal, 3.2)
    // Antebraço-armadura cinza: bloco maciço afunilando p/ a mão.
    ellipsoid(g, [side * 3.5, -13, 1], [5.6, 7.5, 5.6], armorDark)
    ellipsoid(g, [side * 4, -11, 1.5], [5.2, 6, 5.2], armorShade)
    ellipsoid(g, [side * 4.5, -18.5, 2], [4.8, 4, 4.8], gunmetal)
    voxelLine(g, [side * 8.6, -8, 1], [side * 9, -17, 2], armorLight, 0.7)
    for (const y of [-9, -12, -15]) g.set(side * 9.2, y, 1.4, ink)
    // Três garras prateadas longas e curvas.
    for (const digit of [-1, 0, 1]) {
      const x = side * 4.5 + digit * 3.4
      voxelLine(g, [x, -20.5, 3.5], [x + digit * 0.8, -25, 6.5], clawWhite, 1.55)
      voxelLine(g, [x + digit * 0.8, -25, 6.5], [x + digit * 1.2, -28.5, 8.5], clawShade, 1.05)
      voxelLine(g, [x + digit * 1.2, -28.5, 8.5], [x + digit * 1.5, -31, 9.8], armorLight, 0.6)
    }
    return g
  }
  // Lâmina pêndulo: pequena lua crescente num sentido só — arco único no
  // plano do antebraço, dorso convexo para trás e fio côncavo para a frente,
  // afinando nas duas pontas (sem curva em S nem ponta divergente).
  const pendulumBlade = (side: number) => {
    const g = new VoxelGrid()
    for (let i = 0; i <= 16; i++) {
      const t = i / 16
      const y = -5 - t * 19
      // Centro do arco desloca só para trás e volta: uma curva só.
      const z = -0.5 - Math.sin(t * Math.PI) * 5
      const x = side * 11.3
      // Largura da lua: fina nas pontas, mais larga no meio-baixo.
      const w = 0.45 + Math.sin(Math.pow(t, 0.85) * Math.PI) * 2.7
      ellipsoid(g, [x, y, z], [0.8, 1.55, w], armorShade)
      // Fio claro acompanhando a borda côncava (frente) da lua.
      ellipsoid(g, [x + side * 0.55, y, z + w * 0.72], [0.5, 1.45, Math.max(0.45, w * 0.42)], armorLight)
    }
    // Suporte curto ligando a ponta superior ao antebraço.
    voxelLine(g, [side * 8.8, -4.5, -1], [side * 11.3, -6, -1.6], gunmetal, 1.25)
    return g
  }
  // Assault Balancer: cabo segmentado saindo das costas do braço.
  const balancer = (side: number) => {
    const g = new VoxelGrid()
    voxelLine(g, [side * 3, -6, -4], [side * 7, -2, -11], armorShade, 1.15)
    voxelLine(g, [side * 7, -2, -11], [side * 11, 3, -15], armor, 1)
    voxelLine(g, [side * 11, 3, -15], [side * 13, 7, -15.5], armorShade, 0.9)
    g.set(side * 13.4, 8, -15.3, plateRed)
    return g
  }

  // Perna: coxa vermelha com faixa de glifos, pé enorme c/ garras pretas.
  const legGrid = (side: number) => {
    const g = new VoxelGrid()
    ellipsoid(g, [0, -3, 0], [5.8, 7.2, 5.8], skin)
    ellipsoid(g, [side * 0.8, -1, 1], [5.2, 5.5, 5.2], skinLight)
    ellipsoid(g, [0, -9.5, 0.6], [5.6, 1.9, 5.6], ink)
    for (const dz of [-2.5, 0.5]) g.set(side * 5.4, -9.5, dz, glyph)
    g.set(0, -9.5, 6, glyph).set(2.4, -9.5, 5.4, glyph).set(-2.4, -9.5, 5.4, glyph)
    voxelLine(g, [0, -11, 0.5], [0, -15.5, 1.5], skin, 3.5)
    g.set(0, -12.5, 4.8, ink).set(-1.6, -14, 4.6, ink).set(1.6, -14, 4.6, ink)
    ellipsoid(g, [0, -16.8, 3.5], [5.2, 2.7, 6.2], skin)
    g.set(0, -15, 6.8, ink).set(-2, -15.4, 8.4, ink).set(2, -15.4, 8.4, ink)
    for (const digit of [-1, 0, 1]) {
      const x = digit * 3.7
      voxelLine(g, [x, -17, 7.2], [x + digit * 0.8, -17.8, 11.2], clawWhite, 2.1)
      voxelLine(g, [x + digit * 0.8, -17.8, 11.2], [x + digit * 1.2, -18.4, 14], ink, 1.45)
      voxelLine(g, [x + digit * 1.2, -18.4, 14], [x + digit * 1.5, -18.8, 16.2], ink, 0.8)
    }
    voxelLine(g, [0, -17.8, -2], [0, -18.6, -5.5], clawWhite, 1.1)
    g.set(0, -18.8, -6.6, ink)
    return g
  }

  // Cauda laranja longa com listras pretas e ponta preta, curvada p/ cima.
  const tail = new VoxelGrid()
  voxelLine(tail, [0, 0, 0], [-2, -1, -9], skinDark, 4.4)
  voxelLine(tail, [-2, -1, -9], [-6, 2, -16], skin, 3.7)
  voxelLine(tail, [-6, 2, -16], [-11, 9, -19], skinLight, 3.2)
  voxelLine(tail, [-11, 9, -19], [-13.5, 18, -20], skin, 2.6)
  voxelLine(tail, [-13.5, 18, -20], [-14.5, 27, -19], skinLight, 2)
  ellipsoid(tail, [-6.8, 3.6, -16.8], [3.4, 3.4, 1.6], ink)
  ellipsoid(tail, [-12, 12.5, -19.6], [3, 3, 1.6], ink)
  ellipsoid(tail, [-14.2, 22.5, -19.6], [2.4, 2.4, 1.5], ink)
  voxelLine(tail, [-14.5, 27, -19], [-15, 32, -18], ink, 1.25)
  voxelLine(tail, [-15, 32, -18], [-15.3, 35.5, -17.4], ink, 0.6)

  const atomic = voxelLine(new VoxelGrid(), [0, 0, -2], [0, 0, 6], '#FFF2CF', 1.26)
  voxelLine(atomic, [0, 0, 0], [0, 0, 4.6], '#F5B096', 2.0)
  voxelLine(atomic, [0, 0, 1], [0, 0, 7], '#FFF6E6', 1.13)

  return createVoxelBipedRig((root, add) => {
    const torso = add(root, [0, 20, -1], body)
    const face = add(torso, [0, 21, 3.5], head)
    named(add(face, [0, 0, 0], mane), 'white-mane')
    named(add(face, [0, 0, 0], restraint), 'muzzle-restraints')
    for (const side of sides) {
      named(add(torso, [0, 0, 0], cannon(side)), 'atomic-blaster')
      named(add(torso, [0, 0, 0], vernier(side)), 'vernier-thruster')
    }
    const arm = (side: number) => {
      const joint = add(torso, [side * 13.5, 15.5, 0.5], armGrid(side))
      named(add(joint, [0, 0, 0], pendulumBlade(side)), 'pendulum-blade')
      named(add(joint, [0, 0, 0], balancer(side)), 'assault-balancer')
      return joint
    }
    return {
      torso, head: face,
      jaw: add(face, [0, -3, 5],
        ellipsoid(new VoxelGrid(), [0, -0.8, 4.5], [3.9, 1.7, 5.6], armorShade)
          .box(-2.4, 0.6, 6, 2.4, 0.6, 9.4, armorShade)
          .set(-1.6, 1.2, 9.6, plateRed).set(0, 0.4, 9.8, plateRed).set(1.6, 1.2, 9.6, plateRed)),
      arms: [arm(1), arm(-1)],
      legs: [add(root, [7.6, 20.5, -0.5], legGrid(1)),
        add(root, [-7.6, 20.5, -0.5], legGrid(-1))],
      tail: named(add(torso, [0, 2, -6], tail), 'striped-tail'),
    }
  }, {
    voxelSize: size, propScale: 2,
    mouth: [0, 0, 19], chest: [0, 27, 12], grip: [0, 6, 13],
    special: createVoxelBipedProjectile({
      grid: atomic, size: size * 2, colors: ['#FFF2D9', '#F2AF8A', '#D76969'], joint: 'torso',
      origins: [[-0.68, 1.08, 1.1], [0.68, 1.08, 1.1]], range: 0.84,
    }),
  })
}
