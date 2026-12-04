import { createVoxelBipedProjectile } from './voxelBipedProjectile'
import { createVoxelBipedRig } from './voxelBipedRig'
import { VoxelGrid } from './voxelBuilder'
import { ellipsoid, named, voxelLine, voxelRing } from './voxelSculpt'

type Colors = readonly [light: string, base: string, shade: string]
type Side = 1 | -1
type Wing = readonly [span: number, rise: number, depth: number, y: number, z: number]
type Accessory = { name: string; grid: VoxelGrid }
type Pair<T> = readonly [left: T, right: T]

const skin = '#F5D6BE'
const pale = '#E6CEDC'
const silver = '#B4B6CA'
const white = '#F9F4EC'
const leather = '#332E46'
const gold = '#D9A650'
const darkGold = '#9D6940'
const brightGold = '#FFDA85'
const pearlWings: Colors = ['#FFF6E8', '#E9DAE1', '#C7ADCA']
const goldWings: Colors = ['#FFF0AF', '#EAC471', '#B48143']
const size = 0.069

export function featheredWing(
  side: number, span: number, rise: number, depth: number, [light, base, shade]: Colors
) {
  const wing = new VoxelGrid()
  for (let x = 0; x <= span; x++) {
    const fraction = x / span
    const top = Math.round(rise * fraction + 2.6 * Math.sin(fraction * Math.PI))
    const z = Math.round(-0.26 * x)
    const chord = 1 + depth * Math.sin(Math.PI * (0.2 + fraction * 0.8))
    const featherTip = x % 3 === 1 && x > 2 && x < span
    const bottom = Math.round(top - chord) - Number(featherTip)
    wing.box(side * x, bottom, z - 1, side * x, top, z, base)
    wing.set(side * x, top, z, light)
    wing.set(side * x, bottom, z, shade)
    if (featherTip) wing.set(side * x, bottom + 1, z, light)
  }
  return wing
}

function batWing(side: Side, span: number, rise: number, depth: number, [edge, membrane, shade]: Colors) {
  const wing = new VoxelGrid()
  for (let x = 0; x <= span; x++) {
    const t = x / span
    const upper = Math.round(rise * t + 1.4 * Math.sin(Math.PI * t))
    const z = Math.round(-x * 0.24)
    const scallop = (1.0 - Math.abs(Math.cos(t * Math.PI * 3))) * 2.9
    const chord = Math.max(1, Math.round(depth * Math.sin(Math.PI * (0.16 + t * 0.84)) - scallop))
    const lower = upper - chord
    wing.box(side * x, lower, z - 1, side * x, upper, z, membrane)
    wing.set(side * x, upper, z, edge)
    wing.set(side * x, lower, z, shade)
    if (chord >= 4) wing.set(side * x, upper - Math.round(chord * 0.56), z, edge)
  }
  return wing
}

function face(color: string, lip: string) {
  return ellipsoid(new VoxelGrid(), [0, 2.05, 0.16], [3.56, 3.81, 3.52], color)
    .set(0, 0, 3, lip).set(0, 1, 3, color)
}

function torso(shell: string, shaded: string) {
  const g = ellipsoid(new VoxelGrid(), [0, 2.05, -0.06], [3.6, 3.77, 2.72], shaded)
  ellipsoid(g, [0, 5.65, 0.26], [4.22, 3.92, 2.91], shell)
  ellipsoid(g, [0, 3.29, 1.13], [2.85, 3.3, 1.91], shell)
  return g
}

function arm(side: Side, upper: string, lower: string, glove: string) {
  const g = voxelLine(new VoxelGrid(), [0, 0, 0], [side * 0.95, -3.7, 0.52], upper, 1.56)
  voxelLine(g, [side * 0.95, -3.7, 0.52], [side * 1.36, -7.35, 1.45], lower, 1.24)
  ellipsoid(g, [side * 1.4, -7.72, 1.48], [1.45, 1.5, 1.44], glove)
  return g
}

function boot(side: Side, upper: string, lower: string, sole: string) {
  const g = voxelLine(new VoxelGrid(), [0, 0, 0], [side * 0.49, -5.72, 0.48], upper, 1.72)
  voxelLine(g, [side * 0.49, -5.72, 0.48], [side * 0.82, -10.62, 0.34], lower, 1.52)
  ellipsoid(g, [side * 0.62, -10.99, 1.37], [1.63, 1.27, 2.17], lower)
  g.box(side - 1, -12, 0, side + 1, -12, 2, sole)
  return g
}

