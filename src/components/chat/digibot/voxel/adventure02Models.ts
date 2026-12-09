import { createVoxelBipedProjectile } from './voxelBipedProjectile'
import { createVoxelBipedRig } from './voxelBipedRig'
import { VoxelGrid } from './voxelBuilder'
import { ellipsoid, named, sweptWing, voxelLine, voxelRing } from './voxelSculpt'
import { createVoxelWolfRig } from './voxelWolfRig'

export function createWormmonVoxelRig() {
  // Grade fina (voxel 0,045, propScale 2): lagarta verde-limão viva da
  // referência composta — antenas verdes longas caídas para os lados,
  // X rosa na testa, boca roxa oval, corpo segmentado com faixas escuras
  // e espinhos rosa nas laterais/dorso (não antenas roxas nem corpo opaco).
  const green = '#7AC74F'
  const lime = '#A8D93A'
  const pale = '#CDE86B'
  const darkGreen = '#4E8F3A'
  const band = '#3E5A3A'
  const pink = '#E84393'
  const pinkLight = '#F77FB1'
  const purple = '#7B4B94'

  // Corpo segmentado: quatro segmentos arredondados com faixa escura entre
  // eles e barriga mais clara embaixo.
  const hips = new VoxelGrid()
  const segments: Array<[number, number, number]> = [
    // [z, raioX, raioY]
    [-12, 6, 4.6], [-6, 7.2, 5.2], [0, 7.8, 5.8], [6, 7.4, 5.4],
  ]
  for (const [z, rx, ry] of segments) {
    ellipsoid(hips, [0, 0, z], [rx, ry, 3], green)
    ellipsoid(hips, [0, 2.2, z], [rx * 0.88, ry * 0.72, 2.6], lime)
    ellipsoid(hips, [0, -2.6, z], [rx * 0.8, ry * 0.62, 2.5], pale)
  }
  for (const z of [-9, -3, 3]) {
    ellipsoid(hips, [0, 0.6, z], [7.6, 5.2, 0.9], band)
    ellipsoid(hips, [0, 2.6, z], [6.6, 3.6, 0.9], darkGreen)
  }
  // Espinhos rosa laterais do meio (as "patinhas" da lagarta) até o chão.
  for (const side of [-1, 1]) {
    for (const z of [-6, 0]) {
      voxelLine(hips, [side * 6.5, -2, z], [side * 9, -5.5, z + 0.5], pink, 1.55)
      voxelLine(hips, [side * 9, -5.5, z + 0.5], [side * 10, -8, z + 1], pinkLight, 0.65)
    }
    // Dois espinhos rosa no dorso traseiro, apontando para cima/trás.
    voxelLine(hips, [side * 3, 4, -12], [side * 4, 8.5, -14.5], pink, 1.6)
    voxelLine(hips, [side * 4, 8.5, -14.5], [side * 4.5, 10.5, -16], pinkLight, 0.8)
  }

  // Cabeça grande verde-limão, bochechas claras.
  const head = ellipsoid(new VoxelGrid(), [0, 0, 0], [9, 7.5, 7], green)
  ellipsoid(head, [0, 2.5, 1], [8, 5.5, 6], lime)
  ellipsoid(head, [0, -3.5, 3], [7, 4, 4.5], pale)
  // Superfície frontal real da cabeça (o elipsoide verde-limão por cima
  // enterrava a pintura anterior): maior z entre as camadas + folga.
  const faceZ = (x: number, y: number) => {
    const layers: Array<[number, number, number, number, number]> = [
      // [cy, cz, rx, ry, rz]
      [0, 0, 9, 7.5, 7], [2.5, 1, 8, 5.5, 6], [-3.5, 3, 7, 4, 4.5],
    ]
    let z = 0
    for (const [cy, cz, rx, ry, rz] of layers) {
      const rest = 1 - (x / rx) ** 2 - ((y - cy) / ry) ** 2
      if (rest > 0) z = Math.max(z, cz + rz * Math.sqrt(rest))
    }
    return z + 0.75
  }
  // X rosa na testa: mapa explícito de braços grossos, bem legível
  // sobre a superfície (diagonal simples virava pontinhos no sprite).
  const xMark: Array<[number, number]> = [
    [-2, 7], [-1, 7], [1, 7], [2, 7],
    [-1, 6], [1, 6],
    [0, 5],
    [-1, 4], [1, 4],
    [-2, 3], [2, 3],
  ]
  for (const [x, y] of xMark) head.set(x, y, faceZ(x, y), '#F43F8E')
  // Olhos azuis grandes e redondos: disco 5×5 (linhas 3-5-5-5-3) com
  // mapa de cores radial, sem cílios achatando o topo do círculo.
  const eyeMap: Array<Array<string | null>> = [
    [null, '#2E7FC2', '#234E7A', '#2E7FC2', null],
    ['#234E7A', '#BFE9FF', '#FFFFFF', '#7CC7F2', '#234E7A'],
    ['#2E7FC2', '#7CC7F2', '#102A4A', '#35A6E8', '#2E7FC2'],
    ['#2E7FC2', '#35A6E8', '#102A4A', '#1D6FB8', '#2E7FC2'],
    [null, '#2E7FC2', '#1D6FB8', '#2E7FC2', null],
  ]
  for (const side of [-1, 1]) {
    const cx = side * 5
    const cy = 1
    eyeMap.forEach((row, r) => {
      row.forEach((color, c) => {
        if (!color) return
        const x = cx + (c - 2) * side
        const y = cy + (2 - r)
        head.set(x, y, faceZ(x, y), color)
      })
    })
    // Antenas verdes longas em fita: sobem, abrem para os lados e caem
    // com a ponta fina apontando para baixo/fora.
    voxelLine(head, [side * 3.5, 6.5, -1], [side * 9, 10, -2.5], lime, 0.95)
    voxelLine(head, [side * 9, 10, -2.5], [side * 15, 8, -4], green, 0.8)
    voxelLine(head, [side * 15, 8, -4], [side * 19, 2.5, -5], darkGreen, 0.6)
    voxelLine(head, [side * 19, 2.5, -5], [side * 20.5, -0.5, -5.5], darkGreen, 0.4)
  }
  // Boca roxa oval saliente no centro, com a rachadura rosa.
  ellipsoid(head, [0, -2.6, 6.6], [2.5, 3.4, 1.8], purple)
  ellipsoid(head, [0, -1.6, 7.6], [1.6, 2, 0.9], '#8E63A8')
  voxelLine(head, [0, -0.4, 8.4], [0.8, -2.2, 8.5], '#5E3578')
  voxelLine(head, [0.8, -2.2, 8.5], [-0.4, -4, 8.2], '#5E3578')

  // Patinha-espinho rosa (frente e trás), ponta no chão.
  const spikeLeg = (side: number) => {
    const leg = new VoxelGrid()
    voxelLine(leg, [0, 0, 0], [side * 2.5, -4.5, 0.5], pink, 1.7)
    voxelLine(leg, [side * 2.5, -4.5, 0.5], [side * 3.5, -8, 1], pinkLight, 0.7)
    ellipsoid(leg, [0, -1, 0], [2.4, 2.8, 2.4], green)
    return leg
  }
  // Cauda segmentada atrás, com faixa escura e ponta arredondada.
  const tail = new VoxelGrid()
  ellipsoid(tail, [0, 0, -2], [5.5, 4.5, 3], green)
  ellipsoid(tail, [0, 0.4, -5], [4.6, 3.9, 0.9], band)
  ellipsoid(tail, [0, 0.8, -7.5], [4, 3.4, 2.6], lime)
  ellipsoid(tail, [0, 1.6, -10], [2.6, 2.4, 2], green)

  // Sticky Net: rede branca disparada da boca.
  const stickyNet = new VoxelGrid()
  voxelRing(stickyNet, [0, 0, 0.8], [6.8, 5.3], '#FFFFFF')
  voxelLine(stickyNet, [-6, 0, 0], [6, 0, 2], '#ECF9F4')
  voxelLine(stickyNet, [0, -4, 0], [0, 4, 2], '#ECF9F4')
  voxelLine(stickyNet, [-4, -4, 0], [4, 4, 2], '#FFFFFF')
  voxelLine(stickyNet, [4, -4, 0], [-4, 4, 2], '#FFFFFF')

  return createVoxelWolfRig(
    0.045,
    ['#FFFFFF', '#E2E8F0', '#94A3B8'],
    (body, add) => {
      const hGrid = named(add(body, [0, 8.5, -6], hips), 'larval-segments')
      const headGroup = add(hGrid, [0, 4.5, 14], head)
      const jaw = add(headGroup, [0, -5.5, 4.5], ellipsoid(new VoxelGrid(), [0, 0, 1], [3.4, 1.6, 3], pale))
      return {
        hips: hGrid,
        head: headGroup,
        jaw,
        frontGrip: [0, -8, 6.4],
        mouth: [0, -2, 12],
        guard: [0, 21, 29],
        front: [add(hGrid, [6, 0, 9], spikeLeg(1)), add(hGrid, [-6, 0, 9], spikeLeg(-1))],
        rear: [add(hGrid, [5.5, 0, -12], spikeLeg(1)), add(hGrid, [-5.5, 0, -12], spikeLeg(-1))],
        tail: add(hGrid, [0, 1, -14], tail),
      }
    },
    { grid: stickyNet, anchor: [0, 9.6, 31.2], travel: 0.6 },
    { propScale: 2 }
  )
}

