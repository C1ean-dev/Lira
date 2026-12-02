import { createRoundVoxelRig } from './koromonModel'
import { createVoxelBipedRig } from './voxelBipedRig'
import { createVoxelBipedProjectile } from './voxelBipedProjectile'
import { VoxelGrid } from './voxelBuilder'

export function createNumemonVoxelRig() {
  const green = '#72A43C'
  const lime = '#9FBC55'
  const moss = '#456C41'
  const lip = '#D89191'
  const eye = '#EADFAE'
  const body = new VoxelGrid()
    .box(-4, 0, -5, 4, 2, 3, moss)
    .box(-5, 0, -4, 5, 1, 3, green)
    .box(-4, 1, -3, 4, 5, 3, green)
    .box(-3, 2, -2, 3, 6, 3, lime)
    .box(-3, 0, -6, 3, 1, -5, green)
    .box(-2, 0, -7, 2, 1, -6, moss)
    .box(-1, 0, -8, 1, 0, -7, lime)
    .box(-3, 2, 4, 3, 4, 5, green)
    .box(-2, 3, 5, 2, 4, 5, lip)
    .box(-2, 2, 5, 2, 2, 5, '#754D54')
  for (const side of [-1, 1]) {
    body.set(side * 4, 3, -1, lime)
    body.set(side * 4, 2, -3, '#A7B85F')
    body.set(side * 3, 3, 6, lip)
    body.box(side * 2, 4, 3, side * 3, 6, 3, green)
    body.set(side * 5, 0, -3, lime)
    body.set(side * 5, 1, 2, '#A7B85F')
  }
  return createRoundVoxelRig({
    body,
    jaw: new VoxelGrid()
      .box(-3, -1, 0, 3, 0, 2, moss)
      .box(-2, -1, 3, 2, 0, 3, lip)
      .box(-1, 0, 2, 1, 0, 2, '#A95D75'),
    ears: (side) => new VoxelGrid()
      .box(-1, -3, 1, 1, -1, 2, green)
      .box(0, -1, 1, side, 2, 3, green)
      .box(-1, 1, 2, 1, 3, 4, eye)
      .box(-1, 1, 5, 1, 2, 5, '#653C65')
      .box(0, 1, 5, 0, 2, 5, '#271B36')
      .set(0, 2, 6, '#F8F1CC'),
    bubbleColors: ['#F4EEAA', '#A1C75A', '#486E3A'],
    bubbleTravel: 8,
  })
}

function heartGrid() {
  const grid = new VoxelGrid()
  for (let y = -4; y <= 2; y++) {
    const width = y < 0 ? 4 + y : 4
    grid.box(-width, y, -1, width, y, 1, y < -1 ? '#EF6097' : '#FF92B9')
  }
  grid.box(-3, 3, -1, -1, 3, 1, '#FFACC9')
    .box(1, 3, -1, 3, 3, 1, '#FFACC9')
    .box(-3, 1, 2, -2, 2, 2, '#FFF2F4')
    .set(2, 2, 2, '#FFD4E3')
  grid.clear(0, 2, -1).clear(0, 2, 0).clear(0, 2, 1)
  return grid
}

