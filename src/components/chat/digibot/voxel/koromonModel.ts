import * as THREE from 'three'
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
import { ellipsoid, voxelLine } from './voxelSculpt'

const VOXEL_SIZE = 0.125

// Koromon desenhado em grade 2x mais fina (voxel 0.0625) que os demais
// rigs redondos, para capturar o sorriso e o detalhe dos olhos.
const PALETTE = {
  pink: '#F6B8CE',
  pinkLight: '#FBDCE9',
  pinkMid: '#F29FC0',
  pinkDark: '#E87FA8',
  innerEar: '#F191B6',
  blush: '#F48FB1',
  eyeRed: '#C1272D',
  eyeRedBright: '#E5322D',
  eyeRedDark: '#7F1D1D',
  eyeOutline: '#6B1220',
  pupil: '#14060A',
  white: '#FFFFFF',
  mouthLine: '#8E3350',
  tongue: '#F06A8A',
} as const

/** z da superfície frontal do corpo (elipsoide principal) em (x, y). */
function bodyFrontZ(x: number, y: number): number {
  const main = -1 + 10 * Math.sqrt(Math.max(0, 1 - (x / 11.5) ** 2 - ((y - 9) / 9.5) ** 2))
  const cheek = 9.5 * Math.sqrt(Math.max(0, 1 - (x / 11) ** 2 - ((y - 6) / 7) ** 2))
  return Math.round(Math.max(main, cheek))
}

function buildKoromonHead(): VoxelGrid {
  const g = new VoxelGrid()
  // Corpo redondo e macio, bochechas largas embaixo (silhueta da referência)
  ellipsoid(g, [0, 9, -1], [11.5, 9.5, 10], PALETTE.pink)
  ellipsoid(g, [0, 6, 0], [11, 7, 9.5], PALETTE.pink)
  ellipsoid(g, [0, 1.5, -1], [8.5, 2, 6.5], PALETTE.pinkMid)
  ellipsoid(g, [0, 17.5, -1], [5, 2, 4.5], PALETTE.pink)

  // Olhos grandes ovais vermelhos, canto externo pontudo, íris em gradiente,
  // pupila, brilhos e contorno escuro — o olhar travesso do Koromon.
  for (const side of [-1, 1] as const) {
    const cx = side * 4.5
    // forma amendoada: linhas de cima para baixo (y, meia-largura, deslocamento)
    const rows: Array<[number, number, number]> = [
      [15, 1, 0],
      [14, 2, 0],
      [13, 2.5, 0],
      [12, 2.5, 0],
      [11, 2.5, 0],
      [10, 2, 0],
      [9, 1, 0],
    ]
    for (const [y, half] of rows) {
      for (let dx = -Math.floor(half); dx <= Math.floor(half); dx++) {
        const x = Math.round(cx + dx)
        const edge = Math.abs(dx) >= half - 0.5 || y === 15 || y === 9
        const color = edge
          ? PALETTE.eyeOutline
          : y >= 14
            ? PALETTE.eyeRedDark
            : y >= 11
              ? PALETTE.eyeRed
              : PALETTE.eyeRedBright
        g.set(x, y, bodyFrontZ(x, y), color)
      }
    }
    // canto externo pontudo (marca característica) e pálpebra superior
    const tipX = Math.round(cx + side * 3.5)
    g.set(tipX, 13, bodyFrontZ(tipX, 13), PALETTE.eyeOutline)
    g.set(Math.round(cx + side * 3), 14, bodyFrontZ(Math.round(cx + side * 3), 14), PALETTE.eyeOutline)
    for (let dx = -2; dx <= 2; dx++) {
      const x = Math.round(cx + dx)
      g.set(x, 16, bodyFrontZ(x, 16), PALETTE.pinkDark)
    }
    // pupila vertical + brilhos
    const px = Math.round(cx)
    for (const y of [11, 12, 13]) g.set(px, y, bodyFrontZ(px, y), PALETTE.pupil)
    g.set(px - side, 14, bodyFrontZ(px - side, 14), PALETTE.white)
    g.set(px + side, 10, bodyFrontZ(px + side, 10), PALETTE.white)
    // bochecha rosada
    const bx = side * 9
    g.set(bx, 9, bodyFrontZ(bx, 9), PALETTE.blush)
    g.set(bx, 8, bodyFrontZ(bx, 8), PALETTE.blush)
  }

  // Boca: sorriso simples e fofo em arco, sem dentes e sem interior
  // escuro — a expressão viva fica por conta dos olhos.
  for (let x = -6; x <= 6; x++) {
    const y = 5 + Math.round(2 * (Math.abs(x) / 6) ** 2)
    g.set(x, y, bodyFrontZ(x, y), PALETTE.mouthLine)
  }

  return g
}

