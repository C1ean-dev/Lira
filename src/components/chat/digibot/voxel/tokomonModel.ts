import { createRoundVoxelRig } from './koromonModel'
import { VoxelGrid } from './voxelBuilder'

const cream = '#F1E6D8'
const ivory = '#FFF5E7'
const shade = '#C5A8B4'
const pink = '#ECAEC1'
const pinkShade = '#B77198'
const mouth = '#6D374D'
const tooth = '#FFFCEB'

export function createTokomonVoxelRig() {
  const body = new VoxelGrid()
    .box(-3, 0, -2, 3, 1, 2, shade)
    .box(-4, 1, -3, 4, 6, 3, cream)
    .box(-5, 2, -2, 5, 5, 2, cream)
    .box(-3, 4, 4, 3, 6, 4, cream)
    .box(-3, 7, -2, 3, 7, 3, ivory)
    .box(-2, 8, -2, 2, 8, 2, ivory)
    .box(-2, 3, 4, 2, 3, 5, mouth)
    .box(-2, 4, 5, 2, 4, 5, ivory)
    .box(-1, 5, 5, 1, 5, 5, pink)
    .set(0, 5, 5, pinkShade)
    .box(-1, 3, -4, 1, 4, -4, shade)
    .set(0, 4, -5, pink)

  for (const side of [-1, 1]) {
    body.clear(side * 4, 6, -3)
    body.box(side * 3, 0, -1, side * 4, 1, 2, shade)
    body.box(side * 3, 0, 2, side * 4, 0, 4, cream)
    body.box(side * 2, 5, 4, side * 3, 6, 4, '#422D43')
    body.set(side * 3, 5, 4, '#AA4A7A')
    body.set(side * 2, 6, 4, tooth)
    body.set(side * 2, 3, 5, tooth)
    body.set(side, 3, 5, tooth)
  }

  const jaw = new VoxelGrid()
    .box(-2, -1, 0, 2, 0, 2, shade)
    .box(-2, -1, 3, 2, -1, 3, cream)
    .box(-1, 0, 1, 1, 0, 2, pinkShade)
    .set(-2, 0, 3, tooth)
    .set(0, 0, 3, tooth)
    .set(2, 0, 3, tooth)

  return createRoundVoxelRig({
    body,
    jaw,
    ears: (side) => new VoxelGrid()
      .box(0, -1, -1, side, 1, 1, cream)
      .box(0, 1, -1, side * 2, 3, 1, ivory)
      .box(side, 1, 1, side * 2, 3, 1, pink)
      .box(side, 4, -1, side * 2, 4, 0, cream)
      .set(side, 2, 1, pinkShade),
    bubbleColors: ['#FFF5FF', '#E2A5E4', '#A067B6'],
    bubbleTravel: 8,
  })
}
