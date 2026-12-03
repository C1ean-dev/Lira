import * as THREE from 'three'
import { createVoxelBipedRig } from './voxelBipedRig'
import { buildVoxelMesh, VoxelGrid } from './voxelBuilder'
import { ellipsoid, named, voxelLine } from './voxelSculpt'
import { createEnergyMaterial } from './voxelProps'

const size = 0.078
const ivory = '#E9E8E0'
const snow = '#F8F8F0'
const silver = '#A6B3C3'
const dark = '#333F53'
const gold = '#E3AB45'
const amber = '#AD7426'
const red = '#A6373D'
const vermilion = '#E26352'
const blue = '#396F9E'
const cyan = '#8CF5FB'
const steelRim = '#70899F'

function torsoGrid() {
  return new VoxelGrid()
    .box(-3, 0, -2, 3, 7, 2, ivory)
    .box(-2, 0, 3, 2, 1, 3, silver)
    .box(-3, 2, 3, 3, 6, 3, snow)
    .box(-4, 5, -2, 4, 9, 2, ivory)
    .box(-3, 7, 3, 3, 9, 3, silver)
    .box(-2, 4, 4, 2, 7, 4, dark)
    .box(-1, 4, 4, 1, 8, 4, gold)
    .box(-2, 6, 4, 2, 6, 4, gold)
    .set(0, 6, 5, cyan)
    .box(-2, 9, -1, 2, 11, 1, dark)
}

function helmetGrid() {
  const grid = new VoxelGrid()
    .box(-3, 1, -3, 3, 6, 2, ivory)
    .box(-2, 6, -2, 2, 7, 3, snow)
    .box(-2, 1, 3, 2, 5, 3, silver)
    .box(-2, 4, 4, 2, 5, 4, dark)
    .box(-1, 2, 4, 1, 3, 4, snow)
    .box(0, 3, 5, 0, 9, 5, gold)
    .set(0, 7, 4, snow)
    .set(0, 8, 4, gold)
    .set(0, 9, 5, snow)
  for (const side of [-1, 1]) {
    grid.clear(side * 3, 6, -3)
    grid.set(side, 4, 4, cyan)
    grid.box(side * 3, 4, -2, side * 4, 5, 0, silver)
    grid.box(side * 4, 5, -2, side * 4, 8, -1, snow)
    grid.set(side * 4, 9, -2, gold)
  }
  return grid
}

function capeGrid() {
  const grid = new VoxelGrid()
  for (let y = 0; y >= -17; y--) {
    const edge = 4 + Math.floor(-y * 0.45)
    const sweep = Math.floor(-y * 0.23)
    for (let x = -edge; x <= edge; x++) {
      if (y < -14 && Math.abs(x) > edge - 2 + (x < 0 ? 1 : 0)) continue
      const fold = Math.round(1.1 * Math.cos(x * 0.75))
      const z = Math.floor(y * 0.47) + fold + Math.round(Math.abs(x) / 4)
      grid.set(x + sweep, y, z, fold < 0 ? silver : snow)
      grid.set(x + sweep, y, z + 1, fold < 0 ? red : vermilion)
    }
  }
  return grid
}

function armGrid(dragon: boolean) {
  const casing = dragon ? amber : blue
  const armor = dragon ? gold : silver
  const grid = new VoxelGrid()
    .box(-1, -3, -1, 1, 1, 1, ivory)
    .box(-2, -2, -2, 2, 1, 2, snow)
    .box(-2, -6, -1, 2, -3, 2, casing)
    .box(-2, -7, 0, 2, -4, 3, armor)
    .box(-1, -7, 4, 1, -4, 4, casing)
    .box(-1, -8, 3, 1, -6, 4, dark)
  for (const side of [-1, 1]) {
    grid.set(side * 2, -4, 3, dragon ? '#E46D39' : cyan)
    grid.set(side * 2, -5, 3, dark)
    grid.box(side * 2, -4, 0, side * 3, -3, 0, armor)
    grid.set(side * 3, -2, 0, snow)
  }
  if (dragon) {
    grid.box(0, -6, 5, 0, -3, 5, gold)
    grid.box(-1, -8, 4, -1, -7, 5, ivory)
    grid.box(1, -8, 4, 1, -7, 5, ivory)
  } else {
    ellipsoid(grid, [0, -5, 2.8], [3.2, 2.7, 2.6], blue)
    grid.box(-1, -7, 5, 1, -5, 9, steelRim)
    grid.box(-1, -7, 10, 1, -5, 10, silver)
    grid.set(0, -6, 10, dark)
    for (const s of [-1, 1]) {
      voxelLine(grid, [s * 2, -4, 1], [s * 3, -2, -1], silver)
      grid.set(s * 2, -5, 5, cyan)
    }
  }
  return grid
}

function legGrid(side: number) {
  return new VoxelGrid()
    .box(-2, -4, -2, 2, 0, 1, ivory)
    .box(-1, -6, -1, 1, -4, 1, silver)
    .box(-2, -8, -2, 2, -6, 2, ivory)
    .box(-2, -8, 2, 2, -7, 4, snow)
    .box(-1, -6, 2, 1, -4, 2, snow)
    .box(side * 2, -6, 0, side * 2, -4, 1, gold)
    .box(-1, -8, 4, 1, -8, 4, gold)
}

