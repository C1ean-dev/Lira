import { createRoundVoxelRig } from './koromonModel'
import { VoxelGrid } from './voxelBuilder'
import { ellipsoid, voxelLine } from './voxelSculpt'

const cream = '#F1E6D8'
const ivory = '#FFF5E7'
const shade = '#C5A8B4'
const pink = '#ECAEC1'
const pinkShade = '#B77198'
const mouth = '#6D374D'
const tooth = '#FFFCEB'

export function createTokomonVoxelRig() {
  const body = ellipsoid(new VoxelGrid(), [0, 4, -0.3], [5.3, 4.2, 4.4], cream)
  ellipsoid(body, [0, 7, -0.5], [3.9, 1.4, 3.2], ivory)
  body
    .box(-2, 3, 4, 2, 3, 5, mouth)
    .box(-2, 4, 5, 2, 4, 5, ivory)
    .box(-1, 5, 5, 1, 5, 5, pink)
    .set(0, 5, 5, pinkShade)
    .box(-1, 3, -4, 1, 4, -4, shade)
    .set(0, 4, -5, pink)

  for (const side of [-1, 1]) {
    for (const z of [-2, 2.8]) {
      ellipsoid(body, [side * 3.15, 0.7, z], [1.5, 1.1, 1.75], shade)
      body.set(side * 3, 1, Math.round(z + 1), ivory)
    }
    ellipsoid(body, [side * 2.4, 5.6, 3.7], [1.1, 1.4, 1.2], '#422D43')
    body.set(side * 2, 5, 5, '#AA4A7A')
    body.set(side * 2, 6, 5, tooth)
    body.set(side * 2, 3, 5, tooth)
  }

  const jaw = new VoxelGrid()
    .box(-3, -1, 0, 3, 0, 2, shade)
    .box(-2, -1, 3, 2, -1, 3, cream)
    .box(-1, 0, 1, 1, 0, 2, pinkShade)
    .set(-2, 0, 3, tooth)
    .set(0, 0, 3, tooth)
    .set(2, 0, 3, tooth)

  return createRoundVoxelRig({
    body,
    jaw,
    jawName: 'toothed-jaw',
    ears: (side) => {
      const ear = new VoxelGrid()
      voxelLine(ear, [0, -1, 0], [side * 2, 3, -1], ivory, 1.4)
      voxelLine(ear, [side, 0, 1], [side * 2, 3, 0], pink)
      return ear.set(side * 3, 4, -1, cream)
    },
    bubbleColors: ['#FFF5FF', '#E2A5E4', '#A067B6'],
    bubbleTravel: 8,
  })
}
