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

const VOXEL_SIZE = 0.088
const PROP_VOXEL_SIZE = 0.115

const PALETTE = {
  orange: '#F58B20',
  orangeLight: '#FFA83E',
  orangeDark: '#D86E0E',
  wingInner: '#FDBA74',
  cream: '#FFF6E6',
  creamShadow: '#F2DFC0',
  cheek: '#FDA4AF',
  nose: '#C2590A',
  eyeBlue: '#1D4ED8',
  eyeSky: '#38BDF8',
  lash: '#1E293B',
  pupil: '#0F172A',
  white: '#FFFFFF',
  mouthDark: '#8E2B2B',
  mouthSmile: '#E14B68',
  tongue: '#FB7185',
} as const

function isInsidePatamonBody(x: number, y: number, z: number): boolean {
  const dx = x / 6.3
  const dy = (y - 6.5) / 5.3
  const dz = (z - 0.1) / 7.1
  return dx * dx + dy * dy + dz * dz <= 1.0
}

function buildPatamonBodyMesh(material: THREE.Material): THREE.Mesh {
  const g = new VoxelGrid()
  const maxZByXY = new Map<string, number>()

  for (let x = -6; x <= 6; x++) {
    for (let y = 2; y <= 12; y++) {
      let maxZ = -99
      for (let z = -7; z <= 7; z++) {
        if (!isInsidePatamonBody(x, y, z)) continue
        if (z > maxZ) maxZ = z

        // Classic Patamon coat: orange top/back, cream rounded face & chubby belly
        const isCreamBelly = z >= 1 && y <= 6
        const isCreamFace = z >= 4 && y <= 8 && !(Math.abs(x) <= 1 && y >= 7)
        let color: string = PALETTE.orange

        if (isCreamBelly || isCreamFace) {
          color = y <= 3 ? PALETTE.creamShadow : PALETTE.cream
        } else if (y >= 10) {
          color = PALETTE.orangeLight
        } else if (z <= -4 || y <= 3) {
          color = PALETTE.orangeDark
        }

        g.set(x, y, z, color)
      }
      if (maxZ > -99) {
        maxZByXY.set(`${x},${y}`, maxZ)
      }
    }
  }

  // Carve mouth pocket at (x: -1..1, y: 4, z: maxZ - 1..maxZ) so lowerJaw sits flush in front
  for (let x = -1; x <= 1; x++) {
    const mz = maxZByXY.get(`${x},4`)
    if (mz !== undefined) {
      g.clear(x, 4, mz)
      g.clear(x, 4, mz - 1)
      g.set(x, 4, mz - 2, PALETTE.mouthDark)
    }
  }

  // Delicate tiny nose (1 voxel on front curvature, no protruding snout)
  const noseZ = maxZByXY.get('0,6') ?? 6
  g.set(0, 6, noseZ, PALETTE.nose)

  // Large cute front-facing blue eyes following the rounded cheek curvature
  for (const side of [-1, 1] as const) {
    const innerX = side * 2
    const outerX = side * 3
    const eyeCols = [innerX, outerX]

    for (const ex of eyeCols) {
      const z8 = maxZByXY.get(`${ex},8`) ?? 5
      const z7 = maxZByXY.get(`${ex},7`) ?? 6
      const z6 = maxZByXY.get(`${ex},6`) ?? 6

      // Dark lash / brow top row
      g.set(ex, 8, z8, PALETTE.lash)
      // Main eye rows
      if (ex === innerX) {
        g.set(ex, 7, z7, PALETTE.white) // bright specular highlight
        g.set(ex, 6, z6, PALETTE.eyeSky)
      } else {
        g.set(ex, 7, z7, PALETTE.pupil)
        g.set(ex, 6, z6, PALETTE.eyeBlue)
      }
    }

    // Subtle rosy cheek voxel just below outer eye corner
    const cheekX = side * 4
    const cheekZ = maxZByXY.get(`${cheekX},5`) ?? 4
    g.set(cheekX, 5, cheekZ, PALETTE.cheek)
  }

  // Cute stubby rounded tail at the back
  g.box(-1, 5, -7, 1, 6, -7, PALETTE.orangeDark)
  g.set(0, 6, -8, PALETTE.orangeLight)

  return buildVoxelMesh(g.toCells(), material, VOXEL_SIZE)
}

function buildPatamonLowerJawMesh(material: THREE.Material): THREE.Mesh {
  const g = new VoxelGrid()
  // Cute centered smile flush with cream cheeks (lz=2 aligns with maxZ=6), revealing pink tongue when open
  g.set(-1, 0, 2, PALETTE.cream)
  g.set(0, 0, 2, PALETTE.mouthSmile)
  g.set(1, 0, 2, PALETTE.cream)
  g.box(-1, 0, 1, 1, 0, 1, PALETTE.tongue)
  return buildVoxelMesh(g.toCells(), material, VOXEL_SIZE)
}

function buildPawMesh(material: THREE.Material): THREE.Mesh {
  const g = new VoxelGrid()
  // Compact stubby paw extending up to y=1 so it always connects cleanly into the belly
  g.box(0, -1, 0, 1, 1, 1, PALETTE.orangeDark)
  g.box(0, -2, 0, 1, -2, 1, PALETTE.cream)
  return buildVoxelMesh(g.toCells(), material, VOXEL_SIZE)
}

function buildEarWingMesh(material: THREE.Material, side: 1 | -1): THREE.Mesh {
  const g = new VoxelGrid()
  // Thin, broad bat-like ear-wings with 3 scalloped tips
  // Base attachment into top-side of head
  g.box(0, 0, -1, side * 1, 1, 1, PALETTE.orange)
  g.box(side * 2, 0, -1, side * 3, 1, 1, PALETTE.orangeLight)

  // Leading upper edge sweeping outward, slightly upward and back
  g.box(side * 3, 1, 0, side * 5, 2, 0, PALETTE.orangeLight)
  g.box(side * 5, 2, -1, side * 7, 2, 0, PALETTE.orange)
  g.box(side * 7, 2, -2, side * 9, 3, -1, PALETTE.orangeLight)

  // Thin 1-voxel wing membrane with scalloped trailing edge
  g.box(side * 2, 0, -2, side * 4, 0, -1, PALETTE.wingInner)
  g.box(side * 4, 1, -3, side * 6, 1, -1, PALETTE.orange)
  g.box(side * 6, 2, -3, side * 8, 2, -2, PALETTE.wingInner)

  // 3 distinct scalloped bat-wing tips along back/outer edge
  g.set(side * 3, -1, -3, PALETTE.orangeDark)
  g.set(side * 6, 0, -4, PALETTE.orangeDark)
  g.set(side * 9, 2, -3, PALETTE.orangeDark)
  g.set(side * 9, 3, -2, PALETTE.orangeLight)

  return buildVoxelMesh(g.toCells(), material, VOXEL_SIZE)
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
