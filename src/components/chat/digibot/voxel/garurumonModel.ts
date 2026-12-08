import { VoxelGrid } from './voxelBuilder'
import { createVoxelWolfRig } from './voxelWolfRig'
import { ellipsoid, named } from './voxelSculpt'


// ---------------------------------------------------------------------------
// Garurumon redesenhado em grade 2x mais fina (voxel 0,0445), a partir da
// referência composta (arte do Reference Book + modelos Encounters/DSR):
// juba de lâminas espetadas varrendo para trás com pontas azul-escuras,
// orelhas-lâmina altas, máscara azul ao redor dos olhos âmbar, focinho de
// lobo com nariz preto e presas, corpo branco com listras de tigre
// azul-escuras, sela azul-clara nas costas, garras magenta e cauda longa
// listrada com tufo espetado.
// ---------------------------------------------------------------------------

const F = {
  white: '#F4F7FC',
  fur: '#E1EBF9',
  furShade: '#B9CFEF',
  saddle: '#9DBEF0',
  saddleDeep: '#7FA8E8',
  stripe: '#2E3A8F',
  stripeDeep: '#232B6E',
  eyeAmber: '#F59E0B',
  eyeOrange: '#EA7B1E',
  pupil: '#160B06',
  outline: '#1E2450',
  nose: '#14141F',
  fang: '#FFF3D0',
  mouth: '#7E1F1F',
  tongue: '#E87A7A',
  claw: '#C2185B',
  clawDark: '#9C1149',
} as const

type Pt = readonly [number, number, number]

/** Lâmina de pelagem afunilada (achatada em x), com ponta de outra cor. */
function blade(grid: VoxelGrid, from: Pt, to: Pt, width: number, color: string, tipColor: string) {
  const steps = Math.max(2, Math.ceil(2.2 * Math.hypot(to[0] - from[0], to[1] - from[1], to[2] - from[2])))
  for (let i = 0; i <= steps; i++) {
    const t = i / steps
    const r = Math.max(0.6, width * (1 - t * 0.74))
    ellipsoid(
      grid,
      [from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t, from[2] + (to[2] - from[2]) * t],
      [r * 0.6, r, r],
      t > 0.78 ? tipColor : color
    )
  }
  return grid
}

/** Repinta células existentes que casam com o predicado. */
function repaint(grid: VoxelGrid, test: (x: number, y: number, z: number) => string | null) {
  for (const cell of grid.toCells()) {
    const color = test(cell.x, cell.y, cell.z)
    if (color) grid.set(cell.x, cell.y, cell.z, color)
  }
  return grid
}

function fineBodyGrid() {
  const grid = new VoxelGrid()
  ellipsoid(grid, [0, 1, 5], [7.5, 7, 14], F.fur) // tronco
  ellipsoid(grid, [0, 3, 15], [8.5, 8, 9], F.fur) // peito/ombros
  ellipsoid(grid, [0, 2, -8], [7.5, 7.5, 8], F.fur) // garupa
  ellipsoid(grid, [0, -3.5, 7], [6, 4.5, 12], F.white) // barriga
  ellipsoid(grid, [0, 4, 19], [6.5, 6.5, 5], F.fur) // pescoço
  // Sela azul-clara nas costas + listras de tigre nos flancos.
  repaint(grid, (x, y, z) => {
    const band = Math.sin(z * 0.44 + y * 0.34 + Math.abs(x) * 0.12)
    if (y > -4 && z < 13 && band > 0.38 && (Math.abs(x) >= 4 || y >= 5)) return F.stripe
    if (y >= 4 && Math.abs(x) <= 6.5 && z > -13 && z < 17) return F.saddle
    return null
  })
  // Espinhos de pelagem na garupa (tufo lateral) e lâminas curtas no dorso.
  for (const side of [-1, 1]) {
    blade(grid, [side * 5, 4, -11], [side * 8, 10, -17], 1.7, F.white, F.stripe)
    blade(grid, [side * 6, 2, -12], [side * 9.5, 6, -18], 1.5, F.white, F.stripe)
    blade(grid, [side * 6, 0, -12], [side * 9.5, 2, -18], 1.3, F.fur, F.stripe)
  }
  return grid
}

