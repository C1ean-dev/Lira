import { createVoxelBipedRig } from './voxelBipedRig'
import { createVoxelBipedProjectile } from './voxelBipedProjectile'
import { VoxelGrid } from './voxelBuilder'

const bone = '#E4DFCE'
const ivory = '#FCF0D9'
const boneShadow = '#948E86'
const ink = '#262635'
const tooth = '#FFF0DD'
const metal = '#9AABBD'
const steel = '#4C5B70'
const nickel = '#CFDBDF'
const copper = '#A6553D'

interface DinosaurPalette {
  skin: string
  shade: string
  belly: string
  crest: string
  crestLight: string
  eye: string
}

const tyrannomon: DinosaurPalette = {
  skin: '#CC433C', shade: '#912E3A', belly: '#85A95D',
  crest: '#42718B', crestLight: '#75A3B4', eye: '#F4D661',
}
const darkTyrannomon: DinosaurPalette = {
  skin: '#374457', shade: '#242C42', belly: '#4E7892',
  crest: '#A04649', crestLight: '#E27264', eye: '#FFA54F',
}

function dinosaurTorso(p: DinosaurPalette) {
  const grid = new VoxelGrid()
    .box(-4, 0, -3, 4, 8, 3, p.skin)
    .box(-3, 0, -4, 3, 7, 4, p.skin)
    .box(-3, 1, 4, 3, 6, 4, p.belly)
    .box(-2, 0, 4, 2, 1, 4, p.shade)
    .box(-3, 8, -2, 3, 10, 2, p.skin)
  for (let y = 2; y <= 8; y += 3) {
    grid.box(-1, y, -5, 1, y + 1, -4, p.crest)
    grid.set(0, y + 1, -6, p.crestLight)
    grid.set(-4, y, -1, p.shade).set(4, y, -1, p.shade)
  }
  return grid
}

function dinosaurHead(p: DinosaurPalette) {
  const grid = new VoxelGrid()
    .box(-4, 2, -4, 4, 7, 2, p.skin)
    .box(-3, 7, -3, 3, 8, 2, p.skin)
    .box(-3, 2, 3, 3, 5, 7, p.skin)
    .box(-2, 2, 8, 2, 4, 8, p.shade)
    .box(-2, 5, 3, 2, 5, 6, p.skin)
    .box(-2, 1, 3, 2, 1, 6, ink)
    .box(-1, 7, -4, 1, 8, -3, p.crest)
    .box(0, 8, -5, 0, 9, -4, p.crestLight)
  for (const side of [-1, 1]) {
    grid.clear(side * 4, 7, -4)
    grid.box(side * 4, 3, 0, side * 4, 5, 3, ink)
    grid.set(side * 4, 4, 2, p.eye)
    grid.set(side * 4, 5, 2, tooth)
    grid.box(side * 4, 6, 0, side * 4, 6, 2, p.shade)
    grid.set(side, 4, 8, ink)
    grid.set(side * 2, 1, 5, tooth)
    grid.set(side * 2, 1, 7, tooth)
  }
  return grid
}

