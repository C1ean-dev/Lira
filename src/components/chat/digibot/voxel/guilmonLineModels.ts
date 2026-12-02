import { createVoxelBipedProjectile } from './voxelBipedProjectile'
import { createVoxelBipedRig } from './voxelBipedRig'
import { VoxelGrid } from './voxelBuilder'
import { createVoxelWolfRig } from './voxelWolfRig'

type EnergyColors = readonly [core: string, mid: string, edge: string]

interface DinoCrimsonDesign {
  tier: 'rookie' | 'champion' | 'ultimate'
  voxelSize: number
  red: string
  redShade: string
  belly: string
  stripe: string
  armor?: string
  blade?: string
  eye: string
  colors: EnergyColors
}

const GUILMON: DinoCrimsonDesign = {
  tier: 'rookie',
  voxelSize: 0.088,
  red: '#DC2626',
  redShade: '#991B1B',
  belly: '#F8FAFC',
  stripe: '#0F172A',
  eye: '#FACC15',
  colors: ['#FFFBEB', '#FDBA74', '#EF4444'],
}

const GROWLMON: DinoCrimsonDesign = {
  tier: 'champion',
  voxelSize: 0.081,
  red: '#DC2626',
  redShade: '#991B1B',
  belly: '#F1F5F9',
  stripe: '#0F172A',
  blade: '#CBD5E1',
  eye: '#FACC15',
  colors: ['#FFFBEB', '#FB923C', '#DC2626'],
}

const WAR_GROWLMON: DinoCrimsonDesign = {
  tier: 'ultimate',
  voxelSize: 0.077,
  red: '#B91C1C',
  redShade: '#7F1D1D',
  belly: '#E2E8F0',
  stripe: '#0F172A',
  armor: '#94A3B8',
  blade: '#38BDF8',
  eye: '#FACC15',
  colors: ['#FFFBEB', '#38BDF8', '#DC2626'],
}

function createDinoCrimsonRig(d: DinoCrimsonDesign) {
  const torso = new VoxelGrid()
    .box(-3, 0, -2, 3, 7, 2, d.red)
    .box(-2, 1, 2, 2, 6, 3, d.belly)
    // Digital Hazard chest emblem
    .box(-1, 3, 4, 1, 5, 4, d.stripe)
    .set(0, 4, 4, d.red)
  if (d.tier === 'champion') {
    torso.box(-4, 5, -3, 4, 9, 1, '#F8FAFC')
  } else if (d.tier === 'ultimate') {
    torso.box(-4, 5, -2, 4, 8, 2, d.armor!)
    torso.box(-3, 2, 3, 3, 6, 3, d.armor!)
    torso.set(-2, 5, 4, d.stripe).set(2, 5, 4, d.stripe)
  }

  const head = new VoxelGrid()
    .box(-3, 1, -2, 3, 5, 2, d.red)
    .box(-2, 1, 2, 2, 4, 5, d.red)
    .box(-1, 2, 5, 1, 3, 6, d.redShade)
    .set(0, 4, 4, d.stripe)
  if (d.tier !== 'rookie') {
    head.box(0, 5, 3, 0, 7, 5, '#FFFBEB')
  }
  for (const side of [-1, 1]) {
    head.box(side * 3, 2, 1, side * 3, 3, 3, d.stripe)
    head.set(side * 3, 3, 3, d.eye)
    head.set(side * 3, 4, 3, '#FFFFFF')
    head.box(side * 3, 4, -3, side * 4, 6, -1, d.red)
    head.set(side * 4, 6, -4, d.stripe)
    if (d.tier === 'champion' || d.tier === 'ultimate') {
      head.box(side * 2, 5, -2, side * 3, 7, 1, '#F8FAFC')
    }
  }

  const arm = (side: number) => {
    const g = new VoxelGrid()
      .box(-1, -4, -1, 1, 1, 1, d.red)
      .box(-1, -6, 0, 1, -4, 2, d.stripe)
      .set(-1, -7, 3, '#FFFBEB')
      .set(1, -7, 3, '#FFFBEB')
    if (d.blade) {
      g.box(side, -5, 1, side, -3, 5, d.blade)
    }
    return g
  }

  const leg = () =>
    new VoxelGrid()
      .box(-1, -4, -1, 1, 0, 1, d.red)
      .box(-1, -7, -1, 1, -4, 2, d.redShade)
      .set(-1, -7, 3, '#FFFBEB')
      .set(1, -7, 3, '#FFFBEB')

  const tail = new VoxelGrid()
    .box(-1, 0, -4, 1, 1, 0, d.red)
    .box(-1, 1, -7, 1, 2, -4, d.stripe)
    .set(0, 2, -8, d.red)

  return createVoxelBipedRig(
    (body, add) => {
      const t = add(body, [0, 7.5, 0], torso)
      const h = add(t, [0, 8.6, 0.7], head)
      const jaw = add(h, [0, 0.5, 1.0], new VoxelGrid().box(-2, -1, 0, 2, 0, 4, d.belly))
      return {
        torso: t,
        head: h,
        jaw,
        arms: [add(t, [3.8, 6.4, 0.2], arm(1)), add(t, [-3.8, 6.4, 0.2], arm(-1))],
        legs: [add(body, [2.4, 7.5, 0], leg()), add(body, [-2.4, 7.5, 0], leg())],
        tail: add(t, [0, 1.5, -2.5], tail),
      }
    },
    {
      voxelSize: d.voxelSize,
      mouth: [0, 0.5, 8.6],
      chest: [0, 12.6, 10.0],
      grip: [0, 3.6, 9.2],
      special: createVoxelBipedProjectile({
        grid: new VoxelGrid()
          .box(-2, -2, -2, 2, 2, 2, d.colors[1])
          .box(-1, -1, 2, 1, 1, 4, d.colors[0])
          .set(0, 0, 5, d.colors[2]),
        size: d.voxelSize,
        colors: d.colors,
        joint: d.tier === 'ultimate' ? 'torso' : 'head',
        origins: [d.tier === 'ultimate' ? [0, 0.45, 0.58] : [0, 0.22, 0.54]],
        range: 0.94,
        spin: 3,
      }),
    }
  )
}

