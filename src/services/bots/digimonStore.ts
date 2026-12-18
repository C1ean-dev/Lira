import {
  getDigimonSpeciesById,
  getPriorSpeciesIds,
  type DigimonAttribute,
  type DigimonRarity,
  type DigimonStage,
  type DigimonStatKey,
} from './digimonCatalog'
import type { ActiveAnomalyBattle, BattleEnemyState, BattlePartyMember } from './digimonBattle'
import { pickNextEvolution } from './digimonEvolution'
import { randomBytes } from 'crypto'

export interface DigimonIvs {
  hp: number
  atk: number
  def: number
  spa: number
  spd: number
  spe: number
}

export interface DigimonEmotions {
  light: number
  fury: number
  harmony: number
  shadow: number
}

export interface PendingMicroEvent {
  instanceId: string
  eventId: string
  digimonUid: string
  createdAt: number
}

export interface WildDigimonSpawn {
  spawnId: string
  speciesId: number
  rareData: boolean
  level: number
  ivs: DigimonIvs
  ivPercent: number
  spawnedAt: number
  channelId: string
  hintText?: string
}

export interface CaughtDigimon {
  uid: string
  speciesId: number
  nickname?: string
  rareData: boolean
  level: number
  xp: number
  maxXp: number
  ivs: DigimonIvs
  ivPercent: number
  caughtAt: number
  emotions: DigimonEmotions
  bond: number
  stress: number
  careMistakes: number
  trainedStats: DigimonIvs
  trainingCharges: number
  abi: number
  equippedCatalyst?: string
  evolutionHistory: number[]
  highStressTicks: number
  restingUntil?: number
  recoveryReason?: 'rest' | 'defeat'
}

export interface PendingCapture {
  speciesId: number
  level: number
  rareData: boolean
}

export interface TamerProfile {
  id: string
  name: string
  bits: number
  starterClaimed: boolean
  selectedDigimonUid?: string
  digimons: CaughtDigimon[]
  digidexIds: number[]
  lastXpAt: number
  inventory: Record<string, number>
  callMinutesTotal: number
  lastCallTickAt: number
  lastEventAt: number
  lastFeedOrPetAt: number
  battleCooldownUntil?: number
  pendingEvent?: PendingMicroEvent
  activeBattle?: ActiveAnomalyBattle
  /** Espaços extras de parceiro comprados com Expansão de Digivice (0..3). */
  extraPartnerSlots?: number
  /** Selvagem derrotado aguardando decisão de captura com a Rede de Captura. */
  pendingCapture?: PendingCapture
}

export interface DigibotProfileState {
  activeSpawn: WildDigimonSpawn | null
  messageCounter: number
  nextSpawnAtCount: number
  lastSpawnAt: number
  lastManualSpawnAt: number
  updatedAt: number
  tamers: Record<string, TamerProfile>
}

const LEGACY_STORAGE_KEY = 'lira_digibot_state_v1'
const PROFILE_STORAGE_PREFIX = 'lira_digibot_profile_v1:'
export const DIGIMON_REST_LOCK_MS = 5 * 60_000
export const MAX_TAMER_DIGIMONS = 5
/** Espaços extras de parceiro que podem ser comprados (Expansão de Digivice): teto total de 8. */
export const MAX_EXTRA_PARTNER_SLOTS = 3

export function getMaxPartnerSlots(tamer: Pick<TamerProfile, 'extraPartnerSlots'>): number {
  return MAX_TAMER_DIGIMONS + clampNumber(tamer.extraPartnerSlots ?? 0, 0, MAX_EXTRA_PARTNER_SLOTS)
}

const memoryProfiles = new Map<string, DigibotProfileState>()

let stateVersion = 0
const stateListeners = new Set<() => void>()

function notifyDigibotStateListeners(): void {
  stateVersion += 1
  for (const listener of stateListeners) {
    listener()
  }
}

export function subscribeDigibotState(listener: () => void): () => void {
  stateListeners.add(listener)
  return () => {
    stateListeners.delete(listener)
  }
}

export function getDigibotStateVersion(): number {
  return stateVersion
}

function createDefaultSpaceState(rng: () => number = Math.random): DigibotProfileState {
  return {
    activeSpawn: null,
    messageCounter: 0,
    nextSpawnAtCount: 5 + Math.floor(rng() * 4),
    lastSpawnAt: 0,
    lastManualSpawnAt: 0,
    updatedAt: 0,
    tamers: {},
  }
}

function readStoredState(key: string): unknown {
  try {
    const raw = globalThis.localStorage?.getItem(key)
    return raw ? JSON.parse(raw) : undefined
  } catch {
    return undefined
  }
}

function writeProfile(userId: string, state: DigibotProfileState): void {
  try {
    globalThis.localStorage?.setItem(PROFILE_STORAGE_PREFIX + userId, JSON.stringify(state))
  } catch {
    // Ignore storage quota errors
  }
}

