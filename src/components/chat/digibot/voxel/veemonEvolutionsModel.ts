import * as THREE from 'three'
import { buildVoxelMesh, VoxelGrid } from './voxelBuilder'
import { createVoxelBipedRig } from './voxelBipedRig'
import { buildEnergyOrbMesh, createEnergyMaterial } from './voxelProps'
import { ellipsoid, named, sweptWing, voxelLine } from './voxelSculpt'

const cobalt = '#2C66C7'
const blue = '#5599DE'
const pale = '#E4EDF1'
const silver = '#9CB5CD'
const dark = '#283350'
const red = '#AD3437'
const scarlet = '#EA5344'
const gold = '#F7BD4B'
const bronze = '#A36A2D'
const aqua = '#63E9F4'

type Energy = readonly [core: string, mid: string, edge: string]

interface DragonDesign {
  size: number
  skin: string
  belly: string
  plate: string
  rim: string
  shadow: string
  accent: string
  style: 'dragon' | 'cannons' | 'fire' | 'gold'
  colors: Energy
}

const exVeemon: DragonDesign = {
  size: 0.083, skin: cobalt, belly: pale, plate: blue, rim: pale, shadow: '#2C467B', accent: gold,
  style: 'dragon', colors: ['#F0FFFF', '#64D5FB', '#386BD7'],
}
const paildramon: DragonDesign = {
  size: 0.079, skin: '#335C91', belly: '#536B9B', plate: '#295C55', rim: '#63A592', shadow: dark, accent: '#FF735F',
  style: 'cannons', colors: ['#F7FBFF', '#AA9AFB', '#5D59D3'],
}
const flamedramon: DragonDesign = {
  size: 0.086, skin: '#2C539D', belly: '#427AC4', plate: '#233D6F', rim: scarlet, shadow: '#222942', accent: gold,
  style: 'fire', colors: ['#FFF3AF', '#F59A3C', '#D74628'],
}
const magnamon: DragonDesign = {
  size: 0.086, skin: '#2754A4', belly: '#447CC3', plate: gold, rim: '#FDE184', shadow: bronze, accent: aqua,
  style: 'gold', colors: ['#FFFFEB', '#FFD26C', '#F3973D'],
}

function torsoGrid(d: DragonDesign) {
  const grid = ellipsoid(new VoxelGrid(), [0, 5, -0.5], [4.45, 5.8, 3.5], d.skin)
  ellipsoid(grid, [0, 5.1, 1.8], [3.4, 4.55, 2.35], d.belly)
  grid.box(-2, 8, -1, 2, 10, 1, d.skin)
  if (d.style === 'dragon') {
    voxelLine(grid, [-3, 7, 4], [3, 3, 4], cobalt, 1)
    voxelLine(grid, [3, 7, 4], [-3, 3, 4], cobalt, 1)
    grid.set(0, 5, 5, '#224F9C')
    return grid
  }
  grid.box(-3, 4, 3, 3, 8, 3, d.plate)
    .box(-2, 7, 4, 2, 8, 4, d.rim)
    .box(-2, 3, 3, 2, 4, 3, d.shadow)
    .box(-2, 0, 3, 2, 1, 3, d.plate)
    .box(-1, 4, 4, 1, 6, 4, d.accent)
    .set(0, 4, 4, d.shadow)
  for (const side of [-1, 1]) {
    grid.box(side * 3, 4, 3, side * 4, 8, 3, d.shadow)
    grid.set(side * 2, 6, 4, d.rim)
    if (d.style === 'gold') {
      voxelLine(grid, [side * 4, 7, 4], [side, 4, 5], d.rim, 1.1)
      voxelLine(grid, [side * 3, 4, 4], [side * 2, 1, 5], bronze)
    } else if (d.style === 'cannons') {
      voxelLine(grid, [side * 3, 8, 4], [side, 7, 5], scarlet, 1.05)
      voxelLine(grid, [side * 3, 6, 4], [side, 4, 5], d.rim)
    } else {
      voxelLine(grid, [side * 3, 5, 4], [side, 7, 5], scarlet)
      grid.set(side * 2, 6, 5, gold)
    }
  }
  return grid
}

