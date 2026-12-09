import * as THREE from 'three'
import { named } from './voxelSculpt'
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

// Âncoras/animações seguem na grade original; as malhas foram redesenhadas
// em grade 2x mais fina (voxel 0,044), fiéis à referência composta oficial
// (arte do Reference Book + modelos DSR/Encounters): corpo laranja com
// barriga e focinho creme, olhos azuis enormes e redondos, orelhas-asas de
// morcego gigantes com borda recortada, patas creme com dedinhos escuros.
const VOXEL_SIZE = 0.088
const FINE_VOXEL_SIZE = 0.044
const PROP_VOXEL_SIZE = 0.115

const PALETTE = {
  orange: '#F3921E',
  orangeLight: '#FFB03A',
  orangeDeep: '#D97A16',
  wingInner: '#FFAE3D',
  wingRim: '#FFC966',
  cream: '#FFF3D6',
  creamShadow: '#F5DFB4',
  nose: '#B96A2B',
  eyeDeep: '#0B5FA5',
  eyeBlue: '#0090E8',
  eyeSky: '#4FC3FF',
  eyeOutline: '#14324A',
  pupil: '#06283D',
  white: '#FFFFFF',
  toe: '#3A3A42',
  mouthDark: '#8E2B2B',
  mouthLine: '#C46A3A',
  tongue: '#F27D9B',
  cheek: '#F49B84',
  cheekSoft: '#F8BEA6',
} as const

function buildPatamonBodyMesh(material: THREE.Material): THREE.Mesh {
  const g = new VoxelGrid()

  // Corpo oval alongado (grade fina): centro (0,12,0), raios (12,10,14.5)
  for (let x = -12; x <= 12; x++) {
    for (let y = 2; y <= 22; y++) {
      for (let z = -15; z <= 16; z++) {
        const inBody = (x / 12) ** 2 + ((y - 12) / 10) ** 2 + (z / 14.5) ** 2 <= 1
        const inMuzzle =
          (x / 5) ** 2 + ((y - 9.5) / 3.5) ** 2 + ((z - 11.5) / 3.2) ** 2 <= 1
        if (!inBody && !inMuzzle) continue

        // Laranja em cima, creme embaixo; a fronteira sobe no focinho
        // (referência: rosto laranja, focinho/queixo e barriga creme)
        const frontness = Math.max(0, Math.min(1, z / 14.5))
        const centerFactor = Math.exp(-((x / 6) ** 2))
        const creamBoundary = 9.5 + 3 * frontness * centerFactor
        let color: string
        if (y <= creamBoundary || (inMuzzle && z >= 9)) {
          color = y <= 4 ? PALETTE.creamShadow : PALETTE.cream
        } else if (y >= 19) {
          color = PALETTE.orangeLight
        } else if (y <= 10 && z <= -6) {
          color = PALETTE.orangeDeep
        } else {
          color = PALETTE.orange
        }
        g.set(x, y, z, color)
      }
    }
  }

  // Rabinho triangular curto atrás, apontando para trás/cima
  for (let dz = 0; dz <= 3; dz++) {
    const half = 2 - Math.floor(dz / 2)
    g.box(-half, 11 + dz, -14 - dz, half, 13 + dz - Math.floor(dz / 2), -14 - dz, PALETTE.orange)
  }
  g.set(0, 15, -17, PALETTE.orangeLight)

  // Superfície frontal por (x, y) para pintar rosto e cavar a boca
  const maxZByXY = new Map<string, number>()
  for (const cell of g.toCells()) {
    const key = `${cell.x},${cell.y}`
    const prev = maxZByXY.get(key)
    if (prev === undefined || cell.z > prev) maxZByXY.set(key, cell.z)
  }
  const frontZ = (x: number, y: number) => maxZByXY.get(`${x},${y}`) ?? 0

  // Bochechas levemente rosadas: blush sutil nas laterais do focinho,
  // abaixo dos olhos (pintado antes para os olhos nunca serem cobertos)
  for (const side of [-1, 1] as const) {
    const cx = side * 8.6
    const cy = 9.2
    for (let y = 7; y <= 11; y++) {
      for (let x = Math.round(cx - 3); x <= Math.round(cx + 3); x++) {
        const d = ((x - cx) / 2.1) ** 2 + ((y - cy) / 1.5) ** 2
        if (d > 1 || !maxZByXY.has(`${x},${y}`)) continue
        const color = d <= 0.42 ? PALETTE.cheek : PALETTE.cheekSoft
        const z = frontZ(x, y)
        g.set(x, y, z, color)
        g.set(x, y, z - 1, color)
      }
    }
  }

  // Olhos azuis enormes e redondos: contorno escuro, íris em gradiente,
  // pupila e dois brilhos (detalhe dos modelos DSR/Encounters)
  for (const side of [-1, 1] as const) {
    const cx = side * 6.2
    const cy = 12.8
    for (let y = 8; y <= 17; y++) {
      for (let x = Math.round(cx - 4); x <= Math.round(cx + 4); x++) {
        const d = ((x - cx) / 3.2) ** 2 + ((y - cy) / 4) ** 2
        if (d > 1) continue
        let color: string
        if (d > 0.78) {
          color = PALETTE.eyeOutline
        } else if (((x - cx) / 1.5) ** 2 + ((y - cy + 0.3) / 1.9) ** 2 <= 1) {
          color = PALETTE.pupil
        } else if (y >= cy + 1.5) {
          color = PALETTE.eyeDeep
        } else if (y <= cy - 1.8) {
          color = PALETTE.eyeSky
        } else {
          color = PALETTE.eyeBlue
        }
        const z = frontZ(x, y)
        g.set(x, y, z, color)
        g.set(x, y, z - 1, color)
      }
    }
    // Brilho grande superior e brilho pequeno inferior
    for (const [hx, hy, hr] of [
      [cx - side * 1.1, cy + 1.7, 1.15],
      [cx + side * 1.2, cy - 1.9, 0.7],
    ] as const) {
      for (let y = Math.floor(hy - 1); y <= Math.ceil(hy + 1); y++) {
        for (let x = Math.floor(hx - 1); x <= Math.ceil(hx + 1); x++) {
          if ((x - hx) ** 2 + (y - hy) ** 2 <= hr * hr) {
            g.set(x, y, frontZ(x, y), PALETTE.white)
          }
        }
      }
    }
  }

  // Narizinho discreto no focinho creme
  g.set(0, 10, frontZ(0, 10), PALETTE.nose)

  // Bolso da boca (a mandíbula articulada encaixa rente; interior escuro)
  for (let x = -2; x <= 2; x++) {
    for (const y of [8, 9]) {
      const mz = frontZ(x, y)
      g.clear(x, y, mz)
      g.clear(x, y, mz - 1)
      g.set(x, y, mz - 3, PALETTE.mouthDark)
    }
  }

  return buildVoxelMesh(g.toCells(), material, FINE_VOXEL_SIZE)
}

