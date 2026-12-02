import { createVoxelBipedProjectile } from './voxelBipedProjectile'
import { createVoxelBipedRig } from './voxelBipedRig'
import { VoxelGrid } from './voxelBuilder'

export function createDemiDevimonVoxelRig() {
  const size = 0.095
  const navy = '#312E81'
  const dark = '#1E1B4B'
  const red = '#DC2626'

  const torso = new VoxelGrid().box(-2, 0, -2, 2, 4, 2, navy)
  const head = new VoxelGrid()
    .box(-3, 0, -2, 3, 4, 2, navy)
    .box(-1, 3, 3, 1, 4, 3, '#F8FAFC')
  for (const side of [-1, 1]) {
    head.box(side * 2, 1, 2, side * 3, 2, 3, '#0F172A').set(side * 2, 2, 3, red)
    head.box(side * 2, 4, -1, side * 3, 6, 0, dark)
  }

  const batWing = (side: number) => {
    const g = new VoxelGrid()
    for (let x = 0; x <= 6; x++) {
      const y = Math.floor(x * 0.55)
      g.box(side * x, y - 2, -1, side * x, y, 0, dark)
    }
    return g
  }

  const clawFoot = () => new VoxelGrid().box(-1, -3, -1, 1, 0, 1, red).set(0, -3, 2, '#FFFFFF')

  return createVoxelBipedRig(
    (body, add) => {
      const t = add(body, [0, 3.5, 0], torso)
      const h = add(t, [0, 4.4, 0.2], head)
      const jaw = add(h, [0, 0.2, 0.8], new VoxelGrid().box(-1, 0, 0, 1, 0, 2, dark))
      return {
        torso: t,
        head: h,
        jaw,
        arms: [add(t, [2.6, 3.4, 0.2], new VoxelGrid().box(0, -3, 0, 0, 0, 1, navy)), add(t, [-2.6, 3.4, 0.2], new VoxelGrid().box(0, -3, 0, 0, 0, 1, navy))],
        legs: [add(body, [1.8, 3.5, 0], clawFoot()), add(body, [-1.8, 3.5, 0], clawFoot())],
        wings: [add(t, [2.0, 3.8, -2.2], batWing(1)), add(t, [-2.0, 3.8, -2.2], batWing(-1))],
      }
    },
    {
      voxelSize: size,
      mouth: [0, 0.3, 7.4],
      chest: [0, 6.8, 8.4],
      grip: [0, 2.4, 7.2],
      special: createVoxelBipedProjectile({
        grid: new VoxelGrid().box(0, 0, -2, 0, 0, 4, '#67E8F9').set(0, 0, 5, '#FFFFFF'),
        size,
        colors: ['#FFFFFF', '#67E8F9', '#7E22CE'],
        joint: 'torso',
        origins: [[0, 0.4, 0.5]],
        range: 0.9,
        spin: 0,
      }),
    }
  )
}

