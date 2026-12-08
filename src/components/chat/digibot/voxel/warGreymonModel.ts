import * as THREE from 'three'
import { VoxelGrid } from './voxelBuilder'
import { createVoxelBipedRig } from './voxelBipedRig'
import { buildEnergyOrbMesh, createEnergyMaterial, type EnergyColors } from './voxelProps'
import { ellipsoid, named, voxelLine } from './voxelSculpt'

// WarGreymon desenhado em grade 2x mais fina (voxel 0,042) que o rig
// original, a partir de folha de referencia composta (folhas Toei
// frente/lado/costas + arte oficial + modelo DSR): capacete prateado
// de chifres listrados e cabelo vermelho espetado, peitoral prateado
// com cadarcos vermelhos em X, ombreiras douradas com espinho,
// Dramon Killers douradas enormes com tres garras prateadas, escudo
// Brave Shield nas costas com emblema solar e pernas laranja com
// caneleiras prateadas/vermelhas. A mesma geometria serve ao
// BlackWarGreymon trocando a paleta.
const size = 0.042
const goldArmor = {
  armor: '#EFA90C', armorLight: '#FFD23F', armorShadow: '#B97A0A',
  silver: '#B9C6D4', silverLight: '#E8F1F8', silverShadow: '#6E7F92',
  skin: '#F07D10', skinShadow: '#C85A08', red: '#C0272D',
  hair: '#D63A0E', hairDark: '#9E2408', navy: '#232A4D',
  eye: '#1FA84F', claw: '#D7E3EC', band: '#2B3542',
}
type ArmorPalette = typeof goldArmor
const blackArmor: ArmorPalette = {
  armor: '#232B3A', armorLight: '#3D4A61', armorShadow: '#141A26',
  silver: '#3A4356', silverLight: '#C9A227', silverShadow: '#1C2331',
  skin: '#7A7F87', skinShadow: '#4B4F57', red: '#C9A227',
  hair: '#D9C27A', hairDark: '#A98F45', navy: '#10131F',
  eye: '#EF4444', claw: '#E8EDF2', band: '#C9A227',
}

/** Cadarco vermelho em X sobre o peitoral (frente da folha). */
function redCross(grid: VoxelGrid, cy: number, z: number, palette: ArmorPalette) {
  voxelLine(grid, [-2.6, cy + 1.8, z], [2.6, cy - 1.8, z], palette.red, 0.72)
  voxelLine(grid, [2.6, cy + 1.8, z], [-2.6, cy - 1.8, z], palette.red, 0.72)
  ellipsoid(grid, [0, cy, z], [0.9, 0.9, 0.7], palette.red)
}

function torsoGrid(palette: ArmorPalette) {
  const grid = new VoxelGrid()
  // Pelve azul-marinho com cinto e fivela prateada
  ellipsoid(grid, [0, 3, 0], [7, 4, 5], palette.navy)
  grid.box(-7, 5, -5, 7, 7, 5, palette.navy)
  grid.box(-2, 5, 5, 2, 7, 6, palette.silver)
  // Aba central pendurada (prateada, faixa vermelha, ponta clara)
  grid.box(-2, 0, 5, 2, 5, 5.6, palette.silver)
  grid.box(-2, -2, 5, 2, 0, 5.6, palette.red)
  grid.box(-1.6, -6, 5, 1.6, -2, 5.6, palette.silverLight)
  grid.set(0, -7, 5, palette.silverLight)
  // Saiotes dourados laterais do quadril, pontudos para baixo
  for (const side of [-1, 1]) {
    grid.box(side * 7, -4, -3, side * 9, 4, 4, palette.armor)
    grid.box(side * 7, -7, -1, side * 8, -4, 3, palette.armor)
    grid.set(side * 8, -9, 1, palette.armorShadow)
    grid.box(side * 9, -2, -3, side * 9, 4, 4, palette.armorLight)
  }
  // Abdomen prateado segmentado e peitoral musculoso
  ellipsoid(grid, [0, 10, 0], [6, 5, 4.5], palette.silver)
  ellipsoid(grid, [0, 16, 0], [8.5, 5.5, 5], palette.silver)
  ellipsoid(grid, [-4, 17, 3], [4, 3.5, 3], palette.silverLight)
  ellipsoid(grid, [4, 17, 3], [4, 3.5, 3], palette.silverLight)
  for (const y of [8, 11.5]) grid.box(-5, y, 4, 5, y, 5, palette.silverShadow)
  grid.box(0, 13, 5, 0, 20, 5, palette.silverShadow)
  // Tres cadarcos vermelhos em X descendo pelo centro
  redCross(grid, 18, 5.6, palette)
  redCross(grid, 13.5, 5.2, palette)
  redCross(grid, 9.5, 4.8, palette)
  // Nos de corda vermelha nos ombros e laterais laranja sob o peito
  for (const side of [-1, 1]) {
    ellipsoid(grid, [side * 7.5, 19, 3.5], [2, 2, 2], palette.red)
    ellipsoid(grid, [side * 7, 11, 0], [2.5, 4.5, 4], palette.skin)
  }
  // Placa dourada das costas (vista de costas da folha)
  ellipsoid(grid, [0, 15, -4.5], [7, 6.5, 2.5], palette.armor)
  ellipsoid(grid, [0, 9, -4], [5.5, 4, 2], palette.armorShadow)
  // Pescoco azul-marinho com gola prateada
  grid.box(-3, 20, -3, 3, 23, 3, palette.navy)
  grid.box(-4, 20, -4, 4, 21, 4, palette.silverShadow)
  return grid
}

