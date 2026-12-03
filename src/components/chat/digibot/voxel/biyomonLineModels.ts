import { createRoundVoxelRig } from './koromonModel'
import { createVoxelBipedProjectile } from './voxelBipedProjectile'
import { createVoxelBipedRig } from './voxelBipedRig'
import { VoxelGrid } from './voxelBuilder'
import { ellipsoid, named, voxelLine } from './voxelSculpt'

type EnergyColors = readonly [core: string, mid: string, edge: string]

export function createYokomonVoxelRig() {
  const pink = '#F472B6'
  const pinkLight = '#FBCFE8'
  const pinkDark = '#DB2777'
  const leaf = '#22C55E'
  const leafDark = '#15803D'
  const lotus = '#38BDF8'
  const lotusDeep = '#2563EB'
  const gold = '#FACC15'
  const mouth = '#7F1D1D'
  const tongue = '#FB7185'

  const body = new VoxelGrid()
    .box(-3, 1, -3, 3, 7, 3, pink)
    .box(-4, 2, -2, 4, 6, 2, pink)
    .box(-2, 7, -2, 2, 8, 2, pinkLight)
    .box(-3, 0, -2, 3, 1, 2, pinkDark)
    // Lower jaw pocket + smooth bulb cheek contour (flush at z=3)
    .box(-1, 2, 2, 1, 2, 3, mouth)
    .box(-2, 3, 3, 2, 4, 3, pinkLight)
    // Green calyx + blooming blue lotus crown on head
    .box(-2, 8, -2, 2, 8, 2, leaf)
    .set(0, 9, 0, gold)
    .set(-1, 9, 0, leafDark)
    .set(1, 9, 0, leafDark)
    .set(0, 9, -1, leafDark)
    .set(0, 9, 1, leafDark)
    .set(-1, 9, -1, lotusDeep)
    .set(1, 9, -1, lotusDeep)
    .set(-1, 9, 1, lotusDeep)
    .set(1, 9, 1, lotusDeep)
    .set(-2, 10, 0, lotus)
    .set(2, 10, 0, lotus)
    .set(0, 10, -2, lotus)
    .set(0, 10, 2, lotus)

  for (const side of [-1, 1] as const) {
    body.clear(side * 3, 7, -3)
    // Root-like stubby bulb tentacles resting on ground
    body.box(side * 3, 0, -2, side * 4, 0, 2, pinkDark)
    body.set(side * 4, 0, 3, pink)
    // Big expressive sky-blue eyes flush on z=3 face
    body.box(side * 2, 4, 3, side * 3, 6, 3, '#0F172A')
    body.set(side * 2, 4, 3, '#38BDF8')
    body.set(side * 3, 4, 3, '#2563EB')
    body.set(side * 2, 6, 3, '#FFFFFF')
    body.set(side * 3, 5, 3, '#2563EB')
  }

  const jaw = new VoxelGrid()
    .box(-1, 0, 1, 1, 0, 1, '#E11D48')
    .box(-1, 0, 0, 1, 0, 0, tongue)

  const lotusPetal = (side: 1 | -1) =>
    new VoxelGrid()
      .box(0, 0, -1, side, 1, 1, lotusDeep)
      .box(side, 1, -1, side * 2, 2, 1, lotus)
      .set(side * 2, 3, 0, '#BAE6FD')

  return createRoundVoxelRig({
    body,
    jaw,
    ears: lotusPetal,
    bubbleColors: ['#FFFFFF', '#FBCFE8', '#EC4899'],
    bubbleTravel: 7.5,
  })
}

