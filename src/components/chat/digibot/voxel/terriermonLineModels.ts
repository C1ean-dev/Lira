import { createVoxelBipedProjectile } from './voxelBipedProjectile'
import { createVoxelBipedRig } from './voxelBipedRig'
import { VoxelGrid } from './voxelBuilder'

type EnergyColors = readonly [core: string, mid: string, edge: string]

interface RabbitTechDesign {
  tier: 'rookie' | 'champion' | 'ultimate' | 'mega'
  voxelSize: number
  body: string
  belly: string
  armor: string
  trim: string
  eye: string
  energy: EnergyColors
}

const TERRIERMON: RabbitTechDesign = {
  tier: 'rookie',
  voxelSize: 0.092,
  body: '#F8FAFC',
  belly: '#E2E8F0',
  armor: '#16A34A',
  trim: '#22C55E',
  eye: '#22C55E',
  energy: ['#ECFDF5', '#4ADE80', '#16A34A'],
}

const GARGOMON: RabbitTechDesign = {
  tier: 'champion',
  voxelSize: 0.082,
  body: '#F8FAFC',
  belly: '#1D4ED8',
  armor: '#15803D',
  trim: '#DC2626',
  eye: '#22C55E',
  energy: ['#F0FDF4', '#38BDF8', '#15803D'],
}

const RAPIDMON: RabbitTechDesign = {
  tier: 'ultimate',
  voxelSize: 0.079,
  body: '#22C55E',
  belly: '#F8FAFC',
  armor: '#15803D',
  trim: '#DC2626',
  eye: '#EF4444',
  energy: ['#FFFFFF', '#67E8F9', '#22C55E'],
}

const MEGA_GARGOMON: RabbitTechDesign = {
  tier: 'mega',
  voxelSize: 0.076,
  body: '#4D7C0F',
  belly: '#94A3B8',
  armor: '#365314',
  trim: '#DC2626',
  eye: '#FACC15',
  energy: ['#FFFBEB', '#F97316', '#16A34A'],
}

function createRabbitTechRig(d: RabbitTechDesign) {
  const isRookie = d.tier === 'rookie'
  const isMecha = d.tier === 'mega'

  const torso = new VoxelGrid()
    .box(-3, 0, -2, 3, isRookie ? 5 : 7, 2, d.body)
    .box(-2, 1, 2, 2, isRookie ? 4 : 6, 3, d.belly)
  if (d.tier === 'champion') {
    // Blue denim jeans waist & red collar
    torso.box(-3, 0, -2, 3, 3, 2, '#1D4ED8').box(-2, 6, 2, 2, 7, 3, d.trim)
  } else if (d.tier === 'ultimate') {
    torso.box(-4, 5, -2, 4, 8, 2, d.belly).set(0, 6, 4, d.trim)
  } else if (isMecha) {
    // Giant red-tipped shoulder missile pods + heavy chest reactor
    torso.box(-5, 5, -2, 5, 9, 2, d.armor).box(-5, 8, 2, -4, 9, 3, d.trim).box(4, 8, 2, 5, 9, 3, d.trim)
    torso.box(-2, 4, 3, 2, 6, 4, '#334155').set(0, 5, 4, '#FACC15')
  }

  const head = new VoxelGrid()
    .box(-3, 0, -2, 3, 4, 2, d.body)
    .box(-2, 4, -2, 2, 5, 2, d.armor)
    .set(0, 5, 2, '#FACC15')
  for (const side of [-1, 1]) {
    head.box(side * 2, 2, 2, side * 3, 3, 3, '#0F172A')
    head.set(side * 2, 2, 3, d.eye)
    head.set(side * 2, 3, 3, '#FFFFFF')
    // Long signature rabbit ears (floppy downward on Terriermon/Gargomon, swept up/back on Rapidmon/MegaGargomon)
    if (d.tier === 'rookie' || d.tier === 'champion') {
      head.box(side * 3, 1, -1, side * 4, 4, 1, d.body)
      head.box(side * 4, -3, -1, side * 5, 2, 1, d.armor)
    } else {
      head.box(side * 3, 4, -2, side * 4, 8, 0, d.armor)
    }
  }

  const arm = () => {
    if (d.tier === 'rookie') {
      return new VoxelGrid().box(-1, -4, -1, 1, 0, 1, d.body).set(0, -4, 2, d.armor)
    }
    // Twin cannon / Gatling gun arms on Gargomon, Rapidmon, MegaGargomon
    return new VoxelGrid()
      .box(-1, -4, -1, 1, 1, 1, d.armor)
      .box(-1, -6, 0, 1, -4, 5, '#475569')
      .set(0, -5, 6, d.trim)
  }

  const leg = () =>
    new VoxelGrid()
      .box(-1, -4, -1, 1, 0, 1, d.tier === 'champion' ? '#1D4ED8' : d.body)
      .box(-1, -6, -1, 1, -4, 2, d.armor)

  return createVoxelBipedRig(
    (body, add) => {
      const legH = isRookie ? 5.5 : 6.5
      const t = add(body, [0, legH, 0], torso)
      const h = add(t, [0, isRookie ? 6.0 : 8.2, 0.3], head)
      const jaw = add(h, [0, 0.3, 0.8], new VoxelGrid().box(-1, 0, 0, 1, 0, 2, d.body))
      return {
        torso: t,
        head: h,
        jaw,
        arms: [add(t, [isMecha ? 4.8 : 3.6, isRookie ? 4.5 : 6.6, 0.2], arm()), add(t, [-(isMecha ? 4.8 : 3.6), isRookie ? 4.5 : 6.6, 0.2], arm())],
        legs: [add(body, [2.2, legH, 0], leg()), add(body, [-2.2, legH, 0], leg())],
      }
    },
    {
      voxelSize: d.voxelSize,
      mouth: [0, 0.4, 7.8],
      chest: [0, 11.4, 9.4],
      grip: [0, 3.4, 8.6],
      special: createVoxelBipedProjectile({
        grid: new VoxelGrid()
          .box(-2, -1, -2, 2, 1, 3, d.energy[1])
          .box(-1, -1, 2, 1, 1, 5, d.energy[0])
          .set(0, 0, 6, d.energy[2]),
        size: d.voxelSize,
        colors: d.energy,
        joint: isRookie ? 'head' : 'hand',
        origins: [isRookie ? [0, 0.2, 0.5] : [0, -0.35, 0.45]],
        range: 0.94,
        spin: 3,
      }),
    }
  )
}

export const createTerriermonVoxelRig = () => createRabbitTechRig(TERRIERMON)
export const createGargomonVoxelRig = () => createRabbitTechRig(GARGOMON)
export const createRapidmonVoxelRig = () => createRabbitTechRig(RAPIDMON)
export const createMegaGargomonVoxelRig = () => createRabbitTechRig(MEGA_GARGOMON)
