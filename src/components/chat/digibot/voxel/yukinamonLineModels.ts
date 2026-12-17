import { createVoxelBipedProjectile } from './voxelBipedProjectile'
import { createVoxelBipedRig } from './voxelBipedRig'
import { VoxelGrid } from './voxelBuilder'
import { ellipsoid, named, voxelLine } from './voxelSculpt'
import { createVoxelWolfRig } from './voxelWolfRig'

// Linha de gelo da Renamon (Digimon Alysion), grade fina (voxel 0,038):
// Tenkomon raposa branca de juba/cauda em nuvem, Sekkamon de manto azul
// com floco de neve e arco de gelo, Yukinamon espírito de gelo de manto
// lilás e chamas azuis (arte oficial da linha/card game ST-26).
const size = 0.038
const sides = [1, -1] as const
const white = '#F7F8FE'
const snow = '#E9EDFB'
const lavender = '#C9C2EE'
const lavenderDeep = '#9A8FD8'
const ice = '#AEE6F5'
const iceDeep = '#5FB6DC'
const red = '#D93A4E'
const dark = '#2A2438'

function iceShard(scale = 1) {
  const g = new VoxelGrid()
  for (let s = 0; s <= 8; s++) {
    const r = (2.6 - Math.abs(s - 3) * 0.42) * scale
    ellipsoid(g, [0, (s - 3) * scale, 0], [Math.max(0.6, r), scale, Math.max(0.6, r)], s > 5 ? white : ice)
  }
  g.set(0, 7 * scale, 0, white)
  return g
}