export function createDevimonVoxelRig() {
  const size = 0.078
  const black = '#0F172A'
  const slate = '#1E293B'
  const crimson = '#DC2626'
  const purple = '#581C87'

  const torso = new VoxelGrid().box(-2, 0, -2, 2, 8, 2, black).box(-1, 4, 2, 1, 6, 3, crimson)
  const head = new VoxelGrid().box(-2, 0, -2, 2, 5, 2, black).box(-1, 1, 2, 1, 2, 4, '#F8FAFC')
  for (const side of [-1, 1]) {
    head.set(side * 2, 3, 2, crimson).set(side * 2, 4, 2, '#FFFFFF')
    head.box(side * 2, 5, 0, side * 3, 8, 1, black)
  }

  const longArm = () =>
    new VoxelGrid().box(-1, -7, -1, 1, 1, 1, black).box(-1, -8, 0, 1, -7, 3, crimson).set(0, -8, 4, '#FFFFFF')
  const leg = () => new VoxelGrid().box(-1, -5, -1, 1, 0, 1, black).box(-1, -8, -1, 1, -5, 2, slate)
  const batWing = (side: number) => {
    const g = new VoxelGrid()
    for (let x = 0; x <= 11; x++) {
      const y = Math.floor(x * 0.65)
      g.box(side * x, y - 4, -Math.floor(x / 4), side * x, y, -Math.floor(x / 4), purple)
      g.set(side * x, y, -Math.floor(x / 4), black)
    }
    return g
  }

  return createVoxelBipedRig(
    (body, add) => {
      const t = add(body, [0, 8.5, 0], torso)
      const h = add(t, [0, 8.8, 0.3], head)
      const jaw = add(h, [0, 0.3, 0.8], new VoxelGrid().box(-1, 0, 0, 1, 0, 2, black))
      return {
        torso: t,
        head: h,
        jaw,
        arms: [add(t, [3.2, 7.6, 0.2], longArm()), add(t, [-3.2, 7.6, 0.2], longArm())],
        legs: [add(body, [2.1, 8.5, 0], leg()), add(body, [-2.1, 8.5, 0], leg())],
        wings: [add(t, [2.4, 7.4, -2.5], batWing(1)), add(t, [-2.4, 7.4, -2.5], batWing(-1))],
      }
    },
    {
      voxelSize: size,
      mouth: [0, 0.4, 8.0],
      chest: [0, 13.4, 9.6],
      grip: [0, 4.0, 8.8],
      special: createVoxelBipedProjectile({
        grid: new VoxelGrid().box(-2, -2, -2, 2, 2, 2, '#9333EA').box(-1, -1, 2, 1, 1, 4, crimson),
        size,
        colors: ['#FFFFFF', '#C084FC', '#DC2626'],
        joint: 'hand',
        origins: [[0, -0.45, 0.5]],
        range: 0.96,
        spin: 5,
      }),
    }
  )
}

export function createMyotismonVoxelRig() {
  const size = 0.079
  const coat = '#1E1B4B'
  const crimson = '#DC2626'
  const pale = '#F1F5F9'
  const blonde = '#FDE047'
  const mask = '#2563EB'

  const torso = new VoxelGrid()
    .box(-3, 0, -2, 3, 8, 2, coat)
    .box(-3, -2, -3, 3, 9, -3, crimson)
    .box(-1, 5, 2, 1, 8, 3, crimson)

  const head = new VoxelGrid().box(-2, 0, -2, 2, 4, 2, pale).box(-2, 3, 2, 2, 4, 3, mask)
  for (const side of [-1, 1]) {
    head.set(side * 2, 2, 2, '#0F172A').set(side * 2, 3, 3, crimson)
    head.box(side * 3, 2, -2, side * 3, 5, 0, blonde)
  }

  const arm = () => new VoxelGrid().box(-1, -6, -1, 1, 0, 1, coat).box(-1, -7, 0, 1, -6, 2, pale)
  const leg = () => new VoxelGrid().box(-1, -5, -1, 1, 0, 1, coat).box(-1, -8, -1, 1, -5, 2, '#0F172A')

  return createVoxelBipedRig(
    (body, add) => {
      const t = add(body, [0, 8.5, 0], torso)
      const h = add(t, [0, 8.8, 0.2], head)
      const jaw = add(h, [0, 0.3, 0.8], new VoxelGrid().box(-1, 0, 0, 1, 0, 2, pale))
      return {
        torso: t,
        head: h,
        jaw,
        arms: [add(t, [3.6, 7.4, 0.2], arm()), add(t, [-3.6, 7.4, 0.2], arm())],
        legs: [add(body, [2.1, 8.5, 0], leg()), add(body, [-2.1, 8.5, 0], leg())],
      }
    },
    {
      voxelSize: size,
      mouth: [0, 0.4, 8.0],
      chest: [0, 13.4, 9.6],
      grip: [0, 4.0, 8.8],
      special: createVoxelBipedProjectile({
        grid: new VoxelGrid().box(-3, 0, -1, 3, 0, 2, '#581C87').set(-2, 1, 1, crimson).set(2, 1, 1, crimson),
        size,
        colors: ['#FFFFFF', '#E879F9', '#7E22CE'],
        joint: 'torso',
        origins: [[0, 0.5, 0.56]],
        range: 0.96,
        spin: 6,
      }),
    }
  )
}

