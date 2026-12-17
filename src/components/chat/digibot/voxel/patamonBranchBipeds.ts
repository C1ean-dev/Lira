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
export const createBaalmonVoxelRig = () => createPatamonFigureRig(baalmon)
export const createBastemonVoxelRig = () => createPatamonFigureRig(bastemon)
export const createKyukimonVoxelRig = () => createPatamonFigureRig(kyukimon)
