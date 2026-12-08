import * as THREE from 'three'
import { createVoxelBipedRig, type VoxelBipedParts } from './voxelBipedRig'
import { buildVoxelMesh, VoxelGrid } from './voxelBuilder'
import { buildEnergyOrbMesh, createEnergyMaterial, type VoxelParticlePool } from './voxelProps'
import { ellipsoid, named, voxelLine } from './voxelSculpt'

type Special = (
  effects: THREE.Group, parts: VoxelBipedParts, particles: VoxelParticlePool
) => (time: number, previous: number) => number

function animateBlessing(
  { arms, torso, wings }: VoxelBipedParts,
  strength: number,
  release: number,
  height: number
) {
  torso.rotation.x = -0.14 * strength + 0.17 * release
  arms[0].rotation.x = -0.62 * strength
  arms[1].rotation.x = -height * strength + 0.38 * release
  arms[0].rotation.z = 0.28 * strength
  arms[1].rotation.z = -0.22 * strength
  if (wings) {
    wings[0].rotation.y = -0.32 * strength
    wings[1].rotation.y = 0.32 * strength
  }
}

// Angemon redesenhado em grade 2x mais fina (voxel 0,0415), a partir
// de referencia composta (arte oficial + modelos DSR e Encounters):
// roupa branca justa com rebites escuros no peito, capacete prateado
// cobrindo os olhos com costura em cruz e discos laterais, cabelo
// loiro longo nas costas, ombreira dourada e fitas azuis no braco
// esquerdo, Holy Ring dourado no pulso direito segurando o cajado
// dourado, cinto marrom com medalhao, tanga azul longa, emblema
// dourado e greva marrom na perna esquerda, fitas na perna direita
// e seis asas de penas brancas (tres pares).
const angemonSize = 0.0415
const clothWhite = '#F7F9FC'
const clothLight = '#FFFFFF'
const clothShadow = '#C4D3E2'
const helmetSilver = '#A9BED2'
const helmetLight = '#E8F0F7'
const helmetDark = '#5E748C'
const holyGold = '#F2B705'
const holyGoldLight = '#FFD94D'
const holyGoldDark = '#B97E06'
const ribbonBlue = '#2B50C8'
const ribbonBlueDark = '#1B3380'
const ribbonBlueLight = '#5B7FE0'
const angemonSkin = '#F2C49B'
const angemonSkinShadow = '#D99E72'
const blondHair = '#F0B93E'
const blondHairDark = '#C98A1B'
const leatherBrown = '#5A3A26'
const leatherDark = '#3E281A'
const featherWhite = '#F2F6FB'
const featherShadow = '#C9D9E8'
const featherTip = '#A8C2D8'

function angemonTorsoGrid() {
  const grid = new VoxelGrid()
  // Pelve e cinto marrom com medalhao dourado
  ellipsoid(grid, [0, 1, 0], [6.5, 4, 4.5], clothWhite)
  ellipsoid(grid, [0, 6, 0], [6.9, 2.1, 4.9], leatherBrown)
  ellipsoid(grid, [0, 6, 4.4], [2.3, 2.3, 1.1], holyGold)
  ellipsoid(grid, [0, 6, 5.2], [1.2, 1.2, 0.7], holyGoldLight)
  // Abdomen e peitoral musculosos da roupa branca
  ellipsoid(grid, [0, 11, 0], [5.6, 5, 4.1], clothWhite)
  ellipsoid(grid, [0, 18, 0], [7.5, 5.6, 5], clothWhite)
  for (const side of [-1, 1]) {
    ellipsoid(grid, [side * 3.6, 19, 3], [3.6, 3.3, 2.7], clothLight)
    ellipsoid(grid, [side * 7.6, 14, 0], [2.2, 4.5, 4], clothShadow)
  }
  for (const y of [9.2, 12.4]) grid.box(-4.4, y, 3.6, 4.4, y, 4.4, clothShadow)
  grid.box(0, 13.5, 4.8, 0, 21, 5.4, clothShadow)
  // Rebites escuros em diagonal no peito/abdomen (referencia)
  for (const [x, y, z] of [[-4, 20.6, 5.4], [4, 20.6, 5.4], [2.4, 15.6, 5.2], [-0.6, 12.9, 4.7]] as const) {
    ellipsoid(grid, [x, y, z], [1.15, 1.15, 0.8], leatherDark)
  }
  // Gola alta branca do pescoco
  grid.box(-2.6, 22, -2.6, 2.6, 26, 2.6, clothWhite)
  grid.box(-3.1, 22, -3.1, 3.1, 23.2, 3.1, clothShadow)
  // Tanga azul longa na frente, afunilando ate a ponta
  for (let y = 5; y >= -9; y--) {
    const half = 2.9 - Math.max(0, -y - 5) * 0.2
    grid.box(-half, y, 4.3, half, y, 5.1, ribbonBlue)
    grid.box(-half, y, 5.1, -half + 0.7, y, 5.5, ribbonBlueDark)
    grid.box(half - 0.7, y, 5.1, half, y, 5.5, ribbonBlueDark)
    grid.box(-0.6, y, 5.1, 0.6, y, 5.5, ribbonBlueLight)
  }
  grid.box(-1.5, -10, 4.3, 1.5, -10, 5.1, ribbonBlue)
  grid.box(-0.7, -11.6, 4.3, 0.7, -10.6, 5.1, ribbonBlueDark)
  for (const fx of [-1.7, 1.7]) grid.box(fx - 0.35, -9, 5.1, fx + 0.35, 5, 5.45, ribbonBlueDark)
  // Painel traseiro curto da tanga
  grid.box(-3, -4, -5.2, 3, 5, -4.4, ribbonBlue)
  return grid
}

