import { addDigitalHazard } from './guilmonLineModels'
import { createVoxelBipedProjectile } from './voxelBipedProjectile'
import { createVoxelBipedRig } from './voxelBipedRig'
import { VoxelGrid } from './voxelBuilder'
import { ellipsoid, named, voxelLine, voxelRing } from './voxelSculpt'

const pearl = '#EEE9E4'
const silver = '#BBC0CC'
const silverShade = '#7C8299'
const gold = '#D9AD61'
const goldLight = '#F6D589'
const crimson = '#AB394B'
const ruby = '#DA5B59'
const wine = '#74283E'
const steelBlack = '#3D344B'
const sides = [1, -1] as const

export function createGallantmonVoxelRig() {
  const size = 0.071
  const armor = ellipsoid(new VoxelGrid(), [0, 2.15, -0.17], [3.84, 3.85, 2.75], wine)
  ellipsoid(armor, [0, 5.83, 0.03], [4.49, 4.01, 3.18], silverShade)
  ellipsoid(armor, [0, 5.47, 1.67], [3.88, 3.59, 2.3], pearl)
  ellipsoid(armor, [0, 1.88, 1.08], [3.26, 2.79, 1.96], silver)
  const cuirass = new VoxelGrid()
  for (const side of sides) {
    voxelLine(cuirass, [side * 3.43, 6.48, 3.25], [0, 2.71, 3.77], gold, 1.12)
    voxelLine(cuirass, [side * 1.72, 5.4, 4.02], [0, 4.13, 4.77], crimson, 1.05)
    voxelLine(cuirass, [side * 2.95, 0.4, 2.03], [side * 4.19, -3.82, 0.68], silver, 1.3)
    voxelLine(cuirass, [side * 3.26, 0.31, 2.43], [side * 4.59, -3.33, 1.24], gold)
  }
  cuirass.set(0, 4, 5, ruby).set(0, 6, 5, goldLight)
  const helm = ellipsoid(new VoxelGrid(), [0, 2.13, 0.18], [3.7, 3.85, 3.25], silver)
  ellipsoid(helm, [0, 4.37, -0.03], [3.99, 2.87, 3.53], pearl)
  ellipsoid(helm, [0, 2.37, 2.85], [3.23, 1.37, 1.7], steelBlack)
  ellipsoid(helm, [0, 0.15, 2.67], [2.68, 1.26, 1.54], silverShade)
  for (const side of sides) {
    helm.set(side * 2, 2, 4, '#6CD3E0').set(side, 2, 4, '#A1E1DA')
    voxelLine(helm, [side * 2.53, 2.78, 3.07], [side * 4.46, 6.55, -1.54], gold, 1.15)
    voxelLine(helm, [side * 4.13, 5.07, -0.92], [side * 4.97, 7.71, -2.66], pearl, 1.07)
  }
  const plume = voxelLine(new VoxelGrid(), [0, 5.17, 2.85], [0, 8.17, -0.81], ruby, 1.34)
  voxelLine(plume, [0, 8.17, -0.81], [0, 8.75, -4.02], crimson, 1.16)
  voxelLine(plume, [0, 8.75, -4.02], [0, 7.11, -6.79], wine)
  const cape = new VoxelGrid()
  for (let y = 0; y >= -19; y--) {
    const width = 4.1 + Math.min(4.5, -y * 0.29)
    const z = -0.14 * -y
    for (let x = -Math.floor(width); x <= Math.floor(width); x++) {
      const fold = Math.cos(x * 0.96)
      cape.set(x + -y * 0.12, y + Math.abs(x) * Number(y < -15) * 0.16, z + fold,
        fold > 0.3 ? ruby : fold > -0.5 ? crimson : wine)
    }
  }
  const gauntlet = (side: number) => {
    const g = ellipsoid(new VoxelGrid(), [side * 0.54, -0.11, 0.03], [2.67, 2.61, 2.95], silverShade)
    ellipsoid(g, [side * 0.83, 0.47, 1.01], [2.72, 2.11, 2.43], pearl)
    voxelLine(g, [side * 1.89, 1.15, 2.35], [side * 2.98, -0.87, 1.94], gold, 1.02)
    voxelLine(g, [side * 0.65, -2.09, 0.33], [side * 1.31, -7.66, 1.48], crimson, 1.64)
    ellipsoid(g, [side * 1.21, -5.53, 1.43], [1.86, 2.71, 1.93], pearl)
    ellipsoid(g, [side * 1.37, -8, 1.55], [1.5, 1.5, 1.5], silverShade)
    return g
  }
  const greave = (side: number) => {
    const g = voxelLine(new VoxelGrid(), [0, 0, 0], [side * 0.62, -7.51, 0.29], crimson, 1.8)
    ellipsoid(g, [side * 0.35, -4.63, 0.75], [1.95, 3.2, 1.69], silver)
    ellipsoid(g, [side * 0.72, -8.98, 1.04], [1.82, 2.5, 1.96], pearl)
    ellipsoid(g, [side * 0.73, -10.87, 2.14], [1.78, 1.38, 2.62], silver)
    g.box(side - 1, -12, 0, side + 1, -12, 3, steelBlack)
    voxelLine(g, [0, -6.9, 2.14], [side * 0.8, -9.51, 2.75], gold, 1.03)
    g.box(side - 1, -11, 3, side + 1, -10, 4, gold)
    return g
  }
  const gram = voxelLine(new VoxelGrid(), [-1.53, -12.93, 2.3], [-2.05, 3.12, 3.95], silverShade, 1.07)
  for (const [y, radius] of [[-7.08, 2.6], [-4.57, 2.34], [-1.45, 1.85], [1.64, 1.3]]) {
    ellipsoid(gram, [-2.15 - (y + 7) * 0.15, y, 3.53 + (y + 7) * 0.19], [radius, 2.75, radius], pearl)
  }
  voxelLine(gram, [-1.15, -7.56, 4.79], [-4.14, 8.83, 5.43], silver, 1.19)
  voxelLine(gram, [-3.62, 3.57, 5.07], [-4.68, 10.55, 5.7], pearl, 1.08)
  voxelRing(gram, [-2.1, -6.5, 5.23], [2.01, 1.2], gold)
  gram.set(-3, 2, 6, ruby)
  const aegis = ellipsoid(new VoxelGrid(), [2.83, -5.01, 3.61], [4.8, 5.65, 1.61], wine)
  ellipsoid(aegis, [2.96, -4.88, 4.53], [4.12, 4.89, 1.17], silver)
  voxelRing(aegis, [2.94, -4.9, 5.67], [3.94, 4.7], goldLight)
  voxelRing(aegis, [2.94, -4.9, 5.93], [2.6, 3.08], crimson)
  ellipsoid(aegis, [2.94, -4.95, 5.7], [2, 2.38, 0.93], pearl)
  voxelLine(aegis, [2.95, -6.44, 6.65], [2.95, -3.13, 6.65], crimson)
  voxelLine(aegis, [1.59, -4.59, 6.7], [4.56, -4.59, 6.7], crimson)
  for (const [x, y] of [[0, -2], [6, -2], [0, -8], [6, -8]]) aegis.set(x, y, 6, '#FBE8B3')

  const beam = voxelLine(new VoxelGrid(), [0, 0, -6], [0, 0, 8], '#F2FBF5', 1.07)
  voxelLine(beam, [-2, 0, 0], [0, 0, 5], '#7BDCE4')
  voxelLine(beam, [2, 0, 0], [0, 0, 5], '#7BDCE4')
  return createVoxelBipedRig((root, add) => {
    const torso = add(root, [0, 12.5, -0.12], armor)
    const head = add(torso, [0, 8.45, 0.32], helm)
    named(add(torso, [0, 0, 0.17], cuirass), 'holy-cuirass')
    named(add(head, [0, 0, 0], plume), 'crimson-crest')
    const left = add(torso, [4.15, 7.38, 0.21], gauntlet(1))
    const right = add(torso, [-4.15, 7.38, 0.21], gauntlet(-1))
    named(add(left, [0, 0, 0.15], aegis), 'aegis-shield')
    named(add(right, [0, 0, 0.16], gram), 'gram-lance')
    return {
      torso, head,
      jaw: add(head, [0, -0.48, 1.3], ellipsoid(new VoxelGrid(), [0, 0, 1.61], [2.03, 0.95, 1.47], silverShade)),
      arms: [left, right],
      legs: [add(root, [2.32, 12.5, 0], greave(1)), add(root, [-2.32, 12.5, 0], greave(-1))],
      tail: named(add(torso, [0, 8.1, -2.78], cape), 'crimson-cape'),
    }
  }, {
    voxelSize: size, mouth: [0, 0.24, 6.96], chest: [0, 17.23, 10.16], grip: [0, 0.8, 9],
    special: createVoxelBipedProjectile({
      grid: beam, size, colors: ['#F3FEED', '#83DAE7', '#4685B3'],
      joint: 'hand', hand: 1, origins: [[-0.12, -0.39, 0.70]], range: 0.85,
    }),
  })
}