function clampNumber(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, Math.round(value)))
}

export function createDefaultEmotions(): DigimonEmotions {
  return { light: 10, fury: 10, harmony: 10, shadow: 10 }
}

export function createZeroStats(): DigimonIvs {
  return { hp: 0, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 }
}

export function getStatTrainingCap(
  digimon: Pick<CaughtDigimon, 'ivs' | 'abi'>,
  statKey: DigimonStatKey
): number {
  const baseValue = Math.max(0, Math.round(digimon.ivs?.[statKey] ?? 0))
  const abi = clampNumber(digimon.abi ?? 0, 0, 100)
  return baseValue + abi * 2
}

export function getDigimonRecoveryRemainingMs(
  digimon: Pick<CaughtDigimon, 'restingUntil'> | undefined,
  now: number
): number {
  if (!digimon?.restingUntil || digimon.restingUntil <= now) return 0
  return digimon.restingUntil - now
}

export function isDigimonLocked(
  digimon: Pick<CaughtDigimon, 'restingUntil'> | undefined,
  now: number
): boolean {
  return getDigimonRecoveryRemainingMs(digimon, now) > 0
}

function normalizeCaughtDigimon(raw: Partial<CaughtDigimon>): CaughtDigimon {
  const speciesId = typeof raw.speciesId === 'number' ? raw.speciesId : 2
  const level = typeof raw.level === 'number' ? raw.level : 5
  const emotionsRaw = raw.emotions
  const trainedRaw = raw.trainedStats
  const ivs = raw.ivs ?? createZeroStats()
  const abi = clampNumber(raw.abi ?? 0, 0, 100)
  const restingUntil =
    typeof raw.restingUntil === 'number' && Number.isFinite(raw.restingUntil) && raw.restingUntil > 0
      ? raw.restingUntil
      : undefined
  const recoveryReason =
    restingUntil && (raw.recoveryReason === 'rest' || raw.recoveryReason === 'defeat')
      ? raw.recoveryReason
      : undefined

  return {
    uid: typeof raw.uid === 'string' ? raw.uid : `dg-${Math.random().toString(36).slice(2, 10)}`,
    speciesId,
    ...(typeof raw.nickname === 'string' ? { nickname: raw.nickname } : {}),
    rareData: Boolean(raw.rareData),
    level,
    xp: typeof raw.xp === 'number' ? raw.xp : 0,
    maxXp: typeof raw.maxXp === 'number' ? raw.maxXp : calcMaxXpForLevel(level),
    ivs,
    ivPercent: typeof raw.ivPercent === 'number' ? raw.ivPercent : 50,
    caughtAt: typeof raw.caughtAt === 'number' ? raw.caughtAt : Date.now(),
    emotions: {
      light: clampNumber(emotionsRaw?.light ?? 10, 0, 100),
      fury: clampNumber(emotionsRaw?.fury ?? 10, 0, 100),
      harmony: clampNumber(emotionsRaw?.harmony ?? 10, 0, 100),
      shadow: clampNumber(emotionsRaw?.shadow ?? 10, 0, 100),
    },
    bond: clampNumber(raw.bond ?? 10, 0, 100),
    stress: clampNumber(raw.stress ?? 0, 0, 100),
    careMistakes: clampNumber(raw.careMistakes ?? 0, 0, 99),
    trainedStats: {
      hp: clampNumber(trainedRaw?.hp ?? 0, 0, getStatTrainingCap({ ivs, abi }, 'hp')),
      atk: clampNumber(trainedRaw?.atk ?? 0, 0, getStatTrainingCap({ ivs, abi }, 'atk')),
      def: clampNumber(trainedRaw?.def ?? 0, 0, getStatTrainingCap({ ivs, abi }, 'def')),
      spa: clampNumber(trainedRaw?.spa ?? 0, 0, getStatTrainingCap({ ivs, abi }, 'spa')),
      spd: clampNumber(trainedRaw?.spd ?? 0, 0, getStatTrainingCap({ ivs, abi }, 'spd')),
      spe: clampNumber(trainedRaw?.spe ?? 0, 0, getStatTrainingCap({ ivs, abi }, 'spe')),
    },
    trainingCharges: clampNumber(raw.trainingCharges ?? 0, 0, 999),
    abi,
    ...(typeof raw.equippedCatalyst === 'string' ? { equippedCatalyst: raw.equippedCatalyst } : {}),
    evolutionHistory:
      Array.isArray(raw.evolutionHistory) && raw.evolutionHistory.length > 0
        ? raw.evolutionHistory.filter((n): n is number => typeof n === 'number')
        : [speciesId],
    highStressTicks: clampNumber(raw.highStressTicks ?? 0, 0, 99),
    ...(restingUntil ? { restingUntil } : {}),
    ...(recoveryReason ? { recoveryReason } : {}),
  }
}

