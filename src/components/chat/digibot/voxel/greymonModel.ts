import * as THREE from 'three'
import { ellipsoid, named, voxelLine } from './voxelSculpt'
import { VoxelGrid, buildVoxelMesh, createVoxelMaterial } from './voxelBuilder'
import {
  PROP_PALETTE,
  buildBarbellMesh,
  buildEnergyOrbMesh,
  buildMeatMesh,
  buildShieldMesh,
  createEnergyMaterial,
  createShieldMaterial,
  createVoxelParticlePool,
} from './voxelProps'
import { ACTION_DURATION, type VoxelDigimonAction, type VoxelRigController } from './voxelTypes'

const VOXEL_SIZE = 0.095

// Greymon desenhado em grade 2x mais fina (voxel 0,0475) que o rig
// original, para o capacete, os chifres e as listras ficarem definidos.
// As âncoras/animações continuam em unidades de VOXEL_SIZE.
const FINE = VOXEL_SIZE / 2

const PALETTE = {
  orange: '#F28C13',
  orangeLight: '#FFAA2E',
  orangeDark: '#C96A08',
  belly: '#F6D79B',
  bellyShade: '#EBC07E',
  stripeBlue: '#1E4FA3',
  stripeBlueDark: '#173A7A',
  helmetBrown: '#4E3423',
  helmetLight: '#75513A',
  helmetDark: '#332016',
  hornCream: '#F4EDE0',
  hornShadow: '#D8CEBA',
  eyeRed: '#C1272D',
  eyeRedBright: '#E5322D',
  eyeOutline: '#3A1408',
  pupil: '#181A1F',
  white: '#FFFFFF',
  mouthDark: '#7E1F1F',
  tongue: '#E55C6E',
  claw: '#F5F6FA',
  clawShadow: '#D6DAE6',
} as const

function fineMesh(g: VoxelGrid, material: THREE.Material): THREE.Mesh {
  return buildVoxelMesh(g.toCells(), material, FINE)
}

/** Chifre afiado: segmentos de raio decrescente ao longo dos pontos. */
function taperedHorn(
  g: VoxelGrid,
  points: ReadonlyArray<readonly [number, number, number]>,
  radius: number
): void {
  for (let i = 0; i < points.length - 1; i++) {
    const t = i / (points.length - 1)
    const r = Math.max(0.45, radius * (1 - t * 0.82))
    voxelLine(g, points[i], points[i + 1], i === 0 ? PALETTE.hornShadow : PALETTE.hornCream, r)
  }
  const tip = points[points.length - 1]
  g.set(tip[0], tip[1], tip[2], PALETTE.hornCream)
}

/** Garra branca longa e curvada para baixo/frente. */
function curvedClaw(
  g: VoxelGrid,
  base: readonly [number, number, number],
  length: number,
  drop: number,
  radius = 1.35
): void {
  const [x, y, z] = base
  voxelLine(g, [x, y, z], [x, y - drop * 0.35, z + length * 0.62], PALETTE.claw, radius)
  voxelLine(
    g,
    [x, y - drop * 0.35, z + length * 0.62],
    [x, y - drop, z + length],
    PALETTE.clawShadow,
    radius * 0.55
  )
  g.set(x, y - drop, z + length + 1, PALETTE.claw)
}

function buildTorsoMesh(material: THREE.Material): THREE.Mesh {
  const g = new VoxelGrid()
  // Tronco musculoso, peito largo e costas arredondadas
  ellipsoid(g, [0, 9, -1], [10, 11.5, 9.5], PALETTE.orange)
  ellipsoid(g, [0, 13, 0], [9.5, 7, 8.5], PALETTE.orangeLight)
  // Barriga clara oval e mais estreita (vista de frente na folha composta),
  // com linhas de segmentacao horizontais
  ellipsoid(g, [0, 8, 4.5], [6.2, 9.4, 5.6], PALETTE.belly)
  ellipsoid(g, [0, 2.5, 4], [5.2, 4, 4.2], PALETTE.bellyShade)
  // Ombros
  for (const side of [-1, 1] as const) {
    ellipsoid(g, [side * 8.5, 15, 0], [3.4, 4, 4], PALETTE.orange)
  }
  // Listras azuis de tigre ENVOLVENDO o corpo (frente/lado/costas na folha):
  // faixas finas que contornam as laterais ate perto da barriga
  for (const side of [-1, 1] as const) {
    for (const [y, z0, z1] of [[6, -6, 3], [11, -7, 2], [15, -6, 1]] as const) {
      g.box(side * 8, y, z0, side * 9, y, z1, PALETTE.stripeBlue)
    }
    // chevron fino no peito
    g.box(side * 5, 16, 7, side * 7, 16, 8, PALETTE.stripeBlue)
  }
  // Faixas horizontais nas costas (vista de costas da folha)
  for (const y of [3, 8, 13, 17]) {
    g.box(-6, y, -10, 6, y, -9, PALETTE.stripeBlueDark)
  }
  // Pescoco grosso com listra
  g.box(-6, 18, -4, 6, 21, 4, PALETTE.orange)
  g.box(-6, 19, -5, 6, 20, -4, PALETTE.stripeBlue)
  g.box(-5, 18, -5, 5, 20, 5, PALETTE.orangeDark)
  return fineMesh(g, material)
}

