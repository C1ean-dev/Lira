import * as THREE from 'three'
import { buildVoxelMesh, VoxelGrid } from './voxelBuilder'
import { createVoxelBipedRig } from './voxelBipedRig'
import { buildEnergyOrbMesh, createEnergyMaterial } from './voxelProps'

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
  size: 0.079, skin: '#314A86', belly: '#5267A9', plate: red, rim: scarlet, shadow: dark, accent: aqua,
  style: 'cannons', colors: ['#F7FBFF', '#AA9AFB', '#5D59D3'],
}
const flamedramon: DragonDesign = {
  size: 0.086, skin: cobalt, belly: '#3E83D5', plate: red, rim: scarlet, shadow: '#662E39', accent: gold,
  style: 'fire', colors: ['#FFF3AF', '#F59A3C', '#D74628'],
}
const magnamon: DragonDesign = {
  size: 0.086, skin: '#2754A4', belly: '#447CC3', plate: gold, rim: '#FDE184', shadow: bronze, accent: aqua,
  style: 'gold', colors: ['#FFFFEB', '#FFD26C', '#F3973D'],
}

function torsoGrid(d: DragonDesign) {
  const grid = new VoxelGrid()
    .box(-3, 0, -2, 3, 7, 2, d.skin)
    .box(-2, 2, 3, 2, 7, 3, d.belly)
    .box(-4, 5, -2, 4, 8, 2, d.skin)
    .box(-2, 8, -1, 2, 10, 1, d.skin)
  if (d.style === 'dragon') {
    for (let x = -2; x <= 2; x++) {
      grid.set(x, 5 + x, 4, cobalt)
      grid.set(x, 5 - x, 4, cobalt)
    }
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
      grid.box(side * 3, 5, 4, side * 4, 7, 4, d.plate)
      grid.set(side * 3, 8, 4, d.rim)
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
      grid.box(side * 4, 7, -5, side * 4, 9, -4, scarlet)
      grid.set(side * 4, 9, -5, gold)
      grid.set(side * 5, 8, -5, red)
      grid.set(side * 5, 8, -4, gold)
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
    grid.box(side, -5, -2, side * 2, -4, 1, red)
    grid.set(side * 2, -3, -2, gold)
    grid.set(side * 2, -6, 2, gold)
    grid.set(side, -5, 3, gold)
    grid.set(0, -6, 3, gold)
    grid.set(side, -7, 3, gold)
    grid.box(side, -8, 3, side, -7, 4, pale)
  }
  if (d.style === 'gold') {
    grid.box(side * 2, 1, -1, side * 3, 3, 1, d.plate)
    grid.set(side * 3, 3, 1, d.rim)
    grid.box(-1, -6, 3, 1, -4, 3, gold)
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
  const grid = new VoxelGrid()
  const translucentLook = d.style === 'cannons'
  for (let x = 0; x <= 10; x++) {
    const y = Math.floor(x * 0.73)
    const depth = -Math.floor(x / 3)
    const bottom = y - Math.min(x + 1, 6) + (x > 3 ? x % 3 : 0)
    grid.box(side * x, bottom, depth, side * x, y, depth, translucentLook ? '#6A84A7' : pale)
    grid.set(side * x, y, depth, translucentLook ? silver : '#F5F7F2')
    grid.set(side * x, bottom, depth, translucentLook ? '#475A7A' : silver)
    if (x && x % 3 === 0) grid.box(side * x, bottom + 1, depth + 1, side * x, y - 1, depth + 1, silver)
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
    .box(side * 3, 2, -2, side * 5, 4, 1, dark)
    .box(side * 5, 1, -1, side * 6, 4, 4, '#637491')
    .box(side * 5, 4, 1, side * 6, 4, 4, silver)
    .box(side * 5, 2, 5, side * 6, 3, 5, dark)
    .set(side * 6, 3, 5, aqua)
}

function createDragonRig(d: DragonDesign) {
  const emission = d.style === 'cannons' ? [[5.55, 2.7, 5.6], [-5.55, 2.7, 5.6]]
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
      add(torso, [0, 0, 0], cannonGrid(1))
      add(torso, [0, 0, 0], cannonGrid(-1))
    }
    return {
      torso, head, jaw,
      arms: [add(torso, [4.3, 7.7, 0.1], armGrid(d, 1)), add(torso, [-4.3, 7.7, 0.1], armGrid(d, -1))],
      legs: [add(body, [3.2, 8.5, 0], legGrid(d, 1)), add(body, [-3.2, 8.5, 0], legGrid(d, -1))],
      tail: add(torso, [0, 1.9, -3.3], tailGrid(d)),
      wings: d.style === 'dragon' || d.style === 'cannons' ? [
        add(torso, [2.9, 8.6, -3.4], wingGrid(d, 1)),
        add(torso, [-2.9, 8.6, -3.4], wingGrid(d, -1)),
      ] : undefined,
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
    const torso = add(body, [0, 2.5, 0], new VoxelGrid()
      .box(-2, 0, -2, 2, 4, 2, cobalt)
      .box(-1, 0, 2, 1, 3, 3, pale)
      .box(-1, 3, -1, 1, 5, 1, blue))
    const headGrid = new VoxelGrid()
      .box(-3, 0, -3, 3, 5, 3, blue)
      .box(-2, 5, -2, 2, 6, 2, blue)
      .box(-2, 0, 3, 2, 3, 4, pale)
      .box(-1, 1, 4, 1, 2, 5, blue)
      .set(0, 2, 5, cobalt)
      .box(0, 6, -1, 0, 7, 1, cobalt)
      .box(0, 7, 0, 0, 8, 1, blue)
      .set(0, 9, 1, silver)
    for (const side of [-1, 1]) {
      headGrid.clear(side * 3, 5, -3)
      headGrid.box(side * 2, 2, 4, side * 3, 4, 4, dark)
      headGrid.set(side * 2, 2, 4, '#BD5869')
      headGrid.set(side * 2, 4, 4, pale)
      headGrid.set(side * 3, 4, -3, cobalt)
    }
    const head = add(torso, [0, 4.1, 0.25], headGrid)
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