const VALID_ATTRIBUTES = new Set<DigimonAttribute>(['Vaccine', 'Data', 'Virus', 'Free', 'Unknown'])
const VALID_STAGES = new Set<DigimonStage>(['In-Training', 'Rookie', 'Champion', 'Ultimate', 'Mega'])
const VALID_RARITIES = new Set<DigimonRarity>(['common', 'uncommon', 'rare', 'mega'])

function normalizeBattleMember(raw: unknown): BattlePartyMember | null {
  if (!raw || typeof raw !== 'object') return null
  const m = raw as Partial<BattlePartyMember>
  if (typeof m.uid !== 'string' || !m.uid || typeof m.speciesId !== 'number' || typeof m.name !== 'string') {
    return null
  }
  const maxHp = typeof m.maxHp === 'number' && m.maxHp > 0 ? Math.round(m.maxHp) : 40
  const hp = typeof m.hp === 'number' ? clampNumber(m.hp, 0, maxHp) : maxHp
  return {
    uid: m.uid,
    speciesId: m.speciesId,
    name: m.name,
    ...(typeof m.nickname === 'string' && m.nickname ? { nickname: m.nickname } : {}),
    level: typeof m.level === 'number' ? clampNumber(m.level, 1, 100) : 5,
    attribute: m.attribute && VALID_ATTRIBUTES.has(m.attribute) ? m.attribute : 'Free',
    stage: m.stage && VALID_STAGES.has(m.stage) ? m.stage : 'Rookie',
    rareData: Boolean(m.rareData),
    hp,
    maxHp,
    atk: typeof m.atk === 'number' && m.atk > 0 ? Math.round(m.atk) : 20,
    def: typeof m.def === 'number' && m.def > 0 ? Math.round(m.def) : 20,
    spa: typeof m.spa === 'number' && m.spa > 0 ? Math.round(m.spa) : 20,
    spd: typeof m.spd === 'number' && m.spd > 0 ? Math.round(m.spd) : 20,
    spe: typeof m.spe === 'number' && m.spe > 0 ? Math.round(m.spe) : 20,
    specialCooldown: typeof m.specialCooldown === 'number' ? clampNumber(m.specialCooldown, 0, 5) : 0,
    defending: Boolean(m.defending),
    charged: Boolean(m.charged),
    participated: Boolean(m.participated),
  }
}

function normalizeBattleEnemy(raw: unknown): BattleEnemyState | null {
  if (!raw || typeof raw !== 'object') return null
  const e = raw as Partial<BattleEnemyState>
  if (typeof e.speciesId !== 'number' || typeof e.name !== 'string') return null
  const maxHp = typeof e.maxHp === 'number' && e.maxHp > 0 ? Math.round(e.maxHp) : 60
  const hp = typeof e.hp === 'number' ? clampNumber(e.hp, 0, maxHp) : maxHp
  return {
    speciesId: e.speciesId,
    name: e.name,
    level: typeof e.level === 'number' ? clampNumber(e.level, 1, 100) : 5,
    attribute: e.attribute && VALID_ATTRIBUTES.has(e.attribute) ? e.attribute : 'Free',
    stage: e.stage && VALID_STAGES.has(e.stage) ? e.stage : 'Rookie',
    rarity: e.rarity && VALID_RARITIES.has(e.rarity) ? e.rarity : 'common',
    rareData: Boolean(e.rareData),
    hp,
    maxHp,
    atk: typeof e.atk === 'number' && e.atk > 0 ? Math.round(e.atk) : 20,
    def: typeof e.def === 'number' && e.def > 0 ? Math.round(e.def) : 20,
    spa: typeof e.spa === 'number' && e.spa > 0 ? Math.round(e.spa) : 20,
    spd: typeof e.spd === 'number' && e.spd > 0 ? Math.round(e.spd) : 20,
    spe: typeof e.spe === 'number' && e.spe > 0 ? Math.round(e.spe) : 20,
    charging: Boolean(e.charging),
  }
}

function normalizeActiveBattle(raw: unknown): ActiveAnomalyBattle | undefined {
  if (!raw || typeof raw !== 'object') return undefined
  const b = raw as Partial<ActiveAnomalyBattle>
  if (typeof b.battleId !== 'string' || !b.battleId || typeof b.spawnId !== 'string' || !b.spawnId) {
    return undefined
  }
  const party = Array.isArray(b.party)
    ? b.party.map((m) => normalizeBattleMember(m)).filter((m): m is BattlePartyMember => Boolean(m))
    : []
  if (!party.length) return undefined
  const enemy = normalizeBattleEnemy(b.enemy)
  if (!enemy) return undefined

  const rawIdx = typeof b.activeMemberIndex === 'number' ? Math.floor(b.activeMemberIndex) : 0
  const activeMemberIndex = rawIdx >= 0 && rawIdx < party.length ? rawIdx : 0

  return {
    battleId: b.battleId,
    spawnId: b.spawnId,
    turn: typeof b.turn === 'number' && b.turn >= 1 ? Math.floor(b.turn) : 1,
    activeMemberIndex,
    party,
    enemy,
    log: Array.isArray(b.log) ? b.log.filter((l): l is string => typeof l === 'string').slice(-10) : [],
    startedAt: typeof b.startedAt === 'number' ? b.startedAt : 0,
  }
}

