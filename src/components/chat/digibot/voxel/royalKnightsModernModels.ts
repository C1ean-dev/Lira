import { createVoxelBipedProjectile } from './voxelBipedProjectile'
import { createVoxelBipedRig } from './voxelBipedRig'
import { VoxelGrid } from './voxelBuilder'
import { ellipsoid, named, voxelLine } from './voxelSculpt'
import { createVoxelWolfRig } from './voxelWolfRig'

export function createDorumonVoxelRig() {
  // Grade fina (voxel 0,038): fera roxa de cauda enorme curvada para
  // cima com ponta branca, gema vermelha triangular em moldura de metal
  // na testa, orelhas longas pontudas de ponta preta e interior dourado,
  // focinho/barriga/patas brancos, asinhas de morcego pretas nas costas
  // e garras pretas (Reference Book/carta BT7-056/anime).
  const size = 0.038
  const purple = '#8B6FC7'
  const light = '#A68BD8'
  const pale = '#C4B2E8'
  const shade = '#6E4FA8'
  const deep = '#553A86'
  const white = '#F4F6FC'
  const cream = '#E3E8F5'
  const black = '#1C1A26'
  const claw = '#2E2C3A'
  const gold = '#E8A812'
  const amber = '#F5B81E'
  const red = '#E83A1E'
  const redLight = '#FF7A4D'
  const metal = '#5A6070'
  const metalLight = '#9AA2B5'

  const torsoGrid = new VoxelGrid()
  ellipsoid(torsoGrid, [0, 2, -1], [10, 8.5, 8], purple)
  ellipsoid(torsoGrid, [0, 10, 0], [9, 8, 7.5], purple)
  ellipsoid(torsoGrid, [0, 13, 1], [7.5, 5, 6.5], light)
  // Barriga e peito brancos com borda serrilhada de pelo.
  ellipsoid(torsoGrid, [0, 3, 4.5], [7, 8, 4.5], white)
  ellipsoid(torsoGrid, [0, 11, 4], [6, 5.5, 4], white)
  for (let x = -6; x <= 6; x += 2) {
    torsoGrid.set(x, 15.5 - Math.abs(x) * 0.4, 6.5, white)
    torsoGrid.set(x, -4.5 + Math.abs(x) * 0.3, 6, cream)
  }
  // Sombreamento lavanda nas laterais/costas e tufos espetados.
  for (const side of [-1, 1]) {
    ellipsoid(torsoGrid, [side * 8.5, 6, -3], [3, 7, 5], shade)
    for (let i = 0; i < 4; i++) {
      voxelLine(torsoGrid, [side * 9, 12 - i * 4, -2], [side * 12, 10.5 - i * 4, -3], shade, 0.8)
    }
  }

  const headGrid = new VoxelGrid()
  ellipsoid(headGrid, [0, 4, 0], [10.5, 8.5, 9], purple)
  ellipsoid(headGrid, [0, 8, 1], [7.5, 4.5, 6.5], light)
  // Bochechas espetadas.
  for (const side of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      voxelLine(headGrid, [side * 8, 5 - i * 2.5, 1], [side * 12, 3.5 - i * 2.5, 0], i === 1 ? shade : purple, 1)
    }
  }
  // Focinho branco largo com narinas pretas e presinha.
  ellipsoid(headGrid, [0, 0.5, 8], [7, 4.2, 5.5], white)
  ellipsoid(headGrid, [0, 3.2, 8.5], [6, 2.6, 4.2], white)
  for (const side of [-1, 1]) {
    ellipsoid(headGrid, [side * 2.8, 2.4, 12.8], [1, 1, 0.8], black)
    headGrid.set(side * 4.5, -1.2, 9.5, white)
    headGrid.set(side * 4.5, -2.2, 9.5, white)
  }
  // Olhos âmbar grandes com pupila e brilho.
  for (const side of [-1, 1]) {
    ellipsoid(headGrid, [side * 7.4, 5.2, 6.8], [2.1, 3.2, 1.9], amber)
    ellipsoid(headGrid, [side * 8.2, 5.2, 8], [1, 2.2, 0.9], black)
    headGrid.set(side * 7.4, 6.8, 8.6, white)
    voxelLine(headGrid, [side * 4.5, 8.6, 6.5], [side * 7.5, 8, 5.5], deep, 0.7)
  }
  // Gema triangular vermelha em moldura de metal com parafusos.
  for (let row = 0; row <= 6; row++) {
    const half = 4.2 - row * 0.62
    const y = 8 + row
    const z = 7.6 - row * 0.55
    for (let x = -Math.round(half); x <= Math.round(half); x++) {
      const edge = Math.abs(x) >= half - 0.9 || row === 0
      headGrid.set(x, y, z, edge ? metal : red)
      if (!edge && x < 0) headGrid.set(x, y, z + 0.9, redLight)
    }
  }
  headGrid.set(-4, 8, 8.6, metalLight).set(4, 8, 8.6, metalLight).set(0, 14.5, 4.6, metal)
  // Orelhas longas pontudas: ponta preta, listras e interior dourado.
  for (const side of [-1, 1]) {
    for (let s = 0; s <= 14; s++) {
      const t = s / 14
      const cx = side * (6 + 5.5 * t)
      const cy = 9 + 13 * t
      const r = 3.4 * (1 - t * 0.82)
      const color = t > 0.78 ? black : s % 4 === 2 ? deep : purple
      ellipsoid(headGrid, [cx, cy, -1.5], [r, r * 1.15, r * 0.72], color)
      if (t > 0.12 && t < 0.72) {
        ellipsoid(headGrid, [cx - side * 0.4, cy, -1.5 + r * 0.72], [r * 0.55, r * 0.8, 0.7], gold)
      }
    }
  }
  const jawGrid = new VoxelGrid()
  ellipsoid(jawGrid, [0, 0, 4], [5, 1.8, 5], cream)
  ellipsoid(jawGrid, [0, 0.8, 6], [3.6, 1, 3.4], '#E88CA0')

  const arm = (side: number) => {
    const grid = new VoxelGrid()
    ellipsoid(grid, [0, -4, 0], [3.6, 5.5, 3.6], purple)
    ellipsoid(grid, [side * 1, -6, -1.5], [2.6, 4.5, 2.6], shade)
    // Pata branca com borda serrilhada e três garras pretas.
    ellipsoid(grid, [0, -10.5, 1], [3.8, 3.2, 4.2], white)
    for (let x = -3; x <= 3; x += 2) grid.set(x, -7.8, 3.4, white)
    for (const dx of [-2.4, 0, 2.4]) {
      voxelLine(grid, [dx, -12, 4], [dx * 1.15, -14.5, 6], claw, 0.95)
      grid.set(dx * 1.15, -15.5, 6.4, black)
    }
    return grid
  }
  const leg = (side: number) => {
    const grid = new VoxelGrid()
    ellipsoid(grid, [0, -5, -0.5], [5.2, 7, 5.5], purple)
    ellipsoid(grid, [side * 2, -7, -2.5], [3.4, 5.5, 3.4], shade)
    ellipsoid(grid, [0, -11, 1], [4, 4, 4.2], light)
    // Pé branco enorme com três garras pretas longas.
    ellipsoid(grid, [0, -11.5, 4], [5.6, 3, 7.5], white)
    for (let x = -4; x <= 4; x += 2) grid.set(x, -9.2, 5.5, white)
    for (const dx of [-3.4, 0, 3.4]) {
      voxelLine(grid, [dx, -12, 10], [dx * 1.12, -13.8, 14], claw, 1.15)
      grid.set(dx * 1.12, -14.2, 14.8, black)
    }
    return grid
  }
  // Asinhas de morcego pretas nas costas.
  const wing = (side: number) => {
    const grid = new VoxelGrid()
    for (let s = 0; s <= 11; s++) {
      const t = s / 11
      const top = 5.5 * Math.sin(t * Math.PI * 0.72)
      const chord = 6.5 * Math.sin(Math.PI * (0.15 + t * 0.72)) + (s % 3 === 0 ? -1.6 : 0)
      grid.box(side * s, top - chord, -s * 0.45, side * s, top, -s * 0.45, '#33313F')
      grid.set(side * s, top, -s * 0.45 + 0.9, black)
    }
    voxelLine(grid, [0, 0, 0], [side * 11, 4.6, -5], black, 0.8)
    return grid
  }
  // Cauda enorme curvada para cima, ponta branca serrilhada.
  const tailGrid = new VoxelGrid()
  for (let s = 0; s <= 30; s++) {
    const t = s / 30
    const cy = 27 * t
    const cz = -7 * Math.sin(t * Math.PI * 0.62) + 3.5 * t * t
    const r = 4.6 + 4.4 * Math.sin(Math.PI * Math.min(1, 0.12 + t * 0.95)) - 2.6 * t * t
    const color = t > 0.74 ? white : t > 0.66 && s % 2 === 0 ? pale : purple
    ellipsoid(tailGrid, [5.5 * Math.sin(t * Math.PI * 0.85), cy, cz], [r * 0.92, r, r * 0.8], color)
    if (t > 0.3 && t < 0.66) {
      ellipsoid(tailGrid, [5.5 * Math.sin(t * Math.PI * 0.85), cy, cz + r * 0.62], [r * 0.5, r * 0.72, r * 0.34], pale)
    }
  }

  return createVoxelBipedRig(
    (body, add) => {
      const torso = add(body, [0, 14.5, 0], torsoGrid)
      const head = add(torso, [0, 14, 4], headGrid)
      return {
        torso,
        head,
        jaw: add(head, [0, -2.6, 1.5], jawGrid),
        arms: [add(torso, [9.5, 9, 3], arm(1)), add(torso, [-9.5, 9, 3], arm(-1))],
        legs: [add(body, [7.5, 15.5, -0.5], leg(1)), add(body, [-7.5, 15.5, -0.5], leg(-1))],
        wings: [
          named(add(torso, [6.5, 13, -6], wing(1)), 'bat-wings'),
          add(torso, [-6.5, 13, -6], wing(-1)),
        ],
        tail: named(add(torso, [0, 2, -6.5], tailGrid), 'huge-tail'),
      }
    },
    {
      voxelSize: size,
      propScale: 2,
      mouth: [0, 27, 18],
      chest: [0, 24, 11],
      grip: [13, 13, 9],
      special: createVoxelBipedProjectile({
        // Metal Cannon: bola de ferro prateada disparada da boca.
        grid: (() => {
          const grid = new VoxelGrid()
          ellipsoid(grid, [0, 0, 0], [4.6, 4.6, 4.6], metalLight)
          ellipsoid(grid, [-1.6, 1.8, 3.2], [2, 1.6, 1.6], white)
          ellipsoid(grid, [2.2, -2.4, 2.6], [1.8, 1.5, 1.4], metal)
          return grid
        })(),
        size,
        colors: ['#F4F6FC', '#9AA2B5', '#5A6070'],
        joint: 'head',
        origins: [[0, 0.02, 0.62]],
        range: 0.95,
        spin: 7,
      }),
    }
  )
}