function headGrid(d: DragonDesign) {
  const grid = new VoxelGrid()
    .box(-3, 1, -3, 3, 6, 2, d.skin)
    .box(-2, 6, -2, 2, 7, 2, d.plate)
    .box(-2, 1, 3, 2, 4, 6, d.plate)
    .box(-1, 2, 7, 1, 3, 7, d.plate)
    .box(-2, 5, 3, 2, 5, 4, d.rim)
    .set(0, 3, 7, d.shadow)
  for (const side of [-1, 1]) {
    grid.clear(side * 3, 6, -3)
    grid.box(side * 3, 5, -3, side * 4, 6, -2, d.plate)
    grid.box(side * 4, 6, -4, side * 4, 7, -3, d.plate)
    grid.box(side * 4, 7, -5, side * 4, 8, -4, d.rim)
    grid.box(side * 3, 2, 1, side * 3, 4, 3, dark)
    grid.set(side * 3, 3, 3, d.style === 'dragon' ? '#DE6D60' : d.accent)
    grid.set(side * 3, 4, 3, pale)
    grid.set(side, 6, 3, d.accent)
    grid.set(side * 2, 7, 3, d.accent)
  }
  grid.set(0, 5, 5, d.accent)
  if (d.style === 'dragon' || d.style === 'cannons') {
    grid.box(0, 5, 6, 0, 7, 6, pale)
    grid.set(0, 8, 5, pale).set(0, 7, 5, silver)
  } else {
    grid.box(-1, 6, 3, 1, 7, 3, d.plate)
    grid.box(0, 6, 4, 0, 8, 4, d.rim)
    grid.box(0, 8, 3, 0, 9, 3, d.accent)
  }
  if (d.style === 'fire') {
    for (const side of [-1, 1]) {
      voxelLine(grid, [side * 3, 5, 3], [side * 4, 7, 0], red, 1.1)
      voxelLine(grid, [side * 4, 7, 0], [side * 5, 9, -3], scarlet)
      grid.set(side * 5, 10, -4, gold)
      voxelLine(grid, [side, 6, 5], [side * 3, 8, 3], gold)
    }
  }
  return grid
}

function armGrid(d: DragonDesign, side: number) {
  const grid = new VoxelGrid()
    .box(-1, -4, -1, 1, 1, 1, d.skin)
    .box(-1, -7, 0, 1, -4, 2, d.plate)
    .box(side, -6, 1, side * 2, -4, 2, d.shadow)
    .box(-1, -6, 2, 1, -5, 3, d.rim)
  for (const x of [-1, 1]) grid.set(x, -7, 3, pale)
  if (d.style !== 'dragon') {
    grid.box(-1, 0, -2, 1, 2, 2, d.plate)
    grid.box(side, 0, -2, side * 3, 1, 2, d.plate)
    grid.box(side, 2, -1, side * 2, 2, 1, d.rim)
    grid.box(side * 2, -1, -1, side * 3, 0, 1, d.shadow)
    grid.set(side * 3, 1, 1, d.accent)
  }
  if (d.style === 'fire') {
    ellipsoid(grid, [side * 0.6, -5.75, 1.25], [2.8, 2.65, 2.65], d.plate)
    voxelLine(grid, [side * 2, -4, 2], [side, -7, 4], scarlet, 1.2)
    voxelLine(grid, [0, -5, 3], [side, -7, 4], gold)
    voxelLine(grid, [side * 2, -6, 3], [side * 3, -8, 4], pale)
    for (const x of [-1, 1]) grid.set(x, -8, 4, pale)
  }
  if (d.style === 'gold') {
    grid.box(-1, -6, 3, 1, -4, 3, gold)
    voxelLine(grid, [side, -5, 3], [side * 2, -7, 5], d.rim, 1.1)
    grid.set(0, -5, 4, aqua)
  }
  return grid
}

function legGrid(d: DragonDesign, side: number) {
  const grid = new VoxelGrid()
    .box(-2, -4, -2, 2, 0, 2, d.skin)
    .box(-1, -6, -1, 1, -4, 1, d.shadow)
    .box(-2, -8, -1, 2, -6, 2, d.plate)
    .box(-2, -7, 1, 2, -6, 3, d.rim)
    .box(-2, -8, 2, 2, -8, 4, d.plate)
  if (d.style !== 'dragon') {
    grid.box(-1, -6, 2, 1, -3, 2, d.plate)
    grid.set(side * 2, -5, 2, d.accent)
    grid.set(0, -5, 3, d.rim)
  }
  for (const x of [-2, 0, 2]) grid.set(x, -8, 5, pale)
  return grid
}

