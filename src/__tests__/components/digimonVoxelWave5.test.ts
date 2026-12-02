import { describe, expect, it } from 'vitest'
import { Box3, Mesh, Vector3, type Object3D } from 'three'
import { createVoxelRigForSpecies } from '../../components/chat/digibot/voxel/voxelRegistry'

const signatureParts = [
  ['Elecmon', 'tail-fan'],
  ['Leomon', 'beast-sword'],
  ['Saber_Leomon', 'saber-fangs'],
  ['Betamon', 'dorsal-crest'],
  ['Seadramon', 'coiled-body'],
  ['Mega_Seadramon', 'lightning-javelin'],
  ['Metal_Seadramon', 'nose-cannon'],
  ['Kuwagamon', 'scissor-jaws'],
  ['Airdramon', 'flight-wings'],
  ['Sukamon', 'spiral-body'],
  ['Wizarmon', 'sun-staff'],
  ['Gottsumon', 'stone-cranium'],
  ['Gazimon', 'rabbit-ears'],
  ['Candmon', 'living-flame'],
  ['Bakemon', 'spectral-shroud'],
  ['Fantomon', 'soul-scythe'],
  ['Unimon', 'masked-horn'],
  ['Yukidarumon', 'coal-face'],
  ['Whamon', 'tail-flukes'],
  ['Shellmon', 'spiral-shell'],
  ['Mojyamon', 'bone-boomerang'],
  ['Vegimon', 'vine-arms'],
  ['Pico_Devimon', 'bat-wings'],
  ['Devimon', 'death-claws'],
  ['Vamdemon', 'vampire-cape'],
  ['Venom_Vamdemon', 'abdomen-maw'],
  ['Piemon', 'trump-swords'],
  ['Etemon', 'monzaemon-charm'],
  ['Metal_Etemon', 'king-etching'],
  ['Pinochimon', 'bullet-hammer'],
  ['Apocalymon', 'crescent-helm'],
  ['Diablomon', 'long-claws'],
] as const

function visibleBounds(root: Object3D) {
  const bounds = new Box3()
  root.traverseVisible((part) => {
    if (part instanceof Mesh) bounds.expandByObject(part, true)
  })
  return bounds
}

describe('Digimon voxel Wave 5', () => {
  it.each(signatureParts)('builds %s with visible geometry for its %s', (imageSlug, name) => {
    const rig = createVoxelRigForSpecies({ imageSlug })!
    try {
      rig.root.updateMatrixWorld(true)
      const part = rig.root.getObjectByName(name)
      expect(part, name).toBeDefined()
      let vertices = 0
      part!.traverseVisible((object) => {
        if (object instanceof Mesh) vertices += object.geometry.getAttribute('position').count
      })
      expect(vertices).toBeGreaterThan(40)

      const bounds = new Box3().setFromObject(part!, true)
      expect(bounds.getSize(new Vector3()).length()).toBeGreaterThan(0.22)
    } finally {
      rig.dispose()
    }
  })

  it.each(['Seadramon', 'Mega_Seadramon', 'Metal_Seadramon', 'Airdramon', 'Whamon'])(
    '%s has a continuous body with its face above the base',
    (imageSlug) => {
      const rig = createVoxelRigForSpecies({ imageSlug })!
      try {
        rig.root.updateMatrixWorld(true)
        const bodyPart = rig.root.getObjectByName('aquatic-body')!
        const headPart = rig.root.getObjectByName('aquatic-head')!
        const body = new Box3().setFromObject(bodyPart.children[0], true)
        const head = visibleBounds(headPart)
        expect(body.min.y).toBeGreaterThanOrEqual(-0.001)
        expect(head.getCenter(new Vector3()).y).toBeGreaterThan(body.getCenter(new Vector3()).y)
        expect(head.intersectsBox(body)).toBe(true)
      } finally {
        rig.dispose()
      }
    }
  )

  it('fans out SaberLeomon’s mane beyond its saber fangs in separate plumes', () => {
    const rig = createVoxelRigForSpecies({ imageSlug: 'Saber_Leomon' })!
    try {
      rig.root.updateMatrixWorld(true)
      const mane = rig.root.getObjectByName('mane-plumes')!
      const fangs = rig.root.getObjectByName('saber-fangs')!
      expect(mane.children.length).toBeGreaterThanOrEqual(6)
      expect(visibleBounds(mane).getSize(new Vector3()).x).toBeGreaterThan(1.1)
      expect(visibleBounds(fangs).getSize(new Vector3()).y).toBeGreaterThan(0.6)
    } finally {
      rig.dispose()
    }
  })

  it.each([
    ['Wizarmon', 'skull-badge', 'embroidered-cape'],
    ['Candmon', 'flame-eyes', 'flame-mouth'],
    ['Pinochimon', 'cross-frame', 'revolver-cylinder'],
    ['Apocalymon', 'crescent-helm', 'lined-cape'],
  ] as const)('gives %s distinct geometry for %s and %s', (imageSlug, first, second) => {
    const rig = createVoxelRigForSpecies({ imageSlug })!
    try {
      rig.root.updateMatrixWorld(true)
      const a = rig.root.getObjectByName(first)
      const b = rig.root.getObjectByName(second)
      expect(a, first).toBeDefined()
      expect(b, second).toBeDefined()
      expect(visibleBounds(a!).getSize(new Vector3()).length()).toBeGreaterThan(0.2)
      expect(visibleBounds(b!).getSize(new Vector3()).length()).toBeGreaterThan(0.2)

      if (imageSlug === 'Candmon') {
        expect(a!.parent?.name).toBe('living-flame')
        expect(b!.parent).toBe(a!.parent)
        expect(visibleBounds(a!).min.y).toBeGreaterThan(visibleBounds(b!).max.y)
      }
      if (imageSlug === 'Pinochimon') {
        expect(visibleBounds(a!).max.z).toBeLessThan(0)
        expect(b!.parent?.name).toBe('bullet-hammer')
      }
      if (imageSlug === 'Apocalymon') {
        expect(visibleBounds(a!).max.y).toBeGreaterThan(visibleBounds(b!).max.y)
        expect(visibleBounds(b!).getSize(new Vector3()).y).toBeGreaterThan(1.1)
        const bounds = visibleBounds(rig.root)
        expect(bounds.min.y).toBeCloseTo(0)
        expect(bounds.max.y).toBeLessThan(2.6)
      }
    } finally {
      rig.dispose()
    }
  })
})
