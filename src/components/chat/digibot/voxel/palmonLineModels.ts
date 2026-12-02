import { createRoundVoxelRig } from './koromonModel'
import { createVoxelBipedProjectile } from './voxelBipedProjectile'
import { createVoxelBipedRig } from './voxelBipedRig'
import { VoxelGrid } from './voxelBuilder'

type EnergyColors = readonly [core: string, mid: string, edge: string]

export function createTanemonVoxelRig() {
  const green = '#86EFAC'
  const mint = '#DCFCE7'
  const deepGreen = '#16A34A'

  const body = new VoxelGrid()
    .box(-3, 0, -2, 3, 2, 2, green)
    .box(-4, 2, -2, 4, 6, 2, mint)
    .box(-3, 6, -2, 3, 7, 2, green)
    .box(-2, 7, -1, 2, 8, 1, deepGreen)
    .box(-1, 2, 2, 1, 2, 3, '#7F1D1D')
    .box(-2, 3, 2, 2, 4, 3, mint)

  for (const side of [-1, 1] as const) {
    body.clear(side * 4, 6, -2)
    body.box(side * 2, 4, 3, side * 2, 5, 3, '#0F172A')
    body.set(side * 2, 5, 3, '#FFFFFF')
    body.box(side, 0, -1, side * 2, 0, 2, deepGreen)
  }

  const jaw = new VoxelGrid()
    .box(-1, 0, 1, 1, 0, 1, '#E11D48')
    .box(-1, 0, 0, 1, 0, 0, '#FB7185')

  const leafEar = (side: 1 | -1) =>
    new VoxelGrid()
      .box(0, 0, -1, side, 2, 1, deepGreen)
      .box(side, 2, -1, side * 2, 4, 1, '#22C55E')
      .set(side * 2, 5, 0, '#4ADE80')

  return createRoundVoxelRig({
    body,
    jaw,
    ears: leafEar,
    bubbleColors: ['#FFFFFF', '#BBF7D0', '#22C55E'],
    bubbleTravel: 7.5,
  })
}