function createTyrannomonRig(p: DinosaurPalette, colors: readonly [string, string, string]) {
  const size = 0.086
  return createVoxelBipedRig((body, add) => {
    const torso = add(body, [0, 6.5, 0], dinosaurTorso(p))
    const head = add(torso, [0, 10, 0.8], dinosaurHead(p))
    const jaw = add(head, [0, 0.7, 1.3], new VoxelGrid()
      .box(-3, -1, 0, 3, 0, 5, p.shade)
      .box(-2, -1, 5, 2, 0, 7, p.belly)
      .box(-1, 0, 1, 1, 0, 5, '#9B4853'))
    const arm = (side: number) => new VoxelGrid()
      .box(0, -3, -1, side, 1, 1, p.skin)
      .box(0, -4, 1, side * 2, -2, 3, p.skin)
      .box(side, -4, 3, side * 2, -3, 4, p.shade)
      .set(side, -3, 5, tooth).set(side * 2, -4, 5, tooth)
    const leg = () => new VoxelGrid()
      .box(-2, -4, -2, 2, 0, 2, p.skin)
      .box(-2, -6, -1, 2, -4, 3, p.shade)
      .box(-2, -6, 2, 2, -5, 4, p.skin)
      .set(-2, -6, 5, tooth).set(0, -6, 5, tooth).set(2, -6, 5, tooth)
    const tail = add(torso, [0, 2, -3.7], new VoxelGrid()
      .box(-2, -1, -4, 2, 2, 0, p.skin)
      .box(-1, 0, -8, 1, 2, -4, p.skin)
      .box(0, 1, -11, 0, 2, -8, p.shade)
      .box(0, 2, -12, 0, 3, -10, p.crest)
      .set(0, 3, -7, p.crest).set(0, 3, -3, p.crestLight))
    return {
      torso, head, jaw, tail,
      arms: [add(torso, [4.2, 6.8, 0.8], arm(1)), add(torso, [-4.2, 6.8, 0.8], arm(-1))],
      legs: [add(body, [3.25, 6.5, 0], leg()), add(body, [-3.25, 6.5, 0], leg())],
    }
  }, {
    voxelSize: size, mouth: [0, 0.8, 11], chest: [0, 12.9, 12.8], grip: [0, 4.1, 9.8],
    special: createVoxelBipedProjectile({
      grid: new VoxelGrid()
        .box(-2, -1, -2, 2, 1, 2, colors[1])
        .box(-1, -1, 2, 1, 1, 4, colors[0])
        .box(-1, -2, 0, 1, 2, 1, colors[1])
        .box(-1, -1, -4, 1, 0, -2, colors[2])
        .set(0, 2, -1, colors[2]).set(0, 0, 5, colors[0]),
      size, colors, joint: 'head', origins: [[0, 0.13, 0.85]], range: 0.94, spin: 5,
    }),
  })
}

export const createTyrannomonVoxelRig = () => createTyrannomonRig(tyrannomon, ['#FFF5CF', '#FFAD41', '#D44B2E'])
export const createDarkTyrannomonVoxelRig = () => createTyrannomonRig(darkTyrannomon, ['#FFE4CB', '#F4715D', '#A42E50'])

function fossilRibCage() {
  const grid = new VoxelGrid()
    .box(-2, 0, -2, 2, 2, 2, bone)
    .box(-1, 2, -3, 1, 9, -1, boneShadow)
    .box(0, 2, -4, 0, 9, -3, ivory)
    .box(0, 4, 2, 0, 8, 3, bone)
    .box(-2, 9, -2, 2, 10, 1, bone)
    .box(-1, 10, -1, 1, 11, 2, ivory)
  for (let y = 3; y <= 8; y += 2) {
    for (const side of [-1, 1]) {
      grid.box(side, y, -2, side * 3, y, 0, bone)
      grid.box(side * 3, y, 0, side * 4, y, 2, ivory)
      grid.box(side * 2, y, 2, side * 3, y, 3, ivory)
      grid.set(side, y, 3, boneShadow)
    }
  }
  grid.box(-1, 7, -6, 1, 8, -4, steel)
    .box(-1, 8, -7, 1, 9, -5, '#546B71')
    .box(0, 8, -8, 0, 8, -8, '#E86459')
  return grid
}

