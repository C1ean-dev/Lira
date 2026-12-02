import { createVoxelBipedProjectile } from './voxelBipedProjectile'
import { createVoxelBipedRig } from './voxelBipedRig'
import { VoxelGrid } from './voxelBuilder'
import { createVoxelWolfRig } from './voxelWolfRig'

export function createKuwagamonVoxelRig() {
  const size = 0.08
  const red = '#DC2626'
  const dark = '#7F1D1D'
  const pincer = '#E2E8F0'
  const wing = '#BAE6FD'

  const torso = new VoxelGrid()
    .box(-3, 0, -2, 3, 7, 2, red)
    .box(-2, 2, 2, 2, 6, 3, dark)

  const head = new VoxelGrid()
    .box(-3, 0, -2, 3, 4, 2, red)
    .box(-2, 1, 2, 2, 2, 4, '#0F172A')
  for (const side of [-1, 1]) {
    head.set(side * 2, 2, 3, '#FACC15')
    // Giant serrated white scissor pincers
    head.box(side * 2, 4, 1, side * 3, 7, 4, pincer).set(side, 8, 5, '#FFFFFF')
  }

  const arm = () => new VoxelGrid().box(-1, -4, -1, 1, 1, 1, red).box(-1, -6, 0, 1, -4, 2, dark)
  const leg = () => new VoxelGrid().box(-1, -4, -1, 1, 0, 1, dark).box(-1, -6, -1, 1, -4, 2, red)
  const bugWing = (side: number) => {
    const g = new VoxelGrid()
    for (let x = 0; x <= 9; x++) {
      const y = Math.floor(x * 0.55)
      g.box(side * x, y - 2, -1, side * x, y, 0, wing)
    }
    return g
  }

  return createVoxelBipedRig(
    (body, add) => {
      const t = add(body, [0, 6.5, 0], torso)
      const h = add(t, [0, 7.8, 0.5], head)
      const jaw = add(h, [0, 0.3, 0.9], new VoxelGrid().box(-1, 0, 0, 1, 0, 2, dark))
      return {
        torso: t,
        head: h,
        jaw,
        arms: [add(t, [3.6, 5.8, 0.2], arm()), add(t, [-3.6, 5.8, 0.2], arm())],
        legs: [add(body, [2.3, 6.5, 0], leg()), add(body, [-2.3, 6.5, 0], leg())],
        wings: [add(t, [2.4, 6.6, -2.5], bugWing(1)), add(t, [-2.4, 6.6, -2.5], bugWing(-1))],
      }
    },
    {
      voxelSize: size,
      mouth: [0, 0.4, 8.0],
      chest: [0, 11.4, 9.4],
      grip: [0, 3.2, 8.6],
      special: createVoxelBipedProjectile({
        grid: new VoxelGrid().box(-3, 0, 0, 3, 0, 2, '#F87171').set(0, 0, 3, '#FFFFFF'),
        size,
        colors: ['#FFFFFF', '#FCA5A5', '#DC2626'],
        joint: 'torso',
        origins: [[0, 0.48, 0.56]],
        range: 0.94,
        spin: 6,
      }),
    }
  )
}

