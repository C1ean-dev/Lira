import { createVoxelBipedProjectile } from './voxelBipedProjectile'
import { createVoxelBipedRig } from './voxelBipedRig'
import { VoxelGrid } from './voxelBuilder'
import { ellipsoid, named, voxelLine, voxelRing } from './voxelSculpt'

const ivory = '#F3E7D2'
const cream = '#FFF2DE'
const furShade = '#C9B7AA'
const leaf = '#5E9C73'
const leafLight = '#8CB78B'
const moss = '#3B715E'
const dark = '#293C43'
const steel = '#939FAD'
const silver = '#CDD3D3'
const sides = [1, -1] as const

function rabbitFace(width: number) {
  const g = ellipsoid(new VoxelGrid(), [0, 2.95, 0], [width, 4.36, 3.81], ivory)
  ellipsoid(g, [0, 0.86, 2.6], [width * 0.74, 2.15, 2.09], cream)
  ellipsoid(g, [0, 0.83, 4.25], [0.91, 0.71, 0.88], '#655360')
  g.set(0, 1, 5, '#86717D').box(-1, -1, 4, 1, -1, 4, '#7B5965')
  const eyeX = Math.floor(width * 0.59)
  for (const side of sides) {
    ellipsoid(g, [side * (eyeX + 0.76), 2.62, 3.18], [1.47, 1.78, 1.32], '#423747')
    g.set(side * eyeX, 2, 4, '#7FA791').set(side * eyeX, 3, 4, '#34424A')
    g.set(side * eyeX, 4, 4, '#FFFAED').set(side * (eyeX + 1), 2, 4, '#34424A')
    g.set(side * (eyeX + 1), 0, 4, leafLight).set(side * (eyeX + 2), 0, 3, leaf)
  }
  return g
}

function rabbitHorn(base = leaf, highlight = leafLight, tip = '#D7DDAB') {
  const g = voxelLine(new VoxelGrid(), [0, 0, 0], [0, 2.71, 0.33], base, 1.34)
  voxelLine(g, [0, 1.09, 0.95], [0, 3.68, -0.24], highlight, 1.05)
  g.set(0, 4, -1, tip)
  return g
}

