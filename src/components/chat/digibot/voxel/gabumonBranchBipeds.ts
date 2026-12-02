import * as THREE from 'three'
import { createVoxelBipedRig } from './voxelBipedRig'
import { createVoxelBipedProjectile } from './voxelBipedProjectile'
import { VoxelGrid } from './voxelBuilder'

const bone = '#E3D8BE'
const ivory = '#FAEDCA'
const slate = '#3A435A'
const navy = '#26334E'
const steel = '#60768E'
const chrome = '#BDCFD7'
const black = '#202434'

export function createOgremonVoxelRig() {
  const size = 0.087
  const green = '#72A34E'
  const shade = '#537B3E'
  const light = '#A1C36E'
  const leather = '#73524F'
  const red = '#9B4C54'
  return createVoxelBipedRig((body, add) => {
    const torso = add(body, [0, 6.5, 0], new VoxelGrid()
      .box(-3, 0, -2, 3, 3, 2, leather)
      .box(-4, 3, -3, 4, 8, 3, green)
      .box(-2, 3, 4, 2, 6, 4, light)
      .box(-3, 6, 3, 3, 8, 3, light)
      .box(-4, 1, 2, 4, 2, 3, leather)
      .box(-2, 0, 3, 2, 2, 3, red)
      .box(-1, 0, 4, 1, 2, 4, slate)
      .box(-1, 8, -1, 1, 10, 1, shade))
    const skull = new VoxelGrid()
      .box(-3, 1, -3, 3, 7, 3, green)
      .box(-2, 6, 3, 2, 7, 4, shade)
      .box(-2, 2, 4, 2, 4, 4, light)
      .box(-1, 3, 5, 1, 4, 5, green)
      .box(-1, 6, -4, 1, 8, -4, ivory)
      .box(-2, 7, -5, 2, 8, -3, bone)
      .box(0, 8, -5, 0, 9, -4, ivory)
    for (const side of [-1, 1]) {
      skull.box(side * 3, 4, -1, side * 4, 6, 1, shade)
      skull.set(side * 5, 6, 0, green)
      skull.box(side, 5, 4, side * 2, 6, 4, black)
      skull.set(side * 2, 5, 4, '#F38255')
      skull.set(side, 6, 4, ivory)
      skull.box(side * 2, 3, -4, side * 3, 7, -3, bone)
      skull.box(side * 2, 1, -5, side * 3, 4, -4, ivory)
      skull.box(side * 2, 7, -2, side * 2, 9, -1, bone)
      skull.set(side * 2, 10, -2, ivory)
    }
    const head = add(torso, [0, 9.3, 0.6], skull)
    const jaw = add(head, [0, 0.35, 1.15], new VoxelGrid()
      .box(-2, -1, 0, 2, 0, 3, shade)
      .box(-1, -1, 2, 1, 0, 4, green)
      .box(-2, 0, 4, -2, 2, 4, ivory)
      .box(2, 0, 4, 2, 2, 4, ivory)
      .set(0, 0, 3, '#81434C'))
    const arm = (side: number) => new VoxelGrid()
      .box(-1, -4, -2, 1, 1, 1, green)
      .box(0, -7, 0, side * 2, -3, 2, light)
      .box(-1, -6, 0, 1, -5, 3, leather)
      .set(0, -5, 3, bone)
      .set(side, -7, 3, shade)
    const clubArm = add(torso, [-4.65, 7.3, 0.15], arm(-1))
    add(clubArm, [0.15, -6.6, 2.7], new VoxelGrid()
      .box(-1, 0, -1, 1, 1, 3, bone)
      .box(-1, 1, 3, 1, 3, 5, ivory)
      .box(-2, 2, 5, 2, 4, 7, bone)
      .box(-1, 3, 7, 1, 5, 8, ivory)
      .set(-2, 4, 6, ivory).set(2, 3, 6, ivory))
    const leg = () => new VoxelGrid()
      .box(-2, -3, -2, 2, 0, 2, shade)
      .box(-2, -4, -1, 2, -2, 2, green)
      .box(-2, -6, 0, 2, -4, 3, leather)
      .box(-2, -6, 2, 2, -5, 4, green)
      .set(-2, -6, 4, ivory).set(0, -6, 4, ivory).set(2, -6, 4, ivory)
    return {
      torso, head, jaw,
      arms: [add(torso, [4.65, 7.3, 0.15], arm(1)), clubArm],
      legs: [add(body, [3.05, 6.5, 0], leg()), add(body, [-3.05, 6.5, 0], leg())],
    }
  }, {
    voxelSize: size, mouth: [0, 0.6, 7.7], chest: [0, 11.8, 10.8], grip: [0, 3.2, 10],
    special: createVoxelBipedProjectile({
      grid: new VoxelGrid()
        .box(-2, -1, -1, 2, 1, 2, '#AA76D8')
        .box(-1, -2, -2, 1, 2, 2, '#A95DCB')
        .box(-1, -1, 3, 1, 1, 3, '#FFDFFB')
        .set(0, 0, 4, '#FFF3F5').set(0, 2, -1, '#6E4398'),
      size, colors: ['#FFF3F5', '#A95DCB', '#733E9D'],
      joint: 'hand', origins: [[0.055, -0.58, 0.29]], range: 1.02, spin: 4.2,
    }),
  })
}

