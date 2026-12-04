import * as THREE from 'three'
import { createVoxelBipedRig, type VoxelBipedParts } from './voxelBipedRig'
import { buildVoxelMesh, VoxelGrid } from './voxelBuilder'
import { buildEnergyOrbMesh, createEnergyMaterial, type VoxelParticlePool } from './voxelProps'
import { named, voxelLine } from './voxelSculpt'

const ivory = '#F5F0DF'
const silver = '#B5CADA'
const steel = '#6D829F'
const gold = '#E5AC42'
const bronze = '#A06D32'
const cyan = '#83DAFA'
const navy = '#283C67'
const blue = '#4091C9'
const lavender = '#8273C2'
const crimson = '#9D3657'
const skin = '#DCA583'
const hair = '#E8C273'

interface AngelDesign {
  size: number
  armor: string
  ridge: string
  shadow: string
  cloth: string
  trim: string
  face: string
  feathers: readonly [light: string, main: string, tips: string]
  wingPairs: number
  staff?: boolean
  blade?: boolean
}

const angemon: AngelDesign = {
  size: 0.083, armor: ivory, ridge: '#FCF8ED', shadow: steel, cloth: blue, trim: gold, face: skin,
  feathers: ['#FFF9E7', '#EFEEE5', '#99BBCB'], wingPairs: 3, staff: true,
}
const magnaAngemon: AngelDesign = {
  size: 0.082, armor: silver, ridge: '#EAF3F6', shadow: '#5F668B', cloth: '#504284', trim: crimson, face: navy,
  feathers: ['#FFF5EB', '#DFE4F3', '#9EA9D7'], wingPairs: 4, blade: true,
}
const seraphimon: AngelDesign = {
  size: 0.078, armor: '#B3C3DA', ridge: '#F2F6FC', shadow: '#546E94', cloth: navy, trim: gold, face: navy,
  feathers: ['#FFEAB2', '#EDC468', '#B57930'], wingPairs: 5,
}

function torsoGrid(design: AngelDesign) {
  const { armor, ridge, shadow, cloth, trim } = design
  const grid = new VoxelGrid()
    .box(-3, 0, -2, 3, 5, 2, cloth)
    .box(-4, 4, -2, 4, 9, 2, armor)
    .box(-3, 5, 3, 3, 9, 3, ridge)
    .box(-2, 3, 3, 2, 5, 3, armor)
    .box(-3, 1, 3, 3, 2, 3, shadow)
    .box(-2, -1, 3, 2, 1, 3, ridge)
    .box(-1, -3, 3, 1, -1, 3, cloth)
    .box(-2, 9, -1, 2, 11, 1, design.face)
    .box(0, 2, 4, 0, 7, 4, trim)
    .box(-2, 6, 4, 2, 6, 4, trim)
    .set(0, 6, 4, design.staff ? crimson : ivory)
  for (const side of [-1, 1]) {
    grid.box(side * 3, 3, 2, side * 4, 5, 3, shadow)
    grid.box(side * 4, 8, -2, side * 4, 9, 1, trim)
    grid.set(side * 2, 7, 3, armor)
    grid.set(side * 2, 4, 3, shadow)
    if (design.staff) {
      voxelLine(grid, [side * 3, 8, 4], [side, 2, 4], '#4383BB')
      voxelLine(grid, [side, 2, 4], [side * 2, -2, 4], '#4383BB')
    } else {
      voxelLine(grid, [side * 4, 8, 3], [side, 4, 4], trim, 1)
      grid.set(side * 3, 7, 4, ridge)
    }
  }
  return grid
}

