import { VoxelGrid } from './voxelBuilder'
import { ellipsoid, named, voxelLine, voxelRing } from './voxelSculpt'
import { createVoxelWolfRig } from './voxelWolfRig'

const cream = '#F3E9D6'
const silver = '#ABBCCB'
const coal = '#273444'
const gold = '#F0BD5D'
const amber = '#A87541'
const jade = '#62BEA1'
const red = '#A74B4F'

interface BeastDesign {
  size: number
  main: string
  shadow: string
  light: string
  trim: string
  edge: string
  eye: string
  energy: readonly [core: string, mid: string, tip: string]
  shape: 'pegasus' | 'guardian' | 'armored' | 'gryphon' | 'qilin' | 'fox'
}

const pegasus: BeastDesign = {
  size: 0.078, main: '#D9DCE3', shadow: '#A1ADC8', light: '#FFF4DF',
  trim: '#D39A48', edge: '#F6CE77', eye: '#59BFD6',
  energy: ['#FFFDE7', '#F9D87B', '#AE85DF'], shape: 'pegasus',
}
const seasarmon: BeastDesign = {
  size: 0.084, main: '#DCE1D8', shadow: '#8CACA6', light: '#F4F1DD',
  trim: '#A83C44', edge: '#DE766C', eye: '#D56363',
  energy: ['#EEFFF0', '#86DDAB', '#39896F'], shape: 'guardian',
}
const caturamon: BeastDesign = {
  size: 0.082, main: '#6C92A8', shadow: '#496780', light: '#B6CED5',
  trim: '#B78342', edge: '#F7C67B', eye: '#FFF0AC',
  energy: ['#FFF2D3', '#EAB36A', '#A46458'], shape: 'armored',
}
const hippogryphon: BeastDesign = {
  size: 0.077, main: '#776883', shadow: '#514762', light: '#B1A9C4',
  trim: '#37718E', edge: '#80BEC9', eye: '#C3F9E7',
  energy: ['#EEFCFF', '#8CBFE7', '#666EB7'], shape: 'gryphon',
}
const chirinmon: BeastDesign = {
  size: 0.079, main: '#9BAFBC', shadow: '#5A788B', light: '#DFE7DF',
  trim: '#B68A57', edge: '#F2CD79', eye: '#87ECD6',
  energy: ['#FAFFDB', '#BBDC86', '#6A9C67'], shape: 'qilin',
}
const mitamamon: BeastDesign = {
  size: 0.078, main: '#EAE0DF', shadow: '#A091AE', light: '#FFF7E5',
  trim: '#AE657B', edge: '#ECD8A5', eye: '#A564BA',
  energy: ['#FFF4FA', '#EDAFE6', '#AA6AAF'], shape: 'fox',
}

function bodyGrid(d: BeastDesign) {
  const grid = new VoxelGrid()
    .box(-3, -2, -4, 3, 3, 8, d.main)
    .box(-2, -3, -3, 2, -2, 7, d.shadow)
    .box(-3, 3, -3, 3, 4, 6, d.light)
    .box(-4, 0, 4, 4, 3, 8, d.main)
    .box(-3, 0, 8, 3, 5, 10, d.light)
    .box(-2, 0, 10, 2, 5, 12, d.main)
    .box(-1, -2, 9, 1, 1, 11, d.shadow)
  if (d.shape === 'pegasus' || d.shape === 'qilin') {
    grid.box(-2, 4, 6, 2, 7, 10, d.light)
    grid.box(0, 5, 5, 0, 8, 7, d.trim)
    grid.set(0, 7, 4, d.edge).set(0, 8, 6, d.edge)
  }
  if (d.shape === 'fox') {
    grid.box(-2, 4, 5, 2, 5, 9, d.light)
    for (const side of [-1, 1]) {
      grid.box(side * 4, 1, 4, side * 4, 3, 7, d.light)
      grid.box(side * 4, 3, 6, side * 5, 4, 7, d.trim)
      grid.set(side * 4, 5, 7, d.edge)
      grid.set(side * 3, 2, -2, d.trim)
    }
  } else if (d.shape === 'guardian') {
    grid.box(-2, 4, 4, 2, 5, 9, d.edge)
    for (const side of [-1, 1]) {
      grid.box(side * 4, 0, 5, side * 4, 3, 8, d.trim)
      grid.box(side * 3, -1, 8, side * 4, 1, 9, d.edge)
      grid.set(side * 3, -2, 9, gold)
      grid.box(side * 3, 1, -2, side * 3, 2, 1, jade)
    }
  } else {
    for (const side of [-1, 1]) {
      grid.box(side * 3, 0, -2, side * 4, 3, 3, d.trim)
      grid.box(side * 4, 2, -1, side * 4, 3, 2, d.edge)
      grid.box(side * 4, 2, 5, side * 5, 4, 8, d.trim)
      grid.box(side * 4, 4, 6, side * 5, 4, 8, d.edge)
      grid.set(side * 5, 3, 7, d.light)
    }
  }
  if (d.shape === 'armored') {
    grid.box(-2, 4, -1, 2, 5, 7, d.trim)
    grid.box(-1, 5, 1, 1, 6, 4, d.edge)
    grid.set(0, 6, 2, red)
  }
  return grid
}

