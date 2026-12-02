import { createRoundVoxelRig } from './koromonModel'
import { createVoxelBipedProjectile } from './voxelBipedProjectile'
import { createVoxelBipedRig } from './voxelBipedRig'
import { VoxelGrid } from './voxelBuilder'

type EnergyColors = readonly [core: string, mid: string, edge: string]

export function createMotimonVoxelRig() {
  const pink = '#FBCFE8'
  const pinkMid = '#F9A8D4'
  const pinkDark = '#F472B6'
  const dark = '#1E293B'

  const body = new VoxelGrid()
    .box(-3, 0, -2, 3, 2, 3, pinkMid)
    .box(-4, 1, -2, 4, 6, 3, pink)
    .box(-3, 6, -2, 3, 7, 2, pink)
    .box(-2, 7, -1, 2, 8, 1, '#FDF2F8')
    .box(-2, 2, 2, 2, 2, 3, '#7F1D1D')
    .box(-2, 3, 3, 2, 3, 3, pink)

  for (const side of [-1, 1] as const) {
    body.clear(side * 4, 6, -2)
    body.box(side * 2, 4, 3, side * 3, 5, 3, dark)
    body.set(side * 2, 5, 3, '#FFFFFF')
    body.box(side * 4, 1, 0, side * 5, 2, 1, pinkDark)
  }

  const jaw = new VoxelGrid()
    .box(-1, 0, 1, 1, 0, 1, '#E11D48')
    .box(-1, 0, 0, 1, 0, 0, '#FB7185')

  return createRoundVoxelRig({
    body,
    jaw,
    bubbleColors: ['#FFFFFF', '#FBCFE8', '#F472B6'],
    bubbleTravel: 7.5,
  })
}

interface InsectDesign {
  tier: 'rookie' | 'champion' | 'ultimate' | 'mega'
  voxelSize: number
  shell: string
  shellShade: string
  bodyColor: string
  limbColor: string
  hornColor: string
  eyeColor: string
  wingColor: string
  energy: EnergyColors
  spin: number
}

const TENTOMON: InsectDesign = {
  tier: 'rookie',
  voxelSize: 0.088,
  shell: '#DC2626',
  shellShade: '#991B1B',
  bodyColor: '#475569',
  limbColor: '#334155',
  hornColor: '#1E293B',
  eyeColor: '#22C55E',
  wingColor: '#BAE6FD',
  energy: ['#FEF08A', '#38BDF8', '#2563EB'],
  spin: 4,
}

const KABUTERIMON: InsectDesign = {
  tier: 'champion',
  voxelSize: 0.078,
  shell: '#1D4ED8',
  shellShade: '#1E3A8A',
  bodyColor: '#334155',
  limbColor: '#1E293B',
  hornColor: '#64748B',
  eyeColor: '#FACC15',
  wingColor: '#93C5FD',
  energy: ['#F0F9FF', '#38BDF8', '#1D4ED8'],
  spin: 2.5,
}

const MEGA_KABUTERIMON: InsectDesign = {
  tier: 'ultimate',
  voxelSize: 0.076,
  shell: '#DC2626',
  shellShade: '#7F1D1D',
  bodyColor: '#B91C1C',
  limbColor: '#991B1B',
  hornColor: '#FACC15',
  eyeColor: '#FDE047',
  wingColor: '#FDBA74',
  energy: ['#FFFBEB', '#FBBF24', '#DC2626'],
  spin: 3,
}

const HERCULES_KABUTERIMON: InsectDesign = {
  tier: 'mega',
  voxelSize: 0.074,
  shell: '#F59E0B',
  shellShade: '#B45309',
  bodyColor: '#D97706',
  limbColor: '#92400E',
  hornColor: '#FEF08A',
  eyeColor: '#38BDF8',
  wingColor: '#FEF3C7',
  energy: ['#FFFFFF', '#FDE047', '#F59E0B'],
  spin: 2,
}

function insectTorso(d: InsectDesign): VoxelGrid {
  const g = new VoxelGrid()
    .box(-3, 0, -2, 3, 7, 2, d.bodyColor)
    .box(-3, 1, -3, 3, 8, -2, d.shell)
    .box(-2, 2, 2, 2, 6, 3, d.shellShade)
  if (d.tier === 'rookie') {
    // Classic ladybug spots on shell back & orange tummy bands
    g.box(-2, 2, 2, 2, 6, 3, '#EA580C')
    for (const side of [-2, 2]) {
      g.set(side, 6, -3, '#0F172A')
      g.set(side, 3, -3, '#0F172A')
    }
    g.set(0, 5, -3, '#0F172A')
  } else {
    // Segmented beetle carapace chest plates
    g.box(-3, 5, 2, 3, 7, 3, d.shell)
    g.box(-2, 3, 3, 2, 4, 3, d.hornColor)
    if (d.tier === 'mega') {
      g.box(-4, 6, -2, 4, 8, 2, d.hornColor)
    }
  }
  return g
}

