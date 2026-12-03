import { describe, expect, it } from 'vitest'
import { Box3, Mesh, Vector3, type Object3D } from 'three'
import { createVoxelRigForSpecies } from '../../components/chat/digibot/voxel/voxelRegistry'

function visibleBounds(part: Object3D) {
  const bounds = new Box3()
  part.traverseVisible((object) => {
    if (object instanceof Mesh) bounds.expandByObject(object, true)
  })
  return bounds
}

describe('Wave 3 voxel Digimon', () => {
  it('gives Biyomon hand-like wings, a raised crest, and one ankle ring', () => {
    const rig = createVoxelRigForSpecies({ imageSlug: 'Piyomon' })!
    try {
      rig.root.updateMatrixWorld(true)
      const crest = rig.root.getObjectByName('crest-feathers')
      const beak = rig.root.getObjectByName('hooked-beak')
      const tail = rig.root.getObjectByName('fan-tail')
      expect(crest).toBeDefined()
      expect(beak).toBeDefined()
      expect(tail).toBeDefined()
      expect(visibleBounds(crest!).max.y).toBeGreaterThan(visibleBounds(beak!).max.y + 0.4)
      expect(visibleBounds(tail!).min.z).toBeLessThan(-0.5)

      const wings = rig.root.getObjectsByProperty('name', 'feathered-wing')
      const rings = rig.root.getObjectsByProperty('name', 'ankle-ring')
      expect(wings).toHaveLength(2)
      expect(rings).toHaveLength(1)
      for (const wing of wings) {
        expect(visibleBounds(wing).getSize(new Vector3()).y).toBeGreaterThan(0.38)
      }
    } finally {
      rig.dispose()
    }
  })

  it('gives Tentomon a curved rear shell and three distinct pairs of limbs', () => {
    const rig = createVoxelRigForSpecies({ imageSlug: 'Tentomon' })!
    try {
      rig.root.updateMatrixWorld(true)
      const shell = rig.root.getObjectByName('spotted-carapace')
      expect(shell).toBeDefined()
      expect(visibleBounds(shell!).min.z).toBeLessThan(-0.38)

      const forelegs = rig.root.getObjectsByProperty('name', 'hooked-foreleg')
      const hands = rig.root.getObjectsByProperty('name', 'middle-hand')
      const hindlegs = rig.root.getObjectsByProperty('name', 'clawed-hindleg')
      expect(forelegs).toHaveLength(2)
      expect(hands).toHaveLength(2)
      expect(hindlegs).toHaveLength(2)
      const height = (part: Object3D) => visibleBounds(part).getCenter(new Vector3()).y
      expect(height(forelegs[0])).toBeGreaterThan(height(hands[0]) + 0.15)
      expect(height(hands[0])).toBeGreaterThan(height(hindlegs[0]) + 0.2)
    } finally {
      rig.dispose()
    }
  })

  it.each(['Piyomon', 'Tentomon'])('grounds %s and keeps its special playable', (imageSlug) => {
    const rig = createVoxelRigForSpecies({ imageSlug })!
    try {
      rig.root.updateMatrixWorld(true)
      const bounds = visibleBounds(rig.root)
      expect(bounds.min.y).toBeCloseTo(0)
      expect(bounds.max.y).toBeLessThan(2)
      rig.playAction('special')
      expect(rig.getCurrentAction()).toBe('special')
      for (let step = 1; step <= 30; step++) rig.update(0.1, step * 0.1)
      expect(rig.getCurrentAction()).toBe('idle')
    } finally {
      rig.dispose()
    }
  })
})
