import { VoxelGrid } from './voxelBuilder'
import { createVoxelWolfRig } from './voxelWolfRig'

const dark = '#252838'
const slate = '#434A61'
const steel = '#6A788B'
const silver = '#C5C9CC'
const ivory = '#F0E5CA'

export function createCentarumonVoxelRig() {
  const size = 0.074
  const ochre = '#BD8150'
  const chestnut = '#88523F'
  const copper = '#A86A52'
  const bright = '#E1AD70'
  const blue = '#448DB0'
  const cyan = '#95EFF5'
  const projectile = new VoxelGrid()
    .box(-1, -1, -2, 1, 1, 3, '#4BA4CF')
    .box(0, -1, 2, 0, 1, 5, '#91D9F3')
    .box(0, 0, 2, 0, 0, 7, '#E7F6FF')
    .set(0, -2, -1, '#5D6AB0')
  return createVoxelWolfRig(size, ['#ECFCFF', '#87CDEB', '#526AB6'], (body, add) => {
    const chassis = new VoxelGrid()
      .box(-3, -2, -5, 3, 3, 7, ochre)
      .box(-3, 3, -3, 3, 4, 5, bright)
      .box(-2, -3, -4, 2, -2, 6, chestnut)
      .box(-3, 0, 8, 3, 7, 10, ochre)
      .box(-4, 5, 7, 4, 10, 10, copper)
      .box(-3, 6, 11, 3, 10, 11, ochre)
      .box(-2, 7, 12, 2, 10, 12, bright)
      .box(-2, 10, 8, 2, 12, 10, steel)
      .box(-1, 6, 12, 1, 8, 12, steel)
      .set(0, 8, 13, cyan)
    for (const side of [-1, 1]) {
      chassis.box(side * 3, 4, 8, side * 3, 7, 10, slate)
      chassis.box(side * 4, 6, 7, side * 4, 9, 10, ochre)
      chassis.box(side * 2, 2, -3, side * 3, 3, 2, chestnut)
      chassis.set(side * 3, 4, 0, bright)
    }
    const hips = add(body, [0, 7.5, -4.7], chassis)
    const head = add(hips, [0, 12, 9.8], new VoxelGrid()
      .box(-2, 0, -2, 2, 5, 2, steel)
      .box(-1, 5, -1, 1, 6, 2, silver)
      .box(-2, 0, 3, 2, 1, 3, slate)
      .box(-2, 2, 3, 2, 4, 3, dark)
      .box(-1, 3, 4, 1, 3, 4, blue)
      .set(0, 3, 4, cyan)
      .box(-3, 1, -1, -3, 4, 1, copper)
      .box(3, 1, -1, 3, 4, 1, copper)
      .box(0, 6, -3, 0, 7, -1, ochre)
      .set(0, 7, -3, bright))
    const jaw = add(head, [0, 0.2, 1.35], new VoxelGrid()
      .box(-1, -1, 0, 1, 0, 2, slate).box(0, -1, 1, 0, -1, 3, silver))
    const leg = (rear: boolean) => new VoxelGrid()
      .box(-1, -4, rear ? -2 : -1, 1, 1, 1, ochre)
      .box(-1, -6, -1, 1, -4, 1, chestnut)
      .box(-2, -7, 0, 2, -5, 2, steel)
      .box(-2, -7, 2, 2, -7, 3, slate)
      .box(-1, -5, 2, 1, -5, 2, silver)
    const arm = new VoxelGrid()
      .box(-1, -5, -1, 1, 1, 1, copper)
      .box(-2, -6, 0, 2, -4, 4, steel)
      .box(-1, -6, 4, 1, -4, 6, slate)
      .box(-1, -6, 6, 1, -4, 6, silver)
      .set(0, -5, 6, dark).set(0, -4, 5, cyan)
    const forearm = new VoxelGrid()
      .box(-1, -5, -1, 1, 1, 1, ochre)
      .box(-1, -7, 0, 1, -4, 2, steel)
      .box(-1, -6, 2, 1, -5, 2, silver)
    return {
      hips, head, jaw,
      front: [add(hips, [2.7, 0, 7.9], leg(false)), add(hips, [-2.7, 0, 7.9], leg(false))],
      rear: [add(hips, [2.65, 0, -4.25], leg(true)), add(hips, [-2.65, 0, -4.25], leg(true))],
      arms: [add(hips, [4.55, 8.6, 10], arm), add(hips, [-4.55, 8.6, 10], forearm)],
      tail: add(hips, [0, 1.55, -4.65], new VoxelGrid()
        .box(-1, -1, -2, 1, 0, 0, ochre)
        .box(-1, -2, -5, 1, -1, -2, chestnut)
        .box(0, -4, -6, 0, -2, -4, chestnut)
        .set(0, -5, -6, ochre)),
    }
  }, { grid: projectile, anchor: [0, -5, 6.55], travel: 0.48, source: 'hand' })
}

