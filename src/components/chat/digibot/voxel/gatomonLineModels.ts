import { createRoundVoxelRig } from './koromonModel'
import { createVoxelBipedProjectile } from './voxelBipedProjectile'
import { createVoxelBipedRig } from './voxelBipedRig'
import { VoxelGrid } from './voxelBuilder'
import { ellipsoid, named, voxelLine, voxelRing } from './voxelSculpt'
import { createVoxelWolfRig } from './voxelWolfRig'
import { featheredWing } from './gatomonAscendedModels'

export {
  createAngewomonVoxelRig,
  createLadyDevimonVoxelRig,
  createLilithmonVoxelRig,
  createOphanimonVoxelRig,
} from './gatomonAscendedModels'

const sides = [1, -1] as const

// Nyaromon desenhado em grade 2x mais fina (voxel 0,0625), fiel à folha
// de referência do anime: cabeça redonda de amarelo vivo, orelhas de gato
// pontudas, olhos vermelho-escuros enormes com pupila preta, boca em
// zigue-zague e cauda longa e fina amarela com listras roxas e ponta roxa.
export function createNyaromonVoxelRig() {
  const yellow = '#F6DC3C'
  const yellowLight = '#FBE873'
  const yellowShade = '#E3B62E'
  const innerEar = '#E8A83E'
  const violet = '#8E5FB8'
  const violetDark = '#74479E'
  const eyeOutline = '#3D0A12'
  const eyeDark = '#6E1220'
  const eyeRed = '#9E1B30'
  const eyeBright = '#C22A42'
  const pupil = '#160409'
  const white = '#FFFFFF'
  const mouthLine = '#7A4A1E'
  const tongue = '#E87A9A'

  // z da superfície frontal em (x, y), a partir dos elipsoides da cabeça
  const frontZ = (x: number, y: number): number => {
    const main = 9.5 * Math.sqrt(Math.max(0, 1 - (x / 11.5) ** 2 - ((y - 8) / 8.5) ** 2))
    const lower = 9.5 * Math.sqrt(Math.max(0, 1 - (x / 10.5) ** 2 - ((y - 5.5) / 5) ** 2)) + 1
    return Math.round(Math.max(main, lower))
  }

  // cabeça redonda e larga, achatada embaixo, luz no topo e sombra na base
  const body = ellipsoid(new VoxelGrid(), [0, 8, 0], [11.5, 8.5, 9.5], yellow)
  ellipsoid(body, [0, 5.5, 1], [10.5, 5, 8.5], yellow)
  ellipsoid(body, [0, 1.2, 0], [9.5, 1.4, 8], yellowShade)

  // orelhas de gato pontudas no topo, levemente inclinadas para fora,
  // face interna laranja sombreada
  for (const side of [-1, 1] as const) {
    const ear: Array<[number, number, number, number, number, number]> = [
      // x, y, z, rx, ry, rz da base à ponta
      [6.8, 14, -0.5, 4.6, 3.4, 2.2],
      [7.6, 16.2, -0.5, 3.8, 3, 2],
      [8.3, 18.2, -0.5, 2.7, 2.5, 1.7],
      [8.9, 19.9, -0.5, 1.6, 1.9, 1.4],
      [9.4, 21.2, -0.5, 0.7, 1.2, 1],
    ]
    for (const [x, y, z, rx, ry, rz] of ear) {
      ellipsoid(body, [side * x, y, z], [rx, ry, rz], yellow)
    }
    // interior da orelha, na face da frente
    ellipsoid(body, [side * 7.6, 16.2, 1.3], [2, 2.4, 0.8], innerEar)
    ellipsoid(body, [side * 8.3, 18.2, 1.1], [1.2, 1.7, 0.7], innerEar)
    body.set(side * 9.5, 22.2, -0.5, yellow)
  }

  // cauda longa e fina saindo das costas, curvando para o lado e para
  // cima: amarela com listras roxas e o trecho final todo roxo
  const tailPath: Array<[number, number, number]> = [
    [0, 4, -8], [-2.5, 3.2, -11.5], [-5.5, 3.4, -14], [-8.5, 4.6, -15.5],
    [-11, 6.8, -16], [-12.5, 9.5, -15.5], [-13, 12.5, -14.5], [-12.8, 15, -13.5],
  ]
  for (let i = 0; i < tailPath.length - 1; i++) {
    const [x1, y1, z1] = tailPath[i]
    const [x2, y2, z2] = tailPath[i + 1]
    const steps = 14
    for (let s = 0; s <= steps; s++) {
      const t = s / steps
      const along = (i + t) / (tailPath.length - 1)
      // listras: bandas roxas ao longo da cauda; ponta final toda roxa
      const band = Math.floor(along * 9)
      const color = along > 0.78 ? violet : band % 2 === 1 ? violet : yellow
      ellipsoid(
        body,
        [x1 + (x2 - x1) * t, y1 + (y2 - y1) * t, z1 + (z2 - z1) * t],
        [1.55, 1.55, 1.55],
        color,
      )
    }
  }
  ellipsoid(body, [-12.8, 15.8, -13.2], [1.5, 1.9, 1.5], violetDark)

  // olhos enormes vermelho-escuros, canto superior externo pontudo,
  // íris em gradiente, pupila preta grande e dois brilhos
  for (const side of [-1, 1] as const) {
    const cx = side * 5
    const rows: Array<[number, number]> = [
      [13, 1.5],
      [12, 2.5],
      [11, 3],
      [10, 3],
      [9, 3],
      [8, 2.5],
      [7, 1.5],
    ]
    for (const [y, half] of rows) {
      for (let dx = -Math.floor(half); dx <= Math.floor(half); dx++) {
        const x = Math.round(cx + dx)
        const edge = Math.abs(dx) >= half - 0.5 || y === 13 || y === 7
        const color = edge ? eyeOutline : y >= 12 ? eyeDark : y >= 10 ? eyeRed : eyeBright
        body.set(x, y, frontZ(x, y), color)
      }
    }
    // ponta externa do olho (olhar de gato)
    const tipX = Math.round(cx + side * 4)
    body.set(tipX, 12, frontZ(tipX, 12), eyeOutline)
    const px = Math.round(cx)
    for (const y of [9, 10, 11]) body.set(px, y, frontZ(px, y), pupil)
    body.set(px + side, 10, frontZ(px + side, 10), pupil)
    body.set(px - side, 12, frontZ(px - side, 12), white)
    body.set(px + side * 2, 8, frontZ(px + side * 2, 8), white)
  }

  // boca em zigue-zague (o "W" característico), baixa na frente
  const mouth: Array<[number, number]> = [
    [-6.5, 5.6], [-3.2, 3.9], [0, 5.6], [3.2, 3.9], [6.5, 5.6],
  ]
  for (let i = 0; i < mouth.length - 1; i++) {
    const [x1, y1] = mouth[i]
    const [x2, y2] = mouth[i + 1]
    for (let step = 0; step <= 8; step++) {
      const x = Math.round(x1 + ((x2 - x1) * step) / 8)
      const y = Math.round(y1 + ((y2 - y1) * step) / 8)
      body.set(x, y, frontZ(x, y), mouthLine)
    }
  }

  const jaw = new VoxelGrid()
  ellipsoid(jaw, [0, 0, 1.2], [3.4, 1.4, 2], yellowShade)
  jaw.box(-2, 2, 1, 2, 2, 3, tongue)

  return createRoundVoxelRig({
    body,
    jaw,
    voxelSize: 0.0625,
    groundLift: -0.03125,
    bubbleColors: ['#FFFFFF', '#F5C3F2', '#BA75B9'],
    bubbleTravel: 7.5,
  })
}

