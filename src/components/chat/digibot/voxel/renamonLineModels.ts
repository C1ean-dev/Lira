import { createVoxelBipedProjectile } from './voxelBipedProjectile'
import { createVoxelBipedRig } from './voxelBipedRig'
import { VoxelGrid } from './voxelBuilder'
import { ellipsoid, named, voxelLine, voxelRing } from './voxelSculpt'
import { createVoxelWolfRig } from './voxelWolfRig'

const gold = '#E8B753'
const goldLight = '#F5CF78'
const goldShadow = '#B47C49'
const cream = '#F6E8D2'
const charcoal = '#3A2E43'
const lilac = '#A17EB6'
const violet = '#625078'
const plum = '#493955'
const sides = [1, -1] as const

function taijitu(grid: VoxelGrid, [cx, cy, z]: readonly [number, number, number], radius: number) {
  for (let dx = -radius; dx <= radius; dx++) {
    for (let dy = -radius; dy <= radius; dy++) {
      if (dx * dx + dy * dy > (radius + 0.28) ** 2) continue
      const boundary = Math.sin((dy / radius) * Math.PI) * radius * 0.35
      grid.set(cx + dx, cy + dy, z, dx > boundary ? charcoal : cream)
    }
  }
  grid.set(cx, cy + Math.floor(radius * 0.5), z, charcoal)
  grid.set(cx + 1, cy - Math.floor(radius * 0.5), z, cream)
  return grid
}

