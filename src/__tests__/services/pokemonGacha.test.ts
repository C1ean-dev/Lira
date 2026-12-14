// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  getDigibotProfileState,
  getOrCreateTamer,
  resetDigibotProfileState,
  saveDigibotProfileState,
} from '../../services/bots/digimonStore'
import {
  loadPokemonCatalog,
  parsePokemonCatalog,
  pokemonTierForRarity,
  type PokemonCard,
} from '../../services/pokemon/pokemonCatalog'
import {
  POKEMON_PITY_BOOSTERS,
  rollPokemonBooster,
  rollPokemonTier,
} from '../../services/pokemon/pokemonGacha'
import {
  PokemonInsufficientBitsError,
  getPokemonBitsBalance,
  loadPokemonCollection,
  openPokemonBooster,
  parsePokemonCollection,
  savePokemonCollection,
  createEmptyPokemonCollection,
} from '../../services/pokemon/pokemonCollection'

const USER_ID = 'u-pokemon-test'

function card(id: string, tier: PokemonCard['tier'], rarity: string): PokemonCard {
  return {
    id,
    localId: id.split('-').pop() ?? id,
    name: `Carta ${id}`,
    rarity,
    tier,
    image: `https://assets.tcgdex.net/en/sv/sv03.5/${id.split('-').pop()}`,
  }
}

const CATALOG: PokemonCard[] = [
  card('sv03.5-001', 'common', 'Common'),
  card('sv03.5-002', 'uncommon', 'Uncommon'),
  card('sv03.5-003', 'rare', 'Double rare'),
  card('sv03.5-166', 'ultra', 'Illustration rare'),
  card('sv03.5-199', 'secret', 'Special illustration rare'),
]

function sequenceRng(values: number[]): () => number {
  let index = 0
  return () => values[Math.min(index++, values.length - 1)]
}

function seedBits(bits: number) {
  const state = getDigibotProfileState(USER_ID)
  const tamer = getOrCreateTamer(state, USER_ID, 'Clean')
  tamer.bits = bits
  saveDigibotProfileState(USER_ID, state)
}

beforeEach(() => {
  localStorage.clear()
  resetDigibotProfileState(USER_ID)
})

describe('mapeamento de raridades do set 151', () => {
  it('mapeia as raridades reais da TCGdex para os tiers', () => {
    expect(pokemonTierForRarity('Common')).toBe('common')
    expect(pokemonTierForRarity('Uncommon')).toBe('uncommon')
    expect(pokemonTierForRarity('Rare')).toBe('rare')
    expect(pokemonTierForRarity('Double rare')).toBe('rare')
    expect(pokemonTierForRarity('Illustration rare')).toBe('ultra')
    expect(pokemonTierForRarity('Ultra Rare')).toBe('ultra')
    expect(pokemonTierForRarity('Special illustration rare')).toBe('secret')
    expect(pokemonTierForRarity('Hyper rare')).toBe('secret')
  })
})

describe('rollPokemonTier', () => {
  it('respeita as taxas 60/25/10/4/1 nas fronteiras', () => {
    expect(rollPokemonTier(() => 0)).toBe('common')
    expect(rollPokemonTier(() => 0.599)).toBe('common')
    expect(rollPokemonTier(() => 0.6)).toBe('uncommon')
    expect(rollPokemonTier(() => 0.849)).toBe('uncommon')
    expect(rollPokemonTier(() => 0.85)).toBe('rare')
    expect(rollPokemonTier(() => 0.949)).toBe('rare')
    expect(rollPokemonTier(() => 0.95)).toBe('ultra')
    expect(rollPokemonTier(() => 0.989)).toBe('ultra')
    expect(rollPokemonTier(() => 0.99)).toBe('secret')
  })

  it('com minTier rara, nunca cai abaixo de rara', () => {
    expect(rollPokemonTier(() => 0, { minTier: 'rare' })).toBe('rare')
    expect(rollPokemonTier(() => 0.99, { minTier: 'rare' })).toBe('secret')
    expect(rollPokemonTier(() => 0, { minTier: 'ultra' })).toBe('ultra')
  })
})