function longHair(base: string, streak: string, length: number) {
  const g = ellipsoid(new VoxelGrid(), [0, 3.5, -1.02], [3.89, 3.34, 3.24], base)
  for (const side of [1, -1] as const) {
    for (const [x, y, z] of [[2.7, 3.1, -1.8], [3.3, 2.16, -2.55], [1.26, 2.75, -3.33]]) {
      voxelLine(g, [side * x, y, z], [side * (x + 1.16), y - length, z - 1.76], base, 1.35)
      voxelLine(g, [side * x, y, z + 0.73], [side * (x + 1.39), y - length + 0.51, z - 0.91], streak)
    }
  }
  return g
}

function holyHelm(base: string, highlight: string, inset: string, crest: string) {
  const g = ellipsoid(new VoxelGrid(), [0, 4.68, 0.06], [4.01, 2.98, 3.57], base)
  ellipsoid(g, [0, 3.31, 2.69], [3.42, 1.66, 1.64], inset)
  voxelLine(g, [-2, 4.09, 4.01], [2, 4.09, 4.01], highlight, 1.04)
  voxelLine(g, [0, 3, 4.3], [0, 7.25, 1.36], highlight, 1.04)
  g.set(0, 4, 5, crest).set(0, 5, 4, crest)
  for (const side of [1, -1]) {
    voxelLine(g, [side * 2.8, 3.1, 1.66], [side * 4.67, 6.95, -0.86], base, 1.05)
    voxelLine(g, [side * 3.3, 4.85, 1.09], [side * 5.13, 7.7, -1.88], highlight, 1.05)
  }
  return g
}

function heavenlyArrow(light: string, edge: string) {
  const grid = voxelLine(new VoxelGrid(), [0, 0, -6], [0, 0, 6], light, 1.11)
  voxelLine(grid, [-2, 0, 2], [0, 0, 7], edge)
  voxelLine(grid, [2, 0, 2], [0, 0, 7], edge)
  grid.box(-1, -1, -5, 1, 1, -4, edge)
  return grid
}

interface AscendedDesign {
  body: VoxelGrid
  face: VoxelGrid
  complexion: string
  arms: Pair<VoxelGrid>
  legs: Pair<VoxelGrid>
  crown: Accessory
  hair: VoxelGrid
  bodyAccent: Accessory
  neckAccent?: Accessory
  carried?: Pair<Accessory | undefined>
  wings: readonly Wing[]
  wingName: string
  wingGrid: (side: Side, span: number, rise: number, depth: number) => VoxelGrid
  projectile: VoxelGrid
  projectileJoint: 'head' | 'torso' | 'hand'
  energy: Colors
  origins: [number, number, number][]
  spin?: number
}

function createAscendedRig(design: AscendedDesign) {
  return createVoxelBipedRig((body, add) => {
    const torsoRoot = add(body, [0, 12.5, 0], design.body)
    const headRoot = add(torsoRoot, [0, 8.7, 0.03], design.face)
    named(add(headRoot, [0, 0, 0], design.crown.grid), design.crown.name)
    add(headRoot, [0, 0, 0], design.hair)
    named(add(torsoRoot, [0, 0, 0], design.bodyAccent.grid), design.bodyAccent.name)
    if (design.neckAccent) named(add(torsoRoot, [0, 0, 0], design.neckAccent.grid), design.neckAccent.name)
    const makeArm = (side: Side, index: 0 | 1) => {
      const joint = add(torsoRoot, [side * 4.0, 7.17, 0.25], design.arms[index])
      const accessory = design.carried?.[index]
      if (accessory) named(add(joint, [0, 0, 0.18], accessory.grid), accessory.name)
      return joint
    }
    const makeWings = (side: Side) => {
      const pivot = add(torsoRoot, [side * 2.19, 7.08, -2.65], new VoxelGrid())
      for (const [span, rise, depth, y, z] of design.wings) {
        named(add(pivot, [0, y, z], design.wingGrid(side, span, rise, depth)), design.wingName)
      }
      return pivot
    }
    return {
      torso: torsoRoot,
      head: headRoot,
      jaw: add(headRoot, [0, -0.59, 1.66],
        ellipsoid(new VoxelGrid(), [0, 0, 0.91], [2.08, 0.87, 1.26], design.complexion)),
      arms: [makeArm(1, 0), makeArm(-1, 1)],
      legs: [add(body, [2.1, 12.5, 0], design.legs[0]), add(body, [-2.1, 12.5, 0], design.legs[1])],
      wings: [makeWings(1), makeWings(-1)],
    }
  }, {
    voxelSize: size, mouth: [0, -0.05, 7.12], chest: [0, 17, 9.2], grip: [0, -0.45, 7.2],
    special: createVoxelBipedProjectile({
      grid: design.projectile, size, colors: design.energy, joint: design.projectileJoint,
      origins: design.origins, range: 0.92, spin: design.spin,
    }),
  })
}

