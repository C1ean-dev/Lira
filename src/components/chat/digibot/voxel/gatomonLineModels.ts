import { createRoundVoxelRig } from './koromonModel'
import { createVoxelBipedProjectile } from './voxelBipedProjectile'
import { createVoxelBipedRig } from './voxelBipedRig'
import { VoxelGrid } from './voxelBuilder'
import { createVoxelWolfRig } from './voxelWolfRig'

type EnergyColors = readonly [core: string, mid: string, edge: string]

export function createNyaromonVoxelRig() {
  const yellow = '#FDE047'
  const yellowShade = '#EAB308'
  const cream = '#FEF9C3'
  const red = '#DC2626'

  const body = new VoxelGrid()
    .box(-3, 0, -2, 3, 2, 2, yellowShade)
    .box(-4, 2, -2, 4, 6, 3, yellow)
    .box(-3, 6, -2, 3, 7, 2, cream)
    // Cute cat tail in the back with purple tip
    .box(-1, 2, -4, 1, 3, -3, yellowShade)
    .set(0, 4, -5, '#A855F7')
    .box(-1, 2, 2, 1, 2, 3, '#7F1D1D')
    .box(-2, 3, 3, 2, 3, 3, cream)

  for (const side of [-1, 1] as const) {
    body.clear(side * 4, 6, -2)
    body.box(side * 2, 4, 3, side * 3, 5, 3, '#0F172A')
    body.set(side * 2, 4, 3, red)
    body.set(side * 2, 5, 3, '#FFFFFF')
    body.set(side * 3, 4, 3, '#F87171')
  }

  const jaw = new VoxelGrid()
    .box(-1, 0, 1, 1, 0, 1, '#E11D48')
    .box(-1, 0, 0, 1, 0, 0, '#FB7185')

  const catEar = (side: 1 | -1) =>
    new VoxelGrid()
      .box(0, 0, -1, side, 2, 1, yellow)
      .box(side, 2, -1, side, 3, 0, yellowShade)
      .set(0, 1, 1, '#FDA4AF')

  return createRoundVoxelRig({
    body,
    jaw,
    ears: catEar,
    bubbleColors: ['#FFFFFF', '#FEF08A', '#F59E0B'],
    bubbleTravel: 7.5,
  })
}

export function createSalamonVoxelRig() {
  const cream = '#FEF3C7'
  const tan = '#FDE68A'
  const shade = '#D97706'
  const gold = '#FACC15'

  const hips = new VoxelGrid()
    .box(-2, -2, -3, 2, 2, 6, cream)
    .box(-2, -2, 5, 2, 3, 7, tan)
    // Golden Holy Ring around neck collar
    .box(-2, 1, 6, 2, 3, 7, gold)

  const head = new VoxelGrid()
    .box(-3, -1, -2, 3, 4, 2, cream)
    .box(-2, 0, 2, 2, 2, 4, cream)
    .set(0, 2, 5, '#0F172A')

  for (const side of [-1, 1]) {
    head.box(side * 2, 2, 2, side * 3, 3, 3, '#0F172A')
    head.set(side * 2, 2, 3, '#22C55E')
    head.set(side * 2, 3, 3, '#FFFFFF')
    // Long floppy puppy ears
    head.box(side * 3, -1, -2, side * 4, 3, 0, tan)
    head.box(side * 4, -3, -1, side * 4, 0, 1, shade)
  }

  const paw = () =>
    new VoxelGrid()
      .box(-1, -4, -1, 1, 1, 1, cream)
      .box(-1, -6, -1, 1, -4, 2, tan)
      .set(-1, -6, 3, '#FFFFFF')
      .set(1, -6, 3, '#FFFFFF')

  const howlRing = new VoxelGrid()
  for (let x = -2; x <= 2; x++) {
    howlRing.set(x, 2, 0, '#FDE047').set(x, -2, 0, '#FDE047')
    howlRing.set(-2, x, 0, '#FFFFFF').set(2, x, 0, '#FFFFFF')
  }

  return createVoxelWolfRig(
    0.09,
    ['#FFFFFF', '#FEF08A', '#F59E0B'],
    (body, add) => {
      const hGrid = add(body, [0, 6.5, -3.8], hips)
      const headGroup = add(hGrid, [0, 4.2, 8.2], head)
      const jaw = add(headGroup, [0, -0.5, 1.2], new VoxelGrid().box(-1, -1, 0, 1, 0, 3, cream))
      return {
        hips: hGrid,
        head: headGroup,
        jaw,
        frontGrip: [0, -4.4, 3.2],
        front: [add(hGrid, [2.2, 0, 6.4], paw()), add(hGrid, [-2.2, 0, 6.4], paw())],
        rear: [add(hGrid, [2.0, 0, -2.2], paw()), add(hGrid, [-2.0, 0, -2.2], paw())],
        tail: add(hGrid, [0, 1.2, -3.2], new VoxelGrid().box(0, 0, -3, 0, 2, 0, cream).set(0, 3, -3, tan)),
      }
    },
    { grid: howlRing, anchor: [0, 5.2, 15.2], travel: 0.58 }
  )
}

