import { createVoxelBipedProjectile } from './voxelBipedProjectile'
import { createVoxelBipedRig } from './voxelBipedRig'
import { VoxelGrid } from './voxelBuilder'
import { createVoxelWolfRig } from './voxelWolfRig'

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
  const size = 0.073
  const black = '#141822'
  const armor = '#293142'
  const edge = '#4A556A'
  const gold = '#B98229'
  const brightGold = '#F4CF6E'
  const ivory = '#E8EAF2'
  const lining = '#323F70'
  const green = '#77E1AE'

  const torso = new VoxelGrid()
    .box(-3, 0, -2, 3, 3, 2, black)
    .box(-2, 3, -2, 2, 5, 2, edge)
    .box(-4, 6, -2, 4, 10, 2, black)
    .box(-3, 10, -1, 3, 11, 1, armor)
    .box(-2, 4, 2, 2, 7, 2, armor)
    .box(-1, 7, 2, 1, 9, 3, armor)
    .set(0, 8, 4, '#BC3644')
    .set(0, 9, 4, brightGold)
    .box(-1, 1, 3, 1, 2, 3, gold)
  const head = new VoxelGrid()
    .box(-2, 0, -2, 2, 4, 2, black)
    .box(-1, 4, -1, 1, 5, 1, armor)
    .box(-1, 0, 2, 1, 1, 3, armor)
    .set(0, 3, 3, gold)
    .set(0, 1, 4, edge)
  for (const side of [-1, 1]) {
    torso
      .box(side * 2, 7, 2, side * 3, 9, 3, armor)
      .set(side, 7, 3, gold)
      .set(side * 2, 8, 3, brightGold)
      .box(side * 3, 9, 3, side * 4, 9, 3, gold)
      .box(side * 3, 0, -1, side * 4, 2, 2, armor)
      .box(side * 4, 0, 2, side * 4, 1, 2, gold)
    head
      .set(side, 2, 3, green)
      .set(side * 2, 3, 3, edge)
      .box(side * 2, 4, -1, side * 2, 6, 1, armor)
      .box(side * 3, 5, -1, side * 3, 7, 0, black)
      .set(side * 3, 7, 1, gold)
      .set(side * 4, 8, 0, brightGold)
  }

  const arm = (side: number) => new VoxelGrid()
    .box(-1, -4, -1, 1, 0, 1, armor)
    .box(-1, -4, 0, 1, -3, 1, edge)
    .box(-1, -7, -1, 1, -5, 2, black)
    .box(side, -7, 0, side * 2, -5, 2, armor)
    .box(side, -5, 2, side * 2, -5, 2, brightGold)
    .box(-1, -9, 0, 1, -8, 2, edge)
    .box(-1, -9, 2, 1, -9, 2, black)
  const pauldron = (side: number) => {
    const grid = new VoxelGrid()
    for (let x = 0; x <= 5; x++) {
      const rise = Math.floor(x / 2)
      const depth = x === 5 ? 1 : 2
      grid.box(side * x, rise - 1, -depth, side * x, rise + 2, depth, black)
      grid.box(side * x, rise, depth + 1, side * x, rise + 1, depth + 1, armor)
      grid.set(side * x, rise + 2, depth, brightGold)
      grid.set(side * x, rise - 1, depth, gold)
      grid.set(side * x, rise + 2, -depth, gold)
    }
    return grid
  }

  const leg = (side: number) => new VoxelGrid()
    .box(-1, -4, -1, 1, 0, 1, armor)
    .box(-1, -5, -1, 1, -4, 1, black)
    .box(-1, -5, 2, 1, -4, 2, edge)
    .box(-1, -9, -1, 1, -6, 1, black)
    .box(-1, -8, 2, 1, -6, 2, armor)
    .box(side, -9, 0, side * 2, -6, 1, armor)
    .box(side, -9, 2, side, -6, 2, gold)
    .box(-1, -11, -1, 1, -9, 3, black)
    .box(-1, -11, 2, 1, -11, 4, gold)
    .box(-1, -10, 3, 1, -10, 3, armor)
    .set(0, -11, 4, brightGold)

  const mantle = new VoxelGrid()
  for (let y = -18; y <= 0; y++) {
    const drop = -y
    const width = 4 + Math.floor(drop / 5)
    for (let x = -width; x <= width; x++) {
      const fold = Math.abs(x)
      if (drop > 15 && fold < drop - 15) continue
      const z = -Math.floor(drop / 5) + Math.floor(fold / 3)
      mantle.set(x, y, z - 1, fold === width ? gold : ivory)
      mantle.set(x, y, z, fold === width ? brightGold : lining)
    }
  }

  const sword = new VoxelGrid()
    .box(0, -3, 0, 0, 1, 0, armor)
    .set(0, -4, 0, brightGold)
    .box(-2, 2, 0, 2, 3, 0, gold)
    .box(-2, 3, 1, 2, 3, 1, brightGold)
    .set(0, 3, 2, green)
  // The sword's beveled gold edges surround a dark, recessed central channel.
  for (let y = 4; y <= 21; y++) {
    const center = Math.floor((y - 4) / 7)
    const width = y <= 6 ? 1 : y <= 16 ? 2 : y <= 19 ? 1 : 0
    for (let x = -width; x <= width; x++) {
      const onEdge = Math.abs(x) === width
      sword.set(center + x, y, 0, onEdge ? brightGold : gold)
      if (!onEdge) sword.set(center + x, y, 1, x === 0 && y <= 14 ? black : gold)
    }
  }

  return createVoxelBipedRig(
    (body, add) => {
      const t = add(body, [0, 11.5, 0], torso)
      const h = add(t, [0, 10.75, 0.25], head)
      const left = add(t, [4.65, 9.2, 0.15], arm(1))
      const right = add(t, [-4.65, 9.2, 0.15], arm(-1))
      add(left, [0, 0.35, 0], pauldron(1)).name = 'pauldron-left'
      add(right, [0, 0.35, 0], pauldron(-1)).name = 'pauldron-right'
      add(left, [2, -8, 2.8], sword).name = 'sword'
      add(t, [0, 10, -3.2], mantle).name = 'mantle'
      return {
        torso: t,
        head: h,
        jaw: add(h, [0, -0.4, 1.2], new VoxelGrid().box(-1, 0, 0, 1, 0, 2, armor)),
        arms: [left, right],
        legs: [add(body, [2.65, 11.5, 0], leg(1)), add(body, [-2.65, 11.5, 0], leg(-1))],
      }
    },
    {
      voxelSize: size,
      mouth: [0, 0.25, 7],
      chest: [0, 17, 10.5],
      grip: [0, 4.4, 8.5],
      special: createVoxelBipedProjectile({
        grid: new VoxelGrid()
          .box(-2, -2, 0, 2, 2, 1, green)
          .box(-1, -1, 1, 1, 1, 3, brightGold)
          .set(0, 0, 4, '#FFFFFF'),
        size,
        colors: ['#FFFFFF', green, brightGold],
        joint: 'hand',
        origins: [[0, -0.35, 0.65]],
        range: 1,
        spin: 7,
      }),
    }
  )
}

