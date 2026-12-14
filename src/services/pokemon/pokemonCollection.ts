import {
  getDigibotProfileState,
  getOrCreateTamer,
  saveDigibotProfileState,
  updateDigibotProfile,
} from '../bots/digimonStore'
import {
  POKEMON_DEFAULT_PACK,
  getPokemonPack,
  pokemonRankForRarity,
  type PokemonCard,
  type PokemonCardRank,
  type PokemonPack,
} from './pokemonCatalog'
import {
  POKEMON_DUPLICATE_REFUND_BITS,
  rollPokemonBooster,
} from './pokemonGacha'

/**
 * Coleção de cartas Pokémon, separada do perfil do Digimon.
 * Só os Bits são compartilhados (saldo do TamerProfile).
 *
 * Formato v2: cartas de vários packs, cada uma com seu `setId` e rank.
 * O formato v1 (só set 151, campo `tier`) é migrado na leitura, na
 * mesma chave de armazenamento — contagens, pity e boosters abertos
 * são preservados.
 */

export interface PokemonCollectedCard {
  count: number
  setId: string
  name: string
  rarity: string
  rank: PokemonCardRank
  localId: string
  image?: string
  firstObtainedAt: number
}

export interface PokemonCollection {
  version: 2
  boostersOpened: number
  /** Boosters abertos por pack (setId → quantidade). */
  boostersByPack: Record<string, number>
  /** Boosters seguidos sem Lendária ou melhor. */
  pityCounter: number
  cards: Record<string, PokemonCollectedCard>
}

export function createEmptyPokemonCollection(): PokemonCollection {
  return { version: 2, boostersOpened: 0, boostersByPack: {}, pityCounter: 0, cards: {} }
}

function collectionStorageKey(userId: string): string {
  return `lira_pokemon_cards_v1:${userId}`
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value)
}

function nonNegativeInt(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? Math.floor(value) : 0
}

/** O id da carta na TCGdex é `<setId>-<número>` (ex.: `sv08.5-161`). */
function setIdFromCardId(cardId: string): string | undefined {
  const separator = cardId.lastIndexOf('-')
  if (separator <= 0) return undefined
  const setId = cardId.slice(0, separator)
  return getPokemonPack(setId) ? setId : undefined
}

export function parsePokemonCollection(value: unknown): PokemonCollection {
  const empty = createEmptyPokemonCollection()
  if (!isRecord(value) || !isRecord(value.cards)) return empty

  // v1: um único set no topo; v2: setId em cada carta.
  const legacySetId =
    value.version !== 2 && typeof value.setId === 'string' && getPokemonPack(value.setId)
      ? value.setId
      : undefined
  if (value.version !== 2 && !legacySetId) return empty

  const cards: Record<string, PokemonCollectedCard> = {}
  for (const [id, raw] of Object.entries(value.cards)) {
    if (!isRecord(raw) || typeof raw.name !== 'string' || !raw.name) continue
    const count = nonNegativeInt(raw.count)
    if (!count) continue
    const setId =
      (typeof raw.setId === 'string' && getPokemonPack(raw.setId) ? raw.setId : undefined) ??
      legacySetId ??
      setIdFromCardId(id)
    if (!setId) continue
    const rarity = typeof raw.rarity === 'string' && raw.rarity ? raw.rarity : 'Rare'
    cards[id] = {
      count,
      setId,
      name: raw.name,
      rarity,
      // Rank sempre recalculado da raridade: migra o `tier` do v1 e
      // acompanha qualquer recalibragem futura do mapeamento.
      rank: pokemonRankForRarity(rarity),
      localId: typeof raw.localId === 'string' ? raw.localId : id.split('-').pop() ?? '',
      image: typeof raw.image === 'string' && raw.image.startsWith('https://') ? raw.image : undefined,
      firstObtainedAt: nonNegativeInt(raw.firstObtainedAt),
    }
  }

  const boostersOpened = nonNegativeInt(value.boostersOpened)
  const boostersByPack: Record<string, number> = {}
  if (isRecord(value.boostersByPack)) {
    for (const [setId, count] of Object.entries(value.boostersByPack)) {
      if (getPokemonPack(setId)) boostersByPack[setId] = nonNegativeInt(count)
    }
  } else if (legacySetId && boostersOpened > 0) {
    boostersByPack[legacySetId] = boostersOpened
  }

  return {
    version: 2,
    boostersOpened,
    boostersByPack,
    pityCounter: nonNegativeInt(value.pityCounter),
    cards,
  }
}