function wingGrid(d: DragonDesign, side: number) {
  if (d.style === 'dragon') {
    const grid = sweptWing(side, 13, 9, 7, '#F7F8ED', pale, '#FFFFFF', 'feather')
    voxelLine(grid, [0, -2, 0], [side * 8, 0, -4], silver)
    return grid
  }
  const grid = sweptWing(side, 12, 6, 8, '#283250', '#777B9D', '#9DAAC4', 'membrane')
  for (const [x, y, z] of [[4, -3, -1], [8, -1, -3], [11, 3, -4]]) {
    voxelLine(grid, [0, 0, 0], [side * x, y, z], '#455777')
  }
  return grid
}

function tailGrid(d: DragonDesign) {
  return new VoxelGrid()
    .box(-1, -1, -4, 1, 1, 0, d.skin)
    .box(-1, 0, -6, 1, 1, -4, d.plate)
    .box(0, 1, -8, 0, 2, -6, d.plate)
    .set(0, 2, -9, d.rim)
}

function cannonGrid(side: number) {
  return new VoxelGrid()
    .box(side * 3, 1, -3, side * 6, 4, 0, '#30423D')
    .box(side * 5, 0, -1, side * 7, 4, 4, '#526375')
    .box(side * 5, 1, 4, side * 7, 3, 7, silver)
    .box(side * 5, 1, 8, side * 7, 3, 8, silver)
    .box(side * 6, 2, 8, side * 6, 2, 8, dark)
    .set(side * 7, 4, 4, '#D76451')
    .set(side * 7, 3, 6, aqua)
}