export function createAirdramonVoxelRig() {
  const size = 0.08
  const sky = '#2563EB'
  const belly = '#E2E8F0'
  const skull = '#F8FAFC'
  const gold = '#FACC15'

  const torso = new VoxelGrid().box(-3, 0, -2, 3, 8, 2, sky).box(-2, 1, 2, 2, 7, 3, belly)
  const head = new VoxelGrid()
    .box(-3, 0, -2, 3, 5, 3, skull)
    .box(-2, 1, 3, 2, 3, 5, skull)
    .box(0, 5, 1, 0, 7, 3, gold)
  for (const side of [-1, 1]) {
    head.box(side * 2, 2, 3, side * 3, 3, 4, '#0F172A').set(side * 2, 3, 4, '#EF4444')
  }

  const wing = (side: number) => {
    const g = new VoxelGrid()
    for (let x = 0; x <= 11; x++) {
      const y = Math.floor(x * 0.65)
      g.box(side * x, y - 4, -Math.floor(x / 4), side * x, y, -Math.floor(x / 4), sky)
      g.set(side * x, y - 4, -Math.floor(x / 4), skull)
    }
    return g
  }

  const leg = () => new VoxelGrid().box(-1, -4, -1, 1, 0, 1, sky).box(-1, -6, -1, 1, -4, 2, skull)

  return createVoxelBipedRig(
    (body, add) => {
      const t = add(body, [0, 6.5, 0], torso)
      const h = add(t, [0, 8.6, 0.5], head)
      const jaw = add(h, [0, 0.4, 1.0], new VoxelGrid().box(-2, -1, 0, 2, 0, 3, belly))
      return {
        torso: t,
        head: h,
        jaw,
        arms: [add(t, [3.4, 6.2, 0.2], new VoxelGrid().box(0, -4, -1, 1, 0, 1, sky)), add(t, [-3.4, 6.2, 0.2], new VoxelGrid().box(-1, -4, -1, 0, 0, 1, sky))],
        legs: [add(body, [2.2, 6.5, 0], leg()), add(body, [-2.2, 6.5, 0], leg())],
        wings: [add(t, [2.6, 7.0, -2.5], wing(1)), add(t, [-2.6, 7.0, -2.5], wing(-1))],
        tail: add(t, [0, 1.4, -2.5], new VoxelGrid().box(-1, 0, -6, 1, 1, 0, sky)),
      }
    },
    {
      voxelSize: size,
      mouth: [0, 0.4, 8.4],
      chest: [0, 11.8, 9.6],
      grip: [0, 3.6, 8.8],
      special: createVoxelBipedProjectile({
        grid: new VoxelGrid().box(0, 0, -2, 0, 0, 4, '#38BDF8').box(-2, -1, 0, 2, 1, 1, '#FFFFFF'),
        size,
        colors: ['#FFFFFF', '#7DD3FC', '#2563EB'],
        joint: 'torso',
        origins: [[0, 0.5, 0.56]],
        range: 0.96,
        spin: 8,
      }),
    }
  )
}

export function createSukamonVoxelRig() {
  const size = 0.09
  const gold = '#FACC15'
  const shade = '#EAB308'

  const torso = new VoxelGrid()
    .box(-3, 0, -3, 3, 3, 3, shade)
    .box(-2, 3, -2, 2, 6, 2, gold)
    .box(-1, 6, -1, 1, 8, 1, gold)

  const head = new VoxelGrid().box(-2, 0, -2, 2, 3, 2, gold).set(0, 0, 3, '#FB7185')
  for (const side of [-1, 1]) {
    head.box(side * 2, 2, 2, side * 2, 3, 3, '#FFFFFF').set(side * 2, 2, 3, '#0F172A')
  }

  const arm = () => new VoxelGrid().box(0, -3, -1, 0, 0, 1, shade)
  const leg = () => new VoxelGrid().box(-1, -2, -1, 1, 0, 2, shade)

  return createVoxelBipedRig(
    (body, add) => {
      const t = add(body, [0, 2.5, 0], torso)
      const h = add(t, [0, 5.2, 0.4], head)
      const jaw = add(h, [0, 0.2, 0.8], new VoxelGrid().box(-1, 0, 0, 1, 0, 2, '#FB7185'))
      return {
        torso: t,
        head: h,
        jaw,
        arms: [add(t, [3.2, 3.2, 0.2], arm()), add(t, [-3.2, 3.2, 0.2], arm())],
        legs: [add(body, [1.8, 2.5, 0], leg()), add(body, [-1.8, 2.5, 0], leg())],
      }
    },
    {
      voxelSize: size,
      mouth: [0, 0.3, 7.6],
      chest: [0, 7.6, 8.6],
      grip: [0, 2.6, 7.6],
      special: createVoxelBipedProjectile({
        grid: new VoxelGrid().box(-1, -1, -1, 1, 1, 1, '#A16207').set(0, 2, 0, '#CA8A04'),
        size,
        colors: ['#FEF08A', '#CA8A04', '#713F12'],
        joint: 'hand',
        origins: [[0, -0.25, 0.38]],
        range: 0.9,
        spin: 6,
      }),
    }
  )
}