function headGrid(d: BeastDesign) {
  const grid = new VoxelGrid()
    .box(-3, -1, -3, 3, 4, 2, d.main)
    .box(-2, 1, 3, 2, 3, 5, d.light)
    .box(-1, 0, 5, 1, 2, 7, d.main)
    .box(-1, 1, 7, 1, 2, 7, d.trim)
    .box(-2, 4, -2, 2, 5, 3, d.edge)
  for (const side of [-1, 1]) {
    grid.clear(side * 3, 4, -3)
    grid.box(side * 3, 1, 1, side * 3, 3, 3, coal)
    grid.set(side * 3, 2, 3, d.eye)
    grid.set(side * 3, 3, 3, cream)
    grid.box(side * 2, 4, -3, side * 3, 6, -2, d.trim)
    grid.box(side * 3, 6, -3, side * 3, 7, -2, d.edge)
    grid.set(side * 3, 7, -3, cream)
    grid.set(side * 2, 0, 5, cream)
    if (d.shape === 'guardian') {
      grid.box(side * 3, 0, -4, side * 4, 3, -1, d.light)
      grid.box(side * 4, 1, -4, side * 5, 2, -3, d.shadow)
      grid.set(side * 5, 0, -3, d.edge)
      grid.set(side * 3, 0, 4, cream)
    }
    if (d.shape === 'fox') {
      grid.box(side * 3, 6, -3, side * 4, 9, -2, d.light)
      grid.box(side * 3, 7, -1, side * 3, 8, -1, d.trim)
      grid.set(side * 4, 10, -3, d.edge)
      grid.set(side * 2, 3, 5, d.trim)
      grid.set(side * 2, 1, 4, d.trim)
    }
  }
  if (d.shape === 'qilin') {
    grid.box(0, 5, 4, 0, 7, 5, amber)
    grid.box(0, 7, 5, 0, 8, 6, gold)
    grid.set(0, 9, 6, cream)
    grid.box(-1, 2, 6, 1, 3, 6, silver)
  } else if (d.shape === 'gryphon') {
    grid.box(-1, 2, 5, 1, 3, 7, gold)
    grid.box(0, 0, 7, 0, 1, 8, amber)
    grid.set(0, 2, 8, cream)
    grid.box(0, 5, -4, 0, 6, -2, d.edge)
    grid.box(0, 6, -6, 0, 7, -4, d.trim)
  } else {
    grid.box(0, 4, 4, 0, 5, 4, d.trim)
    grid.set(0, 5, 5, d.eye)
  }
  return grid
}

function hooves(d: BeastDesign, rear: boolean) {
  const grid = new VoxelGrid()
    .box(-1, -4, rear ? -2 : -1, 1, 1, 1, d.main)
    .box(-1, -7, -1, 1, -4, 1, d.shadow)
    .box(-2, -7, 0, 2, -6, 2, d.trim)
    .box(-1, -6, 2, 1, -5, 2, d.edge)
    .set(0, -3, 2, d.edge)
  if (d.shape === 'guardian' || d.shape === 'armored' || d.shape === 'gryphon' || d.shape === 'fox') {
    grid.box(-1, -7, 1, 1, -6, 2, d.main)
    for (const x of [-2, 0, 2]) grid.set(x, -7, 3, cream)
  }
  return grid
}

function feathers(d: BeastDesign, side: number) {
  const grid = new VoxelGrid()
  for (let x = 0; x <= 12; x++) {
    const y = 2 + Math.floor(x * 0.69)
    const z = -Math.floor(x / 3)
    const bottom = y - Math.min(7, x + 2) + (x > 4 ? x % 3 : 0)
    grid.box(side * x, bottom, z, side * x, y, z, d.main)
    grid.box(side * x, y - 1, z, side * x, y, z, d.light)
    grid.set(side * x, bottom, z, d.trim)
    if (x > 0 && x % 3 === 0) {
      grid.box(side * x, bottom + 1, z + 1, side * x, y, z + 1, d.edge)
    }
  }
  return grid
}

function projectileGrid(d: BeastDesign) {
  const [core, mid, tip] = d.energy
  const grid = new VoxelGrid()
  switch (d.shape) {
    case 'pegasus':
      return grid.box(-1, -1, -1, 1, 1, 1, mid)
        .box(0, -2, 0, 0, 2, 0, core)
        .box(-2, 0, 0, 2, 0, 0, core)
        .set(-2, 1, -1, tip).set(2, -1, 1, tip).set(0, 0, 2, core)
    case 'guardian':
      return grid.box(-1, -1, -2, 1, 1, 3, mid)
        .box(-2, -1, -1, 2, 1, 0, tip)
        .box(0, 0, 1, 0, 0, 5, core)
        .set(-1, 2, 0, mid).set(1, 2, -2, tip)
    case 'armored':
      return grid.box(-2, -1, -1, 2, 1, 2, tip)
        .box(-1, -2, 0, 1, 2, 3, mid)
        .box(-1, -1, 3, 1, 1, 4, core)
    case 'gryphon':
      for (let x = -3; x <= 3; x++) {
        const z = 2 - Math.floor(Math.abs(x) * 1.2)
        grid.box(x, 0, z - 1, x, 0, z, mid).set(x, 1, z, core)
        if (x % 2 === 0) grid.set(x, -1, z - 2, tip)
      }
      return grid
    case 'qilin':
      return grid.box(-1, -1, -2, 1, 1, 2, mid)
        .box(0, -1, 1, 0, 1, 6, core)
        .box(0, 0, -4, 0, 0, -2, tip)
        .set(1, 1, 0, tip).set(-1, -1, 0, tip)
    case 'fox':
      for (let x = -4; x <= 4; x++) {
        for (let y = -4; y <= 4; y++) {
          const radius = x * x + y * y
          if (radius >= 10 && radius <= 20) grid.set(x, y, 0, radius > 16 ? mid : core)
        }
      }
      return grid.box(-1, -1, 1, 1, 1, 2, tip).set(0, 0, 3, core)
  }
}

