import { VoxelGrid } from './voxelBuilder'
import { createVoxelWolfRig } from './voxelWolfRig'
import { ellipsoid, named, sweptWing, voxelLine } from './voxelSculpt'

const navy = '#273552'
const graphite = '#3E4A5D'
const silver = '#AABDCB'
const pale = '#E4EEF1'
const red = '#A4343D'
const scarlet = '#DC5B48'
const gold = '#F6BD48'
const aqua = '#65E8F1'
const blue = '#3265B8'
const brightBlue = '#548BDD'
const darkSteel = '#4F6479'
const bronzeRed = '#A85D3B'

function bodyGrid(dragon: boolean) {
  const grid = ellipsoid(new VoxelGrid(), [0, 0.4, 2.75], [4.25, 4, 7.4], dragon ? graphite : navy)
  ellipsoid(grid, [0, -1.25, 4.6], [3.35, 2.4, 5.5], dragon ? red : silver)
  grid
    .box(-4, 0, 5, 4, 3, 9, dragon ? silver : blue)
    .box(-3, 0, 9, 3, 5, 11, dragon ? graphite : navy)
    .box(-2, 1, 11, 2, 5, 12, dragon ? scarlet : pale)
    .box(-1, -2, 10, 1, 3, 11, dragon ? red : brightBlue)
    .box(-2, 4, -1, 2, 4, 5, dragon ? red : graphite)
  for (const side of [-1, 1]) {
    grid.box(side * 3, -1, -2, side * 4, 3, 5, dragon ? darkSteel : blue)
    grid.box(side * 4, 1, -1, side * 4, 3, 2, dragon ? red : silver)
    grid.set(side * 4, 2, 1, dragon ? gold : aqua)
    grid.box(side * 4, 2, 5, side * 5, 4, 8, dragon ? red : brightBlue)
    grid.box(side * 4, 4, 6, side * 5, 4, 8, dragon ? scarlet : silver)
    grid.set(side * 5, 3, 7, dragon ? pale : gold)
    if (dragon) {
      voxelLine(grid, [side * 4, 3, 2], [side * 5, 4, 5], silver, 1.2)
      voxelLine(grid, [side * 5, 4, 5], [side * 6, 5, 8], scarlet)
    } else {
      voxelLine(grid, [side * 4, 0, 0], [side * 4, 3, 5], brightBlue)
      voxelLine(grid, [side * 5, 2, 5], [side * 4, 3, 8], gold)
    }
  }
  return grid
}

function headGrid(dragon: boolean) {
  const grid = new VoxelGrid()
    .box(-3, -1, -3, 3, 4, 2, dragon ? red : navy)
    .box(-2, 1, 3, 2, 3, 5, dragon ? scarlet : blue)
    .box(-1, 0, 5, 1, 2, 7, dragon ? red : silver)
    .box(-1, 1, 7, 1, 2, 7, graphite)
    .box(-2, 4, -2, 2, 5, 2, dragon ? scarlet : brightBlue)
    .box(-1, 4, 3, 1, 4, 4, dragon ? bronzeRed : gold)
  for (const side of [-1, 1]) {
    grid.clear(side * 3, 4, -3)
    grid.box(side * 3, 1, 1, side * 3, 3, 3, navy)
    grid.set(side * 3, 2, 3, dragon ? gold : '#6BF7FF')
    grid.set(side * 3, 3, 3, pale)
    grid.box(side * 3, 3, -2, side * 4, 4, -1, dragon ? silver : pale)
    grid.box(side * 4, 4, -3, side * 4, 5, -2, dragon ? pale : gold)
    grid.box(side * 4, 5, -4, side * 4, 6, -3, dragon ? pale : gold)
    grid.set(side * 4, 7, -4, dragon ? '#ECF2E9' : brightBlue)
    grid.set(side * 2, 0, 5, pale)
  }
  if (dragon) {
    grid.box(0, 4, 5, 0, 5, 6, gold)
    grid.set(0, 6, 5, pale)
  } else {
    grid.box(0, 3, 5, 0, 5, 5, gold)
    grid.set(0, 5, 6, pale)
  }
  return grid
}

function pawGrid(dragon: boolean, rear: boolean) {
  const grid = new VoxelGrid()
    .box(-2, -3, -2, 2, 1, 2, dragon ? graphite : blue)
    .box(-1, -6, -1, 1, -3, 1, dragon ? darkSteel : navy)
    .box(-2, -7, -1, 2, -5, 2, dragon ? red : brightBlue)
    .box(-2, -7, 2, 2, -6, 3, dragon ? scarlet : navy)
    .box(-1, -3, 2, 1, -2, 2, dragon ? red : silver)
    .set(0, -2, 3, dragon ? gold : aqua)
  if (rear) grid.box(-1, -4, -2, 1, -2, -1, dragon ? graphite : blue)
  for (const x of [-2, 0, 2]) grid.set(x, -7, 4, pale)
  return grid
}

