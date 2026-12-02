import { createVoxelBipedProjectile } from './voxelBipedProjectile'
import { createVoxelBipedRig } from './voxelBipedRig'
import { VoxelGrid } from './voxelBuilder'

export function createImpmonVoxelRig() {
  const size = 0.09
  const purple = '#7E22CE'
  const scarf = '#DC2626'
  const smile = '#FACC15'
  const glove = '#EF4444'

  const torso = new VoxelGrid()
    .box(-2, 0, -2, 2, 5, 2, purple)
    // Crimson bandana scarf + yellow smiley badge on chest
    .box(-3, 4, -2, 3, 5, 2, scarf)
    .box(-1, 1, 2, 1, 3, 3, smile)

  const head = new VoxelGrid()
    .box(-3, 0, -2, 3, 4, 2, purple)
    .box(-2, 1, 2, 2, 3, 3, '#D8B4FE')
  for (const side of [-1, 1]) {
    head.box(side * 2, 2, 2, side * 3, 3, 3, '#0F172A')
    head.set(side * 2, 2, 3, '#22C55E')
    head.set(side * 2, 3, 3, '#FFFFFF')
    // Long pointed purple imp ears
    head.box(side * 3, 4, -1, side * 4, 8, 0, purple)
  }

  const arm = () => new VoxelGrid().box(-1, -4, -1, 1, 0, 1, purple).box(-1, -6, 0, 1, -4, 2, glove)
  const leg = () => new VoxelGrid().box(-1, -4, -1, 1, 0, 1, purple).box(-1, -5, -1, 1, -4, 2, scarf)

  return createVoxelBipedRig(
    (body, add) => {
      const t = add(body, [0, 5.5, 0], torso)
      const h = add(t, [0, 5.8, 0.2], head)
      const jaw = add(h, [0, 0.3, 0.8], new VoxelGrid().box(-1, 0, 0, 1, 0, 2, '#D8B4FE'))
      return {
        torso: t,
        head: h,
        jaw,
        arms: [add(t, [3.0, 4.4, 0.2], arm()), add(t, [-3.0, 4.4, 0.2], arm())],
        legs: [add(body, [1.8, 5.5, 0], leg()), add(body, [-1.8, 5.5, 0], leg())],
        tail: add(t, [0, 0.8, -2.0], new VoxelGrid().box(0, 0, -4, 0, 1, 0, purple).set(0, 2, -5, scarf)),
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
        joint: 'hand',
        origins: [[0, -0.35, 0.4]],
        range: 0.92,
        spin: 6,
      }),
    }
  )
}

export function createBeelzemonVoxelRig() {
  const size = 0.079
  const leather = '#1E293B'
  const dark = '#0F172A'
  const crimson = '#DC2626'
  const silver = '#94A3B8'
  const skin = '#64748B'

  const torso = new VoxelGrid()
    .box(-3, 0, -2, 3, 8, 2, leather)
    .box(-2, 2, 2, 2, 7, 3, skin)
    .box(-3, 5, -2, 3, 8, 2, crimson)

  const head = new VoxelGrid()
    .box(-2, 0, -2, 2, 5, 2, dark)
    .box(-2, 1, 2, 2, 3, 3, silver)
    // Third forehead crimson eye
    .set(0, 5, 2, crimson)
  for (const side of [-1, 1]) {
    head.set(side * 2, 2, 3, '#22C55E').set(side * 2, 3, 3, '#FFFFFF')
    head.box(side * 2, 5, -1, side * 3, 7, 0, leather)
  }

  const arm = () =>
    new VoxelGrid()
      .box(-1, -5, -1, 1, 1, 1, leather)
      // Berenjena shotgun barrel on each hand
      .box(0, -6, 1, 0, -5, 7, silver)
      .set(0, -5, 8, crimson)

  const leg = () =>
    new VoxelGrid()
      .box(-1, -5, -1, 1, 0, 1, dark)
      .box(-1, -8, -1, 1, -5, 2, leather)
      .set(0, -7, 3, silver)

  return createVoxelBipedRig(
    (body, add) => {
      const t = add(body, [0, 8.5, 0], torso)
      const h = add(t, [0, 8.8, 0.3], head)
      const jaw = add(h, [0, 0.3, 0.8], new VoxelGrid().box(-1, 0, 0, 1, 0, 2, silver))
      return {
        torso: t,
        head: h,
        jaw,
        arms: [add(t, [3.8, 7.4, 0.2], arm()), add(t, [-3.8, 7.4, 0.2], arm())],
        legs: [add(body, [2.2, 8.5, 0], leg()), add(body, [-2.2, 8.5, 0], leg())],
      }
    },
    {
      voxelSize: size,
      mouth: [0, 0.4, 8.0],
      chest: [0, 13.4, 9.6],
      grip: [0, 4.0, 9.0],
      special: createVoxelBipedProjectile({
        grid: new VoxelGrid().box(-1, -1, -3, 1, 1, 4, '#38BDF8').box(0, 0, 3, 0, 0, 6, '#FFFFFF'),
        size,
        colors: ['#FFFFFF', '#67E8F9', '#2563EB'],
        joint: 'torso',
        origins: [
          [0.24, 0.45, 0.56],
          [-0.24, 0.45, 0.56],
        ],
        range: 0.98,
        spin: 0,
      }),
    }
  )
}

