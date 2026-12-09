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

const VOXEL_SIZE = 0.12

// Gabumon desenhado em grade 2x mais fina (voxel 0,06), a partir da folha
// de referência composta do Adventure (frente/lado/costas): pele de
// Garurumon azul-clara com listras azuis onduladas, orelhas longas caídas
// de pontas azuis, chifre amarelo alto com anéis, focinho do capuz com
// nariz preto e presas, olhos vermelhos, barriga azul com símbolo rosa,
// mangas da pele até o chão com garras magenta e cauda amarela.
const FINE = VOXEL_SIZE / 2

const PALETTE = {
  yellow: '#F7C948',
  yellowLight: '#FDE08A',
  yellowDark: '#E0A81E',
  bellyBlue: '#3FA9D9',
  bellyBlueDark: '#2B84B8',
  symbolPink: '#E5447E',
  pelt: '#D9E4F5',
  peltShade: '#B4C6E4',
  peltStripe: '#2E4FA3',
  horn: '#F2C230',
  hornDark: '#D99A16',
  hornLight: '#FBE08A',
  eyeRed: '#C1272D',
  eyeRedBright: '#E5322D',
  eyeOutline: '#2B1214',
  pupil: '#160B06',
  nose: '#1A1A22',
  white: '#FFFFFF',
  mouthDark: '#7E1F1F',
  tongue: '#E87A7A',
  clawMagenta: '#C2185B',
  clawMagentaDark: '#9C1149',
  claw: '#F8FAFC',
  clawShadow: '#CBD5E1',
} as const

function fineMesh(g: VoxelGrid, material: THREE.Material): THREE.Mesh {
  return buildVoxelMesh(g.toCells(), material, FINE)
}

/** Listras azuis onduladas da pele de Garurumon (faixas horizontais). */
function peltColor(x: number, y: number, z: number): string {
  const wave = Math.sin(y * 0.82 + Math.sin(x * 0.45) * 1.1 + z * 0.12)
  if (wave > 0.42) return PALETTE.peltStripe
  if (wave < -0.72) return PALETTE.peltShade
  return PALETTE.pelt
}

/** Pinta um elipsoide de pele já com as listras onduladas. */
function peltEllipsoid(
  g: VoxelGrid,
  c: readonly [number, number, number],
  r: readonly [number, number, number],
  plainFrontZ = Infinity
): void {
  const tmp = new VoxelGrid()
  ellipsoid(tmp, c, r, PALETTE.pelt)
  for (const cell of tmp.toCells()) {
    const color =
      cell.z >= plainFrontZ && cell.y < c[1] + r[1] * 0.45
        ? PALETTE.pelt
        : peltColor(cell.x, cell.y, cell.z)
    g.set(cell.x, cell.y, cell.z, color)
  }
}

/** Recolore a superfície frontal (maior z) de cada (x, y) que casar. */
function paintFront(
  g: VoxelGrid,
  paint: (x: number, y: number) => string | null
): void {
  const front = new Map<string, { x: number; y: number; z: number }>()
  for (const cell of g.toCells()) {
    const key = `${cell.x},${cell.y}`
    const cur = front.get(key)
    if (!cur || cell.z > cur.z) front.set(key, cell)
  }
  for (const cell of front.values()) {
    const color = paint(cell.x, cell.y)
    if (color) g.set(cell.x, cell.y, cell.z, color)
  }
}

function buildTorsoMesh(material: THREE.Material): THREE.Mesh {
  const g = new VoxelGrid()
  // Corpo amarelo rechonchudo sob a pele
  ellipsoid(g, [0, 6, -1], [7, 8.5, 6], PALETTE.yellow)
  ellipsoid(g, [0, 1, 0], [6.5, 5, 5.5], PALETTE.yellow)
  // Barriga azul-ciano oval na frente
  ellipsoid(g, [0, 4.5, 3.5], [5.2, 6.2, 2.8], PALETTE.bellyBlue)
  // Símbolo rosa da barriga: círculo concêntrico em cima, onda embaixo
  paintFront(g, (x, y) => {
    const inBelly = (x / 5.2) ** 2 + ((y - 4.5) / 6.2) ** 2 <= 0.92
    if (!inBelly) return null
    const ring = Math.hypot(x, y - 7.5)
    if (ring < 1.1 || (ring > 2.1 && ring < 3.1)) return PALETTE.symbolPink
    const waveY = 2.2 + Math.sin(x * 1.15) * 0.9
    if (Math.abs(y - waveY) < 0.85 && Math.abs(x) <= 4) return PALETTE.symbolPink
    if (Math.abs(y - (waveY - 2.4)) < 0.7 && Math.abs(x) <= 3) return PALETTE.symbolPink
    return null
  })
  return fineMesh(g, material)
}