export function createAlphamonVoxelRig() {
  // Grade fina (voxel 0,038): cavaleiro negro/dourado fiel à referência
  // composta (Reference Book, Cyber Sleuth, carta DCG, New Century,
  // S.H.Figuarts Ouryuken, World X) — armadura negra metálica com
  // filetes dourados, ombreiras-escudo enormes, aerofólios negros nas
  // costas, manto azul rasgado com forro branco, gemas/olhos vermelhos,
  // Zero Unit nos braços, pulseiras douradas, garras douradas nos pés
  // e a lâmina gigante negra/dourada (Ouryuken/Gradalpha).
  const size = 0.038
  const black = '#202635'
  const armor = '#333D52'
  const steel = '#5A6884'
  const silver = '#8E99B0'
  const pale = '#C7CEDD'
  const gold = '#C9931B'
  const goldLight = '#F2C84B'
  const goldPale = '#FFE08A'
  const red = '#D81F36'
  const redLight = '#FF5A6E'
  const capeBlue = '#1E2A6E'
  const capeDeep = '#131C4C'
  const capeLight = '#34449C'
  const white = '#EDF0F7'
  const green = '#5FE8B0'

  // Torso: peitoral negro abaulado, cintura estreita, gemas vermelhas,
  // filetes dourados e saiote pontudo (tassets).
  const torsoGrid = new VoxelGrid()
  ellipsoid(torsoGrid, [0, 4, -0.5], [8, 7, 6], armor)
  ellipsoid(torsoGrid, [0, 11, 0], [9.5, 7, 6.5], black)
  ellipsoid(torsoGrid, [0, 13.5, 2.5], [8, 5.5, 5], steel)
  ellipsoid(torsoGrid, [0, 15, 4.5], [6, 3.5, 3.5], silver)
  ellipsoid(torsoGrid, [0, 6, 3.5], [5.5, 5, 3.5], steel)
  // Textura rachada do peito (linhas escuras sobre prata).
  for (const [x, y] of [[-4, 14], [-2, 12], [1, 15], [3, 12.5], [5, 14], [-5, 11], [0, 11], [4, 10]] as const) {
    voxelLine(torsoGrid, [x, y, 7.6], [x + 1.5, y - 2, 7.2], black, 0.55)
  }
  // Gema vermelha do peito em moldura dourada + gema do abdômen.
  ellipsoid(torsoGrid, [0, 9, 7], [2.2, 3, 1.6], gold)
  ellipsoid(torsoGrid, [0, 9, 8], [1.4, 2.2, 1.2], red)
  torsoGrid.set(0, 10, 9, redLight)
  for (let row = 0; row <= 3; row++) {
    const half = 2.4 - row * 0.7
    for (let x = -Math.round(half); x <= Math.round(half); x++) {
      torsoGrid.set(x, 1.5 + row, 6.4 - row * 0.3, row === 3 || Math.abs(x) >= half - 0.6 ? gold : red)
    }
  }
  // Filetes dourados do peitoral e da cintura.
  for (const side of [-1, 1]) {
    voxelLine(torsoGrid, [side * 8.5, 16, 3], [side * 4, 8, 6.5], goldLight, 0.8)
    voxelLine(torsoGrid, [side * 7, 2, 4], [side * 2.5, -1, 5.5], gold, 0.8)
    ellipsoid(torsoGrid, [side * 8, 5, -2], [3, 6, 4.5], black)
  }
  for (let x = -6; x <= 6; x++) torsoGrid.set(x, 17.6 - Math.abs(x) * 0.18, 5.2, goldLight)
  // Saiote pontudo: placas laterais e frontal com borda dourada.
  for (const side of [-1, 1]) {
    for (let s = 0; s <= 9; s++) {
      const t = s / 9
      const cx = side * (6.5 + 3.5 * t)
      const cy = 1 - 10 * t
      const r = 4.2 * (1 - t * 0.75)
      ellipsoid(torsoGrid, [cx, cy, 1.5], [r, r * 0.9, r * 0.62], armor)
      torsoGrid.set(cx + side * r * 0.7, cy, 3.2, goldLight)
    }
  }
  for (let s = 0; s <= 8; s++) {
    const t = s / 8
    const r = 3.6 * (1 - t * 0.8)
    ellipsoid(torsoGrid, [0, -1 - 8 * t, 5], [r, r * 0.9, r * 0.55], steel)
    torsoGrid.set(0, -1 - 8 * t, 5 + r * 0.55, gold)
  }

  // Cabeça: elmo negro com chifres/lâminas para trás, gema vermelha na
  // testa (interface DigiCore), olhos vermelhos e máscara pontuda.
  const headGrid = new VoxelGrid()
  ellipsoid(headGrid, [0, 4, -0.5], [6, 6.5, 6], armor)
  ellipsoid(headGrid, [0, 8, 0.5], [5, 4, 5], steel)
  ellipsoid(headGrid, [0, 2, 4], [4.5, 4, 4], black)
  // Focinho/máscara afunilando com filete dourado.
  for (let s = 0; s <= 6; s++) {
    const t = s / 6
    const r = 3.6 * (1 - t * 0.72)
    ellipsoid(headGrid, [0, 1.5 - 1.5 * t, 5 + 4.5 * t], [r, r * 0.8, r * 0.8], steel)
  }
  voxelLine(headGrid, [-3.5, 3.5, 7], [0, 0.5, 10], gold, 0.7)
  voxelLine(headGrid, [3.5, 3.5, 7], [0, 0.5, 10], gold, 0.7)
  headGrid.set(0, -0.5, 10.5, goldLight)
  // Olhos vermelhos inclinados sob sobrancelha dourada.
  for (const side of [-1, 1]) {
    ellipsoid(headGrid, [side * 3.6, 5.4, 5.6], [1.7, 1.1, 1.2], red)
    headGrid.set(side * 3.6, 5.8, 6.8, redLight)
    voxelLine(headGrid, [side * 1.6, 7.4, 6], [side * 5.4, 6.6, 4.6], goldLight, 0.75)
    // Bochecha espetada para trás.
    voxelLine(headGrid, [side * 5, 3, 2], [side * 8.5, 1.5, -2], black, 1.1)
    voxelLine(headGrid, [side * 5, 5.5, 1], [side * 8, 5, -3.5], steel, 0.9)
  }
  // Gema triangular vermelha da testa em moldura dourada.
  for (let row = 0; row <= 4; row++) {
    const half = 2.6 - row * 0.58
    for (let x = -Math.round(half); x <= Math.round(half); x++) {
      const edge = Math.abs(x) >= half - 0.7 || row === 0
      headGrid.set(x, 8.2 + row, 5.6 - row * 0.5, edge ? gold : red)
    }
  }
  headGrid.set(0, 10, 5.4, redLight)
  // Chifres-lâmina longos varrendo para trás e para cima.
  for (const side of [-1, 1]) {
    for (let s = 0; s <= 16; s++) {
      const t = s / 16
      const cx = side * (3.5 + 4.5 * t)
      const cy = 9 + 11 * t
      const cz = -1 - 8 * t
      const r = 2.3 * (1 - t * 0.78)
      ellipsoid(headGrid, [cx, cy, cz], [r, r * 1.25, r * 0.7], s % 5 === 3 ? steel : black)
      if (t > 0.55) headGrid.set(cx + side * r * 0.6, cy, cz + 0.8, gold)
    }
    // Chifre menor frontal.
    voxelLine(headGrid, [side * 2.5, 9.5, 3.5], [side * 4.5, 14, 1], black, 0.95)
    headGrid.set(side * 4.7, 14.6, 0.8, goldLight)
  }
  // Crista central.
  voxelLine(headGrid, [0, 11, 1], [0, 16.5, -3], black, 1)
  headGrid.set(0, 17.2, -3.4, gold)
  const jawGrid = new VoxelGrid()
  ellipsoid(jawGrid, [0, 0, 3], [3.4, 1.6, 4], steel)
  voxelLine(jawGrid, [-2.5, 0.8, 6], [2.5, 0.8, 6], gold, 0.6)

  // Braço: ombreira-escudo enorme com borda dourada, Zero Unit
  // (triângulos dourados) no braço, pulseira dourada com triângulos,
  // punho negro.
  const arm = (side: number) => {
    const grid = new VoxelGrid()
    // Ombreira-escudo: placa alta e larga, face externa negra.
    for (let s = 0; s <= 12; s++) {
      const t = s / 12
      const cx = side * (1 + 5.5 * t)
      const cy = 6 - 7 * t
      const r = 6.8 - 2.4 * Math.abs(t - 0.35)
      ellipsoid(grid, [cx, cy, 0], [3.2, r, r * 0.78], black)
      ellipsoid(grid, [cx + side * 2.2, cy, 1.2], [1.8, r * 0.88, r * 0.66], armor)
    }
    // Borda dourada grossa da ombreira (frente e topo).
    for (let a = 0; a <= 20; a++) {
      const t = a / 20
      const ang = Math.PI * (0.08 + t * 0.92)
      const y = 2.5 + Math.sin(ang) * 8.6
      const x = side * (3.4 + Math.cos(ang) * 4.6)
      ellipsoid(grid, [x, y, 4.6], [1.15, 1.15, 1.15], a % 4 === 0 ? goldPale : goldLight)
      ellipsoid(grid, [x, y, -4.4], [1, 1, 1], gold)
    }
    // Braço negro abaixo da ombreira.
    voxelLine(grid, [side * 2, -3, 0.5], [side * 3.5, -11, 1.5], armor, 3.1)
    ellipsoid(grid, [side * 3, -7, 2.5], [3.4, 4.5, 3.2], steel)
    // Zero Unit: três triângulos dourados no braço.
    for (const [dx, dy] of [[0, 0], [-2.6, -3.2], [2.6, -3.2]] as const) {
      const cx = side * 3 + dx
      const cy = -5.5 + dy
      grid.set(cx, cy + 1.4, 5.6, goldLight)
      grid.box(cx - 1.2, cy - 0.6, 5.6, cx + 1.2, cy - 0.6, 5.6, gold)
      grid.set(cx, cy + 0.4, 5.8, black)
    }
    voxelLine(grid, [side * 0.5, -10.5, 4], [side * 6, -12.5, 3.5], gold, 0.9)
    // Antebraço e pulseira dourada larga com triângulos negros.
    voxelLine(grid, [side * 3.5, -11, 1.5], [side * 4, -17, 2.5], black, 2.9)
    for (let y = -15.5; y >= -18.5; y -= 1) {
      ellipsoid(grid, [side * 4, y, 2.2], [4.3, 1.1, 4.3], y === -17 ? goldLight : gold)
    }
    for (let i = 0; i < 8; i++) {
      const ang = (i / 8) * Math.PI * 2
      grid.set(side * 4 + Math.cos(ang) * 4.2, -17 + (i % 2 ? 0.9 : -0.9), 2.2 + Math.sin(ang) * 4.2, black)
    }
    // Punho.
    ellipsoid(grid, [side * 4, -21, 3], [3.2, 3, 3.4], armor)
    for (let i = -1; i <= 1; i++) {
      ellipsoid(grid, [side * 4 + i * 2, -23, 4.5], [1.1, 1.6, 1.4], steel)
    }
    return grid
  }

  // Perna: coxa negra, joelheira pontuda com borda dourada, caneleira
  // larga afunilando e pé com três garras douradas longas.
  const leg = (side: number) => {
    const grid = new VoxelGrid()
    ellipsoid(grid, [0, -4, 0], [5, 7, 5.5], armor)
    ellipsoid(grid, [side * 1.5, -6, 2.5], [4, 6, 3.5], steel)
    voxelLine(grid, [side * 4.5, 1, 3], [side * 2, -9, 5], gold, 0.85)
    // Joelheira em losango com borda dourada.
    for (let row = -4; row <= 4; row++) {
      const half = 4 - Math.abs(row)
      for (let x = -half; x <= half; x++) {
        const edge = Math.abs(x) === half || Math.abs(row) === 4
        grid.set(x, -12 + row, 5.4 - Math.abs(row) * 0.25, edge ? goldLight : black)
      }
    }
    grid.set(0, -12, 6.2, silver)
    // Caneleira larga (flare) negra com filetes dourados verticais.
    for (let s = 0; s <= 10; s++) {
      const t = s / 10
      const r = 4 + 2.6 * Math.sin(t * Math.PI * 0.85)
      ellipsoid(grid, [0, -16 - 8 * t, 0.5], [r, 2.2, r * 0.9], s % 3 === 2 ? armor : black)
    }
    voxelLine(grid, [-3.5, -16, 4.5], [-4.5, -24, 4], gold, 0.8)
    voxelLine(grid, [3.5, -16, 4.5], [4.5, -24, 4], gold, 0.8)
    voxelLine(grid, [0, -17, 5.6], [0, -24, 5.2], steel, 0.7)
    for (let x = -5; x <= 5; x++) grid.set(x, -24.8, 3.8 - Math.abs(x) * 0.22, goldLight)
    // Pé negro com três garras douradas.
    ellipsoid(grid, [0, -26, 2.5], [5, 2.4, 6.5], black)
    for (const dx of [-3.4, 0, 3.4]) {
      voxelLine(grid, [dx, -26.5, 7.5], [dx * 1.12, -27.4, 12.5], gold, 1.25)
      grid.set(dx * 1.12, -27.6, 13.4, goldPale)
    }
    return grid
  }

  // Aerofólio: lâmina negra longa atrás da ombreira, subindo e
  // varrendo para trás, com spoilers dourados na ponta e na base.
  const airfoil = (side: number) => {
    const grid = new VoxelGrid()
    for (let s = 0; s <= 26; s++) {
      const t = s / 26
      const cx = side * (2 + 7 * t)
      const cy = 26 * t
      const cz = -3 - 13 * t
      const chord = 7.5 * (1 - t * 0.55)
      for (let d = 0; d <= chord; d++) {
        const y = cy - d * 0.82
        const z = cz + d * 0.55
        grid.set(cx, y, z, d < 1.2 ? steel : black)
        grid.set(cx + side * 1.1, y, z, armor)
      }
      if (s % 4 === 0) grid.set(cx + side * 1.8, cy - chord * 0.8, cz + chord * 0.45, gold)
    }
    // Spoilers dourados serrilhados na ponta.
    for (let i = 0; i < 5; i++) {
      voxelLine(grid, [side * (8.4 + i * 0.5), 24.5 - i * 2.2, -15.5 + i * 1.4],
        [side * (10.5 + i * 0.5), 22.5 - i * 2.2, -14 + i * 1.4], goldLight, 0.8)
    }
    return grid
  }

  // Manto azul enorme rasgado, forro branco na barra, dobras verticais.
  const mantleGrid = new VoxelGrid()
  for (let y = 0; y >= -38; y--) {
    const drop = -y
    const width = 7.5 + drop * 0.3
    for (let x = -Math.floor(width); x <= Math.floor(width); x++) {
      const edgeDist = width - Math.abs(x)
      // Rasgos: recortes irregulares nas laterais e na barra.
      if (drop > 26 && edgeDist < (drop - 26) * 0.55 + ((x * 7 + drop * 3) % 5 === 0 ? 2.5 : 0)) continue
      if (drop > 34 && Math.abs(x) % 7 === 3) continue
      const fold = Math.sin(x * 0.42) * 1.7
      const z = -drop * 0.16 + fold
      const lining = drop > 33.5
      const color = lining ? white : fold > 0.8 ? capeLight : fold < -0.8 ? capeDeep : capeBlue
      mantleGrid.set(x, y, z, color)
      mantleGrid.set(x, y, z - 1, lining ? pale : capeDeep)
    }
  }

  // Lâmina gigante negra/dourada: fio dourado largo, canal negro com
  // emblema dourado, guarda e cabo longos.
  const swordGrid = new VoxelGrid()
  voxelLine(swordGrid, [0, -16, 0], [0, -4, 0], black, 1.5)
  ellipsoid(swordGrid, [0, -17.5, 0], [2, 2.4, 2], gold)
  swordGrid.set(0, -19.5, 0, goldPale)
  for (let x = -5; x <= 5; x++) {
    swordGrid.set(x, -3.5 + Math.abs(x) * 0.35, 0, goldLight)
    swordGrid.set(x, -2.4 + Math.abs(x) * 0.35, 0.9, gold)
  }
  for (let y = -2; y <= 34; y++) {
    const t = (y + 2) / 36
    const half = y > 28 ? Math.max(0.6, 4.2 * (1 - (y - 28) / 7.5)) : 2.6 + 1.9 * Math.sin(Math.min(1, t * 1.25) * Math.PI * 0.72)
    const lean = -Math.max(0, y) * 0.16
    for (let x = -Math.round(half); x <= Math.round(half); x++) {
      const edge = Math.abs(x) >= half - 1.1
      swordGrid.set(x + lean, y, 0, edge ? goldLight : black)
      if (Math.abs(x) < half - 1.6) swordGrid.set(x + lean, y, 1, armor)
      if (x === 0 && y > 2 && y < 26) swordGrid.set(x + lean, y, 1.6, steel)
    }
  }
  // Emblema dourado em losango no centro da lâmina.
  for (let row = -6; row <= 6; row++) {
    const half = 3.4 - Math.abs(row) * 0.5
    for (let x = -Math.round(half); x <= Math.round(half); x++) {
      if (Math.abs(x) >= half - 0.8 || Math.abs(row) >= 5) swordGrid.set(x - 2.1, 13 + row, 1.8, goldPale)
    }
  }
  ellipsoid(swordGrid, [-2.1, 13, 2], [1.3, 2.2, 0.9], gold)

  return createVoxelBipedRig(
    (body, add) => {
      const torso = add(body, [0, 26, 0], torsoGrid)
      const head = add(torso, [0, 21, 1], headGrid)
      const left = named(add(torso, [11.5, 14, 0.5], arm(1)), 'pauldron-left')
      const right = named(add(torso, [-11.5, 14, 0.5], arm(-1)), 'pauldron-right')
      named(add(right, [-6.5, -20, 4.5], swordGrid), 'sword')
      return {
        torso,
        head,
        jaw: add(head, [0, -2.2, 2], jawGrid),
        arms: [left, right],
        legs: [add(body, [6, 28.5, 0], leg(1)), add(body, [-6, 28.5, 0], leg(-1))],
        wings: [
          named(add(torso, [8, 15, -4], airfoil(1)), 'airfoil-left'),
          add(torso, [-8, 15, -4], airfoil(-1)),
        ],
        tail: named(add(torso, [0, 17, -5.5], mantleGrid), 'mantle'),
      }
    },
    {
      voxelSize: size,
      propScale: 2,
      mouth: [0, 2, 11],
      chest: [0, 38, 10],
      grip: [0, 8, 10],
      special: createVoxelBipedProjectile({
        // Digitalize of Soul: esfera verde de energia com anel dourado.
        grid: (() => {
          const grid = new VoxelGrid()
          ellipsoid(grid, [0, 0, 0], [4.4, 4.4, 4.4], green)
          ellipsoid(grid, [-1.5, 1.8, 3], [2, 1.7, 1.7], white)
          for (let i = 0; i < 24; i++) {
            const ang = (i / 24) * Math.PI * 2
            grid.set(Math.cos(ang) * 6.4, Math.sin(ang) * 6.4, 0, i % 3 === 0 ? goldPale : goldLight)
          }
          return grid
        })(),
        size,
        colors: [white, green, goldLight],
        joint: 'hand',
        origins: [[0, -0.3, 0.7]],
        range: 1,
        spin: 7,
      }),
    }
  )
}

