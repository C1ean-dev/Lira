import {
  getDigibotProfileState,
  getOrCreateTamer,
  saveDigibotProfileState,
  updateDigibotProfile,
} from '../bots/digimonStore'
import {
  flushAccountSync,
  getAccountClient,
  pauseAccountSync,
  pullAccountItems,
  type MarketListingRow,
} from '../accountSync'
import {
  POKEMON_RANK_ORDER,
  getPokemonPack,
  type PokemonCard,
  type PokemonCardRank,
} from './pokemonCatalog'
import {
  PokemonInsufficientBitsError,
  addPokemonCardToCollection,
  loadPokemonCollection,
  savePokemonCollection,
  type PokemonCollection,
} from './pokemonCollection'

/**
 * Mercado de cartas Pokémon.
 *
 * Duas frentes:
 * - Vitrine do dia: seleção local e determinística (seed = data local
 *   + userId) de cartas que o usuário ainda não tem, comprável com
 *   Bits sem precisar de login. Renova à meia-noite local.
 * - Anúncios entre usuários: exige conta; publicar/comprar/cancelar
 *   são RPCs no Supabase com escrow e transferência atômica de
 *   Bits/carta (migration no repo lira-signaling:
 *   supabase/migrations/*_pokemon_market.sql).
 *
 * Como Bits e coleção nascem locais e sincronizam, um cliente
 * modificado ainda pode inflar o próprio saldo antes de sincronizar —
 * é um sistema de honra entre amigos. O servidor garante escrow,
 * atomicidade, sem venda dupla e vendedor offline recebendo.
 */

/** Preço da vitrine do dia e sugestão de preço de anúncio, por rank. */
export const POKEMON_MARKET_PRICES: Record<PokemonCardRank, number> = {
  common: 25,
  uncommon: 40,
  rare: 75,
  epic: 150,
  legendary: 300,
  exotic: 600,
}

export const POKEMON_DAILY_SHOWCASE_SIZE = 6
export const POKEMON_MARKET_MAX_ACTIVE_LISTINGS = 10
export const POKEMON_MARKET_MIN_PRICE = 1
export const POKEMON_MARKET_MAX_PRICE = 100000
export const POKEMON_MARKET_LISTING_DAYS = 7

// ---------------------------------------------------------------------
// Vitrine do dia
// ---------------------------------------------------------------------

function hashSeed(text: string): number {
  // FNV-1a 32 bits: estável entre aparelhos e sessões.
  let hash = 0x811c9dc5
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i)
    hash = Math.imul(hash, 0x01000193)
  }
  return hash >>> 0
}

