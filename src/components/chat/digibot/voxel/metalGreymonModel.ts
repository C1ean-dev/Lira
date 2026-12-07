import * as THREE from 'three'
import { VoxelGrid, buildVoxelMesh } from './voxelBuilder'
import { ellipsoid, named, voxelLine } from './voxelSculpt'
import { createVoxelBipedRig } from './voxelBipedRig'
import { createEnergyMaterial } from './voxelProps'

// MetalGreymon desenhado em grade 2x mais fina (voxel 0,0405) que o rig
// original, a partir de folha de referencia composta (arte oficial +
// modelos DSR/Encounters + perfil de artbook): capacete de metal com
// chifres bege de faixas azuis, cabelo vermelho espetado atras do
// capacete, olho azul, peito metalico com escotilha, braco esquerdo
// mecanico enorme (Trident Arm), asas roxas rasgadas e cauda laranja.
const size = 0.0405
const skin = '#F07D10'
const skinLight = '#FF9E2C'
const skinShade = '#C85A08'
const stripe = '#1E4FA3'
const metal = '#9AA7B4'
const metalLight = '#C7D2DC'
const highlight = '#E8F0F4'
const steel = '#5D6D7E'
const dark = '#2B3542'
const horn = '#C8A075'
const hornShade = '#A67F52'
const hair = '#D63A0E'
const hairDark = '#A82608'
const purple = '#5B2EA6'
const violet = '#7B4BC4'
const wingEdge = '#3D1E73'
const eyeBlue = '#1E7FD9'
const energy = '#FFAA29'

/** Chifre bege afiado ao longo de pontos, com faixas azuis opcionais. */
function taperedHorn(
  grid: VoxelGrid,
  points: ReadonlyArray<readonly [number, number, number]>,
  radius: number,
  banded = false
) {
  for (let i = 0; i < points.length - 1; i++) {
    const t = i / (points.length - 1)
    const r = Math.max(0.5, radius * (1 - t * 0.8))
    voxelLine(grid, points[i], points[i + 1], i === 0 ? hornShade : horn, r)
  }
  const tip = points[points.length - 1]
  grid.set(tip[0], tip[1], tip[2], horn)
  if (banded) {
    // faixas azuis pintadas sobre o chifre (vistas laterais da folha)
    for (const p of points.slice(1, -1)) {
      ellipsoid(grid, [p[0], p[1], p[2]], [radius * 0.82, radius * 0.82, radius * 0.82], stripe)
    }
  }
}

/** Garra branca/metalica longa e curvada para baixo/frente. */
function curvedClaw(
  grid: VoxelGrid,
  base: readonly [number, number, number],
  length: number,
  drop: number,
  color: string,
  radius = 1.5
) {
  const [x, y, z] = base
  voxelLine(grid, [x, y, z], [x, y - drop * 0.35, z + length * 0.62], color, radius)
  voxelLine(
    grid,
    [x, y - drop * 0.35, z + length * 0.62],
    [x, y - drop, z + length],
    color,
    radius * 0.6
  )
  grid.set(x, y - drop, z + length + 1, color)
}