export function createWizardmonVoxelRig() {
  const size = 0.082
  const hat = '#7E22CE'
  const hatBand = '#FACC15'
  const coat = '#1E3A8A'
  const scarf = '#DC2626'
  const blonde = '#FDE047'

  const torso = new VoxelGrid()
    .box(-3, 0, -2, 3, 7, 2, coat)
    .box(-3, 5, -2, 3, 7, 3, scarf)
    .box(-2, 1, 2, 2, 5, 2, '#334155')

  const head = new VoxelGrid()
    .box(-2, 0, -2, 2, 4, 2, '#FFE4C4')
    .box(-3, 4, -3, 3, 5, 3, hat)
    .box(-2, 5, -2, 2, 7, 2, hatBand)
    .box(-1, 7, -2, 1, 10, 0, hat)
  for (const side of [-1, 1]) {
    head.set(side * 2, 2, 2, '#0F172A').set(side * 2, 3, 2, '#38BDF8')
    head.box(side * 3, 1, -2, side * 3, 4, 0, blonde)
  }

  const arm = (side: number) => {
    const g = new VoxelGrid().box(-1, -5, -1, 1, 0, 1, coat).box(-1, -6, 0, 1, -5, 2, '#FFE4C4')
    if (side === 1) {
      g.box(0, -7, 2, 0, 2, 2, '#92400E').box(-1, 2, 1, 1, 4, 3, '#FACC15')
    }
    return g
  }

  const leg = () => new VoxelGrid().box(-1, -5, -1, 1, 0, 1, coat).box(-1, -7, -1, 1, -5, 2, '#475569')

  return createVoxelBipedRig(
    (body, add) => {
      const t = add(body, [0, 7.5, 0], torso)
      const h = add(t, [0, 7.8, 0.2], head)
      const jaw = add(h, [0, 0.3, 0.8], new VoxelGrid().box(-1, 0, 0, 1, 0, 2, scarf))
      return {
        torso: t,
        head: h,
        jaw,
        arms: [add(t, [3.6, 6.8, 0.2], arm(1)), add(t, [-3.6, 6.8, 0.2], arm(-1))],
        legs: [add(body, [2.0, 7.5, 0], leg()), add(body, [-2.0, 7.5, 0], leg())],
      }
    },
    {
      voxelSize: size,
      mouth: [0, 0.4, 8.0],
      chest: [0, 12.6, 9.4],
      grip: [0, 3.8, 8.8],
      special: createVoxelBipedProjectile({
        grid: new VoxelGrid().box(-2, -1, -2, 2, 1, 2, '#64748B').box(0, -3, 0, 0, 0, 2, '#FACC15'),
        size,
        colors: ['#FFFFFF', '#FDE047', '#38BDF8'],
        joint: 'torso',
        origins: [[0, 0.5, 0.56]],
        range: 0.94,
        spin: 2,
      }),
    }
  )
}