export function createHackmonVoxelRig() {
  const size = 0.083
  const white = '#F2F5F7'
  const silver = '#B9C5D2'
  const steel = '#647389'
  const joint = '#3B4658'
  const hornBlack = '#1B202B'
  const claw = '#243C67'
  const red = '#C52236'
  const redLight = '#F24453'
  const redShade = '#7C142E'

  const torso = new VoxelGrid()
    .box(-2, -1, -6, 2, 3, 5, silver)
    .box(-3, -1, -4, 3, 3, 4, silver)
    .box(-2, 2, -5, 2, 4, 4, white)
    .box(-2, -2, 3, 2, 4, 6, white)
    .box(-1, -3, 4, 1, -2, 6, steel)
    .box(-2, 1, 5, 2, 4, 7, silver)
  for (const side of [-1, 1]) {
    for (const z of [-4, -1, 2]) {
      torso
        .box(side * 3, 0, z, side * 3, 2, z + 1, white)
        .set(side * 3, 0, z + 1, steel)
        .set(side * 3, -1, z + 1, joint)
    }
  }

  const head = new VoxelGrid()
    .box(-2, -1, -3, 2, 3, 2, silver)
    .box(-2, 2, -2, 2, 4, 2, white)
    .box(-2, 0, 2, 2, 2, 4, white)
    .box(-1, 0, 4, 1, 1, 6, white)
    .box(-1, -1, 5, 1, -1, 5, steel)
    .set(0, 0, 7, steel)
  for (const side of [-1, 1]) {
    head
      .box(side * 2, 0, 3, side * 2, 1, 4, joint)
      .set(side * 2, 1, 4, '#FFD658')
      .set(side * 2, 2, 4, white)
      .box(side * 2, 1, -3, side * 3, 2, -1, silver)
      .set(side * 4, 2, -2, white)
      .set(side * 5, 3, -3, white)
      .box(side * 2, 3, -3, side * 2, 5, 0, white)
      .box(side * 3, 5, -3, side * 3, 6, -2, silver)
      .set(side * 3, 7, -3, white)
      .set(side * 3, 8, -4, white)
  }
  const horn = new VoxelGrid()
    .box(0, 0, 0, 0, 1, 1, hornBlack)
    .box(0, 1, 1, 0, 2, 2, hornBlack)
    .box(0, 2, 2, 0, 4, 2, '#293347')
    .set(0, 4, 3, hornBlack)
    .set(0, 5, 3, hornBlack)

  const leg = (rear: boolean) => new VoxelGrid()
    .box(-1, -2, -1, 1, 1, 1, silver)
    .box(-1, -2, 0, 1, 0, 2, white)
    .box(-1, -4, rear ? -2 : -1, 1, -3, 0, joint)
    .box(-1, -6, -1, 1, -4, 1, silver)
    .box(-1, -7, 0, 1, -6, 2, white)
    .box(-1, -7, 2, 1, -7, 3, steel)
    .set(-1, -7, 4, claw)
    .set(0, -7, 5, claw)
    .set(1, -7, 4, claw)

  const cape = new VoxelGrid()
    .box(-3, 0, 4, 3, 2, 6, red)
    .box(-2, -1, 6, 2, 2, 7, redLight)
    .box(-1, -3, 7, 1, 0, 7, red)
    .set(0, 1, 8, '#CDD5DC')
    .set(0, -1, 8, '#CDD5DC')
  // A single drape spreads from the collar, with folds falling past the hips.
  for (let z = -13; z <= 4; z++) {
    const length = 4 - z
    const width = 2 + Math.min(3, Math.floor(length / 3))
    for (let x = -width; x <= width; x++) {
      const fold = Math.abs(x)
      if (length > 13 && fold < length - 13 + Number(x < 0)) continue
      const y = 2 - Math.floor(fold / 2) - Math.floor(length / 6)
      cape.set(x, y - 1, z, redShade)
      cape.set(x, y, z, fold === width ? redShade : fold % 3 === 1 ? redLight : red)
      if (fold === width && length > 7) cape.set(x, y - 2, z, redShade)
    }
  }
  const tail = new VoxelGrid()
    .box(-1, -1, -4, 1, 1, 0, silver)
    .box(-1, -1, -7, 1, 0, -4, white)
    .box(0, -1, -10, 0, 0, -7, steel)
    .set(0, 0, -11, joint)

  return createVoxelWolfRig(
    size,
    ['#FFF5DC', redLight, red],
    (body, add) => {
      const hips = add(body, [0, 7.5, -1], torso)
      const h = add(hips, [0, 4.9, 7.2], head)
      add(h, [0, 2, 4], horn).name = 'horn'
      add(hips, [0, 3.5, 0], cape).name = 'cape'
      const frontLeft = add(hips, [2.65, 0, 4.6], leg(false))
      const frontRight = add(hips, [-2.65, 0, 4.6], leg(false))
      const rearLeft = add(hips, [2.65, 0, -5.1], leg(true))
      const rearRight = add(hips, [-2.65, 0, -5.1], leg(true))
      frontLeft.name = 'foreleg-left'
      frontRight.name = 'foreleg-right'
      rearLeft.name = 'hindleg-left'
      rearRight.name = 'hindleg-right'
      return {
        hips,
        head: h,
        jaw: add(h, [0, -1.6, 1.7], new VoxelGrid()
          .box(-1, -1, 0, 1, 0, 4, silver)
          .set(0, 0, 5, white)),
        front: [frontLeft, frontRight],
        rear: [rearLeft, rearRight],
        frontGrip: [0, -6.5, 3.8],
        tail: add(hips, [0, 1, -5.8], tail),
      }
    },
    {
      grid: new VoxelGrid()
        .box(-1, -1, -1, 1, 1, 3, redLight)
        .box(0, 0, 3, 0, 0, 5, '#F4BA55')
        .set(0, 0, 6, '#FFFFFF'),
      anchor: [0, 5, 14.5],
      travel: 0.95,
    }
  )
}

