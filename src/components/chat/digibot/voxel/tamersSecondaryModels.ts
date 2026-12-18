import { Group } from 'three'
import { createVoxelBipedProjectile } from './voxelBipedProjectile'
import { createVoxelBipedRig } from './voxelBipedRig'
import { VoxelGrid } from './voxelBuilder'
import { ellipsoid, named, voxelLine } from './voxelSculpt'

export function createImpmonVoxelRig() {
  const size = 0.087
  const purple = '#3A2470'
  const highlight = '#55379B'
  const shade = '#221145'
  const face = '#F6F3EC'
  const scarf = '#C1272D'
  const glove = '#D8342C'
  const yellow = '#F7C948'
  const torso = ellipsoid(new VoxelGrid(), [0, 2.7, 0], [2.95, 3.7, 2.55], purple)
  ellipsoid(torso, [0, 3.4, 1.15], [2.35, 2.7, 1.7], highlight)
  ellipsoid(torso, [0, 0.9, 0.9], [2.45, 2.1, 1.75], shade)
  const grin = new VoxelGrid()
  for (const [y, half] of [[1, 1], [0, 1], [-1, 1]] as const) {
    grin.box(-half, y, 0, half, y, 0, yellow)
  }
  grin.set(-1, 1, 0, '#332211').set(1, 1, 0, '#332211')
    .set(0, -1, 0, '#332211')
  const neckerchief = new VoxelGrid()
    .box(-2, 0, -2, 2, 1, 2, scarf).box(-3, 0, -1, 3, 0, 1, '#A51F27')
    .box(-1, -1, 2, 1, 0, 3, glove).set(0, -2, 3, scarf)
  voxelLine(neckerchief, [2, 0, -2], [4.5, 0.8, -4], scarf, 1)
  voxelLine(neckerchief, [-2, 0, -2], [-4, 0.2, -4], '#A51F27', 0.9)
  const head = ellipsoid(new VoxelGrid(), [0, 1.9, 0], [4.25, 3.75, 3.4], purple)
  ellipsoid(head, [0, 3.1, 0.7], [3.5, 2.3, 2.7], highlight)
  ellipsoid(head, [0, 0.4, 2.2], [3.15, 2.7, 2.0], face)
  head.box(0, 2, 3, 0, 3, 4, purple).set(0, 1, 4, purple)
  head.box(-1, -1, 4, 0, -1, 4, '#3A2438').set(1, -1, 4, face)
  for (const side of [-1, 1]) {
    voxelLine(head, [side * 2.4, 3.6, -0.2], [side * 5.4, 4.0, -0.7], purple, 1.6)
    voxelLine(head, [side * 5.4, 4.0, -0.7], [side * 7.2, 2.4, -1], shade, 1.05)
    head.set(side * 2, 1, 4, '#69DB7C').set(side * 2, 2, 4, '#1E7A34')
  }
  const arm = (side: number) => {
    const grid = ellipsoid(new VoxelGrid(), [side * 0.3, -2.2, 0], [1.35, 3.3, 1.35], purple)
    ellipsoid(grid, [side * 0.55, -5.3, 0.5], [1.9, 1.9, 1.7], glove)
    for (const x of [-1.4, 0, 1.4]) {
      voxelLine(grid, [side * 0.55 + x, -6.4, 1], [side * 0.55 + x * 1.25, -8.3, 2.2], glove, 0.95)
    }
    grid.box(-1, -4, -1, 1, -4, 1, '#A51F27')
    return grid
  }
  const leg = () => {
    const grid = ellipsoid(new VoxelGrid(), [0, -2.7, 0], [1.5, 3.6, 1.55], purple)
    ellipsoid(grid, [0, -5.6, 0.9], [1.65, 1.25, 2.6], shade)
    grid.set(-1, -6, 4, face).set(0, -6, 4, shade).set(1, -6, 4, face)
    return grid
  }
  const tail = voxelLine(new VoxelGrid(), [0, 0, 0], [1.2, -0.4, -4.5], shade, 1.05)
  voxelLine(tail, [1.2, -0.4, -4.5], [3.4, 1.6, -7.5], purple, 0.95)
  voxelLine(tail, [3.4, 1.6, -7.5], [4.6, 3.2, -8.6], purple)
  tail.box(4, 3, -9, 5, 4, -8, shade).set(5.6, 4.6, -8.6, shade).set(3.4, 4.4, -8.6, shade)

  return createVoxelBipedRig(
    (body, add) => {
      const t = add(body, [0, 6.4, 0], torso)
      named(add(t, [0, 1.9, 2.45], grin), 'chest-grin')
      add(t, [0, 5.6, 0.3], neckerchief)
      const h = add(t, [0, 6.6, 0.2], head)
      const jaw = add(h, [0, -1.4, 1.2], new VoxelGrid().box(-1, 0, 0, 1, 0, 1, face))
      return {
        torso: t,
        head: h,
        jaw,
        arms: [add(t, [3.1, 4.9, 0.2], arm(1)), add(t, [-3.1, 4.9, 0.2], arm(-1))],
        legs: [add(body, [1.7, 6.4, 0], leg()), add(body, [-1.7, 6.4, 0], leg())],
        tail: add(t, [0, 0.9, -2.0], tail),
      }
    },
    {
      voxelSize: size,
      mouth: [0, 0.4, 7.6],
      chest: [0, 9.2, 8.8],
      grip: [0, 3.0, 7.8],
      special: createVoxelBipedProjectile({
        grid: new VoxelGrid().box(-2, -2, -2, 2, 2, 2, '#F97316').box(-1, -1, 2, 1, 1, 3, '#FEF08A'),
        size,
        colors: ['#FFFBEB', '#FB923C', '#DC2626'],
        joint: 'hand',
        origins: [[0, -0.35, 0.4]],
        range: 0.92,
        spin: 6,
      }),
    }
  )
}