export function createGotsumonVoxelRig() {
  const size = 0.088
  const rock = '#64748B'
  const darkRock = '#475569'
  const lightRock = '#94A3B8'

  const torso = new VoxelGrid().box(-3, 0, -2, 3, 6, 3, rock).box(-2, 2, 2, 2, 5, 4, lightRock)
  const head = new VoxelGrid()
    .box(-3, 0, -2, 3, 5, 2, darkRock)
    .box(-2, 4, -2, 2, 6, 1, lightRock)
    .set(-2, 3, 3, '#FACC15')
    .set(2, 3, 3, '#FACC15')

  const arm = () => new VoxelGrid().box(-1, -5, -1, 1, 0, 1, rock).box(-1, -6, 0, 1, -4, 2, lightRock)
  const leg = () => new VoxelGrid().box(-1, -4, -1, 1, 0, 1, darkRock).box(-1, -5, -1, 1, -4, 2, rock)

  return createVoxelBipedRig(
    (body, add) => {
      const t = add(body, [0, 5.5, 0], torso)
      const h = add(t, [0, 6.6, 0.2], head)
      const jaw = add(h, [0, 0.3, 0.8], new VoxelGrid().box(-1, 0, 0, 1, 0, 2, rock))
      return {
        torso: t,
        head: h,
        jaw,
        arms: [add(t, [3.8, 5.6, 0.2], arm()), add(t, [-3.8, 5.6, 0.2], arm())],
        legs: [add(body, [2.2, 5.5, 0], leg()), add(body, [-2.2, 5.5, 0], leg())],
      }
    },
    {
      voxelSize: size,
      mouth: [0, 0.4, 7.8],
      chest: [0, 10.6, 9.2],
      grip: [0, 3.4, 8.4],
      special: createVoxelBipedProjectile({
        grid: new VoxelGrid().box(-2, -2, -2, 2, 2, 2, '#94A3B8').box(-1, -1, 2, 1, 1, 3, '#FACC15'),
        size,
        colors: ['#FFFFFF', '#CBD5E1', '#F59E0B'],
        joint: 'hand',
        origins: [[0, -0.35, 0.42]],
        range: 0.92,
        spin: 5,
      }),
    }
  )
}

export function createGazimonVoxelRig() {
  const size = 0.088
  const grey = '#94A3B8'
  const shade = '#64748B'
  const belly = '#E2E8F0'

  const torso = new VoxelGrid().box(-2, 0, -2, 2, 5, 2, grey).box(-2, 1, 2, 2, 4, 2, belly)
  const head = new VoxelGrid().box(-3, 0, -2, 3, 4, 2, grey).box(-2, 1, 2, 2, 2, 4, belly)
  for (const side of [-1, 1]) {
    head.box(side * 2, 2, 2, side * 3, 3, 3, '#0F172A').set(side * 2, 3, 3, '#EF4444')
    head.box(side * 2, 5, -1, side * 3, 8, 0, shade)
  }

  const arm = () => new VoxelGrid().box(-1, -4, -1, 1, 0, 1, grey).set(0, -4, 2, '#FFFFFF')
  const leg = () => new VoxelGrid().box(-1, -4, -1, 1, 0, 1, shade).box(-1, -5, -1, 1, -4, 2, grey)

  return createVoxelBipedRig(
    (body, add) => {
      const t = add(body, [0, 5.5, 0], torso)
      const h = add(t, [0, 5.8, 0.3], head)
      const jaw = add(h, [0, 0.3, 0.9], new VoxelGrid().box(-1, 0, 0, 1, 0, 3, belly))
      return {
        torso: t,
        head: h,
        jaw,
        arms: [add(t, [3.0, 4.4, 0.2], arm()), add(t, [-3.0, 4.4, 0.2], arm())],
        legs: [add(body, [1.9, 5.5, 0], leg()), add(body, [-1.9, 5.5, 0], leg())],
        tail: add(t, [0, 1.0, -2.0], new VoxelGrid().box(-1, 0, -4, 1, 1, 0, shade)),
      }
    },
    {
      voxelSize: size,
      mouth: [0, 0.4, 7.6],
      chest: [0, 9.6, 8.8],
      grip: [0, 3.0, 7.8],
      special: createVoxelBipedProjectile({
        grid: new VoxelGrid().box(-2, 0, -1, 2, 0, 2, '#A855F7').box(0, -2, 0, 0, 2, 2, '#FACC15'),
        size,
        colors: ['#FFFFFF', '#E9D5FF', '#9333EA'],
        joint: 'torso',
        origins: [[0, 0.42, 0.54]],
        range: 0.92,
        spin: 6,
      }),
    }
  )
}