export function createBiyomonVoxelRig() {
  const size = 0.069
  const pink = '#EB85AD'
  const pinkLight = '#F7B2CC'
  const pinkDark = '#B85285'
  const cyan = '#73C9E3'
  const blue = '#3A8EC4'
  const gold = '#DA973E'
  const yellow = '#F6CE65'
  const dark = '#372646'

  const torso = ellipsoid(new VoxelGrid(), [0, 3.6, -0.35], [4.35, 4.05, 3.55], pink)
  ellipsoid(torso, [0, 3.4, 1.8], [3.2, 3.05, 2.02], pinkLight)
  voxelLine(torso, [0, 4.6, 3.5], [0, 6.9, 2.1], '#F9C4D6', 1.1)

  const head = ellipsoid(new VoxelGrid(), [0, 2.75, 0.3], [5.25, 5.1, 4.75], pink)
  ellipsoid(head, [0, 1.4, 2.8], [4.55, 3.3, 2.55], pinkLight)
  const crest = voxelLine(new VoxelGrid(), [0, 6.1, 0], [0, 9.2, -0.4], pinkDark, 1.55)
  voxelLine(crest, [0, 8.2, 0], [0, 10.55, -1.2], pink, 1.22)
  voxelLine(crest, [0, 10.2, -1.2], [-0.7, 11.5, -3.1], cyan, 1.12)
  voxelLine(crest, [-0.7, 11.5, -3.1], [-1.6, 11.25, -4.65], blue)

  for (const side of [-1, 1]) {
    ellipsoid(head, [side * 2.8, 3.1, 4.2], [1.63, 2.28, 1.31], dark)
    ellipsoid(head, [side * 2.78, 2.8, 4.8], [1.28, 1.65, 1.1], blue)
    head.set(side * 3, 2, 6, cyan).set(side * 2, 3, 6, dark)
      .set(side * 3, 3, 6, dark).set(side * 2, 4, 6, '#FFFAFC')
    voxelLine(head, [side * 3.6, 1, 4.35], [side * 4.65, 0.7, 3.4], '#DA709E')
    voxelLine(crest, [side, 6.65, 0], [side * 2.4, 8.95, -1.3], pinkLight, 1.07)
    voxelLine(crest, [side * 2.4, 8.95, -1.3], [side * 3.21, 9.4, -2.7], cyan)
  }

  const beak = ellipsoid(new VoxelGrid(), [0, 0.65, 1.1], [2.4, 1.7, 2.6], yellow)
  voxelLine(beak, [0, 1, 2], [0, 0, 3.8], '#FFE298', 1.08)
  beak.set(0, -1, 4, gold)
  const jaw = ellipsoid(new VoxelGrid(), [0, 0, 1.35], [1.87, 0.75, 2.25], gold)

  const wingArm = (side: number) => {
    const wing = ellipsoid(new VoxelGrid(), [side * 1.1, -1.9, -0.1], [2.0, 3.35, 1.8], pink)
    for (const [offset, tipY, tipZ] of [[0, -6, 2], [1, -7, 0], [2, -5, -2]]) {
      const tipX = side * (offset + 2)
      voxelLine(wing, [side * 1.65, -2.9, 0], [tipX, tipY + 1, tipZ], pinkLight, 1.18)
      voxelLine(wing, [tipX, tipY + 1, tipZ], [tipX, tipY, tipZ], cyan, 1.05)
      wing.set(tipX, tipY, tipZ - 1, blue)
    }
    return wing
  }

  const foot = () => {
    const leg = voxelLine(new VoxelGrid(), [0, 0, -0.35], [0, -5.2, 0.3], gold, 1.12)
    ellipsoid(leg, [0, -5.15, 0.95], [1.8, 1.3, 1.95], yellow)
    for (const toe of [-1, 0, 1]) {
      const tip = 4 - Math.abs(toe)
      voxelLine(leg, [toe, -5, 1], [toe * 2, -6, tip], yellow)
      leg.set(toe * 2, -6, tip + 1, '#FFF1CF')
    }
    return leg
  }
  const ankleRing = ellipsoid(new VoxelGrid(), [0, 0, 0], [1.65, 0.7, 1.65], '#A7ACBE')
  ankleRing.set(-1, 0, 1, '#DCE0E9').set(0, 0, 1, '#C8CAD6')

  const tail = new VoxelGrid()
  for (const feather of [-1, 0, 1]) {
    const x = feather * 3
    const tipY = 4 - Math.abs(feather)
    const tipZ = -8 + Math.abs(feather)
    voxelLine(tail, [feather, 0, 0], [x, tipY - 1, tipZ + 2], feather === 0 ? pinkLight : pinkDark, 1.28)
    voxelLine(tail, [x, tipY - 1, tipZ + 2], [x, tipY, tipZ], cyan, 1.12)
    tail.set(x, tipY, tipZ - 1, blue)
  }

  const twister = new VoxelGrid()
  for (let y = -3; y <= 3; y++) {
    const r = Math.abs(y) >= 2 ? 2 : 1
    twister.box(-r, y, -r, r, y, r, y % 2 === 0 ? '#34D399' : '#059669')
  }
  twister.box(0, -1, -1, 0, 1, 2, '#ECFDF5')

  return createVoxelBipedRig(
    (body, add) => {
      const t = add(body, [0, 6.5, 0], torso)
      const h = add(t, [0, 7.6, 0.45], head)
      named(add(h, [0, 0, 0], crest), 'crest-feathers')
      named(add(h, [0, 0, 4.65], beak), 'hooked-beak')
      const rightFoot = add(body, [2.35, 6.5, 0.25], foot())
      named(add(rightFoot, [0, -2, 0], ankleRing), 'ankle-ring')
      return {
        torso: t,
        head: h,
        jaw: add(h, [0, -1.34, 4.6], jaw),
        arms: [
          named(add(t, [3.35, 5.45, 0.1], wingArm(1)), 'feathered-wing'),
          named(add(t, [-3.35, 5.45, 0.1], wingArm(-1)), 'feathered-wing'),
        ],
        legs: [rightFoot, add(body, [-2.35, 6.5, 0.25], foot())],
        tail: named(add(t, [0, 1.5, -2.75], tail), 'fan-tail'),
      }
    },
    {
      voxelSize: size,
      mouth: [0, -0.65, 9.6],
      chest: [0, 10.3, 7.7],
      grip: [0, 3.6, 7.6],
      special: createVoxelBipedProjectile({
        grid: twister,
        size,
        colors: ['#ECFDF5', '#34D399', '#059669'],
        joint: 'torso',
        origins: [[0, 0.42, 0.56]],
        range: 0.9,
        spin: 6,
      }),
    }
  )
}