function angemonHeadGrid() {
  const grid = new VoxelGrid()
  // Cabelo loiro longo nas costas, ate a cintura, com pontas
  grid.box(-4.2, -18, -6.4, 4.2, 4, -3.9, blondHair)
  grid.box(-4.2, -18, -6.4, -3.4, 4, -3.9, blondHairDark)
  grid.box(3.4, -18, -6.4, 4.2, 4, -3.9, blondHairDark)
  for (const hx of [-2.1, 0, 2.1]) grid.box(hx - 0.4, -17, -6.9, hx + 0.4, 3, -6.4, blondHairDark)
  for (let y = -13; y >= -18; y--) {
    const cut = Math.round((-y - 12) * 0.55)
    for (let x = -4; x <= 4; x++) {
      if (Math.abs(x) > 4 - cut) for (let z = -7; z <= -3; z++) grid.clear(x, y, z)
    }
  }
  for (const x of [-2.6, 0, 2.6]) {
    voxelLine(grid, [x, -17, -5.2], [x * 0.8, -25, -5], blondHair, 1.25)
  }
  // Mechas laterais descendo ao lado do rosto/ombros
  for (const side of [-1, 1]) {
    grid.box(side * 4.3, -11, -1.6, side * 5.7, 2.5, 2.2, blondHair)
    voxelLine(grid, [side * 5, -10, 0.4], [side * 5.4, -15, 0.8], blondHairDark, 1)
  }
  // Rosto: pele abaixo da mascara, nariz e boca discretos
  ellipsoid(grid, [0, -0.4, 1.1], [4.3, 3.6, 3.7], angemonSkin)
  ellipsoid(grid, [0, -3, 1.6], [3, 2.2, 3], angemonSkin)
  ellipsoid(grid, [0, -0.9, 4.5], [0.65, 1.05, 0.7], angemonSkinShadow)
  grid.box(-1.1, -3, 4.4, 1.1, -3, 4.8, '#B45A4A')
  // Capacete prateado: cupula, mascara cobrindo os olhos e crista
  ellipsoid(grid, [0, 5.2, -0.5], [5.3, 4.7, 5.3], helmetSilver)
  ellipsoid(grid, [0, 7.6, -0.5], [4.2, 2.6, 4.4], helmetLight)
  grid.box(-4.5, 1.9, 3.1, 4.5, 5.5, 4.8, helmetSilver)
  for (const side of [-1, 1]) {
    grid.box(side * 4.5, 2.4, 0.6, side * 5.2, 5.2, 3.4, helmetSilver)
    // Discos laterais do capacete com centro dourado
    ellipsoid(grid, [side * 5.1, 3.8, 0], [1.1, 2.1, 2.1], helmetLight)
    ellipsoid(grid, [side * 5.9, 3.8, 0], [0.6, 1, 1], holyGold)
  }
  // Costura em cruz da mascara e linha do visor sobre os olhos
  grid.box(-3.6, 3.3, 4.8, 3.6, 3.9, 5.2, helmetDark)
  grid.box(-0.55, 1.9, 4.8, 0.55, 5.5, 5.2, helmetDark)
  grid.box(-0.55, 5.5, 4.2, 0.55, 8.6, 4.9, helmetDark)
  for (const y of [4.6, 6.6]) grid.set(0, y, 5.3, holyGoldLight)
  // Crista central da frente para tras no topo
  grid.box(-0.7, 8.6, -3.6, 0.7, 9.8, 3.4, helmetLight)
  grid.box(-0.7, 9.8, -1.6, 0.7, 10.6, 1.8, helmetLight)
  return grid
}

function angemonArmGrid(side: number, staffArm: boolean) {
  const grid = new VoxelGrid()
  // Braco musculoso da roupa branca e mao com dedos
  ellipsoid(grid, [0, -4.5, 0], [3.1, 6, 3.1], clothWhite)
  ellipsoid(grid, [side * 1.2, -2, 0], [2.6, 3.4, 2.8], clothLight)
  ellipsoid(grid, [0, -12.5, 0.3], [2.7, 5.6, 2.7], clothWhite)
  ellipsoid(grid, [0, -19.3, 0.6], [2.5, 3.2, 2.7], clothWhite)
  for (const x of [-1.6, 0, 1.6]) {
    voxelLine(grid, [x, -21.4, 1.8], [x, -24, 2.2], clothWhite, 0.72)
  }
  voxelLine(grid, [-side * 2.2, -19.5, 1.6], [-side * 3.1, -22, 2.4], clothWhite, 0.72)
  if (staffArm) {
    // Holy Ring: bracelete dourado largo no pulso
    ellipsoid(grid, [0, -16.2, 0.3], [3.5, 1.9, 3.5], holyGold)
    ellipsoid(grid, [0, -16.2, 0.3], [3.7, 0.8, 3.7], holyGoldLight)
    for (let i = 0; i < 8; i++) {
      const angle = i * Math.PI / 4
      grid.set(Math.cos(angle) * 3.6, -16.2, 0.3 + Math.sin(angle) * 3.6, holyGoldDark)
    }
    // Cajado dourado longo na mao, com empunhaduras marrons
    voxelLine(grid, [-1.6, -31, 1.4], [-1.6, 8.5, 1.4], holyGold, 1.0)
    voxelLine(grid, [-1.6, -30, 1.4], [-1.6, -25, 1.4], leatherBrown, 1.18)
    voxelLine(grid, [-1.6, 3.5, 1.4], [-1.6, 8, 1.4], leatherBrown, 1.18)
    ellipsoid(grid, [-1.6, 10.4, 1.4], [2.1, 2.6, 2.1], holyGoldLight)
    ellipsoid(grid, [-1.6, -32.2, 1.4], [1.55, 1.9, 1.55], holyGold)
  } else {
    // Ombreira dourada com franja de espinhos
    ellipsoid(grid, [side * 1.8, 1.6, 0], [4, 2.9, 4.3], holyGold)
    ellipsoid(grid, [side * 1.8, 3.4, 0], [3.3, 1.6, 3.6], holyGoldLight)
    for (let i = 0; i < 9; i++) {
      const angle = -Math.PI / 2 + i * Math.PI / 8
      const x = side * 1.8 + Math.cos(angle) * 3.8
      const z = Math.sin(angle) * 4.1
      voxelLine(grid, [x, -0.6, z], [x, -3, z], holyGoldDark, 0.62)
    }
    for (let i = 0; i < 7; i++) {
      const angle = i * Math.PI / 3.5
      grid.set(side * 1.8 + Math.cos(angle) * 3.9, 2, Math.sin(angle) * 4.2, holyGoldDark)
    }
    // Fitas azuis enroladas no braco, com pontas fluindo
    for (const y of [-3.6, -7.6, -11.6, -15.2]) {
      ellipsoid(grid, [side * 0.35, y, 0.2], [3.45, 0.85, 3.45], ribbonBlue)
      ellipsoid(grid, [side * 0.35, y + 0.9, 0.2], [3.5, 0.45, 3.5], ribbonBlueLight)
    }
    voxelLine(grid, [side * 3.2, -15, -0.6], [side * 7.5, -21.5, -2.4], ribbonBlue, 0.78)
    voxelLine(grid, [side * 3, -14, 1.6], [side * 6.4, -19, 0.6], ribbonBlueDark, 0.66)
  }
  return grid
}

