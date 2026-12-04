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
import {
  ACTION_DURATION,
  type VoxelDigimonAction,
  type VoxelRigController,
  type VoxelRigDebugState,
} from './voxelTypes'

export type { VoxelDigimonAction, VoxelRigController, VoxelRigDebugState }

const VOXEL_SIZE = 0.12

const PALETTE = {
  orange: '#F6B531',
  orangeLight: '#FFCD58',
  orangeDark: '#CB751B',
  eyeGreen: '#2BB85A',
  eyeGreenDark: '#1B783A',
  pupil: '#181A1F',
  white: '#FFFFFF',
  nostril: '#5A2806',
  mouthDark: '#8E2B2B',
  tongue: '#E55C6E',
  claw: '#F5F6FA',
  clawShadow: '#D6DAE6',
} as const

function buildTorsoMesh(material: THREE.Material): THREE.Mesh {
  const g = new VoxelGrid()
  ellipsoid(g, [0, 3.3, -0.6], [3.9, 4.15, 3.7], PALETTE.orange)
  ellipsoid(g, [0, 2.8, 1.3], [3.4, 3.5, 2.7], PALETTE.orangeLight)
  ellipsoid(g, [0, 1, -2.2], [2.8, 2.3, 2.5], PALETTE.orangeDark)
  g.box(-2, 7, -1, 2, 8, 1, PALETTE.orange)
  g.box(-1, 7, -2, 1, 8, 2, PALETTE.orange)
  return buildVoxelMesh(g.toCells(), material, VOXEL_SIZE)
}

function buildHeadUpperMesh(material: THREE.Material): THREE.Mesh {
  const g = new VoxelGrid()
  ellipsoid(g, [0, 4.3, -0.9], [4.4, 3.8, 3.7], PALETTE.orange)
  ellipsoid(g, [0, 3.3, 4.5], [3.7, 2.4, 3.4], PALETTE.orange)
  ellipsoid(g, [0, 4.3, 4.4], [3.25, 1.8, 2.9], PALETTE.orangeLight)
  g.box(-2, 2, 2, 2, 2, 5, PALETTE.mouthDark)
  g.set(-1, 4, 7, PALETTE.nostril)
  g.set(1, 4, 7, PALETTE.nostril)

  for (const side of [-1, 1] as const) {
    const ex = side * 4
    voxelLine(g, [ex, 6, -1], [side * 3, 6, 3], PALETTE.orangeDark, 1)
    ellipsoid(g, [side * 3.45, 4.55, 1.6], [1.05, 1.65, 2.2], PALETTE.pupil)
    g.set(ex, 4, 3, PALETTE.eyeGreenDark)
    g.set(side * 3, 4, 3, PALETTE.eyeGreen)
    g.set(side * 3, 5, 3, PALETTE.white)
    g.set(ex, 4, 0, PALETTE.eyeGreenDark)
    g.set(ex, 3, 1, PALETTE.eyeGreen)
    g.set(ex, 3, 2, PALETTE.eyeGreen)
    g.set(ex, 5, 1, PALETTE.eyeGreen)
    g.set(ex, 4, 1, PALETTE.pupil)
    g.set(ex, 5, 2, PALETTE.white)
    g.set(ex, 4, 2, PALETTE.eyeGreen)
  }

  return buildVoxelMesh(g.toCells(), material, VOXEL_SIZE)
}

function buildLowerJawMesh(material: THREE.Material): THREE.Mesh {
  const g = new VoxelGrid()
  g.box(-3, -1, 0, 3, 0, 5, PALETTE.orangeDark)
  g.box(-2, -1, 6, 2, 0, 6, PALETTE.orange)
  g.box(-2, 0, 1, 2, 0, 4, PALETTE.mouthDark)
  g.box(-1, 0, 2, 1, 0, 5, PALETTE.tongue)
  return buildVoxelMesh(g.toCells(), material, VOXEL_SIZE)
}

function buildArmMesh(material: THREE.Material, side: 1 | -1): THREE.Mesh {
  const g = new VoxelGrid()
  g.box(0, -1, -1, side * 1, 0, 1, PALETTE.orange)
  g.box(side * 1, -3, 0, side * 2, -1, 2, PALETTE.orange)
  g.box(side * 1, -3, 2, side * 2, -1, 3, PALETTE.orangeLight)
  g.set(side * 1, -1, 4, PALETTE.claw)
  g.set(side * 2, -2, 4, PALETTE.claw)
  g.set(side * 1, -3, 4, PALETTE.clawShadow)
  return buildVoxelMesh(g.toCells(), material, VOXEL_SIZE)
}

