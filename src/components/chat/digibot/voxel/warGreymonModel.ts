import * as THREE from 'three'
import { VoxelGrid } from './voxelBuilder'
import { createVoxelBipedRig } from './voxelBipedRig'
import { buildEnergyOrbMesh, createEnergyMaterial, type EnergyColors } from './voxelProps'
import { named, voxelLine } from './voxelSculpt'

const size = 0.084
const goldArmor = {
  armor: '#DC981C', armorLight: '#F8C750', armorShadow: '#9B5D1D',
  skin: '#DD6C2A', skinShadow: '#A63E29', trim: '#AB3332', trimLight: '#E25943',
  dark: '#39293B', metal: '#ABBCCB', edge: '#E8EDDF', steel: '#566A83', visor: '#36AEA6',
}
type ArmorPalette = typeof goldArmor
const blackArmor: ArmorPalette = {
  armor: '#2B3444', armorLight: '#566176', armorShadow: '#1C2637',
  skin: '#6C6269', skinShadow: '#403B47', trim: '#BE9254', trimLight: '#CDAE73',
  dark: '#191B2B', metal: '#D1AD69', edge: '#F9E1A8', steel: '#887356', visor: '#FB6658',
}

function torsoGrid(palette: ArmorPalette) {
  const { armor: gold, armorLight: goldLight, armorShadow: bronze, skinShadow: copper, trim: red, dark } = palette
  const grid = new VoxelGrid()
    .box(-3, 0, -2, 3, 5, 2, copper)
    .box(-4, 4, -3, 4, 9, 2, gold)
    .box(-3, 5, 3, 3, 8, 3, goldLight)
    .box(-2, 3, 3, 2, 4, 3, bronze)
    .box(-3, 0, 3, 3, 1, 3, bronze)
    .box(-2, 0, 4, 2, 2, 4, gold)
    .box(-1, 1, 4, 1, 2, 4, red)
    .box(-2, 9, -1, 2, 11, 1, dark)
    .box(-2, 6, -4, 2, 8, -4, dark)
  for (const side of [-1, 1]) {
    grid.box(side * 4, 4, 2, side * 4, 8, 3, bronze)
    if (palette === goldArmor) {
      voxelLine(grid, [side * 4, 8, 4], [side, 5, 4], goldLight, 1.1)
      voxelLine(grid, [side * 4, 7, 4], [side, 4, 4], red)
    }
    grid.box(side * 3, 7, 3, side * 4, 7, 3, red)
    grid.set(side * 2, 6, 3, red)
    grid.set(side, 5, 3, red)
  }
  return grid
}

function helmetGrid(palette: ArmorPalette) {
  const {
    armor: gold, armorLight: goldLight, armorShadow: bronze, trim: red, trimLight: lacquer,
    dark, metal: silver, edge: silverLight, steel, visor: teal,
  } = palette
  const grid = new VoxelGrid()
    .box(-3, 1, -3, 3, 6, 2, gold)
    .box(-2, 6, -2, 2, 7, 2, goldLight)
    .box(-2, 2, 3, 2, 5, 3, steel)
    .box(-2, 5, 4, 2, 5, 4, silver)
    .box(-1, 1, 3, 1, 2, 4, silver)
    .box(0, 6, 3, 0, 8, 3, silverLight)
    .box(-1, 5, -5, 1, 6, -3, red)
    .box(-1, 6, -7, 1, 7, -5, lacquer)
    .set(0, 8, -8, lacquer)
  for (const side of [-1, 1]) {
    grid.clear(side * 3, 6, -3)
    grid.box(side * 3, 2, 2, side * 3, 4, 3, bronze)
    grid.set(side * 2, 4, 4, dark)
    grid.set(side, 4, 4, teal)
    grid.set(side, 5, 4, silverLight)
    grid.box(side * 3, 5, -2, side * 4, 6, -1, silver)
    grid.box(side * 4, 6, -2, side * 5, 8, -2, silverLight)
    grid.set(side * 5, 9, -3, silverLight)
    if (palette === goldArmor) {
      voxelLine(grid, [side * 3, 6, 0], [side * 5, 8, -2], goldLight, 1.15)
      grid.set(side * 6, 9, -3, silverLight)
    }
  }
  return grid
}