export function createOmnimonVoxelRig() {
  return createVoxelBipedRig((body, add) => {
    const torso = add(body, [0, 8.5, 0], torsoGrid())
    const head = add(torso, [0, 11, 0.3], helmetGrid())
    const jaw = add(head, [0, 0.6, 0.9], new VoxelGrid()
      .box(-2, -1, 0, 2, 0, 3, silver)
      .box(-1, 0, 3, 1, 0, 3, ivory))
    const dragonArm = add(torso, [5.4, 8.4, 0], armGrid(true))
    const cannonArm = named(add(torso, [-5.4, 8.4, 0], armGrid(false)), 'garuru-cannon')
    const sword = new VoxelGrid().box(-2, -1, -1, 2, 0, 1, steelRim)
    for (let reach = 1; reach <= 14; reach++) {
      const width = reach < 10 ? 2 : reach < 13 ? 1 : 0
      const z = Math.floor(reach * 0.42)
      sword.box(-width, -reach, z, width, -reach, z + 1, silver)
      sword.set(width, -reach, z + 1, snow)
      sword.set(-width, -reach, z + 1, snow)
      if (width > 0) sword.set(0, -reach, z + 1, reach < 6 ? gold : steelRim)
    }
    const greySword = named(add(dragonArm, [0, -7, 4.5], sword), 'grey-sword')
    greySword.rotation.set(-1.1, 0.28, 0.19)
    return {
      torso, head, jaw,
      arms: [dragonArm, cannonArm],
      legs: [add(body, [3.1, 8.5, 0], legGrid(1)), add(body, [-3.1, 8.5, 0], legGrid(-1))],
      tail: add(torso, [0, 9, -3.6], capeGrid()),
    }
  }, {
    voxelSize: size,
    mouth: [0, 0.8, 6.2],
    chest: [0, 14.9, 10.7],
    grip: [0, 3.8, 10.1],
    special: (parent, { torso, head, arms }, particles) => {
      const swordGrid = new VoxelGrid()
        .box(-1, -1, 0, 1, 1, 1, gold)
        .box(-1, -1, 2, 1, 0, 7, silver)
        .box(0, -1, 2, 0, 1, 8, snow)
        .box(0, 0, 8, 0, 0, 9, snow)
        .set(0, 1, 5, '#92E8F1')
        .set(0, 1, 7, gold)
      const blade = buildVoxelMesh(swordGrid.toCells(), createEnergyMaterial('#9ED9F7', 0.6), size)
      const beamGrid = new VoxelGrid()
        .box(-1, -1, 0, 1, 1, 5, '#53B9F4')
        .box(0, 0, 1, 0, 0, 8, '#E6FFFF')
        .box(-1, 0, 5, 1, 0, 6, '#8AF6FF')
        .set(0, 1, 5, '#AFFBFF')
      const beam = buildVoxelMesh(beamGrid.toCells(), createEnergyMaterial('#3A84F9'), size)
      parent.add(blade, beam)
      const muzzle = new THREE.Vector3()
      const rotation = new THREE.Quaternion()
      const parentRotation = new THREE.Quaternion()
      return (time, previous) => {
        const ready = THREE.MathUtils.smoothstep(time, 0.04, 0.48)
        const swing = THREE.MathUtils.smoothstep(time, 0.55, 1.07)
        const aim = THREE.MathUtils.smoothstep(time, 0.99, 1.31)
        const flight = THREE.MathUtils.smoothstep(time, 1.38, 2.13)
        const settle = 1 - THREE.MathUtils.smoothstep(time, 2.07, 2.48)
        torso.rotation.y = (0.48 * ready - 0.93 * swing + 0.51 * aim) * settle
        head.rotation.y = -0.5 * torso.rotation.y
        arms[0].rotation.x = (-1.44 * ready + 1.05 * swing) * settle
        arms[1].rotation.x = (-0.24 * ready - 0.66 * aim) * settle
        const bladeStrength = ready * (1 - THREE.MathUtils.smoothstep(time, 1.24, 1.86))
        arms[0].localToWorld(muzzle.set(0, -7.2 * size, 5.5 * size))
        blade.position.copy(parent.worldToLocal(muzzle))
        parent.getWorldQuaternion(parentRotation).invert()
        blade.quaternion.copy(parentRotation.multiply(arms[0].getWorldQuaternion(rotation)))
        blade.rotateY(0.16 - 1.25 * swing)
        blade.rotateX(-0.23 * swing)
        blade.scale.setScalar(bladeStrength)
        blade.visible = bladeStrength > 0.02
        const beamStrength = THREE.MathUtils.smoothstep(time, 1.18, 1.44)
          * (1 - THREE.MathUtils.smoothstep(time, 1.96, 2.28))
        arms[1].localToWorld(muzzle.set(0, -6 * size, 10.5 * size))
        beam.position.copy(parent.worldToLocal(muzzle))
        beam.position.z += 1.12 * flight
        beam.scale.set(beamStrength, beamStrength, beamStrength * (0.8 + flight))
        beam.visible = beamStrength > 0.02
        if (previous <= 0.87 && time > 0.87) particles.spawnSlashSparks(1, 0.5, 1.55, 0.9)
        if (beam.visible && Math.floor(previous / 0.1) < Math.floor(time / 0.1)) {
          particles.spawnEnergyParticles(beam.position.y, beam.position.z, 3, [snow, cyan, blue])
        }
        return Math.max(bladeStrength, beamStrength)
      }
    },
  })
}
