import { createVoxelBipedProjectile } from './voxelBipedProjectile'
import { createVoxelBipedRig } from './voxelBipedRig'
import { VoxelGrid } from './voxelBuilder'

export function createDorumonVoxelRig() {
  const size = 0.095
  const purple = '#7E22CE'
  const lightPurple = '#9333EA'
  const darkPurple = '#581C87'
  const white = '#F8FAFC'
  const crimson = '#DC2626'
  const gold = '#F59E0B'

  const torso = new VoxelGrid()
    .box(-3, 0, -2, 3, 6, 2, purple)
    .box(-2, 1, 2, 2, 5, 3, white)
    .box(-2, 5, -2, 2, 6, 2, lightPurple)
    .set(0, 4, 3, gold)

  const head = new VoxelGrid()
    .box(-3, 0, -3, 3, 5, 2, purple)
    .box(-2, 1, 2, 2, 3, 4, white)
    .box(-1, 3, 2, 1, 5, 3, lightPurple)
    // Digital Interface crimson triangular gem on forehead
    .box(-1, 4, 3, 1, 4, 3, gold)
    .set(0, 4, 4, crimson)
    .set(0, 5, 3, crimson)
  for (const side of [-1, 1]) {
    head.set(side * 2, 3, 3, '#0F172A').set(side * 2, 2, 3, gold)
    head
      .box(side * 3, 4, -2, side * 4, 7, 0, purple)
      .box(side * 4, 6, -1, side * 4, 8, 0, darkPurple)
      .set(side * 3, 5, 0, white)
  }

  const jaw = new VoxelGrid().box(-1, 0, 0, 1, 0, 3, white).set(0, 0, 3, '#E2E8F0')
  const arm = () =>
    new VoxelGrid()
      .box(-1, -4, -1, 1, 0, 1, lightPurple)
      .box(-1, -5, 0, 1, -4, 2, white)
      .set(0, -5, 2, darkPurple)
  const leg = () =>
    new VoxelGrid()
      .box(-1, -3, -1, 1, 0, 1, purple)
      .box(-1, -4, -1, 1, -3, 2, white)
      .set(0, -4, 2, darkPurple)
  const wing = (side: number) => {
    const g = new VoxelGrid()
    for (let x = 0; x <= 6; x++) {
      const y = Math.floor(x * 0.6)
      g.box(side * x, y - 2, -1, side * x, y, 0, lightPurple)
      g.set(side * x, y - 2, 0, white)
      g.set(side * x, y, -1, darkPurple)
    }
    return g
  }
  const tail = new VoxelGrid()
    .box(-1, 0, -5, 1, 2, 0, purple)
    .box(-2, 1, -7, 2, 3, -4, lightPurple)
    .box(-1, 2, -9, 1, 3, -7, white)

  return createVoxelBipedRig(
    (body, add) => {
      const t = add(body, [0, 4.5, 0], torso)
      const h = add(t, [0, 6.4, 0.3], head)
      return {
        torso: t,
        head: h,
        jaw: add(h, [0, 0.4, 0.8], jaw),
        arms: [add(t, [3.6, 5.1, 0.2], arm()), add(t, [-3.6, 5.1, 0.2], arm())],
        legs: [add(body, [2.2, 4.5, 0], leg()), add(body, [-2.2, 4.5, 0], leg())],
        wings: [add(t, [2.4, 4.8, -2.3], wing(1)), add(t, [-2.4, 4.8, -2.3], wing(-1))],
        tail: add(t, [0, 1.4, -2.2], tail),
      }
    },
    {
      voxelSize: size,
      mouth: [0, 1.0, 7.6],
      chest: [0, 7.5, 8.8],
      grip: [0, 3.0, 7.6],
      special: createVoxelBipedProjectile({
        grid: new VoxelGrid().box(-1, -1, -1, 1, 1, 2, '#CBD5E1').box(0, 0, 2, 0, 0, 3, '#9333EA'),
        size,
        colors: ['#FFFFFF', '#CBD5E1', '#9333EA'],
        joint: 'head',
        origins: [[0, 0.25, 0.55]],
        range: 1.0,
        spin: 8,
      }),
    }
  )
}