export function createCandlemonVoxelRig() {
  const size = 0.088
  const wax = '#FEF3C7'
  const drip = '#FDE68A'
  const flame = '#F97316'

  const torso = new VoxelGrid().box(-2, 0, -2, 2, 6, 2, wax).box(-3, 0, -2, 3, 2, 2, drip)
  const head = new VoxelGrid()
    .box(-2, 0, -2, 2, 3, 2, wax)
    .box(-1, 3, -1, 1, 6, 1, flame)
    .set(0, 7, 0, '#FEF08A')
  for (const side of [-1, 1]) {
    head.set(side * 2, 1, 2, '#0F172A').set(side * 2, 2, 2, '#FFFFFF')
  }

  const arm = () => new VoxelGrid().box(0, -4, -1, 0, 0, 1, drip)
  const leg = () => new VoxelGrid().box(-1, -3, -1, 1, 0, 1, wax).box(-1, -4, -1, 1, -3, 2, drip)

  return createVoxelBipedRig(
    (body, add) => {
      const t = add(body, [0, 4.5, 0], torso)
      const h = add(t, [0, 6.2, 0.2], head)
      const jaw = add(h, [0, 0.2, 0.8], new VoxelGrid().box(-1, 0, 0, 1, 0, 2, drip))
      return {
        torso: t,
        head: h,
        jaw,
        arms: [add(t, [2.8, 4.8, 0.2], arm()), add(t, [-2.8, 4.8, 0.2], arm())],
        legs: [add(body, [1.8, 4.5, 0], leg()), add(body, [-1.8, 4.5, 0], leg())],
      }
    },
    {
      voxelSize: size,
      mouth: [0, 0.4, 7.6],
      chest: [0, 9.2, 8.8],
      grip: [0, 3.0, 7.8],
      special: createVoxelBipedProjectile({
        grid: new VoxelGrid().box(-2, -2, -2, 2, 2, 2, '#F97316').box(-1, -1, 2, 1, 1, 3, '#FEF08A'),
        size,
        colors: ['#FFFBEB', '#FB923C', '#DC2626'],
        joint: 'head',
        origins: [[0, 0.35, 0.42]],
        range: 0.92,
        spin: 4,
      }),
    }
  )
}

export function createBakemonVoxelRig() {
  const size = 0.088
  const sheet = '#F8FAFC'
  const shade = '#CBD5E1'
  const dark = '#0F172A'

  const torso = new VoxelGrid().box(-3, 0, -2, 3, 6, 2, sheet).box(-4, -1, -2, 4, 1, 2, shade)
  const head = new VoxelGrid()
    .box(-3, 0, -2, 3, 4, 2, sheet)
    .set(-2, 2, 3, dark)
    .set(2, 2, 3, dark)
    .box(-2, 0, 3, 2, 1, 3, dark)

  const arm = () => new VoxelGrid().box(-1, -4, -1, 1, 0, 1, sheet)
  const leg = () => new VoxelGrid().box(-1, -3, -1, 1, 0, 1, shade)

  return createVoxelBipedRig(
    (body, add) => {
      const t = add(body, [0, 3.5, 0], torso)
      const h = add(t, [0, 6.2, 0.2], head)
      const jaw = add(h, [0, 0.2, 0.8], new VoxelGrid().box(-1, 0, 0, 1, 0, 2, dark))
      return {
        torso: t,
        head: h,
        jaw,
        arms: [add(t, [3.4, 4.8, 0.2], arm()), add(t, [-3.4, 4.8, 0.2], arm())],
        legs: [add(body, [2.0, 3.5, 0], leg()), add(body, [-2.0, 3.5, 0], leg())],
      }
    },
    {
      voxelSize: size,
      mouth: [0, 0.4, 7.6],
      chest: [0, 8.6, 8.8],
      grip: [0, 3.0, 7.8],
      special: createVoxelBipedProjectile({
        grid: new VoxelGrid().box(-2, -2, -2, 2, 2, 2, '#9333EA').set(0, 0, 3, '#FFFFFF'),
        size,
        colors: ['#FFFFFF', '#D8B4FE', '#7E22CE'],
        joint: 'torso',
        origins: [[0, 0.44, 0.54]],
        range: 0.92,
        spin: 5,
      }),
    }
  )
}