type StoredTamerProfile = Partial<TamerProfile> & { lastCareAt?: number }

function normalizeTamerProfile(id: string, raw: StoredTamerProfile): TamerProfile {
  const digimons = Array.isArray(raw.digimons)
    ? raw.digimons.filter(digimon => digimon && typeof digimon === 'object').map(normalizeCaughtDigimon)
    : []
  const selectedUid = typeof raw.selectedDigimonUid === 'string' ? raw.selectedDigimonUid : undefined
  const pendingRaw = raw.pendingEvent
  const pendingEvent: PendingMicroEvent | undefined =
    pendingRaw && typeof pendingRaw.eventId === 'string'
      ? {
          instanceId:
            typeof pendingRaw.instanceId === 'string' && pendingRaw.instanceId
              ? pendingRaw.instanceId
              : `ev-${pendingRaw.createdAt ?? 0}`,
          eventId: pendingRaw.eventId,
          digimonUid:
            typeof pendingRaw.digimonUid === 'string' && pendingRaw.digimonUid
              ? pendingRaw.digimonUid
              : selectedUid || digimons[0]?.uid || '',
          createdAt: typeof pendingRaw.createdAt === 'number' ? pendingRaw.createdAt : 0,
        }
      : undefined
  const activeBattle = normalizeActiveBattle(raw.activeBattle)
  const legacyCareAt = typeof raw.lastCareAt === 'number' && Number.isFinite(raw.lastCareAt) ? raw.lastCareAt : 0
  const legacyCareWasRest = legacyCareAt > 0 && digimons.some((digimon) =>
    digimon.recoveryReason === 'rest' && digimon.restingUntil === legacyCareAt + DIGIMON_REST_LOCK_MS
  )

  return {
    id: raw.id || id,
    name: raw.name || 'Digiescolhido',
    bits: typeof raw.bits === 'number' ? raw.bits : 0,
    starterClaimed: typeof raw.starterClaimed === 'boolean' ? raw.starterClaimed : digimons.length > 0,
    ...(selectedUid ? { selectedDigimonUid: selectedUid } : {}),
    digimons,
    digidexIds: Array.isArray(raw.digidexIds) ? raw.digidexIds.filter((n): n is number => typeof n === 'number') : [],
    lastXpAt: typeof raw.lastXpAt === 'number' ? raw.lastXpAt : 0,
    inventory: raw.inventory && typeof raw.inventory === 'object' ? { ...raw.inventory } : {},
    callMinutesTotal: typeof raw.callMinutesTotal === 'number' ? raw.callMinutesTotal : 0,
    lastCallTickAt: typeof raw.lastCallTickAt === 'number' ? raw.lastCallTickAt : 0,
    lastEventAt: typeof raw.lastEventAt === 'number' ? raw.lastEventAt : 0,
    lastFeedOrPetAt: typeof raw.lastFeedOrPetAt === 'number' && Number.isFinite(raw.lastFeedOrPetAt)
      ? raw.lastFeedOrPetAt
      : legacyCareWasRest ? 0 : legacyCareAt,
    ...(typeof raw.battleCooldownUntil === 'number' && raw.battleCooldownUntil > 0
      ? { battleCooldownUntil: raw.battleCooldownUntil }
      : {}),
    ...(pendingEvent ? { pendingEvent } : {}),
    ...(activeBattle ? { activeBattle } : {}),
    ...(typeof raw.extraPartnerSlots === 'number' && raw.extraPartnerSlots > 0
      ? { extraPartnerSlots: clampNumber(raw.extraPartnerSlots, 0, MAX_EXTRA_PARTNER_SLOTS) }
      : {}),
    ...(raw.pendingCapture && typeof raw.pendingCapture.speciesId === 'number' &&
    getDigimonSpeciesById(raw.pendingCapture.speciesId)
      ? {
          pendingCapture: {
            speciesId: raw.pendingCapture.speciesId,
            level: clampNumber(raw.pendingCapture.level ?? 5, 1, 100),
            rareData: Boolean(raw.pendingCapture.rareData),
          },
        }
      : {}),
  }
}