function angemonLegGrid(side: number, emblemLeg: boolean) {
  const grid = new VoxelGrid()
  // Coxa, joelho e canela da roupa branca
  ellipsoid(grid, [0, -1, 0], [4, 3.6, 4.1], clothWhite)
  ellipsoid(grid, [0, -6.5, 0], [3.7, 7, 3.9], clothWhite)
  ellipsoid(grid, [0, -12.6, 1.1], [3.1, 2.9, 3.1], clothLight)
  ellipsoid(grid, [0, -15.6, 0], [3, 3.4, 3.2], clothWhite)
  // Bota branca com sola sombreada e enfeite dourado
  grid.box(-3.1, -19, -2.6, 3.1, -16.9, 5.6, clothWhite)
  grid.box(-2.5, -19, 5.6, 2.5, -17.7, 7.2, clothWhite)
  grid.box(-3.1, -19, -2.6, 3.1, -19, 7.2, clothShadow)
  grid.box(-2.6, -16.9, 4.6, 2.6, -16.3, 5.8, holyGold)
  ellipsoid(grid, [0, -16.6, 5.6], [1.7, 1.1, 1.6], holyGoldLight)
  if (emblemLeg) {
    // Emblema dourado de asa na coxa e greva marrom na canela
    ellipsoid(grid, [0, -8.2, 3.5], [2.3, 3, 1.1], holyGold)
    voxelLine(grid, [-1.8, -6.2, 4.2], [2.4, -9.6, 4.2], holyGoldLight, 0.8)
    ellipsoid(grid, [0, -15.7, 0.5], [3.45, 3.7, 3.55], leatherBrown)
    for (const y of [-13.4, -15.7, -18]) {
      ellipsoid(grid, [0, y, 0.5], [3.55, 0.55, 3.65], leatherDark)
    }
    for (const x of [-1.8, 0, 1.8]) grid.set(x, -15.7, 4.1, holyGoldLight)
  } else {
    // Fitas azuis enroladas na perna, com ponta fluindo atras
    for (const y of [-9.4, -13.2, -16.8]) {
      ellipsoid(grid, [side * 0.3, y, 0.2], [3.9, 1.15, 4.1], ribbonBlue)
      ellipsoid(grid, [side * 0.3, y + 0.9, 0.2], [3.8, 0.45, 4], ribbonBlueLight)
    }
    voxelLine(grid, [side * 3.4, -16.8, -1.4], [side * 8, -18.4, -5], ribbonBlue, 0.78)
  }
  return grid
}

function angemonWingGrid(side: number, row: number) {
  const grid = new VoxelGrid()
  const shapes = [
    { reach: 26, rise: 20, droop: 0, chord: 13 },
    { reach: 29, rise: 5, droop: 3, chord: 14 },
    { reach: 25, rise: -3, droop: 13, chord: 12 },
  ] as const
  const { reach, rise, droop, chord: chordMax } = shapes[row]
  for (let x = 0; x <= reach; x++) {
    const t = x / reach
    const top = Math.round(rise * t ** 0.85 - droop * t ** 1.6 + Math.sin(t * Math.PI) * 2)
    const chord = Math.max(1, Math.round(chordMax * Math.sin(Math.PI * (0.1 + 0.78 * t)) ** 0.85))
    let bottom = top - chord
    // Recortes entre as penas primarias na borda de fuga
    if (t > 0.5 && x % 5 === 2) bottom += 2
    if (t > 0.78 && x % 5 === 0) bottom += 1
    const z = -Math.round(6.5 * t * t) - row * 2
    for (let y = bottom; y <= top; y++) {
      const frac = (y - bottom) / Math.max(1, top - bottom)
      const color = y === top ? clothLight
        : frac < 0.28 ? (t > 0.78 ? featherTip : featherShadow)
        : frac < 0.42 ? featherShadow
        : featherWhite
      grid.set(side * x, y, z, color)
      if (x < reach * 0.72 && frac > 0.35) grid.set(side * x, y, z - 1, featherShadow)
    }
    // Nervuras das penas de cobertura na face frontal
    if (x % 3 === 0 && x > 2) {
      voxelLine(grid, [side * x, top - 1, z + 1], [side * (x - 2), bottom + 2, z + 1], featherShadow)
    }
  }
  return grid
}

export function createAngemonVoxelRig() {
  return createVoxelBipedRig((body, add) => {
    const torso = add(body, [0, 19.5, 0], angemonTorsoGrid())
    const head = add(torso, [0, 24.5, 0], angemonHeadGrid())
    const jaw = add(head, [0, -3.4, 1.7], new VoxelGrid()
      .box(-2.4, -1.3, -0.6, 2.4, 0.3, 2.2, angemonSkin))
    const fan = (side: number) => {
      const anchor = new THREE.Group()
      anchor.position.set(side * 2.5, 19, -4.5).multiplyScalar(angemonSize)
      torso.add(anchor)
      for (let row = 0; row < 3; row++) {
        named(add(anchor, [0, [1.5, 0, -4.5][row], -row * 1.5], angemonWingGrid(side, row)), 'holy-feather-wing')
      }
      return anchor
    }
    return {
      torso, head, jaw,
      arms: [
        add(torso, [-9.8, 20, 0], angemonArmGrid(-1, true)),
        add(torso, [9.8, 20, 0], angemonArmGrid(1, false)),
      ],
      legs: [
        add(body, [4.4, 19.5, 0], angemonLegGrid(1, true)),
        add(body, [-4.4, 19.5, 0], angemonLegGrid(-1, false)),
      ],
      wings: [fan(1), fan(-1)],
    }
  }, {
    voxelSize: angemonSize,
    mouth: [0, -2.2, 6.5],
    chest: [0, 38, 9],
    grip: [0, 3, 11],
    special: (effects, parts, particles) => {
      const colors = ['#FFF9DF', '#F7CA5D', '#E38235'] as const
      const light = buildEnergyOrbMesh(createEnergyMaterial(colors[2]), 0.087, {
        core: colors[0], mid: colors[1], tip: colors[2],
      })
      effects.add(light)
      const origin = new THREE.Vector3()
      return (time, previous) => {
        const charge = THREE.MathUtils.smoothstep(time, 0.08, 0.69)
        const flight = THREE.MathUtils.smoothstep(time, 0.81, 1.84)
        const scale = charge * (1 - THREE.MathUtils.smoothstep(time, 1.54, 1.91))
        animateBlessing(parts, scale, flight * scale, 1.8)
        parts.arms[1].localToWorld(origin.set(0, -0.82, 0.1))
        light.position.copy(effects.worldToLocal(origin))
        light.position.z += 0.14 + 1.34 * flight
        light.rotation.set(time * 8, time * 12, time * 5)
        light.scale.set(scale, scale, scale * (1 + flight))
        light.visible = scale > 0.02
        if (light.visible && Math.floor(previous / 0.12) < Math.floor(time / 0.12)) {
          particles.spawnEnergyParticles(light.position.y, light.position.z, 3, colors)
        }
        if (previous <= 1.82 && time > 1.82) {
          particles.spawnEnergyParticles(light.position.y, light.position.z, 8, colors, true)
        }
        return scale
      }
    },
  })
}

// MagnaAngemon redesenhado em grade 2x mais fina (voxel 0,0415), a
// partir de referencia composta (arte oficial + modelos DSR e
// Encounters): mitra roxa alta e pontuda com crista prateada, faixas
// douradas com runas cruzadas no peito e fitas longas fluindo da
// cintura, cinto preto com fivela de sol dourada, manopla dourada
// com gema roxa e a Excalibur magenta no braco direito, Beam Shield
// roxo alongado no braco esquerdo, botas prateadas altas com placa
// preta no joelho e oito asas de penas brancas (quatro pares).
const magnaSize = 0.0415
const mitrePurple = '#7B2D8E'
const mitreLight = '#9B4DB0'
const mitreDark = '#551E66'
const sashGold = '#E8B400'
const sashGoldLight = '#FFD94D'
const runeDark = '#8A6400'
const suitWhite = '#F4F6FA'
const suitShadow = '#C9D4E4'
const armorSilver = '#B9C9DA'
const armorLight = '#E8F0F7'
const armorDark = '#6E8299'
const undersuitBlack = '#26262E'
const bladeMagenta = '#D633C5'
const bladeCore = '#F7A8EE'
const shieldPurple = '#8E2FA0'
const shieldLight = '#B45CC4'
const shieldDark = '#5E1E6E'
const bootGrey = '#9AA7B5'
const bootDark = '#33333B'