export function createRenamonVoxelRig() {
  const size = 0.079
  const yellow = '#FFDB5E'
  const yellowLight = '#FFEA88'
  const yellowShade = '#E5B746'
  const white = '#F8F7F2'
  const whiteShade = '#C6C6D4'
  const glove = '#8464AB'
  const gloveShade = '#5A4478'
  const mark = '#745E81'
  const nose = '#342D3D'
  const torso = ellipsoid(new VoxelGrid(), [0, 2.58, -0.1], [2.94, 4.16, 2.67], yellowShade)
  ellipsoid(torso, [0, 4.29, 0.1], [3.4, 3.99, 2.62], yellow)
  ellipsoid(torso, [0, 2.39, 2.01], [1.63, 3.35, 0.97], white)
  const ruff = ellipsoid(new VoxelGrid(), [0, 5.67, 2.01], [2.92, 3.09, 1.75], whiteShade)
  ellipsoid(ruff, [0, 6.44, 2.72], [2.74, 2.36, 1.15], white)
  voxelLine(ruff, [0, 5.66, 3.61], [0, 3.01, 3.15], white, 1.13)
  const shoulders = new VoxelGrid()
  for (const side of sides) {
    voxelLine(ruff, [side * 1.13, 6.87, 3.36], [side * 2.35, 8.35, 1.9], white)
    voxelLine(shoulders, [side * 2.39, 6.02, 0.21], [side * 4.92, 9.64, -0.06], yellow, 1.21)
    voxelLine(shoulders, [side * 3.05, 6.48, 0.69], [side * 5.49, 7.99, 0.57], yellowLight, 1.11)
    voxelLine(shoulders, [side * 3.22, 5.82, 1.01], [side * 5.13, 6.43, 1.44], yellowShade)
  }
  const mask = ellipsoid(new VoxelGrid(), [0, 2.69, -0.21], [3.75, 3.68, 3.22], yellow)
  ellipsoid(mask, [0, 1.49, 2.92], [2.44, 1.82, 2.39], yellowLight)
  ellipsoid(mask, [0, 0.68, 3.34], [1.78, 1.36, 1.91], yellow)
  mask.set(0, 1, 5, nose).set(0, 0, 5, yellowShade)
  for (const side of sides) {
    voxelLine(mask, [side * 1.6, 2.46, 4.16], [side * 3.14, 3.72, 3.63], nose)
    mask.set(side * 2, 3, 4, '#7F9EAC').set(side * 3, 3, 4, '#F0EAE9')
    mask.set(side * 2, 2, 4, nose).set(side * 3, 4, 3, nose)
    voxelLine(mask, [side * 1.71, 3.93, 4.01], [side * 3.13, 4.57, 2.51], yellowLight)
    mask.set(side * 3, 1, 3, mark)
  }
  const ear = (side: number) => {
    const g = voxelLine(new VoxelGrid(), [0, 0, -0.16], [side * 1.76, 4.57, -0.52], yellowShade, 1.58)
    voxelLine(g, [side * 0.38, 0.14, 0.74], [side * 1.53, 4.48, 0.23], yellowLight, 1.31)
    voxelLine(g, [side * 1.53, 4.12, 0.17], [side * 2.65, 6.16, -0.78], whiteShade, 1.1)
    voxelLine(g, [side * 1.88, 4.38, 0.7], [side * 2.68, 6.36, -0.26], white)
    g.set(side * 3, 7, -1, white)
    return g
  }
  const tail = voxelLine(new VoxelGrid(), [0, 0, 0], [-3.98, -3.4, -3.13], yellowShade, 2.5)
  voxelLine(tail, [-3.65, -3.37, -2.96], [-9.65, -4.7, -4.84], yellowShade, 3.02)
  ellipsoid(tail, [-10.82, -4.88, -4.91], [4.63, 4.01, 3.0], yellow)
  ellipsoid(tail, [-9.22, -3.9, -3.85], [4.42, 3.16, 2.29], yellowLight)
  voxelLine(tail, [-12.96, -4.32, -5.15], [-13.01, 0.22, -5.4], yellow, 2.6)
  ellipsoid(tail, [-13.14, 0.51, -5.27], [2.46, 2.28, 2.23], whiteShade)
  voxelLine(tail, [-13.07, -0.21, -3.91], [-13.79, 2.82, -4.37], white, 1.43)
  voxelLine(tail, [-13.77, 2.59, -4.63], [-14.36, 4.77, -5.31], white, 1.09)
  tail.set(-15, 5, -5, white).set(-11, -1, -3, white).set(-15, -1, -4, whiteShade)
  const arm = (side: number) => {
    const g = voxelLine(new VoxelGrid(), [0, 0, 0], [side * 1.56, -3.48, 0.48], gloveShade, 1.52)
    voxelLine(g, [side * 1.47, -3.16, 0.59], [side * 2.75, -7.57, 1.16], glove, 1.64)
    voxelLine(g, [side * 1.77, -3.68, 1.63], [side * 2.96, -6.94, 2.34], '#A58BC4', 1.04)
    ellipsoid(g, [side * 2.72, -8.48, 1.73], [1.65, 1.26, 1.53], whiteShade)
    ellipsoid(g, [side * 2.75, -8.55, 2.45], [1.44, 1.09, 0.97], white)
    taijitu(g, [side * 2.02, -5.12, 2.44], 1)
    for (const claw of [-1, 0, 1]) {
      const x = Math.round(side * 2.76) + claw
      g.set(x, -9, 2, white).set(x, -10, 2 + Number(claw === 0), nose)
    }
    return g
  }
  const foot = (side: number) => {
    const g = ellipsoid(new VoxelGrid(), [side * 0.63, -2.21, 0.27], [2.49, 3.44, 2.72], yellow)
    ellipsoid(g, [side * 0.73, -1.65, 1.18], [2.09, 2.86, 1.86], yellowLight)
    voxelLine(g, [side * 0.83, -5.05, 0.07], [side * 1.0, -9.3, 0.37], whiteShade, 1.37)
    voxelLine(g, [side * 0.86, -5.43, 0.69], [side * 1.0, -9.03, 0.99], white, 1.27)
    ellipsoid(g, [side * 1.08, -9.29, 1.54], [2, 1.38, 2.58], white)
    g.box(side - 1, -10, 0, side + 1, -10, 3, whiteShade)
    g.set(0, -4, 1, yellow).set(side * 2, -5, 0, yellowShade)
    for (const claw of [-1, 0, 1]) {
      g.set(side + claw, -9, 3, white).set(side + claw, -10, 4 - Math.abs(claw), nose)
    }
    const swirl = ['.###.', '##..#', '#.###', '#..##', '.###.']
    const surface = g.toCells()
    for (const [row, pixels] of swirl.entries()) {
      for (const [column, pixel] of [...pixels].entries()) {
        if (pixel !== '#') continue
        const x = side * (column - 1)
        const y = -row
        const z = Math.max(...surface.filter((cell) => cell.x === x && cell.y === y).map((cell) => cell.z))
        if (Number.isFinite(z)) g.set(x, y, z, mark)
      }
    }
    return g
  }
  const shard = voxelLine(new VoxelGrid(), [0, -2, 0], [0, 2, 0], '#F7FBFD', 1.02)
  shard.set(-1, 0, -1, '#A0D5E9').set(1, 0, -1, '#BBDCE4').set(0, 0, 2, '#DBF2F1')

  return createVoxelBipedRig((root, add) => {
    const t = add(root, [0, 10.5, -0.07], torso)
    named(add(t, [0, 0, 0], ruff), 'white-ruff')
    named(add(t, [0, 0, -0.19], shoulders), 'golden-shoulder-tufts')
    const head = add(t, [0, 7.65, 0.42], mask)
    for (const side of sides) named(add(head, [side * 2.38, 4.49, -0.93], ear(side)), 'fox-ear')
    return {
      torso: t, head,
      jaw: add(head, [0, -0.47, 1.28], ellipsoid(new VoxelGrid(), [0, 0, 1.93], [1.72, 0.91, 1.98], yellowLight)),
      arms: [named(add(t, [3.1, 5.83, 0.15], arm(1)), 'violet-gauntlet'),
        named(add(t, [-3.1, 5.83, 0.15], arm(-1)), 'violet-gauntlet')],
      legs: [add(root, [2.15, 10.5, 0.05], foot(1)), add(root, [-2.15, 10.5, 0.05], foot(-1))],
      tail: named(add(t, [0, 1.31, -1.99], tail), 'white-tipped-tail'),
    }
  }, {
    voxelSize: size, mouth: [0, 0.1, 6.86], chest: [0, 13.11, 8.78], grip: [0, 0.83, 8.48],
    special: createVoxelBipedProjectile({
      grid: shard, size, colors: ['#F8FEFF', '#BBDDE9', '#82A8D3'], joint: 'torso',
      origins: [[0.25, 0.55, 0.47], [-0.27, 0.64, 0.51], [0.04, 0.81, 0.44]], range: 0.91, spin: 6,
    }),
  })
}

const kyubimonGold = '#FFC93C'
const kyubimonGoldLight = '#FFDD66'
const kyubimonGoldShade = '#E8A51C'
const kyubimonWhite = '#FBF7ED'
const kyubimonWhiteShade = '#CFCDDD'