export function createGatomonVoxelRig() {
  const size = 0.092
  const white = '#F8FAFC'
  const shade = '#E2E8F0'
  const glove = '#FACC15'
  const stripe = '#B45309'
  const purple = '#9333EA'

  const torso = new VoxelGrid()
    .box(-2, 0, -2, 2, 5, 2, white)
    .box(-2, 1, 2, 2, 4, 2, shade)

  const head = new VoxelGrid()
    .box(-3, 0, -2, 3, 4, 2, white)
    .box(-2, 4, -2, 2, 5, 2, white)
    .set(0, 1, 3, '#FB7185')
  for (const side of [-1, 1]) {
    head.box(side * 2, 2, 2, side * 3, 3, 3, '#0F172A')
    head.set(side * 2, 2, 3, '#38BDF8')
    head.set(side * 2, 3, 3, '#FFFFFF')
    // Pointed cat ears with pink insides
    head.box(side * 2, 5, -1, side * 3, 7, 0, white)
    head.set(side * 2, 6, 0, '#FDA4AF')
  }

  const tigerArm = (side: number) =>
    new VoxelGrid()
      .box(0, -3, -1, side, 0, 1, white)
      // Oversized golden-yellow tiger-striped paw gloves!
      .box(-1, -6, -1, 1, -3, 2, glove)
      .set(0, -4, 2, stripe)
      .set(-1, -6, 3, '#FFFFFF')
      .set(1, -6, 3, '#FFFFFF')

  const leg = () =>
    new VoxelGrid()
      .box(-1, -3, -1, 1, 0, 1, white)
      .box(-1, -4, -1, 1, -3, 2, shade)

  const ringTail = new VoxelGrid()
    .box(0, 0, -4, 0, 1, 0, white)
    .box(0, 1, -7, 0, 3, -4, purple)
    .set(0, 3, -8, '#FFFFFF')
    // Golden Holy Ring worn around tail
    .box(-1, 2, -6, 1, 3, -5, glove)

  return createVoxelBipedRig(
    (body, add) => {
      const t = add(body, [0, 4.5, 0], torso)
      const h = add(t, [0, 5.8, 0.2], head)
      const jaw = add(h, [0, 0.3, 0.8], new VoxelGrid().box(-1, 0, 0, 1, 0, 2, white))
      return {
        torso: t,
        head: h,
        jaw,
        arms: [add(t, [2.8, 4.4, 0.2], tigerArm(1)), add(t, [-2.8, 4.4, 0.2], tigerArm(-1))],
        legs: [add(body, [1.8, 4.5, 0], leg()), add(body, [-1.8, 4.5, 0], leg())],
        tail: add(t, [0, 1.0, -2.0], ringTail),
      }
    },
    {
      voxelSize: size,
      mouth: [0, 0.4, 7.6],
      chest: [0, 8.8, 8.6],
      grip: [0, 3.0, 7.6],
      special: createVoxelBipedProjectile({
        grid: new VoxelGrid()
          .box(-2, -1, 0, 2, 1, 2, '#FEF08A')
          .set(-2, 2, 2, '#FFFFFF')
          .set(0, 2, 2, '#FFFFFF')
          .set(2, 2, 2, '#FFFFFF'),
        size,
        colors: ['#FFFFFF', '#FDE047', '#EAB308'],
        joint: 'hand',
        origins: [[0, -0.35, 0.35]],
        range: 0.88,
        spin: 4,
      }),
    }
  )
}