export function createSkullGreymonVoxelRig() {
  const size = 0.083
  return createVoxelBipedRig((body, add) => {
    const torso = add(body, [0, 7.5, 0], fossilRibCage())
    const skull = new VoxelGrid()
      .box(-4, 2, -3, 4, 6, 3, bone)
      .box(-3, 6, -2, 3, 7, 3, ivory)
      .box(-3, 2, 4, 3, 5, 7, bone)
      .box(-2, 3, 8, 2, 4, 8, ivory)
      .box(0, 4, 7, 0, 6, 7, ivory)
      .set(0, 6, 8, boneShadow)
    for (const side of [-1, 1]) {
      skull.clear(side * 4, 6, -3)
      skull.box(side * 4, 3, 0, side * 4, 5, 2, ink)
      skull.set(side * 4, 4, 2, '#F15A42')
      skull.box(side * 3, 5, 1, side * 4, 6, 2, ivory)
      skull.box(side * 3, 6, -3, side * 4, 7, -2, bone)
      skull.box(side * 4, 7, -4, side * 4, 8, -3, ivory)
      skull.set(side, 4, 8, ink)
      skull.set(side * 2, 1, 5, tooth).set(side * 2, 1, 7, tooth)
    }
    const head = add(torso, [0, 10.6, 1], skull)
    const jaw = add(head, [0, 0.52, 0.8], new VoxelGrid()
      .box(-3, -1, 0, 3, 0, 6, boneShadow)
      .box(-2, -1, 5, 2, 0, 7, bone)
      .set(-2, 1, 6, tooth).set(2, 1, 6, tooth))
    const arm = (side: number) => new VoxelGrid()
      .box(-1, -1, -1, 1, 1, 1, bone)
      .box(side, -5, 0, side, -1, 1, boneShadow)
      .box(side, -6, 1, side * 2, -4, 2, bone)
      .set(side, -6, 3, tooth).set(side * 2, -5, 3, tooth)
    const leg = () => new VoxelGrid()
      .box(-1, -4, -1, 1, 0, 1, boneShadow)
      .box(-2, -3, 0, 2, -2, 1, bone)
      .box(-1, -6, 0, 1, -4, 1, bone)
      .box(-2, -7, 0, 2, -6, 3, bone)
      .set(-2, -7, 4, tooth).set(0, -7, 4, tooth).set(2, -7, 4, tooth)
    const tailGrid = new VoxelGrid()
    for (let z = 0; z >= -12; z--) {
      const y = Math.floor(-z / 4)
      tailGrid.box(-1, y, z, 1, y + 1, z, z % 2 ? boneShadow : bone)
      if (z % 2 === 0) tailGrid.set(0, y + 2, z, ivory)
    }
    return {
      torso, head, jaw,
      tail: add(torso, [0, 1.2, -2.7], tailGrid),
      arms: [add(torso, [3.6, 8.3, 0.5], arm(1)), add(torso, [-3.6, 8.3, 0.5], arm(-1))],
      legs: [add(body, [3.1, 7.5, 0], leg()), add(body, [-3.1, 7.5, 0], leg())],
    }
  }, {
    voxelSize: size, mouth: [0, 0.5, 10.4], chest: [0, 13.8, 12.2], grip: [0, 4.4, 9.7],
    special: createVoxelBipedProjectile({
      grid: new VoxelGrid()
        .box(-1, -1, -3, 1, 1, 2, '#557178')
        .box(0, -1, 3, 0, 1, 3, '#F49565')
        .set(0, 0, 4, '#FFEAC4')
        .box(0, 0, -5, 0, 0, -4, '#E4504B')
        .set(-2, 0, -3, metal).set(2, 0, -3, metal),
      size, colors: ['#FFF1BD', '#ED8B56', '#C94850'],
      joint: 'torso', origins: [[0, 1.12, -0.17]], range: 1.93, arc: 0.4,
    }),
  })
}