function insectHead(d: InsectDesign): VoxelGrid {
  const g = new VoxelGrid()
    .box(-3, 0, -2, 3, 4, 2, d.shell)
    .box(-2, 4, -2, 2, 5, 2, d.shellShade)
    .box(-2, 1, 2, 2, 3, 4, d.bodyColor)

  for (const side of [-1, 1]) {
    if (d.tier === 'rookie') {
      // Big compound emerald green eyes + antennae
      g.box(side * 2, 2, 3, side * 3, 4, 3, '#0F172A')
      g.set(side * 2, 3, 4, d.eyeColor)
      g.set(side * 3, 3, 4, d.eyeColor)
      g.set(side * 2, 4, 4, '#BBF7D0')
      g.box(side * 2, 5, 1, side * 2, 7, 2, '#EA580C')
    } else {
      g.box(side * 2, 2, 3, side * 2, 3, 4, d.eyeColor)
      g.set(side * 2, 3, 4, '#FFFFFF')
    }
  }

  if (d.tier === 'champion') {
    // Kabuterimon horned skull helm + forked beetle horn
    g.box(-2, 1, 2, 2, 2, 5, '#E2E8F0')
    g.box(0, 5, 2, 0, 8, 4, d.hornColor)
    g.set(-1, 9, 5, d.hornColor).set(1, 9, 5, d.hornColor)
  } else if (d.tier === 'ultimate') {
    // MegaKabuterimon huge crimson & gold curved horn
    g.box(0, 4, 3, 0, 8, 6, d.hornColor)
    g.box(-1, 8, 5, 1, 9, 7, '#FDE047')
  } else if (d.tier === 'mega') {
    // HerculesKabuterimon twin mega pincer horns + central rhino horn
    g.box(0, 4, 3, 0, 8, 5, d.hornColor)
    for (const side of [-1, 1]) {
      g.box(side * 2, 2, 3, side * 2, 3, 7, d.hornColor)
      g.set(side, 3, 8, '#FFFFFF')
    }
  }
  return g
}

function insectArm(d: InsectDesign, side: number): VoxelGrid {
  const g = new VoxelGrid()
    .box(-1, -4, -1, 1, 1, 1, d.limbColor)
    .box(0, -6, 0, side, -4, 2, d.shell)
    .set(0, -7, 3, d.hornColor)
  return g
}

function insectLeg(d: InsectDesign): VoxelGrid {
  return new VoxelGrid()
    .box(-1, -4, -1, 1, 0, 1, d.limbColor)
    .box(-1, -6, -1, 1, -4, 2, d.shellShade)
    .set(-1, -6, 3, d.hornColor)
    .set(1, -6, 3, d.hornColor)
}

function insectWing(d: InsectDesign, side: number): VoxelGrid {
  const g = new VoxelGrid()
  const span = d.tier === 'rookie' ? 6 : 9
  for (let x = 0; x <= span; x++) {
    const y = Math.floor(x * 0.55)
    g.box(side * x, y - 2, -1, side * x, y, 0, d.wingColor)
    g.set(side * x, y + 1, 0, d.shell)
  }
  return g
}

function createInsectRig(d: InsectDesign) {
  return createVoxelBipedRig(
    (body, add) => {
      const torso = add(body, [0, 6.5, 0], insectTorso(d))
      const head = add(torso, [0, 8.2, 0.7], insectHead(d))
      const jaw = add(
        head,
        [0, 0.3, 1.0],
        new VoxelGrid().box(-1, -1, 0, 1, 0, 3, d.bodyColor).set(0, 0, 2, '#991B1B')
      )
      return {
        torso,
        head,
        jaw,
        arms: [
          add(torso, [3.6, 5.8, 0.2], insectArm(d, 1)),
          add(torso, [-3.6, 5.8, 0.2], insectArm(d, -1)),
        ],
        legs: [
          add(body, [2.3, 6.5, 0], insectLeg(d)),
          add(body, [-2.3, 6.5, 0], insectLeg(d)),
        ],
        wings: [
          add(torso, [2.4, 6.8, -2.9], insectWing(d, 1)),
          add(torso, [-2.4, 6.8, -2.9], insectWing(d, -1)),
        ],
      }
    },
    {
      voxelSize: d.voxelSize,
      mouth: [0, 0.4, 8.2],
      chest: [0, 11.8, 9.6],
      grip: [0, 3.2, 8.5],
      special: createVoxelBipedProjectile({
        grid: new VoxelGrid()
          .box(-2, -2, -2, 2, 2, 2, d.energy[1])
          .box(-3, 0, 0, 3, 0, 0, d.energy[0])
          .box(0, -3, 0, 0, 3, 0, d.energy[0])
          .set(0, 0, 3, d.energy[2]),
        size: d.voxelSize,
        colors: d.energy,
        joint: 'torso',
        origins: [[0, 0.48, 0.56]],
        range: 0.92,
        spin: d.spin,
      }),
    }
  )
}

export const createTentomonVoxelRig = () => createInsectRig(TENTOMON)
export const createKabuterimonVoxelRig = () => createInsectRig(KABUTERIMON)
export const createMegaKabuterimonVoxelRig = () => createInsectRig(MEGA_KABUTERIMON)
export const createHerculesKabuterimonVoxelRig = () => createInsectRig(HERCULES_KABUTERIMON)