function helmetGrid(palette: ArmorPalette) {
  const grid = new VoxelGrid()
  // Cabelo vermelho espetado atras e nas laterais do capacete,
  // descendo ate os ombros (todas as vistas da folha)
  const hairSpikes: Array<readonly [number, number, number, number, number, number]> = [
    [0, 7, -4, 0, 0, -9],
    [-3, 7, -4, -5, -1, -9],
    [3, 7, -4, 5, -1, -9],
    [-5, 5, -3, -8, -3, -7],
    [5, 5, -3, 8, -3, -7],
    [-5, 3, -1, -8, -5, -4],
    [5, 3, -1, 8, -5, -4],
    [-2, 6, -5, -3, -4, -9],
    [2, 6, -5, 3, -4, -9],
    [-5, 4, 1, -7, -4, -1],
    [5, 4, 1, 7, -4, -1],
  ]
  for (const [x0, y0, z0, x1, y1, z1] of hairSpikes) {
    voxelLine(grid, [x0, y0, z0], [x1, y1, z1], palette.hair, 1.55)
    voxelLine(grid, [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2], [x1, y1, z1], palette.hairDark, 0.8)
  }
  // Capacete prateado arredondado com placa superior clara
  ellipsoid(grid, [0, 5, -0.5], [5, 4.5, 5.5], palette.silver)
  ellipsoid(grid, [0, 7.5, -0.5], [4, 2.5, 4.5], palette.silverLight)
  // Mascara/focinho prateado afunilado e pontudo para frente/baixo
  grid.box(-4, 2, 3, 4, 6, 5.5, palette.silver)
  grid.box(-3, 1.5, 5.5, 3, 5, 7.5, palette.silver)
  grid.box(-2, 1.5, 7.5, 2, 4, 8.5, palette.silverLight)
  grid.box(-1, 2, 8.5, 1, 3, 9.5, palette.silverLight)
  grid.box(0, 3.5, 5, 0, 6, 8.5, palette.silverLight)
  grid.box(-2, 1.2, 7.5, 2, 1.2, 8.8, palette.band)
  grid.box(-4, 6, 4, 4, 7, 6, palette.silverShadow)
  // Lamina central do capacete subindo da testa
  voxelLine(grid, [0, 6, 4], [0, 10, 2], palette.silverLight, 1.05)
  voxelLine(grid, [0, 10, 2], [0, 13, 0.5], palette.silverLight, 0.65)
  grid.set(0, 14, 0, palette.silverLight)
  for (const side of [-1, 1]) {
    // Protetores de bochecha descendo nas laterais
    grid.box(side * 4.5, 0, -2, side * 5.5, 4, 3, palette.silver)
    grid.set(side * 5, -1, 1, palette.silverShadow)
    // Olho verde vivo sob a aba, visivel de frente e de lado
    grid.box(side * 2.5, 4, 5, side * 4.5, 6, 6, palette.band)
    grid.box(side * 2.6, 4.6, 5.8, side * 4.2, 5.6, 6, palette.eye)
    grid.set(side * 3, 5.5, 6, '#FFFFFF')
    grid.box(side * 5, 4.5, 3, side * 5, 5.5, 5, palette.eye)
    // Chifre lateral prateado com faixas escuras, curvando para cima
    const hornPoints: Array<readonly [number, number, number]> = [
      [side * 4.5, 7, -1], [side * 7.5, 8, -1], [side * 9.5, 10.5, -1], [side * 10, 14, -1],
    ]
    for (let i = 0; i < hornPoints.length - 1; i++) {
      voxelLine(grid, hornPoints[i], hornPoints[i + 1], palette.silver, 1.45 - i * 0.35)
    }
    ellipsoid(grid, [side * 7.5, 8, -1], [1.35, 1.35, 1.35], palette.band)
    ellipsoid(grid, [side * 9.3, 10.8, -1], [1.05, 1.05, 1.05], palette.band)
    grid.set(side * 10, 14.5, -1, palette.silverLight)
  }
  return grid
}