export function createPhantomonVoxelRig() {
  const size = 0.08
  const cloak = '#991B1B'
  const hood = '#DC2626'
  const gold = '#FACC15'
  const blade = '#E2E8F0'

  const torso = new VoxelGrid().box(-3, -1, -2, 3, 8, 2, cloak).box(-1, 4, 2, 1, 6, 3, gold)
  const head = new VoxelGrid().box(-2, 0, -2, 2, 5, 2, hood).box(-1, 1, 2, 1, 3, 3, '#0F172A').set(-1, 3, 3, '#EF4444').set(1, 3, 3, '#EF4444')
  const arm = (side: number) => {
    const g = new VoxelGrid().box(0, -5, -1, side, 0, 1, cloak)
    if (side === 1) {
      g.box(0, -7, 2, 0, 4, 2, '#64748B').box(0, 3, 2, 0, 4, 7, blade)
    }
    return g
  }
  const leg = () => new VoxelGrid().box(-1, -5, -1, 1, 0, 1, cloak).box(-1, -6, -1, 1, -5, 2, '#0F172A')

  return createVoxelBipedRig(
    (body, add) => {
      const t = add(body, [0, 6.5, 0], torso)
      const h = add(t, [0, 8.4, 0.2], head)
      const jaw = add(h, [0, 0.3, 0.8], new VoxelGrid().box(-1, 0, 0, 1, 0, 2, '#0F172A'))
      return {
        torso: t,
        head: h,
        jaw,
        arms: [add(t, [3.6, 6.8, 0.2], arm(1)), add(t, [-3.6, 6.8, 0.2], arm(-1))],
        legs: [add(body, [2.0, 6.5, 0], leg()), add(body, [-2.0, 6.5, 0], leg())],
      }
    },
    {
      voxelSize: size,
      mouth: [0, 0.4, 8.0],
      chest: [0, 12.2, 9.6],
      grip: [0, 3.8, 8.8],
      special: createVoxelBipedProjectile({
        grid: new VoxelGrid().box(-3, 0, 0, 3, 0, 2, blade).set(0, 0, 3, '#DC2626'),
        size,
        colors: ['#FFFFFF', '#FCA5A5', '#991B1B'],
        joint: 'hand',
        origins: [[0, -0.4, 0.46]],
        range: 0.96,
        spin: 8,
      }),
    }
  )
}

export function createUnimonVoxelRig() {
  const white = '#F8FAFC'
  const mane = '#38BDF8'
  const gold = '#FACC15'

  const hips = new VoxelGrid().box(-3, -2, -4, 3, 3, 8, white).box(-2, 3, 3, 2, 6, 8, mane)
  const head = new VoxelGrid()
    .box(-3, -1, -3, 3, 4, 2, white)
    .box(-2, 0, 2, 2, 3, 6, white)
    .box(0, 4, 4, 0, 8, 6, gold)
  for (const side of [-1, 1]) {
    head.box(side * 3, 2, 2, side * 3, 3, 3, '#0F172A').set(side * 3, 3, 3, '#38BDF8')
  }

  const hoof = () => new VoxelGrid().box(-1, -4, -1, 1, 1, 1, white).box(-1, -7, -1, 1, -4, 2, '#0F172A')
  const wing = (side: number) => {
    const g = new VoxelGrid()
    for (let x = 0; x <= 10; x++) {
      const y = 2 + Math.floor(x * 0.6)
      g.box(side * x, y - 3, -Math.floor(x / 3), side * x, y, -Math.floor(x / 3), white)
      g.set(side * x, y, -Math.floor(x / 3), mane)
    }
    return g
  }

  return createVoxelWolfRig(
    0.08,
    ['#FFFFFF', '#7DD3FC', '#FACC15'],
    (body, add) => {
      const hGrid = add(body, [0, 7.5, -4.6], hips)
      const headGroup = add(hGrid, [0, 6.4, 10.0], head)
      const jaw = add(headGroup, [0, -0.6, 1.3], new VoxelGrid().box(-1, -1, 0, 1, 0, 4, white))
      return {
        hips: hGrid,
        head: headGroup,
        jaw,
        frontGrip: [0, -5.0, 3.6],
        front: [add(hGrid, [2.8, 0, 7.8], hoof()), add(hGrid, [-2.8, 0, 7.8], hoof())],
        rear: [add(hGrid, [2.6, 0, -2.8], hoof()), add(hGrid, [-2.6, 0, -2.8], hoof())],
        tail: add(hGrid, [0, 1.5, -4.0], new VoxelGrid().box(0, -1, -6, 0, 2, 0, mane)),
        wings: [add(hGrid, [3.0, 4.0, 4.0], wing(1)), add(hGrid, [-3.0, 4.0, 4.0], wing(-1))],
      }
    },
    { grid: new VoxelGrid().box(-2, -1, -2, 2, 1, 3, '#38BDF8').set(0, 0, 4, '#FFFFFF'), anchor: [0, 7.4, 17.5], travel: 0.62 }
  )
}

