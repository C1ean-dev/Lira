import { Group } from 'three'
import { createVoxelBipedProjectile } from './voxelBipedProjectile'
import { createVoxelBipedRig } from './voxelBipedRig'
import { VoxelGrid } from './voxelBuilder'
import { ellipsoid, named, sweptWing, voxelLine, voxelRing } from './voxelSculpt'
import { createVoxelWolfRig } from './voxelWolfRig'

export function createKuwagamonVoxelRig() {
  const size = 0.038
  const red = '#D63A2E'
  const bright = '#F0563A'
  const orange = '#F2762E'
  const shade = '#A92828'
  const darkRed = '#7E1B22'
  const black = '#241A20'
  const gray = '#7E8B8F'
  const grayLight = '#A8B8BA'
  const grayDark = '#46545A'
  const ivory = '#F6EEDC'
  const mouthPurple = '#4A1E5C'
  const tongue = '#9B6BB5'
  const tongueDark = '#7A4C96'
  const olive = '#8A9455'
  const wingPale = '#DCEEF2'
  const wingShade = '#9FC3D4'

  return createVoxelBipedRig((body, add) => {
    const torsoGrid = new VoxelGrid()
    // Quadril, cintura e peito de exoesqueleto vermelho.
    torsoGrid
      .box(-7, 0, -5, 7, 6, 5, red)
      .box(-6, 6, -4, 6, 13, 4, red)
      .box(-8, 13, -5, 8, 19, 5, red)
      .box(-7, 14, 5, -1, 18, 6, bright).box(1, 14, 5, 7, 18, 6, bright)
      .box(-5, 15, 6, -2, 17, 6, orange).box(2, 15, 6, 5, 17, 6, orange)
      .box(0, 13, 6, 0, 19, 6, shade)
      .box(-3, 19, -2, 3, 20, 3, shade)
    // Abdômen cinza segmentado em placas.
    torsoGrid.box(-4, 1, 5, 4, 12, 6, gray)
    for (const y of [1, 4, 7, 10]) {
      torsoGrid.box(-4, y, 6, 4, y + 1, 6, grayLight)
      torsoGrid.box(-4, y + 2, 6, 4, y + 2, 6, grayDark)
    }
    torsoGrid.box(0, 1, 6, 0, 12, 6, grayDark)
    for (const side of [-1, 1]) {
      // Laterais segmentadas e espinhos dos ombros.
      torsoGrid
        .box(side * 8, 2, -3, side * 9, 5, 3, shade)
        .box(side * 8, 8, -3, side * 8, 11, 3, shade)
        .box(side * 9, 17, -2, side * 11, 19, 2, red)
        .set(side * 12, 20, 0, bright).set(side * 11, 21, 0, orange)
      // Élitos vermelhos nas costas, com fenda central e furos.
      torsoGrid.box(side * 1, 8, -7, side * 8, 19, -6, darkRed)
      torsoGrid.box(side * 2, 10, -7, side * 6, 17, -7, shade)
      torsoGrid.set(side * 4, 15, -8, black).set(side * 6, 11, -8, black)
    }
    torsoGrid.box(0, 8, -7, 0, 19, -7, black)
    const torso = add(body, [0, 14.5, 0], torsoGrid)

    const skull = new VoxelGrid()
    skull
      .box(-7, 0, -5, 7, 9, 5, red)
      .box(-6, 9, -4, 6, 11, 4, bright)
      .box(-7, 7, 5, 7, 9, 6, bright)
      .box(-4, 11, -2, 4, 12, 3, orange)
    for (const side of [-1, 1]) {
      // Marcas pretas da testa e olhos amarelos em órbita escura.
      skull
        .box(side * 3, 11, 6, side * 5, 11, 6, black)
        .box(side * 5, 9, 6, side * 6, 10, 6, black)
        .set(side * 5, 8, 7, '#F2C230').set(side * 5, 8, 8, black)
        .box(side * 7, 4, -2, side * 8, 7, 2, shade)
        .set(side * 8, 8, 0, darkRed)
    }
    skull.box(0, 11, 6, 0, 12, 6, black).set(-1, 12, 6, black).set(1, 12, 6, black)
    // Boca enorme: aro oliva, interior roxo, língua e dentes.
    skull
      .box(-5, 0, 5, 5, 6, 6, olive)
      .box(-6, 2, 5, 6, 4, 6, olive)
      .box(-4, 1, 6, 4, 5, 7, mouthPurple)
      .box(-5, 2, 6, 5, 4, 7, mouthPurple)
      .box(-3, 1, 7, 3, 3, 8, tongue)
      .box(-2, 0, 8, 2, 2, 9, tongue)
      .box(0, 1, 9, 0, 3, 9, tongueDark)
    for (const [x, len] of [[-4, 2], [-2, 3], [0, 2], [2, 3], [4, 2]] as const) {
      for (let i = 0; i < len; i++) skull.set(x, 5 - i, 8, ivory)
    }
    skull.set(-5, 4, 8, ivory).set(5, 4, 8, ivory)
    const head = add(torso, [0, 19, 1], skull)
    const jaw = add(head, [0, -0.5, 2], new VoxelGrid()
      .box(-6, -3, 2, 6, -1, 6, red)
      .box(-5, -1, 5, 5, -1, 6, olive)
      .box(-3, -1, 4, 3, 0, 6, tongue)
      .set(-4, 0, 6, ivory).set(-2, 1, 6, ivory).set(2, 1, 6, ivory).set(4, 0, 6, ivory))

    // Pinças gigantes de besouro: sobem, curvam para dentro, dentes internos.
    const pincers = new VoxelGrid()
    for (const side of [-1, 1]) {
      const curve: Array<[number, number, number]> = [
        [5, 8, 3], [7, 11, 3], [9, 14, 3], [10, 17, 2], [10, 20, 2], [8, 23, 1], [6, 25, 1],
      ]
      curve.forEach(([x, y, half], i) => {
        const c = i < 2 ? red : i < 5 ? bright : orange
        pincers.box(side * (x - half), y - 1, 0, side * (x + half), y + 1, 3, c)
        pincers.box(side * (x - half), y + 1, 3, side * (x + half), y + 1, 3, orange)
      })
      pincers.set(side * 5, 26, 1, orange).set(side * 4, 26, 1, bright)
      // Dentes/notches na borda interna e furos pretos.
      for (const [x, y] of [[6, 13], [7, 16], [7, 19], [6, 22]] as const) {
        pincers.box(side * (x - 1), y, 1, side * x, y, 2, ivory)
      }
      pincers.set(side * 9, 15, 4, black).set(side * 10, 19, 3, black).set(side * 7, 11, 4, black)
    }
    named(add(head, [0, 0, 0], pincers), 'scissor-jaws')

    const arm = (side: number, reach = 1) => {
      const grid = new VoxelGrid()
        .box(-3, -4, -3, 3, 2, 3, red)
        .box(-2, -3, 3, 2, 1, 3, bright)
      // Braço fino vermelho descendo para fora.
      for (let i = 0; i <= 6; i++) {
        const x = Math.round(side * i * 0.7 * reach)
        grid.box(x - 2, -5 - i, -2, x + 2, -3 - i, 2, i % 2 ? shade : red)
      }
      const hx = Math.round(side * 5 * reach)
      // Antebraço cinza segmentado.
      grid.box(hx - 2, -17, -2, hx + 2, -11, 2, gray)
      for (const y of [-16, -14, -12]) grid.box(hx - 2, y, 2, hx + 2, y, 2, grayDark)
      grid.box(hx - 2, -13, 2, hx + 2, -13, 2, grayLight)
      // Mão vermelha de três garras.
      grid.box(hx - 3, -20, -1, hx + 3, -17, 3, red)
      for (const dx of [-3, 0, 3]) {
        grid.box(hx + dx, -23, 2, hx + dx, -20, 3, bright)
        grid.set(hx + dx, -24, 3, ivory)
      }
      return grid
    }
    // Segundo par de braços, menor, preso ao tronco.
    for (const side of [-1, 1]) {
      const extra = add(torso, [side * 8, 11, -2], arm(side, 0.75))
      extra.rotation.z = side * 0.3
      if (side > 0) named(extra, 'extra-arms')
    }

    const leg = () => {
      const grid = new VoxelGrid()
        .box(-4, -7, -3, 4, 1, 3, red)
        .box(-3, -6, 3, 3, -2, 4, bright)
        // Canela cinza segmentada na frente.
        .box(-3, -12, 1, 3, -7, 4, gray)
        .box(-3, -12, -3, 3, -7, 0, shade)
      for (const y of [-11, -9]) grid.box(-3, y, 4, 3, y, 4, grayDark)
      grid.box(-3, -10, 4, 3, -10, 4, grayLight)
      // Pé vermelho de três dedos com garras.
      grid.box(-4, -14, -2, 4, -12, 5, red).box(-4, -13, 5, 4, -12, 6, bright)
      for (const x of [-3, 0, 3]) grid.set(x, -14, 7, ivory)
      return grid
    }

    const wing = (side: number) => {
      const grid = new VoxelGrid()
      // Asa translúcida pálida varrendo para o lado e para trás, com nervuras.
      for (let i = 0; i <= 24; i++) {
        const chord = Math.max(0, Math.round(8 * Math.sin(Math.PI * i / 26)))
        const y = Math.round(i * 0.45 + 3 * Math.sin(Math.PI * i / 30))
        for (let k = -chord; k <= chord; k++) {
          const vein = k === 0 || i % 5 === 0
          grid.set(side * i, y - Math.round(Math.abs(k) * 0.4), -k - Math.round(i * 0.3), vein ? wingShade : wingPale)
        }
      }
      grid.box(0, -1, -2, side * 3, 2, 2, darkRed)
      return grid
    }

    const armR = add(torso, [10, 17, 1], arm(1)); armR.rotation.z = 0.16
    const armL = add(torso, [-10, 17, 1], arm(-1)); armL.rotation.z = -0.16
    const wingR = add(torso, [6, 17, -6], wing(1)); wingR.rotation.z = 0.52
    const wingL = add(torso, [-6, 17, -6], wing(-1)); wingL.rotation.z = -0.52
    return {
      torso, head, jaw,
      arms: [armR, armL],
      legs: [add(body, [6, 14.5, 0], leg()), add(body, [-6, 14.5, 0], leg())],
      wings: [wingR, wingL],
    }
  }, {
    voxelSize: size, propScale: 2, mouth: [0, 2, 9], chest: [0, 30, 8], grip: [0, 8, 10],
    special: createVoxelBipedProjectile({
      // Lâmina de energia do Scissor Arms.
      grid: new VoxelGrid()
        .box(-5, 0, 0, 5, 1, 1, '#F0563A')
        .box(-4, 1, 1, 4, 2, 1, '#FFD9C9')
        .set(-6, -1, 0, '#D63A2E').set(6, -1, 0, '#D63A2E').set(0, 3, 1, '#FFFFFF'),
      size, colors: ['#FFFFFF', '#FCA5A5', '#DC2626'],
      joint: 'head', origins: [[0, 0.35, 0.5]], range: 0.98, spin: 7,
    }),
  })
}