function magnaTorsoGrid() {
  const grid = new VoxelGrid()
  // Pelve, abdomen e peitoral da roupa branca/prateada
  ellipsoid(grid, [0, 1, 0], [6.5, 4, 4.5], suitWhite)
  ellipsoid(grid, [0, 11, 0], [5.6, 5, 4.1], suitWhite)
  ellipsoid(grid, [0, 18, 0], [7.5, 5.6, 5], armorSilver)
  for (const side of [-1, 1]) {
    ellipsoid(grid, [side * 3.6, 19, 3], [3.6, 3.3, 2.7], armorLight)
    ellipsoid(grid, [side * 7.6, 14, 0], [2.2, 4.5, 4], suitShadow)
  }
  grid.box(0, 13.5, 4.8, 0, 21, 5.4, armorDark)
  // Gola alta prateada com filete dourado
  grid.box(-2.8, 22, -2.8, 2.8, 25.6, 2.8, armorSilver)
  grid.box(-3.2, 22, -3.2, 3.2, 23.2, 3.2, sashGold)
  // Faixas douradas com runas cruzadas em X no peito e nas costas
  for (const zSign of [1, -1]) {
    voxelLine(grid, [-6.5, 21.5, zSign * 4.2], [5, 7, zSign * 4.6], sashGold, 1.22)
    voxelLine(grid, [6.5, 21.5, zSign * 4.2], [-5, 7, zSign * 4.6], sashGold, 1.22)
    for (let i = 1; i <= 6; i++) {
      const t = i / 7
      ellipsoid(grid, [-6.5 + 11.5 * t, 21.5 - 14.5 * t, zSign * 5.6], [0.5, 0.5, 0.35], runeDark)
      ellipsoid(grid, [6.5 - 11.5 * t, 21.5 - 14.5 * t, zSign * 5.6], [0.5, 0.5, 0.35], runeDark)
    }
  }
  ellipsoid(grid, [0, 14.2, 5.5], [1.35, 1.35, 0.8], sashGoldLight)
  // Cinto preto com fivela de sol dourada
  ellipsoid(grid, [0, 5.6, 0], [7, 2.45, 5], undersuitBlack)
  ellipsoid(grid, [0, 5.6, 4.7], [1.9, 1.9, 1.1], sashGold)
  ellipsoid(grid, [0, 5.6, 5.4], [1.15, 1.15, 0.7], sashGoldLight)
  for (let i = 0; i < 8; i++) {
    const angle = i * Math.PI / 4
    grid.set(Math.cos(angle) * 2.9, 5.6 + Math.sin(angle) * 2.9, 4.9, sashGold)
  }
  // Fitas longas douradas com runas fluindo da cintura para tras
  for (const side of [-1, 1]) {
    for (let i = 0; i <= 20; i++) {
      const t = i / 20
      const cx = side * (6 + 10 * t)
      const cy = 3.5 - 20 * t
      const cz = -1.8 - 1.2 * t
      grid.box(cx - 2.2, cy - 0.65, cz - 0.4, cx + 2.2, cy + 0.65, cz + 0.4, sashGold)
      if (i % 3 === 1) grid.box(cx - 0.6, cy - 0.4, cz + 0.45, cx + 0.6, cy + 0.4, cz + 0.75, runeDark)
      if (i % 3 === 2) grid.box(cx - 1.1, cy - 0.35, cz + 0.45, cx - 0.2, cy + 0.35, cz + 0.75, runeDark)
    }
  }
  return grid
}

function magnaHeadGrid() {
  const grid = new VoxelGrid()
  // Cabelo loiro longo nas costas e mechas laterais
  grid.box(-3.4, -12, -6.2, 3.4, 4, -3.9, blondHairDark)
  for (const hx of [-2.1, 0, 2.1]) grid.box(hx - 0.35, -11, -6.7, hx + 0.35, 3, -6.2, blondHair)
  for (const side of [-1, 1]) {
    grid.box(side * 4.3, -9, -1.4, side * 5.6, 2.5, 2.2, blondHair)
    voxelLine(grid, [side * 5, -8, 0.4], [side * 5.3, -13, 0.8], blondHairDark, 1)
  }
  // Rosto de pele sob a viseira, nariz e boca discretos
  ellipsoid(grid, [0, -0.9, 1.3], [4.3, 3.8, 3.8], angemonSkin)
  ellipsoid(grid, [0, -3.1, 1.6], [2.9, 2.1, 2.9], angemonSkin)
  ellipsoid(grid, [0, -1.1, 4.4], [0.62, 1, 0.68], angemonSkinShadow)
  grid.box(-1, -3.1, 4.3, 1, -3.1, 4.7, '#B45A4A')
  // Faixa de sombra da viseira sobre os olhos
  grid.box(-3.5, 1.5, 3.6, 3.5, 2.9, 4.6, '#3A2A44')
  // Mitra roxa alta e pontuda, afunilando ate a ponta
  for (let y = 2; y <= 15; y++) {
    const t = (y - 2) / 13
    const halfW = 5.3 * (1 - t * 0.8)
    const halfD = 4.9 * (1 - t * 0.52)
    ellipsoid(grid, [0, y, -0.4], [halfW, 1.2, halfD], y % 4 === 3 ? mitreLight : mitrePurple)
  }
  ellipsoid(grid, [0, 2.1, -0.4], [5.6, 1.05, 5.2], sashGold)
  ellipsoid(grid, [0, 3.1, -0.4], [5.35, 0.55, 4.95], mitreDark)
  // Crista prateada central na frente da mitra e gema na base
  voxelLine(grid, [0, 2.4, 4.3], [0, 15.2, 1.7], armorLight, 0.85)
  voxelLine(grid, [0, 2.4, -4.9], [0, 15.2, -2.5], armorSilver, 0.7)
  ellipsoid(grid, [0, 2.1, 4.9], [0.95, 0.95, 0.6], bladeMagenta)
  // Abas laterais prateadas da mitra
  for (const side of [-1, 1]) {
    ellipsoid(grid, [side * 4.5, 0.4, 0], [1.05, 3.1, 3.4], armorSilver)
    ellipsoid(grid, [side * 5.2, 0.4, 0], [0.55, 1.6, 1.8], armorLight)
    grid.set(side * 5.6, 0.4, 0, sashGold)
  }
  return grid
}