function buildKoromonLowerJaw(): VoxelGrid {
  const g = new VoxelGrid()
  // Queixo arredondado sob a boca (coordenadas 2x; âncora do rig inalterada)
  ellipsoid(g, [0, -2, 0], [7, 2.5, 4], PALETTE.pink)
  ellipsoid(g, [0, -3.5, 0.5], [5.5, 1.5, 3.2], PALETTE.pinkMid)
  // língua visível ao abrir
  g.box(-3, 0, 0, 3, 0, 3, PALETTE.tongue)
  return g
}

function buildEar(side: 1 | -1): VoxelGrid {
  const g = new VoxelGrid()
  // Orelha-fita longa e ondulada saindo do topo da cabeça, ponta afiada,
  // face interna rosa mais escura (folha de referência do Adventure).
  const path: Array<[number, number, number, number]> = [
    // x, y, z, meia-largura da fita
    [0, -2, 0, 2],
    [side * 1, 1, 0, 2],
    [side * 2, 4, -0.5, 2],
    [side * 4, 7, -1, 2],
    [side * 7, 8, -1.5, 1.5],
    [side * 9, 7, -2, 1.5],
    [side * 11, 9, -2, 1],
    [side * 13, 12, -2, 1],
    [side * 14, 15, -2, 0],
  ]
  for (let i = 0; i < path.length - 1; i++) {
    const [x0, y0, z0, w0] = path[i]
    const [x1, y1, z1, w1] = path[i + 1]
    const steps = Math.max(2, Math.ceil(2 * Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0))))
    for (let sIdx = 0; sIdx <= steps; sIdx++) {
      const t = sIdx / steps
      const x = x0 + (x1 - x0) * t
      const y = y0 + (y1 - y0) * t
      const z = Math.round(z0 + (z1 - z0) * t)
      const w = w0 + (w1 - w0) * t
      // fita fina: largura perpendicular ao caminho no plano xy, 2 de espessura
      const dx = x1 - x0
      const dy = y1 - y0
      const len = Math.hypot(dx, dy) || 1
      const nx = -dy / len
      const ny = dx / len
      for (let o = -w; o <= w; o += 0.5) {
        const vx = Math.round(x + nx * o)
        const vy = Math.round(y + ny * o)
        const inner = Math.abs(o) < w - 0.5
        g.set(vx, vy, z, inner ? PALETTE.innerEar : PALETTE.pink)
        g.set(vx, vy, z - 1, PALETTE.pinkMid)
      }
    }
  }
  return g
}

export function createKoromonVoxelRig(): VoxelRigController {
  return createRoundVoxelRig({
    body: buildKoromonHead(),
    jaw: buildKoromonLowerJaw(),
    ears: buildEar,
    earName: 'floppy-ear',
    voxelSize: VOXEL_SIZE / 2,
    bubbleColors: ['#FFFFFF', '#F9A8D4', '#EC4899'],
  })
}

interface RoundVoxelDesign {
  body: VoxelGrid
  jaw: VoxelGrid
  ears?: (side: 1 | -1) => VoxelGrid
  earName?: string
  jawName?: string
  crest?: { name: string; grid: VoxelGrid }
  /** Tamanho do voxel das malhas do corpo/mandíbula/orelhas (padrão VOXEL_SIZE).
   *  Grades mais finas (ex.: metade) exigem coordenadas proporcionais nos builders. */
  voxelSize?: number
  /** Elevação extra do corpo para assentar grades finas exatamente no chão. */
  groundLift?: number
  bubbleColors: readonly [string, string, string]
  bubbleTravel?: number
}