export function createMonzaemonVoxelRig() {
  const size = 0.09
  const fur = '#DF9F36'
  const gold = '#F5C762'
  const shade = '#B67730'
  const cream = '#FCE1A5'
  const ink = '#443337'
  const claw = '#EEE3BC'
  const stitch = '#81514E'
  return createVoxelBipedRig((body, add) => {
    const torso = add(body, [0, 5.5, 0], new VoxelGrid()
      .box(-4, 0, -3, 4, 8, 3, fur)
      .box(-5, 2, -2, 5, 6, 2, gold)
      .box(-3, 2, 4, 3, 6, 4, cream)
      .box(-2, 1, 4, 2, 1, 4, gold)
      .box(-3, 8, -2, 3, 9, 2, gold)
      .box(-3, 1, -4, 3, 6, -4, shade)
      .box(0, 2, -5, 0, 7, -5, stitch)
      .set(-1, 6, -5, claw).set(1, 4, -5, claw).set(-1, 2, -5, claw))
    const skull = new VoxelGrid()
      .box(-4, 1, -3, 4, 7, 3, gold)
      .box(-3, 7, -2, 3, 8, 2, fur)
      .box(-3, 2, 4, 3, 4, 4, cream)
      .box(-1, 3, 5, 1, 4, 5, ink)
      .set(0, 4, 6, '#5C4450')
    for (const side of [-1, 1]) {
      skull.clear(side * 4, 7, -3)
      skull.box(side * 3, 7, -1, side * 5, 9, 1, fur)
      skull.box(side * 4, 8, 2, side * 5, 9, 2, shade)
      skull.clear(side * 5, 9, 1).clear(side * 5, 9, 2)
      skull.box(side * 2, 4, 4, side * 3, 6, 4, ink)
      skull.set(side * 2, 6, 4, claw)
      skull.set(side * 3, 3, 4, '#D7766C')
      skull.set(side * 4, 6, 3, fur)
    }
    const head = add(torso, [0, 8.6, 0.45], skull)
    const jaw = add(head, [0, 1, 1.55], new VoxelGrid()
      .box(-2, -1, 0, 2, 0, 3, shade)
      .box(-1, -1, 2, 1, -1, 4, cream)
      .box(-1, 0, 2, 1, 0, 3, '#8F535B'))
    const arm = (side: number) => new VoxelGrid()
      .box(-1, -4, -2, 1, 1, 1, fur)
      .box(side * -1, -6, -1, side * 2, -3, 2, gold)
      .box(0, -6, 3, side, -4, 3, cream)
      .set(0, -6, 4, claw).set(side * 2, -5, 3, claw)
    const leg = () => new VoxelGrid()
      .box(-2, -5, -2, 2, 0, 1, fur)
      .box(-2, -5, 1, 2, -3, 3, gold)
      .box(-1, -5, 3, 1, -4, 4, cream)
    return {
      torso, head, jaw,
      arms: [add(torso, [4.9, 6.3, 0.7], arm(1)), add(torso, [-4.9, 6.3, 0.7], arm(-1))],
      legs: [add(body, [3.1, 5.5, 0], leg()), add(body, [-3.1, 5.5, 0], leg())],
    }
  }, {
    voxelSize: size, mouth: [0, 1.0, 8.0], chest: [0, 11.7, 10], grip: [0, 3.4, 10],
    special: createVoxelBipedProjectile({
      grid: heartGrid(), size: 0.074, colors: ['#FFF0F4', '#FF8DBC', '#CF4779'],
      joint: 'torso', origins: [[0, 0.62, 0.63]], range: 1.08, spin: 0.14,
    }),
  })
}

const steel = '#506073'
const silver = '#A6B9C5'
const nickel = '#DCE4DA'
const coal = '#273442'
const brown = '#765A4B'
const aqua = '#67DFD7'
const diode = '#F45C48'

