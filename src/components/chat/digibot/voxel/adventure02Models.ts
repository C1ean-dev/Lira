import { createVoxelBipedProjectile } from './voxelBipedProjectile'
import { createVoxelBipedRig } from './voxelBipedRig'
import { VoxelGrid } from './voxelBuilder'
import { createVoxelWolfRig } from './voxelWolfRig'

export function createWormmonVoxelRig() {
  const green = '#22C55E'
  const lime = '#4ADE80'
  const darkGreen = '#15803D'
  const white = '#F8FAFC'
  const purple = '#9333EA'

  const hips = new VoxelGrid()
    .box(-2, -2, -3, 2, 2, 7, green)
    .box(-2, -3, -2, 2, -2, 6, white)
    .box(-2, 2, -2, 2, 3, 6, lime)
    .box(-2, 1, 5, 2, 3, 7, darkGreen)

  const head = new VoxelGrid()
    .box(-3, -1, -2, 3, 4, 2, green)
    .box(-2, 0, 2, 2, 2, 4, lime)
    .set(0, 1, 4, darkGreen)
    .box(-1, 3, 3, 1, 4, 4, purple)
  for (const side of [-1, 1]) {
    head.box(side * 2, 2, 2, side * 3, 3, 3, '#0F172A')
    head.set(side * 2, 2, 3, '#FACC15')
    head.set(side * 2, 3, 3, '#FFFFFF')
    head.box(side * 2, 4, 0, side * 2, 7, 1, purple)
  }

  const stub = () =>
    new VoxelGrid()
      .box(-1, -4, -1, 1, 1, 1, green)
      .box(-1, -5, -1, 1, -4, 1, darkGreen)

  const stickyNet = new VoxelGrid()
    .box(-2, 0, -1, 2, 0, 2, '#FFFFFF')
    .box(0, -2, -1, 0, 2, 2, '#FFFFFF')
    .box(-1, -1, 0, 1, 1, 1, '#CBD5E1')

  return createVoxelWolfRig(
    0.09,
    ['#FFFFFF', '#E2E8F0', '#94A3B8'],
    (body, add) => {
      const hGrid = add(body, [0, 5.5, -4.0], hips)
      const headGroup = add(hGrid, [0, 4.0, 8.5], head)
      const jaw = add(headGroup, [0, -0.5, 1.1], new VoxelGrid().box(-1, -1, 0, 1, 0, 3, white))
      return {
        hips: hGrid,
        head: headGroup,
        jaw,
        frontGrip: [0, -4.0, 3.2],
        front: [add(hGrid, [2.1, 0, 6.5], stub()), add(hGrid, [-2.1, 0, 6.5], stub())],
        rear: [add(hGrid, [2.0, 0, -2.4], stub()), add(hGrid, [-2.0, 0, -2.4], stub())],
        tail: add(hGrid, [0, 0.8, -3.5], new VoxelGrid().box(-1, 0, -4, 1, 1, 0, green).set(0, 1, -5, lime)),
      }
    },
    { grid: stickyNet, anchor: [0, 4.8, 15.6], travel: 0.6 }
  )
}

