import * as THREE from 'three'
import { buildVoxelMesh, createVoxelMaterial, type VoxelGrid } from './voxelBuilder'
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

type Pair = [THREE.Group, THREE.Group]
type Point = [x: number, y: number, z: number]
type AddPart = (
  parent: THREE.Group,
  position: Point,
  grid: VoxelGrid
) => THREE.Group

export interface WolfParts {
  hips: THREE.Group
  head: THREE.Group
  jaw: THREE.Group
  front: Pair
  rear: Pair
  tail: THREE.Group
  wings?: Pair
  arms?: Pair
  frontGrip?: Point
  mouth?: Point
  guard?: Point
}

interface QuadrupedProjectile {
  grid: VoxelGrid
  anchor: Point
  travel: number
  source?: 'hand'
}

export function createVoxelWolfRig(
  size: number,
  energy: readonly [core: string, mid: string, tip: string],
  build: (body: THREE.Group, add: AddPart) => WolfParts,
  projectile?: QuadrupedProjectile,
  // Rigs desenhados em grade mais fina (voxel menor, coordenadas maiores)
  // usam propScale > 1 para os props manterem o tamanho no mundo.
  options?: { propScale?: number }
): VoxelRigController {
  const propScale = options?.propScale ?? 1
  const propSize = size * propScale
  const root = new THREE.Group()
  const body = new THREE.Group()
  root.add(body)
  const material = createVoxelMaterial()
  const { hips, head, jaw, front, rear, tail, wings, arms, frontGrip, mouth, guard } = build(body, (parent, position, grid) => {
    const part = new THREE.Group()
    part.position.set(...position).multiplyScalar(size)
    part.add(buildVoxelMesh(grid.toCells(), material, size))
    parent.add(part)
    return part
  })
  if (wings) material.metalness = 0.16

  const meat = buildMeatMesh(material, propSize)
  meat.position.set(...(mouth ?? [0, 0, arms ? 6.5 : 9.6])).multiplyScalar(size)
  meat.rotation.z = 0.32
  head.add(meat)
  const bar = buildBarbellMesh(material, propSize * 1.13)
  hips.add(bar)
  const shield = buildShieldMesh(createShieldMaterial(), propSize * 1.2)
  shield.position.set(...(guard ?? [0, arms ? 14.6 : 10.5, 14.6])).multiplyScalar(size)
  body.add(shield)
  const [core, mid, tip] = energy
  const breathMaterial = createEnergyMaterial(tip, 0.9)
  const breath = projectile
    ? buildVoxelMesh(projectile.grid.toCells(), breathMaterial, size)
    : buildEnergyOrbMesh(breathMaterial, propSize, { core, mid, tip })
  // Icicles are narrow and long. Fox Fire blooms as a wider flame.
  const breathWidth = projectile ? 1 : wings ? 0.64 : 1.12
  const breathLength = projectile ? 1 : wings ? 2.3 : 1.5
  root.add(breath)
  const particles = createVoxelParticlePool(propSize)
  root.add(particles.group)

  const origin = new THREE.Vector3()
  const getOrigin = (part: THREE.Object3D) => root.worldToLocal(part.getWorldPosition(origin))
  const joints = [hips, head, jaw, tail, ...front, ...rear, ...(wings ?? []), ...(arms ?? [])]
  const muzzle = projectile?.source === 'hand' && arms ? arms[0] : hips
  const ease = THREE.MathUtils.smoothstep
  let action: VoxelDigimonAction = 'idle'
  let resting = false
  let time = 0

  function start(next: VoxelDigimonAction) {
    action = next
    time = 0
    body.position.set(0, 0, 0)
    body.rotation.set(0, 0, 0)
    joints.forEach((part) => part.rotation.set(0, 0, 0))
    meat.visible = bar.visible = shield.visible = breath.visible = false
  }
  start('idle')

  function spreadWings(amount: number) {
    if (!wings) return
    wings[0].rotation.z = amount
    wings[1].rotation.z = -amount
  }

  function poseArms(pitch: number, roll = 0) {
    if (!arms) return
    arms[0].rotation.x = arms[1].rotation.x = pitch
    arms[0].rotation.z = roll
    arms[1].rotation.z = -roll
  }

  function update(dt: number, elapsed: number) {
    const step = THREE.MathUtils.clamp(dt, 0, 0.1)
    particles.update(step)
    if (action === 'idle') {
      hips.rotation.x = 0.018 * Math.sin(elapsed * 3)
      head.rotation.y = 0.085 * Math.sin(elapsed * 1.1)
      tail.rotation.y = 0.21 * Math.sin(elapsed * 3.8)
      spreadWings(Math.sin(elapsed * 2.7) * 0.09)
      poseArms(0.035 * Math.sin(elapsed * 2.7))
      return
    }
    const previous = time
    time += step
    const duration = ACTION_DURATION[action]
    if (time >= duration && !(action === 'rest' && resting)) {
      start(resting ? 'rest' : 'idle')
      return
    }
    const crossed = (at: number) => previous <= at && time > at
    const pulse = (interval: number) => Math.floor(previous / interval) < Math.floor(time / interval)
    switch (action) {
      case 'eat': {
        const bite = 3 * THREE.MathUtils.clamp((time - 0.38) / 1.96, 0, 1)
        const chew = Math.sin(Math.PI * (bite % 1)) ** 2
        const hop = Math.sin(ease(time, 2.34, duration) * Math.PI)
        jaw.rotation.x = 0.52 * chew + 0.12 * ease(time, 0, 0.38)
        head.rotation.x = 0.16 * chew
        poseArms(-0.74 - 0.24 * chew)
        meat.scale.setScalar(ease(time, 0, 0.38) * (1 - (bite / 3) ** 2))
        meat.visible = time < 2.34
        tail.rotation.y = Math.sin(time * 13) * (0.17 + 0.28 * hop)
        body.position.y = 0.22 * hop
        for (let index = 0; index < 3; index++) {
          if (crossed(0.38 + (index + 0.5) * 1.96 / 3)) {
            const center = getOrigin(meat)
            particles.spawnCrumbs(index, center.y, center.z)
          }
        }
        if (crossed(2.34)) particles.spawnJoyBurst(getOrigin(head).y + 0.35)
        break
      }
      case 'train': {
        const repsEnd = 2
        const effort = time < repsEnd ? Math.sin((time % 0.5) * Math.PI * 2) : 0
        const release = 1 - ease(time, repsEnd, repsEnd + 0.2)
        const rearUp = ease(time, 0, 0.22) * release
        const pant = (1 - ease(time, 2.07, duration)) * (1 - release)
        hips.rotation.x = -(0.54 + effort * 0.11) * rearUp
        hips.rotation.z = Math.sin(time * 53) * 0.018 * effort
        head.rotation.x = 0.28 * rearUp + 0.14 * pant
        jaw.rotation.x = 0.17 * effort + pant * (0.22 + 0.07 * Math.sin(time * 32))
        front[0].rotation.x = front[1].rotation.x = -(0.6 + effort * 0.59) * rearUp
        rear[0].rotation.x = rear[1].rotation.x = -hips.rotation.x * 0.85
        bar.visible = time < repsEnd
        poseArms(-(0.55 + effort * 0.62) * rearUp)
        if (arms) {
          arms[0].localToWorld(origin.set(0, -6.4 * propSize, 4.7 * propSize))
          bar.position.copy(hips.worldToLocal(origin))
          bar.position.x = 0
          bar.position.z += 2.1 * propSize
        } else if (frontGrip) {
          front[0].localToWorld(origin.set(...frontGrip).multiplyScalar(size))
          bar.position.copy(hips.worldToLocal(origin))
          bar.position.x = 0
          bar.position.z += 1.15 * propSize
        } else {
          bar.position.set(0, propSize * (-1.8 + effort * 3.8), propSize * (12 + effort * 1.6))
        }
        bar.rotation.z = hips.rotation.z
        for (let rep = 0; rep < 4; rep++) {
          if (crossed(0.24 + rep * 0.5)) {
            const center = getOrigin(head)
            particles.spawnSweat(0.33, center.y + 0.31, center.z)
          }
        }
        break
      }
      case 'attack': {
        const pull = ease(time, 0, 0.28)
        const jump = ease(time, 0.28, 0.65)
        const recover = 1 - ease(time, 0.7, duration)
        const stride = Math.sin(jump * Math.PI) * recover
        body.position.z = (-0.15 * pull + 0.51 * jump) * recover
        body.position.y = stride * 0.16
        hips.rotation.x = -0.17 * stride
        front[0].rotation.x = -0.74 * stride
        front[1].rotation.x = -0.47 * stride
        rear[0].rotation.x = rear[1].rotation.x = 0.45 * stride
        jaw.rotation.x = 0.47 * stride
        poseArms(-1.07 * stride, 0.32 * stride)
        if (crossed(0.56)) particles.spawnSlashSparks(1, 0.23, propSize * 12, propSize * 14)
        break
      }
      case 'defend': {
        const guard = ease(time, 0.04, 0.36) * (1 - ease(time, 1.8, duration))
        body.position.y = -0.07 * guard
        hips.rotation.x = 0.075 * guard
        head.rotation.x = 0.28 * guard
        front[0].rotation.x = front[1].rotation.x = -0.25 * guard
        rear[0].rotation.x = rear[1].rotation.x = 0.33 * guard
        poseArms(-1.1 * guard, -0.44 * guard)
        shield.visible = guard > 0.02
        shield.scale.setScalar(guard * (1 + 0.04 * Math.sin(time * 10)))
        if (time < 1.9 && pulse(0.25)) {
          particles.spawnShieldSparks(shield.position.y, shield.position.z)
        }
        break
      }
      case 'special': {
        const charge = ease(time, 0.08, 0.65)
        const flight = ease(time, 0.68, 1.84)
        const intensity = charge * (1 - ease(time, 1.59, 1.93))
        head.rotation.x = charge * (flight - 0.32) * 0.33
        jaw.rotation.x = intensity * 0.58
        spreadWings(intensity * 0.27)
        poseArms(-0.76 * intensity)
        if (projectile) {
          muzzle.localToWorld(origin.set(...projectile.anchor).multiplyScalar(size))
          breath.position.copy(root.worldToLocal(origin))
        } else {
          breath.position.copy(getOrigin(meat))
        }
        breath.position.z += 0.05 + (projectile?.travel ?? 0.8) * flight
        breath.position.y += 0.14 * flight
        breath.rotation.z = time * 7
        breath.scale.set(breathWidth * intensity, breathWidth * intensity, breathLength * intensity)
        breath.visible = intensity > 0.02
        if (breath.visible && pulse(0.085)) {
          particles.spawnEnergyParticles(breath.position.y, breath.position.z, 4, energy)
        }
        if (crossed(1.86)) {
          particles.spawnEnergyParticles(breath.position.y, breath.position.z, 8, energy, true)
        }
        break
      }
      case 'happy': {
        const hop = Math.abs(Math.sin(time / duration * 2 * Math.PI))
        body.position.y = 0.21 * hop
        head.rotation.x = -0.22 * hop
        tail.rotation.y = 0.42 * Math.sin(time * 21)
        spreadWings(0.28 * hop)
        poseArms(-1.35 * hop, 0.31 * hop)
        if (crossed(0.2) || crossed(1.37)) particles.spawnJoyBurst(getOrigin(head).y + 0.35)
        break
      }
      case 'rest': {
        const settle = ease(time, 0, 0.46)
        body.position.y = -0.18 * settle
        front[0].rotation.x = front[1].rotation.x = -0.72 * settle
        rear[0].rotation.x = rear[1].rotation.x = 0.61 * settle
        hips.rotation.x = 0.055 * settle
        head.rotation.x = settle * (0.24 + 0.045 * Math.sin(time * 2.1))
        tail.rotation.y = 0.32 * settle
        spreadWings(-0.21 * settle)
        poseArms(-0.46 * settle, -0.23 * settle)
        if (pulse(0.75)) {
          const center = getOrigin(head)
          particles.spawn(0.22, center.y + 0.45, center.z, 0.12, 0.55, 0, PROP_PALETTE.sleepBlue, 1, 0)
        }
        break
      }
    }
  }

  return {
    root,
    update,
    playAction: start,
    setResting: (value) => {
      if (value === resting) return
      resting = value
      if (value && action === 'idle') start('rest')
      if (!value && action === 'rest') start('idle')
    },
    getCurrentAction: () => action,
    getDebugState: () => ({
      action,
      jawAngle: jaw.rotation.x,
      meatScale: meat.visible ? meat.scale.x : 0,
      shieldScale: shield.visible ? shield.scale.x : 0,
      fireballScale: breath.visible ? breath.scale.x : 0,
      barbellVisible: bar.visible,
      bodyZ: body.position.z,
    }),
    dispose: () => {
      const materials = new Set<THREE.Material>()
      body.traverse((part) => {
        if (!(part instanceof THREE.Mesh)) return
        part.geometry.dispose()
        materials.add(part.material)
      })
      materials.forEach((entry) => entry.dispose())
      breath.geometry.dispose()
      breathMaterial.dispose()
      particles.dispose()
    },
  }
}