export function createHackmonVoxelRig() {
  const size = 0.083
  const white = '#F2F5F7'
  const silver = '#B9C5D2'
  const steel = '#647389'
  const joint = '#3B4658'
  const hornBlack = '#1B202B'
  const claw = '#243C67'
  const red = '#C52236'
  const redLight = '#F24453'
  const redShade = '#7C142E'

  const torso = new VoxelGrid()
    .box(-2, -1, -6, 2, 3, 5, silver)
    .box(-3, -1, -4, 3, 3, 4, silver)
    .box(-2, 2, -5, 2, 4, 4, white)
    .box(-2, -2, 3, 2, 4, 6, white)
    .box(-1, -3, 4, 1, -2, 6, steel)
    .box(-2, 1, 5, 2, 4, 7, silver)
  for (const side of [-1, 1]) {
    for (const z of [-4, -1, 2]) {
      torso
        .box(side * 3, 0, z, side * 3, 2, z + 1, white)
        .set(side * 3, 0, z + 1, steel)
        .set(side * 3, -1, z + 1, joint)
    }
  }

  const head = new VoxelGrid()
    .box(-2, -1, -3, 2, 3, 2, silver)
    .box(-2, 2, -2, 2, 4, 2, white)
    .box(-2, 0, 2, 2, 2, 4, white)
    .box(-1, 0, 4, 1, 1, 6, white)
    .box(-1, -1, 5, 1, -1, 5, steel)
    .set(0, 0, 7, steel)
  for (const side of [-1, 1]) {
    head
      .box(side * 2, 0, 3, side * 2, 1, 4, joint)
      .set(side * 2, 1, 4, '#FFD658')
      .set(side * 2, 2, 4, white)
      .box(side * 2, 1, -3, side * 3, 2, -1, silver)
      .set(side * 4, 2, -2, white)
      .set(side * 5, 3, -3, white)
      .box(side * 2, 3, -3, side * 2, 5, 0, white)
      .box(side * 3, 5, -3, side * 3, 6, -2, silver)
      .set(side * 3, 7, -3, white)
      .set(side * 3, 8, -4, white)
  }
  const horn = new VoxelGrid()
    .box(0, 0, 0, 0, 1, 1, hornBlack)
    .box(0, 1, 1, 0, 2, 2, hornBlack)
    .box(0, 2, 2, 0, 4, 2, '#293347')
    .set(0, 4, 3, hornBlack)
    .set(0, 5, 3, hornBlack)

  const leg = (rear: boolean) => new VoxelGrid()
    .box(-1, -2, -1, 1, 1, 1, silver)
    .box(-1, -2, 0, 1, 0, 2, white)
    .box(-1, -4, rear ? -2 : -1, 1, -3, 0, joint)
    .box(-1, -6, -1, 1, -4, 1, silver)
    .box(-1, -7, 0, 1, -6, 2, white)
    .box(-1, -7, 2, 1, -7, 3, steel)
    .set(-1, -7, 4, claw)
    .set(0, -7, 5, claw)
    .set(1, -7, 4, claw)

  const cape = new VoxelGrid()
    .box(-3, 0, 4, 3, 2, 6, red)
    .box(-2, -1, 6, 2, 2, 7, redLight)
    .box(-1, -3, 7, 1, 0, 7, red)
    .set(0, 1, 8, '#CDD5DC')
    .set(0, -1, 8, '#CDD5DC')
  // A single drape spreads from the collar, with folds falling past the hips.
  for (let z = -13; z <= 4; z++) {
    const length = 4 - z
    const width = 2 + Math.min(3, Math.floor(length / 3))
    for (let x = -width; x <= width; x++) {
      const fold = Math.abs(x)
      if (length > 13 && fold < length - 13 + Number(x < 0)) continue
      const y = 2 - Math.floor(fold / 2) - Math.floor(length / 6)
      cape.set(x, y - 1, z, redShade)
      cape.set(x, y, z, fold === width ? redShade : fold % 3 === 1 ? redLight : red)
      if (fold === width && length > 7) cape.set(x, y - 2, z, redShade)
    }
  }
  const tail = new VoxelGrid()
    .box(-1, -1, -4, 1, 1, 0, silver)
    .box(-1, -1, -7, 1, 0, -4, white)
    .box(0, -1, -10, 0, 0, -7, steel)
    .set(0, 0, -11, joint)

  return createVoxelWolfRig(
    size,
    ['#FFF5DC', redLight, red],
    (body, add) => {
      const hips = add(body, [0, 7.5, -1], torso)
      const h = add(hips, [0, 4.9, 7.2], head)
      add(h, [0, 2, 4], horn).name = 'horn'
      add(hips, [0, 3.5, 0], cape).name = 'cape'
      const frontLeft = add(hips, [2.65, 0, 4.6], leg(false))
      const frontRight = add(hips, [-2.65, 0, 4.6], leg(false))
      const rearLeft = add(hips, [2.65, 0, -5.1], leg(true))
      const rearRight = add(hips, [-2.65, 0, -5.1], leg(true))
      frontLeft.name = 'foreleg-left'
      frontRight.name = 'foreleg-right'
      rearLeft.name = 'hindleg-left'
      rearRight.name = 'hindleg-right'
      return {
        hips,
        head: h,
        jaw: add(h, [0, -1.6, 1.7], new VoxelGrid()
          .box(-1, -1, 0, 1, 0, 4, silver)
          .set(0, 0, 5, white)),
        front: [frontLeft, frontRight],
        rear: [rearLeft, rearRight],
        frontGrip: [0, -6.5, 3.8],
        tail: add(hips, [0, 1, -5.8], tail),
      }
    },
    {
      grid: new VoxelGrid()
        .box(-1, -1, -1, 1, 1, 3, redLight)
        .box(0, 0, 3, 0, 0, 5, '#F4BA55')
        .set(0, 0, 6, '#FFFFFF'),
      anchor: [0, 5, 14.5],
      travel: 0.95,
    }
  )
}