export function createStingmonVoxelRig() {
  // Grade fina (voxel 0,04, propScale 2): inseto humanoide da referência
  // composta — corpo verde-escuro, armadura preta (ombreiras com rebites
  // prateados, manoplas enormes, coxas e pés), antenas longas em fita
  // verde com listras vermelhas, franja vermelha sob o capacete, olhos
  // vermelhos ovais, garras prateadas e asas translúcidas longas caindo
  // pelas costas (não o bloco verde-claro com ferrões rosas de antes).
  const size = 0.04
  const green = '#1E6B3C'
  const greenLight = '#2E8B4F'
  const greenDark = '#144A2A'
  const black = '#23262B'
  const armorGray = '#3A3F47'
  const silver = '#C9D2DC'
  const silverDark = '#8E9AA8'
  const red = '#C0272D'
  const eyeRed = '#E5322D'
  const wingPale = '#CFE8F2'
  const wingEdge = '#9FC6DC'

  // Torso esguio verde-escuro: peitorais, abdômen segmentado, cintura
  // estreita e pelve preta.
  const torso = new VoxelGrid()
  ellipsoid(torso, [0, 11, 0], [7.2, 7.5, 4.8], green)
  ellipsoid(torso, [0, 13.5, 1.5], [6.4, 5, 4], greenLight)
  for (const side of [-1, 1]) {
    ellipsoid(torso, [side * 3.4, 13, 3.6], [3.2, 3.4, 2], greenLight)
    voxelLine(torso, [side * 6.8, 15, 2], [side * 4.5, 8, 3.4], greenDark, 1.1)
    // Ombreira preta arredondada com rebites prateados.
    ellipsoid(torso, [side * 7.6, 16.5, 0], [3.6, 3.8, 3.8], black)
    ellipsoid(torso, [side * 7.6, 17.8, 0.8], [3, 2.6, 3.2], armorGray)
    torso.set(side * 9, 18, 3, silver).set(side * 10, 15.5, 2.5, silver)
      .set(side * 8.5, 14.5, 3.5, silverDark)
  }
  ellipsoid(torso, [0, 4.5, 0.5], [4.6, 5, 3.6], green)
  for (const y of [6.5, 4, 1.5]) {
    ellipsoid(torso, [0, y, 2.6], [3.4, 1.1, 1.6], greenLight)
  }
  ellipsoid(torso, [0, -1.5, 0], [5.6, 3.6, 4], black)
  ellipsoid(torso, [0, -3, 1], [4.2, 2.4, 3], armorGray)

  // Cabeça: capacete verde pontudo, máscara afunilada, olhos vermelhos
  // ovais, franja vermelha nas laterais e antenas em fita listrada.
  const head = new VoxelGrid()
  ellipsoid(head, [0, 3, 0], [5.6, 6.2, 5.2], green)
  ellipsoid(head, [0, 5.5, 0.8], [4.9, 4.2, 4.4], greenLight)
  ellipsoid(head, [0, -1.5, 2.2], [4.2, 4.2, 3.6], green)
  voxelLine(head, [0, -3.5, 4.2], [0, -6.5, 3.2], greenDark, 1.5)
  voxelLine(head, [0, 8.5, 2.5], [0, 5, 5], greenDark, 1.2)
  // Olhos vermelhos ovais inclinados, com brilho.
  const eyeMap: Array<Array<string | null>> = [
    [null, '#7A1216', '#7A1216', null],
    ['#7A1216', eyeRed, '#FF7A5C', '#7A1216'],
    [eyeRed, eyeRed, '#FFFFFF', eyeRed],
    [null, eyeRed, '#B31B22', null],
    [null, null, '#7A1216', null],
  ]
  for (const side of [-1, 1]) {
    eyeMap.forEach((row, r) => {
      row.forEach((color, c) => {
        if (!color) return
        const x = side * 3 + (c - 1.5) * side
        const y = 5.2 - r
        const z = 5.6 - Math.abs(c - 1.5) * 0.55 - Math.abs(r - 2) * 0.3
        head.set(x, y, z, color)
      })
    })
    // Franja vermelha espetada sob o capacete, nas laterais/nuca.
    for (let i = 0; i < 5; i++) {
      voxelLine(head, [side * (4.8 + i * 0.35), 1.2 - i * 0.4, 0.8 - i * 1.1],
        [side * (6 + i * 0.3), -4 - (i % 2), -0.2 - i * 1.1], red, 0.95)
    }
    // Antena longa em fita: sobe em arco, abre para fora e cai com a
    // ponta fina; listras vermelhas alternadas ao longo dela.
    const antenna: Array<[number, number, number]> = [
      [side * 2.5, 8.5, -0.5], [side * 6, 13.5, -1.5], [side * 11, 15.5, -2.5],
      [side * 16, 13, -3.5], [side * 20, 8.5, -4], [side * 22.5, 4, -4.5],
    ]
    for (let i = 0; i < antenna.length - 1; i++) {
      voxelLine(head, antenna[i], antenna[i + 1], i % 2 ? red : green, 1.05 - i * 0.13)
    }
  }

  // Braço: parte superior verde fina e manopla preta enorme com
  // espinhos e três garras prateadas longas (o ferrão do Spiking Finish
  // sai da manopla).
  const arm = (side: number) => {
    const grid = new VoxelGrid()
    ellipsoid(grid, [0, -3, 0], [2.6, 4.5, 2.6], green)
    ellipsoid(grid, [side * 0.8, -9.5, 0.5], [4.3, 7.5, 4.3], black)
    ellipsoid(grid, [side * 0.8, -7, 2], [3.6, 5.5, 3], armorGray)
    for (const [x, y, z] of [[3.8, -6, 0], [4.2, -10, -1], [3.4, -13.5, 1]] as const) {
      voxelLine(grid, [side * x, y, z], [side * (x + 2.2), y + 1.6, z - 0.5], silverDark, 0.8)
    }
    return grid
  }
  // Garra densa: lâmina curva segmentada (bezier), base grossa
  // afunilando até a ponta, gradiente prateado do escuro ao claro,
  // anéis de segmentação e crista de brilho ao longo do dorso.
  const clawBlade = (
    grid: VoxelGrid,
    p0: [number, number, number],
    p1: [number, number, number],
    p2: [number, number, number],
    r0: number,
  ) => {
    const shades = ['#525D69', '#66727F', '#7E8B99', silverDark, '#A9B6C3', silver, '#DFE8F0']
    const ridge: Array<[number, number, number]> = []
    const steps = 16
    for (let i = 0; i <= steps; i++) {
      const t = i / steps
      const u = 1 - t
      const pos: [number, number, number] = [
        u * u * p0[0] + 2 * u * t * p1[0] + t * t * p2[0],
        u * u * p0[1] + 2 * u * t * p1[1] + t * t * p2[1],
        u * u * p0[2] + 2 * u * t * p1[2] + t * t * p2[2],
      ]
      const r = 0.34 + (r0 - 0.34) * Math.pow(u, 0.85)
      const band = i > 0 && i < steps && i % 4 === 0
      const shade = band ? '#5E6A77' : shades[Math.min(shades.length - 1, Math.floor(t * shades.length))]
      ellipsoid(grid, pos, [r * 1.08, r * 1.12, r * 1.02], shade)
      ridge.push([pos[0], pos[1] + r * 0.52, pos[2] + r * 0.58])
    }
    for (let i = 0; i < ridge.length - 1; i++) {
      const t = i / (ridge.length - 1)
      voxelLine(grid, ridge[i], ridge[i + 1], '#E8EEF4', 0.26 * (1 - t) + 0.1)
    }
  }
  const claws = (side: number) => {
    const grid = new VoxelGrid()
    for (const dx of [-2.6, 0, 2.6]) {
      // Articulação preta na base, embutindo a garra na manopla.
      ellipsoid(grid, [dx, 0.4, 1.2], [1.9, 2.1, 1.9], black)
      ellipsoid(grid, [dx, -0.6, 2], [1.55, 1.7, 1.55], armorGray)
      clawBlade(grid, [dx, -0.8, 2.2], [dx * 1.02, -6.2, 5], [dx * 1.5, -11.2, 3.4], 2.05)
    }
    return grid
  }

  // Perna: coxa preta enorme de armadura, canela verde com fendas
  // pretas e pé preto com duas garras prateadas gigantes.
  const leg = () => {
    const grid = new VoxelGrid()
    ellipsoid(grid, [0, -4.5, 0.5], [4.6, 6.5, 4.6], black)
    ellipsoid(grid, [0, -3, 2.4], [3.8, 5, 3], armorGray)
    ellipsoid(grid, [0, -13.5, 0], [2.9, 5.8, 2.9], green)
    for (const y of [-11, -13.5, -16]) grid.box(-1, y, 2.4, 1, y + 0.6, 3, greenDark)
    ellipsoid(grid, [0, -19.3, 1.5], [3.8, 2.6, 4.2], black)
    for (const dx of [-2.2, 2.2]) {
      ellipsoid(grid, [dx, -20, 4.2], [2, 1.9, 2], black)
      clawBlade(grid, [dx, -20.1, 4.8], [dx * 1.14, -20.5, 9.8], [dx * 1.22, -21.5, 13], 1.85)
    }
    voxelLine(grid, [3.4, -18.3, 1], [5.4, -16.7, 0.5], silverDark, 0.8)
    voxelLine(grid, [-3.4, -18.3, 1], [-5.4, -16.7, 0.5], silverDark, 0.8)
    return grid
  }

  // Asas de inseto: dois pares de lâminas translúcidas longas e
  // pontudas caindo pelas costas, com nervura na borda.
  const bugWing = (side: number) => {
    const grid = new VoxelGrid()
    const blade = (len: number, spread: number, drop: number, z0: number) => {
      for (let i = 0; i <= len; i++) {
        const t = i / len
        const x = side * (1 + spread * t)
        const y = 2 - drop * t
        const z = z0 - 5 * t
        const chord = Math.max(0.4, 3.2 * Math.sin(Math.PI * Math.min(1, 0.15 + t * 0.95)))
        const norm = Math.hypot(spread, drop)
        for (let w = -chord; w <= chord; w += 1) {
          grid.set(x + side * (drop / norm) * w, y + (spread / norm) * w, z,
            Math.abs(w) > chord - 1 ? wingEdge : wingPale)
        }
      }
    }
    blade(26, 20, 30, -1)
    blade(20, 15, 24, -3.5)
    return grid
  }

  return createVoxelBipedRig(
    (body, add) => {
      const t = add(body, [0, 22, 0], torso)
      const h = add(t, [0, 18.5, 0.5], head)
      const left = add(t, [8.4, 15.5, 0.2], arm(1))
      const right = add(t, [-8.4, 15.5, 0.2], arm(-1))
      named(add(left, [0.8, -16.5, 0.5], claws(1)), 'spiking-finish')
      add(right, [-0.8, -16.5, 0.5], claws(-1))
      const jaw = add(h, [0, -4.5, 2.5], new VoxelGrid().box(-2, 0, 0, 2, 1, 3, green))
      return {
        torso: t,
        head: h,
        jaw,
        arms: [left, right],
        legs: [add(body, [4.4, 22, 0], leg()), add(body, [-4.4, 22, 0], leg())],
        wings: [add(t, [2.5, 15, -3.5], bugWing(1)), add(t, [-2.5, 15, -3.5], bugWing(-1))],
      }
    },
    {
      voxelSize: size,
      propScale: 2,
      mouth: [0, 1, 15.5],
      chest: [0, 26, 18.8],
      grip: [0, 8, 17.2],
      special: createVoxelBipedProjectile({
        grid: voxelLine(new VoxelGrid(), [0, 0, -3], [0, 0, 7], silver, 1.1),
        size,
        colors: ['#FFFFFF', '#F7A1A8', red],
        joint: 'hand',
        origins: [[0, -0.8, 0.96]],
        range: 0.96,
        spin: 2,
      }),
    }
  )
}

