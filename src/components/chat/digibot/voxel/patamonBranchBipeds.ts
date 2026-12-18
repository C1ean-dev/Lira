import { createVoxelBipedRig } from './voxelBipedRig'
import { createVoxelBipedProjectile } from './voxelBipedProjectile'
import { VoxelGrid } from './voxelBuilder'
import { ellipsoid, named, voxelLine, voxelRing } from './voxelSculpt'

const dark = '#2C283E'
const steel = '#5C697F'
const silver = '#AEBCC9'
const cream = '#F3E5CD'
const gold = '#E6B559'
const teal = '#6CD3C8'

type Figure = 'rabbit' | 'cloak' | 'cat' | 'blades'

interface Outfit {
  figure: Figure
  size: number
  body: string
  shade: string
  light: string
  trim: string
  skin: string
  eye: string
  energy: readonly [core: string, mid: string, tip: string]
}

const prairiemon: Outfit = {
  figure: 'rabbit', size: 0.081, body: '#88A259', shade: '#536B4C',
  light: '#B2BD71', trim: '#DD9952', skin: '#D4AC78', eye: '#DA7F54',
  energy: ['#F8FFDB', '#D3E37D', '#67975C'],
}
const baalmon: Outfit = {
  figure: 'cloak', size: 0.083, body: '#54384C', shade: '#342E47',
  light: '#9C554B', trim: '#BD995E', skin: '#B58476', eye: '#FFB064',
  energy: ['#FFF1DA', '#F39E7F', '#97577E'],
}
const bastemon: Outfit = {
  figure: 'cat', size: 0.084, body: '#664975', shade: '#473959',
  light: '#A875AB', trim: '#D6A752', skin: '#C99B83', eye: '#68DDA9',
  energy: ['#FFF1FD', '#E2A0D7', '#A369BD'],
}
const kyukimon: Outfit = {
  figure: 'blades', size: 0.08, body: '#B5A9BE', shade: '#766A8A',
  light: '#DDDCE0', trim: '#854C87', skin: '#C4B6BE', eye: '#ED647E',
  energy: ['#FFF1FA', '#C697E4', '#715CA5'],
}

function torsoGrid(d: Outfit) {
  const grid = new VoxelGrid()
    .box(-3, 0, -2, 3, 7, 2, d.body)
    .box(-3, 6, -3, 3, 9, 2, d.body)
    .box(-2, 3, 3, 2, 8, 3, d.light)
    .box(-2, 0, 3, 2, 2, 3, d.shade)
    .box(-1, 8, -1, 1, 10, 2, d.skin)
  if (d.figure === 'cloak') {
    grid.box(-4, 7, -2, 4, 8, 2, d.shade)
    grid.box(-2, 8, 3, 2, 9, 3, d.trim)
    grid.box(-2, -3, 2, 2, 2, 3, d.body)
    grid.box(-1, -5, 3, 1, 0, 3, d.light)
  } else if (d.figure === 'cat') {
    grid.box(-2, 1, 3, 2, 4, 3, d.skin)
    grid.box(-2, 5, 4, 2, 7, 4, d.trim)
    grid.box(-2, 0, 4, 2, 1, 4, d.trim)
    grid.set(0, 5, 5, teal).set(0, 0, 5, teal)
  } else {
    grid.box(-2, 2, 4, 2, 6, 4, d.skin)
    grid.box(-1, 6, 4, 1, 7, 4, d.trim)
    grid.set(0, 5, 5, d.eye)
    for (const side of [-1, 1]) grid.box(side * 3, 5, 1, side * 4, 7, 3, d.shade)
  }
  return grid
}

function headGrid(d: Outfit) {
  const grid = new VoxelGrid()
    .box(-3, 0, -3, 3, 6, 2, d.body)
    .box(-2, 1, 3, 2, 4, 3, d.skin)
    .box(-1, 1, 4, 1, 2, 5, d.skin)
    .box(-2, 5, 3, 2, 6, 3, d.light)
    .set(0, 2, 5, dark)
  for (const side of [-1, 1]) {
    grid.clear(side * 3, 6, -3)
    grid.box(side, 3, 4, side * 2, 4, 4, dark)
    grid.set(side * 2, 3, 4, d.eye)
    grid.set(side, 4, 4, cream)
    grid.set(side * 2, 2, 4, d.light)
    if (d.figure === 'rabbit') {
      grid.box(side * 2, 5, -2, side * 3, 8, 0, d.body)
      grid.box(side * 3, 8, -2, side * 4, 12, -1, d.light)
      grid.box(side * 3, 8, 0, side * 4, 11, 0, d.trim)
      grid.box(side * 4, 11, -2, side * 4, 13, -1, d.shade)
    } else if (d.figure === 'cat') {
      grid.box(side * 2, 5, -2, side * 3, 8, 0, d.body)
      grid.box(side * 3, 6, 0, side * 3, 8, 1, d.trim)
      grid.set(side * 3, 9, -1, d.light)
      grid.box(side * 3, 2, -2, side * 4, 4, 1, d.shade)
      grid.set(side * 4, 2, 1, gold).set(side * 4, 1, 1, teal)
    } else if (d.figure === 'blades') {
      grid.box(side * 3, 1, -3, side * 4, 4, -1, d.light)
      grid.box(side * 4, 3, -5, side * 4, 5, -3, d.shade)
      grid.set(side * 4, 4, -6, cream)
      grid.box(side * 3, 5, -2, side * 4, 6, -1, d.trim)
    } else {
      grid.box(side * 3, -1, -3, side * 4, 6, 2, d.shade)
      grid.box(side * 2, -1, 2, side * 3, 2, 3, d.light)
      grid.box(side * 2, 4, 3, side * 3, 6, 4, d.trim)
    }
  }
  if (d.figure === 'cloak') {
    grid.box(-2, 6, -2, 2, 7, 3, d.body)
    grid.box(-2, 4, 4, 2, 5, 4, d.shade)
    grid.box(-1, 0, 4, 1, 2, 4, silver)
    grid.set(0, 6, 4, gold)
  }
  return grid
}