function mulberry32(seed: number): () => number {
  let state = seed >>> 0
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let t = state
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Data local YYYY-MM-DD (a vitrine renova à meia-noite do usuário). */
export function pokemonLocalDateKey(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${date.getFullYear()}-${month}-${day}`
}

/**
 * Composição da vitrine: 2 Comum/Incomum, 2 Rara/Épica, 1 Lendária e
 * 1 coringa sorteada com chance de Exótica. Só entram cartas que o
 * usuário não possui; se um grupo estiver vazio (coleção quase
 * completa), o slot é preenchido com qualquer faltante restante.
 */
const DAILY_SLOT_GROUPS: PokemonCardRank[][] = [
  ['common', 'uncommon'],
  ['common', 'uncommon'],
  ['rare', 'epic'],
  ['rare', 'epic'],
  ['legendary'],
]
const DAILY_WILDCARD_WEIGHTS: [PokemonCardRank, number][] = [
  ['common', 0.3],
  ['uncommon', 0.25],
  ['rare', 0.2],
  ['epic', 0.12],
  ['legendary', 0.08],
  ['exotic', 0.05],
]

export function selectDailyShowcaseCards(
  allCards: PokemonCard[],
  ownedCardIds: ReadonlySet<string>,
  seedKey: string,
): PokemonCard[] {
  const rng = mulberry32(hashSeed(seedKey))
  const missing = allCards.filter((card) => !ownedCardIds.has(card.id))
  const shuffled = [...missing]
  for (let i = shuffled.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1))
    ;[shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]]
  }

  const selected: PokemonCard[] = []
  const used = new Set<string>()
  const take = (ranks: PokemonCardRank[] | null): boolean => {
    const card = shuffled.find(
      (candidate) => !used.has(candidate.id) && (ranks === null || ranks.includes(candidate.rank)),
    )
    if (!card) return false
    used.add(card.id)
    selected.push(card)
    return true
  }

  for (const group of DAILY_SLOT_GROUPS) {
    if (!take(group)) take(null)
  }
  // Coringa: sorteia o rank (com chance de Exótica) e pega dele.
  const roll = rng()
  let cumulative = 0
  let wildcardRank: PokemonCardRank = 'common'
  for (const [rank, weight] of DAILY_WILDCARD_WEIGHTS) {
    cumulative += weight
    if (roll < cumulative) {
      wildcardRank = rank
      break
    }
  }
  if (!take([wildcardRank])) take(null)

  return selected.slice(0, POKEMON_DAILY_SHOWCASE_SIZE)
}

export interface PokemonDailyShowcase {
  date: string
  cards: PokemonCard[]
  boughtCardIds: string[]
}

interface DailyShowcaseState {
  date: string
  cardIds: string[]
  boughtCardIds: string[]
}

function dailyShowcaseStorageKey(userId: string): string {
  return `lira_pokemon_daily_market_v1:${userId}`
}

function loadDailyShowcaseState(userId: string): DailyShowcaseState | null {
  try {
    const raw = globalThis.localStorage?.getItem(dailyShowcaseStorageKey(userId))
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<DailyShowcaseState>
    if (
      typeof parsed.date !== 'string' ||
      !Array.isArray(parsed.cardIds) ||
      !Array.isArray(parsed.boughtCardIds)
    ) {
      return null
    }
    return {
      date: parsed.date,
      cardIds: parsed.cardIds.filter((id): id is string => typeof id === 'string'),
      boughtCardIds: parsed.boughtCardIds.filter((id): id is string => typeof id === 'string'),
    }
  } catch {
    return null
  }
}

function saveDailyShowcaseState(userId: string, state: DailyShowcaseState): void {
  try {
    globalThis.localStorage?.setItem(dailyShowcaseStorageKey(userId), JSON.stringify(state))
  } catch {
    // Sem armazenamento a vitrine é recalculada; compra continua valendo.
  }
}

/**
 * Vitrine de hoje do usuário. A seleção do dia fica salva: comprar uma
 * carta (que passa a ser possuída) não troca as outras da vitrine, e
 * fechar/abrir o modal mostra as mesmas 6 até a meia-noite local.
 */
export function getDailyShowcase(params: {
  userId: string
  allCards: PokemonCard[]
  collection: PokemonCollection
  now?: Date
}): PokemonDailyShowcase {
  const now = params.now ?? new Date()
  const date = pokemonLocalDateKey(now)
  const byId = new Map(params.allCards.map((card) => [card.id, card]))
  const stored = loadDailyShowcaseState(params.userId)
  if (stored && stored.date === date) {
    const cards = stored.cardIds
      .map((id) => byId.get(id))
      .filter((card): card is PokemonCard => !!card)
    if (cards.length === stored.cardIds.length) {
      return { date, cards, boughtCardIds: stored.boughtCardIds }
    }
  }
  const owned = new Set(Object.keys(params.collection.cards))
  const cards = selectDailyShowcaseCards(params.allCards, owned, `${date}:${params.userId}`)
  const state: DailyShowcaseState = { date, cardIds: cards.map((card) => card.id), boughtCardIds: [] }
  saveDailyShowcaseState(params.userId, state)
  return { date, cards, boughtCardIds: [] }
}

export class PokemonDailyShowcaseError extends Error {
  readonly code: 'not-in-showcase' | 'already-bought'
  constructor(code: 'not-in-showcase' | 'already-bought', message: string) {
    super(message)
    this.name = 'PokemonDailyShowcaseError'
    this.code = code
  }
}

/**
 * Compra uma carta da vitrine do dia com Bits locais: debita, adiciona
 * à coleção e marca ESGOTADA para o resto do dia. Saldo insuficiente
 * ou carta fora da vitrine/já comprada não debitam nada.
 */
export async function buyDailyShowcaseCard(params: {
  userId: string
  playerName: string
  card: PokemonCard
  now?: Date
}): Promise<{ priceBits: number; balanceAfter: number; collection: PokemonCollection }> {
  const now = params.now ?? new Date()
  const date = pokemonLocalDateKey(now)
  const state = loadDailyShowcaseState(params.userId)
  if (!state || state.date !== date || !state.cardIds.includes(params.card.id)) {
    throw new PokemonDailyShowcaseError(
      'not-in-showcase',
      'Essa carta não está na vitrine de hoje.',
    )
  }
  if (state.boughtCardIds.includes(params.card.id)) {
    throw new PokemonDailyShowcaseError(
      'already-bought',
      'Você já comprou essa carta da vitrine de hoje.',
    )
  }
  const priceBits = POKEMON_MARKET_PRICES[params.card.rank]
  const balanceAfter = await updateDigibotProfile(params.userId, () => {
    const profileState = getDigibotProfileState(params.userId)
    const tamer = getOrCreateTamer(profileState, params.userId, params.playerName)
    if (tamer.bits < priceBits) {
      throw new PokemonInsufficientBitsError(priceBits - tamer.bits)
    }
    tamer.bits -= priceBits
    saveDigibotProfileState(params.userId, profileState)
    return tamer.bits
  })
  const collection = loadPokemonCollection(params.userId)
  addPokemonCardToCollection(collection, params.card, now.getTime())
  savePokemonCollection(params.userId, collection)
  saveDailyShowcaseState(params.userId, {
    ...state,
    boughtCardIds: [...state.boughtCardIds, params.card.id],
  })
  return { priceBits, balanceAfter, collection }
}

// ---------------------------------------------------------------------
// Anúncios entre usuários
// ---------------------------------------------------------------------

export type PokemonMarketListingStatus = 'active' | 'sold' | 'cancelled' | 'expired'

export interface PokemonMarketListing {
  id: string
  sellerId: string
  sellerName: string
  cardId: string
  setId: string
  cardName: string
  rarity: string
  rank: PokemonCardRank
  localId: string
  image?: string
  price: number
  status: PokemonMarketListingStatus
  buyerId?: string
  createdAt: string
  expiresAt: string
  soldAt?: string
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value)
}

export function parsePokemonMarketListing(row: unknown): PokemonMarketListing | null {
  if (!isRecord(row)) return null
  const rank = row.rank
  const status = row.status
  if (
    typeof row.id !== 'string' ||
    typeof row.seller_id !== 'string' ||
    typeof row.card_id !== 'string' ||
    typeof row.set_id !== 'string' ||
    !getPokemonPack(row.set_id) ||
    typeof row.card_name !== 'string' ||
    typeof rank !== 'string' ||
    !POKEMON_RANK_ORDER.includes(rank as PokemonCardRank) ||
    typeof row.price !== 'number' ||
    !Number.isInteger(row.price) ||
    row.price < POKEMON_MARKET_MIN_PRICE ||
    typeof status !== 'string' ||
    !['active', 'sold', 'cancelled', 'expired'].includes(status) ||
    typeof row.created_at !== 'string' ||
    typeof row.expires_at !== 'string'
  ) {
    return null
  }
  return {
    id: row.id,
    sellerId: row.seller_id,
    sellerName: typeof row.seller_name === 'string' && row.seller_name ? row.seller_name : 'Treinador',
    cardId: row.card_id,
    setId: row.set_id,
    cardName: row.card_name,
    rarity: typeof row.rarity === 'string' && row.rarity ? row.rarity : 'Rare',
    rank: rank as PokemonCardRank,
    localId: typeof row.local_id === 'string' ? row.local_id : '',
    image: typeof row.image === 'string' && row.image.startsWith('https://') ? row.image : undefined,
    price: row.price,
    status: status as PokemonMarketListingStatus,
    buyerId: typeof row.buyer_id === 'string' ? row.buyer_id : undefined,
    createdAt: row.created_at,
    expiresAt: row.expires_at,
    soldAt: typeof row.sold_at === 'string' ? row.sold_at : undefined,
  }
}

export type PokemonMarketSort = 'price-asc' | 'price-desc' | 'recent'

export function filterPokemonMarketListings(
  listings: PokemonMarketListing[],
  filters: {
    query?: string
    packId?: string
    rank?: PokemonCardRank | 'all'
    sort?: PokemonMarketSort
  },
): PokemonMarketListing[] {
  const query = (filters.query ?? '').trim().toLocaleLowerCase('pt-BR')
  const visible = listings.filter((listing) => {
    if (query && !listing.cardName.toLocaleLowerCase('pt-BR').includes(query)) return false
    if (filters.packId && filters.packId !== 'all' && listing.setId !== filters.packId) return false
    if (filters.rank && filters.rank !== 'all' && listing.rank !== filters.rank) return false
    return true
  })
  const sort = filters.sort ?? 'recent'
  return [...visible].sort((a, b) => {
    if (sort === 'price-asc') return a.price - b.price || b.createdAt.localeCompare(a.createdAt)
    if (sort === 'price-desc') return b.price - a.price || b.createdAt.localeCompare(a.createdAt)
    return b.createdAt.localeCompare(a.createdAt)
  })
}

export type PokemonMarketErrorCode =
  | 'not-authenticated'
  | 'invalid-price'
  | 'listing-limit'
  | 'card-not-owned'
  | 'listing-unavailable'
  | 'own-listing'
  | 'insufficient-bits'
  | 'not-owner'
  | 'sync-failed'
  | 'unavailable'
  | 'unknown'

const MARKET_ERROR_MESSAGES: Record<PokemonMarketErrorCode, string> = {
  'not-authenticated': 'Entre na sua conta para usar os anúncios do mercado.',
  'invalid-price': `Preço inválido: use de ${POKEMON_MARKET_MIN_PRICE} a ${POKEMON_MARKET_MAX_PRICE} Bits.`,
  'listing-limit': `Você já tem ${POKEMON_MARKET_MAX_ACTIVE_LISTINGS} anúncios ativos. Cancele um para publicar outro.`,
  'card-not-owned': 'Essa carta não está na sua coleção sincronizada. Abra o mercado de novo e tente outra vez.',
  'listing-unavailable': 'Esse anúncio não está mais disponível (vendido, cancelado ou expirado).',
  'own-listing': 'Você não pode comprar o próprio anúncio.',
  'insufficient-bits': 'Bits insuficientes para essa compra.',
  'not-owner': 'Esse anúncio não é seu.',
  'sync-failed':
    'Não foi possível sincronizar sua conta agora. Confira a conexão e o estado da conta nas configurações, depois tente de novo.',
  unavailable:
    'O mercado entre usuários está indisponível agora. A vitrine do dia continua funcionando.',
  unknown: 'Algo deu errado no mercado. Tente de novo em instantes.',
}

export class PokemonMarketError extends Error {
  readonly code: PokemonMarketErrorCode
  constructor(code: PokemonMarketErrorCode) {
    super(MARKET_ERROR_MESSAGES[code])
    this.name = 'PokemonMarketError'
    this.code = code
  }
}

const RPC_ERROR_CODES: Record<string, PokemonMarketErrorCode> = {
  market_not_authenticated: 'not-authenticated',
  market_invalid_price: 'invalid-price',
  market_listing_limit: 'listing-limit',
  market_card_not_owned: 'card-not-owned',
  market_listing_unavailable: 'listing-unavailable',
  market_own_listing: 'own-listing',
  market_insufficient_bits: 'insufficient-bits',
  market_not_owner: 'not-owner',
}

/** Traduz erro do Supabase/RPC para código + mensagem em pt-BR. */
export function toPokemonMarketError(error: unknown): PokemonMarketError {
  if (error instanceof PokemonMarketError) return error
  const message =
    isRecord(error) && typeof error.message === 'string'
      ? error.message
      : error instanceof Error
        ? error.message
        : ''
  for (const [rpcCode, code] of Object.entries(RPC_ERROR_CODES)) {
    if (message.includes(rpcCode)) return new PokemonMarketError(code)
  }
  const pgCode = isRecord(error) && typeof error.code === 'string' ? error.code : ''
  if (
    pgCode === 'PGRST202' ||
    pgCode === 'PGRST205' ||
    pgCode === '42P01' ||
    pgCode === '42883' ||
    message.includes('lira_market') ||
    message.includes('schema cache')
  ) {
    // Migration ainda não aplicada no Supabase (ou proxy antigo).
    return new PokemonMarketError('unavailable')
  }
  if (
    message.includes('Failed to fetch') ||
    message.includes('NetworkError') ||
    message.includes('fetch failed') ||
    message.includes('Load failed')
  ) {
    return new PokemonMarketError('unavailable')
  }
  return new PokemonMarketError('unknown')
}

export interface PokemonMarketApi {
  /** Vitrine (ativos de todos) + próprios em qualquer status, via RLS. */
  listListings(): Promise<PokemonMarketListing[]>
  publish(cardId: string, price: number, sellerName: string): Promise<PokemonMarketListing>
  cancel(listingId: string): Promise<PokemonMarketListing>
  buy(listingId: string): Promise<PokemonMarketListing>
  claimExpired(): Promise<number>
}

export function createSupabasePokemonMarketApi(): PokemonMarketApi {
  const api = getAccountClient()
  const parseRow = (row: MarketListingRow | null): PokemonMarketListing => {
    const listing = parsePokemonMarketListing(row)
    if (!listing) throw new PokemonMarketError('unknown')
    return listing
  }
  return {
    async listListings() {
      const { data, error } = await api
        .from('lira_market_listings')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(300)
      if (error) throw toPokemonMarketError(error)
      return (data ?? [])
        .map((row) => parsePokemonMarketListing(row))
        .filter((listing): listing is PokemonMarketListing => !!listing)
    },
    async publish(cardId, price, sellerName) {
      const { data, error } = await api.rpc('lira_market_publish', {
        p_card_id: cardId,
        p_price: price,
        p_seller_name: sellerName,
      })
      if (error) throw toPokemonMarketError(error)
      return parseRow(data)
    },
    async cancel(listingId) {
      const { data, error } = await api.rpc('lira_market_cancel', { p_listing_id: listingId })
      if (error) throw toPokemonMarketError(error)
      return parseRow(data)
    },
    async buy(listingId) {
      const { data, error } = await api.rpc('lira_market_buy', { p_listing_id: listingId })
      if (error) throw toPokemonMarketError(error)
      return parseRow(data)
    },
    async claimExpired() {
      const { data, error } = await api.rpc('lira_market_claim_expired', {})
      if (error) throw toPokemonMarketError(error)
      return typeof data === 'number' ? data : 0
    },
  }
}

/**
 * Sincronização segura em volta da RPC: flush do estado local para a
 * conta, pausa do sync automático, RPC, pull dos itens mexidos. Sem
 * isso o reconcile poderia sobrescrever o servidor com estado velho
 * (duplicando carta/Bits) ou a RPC enxergar coleção desatualizada.
 */
export interface PokemonMarketSyncDeps {
  flush(): Promise<boolean>
  pause(): () => void
  pull(keys: string[]): Promise<boolean>
}

export const defaultPokemonMarketSyncDeps: PokemonMarketSyncDeps = {
  flush: () => flushAccountSync(),
  pause: () => pauseAccountSync(),
  pull: (keys) => pullAccountItems(keys),
}

export interface PokemonMarketOperationResult {
  listing: PokemonMarketListing
  /** False se o pull pós-RPC falhou; o próximo sync reconcilia. */
  refreshed: boolean
}

async function runMarketOperation(
  deps: PokemonMarketSyncDeps,
  pullKeys: string[],
  rpc: () => Promise<PokemonMarketListing>,
): Promise<PokemonMarketOperationResult> {
  if (!(await deps.flush())) throw new PokemonMarketError('sync-failed')
  const resume = deps.pause()
  try {
    const listing = await rpc()
    let refreshed = false
    try {
      refreshed = await deps.pull(pullKeys)
    } catch {
      refreshed = false
    }
    return { listing, refreshed }
  } finally {
    resume()
  }
}

export function publishPokemonMarketListing(
  api: PokemonMarketApi,
  params: { cardId: string; price: number; sellerName: string },
  deps: PokemonMarketSyncDeps = defaultPokemonMarketSyncDeps,
): Promise<PokemonMarketOperationResult> {
  if (
    !Number.isInteger(params.price) ||
    params.price < POKEMON_MARKET_MIN_PRICE ||
    params.price > POKEMON_MARKET_MAX_PRICE
  ) {
    return Promise.reject(new PokemonMarketError('invalid-price'))
  }
  return runMarketOperation(deps, ['pokemon'], () =>
    api.publish(params.cardId, params.price, params.sellerName),
  )
}

export function buyPokemonMarketListing(
  api: PokemonMarketApi,
  listingId: string,
  deps: PokemonMarketSyncDeps = defaultPokemonMarketSyncDeps,
): Promise<PokemonMarketOperationResult> {
  return runMarketOperation(deps, ['digimon', 'pokemon'], () => api.buy(listingId))
}

export function cancelPokemonMarketListing(
  api: PokemonMarketApi,
  listingId: string,
  deps: PokemonMarketSyncDeps = defaultPokemonMarketSyncDeps,
): Promise<PokemonMarketOperationResult> {
  return runMarketOperation(deps, ['pokemon'], () => api.cancel(listingId))
}

/** Devolve cartas de anúncios vencidos do próprio usuário. */
export async function claimExpiredPokemonMarketListings(
  api: PokemonMarketApi,
  deps: PokemonMarketSyncDeps = defaultPokemonMarketSyncDeps,
): Promise<{ claimed: number; refreshed: boolean }> {
  if (!(await deps.flush())) throw new PokemonMarketError('sync-failed')
  const resume = deps.pause()
  try {
    const claimed = await api.claimExpired()
    let refreshed = true
    if (claimed > 0) {
      try {
        refreshed = await deps.pull(['pokemon'])
      } catch {
        refreshed = false
      }
    }
    return { claimed, refreshed }
  } finally {
    resume()
  }
}
