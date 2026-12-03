import { createRoundVoxelRig } from './koromonModel'
import { VoxelGrid } from './voxelBuilder'
import { ellipsoid, voxelLine } from './voxelSculpt'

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
  const body = ellipsoid(new VoxelGrid(), [0, 4.5, 0], [5.7, 4.6, 4.8], fur)
  ellipsoid(body, [0, 1, -1], [4, 1.1, 3.4], furDark)
  ellipsoid(body, [0, 7.7, 0], [3.7, 1.8, 3.3], furLight)
  ellipsoid(body, [0, 3.8, 3.7], [4.3, 2.8, 2.5], muzzle)
  ellipsoid(body, [0, 5, 4.5], [3.1, 1.4, 1.4], muzzleLight)
  body.box(-1, 4, 6, 1, 4, 6, '#563B32').set(0, 3, 6, '#6B3635')
  const crest = ellipsoid(new VoxelGrid(), [0, 8.7, 0.4], [2.4, 1.3, 2.3], hornShade)
  voxelLine(crest, [0, 9, 1], [0, 11, 2], horn, 1.55)
  voxelLine(crest, [0, 11, 2], [0, 13, 4], hornLight, 1.05)
  crest.set(0, 14, 5, hornLight)

  for (const side of [-1, 1]) {
    body.box(side * 2, 5, 5, side * 3, 7, 5, '#432D2B')
    body.set(side * 2, 5, 5, '#813A30')
    body.set(side * 3, 5, 5, '#AC5743')
    body.set(side * 2, 7, 5, muzzleLight)
    body.box(side * 4, 3, 4, side * 4, 4, 4, muzzleShade)
    for (const [y, z] of [[3, -2], [5, -1], [4, 1]]) {
      voxelLine(body, [side * 4, y - 1, z + 1], [side * 6, y, z - 1], furDark, 1)
      body.set(side * 6, y, z - 1, furLight)
    }
  }

  const jaw = new VoxelGrid()
    .box(-2, -1, 0, 2, 0, 3, muzzleShade)
    .box(-1, -1, 4, 1, 0, 4, muzzle)
    .box(-1, 0, 1, 1, 0, 3, '#C76A61')

  return createRoundVoxelRig({
    body, jaw, crest: { name: 'curved-steel-horn', grid: crest },
    bubbleColors: ['#FFF9DC', '#F7CB73', '#E2893A'],
  })
}
