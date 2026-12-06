import { Group } from 'three'
import { createVoxelBipedProjectile } from './voxelBipedProjectile'
import { createVoxelBipedRig } from './voxelBipedRig'
import { VoxelGrid } from './voxelBuilder'
import { ellipsoid, named, sweptWing, voxelLine, voxelRing } from './voxelSculpt'

export function createDemiDevimonVoxelRig() {
  const size = 0.093
  const navy = '#4D497E'
  const dark = '#2D294C'
  const red = '#AD485E'
  const pale = '#D2C2BF'
  const torso = ellipsoid(new VoxelGrid(), [0, 1.6, -0.2], [3.7, 3.25, 3], navy)
  const head = ellipsoid(new VoxelGrid(), [0, 1.9, 0.15], [4.5, 4.3, 3.9], '#69629B')
  head.box(-1, 3, 3, 1, 4, 3, pale).set(0, 2, 4, pale).set(0, 5, 3, pale)
    .set(-1, 3, 4, dark).set(1, 3, 4, dark)
    .set(0, -1, 4, '#95526E')
  for (const side of [-1, 1]) {
    voxelLine(head, [side * 2, 4, -0.6], [side * 3, 7, -1.8], dark, 1)
    head.box(side * 2, 0, 2, side * 3, 1, 3, dark)
      .set(side * 2, 1, 4, '#FFDC66').set(side * 3, 0, 3, red)
  }
  const batWing = (side: number) => sweptWing(side, 10, 5, 7, dark, '#584F86', '#8070A4', 'membrane')
  const clawFoot = () => voxelLine(new VoxelGrid(), [0, 0, 0], [0, -2, 1], red, 1.2)
    .set(-1, -3, 2, pale).set(0, -3, 3, pale).set(1, -3, 2, pale)

  return createVoxelBipedRig(
    (body, add) => {
      const t = add(body, [0, 3.5, 0], torso)
      const h = add(t, [0, 4.4, 0.2], head)
      const jaw = add(h, [0, 0.2, 0.8], new VoxelGrid().box(-1, 0, 0, 1, 0, 2, dark))
      return {
        torso: t,
        head: h,
        jaw,
        arms: [new Group(), new Group()],
        legs: [add(body, [1.8, 3.5, 0], clawFoot()), add(body, [-1.8, 3.5, 0], clawFoot())],
        wings: [named(add(t, [2.0, 3.8, -2.2], batWing(1)), 'bat-wings'), add(t, [-2.0, 3.8, -2.2], batWing(-1))],
      }
    },
    {
      voxelSize: size,
      mouth: [0, 0.3, 7.4],
      chest: [0, 6.8, 8.4],
      grip: [0, 2.4, 7.2],
      special: createVoxelBipedProjectile({
        grid: new VoxelGrid().box(0, 0, -2, 0, 0, 4, '#67E8F9').set(0, 0, 5, '#FFFFFF'),
        size,
        colors: ['#FFFFFF', '#67E8F9', '#7E22CE'],
        joint: 'torso',
        origins: [[0, 0.4, 0.5]],
        range: 0.9,
        spin: 0,
      }),
    }
  )
}

export function createDevimonVoxelRig() {
  const size = 0.076
  const black = '#211E2E'
  const slate = '#484356'
  const crimson = '#BD3849'
  const purple = '#493950'
  const torso = ellipsoid(new VoxelGrid(), [0, 5.8, 0], [4, 4.25, 2.8], black)
    .box(-1, 0, -1, 1, 4, 1, slate).box(-3, 8, -1, 3, 8, 1, slate)
  voxelLine(torso, [-2, 7, 3], [1, 4, 3], crimson)
  voxelLine(torso, [2, 7, 3], [-1, 4, 3], crimson)
  torso.set(0, 6, 3, '#E26062')
  const head = ellipsoid(new VoxelGrid(), [0, 2.15, 0], [3.25, 3.55, 2.85], black)
  ellipsoid(head, [0, -0.45, 2.25], [1.95, 1.65, 1.55], '#AFA3AB')
  for (const side of [-1, 1]) {
    voxelLine(head, [side * 2, 3, -0.5], [side * 3, 8, -1.75], black, 1.2)
    voxelLine(head, [side * 2, 2, 2], [side, 1, 3], '#DA4A59')
  }
  const longArm = () => ellipsoid(new VoxelGrid(), [0, -2, 0], [1.85, 3.35, 1.7], black)
    .box(-1, -7, 0, 1, -3, 1, slate).box(-2, -10, 0, 2, -8, 2, purple)
    .box(-2, -12, 2, -2, -10, 3, black).box(0, -13, 3, 0, -10, 3, black)
    .box(2, -12, 2, 2, -10, 3, black).set(0, -13, 4, '#77677E')
  const leg = () => ellipsoid(new VoxelGrid(), [0, -3.7, 0], [1.65, 4.5, 1.6], black)
    .box(-1, -8, 0, 1, -6, 2, slate).set(0, -8, 3, purple)
  const batWing = (side: number) => sweptWing(side, 12, 8, 10, black, purple, slate, 'membrane')

  return createVoxelBipedRig(
    (body, add) => {
      const t = add(body, [0, 8.5, 0], torso)
      const h = add(t, [0, 8.8, 0.3], head)
      const jaw = add(h, [0, 0.3, 0.8], new VoxelGrid().box(-1, 0, 0, 1, 0, 2, black))
      return {
        torso: t,
        head: h,
        jaw,
        arms: [named(add(t, [3.2, 7.6, 0.2], longArm()), 'death-claws'), add(t, [-3.2, 7.6, 0.2], longArm())],
        legs: [add(body, [2.1, 8.5, 0], leg()), add(body, [-2.1, 8.5, 0], leg())],
        wings: [add(t, [2.4, 7.4, -2.5], batWing(1)), add(t, [-2.4, 7.4, -2.5], batWing(-1))],
      }
    },
    {
      voxelSize: size,
      mouth: [0, 0.4, 8.0],
      chest: [0, 13.4, 9.6],
      grip: [0, 4.0, 8.8],
      special: createVoxelBipedProjectile({
        grid: new VoxelGrid().box(-2, -2, -2, 2, 2, 2, '#9333EA').box(-1, -1, 2, 1, 1, 4, crimson),
        size,
        colors: ['#FFFFFF', '#C084FC', '#DC2626'],
        joint: 'hand',
        origins: [[0, -0.45, 0.5]],
        range: 0.96,
        spin: 5,
      }),
    }
  )
}