function tailGrid(dragon: boolean) {
  return new VoxelGrid()
    .box(-1, -1, -4, 1, 1, 0, dragon ? graphite : navy)
    .box(-1, 0, -7, 1, 1, -4, dragon ? red : blue)
    .box(0, 1, -9, 0, 2, -7, dragon ? red : brightBlue)
    .set(0, 2, -10, dragon ? pale : gold)
}

function dragonWingGrid(side: number) {
  const grid = sweptWing(side, 18, 10, 12, graphite, '#87333B', '#A8B6BE', 'membrane')
  for (const [x, y] of [[6, -5], [10, -2], [14, 4]]) {
    voxelLine(grid, [0, 0, 0], [side * x, y, -Math.floor(x * 0.37)], scarlet)
    grid.set(side * x, y - 1, -Math.floor(x * 0.37), bronzeRed)
  }
  return grid
}

function positronCannonGrid() {
  const grid = ellipsoid(new VoxelGrid(), [0, 1, -1.5], [2.6, 2.2, 3.7], navy)
  grid.box(-2, 1, -2, 2, 4, 2, graphite)
    .box(-1, 2, 1, 1, 4, 8, darkSteel)
    .box(-2, 1, 7, 2, 5, 9, silver)
    .box(-1, 2, 9, 1, 4, 9, graphite)
    .set(0, 3, 9, '#9E2F62')
  for (const side of [-1, 1]) {
    grid.box(side * 2, 2, -1, side * 2, 3, 5, '#C25354')
    grid.set(side, 4, 6, pale)
  }
  return grid
}

function lightningGrid() {
  return new VoxelGrid()
    .box(-1, 3, -3, 0, 4, 1, '#4674EC')
    .box(0, 2, 0, 1, 3, 3, '#88D6FF')
    .box(0, 1, 2, 0, 2, 4, '#F3FCFF')
    .box(0, 1, 3, 0, 1, 7, '#88D6FF')
    .box(0, -1, 6, 0, 0, 9, '#4674EC')
    .set(0, -2, 9, '#B7F7FF')
    .set(-1, 1, 2, '#88D6FF')
}

function laserGrid() {
  return new VoxelGrid()
    .box(-1, -1, -4, 1, 1, 3, '#DC4775')
    .box(-1, 0, -2, 1, 0, 6, '#F994A1')
    .box(0, -1, -1, 0, 1, 7, '#FCA7BA')
    .box(0, 0, -2, 0, 0, 9, '#FFF0C2')
    .set(0, 0, 10, '#FFFCF0')
}

function createQuadrupedRig(dragon: boolean) {
  const size = dragon ? 0.075 : 0.082
  const colors = dragon ? ['#FFFFF2', '#FF9FBC', '#D24F79'] as const : ['#EFFBFF', '#7FD4FF', '#4366DE'] as const
  return createVoxelWolfRig(size, colors, (body, add) => {
    const hips = add(body, [0, 7.5, -4.2], bodyGrid(dragon))
    const head = add(hips, [0, 4.8, 10.6], headGrid(dragon))
    if (dragon) {
      named(add(hips, [0, 5.2, 0.25], positronCannonGrid()), 'positron-laser')
    } else {
      for (const [x, y, z, reach] of [[-2, 4, 5.5, 4], [0, 4.65, 4.7, 6], [2, 4, 5.5, 4]]) {
        const spike = new VoxelGrid().box(-1, 0, -1, 1, 1, 1, darkSteel)
        voxelLine(spike, [0, 1, 0], [0, reach - 1, -1], gold, 1.15)
        voxelLine(spike, [0, reach - 1, -1], [0, reach, -2], pale)
        named(add(hips, [x, y, z], spike), 'lightning-spike')
      }
    }
    const jaw = add(head, [0, -0.42, 1.2], new VoxelGrid()
      .box(-2, -1, 0, 2, 0, 4, dragon ? graphite : navy)
      .box(-1, -1, 4, 1, 0, 6, dragon ? red : silver)
      .box(-1, 0, 1, 1, 0, 5, '#854B61')
      .set(-2, 0, 4, pale)
      .set(2, 0, 4, pale))
    return {
      hips, head, jaw,
      front: [
        add(hips, [3.0, 0, 8.6], pawGrid(dragon, false)),
        add(hips, [-3.0, 0, 8.6], pawGrid(dragon, false)),
      ],
      rear: [
        add(hips, [3.0, 0, -1], pawGrid(dragon, true)),
        add(hips, [-3.0, 0, -1], pawGrid(dragon, true)),
      ],
      tail: add(hips, [0, 1.4, -3.1], tailGrid(dragon)),
      wings: dragon ? [
        add(hips, [3.2, 4.1, 4.6], dragonWingGrid(1)),
        add(hips, [-3.2, 4.1, 4.6], dragonWingGrid(-1)),
      ] : undefined,
    }
  }, dragon
    ? { grid: laserGrid(), anchor: [0, 8.1, 10], travel: 1.03 }
    : { grid: lightningGrid(), anchor: [0, 6.2, 12.2], travel: 0.97 })
}

