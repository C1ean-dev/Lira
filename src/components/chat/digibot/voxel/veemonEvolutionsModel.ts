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

const exVeemon: DragonDesign = {
  size: 0.083, skin: cobalt, belly: pale, plate: blue, rim: pale, shadow: '#2C467B', accent: gold,
  style: 'dragon', colors: ['#F0FFFF', '#64D5FB', '#386BD7'],
}
const paildramon: DragonDesign = {
  size: 0.079, skin: '#335C91', belly: '#536B9B', plate: '#295C55', rim: '#63A592', shadow: dark, accent: '#FF735F',
  style: 'cannons', colors: ['#F7FBFF', '#AA9AFB', '#5D59D3'],
}
const flamedramon: DragonDesign = {
  size: 0.086, skin: '#2C539D', belly: '#427AC4', plate: '#233D6F', rim: scarlet, shadow: '#222942', accent: gold,
  style: 'fire', colors: ['#FFF3AF', '#F59A3C', '#D74628'],
}
const magnamon: DragonDesign = {
  size: 0.086, skin: '#2754A4', belly: '#447CC3', plate: gold, rim: '#FDE184', shadow: bronze, accent: aqua,
  style: 'gold', colors: ['#FFFFEB', '#FFD26C', '#F3973D'],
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
      const cx = side * 3.7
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

export const createExVeemonVoxelRig = () => createDragonRig(exVeemon)
export const createPaildramonVoxelRig = () => createDragonRig(paildramon)
export const createFlamedramonVoxelRig = () => createDragonRig(flamedramon)
export const createMagnamonVoxelRig = () => createDragonRig(magnamon)