function angewomonWing(side: Side, span: number, rise: number, depth: number) {
  const wing = featheredWing(side, span, rise, depth, pearlWings)
  const outline = '#AE744C'
  const amber = '#FFE1A0'
  const iris = '#9268AE'
  const pupil = '#4C325F'
  const center = Math.round(span * 0.62)

  for (let offset = -2; offset <= 2; offset++) {
    const x = center + offset
    const fraction = x / span
    const top = Math.round(rise * fraction + 2.6 * Math.sin(fraction * Math.PI))
    const z = Math.round(-0.26 * x)
    const y = top - Math.max(1, Math.round(depth * 0.4))
    const tip = Math.abs(offset) === 2
    const eyeFront = offset === 0 ? z + 1 : z
    wing.set(side * x, y, eyeFront, tip ? outline : offset === 0 ? pupil : amber)
    if (!tip) {
      wing.set(side * x, y - 1, z, offset === 0 ? iris : outline)
      wing.set(side * x, y + 1, z, offset === 0 ? white : outline)
    }
  }
  return wing
}

export function createAngewomonVoxelRig() {
  const rose = '#DA8DAF'
  const roseLight = '#F6BBD4'
  const garment = torso('#EFE8E9', '#C3AFC6')
  ellipsoid(garment, [0, 4.34, 1.71], [3.21, 2.57, 1.47], white)
  const ribbons = new VoxelGrid()
  for (const side of [1, -1]) {
    voxelLine(ribbons, [side * 3.8, 6.31, 0.48], [side * 6.65, 4.64, 0.95], roseLight, 1.14)
    voxelLine(ribbons, [side * 6.65, 4.64, 0.95], [side * 7.96, 1.49, -0.26], rose, 1.11)
    const drift = side === 1 ? 5.85 : 10.03
    voxelLine(ribbons, [side * 7.96, 1.49, -0.26], [side * drift, -2.65, -2.22], roseLight, 1.1)
    voxelLine(ribbons, [side * drift, -2.65, -2.22], [side * (drift + 1.12), -5.17, -3.63], rose)
    voxelLine(garment, [side * 2.62, 6.51, 2.05], [0, 2.05, 3.23], rose, 1.08)
  }
  garment.set(0, 5, 3, brightGold).set(0, 4, 3, gold)
  const rightBoot = boot(1, skin, '#D799BB', '#A86891')
  voxelLine(rightBoot, [0, -7, 1.27], [1, -11, 2.74], roseLight, 1.07)
  const leftBoot = boot(-1, '#EFE5ED', '#D8BDD5', '#AD81A7')
  voxelLine(leftBoot, [0, -5, 2], [-1, -3, 1.42], rose, 1.06)
  return createAscendedRig({
    body: garment, face: face(skin, '#A97788'), complexion: skin,
    crown: { name: 'silver-winged-visor', grid: holyHelm(silver, white, '#63566E', '#A47BA9') },
    hair: longHair('#D8AB60', '#FFE198', 8.4),
    arms: [arm(1, skin, '#D9BACF', '#EADBE7'), arm(-1, '#EFE4E9', rose, '#F8E9EC')],
    legs: [rightBoot, leftBoot], bodyAccent: { name: 'pink-ribbons', grid: ribbons },
    wings: [[15, 12, 5, 2, 0], [14, 5, 5, 0, -0.85], [11, -3, 5, -1, -1.55], [8, -10, 4, -2.5, -2.32]],
    wingName: 'celestial-feather-wing',
    wingGrid: angewomonWing,
    projectile: heavenlyArrow('#FFF4E5', '#F4A7CF'), projectileJoint: 'hand',
    energy: ['#FFF4E5', '#F4A7CF', '#C77DAF'], origins: [[0.06, -0.53, 0.37]],
  })
}

