import { VoxelGrid } from './voxelBuilder'
import { createVoxelWolfRig } from './voxelWolfRig'
import { ellipsoid, named, sweptWing, voxelLine } from './voxelSculpt'

const navy = '#273552'
const graphite = '#3E4A5D'
const silver = '#AABDCB'
const pale = '#E4EEF1'
const red = '#A4343D'
const scarlet = '#DC5B48'
const gold = '#F6BD48'
const aqua = '#65E8F1'
const blue = '#3265B8'
const brightBlue = '#548BDD'
const darkSteel = '#4F6479'
const bronzeRed = '#A85D3B'

function bodyGrid(dragon: boolean) {
  const grid = ellipsoid(new VoxelGrid(), [0, 0.4, 2.75], [4.25, 4, 7.4], dragon ? graphite : navy)
  ellipsoid(grid, [0, -1.25, 4.6], [3.35, 2.4, 5.5], dragon ? red : silver)
  grid
    .box(-4, 0, 5, 4, 3, 9, dragon ? silver : blue)
    .box(-3, 0, 9, 3, 5, 11, dragon ? graphite : navy)
    .box(-2, 1, 11, 2, 5, 12, dragon ? scarlet : pale)
    .box(-1, -2, 10, 1, 3, 11, dragon ? red : brightBlue)
    .box(-2, 4, -1, 2, 4, 5, dragon ? red : graphite)
  for (const side of [-1, 1]) {
    grid.box(side * 3, -1, -2, side * 4, 3, 5, dragon ? darkSteel : blue)
    grid.box(side * 4, 1, -1, side * 4, 3, 2, dragon ? red : silver)
    grid.set(side * 4, 2, 1, dragon ? gold : aqua)
    grid.box(side * 4, 2, 5, side * 5, 4, 8, dragon ? red : brightBlue)
    grid.box(side * 4, 4, 6, side * 5, 4, 8, dragon ? scarlet : silver)
    grid.set(side * 5, 3, 7, dragon ? pale : gold)
    if (dragon) {
      voxelLine(grid, [side * 4, 3, 2], [side * 5, 4, 5], silver, 1.2)
      voxelLine(grid, [side * 5, 4, 5], [side * 6, 5, 8], scarlet)
    } else {
      voxelLine(grid, [side * 4, 0, 0], [side * 4, 3, 5], brightBlue)
      voxelLine(grid, [side * 5, 2, 5], [side * 4, 3, 8], gold)
    }
  }
  return grid
}

function headGrid(dragon: boolean) {
  const grid = new VoxelGrid()
    .box(-3, -1, -3, 3, 4, 2, dragon ? red : navy)
    .box(-2, 1, 3, 2, 3, 5, dragon ? scarlet : blue)
    .box(-1, 0, 5, 1, 2, 7, dragon ? red : silver)
    .box(-1, 1, 7, 1, 2, 7, graphite)
    .box(-2, 4, -2, 2, 5, 2, dragon ? scarlet : brightBlue)
    .box(-1, 4, 3, 1, 4, 4, dragon ? bronzeRed : gold)
  for (const side of [-1, 1]) {
    grid.clear(side * 3, 4, -3)
    grid.box(side * 3, 1, 1, side * 3, 3, 3, navy)
    grid.set(side * 3, 2, 3, dragon ? gold : '#6BF7FF')
    grid.set(side * 3, 3, 3, pale)
    grid.box(side * 3, 3, -2, side * 4, 4, -1, dragon ? silver : pale)
    grid.box(side * 4, 4, -3, side * 4, 5, -2, dragon ? pale : gold)
    grid.box(side * 4, 5, -4, side * 4, 6, -3, dragon ? pale : gold)
    grid.set(side * 4, 7, -4, dragon ? '#ECF2E9' : brightBlue)
    grid.set(side * 2, 0, 5, pale)
  }
  if (dragon) {
    grid.box(0, 4, 5, 0, 5, 6, gold)
    grid.set(0, 6, 5, pale)
  } else {
    grid.box(0, 3, 5, 0, 5, 5, gold)
    grid.set(0, 5, 6, pale)
  }
  return grid
}

function pawGrid(dragon: boolean, rear: boolean) {
  const grid = new VoxelGrid()
    .box(-2, -3, -2, 2, 1, 2, dragon ? graphite : blue)
    .box(-1, -6, -1, 1, -3, 1, dragon ? darkSteel : navy)
    .box(-2, -7, -1, 2, -5, 2, dragon ? red : brightBlue)
    .box(-2, -7, 2, 2, -6, 3, dragon ? scarlet : navy)
    .box(-1, -3, 2, 1, -2, 2, dragon ? red : silver)
    .set(0, -2, 3, dragon ? gold : aqua)
  if (rear) grid.box(-1, -4, -2, 1, -2, -1, dragon ? graphite : blue)
  for (const x of [-2, 0, 2]) grid.set(x, -7, 4, pale)
  return grid
}