export function createTenkomonVoxelRig() {
  // Corpo quadrúpede branco/lavanda, juba enorme em nuvem, caudas
  // enroladas subindo atrás, olhos vermelhos, fitas roxas nos tornozelos
  // e pintinhas de estrela nos quartos traseiros.
  const body = new VoxelGrid()
  ellipsoid(body, [0, 0, -2], [9, 8, 15], snow)
  ellipsoid(body, [0, 3, 2], [8.5, 7, 12], white)
  ellipsoid(body, [0, 1, -13], [9.5, 8.5, 8], lavender)
  for (const side of sides) {
    ellipsoid(body, [side * 7.5, 0, -12], [4, 7, 7], lavenderDeep)
    for (let i = 0; i < 7; i++) {
      body.set(side * (8.5 + (i % 2)), 5 - i * 1.7, -9 - i * 1.4, white)
    }
    for (let i = 0; i < 4; i++) {
      voxelLine(body, [side * 8, 6 - i * 3.4, 4], [side * 11.5, 4.4 - i * 3.4, 2], snow, 1.1)
    }
  }
  // Juba em nuvem ao redor do pescoço/cabeça.
  const mane = new VoxelGrid()
  ellipsoid(mane, [0, 3, 6], [12, 11, 7], white)
  ellipsoid(mane, [0, 8, 4], [10, 8, 6], snow)
  ellipsoid(mane, [0, -4, 11], [10, 8, 6], lavender)
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2
    voxelLine(mane, [Math.sin(a) * 9, 4 + Math.cos(a) * 9, 9],
      [Math.sin(a) * 15, 4 + Math.cos(a) * 14.5, 6.5], i % 2 ? snow : white, 1.7)
  }
  const head = new VoxelGrid()
  ellipsoid(head, [0, 3, 0], [7, 6.5, 7], white)
  ellipsoid(head, [0, 0.5, 6], [4.6, 3.4, 6], snow)
  ellipsoid(head, [0, -1.2, 9.5], [3, 2.2, 3.4], white)
  head.set(0, 0.4, 12.6, dark)
  for (const side of sides) {
    ellipsoid(head, [side * 4.6, 4.2, 5.2], [1.5, 2.2, 1.4], red)
    head.set(side * 5, 4.8, 6.4, white)
    voxelLine(head, [side * 2.6, 7, 5], [side * 5.4, 6.4, 3.6], lavenderDeep, 0.8)
    // Orelhas pontudas com interior lavanda.
    for (let s = 0; s <= 10; s++) {
      const t = s / 10
      const r = 3 * (1 - t * 0.8)
      ellipsoid(head, [side * (4.5 + 2.4 * t), 8 + 10 * t, -1.5], [r, r * 1.2, r * 0.7], t > 0.8 ? lavender : white)
      if (t > 0.15 && t < 0.7) ellipsoid(head, [side * (4.5 + 2.4 * t), 8 + 10 * t, -1.5 + r * 0.7], [r * 0.5, r * 0.75, 0.7], lavenderDeep)
    }
    for (let i = 0; i < 3; i++) {
      voxelLine(head, [side * 6, 1 - i * 2.4, 3], [side * 10.5, -0.6 - i * 2.4, 1.5], snow, 1.1)
    }
  }
  const jaw = new VoxelGrid()
  ellipsoid(jaw, [0, 0, 5], [3.4, 1.6, 5], snow)
  const leg = (front: boolean) => {
    const g = new VoxelGrid()
    ellipsoid(g, [0, -7, 0], [3.6, 8, 4], front ? white : lavender)
    ellipsoid(g, [0, -14, 0.6], [2.8, 6, 3.2], snow)
    // Fita roxa no tornozelo com pontas.
    g.box(-3.4, -18.6, -3.4, 3.4, -16.8, 3.4, lavenderDeep)
    voxelLine(g, [2.8, -17.6, -2], [5.2, -21, -3.4], lavenderDeep, 0.9)
    voxelLine(g, [-2.8, -17.6, -2], [-5.2, -20.4, -3.4], lavender, 0.9)
    ellipsoid(g, [0, -20.6, 2.4], [3.4, 2.2, 5], white)
    for (const dx of [-2.2, 0, 2.2]) g.set(dx, -21.4, 7.2, dark)
    return g
  }
  // Caudas em nuvem enroladas subindo e curvando sobre o corpo.
  const tail = new VoxelGrid()
  const curls = [
    [-13, 26, -16], [-7, 33, -19], [0, 36, -20], [7, 33, -19], [13, 26, -16],
    [-17, 16, -12], [17, 16, -12],
  ] as const
  for (const [tx, ty, tz] of curls) {
    for (let s = 0; s <= 20; s++) {
      const t = s / 20
      const cx = tx * Math.sin(t * Math.PI * 0.62)
      const cy = ty * t
      const cz = tz * t - 4 * Math.sin(t * Math.PI)
      const r = 3.2 + 4.6 * Math.sin(Math.PI * Math.min(1, 0.15 + t * 0.9)) - 2.2 * t * t
      ellipsoid(tail, [cx, cy, cz], [r, r * 1.05, r * 0.82], t > 0.75 ? white : t > 0.45 ? snow : lavender)
    }
    voxelLine(tail, [tx * 0.82, ty * 0.92, tz], [tx * 0.66, ty + 4.5, tz + 2], white, 1.3)
  }
  return createVoxelWolfRig(0.028, ['#F2FBFF', '#AEE6F5', '#5FB6DC'], (root, add) => {
    const hips = add(root, [0, 23.5, -2], body)
    named(add(hips, [0, 2, 6], mane), 'cloud-mane')
    const face = add(hips, [0, 10, 19], head)
    const foot = (side: number, front: boolean) =>
      add(hips, [side * 6.4, -1, front ? 9 : -13], leg(front))
    return {
      hips, head: face,
      jaw: add(face, [0, -3.4, 2], jaw),
      front: [foot(1, true), foot(-1, true)],
      rear: [foot(1, false), foot(-1, false)],
      tail: named(add(hips, [0, 2, -15], tail), 'cloud-tails'),
      mouth: [0, -1, 13], guard: [0, 12, 24], frontGrip: [0, -20, 12],
    }
  }, { grid: iceShard(1.5), anchor: [0, 10, 30], travel: 0.8 }, { propScale: 2.7 })
}