// Salamon desenhado em grade 2x mais fina (voxel 0,0485), fiel à folha
// de referência do anime: pelo creme, olhos azuis, bochechas
// rosadas redondas, focinho pequeno com narizinho triangular, orelhas
// longuíssimas caídas de pontas afiadas e coleira dourada com runas
// (sem sino nem emblema pendurado).
export function createSalamonVoxelRig() {
  const cream = '#FBF3DF'
  const creamLight = '#FFF9EC'
  const creamShade = '#EBD9B8'
  const earShade = '#F3E3C2'
  const gold = '#D9A83C'
  const goldLight = '#F2CE6B'
  const goldDark = '#A97A24'
  const pink = '#F2A0B5'
  const nose = '#8A6A72'
  const mouthLine = '#9A5A68'
  const tongue = '#F08CA8'
  const eyeOutline = '#1E2A4A'
  const eyeDeep = '#2B4C9B'
  const eyeBlue = '#3E74D6'
  const eyeBright = '#7FB2F0'
  const pupil = '#101828'
  const white = '#FFFFFF'

  // corpo pequeno de quadrúpede, peito erguido e garupa redonda
  const hips = ellipsoid(new VoxelGrid(), [0, 1.1, 0], [7.3, 6.8, 11.7], cream)
  ellipsoid(hips, [0, 3.8, 8.2], [6.7, 6.9, 5.4], cream)
  ellipsoid(hips, [0, 2.6, -9.5], [6.6, 6.2, 4.6], cream)

  // coleira dourada larga e justa ao redor do pescoço (faixa horizontal
  // no plano XZ, seguindo o contorno do pescoço, sem pendurar como
  // colar), com runas gravadas na face externa frontal e lateral
  const collar = new VoxelGrid()
  for (let y = -2; y <= 2; y++) {
    const layer = y === 2 ? goldLight : y === -2 ? goldDark : gold
    for (let x = -8; x <= 8; x++) {
      for (let z = -7; z <= 7; z++) {
        const r = Math.sqrt((x / 7.3) ** 2 + (z / 6.6) ** 2)
        if (r > 0.72 && r <= 1.03) collar.set(x, y, z, layer)
      }
    }
  }
  for (let i = 0; i < 24; i++) {
    const angle = (i / 24) * Math.PI * 2
    if (Math.sin(angle) > -0.35 && i % 2 === 0) {
      collar.set(Math.cos(angle) * 7.5, 0, Math.sin(angle) * 6.8, goldDark)
    }
  }

  // cabeça grande e redonda, bochechas largas e focinho pequeno
  const head = ellipsoid(new VoxelGrid(), [0, 4.4, 0], [9.2, 8.6, 8.2], creamLight)
  ellipsoid(head, [0, 0.6, 2], [8.7, 5.6, 7.1], creamLight)
  ellipsoid(head, [0, -0.6, 6.4], [5.1, 3.7, 3.7], cream)
  ellipsoid(head, [0, 9.8, -1], [7.4, 3.6, 6.8], creamLight)

  // z da superfície frontal em (x, y), a partir dos elipsoides da cabeça
  const frontZ = (x: number, y: number): number => {
    const main = 8.2 * Math.sqrt(Math.max(0, 1 - (x / 9.2) ** 2 - ((y - 4.4) / 8.6) ** 2))
    const cheek = 7.1 * Math.sqrt(Math.max(0, 1 - (x / 8.7) ** 2 - ((y - 0.6) / 5.6) ** 2)) + 2
    const muzzle = 3.7 * Math.sqrt(Math.max(0, 1 - (x / 5.1) ** 2 - ((y + 0.6) / 3.7) ** 2)) + 6.4
    return Math.round(Math.max(main, cheek, muzzle))
  }

  // olhos azuis de tamanho natural, íris em gradiente, pupila e brilhos
  for (const side of sides) {
    const cx = side * 4
    const rows: Array<[number, number]> = [
      [7, 1], [6, 2], [5, 2], [4, 2], [3, 1],
    ]
    for (const [y, half] of rows) {
      for (let dx = -Math.floor(half); dx <= Math.floor(half); dx++) {
        const x = Math.round(cx + dx)
        const edge = Math.abs(dx) >= half - 0.5 || y === 7 || y === 3
        const color = edge ? eyeOutline : y >= 6 ? eyeDeep : y >= 5 ? eyeBlue : eyeBright
        head.set(x, y, frontZ(x, y), color)
      }
    }
    const px = Math.round(cx)
    for (const y of [4, 5]) head.set(px, y, frontZ(px, y), pupil)
    head.set(px - side, 6, frontZ(px - side, 6), white)
    head.set(px + side, 4, frontZ(px + side, 4), white)

    // bochecha rosada redonda, centrada sob o olho e alinhada nos
    // dois lados (centro inteiro espelhado), pintada na superfície
    // frontal da cabeça para acompanhar a curvatura do rosto
    for (let dy = -2; dy <= 2; dy++) {
      for (let dx = -2; dx <= 2; dx++) {
        const d = (dx / 2.2) ** 2 + (dy / 1.7) ** 2
        if (d > 1) continue
        const x = side * 5 + dx
        const y = dy
        head.set(x, y, frontZ(x, y), d > 0.55 ? '#F6C3D0' : pink)
      }
    }
  }

  // narizinho triangular e boquinha pequena sorrindo
  head.set(0, 2, frontZ(0, 2), nose)
  head.set(-1, 1, frontZ(-1, 1), nose)
  head.set(1, 1, frontZ(1, 1), nose)
  head.set(0, 1, frontZ(0, 1), nose)
  const smile: Array<[number, number]> = [[-2, -1], [-1, -2], [0, -2], [1, -2], [2, -1]]
  for (const [x, y] of smile) head.set(x, y, frontZ(x, y), mouthLine)

  // orelhas longuíssimas caídas, achatadas, de pontas afiadas,
  // descendo ao lado do rosto até perto do chão
  const ear = (side: number) => {
    const g = new VoxelGrid()
    const segments: Array<[number, number, number, number, number, number]> = [
      // x, y, z, rx, ry, rz do topo à ponta
      [0.6, 0, 0, 3.4, 3.2, 1.9],
      [2.2, -3.4, 0.4, 3.5, 3.6, 1.8],
      [3.1, -7.4, 0.7, 3.3, 3.8, 1.7],
      [3.5, -11.4, 0.9, 3, 3.8, 1.6],
      [3.6, -15.2, 1, 2.6, 3.6, 1.5],
      [3.5, -18.6, 1, 2, 3.2, 1.3],
      [3.3, -21.4, 1, 1.2, 2.4, 1.1],
    ]
    for (const [x, y, z, rx, ry, rz] of segments) {
      ellipsoid(g, [side * x, y, z], [rx, ry, rz], cream)
    }
    // face interna levemente sombreada
    for (const [x, y, z, rx, ry] of [
      [2.2, -3.4, 2, 2.2, 2.8],
      [3.1, -7.4, 2.2, 2.1, 3],
      [3.5, -11.4, 2.3, 1.9, 3],
      [3.6, -15.2, 2.3, 1.6, 2.8],
      [3.5, -18.6, 2.1, 1.2, 2.4],
    ] as Array<[number, number, number, number, number]>) {
      ellipsoid(g, [side * x, y, z], [rx, ry, 0.7], earShade)
    }
    g.set(side * 3.2, -23.4, 1, cream)
    return g
  }

  // pernas curtas com patas grandes e dedinhos marcados
  const paw = (front: boolean) => {
    const g = voxelLine(new VoxelGrid(), [0, 0, 0], [0, -9.5, front ? 0.7 : -1.2], cream, 3)
    ellipsoid(g, [0, -11.2, 1.6], [3.4, 2.6, 4.4], creamLight)
    g.box(-3, -13, -1, 3, -13, 4, creamShade)
    for (const x of [-2, 0, 2]) {
      voxelLine(g, [x, -10.6, 5.6], [x, -12.6, 5.2], creamShade)
    }
    return g
  }

  // rabinho curto curvando para cima
  const tail = voxelLine(new VoxelGrid(), [0, 0, 0], [0.6, 2.4, -4.2], cream, 2)
  voxelLine(tail, [0.6, 2.4, -4.2], [0.9, 4.6, -5], creamLight, 1.6)

  const howl = voxelRing(new VoxelGrid(), [0, 0, 0], [5, 5], goldLight)
  voxelRing(howl, [0, 0, -6], [3, 3], '#FFFFFF')

  return createVoxelWolfRig(0.0485, ['#FFFFFF', '#FCE29B', gold], (body, add) => {
    const hip = add(body, [0, 13.5, -5.3], hips)
    const face = add(hip, [0, 8.1, 8.26], head)
    named(add(hip, [0, 4.2, 9.2], collar), 'neck-holy-ring').rotation.x = 0.12
    for (const side of sides) named(add(face, [side * 6.6, 8.1, -1.4], ear(side)), 'floppy-ear')
    const jawGrid = ellipsoid(new VoxelGrid(), [0, 0, 3.2], [4.4, 1.7, 4.6], cream)
    jawGrid.box(-2, 1, 3, 2, 1, 5, tongue)
    return {
      hips: hip,
      head: face,
      jaw: add(face, [0, -3.4, 4.2], jawGrid),
      front: [add(hip, [4.6, 0, 6.8], paw(true)), add(hip, [-4.6, 0, 6.8], paw(true))],
      rear: [add(hip, [4.4, 0, -7.8], paw(false)), add(hip, [-4.4, 0, -7.8], paw(false))],
      tail: add(hip, [0, 2.4, -11.5], tail),
      mouth: [0, -1.6, 12.2],
      frontGrip: [0, -7.2, 5],
      guard: [0, 17.8, 21.6],
    }
  }, { grid: howl, anchor: [0, 20.2, 18.6], travel: 0.59 }, { propScale: 2 })
}