export function createVenomMyotismonVoxelRig() {
  const size = 0.075
  const crimson = '#B91C1C'
  const blue = '#1E3A8A'
  const gold = '#FACC15'
  const purple = '#7E22CE'

  const torso = new VoxelGrid()
    .box(-4, 0, -2, 4, 8, 2, crimson)
    .box(-4, 5, -2, 4, 9, 3, blue)
    // Core eye inside lower belly
    .box(-1, 2, 3, 1, 4, 3, gold)
    .set(0, 3, 4, '#0F172A')

  const head = new VoxelGrid().box(-3, 0, -2, 3, 5, 2, crimson).box(-2, 0, 2, 2, 3, 5, blue)
  for (const side of [-1, 1]) {
    head.set(side * 2, 3, 3, gold).box(side * 3, 5, 0, side * 4, 8, 1, gold)
  }

  const arm = () => new VoxelGrid().box(-1, -5, -1, 1, 1, 1, crimson).box(-1, -7, 0, 1, -5, 3, blue)
  const leg = () => new VoxelGrid().box(-1, -5, -1, 1, 0, 1, crimson).box(-1, -8, -1, 1, -5, 2, '#0F172A')
  const wing = (side: number) => {
    const g = new VoxelGrid()
    for (let x = 0; x <= 11; x++) {
      const y = Math.floor(x * 0.65)
      g.box(side * x, y - 4, -Math.floor(x / 4), side * x, y, -Math.floor(x / 4), purple)
    }
    return g
  }

  return createVoxelBipedRig(
    (body, add) => {
      const t = add(body, [0, 8.5, 0], torso)
      const h = add(t, [0, 9.4, 0.4], head)
      const jaw = add(h, [0, 0.4, 1.0], new VoxelGrid().box(-2, -1, 0, 2, 0, 4, '#FFFFFF'))
      return {
        torso: t,
        head: h,
        jaw,
        arms: [add(t, [4.6, 7.6, 0.2], arm()), add(t, [-4.6, 7.6, 0.2], arm())],
        legs: [add(body, [2.5, 8.5, 0], leg()), add(body, [-2.5, 8.5, 0], leg())],
        wings: [add(t, [3.0, 7.6, -2.5], wing(1)), add(t, [-3.0, 7.6, -2.5], wing(-1))],
      }
    },
    {
      voxelSize: size,
      mouth: [0, 0.5, 8.6],
      chest: [0, 13.5, 10.2],
      grip: [0, 4.0, 9.4],
      special: createVoxelBipedProjectile({
        grid: new VoxelGrid().box(-2, -2, -2, 2, 2, 2, '#DC2626').box(-1, -1, 2, 1, 1, 4, '#A855F7'),
        size,
        colors: ['#FFFFFF', '#E879F9', '#DC2626'],
        joint: 'torso',
        origins: [[0, 0.42, 0.6]],
        range: 0.98,
        spin: 3,
      }),
    }
  )
}

