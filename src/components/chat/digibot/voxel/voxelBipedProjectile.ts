import * as THREE from 'three'
import { buildVoxelMesh, type VoxelGrid } from './voxelBuilder'
import type { VoxelBipedParts } from './voxelBipedRig'
import { createEnergyMaterial, type VoxelParticlePool } from './voxelProps'

type Point = [x: number, y: number, z: number]

interface ProjectileDesign {
  grid: VoxelGrid
  size: number
  colors: readonly [core: string, mid: string, tip: string]
  joint: 'head' | 'torso' | 'hand'
  hand?: 0 | 1
  origins: Point[]
  range: number
  arc?: number
  spin?: number
}

export function createVoxelBipedProjectile(design: ProjectileDesign) {
  return (effects: THREE.Group, parts: VoxelBipedParts, particles: VoxelParticlePool) => {
    const { head, torso, arms, jaw, wings } = parts
    const anchor = design.joint === 'hand' ? arms[design.hand ?? 0] : parts[design.joint]
    const origin = new THREE.Vector3()
    const material = createEnergyMaterial(design.colors[2], 0.92)
    const first = buildVoxelMesh(design.grid.toCells(), material, design.size)
    const launches = design.origins.map((local, index) => {
      const mesh = index === 0 ? first : new THREE.Mesh(first.geometry, material)
      effects.add(mesh)
      return { mesh, local, delay: 0.76 + index * 0.15 }
    })
    const ease = THREE.MathUtils.smoothstep
    return (time: number, previous: number) => {
      const charge = ease(time, 0.07, 0.65)
      const recoil = ease(time, 0.74, 0.98) * (1 - ease(time, 0.98, 1.54))
      const stance = charge * (1 - ease(time, 1.63, 2.4))
      torso.rotation.x = -0.12 * stance + 0.15 * recoil
      head.rotation.x = -0.14 * stance
      jaw.rotation.x = design.joint === 'head' ? stance * 0.48 : 0.12 * stance
      arms[0].rotation.x = (-0.67 - 0.35 * recoil) * stance
      arms[1].rotation.x = -0.57 * stance
      if (wings) {
        wings[0].rotation.y = -0.25 * stance
        wings[1].rotation.y = 0.25 * stance
      }
      let strength = 0
      for (const { mesh, delay, local } of launches) {
        const travel = ease(time, delay, delay + 0.91)
        const scale = charge * (1 - ease(time, delay + 0.67, delay + 1.05))
        anchor.localToWorld(origin.set(...local))
        mesh.position.copy(effects.worldToLocal(origin))
        mesh.position.z += design.range * travel
        mesh.position.y += 0.12 * travel + (design.arc ?? 0) * Math.sin(Math.PI * travel)
        mesh.rotation.z = (design.spin ?? 0) * time
        mesh.scale.setScalar(scale)
        mesh.visible = scale > 0.02
        strength = Math.max(strength, scale)
        if (mesh.visible && Math.floor(previous / 0.12) < Math.floor(time / 0.12)) {
          particles.spawn(mesh.position.x, mesh.position.y, mesh.position.z,
            0, 0.37, -0.28, design.colors[1], 0.38, 0.02)
        }
        if (previous <= delay + 0.75 && time > delay + 0.75) {
          particles.spawnEnergyParticles(mesh.position.y, mesh.position.z, 7, design.colors, true)
        }
      }
      return strength
    }
  }
}
