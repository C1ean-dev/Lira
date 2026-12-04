import { describe, expect, it } from 'vitest'
import {
  computeAnomalyLevel,
  createAnomalyBattle,
  executeBattleTurn,
  formatAttributeMatchupLabel,
  getAttributeMultiplier,
  getReferenceTeamLevel,
  getWeaknessAttribute,
} from '../../services/bots/digimonBattle'
import { getDigimonSpeciesById } from '../../services/bots/digimonCatalog'
import {
  createCaughtDigimon,
  getOrCreateTamer,
  registerDigimonCatch,
  resetDigibotProfileState,
  getDigibotProfileState,
  type WildDigimonSpawn,
} from '../../services/bots/digimonStore'

function makeTestSpawn(speciesId: number, level: number, rareData = false): WildDigimonSpawn {
  return {
    spawnId: `spawn-${speciesId}-${level}`,
    speciesId,
    rareData,
    level,
    ivs: { hp: 15, atk: 15, def: 15, spa: 15, spd: 15, spe: 15 },
    ivPercent: 48.4,
    spawnedAt: 1000,
    channelId: 'bot-digibot',
  }
}

describe('digimonBattle engine', () => {
  it('computes attribute triangle multipliers and weakness hints', () => {
    expect(getAttributeMultiplier('Vaccine', 'Virus')).toBe(1.3)
    expect(getAttributeMultiplier('Virus', 'Data')).toBe(1.3)
    expect(getAttributeMultiplier('Data', 'Vaccine')).toBe(1.3)

    expect(getAttributeMultiplier('Virus', 'Vaccine')).toBe(0.8)
    expect(getAttributeMultiplier('Data', 'Virus')).toBe(0.8)
    expect(getAttributeMultiplier('Vaccine', 'Data')).toBe(0.8)

    expect(getAttributeMultiplier('Free', 'Virus')).toBe(1.0)
    expect(getAttributeMultiplier('Vaccine', 'Vaccine')).toBe(1.0)

    expect(getWeaknessAttribute('Virus')).toBe('Vaccine')
    expect(getWeaknessAttribute('Data')).toBe('Virus')
    expect(getWeaknessAttribute('Vaccine')).toBe('Data')
    expect(getWeaknessAttribute('Free')).toBeNull()

    expect(formatAttributeMatchupLabel('Vaccine', 'Virus')).toEqual({
      label: 'Super efetivo (+30%)',
      tone: 'effective',
    })
    expect(formatAttributeMatchupLabel('Virus', 'Vaccine')).toEqual({
      label: 'Pouco efetivo (-20%)',
      tone: 'resist',
    })
  })

  it('scales reference level from top 2 party members and computes rarity-aware anomaly levels', () => {
    const roomId = 'ROOM-BATTLE-SCALE'
    resetDigibotProfileState(roomId)
    const state = getDigibotProfileState(roomId)
    expect(getReferenceTeamLevel(state)).toBe(5)

    const tamer = getOrCreateTamer(state, 'u-scale', 'Tai')
    const d1 = createCaughtDigimon({
      speciesId: 2,
      rareData: false,
      level: 4,
      ivs: { hp: 10, atk: 10, def: 10, spa: 10, spd: 10, spe: 10 },
      ivPercent: 32,
    })
    const d2 = createCaughtDigimon({
      speciesId: 7,
      rareData: false,
      level: 12,
      ivs: { hp: 10, atk: 10, def: 10, spa: 10, spd: 10, spe: 10 },
      ivPercent: 32,
    })
    const d3 = createCaughtDigimon({
      speciesId: 13,
      rareData: false,
      level: 18,
      ivs: { hp: 10, atk: 10, def: 10, spa: 10, spd: 10, spe: 10 },
      ivPercent: 32,
    })
    registerDigimonCatch(tamer, d1)
    registerDigimonCatch(tamer, d2)
    registerDigimonCatch(tamer, d3)

    expect(getReferenceTeamLevel(state, tamer)).toBe(15) // avg(18, 12)
    expect(getReferenceTeamLevel(state)).toBe(18) // fallback from room tamers max

    const commonSpecies = getDigimonSpeciesById(1)! // Koromon (common)
    const megaSpecies = getDigimonSpeciesById(5)! // WarGreymon (mega)
    expect(computeAnomalyLevel(commonSpecies, 15, () => 0)).toBe(14)
    expect(computeAnomalyLevel(commonSpecies, 15, () => 0.99)).toBe(15)
    expect(computeAnomalyLevel(megaSpecies, 15, () => 0)).toBe(16)
    expect(computeAnomalyLevel(megaSpecies, 15, () => 0.99)).toBe(18)
    expect(computeAnomalyLevel(megaSpecies, 1, () => 0)).toBe(3)
  })

  it('creates battle with selected partner leading and handles attack, special cooldown, defend, switch, and flee', () => {
    const roomId = 'ROOM-BATTLE-TURNS'
    resetDigibotProfileState(roomId)
    const state = getDigibotProfileState(roomId)
    const tamer = getOrCreateTamer(state, 'u-turns', 'Matt')

    const agumon = createCaughtDigimon({
      speciesId: 2, // Agumon (Vaccine)
      rareData: false,
      level: 10,
      ivs: { hp: 20, atk: 20, def: 20, spa: 20, spd: 20, spe: 20 },
      ivPercent: 64.5,
    })
    const gabumon = createCaughtDigimon({
      speciesId: 7, // Gabumon (Data)
      rareData: false,
      level: 10,
      ivs: { hp: 20, atk: 20, def: 20, spa: 20, spd: 20, spe: 20 },
      ivPercent: 64.5,
    })
    registerDigimonCatch(tamer, agumon)
    registerDigimonCatch(tamer, gabumon)
    tamer.selectedDigimonUid = gabumon.uid

    const enemySpecies = getDigimonSpeciesById(69)! // DemiDevimon or Rookie Virus
    const spawn = makeTestSpawn(enemySpecies.id, 9)
    const battle = createAnomalyBattle(spawn, enemySpecies, tamer, 5000)

    expect(battle.activeMemberIndex).toBe(1) // selected partner leads
    expect(battle.party).toHaveLength(2)
    expect(battle.enemy.hp).toBe(battle.enemy.maxHp)

    // Turn 1: Special puts cooldown at 2
    const t1 = executeBattleTurn(battle, { type: 'special' }, () => 0.5)
    expect(t1.outcome).toBe('ongoing')
    expect(t1.battle.turn).toBe(2)
    expect(t1.battle.enemy.hp).toBeLessThan(battle.enemy.maxHp)
    expect(t1.battle.party[1].specialCooldown).toBe(2)

    // Blocked special during cooldown does not advance turn
    const blockedSpecial = executeBattleTurn(t1.battle, { type: 'special' }, () => 0.5)
    expect(blockedSpecial.error).toContain('recarga')
    expect(blockedSpecial.battle.turn).toBe(2)

    // Turn 2: Defend grants charged and mitigates enemy hit, ticks cooldown -> 1
    t1.battle.party[1].hp = Math.max(10, t1.battle.party[1].hp - 15)
    const hpBeforeDefend = t1.battle.party[1].hp
    const t2 = executeBattleTurn(t1.battle, { type: 'defend' }, () => 0.5)
    expect(t2.outcome).toBe('ongoing')
    expect(t2.battle.party[1].charged).toBe(true)
    expect(t2.battle.party[1].specialCooldown).toBe(1)
    expect(t2.turnLog.some((l) => l.includes('postura defensiva'))).toBe(true)
    expect(t2.battle.party[1].hp).toBeLessThanOrEqual(t2.battle.party[1].maxHp)
    expect(hpBeforeDefend).toBeGreaterThan(0)

    // Turn 3: Switch to slot #1 (Agumon), cooldown on Gabumon ticks -> 0
    const invalidSameSwitch = executeBattleTurn(t2.battle, { type: 'switch', targetSlot: 2 }, () => 0.5)
    expect(invalidSameSwitch.error).toContain('já está na linha de frente')
    const invalidRangeSwitch = executeBattleTurn(t2.battle, { type: 'switch', targetSlot: 9 }, () => 0.5)
    expect(invalidRangeSwitch.error).toContain('Slot inválido')

    const t3 = executeBattleTurn(t2.battle, { type: 'switch', targetSlot: 1 }, () => 0.5)
    expect(t3.outcome).toBe('ongoing')
    expect(t3.battle.activeMemberIndex).toBe(0)
    expect(t3.battle.party[1].specialCooldown).toBe(0)

    // Turn 4: Attack with Agumon
    const t4 = executeBattleTurn(t3.battle, { type: 'attack' }, () => 0.5)
    expect(t4.outcome).toBe('ongoing')
    expect(t4.battle.turn).toBe(5)

    // Flee
    const fled = executeBattleTurn(t4.battle, { type: 'flee' }, () => 0.5)
    expect(fled.outcome).toBe('fled')
  })

  it('telegraphs enemy charging attack, auto-switches on faint, and resolves defeat and victory', () => {
    const roomId = 'ROOM-BATTLE-OUTCOMES'
    resetDigibotProfileState(roomId)
    const state = getDigibotProfileState(roomId)
    const tamer = getOrCreateTamer(state, 'u-out', 'Sora')

    const p1 = createCaughtDigimon({
      speciesId: 2,
      rareData: false,
      level: 5,
      ivs: { hp: 10, atk: 10, def: 10, spa: 10, spd: 10, spe: 10 },
      ivPercent: 32,
    })
    const p2 = createCaughtDigimon({
      speciesId: 7,
      rareData: false,
      level: 5,
      ivs: { hp: 10, atk: 10, def: 10, spa: 10, spd: 10, spe: 10 },
      ivPercent: 32,
    })
    registerDigimonCatch(tamer, p1)
    registerDigimonCatch(tamer, p2)

    const enemySpecies = getDigimonSpeciesById(3)! // Greymon
    const spawn = makeTestSpawn(enemySpecies.id, 6)
    const battle = createAnomalyBattle(spawn, enemySpecies, tamer, 1000)

    // Turn 2+ with rng = 0.1 triggers enemy charge telegraph
    battle.turn = 2
    const chargedTurn = executeBattleTurn(battle, { type: 'attack' }, () => 0.1)
    expect(chargedTurn.outcome).toBe('ongoing')
    expect(chargedTurn.battle.enemy.charging).toBe(true)
    expect(chargedTurn.turnLog.some((l) => l.includes('concentrando energia'))).toBe(true)

    // Next turn unleashes Ataque Sobrecarregado and resets charging
    chargedTurn.battle.party[0].hp = 1
    const faintAndSwitch = executeBattleTurn(chargedTurn.battle, { type: 'defend' }, () => 0.5)
    expect(faintAndSwitch.outcome).toBe('ongoing')
    expect(faintAndSwitch.battle.enemy.charging).toBe(false)
    expect(faintAndSwitch.battle.party[0].hp).toBe(0)
    expect(faintAndSwitch.battle.activeMemberIndex).toBe(1) // auto-switched to p2

    // Cannot switch to KO slot #1
    const switchKo = executeBattleTurn(faintAndSwitch.battle, { type: 'switch', targetSlot: 1 }, () => 0.5)
    expect(switchKo.error).toContain('KO')

    // Last ally faints -> defeat
    faintAndSwitch.battle.party[1].hp = 1
    faintAndSwitch.battle.enemy.spe = 999
    const defeated = executeBattleTurn(faintAndSwitch.battle, { type: 'attack' }, () => 0.5)
    expect(defeated.outcome).toBe('defeat')

    // Victory when enemy HP drops to 0
    const winningBattle = createAnomalyBattle(spawn, enemySpecies, tamer, 2000)
    winningBattle.enemy.hp = 1
    winningBattle.party[0].spe = 999
    const won = executeBattleTurn(winningBattle, { type: 'attack' }, () => 0.5)
    expect(won.outcome).toBe('victory')
    expect(won.battle.enemy.hp).toBe(0)
  })

  it('excludes locked or high-stress partners from battle party and tracks participation accurately', () => {
    const roomId = 'ROOM-BATTLE-ELIGIBILITY'
    resetDigibotProfileState(roomId)
    const state = getDigibotProfileState(roomId)
    const tamer = getOrCreateTamer(state, 'u-elig', 'Ken')

    const healthyLead = createCaughtDigimon({
      speciesId: 2,
      rareData: false,
      level: 8,
      ivs: { hp: 15, atk: 15, def: 15, spa: 15, spd: 15, spe: 15 },
      ivPercent: 48,
    })
    const restingMon = createCaughtDigimon({
      speciesId: 7,
      rareData: false,
      level: 8,
      ivs: { hp: 15, atk: 15, def: 15, spa: 15, spd: 15, spe: 15 },
      ivPercent: 48,
    })
    restingMon.restingUntil = 500_000
    restingMon.recoveryReason = 'rest'

    const stressedMon = createCaughtDigimon({
      speciesId: 13,
      rareData: false,
      level: 8,
      ivs: { hp: 15, atk: 15, def: 15, spa: 15, spd: 15, spe: 15 },
      ivPercent: 48,
    })
    stressedMon.stress = 80

    const benchHealthy = createCaughtDigimon({
      speciesId: 44,
      rareData: false,
      level: 8,
      ivs: { hp: 15, atk: 15, def: 15, spa: 15, spd: 15, spe: 15 },
      ivPercent: 48,
    })

    registerDigimonCatch(tamer, healthyLead)
    registerDigimonCatch(tamer, restingMon)
    registerDigimonCatch(tamer, stressedMon)
    registerDigimonCatch(tamer, benchHealthy)

    const enemySpecies = getDigimonSpeciesById(3)!
    const spawn = makeTestSpawn(enemySpecies.id, 6)
    const battle = createAnomalyBattle(spawn, enemySpecies, tamer, 10_000)

    expect(battle.party.map((m) => m.uid)).toEqual([healthyLead.uid, benchHealthy.uid])
    expect(battle.party[0].participated).toBe(true)
    expect(battle.party[1].participated).toBe(false)

    // Win immediately without switching -> benchHealthy stays participated: false
    battle.enemy.hp = 1
    battle.party[0].spe = 999
    const won = executeBattleTurn(battle, { type: 'attack' }, () => 0.5)
    expect(won.outcome).toBe('victory')
    expect(won.battle.party[0].participated).toBe(true)
    expect(won.battle.party[1].participated).toBe(false)
  })
})