function buildPeltMesh(material: THREE.Material): THREE.Mesh {
  const g = new VoxelGrid()
  // Manto da pele cobrindo costas e laterais, caindo até perto do chão
  peltEllipsoid(g, [0, 7, -3.5], [9.2, 9.5, 4.2])
  for (const side of [-1, 1] as const) {
    peltEllipsoid(g, [side * 7, 2, -1], [2.6, 7.5, 4.5])
    // barra inferior serrilhada da pele
    for (let i = 0; i < 4; i++) {
      g.set(side * (5 + i), -5 - (i % 2), -3 + i, PALETTE.peltShade)
    }
  }
  return named(fineMesh(g, material), 'striped-pelt')
}

function buildHeadUpperMesh(material: THREE.Material): THREE.Mesh {
  const g = new VoxelGrid()
  // Rosto amarelo sob o capuz (mandíbula/bochechas)
  ellipsoid(g, [0, 1.5, 3], [6, 4.5, 4.5], PALETTE.yellow)
  // Capuz de pele: crânio + focinho de lobo projetado para a frente
  peltEllipsoid(g, [0, 6.5, -1.5], [8, 7, 7], 4)
  peltEllipsoid(g, [0, 5, 5], [4.6, 3.2, 4.2], 6)
  // Nariz preto na ponta do focinho
  ellipsoid(g, [0, 6.2, 9.2], [1.5, 1.1, 1.1], PALETTE.nose)
  // Presas brancas pendendo da borda do capuz sobre a mandíbula amarela
  for (const fx of [-5, -3, -1, 1, 3, 5]) {
    const len = Math.abs(fx) === 3 ? 4 : 3
    for (let i = 0; i < len; i++) {
      g.set(fx, 2.4 - i, 7.6 - Math.abs(fx) * 0.22, PALETTE.white)
    }
  }
  // Orelhas longas e caídas, pontas azuis (vistas de frente/costas)
  for (const side of [-1, 1] as const) {
    voxelLine(g, [side * 5, 11, -2], [side * 10, 8.5, -2.5], PALETTE.pelt, 2.2)
    voxelLine(g, [side * 10, 8.5, -2.5], [side * 13.5, 5.5, -3], PALETTE.peltStripe, 1.5)
    voxelLine(g, [side * 6, 9.8, -2], [side * 10.5, 7.4, -2.5], PALETTE.peltStripe, 1.0)
  }
  // Chifre amarelo alto com anéis, saindo da testa
  for (let y = 10; y <= 16; y++) {
    const t = (y - 10) / 6
    const r = Math.max(0.55, 2.7 * (1 - t * 0.7))
    const cz = 3 + t * 1.2
    const ring = y % 2 === 0
    ellipsoid(g, [0, y, cz], [r, 0.62, r], ring ? PALETTE.hornDark : PALETTE.horn)
  }
  g.set(0, 17, 4.3, PALETTE.hornLight)
  // Olhos vermelhos grandes nas laterais do focinho, canto externo pontudo
  for (const side of [-1, 1] as const) {
    const cx = side * 5.6
    paintFront(g, (x, y) => {
      const dx = (x - cx) / 2.1
      const dy = (y - 7.4) / 2.6
      const d = dx * dx + dy * dy
      if (d > 1) return null
      if (d > 0.72) return PALETTE.eyeOutline
      return y >= 8 ? PALETTE.eyeRed : PALETTE.eyeRedBright
    })
    // pupila + brilhos sobre a superfície
    paintFront(g, (x, y) => {
      if (x === Math.round(cx) && y >= 7 && y <= 8) return PALETTE.pupil
      if (x === Math.round(cx) - side && y === 9) return PALETTE.white
      if (x === Math.round(cx) + side && y === 6) return PALETTE.white
      return null
    })
    // sobrancelha/canto pontudo da pele sobre o olho
    voxelLine(g, [side * 3.6, 10.2, 4.6], [side * 7.6, 10.6, 3.4], PALETTE.peltStripe, 0.55)
  }
  return fineMesh(g, material)
}