export function createHawkmonVoxelRig() {
  // Grade fina (voxel 0,04, propScale 2): Hawkmon da referência composta
  // (arte oficial + folhas do anime) — cabeça branca/creme com cinto preto
  // de fivela prateada na testa, pena ereta vermelha de ponta amarela,
  // marcas vermelhas nas bochechas, olhos azuis, bico amarelo, gola de
  // penas brancas, corpo e asas vermelho-escuros (sem barriga branca),
  // pontas das asas pretas e pernas amarelas longas com garras prateadas.
  const size = 0.04
  const red = '#A62B25'
  const redLight = '#C13A2E'
  const redDark = '#7E1F1F'
  const cream = '#F5EFE2'
  const creamShade = '#E3D7C2'
  const black = '#24262B'
  const silver = '#C9D2DC'
  const silverDark = '#8E9AA8'
  const yellow = '#F2B705'
  const yellowDark = '#D99A06'
  const legYellow = '#D9B83C'

  // Tronco vermelho-escuro arredondado, peito um pouco mais claro com
  // escamas de pena desenhadas em arcos escuros.
  const torso = new VoxelGrid()
  ellipsoid(torso, [0, 6, -0.5], [8.6, 8.2, 6.6], red)
  ellipsoid(torso, [0, 8, 1.5], [7, 6, 4.6], redLight)
  ellipsoid(torso, [0, 1.5, 1], [5.6, 5, 4], red)
  for (const [y, w] of [[9, 4.5], [5.5, 5], [2, 4.2]] as const) {
    for (let x = -w; x <= w; x += 1) {
      const z = 5.6 - Math.abs(x) * 0.32 - Math.abs(y - 6) * 0.18
      torso.set(x, y - Math.abs(x) * 0.22, z, redDark)
    }
  }
  // Gola de penas brancas espetadas ao redor do pescoço.
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2
    const x = Math.sin(a) * 6.4
    const z = Math.cos(a) * 5 - 0.3
    if (z < -4.2) continue
    voxelLine(torso, [x * 0.82, 13.5, z * 0.82], [x, 9.6 - (i % 2), z], i % 2 ? creamShade : cream, 1.15)
  }

  // Cabeça branca/creme grande, bochechas claras.
  const head = new VoxelGrid()
  ellipsoid(head, [0, 2, 0], [8.5, 7.5, 7], cream)
  ellipsoid(head, [0, 5, -0.4], [7.6, 5.4, 6.2], '#FBF7EC')
  ellipsoid(head, [0, -1.5, 2.4], [6.8, 4.4, 4.8], cream)
  for (const side of [-1, 1]) {
    // Penas espetadas nas laterais/nuca.
    for (let i = 0; i < 4; i++) {
      voxelLine(head, [side * (7 - i * 0.5), 2.5 - i * 1.3, -1.5 - i * 1.2],
        [side * (9.2 - i * 0.4), -1.5 - i * 1.5, -2.5 - i * 1.2], i % 2 ? creamShade : cream, 1.05)
    }
    // Marca vermelha diagonal na bochecha, sob o olho.
    voxelLine(head, [side * 6.4, 1.8, 5.2], [side * 7.6, -1.6, 3.6], redLight, 0.75)
    voxelLine(head, [side * 5.6, 0.6, 6], [side * 6.8, -2.4, 4.4], red, 0.6)
  }
  // Cinto preto ao redor da testa, com fivela prateada na frente.
  ellipsoid(head, [0, 6.4, 0], [8.1, 1.7, 6.7], black)
  ellipsoid(head, [0, 8.2, -0.5], [6.4, 3.9, 5.2], '#FBF7EC')
  head.box(-1.6, 5.4, 6.3, 1, 7.6, 7, silver)
    .box(-1, 6, 7.1, 0.4, 7, 7.5, black)
    .box(-0.4, 6.3, 7.6, 0.2, 6.7, 7.9, silverDark)
  // Olhos azuis grandes e ovais sob o cinto, com brilho.
  const eyeMap: Array<Array<string | null>> = [
    [null, '#234E7A', '#234E7A', null],
    ['#234E7A', '#7CC7F2', '#BFE9FF', '#234E7A'],
    ['#2E7FC2', '#102A4A', '#FFFFFF', '#2E7FC2'],
    ['#2E7FC2', '#102A4A', '#35A6E8', '#2E7FC2'],
    [null, '#1D6FB8', '#1D6FB8', null],
  ]
  for (const side of [-1, 1]) {
    eyeMap.forEach((row, r) => {
      row.forEach((color, c) => {
        if (!color) return
        const x = side * 4.3 + (c - 1.5) * side
        const y = 3.9 - r
        const z = 6.9 - Math.abs(c - 1.5) * 0.5 - Math.abs(r - 2) * 0.25
        head.set(x, y, z, color)
      })
    })
  }
  // Bico amarelo largo, ponta curvando para baixo.
  ellipsoid(head, [0, -0.6, 6], [4.1, 2.7, 3.4], yellow)
  ellipsoid(head, [0, 0.6, 6.8], [3.2, 1.8, 2.6], '#F7C948')
  voxelLine(head, [0, -1.8, 8.4], [0, -3.9, 7.8], yellowDark, 1.25)
  voxelLine(head, [-2.6, -2.2, 7.6], [2.6, -2.2, 7.6], yellowDark, 0.55)

  // Pena da testa: lâmina ereta vermelho-escura, meio laranja e ponta
  // amarela, levemente inclinada para trás (o Feather Slash).
  const feather = new VoxelGrid()
  const featherRows: Array<[number, number, string]> = [
    // [y, meia-largura, cor]
    [0, 2.4, redDark], [1.8, 3.4, red], [3.6, 3.9, red], [5.4, 3.9, redLight],
    [7.2, 3.5, '#D95D1E'], [9, 2.9, '#E8890C'], [10.6, 2.1, yellow],
    [12, 1.2, yellow], [13, 0.4, '#F7C948'],
  ]
  for (const [y, w, color] of featherRows) {
    ellipsoid(feather, [0, y, -y * 0.16], [w, 1.4, 1.05], color)
  }
  voxelLine(feather, [0, -1, 0.8], [0, 12.4, -1.2], redDark, 0.5)

  // Asa-braço: ombro arredondado e penas longas em leque descendo para
  // fora, as três pontas externas pretas e compridas.
  const wingArm = (side: number) => {
    const wing = new VoxelGrid()
    ellipsoid(wing, [side * 1.5, -2, 0], [4.2, 6, 3.6], red)
    ellipsoid(wing, [side * 2.2, -1, 1.2], [2.8, 4, 2.2], redLight)
    const blades: Array<[number, number, number]> = [
      // [x ponta, y ponta, z ponta]
      [2.8, -15.5, 1.8], [5, -18, 0.8], [7.6, -19, -0.6],
      [10, -17.5, -2], [11.8, -14.5, -3.4],
    ]
    blades.forEach(([tx, ty, tz], i) => {
      const tipBlack = i >= 2
      voxelLine(wing, [side * (1 + i * 0.7), -5 - i * 0.4, 0.8 - i * 0.5],
        [side * (tx * 0.68), ty * 0.68, tz * 0.68], i % 2 ? redDark : red, 2.35 - i * 0.14)
      voxelLine(wing, [side * (tx * 0.68), ty * 0.68, tz * 0.68],
        [side * tx, ty, tz], tipBlack ? black : redDark, 1.55 - i * 0.1)
    })
    return wing
  }

  // Perna: coxa de penas vermelhas, canela amarela longa e pé amarelo
  // grande com três dedos e garras prateadas.
  const talon = () => {
    const leg = new VoxelGrid()
    ellipsoid(leg, [0, -2.5, 0], [3.1, 5, 3.1], red)
    ellipsoid(leg, [0, -4.5, 1], [2.5, 3.6, 2.4], redLight)
    voxelLine(leg, [0, -6, 0.3], [0, -11.5, 0.6], legYellow, 1.5)
    ellipsoid(leg, [0, -12.6, 1.8], [3.1, 1.8, 4], legYellow)
    for (const dx of [-2.7, 0, 2.7]) {
      voxelLine(leg, [dx * 0.7, -13, 4], [dx, -13.7, 7.4], yellow, 1.2)
      voxelLine(leg, [dx, -13.7, 7.4], [dx * 1.08, -14.3, 9.8], silver, 0.7)
    }
    voxelLine(leg, [0, -13.2, -1.5], [0, -14.1, -4.2], yellowDark, 1)
    return leg
  }

  // Cauda curta de penas vermelho-escuras/preta atrás.
  const tail = new VoxelGrid()
  for (const i of [-2, -1, 0, 1, 2]) {
    voxelLine(tail, [i * 1.4, 0, 0], [i * 2.6, -5.5 + Math.abs(i) * 0.7, -9 + Math.abs(i) * 1.1],
      Math.abs(i) === 2 ? black : redDark, 1.35)
  }

  return createVoxelBipedRig(
    (body, add) => {
      const t = add(body, [0, 15.5, 0], torso)
      const h = add(t, [0, 12.5, 0.5], head)
      named(add(h, [0, 8.2, 0.6], feather), 'forehead-feather')
      const jaw = add(h, [0, -2.6, 4.2], ellipsoid(new VoxelGrid(), [0, -0.6, 2.2], [2.7, 1.3, 3], yellowDark))
      return {
        torso: t,
        head: h,
        jaw,
        arms: [add(t, [6.4, 10, 0], wingArm(1)), add(t, [-6.4, 10, 0], wingArm(-1))],
        legs: [add(body, [4.1, 15.5, 0], talon()), add(body, [-4.1, 15.5, 0], talon())],
        tail: add(t, [0, 1.5, -4.6], tail),
      }
    },
    {
      voxelSize: size,
      propScale: 2,
      mouth: [0, -1.5, 9.5],
      chest: [0, 22, 7.5],
      grip: [0, 4, 8.5],
      special: createVoxelBipedProjectile({
        // Feather Slash: a pena da testa girando como bumerangue.
        grid: (() => {
          const grid = new VoxelGrid()
          ellipsoid(grid, [0, 2.6, 0], [1.7, 3.4, 0.7], red)
          ellipsoid(grid, [0, 5.4, 0], [1.1, 1.8, 0.6], yellow)
          ellipsoid(grid, [0, -0.6, 0], [1.3, 1.6, 0.65], redDark)
          return grid
        })(),
        size,
        colors: ['#FFFFFF', '#F7C948', redLight],
        joint: 'head',
        origins: [[0, 0.55, 0.45]],
        range: 0.95,
        spin: 9,
      }),
    }
  )
}

export function createAquilamonVoxelRig() {
  const size = 0.078
  const crimson = '#A9364C'
  const red = '#CF555D'
  const white = '#F1DFD1'
  const gold = '#D7B15E'
  const dark = '#513747'
  const torso = ellipsoid(new VoxelGrid(), [0, 3.8, -1.05], [5.15, 5.1, 4.8], crimson)
  ellipsoid(torso, [0, 4.45, 1.75], [4.4, 4.65, 3.3], white)
  const head = ellipsoid(new VoxelGrid(), [0, 1.2, 0], [4.55, 4.15, 3.85], white)
  ellipsoid(head, [0, 2.6, -0.9], [4.5, 3.8, 3.65], red)
  ellipsoid(head, [0, 0, 3.6], [2.65, 2.05, 3.1], gold)
  head.box(-1, -1, 5, 1, 0, 7, '#F1CC75').set(0, -2, 7, '#9D654B')
  const horns = new VoxelGrid()
  for (const side of [-1, 1]) {
    voxelLine(horns, [side * 2.5, 3.5, -1.0], [side * 4.6, 6.6, -1.45], '#B78954', 1.6)
    voxelLine(horns, [side * 4.6, 6.6, -1.45], [side * 4.65, 9, 0.55], gold, 1.45)
    voxelLine(horns, [side * 4.65, 9, 0.55], [side * 3.4, 10.8, 2], '#F4D48A')
    head.box(side * 2, 1, 3, side * 3, 2, 4, dark)
      .set(side * 2, 2, 4, '#83BAD0').set(side * 3, 2, 4, '#D7EEF0')
    voxelLine(head, [side * 3, 2, 3], [side * 5, 0, -1], crimson, 1)
  }
  const talon = () => ellipsoid(new VoxelGrid(), [0, -2.5, 0], [2.5, 4.45, 2.4], red)
    .box(-1, -6, 0, 1, -4, 2, gold).box(-2, -7, -1, 2, -6, 2, '#C29254')
    .set(-2, -7, 3, white).set(0, -7, 4, white).set(2, -7, 3, white)
  const wing = (side: number) => {
    const feathers = sweptWing(side, 13, 7, 10, crimson, white, red, 'feather')
    for (let x = 1; x <= 12; x++) {
      const y = Math.round(7 * Math.sin(x / 13 * Math.PI * 0.58))
      feathers.set(side * x, y - 2, -Math.floor(x * 0.37), red)
    }
    return feathers
  }
  const tail = new VoxelGrid()
  for (let x = -3; x <= 3; x++) voxelLine(tail, [0, 0, 0], [x, 0.5, -9 + Math.abs(x)], x % 2 ? crimson : red, 1)

  return createVoxelBipedRig(
    (body, add) => {
      const t = add(body, [0, 7.5, 0], torso)
      const h = add(t, [0, 8.4, 1.2], head)
      named(add(h, [0, 0, 0], horns), 'horns')
      const leftWing = add(t, [3.55, 6.8, -1.75], wing(1))
      const rightWing = add(t, [-3.55, 6.8, -1.75], wing(-1))
      const jaw = add(h, [0, 0.5, 1.2], new VoxelGrid().box(-1, -1, 0, 1, 0, 4, gold))
      return {
        torso: t,
        head: h,
        jaw,
        arms: [leftWing, rightWing],
        legs: [add(body, [2.4, 7.5, 0], talon()), add(body, [-2.4, 7.5, 0], talon())],
        wings: [leftWing, rightWing],
        tail: add(t, [0, 1.5, -2.5], tail),
      }
    },
    {
      voxelSize: size,
      mouth: [0, 0.5, 8.8],
      chest: [0, 12.8, 10.2],
      grip: [0, 3.8, 9.2],
      special: createVoxelBipedProjectile({
        grid: new VoxelGrid().box(-3, -1, -1, 3, 1, 2, '#FACC15').box(-1, -2, 1, 1, 2, 4, '#FFFFFF'),
        size,
        colors: ['#FFFFFF', '#FEF08A', '#DC2626'],
        joint: 'head',
        origins: [[0, 0.22, 0.56]],
        range: 0.96,
        spin: 3,
      }),
    }
  )
}

