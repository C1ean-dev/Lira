import { Box3, Vector3 } from 'three'
import { expect, it } from 'vitest'
import { createVoxelRigForSpecies } from '../../components/chat/digibot/voxel/voxelRegistry'

const silhouettes = [
  ['Koromon', 'floppy-ear', 2, 0.7],
  ['Agumon', 'rounded-dinosaur-muzzle', 1, 0.8],
  ['Greymon', 'three-horn-skull', 1, 1.1],
  ['Metal_Greymon', 'trident-arm', 1, 0.72],
  ['War_Greymon', 'dramon-killer', 2, 0.72],
  ['Tunomon', 'curved-steel-horn', 1, 0.6],
  ['Gabumon', 'striped-pelt', 1, 0.95],
  ['Garurumon', 'shoulder-fur-blade', 2, 0.58],
  ['Were_Garurumon', 'ripped-denim-leg', 2, 0.64],
  ['Metal_Garurumon', 'mechanical-wing', 2, 0.8],
  ['Omegamon', 'grey-sword', 1, 1.0],
  ['Omegamon', 'garuru-cannon', 1, 0.64],
  ['Tokomon', 'toothed-jaw', 1, 0.6],
  ['Patamon', 'membrane-ear', 2, 0.74],
  ['Angemon', 'holy-feather-wing', 6, 0.4],
  ['Holy_Angemon', 'holy-feather-wing', 8, 0.4],
  ['Seraphimon', 'holy-feather-wing', 10, 0.4],
  ['Chibimon', 'swept-ear', 2, 0.42],
  ['V-mon', 'forehead-v', 1, 0.42],
  ['XV-mon', 'white-dragon-wing', 2, 0.8],
  ['Paildramon', 'desperado-blaster', 2, 0.66],
  ['Imperialdramon(Dragon_Mode)', 'positron-laser', 1, 0.72],
  ['Fladramon', 'flame-gauntlet', 2, 0.46],
  ['Lighdramon', 'lightning-spike', 3, 0.32],
  ['Magnamon', 'miracle-pauldron', 2, 0.43],
] as const

it.each(silhouettes)('builds %s with %s', (imageSlug, name, count, extent) => {
  const rig = createVoxelRigForSpecies({ imageSlug })!
  try {
    rig.root.updateMatrixWorld(true)
    const parts = rig.root.getObjectsByProperty('name', name)
    expect(parts).toHaveLength(count)
    for (const part of parts) {
      const { x, y, z } = new Box3().setFromObject(part, true).getSize(new Vector3())
      expect(Math.max(x, y, z)).toBeGreaterThan(extent)
    }
  } finally {
    rig.dispose()
  }
})
