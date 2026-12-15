import { Group } from 'three'
import { VoxelGrid } from './voxelBuilder'
import { ellipsoid, named, voxelLine, voxelRing } from './voxelSculpt'
import { createVoxelWolfRig } from './voxelWolfRig'

type Serpent = 'sea' | 'mega' | 'metal' | 'air'

const serpents = {
  sea: { skin: '#0F7E94', light: '#35A9BC', dark: '#0A4F66', belly: '#F2F5F4', shell: '#F5C518', trim: '#FF9E1B', fin: '#0B5E73' },
  mega: { skin: '#C42947', light: '#F05E64', dark: '#8A2443', belly: '#F4E5CC', shell: '#765A9D', trim: '#C2C7E4', fin: '#BA6F95' },
  metal: { skin: '#D29A36', light: '#F9D773', dark: '#8F612C', belly: '#6A5D91', shell: '#DFA33C', trim: '#FFEB9B', fin: '#9874BA' },
  air: { skin: '#526FAF', light: '#8199D2', dark: '#49507E', belly: '#AAB5D0', shell: '#DDD4BB', trim: '#FFF6DA', fin: '#D55343' },
}

function serpentBody(kind: Serpent) {
  const p = serpents[kind]
  const grid = new VoxelGrid()
  for (let step = 0; step <= 64; step++) {
    const t = step / 64
    const angle = (-0.1 + t * 1.72) * Math.PI
    const x = Math.round(Math.cos(angle) * (5.8 + t))
    const y = Math.round(2.5 + 12 * t ** 3.5)
    const z = Math.round(Math.sin(angle) * 7.4)
    const radius = 1.55 + 1.7 * t
    const band = Math.floor(step / 4)
    const redBand = kind === 'sea' && [10, 11, 32, 33, 54, 55].includes(step)
    const color = redBand ? '#D92B1F'
      : kind === 'sea' ? (step % 16 === 0 ? p.light : p.skin)
      : kind === 'metal' && step % 4 === 0 ? p.dark : band % 3 === 1 ? p.light : p.skin
    ellipsoid(grid, [x, y, z], [radius, Math.min(y + 0.15, radius), radius], color)
    const bellyColor = kind === 'sea' && step % 4 === 0 ? '#C9D4D6' : p.belly
    ellipsoid(grid, [x, y - 1, z + 0.5], [radius * 0.69, radius * 0.8, radius * 0.91], bellyColor)
    if (kind === 'sea' && step % 8 === 4 && step > 8 && step < 56) {
      grid.set(x, y + radius, z, p.dark)
      grid.set(x, y + radius + 1, z - 1, p.dark)
      grid.set(x, y + radius + 2, z - 2, p.dark)
    }
    if ((kind === 'mega' || kind === 'air') && step % 4 === 0) {
      grid.set(x, y + radius, z, p.dark)
      grid.set(x, y + radius + 1, z - 1, p.fin)
    }
  }
  return grid
}

function serpentSkull(kind: Serpent) {
  const p = serpents[kind]
  if (kind === 'sea') {
    const skull = ellipsoid(new VoxelGrid(), [0, 1, 0], [3.8, 3.4, 4.2], p.shell)
    ellipsoid(skull, [0, 0.2, 4.5], [2.6, 2, 4.8], p.shell)
    ellipsoid(skull, [0, -0.3, 8.2], [1.7, 1.3, 2.2], p.trim)
    ellipsoid(skull, [0, 4, 0.5], [1.6, 1.2, 3.5], '#1A1A22')
    voxelLine(skull, [0, 4, -1], [0, 8, -4], p.shell, 1)
    voxelLine(skull, [0, 4, 1.5], [0, 7, -1.5], p.shell, 1)
    skull.set(-1, 0, 9.5, '#1A1A22').set(1, 0, 9.5, '#1A1A22')
    for (const side of [-1, 1]) {
      for (let i = 0; i <= 4; i++) {
        skull.box(side * (3 + i), 0, -2, side * (3 + i), 4 - Math.abs(i - 1), -1, p.shell)
      }
      voxelLine(skull, [side * 3, 4, -2], [side * 7, 6, -3], p.shell, 1)
      skull.box(side * 3, 1, 3, side * 4, 3, 4, '#1A1A22')
        .set(side * 4, 2, 4, '#2E7FD9')
        .set(side * 4, 3, 4, '#BFE3FF')
        .set(side * 3, 2, 4, '#2E7FD9')
      for (let t = 0; t < 3; t++) skull.set(side * 2, -2, 5 + t * 2, '#FFFFFF')
    }
    return skull
  }
  const skull = ellipsoid(new VoxelGrid(), [0, 1, 0], [4.6, 4, 4.5], p.shell)
  ellipsoid(skull, [0, 0.1, 4], [3.6, 2.6, 4.3], p.skin)
  ellipsoid(skull, [0, 2.3, 2.1], [3.7, 2.2, 4], p.shell)
  for (const side of [-1, 1]) {
    voxelLine(skull, [side * 2, 2, -1], [side * 4, 4, -3], p.trim, 1)
    voxelLine(skull, [side * 3, 0, 2], [side * 5, 2, -3], p.fin, 1)
    skull.box(side * 3, 1, 3, side * 4, 2, 4, '#22263E')
      .set(side * 4, 1, 4, kind === 'metal' ? '#FF5756' : '#EDC34C')
      .set(side * 4, 2, 4, '#FFF1C3')
  }
  return skull
}

