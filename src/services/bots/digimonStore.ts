import { getDigimonSpeciesById, getPriorSpeciesIds, type DigimonStage } from './digimonCatalog'
import { pickNextEvolution } from './digimonEvolution'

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
  abi: number
  equippedCatalyst?: string
  evolutionHistory: number[]
  highStressTicks: number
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
  lastCareAt: number
  pendingEvent?: PendingMicroEvent
}

export interface DigibotSpaceState {
  activeSpawn: WildDigimonSpawn | null
  messageCounter: number
  nextSpawnAtCount: number
  lastSpawnAt: number
  lastManualSpawnAt: number
  updatedAt: number
  tamers: Record<string, TamerProfile>
}

const STORAGE_KEY = 'lira_digibot_state_v1'
const DEFAULT_ROOM_KEY = '__default__'
export const MAX_TAMER_DIGIMONS = 5

const memorySpaces = new Map<string, DigibotSpaceState>()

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

function createDefaultSpaceState(rng: () => number = Math.random): DigibotSpaceState {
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

function readAllStoredSpaces(): Record<string, DigibotSpaceState> {
  if (typeof localStorage === 'undefined') return {}
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return {}
    const parsed = JSON.parse(raw)
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, DigibotSpaceState>) : {}
  } catch {
    return {}
  }
}

function writeAllStoredSpaces(all: Record<string, DigibotSpaceState>): void {
  if (typeof localStorage === 'undefined') return
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(all))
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

function normalizeCaughtDigimon(raw: Partial<CaughtDigimon>): CaughtDigimon {
  const speciesId = typeof raw.speciesId === 'number' ? raw.speciesId : 2
  const level = typeof raw.level === 'number' ? raw.level : 5
  const emotionsRaw = raw.emotions
  const trainedRaw = raw.trainedStats
  return {
    uid: typeof raw.uid === 'string' ? raw.uid : `dg-${Math.random().toString(36).slice(2, 10)}`,
    speciesId,
    ...(typeof raw.nickname === 'string' ? { nickname: raw.nickname } : {}),
    rareData: Boolean(raw.rareData),
    level,
    xp: typeof raw.xp === 'number' ? raw.xp : 0,
    maxXp: typeof raw.maxXp === 'number' ? raw.maxXp : calcMaxXpForLevel(level),
    ivs: raw.ivs ?? createZeroStats(),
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
      hp: trainedRaw?.hp ?? 0,
      atk: trainedRaw?.atk ?? 0,
      def: trainedRaw?.def ?? 0,
      spa: trainedRaw?.spa ?? 0,
      spd: trainedRaw?.spd ?? 0,
      spe: trainedRaw?.spe ?? 0,
    },
    abi: clampNumber(raw.abi ?? 0, 0, 100),
    ...(typeof raw.equippedCatalyst === 'string' ? { equippedCatalyst: raw.equippedCatalyst } : {}),
    evolutionHistory:
      Array.isArray(raw.evolutionHistory) && raw.evolutionHistory.length > 0
        ? raw.evolutionHistory.filter((n): n is number => typeof n === 'number')
        : [speciesId],
    highStressTicks: clampNumber(raw.highStressTicks ?? 0, 0, 99),
  }
}

function normalizeTamerProfile(id: string, raw: Partial<TamerProfile>): TamerProfile {
  const digimons = Array.isArray(raw.digimons) ? raw.digimons.map((d) => normalizeCaughtDigimon(d)) : []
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
    lastCareAt: typeof raw.lastCareAt === 'number' ? raw.lastCareAt : 0,
    ...(pendingEvent ? { pendingEvent } : {}),
  }
}

