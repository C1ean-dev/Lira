import { createVoxelBipedProjectile } from './voxelBipedProjectile'
import { createVoxelBipedRig } from './voxelBipedRig'
import { VoxelGrid } from './voxelBuilder'
import { createVoxelWolfRig } from './voxelWolfRig'

export function createRenamonVoxelRig() {
  const size = 0.086
  const gold = '#FACC15'
  const goldShade = '#EAB308'
  const cream = '#FEF9C3'
  const white = '#FFFFFF'
  const violet = '#7E22CE'

  const torso = new VoxelGrid()
    .box(-2, 0, -2, 2, 7, 2, gold)
    .box(-2, 3, 2, 2, 6, 3, cream)
    .set(0, 5, 4, white)

  const head = new VoxelGrid()
    .box(-3, 0, -2, 3, 4, 2, gold)
    .box(-2, 1, 2, 2, 3, 5, gold)
    .box(-1, 2, 5, 1, 3, 6, cream)
    .set(0, 3, 6, '#0F172A')
  for (const side of [-1, 1]) {
    head.box(side * 2, 2, 2, side * 3, 3, 3, '#0F172A')
    head.set(side * 2, 2, 3, '#38BDF8')
    head.set(side * 2, 3, 3, white)
    // Tall pointed fox ears with violet tips
    head.box(side * 2, 5, -1, side * 3, 8, 0, gold)
    head.set(side * 3, 9, 0, violet)
  }

  const arm = () =>
    new VoxelGrid()
      .box(-1, -4, -1, 1, 0, 1, gold)
      // Long violet fingerless gauntlets with Yin-Yang white paws
      .box(-1, -7, -1, 1, -4, 2, violet)
      .box(-1, -7, 2, 1, -6, 3, white)

  const leg = () =>
    new VoxelGrid()
      .box(-1, -4, -1, 1, 0, 1, gold)
      .box(-1, -7, -1, 1, -4, 2, goldShade)
      .box(-1, -7, 2, 1, -6, 3, cream)

  const tail = new VoxelGrid()
    .box(-1, 0, -4, 1, 2, 0, gold)
    .box(-1, 1, -7, 1, 3, -4, cream)
    .set(0, 3, -8, white)

  return createVoxelBipedRig(
    (body, add) => {
      const t = add(body, [0, 7.5, 0], torso)
      const h = add(t, [0, 7.6, 0.4], head)
      const jaw = add(h, [0, 0.4, 1.0], new VoxelGrid().box(-1, 0, 0, 1, 0, 4, cream))
      return {
        torso: t,
        head: h,
        jaw,
        arms: [add(t, [3.1, 6.2, 0.2], arm()), add(t, [-3.1, 6.2, 0.2], arm())],
        legs: [add(body, [2.0, 7.5, 0], leg()), add(body, [-2.0, 7.5, 0], leg())],
        tail: add(t, [0, 1.4, -2.3], tail),
      }
    },
    {
      voxelSize: size,
      mouth: [0, 0.5, 8.2],
      chest: [0, 11.8, 9.6],
      grip: [0, 3.6, 8.8],
      special: createVoxelBipedProjectile({
        grid: new VoxelGrid()
          .box(-2, 0, -1, 2, 0, 2, '#A5F3FC')
          .box(0, -2, 0, 0, 2, 2, white)
          .set(0, 0, 3, '#38BDF8'),
        size,
        colors: ['#FFFFFF', '#A5F3FC', '#38BDF8'],
        joint: 'torso',
        origins: [
          [0.2, 0.46, 0.56],
          [-0.2, 0.46, 0.56],
        ],
        range: 0.94,
        spin: 8,
      }),
    }
  )
}