function magnaArmGrid(side: number, swordArm: boolean) {
  const grid = new VoxelGrid()
  if (swordArm) {
    // Braco direito: manga preta, ombreira e manopla douradas
    ellipsoid(grid, [0, -4.5, 0], [3, 6, 3], undersuitBlack)
    ellipsoid(grid, [side * 1.6, 1.5, 0], [3.9, 2.8, 4.1], sashGold)
    ellipsoid(grid, [side * 1.6, 3.2, 0], [3.2, 1.5, 3.5], sashGoldLight)
    ellipsoid(grid, [0, -12.5, 0.3], [3.35, 5.9, 3.35], sashGold)
    for (const y of [-8.2, -16.4]) ellipsoid(grid, [0, y, 0.3], [3.55, 0.7, 3.55], runeDark)
    // Gema roxa da manopla
    ellipsoid(grid, [side * 2.7, -10, 1.9], [1.25, 1.7, 1.25], mitrePurple)
    ellipsoid(grid, [side * 3.3, -9.2, 2.5], [0.55, 0.7, 0.55], bladeCore)
    // Punho preto e a Excalibur magenta saindo do pulso
    ellipsoid(grid, [0, -19.3, 0.6], [2.5, 3, 2.7], undersuitBlack)
    voxelLine(grid, [side * 0.5, -18.6, 1.2], [side * 5.5, -35.5, 8.5], bladeMagenta, 1.3)
    voxelLine(grid, [side * 0.5, -18.6, 2.1], [side * 5.5, -35.5, 9.4], bladeCore, 0.55)
    voxelLine(grid, [side * 5.5, -35.5, 8.5], [side * 6.4, -38, 9.8], bladeMagenta, 0.55)
  } else {
    // Braco esquerdo: manga branca, antebraco preto e Beam Shield roxo
    ellipsoid(grid, [0, -4.5, 0], [3.1, 6, 3.1], suitWhite)
    ellipsoid(grid, [side * 1.6, 1.5, 0], [3.9, 2.8, 4.1], armorSilver)
    ellipsoid(grid, [side * 1.6, 3.2, 0], [3.2, 1.5, 3.5], armorLight)
    ellipsoid(grid, [0, -12.5, 0.3], [2.7, 5.6, 2.7], undersuitBlack)
    ellipsoid(grid, [0, -19.3, 0.6], [2.5, 3, 2.7], undersuitBlack)
    for (const x of [-1.6, 0, 1.6]) {
      voxelLine(grid, [x, -21.2, 1.8], [x, -23.6, 2.2], undersuitBlack, 0.72)
    }
    // Escudo alongado em gota ao longo do antebraco
    for (let y = -4; y >= -22; y--) {
      const t = (-y - 4) / 18
      const halfZ = 4.3 * Math.sin(Math.PI * (0.16 + 0.72 * t)) ** 0.8
      ellipsoid(grid, [side * 3.9, y, 0.4], [2.05, 1.25, Math.max(0.8, halfZ)], shieldPurple)
    }
    voxelLine(grid, [side * 5.8, -5, 0.4], [side * 5.8, -21, 0.4], shieldLight, 0.6)
    voxelLine(grid, [side * 4.6, -5, 4.2], [side * 4.6, -19, 2.2], shieldDark, 0.5)
    voxelLine(grid, [side * 4.6, -5, -3.4], [side * 4.6, -19, -1.4], shieldDark, 0.5)
    ellipsoid(grid, [side * 5.7, -7.5, 0.4], [0.85, 1.5, 1.5], sashGold)
  }
  return grid
}

function magnaLegGrid(side: number) {
  const grid = new VoxelGrid()
  // Coxa branca e joelho
  ellipsoid(grid, [0, -1, 0], [4, 3.6, 4.1], suitWhite)
  ellipsoid(grid, [0, -6.5, 0], [3.7, 7, 3.9], suitWhite)
  // Bota prateada alta com filete dourado no topo
  ellipsoid(grid, [0, -14.9, 0], [3.25, 4.7, 3.45], bootGrey)
  ellipsoid(grid, [0, -15.4, 2.2], [2.4, 3.9, 1.5], armorLight)
  ellipsoid(grid, [0, -11.6, 0], [3.5, 0.8, 3.7], sashGold)
  // Placa preta do joelho com simbolo
  ellipsoid(grid, [0, -12.4, 2.3], [2.6, 2.9, 1.7], undersuitBlack)
  for (const [x, y] of [[0, -11.2], [-1.2, -13.4], [1.2, -13.4]] as const) {
    grid.set(x, y, 4.1, armorLight)
  }
  grid.set(0, -12.4, 4.2, sashGoldLight)
  // Pe da bota com sola preta
  grid.box(-3.1, -19, -2.6, 3.1, -16.9, 5.6, bootGrey)
  grid.box(-2.5, -19, 5.6, 2.5, -17.7, 7.2, bootGrey)
  grid.box(-3.1, -19, -2.6, 3.1, -19, 7.2, bootDark)
  grid.box(-2.6, -16.9, 4.6, 2.6, -16.3, 5.8, armorDark)
  void side
  return grid
}

function magnaWingGrid(side: number, row: number) {
  const grid = new VoxelGrid()
  const shapes = [
    { reach: 28, rise: 17, droop: 0, chord: 12 },
    { reach: 30, rise: 8, droop: 2, chord: 13 },
    { reach: 27, rise: -2, droop: 10, chord: 12 },
    { reach: 22, rise: -6, droop: 16, chord: 10 },
  ] as const
  const { reach, rise, droop, chord: chordMax } = shapes[row]
  for (let x = 0; x <= reach; x++) {
    const t = x / reach
    const top = Math.round(rise * t ** 0.85 - droop * t ** 1.6 + Math.sin(t * Math.PI) * 2)
    const chord = Math.max(1, Math.round(chordMax * Math.sin(Math.PI * (0.1 + 0.78 * t)) ** 0.85))
    let bottom = top - chord
    if (t > 0.5 && x % 5 === 2) bottom += 2
    if (t > 0.78 && x % 5 === 0) bottom += 1
    const z = -Math.round(6.5 * t * t) - row * 2
    for (let y = bottom; y <= top; y++) {
      const frac = (y - bottom) / Math.max(1, top - bottom)
      const color = y === top ? clothLight
        : frac < 0.28 ? (t > 0.78 ? featherTip : featherShadow)
        : frac < 0.42 ? featherShadow
        : featherWhite
      grid.set(side * x, y, z, color)
      if (x < reach * 0.72 && frac > 0.35) grid.set(side * x, y, z - 1, featherShadow)
    }
    if (x % 3 === 0 && x > 2) {
      voxelLine(grid, [side * x, top - 1, z + 1], [side * (x - 2), bottom + 2, z + 1], featherShadow)
    }
  }
  return grid
}