export function createBeelzemonVoxelRig() {
  const size = 0.074
  const leather = '#1E1E26'
  const dark = '#121218'
  const seam = '#3C3C4A'
  const helmet = '#403C74'
  const helmetDark = '#2B2854'
  const edge = '#7169B4'
  const blond = '#F2D06B'
  const blondShade = '#D9A83C'
  const fur = '#C9C9D1'
  const furShade = '#94949F'
  const crimson = '#D9232E'
  const silver = '#A8ACB8'
  const gunmetal = '#565B66'
  const skin = '#B9C4D6'
  const gold = '#D9A441'
  const brown = '#7A4A2B'

  const torso = ellipsoid(new VoxelGrid(), [0, 6, 0], [4.2, 5.2, 2.7], leather)
  ellipsoid(torso, [0, 1.8, 0.1], [3.0, 3.1, 2.15], dark)
  for (const side of [-1, 1]) {
    voxelLine(torso, [side * 3.4, 9.5, 1.8], [side * 1.2, 4.5, 2.8], seam)
    voxelLine(torso, [side * 1.6, 9.8, 2.6], [side * 2.6, 6.5, 2.7], gunmetal)
    torso.set(side * 2, 8, 3, silver).set(side * 2, 5, 3, gold)
    // tubos das costas com pontas douradas
    voxelLine(torso, [side * 1.8, 9.5, -2.6], [side * 2.6, 5.5, -3.6], gunmetal, 0.9)
    voxelLine(torso, [side * 2.6, 5.5, -3.6], [side * 2.2, 3.2, -3.4], gunmetal, 0.9)
    torso.box(side * 2, 2, -4, side * 2, 3, -3, gold)
  }
  voxelLine(torso, [0, 10, 2.9], [0, 4.2, 2.9], seam)
  torso.box(-3, 2, 1, 3, 3, 2, dark).box(-1, 2, 3, 1, 3, 3, silver).set(0, 2, 3, dark)

  const collar = ellipsoid(new VoxelGrid(), [0, 0.9, -2.7], [3.4, 1.5, 1.3], fur)
  ellipsoid(collar, [0, 0.2, -3.1], [3.0, 1.2, 1.0], furShade)
  for (const side of [-1, 1]) {
    voxelLine(collar, [side * 3.1, 1.1, -2.2], [side * 3.2, 0.2, 1.6], fur, 1.15)
    ellipsoid(collar, [side * 2.9, -0.4, 2.0], [1.1, 1.4, 1.2], fur)
    voxelLine(collar, [side * 2.9, -1.0, 2.4], [side * 2.0, -3.4, 3.2], furShade, 0.85)
  }

  const head = ellipsoid(new VoxelGrid(), [0, 2.6, -0.3], [3.0, 3.6, 3.0], helmet)
  ellipsoid(head, [0, 4.4, 0.6], [2.5, 2.2, 2.4], helmetDark)
  ellipsoid(head, [0, 0.1, 2.0], [1.9, 1.8, 1.6], skin)
  // focinho pontudo da mascara e queixo
  voxelLine(head, [-2.2, 1.6, 2.4], [0, -0.9, 3.4], helmet, 0.95)
  voxelLine(head, [2.2, 1.6, 2.4], [0, -0.9, 3.4], helmet, 0.95)
  head.set(0, -1.4, 3.2, helmetDark)
  voxelLine(head, [0, 5.2, 1.2], [0, 7.6, -1.6], edge, 1.0)
  voxelLine(head, [0, 6.2, 0.2], [0, 8.6, -2.6], helmet, 0.85)
  ellipsoid(head, [0, 3.4, -3.4], [2.9, 3.4, 1.5], blondShade)
  ellipsoid(head, [0, 4.6, -3.8], [2.4, 2.6, 1.3], blond)
  const eyes = new VoxelGrid()
    .box(-2, 0, 0, -1, 0, 0, '#1A1024')
    .box(1, 0, 0, 2, 0, 0, '#1A1024')
    .set(-1, 0, 1, crimson).set(1, 0, 1, crimson)
    .set(-2, 1, 0, '#1A1024').set(2, 1, 0, '#1A1024')
    .box(0, 2, 0, 0, 4, 0, '#1A1024')
    .set(0, 3, 1, crimson).set(0, 2, 1, '#FF5A52')
  for (const side of [-1, 1]) {
    // sobrancelha angular da mascara
    voxelLine(head, [side * 0.6, 2.6, 3.0], [side * 3.1, 3.6, 2.2], helmetDark, 0.95)
    // espinhos laterais do capacete
    voxelLine(head, [side * 2.6, 3.8, -0.6], [side * 4.2, 5.4, -1.4], helmet, 0.85)
    voxelLine(head, [side * 2.8, 2.2, -1.2], [side * 4.3, 3.2, -2.2], helmetDark, 0.75)
    // cabelo loiro espetado atras e nas laterais
    voxelLine(head, [side * 1.6, 5.2, -2.6], [side * 2.8, 8.0, -4.4], blond, 1.15)
    voxelLine(head, [side * 2.4, 4.0, -3.0], [side * 4.4, 5.8, -4.6], blond, 1.05)
    voxelLine(head, [side * 2.7, 2.4, -2.8], [side * 4.6, 3.0, -4.2], blondShade, 1.0)
    voxelLine(head, [side * 2.7, 0.6, -2.4], [side * 4.0, -0.2, -3.8], blond, 0.95)
    voxelLine(head, [side * 0.6, 5.6, -3.0], [side * 1.1, 8.4, -4.8], blond, 1.05)
  }

  const arm = (side: number) => {
    const grid = ellipsoid(new VoxelGrid(), [side * 0.3, -2.6, -0.05], [1.7, 4.4, 1.6], leather)
    ellipsoid(grid, [side * 0.4, 0.4, 0.35], [2.15, 1.9, 1.9], gunmetal)
    ellipsoid(grid, [side * 0.4, 1.2, 0.2], [1.8, 1.1, 1.6], silver)
    // antebraco blindado prateado
    ellipsoid(grid, [side * 0.45, -5.2, 0.3], [1.55, 2.3, 1.45], gunmetal)
    voxelLine(grid, [side * 0.45, -3.4, 1.7], [side * 0.45, -6.6, 1.7], silver)
    grid.box(-1, -7, -1, 1, -7, 1, gold)
    ellipsoid(grid, [side * 0.3, -8.0, 0.9], [1.55, 1.35, 1.25], gunmetal)
    for (const x of [-1.1, 0, 1.1]) {
      voxelLine(grid, [side * 0.3 + x, -8.6, 1.6], [side * 0.3 + x * 1.25, -10.4, 2.6], silver, 0.65)
    }
    return grid
  }
  const armBand = new VoxelGrid().box(-2, -2, -2, 2, -1, 2, crimson)
  voxelLine(armBand, [2, -1, -0.5], [3.8, 0.2, -1.8], crimson, 0.7)
  voxelLine(armBand, [2, -2, -0.5], [3.9, -3.2, -1.6], '#B01A24', 0.65)

  const berenjena = () => {
    const gun = new VoxelGrid()
      .box(-1, -5, -1, 0, 2, 1, gunmetal)
      .box(-1, -5, 1, 0, -2, 1, seam)
      .box(-1, -1, 1, 0, 1, 1, silver)
    gun.set(-1, -6, 0, dark).set(0, -6, 0, dark)
    gun.box(-1, -6, -1, -1, -6, 0, gunmetal).box(0, -6, -1, 0, -6, 0, gunmetal)
    voxelLine(gun, [0, 2, 0], [0, 4.2, -1.2], brown, 0.9)
    gun.set(0, 3, 2, gold)
    return gun
  }

  const leg = (side: number) => {
    const grid = ellipsoid(new VoxelGrid(), [0, -2.8, 0], [1.95, 3.7, 1.75], leather)
    voxelLine(grid, [side * 0.8, -0.8, 1.4], [side * 0.8, -4.6, 1.4], seam)
    if (side < 0) grid.box(-1, -2, 2, 1, -2, 2, brown).box(-2, -2, -1, -2, -2, 1, brown).box(2, -2, -1, 2, -2, 1, brown)
    // caneleira prateada e bota preta
    ellipsoid(grid, [0, -6.6, 0.2], [1.6, 2.2, 1.5], dark)
    ellipsoid(grid, [0, -6.6, 1.3], [1.35, 2.0, 0.9], silver)
    grid.box(-1, -10, -1, 1, -8, 2, dark)
    grid.box(-2, -8, -1, 2, -8, 1, gunmetal)
    grid.set(0, -6, 2.6, dark).set(0, -8, 2.4, silver)
    for (const x of [-1.2, 0, 1.2]) {
      voxelLine(grid, [x, -10, 2.2], [x * 1.35, -9.5, 3.7], silver, 0.75)
    }
    return grid
  }

  const tail = voxelLine(new VoxelGrid(), [0, 0, 0], [1.4, -1.4, -5.2], dark, 1.0)
  voxelLine(tail, [1.4, -1.4, -5.2], [3.8, -1.8, -8.4], leather, 0.9)
  voxelLine(tail, [3.8, -1.8, -8.4], [6.0, -0.6, -10.4], gunmetal, 0.85)
  tail.box(6, -1, -11, 6, 0, -10, silver).set(7, 0.2, -10.6, silver)

  return createVoxelBipedRig(
    (body, add) => {
      const t = add(body, [0, 10.5, 0], torso)
      const h = add(t, [0, 8.8, 0.3], head)
      named(add(h, [0, 1.85, 3.25], eyes), 'three-eyes')
      named(add(t, [0, 7, 0], collar), 'fur-collar')
      const left = add(t, [4.05, 7.85, 0.2], arm(1))
      const right = add(t, [-4.05, 7.85, 0.2], arm(-1))
      add(left, [0.25, 0, 0.2], armBand)
      add(t, [4.2, -0.4, -1.6], berenjena())
      add(t, [-4.2, -0.4, -1.6], berenjena())
      const jaw = add(h, [0, -0.6, 1.4], new VoxelGrid().box(-1, 0, 0, 1, 0, 2, skin))
      return {
        torso: t,
        head: h,
        jaw,
        arms: [left, right],
        legs: [add(body, [2.2, 10.5, 0], leg(1)), add(body, [-2.2, 10.5, 0], leg(-1))],
        tail: add(t, [0, 1.3, -2.1], tail),
      }
    },
    {
      voxelSize: size,
      mouth: [0, 0.4, 8.0],
      chest: [0, 13.4, 9.6],
      grip: [0, 4.0, 9.0],
      special: createVoxelBipedProjectile({
        grid: new VoxelGrid().box(-1, -1, -3, 1, 1, 4, '#38BDF8').box(0, 0, 3, 0, 0, 6, '#FFFFFF'),
        size,
        colors: ['#FFFFFF', '#67E8F9', '#2563EB'],
        joint: 'torso',
        origins: [
          [0.24, 0.45, 0.56],
          [-0.24, 0.45, 0.56],
        ],
        range: 0.98,
        spin: 0,
      }),
    }
  )
}