export function createSukamonVoxelRig() {
  const size = 0.09
  const gold = '#E5A51C'
  const light = '#FFD657'
  const shade = '#A96820'
  const torso = new VoxelGrid()
  for (let step = 0; step <= 45; step++) {
    const t = step / 45
    const angle = t * Math.PI * 4.1
    const radius = 3.9 * (1 - t)
    ellipsoid(torso, [Math.cos(angle) * radius, -0.2 + t * 8.3, Math.sin(angle) * radius],
      [2.35 - t * 1.15, 2.2 - t * 0.95, 2.35 - t * 1.15], step % 11 < 7 ? gold : light)
  }
  torso.box(-2, 2, 3, 2, 3, 4, shade)
  const head = new VoxelGrid()
    .box(-2, -2, 3, 2, -1, 3, '#6E3A35')
    .box(-1, -2, 4, 1, -2, 4, '#DD6772')
  for (const side of [-1, 1]) {
    head.box(side, -1, 3, side * 2, 1, 4, '#FFF3CA').set(side, 0, 4, '#502F34')
  }
  const arm = () => voxelLine(new VoxelGrid(), [0, 0, 0], [0, -2, 2], shade, 1).set(0, -3, 3, light)
  const leg = () => new VoxelGrid().box(-1, -2, 0, 1, -1, 2, gold)

  return createVoxelBipedRig(
    (body, add) => {
      const t = named(add(body, [0, 2.5, 0], torso), 'spiral-body')
      const h = add(t, [0, 4.2, 0.75], head)
      const jaw = add(h, [0, -2, 3], new VoxelGrid().box(-1, 0, 0, 1, 0, 2, '#FB7185'))
      return {
        torso: t,
        head: h,
        jaw,
        arms: [add(t, [3.2, 3.2, 0.2], arm()), add(t, [-3.2, 3.2, 0.2], arm())],
        legs: [add(body, [1.8, 2.5, 0], leg()), add(body, [-1.8, 2.5, 0], leg())],
      }
    },
    {
      voxelSize: size,
      mouth: [0, 0.3, 7.6],
      chest: [0, 7.6, 8.6],
      grip: [0, 2.6, 7.6],
      special: createVoxelBipedProjectile({
        grid: new VoxelGrid().box(-1, -1, -1, 1, 1, 1, '#A16207').set(0, 2, 0, '#CA8A04'),
        size,
        colors: ['#FEF08A', '#CA8A04', '#713F12'],
        joint: 'hand',
        origins: [[0, -0.25, 0.38]],
        range: 0.9,
        spin: 6,
      }),
    }
  )
}