function readTamer(state: Partial<DigibotProfileState>, userId: string): TamerProfile | undefined {
  if (!state.tamers || !Object.prototype.hasOwnProperty.call(state.tamers, userId)) return undefined
  const tamer = state.tamers[userId]
  return tamer && typeof tamer === 'object' ? { ...normalizeTamerProfile(userId, tamer), id: userId } : undefined
}

function normalizeProfileState(existing: Partial<DigibotProfileState>, userId: string): DigibotProfileState {
  const tamer = readTamer(existing, userId)
  return {
    activeSpawn: existing.activeSpawn ?? null,
    messageCounter: typeof existing.messageCounter === 'number' ? existing.messageCounter : 0,
    nextSpawnAtCount: typeof existing.nextSpawnAtCount === 'number' ? existing.nextSpawnAtCount : 6,
    lastSpawnAt: typeof existing.lastSpawnAt === 'number' ? existing.lastSpawnAt : 0,
    lastManualSpawnAt: typeof existing.lastManualSpawnAt === 'number' ? existing.lastManualSpawnAt : 0,
    updatedAt: typeof existing.updatedAt === 'number' ? existing.updatedAt : 0,
    tamers: tamer ? { [userId]: tamer } : {},
  }
}

function migrateLegacyProfile(userId: string): DigibotProfileState | undefined {
  const legacy = readStoredState(LEGACY_STORAGE_KEY)
  if (!legacy || typeof legacy !== 'object') return undefined

  let best: { tamer: TamerProfile; spawn: WildDigimonSpawn | null; activity: number; updatedAt: number } | undefined
  for (const room of Object.values(legacy) as Partial<DigibotProfileState>[]) {
    if (!room || typeof room !== 'object') continue
    const tamer = readTamer(room, userId)
    if (!tamer) continue

    const hasProgress = tamer.starterClaimed || tamer.digimons.length || tamer.digidexIds.length ||
      tamer.bits || Object.keys(tamer.inventory).length || tamer.callMinutesTotal
    if (!hasProgress) continue

    const storedTamer: StoredTamerProfile | undefined = room.tamers?.[userId]
    const legacyActivity = storedTamer?.lastCareAt
    const activity = Math.max(tamer.lastXpAt, tamer.lastCallTickAt, tamer.lastEventAt,
      tamer.lastFeedOrPetAt, typeof legacyActivity === 'number' && Number.isFinite(legacyActivity) ? legacyActivity : 0,
      ...tamer.digimons.map(digimon => digimon.caughtAt))
    const updatedAt = room.updatedAt || 0
    if (best && (activity < best.activity || (activity === best.activity && updatedAt <= best.updatedAt))) continue

    const spawn = room.activeSpawn?.spawnId === tamer.activeBattle?.spawnId ? room.activeSpawn ?? null : null
    if (!spawn) delete tamer.activeBattle
    best = { tamer, spawn, activity, updatedAt }
  }

  if (!best) return undefined
  return { ...createDefaultSpaceState(), activeSpawn: best.spawn, updatedAt: best.updatedAt, tamers: { [userId]: best.tamer } }
}

export function getDigibotProfileState(userId: string): DigibotProfileState {
  const cached = memoryProfiles.get(userId)
  if (cached) return cached

  const stored = readStoredState(PROFILE_STORAGE_PREFIX + userId)
  const migrated = stored === undefined ? migrateLegacyProfile(userId) : undefined
  const state = stored && typeof stored === 'object'
    ? normalizeProfileState(stored as Partial<DigibotProfileState>, userId)
    : migrated ?? createDefaultSpaceState()
  memoryProfiles.set(userId, state)
  if (migrated) writeProfile(userId, migrated)
  return state
}

function refreshDigibotProfile(userId: string): void {
  const current = memoryProfiles.get(userId)
  if (!current) return
  const stored = readStoredState(PROFILE_STORAGE_PREFIX + userId) as Partial<DigibotProfileState> | undefined
  if (typeof stored?.updatedAt !== 'number' || stored.updatedAt <= current.updatedAt) return
  memoryProfiles.set(userId, normalizeProfileState(stored, userId))
  notifyDigibotStateListeners()
}

if (typeof window !== 'undefined') {
  window.addEventListener?.('storage', event => {
    if (event.key?.startsWith(PROFILE_STORAGE_PREFIX)) refreshDigibotProfile(event.key.slice(PROFILE_STORAGE_PREFIX.length))
  })
}

export async function updateDigibotProfile<T>(userId: string, update: () => T | Promise<T>): Promise<T> {
  const run = () => {
    refreshDigibotProfile(userId)
    return update()
  }
  const locks = globalThis.navigator?.locks
  return locks ? locks.request(PROFILE_STORAGE_PREFIX + userId, run) : run()
}

export function saveDigibotProfileState(userId: string, state: DigibotProfileState): void {
  state.updatedAt = Math.max((state.updatedAt || 0) + 1, Date.now())
  memoryProfiles.set(userId, state)
  writeProfile(userId, state)
  notifyDigibotStateListeners()
}