function helmetGrid(design: AngelDesign) {
  const { armor, ridge, shadow, trim, face } = design
  const grid = new VoxelGrid()
    .box(-3, 1, -2, 3, 5, 2, armor)
    .box(-2, 5, -2, 2, 6, 3, ridge)
    .box(-2, 0, 2, 2, 2, 3, face)
    .box(-2, 3, 3, 2, 4, 3, navy)
    .box(-2, 4, 4, 2, 4, 4, shadow)
    .box(-1, 5, 4, 1, 6, 4, ridge)
    .box(0, 4, 5, 0, 7, 5, trim)
    .set(0, 6, 5, ivory)
  for (const side of [-1, 1]) {
    grid.clear(side * 3, 5, -2)
    grid.box(side * 3, 2, 0, side * 3, 5, 3, shadow)
    grid.set(side, 3, 3, design.staff ? '#6D9FCD' : cyan)
    grid.box(side * 3, 5, -1, side * 4, 6, 0, armor)
    grid.box(side * 4, 6, -2, side * 4, 7, -1, ridge)
    grid.set(side * 4, 8, -2, trim)
    if (design.staff) {
      grid.box(side * 2, -4, -3, side * 3, 2, -2, hair)
      grid.set(side * 3, -5, -3, gold)
    } else if (design.blade) {
      grid.box(side * 3, 2, -2, side * 3, 5, -1, lavender)
    } else {
      grid.box(side * 3, 0, 1, side * 3, 2, 3, gold)
      voxelLine(grid, [side * 2, 4, 4], [side * 4, 6, 1], gold)
      voxelLine(grid, [side * 4, 6, 1], [side * 5, 8, -1], ridge)
    }
  }
  return grid
}

function armGrid(design: AngelDesign, side: number) {
  const { armor, ridge, shadow, cloth, trim } = design
  const upperArm = design.staff ? skin : cloth
  const grid = new VoxelGrid()
    .box(-1, -4, -1, 1, 1, 1, upperArm)
    .box(-1, -1, -2, 1, 1, 2, armor)
    .box(side, 0, -2, side * 2, 2, 1, ridge)
    .box(-1, -7, -1, 1, -4, 1, armor)
    .box(-1, -7, 2, 1, -5, 2, ridge)
    .box(-1, -6, 2, 1, -6, 2, trim)
    .box(-1, -8, 0, 1, -7, 1, shadow)
  if (side === 1 && design.staff) {
    grid.box(1, -13, 2, 1, 4, 2, bronze)
    grid.box(1, -12, 3, 1, 3, 3, gold)
    grid.box(-2, 3, 2, 4, 3, 2, gold)
    grid.box(0, 2, 2, 2, 5, 2, gold)
    grid.set(1, 6, 2, '#FFE5A1').set(1, 4, 3, '#F4C15A')
  }
  if (side === 1 && design.blade) {
    grid.box(-1, -5, 3, 1, -3, 3, gold)
    voxelLine(grid, [1, -4, 4], [1, -4, 13], '#81DFFF', 1.3)
    voxelLine(grid, [1, -4, 6], [1, -4, 14], '#E0FCFE')
  }
  return grid
}

function legGrid(design: AngelDesign, side: number) {
  const { armor, ridge, shadow, cloth, trim } = design
  return new VoxelGrid()
    .box(-2, -4, -2, 2, 0, 1, cloth)
    .box(-1, -7, -1, 1, -4, 1, armor)
    .box(-1, -6, 2, 1, -3, 2, ridge)
    .box(-2, -8, -1, 2, -7, 3, shadow)
    .box(-2, -8, 2, 2, -7, 4, armor)
    .box(-1, -7, 4, 1, -7, 4, ridge)
    .box(side * 2, -6, 0, side * 2, -4, 1, trim)
}

function wingGrid(design: AngelDesign, side: number, row: number) {
  const [light, main, tips] = design.feathers
  const grid = new VoxelGrid()
  const fan = (design.wingPairs - 1) * 0.5 - row
  const reach = 13 - Math.round(Math.abs(fan) * 0.9)
  for (let x = 0; x <= reach; x++) {
    const ratio = x / reach
    const y = Math.round(fan * (1 + 4.25 * ratio) + Math.sin(Math.PI * ratio) * 1.75)
    const z = -Math.round(1.4 * ratio ** 2) - row
    const chord = Math.max(0, Math.round((3.6 - Math.abs(fan) * 0.45) * Math.sin(Math.PI * ratio)))
    grid.box(side * x, y - chord, z, side * x, y, z, main)
    grid.set(side * x, y, z, light)
    if (x <= 3) grid.set(side * x, y - 1, z + 1, main)
    if (x > 3 && x % 2 === 0) {
      voxelLine(grid, [side * x, y - 1, z + 1], [side * (x - 1), y - chord - 1, z], tips)
    }
  }
  return grid
}

