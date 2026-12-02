import { createVoxelBipedRig } from './voxelBipedRig'
import { createVoxelBipedProjectile } from './voxelBipedProjectile'
import { VoxelGrid } from './voxelBuilder'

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

export const createPrairiemonVoxelRig = () => createPatamonFigureRig(prairiemon)
export const createBaalmonVoxelRig = () => createPatamonFigureRig(baalmon)
export const createBastemonVoxelRig = () => createPatamonFigureRig(bastemon)
export const createKyukimonVoxelRig = () => createPatamonFigureRig(kyukimon)
