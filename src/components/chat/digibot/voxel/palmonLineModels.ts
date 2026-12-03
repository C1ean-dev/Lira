import { createRoundVoxelRig } from './koromonModel'
import { createVoxelBipedProjectile } from './voxelBipedProjectile'
import { createVoxelBipedRig } from './voxelBipedRig'
import { VoxelGrid } from './voxelBuilder'
import { ellipsoid, named, voxelLine } from './voxelSculpt'

type EnergyColors = readonly [core: string, mid: string, edge: string]

export function createTanemonVoxelRig() {
  const mint = '#D7E7CA'
  const shade = '#A2BA8B'
  const body = ellipsoid(new VoxelGrid(), [0, 3.1, -0.25], [4.45, 3.63, 3.95], mint)
  ellipsoid(body, [0, 2.65, 2.28], [3.4, 2.25, 2.07], '#E9EED6')
  ellipsoid(body, [0, 6.08, -0.35], [2.14, 1.04, 1.7], '#8FB57B')
  for (const side of [-1, 1]) {
    ellipsoid(body, [side * 3.57, 0.85, 2.47], [1.68, 1.25, 1.65], shade)
    ellipsoid(body, [side * 3.05, 0.85, -3.65], [1.52, 1.29, 1.65], shade)
    body.set(side * 4, 0, 3, '#B8C9A0').set(side * 4, 0, -4, '#B8C9A0')
    ellipsoid(body, [side * 2.05, 3.92, 3.66], [1.03, 1.25, 0.83], '#3A3E43')
    body.set(side * 2, 4, 4, '#434449').set(side * 2, 5, 4, '#F7FFF4')
    body.set(side * 3, 2, 4, '#C7D9AE')
    voxelLine(body, [side * 0.35, 6.45, -0.35], [side * 2.57, 8.4, -1.4], '#4F865F', 1.25)
    ellipsoid(body, [side * 3.25, 8.65, -1.92], [1.98, 0.98, 1.35], '#78A665')
    voxelLine(body, [side * 2.15, 8.45, -1.5], [side * 5.31, 9.0, -3.15], '#8ABF71', 1.06)
    body.set(side * 5, 9, -3, '#A9C783')
  }
  body.box(-1, 2, 4, 1, 2, 4, '#725055')
  const jaw = new VoxelGrid().box(-1, 0, 1, 1, 0, 2, '#935F67').set(0, 0, 2, '#D3A2A3')

  return createRoundVoxelRig({
    body,
    jaw,
    bubbleColors: ['#FFFFFF', '#BBF7D0', '#22C55E'],
    bubbleTravel: 7.5,
  })
}