function fineHeadGrid() {
  const grid = new VoxelGrid()
  ellipsoid(grid, [0, 2, -1], [6, 5.5, 6], F.fur) // crânio
  ellipsoid(grid, [0, 0, 1], [6.5, 4.5, 5.5], F.white) // bochechas
  ellipsoid(grid, [0, 4.5, 0], [5.5, 3, 5.5], F.saddle) // topo da cabeça
  ellipsoid(grid, [0, 0, 8], [4, 3.2, 5.5], F.white) // focinho
  ellipsoid(grid, [0, 2.2, 8], [3.2, 1.9, 5.5], F.saddle) // ponte do focinho
  ellipsoid(grid, [0, 0.8, 13], [2.3, 1.7, 1.8], F.nose) // nariz
  ellipsoid(grid, [0, -1.5, 10.5], [3.4, 1.6, 2.6], F.white) // lábio superior
  // Máscara azul ao redor dos olhos + marca na testa.
  repaint(grid, (x, y, z) => {
    if (Math.abs(x) >= 4 && y >= 0 && y <= 5 && z >= 0 && z <= 6) return F.stripe
    if (Math.abs(x) <= 1.5 && y >= 5 && z >= 3 && z <= 6) return F.stripe
    return null
  })
  for (const side of [-1, 1]) {
    // Olho âmbar grande sobre a máscara, com pupila e brilho.
    for (let y = 1; y <= 5; y++) {
      for (let z = 1; z <= 4; z++) grid.set(side * 6, y, z, F.outline)
    }
    grid.box(side * 6, 2, 2, side * 6, 4, 3, F.eyeAmber)
    grid.set(side * 6, 3, 4, F.eyeAmber)
    grid.set(side * 6, 2, 2, F.eyeOrange)
    grid.set(side * 7, 3, 3, F.pupil)
    grid.set(side * 7, 4, 2, F.white)
    grid.set(side * 7, 2, 3, F.eyeOrange)
    grid.set(side * 6, 4, 4, F.outline)
    // Orelha-lâmina alta, azul com ponta escura e face interna clara.
    blade(grid, [side * 3.5, 5, -1], [side * 5.5, 16, -6], 2.9, F.saddle, F.stripeDeep)
    blade(grid, [side * 3.5, 5, 0.5], [side * 4.6, 12.5, -4], 1.5, F.white, F.saddle)
    // Lâminas da juba nas bochechas, varrendo para trás e para baixo.
    blade(grid, [side * 5, 4, -2], [side * 8.5, 8, -14], 2.6, F.white, F.stripe)
    blade(grid, [side * 6, 2, -2], [side * 9.5, 3, -15], 2.6, F.white, F.stripe)
    blade(grid, [side * 6, 0, -1], [side * 9.5, -1, -14], 2.4, F.white, F.stripe)
    blade(grid, [side * 5.5, -2, 0], [side * 8.5, -6, -12], 2.2, F.white, F.stripe)
    // Presas superiores.
    grid.set(side * 3, -3, 10, F.fang)
    grid.set(side * 3, -4, 10, F.fang)
    grid.set(side * 3.5, -3, 7, F.fang)
    grid.set(side * 3.5, -3, 4.5, F.fang)
  }
  // Lâminas centrais da juba no topo, varrendo para trás.
  blade(grid, [0, 6, -3], [0, 15, -14], 2.8, F.white, F.stripe)
  blade(grid, [-2.5, 6, -3], [-4.5, 14, -14], 2.4, F.fur, F.stripe)
  blade(grid, [2.5, 6, -3], [4.5, 14, -14], 2.4, F.fur, F.stripe)
  return grid
}