export function createAlphamonVoxelRig() {
  const size = 0.085
  const black = '#0F172A'
  const slate = '#1E293B'
  const gold = '#F59E0B'
  const brightGold = '#FDE047'
  const white = '#F8FAFC'
  const royalBlue = '#1D4ED8'
  const emerald = '#34D399'
  const cyan = '#38BDF8'

  const torso = new VoxelGrid()
    .box(-3, 0, -2, 3, 8, 2, black)
    .box(-2, 4, 2, 2, 7, 3, slate)
    .box(-1, 5, 3, 1, 6, 3, gold)
    .set(0, 6, 3, emerald)
    .box(-3, 0, -2, 3, 1, 2, gold)
    .box(-2, 7, -2, 2, 8, 2, gold)

  const head = new VoxelGrid()
    .box(-2, 0, -2, 2, 5, 2, black)
    .box(-2, 4, -1, 2, 5, 3, slate)
    // Golden central brow crest
    .box(0, 5, 1, 0, 8, 3, brightGold)
    .set(0, 4, 3, gold)
    // Glowing green eyes cleanly below helm rim
    .box(-1, 1, 2, 1, 2, 3, slate)
  for (const side of [-1, 1]) {
    head.set(side * 1, 2, 3, emerald).set(side * 2, 2, 2, emerald)
    head.box(side * 2, 3, -2, side * 3, 5, 1, black)
  }

  const jaw = new VoxelGrid().box(-1, 0, 0, 1, 0, 2, slate)

  // Left arm (+X) wields golden-cyan Seiken Gradalpha blade
  const swordArm = new VoxelGrid()
    .box(-1, 0, -1, 2, 2, 2, black)
    .box(0, 2, -1, 2, 4, 1, gold)
    .box(-1, -6, -1, 1, 0, 1, slate)
    .box(-1, -7, -1, 1, -5, 2, gold)
    .box(0, -6, 2, 0, -5, 9, brightGold)
    .box(0, -5, 4, 0, -5, 10, cyan)
    .set(0, -6, 10, '#FFFFFF')

  const shieldArm = new VoxelGrid()
    .box(-2, 0, -1, 1, 2, 2, black)
    .box(-2, 2, -1, 0, 4, 1, gold)
    .box(-1, -6, -1, 1, 0, 1, slate)
    .box(-1, -7, -1, 1, -5, 2, gold)

  const leg = () =>
    new VoxelGrid()
      .box(-1, -5, -1, 1, 0, 1, black)
      .box(-1, -4, 1, 1, -2, 2, gold)
      .box(-1, -8, -1, 1, -5, 2, slate)
      .box(-1, -8, 2, 1, -7, 3, gold)

  // White outer cape with royal blue inner lining
  const capeWing = (side: number) => {
    const g = new VoxelGrid()
    for (let x = 0; x <= 5; x++) {
      const yTop = Math.floor(x * 0.35)
      g.box(side * x, -9 + yTop, -2, side * x, 1 + yTop, -2, white)
      g.box(side * x, -8 + yTop, -1, side * x, 0 + yTop, -1, royalBlue)
      g.set(side * x, 1 + yTop, -1, gold)
    }
    return g
  }

  return createVoxelBipedRig(
    (body, add) => {
      const t = add(body, [0, 8.5, 0], torso)
      const h = add(t, [0, 8.7, 0.2], head)
      return {
        torso: t,
        head: h,
        jaw: add(h, [0, 0.4, 0.8], jaw),
        arms: [add(t, [3.8, 7.2, 0.2], swordArm), add(t, [-3.8, 7.2, 0.2], shieldArm)],
        legs: [add(body, [2.2, 8.5, 0], leg()), add(body, [-2.2, 8.5, 0], leg())],
        wings: [add(t, [2.2, 7.6, -2.4], capeWing(1)), add(t, [-2.2, 7.6, -2.4], capeWing(-1))],
      }
    },
    {
      voxelSize: size,
      mouth: [0, 0.7, 7.6],
      chest: [0, 13.0, 9.6],
      grip: [0, 4.2, 8.8],
      special: createVoxelBipedProjectile({
        grid: new VoxelGrid()
          .box(-2, -2, 0, 2, 2, 1, emerald)
          .box(-1, -1, 1, 1, 1, 3, brightGold)
          .set(0, 0, 4, '#FFFFFF'),
        size,
        colors: ['#FFFFFF', emerald, brightGold],
        joint: 'hand',
        origins: [[0, -0.35, 0.65]],
        range: 1.0,
        spin: 7,
      }),
    }
  )
}