export const createGuilmonVoxelRig = () => createDinoCrimsonRig(GUILMON)
export const createGrowlmonVoxelRig = () => createDinoCrimsonRig(GROWLMON)
export const createWarGrowlmonVoxelRig = () => createDinoCrimsonRig(WAR_GROWLMON)

export function createGallantmonVoxelRig() {
  const size = 0.078
  const armor = '#F8FAFC'
  const silver = '#CBD5E1'
  const gold = '#F59E0B'
  const crimson = '#DC2626'
  const dark = '#0F172A'

  const torso = new VoxelGrid()
    .box(-3, 0, -2, 3, 8, 2, armor)
    .box(-4, 5, -2, 4, 8, 2, gold)
    .box(-2, 3, 3, 2, 6, 3, armor)
    .box(-1, 4, 4, 1, 5, 4, crimson)
    // Flowing crimson Royal Knight cape
    .box(-3, -2, -3, 3, 8, -3, crimson)

  const head = new VoxelGrid()
    .box(-2, 0, -2, 2, 5, 2, armor)
    .box(-3, 4, -2, 3, 6, 2, silver)
    .box(-2, 1, 2, 2, 2, 4, silver)
    // Plumed crimson crest
    .box(0, 6, -4, 0, 9, 1, crimson)
  for (const side of [-1, 1]) {
    head.set(side * 2, 3, 3, '#38BDF8').set(side, 3, 3, dark)
    head.box(side * 3, 5, 0, side * 4, 8, 1, gold)
  }

  const arm = (side: number) => {
    const g = new VoxelGrid().box(-1, -5, -1, 1, 1, 1, armor).box(-1, -6, 0, 1, -4, 2, gold)
    if (side === 1) {
      // Gram holy lance on right arm
      g.box(0, -6, 2, 0, -5, 9, gold).set(0, -6, 10, '#FFFFFF')
    } else {
      // Aegis Digital Hazard shield on left arm
      g.box(side * 2, -7, 0, side * 2, -2, 4, crimson).box(side * 3, -5, 1, side * 3, -4, 3, gold)
    }
    return g
  }

  const leg = () =>
    new VoxelGrid()
      .box(-1, -5, -1, 1, 0, 1, armor)
      .box(-1, -8, -1, 1, -5, 2, silver)
      .box(-1, -8, 2, 1, -7, 3, gold)

  return createVoxelBipedRig(
    (body, add) => {
      const t = add(body, [0, 8.5, 0], torso)
      const h = add(t, [0, 8.8, 0.3], head)
      const jaw = add(h, [0, 0.3, 0.8], new VoxelGrid().box(-1, 0, 0, 1, 0, 2, silver))
      return {
        torso: t,
        head: h,
        jaw,
        arms: [add(t, [4.2, 7.6, 0.2], arm(1)), add(t, [-4.2, 7.6, 0.2], arm(-1))],
        legs: [add(body, [2.3, 8.5, 0], leg()), add(body, [-2.3, 8.5, 0], leg())],
      }
    },
    {
      voxelSize: size,
      mouth: [0, 0.4, 8.2],
      chest: [0, 13.5, 9.8],
      grip: [0, 4.0, 9.2],
      special: createVoxelBipedProjectile({
        grid: new VoxelGrid()
          .box(-1, -1, -2, 1, 1, 4, '#38BDF8')
          .box(0, 0, 3, 0, 0, 7, '#FFFFFF')
          .box(-2, 0, 0, 2, 0, 1, gold),
        size,
        colors: ['#FFFFFF', '#67E8F9', '#2563EB'],
        joint: 'hand',
        origins: [[0, -0.4, 0.5]],
        range: 0.98,
        spin: 2,
      }),
    }
  )
}