function buildHeadUpperMesh(material: THREE.Material): THREE.Mesh {
  const g = new VoxelGrid()
  // Capacete-friso largo e achatado (frente/costas da folha composta):
  // nao e um domo, e uma casca larga tipo triceratops sobre o cranio
  ellipsoid(g, [0, 12, -2], [13, 6.4, 10.5], PALETTE.helmetBrown)
  ellipsoid(g, [0, 15, -3], [11, 3.6, 9], PALETTE.helmetLight)
  ellipsoid(g, [0, 8.6, -4], [11.5, 3, 8], PALETTE.helmetDark)
  // Crista central baixa
  g.box(-1, 17, -9, 1, 18, 2, PALETTE.helmetBrown)
  // Borda traseira recortada do friso (vista de costas: pontas para baixo)
  for (const x of [-10, -6, -2, 2, 6, 10]) {
    g.box(x - 1, 5, -11, x + 1, 8, -9, PALETTE.helmetDark)
    g.set(x, 4, -10, PALETTE.helmetDark)
  }
  // Placas laterais + espinhos de bochecha apontando para baixo/fora
  for (const side of [-1, 1] as const) {
    ellipsoid(g, [side * 11, 9, -3], [2.8, 4.6, 5], PALETTE.helmetBrown)
    voxelLine(g, [side * 12, 7, -2], [side * 14, 4, -3], PALETTE.helmetDark, 1.1)
    voxelLine(g, [side * 12, 7, -7], [side * 14, 4, -8], PALETTE.helmetDark, 1)
  }
  // Focinho comprido e grosso: topo marrom (extensao do capacete),
  // laterais laranja, ponta afunilada
  g.box(-6, 6, 5, 6, 11, 12, PALETTE.helmetBrown)
  g.box(-5, 6, 13, 5, 10, 16, PALETTE.helmetBrown)
  g.box(-3, 7, 17, 3, 9, 19, PALETTE.helmetBrown)
  g.box(-4, 11, 5, 4, 12, 15, PALETTE.helmetLight)
  for (const side of [-1, 1] as const) {
    g.box(side * 6, 4, 6, side * 7, 8, 12, PALETTE.orange)
    g.box(side * 5, 4, 13, side * 6, 7, 16, PALETTE.orange)
    g.box(side * 3, 5, 17, side * 4, 7, 19, PALETTE.orangeDark)
  }
  // Narinas na ponta
  g.set(-2, 9, 19, PALETTE.helmetDark)
  g.set(2, 9, 19, PALETTE.helmetDark)

  // Chifre do nariz: lamina central alta, levemente curvada para tras
  ellipsoid(g, [0, 11, 15], [2.2, 1.8, 2.6], PALETTE.hornShadow)
  taperedHorn(g, [[0, 11, 15], [0, 16, 17], [0, 21, 17], [0, 25, 16]], 1.7)

  // Chifres laterais em L: saem na horizontal e sobem afiados
  // (frente/costas da folha), mais finos que na rodada anterior
  for (const side of [-1, 1] as const) {
    ellipsoid(g, [side * 11, 14, -5], [2.6, 2.6, 3], PALETTE.hornShadow)
    taperedHorn(
      g,
      [
        [side * 11, 14, -5],
        [side * 18, 15, -6],
        [side * 21, 19, -6],
        [side * 21, 25, -5],
      ],
      1.55
    )
  }

  // Olhos vermelhos menores e redondos, visiveis de frente sob a aba
  for (const side of [-1, 1] as const) {
    const ex = side * 11
    g.box(ex, 7, 3, ex, 10, 7, PALETTE.eyeOutline)
    g.box(ex, 8, 4, ex, 10, 7, PALETTE.white)
    g.box(ex, 8, 4, ex, 9, 6, PALETTE.eyeRed)
    g.set(ex, 9, 6, PALETTE.eyeRedBright)
    g.box(ex, 8, 5, ex, 9, 5, PALETTE.pupil)
    g.set(ex, 10, 6, PALETTE.white)
    // aba do capacete sobre o olho
    g.box(side * 10, 11, 2, ex, 11, 8, PALETTE.helmetDark)
  }

  // Dentes superiores pequenos + teto da boca
  g.box(-4, 4, 3, 4, 4, 17, PALETTE.mouthDark)
  for (const side of [-1, 1] as const) {
    for (const z of [11, 15]) {
      g.set(side * 5, 3, z, PALETTE.white)
    }
    g.set(side * 3, 3, 18, PALETTE.white)
    g.set(side * 3, 2, 18, PALETTE.white)
  }
  return fineMesh(g, material)
}

