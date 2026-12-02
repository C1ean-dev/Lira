import { createVoxelBipedRig } from './voxelBipedRig'
import { createVoxelBipedProjectile } from './voxelBipedProjectile'
import { VoxelGrid } from './voxelBuilder'

const dark = '#302A42'
const gold = '#D9A347'
const bright = '#F7D182'
const ivory = '#F5EBDA'
const silver = '#BAC9D1'
const steel = '#60748A'
const teal = '#5AD2CB'

interface KnightDesign {
  kind: 'jackal' | 'fox' | 'leopard'
  size: number
  base: string
  shade: string
  armor: string
  highlight: string
  gem: string
  energy: readonly [core: string, mid: string, edge: string]
}

const anubismon: KnightDesign = {
  kind: 'jackal', size: 0.078, base: '#344253', shade: '#263047',
  armor: '#BA894F', highlight: bright, gem: teal,
  energy: ['#FFF8DA', '#EFC373', '#7F75BF'],
}
const kuzuhamon: KnightDesign = {
  kind: 'fox', size: 0.079, base: '#664B77', shade: '#463A64',
  armor: '#9A79A8', highlight: '#E5D6E7', gem: '#DE70B0',
  energy: ['#FFF4FA', '#D492E5', '#7557AC'],
}
const leopardmon: KnightDesign = {
  kind: 'leopard', size: 0.081, base: '#926642', shade: '#574657',
  armor: '#AE894D', highlight: '#E2C387', gem: '#86CF9D',
  energy: ['#FFF7E4', '#DDB06B', '#AF665A'],
}

function knightTorso(d: KnightDesign) {
  const grid = new VoxelGrid()
    .box(-3, 0, -2, 3, 8, 2, d.base)
    .box(-4, 5, -2, 4, 9, 2, d.armor)
    .box(-3, 6, 3, 3, 8, 3, d.highlight)
    .box(-2, 4, 3, 2, 6, 3, d.armor)
    .box(-1, 4, 4, 1, 7, 4, d.shade)
    .box(-3, 0, 3, 3, 1, 3, d.armor)
    .box(-1, 1, 4, 1, 1, 4, d.highlight)
    .box(-2, 9, -1, 2, 10, 1, d.base)
    .set(0, 6, 4, d.gem)
  if (d.kind === 'fox') {
    grid.box(-3, -4, 2, 3, 0, 3, d.shade)
    grid.box(-2, -6, 2, 2, -2, 3, d.base)
    grid.box(-1, -5, 4, 1, 2, 4, d.armor)
    grid.set(0, -4, 4, d.gem)
  }
  for (const side of [-1, 1]) {
    grid.box(side * 3, 3, 2, side * 3, 5, 3, d.shade)
    grid.set(side * 3, 7, 3, d.armor)
    grid.set(side * 2, 2, 3, d.kind === 'leopard' ? dark : d.highlight)
  }
  return grid
}

function knightHead(d: KnightDesign) {
  const grid = new VoxelGrid()
    .box(-3, 1, -3, 3, 5, 2, d.armor)
    .box(-2, 5, -2, 2, 6, 2, d.highlight)
    .box(-2, 1, 3, 2, 4, 3, d.kind === 'fox' ? ivory : d.base)
    .box(-1, 1, 4, 1, 2, d.kind === 'jackal' ? 6 : 4, d.base)
    .set(0, 2, d.kind === 'jackal' ? 6 : 4, dark)
    .set(0, 5, 3, d.gem)
  for (const side of [-1, 1]) {
    grid.clear(side * 3, 5, -3)
    grid.box(side, 3, 4, side * 2, 4, 4, dark)
    grid.set(side, 3, 4, d.gem).set(side * 2, 4, 4, d.highlight)
    grid.box(side * 2, 4, -2, side * 3, 6, -1, d.armor)
    if (d.kind === 'jackal') {
      grid.box(side * 3, 5, -2, side * 3, 9, -1, d.base)
      grid.box(side * 3, 7, 0, side * 3, 9, 0, d.highlight)
      grid.set(side * 3, 10, -2, d.base)
      grid.box(side * 3, 1, -2, side * 4, 3, 0, d.armor)
    } else if (d.kind === 'fox') {
      grid.box(side * 3, 5, -2, side * 4, 8, -1, d.highlight)
      grid.set(side * 4, 8, -1, d.gem)
      grid.box(side * 3, -2, -3, side * 4, 3, -2, d.shade)
      grid.set(side * 2, 2, 4, '#BE6795')
    } else {
      grid.box(side * 3, 5, -1, side * 4, 7, 0, gold)
      grid.box(side * 4, 3, -2, side * 4, 5, 1, d.shade)
      grid.set(side * 2, 5, 2, dark)
      grid.set(side * 3, 2, 2, dark)
      grid.set(side * 2, 1, 4, ivory)
    }
  }
  return grid
}