// Imperialdramon (Dragon Mode) refeito em grade 2x mais fina a partir da
// folha de referência do anime + arte oficial: corpo quadrúpede de armadura
// preta, cabeça branca de chifres longos com focinho vermelho, asas de
// membrana vermelha recortada, canhão Positron Laser nas costas com anel
// dourado, garras douradas enormes e cauda azul longa.
export function createImperialdramonVoxelRig() {
  const size = 0.0375
  const colors = ['#FFF3F6', '#FF9FBC', '#D24F79'] as const
  const armorBlack = '#22252D'
  const armorDark = '#15181E'
  const armorGray = '#39404C'
  const armorLight = '#535C6B'
  const maskWhite = '#F2F4F2'
  const maneShade = '#C7D1D8'
  const snoutRed = '#D84A2B'
  const snoutDark = '#A8321F'
  const wingRed = '#B83A26'
  const wingDark = '#8A281B'
  const wingOrange = '#E05E2E'
  const gold = '#E8B93C'
  const goldLight = '#F6D365'
  const goldDark = '#B8862A'
  const bodyBlue = '#1D6FB8'
  const blueDark = '#144E86'
  const blueLight = '#3E97D8'
  const eyeRed = '#D7263D'
  const pupil = '#160608'
  const mouthDark = '#7E1F1F'
  const sides = [1, -1] as const

  return createVoxelWolfRig(size, colors, (body, add) => {
    // tronco de armadura preta com placas dorsais e peito azul
    const bodyGrid = ellipsoid(new VoxelGrid(), [0, 1, 2], [8.6, 7.6, 18.5], armorBlack)
    ellipsoid(bodyGrid, [0, 3.5, 14], [8.2, 8.2, 8], armorBlack)
    ellipsoid(bodyGrid, [0, 2.5, -10], [8.8, 8.4, 9], armorBlack)
    ellipsoid(bodyGrid, [0, -5.5, 4], [5.5, 3.6, 10], '#DCE6EA')
    ellipsoid(bodyGrid, [0, 7.5, 2], [7.2, 3.4, 13], armorGray)
    ellipsoid(bodyGrid, [0, 8.8, 12], [6.4, 3, 7], armorLight)
    ellipsoid(bodyGrid, [0, 8.2, -10], [6.8, 3.2, 7], armorGray)
    for (const side of sides) {
      ellipsoid(bodyGrid, [side * 6.8, 0.5, 13], [2.6, 4.6, 4.6], bodyBlue)
      ellipsoid(bodyGrid, [side * 7.4, -1.5, 14.5], [1.8, 3, 3], blueLight)
      // ombreiras e quadris com espinhos dourados
      ellipsoid(bodyGrid, [side * 7.5, 4, 14], [3.6, 5, 5.5], armorGray)
      ellipsoid(bodyGrid, [side * 7.8, 4, -10], [3.8, 5.4, 6], armorGray)
      voxelLine(bodyGrid, [side * 8, 8, 14], [side * 9.4, 13.4, 12], gold, 0.85)
      voxelLine(bodyGrid, [side * 8.2, 8.4, -10], [side * 9.8, 14, -12.5], gold, 0.85)
      // filete dourado ao longo da placa dorsal
      voxelLine(bodyGrid, [side * 6.6, 8.6, 16], [side * 7, 9, -15], goldDark, 0.55)
      bodyGrid.set(side * 8.6, 1, 4, snoutRed)
      bodyGrid.set(side * 8.6, 1, -3, snoutRed)
    }
    const hips = add(body, [0, 15.5, -8.4], bodyGrid)

    // cabeça: máscara branca, chifres longos, focinho vermelho, juba branca
    const headGrid = ellipsoid(new VoxelGrid(), [0, 2, 0], [6.2, 5.6, 6.5], maskWhite)
    ellipsoid(headGrid, [0, 5.5, 2], [5, 3, 5], maskWhite)
    ellipsoid(headGrid, [0, 0.2, 7.5], [3.9, 3, 6.5], snoutRed)
    ellipsoid(headGrid, [0, 3.2, 6.5], [3.9, 2.3, 5.5], maskWhite)
    ellipsoid(headGrid, [0, -1.6, 9], [3.8, 1.8, 4.4], snoutDark)
    ellipsoid(headGrid, [0, 2.4, 10], [2.8, 1.6, 4], maskWhite)
    // faixa vermelha sobre a testa, entre os chifres
    voxelLine(headGrid, [0, 7.6, 5], [0, 8.4, -3], snoutRed, 1.25)
    for (const side of sides) {
      // chifre branco longo subindo e curvando para trás
      voxelLine(headGrid, [side * 3, 6, -1], [side * 4.5, 12, -4], maskWhite, 1.7)
      voxelLine(headGrid, [side * 4.5, 12, -4], [side * 5.5, 18, -8], maskWhite, 1.1)
      voxelLine(headGrid, [side * 5.5, 18, -8], [side * 6, 23, -12], maneShade, 0.55)
      // espeto da bochecha e juba branca atrás da cabeça
      voxelLine(headGrid, [side * 5, 0, 2], [side * 9.4, -1, -3], maskWhite, 1.35)
      voxelLine(headGrid, [side * 4, 2, -5], [side * 7.4, -4, -11.5], maneShade, 1.3)
      voxelLine(headGrid, [side * 2, 0, -6], [side * 3.4, -7, -12], maskWhite, 1.15)
      // olho vermelho sob a sobrancelha da máscara
      voxelLine(headGrid, [side * 4.4, 5.6, 5.4], [side * 6.2, 5, 3], maneShade, 0.8)
      for (const dy of [-0.55, 0.55]) {
        for (const dz of [-0.9, 0, 0.9]) {
          headGrid.set(side * 5.85, 3.6 + dy, 4.6 + dz, eyeRed)
        }
      }
      headGrid.set(side * 6.1, 3.8, 4.8, pupil)
      headGrid.set(side * 5.9, 4.6, 5.2, maskWhite)
      // narina e presas superiores
      headGrid.set(side * 2.3, 1.4, 12.2, pupil)
      voxelLine(headGrid, [side * 3.1, -2.2, 10.4], [side * 3.1, -5.4, 10], maskWhite, 0.6)
      headGrid.set(side * 1.4, -3, 12, maskWhite)
    }
    voxelLine(headGrid, [0, 3, -6], [0, -3.5, -13.5], maneShade, 1.35)
    const head = add(hips, [0, 10, 24], headGrid)

    const jawGrid = ellipsoid(new VoxelGrid(), [0, -1, 5], [4, 1.8, 6], maskWhite)
    jawGrid.box(-2.4, 0.4, 2.4, 2.4, 0.4, 9, mouthDark)
    jawGrid.box(-1.4, 0.6, 5, 1.4, 0.6, 9.4, '#D96A7E')
    for (const side of sides) {
      voxelLine(jawGrid, [side * 2.8, 0, 9.6], [side * 2.8, 2.4, 9.8], maskWhite, 0.5)
    }
    const jaw = add(head, [0, -2.6, 2], jawGrid)

    // canhão Positron Laser nas costas, anel dourado na boca
    const cannonGrid = ellipsoid(new VoxelGrid(), [0, 0, -4], [5.5, 4.5, 7], armorBlack)
    voxelLine(cannonGrid, [0, 1.5, -8], [0, 2.8, 13], armorGray, 3.4)
    voxelLine(cannonGrid, [0, 2.8, 13], [0, 3.4, 19], armorDark, 2.8)
    ellipsoid(cannonGrid, [0, 2.2, 4], [3.6, 3.6, 1.3], goldDark)
    ellipsoid(cannonGrid, [0, 3.4, 20.2], [3.8, 3.8, 2], gold)
    ellipsoid(cannonGrid, [0, 3.4, 21.9], [2.5, 2.5, 1.1], '#0B0D10')
    cannonGrid.set(0, 3.4, 23, '#5A2438')
    for (const side of sides) {
      cannonGrid.box(side * 4.6, -1, -2, side * 5.2, 1.4, 3, snoutDark)
      voxelLine(cannonGrid, [side * 3.4, 4.6, -4], [side * 4.4, 7.6, -7], gold, 0.7)
    }
    named(add(hips, [0, 15.5, 2], cannonGrid), 'positron-laser')

    // pernas de armadura preta, faixa dourada e garras douradas enormes
    const leg = (side: number, rear: boolean) => {
      const g = ellipsoid(new VoxelGrid(), [0, -4.8, rear ? -1 : 0],
        rear ? [5.4, 6.6, 6.8] : [4.7, 6.2, 5.2], armorBlack)
      ellipsoid(g, [0, -2.4, 3.4], [3.6, 3.6, 2.4], armorGray)
      ellipsoid(g, [0, -10.6, 1], [3.9, 4.4, 4.3], armorBlack)
      ellipsoid(g, [0, -8.8, 1], [4.4, 1.5, 4.8], gold)
      ellipsoid(g, [0, -13.2, 4], [4.5, 1.8, 6.6], armorBlack)
      ellipsoid(g, [0, -12.2, 5], [3.4, 1.1, 4.4], armorGray)
      for (const x of [-3.1, 0, 3.1]) {
        voxelLine(g, [x, -13.4, 8.6], [x * 1.16, -14.1, 15.4], gold, 1.1)
        voxelLine(g, [x * 1.16, -14.1, 15.4], [x * 1.28, -14.4, 19], goldLight, 0.5)
      }
      if (!rear) {
        // lâmina dourada do cotovelo varrendo para trás e para cima
        voxelLine(g, [side * 3.6, -7.4, -2], [side * 6.2, -3.4, -9.5], gold, 1.35)
        voxelLine(g, [side * 6.2, -3.4, -9.5], [side * 7.8, 0.4, -15], goldLight, 0.62)
      } else {
        voxelLine(g, [side * 4.4, -6, -4], [side * 7, -2.6, -9], gold, 1.1)
      }
      return g
    }

    // asas de membrana vermelha, borda inferior recortada, ponta caída
    const wing = (side: number) => {
      const g = new VoxelGrid()
      const span = 33
      for (let x = 0; x <= span; x++) {
        const t = x / span
        const top = Math.round(t < 0.55
          ? 21 * (t / 0.55) ** 0.75
          : 21 - 27 * ((t - 0.55) / 0.45) ** 1.6)
        const depth = 21 * Math.sin((0.14 + 0.86 * t) * Math.PI * 0.82) * (1 - 0.32 * t)
        const scallop = 3.4 * Math.abs(Math.sin(t * Math.PI * 3.2))
        const bottom = Math.round(top - depth + scallop)
        const z = -Math.round(x * 0.42)
        for (let y = bottom; y <= top; y++) {
          const ratio = (y - bottom) / Math.max(1, top - bottom)
          g.set(side * x, y, z, ratio > 0.82 ? wingOrange : ratio < 0.22 ? wingDark : wingRed)
        }
        g.set(side * x, top, z + 1, wingDark)
      }
      voxelLine(g, [0, 1, 0], [side * 12, 14.5, -4], wingDark, 0.9)
      voxelLine(g, [side * 12, 14.5, -4], [side * 20, 19.6, -8], armorDark, 1)
      ellipsoid(g, [0, 0, 0], [3, 3.6, 3], armorGray)
      return g
    }

    // cauda azul longa curvando para o lado e subindo na ponta
    const tailGrid = new VoxelGrid()
    const tailPath: Array<[number, number, number, number, string]> = [
      [0, 0, -3, 4, bodyBlue], [1, -2, -10, 3.4, bodyBlue],
      [3, -3.2, -17, 2.7, bodyBlue], [6, -2.2, -24, 2, blueDark],
      [9, 0.8, -30, 1.4, blueDark],
    ]
    for (const [x, y, z, r, color] of tailPath) {
      ellipsoid(tailGrid, [x, y, z], [r, r, 4.2], color)
    }
    voxelLine(tailGrid, [9, 0.8, -30], [12.4, 5.4, -35.5], blueDark, 0.62)
    voxelLine(tailGrid, [0, 2.6, -4], [5.4, -0.4, -23], blueLight, 0.7)

    return {
      hips, head, jaw,
      front: [add(hips, [6.5, 0, 15], leg(1, false)), add(hips, [-6.5, 0, 15], leg(-1, false))],
      rear: [add(hips, [6.8, 0, -10], leg(1, true)), add(hips, [-6.8, 0, -10], leg(-1, true))],
      tail: add(hips, [0, 3, -16], tailGrid),
      wings: [add(hips, [6, 8, 2], wing(1)), add(hips, [-6, 8, 2], wing(-1))],
      frontGrip: [0, -13, 12],
      mouth: [0, -1, 15],
      guard: [0, 20, 30],
    }
  }, {
    grid: new VoxelGrid()
      .box(-2, -2, -8, 2, 2, 6, '#DC4775')
      .box(-2, 0, -4, 2, 0, 12, '#F994A1')
      .box(0, -2, -2, 0, 2, 14, '#FCA7BA')
      .box(0, 0, -4, 0, 0, 18, '#FFF0C2')
      .set(0, 0, 20, '#FFFCF0'),
    anchor: [0, 19, 26],
    travel: 1.1,
  }, { propScale: 2 })
}