export function createDrimogemonVoxelRig() {
  const size = 0.087
  const purple = '#746095'
  const light = '#A383AF'
  const shade = '#514670'
  const pink = '#D394AB'
  const teeth = '#DAD3BF'
  let drill: THREE.Group
  const launch = createVoxelBipedProjectile({
    grid: new VoxelGrid()
      .box(-2, -1, -3, 2, 1, 2, '#7E82AD')
      .box(-1, -2, -2, 1, 2, 1, chrome)
      .box(-1, -1, 2, 1, 1, 4, '#DAEDF1')
      .box(0, 0, 4, 0, 0, 6, ivory)
      .set(2, 1, -2, '#979AD3').set(-2, -1, -1, '#979AD3'),
    size: 0.074, colors: ['#F3EFFF', '#B2A0DF', '#6D65A0'],
    joint: 'head', origins: [[0, 0.22, 0.83]], range: 0.82, spin: 19.2,
  })
  return createVoxelBipedRig((body, add) => {
    const torso = add(body, [0, 5.5, 0], new VoxelGrid()
      .box(-4, 0, -3, 4, 8, 3, purple)
      .box(-5, 1, -2, 5, 6, 2, purple)
      .box(-3, 1, 4, 3, 6, 4, light)
      .box(-2, 2, 4, 2, 5, 4, pink)
      .box(-3, 0, -4, 3, 5, -4, shade)
      .box(-2, 8, -1, 2, 9, 2, purple))
    const head = add(torso, [0, 8.2, 0.65], new VoxelGrid()
      .box(-4, 0, -3, 4, 6, 3, purple)
      .box(-3, 6, -2, 3, 7, 2, light)
      .box(-2, 0, 3, 2, 3, 4, light)
      .box(-3, 3, 4, -1, 4, 4, black)
      .box(1, 3, 4, 3, 4, 4, black)
      .set(-2, 3, 4, '#E6C374').set(2, 3, 4, '#E6C374')
      .box(-1, 2, 5, 1, 4, 5, pink)
      .box(-4, 5, -2, -3, 7, 0, shade)
      .box(3, 5, -2, 4, 7, 0, shade)
      .set(-3, 7, 0, pink).set(3, 7, 0, pink))
    drill = add(head, [0, 3.2, 5.4], new VoxelGrid()
      .box(-1, -1, 0, 1, 1, 2, steel)
      .box(-2, 0, 1, 2, 0, 1, chrome)
      .box(0, -2, 1, 0, 2, 1, chrome)
      .box(-1, -1, 3, 1, 1, 3, chrome)
      .box(0, 0, 4, 0, 0, 5, ivory))
    const jaw = add(head, [0, 0.3, 1.45], new VoxelGrid()
      .box(-2, -1, 0, 2, 0, 3, shade)
      .box(-1, -1, 2, 1, -1, 4, pink)
      .set(-2, 0, 3, teeth).set(2, 0, 3, teeth))
    const arm = (side: number) => new VoxelGrid()
      .box(-1, -4, -1, 1, 1, 2, purple)
      .box(side * -1, -6, 0, side * 2, -3, 3, light)
      .box(side * -1, -6, 2, side * 2, -5, 4, shade)
      .box(side * 2, -6, 4, side * 2, -5, 6, teeth)
      .box(0, -6, 4, 0, -5, 6, teeth)
      .set(side * -1, -6, 5, ivory)
    const leg = () => new VoxelGrid()
      .box(-2, -3, -2, 2, 0, 2, shade)
      .box(-2, -5, -1, 2, -3, 3, purple)
      .box(-1, -5, 3, 1, -4, 4, pink)
      .set(-1, -5, 5, teeth).set(1, -5, 5, teeth)
    const tail = add(torso, [0, 1.1, -3.6], new VoxelGrid()
      .box(-1, -1, -3, 1, 1, 0, purple).box(0, 1, -5, 0, 2, -3, light))
    return {
      torso, head, jaw, tail,
      arms: [add(torso, [4.3, 6.3, 0.35], arm(1)), add(torso, [-4.3, 6.3, 0.35], arm(-1))],
      legs: [add(body, [3.1, 5.5, 0], leg()), add(body, [-3.1, 5.5, 0], leg())],
    }
  }, {
    voxelSize: size, mouth: [0, -0.6, 8.9], chest: [0, 10.8, 11.6], grip: [0, 3.1, 10.8],
    special: (effects, parts, particles) => {
      const animateLaunch = launch(effects, parts, particles)
      return (time, previous) => {
        const scale = animateLaunch(time, previous)
        drill.rotation.z += (time - previous) * 24 * scale
        return scale
      }
    },
  })
}