function snowflake(g: VoxelGrid, cx: number, cy: number, z: number, r: number, color: string) {
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2
    voxelLine(g, [cx, cy, z], [cx + Math.sin(a) * r, cy + Math.cos(a) * r, z], color, 0.85)
    const mx = cx + Math.sin(a) * r * 0.62
    const my = cy + Math.cos(a) * r * 0.62
    voxelLine(g, [mx, my, z], [mx + Math.sin(a + 0.8) * r * 0.34, my + Math.cos(a + 0.8) * r * 0.34, z], color, 0.7)
    voxelLine(g, [mx, my, z], [mx + Math.sin(a - 0.8) * r * 0.34, my + Math.cos(a - 0.8) * r * 0.34, z], color, 0.7)
  }
  g.set(cx, cy, z, color)
}

export function createSekkamonVoxelRig() {
  // Bípede raposa lavanda de manto azul-marinho com floco de neve,
  // faixa vermelha, gola de pelo branco, calça preta, pés peludos
  // enormes, cristais de gelo numa mão e arco de gelo na outra.
  const fur = '#B9B0E8'
  const furLight = '#D8D2F7'
  const coat = '#2C3E7E'
  const coatDeep = '#1E2C5E'
  const torso = new VoxelGrid()
  // Kimono longo com caimento: ombros marcados, cintura mais estreita e
  // saia evasê com dobras verticais, aberta na frente sobre a roupa interna.
  for (let y = -17; y <= 12; y += 1.6) {
    const t = (12 - y) / 29
    const waist = 1 - 0.16 * Math.exp(-((y - 2) ** 2) / 18)
    ellipsoid(torso, [0, y, -2 - t * 1.6], [(8.2 + t * t * 5.6) * waist, 2.2, 5.6 + t * 2.2],
      y % 3.2 < 1.6 ? coat : coatDeep)
  }
  // Dobras da saia (sombras verticais que abrem para a barra).
  for (const fx of [-9.5, -6.5, 6.5, 9.5]) {
    voxelLine(torso, [fx * 0.62, 0, 3.4], [fx, -16.5, 2.2], coatDeep, 1.05)
    voxelLine(torso, [fx * 0.62 + Math.sign(fx) * 1.6, -2, 3.8], [fx + Math.sign(fx) * 1.8, -16.5, 2.6], '#3A529E', 0.8)
  }
  // Roupa interna branca aparecendo no cruzamento em V e na abertura.
  for (let y = -13; y <= 11; y++) {
    const half = y > 1 ? 1.1 + (11 - y) * 0.3 : 2.5 - (1 - y) * 0.04
    for (let x = -half; x <= half; x += 0.9) {
      torso.set(x, y, 5.4 - Math.abs(x) * 0.22, y % 4 === 0 ? snow : white)
    }
  }
  // Gola cruzada do kimono: lapelas diagonais com faixa vermelha larga
  // (com pontinhos brancos, como os caracteres da faixa oficial).
  for (const side of sides) {
    voxelLine(torso, [side * 1.4, 12.5, 5.6], [side * 6.8, 1, 5.2], coatDeep, 2.1)
    voxelLine(torso, [side * 2.2, 12.5, 6.1], [side * 7.4, 0.6, 5.7], red, 1.55)
    // Faixa vermelha descendo da cintura até a barra, acompanhando a abertura.
    for (let y = -16.5; y <= 1; y += 0.9) {
      const t = (1 - y) / 17.5
      torso.set(side * (6.9 + t * 2.6), y, 5.1 - t * 1.1, red)
      torso.set(side * (7.9 + t * 2.6), y, 4.5 - t * 1.1, red)
      if (Math.round(y) % 4 === 0) torso.set(side * (7.4 + t * 2.6), y, 5.5 - t * 1.1, white)
    }
  }
  // Cinto/faixa na cintura sob o cruzamento.
  for (let x = -7.6; x <= 7.6; x += 0.9) {
    torso.set(x, 0.4, 5.7 - Math.abs(x) * 0.3, coatDeep)
    torso.set(x, -0.7, 5.8 - Math.abs(x) * 0.3, red)
  }
  // Barra: bainha ondulada com filete vermelho e pontas laterais mais longas.
  for (let x = -13; x <= 13; x += 1.1) {
    const drop = 1.6 + Math.abs(x) * 0.22 + (Math.round(x) % 3 === 0 ? 1.1 : 0)
    voxelLine(torso, [x, -16.8, 1.6 - Math.abs(x) * 0.16], [x * 1.04, -16.8 - drop, 0.6 - Math.abs(x) * 0.16], coat, 1.35)
    torso.set(x * 1.04, -16.8 - drop, 1.3 - Math.abs(x) * 0.16, red)
  }
  // Floco de neve grande e nítido na saia (lado esquerdo) + pequeno no peito.
  snowflake(torso, -8.7, -9.5, 6.3, 4.2, white)
  snowflake(torso, 5.2, 7.5, 6.3, 2.1, ice)
  // Gola/manto de pelo branco nos ombros.
  ellipsoid(torso, [0, 13, 0], [10.5, 5, 7.5], white)
  ellipsoid(torso, [0, 15.5, 2], [8.5, 4, 6], snow)
  for (let x = -9; x <= 9; x += 3) voxelLine(torso, [x, 11, 5], [x * 1.12, 6.5, 6], snow, 1.2)
  const head = new VoxelGrid()
  ellipsoid(head, [0, 3, 0], [6.4, 6, 6.4], fur)
  ellipsoid(head, [0, 6, 1], [5.4, 3.6, 5.4], furLight)
  ellipsoid(head, [0, 0, 5.6], [3.8, 2.8, 5], furLight)
  ellipsoid(head, [0, -1.4, 8.6], [2.4, 1.8, 2.8], white)
  head.set(0, -0.4, 11.2, dark)
  for (const side of sides) {
    ellipsoid(head, [side * 4.4, 4.6, 4.6], [0.95, 1.5, 1.1], red)
    head.set(side * 4.6, 4.7, 5.9, white)
    voxelLine(head, [side * 2.4, 6.6, 4.6], [side * 5, 6, 3.4], coatDeep, 0.8)
    for (let s = 0; s <= 11; s++) {
      const t = s / 11
      const r = 2.7 * (1 - t * 0.8)
      ellipsoid(head, [side * (4 + 2 * t), 7.5 + 11 * t, -1.4], [r, r * 1.2, r * 0.7], t > 0.8 ? white : fur)
      if (t > 0.15 && t < 0.7) ellipsoid(head, [side * (4 + 2 * t), 7.5 + 11 * t, -1.4 + r * 0.7], [r * 0.5, r * 0.75, 0.7], ice)
    }
    for (let i = 0; i < 3; i++) {
      voxelLine(head, [side * 5.4, 0.5 - i * 2.2, 2.6], [side * 9.4, -1 - i * 2.2, 1.2], furLight, 1.05)
    }
  }
  const jaw = new VoxelGrid()
  ellipsoid(jaw, [0, 0, 4.4], [2.9, 1.4, 4.4], white)
  const arm = (side: number) => {
    const g = new VoxelGrid()
    // Manga larga de kimono: sino que abre para o punho e pano pendurado
    // abaixo do braço, com forro claro e faixa vermelha no punho.
    for (let s = 0; s <= 9; s++) {
      const t = s / 9
      ellipsoid(g, [side * 2.6 * t, -8.4 * t, 1.6 * t],
        [4.2 + t * t * 3.2, 3.6, 4.2 + t * t * 2.4], s % 3 === 0 ? coatDeep : coat)
    }
    for (let s = 0; s <= 7; s++) {
      const t = s / 7
      ellipsoid(g, [side * (1.6 + 1.6 * t), -6.5 - 8.5 * t, -0.6],
        [5.4 - t * 1.2, 3.2, 4.6 - t], t > 0.72 ? coatDeep : coat)
      if (t > 0.55) ellipsoid(g, [side * (1.6 + 1.6 * t), -6.5 - 8.5 * t, 3.2],
        [4.4 - t, 2.6, 1.1], snow)
    }
    voxelLine(g, [side * 3.2, -14.6, 3.4], [side * 3.4, -17.6, 2.4], red, 1.25)
    g.box(side * 2.6 - 5.8, -10.8, -4.6, side * 2.6 + 5.8, -8.9, 6.4, red)
    g.box(side * 2.6 - 5.8, -11.6, -4.2, side * 2.6 + 5.8, -10.9, 6, coatDeep)
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2
      g.set(side * 6.4, -4 + Math.cos(a) * 2.6, 2.6 + Math.sin(a) * 2.6, ice)
    }
    g.set(side * 6.4, -4, 2.6, white)
    // Mão peluda com garras.
    ellipsoid(g, [side * 2.6, -12.4, 2.2], [3.4, 3, 3.6], fur)
    for (const dx of [-2, 0, 2]) {
      voxelLine(g, [side * 2.6 + dx, -14.6, 4.4], [side * 2.6 + dx * 1.15, -17, 6.2], dark, 0.85)
    }
    return g
  }
  const leg = (side: number) => {
    const g = new VoxelGrid()
    ellipsoid(g, [0, -6, 0], [4.4, 7, 4.6], '#23202E')
    ellipsoid(g, [0, -13, 0.4], [4.8, 5.4, 5], fur)
    for (let x = -4; x <= 4; x += 2) voxelLine(g, [x, -10, 3.6], [x * 1.1, -15.5, 4.6], furLight, 1)
    ellipsoid(g, [0, -17.6, 3.6], [5.6, 2.8, 7.6], furLight)
    for (const dx of [-3.4, 0, 3.4]) {
      voxelLine(g, [dx, -18.4, 10], [dx * 1.12, -19.8, 13.6], dark, 1.05)
    }
    return g
  }
  // Arco de gelo curvo segurado na mão esquerda.
  const bow = new VoxelGrid()
  for (let s = 0; s <= 26; s++) {
    const t = s / 26
    const a = -1.15 + t * 2.3
    const x = Math.sin(a) * 7.5
    const y = Math.cos(a) * 17
    ellipsoid(bow, [x, y, 0], [1.25, 1.7, 1.25], s % 4 === 0 ? white : iceDeep)
    if (s % 5 === 2) bow.set(x + 1.6, y, 0, ice)
  }
  voxelLine(bow, [Math.sin(-1.15) * 7.5, Math.cos(-1.15) * 17, 0],
    [Math.sin(1.15) * 7.5, Math.cos(1.15) * 17, 0], white, 0.55)
  const tail = new VoxelGrid()
  for (let s = 0; s <= 16; s++) {
    const t = s / 16
    const r = 3.4 + 3.6 * Math.sin(Math.PI * Math.min(1, 0.15 + t * 0.9))
    ellipsoid(tail, [6 * Math.sin(t * Math.PI * 0.8), 13 * t, -6 * Math.sin(t * Math.PI * 0.7)],
      [r, r, r * 0.85], t > 0.7 ? white : fur)
  }
  return createVoxelBipedRig((body, add) => {
    const t = add(body, [0, 22.1, 0], torso)
    const h = add(t, [0, 17, 2], head)
    const arms: [ReturnType<typeof add>, ReturnType<typeof add>] = [
      add(t, [10.5, 10, 2], arm(1)), add(t, [-10.5, 10, 2], arm(-1)),
    ]
    named(add(arms[0], [2.6, -13, 4], iceShard(1.15)), 'ice-crystals')
    named(add(arms[1], [-4.5, -11, 5], bow), 'ice-bow')
    return {
      torso: t, head: h,
      jaw: add(h, [0, -3.2, 1.6], jaw),
      arms,
      legs: [add(body, [6.2, 21.5, 0.6], leg(1)), add(body, [-6.2, 21.5, 0.6], leg(-1))],
      tail: named(add(t, [0, -8, -6], tail), 'bushy-tail'),
    }
  }, {
    voxelSize: 0.033, propScale: 2.3,
    mouth: [0, 0, 12], chest: [0, 26, 10], grip: [15, 8, 8],
    special: createVoxelBipedProjectile({
      grid: iceShard(1.7), size, colors: ['#F2FBFF', '#AEE6F5', '#5FB6DC'],
      joint: 'torso', origins: [[0.42, 0.32, 0.5], [-0.42, 0.32, 0.5], [0, 0.55, 0.55]],
      range: 0.95, spin: 6,
    }),
  })
}

