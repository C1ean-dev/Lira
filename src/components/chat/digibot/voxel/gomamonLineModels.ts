import { createRoundVoxelRig } from './koromonModel'
import { createVoxelBipedProjectile } from './voxelBipedProjectile'
import { createVoxelBipedRig } from './voxelBipedRig'
import { VoxelGrid } from './voxelBuilder'
import { ellipsoid, named, voxelLine } from './voxelSculpt'
import { createVoxelWolfRig } from './voxelWolfRig'

export function createBukamonVoxelRig() {
  const cream = '#F2DEB7'
  const tan = '#CCAD92'
  const red = '#C76C55'
  const body = ellipsoid(new VoxelGrid(), [0, 2.66, -1.28], [3.64, 3.0, 4.98], tan)
  ellipsoid(body, [0, 4.05, 1.3], [4.36, 4.05, 3.85], cream)
  ellipsoid(body, [0, 2.52, 3.83], [2.94, 2.29, 2.06], '#F7E8CA')
  voxelLine(body, [0, 1.9, -3.12], [0, 2.1, -6.2], tan, 1.67)
  voxelLine(body, [0, 2.1, -6.2], [0, 3.52, -8.12], cream, 1.18)
  body.set(0, 4, -9, '#DA9776')
  voxelLine(body, [0, 6.8, 1.52], [0, 8.95, -0.65], red, 1.15)
  voxelLine(body, [0, 8.56, -0.58], [0, 9.45, -3.36], '#E88D64')
  body.set(0, 9, -4, '#F1A274')
  for (const side of [-1, 1]) {
    ellipsoid(body, [side * 2.31, 4.55, 4.16], [1.3, 1.57, 1.03], '#494250')
    body.set(side * 2, 4, 5, '#729074').set(side * 2, 5, 5, '#FAF6E8')
    body.set(side * 3, 2, 4, '#DDAB91')
    voxelLine(body, [side * 2.63, 1.5, -0.05], [side * 4.5, 1.15, 0.57], tan, 1.14)
    voxelLine(body, [side * 4.4, 1.12, 0.72], [side * 5.4, 0.6, 1.95], cream)
  }
  body.box(-1, 2, 5, 1, 2, 5, '#885458')
  const jaw = new VoxelGrid().box(-1, 0, 1, 1, 0, 3, tan).set(0, 0, 3, '#AF6971')

  return createRoundVoxelRig({
    body,
    jaw,
    bubbleColors: ['#FFFFFF', '#BAE6FD', '#38BDF8'],
    bubbleTravel: 7.5,
  })
}