export function createPalmonVoxelRig() {
  const size = 0.072
  const green = '#6FA35D'
  const darkGreen = '#427A59'
  const pale = '#C3D28B'
  const petal = '#D96898'
  const petalLight = '#F8A8C2'
  const violet = '#805276'

  const torso = ellipsoid(new VoxelGrid(), [0, 3.65, -0.15], [3.5, 4.2, 2.9], green)
  ellipsoid(torso, [0, 3.15, 1.9], [2.65, 3.05, 1.57], pale)
  const head = ellipsoid(new VoxelGrid(), [0, 2.45, 0], [4.55, 4.22, 3.92], green)
  ellipsoid(head, [0, 0.9, 2.45], [3.23, 2.07, 2.0], '#A6B874')
  const flower = ellipsoid(new VoxelGrid(), [0, 6.1, -0.15], [2.79, 1.35, 2.51], darkGreen)
  for (let index = 0; index < 6; index++) {
    const angle = index * Math.PI / 3 + Math.PI / 6
    const x = Math.cos(angle)
    const z = Math.sin(angle)
    voxelLine(flower, [x * 0.8, 6.88, z * 0.8], [x * 3.64, 8.12, z * 3.85], petal, 1.48)
    ellipsoid(flower, [x * 4.35, 8.35, z * 4.42], [1.39, 1.12, 1.42], petalLight)
    flower.set(x * 4.6, 9, z * 4.7, '#FFC3CB')
  }
  ellipsoid(flower, [0, 7.77, 0], [1.7, 1.06, 1.7], '#A94972')
  voxelLine(flower, [0, 8.2, 0.1], [0.35, 9.8, 0.75], '#E6A654', 1.03)
  flower.set(1, 10, 1, '#F8D988').set(0, 10, 0, '#F8D988')

  for (const side of [-1, 1]) {
    ellipsoid(head, [side * 2.42, 2.95, 3.32], [1.16, 1.53, 0.97], '#433247')
    head.set(side * 2, 4, 4, '#FCFBEA').set(side * 2, 2, 4, '#A86880')
    voxelLine(head, [side * 3.13, 1, 3.65], [side * 4.53, 1.85, 1.5], darkGreen, 1.06)
    head.set(side * 3, 1, 4, pale)
  }

  const vineArm = (side: number) => {
    const grid = voxelLine(new VoxelGrid(), [0, 0, 0], [side * 1.55, -3.25, 0.3], green, 1.28)
    voxelLine(grid, [side * 1.55, -3.25, 0.3], [side * 1.9, -5.5, 1.85], darkGreen, 1.22)
    for (const finger of [-1, 0, 1]) {
      voxelLine(grid, [side * 1.9 + finger, -5.1, 1.65], [side * 2.05 + finger * 1.44, -7.55, 3.7 - Math.abs(finger)], violet, 1.02)
      grid.set(side * 2.05 + finger * 1.44, -8, 3.75 - Math.abs(finger), '#AD758F')
    }
    return grid
  }
  const rootFoot = (side: number) => {
    const grid = voxelLine(new VoxelGrid(), [0, 0, 0], [side * 0.6, -5.1, 0.2], darkGreen, 1.35)
    ellipsoid(grid, [side * 0.63, -5.15, 1.15], [1.86, 1.33, 2.05], green)
    for (const toe of [-1, 0, 1]) voxelLine(grid, [toe, -5, 1.67], [toe * 2, -6, 4 - Math.abs(toe)], pale)
    return grid
  }

  return createVoxelBipedRig(
    (body, add) => {
      const t = add(body, [0, 6.5, 0], torso)
      const h = add(t, [0, 7.15, 0.4], head)
      named(add(h, [0, 0, 0], flower), 'hibiscus')
      const jaw = add(h, [0, -0.2, 2.65], new VoxelGrid().box(-1, 0, 0, 1, 0, 2, pale).set(0, 0, 2, '#A95876'))
      return {
        torso: t,
        head: h,
        jaw,
        arms: [
          named(add(t, [3.0, 5.45, 0.2], vineArm(1)), 'vine-claws'),
          named(add(t, [-3.0, 5.45, 0.2], vineArm(-1)), 'vine-claws'),
        ],
        legs: [add(body, [1.95, 6.5, 0], rootFoot(1)), add(body, [-1.95, 6.5, 0], rootFoot(-1))],
      }
    },
    {
      voxelSize: size,
      mouth: [0, 0.5, 7.8],
      chest: [0, 9.8, 9.0],
      grip: [0, 3.2, 8.0],
      special: createVoxelBipedProjectile({
        grid: new VoxelGrid()
          .box(-2, 0, -1, 2, 0, 2, '#4ADE80')
          .box(0, -2, -1, 0, 2, 2, '#22C55E')
          .set(-2, 1, 2, '#A855F7')
          .set(2, -1, 2, '#A855F7'),
        size,
        colors: ['#DCFCE7', '#4ADE80', '#9333EA'],
        joint: 'hand',
        origins: [[0, -0.35, 0.35]],
        range: 0.9,
        spin: 6,
      }),
    }
  )
}