export function createAndromonVoxelRig() {
  const size = 0.087
  return createVoxelBipedRig((body, add) => {
    const torso = add(body, [0, 9.5, 0], new VoxelGrid()
      .box(-3, 0, -2, 3, 8, 2, coal)
      .box(-4, 5, -2, 4, 8, 2, steel)
      .box(-3, 4, 3, 3, 8, 3, silver)
      .box(-2, 7, 4, 2, 8, 4, nickel)
      .box(-1, 3, 3, 1, 6, 4, coal)
      .box(0, 4, 4, 0, 6, 4, aqua)
      .box(-3, 0, 3, 3, 1, 3, brown)
      .box(-1, 0, 4, 1, 1, 4, silver)
      .box(-1, 8, -1, 1, 10, 1, steel)
      .box(-2, 2, -3, 2, 7, -3, coal)
      .box(0, 2, -4, 0, 6, -4, brown)
      .set(0, 1, 4, diode))
    const head = add(torso, [0, 9.6, 0.3], new VoxelGrid()
      .box(-2, 0, -2, 2, 5, 2, silver)
      .box(-1, 5, -1, 1, 6, 2, nickel)
      .box(-2, 2, 3, 2, 4, 3, coal)
      .box(-2, 4, 4, 2, 4, 4, steel)
      .box(-1, 0, 3, 1, 1, 3, nickel)
      .box(-3, 1, -1, -3, 4, 1, steel)
      .box(3, 1, -1, 3, 3, 1, coal)
      .box(3, 2, 2, 3, 2, 3, brown)
      .set(-1, 3, 3, diode).set(1, 3, 3, diode).set(0, 5, 3, aqua))
    const jaw = add(head, [0, 0, 0.5], new VoxelGrid()
      .box(-1, -1, 0, 1, 0, 2, steel).box(-1, -1, 2, 1, -1, 3, nickel))
    const arm = (side: number) => new VoxelGrid()
      .box(-1, -4, -1, 1, 1, 1, side === 1 ? steel : coal)
      .box(-2, -1, -2, 2, 1, 2, side === 1 ? silver : nickel)
      .box(-1, -7, -1, 1, -4, 2, steel)
      .box(-2, -7, 1, 2, -4, 2, side === 1 ? silver : brown)
      .box(-1, -8, 0, 1, -7, 2, coal)
      .box(-1, -7, 3, 1, -6, 3, nickel)
      .set(0, -5, 3, side === 1 ? aqua : diode)
    const leg = (side: number) => new VoxelGrid()
      .box(-1, -5, -1, 1, 0, 1, side === 1 ? coal : steel)
      .box(side, -4, 1, side * 2, -2, 2, side === 1 ? brown : silver)
      .box(-2, -7, -1, 2, -5, 1, silver)
      .box(-2, -9, -1, 2, -7, 2, steel)
      .box(-2, -9, 2, 2, -8, 4, coal)
      .box(-1, -8, 4, 1, -8, 4, nickel)
      .set(side, -6, 2, aqua)
    return {
      torso, head, jaw,
      arms: [add(torso, [4.4, 7.8, 0], arm(1)), add(torso, [-4.4, 7.8, 0], arm(-1))],
      legs: [add(body, [2.7, 9.5, 0], leg(1)), add(body, [-2.7, 9.5, 0], leg(-1))],
    }
  }, {
    voxelSize: size, mouth: [0, 0.4, 6.2], chest: [0, 14.8, 9.2], grip: [0, 3.5, 9.4],
    special: createVoxelBipedProjectile({
      grid: new VoxelGrid()
        .box(-3, 0, -1, -2, 1, 1, aqua)
        .box(-1, 1, 0, 3, 2, 1, '#B7F9EC')
        .box(-2, 0, 0, 1, 1, 2, '#DBFFED')
        .box(2, 2, 1, 3, 2, 2, '#8FD2E2')
        .set(4, 2, 1, '#DBFFED').set(-4, -1, 0, '#2491AB'),
      size, colors: ['#F0FFF4', '#77F2DA', '#328EAB'], joint: 'hand',
      origins: [[0, -0.62, 0.26]], range: 1.05, spin: 3.7,
    }),
  })
}

const orange = '#EA6A26'
const fireShadow = '#A7312B'
const flame = '#F9AB3C'
const gold = '#FFD979'
const dark = '#592F35'