export function createStingmonVoxelRig() {
  const size = 0.082
  const emerald = '#16A34A'
  const dark = '#1E293B'
  const shade = '#14532D'
  const red = '#DC2626'
  const wing = '#BAE6FD'

  const torso = new VoxelGrid()
    .box(-2, 0, -2, 2, 8, 2, emerald)
    .box(-3, 4, -2, 3, 8, 2, dark)
    .box(-2, 5, 2, 2, 7, 3, dark)
    .set(0, 6, 4, red)

  const head = new VoxelGrid()
    .box(-2, 0, -2, 2, 5, 2, emerald)
    .box(-2, 4, -2, 2, 6, 3, dark)
    .box(0, 6, 1, 0, 8, 2, emerald)
  for (const side of [-1, 1]) {
    head.box(side * 2, 2, 2, side * 2, 3, 3, red)
    head.set(side * 2, 3, 3, '#FFFFFF')
    head.box(side * 2, 5, -2, side * 3, 7, 0, shade)
  }

  const arm = (side: number) => {
    const g = new VoxelGrid().box(0, -6, -1, side, 0, 1, emerald).box(0, -6, 0, side, -4, 2, dark)
    if (side === 1) {
      g.box(0, -6, 2, 0, -5, 6, red).set(0, -5, 7, '#FFFFFF')
    }
    return g
  }

  const leg = () => new VoxelGrid().box(-1, -5, -1, 1, 0, 1, dark).box(-1, -8, -1, 1, -5, 2, shade)

  const bugWing = (side: number) => {
    const g = new VoxelGrid()
    for (let x = 0; x <= 7; x++) {
      const y = Math.floor(x * 0.5)
      g.box(side * x, y - 2, -1, side * x, y, 0, wing)
    }
    return g
  }

  return createVoxelBipedRig(
    (body, add) => {
      const t = add(body, [0, 8.5, 0], torso)
      const h = add(t, [0, 8.8, 0.3], head)
      const jaw = add(h, [0, 0.3, 0.8], new VoxelGrid().box(-1, 0, 0, 1, 0, 2, dark))
      return {
        torso: t,
        head: h,
        jaw,
        arms: [add(t, [3.2, 7.6, 0.2], arm(1)), add(t, [-3.2, 7.6, 0.2], arm(-1))],
        legs: [add(body, [2.1, 8.5, 0], leg()), add(body, [-2.1, 8.5, 0], leg())],
        wings: [add(t, [2.2, 7.0, -2.5], bugWing(1)), add(t, [-2.2, 7.0, -2.5], bugWing(-1))],
      }
    },
    {
      voxelSize: size,
      mouth: [0, 0.4, 7.8],
      chest: [0, 13.0, 9.4],
      grip: [0, 4.0, 8.6],
      special: createVoxelBipedProjectile({
        grid: new VoxelGrid().box(0, 0, -3, 0, 0, 5, '#4ADE80').set(0, 0, 6, '#FFFFFF'),
        size,
        colors: ['#FFFFFF', '#86EFAC', '#16A34A'],
        joint: 'hand',
        origins: [[0, -0.4, 0.48]],
        range: 0.96,
        spin: 2,
      }),
    }
  )
}

export function createHawkmonVoxelRig() {
  const size = 0.092
  const crimson = '#DC2626'
  const white = '#F8FAFC'
  const gold = '#FACC15'
  const belt = '#0F172A'

  const torso = new VoxelGrid()
    .box(-2, 0, -2, 2, 5, 2, crimson)
    .box(-2, 1, 2, 2, 4, 3, white)
    .box(-2, 1, 2, 2, 2, 3, belt)

  const head = new VoxelGrid()
    .box(-3, 0, -2, 3, 4, 2, crimson)
    .box(-1, 1, 3, 1, 2, 5, gold)
    .set(0, 1, 6, '#EAB308')
    // Headband with single tall crimson/gold feather
    .box(-3, 4, -2, 3, 5, 2, belt)
    .box(0, 5, -1, 0, 8, 0, crimson)
    .set(0, 8, -1, gold)
  for (const side of [-1, 1]) {
    head.box(side * 2, 2, 2, side * 3, 3, 3, '#0F172A')
    head.set(side * 2, 2, 3, '#38BDF8')
    head.set(side * 2, 3, 3, white)
  }

  const wingArm = (side: number) =>
    new VoxelGrid()
      .box(0, -3, -1, side * 2, 0, 1, crimson)
      .box(side, -5, -1, side * 2, -3, 1, white)

  const talon = () =>
    new VoxelGrid()
      .box(-1, -3, -1, 1, 0, 1, gold)
      .box(-1, -4, -1, 1, -3, 2, gold)
      .set(-1, -4, 3, white)
      .set(1, -4, 3, white)

  return createVoxelBipedRig(
    (body, add) => {
      const t = add(body, [0, 4.5, 0], torso)
      const h = add(t, [0, 6.0, 0.3], head)
      const jaw = add(h, [0, 0.4, 1.1], new VoxelGrid().box(-1, 0, 0, 1, 0, 3, gold))
      return {
        torso: t,
        head: h,
        jaw,
        arms: [add(t, [2.8, 4.2, 0.2], wingArm(1)), add(t, [-2.8, 4.2, 0.2], wingArm(-1))],
        legs: [add(body, [1.8, 4.5, 0], talon()), add(body, [-1.8, 4.5, 0], talon())],
        tail: add(t, [0, 1.0, -2.0], new VoxelGrid().box(-1, 0, -4, 1, 1, 0, white)),
      }
    },
    {
      voxelSize: size,
      mouth: [0, 0.4, 7.8],
      chest: [0, 9.0, 8.8],
      grip: [0, 3.0, 7.6],
      special: createVoxelBipedProjectile({
        grid: new VoxelGrid().box(-2, 0, -1, 2, 0, 2, '#FCA5A5').box(-1, 0, 2, 1, 0, 3, '#FFFFFF'),
        size,
        colors: ['#FFFFFF', '#FCA5A5', '#DC2626'],
        joint: 'torso',
        origins: [[0, 0.42, 0.54]],
        range: 0.92,
        spin: 7,
      }),
    }
  )
}