function knightArm(d: KnightDesign, side: number) {
  const grid = new VoxelGrid()
    .box(-1, -4, -1, 1, 1, 1, d.base)
    .box(-2, -1, -2, 2, 2, 2, d.armor)
    .box(side, 1, -1, side * 3, 2, 1, d.highlight)
    .box(-1, -7, -1, 1, -4, 2, d.shade)
    .box(-2, -7, 0, 2, -4, 2, d.armor)
    .box(-1, -7, 2, 1, -6, 3, d.highlight)
    .set(0, -5, 3, d.gem)
  if (side === 1 && d.kind === 'fox') {
    grid.box(2, -10, 2, 2, 8, 2, steel)
    grid.box(2, -8, 3, 2, 7, 3, d.armor)
    grid.box(0, 7, 2, 4, 8, 2, d.highlight)
    grid.box(1, 9, 2, 3, 10, 2, d.highlight)
    grid.set(2, 9, 3, d.gem)
  }
  if (side === 1 && d.kind === 'leopard') {
    grid.box(1, -7, 2, 2, -5, 3, d.shade)
    grid.box(0, -6, 3, 3, -6, 4, bright)
    grid.box(1, -6, 4, 1, -5, 11, silver)
    grid.box(1, -5, 7, 1, -5, 12, ivory)
  }
  return grid
}

function knightLeg(d: KnightDesign, side: number) {
  const grid = new VoxelGrid()
    .box(-2, -4, -2, 2, 0, 1, d.base)
    .box(-1, -7, -1, 1, -4, 2, d.armor)
    .box(-1, -6, 3, 1, -4, 3, d.highlight)
    .box(-2, -8, -2, 2, -6, 2, d.shade)
    .box(-2, -8, 2, 2, -7, 4, d.armor)
    .set(side * 2, -6, 2, d.gem)
  if (d.kind === 'leopard') grid.set(side * 2, -2, 1, dark).set(-side, -3, 2, dark)
  return grid
}

function jackalWing(side: number) {
  const grid = new VoxelGrid()
  for (let x = 0; x <= 9; x++) {
    const y = Math.floor(x * 0.66)
    const z = -Math.floor(x / 3)
    grid.box(side * x, y - 4 + x % 3, z, side * x, y, z, silver)
    grid.set(side * x, y, z, ivory)
    grid.set(side * x, y - 4 + x % 3, z, '#637FAD')
    if (x > 0 && x % 3 === 0) grid.box(side * x, y - 2, z + 1, side * x, y, z + 1, bright)
  }
  return grid
}

function knightBack(d: KnightDesign) {
  const grid = new VoxelGrid()
  if (d.kind === 'fox') {
    for (let y = 0; y >= -11; y--) {
      const edge = Math.min(6, 3 + Math.floor(-y / 3))
      grid.box(-edge, y, 0, edge, y, 0, d.base)
      grid.set(-edge, y, -1, d.highlight).set(edge, y, -1, d.highlight)
      grid.set(0, y, -1, d.shade)
    }
  } else {
    grid.box(-1, -1, -4, 1, 1, 0, d.base)
      .box(0, 0, -7, 0, 2, -4, d.armor)
      .box(0, 2, -9, 0, 3, -7, d.shade)
      .set(0, 4, -9, d.highlight)
  }
  return grid
}