function buildLowerJawMesh(material: THREE.Material): THREE.Mesh {
  const g = new VoxelGrid()
  // Mandíbula forte laranja, queixo largo
  g.box(-6, 0, -1, 6, 2, 13, PALETTE.orangeDark)
  g.box(-5, 0, 14, 5, 1, 18, PALETTE.orange)
  g.box(-3, 1, 18, 3, 2, 20, PALETTE.orangeLight)
  for (const side of [-1, 1] as const) {
    g.box(side * 6, 1, 0, side * 7, 3, 6, PALETTE.orange)
  }
  // Interior da boca e língua
  g.box(-4, 2, 1, 4, 2, 16, PALETTE.mouthDark)
  g.box(-2, 2, 4, 2, 2, 15, PALETTE.tongue)
  // Presas inferiores subindo
  for (const side of [-1, 1] as const) {
    for (const z of [10, 15]) {
      g.set(side * 5, 3, z, PALETTE.white)
    }
  }
  return fineMesh(g, material)
}

function buildArmMesh(material: THREE.Material, side: 1 | -1): THREE.Mesh {
  const g = new VoxelGrid()
  // Bracos mais esguios e longos (folha: nao sao troncos), mao grande
  ellipsoid(g, [side * 1, 0, 0], [3, 3.4, 3.4], PALETTE.orange)
  ellipsoid(g, [side * 3, -6, 1], [2.7, 5.4, 3], PALETTE.orange)
  ellipsoid(g, [side * 3, -11, 3], [3.2, 3.2, 3.8], PALETTE.orangeLight)
  // listra envolvendo o antebraco
  g.box(side * 4, -7, -1, side * 5, -7, 3, PALETTE.stripeBlue)
  // 3 garras brancas grossas, curtas e separadas
  curvedClaw(g, [side * -0.5, -12, 6], 3.4, 2.6, 1.15)
  curvedClaw(g, [side * 3.5, -13, 7], 3.8, 3, 1.15)
  curvedClaw(g, [side * 7.5, -12, 6], 3.4, 2.6, 1.15)
  return fineMesh(g, material)
}

function buildLegMesh(material: THREE.Material, side: 1 | -1): THREE.Mesh {
  const g = new VoxelGrid()
  // Coxa grossa, canela e pe largo
  ellipsoid(g, [0, -3.5, 0], [5.4, 6.8, 5.6], PALETTE.orange)
  ellipsoid(g, [0, -9, 1], [4.2, 4.6, 4.4], PALETTE.orangeLight)
  // Faixas azuis envolvendo a coxa (frente e lado, como na folha)
  for (const y of [-2, -6]) {
    g.box(-4, y, 4, 4, y, 5, PALETTE.stripeBlue)
    g.box(side * 4, y, -3, side * 5, y, 4, PALETTE.stripeBlue)
  }
  g.box(-4.5, -13, -2, 4.5, -11, 7, PALETTE.orange)
  g.box(-4.5, -11, 0, 4.5, -11, 7, PALETTE.orangeLight)
  // 3 garras brancas grossas e separadas
  curvedClaw(g, [-3.5, -12, 7], 3.2, 1.6, 1.3)
  curvedClaw(g, [0, -12, 8], 3.6, 1.6, 1.3)
  curvedClaw(g, [3.5, -12, 7], 3.2, 1.6, 1.3)
  return fineMesh(g, material)
}