export function createGomamonVoxelRig() {
  const white = '#EEE9E7'
  const shadow = '#C1BBCF'
  const purple = '#856798'
  const mohawk = '#D97748'
  const hips = ellipsoid(new VoxelGrid(), [0, 0.75, 1.2], [4.32, 4.02, 7.23], white)
  ellipsoid(hips, [0, -1.45, 1.22], [3.72, 2.17, 6.17], shadow)
  voxelLine(hips, [0, 4.16, -2.1], [0, 4.55, 5.6], '#C36B4F', 1.12)
  const head = ellipsoid(new VoxelGrid(), [0, 2.57, -0.09], [5.15, 4.39, 4.35], white)
  ellipsoid(head, [0, 0.95, 3.35], [3.05, 2.24, 2.56], '#F6EEE7')
  ellipsoid(head, [0, 1.95, 5.55], [1.21, 0.88, 1.06], '#403544')
  const crest = new VoxelGrid()
  for (const [y, z] of [[6.35, 2.6], [7.05, 0.75], [7.23, -1.5], [6.13, -3.35], [5.27, -5.4]]) {
    voxelLine(crest, [0, y - 1.8, z + 0.52], [0, y + 0.72, z - 1.58], mohawk, 1.15)
    crest.set(0, y + 1.1, z - 1.6, '#ED9C64')
  }

  for (const side of [-1, 1]) {
    ellipsoid(head, [side * 3.02, 3.06, 3.2], [1.48, 1.68, 1.17], '#4C4053')
    head.set(side * 3, 2, 4, '#6DA284').set(side * 3, 3, 4, '#527D69')
    head.set(side * 2, 4, 4, '#FFF9F0').set(side * 4, 1, 4, purple)
    voxelLine(head, [side * 3.72, 2.35, 0], [side * 5.55, 2.07, -1.88], shadow, 1.34)
    voxelLine(head, [side * 4.75, 2.43, -1.37], [side * 5.71, 2.53, -2.2], purple)
    voxelLine(hips, [side * 3.5, 1.9, 4.06], [side * 3.85, 1.33, 2.86], purple, 1.06)
    voxelLine(hips, [side * 3.75, 2.25, 0.125], [side * 3.92, 1.25, -1.38], purple)
    hips.set(side * 3.45, 0.2, -2.85, purple)
  }

  const flipper = (side: number, front: boolean) => {
    const reach = front ? 3.65 : 2.8
    const grid = voxelLine(new VoxelGrid(), [0, 0, 0], [side * 2.03, -2.45, 0.86], white, 1.8)
    ellipsoid(grid, [side * (reach - 1.04), -2.65, 1.88], [2.13, 1.77, 2.15], shadow)
    for (const claw of [-1, 0, 1]) {
      const x = side * (reach - 0.56) + claw
      voxelLine(grid, [side * (reach - 0.85) + claw, -3, 2.86], [x, -3.18, 3.85 - Math.abs(claw)], '#514455', 1.03)
      grid.set(x, -4, 4.72 - Math.abs(claw), '#65566C')
    }
    return grid
  }
  const tailFin = voxelLine(new VoxelGrid(), [0, 0, 0], [0, 0.4, -4.67], white, 1.32)
  for (const side of [-1, 1]) {
    voxelLine(tailFin, [0, 0.4, -3.25], [side * 2.8, 0.85, -5.72], white, 1.18)
    voxelLine(tailFin, [side * 2.01, 0.76, -5.23], [side * 3.27, 1.21, -6.46], purple)
  }

  const fishWave = new VoxelGrid()
    .box(-3, -1, -1, 3, 1, 2, '#38BDF8')
    .box(-1, 0, 2, 1, 1, 4, '#E0F2FE')
    .set(-3, 1, 1, '#FACC15')
    .set(3, -1, 1, '#F472B6')

  return createVoxelWolfRig(
    0.079,
    ['#FFFFFF', '#7DD3FC', '#0284C7'],
    (body, add) => {
      const hGrid = add(body, [0, 4.5, -3.6], hips)
      const headGroup = add(hGrid, [0, 3.7, 7.85], head)
      named(add(headGroup, [0, 0, 0], crest), 'dorsal-crest')
      const jaw = add(headGroup, [0, -0.7, 2.55], ellipsoid(new VoxelGrid(), [0, 0, 1.8], [2.11, 0.84, 2.35], white).set(0, 0, 3, '#B7748A'))
      const paw = (side: number, front: boolean) => named(
        add(hGrid, [side * (front ? 2.79 : 2.45), 0, front ? 5.92 : -2.67], flipper(side, front)),
        'clawed-flipper'
      )
      return {
        hips: hGrid,
        head: headGroup,
        jaw,
        mouth: [0, -0.15, 6.9],
        guard: [0, 7.85, 12.5],
        frontGrip: [0, -4.5, 3.6],
        front: [paw(1, true), paw(-1, true)],
        rear: [paw(1, false), paw(-1, false)],
        tail: add(hGrid, [0, 0.65, -5.45], tailFin),
      }
    },
    { grid: fishWave, anchor: [0, 5.4, 17.0], travel: 0.6 }
  )
}