function fineJawGrid() {
  const grid = new VoxelGrid()
  ellipsoid(grid, [0, -1.5, 4.5], [3.6, 1.9, 6], F.white)
  ellipsoid(grid, [0, -2.2, 9], [2.8, 1.4, 2.4], F.white) // queixo
  grid.box(-2, 0, 2, 2, 0, 8, F.mouth)
  grid.box(-1, 0, 4, 1, 0, 8, F.tongue)
  for (const side of [-1, 1]) {
    grid.set(side * 2.5, 1, 8.5, F.fang) // presas inferiores
    grid.set(side * 2.5, 1, 5.5, F.fang)
    grid.set(side * 2.5, 0, 3, F.fang)
  }
  return grid
}

function fineLegGrid(rear: boolean) {
  const grid = new VoxelGrid()
  if (rear) {
    ellipsoid(grid, [0, -1, -1], [4, 6, 5.5], F.fur) // coxa
    ellipsoid(grid, [0, -8, -2.5], [2.6, 4.5, 3.2], F.fur) // canela
    ellipsoid(grid, [0, -12.5, 0.5], [3.2, 2, 4.5], F.white) // pata
  } else {
    ellipsoid(grid, [0, -2, 0], [3.7, 5.5, 4], F.fur) // braço
    ellipsoid(grid, [0, -9, 0.3], [3, 4.5, 3.4], F.white) // antebraço
    ellipsoid(grid, [0, -12.5, 1], [3.4, 2, 4.8], F.white) // pata grande
  }
  // Listras de tigre na perna + topo da pata azul-claro.
  repaint(grid, (x, y, z) => {
    if (y <= -11 && z >= 3) return F.saddle
    if (y > -11 && Math.sin(y * 0.85 + z * 0.3) > 0.68) return F.stripe
    return null
  })
  // Dedos com garras magenta.
  for (const toeX of [-2.6, -0.9, 0.9, 2.6]) {
    ellipsoid(grid, [toeX, -13, rear ? 4 : 4.8], [1.05, 1.15, 1.9], F.white)
    grid.set(toeX, -13.6, rear ? 6.2 : 7, F.claw)
    grid.set(toeX, -14, rear ? 6.8 : 7.6, F.clawDark)
  }
  return grid
}

function fineTailGrid() {
  const grid = new VoxelGrid()
  // Cauda longa e fina curvando para cima, com anéis azuis.
  const path: Pt[] = [
    [0, 0, 0], [0, 0.5, -5], [0, 1.5, -10], [0, 3.5, -14.5], [0, 6, -18], [0, 8.5, -20.5],
  ]
  for (let s = 0; s < path.length - 1; s++) {
    const [a, b] = [path[s], path[s + 1]]
    const steps = 12
    for (let i = 0; i <= steps; i++) {
      const t = i / steps
      const z = a[2] + (b[2] - a[2]) * t
      const ring = Math.sin(z * 1.05) > 0.35
      ellipsoid(
        grid,
        [0, a[1] + (b[1] - a[1]) * t, z],
        [1.9 - s * 0.16, 1.9 - s * 0.16, 1.9 - s * 0.16],
        ring ? F.stripe : F.fur
      )
    }
  }
  // Tufo espetado na ponta.
  blade(grid, [0, 8, -19.5], [0, 12.5, -24], 1.9, F.white, F.stripe)
  blade(grid, [0, 8, -19.5], [-3, 11, -23.5], 1.5, F.white, F.stripe)
  blade(grid, [0, 8, -19.5], [3, 11, -23.5], 1.5, F.white, F.stripe)
  return grid
}

function fineShoulderBladeGrid(side: number) {
  const grid = new VoxelGrid()
  // Leque de lâminas enormes da juba sobre os ombros, varrendo para trás.
  blade(grid, [0, 2, 0], [side * 5, 16, -12], 3.2, F.white, F.stripe)
  blade(grid, [side * 1, 0, 0], [side * 8, 11, -14], 3.0, F.white, F.stripe)
  blade(grid, [side * 1.5, -2, 0], [side * 9, 5, -14], 2.8, F.fur, F.stripe)
  blade(grid, [side * 1.5, -4, 0], [side * 8, -1, -13], 2.5, F.fur, F.stripe)
  blade(grid, [0, 4, 1], [side * 3, 18, -9], 2.6, F.fur, F.stripeDeep)
  return grid
}

