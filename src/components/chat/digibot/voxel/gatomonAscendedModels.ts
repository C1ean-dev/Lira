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

// Angewomon desenhada em grade 2x mais fina (voxel 0,0345), fiel à folha
// de referência do anime + arte oficial + modelo DSR: anja alta e esguia,
// capacete escuro de bronze cobrindo os olhos com asas brancas laterais,
// cabelo loiro longo, ornamento dourado no peito, body branco com barriga
// exposta e cintos marrons, luva branca longa no braço esquerdo, fitas
// malva longas com runas fluindo dos braços em arco sobre a cabeça, oito
// asas brancas de penas, bota branca de salto com Holy Ring dourado no
// tornozelo esquerdo.
function angewomonWing(side: Side, span: number, rise: number, depth: number) {
  const wing = new VoxelGrid()
  const light = '#FFFFFF'
  const base = '#F3EDF4'
  const shade = '#E9DFEE'
  for (let x = 0; x <= span; x++) {
    const t = x / span
    const top = Math.round(rise * t + 5 * Math.sin(t * Math.PI))
    const z = Math.round(-0.22 * x)
    const chord = Math.max(2, Math.round(depth * Math.sin(Math.PI * (0.16 + t * 0.78))))
    const featherTip = x % 3 === 1 && x > 3 && x < span
    const bottom = top - chord - (featherTip ? 2 : 0)
    wing.box(side * x, bottom, z - 1, side * x, top, z, base)
    wing.set(side * x, top, z, light)
    wing.set(side * x, bottom, z, shade)
    if (featherTip) wing.set(side * x, bottom + 2, z, light)
    // sulcos entre penas
    if (x % 3 === 0 && x > 2) {
      for (let y = bottom + 2; y < top - 1; y += 2) wing.set(side * x, y, z, shade)
    }
  }
  return wing
}