function createDragonRig(d: DragonDesign) {
  const emission = d.style === 'cannons' ? [[6, 2, 8.7], [-6, 2, 8.7]]
    : d.style === 'fire' ? [[0, 6.4, 5.8]] : [[0, 5.6, 4.7]]
  const emitters = emission.map(([x, y, z]) => new THREE.Vector3(x, y, z).multiplyScalar(d.size))
  return createVoxelBipedRig((body, add) => {
    const torso = add(body, [0, 8.5, 0], torsoGrid(d))
    const head = add(torso, [0, 10.1, 0.6], headGrid(d))
    const jaw = add(head, [0, 0.45, 1.05], new VoxelGrid()
      .box(-2, -1, 0, 2, 0, 5, d.belly)
      .box(-1, -1, 5, 1, 0, 6, d.rim)
      .box(-1, 0, 2, 1, 0, 4, '#864555'))
    if (d.style === 'cannons') {
      for (const side of [-1, 1]) named(add(torso, [0, 0, 0], cannonGrid(side)), 'desperado-blaster')
    }
    const arm = (side: number) => {
      const joint = add(torso, [side * 4.3, 7.7, 0.1], armGrid(d, side))
      if (d.style === 'fire') named(joint, 'flame-gauntlet')
      if (d.style === 'gold') {
        const armor = new VoxelGrid().box(-1, -1, -2, side * 3, 1, 2, d.plate)
        voxelLine(armor, [0, 1, 1], [side * 4, 3, 1], d.rim, 1.35)
        voxelLine(armor, [side * 2, 0, 2], [side * 4, 2, 1], d.shadow)
        armor.set(side * 5, 3, 1, d.rim)
        named(add(joint, [0, 0, 0], armor), 'miracle-pauldron')
      }
      return joint
    }
    const wing = (side: number) => named(add(torso, [side * 2.9, 8.6, -3.4], wingGrid(d, side)),
      d.style === 'dragon' ? 'white-dragon-wing' : 'insect-wing')
    return {
      torso, head, jaw,
      arms: [arm(1), arm(-1)],
      legs: [add(body, [3.2, 8.5, 0], legGrid(d, 1)), add(body, [-3.2, 8.5, 0], legGrid(d, -1))],
      tail: add(torso, [0, 1.9, -3.3], tailGrid(d)),
      wings: d.style === 'dragon' || d.style === 'cannons' ? [wing(1), wing(-1)] : undefined,
    }
  }, {
    voxelSize: d.size,
    mouth: [0, 0.5, 9.3],
    chest: [0, 14.4, 10.8],
    grip: [0, 4, 10.1],
    special: (parent, { torso, head, arms, wings }, particles) => {
      const [core, mid, edge] = d.colors
      const material = createEnergyMaterial(edge, 0.92)
      const effects = emitters.map(() => {
        const grid = new VoxelGrid()
        if (d.style === 'dragon') {
          for (let x = -3; x <= 3; x++) {
            grid.box(x, x, -1, x, x + 1, 2, x % 2 === 0 ? core : mid)
            grid.box(x, -x, -1, x, -x + 1, 2, x % 2 === 0 ? mid : edge)
          }
        } else if (d.style === 'cannons') {
          grid.box(-1, -1, -2, 1, 1, 3, mid)
            .box(0, -1, 2, 0, 1, 5, core)
            .box(0, 0, -4, 0, 0, -2, edge)
        } else if (d.style === 'fire') {
          grid.box(-2, -1, -1, 2, 1, 3, mid)
            .box(-1, -1, 3, 1, 1, 5, core)
            .set(0, 0, 6, core)
            .box(-2, 0, -4, -1, 1, -2, edge)
            .box(1, -1, -5, 2, 0, -2, edge)
            .box(0, -2, -3, 0, -1, 2, edge)
        } else {
          for (let x = -7; x <= 7; x++) {
            for (let y = -7; y <= 7; y++) {
              const distance = x * x + y * y
              if (distance >= 33 && distance <= 51) grid.set(x, y, 0, distance > 42 ? edge : mid)
              if (distance >= 38 && distance <= 45) grid.set(x, y, 1, core)
            }
          }
        }
        const effect = buildVoxelMesh(grid.toCells(), material, d.size)
        parent.add(effect)
        return effect
      })
      const origin = new THREE.Vector3()
      const ease = THREE.MathUtils.smoothstep
      return (time, previous) => {
        const charge = ease(time, 0.08, 0.65)
        const recoil = ease(time, 0.71, 1.04) * (1 - ease(time, 1.04, 1.61))
        const hold = charge * (1 - ease(time, 1.65, 2.38))
        torso.rotation.x = -0.21 * hold + 0.21 * recoil
        head.rotation.x = -0.14 * hold
        arms[0].rotation.x = (-0.55 - 0.57 * recoil) * hold
        arms[1].rotation.x = arms[0].rotation.x
        arms[0].rotation.z = 0.27 * hold
        arms[1].rotation.z = -0.27 * hold
        if (wings) {
          wings[0].rotation.y = -0.31 * hold
          wings[1].rotation.y = 0.31 * hold
        }
        let largest = 0
        for (const [index, effect] of effects.entries()) {
          const launch = 0.76 + index * 0.17
          const progress = ease(time, launch, launch + 0.95)
          const scale = charge * (1 - ease(time, launch + 0.69, launch + 1.18))
          torso.localToWorld(origin.copy(emitters[index]))
          effect.position.copy(parent.worldToLocal(origin))
          effect.position.z += 0.12 + (d.style === 'cannons' ? 0.91 : 1.06) * progress
          effect.position.y += 0.16 * progress
          effect.rotation.z = d.style === 'gold' ? time * 1.2 : progress * 0.28
          const widen = d.style === 'gold' ? 0.59 + progress * 0.57 : 0.8 + progress * 0.12
          effect.scale.set(scale * widen, scale * widen, scale * (0.7 + progress * 0.51))
          effect.visible = scale > 0.02
          largest = Math.max(largest, scale)
          if (effect.visible && Math.floor(previous / 0.14) < Math.floor(time / 0.14)) {
            particles.spawn(effect.position.x, effect.position.y, effect.position.z,
              0, 0.26, -0.42, edge, 0.39, 0.12)
          }
          if (previous <= launch + 0.77 && time > launch + 0.77) {
            particles.spawnEnergyParticles(effect.position.y, effect.position.z, 6, d.colors, true)
          }
        }
        return largest
      }
    },
  })
}

