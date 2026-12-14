import {
  POKEMON_TIER_ORDER,
  type PokemonCard,
  type PokemonCardTier,
} from './pokemonCatalog'

export const POKEMON_BOOSTER_PRICE_BITS = 60
export const POKEMON_BOOSTER_SIZE = 5
export const POKEMON_PITY_BOOSTERS = 20

/** Taxas por carta. O último slot sorteia só entre rara ou melhor. */
export const POKEMON_TIER_WEIGHTS: Record<PokemonCardTier, number> = {
  common: 0.6,
  uncommon: 0.25,
  rare: 0.1,
  ultra: 0.04,
  secret: 0.01,
}

/** Bits devolvidos quando a carta já estava na coleção. */
export const POKEMON_DUPLICATE_REFUND_BITS: Record<PokemonCardTier, number> = {
  common: 2,
  uncommon: 5,
  rare: 15,
  ultra: 40,
  secret: 100,
}

export function rollPokemonTier(
  rng: () => number,
  options: { minTier?: PokemonCardTier } = {},
): PokemonCardTier {
  const minIndex = options.minTier ? POKEMON_TIER_ORDER.indexOf(options.minTier) : 0
  const tiers = POKEMON_TIER_ORDER.slice(minIndex)
  // Pesos inteiros evitam erro de float nas fronteiras (ex.: 0.95).
  const weight = (tier: PokemonCardTier) => Math.round(POKEMON_TIER_WEIGHTS[tier] * 100)
  const total = tiers.reduce((sum, tier) => sum + weight(tier), 0)
  const roll = rng() * total
  let cumulative = 0
  for (const tier of tiers) {
    cumulative += weight(tier)
    if (roll < cumulative) return tier
  }
  return tiers[tiers.length - 1]
}

function pickCard(cards: PokemonCard[], rng: () => number): PokemonCard {
  const index = Math.min(cards.length - 1, Math.floor(rng() * cards.length))
  return cards[index]
}

export interface PokemonBoosterRoll {
  cards: PokemonCard[]
  /** True quando o pity forçou uma ultra ou melhor neste booster. */
  pityTriggered: boolean
  hasUltraOrBetter: boolean
}

/**
 * Sorteia um booster: 5 cartas, última garantida rara ou melhor.
 * Com `pityCounter >= POKEMON_PITY_BOOSTERS`, um slot é forçado
 * para ultra ou melhor (mantendo a proporção 4:1 ultra:secreta).
 */
export function rollPokemonBooster(
  catalogCards: PokemonCard[],
  options: { rng?: () => number; pityCounter?: number } = {},
): PokemonBoosterRoll {
  const rng = options.rng ?? Math.random
  const byTier = new Map<PokemonCardTier, PokemonCard[]>()
  for (const tier of POKEMON_TIER_ORDER) byTier.set(tier, [])
  for (const card of catalogCards) byTier.get(card.tier)?.push(card)

  const drawTier = (tier: PokemonCardTier): PokemonCard => {
    const pool = byTier.get(tier) ?? []
    if (pool.length) return pickCard(pool, rng)
    // Tier vazio no catálogo: cai para o tier mais próximo que tenha cartas.
    for (const fallback of POKEMON_TIER_ORDER) {
      const fallbackPool = byTier.get(fallback) ?? []
      if (fallbackPool.length) return pickCard(fallbackPool, rng)
    }
    throw new Error('Catálogo de cartas vazio')
  }

  const pityTriggered = (options.pityCounter ?? 0) >= POKEMON_PITY_BOOSTERS
  const cards: PokemonCard[] = []
  for (let slot = 0; slot < POKEMON_BOOSTER_SIZE; slot += 1) {
    const isLast = slot === POKEMON_BOOSTER_SIZE - 1
    if (pityTriggered && isLast) {
      cards.push(drawTier(rollPokemonTier(rng, { minTier: 'ultra' })))
    } else if (isLast) {
      cards.push(drawTier(rollPokemonTier(rng, { minTier: 'rare' })))
    } else {
      cards.push(drawTier(rollPokemonTier(rng)))
    }
  }

  return {
    cards,
    pityTriggered,
    hasUltraOrBetter: cards.some((card) => card.tier === 'ultra' || card.tier === 'secret'),
  }
}
