// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  getDigibotProfileState,
  getOrCreateTamer,
  resetDigibotProfileState,
  saveDigibotProfileState,
} from '../../services/bots/digimonStore'
import {
  POKEMON_PACKS,
  POKEMON_TOTAL_CARDS,
  getPokemonPack,
  loadPokemonCatalog,
  parsePokemonCatalog,
  pickPokemonPackCover,
  pokemonRankForRarity,
  type PokemonCard,
} from '../../services/pokemon/pokemonCatalog'
import {
  POKEMON_PITY_BOOSTERS,
  rollPokemonBooster,
  rollPokemonRank,
} from '../../services/pokemon/pokemonGacha'
import {
  PokemonInsufficientBitsError,
  countOwnedByPack,
  createEmptyPokemonCollection,
  getPokemonBitsBalance,
  loadPokemonCollection,
  openPokemonBooster,
  parsePokemonCollection,
  savePokemonCollection,
} from '../../services/pokemon/pokemonCollection'

const USER_ID = 'u-pokemon-test'

function card(id: string, rank: PokemonCard['rank'], rarity: string): PokemonCard {
  const setId = id.slice(0, id.lastIndexOf('-'))
  return {
    id,
    setId,
    localId: id.split('-').pop() ?? id,
    name: `Carta ${id}`,
    rarity,
    rank,
    image: `https://assets.tcgdex.net/en/sv/${setId}/${id.split('-').pop()}`,
  }
}