export function createRoundVoxelRig(design: RoundVoxelDesign): VoxelRigController {
  const material = createVoxelMaterial()
  const root = new THREE.Group()
  const bodyRoot = new THREE.Group()
  root.add(bodyRoot)

  const meshVoxel = design.voxelSize ?? VOXEL_SIZE
  const groundLift = design.groundLift ?? 0
  const bodyGroup = new THREE.Group()
  bodyGroup.position.set(0, 0.5 * VOXEL_SIZE + groundLift, 0)
  bodyGroup.add(buildVoxelMesh(design.body.toCells(), material, meshVoxel))
  if (design.crest) {
    const crest = buildVoxelMesh(design.crest.grid.toCells(), material, meshVoxel)
    crest.name = design.crest.name
    bodyGroup.add(crest)
  }
  bodyRoot.add(bodyGroup)

  const lowerJaw = new THREE.Group()
  if (design.jawName) lowerJaw.name = design.jawName
  lowerJaw.position.set(0, 2.2 * VOXEL_SIZE, 2.1 * VOXEL_SIZE)
  lowerJaw.add(buildVoxelMesh(design.jaw.toCells(), material, meshVoxel))
  bodyGroup.add(lowerJaw)

  const leftEar = new THREE.Group()
  leftEar.position.set(3.4 * VOXEL_SIZE, 7.6 * VOXEL_SIZE, -0.5 * VOXEL_SIZE)
  if (design.ears) leftEar.add(buildVoxelMesh(design.ears(1).toCells(), material, meshVoxel))
  bodyGroup.add(leftEar)

  const rightEar = new THREE.Group()
  rightEar.position.set(-3.4 * VOXEL_SIZE, 7.6 * VOXEL_SIZE, -0.5 * VOXEL_SIZE)
  if (design.ears) rightEar.add(buildVoxelMesh(design.ears(-1).toCells(), material, meshVoxel))
  bodyGroup.add(rightEar)
  if (design.earName) leftEar.name = rightEar.name = design.earName

  const meatGroup = new THREE.Group()
  meatGroup.position.set(0, 3.8 * VOXEL_SIZE, 9.2 * VOXEL_SIZE)
  meatGroup.visible = false
  meatGroup.scale.set(0, 0, 0)
  const meatMesh = buildMeatMesh(material, VOXEL_SIZE)
  meatMesh.rotation.z = 0.2
  meatGroup.add(meatMesh)
  bodyRoot.add(meatGroup)

  const barbellGroup = new THREE.Group()
  barbellGroup.position.set(0, 10.6 * VOXEL_SIZE, 0.6 * VOXEL_SIZE)
  barbellGroup.visible = false
  barbellGroup.add(buildBarbellMesh(material, VOXEL_SIZE))
  bodyGroup.add(barbellGroup)

  const shieldMaterial = createShieldMaterial()
  const shieldGroup = new THREE.Group()
  shieldGroup.position.set(0, 5.2 * VOXEL_SIZE, 8.2 * VOXEL_SIZE)
  shieldGroup.visible = false
  shieldGroup.scale.set(0, 0, 0)
  shieldGroup.add(buildShieldMesh(shieldMaterial, VOXEL_SIZE))
  bodyRoot.add(shieldGroup)

  const { bubbleColors, bubbleTravel = 12 } = design
  const bubbleMaterial = createEnergyMaterial(bubbleColors[2], 0.88)
  const bubbleGroup = new THREE.Group()
  bubbleGroup.position.set(0, 3.6 * VOXEL_SIZE, 7.2 * VOXEL_SIZE)
  bubbleGroup.visible = false
  bubbleGroup.scale.set(0, 0, 0)
  bubbleGroup.add(
    buildEnergyOrbMesh(bubbleMaterial, VOXEL_SIZE, {
      core: bubbleColors[0],
      mid: bubbleColors[1],
      tip: bubbleColors[2],
    })
  )
  bodyRoot.add(bubbleGroup)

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
  let bubbleTrailTimer = 0
  let bubbleBurstDone = false

  const resetPose = () => {
    bodyRoot.position.set(0, 0, 0)
    bodyRoot.rotation.set(0, 0, 0)
    bodyGroup.position.set(0, 0.5 * VOXEL_SIZE + groundLift, 0)
    bodyGroup.rotation.set(0, 0, 0)
    bodyGroup.scale.set(1, 1, 1)
    lowerJaw.rotation.set(0, 0, 0)
    leftEar.rotation.set(0, 0, 0)
    rightEar.rotation.set(0, 0, 0)
    meatGroup.visible = false
    meatGroup.scale.setScalar(0)
    barbellGroup.visible = false
    barbellGroup.position.set(0, 10.6 * VOXEL_SIZE, 0.6 * VOXEL_SIZE)
    barbellGroup.rotation.set(0, 0, 0)
    shieldGroup.visible = false
    shieldGroup.scale.setScalar(0)
    bubbleGroup.visible = false
    bubbleGroup.scale.setScalar(0)
    bubbleGroup.position.set(0, 3.6 * VOXEL_SIZE, 7.2 * VOXEL_SIZE)
    bubbleGroup.rotation.set(0, 0, 0)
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
    bubbleTrailTimer = 0
    bubbleBurstDone = false
    resetPose()
  }

  const update = (dt: number, elapsed: number) => {
    const safeDt = Math.min(Math.max(dt, 0), 0.1)
    particles.update(safeDt)

    if (currentAction === 'idle') {
      const bounce = Math.abs(Math.sin(elapsed * 2.5))
      bodyRoot.position.y = bounce * 0.05
      bodyGroup.scale.set(1 + (1 - bounce) * 0.025, 1 - (1 - bounce) * 0.03, 1 + (1 - bounce) * 0.025)
      bodyGroup.rotation.y = Math.sin(elapsed * 1.2) * 0.08
      leftEar.rotation.z = -0.15 + Math.sin(elapsed * 3.4) * 0.12
      rightEar.rotation.z = 0.15 - Math.sin(elapsed * 3.4) * 0.12
      lowerJaw.rotation.x = Math.max(0, Math.sin(elapsed * 2.5) * 0.04)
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
        meatGroup.position.set(0, 3.8 * VOXEL_SIZE, 9.2 * VOXEL_SIZE)
        lowerJaw.rotation.x = 0.52 * p
        leftEar.rotation.z = -0.35 * p
        rightEar.rotation.z = 0.35 * p
      } else if (actionTimer < 2.35) {
        const bitePhase = (actionTimer - 0.45) / (2.35 - 0.45)
        const scaled = bitePhase * 3
        const biteIdx = Math.min(2, Math.floor(scaled))
        const localT = scaled - biteIdx

        lowerJaw.rotation.x =
          localT < 0.45
            ? Math.sin((localT / 0.45) * (Math.PI / 2)) * 0.56
            : localT < 0.65
              ? (1 - (localT - 0.45) / 0.2) * 0.56
              : 0.04
        bodyGroup.rotation.x = localT < 0.5 ? 0.12 : -0.05
        leftEar.rotation.z = -0.32 + Math.sin(actionTimer * 16) * 0.14
        rightEar.rotation.z = 0.32 - Math.sin(actionTimer * 16) * 0.14

        if (localT >= 0.52 && lastBiteIndex < biteIdx) {
          lastBiteIndex = biteIdx
          particles.spawnCrumbs(biteIdx, 3.8 * VOXEL_SIZE, 8.6 * VOXEL_SIZE)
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
          3.8 * VOXEL_SIZE + Math.abs(Math.sin(scaled * Math.PI)) * 0.04,
          (9.2 - biteIdx * 0.4) * VOXEL_SIZE
        )
      } else if (actionTimer < duration) {
        meatGroup.visible = false
        meatGroup.scale.setScalar(0)
        lowerJaw.rotation.x = 0.08
        if (!spawnedMealCelebration) {
          spawnedMealCelebration = true
          particles.spawnJoyBurst(10.5 * VOXEL_SIZE)
        }
        const hopT = (actionTimer - 2.35) / (duration - 2.35)
        const jump = Math.sin(hopT * Math.PI)
        bodyRoot.position.y = jump * 0.32
        leftEar.rotation.z = -0.45 * jump
        rightEar.rotation.z = 0.45 * jump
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
        const tremor = Math.sin(actionTimer * 54) * 0.03 * effort

        barbellGroup.visible = true
        // Koromon hoists barbell above head using ears & squashes deeply on each lift
        bodyGroup.scale.set(1 + effort * 0.14, 1 - effort * 0.18, 1 + effort * 0.12)
        bodyRoot.position.x = tremor * 0.4
        bodyGroup.rotation.z = tremor
        leftEar.rotation.z = 0.85 + 0.35 * effort
        rightEar.rotation.z = -0.85 - 0.35 * effort
        lowerJaw.rotation.x = effort > 0.6 ? 0.15 : 0.02

        barbellGroup.position.set(tremor * 0.5, (8.2 + effort * 2.8) * VOXEL_SIZE, 0.8 * VOXEL_SIZE)
        barbellGroup.rotation.z = tremor * 1.4

        if (localT >= 0.48 && lastRepIndex < repIdx) {
          lastRepIndex = repIdx
          particles.spawnSweat(5.8 * VOXEL_SIZE, 9.2 * VOXEL_SIZE, 1.0 * VOXEL_SIZE, 2)
        }
      } else {
        barbellGroup.visible = false
        if (!spawnedExhaleSweat) {
          spawnedExhaleSweat = true
          particles.spawnSweat(5.8 * VOXEL_SIZE, 9.2 * VOXEL_SIZE, 1.0 * VOXEL_SIZE, 3)
        }
        const pantT = (actionTimer - 2.0) / (duration - 2.0)
        const pant = Math.sin(pantT * Math.PI * 4)
        bodyGroup.scale.set(1.06 - pantT * 0.06, 0.92 + pant * 0.04, 1.04)
        bodyGroup.rotation.x = 0.16 * (1 - pantT * 0.5)
        lowerJaw.rotation.x = 0.18 + Math.max(0, pant) * 0.16
        leftEar.rotation.z = 0.15
        rightEar.rotation.z = -0.15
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
        bodyRoot.position.z = -0.16 * p
        bodyGroup.scale.set(1 + 0.12 * p, 1 - 0.16 * p, 1 + 0.12 * p)
        leftEar.rotation.x = -0.4 * p
        rightEar.rotation.x = -0.4 * p
      } else if (actionTimer < 0.95) {
        const p = (actionTimer - 0.3) / 0.65
        const arc = Math.sin(p * Math.PI)
        bodyRoot.position.z = -0.16 + 0.62 * Math.sin(Math.min(1, p * 1.4) * Math.PI * 0.5)
        bodyRoot.position.y = arc * 0.25
        bodyGroup.rotation.x = 0.26 * arc
        lowerJaw.rotation.x = 0.38 * arc
        leftEar.rotation.x = -0.5 * arc
        rightEar.rotation.x = -0.5 * arc
        if (p >= 0.45 && lastAttackHit < 0) {
          lastAttackHit = 0
          particles.spawnSlashSparks(1, 1.5 * VOXEL_SIZE, 4.5 * VOXEL_SIZE, 7.5 * VOXEL_SIZE)
        }
      } else {
        const p = (actionTimer - 0.95) / (duration - 0.95)
        const ease = 1 - p
        bodyRoot.position.z = 0.46 * ease
        bodyGroup.rotation.x = 0.12 * ease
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

      bodyGroup.scale.set(1 + 0.08 * guard, 1 - 0.12 * guard, 1 + 0.08 * guard)
      leftEar.rotation.x = 0.55 * guard
      rightEar.rotation.x = 0.55 * guard
      leftEar.rotation.z = 0.35 * guard
      rightEar.rotation.z = -0.35 * guard

      if (actionTimer >= 0.15 && actionTimer <= 2.15) {
        const popT = Math.min(1, (actionTimer - 0.15) / 0.22)
        const pulse = 1 + Math.sin(actionTimer * 10) * 0.04
        const sScale = Math.min(popT * 1.06, exit) * pulse
        shieldGroup.visible = sScale > 0.02
        shieldGroup.scale.setScalar(Math.max(0, sScale))
        shieldSparkTimer += safeDt
        if (shieldSparkTimer >= 0.25 && actionTimer < 1.9) {
          shieldSparkTimer = 0
          particles.spawnShieldSparks(5.2 * VOXEL_SIZE, 8.4 * VOXEL_SIZE)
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
        bodyGroup.scale.set(1 + 0.14 * p, 1 + 0.08 * p, 1 + 0.14 * p)
        lowerJaw.rotation.x = 0.52 * p
        const bScale = Math.min(1.0, p * 1.08)
        bubbleGroup.visible = bScale > 0.02
        bubbleGroup.scale.setScalar(bScale)
        bubbleGroup.position.set(0, 3.6 * VOXEL_SIZE, 7.2 * VOXEL_SIZE)
        bubbleTrailTimer += safeDt
        if (bubbleTrailTimer >= 0.18) {
          bubbleTrailTimer = 0
          particles.spawnEnergyParticles(3.6 * VOXEL_SIZE, 7.4 * VOXEL_SIZE, 2, bubbleColors, false)
        }
      } else if (actionTimer < 1.9) {
        const p = (actionTimer - 0.75) / (1.9 - 0.75)
        bodyGroup.scale.set(1, 1, 1)
        bodyGroup.rotation.x = 0.16 * Math.sin(p * Math.PI)
        lowerJaw.rotation.x = 0.52 * (1 - p * 0.6)
        const bz = (7.2 + p * bubbleTravel) * VOXEL_SIZE
        bubbleGroup.visible = true
        bubbleGroup.scale.setScalar(1.0 - p * 0.2)
        bubbleGroup.position.set(0, (3.6 + Math.sin(p * Math.PI) * 1.4) * VOXEL_SIZE, bz)
        bubbleGroup.rotation.y += safeDt * 10
        bubbleTrailTimer += safeDt
        if (bubbleTrailTimer >= 0.1) {
          bubbleTrailTimer = 0
          particles.spawnEnergyParticles(4.0 * VOXEL_SIZE, bz, 2, bubbleColors, false)
        }
      } else {
        if (!bubbleBurstDone) {
          bubbleBurstDone = true
          particles.spawnEnergyParticles(
            4.2 * VOXEL_SIZE, (7 + bubbleTravel) * VOXEL_SIZE, 8, bubbleColors, true
          )
        }
        bubbleGroup.visible = false
        bubbleGroup.scale.setScalar(0)
        const p = (actionTimer - 1.9) / (duration - 1.9)
        lowerJaw.rotation.x = 0.2 * (1 - p)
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
        particles.spawnJoyBurst(10.5 * VOXEL_SIZE)
      }
      const t = actionTimer / duration
      const bounce = Math.abs(Math.sin(t * Math.PI * 2))
      bodyRoot.position.y = bounce * 0.28
      leftEar.rotation.z = -0.45 - Math.sin(actionTimer * 16) * 0.25
      rightEar.rotation.z = 0.45 + Math.sin(actionTimer * 16) * 0.25
      lowerJaw.rotation.x = 0.2 + bounce * 0.14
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
          10.8 * VOXEL_SIZE,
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
      bodyGroup.scale.set(1.06 + breathe * 0.03, 0.88 - breathe * 0.02, 1.06 + breathe * 0.03)
      leftEar.rotation.z = 0.18
      rightEar.rotation.z = -0.18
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
    bubbleMaterial.dispose()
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
      fireballScale: bubbleGroup.visible ? bubbleGroup.scale.x : 0,
      barbellVisible: barbellGroup.visible,
      bodyZ: bodyRoot.position.z,
    }),
    dispose,
  }
}