export function createTogemonVoxelRig() {
  const size = 0.079
  const cactus = '#6BA35A'
  const cactusDark = '#47744D'
  const cactusLight = '#92BC68'
  const faceShade = '#393B3C'
  const torso = ellipsoid(new VoxelGrid(), [0, 5.65, -0.05], [5.1, 6.7, 4.25], cactus)
  for (const side of [-1, 1]) {
    voxelLine(torso, [side * 1.35, 1.45, 3.0], [side * 2.5, 5.25, 3.75], cactusLight, 1.04)
    voxelLine(torso, [side * 2.5, 5.25, 3.75], [side * 2.42, 9.1, 3.18], cactusLight, 1.05)
    voxelLine(torso, [side * 3.5, 2.95, 2.67], [side * 4.32, 7.85, 2.24], cactusDark)
    for (const [x, y, z] of [[2, 2, 4], [1, 5, 4], [3, 7, 4], [4, 4, 3], [4, 8, -2], [3, 5, -4], [2, 9, -4]]) {
      torso.set(side * x, y, z, '#3E684B')
      torso.set(side * x, y + 1, z, '#C4C78D')
    }
  }
  const head = ellipsoid(new VoxelGrid(), [0, 2.5, -0.17], [4.22, 3.85, 3.87], cactus)
  for (const side of [-1, 1]) {
    ellipsoid(head, [side * 2.21, 2.53, 3.34], [1.1, 1.5, 0.92], faceShade)
    head.set(side * 2, 2, 4, '#292D32').set(side * 2, 3, 4, '#292D32')
    voxelLine(head, [side * 1.35, 5, 0.22], [side * 2.71, 7.35, -0.75], '#CD733B', 1.07)
    head.set(side * 3, 7, -1, '#EDA257')
  }
  voxelLine(head, [0, 5.2, 0.2], [0, 8.2, -1.15], '#DB8242', 1.29)
  head.set(0, 9, -1, '#F1B369').set(0, 1, 4, faceShade)

  const boxingArm = (side: number, lift: number) => {
    const grid = voxelLine(new VoxelGrid(), [0, 0, 0], [side * 2.7, -1.12, 0.2], cactusDark, 1.45)
    voxelLine(grid, [side * 2.7, -1.12, 0.2], [side * 4.22, lift, 0.85], cactus, 1.47)
    grid.set(side * 3, 0, 2, '#C0CD8A')
    return grid
  }
  const boxingGlove = (side: number) => {
    const grid = ellipsoid(new VoxelGrid(), [0, -0.95, -0.25], [2.04, 1.64, 1.75], '#8F3545')
    ellipsoid(grid, [0, 0.94, 0.84], [2.52, 2.55, 2.35], '#CD424B')
    ellipsoid(grid, [-side * 1.68, 0.11, 1.45], [1.28, 1.47, 1.52], '#AF3849')
    voxelLine(grid, [0, -0.45, 2], [side * 1.45, 1.9, 2.75], '#E86463', 1.07)
    grid.box(-1, -1, 1, 1, -1, 2, '#EFE1CE')
    return grid
  }
  const foot = (side: number) => {
    const grid = voxelLine(new VoxelGrid(), [0, 0, 0], [side, -4, 0.56], cactusDark, 1.66)
    ellipsoid(grid, [side * 0.85, -4.03, 1.22], [2.35, 1.57, 2.72], cactus)
    grid.set(side * 2, -4, 3, cactusLight)
    return grid
  }

  return createVoxelBipedRig(
    (body, add) => {
      const t = add(body, [0, 5.5, 0], torso)
      const h = add(t, [0, 8.8, 0.2], head)
      const jaw = add(h, [0, 0.15, 2.44], new VoxelGrid().box(-1, 0, 0, 1, 0, 1, faceShade))
      const arm = (side: number, lift: number) => {
        const stem = add(t, [side * 4.1, 6.77, 0.15], boxingArm(side, lift))
        named(add(stem, [side * 4.25, lift, 0.82], boxingGlove(side)), 'boxing-glove')
        return stem
      }
      return {
        torso: t,
        head: h,
        jaw,
        arms: [arm(1, 2.35), arm(-1, 0.5)],
        legs: [add(body, [2.15, 5.5, 0], foot(1)), add(body, [-2.15, 5.5, 0], foot(-1))],
      }
    },
    {
      voxelSize: size,
      mouth: [0, 0.5, 8.0],
      chest: [0, 11.2, 9.6],
      grip: [0, 3.6, 8.8],
      special: createVoxelBipedProjectile({
        grid: new VoxelGrid()
          .box(-3, 0, 0, 3, 0, 0, '#BEF264')
          .box(0, -3, 0, 0, 3, 0, '#BEF264')
          .box(0, 0, -2, 0, 0, 3, '#FFFFFF'),
        size,
        colors: ['#ECFCCB', '#A3E635', '#16A34A'],
        joint: 'torso',
        origins: [
          [0.2, 0.42, 0.54],
          [-0.2, 0.42, 0.54],
        ],
        range: 0.94,
        spin: 7,
      }),
    }
  )
}

interface FloralFairyDesign {
  tier: 'ultimate' | 'mega'
  voxelSize: number
  petal: string
  petalLight: string
  dress: string
  leaf: string
  hair: string
  accent: string
  energy: EnergyColors
}