type Special = (
  effects: THREE.Group, parts: VoxelBipedParts, particles: VoxelParticlePool
) => (time: number, previous: number) => number

function createAngelRig(design: AngelDesign, special: Special) {
  return createVoxelBipedRig((body, add) => {
    const torso = add(body, [0, 8.5, 0], torsoGrid(design))
    const head = add(torso, [0, 10.5, 0], helmetGrid(design))
    const jaw = add(head, [0, 0.25, 1.4], new VoxelGrid()
      .box(-1, -1, 0, 1, 0, 1, design.face)
      .box(-1, -1, 2, 1, -1, 2, design.shadow))
    const fan = (side: number) => {
      const anchor = new THREE.Group()
      anchor.position.set(side * 2.2, 7.4, -3.5).multiplyScalar(design.size)
      torso.add(anchor)
      for (let row = 0; row < design.wingPairs; row++) {
        named(add(anchor, [0, 0, 0], wingGrid(design, side, row)), 'holy-feather-wing')
      }
      return anchor
    }
    return {
      torso, head, jaw,
      arms: [
        add(torso, [4.6, 8.4, 0.2], armGrid(design, 1)),
        add(torso, [-4.6, 8.4, 0.2], armGrid(design, -1)),
      ],
      legs: [add(body, [2.9, 8.5, 0], legGrid(design, 1)), add(body, [-2.9, 8.5, 0], legGrid(design, -1))],
      wings: [fan(1), fan(-1)],
    }
  }, {
    voxelSize: design.size,
    mouth: [0, 0.6, 6.2],
    chest: [0, 14.3, 9.4],
    grip: [0, 4, 9.1],
    special,
  })
}

function animateBlessing(
  { arms, torso, wings }: VoxelBipedParts,
  strength: number,
  release: number,
  height: number
) {
  torso.rotation.x = -0.14 * strength + 0.17 * release
  arms[0].rotation.x = -0.62 * strength
  arms[1].rotation.x = -height * strength + 0.38 * release
  arms[0].rotation.z = 0.28 * strength
  arms[1].rotation.z = -0.22 * strength
  if (wings) {
    wings[0].rotation.y = -0.32 * strength
    wings[1].rotation.y = 0.32 * strength
  }
}

export function createAngemonVoxelRig() {
  return createAngelRig(angemon, (effects, parts, particles) => {
    const colors = ['#FFF9DF', '#F7CA5D', '#E38235'] as const
    const light = buildEnergyOrbMesh(createEnergyMaterial(colors[2]), 0.087, {
      core: colors[0], mid: colors[1], tip: colors[2],
    })
    effects.add(light)
    const origin = new THREE.Vector3()
    return (time, previous) => {
      const charge = THREE.MathUtils.smoothstep(time, 0.08, 0.69)
      const flight = THREE.MathUtils.smoothstep(time, 0.81, 1.84)
      const scale = charge * (1 - THREE.MathUtils.smoothstep(time, 1.54, 1.91))
      animateBlessing(parts, scale, flight * scale, 1.8)
      parts.arms[1].localToWorld(origin.set(0, -0.68, 0.1))
      light.position.copy(effects.worldToLocal(origin))
      light.position.z += 0.14 + 1.34 * flight
      light.rotation.set(time * 8, time * 12, time * 5)
      light.scale.set(scale, scale, scale * (1 + flight))
      light.visible = scale > 0.02
      if (light.visible && Math.floor(previous / 0.12) < Math.floor(time / 0.12)) {
        particles.spawnEnergyParticles(light.position.y, light.position.z, 3, colors)
      }
      if (previous <= 1.82 && time > 1.82) {
        particles.spawnEnergyParticles(light.position.y, light.position.z, 8, colors, true)
      }
      return scale
    }
  })
}

