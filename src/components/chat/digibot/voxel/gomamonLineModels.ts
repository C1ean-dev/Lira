import { createRoundVoxelRig } from './koromonModel'
import { createVoxelBipedProjectile } from './voxelBipedProjectile'
import { createVoxelBipedRig } from './voxelBipedRig'
import { VoxelGrid } from './voxelBuilder'
import { createVoxelWolfRig } from './voxelWolfRig'

export function createBukamonVoxelRig() {
  const cream = '#FEF3C7'
  const tan = '#FDE68A'
  const red = '#EF4444'

  const body = new VoxelGrid()
    .box(-3, 0, -3, 3, 2, 3, tan)
    .box(-4, 2, -2, 4, 6, 3, cream)
    .box(-3, 6, -2, 3, 7, 2, cream)
    // Bright red mohawk crest fin
    .box(0, 7, -3, 0, 9, 1, red)
    .set(0, 9, -2, '#F87171')
    .box(-1, 2, 2, 1, 2, 3, '#7F1D1D')
    .box(-2, 3, 3, 2, 3, 3, cream)

  for (const side of [-1, 1] as const) {
    body.clear(side * 4, 6, -2)
    body.box(side * 2, 4, 3, side * 2, 5, 3, '#0F172A')
    body.set(side * 2, 5, 3, '#FFFFFF')
    body.box(side * 3, 0, 0, side * 5, 1, 2, tan)
  }

  const jaw = new VoxelGrid()
    .box(-1, 0, 1, 1, 0, 1, '#E11D48')
    .box(-1, 0, 0, 1, 0, 0, '#FB7185')

  const flipperEar = (side: 1 | -1) =>
    new VoxelGrid()
      .box(0, -1, -1, side, 0, 1, tan)
      .box(side, -3, -1, side * 2, -1, 1, cream)

  return createRoundVoxelRig({
    body,
    jaw,
    ears: flipperEar,
    bubbleColors: ['#FFFFFF', '#BAE6FD', '#38BDF8'],
    bubbleTravel: 7.5,
  })
}

export function createGomamonVoxelRig() {
  const white = '#F8FAFC'
  const shadow = '#CBD5E1'
  const purple = '#A855F7'
  const mohawk = '#F97316'
  const eye = '#22C55E'

  const hips = new VoxelGrid()
    .box(-3, -2, -3, 3, 3, 8, white)
    .box(-2, -3, -2, 2, -2, 7, shadow)
    .box(-3, 3, -1, 3, 4, 6, white)
  for (const z of [0, 4]) {
    hips.set(-3, 2, z, purple).set(3, 2, z, purple)
  }

  const head = new VoxelGrid()
    .box(-3, -1, -3, 3, 4, 2, white)
    .box(-2, 0, 3, 2, 3, 5, white)
    .set(0, 2, 6, '#1E293B')
    // Bright orange-red head mohawk
    .box(0, 4, -3, 0, 6, 1, mohawk)
    .set(0, 7, -2, '#FB7185')

  for (const side of [-1, 1]) {
    head.box(side * 3, 1, 1, side * 3, 3, 3, '#0F172A')
    head.set(side * 3, 2, 3, eye)
    head.set(side * 3, 3, 3, '#FFFFFF')
    head.box(side * 3, 2, -2, side * 4, 3, -1, purple)
    head.box(side * 3, 0, -2, side * 4, 2, 0, white)
  }

  const flipper = () =>
    new VoxelGrid()
      .box(-1, -4, -1, 1, 1, 1, white)
      .box(-2, -6, -1, 2, -4, 2, shadow)
      .set(-1, -6, 3, '#94A3B8')
      .set(1, -6, 3, '#94A3B8')

  const tailFin = new VoxelGrid()
    .box(-1, 0, -4, 1, 1, 0, white)
    .box(-2, 0, -7, 2, 1, -4, purple)

  const fishWave = new VoxelGrid()
    .box(-3, -1, -1, 3, 1, 2, '#38BDF8')
    .box(-1, 0, 2, 1, 1, 4, '#E0F2FE')
    .set(-3, 1, 1, '#FACC15')
    .set(3, -1, 1, '#F472B6')

  return createVoxelWolfRig(
    0.088,
    ['#FFFFFF', '#7DD3FC', '#0284C7'],
    (body, add) => {
      const hGrid = add(body, [0, 6.5, -4.4], hips)
      const headGroup = add(hGrid, [0, 4.4, 9.6], head)
      const jaw = add(headGroup, [0, -0.6, 1.3], new VoxelGrid().box(-1, -1, 0, 1, 0, 4, white).set(0, 0, 2, '#FB7185'))
      return {
        hips: hGrid,
        head: headGroup,
        jaw,
        frontGrip: [0, -4.5, 3.6],
        front: [add(hGrid, [2.8, 0, 7.6], flipper()), add(hGrid, [-2.8, 0, 7.6], flipper())],
        rear: [add(hGrid, [2.6, 0, -2.5], flipper()), add(hGrid, [-2.6, 0, -2.5], flipper())],
        tail: add(hGrid, [0, 1.4, -3.5], tailFin),
      }
    },
    { grid: fishWave, anchor: [0, 5.4, 17.0], travel: 0.6 }
  )
}