export function createAquilamonVoxelRig() {
  const size = 0.078
  const crimson = '#DC2626'
  const white = '#F8FAFC'
  const gold = '#FACC15'
  const dark = '#0F172A'

  const torso = new VoxelGrid()
    .box(-3, 0, -2, 3, 8, 2, white)
    .box(-4, 5, -2, 4, 8, 2, crimson)
    .box(-2, 2, 2, 2, 7, 3, white)

  const head = new VoxelGrid()
    .box(-2, 0, -3, 2, 5, 2, crimson)
    .box(-1, 1, 3, 1, 3, 6, gold)
    .set(0, 1, 7, '#EAB308')
  for (const side of [-1, 1]) {
    head.box(side * 2, 3, 2, side * 2, 4, 3, dark).set(side * 2, 4, 3, '#38BDF8')
    head.box(side * 2, 5, 1, side * 3, 7, 3, gold)
  }

  const talon = () =>
    new VoxelGrid()
      .box(-1, -5, -1, 1, 0, 1, white)
      .box(-1, -7, -1, 1, -5, 3, gold)
      .set(-1, -7, 4, '#FFFFFF')
      .set(1, -7, 4, '#FFFFFF')

  const wing = (side: number) => {
    const g = new VoxelGrid()
    for (let x = 0; x <= 12; x++) {
      const y = Math.floor(x * 0.66)
      g.box(side * x, y - 4, -Math.floor(x / 4), side * x, y, -Math.floor(x / 4), crimson)
      g.set(side * x, y - 4, -Math.floor(x / 4), white)
    }
    return g
  }

  return createVoxelBipedRig(
    (body, add) => {
      const t = add(body, [0, 7.5, 0], torso)
      const h = add(t, [0, 9.6, 0.7], head)
      const jaw = add(h, [0, 0.5, 1.2], new VoxelGrid().box(-1, -1, 0, 1, 0, 4, gold))
      return {
        torso: t,
        head: h,
        jaw,
        arms: [add(t, [3.6, 6.4, 0.2], new VoxelGrid().box(0, -4, -1, 1, 0, 1, crimson)), add(t, [-3.6, 6.4, 0.2], new VoxelGrid().box(-1, -4, -1, 0, 0, 1, crimson))],
        legs: [add(body, [2.4, 7.5, 0], talon()), add(body, [-2.4, 7.5, 0], talon())],
        wings: [add(t, [2.8, 7.8, -3.0], wing(1)), add(t, [-2.8, 7.8, -3.0], wing(-1))],
        tail: add(t, [0, 1.5, -2.5], new VoxelGrid().box(-2, 0, -7, 2, 1, 0, white).set(0, 1, -8, crimson)),
      }
    },
    {
      voxelSize: size,
      mouth: [0, 0.5, 8.8],
      chest: [0, 12.8, 10.2],
      grip: [0, 3.8, 9.2],
      special: createVoxelBipedProjectile({
        grid: new VoxelGrid().box(-3, -1, -1, 3, 1, 2, '#FACC15').box(-1, -2, 1, 1, 2, 4, '#FFFFFF'),
        size,
        colors: ['#FFFFFF', '#FEF08A', '#DC2626'],
        joint: 'head',
        origins: [[0, 0.22, 0.56]],
        range: 0.96,
        spin: 3,
      }),
    }
  )
}