function createPatamonBeastRig(d: BeastDesign) {
  const hasWings = d.shape === 'pegasus' || d.shape === 'gryphon'
  const upright = d.shape === 'pegasus' || d.shape === 'qilin'
  return createVoxelWolfRig(d.size, d.energy, (body, add) => {
    const hips = add(body, [0, 7.5, -4.9], bodyGrid(d))
    const head = add(hips, [0, upright ? 7.5 : 4.9, upright ? 9.9 : 10.7], headGrid(d))
    const jaw = add(head, [0, -0.62, 1.3], new VoxelGrid()
      .box(-2, -1, 0, 2, 0, 5, d.shadow)
      .box(-1, -1, 4, 1, 0, 6, d.light)
      .box(-1, 0, 1, 1, 0, 4, '#865A66'))
    const tailGrid = new VoxelGrid()
      .box(-1, -1, -3, 1, 1, 0, d.main)
      .box(-1, 0, -5, 1, 1, -3, d.trim)
      .box(0, 1, -7, 0, 2, -5, d.edge)
      .set(0, 2, -8, d.light)
    if (upright) tailGrid.box(0, -2, -6, 0, 0, -4, d.edge)
    if (d.shape === 'fox') {
      for (const side of [-1, 1]) {
        tailGrid.box(side, 0, -4, side * 3, 2, -2, d.light)
        tailGrid.box(side * 3, 1, -5, side * 4, 3, -4, d.main)
        tailGrid.box(side * 4, 2, -7, side * 5, 4, -5, d.light)
        tailGrid.box(side * 5, 4, -8, side * 5, 5, -7, d.edge)
        tailGrid.set(side * 5, 6, -8, d.trim)
      }
    }
    return {
      hips, head, jaw,
      frontGrip: [0, -5.1, 3.6],
      front: [add(hips, [3.0, 0, 8.2], hooves(d, false)), add(hips, [-3.0, 0, 8.2], hooves(d, false))],
      rear: [add(hips, [2.75, 0, -2.9], hooves(d, true)), add(hips, [-2.75, 0, -2.9], hooves(d, true))],
      tail: add(hips, [0, 1.55, -4.2], tailGrid),
      wings: hasWings ? [
        add(hips, [3.2, 4.1, 4.2], feathers(d, 1)),
        add(hips, [-3.2, 4.1, 4.2], feathers(d, -1)),
      ] : undefined,
    }
  }, { grid: projectileGrid(d), anchor: [0, upright ? 8.4 : 5.7, 18.1], travel: 0.61 })
}