export function createHackmonVoxelRig() {
  const size = 0.092
  const white = '#F8FAFC'
  const silver = '#CBD5E1'
  const crimson = '#DC2626'
  const darkRed = '#991B1B'
  const gold = '#F59E0B'

  const torso = new VoxelGrid()
    .box(-2, 0, -2, 2, 6, 2, white)
    .box(-2, 4, -2, 2, 6, 2, crimson)
    .box(-1, 1, 2, 1, 4, 3, silver)
    .set(0, 5, 3, gold)

  const head = new VoxelGrid()
    .box(-2, 0, -2, 2, 4, 2, white)
    .box(-1, 1, 2, 1, 2, 4, white)
    // Crimson hood framing top and sides without covering face/eyes
    .box(-3, 2, -3, 3, 5, 0, crimson)
    .box(-2, 5, -2, 2, 6, 2, darkRed)
    .box(0, 4, 2, 0, 6, 4, gold)
  for (const side of [-1, 1]) {
    head.set(side * 2, 2, 3, '#0F172A').set(side * 2, 3, 3, gold)
    head.box(side * 3, 3, -2, side * 3, 5, 1, crimson)
  }

  const jaw = new VoxelGrid().box(-1, 0, 0, 1, 0, 3, silver)
  const arm = () =>
    new VoxelGrid()
      .box(-1, -4, -1, 1, 0, 1, white)
      .box(-1, -5, 0, 1, -4, 3, silver)
      .set(0, -5, 3, crimson)
  const leg = () =>
    new VoxelGrid()
      .box(-1, -3, -1, 1, 0, 1, white)
      .box(-1, -4, -1, 1, -3, 2, silver)
      .set(0, -4, 2, gold)
  const capeHalf = (side: number) => {
    const g = new VoxelGrid()
    for (let x = 0; x <= 4; x++) {
      const y = Math.floor(x * 0.25)
      g.box(side * x, -5 + y, -1, side * x, 1 + y, 0, crimson)
      g.set(side * x, -5 + y, 0, darkRed)
    }
    return g
  }
  const tail = new VoxelGrid()
    .box(-1, 0, -5, 1, 1, 0, white)
    .box(0, 1, -8, 0, 2, -5, silver)
    .set(0, 2, -9, crimson)

  return createVoxelBipedRig(
    (body, add) => {
      const t = add(body, [0, 4.5, 0], torso)
      const h = add(t, [0, 6.3, 0.3], head)
      return {
        torso: t,
        head: h,
        jaw: add(h, [0, 0.4, 0.8], jaw),
        arms: [add(t, [3.0, 5.2, 0.2], arm()), add(t, [-3.0, 5.2, 0.2], arm())],
        legs: [add(body, [2.0, 4.5, 0], leg()), add(body, [-2.0, 4.5, 0], leg())],
        wings: [add(t, [1.8, 5.0, -2.3], capeHalf(1)), add(t, [-1.8, 5.0, -2.3], capeHalf(-1))],
        tail: add(t, [0, 1.2, -2.2], tail),
      }
    },
    {
      voxelSize: size,
      mouth: [0, 0.8, 7.6],
      chest: [0, 7.5, 8.6],
      grip: [0, 3.0, 7.6],
      special: createVoxelBipedProjectile({
        grid: new VoxelGrid()
          .box(-1, -1, -1, 1, 1, 3, '#EF4444')
          .box(0, 0, 3, 0, 0, 5, gold)
          .set(0, 0, 6, '#FFFFFF'),
        size,
        colors: ['#FFFFFF', '#EF4444', gold],
        joint: 'hand',
        origins: [[0, -0.3, 0.5]],
        range: 0.95,
        spin: 9,
      }),
    }
  )
}