function armGrid(side: number, palette: ArmorPalette) {
  const { armor: gold, armorLight: goldLight, armorShadow: bronze, skin, trim: red, metal: silver, edge: silverLight, steel } = palette
  const grid = new VoxelGrid()
    .box(side * -1, -2, -2, side * 2, 1, 2, gold)
    .box(side, 1, -1, side * 3, 2, 1, goldLight)
    .box(side * 2, 0, -2, side * 3, 0, 2, bronze)
    .box(side * -1, -4, -1, side, -2, 1, skin)
    .box(side * -1, -7, -1, side * 2, -4, 2, steel)
    .box(side, -7, 0, side * 3, -4, 2, silver)
    .box(side * 3, -5, 0, side * 3, -4, 1, silverLight)
    .box(side * 2, -6, 3, side * 3, -5, 3, red)
  if (palette === goldArmor) {
    grid.box(-side, -7, 1, 3 * side, -4, 3, bronze)
    voxelLine(grid, [side * 3, -1, -1], [side * 5, 2, -1], goldLight, 1.15)
    grid.set(side * 6, 3, -1, goldLight)
    return grid
  }
  for (const [x, z, length] of [[0, 2, 9], [2, 0, 10], [3, -1, 9]]) {
    grid.box(side * x, -length + 1, z, side * x, -7, z, silver)
    grid.set(side * x, -length, z, silverLight)
  }
  return grid
}

function legGrid(side: number, palette: ArmorPalette) {
  const { armor: gold, armorLight: goldLight, armorShadow: bronze, skinShadow: copper, trim: red, edge: silverLight, steel } = palette
  const grid = new VoxelGrid()
    .box(-2, -4, -2, 2, 0, 1, copper)
    .box(-2, -3, 2, 2, -2, 2, red)
    .box(-2, -7, -1, 2, -4, 2, gold)
    .box(-1, -6, 3, 1, -4, 3, goldLight)
    .box(-2, -8, -2, 2, -7, 3, steel)
    .box(-2, -8, 2, 2, -7, 4, gold)
    .box(side * 2, -6, -1, side * 2, -4, 1, bronze)
  for (const x of [-2, 0, 2]) grid.set(x, -8, 5, silverLight)
  return grid
}

function shieldWingGrid(side: number, palette: ArmorPalette) {
  const { armor: gold, armorLight: goldLight, armorShadow: bronze, trim: red } = palette
  const grid = new VoxelGrid()
  for (let x = 0; x <= 8; x++) {
    const top = 3 + Math.floor(x * (palette === goldArmor ? 0.78 : 0.55))
    const bottom = -7 + Math.floor(x * 0.8)
    const z = -Math.floor(x / 3)
    grid.box(side * x, bottom, z - 1, side * x, top, z, bronze)
    grid.box(side * x, bottom + 1, z - 1, side * x, top - 1, z - 1, gold)
    grid.box(side * x, bottom + 1, z, side * x, top - 1, z, gold)
    grid.set(side * x, top, z, goldLight)
    if (x > 0 && x < 8) grid.set(side * x, 1 + Math.floor(x / 3), z - 1, red)
    if (x > 1 && x < 7) grid.set(side * x, 1 - x, z - 1, red)
  }
  return grid
}

