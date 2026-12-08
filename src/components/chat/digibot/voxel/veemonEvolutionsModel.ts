import * as THREE from 'three'
import { buildVoxelMesh, VoxelGrid } from './voxelBuilder'
import { createVoxelBipedRig } from './voxelBipedRig'
import { buildEnergyOrbMesh, createEnergyMaterial } from './voxelProps'
import { ellipsoid, named, sweptWing, voxelLine } from './voxelSculpt'

const cobalt = '#2C66C7'
const blue = '#5599DE'
const pale = '#E4EDF1'
const silver = '#9CB5CD'
const dark = '#283350'
const red = '#AD3437'
const scarlet = '#EA5344'
const gold = '#F7BD4B'
const bronze = '#A36A2D'
const aqua = '#63E9F4'

type Energy = readonly [core: string, mid: string, edge: string]

interface DragonDesign {
  size: number
  skin: string
  belly: string
  plate: string
  rim: string
  shadow: string
  accent: string
  style: 'dragon' | 'cannons' | 'fire' | 'gold'
  colors: Energy
}

const flamedramon: DragonDesign = {
  size: 0.086, skin: '#2C539D', belly: '#427AC4', plate: '#233D6F', rim: scarlet, shadow: '#222942', accent: gold,
  style: 'fire', colors: ['#FFF3AF', '#F59A3C', '#D74628'],
}

function torsoGrid(d: DragonDesign) {
  const grid = ellipsoid(new VoxelGrid(), [0, 5, -0.5], [4.45, 5.8, 3.5], d.skin)
  ellipsoid(grid, [0, 5.1, 1.8], [3.4, 4.55, 2.35], d.belly)
  grid.box(-2, 8, -1, 2, 10, 1, d.skin)
  if (d.style === 'dragon') {
    voxelLine(grid, [-3, 7, 4], [3, 3, 4], cobalt, 1)
    voxelLine(grid, [3, 7, 4], [-3, 3, 4], cobalt, 1)
    grid.set(0, 5, 5, '#224F9C')
    return grid
  }
  grid.box(-3, 4, 3, 3, 8, 3, d.plate)
    .box(-2, 7, 4, 2, 8, 4, d.rim)
    .box(-2, 3, 3, 2, 4, 3, d.shadow)
    .box(-2, 0, 3, 2, 1, 3, d.plate)
    .box(-1, 4, 4, 1, 6, 4, d.accent)
    .set(0, 4, 4, d.shadow)
  for (const side of [-1, 1]) {
    grid.box(side * 3, 4, 3, side * 4, 8, 3, d.shadow)
    grid.set(side * 2, 6, 4, d.rim)
    if (d.style === 'gold') {
      voxelLine(grid, [side * 4, 7, 4], [side, 4, 5], d.rim, 1.1)
      voxelLine(grid, [side * 3, 4, 4], [side * 2, 1, 5], bronze)
    } else if (d.style === 'cannons') {
      voxelLine(grid, [side * 3, 8, 4], [side, 7, 5], scarlet, 1.05)
      voxelLine(grid, [side * 3, 6, 4], [side, 4, 5], d.rim)
    } else {
      voxelLine(grid, [side * 3, 5, 4], [side, 7, 5], scarlet)
      grid.set(side * 2, 6, 5, gold)
    }
  }
  return grid
}

function headGrid(d: DragonDesign) {
  const grid = new VoxelGrid()
    .box(-3, 1, -3, 3, 6, 2, d.skin)
    .box(-2, 6, -2, 2, 7, 2, d.plate)
    .box(-2, 1, 3, 2, 4, 6, d.plate)
    .box(-1, 2, 7, 1, 3, 7, d.plate)
    .box(-2, 5, 3, 2, 5, 4, d.rim)
    .set(0, 3, 7, d.shadow)
  for (const side of [-1, 1]) {
    grid.clear(side * 3, 6, -3)
    grid.box(side * 3, 5, -3, side * 4, 6, -2, d.plate)
    grid.box(side * 4, 6, -4, side * 4, 7, -3, d.plate)
    grid.box(side * 4, 7, -5, side * 4, 8, -4, d.rim)
    grid.box(side * 3, 2, 1, side * 3, 4, 3, dark)
    grid.set(side * 3, 3, 3, d.style === 'dragon' ? '#DE6D60' : d.accent)
    grid.set(side * 3, 4, 3, pale)
    grid.set(side, 6, 3, d.accent)
    grid.set(side * 2, 7, 3, d.accent)
  }
  grid.set(0, 5, 5, d.accent)
  if (d.style === 'dragon' || d.style === 'cannons') {
    grid.box(0, 5, 6, 0, 7, 6, pale)
    grid.set(0, 8, 5, pale).set(0, 7, 5, silver)
  } else {
    grid.box(-1, 6, 3, 1, 7, 3, d.plate)
    grid.box(0, 6, 4, 0, 8, 4, d.rim)
    grid.box(0, 8, 3, 0, 9, 3, d.accent)
  }
  if (d.style === 'fire') {
    for (const side of [-1, 1]) {
      voxelLine(grid, [side * 3, 5, 3], [side * 4, 7, 0], red, 1.1)
      voxelLine(grid, [side * 4, 7, 0], [side * 5, 9, -3], scarlet)
      grid.set(side * 5, 10, -4, gold)
      voxelLine(grid, [side, 6, 5], [side * 3, 8, 3], gold)
    }
  }
  return grid
}

function armGrid(d: DragonDesign, side: number) {
  const grid = new VoxelGrid()
    .box(-1, -4, -1, 1, 1, 1, d.skin)
    .box(-1, -7, 0, 1, -4, 2, d.plate)
    .box(side, -6, 1, side * 2, -4, 2, d.shadow)
    .box(-1, -6, 2, 1, -5, 3, d.rim)
  for (const x of [-1, 1]) grid.set(x, -7, 3, pale)
  if (d.style !== 'dragon') {
    grid.box(-1, 0, -2, 1, 2, 2, d.plate)
    grid.box(side, 0, -2, side * 3, 1, 2, d.plate)
    grid.box(side, 2, -1, side * 2, 2, 1, d.rim)
    grid.box(side * 2, -1, -1, side * 3, 0, 1, d.shadow)
    grid.set(side * 3, 1, 1, d.accent)
  }
  if (d.style === 'fire') {
    ellipsoid(grid, [side * 0.6, -5.75, 1.25], [2.8, 2.65, 2.65], d.plate)
    voxelLine(grid, [side * 2, -4, 2], [side, -7, 4], scarlet, 1.2)
    voxelLine(grid, [0, -5, 3], [side, -7, 4], gold)
    voxelLine(grid, [side * 2, -6, 3], [side * 3, -8, 4], pale)
    for (const x of [-1, 1]) grid.set(x, -8, 4, pale)
  }
  if (d.style === 'gold') {
    grid.box(-1, -6, 3, 1, -4, 3, gold)
    voxelLine(grid, [side, -5, 3], [side * 2, -7, 5], d.rim, 1.1)
    grid.set(0, -5, 4, aqua)
  }
  return grid
}

function legGrid(d: DragonDesign, side: number) {
  const grid = new VoxelGrid()
    .box(-2, -4, -2, 2, 0, 2, d.skin)
    .box(-1, -6, -1, 1, -4, 1, d.shadow)
    .box(-2, -8, -1, 2, -6, 2, d.plate)
    .box(-2, -7, 1, 2, -6, 3, d.rim)
    .box(-2, -8, 2, 2, -8, 4, d.plate)
  if (d.style !== 'dragon') {
    grid.box(-1, -6, 2, 1, -3, 2, d.plate)
    grid.set(side * 2, -5, 2, d.accent)
    grid.set(0, -5, 3, d.rim)
  }
  for (const x of [-2, 0, 2]) grid.set(x, -8, 5, pale)
  return grid
}

function wingGrid(d: DragonDesign, side: number) {
  if (d.style === 'dragon') {
    const grid = sweptWing(side, 13, 9, 7, '#F7F8ED', pale, '#FFFFFF', 'feather')
    voxelLine(grid, [0, -2, 0], [side * 8, 0, -4], silver)
    return grid
  }
  const grid = sweptWing(side, 12, 6, 8, '#283250', '#777B9D', '#9DAAC4', 'membrane')
  for (const [x, y, z] of [[4, -3, -1], [8, -1, -3], [11, 3, -4]]) {
    voxelLine(grid, [0, 0, 0], [side * x, y, z], '#455777')
  }
  return grid
}

function tailGrid(d: DragonDesign) {
  return new VoxelGrid()
    .box(-1, -1, -4, 1, 1, 0, d.skin)
    .box(-1, 0, -6, 1, 1, -4, d.plate)
    .box(0, 1, -8, 0, 2, -6, d.plate)
    .set(0, 2, -9, d.rim)
}

function cannonGrid(side: number) {
  return new VoxelGrid()
    .box(side * 3, 1, -3, side * 6, 4, 0, '#30423D')
    .box(side * 5, 0, -1, side * 7, 4, 4, '#526375')
    .box(side * 5, 1, 4, side * 7, 3, 7, silver)
    .box(side * 5, 1, 8, side * 7, 3, 8, silver)
    .box(side * 6, 2, 8, side * 6, 2, 8, dark)
    .set(side * 7, 4, 4, '#D76451')
    .set(side * 7, 3, 6, aqua)
}