export function createMegidramonVoxelRig() {
  const red = '#991B1B'
  const brightRed = '#DC2626'
  const black = '#0F172A'
  const gold = '#F59E0B'

  const hips = new VoxelGrid()
    .box(-3, -2, -4, 3, 3, 8, red)
    .box(-2, -3, -3, 2, -2, 7, black)
    .box(-3, 3, 2, 3, 5, 9, gold)

  const head = new VoxelGrid()
    .box(-3, -1, -3, 3, 4, 2, brightRed)
    .box(-2, 0, 2, 2, 3, 6, black)
    .box(0, 4, 4, 0, 7, 6, gold)
  for (const side of [-1, 1]) {
    head.box(side * 3, 1, 1, side * 3, 3, 3, black)
    head.set(side * 3, 2, 3, '#FACC15')
    head.box(side * 3, 4, -3, side * 4, 7, -1, black)
  }

  const clawFoot = () =>
    new VoxelGrid()
      .box(-1, -4, -1, 1, 1, 1, red)
      .box(-2, -7, -1, 2, -4, 2, black)
      .set(-1, -7, 3, gold)
      .set(1, -7, 3, gold)

  const demonWing = (side: number) => {
    const g = new VoxelGrid()
    for (let x = 0; x <= 11; x++) {
      const y = 2 + Math.floor(x * 0.68)
      g.box(side * x, y - 4, -Math.floor(x / 3), side * x, y, -Math.floor(x / 3), black)
      g.set(side * x, y, -Math.floor(x / 3), brightRed)
      g.set(side * x, y - 4, -Math.floor(x / 3), gold)
    }
    return g
  }

  return createVoxelWolfRig(
    0.077,
    ['#FFFBEB', '#F97316', '#DC2626'],
    (body, add) => {
      const hGrid = add(body, [0, 7.5, -4.8], hips)
      const headGroup = add(hGrid, [0, 5.2, 10.6], head)
      const jaw = add(headGroup, [0, -0.6, 1.3], new VoxelGrid().box(-2, -1, 0, 2, 0, 5, red))
      return {
        hips: hGrid,
        head: headGroup,
        jaw,
        frontGrip: [0, -5.0, 3.8],
        front: [add(hGrid, [3.0, 0, 8.2], clawFoot()), add(hGrid, [-3.0, 0, 8.2], clawFoot())],
        rear: [add(hGrid, [2.7, 0, -2.9], clawFoot()), add(hGrid, [-2.7, 0, -2.9], clawFoot())],
        tail: add(hGrid, [0, 1.5, -4.2], new VoxelGrid().box(-1, 0, -7, 1, 2, 0, black).set(0, 2, -8, gold)),
        wings: [add(hGrid, [3.2, 4.1, 4.2], demonWing(1)), add(hGrid, [-3.2, 4.1, 4.2], demonWing(-1))],
      }
    },
    {
      grid: new VoxelGrid().box(-2, -2, -2, 2, 2, 2, '#DC2626').box(-1, -1, 2, 1, 1, 4, '#FACC15'),
      anchor: [0, 6.2, 18.0],
      travel: 0.62,
    }
  )
}