const collectionListeners = new Set<() => void>()
let collectionVersion = 0

/** Avisa mudanças na coleção (booster, vitrine, restore da conta). */
export function subscribePokemonCollection(listener: () => void): () => void {
  collectionListeners.add(listener)
  return () => {
    collectionListeners.delete(listener)
  }
}

export function getPokemonCollectionVersion(): number {
  return collectionVersion
}

function notifyPokemonCollectionListeners(): void {
  collectionVersion += 1
  for (const listener of collectionListeners) listener()
}

/**
 * Marca que este aparelho já teve coleção de verdade. Sem isso, um
 * aparelho novo (coleção vazia) criaria o item 'pokemon' vazio na
 * conta e outro aparelho com coleção local ainda não sincronizada a
 * perderia ao adotar o item vazio no primeiro sync. Com a marca, a
 * coleção vazia pós-venda continua sincronizando como objeto (não
 * apaga o que o servidor fez via mercado).
 */
function collectionSeenStorageKey(userId: string): string {
  return `lira_pokemon_cards_seen_v1:${userId}`
}

function markCollectionSeen(userId: string): void {
  try {
    globalThis.localStorage?.setItem(collectionSeenStorageKey(userId), '1')
  } catch {
    // Sem armazenamento a marca é só otimização de sync.
  }
}

function hasSeenCollection(userId: string): boolean {
  try {
    return globalThis.localStorage?.getItem(collectionSeenStorageKey(userId)) === '1'
  } catch {
    return false
  }
}

function collectionHasProgress(collection: PokemonCollection): boolean {
  return collection.boostersOpened > 0 || Object.keys(collection.cards).length > 0
}

export function loadPokemonCollection(userId: string): PokemonCollection {
  try {
    const raw = globalThis.localStorage?.getItem(collectionStorageKey(userId))
    if (!raw) return createEmptyPokemonCollection()
    const collection = parsePokemonCollection(JSON.parse(raw))
    if (collectionHasProgress(collection)) markCollectionSeen(userId)
    return collection
  } catch {
    return createEmptyPokemonCollection()
  }
}

export function savePokemonCollection(userId: string, collection: PokemonCollection): void {
  try {
    globalThis.localStorage?.setItem(collectionStorageKey(userId), JSON.stringify(collection))
  } catch {
    // Sem espaço de armazenamento a abertura já foi debitada; não derruba a UI.
  }
  if (collectionHasProgress(collection)) markCollectionSeen(userId)
  notifyPokemonCollectionListeners()
}

/**
 * Coleção para sincronizar como item de conta 'pokemon'. Aparelho que
 * nunca teve coleção devolve null (não cria item vazio na conta);
 * coleção vazia de quem já jogou devolve o objeto vazio.
 */
export function readAccountPokemon(userId: string): PokemonCollection | null {
  const collection = loadPokemonCollection(userId)
  if (!collectionHasProgress(collection) && !hasSeenCollection(userId)) return null
  return collection
}

/** Restaura a coleção vinda da conta (sync ou refresh pós-mercado). */
export function restoreAccountPokemon(payload: unknown, userId: string): boolean {
  if (payload === null) {
    savePokemonCollection(userId, createEmptyPokemonCollection())
    return true
  }
  if (!isRecord(payload)) throw new Error('Dados de cartas Pokémon da conta inválidos.')
  const collection = parsePokemonCollection(payload)
  markCollectionSeen(userId)
  savePokemonCollection(userId, collection)
  return true
}