export function createOphanimonVoxelRig() {
  const green = '#438B7D'
  const jade = '#74B7A2'
  const verdigris = '#2B6064'
  const armor = torso(green, verdigris)
  const plating = new VoxelGrid()
  for (const side of [1, -1]) {
    ellipsoid(plating, [side * 4.04, 7.52, 0.48], [2.22, 1.77, 2.35], gold)
    voxelLine(plating, [side * 2.67, 7.38, 2.09], [0, 2.45, 3.31], brightGold, 1.14)
    voxelLine(plating, [side * 4.05, 2.08, 1.29], [side * 5.05, -3.99, 0.25], gold, 1.12)
    voxelLine(plating, [side * 3.04, 2.32, 0.53], [side * 4.38, -3.89, -0.65], green, 1.4)
  }
  ellipsoid(plating, [0, 5.19, 3.13], [1.35, 1.47, 1.27], jade)
  const lance = voxelLine(new VoxelGrid(), [1.38, -12.5, 2.49], [1.95, 8.55, 2.43], darkGold, 1.08)
  voxelLine(lance, [1.8, 0.45, 2.5], [1.98, 10.68, 2.52], brightGold, 1.07)
  ellipsoid(lance, [2, 9.83, 2.5], [2.22, 2.74, 1.34], green)
  voxelLine(lance, [2, 9.16, 3.35], [2, 14.42, 2.48], brightGold, 1.03)
  const shield = ellipsoid(new VoxelGrid(), [-1.58, -6.73, 2.82], [4.15, 5.49, 1.64], darkGold)
  voxelRing(shield, [-1.6, -6.8, 4.04], [3.58, 4.66], brightGold)
  ellipsoid(shield, [-1.6, -6.83, 3.94], [2.94, 3.77, 1.13], verdigris)
  voxelLine(shield, [-1.6, -9.4, 5.02], [-1.6, -4.1, 5.02], gold)
  voxelLine(shield, [-3.5, -6.28, 5.06], [0.27, -6.28, 5.06], gold)
  shield.set(-2, -6, 6, jade)
  const greave = (side: Side) => {
    const leg = boot(side, verdigris, green, '#94744F')
    voxelLine(leg, [0, -4.67, 2.02], [side * 0.7, -10.99, 2.88], gold, 1.07)
    leg.set(side, -6, 3, jade)
    return leg
  }
  return createAscendedRig({
    body: armor, face: face('#EAD6C7', '#A98186'), complexion: '#EAD6C7',
    crown: { name: 'emerald-gold-helm', grid: holyHelm(gold, brightGold, verdigris, jade) },
    hair: longHair('#B0825C', '#D6AA73', 5.9),
    arms: [arm(1, green, darkGold, brightGold), arm(-1, green, gold, jade)],
    legs: [greave(1), greave(-1)], bodyAccent: { name: 'emerald-plate-armor', grid: plating },
    carried: [{ name: 'edens-javelin', grid: lance }, { name: 'holy-shield', grid: shield }],
    wings: [[15, 13, 5, 2.2, 0], [15, 7, 5, 0.65, -0.8], [14, 2, 5, -0.6, -1.55],
      [12, -5, 5, -2, -2.38], [9, -12, 4, -2.55, -3.26]],
    wingName: 'golden-seraph-wing',
    wingGrid: (side, span, rise, depth) => featheredWing(side, span, rise, depth, goldWings),
    projectile: heavenlyArrow('#FDF4C8', '#7AD1AC'), projectileJoint: 'hand',
    energy: ['#FFF3BC', '#9BE0BD', '#44AA96'], origins: [[0.11, -0.35, 0.44]],
  })
}