// Gatomon desenhado em grade 2x mais fina (voxel 0,0495), fiel à folha de
// referência oficial do anime (frente/lado/costas): gata branca de cabeça
// grande e larga, orelhas LONGAS E HORIZONTAIS para os lados com tufos
// roxos espetados nas pontas e interior rosa, olhos azuis redondos com
// contorno preto, narizinho preto, boca em ω, bigodes, luvas amarelas
// enormes com listras laranja e três garras pretas, pés brancos e cauda
// longa e fina branca com listras roxas, tufo roxo de três pontas e o
// Holy Ring dourado perto da ponta.
export function createGatomonVoxelRig() {
  const size = 0.0495
  const white = '#FBF8F2'
  const whiteLight = '#FFFFFF'
  const shade = '#D9D2E4'
  const violet = '#7A5CA8'
  const violetDark = '#5F4390'
  const innerEar = '#F2B8C6'
  const innerEarDeep = '#E58CA6'
  const eyeBlue = '#2E7FC4'
  const eyeLight = '#7FC4EE'
  const eyeDark = '#123A5E'
  const outline = '#1C1A24'
  const gloveYellow = '#F5C93E'
  const gloveLight = '#FBE07A'
  const gloveStripe = '#E86A2A'
  const claw = '#33313E'
  const gold = '#E3B93C'
  const goldLight = '#F7DC7E'
  const mouthLine = '#B08A92'

  // z da superfície frontal da cabeça em (x, y)
  const frontZ = (x: number, y: number): number => {
    const main = 8.6 * Math.sqrt(Math.max(0, 1 - (x / 11) ** 2 - ((y - 1) / 8.6) ** 2))
    const muzzle = 6.4 * Math.sqrt(Math.max(0, 1 - (x / 6.8) ** 2 - ((y + 4.6) / 3.6) ** 2)) + 2.6
    return Math.round(Math.max(main, muzzle))
  }

  // cabeça grande e larga, bochechas redondas, focinho curto
  const head = ellipsoid(new VoxelGrid(), [0, 1, 0], [11, 8.6, 8.6], white)
  ellipsoid(head, [0, -4.6, 2.6], [6.8, 3.6, 6.4], whiteLight)
  ellipsoid(head, [0, 6.8, -0.6], [8.6, 3.4, 7.4], whiteLight)
  ellipsoid(head, [0, -7.8, -0.6], [6.8, 1.8, 5.8], shade)

  // orelhas longas e horizontais para os lados, levemente subindo,
  // interior rosa na face frontal e tufo roxo espetado na ponta
  for (const side of sides) {
    const ear: Array<[number, number, number, number, number, number]> = [
      [8.2, 4.8, -0.6, 4.2, 3.4, 2.2],
      [11.4, 6, -0.7, 3.8, 2.9, 2],
      [14.2, 7.2, -0.8, 3.3, 2.4, 1.8],
      [16.6, 8.4, -0.9, 2.7, 1.9, 1.6],
      [18.4, 9.5, -1, 2.1, 1.5, 1.4],
    ]
    for (const [x, y, z, rx, ry, rz] of ear) ellipsoid(head, [side * x, y, z], [rx, ry, rz], white)
    // interior rosa: camada fina na face frontal da orelha
    const inner: Array<[number, number, number, number]> = [
      [10.2, 5.2, 2.7, 2.1], [13.2, 6.4, 2.5, 1.8], [15.8, 7.6, 2.1, 1.4], [17.8, 8.6, 1.6, 1.1],
    ]
    for (const [x, y, rx, ry] of inner) {
      ellipsoid(head, [side * x, y, 0.7], [rx * 0.85, ry * 0.78, 0.65], innerEar)
      ellipsoid(head, [side * (x + 0.5), y - 0.3, 1], [rx * 0.45, ry * 0.45, 0.55], innerEarDeep)
    }
    // tufo roxo espetado na ponta (três espinhos)
    for (const [dx, dy, len] of [[0, 2.4, 4], [1.4, 0.7, 4.6], [0.5, -1.5, 3.6]] as const) {
      voxelLine(head, [side * 18.8, 9.7, -1], [side * (18.8 + len * 0.8), 9.7 + dy + len * 0.4, -1], violet, 1.65)
      voxelLine(head, [side * (18.8 + len * 0.55), 9.7 + dy * 0.7 + len * 0.28, -1], [side * (18.8 + len * 0.8), 9.7 + dy + len * 0.4, -1], violetDark, 1.1)
    }
    ellipsoid(head, [side * 18.6, 9.7, -1], [2, 1.9, 1.5], violet)
  }

  // olhos azuis redondos grandes com contorno preto, pupila e brilho
  for (const side of sides) {
    const cx = side * 5
    const cy = 0.4
    for (let dy = -2.9; dy <= 2.9; dy += 0.5) {
      for (let dx = -2.6; dx <= 2.6; dx += 0.5) {
        const d = (dx / 2.6) ** 2 + (dy / 2.9) ** 2
        if (d > 1) continue
        const x = Math.round(cx + dx)
        const y = Math.round(cy + dy)
        const color = d > 0.9 ? outline : dy > 1 ? eyeLight : dy < -1.4 ? eyeDark : eyeBlue
        head.set(x, y, frontZ(x, y), color)
      }
    }
    // pupila preta oval e brilho branco
    for (const [dx, dy] of [[0, 1], [0, 0], [0, -1], [-0.5, 0], [0.5, 0]] as const) {
      const x = Math.round(cx + dx)
      const y = Math.round(cy + dy)
      head.set(x, y, frontZ(x, y), outline)
    }
    head.set(Math.round(cx - side * 1.1), Math.round(cy + 1.7), frontZ(Math.round(cx - side * 1.1), Math.round(cy + 1.7)), whiteLight)
  }

  // narizinho preto, boca em ω e bigodes
  head.set(0, -2, frontZ(0, -2), outline).set(-1, -2, frontZ(-1, -2), outline)
  head.set(0, -3, frontZ(0, -3), mouthLine)
  for (const side of sides) {
    for (const [dx, dy] of [[1, -3.5], [2, -3.9], [3, -3.5]] as const) {
      head.set(side * dx, Math.round(dy), frontZ(side * dx, Math.round(dy)), mouthLine)
    }
  }

  // tronco pequeno e arredondado, barriga clara, tufo no peito
  const torso = ellipsoid(new VoxelGrid(), [0, 0, 0], [6.6, 7.2, 5.6], white)
  ellipsoid(torso, [0, -1.2, 2.4], [5.2, 5.8, 3.6], whiteLight)
  ellipsoid(torso, [0, -6.2, 0.2], [5.6, 2.4, 4.8], shade)
  for (const [dx, dy] of [[0, 5.6], [-1.6, 4.6], [1.6, 4.6], [0, 3.8]] as const) {
    voxelLine(torso, [dx, dy + 1.6, 4.6], [dx * 1.25, dy - 1.2, 5.6], whiteLight, 1.5)
  }

  // luva amarela enorme com listras laranja e três garras pretas
  const glove = (side: number) => {
    const g = ellipsoid(new VoxelGrid(), [0, -5.4, 0.6], [4.7, 5.2, 4.1], gloveYellow)
    ellipsoid(g, [0, -4.4, 2.6], [3.9, 4.2, 2.6], gloveLight)
    ellipsoid(g, [0, -0.6, 0.2], [3.6, 2.2, 3.4], gloveYellow)
    // listras laranja atravessando a luva (frente e lateral)
    for (const y of [-3.4, -6.2]) {
      for (let x = -4; x <= 4; x++) {
        const z = Math.round(0.6 + 4.1 * Math.sqrt(Math.max(0, 1 - (x / 4.7) ** 2 - ((y + 5.4) / 5.2) ** 2)))
        g.set(x, Math.round(y + Math.abs(x) * 0.22), z, gloveStripe)
      }
      voxelLine(g, [side * 4.4, y + 0.9, 0.4], [side * 3.4, y + 0.4, 3.2], gloveStripe, 1.3)
    }
    // três garras pretas longas e curvas para baixo/frente
    for (const finger of [-1, 0, 1]) {
      const x = finger * 2.7
      voxelLine(g, [x, -9.2, 2.2], [x * 1.08, -11.6 + Math.abs(finger) * 1, 3.4], claw, 1.3)
      voxelLine(g, [x * 1.08, -11 + Math.abs(finger), 3.2], [x * 1.12, -12.1 + Math.abs(finger) * 1.3, 4], outline, 0.8)
    }
    return g
  }
  const arm = (side: number) =>
    voxelLine(new VoxelGrid(), [0, 0, 0], [side * 1.6, -5.6, 0.8], white, 2.7)

  // perna curta e pé branco grande com dedinhos
  const foot = (side: number) => {
    const f = voxelLine(new VoxelGrid(), [0, 0, 0], [side * 0.4, -4.6, 0.4], white, 3)
    ellipsoid(f, [side * 0.5, -6.4, 1.6], [3.2, 2.1, 4.1], white)
    ellipsoid(f, [side * 0.5, -7.7, 2.2], [3, 1.2, 3.6], shade)
    for (const toe of [-2.2, 0, 2.2]) {
      ellipsoid(f, [side * 0.5 + toe * 0.85, -6.9, 5], [1.05, 1.3, 1.5], whiteLight)
    }
    return f
  }

  // cauda longa e fina subindo atrás, listras roxas, tufo de três pontas
  const tail = new VoxelGrid()
  const tailPath: Array<[number, number, number]> = [
    [0, 0, 0], [2.5, -1.5, -4.5], [6, -0.5, -7.5], [10.5, 2.5, -9],
    [13.5, 7, -9.2], [15.8, 12.5, -8.8], [16.4, 18, -8.2], [15.6, 23, -7.6],
  ]
  for (let i = 0; i < tailPath.length - 1; i++) {
    const [x0, y0, z0] = tailPath[i]
    const [x1, y1, z1] = tailPath[i + 1]
    const steps = 7
    for (let s = 0; s < steps; s++) {
      const a: [number, number, number] = [x0 + (x1 - x0) * s / steps, y0 + (y1 - y0) * s / steps, z0 + (z1 - z0) * s / steps]
      const b: [number, number, number] = [x0 + (x1 - x0) * (s + 1) / steps, y0 + (y1 - y0) * (s + 1) / steps, z0 + (z1 - z0) * (s + 1) / steps]
      const stripe = (i * steps + s) % 6 >= 4
      voxelLine(tail, a, b, stripe ? violet : white, 1.65)
    }
  }
  for (const [dx, dy, len] of [[-3.2, 3.2, 6.4], [0.2, 4.8, 7.6], [3.4, 3, 6]] as const) {
    voxelLine(tail, [15.6, 23, -7.6], [15.6 + dx, 23 + dy + len * 0.55, -7.6], violet, 1.45)
    voxelLine(tail, [15.6 + dx * 0.62, 23 + (dy + len * 0.55) * 0.68, -7.6], [15.6 + dx, 23 + dy + len * 0.55, -7.6], violetDark, 0.95)
  }
  ellipsoid(tail, [15.6, 23.4, -7.6], [1.7, 1.9, 1.4], violet)

  // Holy Ring dourado na cauda, perto da ponta
  const ring = voxelRing(new VoxelGrid(), [0, 0, 0], [2.9, 2.9], gold)
  voxelRing(ring, [0, 0, 1.4], [2.9, 2.9], goldLight)
  voxelRing(ring, [0, 0, -1.4], [2.7, 2.7], gold)

  const spark = new VoxelGrid()
  for (const x of [-3, 0, 3]) voxelLine(spark, [x, -2, -3], [x, 2, 5], '#FFF3A9', 1.6)
  return createVoxelBipedRig((body, add) => {
    const core = add(body, [0, 12.9, 0], torso)
    const face = add(core, [0, 12.6, 0.8], head)
    const tailJoint = named(add(core, [0, -2.4, -4.4], tail), 'striped-cat-tail')
    named(add(tailJoint, [16.3, 16.2, -8.4], ring), 'tail-holy-ring').rotation.x = 0.32
    const armJoint = (side: number) => {
      const upper = add(core, [side * 5.8, 6.2, 0.6], arm(side))
      named(add(upper, [side * 1.6, -5.6, 0.8], glove(side)), 'saberleomon-glove')
      return upper
    }
    return {
      torso: core,
      head: face,
      jaw: add(face, [0, -4.4, 3.4], ellipsoid(new VoxelGrid(), [0, -0.6, 2.6], [4.6, 1.7, 3.6], whiteLight)),
      arms: [armJoint(1), armJoint(-1)],
      legs: [add(body, [3.9, 8.5, 0], foot(1)), add(body, [-3.9, 8.5, 0], foot(-1))],
      tail: tailJoint,
    }
  }, {
    voxelSize: size, propScale: 2, mouth: [0, 21.3, 11.6], chest: [0, 18.3, 8.6], grip: [0, 13.5, 10.4],
    special: createVoxelBipedProjectile({
      grid: spark, size, colors: ['#FFFFFF', '#FBE379', '#E9AA39'],
      joint: 'hand', origins: [[0, -1.2, 0.6]], range: 0.86, spin: 2.5,
    }),
  })
}

