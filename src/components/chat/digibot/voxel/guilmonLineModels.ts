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
  const size = 0.077
  const body = ellipsoid(new VoxelGrid(), [0, 3.42, -0.67], [4.86, 6.01, 4.25], darkRed)
  ellipsoid(body, [0, 6.15, 0.94], [5.38, 4.77, 3.91], red)
  ellipsoid(body, [0, 3.55, 2.51], [3.94, 4.8, 2.7], ivory)
  voxelLine(body, [0, 5.82, 4.83], [0, 8.68, 3.73], warmShade, 1.14)
  const emblem = addDigitalHazard(new VoxelGrid(), 4, 5, black, '#D88177')
  const head = dragonMuzzle(4.62, 7.43, 3.64)
  const mane = new VoxelGrid()
  for (const side of sides) {
    for (const [x, y, z, sweep] of [[1.2, 5.37, 0.75, 2.4], [2.5, 4.9, -0.36, 4.25], [3.52, 3.42, -1.15, 5.45], [3.45, 1.82, -2, 6.7]]) {
      voxelLine(mane, [side * x, y, z], [side * (x + 0.87), y - 1.4, -sweep], '#C9B5BD', 1.45)
      voxelLine(mane, [side * x, y + 0.4, z + 0.25], [side * (x + 1.1), y - 0.58, -sweep - 0.64], ivory, 1.15)
    }
    voxelLine(head, [side * 2.3, 4.83, -0.21], [side * 4.45, 6.65, -2.65], darkRed, 1.2)
    voxelLine(head, [side * 4.27, 6.36, -2.43], [side * 5, 7.13, -4.12], '#B77475')
    head.set(side * 3, 0, 6, ivory).set(side * 2, -1, 8, ivory)
  }
  const plasmaBlade = (side: number) => {
    const g = voxelLine(new VoxelGrid(), [side * 1.53, -3.55, 1.2],
      [side * 4.42, -1, -2.23], steelShade, 1.35)
    voxelLine(g, [side * 2.26, -2.7, 1.41], [side * 5.45, 0.88, -3.79], steel, 1.15)
    voxelLine(g, [side * 3.42, -1.03, 0.21], [side * 5.92, 2.08, -5.28], steelLight)
    return g
  }

  return createVoxelBipedRig((root, add) => {
    const torso = add(root, [0, 8.5, -0.4], body)
    named(add(torso, [0, 0, 0.2], emblem), 'digital-hazard')
    const face = add(torso, [0, 8.52, 1.68], head)
    named(add(face, [0, 0, 0], mane), 'white-mane')
    const arm = (side: number) => {
      const joint = add(torso, [side * 4.54, 6.9, 0.28], stripedHand(side, 8.4, true))
      named(add(joint, [0, 0, 0.13], plasmaBlade(side)), 'plasma-blade')
      return joint
    }
    return {
      torso, head: face,
      jaw: add(face, [0, -0.58, 0.95], ellipsoid(new VoxelGrid(), [0, 0, 3.42], [3.08, 1.31, 4.72], ivory)
        .box(-1, 1, 4, 1, 1, 7, '#6E3747')),
      arms: [arm(1), arm(-1)],
      legs: [add(root, [3.08, 8.5, -0.42], clawedFoot(1, 8, 2.53)),
        add(root, [-3.08, 8.5, -0.42], clawedFoot(-1, 8, 2.53))],
      tail: named(add(torso, [0, 0.8, -3.68], stripedTail(11, 2.42)), 'striped-tail'),
    }
  }, { voxelSize: size, mouth: [0, 0.18, 9.96], chest: [0, 13, 9], grip: [0, 3, 8.8], special: fireball(size, 0.91) })
}