export function createJesmonVoxelRig() {
  const size = 0.076
  const white = '#F3F6FC'
  const alloy = '#B8C6DB'
  const steel = '#657B9F'
  const joint = '#26354D'
  const cyan = '#59DBF9'
  const red = '#C8213A'
  const redLight = '#F5464B'
  const redShade = '#851329'
  const bladeEdge = '#FFE197'
  const bladeCore = '#ED632E'

  const torso = new VoxelGrid()
    .box(-2, 0, -2, 2, 3, 2, alloy)
    .box(-1, 3, -1, 1, 5, 1, joint)
    .box(-3, 5, -2, 3, 9, 2, alloy)
    .box(-2, 8, -2, 2, 10, 1, white)
    .box(-1, 6, 2, 1, 8, 3, joint)
    .set(0, 7, 4, cyan)
    .set(0, 8, 4, '#CEF8FF')
    .set(0, 9, 3, white)
    .set(0, 5, 2, steel)
    .set(0, 3, 2, cyan)
  const head = new VoxelGrid()
    .box(-2, 0, -2, 2, 3, 1, alloy)
    .box(-1, 2, -2, 1, 4, 2, white)
    .box(-1, 0, 1, 1, 1, 3, white)
    .set(0, 0, 4, steel)
    .set(0, 2, 3, white)
    .set(0, 4, 2, white)
    .set(0, 5, 1, steel)
  for (const side of [-1, 1]) {
    torso
      .box(side * 2, 6, 2, side * 3, 8, 3, white)
      .set(side * 2, 5, 2, white)
      .set(side * 3, 8, 4, alloy)
      .box(side * 2, 0, 2, side * 3, 2, 2, steel)
      .set(side * 3, 1, 3, white)
    head
      .set(side, 1, 3, joint)
      .set(side, 2, 3, cyan)
      .set(side * 2, 2, 2, cyan)
      .box(side * 2, 3, -2, side * 2, 5, 1, white)
      .box(side * 3, 4, -3, side * 3, 5, -2, alloy)
      .set(side * 3, 6, -3, white)
      .set(side * 4, 7, -3, white)
      .set(side * 2, 0, 2, steel)
  }

  const arm = (side: number) => new VoxelGrid()
    .box(-1, -4, -1, 1, 0, 1, joint)
    .box(-1, -1, -1, 1, 1, 2, alloy)
    .box(side, 0, -1, side * 2, 2, 1, white)
    .box(side * 2, 2, -1, side * 2, 3, 0, alloy)
    .set(side * 3, 4, -1, white)
    .set(side * 3, 5, -1, cyan)
    .box(-1, -7, -1, 1, -5, 1, alloy)
    .box(side, -6, -1, side * 2, -4, 1, white)
    .set(side * 2, -5, 2, cyan)
    .box(-1, -8, 0, 1, -7, 1, joint)
    .set(side, -9, 1, steel)

  const armBlade = (side: number) => {
    const grid = new VoxelGrid()
    for (let step = 0; step <= 11; step++) {
      const x = side * Math.floor(step / 4)
      const z = Math.floor(step / 4)
      const y = -step
      grid.set(x, y, z, bladeCore)
      grid.set(x, y, z + 1, bladeEdge)
      if (step < 9) grid.set(x + side, y, z, step < 3 ? steel : redLight)
      if (step >= 2 && step < 8) grid.set(x + side, y, z + 1, red)
    }
    return grid.set(side * 3, -12, 3, bladeEdge)
  }

  const leg = (side: number) => new VoxelGrid()
    .box(-1, -5, -1, 1, 0, 1, joint)
    .box(-1, -3, 1, 1, -1, 2, alloy)
    .set(side, -3, 3, white)
    .box(-1, -7, -1, 1, -4, 2, steel)
    .box(-1, -6, 2, 1, -4, 2, white)
    .set(0, -6, 3, cyan)
    .box(-1, -10, -1, 1, -7, 1, alloy)
    .box(side, -10, 1, side, -6, 2, white)
    .set(side * 2, -8, 1, steel)
    .box(-1, -11, 0, 1, -10, 1, joint)
    .box(0, -11, 1, 0, -11, 4, white)
    .set(0, -11, 4, '#B6F2FC')

  const scarf = new VoxelGrid()
    .box(-2, 0, -2, 2, 1, 2, red)
    .box(-1, 0, 3, 1, 1, 3, redLight)
    .set(0, -1, 3, redShade)
  // The two ends share the knot and trail backward at different lengths.
  for (const side of [-1, 1]) {
    const length = side === 1 ? 13 : 9
    for (let step = 0; step <= length; step++) {
      const center = side * (1 + Math.floor(step * 0.55))
      const z = -2 - step
      const y = Math.floor(step / 3) - Math.max(0, step - 5)
      const width = step < 3 || step > length - 3 ? 1 : 2
      for (let x = -width; x <= width; x++) {
        if (step >= length - 2 && x === 0) continue
        scarf.set(center + x, y, z, x === side ? redLight : red)
        scarf.set(center + x, y - 1, z, redShade)
      }
    }
  }

  const tail = new VoxelGrid()
    .box(-1, -1, -4, 1, 0, 0, alloy)
    .box(0, -2, -7, 0, -1, -3, steel)
    .set(0, -2, -5, cyan)
  const tailBlade = new VoxelGrid()
  for (let step = 0; step <= 9; step++) {
    const x = -Math.floor(step / 3)
    const y = -1 - Math.floor(step / 3)
    tailBlade.set(x, y, -step, bladeEdge)
    if (step < 8) tailBlade.set(x, y + 1, -step, bladeCore)
    if (step > 1 && step < 7) tailBlade.set(x + 1, y, -step, red)
  }

  return createVoxelBipedRig(
    (body, add) => {
      const t = add(body, [0, 11.5, 0], torso)
      const h = add(t, [0, 10.6, 0.3], head)
      const left = add(t, [4, 8.35, 0.15], arm(1))
      const right = add(t, [-4, 8.35, 0.15], arm(-1))
      const tailJoint = add(t, [0, 1, -2.4], tail)
      add(left, [1.5, -4.4, 0.8], armBlade(1)).name = 'blade-left'
      add(right, [-1.5, -4.4, 0.8], armBlade(-1)).name = 'blade-right'
      add(tailJoint, [0, -1, -6], tailBlade).name = 'tail-blade'
      add(t, [0, 9.9, 0.1], scarf).name = 'scarf'
      return {
        torso: t,
        head: h,
        jaw: add(h, [0, -0.45, 1], new VoxelGrid().box(-1, 0, 0, 1, 0, 2, steel)),
        arms: [left, right],
        legs: [add(body, [2.1, 11.5, 0], leg(1)), add(body, [-2.1, 11.5, 0], leg(-1))],
        tail: tailJoint,
      }
    },
    {
      voxelSize: size,
      mouth: [0, 0.45, 7],
      chest: [0, 16, 10.3],
      grip: [0, 4.1, 8.6],
      special: createVoxelBipedProjectile({
        grid: new VoxelGrid()
          .box(-2, 0, 0, 2, 0, 3, red)
          .box(0, -2, 0, 0, 2, 3, cyan)
          .set(0, 0, 4, '#FFFFFF'),
        size,
        colors: ['#FFFFFF', red, cyan],
        joint: 'hand',
        origins: [[0, -0.35, 0.6]],
        range: 1,
        spin: 8,
      }),
    }
  )
}

