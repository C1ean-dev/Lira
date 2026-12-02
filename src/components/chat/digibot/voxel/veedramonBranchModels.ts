import { createVoxelBipedProjectile } from './voxelBipedProjectile'
import { createVoxelBipedRig } from './voxelBipedRig'
import { VoxelGrid } from './voxelBuilder'

type EnergyColors = readonly [core: string, mid: string, edge: string]

interface VeedramonDesign {
  tier: 'champion' | 'ultimate' | 'mega'
  voxelSize: number
  skin: string
  skinLight: string
  belly: string
  armor: string
  shadow: string
  accent: string
  eye: string
  white: string
  blade?: string
  wingMembrane?: string
  wingTrim?: string
  colors: EnergyColors
  joint: 'head' | 'torso'
  origin: [number, number, number]
  spin: number
}

const VEEDRAMON: VeedramonDesign = {
  tier: 'champion',
  voxelSize: 0.083,
  skin: '#2563EB',
  skinLight: '#3B82F6',
  belly: '#EFF6FF',
  armor: '#1D4ED8',
  shadow: '#1E3A8A',
  accent: '#FACC15',
  eye: '#EF4444',
  white: '#FFFFFF',
  colors: ['#FFFBEB', '#FDBA74', '#EF4444'],
  joint: 'head',
  origin: [0, 0.25, 0.56],
  spin: 0,
}

const AERO_VEEDRAMON: VeedramonDesign = {
  tier: 'ultimate',
  voxelSize: 0.08,
  skin: '#1D4ED8',
  skinLight: '#38BDF8',
  belly: '#EFF6FF',
  armor: '#1E40AF',
  shadow: '#172554',
  accent: '#FBBF24',
  eye: '#EF4444',
  white: '#F8FAFC',
  blade: '#BAE6FD',
  wingMembrane: '#DC2626',
  wingTrim: '#7F1D1D',
  colors: ['#F0FDFA', '#38BDF8', '#2563EB'],
  joint: 'torso',
  origin: [0, 0.52, 0.58],
  spin: 1.8,
}

const ULFORCE_VEEDRAMON: VeedramonDesign = {
  tier: 'mega',
  voxelSize: 0.078,
  skin: '#1E40AF',
  skinLight: '#2563EB',
  belly: '#E2E8F0',
  armor: '#1D4ED8',
  shadow: '#0F172A',
  accent: '#F59E0B',
  eye: '#FACC15',
  white: '#FFFFFF',
  blade: '#67E8F9',
  wingMembrane: '#38BDF8',
  wingTrim: '#94A3B8',
  colors: ['#FFFFFF', '#67E8F9', '#2563EB'],
  joint: 'torso',
  origin: [0, 0.56, 0.62],
  spin: 1.2,
}

function buildTorso(d: VeedramonDesign): VoxelGrid {
  const g = new VoxelGrid()
    .box(-3, 0, -2, 3, 8, 2, d.skin)
    .box(-4, 5, -2, 4, 8, 2, d.armor)
    .box(-2, 8, -1, 2, 10, 1, d.skin)
    .box(0, 1, -3, 0, 8, -3, d.shadow)

  if (d.tier === 'mega') {
    // Royal Knight Digizoid chest plate + bold golden V armor
    g.box(-3, 2, 3, 3, 7, 3, d.armor)
      .box(-2, 0, 3, 2, 2, 3, d.shadow)
      .box(-1, 3, 4, 1, 5, 4, d.white)
    for (let dy = 0; dy <= 3; dy++) {
      g.set(-dy, 4 + dy, 4, d.accent)
      g.set(dy, 4 + dy, 4, d.accent)
    }
    g.set(0, 4, 4, '#FDE047')
    for (const side of [-1, 1]) {
      g.box(side * 3, 6, -2, side * 5, 9, 2, d.armor)
      g.box(side * 4, 8, -1, side * 5, 9, 1, d.accent)
    }
  } else {
    // White dragon belly with bold V chest emblem
    g.box(-2, 1, 3, 2, 7, 3, d.belly)
    for (let dy = 0; dy <= 2; dy++) {
      g.set(-dy, 4 + dy, 4, d.armor)
      g.set(dy, 4 + dy, 4, d.armor)
    }
    g.set(0, 4, 4, d.shadow)
  }

  return g
}