export function createFrigimonVoxelRig() {
  const size = 0.082
  const snow = '#F8FAFC'
  const shade = '#E2E8F0'
  const scarf = '#EF4444'

  const torso = new VoxelGrid().box(-4, 0, -3, 4, 7, 3, snow).box(-3, 6, -3, 3, 7, 3, scarf)
  const head = new VoxelGrid().box(-3, 0, -2, 3, 5, 2, snow).set(0, 2, 3, '#F97316')
  for (const side of [-1, 1]) {
    head.set(side * 2, 3, 3, '#0F172A').box(side * 2, 5, -1, side * 3, 6, 0, shade)
  }

  const arm = () => new VoxelGrid().box(-1, -5, -1, 1, 0, 1, snow)
  const leg = () => new VoxelGrid().box(-1, -4, -1, 1, 0, 1, shade).box(-1, -6, -1, 1, -4, 2, snow)

  return createVoxelBipedRig(
    (body, add) => {
      const t = add(body, [0, 6.5, 0], torso)
      const h = add(t, [0, 7.6, 0.2], head)
      const jaw = add(h, [0, 0.3, 0.8], new VoxelGrid().box(-1, 0, 0, 1, 0, 2, shade))
      return {
        torso: t,
        head: h,
        jaw,
        arms: [add(t, [4.6, 6.0, 0.2], arm()), add(t, [-4.6, 6.0, 0.2], arm())],
        legs: [add(body, [2.4, 6.5, 0], leg()), add(body, [-2.4, 6.5, 0], leg())],
      }
    },
    {
      voxelSize: size,
      mouth: [0, 0.4, 8.0],
      chest: [0, 11.4, 9.6],
      grip: [0, 3.6, 8.8],
      special: createVoxelBipedProjectile({
        grid: new VoxelGrid().box(-2, -2, -2, 2, 2, 2, '#BAE6FD').set(0, 0, 3, '#FFFFFF'),
        size,
        colors: ['#FFFFFF', '#BAE6FD', '#38BDF8'],
        joint: 'hand',
        origins: [[0, -0.35, 0.42]],
        range: 0.92,
        spin: 4,
      }),
    }
  )
}