interface CelestialOrDemonDesign {
  role: 'angewomon' | 'ophanimon' | 'ladydevimon' | 'lilithmon'
  voxelSize: number
  skin: string
  suit: string
  trim: string
  accent: string
  hair: string
  wingMain: string
  wingTip: string
  eye: string
  energy: EnergyColors
  wingTiers: number
}

const ANGEWOMON: CelestialOrDemonDesign = {
  role: 'angewomon',
  voxelSize: 0.08,
  skin: '#FFE4C4',
  suit: '#F8FAFC',
  trim: '#EC4899',
  accent: '#FACC15',
  hair: '#FDE047',
  wingMain: '#FFFFFF',
  wingTip: '#CBD5E1',
  eye: '#38BDF8',
  energy: ['#FFF1F2', '#F9A8D4', '#F59E0B'],
  wingTiers: 2,
}

const OPHANIMON: CelestialOrDemonDesign = {
  role: 'ophanimon',
  voxelSize: 0.078,
  skin: '#FFE4C4',
  suit: '#10B981',
  trim: '#F59E0B',
  accent: '#FDE047',
  hair: '#FACC15',
  wingMain: '#FDE047',
  wingTip: '#FFFFFF',
  eye: '#38BDF8',
  energy: ['#FFFFFF', '#6EE7B7', '#10B981'],
  wingTiers: 2,
}

const LADY_DEVIMON: CelestialOrDemonDesign = {
  role: 'ladydevimon',
  voxelSize: 0.08,
  skin: '#E2E8F0',
  suit: '#1E1B4B',
  trim: '#DC2626',
  accent: '#9333EA',
  hair: '#CBD5E1',
  wingMain: '#312E81',
  wingTip: '#7E22CE',
  eye: '#EF4444',
  energy: ['#FDF4FF', '#C084FC', '#7E22CE'],
  wingTiers: 1,
}

const LILITHMON: CelestialOrDemonDesign = {
  role: 'lilithmon',
  voxelSize: 0.078,
  skin: '#F1F5F9',
  suit: '#581C87',
  trim: '#F59E0B',
  accent: '#EC4899',
  hair: '#1E1B4B',
  wingMain: '#3B0764',
  wingTip: '#DB2777',
  eye: '#FACC15',
  energy: ['#FFF1F2', '#E879F9', '#9333EA'],
  wingTiers: 2,
}

