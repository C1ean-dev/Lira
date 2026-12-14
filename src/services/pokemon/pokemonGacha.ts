import {
  POKEMON_RANK_ORDER,
  type PokemonCard,
  type PokemonCardRank,
} from './pokemonCatalog'

export const POKEMON_BOOSTER_SIZE = 5
export const POKEMON_PITY_BOOSTERS = 20

/**
 * Taxas por carta, por rank (Comum → Exótica).
 * O último slot sorteia só entre Rara ou melhor.
 */
export const POKEMON_RANK_WEIGHTS: Record<PokemonCardRank, number> = {
  common: 0.55,
  uncommon: 0.25,
  rare: 0.11,
  epic: 0.05,
  legendary: 0.03,
  exotic: 0.01,
}

/** Bits devolvidos quando a carta já estava na coleção, por rank. */
export const POKEMON_DUPLICATE_REFUND_BITS: Record<PokemonCardRank, number> = {
  common: 2,
  uncommon: 5,
  rare: 10,
  epic: 20,
  legendary: 40,
  exotic: 100,
}

export function rollPokemonRank(
  rng: () => number,
  options: { minRank?: PokemonCardRank } = {},
): PokemonCardRank {
  const minIndex = options.minRank ? POKEMON_RANK_ORDER.indexOf(options.minRank) : 0
  const ranks = POKEMON_RANK_ORDER.slice(minIndex)
  // Pesos inteiros evitam erro de float nas fronteiras (ex.: 0.96).
  const weight = (rank: PokemonCardRank) => Math.round(POKEMON_RANK_WEIGHTS[rank] * 100)
  const total = ranks.reduce((sum, rank) => sum + weight(rank), 0)
  const roll = rng() * total
  let cumulative = 0
  for (const rank of ranks) {
    cumulative += weight(rank)
    if (roll < cumulative) return rank
  }
  return ranks[ranks.length - 1]
}

function pickCard(cards: PokemonCard[], rng: () => number): PokemonCard {
  const index = Math.min(cards.length - 1, Math.floor(rng() * cards.length))
  return cards[index]
}

export interface PokemonBoosterRoll {
  cards: PokemonCard[]
  /** True quando o pity forçou uma Lendária ou melhor neste booster. */
  pityTriggered: boolean
  hasLegendaryOrBetter: boolean
}

/**
 * Sorteia um booster do pack: 5 cartas, última garantida Rara ou melhor.
 * Com `pityCounter >= POKEMON_PITY_BOOSTERS`, o último slot é forçado
 * para Lendária ou melhor (mantendo a proporção 3:1 Lendária:Exótica).
 */
export function rollPokemonBooster(
  catalogCards: PokemonCard[],
  options: { rng?: () => number; pityCounter?: number } = {},
): PokemonBoosterRoll {
  const rng = options.rng ?? Math.random
  const byRank = new Map<PokemonCardRank, PokemonCard[]>()
  for (const rank of POKEMON_RANK_ORDER) byRank.set(rank, [])
  for (const card of catalogCards) byRank.get(card.rank)?.push(card)

  const drawRank = (rank: PokemonCardRank): PokemonCard => {
    const pool = byRank.get(rank) ?? []
    if (pool.length) return pickCard(pool, rng)
    // Rank vazio no catálogo: cai para o rank mais próximo que tenha cartas.
    for (const fallback of POKEMON_RANK_ORDER) {
      const fallbackPool = byRank.get(fallback) ?? []
      if (fallbackPool.length) return pickCard(fallbackPool, rng)
    }
    throw new Error('Catálogo de cartas vazio')
  }

  const pityTriggered = (options.pityCounter ?? 0) >= POKEMON_PITY_BOOSTERS
  const cards: PokemonCard[] = []
  for (let slot = 0; slot < POKEMON_BOOSTER_SIZE; slot += 1) {
    const isLast = slot === POKEMON_BOOSTER_SIZE - 1
    if (pityTriggered && isLast) {
      cards.push(drawRank(rollPokemonRank(rng, { minRank: 'legendary' })))
    } else if (isLast) {
      cards.push(drawRank(rollPokemonRank(rng, { minRank: 'rare' })))
    } else {
      cards.push(drawRank(rollPokemonRank(rng)))
    }
  }

  return {
    cards,
    pityTriggered,
    hasLegendaryOrBetter: cards.some((card) => card.rank === 'legendary' || card.rank === 'exotic'),
  }
}