function jawGrid(palette: ArmorPalette) {
  const grid = new VoxelGrid()
  // Mandibula escura sob a mascara, queixo prateado pontudo
  grid.box(-3, -2, -1, 3, 0, 5, palette.navy)
  grid.box(-2, -2, 5, 2, -0.5, 7, palette.silverShadow)
  grid.set(0, -1.5, 8, palette.silver)
  return grid
}

function armGrid(side: number, palette: ArmorPalette) {
  const grid = new VoxelGrid()
  // Ombreira dourada enorme e arredondada com borda inferior
  ellipsoid(grid, [side * 2.5, 0.5, 0], [6, 5.5, 6], palette.armor)
  ellipsoid(grid, [side * 2.5, 3, 0], [5, 3, 5], palette.armorLight)
  ellipsoid(grid, [side * 2.5, -4, 0], [5.6, 2.2, 5.6], palette.armorShadow)
  // Espinho dourado no topo traseiro da ombreira, com faixa vermelha
  voxelLine(grid, [side * 3, 3, -2.5], [side * 4, 7, -3.5], palette.armor, 1.9)
  voxelLine(grid, [side * 4, 7, -3.5], [side * 4.8, 10.5, -4], palette.armorLight, 1.05)
  ellipsoid(grid, [side * 3.6, 5.8, -3.2], [1.95, 1.4, 1.95], palette.red)
  // Braco laranja musculoso descendo para dentro da manopla
  ellipsoid(grid, [side * 3.5, -8, 0], [3.2, 5.5, 3.2], palette.skin)
  ellipsoid(grid, [side * 4, -14, 0.5], [2.8, 4.5, 2.8], palette.skinShadow)
  return grid
}

function dramonKillerGrid(side: number, palette: ArmorPalette) {
  const grid = new VoxelGrid()
  // Manopla-escudo dourada enorme e afunilada (Dramon Killer),
  // com crista central clara e bordas sombreadas
  const cx = side * 4
  for (let y = -9; y >= -25; y--) {
    const t = (-9 - y) / 16
    const halfWidth = 4.6 + Math.sin(Math.min(1, t * 1.6) * Math.PI * 0.5) * 1.1 - t * 3.2
    const front = 4.5 - t * 1.5
    grid.box(cx - halfWidth, y, -2.5, cx + halfWidth, y, front, palette.armor)
    grid.box(cx - halfWidth, y, front, cx + halfWidth, y, front, palette.armorLight)
    grid.box(cx - 0.7, y, front + 0.6, cx + 0.7, y, front + 0.6, palette.armorLight)
    grid.set(cx - halfWidth - 0.4, y, 1, palette.armorShadow)
    grid.set(cx + halfWidth + 0.4, y, 1, palette.armorShadow)
  }
  for (const seamY of [-13, -18, -22]) {
    grid.box(cx - 4.4, seamY, 4.2, cx + 4.4, seamY, 4.2, palette.armorShadow)
  }
  grid.box(cx - 1.5, -27, 0, cx + 1.5, -25, 3, palette.armor)
  grid.set(cx, -28, 1.5, palette.armorShadow)
  // Mao laranja pequena sob a manopla
  ellipsoid(grid, [side * 0.5, -23, 0], [2, 2.5, 2.5], palette.skin)
  // Tres garras prateadas longas e afiadas
  for (const offset of [-3.6, 0, 3.6]) {
    voxelLine(grid, [cx + offset, -24, 2.5], [cx + offset, -30, 4], palette.silver, 1.62)
    voxelLine(grid, [cx + offset, -30, 4], [cx + offset, -34.5, 5.2], palette.silverShadow, 1.0)
    grid.set(cx + offset, -36.5, 5.6, palette.claw)
  }
  return grid
}