export function createWizardmonVoxelRig() {
  const size = 0.079
  const hat = '#6652A3'
  const coat = '#384673'
  const gold = '#DCAD57'
  const scarf = '#A93452'
  const dark = '#27263E'
  const wax = '#E2B982'
  const torso = ellipsoid(new VoxelGrid(), [0, 4.5, 0], [3.7, 4.6, 2.75], coat)
    .box(-1, 5, 2, 1, 7, 3, scarf)
    .box(-2, 0, 1, 2, 1, 2, hat)
  const cape = new VoxelGrid()
  const capeOuter = '#676DB6'
  const capeLining = '#29233F'
  for (let y = -12; y <= 1; y++) {
    const drop = 1 - y
    const width = 3 + Math.floor(drop * 0.48)
    for (let x = -width; x <= width; x++) {
      const fold = Math.abs(x)
      if (drop > 9 && fold < drop - 9) continue
      const z = Math.floor(fold * 0.73) - Math.floor(drop * 0.33)
      const hem = fold >= width - 1
      cape.set(x, y, z - 1, hem ? '#8990C9' : capeOuter)
      cape.set(x, y, z, hem ? capeOuter : capeLining)
      if (fold >= 2 && fold < width - 1 && drop > 1 && (fold * 3 + drop) % 7 < 2) {
        cape.set(x, y, z, drop % 3 === 0 ? gold : '#B0A392')
      }
    }
  }
  const head = ellipsoid(new VoxelGrid(), [0, 2.25, 0], [3.25, 3.15, 2.75], wax)
    .box(-2, 0, 2, 2, 1, 3, scarf)
    .box(-2, 2, 2, 2, 3, 3, dark)
    .set(-1, 2, 3, '#F5E8B8').set(1, 2, 3, '#F5E8B8')
  ellipsoid(head, [0, 4.5, -0.1], [5.1, 1.5, 4.5], '#5A478B')
  for (let y = 5; y <= 13; y++) {
    const width = Math.max(0.65, 3.7 - (y - 5) * 0.43)
    ellipsoid(head, [Math.floor((y - 5) * 0.35), y, -Math.floor((y - 5) * 0.38)],
      [width, 0.75, width], y === 6 ? scarf : hat)
  }
  const skull = ellipsoid(new VoxelGrid(), [0, 2.1, 0], [2.45, 2.65, 1.3], gold)
    .box(-1, -1, 0, 1, 0, 1, '#EBD099')
    .box(-1, 1, 1, -1, 2, 1, dark).box(1, 1, 1, 1, 2, 1, dark)
    .set(0, 0, 1, '#765249').set(0, -1, 1, '#9D755E')
    .set(0, 3, 1, '#FFF0C4')
  const staff = voxelLine(new VoxelGrid(), [0, -6, 0], [0, 8, 0], '#80584B', 1)
  voxelRing(staff, [0, 9, 0], [2.9, 2.65], gold)
  for (const [x, y] of [[-4, 9], [-3, 12], [0, 13], [3, 12], [4, 9], [2, 7], [-2, 7]]) {
    voxelLine(staff, [0, 9, 0], [x, y, 0], '#F2C973')
  }
  staff.set(0, 9, 1, '#FFF0A6')
  const arm = () => ellipsoid(new VoxelGrid(), [0, -1.6, 0], [1.8, 3.3, 1.6], coat)
    .box(-1, -5, -1, 1, -3, 1, hat).box(-1, -6, 0, 1, -5, 2, wax)
  const leg = () => ellipsoid(new VoxelGrid(), [0, -2.7, 0], [1.55, 3.4, 1.5], coat)
    .box(-1, -7, -1, 1, -5, 2, dark).set(0, -7, 3, '#7B6179')

  return createVoxelBipedRig(
    (body, add) => {
      const t = add(body, [0, 7.5, 0], torso)
      const h = add(t, [0, 7.8, 0.2], head)
      named(add(t, [0, 7.2, -2.9], cape), 'embroidered-cape')
      named(add(h, [0, 5.55, 3.7], skull), 'skull-badge')
      const left = add(t, [3.6, 6.8, 0.2], arm())
      named(add(left, [1.45, -5.5, 2.3], staff), 'sun-staff')
      const jaw = add(h, [0, 0.3, 0.8], new VoxelGrid().box(-1, 0, 0, 1, 0, 2, scarf))
      return {
        torso: t,
        head: h,
        jaw,
        arms: [left, add(t, [-3.6, 6.8, 0.2], arm())],
        legs: [add(body, [2.0, 7.5, 0], leg()), add(body, [-2.0, 7.5, 0], leg())],
      }
    },
    {
      voxelSize: size,
      mouth: [0, 0.4, 8.0],
      chest: [0, 12.6, 9.4],
      grip: [0, 3.8, 8.8],
      special: createVoxelBipedProjectile({
        grid: new VoxelGrid().box(-2, -1, -2, 2, 1, 2, '#64748B').box(0, -3, 0, 0, 0, 2, '#FACC15'),
        size,
        colors: ['#FFFFFF', '#FDE047', '#38BDF8'],
        joint: 'torso',
        origins: [[0, 0.5, 0.56]],
        range: 0.94,
        spin: 2,
      }),
    }
  )
}