function armGrid(d: Outfit, side: number) {
  const grid = new VoxelGrid()
    .box(-1, -4, -1, 1, 1, 1, d.body)
    .box(-1, -1, -2, 1, 1, 2, d.light)
    .box(-1, -7, 0, 1, -4, 2, d.shade)
    .box(0, -7, 1, side * 2, -5, 3, d.trim)
    .box(0, -7, 3, side, -6, 4, d.skin)
  if (d.figure === 'blades') {
    grid.box(side, -6, -2, side * 2, -3, 0, silver)
    grid.box(side * 2, -3, -4, side * 3, -1, -1, d.light)
    grid.box(side * 3, -1, -6, side * 4, 1, -3, silver)
    grid.box(side * 4, 1, -7, side * 4, 3, -5, cream)
    grid.set(side * 4, 3, -8, cream)
  } else if (d.figure === 'cat') {
    grid.box(-1, -4, 2, 1, -2, 2, d.skin)
    grid.box(-1, -7, 2, 1, -6, 2, gold)
    grid.set(0, -7, 4, teal)
  } else if (d.figure === 'cloak' && side === 1) {
    grid.box(1, -7, 2, 2, -5, 4, steel)
    grid.box(1, -6, 5, 1, -5, 9, silver)
    grid.set(1, -5, 10, cream).set(2, -6, 5, gold)
  }
  return grid
}

function legGrid(d: Outfit) {
  const grid = new VoxelGrid()
    .box(-2, -4, -2, 2, 0, 1, d.body)
    .box(-1, -6, -1, 1, -4, 1, d.shade)
    .box(-2, -7, -1, 2, -5, 2, d.light)
    .box(-2, -7, 2, 2, -6, 3, d.trim)
  if (d.figure === 'rabbit') {
    grid.box(-2, -7, 3, 2, -6, 4, d.body)
    grid.box(-1, -7, 5, 1, -7, 5, d.trim)
  } else {
    grid.set(-1, -7, 4, cream).set(1, -7, 4, cream)
  }
  return grid
}

function backGrid(d: Outfit) {
  const grid = new VoxelGrid()
  if (d.figure === 'cloak') {
    for (let y = 0; y >= -13; y--) {
      const edge = 3 + Math.floor(-y / 4)
      const depth = -Math.floor(-y / 3)
      grid.box(-edge, y, depth, edge, y, depth, d.shade)
      grid.set(-edge, y, depth - 1, d.trim).set(edge, y, depth - 1, d.trim)
      grid.set(0, y, depth - 1, d.light)
      if (y % 3 === 0) grid.box(-edge + 1, y, depth + 1, edge - 1, y, depth + 1, d.body)
    }
  } else {
    grid.box(-1, -1, -4, 1, 1, 0, d.body)
    if (d.figure === 'rabbit') {
      grid.box(-1, 0, -5, 1, 2, -3, d.skin)
    } else {
      grid.box(0, 0, -7, 0, 1, -4, d.shade)
      grid.box(0, 1, -9, 0, 3, -7, d.body)
      grid.box(0, 3, -10, 0, 4, -9, d.trim)
      grid.set(0, 4, -11, d.light)
    }
  }
  return grid
}

function specialGrid(d: Outfit) {
  const [core, mid, tip] = d.energy
  const grid = new VoxelGrid()
  switch (d.figure) {
    case 'rabbit':
      return grid.box(-2, -1, -1, 2, 1, 2, mid)
        .box(-1, 0, 2, 1, 1, 4, core)
        .box(-1, -1, -4, 1, 0, -2, tip)
        .set(-2, 1, 1, core).set(0, 2, 0, mid)
    case 'cloak':
      return grid.box(-1, -1, -4, 1, 1, 5, tip)
        .box(-1, 0, 0, 1, 0, 6, mid)
        .box(0, 0, 2, 0, 0, 7, core)
        .set(0, 1, 4, mid).set(1, 1, 0, mid)
    case 'cat':
      for (let x = -4; x <= 4; x++) {
        for (let y = -4; y <= 4; y++) {
          const radius = x * x + y * y
          if (radius > 8 && radius < 20) grid.set(x, y, 0, radius > 14 ? mid : core)
          if (radius >= 13 && radius <= 17) grid.set(x, y, -1, tip)
        }
      }
      return grid
    case 'blades':
      for (let x = -4; x <= 4; x++) {
        const y = 2 - Math.floor(x * x / 6)
        grid.box(x, y - 1, 0, x, y, 1, mid).set(x, y, 1, core)
        if (x % 2 === 0) grid.set(x, y - 2, -1, tip)
      }
      return grid
  }
}

function createPatamonFigureRig(d: Outfit) {
  return createVoxelBipedRig((body, add) => {
    const torso = add(body, [0, 7.5, 0], torsoGrid(d))
    const head = add(torso, [0, 9.6, 0.45], headGrid(d))
    const jaw = add(head, [0, 0.3, 1.05], new VoxelGrid()
      .box(-2, -1, 0, 2, 0, 2, d.shade)
      .box(-1, -1, 2, 1, 0, 3, d.skin)
      .set(0, 0, 3, d.trim))
    const back = d.figure === 'cloak' ? [0, 8.3, -3.65] as const : [0, 1.5, -3.2] as const
    return {
      torso, head, jaw,
      arms: [add(torso, [3.75, 7.65, 0.3], armGrid(d, 1)), add(torso, [-3.75, 7.65, 0.3], armGrid(d, -1))],
      legs: [add(body, [2.7, 7.5, 0], legGrid(d)), add(body, [-2.7, 7.5, 0], legGrid(d))],
      tail: add(torso, [...back], backGrid(d)),
    }
  }, {
    voxelSize: d.size, mouth: [0, 0.25, 7.65], chest: [0, 13.1, 10.1], grip: [0, 3.9, 9.1],
    special: createVoxelBipedProjectile({
      grid: specialGrid(d), size: d.size, colors: d.energy,
      joint: d.figure === 'cat' ? 'torso' : 'hand',
      origins: d.figure === 'cat' ? [[0, 0.52, 0.53]] : [[0.07, -0.55, 0.38]],
      range: d.figure === 'cloak' ? 0.76 : 0.92,
      spin: d.figure === 'blades' ? 5.3 : 0.7,
    }),
  })
}