export function createGammamonVoxelRig() {
  const size = 0.092
  const white = '#F5F9FC'
  const pearl = '#E1EAF4'
  const shadow = '#A8B8CD'
  const belly = '#8494AC'
  const blue = '#2852B7'
  const blueLight = '#4B78DF'
  const blueShade = '#1C337E'
  const horn = '#263448'
  const claw = '#302D59'
  const dark = '#171A2B'
  const gold = '#F9B82E'
  const lightGold = '#FFE96B'

  const torso = new VoxelGrid()
    .box(-2, 0, -2, 2, 5, 2, pearl)
    .box(-3, 1, -1, 3, 4, 1, white)
    .box(-2, 2, 1, 2, 3, 2, white)
    .box(-1, 0, 2, 1, 4, 3, belly)
    .box(-2, 1, 3, 2, 3, 3, belly)
    .box(-1, 2, 3, 1, 3, 3, '#A7B7CD')
    .box(-1, 5, -1, 1, 6, 1, pearl)
  const head = new VoxelGrid()
  for (let y = -2; y <= 8; y++) {
    for (let x = -6; x <= 6; x++) {
      for (let z = -4; z <= 4; z++) {
        const radius = (x / 5.65) ** 2 + ((y - 3) / 5.65) ** 2 + (z / 4.65) ** 2
        if (radius <= 1) head.set(x, y, z, y < 0 ? pearl : z < -1 ? pearl : white)
      }
    }
  }
  head
    .box(-2, -1, 3, 2, 1, 4, white)
    .box(-1, -1, 4, 1, 0, 5, pearl)
    .set(0, 8, 0, '#FFFFFF')
    .set(0, 9, -1, white)
  for (const side of [-1, 1]) {
    head
      .set(side * 5, 0, -1, pearl)
      .set(side * 6, 1, -1, white)
      .set(side * 6, 3, -2, pearl)
      .set(side * 5, 5, -2, white)
      .set(side * 4, 6, -3, pearl)
  }
  const eye = (side: number) => new VoxelGrid()
    .box(-1, 1, -1, 1, 3, 0, dark)
    .box(-1, 1, 0, 1, 3, 0, gold)
    .box(side * 2, 1, -1, side * 2, 3, -1, '#6B542B')
    .set(0, 0, 0, '#8F5B24')
    .set(0, 4, 0, dark)
    .box(0, 1, 0, 0, 3, 0, dark)
    .set(side, 1, 0, lightGold)
    .set(-side, 1, 0, lightGold)
    .set(-side, 3, 0, '#FFFFFF')
  const browHorn = (side: number) => new VoxelGrid()
    .box(0, 0, -1, side, 1, 0, horn)
    .set(side, 1, 0, '#4C5C77')
    .box(side, 2, -1, side, 3, -1, horn)
    .set(side, 4, -1, '#4C5C77')
  const bandana = new VoxelGrid()
    .box(-2, 0, -2, 2, 1, 2, blue)
    .box(-3, 1, -1, 3, 1, 2, blue)
    .box(-2, 1, 3, 2, 1, 3, blueLight)
    .box(-2, 0, 3, 2, 0, 3, blue)
    .box(-1, -1, 3, 1, -1, 3, blue)
    .set(0, -2, 3, blueShade)
    .set(0, 0, 4, blueLight)
    .box(0, 0, -4, 1, 1, -2, blueShade)
    .set(2, 0, -5, blue)

  const arm = (side: number) => {
    const grid = new VoxelGrid()
    for (let drop = 0; drop <= 6; drop++) {
      const x = side * Math.floor(drop / 2)
      grid.box(x - 1, -drop, -1, x + 1, -drop, 1, pearl)
      grid.set(x, -drop, 1, white)
    }
    grid.set(side * 3, -7, 1, claw)
    grid.set(side * 4, -7, 0, claw)
    if (side === 1) grid.box(2, -5, -1, 4, -5, 1, '#B84454')
    return grid
  }
  const leg = (side: number) => new VoxelGrid()
    .box(-1, -2, -1, 1, 0, 1, white)
    .box(-1, -4, -1, 1, -2, 1, pearl)
    .set(side, -3, 1, white)
    .box(-1, -5, 0, 1, -4, 2, white)
    .set(-1, -5, 3, claw)
    .set(0, -5, 3, '#4B4473')
    .set(1, -5, 3, claw)

  return createVoxelBipedRig(
    (body, add) => {
      const t = add(body, [0, 5.5, 0], torso)
      const h = add(t, [0, 6.9, 0.1], head)
      add(t, [0, 4.4, 0.4], bandana).name = 'bandana'
      add(h, [2.55, 0.8, 4.8], eye(1)).name = 'eye-left'
      add(h, [-2.55, 0.8, 4.8], eye(-1)).name = 'eye-right'
      add(h, [3, 5, 2.1], browHorn(1)).name = 'horn-left'
      add(h, [-3, 5, 2.1], browHorn(-1)).name = 'horn-right'
      add(h, [0, 1, 4.5], new VoxelGrid()
        .box(0, 0, 0, 0, 0, 1, horn)
        .set(0, 1, 1, '#4C5C77')).name = 'nose-horn'
      return {
        torso: t,
        head: h,
        jaw: add(h, [0, -1.8, 1.65], new VoxelGrid()
          .box(-2, 0, 0, 2, 0, 2, pearl)
          .box(-1, 0, 3, 1, 0, 3, white)
          .set(0, 0, 3, shadow)),
        arms: [add(t, [3.05, 4.1, 0.1], arm(1)), add(t, [-3.05, 4.1, 0.1], arm(-1))],
        legs: [add(body, [2.1, 5.5, 0], leg(1)), add(body, [-2.1, 5.5, 0], leg(-1))],
        tail: add(t, [0, 1, -2], new VoxelGrid()
          .box(-1, -1, -3, 1, 1, 0, pearl)
          .box(0, 0, -5, 0, 1, -2, white)
          .set(0, 1, -6, shadow)),
      }
    },
    {
      voxelSize: size,
      mouth: [0, -0.9, 7.9],
      chest: [0, 8, 9.6],
      grip: [0, 1.9, 8.4],
      special: createVoxelBipedProjectile({
        grid: new VoxelGrid()
          .box(-1, -1, -1, 1, 1, 3, blueLight)
          .box(0, 0, 3, 0, 0, 5, lightGold)
          .set(0, 0, 6, '#FFFFFF'),
        size,
        colors: ['#FFFFFF', blueLight, lightGold],
        joint: 'head',
        origins: [[0, 0.25, 0.55]],
        range: 1,
        spin: 8,
      }),
    }
  )
}