export function createIkkakumonVoxelRig() {
  const fur = '#F1F5F9'
  const shade = '#94A3B8'
  const mane = '#EA580C'
  const horn = '#1E293B'
  const hornTip = '#E2E8F0'

  const hips = new VoxelGrid()
    .box(-4, -2, -4, 4, 4, 8, fur)
    .box(-3, -3, -3, 3, -2, 7, shade)
    // Fiery orange dorsal fur along shoulders & neck
    .box(-3, 4, 2, 3, 6, 8, mane)
    .box(-2, 6, 4, 2, 7, 7, '#FB923C')

  const head = new VoxelGrid()
    .box(-3, -1, -3, 3, 4, 3, fur)
    .box(-2, 0, 3, 2, 3, 6, fur)
    // Narwhal black-and-white Harpoon Horn
    .box(0, 4, 3, 0, 8, 6, horn)
    .set(0, 9, 7, hornTip)

  for (const side of [-1, 1]) {
    head.box(side * 3, 2, 2, side * 3, 3, 3, '#0F172A')
    head.set(side * 3, 3, 3, '#38BDF8')
    // Ivory walrus tusks
    head.box(side * 2, -2, 5, side * 2, 0, 6, '#FFFBEB')
  }

  const paw = () =>
    new VoxelGrid()
      .box(-2, -4, -1, 2, 1, 1, fur)
      .box(-2, -7, -1, 2, -4, 2, shade)
      .set(-1, -7, 3, hornTip)
      .set(1, -7, 3, hornTip)

  const torpedo = new VoxelGrid()
    .box(-1, -1, -2, 1, 1, 3, horn)
    .box(0, 0, 3, 0, 0, 6, '#FFFFFF')
    .box(-2, 0, -3, 2, 0, -2, '#38BDF8')

  return createVoxelWolfRig(
    0.08,
    ['#FFFFFF', '#93C5FD', '#1D4ED8'],
    (body, add) => {
      const hGrid = add(body, [0, 7.5, -4.6], hips)
      const headGroup = add(hGrid, [0, 5.2, 10.2], head)
      const jaw = add(headGroup, [0, -0.6, 1.3], new VoxelGrid().box(-2, -1, 0, 2, 0, 5, shade).set(0, 0, 3, '#991B1B'))
      return {
        hips: hGrid,
        head: headGroup,
        jaw,
        frontGrip: [0, -5.0, 3.8],
        front: [add(hGrid, [3.1, 0, 7.8], paw()), add(hGrid, [-3.1, 0, 7.8], paw())],
        rear: [add(hGrid, [2.8, 0, -2.8], paw()), add(hGrid, [-2.8, 0, -2.8], paw())],
        tail: add(hGrid, [0, 1.6, -4.0], new VoxelGrid().box(-1, 0, -4, 1, 1, 0, fur)),
      }
    },
    { grid: torpedo, anchor: [0, 7.2, 17.5], travel: 0.65 }
  )
}

