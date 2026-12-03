import { createRoundVoxelRig } from './koromonModel'
import { createVoxelBipedProjectile } from './voxelBipedProjectile'
import { createVoxelBipedRig } from './voxelBipedRig'
import { VoxelGrid } from './voxelBuilder'
import { ellipsoid, named, voxelLine } from './voxelSculpt'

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

export function createTentomonVoxelRig() {
  const size = 0.067
  const shellRed = '#D74245'
  const redShadow = '#9B3342'
  const redLight = '#F4665D'
  const plum = '#51495B'
  const ink = '#332E41'
  const gray = '#A9A2B1'
  const ivory = '#E6D8D0'

  const body = ellipsoid(new VoxelGrid(), [0, 4.65, 0.05], [4.1, 5.15, 3.15], plum)
  const abdomen = [
    { height: 7.3, width: 3.4, depth: 2.6 },
    { height: 5.25, width: 3.6, depth: 2.7 },
    { height: 3.15, width: 3.25, depth: 2.62 },
    { height: 1.15, width: 2.65, depth: 2.32 },
  ]
  for (const { height, width, depth } of abdomen) {
    ellipsoid(body, [0, height - 0.42, depth], [width, 1.25, 1.15], '#C58E45')
    ellipsoid(body, [0, height, depth + 0.28], [width - 0.24, 1.0, 1.25], '#F0C46B')
  }

  const carapace = ellipsoid(new VoxelGrid(), [0, 4.9, -2.55], [5.65, 5.75, 3.85], shellRed)
  const spots = [[2.85, 8.2, 1.42], [4.05, 5, 1.45], [2.25, 2.1, 1.37]]
  for (const { x, y, z } of carapace.toCells()) {
    if (z > -2) continue
    if (x === 0 && z < -3) {
      carapace.set(x, y, z, '#632A3B')
    } else if (spots.some(([sx, sy, radius]) => (Math.abs(x) - sx) ** 2 + (y - sy) ** 2 <= radius ** 2)) {
      carapace.set(x, y, z, ink)
    } else if (y <= 2) {
      carapace.set(x, y, z, redShadow)
    }
  }

  const head = ellipsoid(new VoxelGrid(), [0, 2.7, 0.35], [5.25, 4.3, 4.25], shellRed)
  ellipsoid(head, [0, 3.7, 1.55], [4.45, 2.9, 3.12], redLight)
  ellipsoid(head, [0, -0.05, 2.35], [3.1, 1.85, 2.02], plum)
  for (const side of [-1, 1]) {
    ellipsoid(head, [side * 2.95, 2.75, 3.6], [2.16, 2.66, 1.91], ink)
    ellipsoid(head, [side * 3.06, 2.75, 4.19], [1.87, 2.27, 1.62], '#43975D')
    ellipsoid(head, [side * 3.13, 3.1, 4.72], [1.56, 1.82, 1.22], '#7DDC84')
    head.set(side * 3, 4, 6, '#D2F5AF').set(side * 4, 3, 6, '#9DEC9F')
    voxelLine(head, [side * 0.95, -0.2, 3.8], [side * 2.8, 0.05, 5.0], gray, 1.09)
    voxelLine(head, [side * 2.8, 0.05, 5.0], [side * 3.15, 1.25, 5.45], ivory)
  }
  const jaw = ellipsoid(new VoxelGrid(), [0, -0.08, 1], [1.55, 0.75, 1.82], ink)
    .set(0, 0, 2, '#7E4353')

  const antenna = (side: number) => {
    const grid = voxelLine(new VoxelGrid(), [0, 0, 0], [side, 2.5, 0], plum, 1.1)
    voxelLine(grid, [side, 2.5, 0], [side * 2.8, 4.05, -0.9], ink)
    voxelLine(grid, [side * 2.8, 4.05, -0.9], [side * 4.4, 4.2, -1.1], ink)
    grid.set(side * 5, 4, -1, plum)
    return grid
  }
  const foreleg = (side: number) => {
    const grid = voxelLine(new VoxelGrid(), [0, 0, 0], [side * 2.4, 0.25, 2.15], plum, 1.42)
    ellipsoid(grid, [side * 2.5, 0.2, 2.4], [1.63, 1.38, 1.64], gray)
    voxelLine(grid, [side * 2.65, 0.18, 2.6], [side * 3.25, 1.32, 4.2], gray, 1.15)
    voxelLine(grid, [side * 3.25, 1.32, 4.2], [side * 2.65, 2.6, 4.5], ivory)
    return grid
  }
  const middleLeg = (side: number) => {
    const grid = voxelLine(new VoxelGrid(), [0, 0, 0], [side * 2.25, -2.4, 1.7], plum, 1.3)
    ellipsoid(grid, [side * 2.35, -2.8, 2.05], [1.65, 1.55, 1.52], gray)
    for (const finger of [-1, 0, 1]) {
      voxelLine(grid, [side * 2 + finger, -3.2, 2.95], [side * 2 + finger, -4.15, 3.85], ivory)
    }
    grid.set(side, -2, 3, ivory)
    return grid
  }
  const hindleg = (side: number) => {
    const grid = voxelLine(new VoxelGrid(), [0, 0, -0.35], [side * 0.75, -2.9, 0.1], plum, 1.43)
    voxelLine(grid, [side * 0.75, -2.9, 0.1], [side * 0.5, -5.15, 0.9], plum, 1.22)
    ellipsoid(grid, [side * 0.3, -5.23, 1.53], [1.9, 1.27, 2.05], gray)
    for (const toe of [-1, 0, 1]) {
      voxelLine(grid, [toe, -5.1, 2.6], [toe * 2, -6, 4.0 - Math.abs(toe)], ivory)
    }
    grid.set(side * 2, -5, 1, ivory)
    return grid
  }
  const wing = (side: number) => {
    const grid = new VoxelGrid()
    for (let offset = 0; offset <= 7; offset++) {
      const rise = Math.floor(offset * 0.63)
      const chord = 3 - Math.floor(offset / 3)
      const depth = -Math.floor(offset / 3)
      grid.box(side * offset, rise - chord, depth, side * offset, rise, depth, '#C3BCD7')
      grid.set(side * offset, rise, depth, '#827994')
      if (chord > 1) grid.set(side * offset, rise - chord + 1, depth, '#A599B8')
    }
    return grid
  }

  return createVoxelBipedRig(
    (root, add) => {
      const torso = add(root, [0, 6.5, 0], body)
      const h = add(torso, [0, 8.1, 0.65], head)
      named(add(torso, [0, 0, 0], carapace), 'spotted-carapace')
      for (const side of [-1, 1]) {
        add(h, [side * 2.5, 5.52, 0.15], antenna(side))
        named(add(torso, [side * 3.45, 7.0, 0.35], foreleg(side)), 'hooked-foreleg')
      }
      return {
        torso,
        head: h,
        jaw: add(h, [0, -0.7, 3.2], jaw),
        arms: [
          named(add(torso, [3.65, 4.3, 0.3], middleLeg(1)), 'middle-hand'),
          named(add(torso, [-3.65, 4.3, 0.3], middleLeg(-1)), 'middle-hand'),
        ],
        legs: [
          named(add(root, [2.45, 6.5, 0.1], hindleg(1)), 'clawed-hindleg'),
          named(add(root, [-2.45, 6.5, 0.1], hindleg(-1)), 'clawed-hindleg'),
        ],
        wings: [
          add(torso, [3.4, 7.25, -3.6], wing(1)),
          add(torso, [-3.4, 7.25, -3.6], wing(-1)),
        ],
      }
    },
    {
      voxelSize: size,
      mouth: [0, 0.05, 6.3],
      chest: [0, 10.9, 8.2],
      grip: [0, 3.5, 7.0],
      special: insectSpecial(size, ['#FEF08A', '#38BDF8', '#2563EB'], 4),
    }
  )
}