export function createLopmonVoxelRig() {
  const size = 0.087
  const brown = '#AD8977'
  const tan = '#C7A48E'
  const pink = '#E2AFBE'
  const dark = '#503D47'
  const ivory = '#F0D6CD'
  const torso = ellipsoid(new VoxelGrid(), [0, 2.4, -0.1], [3.25, 3.85, 2.83], brown)
  ellipsoid(torso, [0, 2.15, 1.35], [2.15, 3.0, 1.6], tan)
  torso.box(-2, 4, 2, 2, 5, 2, pink)
    .set(-1, 3, 3, ivory).set(1, 3, 3, ivory).set(0, 4, 3, pink)
  const head = ellipsoid(new VoxelGrid(), [0, 1.75, 0], [5.1, 4.5, 3.9], tan)
  ellipsoid(head, [0, 0.0, 2.25], [4.3, 2.65, 2.15], '#C3A28C')
  head.set(0, 0.65, 4.4, dark).set(0, -0.6, 4.35, '#805C63')
    .set(-1, -1, 4, '#92717B').set(1, -1, 4, '#92717B')
  const horns = new VoxelGrid()
  for (const side of [-1, 0, 1]) {
    const x = side * 2.38
    const height = side === 0 ? 2.85 : 1.15
    voxelLine(horns, [x, 0, 0], [x * 1.06, height, -0.2], brown, 1)
    horns.set(x * 1.1, height + 1, -0.25, tan)
  }
  const ear = (side: number) => {
    const grid = new VoxelGrid()
    for (let drop = 0; drop <= 12; drop++) {
      const x = side * (0.5 + 0.06 * drop + 0.019 * drop ** 2)
      const z = -0.85 + drop * 0.22
      const width = 1.55 + 0.032 * drop
      const tip = drop >= 10
      ellipsoid(grid, [x, -drop, z], [width, 1.18, 1.55], tip ? pink : brown)
      if (drop === 5 || drop === 8 || tip) grid.set(x - side * 0.6, -drop, z + 1.4, tip ? ivory : pink)
    }
    voxelLine(grid, [side * 3.8, -11.6, 1.55], [side * 6.15, -10.7, 2.1], ivory, 1.28)
    return grid
  }
  for (const side of [-1, 1]) {
    ellipsoid(head, [side * 2.25, 1.5, 3.55], [1.35, 1.65, 1.15], dark)
    head.set(side * 2, 2.35, 4.5, '#FFF1DB').set(side * 3, 1, 4, '#987485')
      .set(side * 3, 0.4, 3.85, '#D6A4AA')
  }
  const arm = () => ellipsoid(new VoxelGrid(), [0, -2.0, 0], [1.45, 2.85, 1.38], brown)
    .box(-1, -4, 0, 1, -3, 1, tan)
  const leg = () => ellipsoid(new VoxelGrid(), [0, -1.95, 0.35], [1.75, 3.1, 1.85], brown)
    .box(-1, -5, 0, 1, -4, 2, tan).set(-1, -5, 2, ivory).set(1, -5, 2, ivory)

  return createVoxelBipedRig(
    (body, add) => {
      const t = add(body, [0, 5.5, 0], torso)
      const h = add(t, [0, 6.0, 0.3], head)
      named(add(h, [0, 4.9, 0.9], horns), 'three-horns')
      named(add(h, [4.2, 2, -0.75], ear(1)), 'drooping-ear-left')
      named(add(h, [-4.2, 2, -0.75], ear(-1)), 'drooping-ear-right')
      const jaw = add(h, [0, 0.3, 0.8], new VoxelGrid().box(-1, 0, 0, 1, 0, 2, brown))
      return {
        torso: t,
        head: h,
        jaw,
        arms: [add(t, [3.4, 4.4, 0.2], arm()), add(t, [-3.4, 4.4, 0.2], arm())],
        legs: [add(body, [2.0, 5.5, 0], leg()), add(body, [-2.0, 5.5, 0], leg())],
        tail: add(t, [0, 1.25, -2.55], ellipsoid(new VoxelGrid(), [0, 0, -0.5], [1.25, 1.2, 1.28], tan)),
      }
    },
    {
      voxelSize: size,
      mouth: [0, 0.4, 7.6],
      chest: [0, 9.2, 8.8],
      grip: [0, 3.0, 7.8],
      special: createVoxelBipedProjectile({
        grid: new VoxelGrid().box(-2, -1, -2, 2, 1, 3, '#BAE6FD').set(0, 0, 4, '#FFFFFF'),
        size,
        colors: ['#FFFFFF', '#BAE6FD', '#38BDF8'],
        joint: 'head',
        origins: [[0, 0.2, 0.5]],
        range: 0.92,
        spin: 4,
      }),
    }
  )
}