export function createMeramonVoxelRig() {
  const size = 0.082
  return createVoxelBipedRig((body, add) => {
    const torso = add(body, [0, 8.5, 0], new VoxelGrid()
      .box(-2, 0, -2, 2, 6, 2, orange)
      .box(-3, 4, -2, 3, 8, 2, orange)
      .box(-2, 3, 3, 2, 8, 3, flame)
      .box(-1, 3, 4, 1, 7, 4, gold)
      .box(-1, 8, -1, 1, 10, 2, flame)
      .box(-3, 0, 2, 3, 1, 2, fireShadow)
      .box(-1, 5, -3, 1, 9, -3, fireShadow)
      .box(-2, 6, -3, -2, 9, -3, orange)
      .box(2, 6, -3, 2, 8, -3, orange)
      .set(-2, 10, -3, flame).set(2, 9, -3, flame)
      .set(0, 9, -4, orange))
    const skull = new VoxelGrid()
      .box(-2, 0, -2, 2, 6, 2, orange)
      .box(-1, 3, 3, 1, 6, 3, gold)
      .box(-2, 2, 3, 2, 2, 3, fireShadow)
      .box(-2, 4, 3, -1, 5, 3, dark)
      .box(1, 4, 3, 2, 5, 3, dark)
      .set(-1, 4, 3, '#FFFAE1').set(1, 4, 3, '#FFFAE1')
      .box(-2, 6, -2, 2, 7, 1, flame)
      .box(-1, 7, -2, 1, 9, 0, orange)
      .box(0, 9, -3, 1, 10, -2, flame)
      .set(1, 11, -3, gold)
      .box(2, 6, -1, 3, 8, 0, fireShadow)
      .set(3, 9, -1, flame)
      .box(-3, 6, -2, -2, 8, 0, orange)
      .set(-3, 9, 0, gold)
    const head = add(torso, [0, 9.1, 0.55], skull)
    const jaw = add(head, [0, 0.65, 0.6], new VoxelGrid()
      .box(-1, -1, 0, 1, 0, 2, fireShadow).box(-1, -1, 2, 1, -1, 3, flame))
    const arm = (side: number) => new VoxelGrid()
      .box(-1, -4, -1, 1, 1, 1, orange)
      .box(0, -7, 0, side * 2, -4, 2, flame)
      .box(side, -7, 1, side * 2, -5, 3, gold)
      .box(side, -4, -1, side * 2, -2, 0, fireShadow)
      .box(side * 2, -2, -2, side * 2, 0, -1, orange)
      .set(side * 2, 1, -2, flame)
    const leg = (side: number) => new VoxelGrid()
      .box(-1, -5, -1, 1, 0, 2, orange)
      .box(-1, -8, -1, 1, -5, 2, fireShadow)
      .box(-2, -8, 1, 2, -7, 3, flame)
      .box(-1, -8, 4, 1, -8, 4, gold)
      .box(side, -5, 2, side * 2, -3, 2, flame)
      .set(side * 2, -3, 1, gold)
    return {
      torso, head, jaw,
      arms: [add(torso, [3.7, 7.6, 0.4], arm(1)), add(torso, [-3.7, 7.6, 0.4], arm(-1))],
      legs: [add(body, [2.8, 8.5, 0], leg(1)), add(body, [-2.8, 8.5, 0], leg(-1))],
    }
  }, {
    voxelSize: size, mouth: [0, 0.9, 6.4], chest: [0, 13.4, 9.1], grip: [0, 3.5, 9.2],
    special: createVoxelBipedProjectile({
      grid: new VoxelGrid()
        .box(-2, -1, -2, 2, 1, 2, orange)
        .box(-1, -1, 2, 1, 1, 4, gold)
        .box(-1, 1, -2, 1, 3, 0, flame)
        .set(-1, 4, -1, gold).set(1, 3, -2, fireShadow)
        .box(-2, 0, -4, -1, 1, -2, fireShadow)
        .box(1, -1, -4, 2, 0, -2, orange),
      size: 0.086, colors: ['#FFEFBD', '#FFAC3D', '#E54B29'],
      joint: 'hand', origins: [[0.07, -0.57, 0.31]], range: 1.05, spin: 0.52,
    }),
  })
}
