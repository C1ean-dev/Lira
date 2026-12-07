import { createRoundVoxelRig } from './koromonModel'
import { createVoxelBipedProjectile } from './voxelBipedProjectile'
import { createVoxelBipedRig } from './voxelBipedRig'
import { VoxelGrid } from './voxelBuilder'
import { ellipsoid, named, voxelLine } from './voxelSculpt'

type EnergyColors = readonly [core: string, mid: string, edge: string]

// Tanemon desenhado em grade 2x mais fina (voxel 0,0625), fiel à folha
// de referência do anime: bulbo verde-oliva com máscara creme grande na
// frente, olhos vermelhos redondos, boca em ω, duas folhas enormes
// arqueadas como orelhas com pontas caídas e quatro pezinhos creme com
// garrinhas cinza.
export function createTanemonVoxelRig() {
  const green = '#ACC65A'
  const greenLight = '#C6DB7E'
  const greenDark = '#8AA844'
  const leaf = '#A9C25A'
  const leafUnder = '#8FAE46'
  const cream = '#FFF6E3'
  const creamShade = '#F0DFBB'
  const eyeOutline = '#4A0A16'
  const eyeDark = '#7E0F22'
  const eyeRed = '#A31630'
  const eyeBright = '#C1273D'
  const pupil = '#2A050B'
  const white = '#FFFFFF'
  const mouthLine = '#7A4A3A'
  const tongue = '#E87A7A'
  const blush = '#F6C6B8'
  const claw = '#5A5560'

  // z da superfície frontal em (x, y), a partir dos elipsoides do corpo
  // e da máscara creme.
  const frontZ = (x: number, y: number): number => {
    const main = 9 * Math.sqrt(Math.max(0, 1 - (x / 10) ** 2 - ((y - 8) / 8) ** 2))
    const lower = 9.5 * Math.sqrt(Math.max(0, 1 - (x / 10.5) ** 2 - ((y - 5) / 5.5) ** 2))
    const mask = 5.5 + 5 * Math.sqrt(Math.max(0, 1 - (x / 8.5) ** 2 - ((y - 7) / 6.5) ** 2))
    const arc = 5 + 4 * Math.sqrt(Math.max(0, 1 - ((Math.abs(x) - 4) / 4.5) ** 2 - ((y - 11) / 3.5) ** 2))
    return Math.round(Math.max(main, lower, mask, arc))
  }

  // bulbo verde-oliva, achatado embaixo e afunilando para o caule no topo
  const body = ellipsoid(new VoxelGrid(), [0, 8, 0], [10, 8, 9], green)
  ellipsoid(body, [0, 5, 0], [10.5, 5.5, 9.5], green)
  ellipsoid(body, [0, 13.5, -0.5], [7, 3.5, 6], green)
  ellipsoid(body, [0, 2, 0], [10.2, 2.4, 9.2], greenDark)

  // máscara creme grande cobrindo a frente, com os dois arcos no topo
  ellipsoid(body, [0, 7, 5.5], [8.5, 6.5, 5], cream)
  for (const side of [-1, 1] as const) {
    ellipsoid(body, [side * 4, 11, 5], [4.5, 3.5, 4], cream)
  }

  // quatro pezinhos creme nos cantos da base, com 3 garrinhas cinza
  for (const side of [-1, 1] as const) {
    for (const front of [1, -1] as const) {
      ellipsoid(body, [side * 7.5, 1.2, front * 5.8], [3, 1.6, 3.2], cream)
      ellipsoid(body, [side * 7.5, 0.6, front * 7], [2.6, 1, 2.2], creamShade)
      for (const spread of [-1, 0, 1]) {
        voxelLine(
          body,
          [side * 7.5 + spread * 1.6, 0.9, front * 7.8],
          [side * 7.5 + spread * 1.9, 0.3, front * 9.6],
          claw,
          0.62,
        )
      }
    }
  }

  // caule central subindo do topo do bulbo
  ellipsoid(body, [0, 15.5, -0.5], [3, 2, 2.8], greenDark)
  voxelLine(body, [0, 15, -0.5], [0, 19.5, -1], green, 2.1)
  voxelLine(body, [0, 17, 0.6], [0, 19.5, 0.2], greenLight, 1.1)

  // duas folhas enormes arqueadas como orelhas, pontas caídas e onduladas
  for (const side of [-1, 1] as const) {
    const blade: Array<[number, number, number, number, number, number]> = [
      // x, y, z, rx, ry, rz ao longo do arco da folha
      [1.5, 20, -1, 2.8, 3.4, 1.4],
      [4.5, 22.5, -1.2, 3.4, 4, 1.4],
      [8, 23.8, -1.4, 3.8, 4, 1.3],
      [11.5, 23, -1.6, 3.4, 3.6, 1.25],
      [14, 21, -1.8, 2.4, 3, 1.1],
      [15.3, 18, -2, 1.3, 2.4, 0.9],
      [15.8, 15.8, -2.1, 0.8, 1.6, 0.7],
    ]
    for (const [x, y, z, rx, ry, rz] of blade) {
      ellipsoid(body, [side * x, y, z], [rx, ry, rz], leaf)
      // face inferior mais escura e luz na borda de cima
      ellipsoid(body, [side * x, y - ry * 0.55, z + 0.4], [rx * 0.85, ry * 0.45, rz * 0.9], leafUnder)
    }
    // nervura central escura seguindo o arco
    for (let i = 0; i < blade.length - 1; i++) {
      const [x1, y1, z1, , , rz1] = blade[i]
      const [x2, y2, z2, , , rz2] = blade[i + 1]
      voxelLine(body, [side * x1, y1, z1 + rz1], [side * x2, y2, z2 + rz2], greenDark, 0.55)
    }
    body.set(side * 16, 14.5, -2.1, leafUnder)
  }

  // olhos grandes e redondos vermelho-escuros, pupila e brilho
  for (const side of [-1, 1] as const) {
    const cx = side * 4.6
    const rows: Array<[number, number]> = [
      [13, 1.5],
      [12, 2.5],
      [11, 2.5],
      [10, 2.5],
      [9, 2.5],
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
    const px = Math.round(cx)
    for (const y of [10, 11]) body.set(px, y, frontZ(px, y), pupil)
    body.set(px - side, 12, frontZ(px - side, 12), white)
    body.set(px + side, 8, frontZ(px + side, 8), white)
    // bochecha levemente rosada
    const bx = side * 8
    body.set(bx, 7, frontZ(bx, 7), blush)
    body.set(bx, 6, frontZ(bx, 6), blush)
  }

  // boca em ω (dois arcos, como na folha)
  const mouth: Array<[number, number]> = [
    [-3, 7], [-2, 6], [-1, 6], [0, 7],
    [1, 6], [2, 6], [3, 7],
  ]
  for (const [x, y] of mouth) body.set(x, Math.round(y), frontZ(x, Math.round(y)), mouthLine)

  const jaw = new VoxelGrid()
  ellipsoid(jaw, [0, 0, 1.2], [3, 1.4, 1.9], cream)
  jaw.box(-2, 2, 1, 2, 2, 3, tongue)

  return createRoundVoxelRig({
    body,
    jaw,
    voxelSize: 0.0625,
    groundLift: -0.03125,
    bubbleColors: ['#FFFFFF', '#BBF7D0', '#22C55E'],
    bubbleTravel: 7.5,
  })
}

// Palmon desenhada em grade 2x mais fina (voxel 0,036), fiel à folha de
// referência do anime: corpo verde-pálido amarelado, cabeça redonda grande
// com olhos verde-escuros enormes e sorriso largo com presinhas, flor de
// pétalas magenta caídas como chapéu com centro amarelo e gavinha
// laranja-vermelha enrolada em espiral, braços-folha longos e planos com
// nervuras terminando em 3 garras (faixa roxa, ponta verde), pernas de
// raiz com pés espalhados e caudinha de folha nas costas.
export function createPalmonVoxelRig() {
  const size = 0.036
  const body = '#C9D67C'
  const bodyLight = '#DCE89A'
  const bodyShade = '#A9BC5E'
  const leafArm = '#B7C96B'
  const vein = '#8FA84C'
  const petal = '#D12E7E'
  const petalLight = '#E85A9E'
  const petalDark = '#A81E63'
  const centerYellow = '#F7D038'
  const stamen = '#F59E0B'
  const spiral = '#E8501E'
  const spiralTip = '#C93A12'
  const eyeDark = '#0B3D24'
  const eyeGreen = '#146B3E'
  const eyeBright = '#2E9E63'
  const white = '#FFFFFF'
  const mouthDark = '#7A3B4F'
  const mouthPink = '#F2A7B8'
  const blush = '#F2A7B8'
  const clawPurple = '#8B3FA0'
  const clawGreen = '#3E9B4F'

  // torso curto e rechonchudo, barriga mais clara
  const torso = ellipsoid(new VoxelGrid(), [0, 6, 0], [7.4, 7, 6], body)
  ellipsoid(torso, [0, 4.5, 3.4], [6, 5.5, 3.4], bodyLight)
  ellipsoid(torso, [0, 0.5, 0], [7.6, 2.6, 5.8], bodyShade)
  // marquinhas ovais na coluna (vista de costas da folha)
  for (const y of [3, 6, 9]) {
    torso.set(0, y, -6, vein)
    torso.set(0, y + 1, -6, vein)
  }
  // caudinha de folha e espinhos nas costas
  voxelLine(torso, [0, 2.5, -5], [0, 4.5, -11], leafArm, 1.7)
  voxelLine(torso, [0, 4.5, -11], [0, 6, -14.5], leafArm, 1.0)
  torso.set(0, 6, -15, vein)
  voxelLine(torso, [0, 8, -5.5], [0, 10, -8], bodyShade, 0.9)
  voxelLine(torso, [0, 11, -5], [0, 12.5, -7], bodyShade, 0.8)

  // cabeça redonda grande
  const head = ellipsoid(new VoxelGrid(), [0, 5, 0], [11, 9, 9], body)
  ellipsoid(head, [0, 1.5, 4.8], [8, 4.5, 4.8], bodyLight)
  ellipsoid(head, [0, -1.5, 1], [8, 3, 7], bodyShade)

  const frontZ = (x: number, y: number): number => {
    const main = 9 * Math.sqrt(Math.max(0, 1 - (x / 11) ** 2 - ((y - 5) / 9) ** 2))
    const muzzle = 4.8 + 4.8 * Math.sqrt(Math.max(0, 1 - (x / 8) ** 2 - ((y - 1.5) / 4.5) ** 2))
    return Math.round(Math.max(main, muzzle))
  }

  // olhos bem grandes, redondos e brilhantes, com olhar doce
  for (const side of [-1, 1] as const) {
    const cx = side * 4.9
    const cy = 4.9
    for (let dy = -4; dy <= 4; dy++) {
      for (let dx = -4; dx <= 4; dx++) {
        const d = Math.sqrt((dx / 3.6) ** 2 + (dy / 3.9) ** 2)
        if (d > 1) continue
        const x = Math.round(cx + dx)
        const y = Math.round(cy + dy)
        const color = dy >= 2 ? eyeDark : dy >= -1 ? eyeGreen : eyeBright
        head.set(x, y, frontZ(x, y), color)
      }
    }
    const px = Math.round(cx)
    // brilho principal grande (2x2) e brilhozinho inferior
    for (const [hx, hy] of [[px - side, 6], [px - side * 2, 6], [px - side, 7], [px - side * 2, 7]] as const) {
      head.set(hx, hy, frontZ(hx, hy), white)
    }
    head.set(px + side * 2, 3, frontZ(px + side * 2, 3), white)
    head.set(px + side, 2, frontZ(px + side, 2), white)
    // cílios curtinhos no canto externo superior
    head.set(px + side * 4, 7, frontZ(px + side * 4, 7), eyeDark)
    head.set(px + side * 4, 8, frontZ(px + side * 4, 8), eyeDark)
  }

  // bochechas levemente rosadas, discretas sob os olhos
  for (const side of [-1, 1] as const) {
    for (const dx of [-1, 0, 1]) {
      const x = side * 7 + dx
      head.set(x, 0, frontZ(x, 0), blush)
    }
    head.set(side * 7, -1, frontZ(side * 7, -1), blush)
  }

  // sorrisinho fofo em arco, pequeno e suave, sem dentes
  const smile: Array<[number, number]> = [
    [-4, 1], [-3, 0], [-2, -1], [-1, -1], [0, -1],
    [1, -1], [2, -1], [3, 0], [4, 1],
  ]
  for (const [x, y] of smile) {
    head.set(x, y, frontZ(x, y), mouthDark)
  }
  // linguinha rosa discreta sob o centro do sorriso
  head.set(-1, -2, frontZ(-1, -2), mouthPink)
  head.set(0, -2, frontZ(0, -2), mouthPink)
  head.set(1, -2, frontZ(1, -2), mouthPink)

  // flor: pétalas magenta caídas como chapéu ao redor do topo da cabeça
  const flower = new VoxelGrid()
  const petalAt = (angle: number, droop: number, length: number) => {
    const dx = Math.sin(angle)
    const dz = Math.cos(angle)
    // cadeia de elipsoides achatados do centro para fora e para baixo
    const steps: Array<[number, number, number, number]> = [
      // distância, y, largura, espessura
      [2.5, 13.2, 3.0, 1.6],
      [5.5, 13.0, 3.2, 1.5],
      [8.5, 12.0, 3.2, 1.4],
      [11, 10.2, 3.4, 1.3],
      [length, 10.2 - droop, 2.4, 1.1],
    ]
    for (const [dist, y, w, t] of steps) {
      ellipsoid(flower, [dx * dist, y, dz * dist], [Math.abs(dz) * w + 1.2, t, Math.abs(dx) * w + 1.2], petal)
      ellipsoid(flower, [dx * dist, y - t * 0.8, dz * dist], [Math.abs(dz) * w * 0.85 + 1, t * 0.6, Math.abs(dx) * w * 0.85 + 1], petalDark)
    }
    voxelLine(flower, [dx * 3, 14.2, dz * 3], [dx * length, 11 - droop, dz * length], petalLight, 0.55)
    // ponta clara e ondulada
    ellipsoid(flower, [dx * (length + 1.4), 9.6 - droop, dz * (length + 1.4)], [1.5, 1.1, 1.5], petalLight)
  }
  // pétala frontal apontando para a testa, laterais e traseiras
  petalAt(0, 3.4, 12)
  petalAt(1.05, 4.2, 12.5)
  petalAt(-1.05, 4.2, 12.5)
  petalAt(2.1, 3.6, 12)
  petalAt(-2.1, 3.6, 12)
  petalAt(Math.PI, 2.8, 11.5)

  // centro amarelo em estrela com estames
  ellipsoid(flower, [0, 12.8, 0], [4.6, 1.7, 4.6], centerYellow)
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4
    voxelLine(flower, [Math.sin(a) * 2, 13.4, Math.cos(a) * 2], [Math.sin(a) * 5.2, 13.2, Math.cos(a) * 5.2], centerYellow, 0.75)
  }
  for (const [x, z] of [[-1.6, 1], [1.6, 1], [0, -1.4], [-1, -0.6], [1, -0.6]] as const) {
    voxelLine(flower, [x, 13.6, z], [x * 1.5, 15.6, z * 1.5], stamen, 0.65)
    flower.set(Math.round(x * 1.5), 16, Math.round(z * 1.5), spiral)
  }

  // gavinha laranja subindo e enrolando em espiral
  voxelLine(flower, [0, 13.8, -0.5], [0.4, 18, -0.5], centerYellow, 1.15)
  voxelLine(flower, [0.4, 18, -0.5], [0.8, 20.4, -0.5], stamen, 1.1)
  const spiralPts: Array<[number, number]> = []
  for (let i = 0; i <= 14; i++) {
    const t = i / 14
    const a = Math.PI * 0.5 + t * Math.PI * 1.85
    const r = 3.4 - t * 2.0
    spiralPts.push([0.8 + Math.cos(a) * r + r, 23.2 + Math.sin(a) * r])
  }
  for (let i = 0; i < spiralPts.length - 1; i++) {
    const [x1, y1] = spiralPts[i]
    const [x2, y2] = spiralPts[i + 1]
    voxelLine(flower, [x1, y1, -0.5], [x2, y2, -0.5], i > 9 ? spiralTip : spiral, 1.15 - i * 0.035)
  }

  // braço-folha longo e plano com nervuras, 3 garras na ponta
  const vineArm = (side: number) => {
    const grid = new VoxelGrid()
    // lâmina da folha: larga no meio, afinando nas pontas, levemente curvada
    for (let i = 0; i <= 17; i++) {
      const t = i / 17
      const y = -i
      const x = side * (Math.sin(t * Math.PI * 0.62) * 3.4)
      const half = 1.8 + Math.sin(Math.min(1, t * 1.25) * Math.PI) * 3.4
      const z = Math.sin(t * Math.PI) * 1.1
      ellipsoid(grid, [x, y, z], [half, 1.5, 1.15], leafArm)
    }
    // nervura central e nervuras laterais na frente da folha
    for (let i = 1; i <= 16; i++) {
      const t = i / 17
      const x = side * (Math.sin(t * Math.PI * 0.62) * 3.4)
      const z = Math.sin(t * Math.PI) * 1.1 + 1.15
      grid.set(Math.round(x), -i, Math.round(z), vein)
      if (i % 3 === 0) {
        voxelLine(grid, [x, -i, z], [x + side * 2.6, -i - 1.6, z - 0.5], vein, 0.42)
        voxelLine(grid, [x, -i, z], [x - side * 2.6, -i - 1.6, z - 0.5], vein, 0.42)
      }
    }
    // 3 garras longas: faixa roxa na base, ponta verde afiada
    const tipX = side * 3.3
    for (const finger of [-1, 0, 1]) {
      const fx = tipX + finger * 2.9
      voxelLine(grid, [tipX + finger * 1.8, -15.5, 0.5], [fx, -17.8, 1.1], clawPurple, 1.35)
      voxelLine(grid, [fx, -17.8, 1.1], [fx + finger * 0.7, -19.2, 1.9], clawGreen, 0.9)
      grid.set(Math.round(fx + finger * 0.8), -19.9, 2, clawGreen)
    }
    return grid
  }

  // perna de raiz com pé espalhado
  const rootFoot = (side: number) => {
    const grid = voxelLine(new VoxelGrid(), [0, 0, 0], [side * 0.8, -7, 0.2], body, 2.5)
    ellipsoid(grid, [side * 0.9, -8.5, 0.8], [3.4, 2.2, 3.8], body)
    ellipsoid(grid, [side * 0.9, -9.3, 1.6], [3.6, 1.4, 4], bodyShade)
    for (const toe of [-1.6, -0.55, 0.55, 1.6]) {
      voxelLine(grid, [side * 0.9 + toe * 1.4, -9.6, 3.6], [side * 0.9 + toe * 2.1, -10.4, 7.6 - Math.abs(toe)], body)
      grid.set(Math.round(side * 0.9 + toe * 2.1), -10.3, Math.round(8 - Math.abs(toe)), bodyShade)
    }
    voxelLine(grid, [side * 0.9, -9.6, -2.4], [side * 1.2, -10.4, -5.4], body)
    return grid
  }

  return createVoxelBipedRig(
    (bodyGroup, add) => {
      const t = add(bodyGroup, [0, 10.5, 0], torso)
      const h = add(t, [0, 12.5, 0.6], head)
      named(add(h, [0, 0, 0], flower), 'hibiscus')
      const jaw = add(
        h,
        [0, -0.6, 5.4],
        ellipsoid(new VoxelGrid(), [0, -0.4, 1.6], [4.4, 1.7, 2.6], bodyLight).box(-1, 0, 2, 1, 0, 3, mouthPink)
      )
      return {
        torso: t,
        head: h,
        jaw,
        arms: [
          named(add(t, [8, 10, 0.4], vineArm(1)), 'vine-claws'),
          named(add(t, [-8, 10, 0.4], vineArm(-1)), 'vine-claws'),
        ],
        legs: [add(bodyGroup, [4.2, 10.5, 0], rootFoot(1)), add(bodyGroup, [-4.2, 10.5, 0], rootFoot(-1))],
      }
    },
    {
      voxelSize: size,
      propScale: 2,
      mouth: [0, 1, 9.5],
      chest: [0, 16.5, 7.5],
      grip: [0, 6, 13],
      special: createVoxelBipedProjectile({
        grid: new VoxelGrid()
          .box(-2, 0, -1, 2, 0, 2, '#4ADE80')
          .box(0, -2, -1, 0, 2, 2, '#22C55E')
          .set(-2, 1, 2, '#A855F7')
          .set(2, -1, 2, '#A855F7'),
        size: size * 2,
        colors: ['#DCFCE7', '#4ADE80', '#9333EA'],
        joint: 'hand',
        origins: [[0, -0.35, 0.35]],
        range: 0.9,
        spin: 6,
      }),
    }
  )
}

