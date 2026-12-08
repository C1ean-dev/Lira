import { createRoundVoxelRig } from './koromonModel'
import { createVoxelBipedProjectile } from './voxelBipedProjectile'
import { createVoxelBipedRig } from './voxelBipedRig'
import { VoxelGrid } from './voxelBuilder'
import { ellipsoid, named, voxelLine } from './voxelSculpt'
import { createVoxelWolfRig } from './voxelWolfRig'

// Bukamon desenhado em grade 2x mais fina (voxel 0,0625), fiel à folha
// de referência do anime: corpo cinza-arroxeado de cavalo-marinho, cabeça
// grande com focinho, olhos azuis enormes, presinhas, barriga branca oval,
// nadadeiras longas pendendo dos lados, cauda curvando para cima atrás e
// crista de chama laranja varrendo para trás no topo da cabeça.
export function createBukamonVoxelRig() {
  const skin = '#B39A9C'
  const skinLight = '#C6B1AE'
  const skinDark = '#977E84'
  const belly = '#FAF6F0'
  const bellyShade = '#D5E3EC'
  const flame = '#F58220'
  const flameLight = '#FFA62B'
  const flameDark = '#E85D04'
  const eyeOutline = '#33262E'
  const eyeDark = '#0B3D91'
  const eyeBlue = '#1D6FD1'
  const eyeBright = '#4FA3E8'
  const pupil = '#0A1420'
  const white = '#FFFFFF'
  const mouthLine = '#6E4A4A'
  const tongue = '#E87A8A'

  // z da superfície frontal em (x, y), a partir dos elipsoides principais
  const frontZ = (x: number, y: number): number => {
    const head = 0.5 + 6.8 * Math.sqrt(Math.max(0, 1 - (x / 8) ** 2 - ((y - 16) / 6.2) ** 2))
    const snout = 5.2 + 3.2 * Math.sqrt(Math.max(0, 1 - (x / 4.8) ** 2 - ((y - 14.2) / 3.2) ** 2))
    const brow = -0.5 + 4.8 * Math.sqrt(Math.max(0, 1 - (x / 5) ** 2 - ((y - 19.5) / 2.8) ** 2))
    return Math.round(Math.max(head, snout, brow))
  }

  // tronco afunilando para a cauda, pescoço curto e cabeça grande
  const body = ellipsoid(new VoxelGrid(), [0, 7, -0.5], [6.2, 7, 5.8], skin)
  ellipsoid(body, [0, 4, -3], [5, 4, 5], skin)
  ellipsoid(body, [0, 11.5, 0], [4.5, 3, 4.5], skin)
  ellipsoid(body, [0, 16, 0.5], [8, 6.2, 6.8], skin)
  ellipsoid(body, [0, 19.5, -0.5], [5, 2.8, 4.8], skin)
  // focinho claro e bochechas
  ellipsoid(body, [0, 14.2, 5.2], [4.8, 3.2, 3.2], skinLight)
  for (const side of [-1, 1] as const) {
    ellipsoid(body, [side * 5.5, 13.5, 3.5], [3, 2.8, 3], skinLight)
  }
  // barriga branca oval com sombra azulada embaixo
  ellipsoid(body, [0, 6, 2.2], [4, 5, 4.2], belly)
  ellipsoid(body, [0, 2.4, 2], [3.4, 2.2, 3.6], bellyShade)

  // nadadeiras longas e achatadas pendendo dos ombros até o chão,
  // pontas afiadas (vista frontal da folha)
  for (const side of [-1, 1] as const) {
    const flipper: Array<[number, number, number, number, number, number]> = [
      // x, y, z, rx, ry, rz ao longo da nadadeira
      [5.5, 10.5, 1, 2.2, 2.6, 1.7],
      [7, 8, 1.5, 2.4, 3, 1.6],
      [8.2, 5.5, 2, 2.2, 3, 1.5],
      [9, 3, 2.4, 1.8, 2.6, 1.3],
      [9.6, 1.2, 2.6, 1.2, 1.8, 1.1],
    ]
    for (const [x, y, z, rx, ry, rz] of flipper) {
      ellipsoid(body, [side * x, y, z], [rx, ry, rz], skin)
      ellipsoid(body, [side * (x + 0.4), y - ry * 0.45, z + 0.5], [rx * 0.8, ry * 0.5, rz * 0.85], skinDark)
    }
    body.set(side * 10, 0, 2.6, skinDark)
  }

  // cauda curvando para trás e para cima, ponta afiada
  const tail: Array<[number, number, number, number, number, number]> = [
    [0, 4.5, -6.5, 3.4, 3, 3],
    [0, 4, -9.5, 2.4, 2.4, 2.6],
    [0, 5, -12, 1.6, 2, 2],
    [0, 6.8, -13.5, 1.1, 1.8, 1.4],
    [0, 8.8, -14, 0.7, 1.4, 1],
  ]
  for (const [x, y, z, rx, ry, rz] of tail) {
    ellipsoid(body, [x, y, z], [rx, ry, rz], skin)
  }
  body.set(0, 10.5, -14, skinDark)

  // crista de chama laranja: lâmina fina no plano sagital varrendo da
  // testa para trás e para cima, com línguas de fogo onduladas
  const flamePath: Array<[number, number, number]> = [
    // y, z, raio ao longo da chama
    [21, 3.5, 1.7],
    [23, 2, 2],
    [25, 0, 1.9],
    [26.5, -2.5, 1.6],
    [27.5, -5, 1.2],
    [28, -7.5, 0.7],
  ]
  for (let i = 0; i < flamePath.length - 1; i++) {
    const [y1, z1, r1] = flamePath[i]
    const [y2, z2, r2] = flamePath[i + 1]
    const steps = Math.max(2, Math.ceil(2 * Math.max(Math.abs(y2 - y1), Math.abs(z2 - z1))))
    for (let s = 0; s <= steps; s++) {
      const t = s / steps
      const y = y1 + (y2 - y1) * t
      const z = z1 + (z2 - z1) * t
      const r = r1 + (r2 - r1) * t
      ellipsoid(body, [Math.sin(y * 1.4) * 0.5, y, z], [1.1, r, r], flame)
      ellipsoid(body, [Math.sin(y * 1.4) * 0.5, y + r * 0.35, z + 0.3], [1.1, r * 0.6, r * 0.6], flameLight)
    }
  }
  // línguas secundárias de fogo nas bordas da crista
  voxelLine(body, [0, 23.5, 0.5], [0, 25.5, -1.5], flameDark, 0.8)
  voxelLine(body, [0, 25, -3], [0, 26.8, -5.5], flameDark, 0.7)
  body.set(0, 28.5, -8.5, flameLight)

  // olhos azuis enormes e redondos, pupila, brilhos e contorno escuro
  for (const side of [-1, 1] as const) {
    const cx = side * 4.3
    const rows: Array<[number, number]> = [
      [20, 1],
      [19, 2],
      [18, 2.5],
      [17, 2.5],
      [16, 2],
      [15, 1],
    ]
    for (const [y, half] of rows) {
      for (let dx = -Math.floor(half); dx <= Math.floor(half); dx++) {
        const x = Math.round(cx + dx)
        const edge = (Math.abs(dx) >= half - 0.5 && y >= 17 && y <= 19) || y === 20 || y === 15
        const color = edge ? eyeOutline : y >= 19 ? eyeDark : y >= 17 ? eyeBlue : eyeBright
        body.set(x, y, frontZ(x, y), color)
      }
    }
    const px = Math.round(cx)
    for (const y of [17, 18]) body.set(px, y, frontZ(px, y), pupil)
    body.set(px - side, 19, frontZ(px - side, 19), white)
    body.set(px + side, 16, frontZ(px + side, 16), white)
  }

  // narinas no focinho e sorriso largo com presinhas brancas
  for (const side of [-1, 1] as const) {
    body.set(side * 1.5, 15.2, frontZ(side * 1.5, 15.2), skinDark)
  }
  const grin: Array<[number, number]> = [
    [-6, 14], [-5, 13.5], [-4, 13.2], [-3, 13], [-2, 13], [-1, 13],
    [0, 13], [1, 13], [2, 13], [3, 13], [4, 13.2], [5, 13.5], [6, 14],
  ]
  for (const [x, y] of grin) body.set(x, Math.round(y), frontZ(x, Math.round(y)), mouthLine)
  for (const fx of [-4, -2, 2, 4]) {
    body.set(fx, 12, frontZ(fx, 12), white)
    body.set(fx, 11, frontZ(fx, 11), white)
  }

  // queixo/língua encaixados sob o sorriso (âncora do rig redondo)
  const jaw = new VoxelGrid()
  ellipsoid(jaw, [0, 7.2, 0.6], [3.4, 1.6, 2.6], skinLight)
  jaw.box(-2, 7.8, -0.5, 2, 7.8, 1, tongue)

  return createRoundVoxelRig({
    body,
    jaw,
    voxelSize: 0.0625,
    groundLift: -0.03125,
    bubbleColors: ['#FFFFFF', '#BAE6FD', '#38BDF8'],
    bubbleTravel: 7.5,
  })
}