export function createMagnadramonVoxelRig() {
  const rose = '#E387A8'
  const deepRose = '#BB648E'
  const pink = '#F4AACA'
  const cream = '#FFF1DA'
  const creamShade = '#D8BEA8'
  const gold = '#DAB166'
  const hips = ellipsoid(new VoxelGrid(), [0, 0.4, -0.72], [4.3, 4.15, 8.9], rose)
  ellipsoid(hips, [0, -1.36, 0.75], [3.68, 2.75, 7.69], creamShade)
  voxelLine(hips, [0, 2.12, 4.4], [0, 5.59, 8.97], rose, 3.22)
  const mane = new VoxelGrid()
  for (const side of sides) {
    for (const [y, z, x] of [[3.1, 5.1, 3.21], [4.7, 6.15, 3.5], [6.01, 7.65, 3.64], [7.33, 8.18, 2.6], [7.86, 8.84, 0.4]]) {
      voxelLine(mane, [side * (x - 0.6), y + 1.58, z + 1], [side * x, y, z - 3.8], creamShade, 1.58)
      voxelLine(mane, [side * x, y + 1.96, z + 0.54], [side * (x + 0.44), y + 0.65, z - 3.2], cream, 1.26)
    }
    voxelLine(mane, [side * 2.3, 2.1, 6.36], [side * 2.92, -0.62, 7.18], '#F4D8BE', 1.5)
  }

  const head = ellipsoid(new VoxelGrid(), [0, 2.3, 0], [4.3, 3.8, 4.09], pink)
  ellipsoid(head, [0, 0.78, 3.69], [3.09, 2.14, 3.7], rose)
  ellipsoid(head, [0, 1.91, 5.61], [2.2, 1.44, 1.95], '#F6B3CB')
  head.set(-1, 2, 7, '#88465F').set(1, 2, 7, '#88465F')
  for (const side of sides) {
    ellipsoid(head, [side * 3.17, 2.94, 2.74], [1.45, 1.48, 1.32], '#56374D')
    head.set(side * 3, 2, 4, '#60C1C7').set(side * 3, 3, 4, '#277E99').set(side * 2, 4, 4, '#FFF4EE')
    voxelLine(head, [side * 3.08, 4.25, 2.15], [side * 4.4, 4.58, 0.22], deepRose, 1.15)
    voxelLine(head, [side * 2.63, 4.59, -0.51], [side * 4.32, 6.72, -1.15], creamShade, 1.48)
    voxelLine(head, [side * 4.32, 6.72, -1.15], [side * 5.27, 8.47, -3.28], cream, 1.2)
    voxelLine(head, [side * 5.27, 8.47, -3.28], [side * 5.74, 8.82, -5.14], gold)
    head.set(side * 5, 8, -4, '#F4D892')
    voxelLine(head, [side * 3.35, 2.28, -0.73], [side * 5.94, 3.37, -2.55], cream, 1.07)
  }
  const paw = (front: boolean) => {
    const g = voxelLine(new VoxelGrid(), [0, 0, 0], [0.2, -4.35, front ? -0.5 : -2.5], rose, 1.89)
    voxelLine(g, [0.2, -4.35, front ? -0.5 : -2.5], [0, -6.85, 1.39], deepRose, 1.43)
    ellipsoid(g, [0, -7.38, 2.12], [2.66, 1.49, 2.48], pink)
    g.box(-1, -9, 1, 1, -9, 3, deepRose)
    for (const digit of [-2, 0, 2]) voxelLine(g, [digit * 0.75, -8, 3.15], [digit, -8, 4.92 - Math.abs(digit) * 0.36], cream, 1.05)
    return g
  }
  const tail = voxelLine(new VoxelGrid(), [0, 0, 0], [-0.56, 0.26, -4.7], rose, 2.18)
  voxelLine(tail, [-0.56, 0.26, -4.7], [-3.64, 1.18, -7.22], pink, 1.8)
  voxelLine(tail, [-3.64, 1.18, -7.22], [-6.92, 2.52, -7.84], rose, 1.39)
  voxelLine(tail, [-6.92, 2.52, -7.84], [-9.03, 4.38, -6.9], deepRose, 1.07)
  voxelLine(tail, [-8.92, 4.17, -6.9], [-10.05, 5.8, -6.97], cream, 1.09)
  for (const [x, y, z] of [[0, 2, -3], [-2, 3, -6], [-5, 4, -8]]) {
    tail.set(x, y, z, creamShade)
  }
  const fire = voxelRing(new VoxelGrid(), [0, 0, 0], [3.1, 3.1], '#FBB9B3')
  voxelRing(fire, [0, 0, -2], [2.5, 2.5], '#FFDCA5')
  voxelLine(fire, [0, 0, -5], [0, 0, 7], '#FFF4F0', 1.9)

  return createVoxelWolfRig(0.070, ['#FFFFFF', '#FDA9C4', '#E77682'], (body, add) => {
    const hip = add(body, [0, 9.5, -3.7], hips)
    named(add(hip, [0, 0, 0], mane), 'cream-dragon-mane')
    const face = add(hip, [0, 6.62, 8.96], head)
    const wings = (side: number) => {
      const pivot = add(hip, [side * 2.7, 2.6, 3.4], new VoxelGrid())
      for (const [z, span, rise] of [[0, 12, 11], [-3.5, 12, 8], [-6.8, 10, 6], [-9.5, 8, 4], [-12, 6, 3]]) {
        const wing = featheredWing(side, span, rise, 3, [cream, '#DEC6B6', gold])
        named(add(pivot, [0, -0.14 * z, z], wing), 'dragon-feather-wing')
      }
      return pivot
    }
    return {
      hips: hip, head: face,
      jaw: add(face, [0, -0.66, 2.13], ellipsoid(new VoxelGrid(), [0, 0, 2.91], [2.43, 1.1, 3.34], cream).set(0, -1, 5, '#D5A3A0')),
      front: [add(hip, [2.88, 0, 4.34], paw(true)), add(hip, [-2.88, 0, 4.34], paw(true))],
      rear: [add(hip, [2.73, 0, -5.79], paw(false)), add(hip, [-2.73, 0, -5.79], paw(false))],
      tail: named(add(hip, [0, 0.65, -6.75], tail), 'curved-dragon-tail'),
      wings: [wings(1), wings(-1)],
      mouth: [0, -0.53, 8.34], frontGrip: [0, -5.5, 4.8], guard: [0, 12.7, 14.1],
    }
  }, { grid: fire, anchor: [0, 15.45, 17.6], travel: 0.66 })
}