export function createGotsumonVoxelRig() {
  const size = 0.086
  const rock = '#7E8492'
  const slate = '#585E73'
  const light = '#B4AC9F'
  const torso = ellipsoid(new VoxelGrid(), [0, 3.7, 0], [4.25, 3.9, 3.35], slate)
  ellipsoid(torso, [-1.1, 3.3, 1.55], [2.9, 3.3, 2.45], rock)
  ellipsoid(torso, [1.25, 4.3, 1], [2.25, 2.85, 2.45], '#93949A')
  torso.set(1, 3, 4, light).set(-1, 4, 4, light)
  const head = ellipsoid(new VoxelGrid(), [0, 2.15, 0], [4.35, 3.5, 3.4], rock)
  ellipsoid(head, [-1.25, 4.2, -0.5], [2.6, 2.15, 2.9], light)
  ellipsoid(head, [1.8, 2.8, -0.65], [2.45, 2.4, 2.8], '#9196A1')
  for (const side of [-1, 1]) {
    head.box(side, 1, 3, side * 2, 2, 4, '#373947')
      .set(side * 2, 2, 4, '#E7C769').set(side, 1, 4, '#F5EAAD')
  }
  head.box(-1, 0, 3, 1, 0, 4, slate)
  const arm = () => {
    const part = ellipsoid(new VoxelGrid(), [0, -1, 0], [2.25, 2.1, 2.1], light)
    ellipsoid(part, [0, -3.1, 0], [1.55, 1.6, 1.7], slate)
    return ellipsoid(part, [0, -5.1, 0.9], [2.4, 2.1, 2.25], rock)
  }
  const leg = () => ellipsoid(new VoxelGrid(), [0, -2, 0], [1.9, 2.8, 1.9], slate)
    .box(-1, -5, 0, 1, -4, 2, rock).set(0, -5, 3, light)

  return createVoxelBipedRig(
    (body, add) => {
      const t = add(body, [0, 5.5, 0], torso)
      const h = named(add(t, [0, 6.6, 0.2], head), 'stone-cranium')
      const jaw = add(h, [0, 0.3, 0.8], new VoxelGrid().box(-1, 0, 0, 1, 0, 2, rock))
      return {
        torso: t,
        head: h,
        jaw,
        arms: [add(t, [3.8, 5.6, 0.2], arm()), add(t, [-3.8, 5.6, 0.2], arm())],
        legs: [add(body, [2.2, 5.5, 0], leg()), add(body, [-2.2, 5.5, 0], leg())],
      }
    },
    {
      voxelSize: size,
      mouth: [0, 0.4, 7.8],
      chest: [0, 10.6, 9.2],
      grip: [0, 3.4, 8.4],
      special: createVoxelBipedProjectile({
        grid: new VoxelGrid().box(-2, -2, -2, 2, 2, 2, '#94A3B8').box(-1, -1, 2, 1, 1, 3, '#FACC15'),
        size,
        colors: ['#FFFFFF', '#CBD5E1', '#F59E0B'],
        joint: 'hand',
        origins: [[0, -0.35, 0.42]],
        range: 0.92,
        spin: 5,
      }),
    }
  )
}

export function createGazimonVoxelRig() {
  const size = 0.086
  const grey = '#9291A8'
  const shade = '#5F5B79'
  const belly = '#D3CADF'
  const claw = '#F4E6D9'
  const torso = ellipsoid(new VoxelGrid(), [0, 2.75, 0], [3.35, 3.3, 2.8], grey)
  ellipsoid(torso, [0, 2.6, 1.65], [2.25, 2.65, 1.4], belly)
  const head = ellipsoid(new VoxelGrid(), [0, 1.5, 0], [4.15, 3.55, 3.35], grey)
  ellipsoid(head, [0, 0.2, 2.85], [2.75, 1.6, 2.15], belly)
  head.set(0, 1, 5, '#433C57').set(0, 5, -1, shade)
  const ears = new VoxelGrid()
  for (const side of [-1, 1]) {
    head.box(side, 1, 3, side * 3, 2, 3, '#4F3B5C')
      .set(side * 2, 2, 4, '#F58D65').set(side, 2, 4, '#F7C46B')
    voxelLine(ears, [side * 2, 3, -0.6], [side * 4, 8, -2], grey, 1.45)
    voxelLine(ears, [side * 4, 8, -2], [side * 6, 9, -3], shade, 1)
    voxelLine(ears, [side * 3, 5, 0.2], [side * 5, 8, -1], '#BB718F')
  }
  const arm = () => ellipsoid(new VoxelGrid(), [0, -2.1, 0], [1.6, 3.8, 1.55], grey)
    .box(-1, -5, 0, 1, -4, 2, shade).set(-1, -6, 3, claw).set(0, -6, 4, claw).set(1, -6, 3, claw)
  const leg = () => ellipsoid(new VoxelGrid(), [0, -2.3, 0], [1.8, 3.1, 1.8], shade)
    .box(-1, -5, 0, 1, -4, 2, grey).set(0, -5, 3, claw)

  return createVoxelBipedRig(
    (body, add) => {
      const t = add(body, [0, 5.5, 0], torso)
      const h = add(t, [0, 5.8, 0.3], head)
      named(add(h, [0, 0, 0.05], ears), 'rabbit-ears')
      const jaw = add(h, [0, 0.3, 0.9], new VoxelGrid().box(-1, 0, 0, 1, 0, 3, belly))
      return {
        torso: t,
        head: h,
        jaw,
        arms: [add(t, [3.0, 4.4, 0.2], arm()), add(t, [-3.0, 4.4, 0.2], arm())],
        legs: [add(body, [1.9, 5.5, 0], leg()), add(body, [-1.9, 5.5, 0], leg())],
        tail: add(t, [0, 1.0, -2.0], new VoxelGrid().box(-1, 0, -4, 1, 1, 0, shade)),
      }
    },
    {
      voxelSize: size,
      mouth: [0, 0.4, 7.6],
      chest: [0, 9.6, 8.8],
      grip: [0, 3.0, 7.8],
      special: createVoxelBipedProjectile({
        grid: new VoxelGrid().box(-2, 0, -1, 2, 0, 2, '#A855F7').box(0, -2, 0, 0, 2, 2, '#FACC15'),
        size,
        colors: ['#FFFFFF', '#E9D5FF', '#9333EA'],
        joint: 'torso',
        origins: [[0, 0.42, 0.54]],
        range: 0.92,
        spin: 6,
      }),
    }
  )
}