export function createTerriermonVoxelRig() {
  const size = 0.094
  const fur = '#F6F1D3'
  const furLight = '#FCF9E4'
  const furShade2 = '#E0D9B4'
  const green = '#9DBE7A'
  const greenDark = '#7CA95F'
  const greenPale = '#B9D69A'
  const ink = '#1E2226'

  // Torso em forma de pera, com o lenço triangular verde no peito.
  const torso = ellipsoid(new VoxelGrid(), [0, 2.3, -0.3], [3.1, 3.9, 2.8], fur)
  ellipsoid(torso, [0, 1.7, 0.9], [2.6, 2.8, 2], furLight)
  ellipsoid(torso, [0, 4.9, 0.4], [2.5, 1.5, 2.2], fur)
  for (let row = 0; row < 4; row++) {
    const half = 2 - Math.floor(row / 2)
    torso.box(-half, 5 - row, 3, half, 5 - row, 3, row === 0 ? greenDark : green)
  }
  torso.set(0, 1, 3, green)

  // Cabeça redonda e larga, olhos pretos grandes e redondos, focinho curto.
  const headGrid = ellipsoid(new VoxelGrid(), [0, 2.7, -0.2], [4.7, 4.3, 3.7], fur)
  ellipsoid(headGrid, [0, 0.7, 1.1], [4.3, 2.7, 3.1], furLight)
  ellipsoid(headGrid, [0, 5.6, -0.4], [3.4, 1.9, 2.9], fur)
  for (const side of sides) {
    ellipsoid(headGrid, [side * 3.9, 0.4, 1.4], [1.5, 2, 2.2], fur)
    ellipsoid(headGrid, [side * 2.1, 2.3, 3.3], [1.25, 1.45, 0.85], ink)
    headGrid.set(side * 2 - 1, 3, 4, '#FFFFFF')
  }
  headGrid.set(0, 1, 5, '#4A3F3A')

  // Chifre único, pequeno e pontudo, no meio da testa.
  const horn = new VoxelGrid()
  ellipsoid(horn, [0, 0.4, 0], [1.45, 1.2, 1.4], furShade2)
  voxelLine(horn, [0, 0.6, 0.1], [0, 2.4, -0.5], fur, 1.15)
  voxelLine(horn, [0, 2, -0.4], [0, 3.6, -1], furLight, 0.7)
  horn.set(0, 4, -1, furLight)

  // Orelhas enormes e largas caindo até o chão, com faixas verdes e a
  // ponta verde aberta em três dedos, como na referência oficial.
  const ear = (side: number) => {
    const g = new VoxelGrid()
    const path: Array<[number, number, number]> = [
      [0, 0.6, -0.4], [side * 0.8, -1.6, -0.3], [side * 1.4, -4, -0.1],
      [side * 1.9, -6.4, 0.1], [side * 2.5, -8.8, 0.4], [side * 3.2, -11, 0.8],
      [side * 4, -12.6, 1.1],
    ]
    for (const [x, y, z] of path) ellipsoid(g, [x, y, z], [2.35, 1.95, 1.05], fur)
    ellipsoid(g, [side * 0.2, 1.2, -0.5], [1.9, 1.4, 1.1], fur)
    // Faixas verdes na face frontal da orelha.
    for (const [x, y, z] of [[side * 2.4, -8.2, 1.3], [side * 3.1, -10.3, 1.7]] as const) {
      ellipsoid(g, [x, y, z], [1.35, 0.6, 0.45], green)
    }
    ellipsoid(g, [side * 1.7, -5.6, 1], [1.1, 0.5, 0.4], greenPale)
    // Ponta verde em três dedos achatados, espalhados para fora.
    const base: [number, number, number] = [side * 4.2, -12.8, 1.2]
    ellipsoid(g, base, [1.9, 1.2, 1], green)
    voxelLine(g, base, [side * 7.8, -13.4, 2.6], green, 0.75)
    voxelLine(g, base, [side * 7.5, -11.8, 0.4], greenPale, 0.7)
    voxelLine(g, base, [side * 7.2, -14.1, 1.2], greenDark, 0.7)
    g.set(side * 8, -13, 3, greenPale).set(side * 8, -12, 0, green)
    return g
  }

  const arm = (side: number) => {
    const g = voxelLine(new VoxelGrid(), [0, 0, 0], [side * 0.9, -2.4, 0.5], fur, 1.15)
    ellipsoid(g, [side * 1, -2.8, 0.8], [1.15, 1.1, 1.15], green)
    ellipsoid(g, [side * 1.1, -3.7, 1.1], [1, 0.9, 1.05], furShade2)
    g.set(side * 2, -4, 2, ink)
    return g
  }
  const paw = () => {
    const g = voxelLine(new VoxelGrid(), [0, 0, 0], [0, -3.2, 0.3], fur, 1.35)
    ellipsoid(g, [0, -3.6, 0.7], [1.35, 0.8, 1.5], green)
    ellipsoid(g, [0, -4.5, 1.3], [1.6, 0.95, 1.9], furLight)
    for (const dx of [-1, 1]) g.set(dx, -5, 3, ink)
    return g
  }
  const breath = ellipsoid(new VoxelGrid(), [0, 0, 0.7], [2.42, 2.35, 2.6], '#B7DCAA')
  voxelRing(breath, [0, 0, -1], [2.25, 2.25], '#E6F4C3')
  voxelLine(breath, [0, 0, 0], [0, 0, 4.72], '#F8FFE8', 1.08)

  return createVoxelBipedRig((root, add) => {
    const body = add(root, [0, 5.5, 0], torso)
    const head = add(body, [0, 5.86, 0.36], headGrid)
    named(add(head, [0, 5.1, 2.4], horn), 'forehead-horn')
    return {
      torso: body, head,
      jaw: add(head, [0, -0.9, 1.5], ellipsoid(new VoxelGrid(), [0, 0, 1.5], [2.3, 1, 1.9], furLight)),
      arms: [add(body, [2.7, 3.4, 0.3], arm(1)), add(body, [-2.7, 3.4, 0.3], arm(-1))],
      legs: [add(root, [1.67, 5.5, 0], paw()), add(root, [-1.67, 5.5, 0], paw())],
      wings: [named(add(head, [4.3, 4.14, -0.12], ear(1)), 'floppy-ear'),
        named(add(head, [-4.3, 4.14, -0.12], ear(-1)), 'floppy-ear')],
      tail: add(body, [0, 0.5, -2.6], ellipsoid(new VoxelGrid(), [0, 0, -0.8], [1.4, 1.4, 1.4], fur)),
    }
  }, {
    voxelSize: size, mouth: [0, 0.13, 6.57], chest: [0, 9.11, 8.4], grip: [0, 2.63, 6.82],
    special: createVoxelBipedProjectile({
      grid: breath, size, colors: ['#F3FFE3', '#C1E79D', '#67B187'], joint: 'head',
      origins: [[0, 0.04, 0.53]], range: 0.88, spin: 2.4,
    }),
  })
}