export function createJesmonVoxelRig() {
  const size = 0.084
  const white = '#F8FAFC'
  const silver = '#CBD5E1'
  const crimson = '#DC2626'
  const gold = '#F59E0B'
  const cyan = '#38BDF8'

  const torso = new VoxelGrid()
    .box(-2, 0, -2, 2, 8, 2, white)
    .box(-2, 5, -2, 2, 8, 3, crimson)
    .box(-1, 2, 2, 1, 6, 3, silver)
    .set(0, 6, 3, gold)
    .set(0, 4, 3, cyan)

  const head = new VoxelGrid()
    .box(-2, 0, -2, 2, 5, 2, white)
    .box(-1, 3, 2, 1, 5, 3, silver)
    .box(0, 5, 1, 0, 8, 3, gold)
    .box(0, 4, -2, 0, 6, 0, crimson)
  for (const side of [-1, 1]) {
    head.set(side * 1, 2, 3, cyan).set(side * 2, 2, 2, crimson)
    head.box(side * 2, 4, -1, side * 3, 6, 1, silver)
  }

  const jaw = new VoxelGrid().box(-1, 0, 0, 1, 0, 2, silver)

  // Arm blades ("OS Generics") on both forearms
  const bladeArm = () =>
    new VoxelGrid()
      .box(-1, -5, -1, 1, 1, 1, white)
      .box(-1, -1, -1, 1, 2, 2, crimson)
      .box(0, -6, 1, 0, -4, 7, silver)
      .set(0, -5, 8, cyan)
      .set(0, -5, 9, '#FFFFFF')

  const leg = () =>
    new VoxelGrid()
      .box(-1, -5, -1, 1, 0, 1, silver)
      .box(-1, -4, 1, 1, -2, 2, crimson)
      .box(-1, -8, -1, 1, -5, 2, white)
      .box(-1, -8, 2, 1, -7, 3, gold)

  // Floating spirit wing-blades (Atho, Rene & Por)
  const spiritWing = (side: number) => {
    const g = new VoxelGrid()
    for (let x = 1; x <= 6; x++) {
      const y = Math.floor(x * 0.7)
      g.box(side * x, y - 3, -1, side * x, y + 1, 0, white)
      g.set(side * x, y + 1, 0, crimson)
      g.set(side * x, y - 3, 0, cyan)
    }
    return g
  }

  return createVoxelBipedRig(
    (body, add) => {
      const t = add(body, [0, 8.5, 0], torso)
      const h = add(t, [0, 8.7, 0.2], head)
      return {
        torso: t,
        head: h,
        jaw: add(h, [0, 0.4, 0.8], jaw),
        arms: [add(t, [3.2, 7.4, 0.2], bladeArm()), add(t, [-3.2, 7.4, 0.2], bladeArm())],
        legs: [add(body, [2.1, 8.5, 0], leg()), add(body, [-2.1, 8.5, 0], leg())],
        wings: [add(t, [2.2, 7.4, -2.5], spiritWing(1)), add(t, [-2.2, 7.4, -2.5], spiritWing(-1))],
      }
    },
    {
      voxelSize: size,
      mouth: [0, 0.7, 7.5],
      chest: [0, 13.0, 9.6],
      grip: [0, 4.0, 8.6],
      special: createVoxelBipedProjectile({
        grid: new VoxelGrid()
          .box(-2, 0, 0, 2, 0, 3, crimson)
          .box(0, -2, 0, 0, 2, 3, cyan)
          .set(0, 0, 4, '#FFFFFF'),
        size,
        colors: ['#FFFFFF', crimson, cyan],
        joint: 'hand',
        origins: [[0, -0.35, 0.6]],
        range: 1.0,
        spin: 8,
      }),
    }
  )
}