// ---------------------------------------------------------------------------
// MetalGarurumon redesenhado em grade 2x mais fina (voxel 0,0445), a partir
// da referência composta (folha de referência com lateral/frontal/detalhe
// da pata + arte do Reference Book + modelos DSR/Encounters): metal lavanda
// com painéis, peito/pescoço dourados canelados, focinho metálico comprido
// com nariz vermelho (laser sight), olhos vermelhos, orelhas-lâmina e
// lâminas na bochecha varrendo para trás, lançadores dourados nos ombros
// com mísseis e lâminas-asa douradas longas subindo para trás, painel
// vermelho na coxa traseira, canelas traseiras brancas com listras roxas,
// patas brancas enormes com garras magenta e cauda-lâmina dourada com furos.
// ---------------------------------------------------------------------------

const M = {
  armor: '#858ED2',
  armorLight: '#B4BAE8',
  armorDark: '#565FA8',
  armorDeep: '#3E4684',
  white: '#EEF2FA',
  gold: '#F2C230',
  goldLight: '#FFE066',
  goldDark: '#C99612',
  red: '#D92B2B',
  redDark: '#A31616',
  claw: '#D81B60',
  clawDark: '#A8124A',
  joint: '#23242F',
  eye: '#E02424',
  pupil: '#160B06',
  fang: '#FFF3D0',
  mouth: '#7E1F1F',
  tongue: '#E87A7A',
  cyan: '#29B6D8',
} as const

function metalBodyGrid() {
  const grid = new VoxelGrid()
  ellipsoid(grid, [0, 1, 5], [7.5, 7, 14], M.armor) // tronco
  ellipsoid(grid, [0, 3, 15], [8.5, 8, 9], M.gold) // peito dourado
  ellipsoid(grid, [0, 2, -8], [7.5, 7.5, 8], M.armor) // garupa
  ellipsoid(grid, [0, -3.5, 7], [6, 4.5, 12], M.armorLight) // barriga
  ellipsoid(grid, [0, 4, 19], [6.5, 6.5, 5], M.gold) // pescoço dourado
  ellipsoid(grid, [0, 0, -1], [6.2, 5.2, 3], M.joint) // junta preta da cintura
  repaint(grid, (x, y, z) => {
    // Caneluras do peito/pescoço dourados.
    if (z >= 7 && y <= 1 && Math.abs(x) >= 4) return Math.sin(z * 1.05) > 0.72 ? M.goldDark : M.gold
    if (z >= 9 && Math.sin(z * 1.05) > 0.72) return M.goldDark
    // Placa branca do dorso.
    if (y >= 6.5 && Math.abs(x) <= 5 && z > -3 && z < 13) return M.white
    // Costuras de painel no tronco/garupa.
    if (z < 9 && Math.abs(x) >= 5 && Math.sin(z * 0.62 + y * 0.2) > 0.86) return M.armorDark
    // Símbolo ciano/rosa na barriga (vista frontal da folha).
    if (y <= -6 && z >= 9 && z <= 15 && Math.abs(x) <= 3.5) {
      return Math.abs(x) <= 1.5 && z >= 11 && z <= 13 ? M.claw : M.cyan
    }
    return null
  })
  for (const side of [-1, 1]) {
    // Ombreira blindada com espinhos.
    ellipsoid(grid, [side * 7, 2, 15], [2.4, 6, 6], M.armor)
    ellipsoid(grid, [side * 8.6, 2, 15], [1.2, 4, 4], M.armorLight)
    blade(grid, [side * 8, 5, 18], [side * 10.5, 8, 20], 1.1, M.armorLight, M.armorDark)
    blade(grid, [side * 8.5, 2, 19], [side * 11, 3.5, 21], 1.1, M.armorLight, M.armorDark)
    blade(grid, [side * 8, -1, 18], [side * 10.5, -1, 20], 1.0, M.armorLight, M.armorDark)
    // Blindagem da garupa com painel vermelho lateral.
    ellipsoid(grid, [side * 6.5, 2, -8], [2.6, 6, 7], M.armor)
  }
  return grid
}