interface AvianDesign {
  tier: 'champion' | 'ultimate' | 'mega'
  voxelSize: number
  primary: string
  secondary: string
  deep: string
  belly: string
  beak: string
  crest: string
  claw: string
  eye: string
  energy: EnergyColors
  origins: [number, number, number][]
  spin: number
}

const BIRDRAMON: AvianDesign = {
  tier: 'champion',
  voxelSize: 0.076,
  primary: '#EA580C',
  secondary: '#F97316',
  deep: '#9A3412',
  belly: '#FEF3C7',
  beak: '#FACC15',
  crest: '#FDE047',
  claw: '#FFFBEB',
  eye: '#38BDF8',
  energy: ['#FFFBEB', '#FDBA74', '#DC2626'],
  origins: [
    [0.24, 0.48, 0.56],
    [-0.24, 0.48, 0.56],
  ],
  spin: 4,
}

const GARUDAMON: AvianDesign = {
  tier: 'ultimate',
  voxelSize: 0.079,
  primary: '#DC2626',
  secondary: '#EF4444',
  deep: '#7F1D1D',
  belly: '#FEF3C7',
  beak: '#F59E0B',
  crest: '#FACC15',
  claw: '#FFFBEB',
  eye: '#38BDF8',
  energy: ['#FFFBEB', '#F97316', '#DC2626'],
  origins: [[0, 0.54, 0.6]],
  spin: 5,
}

const PHOENIXMON: AvianDesign = {
  tier: 'mega',
  voxelSize: 0.074,
  primary: '#F59E0B',
  secondary: '#FBBF24',
  deep: '#B45309',
  belly: '#FEF08A',
  beak: '#FDE047',
  crest: '#DC2626',
  claw: '#FFFBEB',
  eye: '#38BDF8',
  energy: ['#FFFFFF', '#FDE047', '#F59E0B'],
  origins: [[0, 0.56, 0.6]],
  spin: 2.5,
}