export function createGargomonVoxelRig() {
  const size = 0.075
  const fur = '#F6F1D3'
  const furLight = '#FCF9E4'
  const green = '#A9C97E'
  const greenLight = '#C9E2A4'
  const greenDark = '#82A95C'
  const red = '#B03A2E'
  const ink = '#1E2226'
  const denim = '#3E5F8A'
  const denimDark = '#2C4767'
  const denimLight = '#7E9CC0'
  const brown = '#7A4A2B'
  const brownDark = '#5C3620'
  const gun = '#4A545E'
  const gunLight = '#828D97'
  const gunDark = '#2E353D'

  // Torso creme em forma de pera, com o topo da calça jeans e o cinto.
  const torso = ellipsoid(new VoxelGrid(), [0, 4.2, -0.3], [4.5, 5.2, 3.6], fur)
  ellipsoid(torso, [0, 3.6, 1.2], [3.9, 4.4, 2.9], furLight)
  ellipsoid(torso, [0, 7.6, 0.2], [3.6, 2.2, 3], fur)
  ellipsoid(torso, [0, 0.2, -0.1], [4.7, 2.5, 3.6], denim)
  torso.box(-4, 1, 3, 4, 2, 3, brownDark)
  torso.box(-1, 1, 4, 1, 2, 4, '#C7CCD1')
  torso.set(0, 1, 4, brownDark)

  // Bandoleira marrom diagonal no peito, com balas e fivela prateada.
  const strap = new VoxelGrid()
  voxelLine(strap, [-3.6, 7.6, 3.2], [3.4, 2.2, 3.9], brown, 1.15)
  voxelLine(strap, [-3.6, 7.6, -3.2], [3.4, 2.2, -3.9], brownDark, 1.5)
  for (const [x, y] of [[-3, 7], [-1, 6], [1, 4], [2, 3]] as const) {
    strap.set(x, y, 5, '#C49A4A').set(x, y + 1, 5, '#E0BE74')
  }
  strap.box(2, 2, 4, 4, 4, 4, brownDark)
  strap.box(3, 3, 5, 3, 3, 5, '#C7CCD1')

  // Cabeça verde larga, focinho creme, olhos pretos, losango vermelho na
  // testa e duas listras vermelhas em cada bochecha, como na referência.
  const head = ellipsoid(new VoxelGrid(), [0, 2.9, -0.3], [4.6, 4.2, 3.7], green)
  ellipsoid(head, [0, 5.7, -0.5], [3.5, 1.9, 3], greenLight)
  ellipsoid(head, [0, 0.6, 1.2], [4.2, 2.6, 3.1], furLight)
  ellipsoid(head, [0, 1.6, 2.6], [2.6, 1.7, 1.9], fur)
  for (const side of sides) {
    ellipsoid(head, [side * 4, 0.6, 1.2], [1.5, 2, 2.2], green)
    ellipsoid(head, [side * 2.2, 2.6, 3.3], [1.2, 1.4, 0.85], ink)
    head.set(side * 2 - 1, 3, 4, '#FFFFFF')
    head.set(side * 3, 0, 4, red).set(side * 4, 0, 3, red)
    head.set(side * 3, 1, 4, red).set(side * 4, 1, 3, red)
  }
  head.set(0, 5, 4, red).set(0, 4, 4, red).set(-1, 4, 3, red).set(1, 4, 3, red)
  head.set(0, 2, 5, '#4A3F3A')
  head.box(-1, 0, 4, 1, 0, 4, '#8A5A52')

  // Chifre único verde, pequeno e pontudo, no topo da cabeça.
  const horn = new VoxelGrid()
  ellipsoid(horn, [0, 0.3, 0], [1.5, 1.2, 1.45], greenDark)
  voxelLine(horn, [0, 0.5, 0.1], [0, 2.6, -0.4], green, 1.2)
  voxelLine(horn, [0, 2.2, -0.3], [0, 3.9, -0.9], greenLight, 0.75)
  horn.set(0, 4, -1, greenLight)

  // Orelhas enormes verdes erguidas e abertas como asas de planar, com a
  // ponta creme aberta em três dedos, como na arte oficial.
  const ear = (side: number) => {
    const g = new VoxelGrid()
    const path: Array<[number, number, number]> = [
      [0, 0.4, -0.4], [side * 1.8, 1.6, -0.6], [side * 3.8, 3, -0.8],
      [side * 5.8, 4.4, -0.9], [side * 7.6, 5.8, -0.9],
    ]
    for (const [x, y, z] of path) ellipsoid(g, [x, y, z], [2.9, 2.6, 1.15], green)
    ellipsoid(g, [side * 4.6, 3.6, -0.1], [2.5, 2, 0.85], greenLight)
    const base: [number, number, number] = [side * 8.6, 6.6, -0.9]
    ellipsoid(g, base, [2.4, 2, 1.1], fur)
    voxelLine(g, base, [side * 11.6, 8.8, -0.6], fur, 1.2)
    voxelLine(g, base, [side * 12.2, 6.4, -0.9], furLight, 1.15)
    voxelLine(g, base, [side * 11.4, 4.3, -1.2], fur, 1.15)
    g.set(side * 12, 9, -1, furLight).set(side * 13, 6, -1, furLight)
    return g
  }

  // Perna da calça jeans larga, barra dobrada clara e pé creme grande
  // com garras pretas.
  const boot = (side: number) => {
    const g = new VoxelGrid()
    ellipsoid(g, [side * 0.7, -3.4, 0], [2.6, 4.2, 2.4], denim)
    ellipsoid(g, [side * 0.9, -6.4, 0.2], [2.4, 2.6, 2.2], denimDark)
    voxelLine(g, [side * 2.6, -1.6, 0.8], [side * 3, -6.6, 1], denimLight, 0.8)
    g.box(side - 2, -8, -2, side + 2, -7, 2, denimLight)
    ellipsoid(g, [side * 0.8, -9.2, 1.6], [2.3, 1.3, 2.9], fur)
    ellipsoid(g, [side * 0.8, -8.8, 3.4], [2, 1.1, 1.6], furLight)
    for (const dx of [-2, 0, 2]) g.set(side + dx, -10, 5, ink)
    return g
  }

  // Metralhadora Gatling no braço: corpo cilíndrico escuro, disco frontal
  // com os canos rotativos e tambor lateral de munição.
  const vulcan = (side: number) => {
    const g = new VoxelGrid()
    ellipsoid(g, [side * 0.6, -5.4, 0.4], [3, 3.1, 3.8], gun)
    ellipsoid(g, [side * 0.6, -5.4, 3.1], [3.1, 3.2, 1.9], gunLight)
    voxelRing(g, [side * 0.6, -5.4, 4.8], [2.8, 2.8], gunDark)
    for (const [x, y] of [[0, -3], [2, -4], [2, -6], [0, -7], [-2, -6], [-2, -4]] as const) {
      g.set(side + x, y, 5, ink)
    }
    for (const [x, y] of [[1, -4], [-1, -6], [0, -5]] as const) {
      voxelLine(g, [side + x, y, 4.6], [side + x, y, 7.6], gunLight, 0.85)
      g.set(side + x, y, 8, gunDark)
    }
    ellipsoid(g, [side * 3.2, -5.8, 0.6], [1.5, 2.2, 2.4], gunDark)
    voxelLine(g, [side * 0.6, -2.9, -0.6], [side * 0.6, -2.9, 2.8], gunLight, 0.8)
    g.set(side, -3, 3, red)
    return g
  }
  const shot = voxelLine(new VoxelGrid(), [0, 0, -2], [0, 0, 5.65], '#F7F7C8', 1.04)
  voxelLine(shot, [-2, 0, -1.1], [2, 0, -1.1], '#9BDCC7')

  return createVoxelBipedRig((root, add) => {
    const body = add(root, [0, 10.5, -0.16], torso)
    const face = add(body, [0, 8.07, 0.65], head)
    named(add(body, [0, 0, 0.12], strap), 'ammo-bandolier')
    named(add(face, [0, 6.2, 1.6], horn), 'forehead-horn')
    const arm = (side: number) => {
      const upper = voxelLine(new VoxelGrid(), [0, 0, 0], [side * 1.1, -4.6, 0.6], fur, 2)
      ellipsoid(upper, [side * 0.5, -2.2, 0.3], [1.9, 2.4, 1.9], furLight)
      const shoulder = add(body, [side * 4.4, 6.6, 0.2], upper)
      named(add(shoulder, [0, 0, 0.18], vulcan(side)), 'twin-vulcan')
      return shoulder
    }
    return {
      torso: body, head: face,
      jaw: add(face, [0, -0.65, 1.46], ellipsoid(new VoxelGrid(), [0, 0, 1.55], [2.45, 1.14, 2.07], furLight)),
      arms: [arm(1), arm(-1)],
      legs: [named(add(root, [2.5, 10.5, -0.16], boot(1)), 'denim-leg'),
        named(add(root, [-2.5, 10.5, -0.16], boot(-1)), 'denim-leg')],
      wings: [named(add(face, [3.6, 4.6, -0.5], ear(1)), 'gliding-ear'),
        named(add(face, [-3.6, 4.6, -0.5], ear(-1)), 'gliding-ear')],
      tail: add(body, [0, 1.2, -3.2], ellipsoid(new VoxelGrid(), [0, 0, -0.8], [1.5, 1.5, 1.5], fur)),
    }
  }, {
    voxelSize: size, mouth: [0, 0.09, 7.31], chest: [0, 13.2, 8.82], grip: [0, 1.48, 7.93],
    special: createVoxelBipedProjectile({
      grid: shot, size, colors: ['#FFFACA', '#AFDDD0', '#70B39C'], joint: 'torso',
      origins: [[0.43, 0.43, 0.55], [-0.43, 0.4, 0.52], [0.43, 0.43, 0.57], [-0.43, 0.4, 0.54]],
      range: 0.76,
    }),
  })
}

