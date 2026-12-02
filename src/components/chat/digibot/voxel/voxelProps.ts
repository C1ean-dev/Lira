import * as THREE from 'three'
import { VoxelGrid, buildVoxelMesh } from './voxelBuilder'

export const PROP_PALETTE = {
  bone: '#F4F1EA',
  meat: '#B8472A',
  meatLight: '#D6633D',
  meatGrill: '#7A2B18',
  heartPink: '#FF6B8B',
  sparkGold: '#FFD43B',
  sleepBlue: '#74C0FC',
  barMetal: '#CED4DA',
  weightPlate: '#495057',
  weightPlateHighlight: '#868E96',
  sweatLight: '#A5F3FC',
  sweatCyan: '#66D9E8',
  shieldEdge: '#22D3EE',
  shieldCore: '#67E8F9',
  shieldGlow: '#A5F3FC',
  white: '#FFFFFF',
  fireMid: '#FF922B',
  fireCore: '#FFF3BF',
  fireTip: '#FA5252',
} as const

export interface EnergyColors {
  core: string
  mid: string
  tip: string
}

export function buildMeatMesh(material: THREE.Material, voxelSize = 0.12): THREE.Mesh {
  const g = new VoxelGrid()
  g.box(-3, 0, 0, -2, 0, 0, PROP_PALETTE.bone)
  g.set(-3, 1, 0, PROP_PALETTE.bone)
  g.box(2, 0, 0, 3, 0, 0, PROP_PALETTE.bone)
  g.set(3, -1, 0, PROP_PALETTE.bone)
  g.box(-1, -1, -1, 1, 1, 1, PROP_PALETTE.meat)
  g.box(-1, 1, -1, 1, 1, 1, PROP_PALETTE.meatLight)
  g.set(0, 1, 1, PROP_PALETTE.meatGrill)
  g.set(-1, 0, 1, PROP_PALETTE.meatGrill)
  g.set(1, 1, 0, PROP_PALETTE.meatGrill)
  return buildVoxelMesh(g.toCells(), material, voxelSize)
}

export function buildBarbellMesh(material: THREE.Material, voxelSize = 0.12): THREE.Mesh {
  const g = new VoxelGrid()
  g.box(-5, 0, 0, 5, 0, 0, PROP_PALETTE.barMetal)
  g.box(-5, -1, -1, -4, 1, 1, PROP_PALETTE.weightPlate)
  g.box(4, -1, -1, 5, 1, 1, PROP_PALETTE.weightPlate)
  g.set(-5, 1, 1, PROP_PALETTE.weightPlateHighlight)
  g.set(5, 1, 1, PROP_PALETTE.weightPlateHighlight)
  g.set(-4, 1, -1, PROP_PALETTE.weightPlateHighlight)
  g.set(4, 1, -1, PROP_PALETTE.weightPlateHighlight)
  return buildVoxelMesh(g.toCells(), material, voxelSize)
}

export function createShieldMaterial(): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    vertexColors: true,
    transparent: true,
    opacity: 0.72,
    emissive: '#0891B2',
    emissiveIntensity: 0.45,
    roughness: 0.25,
    metalness: 0.08,
  })
}

export function buildShieldMesh(material: THREE.Material, voxelSize = 0.12): THREE.Mesh {
  const g = new VoxelGrid()
  g.box(-4, -3, 0, 4, 3, 0, PROP_PALETTE.shieldEdge)
  g.box(-3, -4, 0, 3, 4, 0, PROP_PALETTE.shieldEdge)
  g.box(-3, -3, 0, 3, 3, 0, PROP_PALETTE.shieldCore)
  g.box(-1, -1, 0, 1, 1, 0, PROP_PALETTE.shieldGlow)
  g.set(-2, 2, 0, PROP_PALETTE.shieldGlow)
  g.set(2, 2, 0, PROP_PALETTE.shieldGlow)
  return buildVoxelMesh(g.toCells(), material, voxelSize)
}

export function createEnergyMaterial(emissive: string, opacity = 1): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    vertexColors: true,
    emissive,
    emissiveIntensity: 0.55,
    roughness: 0.32,
    metalness: 0.04,
    transparent: opacity < 1,
    opacity,
  })
}