export function createMojyamonVoxelRig() {
  const size = 0.082
  const white = '#F8FAFC'
  const face = '#FB923C'
  const hair = '#E2E8F0'

  const torso = new VoxelGrid().box(-4, 0, -2, 4, 7, 3, white).box(-3, 2, 3, 3, 6, 3, hair)
  const head = new VoxelGrid()
    .box(-3, 0, -2, 3, 5, 2, white)
    .box(-2, 1, 2, 2, 3, 3, face)
    // Bone hairpin on top
    .box(-2, 5, 1, 2, 6, 2, '#FFFBEB')
  for (const side of [-1, 1]) {
    head.set(side * 2, 3, 3, '#0F172A').set(side * 2, 4, 3, '#FFFFFF')
  }

  const arm = () => new VoxelGrid().box(-1, -5, -1, 1, 0, 1, white)
  const leg = () => new VoxelGrid().box(-1, -4, -1, 1, 0, 1, hair).box(-1, -6, -1, 1, -4, 2, face)

  return createVoxelBipedRig(
    (body, add) => {
      const t = add(body, [0, 6.5, 0], torso)
      const h = add(t, [0, 7.6, 0.3], head)
      const jaw = add(h, [0, 0.3, 0.8], new VoxelGrid().box(-1, 0, 0, 1, 0, 2, face))
      return {
        torso: t,
        head: h,
        jaw,
        arms: [add(t, [4.6, 6.2, 0.2], arm()), add(t, [-4.6, 6.2, 0.2], arm())],
        legs: [add(body, [2.4, 6.5, 0], leg()), add(body, [-2.4, 6.5, 0], leg())],
      }
    },
    {
      voxelSize: size,
      mouth: [0, 0.4, 8.0],
      chest: [0, 11.4, 9.6],
      grip: [0, 3.6, 8.8],
      special: createVoxelBipedProjectile({
        grid: new VoxelGrid().box(-3, 0, -1, 3, 0, 1, '#FFFBEB').set(-3, 1, 0, '#FFFBEB').set(3, -1, 0, '#FFFBEB'),
        size,
        colors: ['#FFFFFF', '#FEF3C7', '#D97706'],
        joint: 'hand',
        origins: [[0, -0.35, 0.42]],
        range: 0.94,
        spin: 8,
      }),
    }
  )
}

export function createVegiemonVoxelRig() {
  const size = 0.088
  const green = '#84CC16'
  const dark = '#4D7C0F'
  const stem = '#15803D'

  const torso = new VoxelGrid().box(-3, 0, -2, 3, 5, 2, stem).box(-2, 2, 2, 2, 4, 2, green)
  const head = new VoxelGrid()
    .box(-3, 0, -2, 3, 5, 2, green)
    .box(-2, 1, 3, 2, 2, 3, '#DC2626')
    .set(-1, 2, 3, '#FFFFFF')
    .set(1, 2, 3, '#FFFFFF')
    .box(0, 5, -1, 0, 7, 1, dark)
  for (const side of [-1, 1]) {
    head.set(side * 2, 4, 3, '#EF4444')
  }

  const arm = () => new VoxelGrid().box(0, -5, -1, 0, 0, 1, stem)
  const leg = () => new VoxelGrid().box(-1, -3, -1, 1, 0, 1, dark).box(-1, -4, -1, 1, -3, 2, green)

  return createVoxelBipedRig(
    (body, add) => {
      const t = add(body, [0, 4.5, 0], torso)
      const h = add(t, [0, 5.4, 0.3], head)
      const jaw = add(h, [0, 0.3, 0.9], new VoxelGrid().box(-2, 0, 0, 2, 0, 3, green))
      return {
        torso: t,
        head: h,
        jaw,
        arms: [add(t, [3.4, 4.4, 0.2], arm()), add(t, [-3.4, 4.4, 0.2], arm())],
        legs: [add(body, [2.0, 4.5, 0], leg()), add(body, [-2.0, 4.5, 0], leg())],
      }
    },
    {
      voxelSize: size,
      mouth: [0, 0.4, 7.8],
      chest: [0, 9.0, 8.8],
      grip: [0, 3.0, 7.8],
      special: createVoxelBipedProjectile({
        grid: new VoxelGrid().box(-2, -1, -2, 2, 1, 2, '#F472B6').set(0, 0, 3, '#BEF264'),
        size,
        colors: ['#FFFFFF', '#F9A8D4', '#84CC16'],
        joint: 'head',
        origins: [[0, 0.22, 0.5]],
        range: 0.9,
        spin: 5,
      }),
    }
  )
}