export function createIkkakumonVoxelRig() {
  const fur = '#EAE6E0'
  const shade = '#B8B6C5'
  const mane = '#C48664'
  const horn = '#464756'
  const hornTip = '#D6D9DD'

  const hips = ellipsoid(new VoxelGrid(), [0, 1.42, 1.6], [6.02, 5.17, 8.32], fur)
  ellipsoid(hips, [0, -0.82, 1.35], [5.26, 3.51, 7.24], shade)
  for (const [x, y, z] of [[-1, 6.1, 3.84], [0, 6.8, 5.2], [1, 6.4, 6.2], [0, 5.105, 0.6]]) {
    voxelLine(hips, [x, y - 1.5, z + 0.8], [x, y + 0.3, z - 1.6], mane, 1.29)
    hips.set(x, y + 0.75, z - 1.85, '#D6A481')
  }

  const head = ellipsoid(new VoxelGrid(), [0, 2.22, 0], [5.21, 4.72, 4.6], fur)
  ellipsoid(head, [0, 0.77, 3.72], [3.93, 2.91, 2.93], '#EEE3D1')
  ellipsoid(head, [0, 2.14, 6.0], [1.41, 0.96, 1.04], '#494151')
  const harpoon = voxelLine(new VoxelGrid(), [0, 4.92, 1.15], [0, 6.85, 3.35], horn, 1.63)
  voxelLine(harpoon, [0, 6.65, 3.14], [0, 8.23, 5.95], '#717586', 1.24)
  voxelLine(harpoon, [0, 8.02, 5.55], [0, 10.16, 9], horn, 1.13)
  voxelLine(harpoon, [0, 9.61, 8.31], [0, 10.82, 10.16], hornTip)
  harpoon.set(1, 7, 4, '#A6A8B5').set(-1, 7, 4, '#A6A8B5')
  for (const side of [-1, 1]) {
    ellipsoid(head, [side * 3.02, 3.34, 3.5], [1.37, 1.41, 1.15], '#535166')
    head.set(side * 3, 3, 5, '#7BA8BA').set(side * 3, 4, 4, '#E5F2EA')
    voxelLine(head, [side * 3.35, 4.25, 3.27], [side * 4.25, 4.85, 1.7], '#FCF6E9', 1.04)
    for (const [y, z] of [[0.4, 3.25], [-0.45, 1.65], [0.6, 0.15]]) {
      voxelLine(head, [side * 3.55, y + 1.6, z - 0.38], [side * 4.53, y - 1.86, z], y < 0 ? shade : fur, 1.3)
      head.set(side * 4.6, y - 2.53, z, '#D0CFD3')
    }
    head.set(side * 2, 1, 6, '#AF9D9D').set(side * 3, 0, 6, '#A08E93')
  }

  const tusk = (side: number) => {
    const grid = voxelLine(new VoxelGrid(), [0, 0.2, 0], [side * 0.38, -2.05, 0.86], '#E6D4AE', 1.13)
    voxelLine(grid, [side * 0.38, -2.05, 0.86], [side * 0.68, -4.02, 1.62], '#FFF3D2')
    grid.set(side, -4, 2, '#FFF8DE')
    return grid
  }

  const paw = (side: number) => {
    const grid = ellipsoid(new VoxelGrid(), [side * 0.54, -2.52, 0.18], [2.69, 4.34, 2.5], fur)
    ellipsoid(grid, [side * 0.62, -5.52, 1.16], [2.47, 1.97, 2.58], '#8D839D')
    voxelLine(grid, [side * 2.25, -3.15, 0.85], [side * 2.81, -4.7, 1.2], shade, 1.24)
    for (const toe of [-1, 0, 1]) {
      voxelLine(grid, [toe, -6, 2.02], [toe * 2, -6, 3.8], hornTip)
      grid.set(toe * 2, -7, 4.18, '#ECE5DD')
    }
    return grid
  }

  const torpedo = new VoxelGrid()
    .box(-1, -1, -2, 1, 1, 3, horn)
    .box(0, 0, 3, 0, 0, 6, '#FFFFFF')
    .box(-2, 0, -3, 2, 0, -2, '#38BDF8')

  return createVoxelWolfRig(
    0.08,
    ['#FFFFFF', '#93C5FD', '#1D4ED8'],
    (body, add) => {
      const hGrid = add(body, [0, 7.5, -4.7], hips)
      const headGroup = add(hGrid, [0, 4.75, 8.78], head)
      named(add(headGroup, [0, 0, 0], harpoon), 'mithril-horn')
      for (const side of [-1, 1]) named(add(headGroup, [side * 2.88, -0.12, 5.03], tusk(side)), 'walrus-tusk')
      const jaw = add(headGroup, [0, -1.1, 2.6], ellipsoid(new VoxelGrid(), [0, 0, 2.05], [2.65, 0.92, 2.58], shade).set(0, 0, 4, '#A66D76'))
      return {
        hips: hGrid,
        head: headGroup,
        jaw,
        frontGrip: [0, -5.0, 3.8],
        mouth: [0, 0.2, 7.85],
        front: [add(hGrid, [3.9, 0, 6.5], paw(1)), add(hGrid, [-3.9, 0, 6.5], paw(-1))],
        rear: [add(hGrid, [3.68, 0, -2.91], paw(1)), add(hGrid, [-3.68, 0, -2.91], paw(-1))],
        tail: add(hGrid, [0, 0.92, -5.1], voxelLine(new VoxelGrid(), [0, 0, 0], [0, 0.42, -2.81], fur, 1.1)),
      }
    },
    { grid: torpedo, anchor: [0, 7.2, 17.5], travel: 0.65 }
  )
}

