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

const PALETTE = {
  orange: '#F59B1A',
  orangeLight: '#FFB638',
  orangeDark: '#D4740C',
  stripeBlue: '#2A5198',
  stripeBlueDark: '#233E73',
  helmetBrown: '#76513B',
  helmetLight: '#A37754',
  helmetDark: '#50302D',
  hornCream: '#F4EDE0',
  hornShadow: '#D8CEBA',
  eyeGreen: '#2BB85A',
  eyeGreenDark: '#1B783A',
  pupil: '#181A1F',
  white: '#FFFFFF',
  mouthDark: '#8E2B2B',
  tongue: '#E55C6E',
  claw: '#F5F6FA',
  clawShadow: '#D6DAE6',
} as const

function buildTorsoMesh(material: THREE.Material): THREE.Mesh {
  const g = new VoxelGrid()
  ellipsoid(g, [0, 4.4, -0.6], [4.9, 5.7, 4.7], PALETTE.orange)
  ellipsoid(g, [0, 4.7, 2], [3.9, 4.7, 3.25], PALETTE.orangeLight)
  // Iconic Greymon blue tiger stripes visible from front 3/4, sides & back
  g.box(-4, 2, -1, -4, 3, 2, PALETTE.stripeBlue)
  g.box(4, 2, -1, 4, 3, 2, PALETTE.stripeBlue)
  g.box(-4, 5, -1, -4, 6, 2, PALETTE.stripeBlue)
  g.box(4, 5, -1, 4, 6, 2, PALETTE.stripeBlue)
  g.set(-3, 3, 3, PALETTE.stripeBlue)
  g.set(3, 3, 3, PALETTE.stripeBlue)
  g.set(-3, 6, 3, PALETTE.stripeBlue)
  g.set(3, 6, 3, PALETTE.stripeBlue)
  g.box(-2, 3, -4, 2, 4, -4, PALETTE.stripeBlueDark)
  g.box(-2, 6, -4, 2, 7, -4, PALETTE.stripeBlueDark)
  // Thick neck
  g.box(-3, 9, -2, 3, 10, 2, PALETTE.orange)
  g.box(-2, 9, -3, 2, 10, 3, PALETTE.orange)
  return buildVoxelMesh(g.toCells(), material, VOXEL_SIZE)
}

function buildHeadUpperMesh(material: THREE.Material): THREE.Mesh {
  const g = new VoxelGrid()
  // Brown bone carapace helmet covering top & sides of skull
  ellipsoid(g, [0, 5.5, -0.6], [5.6, 3.85, 5.15], PALETTE.helmetBrown)
  ellipsoid(g, [0, 7.45, -1.2], [4.85, 2.1, 4.3], PALETTE.helmetLight)
  ellipsoid(g, [0, 3.2, -1.7], [4.65, 1.55, 3.7], PALETTE.helmetDark)
  // Snout armor plate
  g.box(-3, 3, 3, 3, 6, 7, PALETTE.helmetBrown)
  g.box(-2, 3, 8, 2, 5, 8, PALETTE.helmetDark)
  g.box(-2, 6, 3, 2, 6, 7, PALETTE.helmetLight)

  // Nose horn (curved forward & up)
  ellipsoid(g, [0, 6.9, 6.8], [2, 1.5, 1.8], PALETTE.hornShadow)
  voxelLine(g, [0, 7, 7], [0, 10, 9], PALETTE.hornCream, 1.35)
  g.set(0, 11, 9, PALETTE.hornCream)

  // Left (+X) and Right (-X) large lateral carapace horns
  for (const side of [-1, 1] as const) {
    voxelLine(g, [side * 4, 6, -3], [side * 7, 8, -4], PALETTE.hornShadow, 1.7)
    voxelLine(g, [side * 7, 8, -4], [side * 8, 11, -2], PALETTE.hornCream, 1.2)
    g.set(side * 8, 12, -1, PALETTE.hornCream)
  }

  // Green eyes tucked neatly under helmet brow (z=0..2)
  for (const side of [-1, 1] as const) {
    const ex = side * 5
    g.box(ex, 3, 0, ex, 5, 2, PALETTE.pupil)
    g.set(ex, 4, 0, PALETTE.eyeGreenDark)
    g.set(ex, 3, 1, PALETTE.eyeGreen)
    g.set(ex, 4, 1, PALETTE.pupil)
    g.set(ex, 5, 2, PALETTE.white)
    g.set(ex, 4, 2, PALETTE.eyeGreen)
  }

  // Mouth cavity roof
  g.box(-2, 2, 2, 2, 2, 6, PALETTE.mouthDark)
  return buildVoxelMesh(g.toCells(), material, VOXEL_SIZE)
}