function foxfire(scale: number, lean: number) {
  const g = ellipsoid(new VoxelGrid(), [0, 0, 0], [1.66 * scale, 1.36 * scale, 1.59 * scale], '#337AAE')
  voxelLine(g, [-0.49 * scale, -0.3 * scale, 0.45], [lean * 0.47, 1.57 * scale, 0.12], '#65BBE6', 1.12)
  voxelLine(g, [lean * 0.3, 1.02 * scale, 0.18], [lean, 2.64 * scale, -0.59], '#90E7F2')
  g.set(0, 0, scale, '#DCF9F5').set(0, 1, scale, '#AFF3F5')
  return g
}

function kyubimonTail(x: number, y: number, z: number) {
  const g = voxelLine(new VoxelGrid(), [0, 0, 0], [x * 0.49, y * 0.26 - 1.36, z * 0.43], kyubimonGoldShade, 1.44)
  voxelLine(g, [x * 0.44, y * 0.24 - 1.12, z * 0.39], [x * 0.81, y * 0.57, z * 0.82], kyubimonGold, 1.32)
  voxelLine(g, [x * 0.65, y * 0.42, z * 0.71], [x * 0.94, y * 0.79, z * 0.96], kyubimonGoldLight, 1.18)
  voxelLine(g, [x * 0.86, y * 0.77, z * 0.93], [x * 0.98, y * 0.91, z], kyubimonWhiteShade, 1.44)
  voxelLine(g, [x * 0.94, y * 0.86, z + 0.59], [x, y, z], kyubimonWhite, 1.13)
  return g
}

