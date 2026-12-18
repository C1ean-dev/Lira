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
  const silk = '#FFFFFF'
  const silkShade = '#E8E2D2'
  const cream = '#F6E7C3'
  const creamShade = '#DCC79C'
  const ink = '#20242E'
  const inkLight = '#3A4252'
  const purple = '#5B2D8E'
  const purpleShade = '#3E1D66'
  const purpleLight = '#7A45B5'
  const gold = '#F2B705'
  const goldShade = '#C78F06'
  const silver = '#E3EAF2'
  const silverShade = '#9FB0C2'
  const brown = '#6B2F1D'
  const red = '#C1272D'
  const fox = '#FFC93C'
  const foxLight = '#FFDD66'
  const foxShade = '#E8A51C'

  // White vest over a purple under-robe, gold piping down the front edges.
  const robe = ellipsoid(new VoxelGrid(), [0, 4.6, -0.1], [3.7, 5.0, 2.9], purpleShade)
  ellipsoid(robe, [0, 5.0, 0.9], [3.35, 4.1, 2.45], silk)
  ellipsoid(robe, [0, 7.6, 0.6], [2.9, 1.7, 2.3], silk)
  for (const side of sides) {
    voxelLine(robe, [side * 3.0, 8.2, 1.6], [side * 3.25, 2.2, 2.5], gold, 1.02)
    voxelLine(robe, [side * 2.2, 8.6, 2.2], [side * 0.6, 7.4, 3.2], gold)
  }
  robe.box(-2, 8, 2, 2, 8, 3, cream)
  robe.box(-2, 1, -3, 2, 8, -3, silk)
  for (const side of sides) voxelLine(robe, [side * 2.6, 8, -2.6], [side * 2.6, 1, -2.6], gold)

  const crest = new VoxelGrid()
  for (let y = -5; y <= 5; y++) {
    const lobe = Math.sqrt(Math.max(0, 2.6 ** 2 - (Math.abs(y) - 2.5) ** 2))
    const divider = Math.sign(y) * lobe
    for (let x = -5; x <= 5; x++) {
      if (x * x + y * y <= 5.26 ** 2) crest.set(x, y, 0, x * x + y * y > 4.72 ** 2 ? ink : x <= divider ? silk : ink)
    }
  }
  crest.set(0, 3, 0, ink).set(0, 2, 0, ink).set(0, -3, 0, silk).set(0, -2, 0, silk)
  const belt = new VoxelGrid()
    .box(-3, 0, -2, 3, 1, 2, ink)
    .box(-3, 0, 3, 3, 1, 3, inkLight)
    .box(-1, 0, 4, 1, 1, 4, silverShade)
    .set(0, 0, 4, ink)
    .set(0, 1, 4, silver)

  // Baggy purple hakama flaring to the ankles, pleated front and back.
  const skirt = new VoxelGrid()
  for (let y = 0; y >= -9; y--) {
    const width = Math.round(3.4 - y * 0.19)
    const depth = 2.7 - y * 0.06
    for (let x = -width; x <= width; x++) {
      const pleat = Math.abs(x) % 3 === 1
      const legGap = y < -7 && Math.abs(x) <= 0
      if (!legGap) {
        skirt.set(x, y, depth + (pleat ? 0.55 : 0), pleat ? purpleLight : purple)
        skirt.set(x, y, -depth - (pleat ? 0.55 : 0), pleat ? purple : purpleShade)
      }
    }
    for (const side of sides) {
      voxelLine(skirt, [side * width, y, -depth], [side * width, y, depth], purple)
    }
    if (y === -9) skirt.box(-width, y, -3, width, y, 3, purpleShade)
  }

  // Long white apron panel with gold border over the hakama.
  const apron = new VoxelGrid()
  for (let y = -1; y >= -9; y--) {
    const width = 3
    apron.box(-width, y, 0, width, y, 0, silk)
    apron.set(-width, y, 0, gold).set(width, y, 0, gold)
    if (y === -9) apron.box(-width, y, 0, width, y, 0, gold)
  }

  // Gold calligraphy stroke down the apron, as in the official art.
  const embroidery = new VoxelGrid()
  ellipsoid(embroidery, [0, 1, 0], [1.3, 1.0, 0.6], gold)
  voxelLine(embroidery, [-2, -1, 0], [2, -1, 0], goldShade, 1.02)
  voxelLine(embroidery, [0, -1, 0], [0, -4, 0], gold, 0.72)
  voxelLine(embroidery, [0, -4, 0], [-2.2, -6.4, 0], gold, 0.72)
  voxelLine(embroidery, [-2.2, -6.4, 0], [-2.6, -9.4, 0], goldShade, 0.72)
  voxelLine(embroidery, [-2.6, -9.4, 0], [0.8, -7.6, 0], gold, 0.72)
  voxelLine(embroidery, [0.8, -7.6, 0], [2.6, -10.2, 0], gold, 0.72)
  voxelLine(embroidery, [2.6, -10.2, 0], [1.0, -12.8, 0], goldShade, 0.72)
  voxelLine(embroidery, [1.0, -12.8, 0], [2.0, -15.6, 0], gold, 0.72)
  voxelLine(embroidery, [2.0, -15.6, 0], [-0.8, -17.8, 0], gold, 0.72)

  // Yellow fox face: white muzzle, purple hair curtains, pointed ears.
  const mask = ellipsoid(new VoxelGrid(), [0, 2.7, -0.5], [3.25, 3.35, 2.8], purpleShade)
  ellipsoid(mask, [0, 2.8, 0.9], [2.95, 3.0, 2.35], fox)
  ellipsoid(mask, [0, 3.6, 2.2], [2.45, 1.9, 1.7], foxLight)
  ellipsoid(mask, [0, 0.9, 3.0], [1.45, 1.0, 1.45], silk)
  mask.set(0, 2, 5, ink)
  // Purple forehead mark.
  mask.set(0, 7, 3, purple).set(-1, 6, 3, purpleLight).set(1, 6, 3, purpleLight).set(0, 6, 3, purple)
  for (const side of sides) {
    // Long purple hair falling beside the face to the chest.
    voxelLine(mask, [side * 3.05, 4.6, -0.1], [side * 3.45, -1.8, 0.35], purple, 1.12)
    voxelLine(mask, [side * 3.3, 3.2, 0.9], [side * 3.65, -1.2, 1.1], purpleLight)
    // Pointed yellow ear with white tip, beside the hat.
    voxelLine(mask, [side * 1.9, 4.9, -0.2], [side * 3.1, 8.6, -0.7], foxShade, 1.3)
    voxelLine(mask, [side * 2.15, 5.4, 0.55], [side * 3.15, 8.4, 0.0], foxLight, 1.05)
    mask.set(side * 3, 9, -1, silk).set(side * 3, 10, -1, silk)
    // Slanted blue eye with black brow and cheek marks.
    voxelLine(mask, [side * 0.9, 5.7, 3.9], [side * 2.7, 6.3, 3.1], ink)
    mask.set(side * 1, 4, 4, '#2E7FC2').set(side * 2, 4, 4, ink)
    mask.set(side * 1, 3, 4, ink).set(side * 2, 3, 3, '#7FC4EE')
    voxelLine(mask, [side * 2.2, 2.3, 3.3], [side * 3.1, 1.7, 2.5], purple)
    voxelLine(mask, [side * 2.3, 1.5, 3.2], [side * 3.1, 1.0, 2.4], purpleLight)
  }

  // Tall black eboshi hat rising between the ears.
  const hat = new VoxelGrid()
  for (let y = 5; y <= 14; y++) {
    const width = y < 7 ? 1.85 : y < 11 ? 1.45 : 1.05
    const back = -0.55 - (y - 5) * 0.13
    ellipsoid(hat, [0, y, back], [width, 1.05, 1.65], ink)
  }
  voxelLine(hat, [-0.8, 6, 0.9], [-0.7, 13.4, -0.5], inkLight)
  hat.box(-2, 5, -1, 2, 5, 0, ink)
  hat.set(0, 15, -2, ink)

  // Silver shoulder pad crowned by a tall pointed spire with a red mark.
  const shoulder = (side: number) => {
    const g = ellipsoid(new VoxelGrid(), [side * 0.3, 0.4, 0.1], [2.6, 1.9, 2.45], silverShade)
    ellipsoid(g, [side * 0.3, 1.15, 0.35], [2.35, 1.35, 2.2], silver)
    for (let y = 2; y <= 10; y++) {
      const width = Math.max(0.38, 1.25 - (y - 2) * 0.11)
      ellipsoid(g, [side * 0.55, y, -0.15], [width, 1.05, width], silverShade)
    }
    voxelLine(g, [side * 0.15, 3.0, 0.85], [side * 0.5, 10.2, 0.35], silver)
    g.set(side * 1, 11, 0, silver).set(side * 1, 12, 0, silver)
    g.set(side * 1, 8, 1, red).set(side * 1, 7, 1, red)
    return g
  }

  // Enormous cream sleeve widening to a brown cuff with white triangles.
  const sleeve = (side: number) => {
    const g = new VoxelGrid()
    for (let y = 0; y >= -15; y--) {
      const t = -y / 15
      const cx = side * (0.4 + t * 1.9)
      const rx = 1.75 + t * 1.15
      const rz = 1.85 + t * 0.75
      ellipsoid(g, [cx, y, 0.25 + t * 0.5], [rx, 1.05, rz], y > -13 ? cream : brown)
    }
    voxelLine(g, [side * 0.5, -1, 2.2], [side * 2.2, -13, 3.1], '#FFF6DC')
    voxelLine(g, [side * 2.6, -1.5, 1.4], [side * 4.6, -13, 2.0], creamShade)
    // Brown cuff band: white triangles and red strokes on the front.
    for (const offset of [-2, 0, 2]) {
      const x = Math.round(side * 2.3) + offset
      g.set(x, -14, 3, silk).set(x, -15, 3, silk)
      g.set(x - 1, -15, 3, silk).set(x + 1, -15, 3, silk)
    }
    g.set(Math.round(side * 2.3) - 1, -13, 3, red).set(Math.round(side * 2.3) + 1, -13, 3, red)
    g.box(Math.round(side * 2.3) - 2, -16, 0, Math.round(side * 2.3) + 2, -16, 2, brown)
    return g
  }

  // Big white paw foot with gold ankle trim and three black claws.
  const shin = (side: number) => {
    const g = voxelLine(new VoxelGrid(), [0, 0, 0], [side * 0.55, -8.6, 0.6], purpleShade, 1.85)
    ellipsoid(g, [side * 0.75, -8.9, 0.8], [2.15, 1.25, 2.2], gold)
    ellipsoid(g, [side * 0.7, -9.9, 1.55], [2.25, 1.25, 2.7], silver)
    ellipsoid(g, [side * 0.7, -9.55, 2.2], [2.0, 0.95, 2.0], silk)
    g.box(side - 1, -11, 0, side + 1, -11, 3, silverShade)
    for (const claw of [-1, 0, 1]) {
      const x = side + claw
      g.set(x, -10, 4, silk).set(x, -11, 5 - Math.abs(claw), ink)
    }
    return g
  }

  // Thick yellow tail curling out to the side, white tip raised.
  const tail = voxelLine(new VoxelGrid(), [0, 0, 0], [4.4, -2.2, -2.2], foxShade, 2.0)
  voxelLine(tail, [4.1, -2.0, -2.1], [8.6, -4.2, -2.9], fox, 2.55)
  ellipsoid(tail, [9.2, -4.4, -2.9], [3.1, 2.5, 2.3], foxLight)
  voxelLine(tail, [10.6, -3.9, -2.9], [12.6, -1.4, -2.7], fox, 2.0)
  voxelLine(tail, [12.2, -1.9, -2.2], [13.3, 1.8, -2.5], silkShade, 1.35)
  voxelLine(tail, [12.9, 0.6, -1.9], [13.7, 4.4, -2.4], silk, 0.85)

  // Giant calligraphy brush slung diagonally across the back, black
  // bristles rising above the shoulder as in the official art.
  const brush = voxelLine(new VoxelGrid(), [4.3, -9.8, -2.4], [-2.8, 5.8, -3.3], '#7A3B22', 1.12)
  voxelLine(brush, [3.9, -9.0, -1.75], [-2.55, 4.9, -2.65], '#A85B36')
  ellipsoid(brush, [-3.0, 6.3, -3.2], [1.55, 1.5, 1.55], goldShade)
  ellipsoid(brush, [-4.0, 9.0, -3.4], [1.65, 3.1, 1.65], ink)
  voxelLine(brush, [-3.8, 8.6, -2.3], [-5.3, 12.8, -3.1], inkLight, 1.05)
  voxelLine(brush, [-4.6, 10.2, -2.6], [-6.0, 13.4, -3.3], silkShade, 0.9)
  brush.set(-6, 14, -3, ink).set(-5, 14, -2, inkLight)

  const paper = new VoxelGrid().box(-2, -3, 0, 2, 3, 0, '#FFF3D6')
  paper.box(-2, -3, 0, 2, -3, 0, red).box(-2, 3, 0, 2, 3, 0, red)
  voxelLine(paper, [-1, 2, 1], [1, 2, 1], ink)
  voxelLine(paper, [0, 2, 1], [0, -2, 1], ink)
  paper.set(-1, 0, 1, red).set(1, -1, 1, red)

  return createVoxelBipedRig((root, add) => {
    const torso = add(root, [0, 11.5, -0.12], robe)
    named(add(torso, [0, 0, 0.07], skirt), 'ceremonial-robes')
    named(add(torso, [0, -0.4, 3.95], apron), 'apron-panel')
    named(add(torso, [0, -1.5, 4.55], embroidery), 'gold-embroidery').scale.setScalar(0.42)
    named(add(torso, [0, 5.15, 3.95], crest), 'taijitu-emblem').scale.setScalar(0.5)
    named(add(torso, [0, 1.15, 0.14], belt), 'black-belt')
    named(add(torso, [0, 0, -0.6], brush), 'talisman-brush')
    const head = named(add(torso, [0, 8.03, 0.58], mask), 'onmyoji-fox-mask')
    named(add(head, [0, 0, -0.17], hat), 'onmyoji-hat')
    for (const side of sides) named(add(torso, [side * 3.85, 6.9, -0.3], shoulder(side)), 'shoulder-spire')
    const left = named(add(torso, [4.35, 6.75, 0.2], sleeve(1)), 'wide-sleeve')
    const right = named(add(torso, [-4.35, 6.75, 0.2], sleeve(-1)), 'wide-sleeve')
    return {
      torso, head,
      jaw: add(head, [0, -0.51, 1.52], ellipsoid(new VoxelGrid(), [0, 0, 1.11], [1.91, 0.85, 1.68], silkShade)),
      arms: [left, right],
      legs: [add(root, [2.35, 11.5, 0.7], shin(1)), add(root, [-2.35, 11.5, 0.7], shin(-1))],
      tail: named(add(torso, [0, -0.85, -2.56], tail), 'white-tipped-tail'),
    }
  }, {
    voxelSize: size, mouth: [0, 0.03, 6.89], chest: [0, 16.2, 9.3], grip: [0, 0.83, 8.31],
    special: createVoxelBipedProjectile({
      grid: paper, size, colors: ['#FFF6DC', '#F2B705', '#C1272D'], joint: 'hand', hand: 1,
      origins: [[-0.1, -0.24, 0.57], [0.24, -0.12, 0.55]], range: 0.78, arc: 0.14,
    }),
  })
}