export function createSilphymonVoxelRig() {
  const size = 0.077
  const white = '#EAE8E1'
  const bright = '#F8F5E9'
  const silver = '#A8A7BC'
  const dark = '#4E5361'
  const red = '#C34C3F'
  const scarlet = '#E36D4E'
  const gold = '#E6B94C'
  const claw = '#9892B8'
  const torso = ellipsoid(new VoxelGrid(), [0, 6.5, -0.05], [4.1, 4.1, 2.8], white)
  ellipsoid(torso, [0, 2.6, 0.1], [2.6, 4.0, 2.05], dark)
  ellipsoid(torso, [0, 3.9, 1.3], [2.5, 3.15, 1.45], silver)
  torso.box(-2, 0, -1, 2, 1, 2, red).set(0, 1, 3, '#AE8880')
  for (const side of [-1, 1]) {
    ellipsoid(torso, [side * 1.7, 6.9, 1.55], [2.1, 1.8, 1.4], bright)
    voxelLine(torso, [side * 1.7, 6.1, 2.5], [side * 2.05, 3.1, 2.15], dark)
    voxelLine(torso, [side * 2.2, 1.0, 0.4], [side * 3.65, -3.15, -0.35], red, 1.1)
  }
  const head = ellipsoid(new VoxelGrid(), [0, 2.65, -0.15], [3.75, 4.15, 3.55], '#8C747C')
  ellipsoid(head, [0, 0.25, 1.8], [2.65, 2.1, 2.15], white)
  head.box(-1, 0, 3, 1, 1, 3, '#DCB797').set(0, 0, 4, dark)
  const visor = ellipsoid(new VoxelGrid(), [0, 1.4, -0.85], [3.8, 2.7, 2.1], scarlet)
  ellipsoid(visor, [0, 2.05, 0.1], [3.15, 2.05, 1.55], '#EF9A57')
  visor.box(-3, 0, 0, 3, 0, 1, dark).box(-2, -1, 0, 2, 0, 1, silver)
    .set(-1, -1, 2, '#8BD3DD').set(1, -1, 2, '#8BD3DD')
  for (const side of [-1, 1]) {
    ellipsoid(head, [side * 3.45, 2.1, -0.35], [1.25, 1.85, 1.65], silver)
    voxelRing(head, [side * 3.4, 2.2, 1.15], [0.95, 1.2], dark)
    voxelLine(head, [side * 2.7, 3.4, -0.5], [side * 4.45, 6.8, -2.2], bright, 1.12)
    voxelLine(head, [side * 4.45, 6.8, -2.2], [side * 5.45, 8.6, -3.3], claw, 1)
    voxelLine(head, [side * 3.1, 1.8, -0.85], [side * 4.8, 3.1, -3.8], white, 1.3)
    head.set(side * 4, 2, 1, '#A7C4D2')
  }
  const arm = (side: number) => {
    const grid = ellipsoid(new VoxelGrid(), [0, -1.5, -0.1], [1.7, 3.65, 1.7], white)
    ellipsoid(grid, [0, -5.0, 0.45], [1.97, 2.7, 1.9], bright)
    ellipsoid(grid, [side * 0.55, 0.5, 0.2], [1.8, 1.8, 1.8], silver)
    voxelRing(grid, [side * 0.65, 0.5, 1.8], [1.1, 1.15], dark)
    grid.box(-1, -6, 1, 1, -5, 2, claw).box(-1, -7, 1, 1, -6, 2, bright)
    for (const i of [-1, 0, 1]) grid.set(i, -8, 2, white).set(i, -8, 3, bright)
    return grid.set(-side * 2, -6, 2, bright)
  }
  const featherFan = (side: number) => {
    const fan = new VoxelGrid()
    for (let i = 0; i < 5; i++) {
      const x = side * (5.3 + i * 0.95)
      const y = 6.9 - i * 1.47
      const z = -2.6 - i * 0.35
      const mid = [x * 0.8, y * 0.7, z * 0.82] as const
      voxelLine(fan, [side * 0.1, -i * 0.47, 0], mid, i % 2 ? white : bright, 1.28)
      voxelLine(fan, mid, [x, y, z], i % 2 ? scarlet : red, 0.98)
    }
    return fan
  }
  const leg = () => {
    const grid = ellipsoid(new VoxelGrid(), [0.25, -2.35, 0.25], [2.65, 4.2, 2.7], red)
    ellipsoid(grid, [0.3, -2.8, 0.9], [2.24, 3.05, 2.32], scarlet)
    voxelLine(grid, [0, -4.5, 0.6], [0, -7, 0.8], gold, 1.55)
    grid.box(-2, -7, 0, 2, -6, 2, gold)
    for (const i of [-2, 0, 2]) grid.set(i, -7, 3, claw).set(i, -7, 4, '#C7C3DE')
    return grid
  }

  return createVoxelBipedRig(
    (body, add) => {
      const t = add(body, [0, 7.5, 0], torso)
      const h = add(t, [0, 8.8, 0.3], head)
      named(add(h, [0, 2.65, 3.25], visor), 'sensor-visor')
      const left = add(t, [4.0, 7.3, 0.15], arm(1))
      const right = add(t, [-4.0, 7.3, 0.15], arm(-1))
      named(add(left, [0.85, -4.0, -1.6], featherFan(1)), 'forearm-flight-feathers')
      add(right, [-0.85, -4.0, -1.6], featherFan(-1))
      const jaw = add(h, [0, 0.3, 0.9], new VoxelGrid().box(-1, 0, 0, 1, 0, 3, white))
      return {
        torso: t,
        head: h,
        jaw,
        arms: [left, right],
        legs: [add(body, [2.65, 7.5, 0], leg()), add(body, [-2.65, 7.5, 0], leg())],
      }
    },
    {
      voxelSize: size,
      mouth: [0, 0.4, 8.0],
      chest: [0, 12.6, 9.6],
      grip: [0, 3.8, 8.8],
      special: createVoxelBipedProjectile({
        grid: new VoxelGrid().box(-2, -2, -2, 2, 2, 2, '#E879F9').box(-1, -1, 2, 1, 1, 3, '#FFFFFF'),
        size,
        colors: ['#FFFFFF', '#F0ABFC', '#C026D3'],
        joint: 'hand',
        origins: [[0, -0.4, 0.45]],
        range: 0.95,
        spin: 4,
      }),
    }
  )
}