function createDragonRig(d: DragonDesign) {
  const emission = d.style === 'cannons' ? [[6, 2, 8.7], [-6, 2, 8.7]]
    : d.style === 'fire' ? [[0, 6.4, 5.8]] : [[0, 5.6, 4.7]]
  const emitters = emission.map(([x, y, z]) => new THREE.Vector3(x, y, z).multiplyScalar(d.size))
  return createVoxelBipedRig((body, add) => {
    const torso = add(body, [0, 8.5, 0], torsoGrid(d))
    const head = add(torso, [0, 10.1, 0.6], headGrid(d))
    const jaw = add(head, [0, 0.45, 1.05], new VoxelGrid()
      .box(-2, -1, 0, 2, 0, 5, d.belly)
      .box(-1, -1, 5, 1, 0, 6, d.rim)
      .box(-1, 0, 2, 1, 0, 4, '#864555'))
    if (d.style === 'cannons') {
      for (const side of [-1, 1]) named(add(torso, [0, 0, 0], cannonGrid(side)), 'desperado-blaster')
    }
    const arm = (side: number) => {
      const joint = add(torso, [side * 4.3, 7.7, 0.1], armGrid(d, side))
      if (d.style === 'fire') named(joint, 'flame-gauntlet')
      if (d.style === 'gold') {
        const armor = new VoxelGrid().box(-1, -1, -2, side * 3, 1, 2, d.plate)
        voxelLine(armor, [0, 1, 1], [side * 4, 3, 1], d.rim, 1.35)
        voxelLine(armor, [side * 2, 0, 2], [side * 4, 2, 1], d.shadow)
        armor.set(side * 5, 3, 1, d.rim)
        named(add(joint, [0, 0, 0], armor), 'miracle-pauldron')
      }
      return joint
    }
    const wing = (side: number) => named(add(torso, [side * 2.9, 8.6, -3.4], wingGrid(d, side)),
      d.style === 'dragon' ? 'white-dragon-wing' : 'insect-wing')
    return {
      torso, head, jaw,
      arms: [arm(1), arm(-1)],
      legs: [add(body, [3.2, 8.5, 0], legGrid(d, 1)), add(body, [-3.2, 8.5, 0], legGrid(d, -1))],
      tail: add(torso, [0, 1.9, -3.3], tailGrid(d)),
      wings: d.style === 'dragon' || d.style === 'cannons' ? [wing(1), wing(-1)] : undefined,
    }
  }, {
    voxelSize: d.size,
    mouth: [0, 0.5, 9.3],
    chest: [0, 14.4, 10.8],
    grip: [0, 4, 10.1],
    special: (parent, { torso, head, arms, wings }, particles) => {
      const [core, mid, edge] = d.colors
      const material = createEnergyMaterial(edge, 0.92)
      const effects = emitters.map(() => {
        const grid = new VoxelGrid()
        if (d.style === 'dragon') {
          for (let x = -3; x <= 3; x++) {
            grid.box(x, x, -1, x, x + 1, 2, x % 2 === 0 ? core : mid)
            grid.box(x, -x, -1, x, -x + 1, 2, x % 2 === 0 ? mid : edge)
          }
        } else if (d.style === 'cannons') {
          grid.box(-1, -1, -2, 1, 1, 3, mid)
            .box(0, -1, 2, 0, 1, 5, core)
            .box(0, 0, -4, 0, 0, -2, edge)
        } else if (d.style === 'fire') {
          grid.box(-2, -1, -1, 2, 1, 3, mid)
            .box(-1, -1, 3, 1, 1, 5, core)
            .set(0, 0, 6, core)
            .box(-2, 0, -4, -1, 1, -2, edge)
            .box(1, -1, -5, 2, 0, -2, edge)
            .box(0, -2, -3, 0, -1, 2, edge)
        } else {
          for (let x = -7; x <= 7; x++) {
            for (let y = -7; y <= 7; y++) {
              const distance = x * x + y * y
              if (distance >= 33 && distance <= 51) grid.set(x, y, 0, distance > 42 ? edge : mid)
              if (distance >= 38 && distance <= 45) grid.set(x, y, 1, core)
            }
          }
        }
        const effect = buildVoxelMesh(grid.toCells(), material, d.size)
        parent.add(effect)
        return effect
      })
      const origin = new THREE.Vector3()
      const ease = THREE.MathUtils.smoothstep
      return (time, previous) => {
        const charge = ease(time, 0.08, 0.65)
        const recoil = ease(time, 0.71, 1.04) * (1 - ease(time, 1.04, 1.61))
        const hold = charge * (1 - ease(time, 1.65, 2.38))
        torso.rotation.x = -0.21 * hold + 0.21 * recoil
        head.rotation.x = -0.14 * hold
        arms[0].rotation.x = (-0.55 - 0.57 * recoil) * hold
        arms[1].rotation.x = arms[0].rotation.x
        arms[0].rotation.z = 0.27 * hold
        arms[1].rotation.z = -0.27 * hold
        if (wings) {
          wings[0].rotation.y = -0.31 * hold
          wings[1].rotation.y = 0.31 * hold
        }
        let largest = 0
        for (const [index, effect] of effects.entries()) {
          const launch = 0.76 + index * 0.17
          const progress = ease(time, launch, launch + 0.95)
          const scale = charge * (1 - ease(time, launch + 0.69, launch + 1.18))
          torso.localToWorld(origin.copy(emitters[index]))
          effect.position.copy(parent.worldToLocal(origin))
          effect.position.z += 0.12 + (d.style === 'cannons' ? 0.91 : 1.06) * progress
          effect.position.y += 0.16 * progress
          effect.rotation.z = d.style === 'gold' ? time * 1.2 : progress * 0.28
          const widen = d.style === 'gold' ? 0.59 + progress * 0.57 : 0.8 + progress * 0.12
          effect.scale.set(scale * widen, scale * widen, scale * (0.7 + progress * 0.51))
          effect.visible = scale > 0.02
          largest = Math.max(largest, scale)
          if (effect.visible && Math.floor(previous / 0.14) < Math.floor(time / 0.14)) {
            particles.spawn(effect.position.x, effect.position.y, effect.position.z,
              0, 0.26, -0.42, edge, 0.39, 0.12)
          }
          if (previous <= launch + 0.77 && time > launch + 0.77) {
            particles.spawnEnergyParticles(effect.position.y, effect.position.z, 6, d.colors, true)
          }
        }
        return largest
      }
    },
  })
}