export function createMyotismonVoxelRig() {
  const size = 0.08
  const coat = '#3A4775'
  const crimson = '#941D42'
  const pale = '#E9DAC7'
  const blond = '#DBA864'
  const mask = '#254675'
  const torso = ellipsoid(new VoxelGrid(), [0, 5.2, 0], [3.75, 4.65, 2.75], coat)
    .box(-1, 0, -1, 1, 4, 1, '#273355').box(-1, 6, 2, 1, 8, 3, pale)
    .set(0, 6, 3, '#BC3D50').box(-2, 3, 1, 2, 3, 2, '#AD835C')
  const head = ellipsoid(new VoxelGrid(), [0, 1.7, 0], [2.95, 3.4, 2.9], pale)
  ellipsoid(head, [0, 3.25, -0.45], [3.05, 2.4, 2.9], blond)
  for (const side of [-1, 1]) {
    head.box(side, 1, 2, side * 2, 3, 3, mask).set(side, 2, 3, '#EA7884')
    voxelLine(head, [side * 2, 3, -1], [side * 3, 1, -2], blond, 1)
    head.set(side * 2, 0, 3, '#F9ECDA')
  }
  const cape = new VoxelGrid()
  for (let y = -15; y <= 4; y++) {
    const width = y >= 1 ? 4 + Math.floor(y / 2) : 4 + Math.floor(-y / 3)
    for (let x = -width; x <= width; x++) {
      if (y > 1 && Math.abs(x) < y - 1) continue
      const z = -Math.floor(Math.max(0, -y) / 5) + Math.floor(Math.abs(x) / 3)
      cape.set(x, y, z - 1, '#242039').set(x, y, z, Math.abs(x) % 3 === 1 ? '#671A3B' : crimson)
    }
  }
  const arm = () => ellipsoid(new VoxelGrid(), [0, -2.6, 0], [1.65, 4.4, 1.6], coat)
    .box(-1, -5, 0, 1, -4, 2, crimson).box(-1, -7, 0, 1, -6, 2, pale)
  const leg = () => ellipsoid(new VoxelGrid(), [0, -3.5, 0], [1.55, 4.45, 1.6], coat)
    .box(-1, -8, 0, 1, -5, 2, '#252B45').set(0, -8, 3, '#465475')

  return createVoxelBipedRig(
    (body, add) => {
      const t = add(body, [0, 8.5, 0], torso)
      named(add(t, [0, 8.5, -2.9], cape), 'vampire-cape')
      const h = add(t, [0, 8.8, 0.2], head)
      const jaw = add(h, [0, 0.3, 0.8], new VoxelGrid().box(-1, 0, 0, 1, 0, 2, pale))
      return {
        torso: t,
        head: h,
        jaw,
        arms: [add(t, [3.6, 7.4, 0.2], arm()), add(t, [-3.6, 7.4, 0.2], arm())],
        legs: [add(body, [2.1, 8.5, 0], leg()), add(body, [-2.1, 8.5, 0], leg())],
      }
    },
    {
      voxelSize: size,
      mouth: [0, 0.4, 8.0],
      chest: [0, 13.4, 9.6],
      grip: [0, 4.0, 8.8],
      special: createVoxelBipedProjectile({
        grid: new VoxelGrid().box(-3, 0, -1, 3, 0, 2, '#581C87').set(-2, 1, 1, crimson).set(2, 1, 1, crimson),
        size,
        colors: ['#FFFFFF', '#E879F9', '#7E22CE'],
        joint: 'torso',
        origins: [[0, 0.5, 0.56]],
        range: 0.96,
        spin: 6,
      }),
    }
  )
}

export function createVenomMyotismonVoxelRig() {
  const size = 0.075
  const crimson = '#B94554'
  const armor = '#495681'
  const blue = '#758AB7'
  const gold = '#D4AA63'
  const wingColor = '#754C85'
  const torso = ellipsoid(new VoxelGrid(), [0, 5.3, -0.1], [5.9, 5.25, 3.65], armor)
  ellipsoid(torso, [0, 0.5, 1], [3.7, 4.1, 3.3], crimson)
  const maw = ellipsoid(new VoxelGrid(), [0, 0, 0], [3.25, 3.5, 1.75], '#502849')
  for (let x = -2; x <= 2; x++) {
    maw.set(x, 1, 1, '#F3D6A5').set(x, -2, 1, '#F3D6A5')
  }
  maw.box(-1, 0, 1, 1, 0, 1, '#D65C69').set(0, 2, 1, gold)
  const head = ellipsoid(new VoxelGrid(), [0, 2.1, 0], [4.05, 3.9, 3.35], crimson)
  ellipsoid(head, [0, 1.3, 2], [2.9, 2.5, 2.5], armor)
  for (const side of [-1, 1]) {
    voxelLine(torso, [side * 3, 7, 2], [side * 5, 4, 3], blue, 1.35)
    voxelLine(torso, [side * 3, 6, 3], [side, 3, 4], gold)
    voxelLine(head, [side * 2, 3, 0], [side * 5, 7, -1], crimson, 1)
    head.set(side * 2, 2, 4, '#FA774C').set(side, 0, 4, '#F2DCC9')
  }
  const arm = () => ellipsoid(new VoxelGrid(), [0, -2.2, 0], [2.3, 4.4, 2.05], armor)
    .box(-2, -6, 0, 2, -4, 1, blue).box(-1, -8, 0, 1, -6, 2, crimson)
    .set(-1, -8, 3, '#E9DEC3').set(1, -8, 3, '#E9DEC3')
  const leg = () => ellipsoid(new VoxelGrid(), [0, -2.45, 0], [2.3, 3.5, 2.25], crimson)
    .box(-1, -8, -1, 1, -5, 1, armor).box(-2, -8, 1, 2, -7, 3, '#342F51')
    .set(-1, -8, 4, gold).set(1, -8, 4, gold)
  const wing = (side: number) => sweptWing(side, 12, 7, 9, '#412B53', wingColor, '#A378AF', 'membrane')

  return createVoxelBipedRig(
    (body, add) => {
      const t = add(body, [0, 8.5, 0], torso)
      named(add(t, [0, 1.8, 3.35], maw), 'abdomen-maw')
      const h = add(t, [0, 9.4, 0.4], head)
      const jaw = add(h, [0, 0.4, 1.0], new VoxelGrid().box(-2, -1, 0, 2, 0, 4, '#FFFFFF'))
      return {
        torso: t,
        head: h,
        jaw,
        arms: [add(t, [4.6, 7.6, 0.2], arm()), add(t, [-4.6, 7.6, 0.2], arm())],
        legs: [add(body, [2.5, 8.5, 0], leg()), add(body, [-2.5, 8.5, 0], leg())],
        wings: [add(t, [3.0, 7.6, -2.5], wing(1)), add(t, [-3.0, 7.6, -2.5], wing(-1))],
      }
    },
    {
      voxelSize: size,
      mouth: [0, 0.5, 8.6],
      chest: [0, 13.5, 10.2],
      grip: [0, 4.0, 9.4],
      special: createVoxelBipedProjectile({
        grid: new VoxelGrid().box(-2, -2, -2, 2, 2, 2, '#DC2626').box(-1, -1, 2, 1, 1, 4, '#A855F7'),
        size,
        colors: ['#FFFFFF', '#E879F9', '#DC2626'],
        joint: 'torso',
        origins: [[0, 0.42, 0.6]],
        range: 0.98,
        spin: 3,
      }),
    }
  )
}

