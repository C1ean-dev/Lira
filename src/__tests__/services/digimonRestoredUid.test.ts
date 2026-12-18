import { expect, it } from 'vitest'
import { getDigibotProfileState, resetDigibotProfileState, restoreAccountDigimon } from '../../services/bots/digimonStore'

it('generates missing imported Digimon IDs and preserves existing saved IDs', () => {
  const userId = 'secure-restored-digimon-test'
  try {
    expect(restoreAccountDigimon({
      tamer: { digimons: [{ speciesId: 2 }, { speciesId: 2 }, { speciesId: 2, uid: 'dg-existing' }] },
    }, userId)).toBe(true)
    const ids = getDigibotProfileState(userId).tamers[userId].digimons.map(digimon => digimon.uid)
    expect(ids[0]).toMatch(/^dg-[a-f0-9]{16}$/)
    expect(ids[1]).toMatch(/^dg-[a-f0-9]{16}$/)
    expect(ids[0]).not.toBe(ids[1])
    expect(ids[2]).toBe('dg-existing')
  } finally {
    resetDigibotProfileState(userId)
  }
})