export function createAngewomonVoxelRig() {
  const size = 0.0345
  const skin = '#F7DCC4'
  const skinShade = '#EFC9A8'
  const white = '#FAF7F2'
  const whiteShade = '#E4DCE9'
  const hair = '#F2D24B'
  const hairLight = '#FBE98A'
  const hairShade = '#D9B83A'
  const helm = '#6B5A52'
  const helmLight = '#97826F'
  const helmDark = '#453A35'
  const gold = '#E8C33C'
  const goldLight = '#F7DC7E'
  const belt = '#6E4A3A'
  const beltDark = '#4E3226'
  const ribbon = '#C48AA8'
  const ribbonLight = '#DDA9C2'
  const ribbonDark = '#A96B8C'
  const lip = '#C47A8A'

  // tronco esguio: quadril de body branco, barriga exposta, peito branco
  const torsoGrid = ellipsoid(new VoxelGrid(), [0, 1, 0], [4.6, 3.8, 3.2], white)
  ellipsoid(torsoGrid, [0, -1.6, 0.2], [4.2, 2.2, 3], whiteShade)
  ellipsoid(torsoGrid, [0, -3.2, 0.9], [3.2, 2, 2.4], white)
  ellipsoid(torsoGrid, [0, 5.6, 0.3], [3.3, 3.6, 2.6], skin)
  ellipsoid(torsoGrid, [0, 10.2, 0.2], [4.8, 4.4, 3.2], white)
  ellipsoid(torsoGrid, [0, 13.8, 0.1], [4.4, 2.2, 2.9], skin)
  ellipsoid(torsoGrid, [0, 15.6, 0.2], [2.2, 1.8, 2], white) // gola alta
  // ornamento dourado do peito (duas asas douradas)
  for (const side of [1, -1] as const) {
    ellipsoid(torsoGrid, [side * 2.3, 11, 3], [2.6, 2.1, 1.4], gold)
    ellipsoid(torsoGrid, [side * 2.3, 11.6, 3.8], [1.7, 1.3, 0.8], goldLight)
    voxelLine(torsoGrid, [side * 3.6, 11.8, 2.9], [side * 5, 13.4, 2.2], gold, 0.9)
    voxelLine(torsoGrid, [side * 1, 10.2, 3.6], [side * 0.4, 8.6, 3.4], gold, 0.8)
  }
  torsoGrid.set(0, 11, 4, goldLight)
  // dois cintos marrons na cintura com fivelas
  for (const y of [7.4, 5.6]) {
    ellipsoid(torsoGrid, [0, y, 0.3], [3.9, 0.85, 3], belt)
    torsoGrid.box(-1, Math.round(y), 3, 1, Math.round(y), 3, gold)
    torsoGrid.set(0, Math.round(y), 4, beltDark)
  }

  // cabeça: elmo de bronze cobrindo todo o rosto até a boca (olhos e nariz
  // tapados, só boca e queixo aparecem), asas laterais
  const head = ellipsoid(new VoxelGrid(), [0, 2, 0], [3.6, 4.4, 3.4], skin)
  ellipsoid(head, [0, -1.8, 0.9], [2.6, 2, 2.7], skin)
  head.set(0, -1.6, 4, lip)
  // capacete de bronze escuro
  ellipsoid(head, [0, 4.8, -0.2], [4.1, 3.3, 3.9], helm)
  ellipsoid(head, [0, 3, 2.1], [3.9, 1.9, 2], helm) // viseira sobre os olhos
  ellipsoid(head, [0, 0.7, 2.2], [3.8, 2.3, 2], helm) // placa frontal até a boca
  ellipsoid(head, [0, -0.2, 2.6], [3.1, 1.1, 1.7], helm) // borda inferior sobre o nariz
  for (const side of [1, -1] as const) {
    ellipsoid(head, [side * 3.3, 0.6, 0.9], [1.1, 2.6, 2.6], helm) // guarda-bochechas
  }
  ellipsoid(head, [0, 6.4, 0.4], [3.2, 1.8, 3], helmLight)
  // desenho de cruz no meio do elmo: haste vertical descendo pela crista
  // até a borda inferior + travessa horizontal na placa frontal, em dourado
  // claro sobre o bronze, seguindo a curvatura da superfície
  const crossVertical: Array<[number, number, number]> = [
    [0, -0.7, 4.35], [0, 1.2, 4.45], [0, 3.4, 4.35], [0, 5.2, 4.05], [0, 7, 3.35], [0, 8, 2.1],
  ]
  for (let i = 0; i < crossVertical.length - 1; i++) {
    voxelLine(head, crossVertical[i], crossVertical[i + 1], goldLight, 0.72)
  }
  const crossHorizontal: Array<[number, number, number]> = [
    [-2.8, 4.3, 2.75], [-1.8, 4.3, 3.55], [0, 4.3, 3.95], [1.8, 4.3, 3.55], [2.8, 4.3, 2.75],
  ]
  for (let i = 0; i < crossHorizontal.length - 1; i++) {
    voxelLine(head, crossHorizontal[i], crossHorizontal[i + 1], goldLight, 0.72)
  }
  head.set(0, 4.3, 4.3, gold) // centro da cruz
  voxelLine(head, [-3.1, -0.9, 3.7], [3.1, -0.9, 3.7], helmDark, 0.8) // borda inferior do elmo
  for (const side of [1, -1] as const) {
    head.set(side * 2, 5, 4, helmDark).set(side * 3, 4, 3, helmDark)
    // asas brancas do capacete (três penas para cima e para trás)
    for (const [dx, dy, dz] of [[2.6, 5.4, -1.4], [3.6, 4.4, -2], [4.4, 3, -2.4]] as const) {
      voxelLine(head, [side * 3.4, 4.6, -0.4], [side * (3.4 + dx), 4.6 + dy, dz], white, 1.15)
      voxelLine(head, [side * (3.4 + dx * 0.6), 4.6 + dy * 0.62, dz * 0.7],
        [side * (3.4 + dx), 4.6 + dy, dz], whiteShade, 0.8)
    }
  }
  // cabelo loiro longo: massa nas costas até a cintura + mechas frontais
  const hairGrid = ellipsoid(new VoxelGrid(), [0, 2.4, -2.7], [3.9, 5.2, 2.1], hair)
  for (const side of [1, -1] as const) {
    for (const [x, len] of [[1.6, 24], [3, 22], [4.2, 19]] as const) {
      voxelLine(hairGrid, [side * x, 3.4, -3.4], [side * (x + 1.6), 3.4 - len, -4.6], hair, 1.5)
      voxelLine(hairGrid, [side * x, 3.4, -2.6], [side * (x + 1.2), 3.4 - len + 2, -3.6], hairLight, 0.9)
    }
    voxelLine(hairGrid, [side * 3.6, 1.6, 1.2], [side * 4.4, -6, 1.4], hair, 1)
    voxelLine(hairGrid, [side * 3.6, 1.6, 2], [side * 4.3, -5, 2.1], hairShade, 0.65)
  }

  // braços: esquerdo (x+) com luva branca longa, direito (x-) nu
  const armGrid = (side: Side) => {
    const gloved = side === 1
    const g = voxelLine(new VoxelGrid(), [0, 0, 0], [side * 3, -7, 0.8], skin, 1.9)
    voxelLine(g, [side * 3, -7, 0.8], [side * 4.4, -14, 1.7], gloved ? white : skin, 1.55)
    if (gloved) {
      ellipsoid(g, [side * 3.2, -6.2, 0.9], [2, 1.6, 2], whiteShade) // punho da luva
      voxelLine(g, [side * 3.4, -8, 2.2], [side * 4.4, -13, 2.9], whiteShade, 0.8)
    } else {
      ellipsoid(g, [side * 4.3, -13, 1.6], [1.8, 1.5, 1.8], ribbon) // faixa malva no pulso
    }
    ellipsoid(g, [side * 4.6, -15.4, 1.9], [1.5, 2, 1.5], gloved ? white : skin)
    for (const dx of [-1, 0, 1]) {
      voxelLine(g, [side * 4.6 + dx, -16.8, 2.2], [side * 4.6 + dx * 1.3, -18.6, 2.8],
        gloved ? white : skin, 0.65)
    }
    return g
  }

  // pernas longas: esquerda (x+) com meia branca, direita nua com tiras
  const legGrid = (side: Side) => {
    const stocking = side === 1
    const g = voxelLine(new VoxelGrid(), [0, 0, 0], [side * 0.6, -11, 0.4], skin, 2.25)
    voxelLine(g, [side * 0.6, -11, 0.4], [side * 0.9, -21, 0.3], stocking ? white : skin, 1.8)
    if (stocking) {
      voxelLine(g, [side * 0.7, -12, 1.9], [side * 0.9, -20, 1.8], whiteShade, 0.8)
      ellipsoid(g, [side * 0.6, -11.4, 0.4], [2.1, 1, 2.1], whiteShade) // borda da meia
    } else {
      for (const y of [-4.2, -6.8]) ellipsoid(g, [side * 0.25, y, 0.25], [2.45, 0.8, 2.45], belt)
      g.set(0, -4, 3, gold).set(0, -7, 3, gold)
    }
    // bota branca de salto com punho dourado
    ellipsoid(g, [side * 0.9, -21.6, 0.3], [2.1, 1.1, 2.1], gold)
    ellipsoid(g, [side * 0.9, -23.4, 1.7], [1.9, 1.5, 3.4], white)
    voxelLine(g, [side * 0.9, -22.6, 3.4], [side * 0.9, -24.2, 5], whiteShade, 1.1)
    g.box(Math.round(side * 0.9) - 1, -25, -2, Math.round(side * 0.9) + 1, -23, -1, whiteShade) // salto
    g.box(Math.round(side * 0.9) - 1, -25, 2, Math.round(side * 0.9) + 1, -25, 5, whiteShade) // sola
    return g
  }
  // Holy Ring dourado no tornozelo esquerdo
  const ring = new VoxelGrid()
  for (let i = 0; i < 48; i++) {
    const a = i * Math.PI / 24
    ring.set(Math.cos(a) * 2.8, Math.sin(a) * 0.6, Math.sin(a) * 2.8, i % 6 === 0 ? goldLight : gold)
    ring.set(Math.cos(a) * 2.8, 0.9 + Math.sin(a) * 0.6, Math.sin(a) * 2.8, gold)
  }

  // fitas malva longas: arco sobre a cabeça + caudas dos pulsos até o chão
  const ribbons = new VoxelGrid()
  const archPoints: Array<[number, number, number]> = []
  for (let i = 0; i <= 24; i++) {
    const a = Math.PI * (i / 24)
    archPoints.push([Math.cos(a) * 10.5, 8 + Math.sin(a) * 25, -3.2])
  }
  for (let i = 0; i < archPoints.length - 1; i++) {
    voxelLine(ribbons, archPoints[i], archPoints[i + 1], i % 4 === 2 ? ribbonLight : ribbon, 1.35)
  }
  // Fita contínua de cada lado: desce do arco, enrola em espiral sólida ao
  // redor do antebraço (cotovelo -> pulso) e sai pelo lado de fora do pulso
  // como cauda longa até perto do chão, sem buracos nem descontinuidades.
  const ribbonTube = (
    points: Array<[number, number, number]>, radius: number, color: string,
  ) => {
    for (let i = 0; i < points.length - 1; i++) {
      voxelLine(ribbons, points[i], points[i + 1], color, radius)
    }
  }
  for (const side of [1, -1] as const) {
    // eixo do antebraço em coordenadas do tronco (cotovelo -> pulso)
    const elbow: [number, number, number] = [side * 8.2, 7.6, 1]
    const wrist: [number, number, number] = [side * 9.6, 0.6, 1.9]
    const axis: [number, number, number] = [
      wrist[0] - elbow[0], wrist[1] - elbow[1], wrist[2] - elbow[2],
    ]
    const axisLen = Math.hypot(...axis)
    const a = axis.map(v => v / axisLen) as [number, number, number]
    // base radial: e1 para fora, e2 para a frente (espelhada dos dois lados)
    const rawOut: [number, number, number] = [side, 0, 0]
    const dot = rawOut[0] * a[0] + rawOut[1] * a[1] + rawOut[2] * a[2]
    const out: [number, number, number] = [
      rawOut[0] - dot * a[0], rawOut[1] - dot * a[1], rawOut[2] - dot * a[2],
    ]
    const outLen = Math.hypot(...out)
    const e1 = out.map(v => v / outLen) as [number, number, number]
    const e2 = [
      side * (a[1] * e1[2] - a[2] * e1[1]),
      side * (a[2] * e1[0] - a[0] * e1[2]),
      side * (a[0] * e1[1] - a[1] * e1[0]),
    ] as [number, number, number]
    // espiral de 2,25 voltas: entra por trás do cotovelo, sai por fora do pulso
    const wrapRadius = 1.85
    const spiral: Array<[number, number, number]> = []
    const turns = 2.25
    const samples = 160
    for (let i = 0; i <= samples; i++) {
      const s = i / samples
      const t = 0.06 + 0.92 * s
      const angle = -Math.PI / 2 + s * turns * Math.PI * 2
      const center: [number, number, number] = [
        elbow[0] + axis[0] * t, elbow[1] + axis[1] * t, elbow[2] + axis[2] * t,
      ]
      spiral.push([
        center[0] + wrapRadius * (Math.cos(angle) * e1[0] + Math.sin(angle) * e2[0]),
        center[1] + wrapRadius * (Math.cos(angle) * e1[1] + Math.sin(angle) * e2[1]),
        center[2] + wrapRadius * (Math.cos(angle) * e1[2] + Math.sin(angle) * e2[2]),
      ])
    }
    // descida do arco até a entrada da espiral, atrás do braço
    ribbonTube([
      [side * 10.5, 8, -3.2], [side * 10.9, 7.7, -2.5],
      [side * 9.8, 7.3, -1.9], spiral[0],
    ], 1.3, ribbon)
    // volta enrolada no antebraço, tubo sólido
    ribbonTube(spiral, 1.0, ribbon)
    // cauda longa a partir da saída da espiral, por fora do pulso
    const tailStart = spiral[samples]
    const tail: Array<[number, number, number]> = [
      tailStart, [side * 12.1, -3, 1.5], [side * 12.3, -9, 1],
      [side * 12.5, -15, 0.4], [side * 12.6, -20, -0.2],
    ]
    ribbonTube(tail, 1.55, ribbon)
    // faixa clara contínua na frente da cauda
    ribbonTube(tail.map(([x, y, z]) => [x, y, z + 1.15] as [number, number, number]),
      0.75, ribbonLight)
    // runas escuras sobre a faixa clara, coladas na superfície da cauda
    for (const [x, y, z] of [[12.2, -5, 2.9], [12.4, -11, 2.3], [12.55, -17, 1.7]] as const) {
      ribbons.set(Math.round(side * x), y, Math.round(z), ribbonDark)
      ribbons.set(Math.round(side * x), y - 1, Math.round(z), ribbonDark)
    }
    // ponta emplumada da fita
    for (const [dx, dy] of [[-1.6, -2.8], [0, -3.6], [1.6, -2.8]] as const) {
      voxelLine(ribbons, [side * 12.6, -20, -0.2], [side * 12.6 + dx, -20 + dy, -0.2], ribbonDark, 1.1)
    }
  }

  const arrow = heavenlyArrow('#FFF4E5', '#E8A9C6')
  return createVoxelBipedRig((body, add) => {
    const torsoRoot = add(body, [0, 25.5, 0], torsoGrid)
    const headRoot = add(torsoRoot, [0, 17.6, 0.2], head)
    add(headRoot, [0, 0, 0], hairGrid)
    named(add(torsoRoot, [0, 0, 0], ribbons), 'mauve-ribbons')
    const makeWings = (side: Side) => {
      const pivot = add(torsoRoot, [side * 3.6, 13.4, -3], new VoxelGrid())
      const wings: Array<[number, number, number, number, number]> = [
        [30, 17, 11, 3, 0], [29, 8, 11, 0, -1.6], [25, -2, 10, -3, -3], [19, -12, 9, -6, -4.4],
      ]
      for (const [span, rise, depth, y, z] of wings) {
        named(add(pivot, [0, y, z], angewomonWing(side, span, rise, depth)), 'celestial-feather-wing')
      }
      return pivot
    }
    const leftLeg = add(body, [2.6, 25.5, 0], legGrid(1))
    named(add(leftLeg, [0.9, -20.4, 0.3], ring), 'ankle-holy-ring')
    return {
      torso: torsoRoot,
      head: headRoot,
      jaw: add(headRoot, [0, -2.6, 1.2],
        ellipsoid(new VoxelGrid(), [0, 0, 1.4], [2.4, 1.1, 2], skin)),
      arms: [add(torsoRoot, [5.2, 14.6, 0.2], armGrid(1)), add(torsoRoot, [-5.2, 14.6, 0.2], armGrid(-1))],
      legs: [leftLeg, add(body, [-2.6, 25.5, 0], legGrid(-1))],
      wings: [makeWings(1), makeWings(-1)],
    }
  }, {
    voxelSize: size, propScale: 2, mouth: [0, -0.6, 7.6], chest: [0, 11, 7], grip: [0, -1, 7.4],
    special: createVoxelBipedProjectile({
      grid: arrow, size, colors: ['#FFF4E5', '#F4A7CF', '#C77DAF'],
      joint: 'hand', origins: [[0.1, -1, 0.7]], range: 0.92,
    }),
  })
}