export function createPiedmonVoxelRig() {
  const size = 0.078
  const black = '#292B48'
  const white = '#F3E5D2'
  const red = '#A83850'
  const gold = '#E0AE61'
  const teal = '#3E7C81'
  const torso = ellipsoid(new VoxelGrid(), [0, 5, 0], [3.8, 4.4, 2.75], black)
  ellipsoid(torso, [1.65, 5.3, 1.25], [2.1, 3.9, 1.6], red)
  ellipsoid(torso, [-1.7, 5.2, 1.25], [2.1, 3.65, 1.6], teal)
  torso.box(-2, 2, 1, 2, 2, 2, gold).set(0, 6, 3, white)
  const head = ellipsoid(new VoxelGrid(), [0, 1.65, 0], [3.2, 3.35, 2.7], white)
  const backpack = new VoxelGrid().box(-2, 0, -1, 2, 4, 1, '#583D65')
    .box(-2, 4, 1, 2, 4, 1, gold)
  for (const side of [-1, 1]) {
    const velvet = side === 1 ? red : teal
    voxelLine(head, [side, 4, 0], [side * 3, 6, -1], velvet, 1.3)
    voxelLine(head, [side * 3, 6, -1], [side * 5, 3, -2], velvet, 1)
    head.set(side * 5, 3, -2, gold).set(side, 2, 3, black).set(side * 2, 1, 2, red)
    voxelLine(backpack, [side, 1, -0.5], [side * 5, 11, -1], '#CCD1E5')
    voxelLine(backpack, [side * 2, 1, 0.5], [side * 7, 7, 0], '#AAB7CD')
    backpack.box(side * 4 - 1, 8, -1, side * 4 + 1, 8, -1, gold)
    backpack.set(side * 6, 6, 0, gold)
    torso.box(side, 8, 2, side * 3, 9, 3, white)
  }
  head.set(0, 0, 3, '#A25363')
  const arm = (side: number) => ellipsoid(new VoxelGrid(), [0, -2.45, 0], [1.85, 3.9, 1.75], side === 1 ? red : teal)
    .box(-1, -5, 0, 1, -4, 1, gold).box(-1, -6, 0, 1, -5, 2, white)
  const leg = (side: number) => ellipsoid(new VoxelGrid(), [0, -2.9, 0], [1.8, 3.9, 1.85], side === 1 ? teal : red)
    .box(-1, -8, -1, 1, -5, 2, black).set(0, -8, 3, gold)

  return createVoxelBipedRig(
    (body, add) => {
      const t = add(body, [0, 8.5, 0], torso)
      named(add(t, [0, 5.9, -3.7], backpack), 'trump-swords')
      const h = add(t, [0, 8.6, 0.2], head)
      const jaw = add(h, [0, 0.3, 0.8], new VoxelGrid().box(-1, 0, 0, 1, 0, 2, white))
      return {
        torso: t,
        head: h,
        jaw,
        arms: [add(t, [3.6, 7.4, 0.2], arm(1)), add(t, [-3.6, 7.4, 0.2], arm(-1))],
        legs: [add(body, [2.1, 8.5, 0], leg(1)), add(body, [-2.1, 8.5, 0], leg(-1))],
      }
    },
    {
      voxelSize: size,
      mouth: [0, 0.4, 8.0],
      chest: [0, 13.4, 9.6],
      grip: [0, 4.0, 8.8],
      special: createVoxelBipedProjectile({
        grid: new VoxelGrid().box(0, 0, -3, 0, 0, 5, '#E2E8F0').box(-2, 0, 0, 2, 0, 1, gold),
        size,
        colors: ['#FFFFFF', '#BAE6FD', '#DC2626'],
        joint: 'hand',
        origins: [[0, -0.4, 0.48]],
        range: 0.96,
        spin: 9,
      }),
    }
  )
}