describe('rollPokemonBooster', () => {
  it('sorteia 5 cartas com a última garantida rara ou melhor', () => {
    const roll = rollPokemonBooster(CATALOG, { rng: () => 0 })
    expect(roll.cards).toHaveLength(5)
    expect(roll.cards.slice(0, 4).every((c) => c.tier === 'common')).toBe(true)
    expect(roll.cards[4].tier).toBe('rare')
    expect(roll.pityTriggered).toBe(false)
    expect(roll.hasUltraOrBetter).toBe(false)
  })

  it('pity força ultra ou melhor no último slot', () => {
    const roll = rollPokemonBooster(CATALOG, { rng: () => 0, pityCounter: POKEMON_PITY_BOOSTERS })
    expect(roll.pityTriggered).toBe(true)
    expect(roll.cards[4].tier).toBe('ultra')
    expect(roll.hasUltraOrBetter).toBe(true)
  })
})

describe('openPokemonBooster', () => {
  it('saldo insuficiente não debita nem salva coleção', async () => {
    seedBits(59)
    await expect(
      openPokemonBooster({ userId: USER_ID, playerName: 'Clean', catalogCards: CATALOG, rng: () => 0 }),
    ).rejects.toBeInstanceOf(PokemonInsufficientBitsError)
    expect(getPokemonBitsBalance(USER_ID)).toBe(59)
    expect(loadPokemonCollection(USER_ID).boostersOpened).toBe(0)
    expect(localStorage.getItem(`lira_pokemon_cards_v1:${USER_ID}`)).toBeNull()
  })

  it('debita 60, devolve Bits da duplicata e salva snapshots', async () => {
    seedBits(100)
    const collection = createEmptyPokemonCollection()
    collection.cards['sv03.5-001'] = {
      count: 1,
      name: 'Carta sv03.5-001',
      rarity: 'Common',
      tier: 'common',
      localId: '001',
      firstObtainedAt: 1,
    }
    savePokemonCollection(USER_ID, collection)

    // comum (duplicada), incomum, rara, ultra, secreta no slot garantido
    const rng = sequenceRng([0.1, 0, 0.7, 0, 0.9, 0, 0.97, 0, 0.99, 0])
    const result = await openPokemonBooster({
      userId: USER_ID,
      playerName: 'Clean',
      catalogCards: CATALOG,
      rng,
      now: 1234,
    })

    expect(result.cards.map((r) => r.card.tier)).toEqual(['common', 'uncommon', 'rare', 'ultra', 'secret'])
    expect(result.cards[0].isNew).toBe(false)
    expect(result.cards[0].refundBits).toBe(2)
    expect(result.cards.slice(1).every((r) => r.isNew && r.refundBits === 0)).toBe(true)
    expect(result.refundBits).toBe(2)
    expect(result.balanceAfter).toBe(42)
    expect(getPokemonBitsBalance(USER_ID)).toBe(42)

    const saved = loadPokemonCollection(USER_ID)
    expect(saved.boostersOpened).toBe(1)
    expect(saved.pityCounter).toBe(0)
    expect(saved.cards['sv03.5-001'].count).toBe(2)
    expect(saved.cards['sv03.5-199']).toMatchObject({
      count: 1,
      rarity: 'Special illustration rare',
      tier: 'secret',
      firstObtainedAt: 1234,
    })
  })

  it('duplicata dentro do próprio booster também devolve Bits', async () => {
    seedBits(60)
    const result = await openPokemonBooster({
      userId: USER_ID,
      playerName: 'Clean',
      catalogCards: CATALOG,
      rng: () => 0,
    })
    // 4 comuns iguais (1 nova + 3 duplicadas de 2 Bits) + 1 rara nova
    expect(result.cards.filter((r) => r.isNew)).toHaveLength(2)
    expect(result.refundBits).toBe(6)
    expect(result.balanceAfter).toBe(6)
    expect(result.collection.pityCounter).toBe(1)
  })

  it('pity acumula sem ultra e zera quando ela vem', async () => {
    seedBits(500)
    const collection = createEmptyPokemonCollection()
    collection.pityCounter = POKEMON_PITY_BOOSTERS
    savePokemonCollection(USER_ID, collection)

    const result = await openPokemonBooster({
      userId: USER_ID,
      playerName: 'Clean',
      catalogCards: CATALOG,
      rng: () => 0,
    })
    expect(result.pityTriggered).toBe(true)
    expect(result.cards[4].card.tier).toBe('ultra')
    expect(result.collection.pityCounter).toBe(0)
  })
})

