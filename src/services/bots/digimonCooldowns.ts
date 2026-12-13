import { canBattleWhilePartnerSleeps } from './digimonBattle'
import { DIGIMON_REST_LOCK_MS, getSelectedDigimon, type CaughtDigimon, type DigibotProfileState, type TamerProfile } from './digimonStore'

export const CARE_COOLDOWN_MS = 5 * 60_000
export { DIGIMON_REST_LOCK_MS }
export const BATTLE_FLEE_COOLDOWN_MS = 5 * 60_000
export const MANUAL_EVENT_COOLDOWN_MS = 5 * 60_000
export const MANUAL_SPAWN_COOLDOWN_MS = 8_000

export type CooldownKey = 'care' | 'event' | 'anomaly' | 'battle' | 'recovery'

export interface CooldownEntry {
  key: CooldownKey
  remainingMs: number
  totalMs: number
  ready: boolean
  remainingRatio: number
  statusLabel?: string
}

export type DigibotCooldownSnapshot = Record<CooldownKey, CooldownEntry> & {
  canBattleWithAnotherPartner: boolean
}

export function computeCooldownEntry(
  key: CooldownKey,
  lastUsedAt: number,
  totalMs: number,
  now: number
): CooldownEntry {
  if (!lastUsedAt || lastUsedAt <= 0) {
    return {
      key,
      remainingMs: 0,
      totalMs,
      ready: true,
      remainingRatio: 0,
    }
  }
  const elapsed = Math.max(0, now - lastUsedAt)
  const remainingMs = Math.max(0, totalMs - elapsed)
  const ready = remainingMs <= 0
  const remainingRatio = totalMs > 0 ? Math.min(1, Math.max(0, remainingMs / totalMs)) : 0
  return {
    key,
    remainingMs,
    totalMs,
    ready,
    remainingRatio,
  }
}

export function computeUntilCooldownEntry(
  key: CooldownKey,
  untilAt: number,
  totalMs: number,
  now: number
): CooldownEntry {
  if (!untilAt || untilAt <= now) {
    return {
      key,
      remainingMs: 0,
      totalMs,
      ready: true,
      remainingRatio: 0,
    }
  }
  const remainingMs = Math.max(0, untilAt - now)
  const remainingRatio = totalMs > 0 ? Math.min(1, Math.max(0, remainingMs / totalMs)) : 0
  return {
    key,
    remainingMs,
    totalMs,
    ready: false,
    remainingRatio,
  }
}

export function getDigibotCooldowns(
  state: DigibotProfileState,
  tamer: TamerProfile | undefined,
  now: number,
  selectedDigimon?: CaughtDigimon
): DigibotCooldownSnapshot {
  const activePartner = selectedDigimon ?? (tamer ? getSelectedDigimon(tamer) : undefined)
  const care = computeCooldownEntry('care', tamer?.lastFeedOrPetAt ?? 0, CARE_COOLDOWN_MS, now)
  const event = tamer?.pendingEvent
    ? computeCooldownEntry('event', 0, MANUAL_EVENT_COOLDOWN_MS, now)
    : computeCooldownEntry('event', tamer?.lastEventAt ?? 0, MANUAL_EVENT_COOLDOWN_MS, now)
  const anomaly = computeCooldownEntry('anomaly', state.lastManualSpawnAt, MANUAL_SPAWN_COOLDOWN_MS, now)
  const battle = computeUntilCooldownEntry('battle', tamer?.battleCooldownUntil ?? 0, BATTLE_FLEE_COOLDOWN_MS, now)
  const recovery = computeUntilCooldownEntry('recovery', activePartner?.restingUntil ?? 0, DIGIMON_REST_LOCK_MS, now)
  if (!recovery.ready && activePartner?.recoveryReason !== 'defeat') recovery.statusLabel = 'Dormindo'
  const canBattleWithAnotherPartner = Boolean(
    !recovery.ready && tamer && activePartner && canBattleWhilePartnerSleeps(tamer, activePartner, now)
  )

  return { care, event, anomaly, battle, recovery, canBattleWithAnotherPartner }
}

const CARE_SUBACTIONS = new Set(['alimentar', 'feed', 'carinho', 'pet'])

export function getCommandCooldown(
  command: string,
  snapshot: DigibotCooldownSnapshot
): CooldownEntry | null {
  const trimmed = command.trim()
  if (!trimmed) return null
  const normalized = trimmed.startsWith('/') ? trimmed.slice(1).trim() : trimmed
  if (!normalized) return null

  const parts = normalized.split(/\s+/).filter(Boolean)
  const cmd = parts[0]?.toLowerCase()
  const arg = parts[1]?.toLowerCase()

  if (cmd === 'care' || cmd === 'cuidar') {
    if (arg === 'descansar' || arg === 'rest') {
      return snapshot.recovery.ready ? null : snapshot.recovery
    }
    if (!arg || !CARE_SUBACTIONS.has(arg)) return null
    if (!snapshot.recovery.ready && (snapshot.recovery.statusLabel || snapshot.recovery.remainingMs >= snapshot.care.remainingMs)) {
      return snapshot.recovery
    }
    return snapshot.care
  }
  if (cmd === 'train' || cmd === 'treinar' || cmd === 'dedigivolve' || cmd === 'regredir' || cmd === 'catalyst' || cmd === 'item' || cmd === 'catalisador') {
    return !snapshot.recovery.ready ? snapshot.recovery : null
  }
  if (cmd === 'battle' || cmd === 'batalhar' || cmd === 'intercept' || cmd === 'confrontar' || cmd === 'c' || cmd === 'catch' || cmd === 'capturar' || cmd === 'scan') {
    if (parts.length > 1) return null
    if (snapshot.canBattleWithAnotherPartner) {
      return snapshot.battle.ready ? null : snapshot.battle
    }
    if (!snapshot.battle.ready && snapshot.battle.remainingMs >= snapshot.recovery.remainingMs) {
      return snapshot.battle
    }
    return !snapshot.recovery.ready ? snapshot.recovery : null
  }
  if (cmd === 'event' || cmd === 'evento') {
    return parts.length === 1 ? snapshot.event : null
  }
  if (cmd === 'anomaly' || cmd === 'invasao' || cmd === 'spawn' || cmd === 'invocar') {
    return snapshot.anomaly
  }
  return null
}

export function formatCooldownLabel(remainingMs: number): string {
  if (!Number.isFinite(remainingMs) || remainingMs <= 0) return ''
  const totalSec = Math.ceil(remainingMs / 1000)
  if (remainingMs < 60_000) {
    return `${totalSec}s`
  }
  const minutes = Math.floor(totalSec / 60)
  const seconds = totalSec % 60
  return `${minutes}:${String(seconds).padStart(2, '0')}`
}