function seaWing(side: number, kind: Serpent) {
  const p = serpents[kind]
  const wing = new VoxelGrid()
  const span = kind === 'air' ? 13 : 5
  for (let x = 0; x <= span; x++) {
    const progress = x / span
    const top = Math.floor(x * 0.48)
    const depth = Math.round((kind === 'air' ? 8 : 4) * Math.sin(progress * Math.PI * 0.92)) + 1
    const front = -Math.floor(x * 0.45)
    wing.box(side * x, top - 1, front - depth, side * x, top, front, p.fin)
      .set(side * x, top, front, kind === 'sea' ? p.dark : p.trim)
      .set(side * x, top, front - depth, p.dark)
    if (kind === 'air' && x % 2 === 0) {
      voxelLine(wing, [side * x, top, front - 1], [side * (x + 1), top - 2, front - depth - 2], p.light)
    }
  }
  return wing
}

function tailFin(side: number, color: string, trim: string) {
  const grid = new VoxelGrid()
  for (let x = 0; x <= 7; x++) {
    const sweep = -Math.floor(x * 0.75)
    const width = Math.max(0, 3 - Math.floor(x / 2))
    grid.box(side * x, 0, sweep - width, side * x, 0, sweep + width, color)
    grid.set(side * x, 1, sweep + width, trim)
  }
  return grid
}

function createSeaSerpentRig(kind: Serpent) {
  const p = serpents[kind]
  const size = kind === 'air' ? 0.079 : 0.077
  const colors: readonly [string, string, string] = kind === 'mega'
    ? ['#FFFFFF', '#F3D463', '#6C8FED'] : ['#FFFFFF', '#76D9F0', p.fin]
  const tailColor = kind === 'sea' ? '#D92B1F' : p.fin
  const tailTrim = kind === 'sea' ? '#8F1D14' : p.trim
  const tail = tailFin(1, tailColor, tailTrim)
  for (const cell of tailFin(-1, tailColor, tailTrim).toCells()) tail.set(cell.x, cell.y, cell.z, cell.color)
  const javelin = new VoxelGrid()
  voxelLine(javelin, [0, 1, 1], [0, 5, 4], p.trim, 1)
  voxelLine(javelin, [0, 5, 4], [0, 4, 6], p.shell, 1)
  voxelLine(javelin, [0, 4, 6], [0, 8, 10], p.trim)
  const muzzle = new VoxelGrid()
    .box(-2, -1, -2, 2, 2, 1, p.dark)
    .box(-2, -1, 2, 2, 2, 2, p.trim)
    .box(-1, 0, 2, 1, 1, 3, '#342849')
    .set(0, 0, 3, '#FC5B55')

  return createVoxelWolfRig(size, colors, (body, add) => {
    const hips = named(add(body, [0, 0.5, 0], serpentBody(kind)), 'aquatic-body')
    if (kind === 'sea') hips.children[0].name = 'coiled-body'
    const head = named(add(hips, [2.35, 16, -5.5], serpentSkull(kind)), 'aquatic-head')
    if (kind === 'mega') named(add(head, [0, 2, 0.4], javelin), 'lightning-javelin')
    if (kind === 'metal') named(add(head, [0, 1.2, 6.3], muzzle), 'nose-cannon')
    const left = add(hips, [4.2, kind === 'air' ? 10.5 : 9.5, -5.6], seaWing(1, kind))
    const right = add(hips, [-0.7, kind === 'air' ? 10.5 : 9.5, -5.6], seaWing(-1, kind))
    if (kind === 'air') left.name = 'flight-wings'
    const barAnchor = new Group()
    barAnchor.position.set(0, 8, 6).multiplyScalar(size)
    hips.add(barAnchor)
    return {
      hips, head,
      jaw: add(head, [0, -1.6, 1.6], kind === 'sea'
        ? ellipsoid(new VoxelGrid(), [0, -0.4, 3.2], [2.4, 1.1, 5.2], p.belly)
            .box(-1, 1, 3, 1, 1, 7, '#6C3FA0')
            .set(-2, 1, 6, '#FFFFFF').set(2, 1, 6, '#FFFFFF')
            .set(-2, 1, 4, '#FFFFFF').set(2, 1, 4, '#FFFFFF')
        : ellipsoid(new VoxelGrid(), [0, 0, 2.4], [3.4, 1.25, 4.6], p.belly)),
      front: [barAnchor, new Group()],
      frontGrip: [0, 0, 0],
      rear: [new Group(), new Group()],
      tail: add(hips, [5.4, 2.7, -2.8], tail),
      wings: [left, right],
      mouth: [0, -0.2, 7.5],
      guard: [0, 12.4, 8.5],
    }
  }, {
    grid: ellipsoid(new VoxelGrid(), [0, 0, 0], [1.4, 1.4, 4.5], colors[1]),
    anchor: [2.35, kind === 'mega' ? 22 : 16.5, 3.2],
    travel: 0.78,
  })
}