export function createKyubimonVoxelRig() {
  const red = '#CE535D'
  const redShadow = '#8E354F'
  const deepViolet = '#5A4269'
  const body = ellipsoid(new VoxelGrid(), [0, 0.65, 0.46], [4.39, 4.31, 8.18], kyubimonGoldShade)
  ellipsoid(body, [0, 1.62, 0.73], [4.28, 4.03, 7.51], kyubimonGold)
  voxelLine(body, [0, 1.87, 3.48], [0, 5.36, 8.24], kyubimonGold, 2.85)
  ellipsoid(body, [0, 3.67, 3.01], [3.55, 2.51, 4.44], kyubimonGoldLight)
  const mane = ellipsoid(new VoxelGrid(), [0, 2.6, 5.4], [4.9, 4.6, 3.4], kyubimonWhiteShade)
  ellipsoid(mane, [0, 2.2, 7.2], [4.0, 3.8, 2.1], kyubimonWhite)
  ellipsoid(mane, [0, -1.6, 6.6], [3.4, 3.2, 2.4], kyubimonWhite)
  for (const side of sides) {
    voxelLine(mane, [side * 2, 4.52, 6.11], [side * 4.71, 4.27, 3.21], kyubimonWhite, 1.17)
    voxelLine(mane, [side * 2.14, 3.54, 6.47], [side * 4.74, 2.08, 3.01], kyubimonWhiteShade, 1.19)
    voxelLine(mane, [side * 2.41, 3.42, 7.43], [side * 4.81, 2.51, 4.59], kyubimonWhite)
    voxelLine(mane, [side * 1.05, 1.37, 8.11], [side * 1.63, -1.3, 6.81], kyubimonWhite, 1.07)
  }
  const rope = new VoxelGrid()
  for (let index = 0; index < 48; index++) {
    const angle = index * Math.PI / 24
    const x = Math.sin(angle) * 4.04
    const y = 4.47 + Math.cos(angle) * 3.11
    const z = 6.48 - Math.cos(angle) * 2.09
    const twist = angle * 8
    const outward = Math.cos(twist) * 0.49
    const depth = Math.sin(twist) * 0.56
    ellipsoid(rope, [x + Math.sin(angle) * outward, y + Math.cos(angle) * outward, z + depth],
      [0.88, 0.88, 0.92], red)
    ellipsoid(rope, [x - Math.sin(angle) * outward, y - Math.cos(angle) * outward, z - depth],
      [0.88, 0.88, 0.92], kyubimonWhite)
  }

  for (const side of sides) {
    // Shimenawa arcs looping up over the back, striped red/white.
    for (let index = 0; index <= 16; index++) {
      const t = index / 16
      const angle = Math.PI * t
      const x = side * (2.6 + Math.sin(angle) * 2.2)
      const y = 6.4 + Math.sin(angle) * 5.6
      const z = 6.2 - t * 3.4
      ellipsoid(rope, [x, y, z], [0.88, 0.88, 0.88], index % 2 ? kyubimonWhite : red)
    }
    // Hanging front ends finishing in gold bells.
    for (let index = 0; index <= 8; index++) {
      const t = index / 8
      ellipsoid(rope, [side * (3.6 - t * 0.7), 3.4 - t * 5.2, 9.3 - t * 0.4],
        [1.0, 1.0, 1.0], index % 2 ? kyubimonWhite : red)
    }
    ellipsoid(rope, [side * 2.9, -2.6, 8.9], [1.5, 1.5, 1.5], '#F2B705')
    rope.set(side * 3, -4, 9, '#B97E06')
  }

  // Half-size voxels leave room for the openings in the loops and the folds in the knot.
  const bow = new VoxelGrid()
  for (const side of sides) {
    const loop = side === 1 ? kyubimonWhite : red
    const fold = side === 1 ? '#AFA4BC' : redShadow
    voxelLine(bow, [side, 0, 0], [side * 4.6, 2.72, 0.32], fold, 1.43)
    voxelLine(bow, [side * 4.4, 2.5, 0.68], [side * 6.18, 1.39, 1], loop, 1.38)
    voxelLine(bow, [side * 6.12, 1.45, 0.96], [side * 5.14, -1.39, 0.16], loop, 1.42)
    voxelLine(bow, [side * 5.32, -1.4, 0.29], [side, -0.5, 0.53], fold, 1.24)
    voxelLine(bow, [side * 5.18, -1.36, 1.05], [side * 1.36, -0.58, 1.19], loop, 1.06)
    const braid = side === 1 ? '#D96977' : kyubimonWhite
    bow.set(side * 6, 1, 2, braid).set(side * 5, -1, 2, braid).set(side * 3, -1, 2, braid)
    voxelLine(bow, [side * 0.8, -0.97, 0.35], [side * 2.25, -3.37, 0.49], fold, 1.32)
    voxelLine(bow, [side * 2.15, -2.93, 1.03], [side * 3.1, -6.41, 1.04], loop, 1.18)
    bow.set(side * 3, -7, 1, side === 1 ? red : '#F08587')
  }
  ellipsoid(bow, [0, 0.11, 1.12], [2.08, 1.71, 1.38], redShadow)
  voxelLine(bow, [-1, 0.92, 2.14], [1.4, 0.42, 2.44], kyubimonWhite, 1.03)
  bow.set(-1, -1, 2, red).set(1, -1, 2, '#E4777E')

  const head = ellipsoid(new VoxelGrid(), [0, 2.7, -0.6], [3.3, 3.3, 3.4], kyubimonGold)
  ellipsoid(head, [0, 2.3, 2.6], [2.7, 1.9, 3.2], kyubimonGoldLight)
  ellipsoid(head, [0, 1.15, 5.2], [1.55, 1.0, 3.4], kyubimonGold)
  ellipsoid(head, [0, 0.45, 5.6], [1.35, 0.75, 3.0], kyubimonWhite)
  head.set(0, 2, 8, charcoal)
  const forehead = taijitu(new VoxelGrid(), [0, 4.61, 3.03], 1)
  const eye = (side: number) => {
    const g = new VoxelGrid()
    const pixels = ['..###..', '.#shr#.', '#sippv#', '.#irv#.', '..###..']
    const colors: Record<string, string> = {
      '#': '#3E2B50', s: '#DDEBF3', h: '#FFF8F1', r: '#2E7FC2',
      i: '#7FC4EE', p: '#14202E', v: '#1D4E79',
    }
    for (const [row, line] of pixels.entries()) {
      for (const [column, pixel] of [...line].entries()) {
        if (pixel === '.') continue
        const x = column - 3
        const y = 2 - row + Math.round(x * 0.47)
        const z = Math.round(-x * 0.52)
        g.set(side * x, y, z - 1, deepViolet).set(side * x, y, z, colors[pixel])
      }
    }
    return g
  }
  for (const side of sides) {
    voxelLine(head, [side * 2.18, 1.15, 3.1], [side * 4.5, 0.46, -0.91], kyubimonWhite, 1.11)
    voxelLine(head, [side * 2.18, 1.71, 4.1], [side * 4.0, 0.65, 0.93], deepViolet)
    voxelLine(head, [side * 1.58, 3.73, 4.57], [side * 3.55, 4.48, 2.7], kyubimonGoldLight)
  }
  const ear = (side: number) => {
    const g = voxelLine(new VoxelGrid(), [0, 0, 0], [side * 1.1, 5.8, -1.2], kyubimonGoldShade, 1.35)
    voxelLine(g, [side * 0.17, 0.45, 0.63], [side * 1.15, 5.7, -0.6], kyubimonGoldLight, 1.1)
    voxelLine(g, [side * 0.57, 1.03, 0.89], [side * 1.33, 4.28, 0.26], '#AA769D')
    g.set(side * 1, 6, -1, kyubimonWhite).set(side * 1, 7, -2, kyubimonWhite)
    return g
  }
  const paw = (front: boolean) => {
    const bend = front ? 0.64 : -1.4
    const g = voxelLine(new VoxelGrid(), [0, 0, 0], [0, -4.49, bend], kyubimonGold, 1.71)
    voxelLine(g, [0, -4.2, bend], [0, -7.97, 0.83], kyubimonGoldShade, 1.46)
    ellipsoid(g, [0, -7.86, 1.17], [1.87, 1.36, 2.12], kyubimonGoldLight)
    g.box(-1, -9, 0, 1, -9, 2, '#5897B6')
    g.set(-1, -8, 3, kyubimonWhite).set(0, -8, 3, kyubimonWhite).set(1, -8, 3, kyubimonWhite)
    return g
  }
  const fan = [
    [-11.5, 6.5, -7.12], [-9.6, 11.5, -9.67], [-6.9, 15.8, -10.58], [-3.8, 18.6, -9.11],
    [0, 20.2, -7.38],
    [3.8, 18.6, -9.11], [6.9, 15.8, -10.58], [9.6, 11.5, -9.67], [11.5, 6.5, -7.12],
  ] as const

  return createVoxelWolfRig(0.064, ['#DDFBFA', '#88DDF4', '#429BD4'], (root, add) => {
    const hips = add(root, [0, 9.5, -1.77], body)
    named(add(hips, [0, 0, 0.05], mane), 'white-neck-mane')
    named(add(hips, [0, 0, 0], rope), 'braided-neck-rope')
    named(add(hips, [0, -1.2, 9.8], bow), 'neck-bow').scale.setScalar(0.38)
    for (const side of sides) {
      const mark = add(hips, [side * 4.35, 0.6, -4.4], taijitu(new VoxelGrid(), [0, 0, 0], 2))
      mark.rotation.y = side * Math.PI / 2
      mark.scale.setScalar(0.62)
    }
    const face = add(hips, [0, 5.49, 8.39], head)
    named(add(face, [0, 0, 0.25], forehead), 'forehead-taijitu')
    for (const side of sides) {
      named(add(face, [side * 2.7, 4.6, -1.3], ear(side)), 'fox-ear')
      named(add(face, [side * 2.51, 3.06, 4.57], eye(side)), 'fox-eye').scale.setScalar(0.5)
    }
    const tails = add(hips, [0, 1.33, -6.45], new VoxelGrid())
    for (const [x, y, z] of fan) {
      const tail = named(add(tails, [x * 0.1, 0, 0], kyubimonTail(x, y, z)), 'fox-tail')
      named(add(tail, [x, y, z], foxfire(0.88, Math.sign(x))), 'tail-foxfire')
    }
    const foot = (side: number, front: boolean) => {
      const part = add(hips, [side * (front ? 2.81 : 2.66), 0, front ? 4.36 : -4.59], paw(front))
      named(add(part, [side * 0.88, -7.65, 0.39], foxfire(1.15, side)), 'paw-foxfire')
      return part
    }
    return {
      hips, head: face,
      jaw: add(face, [0, -0.54, 1.67], ellipsoid(new VoxelGrid(), [0, 0, 2.6], [2.33, 1.02, 3.11], kyubimonWhite)),
      front: [foot(1, true), foot(-1, true)], rear: [foot(1, false), foot(-1, false)], tail: tails,
      mouth: [0, 0.1, 8.2], guard: [0, 11.28, 13.4], frontGrip: [0, -6.06, 3.84],
    }
  }, { grid: foxfire(1.7, 1), anchor: [0, 3.83, 15.78], travel: 0.66 })
}