export function buildEnergyOrbMesh(
  material: THREE.Material,
  voxelSize = 0.12,
  colors: EnergyColors
): THREE.Mesh {
  const g = new VoxelGrid()
  g.box(-1, -1, -1, 1, 1, 1, colors.core)
  g.box(-2, -1, -1, 2, 1, 1, colors.mid)
  g.box(-1, -2, -1, 1, 2, 1, colors.mid)
  g.box(-1, -1, -2, 1, 1, 2, colors.mid)
  g.set(0, 0, 2, colors.core)
  g.set(0, 2, 0, colors.tip)
  g.set(0, -2, 0, colors.tip)
  g.set(2, 0, 0, colors.tip)
  g.set(-2, 0, 0, colors.tip)
  g.set(0, 0, -2, colors.tip)
  return buildVoxelMesh(g.toCells(), material, voxelSize)
}

interface Particle {
  mesh: THREE.Mesh
  material: THREE.MeshStandardMaterial
  velocity: THREE.Vector3
  gravity: number
  age: number
  life: number
  baseScale: number
}

export interface VoxelParticlePool {
  group: THREE.Group
  spawn: (
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    color: string,
    life: number,
    gravity: number,
    scale?: number
  ) => void
  spawnCrumbs: (biteIdx: number, originY: number, originZ: number) => void
  spawnJoyBurst: (originY: number) => void
  spawnSweat: (headX: number, headY: number, headZ?: number, count?: number) => void
  spawnSlashSparks: (side: 1 | -1, originX: number, originY: number, originZ: number) => void
  spawnShieldSparks: (originY: number, originZ: number, radius?: number) => void
  spawnEnergyParticles: (
    originY: number,
    zPos: number,
    count: number,
    colors: readonly [string, string, string],
    burst?: boolean
  ) => void
  update: (dt: number) => void
  dispose: () => void
}

