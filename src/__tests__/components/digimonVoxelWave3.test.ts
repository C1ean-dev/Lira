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
    ['Plotmon', 'floppy-ear', 2, 0.48],
    ['Plotmon', 'neck-holy-ring', 1, 0.6],
    ['Tailmon', 'saberleomon-glove', 2, 0.48],
    ['Tailmon', 'tail-holy-ring', 1, 0.38],
    ['Angewomon', 'celestial-feather-wing', 8, 0.45],
    ['Ofanimon', 'golden-seraph-wing', 10, 0.52],
    ['Ofanimon', 'edens-javelin', 1, 1.35],
    ['Ofanimon', 'holy-shield', 1, 0.6],
    ['Holydramon', 'dragon-feather-wing', 10, 0.44],
    ['Lady_Devimon', 'crimson-left-claw', 1, 0.48],
    ['Lady_Devimon', 'black-neck-demon', 1, 0.55],
    ['Lilithmon', 'right-nazar-nail', 1, 0.42],
    ['Guilmon', 'wing-ear', 2, 0.38],
    ['Growmon', 'white-mane', 1, 0.68],
    ['Growmon', 'plasma-blade', 2, 0.49],
    ['Megalo_Growmon', 'vernier-thruster', 2, 0.56],
    ['Megalo_Growmon', 'pendulum-blade', 2, 0.6],
    ['Megalo_Growmon', 'atomic-blaster', 2, 0.42],
    ['Dukemon', 'gram-lance', 1, 1.4],
    ['Dukemon', 'aegis-shield', 1, 0.74],
    ['Megidramon', 'serpentine-body', 1, 1.0],
    ['Megidramon', 'tattered-dragon-wing', 2, 0.9],
    ['Terriermon', 'forehead-horn', 1, 0.32],
    ['Terriermon', 'floppy-ear', 2, 0.94],
    ['Galgomon', 'ammo-bandolier', 1, 0.59],
    ['Galgomon', 'twin-vulcan', 2, 0.55],
    ['Rapidmon_Perfect', 'radar-ear', 2, 0.71],
    ['Rapidmon_Perfect', 'back-revolver', 1, 0.55],
    ['Saint_Galgomon', 'shoulder-missile', 2, 0.72],
    ['Saint_Galgomon', 'gun-gauntlet', 2, 0.62],
    ['Renamon', 'violet-gauntlet', 2, 0.6],
    ['Renamon', 'white-tipped-tail', 1, 1.6],
    ['Kyubimon', 'fox-tail', 9, 0.56],
    ['Kyubimon', 'tail-foxfire', 9, 0.2],
    ['Kyubimon', 'paw-foxfire', 4, 0.2],
    ['Kyubimon', 'braided-neck-rope', 1, 0.6],
    ['Kyubimon', 'fox-eye', 2, 0.2],
    ['Kyubimon', 'neck-bow', 1, 0.46],
    ['Taomon', 'wide-sleeve', 2, 0.53],
    ['Taomon', 'onmyoji-hat', 1, 0.49],
    ['Taomon', 'shoulder-spire', 2, 0.73],
    ['Taomon', 'gold-embroidery', 1, 0.44],
    ['Taomon', 'white-tipped-tail', 1, 0.94],
    ['Taomon', 'talisman-brush', 1, 1.25],
    ['Sakuyamon', 'kongou-shakujou', 1, 1.75],
    ['Sakuyamon', 'fox-pipe', 4, 0.32],
  ] as const)('gives %s visible geometry for %s', (imageSlug, feature, count, extent) => {
    const rig = createVoxelRigForSpecies({ imageSlug })!
    try {
      rig.root.updateMatrixWorld(true)
      const parts = rig.root.getObjectsByProperty('name', feature)
      expect(parts).toHaveLength(count)
      for (const part of parts) {
        expect(visibleBounds(part).getSize(new Vector3()).length()).toBeGreaterThan(extent)
      }
    } finally {
      rig.dispose()
    }
  })

  it.each([
    ['Lady_Devimon', 'tattered-bat-wing', 2],
    ['Lilithmon', 'demon-lord-wing', 4],
  ] as const)('keeps the large wings of %s pointed down', (imageSlug, wingName, count) => {
    const rig = createVoxelRigForSpecies({ imageSlug })!
    try {
      rig.root.updateMatrixWorld(true)
      const wings = rig.root.getObjectsByProperty('name', wingName)
      expect(wings).toHaveLength(count)
      const wingBounds = wings.map((wing) => ({
        bounds: visibleBounds(wing),
        pivotY: wing.getWorldPosition(new Vector3()).y,
      }))
      const largeWings = wingBounds.filter(({ bounds }) => bounds.getSize(new Vector3()).x > 0.7)
      expect(largeWings).toHaveLength(2)
      for (const { bounds, pivotY } of largeWings) {
        expect(pivotY - bounds.min.y).toBeGreaterThan(0.75)
        expect(bounds.max.y - pivotY).toBeLessThan(0.06)
      }
      if (imageSlug === 'Lilithmon') {
        const [upper, lower] = wingBounds
        expect(upper.bounds.min.y).toBeGreaterThan(lower.bounds.max.y)
      }
    } finally {
      rig.dispose()
    }
  })

  it('hangs both of Terriermon’s ears from beside the head down to its paws', () => {
    const rig = createVoxelRigForSpecies({ imageSlug: 'Terriermon' })!
    try {
      rig.root.updateMatrixWorld(true)
      const ears = rig.root.getObjectsByProperty('name', 'floppy-ear')
      expect(ears).toHaveLength(2)
      for (const ear of ears) {
        const bounds = visibleBounds(ear)
        expect(bounds.min.y).toBeGreaterThan(-0.001)
        expect(bounds.min.y).toBeLessThan(0.18)
        expect(bounds.max.y).toBeGreaterThan(1.5)
      }
    } finally {
      rig.dispose()
    }
  })

  it.each([
    'Nyaromon', 'Plotmon', 'Tailmon', 'Angewomon', 'Ofanimon', 'Holydramon', 'Lady_Devimon', 'Lilithmon',
    'Guilmon', 'Growmon', 'Megalo_Growmon', 'Dukemon', 'Megidramon',
    'Terriermon', 'Galgomon', 'Rapidmon_Perfect', 'Saint_Galgomon',
    'Renamon', 'Kyubimon', 'Taomon', 'Sakuyamon',
  ])(
    'grounds %s and keeps the special playable',
    (imageSlug) => {
      const rig = createVoxelRigForSpecies({ imageSlug })!
      try {
        rig.root.updateMatrixWorld(true)
        const bounds = visibleBounds(rig.root)
        expect(bounds.min.y).toBeCloseTo(0)
        expect(bounds.max.y).toBeLessThan(2.6)
        rig.playAction('special')
        for (let step = 1; step <= 12; step++) rig.update(0.1, step * 0.1)
        expect(rig.getCurrentAction()).toBe('special')
        expect(rig.getDebugState().fireballScale).toBeGreaterThan(0)
        for (let step = 13; step <= 30; step++) rig.update(0.1, step * 0.1)
        expect(rig.getCurrentAction()).toBe('idle')
      } finally {
        rig.dispose()
      }
    }
  )

  it.each([
    ['Tanemon', 0.58, 0.56],
    ['Pukamon', 0.6, 0.75],
  ])('grounds %s and gives its new silhouette depth', (imageSlug, width, depth) => {
    const rig = createVoxelRigForSpecies({ imageSlug })!
    try {
      rig.root.updateMatrixWorld(true)
      const bounds = visibleBounds(rig.root)
      expect(bounds.min.y).toBeCloseTo(0)
      expect(bounds.max.x).toBeGreaterThan(width)
      expect(bounds.min.z).toBeLessThan(-depth)
    } finally {
      rig.dispose()
    }
  })

  it.each([
    ['Palmon', 'hibiscus', 1, 0.65],
    ['Palmon', 'vine-claws', 2, 0.5],
    ['Togemon', 'boxing-glove', 2, 0.45],
    ['Lilimon', 'leaf-wing', 4, 0.38],
    ['Rosemon', 'tifaret', 1, 0.13],
    ['Rosemon', 'thorn-whip', 1, 0.65],
    ['Gomamon', 'dorsal-crest', 1, 0.48],
    ['Gomamon', 'clawed-flipper', 4, 0.42],
    ['Ikkakumon', 'mithril-horn', 1, 0.48],
    ['Ikkakumon', 'walrus-tusk', 2, 0.24],
    ['Zudomon', 'shell-armor', 1, 0.85],
    ['Zudomon', 'thor-hammer', 1, 0.65],
    ['Vikemon', 'back-morningstar', 2, 0.7],
    ['Vikemon', 'crystal-beard', 1, 0.45],
  ] as const)('grounds %s and gives it visible geometry for %s', (imageSlug, name, count, extent) => {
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
