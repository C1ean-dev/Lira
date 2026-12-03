import * as THREE from 'three'
import { buildVoxelMesh, VoxelGrid } from './voxelBuilder'
import { createVoxelBipedRig } from './voxelBipedRig'
import { createEnergyMaterial } from './voxelProps'
import { ellipsoid, named, voxelLine } from './voxelSculpt'

const size = 0.09
const fur = '#BACCE4'
const pale = '#EEECDD'
const shade = '#7E9DBD'
const blue = '#325A9E'
const blueLight = '#6191CF'
const ink = '#283754'
const denim = '#536D87'
const denimShade = '#374A61'
const belt = '#635043'
const copper = '#B98B54'
const glove = '#242B3D'
const steel = '#ABB8C8'
const gold = '#E9BD5B'

function torsoGrid() {
  const grid = new VoxelGrid()
    .box(-3, 0, -2, 3, 3, 2, denimShade)
    .box(-3, 2, -2, 3, 6, 2, fur)
    .box(-2, 9, -2, 2, 10, 2, pale)
    .box(-1, 9, 3, 1, 9, 4, pale)
    .box(-3, 1, 3, 3, 2, 3, belt)
    .box(-1, 1, 4, 1, 2, 4, copper)
    .set(0, 2, 4, steel)
  ellipsoid(grid, [0, 6.75, 0], [4.8, 3.45, 3.35], fur)
  ellipsoid(grid, [0, 6.55, 2], [3.75, 3.45, 2.1], pale)
  for (const side of [-1, 1]) {
    voxelLine(grid, [side * 2, 8, 3], [side * 4, 9, 0], shade, 1)
    grid.box(side * 3, 4, -2, side * 3, 5, 1, blue)
    grid.box(side * 4, 7, -2, side * 4, 8, 1, blue)
    grid.box(side * 3, 7, 3, side * 3, 8, 4, fur)
    grid.set(side * 2, 6, 3, shade)
  }
  return grid
}

function headGrid() {
  const grid = new VoxelGrid()
    .box(-3, 1, -3, 3, 5, 2, fur)
    .box(-2, 4, -3, 2, 6, 2, pale)
    .box(-2, 1, 3, 2, 3, 5, pale)
    .box(-1, 2, 6, 1, 3, 6, ink)
    .box(-1, 4, 3, 1, 4, 4, blue)
    .box(-2, 6, -4, 2, 7, -2, blue)
  voxelLine(grid, [0, 6, -2], [0, 8, -6], blue, 1.45)
  voxelLine(grid, [0, 8, -6], [0, 10, -8], blueLight)
  for (const side of [-1, 1]) {
    grid.clear(side * 3, 5, -3)
    grid.box(side * 2, 5, -3, side * 3, 7, -2, blue)
    grid.box(side * 3, 7, -3, side * 3, 8, -2, blueLight)
    grid.set(side * 3, 9, -3, blue)
    grid.set(side * 3, 7, -2, shade)
    grid.box(side * 2, 3, 3, side * 3, 4, 3, ink)
    grid.set(side * 2, 3, 3, gold)
    grid.set(side * 2, 4, 3, pale)
    grid.box(side * 3, 0, -2, side * 4, 2, 0, pale)
    grid.set(side * 4, 0, -3, shade)
    grid.set(side * 2, 1, 5, pale)
  }
  return grid
}

function armGrid(side: number) {
  const grid = new VoxelGrid()
    .box(-1, -3, -1, 1, 1, 1, fur)
    .box(side, -5, -1, side * 2, -2, 2, shade)
    .box(side, -6, 0, side * 2, -4, 2, glove)
    .box(side, -7, 1, side * 2, -6, 3, denimShade)
    .box(side, -4, 2, side * 2, -4, 2, belt)
    .set(side * 2, -4, 3, steel)
    .set(side * 2, -6, 3, copper)
    .set(side, -7, 4, pale)
    .set(side * 2, -7, 4, pale)
  if (side === 1) {
    grid.box(side * 2, -1, -1, side * 2, 0, 1, denim)
    grid.set(side * 2, 1, 1, steel)
  } else {
    grid.box(-2, -2, -1, -2, -1, 1, blue)
    grid.set(-2, -2, 2, blueLight)
  }
  return grid
}

