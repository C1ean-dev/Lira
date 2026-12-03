import * as THREE from 'three'
import { VoxelGrid, buildVoxelMesh } from './voxelBuilder'
import { ellipsoid, named, voxelLine } from './voxelSculpt'
import { createVoxelBipedRig } from './voxelBipedRig'
import { createEnergyMaterial } from './voxelProps'

const size = 0.081
const skin = '#ED871B'
const skinLight = '#FFB743'
const skinShade = '#BA5314'
const stripe = '#2656A5'
const metal = '#A9BDC8'
const highlight = '#E3EFF0'
const steel = '#556B81'
const dark = '#263243'
const purple = '#63408A'
const violet = '#A46FC8'
const wingEdge = '#3D285D'
const energy = '#FFAA29'

function torsoGrid() {
  const grid = ellipsoid(new VoxelGrid(), [0, 5.4, -0.5], [4.9, 6.7, 4.5], skin)
  ellipsoid(grid, [0, 2.6, 1.8], [3.9, 3.7, 3.1], skinLight)
  grid.box(-3, 9, -2, 3, 12, 2, skin)
    .box(-4, 4, -4, 4, 9, 4, steel)
    .box(-3, 4, 5, 3, 9, 5, metal)
    .box(-2, 9, 5, 2, 9, 5, highlight)
    .box(-1, 3, 5, 1, 3, 5, steel)
  for (const side of [-1, 1]) {
    grid.box(side * 4, 4, 5, side * 4, 8, 5, steel)
    grid.box(side, 5, 5, side * 3, 7, 5, dark)
    grid.box(side, 5, 6, side * 3, 5, 6, steel)
    grid.box(side, 7, 6, side * 3, 8, 6, highlight)
    grid.set(side * 2, 6, 6, '#A84932')
    grid.box(side * 4, 1, -2, side * 4, 2, 1, stripe)
  }
  return grid
}

function headGrid() {
  const grid = new VoxelGrid()
    .box(-4, 1, -3, 4, 6, 2, metal)
    .box(-3, 6, -2, 3, 7, 2, highlight)
    .box(-3, 2, 3, 3, 5, 7, steel)
    .box(-2, 3, 7, 2, 5, 8, metal)
    .box(-2, 5, 3, 2, 5, 7, highlight)
    .box(-1, 6, 6, 1, 7, 7, steel)
    .box(0, 8, 7, 0, 9, 8, highlight)
    .box(-2, 2, 4, 2, 2, 7, dark)
    .box(-2, 5, -6, 2, 6, -4, '#A82F32')
    .box(-1, 6, -8, 1, 7, -5, '#D84E45')
    .set(0, 7, -9, '#EA764C')
  for (const side of [-1, 1]) {
    grid.clear(side * 4, 6, -3)
    grid.box(side * 4, 6, -3, side * 5, 7, -2, steel)
    grid.box(side * 5, 7, -3, side * 6, 8, -3, metal)
    grid.set(side * 6, 9, -4, highlight)
    grid.box(side * 4, 2, 1, side * 4, 4, 3, dark)
    grid.set(side * 4, 3, 2, '#5BC45E')
    grid.set(side * 4, 3, 3, '#C2F685')
    grid.set(side * 4, 4, 3, highlight)
    grid.set(side * 2, 1, 6, highlight)
  }
  return grid
}

function armGrid(side: number) {
  if (side === 1) {
    const grid = ellipsoid(new VoxelGrid(), [0.65, -1.1, 0.2], [2.8, 2.8, 2.45], skin)
    ellipsoid(grid, [1.65, -4.75, 1.25], [2.9, 3.15, 2.85], steel)
    grid.box(-1, -6, 2, 4, -4, 3, metal)
    grid.box(0, -5, 4, 3, -4, 4, highlight)
    grid.box(-1, -7, 4, 4, -6, 5, dark)
    for (const [x, reach] of [[-1, 8], [1, 10], [4, 8]]) {
      voxelLine(grid, [x, -6, 5], [x, -7, reach - 1], metal, 1.1)
      grid.set(x, -8, reach, highlight)
    }
    for (const y of [-3, -5]) grid.set(4, y, 2, '#984234')
    return grid
  }
  return new VoxelGrid()
    .box(-2, -3, -1, 1, 1, 1, skin)
    .box(-3, -6, 0, -1, -3, 2, skinShade)
    .box(-3, -6, 2, -1, -4, 3, skinLight)
    .box(-3, -3, 1, -3, -3, 2, stripe)
    .set(-3, -5, 4, highlight)
    .set(-2, -6, 4, highlight)
    .set(-1, -5, 4, highlight)
}

function legGrid(side: number) {
  const grid = new VoxelGrid()
    .box(-2, -4, -2, 2, 0, 2, skin)
    .box(-2, -7, -1, 2, -4, 2, skinShade)
    .box(-2, -7, 0, 2, -5, 4, skin)
    .box(-1, -5, 2, 1, -5, 4, skinLight)
    .box(side * 2, -2, -1, side * 2, -2, 1, stripe)
  for (const claw of [-2, 0, 2]) {
    grid.box(claw, -7, 5, claw, -7, 6, highlight)
  }
  return grid
}