function metalHeadGrid() {
  const grid = new VoxelGrid()
  ellipsoid(grid, [0, 2, -1], [6, 5.5, 6.5], M.armor) // crânio metálico
  ellipsoid(grid, [0, 0, 1], [6.5, 4.5, 5.5], M.armorLight) // bochechas
  ellipsoid(grid, [0, 4.8, 1], [5.5, 2.4, 5.5], M.armorDark) // placa da testa
  ellipsoid(grid, [0, 0.5, 8.8], [3.9, 3.1, 6.8], M.armor) // focinho comprido
  ellipsoid(grid, [0, 2.4, 8.8], [3.1, 1.8, 6.8], M.armorLight) // ponte do focinho
  ellipsoid(grid, [0, 1.1, 15], [2.1, 1.7, 1.7], M.red) // nariz / laser sight
  ellipsoid(grid, [0, -1.6, 10.5], [3.4, 1.6, 2.6], M.white) // lábio superior
  // Costuras de painel do focinho/crânio.
  repaint(grid, (x, y, z) => {
    if (Math.abs(x) >= 3 && z >= 5 && z <= 12 && Math.sin(z * 1.4) > 0.82) return M.armorDark
    if (y >= 5 && z >= -4 && z <= 4 && Math.sin(x * 1.2) > 0.85) return M.armorDeep
    return null
  })
  for (const side of [-1, 1]) {
    // Olho vermelho em órbita preta, com pupila e brilho.
    for (let y = 1; y <= 5; y++) {
      for (let z = 1; z <= 4; z++) grid.set(side * 6, y, z, M.joint)
    }
    grid.box(side * 6, 2, 2, side * 6, 4, 3, M.eye)
    grid.set(side * 6, 3, 4, M.eye)
    grid.set(side * 7, 3, 3, M.pupil)
    grid.set(side * 7, 4, 2, M.white)
    grid.set(side * 6, 5, 4, M.joint)
    // Marca "01" branca na lateral do crânio.
    grid.set(side * 6, 2, -1, M.white)
    grid.set(side * 6, 3, -1, M.white)
    grid.set(side * 6, 4, -1, M.white)
    grid.set(side * 6, 3, -3, M.white)
    // Pontos do laser sight na lateral do focinho.
    grid.set(side * 3.6, 0, 12.5, M.red)
    grid.set(side * 3.6, -1, 12, M.redDark)
    // Orelha-lâmina varrendo para trás e para cima.
    blade(grid, [side * 3, 5, -1], [side * 6, 11.5, -10], 2.5, M.armor, M.armorDeep)
    blade(grid, [side * 3, 5, 0.5], [side * 4.8, 9.5, -7], 1.3, M.armorLight, M.armorDark)
    // Lâminas da bochecha/mandíbula varrendo para trás.
    blade(grid, [side * 5, 3, -2], [side * 8.5, 5, -13], 2.2, M.armorDark, M.armorDeep)
    blade(grid, [side * 6, 1, -2], [side * 9.5, 1.5, -13], 2.2, M.armor, M.armorDeep)
    blade(grid, [side * 5.5, -1, -1], [side * 8.5, -3, -11], 1.9, M.armorDark, M.armorDeep)
    // Disco preto da dobradiça da mandíbula.
    ellipsoid(grid, [side * 5.6, -1, -2.5], [1.2, 2.5, 2.5], M.joint)
    // Presas metálicas superiores.
    grid.set(side * 3, -3, 11.5, M.fang)
    grid.set(side * 3, -4, 11.5, M.fang)
    grid.set(side * 3.5, -3, 7, M.fang)
    grid.set(side * 3.5, -3, 4.5, M.fang)
  }
  return grid
}