export function createGammamonVoxelRig() {
  const size = 0.092
  const white = '#F8FAFC'
  const softGray = '#E2E8F0'
  const crimson = '#DC2626'
  const skyBlue = '#38BDF8'
  const navy = '#1E293B'
  const gold = '#F59E0B'

  const torso = new VoxelGrid()
    .box(-2, 0, -2, 2, 5, 2, white)
    .box(-2, 1, 2, 2, 4, 2, softGray)
    // Iconic crimson scarf wrapped around neck + trailing tails
    .box(-3, 5, -2, 3, 6, 3, crimson)
    .box(0, 2, 3, 1, 5, 3, crimson)

  const head = new VoxelGrid()
    .box(-3, 0, -2, 3, 4, 2, white)
    .box(-2, 1, 2, 2, 3, 4, white)
    // Cyan crest markings + twin front triceratops horns
    .box(-1, 4, -1, 1, 5, 2, skyBlue)
    .set(0, 3, 4, white)
    .set(0, 4, 4, gold)
  for (const side of [-1, 1]) {
    head.set(side * 2, 2, 3, '#0F172A').set(side * 2, 3, 3, gold)
    head.box(side * 2, 5, 1, side * 2, 6, 2, white)
    head.set(side * 2, 6, 3, skyBlue)
    // Dark navy pointed ears with blue stripe
    head.box(side * 3, 3, -2, side * 4, 5, 0, navy).set(side * 4, 4, 0, skyBlue)
  }

  const jaw = new VoxelGrid().box(-1, 0, 0, 1, 0, 3, softGray)
  const arm = () =>
    new VoxelGrid()
      .box(-1, -4, -1, 1, 0, 1, white)
      .set(0, -4, 2, skyBlue)
      .set(0, -3, 2, '#FFFFFF')
  const leg = () =>
    new VoxelGrid()
      .box(-1, -3, -1, 1, 0, 1, white)
      .box(-1, -4, -1, 1, -3, 2, white)
      .set(0, -4, 2, skyBlue)
  const miniWing = (side: number) =>
    new VoxelGrid()
      .box(side * 0, 0, -1, side * 3, 2, 0, white)
      .set(side * 3, 2, 0, skyBlue)
  const tail = new VoxelGrid()
    .box(-1, 0, -5, 1, 1, 0, white)
    .box(0, 1, -7, 0, 2, -5, skyBlue)
    .set(0, 2, -8, white)

  return createVoxelBipedRig(
    (body, add) => {
      const t = add(body, [0, 4.5, 0], torso)
      const h = add(t, [0, 6.2, 0.3], head)
      return {
        torso: t,
        head: h,
        jaw: add(h, [0, 0.4, 0.8], jaw),
        arms: [add(t, [3.1, 4.8, 0.2], arm()), add(t, [-3.1, 4.8, 0.2], arm())],
        legs: [add(body, [2.1, 4.5, 0], leg()), add(body, [-2.1, 4.5, 0], leg())],
        wings: [add(t, [2.0, 4.4, -2.2], miniWing(1)), add(t, [-2.0, 4.4, -2.2], miniWing(-1))],
        tail: add(t, [0, 1.0, -2.2], tail),
      }
    },
    {
      voxelSize: size,
      mouth: [0, 0.9, 7.6],
      chest: [0, 7.4, 8.6],
      grip: [0, 3.0, 7.6],
      special: createVoxelBipedProjectile({
        grid: new VoxelGrid()
          .box(-1, -1, -1, 1, 1, 3, skyBlue)
          .box(0, 0, 3, 0, 0, 5, '#FDE047')
          .set(0, 0, 6, '#FFFFFF'),
        size,
        colors: ['#FFFFFF', skyBlue, '#FDE047'],
        joint: 'head',
        origins: [[0, 0.25, 0.55]],
        range: 1.0,
        spin: 8,
      }),
    }
  )
}