export function createKyubimonVoxelRig() {
  const gold = '#FACC15'
  const cream = '#FEF9C3'
  const flame = '#F97316'
  const red = '#DC2626'

  const hips = new VoxelGrid()
    .box(-3, -2, -3, 3, 3, 7, gold)
    .box(-3, 2, 4, 3, 4, 8, cream)
    .box(-2, 3, 5, 2, 5, 8, flame)

  const head = new VoxelGrid()
    .box(-3, -1, -2, 3, 4, 2, gold)
    .box(-2, 0, 2, 2, 3, 5, gold)
    .set(0, 2, 6, '#0F172A')
  for (const side of [-1, 1]) {
    head.box(side * 2, 2, 2, side * 3, 3, 3, '#0F172A')
    head.set(side * 2, 2, 3, red)
    head.set(side * 2, 3, 3, '#FFFFFF')
    head.box(side * 2, 4, -2, side * 3, 8, 0, gold)
    head.set(side * 3, 9, 0, flame)
  }

  const paw = () =>
    new VoxelGrid()
      .box(-1, -4, -1, 1, 1, 1, gold)
      .box(-1, -7, -1, 1, -4, 2, '#38BDF8')
      .set(0, -7, 3, '#FFFFFF')

  const nineTails = new VoxelGrid()
  for (const side of [-2, -1, 0, 1, 2]) {
    nineTails.box(side * 2, 0, -5, side * 2, 3, 0, gold)
    nineTails.box(side * 2, 3, -7, side * 2, 4, -5, cream)
    nineTails.set(side * 2, 5, -7, '#38BDF8')
  }

  return createVoxelWolfRig(
    0.08,
    ['#FFFFFF', '#67E8F9', '#2563EB'],
    (body, add) => {
      const hGrid = add(body, [0, 7.5, -4.4], hips)
      const headGroup = add(hGrid, [0, 5.0, 9.6], head)
      const jaw = add(headGroup, [0, -0.5, 1.2], new VoxelGrid().box(-1, -1, 0, 1, 0, 4, cream))
      return {
        hips: hGrid,
        head: headGroup,
        jaw,
        frontGrip: [0, -4.8, 3.6],
        front: [add(hGrid, [2.7, 0, 7.6], paw()), add(hGrid, [-2.7, 0, 7.6], paw())],
        rear: [add(hGrid, [2.5, 0, -2.5], paw()), add(hGrid, [-2.5, 0, -2.5], paw())],
        tail: add(hGrid, [0, 1.8, -3.5], nineTails),
      }
    },
    {
      grid: new VoxelGrid().box(-1, -1, -2, 1, 1, 3, '#38BDF8').box(0, 0, 2, 0, 0, 5, '#FFFFFF'),
      anchor: [0, 6.2, 17.0],
      travel: 0.62,
    }
  )
}

function createFoxShrineRig(isMega: boolean) {
  const size = 0.078
  const robe = isMega ? '#7E22CE' : '#F8FAFC'
  const trim = isMega ? '#F59E0B' : '#9333EA'
  const gold = '#FACC15'
  const red = '#DC2626'

  const torso = new VoxelGrid()
    .box(-3, -2, -2, 3, 8, 2, robe)
    .box(-4, 5, -2, 4, 8, 2, trim)
    .box(-2, 2, 2, 2, 7, 3, isMega ? gold : '#F1F5F9')
    .set(0, 5, 4, red)

  const head = new VoxelGrid()
    .box(-2, 0, -2, 2, 4, 2, '#FFE4C4')
    .box(-2, 4, -2, 2, 6, 3, gold)
    .box(0, 4, 3, 0, 5, 5, gold)
  for (const side of [-1, 1]) {
    head.set(side * 2, 2, 2, '#0F172A').set(side * 2, 3, 2, '#38BDF8')
    head.box(side * 2, 6, -1, side * 3, 9, 0, gold)
  }

  const sleeveArm = (side: number) => {
    const g = new VoxelGrid().box(0, -6, -1, side * 2, 0, 1, robe).box(0, -6, 0, side, -5, 2, trim)
    if (isMega && side === 1) {
      // Sakuyamon Kongou Shakujou staff
      g.box(0, -8, 2, 0, 3, 2, gold).set(0, 4, 2, '#FFFFFF')
    }
    return g
  }

  const leg = () =>
    new VoxelGrid()
      .box(-1, -5, -1, 1, 0, 1, robe)
      .box(-1, -7, -1, 1, -5, 2, trim)

  const mandala = new VoxelGrid()
  for (let i = -3; i <= 3; i++) {
    mandala.set(i, 3, 0, gold).set(i, -3, 0, gold)
    mandala.set(-3, i, 0, '#E879F9').set(3, i, 0, '#E879F9')
  }
  mandala.box(-1, -1, 0, 1, 1, 2, '#FFFFFF')

  return createVoxelBipedRig(
    (body, add) => {
      const t = add(body, [0, 7.5, 0], torso)
      const h = add(t, [0, 8.8, 0.3], head)
      const jaw = add(h, [0, 0.3, 0.8], new VoxelGrid().box(-1, 0, 0, 1, 0, 2, '#FFE4C4'))
      return {
        torso: t,
        head: h,
        jaw,
        arms: [add(t, [3.8, 7.2, 0.2], sleeveArm(1)), add(t, [-3.8, 7.2, 0.2], sleeveArm(-1))],
        legs: [add(body, [2.0, 7.5, 0], leg()), add(body, [-2.0, 7.5, 0], leg())],
      }
    },
    {
      voxelSize: size,
      mouth: [0, 0.4, 8.0],
      chest: [0, 12.8, 9.6],
      grip: [0, 3.8, 9.0],
      special: createVoxelBipedProjectile({
        grid: mandala,
        size,
        colors: ['#FFFFFF', '#E879F9', '#F59E0B'],
        joint: 'torso',
        origins: [[0, 0.5, 0.56]],
        range: 0.96,
        spin: 2.5,
      }),
    }
  )
}

export const createTaomonVoxelRig = () => createFoxShrineRig(false)
export const createSakuyamonVoxelRig = () => createFoxShrineRig(true)