function buildHead(d: VeedramonDesign): VoxelGrid {
  const g = new VoxelGrid()
    .box(-3, 1, -3, 3, 6, 2, d.skin)
    .box(-2, 6, -2, 2, 7, 2, d.skinLight)
    .box(-2, 2, 3, 2, 4, 6, d.skin)
    .box(-1, 2, 7, 1, 3, 7, d.skinLight)
    .box(-2, 1, 3, 2, 1, 6, d.belly)
    .box(-2, 5, 3, 2, 5, 4, d.skinLight)
    .set(0, 3, 7, d.shadow)

  // Nasal horn
  g.box(0, 5, 5, 0, 6, 6, d.white)
  if (d.tier !== 'champion') {
    g.set(0, 7, 6, d.white)
  }

  // Head V-crest (golden crown on AeroVeedramon & UlforceVeedramon)
  if (d.tier === 'champion') {
    g.set(-1, 7, 2, d.skinLight).set(1, 7, 2, d.skinLight).set(0, 6, 3, d.accent)
  } else {
    const crestColor = d.tier === 'mega' ? '#FDE047' : d.accent
    g.box(-1, 6, 3, 1, 6, 3, d.accent)
    for (let i = 1; i <= (d.tier === 'mega' ? 4 : 3); i++) {
      g.set(-i, 6 + i, 2, crestColor)
      g.set(i, 6 + i, 2, crestColor)
    }
  }

  // Eyes + swept dragon ear fins
  for (const side of [-1, 1]) {
    g.clear(side * 3, 6, -3)
    g.box(side * 3, 2, 1, side * 3, 4, 3, d.shadow)
    g.set(side * 3, 3, 3, d.eye)
    g.set(side * 3, 4, 3, d.white)

    // Swept-back pointed dragon ears
    g.box(side * 3, 5, -3, side * 4, 6, -2, d.armor)
    g.box(side * 4, 6, -5, side * 4, 7, -3, d.skin)
    g.set(side * 4, 8, -6, d.skinLight)
    if (d.tier === 'mega') {
      g.box(side * 2, 2, 3, side * 2, 3, 4, d.white)
    }
  }

  return g
}

function buildArm(d: VeedramonDesign, side: number): VoxelGrid {
  const g = new VoxelGrid()
    .box(-1, -4, -1, 1, 1, 1, d.skin)
    .box(-1, -7, 0, 1, -4, 2, d.armor)
    .box(side, -6, 0, side * 2, -4, 2, d.shadow)
    .box(-1, -7, 2, 1, -6, 3, d.white)
  g.set(-1, -7, 4, d.white).set(1, -7, 4, d.white)

  if (d.tier === 'ultimate' && d.blade) {
    // Wing-fin blade along back of forearm
    g.box(side, -6, -2, side, -2, -1, d.blade)
    g.set(side, -7, -2, d.white)
  }

  if (d.tier === 'mega' && d.blade) {
    // Royal Knight gauntlet + glowing Ulforce V-Bracelet Saber projecting forward on arm
    g.box(-1, -6, 0, 1, -3, 2, d.accent)
    if (side === 1) {
      g.box(0, -6, 3, 0, -5, 8, d.blade)
      g.box(0, -5, 4, 0, -5, 7, d.white)
      g.set(0, -6, 9, d.white)
    } else {
      g.box(side * 2, -6, 1, side * 2, -4, 3, d.blade)
    }
  }

  return g
}

function buildLeg(d: VeedramonDesign): VoxelGrid {
  const g = new VoxelGrid()
    .box(-2, -4, -2, 2, 0, 2, d.skin)
    .box(-1, -6, -1, 1, -4, 1, d.shadow)
    .box(-2, -8, -1, 2, -6, 2, d.armor)
    .box(-2, -8, 2, 2, -7, 4, d.skin)
  if (d.tier === 'mega') {
    g.box(-1, -6, 2, 1, -3, 2, d.accent)
    g.set(0, -7, 4, d.white)
  }
  for (const x of [-2, 0, 2]) {
    g.set(x, -8, 5, d.white)
  }
  return g
}