export function createCresGarurumonVoxelRig() {
  const size = 0.079
  const gold = '#D8A246'
  const bright = '#FDE39A'
  const bronze = '#8E6942'
  const fur = '#95ABC3'
  const cape = '#43557E'
  const aqua = '#71E7F0'
  return createVoxelBipedRig((body, add) => {
    const torsoGrid = new VoxelGrid()
      .box(-3, 0, -2, 3, 8, 2, navy)
      .box(-4, 4, -3, 4, 9, 2, gold)
      .box(-3, 5, 3, 3, 9, 3, bright)
      .box(-2, 2, 3, 2, 5, 3, bronze)
      .box(-2, 0, 3, 2, 2, 3, gold)
      .box(-1, 5, 4, 1, 7, 4, steel)
      .set(0, 6, 4, aqua)
      .box(-2, 9, -1, 2, 11, 2, fur)
    for (const side of [-1, 1]) {
      torsoGrid.box(side * 3, 6, 3, side * 4, 8, 3, gold)
      torsoGrid.box(side * 3, 8, -3, side * 5, 10, -1, bronze)
      torsoGrid.set(side * 4, 10, -2, bright)
    }
    const torso = add(body, [0, 8.5, 0], torsoGrid)
    const skull = new VoxelGrid()
      .box(-3, 1, -3, 3, 6, 2, gold)
      .box(-2, 5, -2, 2, 7, 2, bright)
      .box(-2, 1, 3, 2, 4, 5, steel)
      .box(-1, 2, 6, 1, 3, 6, black)
      .box(-1, 4, 5, 1, 4, 5, chrome)
      .box(0, 6, 3, 0, 8, 4, bright)
    for (const side of [-1, 1]) {
      skull.box(side * 3, 2, 1, side * 3, 4, 3, navy)
      skull.set(side * 3, 3, 3, aqua)
      skull.set(side * 3, 4, 3, bright)
      skull.box(side * 3, 5, -2, side * 4, 7, -1, gold)
      skull.box(side * 4, 7, -3, side * 4, 9, -2, bright)
      skull.set(side * 4, 10, -3, chrome)
    }
    const head = add(torso, [0, 10.6, 0.7], skull)
    const jaw = add(head, [0, 0.3, 1.35], new VoxelGrid()
      .box(-2, -1, 0, 2, 0, 3, fur).box(-1, -1, 3, 1, 0, 4, chrome))
    const arm = (side: number) => new VoxelGrid()
      .box(-1, -4, -1, 1, 1, 1, navy)
      .box(-2, -1, -2, 2, 2, 2, gold)
      .box(side, 1, -2, side * 3, 2, 1, bright)
      .box(-1, -7, 0, 1, -4, 2, bronze)
      .box(-2, -7, 1, 2, -4, 3, gold)
      .box(-1, -6, 3, 1, -5, 3, bright)
      .set(side * 2, -5, 3, aqua)
    const left = add(torso, [4.8, 8.15, 0], arm(1))
    const polearm = new VoxelGrid()
      .box(0, -5, 0, 0, 10, 0, steel)
      .box(0, -3, 1, 0, 8, 1, navy)
      .box(-1, 8, 0, 1, 10, 1, bronze)
      .box(-1, 9, 1, 2, 11, 2, gold)
      .box(1, 9, 1, 3, 13, 1, bright)
      .box(2, 11, 1, 4, 12, 1, chrome)
      .set(3, 13, 1, chrome).set(4, 11, 1, bright)
      .set(1, 10, 2, aqua)
    add(left, [1.5, -5.7, 3.0], polearm)
    const leg = (side: number) => new VoxelGrid()
      .box(-2, -4, -2, 2, 0, 1, navy)
      .box(-1, -6, -1, 1, -4, 2, bronze)
      .box(-2, -8, -2, 2, -6, 3, gold)
      .box(-1, -6, 3, 1, -4, 3, bright)
      .box(-2, -8, 3, 2, -8, 4, steel)
      .set(side * 2, -6, 2, aqua)
    const capeGrid = new VoxelGrid()
    for (let y = 0; y >= -13; y--) {
      const edge = Math.min(5, 3 + Math.floor(-y / 4))
      const depth = -Math.floor(-y / 4)
      capeGrid.box(-edge, y, depth, edge, y, depth, cape)
      capeGrid.set(-edge, y, depth - 1, gold).set(edge, y, depth - 1, gold)
      if (y % 4 === 0) capeGrid.box(-edge + 1, y, depth + 1, edge - 1, y, depth + 1, cape)
    }
    return {
      torso, head, jaw,
      arms: [left, add(torso, [-4.8, 8.15, 0], arm(-1))],
      legs: [add(body, [3.1, 8.5, 0], leg(1)), add(body, [-3.1, 8.5, 0], leg(-1))],
      tail: add(torso, [0, 8.4, -3.6], capeGrid),
    }
  }, {
    voxelSize: size, mouth: [0, 0.55, 7.7], chest: [0, 14.2, 9.8], grip: [0, 3.9, 10.2],
    special: createVoxelBipedProjectile({
      grid: new VoxelGrid()
        .box(-2, -3, 0, 1, -3, 1, bright)
        .box(-3, -2, 0, -1, -1, 1, '#FCD985')
        .box(-3, 0, 0, -2, 1, 1, gold)
        .box(-2, 2, 0, 0, 3, 1, bright)
        .box(0, 3, 0, 2, 3, 1, '#FFF2D7')
        .set(2, 4, 0, '#FBE5A2').set(1, -4, 0, gold),
      size: 0.097, colors: ['#FFF2D7', '#FDC76A', '#B98543'], joint: 'hand',
      origins: [[0.14, 0.14, 0.32]], range: 0.93, spin: -2.6,
    }),
  })
}