function knightEffect(d: KnightDesign) {
  const [core, mid, edge] = d.energy
  const grid = new VoxelGrid()
  if (d.kind === 'jackal') {
    for (let y = -3; y <= 4; y++) {
      const width = Math.floor((4 - y) / 2)
      grid.box(-width, y, -width, width, y, width, y % 2 === 0 ? mid : edge)
      grid.set(0, y, width, core)
    }
  } else if (d.kind === 'fox') {
    for (let x = -4; x <= 4; x++) {
      for (let y = -4; y <= 4; y++) {
        const manhattan = Math.abs(x) + Math.abs(y)
        if (manhattan === 4 || manhattan === 5) grid.set(x, y, 0, manhattan === 4 ? core : mid)
      }
    }
    grid.box(-1, -1, 1, 1, 1, 1, edge)
  } else {
    for (let x = -4; x <= 4; x++) {
      const y = 2 - Math.floor(x * x / 6)
      grid.box(x, y - 1, -1, x, y, 1, mid).set(x, y, 1, core)
      if (x % 2 === 0) grid.set(x, y - 2, -1, edge)
    }
  }
  return grid
}

function createPatamonKnightRig(d: KnightDesign) {
  return createVoxelBipedRig((body, add) => {
    const torso = add(body, [0, 8.5, 0], knightTorso(d))
    const head = add(torso, [0, 10.2, 0.55], knightHead(d))
    const jaw = add(head, [0, 0.55, 1.1], new VoxelGrid()
      .box(-2, -1, 0, 2, 0, 3, d.shade)
      .box(-1, -1, 2, 1, 0, d.kind === 'jackal' ? 4 : 3, d.armor))
    return {
      torso, head, jaw,
      arms: [add(torso, [4.45, 8, 0.25], knightArm(d, 1)), add(torso, [-4.45, 8, 0.25], knightArm(d, -1))],
      legs: [add(body, [2.95, 8.5, 0], knightLeg(d, 1)), add(body, [-2.95, 8.5, 0], knightLeg(d, -1))],
      tail: add(torso, [0, d.kind === 'fox' ? 8.8 : 1.6, -3.45], knightBack(d)),
      wings: d.kind === 'jackal' ? [
        add(torso, [2.6, 8.1, -3.7], jackalWing(1)), add(torso, [-2.6, 8.1, -3.7], jackalWing(-1)),
      ] : undefined,
    }
  }, {
    voxelSize: d.size, mouth: [0, 0.5, 8.3], chest: [0, 14.1, 9.65], grip: [0, 3.8, 9.8],
    special: createVoxelBipedProjectile({
      grid: knightEffect(d), size: d.size, colors: d.energy,
      joint: d.kind === 'jackal' ? 'torso' : 'hand',
      origins: d.kind === 'jackal' ? [[0, 0.57, 0.58]] : [[0.1, -0.49, 0.41]],
      range: 0.89, spin: d.kind === 'leopard' ? 4 : 0.8,
    }),
  })
}

export const createAnubismonVoxelRig = () => createPatamonKnightRig(anubismon)
export const createKuzuhamonVoxelRig = () => createPatamonKnightRig(kuzuhamon)
export const createLeopardmonVoxelRig = () => createPatamonKnightRig(leopardmon)