export function resetDigibotProfileState(userId: string): void {
  memoryProfiles.delete(userId)
  try { globalThis.localStorage?.removeItem(PROFILE_STORAGE_PREFIX + userId) } catch {}
  notifyDigibotStateListeners()
}

export interface AccountDigimonSnapshot {
  activeSpawn: WildDigimonSpawn | null
  messageCounter: number
  nextSpawnAtCount: number
  lastSpawnAt: number
  lastManualSpawnAt: number
  tamer: TamerProfile | null
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value)
}

function isOptionalFiniteNumber(value: unknown): value is number | undefined {
  return value === undefined || (typeof value === 'number' && Number.isFinite(value))
}

/**
 * Serializes the user's DigiBot progress for account sync without volatile timestamps.
 */
export function readAccountDigimon(userId: string): AccountDigimonSnapshot | null {
  const state = getDigibotProfileState(userId)
  const tamer = state.tamers[userId]
  if (!tamer && !state.activeSpawn) return null
  return {
    activeSpawn: state.activeSpawn ?? null,
    messageCounter: state.messageCounter,
    nextSpawnAtCount: state.nextSpawnAtCount,
    lastSpawnAt: state.lastSpawnAt,
    lastManualSpawnAt: state.lastManualSpawnAt,
    tamer: tamer ? { ...tamer, id: userId } : null,
  }
}

/**
 * Restores DigiBot progress downloaded from account sync into the active local profile.
 */
export function restoreAccountDigimon(value: unknown, userId: string): boolean {
  if (value === null) {
    resetDigibotProfileState(userId)
    return true
  }
  if (!isPlainRecord(value)) throw new Error('Dados de Digimon da conta inválidos.')

  const { activeSpawn, messageCounter, nextSpawnAtCount, lastSpawnAt, lastManualSpawnAt, tamer, tamers } = value
  if (
    (activeSpawn !== undefined && activeSpawn !== null && !isPlainRecord(activeSpawn)) ||
    (tamer !== undefined && tamer !== null && !isPlainRecord(tamer)) ||
    (tamers !== undefined && !isPlainRecord(tamers)) ||
    !isOptionalFiniteNumber(messageCounter) ||
    !isOptionalFiniteNumber(nextSpawnAtCount) ||
    !isOptionalFiniteNumber(lastSpawnAt) ||
    !isOptionalFiniteNumber(lastManualSpawnAt)
  ) {
    throw new Error('Dados de Digimon da conta inválidos.')
  }

  let rawTamer: StoredTamerProfile | undefined = isPlainRecord(tamer) ? tamer as StoredTamerProfile : undefined
  if (!rawTamer && isPlainRecord(tamers)) {
    const keyed = tamers[userId]
    if (isPlainRecord(keyed)) rawTamer = keyed as StoredTamerProfile
    else {
      const first = Object.values(tamers).find(isPlainRecord)
      if (first) rawTamer = first as StoredTamerProfile
    }
  }

  if (!rawTamer && !activeSpawn) {
    resetDigibotProfileState(userId)
    return true
  }

  const normalized = normalizeProfileState(
    {
      activeSpawn: (activeSpawn as WildDigimonSpawn | null) ?? null,
      messageCounter,
      nextSpawnAtCount,
      lastSpawnAt,
      lastManualSpawnAt,
      tamers: rawTamer ? { [userId]: { ...normalizeTamerProfile(userId, rawTamer), id: userId } } : {},
    },
    userId,
  )
  saveDigibotProfileState(userId, normalized)
  return true
}

export function rollDigimonIvs(rng: () => number = Math.random): { ivs: DigimonIvs; ivPercent: number } {
  const roll = () => Math.floor(rng() * 32)
  const ivs: DigimonIvs = {
    hp: roll(),
    atk: roll(),
    def: roll(),
    spa: roll(),
    spd: roll(),
    spe: roll(),
  }
  const sum = ivs.hp + ivs.atk + ivs.def + ivs.spa + ivs.spd + ivs.spe
  const ivPercent = Math.round((sum / 186) * 1000) / 10
  return { ivs, ivPercent }
}

export function calcMaxXpForLevel(level: number): number {
  return level * 25 + 25
}

export function createCaughtDigimon(params: {
  speciesId: number
  rareData: boolean
  level: number
  ivs: DigimonIvs
  ivPercent: number
  now?: number
}): CaughtDigimon {
  return {
    uid: `dg-${randomBytes(8).toString('base64url').slice(0, 8)}`,
    speciesId: params.speciesId,
    rareData: params.rareData,
    level: params.level,
    xp: 0,
    maxXp: calcMaxXpForLevel(params.level),
    ivs: params.ivs,
    ivPercent: params.ivPercent,
    caughtAt: params.now ?? Date.now(),
    emotions: createDefaultEmotions(),
    bond: 10,
    stress: 0,
    careMistakes: 0,
    trainedStats: createZeroStats(),
    trainingCharges: 0,
    abi: 0,
    evolutionHistory: [params.speciesId],
    highStressTicks: 0,
  }
}