function createWarGreymonRig(palette: ArmorPalette, energy: EnergyColors, emissive: string) {
  const sparks = [energy.tip, energy.mid, energy.core] as const
  return createVoxelBipedRig((body, add) => {
    const torso = add(body, [0, 8.5, 0], torsoGrid(palette))
    const head = add(torso, [0, 10.3, 0.5], helmetGrid(palette))
    const jaw = add(head, [0, 0.25, 0.7], new VoxelGrid()
      .box(-2, -1, 0, 2, 0, 2, palette.skinShadow)
      .box(-1, -1, 2, 1, 0, 3, palette.metal)
      .box(-1, 0, 3, 1, 0, 3, palette.dark))
    const clawArm = (side: number) => {
      const arm = add(torso, [side * 4.75, 8, 0], armGrid(side, palette))
      if (palette === goldArmor) {
        const blades = new VoxelGrid().box(-side, -7, 2, side * 3, -4, 3, palette.steel)
        for (const [x, z, tip] of [[-1, 3, -11], [1, 3, -14], [3, 2, -12]]) {
          voxelLine(blades, [side * x, -5, z], [side * x, tip + 2, z + 2], palette.metal, 1.1)
          voxelLine(blades, [side * x, tip + 2, z + 2], [side * x, tip, z + 3], palette.edge)
        }
        named(add(arm, [0, 0, 0], blades), 'dramon-killer')
      }
      return arm
    }
    return {
      torso, head, jaw,
      arms: [clawArm(1), clawArm(-1)],
      legs: [add(body, [3, 8.5, 0], legGrid(1, palette)), add(body, [-3, 8.5, 0], legGrid(-1, palette))],
      wings: [
        add(torso, [2.2, 7, -4.1], shieldWingGrid(1, palette)),
        add(torso, [-2.2, 7, -4.1], shieldWingGrid(-1, palette)),
      ],
    }
  }, {
    voxelSize: size,
    mouth: [0, 0.4, 6.4],
    chest: [0, 14.4, 9.1],
    grip: [0, 3.5, 10],
    special: (parent, { torso, head, arms, wings }, particles) => {
      const orb = buildEnergyOrbMesh(createEnergyMaterial(emissive), size * 1.55, energy)
      parent.add(orb)
      return (time, previous) => {
        const charge = THREE.MathUtils.smoothstep(time, 0, 0.76)
        const flight = THREE.MathUtils.smoothstep(time, 0.87, 1.85)
        const release = 1 - THREE.MathUtils.smoothstep(time, 1.6, 2.5)
        const scale = charge * (1.12 + Math.sin(time * 22) * 0.08) * (1 - flight ** 2)
        torso.rotation.x = (-0.11 + flight * 0.25) * charge * release
        head.rotation.x = -0.2 * charge * (1 - flight)
        arms[0].rotation.x = arms[1].rotation.x = (-2.28 + flight * 1.04) * charge * release
        arms[0].rotation.z = -0.21 * charge * (1 - flight)
        arms[1].rotation.z = 0.21 * charge * (1 - flight)
        if (wings) {
          wings[0].rotation.y = -0.35 * charge * release
          wings[1].rotation.y = 0.35 * charge * release
        }
        orb.position.set(0, 2.13 - flight * 0.67, 0.58 + flight * 1.76)
        orb.rotation.set(time * 5, time * 7, time * 2)
        orb.scale.setScalar(scale)
        orb.visible = scale > 0.02
        if (time < 1.78 && Math.floor(previous / 0.12) < Math.floor(time / 0.12)) {
          particles.spawnEnergyParticles(orb.position.y, orb.position.z, 3, sparks)
        }
        if (previous <= 1.78 && time > 1.78) {
          particles.spawnEnergyParticles(orb.position.y, orb.position.z, 8, sparks, true)
        }
        return scale
      }
    },
  })
}

export function createWarGreymonVoxelRig() {
  return createWarGreymonRig(goldArmor, { core: '#FFF2AD', mid: '#FF9D24', tip: '#DD4D19' }, '#EF671D')
}

export function createBlackWarGreymonVoxelRig() {
  return createWarGreymonRig(blackArmor, { core: '#E8A7FF', mid: '#9361DC', tip: '#4D3382' }, '#7523B0')
}