export function createVoxelParticlePool(voxelSize = 0.12, count = 18): VoxelParticlePool {
  const group = new THREE.Group()
  const particleGeom = new THREE.BoxGeometry(voxelSize * 0.8, voxelSize * 0.8, voxelSize * 0.8)
  const particles: Particle[] = []

  for (let i = 0; i < count; i++) {
    const pMat = new THREE.MeshStandardMaterial({ color: PROP_PALETTE.meat, roughness: 0.6 })
    const pMesh = new THREE.Mesh(particleGeom, pMat)
    pMesh.visible = false
    group.add(pMesh)
    particles.push({
      mesh: pMesh,
      material: pMat,
      velocity: new THREE.Vector3(),
      gravity: 0,
      age: 0,
      life: 0,
      baseScale: 1,
    })
  }

  const spawn: VoxelParticlePool['spawn'] = (
    x,
    y,
    z,
    vx,
    vy,
    vz,
    color,
    life,
    gravity,
    scale = 1
  ) => {
    const slot = particles.find((p) => !p.mesh.visible) ?? particles[0]
    slot.mesh.visible = true
    slot.mesh.position.set(x, y, z)
    slot.mesh.rotation.set(0, 0, 0)
    slot.material.color.set(color)
    slot.velocity.set(vx, vy, vz)
    slot.gravity = gravity
    slot.age = 0
    slot.life = life
    slot.baseScale = scale
    slot.mesh.scale.setScalar(scale)
  }

  const spawnCrumbs: VoxelParticlePool['spawnCrumbs'] = (biteIdx, originY, originZ) => {
    const crumbColors = [PROP_PALETTE.meat, PROP_PALETTE.meatLight, PROP_PALETTE.sparkGold]
    for (let i = 0; i < 5; i++) {
      const spread = (i - 2) * 0.45 + (biteIdx % 2 === 0 ? 0.15 : -0.15)
      spawn(
        spread * 0.14,
        originY,
        originZ,
        spread * 0.9,
        1.1 + (i % 3) * 0.35,
        0.55 + (i % 2) * 0.35,
        crumbColors[i % crumbColors.length],
        0.65,
        -4.5,
        0.75
      )
    }
  }

  const spawnJoyBurst: VoxelParticlePool['spawnJoyBurst'] = (originY) => {
    const joyColors = [PROP_PALETTE.heartPink, PROP_PALETTE.sparkGold, PROP_PALETTE.heartPink]
    for (let i = 0; i < 6; i++) {
      const angle = (i / 6) * Math.PI * 2
      spawn(
        Math.cos(angle) * 0.35,
        originY,
        Math.sin(angle) * 0.25 + 0.2,
        Math.cos(angle) * 0.35,
        1.2 + (i % 2) * 0.3,
        Math.sin(angle) * 0.25,
        joyColors[i % joyColors.length],
        0.95,
        -0.4,
        1.0
      )
    }
  }

  const spawnSweat: VoxelParticlePool['spawnSweat'] = (
    headX,
    headY,
    headZ = 1.5 * voxelSize,
    sweatCount = 2
  ) => {
    const sweatColors = [PROP_PALETTE.sweatLight, PROP_PALETTE.sweatCyan]
    for (let i = 0; i < sweatCount; i++) {
      const side = i % 2 === 0 ? 1 : -1
      spawn(
        side * headX,
        headY,
        headZ,
        side * (0.65 + i * 0.15),
        0.95,
        0.25,
        sweatColors[i % sweatColors.length],
        0.58,
        -4.8,
        0.72
      )
    }
  }

  const spawnSlashSparks: VoxelParticlePool['spawnSlashSparks'] = (
    side,
    originX,
    originY,
    originZ
  ) => {
    const sparkColors = [PROP_PALETTE.fireMid, PROP_PALETTE.sparkGold, PROP_PALETTE.white]
    for (let i = 0; i < 6; i++) {
      const spread = (i - 2.5) * 0.35
      spawn(
        side * originX,
        originY + spread * 0.25,
        originZ,
        side * 0.5 + spread * 0.6,
        0.4 + Math.abs(spread) * 0.5,
        1.15,
        sparkColors[i % sparkColors.length],
        0.42,
        -2.0,
        0.85
      )
    }
  }

  const spawnShieldSparks: VoxelParticlePool['spawnShieldSparks'] = (
    originY,
    originZ,
    radius = 4.5 * voxelSize
  ) => {
    const colors = [PROP_PALETTE.shieldCore, PROP_PALETTE.shieldEdge, PROP_PALETTE.shieldGlow]
    for (let i = 0; i < 2; i++) {
      const angle = Math.random() * Math.PI * 2
      spawn(
        Math.cos(angle) * radius,
        originY + Math.sin(angle) * radius,
        originZ,
        Math.cos(angle) * 0.45,
        Math.sin(angle) * 0.45 + 0.15,
        0.2,
        colors[i % colors.length],
        0.48,
        0,
        0.72
      )
    }
  }

  const spawnEnergyParticles: VoxelParticlePool['spawnEnergyParticles'] = (
    originY,
    zPos,
    particleCount,
    colors,
    burst = false
  ) => {
    for (let i = 0; i < particleCount; i++) {
      const angle = (i / Math.max(1, particleCount)) * Math.PI * 2
      spawn(
        burst ? Math.cos(angle) * 0.12 : i % 2 === 0 ? 0.08 : -0.08,
        originY + (burst ? Math.sin(angle) * 0.12 : (i - 1) * 0.05),
        zPos,
        burst ? Math.cos(angle) * 1.1 : (i - 1) * 0.28,
        burst ? Math.sin(angle) * 1.1 + 0.2 : 0.35 + (i % 2) * 0.2,
        burst ? 0.5 : -0.45,
        colors[i % colors.length],
        burst ? 0.55 : 0.4,
        burst ? -1.4 : 0.6,
        burst ? 0.95 : 0.78
      )
    }
  }

  const update: VoxelParticlePool['update'] = (dt) => {
    for (const p of particles) {
      if (!p.mesh.visible) continue
      p.age += dt
      if (p.age >= p.life) {
        p.mesh.visible = false
        continue
      }
      p.velocity.y += p.gravity * dt
      p.mesh.position.addScaledVector(p.velocity, dt)
      p.mesh.rotation.x += dt * 4
      p.mesh.rotation.y += dt * 3
      const fade = Math.max(0, 1 - p.age / p.life)
      p.mesh.scale.setScalar(p.baseScale * fade)
    }
  }

  const dispose: VoxelParticlePool['dispose'] = () => {
    particleGeom.dispose()
    for (const p of particles) {
      p.material.dispose()
    }
  }

  return {
    group,
    spawn,
    spawnCrumbs,
    spawnJoyBurst,
    spawnSweat,
    spawnSlashSparks,
    spawnShieldSparks,
    spawnEnergyParticles,
    update,
    dispose,
  }
}