function createMagnaAngemonRig(special: Special) {
  return createVoxelBipedRig((body, add) => {
    const torso = add(body, [0, 19.5, 0], magnaTorsoGrid())
    const head = add(torso, [0, 24.5, 0], magnaHeadGrid())
    const jaw = add(head, [0, -3.4, 1.7], new VoxelGrid()
      .box(-2.4, -1.3, -0.6, 2.4, 0.3, 2.2, angemonSkin))
    const fan = (side: number) => {
      const anchor = new THREE.Group()
      anchor.position.set(side * 2.5, 19, -4.5).multiplyScalar(magnaSize)
      torso.add(anchor)
      for (let row = 0; row < 4; row++) {
        named(add(anchor, [0, [3, 0.5, -3, -7][row], -row * 1.5], magnaWingGrid(side, row)), 'holy-feather-wing')
      }
      return anchor
    }
    return {
      torso, head, jaw,
      arms: [
        add(torso, [-9.8, 20, 0], magnaArmGrid(-1, true)),
        add(torso, [9.8, 20, 0], magnaArmGrid(1, false)),
      ],
      legs: [
        add(body, [4.4, 19.5, 0], magnaLegGrid(1)),
        add(body, [-4.4, 19.5, 0], magnaLegGrid(-1)),
      ],
      wings: [fan(1), fan(-1)],
    }
  }, {
    voxelSize: magnaSize,
    mouth: [0, -2.2, 6.5],
    chest: [0, 38, 9],
    grip: [0, 3, 11],
    special,
  })
}

export function createMagnaAngemonVoxelRig() {
  return createMagnaAngemonRig((effects, parts, particles) => {
    const grid = new VoxelGrid()
    for (let x = -6; x <= 6; x++) {
      for (let y = -7; y <= 7; y++) {
        const radius = x ** 2 / 36 + y ** 2 / 49
        if (radius < 0.58 || radius > 1.06) continue
        grid.set(x, y, 0, radius > 0.81 ? '#C299FF' : '#EDF2FF')
        if (Math.abs(x) + Math.abs(y) > 9) grid.set(x, y, -1, '#6551B9')
      }
    }
    const gate = buildVoxelMesh(grid.toCells(), createEnergyMaterial('#815ACF', 0.86), 0.082)
    const colors = ['#F4F8FF', '#CCA4FF', '#7456D5'] as const
    effects.add(gate)
    return (time, previous) => {
      const draw = THREE.MathUtils.smoothstep(time, 0.08, 0.55)
      const opening = THREE.MathUtils.smoothstep(time, 0.55, 1.04)
      const closing = 1 - THREE.MathUtils.smoothstep(time, 1.67, 2.38)
      const scale = opening * closing
      animateBlessing(parts, draw * closing, opening * closing, 0.75)
      parts.arms[0].rotation.x = (-1.65 * draw + 0.85 * opening) * closing
      gate.position.set(0, 1.33, 1.02 + 0.18 * opening)
      gate.rotation.z = time * 0.48
      gate.scale.setScalar(scale)
      gate.visible = scale > 0.02
      if (gate.visible && Math.floor(previous / 0.1) < Math.floor(time / 0.1)) {
        particles.spawnEnergyParticles(gate.position.y, gate.position.z, 3, colors)
      }
      return scale
    }
  })
}

// Seraphimon redesenhado em grade 2x mais fina (voxel 0,0415), a
// partir de referencia composta (arte oficial + modelos DSR e
// Encounters): armadura prateada brilhante com placas azuis reais e
// filetes dourados, elmo com dois chifres prateados altos, mascara
// azul escondendo o rosto e estrela dourada na testa, ombreiras
// azuis com emblema de asa dourado, saiote de placas prateadas,
// tabardo dourado longo com runas vermelhas ate os tornozelos e
// dez asas douradas de penas (cinco pares).
const seraSize = 0.0415
const royalBlue = '#2456C8'
const royalBlueDark = '#173A8A'
const royalBlueLight = '#4E7FE0'
const seraGold = '#E8B400'
const seraGoldLight = '#FFD94D'
const seraGoldDark = '#9A7200'
const wingGold = '#F5C542'
const wingGoldLight = '#FFE08A'
const wingGoldShadow = '#D9A52E'
const wingGoldTip = '#B57F14'
const maskBlue = '#2A4DA8'
const maskDark = '#101F4D'
const tabardGold = '#D9A514'
const tabardDark = '#B8860B'
const runeRed = '#B81F24'
const eyeGlow = '#7FE3FF'

function seraTorsoGrid() {
  const grid = new VoxelGrid()
  // Pelve, abdomen e peitoral de placas prateadas
  ellipsoid(grid, [0, 1, 0], [6.5, 4, 4.5], armorSilver)
  ellipsoid(grid, [0, 11, 0], [5.6, 5, 4.1], armorSilver)
  ellipsoid(grid, [0, 18, 0], [7.6, 5.6, 5.1], armorSilver)
  for (const side of [-1, 1]) {
    ellipsoid(grid, [side * 3.6, 19, 3], [3.6, 3.3, 2.7], armorLight)
    ellipsoid(grid, [side * 7.7, 14, 0], [2.2, 4.5, 4], armorDark)
    // Filete azul sob os peitorais e nas laterais do abdomen
    voxelLine(grid, [side * 6.4, 15.2, 3.4], [side * 1.2, 13.4, 5], royalBlue, 0.85)
    voxelLine(grid, [side * 5.4, 11, 3.2], [side * 5.8, 7, 3], royalBlueDark, 0.8)
  }
  grid.box(0, 13.5, 4.9, 0, 21, 5.5, armorDark)
  // Chevrons dourados com runas no peito e medalhao central
  for (const zSign of [1, -1]) {
    voxelLine(grid, [-5.6, 20.6, zSign * 4.6], [0, 16.4, zSign * 5.6], seraGold, 1.05)
    voxelLine(grid, [5.6, 20.6, zSign * 4.6], [0, 16.4, zSign * 5.6], seraGold, 1.05)
    voxelLine(grid, [-4.2, 14.6, zSign * 4.9], [0, 11.6, zSign * 5.4], seraGold, 0.9)
    voxelLine(grid, [4.2, 14.6, zSign * 4.9], [0, 11.6, zSign * 5.4], seraGold, 0.9)
  }
  ellipsoid(grid, [0, 18.6, 5.6], [1.5, 1.5, 0.8], seraGold)
  ellipsoid(grid, [0, 18.6, 6.2], [0.85, 0.85, 0.55], royalBlueLight)
  // Gola alta prateada com filete dourado
  grid.box(-2.8, 22, -2.8, 2.8, 25.6, 2.8, armorSilver)
  grid.box(-3.2, 22, -3.2, 3.2, 23.2, 3.2, seraGold)
  // Cinto dourado escuro com fivela azul
  ellipsoid(grid, [0, 5.6, 0], [7, 2.3, 5], seraGoldDark)
  ellipsoid(grid, [0, 5.6, 4.7], [1.9, 1.9, 1.1], seraGold)
  ellipsoid(grid, [0, 5.6, 5.4], [1.1, 1.1, 0.7], royalBlue)
  // Saiote de placas prateadas em camadas (laterais e costas)
  for (const [y, rx, rz] of [[3.2, 7.6, 5.6], [0.6, 8.2, 6.1], [-2, 8.7, 6.5]] as const) {
    ellipsoid(grid, [0, y, -0.4], [rx, 1.7, rz], armorSilver)
    ellipsoid(grid, [0, y - 1.5, -0.4], [rx + 0.25, 0.55, rz + 0.25], seraGold)
  }
  for (const side of [-1, 1]) {
    ellipsoid(grid, [side * 7.9, -3.4, 0.6], [1.9, 3.4, 4.4], armorSilver)
    ellipsoid(grid, [side * 8.6, -6.2, 0.6], [1.2, 1.6, 3.6], seraGoldDark)
  }
  // Tabardo dourado longo na frente, com runas vermelhas
  for (let y = 4.6; y >= -16.6; y -= 1) {
    const half = y > -12 ? 2.7 : 2.7 - (-12 - y) * 0.16
    grid.box(-half, y - 0.55, 4.7, half, y + 0.55, 5.5, tabardGold)
    grid.box(-half, y - 0.55, 5.5, -half + 0.6, y + 0.55, 5.85, tabardDark)
    grid.box(half - 0.6, y - 0.55, 5.5, half, y + 0.55, 5.85, tabardDark)
  }
  grid.box(-1.6, -17.6, 4.7, 1.6, -16.6, 5.5, tabardDark)
  // Runas vermelhas em duas colunas ao longo do tabardo
  const runes: ReadonlyArray<readonly [number, number]> = [
    [-1.2, 2.4], [1.1, 1.2], [-0.9, -0.6], [1.3, -2], [-1.3, -3.6],
    [0.9, -5.2], [-1.1, -6.8], [1.2, -8.4], [-1.2, -10], [1, -11.6],
    [-0.9, -13.2], [1.1, -14.8],
  ]
  for (const [x, y] of runes) {
    grid.box(x - 0.42, y - 0.32, 5.85, x + 0.42, y + 0.32, 6.05, runeRed)
    grid.box(x - 0.16, y - 0.62, 5.85, x + 0.16, y + 0.62, 6.05, runeRed)
  }
  ellipsoid(grid, [0, 4.4, 5.6], [1.3, 1.3, 0.7], seraGoldLight)
  return grid
}