function torsoGrid() {
  const grid = new VoxelGrid()
  // Tronco laranja musculoso, barriga arredondada (frente da folha:
  // barriga laranja, sem o creme do Greymon)
  ellipsoid(grid, [0, 10, -1], [9.5, 13, 8.5], skin)
  ellipsoid(grid, [0, 4, 3], [7.5, 7.5, 6], skinLight)
  ellipsoid(grid, [0, 17, -1], [9, 6.5, 8], skin)
  // Pescoco grosso laranja com listras azuis
  grid.box(-6, 20, -4, 6, 25, 4, skin)
  for (const side of [-1, 1]) {
    grid.box(side * 6, 21, -2, side * 6, 21, 3, stripe)
    grid.box(side * 6, 23, -2, side * 6, 23, 3, stripe)
  }
  // Peito metalico: placa larga chanfrada com escotilha central
  // (portas do Giga Destroyer) e costelas/cabos abaixo dela
  ellipsoid(grid, [0, 16, 3], [9, 6.5, 5.5], steel)
  grid.box(-8, 15, 6, 8, 20, 8, metal)
  grid.box(-7, 12, 7, 7, 21, 8, metal)
  grid.box(-5, 11, 7, 5, 12, 8, metal)
  grid.box(-6, 20, 8, 6, 21, 9, metalLight)
  grid.box(-7, 12, 9, 7, 12, 9, steel)
  grid.box(-7, 20, 9, 7, 20, 9, steel)
  // portas da escotilha: dois paineis com costura central escura
  for (const side of [-1, 1]) {
    grid.box(side * 1, 13, 9, side * 6, 19, 9, metalLight)
    grid.box(side * 1, 13, 9, side * 6, 13, 9, steel)
    grid.box(side * 2, 14, 10, side * 5, 14, 10, steel)
    grid.box(side * 8, 12, 4, side * 8, 19, 7, steel)
  }
  grid.box(0, 12, 9, 0, 20, 9, dark)
  grid.box(-2, 21, 8, 2, 22, 9, steel)
  // unidade abdominal escura com costelas metalicas laterais
  grid.box(-4, 7, 7, 4, 11, 9, dark)
  grid.box(-2, 8, 9, 2, 10, 10, steel)
  grid.set(0, 9, 10, '#D63A2E')
  for (const side of [-1, 1]) {
    for (const y of [8, 10]) {
      grid.box(side * 5, y, 6, side * 8, y, 7, steel)
    }
    // listras azuis finas nas laterais inferiores do tronco
    grid.box(side * 9, 4, -4, side * 9, 4, 3, stripe)
    grid.box(side * 9, 7, -5, side * 9, 7, 2, stripe)
  }
  // faixas nas costas
  for (const y of [5, 10, 15]) {
    grid.box(-6, y, -9, 6, y, -8, stripe)
  }
  // ombro direito organico; soquete metalico do braco esquerdo
  ellipsoid(grid, [-9, 19, 0], [3.5, 4.5, 4], skin)
  ellipsoid(grid, [9, 19, 0], [4, 4.5, 4.5], steel)
  grid.box(11, 16, -3, 12, 22, 3, dark)
  return grid
}

function headGrid() {
  const grid = new VoxelGrid()
  // Cabelo vermelho espetado atras do capacete (todas as vistas):
  // mechas pontudas saindo para tras, para baixo e para os lados
  const hairSpikes: Array<readonly [number, number, number, number, number, number]> = [
    [0, 13, -8, 0, 16, -15],
    [-4, 13, -8, -7, 15, -14],
    [4, 13, -8, 7, 15, -14],
    [-7, 11, -7, -12, 13, -13],
    [7, 11, -7, 12, 13, -13],
    [-8, 8, -6, -14, 7, -11],
    [8, 8, -6, 14, 7, -11],
    [-7, 5, -6, -12, 1, -10],
    [7, 5, -6, 12, 1, -10],
    [-4, 4, -7, -7, -3, -12],
    [4, 4, -7, 7, -3, -12],
    [0, 5, -8, 0, -4, -13],
  ]
  for (const [x0, y0, z0, x1, y1, z1] of hairSpikes) {
    voxelLine(grid, [x0, y0, z0], [x1, y1, z1], hair, 1.65)
    voxelLine(
      grid,
      [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2],
      [x1, y1, z1],
      hairDark,
      0.85
    )
  }
  // Cranio/capacete de metal: casca arredondada sobre a cabeca
  ellipsoid(grid, [0, 9, -2], [9, 7.5, 9.5], metal)
  ellipsoid(grid, [0, 12, -2], [7.5, 4.5, 8], metalLight)
  ellipsoid(grid, [0, 6, -3], [9.5, 4, 9], steel)
  // Focinho metalico comprido e afunilado
  grid.box(-7, 5, 5, 7, 11, 12, metal)
  grid.box(-6, 5, 13, 6, 10, 16, metal)
  grid.box(-4, 5, 17, 4, 9, 18, metalLight)
  grid.box(-5, 11, 5, 5, 12, 15, metalLight)
  grid.box(-3, 10, 15, 3, 11, 17, highlight)
  // costuras de painel do capacete
  grid.box(-7, 11, 8, 7, 11, 8, steel)
  for (const side of [-1, 1]) {
    grid.box(side * 9, 6, -4, side * 9, 13, -4, steel)
    grid.box(side * 8, 5, 6, side * 8, 5, 12, steel)
  }
  // Chifre do nariz: lamina bege alta e afiada sobre o focinho
  ellipsoid(grid, [0, 11, 14], [2.4, 2, 3], hornShade)
  taperedHorn(grid, [[0, 11, 14], [0, 17, 15], [0, 22, 14], [0, 25, 13]], 1.85)
  // Chifres laterais bege com faixas azuis: saem na horizontal e sobem
  for (const side of [-1, 1]) {
    ellipsoid(grid, [side * 9, 12, -3], [3, 3, 3.5], hornShade)
    taperedHorn(
      grid,
      [
        [side * 9, 12, -3],
        [side * 16, 13, -4],
        [side * 20, 17, -4],
        [side * 21, 23, -3],
      ],
      2.1,
      true
    )
  }
  // Olhos azuis grandes e vivos nas laterais, sob a aba do capacete
  for (const side of [-1, 1]) {
    const ex = side * 9
    grid.box(ex, 7, 2, ex, 11, 7, dark)
    grid.box(ex, 8, 3, ex, 11, 7, highlight)
    grid.box(ex, 8, 3, ex, 10, 6, eyeBlue)
    grid.box(ex, 8, 4, ex, 10, 5, '#0B3D91')
    grid.set(ex, 10, 6, highlight)
    grid.set(ex, 8, 3, highlight)
    grid.box(side * 8, 8, 7, side * 8, 10, 7, eyeBlue)
    ellipsoid(grid, [side * 8, 6, 2], [2, 3.5, 5], metal)
    // disco da dobradica da mandibula com centro vermelho
    ellipsoid(grid, [side * 9, 4, -1], [1.2, 3, 3], steel)
    grid.set(side * 10, 4, -1, '#D63A2E')
    grid.box(side * 9, 1, 0, side * 9, 3, 3, steel)
  }
  // Teto da boca escuro e dentes superiores triangulares
  grid.box(-5, 4, 3, 5, 4, 17, '#6E1A1A')
  for (const side of [-1, 1]) {
    for (const z of [8, 12, 16]) {
      grid.set(side * 6, 3, z, highlight)
      grid.set(side * 6, 2, z, highlight)
    }
    grid.set(side * 3, 3, 18, highlight)
    grid.set(side * 3, 2, 18, highlight)
  }
  return grid
}