function machineTorso() {
  const grid = new VoxelGrid()
    .box(-4, 0, -3, 4, 9, 3, steel)
    .box(-3, 0, 3, 3, 7, 4, metal)
    .box(-2, 3, 4, 2, 6, 4, '#293549')
    .box(-1, 4, 4, 1, 5, 5, copper)
    .set(0, 5, 5, '#FF9F5A')
    .box(-2, 8, 1, 2, 11, 4, metal)
  for (const side of [-1, 1]) {
    grid.box(side * 3, 7, -4, side * 5, 10, -1, steel)
    grid.box(side * 4, 9, -6, side * 6, 12, 4, metal)
    grid.box(side * 4, 12, -4, side * 6, 12, 3, nickel)
    grid.box(side * 4, 9, 3, side * 6, 12, 5, steel)
    grid.box(side * 4, 9, 6, side * 6, 12, 6, metal)
    grid.box(side * 5, 10, 6, side * 5, 11, 6, ink)
    grid.set(side * 5, 11, 7, '#CA7451')
    grid.box(side * 4, 2, -1, side * 4, 6, 2, copper)
  }
  return grid
}

export function createMachinedramonVoxelRig() {
  const size = 0.083
  return createVoxelBipedRig((body, add) => {
    const torso = add(body, [0, 7.5, 0], machineTorso())
    const head = add(torso, [0, 9.5, 3.7], new VoxelGrid()
      .box(-3, 1, -3, 3, 5, 2, metal)
      .box(-2, 5, -2, 2, 6, 2, nickel)
      .box(-2, 1, 3, 2, 3, 6, steel)
      .box(-1, 2, 6, 1, 3, 7, nickel)
      .box(-3, 3, 1, 3, 4, 3, ink)
      .box(-3, 3, 3, 3, 3, 3, '#EE5340')
      .box(-1, 6, -3, 1, 7, -2, copper)
      .set(0, 6, 2, '#EE8657'))
    const jaw = add(head, [0, 0.25, 0.9], new VoxelGrid()
      .box(-2, -1, 1, 2, 0, 5, metal)
      .box(-1, 0, 4, 1, 0, 6, copper)
      .set(-2, 0, 5, nickel).set(2, 0, 5, nickel))
    const claw = (side: number) => new VoxelGrid()
      .box(-1, -3, -1, 1, 1, 1, steel)
      .box(side * -1, -6, 0, side * 2, -3, 3, metal)
      .box(side, -6, 3, side * 2, -4, 3, nickel)
      .box(side * -1, -6, 4, 0, -5, 5, steel)
      .box(side * 2, -6, 4, side * 2, -5, 5, steel)
      .set(side * -1, -5, 6, nickel).set(side * 2, -5, 6, nickel)
    const leg = () => new VoxelGrid()
      .box(-2, -4, -2, 2, 0, 2, steel)
      .box(-2, -5, 1, 2, -3, 3, metal)
      .box(-2, -7, -1, 2, -5, 3, steel)
      .box(-2, -6, 2, 2, -6, 4, metal)
      .set(-2, -7, 4, nickel).set(0, -7, 5, nickel).set(2, -7, 4, nickel)
    const tail = new VoxelGrid()
    for (let z = 0; z >= -10; z--) {
      const y = Math.floor(-z / 3)
      tail.box(-1, y, z, 1, y + 1, z, z % 2 ? steel : metal)
    }
    return {
      torso, head, jaw, tail: add(torso, [0, 1.5, -2.9], tail),
      arms: [add(torso, [4.5, 6.7, 1.4], claw(1)), add(torso, [-4.5, 6.7, 1.4], claw(-1))],
      legs: [add(body, [3.3, 7.5, 0], leg()), add(body, [-3.3, 7.5, 0], leg())],
    }
  }, {
    voxelSize: size, mouth: [0, 0.2, 9.6], chest: [0, 12.9, 14.1], grip: [0, 4, 11],
    special: createVoxelBipedProjectile({
      grid: new VoxelGrid().box(-1, -1, -2, 1, 1, 4, '#F27651')
        .box(0, -1, 1, 0, 1, 5, '#FFA75D').box(0, 0, 2, 0, 0, 7, '#FFF2BC'),
      size, colors: ['#FFF2BC', '#FFA75D', '#D95445'], joint: 'torso',
      origins: [[0.415, 0.88, 0.62], [-0.415, 0.88, 0.62]], range: 0.95,
    }),
  })
}