function seraHeadGrid() {
  const grid = new VoxelGrid()
  // Mascara azul escondendo o rosto, com brilho discreto nos olhos
  ellipsoid(grid, [0, -0.6, 1.2], [4.2, 4.1, 3.8], maskBlue)
  ellipsoid(grid, [0, -3.4, 1.7], [2.9, 2.1, 2.9], maskDark)
  grid.box(-3.4, 1.6, 4.2, 3.4, 2.6, 4.9, maskDark)
  for (const side of [-1, 1]) {
    ellipsoid(grid, [side * 1.9, 1.9, 4.85], [0.75, 0.5, 0.35], eyeGlow)
  }
  // Elmo prateado: cupula, protecoes laterais e queixo pontudo
  ellipsoid(grid, [0, 5.4, -0.5], [5.3, 4.7, 5.3], armorSilver)
  ellipsoid(grid, [0, 7.8, -0.5], [4.2, 2.6, 4.4], armorLight)
  for (const side of [-1, 1]) {
    ellipsoid(grid, [side * 4.6, 0.6, 0.4], [1.25, 3.6, 3.9], armorSilver)
    ellipsoid(grid, [side * 5.4, 0.6, 0.4], [0.6, 2.2, 2.6], armorLight)
    grid.set(side * 5.8, -1.8, 0.4, seraGold)
    // Chifres prateados altos curvando para cima e para tras
    voxelLine(grid, [side * 4.4, 5.5, -0.6], [side * 5.4, 9.5, -1.2], armorLight, 1.5)
    voxelLine(grid, [side * 5.4, 9.5, -1.2], [side * 5.9, 13.4, -2], armorLight, 0.8)
    voxelLine(grid, [side * 5.9, 13.4, -2], [side * 6.1, 15.6, -2.6], armorSilver, 0.45)
    ellipsoid(grid, [side * 4.4, 5.2, -0.6], [1.5, 1.1, 1.5], seraGold)
  }
  voxelLine(grid, [0, -4.6, 3.6], [0, -6.4, 2.6], armorSilver, 1)
  // Placa frontal azul com estrela dourada na testa
  ellipsoid(grid, [0, 5.6, 3.9], [2.5, 3, 1.7], royalBlue)
  grid.box(-0.45, 4.2, 5.4, 0.45, 7.4, 5.8, seraGoldLight)
  grid.box(-1.5, 5.35, 5.4, 1.5, 6.25, 5.8, seraGoldLight)
  ellipsoid(grid, [0, 5.8, 5.9], [0.55, 0.55, 0.4], '#FFFFFF')
  // Crista central prateada com filete dourado
  grid.box(-0.65, 8.8, -3.8, 0.65, 10, 3.2, armorLight)
  grid.box(-0.65, 10, -1.8, 0.65, 10.9, 1.6, seraGold)
  return grid
}

function seraArmGrid(side: number) {
  const grid = new VoxelGrid()
  // Ombreira azul grande com emblema de asa dourado
  ellipsoid(grid, [side * 1.9, 1.8, 0], [4.4, 3.2, 4.7], royalBlue)
  ellipsoid(grid, [side * 1.9, 3.8, 0], [3.7, 1.7, 4], royalBlueLight)
  ellipsoid(grid, [side * 1.9, -0.9, 0], [4.5, 0.8, 4.8], seraGold)
  voxelLine(grid, [side * 5.9, 2.6, -2.4], [side * 6.1, 1.2, 0.6], seraGoldLight, 0.75)
  voxelLine(grid, [side * 6.1, 1.2, 0.6], [side * 5.9, 2.4, 2.8], seraGoldLight, 0.65)
  ellipsoid(grid, [side * 6.1, 0.2, 0.4], [0.55, 1, 1.3], seraGold)
  voxelLine(grid, [side * 0.4, 3.4, 4.3], [side * 3.4, 1.8, 4.5], seraGoldLight, 0.7)
  voxelLine(grid, [side * 0.6, 1.4, 4.5], [side * 3.2, 0.4, 4.3], seraGold, 0.6)
  // Braco: manga preta, vambrace azul com filetes dourados
  ellipsoid(grid, [0, -4.5, 0], [3, 6, 3], undersuitBlack)
  ellipsoid(grid, [0, -12.5, 0.3], [3.35, 5.9, 3.35], royalBlue)
  ellipsoid(grid, [0, -12.5, 2.6], [2.3, 4.6, 1.5], royalBlueLight)
  for (const y of [-8.4, -16.6]) ellipsoid(grid, [0, y, 0.3], [3.55, 0.7, 3.55], seraGold)
  voxelLine(grid, [side * 3.1, -9.5, 1.6], [side * 3.3, -15.5, 1.9], seraGoldLight, 0.6)
  // Mao escura com dedos e anel dourado no pulso
  ellipsoid(grid, [0, -17.6, 0.3], [3.2, 0.9, 3.2], seraGold)
  ellipsoid(grid, [0, -19.6, 0.6], [2.5, 3, 2.7], undersuitBlack)
  for (const x of [-1.6, 0, 1.6]) {
    voxelLine(grid, [x, -21.4, 1.8], [x, -24, 2.2], undersuitBlack, 0.72)
  }
  voxelLine(grid, [-side * 2.2, -19.8, 1.6], [-side * 3.1, -22.2, 2.4], undersuitBlack, 0.72)
  return grid
}

