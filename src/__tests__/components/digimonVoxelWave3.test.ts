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
  it.each([
    ['Pyocomon', 0.78, 0.5],
    ['Mochimon', 0.66, 0.62],
  ])('grounds %s and gives it volume beyond a rectangular body', (imageSlug, width, depth) => {
    const rig = createVoxelRigForSpecies({ imageSlug })!
    try {
      rig.root.updateMatrixWorld(true)
      const bounds = visibleBounds(rig.root)
      expect(bounds.min.y).toBeCloseTo(0)
      expect(bounds.max.x).toBeGreaterThan(width)
      expect(bounds.max.z).toBeGreaterThan(depth)
    } finally {
      rig.dispose()
    }
  })

  it.each([
    ['Birdramon', 'meteor-wing', 2, 0.85],
    ['Garudamon', 'warrior-arm', 2, 0.48],
    ['Garudamon', 'tribal-harness', 1, 0.4],
    ['Hououmon', 'golden-wing', 4, 0.58],
    ['Hououmon', 'holy-ring', 2, 0.24],
    ['Kabuterimon', 'forked-horn', 1, 0.4],
    ['Atlur_Kabuterimon_(Red)', 'heavy-horn', 1, 0.58],
    ['Herakle_Kabuterimon', 'head-pincer', 2, 0.4],
  ] as const)('gives %s visible geometry for %s', (imageSlug, name, count, extent) => {
    const rig = createVoxelRigForSpecies({ imageSlug })!
    try {
      rig.root.updateMatrixWorld(true)
      expect(visibleBounds(rig.root).min.y).toBeCloseTo(0)
      const parts = rig.root.getObjectsByProperty('name', name)
      expect(parts).toHaveLength(count)
      for (const part of parts) {
        expect(visibleBounds(part).getSize(new Vector3()).length()).toBeGreaterThan(extent)
      }
    } finally {
      rig.dispose()
    }
  })

  it.each(['Kabuterimon', 'Atlur_Kabuterimon_(Red)', 'Herakle_Kabuterimon'])(
    'gives %s middle claws separate from the upper arms',
    (imageSlug) => {
      const rig = createVoxelRigForSpecies({ imageSlug })!
      try {
        rig.root.updateMatrixWorld(true)
        const arms = rig.root.getObjectsByProperty('name', 'upper-claw')
        const claws = rig.root.getObjectsByProperty('name', 'middle-claw')
        expect(arms).toHaveLength(2)
        expect(claws).toHaveLength(2)
        const height = (part: Object3D) => visibleBounds(part).getCenter(new Vector3()).y
        expect(height(arms[0])).toBeGreaterThan(height(claws[0]) + 0.18)
      } finally {
        rig.dispose()
      }
    }
  )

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