function createEtemonFamilyRig(isMetal: boolean) {
  const size = 0.081
  const fur = isMetal ? '#A7B9CD' : '#E68244'
  const shade = isMetal ? '#637993' : '#A94B48'
  const belly = isMetal ? '#E6EDF3' : '#F4CB91'
  const shades = '#292736'
  const torso = ellipsoid(new VoxelGrid(), [0, 3.6, -0.1], [4.3, 4.7, 3.55], fur)
  ellipsoid(torso, [0, 3.6, 2.45], [3.25, 3.65, 1.5], belly)
  const head = ellipsoid(new VoxelGrid(), [0, 1.65, 0], [4.15, 3.95, 3.65], fur)
  ellipsoid(head, [0, 0.35, 2.55], [3.25, 2.0, 2.0], belly)
  head.box(-3, 2, 3, 3, 3, 3, shades).set(-2, 3, 4, '#757892').set(2, 3, 4, '#757892')
    .box(-1, 0, 4, 1, 0, 4, shade).set(0, 1, 4, '#56424E')
  for (const side of [-1, 1]) {
    ellipsoid(head, [side * 4, 1.85, -0.55], [1.65, 1.85, 1.4], shade)
    head.set(side * 5, 2, 0, belly)
    if (isMetal) {
      voxelLine(torso, [side * 3, 6, 1], [side * 3, 1, 2], shade)
      head.set(side * 2, 4, 2, '#F4F8F8')
    }
  }
  const arm = () => ellipsoid(new VoxelGrid(), [0, -2.35, 0], [1.95, 4.6, 1.75], fur)
    .box(-1, -6, 0, 1, -4, 2, shade).set(0, -5, 2, belly)
  const leg = () => ellipsoid(new VoxelGrid(), [0, -2.8, 0], [1.75, 3.8, 1.65], fur)
    .box(-1, -7, 0, 1, -5, 2, shade).set(0, -7, 3, belly)
  const charm = ellipsoid(new VoxelGrid(), [0, -1, 0], [1.65, 1.75, 1], '#C68E58')
  ellipsoid(charm, [0, 1.25, 0], [1.58, 1.32, 1.12], '#D8A664')
  charm.set(-1, 2, 0, '#905B57').set(1, 2, 0, '#905B57').set(0, 1, 1, '#5F494F')
    .set(-1, -2, 0, '#9F6B5E').set(1, -2, 0, '#9F6B5E')
  const engraving = new VoxelGrid()
  voxelLine(engraving, [-2, -1, 0], [-2, 1, 0], '#56647F')
  voxelLine(engraving, [-2, 0, 0], [-1, 1, 0], '#56647F')
  voxelLine(engraving, [-2, 0, 0], [-1, -1, 0], '#56647F')
  engraving.box(0, -1, 0, 0, 1, 0, '#56647F').box(2, -1, 0, 2, 1, 0, '#56647F')
    .set(1, 0, 0, '#56647F')

  return createVoxelBipedRig(
    (body, add) => {
      const t = add(body, [0, 7.5, 0], torso)
      if (isMetal) named(add(t, [0, 5, 3.95], engraving), 'king-etching')
      else named(add(t, [3.2, 1.4, 2.85], charm), 'monzaemon-charm')
      const h = add(t, [0, 7.8, 0.3], head)
      const jaw = add(h, [0, 0.3, 0.9], new VoxelGrid().box(-2, 0, 0, 2, 0, 3, belly))
      return {
        torso: t,
        head: h,
        jaw,
        arms: [add(t, [3.6, 6.4, 0.2], arm()), add(t, [-3.6, 6.4, 0.2], arm())],
        legs: [add(body, [2.1, 7.5, 0], leg()), add(body, [-2.1, 7.5, 0], leg())],
        tail: add(t, [0, 1.2, -2.5], voxelLine(new VoxelGrid(), [0, 0, 0], [0, 2, -4], fur, 1)),
      }
    },
    {
      voxelSize: size,
      mouth: [0, 0.4, 8.2],
      chest: [0, 12.2, 9.6],
      grip: [0, 3.6, 8.8],
      special: createVoxelBipedProjectile({
        grid: new VoxelGrid().box(-2, -2, -2, 2, 2, 2, isMetal ? '#FACC15' : '#9333EA').set(0, 0, 3, '#FFFFFF'),
        size,
        colors: isMetal ? ['#FFFFFF', '#FDE047', '#64748B'] : ['#FFFFFF', '#C084FC', '#1E1B4B'],
        joint: 'torso',
        origins: [[0, 0.48, 0.56]],
        range: 0.94,
        spin: 5,
      }),
    }
  )
}

export const createEtemonVoxelRig = () => createEtemonFamilyRig(false)
export const createMetalEtemonVoxelRig = () => createEtemonFamilyRig(true)

export function createPuppetmonVoxelRig() {
  const size = 0.084
  const steel = '#989C9C'
  const silver = '#C4C8C4'
  const red = '#B43A3D'
  const blue = '#327C9F'
  const dark = '#4A4849'
  const gold = '#E0AF62'
  const torso = ellipsoid(new VoxelGrid(), [0, 3.4, 0], [3.35, 3.8, 2.3], steel)
    .box(-2, -1, -2, 2, 2, 2, blue)
    .box(-2, 2, 2, 2, 2, 3, dark).set(0, 2, 3, silver)
  const head = ellipsoid(new VoxelGrid(), [0, 1.5, 0], [3.55, 3.5, 3.15], steel)
  ellipsoid(head, [0, 3.65, -0.2], [4.2, 1.15, 3.4], '#853735')
  ellipsoid(head, [0.25, 5.15, -0.55], [3.95, 2.75, 2.95], red)
  voxelLine(head, [2, 6, -1], [4, 5, -2.7], red, 1.2)
  voxelLine(head, [4, 5, -2.7], [5, 8, -3.6], red)
  ellipsoid(head, [5, 8, -3.6], [1.35, 1.2, 1.25], gold)
  voxelLine(head, [0, 1, 2], [0, 0, 6], silver, 1)
  voxelLine(head, [0, 0, 6], [0, 0, 8], '#D5D8D3')
  head.set(0, 5, 3, gold).set(0, 6, 3, gold).set(-1, 5, 3, '#F3C85E').set(1, 5, 3, '#F3C85E')
    .set(0, 5, 4, dark)
  const frame = new VoxelGrid()
  for (const side of [-1, 1]) {
    head.box(side, 1, 3, side * 2, 2, 3, dark)
      .set(side * 2, 2, 3, '#AF4A4D').set(side, 2, 4, '#FCF1DA')
      .set(side * 3, 0, 1, silver).set(side * 3, 1, 1, dark)
    torso.box(side * 2, 3, 2, side * 2, 6, 2, blue)
    for (let y = 3; y <= 5; y++) torso.set(side * 2, y, 3, gold)
    const z = side === 1 ? 0 : -1
    voxelLine(frame, [-side * 5, -5, z], [side * 6, 7, z], '#676A64', 1.6)
    voxelLine(frame, [-side * 5, -5, z - 1], [side * 6, 7, z - 1], '#A1A297', 1)
    voxelLine(frame, [side * 5, 6, z - 2], [side * 6, 2, -2], red)
    voxelLine(frame, [side * 6, 2, -2], [side * 6, -6, -2], red)
    voxelLine(frame, [side * 6, -6, -2], [side * 4, -7, -1], '#78393F')
    frame.set(side * 6, 7, z, dark).set(side * 5, 5, z - 2, silver)
  }
  const arm = () => ellipsoid(new VoxelGrid(), [0, -1.85, 0], [1.5, 3.5, 1.5], steel)
    .box(-1, -3, -1, 1, -2, 1, dark).set(0, -3, 2, silver)
    .box(-1, -4, 0, 1, -4, 2, '#BCC2B1')
    .box(-1, -6, 0, 1, -5, 2, '#E2E4D4').set(-1, -7, 2, '#C4CBBE').set(1, -7, 2, '#C4CBBE')
  const leg = () => ellipsoid(new VoxelGrid(), [0, -1.95, 0], [1.6, 3.4, 1.6], steel)
    .box(-1, -1, -1, 1, 0, 1, blue).box(-1, -4, -1, 1, -3, 1, silver)
    .box(-1, -6, -1, 1, -4, 2, steel).box(-1, -6, 2, 1, -6, 3, dark)
  const hammer = voxelLine(new VoxelGrid(), [0, -4, 0], [0, 5, 0], '#765049', 1)
  const drum = new VoxelGrid()
  for (let z = -3; z <= 3; z++) {
    ellipsoid(drum, [0, 0, z], [3.45, 3.45, 0.6], Math.abs(z) > 2 ? silver : '#606572')
  }
  for (const [x, y] of [[-2, 0], [-1, 2], [1, 2], [2, 0], [1, -2], [-1, -2]]) {
    drum.set(x, y, 4, dark).set(x, y, 5, gold)
      .set(x, y, -4, '#777E88')
  }
  drum.set(0, 0, 4, '#DDE0DD').set(0, 0, -4, dark)

  return createVoxelBipedRig(
    (body, add) => {
      const t = add(body, [0, 6.5, 0], torso)
      const h = add(t, [0, 6.8, 0.2], head)
      named(add(t, [0, 3.8, -3.75], frame), 'cross-frame')
      const left = add(t, [3.0, 5.4, 0.2], arm())
      const weapon = named(add(left, [2.2, -5.55, 2.2], hammer), 'bullet-hammer')
      named(add(weapon, [0, 4.9, 0.45], drum), 'revolver-cylinder')
      const jaw = add(h, [0, -0.25, 0.8], new VoxelGrid().box(-1, 0, 0, 1, 0, 2, steel))
      return {
        torso: t,
        head: h,
        jaw,
        arms: [left, add(t, [-3.0, 5.4, 0.2], arm())],
        legs: [add(body, [1.9, 6.5, 0], leg()), add(body, [-1.9, 6.5, 0], leg())],
      }
    },
    {
      voxelSize: size,
      mouth: [0, 0.4, 7.8],
      chest: [0, 11.2, 9.2],
      grip: [0, 3.4, 8.4],
      special: createVoxelBipedProjectile({
        grid: new VoxelGrid().box(-2, -2, -2, 2, 2, 2, '#F97316').box(-1, -1, 2, 1, 1, 4, '#FFFFFF'),
        size,
        colors: ['#FFFBEB', '#FB923C', '#DC2626'],
        joint: 'hand',
        origins: [[0, -0.35, 0.46]],
        range: 0.94,
        spin: 6,
      }),
    }
  )
}