export function createRapidmonVoxelRig() {
  const size = 0.064
  const green = '#58B368'
  const greenLight = '#8BD47E'
  const greenDark = '#2E7D52'
  const cream = '#F6F1D3'
  const creamLight = '#FCF9E4'
  const silver = '#C7CCD1'
  const silverDark = '#8A939C'
  const darkMetal = '#3A4149'
  const red = '#C0392B'
  const redLight = '#E05A3A'

  // Torso de armadura verde: peitoral com triângulo vermelho, cintura
  // creme exposta e saia de quadril verde larga com triângulo maior,
  // como na arte oficial (silhueta de poodle tosado).
  const torso = ellipsoid(new VoxelGrid(), [0, 5.6, 0], [4.1, 4.4, 3.2], green)
  ellipsoid(torso, [0, 7.2, 0.7], [3.7, 3, 2.9], greenLight)
  ellipsoid(torso, [0, 2.2, 0.2], [2.7, 2.2, 2.3], cream)
  ellipsoid(torso, [0, -1.6, 0], [4.9, 4.3, 3.7], green)
  ellipsoid(torso, [0, -0.4, 1.4], [4.2, 3.4, 2.8], greenLight)
  torso.box(-4, 3, 3, 4, 3, 3, silverDark)
  // Triângulos vermelhos do peito e do quadril.
  torso.box(-1, 6, 4, 1, 6, 4, red).set(0, 5, 4, redLight)
  torso.box(-1, 0, 5, 1, 0, 5, red).box(-2, -1, 5, 2, -1, 5, redLight)
  torso.box(-1, -2, 5, 1, -2, 5, red).set(0, -3, 5, red)

  // Protetor de pescoço prateado que fecha em batalha.
  const collar = new VoxelGrid()
  voxelRing(collar, [0, 0, 0], [3.4, 3], silver)
  voxelRing(collar, [0, 1, 0], [3.1, 2.7], silverDark)
  collar.box(-1, 0, 3, 1, 1, 3, silver)

  // Cabeça pequena de capacete verde, focinho creme, olhos azuis e
  // crista pontuda central.
  const head = ellipsoid(new VoxelGrid(), [0, 2.4, -0.3], [3.3, 3.6, 3.1], green)
  ellipsoid(head, [0, 4.4, -0.5], [2.7, 2, 2.6], greenLight)
  ellipsoid(head, [0, 0.5, 1.3], [2.9, 2.2, 2.4], creamLight)
  ellipsoid(head, [0, 1.1, 2.7], [1.7, 1.3, 1.5], cream)
  for (const side of sides) {
    ellipsoid(head, [side * 1.9, 2.7, 2.5], [1.05, 1.5, 0.8], '#2E6DA4')
    head.set(side * 2, 3, 3, '#BFE3F5').set(side * 2, 2, 3, '#1B3A5C')
    ellipsoid(head, [side * 3.2, 3.4, -0.4], [1.3, 1.6, 1.5], cream)
  }
  head.set(0, 1, 4, '#4A3F3A')
  head.box(-1, 0, 4, 1, 0, 4, '#8A5A52')
  voxelLine(head, [0, 5.4, 0.6], [0, 9.2, -0.6], green, 1.5)
  voxelLine(head, [0, 8.4, -0.4], [0, 10.6, -1.2], greenLight, 0.85)
  head.set(0, 11, -1, greenLight)

  // Orelhas-radar enormes: três lâminas verdes segmentadas abertas em
  // leque para cima e para os lados, cada uma com a ponta vermelha.
  const radarEar = (side: number) => {
    const g = new VoxelGrid()
    const blades: Array<{ dy: number; len: number; y0: number }> = [
      { dy: 8.6, len: 13, y0: 1.6 }, { dy: 5.4, len: 14.5, y0: 0.4 }, { dy: 2, len: 13.5, y0: -0.8 },
    ]
    for (const { dy, len, y0 } of blades) {
      const steps = 6
      for (let i = 0; i <= steps; i++) {
        const t = i / steps
        const x = side * (1 + len * t)
        const y = y0 + dy * t
        const color = t > 0.86 ? red : t > 0.74 ? redLight : i % 2 ? green : greenLight
        ellipsoid(g, [x, y, -0.6 - t], [2.6 - t * 0.8, 1.6 - t * 0.4, 0.95], color)
      }
      g.set(side * Math.round(1 + len + 1), Math.round(y0 + dy), -2, red)
    }
    ellipsoid(g, [side * 0.6, 0.4, -0.4], [2, 2.2, 1.6], cream)
    return g
  }

  // Revólver das costas: tambor cilíndrico escuro com anel prateado e
  // bocas dos canos, visível de costas e de lado.
  const revolver = ellipsoid(new VoxelGrid(), [0, 0, -1.6], [3.4, 3.4, 3.4], darkMetal)
  ellipsoid(revolver, [0, 0, -3.8], [3, 3, 1.8], silverDark)
  voxelRing(revolver, [0, 0, -5.2], [2.7, 2.7], silver)
  for (const [x, y] of [[0, 2], [2, 1], [2, -1], [0, -2], [-2, -1], [-2, 1]] as const) {
    revolver.set(x, y, -6, '#14181D')
  }
  revolver.set(0, 0, -6, red)

  // Braço: ombreira prateada grande com aro verde, braço fino escuro e
  // canhão de antebraço prateado cônico com boca verde, furo escuro e
  // três espinhos vermelhos ao redor.
  const armPod = (side: number) => {
    const g = new VoxelGrid()
    ellipsoid(g, [side * 1.2, 0.6, 0], [3.3, 2.7, 3.2], silver)
    ellipsoid(g, [side * 1.2, 1.9, 0.4], [3.1, 1.9, 3], '#E4E8EB')
    ellipsoid(g, [side * 1.2, -1.9, 0], [3.7, 1.1, 3.5], greenDark)
    voxelLine(g, [side * 1.4, -2.4, 0.2], [side * 2.2, -6.4, 0.8], darkMetal, 1.5)
    ellipsoid(g, [side * 2.4, -8.6, 1.1], [2.7, 3.6, 2.9], silver)
    ellipsoid(g, [side * 2.4, -10.6, 1.4], [2.9, 2.2, 3], silverDark)
    ellipsoid(g, [side * 2.4, -12, 1.6], [3, 1.9, 3.1], green)
    voxelRing(g, [side * 2.4, -13.2, 1.6], [2.2, 2.2], greenDark)
    g.set(side * 2, -14, 2, '#14181D').set(side * 3, -14, 2, '#14181D')
    g.set(side * 2, -14, 1, '#14181D').set(side * 3, -14, 1, '#14181D')
    for (const [dx, dz] of [[0, 3.4], [3.2, -1.6], [-3.2, -1.6]] as const) {
      voxelLine(g, [side * 2.4 + dx * 0.7, -12.4, 1.6 + dz * 0.7],
        [side * 2.4 + dx, -14.6, 1.6 + dz], red, 1.05)
      g.set(Math.round(side * 2.4 + dx), -15, Math.round(1.6 + dz), redLight)
    }
    return g
  }

  // Perna longa: coxa creme grossa, anel prateado no joelho, canela
  // verde e pé prateado pontudo em garra.
  const boot = (side: number) => {
    const g = new VoxelGrid()
    ellipsoid(g, [side * 0.8, -3.2, 0.2], [2.9, 4.4, 2.7], cream)
    ellipsoid(g, [side * 0.9, -5.4, 0.8], [2.5, 2.8, 2.4], creamLight)
    voxelRing(g, [side * 0.9, -8.6, 0.6], [2.5, 2.3], silver)
    g.box(side - 2, -9, -2, side + 3, -9, 3, silverDark)
    ellipsoid(g, [side * 0.9, -10.8, 0.4], [2.1, 2.2, 2.1], green)
    ellipsoid(g, [side * 0.9, -11.9, 1.8], [2.2, 1.5, 3.2], silver)
    voxelLine(g, [side * 0.9, -12.3, 3.4], [side * 0.9, -12.6, 6.4], silver, 1.5)
    g.set(side, -13, 7, silverDark)
    voxelLine(g, [side * 2.8, -11, -0.6], [side * 3.6, -12.6, -1.8], silverDark, 1)
    return g
  }

  const missile = ellipsoid(new VoxelGrid(), [0, 0, 0.34], [1.17, 1.14, 3.31], '#D7EBD8')
  voxelLine(missile, [0, 0, 2.68], [0, 0, 5.48], redLight, 1.06)
  missile.box(-2, 0, -2, 2, 0, -1, green)

  return createVoxelBipedRig((root, add) => {
    const body = add(root, [0, 12.8, 0], torso)
    add(body, [0, 8.6, 0.2], collar)
    const face = add(body, [0, 9.4, 0.5], head)
    named(add(body, [0, 6.4, -2.6], revolver), 'back-revolver')
    return {
      torso: body, head: face,
      jaw: add(face, [0, -0.55, 1.6], ellipsoid(new VoxelGrid(), [0, 0, 1.5], [2.3, 1, 1.8], creamLight)),
      arms: [named(add(body, [5.3, 7.4, 0.2], armPod(1)), 'arm-missile-pod'),
        named(add(body, [-5.3, 7.4, 0.2], armPod(-1)), 'arm-missile-pod')],
      legs: [add(root, [2.7, 14.5, -0.2], boot(1)), add(root, [-2.7, 14.5, -0.2], boot(-1))],
      wings: [named(add(face, [3.1, 3.8, -0.6], radarEar(1)), 'radar-ear'),
        named(add(face, [-3.1, 3.8, -0.6], radarEar(-1)), 'radar-ear')],
    }
  }, {
    voxelSize: size, mouth: [0, 0.1, 7.2], chest: [0, 16.4, 8.6], grip: [0, 0.6, 8],
    special: createVoxelBipedProjectile({
      grid: missile, size, colors: ['#E3F4C8', '#ADDCA7', '#77BB98'], joint: 'torso',
      origins: [[0.48, 0.2, 0.35], [-0.48, 0.2, 0.35], [0, 0.55, -0.4]], range: 0.91, arc: 0.15,
    }),
  })
}