export function createWarGrowlmonVoxelRig() {
  const size = 0.075
  const body = ellipsoid(new VoxelGrid(), [0, 1.25, -0.71], [4.81, 3.7, 4.08], darkRed)
  ellipsoid(body, [0, 6.0, 0.06], [6.25, 5.33, 4.59], steelShade)
  ellipsoid(body, [0, 6.05, 2.01], [5.19, 4.25, 3.31], steel)
  ellipsoid(body, [0, 3.04, 3.02], [4.11, 2.2, 2.12], '#9DA5BA')
  voxelLine(body, [-3.67, 3.8, 4.23], [3.67, 3.8, 4.23], '#596478')
  body.box(-1, 4, 5, 1, 8, 5, '#D5D7DB')
  body.set(0, 7, 6, '#ED7967')
  const head = dragonMuzzle(4.25, 6.58, 3.49)
  const restraints = new VoxelGrid().box(-2, 3, 6, 2, 3, 7, steelShade)
  for (const side of sides) {
    voxelLine(restraints, [side * 3.87, 0.18, 1.2], [side * 3.05, 0.36, 6.35], steelShade, 1.25)
    voxelLine(restraints, [side * 3.97, 0.74, 1.85], [side * 2.34, 1.62, 7.47], steelLight, 1.09)
    restraints.set(side * 3, 2, 6, '#EF927A')
    voxelLine(head, [side * 2.51, 4.44, -1.22], [side * 4.17, 6.43, -3.07], steel, 1.27)
    voxelLine(head, [side * 3.85, 6.11, -2.81], [side * 4.62, 7.42, -4.99], steelLight, 1.09)
  }
  const cannon = (side: number) => {
    const g = ellipsoid(new VoxelGrid(), [side * 2.9, 6.7, 4.74], [2.36, 2.32, 2.16], steelShade)
    voxelRing(g, [side * 2.9, 6.7, 6.9], [1.78, 1.73], '#D7DEE3')
    g.box(side * 2 - 1, 6, 6, side * 2 + 1, 7, 6, black)
    g.set(side * 3, 7, 7, '#E49272').set(side * 3, 6, 7, '#6E4050')
    return g
  }
  const thruster = (side: number) => {
    const g = ellipsoid(new VoxelGrid(), [side * 1.08, 1.85, -2.74], [2.17, 3.63, 4.01], steelShade)
    ellipsoid(g, [side * 1.09, 2.9, -2.15], [2.21, 2.59, 3.42], steel)
    g.box(side * 2, 1, -6, side * 3, 3, -5, '#4A526F')
    g.box(side * 2, 2, -7, side * 3, 2, -7, '#D18A75')
    voxelLine(g, [side * 1.18, 5.08, -1.02], [side * 2.29, 3.94, -5.9], steelLight)
    return g
  }
  const blade = (side: number) => {
    const g = voxelLine(new VoxelGrid(), [side * 1.9, -4.93, 1.75], [side * 3.84, -1.73, 0.4], steelShade, 1.64)
    voxelLine(g, [side * 3.45, -4.34, 2.19], [side * 5.13, 1.26, -3.55], steel, 1.34)
    voxelLine(g, [side * 4, -3.73, 2.6], [side * 5.48, 2.2, -4.91], steelLight)
    voxelLine(g, [side * 4.32, -2.74, 0.95], [side * 5.11, 0.62, -2.57], '#84ACC4')
    return g
  }
  const cable = voxelLine(new VoxelGrid(), [0, 0, 0], [0.8, 1.4, -4.62], steelShade, 1.25)
  voxelLine(cable, [0.8, 1.4, -4.62], [3.3, 4.3, -8.33], steel, 1.07)
  voxelLine(cable, [3.3, 4.3, -8.33], [5.68, 6.35, -7.55], darkRed, 1.15)
  voxelLine(cable, [5.68, 6.35, -7.55], [6.85, 7.3, -6.32], steelLight, 1.04)
  const atomic = voxelLine(new VoxelGrid(), [0, 0, -2], [0, 0, 6], '#FFF2CF', 1.26)
  voxelLine(atomic, [0, 0, 0], [0, 0, 4.6], '#F5B096', 2.0)
  voxelLine(atomic, [0, 0, 1], [0, 0, 7], '#FFF6E6', 1.13)

  return createVoxelBipedRig((root, add) => {
    const torso = add(root, [0, 10.5, -0.1], body)
    const face = add(torso, [0, 9.28, 1.65], head)
    named(add(face, [0, 0, 0], restraints), 'muzzle-restraints')
    named(add(torso, [0, 6.5, -3.77], cable), 'assault-balancer')
    const arm = (side: number) => {
      const grid = stripedHand(side, 9.64, true)
      ellipsoid(grid, [side * 0.62, -2.63, 0.69], [2.44, 3.75, 2.49], steel)
      ellipsoid(grid, [side * 1.58, -5.28, 0.87], [2.31, 2.34, 2.41], steelShade)
      grid.set(side * 3, -4, 2, '#DA766D')
      const joint = add(torso, [side * 5.33, 7.83, 0.27], grid)
      named(add(joint, [0, 0, 0.11], blade(side)), 'pendulum-blade')
      named(add(torso, [side * 4.95, 9.46, 0.22], thruster(side)), 'vernier-thruster')
      named(add(torso, [0, 0, 0.22], cannon(side)), 'atomic-blaster')
      return joint
    }
    return {
      torso, head: face,
      jaw: add(face, [0, -1.02, 1.27], ellipsoid(new VoxelGrid(), [0, 0, 2.94], [3.05, 1.23, 4.46], steel)
        .box(-2, 0, 5, 2, 0, 6, steelLight)),
      arms: [arm(1), arm(-1)],
      legs: [add(root, [3.04, 10.5, -0.38], clawedFoot(1, 10, 2.54)),
        add(root, [-3.04, 10.5, -0.38], clawedFoot(-1, 10, 2.54))],
      tail: add(torso, [0, 0.89, -3.37], stripedTail(9, 2.1)),
    }
  }, {
    voxelSize: size, mouth: [0, 0.4, 9.46], chest: [0, 16, 9.2], grip: [0, 4, 9.34],
    special: createVoxelBipedProjectile({
      grid: atomic, size, colors: ['#FFF2D9', '#F2AF8A', '#D76969'], joint: 'torso',
      origins: [[-0.22, 0.51, 0.55], [0.22, 0.51, 0.55]], range: 0.84,
    }),
  })
}