export function createJesmonVoxelRig() {
  const size = 0.076
  const white = '#F3F6FC'
  const alloy = '#B8C6DB'
  const steel = '#657B9F'
  const joint = '#26354D'
  const cyan = '#59DBF9'
  const red = '#C8213A'
  const redLight = '#F5464B'
  const redShade = '#851329'
  const bladeEdge = '#FFE197'
  const bladeCore = '#ED632E'

  const torso = new VoxelGrid()
    .box(-2, 0, -2, 2, 3, 2, alloy)
    .box(-1, 3, -1, 1, 5, 1, joint)
    .box(-3, 5, -2, 3, 9, 2, alloy)
    .box(-2, 8, -2, 2, 10, 1, white)
    .box(-1, 6, 2, 1, 8, 3, joint)
    .set(0, 7, 4, cyan)
    .set(0, 8, 4, '#CEF8FF')
    .set(0, 9, 3, white)
    .set(0, 5, 2, steel)
    .set(0, 3, 2, cyan)
  const head = new VoxelGrid()
    .box(-2, 0, -2, 2, 3, 1, alloy)
    .box(-1, 2, -2, 1, 4, 2, white)
    .box(-1, 0, 1, 1, 1, 3, white)
    .set(0, 0, 4, steel)
    .set(0, 2, 3, white)
    .set(0, 4, 2, white)
    .set(0, 5, 1, steel)
  for (const side of [-1, 1]) {
    torso
      .box(side * 2, 6, 2, side * 3, 8, 3, white)
      .set(side * 2, 5, 2, white)
      .set(side * 3, 8, 4, alloy)
      .box(side * 2, 0, 2, side * 3, 2, 2, steel)
      .set(side * 3, 1, 3, white)
    head
      .set(side, 1, 3, joint)
      .set(side, 2, 3, cyan)
      .set(side * 2, 2, 2, cyan)
      .box(side * 2, 3, -2, side * 2, 5, 1, white)
      .box(side * 3, 4, -3, side * 3, 5, -2, alloy)
      .set(side * 3, 6, -3, white)
      .set(side * 4, 7, -3, white)
      .set(side * 2, 0, 2, steel)
  }

  const arm = (side: number) => new VoxelGrid()
    .box(-1, -4, -1, 1, 0, 1, joint)
    .box(-1, -1, -1, 1, 1, 2, alloy)
    .box(side, 0, -1, side * 2, 2, 1, white)
    .box(side * 2, 2, -1, side * 2, 3, 0, alloy)
    .set(side * 3, 4, -1, white)
    .set(side * 3, 5, -1, cyan)
    .box(-1, -7, -1, 1, -5, 1, alloy)
    .box(side, -6, -1, side * 2, -4, 1, white)
    .set(side * 2, -5, 2, cyan)
    .box(-1, -8, 0, 1, -7, 1, joint)
    .set(side, -9, 1, steel)

  const armBlade = (side: number) => {
    const grid = new VoxelGrid()
    for (let step = 0; step <= 11; step++) {
      const x = side * Math.floor(step / 4)
      const z = Math.floor(step / 4)
      const y = -step
      grid.set(x, y, z, bladeCore)
      grid.set(x, y, z + 1, bladeEdge)
      if (step < 9) grid.set(x + side, y, z, step < 3 ? steel : redLight)
      if (step >= 2 && step < 8) grid.set(x + side, y, z + 1, red)
    }
    return grid.set(side * 3, -12, 3, bladeEdge)
  }

  const leg = (side: number) => new VoxelGrid()
    .box(-1, -5, -1, 1, 0, 1, joint)
    .box(-1, -3, 1, 1, -1, 2, alloy)
    .set(side, -3, 3, white)
    .box(-1, -7, -1, 1, -4, 2, steel)
    .box(-1, -6, 2, 1, -4, 2, white)
    .set(0, -6, 3, cyan)
    .box(-1, -10, -1, 1, -7, 1, alloy)
    .box(side, -10, 1, side, -6, 2, white)
    .set(side * 2, -8, 1, steel)
    .box(-1, -11, 0, 1, -10, 1, joint)
    .box(0, -11, 1, 0, -11, 4, white)
    .set(0, -11, 4, '#B6F2FC')

  const scarf = new VoxelGrid()
    .box(-2, 0, -2, 2, 1, 2, red)
    .box(-1, 0, 3, 1, 1, 3, redLight)
    .set(0, -1, 3, redShade)
  // The two ends share the knot and trail backward at different lengths.
  for (const side of [-1, 1]) {
    const length = side === 1 ? 13 : 9
    for (let step = 0; step <= length; step++) {
      const center = side * (1 + Math.floor(step * 0.55))
      const z = -2 - step
      const y = Math.floor(step / 3) - Math.max(0, step - 5)
      const width = step < 3 || step > length - 3 ? 1 : 2
      for (let x = -width; x <= width; x++) {
        if (step >= length - 2 && x === 0) continue
        scarf.set(center + x, y, z, x === side ? redLight : red)
        scarf.set(center + x, y - 1, z, redShade)
      }
    }
  }

  const tail = new VoxelGrid()
    .box(-1, -1, -4, 1, 0, 0, alloy)
    .box(0, -2, -7, 0, -1, -3, steel)
    .set(0, -2, -5, cyan)
  const tailBlade = new VoxelGrid()
  for (let step = 0; step <= 9; step++) {
    const x = -Math.floor(step / 3)
    const y = -1 - Math.floor(step / 3)
    tailBlade.set(x, y, -step, bladeEdge)
    if (step < 8) tailBlade.set(x, y + 1, -step, bladeCore)
    if (step > 1 && step < 7) tailBlade.set(x + 1, y, -step, red)
  }

  return createVoxelBipedRig(
    (body, add) => {
      const t = add(body, [0, 11.5, 0], torso)
      const h = add(t, [0, 10.6, 0.3], head)
      const left = add(t, [4, 8.35, 0.15], arm(1))
      const right = add(t, [-4, 8.35, 0.15], arm(-1))
      const tailJoint = add(t, [0, 1, -2.4], tail)
      add(left, [1.5, -4.4, 0.8], armBlade(1)).name = 'blade-left'
      add(right, [-1.5, -4.4, 0.8], armBlade(-1)).name = 'blade-right'
      add(tailJoint, [0, -1, -6], tailBlade).name = 'tail-blade'
      add(t, [0, 9.9, 0.1], scarf).name = 'scarf'
      return {
        torso: t,
        head: h,
        jaw: add(h, [0, -0.45, 1], new VoxelGrid().box(-1, 0, 0, 1, 0, 2, steel)),
        arms: [left, right],
        legs: [add(body, [2.1, 11.5, 0], leg(1)), add(body, [-2.1, 11.5, 0], leg(-1))],
        tail: tailJoint,
      }
    },
    {
      voxelSize: size,
      mouth: [0, 0.45, 7],
      chest: [0, 16, 10.3],
      grip: [0, 4.1, 8.6],
      special: createVoxelBipedProjectile({
        grid: new VoxelGrid()
          .box(-2, 0, 0, 2, 0, 3, red)
          .box(0, -2, 0, 0, 2, 3, cyan)
          .set(0, 0, 4, '#FFFFFF'),
        size,
        colors: ['#FFFFFF', red, cyan],
        joint: 'hand',
        origins: [[0, -0.35, 0.6]],
        range: 1,
        spin: 8,
      }),
    }
  )
}