export function createPiedmonVoxelRig() {
  const size = 0.08
  const black = '#0F172A'
  const white = '#F8FAFC'
  const red = '#DC2626'
  const gold = '#FACC15'

  const torso = new VoxelGrid()
    .box(-3, 0, -2, 0, 8, 2, black)
    .box(1, 0, -2, 3, 8, 2, white)
    .box(-3, 5, -2, 3, 7, 3, red)

  const head = new VoxelGrid()
    .box(-2, 0, -2, 2, 4, 2, white)
    .box(-2, 3, 2, 2, 4, 3, red)
    // Jester horns
    .box(-3, 4, -1, -2, 8, 1, black)
    .box(2, 4, -1, 3, 8, 1, white)
  for (const side of [-1, 1]) {
    head.set(side * 2, 2, 3, '#38BDF8')
  }

  const arm = (side: number) => {
    const g = new VoxelGrid().box(-1, -5, -1, 1, 0, 1, side === 1 ? white : black).box(-1, -6, 0, 1, -5, 2, gold)
    g.box(0, -6, 2, 0, -5, 7, '#CBD5E1').set(0, -6, 8, '#FFFFFF')
    return g
  }

  const leg = (side: number) =>
    new VoxelGrid()
      .box(-1, -5, -1, 1, 0, 1, side === 1 ? white : black)
      .box(-1, -8, -1, 1, -5, 2, red)

  return createVoxelBipedRig(
    (body, add) => {
      const t = add(body, [0, 8.5, 0], torso)
      const h = add(t, [0, 8.6, 0.2], head)
      const jaw = add(h, [0, 0.3, 0.8], new VoxelGrid().box(-1, 0, 0, 1, 0, 2, white))
      return {
        torso: t,
        head: h,
        jaw,
        arms: [add(t, [3.6, 7.4, 0.2], arm(1)), add(t, [-3.6, 7.4, 0.2], arm(-1))],
        legs: [add(body, [2.1, 8.5, 0], leg(1)), add(body, [-2.1, 8.5, 0], leg(-1))],
      }
    },
    {
      voxelSize: size,
      mouth: [0, 0.4, 8.0],
      chest: [0, 13.4, 9.6],
      grip: [0, 4.0, 8.8],
      special: createVoxelBipedProjectile({
        grid: new VoxelGrid().box(0, 0, -3, 0, 0, 5, '#E2E8F0').box(-2, 0, 0, 2, 0, 1, gold),
        size,
        colors: ['#FFFFFF', '#BAE6FD', '#DC2626'],
        joint: 'hand',
        origins: [[0, -0.4, 0.48]],
        range: 0.96,
        spin: 9,
      }),
    }
  )
}

function createEtemonFamilyRig(isMetal: boolean) {
  const size = 0.081
  const fur = isMetal ? '#94A3B8' : '#F97316'
  const shade = isMetal ? '#64748B' : '#EA580C'
  const belly = isMetal ? '#E2E8F0' : '#FEF3C7'
  const shades = '#0F172A'

  const torso = new VoxelGrid()
    .box(-3, 0, -2, 3, 7, 2, fur)
    .box(-2, 1, 2, 2, 6, 3, belly)
    // Belt star/teddy badge
    .box(-1, 1, 3, 1, 2, 4, isMetal ? '#FACC15' : '#92400E')

  const head = new VoxelGrid()
    .box(-3, 0, -2, 3, 4, 2, fur)
    .box(-2, 1, 2, 2, 2, 4, belly)
    // Iconic dark rockstar sunglasses
    .box(-3, 3, 2, 3, 4, 3, shades)
    .set(-2, 3, 3, '#FFFFFF')
    .set(2, 3, 3, '#FFFFFF')

  const arm = () => new VoxelGrid().box(-1, -5, -1, 1, 0, 1, fur).box(-1, -6, 0, 1, -5, 2, shade)
  const leg = () => new VoxelGrid().box(-1, -5, -1, 1, 0, 1, shade).box(-1, -7, -1, 1, -5, 2, fur)

  return createVoxelBipedRig(
    (body, add) => {
      const t = add(body, [0, 7.5, 0], torso)
      const h = add(t, [0, 7.8, 0.3], head)
      const jaw = add(h, [0, 0.3, 0.9], new VoxelGrid().box(-2, 0, 0, 2, 0, 3, belly))
      return {
        torso: t,
        head: h,
        jaw,
        arms: [add(t, [3.6, 6.4, 0.2], arm()), add(t, [-3.6, 6.4, 0.2], arm())],
        legs: [add(body, [2.1, 7.5, 0], leg()), add(body, [-2.1, 7.5, 0], leg())],
        tail: add(t, [0, 1.2, -2.5], new VoxelGrid().box(0, 0, -5, 0, 1, 0, fur)),
      }
    },
    {
      voxelSize: size,
      mouth: [0, 0.4, 8.2],
      chest: [0, 12.2, 9.6],
      grip: [0, 3.6, 8.8],
      special: createVoxelBipedProjectile({
        grid: new VoxelGrid().box(-2, -2, -2, 2, 2, 2, isMetal ? '#FACC15' : '#9333EA').set(0, 0, 3, '#FFFFFF'),
        size,
        colors: isMetal ? ['#FFFFFF', '#FDE047', '#64748B'] : ['#FFFFFF', '#C084FC', '#1E1B4B'],
        joint: 'torso',
        origins: [[0, 0.48, 0.56]],
        range: 0.94,
        spin: 5,
      }),
    }
  )
}