function legGrid(side: number, palette: ArmorPalette) {
  const grid = new VoxelGrid()
  // Coxa laranja grossa
  ellipsoid(grid, [0, -6, 0], [4.8, 7, 4.8], palette.skin)
  ellipsoid(grid, [side * 2, -8, 1], [3.5, 5.5, 4], palette.skinShadow)
  // Joelheira prateada com espinho grande apontando para cima/frente
  ellipsoid(grid, [0, -13, 2.5], [4.2, 3.5, 3.5], palette.silver)
  voxelLine(grid, [0, -13, 4], [0, -9.5, 7], palette.silverLight, 1.55)
  voxelLine(grid, [0, -9.5, 7], [0, -7.8, 8.2], palette.silverLight, 0.8)
  grid.set(0, -7.5, 8.4, palette.silverLight)
  // Caneleira: moldura prateada, placa frontal vermelha segmentada
  grid.box(-4, -21, -2, 4, -13, 3.5, palette.silver)
  grid.box(-2.5, -20, 3.5, 2.5, -14, 4.5, palette.red)
  for (const y of [-16, -18.5]) grid.box(-2.5, y, 4.5, 2.5, y, 4.5, palette.band)
  grid.box(-4.5, -21.5, -2.5, 4.5, -20, 4, palette.silverLight)
  // Nos de corda vermelha na lateral externa da caneleira
  for (const y of [-14, -17, -20]) {
    ellipsoid(grid, [side * 4.6, y, 1], [1.5, 1.7, 2.2], palette.red)
  }
  ellipsoid(grid, [0, -17, -3], [3.6, 4.5, 2], palette.skin)
  for (const y of [-19.5, -21.5]) grid.box(-3.4, y, -4.4, 3.4, y + 0.8, -3.6, palette.red)
  // Pe laranja grande com tres garras claras
  ellipsoid(grid, [0, -21.5, 3], [4.5, 2, 7], palette.skin)
  for (const x of [-3.2, 0, 3.2]) {
    ellipsoid(grid, [x, -21.8, 8.5], [1.9, 1.7, 3.2], palette.skin)
    voxelLine(grid, [x, -22, 10.5], [x, -22.6, 14], palette.claw, 1.35)
    voxelLine(grid, [x, -22.6, 14], [x, -22.9, 15.8], palette.silverShadow, 0.7)
  }
  return grid
}

function shieldHalfGrid(side: number, palette: ArmorPalette) {
  const grid = new VoxelGrid()
  // Metade do Brave Shield nas costas: placa dourada larga, face
  // interna azul-marinho e borda externa afunilando em ponta
  for (let x = 0; x <= 17; x++) {
    const t = x / 17
    const top = Math.round(12.5 - t * 5.5)
    const bottom = Math.round(-12.5 + t * t * 8)
    grid.box(side * x, bottom, -1, side * x, top, 0, palette.armor)
    grid.box(side * x, bottom, 1, side * x, top, 1, palette.navy)
    grid.set(side * x, top, 0, palette.armorLight)
    grid.set(side * x, bottom, 0, palette.armorShadow)
    if (x === 17) {
      grid.box(side * 18, -1, -1, side * 18, 4, 0, palette.armor)
      grid.set(side * 19, 1.5, 0, palette.armorShadow)
    }
  }
  // Emblema solar na face externa: aneis concentricos e triangulos
  // ao redor, centrados na juncao das duas metades
  for (let angle = -Math.PI / 2; angle <= Math.PI / 2; angle += 0.04) {
    for (const [radius, color] of [
      [2.6, palette.silverLight], [4.4, palette.red], [6.2, palette.silverLight],
    ] as const) {
      grid.set(side * Math.cos(angle) * radius, -1 + Math.sin(angle) * radius, -1.6, color)
    }
  }
  ellipsoid(grid, [0, -1, -1.6], [1.4, 1.4, 0.6], palette.red)
  for (const degrees of [-58, -29, 0, 29, 58]) {
    const angle = degrees * Math.PI / 180
    for (let r = 7.6; r <= 10; r += 0.8) {
      const spread = 0.17 * (10 - r) / 2.4
      for (let a = -spread; a <= spread; a += 0.05) {
        grid.set(side * Math.cos(angle + a) * r, -1 + Math.sin(angle + a) * r, -1.6, palette.silverLight)
      }
    }
  }
  return grid
}