export function createSilphymonVoxelRig() {
  const size = 0.08
  const red = '#DC2626'
  const white = '#F8FAFC'
  const fur = '#F1F5F9'
  const gold = '#FACC15'

  const torso = new VoxelGrid()
    .box(-3, 0, -2, 3, 8, 2, red)
    .box(-2, 2, 2, 2, 7, 3, white)
    .box(-2, 4, 3, 2, 6, 3, red)

  const head = new VoxelGrid()
    .box(-2, 0, -2, 2, 5, 2, white)
    .box(-2, 4, -2, 2, 6, 2, red)
    .box(-1, 1, 2, 1, 3, 4, fur)
  for (const side of [-1, 1]) {
    head.box(side * 2, 2, 2, side * 2, 3, 3, '#0F172A').set(side * 2, 3, 3, '#38BDF8')
    head.box(side * 2, 5, -1, side * 3, 8, 0, white).set(side * 3, 9, 0, gold)
  }

  const arm = () => new VoxelGrid().box(-1, -5, -1, 1, 0, 1, red).box(-1, -7, 0, 1, -5, 2, white)
  const leg = () => new VoxelGrid().box(-1, -5, -1, 1, 0, 1, white).box(-1, -7, -1, 1, -5, 2, red)

  return createVoxelBipedRig(
    (body, add) => {
      const t = add(body, [0, 7.5, 0], torso)
      const h = add(t, [0, 8.8, 0.3], head)
      const jaw = add(h, [0, 0.3, 0.9], new VoxelGrid().box(-1, 0, 0, 1, 0, 3, white))
      return {
        torso: t,
        head: h,
        jaw,
        arms: [add(t, [3.6, 7.2, 0.2], arm()), add(t, [-3.6, 7.2, 0.2], arm())],
        legs: [add(body, [2.1, 7.5, 0], leg()), add(body, [-2.1, 7.5, 0], leg())],
      }
    },
    {
      voxelSize: size,
      mouth: [0, 0.4, 8.0],
      chest: [0, 12.6, 9.6],
      grip: [0, 3.8, 8.8],
      special: createVoxelBipedProjectile({
        grid: new VoxelGrid().box(-2, -2, -2, 2, 2, 2, '#E879F9').box(-1, -1, 2, 1, 1, 3, '#FFFFFF'),
        size,
        colors: ['#FFFFFF', '#F0ABFC', '#C026D3'],
        joint: 'hand',
        origins: [[0, -0.4, 0.45]],
        range: 0.95,
        spin: 4,
      }),
    }
  )
}

export function createValkyrimonVoxelRig() {
  const size = 0.078
  const gold = '#F59E0B'
  const goldLight = '#FDE047'
  const white = '#F8FAFC'
  const blue = '#1D4ED8'

  const torso = new VoxelGrid()
    .box(-3, 0, -2, 3, 8, 2, white)
    .box(-4, 5, -2, 4, 8, 2, gold)
    .box(-2, 3, 2, 2, 7, 3, goldLight)
    .box(-2, -2, -3, 2, 8, -3, blue)

  const head = new VoxelGrid()
    .box(-2, 0, -2, 2, 4, 2, '#FFE4C4')
    .box(-3, 4, -2, 3, 6, 3, gold)
    .box(0, 6, -2, 0, 8, 1, blue)
  for (const side of [-1, 1]) {
    head.set(side * 2, 2, 2, '#0F172A').set(side * 2, 3, 2, '#38BDF8')
    head.box(side * 3, 5, -1, side * 4, 8, 0, white)
  }

  const arm = (side: number) => {
    const g = new VoxelGrid().box(-1, -5, -1, 1, 1, 1, white).box(-1, -6, 0, 1, -4, 2, gold)
    if (side === 1) {
      g.box(0, -6, 2, 0, -5, 9, '#93C5FD').set(0, -6, 10, '#FFFFFF')
    }
    return g
  }

  const leg = () =>
    new VoxelGrid()
      .box(-1, -5, -1, 1, 0, 1, white)
      .box(-1, -8, -1, 1, -5, 2, gold)

  const wing = (side: number) => {
    const g = new VoxelGrid()
    for (let x = 0; x <= 11; x++) {
      const y = Math.floor(x * 0.65)
      g.box(side * x, y - 4, -Math.floor(x / 4), side * x, y, -Math.floor(x / 4), white)
      g.set(side * x, y, -Math.floor(x / 4), goldLight)
    }
    return g
  }

  return createVoxelBipedRig(
    (body, add) => {
      const t = add(body, [0, 8.5, 0], torso)
      const h = add(t, [0, 8.8, 0.3], head)
      const jaw = add(h, [0, 0.3, 0.8], new VoxelGrid().box(-1, 0, 0, 1, 0, 2, '#FFE4C4'))
      return {
        torso: t,
        head: h,
        jaw,
        arms: [add(t, [4.2, 7.6, 0.2], arm(1)), add(t, [-4.2, 7.6, 0.2], arm(-1))],
        legs: [add(body, [2.2, 8.5, 0], leg()), add(body, [-2.2, 8.5, 0], leg())],
        wings: [add(t, [2.4, 7.4, -2.5], wing(1)), add(t, [-2.4, 7.4, -2.5], wing(-1))],
      }
    },
    {
      voxelSize: size,
      mouth: [0, 0.4, 8.2],
      chest: [0, 13.4, 9.8],
      grip: [0, 4.0, 9.2],
      special: createVoxelBipedProjectile({
        grid: new VoxelGrid().box(0, 0, -3, 0, 0, 6, '#FDE047').box(-2, 0, 1, 2, 0, 2, '#FFFFFF'),
        size,
        colors: ['#FFFFFF', '#FDE047', '#F59E0B'],
        joint: 'torso',
        origins: [[0, 0.52, 0.58]],
        range: 0.98,
        spin: 2,
      }),
    }
  )
}