export const createEtemonVoxelRig = () => createEtemonFamilyRig(false)
export const createMetalEtemonVoxelRig = () => createEtemonFamilyRig(true)

export function createPuppetmonVoxelRig() {
  const size = 0.084
  const wood = '#D97706'
  const red = '#DC2626'
  const hat = '#B91C1C'

  const torso = new VoxelGrid().box(-2, 0, -2, 2, 6, 2, red).box(-1, 2, 2, 1, 5, 3, wood)
  const head = new VoxelGrid()
    .box(-3, 0, -2, 3, 4, 2, wood)
    // Iconic long Pinocchio wooden nose + jester cap
    .box(0, 1, 2, 0, 2, 6, wood)
    .box(-3, 4, -2, 3, 6, 2, hat)
    .set(0, 7, -1, '#FACC15')
  for (const side of [-1, 1]) {
    head.set(side * 2, 2, 3, '#0F172A').set(side * 2, 3, 3, '#22C55E')
  }

  const arm = (side: number) => {
    const g = new VoxelGrid().box(-1, -4, -1, 1, 0, 1, wood)
    if (side === 1) {
      g.box(0, -5, 2, 0, -4, 6, '#78350F').box(-2, -6, 5, 2, -3, 8, '#64748B')
    }
    return g
  }
  const leg = () => new VoxelGrid().box(-1, -4, -1, 1, 0, 1, wood).box(-1, -6, -1, 1, -4, 2, '#1D4ED8')

  return createVoxelBipedRig(
    (body, add) => {
      const t = add(body, [0, 6.5, 0], torso)
      const h = add(t, [0, 6.8, 0.2], head)
      const jaw = add(h, [0, 0.3, 0.8], new VoxelGrid().box(-1, 0, 0, 1, 0, 2, wood))
      return {
        torso: t,
        head: h,
        jaw,
        arms: [add(t, [3.0, 5.4, 0.2], arm(1)), add(t, [-3.0, 5.4, 0.2], arm(-1))],
        legs: [add(body, [1.9, 6.5, 0], leg()), add(body, [-1.9, 6.5, 0], leg())],
      }
    },
    {
      voxelSize: size,
      mouth: [0, 0.4, 7.8],
      chest: [0, 11.2, 9.2],
      grip: [0, 3.4, 8.4],
      special: createVoxelBipedProjectile({
        grid: new VoxelGrid().box(-2, -2, -2, 2, 2, 2, '#F97316').box(-1, -1, 2, 1, 1, 4, '#FFFFFF'),
        size,
        colors: ['#FFFBEB', '#FB923C', '#DC2626'],
        joint: 'hand',
        origins: [[0, -0.35, 0.46]],
        range: 0.94,
        spin: 6,
      }),
    }
  )
}