export function createPegasusmonVoxelRig() {
  // Grade fina (voxel 0,038, propScale 2): cavalo sagrado da referência
  // composta oficial — corpo laranja de barriga branca, máscara dourada
  // longa com olhos azuis, duas lâminas laranja no topo da cabeça, crina
  // branca em mechas, peitoral dourado com o Brasão da Esperança, asas
  // de penas douradas enormes, botas douradas altas com losangos e gema
  // azul, asinhas nos boletos e cauda branca fina enrolada na ponta.
  // Rig próprio: o createPatamonBeastRig compartilhado segue intacto
  // para Caturamon/HippoGryphonmon/Chirinmon/Mitamamon.
  const size = 0.038
  const orange = '#E2942F'
  const orangeLight = '#F2AC4A'
  const orangeDeep = '#C4761F'
  const white = '#F7F3E8'
  const whiteShade = '#E3DCC8'
  const gold = '#E3B93B'
  const goldLight = '#F6D96B'
  const goldPale = '#EFD88F'
  const goldDeep = '#B98A1E'
  const bladeOrange = '#E8871E'
  const blue = '#1E7FD9'
  const blueLight = '#7FC4F5'
  const dark = '#3A2E18'

  // Corpo de cavalo laranja: peito, barriga branca e garupa, pescoço
  // subindo em diagonal até a cabeça.
  const hips = new VoxelGrid()
  ellipsoid(hips, [0, 1, -1], [8, 7.8, 17], orange)
  ellipsoid(hips, [0, 2, 10.5], [7.6, 8.2, 8], orangeLight)
  ellipsoid(hips, [0, 2.5, -12], [8.2, 8.2, 8], orange)
  ellipsoid(hips, [0, -4.8, -2], [6.8, 4.4, 12.5], white)
  ellipsoid(hips, [0, -3.5, 8], [6.2, 5, 6], white)
  ellipsoid(hips, [0, 5, 14], [6.6, 6.6, 6.5], orange)
  ellipsoid(hips, [0, 8.5, 17.5], [5.8, 6, 5.5], orangeLight)
  ellipsoid(hips, [0, 11.5, 20], [5, 5.2, 4.8], orange)
  ellipsoid(hips, [0, 14.5, 21.5], [4.6, 5, 4.4], orangeLight)
  for (const side of [-1, 1]) {
    ellipsoid(hips, [side * 6.2, 0, 10], [3.4, 7, 5.5], orange)
    ellipsoid(hips, [side * 6.6, 1, -13], [3.6, 7.4, 6], orange)
    ellipsoid(hips, [side * 7.7, -3, -1], [1.6, 4.2, 11], orangeDeep)
    // Linhas decorativas curvas no flanco, como na referência.
    voxelLine(hips, [side * 8.3, 4, -6], [side * 8.4, 0, -10], orangeDeep)
    voxelLine(hips, [side * 8.4, 2, -3], [side * 8.3, -1, -7], orangeDeep)
  }

  // Peitoral dourado cobrindo peito e base do pescoço, com o Brasão da
  // Esperança (sol com raios) gravado na frente.
  const armor = new VoxelGrid()
  ellipsoid(armor, [0, 3, 13.5], [8.4, 8.6, 6.4], gold)
  ellipsoid(armor, [0, 7, 16], [7, 6.4, 5], goldLight)
  ellipsoid(armor, [0, -2.5, 15], [7.4, 4.6, 5], gold)
  ellipsoid(armor, [0, 10.5, 17], [5.6, 4.4, 4], gold)
  for (const side of [-1, 1]) {
    ellipsoid(armor, [side * 7.6, 3, 11], [2, 6.4, 5.4], gold)
    ellipsoid(armor, [side * 8.2, 6, 13], [1.4, 4, 4], goldLight)
    voxelLine(armor, [side * 8.6, 8, 9], [side * 8.8, 1, 12], goldDeep)
    voxelLine(armor, [side * 8.8, 5, 14.5], [side * 8.4, -1, 15.5], goldDeep)
    armor.set(side * 6.4, -4.6, 16.5, goldDeep)
  }
  // Brasão da Esperança: anel com núcleo e raios triangulares.
  voxelRing(armor, [0, 3.5, 19.6], [2.6, 2.6], goldDeep)
  ellipsoid(armor, [0, 3.5, 19.4], [1.5, 1.5, 0.9], goldLight)
  armor.set(0, 3.5, 20.4, blue)
  for (const [dx, dy] of [[0, 1], [0.75, 0.7], [1, 0], [0.75, -0.7], [0, -1], [-0.75, -0.7], [-1, 0], [-0.75, 0.7]] as const) {
    voxelLine(armor, [dx * 3, 3.5 + dy * 3, 19.3], [dx * 4.4, 3.5 + dy * 4.4, 18.8], goldDeep, 0.55)
  }

  // Crina branca em mechas longas descendo atrás da máscara pelo
  // pescoço até a cernelha.
  const mane = new VoxelGrid()
  const maneStrands: Array<[number, number, number]> = [
    // [y topo, z topo, comprimento]
    [19, 17, 17], [16.5, 15, 16], [14, 12.5, 15], [11.5, 10, 13], [9.5, 7.5, 11],
  ]
  for (const [y, z, length] of maneStrands) {
    voxelLine(mane, [0, y, z], [0.8, y - length * 0.55, z - 2.4], white, 2.4)
    voxelLine(mane, [0.8, y - length * 0.55, z - 2.4], [1.6, y - length, z - 3.6], white, 1.15)
    mane.set(1.8, y - length - 1.2, z - 3.9, whiteShade)
    for (const side of [-1, 1]) {
      voxelLine(mane, [side * 2.2, y - 1, z - 0.6], [side * 5.2, y - length * 0.62, z - 2.6], white, 1.7)
      voxelLine(mane, [side * 4.6, y - length * 0.62, z - 2.6], [side * 5.4, y - length * 0.94, z - 3.4], white, 0.7)
    }
  }

  // Cabeça longa laranja sob a máscara, focinho afunilando.
  const head = new VoxelGrid()
  ellipsoid(head, [0, 2, -1], [5.2, 5.8, 6], orange)
  ellipsoid(head, [0, 0.5, 4.5], [4.5, 4.6, 5.5], orangeLight)
  ellipsoid(head, [0, -0.8, 9], [3.7, 3.6, 4.6], orange)
  ellipsoid(head, [0, -1.8, 12.4], [3, 2.7, 2.6], orangeLight)
  for (const side of [-1, 1]) {
    ellipsoid(head, [side * 4.1, -1.5, 3], [1.9, 3.4, 4.2], orangeDeep)
    head.box(side * 1.5, -0.6, 14.4, side * 2.3, 0.3, 14.7, dark)
    voxelLine(head, [side * 3.4, -3.2, 9], [side * 2.2, -3.7, 12.8], orangeDeep)
  }
  head.box(-1.8, -3.6, 13.6, 1.8, -3.6, 14.2, orangeDeep)

  // Máscara dourada (peça-assinatura): placa longa cobrindo testa e
  // focinho, olhos azuis, triângulo gravado e as duas lâminas laranja
  // enormes varrendo para cima/atrás.
  const mask = new VoxelGrid()
  ellipsoid(mask, [0, 5, 0], [5.9, 4.6, 6.6], gold)
  ellipsoid(mask, [0, 7.2, -0.5], [4.9, 3, 5.2], goldLight)
  ellipsoid(mask, [0, 3.6, 6], [5.2, 4, 3.4], gold)
  ellipsoid(mask, [0, 2.2, 10], [4.1, 3.2, 3.6], goldLight)
  ellipsoid(mask, [0, 1.2, 13.2], [3.1, 2.4, 2.4], gold)
  ellipsoid(mask, [0, 0.6, 15.4], [2.5, 2, 2], goldLight)
  mask.set(0, 0.2, 17.2, goldLight)
  for (const side of [-1, 1]) {
    // Lateral da máscara descendo pela bochecha, com triângulo gravado.
    ellipsoid(mask, [side * 5.3, 1.8, 2.5], [1.7, 4.4, 4.6], gold)
    ellipsoid(mask, [side * 5.7, 4.4, 4.6], [1.2, 2.6, 2.6], goldLight)
    voxelLine(mask, [side * 6.6, 3.4, 6.4], [side * 6.7, 0.8, 8.2], goldDeep)
    voxelLine(mask, [side * 6.7, 0.8, 8.2], [side * 6.4, 3.2, 9.4], goldDeep)
    mask.set(side * 6.6, 1.9, 8, goldDeep)
    // Olho azul inclinado com brilho, sob a borda da máscara.
    ellipsoid(mask, [side * 5.1, 3.1, 6.8], [1.1, 1.9, 2.1], blue)
    mask.set(side * 5.9, 3.9, 7.8, blueLight)
    mask.set(side * 5.8, 2.4, 7.6, dark)
    voxelLine(mask, [side * 5.4, 5.4, 5.2], [side * 5.9, 5, 8.4], goldDeep)
    // Lâmina laranja enorme (orelha/chifre) varrendo para cima e atrás.
    for (let i = 0; i <= 13; i++) {
      const t = i / 13
      const x = side * (3 + 3.4 * t)
      const y = 8 + 13.5 * t
      const z = -1 - 4.5 * t
      const r = 3.1 * (1 - t * 0.7)
      ellipsoid(mask, [x, y, z], [r * 0.72, r + 1.3, r * 1.15], bladeOrange)
      if (i % 3 === 0) mask.set(x + side * r * 0.5, y + 0.6, z + r * 0.7, '#F6A83C')
    }
    mask.set(side * 6.8, 22.6, -5.8, bladeOrange)
    // Mecha branca caindo ao lado da máscara.
    voxelLine(mask, [side * 4.6, 6, -2], [side * 5.6, -3, -3.4], white, 1.25)
    voxelLine(mask, [side * 5.6, -3, -3.4], [side * 6, -8.5, -4], white, 0.75)
  }
  // Cristal azul na testa (Silver Blaze sai daí).
  ellipsoid(mask, [0, 6.4, 6.4], [1.5, 2, 1.2], blue)
  mask.set(0, 7.2, 7.4, blueLight)

  // Mandíbula laranja com dentes inferiores.
  const jawGrid = new VoxelGrid()
  ellipsoid(jawGrid, [0, -1, 4.5], [3.4, 2, 5.2], orange)
  ellipsoid(jawGrid, [0, -1.7, 8.8], [2.8, 1.6, 2.6], whiteShade)
  for (const x of [-1.8, 0, 1.8]) jawGrid.set(x, 0.5, 9.8, white)

  // Perna: parte superior laranja e bota dourada alta com losangos
  // gravados, gema azul na frente e asinha dourada no boleto.
  const leg = (rear: boolean) => {
    const grid = new VoxelGrid()
    if (rear) {
      ellipsoid(grid, [0, -3.5, -0.5], [4.2, 7.4, 5.4], orange)
      ellipsoid(grid, [0, -9.5, -1.4], [3.1, 4.8, 3.8], orangeLight)
      voxelLine(grid, [0, -11, -1.8], [0, -15.5, 0], orange, 2.5)
      // Meia branca acima da bota.
      ellipsoid(grid, [0, -14.6, 0.2], [2.9, 2.4, 3.2], white)
    } else {
      ellipsoid(grid, [0, -4, 0], [3.6, 7, 4.2], orange)
      ellipsoid(grid, [0, -10, 0.4], [3, 4.8, 3.4], orangeLight)
      ellipsoid(grid, [0, -14.2, 0.2], [2.7, 3, 3], orange)
    }
    // Bota dourada alta, boca larga no topo e pé arredondado.
    ellipsoid(grid, [0, -12.8, 0.4], [3.6, 2.4, 4], goldLight)
    ellipsoid(grid, [0, -16, 0.6], [3.35, 4.6, 3.85], gold)
    ellipsoid(grid, [0, -20.4, 1], [3.4, 2.2, 4.2], gold)
    grid.box(-2.9, -21.6, -0.8, 2.9, -20.2, 4.6, gold)
    grid.box(-2.9, -20.4, 4.2, 2.9, -19.6, 5, goldLight)
    voxelLine(grid, [-3.2, -18.2, 2.8], [3.2, -18.2, 2.8], goldDeep)
    voxelLine(grid, [-3.3, -14.4, 2.9], [3.3, -14.4, 2.9], goldDeep)
    // Losangos gravados na frente da bota e gema azul no topo.
    for (const [y, s] of [[-16.2, 1.25], [-19.9, 0.95]] as const) {
      voxelLine(grid, [0, y + s, 4.3], [s * 0.8, y, 4.5], goldDeep)
      voxelLine(grid, [s * 0.8, y, 4.5], [0, y - s, 4.3], goldDeep)
      voxelLine(grid, [0, y - s, 4.3], [-s * 0.8, y, 4.5], goldDeep)
      voxelLine(grid, [-s * 0.8, y, 4.5], [0, y + s, 4.3], goldDeep)
    }
    ellipsoid(grid, [0, -13.4, 4], [1.05, 1.5, 0.8], blue)
    grid.set(0, -12.8, 4.7, blueLight)
    for (const side of [-1, 1]) {
      voxelLine(grid, [side * 3.3, -16.8, 1.6], [side * 3.4, -19.6, 2.4], goldDeep)
      // Asinha dourada atrás do boleto.
      voxelLine(grid, [side * 1.8, -17.4, -2.8], [side * 4.4, -13.8, -4.6], goldPale, 0.95)
      voxelLine(grid, [side * 1.6, -18.4, -2.8], [side * 4, -15.6, -4.8], gold, 0.75)
      grid.set(side * 4.8, -13.2, -4.8, goldLight)
    }
    return grid
  }

  // Asa de penas douradas enorme varrendo para cima/fora/atrás, com
  // primárias longas separadas na ponta.
  const wing = (side: number) => {
    const grid = new VoxelGrid()
    const span = 27
    for (let i = 0; i <= span; i++) {
      const t = i / span
      const top = i < 17 ? Math.round(7 + 20 * (i / 17) ** 0.85) : Math.round(27 - (i - 17) * 0.72)
      let chord = Math.round(6 + 14 * Math.sin(Math.PI * Math.min(1, 0.12 + t * 0.92)))
      if (i > 18) chord -= (i - 18) % 3
      const bottom = top - Math.max(3, chord)
      const z = -Math.round(i * 0.42)
      for (let y = bottom; y <= top; y++) {
        const edge = y >= top - 2
        const featherLine = i % 3 === 0 && y < top - 3
        const color = edge ? goldPale : featherLine ? goldDeep : (i + y) % 5 === 0 ? goldLight : gold
        grid.set(side * i, y, z, color)
        if (i < 7 && y > bottom + 2) grid.set(side * i, y, z + 1, goldLight)
      }
      if (i >= 15 && i % 3 === 1) {
        voxelLine(grid, [side * i, bottom + 1, z], [side * (i + 1.6), bottom - 3.2, z - 1], gold, 0.8)
      }
    }
    ellipsoid(grid, [side * 1, 3, 0], [3.4, 5, 3], goldLight)
    ellipsoid(grid, [side * 3, 6, -1], [2.6, 3.6, 2.4], goldPale)
    return grid
  }

  // Cauda branca fina e longa, enrolando na ponta.
  const tail = new VoxelGrid()
  const tailCurve: Array<[number, number, number, number]> = [
    [0, 1, -1, 1.9], [0.8, -4, -3, 1.6], [1.6, -9, -4.4, 1.35],
    [2, -14, -5, 1.15], [1.4, -18.5, -5, 0.95], [0, -22, -4.4, 0.8],
    [-1.6, -24.4, -3.6, 0.65], [-3, -25, -2.6, 0.5],
  ]
  tailCurve.forEach(([x, y, z, r], index) => {
    ellipsoid(tail, [x, y, z], [r, r + 2, r], index % 2 ? whiteShade : white)
  })
  voxelLine(tail, [-3, -25, -2.6], [-4.4, -23.8, -1.8], white, 0.45)
  voxelLine(tail, [1.6, -9, -5.6], [4.2, -15, -6.4], white, 0.6)

  // Shooting Star: cacho de estrelas douradas saindo das asas.
  const shootingStar = new VoxelGrid()
  const star = (cx: number, cy: number, cz: number, r: number, color: string) => {
    ellipsoid(shootingStar, [cx, cy, cz], [r, r, r], color)
    voxelLine(shootingStar, [cx - r * 2.1, cy, cz], [cx + r * 2.1, cy, cz], color, r * 0.34)
    voxelLine(shootingStar, [cx, cy - r * 2.1, cz], [cx, cy + r * 2.1, cz], color, r * 0.34)
    voxelLine(shootingStar, [cx, cy, cz - r * 1.2], [cx, cy, cz + r * 2.4], '#FFFFFF', r * 0.3)
  }
  star(0, 0, 0, 2.1, goldLight)
  star(-4.6, 2.6, -1.6, 1.35, gold)
  star(4.4, -2.4, -1.2, 1.2, goldPale)
  star(2.8, 4.4, -2.4, 0.95, '#FFFFFF')
  star(-3.2, -4.2, -2, 0.85, goldLight)

  return createVoxelWolfRig(
    size,
    ['#FFFFFF', goldLight, blueLight],
    (body, add) => {
      const hGrid = add(body, [0, 22.5, -3], hips)
      named(add(hGrid, [0, 0, 0], armor), 'hope-armor')
      named(add(hGrid, [0, 0, 0], mane), 'white-mane')
      const headGroup = add(hGrid, [0, 15, 21.5], head)
      named(add(headGroup, [0, 0, 0], mask), 'golden-mask')
      const jaw = add(headGroup, [0, -3.6, 3.5], jawGrid)
      return {
        hips: hGrid,
        head: headGroup,
        jaw,
        frontGrip: [0, -19, 6],
        mouth: [0, -4.5, 15.5],
        guard: [0, 34, 34],
        front: [add(hGrid, [5.6, 0, 11.5], leg(false)), add(hGrid, [-5.6, 0, 11.5], leg(false))],
        rear: [add(hGrid, [6, 0, -13], leg(true)), add(hGrid, [-6, 0, -13], leg(true))],
        tail: add(hGrid, [0, 5.6, -17.5], tail),
        wings: [add(hGrid, [6.5, 8, 4], wing(1)), add(hGrid, [-6.5, 8, 4], wing(-1))],
      }
    },
    { grid: shootingStar, anchor: [0, 38, 24], travel: 0.66 },
    { propScale: 2 }
  )
}
export function createSeasarmonVoxelRig() {
  // Grade fina (voxel 0,038, propScale 2): shisa sagrado da referência
  // composta oficial — corpo branco, juba de cones espirais dourados ao
  // redor da cabeça/pescoço, chifre espiral único na testa, olhos
  // vermelhos, presas em sorriso, patas douradas com redemoinhos e
  // garras roxas enormes e cauda dourada gigante enrolada em espiral.
  // Rig próprio: o createPatamonBeastRig compartilhado segue intacto
  // para Caturamon/HippoGryphonmon/Chirinmon/Mitamamon.
  const size = 0.038
  const white = '#F6F1E3'
  const whiteShade = '#E2D9C2'
  const cream = '#EFE3C4'
  const gold = '#D9A83C'
  const goldLight = '#F0C75E'
  const goldPale = '#F6DE9A'
  const goldDeep = '#A87A24'
  const purple = '#B79BC4'
  const purpleDeep = '#8E6FA8'
  const red = '#C33B3B'
  const dark = '#2E2A33'

  // Cone espiral dourado: anéis afunilando com faixas alternadas que
  // imitam as ranhuras em espiral da juba/chifre.
  const spiralCone = (
    grid: VoxelGrid,
    base: readonly [number, number, number],
    dir: readonly [number, number, number],
    length: number,
    radius: number,
  ) => {
    const steps = Math.max(3, Math.round(length * 1.6))
    for (let i = 0; i <= steps; i++) {
      const t = i / steps
      const r = Math.max(0.45, radius * (1 - t * 0.88))
      const color = Math.floor(t * length * 0.85) % 2 === 0 ? goldLight : gold
      ellipsoid(grid, [
        base[0] + dir[0] * length * t,
        base[1] + dir[1] * length * t,
        base[2] + dir[2] * length * t,
      ], [r, r, r], color)
    }
    grid.set(
      base[0] + dir[0] * (length + 0.8),
      base[1] + dir[1] * (length + 0.8),
      base[2] + dir[2] * (length + 0.8),
      goldPale,
    )
  }

  // Redemoinho dourado desenhado no flanco (plano YZ).
  const flankSwirl = (grid: VoxelGrid, side: number, cy: number, cz: number, r: number) => {
    for (let i = 0; i < 72; i++) {
      const a = i * Math.PI / 36
      const rr = r * (1 - i / 110)
      grid.set(side * 8.15, cy + Math.sin(a) * rr, cz + Math.cos(a) * rr, gold)
      if (i % 2 === 0) grid.set(side * 8.15, cy + Math.sin(a) * (rr + 0.9), cz + Math.cos(a) * (rr + 0.9), goldLight)
    }
    grid.set(side * 8.15, cy, cz, goldDeep)
  }

  // Corpo branco robusto de shisa, peito e garupa volumosos.
  const hips = new VoxelGrid()
  ellipsoid(hips, [0, 1, -1], [8.6, 8.4, 13.5], white)
  ellipsoid(hips, [0, 2, 8.5], [8.2, 8.8, 7.5], white)
  ellipsoid(hips, [0, 2.5, -9.5], [8.8, 8.8, 7.5], cream)
  ellipsoid(hips, [0, -4.6, -1], [7, 4.4, 12], whiteShade)
  ellipsoid(hips, [0, 6, 11.5], [7.2, 6.8, 5.6], white)
  ellipsoid(hips, [0, 9.5, 14], [6.2, 6, 4.8], white)
  for (const side of [-1, 1]) {
    ellipsoid(hips, [side * 6.8, 0, 8], [3.6, 7.6, 5.4], white)
    ellipsoid(hips, [side * 7.2, 1, -10.5], [3.8, 8, 6], cream)
    flankSwirl(hips, side, 1.5, -4, 3.6)
    flankSwirl(hips, side, -1, 6.5, 2.5)
    // Chumaços dourados nos ombros/quadris.
    spiralCone(hips, [side * 7.2, 5.5, 9.5], [side * 0.55, 0.5, -0.35], 5, 2.2)
    spiralCone(hips, [side * 7.4, 6, -11], [side * 0.5, 0.55, -0.4], 5.4, 2.4)
  }
  // Peito felpudo dourado descendo da juba.
  ellipsoid(hips, [0, 1, 14.5], [6.2, 7.4, 3.6], goldLight)
  ellipsoid(hips, [0, -4.5, 13.8], [5, 4.4, 3.4], gold)
  for (let i = 0; i < 56; i++) {
    const a = i * Math.PI / 28
    const rr = 3.4 * (1 - i / 88)
    hips.set(Math.cos(a) * rr, 0.6 + Math.sin(a) * rr, 17.9, goldDeep)
  }
  for (const x of [-4, -2, 0, 2, 4]) {
    voxelLine(hips, [x, -6, 14.8], [x * 1.15, -10.5, 13.8], gold, 0.85)
  }

  // Cabeça branca larga de shisa: focinho curto, nariz preto, sorriso
  // de presas, olhos vermelhos e marcas roxas nas bochechas.
  const head = new VoxelGrid()
  ellipsoid(head, [0, 1, -1], [6.4, 6.2, 6.4], white)
  ellipsoid(head, [0, 3.4, 2], [5.8, 4.4, 5], white)
  ellipsoid(head, [0, -0.6, 5], [5.2, 4.2, 4.6], cream)
  ellipsoid(head, [0, -1.6, 8.6], [4.2, 3.2, 3.2], white)
  ellipsoid(head, [0, 0.2, 10.4], [2.1, 1.6, 1.6], dark)
  head.set(0, 1.2, 11.6, '#5A5468')
  for (const side of [-1, 1]) {
    ellipsoid(head, [side * 5.2, -1.8, 3.4], [2.2, 3.8, 4.4], whiteShade)
    // Olho vermelho inclinado com sobrancelha dourada.
    ellipsoid(head, [side * 5.1, 3.2, 5.6], [1.15, 1.9, 1.9], red)
    head.set(side * 6, 4.4, 6.4, '#FFFFFF')
    head.set(side * 5.8, 2.4, 6.6, dark)
    voxelLine(head, [side * 3.8, 6, 4.4], [side * 6, 5.2, 7], goldDeep, 0.8)
    // Marcas triangulares roxas na bochecha.
    head.set(side * 6.3, 0.2, 5.4, purpleDeep)
    head.set(side * 6.4, -1.4, 4.4, purpleDeep)
    head.set(side * 6.2, -2.8, 5.6, purple)
    // Orelha branca pontuda com interior dourado.
    spiralCone(head, [side * 4.6, 6.4, -1.5], [side * 0.45, 0.9, -0.25], 5.2, 2)
    ellipsoid(head, [side * 5.6, 8.2, -0.6], [1.1, 2.2, 1.4], goldPale)
    // Presas superiores do sorriso.
    voxelLine(head, [side * 3.4, -3.4, 9.6], [side * 3.6, -6.4, 10], white, 0.75)
    voxelLine(head, [side * 1.4, -3.8, 10.4], [side * 1.4, -5.6, 10.8], white, 0.6)
  }
  voxelLine(head, [-3.6, -3.6, 10.2], [3.6, -3.6, 10.2], dark, 0.55)
  // Chifre espiral único na testa, apontando para frente/cima.
  spiralCone(head, [0, 6.8, 4.6], [0, 0.62, 0.78], 10.5, 2.5)

  // Juba de cones espirais dourados em anel ao redor da cabeça,
  // descendo pelo pescoço como na referência.
  const mane = new VoxelGrid()
  const maneRing: Array<[number, number, number, number]> = [
    // [ângulo graus, raio, comprimento, raio do cone]
    [-70, 7.6, 8.5, 2.7], [-45, 8, 9.5, 3], [-22, 8.2, 10, 3.1],
    [0, 8.4, 10.5, 3.2], [22, 8.2, 10, 3.1], [45, 8, 9.5, 3],
    [70, 7.6, 8.5, 2.7], [95, 7.2, 8, 2.6], [120, 6.8, 7.5, 2.5],
    [145, 6.4, 7, 2.4], [180, 6.2, 7.5, 2.5], [-145, 6.4, 7, 2.4],
    [-120, 6.8, 7.5, 2.5], [-95, 7.2, 8, 2.6],
  ]
  for (const [deg, ringR, length, coneR] of maneRing) {
    const a = deg * Math.PI / 180
    const dx = Math.sin(a)
    const dy = Math.cos(a)
    spiralCone(
      mane,
      [dx * ringR * 0.72, 1 + dy * ringR * 0.72, -3.4],
      [dx * 0.82, dy * 0.82, -0.42],
      length,
      coneR,
    )
  }
  // Segunda fileira menor atrás, dando volume à juba.
  for (const deg of [-55, -28, 0, 28, 55, 85, 115, 150, 180, -150, -115, -85]) {
    const a = deg * Math.PI / 180
    spiralCone(
      mane,
      [Math.sin(a) * 5.4, 1 + Math.cos(a) * 5.4, -7],
      [Math.sin(a) * 0.7, Math.cos(a) * 0.7, -0.62],
      7.5,
      2.3,
    )
  }

  // Mandíbula com dentes inferiores e língua.
  const jawGrid = new VoxelGrid()
  ellipsoid(jawGrid, [0, -1, 4.6], [4, 2.1, 5.4], cream)
  ellipsoid(jawGrid, [0, -1.8, 8.6], [3.2, 1.6, 2.6], whiteShade)
  ellipsoid(jawGrid, [0, -0.2, 6.4], [2.2, 0.9, 3], '#C96A72')
  for (const x of [-2.6, -0.9, 0.9, 2.6]) jawGrid.set(x, 0.6, 9.6, white)

  // Perna: parte superior branca e pata dourada enorme com
  // redemoinhos, chumaço flamejante e três garras roxas.
  const leg = (rear: boolean) => {
    const grid = new VoxelGrid()
    if (rear) {
      ellipsoid(grid, [0, -3.5, -0.5], [4.4, 7.6, 5.6], cream)
      ellipsoid(grid, [0, -9.5, -1.2], [3.3, 4.8, 4], white)
    } else {
      ellipsoid(grid, [0, -4, 0], [3.8, 7.2, 4.4], white)
      ellipsoid(grid, [0, -10, 0.3], [3.2, 4.8, 3.6], cream)
    }
    // Canela/pata dourada volumosa com redemoinhos.
    ellipsoid(grid, [0, -15.5, 0.8], [4.1, 5.4, 4.6], goldLight)
    ellipsoid(grid, [0, -19.8, 1.6], [4.3, 2.8, 5.2], gold)
    grid.box(-3.8, -21.6, -1.4, 3.8, -20.4, 5.6, gold)
    for (const side of [-1, 1]) {
      for (let i = 0; i < 40; i++) {
        const a = i * Math.PI / 20
        const rr = 2.3 * (1 - i / 64)
        grid.set(side * 4.15, -16 + Math.sin(a) * rr, 1 + Math.cos(a) * rr, goldDeep)
      }
      // Chumaço flamejante dourado atrás da pata.
      voxelLine(grid, [side * 2.4, -13, -3], [side * 4.4, -8.5, -5.2], gold, 1.05)
      voxelLine(grid, [side * 1.8, -16, -3.6], [side * 3.8, -12, -5.8], goldLight, 0.8)
    }
    voxelLine(grid, [-3.9, -18.4, 4.6], [3.9, -18.4, 4.6], goldDeep, 0.6)
    // Três garras roxas enormes.
    for (const x of [-2.9, 0, 2.9]) {
      voxelLine(grid, [x, -20.2, 5.2], [x * 1.12, -21.8, 8.6], purple, 1.15)
      grid.set(x * 1.15, -21.9, 9.6, purpleDeep)
    }
    return grid
  }

  // Cauda dourada gigante: sobe atrás do corpo e enrola em espiral
  // fechada, com ranhuras dourado-escuras acompanhando a curva.
  const tail = new VoxelGrid()
  const tailCurve: Array<[number, number, number, number]> = [
    [0, 0, -1, 4.6], [0.6, 6, -4, 5.2], [1, 13, -5.5, 5.8],
    [0.8, 20, -5, 6.2], [0, 26.5, -3, 6], [-0.6, 31.5, 0.5, 5.4],
    [-0.8, 34, 5, 4.6], [0, 33.5, 9.5, 3.9], [0.8, 30.5, 12, 3.2],
    [1, 27, 11.4, 2.6], [0.6, 25.2, 8.6, 2], [0, 25.8, 6, 1.5],
  ]
  tailCurve.forEach(([x, y, z, r], index) => {
    ellipsoid(tail, [x, y, z], [r * 0.82, r, r], index % 2 ? gold : goldLight)
  })
  // Ranhuras em espiral sobre a cauda.
  for (let i = 0; i < tailCurve.length - 1; i++) {
    const [x, y, z, r] = tailCurve[i]
    for (const side of [-1, 1]) {
      voxelLine(tail, [x + side * r * 0.78, y - r * 0.55, z - r * 0.3], [x + side * r * 0.8, y + r * 0.2, z + r * 0.55], goldDeep, 0.55)
    }
  }
  ellipsoid(tail, [0, 26.4, 4.6], [1.2, 1.2, 1.2], goldPale)

  // Tiida Iya / Sekkantou: bola solar dourada com flechas de luz.
  const sunBall = new VoxelGrid()
  ellipsoid(sunBall, [0, 0, 0], [3.4, 3.4, 3.4], goldLight)
  ellipsoid(sunBall, [0, 0, 1.6], [2.3, 2.3, 2.3], goldPale)
  sunBall.set(0, 0, 4.2, '#FFFFFF')
  for (let i = 0; i < 8; i++) {
    const a = i * Math.PI / 4
    voxelLine(sunBall, [Math.cos(a) * 3.8, Math.sin(a) * 3.8, -0.6], [Math.cos(a) * 6.4, Math.sin(a) * 6.4, -1.6], gold, 0.65)
    sunBall.set(Math.cos(a) * 7.2, Math.sin(a) * 7.2, -1.8, goldPale)
  }
  voxelLine(sunBall, [0, 0, -3.4], [0, 0, -7.5], gold, 0.9)

  return createVoxelWolfRig(
    size,
    ['#FFFFFF', goldLight, gold],
    (body, add) => {
      const hGrid = add(body, [0, 23.5, -3], hips)
      const headGroup = add(hGrid, [0, 13.5, 16], head)
      named(add(headGroup, [0, 0, 0], mane), 'spiral-mane')
      const jaw = add(headGroup, [0, -4.2, 3.2], jawGrid)
      return {
        hips: hGrid,
        head: headGroup,
        jaw,
        frontGrip: [0, -19, 7],
        mouth: [0, -5, 13],
        guard: [0, 34, 34],
        front: [add(hGrid, [6, 0, 9.5], leg(false)), add(hGrid, [-6, 0, 9.5], leg(false))],
        rear: [add(hGrid, [6.4, 0, -10.5], leg(true)), add(hGrid, [-6.4, 0, -10.5], leg(true))],
        tail: add(hGrid, [0, 3.5, -14.5], tail),
      }
    },
    { grid: sunBall, anchor: [0, 38, 30], travel: 0.66 },
    { propScale: 2 }
  )
}
export const createCaturamonVoxelRig = () => createPatamonBeastRig(caturamon)
export const createHippoGryphonmonVoxelRig = () => createPatamonBeastRig(hippogryphon)
export const createChirinmonVoxelRig = () => createPatamonBeastRig(chirinmon)
export const createMitamamonVoxelRig = () => createPatamonBeastRig(mitamamon)