export function createPrairiemonVoxelRig() {
  // Grade fina (voxel 0,038, propScale 2): cão-da-pradaria da referência
  // composta oficial — pelagem dourada de dorso marrom escuro, peito e
  // barriga creme felpudos, orelhas longas caídas escuras, olhos azuis,
  // focinho creme com bigodes e as manoplas metálicas cinza enormes com
  // rebites e três garras vermelhas longas em cada mão. Rig próprio: o
  // createPatamonFigureRig compartilhado segue intacto para os demais.
  const size = 0.038
  const fur = '#C98F3D'
  const furLight = '#E3AC55'
  const furPale = '#F0C078'
  const backBrown = '#6E4A2F'
  const backDark = '#4A3428'
  const creamFur = '#F7EBC8'
  const creamShade = '#E8D5A8'
  const earDark = '#3E3A42'
  const earMid = '#5A5462'
  const metal = '#8B95A3'
  const metalLight = '#B9C2CE'
  const metalDark = '#565F6E'
  const clawRed = '#C62F2F'
  const clawDeep = '#8E1F24'
  const eyeBlue = '#2E7FC2'
  const nosePink = '#D98A8A'
  const dark = '#2B2118'

  // Torso ereto de cão-da-pradaria: quadril largo, peito felpudo creme
  // e faixa marrom escura descendo pelas costas.
  const torso = new VoxelGrid()
  ellipsoid(torso, [0, -5, -1], [10.5, 10, 8.5], fur)
  ellipsoid(torso, [0, 4, 0], [9.5, 11, 8], furLight)
  ellipsoid(torso, [0, 11, 0.5], [8, 7, 7], fur)
  ellipsoid(torso, [0, -1, 4.6], [7.6, 12.5, 4.2], creamFur)
  ellipsoid(torso, [0, 8, 5], [6.4, 7, 4.6], creamFur)
  ellipsoid(torso, [0, -9, 4], [6.8, 5.5, 4.4], creamShade)
  ellipsoid(torso, [0, 2, -6.5], [8.6, 14, 4.6], backBrown)
  ellipsoid(torso, [0, 10, -6], [7, 7, 4], backDark)
  for (const side of [-1, 1]) {
    ellipsoid(torso, [side * 8.6, 6, 1], [3.6, 8, 6], fur)
    ellipsoid(torso, [side * 9.4, -5, 0], [3.8, 7.5, 6.4], furLight)
    ellipsoid(torso, [side * 7.8, -11, 2], [4.4, 4.6, 5.4], fur)
    // Tufo de pelo na borda do peito creme.
    for (let i = 0; i < 5; i++) {
      torso.set(side * (6.8 - i * 0.4), 10 - i * 4.4, 8.6, creamFur)
      torso.set(side * (7.4 - i * 0.4), 8 - i * 4.4, 8.2, creamShade)
    }
    voxelLine(torso, [side * 9.8, 12, -3], [side * 10.4, -2, -4], backBrown, 0.8)
  }

  // Cabeça redonda dourada com faixa marrom no topo, bochechas creme,
  // focinho curto e olhos azuis grandes.
  const head = new VoxelGrid()
  ellipsoid(head, [0, 6, -0.5], [9.2, 8.4, 8], furLight)
  ellipsoid(head, [0, 10.5, -1.5], [8, 5.4, 7], fur)
  ellipsoid(head, [0, 13, -2.5], [6.4, 3.6, 5.6], backBrown)
  ellipsoid(head, [0, 2.5, 4.5], [7.6, 5.6, 5.4], creamFur)
  ellipsoid(head, [0, 0.5, 7.5], [5.2, 3.8, 3.6], creamFur)
  ellipsoid(head, [0, 4.5, 7], [4.6, 3.2, 3.2], furPale)
  for (const side of [-1, 1]) {
    ellipsoid(head, [side * 7.4, 2, 3.4], [3, 4.6, 4.6], creamShade)
    ellipsoid(head, [side * 8.2, 7, 1], [2.4, 5, 5], fur)
    // Olho azul grande com pupila e brilho.
    ellipsoid(head, [side * 4.6, 7.6, 7], [2.1, 2.7, 1.5], eyeBlue)
    head.set(side * 4.6, 7.4, 8.6, dark)
    head.set(side * 5.2, 8.8, 8.4, '#FFFFFF')
    voxelLine(head, [side * 2.8, 10.8, 7.4], [side * 6.4, 10.2, 6.8], backBrown, 0.55)
    // Bigodes finos saindo do focinho.
    voxelLine(head, [side * 3.4, 2.6, 10], [side * 8.6, 3.6, 9.6], creamFur, 0.2)
    voxelLine(head, [side * 3.6, 1.4, 10.2], [side * 8.8, 1.2, 10], creamShade, 0.2)
    voxelLine(head, [side * 3.2, 0.4, 10], [side * 8.2, -1.2, 9.8], creamFur, 0.18)
  }
  // Nariz rosado e boquinha.
  ellipsoid(head, [0, 3.2, 10.6], [1.7, 1.2, 1], nosePink)
  head.set(0, 3.6, 11.6, '#F2B8B8')
  voxelLine(head, [0, 1.8, 10.8], [0, 0.4, 10.6], dark, 0.35)
  voxelLine(head, [0, 0.4, 10.6], [-1.8, -0.4, 10.2], dark, 0.35)
  voxelLine(head, [0, 0.4, 10.6], [1.8, -0.4, 10.2], dark, 0.35)
  head.set(-1.2, -0.8, 10, '#FFFFFF').set(1.2, -0.8, 10, '#FFFFFF')

  // Orelhas longas caídas (assinatura): base dourada no topo da cabeça
  // descendo retas ao lado do rosto, face externa escura e ponta fina.
  const ears = new VoxelGrid()
  for (const side of [-1, 1]) {
    for (let i = 0; i <= 16; i++) {
      const t = i / 16
      const x = side * (7.6 + 4.2 * Math.sin(t * Math.PI * 0.62))
      const y = 12 - 19.5 * t
      const z = 1.2 - 2.6 * t
      const r = 3.6 - 1.9 * t
      ellipsoid(ears, [x, y, z], [r * 0.82, r + 1.5, r * 1.25], i < 3 ? fur : earDark)
      ellipsoid(ears, [x - side * r * 0.55, y, z + r * 0.8], [r * 0.5, r + 1.1, r * 0.62], i < 3 ? furPale : earMid)
    }
    ears.set(side * 11.2, -9.2, -1.8, earDark)
    voxelLine(ears, [side * 5.4, 14.6, 1.4], [side * 8.6, 9, 0.4], furLight, 1.1)
  }

  const jawGrid = new VoxelGrid()
  ellipsoid(jawGrid, [0, -1.2, 3.6], [4.6, 2.2, 4.6], creamShade)
  ellipsoid(jawGrid, [0, -1.8, 7], [3.4, 1.7, 2.6], creamFur)
  jawGrid.set(-1.4, 0.2, 8.6, '#FFFFFF').set(1.4, 0.2, 8.6, '#FFFFFF')

  // Braço curto dourado terminando na manopla metálica enorme: cilindro
  // cinza com anéis, rebites e três garras vermelhas longas e curvas.
  const arm = (side: number) => {
    const grid = new VoxelGrid()
    ellipsoid(grid, [0, -2, 0], [4.2, 6, 4.4], fur)
    ellipsoid(grid, [side * 0.8, -8, 0.8], [3.8, 5.4, 4], furLight)
    ellipsoid(grid, [side * 1.2, -13, 1.6], [3.4, 4, 3.8], furPale)
    // Manopla: boca larga no topo afunilando até os dedos.
    ellipsoid(grid, [side * 1.4, -10.5, 2.2], [5.6, 3.2, 5.6], metalLight)
    ellipsoid(grid, [side * 1.4, -14.5, 2.6], [5.2, 5.4, 5.2], metal)
    ellipsoid(grid, [side * 1.4, -19, 3], [4.7, 4.4, 4.8], metal)
    ellipsoid(grid, [side * 1.4, -22.4, 3.4], [4.2, 2.8, 4.4], metalDark)
    // Anéis e costuras da manopla.
    for (const [y, r] of [[-11.8, 5.7], [-17.2, 5.1], [-21.6, 4.5]] as const) {
      voxelRing(grid, [side * 1.4, y, 2.8], [r, r * 0.92], metalDark)
    }
    voxelLine(grid, [side * 6.2, -12, 3.4], [side * 5.4, -20.6, 4], metalDark, 0.6)
    voxelLine(grid, [side * 1.4, -12, 8], [side * 1.4, -20.8, 7.8], metalDark, 0.55)
    // Rebites redondos na frente e nas laterais.
    for (const [dx, y, dz] of [[-3, -13.6, 7.2], [3, -13.6, 7.2], [0, -18.6, 7.9], [-4.8, -16.2, 5.4], [4.8, -16.2, 5.4]] as const) {
      ellipsoid(grid, [side * 1.4 + dx, y, dz], [0.95, 0.95, 0.7], metalLight)
      grid.set(side * 1.4 + dx, y, dz + 0.8, metalDark)
    }
    // Três garras vermelhas longas, curvas para a frente na ponta.
    for (const dx of [-3.1, 0, 3.1]) {
      for (let i = 0; i <= 11; i++) {
        const t = i / 11
        const x = side * 1.4 + dx * (1 - t * 0.22)
        const y = -23.8 - 7.2 * t
        const z = 3.8 + 3.4 * t * t
        const r = 1.55 - 1.15 * t
        ellipsoid(grid, [x, y, z], [r, r + 1.3, r], i % 3 === 2 ? clawDeep : clawRed)
      }
      grid.set(side * 1.4 + dx * 0.78, -31.8, 7.4, clawRed)
    }
    return grid
  }

  // Perna traseira dobrada com pé grande creme e garras brancas.
  const leg = (side: number) => {
    const grid = new VoxelGrid()
    ellipsoid(grid, [0, -3, -0.5], [5.6, 7.6, 6.4], fur)
    ellipsoid(grid, [side * 1.6, -9, 1.6], [4.6, 5.6, 5.6], furLight)
    ellipsoid(grid, [side * 2.2, -13, 4.4], [4.2, 3.8, 6], furPale)
    // Pé grande achatado para a frente.
    ellipsoid(grid, [side * 2.4, -15.6, 7.2], [4.6, 2.6, 5.6], creamFur)
    ellipsoid(grid, [side * 2.4, -16.8, 10.6], [4.4, 1.9, 3], creamShade)
    for (const dx of [-2.9, 0, 2.9]) {
      voxelLine(grid, [side * 2.4 + dx, -16.2, 12.6], [side * 2.4 + dx * 1.08, -17, 15.2], '#FFFFFF', 0.95)
      grid.set(side * 2.4 + dx * 1.08, -17.2, 16, creamFur)
      voxelLine(grid, [side * 2.4 + dx, -14.4, 11.6], [side * 2.4 + dx, -15.8, 13.6], creamShade, 0.5)
    }
    return grid
  }

  // Rabinho curto marrom atrás do quadril.
  const tail = new VoxelGrid()
  ellipsoid(tail, [0, 0, -2], [3.2, 3.6, 4.4], backBrown)
  ellipsoid(tail, [0.8, -3.4, -5.4], [2.4, 3, 3.4], backDark)
  tail.set(1, -6.4, -7, furPale)

  // Dimension Hole: anel de vórtice escuro com núcleo violeta que ele
  // abre com as garras.
  const hole = new VoxelGrid()
  for (let ring = 0; ring < 3; ring++) {
    const r = 6.4 - ring * 1.9
    const color = ['#7A5FA8', '#4E3A73', '#241A38'][ring]
    for (let i = 0; i < 40; i++) {
      const angle = i / 40 * Math.PI * 2 + ring * 0.5
      ellipsoid(hole, [Math.cos(angle) * r, Math.sin(angle) * r, -ring * 1.6], [1.5, 1.5, 1.2], color)
    }
  }
  ellipsoid(hole, [0, 0, -4.6], [2.4, 2.4, 1.6], '#120C20')
  hole.set(0, 0, -3, '#B79AE0')

  return createVoxelBipedRig((body, add) => {
    const torsoGroup = add(body, [0, 19, 0], torso)
    const headGroup = add(torsoGroup, [0, 15.5, 1], head)
    named(add(headGroup, [0, 0, 0], ears), 'drooping-ears')
    const jaw = add(headGroup, [0, -1.6, 2.6], jawGrid)
    return {
      torso: torsoGroup,
      head: headGroup,
      jaw,
      arms: [
        named(add(torsoGroup, [12, 14.2, 4.5], arm(1)), 'gauntlet-left'),
        named(add(torsoGroup, [-12, 14.2, 4.5], arm(-1)), 'gauntlet-right'),
      ],
      legs: [add(body, [7.5, 18.5, 0], leg(1)), add(body, [-7.5, 18.5, 0], leg(-1))],
      tail: add(torsoGroup, [0, -11, -7.5], tail),
    }
  }, {
    voxelSize: size, propScale: 2,
    mouth: [0, 1.2, 11], chest: [0, 22, 11.5], grip: [0, 4, 12],
    special: createVoxelBipedProjectile({
      grid: hole, size, colors: ['#E4D6FF', '#7A5FA8', '#241A38'],
      joint: 'hand', origins: [[0.05, -1.55, 0.35]],
      range: 0.95, spin: 6.5,
    }),
  })
}
export function createBaalmonVoxelRig() {
  // Grade fina (voxel 0,036, propScale 2): feiticeiro alto e esguio da
  // referência composta oficial — máscara azul com gema vermelha e franja
  // loira espetada, fitas pretas longas esvoaçando, cachecol branco,
  // torso prateado canelado, manto enorme forrado de amuletos com
  // inscrições, manga direita branca gigante com tiras pretas, braço
  // esquerdo fino de prata segurando o chicote vermelho segmentado
  // (Dashenbian), calça branca folgada e botas pretas. Rig próprio: o
  // createPatamonFigureRig compartilhado segue intacto para os demais.
  const size = 0.036
  const white = '#F2EFE6'
  const whiteShade = '#D8D2C2'
  const silver = '#B9BFC9'
  const silverLight = '#E3E7ED'
  const silverDark = '#6E7684'
  const ink = '#23222B'
  const inkSoft = '#3A3947'
  const blue = '#2743A6'
  const blueDark = '#16265E'
  const blueLight = '#4A6BD8'
  const blond = '#F2C230'
  const blondShade = '#D99A1F'
  const red = '#C1272D'
  const redDark = '#7E1620'
  const amulet = '#D3BE94'
  const amuletLight = '#E2D2A8'
  const amuletDark = '#8A764F'
  const skin = '#C8A184'

  // Torso esguio: quadril de calça branca, cinturão preto com fivela,
  // abdômen e peito de prata canelada, pano vermelho no quadril
  // esquerdo e correntes cruzando o peito.
  const torso = new VoxelGrid()
  ellipsoid(torso, [0, 0, 0], [7, 5, 4.6], white)
  ellipsoid(torso, [0, -2.5, 0.4], [6.4, 3.4, 4.4], whiteShade)
  ellipsoid(torso, [0, 5.5, 0], [5.4, 5.2, 4], silverDark)
  ellipsoid(torso, [0, 11, 0], [6.6, 6, 4.6], silver)
  ellipsoid(torso, [0, 14.5, 0.4], [6, 3.6, 4.4], silverLight)
  // Caneluras horizontais da armadura.
  for (let y = 6.5; y <= 14.5; y += 2) {
    voxelLine(torso, [-4.6, y, 4.1], [4.6, y, 4.1], inkSoft, 0.42)
    voxelLine(torso, [-4.2, y + 0.9, 4.3], [4.2, y + 0.9, 4.3], silverLight, 0.32)
  }
  voxelLine(torso, [0, 6, 4.8], [0, 15, 4.8], silverDark, 0.5)
  for (const side of [-1, 1]) {
    ellipsoid(torso, [side * 6.6, 14.8, 0], [2.6, 3.2, 3.6], silver)
    voxelLine(torso, [side * 5.4, 16.6, 2.6], [side * 8, 13.4, 2.8], silverDark, 0.55)
    // Corrente diagonal do peito.
    for (let i = 0; i <= 6; i++) {
      torso.set(side * (1 + i * 0.85), 15.4 - i * 0.95, 4.9, i % 2 ? silverDark : silverLight)
    }
  }
  // Cinturão preto, fivela e tiras penduradas.
  ellipsoid(torso, [0, 3.2, 0], [6.9, 1.7, 5.1], ink)
  torso.box(-1.6, 2.2, 4.8, 1.6, 4.2, 5.4, silver)
  torso.box(-0.8, 2.8, 5.5, 0.8, 3.6, 5.7, ink)
  voxelLine(torso, [-4.5, 2.6, 4.6], [-5.6, -3.4, 4.2], ink, 0.7)
  voxelLine(torso, [3.8, 2.6, 4.7], [4.8, -2.6, 4.4], inkSoft, 0.65)
  // Pano vermelho amarrado no quadril esquerdo.
  ellipsoid(torso, [6.8, 2.4, 1.6], [2.2, 3.6, 3], red)
  voxelLine(torso, [7.6, 0.5, 2.6], [8.6, -5.5, 2.2], redDark, 1)
  voxelLine(torso, [6.4, 0.2, 3.4], [6.8, -4.6, 3.8], red, 0.85)
  torso.set(8.8, -6.4, 2.1, redDark).set(6.9, -5.5, 3.9, red)

  // Cachecol branco volumoso enrolado no pescoço, com a ponta caindo
  // sobre o peito e dobras marcadas.
  const scarf = new VoxelGrid()
  ellipsoid(scarf, [0, 0, 0], [7, 2.6, 5.4], white)
  ellipsoid(scarf, [0, 2, -0.6], [6, 2.5, 4.8], white)
  ellipsoid(scarf, [-2.8, -3.2, 3.9], [3.2, 3.8, 2.3], white)
  ellipsoid(scarf, [-2.6, -5.8, 4.2], [2.3, 3, 2], whiteShade)
  for (const side of [-1, 1]) {
    ellipsoid(scarf, [side * 6.3, -2.2, 1.6], [2.2, 4.2, 3.6], whiteShade)
    voxelLine(scarf, [side * 2, 2.8, 5.2], [side * 6.4, -0.6, 4.6], whiteShade, 0.5)
    voxelLine(scarf, [side * 1.2, -1.4, 6.4], [side * 4.4, -5.6, 6], whiteShade, 0.45)
  }
  voxelLine(scarf, [-5.8, 1.6, 5], [5.8, 1.2, 5.2], whiteShade, 0.5)

  // Cabeça pequena: máscara/capuz azul com gema vermelha na testa,
  // franja loira espetada saindo por baixo e rosto sombreado.
  const head = new VoxelGrid()
  ellipsoid(head, [0, 3.8, -0.4], [5.7, 6.2, 5.3], blue)
  ellipsoid(head, [0, 7, -0.8], [4.6, 3.6, 4.3], blueDark)
  ellipsoid(head, [0, 1.2, 2.2], [3.9, 3.2, 3.2], inkSoft)
  ellipsoid(head, [0, -0.8, 3.2], [2.8, 1.9, 2], inkSoft)
  // Faixa azul da máscara sobre os olhos, com a gema vermelha.
  voxelLine(head, [-4.4, 4.6, 3.4], [4.4, 4.6, 3.4], blueLight, 1.15)
  ellipsoid(head, [0, 5.4, 4.4], [1.25, 1.5, 0.9], red)
  head.set(0, 5.9, 5.3, '#FF8A7A')
  for (const side of [-1, 1]) {
    // Olho âmbar estreito sob a máscara.
    voxelLine(head, [side * 1.5, 3.3, 5], [side * 3.2, 3.7, 4.6], blond, 0.42)
    head.set(side * 2.4, 3.5, 5.2, ink)
    voxelLine(head, [side * 4.2, 6.8, 1.6], [side * 5.2, 9.4, 0.4], blueDark, 0.8)
    head.set(side * 5.4, 10.2, 0.1, blue)
  }
  // Franja loira espetada em volta do rosto.
  for (let i = -4; i <= 4; i++) {
    const x = i * 1.05
    const len = 4.6 - Math.abs(i) * 0.5
    voxelLine(head, [x, 3.1, 4.4 - Math.abs(i) * 0.34], [x * 1.14, 3.1 - len, 4.7 - Math.abs(i) * 0.34], i % 2 ? blondShade : blond, 0.62)
  }
  for (const side of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      voxelLine(head, [side * (4.3 + i * 0.5), 3.4 - i * 0.8, 2.2 - i * 1.5], [side * (5 + i * 0.5), -1.6 - i * 0.7, 2 - i * 1.5], i % 2 ? blond : blondShade, 0.7)
    }
  }
  voxelLine(head, [-1.1, -1.9, 5.2], [1.1, -1.9, 5.2], ink, 0.34)

  // Fitas pretas longas esvoaçando do capuz (assinatura), uma azul,
  // com pontas rasgadas e afiadas.
  const ribbons = new VoxelGrid()
  const ribbon = (points: readonly (readonly [number, number, number])[], color: string) => {
    for (let i = 0; i < points.length - 1; i++) {
      const [a, b] = [points[i], points[i + 1]]
      const taper = 1.15 - i * 0.16
      voxelLine(ribbons, a, b, color, taper)
      voxelLine(ribbons, [a[0], a[1] - 1.15, a[2] - 0.4], [b[0], b[1] - 1.15, b[2] - 0.4], color, taper * 0.9)
    }
    const tip = points[points.length - 1]
    ribbons.set(tip[0] + Math.sign(tip[0]) * 1.6, tip[1] + 0.4, tip[2], color)
    ribbons.set(tip[0] + Math.sign(tip[0]) * 1.2, tip[1] - 1.8, tip[2], color)
  }
  ribbon([[1.5, 8, -1.5], [7, 12.5, -3], [15, 14.5, -4.5], [23, 13.5, -5.5]], ink)
  ribbon([[-1.5, 8.4, -1.5], [-8, 13.5, -3.4], [-16.5, 15, -5], [-24, 13, -6]], ink)
  ribbon([[0.5, 8.8, -2.4], [5, 15.5, -5], [11, 16.5, -7], [17.5, 16.8, -8.5]], inkSoft)
  ribbon([[-0.8, 8.6, -2.6], [-5.5, 14.5, -5.4], [-11.5, 15.8, -7.6], [-17, 15.4, -9]], ink)
  ribbon([[2.6, 7.4, -0.6], [8.5, 9.6, -2.2], [15, 9.8, -3.6], [20.5, 8.6, -4.6]], blueDark)
  ribbon([[-2.8, 7.2, -0.8], [-9, 9.2, -2.6], [-15.5, 8.8, -4], [-20, 7.2, -5]], inkSoft)

  const jawGrid = new VoxelGrid()
  ellipsoid(jawGrid, [0, -0.8, 2.4], [2.7, 1.5, 2.6], inkSoft)
  ellipsoid(jawGrid, [0, -1.8, 1.2], [3.2, 1.4, 3], whiteShade)

  // Braço direito: manga branca gigante em sino, com tiras pretas
  // cruzadas, amuletos pendurados e barra desfiada escondendo a mão.
  const sleeveArm = () => {
    const grid = new VoxelGrid()
    ellipsoid(grid, [0, -1.5, 0], [3.6, 4.6, 3.8], silver)
    for (let i = 0; i <= 22; i++) {
      const t = i / 22
      const y = -3 - i
      const x = -2.2 - 5.2 * t
      const r = 3.2 + 4.4 * t
      ellipsoid(grid, [x, y, 0.6 + t * 1.6], [r, 2.1, r * 0.88], i % 4 === 3 ? '#CFC8B8' : '#E9E4D6')
    }
    // Tiras pretas cruzadas sobre a manga.
    for (const y of [-8, -13.5, -19, -23.5]) {
      const t = (-y - 3) / 22
      const x = -2.2 - 5.2 * t
      const r = 3.2 + 4.4 * t
      voxelRing(grid, [x, y, 0.6 + t * 1.6], [r + 0.5, (r + 0.5) * 0.88], ink)
    }
    voxelLine(grid, [-3.4, -6, 4.6], [-9.6, -22, 7.4], ink, 0.72)
    voxelLine(grid, [-8.8, -7, 5.4], [-4.2, -23, 8], inkSoft, 0.72)
    // Amuletos de papel presos nas tiras.
    for (const [x, y, z] of [[-5.4, -11, 6.4], [-8.6, -16.5, 7.6], [-6.2, -20.5, 8.4], [-11, -21, 6.8]] as const) {
      grid.box(x - 1.5, y - 2.2, z, x + 1.5, y + 1.4, z + 0.5, amuletLight)
      grid.box(x - 1.5, y + 0.9, z + 0.6, x + 1.5, y + 1.4, z + 0.7, amuletDark)
      voxelLine(grid, [x - 0.7, y + 0.5, z + 0.7], [x + 0.7, y + 0.5, z + 0.7], inkSoft, 0.26)
      voxelLine(grid, [x, y - 1.6, z + 0.7], [x, y + 0.4, z + 0.7], inkSoft, 0.28)
    }
    // Barra desfiada e mãozinha escura aparecendo.
    for (let dx = -7; dx <= 7; dx += 2) {
      grid.set(-6 + dx, -27.4 - (Math.abs(dx) % 3), 2.2 + Math.abs(dx) * 0.42, whiteShade)
    }
    ellipsoid(grid, [-5.2, -26.4, 5.4], [1.7, 2.4, 1.8], inkSoft)
    return grid
  }

  // Braço esquerdo fino de prata segmentada, com pano vermelho no
  // ombro, mão de garras e o chicote vermelho segmentado na mão.
  const whipArm = () => {
    const grid = new VoxelGrid()
    ellipsoid(grid, [0, -1.5, 0], [3.4, 4.2, 3.6], silverLight)
    ellipsoid(grid, [1.8, -4.6, 1.8], [2, 3, 2.4], red)
    voxelLine(grid, [2.6, -6.4, 2.4], [3.6, -11, 2.8], redDark, 0.9)
    for (let i = 0; i <= 20; i++) {
      const t = i / 20
      const x = 1.2 + 3.4 * Math.sin(t * Math.PI * 0.72)
      const y = -4 - i * 1.02
      const r = 2 - 0.75 * t
      ellipsoid(grid, [x, y, 0.8 + t * 2.2], [r, 1.9, r], i % 3 === 2 ? silverDark : silver)
      if (i % 4 === 3) voxelRing(grid, [x, y, 0.8 + t * 2.2], [r + 0.45, r + 0.45], inkSoft)
    }
    // Mão escura de dedos longos segurando o cabo.
    ellipsoid(grid, [4.4, -25.4, 3.4], [2.1, 2.6, 2.2], inkSoft)
    for (const dx of [-1.5, 0, 1.5]) {
      voxelLine(grid, [4.4 + dx, -27, 4.6], [4.8 + dx * 1.25, -30.4, 5.6], ink, 0.55)
    }
    // Dashenbian: chicote vermelho segmentado saindo da mão para o
    // lado, com anéis pretos e ponta afiada.
    for (let i = 0; i <= 17; i++) {
      const t = i / 17
      const x = 5.4 + 18 * t
      const y = -26.2 + 2.6 * Math.sin(t * Math.PI * 0.85)
      const z = 4.2 + 1.6 * t
      ellipsoid(grid, [x, y, z], [1.55 - 0.6 * t, 1.35 - 0.5 * t, 1.35 - 0.5 * t], i % 3 === 2 ? redDark : red)
      if (i % 3 === 1) grid.set(x, y + 1.15 - 0.45 * t, z, ink)
    }
    grid.set(24.9, -24.4, 6, redDark).set(26.2, -24.1, 6.1, red)
    ellipsoid(grid, [4.6, -26, 4], [1.5, 1.5, 1.5], amuletDark)
    return grid
  }

  // Perna de calça branca folgada com tiras pretas, barra sobre a
  // bota preta de cano alto e bico para a frente.
  const leg = (side: number) => {
    const grid = new VoxelGrid()
    ellipsoid(grid, [0, -3, 0], [5.4, 7, 5.2], white)
    ellipsoid(grid, [side * 0.7, -11, 0.5], [5.8, 6.4, 5.4], white)
    ellipsoid(grid, [side * 0.9, -17.5, 0.8], [5, 4.6, 4.8], whiteShade)
    voxelLine(grid, [side * 3.4, -4, 4.6], [side * 1.2, -15, 5.4], whiteShade, 0.55)
    voxelLine(grid, [-side * 2.8, -6, 4.8], [-side * 0.6, -17, 5.2], whiteShade, 0.5)
    // Tiras pretas amarradas na coxa e na canela.
    voxelRing(grid, [side * 0.4, -8.6, 0.4], [6, 5.6], ink)
    voxelRing(grid, [side * 0.9, -15.8, 0.8], [5.4, 5.1], inkSoft)
    voxelLine(grid, [side * 5.6, -8.6, 2.6], [side * 7.2, -13, 3.2], ink, 0.6)
    // Bota preta.
    ellipsoid(grid, [side * 0.9, -21.4, 0.8], [3.9, 3.6, 4.2], inkSoft)
    ellipsoid(grid, [side * 0.9, -24.6, 2.6], [3.7, 2.2, 5.4], ink)
    ellipsoid(grid, [side * 0.9, -24.9, 6.4], [3.3, 1.6, 3], ink)
    grid.box(side * 0.9 - 3.4, -26.6, -2.6, side * 0.9 + 3.4, -25.9, 8.6, ink)
    voxelLine(grid, [side * 0.9 - 2.6, -22.8, 5.6], [side * 0.9 + 2.6, -22.8, 5.6], silverDark, 0.45)
    for (let i = 0; i < 3; i++) {
      voxelLine(grid, [side * 0.9 - 1.8, -20.6 - i * 1.7, 4.9], [side * 0.9 + 1.8, -21.4 - i * 1.7, 5.1], silver, 0.34)
    }
    return grid
  }

  // Painel do manto: asa crescente enorme atrás do corpo, branco por
  // fora e forrado de amuletos com inscrições por dentro, com franja
  // preta espetada na borda inferior.
  const capePanel = (side: number) => {
    const grid = new VoxelGrid()
    for (let i = 0; i <= 21; i++) {
      const x = side * i
      const top = 5 - 0.34 * i - 0.013 * i * i
      const bottom = -3 - 2.9 * i + 0.06 * i * i
      const z = -Math.floor(i * 0.16)
      for (let y = Math.ceil(bottom); y <= top; y++) {
        grid.set(x, y, z - 1, y > top - 2.4 ? white : whiteShade)
        grid.set(x, y, z, amulet)
        // Inscrições dos amuletos: tracinhos escuros determinísticos.
        if ((i * 7 + y * 3) % 17 === 0) grid.set(x, y, z + 1, amuletDark)
        if ((i * 5 - y * 7) % 19 === 0) grid.set(x, y, z + 1, inkSoft)
      }
      // Borda superior branca e franja preta espetada embaixo.
      grid.set(x, top + 0.6, z, white)
      if (i % 2 === 0 && i > 2) {
        voxelLine(grid, [x, bottom, z], [x + side * 0.7, bottom - 3.4, z - 0.4], ink, 0.5)
      }
    }
    // Amuletos grandes retangulares presos no forro.
    for (const [i, y] of [[6, -13], [11, -22], [16, -28], [19, -30], [9, -8], [14, -17]] as const) {
      const x = side * i
      const z = -Math.floor(i * 0.16) + 1.2
      grid.box(x - 1.3, y - 2.2, z, x + 1.3, y + 1.5, z + 0.5, amuletLight)
      grid.box(x - 1.3, y + 1, z + 0.6, x + 1.3, y + 1.5, z + 0.7, amuletDark)
      voxelLine(grid, [x - 0.7, y + 0.5, z + 0.8], [x + 0.7, y + 0.5, z + 0.8], inkSoft, 0.26)
      voxelLine(grid, [x, y - 2, z + 0.8], [x, y + 0.6, z + 0.8], inkSoft, 0.3)
    }
    return grid
  }

  // Painel central das costas, descendo até perto do chão com a
  // barra de amuletos.
  const backPanel = new VoxelGrid()
  for (let y = 0; y >= -38; y--) {
    const t = -y / 38
    const half = 6.5 + 5.5 * Math.sin(t * Math.PI * 0.82)
    const z = -2 - Math.floor(t * 4)
    backPanel.box(-half, y, z, half, y, z, y % 9 === 0 ? whiteShade : white)
    backPanel.box(-half, y, z + 1, half, y, z + 1, amulet)
    if (y % 4 === 0) {
      backPanel.set(-half + 2, y, z + 2, amuletDark).set(half - 2, y, z + 2, inkSoft)
      backPanel.set(0, y, z + 2, amuletDark)
    }
    if (y % 6 === 0 && y < -12) {
      backPanel.box(-half + 1.5, y - 2.4, z - 1, -half + 4.2, y + 1.2, z - 0.5, amuletLight)
      backPanel.box(half - 4.2, y - 2.4, z - 1, half - 1.5, y + 1.2, z - 0.5, amuletLight)
      backPanel.set(-half + 2.8, y - 0.6, z - 1.4, inkSoft).set(half - 2.8, y - 0.6, z - 1.4, inkSoft)
    }
    backPanel.set(0, y, z - 1, whiteShade)
  }
  for (let dx = -10; dx <= 10; dx += 2.5) {
    backPanel.box(dx - 1.1, -41.6, -5, dx + 1.1, -38.4, -4.4, amuletLight)
    backPanel.set(dx, -40, -4.2, inkSoft)
  }

  // Kamiuchi: raio dourado do chicote cercado de amuletos em chamas.
  const kamiuchi = new VoxelGrid()
  const bolt: readonly (readonly [number, number])[] = [[3, 7], [0.5, 2.5], [3.4, 2.2], [-0.5, -3], [2.2, -2.8], [-2.6, -7.5]]
  for (let i = 0; i < bolt.length - 1; i++) {
    voxelLine(kamiuchi, [bolt[i][0], bolt[i][1], 0], [bolt[i + 1][0], bolt[i + 1][1], 0], '#FFD94A', 1.35)
    voxelLine(kamiuchi, [bolt[i][0], bolt[i][1], 1], [bolt[i + 1][0], bolt[i + 1][1], 1], '#FFF6D8', 0.7)
  }
  for (const [x, y] of [[-5.5, 4.5], [6, 0.5], [-5, -3.5], [4.5, -6]] as const) {
    kamiuchi.box(x - 1.4, y - 2.2, -0.4, x + 1.4, y + 1.6, 0.2, amuletLight)
    kamiuchi.box(x - 1.4, y + 1, 0.3, x + 1.4, y + 1.6, 0.5, red)
    kamiuchi.set(x, y - 0.6, 0.6, inkSoft)
  }
  ellipsoid(kamiuchi, [0, 0, -1.6], [3.4, 5.4, 1.6], '#F39E4A')

  return createVoxelBipedRig((body, add) => {
    const torsoGroup = add(body, [0, 30, 0], torso)
    named(add(torsoGroup, [0, 18.2, 0.6], scarf), 'scarf')
    const headGroup = add(torsoGroup, [0, 23.6, 0.8], head)
    named(add(headGroup, [0, 0, 0], ribbons), 'ribbons')
    const jaw = add(headGroup, [0, -2.2, 1.6], jawGrid)
    return {
      torso: torsoGroup,
      head: headGroup,
      jaw,
      arms: [
        named(add(torsoGroup, [8, 15.4, 1.2], whipArm()), 'whip-arm-left'),
        named(add(torsoGroup, [-8, 15.4, 1.2], sleeveArm()), 'sleeve-right'),
      ],
      legs: [add(body, [4.8, 27.5, 0], leg(1)), add(body, [-4.8, 27.5, 0], leg(-1))],
      wings: [
        named(add(torsoGroup, [6.2, 16.8, -4.2], capePanel(1)), 'cape-left'),
        named(add(torsoGroup, [-6.2, 16.8, -4.2], capePanel(-1)), 'cape-right'),
      ],
      tail: named(add(torsoGroup, [0, 15.5, -4.6], backPanel), 'cape-back'),
    }
  }, {
    voxelSize: size, propScale: 2,
    mouth: [0, 0.5, 8], chest: [0, 30, 10], grip: [0, 6, 10],
    special: createVoxelBipedProjectile({
      grid: kamiuchi, size, colors: ['#FFF6D8', '#FFD94A', '#C1272D'],
      joint: 'hand', origins: [[0.55, -1.15, 0.3]],
      range: 0.95, spin: 1.2,
    }),
  })
}
export const createBastemonVoxelRig = () => createPatamonFigureRig(bastemon)
export const createKyukimonVoxelRig = () => createPatamonFigureRig(kyukimon)