// Ophanimon desenhada em grade 2x mais fina (voxel 0,0345), fiel à arte
// oficial + Crusader/Collectors: armadura teal completa com detalhes
// dourados, capacete teal com lâminas douradas cobrindo os olhos, pluma
// de cabelo vermelho/laranja e mechas loiras longas, barriga exposta,
// placa de saia teal com cruz dourada sobre saia branca fluida, dez asas
// douradas pontudas, lança dourada longa (Eden's Javelin) com guarda em
// anel e asinhas, escudo teal com unicórnio dourado (Unicorn Shield).
function ophanimonWing(side: Side, span: number, rise: number, depth: number) {
  const wing = new VoxelGrid()
  const light = '#FFF0AF'
  const base = '#EAC471'
  const shade = '#B48143'
  for (let x = 0; x <= span; x++) {
    const t = x / span
    const top = Math.round(rise * t + 4 * Math.sin(t * Math.PI))
    const z = Math.round(-0.22 * x)
    const chord = Math.max(2, Math.round(depth * Math.sin(Math.PI * (0.14 + t * 0.8))))
    const featherTip = x % 3 === 1 && x > 3 && x < span
    const bottom = top - chord - (featherTip ? 2 : 0)
    wing.box(side * x, bottom, z - 1, side * x, top, z, base)
    wing.set(side * x, top, z, light)
    wing.set(side * x, bottom, z, shade)
    if (featherTip) wing.set(side * x, bottom + 2, z, light)
    if (x % 3 === 0 && x > 2) {
      for (let y = bottom + 2; y < top - 1; y += 2) wing.set(side * x, y, z, shade)
    }
  }
  return wing
}