export function getOrCreateTamer(state: DigibotProfileState, tamerId: string, tamerName: string): TamerProfile {
  const existing = state.tamers[tamerId]
  if (existing) {
    if (tamerName && existing.name !== tamerName) existing.name = tamerName
    return existing
  }
  const created: TamerProfile = {
    id: tamerId,
    name: tamerName || 'Digiescolhido',
    bits: 0,
    starterClaimed: false,
    digimons: [],
    digidexIds: [],
    lastXpAt: 0,
    inventory: {},
    callMinutesTotal: 0,
    lastCallTickAt: 0,
    lastEventAt: 0,
    lastFeedOrPetAt: 0,
  }
  state.tamers[tamerId] = created
  return created
}

export function canAddPartner(tamer: TamerProfile): boolean {
  return tamer.digimons.length < getMaxPartnerSlots(tamer)
}

export function registerDigimonCatch(tamer: TamerProfile, digimon: CaughtDigimon): { isNewDex: boolean } {
  tamer.digimons.push(digimon)
  if (!tamer.selectedDigimonUid) {
    tamer.selectedDigimonUid = digimon.uid
  }
  const isNewDex = !tamer.digidexIds.includes(digimon.speciesId)
  if (isNewDex) {
    tamer.digidexIds.push(digimon.speciesId)
  }
  return { isNewDex }
}

export function getSelectedDigimon(tamer: TamerProfile): CaughtDigimon | undefined {
  if (!tamer.digimons.length) return undefined
  if (tamer.selectedDigimonUid) {
    const found = tamer.digimons.find((d) => d.uid === tamer.selectedDigimonUid)
    if (found) return found
  }
  return tamer.digimons[0]
}

export function applyEmotionDelta(digimon: CaughtDigimon, delta: Partial<DigimonEmotions>): void {
  for (const key of ['light', 'fury', 'harmony', 'shadow'] as const) {
    const amount = delta[key]
    if (typeof amount === 'number' && amount !== 0) {
      digimon.emotions[key] = clampNumber(digimon.emotions[key] + amount, 0, 100)
    }
  }
}

export function adjustBond(digimon: CaughtDigimon, delta: number): void {
  digimon.bond = clampNumber(digimon.bond + delta, 0, 100)
}

export function adjustStress(digimon: CaughtDigimon, delta: number): void {
  digimon.stress = clampNumber(digimon.stress + delta, 0, 100)
  if (digimon.stress < 80) {
    digimon.highStressTicks = 0
  }
}

export function addInventoryItem(tamer: TamerProfile, itemId: string, qty = 1): void {
  tamer.inventory[itemId] = Math.max(0, (tamer.inventory[itemId] ?? 0) + qty)
}

export function consumeInventoryItem(tamer: TamerProfile, itemId: string): boolean {
  const count = tamer.inventory[itemId] ?? 0
  if (count <= 0) return false
  if (count === 1) delete tamer.inventory[itemId]
  else tamer.inventory[itemId] = count - 1
  return true
}

export interface DigimonXpGainResult {
  digimon: CaughtDigimon
  leveledUpTo?: number
  evolvedFromName?: string
  evolvedToSpeciesId?: number
  evolutionReasons?: string[]
  isDarkEvolution?: boolean
}

function tryEvolveDigimon(tamer: TamerProfile, digimon: CaughtDigimon): {
  evolvedFromName?: string
  evolvedToSpeciesId?: number
  evolutionReasons?: string[]
  isDarkEvolution?: boolean
} | null {
  const currentSpecies = getDigimonSpeciesById(digimon.speciesId)
  if (!currentSpecies) return null

  const chosenEvo = pickNextEvolution(digimon, currentSpecies)
  if (!chosenEvo) return null

  const evolvedFromName = currentSpecies.name
  digimon.speciesId = chosenEvo.targetSpecies.id
  if (!digimon.evolutionHistory.includes(chosenEvo.targetSpecies.id)) {
    digimon.evolutionHistory.push(chosenEvo.targetSpecies.id)
  }
  if (chosenEvo.consumedCatalyst) {
    digimon.equippedCatalyst = undefined
  }
  digimon.stress = Math.max(0, digimon.stress - 20)
  digimon.highStressTicks = 0
  digimon.careMistakes = Math.floor(digimon.careMistakes / 2)
  if (!tamer.digidexIds.includes(chosenEvo.targetSpecies.id)) {
    tamer.digidexIds.push(chosenEvo.targetSpecies.id)
  }

  return {
    evolvedFromName,
    evolvedToSpeciesId: chosenEvo.targetSpecies.id,
    evolutionReasons: chosenEvo.reasons,
    isDarkEvolution: Boolean(chosenEvo.route.isDark),
  }
}