// DemiVeemon desenhado em grade 2x mais fina (voxel 0,0515), fiel à
// folha de referência oficial do anime (frente/lado/costas): bebê azul de
// cabeça enorme, máscara branca com capuz azul e bico central na testa,
// orelhas longas que sobem e dobram para fora como chifres de bobo com
// ponta em zigue-zague, olhos vermelhos enormes ovais, boca em ω,
// barriga branca, bracinhos curtos, pés grandes achatados e cauda longa
// achatada em forma de nadadeira atrás.
export function createDemiVeemonVoxelRig() {
  const size = 0.0515
  const colors = ['#F9FCFF', '#68CEF8', '#3768C2'] as const
  const blueBody = '#2E6BC4'
  const blueDark = '#1F4E96'
  const blueLight = '#5B9BE0'
  const faceWhite = '#FFFFFF'
  const bellyWhite = '#F4F8FC'
  const eyeOutline = '#2A0E14'
  const eyeDeep = '#7E1220'
  const eyeRed = '#C1272D'
  const eyeBright = '#E85D5D'
  const pupil = '#160608'
  const mouthLine = '#7A3B47'
  const tongue = '#F08CA8'
  const sides = [1, -1] as const

  return createVoxelBipedRig((body, add) => {
    // corpinho pequeno e redondo, barriga branca oval na frente
    const bodyGrid = ellipsoid(new VoxelGrid(), [0, 2.5, 0], [5.4, 5.5, 4.6], blueBody)
    ellipsoid(bodyGrid, [0, 5.5, 0.5], [4.6, 3.4, 4], blueBody)
    ellipsoid(bodyGrid, [0, 1.6, 2.7], [3.9, 4.3, 2.8], bellyWhite)
    ellipsoid(bodyGrid, [0, 3.4, 3.4], [3.2, 2.6, 2], faceWhite)
    const torso = add(body, [0, 5, 0], bodyGrid)

    // cabeça enorme: capuz azul por cima, máscara branca na frente
    const headGrid = ellipsoid(new VoxelGrid(), [0, 3, 0], [8.6, 7.6, 7.8], blueBody)
    ellipsoid(headGrid, [0, 0.6, 3.4], [7.7, 5.9, 5.3], faceWhite)
    ellipsoid(headGrid, [0, -2.2, 4.2], [6.2, 3.6, 4.4], faceWhite)
    // capuz azul cobrindo o topo e as laterais, com bico central na testa
    ellipsoid(headGrid, [0, 7.6, -0.6], [8.3, 3.8, 7.5], blueBody)
    ellipsoid(headGrid, [0, 6.4, 2], [7.9, 2.9, 6.2], blueBody)
    ellipsoid(headGrid, [0, 8.9, -0.6], [6.6, 3.1, 6.3], blueBody)
    for (const side of sides) {
      ellipsoid(headGrid, [side * 7.4, 2.4, 0.6], [2.2, 4.6, 5.4], blueBody)
      // espeto azul na bochecha, apontando para fora e para trás
      voxelLine(headGrid, [side * 7.8, -0.6, 1.6], [side * 10.4, -1.9, -0.4], blueBody, 1.15)
      voxelLine(headGrid, [side * 9.2, -1.2, 0.6], [side * 10.4, -1.9, -0.4], blueDark, 0.75)
    }
    // bico central do capuz descendo entre os olhos
    voxelLine(headGrid, [0, 7.8, 5.2], [0, 5.2, 7.4], blueBody, 1.45)
    voxelLine(headGrid, [0, 6, 6.8], [0, 4.2, 8], blueBody, 0.85)

    const frontZ = (x: number, y: number): number => {
      const face = 5.3 * Math.sqrt(Math.max(0, 1 - (x / 7.7) ** 2 - ((y - 0.6) / 5.9) ** 2)) + 3.4
      const lower = 4.4 * Math.sqrt(Math.max(0, 1 - (x / 6.2) ** 2 - ((y + 2.2) / 3.6) ** 2)) + 4.2
      return Math.round(Math.max(face, lower))
    }

    // olhos vermelhos enormes e ovais, íris em gradiente, pupila e brilhos
    for (const side of sides) {
      const cx = side * 3.5
      const rows: Array<[number, number]> = [
        [5, 1], [4, 2], [3, 2], [2, 2], [1, 2], [0, 2], [-1, 1],
      ]
      for (const [y, half] of rows) {
        for (let dx = -half; dx <= half; dx++) {
          const x = Math.round(cx + dx)
          const edge = Math.abs(dx) >= half || y === 5 || y === -1
          const color = edge ? eyeOutline : y >= 3 ? eyeDeep : y >= 1 ? eyeRed : eyeBright
          headGrid.set(x, y, frontZ(x, y), color)
        }
      }
      for (const y of [1, 2, 3]) headGrid.set(Math.round(cx), y, frontZ(Math.round(cx), y), pupil)
      headGrid.set(Math.round(cx) - side, 3, frontZ(Math.round(cx) - side, 3), faceWhite)
      headGrid.set(Math.round(cx) + side, 0, frontZ(Math.round(cx) + side, 0), faceWhite)
    }

    // boquinha em ω com linguinha rosa no centro
    const mouth: Array<[number, number]> = [
      [-2, -4], [-1, -4], [0, -3], [1, -4], [2, -4],
    ]
    for (const [x, y] of mouth) headGrid.set(x, y, frontZ(x, y), mouthLine)

    const head = add(torso, [0, 9.5, 0.5], headGrid)

    // orelhas longas que sobem e dobram para fora, ponta em zigue-zague,
    // achatadas na frente/trás como na folha de referência
    for (const side of sides) {
      const ear = new VoxelGrid()
      const segments: Array<[number, number, number, number, number, number, string]> = [
        // x, y, z, rx, ry, rz, cor — da base à ponta
        [0, 0, 0, 2.9, 3.4, 1.9, blueBody],
        [0.6, 3.6, -0.3, 2.6, 3.4, 1.8, blueBody],
        [1.6, 6.6, -0.6, 2.4, 3.1, 1.7, blueBody],
        [3.2, 8.4, -0.9, 2.4, 2.5, 1.6, blueBody],
        [5, 8.6, -1.2, 2.4, 2.1, 1.5, blueBody],
        [6.6, 7.4, -1.5, 2.1, 1.8, 1.4, blueDark],
        [7.9, 8.2, -1.8, 1.7, 1.4, 1.2, blueDark],
      ]
      for (const [x, y, z, rx, ry, rz, color] of segments) {
        ellipsoid(ear, [side * x, y, z], [rx, ry, rz], color)
      }
      voxelLine(ear, [side * 7.9, 8.2, -1.8], [side * 9.6, 9.4, -2.2], blueDark, 0.85)
      named(add(head, [side * 4.8, 8.4, -1], ear), 'swept-ear')
    }

    const jawGrid = ellipsoid(new VoxelGrid(), [0, -0.4, 2], [3.9, 1.6, 3.6], faceWhite)
    jawGrid.box(-1.5, 0.5, 3, 1.5, 0.5, 4.6, tongue)
    const jaw = add(head, [0, -5.1, 2], jawGrid)

    // bracinhos curtos azuis com mãozinha redonda
    const arm = (side: number) => {
      const g = voxelLine(new VoxelGrid(), [0, 0, 0], [side * 1.8, -4.2, 1.2], blueBody, 1.9)
      ellipsoid(g, [side * 2.2, -5.2, 1.8], [2, 1.9, 2.1], blueBody)
      ellipsoid(g, [side * 2.2, -4.2, 2.6], [1.5, 1.2, 1.2], blueLight)
      return g
    }

    // perninhas curtas com pés grandes achatados e dedinhos marcados
    const paw = () => {
      const g = ellipsoid(new VoxelGrid(), [0, 1.6, 0], [2.7, 3.1, 2.7], blueBody)
      ellipsoid(g, [0, -1.2, 2.4], [3.7, 1.8, 5.1], blueBody)
      ellipsoid(g, [0, -0.4, 3.2], [2.6, 1, 3.2], blueLight)
      for (const x of [-2.2, 0, 2.2]) {
        voxelLine(g, [x, -0.6, 6.8], [x, -2, 6.2], blueDark)
      }
      return g
    }

    // cauda longa achatada em nadadeira, varrendo para trás e subindo na ponta
    const tailGrid = new VoxelGrid()
    const tailPath: Array<[number, number, number, number, number]> = [
      // x, y, z, ry, rz
      [0, 0, 0, 2.6, 3.4], [0, -0.8, -5, 2.4, 3.6], [0, -0.6, -10, 2.1, 3.6],
      [0, 0.8, -14.5, 1.7, 3.2], [0, 2.8, -18, 1.2, 2.6],
    ]
    for (const [x, y, z, ry, rz] of tailPath) {
      ellipsoid(tailGrid, [x, y, z], [1.5, ry, rz], blueBody)
    }
    voxelLine(tailGrid, [0, 2.8, -18], [0, 5.2, -21.5], blueDark, 0.9)
    ellipsoid(tailGrid, [0, 0.4, -8], [1.7, 1.2, 5.5], blueLight)
    const tail = add(torso, [0, 1.6, -4], tailGrid)

    return {
      torso, head, jaw, tail,
      arms: [add(torso, [5.5, 4.4, 1.6], arm(1)), add(torso, [-5.5, 4.4, 1.6], arm(-1))],
      legs: [add(body, [3.7, 2.5, 1], paw()), add(body, [-3.7, 2.5, 1], paw())],
    }
  }, {
    voxelSize: size,
    propScale: 2,
    mouth: [0, 0.5, 15.2],
    chest: [0, 14.6, 18.4],
    grip: [0, 3.6, 11.6],
    special: (effects, { head, jaw, arms }, particles) => {
      const bubble = buildEnergyOrbMesh(createEnergyMaterial(colors[2], 0.82), 0.089, {
        core: colors[0], mid: colors[1], tip: colors[2],
      })
      effects.add(bubble)
      return (time, previous) => {
        const charge = THREE.MathUtils.smoothstep(time, 0.03, 0.68)
        const flight = THREE.MathUtils.smoothstep(time, 0.72, 1.8)
        const scale = charge * (1 - THREE.MathUtils.smoothstep(time, 1.65, 1.97))
        head.rotation.x = (0.22 - 0.4 * flight) * scale
        jaw.rotation.x = 0.49 * scale
        arms[0].rotation.x = arms[1].rotation.x = -scale * 0.86
        bubble.position.set(0, 0.66 + flight * 0.32, 0.81 + flight * 1.08)
        bubble.rotation.y = time * 7
        bubble.scale.setScalar(scale)
        bubble.visible = scale > 0.02
        if (previous <= 1.84 && time > 1.84) {
          particles.spawnEnergyParticles(bubble.position.y, bubble.position.z, 8, colors, true)
        }
        return scale
      }
    },
  })
}