export function createZudomonVoxelRig() {
  const size = 0.075
  const fur = '#BC743F'
  const mane = '#E19650'
  const belly = '#E9D4AA'
  const hide = '#76607A'
  const shell = '#527C64'
  const shellRim = '#8EAA7C'
  const slate = '#5F5E71'

  const torso = ellipsoid(new VoxelGrid(), [0, 4.82, -0.05], [5.5, 5.42, 3.49], fur)
  ellipsoid(torso, [0, 4.55, 2.43], [4.04, 4.77, 2.14], belly)
  ellipsoid(torso, [0, 8.05, -0.05], [5.15, 3.25, 3.3], mane)
  for (const side of [-1, 1]) {
    voxelLine(torso, [side * 3.25, 7.65, 2.81], [side * 4.74, 4.1, 2.69], '#A26445', 1.32)
    voxelLine(torso, [side * 2.83, 8.8, 2.16], [side * 3.42, 6.1, 3.23], '#D4A06A', 1.04)
  }

  const shellArmor = ellipsoid(new VoxelGrid(), [0, 5.48, -3.33], [6.32, 6.0, 4.22], shellRim)
  ellipsoid(shellArmor, [0, 5.46, -4.51], [5.65, 5.47, 3.88], shell)
  for (const [x, y, z] of [[0, 9, -7], [0, 6, -8], [0, 3, -7], [3, 8, -6], [-3, 8, -6], [4, 5, -6], [-4, 5, -6], [3, 2, -5], [-3, 2, -5]]) {
    ellipsoid(shellArmor, [x, y, z], [1.52, 1.45, 1.23], '#6E9574')
    voxelLine(shellArmor, [x, y, z - 0.18], [x, y + 0.9, z - 1.37], '#C1BA87', 1.06)
    shellArmor.set(x, y + 1, z - 2, '#DDD0A1')
  }

  const head = ellipsoid(new VoxelGrid(), [0, 2.79, 0.1], [4.55, 4.05, 3.78], fur)
  ellipsoid(head, [0, 1.06, 3.29], [3.23, 2.3, 2.53], belly)
  ellipsoid(head, [0, 1.8, 5.43], [1.41, 0.96, 1.13], '#554559')
  voxelLine(head, [0, 4.65, 1.48], [0, 7.2, 3.38], slate, 1.48)
  voxelLine(head, [0, 7, 3.28], [0, 9.0, 5.63], '#7F798A', 1.12)
  head.set(0, 9.6, 6.65, '#C3B6C3')
  for (const [y, z] of [[6, 3], [7, 4], [8, 5]]) head.set(0, y, z + 1, '#BDB5BF')
  for (const side of [-1, 1]) {
    ellipsoid(head, [side * 2.48, 3.03, 3.6], [1.33, 1.41, 0.87], '#63475B')
    head.set(side * 2, 3, 4, '#E7BE6E').set(side * 2, 4, 4, '#F8E2B2')
    voxelLine(head, [side * 2.45, 0.82, 4.97], [side * 2.4, -2.17, 5.57], '#F3DDB5', 1.05)
    for (const [y, z] of [[3.5, -0.44], [2.65, -2.52], [4.35, -1.65]]) {
      voxelLine(head, [side * 2.75, y + 1.2, z], [side * 4.52, y - 1.65, z - 0.9], mane, 1.39)
      head.set(side * 4.8, y - 2.15, z - 1.05, '#A8664C')
    }
  }

  const arm = (side: number) => {
    const grid = ellipsoid(new VoxelGrid(), [side * 0.68, -1.12, 0], [2.18, 3.34, 2.45], mane)
    voxelLine(grid, [side * 1.0, -2.32, 0.34], [side * 1.61, -5.15, 1.73], fur, 1.89)
    ellipsoid(grid, [side * 1.62, -5.32, 1.96], [1.79, 1.64, 1.77], hide)
    for (const finger of [-1, 0, 1]) grid.set(side * 1.67 + finger, -6, 3.75, '#CCB8C6')
    return grid
  }
  const hammer = voxelLine(new VoxelGrid(), [0, 0, -2.2], [0.65, 0.71, 5.87], '#895B4A', 1.11)
  voxelLine(hammer, [0.13, 0, 0.35], [0.4, 0.32, 2.09], '#AD8762', 1.17)
  ellipsoid(hammer, [0.65, 0.85, 6.3], [3.9, 2.6, 2.83], '#797787')
  hammer.box(-3, 0, 5, 4, 2, 7, '#9995A1')
  hammer.box(-2, -1, 8, 3, 1, 8, '#4E4D63')
  hammer.set(0, 1, 9, '#82B7BA').set(1, 1, 9, '#A7D4D0').set(0, 0, 9, '#527F94')

  const leg = (side: number) => {
    const grid = ellipsoid(new VoxelGrid(), [side * 0.51, -2.16, -0.05], [2.42, 4.5, 2.5], fur)
    ellipsoid(grid, [side * 0.4, -6.04, 1.43], [2.3, 2.0, 2.66], hide)
    for (const toe of [-1, 0, 1]) {
      voxelLine(grid, [toe, -7, 2.4], [toe * 2, -7, 4.22 - Math.abs(toe)], '#A89CB0')
      grid.set(toe * 2, -8, 4.75 - Math.abs(toe), '#DFCFCD')
    }
    return grid
  }

  return createVoxelBipedRig(
    (body, add) => {
      const t = add(body, [0, 8.5, 0], torso)
      const h = add(t, [0, 9.79, 0.83], head)
      named(add(t, [0, 0, 0], shellArmor), 'shell-armor')
      const right = add(t, [4.9, 7.42, 0.4], arm(1))
      named(add(right, [1.57, -5.45, 2.55], hammer), 'thor-hammer')
      const jaw = add(h, [0, -0.76, 2.3], ellipsoid(new VoxelGrid(), [0, 0, 1.78], [2.47, 0.95, 2.46], belly))
      return {
        torso: t,
        head: h,
        jaw,
        arms: [right, add(t, [-4.9, 7.42, 0.4], arm(-1))],
        legs: [add(body, [2.91, 8.5, 0], leg(1)), add(body, [-2.91, 8.5, 0], leg(-1))],
      }
    },
    {
      voxelSize: size,
      mouth: [0, 0.5, 8.8],
      chest: [0, 13.0, 10.2],
      grip: [0, 3.8, 9.8],
      special: createVoxelBipedProjectile({
        grid: new VoxelGrid()
          .box(-2, -2, -2, 2, 2, 2, '#38BDF8')
          .box(-3, 0, 0, 3, 0, 0, '#FACC15')
          .box(0, -3, 0, 0, 3, 0, '#FFFFFF'),
        size,
        colors: ['#FFFFFF', '#67E8F9', '#2563EB'],
        joint: 'hand',
        origins: [[0, -0.4, 0.48]],
        range: 0.95,
        spin: 6,
      }),
    }
  )
}