export function createTaomonVoxelRig() {
  const size = 0.069
  const silk = '#FAF2DF'
  const silkShade = '#D3CAD8'
  const canvas = '#E9DFF1'
  const ink = '#33323F'
  const inkLight = '#555360'
  const wine = '#713F51'
  const sash = '#70528A'
  const sashShade = '#503962'
  const thread = '#DDB751'
  const threadShade = '#A98543'
  const foxGold = '#F9D76B'
  const robe = ellipsoid(new VoxelGrid(), [0, 4.63, -0.05], [3.75, 5.08, 2.92], sashShade)
  ellipsoid(robe, [0, 4.98, 1.28], [3.24, 3.89, 2.25], canvas)
  for (const side of sides) {
    voxelLine(robe, [side * 2.62, 8.03, 1.2], [side * 1.59, 6.16, 2.87], sash, 1.08)
    voxelLine(robe, [side * 2.85, 4.29, 1.86], [side * 2.46, 2.38, 2.76], silkShade)
  }

  const crest = new VoxelGrid()
  const crestWhite = '#FFF8F0'
  for (let y = -5; y <= 5; y++) {
    const lobe = Math.sqrt(2.6 ** 2 - (Math.abs(y) - 2.5) ** 2)
    const divider = Math.sign(y) * lobe
    for (let x = -5; x <= 5; x++) {
      if (x * x + y * y <= 5.26 ** 2) crest.set(x, y, 0, x <= divider ? crestWhite : ink)
    }
  }
  crest.set(0, 3, 0, ink).set(0, 2, 0, ink).set(0, -3, 0, crestWhite).set(0, -2, 0, crestWhite)
  const belt = new VoxelGrid()
    .box(-3, 0, -2, 3, 1, 2, ink)
    .box(-3, 0, 3, 3, 1, 3, inkLight)
    .box(-1, 0, 4, 1, 1, 4, '#B3AFC0')
    .set(0, 0, 4, ink)
    .set(0, 1, 4, '#D0C5D7')

  const skirt = new VoxelGrid()
  for (let y = 0; y >= -10; y--) {
    const width = Math.round(3.25 - y * 0.17)
    for (let x = -width; x <= width; x++) {
      const pleat = Math.abs(x) % 3 === 1
      skirt.set(x, y, 2.62 + (pleat ? 0.59 : 0), pleat ? sash : sashShade)
      skirt.set(x, y, -2.36 + (pleat ? -0.58 : 0), pleat ? '#82669A' : sash)
    }
    for (const side of sides) {
      voxelLine(skirt, [side * width, y, -2.6], [side * width, y, 2.85], sash)
    }
  }
  const apron = new VoxelGrid()
  for (let y = -1; y >= -9; y--) {
    const width = y >= -2 ? 2 : 3
    apron.box(-width, y, 0, width, y, 0, y === -9 ? threadShade : canvas)
    apron.set(-width, y, 0, threadShade).set(width, y, 0, thread)
    if (y < -2 && y > -9) apron.set(-2, y, 0, silkShade)
  }

  const embroidery = new VoxelGrid()
  embroidery.set(0, 0, 0, thread).set(0, 1, 0, thread)
  voxelLine(embroidery, [-2, -1, 0], [0, -3, 0], threadShade)
  voxelLine(embroidery, [2, -1, 0], [0, -3, 0], thread)
  voxelLine(embroidery, [0, -3, 0], [-1.8, -5.16, 0], thread)
  voxelLine(embroidery, [-1.8, -5.16, 0], [-2.43, -7.43, 0], threadShade)
  voxelLine(embroidery, [-2.43, -7.43, 0], [0.6, -5.59, 0], thread)
  voxelLine(embroidery, [0.6, -5.59, 0], [2.35, -7.45, 0], thread)
  voxelLine(embroidery, [2.35, -7.45, 0], [0.93, -9.16, 0], threadShade)
  voxelLine(embroidery, [0.93, -9.16, 0], [1.85, -12.58, 0], thread)
  voxelLine(embroidery, [1.85, -12.58, 0], [-0.73, -14.81, 0], thread)
  embroidery.set(-1, -16, 0, '#EDD07C')

  const mask = ellipsoid(new VoxelGrid(), [0, 2.69, -0.44], [3.25, 3.34, 2.78], ink)
  ellipsoid(mask, [0, 2.69, 1.35], [2.84, 2.69, 2.16], '#DFA84F')
  ellipsoid(mask, [0, 2.21, 2.41], [2.49, 2.06, 1.61], foxGold)
  ellipsoid(mask, [0, 0.8, 3.3], [1.81, 1.18, 1.27], '#F9E49D')
  mask.set(0, 1, 4, ink).set(0, 0, 4, threadShade).set(0, 4, 3, '#AF7354')
  for (const side of sides) {
    voxelLine(mask, [side * 1.65, 3.79, 2.63], [side * 3.23, 5.88, -0.13], foxGold, 1.21)
    mask.set(side * 3, 6, 0, silk)
    voxelLine(mask, [side * 0.89, 2.48, 3.8], [side * 2.22, 3.3, 3.2], ink)
    mask.set(side, 3, 4, '#ECA966').set(side * 2, 3, 3, ink)
    mask.set(side, 2, 4, ink).set(side * 2, 1, 3, wine)
    voxelLine(mask, [side * 2.47, 2.81, 0.49], [side * 3.14, -0.92, -0.53], sash, 1.08)
  }
  const hat = ellipsoid(new VoxelGrid(), [0, 8.05, -0.61], [1.73, 4.21, 1.87], ink)
  ellipsoid(hat, [-0.42, 8.1, -0.17], [1.11, 3.64, 1.62], inkLight)
  voxelLine(hat, [0, 9.11, 0.22], [0, 12.06, -0.32], ink)
  hat.box(-1, 5, 0, 1, 5, 1, '#46505A')

  const shoulder = (side: number) => {
    const g = ellipsoid(new VoxelGrid(), [side * 0.28, 0.63, 0.1], [2.44, 2.58, 2.28], silkShade)
    voxelLine(g, [side * 0.39, 0.82, 0.11], [side * 0.68, 5.14, -0.14], silk, 1.69)
    voxelLine(g, [side * 0.65, 4.32, -0.15], [side * 1.18, 9.66, -0.62], silkShade, 1.14)
    voxelLine(g, [side * 0.72, 3.96, 0.85], [side * 1.3, 8.87, -0.11], '#FCF4E8')
    g.set(side, 10, -1, silk).set(side * 2, 1, 1, canvas)
    return g
  }

  const sleeve = (side: number) => {
    const g = voxelLine(new VoxelGrid(), [0, 0, 0], [side * 1.46, -6.35, 0.25], silkShade, 1.83)
    voxelLine(g, [side * 1.25, -5.15, 0.4], [side * 2.39, -10.62, 0.91], silk, 1.9)
    voxelLine(g, [side * 0.67, -3.27, 1.32], [side * 1.92, -9.79, 2.29], '#FFFAE7', 1.07)
    ellipsoid(g, [side * 2.35, -10.87, 1.03], [2.02, 1.43, 2.07], wine)
    g.box(side, -11, -1, side * 4, -10, 2, '#593540')
    for (const offset of [-1, 0, 1]) {
      const x = side * (2 + offset)
      g.set(x, -11, 3, silk).set(x + side, -12, 3, wine)
    }
    g.set(side * 2, -12, 2, silk).set(side * 3, -12, 2, ink)
    return g
  }
  const shin = (side: number) => {
    const g = voxelLine(new VoxelGrid(), [0, 0, 0], [side * 0.59, -9.14, 0.68], sash, 1.79)
    ellipsoid(g, [side * 0.83, -9.14, 0.82], [2, 1.3, 2.12], threadShade)
    ellipsoid(g, [side * 0.61, -10.13, 1.61], [2.02, 1.17, 2.64], silkShade)
    g.box(side - 1, -11, 0, side + 1, -11, 2, '#484A54')
    for (const claw of [-1, 0, 1]) {
      const x = side + claw
      g.set(x, -10, 3, silk).set(x, -11, 4 - Math.abs(claw), ink)
    }
    return g
  }

  const tail = voxelLine(new VoxelGrid(), [0, 0, 0], [-3.92, -2.45, -2.02], threadShade, 1.72)
  voxelLine(tail, [-3.71, -2.26, -1.92], [-8.2, -4.48, -2.86], foxGold, 2.29)
  ellipsoid(tail, [-8.13, -4.67, -2.77], [3.04, 2.04, 2.14], foxGold)
  voxelLine(tail, [-8.69, -4.68, -2.82], [-11.49, -6.17, -2.42], silkShade, 1.46)
  voxelLine(tail, [-9.21, -4.72, -1.76], [-12.48, -6.45, -1.98], silk, 1.15)
  tail.set(-13, -7, -2, silk).set(-9, -6, -2, silkShade).set(-10, -4, -2, silk)

  const brush = voxelLine(new VoxelGrid(), [-3.05, -10.96, -1.67], [-4.27, 6.17, -2.73], '#79536B', 1.07)
  voxelLine(brush, [-3.14, -6.37, -1.21], [-4.29, 4.83, -2.12], '#AF796D')
  brush.box(-5, 5, -4, -3, 6, -2, threadShade)
  ellipsoid(brush, [-4.4, 8.05, -2.96], [1.47, 2.71, 1.49], '#D9C0A6')
  voxelLine(brush, [-4.27, 7.76, -2.25], [-4.89, 10.88, -2.83], '#EEE0C0', 1.07)
  brush.set(-5, 10, -2, ink).set(-5, 11, -3, ink)

  const paper = new VoxelGrid().box(-2, -3, 0, 2, 3, 0, '#F9ECCA')
  paper.box(-2, -3, 0, 2, -3, 0, '#DDA97C').box(-2, 3, 0, 2, 3, 0, '#DDA97C')
  voxelLine(paper, [-1, 2, 1], [1, 2, 1], '#AD6078')
  voxelLine(paper, [0, 2, 1], [0, -2, 1], '#AD6078')
  paper.set(-1, 0, 1, '#AD6078').set(1, -1, 1, '#AD6078')

  return createVoxelBipedRig((root, add) => {
    const torso = add(root, [0, 11.5, -0.12], robe)
    named(add(torso, [0, 0, 0.07], skirt), 'ceremonial-robes')
    named(add(torso, [0, 0, 3.82], apron), 'apron-panel')
    named(add(torso, [0, -1.44, 4.39], embroidery), 'gold-embroidery').scale.setScalar(0.43)
    named(add(torso, [0, 4.88, 3.81], crest), 'taijitu-emblem').scale.setScalar(0.36)
    named(add(torso, [0, 1.12, 0.14], belt), 'black-belt')
    const head = named(add(torso, [0, 8.03, 0.58], mask), 'onmyoji-fox-mask')
    named(add(head, [0, 0, -0.17], hat), 'onmyoji-hat')
    for (const side of sides) named(add(torso, [side * 3.63, 6.86, -0.31], shoulder(side)), 'shoulder-spire')
    const left = named(add(torso, [3.71, 6.83, 0.22], sleeve(1)), 'wide-sleeve')
    const right = named(add(torso, [-3.71, 6.83, 0.22], sleeve(-1)), 'wide-sleeve')
    named(add(right, [3.26, -1.53, -2.0], brush), 'talisman-brush')
    return {
      torso, head,
      jaw: add(head, [0, -0.51, 1.52], ellipsoid(new VoxelGrid(), [0, 0, 1.11], [1.91, 0.85, 1.68], '#F3DF9C')),
      arms: [left, right],
      legs: [add(root, [2.27, 11.5, 0], shin(1)), add(root, [-2.27, 11.5, 0], shin(-1))],
      tail: named(add(torso, [0, -0.85, -2.56], tail), 'white-tipped-tail'),
    }
  }, {
    voxelSize: size, mouth: [0, 0.03, 6.89], chest: [0, 16.2, 9.3], grip: [0, 0.83, 8.31],
    special: createVoxelBipedProjectile({
      grid: paper, size, colors: ['#FFFAE0', '#EDBB97', '#B96D93'], joint: 'hand', hand: 1,
      origins: [[-0.1, -0.24, 0.57], [0.24, -0.12, 0.55]], range: 0.78, arc: 0.14,
    }),
  })
}