function metalJawGrid() {
  const grid = new VoxelGrid()
  ellipsoid(grid, [0, -1.5, 4.5], [3.6, 1.9, 6], M.white)
  ellipsoid(grid, [0, -2.2, 9], [2.8, 1.4, 2.4], M.white) // queixo branco
  grid.box(-2, 0, 2, 2, 0, 8, M.mouth)
  grid.box(-1, 0, 4, 1, 0, 8, M.tongue)
  for (const side of [-1, 1]) {
    grid.set(side * 2.5, 1, 8.5, M.fang)
    grid.set(side * 2.5, 1, 5.5, M.fang)
    grid.set(side * 2.5, 0, 3, M.fang)
  }
  return grid
}

function metalFrontLegGrid(side: number) {
  const grid = new VoxelGrid()
  ellipsoid(grid, [0, -2, 0], [4, 6, 4.5], M.armor) // braço blindado
  ellipsoid(grid, [-side * 2.6, -7, 1], [1.4, 4.2, 1.9], M.joint) // cabo preto interno
  ellipsoid(grid, [0, -9, 0.3], [3.2, 4.5, 3.6], M.armorLight) // antebraço
  ellipsoid(grid, [0, -12.5, 1.2], [3.9, 2.1, 5], M.white) // pata enorme
  repaint(grid, (x, y, z) => {
    // Anéis segmentados do antebraço + listra da pata.
    if (y <= -6 && y >= -11 && Math.sin(y * 1.5) > 0.78) return M.armorDark
    if (y <= -11 && z >= 3 && Math.abs(x) <= 1) return M.armorDark
    return null
  })
  for (const toeX of [-2.8, -0.95, 0.95, 2.8]) {
    ellipsoid(grid, [toeX, -13, 5.2], [1.15, 1.25, 2.1], M.white)
    grid.set(toeX, -13.4, 7.6, M.claw)
    grid.set(toeX, -14, 8.3, M.clawDark)
  }
  return grid
}

function metalRearLegGrid(side: number) {
  const grid = new VoxelGrid()
  ellipsoid(grid, [0, -1, -1], [4.2, 6.5, 5.5], M.armor) // coxa blindada
  ellipsoid(grid, [side * 3.9, 0, -1], [1.2, 4.2, 3], M.red) // painel vermelho
  ellipsoid(grid, [side * 3.4, -7, 0], [1.3, 2.2, 2.2], M.armorDark) // disco do joelho
  ellipsoid(grid, [0, -9, -2], [3, 4.5, 3.4], M.white) // canela branca
  ellipsoid(grid, [0, -12.5, 0.5], [3.5, 2, 4.8], M.white) // pata
  repaint(grid, (x, y, z) => {
    // Listras roxas da canela traseira.
    if (y <= -6 && y >= -11 && Math.sin(y * 1.15 + z * 0.25) > 0.55) return M.armorDark
    if (y <= -11 && z >= 2.5 && Math.abs(x) <= 1) return M.armorDark
    return null
  })
  for (const toeX of [-2.4, 0, 2.4]) {
    ellipsoid(grid, [toeX, -13, 4.4], [1.25, 1.25, 2.1], M.white)
    grid.set(toeX, -13.4, 6.8, M.claw)
    grid.set(toeX, -14, 7.5, M.clawDark)
  }
  return grid
}

function metalWingGrid(side: number) {
  const grid = new VoxelGrid()
  // Lançador dourado horizontal no ombro, abertura preta na frente.
  grid.box(0, -2, -7, side * 3.4, 2, 5, M.gold)
  grid.box(0, 2, -7, side * 3.4, 3, 5, M.goldLight)
  grid.box(side * 0.6, -1.4, 5, side * 2.8, 1.4, 5.6, M.joint)
  repaint(grid, (x, y, z) => (y >= -2 && y <= 2 && Math.sin(z * 1.3) > 0.85 ? M.goldDark : null))
  // Pontas dos mísseis saindo do lançador.
  for (const [mx, my] of [[1.1, 0.7], [2.3, 0.7], [1.7, -0.8]] as const) {
    blade(grid, [side * mx, my, 5], [side * mx, my, 13], 0.85, M.armorLight, M.white)
  }
  // Lâmina-asa dourada longa subindo para trás, achatada em x.
  blade(grid, [side * 1.6, 2, -3], [side * 6.5, 29, -19], 3.1, M.gold, M.goldLight)
  blade(grid, [side * 1.6, 2, -5.5], [side * 5.6, 24, -20], 2.2, M.goldDark, M.gold)
  return grid
}