export function createApocalymonVoxelRig() {
  const size = 0.074
  const slate = '#414B65'
  const armor = '#596682'
  const shadow = '#2A2936'
  const charcoal = '#35363E'
  const gray = '#646573'
  const skin = '#B5AAC1'
  const red = '#9E2D48'
  const redShade = '#6B2137'
  const leather = '#665052'
  const torso = ellipsoid(new VoxelGrid(), [0, 6.3, 0], [4.75, 4.0, 2.75], slate)
  ellipsoid(torso, [0, 2.65, 0.25], [2.85, 4.1, 2.25], slate)
  torso.box(-2, 0, -1, 2, 1, 1, shadow).set(0, 7, 3, armor)
  for (const side of [-1, 1]) {
    voxelLine(torso, [side, 8, 2], [side * 4, 8, 1.6], armor, 1)
    for (let rib = 0; rib < 3; rib++) {
      const y = 6 - rib * 1.48
      voxelLine(torso, [side, y - 1, 2.15], [side * (3.3 - 0.68 * rib), y, 2.25], shadow)
      torso.set(side, y, 3, armor)
    }
    voxelLine(torso, [side * 2, 2, 0.4], [side * 4, -3, 1.2], slate, 1.55)
    voxelLine(torso, [side * 4, -3, 1.2], [side * 6, -7, 1.1], slate, 1)
  }
  const head = ellipsoid(new VoxelGrid(), [0, 1.9, 0.1], [3.25, 3.65, 2.85], charcoal)
  const helm = new VoxelGrid()
  for (const side of [-1, 1]) {
    const rise = side === 1 ? 2 : 0
    voxelLine(helm, [side * 2, 2, -1], [side * 5, 4, -1.7], charcoal, 2.25)
    voxelLine(helm, [side * 5, 4, -1.7], [side * 6, 7 + rise, -2.4], charcoal, 1.85)
    voxelLine(helm, [side * 6, 7 + rise, -2.4], [side * 4.5, 10 + rise, -1.7], charcoal, 1.15)
    voxelLine(helm, [side * 4.5, 10 + rise, -1.7], [side * 2.6, 11 + rise, -1.4], shadow)
    voxelLine(helm, [side * 3, 3, 0], [side * 5.25, 6 + rise, -0.8], gray)
    voxelLine(head, [side * 2, 2, 1.7], [side, -0.5, 2.8], skin, 1)
    voxelLine(head, [side * 2, 3, 2], [side, 2, 3], '#E7B071')
    voxelLine(head, [side * 2, 1, 2.3], [side, 0, 3], shadow)
  }
  head.set(0, 4, 2, '#51566B').set(0, 1, 4, '#D0B8C7').set(0, 0, 3, charcoal)

  const cape = new VoxelGrid()
  for (let y = -17; y <= 1; y++) {
    const drop = 1 - y
    const width = Math.round(4.1 + drop * 0.44)
    for (let x = -width; x <= width; x++) {
      const fold = Math.abs(x)
      if (drop > 10 && fold < (drop - 10) * 1.32) continue
      if (drop > 14 && x < 0 && fold < 10) continue
      const z = Math.floor(fold * 0.64) - Math.floor(drop * 0.42) - (x < 0 ? 1 : 0)
      const edge = fold >= width - 1
      cape.set(x, y, z - 1, edge ? gray : charcoal)
      cape.set(x, y, z, edge ? charcoal : fold % 3 === 2 ? redShade : red)
    }
  }

  const arm = (side: number) => {
    const grid = voxelLine(new VoxelGrid(), [0, 0, 0], [side, -3, 0.3], slate, 1.55)
    voxelLine(grid, [side, -3, 0.3], [side * 2, -7, 0.65], leather, 1.25)
    for (const y of [-4, -6]) grid.set(side * 2, y, 2, '#8D6A64')
    ellipsoid(grid, [side * 2.1, -8.2, 1.1], [1.8, 2.05, 1.35], slate)
    for (const digit of [-1, 0, 1]) {
      const x = side * 2 + digit * 1.25
      voxelLine(grid, [x, -8.5, 1.8], [x + side * 0.65, -11, 2.8], slate)
      grid.set(x + side * 0.65, -12, 3, '#C64855')
    }
    grid.set(side * 4, -9, 2.5, red)
    return grid
  }
  const leg = (side: number) => {
    const grid = voxelLine(new VoxelGrid(), [0, 0, 0], [-side * 0.5, -5, 0.4], slate, 1.62)
    voxelLine(grid, [-side * 0.5, -4, 0.4], [side * 0.33, -8, -0.3], leather, 1.35)
    for (const y of [-5, -7]) grid.set(0, y, 1, '#87645F')
    grid.box(-1, -10, -1, 1, -8, 1, charcoal)
      .box(-1, -10, 1, 1, -9, 3, shadow)
      .set(0, -10, 4, gray)
    return grid
  }
  return createVoxelBipedRig(
    (body, add) => {
      const t = add(body, [0, 10.5, 0], torso)
      const h = add(t, [0, 9.3, 0.3], head)
      named(add(h, [0, 0, 0.3], helm), 'crescent-helm')
      named(add(t, [0, 8.8, -3.6], cape), 'lined-cape')
      return {
        torso: t,
        head: h,
        jaw: add(h, [0, -0.5, 1.65], new VoxelGrid().box(-1, 0, 0, 1, 0, 1, skin)),
        arms: [add(t, [4.15, 7.7, 0.15], arm(1)), add(t, [-4.15, 7.7, 0.15], arm(-1))],
        legs: [add(body, [1.85, 10.5, 0.3], leg(1)), add(body, [-1.85, 10.5, -0.2], leg(-1))],
      }
    },
    {
      voxelSize: size,
      mouth: [0, 0.15, 6.6],
      chest: [0, 15.6, 9.4],
      grip: [0, 2.3, 8.75],
      special: createVoxelBipedProjectile({
        grid: ellipsoid(new VoxelGrid(), [0, 0, 0], [3.05, 3.05, 3.05], '#4A236A')
          .box(-1, -1, 2, 1, 1, 4, '#D44F83'),
        size,
        colors: ['#EFDBF0', '#C85786', '#55286D'],
        joint: 'torso',
        origins: [[0, 0.52, 0.6]],
        range: 0.96,
        spin: 3,
      }),
    }
  )
}

