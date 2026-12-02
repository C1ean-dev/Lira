import { VoxelGrid } from './voxelBuilder'
import { createVoxelWolfRig } from './voxelWolfRig'

const fur = '#CCD9EC'
const furLight = '#F3F3E5'
const furShade = '#8EACC9'
const blue = '#356AC1'
const deepBlue = '#274586'
const blueLight = '#64A9F1'
const steel = '#465E87'
const alloy = '#92AFC9'
const silver = '#DEEDF1'
const navy = '#233653'
const gold = '#F5B63F'
const aqua = '#74F5F0'
const purple = '#A676C6'
const mouth = '#733D50'

function bodyGrid(armored: boolean) {
  const grid = new VoxelGrid()
    .box(-3, -2, -2, 3, 3, 8, fur)
    .box(-2, -3, -2, 2, -2, 8, furShade)
    .box(-3, 2, 3, 3, 4, 8, furLight)
    .box(-4, 0, 5, 4, 3, 8, furLight)
    .box(-3, 0, 8, 3, 5, 11, furLight)
    .box(-2, 1, 11, 2, 5, 12, furLight)
    .box(-1, -3, 9, 1, 2, 10, furLight)
    .box(-1, -4, 9, 1, -2, 9, furShade)
  for (const side of [-1, 1]) {
    grid.box(side * 3, 0, 0, side * 3, 2, 1, blue)
    grid.box(side * 3, 1, 3, side * 3, 3, 4, blue)
    grid.box(side * 4, 0, 6, side * 4, 2, 7, blue)
    grid.box(side * 3, 4, 8, side * 4, 5, 9, fur)
    grid.set(side * 4, 5, 7, furLight)
    if (!armored) continue
    grid.box(side * 3, -1, -2, side * 4, 2, 5, steel)
    grid.box(side * 4, 0, 0, side * 4, 3, 4, alloy)
    grid.box(side * 4, 2, 6, side * 5, 4, 9, steel)
    grid.box(side * 5, 1, 6, side * 5, 3, 8, alloy)
    grid.box(side * 4, 3, 5, side * 5, 5, 8, silver)
    grid.box(side * 4, 3, 10, side * 5, 4, 10, navy)
    grid.set(side * 4, 4, 10, aqua)
    grid.box(side * 2, 4, 1, side * 3, 5, 5, steel)
  }
  if (armored) {
    grid.box(-2, 3, -2, 2, 4, 5, alloy)
    grid.box(-1, 5, 1, 1, 5, 8, silver)
    grid.box(-1, 4, -2, 1, 4, -2, navy)
    grid.set(0, 4, -2, aqua)
  }
  return grid
}

function headGrid(armored: boolean) {
  const grid = new VoxelGrid()
    .box(-3, -1, -3, 3, 3, 2, furLight)
    .box(-2, 0, 3, 2, 2, 5, furLight)
    .box(-1, 0, 6, 1, 1, 6, furShade)
    .box(-1, 1, 7, 1, 1, 7, navy)
    .set(0, 2, 6, steel)
    .box(-2, 3, -1, 2, 4, 2, blue)
    .box(-1, 2, 3, 1, 2, 4, blueLight)
  for (const side of [-1, 1]) {
    grid.clear(side * 3, 3, -3)
    grid.box(side * 2, 3, -3, side * 3, 5, -2, armored ? steel : blue)
    grid.box(side * 3, 5, -3, side * 3, 6, -2, armored ? silver : blueLight)
    grid.set(side * 3, 7, -3, armored ? silver : deepBlue)
    grid.set(side * 3, 5, -2, armored ? aqua : purple)
    grid.box(side * 3, 1, 1, side * 3, 2, 3, navy)
    grid.set(side * 3, 1, 3, armored ? aqua : gold)
    grid.set(side * 3, 2, 3, silver)
    grid.box(side * 3, -1, -3, side * 4, 1, -1, armored ? alloy : fur)
    grid.set(side * 4, 0, -4, armored ? steel : furLight)
    grid.set(side * 2, 0, 5, furLight)
    if (!armored) continue
    grid.box(side * 2, 3, 0, side * 3, 4, 3, alloy)
    grid.box(side * 3, 0, -1, side * 4, 3, 0, steel)
    grid.set(side * 4, 2, 0, silver)
  }
  if (armored) {
    grid.box(-1, 4, -1, 1, 4, 4, silver)
    grid.box(-1, 3, 4, 1, 3, 5, steel)
    grid.set(0, 4, 4, aqua)
  }
  return grid
}