export function createArmadillomonVoxelRig() {
  const yellow = '#FDE047'
  const shell = '#A16207'
  const shellLight = '#CA8A04'
  const cream = '#FEF9C3'

  const hips = new VoxelGrid()
    .box(-3, -2, -3, 3, 2, 7, yellow)
    .box(-2, -3, -2, 2, -2, 6, cream)
    // Segmented armored armadillo carapace
    .box(-4, 1, -3, 4, 4, 6, shell)
    .box(-3, 4, -2, 3, 5, 5, shellLight)

  const head = new VoxelGrid()
    .box(-3, -1, -2, 3, 3, 2, yellow)
    .box(-2, 0, 2, 2, 2, 4, yellow)
    .box(-2, 3, -2, 2, 4, 2, shell)
  for (const side of [-1, 1]) {
    head.box(side * 2, 1, 2, side * 3, 2, 3, '#0F172A').set(side * 2, 2, 3, '#38BDF8')
    head.box(side * 3, 3, -1, side * 4, 6, 0, shellLight)
  }

  const paw = () => new VoxelGrid().box(-1, -4, -1, 1, 1, 1, yellow).box(-1, -6, -1, 1, -4, 2, shell)

  return createVoxelWolfRig(
    0.088,
    ['#FFFBEB', '#FDE047', '#A16207'],
    (body, add) => {
      const hGrid = add(body, [0, 6.5, -4.2], hips)
      const headGroup = add(hGrid, [0, 4.0, 9.2], head)
      const jaw = add(headGroup, [0, -0.5, 1.2], new VoxelGrid().box(-1, -1, 0, 1, 0, 3, cream))
      return {
        hips: hGrid,
        head: headGroup,
        jaw,
        frontGrip: [0, -4.4, 3.4],
        front: [add(hGrid, [2.7, 0, 7.2], paw()), add(hGrid, [-2.7, 0, 7.2], paw())],
        rear: [add(hGrid, [2.5, 0, -2.5], paw()), add(hGrid, [-2.5, 0, -2.5], paw())],
        tail: add(hGrid, [0, 1.0, -3.5], new VoxelGrid().box(-1, 0, -4, 1, 1, 0, shell)),
      }
    },
    {
      grid: new VoxelGrid().box(-2, -2, -2, 2, 2, 2, shellLight).box(-1, -1, -1, 1, 1, 3, yellow),
      anchor: [0, 5.2, 16.5],
      travel: 0.6,
    }
  )
}