function tailGrid(dragon: boolean) {
  return new VoxelGrid()
    .box(-1, -1, -4, 1, 1, 0, dragon ? graphite : navy)
    .box(-1, 0, -7, 1, 1, -4, dragon ? red : blue)
    .box(0, 1, -9, 0, 2, -7, dragon ? red : brightBlue)
    .set(0, 2, -10, dragon ? pale : gold)
}

function dragonWingGrid(side: number) {
  const grid = sweptWing(side, 18, 10, 12, graphite, '#87333B', '#A8B6BE', 'membrane')
  for (const [x, y] of [[6, -5], [10, -2], [14, 4]]) {
    voxelLine(grid, [0, 0, 0], [side * x, y, -Math.floor(x * 0.37)], scarlet)
    grid.set(side * x, y - 1, -Math.floor(x * 0.37), bronzeRed)
  }
  return grid
}

function positronCannonGrid() {
  const grid = ellipsoid(new VoxelGrid(), [0, 1, -1.5], [2.6, 2.2, 3.7], navy)
  grid.box(-2, 1, -2, 2, 4, 2, graphite)
    .box(-1, 2, 1, 1, 4, 8, darkSteel)
    .box(-2, 1, 7, 2, 5, 9, silver)
    .box(-1, 2, 9, 1, 4, 9, graphite)
    .set(0, 3, 9, '#9E2F62')
  for (const side of [-1, 1]) {
    grid.box(side * 2, 2, -1, side * 2, 3, 5, '#C25354')
    grid.set(side, 4, 6, pale)
  }
  return grid
}

function lightningGrid() {
  return new VoxelGrid()
    .box(-1, 3, -3, 0, 4, 1, '#4674EC')
    .box(0, 2, 0, 1, 3, 3, '#88D6FF')
    .box(0, 1, 2, 0, 2, 4, '#F3FCFF')
    .box(0, 1, 3, 0, 1, 7, '#88D6FF')
    .box(0, -1, 6, 0, 0, 9, '#4674EC')
    .set(0, -2, 9, '#B7F7FF')
    .set(-1, 1, 2, '#88D6FF')
}

function laserGrid() {
  return new VoxelGrid()
    .box(-1, -1, -4, 1, 1, 3, '#DC4775')
    .box(-1, 0, -2, 1, 0, 6, '#F994A1')
    .box(0, -1, -1, 0, 1, 7, '#FCA7BA')
    .box(0, 0, -2, 0, 0, 9, '#FFF0C2')
    .set(0, 0, 10, '#FFFCF0')
}

function createQuadrupedRig(dragon: boolean) {
  const size = dragon ? 0.075 : 0.082
  const colors = dragon ? ['#FFFFF2', '#FF9FBC', '#D24F79'] as const : ['#EFFBFF', '#7FD4FF', '#4366DE'] as const
  return createVoxelWolfRig(size, colors, (body, add) => {
    const hips = add(body, [0, 7.5, -4.2], bodyGrid(dragon))
    const head = add(hips, [0, 4.8, 10.6], headGrid(dragon))
    if (dragon) {
      named(add(hips, [0, 5.2, 0.25], positronCannonGrid()), 'positron-laser')
    } else {
      for (const [x, y, z, reach] of [[-2, 4, 5.5, 4], [0, 4.65, 4.7, 6], [2, 4, 5.5, 4]]) {
        const spike = new VoxelGrid().box(-1, 0, -1, 1, 1, 1, darkSteel)
        voxelLine(spike, [0, 1, 0], [0, reach - 1, -1], gold, 1.15)
        voxelLine(spike, [0, reach - 1, -1], [0, reach, -2], pale)
        named(add(hips, [x, y, z], spike), 'lightning-spike')
      }
    }
    const jaw = add(head, [0, -0.42, 1.2], new VoxelGrid()
      .box(-2, -1, 0, 2, 0, 4, dragon ? graphite : navy)
      .box(-1, -1, 4, 1, 0, 6, dragon ? red : silver)
      .box(-1, 0, 1, 1, 0, 5, '#854B61')
      .set(-2, 0, 4, pale)
      .set(2, 0, 4, pale))
    return {
      hips, head, jaw,
      front: [
        add(hips, [3.0, 0, 8.6], pawGrid(dragon, false)),
        add(hips, [-3.0, 0, 8.6], pawGrid(dragon, false)),
      ],
      rear: [
        add(hips, [3.0, 0, -1], pawGrid(dragon, true)),
        add(hips, [-3.0, 0, -1], pawGrid(dragon, true)),
      ],
      tail: add(hips, [0, 1.4, -3.1], tailGrid(dragon)),
      wings: dragon ? [
        add(hips, [3.2, 4.1, 4.6], dragonWingGrid(1)),
        add(hips, [-3.2, 4.1, 4.6], dragonWingGrid(-1)),
      ] : undefined,
    }
  }, dragon
    ? { grid: laserGrid(), anchor: [0, 8.1, 10], travel: 1.03 }
    : { grid: lightningGrid(), anchor: [0, 6.2, 12.2], travel: 0.97 })
}

export const createImperialdramonVoxelRig = () => createQuadrupedRig(true)
export const createRaidramonVoxelRig = () => createQuadrupedRig(false)