function buildPatamonLowerJawMesh(material: THREE.Material): THREE.Mesh {
  const g = new VoxelGrid()
  // Queixo creme arredondado com sorriso discreto; língua ao abrir a boca
  // (grade fina; âncora da mandíbula inalterada)
  for (let x = -4; x <= 4; x++) {
    for (let y = -3; y <= 1; y++) {
      for (let z = 0; z <= 8; z++) {
        if ((x / 4) ** 2 + ((y - 0.2) / 2.6) ** 2 + ((z - 4) / 3.6) ** 2 <= 1) {
          g.set(x, y, z, y <= -2 ? PALETTE.creamShadow : PALETTE.cream)
        }
      }
    }
  }
  // Língua sobre o queixo, visível com a boca aberta
  g.box(-2, 0, 3, 2, 0, 6, PALETTE.tongue)
  // Linha do sorriso na frente do queixo
  for (let x = -3; x <= 3; x++) {
    const y = Math.abs(x) >= 3 ? 0 : -1
    g.set(x, y, 8, PALETTE.mouthLine)
  }
  return buildVoxelMesh(g.toCells(), material, FINE_VOXEL_SIZE)
}

function buildPawMesh(material: THREE.Material): THREE.Mesh {
  const g = new VoxelGrid()
  // Patinha creme curta (grade fina; centro x=+1 mantém a simetria das
  // âncoras originais) com dedinhos escuros na frente, como na referência
  for (let x = -2; x <= 4; x++) {
    for (let y = -5; y <= 2; y++) {
      for (let z = -3; z <= 5; z++) {
        if (((x - 1) / 2.7) ** 2 + ((y + 1.6) / 3.4) ** 2 + ((z - 1) / 3.4) ** 2 <= 1) {
          g.set(x, y, z, y <= -4 ? PALETTE.creamShadow : PALETTE.cream)
        }
      }
    }
  }
  for (const tx of [-1, 1, 3]) {
    g.set(tx, -5, 4, PALETTE.toe)
    g.set(tx, -4, 4, PALETTE.toe)
  }
  return buildVoxelMesh(g.toCells(), material, FINE_VOXEL_SIZE)
}