export function createDiaboromonVoxelRig() {
  const size = 0.072
  const slate = '#514960'
  const cyber = '#7C6D88'
  const crimson = '#AB465E'
  const core = '#E8BD60'
  const torso = ellipsoid(new VoxelGrid(), [0, 4.8, 0], [3.35, 4.95, 2.75], slate)
  ellipsoid(torso, [0, 6.2, 1.1], [3.55, 3.2, 2.6], cyber)
  voxelRing(torso, [0, 6, 3.6], [2.05, 2.05], '#AF935B')
  torso.box(-1, 5, 4, 1, 7, 4, '#32283E').set(0, 6, 5, crimson).set(0, 6, 6, core)
  const head = ellipsoid(new VoxelGrid(), [0, 1.8, 0], [3.55, 3.65, 3.5], slate)
  ellipsoid(head, [0, 0.2, 2.05], [2.5, 1.45, 2.1], '#44384D')
  for (const side of [-1, 1]) {
    voxelLine(head, [side * 2, 3, -0.5], [side * 5, 7, -3], cyber, 1)
    voxelLine(head, [side * 3, 1, 0.5], [side * 5, 2, -1.5], slate, 1)
    head.box(side, 1, 3, side * 2, 2, 4, '#342B44')
      .set(side, 2, 4, '#F2C88D').set(side * 2, 2, 4, crimson)
    head.set(side, 0, 4, '#C8AFA8')
  }
  const arm = (side: number) => {
    const grid = voxelLine(new VoxelGrid(), [0, 0, 0], [side * 2, -4, 0.5], cyber, 1.3)
    voxelLine(grid, [side * 2, -4, 0.5], [side * 4, -9, 1.6], slate, 1.1)
    ellipsoid(grid, [side * 4, -9, 1.6], [2.3, 2.2, 1.55], crimson)
    for (let digit = -1; digit <= 1; digit++) {
      const x = side * 4 + digit * 1.45
      voxelLine(grid, [x, -10, 2], [x + side * 1.1, -13, 3.4 + (1 - Math.abs(digit))], '#9D809F')
      grid.set(x + side * 1.1, -13, 4.5 + (1 - Math.abs(digit)), core)
    }
    return grid
  }
  const leg = () => voxelLine(new VoxelGrid(), [0, 0, 0], [0, -6, -0.4], cyber, 1.35)
    .box(-1, -8, -1, 1, -6, 1, slate).set(0, -8, 2, '#AD7894').set(0, -8, 3, '#CCC1BD')

  return createVoxelBipedRig(
    (body, add) => {
      const t = add(body, [0, 8.5, 0], torso)
      const h = add(t, [0, 8.8, 0.4], head)
      const jaw = add(h, [0, 0.3, 1.0], new VoxelGrid().box(-1, 0, 0, 1, 0, 3, crimson))
      return {
        torso: t,
        head: h,
        jaw,
        arms: [named(add(t, [4.2, 7.6, 0.2], arm(1)), 'long-claws'), add(t, [-4.2, 7.6, 0.2], arm(-1))],
        legs: [add(body, [2.2, 8.5, 0], leg()), add(body, [-2.2, 8.5, 0], leg())],
      }
    },
    {
      voxelSize: size,
      mouth: [0, 0.4, 8.2],
      chest: [0, 13.4, 9.8],
      grip: [0, 4.0, 9.2],
      special: createVoxelBipedProjectile({
        grid: new VoxelGrid().box(-2, -2, -2, 2, 2, 2, '#EC4899').box(-1, -1, 2, 1, 1, 4, '#FFFFFF'),
        size,
        colors: ['#FFFFFF', '#F472B6', '#DC2626'],
        joint: 'torso',
        origins: [[0, 0.48, 0.58]],
        range: 0.98,
        spin: 4,
      }),
    }
  )
}