export function createSakuyamonVoxelRig() {
  const size = 0.069
  const armor = '#D9A83F'
  const armorShade = '#9A6A24'
  const shine = '#F6D878'
  const black = '#211B2B'
  const blackSoft = '#352B45'
  const purple = '#6D3FA0'
  const purpleShade = '#47266F'
  const purpleLight = '#8A5BB8'
  const hair = '#D9EAF3'
  const hairShade = '#A9C6D8'
  const hairLight = '#F4FAFD'
  const skin = '#F2D7C4'
  const crimson = '#A51F35'

  // Corpo esguio de bodysuit preto, com o peitoral dourado como peça
  // separada em vez da armadura dourada integral da versão anterior.
  const cuirass = ellipsoid(new VoxelGrid(), [0, 1.55, -0.15], [2.78, 3.55, 2.12], black)
  ellipsoid(cuirass, [0, 4.15, -0.05], [2.28, 2.85, 1.88], blackSoft)
  ellipsoid(cuirass, [0, 6.15, 0.28], [3.18, 2.72, 2.38], armorShade)
  ellipsoid(cuirass, [0, 6.55, 0.92], [3.02, 2.28, 2.02], armor)
  ellipsoid(cuirass, [0, 7.25, 1.55], [2.58, 1.55, 1.48], shine)
  ellipsoid(cuirass, [0, 8.35, 0.15], [1.55, 1.05, 1.55], black)
  for (const side of sides) {
    voxelLine(cuirass, [side * 2.72, 7.72, 2.18], [side * 0.72, 4.62, 2.72], shine, 0.82)
    voxelLine(cuirass, [side * 2.38, 5.1, 2.52], [side * 1.05, 3.15, 2.28], armorShade, 0.72)
    voxelLine(cuirass, [side * 1.48, 2.62, 2.05], [side * 2.52, 0.15, 1.28], blackSoft, 0.72)
  }
  cuirass.set(0, 6, 3, hairLight).set(0, 7, 3, shine).set(0, 5, 3, armorShade).set(0, 8, 3, shine)

  // Cinto, placas longas de quadril e o painel traseiro dourado.
  const plates = new VoxelGrid()
  ellipsoid(plates, [0, 1.62, 0], [3.08, 0.92, 2.32], armorShade)
  ellipsoid(plates, [0, 1.92, 0.48], [2.86, 0.72, 2.02], armor)
  plates.set(0, 2, 3, shine).set(0, 1, 3, crimson)
  for (const side of sides) {
    voxelLine(plates, [side * 2.72, 1.72, 0.72], [side * 3.72, -1.72, -0.42], armor, 1.18)
    voxelLine(plates, [side * 3.38, 0.72, 0.18], [side * 3.92, -3.72, -1.22], armorShade, 1.02)
    voxelLine(plates, [side * 3.72, -1.72, -0.42], [side * 3.62, -4.72, -1.72], shine, 0.82)
    voxelLine(plates, [side * 1.28, 1.32, -2.02], [side * 2.18, -3.92, -2.72], armor, 1.08)
  }
  voxelLine(plates, [0, 1.25, -2.28], [0, -4.85, -3.05], armorShade, 1.22)
  voxelLine(plates, [0, -0.72, -2.82], [0, -5.42, -3.22], shine, 0.72)

  // Capacete de raposa: calota dourada, focinho curto sobre a testa,
  // bochechas pontudas e orelhas altas; rosto claro e olhos inclinados.
  const helm = ellipsoid(new VoxelGrid(), [0, 1.48, 0.82], [2.38, 2.78, 2.22], skin)
  ellipsoid(helm, [0, 0.28, 1.72], [1.82, 1.42, 1.72], skin)
  ellipsoid(helm, [0, 3.92, -0.18], [3.28, 2.62, 2.92], armorShade)
  ellipsoid(helm, [0, 4.48, 0.62], [3.02, 2.12, 2.48], armor)
  ellipsoid(helm, [0, 5.28, 1.22], [2.42, 1.28, 1.72], shine)
  voxelLine(helm, [-1.72, 3.62, 2.72], [0, 2.52, 3.42], armor, 0.92)
  voxelLine(helm, [1.72, 3.62, 2.72], [0, 2.52, 3.42], armor, 0.92)
  helm.set(0, 2, 4, shine).set(0, 6, 3, crimson)
  for (const side of sides) {
    voxelLine(helm, [side * 2.72, 3.48, 1.72], [side * 3.22, 0.48, 1.22], armor, 0.92)
    voxelLine(helm, [side * 3.02, 1.62, 1.48], [side * 2.42, -0.72, 1.88], armorShade, 0.72)
    voxelLine(helm, [side * 1.72, 5.52, 0.18], [side * 3.02, 9.72, -0.58], armor, 1.05)
    voxelLine(helm, [side * 1.98, 5.82, 0.82], [side * 3.12, 10.02, 0.08], shine, 0.72)
    voxelLine(helm, [side * 2.22, 6.42, 1.02], [side * 3.02, 8.92, 0.42], purpleShade, 0.42)
    helm.set(side * 1, 2, 4, '#31527E').set(side * 2, 2, 4, '#101827')
  }
  helm.set(0, 1, 4, '#C58B76').set(0, 0, 3, '#7A3B46')
  voxelLine(helm, [0, 6.22, -1.72], [0.72, 8.72, -2.72], crimson, 0.72)
  voxelLine(helm, [0.42, 7.42, -2.22], [1.72, 9.22, -3.02], crimson, 0.52)

  // As duas caudas enormes de cabelo azul-prateado nascem atrás do
  // capacete, sobem acima dele e descem até os quadris, amarradas
  // por laços brancos com pontas bipartidas.
  const hairGrid = new VoxelGrid()
  for (const side of sides) {
    const path: readonly (readonly [number, number, number, number])[] = [
      [1.55, 10.72, -2.42, 1.72],
      [3.32, 12.72, -3.12, 2.02],
      [5.12, 14.32, -3.62, 2.22],
      [6.18, 13.12, -3.72, 2.28],
      [6.48, 10.62, -3.48, 2.18],
      [6.28, 7.72, -3.22, 2.02],
      [5.92, 4.72, -2.92, 1.82],
      [5.58, 2.02, -2.62, 1.52],
      [5.42, 0.22, -2.42, 1.22],
    ]
    for (const [x, y, z, radius] of path) {
      ellipsoid(hairGrid, [side * x, y, z], [radius, radius * 1.18, radius * 0.82], hairShade)
      ellipsoid(hairGrid, [side * (x - 0.42), y + 0.32, z + 0.72], [radius * 0.78, radius, radius * 0.62], hair)
    }
    voxelLine(hairGrid, [side * 4.72, 14.72, -2.42], [side * 6.52, 11.72, -2.22], hairLight, 0.62)
    voxelLine(hairGrid, [side * 6.62, 9.72, -2.22], [side * 6.02, 4.22, -1.82], hairLight, 0.58)
    voxelLine(hairGrid, [side * 5.42, 0.22, -2.42], [side * 6.72, -2.72, -2.22], hair, 0.92)
    voxelLine(hairGrid, [side * 5.42, 0.22, -2.42], [side * 4.42, -2.92, -2.62], hairShade, 0.82)
    hairGrid.set(side * 7, -4, -2, hairLight).set(side * 4, -4, -3, hair)
    // Laço branco na amarração inferior.
    hairGrid.box(side * 6 - 1, 1, 0, side * 6 + 1, 2, 0, hairLight)
    voxelLine(hairGrid, [side * 6.02, 1.52, 0.22], [side * 7.82, 2.92, 0.02], hairLight, 0.72)
    voxelLine(hairGrid, [side * 6.02, 1.52, 0.22], [side * 4.42, 2.82, 0.02], hairLight, 0.72)
    voxelLine(hairGrid, [side * 6.02, 1.22, 0.22], [side * 7.52, 0.02, 0.02], hair, 0.58)
    voxelLine(hairGrid, [side * 6.02, 1.22, 0.22], [side * 4.62, 0.12, 0.02], hair, 0.58)
  }

  const sleeve = (side: number) => {
    const g = ellipsoid(new VoxelGrid(), [side * 0.72, 0.22, 0], [2.62, 2.48, 2.42], armorShade)
    ellipsoid(g, [side * 0.92, 0.62, 0.72], [2.38, 2.12, 2.02], armor)
    ellipsoid(g, [side * 1.08, 1.18, 1.42], [1.92, 1.48, 1.42], shine)
    taijitu(g, [side * 1, 0, 3], 1)
    voxelLine(g, [side * 0.72, -1.72, 0.22], [side * 1.28, -4.62, 0.62], purpleShade, 1.28)
    voxelLine(g, [side * 1.28, -4.32, 0.62], [side * 1.58, -7.72, 1.02], purple, 1.48)
    voxelLine(g, [side * 1.72, -4.72, 1.42], [side * 1.92, -7.42, 1.72], purpleLight, 0.82)
    ellipsoid(g, [side * 1.58, -7.92, 1.12], [1.52, 0.82, 1.42], armor)
    ellipsoid(g, [side * 1.62, -8.72, 1.22], [1.18, 1.08, 1.18], black)
    for (const finger of [-1, 0, 1]) {
      g.set(side * 2 + finger, -10, 2, black)
    }
    g.set(side * 2, -6, 3, shine)
    return g
  }

  const boot = (side: number) => {
    const g = voxelLine(new VoxelGrid(), [0, 0.72, 0], [side * 0.42, -4.72, 0.18], black, 1.72)
    ellipsoid(g, [side * 0.28, -1.72, 0.62], [1.82, 2.72, 1.72], blackSoft)
    voxelLine(g, [side * 0.42, -4.42, 0.22], [side * 0.62, -8.92, 0.72], purpleShade, 1.62)
    voxelLine(g, [side * 0.58, -4.72, 1.02], [side * 0.72, -8.62, 1.42], purple, 1.38)
    voxelLine(g, [side * 0.98, -5.22, 1.62], [side * 0.98, -8.22, 1.82], purpleLight, 0.62)
    voxelLine(g, [side * -0.72, -4.22, 1.62], [side * 0.62, -5.72, 2.02], armor, 0.72)
    voxelLine(g, [side * 1.72, -4.22, 1.62], [side * 0.62, -5.72, 2.02], armor, 0.72)
    ellipsoid(g, [side * 0.68, -9.22, 0.92], [1.42, 0.72, 1.32], armor)
    ellipsoid(g, [side * 0.78, -10.02, 1.42], [1.48, 0.92, 2.12], purple)
    g.box(side - 1, -10, 3, side + 1, -10, 3, shine)
    g.box(side - 1, -11, 0, side + 1, -11, 3, purpleShade)
    g.box(side - 1, -11, -1, side + 1, -10, -1, armor)
    g.set(side, -7, 3, shine)
    return g
  }

  // Tubos kuda-gitsune dourados presos ao cinto.
  const pipe = () => {
    const g = new VoxelGrid().box(0, -2, 0, 0, 2, 0, armorShade)
    voxelLine(g, [0, -2, 1], [0, 2, 1], shine, 0.42)
    g.set(0, 3, 0, black).set(0, -3, 0, crimson).set(0, 0, 1, purple)
    return g
  }

  // Kongou Shakujou alinhado à mão direita: haste fina dourada,
  // argola grande no topo, argolas menores penduradas e pontas.
  const staff = voxelLine(new VoxelGrid(), [-1.62, -17.42, 1.72], [-1.62, 9.72, 1.72], armorShade, 0.52)
  voxelLine(staff, [-1.62, -16.72, 2.22], [-1.62, 9.42, 2.22], shine, 0.34)
  staff.set(-2, -17, 2, shine)
  voxelRing(staff, [-1.62, 13.02, 1.72], [3.48, 3.68], armor)
  voxelRing(staff, [-1.62, 13.02, 2.22], [3.48, 3.68], shine)
  voxelLine(staff, [-1.62, 16.42, 1.72], [-1.62, 17.72, 1.72], shine, 0.52)
  staff.set(-2, 18, 2, shine)
  for (const offset of [-1, 1]) {
    voxelRing(staff, [-1.62 + offset * 1.72, 8.42, 2.22], [1.08, 1.42], armor)
  }
  staff.set(-2, 10, 3, crimson)

  const mandala = voxelRing(new VoxelGrid(), [0, 0, 0], [4.46, 4.46], '#EACFEB')
  voxelRing(mandala, [0, 0, 1], [3.12, 3.12], '#B989D2')
  voxelLine(mandala, [0, 3, 1], [-3, -2, 1], '#DDBFDF')
  voxelLine(mandala, [-3, -2, 1], [3, -2, 1], '#DDBFDF')
  voxelLine(mandala, [3, -2, 1], [0, 3, 1], '#DDBFDF')
  mandala.set(0, 0, 2, '#FCEDF4')

  return createVoxelBipedRig((root, add) => {
    const torso = add(root, [0, 11.5, 0], cuirass)
    named(add(torso, [0, 0, 0.08], plates), 'gold-hip-plates')
    named(add(torso, [0, 0, -0.18], hairGrid), 'silver-twin-tails')
    const head = named(add(torso, [0, 8.2, 0.48], helm), 'golden-fox-helmet')
    for (const side of sides) {
      named(add(torso, [side * 3.42, 0.42, 1.72], pipe()), 'fox-pipe')
      named(add(torso, [side * 3.92, 0.22, -0.72], pipe()), 'fox-pipe')
    }
    const left = add(torso, [3.62, 6.53, -0.03], sleeve(1))
    const right = add(torso, [-3.62, 6.53, -0.03], sleeve(-1))
    named(add(right, [0, 0, 0.15], staff), 'kongou-shakujou')
    return {
      torso, head,
      jaw: add(head, [0, -0.44, 1.64], ellipsoid(new VoxelGrid(), [0, 0, 1.12], [1.72, 0.78, 1.48], skin)),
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