const LILLYMON: FloralFairyDesign = {
  tier: 'ultimate',
  voxelSize: 0.073,
  petal: '#D8588C',
  petalLight: '#F3A0BC',
  dress: '#B54B7B',
  leaf: '#548E62',
  hair: '#70A162',
  accent: '#A7C97E',
  energy: ['#FFF1F2', '#FDA4AF', '#E11D48'],
}

const ROSEMON: FloralFairyDesign = {
  tier: 'mega',
  voxelSize: 0.073,
  petal: '#AF354A',
  petalLight: '#DA5D66',
  dress: '#753049',
  leaf: '#477859',
  hair: '#D6B471',
  accent: '#D0A85F',
  energy: ['#FFF1F2', '#F43F5E', '#9F1239'],
}

function createFloralFairyRig(d: FloralFairyDesign) {
  const rose = d.tier === 'mega'
  const skin = '#ECD0B8'
  const legHeight = rose ? 10.5 : 8.5
  const torso = ellipsoid(new VoxelGrid(), [0, 4.73, 0], [rose ? 2.95 : 2.6, 3.68, 2.23], d.dress)
  ellipsoid(torso, [0, 5.61, 1.18], [2.26, 2.06, 1.48], d.petal)
  ellipsoid(torso, [0, 7.1, 1.12], [1.45, 1.0, 1.35], skin)
  const head = ellipsoid(new VoxelGrid(), [0, 2.4, 0.1], [rose ? 3.19 : 3.68, 3.62, 3.06], skin)

  for (const side of [-1, 1]) {
    voxelLine(head, [side * 2.5, 4.35, 0.5], [side * 3.1, 1.15, 1.04], d.hair, 1.12)
    head.set(side, 3, 3, '#4D3C52').set(side * 2, 3, 3, '#7F6482')
    head.set(side, 2, 3, '#7C5A6F').set(side, 4, 3, '#F4E9D7')
    if (rose) {
      voxelLine(head, [side * 1.06, 3.4, 3.27], [side * 2.9, 4.1, 2.72], d.dress, 1.0)
      head.set(side, 3, 4, '#B8647A').set(side * 2, 4, 3, d.accent)
      voxelLine(torso, [side * 2.25, 6.8, -1.15], [side * 3.32, 2.35, -2.52], d.petal, 1.65)
      voxelLine(torso, [side * 3.32, 2.35, -2.52], [side * 4.42, -3.5, -4.75], d.dress, 1.53)
      voxelLine(torso, [side * 3.62, 1.85, -3.62], [side * 5.07, -4.8, -5.42], d.petalLight, 1.08)
    }
  }
  head.set(0, 1, 3, '#9C596B')
  const crown = ellipsoid(new VoxelGrid(), [0, 5.08, -0.16], [3.32, 1.92, 2.97], d.petal)
  for (let index = 0; index < 6; index++) {
    const angle = (index * Math.PI) / 3 + (rose ? Math.PI / 6 : 0)
    const x = Math.cos(angle)
    const z = Math.sin(angle)
    const span = rose ? 3.65 : 4.35
    voxelLine(crown, [x * 1.6, 4.9, z * 1.6 - 0.32], [x * span, 6.65, z * span - 0.32], d.petal, 1.23)
    crown.set(x * span, 7.2, z * span - 0.32, d.petalLight)
    if (rose) {
      voxelLine(crown, [x * 2.28, 6.8, z * 2.28], [x * 1.05, 8.1, z * 1.27], d.petalLight, 1.07)
    } else {
      voxelLine(torso, [x * 1.2, 2.65, z * 1.6], [x * 3.35, 0.4, z * 2.7], d.petal, 1.08)
      torso.set(x * 3.48, 0, z * 2.85, d.petalLight)
    }
  }
  crown.set(0, rose ? 8 : 7, 0, rose ? '#7E3049' : '#EECF80')

  const wing = (side: number, lower: boolean) => {
    const g = new VoxelGrid()
    const length = lower ? 7 : 11
    for (let x = 0; x <= length; x++) {
      const y = Math.round(x * (lower ? -0.54 : 0.68))
      const half = Math.round(Math.sin(Math.PI * x / length) * (lower ? 1.8 : 2.55))
      const z = -Math.floor(x * 0.23)
      g.box(side * x, y - half, z, side * x, y + half, z, d.leaf)
      g.set(side * x, y, z, d.accent)
      if (half > 0) g.set(side * x, y + half, z, '#7FAE78')
    }
    return g
  }

  const arm = (side: number) => {
    const g = voxelLine(new VoxelGrid(), [0, 0, 0], [side * 1.72, -2.75, 0.55], skin, 1.12)
    ellipsoid(g, [side * 0.42, -0.55, 0.05], [1.45, 1.79, 1.51], d.petalLight)
    voxelLine(g, [side * 1.72, -2.75, 0.55], [side * 2.05, -5.25, 1.86], rose ? d.leaf : skin, 1.13)
    ellipsoid(g, [side * 2.17, -5.43, 1.94], [1.04, 1.3, 1.14], rose ? d.leaf : d.petal)
    return g
  }
  const leg = (side: number) => {
    const ankle = -legHeight + 0.5
    const g = voxelLine(new VoxelGrid(), [0, 0, 0], [side * 0.55, ankle + 3.6, 0.12], skin, 1.32)
    voxelLine(g, [side * 0.55, ankle + (rose ? 5.15 : 2.76), 0.12], [side * 0.65, ankle + 1, 0.48], rose ? d.leaf : d.petal, 1.23)
    ellipsoid(g, [side * 0.59, ankle + 0.43, 1.35], [1.23, 1.04, 1.81], rose ? d.leaf : d.petal)
    g.set(side, ankle, 3, rose ? d.accent : d.petalLight)
    return g
  }

  return createVoxelBipedRig(
    (body, add) => {
      const t = add(body, [0, legHeight, 0], torso)
      const h = add(t, [0, 7.8, 0.2], head)
      add(h, [0, 0, 0], crown)
      const jaw = add(h, [0, 0.57, 1.55], new VoxelGrid().box(-1, 0, 0, 1, 0, 1, skin).set(0, 0, 1, d.petal))
      const right = add(t, [3.0, 6.37, 0.12], arm(1))
      if (rose) {
        const jewel = ellipsoid(new VoxelGrid(), [0, 0, 0], [1.15, 1.18, 0.75], d.accent)
        jewel.set(0, 0, 1, '#C982A5').set(0, 1, 0, '#EAC4CB')
        named(add(t, [0, 5.9, 3.18], jewel), 'tifaret')
        const whip = voxelLine(new VoxelGrid(), [0, 0, 0], [0.8, -1.25, 4.1], '#37694E', 1.1)
        voxelLine(whip, [0.8, -1.25, 4.1], [2.65, -2.5, 6.9], d.leaf, 1.06)
        voxelLine(whip, [2.65, -2.5, 6.9], [5.95, -1.72, 7.4], d.leaf)
        voxelLine(whip, [5.95, -1.72, 7.4], [7.55, 0.5, 6.5], d.leaf)
        whip.set(1, 0, 3, d.accent).set(3, -1, 6, d.accent).set(5, -1, 8, d.accent).set(7, 0, 7, d.petal)
        named(add(right, [2.05, -5.45, 2], whip), 'thorn-whip')
      }
      const leaves = (side: number) => {
        const upper = named(add(t, [side * 1.77, 6.18, -1.76], wing(side, false)), 'leaf-wing')
        named(add(upper, [0, -0.45, -0.24], wing(side, true)), 'leaf-wing')
        return upper
      }
      return {
        torso: t,
        head: h,
        jaw,
        arms: [right, add(t, [-3.0, 6.37, 0.12], arm(-1))],
        legs: [add(body, [1.75, legHeight, 0], leg(1)), add(body, [-1.75, legHeight, 0], leg(-1))],
        wings: rose ? undefined : [leaves(1), leaves(-1)],
      }
    },
    {
      voxelSize: d.voxelSize,
      mouth: [0, 0.5, 7.5],
      chest: [0, 12.2, 9.2],
      grip: [0, 3.6, 8.2],
      special: createVoxelBipedProjectile({
        grid: new VoxelGrid()
          .box(-2, 0, -1, 2, 0, 1, d.energy[1])
          .box(0, -2, -1, 0, 2, 1, d.energy[1])
          .box(-1, -1, 1, 1, 1, 2, d.energy[0])
          .set(0, 0, 3, d.energy[2]),
        size: d.voxelSize,
        colors: d.energy,
        joint: 'torso',
        origins: [[0, 0.46, 0.54]],
        range: 0.94,
        spin: 5,
      }),
    }
  )
}

export const createLillymonVoxelRig = () => createFloralFairyRig(LILLYMON)
export const createRosemonVoxelRig = () => createFloralFairyRig(ROSEMON)