export function createValkyrimonVoxelRig() {
  // Grade fina (voxel 0,04, propScale 2): valquíria da referência composta
  // (arte oficial + Toei + DSR + Collectors + Crusader) — capacete branco
  // de falcão com asas altas nas laterais e viseira-bico dourada, cabelo
  // loiro, traje branco com peitoral prateado, alça marrom diagonal e
  // medalhões dourados, manto enorme de penas brancas de pontas vermelhas,
  // pano azul na frente, aljava de flechas no quadril, espada Fenrir na
  // bainha, joelheiras douradas, canelas com tiras cruzadas prateadas,
  // pés de ponta dourada e a ave dourada Freyja no ombro (não o bloco
  // dourado/azul de calça e capa rosa de antes).
  const size = 0.04
  const white = '#F4F1EA'
  const whiteShade = '#C9C2B2'
  const silver = '#9FB0C2'
  const silverDark = '#647487'
  const gold = '#D9A62E'
  const goldLight = '#F2C84B'
  const goldDark = '#A97A1C'
  const brown = '#7A4A21'
  const brownDark = '#55300F'
  const blue = '#1E7FC2'
  const blueDark = '#145A8F'
  const red = '#C0272D'
  const skin = '#F2C9A4'
  const blond = '#E8C96A'

  // Tronco esguio de traje branco: peitoral prateado, alça marrom
  // diagonal com medalhão dourado, cintura estreita e cinto marrom.
  const torso = new VoxelGrid()
  ellipsoid(torso, [0, 11, 0], [6.6, 6.4, 4.2], white)
  ellipsoid(torso, [0, 12.5, 1.4], [5.6, 4.8, 3.4], silver)
  ellipsoid(torso, [0, 13.8, 2.6], [4.4, 3.2, 2.2], '#D3DAE2')
  ellipsoid(torso, [0, 5, 0.3], [4.6, 4.6, 3.4], white)
  ellipsoid(torso, [0, 0.5, 0], [5.6, 3.4, 4], whiteShade)
  for (const side of [-1, 1]) {
    // Ombreira prateada arredondada.
    ellipsoid(torso, [side * 6.8, 15.5, 0], [3.2, 3.2, 3.4], silver)
    ellipsoid(torso, [side * 6.8, 16.6, 0.8], [2.5, 2.2, 2.7], '#D3DAE2')
    // Faixas prateadas cruzadas no abdômen.
    voxelLine(torso, [side * 4, 8.5, 3.4], [side * 1, 4, 4], silverDark, 0.55)
  }
  // Alça marrom diagonal do ombro ao quadril oposto + medalhões.
  voxelLine(torso, [-5.5, 16, 3.2], [4.5, 3.5, 4], brown, 1.05)
  voxelLine(torso, [-5.5, 16, 3.2], [4.5, 3.5, 4], brownDark, 0.45)
  ellipsoid(torso, [-3.4, 13.2, 4.2], [1.9, 1.9, 0.9], gold)
  ellipsoid(torso, [-3.4, 13.2, 4.9], [1.1, 1.1, 0.6], goldLight)
  // Cinto marrom com fivela/medalha dourada central.
  ellipsoid(torso, [0, 1.8, 0.4], [6, 1.9, 4.4], brown)
  ellipsoid(torso, [0, 1.8, 4.6], [2.1, 2.1, 1], gold)
  ellipsoid(torso, [0, 1.8, 5.4], [1.2, 1.2, 0.7], goldLight)
  // Pano azul pendendo na frente, entre as pernas, com ponta triangular.
  for (let y = 0; y >= -12; y--) {
    const t = -y / 12
    const half = 3.7 * (1 - t * 0.55)
    for (let x = -half; x <= half; x += 1) {
      torso.set(x, y, 4.1 - t * 0.7 - Math.abs(x) * 0.12, Math.abs(x) > half - 1 ? blueDark : blue)
      torso.set(x, y, 3.3 - t * 0.7 - Math.abs(x) * 0.12, blueDark)
    }
  }
  voxelLine(torso, [0, -12, 3.4], [0, -15, 3], blue, 1.1)
  // Painéis azuis laterais atrás das coxas.
  for (const side of [-1, 1]) {
    voxelLine(torso, [side * 5, 0, -1], [side * 6.4, -11, -3.4], blue, 2)
    voxelLine(torso, [side * 6.4, -11, -3.4], [side * 6.8, -14.5, -4], blueDark, 1.1)
  }

  // Cabeça: rosto claro, capacete branco de falcão, viseira-bico
  // dourada cobrindo os olhos (fendas vermelhas), asas altas de penas
  // brancas nas laterais e cabelo loiro espetado atrás.
  const head = new VoxelGrid()
  ellipsoid(head, [0, 1.5, 0.6], [4.6, 5.4, 4.4], skin)
  ellipsoid(head, [0, -2.4, 2], [3.4, 2.8, 3], skin)
  head.set(0, -2.2, 5.1, '#C97E63')
  // Cabelo loiro nas laterais/nuca, sob o capacete.
  for (const side of [-1, 1]) {
    for (let i = 0; i < 4; i++) {
      voxelLine(head, [side * (4.2 - i * 0.4), 2.5 - i * 0.5, -1 - i * 1.1],
        [side * (5.6 - i * 0.3), -4.5 - (i % 2) * 1.5, -1.8 - i * 1.1], i % 2 ? '#D9B44A' : blond, 1.05)
    }
  }
  // Capacete branco em cúpula alongada, crista central para trás.
  ellipsoid(head, [0, 4.6, -0.4], [5.2, 4.6, 5], white)
  ellipsoid(head, [0, 6.6, 0.2], [4.3, 3.2, 4.2], '#FFFFFF')
  ellipsoid(head, [0, 3.2, 2.8], [4.7, 3.4, 2.8], white)
  voxelLine(head, [0, 8.6, 1.5], [0, 9.6, -3.5], whiteShade, 1)
  voxelLine(head, [0, 9.6, -3.5], [0, 8, -7], white, 0.7)
  // Viseira-bico dourada: placa sobre os olhos afunilando até a ponta
  // curvada para baixo no centro, fendas vermelhas dos olhos.
  ellipsoid(head, [0, 2.6, 4.6], [4.3, 2, 1.7], gold)
  ellipsoid(head, [0, 3.4, 5], [3.4, 1.3, 1.2], goldLight)
  voxelLine(head, [0, 2.2, 5.8], [0, -0.6, 5.7], gold, 1.6)
  voxelLine(head, [0, -0.6, 5.7], [0, -2.3, 5], goldDark, 0.85)
  for (const side of [-1, 1]) {
    voxelLine(head, [side * 1.8, 3, 6.2], [side * 3.4, 2.6, 5.7], red, 0.34)
    // Asa alta de penas do capacete: três lâminas brancas subindo e
    // abrindo para fora, a maior bem vertical.
    const blades: Array<[number, number, number, number]> = [
      // [x base, x ponta, y ponta, z ponta]
      [3.4, 7.2, 15.5, -2.6], [4.4, 9.4, 12.5, -3.6], [4.8, 10.4, 8.5, -4.4],
    ]
    blades.forEach(([bx, tx, ty, tz], i) => {
      voxelLine(head, [side * bx, 5.5, -0.6 - i], [side * (bx + (tx - bx) * 0.55), 5.5 + (ty - 5.5) * 0.55, tz * 0.6],
        i % 2 ? whiteShade : white, 2.35 - i * 0.3)
      voxelLine(head, [side * (bx + (tx - bx) * 0.55), 5.5 + (ty - 5.5) * 0.55, tz * 0.6],
        [side * tx, ty, tz], white, 1.35 - i * 0.18)
    })
  }

  // Braço: manga branca, guarda prateada longa no antebraço e luva
  // branca de punho fechado.
  const arm = (side: number) => {
    const grid = new VoxelGrid()
    ellipsoid(grid, [side * 0.6, -4, 0], [2.7, 5, 2.7], white)
    ellipsoid(grid, [side * 1, -10.5, 0.4], [3.1, 5.4, 3.1], silver)
    ellipsoid(grid, [side * 1, -8.5, 1.6], [2.4, 3.6, 2], '#D3DAE2')
    ellipsoid(grid, [side * 1, -15, 0.6], [2.2, 1.6, 2.2], silverDark)
    ellipsoid(grid, [side * 1.1, -17.6, 0.9], [2.5, 2.9, 2.6], white)
    for (const dx of [-1.5, 0, 1.5]) {
      voxelLine(grid, [side * 1.1 + dx, -19.2, 2.2], [side * 1.1 + dx, -20.4, 1.6], whiteShade, 0.75)
    }
    return grid
  }

  // Perna: coxa branca, joelheira dourada de cabeça de ave, canela com
  // tiras prateadas cruzadas e pé alongado de ponta dourada com espora
  // de penas no calcanhar. O ponto mais baixo fica em y = -22,5.
  const leg = (side: number) => {
    const grid = new VoxelGrid()
    ellipsoid(grid, [0, -4.5, 0.3], [3.9, 5.6, 3.7], white)
    ellipsoid(grid, [0, -3.5, 1.8], [2.6, 4.2, 2.2], whiteShade)
    // Joelheira dourada com bico e asas laterais.
    ellipsoid(grid, [0, -10.5, 2.2], [2.9, 2.9, 2], gold)
    voxelLine(grid, [0, -10.8, 4], [0, -13, 4.4], goldLight, 1.05)
    for (const s of [-1, 1]) {
      voxelLine(grid, [s * 2.4, -9.8, 1.8], [s * 4.6, -8.2, 0.6], gold, 0.9)
      grid.set(s * 1.5, -9.9, 4.1, goldDark)
    }
    ellipsoid(grid, [0, -16, 0.2], [3.1, 5, 3], white)
    // Tiras prateadas cruzadas na canela.
    for (let i = 0; i < 3; i++) {
      const y = -13.2 - i * 2.6
      voxelLine(grid, [-2.3, y, 2.2], [2.3, y - 2.2, 2.2], silverDark, 0.55)
      voxelLine(grid, [2.3, y, 2.2], [-2.3, y - 2.2, 2.2], silver, 0.55)
    }
    // Pé alongado prateado/branco, ponta dourada e espora de penas.
    ellipsoid(grid, [0, -21.4, 2.4], [2.8, 1.7, 4.6], silver)
    ellipsoid(grid, [0, -21.6, 5.6], [2.3, 1.5, 2.6], gold)
    voxelLine(grid, [0, -21.8, 7.2], [0, -22.4, 9.4], goldLight, 1)
    for (const dx of [-1.6, 0, 1.6]) {
      voxelLine(grid, [dx, -20.6, -1.6], [dx * 1.5, -18.4, -4.6], silver, 0.7)
    }
    grid.set(side * 2.8, -22, 3.4, goldDark)
    return grid
  }

  // Manto de penas: leque enorme de lâminas brancas longas caindo das
  // costas para os lados, pontas vermelhas (a assinatura da valquíria).
  const mantle = (side: number) => {
    const grid = new VoxelGrid()
    const feathers: Array<[number, number, number]> = [
      // [x ponta, y ponta, z ponta]
      [12, -6, -4], [18, -10, -5], [22.5, -15, -6], [25, -20, -7],
      [23.5, -25.5, -8], [19.5, -29, -8.5], [14, -30.5, -9],
    ]
    feathers.forEach(([tx, ty, tz], i) => {
      const bx = side * (1 + i * 0.5)
      const mx = side * tx * 0.62
      const my = ty * 0.62
      const mz = tz * 0.62
      voxelLine(grid, [bx, -1 - i * 0.6, -0.5], [mx, my, mz], i % 2 ? whiteShade : white, 1.95 - i * 0.08)
      voxelLine(grid, [mx, my, mz], [side * tx * 0.82, ty * 0.82, tz * 0.82], white, 1.55 - i * 0.07)
      voxelLine(grid, [side * tx * 0.82, ty * 0.82, tz * 0.82], [side * tx, ty, tz], red, 1.05 - i * 0.05)
    })
    return grid
  }

  // Freyja, a ave dourada no ombro: corpo, cabeça com bico, asas
  // abertas para cima e cauda longa.
  const freyja = new VoxelGrid()
  ellipsoid(freyja, [0, 2.6, 0], [2.5, 3.6, 2.7], gold)
  ellipsoid(freyja, [0, 4.4, 1.2], [1.9, 2.6, 1.9], goldLight)
  ellipsoid(freyja, [0, 7.2, 1.6], [1.8, 2, 1.9], gold)
  voxelLine(freyja, [0, 6.8, 3.2], [0, 5.6, 4.8], goldDark, 0.8)
  for (const side of [-1, 1]) {
    freyja.set(side * 1.4, 7.6, 3.2, '#55300F')
    // Asa dourada subindo em leque de penas.
    for (let i = 0; i < 4; i++) {
      voxelLine(freyja, [side * 1.8, 4.6 - i * 0.7, -0.4],
        [side * (4.2 + i * 1.35), 11.5 - i * 2.1, -2.2 - i * 0.7], i % 2 ? goldDark : gold, 1.1 - i * 0.1)
    }
    voxelLine(freyja, [side * 1.4, 0.4, -1], [side * 3, -3.4, -3.6], goldDark, 0.9)
  }
  voxelLine(freyja, [0, 0.2, -1.8], [0, -4.6, -5.2], gold, 1.15)

  // Espada Fenrir na bainha marrom no quadril, cabo dourado para cima.
  const sword = new VoxelGrid()
  voxelLine(sword, [0, 3.4, 0], [0, 6.4, 0.4], brownDark, 0.95)
  ellipsoid(sword, [0, 7.2, 0.5], [1.1, 1.1, 1.1], goldLight)
  voxelLine(sword, [-3, 3.2, 0.2], [3, 3.2, 0.2], gold, 0.85)
  voxelLine(sword, [0, 3, 0], [-1.8, -12, -2.4], brown, 1.75)
  voxelLine(sword, [-1.8, -12, -2.4], [-2.4, -15.5, -3.2], silverDark, 1.05)
  voxelLine(sword, [0.9, 1, 1.2], [-0.9, -11, -1.2], goldDark, 0.4)

  // Aljava dourada/marrom no outro quadril, flechas aparecendo.
  const quiver = new VoxelGrid()
  voxelLine(quiver, [0, 2, 0], [1.6, -11, -1.6], '#B9862E', 2.5)
  voxelLine(quiver, [0.6, -3, 1.8], [2, -10, 0.2], goldDark, 0.5)
  ellipsoid(quiver, [0, 2.6, 0], [2.5, 1.3, 2.5], brownDark)
  for (const [dx, dz] of [[-1.2, 0.6], [0.2, -0.8], [1.3, 0.9]] as const) {
    voxelLine(quiver, [dx, 2.6, dz], [dx * 1.5, 7.6, dz], brown, 0.42)
    voxelLine(quiver, [dx * 1.5, 6.4, dz], [dx * 1.9, 8.2, dz - 0.6], white, 0.72)
  }

  // Painel dourado pendendo do braço esquerdo, como na arte oficial.
  const goldPanel = new VoxelGrid()
  for (let y = 0; y >= -13; y--) {
    const half = 3.6 - Math.abs(y + 6.5) * 0.14
    for (let x = -half; x <= half; x += 1) {
      goldPanel.set(x, y, -Math.abs(x) * 0.22, Math.abs(x) > half - 1 ? goldDark : gold)
    }
  }
  voxelLine(goldPanel, [0, 0.5, 0.6], [0, -12.5, 0.6], goldLight, 0.5)

  return createVoxelBipedRig(
    (body, add) => {
      const t = add(body, [0, 23, 0], torso)
      const h = add(t, [0, 17.5, 0.3], head)
      const left = add(t, [8.4, 14.5, 2.6], arm(1))
      const right = add(t, [-8.4, 14.5, 2.6], arm(-1))
      named(add(t, [9.8, 18.5, 1.6], freyja), 'freyja')
      named(add(t, [-8, 2.5, 4.2], sword), 'fenrir-sword')
      add(t, [8.2, 2, 3.2], quiver)
      add(left, [3.4, -7, -2.6], goldPanel)
      const jaw = add(h, [0, -3.4, 2.2], ellipsoid(new VoxelGrid(), [0, -0.4, 1.4], [2.4, 1.3, 2.4], skin))
      return {
        torso: t,
        head: h,
        jaw,
        arms: [left, right],
        legs: [add(body, [4.2, 23.5, 0], leg(1)), add(body, [-4.2, 23.5, 0], leg(-1))],
        wings: [add(t, [2.6, 15.5, -3.2], mantle(1)), add(t, [-2.6, 15.5, -3.2], mantle(-1))],
      }
    },
    {
      voxelSize: size,
      propScale: 2,
      mouth: [0, -2, 7],
      chest: [0, 27, 8],
      grip: [0, 6, 9],
      special: createVoxelBipedProjectile({
        // Flecha de Aurvandil: flecha dourada disparada da mão.
        grid: (() => {
          const grid = new VoxelGrid()
          voxelLine(grid, [0, 0, -6], [0, 0, 5], brown, 0.55)
          voxelLine(grid, [0, 0, 5], [0, 0, 8.5], goldLight, 1)
          voxelLine(grid, [0, 1.6, -6.5], [0, 0, -4], white, 0.8)
          voxelLine(grid, [1.6, 0, -6.5], [0, 0, -4], white, 0.8)
          voxelLine(grid, [0, -1.6, -6.5], [0, 0, -4], red, 0.8)
          return grid
        })(),
        size,
        colors: ['#FFFFFF', '#F2C84B', '#C0272D'],
        joint: 'hand',
        origins: [[0, -0.55, 0.6]],
        range: 0.98,
        spin: 1,
      }),
    }
  )
}