// ExVeemon desenhado em grade 2x mais fina (voxel 0,0415), fiel à
// referência composta oficial (folhas de referência do anime frente/
// costas/cabeça + arte do Reference Book + modelos DSR/Encounters):
// dragão azul musculoso, placa branca no peito/barriga com X cinza
// inscrito, chifre nasal prateado longo em lâmina, V amarelo na testa,
// orelhas pontudas varrendo para cima/trás, olhos vermelhos, mandíbula
// branca com presas, asas brancas de membrana com borda recortada,
// braços longos com garras brancas, pés enormes com três garras e
// cauda longa e grossa.
export function createExVeemonVoxelRig() {
  const size = 0.0415
  const colors = ['#F0FFFF', '#64D5FB', '#386BD7'] as const
  const blueBody = '#1E88D8'
  const blueDark = '#1468AC'
  const blueDeep = '#0E4E82'
  const blueLight = '#4FB0EC'
  const plateWhite = '#F7FAFC'
  const xGray = '#93A5B8'
  const wingWhite = '#F2F5F7'
  const wingShade = '#C9D6E2'
  const wingRib = '#9FB2C4'
  const hornSilver = '#D7DEE6'
  const hornEdge = '#3A4656'
  const goldV = '#FFD21F'
  const eyeOutline = '#2A0E14'
  const eyeDeep = '#7E1220'
  const eyeRed = '#C1272D'
  const eyeBright = '#E85D5D'
  const pupil = '#160608'
  const mouthLine = '#5B7A99'
  const tongue = '#D96A7E'
  const claw = '#F5F6FA'
  const sides = [1, -1] as const

  return createVoxelBipedRig((body, add) => {
    // tronco musculoso azul, placa branca do peito à barriga
    const torsoGrid = ellipsoid(new VoxelGrid(), [0, 1, 0], [7, 5, 5.2], blueBody)
    ellipsoid(torsoGrid, [0, 8.5, 0], [8.6, 7.5, 6], blueBody)
    for (const side of sides) {
      ellipsoid(torsoGrid, [side * 4.2, 12, 3.2], [4.4, 3.8, 3.2], blueBody)
      ellipsoid(torsoGrid, [side * 7.6, 13.5, 0.5], [3.4, 3.6, 3.8], blueBody)
    }
    ellipsoid(torsoGrid, [0, 5, 4], [5.2, 8.2, 3.1], plateWhite)
    ellipsoid(torsoGrid, [0, 11.5, 4.4], [5.4, 3.9, 2.9], plateWhite)

    const plateZ = (x: number, y: number): number => {
      const lower = 3.1 * Math.sqrt(Math.max(0, 1 - (x / 5.2) ** 2 - ((y - 5) / 8.2) ** 2)) + 4
      const upper = 2.9 * Math.sqrt(Math.max(0, 1 - (x / 5.4) ** 2 - ((y - 11.5) / 3.9) ** 2)) + 4.4
      return Math.round(Math.max(lower, upper))
    }

    // X cinza inscrito na placa branca, do peito à barriga
    for (const side of sides) {
      for (let i = 0; i <= 24; i++) {
        const t = i / 24
        const x = Math.round(side * (4.4 - 8.8 * t))
        const y = Math.round(14 - 13 * t)
        torsoGrid.set(x, y, plateZ(x, y), xGray)
      }
    }
    // espetos dorsais azuis ao longo das costas
    for (const y of [14.5, 11, 7.5, 4]) {
      voxelLine(torsoGrid, [0, y, -5.2], [0, y + 2.2, -7], blueDeep, 0.8)
    }
    const torso = add(body, [0, 16, 0], torsoGrid)

    // cabeça de dragão azul, focinho longo, mandíbula branca
    const headGrid = ellipsoid(new VoxelGrid(), [0, 4.5, -0.5], [6.4, 5.6, 6], blueBody)
    ellipsoid(headGrid, [0, 7.6, 0.8], [5.6, 3, 4.8], blueBody)
    ellipsoid(headGrid, [0, 2.8, 5.6], [4.4, 3, 5], blueBody)
    ellipsoid(headGrid, [0, 2.1, 9.4], [3.4, 2.4, 2.8], blueBody)
    ellipsoid(headGrid, [0, 0.1, 5], [4, 1.9, 5], plateWhite)
    for (const side of sides) {
      ellipsoid(headGrid, [side * 5.6, 3.4, -0.6], [2, 4, 4.6], blueBody)
      // espetos nas bochechas apontando para fora/trás
      voxelLine(headGrid, [side * 5.8, 4.6, -1], [side * 9, 4.2, -4.6], blueBody, 0.95)
      voxelLine(headGrid, [side * 5.8, 1.8, 0.4], [side * 9.2, 0.4, -3.2], blueDark, 0.85)
    }

    const frontZ = (x: number, y: number): number => {
      const skull = 6 * Math.sqrt(Math.max(0, 1 - (x / 6.4) ** 2 - ((y - 4.5) / 5.6) ** 2)) - 0.5
      const brow = 4.8 * Math.sqrt(Math.max(0, 1 - (x / 5.6) ** 2 - ((y - 7.6) / 3) ** 2)) + 0.8
      const snout = 5 * Math.sqrt(Math.max(0, 1 - (x / 4.4) ** 2 - ((y - 2.8) / 3) ** 2)) + 5.6
      return Math.round(Math.max(skull, brow, snout))
    }

    // olhos vermelhos ovais e contidos sob a crista da sobrancelha
    for (const side of sides) {
      const cx = side * 3.7
      const rows: Array<[number, number]> = [
        [8, 1], [7, 1], [6, 1], [5, 1],
      ]
      for (const [y, half] of rows) {
        for (let dx = -half; dx <= half; dx++) {
          const x = Math.round(cx + dx)
          const cap = y === 8 || y === 5
          const color = cap ? eyeOutline : Math.abs(dx) >= half || y >= 7 ? eyeDeep : eyeBright
          headGrid.set(x, y, frontZ(x, y), color)
        }
      }
      headGrid.set(Math.round(cx), 6, frontZ(Math.round(cx), 6), pupil)
      headGrid.set(Math.round(cx), 7, frontZ(Math.round(cx), 7), plateWhite)
      // sobrancelha azul-escura inclinada, olhar feroz
      voxelLine(headGrid, [side * 1.8, 9.2, frontZ(side * 2, 9)], [side * 5.6, 8.4, frontZ(side * 6, 8)], blueDeep, 0.7)
    }

    // V amarelo na testa, entre os olhos, ponta para baixo
    for (const side of sides) {
      const steps: Array<[number, number]> = [
        [3, 11], [2, 10], [2, 9], [1, 9], [1, 8],
      ]
      for (const [x, y] of steps) headGrid.set(side * x, y, frontZ(side * x, y), goldV)
    }
    headGrid.set(0, 8, frontZ(0, 8), goldV)

    // linha da boca, presas brancas e narinas
    for (let x = -3; x <= 3; x++) {
      if (x !== 0) headGrid.set(x, 0.6, frontZ(x, 1), mouthLine)
    }
    for (const side of sides) {
      voxelLine(headGrid, [side * 3.4, 0.8, 8.8], [side * 3.4, -1.2, 8.4], claw, 0.55)
      headGrid.set(side * 1.4, 3.6, 11.4, blueDeep)
    }

    // chifre nasal prateado longo em lâmina, borda traseira escura
    const hornPath: Array<[number, number, number, number]> = [
      // y, z, ry, rz
      [4.4, 9.8, 2.4, 2], [7.4, 9, 2.4, 1.7], [10.2, 8, 2.3, 1.4],
      [12.8, 7, 2, 1.1], [15, 6.2, 1.5, 0.8],
    ]
    for (const [y, z, ry, rz] of hornPath) {
      ellipsoid(headGrid, [0, y, z], [0.75, ry, rz], hornSilver)
      ellipsoid(headGrid, [0, y, z - rz + 0.4], [0.6, ry * 0.92, 0.55], hornEdge)
    }
    voxelLine(headGrid, [0, 15, 6.2], [0, 16.8, 5.6], hornSilver, 0.4)

    const head = add(torso, [0, 17.8, 0.8], headGrid)

    // orelhas pontudas longas varrendo para cima e para trás
    for (const side of sides) {
      const ear = new VoxelGrid()
      const segments: Array<[number, number, number, number, number, number, string]> = [
        [0, 0, 0, 2.6, 3, 1.5, blueBody],
        [1.7, 3.4, -1.4, 2.3, 3, 1.35, blueBody],
        [3.2, 6.4, -2.8, 1.9, 2.7, 1.2, blueBody],
        [4.4, 9, -4, 1.4, 2.2, 1, blueDark],
      ]
      for (const [x, y, z, rx, ry, rz, color] of segments) {
        ellipsoid(ear, [side * x, y, z], [rx, ry, rz], color)
      }
      voxelLine(ear, [side * 4.4, 9, -4], [side * 5.4, 12, -5.2], blueDark, 0.6)
      add(head, [side * 4.4, 7.2, -1.2], ear)
    }

    const jawGrid = ellipsoid(new VoxelGrid(), [0, -0.8, 3.4], [3.9, 1.7, 4.6], plateWhite)
    jawGrid.box(-1.5, 0.2, 2.4, 1.5, 0.2, 5.4, tongue)
    for (const side of sides) {
      voxelLine(jawGrid, [side * 2.8, 0.2, 6.4], [side * 2.8, 1.6, 6.8], claw, 0.5)
    }
    const jaw = add(head, [0, -0.8, 1.6], jawGrid)

    // braços longos e musculosos, punhos grandes com garras brancas
    const arm = (side: number) => {
      const g = voxelLine(new VoxelGrid(), [0, 0, 0], [side * 2.6, -7, 0.8], blueBody, 2.95)
      ellipsoid(g, [side * 1.2, -3.4, 0.6], [3.3, 3.8, 3.3], blueBody)
      voxelLine(g, [side * 2.6, -7, 0.8], [side * 3.6, -13.6, 1.6], blueBody, 2.55)
      ellipsoid(g, [side * 3.9, -16.6, 2.2], [3.2, 3.4, 3.2], blueBody)
      ellipsoid(g, [side * 3.9, -15.2, 3.6], [2.2, 1.7, 1.7], blueLight)
      for (const dx of [-1.5, 0, 1.5]) {
        voxelLine(g, [side * 3.9 + dx, -15.4, 5], [side * 3.9 + dx, -18.6, 5], blueDark, 0.45)
        voxelLine(g, [side * 3.9 + dx, -19.2, 3.8], [side * 3.9 + dx, -21.4, 5.2], claw, 0.75)
      }
      voxelLine(g, [side * 1.4, -17.6, 3.4], [side * 0.9, -19.8, 4.8], claw, 0.8)
      return g
    }

    // pernas musculosas, pés enormes com três garras brancas grandes
    const leg = () => {
      const g = ellipsoid(new VoxelGrid(), [0, -4, 0], [5, 6, 4.4], blueBody)
      ellipsoid(g, [0, -10.6, 0.3], [3.6, 4.4, 3.5], blueBody)
      ellipsoid(g, [0, -14.6, 2.6], [4.4, 1.9, 6], blueBody)
      ellipsoid(g, [0, -13.6, 3.6], [3.2, 1.1, 4], blueLight)
      for (const x of [-3, 0, 3]) {
        voxelLine(g, [x, -14.5, 7.4], [x, -15.1, 10.2], claw, 0.95)
        voxelLine(g, [x, -15.1, 10.2], [x, -15.4, 11.8], claw, 0.55)
      }
      return g
    }

    // asas brancas de membrana, borda inferior recortada em pontas
    const wing = (side: number) => {
      const g = new VoxelGrid()
      const span = 20
      for (let x = 0; x <= span; x++) {
        const t = x / span
        const top = Math.round(3 + 12.5 * t ** 1.25)
        const depth = 16 * Math.sin((0.1 + 0.9 * t) * Math.PI * 0.78) * (1 - 0.35 * t)
        const scallop = 3.4 * Math.abs(Math.sin(t * Math.PI * 3))
        const bottom = Math.round(top - depth + scallop)
        const z = -Math.round(x * 0.3)
        for (let y = bottom; y <= top; y++) {
          g.set(side * x, y, z, y <= bottom + 2 ? wingShade : wingWhite)
        }
        g.set(side * x, top, z + 1, wingRib)
        if (x % 5 === 0 && x > 0) {
          voxelLine(g, [0, 1, 1], [side * x, bottom + 1, z + 1], wingRib, 0.4)
        }
      }
      voxelLine(g, [0, 2, 0], [side * 8, 8, -1.4], wingWhite, 1.5)
      voxelLine(g, [side * 8, 8, -1.4], [side * 20, 15.5, -6], wingWhite, 0.95)
      ellipsoid(g, [0, 0, 0], [2.4, 2.8, 2.4], blueBody)
      return named(add(torso, [side * 5.5, 14.5, -4.2], g), 'white-dragon-wing')
    }

    // cauda longa e grossa, descendo e subindo na ponta, com espetos
    const tailGrid = new VoxelGrid()
    const tailPath: Array<[number, number, number, number, string]> = [
      // x, y, z, raio, cor — curvando para o lado, visível de costas
      [0, 0, -2, 3.4, blueBody], [0.6, -2.4, -8, 2.9, blueBody],
      [1.8, -4, -14, 2.3, blueBody], [3.6, -3.6, -20, 1.7, blueDark],
      [5.6, -1.2, -25, 1.15, blueDark],
    ]
    for (const [x, y, z, r, color] of tailPath) {
      ellipsoid(tailGrid, [x, y, z], [r, r, 3.4], color)
      voxelLine(tailGrid, [x, y + r - 0.4, z], [x, y + r + 1.7, z - 1.6], blueDeep, 0.65)
    }
    voxelLine(tailGrid, [5.6, -1.2, -25], [7.6, 1.4, -29.5], blueDark, 0.6)
    const tail = add(torso, [0, 1.5, -4.5], tailGrid)

    return {
      torso, head, jaw, tail,
      arms: [add(torso, [8.9, 13, 0.5], arm(1)), add(torso, [-8.9, 13, 0.5], arm(-1))],
      legs: [add(body, [5.6, 16.5, 0], leg()), add(body, [-5.6, 16.5, 0], leg())],
      wings: [wing(1), wing(-1)],
    }
  }, {
    voxelSize: size,
    propScale: 2,
    mouth: [0, 0.5, 11],
    chest: [0, 24, 10],
    grip: [0, 2, 12],
    special: (effects, { torso, head, arms, wings }, particles) => {
      // X-Laser: feixe de energia em forma de X saindo da placa do peito
      const grid = new VoxelGrid()
      for (let i = -6; i <= 6; i++) {
        grid.box(i, i, -1, i, i + 1, 2, i % 2 === 0 ? colors[0] : colors[1])
        grid.box(i, -i, -1, i, -i + 1, 2, i % 2 === 0 ? colors[1] : colors[2])
      }
      const beam = buildVoxelMesh(grid.toCells(), createEnergyMaterial(colors[2], 0.92), size)
      effects.add(beam)
      return (time, previous) => {
        const charge = THREE.MathUtils.smoothstep(time, 0.08, 0.65)
        const flight = THREE.MathUtils.smoothstep(time, 0.72, 1.67)
        const scale = charge * (1 - THREE.MathUtils.smoothstep(time, 1.65, 2.3))
        torso.rotation.x = -0.2 * scale
        head.rotation.x = -0.12 * scale
        arms[0].rotation.x = arms[1].rotation.x = -0.5 * scale
        arms[0].rotation.z = 0.3 * scale
        arms[1].rotation.z = -0.3 * scale
        if (wings) {
          wings[0].rotation.y = -0.3 * scale
          wings[1].rotation.y = 0.3 * scale
        }
        beam.position.set(0, 1.02, 0.36 + flight * 1.15)
        beam.rotation.z = flight * 0.28
        beam.scale.setScalar(Math.max(0.001, scale * (0.85 + flight * 0.3)))
        beam.visible = scale > 0.02
        if (beam.visible && Math.floor(previous / 0.14) < Math.floor(time / 0.14)) {
          particles.spawn(beam.position.x, beam.position.y, beam.position.z,
            0, 0.26, -0.42, colors[2], 0.39, 0.12)
        }
        if (previous <= 1.6 && time > 1.6) {
          particles.spawnEnergyParticles(beam.position.y, beam.position.z, 6, colors, true)
        }
        return scale
      }
    },
  })
}
// Paildramon desenhado em grade 2x mais fina (voxel 0,0415), fiel à
// referência composta oficial (arte do Reference Book + folhas de
// referência do anime frente/costas/cabeça + Crusader): capacete
// vermelho com chifre central em lâmina e visor preto, olhos laranja,
// mandíbula branca, gola e armadura verde-oliva segmentada com barriga
// branca, braços azuis com antebraços pretos enormes com espinhos e
// garras prateadas, coxas com armadura preta, pernas e pés azuis
// grandes, dois pares de asas (azuis em cima, brancas embaixo),
// canhões verdes nos quadris e cauda azul.
export function createPaildramonVoxelRig() {
  const size = 0.0415
  const colors = ['#F4FBFF', '#9D8CFF', '#5D59D3'] as const
  const blueBody = '#1E88D8'
  const blueDark = '#1468AC'
  const blueDeep = '#0E4E82'
  const blueLight = '#4FB0EC'
  const helmetRed = '#B03A2E'
  const helmetDark = '#7E241C'
  const helmetLight = '#D35445'
  const visor = '#1C2129'
  const armorGreen = '#4C6440'
  const armorDark = '#33472A'
  const armorLight = '#68855A'
  const shellBlack = '#23262E'
  const shellLight = '#3A3F4A'
  const bellyWhite = '#EDF2F5'
  const wingWhite = '#F2F5F7'
  const wingShade = '#C9D6E2'
  const eyeOrange = '#E67E22'
  const pupil = '#160608'
  const claw = '#D9DEE6'
  const clawShade = '#9AA7B8'
  const cannonGreen = '#3E5C3A'
  const cannonDark = '#26382A'
  const sides = [1, -1] as const
  let lowerWings: THREE.Group[] = []

  return createVoxelBipedRig((body, add) => {
    // tronco com armadura verde-oliva segmentada e barriga branca
    const torsoGrid = ellipsoid(new VoxelGrid(), [0, 1, 0], [6.6, 5, 5], armorGreen)
    ellipsoid(torsoGrid, [0, 8.5, 0], [8, 7.5, 5.8], armorGreen)
    for (const side of sides) {
      ellipsoid(torsoGrid, [side * 4, 12, 3], [4.2, 3.6, 3], armorGreen)
      // ombreiras verdes com espinhos prateados
      ellipsoid(torsoGrid, [side * 7.8, 13.8, 0.3], [3.2, 3.2, 3.6], armorDark)
      voxelLine(torsoGrid, [side * 8.6, 15.6, 1.6], [side * 9.6, 18.4, 1.2], claw, 0.7)
      voxelLine(torsoGrid, [side * 8.2, 15.8, -1.6], [side * 9, 18.2, -2.2], claw, 0.6)
    }
    ellipsoid(torsoGrid, [0, 5.5, 4], [2.7, 8, 2.8], bellyWhite)
    ellipsoid(torsoGrid, [0, 12, 4.2], [2.9, 3.6, 2.6], bellyWhite)
    // linhas de segmentação da armadura
    for (const y of [2.5, 6.5, 10.5]) {
      for (let x = -6; x <= 6; x++) {
        if (Math.abs(x) > 3) torsoGrid.set(x, y, 4.6 - Math.abs(x) * 0.28, armorDark)
      }
    }
    // gola verde alta ao redor do pescoço
    ellipsoid(torsoGrid, [0, 16.2, -0.6], [5.6, 2.6, 5], armorGreen)
    ellipsoid(torsoGrid, [0, 17.6, -1.4], [5, 2, 4.2], armorDark)
    const torso = add(body, [0, 16, 0], torsoGrid)

    // cabeça: capacete vermelho, visor preto, focinho e mandíbula brancos
    const headGrid = ellipsoid(new VoxelGrid(), [0, 4, -0.5], [6, 5.4, 5.8], helmetRed)
    ellipsoid(headGrid, [0, 7.4, 0.4], [5.4, 3.2, 4.8], helmetRed)
    ellipsoid(headGrid, [0, 1.8, 4.6], [4.2, 3, 4.6], helmetRed)
    ellipsoid(headGrid, [0, -0.6, 4], [3.9, 2.2, 4.4], bellyWhite)
    // visor preto em cúpula sobre os olhos
    ellipsoid(headGrid, [0, 6.8, 3.4], [4.6, 3.4, 3.4], visor)
    ellipsoid(headGrid, [0, 8.6, 1.8], [4, 2.4, 3.4], visor)
    for (const side of sides) {
      // bochecheiras vermelhas pontudas para os lados
      voxelLine(headGrid, [side * 4.6, 2.6, 1.4], [side * 9.4, 1.6, -0.6], helmetRed, 1.5)
      voxelLine(headGrid, [side * 6.4, 2.2, 0.8], [side * 9.4, 1.6, -0.6], helmetDark, 0.9)
      voxelLine(headGrid, [side * 4.4, 5.4, -1], [side * 8.4, 6.2, -3.4], helmetRed, 1.1)
      // olho laranja sob o visor
      for (const [dx, dy, dz] of [[0, 0, 0], [0.9, 0.2, -0.5], [-0.9, 0.2, 0.2], [0, 0.9, -0.3], [0, -0.9, 0.1]] as const) {
        headGrid.set(side * 3.4 + side * dx, 4.7 + dy, 5.7 + dz, eyeOrange)
      }
      headGrid.set(side * 3.4, 4.7, 5.9, pupil)
      headGrid.set(side * 3.1, 5.3, 5.8, bellyWhite)
      // presa branca
      voxelLine(headGrid, [side * 3.2, 0.4, 7.6], [side * 3.2, -1.8, 7.2], claw, 0.55)
    }
    // chifre central vermelho em lâmina, subindo e curvando para trás
    const hornPath: Array<[number, number, number, number, string]> = [
      [8.6, 3.6, 3, 2.2, helmetRed], [11.6, 2.8, 3, 1.8, helmetRed],
      [14.4, 1.8, 2.7, 1.4, helmetLight], [16.8, 0.6, 2.2, 1, helmetLight],
    ]
    for (const [y, z, ry, rz, color] of hornPath) {
      ellipsoid(headGrid, [0, y, z], [1.05, ry, rz], color)
    }
    voxelLine(headGrid, [0, 16.8, 0.6], [0, 19.4, -0.6], helmetLight, 0.45)
    const head = add(torso, [0, 17.6, 0.8], headGrid)

    const jawGrid = ellipsoid(new VoxelGrid(), [0, -0.8, 3.2], [3.7, 1.6, 4.4], bellyWhite)
    jawGrid.box(-1.5, 0.2, 2.2, 1.5, 0.2, 5, '#D96A7E')
    const jaw = add(head, [0, -1.4, 1.4], jawGrid)

    // braços azuis com antebraço preto enorme com espinhos e garras
    const arm = (side: number) => {
      const g = voxelLine(new VoxelGrid(), [0, 0, 0], [side * 2.4, -6.4, 0.6], blueBody, 2.8)
      ellipsoid(g, [side * 1.1, -3.2, 0.4], [3.1, 3.6, 3.1], blueBody)
      // casca preta do antebraço, larga em cima e afinando no punho
      ellipsoid(g, [side * 3.2, -10.4, 1], [4.4, 5.4, 4.4], shellBlack)
      ellipsoid(g, [side * 3.4, -15.4, 1.4], [3.4, 3, 3.4], shellBlack)
      ellipsoid(g, [side * 3.2, -8.2, 3.4], [3, 2.6, 2], shellLight)
      // espinhos prateados na casca
      voxelLine(g, [side * 6.4, -8, 0.6], [side * 8.6, -5.8, 0.2], claw, 0.7)
      voxelLine(g, [side * 6.2, -12.4, 1.8], [side * 8.4, -10.6, 2], claw, 0.6)
      voxelLine(g, [side * 4.8, -6.2, -2.4], [side * 6, -3.8, -3.6], claw, 0.6)
      // dedos com articulações vermelhas e garras prateadas longas
      for (const dx of [-2, 0, 2]) {
        g.set(side * 3.4 + dx, -18.2, 3.4, helmetRed)
        voxelLine(g, [side * 3.4 + dx, -18.4, 3.6], [side * 3.4 + dx, -21.6, 5], claw, 0.8)
        voxelLine(g, [side * 3.4 + dx, -21.6, 5], [side * 3.4 + dx, -23, 5.8], clawShade, 0.45)
      }
      return g
    }

    // pernas: coxa com armadura preta, canela e pé azuis grandes
    const leg = () => {
      const g = ellipsoid(new VoxelGrid(), [0, -3.6, 0], [5.2, 6.2, 4.8], shellBlack)
      ellipsoid(g, [0, -1.4, 3], [3.8, 3.4, 2.2], shellLight)
      ellipsoid(g, [0, -10.4, 0.3], [3.7, 4.6, 3.6], blueBody)
      ellipsoid(g, [0, -14.6, 2.6], [4.4, 1.9, 6], blueBody)
      ellipsoid(g, [0, -13.6, 3.6], [3.2, 1.1, 4], blueLight)
      for (const x of [-3, 0, 3]) {
        voxelLine(g, [x, -14.5, 7.4], [x, -15.1, 10.4], claw, 0.95)
        voxelLine(g, [x, -15.1, 10.4], [x, -15.4, 12], clawShade, 0.55)
      }
      return g
    }

    // canhões verdes nos quadris (Desperado Blaster), apontando p/ frente
    const cannon = (side: number) => {
      const g = new VoxelGrid()
      ellipsoid(g, [0, 0, -2], [2.8, 3, 3.4], cannonDark)
      voxelLine(g, [0, -0.6, 0], [side * 0.6, -2.6, 9], cannonGreen, 2.1)
      voxelLine(g, [side * 0.6, -2.6, 9], [side * 0.9, -3.6, 14.5], cannonGreen, 1.7)
      ellipsoid(g, [side * 1, -3.8, 15.4], [1.9, 1.9, 1.6], cannonDark)
      g.set(side * 1, -3.8, 17, visor)
      voxelLine(g, [0, 1.8, 2], [side * 0.5, -0.6, 10], armorLight, 0.7)
      return named(add(torso, [side * 7.8, 1.2, 0.6], g), 'desperado-blaster')
    }

    // asas superiores azuis de dragão, varrendo para cima
    const upperWing = (side: number) => {
      const g = new VoxelGrid()
      const span = 17
      for (let x = 0; x <= span; x++) {
        const t = x / span
        const top = Math.round(2 + 11 * t ** 1.2)
        const depth = 12 * Math.sin((0.12 + 0.88 * t) * Math.PI * 0.72) * (1 - 0.3 * t)
        const scallop = 2.6 * Math.abs(Math.sin(t * Math.PI * 2.5))
        const bottom = Math.round(top - depth + scallop)
        const z = -Math.round(x * 0.34)
        for (let y = bottom; y <= top; y++) {
          g.set(side * x, y, z, y <= bottom + 2 ? blueDark : blueBody)
        }
        g.set(side * x, top, z + 1, blueDeep)
      }
      voxelLine(g, [0, 1.6, 0], [side * 8, 7.4, -1.6], blueBody, 1.4)
      voxelLine(g, [side * 8, 7.4, -1.6], [side * 17, 13, -5.8], blueDark, 0.9)
      ellipsoid(g, [0, 0, 0], [2.4, 2.8, 2.4], armorDark)
      return named(add(torso, [side * 4.6, 14.8, -4], g), 'insect-wing')
    }

    // asas inferiores brancas de membrana, varrendo para baixo
    const lowerWing = (side: number) => {
      const g = new VoxelGrid()
      const span = 16
      for (let x = 0; x <= span; x++) {
        const t = x / span
        const top = Math.round(1 - 4.5 * t)
        const depth = 13 * Math.sin((0.1 + 0.9 * t) * Math.PI * 0.8) * (1 - 0.25 * t)
        const scallop = 3 * Math.abs(Math.sin(t * Math.PI * 3))
        const bottom = Math.round(top - depth + scallop)
        const z = -Math.round(x * 0.3)
        for (let y = bottom; y <= top; y++) {
          g.set(side * x, y, z, y <= bottom + 2 ? wingShade : wingWhite)
        }
        g.set(side * x, top, z + 1, wingShade)
      }
      voxelLine(g, [0, 0.6, 0], [side * 16, -3.6, -4.8], wingWhite, 0.9)
      ellipsoid(g, [0, 0, 0], [2.2, 2.6, 2.2], armorDark)
      return named(add(torso, [side * 4.8, 10.6, -4.4], g), 'insect-wing')
    }

    // cauda azul longa curvando para o lado
    const tailGrid = new VoxelGrid()
    const tailPath: Array<[number, number, number, number, string]> = [
      [0, 0, -2, 3.2, blueBody], [0.6, -2.2, -8, 2.7, blueBody],
      [1.8, -3.8, -14, 2.1, blueBody], [3.6, -3.4, -20, 1.55, blueDark],
      [5.6, -1, -25, 1.05, blueDark],
    ]
    for (const [x, y, z, r, color] of tailPath) {
      ellipsoid(tailGrid, [x, y, z], [r, r, 3.4], color)
    }
    voxelLine(tailGrid, [5.6, -1, -25], [7.6, 1.6, -29.5], blueDark, 0.6)
    const tail = add(torso, [0, 1.5, -4.5], tailGrid)

    cannon(1)
    cannon(-1)
    lowerWings = [lowerWing(1), lowerWing(-1)]
    return {
      torso, head, jaw, tail,
      arms: [add(torso, [8.6, 13, 0.5], arm(1)), add(torso, [-8.6, 13, 0.5], arm(-1))],
      legs: [add(body, [5.6, 16.5, 0], leg()), add(body, [-5.6, 16.5, 0], leg())],
      wings: [upperWing(1), upperWing(-1)],
    }
  }, {
    voxelSize: size,
    propScale: 2,
    mouth: [0, 0.5, 11],
    chest: [0, 24, 10],
    grip: [0, 2, 12],
    special: (effects, { torso, head, arms, wings }, particles) => {
      // Desperado Blaster: rajada de energia dos dois canhões dos quadris
      const shots = sides.map(() => {
        const grid = new VoxelGrid()
          .box(-1, -1, -2, 1, 1, 3, colors[1])
          .box(0, -1, 2, 0, 1, 5, colors[0])
          .box(0, 0, -4, 0, 0, -2, colors[2])
        const shot = buildVoxelMesh(grid.toCells(), createEnergyMaterial(colors[2], 0.92), size)
        effects.add(shot)
        return shot
      })
      return (time, previous) => {
        const charge = THREE.MathUtils.smoothstep(time, 0.08, 0.65)
        const recoil = THREE.MathUtils.smoothstep(time, 0.71, 1.04)
          * (1 - THREE.MathUtils.smoothstep(time, 1.04, 1.61))
        const hold = charge * (1 - THREE.MathUtils.smoothstep(time, 1.65, 2.38))
        torso.rotation.x = -0.18 * hold + 0.2 * recoil
        head.rotation.x = -0.12 * hold
        arms[0].rotation.x = arms[1].rotation.x = -0.45 * hold
        arms[0].rotation.z = 0.28 * hold
        arms[1].rotation.z = -0.28 * hold
        if (wings) {
          wings[0].rotation.y = -0.3 * hold
          wings[1].rotation.y = 0.3 * hold
          if (lowerWings[0]) lowerWings[0].rotation.y = -0.3 * hold
          if (lowerWings[1]) lowerWings[1].rotation.y = 0.3 * hold
        }
        let largest = 0
        for (const [index, shot] of shots.entries()) {
          const launch = 0.76 + index * 0.17
          const progress = THREE.MathUtils.smoothstep(time, launch, launch + 0.95)
          const scale = charge * (1 - THREE.MathUtils.smoothstep(time, launch + 0.69, launch + 1.18))
          shot.position.set((index === 0 ? 1 : -1) * 0.34, 0.55 + progress * 0.1, 0.72 + progress * 1.1)
          shot.scale.setScalar(Math.max(0.001, scale))
          shot.visible = scale > 0.02
          largest = Math.max(largest, scale)
          if (shot.visible && Math.floor(previous / 0.14) < Math.floor(time / 0.14)) {
            particles.spawn(shot.position.x, shot.position.y, shot.position.z,
              0, 0.26, -0.42, colors[2], 0.39, 0.12)
          }
          if (previous <= launch + 0.77 && time > launch + 0.77) {
            particles.spawnEnergyParticles(shot.position.y, shot.position.z, 6, colors, true)
          }
        }
        return largest
      }
    },
  })
}
export const createFlamedramonVoxelRig = () => createDragonRig(flamedramon)
// Magnamon desenhado em grade 2x mais fina (voxel 0,0415), fiel à
// referência composta oficial (arte do Reference Book + line art das
// costas do anime + modelos DSR/Cyber Sleuth + Crusader): corpo azul
// esguio com faixa branca estreita na barriga, armadura dourada de
// placas angulares, elmo em estrela com espinho central alto, dois
// espinhos laterais e pontas horizontais nas bochechas, olhos
// vermelhos, ombreiras triangulares enormes apontando para fora,
// saiote de placas douradas com placa frontal pontuda, antebraços
// dourados com mãos azuis grandes de garras prateadas, coxas azuis,
// grevas douradas enormes com espinho no joelho e pés dourados com
// dedos segmentados, cauda azul longa e pontuda.
export function createMagnamonVoxelRig() {
  const size = 0.0415
  const colors = ['#FFFFEB', '#FFD26C', '#F3973D'] as const
  const blueBody = '#1B7FC4'
  const blueDark = '#12619C'
  const blueDeep = '#0C4878'
  const blueLight = '#45A8E4'
  const goldArmor = '#EFC03C'
  const goldLight = '#F7D968'
  const goldPale = '#FCE89A'
  const goldDark = '#B8860F'
  const goldDeep = '#8A6208'
  const bellyWhite = '#F2F7FA'
  const eyeRed = '#C1272D'
  const eyeDeep = '#7E1220'
  const pupil = '#160608'
  const claw = '#D9DEE6'
  const clawShade = '#9AA7B8'
  const sides = [1, -1] as const

  return createVoxelBipedRig((body, add) => {
    // tronco azul esguio, peitoral dourado e faixa branca na barriga
    const torsoGrid = ellipsoid(new VoxelGrid(), [0, 1, 0], [5.8, 4.6, 4.4], blueBody)
    ellipsoid(torsoGrid, [0, 6.4, 0], [4.7, 5.2, 3.9], blueBody)
    ellipsoid(torsoGrid, [0, 12.2, 0], [6.6, 5.6, 4.7], goldArmor)
    ellipsoid(torsoGrid, [0, 13.4, 3.4], [4.9, 4.4, 2], goldLight)
    ellipsoid(torsoGrid, [0, 10.6, 4.4], [3.4, 2.6, 1.4], goldPale)
    // crista central do peitoral e linhas angulares da placa
    voxelLine(torsoGrid, [0, 16.4, 4.6], [0, 12.4, 5.6], goldDark, 0.65)
    for (const side of sides) {
      voxelLine(torsoGrid, [side * 5.8, 15.4, 3.4], [side * 1.2, 10.2, 5.4], goldDark, 0.55)
      voxelLine(torsoGrid, [side * 6.2, 11, 3.2], [side * 2.4, 8.6, 4.8], goldDeep, 0.5)
      // gola dourada subindo ao redor do pescoço
      ellipsoid(torsoGrid, [side * 3.8, 17, -0.6], [2.6, 2.8, 3.4], goldArmor)
    }
    ellipsoid(torsoGrid, [0, 17.4, -1.8], [4.6, 2.6, 3.2], goldArmor)
    // faixa branca estreita da barriga, do peito ao saiote
    ellipsoid(torsoGrid, [0, 5.8, 3.4], [1.9, 5.6, 1.7], bellyWhite)
    ellipsoid(torsoGrid, [0, 9.6, 4.2], [1.7, 2.2, 1.3], bellyWhite)
    // saiote: placa frontal pontuda com símbolo gravado
    for (let y = 3; y >= -5; y--) {
      const half = Math.max(0, Math.round(3.2 - (3 - y) * 0.42))
      torsoGrid.box(-half, y, 4.2, half, y, 5, y > 0 ? goldArmor : goldLight)
    }
    torsoGrid.set(0, 1.4, 5.6, goldDeep).set(0, 0.4, 5.6, goldDeep)
    torsoGrid.set(0, -0.8, 5.6, goldDeep)
    for (const side of sides) {
      // placas laterais do saiote, pontudas e abertas para fora
      for (let i = 0; i <= 5; i++) {
        const y = 2.6 - i * 1.15
        torsoGrid.box(side * (4.6 + i * 0.55), y, 1.8, side * (6.4 + i * 0.55), y + 1.6, 3.4,
          i % 2 === 0 ? goldArmor : goldDark)
      }
      voxelLine(torsoGrid, [side * 6.8, -2.6, 2.6], [side * 8.6, -5.4, 2.2], goldLight, 0.8)
      // placa traseira do saiote
      ellipsoid(torsoGrid, [side * 3.4, 0.4, -4], [3, 3.6, 1.6], goldArmor)
    }
    const torso = add(body, [0, 20, 0], torsoGrid)

    // ombreiras triangulares enormes (miracle-pauldron), ponta para fora
    const pauldron = (side: number) => {
      const g = new VoxelGrid()
      const span = 14
      for (let x = 0; x <= span; x++) {
        const t = x / span
        const top = Math.round(6.4 - 9.6 * t)
        const bottom = Math.round(-5.4 - 1.8 * t + 4.6 * t * t)
        const zBack = -Math.round(x * 0.16)
        for (let y = bottom; y <= top; y++) {
          const edge = y >= top - 1 || y <= bottom + 1
          g.box(side * x, y, zBack - 1, side * x, y, zBack + 1,
            edge ? goldDark : y > (top + bottom) / 2 ? goldLight : goldArmor)
        }
        g.set(side * x, top, zBack + 2, goldPale)
      }
      // segunda placa menor sobreposta na frente, perto da raiz
      for (let x = 0; x <= 9; x++) {
        const top = Math.round(3.6 - 3.4 * (x / 9))
        const bottom = Math.round(-3.8 + 2.8 * (x / 9))
        for (let y = bottom; y <= top; y++) {
          g.set(side * x, y, 2.6, y >= top - 1 ? goldPale : goldLight)
        }
      }
      // espinho curto no topo da raiz e sulco angular na placa
      voxelLine(g, [side * 1, 5.4, 0], [side * 2.6, 9, -0.6], goldLight, 0.9)
      ellipsoid(g, [0, 0, 0], [2.6, 4.6, 3], goldDark)
      return named(add(torso, [side * 6.2, 15.6, -0.6], g), 'miracle-pauldron')
    }
    pauldron(1)
    pauldron(-1)

    // cabeça: elmo dourado em estrela sobre a cabeça azul
    const headGrid = ellipsoid(new VoxelGrid(), [0, 3, -0.4], [4.7, 4.8, 4.5], blueBody)
    ellipsoid(headGrid, [0, 0.8, 3.2], [3.4, 2.8, 3.8], blueBody)
    // máscara dourada do focinho, pontuda, com queixo em ponta
    ellipsoid(headGrid, [0, 1.6, 4.2], [3.3, 2.6, 3.2], goldArmor)
    ellipsoid(headGrid, [0, 3.2, 4.6], [3, 1.8, 2.4], goldArmor)
    voxelLine(headGrid, [0, 0.6, 6.4], [0, -3.2, 5.2], goldArmor, 1)
    voxelLine(headGrid, [0, -2.4, 5.4], [0, -5, 4.6], goldLight, 0.55)
    // placa da testa e sobrancelha angular do elmo
    ellipsoid(headGrid, [0, 6.6, 2.2], [5, 3.2, 3.4], goldArmor)
    ellipsoid(headGrid, [0, 8.2, 0.6], [4.4, 2.6, 3.8], goldArmor)
    for (const side of sides) {
      voxelLine(headGrid, [side * 0.6, 6.8, 5], [side * 4.6, 5.8, 4.2], goldDark, 0.7)
      // ponta horizontal da bochecha, a marca do elmo em estrela
      voxelLine(headGrid, [side * 3.6, 5.2, 1.2], [side * 8.4, 5.6, -0.4], goldArmor, 1.2)
      voxelLine(headGrid, [side * 6, 5.5, 0.4], [side * 8.4, 5.6, -0.4], goldLight, 0.7)
      // espinho lateral alto, inclinado para fora
      voxelLine(headGrid, [side * 2.8, 7.6, 0.4], [side * 5.8, 12.4, -0.4], goldArmor, 1.15)
      voxelLine(headGrid, [side * 4.9, 10.8, -0.2], [side * 7, 15, -0.8], goldLight, 0.7)
      // orelha/espinho azul atrás do elmo
      voxelLine(headGrid, [side * 3.8, 4.6, -2.6], [side * 6.6, 7.8, -4.8], blueBody, 1.1)
      voxelLine(headGrid, [side * 5.6, 6.8, -4.2], [side * 7.6, 9.6, -5.6], blueDark, 0.7)
      // olho vermelho em amêndoa sob a sobrancelha, contido
      const cx = side * 2.7
      for (const [dx, dy] of [[-1, 0], [0, 0.7], [1, 0], [0, -0.7]] as const) {
        headGrid.set(cx + side * dx, 4.3 + dy, 5.4 - Math.abs(dx) * 0.5, eyeDeep)
      }
      headGrid.set(cx, 4.3, 5.8, eyeRed)
    }
    // espinho central altíssimo do elmo
    ellipsoid(headGrid, [0, 11, 0.2], [1.5, 5.4, 1.9], goldArmor)
    ellipsoid(headGrid, [0, 14.6, -0.2], [1.05, 3.4, 1.45], goldLight)
    voxelLine(headGrid, [0, 16.4, -0.4], [0, 19.6, -1], goldLight, 0.45)
    voxelLine(headGrid, [0, 8.6, 3.4], [0, 13.6, 1.4], goldDark, 0.55)
    const head = add(torso, [0, 18.6, 0.6], headGrid)

    const jawGrid = ellipsoid(new VoxelGrid(), [0, -0.6, 3], [3, 1.4, 3.8], blueDark)
    jawGrid.box(-1.2, 0.3, 2.4, 1.2, 0.3, 4.6, '#D96A7E')
    const jaw = add(head, [0, -1.8, 1.2], jawGrid)

    // braços azuis, antebraço dourado e mão azul grande com garras
    const arm = (side: number) => {
      const g = voxelLine(new VoxelGrid(), [0, 0, 0], [side * 2.2, -6.2, 0.6], blueBody, 2.7)
      ellipsoid(g, [side * 1.1, -3.2, 0.4], [3, 3.6, 3], blueBody)
      ellipsoid(g, [side * 1.6, -4.6, 2.2], [2.2, 2.6, 1.6], blueLight)
      // guarda dourada do antebraço, larga e angular
      ellipsoid(g, [side * 3.1, -10.8, 1], [4.2, 5.6, 4.2], goldArmor)
      ellipsoid(g, [side * 3.3, -9.2, 3.6], [3.2, 3.4, 1.8], goldLight)
      voxelLine(g, [side * 6.6, -7.4, 0.6], [side * 8.4, -4.6, 0.2], goldLight, 0.8)
      voxelLine(g, [side * 5.8, -13.6, 3.4], [side * 3.4, -8.6, 4.8], goldDeep, 0.5)
      // mão azul grande com dedos e unhas prateadas curtas nas pontas
      ellipsoid(g, [side * 3.5, -17, 2], [3.7, 3.4, 3.7], blueBody)
      ellipsoid(g, [side * 3.5, -15.8, 3.8], [2.8, 2, 2], blueLight)
      for (const dx of [-2.2, 0, 2.2]) {
        ellipsoid(g, [side * 3.5 + dx, -20, 3.2], [1.05, 2, 1.3], blueBody)
        voxelLine(g, [side * 3.5 + dx, -21.6, 3.9], [side * 3.5 + dx, -22.7, 4.5], claw, 0.5)
        voxelLine(g, [side * 3.5 + dx, -22.7, 4.5], [side * 3.5 + dx, -23.1, 4.8], clawShade, 0.3)
      }
      return g
    }

    // pernas: coxa azul, greva dourada enorme com espinho no joelho
    const leg = () => {
      const g = ellipsoid(new VoxelGrid(), [0, -4, 0], [3.9, 5.6, 3.9], blueBody)
      ellipsoid(g, [0, -2.4, 2.8], [2.8, 3.6, 1.8], blueLight)
      // greva: placa alta cobrindo a canela inteira
      ellipsoid(g, [0, -12, 0.4], [4.9, 6.9, 4.9], goldArmor)
      ellipsoid(g, [0, -11.4, 3.9], [3.4, 5.8, 1.9], goldLight)
      ellipsoid(g, [0, -8.6, 4.8], [2.4, 3, 1.4], goldPale)
      for (const side of sides) {
        voxelLine(g, [side * 4.2, -7, 2.6], [side * 4.6, -15.4, 2.2], goldDark, 0.55)
        voxelLine(g, [side * 3.4, -16.4, 3.6], [side * 4.8, -13.4, 2.8], goldDeep, 0.5)
      }
      // espinho do joelho subindo na frente da coxa
      voxelLine(g, [0, -6.8, 4.2], [0, -2.2, 5], goldArmor, 1.15)
      voxelLine(g, [0, -3.6, 4.9], [0, -0.4, 5.2], goldLight, 0.6)
      // pé dourado grande com dedos segmentados
      ellipsoid(g, [0, -16.9, 3.2], [4.5, 1.7, 6.8], goldArmor)
      ellipsoid(g, [0, -16.2, 4.6], [3.6, 1.1, 4.6], goldLight)
      for (const x of [-2.4, 0, 2.4]) {
        g.box(x - 0.9, -18.2, 8.2, x + 0.9, -16.4, 9.6, goldLight)
        g.set(x, -17.6, 9.9, goldDeep)
      }
      for (const x of [-1.2, 1.2]) {
        voxelLine(g, [x, -16, 6.4], [x, -17.4, 9.4], goldDeep, 0.45)
      }
      return g
    }

    // cauda azul longa e pontuda, curvando para o lado atrás
    const tailGrid = new VoxelGrid()
    const tailPath: Array<[number, number, number, number, string]> = [
      [0, 0, -2, 3.1, blueBody], [0.6, -2.4, -8, 2.6, blueBody],
      [1.8, -4.2, -14, 2, blueBody], [3.6, -4, -20, 1.45, blueDark],
      [5.6, -2, -25, 0.95, blueDark],
    ]
    for (const [x, y, z, r, color] of tailPath) {
      ellipsoid(tailGrid, [x, y, z], [r, r, 3.4], color)
    }
    voxelLine(tailGrid, [5.6, -2, -25], [7.8, 0.4, -29.5], blueDark, 0.55)
    const tail = add(torso, [0, 0.8, -4.5], tailGrid)

    return {
      torso, head, jaw, tail,
      arms: [add(torso, [7.6, 13.4, 0.6], arm(1)), add(torso, [-7.6, 13.4, 0.6], arm(-1))],
      legs: [add(body, [5.4, 18.5, 0], leg()), add(body, [-5.4, 18.5, 0], leg())],
    }
  }, {
    voxelSize: size,
    propScale: 2,
    mouth: [0, 0.5, 11],
    chest: [0, 24, 10],
    grip: [0, 2, 12],
    special: (effects, { torso, head, arms }, particles) => {
      // Magna Explosion: anel dourado de energia expandindo do peito
      const grid = new VoxelGrid()
      for (let x = -7; x <= 7; x++) {
        for (let y = -7; y <= 7; y++) {
          const distance = x * x + y * y
          if (distance >= 33 && distance <= 51) {
            grid.set(x, y, 0, distance > 42 ? colors[2] : colors[1])
          }
          if (distance >= 38 && distance <= 45) grid.set(x, y, 1, colors[0])
        }
      }
      const ring = buildVoxelMesh(grid.toCells(), createEnergyMaterial(colors[2], 0.92), size)
      effects.add(ring)
      const orb = buildEnergyOrbMesh(createEnergyMaterial(colors[1], 0.85), 0.089, {
        core: colors[0], mid: colors[1], tip: colors[2],
      })
      effects.add(orb)
      return (time, previous) => {
        const charge = THREE.MathUtils.smoothstep(time, 0.08, 0.65)
        const flight = THREE.MathUtils.smoothstep(time, 0.72, 1.67)
        const scale = charge * (1 - THREE.MathUtils.smoothstep(time, 1.65, 2.3))
        torso.rotation.x = -0.16 * scale
        head.rotation.x = -0.1 * scale
        arms[0].rotation.x = arms[1].rotation.x = -0.55 * scale
        arms[0].rotation.z = 0.42 * scale
        arms[1].rotation.z = -0.42 * scale
        ring.position.set(0, 1.06, 0.42 + flight * 1.05)
        ring.rotation.z = time * 1.1
        const widen = 0.55 + flight * 0.85
        ring.scale.set(Math.max(0.001, scale * widen), Math.max(0.001, scale * widen),
          Math.max(0.001, scale))
        ring.visible = scale > 0.02
        orb.position.set(0, 1.06, 0.42 + flight * 0.7)
        orb.rotation.y = time * 6
        orb.scale.setScalar(Math.max(0.001, charge * (1 - flight) * 1.1))
        orb.visible = orb.scale.x > 0.02
        if (ring.visible && Math.floor(previous / 0.14) < Math.floor(time / 0.14)) {
          particles.spawn(ring.position.x, ring.position.y, ring.position.z,
            0, 0.26, -0.42, colors[2], 0.39, 0.12)
        }
        if (previous <= 1.6 && time > 1.6) {
          particles.spawnEnergyParticles(ring.position.y, ring.position.z, 8, colors, true)
        }
        return scale
      }
    },
  })
}