export function createCandlemonVoxelRig() {
  const size = 0.085
  const wax = '#EDDBAB'
  const drip = '#FFF2CE'
  const bronze = '#A8754F'
  const torso = ellipsoid(new VoxelGrid(), [0, -0.65, 0], [4.3, 1.75, 3.85], bronze)
    .box(-2, 0, -2, 2, 5, 2, wax)
  for (const [x, z, length] of [[-2, 2, 4], [1, 3, 3], [2, -1, 5], [-3, -1, 2], [0, -3, 4]]) {
    voxelLine(torso, [x, 6, z], [x, length, z], drip, 1)
  }
  const head = ellipsoid(new VoxelGrid(), [0, 0.9, 0], [3.45, 2.25, 3.3], drip)
    .set(-1, 1, 3, '#482D46').set(1, 1, 3, '#482D46').set(0, 0, 3, '#985651')
    .box(0, 3, 0, 0, 4, 0, '#5F3B47')
  const flame = ellipsoid(new VoxelGrid(), [0.1, 3.65, 0], [4.1, 4.4, 2.85], '#F68D36')
  ellipsoid(flame, [0, 3, 1], [3.6, 3.6, 2.2], '#FFC04F')
  ellipsoid(flame, [-0.35, 2.5, 1.6], [2.75, 2.5, 1.85], '#FFD873')
  voxelLine(flame, [-2.3, 4, -0.5], [-2, 8.5, -1], '#F29A39', 1.45)
  voxelLine(flame, [-2, 8, -1], [-1, 10, -2], '#F5AA48')
  voxelLine(flame, [0, 5.5, -0.4], [1.1, 8, -1.25], '#F8A337', 1.65)
  voxelLine(flame, [1.1, 8, -1.25], [3, 10, -2], '#D6683D', 1)
  voxelLine(flame, [2.9, 4.8, -0.5], [5, 7.1, -1.6], '#EE7C36', 1)
  flame.set(5, 8, -2, '#CE5E3C')
  const eyes = new VoxelGrid()
    .box(-2, 0, 0, -1, 1, 0, '#66454C')
    .box(1, 0, 0, 2, 1, 0, '#66454C')
    .set(-2, 1, 0, '#5BCBDC').set(1, 1, 0, '#5BCBDC')
    .set(-1, 1, 1, '#DAFFF1').set(2, 1, 1, '#DAFFF1')
  const smile = new VoxelGrid().box(-1, 0, 0, 1, 0, 0, '#62353A')
    .set(-2, 1, 0, '#673C43').set(2, 1, 0, '#673C43').set(0, 0, 1, '#A65842')
  const arm = () => voxelLine(new VoxelGrid(), [0, 0, 0], [0, -3, 0.4], wax, 1)
    .box(-1, -4, 0, 1, -3, 1, drip)
  const leg = () => ellipsoid(new VoxelGrid(), [0, -2.25, 0.8], [1.8, 2.3, 1.95], bronze)
    .set(0, -4, 2, '#DDA675')

  return createVoxelBipedRig(
    (body, add) => {
      const t = add(body, [0, 4.5, 0], torso)
      const h = add(t, [0, 6.2, 0.2], head)
      const fire = named(add(h, [0, 4.6, 0.25], flame), 'living-flame')
      named(add(fire, [0, 3.65, 3.35], eyes), 'flame-eyes')
      named(add(fire, [0, 1.55, 3.45], smile), 'flame-mouth')
      const jaw = add(h, [0, 0.2, 0.8], new VoxelGrid().box(-1, 0, 0, 1, 0, 2, drip))
      return {
        torso: t,
        head: h,
        jaw,
        arms: [add(t, [2.8, 4.8, 0.2], arm()), add(t, [-2.8, 4.8, 0.2], arm())],
        legs: [add(body, [1.8, 4.5, 0], leg()), add(body, [-1.8, 4.5, 0], leg())],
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
        joint: 'head',
        origins: [[0, 0.35, 0.42]],
        range: 0.92,
        spin: 4,
      }),
    }
  )
}