function pawGrid(side: number, rear: boolean, armored: boolean) {
  const grid = new VoxelGrid()
    .box(-1, -3, -1, 1, 1, 1, fur)
    .box(-1, -6, rear ? -2 : -1, 1, -3, 0, furShade)
    .box(-1, -7, -1, 1, -5, 1, fur)
    .box(-1, -7, 1, 1, -6, 2, furLight)
    .box(side, -2, -1, side, -2, 1, blue)
    .set(-1, -7, 3, silver)
    .set(1, -7, 3, silver)
  if (rear) grid.box(-1, -3, -2, 1, 0, 1, fur)
  if (armored) {
    grid.box(-1, -3, -1, 1, -1, 2, steel)
    grid.box(-1, -2, 2, 1, -1, 2, silver)
    grid.box(-1, -6, 1, 1, -4, 1, alloy)
    grid.box(-1, -7, 1, 1, -6, 2, steel)
    grid.set(0, -2, 2, aqua)
  }
  return grid
}

function tailGrid(armored: boolean) {
  const grid = new VoxelGrid()
    .box(-1, -1, -4, 1, 1, 0, armored ? alloy : fur)
    .box(-1, 0, -6, 1, 2, -3, armored ? steel : furLight)
    .box(-1, 2, -8, 1, 3, -6, armored ? alloy : fur)
    .box(0, 3, -9, 0, 4, -8, armored ? silver : blue)
    .set(0, 4, -10, armored ? aqua : deepBlue)
  if (!armored) grid.box(-1, 2, -6, 1, 2, -5, blue)
  return grid
}

function wingGrid(side: number) {
  const grid = new VoxelGrid()
  for (let x = 0; x <= 10; x++) {
    const y = 1 + Math.floor(x * 0.65)
    const z = -Math.floor(x * 0.55)
    const width = x > 7 ? 1 : 3
    grid.box(side * x, y - 1, z - width, side * x, y, z, steel)
    grid.box(side * x, y, z - 1, side * x, y, z, silver)
    grid.set(side * x, y, z - width, alloy)
    if (x > 3) grid.set(side * x, y + 1, z, aqua)
  }
  return grid
}

function createGarurumonRig(armored: boolean) {
  const size = armored ? 0.085 : 0.089
  return createVoxelWolfRig(
    size,
    armored ? ['#F3FFFF', '#93E7FB', '#2CA7DE'] : ['#FFFFFF', '#5799F6', '#5130C1'],
    (body, add) => {
      const hips = add(body, [0, 7.5, -4], bodyGrid(armored))
      const head = add(hips, [0, 4.5, 10.5], headGrid(armored))
      const jaw = add(head, [0, -0.55, 1.4], new VoxelGrid()
        .box(-2, -1, 0, 2, 0, 4, armored ? alloy : fur)
        .box(-1, -1, 5, 1, 0, 5, armored ? silver : furLight)
        .box(-1, 0, 2, 1, 0, 4, mouth)
        .set(-2, 0, 4, silver)
        .set(2, 0, 4, silver))
      return {
        hips, head, jaw,
        front: [
          add(hips, [2.7, 0, 8.5], pawGrid(1, false, armored)),
          add(hips, [-2.7, 0, 8.5], pawGrid(-1, false, armored)),
        ],
        rear: [
          add(hips, [2.6, 0, -0.7], pawGrid(1, true, armored)),
          add(hips, [-2.6, 0, -0.7], pawGrid(-1, true, armored)),
        ],
        tail: add(hips, [0, 1.2, -2.4], tailGrid(armored)),
        wings: armored ? [
          add(hips, [3.3, 4.2, 4.2], wingGrid(1)),
          add(hips, [-3.3, 4.2, 4.2], wingGrid(-1)),
        ] : undefined,
      }
    }
  )
}

export function createGarurumonVoxelRig() {
  return createGarurumonRig(false)
}

export function createMetalGarurumonVoxelRig() {
  return createGarurumonRig(true)
}