export function createArmadillomonVoxelRig() {
  // Grade fina (voxel 0,06, propScale 1,5): tatu amarelo vivo da referência
  // composta — carapaça laranja quadriculada com friso prateado, barriga
  // roxa, placa na cabeça com losango vermelho, orelhas-espinho amarelas
  // enormes em leque, pernas dianteiras com faixas de armadura e garras
  // prateadas longas (não corpo bege de barriga creme nem orelhas pequenas).
  const yellow = '#F2C230'
  const yellowBright = '#F7D54D'
  const shellOrange = '#E89B2E'
  const shellLight = '#F5B83E'
  const shellDark = '#C47A1E'
  const gridLine = '#B97A24'
  const silver = '#E9EBEF'
  const silverShade = '#B9BEC9'
  const purple = '#4B3A7A'
  const purpleDark = '#382A5E'
  const red = '#D92B2B'

  // Corpo amarelo sob a carapaça, com a barriga roxa aparecendo embaixo
  // e entre as pernas.
  const hips = ellipsoid(new VoxelGrid(), [0, -1, 0], [8.5, 5.5, 12.5], yellow)
  ellipsoid(hips, [0, -4, 1], [7.5, 3.8, 10.5], purple)
  ellipsoid(hips, [0, -5.5, 2], [6, 2.6, 8.5], purpleDark)

  // Carapaça em cúpula: escamas quadriculadas laranja com linhas escuras
  // da grade e friso prateado nas bordas dianteira/traseira e no rodapé.
  const carapace = new VoxelGrid()
  for (let z = -14; z <= 12; z++) {
    for (let x = -11; x <= 11; x++) {
      const rest = 1 - (x / 11) ** 2 - ((z + 1) / 13.5) ** 2
      if (rest <= 0) continue
      const top = Math.round(0.5 + Math.sqrt(rest) * 8.5)
      for (let y = -1; y <= top; y++) {
        let color: string
        if (z >= 11 || (z <= -13 && y <= 1) || y === -1) {
          color = y === -1 && z < 11 && z > -13 ? silverShade : silver
        } else if (x % 4 === 0 || z % 4 === 0) {
          color = gridLine
        } else if ((Math.floor(x / 4) + Math.floor(z / 4)) % 2 === 0) {
          color = shellLight
        } else {
          color = shellOrange
        }
        if (y < top - 1 && color !== silver && color !== silverShade) color = shellDark
        carapace.set(x, y, z, color)
      }
    }
  }

  // Cabeça amarela em cunha, como na referência: crânio arredondado,
  // bochechas cheias e focinho afunilando para baixo/frente até o nariz
  // preto pequeno — nada de focinho quadrado de cachorro.
  const head = ellipsoid(new VoxelGrid(), [0, 0, -0.5], [5, 4, 5], yellow)
  ellipsoid(head, [0, 0, 2.5], [3, 2.4, 2.4], yellow)
  for (const side of [-1, 1]) {
    ellipsoid(head, [side * 2.6, -2, 1.5], [1.9, 2.2, 3], yellowBright)
  }
  ellipsoid(head, [0, -1.7, 3], [3.3, 2.3, 2.6], yellowBright)
  ellipsoid(head, [0, -2, 5], [2.5, 1.9, 2.2], yellowBright)
  ellipsoid(head, [0, -2.2, 6.8], [1.8, 1.5, 1.8], yellowBright)
  ellipsoid(head, [0, -2.3, 8.2], [1.1, 1.1, 1.2], yellowBright)
  ellipsoid(head, [0, -1.6, 8.7], [0.7, 0.55, 0.6], '#2B2118')
  // Canto do sorriso pintado na superfície da bochecha, sob o olho.
  for (const side of [-1, 1]) {
    head.set(side * 4, -3, 3, '#C98A2E')
    head.set(side * 3, -3, 4, '#C98A2E')
  }
  // Placa da cabeça: casca laranja fina sobre o topo, com banda dianteira
  // descendo até logo acima dos olhos e friso prateado na borda inferior
  // dessa banda. Losango e listras são pintados nos voxels da própria
  // placa (embutidos, sem blocos flutuando na frente do rosto).
  for (let z = -7; z <= 5; z++) {
    for (let x = -6; x <= 6; x++) {
      const rest = 1 - (x / 5.6) ** 2 - ((z + 1) / 6) ** 2
      if (rest <= 0) continue
      const top = Math.round(2.2 + Math.sqrt(rest) * 3.2)
      const bottom = Math.abs(x) >= 4 || z >= 3 ? 2 : Math.max(2, top - 1)
      for (let y = bottom; y <= top; y++) {
        const rim = y === 2 && ((z === 4 && Math.abs(x) <= 2) || (z === 3 && Math.abs(x) === 3))
        head.set(x, y, z, rim ? silver : x % 3 === 0 || z % 3 === 0 ? shellDark : shellOrange)
      }
    }
  }
  const diamond: Array<[number, number, number]> = [
    [0, 5, 3], [-1, 4, 4], [0, 4, 4], [1, 4, 4], [0, 3, 4],
  ]
  for (const [x, y, z] of diamond) head.set(x, y, z, red)
  for (const side of [-1, 1]) {
    head.set(side * 3, 4, 3, red)
    head.set(side * 2, 3, 4, red)
    head.set(side * 3, 3, 4, red)
  }
  // Olhos verdes ovais pintados na LATERAL da cabeça (plano y-z, como
  // na referência): íris verde, pupila preta vertical e brilho no topo.
  // O x de cada célula acompanha a curvatura da cabeça, então o olho
  // fica embutido na superfície em vez de placa pendurada.
  const eyeMap: Array<Array<string | null>> = [
    ['#173F2A', '#FFFFFF', '#8FE8B0'],
    ['#2FA866', '#0E2A1A', '#57C785'],
    ['#1E7A4A', '#0E2A1A', '#2FA866'],
    [null, '#173F2A', '#1E7A4A'],
  ]
  const eyeX = [
    [4, 4, 3],
    [4, 4, 3],
    [4, 4, 4],
    [4, 4, 4],
  ]
  for (const side of [-1, 1]) {
    eyeMap.forEach((row, r) => {
      row.forEach((color, c) => {
        if (!color) return
        head.set(side * eyeX[r][c], 1 - r, 1 + c, color)
      })
    })
    // Orelha-espinho: leque de quatro lâminas triangulares achatadas
    // abrindo para fora, para cima e para trás.
    const earBlades: Array<[[number, number], [number, number], [number, number]]> = [
      // [base baixa, base alta, ponta] em (x, y)
      [[3.5, 2.5], [4.2, 5], [11, 10.5]],
      [[4, 1.2], [4.4, 3.8], [14.5, 6]],
      [[4, -0.6], [4.2, 1.8], [14.5, 0]],
      [[3.5, -2.6], [4, -0.4], [11.5, -5.5]],
    ]
    for (const [[bx0, by0], [bx1, by1], [tx, ty]] of earBlades) {
      for (let x = 3; x <= tx; x++) {
        const t = (x - 3.5) / (tx - 3.5)
        const yLow = by0 + (ty - by0) * t
        const yHigh = by1 + (ty - by1) * t
        for (let y = Math.ceil(Math.min(yLow, yHigh)); y <= Math.max(yLow, yHigh); y++) {
          const z = -3.2 - t * 5
          head.set(side * x, y, z, t < 0.25 ? yellow : yellowBright)
          head.set(side * x, y, z + 1, t < 0.25 ? yellow : yellowBright)
        }
      }
    }
  }

  // Garra prateada densa e afunilando, com gradiente até a ponta.
  const claw = (grid: VoxelGrid, from: [number, number, number], to: [number, number, number], base: number) => {
    const steps = 12
    for (let i = 0; i <= steps; i++) {
      const t = i / steps
      const r = base * (1 - t) + 0.3
      const color = t < 0.35 ? '#6E7684' : t < 0.75 ? silverShade : silver
      ellipsoid(
        grid,
        [from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t - Math.sin(t * Math.PI) * 0.5, from[2] + (to[2] - from[2]) * t],
        [r, r * 0.85, r],
        color
      )
    }
  }

  // Perna dianteira longa com faixas de armadura laranja e pata enorme
  // de três garras prateadas (Scratch Beat).
  const frontLeg = () => {
    const leg = new VoxelGrid()
    for (let y = 0; y >= -7; y--) {
      const band = Math.floor(-y / 2) % 2 === 0
      ellipsoid(leg, [0, y, 0], [2.5, 1.5, 2.5], band ? shellOrange : yellow)
      if (y % 2 === 0) ellipsoid(leg, [0, y - 0.7, 0], [2.65, 0.5, 2.65], shellDark)
    }
    ellipsoid(leg, [0, -8.6, 1.2], [3.3, 1.9, 3.9], yellowBright)
    ellipsoid(leg, [0, -9.3, 2.6], [3, 1.3, 3.1], yellow)
    for (const dx of [-2.5, 0, 2.5]) {
      claw(leg, [dx, -9.2, 4.6], [dx * 1.35, -10, 10.5], 0.88)
    }
    return leg
  }
  // Perna traseira: coxa com armadura quadriculada, canela amarela e
  // pata menor com garras prateadas.
  const rearLeg = () => {
    const leg = new VoxelGrid()
    for (let z = -4; z <= 4; z++) {
      for (let y = -5; y <= 3; y++) {
        const rest = 1 - ((y + 1) / 4.6) ** 2 - (z / 4.6) ** 2
        if (rest <= 0) continue
        const width = Math.sqrt(rest) * 3.4
        for (let x = -Math.floor(width); x <= width; x++) {
          const edge = Math.abs(x) >= width - 1
          leg.set(x, y, z, edge && (y % 3 === 0 || z % 3 === 0) ? gridLine : edge ? shellOrange : yellow)
        }
      }
    }
    ellipsoid(leg, [0, -6.2, 0.8], [2.4, 2.8, 2.4], yellow)
    ellipsoid(leg, [0, -9, 2], [2.8, 1.7, 3.5], yellowBright)
    for (const dx of [-2.1, 0, 2.1]) {
      claw(leg, [dx, -9.4, 4.6], [dx * 1.25, -10, 8.8], 0.9)
    }
    return leg
  }
  // Cauda longa amarela afunilando até a ponta, com espinhos no dorso
  // da base.
  const tail = new VoxelGrid()
  const tailSteps = 16
  for (let i = 0; i <= tailSteps; i++) {
    const t = i / tailSteps
    const r = 3.4 * (1 - t) + 0.4
    ellipsoid(tail, [0, 0.5 + Math.sin(t * Math.PI * 0.55) * 2.2 - t * 1.2, -2 - t * 15], [r, r * 0.82, 2.6], t > 0.6 ? yellowBright : yellow)
  }
  for (const [z, h] of [[-3, 2.2], [-6, 1.9], [-9, 1.5]] as const) {
    voxelLine(tail, [0, 2.4, z], [0, 2.4 + h, z - 1.4], yellowBright, 0.7)
  }

  // Rolling Stone: esfera da carapaça quadriculada disparada da frente.
  const stone = new VoxelGrid()
  for (let x = -5; x <= 5; x++) {
    for (let y = -5; y <= 5; y++) {
      for (let z = -5; z <= 5; z++) {
        if (x * x + y * y + z * z > 27) continue
        const surface = x * x + y * y + z * z > 16
        stone.set(x, y, z, surface && (x % 3 === 0 || z % 3 === 0) ? gridLine : surface ? shellLight : shellOrange)
      }
    }
  }

  return createVoxelWolfRig(
    0.06,
    ['#FFFBEB', '#FDE047', '#E89B2E'],
    (body, add) => {
      const hGrid = add(body, [0, 10.5, -3], hips)
      named(add(hGrid, [0, 0, 0], carapace), 'banded-carapace')
      const headGroup = add(hGrid, [0, -0.5, 14], head)
      const jaw = add(headGroup, [0, -4.1, 4], ellipsoid(new VoxelGrid(), [0, 0, 1], [2, 0.8, 2.6], yellow))
      return {
        hips: hGrid,
        head: headGroup,
        jaw,
        frontGrip: [0, -8.5, 8],
        mouth: [0, -2, 11],
        front: [add(hGrid, [7.5, 0, 8.5], frontLeg()), add(hGrid, [-7.5, 0, 8.5], frontLeg())],
        rear: [add(hGrid, [8, 0, -7.5], rearLeg()), add(hGrid, [-8, 0, -7.5], rearLeg())],
        tail: add(hGrid, [0, 0.5, -11], tail),
      }
    },
    {
      grid: stone,
      anchor: [0, 10.5, 30],
      travel: 0.6,
    },
    { propScale: 1.5 }
  )
}

