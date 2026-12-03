import { describe, expect, it } from 'vitest'
import { Box3, Mesh, Raycaster, Vector3, type Object3D } from 'three'
import { createVoxelRigForSpecies } from '../../components/chat/digibot/voxel/voxelRegistry'

function visibleBounds(part: Object3D) {
  const bounds = new Box3()
  part.traverseVisible((object) => {
    if (object instanceof Mesh) bounds.expandByObject(object, true)
  })
  return bounds
}

describe('Digimon voxel Wave 4', () => {
  it.each([
    ['Wormmon', 'larval-segments'],
    ['Stingmon', 'spiking-finish'],
    ['Hawkmon', 'forehead-feather'],
    ['Aquilamon', 'horns'],
    ['Silphymon', 'sensor-visor'],
    ['Valkyrimon', 'freyja'],
    ['Armadimon', 'banded-carapace'],
    ['Ankylomon', 'tail-club'],
    ['Shakkoumon', 'dogu-eyes'],
    ['Impmon', 'chest-grin'],
    ['Beelzebumon', 'three-eyes'],
    ['Lopmon', 'three-horns'],
    ['Wendimon', 'club-arms'],
    ['Andiramon', 'three-finger-hand'],
    ['Cherubimon_(Virtue)', 'holy-rings'],
  ])('builds %s with visible geometry for its %s', (imageSlug, signature) => {
    const rig = createVoxelRigForSpecies({ imageSlug })!
    try {
      rig.root.updateMatrixWorld(true)
      const part = rig.root.getObjectByName(signature)
      expect(part, signature).toBeDefined()
      const bounds = visibleBounds(part!)
      expect(bounds.isEmpty()).toBe(false)
      expect(bounds.getSize(new Vector3()).length()).toBeGreaterThan(0.2)
    } finally {
      rig.dispose()
    }
  })

  it.each([
    ['Wormmon', 1.55],
    ['Armadimon', 1.45],
    ['Ankylomon', 1.85],
    ['Valkyrimon', 2.6],
    ['Shakkoumon', 2.6],
    ['Cherubimon_(Virtue)', 2.6],
  ] as const)('grounds %s and fits its silhouette within %s units', (imageSlug, height) => {
    const rig = createVoxelRigForSpecies({ imageSlug })!
    try {
      rig.root.updateMatrixWorld(true)
      const bounds = visibleBounds(rig.root)
      expect(bounds.min.y).toBeCloseTo(0)
      expect(bounds.max.y).toBeLessThan(height)
    } finally {
      rig.dispose()
    }
  })

  it.each([
    ['Silphymon', 'forearm-flight-feathers', 0.65],
    ['Beelzebumon', 'fur-collar', 0.46],
    ['Cherubimon_(Virtue)', 'radiating-ear-plumes', 1.35],
  ] as const)('gives %s visible geometry for %s', (imageSlug, name, extent) => {
    const rig = createVoxelRigForSpecies({ imageSlug })!
    try {
      rig.root.updateMatrixWorld(true)
      const part = rig.root.getObjectByName(name)
      expect(part, name).toBeDefined()
      expect(visibleBounds(part!).getSize(new Vector3()).length()).toBeGreaterThan(extent)
    } finally {
      rig.dispose()
    }
  })

  it('wraps Beelzemon’s padded collar around the neck and down the jacket', () => {
    const rig = createVoxelRigForSpecies({ imageSlug: 'Beelzebumon' })!
    try {
      rig.root.updateMatrixWorld(true)
      const head = rig.root.getObjectByName('three-eyes')!.parent!
      const collar = rig.root.getObjectByName('fur-collar')!
      const neckHeight = head.getWorldPosition(new Vector3()).y
      const bounds = visibleBounds(collar)

      expect(collar.parent).toBe(head.parent)
      expect(bounds.max.y).toBeLessThan(neckHeight + 0.06)
      expect(bounds.min.y).toBeLessThan(neckHeight - 0.22)
      expect(bounds.min.z).toBeLessThan(-0.19)
    } finally {
      rig.dispose()
    }
  })

  it('rounds Beelzemon’s shoulder pads instead of adding a square plate to each front', () => {
    const rig = createVoxelRigForSpecies({ imageSlug: 'Beelzebumon' })!
    try {
      rig.root.updateMatrixWorld(true)
      const forward = new Vector3(0, 0, -1)
      const shoulderFront = (x: number) => {
        const ray = new Raycaster(new Vector3(x, 1.432, 1), forward)
        return ray.intersectObject(rig.root)[0]?.point.z
      }

      for (const side of [-1, 1]) {
        const center = shoulderFront(side * 0.374)
        const edge = shoulderFront(side * 0.448)
        expect(center).toBeGreaterThan(0.17)
        expect(edge).toBeLessThan(center! - 0.04)
      }
    } finally {
      rig.dispose()
    }
  })

  it('gives Lopmon long ears drooping from its head to just above the pedestal', () => {
    const rig = createVoxelRigForSpecies({ imageSlug: 'Lopmon' })!
    try {
      rig.root.updateMatrixWorld(true)
      for (const side of ['left', 'right']) {
        const ear = rig.root.getObjectByName(`drooping-ear-${side}`)
        expect(ear).toBeDefined()
        const bounds = visibleBounds(ear!)
        expect(bounds.min.y).toBeGreaterThanOrEqual(-0.001)
        expect(bounds.min.y).toBeLessThan(0.18)
        expect(bounds.getSize(new Vector3()).y).toBeGreaterThan(0.96)
      }
    } finally {
      rig.dispose()
    }
  })

  it('transforms the hands into axes only for Antylamon’s special and restores them in rest', () => {
    const rig = createVoxelRigForSpecies({ imageSlug: 'Andiramon' })!
    try {
      const hand = rig.root.getObjectByName('three-finger-hand')!
      const axe = rig.root.getObjectByName('treasure-axes')!
      expect(hand).toBeDefined()
      expect(axe).toBeDefined()
      expect(hand.visible).toBe(true)
      expect(axe.visible).toBe(false)
      rig.setResting(true)
      rig.playAction('special')
      expect(hand.visible).toBe(false)
      expect(axe.visible).toBe(true)
      for (let step = 1; step <= 30; step++) rig.update(0.1, step * 0.1)
      expect(rig.getCurrentAction()).toBe('rest')
      expect(hand.visible).toBe(true)
      expect(axe.visible).toBe(false)
    } finally {
      rig.dispose()
    }
  })
})