// Raidramon (Lighdramon) refeito em grade 2x mais fina a partir da folha
// de referencia do anime + arte oficial: corpo quadrupede de armadura
// PRETA (o sprite antigo era azul), lamina-relampago prateada/amarela na
// testa, crista e orelhas azuis, olhos vermelhos, tres espinhos-relampago
// pretos nas costas, paineis vermelhos luminosos nos ombros, friso amarelo
// em zigue-zague nos flancos, patas enormes com garras brancas e cauda
// azul longa e pontuda.
export function createRaidramonVoxelRig() {
  const size = 0.045
  const colors = ['#F2FBFF', '#7FD4FF', '#2B6FE0'] as const
  const armorBlack = '#24272F'
  const armorDark = '#14161C'
  const armorGray = '#3B424E'
  const armorLight = '#5A6472'
  const crestBlue = '#1E86C8'
  const crestLight = '#45B2E8'
  const crestDark = '#14639A'
  const bladeSilver = '#E8EEF2'
  const bladeShade = '#A9B8C4'
  const boltYellow = '#F7C948'
  const panelRed = '#C22E2E'
  const panelOrange = '#F07B2D'
  const panelGlow = '#FFD23F'
  const snoutWhite = '#EDF1F2'
  const clawWhite = '#F4F6F4'
  const eyeRed = '#D7263D'
  const pupil = '#160608'
  const mouthDark = '#6E1B1B'
  const sides = [1, -1] as const

  return createVoxelWolfRig(size, colors, (body, add) => {
    // tronco de armadura preta, peito alto e placa dorsal
    const bodyGrid = ellipsoid(new VoxelGrid(), [0, 1, 2], [7.2, 6.6, 19], armorBlack)
    ellipsoid(bodyGrid, [0, 2.5, 14], [7.6, 7.6, 7], armorBlack)
    ellipsoid(bodyGrid, [0, 2, -12], [7.8, 7.2, 8], armorBlack)
    ellipsoid(bodyGrid, [0, 7, 1], [6.2, 3, 12.5], armorGray)
    ellipsoid(bodyGrid, [0, 7.8, 10], [5.4, 2.4, 5.5], armorLight)
    ellipsoid(bodyGrid, [0, -4.8, 3], [5, 3, 10], armorDark)
    for (const side of sides) {
      // ombreiras e quadris
      ellipsoid(bodyGrid, [side * 6.6, 3.5, 14], [3.2, 4.6, 5], armorGray)
      ellipsoid(bodyGrid, [side * 6.8, 3.5, -12], [3.4, 5, 5.5], armorGray)
      // friso amarelo em zigue-zague ao longo do flanco
      const zig: Array<[number, number]> = [[14, 3.4], [10, 0.6], [6, 3.4], [2, 0.6], [-2, 3.4], [-6, 0.6], [-10, 3.2]]
      for (let i = 0; i < zig.length - 1; i++) {
        voxelLine(bodyGrid, [side * 7.3, zig[i][1], zig[i][0]], [side * 7.3, zig[i + 1][1], zig[i + 1][0]], boltYellow, 0.55)
      }
      // marquinhas amarelas no ombro
      bodyGrid.set(side * 7.6, 6.4, 13, boltYellow)
      bodyGrid.set(side * 7.6, 5.4, 14.4, boltYellow)
    }
    const hips = add(body, [0, 13.5, -8], bodyGrid)

    // tres espinhos-relampago pretos nas costas (Blue Thunder)
    const spikeAt = (z: number, height: number) => {
      const g = new VoxelGrid()
      ellipsoid(g, [0, 0, 0], [2.6, 1.8, 3.2], armorGray)
      voxelLine(g, [0, 0.5, 0.5], [0, height * 0.45, -1.5], armorBlack, 1.55)
      voxelLine(g, [0, height * 0.45, -1.5], [0, height * 0.62, 0.8], armorBlack, 1.05)
      voxelLine(g, [0, height * 0.62, 0.8], [0, height, -2.6], armorDark, 0.5)
      voxelLine(g, [0, 1.5, 1.8], [0, height * 0.5, 0.2], armorLight, 0.45)
      named(add(hips, [0, 7.6, z], g), 'lightning-spike')
    }
    spikeAt(11, 13.5)
    spikeAt(2, 16)
    spikeAt(-8, 13)

    // cabeca: mascara preta, crista azul, lamina-relampago, focinho branco
    const headGrid = ellipsoid(new VoxelGrid(), [0, 2, 0], [5.6, 5.2, 6], armorBlack)
    ellipsoid(headGrid, [0, 5.2, 1.5], [4.6, 2.8, 4.6], armorBlack)
    ellipsoid(headGrid, [0, 0.4, 6.8], [3.4, 2.6, 5.2], armorDark)
    ellipsoid(headGrid, [0, -0.6, 9.6], [2.9, 1.9, 3.4], armorGray)
    ellipsoid(headGrid, [0, 1.6, 9.8], [2.5, 1.4, 3], armorDark)
    // crista azul atras da cabeca
    ellipsoid(headGrid, [0, 3.5, -5.5], [3.6, 4, 2.4], crestBlue)
    for (const side of sides) {
      // orelha azul pontuda varrendo para cima e para tras
      voxelLine(headGrid, [side * 3.4, 5.5, -1], [side * 5, 11, -4.5], crestBlue, 1.1)
      voxelLine(headGrid, [side * 5, 11, -4.5], [side * 5.8, 16, -7.5], crestLight, 0.7)
      voxelLine(headGrid, [side * 3.2, 4.5, -3.5], [side * 6.4, 1, -8.5], crestDark, 1.2)
      voxelLine(headGrid, [side * 2, 1, -6], [side * 3.6, -3.5, -10.5], crestBlue, 1.05)
      // espeto preto da bochecha
      voxelLine(headGrid, [side * 4.6, 0.5, 2.5], [side * 8.6, -0.5, -2.5], armorBlack, 1.15)
      // olho vermelho sob a sobrancelha da mascara
      voxelLine(headGrid, [side * 3.8, 5.4, 5], [side * 5.6, 4.8, 2.6], armorGray, 0.7)
      for (const dy of [-0.55, 0.55]) {
        for (const dz of [-0.9, 0, 0.9]) {
          headGrid.set(side * 5.25, 3.4 + dy, 4.2 + dz, eyeRed)
        }
      }
      headGrid.set(side * 5.5, 3.6, 4.4, pupil)
            // marquinha amarela sob o olho e narina
      headGrid.set(side * 4.9, 1.4, 6.4, boltYellow)
      headGrid.set(side * 1.9, 0.8, 12.2, pupil)
      // presas superiores
      voxelLine(headGrid, [side * 2.6, -2, 10.6], [side * 2.6, -5, 10.2], clawWhite, 0.55)
      headGrid.set(side * 1.2, -2.8, 12, clawWhite)
    }
    // lamina-relampago: prata com borda amarela em zigue-zague, para frente/cima
    voxelLine(headGrid, [0, 6.5, 4.5], [0, 11, 9], bladeSilver, 1.25)
    voxelLine(headGrid, [0, 11, 9], [0, 12.6, 6.8], bladeSilver, 1)
    voxelLine(headGrid, [0, 12.6, 6.8], [0, 18.5, 13.5], bladeSilver, 0.62)
    voxelLine(headGrid, [0, 5.2, 5.5], [0, 9.4, 9.6], boltYellow, 0.75)
    voxelLine(headGrid, [0, 9.4, 9.6], [0, 11.2, 7.6], boltYellow, 0.62)
    voxelLine(headGrid, [0, 11.2, 7.6], [0, 16.6, 13.2], boltYellow, 0.4)
    voxelLine(headGrid, [0, 7.8, 3.6], [0, 12, 8], bladeShade, 0.5)
    const head = add(hips, [0, 8.5, 22], headGrid)

    const jawGrid = ellipsoid(new VoxelGrid(), [0, -1, 4.5], [3.6, 1.7, 5.5], armorDark)
    ellipsoid(jawGrid, [0, -1.6, 8.5], [2.4, 1.1, 2.6], armorGray)
    jawGrid.box(-2, 0.3, 2, 2, 0.3, 8.5, mouthDark)
    jawGrid.box(-1.2, 0.5, 4.5, 1.2, 0.5, 8.8, '#C96A7E')
    for (const side of sides) {
      voxelLine(jawGrid, [side * 2.4, 0, 9.2], [side * 2.4, 2.2, 9.4], clawWhite, 0.45)
    }
    const jaw = add(head, [0, -2.8, 2], jawGrid)

    // pernas pretas; dianteiras com painel vermelho luminoso no ombro,
    // traseiras com placa cinza segmentada na coxa; garras brancas enormes
    const leg = (side: number, rear: boolean) => {
      const g = ellipsoid(new VoxelGrid(), [0, -4.2, rear ? -1 : 0],
        rear ? [5, 6, 6.4] : [4.3, 5.8, 4.8], armorBlack)
      ellipsoid(g, [0, -9.4, 0.8], [3.5, 3.8, 3.9], armorBlack)
      ellipsoid(g, [0, -12.1, 3.6], [4.2, 1.4, 6], armorDark)
      ellipsoid(g, [0, -11.2, 4.6], [3.2, 1, 4.2], armorGray)
      for (const x of [-2.9, 0, 2.9]) {
        voxelLine(g, [x, -11.9, 8], [x * 1.15, -12.3, 12.6], clawWhite, 1)
        voxelLine(g, [x * 1.15, -12.3, 12.6], [x * 1.24, -12.5, 14], snoutWhite, 0.5)
      }
      if (!rear) {
        // painel vermelho do ombro com luzes laranja/amarelas
        ellipsoid(g, [side * 4, -3.4, 0.6], [1.1, 3.6, 2.5], panelRed)
        ellipsoid(g, [side * 4.7, -3.4, 0.6], [0.7, 2.9, 1.8], panelOrange)
        for (const y of [-1.6, -3.4, -5.2]) g.set(side * 5.3, y, 0.6, panelGlow)
        voxelLine(g, [side * 3.4, -6.8, -2], [side * 5.8, -3.2, -8.5], armorBlack, 1.1)
      } else {
        // placa cinza segmentada da coxa
        ellipsoid(g, [side * 4.4, -3.8, -1.2], [1, 3.8, 3.2], armorLight)
        for (const y of [-1.8, -3.8, -5.8]) {
          voxelLine(g, [side * 5.3, y, -3.6], [side * 5.3, y, 1.2], armorDark, 0.4)
        }
        voxelLine(g, [side * 4, -5.6, -4], [side * 6.4, -2.4, -8.5], armorBlack, 1)
      }
      return g
    }

    // cauda azul longa e pontuda curvando para o lado e subindo
    const tailGrid = new VoxelGrid()
    const tailPath: Array<[number, number, number, number, string]> = [
      [0, 0, -3, 4, crestDark], [2, -1.4, -11, 3.5, crestBlue],
      [5.5, -1.8, -19, 2.8, crestBlue], [9, -0.2, -26, 2, crestBlue],
      [12, 2.2, -32, 1.3, crestLight],
    ]
    for (const [x, y, z, r, color] of tailPath) {
      ellipsoid(tailGrid, [x, y, z], [r, r, 4], color)
    }
    voxelLine(tailGrid, [12, 2.2, -32], [15.5, 6.5, -37], crestLight, 0.55)
    voxelLine(tailGrid, [0, 2.4, -4], [6.4, 0.6, -22.5], crestLight, 0.6)

    return {
      hips, head, jaw,
      front: [add(hips, [5.9, 0, 15], leg(1, false)), add(hips, [-5.9, 0, 15], leg(-1, false))],
      rear: [add(hips, [6.1, 0, -12], leg(1, true)), add(hips, [-6.1, 0, -12], leg(-1, true))],
      tail: add(hips, [0, 3.4, -17.5], tailGrid),
      frontGrip: [0, -11.5, 11],
      mouth: [0, -1, 14],
      guard: [0, 16, 27],
    }
  }, {
    // Lightning Blade: relampago azul/branco saindo da lamina da testa
    grid: new VoxelGrid()
      .box(-1.6, 2.4, -4, 0.4, 4.4, 2, '#2B6FE0')
      .box(-0.4, 0.4, 0, 1.6, 2.4, 5, '#7FD4FF')
      .box(-0.4, -1.6, 4, 0.4, 0.4, 9, '#B7F7FF')
      .box(-0.4, -3.6, 8, 0.4, -1.6, 14, '#2B6FE0')
      .set(0, -4.6, 15, '#F2FBFF'),
    anchor: [0, 30, 30],
    travel: 1.05,
  }, { propScale: 2 })
}