interface InsectDesign {
  tier: 'champion' | 'ultimate' | 'mega'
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
  // Segmented beetle carapace chest plates
  g.box(-3, 5, 2, 3, 7, 3, d.shell)
  g.box(-2, 3, 3, 2, 4, 3, d.hornColor)
  if (d.tier === 'mega') {
    g.box(-4, 6, -2, 4, 8, 2, d.hornColor)
  }
  return g
}

function insectHead(d: InsectDesign): VoxelGrid {
  const g = new VoxelGrid()
    .box(-3, 0, -2, 3, 4, 2, d.shell)
    .box(-2, 4, -2, 2, 5, 2, d.shellShade)
    .box(-2, 1, 2, 2, 3, 4, d.bodyColor)

  for (const side of [-1, 1]) {
    g.box(side * 2, 2, 3, side * 2, 3, 4, d.eyeColor)
    g.set(side * 2, 3, 4, '#FFFFFF')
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
  for (let x = 0; x <= 9; x++) {
    const y = Math.floor(x * 0.55)
    g.box(side * x, y - 2, -1, side * x, y, 0, d.wingColor)
    g.set(side * x, y + 1, 0, d.shell)
  }
  return g
}

function insectSpecial(size: number, energy: EnergyColors, spin: number) {
  return createVoxelBipedProjectile({
    grid: new VoxelGrid()
      .box(-2, -2, -2, 2, 2, 2, energy[1])
      .box(-3, 0, 0, 3, 0, 0, energy[0])
      .box(0, -3, 0, 0, 3, 0, energy[0])
      .set(0, 0, 3, energy[2]),
    size,
    colors: energy,
    joint: 'torso',
    origins: [[0, 0.48, 0.56]],
    range: 0.92,
    spin,
  })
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
      special: insectSpecial(d.voxelSize, d.energy, d.spin),
    }
  )
}

export const createKabuterimonVoxelRig = () => createInsectRig(KABUTERIMON)
export const createMegaKabuterimonVoxelRig = () => createInsectRig(MEGA_KABUTERIMON)
export const createHerculesKabuterimonVoxelRig = () => createInsectRig(HERCULES_KABUTERIMON)