export function createValdurmonVoxelRig() {
  const size = 0.075
  const down = '#B6CADD'
  const grey = '#7E9CB5'
  const indigo = '#526FBE'
  const wing = (side: number) => {
    const grid = new VoxelGrid()
    for (let tier = 0; tier < 3; tier++) {
      const length = 14 - tier * 2
      for (let x = 0; x <= length; x++) {
        const y = Math.floor(x * (0.68 - tier * 0.25)) - tier * 3
        const z = -Math.floor(x / 4) - tier
        const bottom = y - Math.min(x + 1, 4) + (x > 6 ? x % 3 : 0)
        grid.box(side * x, bottom, z, side * x, y, z, down)
        grid.set(side * x, y, z, ivory)
        grid.set(side * x, bottom, z, tier === 1 ? indigo : grey)
        if (x > 0 && x % 4 === 0) grid.box(side * x, bottom, z + 1, side * x, y, z + 1, down)
      }
    }
    return grid
  }
  return createVoxelBipedRig((body, add) => {
    const torso = add(body, [0, 6.5, 0], new VoxelGrid()
      .box(-3, 0, -3, 3, 8, 2, down)
      .box(-2, 1, 3, 2, 7, 3, ivory)
      .box(-1, 3, 4, 1, 6, 4, ivory)
      .box(-3, 5, -4, 3, 7, -3, grey)
      .box(-2, 8, -1, 2, 11, 2, down)
      .box(0, 3, 4, 0, 5, 4, indigo)
      .set(0, 6, 4, teal))
    const head = add(torso, [0, 10.5, 1.0], new VoxelGrid()
      .box(-2, 0, -3, 2, 5, 2, ivory)
      .box(-2, 1, 3, 2, 3, 4, gold)
      .box(-1, 2, 4, 1, 3, 6, bright)
      .box(0, 0, 6, 0, 2, 7, gold)
      .box(-1, 5, -4, 1, 6, -2, indigo)
      .box(0, 6, -5, 0, 8, -4, down)
      .set(0, 9, -5, teal)
      .box(-2, 3, 2, -2, 4, 3, dark)
      .box(2, 3, 2, 2, 4, 3, dark)
      .set(-2, 4, 3, teal).set(2, 4, 3, teal))
    const jaw = add(head, [0, 0.6, 1.35], new VoxelGrid()
      .box(-1, -1, 0, 1, 0, 4, gold)
      .box(0, -1, 3, 0, 0, 5, bright))
    const talon = () => new VoxelGrid()
      .box(-1, -5, -1, 1, 0, 1, grey)
      .box(-2, -6, -1, 2, -5, 2, gold)
      .set(-2, -6, 3, ivory).set(0, -6, 4, ivory).set(2, -6, 3, ivory)
    const smallWing = (side: number) => new VoxelGrid()
      .box(-1, -3, -1, 1, 0, 1, down)
      .box(side, -4, -1, side * 2, -2, 2, ivory)
      .box(side * 2, -5, 0, side * 2, -3, 2, grey)
    const tail = new VoxelGrid()
    for (let side = -3; side <= 3; side++) {
      const end = -11 + Math.abs(side)
      tail.box(side, -1, end, side, 0, -2, down)
      tail.box(side, 0, end, side, 0, end + 2, indigo)
      tail.set(side, 1, end + 1, ivory)
    }
    return {
      torso, head, jaw,
      arms: [add(torso, [3.1, 5.7, 0.9], smallWing(1)), add(torso, [-3.1, 5.7, 0.9], smallWing(-1))],
      legs: [add(body, [2.55, 6.5, 0], talon()), add(body, [-2.55, 6.5, 0], talon())],
      wings: [add(torso, [2.9, 8, -3.45], wing(1)), add(torso, [-2.9, 8, -3.45], wing(-1))],
      tail: add(torso, [0, 2, -2.5], tail),
    }
  }, {
    voxelSize: size, mouth: [0, 0.55, 9.1], chest: [0, 12.2, 10.4], grip: [0, 3.5, 8.9],
    special: createVoxelBipedProjectile({
      grid: new VoxelGrid()
        .box(-1, -1, -3, 1, 1, 4, '#93CDEA')
        .box(0, 0, -2, 0, 0, 7, '#FFF4D8')
        .box(-3, 0, 2, 3, 0, 3, '#E4F2FA')
        .box(0, -3, 2, 0, 3, 3, '#FFEFCD')
        .set(-2, 2, 2, '#91B7E4').set(2, -2, 2, '#91B7E4'),
      size, colors: ['#FFF6DF', '#A0D5F7', '#677CCA'], joint: 'torso',
      origins: [[0, 0.67, 0.61]], range: 0.9, spin: 1.4,
    }),
  })
}