function createCelestialFighterRig(d: CelestialOrDemonDesign) {
  const isEvil = d.role === 'ladydevimon' || d.role === 'lilithmon'

  const torso = new VoxelGrid()
    .box(-2, 0, -2, 2, 8, 2, d.suit)
    .box(-3, 5, -2, 3, 8, 2, d.trim)
    .box(-1, 3, 2, 1, 7, 3, d.accent)
  if (d.role === 'angewomon') {
    torso.box(-3, 0, -2, 3, 1, 2, d.trim)
  } else if (d.role === 'ophanimon') {
    torso.box(-3, 4, -2, 3, 8, 2, d.trim).set(0, 6, 3, '#10B981')
  } else if (d.role === 'lilithmon') {
    torso.box(-3, -2, -2, 3, 1, 2, '#991B1B').box(-1, 4, 3, 1, 5, 3, '#FDE047')
  }

  const head = new VoxelGrid()
    .box(-2, 0, -2, 2, 4, 2, d.skin)
    // Helmet / gothic mask placed at y=4..6 so eyes at y=2..3 remain clearly visible
    .box(-3, 4, -2, 3, 6, 2, d.role === 'ladydevimon' ? '#0F172A' : d.trim)
    .box(-1, 5, 2, 1, 6, 3, d.accent)
  for (const side of [-1, 1]) {
    head.set(side * 2, 2, 2, '#0F172A').set(side * 2, 3, 2, d.eye)
    head.box(side * 3, 1, -2, side * 3, 4, 0, d.hair)
    if (d.role === 'angewomon' || d.role === 'ophanimon') {
      head.box(side * 3, 5, -2, side * 4, 7, 0, '#FFFFFF')
    } else if (d.role === 'lilithmon') {
      head.box(side * 3, 5, -1, side * 4, 8, 0, '#FACC15')
    }
  }

  const arm = (side: number) => {
    const g = new VoxelGrid().box(0, -6, -1, side, 0, 1, d.suit)
    if (d.role === 'ophanimon' && side === 1) {
      g.box(0, -7, -2, 0, -5, 8, '#FACC15').set(0, -6, 9, '#FFFFFF')
    } else if (d.role === 'ladydevimon' && side === -1) {
      g.box(0, -8, 0, side, -5, 3, '#DC2626').set(0, -9, 4, '#FFFFFF')
    } else if (d.role === 'lilithmon' && side === 1) {
      g.box(0, -7, 0, side, -5, 4, '#FACC15').set(0, -7, 5, '#FFFFFF')
    }
    return g
  }

  const leg = () =>
    new VoxelGrid()
      .box(-1, -5, -1, 1, 0, 1, isEvil ? d.suit : d.skin)
      .box(-1, -8, -1, 1, -5, 2, d.trim)

  const wing = (side: number) => {
    const g = new VoxelGrid()
    for (let tier = 0; tier < d.wingTiers; tier++) {
      const span = 11 - tier * 2
      for (let x = 0; x <= span; x++) {
        const y = Math.floor(x * (0.68 - tier * 0.28)) - tier * 4
        const z = -Math.floor(x / 4) - tier
        const bottom = y - Math.min(x + 2, 5)
        g.box(side * x, bottom, z, side * x, y, z, d.wingMain)
        g.set(side * x, bottom, z, d.wingTip)
        if (isEvil) g.set(side * x, y, z, '#1E1B4B')
      }
    }
    return g
  }

  return createVoxelBipedRig(
    (body, add) => {
      const t = add(body, [0, 8.5, 0], torso)
      const h = add(t, [0, 8.8, 0.2], head)
      const jaw = add(h, [0, 0.3, 0.8], new VoxelGrid().box(-1, 0, 0, 1, 0, 2, d.skin))
      return {
        torso: t,
        head: h,
        jaw,
        arms: [add(t, [3.2, 7.6, 0.2], arm(1)), add(t, [-3.2, 7.6, 0.2], arm(-1))],
        legs: [add(body, [2.1, 8.5, 0], leg()), add(body, [-2.1, 8.5, 0], leg())],
        wings: [add(t, [2.2, 7.2, -2.5], wing(1)), add(t, [-2.2, 7.2, -2.5], wing(-1))],
      }
    },
    {
      voxelSize: d.voxelSize,
      mouth: [0, 0.4, 7.8],
      chest: [0, 13.5, 9.6],
      grip: [0, 4.0, 8.6],
      special: createVoxelBipedProjectile({
        grid: new VoxelGrid()
          .box(0, 0, -3, 0, 0, 4, d.energy[0])
          .box(-2, -1, 0, 2, 1, 2, d.energy[1])
          .set(0, 0, 5, d.energy[2]),
        size: d.voxelSize,
        colors: d.energy,
        joint: 'torso',
        origins: [[0, 0.5, 0.56]],
        range: 0.96,
        spin: isEvil ? 5 : 2,
      }),
    }
  )
}

