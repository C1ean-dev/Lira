import * as THREE from 'three'
import { buildVoxelMesh, createVoxelMaterial, type VoxelGrid } from './voxelBuilder'
import {
  PROP_PALETTE,
  buildBarbellMesh,
  buildMeatMesh,
  buildShieldMesh,
  createShieldMaterial,
  createVoxelParticlePool,
} from './voxelProps'
import { ACTION_DURATION, type VoxelDigimonAction, type VoxelRigController } from './voxelTypes'

type Point = [x: number, y: number, z: number]
type LimbPair = [left: THREE.Group, right: THREE.Group]
type AddPart = (parent: THREE.Group, position: Point, grid: VoxelGrid) => THREE.Group

export interface VoxelBipedParts {
  torso: THREE.Group
  head: THREE.Group
  jaw: THREE.Group
  arms: LimbPair
  legs?: LimbPair
  wings?: LimbPair
  tail?: THREE.Group
}

interface VoxelBipedOptions {
  voxelSize: number
  mouth: Point
  chest: Point
  grip: Point
  // Rigs desenhados em grade mais fina (voxel menor, coordenadas maiores)
  // usam propScale > 1 para os props manterem o tamanho no mundo.
  propScale?: number
  onActionChange?: (action: VoxelDigimonAction) => void
  special: (
    parent: THREE.Group,
    parts: VoxelBipedParts,
    particles: ReturnType<typeof createVoxelParticlePool>
  ) => (time: number, previousTime: number) => number
}