export function createTogemonVoxelRig() {
  const size = 0.079
  const cactus = '#6BA35A'
  const cactusDark = '#47744D'
  const cactusLight = '#92BC68'
  const faceShade = '#393B3C'
  const torso = ellipsoid(new VoxelGrid(), [0, 5.65, -0.05], [5.1, 6.7, 4.25], cactus)
  for (const side of [-1, 1]) {
    voxelLine(torso, [side * 1.35, 1.45, 3.0], [side * 2.5, 5.25, 3.75], cactusLight, 1.04)
    voxelLine(torso, [side * 2.5, 5.25, 3.75], [side * 2.42, 9.1, 3.18], cactusLight, 1.05)
    voxelLine(torso, [side * 3.5, 2.95, 2.67], [side * 4.32, 7.85, 2.24], cactusDark)
    for (const [x, y, z] of [[2, 2, 4], [1, 5, 4], [3, 7, 4], [4, 4, 3], [4, 8, -2], [3, 5, -4], [2, 9, -4]]) {
      torso.set(side * x, y, z, '#3E684B')
      torso.set(side * x, y + 1, z, '#C4C78D')
    }
  }
  const head = ellipsoid(new VoxelGrid(), [0, 2.5, -0.17], [4.22, 3.85, 3.87], cactus)
  for (const side of [-1, 1]) {
    ellipsoid(head, [side * 2.21, 2.53, 3.34], [1.1, 1.5, 0.92], faceShade)
    head.set(side * 2, 2, 4, '#292D32').set(side * 2, 3, 4, '#292D32')
    voxelLine(head, [side * 1.35, 5, 0.22], [side * 2.71, 7.35, -0.75], '#CD733B', 1.07)
    head.set(side * 3, 7, -1, '#EDA257')
  }
  voxelLine(head, [0, 5.2, 0.2], [0, 8.2, -1.15], '#DB8242', 1.29)
  head.set(0, 9, -1, '#F1B369').set(0, 1, 4, faceShade)

  const boxingArm = (side: number, lift: number) => {
    const grid = voxelLine(new VoxelGrid(), [0, 0, 0], [side * 2.7, -1.12, 0.2], cactusDark, 1.45)
    voxelLine(grid, [side * 2.7, -1.12, 0.2], [side * 4.22, lift, 0.85], cactus, 1.47)
    grid.set(side * 3, 0, 2, '#C0CD8A')
    return grid
  }
  const boxingGlove = (side: number) => {
    const grid = ellipsoid(new VoxelGrid(), [0, -0.95, -0.25], [2.04, 1.64, 1.75], '#8F3545')
    ellipsoid(grid, [0, 0.94, 0.84], [2.52, 2.55, 2.35], '#CD424B')
    ellipsoid(grid, [-side * 1.68, 0.11, 1.45], [1.28, 1.47, 1.52], '#AF3849')
    voxelLine(grid, [0, -0.45, 2], [side * 1.45, 1.9, 2.75], '#E86463', 1.07)
    grid.box(-1, -1, 1, 1, -1, 2, '#EFE1CE')
    return grid
  }
  const foot = (side: number) => {
    const grid = voxelLine(new VoxelGrid(), [0, 0, 0], [side, -4, 0.56], cactusDark, 1.66)
    ellipsoid(grid, [side * 0.85, -4.03, 1.22], [2.35, 1.57, 2.72], cactus)
    grid.set(side * 2, -4, 3, cactusLight)
    return grid
  }

  return createVoxelBipedRig(
    (body, add) => {
      const t = add(body, [0, 5.5, 0], torso)
      const h = add(t, [0, 8.8, 0.2], head)
      const jaw = add(h, [0, 0.15, 2.44], new VoxelGrid().box(-1, 0, 0, 1, 0, 1, faceShade))
      const arm = (side: number, lift: number) => {
        const stem = add(t, [side * 4.1, 6.77, 0.15], boxingArm(side, lift))
        named(add(stem, [side * 4.25, lift, 0.82], boxingGlove(side)), 'boxing-glove')
        return stem
      }
      return {
        torso: t,
        head: h,
        jaw,
        arms: [arm(1, 2.35), arm(-1, 0.5)],
        legs: [add(body, [2.15, 5.5, 0], foot(1)), add(body, [-2.15, 5.5, 0], foot(-1))],
      }
    },
    {
      voxelSize: size,
      mouth: [0, 0.5, 8.0],
      chest: [0, 11.2, 9.6],
      grip: [0, 3.6, 8.8],
      special: createVoxelBipedProjectile({
        grid: new VoxelGrid()
          .box(-3, 0, 0, 3, 0, 0, '#BEF264')
          .box(0, -3, 0, 0, 3, 0, '#BEF264')
          .box(0, 0, -2, 0, 0, 3, '#FFFFFF'),
        size,
        colors: ['#ECFCCB', '#A3E635', '#16A34A'],
        joint: 'torso',
        origins: [
          [0.2, 0.42, 0.54],
          [-0.2, 0.42, 0.54],
        ],
        range: 0.94,
        spin: 7,
      }),
    }
  )
}