export function createLadyDevimonVoxelRig() {
  const burgundy = '#A34862'
  const clawLight = '#CB7182'
  const upper = torso(leather, '#231F32')
  const mask = ellipsoid(new VoxelGrid(), [0, 4.28, 0.04], [3.93, 2.58, 3.75], '#292438')
  for (const side of [1, -1]) {
    voxelLine(mask, [side * 2.76, 4.56, 0.9], [side * 4.27, 7.78, -0.2], leather, 1.1)
    voxelLine(mask, [side * 0.89, 3.08, 3.43], [side * 2.64, 3.56, 3.32], clawLight)
    mask.set(side * 2, 3, 4, '#F395A0')
  }
  mask.set(0, 5, 4, burgundy)
  const straps = new VoxelGrid()
  voxelLine(straps, [-3.19, 6.77, 2.14], [2.71, 2.48, 2.24], '#8A758A', 1.09)
  voxelLine(straps, [2.98, 6.62, 2.71], [-2.54, 2.3, 2.41], '#BBB0BC')
  voxelRing(straps, [0, 3.43, 3.57], [1.52, 1.35], silver)
  const demonBlack = '#201B2B'
  const demonRim = '#454058'
  const familiar = voxelLine(new VoxelGrid(), [-1.1, 8, 0.82], [-4.2, 7.71, 1.45], demonBlack, 1.35)
  voxelLine(familiar, [-4.2, 7.71, 1.45], [-6.78, 9.63, 1.47], demonBlack, 1.43)
  voxelLine(familiar, [-2.46, 8.25, 1.75], [-5.2, 8.02, 2.51], demonRim)
  ellipsoid(familiar, [-7.18, 10.37, 1.67], [2.53, 2.45, 2.22], demonBlack)
  voxelLine(familiar, [-8.5, 11.51, 1.05], [-10.22, 13.36, 0.04], demonBlack, 1.03)
  voxelLine(familiar, [-5.93, 11.72, 1.14], [-5.06, 13.98, 0.37], demonBlack, 1.04)
  voxelLine(familiar, [-8.37, 11.94, 2.46], [-9.84, 13.47, 1.1], demonRim)
  voxelLine(familiar, [-5.81, 11.89, 2.36], [-5.0, 13.7, 1.27], demonRim)
  familiar.box(-8, 10, 4, -6, 10, 4, '#15101F')
  familiar.set(-8, 11, 4, '#FF778C').set(-6, 11, 4, '#FF778C')
  familiar.set(-8, 9, 4, '#D4C6D5').set(-6, 9, 4, '#D4C6D5').set(-7, 9, 4, '#782E4C')
  const claw = ellipsoid(new VoxelGrid(), [1.38, -6.97, 1.91], [3.19, 3.0, 2.51], burgundy)
  ellipsoid(claw, [1.83, -7.39, 3.03], [2.1, 2.13, 1.54], clawLight)
  for (const [x, length] of [[-0.62, 1.77], [1.35, 3.13], [3.4, 2.55]]) {
    voxelLine(claw, [x, -8.31, 3.2], [x + 0.31, -9.12 - length, 5.02], burgundy, 1.11)
    voxelLine(claw, [x + 0.25, -8.93 - length, 4.76], [x + 0.7, -9.62 - length, 5.63], '#F0A9AE')
  }
  claw.set(2, -6, 5, leather).set(1, -7, 5, leather).set(3, -7, 4, leather)
  const leftBoot = boot(1, leather, '#46374C', '#2A2332')
  voxelLine(leftBoot, [0, -8.95, 1.54], [1.14, -10.73, 2.96], burgundy, 1.08)
  const rightBoot = boot(-1, '#322B43', '#43374E', '#282232')
  voxelLine(rightBoot, [-1.19, -4.11, 1.2], [0, -5.39, 2.21], pale, 1.04)
  const bat = new VoxelGrid().box(-1, -1, 0, 1, 1, 0, '#D17EA6')
  for (const side of [1, -1]) {
    voxelLine(bat, [side, 0, 0], [side * 4, 2, -0.5], '#CB86B3', 1.05)
    voxelLine(bat, [side, 0, 0], [side * 3, -1, -0.5], '#865381')
    bat.set(side, 1, 1, '#FFE0E7')
  }
  return createAscendedRig({
    body: upper, face: face(pale, '#AB627D'), complexion: pale, crown: { name: 'dark-angel-mask', grid: mask },
    hair: longHair('#B8AFC6', '#E9DFDF', 10.85),
    arms: [arm(1, leather, '#5E3F57', burgundy), arm(-1, leather, '#43374F', '#615069')],
    legs: [leftBoot, rightBoot], bodyAccent: { name: 'dark-straps', grid: straps },
    neckAccent: { name: 'black-neck-demon', grid: familiar },
    carried: [{ name: 'crimson-left-claw', grid: claw }, undefined],
    wings: [[14, -13, 8, -0.6, 0]], wingName: 'tattered-bat-wing',
    wingGrid: (side, span, rise, depth) => batWing(side, span, rise, depth, ['#514461', '#3D354F', '#251F34']),
    projectile: bat, projectileJoint: 'torso', energy: ['#F8CFE2', '#C779AC', '#82528E'],
    origins: [[-0.29, 0.43, 0.56], [0, 0.66, 0.62], [0.31, 0.47, 0.5]], spin: 2.2,
  })
}