export function createVoxelBipedRig(
  build: (body: THREE.Group, addPart: AddPart) => VoxelBipedParts,
  { voxelSize, mouth, chest, grip, propScale = 1, onActionChange, special }: VoxelBipedOptions
): VoxelRigController {
  const propSize = voxelSize * propScale
  const root = new THREE.Group()
  const body = new THREE.Group()
  root.add(body)
  const material = createVoxelMaterial()
  material.metalness = 0.12

  const addPart: AddPart = (parent, position, grid) => {
    const joint = new THREE.Group()
    joint.position.set(...position).multiplyScalar(voxelSize)
    joint.add(buildVoxelMesh(grid.toCells(), material, voxelSize))
    parent.add(joint)
    return joint
  }

  const parts = build(body, addPart)
  const { torso, head, jaw, arms, legs = [], wings, tail } = parts
  const [leftArm, rightArm] = arms
  const meat = buildMeatMesh(material, propSize)
  meat.position.set(...mouth).multiplyScalar(voxelSize)
  meat.rotation.z = 0.2
  head.add(meat)

  const bar = buildBarbellMesh(material, propSize * 1.35)
  const barBase = new THREE.Vector3(...grip).multiplyScalar(voxelSize)
  torso.add(bar)

  const shield = buildShieldMesh(createShieldMaterial(), propSize * 1.35)
  shield.position.set(...chest).multiplyScalar(voxelSize)
  body.add(shield)

  const effects = new THREE.Group()
  const particles = createVoxelParticlePool(propSize)
  const animateSpecial = special(effects, parts, particles)
  root.add(effects, particles.group)
  const particleOrigin = new THREE.Vector3()
  const particleOriginAt = (joint: THREE.Object3D) =>
    root.worldToLocal(joint.getWorldPosition(particleOrigin))
  const joints = [torso, head, jaw, ...arms, ...legs, ...(wings ?? [])]
  if (tail) joints.push(tail)
  const clamp = (value: number) => THREE.MathUtils.clamp(value, 0, 1)
  const ease = (value: number) => THREE.MathUtils.smoothstep(value, 0, 1)
  let action: VoxelDigimonAction = 'idle'
  let resting = false
  let time = 0
  let specialScale = 0

  const changeAction = (next: VoxelDigimonAction) => {
    action = next
    time = 0
    specialScale = 0
    body.position.set(0, 0, 0)
    for (const joint of joints) joint.rotation.set(0, 0, 0)
    meat.visible = bar.visible = shield.visible = effects.visible = false
    bar.position.copy(barBase)
    bar.rotation.z = 0
    onActionChange?.(next)
  }
  changeAction('idle')

  const flexWings = (amount: number) => {
    if (!wings) return
    wings[0].rotation.y = amount
    wings[1].rotation.y = -amount
  }

  const update = (dt: number, elapsed: number) => {
    const step = THREE.MathUtils.clamp(dt, 0, 0.1)
    particles.update(step)
    if (action === 'idle') {
      const breath = Math.sin(elapsed * 2.3)
      torso.rotation.x = breath * 0.024
      head.rotation.y = Math.sin(elapsed * 1.2) * 0.08
      leftArm.rotation.x = breath * 0.08
      rightArm.rotation.x = -breath * 0.08
      flexWings(breath * 0.12)
      if (tail) tail.rotation.y = Math.sin(elapsed * 3.4) * 0.16
      return
    }

    const previous = time
    time += step
    const duration = ACTION_DURATION[action]
    if (time >= duration && !(action === 'rest' && resting)) {
      changeAction(resting ? 'rest' : 'idle')
      return
    }

    const crossed = (at: number) => previous <= at && time > at
    const raiseArms = (amount: number) => {
      leftArm.rotation.x = rightArm.rotation.x = -amount
    }

    switch (action) {
      case 'eat': {
        const pop = ease(time / 0.4)
        const biteProgress = 3 * clamp((time - 0.4) / 1.95)
        const bite = Math.floor(biteProgress)
        const chew = Math.sin((biteProgress - bite) * Math.PI) ** 2
        const hop = Math.sin(clamp((time - 2.35) / (duration - 2.35)) * Math.PI)
        jaw.rotation.x = 0.46 * chew + 0.16 * pop * (1 - hop)
        head.rotation.x = 0.12 * chew
        raiseArms(0.76 * pop + 0.5 * hop)
        body.position.y = 0.19 * hop
        meat.visible = time < 2.35
        meat.scale.setScalar(pop * Math.max(0, 1 - (biteProgress / 3) ** 2))
        for (let index = 0; index < 3; index++) {
          if (crossed(0.4 + 0.65 * (index + 0.55))) {
            const origin = particleOriginAt(meat)
            particles.spawnCrumbs(index, origin.y, origin.z)
          }
        }
        if (crossed(2.35)) particles.spawnJoyBurst(particleOriginAt(head).y)
        break
      }
      case 'train': {
        const effort = time < 2 ? Math.sin((time % 0.5) * Math.PI * 2) : 0
        const pant = time >= 2 ? (1 - (time - 2) / 0.6) * (0.82 + 0.18 * Math.sin(time * 28)) : 0
        const tremor = Math.sin(time * 55) * 0.024 * effort
        torso.rotation.x = 0.17 * effort + 0.24 * pant
        torso.rotation.z = tremor
        head.rotation.x = 0.11 * effort + 0.18 * pant
        jaw.rotation.x = 0.16 * effort + 0.24 * pant
        for (const leg of legs) leg.rotation.x = -0.18 * effort
        body.position.y = -0.045 * effort
        raiseArms(time < 2 ? 0.69 + 0.84 * effort : 0.24 * pant)
        bar.visible = time < 2
        bar.position.y = barBase.y + voxelSize * 4.1 * effort
        bar.position.z = barBase.z + voxelSize * effort
        bar.rotation.z = tremor
        for (let rep = 0; rep < 4; rep++) {
          if (crossed(rep * 0.5 + 0.24)) {
            const origin = particleOriginAt(head)
            particles.spawnSweat(0.36, origin.y + 0.36, origin.z)
          }
        }
        break
      }
      case 'attack': {
        const windup = ease(time / 0.29)
        const lunge = ease((time - 0.29) / 0.32)
        const followThrough = 1 - ease((time - 0.72) / (duration - 0.72))
        body.position.z = (-0.14 * windup + 0.52 * lunge) * followThrough
        torso.rotation.y = (-0.34 * windup + 0.64 * lunge) * followThrough
        leftArm.rotation.x = (-1.35 * windup + 0.95 * lunge) * followThrough
        rightArm.rotation.x = -0.92 * lunge * followThrough
        head.rotation.x = 0.19 * lunge * followThrough
        flexWings(0.27 * lunge * followThrough)
        if (crossed(0.52)) particles.spawnSlashSparks(1, 0.48, shield.position.y, 0.85)
        break
      }
      case 'defend': {
        const guard = ease(time / 0.32) * (1 - ease((time - 1.86) / 0.34))
        body.position.y = -0.035 * guard
        torso.rotation.x = 0.13 * guard
        head.rotation.x = 0.22 * guard
        raiseArms(1.23 * guard)
        leftArm.rotation.z = -0.49 * guard
        rightArm.rotation.z = 0.49 * guard
        flexWings(-0.29 * guard)
        shield.visible = guard > 0.02
        shield.scale.setScalar(guard * (1 + Math.sin(time * 11) * 0.035))
        if (Math.floor(previous / 0.24) < Math.floor(time / 0.24) && time < 1.9) {
          particles.spawnShieldSparks(shield.position.y, shield.position.z)
        }
        break
      }
      case 'special':
        effects.visible = true
        specialScale = animateSpecial(time, previous)
        break
      case 'happy': {
        const hop = Math.abs(Math.sin((time / duration) * Math.PI * 2))
        body.position.y = 0.16 * hop
        leftArm.rotation.x = -0.85 - Math.sin(time * 14) * 0.36
        rightArm.rotation.x = -0.85 + Math.sin(time * 14) * 0.36
        jaw.rotation.x = 0.24 * hop
        flexWings(0.36 * hop)
        if (crossed(0.22) || crossed(1.42)) {
          particles.spawnJoyBurst(particleOriginAt(head).y + 0.2)
        }
        break
      }
      case 'rest': {
        const settle = ease(time / 0.4)
        torso.rotation.x = settle * (0.13 + Math.sin(time * 2.1) * 0.024)
        head.rotation.x = settle * 0.31
        flexWings(settle * 0.32)
        if (Math.floor(previous / 0.75) < Math.floor(time / 0.75)) {
          particles.spawn(0.29, particleOriginAt(head).y + 0.42, 0.18, 0.13, 0.58, 0.06, PROP_PALETTE.sleepBlue, 1, 0)
        }
        break
      }
    }
  }

  const dispose = () => {
    const materials = new Set<THREE.Material>()
    const geometries = new Set<THREE.BufferGeometry>()
    for (const group of [body, effects]) {
      group.traverse((object) => {
        if (!(object instanceof THREE.Mesh)) return
        geometries.add(object.geometry)
        materials.add(object.material)
      })
    }
    for (const geometry of geometries) geometry.dispose()
    for (const entry of materials) entry.dispose()
    particles.dispose()
  }

  return {
    root,
    update,
    playAction: changeAction,
    setResting: (value) => {
      if (resting === value) return
      resting = value
      if (value && action === 'idle') changeAction('rest')
      if (!value && action === 'rest') changeAction('idle')
    },
    getCurrentAction: () => action,
    getDebugState: () => ({
      action,
      jawAngle: jaw.rotation.x,
      meatScale: meat.visible ? meat.scale.x : 0,
      shieldScale: shield.visible ? shield.scale.x : 0,
      fireballScale: specialScale,
      barbellVisible: bar.visible,
      bodyZ: body.position.z,
    }),
    dispose,
  }
}