function buildLegMesh(material: THREE.Material): THREE.Mesh {
  const g = new VoxelGrid()
  g.box(-1, -3, -1, 1, 0, 1, PALETTE.orange)
  g.box(-1, -1, -1, 1, 0, 1, PALETTE.orangeDark)
  g.box(-2, -5, -1, 2, -4, 2, PALETTE.orange)
  g.box(-2, -4, 0, 2, -4, 2, PALETTE.orangeLight)
  g.box(-2, -5, 3, -2, -5, 4, PALETTE.claw)
  g.box(0, -5, 3, 0, -5, 4, PALETTE.claw)
  g.box(2, -5, 3, 2, -5, 4, PALETTE.claw)
  return buildVoxelMesh(g.toCells(), material, VOXEL_SIZE)
}

function buildTailMesh(material: THREE.Material): THREE.Mesh {
  const g = new VoxelGrid()
  ellipsoid(g, [0, 0.2, -1], [2.4, 1.9, 2.6], PALETTE.orangeDark)
  voxelLine(g, [0, 0, -2], [0, 0, -5], PALETTE.orange, 1.5)
  voxelLine(g, [0, 0, -5], [0, 1, -7], PALETTE.orangeLight, 1.1)
  g.set(0, 2, -8, PALETTE.orangeLight)
  return buildVoxelMesh(g.toCells(), material, VOXEL_SIZE)
}

/**
 * Creates the articulated 3D voxel rig and procedural animation controller for Agumon.
 */
