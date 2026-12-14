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
  const white = '#F4F1EC'
  const brightRed = '#C1272D'
  const deepRed = '#8E1B25'
  // Torso: white cuirass, narrow waist, red belt, pointed fauld (settei front)
  const armor = ellipsoid(new VoxelGrid(), [0, 2.0, -0.2], [3.5, 3.6, 2.6], silverShade)
  ellipsoid(armor, [0, 5.6, 0.1], [4.1, 3.7, 3.0], silver)
  ellipsoid(armor, [0, 5.2, 1.6], [3.6, 3.4, 2.2], white)
  ellipsoid(armor, [0, 6.9, 1.9], [3.1, 2.2, 1.9], pearl)
  ellipsoid(armor, [0, 1.4, 1.2], [2.7, 2.2, 1.8], white)
  armor.box(-2, -1, 2, 2, 0, 3, brightRed) // belt
  armor.set(0, -1, 4, goldLight)
  // pointed white fauld over the hips
  for (let y = -2; y >= -6; y--) {
    const half = Math.max(0, 3 - (-2 - y))
    armor.box(-half, y, 2, half, y, 3, y < -4 ? silver : white)
  }
  armor.set(0, -7, 3, silver)
  for (const side of sides) {
  }
  // small Digital Hazard triangle on the abdomen
  armor.set(0, 3, 4, brightRed).set(-1, 2, 4, brightRed).set(1, 2, 4, brightRed)
  armor.set(0, 2, 4, white)
  const cuirass = new VoxelGrid()
  cuirass.set(0, 7, 4, goldLight)
  // Helm: silver crown, red faceplate, yellow eyes, grille, pointed ear-horns
  const helm = ellipsoid(new VoxelGrid(), [0, 2.0, 0.1], [3.4, 3.7, 3.1], silver)
  ellipsoid(helm, [0, 4.2, -0.1], [3.6, 2.6, 3.3], white)
  ellipsoid(helm, [0, 2.6, 2.7], [2.9, 2.2, 1.6], brightRed) // red faceplate
  ellipsoid(helm, [0, 0.2, 2.6], [2.4, 1.3, 1.5], silverShade) // grille/muzzle
  for (let x = -1; x <= 1; x++) helm.set(x, 0, 4, steelBlack)
  helm.set(0, 1, 4, steelBlack)
  for (const side of sides) {
    helm.set(side * 2, 3, 4, '#FFD23E').set(side * 1, 3, 4, '#3A2A1A')
    // tall pointed ear-horn, silver with red inner edge
    voxelLine(helm, [side * 2.6, 4.6, 0.6], [side * 4.0, 8.6, -0.6], white, 1.05)
    voxelLine(helm, [side * 3.4, 6.8, -0.2], [side * 4.3, 9.6, -0.9], pearl)
    voxelLine(helm, [side * 2.2, 4.8, 1.8], [side * 3.4, 8.2, 0.4], brightRed)
  }
  helm.set(0, 6, 3, brightRed).set(0, 7, 2, brightRed) // center crest spike base
  voxelLine(helm, [0, 6.4, 1.6], [0, 9.2, 0.2], silver)
  // thin black antenna ribbons sweeping back from the helm
  const plume = new VoxelGrid()
  for (const side of sides) {
    voxelLine(plume, [side * 1, 7.6, 0.4], [side * 4.5, 10.4, -2.4], steelBlack)
    voxelLine(plume, [side * 4.5, 10.4, -2.4], [side * 7.5, 9.6, -5.6], steelBlack)
    voxelLine(plume, [side * 7.5, 9.6, -5.6], [side * 8.2, 7.8, -7.4], steelBlack)
  }
  // Cape: wide crimson, visible at both sides, jagged hem
  const cape = new VoxelGrid()
  for (let y = 0; y >= -19; y--) {
    const width = 4.6 + Math.min(4.6, -y * 0.32)
    const z = -0.16 * -y
    for (let x = -Math.floor(width); x <= Math.floor(width); x++) {
      if (y < -16 && Math.abs(x) % 3 === 0 && y === -19) continue
      const fold = Math.cos(x * 0.85)
      cape.set(x, y + (Math.abs(x) > 6 ? 1 : 0), z + fold,
        fold > 0.35 ? brightRed : fold > -0.45 ? crimson : deepRed)
    }
  }
  const gauntlet = (side: number) => {
    const g = new VoxelGrid()
    // big red pauldron with gold rim, pointed outer edge
    ellipsoid(g, [side * 1.1, 0.7, 0], [3.0, 2.9, 3.1], deepRed)
    ellipsoid(g, [side * 1.3, 1.2, 0.9], [2.9, 2.4, 2.6], brightRed)
    voxelLine(g, [side * 3.4, 2.6, 1.6], [side * 4.4, -0.6, 0.8], gold, 1.05)
    voxelLine(g, [side * 4.4, -0.6, 0.8], [side * 2.6, -2.2, 1.2], gold)
    g.set(side * 2, 3, 2, goldLight)
    // white arm below the pauldron
    voxelLine(g, [side * 1.0, -1.8, 0.6], [side * 1.5, -6.4, 1.4], silver, 1.55)
    ellipsoid(g, [side * 1.45, -5.2, 1.35], [1.8, 2.4, 1.9], white)
    ellipsoid(g, [side * 1.6, -7.8, 1.55], [1.45, 1.45, 1.45], silverShade) // fist
    return g
  }
  const greave = (side: number) => {
    const g = voxelLine(new VoxelGrid(), [0, 0, 0], [side * 0.5, -7.2, 0.3], silver, 1.75)
    ellipsoid(g, [side * 0.25, -3.4, 0.8], [1.9, 3.0, 1.7], white) // thigh
    g.set(side * 2, -1, 2, gold) // gold thigh trim
    // red diamond knee guard with gold frame
    g.set(side * 1, -5, 3, gold).set(side * 1, -7, 3, gold)
    g.box(side * 1 - 1, -6, 3, side * 1 + 1, -6, 3, gold)
    g.set(side * 1, -6, 4, brightRed)
    ellipsoid(g, [side * 0.6, -9.0, 1.0], [1.75, 2.4, 1.9], white) // shin
    g.box(side - 1, -11, 1, side + 1, -11, 3, brightRed) // red ankle
    // long pointed gold toe
    ellipsoid(g, [side * 0.7, -11.9, 2.2], [1.6, 0.9, 2.4], gold)
    voxelLine(g, [side * 0.7, -12, 4.2], [side * 0.7, -12, 6.0], goldLight)
    g.box(side - 1, -12, 0, side + 1, -12, 1, steelBlack)
    return g
  }
  // Gram: huge conical silver lance, red/gold round guard at the hand
  const gram = new VoxelGrid()
  for (let y = -6; y <= 11; y++) {
    const t = (y + 6) / 17
    const radius = Math.max(0.55, 2.7 * (1 - t) + 0.4)
    const cx = -1.7 - t * 2.6
    const cz = 3.4 + t * 1.6
    ellipsoid(gram, [cx, y, cz], [radius, 1.15, radius], y % 4 === 0 ? silver : pearl)
  }
  voxelLine(gram, [-4.3, 11, 5.0], [-4.3, 13.8, 5.2], white)
  ellipsoid(gram, [-1.6, -7.6, 3.3], [2.9, 1.5, 2.9], brightRed) // guard disc
  voxelRing(gram, [-1.6, -7.6, 4.6], [2.7, 1.4], gold)
  gram.set(-2, -8, 5, goldLight)
  voxelLine(gram, [-1.5, -8.6, 3.2], [-1.3, -12.6, 2.8], silverShade, 1.05) // shaft below hand
  // Aegis: oval silver shield, thick gold rim, gold triangles, red triforce
  const aegis = ellipsoid(new VoxelGrid(), [3.1, -4.6, 3.0], [4.3, 5.9, 1.3], gold)
  ellipsoid(aegis, [3.1, -4.6, 3.9], [3.9, 5.4, 1.4], silver)
  ellipsoid(aegis, [3.1, -4.6, 4.6], [3.4, 4.9, 1.6], white)
  voxelRing(aegis, [3.1, -4.6, 5.9], [2.5, 3.4], silverShade)
  // gold triangles around the rim
  for (const [x, y] of [[3, 0], [3, -9], [0, -5], [6, -5]]) {
    aegis.set(x, y, 6, goldLight)
  }
  // central red triforce: three triangles
  aegis.set(3, -3, 6, brightRed).set(2, -4, 6, brightRed).set(4, -4, 6, brightRed)
  aegis.set(3, -4, 6, brightRed)
  aegis.set(1, -6, 6, brightRed).set(2, -6, 6, brightRed).set(1, -5, 6, brightRed)
  aegis.set(5, -6, 6, brightRed).set(4, -6, 6, brightRed).set(5, -5, 6, brightRed)
  aegis.set(3, -6, 6, white)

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