function buildLowerJawMesh(material: THREE.Material): THREE.Mesh {
  const g = new VoxelGrid()
  ellipsoid(g, [0, -3, 2.5], [5.2, 2.4, 4], PALETTE.yellow)
  ellipsoid(g, [0, -4.2, 3], [4.2, 1.4, 3.2], PALETTE.yellowDark)
  // interior da boca + língua (visíveis ao abrir)
  g.box(-3, -1, 0, 3, -1, 4, PALETTE.mouthDark)
  g.box(-2, -1, 2, 2, -1, 5, PALETTE.tongue)
  // dentinhos inferiores subindo nas laterais
  for (const fx of [-4, 4]) g.set(fx, 0, 5.5, PALETTE.white)
  return fineMesh(g, material)
}

function buildArmMesh(material: THREE.Material, side: 1 | -1): THREE.Mesh {
  const g = new VoxelGrid()
  // Manga longa da pele pendendo até o chão, com listras
  peltEllipsoid(g, [side * 2.2, -7, 0], [3.6, 10.5, 3.8])
  peltEllipsoid(g, [side * 2.2, -16, 0.5], [3.9, 3.2, 4])
  // Garras magenta na ponta da manga
  for (const dx of [-2.2, 0, 2.2]) {
    voxelLine(
      g,
      [side * 2.2 + dx, -18, 2.2],
      [side * 2.2 + dx * 1.15, -21.5, 3.6],
      PALETTE.clawMagenta,
      0.85
    )
    g.set(side * 2.2 + dx * 1.15, -22, 3.8, PALETTE.clawMagentaDark)
  }
  return fineMesh(g, material)
}

function buildLegMesh(material: THREE.Material): THREE.Mesh {
  const g = new VoxelGrid()
  // Coxa amarela + pé grande e chato com garras brancas
  ellipsoid(g, [0, -2, -0.5], [3.2, 4.5, 3.4], PALETTE.yellow)
  ellipsoid(g, [0, -8.6, 1.8], [3.6, 2.2, 5], PALETTE.yellow)
  ellipsoid(g, [0, -7.2, 3.4], [3.2, 1.2, 3.4], PALETTE.yellowLight)
  for (const dx of [-2.4, 0, 2.4]) {
    voxelLine(g, [dx, -9.6, 6.2], [dx, -10.4, 8.8], PALETTE.claw, 0.8)
    g.set(dx, -10.6, 9.4, PALETTE.clawShadow)
  }
  return fineMesh(g, material)
}

function buildTailMesh(material: THREE.Material): THREE.Mesh {
  const g = new VoxelGrid()
  // Cauda amarela grossa curvando para cima, espinhos no dorso
  const points: Array<readonly [number, number, number]> = [
    [0, 0, -1],
    [0, 0.5, -6],
    [0, 2, -10.5],
    [0, 4.5, -14],
    [0, 7.5, -16],
  ]
  for (let i = 0; i < points.length - 1; i++) {
    const r = 3.1 - i * 0.55
    voxelLine(g, points[i], points[i + 1], PALETTE.yellow, r)
  }
  for (const [x, y, z] of [[0, 3.4, -7], [0, 5, -11], [0, 7.4, -14.2]] as const) {
    voxelLine(g, [x, y, z], [x, y + 1.8, z - 0.6], PALETTE.yellowDark, 0.55)
  }
  return fineMesh(g, material)
}

/**
 * Creates the articulated 3D voxel rig for Gabumon (Rookie).
 */