export function createCerberumonVoxelRig() {
  const size = 0.085
  const coat = '#313749'
  const edge = '#5F697D'
  const green = '#8BC5A0'
  const eye = '#F56C62'
  const projectile = new VoxelGrid()
    .box(-2, -1, -2, 2, 1, 2, '#53BD89')
    .box(-1, -1, 2, 1, 1, 5, '#94EDB2')
    .box(0, 0, 5, 0, 0, 6, '#DBFFD3')
    .box(-1, 0, -4, 0, 1, -2, '#34775F')
    .box(0, -2, -1, 1, -1, 0, '#52AB80')
    .set(-1, 2, 0, '#A1F3BB').set(2, 1, -2, '#4D8C64')
  return createVoxelWolfRig(size, ['#ECFFD1', '#8CE2AD', '#438568'], (body, add) => {
    const chassis = new VoxelGrid()
      .box(-3, -2, -3, 3, 3, 8, coat)
      .box(-2, -3, -2, 2, -2, 8, dark)
      .box(-4, 1, 4, 4, 4, 8, edge)
      .box(-3, 0, 7, 3, 5, 11, coat)
      .box(-2, 2, 10, 2, 5, 12, steel)
      .box(-1, -2, 8, 1, 3, 11, edge)
      .box(0, 4, -1, 0, 5, 8, silver)
    for (const side of [-1, 1]) {
      chassis.box(side * 3, 2, -2, side * 3, 3, 3, steel)
      chassis.box(side * 4, 1, 4, side * 5, 4, 8, dark)
      // The shoulder masks make the three hound heads readable at a glance.
      chassis.box(side * 5, 1, 6, side * 6, 5, 9, steel)
      chassis.box(side * 5, 2, 10, side * 6, 4, 11, silver)
      chassis.box(side * 5, 1, 10, side * 6, 2, 10, dark)
      chassis.box(side * 5, 5, 6, side * 6, 6, 7, edge)
      chassis.set(side * 6, 6, 6, silver)
      chassis.set(side * 6, 3, 10, eye)
      chassis.set(side * 6, 4, 10, ivory)
      chassis.set(side * 5, 1, 11, ivory)
    }
    const hips = add(body, [0, 7.5, -4.1], chassis)
    const skull = new VoxelGrid()
      .box(-3, -1, -3, 3, 4, 3, coat)
      .box(-2, 4, -2, 2, 5, 3, steel)
      .box(-2, 1, 4, 2, 3, 6, edge)
      .box(-1, 1, 6, 1, 2, 7, dark)
      .box(-1, 2, 7, 1, 2, 7, silver)
      .box(-1, 0, 4, 1, 0, 6, '#63414C')
      .box(-1, 5, -3, 1, 6, -1, edge)
    for (const side of [-1, 1]) {
      skull.clear(side * 3, 4, -3)
      skull.box(side * 3, 2, 2, side * 3, 4, 4, dark)
      skull.set(side * 3, 3, 4, eye)
      skull.set(side * 3, 4, 4, ivory)
      skull.box(side * 3, 4, -3, side * 4, 6, -2, steel)
      skull.box(side * 4, 6, -3, side * 4, 7, -2, silver)
      skull.set(side * 4, 8, -3, silver)
      skull.set(side * 2, 0, 5, ivory)
    }
    const head = add(hips, [0, 5.25, 10.3], skull)
    const jaw = add(head, [0, -0.55, 1.2], new VoxelGrid()
      .box(-2, -1, 0, 2, 0, 4, dark)
      .box(-1, -1, 4, 1, 0, 6, steel)
      .box(-1, 0, 2, 1, 0, 4, '#854959')
      .set(-2, 0, 4, ivory).set(2, 0, 4, ivory))
    const paw = (side: number, rear: boolean) => new VoxelGrid()
      .box(-1, -4, rear ? -2 : -1, 1, 1, 1, coat)
      .box(-1, -6, -1, 1, -4, 1, dark)
      .box(-2, -7, -1, 2, -5, 2, edge)
      .box(-1, -2, 1, 1, -1, 2, silver)
      .set(side, -1, 2, green)
      .set(-2, -7, 3, ivory).set(0, -7, 3, ivory).set(2, -7, 3, ivory)
    return {
      hips, head, jaw,
      front: [add(hips, [3.25, 0, 8.2], paw(1, false)), add(hips, [-3.25, 0, 8.2], paw(-1, false))],
      rear: [add(hips, [2.8, 0, -2.5], paw(1, true)), add(hips, [-2.8, 0, -2.5], paw(-1, true))],
      tail: add(hips, [0, 1.55, -2.8], new VoxelGrid()
        .box(-1, -1, -4, 1, 1, 0, coat)
        .box(-1, 0, -7, 1, 1, -4, edge)
        .box(0, 1, -9, 0, 2, -7, slate)
        .set(0, 2, -10, silver)),
    }
  }, { grid: projectile, anchor: [0, 5.0, 18.0], travel: 0.64 })
}