function wingGrid(side: number) {
  const grid = new VoxelGrid()
  // A torn membrane runs between the stepped upper spar and the lower ribs.
  for (let x = 0; x <= 12; x++) {
    const crest = Math.floor(x * 0.69)
    const notch = x % 5 === 3 ? 3 : x % 5 === 2 ? 2 : 0
    const bottom = Math.min(crest, Math.floor(x * 0.19) - 4 + notch)
    const z = -Math.floor(x / 3)
    grid.box(side * x, bottom, z, side * x, crest, z, purple)
    grid.box(side * x, crest, z, side * x, crest + 1, z, violet)
    grid.set(side * x, bottom, z, wingEdge)
    if (x % 4 === 0) grid.set(side * x, bottom + 1, z, wingEdge)
    if (x > 0 && x % 3 === 0) {
      grid.box(side * x, bottom + 1, z + 1, side * x, crest - 1, z + 1, purple)
    }
  }
  return grid
}

export function createMetalGreymonVoxelRig() {
  return createVoxelBipedRig((body, add) => {
    const torso = add(body, [0, 7.5, 0], torsoGrid())
    const head = add(torso, [0, 11.5, 0.6], headGrid())
    const jaw = add(head, [0, 0.4, 1.4], new VoxelGrid()
      .box(-3, -1, 0, 3, 0, 5, skinShade)
      .box(-2, -1, 5, 2, 0, 7, skinLight)
      .box(-1, 0, 2, 1, 0, 6, '#8D333A')
      .set(-2, 1, 5, highlight)
      .set(2, 1, 5, highlight))
    const tail = add(torso, [0, 2, -3.7], new VoxelGrid()
      .box(-2, -1, -4, 2, 1, 0, skin)
      .box(-1, 0, -8, 1, 2, -4, skin)
      .box(-1, 1, -10, 1, 2, -8, skinLight)
      .box(-1, 2, -6, 1, 2, -5, stripe)
      .set(0, 2, -11, steel))
    return {
      torso, head, jaw, tail,
      arms: [named(add(torso, [4.4, 8.2, 0.5], armGrid(1)), 'trident-arm'), add(torso, [-4.4, 8.2, 0.5], armGrid(-1))],
      legs: [add(body, [3.1, 7.5, 0], legGrid(1)), add(body, [-3.1, 7.5, 0], legGrid(-1))],
      wings: [add(torso, [3.4, 9, -3.9], wingGrid(1)), add(torso, [-3.4, 9, -3.9], wingGrid(-1))],
    }
  }, {
    voxelSize: size,
    mouth: [0, 0, 10.8],
    chest: [0, 14, 12.5],
    grip: [0, 4, 10.1],
    special: (parent, { torso, head, wings }, particles) => {
      const material = createEnergyMaterial('#A73E0A')
      const missiles = [-1, 1].map((side) => {
        const grid = new VoxelGrid()
          .box(-1, -1, -2, 1, 1, 1, metal)
          .box(-1, -1, 0, 1, 1, 0, '#8E3727')
          .box(0, -1, 2, 0, 1, 2, highlight)
          .set(0, 0, 3, '#FFF0AC')
          .set(0, 0, -3, energy)
          .set(0, 0, -4, '#ED5F23')
        const missile = buildVoxelMesh(grid.toCells(), material, size * 0.74)
        missile.rotation.y = side * 0.1
        parent.add(missile)
        return missile
      })
      const muzzle = new THREE.Vector3()
      return (time, previous) => {
        const charge = THREE.MathUtils.smoothstep(time, 0, 0.61)
        const recoil = Math.sin(Math.PI * THREE.MathUtils.smoothstep(time, 0.66, 1.3))
        const brace = charge * (1 - THREE.MathUtils.smoothstep(time, 1.6, 2.5))
        torso.rotation.x = -0.15 * brace - 0.11 * recoil
        head.rotation.x = 0.14 * brace
        if (wings) {
          wings[0].rotation.y = -0.27 * brace
          wings[1].rotation.y = 0.27 * brace
        }
        let scale = 0
        for (const [index, missile] of missiles.entries()) {
          const side = index === 0 ? -1 : 1
          const launch = 0.68 + index * 0.17
          const flight = THREE.MathUtils.clamp((time - launch) / 0.85, 0, 1)
          const strength = charge * (1 - THREE.MathUtils.smoothstep(flight, 0.68, 1))
          torso.localToWorld(muzzle.set(side * 2.3 * size, 6.2 * size, 6.8 * size))
          missile.position.copy(parent.worldToLocal(muzzle))
          missile.position.x += side * flight * 0.26
          missile.position.z += flight * 1.64
          missile.scale.setScalar(strength)
          missile.visible = strength > 0.02
          scale = Math.max(scale, strength)
          if (flight > 0 && flight < 1 && Math.floor(previous / 0.09) < Math.floor(time / 0.09)) {
            particles.spawn(missile.position.x, missile.position.y, missile.position.z - 0.22,
              side * 0.14, 0.15, -0.7, energy, 0.34, 0.15, 0.7)
          }
        }
        return scale
      }
    },
  })
}