function buildTailMesh(material: THREE.Material): THREE.Mesh {
  const g = new VoxelGrid()
  // Cauda grossa na base, longa, afinando com aneis azuis FINOS
  // (costas/lado da folha: aneis, nao blocos) e ponta para cima
  const segments: Array<[number, number, number, number, number]> = [
    // [x, y, z, raio, anel?]
    [0, 0, -2, 6, 0],
    [0.5, 0, -7, 5.6, 0],
    [1, 0.5, -10, 5.2, 1],
    [2, 1, -13, 4.9, 0],
    [3, 1.5, -16, 4.5, 1],
    [4.5, 2.5, -19, 4.1, 0],
    [6, 3.5, -21.5, 3.7, 1],
    [7.5, 5, -24, 3.3, 0],
    [9, 7, -26, 2.9, 1],
    [10, 9.5, -27.5, 2.4, 0],
    [11, 12, -28.5, 1.9, 1],
    [11.5, 14.5, -29, 1.5, 0],
    [12, 17, -29, 1.1, 0],
  ]
  for (const [x, y, z, r, ring] of segments) {
    // anel fino: elipsoide achatado em z; segmento laranja: alongado
    ellipsoid(
      g,
      [x, y, z],
      [r, r * 0.92, ring ? r * 0.42 : r + 1.8],
      ring ? PALETTE.stripeBlue : PALETTE.orange
    )
  }
  ellipsoid(g, [0, -4, -6], [4, 2.6, 6], PALETTE.bellyShade)
  return fineMesh(g, material)
}

/**
 * Creates the articulated 3D voxel rig for Greymon (Champion).
 */