function createWarGreymonRig(palette: ArmorPalette, energy: EnergyColors, emissive: string) {
  const sparks = [energy.tip, energy.mid, energy.core] as const
  return createVoxelBipedRig((body, add) => {
    const torso = add(body, [0, 24.5, 0], torsoGrid(palette))
    const head = add(torso, [0, 21, 0.5], helmetGrid(palette))
    const jaw = add(head, [0, 0.5, 0.5], jawGrid(palette))
    const clawArm = (side: number) => {
      const arm = add(torso, [side * 12.5, 18, 0], armGrid(side, palette))
      named(add(arm, [0, 0, 0], dramonKillerGrid(side, palette)), 'dramon-killer')
      return arm
    }
    return {
      torso, head, jaw,
      arms: [clawArm(1), clawArm(-1)],
      legs: [add(body, [7, 24.5, 0], legGrid(1, palette)), add(body, [-7, 24.5, 0], legGrid(-1, palette))],
      wings: [
        add(torso, [0.5, 15, -7.5], shieldHalfGrid(1, palette)),
        add(torso, [-0.5, 15, -7.5], shieldHalfGrid(-1, palette)),
      ],
    }
  }, {
    voxelSize: size,
    mouth: [0, 1.5, 9],
    chest: [0, 40.5, 8],
    grip: [0, 2, 11],
    special: (parent, { torso, head, arms, wings }, particles) => {
      const orb = buildEnergyOrbMesh(createEnergyMaterial(emissive), size * 3, energy)
      parent.add(orb)
      return (time, previous) => {
        const charge = THREE.MathUtils.smoothstep(time, 0, 0.76)
        const flight = THREE.MathUtils.smoothstep(time, 0.87, 1.85)
        const release = 1 - THREE.MathUtils.smoothstep(time, 1.6, 2.5)
        const scale = charge * (1.12 + Math.sin(time * 22) * 0.08) * (1 - flight ** 2)
        torso.rotation.x = (-0.11 + flight * 0.25) * charge * release
        head.rotation.x = -0.2 * charge * (1 - flight)
        arms[0].rotation.x = arms[1].rotation.x = (-2.28 + flight * 1.04) * charge * release
        arms[0].rotation.z = -0.21 * charge * (1 - flight)
        arms[1].rotation.z = 0.21 * charge * (1 - flight)
        if (wings) {
          wings[0].rotation.y = -0.35 * charge * release
          wings[1].rotation.y = 0.35 * charge * release
        }
        orb.position.set(0, 2.13 - flight * 0.67, 0.58 + flight * 1.76)
        orb.rotation.set(time * 5, time * 7, time * 2)
        orb.scale.setScalar(scale)
        orb.visible = scale > 0.02
        if (time < 1.78 && Math.floor(previous / 0.12) < Math.floor(time / 0.12)) {
          particles.spawnEnergyParticles(orb.position.y, orb.position.z, 3, sparks)
        }
        if (previous <= 1.78 && time > 1.78) {
          particles.spawnEnergyParticles(orb.position.y, orb.position.z, 8, sparks, true)
        }
        return scale
      }
    },
  })
}

export function createWarGreymonVoxelRig() {
  return createWarGreymonRig(goldArmor, { core: '#FFF2AD', mid: '#FF9D24', tip: '#DD4D19' }, '#EF671D')
}

export function createBlackWarGreymonVoxelRig() {
  return createWarGreymonRig(blackArmor, { core: '#E8A7FF', mid: '#9361DC', tip: '#4D3382' }, '#7523B0')
}