function metalTailGrid() {
  const grid = new VoxelGrid()
  // Haste segmentada dourada + lâmina horizontal com furos.
  for (let i = 0; i <= 10; i++) {
    const t = i / 10
    ellipsoid(grid, [0, t * 1.5, -t * 7], [1.5 - t * 0.5, 1.5 - t * 0.5, 1.5], i % 3 === 2 ? M.goldDark : M.gold)
  }
  for (let i = 0; i <= 16; i++) {
    const t = i / 16
    const width = 3.6 * Math.sin(Math.PI * (0.15 + 0.75 * t)) * (1 - t * 0.55)
    ellipsoid(grid, [0, 1.5 + t * 1.5, -7 - t * 12], [Math.max(0.5, width), 0.95, 1.7], M.gold)
  }
  for (const hz of [-11, -14, -17]) grid.set(0, 3.4, hz, M.joint) // furos da lâmina
  return grid
}

function createFineMetalGarurumonRig() {
  return createVoxelWolfRig(
    0.0445,
    ['#F3FFFF', '#93E7FB', '#2CA7DE'],
    (body, add) => {
      const hips = add(body, [0, 14.5, -8], metalBodyGrid())
      const head = add(hips, [0, 9, 21], metalHeadGrid())
      const jaw = add(head, [0, -1.1, 2.8], metalJawGrid())
      return {
        hips, head, jaw,
        front: [
          add(hips, [5.4, 0, 17], metalFrontLegGrid(1)),
          add(hips, [-5.4, 0, 17], metalFrontLegGrid(-1)),
        ],
        rear: [
          add(hips, [5.2, 0, -1.4], metalRearLegGrid(1)),
          add(hips, [-5.2, 0, -1.4], metalRearLegGrid(-1)),
        ],
        tail: add(hips, [0, 4.5, -13], metalTailGrid()),
        wings: [
          named(add(hips, [7, 9.5, 6], metalWingGrid(1)), 'mechanical-wing'),
          named(add(hips, [-7, 9.5, 6], metalWingGrid(-1)), 'mechanical-wing'),
        ],
        mouth: [0, 0, 19.6],
        guard: [0, 21, 29.6],
      }
    },
    undefined,
    { propScale: 2 }
  )
}

function createFineGarurumonRig() {
  return createVoxelWolfRig(
    0.0445,
    ['#FFFFFF', '#5799F6', '#5130C1'],
    (body, add) => {
      const hips = add(body, [0, 14.5, -8], fineBodyGrid())
      const head = add(hips, [0, 9, 21], fineHeadGrid())
      for (const side of [-1, 1]) {
        named(add(hips, [side * 6, 5.5, 15.2], fineShoulderBladeGrid(side)), 'shoulder-fur-blade')
      }
      const jaw = add(head, [0, -1.1, 2.8], fineJawGrid())
      return {
        hips, head, jaw,
        front: [
          add(hips, [5.4, 0, 17], fineLegGrid(false)),
          add(hips, [-5.4, 0, 17], fineLegGrid(false)),
        ],
        rear: [
          add(hips, [5.2, 0, -1.4], fineLegGrid(true)),
          add(hips, [-5.2, 0, -1.4], fineLegGrid(true)),
        ],
        tail: add(hips, [0, 2.4, -4.8], fineTailGrid()),
        mouth: [0, 0, 19.2],
        guard: [0, 21, 29.2],
      }
    },
    undefined,
    { propScale: 2 }
  )
}

export function createGarurumonVoxelRig() {
  return createFineGarurumonRig()
}

export function createMetalGarurumonVoxelRig() {
  return createFineMetalGarurumonRig()
}