export function createLopmonVoxelRig() {
  const size = 0.092
  const brown = '#92400E'
  const tan = '#B45309'
  const pink = '#F472B6'

  const torso = new VoxelGrid()
    .box(-3, 0, -2, 3, 5, 2, brown)
    .box(-2, 1, 2, 2, 4, 3, pink)

  const head = new VoxelGrid()
    .box(-3, 0, -2, 3, 4, 2, brown)
    .box(-2, 4, -2, 2, 5, 2, pink)
    .set(-1, 5, 2, '#FFFBEB')
    .set(0, 6, 2, '#FFFBEB')
    .set(1, 5, 2, '#FFFBEB')
  for (const side of [-1, 1]) {
    head.box(side * 2, 2, 2, side * 3, 3, 3, '#0F172A').set(side * 2, 2, 3, '#22C55E').set(side * 2, 3, 3, '#FFFFFF')
    head.box(side * 3, 1, -1, side * 4, 4, 1, brown)
    head.box(side * 4, -3, -1, side * 5, 2, 1, pink)
  }

  const arm = () => new VoxelGrid().box(-1, -4, -1, 1, 0, 1, brown).set(0, -4, 2, pink)
  const leg = () => new VoxelGrid().box(-1, -4, -1, 1, 0, 1, brown).box(-1, -5, -1, 1, -4, 2, pink)

  return createVoxelBipedRig(
    (body, add) => {
      const t = add(body, [0, 5.5, 0], torso)
      const h = add(t, [0, 6.0, 0.3], head)
      const jaw = add(h, [0, 0.3, 0.8], new VoxelGrid().box(-1, 0, 0, 1, 0, 2, brown))
      return {
        torso: t,
        head: h,
        jaw,
        arms: [add(t, [3.4, 4.4, 0.2], arm()), add(t, [-3.4, 4.4, 0.2], arm())],
        legs: [add(body, [2.0, 5.5, 0], leg()), add(body, [-2.0, 5.5, 0], leg())],
      }
    },
    {
      voxelSize: size,
      mouth: [0, 0.4, 7.6],
      chest: [0, 9.2, 8.8],
      grip: [0, 3.0, 7.8],
      special: createVoxelBipedProjectile({
        grid: new VoxelGrid().box(-2, -1, -2, 2, 1, 3, '#BAE6FD').set(0, 0, 4, '#FFFFFF'),
        size,
        colors: ['#FFFFFF', '#BAE6FD', '#38BDF8'],
        joint: 'head',
        origins: [[0, 0.2, 0.5]],
        range: 0.92,
        spin: 4,
      }),
    }
  )
}