// Gomamon redesenhado em grade 2x mais fina (voxel 0,0395), fiel à folha
// de referência do anime: foquinha branca de cabeça grande, olhos
// verde-amarelados enormes, V roxo na testa, marcas roxas de sobrancelha
// e bochecha, orelhas pontudas de ponta roxa, crista laranja espetada do
// topo da cabeça até a nuca, focinho com boca em ω e presinhas, manchas
// roxas ovais no dorso, nadadeiras brancas com mancha roxa e três garras
// pretas enormes, cauda longa afunilando e subindo atrás.
export function createGomamonVoxelRig() {
  const fur = '#F7F3EE'
  const cream = '#FBF6EC'
  const shade = '#DCE3EE'
  const purple = '#8E6FB8'
  const purpleDeep = '#75579E'
  const crestBase = '#C7431B'
  const crest = '#E85D1F'
  const crestTip = '#F58220'
  const claw = '#211D2B'
  const outline = '#2A2433'
  const eyeTop = '#7FA32E'
  const eyeMid = '#A8C93F'
  const eyeLow = '#C9DE6B'
  const pupil = '#141A0E'
  const white = '#FFFFFF'
  const mouthLine = '#6E4A4A'
  const mouthIn = '#7A3B47'
  const tongue = '#E87A8A'

  type Pt = readonly [number, number, number]
  // lâmina afunilada entre dois pontos (orelhas, espinhos da crista, garras)
  const blade = (
    grid: VoxelGrid, from: Pt, to: Pt, width: number,
    color: string, tipColor: string, flat = 0.6, tipAt = 0.72
  ) => {
    const steps = Math.max(2, Math.ceil(2.2 * Math.hypot(to[0] - from[0], to[1] - from[1], to[2] - from[2])))
    for (let i = 0; i <= steps; i++) {
      const t = i / steps
      const r = Math.max(0.55, width * (1 - t * 0.78))
      ellipsoid(
        grid,
        [from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t, from[2] + (to[2] - from[2]) * t],
        [r, r, r * flat],
        t > tipAt ? tipColor : color
      )
    }
    return grid
  }
  const repaint = (grid: VoxelGrid, test: (x: number, y: number, z: number) => string | null) => {
    for (const cell of grid.toCells()) {
      const color = test(cell.x, cell.y, cell.z)
      if (color) grid.set(cell.x, cell.y, cell.z, color)
    }
    return grid
  }
  const inEllipsoid = (x: number, y: number, z: number, c: Pt, r: Pt) =>
    ((x - c[0]) / r[0]) ** 2 + ((y - c[1]) / r[1]) ** 2 + ((z - c[2]) / r[2]) ** 2 <= 1

  // corpo de foca: peito erguido, dorso afunilando para a cauda
  const hips = ellipsoid(new VoxelGrid(), [0, 1.5, 0], [8.5, 7, 15], fur)
  ellipsoid(hips, [0, 3, 9], [8, 6.5, 8], fur)
  ellipsoid(hips, [0, 5, 13], [6.5, 5, 6], fur)
  ellipsoid(hips, [0, 1, -11], [7.5, 6, 7], fur)
  ellipsoid(hips, [0, -3.5, 2], [7, 4, 13], shade)
  // manchas roxas ovais no dorso e nas laterais da garupa (vista de costas)
  const spots: Array<[Pt, Pt]> = [
    [[6.8, 4.8, -4.5], [1.9, 2.2, 3]],
    [[7.4, 1.2, -10.5], [1.8, 2.1, 2.7]],
    [[6, 5.8, -12], [1.9, 1.9, 2.6]],
    [[7.6, -0.8, -3], [1.6, 1.8, 2.4]],
    [[3.4, 6.8, -13.5], [1.8, 1.7, 2.4]],
    [[7.1, 3.4, 2], [1.6, 1.9, 2.5]],
    [[5.2, 6.4, -7.5], [1.7, 1.7, 2.4]],
  ]
  repaint(hips, (x, y, z) => {
    for (const [c, r] of spots) {
      if (inEllipsoid(Math.abs(x), y, z, c, r)) return purple
    }
    return null
  })

  // cabeça grande e redonda, bochechas e focinho claro
  const head = ellipsoid(new VoxelGrid(), [0, 4.2, 0], [10.5, 8.6, 9], fur)
  ellipsoid(head, [0, 9, 2], [7, 4, 7], fur)
  for (const side of [-1, 1] as const) {
    ellipsoid(head, [side * 6.5, -0.5, 4.5], [5, 5.5, 5.5], fur)
  }
  ellipsoid(head, [0, -1.5, 7], [6.5, 4.5, 5], cream)
  const frontZ = (x: number, y: number): number => {
    const skull = 9 * Math.sqrt(Math.max(0, 1 - (x / 10.5) ** 2 - ((y - 4.2) / 8.6) ** 2))
    const brow = 2 + 7 * Math.sqrt(Math.max(0, 1 - (x / 7) ** 2 - ((y - 9) / 4) ** 2))
    const cheek = 4.5 + 5.5 * Math.sqrt(Math.max(0, 1 - ((Math.abs(x) - 6.5) / 5) ** 2 - ((y + 0.5) / 5.5) ** 2))
    const muzzle = 7 + 5 * Math.sqrt(Math.max(0, 1 - (x / 6.5) ** 2 - ((y + 1.5) / 4.5) ** 2))
    return Math.round(Math.max(skull, brow, cheek, muzzle))
  }
  const paintFace = (test: (x: number, y: number) => string | null) => {
    for (let x = -11; x <= 11; x++) {
      for (let y = -6; y <= 14; y++) {
        const color = test(x, y)
        if (color) head.set(x, y, frontZ(x, y), color)
      }
    }
  }
  // V roxo da testa, ponta para baixo entre os olhos
  paintFace((x, y) => (y >= 7.2 && y <= 12 && Math.abs(x) <= (y - 6.8) * 0.6 ? purple : null))
  for (const side of [-1, 1] as const) {
    // marca roxa de sobrancelha, inclinada sobre o olho
    paintFace((x, y) => {
      const t = (side * x - 3.6) / 5.2
      return t >= 0 && t <= 1 && Math.abs(y - (10.7 - t * 1.7)) <= 0.72 ? purpleDeep : null
    })
    // risco roxo na bochecha, abaixo e para fora do olho
    paintFace((x, y) => {
      const t = (side * x - 7.2) / 3.4
      return t >= 0 && t <= 1 && Math.abs(y - (-0.1 - t * 2)) <= 0.68 ? purple : null
    })
    // olho verde-amarelado enorme, contorno preto, pupila e brilhos
    const cx = side * 5.6
    paintFace((x, y) => {
      const d = ((x - cx) / 3.4) ** 2 + ((y - 4.2) / 4.1) ** 2
      if (d > 1) return null
      if (d > 0.72) return outline
      const p = ((x - cx + side * 0.3) / 1.05) ** 2 + ((y - 4.4) / 1.9) ** 2
      if (p <= 1) return pupil
      return y >= 6 ? eyeTop : y >= 3.4 ? eyeMid : eyeLow
    })
    head.set(Math.round(cx - side * 1.1), 6.4, frontZ(Math.round(cx - side * 1.1), 6.4), white)
    head.set(Math.round(cx - side * 0.4), 5.6, frontZ(Math.round(cx - side * 0.4), 5.6), white)
    head.set(Math.round(cx + side * 1.2), 2.2, frontZ(Math.round(cx + side * 1.2), 2.2), white)
    // orelha pontuda de ponta roxa, interior roxo-claro
    blade(head, [side * 7.5, 9.5, -0.5], [side * 13, 15.5, -2], 3.1, fur, purple, 0.55, 0.58)
    blade(head, [side * 8, 10, 0.9], [side * 11.4, 13.8, -0.4], 1.45, '#C4AEDD', purple, 0.4, 0.72)
  }
  // narizinho discreto e boca em ω com duas presinhas
  ellipsoid(head, [0, 0.8, 11], [1.7, 1.15, 1.3], '#EFE0D8')
  for (const side of [-1, 1] as const) {
    head.set(side * 0.8, 0.9, frontZ(side * 0.8, 0.9) + 1, '#8A6F6F')
  }
  paintFace((x, y) => (inEllipsoid(x, y, 0, [0, -4.8, 0], [2.6, 1.6, 1]) ? mouthIn : null))
  const omega: Array<[number, number]> = [
    [-2.6, -3.2], [-1.7, -3.8], [-0.8, -3.5], [0, -3],
    [0.8, -3.5], [1.7, -3.8], [2.6, -3.2],
  ]
  for (const [x, y] of omega) head.set(Math.round(x), Math.round(y), frontZ(Math.round(x), Math.round(y)), mouthLine)
  for (const tx of [-1, 0, 1]) head.set(tx, -5.7, frontZ(tx, -5.7), tongue)
  for (const side of [-1, 1] as const) {
    head.set(side * 2, -4.2, frontZ(side * 2, -4.2), white)
    head.set(side * 2, -5.1, frontZ(side * 2, -5.1), white)
  }

  // crista laranja espetada: do topo da testa, sobre a cabeça, até a nuca
  const crestGrid = new VoxelGrid()
  const crestArc: Array<[number, number, number]> = [
    // y da base, z da base, altura do espinho
    [11.5, 6.5, 3.5],
    [13, 3.5, 5.5],
    [13.5, 0, 6.5],
    [12.5, -3.5, 6],
    [10.5, -7, 5.5],
    [7.5, -9.5, 5],
    [4, -11.5, 4.5],
    [0.5, -12.5, 3.5],
  ]
  for (let i = 0; i < crestArc.length - 1; i++) {
    const [y1, z1] = crestArc[i]
    const [y2, z2] = crestArc[i + 1]
    voxelLine(crestGrid, [0, y1 - 1.5, z1], [0, y2 - 1.5, z2], crestBase, 1.7)
  }
  crestArc.forEach(([y, z, h], i) => {
    const lean = -1.2 - i * 0.35
    blade(crestGrid, [0, y - 1, z], [0, y + h, z + lean], 2.1, crest, crestTip, 1.15, 0.68)
    for (const side of [-1, 1] as const) {
      blade(crestGrid, [side * 1.3, y - 1.2, z + 0.6], [side * 2.1, y + h * 0.62, z + lean * 0.7], 1.3, crestBase, crest, 1, 0.7)
    }
  })

  // nadadeira com mancha roxa no topo e três garras pretas enormes
  const flipper = (side: number, front: boolean) => {
    const grid = new VoxelGrid()
    const dir = front ? 1 : -1
    ellipsoid(grid, [side * 1.5, -3, 0], [3.6, 4.5, 4.2], fur)
    ellipsoid(grid, [side * 3, -5.8, dir * 3], [3.8, 2.6, 4.6], fur)
    ellipsoid(grid, [side * 4.4, -6.7, dir * 6.5], [4.2, 1.6, 4.8], fur)
    ellipsoid(grid, [side * 5.2, -6.9, dir * 9.5], [3.9, 1.35, 3.6], cream)
    repaint(grid, (x, y, z) =>
      y >= -6.1 && inEllipsoid(x, y, z, [side * 4.6, -5.4, dir * 7.5], [3.7, 2.1, 5]) &&
      Math.sin(z * 1.1 + side) > -0.85
        ? purple
        : null
    )
    for (const off of [-3, 0, 3]) {
      const bx = side * 5.2 + off
      blade(
        grid,
        [bx, -7, dir * 11.5],
        [bx + off * 0.45, -7.4, dir * (front ? 16.5 : 15.5) - (off === 0 ? 0 : dir * 1.2)],
        1.55, claw, '#3A3448', 0.85, 0.8
      )
    }
    return grid
  }

  // cauda longa afunilando, curvando para cima atrás
  const tailGrid = new VoxelGrid()
  const tailChain: Array<[Pt, Pt]> = [
    [[0, 0.5, -3], [3.8, 3.4, 4]],
    [[0, 2, -7], [3, 2.8, 3.8]],
    [[0, 4.5, -10.5], [2.2, 2.4, 3.4]],
    [[0, 8, -13], [1.5, 2.1, 2.6]],
    [[0, 11.5, -14.5], [0.8, 1.7, 1.8]],
  ]
  for (const [c, r] of tailChain) ellipsoid(tailGrid, c, r, fur)
  repaint(tailGrid, (x, y, z) => (y < -0.5 + (-z - 3) * 0.32 ? shade : null))

  const jawGrid = ellipsoid(new VoxelGrid(), [0, -1, 3], [4.5, 1.8, 4], cream)
  jawGrid.box(-1, 0.1, 3, 1, 0.1, 5, tongue)

  const fishWave = new VoxelGrid()
    .box(-6, -2, -2, 6, 2, 4, '#38BDF8')
    .box(-2, 0, 4, 2, 2, 8, '#E0F2FE')
    .set(-6, 2, 2, '#FACC15')
    .set(6, -2, 2, '#F472B6')

  return createVoxelWolfRig(
    0.0395,
    ['#FFFFFF', '#7DD3FC', '#0284C7'],
    (body, add) => {
      const hGrid = add(body, [0, 8.5, -7.2], hips)
      const headGroup = add(hGrid, [0, 7.4, 15.7], head)
      named(add(headGroup, [0, 0, 0], crestGrid), 'dorsal-crest')
      const jaw = add(headGroup, [0, -5, 5], jawGrid)
      const paw = (side: number, front: boolean) => named(
        add(
          hGrid,
          front ? [side * 5.6, 0, 11.8] : [side * 6.5, 0, -11],
          flipper(side, front)
        ),
        'clawed-flipper'
      )
      return {
        hips: hGrid,
        head: headGroup,
        jaw,
        mouth: [0, -2.5, 12.5],
        guard: [0, 15.7, 25],
        frontGrip: [0, -9, 7.2],
        front: [paw(1, true), paw(-1, true)],
        rear: [paw(1, false), paw(-1, false)],
        tail: add(hGrid, [0, 2.5, -15], tailGrid),
      }
    },
    { grid: fishWave, anchor: [0, 10.8, 34], travel: 0.6 },
    { propScale: 2 }
  )
}