function buildLowerJawMesh(material: THREE.Material): THREE.Mesh {
  const g = new VoxelGrid()
  g.box(-3, -1, 0, 3, 0, 6, PALETTE.orangeDark)
  g.box(-2, -1, 7, 2, 0, 7, PALETTE.orange)
  g.box(-2, 0, 1, 2, 0, 5, PALETTE.mouthDark)
  g.box(-1, 0, 2, 1, 0, 6, PALETTE.tongue)
  // Sharp white lower fangs
  g.set(-2, 1, 6, PALETTE.white)
  g.set(2, 1, 6, PALETTE.white)
  return buildVoxelMesh(g.toCells(), material, VOXEL_SIZE)
}

function buildArmMesh(material: THREE.Material, side: 1 | -1): THREE.Mesh {
  const g = new VoxelGrid()
  // Shoulder + muscular forearm with blue stripe
  g.box(0, -1, -1, side * 1, 0, 1, PALETTE.orange)
  g.box(side * 1, -4, 0, side * 2, -1, 2, PALETTE.orange)
  g.set(side * 2, -2, 1, PALETTE.stripeBlue)
  g.box(side * 1, -4, 2, side * 2, -2, 3, PALETTE.orangeLight)
  // 3 staggered white claws
  g.set(side * 1, -2, 4, PALETTE.claw)
  g.set(side * 2, -3, 4, PALETTE.claw)
  g.set(side * 1, -4, 4, PALETTE.clawShadow)
  return buildVoxelMesh(g.toCells(), material, VOXEL_SIZE)
}

function buildLegMesh(material: THREE.Material, side: 1 | -1): THREE.Mesh {
  const g = new VoxelGrid()
  ellipsoid(g, [0, -1.8, -0.2], [2.55, 3.45, 2.6], PALETTE.orange)
  voxelLine(g, [side * 2, -1, -1], [side * 2, -2, 2], PALETTE.stripeBlue)
  g.set(side * 1, -2, 0, PALETTE.stripeBlue)
  g.box(-2, -6, -1, 2, -5, 3, PALETTE.orange)
  g.box(-2, -5, 0, 2, -5, 3, PALETTE.orangeLight)
  // 3 separated claws
  g.box(-2, -6, 4, -2, -6, 5, PALETTE.claw)
  g.box(0, -6, 4, 0, -6, 5, PALETTE.claw)
  g.box(2, -6, 4, 2, -6, 5, PALETTE.claw)
  return buildVoxelMesh(g.toCells(), material, VOXEL_SIZE)
}

function buildTailMesh(material: THREE.Material): THREE.Mesh {
  const g = new VoxelGrid()
  g.box(-2, -1, -2, 2, 2, 0, PALETTE.orange)
  g.box(-2, 0, -5, 2, 2, -3, PALETTE.orange)
  g.box(-2, 1, -4, 2, 1, -4, PALETTE.stripeBlue)
  g.box(-1, 0, -8, 1, 2, -6, PALETTE.orangeLight)
  g.set(0, 2, -9, PALETTE.orangeLight)
  g.set(0, 2, -7, PALETTE.stripeBlueDark)
  return buildVoxelMesh(g.toCells(), material, VOXEL_SIZE)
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
