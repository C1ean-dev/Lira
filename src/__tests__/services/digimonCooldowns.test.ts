import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  CARE_COOLDOWN_MS,
  MANUAL_EVENT_COOLDOWN_MS,
  MANUAL_SPAWN_COOLDOWN_MS,
  formatCooldownLabel,
  getCommandCooldown,
  getDigibotCooldowns,
} from '../../services/bots/digimonCooldowns'
import {
  getDigibotSpaceState,
  getDigibotStateVersion,
  getOrCreateTamer,
  importDigibotSpaceState,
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

    // No cooldowns active initially
    const initial = getDigibotCooldowns(state, tamer, now)
    expect(initial.care.ready).toBe(true)
    expect(initial.event.ready).toBe(true)
    expect(initial.anomaly.ready).toBe(true)

    // Activate all cooldowns
    tamer.lastCareAt = now - 10_000 // 20s left
    tamer.lastEventAt = now - 60_000 // 4m left
    state.lastManualSpawnAt = now - 3_000 // 5s left

    const active = getDigibotCooldowns(state, tamer, now)
    expect(active.care.ready).toBe(false)
    expect(active.care.remainingMs).toBe(CARE_COOLDOWN_MS - 10_000)
    expect(active.care.remainingRatio).toBeCloseTo(20_000 / CARE_COOLDOWN_MS, 4)

    expect(active.event.ready).toBe(false)
    expect(active.event.remainingMs).toBe(MANUAL_EVENT_COOLDOWN_MS - 60_000)

    expect(active.anomaly.ready).toBe(false)
    expect(active.anomaly.remainingMs).toBe(MANUAL_SPAWN_COOLDOWN_MS - 3_000)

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
    expect(getCommandCooldown('/cuidar descansar', snap)?.key).toBe('care')
    expect(getCommandCooldown('/care carinho', snap)?.key).toBe('care')
    expect(getCommandCooldown('/care', snap)).toBeNull()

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