interface FloralFairyDesign {
  tier: 'ultimate' | 'mega'
  voxelSize: number
  petal: string
  petalLight: string
  dress: string
  leaf: string
  hair: string
  accent: string
  energy: EnergyColors
}

const LILLYMON: FloralFairyDesign = {
  tier: 'ultimate',
  voxelSize: 0.073,
  petal: '#D8588C',
  petalLight: '#F3A0BC',
  dress: '#B54B7B',
  leaf: '#548E62',
  hair: '#70A162',
  accent: '#A7C97E',
  energy: ['#FFF1F2', '#FDA4AF', '#E11D48'],
}

const ROSEMON: FloralFairyDesign = {
  tier: 'mega',
  voxelSize: 0.073,
  petal: '#AF354A',
  petalLight: '#DA5D66',
  dress: '#753049',
  leaf: '#477859',
  hair: '#D6B471',
  accent: '#D0A85F',
  energy: ['#FFF1F2', '#F43F5E', '#9F1239'],
}

function createFloralFairyRig(d: FloralFairyDesign) {
  const rose = d.tier === 'mega'
  const skin = '#ECD0B8'
  const legHeight = rose ? 10.5 : 8.5
  const torso = ellipsoid(new VoxelGrid(), [0, 4.73, 0], [rose ? 2.95 : 2.6, 3.68, 2.23], d.dress)
  ellipsoid(torso, [0, 5.61, 1.18], [2.26, 2.06, 1.48], d.petal)
  ellipsoid(torso, [0, 7.1, 1.12], [1.45, 1.0, 1.35], skin)
  const head = ellipsoid(new VoxelGrid(), [0, 2.4, 0.1], [rose ? 3.19 : 3.68, 3.62, 3.06], skin)

  for (const side of [-1, 1]) {
    voxelLine(head, [side * 2.5, 4.35, 0.5], [side * 3.1, 1.15, 1.04], d.hair, 1.12)
    head.set(side, 3, 3, '#4D3C52').set(side * 2, 3, 3, '#7F6482')
    head.set(side, 2, 3, '#7C5A6F').set(side, 4, 3, '#F4E9D7')
    if (rose) {
      voxelLine(head, [side * 1.06, 3.4, 3.27], [side * 2.9, 4.1, 2.72], d.dress, 1.0)
      head.set(side, 3, 4, '#B8647A').set(side * 2, 4, 3, d.accent)
      voxelLine(torso, [side * 2.25, 6.8, -1.15], [side * 3.32, 2.35, -2.52], d.petal, 1.65)
      voxelLine(torso, [side * 3.32, 2.35, -2.52], [side * 4.42, -3.5, -4.75], d.dress, 1.53)
      voxelLine(torso, [side * 3.62, 1.85, -3.62], [side * 5.07, -4.8, -5.42], d.petalLight, 1.08)
    }
  }
  head.set(0, 1, 3, '#9C596B')
  const crown = ellipsoid(new VoxelGrid(), [0, 5.08, -0.16], [3.32, 1.92, 2.97], d.petal)
  for (let index = 0; index < 6; index++) {
    const angle = (index * Math.PI) / 3 + (rose ? Math.PI / 6 : 0)
    const x = Math.cos(angle)
    const z = Math.sin(angle)
    const span = rose ? 3.65 : 4.35
    voxelLine(crown, [x * 1.6, 4.9, z * 1.6 - 0.32], [x * span, 6.65, z * span - 0.32], d.petal, 1.23)
    crown.set(x * span, 7.2, z * span - 0.32, d.petalLight)
    if (rose) {
      voxelLine(crown, [x * 2.28, 6.8, z * 2.28], [x * 1.05, 8.1, z * 1.27], d.petalLight, 1.07)
    } else {
      voxelLine(torso, [x * 1.2, 2.65, z * 1.6], [x * 3.35, 0.4, z * 2.7], d.petal, 1.08)
      torso.set(x * 3.48, 0, z * 2.85, d.petalLight)
    }
  }
  crown.set(0, rose ? 8 : 7, 0, rose ? '#7E3049' : '#EECF80')

  const wing = (side: number, lower: boolean) => {
    const g = new VoxelGrid()
    const length = lower ? 7 : 11
    for (let x = 0; x <= length; x++) {
      const y = Math.round(x * (lower ? -0.54 : 0.68))
      const half = Math.round(Math.sin(Math.PI * x / length) * (lower ? 1.8 : 2.55))
      const z = -Math.floor(x * 0.23)
      g.box(side * x, y - half, z, side * x, y + half, z, d.leaf)
      g.set(side * x, y, z, d.accent)
      if (half > 0) g.set(side * x, y + half, z, '#7FAE78')
    }
    return g
  }

  const arm = (side: number) => {
    const g = voxelLine(new VoxelGrid(), [0, 0, 0], [side * 1.72, -2.75, 0.55], skin, 1.12)
    ellipsoid(g, [side * 0.42, -0.55, 0.05], [1.45, 1.79, 1.51], d.petalLight)
    voxelLine(g, [side * 1.72, -2.75, 0.55], [side * 2.05, -5.25, 1.86], rose ? d.leaf : skin, 1.13)
    ellipsoid(g, [side * 2.17, -5.43, 1.94], [1.04, 1.3, 1.14], rose ? d.leaf : d.petal)
    return g
  }
  const leg = (side: number) => {
    const ankle = -legHeight + 0.5
    const g = voxelLine(new VoxelGrid(), [0, 0, 0], [side * 0.55, ankle + 3.6, 0.12], skin, 1.32)
    voxelLine(g, [side * 0.55, ankle + (rose ? 5.15 : 2.76), 0.12], [side * 0.65, ankle + 1, 0.48], rose ? d.leaf : d.petal, 1.23)
    ellipsoid(g, [side * 0.59, ankle + 0.43, 1.35], [1.23, 1.04, 1.81], rose ? d.leaf : d.petal)
    g.set(side, ankle, 3, rose ? d.accent : d.petalLight)
    return g
  }

  return createVoxelBipedRig(
    (body, add) => {
      const t = add(body, [0, legHeight, 0], torso)
      const h = add(t, [0, 7.8, 0.2], head)
      add(h, [0, 0, 0], crown)
      const jaw = add(h, [0, 0.57, 1.55], new VoxelGrid().box(-1, 0, 0, 1, 0, 1, skin).set(0, 0, 1, d.petal))
      const right = add(t, [3.0, 6.37, 0.12], arm(1))
      if (rose) {
        const jewel = ellipsoid(new VoxelGrid(), [0, 0, 0], [1.15, 1.18, 0.75], d.accent)
        jewel.set(0, 0, 1, '#C982A5').set(0, 1, 0, '#EAC4CB')
        named(add(t, [0, 5.9, 3.18], jewel), 'tifaret')
        const whip = voxelLine(new VoxelGrid(), [0, 0, 0], [0.8, -1.25, 4.1], '#37694E', 1.1)
        voxelLine(whip, [0.8, -1.25, 4.1], [2.65, -2.5, 6.9], d.leaf, 1.06)
        voxelLine(whip, [2.65, -2.5, 6.9], [5.95, -1.72, 7.4], d.leaf)
        voxelLine(whip, [5.95, -1.72, 7.4], [7.55, 0.5, 6.5], d.leaf)
        whip.set(1, 0, 3, d.accent).set(3, -1, 6, d.accent).set(5, -1, 8, d.accent).set(7, 0, 7, d.petal)
        named(add(right, [2.05, -5.45, 2], whip), 'thorn-whip')
      }
      const leaves = (side: number) => {
        const upper = named(add(t, [side * 1.77, 6.18, -1.76], wing(side, false)), 'leaf-wing')
        named(add(upper, [0, -0.45, -0.24], wing(side, true)), 'leaf-wing')
        return upper
      }
      return {
        torso: t,
        head: h,
        jaw,
        arms: [right, add(t, [-3.0, 6.37, 0.12], arm(-1))],
        legs: [add(body, [1.75, legHeight, 0], leg(1)), add(body, [-1.75, legHeight, 0], leg(-1))],
        wings: rose ? undefined : [leaves(1), leaves(-1)],
      }
    },
    {
      voxelSize: d.voxelSize,
      mouth: [0, 0.5, 7.5],
      chest: [0, 12.2, 9.2],
      grip: [0, 3.6, 8.2],
      special: createVoxelBipedProjectile({
        grid: new VoxelGrid()
          .box(-2, 0, -1, 2, 0, 1, d.energy[1])
          .box(0, -2, -1, 0, 2, 1, d.energy[1])
          .box(-1, -1, 1, 1, 1, 2, d.energy[0])
          .set(0, 0, 3, d.energy[2]),
        size: d.voxelSize,
        colors: d.energy,
        joint: 'torso',
        origins: [[0, 0.46, 0.54]],
        range: 0.94,
        spin: 5,
      }),
    }
  )
}

export const createLillymonVoxelRig = () => createFloralFairyRig(LILLYMON)
export const createRosemonVoxelRig = () => createFloralFairyRig(ROSEMON)
