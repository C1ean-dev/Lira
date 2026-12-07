import { createRoundVoxelRig } from './koromonModel'
import { createVoxelBipedProjectile } from './voxelBipedProjectile'
import { createVoxelBipedRig } from './voxelBipedRig'
import { VoxelGrid } from './voxelBuilder'
import { ellipsoid, named, voxelLine } from './voxelSculpt'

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

// Togemon redesenhado em grade 2x mais fina (voxel 0,04), fiel à
// referência composta oficial: coluna de cacto verde-amarelado vivo com
// nervuras verticais escuras e espinhos curtos por todo o corpo, olhos e
// boca como buracos negros ovais (sem dentes), tufo laranja pontudo no
// topo, braços de cacto dobrados para cima com luvas de boxe vermelhas
// enormes e pés achatados gigantes.
export function createTogemonVoxelRig() {
  const size = 0.04
  const cactus = '#7FB93E'
  const cactusLight = '#A5D84F'
  const cactusBright = '#C2E65C'
  const cactusDark = '#5C9434'
  const rib = '#3E6B2A'
  const thorn = '#2E4423'
  const hole = '#14181A'
  const holeRim = '#2C4A22'
  const tuft = '#F09A26'
  const tuftLight = '#F7B733'
  const tuftDark = '#C96A1B'
  const glove = '#D63A3A'
  const gloveLight = '#F2604D'
  const gloveDark = '#A82533'
  const cuff = '#8E1F2E'

  // nervuras verticais escuras ao redor da coluna + faixa clara entre elas
  const paintRibs = (grid: VoxelGrid, rx: number, rz: number, ribs: number) => {
    for (const cell of grid.toCells()) {
      const u = cell.x / rx
      const v = cell.z / rz
      if (u * u + v * v < 0.45) continue
      const angle = Math.atan2(v, u)
      const seg = ((angle / (Math.PI * 2)) * ribs % 1 + 1) % 1
      if (seg < 0.16) grid.set(cell.x, cell.y, cell.z, rib)
      else if (seg > 0.42 && seg < 0.62) grid.set(cell.x, cell.y, cell.z, cactusLight)
    }
  }

  // espinhos curtos e escuros espetando para fora da superfície
  const addThorns = (
    grid: VoxelGrid,
    rx: number,
    rz: number,
    skip?: (x: number, y: number, z: number) => boolean,
  ) => {
    const occupied = new Set(grid.toCells().map((c) => `${c.x},${c.y},${c.z}`))
    for (const cell of grid.toCells()) {
      const u = cell.x / rx
      const v = cell.z / rz
      const radial = u * u + v * v
      if (radial < 0.72 || radial > 1.25) continue
      const hash = Math.abs((cell.x * 73856093) ^ (cell.y * 19349663) ^ (cell.z * 83492791)) % 14
      if (hash !== 0) continue
      if (skip?.(cell.x, cell.y, cell.z)) continue
      const len = Math.sqrt(radial)
      const nx = Math.round(u / len)
      const nz = Math.round(v / len)
      if (nx === 0 && nz === 0) continue
      const tx = cell.x + nx
      const tz = cell.z + nz
      if (!occupied.has(`${tx},${cell.y},${tz}`)) grid.set(tx, cell.y, tz, thorn)
    }
  }

  // coluna inferior do cacto (tronco), levemente mais larga na base
  const torso = ellipsoid(new VoxelGrid(), [0, 7, 0], [9, 9.5, 7.6], cactus)
  ellipsoid(torso, [0, 1, 0], [8.6, 4, 7.2], cactus)
  ellipsoid(torso, [0, 13, 0], [8.4, 4.5, 7], cactus)
  ellipsoid(torso, [0, -1.5, 0], [8, 2.5, 6.6], cactusDark)
  // luz amarelada na frente da coluna
  ellipsoid(torso, [0, 7, 4.6], [6.4, 8.6, 3.4], cactusBright)
  paintRibs(torso, 9, 7.6, 12)
  addThorns(torso, 9, 7.6)

  // coluna superior (cabeça): mesma largura do tronco, topo arredondado
  const head = ellipsoid(new VoxelGrid(), [0, 6, 0], [8.7, 8.2, 7.4], cactus)
  ellipsoid(head, [0, 0, 0], [8.5, 4, 7.2], cactus)
  ellipsoid(head, [0, 6, 4.4], [6.2, 7.6, 3.4], cactusBright)
  paintRibs(head, 8.7, 7.4, 12)

  const frontZ = (x: number, y: number): number => {
    const main = 7.4 * Math.sqrt(Math.max(0, 1 - (x / 8.7) ** 2 - ((y - 6) / 8.2) ** 2))
    const glow = 4.4 + 3.4 * Math.sqrt(Math.max(0, 1 - (x / 6.2) ** 2 - ((y - 6) / 7.6) ** 2))
    return Math.round(Math.max(main, glow))
  }

  // olhos: buracos negros redondos, sem pupila nem brilho
  for (const side of [-1, 1] as const) {
    const cx = side * 3.7
    const cy = 8.6
    for (let dy = -3; dy <= 3; dy++) {
      for (let dx = -3; dx <= 3; dx++) {
        const d = Math.sqrt((dx / 2.3) ** 2 + (dy / 2.6) ** 2)
        if (d > 1.25) continue
        const x = Math.round(cx + dx)
        const y = Math.round(cy + dy)
        head.set(x, y, frontZ(x, y), d > 0.92 ? holeRim : hole)
        if (d <= 0.92) head.set(x, y, frontZ(x, y) - 1, hole)
      }
    }
  }

  // boca: buraco negro oval vertical entre e abaixo dos olhos, sem dentes
  for (let dy = -4; dy <= 4; dy++) {
    for (let dx = -2; dx <= 2; dx++) {
      const d = Math.sqrt((dx / 1.7) ** 2 + (dy / 3.4) ** 2)
      if (d > 1.3) continue
      const x = dx
      const y = Math.round(2.6 + dy)
      head.set(x, y, frontZ(x, y), d > 0.9 ? holeRim : hole)
      if (d <= 0.9) head.set(x, y, frontZ(x, y) - 1, hole)
    }
  }
  addThorns(head, 8.7, 7.4, (x, y, z) => z > 3 && Math.abs(x) < 7 && y > -2 && y < 13)

  // tufo laranja pontudo no topo: pétalas finas radiando para cima/fora
  const tuftGrid = new VoxelGrid()
  ellipsoid(tuftGrid, [0, 13.2, 0], [2, 1.1, 2], tuftDark)
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + 0.4
    const dx = Math.sin(a)
    const dz = Math.cos(a)
    const lean = i % 2 === 0 ? 5.2 : 3.8
    const height = i % 2 === 0 ? 16.2 : 17.4
    voxelLine(tuftGrid, [dx * 0.6, 13.4, dz * 0.6], [dx * lean, height, dz * lean], tuft, 0.95)
    voxelLine(tuftGrid, [dx * lean, height, dz * lean], [dx * (lean + 1.6), height + 1.2, dz * (lean + 1.6)], tuftLight, 0.5)
  }
  voxelLine(tuftGrid, [0, 13.6, 0], [0.3, 18.6, -0.3], tuft, 0.95)
  tuftGrid.set(0, 19.4, 0, tuftLight)

  // braço de cacto descendo ao longo do corpo, levemente afastado
  const cactusArm = (side: number, drop: number) => {
    const grid = new VoxelGrid()
    voxelLine(grid, [0, 0, 0], [side * 3.8, -2.8, 0.5], cactus, 3.1)
    voxelLine(grid, [side * 3.8, -2.2, 0.5], [side * 5.6, -4.4 - drop, 1], cactus, 3.0)
    ellipsoid(grid, [side * 2.2, -1.2, 2.2], [3, 2.4, 1.8], cactusLight)
    ellipsoid(grid, [side * 5.2, -3.4 - drop, 2.8], [2, 3.2, 1.6], cactusLight)
    // nervura ao longo do braço e espinhos
    voxelLine(grid, [side * 0.8, 1.6, 2.6], [side * 4.4, -1.4, 3.1], rib, 0.5)
    voxelLine(grid, [side * 5.9, -1.4 - drop, 3.4], [side * 6.3, -4.2 - drop, 3.6], rib, 0.5)
    for (const [x, y, z] of [[2.5, 1.8, 1], [5.2, -0.6, 3], [7.9, -4, 1], [1.2, -4.6, 1.5], [8.1, -5.4, 0]] as const) {
      grid.set(side * x, y - (y < -2 ? drop : 0), z, thorn)
    }
    return grid
  }

  // luva de boxe vermelha enorme pendurada: faixa do punho em cima
  // (onde o pulso entra) e punho redondo embaixo, com polegar
  const boxingGlove = (side: number) => {
    const grid = new VoxelGrid()
    // faixa do punho (cuff) mais escura em cima
    ellipsoid(grid, [0, 3.4, 0], [3.9, 2.2, 3.9], cuff)
    ellipsoid(grid, [0, 1.8, 0.2], [4.3, 2, 4.3], gloveDark)
    // punho principal bem redondo e grande, pendendo para baixo
    ellipsoid(grid, [0, -1.8, 0.4], [5.1, 5.3, 4.9], glove)
    ellipsoid(grid, [side * 0.8, -4.6, 2.6], [3.8, 3.2, 3], gloveLight)
    // polegar encostado na lateral interna/frente
    ellipsoid(grid, [-side * 3.9, 0.4, 2.6], [2.5, 3.4, 2.8], glove)
    ellipsoid(grid, [-side * 4.2, -1.6, 3.8], [1.9, 2.2, 2], gloveLight)
    // costura curva separando o polegar e brilho na parte de baixo
    voxelLine(grid, [-side * 2.2, 2.6, 4.4], [-side * 2.8, -2.2, 4.8], gloveDark, 0.55)
    voxelLine(grid, [side * 2.6, -5.8, 3.4], [side * 0.4, -6.9, 2.2], '#FF9A7A', 0.7)
    return grid
  }

  // perna curta com pé achatado gigante apontando para a frente
  const cactusFoot = (side: number) => {
    const grid = new VoxelGrid()
    voxelLine(grid, [0, 1, 0], [side * 0.6, -6.5, 0.4], cactus, 3.4)
    ellipsoid(grid, [side * 0.7, -8.6, 3], [5.2, 2.4, 7], cactus)
    ellipsoid(grid, [side * 0.7, -7.6, 5.2], [4.6, 1.9, 5], cactusLight)
    ellipsoid(grid, [side * 0.7, -9.9, 2.6], [5, 1.2, 6.6], cactusDark)
    // sulcos dos dedos na frente do pé e nervuras
    for (const groove of [-2.2, 0, 2.2]) {
      voxelLine(grid, [side * 0.7 + groove, -7.4, 5.4], [side * 0.7 + groove, -8.8, 8.8], rib, 0.5)
    }
    voxelLine(grid, [side * 0.4, 0.5, 3.2], [side * 0.7, -6, 3.6], rib, 0.5)
    for (const [x, y, z] of [[2.8, -3, 2.4], [-2.4, -5, 2.6], [3.6, -8, 5], [-3.2, -8.4, 4]] as const) {
      grid.set(side * 0.7 + x, y, z, thorn)
    }
    return grid
  }

  return createVoxelBipedRig(
    (body, add) => {
      const t = add(body, [0, 10, 0], torso)
      const h = add(t, [0, 15, 0], head)
      add(h, [0, 0, 0], tuftGrid)
      // mandíbula discreta sob a boca oval (só para a animação de comer)
      const jaw = add(h, [0, -2.2, 3.4], ellipsoid(new VoxelGrid(), [0, -0.6, 1.2], [2.8, 1.3, 2], cactus))
      const arm = (side: number, drop: number) => {
        const stem = add(t, [side * 7.8, 7.5, 0.2], cactusArm(side, drop))
        named(add(stem, [side * 6.1, -5.4 - drop, 1.3], boxingGlove(side)), 'boxing-glove')
        return stem
      }
      return {
        torso: t,
        head: h,
        jaw,
        arms: [arm(1, 0.8), arm(-1, 0)],
        legs: [add(body, [5.2, 11.5, 0], cactusFoot(1)), add(body, [-5.2, 11.5, 0], cactusFoot(-1))],
      }
    },
    {
      voxelSize: size,
      propScale: 2,
      mouth: [0, 4, 15],
      chest: [0, 22, 19],
      grip: [0, 8, 17],
      special: createVoxelBipedProjectile({
        grid: new VoxelGrid()
          .box(-3, 0, 0, 3, 0, 0, '#BEF264')
          .box(0, -3, 0, 0, 3, 0, '#BEF264')
          .box(0, 0, -2, 0, 0, 3, '#FFFFFF'),
        size: size * 2,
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

// Lillymon desenhada em grade 2x mais fina (voxel 0,036), fiel à folha
// oficial do anime: botão de tulipa rosa enorme na cabeça com gavinha
// amarela enrolada em espiral no topo, olhos pretos grandes com brilho,
// cabelo verde longo de cipó nas costas e duas mechas na frente, vestido
// rosa de pétalas todo rosa, sem ornamento no peito, luvas verdes
// longas com punho de pétalas amarelas, botas-folha verdes pontudas com
// flor amarela no tornozelo e quatro asas-folha grandes com nervuras.
export function createLillymonVoxelRig() {
  const size = 0.036
  const skin = '#F6DCC8'
  const skinShade = '#EBC3A6'
  const petal = '#F28BB4'
  const petalLight = '#F9B7D0'
  const petalDark = '#DE6B9C'
  const petalDeep = '#C94F83'
  const hair = '#7A9A4E'
  const hairLight = '#93B45E'
  const hairDark = '#55702F'
  const leaf = '#3E7A3A'
  const leafLight = '#5C9A4C'
  const leafDark = '#2C5A2E'
  const goldLight = '#E3C65A'
  const glove = '#5E8F46'
  const gloveDark = '#49703A'
  const boot = '#6E9448'
  const bootDark = '#527434'
  const yellow = '#F2C230'
  const orange = '#E8941E'
  const eyeBlack = '#1A1518'

  // costuras verticais entre as pétalas (segmentos ao redor do eixo)
  const paintPetalSeams = (
    grid: VoxelGrid,
    cz: number,
    segments: number,
    skip?: (x: number, y: number, z: number) => boolean,
  ) => {
    for (const cell of grid.toCells()) {
      if (skip?.(cell.x, cell.y, cell.z)) continue
      const angle = Math.atan2(cell.z - cz, cell.x)
      const seg = (((angle / (Math.PI * 2)) * segments) % 1 + 1) % 1
      if (seg < 0.09) grid.set(cell.x, cell.y, cell.z, petalDark)
      else if (seg > 0.42 && seg < 0.6) grid.set(cell.x, cell.y, cell.z, petalLight)
    }
  }

  // ponta de pétala cônica entre dois pontos, afinando até a extremidade
  const petalTip = (
    grid: VoxelGrid,
    from: readonly [number, number, number],
    to: readonly [number, number, number],
    baseRadius: number,
    color: string,
  ) => {
    const steps = 8
    for (let i = 0; i <= steps; i++) {
      const t = i / steps
      const p: [number, number, number] = [
        from[0] + (to[0] - from[0]) * t,
        from[1] + (to[1] - from[1]) * t,
        from[2] + (to[2] - from[2]) * t,
      ]
      ellipsoid(grid, p, [baseRadius * (1 - t) + 0.45, baseRadius * (1 - t) + 0.45, baseRadius * (1 - t) + 0.45], color)
    }
  }

  // ---- cabeça: rosto pequeno sob o botão de tulipa ----
  const head = ellipsoid(new VoxelGrid(), [0, 3, 1], [5, 5.4, 4.4], skin)
  ellipsoid(head, [0, -0.6, 1.7], [3.6, 2.7, 3.4], skin)
  ellipsoid(head, [0, -2.2, 1.2], [2.4, 1.6, 2.6], skinShade)
  // olhos pretos grandes e ovais, com um único brilho no topo
  for (const side of [-1, 1]) {
    const rows: Array<[number, number[]]> = [
      [5, [0]],
      [4, [-1, 0, 1]],
      [3, [-1, 0, 1]],
      [2, [-1, 0, 1]],
      [1, [0]],
    ]
    for (const [y, offsets] of rows) {
      for (const dx of offsets) head.set(side * 2 + dx, y, 5, eyeBlack)
    }
    head.set(side * 2, 4, 5, '#FFFFFF')
    // bochecha levemente rosada
    head.set(side * 3.9, 0.6, 4.2, '#F4A9BE').set(side * 4.3, 0.2, 3.6, '#F4A9BE')
  }
  // sorriso simpático em arco, com linguinha rosa no centro
  head.set(-2, 0, 5, '#A84A63').set(2, 0, 5, '#A84A63')
  head.set(-1, -1, 5, '#A84A63').set(0, -1, 5, '#A84A63').set(1, -1, 5, '#A84A63')
  head.set(0, -2, 5, '#E58AA0')

  // botão de tulipa rosa cobrindo o topo e as laterais da cabeça
  const bud = ellipsoid(new VoxelGrid(), [0, 8.6, -0.8], [7.8, 7.6, 7], petal)
  ellipsoid(bud, [0, 5.4, -1.6], [7.4, 5.2, 6.4], petal)
  for (const side of [-1, 1]) {
    // abas laterais do botão descendo ao lado das bochechas
    ellipsoid(bud, [side * 6.9, 4.2, 0.4], [2.3, 5.2, 4.8], petal)
    petalTip(bud, [side * 5.6, 13.5, -0.4], [side * 6.4, 16.8, -0.6], 2.1, petal)
  }
  petalTip(bud, [0, 14.5, 2.6], [0, 17.6, 2.2], 2.4, petal)
  petalTip(bud, [0, 14.5, -4.4], [0, 17.2, -5], 2.2, petal)
  // abertura frontal do botão para o rosto aparecer
  for (const cell of bud.toCells()) {
    const arch = 8.6 - Math.abs(cell.x) * 0.55
    if (cell.z > 2.2 && cell.y < arch && Math.abs(cell.x) < 5.6) bud.clear(cell.x, cell.y, cell.z)
  }
  // pétala central da frente descendo em ponta entre os olhos
  petalTip(bud, [0, 11, 4.4], [0, 5.2, 5.6], 2.9, petal)
  paintPetalSeams(bud, -0.8, 6, (x, y, z) => z > 3.4 && Math.abs(x) < 2.4 && y < 11)
  // gavinha amarela enrolada em espiral no topo
  const tendril: Array<[number, number, number]> = []
  for (let i = 0; i <= 12; i++) {
    const t = i / 12
    tendril.push([Math.sin(t * 1.9) * 1.1, 15.6 + t * 5.2, -1.2])
  }
  for (let i = 1; i <= 22; i++) {
    const a = (i / 22) * Math.PI * 1.62
    const r = 3.1 - (i / 22) * 1.7
    tendril.push([1.05 + Math.sin(a) * r, 20.8 + (1 - Math.cos(a)) * r * 0.85, -1.2])
  }
  for (let i = 1; i < tendril.length; i++) {
    voxelLine(bud, tendril[i - 1], tendril[i], i % 3 === 0 ? goldLight : yellow, 0.55)
  }

  // cabelo verde de cipó: massa longa nas costas + mechas na frente
  const hairGrid = ellipsoid(new VoxelGrid(), [0, 0.5, -4.6], [6.2, 9.5, 2.8], hair)
  ellipsoid(hairGrid, [0, -7.5, -4.2], [4.6, 3.4, 2.3], hair)
  for (const cell of hairGrid.toCells()) {
    const strand = ((cell.x % 3) + 3) % 3
    if (strand === 0) hairGrid.set(cell.x, cell.y, cell.z, hairDark)
    else if (strand === 1 && cell.z < -5.5) hairGrid.set(cell.x, cell.y, cell.z, hairLight)
    const hash = Math.abs((cell.x * 73856093) ^ (cell.y * 19349663) ^ (cell.z * 83492791)) % 23
    if (hash === 0 && cell.z < -5) hairGrid.set(cell.x, cell.y, cell.z, hairDark)
  }
  for (const side of [-1, 1]) {
    voxelLine(hairGrid, [side * 5.3, 5.5, 2.2], [side * 5.1, -2, 3], hair, 1.05)
    voxelLine(hairGrid, [side * 5.1, -2, 3], [side * 5.4, -8.5, 2.7], hair, 0.9)
    voxelLine(hairGrid, [side * 5.4, -8.5, 2.7], [side * 6, -10.6, 2.1], hairDark, 0.6)
    hairGrid.set(side * 5.1, 1.5, 4.2, hairDark).set(side * 5.3, -4.5, 4, hairDark)
  }

  // ---- tronco: vestido de pétalas todo rosa, sem ornamento ----
  const torso = ellipsoid(new VoxelGrid(), [0, 2.2, 0], [6.3, 5.8, 5.2], petal)
  ellipsoid(torso, [0, 5.5, 0.4], [5.6, 4.6, 4.6], petal)
  // pontas das pétalas da saia
  petalTip(torso, [0, -2.6, 3.4], [0, -5.6, 3.7], 2.5, petal)
  petalTip(torso, [0, -2.6, -3.6], [0, -5.6, -3.9], 2.5, petal)
  for (const side of [-1, 1]) {
    petalTip(torso, [side * 4.4, -2.4, 2.6], [side * 5, -5.2, 2.9], 2.3, petal)
    petalTip(torso, [side * 4.4, -2.4, -2.8], [side * 5, -5.2, -3.1], 2.3, petal)
    petalTip(torso, [side * 5.9, -1.9, 0], [side * 6.7, -4.6, 0], 2.2, petal)
  }
  paintPetalSeams(torso, 0, 6, (_x, y) => y > 5.5)
  // corpete e decote
  ellipsoid(torso, [0, 9, 0.2], [4.7, 4.8, 3.9], petalLight)
  ellipsoid(torso, [0, 8.2, 1.4], [4.1, 4, 3.2], petal)
  ellipsoid(torso, [0, 12.8, 1.1], [3.3, 2.3, 2.8], skin)
  ellipsoid(torso, [0, 14.6, 0.4], [1.7, 1.9, 1.6], skin)

  // ---- braço: ombro nu, luva verde longa, punho de pétalas amarelas ----
  const arm = (side: number) => {
    const g = voxelLine(new VoxelGrid(), [0, 0.6, 0], [side * 1.9, -5, 0.4], skin, 1.75)
    ellipsoid(g, [side * 0.4, 0.8, 0], [2.2, 2.1, 2.1], skin)
    // luva verde do cotovelo ao pulso, com boca larga no topo
    voxelLine(g, [side * 1.9, -4.6, 0.4], [side * 2.7, -11, 1], glove, 1.95)
    ellipsoid(g, [side * 1.9, -4.4, 0.4], [2.5, 1.7, 2.5], gloveDark)
    voxelLine(g, [side * 2.2, -6, 2.2], [side * 2.9, -10.4, 2.7], gloveDark, 0.55)
    // punho de pétalas amarelas (boca do Flow' Cannon)
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2
      const px = side * 2.7 + Math.cos(a) * 2
      const pz = 1 + Math.sin(a) * 2
      petalTip(g, [px, -11.2, pz], [side * 2.7 + Math.cos(a) * 3.1, -13.6, 1 + Math.sin(a) * 3.1], 1.15, i % 2 ? yellow : orange)
    }
    // mãozinha pálida com dedos
    ellipsoid(g, [side * 2.8, -13.2, 1.2], [1.55, 1.9, 1.45], skin)
    for (const finger of [-1, 0, 1]) {
      voxelLine(g, [side * 2.8 + finger * 0.95, -14.4, 1.4], [side * 2.8 + finger * 1.1, -16.2, 1.7], skin, 0.55)
    }
    return g
  }

  // ---- perna: coxa pálida e bota-folha verde pontuda com flor ----
  const leg = (side: number) => {
    const g = voxelLine(new VoxelGrid(), [0, 1, 0], [side * 0.4, -8, 0.2], skin, 2.15)
    ellipsoid(g, [side * 0.2, -1.5, 0.4], [2.6, 3.6, 2.6], skin)
    // cano da bota
    voxelLine(g, [side * 0.4, -10.5, 0.2], [side * 0.5, -15.5, 0.5], boot, 2.45)
    ellipsoid(g, [side * 0.45, -11.5, 0.35], [2.6, 4.6, 2.6], boot)
    // pontas de folha no topo da bota (frente e trás)
    petalTip(g, [side * 0.45, -10.4, 2.1], [side * 0.45, -7.4, 2.7], 1.7, boot)
    petalTip(g, [side * 0.45, -10.4, -1.7], [side * 0.45, -8, -2.3], 1.6, bootDark)
    voxelLine(g, [side * 0.45, -10.6, 3], [side * 0.5, -14.8, 3.2], bootDark, 0.55)
    // pé com padrão amarelo-esverdeado e sola escura
    ellipsoid(g, [side * 0.5, -16.9, 2.3], [2.6, 1.7, 4.7], boot)
    ellipsoid(g, [side * 0.5, -17.6, 2.5], [2.5, 1.1, 4.5], bootDark)
    ellipsoid(g, [side * 0.5, -16.2, 4.6], [2.1, 1.2, 2.6], '#A9B84C')
    g.set(side * 0.5, -15.8, 6.4, yellow).set(side * 1.9, -16.4, 5.4, yellow)
    g.set(-side * 0.9, -16.4, 5.4, yellow)
    // flor amarela no tornozelo, de frente
    g.set(side * 0.5, -14.6, 4.1, orange)
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + Math.PI / 6
      g.set(side * 0.5 + Math.cos(a) * 1.7, -14.6 + Math.sin(a) * 1.7, 3.9, yellow)
      g.set(side * 0.5 + Math.cos(a) * 2.6, -14.6 + Math.sin(a) * 2.6, 3.6, yellow)
    }
    return g
  }

  // ---- asa-folha grande com nervura central e nervuras laterais ----
  const leafWing = (side: number, angleDeg: number, length: number, halfWidth: number) => {
    const g = new VoxelGrid()
    const angle = (angleDeg * Math.PI) / 180
    const dir: [number, number] = [side * Math.cos(angle), Math.sin(angle)]
    const perp: [number, number] = [-dir[1], dir[0]]
    for (let t = 0; t <= length; t += 0.5) {
      const ratio = t / length
      const half = Math.max(0, Math.round(halfWidth * Math.sin(Math.PI * Math.pow(ratio, 0.72))))
      const cx = dir[0] * t
      const cy = dir[1] * t
      const sweep = -t * 0.16
      for (let w = -half; w <= half; w++) {
        const x = cx + perp[0] * w
        const y = cy + perp[1] * w
        const z = sweep - Math.abs(w) * 0.14
        const edge = Math.abs(w) >= half - 0.5 && half > 1
        g.set(x, y, z, edge ? leafLight : leaf)
        if (Math.abs(w) < half - 0.5) g.set(x, y, z - 1, leafDark)
      }
      // nervura central e nervuras laterais diagonais
      g.set(cx, cy, sweep + 0.6, leafDark)
      if (t % 5 === 2 && half > 2) {
        for (const s of [-1, 1]) {
          voxelLine(
            g,
            [cx, cy, sweep + 0.45],
            [cx + dir[0] * 3.4 + perp[0] * s * (half - 0.6), cy + dir[1] * 3.4 + perp[1] * s * (half - 0.6), sweep - Math.abs(half - 0.6) * 0.14 + 0.45],
            leafDark,
            0.32,
          )
        }
      }
    }
    petalTip(g, [dir[0] * (length - 2), dir[1] * (length - 2), -length * 0.16], [dir[0] * (length + 3), dir[1] * (length + 3), -(length + 3) * 0.16], 1.5, leaf)
    return g
  }

  return createVoxelBipedRig(
    (body, add) => {
      const t = add(body, [0, 18.5, 0], torso)
      const h = add(t, [0, 15, 0.3], head)
      add(h, [0, 0, 0], bud)
      add(h, [0, 0, 0], hairGrid)
      const jaw = add(h, [0, -2.4, 2.6], ellipsoid(new VoxelGrid(), [0, -0.4, 1], [2.2, 1.1, 1.8], skinShade))
      const wings = (side: number) => {
        const upper = named(add(t, [side * 2.6, 11, -3.2], leafWing(side, 47, 30, 6.4)), 'leaf-wing')
        named(add(upper, [0, -1.5, -0.6], leafWing(side, -36, 25, 5.4)), 'leaf-wing')
        return upper
      }
      return {
        torso: t,
        head: h,
        jaw,
        arms: [add(t, [5.9, 12, 0.4], arm(1)), add(t, [-5.9, 12, 0.4], arm(-1))],
        legs: [add(body, [3.4, 18.5, 0], leg(1)), add(body, [-3.4, 18.5, 0], leg(-1))],
        wings: [wings(1), wings(-1)],
      }
    },
    {
      voxelSize: size,
      propScale: 2,
      mouth: [0, -0.8, 8],
      chest: [0, 27, 9],
      grip: [0, 12, 11],
      special: createVoxelBipedProjectile({
        grid: new VoxelGrid()
          .box(-3, 0, 0, 3, 0, 0, '#F472B6')
          .box(0, -3, 0, 0, 3, 0, '#F472B6')
          .box(-1, -1, 1, 1, 1, 2, '#FFF1F2')
          .set(0, 0, 3, '#E11D48'),
        size: size * 2,
        colors: ['#FFF1F2', '#FDA4AF', '#E11D48'],
        joint: 'torso',
        origins: [
          [0.3, 0.42, 0.54],
          [-0.3, 0.42, 0.54],
        ],
        range: 0.94,
        spin: 5,
      }),
    }
  )
}

// Rosemon desenhada em grade fina (voxel 0,034), fiel às referências
// oficiais (Reference Book, Encounters, New Century, tri): rosa vermelha
// enorme cobrindo os olhos como máscara, rosto pálido só com a boca,
// manto de folhas verdes pontudas atrás da cabeça e sobre os ombros,
// rabo de cavalo loiro longo preso com rosinhas, vestido vermelho com
// Tiferet rosa no peito e cipó dourado cruzando o tronco, luvas
// vermelhas com cipó dourado enrolado, capa branca de pétalas enormes
// nas costas, botas pretas de cano alto com salto e o chicote de
// espinhos amarelo-esverdeado na mão direita.
export function createRosemonVoxelRig() {
  const size = 0.034
  const skin = '#F6DCC8'
  const skinShade = '#EBC3A6'
  const rose = '#C1273F'
  const roseLight = '#E4576B'
  const roseDark = '#8E1B30'
  const roseDeep = '#6E1224'
  const dress = '#B01E38'
  const dressLight = '#D63A52'
  const dressDark = '#7E1428'
  const leaf = '#3E7A3A'
  const leafLight = '#5C9A4C'
  const leafDark = '#2C5A2E'
  const blonde = '#E8C86A'
  const blondeLight = '#F6DE9A'
  const blondeDark = '#C9A243'
  const gold = '#D9A83C'
  const goldLight = '#F0CE7A'
  const black = '#23232B'
  const blackLight = '#3D3D4A'
  const capeWhite = '#F4F1EC'
  const capeShade = '#D8D2C8'
  const vine = '#B9C93C'
  const vineDark = '#8FA32E'
  const thorn = '#EDE8BC'

  // ponta cônica entre dois pontos, afinando até a extremidade
  const tip = (
    grid: VoxelGrid,
    from: readonly [number, number, number],
    to: readonly [number, number, number],
    baseRadius: number,
    color: string,
  ) => {
    const steps = 8
    for (let i = 0; i <= steps; i++) {
      const t = i / steps
      const p: [number, number, number] = [
        from[0] + (to[0] - from[0]) * t,
        from[1] + (to[1] - from[1]) * t,
        from[2] + (to[2] - from[2]) * t,
      ]
      ellipsoid(grid, p, [baseRadius * (1 - t) + 0.45, baseRadius * (1 - t) + 0.45, baseRadius * (1 - t) + 0.45], color)
    }
  }

  // folha/pétala alongada e pontuda entre dois pontos, com nervura
  const blade = (
    grid: VoxelGrid,
    from: readonly [number, number, number],
    to: readonly [number, number, number],
    halfWidth: number,
    color: string,
    ribColor: string,
    edgeColor?: string,
    fillBack = true,
  ) => {
    const dx = to[0] - from[0]
    const dy = to[1] - from[1]
    const dz = to[2] - from[2]
    const length = Math.hypot(dx, dy)
    const perp: [number, number] = length > 0 ? [-dy / length, dx / length] : [1, 0]
    const steps = Math.max(4, Math.round(length * 1.6))
    for (let i = 0; i <= steps; i++) {
      const t = i / steps
      const cx = from[0] + dx * t
      const cy = from[1] + dy * t
      const cz = from[2] + dz * t
      const half = halfWidth * Math.sin(Math.PI * Math.pow(t, 0.78))
      for (let w = -half; w <= half; w += 0.5) {
        const edge = Math.abs(w) > half - 0.8 && half > 1.2
        grid.set(cx + perp[0] * w, cy + perp[1] * w, cz - Math.abs(w) * 0.13, edge && edgeColor ? edgeColor : color)
        if (fillBack && Math.abs(w) < half - 0.8) {
          grid.set(cx + perp[0] * w, cy + perp[1] * w, cz - Math.abs(w) * 0.13 - 1, ribColor === color ? color : ribColor)
        }
      }
      grid.set(cx, cy, cz + 0.55, ribColor)
    }
  }

  // ---- cabeça: rosto pálido sob a rosa que cobre os olhos ----
  // rosto estreito e curto: a rosa desce até o nariz e só a parte
  // inferior aparece (narizinho, boca pequena, queixo pontudo)
  const head = ellipsoid(new VoxelGrid(), [0, 2.5, 0.8], [3.7, 4.6, 3.9], skin)
  ellipsoid(head, [0, -0.9, 1.3], [2.5, 2.1, 2.8], skin)
  ellipsoid(head, [0, -2.2, 1.1], [1.6, 1.2, 2], skin)
  // narizinho e sorriso roxo pequeno (os olhos ficam sob a rosa)
  head.set(0, 1.6, 4.7, skinShade)
  head.set(-1, 0, 5, '#B04A6E').set(0, -1, 5, '#B04A6E').set(1, 0, 5, '#B04A6E')
  // cachos loiros aparecendo sob as pétalas, dos lados do rosto
  for (const side of [-1, 1]) {
    voxelLine(head, [side * 4.6, 3.2, 1.8], [side * 5, -0.4, 2.1], blonde, 0.9)
    voxelLine(head, [side * 5, -0.4, 2.1], [side * 4.4, -2.6, 2], blondeDark, 0.65)
  }

  // rosa vermelha enorme cobrindo o topo e os olhos
  const bud = ellipsoid(new VoxelGrid(), [0, 9, -0.6], [7.6, 7.8, 7], rose)
  ellipsoid(bud, [0, 5.6, -1], [7.2, 5, 6.4], rose)
  for (const side of [-1, 1]) {
    // pétalas laterais abrindo ao lado das bochechas
    ellipsoid(bud, [side * 6.6, 5, 0.2], [2.4, 4.6, 4.6], rose)
    tip(bud, [side * 7.6, 5.5, 0.4], [side * 9.6, 2.2, 0.6], 1.9, rose)
    tip(bud, [side * 4.2, 15, -0.8], [side * 5.8, 18.6, -1.4], 2.1, rose)
  }
  tip(bud, [0, 15.4, -3.8], [0, 19, -5], 2.2, rose)
  tip(bud, [0, 15.8, 2.4], [0, 18.8, 2], 2, rose)
  // abertura frontal: a rosa cobre os olhos e desce até o nariz,
  // deixando visível só a parte inferior do rosto
  for (const cell of bud.toCells()) {
    const arch = 2.9 - Math.abs(cell.x) * 0.3
    if (cell.z > 2.4 && cell.y < arch && Math.abs(cell.x) < 5.4) bud.clear(cell.x, cell.y, cell.z)
  }
  // ponta central da pétala frontal descendo até o nariz
  tip(bud, [0, 8.6, 5.2], [0, 1.9, 5.7], 2.6, rose)
  // costuras entre pétalas ao redor do botão
  for (const cell of bud.toCells()) {
    const angle = Math.atan2(cell.z + 0.6, cell.x)
    const seg = (((angle / (Math.PI * 2)) * 6) % 1 + 1) % 1
    if (seg < 0.08) bud.set(cell.x, cell.y, cell.z, roseDark)
    else if (seg > 0.44 && seg < 0.62) bud.set(cell.x, cell.y, cell.z, roseLight)
  }
  // espiral da rosa na frente do botão
  for (let i = 0; i <= 60; i++) {
    const t = i / 60
    const a = t * Math.PI * 4.4 + 0.6
    const r = 0.8 + t * 4.6
    const x = Math.cos(a) * r
    const y = 11.4 + Math.sin(a) * r * 0.92
    const inside = 1 - (x / 7.6) ** 2 - ((y - 9) / 7.8) ** 2
    if (inside <= 0) continue
    const z = -0.6 + 7 * Math.sqrt(inside)
    bud.set(x, y, z + 0.4, roseDeep)
    bud.set(x + 0.9, y + 0.7, z + 0.2, roseLight)
  }

  // rabo de cavalo loiro longo, preso com rosinhas, caindo para o lado
  const ponytail = new VoxelGrid()
  ellipsoid(ponytail, [1, 0.5, 1.2], [3, 3.4, 2.6], blonde)
  const tailPath: Array<[number, number, number]> = [
    [0, 0, 0], [-4, -0.5, -3], [-8.5, -3, -5], [-12, -7.5, -6],
    [-14, -13.5, -6.5], [-14.5, -20, -6], [-13, -26, -5], [-10.5, -30.5, -4.5],
  ]
  for (let i = 1; i < tailPath.length; i++) {
    const t = i / (tailPath.length - 1)
    voxelLine(ponytail, tailPath[i - 1], tailPath[i], blonde, 2.55 - t * 1.85)
  }
  tip(ponytail, [-10.5, -30.5, -4.5], [-8.6, -34.5, -4], 0.85, blondeDark)
  // fios mais escuros e claros ao longo do rabo
  for (const cell of ponytail.toCells()) {
    const strand = ((cell.x + cell.y) % 4 + 4) % 4
    if (strand === 0) ponytail.set(cell.x, cell.y, cell.z, blondeDark)
    else if (strand === 2 && cell.z > -6) ponytail.set(cell.x, cell.y, cell.z, blondeLight)
  }
  // rosinhas e folhinhas no prendedor
  ellipsoid(ponytail, [-1.6, 1.6, 1.6], [1.7, 1.7, 1.7], rose)
  ellipsoid(ponytail, [1.4, 0.4, 2], [1.4, 1.4, 1.4], roseLight)
  ponytail.set(-1.6, 1.6, 3.4, roseDeep).set(1.4, 0.4, 3.5, roseDark)
  tip(ponytail, [-2.6, 2.6, 0.6], [-5.2, 5, 0], 1.1, leaf)
  tip(ponytail, [2.4, 1.8, 0.8], [4.6, 4.2, 0.2], 1, leafLight)

  // ---- tronco: vestido vermelho com cipó dourado ----
  const torso = ellipsoid(new VoxelGrid(), [0, 1, 0], [5.6, 4.4, 4.4], dress)
  ellipsoid(torso, [0, 6, 0], [4.3, 4.2, 3.6], dress)
  ellipsoid(torso, [0, 11, 0.3], [5.4, 4.8, 4.4], dress)
  for (const side of [-1, 1]) {
    ellipsoid(torso, [side * 2.4, 11.6, 3], [2.6, 3.1, 2.4], dressLight)
    ellipsoid(torso, [side * 5.3, 14.6, 0], [2.4, 2.2, 2.4], dress)
  }
  // decote em V e recorte em losango no abdômen
  ellipsoid(torso, [0, 14.2, 2.6], [2.3, 3, 2.2], skin)
  ellipsoid(torso, [0, 16.2, 0.3], [1.8, 2.4, 1.8], skin)
  ellipsoid(torso, [0, 5.6, 3.1], [1.55, 2.8, 1.6], skin)
  // bainha de pétalas pontudas sobre as coxas
  tip(torso, [0, -1.6, 3.6], [0, -4.2, 4], 2.4, dress)
  tip(torso, [0, -1.6, -3.8], [0, -7.4, -4.4], 2.5, dressDark)
  for (const side of [-1, 1]) {
    tip(torso, [side * 3.8, -1.4, 2.8], [side * 4.4, -4.4, 3.1], 2.2, dress)
    tip(torso, [side * 3.8, -1.4, -3], [side * 4.4, -6.4, -3.5], 2.2, dressDark)
    tip(torso, [side * 5.4, -0.8, 0], [side * 6.3, -3.8, 0], 2.1, dress)
  }
  // cipó dourado cruzando o tronco e contornando a cintura
  voxelLine(torso, [-4.6, 13.6, 3.9], [3.9, 4.2, 4.3], gold, 0.45)
  voxelLine(torso, [4.6, 13.6, 3.9], [-3.9, 4.2, 4.3], gold, 0.45)
  for (const side of [-1, 1]) {
    voxelLine(torso, [side * 4.6, 13.6, 3.9], [side * 5.6, 10, 1.5], gold, 0.5)
    voxelLine(torso, [side * 3.9, 4.2, 4.3], [side * 4.6, 1, 2.6], gold, 0.5)
  }

  // manto de folhas verdes: folhas altas atrás da cabeça e sobre os ombros
  const collar = new VoxelGrid()
  for (const side of [-1, 1]) {
    blade(collar, [side * 2.5, 0, -2.6], [side * 9.5, 20, -5.5], 3.9, leaf, leafDark, leafLight)
    blade(collar, [side * 3.5, -0.5, -2], [side * 14, 11, -4.5], 3.5, leaf, leafDark, leafLight)
    blade(collar, [side * 1.5, 0.5, 1.5], [side * 9.5, -7.5, 2.8], 3.1, leaf, leafDark, leafLight)
    blade(collar, [side * 2, -0.5, -3], [side * 11.5, -9, -5], 3.2, leafDark, leaf, leafLight)
  }
  blade(collar, [0, 0.5, -3.2], [0, 17, -6.5], 3.6, leaf, leafDark, leafLight)

  // capa branca de pétalas enormes nas costas
  const cape = new VoxelGrid()
  const petals: Array<[number, number, number]> = [
    [-16, -35, -7], [-8.5, -40, -8], [0, -42, -8.5], [8.5, -40, -8], [16, -35, -7],
  ]
  petals.forEach(([px, py, pz], index) => {
    blade(cape, [px * 0.35, 0, -1.5], [px, py, pz], 3.7, index % 2 ? '#E9E2D6' : capeWhite, capeShade, capeShade, false)
    // marquinha dourada perto da ponta de cada pétala
    cape.set(px * 0.88, py + 5.5, pz + 1.6, gold)
    cape.set(px * 0.88 + 0.9, py + 6.4, pz + 1.4, goldLight)
  })
  ellipsoid(cape, [0, 0.5, -2.2], [5.6, 2.6, 2.4], leafDark)

  // ---- braço: luva vermelha com cipó dourado enrolado ----
  const arm = (side: number) => {
    const g = voxelLine(new VoxelGrid(), [0, 0.5, 0], [side * 3.6, -9, 0.6], dress, 1.95)
    ellipsoid(g, [side * 0.3, 0.6, 0], [2.3, 2.2, 2.3], dressLight)
    voxelLine(g, [side * 3.6, -9, 0.6], [side * 4.9, -17, 1.4], dress, 1.65)
    ellipsoid(g, [side * 5, -19, 1.8], [1.6, 2.2, 1.6], dress)
    for (const finger of [-1, 0, 1]) {
      voxelLine(g, [side * 5 + finger * 0.9, -20.4, 2], [side * 5 + finger, -22.2, 2.3], dressDark, 0.5)
    }
    // cipó dourado em espiral ao redor do braço
    let prev: [number, number, number] | null = null
    for (let i = 0; i <= 42; i++) {
      const t = i / 42
      const a = t * Math.PI * 7
      const cx = side * (0.6 + t * 4.3)
      const cy = -1 - t * 16.5
      const cz = 0.2 + t * 1.3
      const p: [number, number, number] = [cx + Math.cos(a) * 2.05, cy, cz + Math.sin(a) * 2.05]
      if (prev) voxelLine(g, prev, p, i % 6 === 0 ? goldLight : gold, 0.48)
      prev = p
    }
    return g
  }

  // chicote de espinhos amarelo-esverdeado em laço
  const whip = new VoxelGrid()
  const whipPath: Array<[number, number, number]> = []
  for (let i = 0; i <= 10; i++) {
    const t = i / 10
    whipPath.push([t * 7, -t * 5.5, 1 + t * 3.5])
  }
  for (let i = 1; i <= 36; i++) {
    const a = Math.PI * 0.72 + (i / 36) * Math.PI * 1.9
    whipPath.push([13.5 + Math.cos(a) * 6.8, -12.5 + Math.sin(a) * 7.4, 4.8 + Math.sin(a * 2) * 0.8])
  }
  for (let i = 1; i < whipPath.length; i++) {
    voxelLine(whip, whipPath[i - 1], whipPath[i], i % 3 === 0 ? vineDark : vine, 0.72)
    if (i % 4 === 0) {
      const [x, y, z] = whipPath[i]
      whip.set(x + 1.1, y + 0.7, z + 0.6, thorn)
      whip.set(x - 0.6, y - 1.1, z + 0.8, thorn)
    }
  }
  tip(whip, whipPath[whipPath.length - 1], [4.5, -19.5, 5.5], 0.85, vine)

  // florete fino dourado na outra mão
  const rapier = new VoxelGrid()
  voxelLine(rapier, [0, 0, 0], [-3.5, -13, 5.5], goldLight, 0.42)
  voxelLine(rapier, [-3.5, -13, 5.5], [-5.5, -21, 8.5], gold, 0.3)
  ellipsoid(rapier, [0.4, 0.6, -0.4], [1.5, 1.5, 1.5], rose)
  rapier.set(0.4, 0.6, 1.2, roseDeep)
  tip(rapier, [1.2, 1.4, -0.6], [3.2, 3.6, -1], 0.8, leaf)

  // ---- perna: coxa pálida e bota preta de cano alto com salto ----
  const leg = (side: number) => {
    const g = voxelLine(new VoxelGrid(), [0, 1, 0], [side * 0.3, -8, 0.2], skin, 2.25)
    ellipsoid(g, [0, -1.5, 0.2], [2.7, 3.6, 2.7], skin)
    // cano da bota
    voxelLine(g, [side * 0.3, -8, 0.2], [side * 0.45, -25.5, 0.4], black, 2.35)
    ellipsoid(g, [side * 0.4, -13.5, -0.2], [2.55, 5.2, 2.65], black)
    ellipsoid(g, [side * 0.45, -21, 0.3], [2.1, 4.4, 2.2], black)
    // pontas recortadas no topo da bota
    tip(g, [side * 0.3, -8.4, 2], [side * 0.3, -5.2, 2.5], 1.5, black)
    tip(g, [side * 0.3, -8.4, -1.8], [side * 0.3, -5.8, -2.3], 1.4, black)
    tip(g, [side * 2.1, -8.6, 0.2], [side * 2.7, -6, 0.2], 1.3, black)
    // brilho vertical na frente da bota
    voxelLine(g, [side * 0.35, -9, 2.6], [side * 0.45, -24, 2.7], blackLight, 0.5)
    // sapato de salto alto com bico fino
    ellipsoid(g, [side * 0.5, -27.8, 1.9], [2.25, 1.7, 4.3], black)
    tip(g, [side * 0.5, -28.2, 5.2], [side * 0.5, -29.2, 8.2], 1.1, black)
    voxelLine(g, [side * 0.5, -27.6, -1.7], [side * 0.5, -29.2, -2.3], black, 0.72)
    ellipsoid(g, [side * 0.5, -28.9, 2.4], [2.1, 0.75, 3.9], blackLight)
    return g
  }

  return createVoxelBipedRig(
    (body, add) => {
      const t = add(body, [0, 30, 0], torso)
      add(t, [0, 15.5, -0.5], collar)
      add(t, [0, 14.5, -2.5], cape)
      // Tiferet: joia rosa redonda no peito
      const jewel = ellipsoid(new VoxelGrid(), [0, 0, 0], [2.05, 2.05, 1.4], '#F2A7C3')
      ellipsoid(jewel, [-0.7, 0.8, 1.1], [1, 1, 0.7], '#FBD3E2')
      jewel.set(0, 0, 1.6, '#C95D8A').set(0, 1.1, 1.4, '#C95D8A').set(0, -1.1, 1.4, '#C95D8A')
      jewel.set(-1.1, 0, 1.4, '#C95D8A').set(1.1, 0, 1.4, '#C95D8A')
      named(add(t, [0, 12.6, 4.7], jewel), 'tifaret')
      const h = add(t, [0, 16.5, 0.3], head)
      add(h, [0, 0, 0], bud)
      add(h, [-1, 9.5, -5.5], ponytail)
      const jaw = add(h, [0, -1.9, 1.9], ellipsoid(new VoxelGrid(), [0, -0.3, 0.8], [1.4, 0.7, 1.2], skin))
      const right = add(t, [6, 14.5, 0], arm(1))
      named(add(right, [5, -19.5, 1.8], whip), 'thorn-whip')
      const left = add(t, [-6, 14.5, 0], arm(-1))
      named(add(left, [-5, -19.5, 1.8], rapier), 'roses-rapier')
      return {
        torso: t,
        head: h,
        jaw,
        arms: [right, left],
        legs: [add(body, [3.7, 29.5, 0], leg(1)), add(body, [-3.7, 29.5, 0], leg(-1))],
      }
    },
    {
      voxelSize: size,
      propScale: 2,
      mouth: [0, 0, 7],
      chest: [0, 41, 8],
      grip: [0, 10, 11],
      special: createVoxelBipedProjectile({
        grid: new VoxelGrid()
          .box(-3, 0, 0, 3, 0, 0, '#F43F5E')
          .box(0, -3, 0, 0, 3, 0, '#F43F5E')
          .box(-1, -1, 1, 1, 1, 2, '#FFF1F2')
          .set(0, 0, 3, '#9F1239'),
        size: size * 2,
        colors: ['#FFF1F2', '#F43F5E', '#9F1239'],
        joint: 'torso',
        origins: [[0, 0.46, 0.54]],
        range: 0.94,
        spin: 5,
      }),
    }
  )
}