export function createAgumonVoxelRig(): VoxelRigController {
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
  torso.add(buildTorsoMesh(material))
  bodyRoot.add(torso)

  const tail = new THREE.Group()
  tail.position.set(0, 1.5 * VOXEL_SIZE, -2.5 * VOXEL_SIZE)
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
  headGroup.add(named(buildHeadUpperMesh(material), 'rounded-dinosaur-muzzle'))
  torso.add(headGroup)

  const lowerJaw = new THREE.Group()
  lowerJaw.position.set(0, 1.5 * VOXEL_SIZE, 0.9 * VOXEL_SIZE)
  lowerJaw.add(buildLowerJawMesh(material))
  headGroup.add(lowerJaw)

  const meatGroup = new THREE.Group()
  meatGroup.position.set(0, 12.2 * VOXEL_SIZE, 11.4 * VOXEL_SIZE)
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

  const fireballMaterial = createEnergyMaterial('#EA580C')
  const fireballGroup = new THREE.Group()
  fireballGroup.position.set(0, 13.6 * VOXEL_SIZE, 9.8 * VOXEL_SIZE)
  fireballGroup.visible = false
  fireballGroup.scale.set(0, 0, 0)
  fireballGroup.add(
    buildEnergyOrbMesh(fireballMaterial, VOXEL_SIZE, {
      core: PROP_PALETTE.fireCore,
      mid: PROP_PALETTE.fireMid,
      tip: PROP_PALETTE.fireTip,
    })
  )
  bodyRoot.add(fireballGroup)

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
    fireballGroup.visible = false
    fireballGroup.scale.setScalar(0)
    fireballGroup.position.set(0, 13.6 * VOXEL_SIZE, 9.8 * VOXEL_SIZE)
    fireballGroup.rotation.set(0, 0, 0)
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

  const fireColors: readonly [string, string, string] = [
    PROP_PALETTE.fireTip,
    PROP_PALETTE.fireMid,
    PROP_PALETTE.fireCore,
  ]

  const update = (dt: number, elapsed: number) => {
    const safeDt = Math.min(Math.max(dt, 0), 0.1)
    particles.update(safeDt)

    if (currentAction === 'idle') {
      const breath = Math.sin(elapsed * 2.6)
      torso.position.y = legY + breath * 0.018
      torso.rotation.x = breath * 0.025
      headGroup.rotation.x = -breath * 0.035
      headGroup.rotation.y = Math.sin(elapsed * 1.1) * 0.07
      lowerJaw.rotation.x = Math.max(0, Math.sin(elapsed * 2.6) * 0.03)
      leftArm.rotation.x = Math.sin(elapsed * 2.2) * 0.1 - 0.12
      rightArm.rotation.x = -Math.sin(elapsed * 2.2) * 0.1 - 0.12
      leftArm.rotation.z = 0.08
      rightArm.rotation.z = -0.08
      tail.rotation.y = Math.sin(elapsed * 4.2) * 0.22
      tail.rotation.x = 0.08 + Math.cos(elapsed * 2.6) * 0.04
      meatGroup.visible = false
      meatGroup.scale.setScalar(0)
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
        meatGroup.position.set(0, 12.2 * VOXEL_SIZE, 11.4 * VOXEL_SIZE)
        meatGroup.rotation.y = Math.sin(p * Math.PI) * 0.25

        torso.rotation.x = 0.12 * p
        headGroup.rotation.x = 0.1 * p
        lowerJaw.rotation.x = 0.48 * p
        leftArm.rotation.x = -0.85 * p
        rightArm.rotation.x = -0.85 * p
        leftArm.rotation.z = 0.35 * p
        rightArm.rotation.z = -0.35 * p
        tail.rotation.y = Math.sin(actionTimer * 16) * 0.32
      } else if (actionTimer < 2.35) {
        const bitePhase = (actionTimer - 0.45) / (2.35 - 0.45)
        const scaled = bitePhase * 3
        const biteIdx = Math.min(2, Math.floor(scaled))
        const localT = scaled - biteIdx

        const jawOpen =
          localT < 0.45
            ? Math.sin((localT / 0.45) * (Math.PI / 2)) * 0.54
            : localT < 0.65
              ? (1 - (localT - 0.45) / 0.2) * 0.54
              : 0.04
        lowerJaw.rotation.x = jawOpen
        headGroup.rotation.x = 0.14 + (localT < 0.5 ? 0.12 : -0.06)
        torso.rotation.x = 0.16 + Math.sin(scaled * Math.PI) * 0.06

        if (localT >= 0.52 && lastBiteIndex < biteIdx) {
          lastBiteIndex = biteIdx
          particles.spawnCrumbs(biteIdx, 12.2 * VOXEL_SIZE, 10.6 * VOXEL_SIZE)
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
          12.0 * VOXEL_SIZE + Math.abs(Math.sin(scaled * Math.PI)) * 0.04,
          (11.4 - biteIdx * 0.4) * VOXEL_SIZE
        )
        meatGroup.rotation.z = Math.sin(actionTimer * 14) * 0.15

        leftArm.rotation.x = -0.9 + Math.sin(actionTimer * 14) * 0.18
        rightArm.rotation.x = -0.9 - Math.sin(actionTimer * 14) * 0.18
        leftArm.rotation.z = 0.28
        rightArm.rotation.z = -0.28
        tail.rotation.y = Math.sin(actionTimer * 18) * 0.36
      } else if (actionTimer < duration) {
        meatGroup.visible = false
        meatGroup.scale.setScalar(0)
        lowerJaw.rotation.x = 0.08
        if (!spawnedMealCelebration) {
          spawnedMealCelebration = true
          particles.spawnJoyBurst(16.5 * VOXEL_SIZE)
        }
        const hopT = (actionTimer - 2.35) / (duration - 2.35)
        const jump = Math.sin(hopT * Math.PI)
        bodyRoot.position.y = jump * 0.28
        torso.rotation.x = -0.08 * jump
        headGroup.rotation.x = -0.14 * jump
        leftArm.rotation.x = -1.2 * jump - 0.2
        rightArm.rotation.x = -1.2 * jump - 0.2
        leftArm.rotation.z = 0.45 * jump + 0.1
        rightArm.rotation.z = -0.45 * jump - 0.1
        leftLeg.rotation.x = 0.25 * jump
        rightLeg.rotation.x = 0.25 * jump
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
        const repDuration = 0.5
        const repIdx = Math.min(3, Math.floor(actionTimer / repDuration))
        const localT = (actionTimer - repIdx * repDuration) / repDuration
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
        leftArm.rotation.z = 0.12
        rightArm.rotation.z = -0.12

        barbellGroup.position.set(
          tremor * 0.5,
          (4.2 + effort * 5.2) * VOXEL_SIZE,
          (6.2 - effort * 1.4) * VOXEL_SIZE
        )
        barbellGroup.rotation.z = tremor * 1.4
        tail.rotation.x = 0.18
        tail.rotation.y = Math.sin(actionTimer * 10) * 0.06

        if (localT >= 0.48 && lastRepIndex < repIdx) {
          lastRepIndex = repIdx
          particles.spawnSweat(5.2 * VOXEL_SIZE, 16.5 * VOXEL_SIZE, 1.5 * VOXEL_SIZE, 2)
        }
      } else {
        barbellGroup.visible = false
        if (!spawnedExhaleSweat) {
          spawnedExhaleSweat = true
          particles.spawnSweat(5.2 * VOXEL_SIZE, 16.5 * VOXEL_SIZE, 1.5 * VOXEL_SIZE, 3)
        }
        const pantT = (actionTimer - 2.0) / (duration - 2.0)
        const pant = Math.sin(pantT * Math.PI * 4)
        bodyRoot.position.y = -0.05 * (1 - pantT)
        torso.rotation.x = 0.22 * (1 - pantT * 0.6) + pant * 0.04
        headGroup.rotation.x = 0.18 * (1 - pantT * 0.6) - pant * 0.05
        lowerJaw.rotation.x = 0.18 + Math.max(0, pant) * 0.16
        leftArm.rotation.x = 0.18
        rightArm.rotation.x = 0.18
        tail.rotation.y = Math.sin(actionTimer * 4) * 0.05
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
        bodyRoot.position.y = -0.05 * p
        torso.rotation.y = -0.35 * p
        torso.rotation.x = -0.08 * p
        rightArm.rotation.x = -1.35 * p
        leftArm.rotation.x = 0.25 * p
        lowerJaw.rotation.x = 0.28 * p
        tail.rotation.y = 0.28 * p
      } else if (actionTimer < 0.9) {
        const p = (actionTimer - 0.3) / 0.6
        const lunge = Math.sin(Math.min(1, p * 1.4) * Math.PI * 0.5)
        bodyRoot.position.z = -0.14 + 0.56 * lunge
        bodyRoot.position.y = Math.sin(p * Math.PI) * 0.08
        lowerJaw.rotation.x = 0.32 * (1 - p * 0.5)

        if (p < 0.5) {
          const s1 = p / 0.5
          torso.rotation.y = -0.35 + 0.77 * s1
          torso.rotation.x = 0.18 * s1
          rightArm.rotation.x = -1.35 + 2.1 * s1
          leftArm.rotation.x = -0.9 * s1
          if (s1 >= 0.55 && lastAttackHit < 0) {
            lastAttackHit = 0
            particles.spawnSlashSparks(-1, 2.5 * VOXEL_SIZE, 9.5 * VOXEL_SIZE, 9.5 * VOXEL_SIZE)
          }
        } else {
          const s2 = (p - 0.5) / 0.5
          torso.rotation.y = 0.42 - 0.65 * s2
          torso.rotation.x = 0.18
          leftArm.rotation.x = -0.9 + 1.85 * s2
          rightArm.rotation.x = 0.55 - 0.85 * s2
          if (s2 >= 0.45 && lastAttackHit < 1) {
            lastAttackHit = 1
            particles.spawnSlashSparks(1, 2.5 * VOXEL_SIZE, 9.5 * VOXEL_SIZE, 9.5 * VOXEL_SIZE)
          }
        }
        tail.rotation.y = -torso.rotation.y * 0.8
      } else {
        const p = (actionTimer - 0.9) / (duration - 0.9)
        const ease = 1 - p
        bodyRoot.position.z = 0.42 * ease
        torso.rotation.y = -0.23 * ease
        torso.rotation.x = 0.18 * ease
        leftArm.rotation.x = 0.55 * ease
        rightArm.rotation.x = -0.3 * ease
        lowerJaw.rotation.x = 0.12 * ease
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
      lowerJaw.rotation.x = 0.02
      leftArm.rotation.x = -1.15 * guard
      rightArm.rotation.x = -1.15 * guard
      leftArm.rotation.z = -0.52 * guard
      rightArm.rotation.z = 0.52 * guard
      tail.rotation.y = Math.sin(actionTimer * 3) * 0.06

      if (actionTimer >= 0.15 && actionTimer <= 2.15) {
        const popT = Math.min(1, (actionTimer - 0.15) / 0.22)
        const pulse = 1 + Math.sin(actionTimer * 10) * 0.04
        const sScale = Math.min(popT * 1.06, exit) * pulse
        shieldGroup.visible = sScale > 0.02
        shieldGroup.scale.setScalar(Math.max(0, sScale))
        shieldGroup.position.set(0, 10.5 * VOXEL_SIZE, 10.2 * VOXEL_SIZE)
        shieldGroup.rotation.z = Math.sin(actionTimer * 2.5) * 0.04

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
        torso.rotation.x = -0.22 * p
        headGroup.rotation.x = -0.18 * p
        lowerJaw.rotation.x = 0.56 * p
        leftArm.rotation.x = 0.45 * p
        rightArm.rotation.x = 0.45 * p
        leftArm.rotation.z = 0.38 * p
        rightArm.rotation.z = -0.38 * p

        const fScale = Math.min(1.12, p * 1.18)
        fireballGroup.visible = fScale > 0.02
        fireballGroup.scale.setScalar(fScale)
        fireballGroup.position.set(0, 13.8 * VOXEL_SIZE, 9.6 * VOXEL_SIZE)
        fireballGroup.rotation.x += safeDt * 7
        fireballGroup.rotation.y += safeDt * 9

        fireTrailTimer += safeDt
        if (fireTrailTimer >= 0.18) {
          fireTrailTimer = 0
          particles.spawnEnergyParticles(13.6 * VOXEL_SIZE, 9.8 * VOXEL_SIZE, 2, fireColors, false)
        }
      } else if (actionTimer < 1.9) {
        const p = (actionTimer - 0.75) / (1.9 - 0.75)
        const lunge = Math.sin(Math.min(1, p * 1.6) * Math.PI * 0.5)
        torso.rotation.x = -0.22 + 0.48 * lunge
        headGroup.rotation.x = -0.18 + 0.28 * lunge
        lowerJaw.rotation.x = 0.56 * (1 - p * 0.55)
        leftArm.rotation.x = 0.45 - 1.15 * lunge
        rightArm.rotation.x = 0.45 - 1.15 * lunge

        const fireZ = (9.8 + p * 12.2) * VOXEL_SIZE
        fireballGroup.visible = true
        fireballGroup.scale.setScalar(1.05 - p * 0.25)
        fireballGroup.position.set(0, (13.6 - p * 0.8) * VOXEL_SIZE, fireZ)
        fireballGroup.rotation.x += safeDt * 14
        fireballGroup.rotation.y += safeDt * 12

        fireTrailTimer += safeDt
        if (fireTrailTimer >= 0.09) {
          fireTrailTimer = 0
          particles.spawnEnergyParticles(13.4 * VOXEL_SIZE, fireZ, 3, fireColors, false)
        }
      } else {
        if (!fireBurstDone) {
          fireBurstDone = true
          particles.spawnEnergyParticles(13.2 * VOXEL_SIZE, 21 * VOXEL_SIZE, 8, fireColors, true)
        }
        fireballGroup.visible = false
        fireballGroup.scale.setScalar(0)
        const p = (actionTimer - 1.9) / (duration - 1.9)
        const ease = 1 - p
        torso.rotation.x = 0.26 * ease
        headGroup.rotation.x = 0.1 * ease
        lowerJaw.rotation.x = 0.25 * ease
        leftArm.rotation.x = -0.7 * ease
        rightArm.rotation.x = -0.7 * ease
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
        particles.spawnJoyBurst(16.5 * VOXEL_SIZE)
      }
      const t = actionTimer / duration
      const bounce = Math.abs(Math.sin(t * Math.PI * 2))
      bodyRoot.position.y = bounce * 0.26
      headGroup.rotation.z = Math.sin(actionTimer * 8) * 0.12
      lowerJaw.rotation.x = 0.18 + bounce * 0.14
      leftArm.rotation.x = -1.1 - Math.sin(actionTimer * 14) * 0.35
      rightArm.rotation.x = -1.1 + Math.sin(actionTimer * 14) * 0.35
      leftArm.rotation.z = 0.4
      rightArm.rotation.z = -0.4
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
      lowerJaw.rotation.x = 0.02
      leftArm.rotation.x = 0.15
      rightArm.rotation.x = 0.15
      tail.rotation.y = Math.sin(actionTimer * 1.6) * 0.08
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
    fireballMaterial.dispose()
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
      fireballScale: fireballGroup.visible ? fireballGroup.scale.x : 0,
      barbellVisible: barbellGroup.visible,
      bodyZ: bodyRoot.position.z,
    }),
    dispose,
  }
}
