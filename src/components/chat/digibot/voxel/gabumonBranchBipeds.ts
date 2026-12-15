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
  const size = 0.038
  const green = '#5DA244'
  const bright = '#7CC24F'
  const light = '#9BD35F'
  const shade = '#3F7A34'
  const dark = '#2C5A28'
  const hair = '#E8EEF2'
  const hairShade = '#B9C6D4'
  const horn = '#23262B'
  const red = '#B03030'
  const redDark = '#7E1F24'
  const cloth = '#1E2126'
  const mouthRed = '#8E2432'
  const tongue = '#D94F5C'
  const eyeBlue = '#2E7FC2'
  return createVoxelBipedRig((body, add) => {
    const torsoGrid = new VoxelGrid()
    // Tanga/shorts preto rasgado com faixa vermelha na cintura.
    torsoGrid
      .box(-8, 0, -5, 8, 5, 5, cloth)
      .box(-8, 0, 4, -3, 3, 6, cloth).box(3, 0, 4, 8, 3, 6, cloth)
      .box(-2, -2, 5, 2, 3, 6, cloth)
      .box(-8, 5, -5, 8, 7, 5, redDark)
      .box(-8, 7, 5, 8, 7, 5, red)
      .box(-3, 2, 6, 3, 6, 6, red)
      .box(-1, 0, 6, 1, 2, 6, redDark)
    // Abdômen e peitoral musculosos.
    torsoGrid
      .box(-7, 7, -4, 7, 12, 4, green)
      .box(-9, 12, -5, 9, 19, 5, green)
      .box(-8, 13, 5, -1, 18, 6, bright).box(1, 13, 5, 8, 18, 6, bright)
      .box(-6, 14, 6, -2, 17, 6, light).box(2, 14, 6, 6, 17, 6, light)
      .box(0, 8, 5, 0, 18, 5, shade)
      .box(-5, 10, 5, 5, 10, 5, shade).box(-4, 8, 5, -1, 9, 5, bright)
      .box(1, 8, 5, 4, 9, 5, bright)
      .box(-3, 19, -2, 3, 20, 3, shade)
    for (const side of [-1, 1]) {
      // Espinhos cinzentos nos ombros e nas costas.
      torsoGrid
        .box(side * 8, 17, -3, side * 10, 19, 1, shade)
        .box(side * 9, 19, -2, side * 10, 21, 0, '#8A94A0')
        .set(side * 10, 22, -1, '#C7D0D8').set(side * 7, 20, -4, '#8A94A0')
        .box(side * 5, 15, -6, side * 6, 17, -5, '#8A94A0')
        .set(side * 6, 18, -6, '#C7D0D8')
        .box(side * 8, 5, 5, side * 8, 7, 5, red)
    }
    const torso = add(body, [0, 14.5, 0], torsoGrid)

    const skull = new VoxelGrid()
    skull
      .box(-6, 2, -5, 6, 11, 5, green)
      .box(-5, 10, 3, 5, 12, 6, bright)
      .box(-6, 8, 5, 6, 9, 6, shade)
      .box(-3, 5, 6, 3, 7, 7, bright)
      .set(-1, 6, 7, dark).set(1, 6, 7, dark)
      .box(-5, 2, 5, 5, 4, 6, mouthRed)
      .box(-2, 2, 6, 2, 3, 6, tongue)
    // Dentes superiores e presas.
    for (const x of [-4, -2, 0, 2, 4]) skull.set(x, 4, 6, ivory)
    skull.box(-5, 3, 6, -5, 4, 6, ivory).box(5, 3, 6, 5, 4, 6, ivory)
    for (const side of [-1, 1]) {
      // Olhos azuis sob sobrancelha angular.
      skull
        .box(side * 2, 8, 6, side * 5, 9, 6, ivory)
        .box(side * 3, 8, 6, side * 4, 9, 6, eyeBlue)
        .set(side * 3, 8, 6, black).set(side * 5, 9, 6, shade)
        .box(side * 2, 10, 6, side * 6, 10, 6, dark)
      // Orelhas pontudas.
      skull
        .box(side * 6, 6, -1, side * 8, 9, 1, green)
        .box(side * 8, 7, 0, side * 10, 10, 0, bright)
        .set(side * 11, 11, 0, green)
      // Chifres pretos curvos com faixas vermelhas.
      skull
        .box(side * 5, 11, 3, side * 6, 14, 4, horn)
        .box(side * 5, 14, 2, side * 6, 14, 3, red)
        .box(side * 5, 15, 1, side * 6, 18, 2, horn)
        .box(side * 5, 16, 1, side * 6, 16, 2, redDark)
        .box(side * 5, 19, -1, side * 5, 21, 0, horn)
        .set(side * 5, 22, -2, horn)
    }
    // Cabelo branco varrido para trás, com sulcos.
    for (let z = 5; z >= -7; z--) {
      const top = 17 - Math.max(0, 2 - Math.abs(z + 1)) + (z < -4 ? -2 : 0)
      const half = z > 2 ? 4 : 6
      skull.box(-half, 12, z, half, top, z, hair)
      for (const x of [-4, -1, 2, 5]) if (Math.abs(x) <= half) skull.set(x, top, z, '#93A7BC')
    }
    skull.box(-6, 8, -6, 6, 13, -6, hair).box(-5, 5, -7, 5, 10, -7, hairShade)
    skull.box(-2, 12, 6, 2, 15, 6, hair).set(0, 11, 6, hair)
    for (const x of [-5, -2, 1, 4]) skull.box(x, 14, -8, x + 1, 16, -8, hair)
    const head = add(torso, [0, 19, 1], skull)
    const jaw = add(head, [0, 0.5, 1.5], new VoxelGrid()
      .box(-5, 0, 0, 5, 1, 5, shade)
      .box(-3, 1, 3, 3, 1, 5, tongue)
      .box(-5, 1, 4, -4, 4, 5, ivory).box(4, 1, 4, 5, 4, 5, ivory)
      .set(-5, 5, 5, ivory).set(5, 5, 5, ivory)
      .set(-2, 2, 5, ivory).set(0, 2, 5, ivory).set(2, 2, 5, ivory))

    const arm = (side: number) => {
      const grid = new VoxelGrid()
        .box(-3, -6, -3, 3, 2, 3, green)
        .box(-3, -3, 3, 3, 1, 3, bright)
        .box(-2, -12, -2, 2, -6, 2, green)
        // Faixas vermelhas no antebraço.
        .box(-3, -15, -3, 3, -11, 3, redDark)
        .box(-3, -14, 3, 3, -12, 3, red).box(-3, -12, -3, 3, -12, -3, red)
        // Pulseira preta com cravos.
        .box(-3, -17, -3, 3, -15, 3, cloth)
        .set(-3, -16, 4, steel).set(0, -16, 4, steel).set(3, -16, 4, steel)
        .set(side * 4, -16, 0, steel)
        // Mão enorme com garras e rebites nos nós.
        .box(-4, -21, -2, 4, -17, 3, green)
        .box(-4, -20, 3, 4, -18, 4, bright)
      for (const x of [-3, -1, 1, 3]) {
        grid.box(x, -24, 2, x, -21, 3, green).set(x, -25, 3, ivory)
        grid.set(x, -18, 4, steel)
      }
      if (side > 0) {
        // Tatuagem de caveira no bíceps.
        grid.box(-1, -4, 4, 1, -2, 4, ivory).set(-1, -3, 4, black).set(1, -3, 4, black)
          .set(-2, -6, 4, ivory).set(2, -6, 4, ivory).set(0, -5, 4, ivory)
      }
      return grid
    }
    const clubArm = add(torso, [-12, 17, 0], arm(-1))
    // Clava de osso gigante com cravos, erguida na mão.
    const club = new VoxelGrid()
      .box(-1, 0, -1, 1, 16, 1, bone)
      .box(-2, 5, -2, 2, 7, 2, ivory)
      .box(-2, 13, -2, 2, 19, 2, bone)
      .box(-3, 18, -3, 3, 24, 3, bone)
      .box(-3, 22, 3, 0, 24, 3, ivory).box(1, 18, 3, 3, 20, 3, '#C9B992')
      .box(-2, 24, -2, 2, 27, 2, bone)
      .set(0, 28, 0, ivory)
    for (const [x, y, z] of [[-4, 21, 0], [4, 22, 0], [0, 23, 4], [0, 20, -4], [-3, 26, 2], [3, 25, -2]] as const) {
      club.set(x, y, z, steel)
    }
    club.set(-1, 21, 3, black).set(2, 19, 3, shade)
    add(clubArm, [-2, -18, 4], club).rotation.z = 0.3

    const leg = () => {
      const grid = new VoxelGrid()
        .box(-4, -6, -3, 4, 1, 3, green)
        .box(-3, -6, 3, 3, -2, 4, bright)
        .box(-3, -11, -2, 3, -6, 2, green)
        // Faixas vermelhas na canela.
        .box(-3, -12, -3, 3, -9, 3, redDark)
        .box(-3, -11, 3, 3, -10, 3, red)
        // Pé enorme com garras.
        .box(-4, -14, -2, 4, -12, 5, green)
        .box(-4, -13, 5, 4, -12, 6, bright)
      for (const x of [-3, -1, 1, 3]) grid.set(x, -14, 6, ivory)
      return grid
    }
    return {
      torso, head, jaw,
      arms: [add(torso, [12, 17, 0], arm(1)), clubArm],
      legs: [add(body, [6.5, 14.5, 0], leg()), add(body, [-6.5, 14.5, 0], leg())],
    }
  }, {
    voxelSize: size, propScale: 2, mouth: [0, 2, 9], chest: [0, 30, 8], grip: [0, 12, 10],
    special: createVoxelBipedProjectile({
      grid: new VoxelGrid()
        .box(-3, -3, -2, 3, 3, 2, '#8E5BD6')
        .box(-2, -4, -1, 2, 4, 1, '#A874E8')
        .box(-1, -2, 3, 1, 2, 3, '#E4C8FF')
        .set(0, 0, 4, '#FFF3FF').set(-4, 1, 0, '#6E4398').set(4, -1, 0, '#6E4398'),
      size, colors: ['#FFF3FF', '#A874E8', '#6E4398'],
      joint: 'hand', origins: [[0.05, -0.5, 0.25]], range: 1.02, spin: 4.2,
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