export function createVikemonVoxelRig() {
  const size = 0.079
  const fur = '#E6E4DF'
  const furShade = '#AFB8C7'
  const light = '#F5F0E5'
  const leather = '#804B51'
  const bronze = '#B09169'
  const steel = '#737887'
  const slate = '#494C62'
  const torso = ellipsoid(new VoxelGrid(), [0, 5.05, -0.2], [5.83, 6.15, 4.23], fur)
  ellipsoid(torso, [0, 1.7, 0.18], [5.38, 3.56, 3.61], furShade)
  ellipsoid(torso, [0, 4.25, 2.53], [4.45, 4.79, 2.07], light)
  const head = ellipsoid(new VoxelGrid(), [0, 2.53, -0.05], [4.42, 4.19, 4.01], fur)
  ellipsoid(head, [0, 3.76, -0.12], [4.48, 3.29, 4.07], steel)
  ellipsoid(head, [0, 0.86, 3.0], [3.38, 1.92, 2.39], furShade)
  ellipsoid(head, [0, 1.75, 4.89], [1.34, 0.91, 1.10], slate)
  voxelLine(head, [0, 3.3, 4.0], [0, 6.52, 1.7], bronze, 1.13)
  head.set(0, 5, 4, '#BFC9D2').set(0, 4, 5, bronze)
  const beard = new VoxelGrid()
  for (const side of [-1, 1]) {
    voxelLine(torso, [side * 4.6, 9, 1.3], [side * 2.82, 6.2, 3.9], leather, 1.23)
    voxelLine(torso, [side * 2.82, 6.2, 3.9], [side * 1.18, 3.45, 4.23], leather, 1.19)
    for (const [x, y, z] of [[5.25, 8.5, -0.25], [5.02, 5.95, 1.82], [4.67, 2.95, 1.57]]) {
      voxelLine(torso, [side * (x - 1.2), y + 1.8, z - 0.75], [side * x, y - 1.90, z], furShade, 1.55)
      torso.set(side * x, y - 2.32, z + 0.45, light)
    }
    ellipsoid(head, [side * 2.2, 2.38, 3.82], [1.22, 1.09, 0.91], slate)
    head.set(side * 2, 2, 5, '#8DBDC9').set(side * 2, 3, 4, '#D5E4E0')
    voxelLine(head, [side * 1.16, 3.37, 4.02], [side * 3.2, 4.17, 3.01], bronze, 1.06)
    voxelLine(head, [side * 3.29, 4.42, 0.25], [side * 5.03, 4.75, -0.05], bronze, 1.35)
    voxelLine(head, [side * 4.55, 4.55, -0.05], [side * 6.38, 5.65, -0.66], '#D6CCC0', 1.19)
    voxelLine(head, [side * 6.38, 5.65, -0.66], [side * 6.91, 7.82, -1.42], light)
    voxelLine(beard, [side * 1.04, 0.62, 4.55], [side * 2.9, -0.95, 5.04], light, 1.34)
    voxelLine(beard, [side * 2.9, -0.95, 5.04], [side * 1.55, -4.25, 3.93], fur, 1.47)
    voxelLine(beard, [side * 3.58, -0.35, 3.18], [side * 3.26, -3.06, 2.85], furShade, 1.15)
    beard.set(side * 1.48, -5, 4.2, '#C4D8D9')
  }
  torso.box(-2, 0, 3, 2, 1, 4, '#574758').set(0, 1, 5, bronze)
  torso.set(0, 5, 5, bronze).set(0, 4, 5, '#78A8BE')

  const arm = (side: number) => {
    const grid = ellipsoid(new VoxelGrid(), [side * 0.7, -1.15, -0.15], [2.51, 3.53, 2.55], fur)
    voxelLine(grid, [side * 0.92, -2.5, 0], [side * 1.45, -6.1, 0.75], furShade, 2.12)
    ellipsoid(grid, [side * 1.35, -4.73, 0.88], [2.17, 1.12, 2.06], steel)
    ellipsoid(grid, [side * 1.48, -6.1, 1.21], [1.79, 1.55, 1.77], fur)
    grid.set(side * 2, -4, 3, bronze).set(side, -5, 3, '#CEC7C7')
    for (const finger of [-1, 0, 1]) grid.set(side * 1.44 + finger, -7, 2.65, slate)
    return grid
  }
  const leg = (side: number) => {
    const grid = ellipsoid(new VoxelGrid(), [side * 0.5, -2.75, 0], [2.58, 4.9, 2.54], fur)
    ellipsoid(grid, [side * 0.75, -6.01, 1.12], [2.45, 2.02, 2.73], slate)
    ellipsoid(grid, [side * 0.74, -4.8, 0.52], [2.57, 1.4, 2.22], steel)
    grid.set(side, -5, 3, bronze)
    for (const toe of [-1, 0, 1]) {
      voxelLine(grid, [toe, -7, 2.26], [toe * 2, -7, 4.12 - Math.abs(toe)], bronze)
      grid.set(toe * 2, -8, 4.48 - Math.abs(toe), '#D1C0AA')
    }
    return grid
  }
  const morningstar = (side: number) => {
    const x = side * 7.26
    const grid = voxelLine(new VoxelGrid(), [-side * 1.23, 1.42, -4.47], [x, 10.25, -5.16], slate, 1.17)
    voxelLine(grid, [side * 3.15, 6.64, -4.7], [side * 5.11, 8.78, -4.9], bronze, 1.14)
    ellipsoid(grid, [x, 11.15, -5.42], [2.51, 2.62, 2.54], steel)
    for (const [dx, dy, dz] of [[-1, 0, 0], [1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1], [0.71, 0.71, 0.71], [-0.75, 0.55, -0.65]]) {
      voxelLine(grid, [x + dx * 1.4, 11.15 + dy * 1.5, -5.42 + dz * 1.56],
        [x + dx * 3.08, 11.15 + dy * 3.15, -5.42 + dz * 3.16], '#B2BCC8', 1.02)
    }
    return grid
  }

  return createVoxelBipedRig(
    (body, add) => {
      const t = add(body, [0, 8.5, 0], torso)
      const h = add(t, [0, 10.2, 0.61], head)
      const jaw = add(h, [0, -0.62, 2.46], ellipsoid(new VoxelGrid(), [0, 0, 1.69], [2.15, 0.95, 2.13], fur))
      named(add(h, [0, 0, 0], beard), 'crystal-beard')
      for (const side of [-1, 1]) named(add(t, [0, 0, 0], morningstar(side)), 'back-morningstar')
      return {
        torso: t,
        head: h,
        jaw,
        arms: [add(t, [5.2, 7.72, 0.28], arm(1)), add(t, [-5.2, 7.72, 0.28], arm(-1))],
        legs: [add(body, [3.12, 8.5, 0], leg(1)), add(body, [-3.12, 8.5, 0], leg(-1))],
      }
    },
    {
      voxelSize: size,
      mouth: [0, 0.5, 8.6],
      chest: [0, 13.0, 10.2],
      grip: [0, 3.8, 9.8],
      special: createVoxelBipedProjectile({
        grid: new VoxelGrid()
          .box(-1, -1, -3, 1, 1, 3, '#BAE6FD')
          .box(-3, 0, 0, 3, 0, 0, '#FFFFFF')
          .box(0, -3, 0, 0, 3, 0, '#38BDF8'),
        size,
        colors: ['#FFFFFF', '#BAE6FD', '#0284C7'],
        joint: 'torso',
        origins: [[0, 0.52, 0.58]],
        range: 0.96,
        spin: 3,
      }),
    }
  )
}
