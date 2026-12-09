import { createRoundVoxelRig } from './koromonModel'
import { createVoxelBipedProjectile } from './voxelBipedProjectile'
import { createVoxelBipedRig } from './voxelBipedRig'
import { VoxelGrid } from './voxelBuilder'
import { ellipsoid, named, voxelLine } from './voxelSculpt'

type EnergyColors = readonly [core: string, mid: string, edge: string]

// Motimon desenhado em grade 2x mais fina (voxel 0,0625): corpo alto e
// macio de fantasminha, saia ondulada de protuberâncias na base, bracinhos
// curtos com garrinhas escuras e olhos grandes marrom-escuros, como na
// folha de referência do anime.
export function createMotimonVoxelRig() {
  const pink = '#F6B7CD'
  const pinkLight = '#FBD9E6'
  const pinkMid = '#F09FBE'
  const pinkDark = '#E483A9'
  const claw = '#6E5A64'
  const eyeOutline = '#3E1E2E'
  const eyeDark = '#4A2438'
  const eyeBrown = '#6E3549'
  const pupil = '#160A10'
  const white = '#FFFFFF'
  const mouthDark = '#7E2A44'
  const tongue = '#E85D75'

  // z da superfície frontal do corpo em (x, y), a partir dos elipsoides.
  const frontZ = (x: number, y: number): number => {
    const main = 8.5 * Math.sqrt(Math.max(0, 1 - (x / 8.5) ** 2 - ((y - 12.5) / 10.5) ** 2))
    const lower = 9 * Math.sqrt(Math.max(0, 1 - (x / 9) ** 2 - ((y - 6) / 6) ** 2))
    const belly = 6 + 4 * Math.sqrt(Math.max(0, 1 - (x / 5) ** 2 - ((y - 7) / 4) ** 2))
    return Math.round(Math.max(main, lower, belly))
  }

  const body = ellipsoid(new VoxelGrid(), [0, 12.5, 0], [8.5, 10.5, 8.5], pink)
  ellipsoid(body, [0, 6, 0], [9, 6, 9], pink)
  ellipsoid(body, [0, 7, 6], [5, 4, 4], pink)
  // luz suave no topo/frente e sombra na base
  ellipsoid(body, [0, 18, 1], [5, 4.5, 5], pinkLight)
  ellipsoid(body, [0, 2.2, 0], [8.6, 2.6, 8.6], pinkMid)

  // saia ondulada: protuberâncias ao redor da base (ele "anda" sobre elas)
  for (let i = 0; i < 9; i++) {
    const angle = (i / 9) * Math.PI * 2 + 0.35
    const x = Math.cos(angle) * 7.4
    const z = Math.sin(angle) * 7.2
    ellipsoid(body, [x, 1.1, z], [2.5, 1.9, 2.5], i % 2 ? pinkMid : pink)
  }

  // bracinhos curtos inclinados para baixo/fora, com 3 garrinhas escuras
  for (const side of [-1, 1] as const) {
    voxelLine(body, [side * 7.2, 10.5, 0.5], [side * 11.2, 7.8, 1.6], pink, 2.1)
    ellipsoid(body, [side * 11.4, 7.6, 1.7], [2, 1.8, 2], pink)
    for (const spread of [-1, 0, 1]) {
      voxelLine(
        body,
        [side * 12.4, 7.2, 1.7 + spread * 1.3],
        [side * 13.6, 6.2, 1.7 + spread * 1.7],
        claw,
        0.65,
      )
    }
  }

  // olhos grandes e redondos marrom-escuros, pupila e brilhos
  for (const side of [-1, 1] as const) {
    const cx = side * 3.8
    const rows: Array<[number, number]> = [
      [17, 1],
      [16, 2],
      [15, 2.4],
      [14, 2.4],
      [13, 2],
      [12, 1],
    ]
    for (const [y, half] of rows) {
      for (let dx = -Math.floor(half); dx <= Math.floor(half); dx++) {
        const x = Math.round(cx + dx)
        const edge = Math.abs(dx) >= half - 0.5 || y === 17 || y === 12
        const color = edge ? eyeOutline : y >= 15 ? eyeDark : eyeBrown
        body.set(x, y, frontZ(x, y), color)
      }
    }
    const px = Math.round(cx)
    for (const y of [13, 14, 15]) body.set(px, y, frontZ(px, y), pupil)
    body.set(px - side, 16, frontZ(px - side, 16), white)
    body.set(px + side, 13, frontZ(px + side, 13), white)
  }

  // narizinho saliente entre os olhos e a boca
  ellipsoid(body, [0, 11.8, frontZ(0, 12) - 0.3], [1.2, 0.9, 1], pinkLight)

  // boca aberta e feliz: interior escuro com língua vermelha
  for (let x = -2; x <= 2; x++) {
    body.set(x, 10, frontZ(x, 10), Math.abs(x) <= 1 ? mouthDark : pinkDark)
    body.set(x, 9, frontZ(x, 9), Math.abs(x) <= 1 ? tongue : mouthDark)
  }
  body.set(0, 8, frontZ(0, 8), pinkDark)

  const jaw = new VoxelGrid()
  ellipsoid(jaw, [0, 2, 2.4], [3.4, 1.6, 2.2], pink)
  jaw.box(-2, 3, 1, 2, 3, 3, tongue)

  return createRoundVoxelRig({
    body,
    jaw,
    voxelSize: 0.0625,
    groundLift: -0.03125,
    bubbleColors: ['#FFFFFF', '#FBCFE8', '#F472B6'],
    bubbleTravel: 7.5,
  })
}