export const createSeadramonVoxelRig = () => createSeaSerpentRig('sea')
export const createMegaSeadramonVoxelRig = () => createSeaSerpentRig('mega')
export const createMetalSeadramonVoxelRig = () => createSeaSerpentRig('metal')
export const createAirdramonVoxelRig = () => createSeaSerpentRig('air')

export function createWhamonVoxelRig() {
  const navy = '#285E8E'
  const light = '#488CB3'
  const ivory = '#E7E0CB'
  const dark = '#29445E'
  const body = ellipsoid(new VoxelGrid(), [0, 6, 0], [6.1, 5.8, 9.3], navy)
  ellipsoid(body, [0, 3.7, 1.6], [5.25, 3.5, 8.4], ivory)
  ellipsoid(body, [0, 9, 0.4], [5.2, 3.1, 7.3], light)
  const head = ellipsoid(new VoxelGrid(), [0, 0, 0], [6.1, 4.7, 5.3], light)
  ellipsoid(head, [0, -1, 2.8], [5.2, 3, 4.5], navy)
  head.box(-2, 4, -1, 2, 4, 1, dark)
  voxelRing(head, [0, 2.4, 6.6], [2.6, 1.15], light)
  for (const side of [-1, 1]) {
    head.box(side * 5, -1, 1, side * 6, 0, 2, dark).set(side * 6, 0, 2, '#E5D194')
  }
  const tail = ellipsoid(new VoxelGrid(), [0, 1, -2.4], [2.8, 1.65, 4.7], navy)
  for (const side of [-1, 1]) {
    for (const cell of tailFin(side, navy, light).toCells()) tail.set(cell.x, cell.y + 2, cell.z - 5, cell.color)
  }
  const flipper = (side: number) => {
    const grid = new VoxelGrid()
    for (let x = 0; x <= 7; x++) {
      const y = -Math.floor(x * 0.4)
      const z = -Math.floor(x * 0.55)
      grid.box(side * x, y - 1, z - 3 + Math.floor(x / 3), side * x, y, z, navy)
      grid.set(side * x, y, z, light)
    }
    return grid
  }
  return createVoxelWolfRig(0.079, ['#FFFFFF', '#8DD7F5', '#2A81C9'], (root, add) => {
    const hips = named(add(root, [0, 0, -1.4], body), 'aquatic-body')
    const h = named(add(hips, [0, 7.3, 7.4], head), 'aquatic-head')
    return {
      hips, head: h,
      jaw: add(h, [0, -2.1, 1.5], ellipsoid(new VoxelGrid(), [0, -0.25, 2.7], [5.5, 1.8, 4.3], ivory)),
      front: [add(hips, [4, 4.5, 4.2], flipper(1)), add(hips, [-4, 4.5, 4.2], flipper(-1))],
      frontGrip: [0, 0, 2.5],
      rear: [new Group(), new Group()],
      tail: named(add(hips, [0, 5.4, -6.4], tail), 'tail-flukes'),
      mouth: [0, -1.1, 7.9],
      guard: [0, 6.2, 13.5],
    }
  }, {
    grid: ellipsoid(new VoxelGrid(), [0, 0, 0], [2.8, 3.1, 3.5], '#8DD7F5').set(0, 3, 1, '#FFFFFF'),
    anchor: [0, 12.9, 8.4],
    travel: 0.84,
  })
}