export function createOphanimonVoxelRig() {
  const size = 0.0345
  const skin = '#F7DCC4'
  const teal = '#2E8B8B'
  const tealLight = '#57B8B0'
  const tealDark = '#1C5F63'
  const gold = '#E8C33C'
  const goldLight = '#F7DC7E'
  const goldDark = '#B48143'
  const white = '#FAF7F2'
  const whiteShade = '#DDD8E4'
  const hairRed = '#E8542A'
  const hairOrange = '#F58A3C'
  const hairBlonde = '#F2D24B'
  const lip = '#C47A8A'

  // tronco: peitoral teal, barriga exposta, placa de saia com cruz
  const torsoGrid = ellipsoid(new VoxelGrid(), [0, 10.4, 0.2], [5, 4.6, 3.3], teal)
  ellipsoid(torsoGrid, [0, 13.9, 0.1], [4.5, 2.2, 2.9], tealLight)
  ellipsoid(torsoGrid, [0, 15.7, 0.2], [2.3, 1.8, 2.1], tealDark) // gola
  for (const side of [1, -1] as const) {
    ellipsoid(torsoGrid, [side * 2.4, 11.2, 3], [2.5, 2.2, 1.3], tealLight)
    voxelLine(torsoGrid, [side * 4.2, 12.6, 2.4], [side * 1.2, 8.8, 3.2], gold, 0.85)
    // ombreiras grandes teal com borda dourada
    ellipsoid(torsoGrid, [side * 6.2, 14.2, 0], [3, 2.6, 3.1], teal)
    ellipsoid(torsoGrid, [side * 6.2, 15.4, 0.6], [2.6, 1.4, 2.6], tealLight)
    voxelLine(torsoGrid, [side * 4.4, 12.4, 2.6], [side * 8, 12.4, 2.2], gold, 0.9)
    torsoGrid.set(side * 6, 14, 3, goldLight)
  }
  ellipsoid(torsoGrid, [0, 11, 3.8], [1.2, 1.5, 0.8], gold) // gema central
  ellipsoid(torsoGrid, [0, 5.8, 0.3], [3.3, 3.4, 2.6], skin) // barriga exposta
  ellipsoid(torsoGrid, [0, 2.6, 0.2], [4.4, 2.6, 3.1], teal) // quadril
  // placa frontal da saia teal com cruz dourada
  ellipsoid(torsoGrid, [0, -0.6, 1.6], [3.4, 4.4, 1.9], teal)
  ellipsoid(torsoGrid, [0, -3.6, 1.9], [2.7, 2.6, 1.6], tealDark)
  voxelLine(torsoGrid, [0, 2.6, 3.9], [0, -3.4, 4.1], goldLight, 0.8)
  voxelLine(torsoGrid, [-1.9, 0.8, 3.8], [1.9, 0.8, 3.8], goldLight, 0.8)
  torsoGrid.set(0, 0.8, 4.4, gold)
  for (const side of [1, -1] as const) {
    voxelLine(torsoGrid, [side * 3.4, 1.8, 2.2], [side * 4.6, -3.4, 1.2], gold, 0.85)
    ellipsoid(torsoGrid, [side * 4.5, -0.8, 0.6], [1.7, 3.4, 2.6], teal) // placas laterais
  }
  // saia branca fluida sob a placa
  const skirt = new VoxelGrid()
  for (let i = 0; i < 64; i++) {
    const a = i * Math.PI / 32
    for (let y = 0; y < 9; y++) {
      const r = 4.3 + y * 0.34 + Math.sin(a * 8) * 0.35
      skirt.set(Math.cos(a) * r, -3.4 - y, Math.sin(a) * r * 0.78 - 0.4,
        y > 6 ? whiteShade : white)
    }
  }
  for (const side of [1, -1] as const) {
    voxelLine(skirt, [side * 3.4, -5, 2.8], [side * 5.4, -13, 2.2], white, 1.3)
    voxelLine(skirt, [side * 5.4, -13, 2.2], [side * 6, -16.5, 1.8], whiteShade, 1)
  }

  // cabeça: capacete teal cobrindo os olhos, lâminas douradas, pluma vermelha
  const head = ellipsoid(new VoxelGrid(), [0, 2, 0], [3.6, 4.4, 3.4], skin)
  ellipsoid(head, [0, -1.8, 0.9], [2.6, 2, 2.7], skin)
  head.set(0, -1.6, 4, lip)
  ellipsoid(head, [0, 4.9, -0.2], [4.2, 3.4, 4], teal)
  ellipsoid(head, [0, 3.1, 2.2], [4, 1.9, 2], teal) // viseira sobre os olhos
  ellipsoid(head, [0, 1.3, 2.7], [3.4, 1.3, 1.6], tealDark)
  ellipsoid(head, [0, 6.6, 0.4], [3.3, 1.8, 3.1], tealLight)
  voxelLine(head, [-3.2, 1.9, 3.9], [3.2, 1.9, 3.9], gold, 0.8) // borda da viseira
  // estrela dourada no meio da placa frontal do elmo, seguindo a curvatura
  const helmStar = [
    '..*..', // y=9 ponta superior
    '..*..', // y=8
    '*****', // y=7 travessa
    '.***.', // y=6 centro
    '** **', // y=5 pontas inferiores
  ]
  const helmShells: Array<[[number, number, number], [number, number, number]]> = [
    [[0, 4.9, -0.2], [4.2, 3.4, 4]],
    [[0, 3.1, 2.2], [4, 1.9, 2]],
    [[0, 1.3, 2.7], [3.4, 1.3, 1.6]],
    [[0, 6.6, 0.4], [3.3, 1.8, 3.1]],
  ]
  helmStar.forEach((row, i) => {
    const y = 9 - i
    ;[...row].forEach((cell, j) => {
      if (cell === '.') return
      const x = j - 2
      let frontZ = 0
      for (const [[cx, cy, cz], [rx, ry, rz]] of helmShells) {
        const rest = 1 - ((x - cx) / rx) ** 2 - ((y - cy) / ry) ** 2
        if (rest > 0) frontZ = Math.max(frontZ, cz + rz * Math.sqrt(rest))
      }
      head.set(x, y, Math.round(frontZ) + 1, x === 0 && y >= 5 && y <= 7 ? goldLight : gold)
    })
  })
  for (const side of [1, -1] as const) {
    ellipsoid(head, [side * 3.5, 1.4, 0.7], [1.1, 2.8, 2.7], teal) // guarda-bochechas
    // lâminas/asas douradas do capacete para cima
    voxelLine(head, [side * 3.2, 5.6, -0.6], [side * 5.4, 13.5, -2.2], gold, 1.25)
    voxelLine(head, [side * 5.4, 13.5, -2.2], [side * 5.9, 16, -2.8], goldLight, 0.8)
    voxelLine(head, [side * 3.8, 4.6, -1.2], [side * 7.4, 10.5, -3], goldDark, 1)
    voxelLine(head, [side * 4, 3.4, -1.6], [side * 8.2, 7.2, -3.4], gold, 0.9)
  }
  // pluma de cabelo vermelho/laranja no topo, caindo para trás
  const hairGrid = new VoxelGrid()
  for (const [x, len, color] of [[0, 17, hairRed], [1.6, 14, hairOrange], [-1.6, 14, hairOrange]] as const) {
    voxelLine(hairGrid, [x, 8, -1.4], [x * 1.4, 13.5, -4.2], color, 1.9)
    voxelLine(hairGrid, [x * 1.4, 13.5, -4.2], [x * 2.1, 13.5 - len, -6.2], color, 1.4)
  }
  ellipsoid(hairGrid, [0, 8.4, -1.6], [2.9, 2.2, 2.4], hairRed)
  // mechas loiras longas nas costas e laterais
  ellipsoid(hairGrid, [0, 2.2, -2.9], [3.9, 5.2, 2], hairBlonde)
  for (const side of [1, -1] as const) {
    for (const [x, len] of [[1.6, 25], [3, 23], [4.3, 20]] as const) {
      voxelLine(hairGrid, [side * x, 3.2, -3.6], [side * (x + 1.8), 3.2 - len, -4.8], hairBlonde, 1.45)
    }
    voxelLine(hairGrid, [side * 3.8, 1.4, 1], [side * 4.8, -7, 1.2], hairBlonde, 1)
  }

  // braços com armadura teal e manoplas douradas
  const armGrid = (side: Side) => {
    const g = voxelLine(new VoxelGrid(), [0, 0, 0], [side * 3, -7, 0.8], teal, 2.05)
    voxelLine(g, [side * 3, -7, 0.8], [side * 4.4, -14, 1.7], tealDark, 1.7)
    ellipsoid(g, [side * 3.1, -6.4, 0.9], [2.1, 1.7, 2.1], gold) // cotoveleira
    voxelLine(g, [side * 3.6, -9, 2.3], [side * 4.4, -13.4, 3], gold, 0.8)
    ellipsoid(g, [side * 4.6, -15.4, 1.9], [1.6, 2.1, 1.6], gold) // manopla
    for (const dx of [-1, 0, 1]) {
      voxelLine(g, [side * 4.6 + dx, -16.8, 2.2], [side * 4.6 + dx * 1.3, -18.4, 2.7], gold, 0.65)
    }
    return g
  }

  // Eden's Javelin: lança dourada longa vertical na mão direita (x-),
  // ponta acima da cabeça, guarda em anel com asinhas, base perto do chão
  const lance = new VoxelGrid()
  voxelLine(lance, [0, -22, 0], [0, 26, 0], gold, 0.95)
  voxelLine(lance, [0, 23, 0], [0, 36, 0], goldLight, 0.72) // ponta longa
  ellipsoid(lance, [0, 22, 0], [1.7, 2.6, 1.7], teal)
  lance.set(0, 22, 2, goldLight)
  for (let i = 0; i < 40; i++) {
    const a = i * Math.PI / 20
    lance.set(Math.cos(a) * 3.1, Math.sin(a) * 3.1, 0.6, i % 5 === 0 ? goldLight : gold)
  }
  for (const side of [1, -1] as const) {
    // asinhas da guarda
    voxelLine(lance, [side * 2.6, 1.2, 0], [side * 8.6, 4.6, -0.6], gold, 1)
    voxelLine(lance, [side * 2.6, -0.6, 0], [side * 7.8, 0.6, -0.8], goldDark, 0.85)
    voxelLine(lance, [side * 2.2, -2.4, 0], [side * 6.4, -3.4, -0.6], gold, 0.8)
  }
  voxelLine(lance, [0, -22, 0], [0, -24.5, 0], goldDark, 0.7) // conto

  // escudo teal em forma de pipa no braço esquerdo (x+), verde liso
  // sem desenho no centro, só a borda dourada
  const shield = new VoxelGrid()
  for (let y = -13; y <= 9; y++) {
    const half = y > 3 ? 6.4 - (y - 3) * 0.55 : 6.4 - Math.max(0, -4 - y) * 0.62
    for (let x = -Math.round(half); x <= Math.round(half); x++) {
      const edge = Math.abs(x) >= Math.round(half) - 0.5 || y === 9 || y === -13
      shield.set(x, y, 0, edge ? gold : teal)
      shield.set(x, y, -1, tealDark)
    }
  }

  // pernas com grevas teal e sapatos de salto teal
  const legGrid = (side: Side) => {
    const g = voxelLine(new VoxelGrid(), [0, 0, 0], [side * 0.6, -11, 0.4], skin, 2.2)
    voxelLine(g, [side * 0.6, -11, 0.4], [side * 0.9, -21, 0.3], teal, 1.95)
    ellipsoid(g, [side * 0.6, -11.2, 1.2], [2.1, 2, 1.6], gold) // joelheira
    voxelLine(g, [side * 0.7, -13, 2], [side * 0.9, -20, 1.9], gold, 0.8)
    ellipsoid(g, [side * 0.9, -21.6, 0.3], [2, 1.1, 2], gold)
    ellipsoid(g, [side * 0.9, -23.4, 1.7], [1.8, 1.4, 3.3], teal) // sapato
    voxelLine(g, [side * 0.9, -22.6, 3.4], [side * 0.9, -24.2, 5], tealLight, 1)
    g.box(Math.round(side * 0.9) - 1, -25, -2, Math.round(side * 0.9) + 1, -23, -1, tealDark) // salto
    g.box(Math.round(side * 0.9) - 1, -25, 2, Math.round(side * 0.9) + 1, -25, 5, tealDark)
    g.set(Math.round(side * 0.9), -22, 4, goldLight)
    return g
  }

  const arrow = heavenlyArrow('#FDF4C8', '#7AD1AC')
  return createVoxelBipedRig((body, add) => {
    const torsoRoot = add(body, [0, 25.5, 0], torsoGrid)
    named(add(torsoRoot, [0, 0, 0], skirt), 'emerald-plate-armor')
    const headRoot = add(torsoRoot, [0, 17.6, 0.2], head)
    named(add(headRoot, [0, 0, 0], new VoxelGrid()), 'emerald-gold-helm')
    add(headRoot, [0, 0, 0], hairGrid)
    const makeWings = (side: Side) => {
      const pivot = add(torsoRoot, [side * 3.6, 13.4, -3.2], new VoxelGrid())
      const wings: Array<[number, number, number, number, number]> = [
        [29, 20, 10, 4, 0], [30, 11, 10, 1.4, -1.6], [28, 2, 10, -1.2, -3.2],
        [24, -8, 9, -3.8, -4.8], [18, -17, 8, -6.4, -6.2],
      ]
      for (const [span, rise, depth, y, z] of wings) {
        named(add(pivot, [0, y, z], ophanimonWing(side, span, rise, depth)), 'golden-seraph-wing')
      }
      return pivot
    }
    const rightArm = add(torsoRoot, [-5.2, 14.6, 0.2], armGrid(-1))
    named(add(rightArm, [-4.6, -15.4, 1.9], lance), 'edens-javelin')
    const leftArm = add(torsoRoot, [5.2, 14.6, 0.2], armGrid(1))
    named(add(leftArm, [7.4, -13.5, 3.4], shield), 'holy-shield')
    return {
      torso: torsoRoot,
      head: headRoot,
      jaw: add(headRoot, [0, -2.6, 1.2],
        ellipsoid(new VoxelGrid(), [0, 0, 1.4], [2.4, 1.1, 2], skin)),
      arms: [leftArm, rightArm],
      legs: [add(body, [2.6, 25.5, 0], legGrid(1)), add(body, [-2.6, 25.5, 0], legGrid(-1))],
      wings: [makeWings(1), makeWings(-1)],
    }
  }, {
    voxelSize: size, propScale: 2, mouth: [0, -0.6, 7.6], chest: [0, 11, 7], grip: [0, -1, 7.4],
    special: createVoxelBipedProjectile({
      grid: arrow, size, colors: ['#FFF3BC', '#9BE0BD', '#44AA96'],
      joint: 'hand', origins: [[0.1, -1, 0.7]], range: 0.92,
    }),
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