describe('persistência da coleção', () => {
  it('dado corrompido vira coleção vazia', () => {
    localStorage.setItem(`lira_pokemon_cards_v1:${USER_ID}`, '{não é json')
    expect(loadPokemonCollection(USER_ID)).toEqual(createEmptyPokemonCollection())
    expect(parsePokemonCollection(null)).toEqual(createEmptyPokemonCollection())
    expect(parsePokemonCollection({ setId: 'outro', cards: {} })).toEqual(createEmptyPokemonCollection())
  })

  it('descarta cartas inválidas e mantém as válidas', () => {
    const parsed = parsePokemonCollection({
      version: 1,
      setId: 'sv03.5',
      boostersOpened: 3,
      pityCounter: 2,
      cards: {
        'sv03.5-025': { count: 2, name: 'Pikachu', rarity: 'Common', localId: '025' },
        'sv03.5-999': { count: 0, name: 'Sem cópia', rarity: 'Rare' },
        lixo: 'não é carta',
      },
    })
    expect(parsed.boostersOpened).toBe(3)
    expect(parsed.pityCounter).toBe(2)
    expect(Object.keys(parsed.cards)).toEqual(['sv03.5-025'])
    expect(parsed.cards['sv03.5-025'].tier).toBe('common')
  })
})

describe('loadPokemonCatalog', () => {
  const briefs = CATALOG.map((c) => ({ id: c.id, localId: c.localId, name: c.name, image: c.image }))

  function mockFetch() {
    return vi.fn(async (url: string) => {
      const parsed = new URL(url)
      if (parsed.pathname.endsWith('/sets/sv03.5')) {
        return { ok: true, status: 200, json: async () => ({ name: '151', cards: briefs }) }
      }
      const rarity = parsed.searchParams.get('rarity')?.replace('eq:', '')
      const list = CATALOG.filter((c) => c.rarity === rarity).map((c) => ({
        id: c.id,
        localId: c.localId,
        name: c.name,
        image: c.image,
      }))
      return { ok: true, status: 200, json: async () => list }
    }) as unknown as typeof fetch
  }

  it('busca set + raridades, mapeia tiers e usa cache na segunda vez', async () => {
    const fetchFn = mockFetch()
    const catalog = await loadPokemonCatalog({ fetchFn, now: 1000 })
    expect(catalog.setName).toBe('151')
    expect(catalog.cards.map((c) => c.tier)).toEqual(['common', 'uncommon', 'rare', 'ultra', 'secret'])
    expect(fetchFn).toHaveBeenCalledTimes(9)

    const again = await loadPokemonCatalog({ fetchFn, now: 2000 })
    expect(again.cards).toHaveLength(5)
    expect(fetchFn).toHaveBeenCalledTimes(9)
  })

  it('sem rede, devolve o cache mesmo vencido', async () => {
    await loadPokemonCatalog({ fetchFn: mockFetch(), now: 1000 })
    const failing = vi.fn(async () => {
      throw new Error('offline')
    }) as unknown as typeof fetch
    const catalog = await loadPokemonCatalog({ fetchFn: failing, now: 1000 + 30 * 24 * 60 * 60 * 1000 })
    expect(catalog.cards).toHaveLength(5)
  })

  it('parsePokemonCatalog rejeita formato inválido', () => {
    expect(parsePokemonCatalog(null)).toBeNull()
    expect(parsePokemonCatalog({ setId: 'sv03.5', cards: [] })).toBeNull()
    expect(parsePokemonCatalog({ setId: 'base1', cards: briefs })).toBeNull()
  })
})