function jawGrid() {
  const grid = new VoxelGrid()
  // Mandibula laranja forte com queixo largo
  grid.box(-7, -2, -2, 7, 2, 12, skinShade)
  grid.box(-6, -2, 13, 6, 1, 16, skin)
  grid.box(-4, -1, 17, 4, 1, 18, skinLight)
  grid.box(-3, -2, 16, 3, -2, 18, skinShade)
  for (const side of [-1, 1]) {
    grid.box(side * 7, 0, -1, side * 8, 3, 5, skin)
    // listras azuis na lateral da mandibula/pescoco
    grid.box(side * 8, 1, 6, side * 8, 1, 11, stripe)
    grid.box(side * 7, 0, 12, side * 7, 0, 16, stripe)
  }
  // Interior da boca e lingua
  grid.box(-5, 2, 1, 5, 2, 16, '#6E1A1A')
  grid.box(-3, 2, 5, 3, 2, 15, '#D94F5E')
  // Dentes inferiores subindo
  for (const side of [-1, 1]) {
    for (const z of [9, 13, 16]) {
      grid.set(side * 6, 3, z, highlight)
      grid.set(side * 3, 3, 17, highlight)
    }
  }
  return grid
}

function armGrid(side: number) {
  const grid = new VoxelGrid()
  if (side === 1) {
    // Trident Arm: braco esquerdo mecanico enorme — ombro cilindrico,
    // antebraco blindado e tres garras metalicas longas
    ellipsoid(grid, [1, 0, 0], [4.5, 4.5, 4.5], steel)
    ellipsoid(grid, [3, -6, 1], [4, 5.5, 4.2], metal)
    grid.box(0, -9, -3, 7, -4, 5, metal)
    grid.box(1, -10, -2, 6, -9, 4, steel)
    // carcaca do antebraco com paineis e rebites vermelhos
    ellipsoid(grid, [3.5, -13, 3], [5, 5.5, 5.5], metal)
    grid.box(-1, -16, 0, 8, -11, 8, metal)
    grid.box(0, -17, 1, 7, -16, 7, steel)
    grid.box(-1, -13, 8, 8, -12, 9, metalLight)
    grid.box(2, -11, 8, 5, -11, 9, dark)
    for (const y of [-6, -13]) grid.set(8, y, 4, '#984234')
    grid.set(8, -13, 7, '#D63A2E')
    // tres garras metalicas longas apontando para frente/baixo
    curvedClaw(grid, [-2, -15, 9], 10, 4.5, metal, 1.8)
    curvedClaw(grid, [3.5, -16, 10], 11.5, 5, metalLight, 1.9)
    curvedClaw(grid, [9, -15, 9], 10, 4.5, metal, 1.8)
    return grid
  }
  // Braco direito organico, esguio, com garras brancas
  ellipsoid(grid, [-1, 0, 0], [3.2, 3.8, 3.6], skin)
  ellipsoid(grid, [-3, -7, 1], [2.8, 6, 3.2], skin)
  ellipsoid(grid, [-3, -13, 3], [3.4, 3.4, 4], skinLight)
  grid.box(-6, -8, -1, -5, -8, 3, stripe)
  curvedClaw(grid, [-6.5, -14, 6], 4, 2.8, highlight, 1.45)
  curvedClaw(grid, [-3, -15, 7], 4.5, 3.2, highlight, 1.5)
  curvedClaw(grid, [0.5, -14, 6], 4, 2.8, highlight, 1.45)
  return grid
}