export function createAnkylomonVoxelRig() {
  const yellow = '#FACC15'
  const dark = '#334155'
  const spike = '#F8FAFC'
  const cream = '#FEF08A'

  const hips = new VoxelGrid()
    .box(-4, -2, -4, 4, 3, 8, yellow)
    .box(-4, 2, -4, 4, 5, 7, dark)
    .box(-2, 5, -3, 2, 6, 6, spike)

  const head = new VoxelGrid()
    .box(-3, -1, -2, 3, 4, 3, dark)
    .box(-2, 0, 3, 2, 2, 5, yellow)
    .box(0, 4, 2, 0, 6, 4, spike)
  for (const side of [-1, 1]) {
    head.box(side * 3, 1, 2, side * 3, 2, 3, '#0F172A').set(side * 3, 2, 3, '#EF4444')
    head.box(side * 3, 4, -2, side * 4, 5, 0, spike)
  }

  const leg = () => new VoxelGrid().box(-2, -4, -1, 2, 1, 1, yellow).box(-2, -7, -1, 2, -4, 2, dark)

  const clubTail = new VoxelGrid()
    .box(-1, 0, -5, 1, 1, 0, yellow)
    .box(-2, -1, -8, 2, 2, -5, dark)
    .set(0, 2, -9, spike)
    .set(-2, 0, -9, spike)
    .set(2, 0, -9, spike)

  return createVoxelWolfRig(
    0.079,
    ['#FFFBEB', '#FACC15', '#EA580C'],
    (body, add) => {
      const hGrid = add(body, [0, 7.5, -4.6], hips)
      const headGroup = add(hGrid, [0, 4.8, 10.2], head)
      const jaw = add(headGroup, [0, -0.6, 1.3], new VoxelGrid().box(-2, -1, 0, 2, 0, 4, cream))
      return {
        hips: hGrid,
        head: headGroup,
        jaw,
        frontGrip: [0, -5.0, 3.8],
        front: [add(hGrid, [3.1, 0, 7.8], leg()), add(hGrid, [-3.1, 0, 7.8], leg())],
        rear: [add(hGrid, [2.8, 0, -2.8], leg()), add(hGrid, [-2.8, 0, -2.8], leg())],
        tail: add(hGrid, [0, 1.5, -4.0], clubTail),
      }
    },
    {
      grid: new VoxelGrid().box(-3, -1, -2, 3, 1, 3, '#F97316').box(-2, -2, 1, 2, 2, 4, '#FEF08A'),
      anchor: [0, 6.0, 17.5],
      travel: 0.62,
    }
  )
}

export function createShakkoumonVoxelRig() {
  const size = 0.08
  const clay = '#F8FAFC'
  const clayShade = '#CBD5E1'
  const gold = '#F59E0B'
  const dark = '#1E293B'

  const torso = new VoxelGrid()
    .box(-4, 0, -3, 4, 8, 3, clay)
    .box(-3, 2, 3, 3, 6, 4, gold)
    .set(0, 4, 5, '#EF4444')
    .box(-3, 8, -2, 3, 10, 2, clayShade)

  const head = new VoxelGrid()
    .box(-3, 0, -2, 3, 5, 2, clay)
    .box(-2, 5, -2, 2, 6, 2, gold)
    // Iconic Dogu wide goggle eyes & round mouth
    .box(-2, 2, 3, -1, 3, 3, dark)
    .box(1, 2, 3, 2, 3, 3, dark)
    .set(0, 1, 3, dark)

  const arm = (side: number) =>
    new VoxelGrid()
      .box(0, -5, -1, side * 2, 1, 1, clay)
      .box(0, -6, 0, side, -5, 2, gold)

  const leg = () =>
    new VoxelGrid()
      .box(-1, -4, -1, 1, 0, 1, clay)
      .box(-1, -6, -1, 1, -4, 2, gold)

  const wing = (side: number) => {
    const g = new VoxelGrid()
    for (let x = 0; x <= 8; x++) {
      const y = Math.floor(x * 0.55)
      g.box(side * x, y - 3, -1, side * x, y, 0, gold)
    }
    return g
  }

  return createVoxelBipedRig(
    (body, add) => {
      const t = add(body, [0, 6.5, 0], torso)
      const h = add(t, [0, 10.2, 0.2], head)
      const jaw = add(h, [0, 0.3, 0.8], new VoxelGrid().box(-1, 0, 0, 1, 0, 2, clayShade))
      return {
        torso: t,
        head: h,
        jaw,
        arms: [add(t, [4.2, 7.0, 0.2], arm(1)), add(t, [-4.2, 7.0, 0.2], arm(-1))],
        legs: [add(body, [2.4, 6.5, 0], leg()), add(body, [-2.4, 6.5, 0], leg())],
        wings: [add(t, [3.0, 6.8, -3.0], wing(1)), add(t, [-3.0, 6.8, -3.0], wing(-1))],
      }
    },
    {
      voxelSize: size,
      mouth: [0, 0.4, 8.0],
      chest: [0, 12.6, 10.0],
      grip: [0, 3.8, 9.2],
      special: createVoxelBipedProjectile({
        grid: new VoxelGrid().box(-1, -1, -3, 1, 1, 5, '#FDE047').box(0, 0, -2, 0, 0, 7, '#FFFFFF'),
        size,
        colors: ['#FFFFFF', '#FDE047', '#F59E0B'],
        joint: 'torso',
        origins: [[0, 0.5, 0.58]],
        range: 0.96,
        spin: 0,
      }),
    }
  )
}