// Ikkakumon redesenhado em grade 2x mais fina (voxel 0,04), fiel à folha
// de referência do anime: morsa gigante de pelagem branca desgrenhada,
// juba enorme emoldurando a cabeça com pontas de pelo, barba/peito peludo
// pontudo, chifre preto alto e afiado no topo da cabeça, olhos azuis sob
// a franja com máscara escura ao redor, focinho branco de nariz escuro,
// presas longas de marfim pendendo ao lado da barba, fios longos de pelo
// saindo das laterais da cabeça para trás, pernas dianteiras em coluna
// terminando em patas escuras com três garras vermelhas enormes e pés
// traseiros escuros com garras vermelhas nas laterais da garupa.
export function createIkkakumonVoxelRig() {
  const fur = '#F8F5EF'
  const cream = '#FCF8EE'
  const shade = '#D9E2EC'
  const shadeDeep = '#A9BCCF'
  const mask = '#3B3342'
  const horn = '#2B2432'
  const hornLight = '#55496A'
  const ivory = '#F3E5C0'
  const ivoryShade = '#DFC99B'
  const pawDark = '#3A2E35'
  const clawRed = '#D92B3A'
  const clawTip = '#F2545E'
  const outline = '#241E2C'
  const eyeTop = '#155EAD'
  const eyeMid = '#2E8FD8'
  const eyeLow = '#7CC3EE'
  const pupil = '#0A1420'
  const white = '#FFFFFF'
  const mouthLine = '#5A4048'
  const tongue = '#C65D6B'

  type Pt = readonly [number, number, number]
  // lâmina afunilada entre dois pontos (chifre, presas, garras, pelo)
  const blade = (
    grid: VoxelGrid, from: Pt, to: Pt, width: number,
    color: string, tipColor: string, flat = 0.75, tipAt = 0.72
  ) => {
    const steps = Math.max(2, Math.ceil(2.2 * Math.hypot(to[0] - from[0], to[1] - from[1], to[2] - from[2])))
    for (let i = 0; i <= steps; i++) {
      const t = i / steps
      const r = Math.max(0.5, width * (1 - t * 0.8))
      ellipsoid(
        grid,
        [from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t, from[2] + (to[2] - from[2]) * t],
        [r, r, r * flat],
        t > tipAt ? tipColor : color
      )
    }
    return grid
  }
  const repaint = (grid: VoxelGrid, test: (x: number, y: number, z: number) => string | null) => {
    for (const cell of grid.toCells()) {
      const color = test(cell.x, cell.y, cell.z)
      if (color) grid.set(cell.x, cell.y, cell.z, color)
    }
    return grid
  }
  const inEllipsoid = (x: number, y: number, z: number, c: Pt, r: Pt) =>
    ((x - c[0]) / r[0]) ** 2 + ((y - c[1]) / r[1]) ** 2 + ((z - c[2]) / r[2]) ** 2 <= 1
  // mechas de pelo: listras verticais sutis de sombra sobre o branco
  const furStrands = (grid: VoxelGrid, strength = 0.82) =>
    repaint(grid, (x, y, z) =>
      Math.sin(x * 1.9 + z * 0.55 + Math.sin(y * 0.35) * 1.6) > strength ? shade : null
    )

  // corpo de morsa sentada: garupa redonda e lisa atrás, peito erguido,
  // barriga com sombra azulada encostando no chão entre as pernas
  const hips = ellipsoid(new VoxelGrid(), [0, 1, -3], [13, 13, 17], fur)
  ellipsoid(hips, [0, 5, 9], [12, 11.5, 11], fur)
  ellipsoid(hips, [0, 9, 13], [10, 9, 8], fur)
  ellipsoid(hips, [0, -6.5, 3], [11, 8.5, 14.5], shade)
  ellipsoid(hips, [0, -10.2, 6], [8.5, 4.5, 10], shadeDeep)
  // dorso com mechas e borda inferior sombreada (vista de costas)
  furStrands(hips, 0.95)
  repaint(hips, (x, y, z) => (y < -9.5 && z < 4 ? shadeDeep : null))

  // cabeça dentro da juba enorme desgrenhada, barba pontuda no peito
  const head = ellipsoid(new VoxelGrid(), [0, 1, -3.5], [13.5, 12.5, 10.5], fur)
  ellipsoid(head, [0, 4, 1], [10.5, 9.5, 9], fur)
  ellipsoid(head, [0, 8.5, 0], [8.5, 5.5, 8], fur)
  for (const side of [-1, 1] as const) {
    ellipsoid(head, [side * 8, -3, 3], [6, 8, 6.5], fur)
  }
  // barba/peito peludo descendo em ponta entre as presas
  ellipsoid(head, [0, -7, 5], [6.6, 8.5, 6], cream)
  ellipsoid(head, [0, -14, 4], [5.5, 7, 5], cream)
  ellipsoid(head, [0, -19.5, 3], [3, 4.5, 3.6], cream)
  // focinho branco largo
  ellipsoid(head, [0, 0.5, 8], [7, 5, 5], cream)
  ellipsoid(head, [0, 3.4, 9.5], [4.6, 2.8, 3.6], cream)
  furStrands(head, 0.92)

  // pontas de pelo desgrenhado ao redor da juba (laterais e embaixo)
  for (const side of [-1, 1] as const) {
    const spikes: Array<[Pt, Pt]> = [
      [[side * 11, 7, 2], [side * 15.5, 3.5, 0.5]],
      [[side * 12.5, 3, 2.5], [side * 16.5, -1.5, 1.5]],
      [[side * 12.5, -2, 3], [side * 16, -7.5, 2.5]],
      [[side * 11.5, -7, 3.5], [side * 14.5, -13, 3]],
      [[side * 9.5, -11, 4], [side * 12, -16.5, 3.5]],
      [[side * 6.5, -15, 4], [side * 8, -20, 3.5]],
      [[side * 12, 5, -4], [side * 16, 1, -6]],
      [[side * 12, -3, -5], [side * 15.5, -9, -7]],
      [[side * 9, 10, -2], [side * 13, 12.5, -4]],
      [[side * 5, 12, -1], [side * 7.5, 15.5, -3]],
    ]
    for (const [from, to] of spikes) blade(head, from, to, 2.3, fur, shade, 0.7, 0.62)
    // fios longos de pelo saindo das laterais da cabeça para trás
    blade(head, [side * 10.5, 5.5, -1], [side * 21, -1.5, -10], 1.7, fur, shade, 0.55, 0.7)
    blade(head, [side * 10, 2.5, -2], [side * 19, -5, -11], 1.4, fur, shade, 0.55, 0.7)
  }
  // franja espetada sobre a testa, caindo sobre os olhos
  for (const fx of [-7, -4.5, -2, 0.5, 3, 5.5, 8]) {
    blade(head, [fx, 11.5, 5.5], [fx * 1.12, 5.9 - Math.abs(fx) * 0.12, 9], 2.1, fur, shade, 0.7, 0.66)
  }

  const frontZ = (x: number, y: number): number => {
    const skull = 1 + 9 * Math.sqrt(Math.max(0, 1 - (x / 10.5) ** 2 - ((y - 4) / 9.5) ** 2))
    const mane = -3.5 + 10.5 * Math.sqrt(Math.max(0, 1 - (x / 13.5) ** 2 - ((y - 1) / 12.5) ** 2))
    const cheek = 3 + 6.5 * Math.sqrt(Math.max(0, 1 - ((Math.abs(x) - 8) / 6) ** 2 - ((y + 3) / 8) ** 2))
    const muzzle = 8 + 5 * Math.sqrt(Math.max(0, 1 - (x / 7) ** 2 - ((y - 0.5) / 5) ** 2))
    const noseBridge = 9.5 + 3.6 * Math.sqrt(Math.max(0, 1 - (x / 4.6) ** 2 - ((y - 3.4) / 2.8) ** 2))
    const beard = 5 + 6 * Math.sqrt(Math.max(0, 1 - (x / 8) ** 2 - ((y + 7) / 8.5) ** 2))
    return Math.round(Math.max(skull, mane, cheek, muzzle, noseBridge, beard))
  }
  const paintFace = (test: (x: number, y: number) => string | null) => {
    for (let x = -13; x <= 13; x++) {
      for (let y = -8; y <= 13; y++) {
        const color = test(x, y)
        if (color) head.set(x, y, frontZ(x, y), color)
      }
    }
  }
  for (const side of [-1, 1] as const) {
    // máscara escura ao redor do olho, ligando com a do outro lado
    paintFace((x, y) =>
      inEllipsoid(x, y, 0, [side * 5.6, 5, 0], [4.1, 2.35, 1]) ? mask : null
    )
    // olho azul sob a franja: contorno, gradiente, pupila e brilho
    const cx = side * 5.4
    paintFace((x, y) => {
      const d = ((x - cx) / 1.95) ** 2 + ((y - 4.9) / 2.45) ** 2
      if (d > 1) return null
      if (d > 0.7) return outline
      const p = ((x - cx + side * 0.25) / 0.85) ** 2 + ((y - 5) / 1.5) ** 2
      if (p <= 1) return pupil
      return y >= 6.4 ? eyeTop : y >= 4.6 ? eyeMid : eyeLow
    })
    head.set(Math.round(cx - side), 6.2, frontZ(Math.round(cx - side), 6.2), white)
    head.set(Math.round(cx + side * 0.8), 3.7, frontZ(Math.round(cx + side * 0.8), 3.7), white)
  }
  // focinho bem claro destacando do resto da juba
  paintFace((x, y) =>
    inEllipsoid(x, y, 0, [0, 0.6, 0], [6.4, 4.4, 1]) ? '#FFFDF6' : null
  )
  // nariz escuro e boca larga com dentinhos sob o focinho
  ellipsoid(head, [0, 2.9, 12.4], [2.9, 1.8, 1.8], mask)
  for (const side of [-1, 1] as const) {
    head.set(side * 1.3, 2.7, frontZ(side * 1.3, 2.7) + 1, outline)
  }
  const mouth: Array<[number, number]> = [
    [-5.5, -1.2], [-4.4, -2], [-3.2, -2.5], [-1.8, -2.8], [0, -2.9],
    [1.8, -2.8], [3.2, -2.5], [4.4, -2], [5.5, -1.2],
  ]
  for (const [x, y] of mouth) head.set(Math.round(x), Math.round(y), frontZ(Math.round(x), Math.round(y)), mouthLine)
  for (const tx of [-3, -1, 1, 3]) {
    head.set(tx, -3.8, frontZ(tx, -3.8), white)
  }

  // chifre preto alto e afiado, levemente inclinado para a frente
  const hornGrid = new VoxelGrid()
  blade(hornGrid, [0, 9.5, 0.5], [0, 30.5, 5.2], 4.3, horn, hornLight, 0.92, 0.8)
  blade(hornGrid, [0, 11, 3.8], [0, 29, 6.4], 1.35, hornLight, hornLight, 0.6, 0.5)

  // presa longa de marfim pendendo ao lado da barba, ponta afiada
  const tusk = (side: number) => {
    const grid = new VoxelGrid()
    blade(grid, [0, 0, 0], [side * 0.7, -9, -1.6], 2.55, ivory, ivory, 0.9, 0.9)
    blade(grid, [side * 0.7, -9, -1.6], [side * 1.1, -16.5, -3.4], 1.9, ivory, ivoryShade, 0.9, 0.82)
    blade(grid, [side * 1.9, -2, 0.8], [side * 2.6, -13, -2], 0.85, ivoryShade, ivoryShade, 0.6, 0.6)
    return grid
  }

  // perna dianteira em coluna peluda, pata escura e três garras vermelhas
  const frontLeg = (side: number) => {
    const grid = ellipsoid(new VoxelGrid(), [side * 0.5, -6, 0], [5.6, 8.5, 5.6], fur)
    ellipsoid(grid, [side * 0.8, -11.5, 1.5], [5.4, 4.5, 5.8], fur)
    furStrands(grid, 0.9)
    for (const [fx, fz] of [[-4.5, 3], [0, 4.5], [4.5, 3]] as const) {
      blade(grid, [side * 0.8 + fx, -12.5, fz], [side * 0.8 + fx * 1.15, -15.5, fz + 1.6], 1.7, fur, shade, 0.7, 0.6)
    }
    ellipsoid(grid, [side * 1, -13.2, 4.5], [6.1, 2.9, 7], pawDark)
    ellipsoid(grid, [side * 1, -14.4, 7], [5.8, 1.9, 5], pawDark)
    for (const off of [-3.9, 0, 3.9]) {
      blade(
        grid,
        [side * 1 + off, -14.2, 10],
        [side * 1 + off * 1.28, -15.6, 15.5 - Math.abs(off) * 0.35],
        2.15, clawRed, clawTip, 0.85, 0.72
      )
    }
    return grid
  }
  // pé traseiro escuro aparecendo na lateral da garupa, garras vermelhas
  const rearFoot = (side: number) => {
    const grid = ellipsoid(new VoxelGrid(), [side * 1.5, -9.5, -1], [4.8, 4.2, 6.5], fur)
    furStrands(grid, 0.92)
    ellipsoid(grid, [side * 2.6, -13.6, 4], [5.4, 2.5, 6], pawDark)
    for (const off of [-3.2, 0, 3.2]) {
      blade(
        grid,
        [side * 2.2 + off, -14.4, 8.2],
        [side * 2.2 + off * 1.25, -15.6, 12.6 - Math.abs(off) * 0.3],
        1.8, clawRed, clawTip, 0.85, 0.72
      )
    }
    return grid
  }

  // cauda curta escondida sob a garupa
  const tailGrid = new VoxelGrid()
  blade(tailGrid, [0, 1, 0], [0, -4, -5], 3.2, fur, shade, 0.9, 0.7)

  const jawGrid = ellipsoid(new VoxelGrid(), [0, -1, 3], [4.6, 1.9, 4.2], cream)
  jawGrid.box(-1.5, 0.2, 3, 1.5, 0.2, 5.5, tongue)

  const torpedo = new VoxelGrid()
    .box(-2, -2, -4, 2, 2, 6, horn)
    .box(0, 0, 6, 0, 0, 12, '#FFFFFF')
    .box(-4, 0, -6, 4, 0, -4, '#38BDF8')

  return createVoxelWolfRig(
    0.04,
    ['#FFFFFF', '#93C5FD', '#1D4ED8'],
    (body, add) => {
      const hGrid = add(body, [0, 15.5, -9], hips)
      const headGroup = add(hGrid, [0, 9, 16], head)
      named(add(headGroup, [0, 0, 0], hornGrid), 'mithril-horn')
      for (const side of [-1, 1] as const) {
        named(add(headGroup, [side * 5.6, -1.6, 10.6], tusk(side)), 'walrus-tusk')
      }
      const jaw = add(headGroup, [0, -6.8, 3.2], jawGrid)
      return {
        hips: hGrid,
        head: headGroup,
        jaw,
        frontGrip: [0, -13.5, 15],
        mouth: [0, -1.5, 14.5],
        guard: [0, 22, 27],
        front: [add(hGrid, [10, 1.5, 17], frontLeg(1)), add(hGrid, [-10, 1.5, 17], frontLeg(-1))],
        rear: [add(hGrid, [9.8, 1.5, -8], rearFoot(1)), add(hGrid, [-9.8, 1.5, -8], rearFoot(-1))],
        tail: add(hGrid, [0, 2, -17], tailGrid),
      }
    },
    { grid: torpedo, anchor: [0, 24, 33], travel: 0.65 },
    { propScale: 2 }
  )
}