export const createAngewomonVoxelRig = () => createCelestialFighterRig(ANGEWOMON)
export const createOphanimonVoxelRig = () => createCelestialFighterRig(OPHANIMON)
export const createLadyDevimonVoxelRig = () => createCelestialFighterRig(LADY_DEVIMON)
export const createLilithmonVoxelRig = () => createCelestialFighterRig(LILITHMON)

export function createMagnadramonVoxelRig() {
  const pink = '#F472B6'
  const cream = '#FEF3C7'
  const shade = '#DB2777'
  const gold = '#FACC15'

  const hips = new VoxelGrid()
    .box(-3, -2, -4, 3, 3, 8, pink)
    .box(-2, -3, -3, 2, -2, 7, cream)
    // Flowing cream lion mane
    .box(-4, 0, 5, 4, 5, 10, cream)
    .box(-2, 5, 6, 2, 6, 9, '#FFFBEB')

  const head = new VoxelGrid()
    .box(-3, -1, -3, 3, 4, 2, pink)
    .box(-2, 0, 2, 2, 3, 6, pink)
    .set(0, 2, 6, '#FFFFFF')
    .box(-2, 4, -2, 2, 5, 3, cream)
  for (const side of [-1, 1]) {
    head.box(side * 3, 1, 1, side * 3, 3, 3, '#0F172A')
    head.set(side * 3, 2, 3, '#38BDF8')
    head.set(side * 3, 3, 3, '#FFFFFF')
    // Twin golden dragon antlers/horns
    head.box(side * 2, 5, -2, side * 3, 8, -1, gold)
  }

  const paw = () =>
    new VoxelGrid()
      .box(-1, -4, -1, 1, 1, 1, pink)
      .box(-2, -7, -1, 2, -4, 2, cream)
      .set(-1, -7, 3, '#FFFBEB')
      .set(1, -7, 3, '#FFFBEB')

  const featherWing = (side: number) => {
    const g = new VoxelGrid()
    for (let x = 0; x <= 11; x++) {
      const y = 2 + Math.floor(x * 0.65)
      g.box(side * x, y - 4, -Math.floor(x / 3), side * x, y, -Math.floor(x / 3), cream)
      g.set(side * x, y, -Math.floor(x / 3), gold)
      g.set(side * x, y - 4, -Math.floor(x / 3), shade)
    }
    return g
  }

  return createVoxelWolfRig(
    0.077,
    ['#FFFFFF', '#F9A8D4', '#EC4899'],
    (body, add) => {
      const hGrid = add(body, [0, 7.5, -4.8], hips)
      const headGroup = add(hGrid, [0, 5.2, 10.6], head)
      const jaw = add(headGroup, [0, -0.6, 1.3], new VoxelGrid().box(-2, -1, 0, 2, 0, 5, cream))
      return {
        hips: hGrid,
        head: headGroup,
        jaw,
        frontGrip: [0, -5.0, 3.8],
        front: [add(hGrid, [3.0, 0, 8.2], paw()), add(hGrid, [-3.0, 0, 8.2], paw())],
        rear: [add(hGrid, [2.7, 0, -2.9], paw()), add(hGrid, [-2.7, 0, -2.9], paw())],
        tail: add(hGrid, [0, 1.5, -4.2], new VoxelGrid().box(-1, 0, -7, 1, 2, 0, pink).set(0, 2, -8, cream)),
        wings: [add(hGrid, [3.2, 4.1, 4.2], featherWing(1)), add(hGrid, [-3.2, 4.1, 4.2], featherWing(-1))],
      }
    },
    {
      grid: new VoxelGrid()
        .box(-2, -2, -2, 2, 2, 2, '#F9A8D4')
        .box(0, 0, 1, 0, 0, 4, '#FFFFFF')
        .set(0, 2, 2, gold),
      anchor: [0, 6.2, 18.0],
      travel: 0.62,
    }
  )
}