export function createWendigomonVoxelRig() {
  const size = 0.077
  const fur = '#46302A'
  const furLight = '#684638'
  const furDark = '#241A18'
  const red = '#8E2432'
  const redBright = '#B03040'
  const faceRed = '#6E1F2A'
  const bone = '#8A8D84'
  const boneDark = '#5E6259'
  const skull = '#F2EEE2'
  const horn = '#C9B458'
  const ear = '#9AA04C'
  const earDark = '#767C36'
  const pink = '#D96A7E'

  // tronco curvado de gorila: peito escuro, corcova vermelha nas costas
  const torso = ellipsoid(new VoxelGrid(), [0, 4.6, 0.4], [5.6, 5.0, 3.9], fur)
  ellipsoid(torso, [0, 7.6, -1.6], [6.1, 3.6, 3.6], red)
  ellipsoid(torso, [0, 3.2, 2.2], [4.4, 4.0, 2.2], furLight)
  ellipsoid(torso, [0, 0.4, 0.8], [4.2, 2.6, 3.0], furDark)
  ellipsoid(torso, [0, 1.2, 2.6], [3.6, 2.8, 1.8], furLight)
  for (const side of [-1, 1]) {
    // espigoes osseos enormes saindo da parte superior das costas
    voxelLine(torso, [side * 4.2, 8.2, -2.2], [side * 6.4, 11.4, -3.2], boneDark, 1.9)
    voxelLine(torso, [side * 6.4, 11.4, -3.2], [side * 7.3, 14.6, -3.8], bone, 1.25)
    voxelLine(torso, [side * 7.3, 14.6, -3.8], [side * 7.7, 16.6, -4.0], bone)
    // ombro peludo
    ellipsoid(torso, [side * 5.2, 7.0, 0.4], [2.6, 3.0, 2.8], fur)
    ellipsoid(torso, [side * 5.0, 8.8, -0.6], [2.7, 1.9, 2.7], red)
  }

  // cabeca baixa e projetada, rosto vermelho sob o capuz-caveira branco
  const head = ellipsoid(new VoxelGrid(), [0, 1.2, 0.8], [3.9, 3.4, 3.4], faceRed)
  ellipsoid(head, [0, 0.2, 3.0], [3.4, 2.5, 1.9], redBright)
  // capuz-caveira de pelucia
  ellipsoid(head, [0, 3.6, 0.9], [3.7, 2.6, 3.3], skull)
  ellipsoid(head, [0, 2.6, 3.2], [3.3, 1.9, 1.4], skull)
  // tres chifres creme: central e laterais
  voxelLine(head, [0, 5.2, 2.6], [0, 7.4, 2.4], horn, 0.65)
  for (const side of [-1, 1]) {
    voxelLine(head, [side * 2.7, 5.0, 2.2], [side * 3.5, 7.3, 1.9], horn, 0.65)
    // olhos-botao amarelos do capuz
    head.set(side * 1.4, 3.7, 5.0, horn)
    // olhos vermelhos vivos
    head.set(side * 1.9, 1.1, 5.1, '#FF3B30')
    // orelhas longas verde-amareladas caindo
    voxelLine(head, [side * 3.4, 2.8, 1.2], [side * 4.3, -1.5, 1.6], ear, 1.35)
    voxelLine(head, [side * 4.3, -1.5, 1.6], [side * 4.5, -5.2, 2.0], earDark, 1.15)
    head.set(side * 4.5, -6.2, 2.1, ear)
  }
  // costura triangular do capuz-caveira
  for (const x of [-2.4, -0.8, 0.8, 2.4]) head.set(x, 2.3, 5.0, furDark)
  head.set(0, 0.5, 5.2, furDark)
  // boca larga rosa com dentes brancos
  head.box(-2, -1.7, 4.7, 2, -1.1, 5.0, '#A83A4E')
  head.box(-2, -2.1, 4.7, 2, -1.8, 5.0, pink)
  head.set(-1.4, -1.0, 5.0, skull).set(1.4, -1.0, 5.0, skull)

  const hugeArm = (side: number) => {
    const grid = ellipsoid(new VoxelGrid(), [side * 0.6, -2.0, 0], [2.2, 3.4, 2.2], fur)
    // cotovelo vermelho, antebraco-clava enorme escuro
    ellipsoid(grid, [side * 0.9, -5.2, 0.3], [1.9, 1.8, 1.9], red)
    ellipsoid(grid, [side * 1.2, -8.6, 0.6], [3.1, 4.2, 3.0], fur)
    ellipsoid(grid, [side * 1.7, -8.2, 1.8], [2.4, 3.6, 1.9], furLight)
    // mao vermelha com garras cinzentas longas
    ellipsoid(grid, [side * 1.3, -12.0, 1.2], [2.6, 1.6, 2.4], redBright)
    for (const x of [-1.9, 0, 1.9]) {
      voxelLine(grid, [side * 1.3 + x, -12.9, 2.4], [side * 1.3 + x * 1.15, -14.6, 3.9], boneDark, 0.65)
    }
    if (side < 0) {
      // bandagem branca no pulso esquerdo, com pontas soltas
      ellipsoid(grid, [-1.3, -10.9, 1.2], [2.9, 0.85, 2.7], skull)
      voxelLine(grid, [-3.4, -10.8, 1], [-5.6, -9.6, 2.2], skull, 0.6)
      voxelLine(grid, [-3.4, -11.2, 1], [-5.4, -12.4, 2.0], skull, 0.6)
    }
    return grid
  }
  const leg = (side: number) => {
    const grid = ellipsoid(new VoxelGrid(), [side * 0.4, -2.8, 0], [2.9, 3.9, 2.8], fur)
    ellipsoid(grid, [side * 0.5, -6.2, 0.6], [2.3, 2.6, 2.3], furDark)
    // pe vermelho grande com tres garras cinzentas
    ellipsoid(grid, [side * 0.5, -7.7, 1.8], [2.7, 1.6, 3.2], redBright)
    for (const x of [-1.9, 0, 1.9]) {
      voxelLine(grid, [side * 0.5 + x, -8.0, 4.3], [side * 0.5 + x * 1.1, -8.5, 5.9], boneDark, 0.7)
    }
    return grid
  }

  return createVoxelBipedRig(
    (body, add) => {
      const t = add(body, [0, 9.6, 0], torso)
      const h = add(t, [0, 6.4, 2.2], head)
      const jaw = add(h, [0, -2.2, 2.0], new VoxelGrid().box(-2, 0, 0, 2, 0, 2, faceRed)
        )
      return {
        torso: t,
        head: h,
        jaw,
        arms: [named(add(t, [6.4, 6.6, 0.4], hugeArm(1)), 'club-arms'), add(t, [-6.4, 6.6, 0.4], hugeArm(-1))],
        legs: [add(body, [3.0, 9.6, 0], leg(1)), add(body, [-3.0, 9.6, 0], leg(-1))],
      }
    },
    {
      voxelSize: size,
      mouth: [0, 0.4, 8.4],
      chest: [0, 13.0, 9.8],
      grip: [0, 3.8, 9.2],
      special: createVoxelBipedProjectile({
        grid: new VoxelGrid().box(-2, -2, -2, 2, 2, 2, '#F472B6').box(-1, -1, 2, 1, 1, 4, '#FFFFFF'),
        size,
        colors: ['#FFF1F2', '#F472B6', '#BE185D'],
        joint: 'hand',
        origins: [[0, -0.45, 0.48]],
        range: 0.94,
        spin: 5,
      }),
    }
  )
}