export function createApocalymonVoxelRig() {
  const size = 0.075
  const dark = '#1E1B4B'
  const blood = '#7F1D1D'
  const pale = '#E2E8F0'
  const glow = '#EC4899'

  // Faceted geometric polyhedron base + eerie pale humanoid torso rising above
  const torso = new VoxelGrid()
    .box(-5, 0, -3, 5, 4, 3, dark)
    .box(-4, 1, -4, 4, 3, 4, blood)
    .box(-2, 4, -2, 2, 9, 2, pale)
    .set(0, 6, 3, glow)

  const head = new VoxelGrid().box(-2, 0, -2, 2, 4, 2, pale).box(-3, 3, -2, 3, 5, 1, dark)
  for (const side of [-1, 1]) {
    head.set(side * 2, 2, 2, '#0F172A').set(side * 2, 3, 2, '#EF4444')
  }

  const tentacleArm = () => new VoxelGrid().box(-1, -6, -1, 1, 0, 1, blood).set(0, -7, 2, glow)
  const baseLeg = () => new VoxelGrid().box(-2, -4, -2, 2, 0, 2, dark).box(-2, -6, -2, 2, -4, 2, blood)

  return createVoxelBipedRig(
    (body, add) => {
      const t = add(body, [0, 6.5, 0], torso)
      const h = add(t, [0, 9.6, 0.2], head)
      const jaw = add(h, [0, 0.3, 0.8], new VoxelGrid().box(-1, 0, 0, 1, 0, 2, dark))
      return {
        torso: t,
        head: h,
        jaw,
        arms: [add(t, [4.6, 7.2, 0.2], tentacleArm()), add(t, [-4.6, 7.2, 0.2], tentacleArm())],
        legs: [add(body, [3.2, 6.5, 0], baseLeg()), add(body, [-3.2, 6.5, 0], baseLeg())],
      }
    },
    {
      voxelSize: size,
      mouth: [0, 0.4, 8.2],
      chest: [0, 12.6, 10.0],
      grip: [0, 4.0, 9.4],
      special: createVoxelBipedProjectile({
        grid: new VoxelGrid().box(-3, -3, -3, 3, 3, 3, '#3B0764').box(-1, -1, -1, 1, 1, 4, glow),
        size,
        colors: ['#FFFFFF', '#F472B6', '#3B0764'],
        joint: 'torso',
        origins: [[0, 0.52, 0.6]],
        range: 0.96,
        spin: 3,
      }),
    }
  )
}

export function createDiaboromonVoxelRig() {
  const size = 0.077
  const slate = '#334155'
  const cyber = '#475569'
  const crimson = '#DC2626'
  const core = '#FACC15'

  const torso = new VoxelGrid()
    .box(-2, 0, -2, 2, 8, 2, slate)
    .box(-4, 5, -2, 4, 8, 2, crimson)
    .box(-1, 3, 2, 1, 6, 3, core)

  const head = new VoxelGrid()
    .box(-3, 0, -2, 3, 4, 2, cyber)
    .box(-2, 1, 2, 2, 3, 4, slate)
    .box(0, 4, 1, 0, 8, 2, crimson)
  for (const side of [-1, 1]) {
    head.set(side * 2, 2, 3, '#EF4444').set(side * 2, 3, 3, '#FACC15')
    head.box(side * 3, 4, -1, side * 4, 7, 0, cyber)
  }

  const arm = () => new VoxelGrid().box(0, -7, -1, 0, 1, 1, slate).box(-1, -8, 0, 1, -6, 2, crimson)
  const leg = () => new VoxelGrid().box(-1, -5, -1, 1, 0, 1, cyber).box(-1, -8, -1, 1, -5, 2, slate)

  return createVoxelBipedRig(
    (body, add) => {
      const t = add(body, [0, 8.5, 0], torso)
      const h = add(t, [0, 8.8, 0.4], head)
      const jaw = add(h, [0, 0.3, 1.0], new VoxelGrid().box(-1, 0, 0, 1, 0, 3, crimson))
      return {
        torso: t,
        head: h,
        jaw,
        arms: [add(t, [4.2, 7.6, 0.2], arm()), add(t, [-4.2, 7.6, 0.2], arm())],
        legs: [add(body, [2.2, 8.5, 0], leg()), add(body, [-2.2, 8.5, 0], leg())],
      }
    },
    {
      voxelSize: size,
      mouth: [0, 0.4, 8.2],
      chest: [0, 13.4, 9.8],
      grip: [0, 4.0, 9.2],
      special: createVoxelBipedProjectile({
        grid: new VoxelGrid().box(-2, -2, -2, 2, 2, 2, '#EC4899').box(-1, -1, 2, 1, 1, 4, '#FFFFFF'),
        size,
        colors: ['#FFFFFF', '#F472B6', '#DC2626'],
        joint: 'torso',
        origins: [[0, 0.48, 0.58]],
        range: 0.98,
        spin: 4,
      }),
    }
  )
}