export function createDemiVeemonVoxelRig() {
  const size = 0.103
  const colors = ['#F9FCFF', '#68CEF8', '#3768C2'] as const
  return createVoxelBipedRig((body, add) => {
    const bodyGrid = ellipsoid(new VoxelGrid(), [0, 2.2, 0], [2.7, 3, 2.25], cobalt)
    ellipsoid(bodyGrid, [0, 1.95, 1.7], [1.9, 2.2, 1.3], pale)
    const torso = add(body, [0, 2.5, 0], bodyGrid)
    const headGrid = ellipsoid(new VoxelGrid(), [0, 3.25, -0.2], [4, 3.65, 3.9], blue)
    ellipsoid(headGrid, [0, 1.9, 2.9], [3.3, 2.05, 2.25], pale)
    headGrid.set(0, 2, 5, cobalt)
    voxelLine(headGrid, [0, 5, 0], [0, 8, 1], blue, 1.15)
    headGrid.set(0, 9, 1, '#77BAED')
    for (const side of [-1, 1]) {
      headGrid.clear(side * 3, 5, -3)
      headGrid.box(side * 2, 2, 4, side * 3, 4, 4, dark)
      headGrid.set(side * 2, 2, 4, '#BD5869')
      headGrid.set(side * 2, 4, 4, pale)
      headGrid.set(side * 3, 4, -3, cobalt)
    }
    const head = add(torso, [0, 4.1, 0.25], headGrid)
    for (const side of [-1, 1]) {
      const ear = new VoxelGrid()
      voxelLine(ear, [0, 0, 0], [side * 2, 1, -2], blue, 1.1)
      voxelLine(ear, [side * 2, 1, -2], [side * 3, 2, -4], '#77BAED')
      named(add(head, [side * 2.75, 4, -1], ear), 'swept-ear')
    }
    const jaw = add(head, [0, 0.25, 1.15], new VoxelGrid()
      .box(-2, -1, 0, 2, 0, 2, pale)
      .box(-1, -1, 2, 1, 0, 3, pale)
      .set(0, 0, 2, '#9D566B'))
    const paw = () => new VoxelGrid().box(-1, -2, -1, 1, 0, 1, cobalt)
      .box(-1, -2, 1, 1, -1, 2, blue)
    const arm = () => new VoxelGrid().box(0, -2, 0, 0, 0, 1, blue).set(0, -2, 2, silver)
    const tail = add(torso, [0, 1.3, -2.3], new VoxelGrid()
      .box(-1, 0, -2, 1, 1, 0, cobalt)
      .box(0, 1, -4, 0, 2, -2, blue))
    return {
      torso, head, jaw, tail,
      arms: [add(torso, [2.6, 2.2, 0.3], arm()), add(torso, [-2.6, 2.2, 0.3], arm())],
      legs: [add(body, [1.8, 2.5, 0.2], paw()), add(body, [-1.8, 2.5, 0.2], paw())],
    }
  }, {
    voxelSize: size,
    mouth: [0, 0.25, 7.6],
    chest: [0, 7.3, 9.2],
    grip: [0, 1.8, 5.8],
    special: (effects, { head, jaw, arms }, particles) => {
      const bubble = buildEnergyOrbMesh(createEnergyMaterial(colors[2], 0.82), 0.089, {
        core: colors[0], mid: colors[1], tip: colors[2],
      })
      effects.add(bubble)
      return (time, previous) => {
        const charge = THREE.MathUtils.smoothstep(time, 0.03, 0.68)
        const flight = THREE.MathUtils.smoothstep(time, 0.72, 1.8)
        const scale = charge * (1 - THREE.MathUtils.smoothstep(time, 1.65, 1.97))
        head.rotation.x = (0.22 - 0.4 * flight) * scale
        jaw.rotation.x = 0.49 * scale
        arms[0].rotation.x = arms[1].rotation.x = -scale * 0.86
        bubble.position.set(0, 0.66 + flight * 0.32, 0.81 + flight * 1.08)
        bubble.rotation.y = time * 7
        bubble.scale.setScalar(scale)
        bubble.visible = scale > 0.02
        if (previous <= 1.84 && time > 1.84) {
          particles.spawnEnergyParticles(bubble.position.y, bubble.position.z, 8, colors, true)
        }
        return scale
      }
    },
  })
}

export const createExVeemonVoxelRig = () => createDragonRig(exVeemon)
export const createPaildramonVoxelRig = () => createDragonRig(paildramon)
export const createFlamedramonVoxelRig = () => createDragonRig(flamedramon)
export const createMagnamonVoxelRig = () => createDragonRig(magnamon)