function normalizeSpaceStateObject(existing: Partial<DigibotSpaceState> | null | undefined): DigibotSpaceState {
  if (!existing || typeof existing !== 'object') {
    return createDefaultSpaceState()
  }
  const rawTamers = existing.tamers && typeof existing.tamers === 'object' ? existing.tamers : {}
  const normalizedTamers: Record<string, TamerProfile> = {}
  for (const [tId, rawProfile] of Object.entries(rawTamers)) {
    if (rawProfile && typeof rawProfile === 'object') {
      normalizedTamers[tId] = normalizeTamerProfile(tId, rawProfile)
    }
  }

  return {
    activeSpawn: existing.activeSpawn ?? null,
    messageCounter: typeof existing.messageCounter === 'number' ? existing.messageCounter : 0,
    nextSpawnAtCount: typeof existing.nextSpawnAtCount === 'number' ? existing.nextSpawnAtCount : 6,
    lastSpawnAt: typeof existing.lastSpawnAt === 'number' ? existing.lastSpawnAt : 0,
    lastManualSpawnAt: typeof existing.lastManualSpawnAt === 'number' ? existing.lastManualSpawnAt : 0,
    updatedAt: typeof existing.updatedAt === 'number' ? existing.updatedAt : 0,
    tamers: normalizedTamers,
  }
}

export function getDigibotSpaceState(roomId?: string | null): DigibotSpaceState {
  const key = roomId || DEFAULT_ROOM_KEY
  const cached = memorySpaces.get(key)
  if (cached) return cached

  const all = readAllStoredSpaces()
  const state = normalizeSpaceStateObject(all[key])

  memorySpaces.set(key, state)
  return state
}

export function saveDigibotSpaceState(roomId: string | null | undefined, state: DigibotSpaceState): void {
  const key = roomId || DEFAULT_ROOM_KEY
  state.updatedAt = Math.max((state.updatedAt || 0) + 1, Date.now())
  memorySpaces.set(key, state)
  const all = readAllStoredSpaces()
  all[key] = state
  writeAllStoredSpaces(all)
  notifyDigibotStateListeners()
}

export function exportDigibotSpaceState(roomId?: string | null): DigibotSpaceState {
  const state = getDigibotSpaceState(roomId)
  return JSON.parse(JSON.stringify(state)) as DigibotSpaceState
}

export function importDigibotSpaceState(roomId: string | null | undefined, incoming: unknown): boolean {
  if (!incoming || typeof incoming !== 'object') return false
  const key = roomId || DEFAULT_ROOM_KEY
  const current = getDigibotSpaceState(roomId)
  const normalized = normalizeSpaceStateObject(incoming as Partial<DigibotSpaceState>)
  const currentHasTamers = Object.keys(current.tamers).length > 0
  const incomingHasTamers = Object.keys(normalized.tamers).length > 0

  if (normalized.updatedAt < current.updatedAt && (currentHasTamers || !incomingHasTamers)) {
    return false
  }

  memorySpaces.set(key, normalized)
  const all = readAllStoredSpaces()
  all[key] = normalized
  writeAllStoredSpaces(all)
  notifyDigibotStateListeners()
  return true
}

export function clearDigibotSpaceSpawn(roomId?: string | null): void {
  const state = getDigibotSpaceState(roomId)
  state.activeSpawn = null
  saveDigibotSpaceState(roomId, state)
}

export function resetDigibotSpaceState(roomId?: string | null): void {
  const key = roomId || DEFAULT_ROOM_KEY
  memorySpaces.delete(key)
  const all = readAllStoredSpaces()
  delete all[key]
  writeAllStoredSpaces(all)
  notifyDigibotStateListeners()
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
    uid: `dg-${Math.random().toString(36).slice(2, 10)}`,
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
    abi: 0,
    evolutionHistory: [params.speciesId],
    highStressTicks: 0,
  }
}

export function getOrCreateTamer(state: DigibotSpaceState, tamerId: string, tamerName: string): TamerProfile {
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
    lastCareAt: 0,
  }
  state.tamers[tamerId] = created
  return created
}

export function canAddPartner(tamer: TamerProfile): boolean {
  return tamer.digimons.length < MAX_TAMER_DIGIMONS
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