export function createZudomonVoxelRig() {
  const size = 0.079
  const fur = '#93C5FD'
  const skin = '#60A5FA'
  const belly = '#EFF6FF'
  const shell = '#15803D'
  const shellRim = '#FACC15'
  const mane = '#EA580C'
  const hammer = '#B45309'

  const torso = new VoxelGrid()
    .box(-4, 0, -2, 4, 8, 2, skin)
    .box(-3, 1, 2, 3, 7, 3, belly)
    // Heavy spiked green turtle shell on back
    .box(-4, 0, -4, 4, 9, -2, shell)
    .box(-3, 2, -5, 3, 7, -4, shellRim)
    .box(-3, 7, -1, 3, 9, 2, mane)

  const head = new VoxelGrid()
    .box(-3, 0, -2, 3, 5, 2, skin)
    .box(-2, 1, 2, 2, 3, 5, fur)
    // Center unicorn horn + wild orange hair mane
    .box(0, 5, 3, 0, 8, 4, '#1E293B')
    .box(-3, 4, -3, 3, 7, 1, mane)
  for (const side of [-1, 1]) {
    head.box(side * 2, 2, 2, side * 2, 3, 3, '#0F172A').set(side * 2, 3, 3, '#FACC15')
    head.box(side * 2, 0, 4, side * 2, 1, 5, '#FFFBEB')
  }

  const arm = (side: number) => {
    const g = new VoxelGrid()
      .box(-1, -5, -1, 1, 1, 1, skin)
      .box(-1, -6, 0, 1, -5, 2, belly)
    if (side === 1) {
      // Thor's Hammer held forward in right hand
      g.box(0, -6, 2, 0, -5, 7, hammer)
      g.box(-2, -7, 6, 2, -4, 9, '#64748B')
      g.set(0, -4, 8, '#38BDF8')
    }
    return g
  }

  const leg = () =>
    new VoxelGrid()
      .box(-1, -4, -1, 1, 0, 1, skin)
      .box(-1, -7, -1, 1, -4, 2, fur)
      .set(-1, -7, 3, '#FFFBEB')
      .set(1, -7, 3, '#FFFBEB')

  return createVoxelBipedRig(
    (body, add) => {
      const t = add(body, [0, 7.5, 0], torso)
      const h = add(t, [0, 9.6, 0.7], head)
      const jaw = add(h, [0, 0.4, 1.2], new VoxelGrid().box(-2, -1, 0, 2, 0, 4, belly))
      return {
        torso: t,
        head: h,
        jaw,
        arms: [add(t, [4.6, 7.2, 0.2], arm(1)), add(t, [-4.6, 7.2, 0.2], arm(-1))],
        legs: [add(body, [2.7, 7.5, 0], leg()), add(body, [-2.7, 7.5, 0], leg())],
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
  const size = 0.076
  const fur = '#F8FAFC'
  const furShade = '#CBD5E1'
  const armor = '#DC2626'
  const gold = '#F59E0B'
  const steel = '#64748B'

  const torso = new VoxelGrid()
    .box(-4, 0, -2, 4, 8, 2, fur)
    .box(-3, 1, 2, 3, 7, 3, furShade)
    .box(-4, 6, -2, 4, 9, 2, armor)
    .box(-2, 4, 3, 2, 6, 3, gold)
    .set(0, 5, 4, '#38BDF8')

  const head = new VoxelGrid()
    .box(-3, 0, -2, 3, 5, 2, fur)
    // Horned Viking helm
    .box(-3, 3, -3, 3, 6, 3, gold)
    .box(-1, 5, 2, 1, 6, 3, armor)
    .box(-2, 0, 2, 2, 3, 4, furShade)
  for (const side of [-1, 1]) {
    head.box(side * 3, 4, 0, side * 5, 7, 1, '#FFFBEB')
    head.box(side * 2, 2, 3, side * 2, 3, 3, '#0F172A').set(side * 2, 3, 3, '#38BDF8')
  }

  const arm = (side: number) =>
    new VoxelGrid()
      .box(-1, -5, -1, 1, 1, 1, fur)
      .box(side, 0, -1, side * 2, 2, 2, armor)
      // Heavy morningstar Mjolnir sphere attached at wrist
      .box(-1, -8, 1, 1, -5, 4, steel)
      .set(0, -6, 5, '#FFFFFF')
      .set(side * 2, -6, 2, '#FFFFFF')

  const leg = () =>
    new VoxelGrid()
      .box(-1, -5, -1, 1, 0, 1, furShade)
      .box(-1, -7, -1, 1, -5, 2, steel)
      .box(-1, -7, 2, 1, -6, 3, gold)

  return createVoxelBipedRig(
    (body, add) => {
      const t = add(body, [0, 7.5, 0], torso)
      const h = add(t, [0, 9.6, 0.5], head)
      const jaw = add(h, [0, 0.4, 1.0], new VoxelGrid().box(-2, -1, 0, 2, 0, 3, fur))
      return {
        torso: t,
        head: h,
        jaw,
        arms: [add(t, [4.6, 7.4, 0.2], arm(1)), add(t, [-4.6, 7.4, 0.2], arm(-1))],
        legs: [add(body, [2.7, 7.5, 0], leg()), add(body, [-2.7, 7.5, 0], leg())],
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
