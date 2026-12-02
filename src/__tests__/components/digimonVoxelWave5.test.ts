import { describe, expect, it } from 'vitest'
import { Box3, Mesh, Vector3, type Object3D } from 'three'
import { createVoxelRigForSpecies } from '../../components/chat/digibot/voxel/voxelRegistry'

const signatureParts = [
  ['Elecmon', 'tail-fan'],
  ['Leomon', 'beast-sword'],
  ['Betamon', 'dorsal-crest'],
  ['Seadramon', 'coiled-body'],
  ['Mega_Seadramon', 'lightning-javelin'],
  ['Metal_Seadramon', 'nose-cannon'],
  ['Kuwagamon', 'scissor-jaws'],
  ['Airdramon', 'flight-wings'],
  ['Sukamon', 'spiral-body'],
  ['Gottsumon', 'stone-cranium'],
  ['Gazimon', 'rabbit-ears'],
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
})