export function createKeramonVoxelRig() {
  const size = 0.095
  const slate = '#514960'
  const cyber = '#7C6D88'
  const dark = '#32283E'
  const crimson = '#AB465E'
  const core = '#E8BD60'
  const torso = ellipsoid(new VoxelGrid(), [0, 1.4, -0.2], [3.3, 3.0, 2.7], slate)
  ellipsoid(torso, [0, 0.6, 1.3], [2.5, 1.9, 1.8], cyber)
  const head = ellipsoid(new VoxelGrid(), [0, 1.8, 0.2], [4.1, 3.8, 3.6], '#5B5069')
  ellipsoid(head, [0, 0.1, 2.0], [2.8, 1.5, 2.0], '#44384D')
  for (const side of [-1, 1]) {
    // Chifres longos curvados para trás
    voxelLine(head, [side * 2.4, 3.2, -0.4], [side * 4.2, 6.2, -2.2], slate, 0.95)
    voxelLine(head, [side * 4.2, 6.2, -2.2], [side * 4.6, 7.6, -3.4], cyber, 0.7)
    // Olhos dourados com núcleo vermelho
    head.box(side, 1.8, 3.2, side * 2, 2.8, 3.8, dark)
      .set(side * 1.4, 2.4, 4.0, core).set(side * 1.4, 2.4, 4.1, crimson)
  }
  // Sorriso largo de dentes pontiagudos
  head.box(-2, -0.6, 3.6, 2, -0.1, 3.9, '#C8AFA8')
  for (let tooth = -2; tooth <= 2; tooth++) {
    head.set(tooth * 0.95, -1.2, 3.8, tooth % 2 === 0 ? '#E9E2D8' : crimson)
  }
  const arm = (side: number) => {
    const grid = voxelLine(new VoxelGrid(), [0, 0, 0], [side * 2.2, -4.2, 0.6], cyber, 1.05)
    voxelLine(grid, [side * 2.2, -4.2, 0.6], [side * 3.2, -7.2, 1.2], slate, 0.9)
    ellipsoid(grid, [side * 3.2, -7.2, 1.2], [1.9, 1.8, 1.3], crimson)
    for (let digit = -1; digit <= 1; digit++) {
      const x = side * 3.2 + digit * 1.2
      voxelLine(grid, [x, -8.2, 1.8], [x + side * 0.8, -10.2, 2.8], '#9D809F')
      grid.set(x + side * 0.8, -10.2, 3.6, core)
    }
    return grid
  }
  const leg = () => voxelLine(new VoxelGrid(), [0, 0, 0], [0, -3.2, 0.2], cyber, 1.1)
    .box(-1, -4.2, -0.6, 1, -3.2, 1.2, slate).set(0, -4.2, 1.8, '#C8AFA8')

  return createVoxelBipedRig(
    (body, add) => {
      const t = add(body, [0, 4.4, 0], torso)
      const h = add(t, [0, 4.6, 0.2], head)
      const jaw = add(h, [0, -0.4, 1.2], new VoxelGrid().box(-2, 0, 0, 2, 0, 2.4, crimson))
      return {
        torso: t,
        head: h,
        jaw,
        arms: [named(add(t, [3.6, 3.4, 0.2], arm(1)), 'long-arms'), add(t, [-3.6, 3.4, 0.2], arm(-1))],
        legs: [add(body, [1.9, 4.4, 0], leg()), add(body, [-1.9, 4.4, 0], leg())],
      }
    },
    {
      voxelSize: size,
      mouth: [0, 0.1, 6.4],
      chest: [0, 5.6, 7.4],
      grip: [0, 2.2, 7.0],
      special: createVoxelBipedProjectile({
        grid: new VoxelGrid().box(-1, -1, -2, 1, 1, 2, '#EC4899').set(0, 0, 3, '#FFFFFF'),
        size,
        colors: ['#FFFFFF', '#F472B6', '#DC2626'],
        joint: 'torso',
        origins: [[0, 0.44, 0.52]],
        range: 0.9,
        spin: 4,
      }),
    }
  )
}