function buildWing(d: VeedramonDesign, side: number): VoxelGrid {
  const g = new VoxelGrid()
  const membrane = d.wingMembrane ?? d.skinLight
  const trim = d.wingTrim ?? d.shadow
  const span = d.tier === 'mega' ? 12 : 10

  for (let x = 0; x <= span; x++) {
    const y = Math.floor(x * 0.72)
    const z = -Math.floor(x / 3)
    const bottom = y - Math.min(x + 2, 6) + (x > 4 ? x % 2 : 0)
    g.box(side * x, bottom, z, side * x, y, z, membrane)
    g.set(side * x, y, z, d.tier === 'mega' ? d.white : d.armor)
    g.set(side * x, bottom, z, trim)
    if (d.tier === 'mega' && x >= 6) {
      g.set(side * x, bottom + 1, z, d.blade ?? d.white)
    }
  }
  return g
}

function buildTail(d: VeedramonDesign): VoxelGrid {
  const g = new VoxelGrid()
    .box(-1, -1, -4, 1, 1, 0, d.skin)
    .box(-1, 0, -7, 1, 1, -4, d.armor)
    .box(0, 1, -9, 0, 2, -7, d.skinLight)
  if (d.tier !== 'champion') {
    g.box(-1, 2, -10, 1, 2, -9, d.accent)
  }
  return g
}

function buildSpecialEffect(d: VeedramonDesign): VoxelGrid {
  const [core, mid, edge] = d.colors
  const g = new VoxelGrid()
  // Signature V-shaped wave / energy crest blast
  for (let i = 0; i <= 4; i++) {
    g.box(-i, i, -1, -i, i + 1, 2, i <= 1 ? core : mid)
    g.box(i, i, -1, i, i + 1, 2, i <= 1 ? core : mid)
    g.set(-i, i - 1, -2, edge)
    g.set(i, i - 1, -2, edge)
  }
  g.box(0, -1, 1, 0, 1, 4, core)
  return g
}

function createVeedramonFamilyRig(d: VeedramonDesign) {
  return createVoxelBipedRig(
    (body, add) => {
      const torso = add(body, [0, 8.5, 0], buildTorso(d))
      const head = add(torso, [0, 10.1, 0.6], buildHead(d))
      const jaw = add(
        head,
        [0, 0.5, 1.0],
        new VoxelGrid()
          .box(-2, -1, 0, 2, 0, 5, d.belly)
          .box(-1, -1, 5, 1, 0, 6, d.white)
          .box(-1, 0, 2, 1, 0, 4, '#8E2B2B')
      )

      return {
        torso,
        head,
        jaw,
        arms: [
          add(torso, [4.3, 7.6, 0.1], buildArm(d, 1)),
          add(torso, [-4.3, 7.6, 0.1], buildArm(d, -1)),
        ],
        legs: [
          add(body, [3.0, 8.5, 0], buildLeg(d)),
          add(body, [-3.0, 8.5, 0], buildLeg(d)),
        ],
        tail: add(torso, [0, 1.8, -3.2], buildTail(d)),
        wings:
          d.tier === 'champion'
            ? undefined
            : [
                add(torso, [2.8, 8.5, -3.2], buildWing(d, 1)),
                add(torso, [-2.8, 8.5, -3.2], buildWing(d, -1)),
              ],
      }
    },
    {
      voxelSize: d.voxelSize,
      mouth: [0, 0.6, 9.2],
      chest: [0, 14.4, 10.8],
      grip: [0, 4.0, 10.1],
      special: createVoxelBipedProjectile({
        grid: buildSpecialEffect(d),
        size: d.voxelSize,
        colors: d.colors,
        joint: d.joint,
        origins: [d.origin],
        range: d.tier === 'mega' ? 1.0 : 0.95,
        spin: d.spin,
      }),
    }
  )
}

export const createVeedramonVoxelRig = () => createVeedramonFamilyRig(VEEDRAMON)
export const createAeroVeedramonVoxelRig = () => createVeedramonFamilyRig(AERO_VEEDRAMON)
export const createUlforceVeedramonVoxelRig = () => createVeedramonFamilyRig(ULFORCE_VEEDRAMON)
