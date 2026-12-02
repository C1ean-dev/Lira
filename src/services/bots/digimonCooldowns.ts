import type { DigibotSpaceState, TamerProfile } from './digimonStore'

export const CARE_COOLDOWN_MS = 30_000
export const MANUAL_EVENT_COOLDOWN_MS = 5 * 60_000
export const MANUAL_SPAWN_COOLDOWN_MS = 8_000

export type CooldownKey = 'care' | 'event' | 'anomaly'

export interface CooldownEntry {
  key: CooldownKey
  remainingMs: number
  totalMs: number
  ready: boolean
  remainingRatio: number
}

export type DigibotCooldownSnapshot = Record<CooldownKey, CooldownEntry>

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

export function getDigibotCooldowns(
  state: DigibotSpaceState,
  tamer: TamerProfile | undefined,
  now: number
): DigibotCooldownSnapshot {
  const care = computeCooldownEntry('care', tamer?.lastCareAt ?? 0, CARE_COOLDOWN_MS, now)
  const event = tamer?.pendingEvent
    ? computeCooldownEntry('event', 0, MANUAL_EVENT_COOLDOWN_MS, now)
    : computeCooldownEntry('event', tamer?.lastEventAt ?? 0, MANUAL_EVENT_COOLDOWN_MS, now)
  const anomaly = computeCooldownEntry('anomaly', state.lastManualSpawnAt, MANUAL_SPAWN_COOLDOWN_MS, now)

  return { care, event, anomaly }
}

const CARE_SUBACTIONS = new Set(['alimentar', 'feed', 'descansar', 'rest', 'carinho', 'pet'])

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
    return arg && CARE_SUBACTIONS.has(arg) ? snapshot.care : null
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