export function createPalmonVoxelRig() {
  const size = 0.088
  const green = '#22C55E'
  const darkGreen = '#15803D'
  const pale = '#DCFCE7'
  const petal = '#EC4899'
  const petalLight = '#F9A8D4'
  const violet = '#9333EA'

  const torso = new VoxelGrid()
    .box(-2, 0, -2, 2, 5, 2, green)
    .box(-3, 1, -1, 3, 4, 2, darkGreen)
    .box(-2, 1, 2, 2, 4, 3, pale)

  const head = new VoxelGrid()
    .box(-3, 0, -2, 3, 4, 2, green)
    .box(-2, 4, -2, 2, 5, 2, green)
    // Bright blooming pink hibiscus flower atop head
    .box(-2, 5, -2, 2, 6, 2, darkGreen)
    .box(-3, 6, -2, 3, 7, 2, petal)
    .box(-2, 7, -3, 2, 8, 3, petalLight)
    .set(0, 8, 0, '#FACC15')

  for (const side of [-1, 1]) {
    head.box(side * 2, 2, 2, side * 2, 3, 3, '#0F172A')
    head.set(side * 2, 3, 3, '#FFFFFF')
  }

  const vineArm = (side: number) =>
    new VoxelGrid()
      .box(0, -4, -1, side, 0, 1, green)
      .box(side, -6, 0, side, -4, 2, darkGreen)
      .set(side, -7, 3, violet)
      .set(0, -7, 3, violet)

  const rootFoot = () =>
    new VoxelGrid()
      .box(-1, -4, -1, 1, 0, 1, darkGreen)
      .box(-1, -5, -1, 1, -4, 2, green)
      .set(-1, -5, 3, violet)
      .set(1, -5, 3, violet)

  return createVoxelBipedRig(
    (body, add) => {
      const t = add(body, [0, 5.5, 0], torso)
      const h = add(t, [0, 6.2, 0.3], head)
      const jaw = add(h, [0, 0.4, 1.0], new VoxelGrid().box(-1, 0, 0, 1, 0, 2, pale).set(0, 0, 2, '#E11D48'))
      return {
        torso: t,
        head: h,
        jaw,
        arms: [add(t, [3.2, 4.4, 0.2], vineArm(1)), add(t, [-3.2, 4.4, 0.2], vineArm(-1))],
        legs: [add(body, [2.1, 5.5, 0], rootFoot()), add(body, [-2.1, 5.5, 0], rootFoot())],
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
  const size = 0.084
  const cactus = '#16A34A'
  const cactusDark = '#166534'
  const hair = '#F97316'
  const glove = '#DC2626'
  const white = '#FFFFFF'

  const torso = new VoxelGrid()
    // Plump barrel-like cactus body with dark vertical ribs
    .box(-3, 0, -3, 3, 8, 3, cactus)
    .box(-4, 2, -2, 4, 6, 2, cactus)
    .box(-2, 0, -4, 2, 7, 4, cactusDark)
    .box(-3, 1, -2, 3, 7, 2, cactus)

  const head = new VoxelGrid()
    .box(-3, 0, -2, 3, 4, 2, cactus)
    // Orange spiky top tuft
    .box(-2, 4, -2, 2, 6, 1, hair)
    .set(0, 7, -1, '#FDBA74')
    // Dark hollow cactus eyes & zig-zag grin
    .box(-2, 2, 3, -2, 3, 3, '#0F172A')
    .box(2, 2, 3, 2, 3, 3, '#0F172A')
    .set(-1, 1, 3, '#0F172A')
    .set(1, 1, 3, '#0F172A')

  const boxingArm = (side: number) =>
    new VoxelGrid()
      .box(0, -3, -1, side, 0, 1, cactusDark)
      // Big red boxing glove!
      .box(0, -6, -1, side * 2, -3, 3, glove)
      .set(side, -4, 3, '#F87171')
      .set(0, -5, 3, white)

  const foot = () =>
    new VoxelGrid()
      .box(-1, -4, -1, 1, 0, 1, cactusDark)
      .box(-1, -5, -1, 1, -4, 2, cactus)

  return createVoxelBipedRig(
    (body, add) => {
      const t = add(body, [0, 5.5, 0], torso)
      const h = add(t, [0, 8.2, 0.2], head)
      const jaw = add(h, [0, 0.4, 1.0], new VoxelGrid().box(-1, 0, 1, 1, 0, 2, '#0F172A').set(0, 0, 1, cactus))
      return {
        torso: t,
        head: h,
        jaw,
        arms: [add(t, [4.2, 6.2, 0.2], boxingArm(1)), add(t, [-4.2, 6.2, 0.2], boxingArm(-1))],
        legs: [add(body, [2.2, 5.5, 0], foot()), add(body, [-2.2, 5.5, 0], foot())],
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
  voxelSize: 0.084,
  petal: '#F43F5E',
  petalLight: '#FDA4AF',
  dress: '#EC4899',
  leaf: '#22C55E',
  hair: '#FACC15',
  accent: '#4ADE80',
  energy: ['#FFF1F2', '#FDA4AF', '#E11D48'],
}

const ROSEMON: FloralFairyDesign = {
  tier: 'mega',
  voxelSize: 0.08,
  petal: '#DC2626',
  petalLight: '#FB7185',
  dress: '#991B1B',
  leaf: '#15803D',
  hair: '#FDE047',
  accent: '#FACC15',
  energy: ['#FFF1F2', '#F43F5E', '#9F1239'],
}

function createFloralFairyRig(d: FloralFairyDesign) {
  const skin = '#FFE4C4'
  const torso = new VoxelGrid()
    .box(-2, 2, -2, 2, 7, 2, d.dress)
    .box(-3, 0, -2, 3, 2, 3, d.petal)
    .box(-2, 4, 2, 2, 6, 2, d.petalLight)
    .set(0, 5, 3, d.accent)

  const head = new VoxelGrid()
    .box(-2, 0, -2, 2, 4, 2, skin)
    .box(-3, 4, -2, 3, 6, 2, d.petal)
    .box(-2, 6, -1, 2, 8, 1, d.petalLight)
  if (d.tier === 'mega') {
    // Golden masquerade rose crown & green jewel
    head.box(-2, 3, 2, 2, 4, 3, d.accent).set(0, 5, 3, '#22C55E')
  }
  for (const side of [-1, 1]) {
    head.set(side * 2, 2, 2, '#0F172A').set(side * 2, 3, 2, '#FFFFFF')
    head.box(side * 3, 1, -2, side * 3, 4, 0, d.hair)
  }

  const wing = (side: number) => {
    const g = new VoxelGrid()
    for (let x = 0; x <= 8; x++) {
      const y = Math.floor(x * 0.55)
      g.box(side * x, y - 3, -1, side * x, y, 0, d.tier === 'mega' ? d.petal : d.leaf)
      g.set(side * x, y, 0, d.tier === 'mega' ? d.petalLight : d.accent)
    }
    return g
  }

  const arm = (side: number) => {
    const g = new VoxelGrid().box(0, -5, -1, side, 0, 1, d.petalLight)
    if (d.tier === 'mega' && side === 1) {
      g.box(0, -6, 1, 0, -5, 6, d.leaf).set(0, -6, 7, d.petal)
    }
    return g
  }

  const leg = () =>
    new VoxelGrid()
      .box(-1, -5, -1, 1, 0, 1, skin)
      .box(-1, -7, -1, 1, -5, 2, d.petal)

  return createVoxelBipedRig(
    (body, add) => {
      const t = add(body, [0, 7.5, 0], torso)
      const h = add(t, [0, 7.8, 0.2], head)
      const jaw = add(h, [0, 0.4, 0.8], new VoxelGrid().box(-1, 0, 0, 1, 0, 2, skin).set(0, 0, 2, d.petal))
      return {
        torso: t,
        head: h,
        jaw,
        arms: [add(t, [3.0, 6.4, 0.2], arm(1)), add(t, [-3.0, 6.4, 0.2], arm(-1))],
        legs: [add(body, [2.0, 7.5, 0], leg()), add(body, [-2.0, 7.5, 0], leg())],
        wings: [add(t, [2.2, 6.6, -2.5], wing(1)), add(t, [-2.2, 6.6, -2.5], wing(-1))],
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
