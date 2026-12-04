import { createVoxelBipedProjectile } from './voxelBipedProjectile'
import { createVoxelBipedRig } from './voxelBipedRig'
import { VoxelGrid } from './voxelBuilder'
import { ellipsoid, named, voxelLine, voxelRing } from './voxelSculpt'
import { createVoxelWolfRig } from './voxelWolfRig'

const gold = '#E8B753'
const goldLight = '#F5CF78'
const goldShadow = '#B47C49'
const cream = '#F6E8D2'
const creamShadow = '#CFBAC0'
const charcoal = '#3A2E43'
const lilac = '#A17EB6'
const violet = '#625078'
const plum = '#493955'
const red = '#B95566'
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

function foxFace(width: number, reach: number, iris: string) {
  const g = ellipsoid(new VoxelGrid(), [0, 2.45, -0.38], [width, 3.56, 3.1], gold)
  ellipsoid(g, [0, 0.4, reach * 0.54], [width * 0.65, 1.72, reach * 0.55], cream)
  ellipsoid(g, [0, 1.76, reach * 0.67], [width * 0.46, 1.27, reach * 0.51], goldLight)
  g.set(0, 1, reach + 1, charcoal).set(0, 2, reach + 1, '#695667')
  for (const side of sides) {
    voxelLine(g, [side * (width - 0.52), 0.85, 0.62], [side * (width + 1.27), -0.3, -1.52], cream, 1.13)
    ellipsoid(g, [side * (width - 0.81), 2.85, 2.3], [1.27, 1.39, 1.28], charcoal)
    g.set(side * (width - 1.14), 2, 3, iris).set(side * (width - 1.32), 3, 3, cream)
    g.set(side * (width - 0.11), 2, 3, '#574353')
    voxelLine(g, [side * (width - 1.58), 3.81, 2.89], [side * (width + 0.08), 4.2, 0.37], goldShadow)
    voxelLine(g, [side * (width - 1.37), 1.79, 3.08], [side * width, 0.51, 1.66], lilac)
  }
  return g
}

function foxEar(side: number, height: number) {
  const g = voxelLine(new VoxelGrid(), [0, 0, 0], [side * 1.65, height - 1, -1.2], goldShadow, 1.53)
  voxelLine(g, [side * 0.34, 0.8, 0.53], [side * 1.34, height - 1.83, -0.6], goldLight, 1.33)
  voxelLine(g, [side * 0.42, 0.84, 1.25], [side * 1.42, height - 1.73, 0.13], '#BD8BA1')
  g.set(side * 2, height, -2, goldShadow).set(side * 2, height - 1, -1, lilac)
  return g
}