export function createSakuyamonVoxelRig() {
  const size = 0.069
  const armor = '#DDB361'
  const armorShade = '#A67A4C'
  const shine = '#F9DE92'
  const black = '#372E46'
  const silverHair = '#CBC5CE'
  const cuirass = ellipsoid(new VoxelGrid(), [0, 2.94, -0.12], [3.11, 4.58, 2.42], black)
  ellipsoid(cuirass, [0, 5.86, 0.25], [3.64, 3.45, 2.73], plum)
  ellipsoid(cuirass, [0, 5.99, 1.66], [3.39, 2.6, 1.95], armor)
  const plates = new VoxelGrid()
  for (const side of sides) {
    voxelLine(plates, [side * 2.9, 7.23, 2.52], [0, 3.31, 3.2], shine, 1.1)
    voxelLine(plates, [side * 1.39, 1.1, 2.78], [side * 2.93, -2.93, 0.86], armor, 1.21)
    voxelLine(plates, [side * 4.02, 7.35, 0.3], [side * 6.63, 1.32, -3.63], armorShade, 1.07)
    voxelLine(plates, [side * 3.95, 7.82, 0.36], [side * 6.19, 2.57, -3.08], armor, 1.13)
  }
  plates.set(0, 6.01, 4.37, '#C37982').set(0, 5, 4, plum)
  const helm = ellipsoid(new VoxelGrid(), [0, 3.51, -0.41], [4.14, 3.42, 3.38], armorShade)
  ellipsoid(helm, [0, 4.08, 0.91], [3.69, 2.67, 2.84], armor)
  ellipsoid(helm, [0, 1.37, 2.48], [2.82, 2.16, 2.3], '#EDCDBE')
  ellipsoid(helm, [0, 2.79, 3.15], [3.43, 1.21, 1.65], black)
  voxelLine(helm, [0, 2.62, 4.29], [0, 5.2, 3.65], armor, 1.18)
  helm.set(0, 5, 5, '#C46D78').set(0, 0, 4, '#AB647E')
  for (const side of sides) {
    voxelLine(helm, [side * 2.31, 4.61, 0.98], [side * 3.99, 8.32, -0.78], armorShade, 1.43)
    voxelLine(helm, [side * 2.51, 5.3, 1.62], [side * 4.02, 9.14, -0.62], shine, 1.12)
    voxelLine(helm, [side * 2.65, 2.17, 3.58], [side * 3.64, 0.08, 2.38], armor, 1.06)
    helm.set(side * 2, 3, 4, '#6A576B')
  }
  const hair = new VoxelGrid()
  for (const side of sides) {
    for (const [x, length, z] of [[2.47, 8.07, -2.22], [2.99, 10.75, -2.7], [0.74, 11.4, -3.3]]) {
      voxelLine(hair, [side * x, 3.18, z], [side * (x + 1.82), 3 - length, z - 2.64], silverHair, 1.28)
      voxelLine(hair, [side * x, 2.87, z + 0.61], [side * (x + 1.42), 3.34 - length, z - 1.71], cream)
    }
    voxelLine(hair, [side * 3.48, -2.19, -2.18], [side * 5.44, -7.7, -3.11], lilac, 1.07)
  }
  const sleeve = (side: number) => {
    const g = ellipsoid(new VoxelGrid(), [side * 0.62, -0.35, 0.18], [2.45, 2.28, 2.03], armorShade)
    ellipsoid(g, [side * 0.93, 0.29, 0.71], [2.27, 1.68, 1.91], armor)
    voxelLine(g, [side * 1.12, -1.09, 0.34], [side * 1.48, -6.18, 0.97], violet, 1.56)
    voxelLine(g, [side * 1.91, -2.31, 1.03], [side * 2.41, -6.32, 1.32], lilac, 1.13)
    ellipsoid(g, [side * 1.48, -6.9, 1.24], [1.38, 1.42, 1.33], black)
    g.set(side * 2, -6, 2, shine)
    return g
  }
  const boot = (side: number) => {
    const g = voxelLine(new VoxelGrid(), [0, 0, 0], [side * 0.71, -6.6, 0.09], black, 1.64)
    ellipsoid(g, [side * 0.58, -5.2, 0.94], [1.88, 2.23, 1.35], armorShade)
    voxelLine(g, [side * 0.77, -5.41, 0.84], [side * 0.87, -9.19, 1.32], armor, 1.56)
    ellipsoid(g, [side * 0.97, -9.48, 1.67], [1.74, 1.09, 2.35], shine)
    g.box(side - 1, -11, 0, side + 1, -11, 2, black)
    g.box(side - 1, -10, 1, side + 1, -10, 3, armorShade)
    g.set(side, -7, 3, lilac)
    return g
  }
  const pipe = () => new VoxelGrid()
    .box(0, -2, 0, 0, 1, 0, '#842F51')
    .set(0, 2, 0, shine).set(0, -3, 0, armorShade)
    .set(0, 1, 1, '#D38490').set(0, -1, 1, armor)
  const staff = voxelLine(new VoxelGrid(), [-1.96, -14.6, 2.42], [-2.93, 6.79, 2.83], armorShade, 1.04)
  voxelLine(staff, [-2.11, -11.19, 2.84], [-2.91, 6.56, 3.01], shine)
  voxelRing(staff, [-3.05, 10.28, 2.92], [3.48, 3.83], armor)
  voxelRing(staff, [-3.05, 10.28, 3.68], [3.48, 3.83], shine)
  voxelRing(staff, [-3.05, 10.2, 3.92], [1.49, 1.55], lilac)
  for (const offset of [-1, 1]) {
    voxelRing(staff, [-3.05 + offset * 2.07, 6.97, 3.51], [0.92, 1.23], '#BC8F52')
  }
  staff.set(-3, 10, 4, '#EFD3F1').set(-3, 15, 3, shine)
  const mandala = voxelRing(new VoxelGrid(), [0, 0, 0], [4.46, 4.46], '#EACFEB')
  voxelRing(mandala, [0, 0, 1], [3.12, 3.12], '#B989D2')
  voxelLine(mandala, [0, 3, 1], [-3, -2, 1], '#DDBFDF')
  voxelLine(mandala, [-3, -2, 1], [3, -2, 1], '#DDBFDF')
  voxelLine(mandala, [3, -2, 1], [0, 3, 1], '#DDBFDF')
  mandala.set(0, 0, 2, '#FCEDF4')

  return createVoxelBipedRig((root, add) => {
    const torso = add(root, [0, 11.5, 0], cuirass)
    named(add(torso, [0, 0, 0.08], plates), 'gold-filigree-armor')
    const head = named(add(torso, [0, 8.2, 0.48], helm), 'golden-fox-helmet')
    add(head, [0, 0, 0.1], hair)
    for (const side of sides) {
      named(add(torso, [side * 3.7, 0.24, 1.63], pipe()), 'fox-pipe')
      named(add(torso, [side * 4.18, 0.04, -0.02], pipe()), 'fox-pipe')
    }
    const left = add(torso, [3.62, 6.53, -0.03], sleeve(1))
    const right = add(torso, [-3.62, 6.53, -0.03], sleeve(-1))
    named(add(right, [0, 0, 0.15], staff), 'kongou-shakujou')
    return {
      torso, head,
      jaw: add(head, [0, -0.44, 1.64], ellipsoid(new VoxelGrid(), [0, 0, 1.12], [2.08, 0.91, 1.65], '#EBCDBF')),
      arms: [left, right],
      legs: [add(root, [2.14, 11.5, 0], boot(1)), add(root, [-2.14, 11.5, 0], boot(-1))],
    }
  }, {
    voxelSize: size, mouth: [0, 0.17, 6.84], chest: [0, 15.72, 9.32], grip: [0, 0.61, 8.63],
    special: createVoxelBipedProjectile({
      grid: mandala, size, colors: ['#FFF0F9', '#DEBBE8', '#9B71CA'], joint: 'hand', hand: 1,
      origins: [[-0.03, -0.27, 0.58]], range: 0.76, spin: 1.8,
    }),
  })
}