/** Soma uma cópia da carta na coleção (booster, vitrine do dia). */
export function addPokemonCardToCollection(
  collection: PokemonCollection,
  card: PokemonCard,
  now: number,
): void {
  const existing = collection.cards[card.id]
  if (existing) {
    existing.count += 1
    existing.setId = card.setId
    existing.name = card.name
    existing.rarity = card.rarity
    existing.rank = card.rank
    existing.localId = card.localId
    existing.image = card.image
  } else {
    collection.cards[card.id] = {
      count: 1,
      setId: card.setId,
      name: card.name,
      rarity: card.rarity,
      rank: card.rank,
      localId: card.localId,
      image: card.image,
      firstObtainedAt: now,
    }
  }
}

/** Quantas cartas distintas a coleção tem de cada pack. */
export function countOwnedByPack(collection: PokemonCollection): Record<string, number> {
  const counts: Record<string, number> = {}
  for (const card of Object.values(collection.cards)) {
    counts[card.setId] = (counts[card.setId] ?? 0) + 1
  }
  return counts
}

export function getPokemonBitsBalance(userId: string): number {
  return getDigibotProfileState(userId).tamers[userId]?.bits ?? 0
}

export interface PokemonBoosterCardResult {
  card: PokemonCard
  isNew: boolean
  /** Bits devolvidos por duplicata (0 quando a carta é nova). */
  refundBits: number
}

export interface OpenPokemonBoosterResult {
  pack: PokemonPack
  cards: PokemonBoosterCardResult[]
  priceBits: number
  refundBits: number
  balanceAfter: number
  pityTriggered: boolean
  collection: PokemonCollection
}

export class PokemonInsufficientBitsError extends Error {
  readonly missingBits: number
  constructor(missingBits: number) {
    super(`Bits insuficientes: faltam ${missingBits}`)
    this.name = 'PokemonInsufficientBitsError'
    this.missingBits = missingBits
  }
}

/**
 * Abre um booster do pack: sorteia, debita os Bits (líquido do reembolso
 * de duplicatas) dentro do lock do perfil e salva a coleção. Se o saldo
 * não cobre o preço, nada é debitado nem salvo.
 */
export async function openPokemonBooster(params: {
  userId: string
  playerName: string
  pack?: PokemonPack
  catalogCards: PokemonCard[]
  rng?: () => number
  now?: number
}): Promise<OpenPokemonBoosterResult> {
  const { userId, playerName, catalogCards } = params
  const pack = params.pack ?? POKEMON_DEFAULT_PACK
  const priceBits = pack.priceBits
  const now = params.now ?? Date.now()
  const collection = loadPokemonCollection(userId)
  const roll = rollPokemonBooster(catalogCards, { rng: params.rng, pityCounter: collection.pityCounter })

  const seenInBooster = new Set<string>()
  const results: PokemonBoosterCardResult[] = roll.cards.map((card) => {
    const isNew = !collection.cards[card.id] && !seenInBooster.has(card.id)
    seenInBooster.add(card.id)
    return {
      card,
      isNew,
      refundBits: isNew ? 0 : POKEMON_DUPLICATE_REFUND_BITS[card.rank],
    }
  })
  const refundBits = results.reduce((sum, result) => sum + result.refundBits, 0)
  const netCost = priceBits - refundBits

  const balanceAfter = await updateDigibotProfile(userId, () => {
    const state = getDigibotProfileState(userId)
    const tamer = getOrCreateTamer(state, userId, playerName)
    if (tamer.bits < priceBits) {
      throw new PokemonInsufficientBitsError(priceBits - tamer.bits)
    }
    tamer.bits = Math.max(0, tamer.bits - netCost)
    saveDigibotProfileState(userId, state)
    return tamer.bits
  })

  for (const { card } of results) {
    addPokemonCardToCollection(collection, card, now)
  }
  collection.boostersOpened += 1
  collection.boostersByPack[pack.setId] = (collection.boostersByPack[pack.setId] ?? 0) + 1
  collection.pityCounter = roll.hasLegendaryOrBetter ? 0 : collection.pityCounter + 1
  savePokemonCollection(userId, collection)

  return {
    pack,
    cards: results,
    priceBits,
    refundBits,
    balanceAfter,
    pityTriggered: roll.pityTriggered,
    collection,
  }
}