// Tentomon desenhado em grade 2x mais fina (voxel 0,0335), fiel à folha
// de referência do anime: carapaça vermelha com manchas cinza e espinho
// no topo, olhos ovais verde-lima, antenas laranja onduladas como raios,
// mandíbulas cinza segmentadas, abdômen bege segmentado e três pares de
// patas vermelhas com garras cinza.
export function createTentomonVoxelRig() {
  const size = 0.0335
  const red = '#DE3A4C'
  const redLight = '#F0566A'
  const redShadow = '#B02A3E'
  const redDark = '#8E2436'
  const gray = '#7E8894'
  const grayLight = '#9AA3AE'
  const grayDark = '#565E68'
  const tan = '#C2A257'
  const tanLight = '#DCC078'
  const tanShadow = '#85682C'
  const lime = '#B9D92E'
  const limeLight = '#D8EE6B'
  const limeShadow = '#8FBF2A'
  const orange = '#F59A1B'
  const yellow = '#FFC21F'
  const ink = '#2B2329'
  const wingPale = '#C9CFDA'

  // corpo/abdômen bege segmentado, visível na frente abaixo da cabeça
  const body = ellipsoid(new VoxelGrid(), [0, 9, 0], [7.8, 9.5, 6.8], tan)
  ellipsoid(body, [0, 12, 2.6], [6.9, 6.4, 5], tanLight)
  for (const y of [3.5, 7, 10.5, 14]) {
    ellipsoid(body, [0, y, 4.6], [6.5 - Math.abs(y - 9) * 0.22, 0.85, 3.2], tanShadow)
  }
  voxelLine(body, [0, 1, 6.8], [0, 15, 7.4], tanShadow, 0.55)

  // carapaça: cúpula vermelha atrás/acima, manchas cinza e espinhos
  const carapace = ellipsoid(new VoxelGrid(), [0, 14, -5], [13, 14, 9], red)
  ellipsoid(carapace, [0, 19, -4], [10.5, 9.5, 7.6], redLight)
  ellipsoid(carapace, [0, 4.5, -5.5], [11.5, 5, 8], redShadow)
  // costura central nas costas
  for (let y = 3; y <= 25; y++) {
    const t = (y - 14) / 14
    const z = Math.round(-5 - 9 * Math.sqrt(Math.max(0, 1 - t * t)))
    carapace.set(0, y, z, redDark)
  }
  for (const side of [-1, 1]) {
    // três manchas cinza redondas de cada lado
    ellipsoid(carapace, [side * 9.2, 20, -6], [2.6, 3.4, 3.4], gray)
    ellipsoid(carapace, [side * 10.4, 12.5, -7.5], [2.6, 3.6, 3.6], gray)
    ellipsoid(carapace, [side * 8.8, 5.5, -9], [2.4, 3, 3.2], gray)
    ellipsoid(carapace, [side * 10.2, 21, -5.4], [1.4, 1.8, 1.8], grayLight)
    // espinhos cinza nos cantos frontais superiores
    voxelLine(carapace, [side * 9.5, 23.5, -2], [side * 10.6, 26.6, -2.8], gray, 1.35)
    voxelLine(carapace, [side * 10.6, 26.6, -2.8], [side * 10.9, 27.8, -3.2], grayDark, 0.8)
  }
  // espinho cônico cinza no topo central
  voxelLine(carapace, [0, 26.8, -5], [0, 30, -5.5], gray, 2)
  voxelLine(carapace, [0, 30, -5.5], [0, 31.8, -5.8], grayDark, 0.95)

  // cabeça vermelha com olhos ovais verde-lima enormes
  const head = ellipsoid(new VoxelGrid(), [0, 2, 2], [10.5, 8.5, 8], red)
  ellipsoid(head, [0, 5.5, 3.5], [8.6, 5.4, 6.4], redLight)
  ellipsoid(head, [0, -4.5, 3], [8.8, 3.6, 6.6], redShadow)
  for (const side of [-1, 1]) {
    ellipsoid(head, [side * 5.6, 2.6, 7.6], [3.9, 5.4, 3.4], limeShadow)
    ellipsoid(head, [side * 5.6, 3, 8.6], [3.5, 5, 2.8], lime)
    ellipsoid(head, [side * 4.9, 5.6, 10.2], [1.7, 2.2, 1.2], limeLight)
    head.set(side * 4, 7, 10.6, '#F4FAD0').set(side * 5, 7.6, 10.2, '#F4FAD0')
    // mandíbulas cinza segmentadas abaixo dos olhos
    for (let i = 0; i < 3; i++) {
      voxelLine(
        head,
        [side * (2.6 + i * 0.5), -3.4 - i * 1.7, 8.6 - i * 0.4],
        [side * (6.4 - i * 0.4), -3.8 - i * 1.7, 8.2 - i * 0.4],
        i % 2 ? grayDark : gray,
        1.05,
      )
    }
  }
  // marquinhas pretas entre os olhos
  for (const side of [-1, 1]) {
    head.box(side > 0 ? 1 : -2, 1, 10, side > 0 ? 2 : -1, 1, 10, ink)
    head.box(side > 0 ? 1 : -2, -1, 10, side > 0 ? 2 : -1, -1, 10, ink)
  }
  const jaw = ellipsoid(new VoxelGrid(), [0, 0, 1.5], [3.4, 1.5, 3.4], tan)
    .set(0, 0, 4, tanShadow)

  // antenas laranja onduladas como raios
  const antenna = (side: number) => {
    const grid = new VoxelGrid()
    const points: Array<[number, number, number]> = [
      [0, 0, 0],
      [side * 1.6, 4.5, -0.4],
      [side * 4.6, 7.5, -0.8],
      [side * 3.4, 11.5, -1.2],
      [side * 6.4, 15, -1.6],
      [side * 10.5, 17.5, -2],
      [side * 13.5, 20.5, -2.4],
    ]
    for (let i = 0; i < points.length - 1; i++) {
      voxelLine(grid, points[i], points[i + 1], i >= 4 ? yellow : orange, 0.82 - i * 0.07)
    }
    return grid
  }
  // patas dianteiras: segmento vermelho longo e uma garra cinza grande
  const foreleg = (side: number) => {
    const grid = voxelLine(new VoxelGrid(), [0, 0, 0], [side * 5.5, -2.5, 2.5], red, 2.7)
    ellipsoid(grid, [side * 6, -3, 3], [3, 2.8, 3], redLight)
    voxelLine(grid, [side * 6, -3, 3], [side * 9, -8, 5], red, 2.9)
    voxelLine(grid, [side * 9, -8, 5], [side * 10.4, -11, 6], gray, 2.1)
    voxelLine(grid, [side * 10.4, -11, 6], [side * 11.2, -14, 6.6], grayDark, 1.15)
    return grid
  }
  // patas do meio: bracinhos curtos com mãozinha de dedos cinza
  const middleLeg = (side: number) => {
    const grid = voxelLine(new VoxelGrid(), [0, 0, 0], [side * 4.5, -3.5, 2.5], red, 2.3)
    ellipsoid(grid, [side * 5.2, -4.2, 3.2], [2.7, 2.4, 2.7], redLight)
    for (const finger of [-1.8, -0.6, 0.6, 1.8]) {
      voxelLine(
        grid,
        [side * 5.2 + finger, -5.8, 4.6],
        [side * 5.6 + finger * 1.25, -9, 5.8],
        gray,
        0.85,
      )
      grid.set(Math.round(side * 5.6 + finger * 1.25), -10, 6, grayDark)
    }
    return grid
  }
  // patas traseiras: perna vermelha e pé com quatro dedos cinza
  const hindleg = (side: number) => {
    const grid = voxelLine(new VoxelGrid(), [0, 0, 0], [side * 2.5, -5, 1], red, 3.1)
    voxelLine(grid, [side * 2.5, -5, 1], [side * 3.2, -9.5, 2], redShadow, 2.8)
    ellipsoid(grid, [side * 3.4, -10.4, 2.6], [3.4, 1.8, 3.6], red)
    for (const toe of [-2.6, -0.9, 0.9, 2.6]) {
      voxelLine(grid, [side * 3.4 + toe, -11.4, 4.6], [side * 3.8 + toe * 1.4, -12, 7.8], gray, 0.9)
      grid.set(Math.round(side * 3.8 + toe * 1.45), -12, 9, grayDark)
    }
    voxelLine(grid, [side * 1, -11.2, 0.5], [side * 0.2, -11.6, -2.6], gray, 0.85)
    return grid
  }
  // asas translúcidas recolhidas sob a carapaça, só espiando atrás
  const wing = (side: number) => {
    const grid = new VoxelGrid()
    for (let i = 0; i <= 6; i++) {
      const chord = Math.round(3.2 * Math.sin((i / 6) * Math.PI * 0.92))
      grid.box(side * i * 0.55, -i * 0.85 - chord, -i, side * i * 0.55, -i * 0.85, -i, wingPale)
      grid.set(side * i * 0.55, -i * 0.85, -i, grayLight)
    }
    return grid
  }

  return createVoxelBipedRig(
    (root, add) => {
      const torso = add(root, [0, 12, 0], body)
      const h = add(torso, [0, 15, 3], head)
      named(add(torso, [0, 0, 0], carapace), 'spotted-carapace')
      for (const side of [-1, 1]) {
        add(h, [side * 3.5, 8.5, 5], antenna(side))
        named(add(torso, [side * 8.6, 15, 3.5], foreleg(side)), 'hooked-foreleg')
      }
      return {
        torso,
        head: h,
        jaw: add(h, [0, -6.5, 6], jaw),
        arms: [
          named(add(torso, [9.2, 7.5, 2.5], middleLeg(1)), 'middle-hand'),
          named(add(torso, [-9.2, 7.5, 2.5], middleLeg(-1)), 'middle-hand'),
        ],
        legs: [
          named(add(root, [5.2, 12.5, 0], hindleg(1)), 'clawed-hindleg'),
          named(add(root, [-5.2, 12.5, 0], hindleg(-1)), 'clawed-hindleg'),
        ],
        wings: [
          add(torso, [8.5, 15, -9], wing(1)),
          add(torso, [-8.5, 15, -9], wing(-1)),
        ],
      }
    },
    {
      voxelSize: size,
      propScale: 2,
      mouth: [0, -4, 13],
      chest: [0, 10, 9],
      grip: [0, 1, 9],
      special: insectSpecial(size * 2, ['#FEF08A', '#38BDF8', '#2563EB'], 4),
    }
  )
}

function insectSpecial(size: number, energy: EnergyColors, spin: number) {
  return createVoxelBipedProjectile({
    grid: new VoxelGrid()
      .box(-2, -2, -2, 2, 2, 2, energy[1])
      .box(-3, 0, 0, 3, 0, 0, energy[0])
      .box(0, -3, 0, 0, 3, 0, energy[0])
      .set(0, 0, 3, energy[2]),
    size,
    colors: energy,
    joint: 'torso',
    origins: [[0, 0.48, 0.56]],
    range: 0.92,
    spin,
  })
}