function legGrid(side: number) {
  const grid = new VoxelGrid()
  // Coxa grossa, canela e pe comprido
  ellipsoid(grid, [0, -4, 0], [5.6, 7, 5.8], skin)
  ellipsoid(grid, [0, -9.5, 1], [4.4, 4.2, 4.6], skinLight)
  // duas faixas azuis envolvendo a coxa (frente e lado da folha)
  for (const y of [-3, -7]) {
    grid.box(-5, y, 4, 5, y, 5, stripe)
    grid.box(side * 5, y, -3, side * 6, y, 4, stripe)
    grid.box(-5, y, -5, 5, y, -4, stripe)
  }
  grid.box(-5, -14, -2, 5, -12, 8, skin)
  grid.box(-5, -12, 1, 5, -12, 8, skinLight)
  // tres garras brancas grandes e separadas
  curvedClaw(grid, [-4.4, -12, 8], 4, 1, highlight, 1.4)
  curvedClaw(grid, [0, -12, 9], 4.5, 1, highlight, 1.45)
  curvedClaw(grid, [4.4, -12, 8], 4, 1, highlight, 1.4)
  return grid
}

function wingGrid(side: number) {
  const grid = new VoxelGrid()
  // Asa roxa rasgada: lobos pontudos em leque com furos na membrana
  // (vistas de costas/lado da folha), borda superior mais clara
  for (let x = 0; x <= 30; x++) {
    const t = x / 30
    const crest = Math.round(3 + 21 * Math.pow(t, 0.75))
    // borda inferior recortada: pontas alternadas com rasgos
    const scallop = Math.abs(Math.sin(t * Math.PI * 3.2)) * 6
    const bottom = Math.round(crest - 17 + scallop + t * 7)
    const z = -Math.floor(x / 4)
    grid.box(side * x, bottom, z, side * x, crest, z, purple)
    grid.box(side * x, crest - 1, z, side * x, crest, z, violet)
    grid.set(side * x, bottom, z, wingEdge)
    if (x > 0 && x % 3 === 0) {
      grid.box(side * x, bottom + 1, z + 1, side * x, crest - 2, z + 1, purple)
    }
  }
  // furos rasgados na membrana
  for (const [hx, hy, hr] of [[10, 9, 2.2], [17, 13, 2.6], [23, 10, 2], [15, 5, 1.8]] as const) {
    ellipsoid(grid, [side * hx, hy, -Math.floor(hx / 4)], [hr, hr * 0.7, 2.5], wingEdge)
    for (let dx = -2; dx <= 2; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        grid.clear(side * (hx + dx), hy + dy, -Math.floor(hx / 4))
        grid.clear(side * (hx + dx), hy + dy, -Math.floor(hx / 4) + 1)
      }
    }
  }
  // raiz da asa
  ellipsoid(grid, [0, 2, 0], [3, 5, 3], wingEdge)
  return grid
}