export function createWendigomonVoxelRig() {
  const size = 0.08
  const brown = '#78350F'
  const pink = '#DB2777'
  const flesh = '#9D174D'
  const gold = '#FACC15'

  const torso = new VoxelGrid()
    .box(-4, 0, -2, 4, 8, 2, brown)
    .box(-3, 2, 2, 3, 7, 3, flesh)
    .box(-1, 3, 3, 1, 6, 4, pink)

  const head = new VoxelGrid()
    .box(-3, 0, -2, 3, 5, 2, brown)
    .box(-2, 1, 2, 2, 2, 4, '#FFFFFF')
    .box(0, 5, 2, 0, 7, 3, gold)
  for (const side of [-1, 1]) {
    head.box(side * 2, 2, 2, side * 3, 3, 3, '#0F172A').set(side * 2, 3, 3, '#EF4444')
    head.box(side * 3, 4, -1, side * 4, 7, 1, pink)
  }

  const hugeArm = () =>
    new VoxelGrid()
      .box(-1, -7, -1, 1, 1, 1, brown)
      .box(-1, -8, 0, 1, -6, 3, pink)
      .set(-1, -8, 4, '#FFFFFF')
      .set(1, -8, 4, '#FFFFFF')

  const leg = () => new VoxelGrid().box(-1, -5, -1, 1, 0, 1, brown).box(-1, -7, -1, 1, -5, 2, flesh)

  return createVoxelBipedRig(
    (body, add) => {
      const t = add(body, [0, 7.5, 0], torso)
      const h = add(t, [0, 8.8, 0.4], head)
      const jaw = add(h, [0, 0.3, 1.0], new VoxelGrid().box(-2, 0, 0, 2, 0, 3, '#FFFFFF'))
      return {
        torso: t,
        head: h,
        jaw,
        arms: [add(t, [4.6, 7.4, 0.2], hugeArm()), add(t, [-4.6, 7.4, 0.2], hugeArm())],
        legs: [add(body, [2.6, 7.5, 0], leg()), add(body, [-2.6, 7.5, 0], leg())],
      }
    },
    {
      voxelSize: size,
      mouth: [0, 0.4, 8.4],
      chest: [0, 13.0, 9.8],
      grip: [0, 3.8, 9.2],
      special: createVoxelBipedProjectile({
        grid: new VoxelGrid().box(-2, -2, -2, 2, 2, 2, '#F472B6').box(-1, -1, 2, 1, 1, 4, '#FFFFFF'),
        size,
        colors: ['#FFF1F2', '#F472B6', '#BE185D'],
        joint: 'hand',
        origins: [[0, -0.45, 0.48]],
        range: 0.94,
        spin: 5,
      }),
    }
  )
}

export function createAntylamonVoxelRig() {
  const size = 0.079
  const white = '#F8FAFC'
  const violet = '#9333EA'
  const crimson = '#DC2626'
  const gold = '#FACC15'

  const torso = new VoxelGrid()
    .box(-2, 0, -2, 2, 8, 2, white)
    .box(-3, 5, -2, 3, 8, 2, crimson)
    .box(-2, 2, 2, 2, 6, 3, violet)

  const head = new VoxelGrid()
    .box(-2, 0, -2, 2, 4, 2, white)
    .box(-1, 4, -1, 1, 5, 2, violet)
  for (const side of [-1, 1]) {
    head.set(side * 2, 2, 2, '#0F172A').set(side * 2, 3, 2, gold)
    head.box(side * 2, 5, -1, side * 3, 9, 0, white).set(side * 3, 9, 0, crimson)
  }

  const axeArm = () =>
    new VoxelGrid()
      .box(-1, -5, -1, 1, 1, 1, violet)
      .box(0, -7, 0, 0, -4, 6, '#38BDF8')
      .set(0, -6, 7, '#FFFFFF')

  const leg = () => new VoxelGrid().box(-1, -5, -1, 1, 0, 1, white).box(-1, -8, -1, 1, -5, 2, violet)

  return createVoxelBipedRig(
    (body, add) => {
      const t = add(body, [0, 8.5, 0], torso)
      const h = add(t, [0, 8.8, 0.3], head)
      const jaw = add(h, [0, 0.3, 0.8], new VoxelGrid().box(-1, 0, 0, 1, 0, 2, white))
      return {
        torso: t,
        head: h,
        jaw,
        arms: [add(t, [3.4, 7.6, 0.2], axeArm()), add(t, [-3.4, 7.6, 0.2], axeArm())],
        legs: [add(body, [2.1, 8.5, 0], leg()), add(body, [-2.1, 8.5, 0], leg())],
      }
    },
    {
      voxelSize: size,
      mouth: [0, 0.4, 8.0],
      chest: [0, 13.4, 9.6],
      grip: [0, 4.0, 9.0],
      special: createVoxelBipedProjectile({
        grid: new VoxelGrid().box(-3, 0, -1, 3, 0, 2, '#E879F9').box(-1, 0, 2, 1, 0, 4, '#FFFFFF'),
        size,
        colors: ['#FFFFFF', '#E879F9', '#9333EA'],
        joint: 'torso',
        origins: [[0, 0.5, 0.56]],
        range: 0.96,
        spin: 7,
      }),
    }
  )
}