// Kabuterimon desenhado em grade 2x mais fina (voxel 0,03), fiel à
// referência composta oficial (arte do Reference Book + modelos DSR,
// Encounters, Survive, New Century e Source Code): capacete metálico
// escuro com chifre único enorme e curvo, boca vermelha enorme com
// presas e língua, corpo azul royal esguio com abdômen segmentado
// escuro, quatro braços finos com garras longas, pernas digitígradas
// com pés enormes de três dedos e quatro asas creme de borda azul.
export function createKabuterimonVoxelRig() {
  const size = 0.03
  const blue = '#3346B4'
  const blueLight = '#5A6EDC'
  const blueShadow = '#27398C'
  const blueDark = '#141F52'
  const helmet = '#4A5058'
  const helmetLight = '#707882'
  const helmetDark = '#22262D'
  const segment = '#3D434D'
  const segmentLight = '#454C57'
  const mouthRed = '#C1273D'
  const mouthDark = '#7E1626'
  const tongue = '#E85D8A'
  const fang = '#F5EFE0'
  const eyeRed = '#E8382A'
  const wingCream = '#F2E3BC'
  const wingPale = '#FAF0D4'
  const wingVein = '#DCC79C'

  // tronco esguio: peito azul, cintura segmentada escura, quadril azul
  const torsoGrid = ellipsoid(new VoxelGrid(), [0, 19, 0], [8.6, 6.4, 6.2], blue)
  ellipsoid(torsoGrid, [0, 21.5, 1.6], [7.4, 4.6, 5], blueLight)
  ellipsoid(torsoGrid, [0, 3.5, 0], [7.2, 5, 5.6], blue)
  ellipsoid(torsoGrid, [0, 1, 1.2], [5.6, 3.4, 4.4], blueShadow)
  // abdômen segmentado escuro na frente da cintura
  for (let i = 0; i < 4; i++) {
    const y = 7.5 + i * 2.9
    ellipsoid(torsoGrid, [0, y, 2.2], [5.4 - Math.abs(i - 1.5) * 0.5, 1.7, 3.6], i % 2 ? segment : segmentLight)
  }
  voxelLine(torsoGrid, [0, 6, 5.6], [0, 17, 6], helmetDark, 0.5)
  // placas do peito com sulco central
  for (const side of [-1, 1]) {
    ellipsoid(torsoGrid, [side * 3.9, 19.5, 4.6], [3.9, 4.4, 2.6], blueLight)
    ellipsoid(torsoGrid, [side * 9.4, 22, 0.4], [3.4, 3.8, 3.8], blue)
    ellipsoid(torsoGrid, [side * 9.8, 23.6, 1.2], [2.5, 2.4, 2.8], blueLight)
  }
  voxelLine(torsoGrid, [0, 15.5, 6.4], [0, 23, 6], blueDark, 0.6)
  // carapaça das costas segmentada
  ellipsoid(torsoGrid, [0, 14, -4.6], [7.8, 10.5, 3.8], blueShadow)
  for (const y of [7, 11, 15, 19]) {
    voxelLine(torsoGrid, [-6.4, y, -7.2], [6.4, y, -7.2], blueDark, 0.75)
  }
  voxelLine(torsoGrid, [0, 4.5, -7.8], [0, 23.5, -7], blueDark, 0.8)
  // ferrão cinza apontando para baixo entre as pernas
  voxelLine(torsoGrid, [0, 0.5, 2.6], [0, -4.5, 3.4], helmetLight, 1.15)
  voxelLine(torsoGrid, [0, -4.5, 3.4], [0, -7, 3.8], helmet, 0.6)

  // cabeça: capacete metálico escuro sobre boca vermelha enorme
  const head = ellipsoid(new VoxelGrid(), [0, 4.5, -0.8], [8.6, 7, 8], helmet)
  ellipsoid(head, [0, 7.8, 0.6], [7, 4.2, 6.2], helmetLight)
  ellipsoid(head, [0, 1.2, -3.4], [7, 4.6, 4.6], helmetDark)
  // crista traseira do capacete e espinho pequeno atrás do chifre
  voxelLine(head, [0, 8.5, -4.5], [0, 12.5, -6.5], helmet, 1.5)
  voxelLine(head, [0, 12.5, -6.5], [0, 14.5, -7.4], helmetDark, 0.75)
  for (const side of [-1, 1]) {
    // respiradouros laterais do capacete
    for (let i = 0; i < 3; i++) {
      head.box(side * 7.2, 5.6 - i * 1.9, 1.6, side * 7.2, 6.4 - i * 1.9, 4.6, helmetDark)
    }
    // espinhos das bochechas
    voxelLine(head, [side * 6.8, 0.5, 2.5], [side * 9.2, -0.6, 3.4], helmet, 1.05)
    // olhos vermelhos brilhantes sob a borda do capacete
    ellipsoid(head, [side * 5.2, 2.7, 6.1], [1.25, 1.5, 1.2], eyeRed)
    head.set(side * 4.9, 3.4, 7.1, '#FFB199')
  }
  // boca aberta: interior vermelho, língua rosa e presas
  ellipsoid(head, [0, -0.8, 4.8], [5.9, 4.6, 3.8], mouthDark)
  ellipsoid(head, [0, -0.2, 6.4], [5, 3.7, 2.8], mouthRed)
  ellipsoid(head, [0, -2.6, 6.6], [2.5, 1.5, 2.2], tongue)
  for (const side of [-1, 1]) {
    voxelLine(head, [side * 4.4, 1.8, 7.8], [side * 4.6, -0.6, 8.4], fang, 0.58)
    voxelLine(head, [side * 1.9, 2.2, 8.2], [side * 2, 0.8, 8.6], fang, 0.45)
  }
  const jaw = ellipsoid(new VoxelGrid(), [0, 0, 1.6], [4.2, 1.7, 3.8], helmetDark)
  ellipsoid(jaw, [0, 0.9, 3.4], [2.4, 1.1, 2.2], tongue)
  for (const side of [-1, 1]) {
    voxelLine(jaw, [side * 3.6, 0.8, 4.6], [side * 3.8, 2.8, 5.2], fang, 0.55)
    voxelLine(jaw, [side * 1.6, 0.9, 5.2], [side * 1.7, 2.4, 5.6], fang, 0.42)
  }

  // chifre único enorme, curvo para cima e para a frente, com nervuras
  const horn = new VoxelGrid()
  const hornPath: Array<[number, number, number, number]> = [
    [0, 6.5, 4.2, 3.5],
    [0, 10.5, 6.4, 3],
    [0, 14.5, 8.2, 2.45],
    [0, 18.5, 9.6, 1.9],
    [0, 22, 10, 1.25],
    [0, 25, 10.2, 0.8],
    [0, 27.2, 10, 0.42],
  ]
  for (let i = 0; i < hornPath.length - 1; i++) {
    const [x0, y0, z0, r0] = hornPath[i]
    voxelLine(horn, [x0, y0, z0], hornPath[i + 1].slice(0, 3) as [number, number, number], i % 2 ? helmet : helmetLight, r0)
  }

  // braços finos e longos com mãos de garras compridas
  const arm = (side: number, upper: boolean) => {
    const grid = new VoxelGrid()
    const elbow: [number, number, number] = upper ? [side * 12, -7, 2.5] : [side * 11, -8.5, 3.5]
    const wrist: [number, number, number] = upper ? [side * 19, -15, 6] : [side * 17.5, -17, 7]
    ellipsoid(grid, [0, 0, 0], [3.1, 3.3, 3.3], blue)
    voxelLine(grid, [0, 0, 0], elbow, blue, 1.85)
    ellipsoid(grid, elbow, [2.5, 2.5, 2.5], blueShadow)
    voxelLine(grid, elbow, wrist, blue, 1.55)
    ellipsoid(grid, wrist, [2.7, 2.2, 3], blueShadow)
    // quatro dedos-garra longos e curvos
    for (const spread of [-2.6, -0.9, 0.9, 2.6]) {
      const base: [number, number, number] = [wrist[0] + spread, wrist[1] - 1.4, wrist[2] + 2.2]
      const mid: [number, number, number] = [wrist[0] + spread * 1.5 + side * 1.2, wrist[1] - 5.5, wrist[2] + 5]
      const tip: [number, number, number] = [wrist[0] + spread * 1.45 + side * 1.2, wrist[1] - 9, wrist[2] + 6.8]
      voxelLine(grid, base, mid, blueShadow, 0.95)
      voxelLine(grid, mid, tip, '#707A8C', 0.58)
    }
    // garra do polegar para dentro
    voxelLine(
      grid,
      [wrist[0] - side * 2.4, wrist[1] - 0.8, wrist[2] + 1.6],
      [wrist[0] - side * 5.4, wrist[1] - 4.6, wrist[2] + 4.6],
      helmetDark,
      0.66,
    )
    return grid
  }

  // pernas digitígradas musculosas com pés enormes de três dedos
  const leg = (side: number) => {
    const grid = new VoxelGrid()
    const knee: [number, number, number] = [side * 3.8, -15, 4.2]
    const ankle: [number, number, number] = [side * 1, -27.5, -0.6]
    ellipsoid(grid, [0, -2.5, 0], [4.4, 6.4, 4.8], blue)
    voxelLine(grid, [0, -3, 0.6], knee, blue, 3.3)
    // mancha segmentada escura na frente da coxa
    ellipsoid(grid, [side * 1.4, -8.5, 4.3], [2.3, 4.4, 1.5], segment)
    for (const y of [-12, -9.4, -6.8]) {
      voxelLine(grid, [side * 1.4 - 2.2, y, 5.6], [side * 1.4 + 2.2, y, 5.6], helmetDark, 0.5)
    }
    ellipsoid(grid, knee, [3.2, 3, 3.4], blueShadow)
    voxelLine(grid, knee, ankle, blue, 2.35)
    ellipsoid(grid, [side * 2.2, -21.5, 2.8], [1.9, 4.2, 1.5], segment)
    ellipsoid(grid, ankle, [2.9, 2.2, 3.2], blueShadow)
    // três dedos longos para a frente e um esporão atrás
    for (const toe of [-3.4, 0, 3.4]) {
      const base: [number, number, number] = [ankle[0] + toe, -29.2, 2.6]
      const mid: [number, number, number] = [ankle[0] + toe * 1.45, -29.8, 8.6]
      const tip: [number, number, number] = [ankle[0] + toe * 1.7, -29.6, 13.6 - Math.abs(toe) * 0.7]
      voxelLine(grid, base, mid, blue, 1.55)
      voxelLine(grid, mid, tip, blueShadow, 1.02)
      grid.set(Math.round(tip[0]), -29.4, Math.round(tip[2] + 1.4), helmetDark)
    }
    voxelLine(grid, [ankle[0], -29, -1.6], [ankle[0] - side * 0.8, -29.6, -6.4], blueShadow, 1.15)
    return grid
  }

  // quatro asas creme translúcidas de borda azul, em dois pares
  const wingPair = (side: number) => {
    const grid = new VoxelGrid()
    const membrane = (originY: number, span: number, rise: number, chord: number) => {
      for (let x = 0; x <= span; x++) {
        const ratio = x / span
        const top = originY + Math.round(rise * Math.sin(ratio * Math.PI * 0.62))
        const depth = Math.round(chord * Math.sin((0.16 + 0.84 * ratio) * Math.PI))
        const z = -Math.floor(x * 0.42)
        grid.box(side * x, top - depth, z, side * x, top, z, ratio > 0.55 ? wingPale : wingCream)
        // borda dianteira azul
        grid.set(side * x, top, z, blue)
        if (x % 2 === 0) grid.set(side * x, top + 1, z, blueLight)
        if (x % 6 === 0 && x > 0) {
          voxelLine(grid, [side * x, top - 2, z + 1], [side * (x - 3), top - depth + 1, z + 1], wingVein, 0.32)
        }
      }
    }
    membrane(2, 31, 17, 13)
    membrane(-6, 23, -3, 9)
    ellipsoid(grid, [0, 0, 0], [3, 4.4, 3], blueShadow)
    return grid
  }

  return createVoxelBipedRig(
    (root, add) => {
      const torso = add(root, [0, 30, 0], torsoGrid)
      const h = add(torso, [0, 25.5, 1.4], head)
      named(add(h, [0, 0, 0], horn), 'forked-horn')
      for (const side of [-1, 1]) {
        named(add(torso, [side * 8.2, 13.5, 1.2], arm(side, false)), 'middle-claw')
      }
      return {
        torso,
        head: h,
        jaw: add(h, [0, -4.6, 3.2], jaw),
        arms: [
          named(add(torso, [9.6, 21, 1], arm(1, true)), 'upper-claw'),
          named(add(torso, [-9.6, 21, 1], arm(-1, true)), 'upper-claw'),
        ],
        legs: [add(root, [6.4, 31.5, 0], leg(1)), add(root, [-6.4, 31.5, 0], leg(-1))],
        wings: [
          add(torso, [6.4, 21.5, -5.4], wingPair(1)),
          add(torso, [-6.4, 21.5, -5.4], wingPair(-1)),
        ],
      }
    },
    {
      voxelSize: size,
      propScale: 2.3,
      mouth: [0, -1.5, 10.5],
      chest: [0, 48, 8.5],
      grip: [0, 5, 13],
      special: insectSpecial(size * 2.3, ['#F0F9FF', '#38BDF8', '#1D4ED8'], 2.5),
    },
  )
}
// MegaKabuterimon (vermelho) desenhado em grade 2x mais fina (voxel
// 0,03), fiel à referência composta oficial (arte do Reference Book +
// modelos DSR, Encounters, New Century e Adventure PSP): chifre
// vermelho gigante em garfo/tridente, cabeça vermelha de focinho
// alongado com boca enorme de presas e língua, peito musculoso rosado,
// abdômen de costelas brancas com placa pélvica em V, carapaça vermelha
// em cúpula com domo ciano no topo, quatro braços vermelhos segmentados
// com garras azul-escuras enormes e pés azuis grandes de três dedos.
export function createMegaKabuterimonVoxelRig() {
  const size = 0.027
  const red = '#C1272D'
  const redLight = '#E0443A'
  const redShadow = '#8E1B26'
  const redDark = '#5E1220'
  const muscle = '#D96A72'
  const muscleLight = '#E88A90'
  const muscleShadow = '#B44A56'
  const bone = '#F2EAD8'
  const boneShadow = '#C4B393'
  const clawBlue = '#27356E'
  const clawBlueLight = '#3D519E'
  const clawDark = '#141D42'
  const cyan = '#57D6E8'
  const cyanLight = '#B2F2FA'
  const mouthDark = '#6E1220'
  const tongue = '#D95F7E'
  const fang = '#FFF6E0'
  const ink = '#2A0E14'
  const wingCream = '#EFE3C2'

  // tronco: peito musculoso rosado, costelas brancas e placa em V
  const torsoGrid = ellipsoid(new VoxelGrid(), [0, 20, 0], [9.6, 7, 6.6], muscle)
  ellipsoid(torsoGrid, [0, 22.5, 2], [8.2, 5.2, 5.2], muscleLight)
  for (const side of [-1, 1]) {
    ellipsoid(torsoGrid, [side * 4.6, 20.5, 4.8], [4.4, 4.8, 2.8], muscleLight)
    ellipsoid(torsoGrid, [side * 10.4, 23, 0.6], [3.8, 4.4, 4.2], muscle)
    ellipsoid(torsoGrid, [side * 10.8, 24.8, 1.4], [2.8, 2.6, 3], muscleLight)
  }
  voxelLine(torsoGrid, [0, 16.5, 6.8], [0, 24.5, 6.4], muscleShadow, 0.6)
  // abdômen de costelas brancas segmentadas
  for (let i = 0; i < 4; i++) {
    const y = 8 + i * 2.8
    ellipsoid(torsoGrid, [0, y, 1.8], [6.2 - Math.abs(i - 1.5) * 0.45, 1.65, 4.2], i % 2 ? boneShadow : bone)
    voxelLine(torsoGrid, [-5.6, y - 1.35, 5.2], [5.6, y - 1.35, 5.2], redDark, 0.5)
  }
  voxelLine(torsoGrid, [0, 6.5, 6], [0, 17, 6.6], boneShadow, 0.55)
  // quadril vermelho e placa pélvica branca em V
  ellipsoid(torsoGrid, [0, 2.5, 0], [7.6, 4.6, 5.8], red)
  ellipsoid(torsoGrid, [0, 0.5, 1.4], [5.8, 3.2, 4.6], redShadow)
  for (const side of [-1, 1]) {
    voxelLine(torsoGrid, [side * 5.6, 5.2, 5], [0, -0.6, 6.2], bone, 1.5)
    voxelLine(torsoGrid, [side * 5.6, 5.2, 5], [side * 2.8, 2.2, 6], bone, 1.1)
  }
  torsoGrid.set(0, -1.6, 6.2, bone)
  // carapaça em cúpula nas costas, até a metade das coxas
  ellipsoid(torsoGrid, [0, 13, -7.5], [14.2, 20, 8.6], redShadow)
  ellipsoid(torsoGrid, [0, 17, -8.6], [11.6, 15.5, 7], red)
  ellipsoid(torsoGrid, [0, 23, -8], [9, 9.5, 6.4], redLight)
  voxelLine(torsoGrid, [0, -5, -14.6], [0, 26, -14.2], redDark, 0.85)
  for (const side of [-1, 1]) {
    voxelLine(torsoGrid, [side * 6.5, -3, -13.6], [side * 7.5, 22, -13], redDark, 0.6)
    voxelLine(torsoGrid, [side * 11.8, 0, -10.5], [side * 12, 18, -10], redDark, 0.6)
  }
  // domo ciano no topo da carapaça, atrás da cabeça
  ellipsoid(torsoGrid, [0, 32.5, -5], [7.4, 4.8, 7.2], cyan)
  ellipsoid(torsoGrid, [-1.8, 35, -3.2], [3.8, 2.4, 4], cyanLight)

  // cabeça vermelha de focinho alongado, boca enorme e presas
  const head = ellipsoid(new VoxelGrid(), [0, 4, -1], [8.8, 7.2, 8.4], red)
  ellipsoid(head, [0, 7, 0.4], [6.2, 3.8, 6], redLight)
  ellipsoid(head, [0, 0.6, 6], [6, 4.8, 7], red)
  ellipsoid(head, [0, 2.6, 7.6], [4, 3, 4.4], redLight)
  // espinho pequeno no topo traseiro da cabeça
  voxelLine(head, [0, 8.6, -3.4], [0, 13.4, -6.4], red, 1.35)
  voxelLine(head, [0, 13.4, -6.4], [0, 15.2, -7.6], redShadow, 0.7)
  for (const side of [-1, 1]) {
    // respiradouros laterais da cabeça
    for (let i = 0; i < 3; i++) {
      head.box(side * 6.9, 5.8 - i * 2, 1.8, side * 6.9, 6.5 - i * 2, 5.2, redDark)
    }
    // crista sobre os olhos e olhos escuros com brilho vermelho
    voxelLine(head, [side * 3.4, 6.2, 6.4], [side * 6.6, 5.2, 4.6], redShadow, 1.1)
    ellipsoid(head, [side * 5.4, 3.4, 6.2], [1.35, 1.6, 1.3], ink)
    head.set(side * 5.1, 4.2, 7.3, '#E8382A')
    // bochechas musculosas
    ellipsoid(head, [side * 6.4, -0.6, 2.6], [2.6, 3.6, 3.6], muscle)
  }
  // boca aberta: interior escuro, língua e presas superiores
  ellipsoid(head, [0, -3, 7.4], [5.7, 4.2, 4.4], mouthDark)
  ellipsoid(head, [0, -4.6, 8.6], [2.5, 1.9, 3.4], tongue)
  for (const side of [-1, 1]) {
    voxelLine(head, [side * 3.9, -0.4, 9.4], [side * 4.1, -3.6, 10], fang, 0.62)
    voxelLine(head, [side * 1.7, -0.2, 10], [side * 1.8, -2.4, 10.4], fang, 0.48)
  }
  const jaw = ellipsoid(new VoxelGrid(), [0, 0, 2.4], [4, 1.8, 4.6], redShadow)
  ellipsoid(jaw, [0, 1, 4.6], [2.2, 1.2, 3], tongue)
  for (const side of [-1, 1]) {
    voxelLine(jaw, [side * 3.3, 0.9, 6], [side * 3.5, 3.6, 6.6], fang, 0.58)
    voxelLine(jaw, [side * 1.4, 1, 6.8], [side * 1.5, 3, 7.2], fang, 0.44)
  }

  // chifre gigante em garfo: haste longa e duas pontas com farpas
  const horn = new VoxelGrid()
  const stem: Array<[number, number, number, number]> = [
    [0, 4.5, 7.5, 3.3],
    [0, 8.5, 10.6, 2.8],
    [0, 12.5, 12.6, 2.35],
    [0, 16.5, 13.6, 2],
    [0, 19.5, 14, 1.85],
  ]
  for (let i = 0; i < stem.length - 1; i++) {
    voxelLine(horn, stem[i].slice(0, 3) as [number, number, number], stem[i + 1].slice(0, 3) as [number, number, number], i % 2 ? red : redLight, stem[i][3])
  }
  for (const side of [-1, 1]) {
    const prong: Array<[number, number, number, number]> = [
      [0, 19.5, 14, 2],
      [side * 5.6, 23, 14.2, 1.8],
      [side * 9.4, 27.5, 14.2, 1.45],
      [side * 11.2, 32.5, 14, 1],
      [side * 11.8, 36.5, 13.8, 0.5],
    ]
    for (let i = 0; i < prong.length - 1; i++) {
      voxelLine(horn, prong[i].slice(0, 3) as [number, number, number], prong[i + 1].slice(0, 3) as [number, number, number], i % 2 ? red : redLight, prong[i][3])
    }
    // farpas internas do garfo
    voxelLine(horn, [side * 6.8, 24.8, 14.2], [side * 4.4, 28.2, 14.2], red, 0.85)
    voxelLine(horn, [side * 9.8, 29.5, 14.2], [side * 7.6, 32.4, 14.2], red, 0.72)
  }
  // espinho central pequeno entre as pontas
  voxelLine(horn, [0, 19.5, 14], [0, 25, 14.1], red, 1.1)
  voxelLine(horn, [0, 25, 14.1], [0, 27.8, 14.1], redLight, 0.6)

  // braços vermelhos segmentados com garras azul-escuras enormes
  const arm = (side: number, upper: boolean) => {
    const grid = new VoxelGrid()
    const elbow: [number, number, number] = upper ? [side * 11, -8, 2.5] : [side * 10.5, -8.5, 3.5]
    const wrist: [number, number, number] = upper ? [side * 18, -17, 6.5] : [side * 16.5, -16.5, 7.5]
    ellipsoid(grid, [0, 0, 0], [3.6, 3.8, 3.8], muscle)
    // segmentos alternados do braço
    const segments = 4
    for (let i = 0; i < segments; i++) {
      const t0 = i / segments
      const t1 = (i + 1) / segments
      const a: [number, number, number] = [elbow[0] * t0, elbow[1] * t0, elbow[2] * t0]
      const b: [number, number, number] = [elbow[0] * t1, elbow[1] * t1, elbow[2] * t1]
      voxelLine(grid, a, b, i % 2 ? redShadow : red, 2.85 - i * 0.2)
      const c: [number, number, number] = [
        elbow[0] + (wrist[0] - elbow[0]) * t0,
        elbow[1] + (wrist[1] - elbow[1]) * t0,
        elbow[2] + (wrist[2] - elbow[2]) * t0,
      ]
      const d: [number, number, number] = [
        elbow[0] + (wrist[0] - elbow[0]) * t1,
        elbow[1] + (wrist[1] - elbow[1]) * t1,
        elbow[2] + (wrist[2] - elbow[2]) * t1,
      ]
      voxelLine(grid, c, d, i % 2 ? red : redShadow, 2.5 - i * 0.18)
    }
    ellipsoid(grid, elbow, [2.9, 2.9, 2.9], redShadow)
    ellipsoid(grid, wrist, [4, 3.2, 4.2], clawBlue)
    ellipsoid(grid, [wrist[0], wrist[1] + 1.6, wrist[2] + 0.6], [2.7, 1.8, 2.8], clawBlueLight)
    // quatro dedos-garra azuis longos e curvos
    for (const spread of [-3.9, -1.3, 1.3, 3.9]) {
      const base: [number, number, number] = [wrist[0] + spread, wrist[1] - 1.8, wrist[2] + 2.6]
      const mid: [number, number, number] = [wrist[0] + spread * 1.55 + side * 1.4, wrist[1] - 6.8, wrist[2] + 6]
      const tip: [number, number, number] = [wrist[0] + spread * 1.6 + side * 1.4, wrist[1] - 13, wrist[2] + 9]
      voxelLine(grid, base, mid, clawBlue, 1.42)
      voxelLine(grid, mid, tip, clawDark, 0.88)
    }
    // garra do polegar para dentro
    voxelLine(
      grid,
      [wrist[0] - side * 3, wrist[1] - 1, wrist[2] + 1.8],
      [wrist[0] - side * 6.8, wrist[1] - 5.8, wrist[2] + 5.6],
      clawDark,
      0.82,
    )
    return grid
  }

  // pernas vermelhas segmentadas com pés azuis enormes
  const leg = (side: number) => {
    const grid = new VoxelGrid()
    const knee: [number, number, number] = [side * 4, -15.5, 4.4]
    const ankle: [number, number, number] = [side * 1.2, -28, -0.4]
    ellipsoid(grid, [0, -2.5, 0], [5, 7, 5.4], red)
    ellipsoid(grid, [side * 1, -6, 2.6], [3.8, 5, 3.4], redLight)
    voxelLine(grid, [0, -3, 0.6], knee, red, 4.3)
    for (const t of [0.32, 0.58, 0.84]) {
      ellipsoid(
        grid,
        [knee[0] * t, -3 + (knee[1] + 3) * t, 0.6 + (knee[2] - 0.6) * t],
        [3.55 - t * 0.5, 1.1, 3.55 - t * 0.5],
        redShadow,
      )
    }
    ellipsoid(grid, knee, [3.6, 3.4, 3.8], redShadow)
    voxelLine(grid, knee, ankle, red, 3.2)
    for (const t of [0.3, 0.55, 0.8]) {
      ellipsoid(
        grid,
        [knee[0] + (ankle[0] - knee[0]) * t, knee[1] + (ankle[1] - knee[1]) * t, knee[2] + (ankle[2] - knee[2]) * t],
        [2.65 - t * 0.4, 1, 2.65 - t * 0.4],
        redShadow,
      )
    }
    ellipsoid(grid, ankle, [3.4, 2.6, 3.8], clawBlue)
    // três dedos azuis longos para a frente e um esporão atrás
    for (const toe of [-4.7, 0, 4.7]) {
      const base: [number, number, number] = [ankle[0] + toe, -29.8, 3]
      const mid: [number, number, number] = [ankle[0] + toe * 1.5, -30.6, 9.6]
      const tip: [number, number, number] = [ankle[0] + toe * 1.8, -30.3, 16.6 - Math.abs(toe) * 0.8]
      voxelLine(grid, base, mid, clawBlue, 2.2)
      voxelLine(grid, mid, tip, clawDark, 1.45)
    }
    voxelLine(grid, [ankle[0], -29.6, -2], [ankle[0] - side * 1, -30.2, -7.6], clawDark, 1.35)
    return grid
  }

  // pontas de asa creme recolhidas sob a carapaça, espiando atrás
  const wingTip = (side: number) => {
    const grid = new VoxelGrid()
    for (let i = 0; i <= 7; i++) {
      const chord = Math.round(3.6 * Math.sin((i / 7) * Math.PI * 0.9))
      grid.box(side * i * 0.5, -i * 1.15 - chord, -i * 0.8, side * i * 0.5, -i * 1.15, -i * 0.8, wingCream)
      grid.set(side * i * 0.5, -i * 1.15, -i * 0.8, redShadow)
    }
    return grid
  }

  return createVoxelBipedRig(
    (root, add) => {
      const torso = add(root, [0, 33, 0], torsoGrid)
      const h = add(torso, [0, 28, 3.2], head)
      named(add(h, [0, 0, 0], horn), 'heavy-horn')
      for (const side of [-1, 1]) {
        named(add(torso, [side * 9.4, 13.5, 1.6], arm(side, false)), 'middle-claw')
      }
      return {
        torso,
        head: h,
        jaw: add(h, [0, -6.2, 3.8], jaw),
        arms: [
          named(add(torso, [10.8, 22.5, 1.4], arm(1, true)), 'upper-claw'),
          named(add(torso, [-10.8, 22.5, 1.4], arm(-1, true)), 'upper-claw'),
        ],
        legs: [add(root, [7, 33.5, 0], leg(1)), add(root, [-7, 33.5, 0], leg(-1))],
        wings: [
          add(torso, [10.5, 10, -11], wingTip(1)),
          add(torso, [-10.5, 10, -11], wingTip(-1)),
        ],
      }
    },
    {
      voxelSize: size,
      propScale: 2.6,
      mouth: [0, -3.5, 12.5],
      chest: [0, 52, 9],
      grip: [0, 6, 14],
      special: insectSpecial(size * 2.6, ['#FFFBEB', '#FBBF24', '#DC2626'], 3),
    },
  )
}
// HerculesKabuterimon desenhado em grade fina (voxel 0,026), fiel à
// referência composta oficial (arte do Reference Book + modelos DSR,
// Encounters, Source Code e New Century): corpo dourado-pálido
// esverdeado, pinças gigantes de Kuwagamon varrendo para fora e para
// cima com dentes internos, chifre central de Kabuterimon, boca
// vermelha enorme cheia de presas, élitros escuros abertos como os de
// um besouro com asas azuis translúcidas embaixo, detalhes vermelhos
// segmentados nos braços e nas coxas, espigão dourado entre as pernas
// e pés enormes com garras longas.
export function createHerculesKabuterimonVoxelRig() {
  const size = 0.026
  const gold = '#D6BE64'
  const goldLight = '#EDDC9A'
  const goldPale = '#F7EFC4'
  const goldShadow = '#AC9443'
  const goldDark = '#6E5C22'
  const elytra = '#8A7838'
  const elytraDark = '#574A1E'
  const red = '#C1272D'
  const redDark = '#7E1620'
  const mouthRed = '#A31621'
  const tongue = '#D95F7E'
  const fang = '#FFF6E0'
  const ink = '#241A08'
  const eyeRed = '#E8382A'
  const wingBlue = '#A8D8F0'
  const wingVein = '#5E9CC8'

  // tronco: placas douradas segmentadas, cintura estreita e espigão
  const torsoGrid = ellipsoid(new VoxelGrid(), [0, 24, 0], [10, 6.2, 6.6], gold)
  ellipsoid(torsoGrid, [0, 19, 0.5], [9, 5.6, 6.1], gold)
  ellipsoid(torsoGrid, [0, 26.5, 1.6], [8, 4.4, 5.2], goldLight)
  for (const side of [-1, 1]) {
    ellipsoid(torsoGrid, [side * 4.8, 23, 4.6], [4.6, 4.6, 3], goldLight)
    ellipsoid(torsoGrid, [side * 10.6, 25, 0], [4, 4.6, 4.4], gold)
    ellipsoid(torsoGrid, [side * 11, 27, 1], [2.9, 2.7, 3.1], goldLight)
  }
  voxelLine(torsoGrid, [0, 17.5, 6.6], [0, 26, 6.2], goldShadow, 0.6)
  for (const y of [21.2, 16.4]) {
    voxelLine(torsoGrid, [-7.6, y, 5.6], [7.6, y, 5.6], goldDark, 0.55)
  }
  // cintura e abdômen de placas
  ellipsoid(torsoGrid, [0, 13, 0], [6.4, 4.6, 5], goldShadow)
  ellipsoid(torsoGrid, [0, 9.5, 1], [6.8, 3.4, 5.2], gold)
  ellipsoid(torsoGrid, [0, 5.8, 1], [7.3, 3.2, 5.4], goldLight)
  for (const y of [11.4, 7.6]) {
    voxelLine(torsoGrid, [-5.8, y, 5.4], [5.8, y, 5.4], goldDark, 0.5)
  }
  voxelLine(torsoGrid, [0, 4, 6.2], [0, 14, 6], goldShadow, 0.55)
  // quadril e espigão dourado longo entre as pernas
  ellipsoid(torsoGrid, [0, 1.5, 0], [8.2, 4.6, 5.9], gold)
  ellipsoid(torsoGrid, [0, -0.6, 1.2], [6.2, 3.4, 4.8], goldShadow)
  voxelLine(torsoGrid, [0, 4.5, 5.4], [0, -6, 7], gold, 2.3)
  voxelLine(torsoGrid, [0, -6, 7], [0, -14.5, 7.8], goldLight, 1.35)
  voxelLine(torsoGrid, [0, -14.5, 7.8], [0, -18.5, 8.1], goldPale, 0.6)
  // dorso escuro sob os élitros e pescoço
  ellipsoid(torsoGrid, [0, 16, -5.6], [9.2, 15.5, 5.2], elytraDark)
  ellipsoid(torsoGrid, [0, 29.5, 1], [5.2, 4.2, 5.2], goldShadow)

  // cabeça dourada: sobrancelha, olhos vermelhos e boca enorme
  const head = ellipsoid(new VoxelGrid(), [0, 4, -1], [8.6, 7.2, 8.2], gold)
  ellipsoid(head, [0, 7.6, 0.6], [6.6, 3.9, 6.2], goldLight)
  ellipsoid(head, [0, 7.4, 4.6], [7.8, 3.1, 4.4], gold)
  ellipsoid(head, [0, 1.6, 6.2], [5.8, 3.7, 5.2], gold)
  ellipsoid(head, [0, 3.4, 8], [4.1, 2.7, 3.6], goldLight)
  for (const side of [-1, 1]) {
    ellipsoid(head, [side * 6.5, -0.4, 2.4], [3, 4.2, 4], goldShadow)
    // sobrancelha zangada e olho vermelho pequeno
    voxelLine(head, [side * 3.2, 6.8, 7.4], [side * 6.9, 5.4, 5.6], goldDark, 1.05)
    ellipsoid(head, [side * 5.5, 4.4, 6.9], [1.5, 1.15, 1.25], ink)
    head.set(side * 5.2, 4.7, 8, eyeRed)
    // espinhos laterais traseiros da cabeça
    voxelLine(head, [side * 7.2, 6.6, -3.2], [side * 10.6, 10.6, -7], gold, 1.25)
    voxelLine(head, [side * 10.6, 10.6, -7], [side * 12, 13, -8.6], goldShadow, 0.65)
    // respiradouros laterais
    for (let i = 0; i < 3; i++) {
      head.box(side * 7.6, 2.6 - i * 2.1, 0.6, side * 7.6, 3.3 - i * 2.1, 4, goldDark)
    }
  }
  // boca aberta vermelha, língua e fileira de presas superiores
  ellipsoid(head, [0, -3.4, 7], [6.1, 4.7, 4.7], mouthRed)
  ellipsoid(head, [0, -4.2, 8.4], [4.4, 3.4, 3.6], redDark)
  ellipsoid(head, [0, -5.6, 9], [2.5, 1.8, 3.2], tongue)
  for (const fx of [-4.6, -2.4, 0, 2.4, 4.6]) {
    const len = Math.abs(fx) > 4 ? 4.6 : 3.4
    voxelLine(head, [fx, -0.6, 10.2], [fx * 1.04, -0.6 - len, 10.8], fang, 0.6)
  }
  const jaw = ellipsoid(new VoxelGrid(), [0, 0, 2.6], [4.7, 2.1, 5.2], goldShadow)
  ellipsoid(jaw, [0, 1.1, 4.8], [3.4, 1.4, 3.8], mouthRed)
  ellipsoid(jaw, [0, 1.5, 5.8], [2.1, 1.1, 2.8], tongue)
  for (const fx of [-3.6, -1.3, 1.3, 3.6]) {
    voxelLine(jaw, [fx, 1, 7.2], [fx * 1.05, 4.4, 7.8], fang, 0.55)
  }

  // pinça gigante de Kuwagamon: varre para fora e para cima, com
  // dentes na borda interna e ponta curvando para dentro
  const pincer = (side: number) => {
    const grid = new VoxelGrid()
    const pts: Array<[number, number, number, number]> = [
      [side * 5.5, 5.5, 2, 3.9],
      [side * 12, 9.5, 2.8, 3.4],
      [side * 18.5, 15.5, 3.2, 3],
      [side * 23.5, 23, 3.4, 2.55],
      [side * 26, 31, 3.4, 2],
      [side * 25, 38, 3.2, 1.25],
      [side * 22.5, 42.5, 3, 0.55],
    ]
    for (let i = 0; i < pts.length - 1; i++) {
      voxelLine(
        grid,
        pts[i].slice(0, 3) as [number, number, number],
        pts[i + 1].slice(0, 3) as [number, number, number],
        i % 2 ? gold : goldLight,
        pts[i][3],
      )
    }
    // crista clara no topo e dentes internos
    for (let i = 1; i < pts.length - 1; i++) {
      voxelLine(
        grid,
        [pts[i][0], pts[i][1] + pts[i][3] * 0.72, pts[i][2]],
        [pts[i + 1][0], pts[i + 1][1] + pts[i + 1][3] * 0.72, pts[i + 1][2]],
        goldPale,
        0.75,
      )
    }
    for (const [tx, ty, tl] of [[15.5, 12.5, 4.6], [20.5, 19, 4.2], [23.8, 26.5, 3.8], [24.8, 34, 3.2]] as const) {
      voxelLine(grid, [side * tx, ty, 3.3], [side * (tx - tl * 0.72), ty - tl * 0.7, 3.3], gold, 1.25)
      voxelLine(grid, [side * (tx - tl * 0.72), ty - tl * 0.7, 3.3], [side * (tx - tl * 1.15), ty - tl * 1.3, 3.3], goldPale, 0.7)
    }
    return grid
  }

  // chifre central de Kabuterimon entre as pinças
  const crownHorn = new VoxelGrid()
  const hornPts: Array<[number, number, number, number]> = [
    [0, 7.5, 4.6, 3.1],
    [0, 13, 6.8, 2.6],
    [0, 19, 8, 2.1],
    [0, 25, 8.2, 1.55],
    [0, 30.5, 7.4, 0.95],
    [0, 34.5, 6.2, 0.45],
  ]
  for (let i = 0; i < hornPts.length - 1; i++) {
    voxelLine(
      crownHorn,
      hornPts[i].slice(0, 3) as [number, number, number],
      hornPts[i + 1].slice(0, 3) as [number, number, number],
      i % 2 ? gold : goldLight,
      hornPts[i][3],
    )
  }

  // braços dourados segmentados com faixas vermelhas internas e
  // dedos-garra longos
  const arm = (side: number, upper: boolean) => {
    const grid = new VoxelGrid()
    const elbow: [number, number, number] = upper ? [side * 12.5, -5.5, 2.5] : [side * 10.5, -6, 3.5]
    const wrist: [number, number, number] = upper ? [side * 20.5, -12.5, 6.5] : [side * 17, -13, 7.5]
    ellipsoid(grid, [0, 0, 0], [3.7, 3.9, 3.9], gold)
    ellipsoid(grid, [side * 1.2, 2.2, 1], [2.7, 2.4, 2.9], goldLight)
    const segments = 4
    for (let i = 0; i < segments; i++) {
      const t0 = i / segments
      const t1 = (i + 1) / segments
      voxelLine(
        grid,
        [elbow[0] * t0, elbow[1] * t0, elbow[2] * t0],
        [elbow[0] * t1, elbow[1] * t1, elbow[2] * t1],
        i % 2 ? goldShadow : gold,
        2.95 - i * 0.2,
      )
      voxelLine(
        grid,
        [
          elbow[0] + (wrist[0] - elbow[0]) * t0,
          elbow[1] + (wrist[1] - elbow[1]) * t0,
          elbow[2] + (wrist[2] - elbow[2]) * t0,
        ],
        [
          elbow[0] + (wrist[0] - elbow[0]) * t1,
          elbow[1] + (wrist[1] - elbow[1]) * t1,
          elbow[2] + (wrist[2] - elbow[2]) * t1,
        ],
        i % 2 ? gold : goldShadow,
        2.55 - i * 0.18,
      )
      // faixa vermelha segmentada na parte interna do braço
      ellipsoid(
        grid,
        [elbow[0] * (t0 + 0.12) - side * 1.7, elbow[1] * (t0 + 0.12) - 0.6, elbow[2] * (t0 + 0.12) + 1.6],
        [1.7, 1.5, 1.7],
        i % 2 ? redDark : red,
      )
    }
    ellipsoid(grid, elbow, [3, 3, 3], goldShadow)
    ellipsoid(grid, wrist, [4.1, 3.3, 4.3], gold)
    ellipsoid(grid, [wrist[0], wrist[1] + 1.7, wrist[2] + 0.6], [2.8, 1.9, 2.9], goldLight)
    for (const spread of [-4, -1.35, 1.35, 4]) {
      const base: [number, number, number] = [wrist[0] + spread, wrist[1] - 1.9, wrist[2] + 2.7]
      const mid: [number, number, number] = [wrist[0] + spread * 1.6 + side * 1.5, wrist[1] - 6.4, wrist[2] + 6.2]
      const tip: [number, number, number] = [wrist[0] + spread * 1.65 + side * 1.5, wrist[1] - 11.8, wrist[2] + 9.2]
      voxelLine(grid, base, mid, gold, 1.7)
      voxelLine(grid, mid, tip, goldDark, 1.08)
    }
    voxelLine(
      grid,
      [wrist[0] - side * 3.1, wrist[1] - 1, wrist[2] + 1.9],
      [wrist[0] - side * 7.2, wrist[1] - 6.2, wrist[2] + 5.8],
      goldDark,
      0.85,
    )
    return grid
  }

  // pernas com coxa vermelha interna, canela dourada enorme e pés
  // de garras longas com marcas pretas
  const leg = (side: number) => {
    const grid = new VoxelGrid()
    const knee: [number, number, number] = [side * 3.8, -16, 4.2]
    const ankle: [number, number, number] = [side * 1, -27.5, 0.2]
    ellipsoid(grid, [0, -2.5, 0], [5.4, 7.4, 5.7], gold)
    ellipsoid(grid, [side * 1.2, -6, 2.8], [3.9, 5.2, 3.5], goldLight)
    voxelLine(grid, [0, -3, 0.6], knee, gold, 4.4)
    // coxa interna vermelha segmentada
    ellipsoid(grid, [-side * 3.2, -7.5, 2.6], [2.7, 5.6, 3.5], red)
    for (const gy of [-4.6, -7.4, -10.2]) {
      voxelLine(grid, [-side * 5.2, gy, 4.6], [-side * 1.4, gy - 0.8, 5.2], redDark, 0.55)
    }
    ellipsoid(grid, knee, [3.8, 3.6, 4], goldShadow)
    voxelLine(grid, knee, ankle, gold, 3.4)
    // guarda-canela dourada enorme
    ellipsoid(grid, [side * 1.1, -23.5, 1.8], [5.3, 7.4, 5.7], gold)
    ellipsoid(grid, [side * 1.1, -22.5, 5.2], [3.9, 6, 2.9], goldLight)
    voxelLine(grid, [side * 1.1, -17.5, 7.4], [side * 1.1, -28.5, 6.6], goldShadow, 0.6)
    // marcas pretas na canela/pé
    for (const [mx, my] of [[-1.6, -26.5], [0.4, -27.6], [2.2, -28.6]] as const) {
      grid.box(side * 1.1 + mx, my, 7.6, side * 1.1 + mx + 1.4, my + 0.7, 7.6, ink)
    }
    ellipsoid(grid, ankle, [3.6, 2.8, 4], goldShadow)
    ellipsoid(grid, [side * 0.9, -29.9, 3.6], [5.7, 2.7, 6.6], gold)
    // duas garras longas para a frente, dedo externo menor e esporão
    for (const toe of [-3.4, 2.2]) {
      const base: [number, number, number] = [side * 0.9 + toe, -30.8, 8.6]
      const mid: [number, number, number] = [side * 0.9 + toe * 1.45, -31.2, 15.2]
      const tip: [number, number, number] = [side * 0.9 + toe * 1.75, -30.9, 21.6]
      voxelLine(grid, base, mid, gold, 2.35)
      voxelLine(grid, mid, tip, goldDark, 1.55)
    }
    voxelLine(grid, [side * 5.6, -30.6, 6.4], [side * 9.8, -31.1, 12.2], goldDark, 1.6)
    voxelLine(grid, [side * 0.6, -30.4, -2.2], [side * -0.6, -31.1, -8.4], goldDark, 1.4)
    return grid
  }

  // élitro escuro aberto + asa azul translúcida embaixo, por lado
  const shellWing = (side: number) => {
    const grid = new VoxelGrid()
    // cúpula do élitro inclinada para fora, face interna escura
    ellipsoid(grid, [side * 11.5, 9, -6.5], [12.5, 19.5, 7.6], elytra)
    ellipsoid(grid, [side * 8.5, 8, -2.8], [9.2, 16, 5.4], elytraDark)
    ellipsoid(grid, [side * 13.5, 15, -8.6], [9.2, 12.5, 5.6], goldShadow)
    // crista e borda do élitro
    voxelLine(grid, [side * 3.5, 24.5, -8], [side * 14, 27, -10.5], goldLight, 1.3)
    voxelLine(grid, [side * 14, 27, -10.5], [side * 22.5, 14, -11], goldLight, 1.15)
    voxelLine(grid, [side * 22.5, 14, -11], [side * 20.5, -7, -9.5], elytraDark, 1.05)
    // pintinhas claras na cúpula
    for (const [sx, sy, sz] of [[9, 20, -12.8], [16, 22.5, -12.4], [19.5, 10, -13], [12, 5, -13.6], [17.5, -1, -12.8]] as const) {
      grid.box(side * sx, sy, sz, side * sx + side * 1.6, sy + 1.6, sz, goldPale)
    }
    // asa azul varrendo para baixo e para fora sob o élitro
    for (let i = 0; i <= 13; i++) {
      const t = i / 13
      const x = side * (3 + t * 31)
      const y = -1 - t * 15
      const z = -5 - t * 5
      const chord = Math.round(10.5 * Math.sin(Math.PI * (0.14 + t * 0.74)))
      grid.box(x, y - chord, z, x + side * 2.4, y, z, wingBlue)
      grid.set(x, y, z, wingVein)
      if (i % 3 === 0) voxelLine(grid, [x, y, z], [x + side * 2.5, y - chord, z - 1], wingVein, 0.42)
    }
    voxelLine(grid, [side * 3, -1, -5], [side * 34, -16, -10], wingVein, 0.8)
    return grid
  }

  return createVoxelBipedRig(
    (root, add) => {
      const torso = add(root, [0, 33, 0], torsoGrid)
      const h = add(torso, [0, 27, 3], head)
      named(add(h, [0, 0, 0], crownHorn), 'crown-horn')
      for (const side of [-1, 1]) {
        named(add(h, [0, 0, 0], pincer(side)), 'head-pincer')
        named(add(torso, [side * 9.2, 14, 1.6], arm(side, false)), 'middle-claw')
      }
      const wingL = add(torso, [4, 25, -4], shellWing(1))
      const wingR = add(torso, [-4, 25, -4], shellWing(-1))
      wingL.rotation.z = -0.16
      wingR.rotation.z = 0.16
      return {
        torso,
        head: h,
        jaw: add(h, [0, -6.4, 3.6], jaw),
        arms: [
          named(add(torso, [10.6, 24.5, 1], arm(1, true)), 'upper-claw'),
          named(add(torso, [-10.6, 24.5, 1], arm(-1, true)), 'upper-claw'),
        ],
        legs: [add(root, [7.2, 33.5, 0], leg(1)), add(root, [-7.2, 33.5, 0], leg(-1))],
        wings: [wingL, wingR],
      }
    },
    {
      voxelSize: size,
      propScale: 2.7,
      mouth: [0, -3.2, 13],
      chest: [0, 55, 9],
      grip: [0, 6, 14.5],
      special: insectSpecial(size * 2.7, ['#FFFFFF', '#FDE047', '#F59E0B'], 2),
    },
  )
}