function tailGrid() {
  const grid = new VoxelGrid()
  // Cauda laranja grossa na base, longa e pontuda, curvando para cima
  // e para o lado para aparecer na vista 3/4; remendo metalico no topo
  const segments: Array<[number, number, number, number]> = [
    [0, 0, -2, 6],
    [0.5, 0, -8, 5.4],
    [1.5, 0.5, -13, 4.8],
    [3, 1, -18, 4.2],
    [5, 2, -22, 3.6],
    [7.5, 3.5, -25, 3],
    [10, 5.5, -27, 2.4],
    [12, 8, -28, 1.8],
    [13.5, 11, -28.5, 1.3],
    [14.5, 14, -28.5, 0.9],
  ]
  for (const [x, y, z, r] of segments) {
    ellipsoid(grid, [x, y, z], [r, r * 0.92, r + 2.2], skin)
  }
  // listra azul perto da base e remendo de metal no dorso
  ellipsoid(grid, [1.5, 0.5, -13], [4.9, 4.5, 1.6], stripe)
  grid.box(2, 5, -20, 6, 6, -16, steel)
  grid.set(4, 7, -18, metalLight)
  ellipsoid(grid, [0, -4, -6], [4.5, 2.8, 6], skinShade)
  return grid
}

export function createMetalGreymonVoxelRig() {
  return createVoxelBipedRig((body, add) => {
    const torso = add(body, [0, 15, 0], torsoGrid())
    const head = add(torso, [0, 23, 1.2], headGrid())
    const jaw = add(head, [0, 0.8, 2.8], jawGrid())
    const tail = add(torso, [0, 4, -7.4], tailGrid())
    return {
      torso, head, jaw, tail,
      arms: [named(add(torso, [8.8, 16.4, 1], armGrid(1)), 'trident-arm'), add(torso, [-8.8, 16.4, 1], armGrid(-1))],
      legs: [add(body, [6.2, 14.5, 0], legGrid(1)), add(body, [-6.2, 14.5, 0], legGrid(-1))],
      wings: [add(torso, [6.8, 18, -7.8], wingGrid(1)), add(torso, [-6.8, 18, -7.8], wingGrid(-1))],
    }
  }, {
    voxelSize: size,
    mouth: [0, 0, 21.6],
    chest: [0, 28, 25],
    grip: [0, 8, 20.2],
    special: (parent, { torso, head, wings }, particles) => {
      const material = createEnergyMaterial('#A73E0A')
      const missiles = [-1, 1].map((side) => {
        const grid = new VoxelGrid()
          .box(-1, -1, -2, 1, 1, 1, metal)
          .box(-1, -1, 0, 1, 1, 0, '#8E3727')
          .box(0, -1, 2, 0, 1, 2, highlight)
          .set(0, 0, 3, '#FFF0AC')
          .set(0, 0, -3, energy)
          .set(0, 0, -4, '#ED5F23')
        const missile = buildVoxelMesh(grid.toCells(), material, size * 1.48)
        missile.rotation.y = side * 0.1
        parent.add(missile)
        return missile
      })
      const muzzle = new THREE.Vector3()
      return (time, previous) => {
        const charge = THREE.MathUtils.smoothstep(time, 0, 0.61)
        const recoil = Math.sin(Math.PI * THREE.MathUtils.smoothstep(time, 0.66, 1.3))
        const brace = charge * (1 - THREE.MathUtils.smoothstep(time, 1.6, 2.5))
        torso.rotation.x = -0.15 * brace - 0.11 * recoil
        head.rotation.x = 0.14 * brace
        if (wings) {
          wings[0].rotation.y = -0.27 * brace
          wings[1].rotation.y = 0.27 * brace
        }
        let scale = 0
        for (const [index, missile] of missiles.entries()) {
          const side = index === 0 ? -1 : 1
          const launch = 0.68 + index * 0.17
          const flight = THREE.MathUtils.clamp((time - launch) / 0.85, 0, 1)
          const strength = charge * (1 - THREE.MathUtils.smoothstep(flight, 0.68, 1))
          torso.localToWorld(muzzle.set(side * 4.6 * size, 12.4 * size, 13.6 * size))
          missile.position.copy(parent.worldToLocal(muzzle))
          missile.position.x += side * flight * 0.26
          missile.position.z += flight * 1.64
          missile.scale.setScalar(strength)
          missile.visible = strength > 0.02
          scale = Math.max(scale, strength)
          if (flight > 0 && flight < 1 && Math.floor(previous / 0.09) < Math.floor(time / 0.09)) {
            particles.spawn(missile.position.x, missile.position.y, missile.position.z - 0.22,
              side * 0.14, 0.15, -0.7, energy, 0.34, 0.15, 0.7)
          }
        }
        return scale
      }
    },
  })
}