function megidramonWing(side: number) {
  const g = new VoxelGrid()
  const span = 16
  for (let x = 0; x <= span; x++) {
    const t = x / span
    const y = Math.round(t * 11 + Math.sin(Math.PI * t) * 3.4)
    const z = Math.round(-0.22 * x)
    const fade = Math.sin(Math.PI * (0.22 + t * 0.78))
    const scallop = x > 5 ? 2.0 * Math.abs(Math.sin(t * Math.PI * 4)) : 0
    const chord = Math.max(1, Math.round(fade * 10 - scallop))
    g.box(side * x, y - chord, z - 1, side * x, y, z, x > 8 ? '#A74149' : '#7D3449')
    g.set(side * x, y, z, ruby)
    g.set(side * x, y - chord, z, x % 3 === 0 ? '#D08762' : wine)
    if (chord > 4) g.set(side * x, y - Math.round(chord * 0.42), z, '#BA5E56')
  }
  voxelLine(g, [side * 13, 10.56, -2.82], [side * 17.0, 12.26, -4.21], '#E2A274')
  return g
}

export function createMegidramonVoxelRig() {
  const size = 0.068
  const bone = '#DECBBA'
  const boneShade = '#A897A3'
  const scales = '#B93F47'
  const deep = '#792941'
  const breastplate = ellipsoid(new VoxelGrid(), [0, 3.5, -0.37], [5.06, 6.3, 4.04], deep)
  ellipsoid(breastplate, [0, 6.06, 0.6], [5.64, 4.69, 4.31], scales)
  ellipsoid(breastplate, [0, 4.67, 2.62], [4.23, 4.39, 2.52], boneShade)
  ellipsoid(breastplate, [0, 4.57, 3.34], [3.72, 3.63, 2.19], bone)
  const hazard = addDigitalHazard(new VoxelGrid(), 5, 5, '#593748', ruby)
  const ribs = new VoxelGrid()
  for (const side of sides) {
    for (const y of [1.7, 3.68, 5.73]) {
      voxelLine(ribs, [side * 2.55, y - 0.43, 4.76], [side * 4.15, y + 0.75, 2.41], bone, 1.1)
      voxelLine(ribs, [side * 4.15, y + 0.75, 2.41], [side * 4.99, y + 1.1, -0.5], boneShade, 1.05)
    }
  }
  const skull = ellipsoid(new VoxelGrid(), [0, 2.62, -0.3], [4.51, 4.45, 4.16], scales)
  ellipsoid(skull, [0, 2.1, 4.76], [3.55, 2.13, 4.24], '#CD5354')
  ellipsoid(skull, [0, 1.62, 6.87], [2.71, 1.84, 2.47], scales)
  for (const side of sides) {
    ellipsoid(skull, [side * 3.82, 3.48, 2.65], [1.34, 1.29, 1.73], steelBlack)
    skull.set(side * 5, 4, 3, '#FFD173').set(side * 5, 3, 3, '#B96953').set(side * 4, 4, 4, '#FFF0BD')
    voxelLine(skull, [side * 3.1, 4.37, 3.43], [side * 4.27, 7.83, 1.37], deep, 1.57)
    voxelLine(skull, [side * 4.19, 7.3, 1.42], [side * 4.59, 9.1, 0.66], ruby, 1.07)
    voxelLine(skull, [side * 3.5, 2.63, -0.47], [side * 6.9, 5.2, -4.58], scales, 1.24)
    voxelLine(skull, [side * 4.65, 3.24, -1.38], [side * 7.58, 5.8, -5.85], boneShade)
    voxelLine(skull, [side * 1.34, 2.15, 8.36], [side * 2.4, 1.64, 8.82], deep)
    skull.set(side * 2, 0, 8, bone).set(side * 3, 0, 6, bone)
  }
  const coil = voxelLine(new VoxelGrid(), [0, 0, 0], [0.2, -4.15, -0.78], deep, 3.26)
  voxelLine(coil, [0.2, -4.15, -0.78], [1.17, -7.99, -2.31], deep, 3.04)
  voxelLine(coil, [1.17, -7.99, -2.31], [3.65, -8.75, -5.01], scales, 2.81)
  voxelLine(coil, [3.65, -8.75, -5.01], [7.9, -9.31, -7.3], deep, 2.39)
  voxelLine(coil, [7.9, -9.31, -7.3], [11.7, -8, -6.45], scales, 1.94)
  voxelLine(coil, [11.7, -8, -6.45], [12.6, -5.59, -3.51], deep, 1.41)
  voxelLine(coil, [12.6, -5.59, -3.51], [11.81, -3.58, -1.95], scales, 1.15)
  voxelLine(coil, [11.81, -3.58, -1.95], [10.22, -2.88, -0.73], ruby, 1.05)
  coil.box(3, -11, -6, 5, -11, -4, deep)
  for (const [x, y, z, width] of [[0.45, -4.2, 1.73, 2.05], [1.45, -6.65, 0.81, 2.3], [3.66, -7.67, -2.55, 2.17],
    [6.14, -8.09, -4.88, 1.75], [9.7, -8.14, -5.25, 1.2], [11.7, -6.05, -3.83, 0.8]]) {
    voxelLine(coil, [x - width, y - 0.32, z - 0.3], [x + width, y + 0.46, z], bone, 1.11)
  }
  const arm = (side: number) => {
    const g = ellipsoid(new VoxelGrid(), [side * 0.34, 0.22, 0.09], [2.44, 2.73, 2.72], deep)
    voxelLine(g, [side * 0.43, 0.7, 1.84], [side * 2.74, -5.04, 2.15], scales, 1.92)
    ellipsoid(g, [side * 2.78, -5.66, 2.19], [2.28, 2.93, 2.1], boneShade)
    voxelLine(g, [side * 3.6, -4.08, 1.2], [side * 6.61, 0.93, -3.69], steelBlack, 1.47)
    voxelLine(g, [side * 4.16, -3.78, 1.19], [side * 7.37, 2.13, -5.14], bone, 1.18)
    for (const digit of [-1, 0, 1]) {
      const x = side * 2.9 + digit * 1.45
      voxelLine(g, [x, -6.96, 2.98], [x, -8.01, 4.18], boneShade)
      voxelLine(g, [x, -8.01, 4.18], [x + side * 0.77, -9.14, 5.47 - Math.abs(digit) * 0.66], bone)
    }
    return g
  }
  const flame = ellipsoid(new VoxelGrid(), [0, 0, 1.0], [2.65, 2.42, 4.2], '#E3654B')
  voxelLine(flame, [0, 0, 0.63], [0, 0, 7.62], '#FFF1BD', 1.73)
  for (const side of sides) {
    voxelLine(flame, [side * 0.7, 0.26, -1.33], [side * 3.2, side * 0.93, -3.62], '#BB414C', 1.12)
  }

  return createVoxelBipedRig((root, add) => {
    const torso = add(root, [0, 11.5, -0.3], breastplate)
    named(add(torso, [0, 0, 0.42], hazard), 'digital-hazard')
    named(add(torso, [0, 0, 0.08], ribs), 'rib-armor')
    const head = add(torso, [0, 9.14, 2.01], skull)
    return {
      torso, head,
      jaw: add(head, [0, -0.4, 1.27], ellipsoid(new VoxelGrid(), [0, 0, 3.8], [3, 1.44, 4.7], bone)
        .box(-1, 1, 4, 1, 1, 7, deep)),
      arms: [named(add(torso, [4.44, 7.8, 0.2], arm(1)), 'arm-blade'),
        named(add(torso, [-4.44, 7.8, 0.2], arm(-1)), 'arm-blade')],
      tail: named(add(torso, [0, 0, -1.91], coil), 'serpentine-body'),
      wings: [named(add(torso, [2.82, 7.35, -3.97], megidramonWing(1)), 'tattered-dragon-wing'),
        named(add(torso, [-2.82, 7.35, -3.97], megidramonWing(-1)), 'tattered-dragon-wing')],
    }
  }, {
    voxelSize: size, mouth: [0, 0.68, 10.54], chest: [0, 15.1, 9.93], grip: [0, 2, 9.14],
    special: createVoxelBipedProjectile({
      grid: flame, size, colors: ['#FFE6B4', '#ED8056', '#BD454D'], joint: 'head',
      origins: [[0, 0.10, 0.64]], range: 0.68, spin: 2,
    }),
  })
}