export function createRenamonVoxelRig() {
  const size = 0.079
  const torso = ellipsoid(new VoxelGrid(), [0, 3.24, -0.33], [3.15, 4.7, 2.57], goldShadow)
  ellipsoid(torso, [0, 4.15, 0.18], [3.55, 4.14, 2.87], gold)
  const ruff = ellipsoid(new VoxelGrid(), [0, 5.97, 2.09], [3.31, 3.4, 1.86], cream)
  for (const side of sides) {
    voxelLine(ruff, [side * 2.05, 6.39, 1.77], [side * 3.83, 7.79, -0.12], cream, 1.1)
    voxelLine(ruff, [side, 4.82, 2.96], [side * 0.24, 2.63, 3.35], creamShadow)
  }
  const tail = voxelLine(new VoxelGrid(), [0, 0, 0], [0.46, -0.52, -3.98], goldShadow, 1.84)
  voxelLine(tail, [0.41, -0.52, -3.72], [2.93, 0.02, -8.3], gold, 2.21)
  voxelLine(tail, [2.69, 0.29, -7.78], [6.09, 2.31, -10.08], goldLight, 1.88)
  voxelLine(tail, [4.98, 1.63, -9.52], [7.96, 4.62, -10.93], cream, 1.46)
  voxelLine(tail, [6.89, 3.65, -10.54], [9.0, 5.3, -11.3], cream)
  const arm = (side: number) => {
    const g = voxelLine(new VoxelGrid(), [0, 0, 0], [side * 1.33, -4.46, 0.55], gold, 1.53)
    ellipsoid(g, [side * 1.6, -6.01, 0.94], [1.52, 2.45, 1.58], violet)
    voxelLine(g, [side * 2.01, -4.25, 1.43], [side * 2.43, -6.73, 1.53], lilac, 1.04)
    ellipsoid(g, [side * 1.69, -8.22, 1.56], [1.44, 1.45, 1.72], cream)
    taijitu(g, [side * 1.49, -6.06, 2.65], 1)
    for (const claw of [-1, 0, 1]) g.set(side * 1.68 + claw, -9, 2 + Number(claw === 0), '#DAC4B6')
    return g
  }
  const foot = (side: number) => {
    const g = ellipsoid(new VoxelGrid(), [side * 0.5, -2.85, -0.13], [2.16, 3.54, 2.1], gold)
    voxelLine(g, [side * 0.67, -5.23, 0.04], [side * 1.21, -8.91, -0.42], goldShadow, 1.47)
    ellipsoid(g, [side * 1.07, -9.19, 1.24], [1.92, 1.6, 2.63], goldLight)
    g.box(side - 1, -10, 0, side + 1, -10, 3, goldShadow)
    for (const claw of [-1, 0, 1]) g.set(side + claw, -10, 4 - Math.abs(claw), cream)
    return g
  }
  const shard = voxelLine(new VoxelGrid(), [0, -2, 0], [0, 2, 0], '#F7FBFD', 1.02)
  shard.set(-1, 0, -1, '#A0D5E9').set(1, 0, -1, '#BBDCE4').set(0, 0, 2, '#DBF2F1')

  return createVoxelBipedRig((root, add) => {
    const t = add(root, [0, 10.5, -0.07], torso)
    named(add(t, [0, 0, 0], ruff), 'white-ruff')
    const head = add(t, [0, 7.65, 0.42], foxFace(3.9, 4.3, '#80C9D9'))
    for (const side of sides) named(add(head, [side * 2.59, 4.41, -1.0], foxEar(side, 6)), 'fox-ear')
    return {
      torso: t, head,
      jaw: add(head, [0, -0.54, 1.1], ellipsoid(new VoxelGrid(), [0, 0, 1.93], [2.26, 0.95, 2.14], cream)),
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

function foxfire(scale = 1) {
  const g = ellipsoid(new VoxelGrid(), [0, 0, 0], [1.56 * scale, 1.41 * scale, 1.4 * scale], '#367D9B')
  voxelLine(g, [-0.53 * scale, -0.35 * scale, 0.4], [0.46 * scale, 1.68 * scale, 0], '#5BBFCD', 1.08)
  voxelLine(g, [0.46 * scale, 1.12 * scale, 0], [1.11 * scale, 2.36 * scale, -0.53], '#94DFD8')
  g.set(0, 0, scale, '#C5F4E0')
  return g
}

function kyubimonTail(x: number, y: number, z: number) {
  const g = voxelLine(new VoxelGrid(), [0, 0, 0], [x * 0.49, y * 0.34 - 1, z * 0.43], goldShadow, 1.32)
  voxelLine(g, [x * 0.42, y * 0.31 - 1, z * 0.36], [x * 0.89, y * 0.67, z * 0.85], gold, 1.69)
  voxelLine(g, [x * 0.66, y * 0.48, z * 0.53], [x, y * 0.86, z * 0.93], goldLight, 1.41)
  voxelLine(g, [x * 0.87, y * 0.75, z * 0.88], [x, y, z], cream, 1.25)
  return g
}

export function createKyubimonVoxelRig() {
  const body = ellipsoid(new VoxelGrid(), [0, 0.85, 0.36], [4.24, 4.12, 7.96], goldShadow)
  ellipsoid(body, [0, 1.73, 0.79], [4, 3.97, 7.32], gold)
  voxelLine(body, [0, 1.95, 3.42], [0, 5.15, 8.16], gold, 2.74)
  const mane = ellipsoid(new VoxelGrid(), [0, 2.84, 5.78], [3.91, 3.51, 2.43], cream)
  for (const side of sides) {
    voxelLine(mane, [side * 2.04, 3.17, 6.37], [side * 4.16, 1.25, 3.33], creamShadow, 1.2)
    voxelLine(mane, [side * 2.81, 3.44, 5.19], [side * 4.38, 2.69, 2.96], cream)
  }
  const rope = new VoxelGrid()
  for (let index = 0; index < 36; index++) {
    const angle = index * Math.PI / 18
    const x = Math.sin(angle) * 3.9
    const y = 4.45 + Math.cos(angle) * 3.03
    const z = 5.82 - Math.cos(angle) * 1.75
    ellipsoid(rope, [x, y, z], [1.02, 1.05, 1.1], index % 4 < 2 ? red : cream)
  }
  voxelLine(rope, [0.14, 1.81, 7.43], [-1.98, -0.38, 8.4], red, 1.12)
  voxelLine(rope, [-0.19, 1.77, 7.47], [2.21, -0.02, 8.21], cream, 1.12)
  rope.set(0, 1, 8, red).set(1, 1, 8, cream)
  const head = foxFace(3.92, 5.58, '#A34E5A')
  const paw = (front: boolean) => {
    const g = voxelLine(new VoxelGrid(), [0, 0, 0], [0, -4.64, front ? 0.61 : -1.45], gold, 1.64)
    voxelLine(g, [0, -4.3, front ? 0.64 : -1.4], [0, -7.97, 0.83], goldShadow, 1.42)
    ellipsoid(g, [0, -7.86, 1.17], [1.63, 1.36, 2.01], gold)
    g.box(-1, -9, 0, 1, -9, 2, '#5797AA')
    g.set(-1, -8, 3, cream).set(1, -8, 3, cream)
    return g
  }
  const fan = [
    [-10.9, 4.6, -5.9], [-8.8, 9, -8.3], [-6.69, 12.95, -9.85], [-3.7, 15.65, -8.81],
    [0, 17.08, -7.6],
    [3.7, 15.65, -8.81], [6.69, 12.95, -9.85], [8.8, 9, -8.3], [10.9, 4.6, -5.9],
  ] as const

  return createVoxelWolfRig(0.067, ['#D9F8EF', '#83DAD7', '#4E9FCE'], (root, add) => {
    const hips = add(root, [0, 9.5, -1.77], body)
    named(add(hips, [0, 0, 0.05], mane), 'white-neck-mane')
    named(add(hips, [0, 0, 0], rope), 'braided-neck-rope')
    const face = add(hips, [0, 5.49, 8.39], head)
    for (const side of sides) named(add(face, [side * 2.58, 4.1, -0.92], foxEar(side, 5)), 'fox-ear')
    const tails = add(hips, [0, 1.33, -6.45], new VoxelGrid())
    for (const [x, y, z] of fan) {
      const tail = named(add(tails, [x * 0.13, 0, 0], kyubimonTail(x, y, z)), 'fox-tail')
      named(add(tail, [x, y, z], foxfire(0.8)), 'tail-foxfire')
    }
    const foot = (side: number, front: boolean) => {
      const part = add(hips, [side * (front ? 2.81 : 2.66), 0, front ? 4.36 : -4.59], paw(front))
      named(add(part, [0.2, -7.4, 0.15], foxfire()), 'paw-foxfire')
      return part
    }
    return {
      hips, head: face,
      jaw: add(face, [0, -0.54, 1.67], ellipsoid(new VoxelGrid(), [0, 0, 2.6], [2.5, 1.02, 3.1], cream)),
      front: [foot(1, true), foot(-1, true)], rear: [foot(1, false), foot(-1, false)], tail: tails,
      mouth: [0, 0.1, 8.2], guard: [0, 11.28, 13.4], frontGrip: [0, -6.06, 3.84],
    }
  }, { grid: foxfire(1.7), anchor: [0, 3.83, 15.78], travel: 0.66 })
}

export function createTaomonVoxelRig() {
  const size = 0.071
  const silk = '#EEE6DC'
  const silkFold = '#C9B8CF'
  const black = '#443A51'
  const crimson = '#AA536B'
  const robe = ellipsoid(new VoxelGrid(), [0, 4.59, 0.07], [4.28, 5.11, 2.81], silkFold)
  ellipsoid(robe, [0, 5.36, 1.01], [3.86, 3.89, 2.62], silk)
  voxelLine(robe, [-2.92, 7.85, 0.87], [-0.12, 5.78, 3.55], black, 1.06)
  voxelLine(robe, [2.92, 7.85, 0.87], [0.12, 5.78, 3.55], black, 1.06)
  const emblem = taijitu(new VoxelGrid(), [0, 3.61, 3.95], 2)
  const skirt = new VoxelGrid()
  for (let y = 1; y >= -9; y--) {
    const width = Math.round(3.05 + -y * 0.28)
    const front = 2.8 + (-y * 0.08)
    for (let x = -width; x <= width; x++) {
      if (y < -4 && Math.abs(x) < 1) continue
      const fold = Math.abs(x) % 3
      const shade = y >= -1 ? black : fold === 1 ? silkFold : silk
      skirt.set(x, y, front - (fold === 1 ? 0 : 0.68), shade)
      skirt.set(x, y, -2.24 - 0.12 * -y, fold === 1 ? '#BCAEC5' : silkFold)
    }
    for (const side of sides) voxelLine(skirt, [side * width, y, -2.58 - 0.12 * -y], [side * width, y, front - 0.62], silkFold)
  }
  for (const side of sides) {
    voxelLine(skirt, [side * 1.2, -0.78, 4.29], [side * 2.16, -6.86, 4.5], '#9C779F')
    skirt.set(side * 3, -5, 4, crimson).set(side * 3, -7, 4, crimson)
  }
  const hood = ellipsoid(new VoxelGrid(), [0, 3.43, -0.54], [4.04, 3.49, 3.53], black)
  ellipsoid(hood, [0, 3.73, 1.08], [3.47, 2.91, 2.64], '#BC8B54')
  ellipsoid(hood, [0, 4.88, 1.22], [3.17, 1.85, 2.35], gold)
  ellipsoid(hood, [0, 0.97, 2.4], [2.68, 1.91, 2.39], silk)
  voxelLine(hood, [-2.2, 2.92, 3.68], [2.2, 2.92, 3.68], charcoal, 1.06)
  hood.set(0, 2, 5, charcoal).set(0, 4, 4, crimson)
  for (const side of sides) {
    hood.set(side * 2, 3, 4, '#F19E87').set(side * 2, 2, 4, '#A95771')
    voxelLine(hood, [side * 2.4, 5.06, -0.45], [side * 3.29, 8.41, -1.3], goldShadow, 1.29)
    voxelLine(hood, [side * 2.89, 6.13, 0.65], [side * 3.86, 9.12, -0.87], goldLight)
    voxelLine(hood, [side * 2.49, 1.19, 0.62], [side * 4.13, -0.72, -1.86], silk, 1.25)
  }
  const sleeve = (side: number) => {
    const g = voxelLine(new VoxelGrid(), [0, 0, 0], [side * 1.04, -4.53, 0.22], silkFold, 1.86)
    ellipsoid(g, [side * 2, -4.85, 0.67], [2.56, 3.29, 2.05], silk)
    ellipsoid(g, [side * 2.96, -6.31, 0.78], [2.58, 2.25, 2.34], silkFold)
    voxelLine(g, [side * 1.32, -6.25, 2], [side * 4.48, -7.46, 2.46], crimson, 1.07)
    g.set(side * 2, -6, 3, silk).set(side * 3, -6, 3, crimson).set(side * 4, -7, 3, silk)
    ellipsoid(g, [side * 4.13, -7.0, 1.89], [1.18, 1.16, 1.35], silk)
    g.set(side * 5, -7, 3, black).set(side * 4, -8, 3, black)
    return g
  }
  const shin = (side: number) => {
    const g = voxelLine(new VoxelGrid(), [0, 0, 0], [side * 0.74, -9.23, 0.67], violet, 1.53)
    ellipsoid(g, [side * 0.54, -10.04, 1.64], [1.83, 1.11, 2.61], silk)
    g.box(side - 1, -11, 0, side + 1, -11, 3, black)
    for (const claw of [-1, 0, 1]) g.set(side + claw, -11, 4 - Math.abs(claw), charcoal)
    return g
  }
  const brush = voxelLine(new VoxelGrid(), [-4.22, -10.95, 2.65], [-5.47, 6.74, 1.73], '#79536B', 1.07)
  voxelLine(brush, [-4.26, -6.37, 3.42], [-5.49, 4.83, 2.78], '#AF796D')
  brush.box(-6, 5, 1, -4, 6, 3, gold)
  ellipsoid(brush, [-5.44, 8.21, 1.98], [1.74, 2.81, 1.71], '#D9C0A6')
  voxelLine(brush, [-5.25, 7.74, 2.78], [-5.71, 11.08, 1.31], '#EBDBBD', 1.08)
  brush.set(-6, 10, 2, charcoal).set(-6, 11, 1, charcoal)
  const paper = new VoxelGrid().box(-2, -3, 0, 2, 3, 0, '#F9ECCA')
  paper.box(-2, -3, 0, 2, -3, 0, '#DDA97C').box(-2, 3, 0, 2, 3, 0, '#DDA97C')
  voxelLine(paper, [-1, 2, 1], [1, 2, 1], '#AD6078')
  voxelLine(paper, [0, 2, 1], [0, -2, 1], '#AD6078')
  paper.set(-1, 0, 1, '#AD6078').set(1, -1, 1, '#AD6078')

  return createVoxelBipedRig((root, add) => {
    const torso = add(root, [0, 11.5, -0.12], robe)
    named(add(torso, [0, 0, 0.07], skirt), 'ceremonial-robes')
    named(add(torso, [0, 0, 0.23], emblem), 'taijitu-emblem')
    const head = named(add(torso, [0, 8.03, 0.58], hood), 'onmyoji-fox-mask')
    const left = named(add(torso, [3.6, 6.81, -0.05], sleeve(1)), 'wide-sleeve')
    const right = named(add(torso, [-3.6, 6.81, -0.05], sleeve(-1)), 'wide-sleeve')
    named(add(right, [0, 0, 0.13], brush), 'talisman-brush')
    return {
      torso, head,
      jaw: add(head, [0, -0.42, 1.67], ellipsoid(new VoxelGrid(), [0, 0, 1.0], [2, 0.88, 1.44], silk)),
      arms: [left, right],
      legs: [add(root, [2.19, 11.5, 0], shin(1)), add(root, [-2.19, 11.5, 0], shin(-1))],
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