function avianTorso(d: AvianDesign): VoxelGrid {
  const g = new VoxelGrid()
    .box(-3, 0, -2, 3, 8, 2, d.primary)
    .box(-4, 5, -2, 4, 8, 2, d.secondary)
    .box(-2, 8, -1, 2, 10, 1, d.primary)
    .box(-2, 1, 3, 2, 7, 3, d.belly)

  if (d.tier === 'ultimate') {
    // Garudamon dark tribal chest harness & crimson torso
    g.box(-3, 4, 3, 3, 6, 3, '#1E293B')
      .box(-2, 1, 3, 2, 4, 3, d.deep)
      .set(0, 5, 4, d.crest)
  } else if (d.tier === 'mega') {
    // Phoenixmon Holy Ring & crimson jewel chest
    g.box(-1, 3, 4, 1, 6, 4, d.crest)
      .box(-2, 0, 3, 2, 1, 3, '#FDE047')
      .set(0, 5, 4, '#FFFFFF')
  } else {
    // Birdramon blazing orange chest plumage
    g.box(-2, 3, 3, 2, 7, 3, d.secondary)
      .box(-1, 4, 4, 1, 6, 4, d.crest)
  }

  return g
}

function avianHead(d: AvianDesign): VoxelGrid {
  const g = new VoxelGrid()
    .box(-2, 0, -3, 2, 5, 2, d.primary)
    .box(-2, 1, 3, 2, 3, 4, d.beak)
    .box(-1, 2, 4, 1, 3, 6, d.beak)
    .box(0, 1, 6, 0, 2, 7, d.crest)
    .box(-1, 5, -4, 1, 7, -1, d.secondary)
    .box(0, 7, -6, 0, 9, -3, d.crest)

  for (const side of [-1, 1]) {
    g.box(side * 2, 3, 2, side * 2, 4, 3, '#0F172A')
    g.set(side * 2, 4, 3, d.eye)
    // Fierce crest horns / helmet side plumes
    g.box(side * 2, 5, -2, side * 3, 7, 0, d.crest)
  }

  if (d.tier === 'mega') {
    // Phoenixmon golden crown helmet with ruby gem (above eyes at y=5..6)
    g.box(-2, 5, 1, 2, 6, 3, '#FDE047')
      .set(0, 5, 4, d.crest)
  }
  return g
}

function avianArm(d: AvianDesign, side: number): VoxelGrid {
  if (d.tier === 'ultimate') {
    // Muscular crimson warrior arm + tribal band + 3 claws
    return new VoxelGrid()
      .box(-1, -4, -1, 1, 1, 1, d.primary)
      .box(-1, -7, 0, 1, -4, 2, d.deep)
      .box(-1, -6, 0, 1, -5, 2, d.belly)
      .set(-1, -7, 3, d.claw)
      .set(0, -7, 3, d.claw)
      .set(1, -7, 3, d.claw)
  }
  // Small secondary bird wing-arm for Birdramon / Phoenixmon
  return new VoxelGrid()
    .box(0, -3, -1, side, 0, 1, d.primary)
    .box(side, -4, -1, side * 2, -2, 1, d.secondary)
    .set(side * 2, -5, 0, d.crest)
}

function avianLeg(d: AvianDesign): VoxelGrid {
  const g = new VoxelGrid()
    .box(-1, -4, -1, 1, 0, 1, d.deep)
    .box(-1, -6, -1, 1, -4, 1, d.beak)
    .box(-1, -7, -1, 1, -6, 3, d.beak)
    .set(-1, -7, 4, d.claw)
    .set(0, -7, 4, d.claw)
    .set(1, -7, 4, d.claw)
  if (d.tier === 'ultimate') {
    g.box(-1, -4, -1, 1, -3, 1, d.belly)
  } else if (d.tier === 'mega') {
    // Golden Holy Ring around ankle
    g.box(-1, -4, -1, 1, -4, 1, '#FDE047')
  }
  return g
}