export function createBakemonVoxelRig() {
  const size = 0.086
  const sheet = '#F2EDE3'
  const shade = '#B6ADC6'
  const dark = '#342F4F'
  const torso = new VoxelGrid()
  for (let y = -2; y <= 7; y++) {
    const flap = 4.9 - Math.abs(y - 2) * 0.19
    for (let x = -5; x <= 5; x++) {
      const fold = Math.abs(x)
      if (fold > flap || (y < 0 && (x + y + 6) % 3 !== 0)) continue
      const z = Math.round(Math.cos(x * 0.7) * 1.2)
      torso.box(x, y, z - 2, x, y, z + 1, fold % 3 === 1 ? shade : sheet)
    }
  }
  const head = ellipsoid(new VoxelGrid(), [0, 1.8, 0], [4.25, 4.05, 3.25], sheet)
    .box(-2, 0, 2, 2, 1, 3, dark).set(0, 0, 4, '#AA6F93')
  for (const side of [-1, 1]) {
    head.box(side, 2, 3, side * 2, 3, 3, dark)
    head.set(side, 0, 4, '#F5E2C1')
  }
  const arm = (side: number) => voxelLine(new VoxelGrid(), [0, 0, 0], [side * 3, -2, 1], sheet, 1.4)
    .box(side * 2, -3, 1, side * 4, -2, 2, shade)
    .set(side * 4, -1, 2, sheet).set(side * 5, -2, 2, sheet)

  return createVoxelBipedRig(
    (body, add) => {
      const t = named(add(body, [0, 3.5, 0], torso), 'spectral-shroud')
      const h = add(t, [0, 6.2, 0.2], head)
      const jaw = add(h, [0, 0.2, 0.8], new VoxelGrid().box(-1, 0, 0, 1, 0, 2, dark))
      return {
        torso: t,
        head: h,
        jaw,
        arms: [add(t, [3.4, 4.8, 0.2], arm(1)), add(t, [-3.4, 4.8, 0.2], arm(-1))],
        legs: [new Group(), new Group()],
      }
    },
    {
      voxelSize: size,
      mouth: [0, 0.4, 7.6],
      chest: [0, 8.6, 8.8],
      grip: [0, 3.0, 7.8],
      special: createVoxelBipedProjectile({
        grid: new VoxelGrid().box(-2, -2, -2, 2, 2, 2, '#9333EA').set(0, 0, 3, '#FFFFFF'),
        size,
        colors: ['#FFFFFF', '#D8B4FE', '#7E22CE'],
        joint: 'torso',
        origins: [[0, 0.44, 0.54]],
        range: 0.92,
        spin: 5,
      }),
    }
  )
}

export function createPhantomonVoxelRig() {
  const size = 0.078
  const cloak = '#8E3E55'
  const hood = '#B44B63'
  const gold = '#C99655'
  const blade = '#D2DCED'
  const dark = '#38263F'
  const torso = new VoxelGrid()
  for (let y = -4; y <= 9; y++) {
    const width = Math.min(5, Math.floor(4.8 - y * 0.12))
    for (let x = -width; x <= width; x++) {
      if (y < -1 && (Math.abs(x) + y + 6) % 3 === 0) continue
      const fold = Math.abs(x)
      torso.box(x, y, -2 - Number(y < 2), x, y, 2 - Number(fold % 3 === 2), fold % 3 === 1 ? cloak : hood)
    }
  }
  voxelLine(torso, [-2, 8, 3], [0, 4, 3], gold)
  voxelLine(torso, [2, 8, 3], [0, 4, 3], gold)
  torso.box(-1, 4, 3, 1, 5, 3, '#BFA06F').set(0, 4, 4, '#76E3CB')
  const head = ellipsoid(new VoxelGrid(), [0, 2.2, 0], [3.45, 4.05, 3.5], hood)
    .box(-2, 1, 2, 2, 3, 3, dark)
    .set(-1, 2, 3, '#E56A7A').set(1, 2, 3, '#E56A7A').set(0, 6, -2, cloak)
  const scythe = voxelLine(new VoxelGrid(), [0, -6, 0], [0, 10, 0], '#785C61', 1)
  voxelLine(scythe, [0, 8, 0], [4, 10, 0], blade, 1)
  voxelLine(scythe, [4, 10, 0], [8, 8, 0], blade, 1)
  voxelLine(scythe, [8, 8, 0], [10, 4, 0], '#F3F2E6')
  for (let y = 0; y < 7; y += 2) voxelRing(scythe, [1.1, y, 1], [1.2, 1.3], gold)
  const arm = (side: number) => ellipsoid(new VoxelGrid(), [side * 0.65, -2.4, 0], [1.8, 3.9, 1.7], cloak)
    .box(side * 2, -5, 0, 0, -4, 2, hood).set(side, -6, 2, '#B4A5A1')

  return createVoxelBipedRig(
    (body, add) => {
      const t = add(body, [0, 6.5, 0], torso)
      const h = add(t, [0, 8.4, 0.2], head)
      const left = add(t, [3.6, 6.8, 0.2], arm(1))
      named(add(left, [2.4, -4.5, 2.9], scythe), 'soul-scythe')
      const jaw = add(h, [0, 0.3, 0.8], new VoxelGrid().box(-1, 0, 0, 1, 0, 2, '#0F172A'))
      return {
        torso: t,
        head: h,
        jaw,
        arms: [left, add(t, [-3.6, 6.8, 0.2], arm(-1))],
        legs: [new Group(), new Group()],
      }
    },
    {
      voxelSize: size,
      mouth: [0, 0.4, 8.0],
      chest: [0, 12.2, 9.6],
      grip: [0, 3.8, 8.8],
      special: createVoxelBipedProjectile({
        grid: new VoxelGrid().box(-3, 0, 0, 3, 0, 2, blade).set(0, 0, 3, '#DC2626'),
        size,
        colors: ['#FFFFFF', '#FCA5A5', '#991B1B'],
        joint: 'hand',
        origins: [[0, -0.4, 0.46]],
        range: 0.96,
        spin: 8,
      }),
    }
  )
}