export function createAntylamonVoxelRig() {
  const size = 0.074
  const white = '#E9DDD4'
  const violet = '#C0A8CD'
  const plum = '#725C86'
  const crimson = '#856575'
  const brown = '#9C736F'
  const gold = '#CBB17E'
  const dark = '#57475A'
  const hands: Group[] = []
  const axes: Group[] = []
  const torso = ellipsoid(new VoxelGrid(), [0, 5.9, 0], [2.65, 4.7, 1.9], crimson)
  ellipsoid(torso, [0, 8.85, -0.1], [3.7, 2.15, 2.45], plum)
  ellipsoid(torso, [0, 0.6, 0], [3.2, 3.0, 2.25], violet)
  torso.box(-2, 6, 1, 2, 6, 2, dark).set(0, 5, 2, gold)
  const head = ellipsoid(new VoxelGrid(), [0, 1.75, 0], [2.85, 3.2, 2.65], brown)
  ellipsoid(head, [0, 1.75, 1.65], [2.55, 2.6, 1.65], white)
  head.set(0, 2, 3, '#A48183').set(0, 0, 3, dark).set(0, 3, 3, '#BA9A86')
  for (const side of [-1, 1]) {
    voxelLine(head, [side * 2.3, 3.15, -0.55], [side * 4.9, 5.35, -1.45], brown, 1.4)
    voxelLine(head, [side * 4.9, 5.35, -1.45], [side * 10.3, 5.75, -2.85], brown, 1.4)
    voxelLine(head, [side * 8.7, 5.7, -1.8], [side * 11.3, 5.8, -2.3], '#D89CAF')
    head.set(side * 1.25, 2.6, 3, dark).set(side * 1.75, 1.3, 2.85, '#B49B8F')
    voxelLine(torso, [side * 2.2, 9.5, 2.2], [0, 5.7, 2.55], gold, 1)
    voxelLine(torso, [side * 2.2, 9.75, 1.65], [0, 6.7, 2.55], white, 0.86)
    voxelLine(torso, [side * 3, 9, 0.95], [side * 2.65, 6.7, 1.9], plum, 1)
  }
  const arm = (side: number) => {
    const grid = voxelLine(new VoxelGrid(), [0, 0, 0], [side * 0.85, -3.7, 0.15], brown, 1.4)
    voxelLine(grid, [side * 0.85, -3.7, 0.15], [side * 2.3, -9.25, 0.75], brown, 1.7)
    for (const y of [-6.7, -8.95]) {
      ellipsoid(grid, [side * 1.8, y, 0.65], [1.9, 0.81, 1.65], gold)
    }
    grid.set(side * 2.1, -6.35, 2, white).set(side * 2.25, -8.35, 2, gold)
    return grid
  }
  const hand = (side: number) => {
    const grid = ellipsoid(new VoxelGrid(), [0, -0.8, 0], [1.95, 2.25, 1.4], brown)
    const digits = [
      { x: -side * 1.48, y: -4.35, z: 0.95 },
      { x: 0, y: -5.05, z: 0.5 },
      { x: side * 1.52, y: -4.6, z: 0.35 },
    ]
    for (const { x, y, z } of digits) {
      const base = x * 0.76
      voxelLine(grid, [base, -1.9, 0], [x * 1.17, -3.1, z * 0.55], brown, 1)
      voxelLine(grid, [x * 1.17, -3.1, z * 0.55], [x, y, z], brown)
      grid.set(x, y - 0.45, z, white)
    }
    return grid.set(-side * 2, -1.2, 0.55, gold)
  }
  const axe = (side: number) => {
    const grid = new VoxelGrid()
    for (let y = -5; y <= 3; y++) {
      const width = Math.round(3.1 * Math.sqrt(1 - ((y + 0.85) / 4.85) ** 2))
      grid.box(0, y, 0, side * width, y, 1, '#A38EA9')
      grid.set(side * width, y, 1, '#E7D8D5')
    }
    return grid.set(0, -5, 0, gold).set(0, 3, 1, gold)
  }
  const leg = (side: number) => {
    const grid = ellipsoid(new VoxelGrid(), [side * 0.5, -3.0, 0.1], [2.15, 4.45, 2.05], violet)
    voxelLine(grid, [side * 0.3, -5.1, 0.35], [side * 0.2, -9, 0.15], plum, 1.22)
    voxelLine(grid, [side * 0.3, -8.45, 0.25], [side * 1.9, -10, 2.4], violet, 1.13)
    return grid.set(side * 2.3, -10, 3, white)
  }

  return createVoxelBipedRig(
    (body, add) => {
      const t = add(body, [0, 10.5, 0], torso)
      const h = add(t, [0, 10.2, 0.4], head)
      const left = add(t, [3.6, 8.1, 0.2], arm(1))
      const right = add(t, [-3.6, 8.1, 0.2], arm(-1))
      hands.push(
        named(add(left, [2.38, -9.75, 0.9], hand(1)), 'three-finger-hand'),
        add(right, [-2.38, -9.75, 0.9], hand(-1))
      )
      axes.push(
        named(add(left, [2.55, -8.95, 1.35], axe(1)), 'treasure-axes'),
        add(right, [-2.55, -8.95, 1.35], axe(-1))
      )
      const jaw = add(h, [0, 0.3, 0.8], new VoxelGrid().box(-1, 0, 0, 1, 0, 2, white))
      return {
        torso: t,
        head: h,
        jaw,
        arms: [left, right],
        legs: [add(body, [2.15, 10.5, 0], leg(1)), add(body, [-2.15, 10.5, 0], leg(-1))],
      }
    },
    {
      voxelSize: size,
      mouth: [0, 0.4, 8.0],
      chest: [0, 13.4, 9.6],
      grip: [0, 4.0, 9.0],
      onActionChange: (action) => {
        const transformed = action === 'special'
        for (const hand of hands) hand.visible = !transformed
        for (const axe of axes) axe.visible = transformed
      },
      special: createVoxelBipedProjectile({
        grid: new VoxelGrid().box(-3, 0, -1, 3, 0, 2, '#E879F9').box(-1, 0, 2, 1, 0, 4, '#FFFFFF'),
        size,
        colors: ['#FFFFFF', '#E879F9', '#9333EA'],
        joint: 'torso',
        origins: [[0, 0.5, 0.56]],
        range: 0.96,
        spin: 7,
      }),
    }
  )
}