function legGrid(side: number) {
  const grid = new VoxelGrid()
    .box(-2, -4, -2, 2, 0, 2, denim)
    .box(-2, -4, 2, 2, -2, 2, denimShade)
    .box(-1, -6, -1, 1, -4, 1, fur)
    .box(-2, -7, -1, 2, -6, 2, shade)
    .box(-2, -7, 1, 2, -6, 3, fur)
    .box(side, -4, 2, side * 2, -3, 2, pale)
    .set(side * 2, -1, 2, copper)
  voxelLine(grid, [-2, -3, 3], [1, -2, 3], denimShade)
  voxelLine(grid, [-1, -4, 3], [2, -3, 3], pale)
  for (const x of [-2, 0, 2]) grid.box(x, -7, 4, x, -7, 5, pale)
  return grid
}

export function createWereGarurumonVoxelRig() {
  return createVoxelBipedRig((body, add) => {
    const torso = add(body, [0, 7.5, 0], torsoGrid())
    const head = add(torso, [0, 10, 0.8], headGrid())
    const jaw = add(head, [0, 0.4, 0.8], new VoxelGrid()
      .box(-2, -1, 0, 2, 0, 4, shade)
      .box(-1, -1, 4, 1, 0, 5, pale)
      .box(-1, 0, 1, 1, 0, 4, '#8A4A5F')
      .set(-2, 0, 4, pale)
      .set(2, 0, 4, pale))
    return {
      torso, head, jaw,
      arms: [add(torso, [4.05, 8, 0.2], armGrid(1)), add(torso, [-4.05, 8, 0.2], armGrid(-1))],
      legs: [
        named(add(body, [2.9, 7.5, 0], legGrid(1)), 'ripped-denim-leg'),
        named(add(body, [-2.9, 7.5, 0], legGrid(-1)), 'ripped-denim-leg'),
      ],
    }
  }, {
    voxelSize: size,
    mouth: [0, 0.4, 8.5],
    chest: [0, 14, 10.8],
    grip: [0, 4.4, 9.1],
    special: (parent, { torso, head, arms }, particles) => {
      const material = createEnergyMaterial('#3D68D6', 0.86)
      const slashGrid = new VoxelGrid()
      for (let x = -4; x <= 4; x++) {
        const y = 2 - Math.floor(x * x / 6)
        slashGrid.set(x, y, 0, x % 2 === 0 ? '#EAF8FF' : '#9BBEF7')
        if (Math.abs(x) < 4) slashGrid.set(x, y - 1, -1, '#625CE3')
      }
      const slashes = [-1, 1].map(() => {
        const slash = buildVoxelMesh(slashGrid.toCells(), material, size * 1.23)
        parent.add(slash)
        return slash
      })
      return (time, previous) => {
        const windup = THREE.MathUtils.smoothstep(time, 0.06, 0.6)
        const swing = THREE.MathUtils.smoothstep(time, 0.63, 1.13)
        const recover = 1 - THREE.MathUtils.smoothstep(time, 1.3, 2.46)
        torso.rotation.y = (0.5 * windup - 0.99 * swing) * recover
        torso.rotation.x = 0.18 * swing * recover
        head.rotation.y = -0.38 * windup * (1 - swing)
        arms[0].rotation.x = (-1.65 * windup + 1.25 * swing) * recover
        arms[1].rotation.x = (-0.55 * windup - 0.7 * swing) * recover
        arms[0].rotation.z = 0.48 * windup * (1 - swing)
        let scale = 0
        for (const [index, slash] of slashes.entries()) {
          const side = index === 0 ? 1 : -1
          const launch = 0.67 + index * 0.18
          const strength = THREE.MathUtils.smoothstep(time, launch, launch + 0.18)
            * (1 - THREE.MathUtils.smoothstep(time, launch + 0.46, launch + 0.87))
          slash.visible = strength > 0.02
          const travel = THREE.MathUtils.smoothstep(time, launch, launch + 0.85)
          slash.scale.setScalar(strength)
          slash.position.set(side * (0.43 - 0.7 * travel), 1.23 + index * 0.2, 0.75 + 1.28 * travel)
          slash.rotation.z = side * (0.53 - 0.91 * travel)
          scale = Math.max(scale, strength)
          if (previous <= launch + 0.13 && time > launch + 0.13) {
            particles.spawnSlashSparks(side, 0.35, slash.position.y, slash.position.z)
          }
        }
        return scale
      }
    },
  })
}