export function createGabumonVoxelRig(): VoxelRigController {
  const material = createVoxelMaterial()
  const root = new THREE.Group()
  const bodyRoot = new THREE.Group()
  root.add(bodyRoot)

  const legY = 5.5 * VOXEL_SIZE
  const leftLeg = new THREE.Group()
  leftLeg.position.set(3.0 * VOXEL_SIZE, legY, 0)
  leftLeg.add(buildLegMesh(material))
  bodyRoot.add(leftLeg)

  const rightLeg = new THREE.Group()
  rightLeg.position.set(-3.0 * VOXEL_SIZE, legY, 0)
  rightLeg.add(buildLegMesh(material))
  bodyRoot.add(rightLeg)

  const torso = new THREE.Group()
  torso.position.set(0, legY, 0)
  torso.add(buildTorsoMesh(material), buildPeltMesh(material))
  bodyRoot.add(torso)

  const tail = new THREE.Group()
  tail.position.set(0, 1.8 * VOXEL_SIZE, -2.6 * VOXEL_SIZE)
  tail.add(buildTailMesh(material))
  torso.add(tail)

  const leftArm = new THREE.Group()
  leftArm.position.set(3.2 * VOXEL_SIZE, 5.5 * VOXEL_SIZE, 0.4 * VOXEL_SIZE)
  leftArm.add(buildArmMesh(material, 1))
  torso.add(leftArm)

  const rightArm = new THREE.Group()
  rightArm.position.set(-3.2 * VOXEL_SIZE, 5.5 * VOXEL_SIZE, 0.4 * VOXEL_SIZE)
  rightArm.add(buildArmMesh(material, -1))
  torso.add(rightArm)

  const headGroup = new THREE.Group()
  headGroup.position.set(0, 7.5 * VOXEL_SIZE, 0.5 * VOXEL_SIZE)
  headGroup.add(buildHeadUpperMesh(material))
  torso.add(headGroup)

  const lowerJaw = new THREE.Group()
  lowerJaw.position.set(0, 1.5 * VOXEL_SIZE, 0.9 * VOXEL_SIZE)
  lowerJaw.add(buildLowerJawMesh(material))
  headGroup.add(lowerJaw)

  const meatGroup = new THREE.Group()
  meatGroup.position.set(0, 12.2 * VOXEL_SIZE, 10.6 * VOXEL_SIZE)
  meatGroup.visible = false
  meatGroup.scale.set(0, 0, 0)
  const meatMesh = buildMeatMesh(material, VOXEL_SIZE)
  meatMesh.rotation.z = 0.2
  meatGroup.add(meatMesh)
  bodyRoot.add(meatGroup)

  const barbellGroup = new THREE.Group()
  barbellGroup.position.set(0, 4.2 * VOXEL_SIZE, 6.2 * VOXEL_SIZE)
  barbellGroup.visible = false
  barbellGroup.add(buildBarbellMesh(material, VOXEL_SIZE))
  torso.add(barbellGroup)

  const shieldMaterial = createShieldMaterial()
  const shieldGroup = new THREE.Group()
  shieldGroup.position.set(0, 10.5 * VOXEL_SIZE, 10.2 * VOXEL_SIZE)
  shieldGroup.visible = false
  shieldGroup.scale.set(0, 0, 0)
  shieldGroup.add(buildShieldMesh(shieldMaterial, VOXEL_SIZE))
  bodyRoot.add(shieldGroup)

  const blasterMaterial = createEnergyMaterial('#2563EB')
  const blasterGroup = new THREE.Group()
  blasterGroup.position.set(0, 13.4 * VOXEL_SIZE, 9.2 * VOXEL_SIZE)
  blasterGroup.visible = false
  blasterGroup.scale.set(0, 0, 0)
  blasterGroup.add(
    buildEnergyOrbMesh(blasterMaterial, VOXEL_SIZE, {
      core: '#E0F2FE',
      mid: '#38BDF8',
      tip: '#1D4ED8',
    })
  )
  bodyRoot.add(blasterGroup)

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

  const blasterColors: readonly [string, string, string] = ['#1D4ED8', '#38BDF8', '#E0F2FE']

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
    barbellGroup.position.set(0, 4.2 * VOXEL_SIZE, 6.2 * VOXEL_SIZE)
    barbellGroup.rotation.set(0, 0, 0)
    shieldGroup.visible = false
    shieldGroup.scale.setScalar(0)
    blasterGroup.visible = false
    blasterGroup.scale.setScalar(0)
    blasterGroup.position.set(0, 13.4 * VOXEL_SIZE, 9.2 * VOXEL_SIZE)
    blasterGroup.rotation.set(0, 0, 0)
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
      const breath = Math.sin(elapsed * 2.5)
      torso.position.y = legY + breath * 0.018
      torso.rotation.x = breath * 0.025
      headGroup.rotation.x = -breath * 0.035
      headGroup.rotation.y = Math.sin(elapsed * 1.1) * 0.07
      lowerJaw.rotation.x = Math.max(0, Math.sin(elapsed * 2.5) * 0.03)
      leftArm.rotation.x = Math.sin(elapsed * 2.2) * 0.1 - 0.12
      rightArm.rotation.x = -Math.sin(elapsed * 2.2) * 0.1 - 0.12
      tail.rotation.y = Math.sin(elapsed * 4.2) * 0.22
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
        meatGroup.position.set(0, 12.2 * VOXEL_SIZE, 10.6 * VOXEL_SIZE)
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
        headGroup.rotation.x = 0.14 + (localT < 0.5 ? 0.12 : -0.06)
        torso.rotation.x = 0.16 + Math.sin(scaled * Math.PI) * 0.06

        if (localT >= 0.52 && lastBiteIndex < biteIdx) {
          lastBiteIndex = biteIdx
          particles.spawnCrumbs(biteIdx, 12.2 * VOXEL_SIZE, 10.0 * VOXEL_SIZE)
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
          12.0 * VOXEL_SIZE,
          (10.6 - biteIdx * 0.4) * VOXEL_SIZE
        )
        leftArm.rotation.x = -0.9 + Math.sin(actionTimer * 14) * 0.18
        rightArm.rotation.x = -0.9 - Math.sin(actionTimer * 14) * 0.18
      } else if (actionTimer < duration) {
        meatGroup.visible = false
        meatGroup.scale.setScalar(0)
        lowerJaw.rotation.x = 0.08
        if (!spawnedMealCelebration) {
          spawnedMealCelebration = true
          particles.spawnJoyBurst(17.0 * VOXEL_SIZE)
        }
        const jump = Math.sin(((actionTimer - 2.35) / (duration - 2.35)) * Math.PI)
        bodyRoot.position.y = jump * 0.28
        leftArm.rotation.x = -1.2 * jump - 0.2
        rightArm.rotation.x = -1.2 * jump - 0.2
        tail.rotation.y = Math.sin(actionTimer * 20) * 0.42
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
          (4.2 + effort * 5.2) * VOXEL_SIZE,
          (7.6 - effort * 1.0) * VOXEL_SIZE
        )
        barbellGroup.rotation.z = tremor * 1.4

        if (localT >= 0.48 && lastRepIndex < repIdx) {
          lastRepIndex = repIdx
          particles.spawnSweat(5.0 * VOXEL_SIZE, 16.5 * VOXEL_SIZE, 1.5 * VOXEL_SIZE, 2)
        }
      } else {
        barbellGroup.visible = false
        if (!spawnedExhaleSweat) {
          spawnedExhaleSweat = true
          particles.spawnSweat(5.0 * VOXEL_SIZE, 16.5 * VOXEL_SIZE, 1.5 * VOXEL_SIZE, 3)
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
        torso.rotation.y = -0.35 * p
        rightArm.rotation.x = -1.35 * p
        lowerJaw.rotation.x = 0.28 * p
      } else if (actionTimer < 0.9) {
        const p = (actionTimer - 0.3) / 0.6
        const lunge = Math.sin(Math.min(1, p * 1.4) * Math.PI * 0.5)
        bodyRoot.position.z = -0.14 + 0.56 * lunge
        bodyRoot.position.y = Math.sin(p * Math.PI) * 0.08
        if (p < 0.5) {
          const s1 = p / 0.5
          torso.rotation.y = -0.35 + 0.77 * s1
          rightArm.rotation.x = -1.35 + 2.1 * s1
          if (s1 >= 0.55 && lastAttackHit < 0) {
            lastAttackHit = 0
            particles.spawnSlashSparks(-1, 2.5 * VOXEL_SIZE, 9.5 * VOXEL_SIZE, 9.5 * VOXEL_SIZE)
          }
        } else {
          const s2 = (p - 0.5) / 0.5
          torso.rotation.y = 0.42 - 0.65 * s2
          leftArm.rotation.x = -0.9 + 1.85 * s2
          if (s2 >= 0.45 && lastAttackHit < 1) {
            lastAttackHit = 1
            particles.spawnSlashSparks(1, 2.5 * VOXEL_SIZE, 9.5 * VOXEL_SIZE, 9.5 * VOXEL_SIZE)
          }
        }
      } else {
        const ease = 1 - (actionTimer - 0.9) / (duration - 0.9)
        bodyRoot.position.z = 0.42 * ease
        torso.rotation.y = -0.23 * ease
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
          particles.spawnShieldSparks(10.5 * VOXEL_SIZE, 10.4 * VOXEL_SIZE)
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
        torso.rotation.x = -0.2 * p
        headGroup.rotation.x = -0.16 * p
        lowerJaw.rotation.x = 0.54 * p
        const bScale = Math.min(1.1, p * 1.16)
        blasterGroup.visible = bScale > 0.02
        blasterGroup.scale.setScalar(bScale)
        blasterGroup.position.set(0, 13.4 * VOXEL_SIZE, 9.2 * VOXEL_SIZE)
        blasterGroup.rotation.x += safeDt * 7
        blasterGroup.rotation.y += safeDt * 9
        fireTrailTimer += safeDt
        if (fireTrailTimer >= 0.18) {
          fireTrailTimer = 0
          particles.spawnEnergyParticles(13.4 * VOXEL_SIZE, 9.4 * VOXEL_SIZE, 2, blasterColors, false)
        }
      } else if (actionTimer < 1.9) {
        const p = (actionTimer - 0.75) / (1.9 - 0.75)
        const lunge = Math.sin(Math.min(1, p * 1.6) * Math.PI * 0.5)
        torso.rotation.x = -0.2 + 0.45 * lunge
        lowerJaw.rotation.x = 0.54 * (1 - p * 0.55)
        const bz = (9.2 + p * 12.2) * VOXEL_SIZE
        blasterGroup.visible = true
        blasterGroup.scale.setScalar(1.05 - p * 0.25)
        blasterGroup.position.set(0, (13.4 - p * 0.8) * VOXEL_SIZE, bz)
        blasterGroup.rotation.x += safeDt * 14
        blasterGroup.rotation.y += safeDt * 12
        fireTrailTimer += safeDt
        if (fireTrailTimer >= 0.09) {
          fireTrailTimer = 0
          particles.spawnEnergyParticles(13.2 * VOXEL_SIZE, bz, 3, blasterColors, false)
        }
      } else {
        if (!fireBurstDone) {
          fireBurstDone = true
          particles.spawnEnergyParticles(13.0 * VOXEL_SIZE, 21 * VOXEL_SIZE, 8, blasterColors, true)
        }
        blasterGroup.visible = false
        blasterGroup.scale.setScalar(0)
        const ease = 1 - (actionTimer - 1.9) / (duration - 1.9)
        torso.rotation.x = 0.25 * ease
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
        particles.spawnJoyBurst(17.0 * VOXEL_SIZE)
      }
      const bounce = Math.abs(Math.sin((actionTimer / duration) * Math.PI * 2))
      bodyRoot.position.y = bounce * 0.26
      leftArm.rotation.x = -1.1 - Math.sin(actionTimer * 14) * 0.35
      rightArm.rotation.x = -1.1 + Math.sin(actionTimer * 14) * 0.35
      lowerJaw.rotation.x = 0.18 + bounce * 0.14
      tail.rotation.y = Math.sin(actionTimer * 22) * 0.45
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
          17.5 * VOXEL_SIZE,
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
      const breathe = Math.sin(actionTimer * 2.2)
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
    blasterMaterial.dispose()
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
      fireballScale: blasterGroup.visible ? blasterGroup.scale.x : 0,
      barbellVisible: barbellGroup.visible,
      bodyZ: bodyRoot.position.z,
    }),
    dispose,
  }
}