export function createUnimonVoxelRig() {
  const white = '#ECE4DA'
  const mane = '#D6B46E'
  const red = '#AE394C'
  const ivory = '#E7CB88'
  const hoofDark = '#474357'
  const hips = ellipsoid(new VoxelGrid(), [0, 1.1, 0.7], [4.25, 4.2, 7], white)
  ellipsoid(hips, [0, 3.2, 6.1], [3.5, 4.1, 3.2], '#F5EFE5')
  voxelLine(hips, [0, 7, 6.2], [0, 4.5, 0], mane, 1.7)
  const head = ellipsoid(new VoxelGrid(), [0, 1, 0.5], [3.15, 3.5, 3.9], white)
  ellipsoid(head, [0, -0.4, 3.7], [2.5, 2.3, 3.2], '#C7B8B6')
  const mask = new VoxelGrid().box(-2, 0, 2, 2, 2, 4, red)
  voxelLine(mask, [0, 1, 3], [0, 2, 5], '#C55259', 1)
  voxelLine(mask, [0, 1, 5], [0, 4, 9], red, 1)
  voxelLine(mask, [0, 4, 9], [0, 5, 11], ivory)
  for (const side of [-1, 1]) {
    voxelLine(head, [side, 3, -1], [side * 2, 6, -2], white, 1)
    mask.set(side * 2, 1, 4, '#2B263D').set(side * 2, 2, 4, ivory)
  }
  const hoof = () => ellipsoid(new VoxelGrid(), [0, -2, 0], [1.65, 3.6, 1.65], white)
    .box(-1, -5, -1, 1, -3, 1, '#C8BEC2').box(-1, -7, 0, 1, -5, 2, hoofDark)
  const wing = (side: number) => sweptWing(side, 11, 8, 8, '#343348', '#62627D', '#9390A7', 'feather')

  return createVoxelWolfRig(
    0.08,
    ['#FFFFFF', '#7DD3FC', '#FACC15'],
    (body, add) => {
      const hGrid = add(body, [0, 7.5, -4.6], hips)
      const headGroup = add(hGrid, [0, 6.4, 10.0], head)
      named(add(headGroup, [0, 0, 0.2], mask), 'masked-horn')
      const jaw = add(headGroup, [0, -0.6, 1.3], new VoxelGrid().box(-1, -1, 0, 1, 0, 4, white))
      return {
        hips: hGrid,
        head: headGroup,
        jaw,
        frontGrip: [0, -5.0, 3.6],
        front: [add(hGrid, [2.8, 0, 7.8], hoof()), add(hGrid, [-2.8, 0, 7.8], hoof())],
        rear: [add(hGrid, [2.6, 0, -2.8], hoof()), add(hGrid, [-2.6, 0, -2.8], hoof())],
        tail: add(hGrid, [0, 1.5, -4.0], voxelLine(new VoxelGrid(), [0, 0, 0], [0, -2, -7], mane, 1.4)),
        wings: [add(hGrid, [3.0, 4.0, 4.0], wing(1)), add(hGrid, [-3.0, 4.0, 4.0], wing(-1))],
      }
    },
    { grid: new VoxelGrid().box(-2, -1, -2, 2, 1, 3, '#38BDF8').set(0, 0, 4, '#FFFFFF'), anchor: [0, 7.4, 17.5], travel: 0.62 }
  )
}

export function createFrigimonVoxelRig() {
  const size = 0.086
  const snow = '#EDF6FB'
  const shade = '#BDD2E4'
  const coal = '#383549'
  const red = '#BC3F51'
  const torso = ellipsoid(new VoxelGrid(), [0, 3.1, 0], [5.6, 5.0, 4.15], snow)
  ellipsoid(torso, [0, 0.7, -1.65], [4.2, 3.15, 3.15], shade)
  torso.box(-1, 3, 4, 1, 3, 4, red).set(0, 4, 4, '#E95965')
    .box(-1, 0, 4, 1, 0, 4, red).set(0, 1, 4, '#E95965')
  const head = ellipsoid(new VoxelGrid(), [0, 1.7, 0], [4.1, 3.85, 3.5], snow)
  const face = new VoxelGrid().set(0, 1, 1, coal).set(0, 0, 0, '#827B97')
  for (const side of [-1, 1]) {
    voxelLine(head, [side * 2, 3, 0], [side * 3, 5, 0], snow, 1)
    face.box(side * 2, 2, 0, side * 2, 3, 0, coal).set(side, 0, 0, '#ADB8D7')
  }
  const arm = () => ellipsoid(new VoxelGrid(), [0, -2.3, 0], [2.5, 4.55, 2.65], snow)
  const leg = () => ellipsoid(new VoxelGrid(), [0, -2.1, 0], [2.3, 3.6, 2.3], shade)
    .box(-2, -6, 0, 2, -4, 2, snow)

  return createVoxelBipedRig(
    (body, add) => {
      const t = add(body, [0, 6.5, 0], torso)
      const h = add(t, [0, 7.6, 0.2], head)
      named(add(h, [0, 0.2, 3.25], face), 'coal-face')
      const jaw = add(h, [0, 0.3, 0.8], new VoxelGrid().box(-1, 0, 0, 1, 0, 2, shade))
      return {
        torso: t,
        head: h,
        jaw,
        arms: [add(t, [4.6, 6.0, 0.2], arm()), add(t, [-4.6, 6.0, 0.2], arm())],
        legs: [add(body, [2.4, 6.5, 0], leg()), add(body, [-2.4, 6.5, 0], leg())],
      }
    },
    {
      voxelSize: size,
      mouth: [0, 0.4, 8.0],
      chest: [0, 11.4, 9.6],
      grip: [0, 3.6, 8.8],
      special: createVoxelBipedProjectile({
        grid: new VoxelGrid().box(-2, -2, -2, 2, 2, 2, '#BAE6FD').set(0, 0, 3, '#FFFFFF'),
        size,
        colors: ['#FFFFFF', '#BAE6FD', '#38BDF8'],
        joint: 'hand',
        origins: [[0, -0.35, 0.42]],
        range: 0.92,
        spin: 4,
      }),
    }
  )
}