export function createCherubimonVoxelRig() {
  const size = 0.073
  const white = '#F3EBE8'
  const pale = '#F2CEDD'
  const pink = '#D898B6'
  const rose = '#BA789F'
  const gold = '#C9A06B'
  const light = '#EBD2A2'
  const plum = '#6C4C66'
  const torso = ellipsoid(new VoxelGrid(), [0, 4.15, -0.4], [6.45, 6.1, 4.45], pink)
  ellipsoid(torso, [0, 4.0, 1.45], [4.9, 5.6, 3.7], white)
  const head = ellipsoid(new VoxelGrid(), [0, 2.1, 0.1], [4.6, 4.35, 3.85], pale)
  ellipsoid(head, [0, 2.2, 1.5], [3.75, 4.15, 2.85], white)
  head.set(0, 0.5, 4.3, '#D3A2AE')
    .box(-1, -1, 3, 1, -1, 3, '#A47185').set(0, -1, 4, '#98717D')
    .set(0, 4.7, 2.7, '#D3ABB7')
  const earPlume = (side: number) => {
    const grid = new VoxelGrid()
    for (let i = 0; i < 4; i++) {
      const x = (9.0 + (3 - i) * 1.3) * side
      const y = 3.2 + (3 - i) * 3.05
      const z = -3.2 - i * 0.7
      const mid = [side * (5.6 + i * 0.42), 1.3 + (3 - i) * 1.63, z * 0.58] as const
      voxelLine(grid, [side * 1.1, -i * 0.4, 0], mid, i % 2 === 0 ? pale : pink, 1.38)
      voxelLine(grid, mid, [x, y, z], i % 2 === 0 ? '#F4D3E1' : pink, i === 0 ? 0.85 : 1.1)
      grid.set(x, y + 0.7, z, rose)
    }
    return grid
  }
  const rings = new VoxelGrid()
  const ruff = new VoxelGrid()
  for (let i = 0; i < 14; i++) {
    const angle = i * Math.PI / 7
    const x = Math.cos(angle)
    const z = Math.sin(angle)
    const start = [x * 2.85, 0.15, z * 2.25] as const
    const center = [x * 4.1, 0.65, z * 3.6] as const
    const end = [x * (6.9 + i % 3), z > 0.28 ? -2.2 - i % 2 : 1.1 + i % 3, z * (4.9 + i % 3)] as const
    voxelLine(ruff, start, center, i % 2 ? '#D9BA9C' : light, 1.25)
    voxelLine(ruff, center, end, i % 2 ? pale : white, 1.08)
  }
  for (const side of [-1, 1]) {
    for (let step = 0; step < 44; step++) {
      const angle = step * Math.PI / 22
      const x = side * (4.45 + Math.cos(angle) * 0.6)
      const y = Math.cos(angle) * 2.1
      const z = Math.sin(angle) * 1.9
      rings.set(x, y, z, gold).set(x + side, y, z, light)
    }
    head.box(side, 1, 3, side * 2, 2, 4, plum)
      .set(side, 2, 4, '#C3A1BF').set(side * 2, 1, 4, '#88748E').set(side * 3, 0.8, 3.15, rose)
    voxelLine(head, [side * 2.4, 1.5, 1.4], [side * 3.9, 0.65, 1.25], pale, 1.1)
  }
  const arm = (side: number) => {
    const grid = voxelLine(new VoxelGrid(), [0, 0, 0], [side * 3.2, -2.85, 0.8], pink, 2.0)
    voxelLine(grid, [side * 3.2, -2.85, 0.8], [side * 4.75, -3.75, 1.4], pale, 2.2)
    ellipsoid(grid, [side * 5.6, -3.55, 1.85], [2.7, 2.65, 2.0], pink)
    for (let finger = 0; finger < 3; finger++) {
      const x = side * (4.7 + finger * 1.2)
      voxelLine(grid, [x, -2.5, 2.1], [x + side * 0.68, -0.2 + finger * 0.36, 2.65], pale, 1.0)
      grid.set(x + side * 0.6, 0.25 + finger * 0.36, 2.5, white)
    }
    voxelLine(grid, [side * 4.55, -3.9, 2.4], [side * 2.8, -2.0, 3.2], pink, 1.15)
    return grid
  }
  const leg = (side: number) => {
    const grid = ellipsoid(new VoxelGrid(), [side * 0.25, -0.75, 1.05], [3.1, 3.4, 3.0], pale)
    ellipsoid(grid, [0, -3.55, -0.2], [2.15, 2.8, 2.15], pink)
    grid.box(-1, -6, 0, 1, -5, 1, rose).set(0, -6, 2, pale)
    return grid
  }
  const sash = (side: number) => voxelLine(new VoxelGrid(), [0, 0, 0], [side * 3.2, -5.75, -0.5], pink, 1.5)

  return createVoxelBipedRig(
    (body, add) => {
      const t = add(body, [0, 6.5, 0], torso)
      const h = add(t, [0, 9.15, 0.6], head)
      const plumes = named(new Group(), 'radiating-ear-plumes')
      h.add(plumes)
      add(plumes, [3.45, 3.2, -1.0], earPlume(1))
      add(plumes, [-3.45, 3.2, -1.0], earPlume(-1))
      named(add(h, [0, 3.2, -1.1], rings), 'holy-rings')
      named(add(t, [0, 8.15, 0.15], ruff), 'feather-ruff')
      add(t, [4.25, 1.5, -1.9], sash(1))
      add(t, [-4.25, 1.5, -1.9], sash(-1))
      const jaw = add(h, [0, 0.3, 0.9], new VoxelGrid().box(-1, 0, 0, 1, 0, 2, white))
      return {
        torso: t,
        head: h,
        jaw,
        arms: [add(t, [4.6, 7.7, 0.1], arm(1)), add(t, [-4.6, 7.7, 0.1], arm(-1))],
        legs: [add(body, [2.9, 6.5, 0.2], leg(1)), add(body, [-2.9, 6.5, 0.2], leg(-1))],
      }
    },
    {
      voxelSize: size,
      mouth: [0, 0.4, 8.2],
      chest: [0, 13.0, 9.8],
      grip: [0, 3.8, 9.0],
      special: createVoxelBipedProjectile({
        grid: new VoxelGrid().box(0, 0, -3, 0, 0, 6, '#FDE047').box(-2, 0, 1, 2, 0, 2, '#FFFFFF'),
        size,
        colors: ['#FFFFFF', '#FDE047', '#EAB308'],
        joint: 'torso',
        origins: [[0, 0.52, 0.58]],
        range: 0.96,
        spin: 2,
      }),
    }
  )
}