export function createMegaGargomonVoxelRig() {
  const size = 0.062
  const green = '#4DB33D'
  const greenLight = '#7ED957'
  const greenDark = '#2E7D32'
  const greenDeep = '#1F5C2E'
  const yellow = '#F7E26B'
  const cream = '#F6F1D3'
  const silver = '#C9CED6'
  const silverDark = '#8A939C'
  const darkMetal = '#343A42'
  const ink = '#1E2226'
  const red = '#C0392B'

  // Torso gigante de armadura verde viva: peitoral largo com o emblema
  // amarelo de ursinho, cintura prateada com cinto e a saia/avental
  // verde com o painel escuro e o símbolo branco do Terriermon.
  const torso = ellipsoid(new VoxelGrid(), [0, 6.4, -0.4], [6.9, 4.3, 4.1], green)
  ellipsoid(torso, [0, 7.6, 0.8], [6.2, 3.2, 3.6], greenLight)
  ellipsoid(torso, [0, 4.4, 1.2], [5.6, 2.6, 3.2], green)
  ellipsoid(torso, [0, 1.9, 0.2], [4.7, 2.5, 3.5], silver)
  ellipsoid(torso, [0, 1.2, 1.4], [4.2, 1.9, 2.7], silverDark)
  torso.box(-5, 0, -3, 5, 0, 4, darkMetal)
  torso.box(-1, 0, 4, 1, 0, 4, silver)
  torso.set(0, 0, 5, ink)
  // Emblema amarelo no peito, com olhinhos e focinho.
  ellipsoid(torso, [0, 5.2, 4.1], [1.9, 1.9, 0.9], yellow)
  torso.set(-1, 6, 5, ink).set(1, 6, 5, ink).set(0, 5, 5, ink)
  // Rebites prateados do peitoral.
  for (const side of sides) {
    torso.set(side * 5, 8, 3, silver).set(side * 6, 6, 3, silverDark)
    torso.set(side * 4, 3, 4, silver)
  }
  // Saia de placas verdes ao redor do quadril.
  for (let row = 0; row < 6; row++) {
    const y = -1 - row
    const half = 5 + Math.floor(row / 2)
    torso.box(-half, y, 3, half, y, 3, row % 2 ? green : greenLight)
    torso.box(-half, y, -3, half, y, -3, greenDark)
    torso.box(-half, y, -2, -half, y, 2, green)
    torso.box(half, y, -2, half, y, 2, green)
  }
  // Painel frontal escuro afunilado com o símbolo branco.
  for (let row = 0; row < 8; row++) {
    const y = -1 - row
    const half = row < 5 ? 3 : 3 - (row - 4)
    torso.box(-half, y, 4, half, y, 4, greenDeep)
  }
  torso.set(0, -8, 4, greenDeep)
  // Símbolo: orelhas, cabeça e corpo do Terriermon em branco.
  torso.set(-2, -2, 5, cream).set(2, -2, 5, cream)
  torso.set(-1, -3, 5, cream).set(0, -3, 5, cream).set(1, -3, 5, cream)
  torso.box(0, -6, 5, 0, -4, 5, cream)
  torso.set(-1, -5, 5, cream).set(1, -5, 5, cream).set(0, -7, 5, cream)

  // Cabeça pequena de capacete verde dentro da armadura: focinho creme
  // de ursinho, olhos escuros, antena central vermelha e as orelhas
  // horizontais prateadas com ponta vermelha.
  const head = ellipsoid(new VoxelGrid(), [0, 2.3, -0.2], [3.3, 3.1, 3.1], green)
  ellipsoid(head, [0, 4.1, -0.5], [2.8, 1.9, 2.7], greenLight)
  ellipsoid(head, [0, 0.7, 1.9], [2.5, 1.8, 2], cream)
  ellipsoid(head, [0, 1.2, 3.4], [1.4, 1, 1.1], '#FFF8E6')
  head.set(0, 1, 5, ink).box(-1, 0, 4, 1, 0, 4, '#8A5A52')
  for (const side of sides) {
    ellipsoid(head, [side * 1.9, 2.9, 2.6], [0.95, 1.25, 0.75], ink)
    head.set(side * 2, 3, 3, '#FFFFFF')
    voxelLine(head, [side * 2.8, 3.6, -0.2], [side * 5.6, 3.9, -0.6], green, 1.0)
    voxelLine(head, [side * 5.4, 3.9, -0.6], [side * 6.4, 3.95, -0.7], silver, 0.95)
    voxelLine(head, [side * 6.2, 3.9, -0.6], [side * 7.6, 4, -0.8], red, 0.9)
    head.set(side * 8, 4, -1, red)
  }
  voxelLine(head, [0, 5.2, -0.3], [0, 7.6, -0.7], greenDark, 0.95)
  voxelLine(head, [0, 7.2, -0.6], [0, 8.8, -0.9], red, 0.7)
  head.set(0, 9, -1, red)

  // Orelhas longas em lâmina, abertas para trás e para os lados como
  // asas de planar, com a ponta vermelha.
  const flightEar = (side: number) => {
    const g = new VoxelGrid()
    const path: Array<[number, number, number]> = [
      [0, 0.4, -0.5], [side * 2.4, 1.2, -1.8], [side * 4.8, 1.9, -3.2],
      [side * 6.8, 2.6, -4.8], [side * 8.6, 3.2, -6.2],
    ]
    for (const [x, y, z] of path) ellipsoid(g, [x, y, z], [2.3, 0.95, 0.85], green)
    ellipsoid(g, [side * 4.8, 2.4, -3.2], [2.2, 0.8, 0.8], greenLight)
    voxelLine(g, [side * 8.6, 3.2, -6.2], [side * 10.4, 3.7, -7.2], red, 0.8)
    g.set(side * 11, 4, -7, red)
    return g
  }

  // Lançador de mísseis do ombro: cilindro verde enorme apontando para
  // a frente, tampa amarela com a carinha de ursinho e aro escuro.
  const missile = (side: number) => {
    const g = ellipsoid(new VoxelGrid(), [0, 1.8, -0.6], [4.1, 4.1, 5.6], green)
    ellipsoid(g, [0, 2.6, 0.6], [3.8, 3.5, 4.6], greenLight)
    ellipsoid(g, [0, 1.8, -5.2], [3.5, 3.5, 1.6], greenDark)
    voxelRing(g, [0, 1.8, 4.4], [3.8, 3.8], darkMetal)
    ellipsoid(g, [0, 1.8, 4.9], [3.5, 3.5, 1.3], yellow)
    g.set(-1, 3, 6, ink).set(1, 3, 6, ink).set(0, 2, 6, ink)
    for (const [x, y] of [[-3, 4], [3, 4], [-3, 0], [3, 0]] as const) g.set(x, y, 5, silverDark)
    voxelLine(g, [side * 3.6, 4.6, 1], [side * 3.9, 4.2, -3.6], greenDark, 0.9)
    g.set(side * 4, 2, 2, silver).set(side * 4, 0, -1, silverDark)
    return g
  }

  // Braço prateado com a manopla-revólver escura gigante: tambor com
  // bocas de cano ao redor e o punho verde no centro.
  const gauntlet = (side: number) => {
    const g = voxelLine(new VoxelGrid(), [0, 0, 0], [side * 0.8, -4.6, 0.4], silver, 2.2)
    ellipsoid(g, [side * 0.9, -3.4, 0.5], [2.5, 2.4, 2.5], silverDark)
    ellipsoid(g, [side * 1.1, -7.4, 1], [3.9, 3.9, 3.9], darkMetal)
    ellipsoid(g, [side * 1.1, -7.4, 3.6], [3.5, 3.5, 1.8], '#454D57')
    voxelRing(g, [side * 1.1, -7.4, 5], [3.1, 3.1], silverDark)
    for (const [dx, dy] of [[0, 2], [2, 1], [2, -1], [0, -2], [-2, -1], [-2, 1]] as const) {
      g.set(Math.round(side * 1.1) + dx, -7 + dy, 5, ink)
    }
    ellipsoid(g, [side * 1.1, -7.4, 5.2], [1.7, 1.7, 1.2], green)
    g.set(Math.round(side * 1.1) - 1, -6, 6, greenLight)
    g.set(Math.round(side * 1.1) + 1, -8, 6, greenDark)
    return g
  }

  // Perna: coxa creme, caneleira verde enorme, tornozeleira escura com
  // espinhos e pé-pata verde com três garras pretas.
  const boot = (side: number) => {
    const g = ellipsoid(new VoxelGrid(), [0, -1.8, 0], [2.7, 3.4, 2.7], cream)
    ellipsoid(g, [0, -3.6, 0.6], [2.4, 2.4, 2.4], '#FFF8E6')
    ellipsoid(g, [0, -6.8, 0.4], [3.5, 3.9, 3.3], green)
    ellipsoid(g, [0, -5.6, 1.6], [3.1, 3, 2.6], greenLight)
    g.box(-3, -10, -3, 3, -10, 4, darkMetal)
    g.box(-3, -9, -2, 3, -9, 3, '#454D57')
    for (const [dx, dz] of [[-3, 1], [3, 1], [-2, 4], [2, 4], [0, -3]] as const) {
      voxelLine(g, [dx, -10, dz], [dx * 1.5, -10.6, dz + (dz > 0 ? 1 : -1)], silverDark, 0.75)
    }
    ellipsoid(g, [0, -10.4, 2.2], [3.3, 1.5, 4.1], green)
    for (const dx of [-2, 0, 2]) {
      voxelLine(g, [dx, -10.6, 5.2], [dx * 1.25, -11, 7.8], ink, 0.95)
      g.set(Math.round(dx * 1.25), -11, 8, ink)
    }
    g.set(side * 3, -6, 3, silver)
    return g
  }

  const burst = voxelLine(new VoxelGrid(), [0, 0, -2], [0, 0, 5.9], '#FFE8B1', 1.14)
  voxelRing(burst, [0, 0, 0], [1.67, 1.55], '#F2A46B')

  return createVoxelBipedRig((root, add) => {
    const body = add(root, [0, 13.6, -0.42], torso)
    const headNode = add(body, [0, 10.1, 0.5], head)
    const arm = (side: number) => {
      named(add(body, [side * 7.9, 6.9, -0.3], missile(side)), 'shoulder-missile')
      return named(add(body, [side * 7.6, 3.9, 0.3], gauntlet(side)), 'gun-gauntlet')
    }
    return {
      torso: body, head: headNode,
      jaw: add(headNode, [0, -0.4, 1.7], ellipsoid(new VoxelGrid(), [0, 0, 2], [2.2, 0.95, 1.9], cream)),
      arms: [arm(1), arm(-1)],
      legs: [add(root, [3.7, 11.5, -0.4], boot(1)), add(root, [-3.7, 11.5, -0.4], boot(-1))],
      wings: [named(add(headNode, [2.9, 3.2, -1.6], flightEar(1)), 'wing-ear'),
        named(add(headNode, [-2.9, 3.2, -1.6], flightEar(-1)), 'wing-ear')],
    }
  }, {
    voxelSize: size, mouth: [0, 0.08, 7.36], chest: [0, 15.05, 11.01], grip: [0, 0.85, 9.22],
    special: createVoxelBipedProjectile({
      grid: burst, size, colors: ['#FFF4D0', '#F4B97A', '#DB8064'], joint: 'torso',
      origins: [[0.46, 0.4, 0.54], [-0.46, 0.4, 0.52], [0.4, 0.7, 0.46], [-0.4, 0.7, 0.46]], range: 0.81,
    }),
  })
}