export function createCherubimonVoxelRig() {
  const size = 0.076
  const white = '#F8FAFC'
  const pink = '#F472B6'
  const rose = '#FBCFE8'
  const gold = '#FACC15'

  const torso = new VoxelGrid()
    .box(-3, 0, -2, 3, 8, 2, rose)
    .box(-4, 5, -2, 4, 8, 2, white)
    // Golden celestial jester collar
    .box(-3, 7, -2, 3, 9, 3, gold)
    .set(0, 6, 3, pink)

  const head = new VoxelGrid()
    .box(-3, 0, -2, 3, 5, 2, white)
    .box(-2, 5, -2, 2, 6, 2, rose)
  for (const side of [-1, 1]) {
    head.box(side * 2, 2, 2, side * 3, 3, 3, '#0F172A').set(side * 2, 3, 3, '#38BDF8')
    // Long celestial ears with golden Holy Rings
    head.box(side * 3, 2, -1, side * 4, 6, 1, pink)
    head.box(side * 4, -2, -1, side * 5, 3, 1, white)
    head.box(side * 4, 1, -1, side * 5, 2, 1, gold)
  }

  const arm = () => new VoxelGrid().box(-1, -5, -1, 1, 1, 1, white).box(-1, -6, 0, 1, -4, 2, pink)
  const leg = () => new VoxelGrid().box(-1, -5, -1, 1, 0, 1, rose).box(-1, -7, -1, 1, -5, 2, gold)

  const wing = (side: number) => {
    const g = new VoxelGrid()
    for (let x = 0; x <= 9; x++) {
      const y = Math.floor(x * 0.6)
      g.box(side * x, y - 3, -1, side * x, y, 0, white).set(side * x, y, 0, gold)
    }
    return g
  }

  return createVoxelBipedRig(
    (body, add) => {
      const t = add(body, [0, 7.5, 0], torso)
      const h = add(t, [0, 9.2, 0.3], head)
      const jaw = add(h, [0, 0.3, 0.9], new VoxelGrid().box(-1, 0, 0, 1, 0, 2, white))
      return {
        torso: t,
        head: h,
        jaw,
        arms: [add(t, [4.2, 7.2, 0.2], arm()), add(t, [-4.2, 7.2, 0.2], arm())],
        legs: [add(body, [2.3, 7.5, 0], leg()), add(body, [-2.3, 7.5, 0], leg())],
        wings: [add(t, [2.6, 7.4, -2.5], wing(1)), add(t, [-2.6, 7.4, -2.5], wing(-1))],
      }
    },
    {
      voxelSize: size,
      mouth: [0, 0.4, 8.2],
      chest: [0, 13.0, 9.8],
      grip: [0, 3.8, 9.0],
      special: createVoxelBipedProjectile({
        grid: new VoxelGrid().box(0, 0, -3, 0, 0, 6, '#FDE047').box(-2, 0, 1, 2, 0, 2, '#FFFFFF'),
        size,
        colors: ['#FFFFFF', '#FDE047', '#EAB308'],
        joint: 'torso',
        origins: [[0, 0.52, 0.58]],
        range: 0.96,
        spin: 2,
      }),
    }
  )
}