export function createAnkylomonVoxelRig() {
  // Grade fina (voxel 0,043, propScale 2,1): dinossauro blindado da
  // referência composta — cúpula amarelo-oliva de placas segmentadas com
  // fileiras de espinhos amarelos pequenos e cinco espinhos dorsais
  // cinza-escuros enormes, barriga roxa, cabeça baixa triangular com
  // olhos verdes, tornozelos com manopla cinza espetada, garras creme
  // enormes e cauda segmentada subindo até a maça de ferro espetada
  // (não o manto roxo-acinzentado com focinho creme de antes).
  const gold = '#C7A52B'
  const goldLight = '#DEC33E'
  const goldBright = '#EAD65C'
  const goldDark = '#977E1C'
  const seam = '#6E5C14'
  const iron = '#4A4F57'
  const ironLight = '#7A828D'
  const ironDark = '#31363E'
  const purple = '#4B2E83'
  const purpleDark = '#37215F'
  const cream = '#EFE3C0'

  // Espinho cônico denso: base grossa afunilando até a ponta, com
  // gradiente da base escura à ponta clara.
  const spike = (
    grid: VoxelGrid,
    from: [number, number, number],
    to: [number, number, number],
    base: number,
    colors: [string, string, string]
  ) => {
    const steps = 14
    for (let i = 0; i <= steps; i++) {
      const t = i / steps
      const r = base * (1 - t) + 0.28
      ellipsoid(
        grid,
        [
          from[0] + (to[0] - from[0]) * t,
          from[1] + (to[1] - from[1]) * t,
          from[2] + (to[2] - from[2]) * t,
        ],
        [r, r, r],
        t < 0.4 ? colors[0] : t < 0.8 ? colors[1] : colors[2]
      )
    }
  }

  // Corpo: massa amarelo-oliva sob a cúpula, barriga roxa aparecendo
  // embaixo e entre as pernas.
  const hips = ellipsoid(new VoxelGrid(), [0, -0.5, 0], [10.5, 5.8, 14.5], gold)
  ellipsoid(hips, [0, -5, 0.5], [8.2, 3.6, 12], purple)
  ellipsoid(hips, [0, -6.5, 1], [7.5, 2.8, 10.5], purpleDark)

  // Cúpula blindada: placas segmentadas ao longo do corpo, com costuras
  // escuras entre as faixas e saia de placas cinza nas laterais baixas.
  for (let z = -15; z <= 13; z++) {
    for (let x = -12; x <= 12; x++) {
      const rest = 1 - (x / 12) ** 2 - ((z + 1) / 15.5) ** 2
      if (rest <= 0) continue
      const top = Math.round(-0.5 + Math.sqrt(rest) * 8.6)
      for (let y = -2; y <= top; y++) {
        const band = Math.floor((z + 15) / 5)
        let color: string
        if (y <= -1 && Math.abs(x) >= 8) {
          color = (z + 15) % 5 === 4 ? ironDark : iron
        } else if ((z + 15) % 5 === 4 || (Math.abs(x) === 6 && y > top - 3)) {
          color = seam
        } else if (y === top) {
          color = band % 2 === 0 ? goldLight : gold
        } else if (y >= top - 2) {
          color = band % 2 === 0 ? gold : goldDark
        } else {
          color = goldDark
        }
        hips.set(x, y, z, color)
      }
    }
  }
  // Fileiras de espinhos amarelos pequenos sobre as placas, apontando
  // para cima e para trás, dos dois lados da fileira dorsal.
  for (const side of [-1, 1]) {
    for (const [x, z, h] of [
      [5, 10, 3.2], [5, 5, 3.8], [5, 0, 4], [5, -5, 3.8], [5, -10, 3.2],
      [9, 7, 2.8], [9, 2, 3.2], [9, -3, 3.2], [9, -8, 2.8],
    ] as const) {
      const baseY = x === 5 ? 6.2 : 3.6
      spike(hips, [side * x, baseY, z], [side * (x + 0.8), baseY + h, z - 2], 1.35,
        [goldDark, gold, goldBright])
    }
  }
  // Cinco espinhos dorsais cinza-escuros enormes em fileira central,
  // inclinados levemente para trás.
  for (const [z, h, r] of [
    [9, 7.5, 1.6], [4, 9.5, 1.85], [-1, 10, 1.9], [-6, 8.5, 1.8], [-11, 6.5, 1.55],
  ] as const) {
    spike(hips, [0, 6.8, z], [0, 6.8 + h, z - 2.2], r, [iron, ironLight, '#9AA3AE'])
  }

  // Cabeça baixa e triangular: crânio largo, focinho em cunha com bico
  // discreto, placas laterais em forma de orelha espetada, espinhos
  // pequenos no topo e olhos verdes na lateral.
  const head = ellipsoid(new VoxelGrid(), [0, 0.5, -1], [6.2, 4.4, 5.5], gold)
  ellipsoid(head, [0, 2.2, 0.5], [5.2, 3.2, 4.6], goldLight)
  ellipsoid(head, [0, -0.8, 3], [4.4, 3, 3.2], gold)
  ellipsoid(head, [0, -1.8, 5.2], [3.2, 2.2, 2.4], goldLight)
  ellipsoid(head, [0, -2.4, 6.8], [2, 1.5, 1.8], goldBright)
  ellipsoid(head, [0, -2.8, 8], [1.1, 0.9, 1.1], goldBright)
  // Placa da testa com espinhos pequenos e sobrancelha blindada.
  for (const [x, z, h] of [[0, 3.5, 2.6], [-2.5, 2, 2.2], [2.5, 2, 2.2], [0, 0, 3]] as const) {
    spike(head, [x, 4.2, z], [x * 1.2, 4.2 + h, z - 1.2], 1.05, [goldDark, gold, goldBright])
  }
  for (const side of [-1, 1]) {
    // Placa-orelha triangular varrendo para fora e para trás.
    for (let i = 0; i <= 10; i++) {
      const t = i / 10
      const x = side * (4.5 + t * 6)
      const yTop = 5.5 - t * 1.2
      const yLow = -1.5 + t * 3.2
      for (let y = Math.ceil(yLow); y <= yTop; y++) {
        const z = -1.5 - t * 3
        head.set(x, y, z, y >= yTop - 0.5 ? goldDark : t < 0.3 ? gold : goldLight)
        head.set(x, y, z + 1, y >= yTop - 0.5 ? goldDark : t < 0.3 ? gold : goldLight)
      }
    }
    spike(head, [side * 10, 2.8, -5], [side * 12, 5, -6.5], 0.95,
      [goldDark, gold, goldBright])
    // Superfície lateral real da cabeça (maior x entre as camadas do
    // crânio/focinho), para pintar olho e bochecha embutidos nela.
    const faceSideX = (y: number, z: number) => {
      const layers: Array<[number, number, number, number, number]> = [
        // [cy, cz, rx, ry, rz]
        [0.5, -1, 6.2, 4.4, 5.5], [2.2, 0.5, 5.2, 3.2, 4.6],
        [-0.8, 3, 4.4, 3, 3.2], [-1.8, 5.2, 3.2, 2.2, 2.4],
      ]
      let x = 0
      for (const [cy, cz, rx, ry, rz] of layers) {
        const rest = 1 - ((y - cy) / ry) ** 2 - ((z - cz) / rz) ** 2
        if (rest > 0) x = Math.max(x, rx * Math.sqrt(rest))
      }
      return x + 0.55
    }
    // Olho verde grande e redondo: disco 5×5 (linhas 3-5-5-5-3) com
    // íris em gradiente, pupila central e brilhos, para um rosto
    // amigável (antes era um ovalzinho 3×3 quase invisível).
    const eyeMap: Array<Array<string | null>> = [
      [null, '#14351F', '#1E7A4A', '#14351F', null],
      ['#14351F', '#FFFFFF', '#FFFFFF', '#2FA866', '#14351F'],
      ['#1E7A4A', '#57C785', '#0C2415', '#0C2415', '#1E7A4A'],
      ['#14351F', '#2FA866', '#0C2415', '#DFFFEA', '#14351F'],
      [null, '#14351F', '#1E7A4A', '#14351F', null],
    ]
    eyeMap.forEach((row, r) => {
      row.forEach((color, c) => {
        if (!color) return
        const y = 3.4 - r
        const z = -0.2 + c
        head.set(side * faceSideX(y, z), y, z, color)
      })
    })
    // Sobrancelha em arco suave e alto, sem o traço diagonal ameaçador.
    for (const [y, z] of [[4.6, 0.6], [4.9, 1.6], [4.6, 2.6]] as const) {
      head.set(side * faceSideX(y, z), y, z, goldDark)
    }
    // Bochecha levemente rosada abaixo do olho.
    head.set(side * faceSideX(-1.3, 2.7), -1.3, 2.7, '#E5A08E')
    head.set(side * faceSideX(-1.3, 3.7), -1.3, 3.7, '#D98C7A')
    // Narina discreta (sem presinha agressiva no canto da boca).
    head.set(side * 1.6, -1.4, 7, '#8A6D1F')
  }
  // Sorriso suave em arco pintado na frente do focinho, cantos para
  // cima, sobre a superfície real das camadas do focinho.
  const faceFrontZ = (x: number, y: number) => {
    const layers: Array<[number, number, number, number, number]> = [
      // [cy, cz, rx, ry, rz]
      [0.5, -1, 6.2, 4.4, 5.5], [-0.8, 3, 4.4, 3, 3.2],
      [-1.8, 5.2, 3.2, 2.2, 2.4], [-2.4, 6.8, 2, 1.5, 1.8],
    ]
    let z = 0
    for (const [cy, cz, rx, ry, rz] of layers) {
      const rest = 1 - (x / rx) ** 2 - ((y - cy) / ry) ** 2
      if (rest > 0) z = Math.max(z, cz + rz * Math.sqrt(rest))
    }
    return z + 0.55
  }
  for (const [x, y] of [
    [-2, -1.6], [-1, -2.7], [0, -3], [1, -2.7], [2, -1.6],
  ] as const) {
    head.set(x, y, faceFrontZ(x, y) - 0.4, '#7A5A1E')
  }

  // Garra creme enorme e curva, com gradiente até a ponta.
  const claw = (grid: VoxelGrid, from: [number, number, number], to: [number, number, number], base: number) => {
    const steps = 14
    for (let i = 0; i <= steps; i++) {
      const t = i / steps
      const r = base * (1 - t) + 0.3
      ellipsoid(
        grid,
        [
          from[0] + (to[0] - from[0]) * t,
          from[1] + (to[1] - from[1]) * t - Math.sin(t * Math.PI) * 0.6,
          from[2] + (to[2] - from[2]) * t,
        ],
        [r, r * 0.85, r],
        t < 0.35 ? '#CBB98A' : t < 0.75 ? cream : '#FFF6DC'
      )
    }
  }

  // Perna grossa segmentada com manopla cinza espetada no tornozelo e
  // pata enorme de três garras creme.
  const leg = (front: boolean) => {
    const grid = new VoxelGrid()
    for (let y = 1; y >= -8; y--) {
      const band = Math.floor((1 - y) / 2) % 2 === 0
      ellipsoid(grid, [0, y, 0], [front ? 3.6 : 4, 1.7, front ? 3.6 : 4.2], band ? gold : goldLight)
      if (y % 2 === 1) ellipsoid(grid, [0, y - 0.8, 0], [front ? 3.8 : 4.2, 0.55, front ? 3.8 : 4.4], goldDark)
    }
    // Manopla de ferro espetada ao redor do tornozelo.
    ellipsoid(grid, [0, -9.2, 0.4], [4.5, 2, 4.7], iron)
    ellipsoid(grid, [0, -8.4, 0.4], [4.2, 1.2, 4.4], ironLight)
    for (const [dx, dz] of [[-4, 0.4], [4, 0.4], [-2.8, 3.4], [2.8, 3.4], [0, 4.4], [-2.8, -2.6], [2.8, -2.6]] as const) {
      spike(grid, [dx, -9.2, dz], [dx * 1.45, -7.9, dz * 1.45], 0.95,
        [ironDark, iron, ironLight])
    }
    ellipsoid(grid, [0, -11, 1.6], [3.9, 1.9, 4.4], goldLight)
    ellipsoid(grid, [0, -11.8, 3], [3.5, 1.3, 3.4], gold)
    for (const dx of [-3.1, 0, 3.1]) {
      claw(grid, [dx, -11.2, 5], [dx * 1.3, -12.5, 8.8], 1.5)
    }
    return grid
  }

  // Cauda segmentada longa que sobe curvando até a maça de ferro
  // espetada (Tail Hammer), com anel cinza na base da esfera.
  const tail = new VoxelGrid()
  const tailCurve: Array<[number, number, number]> = [
    [0, 0, -1], [0, 0.4, -5], [0, 1.4, -9], [0, 3.2, -13],
    [0, 5.8, -16.5], [0, 9, -19], [0, 11.5, -20.5], [0, 14, -21],
  ]
  for (let seg = 0; seg < tailCurve.length - 1; seg++) {
    const [x0, y0, z0] = tailCurve[seg]
    const [x1, y1, z1] = tailCurve[seg + 1]
    for (let i = 0; i <= 8; i++) {
      const t = (seg + i / 8) / (tailCurve.length - 1)
      const r = 3.1 * (1 - t) + 1.45
      const band = Math.floor(t * 9) % 2 === 0
      ellipsoid(
        tail,
        [x0 + (x1 - x0) * (i / 8), y0 + (y1 - y0) * (i / 8), z0 + (z1 - z0) * (i / 8)],
        [r, r * 0.9, r],
        band ? gold : goldLight
      )
    }
    if (seg < 5) {
      spike(tail, [0, y0 + 2.8, z0], [0, y0 + 5.4 - seg * 0.4, z0 - 1.6], 1.05,
        [goldDark, gold, goldBright])
    }
  }
  ellipsoid(tail, [0, 15.2, -21.2], [2.4, 2.1, 2.4], iron)
  // Esfera de ferro com espinhos radiando em todas as direções.
  const clubCenter: [number, number, number] = [0, 18.5, -21.5]
  ellipsoid(tail, clubCenter, [5, 5, 5], iron)
  ellipsoid(tail, [clubCenter[0] - 1.5, clubCenter[1] + 2, clubCenter[2] + 2.5], [3.2, 3, 3], ironLight)
  const clubSpikes: Array<[number, number, number]> = [
    [0, 1, 0], [0.7, 0.7, 0.2], [-0.7, 0.7, 0.2], [1, 0.15, 0], [-1, 0.15, 0],
    [0.55, 0.45, 0.75], [-0.55, 0.45, 0.75], [0.55, 0.45, -0.75], [-0.55, 0.45, -0.75],
    [0, 0.35, 1], [0, 0.35, -1], [0.85, -0.35, 0.45], [-0.85, -0.35, 0.45],
    [0.85, -0.35, -0.45], [-0.85, -0.35, -0.45], [0, -0.55, 0.85], [0, -0.55, -0.85],
  ]
  for (const [dx, dy, dz] of clubSpikes) {
    const len = Math.hypot(dx, dy, dz)
    spike(
      tail,
      [clubCenter[0] + (dx / len) * 3.6, clubCenter[1] + (dy / len) * 3.6, clubCenter[2] + (dz / len) * 3.6],
      [clubCenter[0] + (dx / len) * 7.6, clubCenter[1] + (dy / len) * 7.6, clubCenter[2] + (dz / len) * 7.6],
      1.25,
      [ironDark, iron, ironLight]
    )
  }

  // Tail Hammer: maça de ferro espetada disparada como projétil.
  const hammer = new VoxelGrid()
  ellipsoid(hammer, [0, 0, 0], [4.2, 4.2, 4.2], iron)
  ellipsoid(hammer, [-1.2, 1.6, 2], [2.6, 2.4, 2.4], ironLight)
  for (const [dx, dy, dz] of clubSpikes) {
    const len = Math.hypot(dx, dy, dz)
    spike(hammer, [(dx / len) * 3, (dy / len) * 3, (dz / len) * 3],
      [(dx / len) * 6.8, (dy / len) * 6.8, (dz / len) * 6.8], 1.05,
      [ironDark, iron, ironLight])
  }

  return createVoxelWolfRig(
    0.043,
    ['#FFFBEB', '#EAD65C', '#977E1C'],
    (body, add) => {
      const hGrid = add(body, [0, 13.5, -3], hips)
      const headGroup = add(hGrid, [0, -1.2, 16], head)
      const jaw = add(headGroup, [0, -4.4, 4.5],
        ellipsoid(new VoxelGrid(), [0, 0, 1.5], [2.6, 1, 3.2], gold))
      return {
        hips: hGrid,
        head: headGroup,
        jaw,
        frontGrip: [0, -11, 9],
        mouth: [0, -3.5, 12],
        guard: [0, 20, 26],
        front: [add(hGrid, [9.5, 0, 9.5], leg(true)), add(hGrid, [-9.5, 0, 9.5], leg(true))],
        rear: [add(hGrid, [9.5, 0, -9.5], leg(false)), add(hGrid, [-9.5, 0, -9.5], leg(false))],
        tail: named(add(hGrid, [0, 1.5, -13.5], tail), 'tail-club'),
      }
    },
    {
      grid: hammer,
      anchor: [0, 14, 30],
      travel: 0.62,
    },
    { propScale: 2.1 }
  )
}