export function createGammamonVoxelRig() {
  const size = 0.092
  const white = '#F5F9FC'
  const pearl = '#E1EAF4'
  const shadow = '#A8B8CD'
  const belly = '#8494AC'
  const blue = '#2852B7'
  const blueLight = '#4B78DF'
  const blueShade = '#1C337E'
  const horn = '#263448'
  const claw = '#302D59'
  const dark = '#171A2B'
  const gold = '#F9B82E'
  const lightGold = '#FFE96B'

  const torso = new VoxelGrid()
    .box(-2, 0, -2, 2, 5, 2, pearl)
    .box(-3, 1, -1, 3, 4, 1, white)
    .box(-2, 2, 1, 2, 3, 2, white)
    .box(-1, 0, 2, 1, 4, 3, belly)
    .box(-2, 1, 3, 2, 3, 3, belly)
    .box(-1, 2, 3, 1, 3, 3, '#A7B7CD')
    .box(-1, 5, -1, 1, 6, 1, pearl)
  const head = new VoxelGrid()
  for (let y = -2; y <= 8; y++) {
    for (let x = -6; x <= 6; x++) {
      for (let z = -4; z <= 4; z++) {
        const radius = (x / 5.65) ** 2 + ((y - 3) / 5.65) ** 2 + (z / 4.65) ** 2
        if (radius <= 1) head.set(x, y, z, y < 0 ? pearl : z < -1 ? pearl : white)
      }
    }
  }
  head
    .box(-2, -1, 3, 2, 1, 4, white)
    .box(-1, -1, 4, 1, 0, 5, pearl)
    .set(0, 8, 0, '#FFFFFF')
    .set(0, 9, -1, white)
  for (const side of [-1, 1]) {
    head
      .set(side * 5, 0, -1, pearl)
      .set(side * 6, 1, -1, white)
      .set(side * 6, 3, -2, pearl)
      .set(side * 5, 5, -2, white)
      .set(side * 4, 6, -3, pearl)
  }
  const eye = (side: number) => new VoxelGrid()
    .box(-1, 1, -1, 1, 3, 0, dark)
    .box(-1, 1, 0, 1, 3, 0, gold)
    .box(side * 2, 1, -1, side * 2, 3, -1, '#6B542B')
    .set(0, 0, 0, '#8F5B24')
    .set(0, 4, 0, dark)
    .box(0, 1, 0, 0, 3, 0, dark)
    .set(side, 1, 0, lightGold)
    .set(-side, 1, 0, lightGold)
    .set(-side, 3, 0, '#FFFFFF')
  const browHorn = (side: number) => new VoxelGrid()
    .box(0, 0, -1, side, 1, 0, horn)
    .set(side, 1, 0, '#4C5C77')
    .box(side, 2, -1, side, 3, -1, horn)
    .set(side, 4, -1, '#4C5C77')
  const bandana = new VoxelGrid()
    .box(-2, 0, -2, 2, 1, 2, blue)
    .box(-3, 1, -1, 3, 1, 2, blue)
    .box(-2, 1, 3, 2, 1, 3, blueLight)
    .box(-2, 0, 3, 2, 0, 3, blue)
    .box(-1, -1, 3, 1, -1, 3, blue)
    .set(0, -2, 3, blueShade)
    .set(0, 0, 4, blueLight)
    .box(0, 0, -4, 1, 1, -2, blueShade)
    .set(2, 0, -5, blue)

  const arm = (side: number) => {
    const grid = new VoxelGrid()
    for (let drop = 0; drop <= 6; drop++) {
      const x = side * Math.floor(drop / 2)
      grid.box(x - 1, -drop, -1, x + 1, -drop, 1, pearl)
      grid.set(x, -drop, 1, white)
    }
    grid.set(side * 3, -7, 1, claw)
    grid.set(side * 4, -7, 0, claw)
    if (side === 1) grid.box(2, -5, -1, 4, -5, 1, '#B84454')
    return grid
  }
  const leg = (side: number) => new VoxelGrid()
    .box(-1, -2, -1, 1, 0, 1, white)
    .box(-1, -4, -1, 1, -2, 1, pearl)
    .set(side, -3, 1, white)
    .box(-1, -5, 0, 1, -4, 2, white)
    .set(-1, -5, 3, claw)
    .set(0, -5, 3, '#4B4473')
    .set(1, -5, 3, claw)

  return createVoxelBipedRig(
    (body, add) => {
      const t = add(body, [0, 5.5, 0], torso)
      const h = add(t, [0, 6.9, 0.1], head)
      add(t, [0, 4.4, 0.4], bandana).name = 'bandana'
      add(h, [2.55, 0.8, 4.8], eye(1)).name = 'eye-left'
      add(h, [-2.55, 0.8, 4.8], eye(-1)).name = 'eye-right'
      add(h, [3, 5, 2.1], browHorn(1)).name = 'horn-left'
      add(h, [-3, 5, 2.1], browHorn(-1)).name = 'horn-right'
      add(h, [0, 1, 4.5], new VoxelGrid()
        .box(0, 0, 0, 0, 0, 1, horn)
        .set(0, 1, 1, '#4C5C77')).name = 'nose-horn'
      return {
        torso: t,
        head: h,
        jaw: add(h, [0, -1.8, 1.65], new VoxelGrid()
          .box(-2, 0, 0, 2, 0, 2, pearl)
          .box(-1, 0, 3, 1, 0, 3, white)
          .set(0, 0, 3, shadow)),
        arms: [add(t, [3.05, 4.1, 0.1], arm(1)), add(t, [-3.05, 4.1, 0.1], arm(-1))],
        legs: [add(body, [2.1, 5.5, 0], leg(1)), add(body, [-2.1, 5.5, 0], leg(-1))],
        tail: add(t, [0, 1, -2], new VoxelGrid()
          .box(-1, -1, -3, 1, 1, 0, pearl)
          .box(0, 0, -5, 0, 1, -2, white)
          .set(0, 1, -6, shadow)),
      }
    },
    {
      voxelSize: size,
      mouth: [0, -0.9, 7.9],
      chest: [0, 8, 9.6],
      grip: [0, 1.9, 8.4],
      special: createVoxelBipedProjectile({
        grid: new VoxelGrid()
          .box(-1, -1, -1, 1, 1, 3, blueLight)
          .box(0, 0, 3, 0, 0, 5, lightGold)
          .set(0, 0, 6, '#FFFFFF'),
        size,
        colors: ['#FFFFFF', blueLight, lightGold],
        joint: 'head',
        origins: [[0, 0.25, 0.55]],
        range: 1,
        spin: 8,
      }),
    }
  )
}