export function createMagnaAngemonVoxelRig() {
  return createAngelRig(magnaAngemon, (effects, parts, particles) => {
    const grid = new VoxelGrid()
    for (let x = -6; x <= 6; x++) {
      for (let y = -7; y <= 7; y++) {
        const radius = x ** 2 / 36 + y ** 2 / 49
        if (radius < 0.58 || radius > 1.06) continue
        grid.set(x, y, 0, radius > 0.81 ? '#C299FF' : '#EDF2FF')
        if (Math.abs(x) + Math.abs(y) > 9) grid.set(x, y, -1, '#6551B9')
      }
    }
    const gate = buildVoxelMesh(grid.toCells(), createEnergyMaterial('#815ACF', 0.86), 0.082)
    const colors = ['#F4F8FF', '#CCA4FF', '#7456D5'] as const
    effects.add(gate)
    return (time, previous) => {
      const draw = THREE.MathUtils.smoothstep(time, 0.08, 0.55)
      const opening = THREE.MathUtils.smoothstep(time, 0.55, 1.04)
      const closing = 1 - THREE.MathUtils.smoothstep(time, 1.67, 2.38)
      const scale = opening * closing
      animateBlessing(parts, draw * closing, opening * closing, 0.75)
      parts.arms[0].rotation.x = (-1.65 * draw + 0.85 * opening) * closing
      gate.position.set(0, 1.33, 1.02 + 0.18 * opening)
      gate.rotation.z = time * 0.48
      gate.scale.setScalar(scale)
      gate.visible = scale > 0.02
      if (gate.visible && Math.floor(previous / 0.1) < Math.floor(time / 0.1)) {
        particles.spawnEnergyParticles(gate.position.y, gate.position.z, 3, colors)
      }
      return scale
    }
  })
}

export function createSeraphimonVoxelRig() {
  return createAngelRig(seraphimon, (effects, parts, particles) => {
    const colors = ['#FFFCE9', '#F2CB6B', '#D98737'] as const
    const material = createEnergyMaterial(colors[2])
    const firstOrb = buildEnergyOrbMesh(material, 0.038, { core: colors[0], mid: colors[1], tip: colors[2] })
    const orbs = [firstOrb, ...Array.from({ length: 6 }, () => new THREE.Mesh(firstOrb.geometry, material))]
    effects.add(...orbs)
    return (time, previous) => {
      const charge = THREE.MathUtils.smoothstep(time, 0.1, 0.76)
      const fade = 1 - THREE.MathUtils.smoothstep(time, 1.83, 2.37)
      animateBlessing(parts, charge * fade, 1 - fade, 1.45)
      let strongest = 0
      orbs.forEach((orb, index) => {
        const launch = 1.02 + index * 0.1
        const flight = THREE.MathUtils.smoothstep(time, launch, launch + 0.66)
        const scale = charge * (1 - THREE.MathUtils.smoothstep(time, launch + 0.42, launch + 0.7))
        const angle = (index / orbs.length) * 2 * Math.PI + Math.min(time, launch) * 2.2
        const radius = 0.51 + 0.22 * charge
        orb.position.set(
          Math.cos(angle) * radius * (1 - flight * 0.55),
          1.57 + Math.sin(angle) * 0.42 * (1 - flight),
          0.55 + 1.19 * flight
        )
        orb.rotation.set(time * 7, time * 8, angle)
        orb.scale.setScalar(scale)
        orb.visible = scale > 0.02
        strongest = Math.max(strongest, scale)
        if (previous <= launch + 0.43 && time > launch + 0.43) {
          particles.spawnEnergyParticles(orb.position.y, orb.position.z, 3, colors, true)
        }
      })
      return strongest
    }
  })
}
