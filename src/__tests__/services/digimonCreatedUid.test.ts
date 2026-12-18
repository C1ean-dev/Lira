import { expect, it } from 'vitest'
import { createCaughtDigimon } from '../../services/bots/digimonStore'

it('creates distinct cryptographically generated Digimon IDs', () => {
  const params = {
    speciesId: 2, rareData: false, level: 5,
    ivs: { hp: 10, atk: 10, def: 10, spa: 10, spd: 10, spe: 10 },
    ivPercent: 50, now: 1000,
  }
  const ids = Array.from({ length: 10 }, () => createCaughtDigimon(params).uid)
  expect(ids.every(id => /^dg-[a-f0-9]{16}$/.test(id))).toBe(true)
  expect(new Set(ids).size).toBe(ids.length)
})
