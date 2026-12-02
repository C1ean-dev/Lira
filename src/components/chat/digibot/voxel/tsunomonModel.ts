import { createRoundVoxelRig } from './koromonModel'
import { VoxelGrid } from './voxelBuilder'

const fur = '#D86F2F'
const furLight = '#F6A849'
const furDark = '#AB4F2A'
const muzzle = '#F2D7A5'
const muzzleLight = '#FFF1CF'
const muzzleShade = '#D6AC7D'
const horn = '#AAB3BB'
const hornShade = '#657381'
const hornLight = '#E5EBED'

export function createTsunomonVoxelRig() {
  const body = new VoxelGrid()
    .box(-3, 0, -3, 3, 1, 2, furDark)
    .box(-4, 2, -4, 4, 7, 4, fur)
    .box(-5, 3, -3, 5, 6, 3, fur)
    .box(-3, 8, -3, 3, 8, 3, furLight)
    .box(-2, 9, -2, 2, 9, 2, furLight)
    .box(-3, 2, 3, 3, 2, 4, furDark)
    .box(-3, 3, 5, 3, 5, 5, muzzle)
    .box(-2, 5, 5, 2, 5, 5, muzzleLight)
    .box(-1, 3, 6, 1, 4, 6, muzzle)
    .box(-1, 3, 3, 1, 3, 4, '#6B3635')
    .set(0, 4, 6, '#563B32')
    // Stepped silver horn curves upward and toward the forehead.
    .box(-2, 8, 0, 2, 9, 3, hornShade)
    .box(-1, 9, 1, 1, 10, 3, horn)
    .box(-1, 11, 2, 1, 11, 3, horn)
    .box(0, 11, 4, 0, 12, 4, hornLight)
    .set(0, 13, 4, hornLight)

  for (const side of [-1, 1]) {
    body.clear(side * 4, 7, -4).clear(side * 4, 7, 4)
    body.box(side * 2, 5, 5, side * 3, 7, 5, '#432D2B')
    body.set(side * 2, 5, 5, '#813A30')
    body.set(side * 3, 5, 5, '#AC5743')
    body.set(side * 2, 7, 5, muzzleLight)
    body.box(side * 4, 3, 4, side * 4, 4, 4, muzzleShade)
    body.box(side * 5, 3, -1, side * 6, 4, 0, furDark)
    body.set(side * 6, 4, 0, furLight)
  }

  const jaw = new VoxelGrid()
    .box(-2, -1, 0, 2, 0, 3, muzzleShade)
    .box(-1, -1, 4, 1, 0, 4, muzzle)
    .box(-1, 0, 1, 1, 0, 3, '#C76A61')

  return createRoundVoxelRig({ body, jaw, bubbleColors: ['#FFF9DC', '#F7CB73', '#E2893A'] })
}
