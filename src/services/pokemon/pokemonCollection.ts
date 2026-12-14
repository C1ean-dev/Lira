import {
  getDigibotProfileState,
  getOrCreateTamer,
  saveDigibotProfileState,
  updateDigibotProfile,
} from '../bots/digimonStore'
import {
  POKEMON_SET_ID,
  pokemonTierForRarity,
  type PokemonCard,
  type PokemonCardTier,
} from './pokemonCatalog'
import {
  POKEMON_BOOSTER_PRICE_BITS,
  POKEMON_DUPLICATE_REFUND_BITS,
  rollPokemonBooster,
} from './pokemonGacha'

/**
 * Coleção de cartas Pokémon, separada do perfil do Digimon.
 * Só os Bits são compartilhados (saldo do TamerProfile).
 */

export interface PokemonCollectedCard {
  count: number
  name: string
  rarity: string
  tier: PokemonCardTier
  localId: string
  image?: string
  firstObtainedAt: number
}

export interface PokemonCollection {
  version: 1
  setId: string
  boostersOpened: number
  /** Boosters seguidos sem ultra rara ou melhor. */
  pityCounter: number
  cards: Record<string, PokemonCollectedCard>
}

export function createEmptyPokemonCollection(): PokemonCollection {
  return { version: 1, setId: POKEMON_SET_ID, boostersOpened: 0, pityCounter: 0, cards: {} }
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

export function parsePokemonCollection(value: unknown): PokemonCollection {
  const empty = createEmptyPokemonCollection()
  if (!isRecord(value) || value.setId !== POKEMON_SET_ID || !isRecord(value.cards)) return empty
  const cards: Record<string, PokemonCollectedCard> = {}
  for (const [id, raw] of Object.entries(value.cards)) {
    if (!isRecord(raw) || typeof raw.name !== 'string' || !raw.name) continue
    const count = nonNegativeInt(raw.count)
    if (!count) continue
    const rarity = typeof raw.rarity === 'string' && raw.rarity ? raw.rarity : 'Rare'
    cards[id] = {
      count,
      name: raw.name,
      rarity,
      tier: pokemonTierForRarity(rarity),
      localId: typeof raw.localId === 'string' ? raw.localId : id.split('-').pop() ?? '',
      image: typeof raw.image === 'string' && raw.image.startsWith('https://') ? raw.image : undefined,
      firstObtainedAt: nonNegativeInt(raw.firstObtainedAt),
    }
  }
  return {
    version: 1,
    setId: POKEMON_SET_ID,
    boostersOpened: nonNegativeInt(value.boostersOpened),
    pityCounter: nonNegativeInt(value.pityCounter),
    cards,
  }
}

export function loadPokemonCollection(userId: string): PokemonCollection {
  try {
    const raw = globalThis.localStorage?.getItem(collectionStorageKey(userId))
    if (!raw) return createEmptyPokemonCollection()
    return parsePokemonCollection(JSON.parse(raw))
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
 * Abre um booster: sorteia, debita os Bits (líquido do reembolso de
 * duplicatas) dentro do lock do perfil e salva a coleção. Se o saldo
 * não cobre o preço, nada é debitado nem salvo.
 */
export async function openPokemonBooster(params: {
  userId: string
  playerName: string
  catalogCards: PokemonCard[]
  rng?: () => number
  now?: number
}): Promise<OpenPokemonBoosterResult> {
  const { userId, playerName, catalogCards } = params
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
      refundBits: isNew ? 0 : POKEMON_DUPLICATE_REFUND_BITS[card.tier],
    }
  })
  const refundBits = results.reduce((sum, result) => sum + result.refundBits, 0)
  const netCost = POKEMON_BOOSTER_PRICE_BITS - refundBits

  const balanceAfter = await updateDigibotProfile(userId, () => {
    const state = getDigibotProfileState(userId)
    const tamer = getOrCreateTamer(state, userId, playerName)
    if (tamer.bits < POKEMON_BOOSTER_PRICE_BITS) {
      throw new PokemonInsufficientBitsError(POKEMON_BOOSTER_PRICE_BITS - tamer.bits)
    }
    tamer.bits = Math.max(0, tamer.bits - netCost)
    saveDigibotProfileState(userId, state)
    return tamer.bits
  })

  for (const { card } of results) {
    const existing = collection.cards[card.id]
    if (existing) {
      existing.count += 1
      existing.name = card.name
      existing.rarity = card.rarity
      existing.tier = card.tier
      existing.localId = card.localId
      existing.image = card.image
    } else {
      collection.cards[card.id] = {
        count: 1,
        name: card.name,
        rarity: card.rarity,
        tier: card.tier,
        localId: card.localId,
        image: card.image,
        firstObtainedAt: now,
      }
    }
  }
  collection.boostersOpened += 1
  collection.pityCounter = roll.hasUltraOrBetter ? 0 : collection.pityCounter + 1
  savePokemonCollection(userId, collection)

  return {
    cards: results,
    priceBits: POKEMON_BOOSTER_PRICE_BITS,
    refundBits,
    balanceAfter,
    pityTriggered: roll.pityTriggered,
    collection,
  }
}