export function createMojyamonVoxelRig() {
  const size = 0.081
  const white = '#ECE5D9'
  const hair = '#AFB5BA'
  const face = '#C58959'
  const bone = '#EEE4CC'
  const torso = ellipsoid(new VoxelGrid(), [0, 3.7, 0], [5.25, 4.95, 3.75], white)
  ellipsoid(torso, [0, 2.2, 2], [3.8, 3.15, 1.85], '#D1C8C1')
  const head = ellipsoid(new VoxelGrid(), [0, 1.9, -0.4], [4.35, 4.2, 3.8], white)
  ellipsoid(head, [0, 1.25, 2.5], [3.05, 2.6, 1.8], face)
  head.box(-2, 0, 3, 2, 0, 4, '#784F51').set(0, 1, 4, '#D8A473')
  for (const side of [-1, 1]) {
    voxelLine(head, [side * 3, 4, 0], [side * 5, 1, 0], hair, 1)
    voxelLine(head, [side * 4, 2, -1], [side * 5, -2, -1], white, 1)
    head.set(side * 2, 2, 4, '#3E3543').set(side, 2, 4, '#F7DCA5').set(side, 0, 4, bone)
  }
  const arm = () => ellipsoid(new VoxelGrid(), [0, -2.1, 0], [2.4, 4.5, 2.25], white)
    .box(-1, -6, 0, 1, -5, 2, face)
  const leg = () => ellipsoid(new VoxelGrid(), [0, -2.1, 0], [2.15, 3.7, 2.2], hair)
    .box(-2, -6, 0, 2, -4, 2, face).set(-1, -6, 3, bone).set(1, -6, 3, bone)
  const boomerang = voxelLine(new VoxelGrid(), [-1, -1, 0], [2, 2, 0], bone, 1)
  voxelLine(boomerang, [2, 2, 0], [5, 1, 0], bone, 1)
  ellipsoid(boomerang, [-1, -1, 0], [1.75, 1.45, 1.25], '#FFF6E0')
  ellipsoid(boomerang, [5, 1, 0], [1.55, 1.55, 1.25], '#FFF6E0')

  return createVoxelBipedRig(
    (body, add) => {
      const t = add(body, [0, 6.5, 0], torso)
      const h = add(t, [0, 7.6, 0.3], head)
      const left = add(t, [4.6, 6.2, 0.2], arm())
      named(add(left, [1.7, -5.1, 3], boomerang), 'bone-boomerang')
      const jaw = add(h, [0, 0.3, 0.8], new VoxelGrid().box(-1, 0, 0, 1, 0, 2, face))
      return {
        torso: t,
        head: h,
        jaw,
        arms: [left, add(t, [-4.6, 6.2, 0.2], arm())],
        legs: [add(body, [2.4, 6.5, 0], leg()), add(body, [-2.4, 6.5, 0], leg())],
      }
    },
    {
      voxelSize: size,
      mouth: [0, 0.4, 8.0],
      chest: [0, 11.4, 9.6],
      grip: [0, 3.6, 8.8],
      special: createVoxelBipedProjectile({
        grid: new VoxelGrid().box(-3, 0, -1, 3, 0, 1, '#FFFBEB').set(-3, 1, 0, '#FFFBEB').set(3, -1, 0, '#FFFBEB'),
        size,
        colors: ['#FFFFFF', '#FEF3C7', '#D97706'],
        joint: 'hand',
        origins: [[0, -0.35, 0.42]],
        range: 0.94,
        spin: 8,
      }),
    }
  )
}

export function createVegiemonVoxelRig() {
  const size = 0.086
  const green = '#9E9B45'
  const dark = '#626840'
  const stem = '#6F8046'
  const light = '#CED162'
  const lip = '#735144'
  const tooth = '#F7DEAC'
  const torso = ellipsoid(new VoxelGrid(), [0, 2.7, -0.5], [4.1, 3.8, 3.1], stem)
  ellipsoid(torso, [0, 3.25, 1.3], [3.2, 3.45, 2.2], green)
  const head = ellipsoid(new VoxelGrid(), [0, 1.6, 0.1], [5.1, 4.2, 3.8], green)
  ellipsoid(head, [0, 0.3, 2.8], [4.2, 2.3, 1.85], lip)
  head.box(-3, 0, 4, 3, 1, 4, '#493445').set(0, 0, 5, '#B66971')
  for (let x = -3; x < 4; x += 2) head.set(x, 1, 5, tooth).set(x - Math.sign(x), -1, 4, tooth)
  for (const side of [-1, 1]) {
    head.set(side * 2, 3, 4, '#53354A').set(side, 3, 4, '#DEA552')
    voxelLine(head, [side * 2, 4, -1], [side * 5, 6, -2], light, 1)
    voxelLine(head, [side * 3, 5, -2], [side * 5, 7, -3], stem)
  }
  const arm = (side: number) => {
    const vine = voxelLine(new VoxelGrid(), [0, 0, 0], [side * 2, -2, 0], stem, 1.4)
    voxelLine(vine, [side * 2, -2, 0], [side * 5, -4, 1], green, 1.3)
    voxelLine(vine, [side * 5, -4, 1], [side * 7, -2, 3], stem, 1)
    voxelLine(vine, [side * 7, -2, 3], [side * 7, 0, 5], light)
    return vine
  }
  const leg = () => ellipsoid(new VoxelGrid(), [0, -1.8, 0], [1.6, 2.7, 1.65], dark)
    .box(-1, -4, 0, 1, -3, 2, green).set(0, -4, 3, light)

  return createVoxelBipedRig(
    (body, add) => {
      const t = add(body, [0, 4.5, 0], torso)
      const h = add(t, [0, 5.4, 0.3], head)
      const jaw = add(h, [0, 0.3, 0.9], new VoxelGrid().box(-2, 0, 0, 2, 0, 3, green))
      return {
        torso: t,
        head: h,
        jaw,
        arms: [named(add(t, [3.4, 4.4, 0.2], arm(1)), 'vine-arms'), add(t, [-3.4, 4.4, 0.2], arm(-1))],
        legs: [add(body, [2.0, 4.5, 0], leg()), add(body, [-2.0, 4.5, 0], leg())],
      }
    },
    {
      voxelSize: size,
      mouth: [0, 0.4, 7.8],
      chest: [0, 9.0, 8.8],
      grip: [0, 3.0, 7.8],
      special: createVoxelBipedProjectile({
        grid: new VoxelGrid().box(-2, -1, -2, 2, 1, 2, '#F472B6').set(0, 0, 3, '#BEF264'),
        size,
        colors: ['#FFFFFF', '#F9A8D4', '#84CC16'],
        joint: 'head',
        origins: [[0, 0.22, 0.5]],
        range: 0.9,
        spin: 5,
      }),
    }
  )
}