function avianWing(d: AvianDesign, side: number): VoxelGrid {
  const g = new VoxelGrid()
  const tiers = d.tier === 'mega' ? 2 : 1
  for (let tier = 0; tier < tiers; tier++) {
    const span = (d.tier === 'champion' ? 13 : 12) - tier * 3
    for (let x = 0; x <= span; x++) {
      const y = Math.floor(x * (0.68 - tier * 0.3)) - tier * 4
      const z = -Math.floor(x / 4) - tier
      const bottom = y - Math.min(x + 2, 5) + (x > 5 ? x % 2 : 0)
      g.box(side * x, bottom, z, side * x, y, z, tier === 1 ? d.crest : d.secondary)
      g.set(side * x, y, z, d.tier === 'mega' ? '#FEF08A' : d.crest)
      g.set(side * x, bottom, z, tier === 1 ? '#DC2626' : d.deep)
    }
  }
  return g
}

function avianTail(d: AvianDesign): VoxelGrid {
  const g = new VoxelGrid()
  for (let x = -2; x <= 2; x++) {
    const end = -9 + Math.abs(x)
    g.box(x, -1, end, x, 0, -2, d.primary)
    g.set(x, 0, end, d.crest)
    if (d.tier === 'mega' && Math.abs(x) <= 1) {
      g.box(x, 1, end - 2, x, 1, end, '#DC2626')
    }
  }
  return g
}

function avianEffect(d: AvianDesign): VoxelGrid {
  const [core, mid, edge] = d.energy
  const g = new VoxelGrid()
  if (d.tier === 'champion') {
    // Meteor fireball
    return g
      .box(-2, -1, -2, 2, 1, 2, mid)
      .box(-1, -2, -1, 1, 2, 1, edge)
      .box(-1, -1, 2, 1, 1, 3, core)
  }
  if (d.tier === 'ultimate') {
    // Wing Blade crescent
    for (let x = -4; x <= 4; x++) {
      const z = 3 - Math.floor(Math.abs(x) * 0.8)
      g.box(x, -1, z - 1, x, 1, z, Math.abs(x) <= 1 ? core : mid)
      g.set(x, 0, z - 2, edge)
    }
    return g
  }
  // Phoenixmon Starlight Explosion starburst cross
  return g
    .box(-1, -1, -1, 1, 1, 1, core)
    .box(-4, 0, 0, 4, 0, 0, mid)
    .box(0, -4, 0, 0, 4, 0, mid)
    .box(0, 0, -4, 0, 0, 4, core)
    .set(-4, 0, 0, edge)
    .set(4, 0, 0, edge)
    .set(0, -4, 0, edge)
    .set(0, 4, 0, edge)
}

function createAvianVoxelRig(d: AvianDesign) {
  return createVoxelBipedRig(
    (body, add) => {
      const torso = add(body, [0, 7.5, 0], avianTorso(d))
      const head = add(torso, [0, 10.2, 0.8], avianHead(d))
      const jaw = add(
        head,
        [0, 0.6, 1.3],
        new VoxelGrid().box(-1, -1, 0, 1, 0, 4, d.beak).set(0, 0, 3, '#8E2B2B')
      )

      return {
        torso,
        head,
        jaw,
        arms: [
          add(torso, [3.5, 6.2, 0.4], avianArm(d, 1)),
          add(torso, [-3.5, 6.2, 0.4], avianArm(d, -1)),
        ],
        legs: [
          add(body, [2.5, 7.5, 0], avianLeg(d)),
          add(body, [-2.5, 7.5, 0], avianLeg(d)),
        ],
        wings: [
          add(torso, [2.9, 8.0, -3.2], avianWing(d, 1)),
          add(torso, [-2.9, 8.0, -3.2], avianWing(d, -1)),
        ],
        tail: add(torso, [0, 1.8, -2.5], avianTail(d)),
      }
    },
    {
      voxelSize: d.voxelSize,
      mouth: [0, 0.55, 9.0],
      chest: [0, 13.0, 10.4],
      grip: [0, 3.6, 9.2],
      special: createVoxelBipedProjectile({
        grid: avianEffect(d),
        size: d.voxelSize,
        colors: d.energy,
        joint: 'torso',
        origins: d.origins,
        range: 0.92,
        spin: d.spin,
      }),
    }
  )
}

export const createBirdramonVoxelRig = () => createAvianVoxelRig(BIRDRAMON)
export const createGarudamonVoxelRig = () => createAvianVoxelRig(GARUDAMON)
export const createPhoenixmonVoxelRig = () => createAvianVoxelRig(PHOENIXMON)