export function createGreymonVoxelRig(): VoxelRigController {
  const material = createVoxelMaterial()
  const root = new THREE.Group()
  const bodyRoot = new THREE.Group()
  root.add(bodyRoot)

  const legY = 6.5 * VOXEL_SIZE
  const leftLeg = new THREE.Group()
  leftLeg.position.set(3.4 * VOXEL_SIZE, legY, 0)
  leftLeg.add(buildLegMesh(material, 1))
  bodyRoot.add(leftLeg)

  const rightLeg = new THREE.Group()
  rightLeg.position.set(-3.4 * VOXEL_SIZE, legY, 0)
  rightLeg.add(buildLegMesh(material, -1))
  bodyRoot.add(rightLeg)

  const torso = new THREE.Group()
  torso.position.set(0, legY, 0)
  torso.add(buildTorsoMesh(material))
  bodyRoot.add(torso)

  const tail = new THREE.Group()
  tail.position.set(0, 2.0 * VOXEL_SIZE, -3.5 * VOXEL_SIZE)
  tail.add(buildTailMesh(material))
  torso.add(tail)

  const leftArm = new THREE.Group()
  leftArm.position.set(4.1 * VOXEL_SIZE, 6.8 * VOXEL_SIZE, 0.6 * VOXEL_SIZE)
  leftArm.add(buildArmMesh(material, 1))
  torso.add(leftArm)

  const rightArm = new THREE.Group()
  rightArm.position.set(-4.1 * VOXEL_SIZE, 6.8 * VOXEL_SIZE, 0.6 * VOXEL_SIZE)
  rightArm.add(buildArmMesh(material, -1))
  torso.add(rightArm)

  const headGroup = new THREE.Group()
  headGroup.position.set(0, 9.5 * VOXEL_SIZE, 0.6 * VOXEL_SIZE)
  headGroup.add(named(buildHeadUpperMesh(material), 'three-horn-skull'))
  torso.add(headGroup)

  const lowerJaw = new THREE.Group()
  lowerJaw.position.set(0, 1.8 * VOXEL_SIZE, 1.2 * VOXEL_SIZE)
  lowerJaw.add(buildLowerJawMesh(material))
  headGroup.add(lowerJaw)

  const meatGroup = new THREE.Group()
  meatGroup.position.set(0, 14.5 * VOXEL_SIZE, 13.8 * VOXEL_SIZE)
  meatGroup.visible = false
  meatGroup.scale.set(0, 0, 0)
  const meatMesh = buildMeatMesh(material, VOXEL_SIZE)
  meatMesh.rotation.z = 0.2
  meatGroup.add(meatMesh)
  bodyRoot.add(meatGroup)

  const barbellGroup = new THREE.Group()
  barbellGroup.position.set(0, 5.2 * VOXEL_SIZE, 7.6 * VOXEL_SIZE)
  barbellGroup.visible = false
  barbellGroup.add(buildBarbellMesh(material, VOXEL_SIZE * 1.15))
  torso.add(barbellGroup)

  const shieldMaterial = createShieldMaterial()
  const shieldGroup = new THREE.Group()
  shieldGroup.position.set(0, 13.0 * VOXEL_SIZE, 12.2 * VOXEL_SIZE)
  shieldGroup.visible = false
  shieldGroup.scale.set(0, 0, 0)
  shieldGroup.add(buildShieldMesh(shieldMaterial, VOXEL_SIZE * 1.2))
  bodyRoot.add(shieldGroup)

  const megaFlameMaterial = createEnergyMaterial('#DC2626')
  const megaFlameGroup = new THREE.Group()
  megaFlameGroup.position.set(0, 16.5 * VOXEL_SIZE, 11.8 * VOXEL_SIZE)
  megaFlameGroup.visible = false
  megaFlameGroup.scale.set(0, 0, 0)
  megaFlameGroup.add(
    buildEnergyOrbMesh(megaFlameMaterial, VOXEL_SIZE * 1.25, {
      core: '#FFFBEB',
      mid: '#F97316',
      tip: '#DC2626',
    })
  )
  bodyRoot.add(megaFlameGroup)

  const particles = createVoxelParticlePool(VOXEL_SIZE, 18)
  root.add(particles.group)

  let currentAction: VoxelDigimonAction = 'idle'
  let isResting = false
  let actionTimer = 0
  let lastBiteIndex = -1
  let lastRepIndex = -1
  let lastAttackHit = -1
  let spawnedMealCelebration = false
  let spawnedHappyBurst = false
  let spawnedExhaleSweat = false
  let sleepSpawnTimer = 0
  let shieldSparkTimer = 0
  let fireTrailTimer = 0
  let fireBurstDone = false

  const flameColors: readonly [string, string, string] = ['#DC2626', '#F97316', '#FFFBEB']

  const resetPose = () => {
    bodyRoot.position.set(0, 0, 0)
    bodyRoot.rotation.set(0, 0, 0)
    torso.rotation.set(0, 0, 0)
    torso.position.set(0, legY, 0)
    headGroup.rotation.set(0, 0, 0)
    lowerJaw.rotation.set(0, 0, 0)
    leftArm.rotation.set(0, 0, 0)
    rightArm.rotation.set(0, 0, 0)
    leftLeg.rotation.set(0, 0, 0)
    rightLeg.rotation.set(0, 0, 0)
    tail.rotation.set(0, 0, 0)
    meatGroup.visible = false
    meatGroup.scale.setScalar(0)
    barbellGroup.visible = false
    barbellGroup.position.set(0, 5.2 * VOXEL_SIZE, 7.6 * VOXEL_SIZE)
    barbellGroup.rotation.set(0, 0, 0)
    shieldGroup.visible = false
    shieldGroup.scale.setScalar(0)
    megaFlameGroup.visible = false
    megaFlameGroup.scale.setScalar(0)
    megaFlameGroup.position.set(0, 16.5 * VOXEL_SIZE, 11.8 * VOXEL_SIZE)
    megaFlameGroup.rotation.set(0, 0, 0)
  }

  const finishAction = () => {
    if (isResting) {
      currentAction = 'rest'
      actionTimer = 0
      sleepSpawnTimer = 0.45
      resetPose()
    } else {
      currentAction = 'idle'
      resetPose()
    }
  }

  const setResting = (resting: boolean) => {
    if (isResting === resting) return
    isResting = resting
    if (resting) {
      if (currentAction === 'idle') {
        currentAction = 'rest'
        actionTimer = 0
        sleepSpawnTimer = 0.45
        resetPose()
      }
    } else if (currentAction === 'rest') {
      currentAction = 'idle'
      actionTimer = 0
      sleepSpawnTimer = 0
      resetPose()
    }
  }

  const playAction = (action: Exclude<VoxelDigimonAction, 'idle'>) => {
    currentAction = action
    actionTimer = 0
    lastBiteIndex = -1
    lastRepIndex = -1
    lastAttackHit = -1
    spawnedMealCelebration = false
    spawnedHappyBurst = false
    spawnedExhaleSweat = false
    sleepSpawnTimer = 0
    shieldSparkTimer = 0
    fireTrailTimer = 0
    fireBurstDone = false
    resetPose()
  }

  const update = (dt: number, elapsed: number) => {
    const safeDt = Math.min(Math.max(dt, 0), 0.1)
    particles.update(safeDt)

    if (currentAction === 'idle') {
      const breath = Math.sin(elapsed * 2.2)
      torso.position.y = legY + breath * 0.018
      torso.rotation.x = breath * 0.024
      headGroup.rotation.x = -breath * 0.03
      headGroup.rotation.y = Math.sin(elapsed * 0.95) * 0.06
      lowerJaw.rotation.x = Math.max(0, Math.sin(elapsed * 2.2) * 0.03)
      leftArm.rotation.x = Math.sin(elapsed * 2.0) * 0.08 - 0.12
      rightArm.rotation.x = -Math.sin(elapsed * 2.0) * 0.08 - 0.12
      tail.rotation.y = Math.sin(elapsed * 3.4) * 0.18
      return
    }

    actionTimer += safeDt
    const duration = ACTION_DURATION[currentAction]

    if (currentAction === 'eat') {
      if (actionTimer < 0.45) {
        const p = actionTimer / 0.45
        const pop = p < 0.7 ? (p / 0.7) * 1.1 : 1.1 - ((p - 0.7) / 0.3) * 0.1
        meatGroup.visible = true
        meatGroup.scale.setScalar(Math.max(0.01, pop))
        meatGroup.position.set(0, 14.5 * VOXEL_SIZE, 13.8 * VOXEL_SIZE)
        torso.rotation.x = 0.12 * p
        lowerJaw.rotation.x = 0.48 * p
        leftArm.rotation.x = -0.85 * p
        rightArm.rotation.x = -0.85 * p
      } else if (actionTimer < 2.35) {
        const scaled = ((actionTimer - 0.45) / (2.35 - 0.45)) * 3
        const biteIdx = Math.min(2, Math.floor(scaled))
        const localT = scaled - biteIdx
        lowerJaw.rotation.x =
          localT < 0.45
            ? Math.sin((localT / 0.45) * (Math.PI / 2)) * 0.54
            : localT < 0.65
              ? (1 - (localT - 0.45) / 0.2) * 0.54
              : 0.04
        headGroup.rotation.x = 0.12 + (localT < 0.5 ? 0.1 : -0.05)
        torso.rotation.x = 0.14 + Math.sin(scaled * Math.PI) * 0.05

        if (localT >= 0.52 && lastBiteIndex < biteIdx) {
          lastBiteIndex = biteIdx
          particles.spawnCrumbs(biteIdx, 14.5 * VOXEL_SIZE, 13.2 * VOXEL_SIZE)
        }

        const scaleSteps = [1.0, 0.72, 0.42, 0.0]
        const targetMeatScale =
          biteIdx === 2 && localT >= 0.55
            ? Math.max(0, scaleSteps[2] * (1 - (localT - 0.55) / 0.45))
            : scaleSteps[biteIdx]

        meatGroup.visible = targetMeatScale > 0.02
        meatGroup.scale.setScalar(targetMeatScale)
        meatGroup.position.set(
          Math.sin(actionTimer * 18) * 0.025,
          14.3 * VOXEL_SIZE,
          (13.8 - biteIdx * 0.5) * VOXEL_SIZE
        )
        leftArm.rotation.x = -0.85 + Math.sin(actionTimer * 14) * 0.16
        rightArm.rotation.x = -0.85 - Math.sin(actionTimer * 14) * 0.16
      } else if (actionTimer < duration) {
        meatGroup.visible = false
        meatGroup.scale.setScalar(0)
        lowerJaw.rotation.x = 0.08
        if (!spawnedMealCelebration) {
          spawnedMealCelebration = true
          particles.spawnJoyBurst(21.5 * VOXEL_SIZE)
        }
        const hopT = (actionTimer - 2.35) / (duration - 2.35)
        const jump = Math.sin(hopT * Math.PI)
        bodyRoot.position.y = jump * 0.24
        leftArm.rotation.x = -1.1 * jump - 0.2
        rightArm.rotation.x = -1.1 * jump - 0.2
        tail.rotation.y = Math.sin(actionTimer * 18) * 0.35
      } else {
        finishAction()
      }
      return
    }

    if (currentAction === 'train') {
      if (actionTimer >= duration) {
        finishAction()
        return
      }
      if (actionTimer < 2.0) {
        const repIdx = Math.min(3, Math.floor(actionTimer / 0.5))
        const localT = (actionTimer - repIdx * 0.5) / 0.5
        const effort = Math.sin(localT * Math.PI)
        const tremor = Math.sin(actionTimer * 52) * 0.025 * effort

        barbellGroup.visible = true
        bodyRoot.position.y = -0.14 * effort
        bodyRoot.position.x = tremor * 0.4
        leftLeg.rotation.x = -0.22 * effort
        rightLeg.rotation.x = -0.22 * effort
        torso.rotation.x = 0.24 * effort + 0.08
        torso.rotation.z = tremor
        headGroup.rotation.x = 0.14 * effort + 0.06
        lowerJaw.rotation.x = effort > 0.6 ? 0.14 : 0.02

        const armLift = -0.8 - 0.95 * effort
        leftArm.rotation.x = armLift
        rightArm.rotation.x = armLift
        barbellGroup.position.set(
          tremor * 0.5,
          (5.2 + effort * 6.0) * VOXEL_SIZE,
          (9.4 - effort * 1.0) * VOXEL_SIZE
        )
        barbellGroup.rotation.z = tremor * 1.4

        if (localT >= 0.48 && lastRepIndex < repIdx) {
          lastRepIndex = repIdx
          particles.spawnSweat(6.5 * VOXEL_SIZE, 20.0 * VOXEL_SIZE, 1.5 * VOXEL_SIZE, 2)
        }
      } else {
        barbellGroup.visible = false
        if (!spawnedExhaleSweat) {
          spawnedExhaleSweat = true
          particles.spawnSweat(6.5 * VOXEL_SIZE, 20.0 * VOXEL_SIZE, 1.5 * VOXEL_SIZE, 3)
        }
        const pantT = (actionTimer - 2.0) / (duration - 2.0)
        const pant = Math.sin(pantT * Math.PI * 4)
        torso.rotation.x = 0.22 * (1 - pantT * 0.6) + pant * 0.04
        headGroup.rotation.x = 0.18 * (1 - pantT * 0.6)
        lowerJaw.rotation.x = 0.18 + Math.max(0, pant) * 0.16
      }
      return
    }

    if (currentAction === 'attack') {
      if (actionTimer >= duration) {
        finishAction()
        return
      }
      if (actionTimer < 0.3) {
        const p = actionTimer / 0.3
        bodyRoot.position.z = -0.14 * p
        torso.rotation.y = -0.32 * p
        rightArm.rotation.x = -1.3 * p
        lowerJaw.rotation.x = 0.28 * p
      } else if (actionTimer < 0.9) {
        const p = (actionTimer - 0.3) / 0.6
        const lunge = Math.sin(Math.min(1, p * 1.4) * Math.PI * 0.5)
        bodyRoot.position.z = -0.14 + 0.56 * lunge
        torso.rotation.y = -0.32 + 0.68 * p
        torso.rotation.x = 0.2 * Math.sin(p * Math.PI)
        headGroup.rotation.x = 0.24 * Math.sin(p * Math.PI)
        rightArm.rotation.x = -1.3 + 2.0 * p
        leftArm.rotation.x = -0.9 * p
        if (p >= 0.45 && lastAttackHit < 0) {
          lastAttackHit = 0
          particles.spawnSlashSparks(-1, 3.0 * VOXEL_SIZE, 12.0 * VOXEL_SIZE, 11.5 * VOXEL_SIZE)
        }
      } else {
        const ease = 1 - (actionTimer - 0.9) / (duration - 0.9)
        bodyRoot.position.z = 0.42 * ease
        torso.rotation.y = 0.36 * ease
      }
      return
    }

    if (currentAction === 'defend') {
      if (actionTimer >= duration) {
        finishAction()
        return
      }
      const enter = Math.min(1, actionTimer / 0.3)
      const exit = actionTimer > 1.95 ? Math.max(0, 1 - (actionTimer - 1.95) / (duration - 1.95)) : 1
      const guard = Math.min(enter, exit)

      bodyRoot.position.y = -0.1 * guard
      leftLeg.rotation.x = -0.15 * guard
      rightLeg.rotation.x = -0.15 * guard
      torso.rotation.x = 0.1 * guard
      headGroup.rotation.x = 0.18 * guard
      leftArm.rotation.x = -1.15 * guard
      rightArm.rotation.x = -1.15 * guard
      leftArm.rotation.z = -0.52 * guard
      rightArm.rotation.z = 0.52 * guard

      if (actionTimer >= 0.15 && actionTimer <= 2.15) {
        const popT = Math.min(1, (actionTimer - 0.15) / 0.22)
        const pulse = 1 + Math.sin(actionTimer * 10) * 0.04
        const sScale = Math.min(popT * 1.06, exit) * pulse
        shieldGroup.visible = sScale > 0.02
        shieldGroup.scale.setScalar(Math.max(0, sScale))
        shieldSparkTimer += safeDt
        if (shieldSparkTimer >= 0.25 && actionTimer < 1.9) {
          shieldSparkTimer = 0
          particles.spawnShieldSparks(13.0 * VOXEL_SIZE, 12.4 * VOXEL_SIZE)
        }
      } else {
        shieldGroup.visible = false
        shieldGroup.scale.setScalar(0)
      }
      return
    }

    if (currentAction === 'special') {
      if (actionTimer >= duration) {
        finishAction()
        return
      }
      if (actionTimer < 0.75) {
        const p = actionTimer / 0.75
        torso.rotation.x = -0.22 * p
        headGroup.rotation.x = -0.18 * p
        lowerJaw.rotation.x = 0.58 * p
        const fScale = Math.min(1.32, p * 1.38)
        megaFlameGroup.visible = fScale > 0.02
        megaFlameGroup.scale.setScalar(fScale)
        megaFlameGroup.position.set(0, 16.5 * VOXEL_SIZE, 11.8 * VOXEL_SIZE)
        megaFlameGroup.rotation.x += safeDt * 7
        megaFlameGroup.rotation.y += safeDt * 9
        fireTrailTimer += safeDt
        if (fireTrailTimer >= 0.18) {
          fireTrailTimer = 0
          particles.spawnEnergyParticles(16.5 * VOXEL_SIZE, 12.0 * VOXEL_SIZE, 2, flameColors, false)
        }
      } else if (actionTimer < 1.9) {
        const p = (actionTimer - 0.75) / (1.9 - 0.75)
        const lunge = Math.sin(Math.min(1, p * 1.6) * Math.PI * 0.5)
        torso.rotation.x = -0.22 + 0.48 * lunge
        headGroup.rotation.x = -0.18 + 0.28 * lunge
        lowerJaw.rotation.x = 0.58 * (1 - p * 0.55)
        const fireZ = (11.8 + p * 14.5) * VOXEL_SIZE
        megaFlameGroup.visible = true
        megaFlameGroup.scale.setScalar(1.25 - p * 0.25)
        megaFlameGroup.position.set(0, (16.5 - p * 1.0) * VOXEL_SIZE, fireZ)
        megaFlameGroup.rotation.x += safeDt * 14
        megaFlameGroup.rotation.y += safeDt * 12
        fireTrailTimer += safeDt
        if (fireTrailTimer >= 0.09) {
          fireTrailTimer = 0
          particles.spawnEnergyParticles(16.0 * VOXEL_SIZE, fireZ, 3, flameColors, false)
        }
      } else {
        if (!fireBurstDone) {
          fireBurstDone = true
          particles.spawnEnergyParticles(15.5 * VOXEL_SIZE, 25 * VOXEL_SIZE, 8, flameColors, true)
        }
        megaFlameGroup.visible = false
        megaFlameGroup.scale.setScalar(0)
        const ease = 1 - (actionTimer - 1.9) / (duration - 1.9)
        torso.rotation.x = 0.26 * ease
        lowerJaw.rotation.x = 0.25 * ease
      }
      return
    }

    if (currentAction === 'happy') {
      if (actionTimer >= duration) {
        finishAction()
        return
      }
      if (!spawnedHappyBurst) {
        spawnedHappyBurst = true
        particles.spawnJoyBurst(21.5 * VOXEL_SIZE)
      }
      const bounce = Math.abs(Math.sin((actionTimer / duration) * Math.PI * 2))
      bodyRoot.position.y = bounce * 0.22
      leftArm.rotation.x = -1.0 - Math.sin(actionTimer * 14) * 0.32
      rightArm.rotation.x = -1.0 + Math.sin(actionTimer * 14) * 0.32
      lowerJaw.rotation.x = 0.18 + bounce * 0.14
      tail.rotation.y = Math.sin(actionTimer * 20) * 0.38
      return
    }

    if (currentAction === 'rest') {
      if (!isResting && actionTimer >= duration) {
        currentAction = 'idle'
        resetPose()
        return
      }
      sleepSpawnTimer += safeDt
      if (sleepSpawnTimer >= 0.75) {
        sleepSpawnTimer = 0
        particles.spawn(
          0.3,
          21.5 * VOXEL_SIZE,
          0.2,
          0.12,
          0.65,
          0.08,
          PROP_PALETTE.sleepBlue,
          1.1,
          0.15,
          0.9
        )
      }
      const breathe = Math.sin(actionTimer * 2.1)
      bodyRoot.position.y = -0.06
      torso.rotation.x = 0.14 + breathe * 0.03
      headGroup.rotation.x = 0.24 + breathe * 0.05
    }
  }

  const dispose = () => {
    particles.dispose()
    root.traverse((obj) => {
      if (obj instanceof THREE.Mesh && obj.parent !== particles.group) {
        obj.geometry.dispose()
      }
    })
    material.dispose()
    shieldMaterial.dispose()
    megaFlameMaterial.dispose()
  }

  return {
    root,
    update,
    playAction,
    setResting,
    getCurrentAction: () => currentAction,
    getDebugState: () => ({
      action: currentAction,
      jawAngle: lowerJaw.rotation.x,
      meatScale: meatGroup.visible ? meatGroup.scale.x : 0,
      shieldScale: shieldGroup.visible ? shieldGroup.scale.x : 0,
      fireballScale: megaFlameGroup.visible ? megaFlameGroup.scale.x : 0,
      barbellVisible: barbellGroup.visible,
      bodyZ: bodyRoot.position.z,
    }),
    dispose,
  }
}