export function createChrysalimonVoxelRig() {
  const size = 0.082
  const slate = '#514960'
  const cyber = '#7C6D88'
  const dark = '#32283E'
  const crimson = '#AB465E'
  const core = '#E8BD60'
  // Casulo: corpo ovóide com anéis de segmentação e núcleo no peito
  const torso = ellipsoid(new VoxelGrid(), [0, 4.6, -0.4], [3.9, 5.4, 3.2], slate)
  ellipsoid(torso, [0, 6.4, 1.0], [3.8, 3.4, 2.8], cyber)
  for (const ringY of [1.6, 4.0, 6.6, 8.8]) {
    voxelRing(torso, [0, ringY, 0.2], [4.05 - Math.abs(ringY - 5.2) * 0.12, 3.3 - Math.abs(ringY - 5.2) * 0.1], '#44384D')
  }
  voxelRing(torso, [0, 6.2, 3.8], [1.9, 1.9], '#AF935B')
  torso.box(-1, 5.2, 4.2, 1, 7.2, 4.6, dark).set(0, 6.2, 4.8, crimson).set(0, 6.2, 5.4, core)
  // Rosto embutido no topo do casulo
  const head = ellipsoid(new VoxelGrid(), [0, 1.6, 0.4], [3.3, 3.2, 3.2], '#5B5069')
  ellipsoid(head, [0, 0.2, 2.0], [2.3, 1.3, 1.9], '#44384D')
  for (const side of [-1, 1]) {
    voxelLine(head, [side * 2, 2.8, -0.4], [side * 4.4, 5.4, -2.4], cyber, 0.9)
    head.box(side, 1.4, 3.0, side * 2, 2.4, 3.6, dark)
      .set(side * 1.4, 2.0, 3.8, core).set(side * 1.4, 2.0, 3.9, crimson)
      .set(side, 0.2, 3.6, '#C8AFA8')
  }
  const arm = (side: number) => {
    const grid = voxelLine(new VoxelGrid(), [0, 0, 0], [side * 2.4, -4.4, 0.6], cyber, 1.25)
    voxelLine(grid, [side * 2.4, -4.4, 0.6], [side * 4.2, -8.8, 1.6], slate, 1.05)
    ellipsoid(grid, [side * 4.2, -8.8, 1.6], [2.2, 2.1, 1.5], crimson)
    for (let digit = -1; digit <= 1; digit++) {
      const x = side * 4.2 + digit * 1.4
      voxelLine(grid, [x, -9.8, 2.2], [x + side, -12.6, 3.4], '#9D809F')
      grid.set(x + side, -12.6, 4.2, core)
    }
    return grid
  }
  // Cabos nas costas, como os da linha Diaboromon
  const cable = (side: number) => {
    const grid = voxelLine(new VoxelGrid(), [0, 0, 0], [side * 2.6, 2.8, -3.6], dark, 0.8)
    voxelLine(grid, [side * 2.6, 2.8, -3.6], [side * 3.4, 5.2, -5.4], cyber, 0.65)
    grid.set(side * 3.4, 5.6, -5.8, core)
    return grid
  }
  const leg = () => voxelLine(new VoxelGrid(), [0, 0, 0], [0, -4.4, 0.2], cyber, 1.2)
    .box(-1, -5.4, -0.8, 1, -4.4, 1.2, slate).set(0, -5.4, 1.8, '#AD7894')

  return createVoxelBipedRig(
    (body, add) => {
      const t = add(body, [0, 5.6, 0], torso)
      const h = add(t, [0, 9.4, 0.4], head)
      const jaw = add(h, [0, 0.1, 1.2], new VoxelGrid().box(-1.4, 0, 0, 1.4, 0, 2.6, crimson))
      return {
        torso: t,
        head: h,
        jaw,
        arms: [named(add(t, [4.2, 7.2, 0.2], arm(1)), 'chrysalis-claws'), add(t, [-4.2, 7.2, 0.2], arm(-1))],
        legs: [add(body, [2.1, 5.6, 0], leg()), add(body, [-2.1, 5.6, 0], leg())],
        wings: [named(add(t, [2.4, 8.4, -2.2], cable(1)), 'back-cables'), add(t, [-2.4, 8.4, -2.2], cable(-1))],
      }
    },
    {
      voxelSize: size,
      mouth: [0, 0.2, 7.2],
      chest: [0, 11.8, 8.6],
      grip: [0, 3.6, 8.2],
      special: createVoxelBipedProjectile({
        grid: new VoxelGrid().box(-2, -2, -2, 2, 2, 2, '#EC4899').box(-1, -1, 2, 1, 1, 4, '#FFFFFF'),
        size,
        colors: ['#FFFFFF', '#F472B6', '#DC2626'],
        joint: 'torso',
        origins: [[0, 0.52, 0.56]],
        range: 0.94,
        spin: 4,
      }),
    }
  )
}

export function createInfermonVoxelRig() {
  const size = 0.078
  const slate = '#514960'
  const cyber = '#7C6D88'
  const dark = '#32283E'
  const crimson = '#AB465E'
  const core = '#E8BD60'
  // Abdômen de aranha com núcleo no dorso
  const torso = ellipsoid(new VoxelGrid(), [0, 3.4, -1.6], [4.4, 4.2, 5.2], slate)
  ellipsoid(torso, [0, 4.8, 0.4], [3.9, 3.2, 4.0], cyber)
  voxelRing(torso, [0, 5.6, 3.6], [1.8, 1.8], '#AF935B')
  torso.box(-1, 4.6, 4.0, 1, 6.6, 4.4, dark).set(0, 5.6, 4.6, crimson).set(0, 5.6, 5.2, core)
  // Cabeça com capacete e chifres, como a do Diaboromon
  const head = ellipsoid(new VoxelGrid(), [0, 1.8, 0.2], [3.5, 3.5, 3.4], '#5B5069')
  ellipsoid(head, [0, 0.3, 2.0], [2.4, 1.4, 2.0], '#44384D')
  for (const side of [-1, 1]) {
    voxelLine(head, [side * 2, 3.0, -0.4], [side * 4.8, 6.6, -2.8], cyber, 0.95)
    head.box(side, 1.2, 3.1, side * 2, 2.2, 3.7, dark)
      .set(side * 1.4, 1.8, 3.9, core).set(side * 1.4, 1.8, 4.0, crimson)
      .set(side, 0.1, 3.7, '#C8AFA8')
  }
  // Perna de aranha articulada com garra (frente/trás reusam o mesmo molde)
  const spiderLeg = (side: number) => {
    const grid = voxelLine(new VoxelGrid(), [0, 0, 0], [side * 4.4, 2.6, 0], cyber, 1.15)
    voxelLine(grid, [side * 4.4, 2.6, 0], [side * 7.0, -5.6, 0.8], slate, 0.95)
    ellipsoid(grid, [side * 7.0, -5.6, 0.8], [1.7, 1.6, 1.3], crimson)
    voxelLine(grid, [side * 7.0, -6.6, 1.4], [side * 7.6, -8.6, 2.6], '#9D809F')
    grid.set(side * 7.6, -8.6, 3.4, core)
    return grid
  }

  return createVoxelBipedRig(
    (body, add) => {
      const t = add(body, [0, 8.6, -0.6], torso)
      const h = add(t, [0, 5.8, 3.2], head)
      const jaw = add(h, [0, 0.1, 1.2], new VoxelGrid().box(-1.4, 0, 0, 1.4, 0, 2.6, crimson))
      // Par extra de pernas no meio do abdômen (Infermon tem seis)
      named(add(t, [3.8, 1.4, -0.8], spiderLeg(1)), 'middle-legs')
      add(t, [-3.8, 1.4, -0.8], spiderLeg(-1))
      return {
        torso: t,
        head: h,
        jaw,
        arms: [named(add(t, [3.6, 3.2, 2.4], spiderLeg(1)), 'front-legs'), add(t, [-3.6, 3.2, 2.4], spiderLeg(-1))],
        legs: [add(body, [3.4, 8.6, -4.4], spiderLeg(1)), add(body, [-3.4, 8.6, -4.4], spiderLeg(-1))],
      }
    },
    {
      voxelSize: size,
      mouth: [0, 0.2, 7.6],
      chest: [0, 11.4, 8.8],
      grip: [0, 3.8, 8.4],
      special: createVoxelBipedProjectile({
        grid: new VoxelGrid().box(-2, -2, -2, 2, 2, 2, '#EC4899').box(-1, -1, 2, 1, 1, 4, '#FFFFFF'),
        size,
        colors: ['#FFFFFF', '#F472B6', '#DC2626'],
        joint: 'torso',
        origins: [[0, 0.5, 0.6]],
        range: 0.98,
        spin: 4,
      }),
    }
  )
}