export function createLilithmonVoxelRig() {
  const purple = '#6C427D'
  const wine = '#8F3F69'
  const inner = '#BB668B'
  const upper = torso(purple, '#3E2C55')
  const robe = new VoxelGrid()
  for (const side of [1, -1]) {
    voxelLine(robe, [side * 3.56, 1.34, 0.52], [side * 5.91, -8.85, -2.45], purple, 1.74)
    voxelLine(robe, [side * 1.99, 1.31, 1.74], [side * 4.28, -9.37, -1.98], wine, 1.35)
    voxelLine(robe, [side * 2.63, 6.24, 2.54], [0, 2.89, 3.37], gold, 1.08)
    voxelLine(robe, [side * 3.95, -0.35, 2.0], [side * 6.47, -6.94, -1.23], inner, 1.06)
    voxelLine(robe, [side * 3.03, 0.45, 2.42], [side * 4.76, -7.91, -0.78], '#DBA874')
  }
  const crown = voxelRing(new VoxelGrid(), [0, 6.22, 2.83], [3.26, 1.75], gold)
  voxelLine(crown, [-3.66, 5.1, 1.82], [-4.78, 9.22, -1.46], gold, 1.11)
  voxelLine(crown, [3.66, 5.1, 1.82], [4.62, 9.57, -0.96], brightGold, 1.11)
  crown.set(0, 5, 4, '#A84566').set(0, 4, 4, '#C978A2').set(-1, 6, 4, brightGold).set(1, 6, 4, brightGold)
  const hair = ellipsoid(new VoxelGrid(), [0, 4.83, -1.18], [4.17, 3.44, 3.88], '#302641')
  ellipsoid(hair, [0, 7.95, -2.68], [3.18, 3.46, 2.75], '#453251')
  const faceGrid = face('#F0CFD4', '#9F4E73')
  for (const side of [1, -1]) {
    voxelLine(hair, [side * 3.16, 4.55, 0.76], [side * 4.62, -1.85, -1.2], '#342841', 1.23)
    voxelLine(hair, [side * 2.17, 7.91, -1.36], [side * 3.22, 9.51, -2.63], '#604362')
    faceGrid.box(side, 2, 3, side * 2, 2, 3, '#623653').set(side * 2, 2, 4, '#C177A0')
    faceGrid.set(side, 3, 4, '#77526C')
  }
  const nail = ellipsoid(new VoxelGrid(), [-1.17, -6.44, 1.43], [2.61, 3.37, 2.14], darkGold)
  ellipsoid(nail, [-1.48, -6.75, 2.54], [2.46, 2.53, 1.54], gold)
  nail.set(-1, -5, 4, '#8F4D71').set(-2, -6, 4, brightGold)
  for (const x of [-3, -1, 1]) {
    voxelLine(nail, [x, -8.1, 2.09], [x - 0.63, -11.62 + 0.39 * Math.abs(x + 1), 4.98], brightGold, 1.05)
    nail.set(x - 0.54, -11.64 + 0.39 * Math.abs(x + 1), 5.51, '#FFF0B1')
  }
  const mist = voxelRing(new VoxelGrid(), [0, 0, 0], [2.75, 1.85], '#D391C7')
  voxelRing(mist, [0, 0, -3], [1.62, 1.31], '#F5C1D8')
  mist.set(0, 1, 2, '#FFDAE9')
  return createAscendedRig({
    body: upper, face: faceGrid, complexion: '#F0CFD4', crown: { name: 'gold-hair-ornament', grid: crown }, hair,
    arms: [arm(1, purple, wine, '#E5BED2'), arm(-1, '#57365E', darkGold, gold)],
    legs: [boot(1, '#9E517D', '#66406B', '#493154'), boot(-1, '#5F3A6A', '#7C4774', '#493154')],
    bodyAccent: { name: 'violet-robe-panels', grid: robe },
    carried: [undefined, { name: 'right-nazar-nail', grid: nail }],
    wings: [[8, 4, 4, 2.5, 0.25], [15, -12, 7, -3.2, -1.35]], wingName: 'demon-lord-wing',
    wingGrid: (side, span, rise, depth) => batWing(side, span, rise, depth, ['#694971', '#52375D', '#372943']),
    projectile: mist, projectileJoint: 'head', energy: ['#FFDAE9', '#CC81BB', '#955690'],
    origins: [[0, -0.11, 0.58], [0.13, -0.06, 0.61]], spin: 2.4,
  })
}