function buildEarWingMesh(material: THREE.Material, side: 1 | -1): THREE.Mesh {
  const g = new VoxelGrid()
  // Orelha-asa de morcego gigante (grade fina): borda de ataque lisa
  // varrendo para cima/fora/trás até a ponta, borda de fuga com recorte
  // côncavo entre dois pontos, membrana laranja-clara e nervuras.
  const span = 23
  for (let u = 0; u <= span; u++) {
    const t = u / span
    const yTop = Math.round(4 + 20 * (1 - Math.exp(-2.4 * t)))
    const scallop = 7 * Math.exp(-(((t - 0.6) / 0.12) ** 2))
    const tipTaper = t > 0.85 ? ((t - 0.85) / 0.15) * 7 : 0
    const yBottom = Math.round(-6 + 32 * t ** 2.6 - scallop + tipTaper)
    const zBase = -Math.round(4 * t)
    for (let y = yBottom; y <= yTop; y++) {
      const v = yTop === yBottom ? 1 : (y - yBottom) / (yTop - yBottom)
      // Face frontal mais clara na membrana inferior; verso mais profundo
      const front = v > 0.82 ? PALETTE.orange : PALETTE.wingInner
      g.set(side * u, y, zBase, front)
      g.set(side * u, y, zBase - 1, v > 0.82 ? PALETTE.orangeDeep : PALETTE.orange)
    }
    // Borda de ataque espessada e clara
    g.set(side * u, yTop, zBase + 1, PALETTE.wingRim)
    g.set(side * u, yTop, zBase, PALETTE.wingRim)
    if (u > 0) g.set(side * u, yTop - 1, zBase + 1, PALETTE.orangeLight)
  }
  // Nervuras da asa na face frontal: da base à ponta e ao ponto do recorte
  const strut = (u1: number, y1: number) => {
    const steps = Math.max(Math.abs(u1), Math.abs(y1 + 4)) * 2
    for (let s = 0; s <= steps; s++) {
      const t = s / steps
      const u = Math.round(u1 * t)
      const y = Math.round(-4 + (y1 + 4) * t)
      const z = -Math.round(4 * (u / span)) + 1
      g.set(side * u, y, z, PALETTE.orangeDeep)
    }
  }
  strut(22, 22)
  strut(10, 2)
  // Base grossa embutida na cabeça
  g.box(0, -5, -1, side * 2, 0, 0, PALETTE.orange)
  return named(buildVoxelMesh(g.toCells(), material, FINE_VOXEL_SIZE), 'membrane-ear')
}

/**
 * Creates the articulated 3D voxel rig for Patamon (Rookie).
 */