// Zudomon redesenhado em grade 2x mais fina (voxel 0,0375), fiel às
// folhas de referência do anime: corpo musculoso cinza-azulado (não
// laranja), cabeça de pelo laranja com orelhas longas pontudas, chifre de
// marfim serrilhado, olhos azuis, focinho cinza-azulado de nariz escuro,
// presas longas de marfim, correia de couro marrom cruzando o peito com
// fivela, casco verde-oliva escuro nas costas com espinhos grandes, borda
// creme e pinos prateados, antebraços e canelas de pelo laranja com
// pulseiras de couro, mãos e pés enormes com garras de marfim, cauda de
// pelo laranja arrastando atrás com ponta vermelha e o Thor's Hammer de
// aço com cabo segmentado azulado descansando junto ao pé.
export function createZudomonVoxelRig() {
  const size = 0.0375
  const skin = '#7E93AC'
  const skinLight = '#9DB2C8'
  const skinShade = '#5F748C'
  const skinDark = '#46586C'
  const fur = '#DE7A28'
  const furLight = '#F09A44'
  const furDark = '#B85A18'
  const tailRed = '#C63A2E'
  const shell = '#55663C'
  const shellDark = '#3F4E2C'
  const shellRim = '#E8DCAE'
  const ivory = '#F2E3BC'
  const ivoryShade = '#DCC491'
  const leather = '#7A4A2B'
  const leatherDark = '#5A3418'
  const steel = '#8A939E'
  const steelDark = '#59626D'
  const steelLight = '#B9C1CA'
  const handle = '#A9C6C4'
  const handleDark = '#7FA3A6'
  const nose = '#33302E'
  const eyeBlue = '#1D5FB8'
  const eyeBright = '#4FA3E8'
  const pupil = '#0A1420'
  const white = '#FFFFFF'
  const mouthLine = '#4A3436'
  const tongue = '#C65D6B'

  type Pt = readonly [number, number, number]
  const blade = (
    grid: VoxelGrid, from: Pt, to: Pt, width: number,
    color: string, tipColor: string, flat = 0.8, tipAt = 0.72
  ) => {
    const steps = Math.max(2, Math.ceil(2.2 * Math.hypot(to[0] - from[0], to[1] - from[1], to[2] - from[2])))
    for (let i = 0; i <= steps; i++) {
      const t = i / steps
      const r = Math.max(0.45, width * (1 - t * 0.82))
      ellipsoid(
        grid,
        [from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t, from[2] + (to[2] - from[2]) * t],
        [r, r, r * flat],
        t > tipAt ? tipColor : color
      )
    }
    return grid
  }
  const repaint = (grid: VoxelGrid, test: (x: number, y: number, z: number) => string | null) => {
    for (const cell of grid.toCells()) {
      const color = test(cell.x, cell.y, cell.z)
      if (color) grid.set(cell.x, cell.y, cell.z, color)
    }
    return grid
  }
  const inEllipsoid = (x: number, y: number, z: number, c: Pt, r: Pt) =>
    ((x - c[0]) / r[0]) ** 2 + ((y - c[1]) / r[1]) ** 2 + ((z - c[2]) / r[2]) ** 2 <= 1

  // tronco musculoso cinza-azulado: peitoral, abdômen e quadril
  const torso = ellipsoid(new VoxelGrid(), [0, 10, 0], [10.5, 8, 6.5], skin)
  ellipsoid(torso, [0, 3.5, 0.8], [8, 6, 5.6], skin)
  ellipsoid(torso, [0, -1.5, 0], [8.6, 4.6, 5.6], skin)
  ellipsoid(torso, [0, 16.5, -0.5], [7, 3.6, 5], skin)
  for (const side of [-1, 1] as const) {
    ellipsoid(torso, [side * 5, 12, 3.6], [5.2, 4.6, 3.6], skinLight)
    ellipsoid(torso, [side * 8.6, 14.5, 0.5], [3.6, 4.2, 4.2], skin)
  }
  repaint(torso, (x, y, z) => (y < -3.4 ? skinShade : null))
  const torsoFrontZ = (x: number, y: number): number => {
    const chest = 6.5 * Math.sqrt(Math.max(0, 1 - (x / 10.5) ** 2 - ((y - 10) / 8) ** 2))
    const pec = 3.6 + 3.6 * Math.sqrt(Math.max(0, 1 - ((Math.abs(x) - 5) / 5.2) ** 2 - ((y - 12) / 4.6) ** 2))
    const abs = 0.8 + 5.6 * Math.sqrt(Math.max(0, 1 - (x / 8) ** 2 - ((y - 3.5) / 6) ** 2))
    const pelvis = 5.6 * Math.sqrt(Math.max(0, 1 - (x / 8.6) ** 2 - ((y + 1.5) / 4.6) ** 2))
    return Math.round(Math.max(chest, pec, abs, pelvis))
  }
  const paintTorso = (test: (x: number, y: number) => string | null) => {
    for (let x = -11; x <= 11; x++) {
      for (let y = -5; y <= 18; y++) {
        const color = test(x, y)
        if (color) torso.set(x, y, torsoFrontZ(x, y), color)
      }
    }
  }
  // linhas de músculo: centro do abdômen, gominhos e sob o peitoral
  paintTorso((x, y) => {
    if (x === 0 && y >= 0 && y <= 9) return skinDark
    if ((y === 6 || y === 3 || y === 0) && Math.abs(x) <= 4) return skinDark
    if (y === 8 && Math.abs(x) >= 2 && Math.abs(x) <= 8) return skinShade
    return null
  })
  // correia de couro diagonal do ombro direito ao quadril esquerdo
  paintTorso((x, y) => {
    const d = y - (0.95 * x + 7.5)
    if (Math.abs(d) < 1.7 && y >= -2 && y <= 16) return Math.abs(d) > 1.1 ? leatherDark : leather
    return null
  })
  // fivela prateada no peito
  for (let x = 0; x <= 3; x++) {
    for (let y = 9; y <= 11; y++) {
      torso.set(x, y, torsoFrontZ(x, y), x === 0 || x === 3 || y === 9 || y === 11 ? steelLight : leatherDark)
    }
  }

  // casco verde-oliva escuro: borda creme, cúpula, espinhos e pinos
  const shellArmor = ellipsoid(new VoxelGrid(), [0, 9, -5.5], [13.4, 13.4, 5], shellRim)
  ellipsoid(shellArmor, [0, 9.5, -7.5], [11.6, 12.2, 5.2], shell)
  repaint(shellArmor, (x, y, z) =>
    z < -9 && Math.sin(x * 0.55) * Math.cos(y * 0.45) > 0.55 ? shellDark : null
  )
  const shellSpikes: Array<[Pt, Pt, number]> = [
    [[0, 17, -9], [0, 29, -12.5], 4],
    [[-6.5, 15.5, -9], [-12.5, 24.5, -12.5], 3.6],
    [[6.5, 15.5, -9], [12.5, 24.5, -12.5], 3.6],
    [[-9.5, 8.5, -8], [-17.5, 12, -11.5], 3.4],
    [[9.5, 8.5, -8], [17.5, 12, -11.5], 3.4],
    [[-8.5, 1.5, -8], [-15.5, 2.5, -11], 3],
    [[8.5, 1.5, -8], [15.5, 2.5, -11], 3],
  ]
  for (const [from, to, w] of shellSpikes) blade(shellArmor, from, to, w, shell, shellDark, 0.75, 0.6)
  // pinos cilíndricos prateados sobre a cúpula
  for (const [x, y] of [[0, 19.5], [-6, 15], [6, 15], [-8.5, 7.5], [8.5, 7.5], [-5, 0.5], [5, 0.5]] as const) {
    ellipsoid(shellArmor, [x, y, -12.2], [1.7, 1.7, 1.6], steelLight)
    ellipsoid(shellArmor, [x, y, -13.4], [1.15, 1.15, 0.9], steel)
    shellArmor.set(x, y, -14.2, steelDark)
  }

  // cabeça de pelo laranja: crânio, bochechas, barba e orelhas longas
  const head = ellipsoid(new VoxelGrid(), [0, 4, 0], [6, 5.6, 5.6], fur)
  ellipsoid(head, [0, 7.5, -0.5], [5, 3.4, 4.8], fur)
  for (const side of [-1, 1] as const) {
    ellipsoid(head, [side * 4.6, 0.5, 2], [3.2, 4.4, 3.6], fur)
    blade(head, [side * 5, -1, 2.4], [side * 6.4, -8.5, 3], 2.2, fur, furDark, 0.7, 0.62)
    blade(head, [side * 3.6, -2.5, 3.6], [side * 4.6, -9.5, 4.2], 1.9, furLight, furDark, 0.7, 0.62)
    // orelha longa e pontuda varrendo para cima e para fora
    blade(head, [side * 3.8, 7.5, -0.5], [side * 9.6, 17, -2.4], 2.7, fur, furDark, 0.55, 0.66)
    blade(head, [side * 4.4, 8.5, 0.6], [side * 8.4, 15.4, -0.6], 1.3, furLight, furLight, 0.5, 0.6)
  }
  // focinho cinza-azulado com nariz escuro
  ellipsoid(head, [0, 1.2, 4.4], [4.3, 3.1, 3.6], skin)
  ellipsoid(head, [0, 3, 6.2], [2.9, 1.9, 2], skinLight)
  ellipsoid(head, [0, 3.4, 7.6], [1.9, 1.15, 1.2], nose)
  const headFrontZ = (x: number, y: number): number => {
    const skull = 5.6 * Math.sqrt(Math.max(0, 1 - (x / 6) ** 2 - ((y - 4) / 5.6) ** 2))
    const muzzle = 4.4 + 3.6 * Math.sqrt(Math.max(0, 1 - (x / 4.3) ** 2 - ((y - 1.2) / 3.1) ** 2))
    const bridge = 6.2 + 2 * Math.sqrt(Math.max(0, 1 - (x / 2.9) ** 2 - ((y - 3) / 1.9) ** 2))
    const cheek = 2 + 3.6 * Math.sqrt(Math.max(0, 1 - ((Math.abs(x) - 4.6) / 3.2) ** 2 - ((y - 0.5) / 4.4) ** 2))
    return Math.round(Math.max(skull, muzzle, bridge, cheek))
  }
  const paintHead = (test: (x: number, y: number) => string | null) => {
    for (let x = -8; x <= 8; x++) {
      for (let y = -4; y <= 10; y++) {
        const color = test(x, y)
        if (color) head.set(x, y, headFrontZ(x, y), color)
      }
    }
  }
  for (const side of [-1, 1] as const) {
    // olho azul com contorno e sobrancelha brava de pelo
    const cx = side * 3.3
    paintHead((x, y) => {
      const d = ((x - cx) / 1.35) ** 2 + ((y - 5.2) / 1.7) ** 2
      if (d > 1) return null
      if (d > 0.66) return pupil
      const p = ((x - cx) / 0.62) ** 2 + ((y - 5.2) / 1.05) ** 2
      if (p <= 1) return pupil
      return y >= 5.8 ? eyeBlue : eyeBright
    })
    head.set(Math.round(cx - side * 0.6), 6.2, headFrontZ(Math.round(cx - side * 0.6), 6.2), white)
    voxelLine(head, [side * 1.6, 7.6, headFrontZ(side * 1.6, 7.6)], [side * 4.8, 6.9, headFrontZ(side * 4.8, 6.9)], furDark, 0.75)
    head.set(side * 1.1, 3.2, headFrontZ(side * 1.1, 3.2) + 1, pupil)
  }
  // boca sob o focinho
  const mouth: Array<[number, number]> = [
    [-3.4, -0.6], [-2.2, -1.2], [-1, -1.5], [0, -1.6], [1, -1.5], [2.2, -1.2], [3.4, -0.6],
  ]
  for (const [x, y] of mouth) head.set(Math.round(x), Math.round(y), headFrontZ(Math.round(x), Math.round(y)), mouthLine)

  // chifre de marfim serrilhado apontando para cima e para a frente
  const hornGrid = new VoxelGrid()
  blade(hornGrid, [0, 6.5, 2.2], [0, 23.5, 7.2], 2.7, ivory, ivory, 0.9, 0.92)
  blade(hornGrid, [0, 8, 4.4], [0, 22, 8.2], 0.95, ivoryShade, ivoryShade, 0.55, 0.6)
  for (let i = 0; i < 5; i++) {
    const t = 0.3 + i * 0.15
    const y = 6.5 + 17 * t
    const z = 2.2 + 5 * t
    blade(hornGrid, [0, y, z - 1.4], [0, y + 1.6, z - 3.4 + i * 0.25], 0.95 - i * 0.1, ivory, ivoryShade, 0.6, 0.7)
  }
  // presa longa de marfim pendendo ao lado da barba
  const tusk = (side: number) => {
    const grid = new VoxelGrid()
    blade(grid, [0, 0, 0], [side * 0.9, -10.5, -0.4], 2.15, ivory, ivory, 0.9, 0.9)
    blade(grid, [side * 0.8, -10.5, -0.8], [side * 1.2, -15.5, -1.6], 1.3, ivory, ivoryShade, 0.9, 0.8)
    return grid
  }

  // braço: ombro e bíceps cinza-azulados, antebraço de pelo laranja
  // enorme com pulseira de couro, mão grande com garras de marfim
  const arm = (side: number) => {
    const grid = ellipsoid(new VoxelGrid(), [side * 1, -0.5, 0], [4.6, 5.2, 4.6], skin)
    ellipsoid(grid, [side * 1.6, -6.5, 0.2], [3.9, 5.2, 3.9], skin)
    ellipsoid(grid, [side * 2.2, -13, 0.6], [4.7, 5.6, 4.7], fur)
    for (const [fx, fy, fz] of [[3.4, -9.5, -2.5], [4, -12, -3], [3.6, -15, -2.5]] as const) {
      blade(grid, [side * fx, fy, fz], [side * (fx + 1.6), fy - 3.4, fz - 1.2], 1.7, fur, furDark, 0.7, 0.62)
    }
    // pulseira de couro com fivela sobre o antebraço
    repaint(grid, (x, y, z) => (y >= -11.4 && y <= -9.2 && z > -4 ? leather : null))
    repaint(grid, (x, y, z) => (y >= -11.4 && y <= -9.2 && Math.abs(x - side * 2.2) < 1.4 && z > 3.4 ? steelLight : null))
    ellipsoid(grid, [side * 2.4, -19, 1.2], [4.3, 3.6, 4.3], fur)
    for (const off of [-2.9, 0, 2.9]) {
      blade(
        grid,
        [side * 2.4 + off, -20.5, 3.4],
        [side * 2.4 + off * 1.22, -26, 5.6 - Math.abs(off) * 0.3],
        1.65, ivory, ivoryShade, 0.85, 0.74
      )
    }
    if (side < 0) {
      // placa do ombro esquerdo com emblema, como na folha
      ellipsoid(grid, [side * 2.6, 1.8, 1.6], [3.4, 3.2, 3.4], skinShade)
      grid.set(side * 4.6, 2.4, 4.2, steelLight)
      grid.set(side * 4.2, 1.2, 4.6, steelLight)
      grid.set(side * 5, 1.2, 3.8, steelLight)
    }
    return grid
  }

  // Thor's Hammer: cabo segmentado azulado e cabeça de aço em cunha
  const hammer = new VoxelGrid()
  const handleSteps = 16
  for (let i = 0; i <= handleSteps; i++) {
    const t = i / handleSteps
    ellipsoid(
      hammer,
      [0.5 * t, 3.5 - 8 * t, 2.2 * t],
      [1.25, 1.25, 1.25],
      i % 3 === 2 ? handleDark : handle
    )
  }
  ellipsoid(hammer, [0.6, -6.8, 2.6], [4.4, 7.2, 3.6], steel)
  ellipsoid(hammer, [0.6, -6.8, 5.4], [3.8, 6.4, 1.8], steelLight)
  hammer.box(-2.8, -12.4, 6, 4, -1.6, 6.6, steelDark)
  hammer.box(-1.6, -10.6, 6.8, 2.8, -3.6, 7.2, steel)
  blade(hammer, [0.6, -5.5, -0.4], [0.6, -3.4, -5.6], 2.2, steel, steelDark, 0.8, 0.7)
  blade(hammer, [0.6, -1, 2.6], [0.6, 2.6, 2.2], 2.4, steel, steelLight, 0.8, 0.7)
  ellipsoid(hammer, [0.6, -3.2, 2.6], [2.2, 1.5, 2.2], steelDark)

  // perna: coxa cinza-azulada, canela de pelo laranja, pé enorme
  const leg = (side: number) => {
    const grid = ellipsoid(new VoxelGrid(), [0, -4, 0], [5, 6.4, 5], skin)
    ellipsoid(grid, [0, -8.5, 0.6], [4.4, 3.6, 4.4], skin)
    ellipsoid(grid, [0, -12, 0.4], [4.7, 4.6, 4.7], fur)
    for (const [fx, fy] of [[-3.6, -10], [3.6, -10], [0, -13.5]] as const) {
      blade(grid, [fx, fy, -3.4], [fx * 1.25, fy - 3.6, -5.2], 1.7, fur, furDark, 0.7, 0.62)
    }
    ellipsoid(grid, [0, -14.7, 3], [5, 2.3, 6.2], fur)
    for (const off of [-3.3, 0, 3.3]) {
      blade(
        grid,
        [off, -15.4, 7.6],
        [off * 1.3, -16.1, 12.6 - Math.abs(off) * 0.35],
        1.9, ivory, ivoryShade, 0.85, 0.74
      )
    }
    return grid
  }

  // cauda de pelo laranja arrastando atrás, ponta vermelha
  const tailGrid = new VoxelGrid()
  for (const [fx, len] of [[-4, 11.5], [-2, 13], [0, 13.8], [2, 13], [4, 11.5]] as const) {
    blade(tailGrid, [fx, 0, 0], [fx * 1.3, -len, -8.5], 2.3, fur, tailRed, 0.65, 0.78)
  }
  blade(tailGrid, [0, -12, -8], [0, -13.8, -14], 2, tailRed, tailRed, 0.55, 0.7)

  const jawGrid = ellipsoid(new VoxelGrid(), [0, -0.8, 2.4], [3.4, 1.5, 3.4], skin)
  jawGrid.box(-1.2, 0.2, 2.2, 1.2, 0.2, 4.2, tongue)

  return createVoxelBipedRig(
    (body, add) => {
      const t = add(body, [0, 17.5, 0], torso)
      const h = add(t, [0, 17.5, 0.8], head)
      add(h, [0, 0, 0], hornGrid)
      for (const side of [-1, 1] as const) {
        add(h, [side * 3.3, -0.6, 6.6], tusk(side))
      }
      named(add(t, [0, 0, 0], shellArmor), 'shell-armor')
      const right = add(t, [10.5, 14.5, 0.5], arm(1))
      named(add(right, [4.8, -17.2, 3.2], hammer), 'thor-hammer')
      const jaw = add(h, [0, -2.6, 1.6], jawGrid)
      return {
        torso: t,
        head: h,
        jaw,
        arms: [right, add(t, [-10.5, 14.5, 0.5], arm(-1))],
        legs: [add(body, [5.8, 17.5, 0], leg(1)), add(body, [-5.8, 17.5, 0], leg(-1))],
        tail: add(t, [0, -2.5, -7], tailGrid),
      }
    },
    {
      voxelSize: size,
      propScale: 2,
      mouth: [0, 0.4, 9.4],
      chest: [0, 26, 12],
      grip: [0, 8, 12],
      special: createVoxelBipedProjectile({
        grid: new VoxelGrid()
          .box(-2, -2, -2, 2, 2, 2, '#38BDF8')
          .box(-3, 0, 0, 3, 0, 0, '#FACC15')
          .box(0, -3, 0, 0, 3, 0, '#FFFFFF'),
        size: size * 2,
        colors: ['#FFFFFF', '#67E8F9', '#2563EB'],
        joint: 'hand',
        origins: [[0, -0.4, 0.48]],
        range: 0.95,
        spin: 6,
      }),
    }
  )
}