export function createShakkoumonVoxelRig() {
  const size = 0.079
  const clay = '#E2DEE0'
  const clayShade = '#A8A8BA'
  const gold = '#C9A36D'
  const light = '#F1D8A3'
  const dark = '#644E60'
  const red = '#BA5866'
  const torso = ellipsoid(new VoxelGrid(), [0, 3.6, 0], [5.55, 4.65, 3.9], clay)
  ellipsoid(torso, [0, 1.7, 0.1], [5.6, 2.2, 4], clayShade)
  ellipsoid(torso, [0, 5, 1.25], [5.0, 3.4, 3.35], clay)
  voxelRing(torso, [0, 4.3, 4.1], [2.65, 2.4], gold)
  voxelRing(torso, [0, 4.25, 4.4], [1.25, 1.45], light)
  torso.set(0, 4, 5, '#8AADB6')
  const head = ellipsoid(new VoxelGrid(), [0, 2.1, 0], [5.05, 4.65, 3.25], clay)
  ellipsoid(head, [0, 5.1, -0.7], [3.9, 2.25, 2.75], gold)
  const eyes = new VoxelGrid()
  for (const side of [-1, 1]) {
    voxelRing(eyes, [side * 2.35, 0, 0], [2.25, 1.8], gold)
    eyes.box(side * 0.75, 0, -0.3, side * 3.8, 0, 0, red)
      .box(side * 1.3, 0, 0, side * 3.2, 0, 0, dark)
      .set(side * 2.3, 1.7, 0, light)
    torso.box(side * 3, 1, 3, side * 4, 1, 3, gold).set(side * 3, 1, 4, red)
    voxelLine(head, [side * 3.1, 4.65, 0.55], [side * 4.5, 7.0, -0.8], gold, 1)
    head.set(side * 5, 3, 0, clayShade)
  }
  head.box(-1, 0, 2, 1, 1, 3, clayShade).set(0, 1, 4, gold)
  const arm = (side: number) => {
    const region = ellipsoid(new VoxelGrid(), [side * 0.55, -1.3, 0], [2.75, 3.8, 2.9], clay)
    voxelRing(region, [side * 0.55, -0.8, 2.5], [1.8, 1.95], gold)
    region.set(side * 0.55, -0.8, 3.25, red)
    return region.box(-1, -5, 0, 1, -4, 2, clayShade)
  }
  const leg = () => ellipsoid(new VoxelGrid(), [0, -2.6, 0], [2.5, 3.45, 2.75], clayShade)
    .box(-2, -6, -1, 2, -5, 2, clay).box(-2, -5, 2, 2, -4, 2, gold)
    .set(0, -5, 3, red)
  const wing = (side: number) => sweptWing(side, 7, 6, 6, clayShade, clay, '#F4EBDD', 'feather')

  return createVoxelBipedRig(
    (body, add) => {
      const t = add(body, [0, 6.5, 0], torso)
      const h = add(t, [0, 8.8, 0.2], head)
      named(add(h, [0, 2.35, 3.1], eyes), 'dogu-eyes')
      const jaw = add(h, [0, 0.3, 0.8], new VoxelGrid().box(-1, 0, 0, 1, 0, 2, clayShade))
      return {
        torso: t,
        head: h,
        jaw,
        arms: [add(t, [4.2, 7.0, 0.2], arm(1)), add(t, [-4.2, 7.0, 0.2], arm(-1))],
        legs: [add(body, [2.4, 6.5, 0], leg()), add(body, [-2.4, 6.5, 0], leg())],
        wings: [add(t, [3.0, 6.8, -3.0], wing(1)), add(t, [-3.0, 6.8, -3.0], wing(-1))],
      }
    },
    {
      voxelSize: size,
      mouth: [0, 0.4, 8.0],
      chest: [0, 12.6, 10.0],
      grip: [0, 3.8, 9.2],
      special: createVoxelBipedProjectile({
        grid: new VoxelGrid().box(0, 0, -3, 0, 0, 6, '#F07579').set(0, 0, 7, '#FFF0D3'),
        size,
        colors: ['#FFFFFF', '#F58B8F', '#BD495B'],
        joint: 'head',
        origins: [[0.18, 0.18, 0.37], [-0.18, 0.18, 0.37]],
        range: 0.96,
        spin: 0,
      }),
    }
  )
}