export function createYukinamonVoxelRig() {
  // Espírito de gelo esguio: corpo ciano pálido, aura de raposa flamejante
  // azul pairando sobre ela, manto lilás amplo, pernas longas e lâmina.
  const bodyIce = '#CDEFF8'
  const bodyShade = '#93D4EA'
  const mantle = '#B79AE0'
  const mantleDeep = '#8E6FC4'
  const torso = new VoxelGrid()
  ellipsoid(torso, [0, 6, 0], [6.4, 8, 5.4], bodyIce)
  ellipsoid(torso, [0, -3, 0.4], [5.2, 7, 4.6], bodyShade)
  ellipsoid(torso, [0, 9, 2.6], [5, 5.4, 3.4], white)
  // Manto lilás amplo atrás e nas laterais, bainha ondulada.
  for (let y = -18; y <= 11; y += 2) {
    const t = (11 - y) / 29
    ellipsoid(torso, [0, y, -4.6 - t * 2.4], [7 + t * 7.5, 2.8, 3.4], y % 4 === 0 ? mantleDeep : mantle)
    for (const side of sides) {
      ellipsoid(torso, [side * (6.4 + t * 5.4), y, -1.6], [3, 2.8, 4.6], mantle)
    }
  }
  for (let x = -13; x <= 13; x += 3.2) {
    voxelLine(torso, [x, -17, -6.4], [x * 1.06, -22.5 - (Math.abs(x) % 2) * 2, -7.4], mantleDeep, 1.5)
  }
  snowflake(torso, 0, 2, 5.6, 3.4, iceDeep)
  const head = new VoxelGrid()
  ellipsoid(head, [0, 3, 0], [5.6, 5.6, 5.8], bodyIce)
  ellipsoid(head, [0, 0.4, 4.8], [3.4, 2.6, 4.4], white)
  ellipsoid(head, [0, -1.6, 7.4], [2, 1.6, 2.4], bodyIce)
  head.set(0, -0.7, 9.6, dark)
  for (const side of sides) {
    ellipsoid(head, [side * 3.7, 3.8, 4.2], [1.15, 1.9, 1.2], iceDeep)
    head.set(side * 4.1, 4.5, 5.2, white)
    voxelLine(head, [side * 2.1, 6.2, 4], [side * 4.4, 5.6, 3], mantleDeep, 0.75)
    for (let s = 0; s <= 10; s++) {
      const t = s / 10
      const r = 2.4 * (1 - t * 0.8)
      ellipsoid(head, [side * (3.6 + 1.8 * t), 7 + 10 * t, -1.2], [r, r * 1.2, r * 0.7], t > 0.8 ? ice : bodyIce)
      if (t > 0.15 && t < 0.7) ellipsoid(head, [side * (3.6 + 1.8 * t), 7 + 10 * t, -1.2 + r * 0.7], [r * 0.5, r * 0.75, 0.7], mantle)
    }
  }
  const jaw = new VoxelGrid()
  ellipsoid(jaw, [0, 0, 3.8], [2.5, 1.2, 3.8], white)
  // Aura de raposa flamejante azul pairando sobre ela (não é cabelo):
  // cabeça de raposa de perfil à esquerda, arco de chamas onduladas e
  // arredondadas por cima (sem espinhos/pontas espetadas) e cauda coesa
  // descendo à direita, separado do corpo.
  const aura = new VoxelGrid()
  const flame = (pts: readonly (readonly [number, number, number])[], r0: number) => {
    for (let s = 0; s < pts.length - 1; s++) {
      const [ax, ay, az] = pts[s]
      const [bx, by, bz] = pts[s + 1]
      for (let i = 0; i <= 9; i++) {
        const t = (s + i / 9) / (pts.length - 1)
        // Raio quase constante e pontas arredondadas: chama ondulada,
        // sem afunilar em espinho.
        const r = Math.max(1.7, r0 * (1 - t * 0.38) * (0.88 + 0.24 * Math.sin(Math.PI * Math.min(1, t * 1.1))))
        ellipsoid(aura, [ax + (bx - ax) * (i / 9), ay + (by - ay) * (i / 9), az + (bz - az) * (i / 9)],
          [r, r * 1.04, r * 0.62], t > 0.82 ? white : t > 0.42 ? ice : bodyShade)
      }
    }
    const [lx, ly, lz] = pts[pts.length - 1]
    ellipsoid(aura, [lx, ly, lz], [r0 * 0.62, r0 * 0.66, r0 * 0.4], white)
  }
  // Corpo da aura: arco suave de chamas enrolado sobre a cabeça dela.
  flame([[-13, 17, 0], [-15, 26, -1], [-9, 34, -2], [1, 38, -2], [11, 35, -2], [17, 28, -1], [15, 20, 0], [18, 15.5, 0]], 4.7)
  flame([[-8, 24, 1.5], [-4, 31, 1], [4, 33, 0.5], [12, 29, 0], [13, 22, 1]], 3.6)
  // Cauda flamejante coesa: feixe ondulado descendo e enrolando à direita.
  flame([[16, 24, -1], [20, 17, 0], [20, 10, 1], [21.5, 4.5, 1], [19.5, 0, 1]], 4.6)
  flame([[14, 21, 1], [17.5, 14, 2], [17.5, 7, 2], [18.5, 2, 2]], 3.4)
  flame([[18, 22, -2], [22, 15, -1], [22, 8, 0], [20.5, 2.5, 0]], 3.2)
  // Cabeça da raposa de perfil, focinho apontando para baixo-esquerda.
  // Rosto maior e mais legível: crânio arredondado, bochecha cheia,
  // focinho afunilando suave até o nariz, sem pontas espetadas.
  ellipsoid(aura, [-14, 19.5, 1.5], [7, 6.2, 3.6], ice)
  ellipsoid(aura, [-16, 23, 1.5], [5.6, 4.8, 3.3], white)
  ellipsoid(aura, [-13, 15.8, 2.2], [5.4, 4.2, 3.2], white)
  for (let s = 0; s <= 10; s++) {
    const t = s / 10
    const r = 4.1 * (1 - t * 0.72)
    ellipsoid(aura, [-18 - 9.5 * t, 17.8 - 6 * t, 1.9], [r * 1.28, r * 0.82, r * 0.62],
      t > 0.72 ? white : ice)
  }
  // Nariz arredondado e linha da boca/mandíbula fechando o focinho.
  ellipsoid(aura, [-27.8, 11.6, 3.4], [1.7, 1.3, 1.2], iceDeep)
  voxelLine(aura, [-26.6, 10.2, 4.6], [-20.5, 13.2, 5], iceDeep, 0.8)
  // Orelhas triangulares de pontas arredondadas, interior azul profundo.
  for (const [ex, tilt] of [[-18.5, -2.6], [-11.8, 2]] as const) {
    for (let s = 0; s <= 10; s++) {
      const t = s / 10
      const r = 3.3 * (1 - t * 0.62)
      ellipsoid(aura, [ex + tilt * t, 24 + 11.5 * t, 2.2], [r, r * 1.3, r * 0.55],
        t > 0.82 ? white : bodyShade)
      if (t > 0.16 && t < 0.66) {
        ellipsoid(aura, [ex + tilt * t, 24 + 11.5 * t, 4], [r * 0.48, r * 0.78, 0.65], iceDeep)
      }
    }
    ellipsoid(aura, [ex + tilt, 35.8, 2.2], [1.35, 1.6, 0.8], white)
  }
  // Olho sereno fechado em arco, sobrancelha suave e marca na testa.
  voxelLine(aura, [-21.2, 20.2, 6.1], [-19.4, 19.2, 6.3], iceDeep, 1.1)
  voxelLine(aura, [-19.4, 19.2, 6.3], [-16.8, 19.8, 6.2], iceDeep, 1.1)
  voxelLine(aura, [-21, 22.6, 5.9], [-16.8, 22.2, 6], bodyShade, 0.85)
  ellipsoid(aura, [-17.6, 25.4, 5.7], [1.15, 1.7, 0.8], iceDeep)
  // Bochecha cheia e tufo suave (elipsoides, sem linhas espetadas).
  ellipsoid(aura, [-15.8, 14.8, 3.2], [3.9, 2.4, 1.5], white)
  ellipsoid(aura, [-18.8, 13.4, 3.2], [2.7, 1.8, 1.3], ice)
  const arm = (side: number) => {
    const g = new VoxelGrid()
    voxelLine(g, [0, 0, 0], [side * 2.6, -9, 1.6], bodyShade, 2.5)
    voxelLine(g, [side * 2.6, -9, 1.6], [side * 3.4, -16.5, 3.2], bodyIce, 2.1)
    // Manga lilás larga.
    for (let s = 0; s <= 5; s++) {
      const t = s / 5
      ellipsoid(g, [side * (1 + 2 * t), -3 - 6 * t, 0.8 + t], [4 + t * 2, 3, 4 + t * 1.4], s % 2 ? mantle : mantleDeep)
    }
    ellipsoid(g, [side * 3.6, -18.4, 3.6], [2.6, 2.6, 3], white)
    for (const dx of [-1.7, 0, 1.7]) {
      voxelLine(g, [side * 3.6 + dx, -20.2, 5.2], [side * 3.6 + dx * 1.15, -22.6, 6.8], iceDeep, 0.8)
    }
    return g
  }
  const leg = (side: number) => {
    const g = new VoxelGrid()
    voxelLine(g, [0, 0, 0], [side * 0.8, -11, 0.8], bodyShade, 2.9)
    voxelLine(g, [side * 0.8, -11, 0.8], [side * 1.2, -20.5, 1.8], bodyIce, 2.3)
    ellipsoid(g, [side * 1.3, -22.4, 4], [2.9, 1.9, 5.6], white)
    for (const dx of [-1.9, 0, 1.9]) {
      voxelLine(g, [side * 1.3 + dx, -23.2, 8.8], [side * 1.3 + dx * 1.12, -24.2, 11.6], iceDeep, 0.9)
    }
    return g
  }
  // Lâmina/cajado de gelo longo e curvo.
  const blade = new VoxelGrid()
  for (let s = 0; s <= 30; s++) {
    const t = s / 30
    const x = 5.5 * Math.sin(t * Math.PI * 0.85)
    const r = 1.5 - t * 0.75
    ellipsoid(blade, [x, -14 + 34 * t, 0], [r, 2, r], s % 5 === 0 ? white : iceDeep)
    if (s % 6 === 3) blade.set(x + 2.2, -14 + 34 * t, 0, ice)
  }
  blade.set(2.6, 22.5, 0, white)
  const tail = new VoxelGrid()
  for (let s = 0; s <= 18; s++) {
    const t = s / 18
    const r = 3 + 3.8 * Math.sin(Math.PI * Math.min(1, 0.16 + t * 0.9)) - 2 * t * t
    ellipsoid(tail, [8 * Math.sin(t * Math.PI * 0.9), 16 * t, -7 * Math.sin(t * Math.PI * 0.66)],
      [r, r * 1.05, r * 0.82], t > 0.7 ? white : ice)
  }
  return createVoxelBipedRig((body, add) => {
    const t = add(body, [0, 27.5, 0], torso)
    const h = add(t, [0, 15, 2], head)
    named(add(t, [1, 13, -6.5], aura), 'fox-flame-aura')
    const arms: [ReturnType<typeof add>, ReturnType<typeof add>] = [
      add(t, [7.6, 9, 1.6], arm(1)), add(t, [-7.6, 9, 1.6], arm(-1)),
    ]
    named(add(arms[1], [-5.5, -17, 5], blade), 'ice-blade')
    return {
      torso: t, head: h,
      jaw: add(h, [0, -3, 1.4], jaw),
      arms,
      legs: [add(body, [4.6, 27.1, 0.4], leg(1)), add(body, [-4.6, 27.1, 0.4], leg(-1))],
      tail: named(add(t, [0, -6, -5], tail), 'ice-flame-tail'),
    }
  }, {
    voxelSize: 0.023, propScale: 3.3,
    mouth: [0, 0, 10.4], chest: [0, 29, 9], grip: [12, 7, 7],
    special: createVoxelBipedProjectile({
      grid: iceShard(2), size, colors: ['#F2FBFF', '#AEE6F5', '#5FB6DC'],
      joint: 'torso', origins: [[0, 0.62, 0.55], [0.4, 0.4, 0.5], [-0.4, 0.4, 0.5]],
      range: 1, spin: 7,
    }),
  })
}