export function createVikemonVoxelRig() {
  const size = 0.079
  const fur = '#E6E4DF'
  const furShade = '#AFB8C7'
  const light = '#F5F0E5'
  const leather = '#804B51'
  const bronze = '#B09169'
  const steel = '#737887'
  const slate = '#494C62'
  const torso = ellipsoid(new VoxelGrid(), [0, 5.05, -0.2], [5.83, 6.15, 4.23], fur)
  ellipsoid(torso, [0, 1.7, 0.18], [5.38, 3.56, 3.61], furShade)
  ellipsoid(torso, [0, 4.25, 2.53], [4.45, 4.79, 2.07], light)
  const head = ellipsoid(new VoxelGrid(), [0, 2.53, -0.05], [4.42, 4.19, 4.01], fur)
  ellipsoid(head, [0, 3.76, -0.12], [4.48, 3.29, 4.07], steel)
  ellipsoid(head, [0, 0.86, 3.0], [3.38, 1.92, 2.39], furShade)
  ellipsoid(head, [0, 1.75, 4.89], [1.34, 0.91, 1.10], slate)
  voxelLine(head, [0, 3.3, 4.0], [0, 6.52, 1.7], bronze, 1.13)
  head.set(0, 5, 4, '#BFC9D2').set(0, 4, 5, bronze)
  const beard = new VoxelGrid()
  for (const side of [-1, 1]) {
    voxelLine(torso, [side * 4.6, 9, 1.3], [side * 2.82, 6.2, 3.9], leather, 1.23)
    voxelLine(torso, [side * 2.82, 6.2, 3.9], [side * 1.18, 3.45, 4.23], leather, 1.19)
    for (const [x, y, z] of [[5.25, 8.5, -0.25], [5.02, 5.95, 1.82], [4.67, 2.95, 1.57]]) {
      voxelLine(torso, [side * (x - 1.2), y + 1.8, z - 0.75], [side * x, y - 1.90, z], furShade, 1.55)
      torso.set(side * x, y - 2.32, z + 0.45, light)
    }
    ellipsoid(head, [side * 2.2, 2.38, 3.82], [1.22, 1.09, 0.91], slate)
    head.set(side * 2, 2, 5, '#8DBDC9').set(side * 2, 3, 4, '#D5E4E0')
    voxelLine(head, [side * 1.16, 3.37, 4.02], [side * 3.2, 4.17, 3.01], bronze, 1.06)
    voxelLine(head, [side * 3.29, 4.42, 0.25], [side * 5.03, 4.75, -0.05], bronze, 1.35)
    voxelLine(head, [side * 4.55, 4.55, -0.05], [side * 6.38, 5.65, -0.66], '#D6CCC0', 1.19)
    voxelLine(head, [side * 6.38, 5.65, -0.66], [side * 6.91, 7.82, -1.42], light)
    voxelLine(beard, [side * 1.04, 0.62, 4.55], [side * 2.9, -0.95, 5.04], light, 1.34)
    voxelLine(beard, [side * 2.9, -0.95, 5.04], [side * 1.55, -4.25, 3.93], fur, 1.47)
    voxelLine(beard, [side * 3.58, -0.35, 3.18], [side * 3.26, -3.06, 2.85], furShade, 1.15)
    beard.set(side * 1.48, -5, 4.2, '#C4D8D9')
  }
  torso.box(-2, 0, 3, 2, 1, 4, '#574758').set(0, 1, 5, bronze)
  torso.set(0, 5, 5, bronze).set(0, 4, 5, '#78A8BE')

  const arm = (side: number) => {
    const grid = ellipsoid(new VoxelGrid(), [side * 0.7, -1.15, -0.15], [2.51, 3.53, 2.55], fur)
    voxelLine(grid, [side * 0.92, -2.5, 0], [side * 1.45, -6.1, 0.75], furShade, 2.12)
    ellipsoid(grid, [side * 1.35, -4.73, 0.88], [2.17, 1.12, 2.06], steel)
    ellipsoid(grid, [side * 1.48, -6.1, 1.21], [1.79, 1.55, 1.77], fur)
    grid.set(side * 2, -4, 3, bronze).set(side, -5, 3, '#CEC7C7')
    for (const finger of [-1, 0, 1]) grid.set(side * 1.44 + finger, -7, 2.65, slate)
    return grid
  }
  const leg = (side: number) => {
    const grid = ellipsoid(new VoxelGrid(), [side * 0.5, -2.75, 0], [2.58, 4.9, 2.54], fur)
    ellipsoid(grid, [side * 0.75, -6.01, 1.12], [2.45, 2.02, 2.73], slate)
    ellipsoid(grid, [side * 0.74, -4.8, 0.52], [2.57, 1.4, 2.22], steel)
    grid.set(side, -5, 3, bronze)
    for (const toe of [-1, 0, 1]) {
      voxelLine(grid, [toe, -7, 2.26], [toe * 2, -7, 4.12 - Math.abs(toe)], bronze)
      grid.set(toe * 2, -8, 4.48 - Math.abs(toe), '#D1C0AA')
    }
    return grid
  }
  const morningstar = (side: number) => {
    const x = side * 7.26
    const grid = voxelLine(new VoxelGrid(), [-side * 1.23, 1.42, -4.47], [x, 10.25, -5.16], slate, 1.17)
    voxelLine(grid, [side * 3.15, 6.64, -4.7], [side * 5.11, 8.78, -4.9], bronze, 1.14)
    ellipsoid(grid, [x, 11.15, -5.42], [2.51, 2.62, 2.54], steel)
    for (const [dx, dy, dz] of [[-1, 0, 0], [1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1], [0.71, 0.71, 0.71], [-0.75, 0.55, -0.65]]) {
      voxelLine(grid, [x + dx * 1.4, 11.15 + dy * 1.5, -5.42 + dz * 1.56],
        [x + dx * 3.08, 11.15 + dy * 3.15, -5.42 + dz * 3.16], '#B2BCC8', 1.02)
    }
    return grid
  }

  return createVoxelBipedRig(
    (body, add) => {
      const t = add(body, [0, 8.5, 0], torso)
      const h = add(t, [0, 10.2, 0.61], head)
      const jaw = add(h, [0, -0.62, 2.46], ellipsoid(new VoxelGrid(), [0, 0, 1.69], [2.15, 0.95, 2.13], fur))
      named(add(h, [0, 0, 0], beard), 'crystal-beard')
      for (const side of [-1, 1]) named(add(t, [0, 0, 0], morningstar(side)), 'back-morningstar')
      return {
        torso: t,
        head: h,
        jaw,
        arms: [add(t, [5.2, 7.72, 0.28], arm(1)), add(t, [-5.2, 7.72, 0.28], arm(-1))],
        legs: [add(body, [3.12, 8.5, 0], leg(1)), add(body, [-3.12, 8.5, 0], leg(-1))],
      }
    },
    {
      voxelSize: size,
      mouth: [0, 0.5, 8.6],
      chest: [0, 13.0, 10.2],
      grip: [0, 3.8, 9.8],
      special: createVoxelBipedProjectile({
        grid: new VoxelGrid()
          .box(-1, -1, -3, 1, 1, 3, '#BAE6FD')
          .box(-3, 0, 0, 3, 0, 0, '#FFFFFF')
          .box(0, -3, 0, 0, 3, 0, '#38BDF8'),
        size,
        colors: ['#FFFFFF', '#BAE6FD', '#0284C7'],
        joint: 'torso',
        origins: [[0, 0.52, 0.58]],
        range: 0.96,
        spin: 3,
      }),
    }
  )
}