export function createPatamonVoxelRig(): VoxelRigController {
  const material = createVoxelMaterial()
  const root = new THREE.Group()
  const bodyRoot = new THREE.Group()
  root.add(bodyRoot)

  // 4 short stubby paws positioned cleanly under belly (bottom rests at y = 0)
  const pawY = 2.5 * VOXEL_SIZE
  const frontLeftPaw = new THREE.Group()
  frontLeftPaw.position.set(2.6 * VOXEL_SIZE, pawY, 2.3 * VOXEL_SIZE)
  frontLeftPaw.add(buildPawMesh(material))
  bodyRoot.add(frontLeftPaw)

  const frontRightPaw = new THREE.Group()
  frontRightPaw.position.set(-3.6 * VOXEL_SIZE, pawY, 2.3 * VOXEL_SIZE)
  frontRightPaw.add(buildPawMesh(material))
  bodyRoot.add(frontRightPaw)

  const backLeftPaw = new THREE.Group()
  backLeftPaw.position.set(2.6 * VOXEL_SIZE, pawY, -3.3 * VOXEL_SIZE)
  backLeftPaw.add(buildPawMesh(material))
  bodyRoot.add(backLeftPaw)

  const backRightPaw = new THREE.Group()
  backRightPaw.position.set(-3.6 * VOXEL_SIZE, pawY, -3.3 * VOXEL_SIZE)
  backRightPaw.add(buildPawMesh(material))
  bodyRoot.add(backRightPaw)

  const bodyGroup = new THREE.Group()
  bodyGroup.position.set(0, 0.5 * VOXEL_SIZE, 0)
  bodyGroup.add(buildPatamonBodyMesh(material))
  bodyRoot.add(bodyGroup)

  // Mouth jaw fits flush into carved chin pocket at (0, 4, 5..6)
  const lowerJaw = new THREE.Group()
  lowerJaw.position.set(0, 4.0 * VOXEL_SIZE, 4.0 * VOXEL_SIZE)
  lowerJaw.add(buildPatamonLowerJawMesh(material))
  bodyGroup.add(lowerJaw)

  const leftEarWing = new THREE.Group()
  leftEarWing.position.set(5.1 * VOXEL_SIZE, 9.4 * VOXEL_SIZE, 0.2 * VOXEL_SIZE)
  leftEarWing.add(buildEarWingMesh(material, 1))
  bodyGroup.add(leftEarWing)

  const rightEarWing = new THREE.Group()
  rightEarWing.position.set(-5.1 * VOXEL_SIZE, 9.4 * VOXEL_SIZE, 0.2 * VOXEL_SIZE)
  rightEarWing.add(buildEarWingMesh(material, -1))
  bodyGroup.add(rightEarWing)

  const meatGroup = new THREE.Group()
  meatGroup.position.set(0, 4.6 * VOXEL_SIZE, 12.8 * VOXEL_SIZE)
  meatGroup.visible = false
  meatGroup.scale.set(0, 0, 0)
  const meatMesh = buildMeatMesh(material, PROP_VOXEL_SIZE)
  meatMesh.rotation.z = 0.2
  meatGroup.add(meatMesh)
  bodyRoot.add(meatGroup)

  const barbellGroup = new THREE.Group()
  barbellGroup.position.set(0, 14.0 * VOXEL_SIZE, 0.6 * VOXEL_SIZE)
  barbellGroup.visible = false
  barbellGroup.add(buildBarbellMesh(material, PROP_VOXEL_SIZE))
  bodyGroup.add(barbellGroup)

  const shieldMaterial = createShieldMaterial()
  const shieldGroup = new THREE.Group()
  shieldGroup.position.set(0, 6.8 * VOXEL_SIZE, 11.8 * VOXEL_SIZE)
  shieldGroup.visible = false
  shieldGroup.scale.set(0, 0, 0)
  shieldGroup.add(buildShieldMesh(shieldMaterial, PROP_VOXEL_SIZE))
  bodyRoot.add(shieldGroup)

  const airShotMaterial = createEnergyMaterial('#38BDF8', 0.92)
  const airShotGroup = new THREE.Group()
  airShotGroup.position.set(0, 4.8 * VOXEL_SIZE, 11.0 * VOXEL_SIZE)
  airShotGroup.visible = false
  airShotGroup.scale.set(0, 0, 0)
  airShotGroup.add(
    buildEnergyOrbMesh(airShotMaterial, PROP_VOXEL_SIZE, {
      core: '#FFFFFF',
      mid: '#BAE6FD',
      tip: '#38BDF8',
    })
  )
  bodyRoot.add(airShotGroup)

  const particles = createVoxelParticlePool(PROP_VOXEL_SIZE, 18)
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
  let airTrailTimer = 0
  let airBurstDone = false

  const airColors: readonly [string, string, string] = ['#FFFFFF', '#BAE6FD', '#38BDF8']

  const resetPose = () => {
    bodyRoot.position.set(0, 0, 0)
    bodyRoot.rotation.set(0, 0, 0)
    bodyGroup.position.set(0, 0.5 * VOXEL_SIZE, 0)
    bodyGroup.rotation.set(0, 0, 0)
    bodyGroup.scale.set(1, 1, 1)
    lowerJaw.rotation.set(0, 0, 0)
    leftEarWing.rotation.set(0, 0, 0)
    rightEarWing.rotation.set(0, 0, 0)
    frontLeftPaw.rotation.set(0, 0, 0)
    frontRightPaw.rotation.set(0, 0, 0)
    backLeftPaw.rotation.set(0, 0, 0)
    backRightPaw.rotation.set(0, 0, 0)
    meatGroup.visible = false
    meatGroup.scale.setScalar(0)
    barbellGroup.visible = false
    barbellGroup.position.set(0, 14.0 * VOXEL_SIZE, 0.6 * VOXEL_SIZE)
    barbellGroup.rotation.set(0, 0, 0)
    shieldGroup.visible = false
    shieldGroup.scale.setScalar(0)
    airShotGroup.visible = false
    airShotGroup.scale.setScalar(0)
    airShotGroup.position.set(0, 4.8 * VOXEL_SIZE, 11.0 * VOXEL_SIZE)
    airShotGroup.rotation.set(0, 0, 0)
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
    airTrailTimer = 0
    airBurstDone = false
    resetPose()
  }

  const update = (dt: number, elapsed: number) => {
    const safeDt = Math.min(Math.max(dt, 0), 0.1)
    particles.update(safeDt)

    if (currentAction === 'idle') {
      const flap = Math.sin(elapsed * 4.8)
      bodyRoot.position.y = 0.12 + Math.sin(elapsed * 2.4) * 0.045
      bodyGroup.rotation.y = Math.sin(elapsed * 1.1) * 0.07
      leftEarWing.rotation.z = flap * 0.28
      rightEarWing.rotation.z = -flap * 0.28
      lowerJaw.rotation.x = 0
      return
    }

    actionTimer += safeDt
    const duration = ACTION_DURATION[currentAction]

    if (currentAction === 'eat') {
      if (actionTimer < 0.45) {
        const p = actionTimer / 0.45
        const pop = p < 0.7 ? (p / 0.7) * 1.08 : 1.08 - ((p - 0.7) / 0.3) * 0.08
        meatGroup.visible = true
        meatGroup.scale.setScalar(Math.max(0.01, pop))
        meatGroup.position.set(0, 4.6 * VOXEL_SIZE, 12.8 * VOXEL_SIZE)
        lowerJaw.rotation.x = 0.52 * p
        leftEarWing.rotation.z = 0.32 * p
        rightEarWing.rotation.z = -0.32 * p
      } else if (actionTimer < 2.35) {
        const scaled = ((actionTimer - 0.45) / (2.35 - 0.45)) * 3
        const biteIdx = Math.min(2, Math.floor(scaled))
        const localT = scaled - biteIdx
        lowerJaw.rotation.x =
          localT < 0.45
            ? Math.sin((localT / 0.45) * (Math.PI / 2)) * 0.56
            : localT < 0.65
              ? (1 - (localT - 0.45) / 0.2) * 0.56
              : 0.04
        bodyGroup.rotation.x = localT < 0.5 ? 0.12 : -0.04
        const flap = Math.sin(actionTimer * 16) * 0.34
        leftEarWing.rotation.z = flap
        rightEarWing.rotation.z = -flap

        if (localT >= 0.52 && lastBiteIndex < biteIdx) {
          lastBiteIndex = biteIdx
          particles.spawnCrumbs(biteIdx, 4.6 * VOXEL_SIZE, 12.0 * VOXEL_SIZE)
        }

        const scaleSteps = [1.0, 0.72, 0.42, 0.0]
        const targetMeatScale =
          biteIdx === 2 && localT >= 0.55
            ? Math.max(0, scaleSteps[2] * (1 - (localT - 0.55) / 0.45))
            : scaleSteps[biteIdx]

        meatGroup.visible = targetMeatScale > 0.02
        meatGroup.scale.setScalar(targetMeatScale)
        meatGroup.position.set(
          Math.sin(actionTimer * 18) * 0.02,
          4.6 * VOXEL_SIZE,
          (12.8 - biteIdx * 0.5) * VOXEL_SIZE
        )
      } else if (actionTimer < duration) {
        meatGroup.visible = false
        meatGroup.scale.setScalar(0)
        lowerJaw.rotation.x = 0.08
        if (!spawnedMealCelebration) {
          spawnedMealCelebration = true
          particles.spawnJoyBurst(13.5 * VOXEL_SIZE)
        }
        const jump = Math.sin(((actionTimer - 2.35) / (duration - 2.35)) * Math.PI)
        bodyRoot.position.y = 0.1 + jump * 0.34
        const flap = Math.sin(actionTimer * 24) * 0.48
        leftEarWing.rotation.z = flap
        rightEarWing.rotation.z = -flap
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
        const tremor = Math.sin(actionTimer * 52) * 0.028 * effort

        barbellGroup.visible = true
        bodyRoot.position.y = -0.04 * effort
        bodyRoot.position.x = tremor * 0.4
        bodyGroup.scale.set(1 + effort * 0.12, 1 - effort * 0.14, 1 + effort * 0.1)
        bodyGroup.rotation.z = tremor
        leftEarWing.rotation.z = 0.48 + 0.42 * effort
        rightEarWing.rotation.z = -0.48 - 0.42 * effort
        lowerJaw.rotation.x = effort > 0.6 ? 0.2 : 0.02

        barbellGroup.position.set(tremor * 0.5, (13.3 + effort * 3.8) * VOXEL_SIZE, 0.8 * VOXEL_SIZE)
        barbellGroup.rotation.z = tremor * 1.4

        if (localT >= 0.48 && lastRepIndex < repIdx) {
          lastRepIndex = repIdx
          particles.spawnSweat(7.2 * VOXEL_SIZE, 12.6 * VOXEL_SIZE, 1.5 * VOXEL_SIZE, 2)
        }
      } else {
        barbellGroup.visible = false
        if (!spawnedExhaleSweat) {
          spawnedExhaleSweat = true
          particles.spawnSweat(7.2 * VOXEL_SIZE, 12.6 * VOXEL_SIZE, 1.5 * VOXEL_SIZE, 3)
        }
        const pantT = (actionTimer - 2.0) / (duration - 2.0)
        const pant = Math.sin(pantT * Math.PI * 4)
        bodyGroup.scale.set(1.05 - pantT * 0.05, 0.92 + pant * 0.04, 1.04)
        bodyGroup.rotation.x = 0.15 * (1 - pantT * 0.6)
        lowerJaw.rotation.x = 0.22 + Math.max(0, pant) * 0.18
        leftEarWing.rotation.z = -0.25
        rightEarWing.rotation.z = 0.25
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
        bodyRoot.position.z = -0.15 * p
        bodyRoot.position.y = 0.14 * p
        leftEarWing.rotation.z = 0.45 * p
        rightEarWing.rotation.z = -0.45 * p
      } else if (actionTimer < 0.95) {
        const p = (actionTimer - 0.3) / 0.65
        const arc = Math.sin(p * Math.PI)
        bodyRoot.position.z = -0.15 + 0.6 * Math.sin(Math.min(1, p * 1.4) * Math.PI * 0.5)
        bodyRoot.position.y = 0.14 + arc * 0.2
        bodyGroup.rotation.x = 0.26 * arc
        leftEarWing.rotation.z = Math.sin(actionTimer * 24) * 0.5
        rightEarWing.rotation.z = -Math.sin(actionTimer * 24) * 0.5
        if (p >= 0.45 && lastAttackHit < 0) {
          lastAttackHit = 0
          particles.spawnSlashSparks(1, 2.0 * VOXEL_SIZE, 6.0 * VOXEL_SIZE, 9.5 * VOXEL_SIZE)
        }
      } else {
        const ease = 1 - (actionTimer - 0.95) / (duration - 0.95)
        bodyRoot.position.z = 0.45 * ease
        bodyGroup.rotation.x = 0.1 * ease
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

      bodyRoot.position.y = 0.04 * guard
      leftEarWing.rotation.y = 0.72 * guard
      rightEarWing.rotation.y = -0.72 * guard
      leftEarWing.rotation.z = -0.35 * guard
      rightEarWing.rotation.z = 0.35 * guard

      if (actionTimer >= 0.15 && actionTimer <= 2.15) {
        const popT = Math.min(1, (actionTimer - 0.15) / 0.22)
        const pulse = 1 + Math.sin(actionTimer * 10) * 0.04
        const sScale = Math.min(popT * 1.06, exit) * pulse
        shieldGroup.visible = sScale > 0.02
        shieldGroup.scale.setScalar(Math.max(0, sScale))
        shieldSparkTimer += safeDt
        if (shieldSparkTimer >= 0.25 && actionTimer < 1.9) {
          shieldSparkTimer = 0
          particles.spawnShieldSparks(6.8 * VOXEL_SIZE, 12.0 * VOXEL_SIZE)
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
        // Air Shot inhale: Patamon puffs up cleanly and opens mouth
        const p = actionTimer / 0.75
        bodyGroup.scale.set(1 + 0.18 * p, 1 + 0.14 * p, 1 + 0.18 * p)
        lowerJaw.rotation.x = 0.52 * p
        leftEarWing.rotation.z = 0.45 * p
        rightEarWing.rotation.z = -0.45 * p
        const aScale = Math.min(1.05, p * 1.12)
        airShotGroup.visible = aScale > 0.02
        airShotGroup.scale.setScalar(aScale)
        airShotGroup.position.set(0, 4.8 * VOXEL_SIZE, 11.0 * VOXEL_SIZE)
        airTrailTimer += safeDt
        if (airTrailTimer >= 0.18) {
          airTrailTimer = 0
          particles.spawnEnergyParticles(4.8 * VOXEL_SIZE, 11.2 * VOXEL_SIZE, 2, airColors, false)
        }
      } else if (actionTimer < 1.9) {
        const p = (actionTimer - 0.75) / (1.9 - 0.75)
        bodyGroup.scale.set(1, 1, 1)
        bodyGroup.rotation.x = 0.16 * Math.sin(p * Math.PI)
        lowerJaw.rotation.x = 0.52 * (1 - p * 0.55)
        const az = (11.0 + p * 15.0) * VOXEL_SIZE
        airShotGroup.visible = true
        airShotGroup.scale.setScalar(1.0 - p * 0.2)
        airShotGroup.position.set(0, 4.8 * VOXEL_SIZE, az)
        airShotGroup.rotation.x += safeDt * 14
        airShotGroup.rotation.y += safeDt * 12
        airTrailTimer += safeDt
        if (airTrailTimer >= 0.09) {
          airTrailTimer = 0
          particles.spawnEnergyParticles(4.8 * VOXEL_SIZE, az, 3, airColors, false)
        }
      } else {
        if (!airBurstDone) {
          airBurstDone = true
          particles.spawnEnergyParticles(4.8 * VOXEL_SIZE, 25.0 * VOXEL_SIZE, 8, airColors, true)
        }
        airShotGroup.visible = false
        airShotGroup.scale.setScalar(0)
        const ease = 1 - (actionTimer - 1.9) / (duration - 1.9)
        bodyGroup.rotation.x = 0.16 * ease
        lowerJaw.rotation.x = 0.2 * ease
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
        particles.spawnJoyBurst(13.5 * VOXEL_SIZE)
      }
      const bounce = Math.abs(Math.sin((actionTimer / duration) * Math.PI * 2))
      bodyRoot.position.y = 0.14 + bounce * 0.3
      const flap = Math.sin(actionTimer * 24) * 0.52
      leftEarWing.rotation.z = flap
      rightEarWing.rotation.z = -flap
      lowerJaw.rotation.x = 0.24 + bounce * 0.16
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
          0.25,
          13.0 * VOXEL_SIZE,
          0.2,
          0.12,
          0.65,
          0.08,
          PROP_PALETTE.sleepBlue,
          1.1,
          0.15,
          0.85
        )
      }
      const breathe = Math.sin(actionTimer * 2.1)
      bodyRoot.position.y = -0.02
      bodyGroup.rotation.x = 0.1 + breathe * 0.03
      leftEarWing.rotation.z = -0.35
      rightEarWing.rotation.z = 0.35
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
    airShotMaterial.dispose()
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
      fireballScale: airShotGroup.visible ? airShotGroup.scale.x : 0,
      barbellVisible: barbellGroup.visible,
      bodyZ: bodyRoot.position.z,
    }),
    dispose,
  }
}