const CATALOG: PokemonCard[] = [
  card('sv03.5-001', 'common', 'Common'),
  card('sv03.5-002', 'uncommon', 'Uncommon'),
  card('sv03.5-025', 'rare', 'Rare'),
  card('sv03.5-003', 'epic', 'Double rare'),
  card('sv03.5-166', 'legendary', 'Illustration rare'),
  card('sv03.5-199', 'exotic', 'Special illustration rare'),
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

describe('capas reais dos packs', () => {
  it('cada pack tem as variantes reais e o sorteio fica dentro delas', () => {
    const [pack151, prismatic, destined] = POKEMON_PACKS
    expect(pack151.covers.map((cover) => cover.name)).toEqual(['Mew'])
    expect(prismatic.covers).toHaveLength(4)
    expect(destined.covers).toHaveLength(4)
    for (const pack of POKEMON_PACKS) {
      for (const cover of pack.covers) {
        expect(cover.imageUrl).toMatch(/^https:\/\/pokemondungeon\.com\//)
      }
    }
    // RNG determinístico percorre as 4 variantes de cada pack com 4 artes.
    for (const pack of [prismatic, destined]) {
      const picked = [0, 0.25, 0.5, 0.99].map((value) => pickPokemonPackCover(pack, () => value))
      expect(picked).toEqual(pack.covers)
    }
    expect(pickPokemonPackCover(pack151, () => 0.99).name).toBe('Mew')
  })
})

describe('packs reais', () => {
  it('tem 3 packs com contagens conferidas na TCGdex', () => {
    expect(POKEMON_PACKS.map((pack) => [pack.setId, pack.name, pack.totalCards])).toEqual([
      ['sv03.5', '151', 207],
      ['sv08.5', 'Prismatic Evolutions', 180],
      ['sv10', 'Destined Rivals', 244],
    ])
    expect(POKEMON_TOTAL_CARDS).toBe(631)
    expect(POKEMON_PACKS.every((pack) => pack.priceBits === 60)).toBe(true)
  })
})

describe('rank Comum → Exótica', () => {
  it('mapeia as raridades reais dos sets Scarlet & Violet', () => {
    expect(pokemonRankForRarity('Common')).toBe('common')
    expect(pokemonRankForRarity('Uncommon')).toBe('uncommon')
    expect(pokemonRankForRarity('Rare')).toBe('rare')
    expect(pokemonRankForRarity('Double rare')).toBe('epic')
    expect(pokemonRankForRarity('ACE SPEC Rare')).toBe('epic')
    expect(pokemonRankForRarity('Illustration rare')).toBe('legendary')
    expect(pokemonRankForRarity('Ultra Rare')).toBe('legendary')
    expect(pokemonRankForRarity('Special illustration rare')).toBe('exotic')
    expect(pokemonRankForRarity('Hyper rare')).toBe('exotic')
  })

  it('respeita as taxas 55/25/11/5/3/1 nas fronteiras', () => {
    expect(rollPokemonRank(() => 0)).toBe('common')
    expect(rollPokemonRank(() => 0.549)).toBe('common')
    expect(rollPokemonRank(() => 0.55)).toBe('uncommon')
    expect(rollPokemonRank(() => 0.799)).toBe('uncommon')
    expect(rollPokemonRank(() => 0.8)).toBe('rare')
    expect(rollPokemonRank(() => 0.909)).toBe('rare')
    expect(rollPokemonRank(() => 0.91)).toBe('epic')
    expect(rollPokemonRank(() => 0.959)).toBe('epic')
    expect(rollPokemonRank(() => 0.96)).toBe('legendary')
    expect(rollPokemonRank(() => 0.989)).toBe('legendary')
    expect(rollPokemonRank(() => 0.99)).toBe('exotic')
  })

  it('com minRank, nunca cai abaixo do mínimo', () => {
    expect(rollPokemonRank(() => 0, { minRank: 'rare' })).toBe('rare')
    expect(rollPokemonRank(() => 0.99, { minRank: 'rare' })).toBe('exotic')
    expect(rollPokemonRank(() => 0, { minRank: 'legendary' })).toBe('legendary')
  })
})

describe('rollPokemonBooster', () => {
  it('sorteia 5 cartas com a última garantida Rara ou melhor', () => {
    const roll = rollPokemonBooster(CATALOG, { rng: () => 0 })
    expect(roll.cards).toHaveLength(5)
    expect(roll.cards.slice(0, 4).every((c) => c.rank === 'common')).toBe(true)
    expect(roll.cards[4].rank).toBe('rare')
    expect(roll.pityTriggered).toBe(false)
    expect(roll.hasLegendaryOrBetter).toBe(false)
  })

  it('pity força Lendária ou melhor no último slot', () => {
    const roll = rollPokemonBooster(CATALOG, { rng: () => 0, pityCounter: POKEMON_PITY_BOOSTERS })
    expect(roll.pityTriggered).toBe(true)
    expect(roll.cards[4].rank).toBe('legendary')
    expect(roll.hasLegendaryOrBetter).toBe(true)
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

  it('debita 60, devolve Bits por rank da duplicata e salva snapshots com pack', async () => {
    seedBits(100)
    const collection = createEmptyPokemonCollection()
    collection.cards['sv03.5-001'] = {
      count: 1,
      setId: 'sv03.5',
      name: 'Carta sv03.5-001',
      rarity: 'Common',
      rank: 'common',
      localId: '001',
      firstObtainedAt: 1,
    }
    savePokemonCollection(USER_ID, collection)

    // comum (duplicada), incomum, épica, lendária, exótica no slot garantido
    const rng = sequenceRng([0.1, 0, 0.7, 0, 0.93, 0, 0.97, 0, 0.995, 0])
    const result = await openPokemonBooster({
      userId: USER_ID,
      playerName: 'Clean',
      pack: getPokemonPack('sv03.5'),
      catalogCards: CATALOG,
      rng,
      now: 1234,
    })

    expect(result.cards.map((r) => r.card.rank)).toEqual(['common', 'uncommon', 'epic', 'legendary', 'exotic'])
    expect(result.cards[0].isNew).toBe(false)
    expect(result.cards[0].refundBits).toBe(2)
    expect(result.cards.slice(1).every((r) => r.isNew && r.refundBits === 0)).toBe(true)
    expect(result.refundBits).toBe(2)
    expect(result.balanceAfter).toBe(42)
    expect(getPokemonBitsBalance(USER_ID)).toBe(42)

    const saved = loadPokemonCollection(USER_ID)
    expect(saved.version).toBe(2)
    expect(saved.boostersOpened).toBe(1)
    expect(saved.boostersByPack).toEqual({ 'sv03.5': 1 })
    expect(saved.pityCounter).toBe(0)
    expect(saved.cards['sv03.5-001'].count).toBe(2)
    expect(saved.cards['sv03.5-199']).toMatchObject({
      count: 1,
      setId: 'sv03.5',
      rarity: 'Special illustration rare',
      rank: 'exotic',
      firstObtainedAt: 1234,
    })
  })

  it('refund de duplicata segue o rank (Épica 20, Exótica 100)', async () => {
    seedBits(60)
    const collection = createEmptyPokemonCollection()
    for (const c of CATALOG) {
      collection.cards[c.id] = {
        count: 1,
        setId: c.setId,
        name: c.name,
        rarity: c.rarity,
        rank: c.rank,
        localId: c.localId,
        firstObtainedAt: 1,
      }
    }
    savePokemonCollection(USER_ID, collection)

    // épica duplicada nos 4 primeiros slots + exótica duplicada no garantido
    const rng = sequenceRng([0.93, 0, 0.93, 0, 0.93, 0, 0.93, 0, 0.995, 0])
    const result = await openPokemonBooster({
      userId: USER_ID,
      playerName: 'Clean',
      catalogCards: CATALOG,
      rng,
    })
    expect(result.cards.map((r) => r.refundBits)).toEqual([20, 20, 20, 20, 100])
    expect(result.refundBits).toBe(180)
    // Débito líquido negativo vira crédito, sem passar do saldo + reembolso.
    expect(result.balanceAfter).toBe(60 - 60 + 180)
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

  it('pity acumula sem Lendária e zera quando ela vem', async () => {
    seedBits(500)
    const collection = createEmptyPokemonCollection()
    collection.pityCounter = POKEMON_PITY_BOOSTERS
    savePokemonCollection(USER_ID, collection)

    const result = await openPokemonBooster({
      userId: USER_ID,
      playerName: 'Clean',
      pack: getPokemonPack('sv10'),
      catalogCards: CATALOG,
      rng: () => 0,
    })
    expect(result.pityTriggered).toBe(true)
    expect(result.cards[4].card.rank).toBe('legendary')
    expect(result.collection.pityCounter).toBe(0)
    expect(result.collection.boostersByPack).toEqual({ sv10: 1 })
  })
})

describe('migração e persistência da coleção', () => {
  it('migra o formato v1 (só 151, campo tier) sem perder nada', () => {
    const parsed = parsePokemonCollection({
      version: 1,
      setId: 'sv03.5',
      boostersOpened: 4,
      pityCounter: 4,
      cards: {
        'sv03.5-001': { count: 1, name: 'Bulbasaur', rarity: 'Common', tier: 'common', localId: '001', firstObtainedAt: 10 },
        'sv03.5-003': { count: 1, name: 'Venusaur ex', rarity: 'Double rare', tier: 'rare', localId: '003', firstObtainedAt: 11 },
        'sv03.5-166': { count: 2, name: 'Bulbasaur', rarity: 'Illustration rare', tier: 'ultra', localId: '166', firstObtainedAt: 12 },
        'sv03.5-199': { count: 1, name: 'Charizard ex', rarity: 'Special illustration rare', tier: 'secret', localId: '199', firstObtainedAt: 13 },
      },
    })
    expect(parsed.version).toBe(2)
    expect(parsed.boostersOpened).toBe(4)
    expect(parsed.boostersByPack).toEqual({ 'sv03.5': 4 })
    expect(parsed.pityCounter).toBe(4)
    expect(parsed.cards['sv03.5-001']).toMatchObject({ setId: 'sv03.5', rank: 'common', count: 1 })
    // Double rare era "rare" no v1 e vira Épica; Illustration rare era "ultra" e vira Lendária.
    expect(parsed.cards['sv03.5-003'].rank).toBe('epic')
    expect(parsed.cards['sv03.5-166']).toMatchObject({ rank: 'legendary', count: 2 })
    expect(parsed.cards['sv03.5-199'].rank).toBe('exotic')
    expect(countOwnedByPack(parsed)).toEqual({ 'sv03.5': 4 })
  })

  it('coleção v2 guarda cartas de vários packs', () => {
    const parsed = parsePokemonCollection({
      version: 2,
      boostersOpened: 7,
      boostersByPack: { 'sv03.5': 4, 'sv08.5': 2, sv10: 1, desconhecido: 9 },
      pityCounter: 3,
      cards: {
        'sv08.5-161': { count: 1, setId: 'sv08.5', name: 'Umbreon ex', rarity: 'Special illustration rare', localId: '161' },
        'sv10-231': { count: 1, name: "Team Rocket's Mewtwo ex", rarity: 'Special illustration rare', localId: '231' },
      },
    })
    expect(parsed.boostersByPack).toEqual({ 'sv03.5': 4, 'sv08.5': 2, sv10: 1 })
    expect(parsed.cards['sv08.5-161']).toMatchObject({ setId: 'sv08.5', rank: 'exotic' })
    // Sem setId salvo, deriva do prefixo do id da carta.
    expect(parsed.cards['sv10-231']).toMatchObject({ setId: 'sv10', rank: 'exotic' })
    expect(countOwnedByPack(parsed)).toEqual({ 'sv08.5': 1, sv10: 1 })
  })

  it('dado corrompido vira coleção vazia', () => {
    localStorage.setItem(`lira_pokemon_cards_v1:${USER_ID}`, '{não é json')
    expect(loadPokemonCollection(USER_ID)).toEqual(createEmptyPokemonCollection())
    expect(parsePokemonCollection(null)).toEqual(createEmptyPokemonCollection())
    expect(parsePokemonCollection({ version: 1, setId: 'outro', cards: {} })).toEqual(createEmptyPokemonCollection())
  })

  it('descarta cartas inválidas e mantém as válidas', () => {
    const parsed = parsePokemonCollection({
      version: 2,
      boostersOpened: 3,
      pityCounter: 2,
      cards: {
        'sv03.5-025': { count: 2, setId: 'sv03.5', name: 'Pikachu', rarity: 'Common', localId: '025' },
        'sv03.5-999': { count: 0, setId: 'sv03.5', name: 'Sem cópia', rarity: 'Rare' },
        lixo: 'não é carta',
      },
    })
    expect(parsed.boostersOpened).toBe(3)
    expect(parsed.pityCounter).toBe(2)
    expect(Object.keys(parsed.cards)).toEqual(['sv03.5-025'])
    expect(parsed.cards['sv03.5-025'].rank).toBe('common')
  })
})

describe('loadPokemonCatalog por pack', () => {
  function mockFetch(catalog: PokemonCard[], setName: string) {
    const briefs = catalog.map((c) => ({ id: c.id, localId: c.localId, name: c.name, image: c.image }))
    return vi.fn(async (url: string) => {
      const parsed = new URL(url)
      if (parsed.pathname.includes('/sets/')) {
        return { ok: true, status: 200, json: async () => ({ name: setName, cards: briefs }) }
      }
      const rarity = parsed.searchParams.get('rarity')?.replace('eq:', '')
      const list = catalog.filter((c) => c.rarity === rarity).map((c) => ({
        id: c.id,
        localId: c.localId,
        name: c.name,
        image: c.image,
      }))
      return { ok: true, status: 200, json: async () => list }
    }) as unknown as typeof fetch
  }

  it('busca set + raridades, mapeia ranks e usa cache na segunda vez', async () => {
    const fetchFn = mockFetch(CATALOG, '151')
    const catalog = await loadPokemonCatalog('sv03.5', { fetchFn, now: 1000 })
    expect(catalog.setName).toBe('151')
    // Ordenado por número: 001, 002, 003 (Épica), 025 (Rara), 166, 199.
    expect(catalog.cards.map((c) => c.rank)).toEqual(['common', 'uncommon', 'epic', 'rare', 'legendary', 'exotic'])
    expect(catalog.cards.every((c) => c.setId === 'sv03.5')).toBe(true)
    // 1 consulta do set + 9 raridades (inclui ACE SPEC Rare)
    expect(fetchFn).toHaveBeenCalledTimes(10)

    const again = await loadPokemonCatalog('sv03.5', { fetchFn, now: 2000 })
    expect(again.cards).toHaveLength(6)
    expect(fetchFn).toHaveBeenCalledTimes(10)
  })

  it('cache é por pack: outro set busca de novo', async () => {
    const prismatic = [card('sv08.5-161', 'exotic', 'Special illustration rare'), card('sv08.5-131', 'epic', 'ACE SPEC Rare')]
    await loadPokemonCatalog('sv03.5', { fetchFn: mockFetch(CATALOG, '151'), now: 1000 })
    const fetchFn = mockFetch(prismatic, 'Prismatic Evolutions')
    const catalog = await loadPokemonCatalog('sv08.5', { fetchFn, now: 1000 })
    expect(catalog.setName).toBe('Prismatic Evolutions')
    expect(catalog.cards.map((c) => c.rank)).toEqual(['epic', 'exotic'])
    expect(fetchFn).toHaveBeenCalledTimes(10)
  })

  it('sem rede, devolve o cache mesmo vencido', async () => {
    await loadPokemonCatalog('sv03.5', { fetchFn: mockFetch(CATALOG, '151'), now: 1000 })
    const failing = vi.fn(async () => {
      throw new Error('offline')
    }) as unknown as typeof fetch
    const catalog = await loadPokemonCatalog('sv03.5', { fetchFn: failing, now: 1000 + 30 * 24 * 60 * 60 * 1000 })
    expect(catalog.cards).toHaveLength(6)
  })

  it('pack desconhecido e formato inválido são rejeitados', async () => {
    await expect(loadPokemonCatalog('base1')).rejects.toThrow(/Pack desconhecido/)
    expect(parsePokemonCatalog(null, 'sv03.5')).toBeNull()
    expect(parsePokemonCatalog({ setId: 'sv03.5', cards: [] }, 'sv03.5')).toBeNull()
    expect(parsePokemonCatalog({ setId: 'sv10', cards: CATALOG }, 'sv03.5')).toBeNull()
  })
})