function seraLegGrid(side: number) {
  const grid = new VoxelGrid()
  // Coxa de placa prateada e joelho dourado
  ellipsoid(grid, [0, -1, 0], [4, 3.6, 4.1], armorSilver)
  ellipsoid(grid, [0, -6.5, 0], [3.7, 7, 3.9], armorSilver)
  ellipsoid(grid, [0, -6.5, 3.1], [2.6, 5.4, 1.4], armorLight)
  ellipsoid(grid, [0, -12.6, 1.6], [2.9, 2.9, 2.9], seraGold)
  ellipsoid(grid, [0, -12.6, 3.9], [1.3, 1.3, 0.9], seraGoldLight)
  // Canela prateada com placa frontal azul e filete dourado
  ellipsoid(grid, [0, -15.6, 0], [3.1, 3.6, 3.3], armorSilver)
  ellipsoid(grid, [0, -15.6, 2.7], [2.2, 3.4, 1.3], royalBlue)
  voxelLine(grid, [0, -13, 3.9], [0, -18, 3.9], seraGoldLight, 0.55)
  // Sapato azul com biqueira prateada e sola escura
  grid.box(-3.1, -19, -2.6, 3.1, -16.9, 5.6, royalBlue)
  grid.box(-2.5, -19, 5.6, 2.5, -17.7, 7.2, armorLight)
  grid.box(-3.1, -19, -2.6, 3.1, -19, 7.2, undersuitBlack)
  grid.box(-2.6, -16.9, 4.6, 2.6, -16.3, 5.8, seraGold)
  // Peninha branca no tornozelo externo
  voxelLine(grid, [side * 3.2, -16.4, -1.6], [side * 5.6, -13.6, -3.4], armorLight, 0.85)
  voxelLine(grid, [side * 3.2, -17.2, -1.2], [side * 5.2, -15.2, -3.8], featherWhite, 0.7)
  return grid
}

function seraWingGrid(side: number, row: number) {
  const grid = new VoxelGrid()
  const shapes = [
    { reach: 27, rise: 17, droop: 0, chord: 10 },
    { reach: 30, rise: 10, droop: 1, chord: 11 },
    { reach: 29, rise: 3, droop: 4, chord: 11 },
    { reach: 26, rise: -3, droop: 10, chord: 10 },
    { reach: 21, rise: -7, droop: 15, chord: 9 },
  ] as const
  const { reach, rise, droop, chord: chordMax } = shapes[row]
  for (let x = 0; x <= reach; x++) {
    const t = x / reach
    const top = Math.round(rise * t ** 0.85 - droop * t ** 1.6 + Math.sin(t * Math.PI) * 2)
    const chord = Math.max(1, Math.round(chordMax * Math.sin(Math.PI * (0.1 + 0.78 * t)) ** 0.85))
    let bottom = top - chord
    if (t > 0.45 && x % 5 === 2) bottom += 3
    if (t > 0.78 && x % 5 === 0) bottom += 2
    const z = -Math.round(6.5 * t * t) - row * 2
    for (let y = bottom; y <= top; y++) {
      const frac = (y - bottom) / Math.max(1, top - bottom)
      const color = y === top ? wingGoldLight
        : frac < 0.28 ? (t > 0.78 ? wingGoldTip : wingGoldShadow)
        : frac < 0.42 ? wingGoldShadow
        : wingGold
      grid.set(side * x, y, z, color)
      if (x < reach * 0.72 && frac > 0.35) grid.set(side * x, y, z - 1, wingGoldShadow)
    }
    if (x % 3 === 0 && x > 2) {
      voxelLine(grid, [side * x, top - 1, z + 1], [side * (x - 2), bottom + 2, z + 1], wingGoldShadow)
    }
  }
  return grid
}

function createSeraphimonRig(special: Special) {
  return createVoxelBipedRig((body, add) => {
    const torso = add(body, [0, 19.5, 0], seraTorsoGrid())
    const head = add(torso, [0, 24.5, 0], seraHeadGrid())
    const jaw = add(head, [0, -3.6, 1.7], new VoxelGrid()
      .box(-2.4, -1.3, -0.6, 2.4, 0.3, 2.2, maskDark))
    const fan = (side: number) => {
      const anchor = new THREE.Group()
      anchor.position.set(side * 2.5, 19, -4.5).multiplyScalar(seraSize)
      torso.add(anchor)
      for (let row = 0; row < 5; row++) {
        named(add(anchor, [0, [5, 2, -1, -4.5, -8][row], -row * 1.5], seraWingGrid(side, row)), 'holy-feather-wing')
      }
      return anchor
    }
    return {
      torso, head, jaw,
      arms: [
        add(torso, [-9.8, 20, 0], seraArmGrid(-1)),
        add(torso, [9.8, 20, 0], seraArmGrid(1)),
      ],
      legs: [
        add(body, [4.4, 19.5, 0], seraLegGrid(1)),
        add(body, [-4.4, 19.5, 0], seraLegGrid(-1)),
      ],
      wings: [fan(1), fan(-1)],
    }
  }, {
    voxelSize: seraSize,
    mouth: [0, -2.2, 6.5],
    chest: [0, 38, 9],
    grip: [0, 3, 11],
    special,
  })
}

export function createSeraphimonVoxelRig() {
  return createSeraphimonRig((effects, parts, particles) => {
    const colors = ['#FFFCE9', '#F2CB6B', '#D98737'] as const
    const material = createEnergyMaterial(colors[2])
    const firstOrb = buildEnergyOrbMesh(material, 0.038, { core: colors[0], mid: colors[1], tip: colors[2] })
    const orbs = [firstOrb, ...Array.from({ length: 6 }, () => new THREE.Mesh(firstOrb.geometry, material))]
    effects.add(...orbs)
    return (time, previous) => {
      const charge = THREE.MathUtils.smoothstep(time, 0.1, 0.76)
      const fade = 1 - THREE.MathUtils.smoothstep(time, 1.83, 2.37)
      animateBlessing(parts, charge * fade, 1 - fade, 1.45)
      let strongest = 0
      orbs.forEach((orb, index) => {
        const launch = 1.02 + index * 0.1
        const flight = THREE.MathUtils.smoothstep(time, launch, launch + 0.66)
        const scale = charge * (1 - THREE.MathUtils.smoothstep(time, launch + 0.42, launch + 0.7))
        const angle = (index / orbs.length) * 2 * Math.PI + Math.min(time, launch) * 2.2
        const radius = 0.51 + 0.22 * charge
        orb.position.set(
          Math.cos(angle) * radius * (1 - flight * 0.55),
          1.57 + Math.sin(angle) * 0.42 * (1 - flight),
          0.55 + 1.19 * flight
        )
        orb.rotation.set(time * 7, time * 8, angle)
        orb.scale.setScalar(scale)
        orb.visible = scale > 0.02
        strongest = Math.max(strongest, scale)
        if (previous <= launch + 0.43 && time > launch + 0.43) {
          particles.spawnEnergyParticles(orb.position.y, orb.position.z, 3, colors, true)
        }
      })
      return strongest
    }
  })
}
