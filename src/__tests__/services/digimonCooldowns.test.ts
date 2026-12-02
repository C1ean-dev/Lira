import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  BATTLE_FLEE_COOLDOWN_MS,
  CARE_COOLDOWN_MS,
  DIGIMON_REST_LOCK_MS,
  MANUAL_EVENT_COOLDOWN_MS,
  MANUAL_SPAWN_COOLDOWN_MS,
  formatCooldownLabel,
  getCommandCooldown,
  getDigibotCooldowns,
} from '../../services/bots/digimonCooldowns'
import {
  createCaughtDigimon,
  getDigibotSpaceState,
  getDigibotStateVersion,
  getOrCreateTamer,
  importDigibotSpaceState,
  registerDigimonCatch,
  resetDigibotSpaceState,
  saveDigibotSpaceState,
  subscribeDigibotState,
  clearDigibotSpaceSpawn,
} from '../../services/bots/digimonStore'

describe('digimonCooldowns & reactive store notifications', () => {
  const ROOM_ID = 'ROOM-COOLDOWN-TEST'

  beforeEach(() => {
    resetDigibotSpaceState(ROOM_ID)
  })

  it('computes care, event, and anomaly cooldowns accurately', () => {
    const state = getDigibotSpaceState(ROOM_ID)
    const tamer = getOrCreateTamer(state, 'u-1', 'Tai')
    const now = 1_000_000

    expect(CARE_COOLDOWN_MS).toBe(5 * 60_000)
    expect(DIGIMON_REST_LOCK_MS).toBe(5 * 60_000)
    expect(BATTLE_FLEE_COOLDOWN_MS).toBe(5 * 60_000)

    // No cooldowns active initially
    const initial = getDigibotCooldowns(state, tamer, now)
    expect(initial.care.ready).toBe(true)
    expect(initial.event.ready).toBe(true)
    expect(initial.anomaly.ready).toBe(true)
    expect(initial.battle.ready).toBe(true)
    expect(initial.recovery.ready).toBe(true)

    // Activate all cooldowns
    const digimon = createCaughtDigimon({
      speciesId: 2,
      rareData: false,
      level: 5,
      ivs: { hp: 10, atk: 10, def: 10, spa: 10, spd: 10, spe: 10 },
      ivPercent: 32,
    })
    digimon.restingUntil = now + 120_000
    digimon.recoveryReason = 'rest'
    registerDigimonCatch(tamer, digimon)
    tamer.lastCareAt = now - 10_000 // 4m50s left
    tamer.lastEventAt = now - 60_000 // 4m left
    tamer.battleCooldownUntil = now + 90_000 // 1m30s left
    state.lastManualSpawnAt = now - 3_000 // 5s left

    const active = getDigibotCooldowns(state, tamer, now, digimon)
    expect(active.care.ready).toBe(false)
    expect(active.care.remainingMs).toBe(CARE_COOLDOWN_MS - 10_000)
    expect(active.care.remainingRatio).toBeCloseTo((CARE_COOLDOWN_MS - 10_000) / CARE_COOLDOWN_MS, 4)

    expect(active.event.ready).toBe(false)
    expect(active.event.remainingMs).toBe(MANUAL_EVENT_COOLDOWN_MS - 60_000)

    expect(active.anomaly.ready).toBe(false)
    expect(active.anomaly.remainingMs).toBe(MANUAL_SPAWN_COOLDOWN_MS - 3_000)

    expect(active.battle.ready).toBe(false)
    expect(active.battle.remainingMs).toBe(90_000)

    expect(active.recovery.ready).toBe(false)
    expect(active.recovery.remainingMs).toBe(120_000)

    // Pending micro-event allows responding immediately without cooldown
    tamer.pendingEvent = {
      instanceId: 'ev-1',
      eventId: 'corrupted_data',
      digimonUid: 'dg-1',
      createdAt: now,
    }
    const withPendingEvent = getDigibotCooldowns(state, tamer, now)
    expect(withPendingEvent.event.ready).toBe(true)
    expect(withPendingEvent.event.remainingMs).toBe(0)
  })

  it('maps commands and aliases to their cooldown entries and ignores non-cooldown commands', () => {
    const state = getDigibotSpaceState(ROOM_ID)
    const tamer = getOrCreateTamer(state, 'u-1', 'Tai')
    const now = 2_000_000
    tamer.lastCareAt = now - 5_000
    tamer.lastEventAt = now - 5_000
    state.lastManualSpawnAt = now - 2_000

    const snap = getDigibotCooldowns(state, tamer, now)

    expect(getCommandCooldown('/care alimentar', snap)?.key).toBe('care')
    expect(getCommandCooldown('/care alimentar food_light', snap)?.key).toBe('care')
    expect(getCommandCooldown('/cuidar descansar', snap)?.key).toBe('care')
    expect(getCommandCooldown('/care carinho', snap)?.key).toBe('care')
    expect(getCommandCooldown('/care', snap)).toBeNull()

    tamer.battleCooldownUntil = now + 60_000
    const partner = createCaughtDigimon({
      speciesId: 2,
      rareData: false,
      level: 5,
      ivs: { hp: 10, atk: 10, def: 10, spa: 10, spd: 10, spe: 10 },
      ivPercent: 32,
    })
    partner.restingUntil = now + 180_000
    partner.recoveryReason = 'defeat'
    registerDigimonCatch(tamer, partner)
    const lockedSnap = getDigibotCooldowns(state, tamer, now, partner)
    expect(getCommandCooldown('/battle', lockedSnap)?.key).toBe('recovery')
    expect(getCommandCooldown('/battle attack', lockedSnap)).toBeNull()
    expect(getCommandCooldown('/train atk', lockedSnap)?.key).toBe('recovery')
    expect(getCommandCooldown('/dedigivolve', lockedSnap)?.key).toBe('recovery')

    expect(getCommandCooldown('/event', snap)?.key).toBe('event')
    expect(getCommandCooldown('/evento', snap)?.key).toBe('event')
    expect(getCommandCooldown('/event ev-1 1', snap)).toBeNull()
    expect(getCommandCooldown('/event 2', snap)).toBeNull()

    expect(getCommandCooldown('/anomaly', snap)?.key).toBe('anomaly')
    expect(getCommandCooldown('/spawn', snap)?.key).toBe('anomaly')
    expect(getCommandCooldown('/invasao', snap)?.key).toBe('anomaly')

    expect(getCommandCooldown('/train atk', snap)).toBeNull()
    expect(getCommandCooldown('/info', snap)).toBeNull()
    expect(getCommandCooldown('/shop', snap)).toBeNull()
  })

  it('formats cooldown labels cleanly for seconds and minutes', () => {
    expect(formatCooldownLabel(0)).toBe('')
    expect(formatCooldownLabel(-100)).toBe('')
    expect(formatCooldownLabel(500)).toBe('1s')
    expect(formatCooldownLabel(28_400)).toBe('29s')
    expect(formatCooldownLabel(65_000)).toBe('1:05')
    expect(formatCooldownLabel(300_000)).toBe('5:00')
  })

  it('notifies subscribers on save, import, clearSpawn, and reset', () => {
    const listener = vi.fn()
    const unsubscribe = subscribeDigibotState(listener)
    const v0 = getDigibotStateVersion()

    const state = getDigibotSpaceState(ROOM_ID)
    getOrCreateTamer(state, 'u-sub', 'Matt').bits = 50
    saveDigibotSpaceState(ROOM_ID, state)
    expect(listener).toHaveBeenCalledTimes(1)
    expect(getDigibotStateVersion()).toBe(v0 + 1)

    clearDigibotSpaceSpawn(ROOM_ID)
    expect(listener).toHaveBeenCalledTimes(2)

    const imported = importDigibotSpaceState(ROOM_ID, {
      ...state,
      updatedAt: state.updatedAt + 100,
    })
    expect(imported).toBe(true)
    expect(listener).toHaveBeenCalledTimes(3)

    resetDigibotSpaceState(ROOM_ID)
    expect(listener).toHaveBeenCalledTimes(4)

    unsubscribe()
    saveDigibotSpaceState(ROOM_ID, getDigibotSpaceState(ROOM_ID))
    expect(listener).toHaveBeenCalledTimes(4)
  })
})