export function grantDigimonXp(
  tamer: TamerProfile,
  digimon: CaughtDigimon,
  xpAmount: number,
  now: number,
  options?: { bypassCooldown?: boolean }
): DigimonXpGainResult | null {
  if (!digimon || digimon.level >= 100) return null
  if (!options?.bypassCooldown && now - tamer.lastXpAt < 4000) return null

  tamer.lastXpAt = now
  digimon.xp += xpAmount

  let leveledUpTo: number | undefined
  let evolvedFromName: string | undefined
  let evolvedToSpeciesId: number | undefined
  let evolutionReasons: string[] | undefined
  let isDarkEvolution: boolean | undefined

  while (digimon.xp >= digimon.maxXp && digimon.level < 100) {
    digimon.xp -= digimon.maxXp
    digimon.level += 1
    digimon.trainingCharges = clampNumber((digimon.trainingCharges ?? 0) + 1, 0, 999)
    digimon.maxXp = calcMaxXpForLevel(digimon.level)
    leveledUpTo = digimon.level

    const evo = tryEvolveDigimon(tamer, digimon)
    if (evo) {
      if (!evolvedFromName) evolvedFromName = evo.evolvedFromName
      evolvedToSpeciesId = evo.evolvedToSpeciesId
      evolutionReasons = evo.evolutionReasons
      isDarkEvolution = evo.isDarkEvolution
    }
  }

  // Se o Digimon já atingiu o nível mínimo anteriormente e acaba de cumprir vínculo/catalisador/erros
  if (!evolvedToSpeciesId) {
    const postEvo = tryEvolveDigimon(tamer, digimon)
    if (postEvo) {
      evolvedFromName = postEvo.evolvedFromName
      evolvedToSpeciesId = postEvo.evolvedToSpeciesId
      evolutionReasons = postEvo.evolutionReasons
      isDarkEvolution = postEvo.isDarkEvolution
    }
  }

  return {
    digimon,
    leveledUpTo,
    evolvedFromName,
    evolvedToSpeciesId,
    evolutionReasons,
    isDarkEvolution,
  }
}

export function grantSelectedDigimonXp(
  tamer: TamerProfile,
  xpAmount: number,
  now: number,
  options?: { bypassCooldown?: boolean }
): DigimonXpGainResult | null {
  const digimon = getSelectedDigimon(tamer)
  if (!digimon) return null
  return grantDigimonXp(tamer, digimon, xpAmount, now, options)
}

const STAGE_BASE_LEVEL: Record<DigimonStage, number> = {
  'In-Training': 1,
  Rookie: 5,
  Champion: 16,
  Ultimate: 30,
  Mega: 45,
}

export interface DedigivolveResult {
  digimon: CaughtDigimon
  fromSpeciesId: number
  toSpeciesId: number
  newLevel: number
  newAbi: number
}

export function dedigivolveSelectedDigimon(tamer: TamerProfile): DedigivolveResult | null {
  const digimon = getSelectedDigimon(tamer)
  if (!digimon) return null
  const currentSpecies = getDigimonSpeciesById(digimon.speciesId)
  if (!currentSpecies) return null

  const priors = getPriorSpeciesIds(currentSpecies.id)
  if (!priors.length) return null

  // Prefere o antecessor mais recente no histórico de evolução, ou o primeiro antecessor válido da teia
  let targetId = priors[0]
  for (let i = digimon.evolutionHistory.length - 1; i >= 0; i--) {
    const candidateId = digimon.evolutionHistory[i]
    if (candidateId !== currentSpecies.id && priors.includes(candidateId)) {
      targetId = candidateId
      break
    }
  }

  const targetSpecies = getDigimonSpeciesById(targetId)
  if (!targetSpecies) return null

  const fromSpeciesId = digimon.speciesId
  const newLevel = STAGE_BASE_LEVEL[targetSpecies.stage] ?? 5
  digimon.speciesId = targetSpecies.id
  digimon.level = newLevel
  digimon.xp = 0
  digimon.maxXp = calcMaxXpForLevel(newLevel)
  digimon.abi = clampNumber(digimon.abi + 5, 0, 100)
  digimon.emotions = createDefaultEmotions()
  digimon.stress = Math.max(0, digimon.stress - 30)
  digimon.highStressTicks = 0
  if (!tamer.digidexIds.includes(targetSpecies.id)) {
    tamer.digidexIds.push(targetSpecies.id)
  }

  return {
    digimon,
    fromSpeciesId,
    toSpeciesId: targetSpecies.id,
    newLevel,
    newAbi: digimon.abi,
  }
}
