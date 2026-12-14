// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('../../services/friendsPresenceService', () => ({
  FriendsPresenceService: {
    getInstance: () => ({ connectFriendsNetwork: vi.fn() }),
  },
}))

import {
  getDigibotProfileState,
  getOrCreateTamer,
  resetDigibotProfileState,
  saveDigibotProfileState,
} from '../../services/bots/digimonStore'
import {
  POKEMON_RANK_ORDER,
  type PokemonCard,
  type PokemonCardRank,
} from '../../services/pokemon/pokemonCatalog'
import {
  PokemonInsufficientBitsError,
  createEmptyPokemonCollection,
  getPokemonBitsBalance,
  loadPokemonCollection,
  readAccountPokemon,
  restoreAccountPokemon,
  savePokemonCollection,
  type PokemonCollection,
} from '../../services/pokemon/pokemonCollection'
import {
  POKEMON_MARKET_PRICES,
  PokemonDailyShowcaseError,
  PokemonMarketError,
  buyDailyShowcaseCard,
  buyPokemonMarketListing,
  cancelPokemonMarketListing,
  claimExpiredPokemonMarketListings,
  filterPokemonMarketListings,
  getDailyShowcase,
  parsePokemonMarketListing,
  pokemonLocalDateKey,
  publishPokemonMarketListing,
  selectDailyShowcaseCards,
  toPokemonMarketError,
  type PokemonMarketApi,
  type PokemonMarketListing,
  type PokemonMarketSyncDeps,
} from '../../services/pokemon/pokemonMarket'
import {
  configureAccountSyncForTests,
  flushAccountSync,
  pauseAccountSync,
  pullAccountItems,
  syncAccountNow,
  useAccountSync,
} from '../../services/accountSync'
import { localAccountData } from '../../services/accountSync/localData'
import type { AccountItem, AccountRepository } from '../../services/accountSync/reconcile'
import { useGameStore } from '../../store/useGameStore'

const USER_ID = 'u-market-test'
const OWNER_ID = '11111111-1111-4111-8111-111111111111'

function card(id: string, rank: PokemonCardRank, name = `Carta ${id}`): PokemonCard {
  const setId = id.split('-')[0]
  return {
    id,
    setId,
    localId: id.split('-').pop() ?? id,
    name,
    rarity: 'Rare',
    rank,
    image: `https://assets.tcgdex.net/en/sv/${setId}/${id.split('-').pop()}`,
  }
}

/** Catálogo sintético com cartas de sobra em todos os ranks. */
function bigCatalog(perRank = 20): PokemonCard[] {
  const cards: PokemonCard[] = []
  for (const rank of POKEMON_RANK_ORDER) {
    for (let i = 0; i < perRank; i += 1) {
      cards.push(card(`sv03.5-${rank}-${i}`, rank))
    }
  }
  return cards
}

function seedBits(bits: number) {
  const state = getDigibotProfileState(USER_ID)
  const tamer = getOrCreateTamer(state, USER_ID, 'Clean')
  tamer.bits = bits
  saveDigibotProfileState(USER_ID, state)
}

function seedCollection(cards: PokemonCard[], count = 1): PokemonCollection {
  const collection = createEmptyPokemonCollection()
  for (const c of cards) {
    collection.cards[c.id] = {
      count,
      setId: c.setId,
      name: c.name,
      rarity: c.rarity,
      rank: c.rank,
      localId: c.localId,
      image: c.image,
      firstObtainedAt: 1000,
    }
  }
  savePokemonCollection(USER_ID, collection)
  return collection
}

beforeEach(() => {
  localStorage.clear()
  resetDigibotProfileState(USER_ID)
  configureAccountSyncForTests({ reset: true })
  useGameStore.setState((state) => ({
    localPlayer: { ...state.localPlayer, id: USER_ID, gameId: USER_ID, name: 'Clean' },
  }))
})

afterEach(() => {
  configureAccountSyncForTests({ reset: true })
})

describe('vitrine do dia', () => {
  it('é determinística por dia+usuário e só traz cartas não possuídas', () => {
    const catalog = bigCatalog()
    const owned = new Set(catalog.slice(0, 30).map((c) => c.id))
    const a = selectDailyShowcaseCards(catalog, owned, '2026-12-14:u1')
    const b = selectDailyShowcaseCards(catalog, owned, '2026-12-14:u1')
    const otherDay = selectDailyShowcaseCards(catalog, owned, '2026-12-15:u1')
    const otherUser = selectDailyShowcaseCards(catalog, owned, '2026-12-14:u2')
    expect(a.map((c) => c.id)).toEqual(b.map((c) => c.id))
    expect(a).toHaveLength(6)
    expect(a.every((c) => !owned.has(c.id))).toBe(true)
    expect(new Set(a.map((c) => c.id)).size).toBe(6)
    expect(otherDay.map((c) => c.id)).not.toEqual(a.map((c) => c.id))
    expect(otherUser.map((c) => c.id)).not.toEqual(a.map((c) => c.id))
  })

  it('compõe 2 Comum/Incomum, 2 Rara/Épica, 1 Lendária e 1 coringa', () => {
    const catalog = bigCatalog()
    for (let day = 1; day <= 28; day += 1) {
      const cards = selectDailyShowcaseCards(catalog, new Set(), `2026-12-${day}:u1`)
      const ranks = cards.map((c) => c.rank)
      const low = ranks.filter((r) => r === 'common' || r === 'uncommon').length
      const mid = ranks.filter((r) => r === 'rare' || r === 'epic').length
      const legendary = ranks.filter((r) => r === 'legendary').length
      expect(low).toBeGreaterThanOrEqual(2)
      expect(mid).toBeGreaterThanOrEqual(2)
      expect(legendary).toBeGreaterThanOrEqual(1)
      expect(cards).toHaveLength(6)
    }
  })

  it('preços por rank são 25/40/75/150/300/600', () => {
    expect(POKEMON_MARKET_PRICES).toEqual({
      common: 25,
      uncommon: 40,
      rare: 75,
      epic: 150,
      legendary: 300,
      exotic: 600,
    })
  })

  it('coleção completa gera vitrine vazia; quase completa mostra o que houver', () => {
    const catalog = bigCatalog(2)
    const all = new Set(catalog.map((c) => c.id))
    expect(selectDailyShowcaseCards(catalog, all, '2026-12-14:u1')).toEqual([])
    const almostAll = new Set([...all].slice(3))
    expect(selectDailyShowcaseCards(catalog, almostAll, '2026-12-14:u1')).toHaveLength(3)
  })

  it('seleção do dia fica salva: comprar não troca as outras e o dia seguinte renova', async () => {
    const catalog = bigCatalog()
    seedBits(1000)
    const collection = seedCollection([])
    const day1 = new Date(2026, 11, 14, 10, 0, 0)
    const showcase = getDailyShowcase({ userId: USER_ID, allCards: catalog, collection, now: day1 })
    expect(showcase.date).toBe('2026-12-14')
    expect(showcase.cards).toHaveLength(6)

    const target = showcase.cards[0]
    const result = await buyDailyShowcaseCard({
      userId: USER_ID,
      playerName: 'Clean',
      card: target,
      now: day1,
    })
    expect(result.priceBits).toBe(POKEMON_MARKET_PRICES[target.rank])
    expect(result.balanceAfter).toBe(1000 - result.priceBits)
    expect(loadPokemonCollection(USER_ID).cards[target.id]?.count).toBe(1)

    // Reabrir no mesmo dia: mesmas cartas, comprada marcada.
    const reopened = getDailyShowcase({
      userId: USER_ID,
      allCards: catalog,
      collection: loadPokemonCollection(USER_ID),
      now: new Date(2026, 11, 14, 23, 59, 0),
    })
    expect(reopened.cards.map((c) => c.id)).toEqual(showcase.cards.map((c) => c.id))
    expect(reopened.boughtCardIds).toEqual([target.id])

    // Comprar de novo no mesmo dia é bloqueado sem débito.
    await expect(
      buyDailyShowcaseCard({ userId: USER_ID, playerName: 'Clean', card: target, now: day1 }),
    ).rejects.toMatchObject({ code: 'already-bought' })
    expect(getPokemonBitsBalance(USER_ID)).toBe(result.balanceAfter)

    // Dia seguinte: vitrine nova, sem a carta já possuída.
    const day2 = getDailyShowcase({
      userId: USER_ID,
      allCards: catalog,
      collection: loadPokemonCollection(USER_ID),
      now: new Date(2026, 11, 15, 0, 1, 0),
    })
    expect(day2.date).toBe('2026-12-15')
    expect(day2.boughtCardIds).toEqual([])
    expect(day2.cards.map((c) => c.id)).not.toContain(target.id)
  })

  it('sem saldo não debita nem entrega a carta; fora da vitrine também não', async () => {
    const catalog = bigCatalog()
    seedBits(10)
    const collection = seedCollection([])
    const now = new Date(2026, 11, 14, 10, 0, 0)
    const showcase = getDailyShowcase({ userId: USER_ID, allCards: catalog, collection, now })
    const target = showcase.cards[0]
    await expect(
      buyDailyShowcaseCard({ userId: USER_ID, playerName: 'Clean', card: target, now }),
    ).rejects.toBeInstanceOf(PokemonInsufficientBitsError)
    expect(getPokemonBitsBalance(USER_ID)).toBe(10)
    expect(loadPokemonCollection(USER_ID).cards[target.id]).toBeUndefined()

    const outside = catalog.find((c) => !showcase.cards.some((s) => s.id === c.id))!
    await expect(
      buyDailyShowcaseCard({ userId: USER_ID, playerName: 'Clean', card: outside, now }),
    ).rejects.toBeInstanceOf(PokemonDailyShowcaseError)
    expect(pokemonLocalDateKey(now)).toBe('2026-12-14')
  })
})

describe('coleção como item de conta pokemon', () => {
  it('localAccountData suporta, lista, lê e restaura o item pokemon', async () => {
    expect(localAccountData.supports('pokemon')).toBe(true)
    expect(localAccountData.keys()).toContain('pokemon')

    // Aparelho que nunca teve coleção não cria item vazio na conta.
    await expect(localAccountData.read('pokemon')).resolves.toBeNull()
    expect(readAccountPokemon(USER_ID)).toBeNull()

    const mew = card('sv03.5-205', 'exotic', 'Mew')
    seedCollection([mew], 2)
    const payload = await localAccountData.read('pokemon')
    expect(payload).toMatchObject({ version: 2, cards: { 'sv03.5-205': { count: 2 } } })

    // Restore sobrescreve o local (ex.: escrow tirou a carta no servidor).
    const afterEscrow = createEmptyPokemonCollection()
    afterEscrow.boostersOpened = 3
    await expect(localAccountData.restore('pokemon', afterEscrow, () => true)).resolves.toBe(true)
    expect(loadPokemonCollection(USER_ID).cards).toEqual({})
    // Coleção vazia de quem já jogou continua sincronizando como objeto.
    expect(readAccountPokemon(USER_ID)).toMatchObject({ version: 2, cards: {} })

    expect(restoreAccountPokemon(null, USER_ID)).toBe(true)
    expect(loadPokemonCollection(USER_ID).cards).toEqual({})
    expect(() => restoreAccountPokemon('lixo', USER_ID)).toThrow()
  })
})

function listingRow(overrides: Record<string, unknown> = {}) {
  return {
    id: 'listing-1',
    seller_id: 'seller-1',
    seller_name: 'Ana',
    card_id: 'sv03.5-205',
    set_id: 'sv03.5',
    card_name: 'Mew',
    rarity: 'Special illustration rare',
    rank: 'exotic',
    local_id: '205',
    image: 'https://assets.tcgdex.net/en/sv/sv03.5/205',
    price: 500,
    status: 'active',
    buyer_id: null,
    created_at: '2026-12-14T20:00:00.000Z',
    expires_at: '2026-12-21T20:00:00.000Z',
    sold_at: null,
    first_obtained_at: 1000,
    ...overrides,
  }
}

describe('anúncios: parse, filtro e erros', () => {
  it('parseia linha válida e rejeita lixo', () => {
    expect(parsePokemonMarketListing(listingRow())).toMatchObject({
      id: 'listing-1',
      sellerName: 'Ana',
      rank: 'exotic',
      price: 500,
      status: 'active',
    })
    expect(parsePokemonMarketListing(null)).toBeNull()
    expect(parsePokemonMarketListing(listingRow({ rank: 'mitica' }))).toBeNull()
    expect(parsePokemonMarketListing(listingRow({ set_id: 'sv99' }))).toBeNull()
    expect(parsePokemonMarketListing(listingRow({ price: 0 }))).toBeNull()
    expect(parsePokemonMarketListing(listingRow({ image: 'http://inseguro' }))?.image).toBeUndefined()
  })

  it('filtra por busca/pack/rank e ordena por preço', () => {
    const listings = [
      parsePokemonMarketListing(listingRow({ id: 'a', card_name: 'Mew', price: 500 }))!,
      parsePokemonMarketListing(
        listingRow({ id: 'b', card_name: 'Pikachu', card_id: 'sv03.5-062', rank: 'common', price: 30 }),
      )!,
      parsePokemonMarketListing(
        listingRow({
          id: 'c',
          card_name: 'Eevee',
          card_id: 'sv08.5-074',
          set_id: 'sv08.5',
          rank: 'rare',
          price: 80,
        }),
      )!,
    ]
    expect(filterPokemonMarketListings(listings, { query: 'mew' }).map((l) => l.id)).toEqual(['a'])
    expect(filterPokemonMarketListings(listings, { packId: 'sv08.5' }).map((l) => l.id)).toEqual(['c'])
    expect(filterPokemonMarketListings(listings, { rank: 'common' }).map((l) => l.id)).toEqual(['b'])
    expect(
      filterPokemonMarketListings(listings, { sort: 'price-asc' }).map((l) => l.id),
    ).toEqual(['b', 'c', 'a'])
    expect(
      filterPokemonMarketListings(listings, { sort: 'price-desc' }).map((l) => l.id),
    ).toEqual(['a', 'c', 'b'])
  })

  it('traduz erros da RPC e migration ausente para mensagens claras', () => {
    expect(toPokemonMarketError({ message: 'market_insufficient_bits', code: 'P0001' }).code).toBe(
      'insufficient-bits',
    )
    expect(toPokemonMarketError({ message: 'market_listing_unavailable' }).code).toBe(
      'listing-unavailable',
    )
    expect(
      toPokemonMarketError({ message: "Could not find the table 'public.lira_market_listings'", code: 'PGRST205' })
        .code,
    ).toBe('unavailable')
    expect(toPokemonMarketError(new Error('Failed to fetch')).code).toBe('unavailable')
    expect(toPokemonMarketError(new Error('???')).code).toBe('unknown')
  })
})

describe('operações do mercado com RPC mockada', () => {
  function fakeApi(overrides: Partial<PokemonMarketApi> = {}): PokemonMarketApi {
    const listing = parsePokemonMarketListing(listingRow())!
    return {
      listListings: vi.fn(async () => [listing]),
      publish: vi.fn(async () => listing),
      cancel: vi.fn(async () => ({ ...listing, status: 'cancelled' as const })),
      buy: vi.fn(async () => ({ ...listing, status: 'sold' as const })),
      claimExpired: vi.fn(async () => 2),
      ...overrides,
    }
  }

  function fakeDeps(overrides: Partial<PokemonMarketSyncDeps> = {}) {
    const calls: string[] = []
    const deps: PokemonMarketSyncDeps = {
      flush: vi.fn(async () => {
        calls.push('flush')
        return true
      }),
      pause: vi.fn(() => {
        calls.push('pause')
        return () => calls.push('resume')
      }),
      pull: vi.fn(async (keys: string[]) => {
        calls.push(`pull:${keys.join('+')}`)
        return true
      }),
      ...overrides,
    }
    return { deps, calls }
  }

  it('publish/buy/cancel fazem flush → pause → RPC → pull → resume', async () => {
    const api = fakeApi()
    const { deps, calls } = fakeDeps()
    await publishPokemonMarketListing(api, { cardId: 'sv03.5-205', price: 500, sellerName: 'Clean' }, deps)
    expect(calls).toEqual(['flush', 'pause', 'pull:pokemon', 'resume'])

    calls.length = 0
    await buyPokemonMarketListing(api, 'listing-1', deps)
    expect(calls).toEqual(['flush', 'pause', 'pull:digimon+pokemon', 'resume'])

    calls.length = 0
    await cancelPokemonMarketListing(api, 'listing-1', deps)
    expect(calls).toEqual(['flush', 'pause', 'pull:pokemon', 'resume'])
  })

  it('flush falhando aborta antes da RPC (sem débito/carta mexidos)', async () => {
    const api = fakeApi()
    const { deps } = fakeDeps({ flush: vi.fn(async () => false) })
    await expect(buyPokemonMarketListing(api, 'listing-1', deps)).rejects.toMatchObject({
      code: 'sync-failed',
    })
    expect(api.buy).not.toHaveBeenCalled()
  })

  it('preço inválido nem chama a RPC; erro da RPC propaga e resume acontece', async () => {
    const api = fakeApi()
    const { deps, calls } = fakeDeps()
    await expect(
      publishPokemonMarketListing(api, { cardId: 'x', price: 0, sellerName: 'Clean' }, deps),
    ).rejects.toMatchObject({ code: 'invalid-price' })
    expect(api.publish).not.toHaveBeenCalled()

    const failing = fakeApi({
      buy: vi.fn(async () => {
        throw new PokemonMarketError('insufficient-bits')
      }),
    })
    await expect(buyPokemonMarketListing(failing, 'listing-1', deps)).rejects.toMatchObject({
      code: 'insufficient-bits',
    })
    expect(calls).toContain('resume')
  })

  it('pull falhando depois da RPC não desfaz a operação, só marca refreshed=false', async () => {
    const api = fakeApi()
    const { deps } = fakeDeps({ pull: vi.fn(async () => false) })
    const result = await buyPokemonMarketListing(api, 'listing-1', deps)
    expect(result.listing.status).toBe('sold')
    expect(result.refreshed).toBe(false)
  })

  it('claimExpired só faz pull quando devolveu alguma carta', async () => {
    const { deps, calls } = fakeDeps()
    await expect(claimExpiredPokemonMarketListings(fakeApi(), deps)).resolves.toEqual({
      claimed: 2,
      refreshed: true,
    })
    expect(calls).toContain('pull:pokemon')

    const none = fakeDeps()
    await claimExpiredPokemonMarketListings(
      fakeApi({ claimExpired: vi.fn(async () => 0) }),
      none.deps,
    )
    expect(none.calls).not.toContain('pull:pokemon')
  })
})

describe('flush/pull/pause da conta (repositório fake)', () => {
  function makeRepository() {
    const entries = new Map<string, { payload: AccountItem; revision: string }>()
    const repository: AccountRepository = {
      async list() {
        return new Map([...entries].map(([key, item]) => [key, item.revision]))
      },
      async read(key, revision) {
        const entry = entries.get(key)
        return entry?.revision === revision ? structuredClone(entry) : null
      },
      async write(key, revision, payload) {
        if ((entries.get(key)?.revision ?? null) !== revision) return null
        const savedRevision = crypto.randomUUID()
        entries.set(key, { revision: savedRevision, payload: structuredClone(payload) })
        return savedRevision
      },
    }
    return { repository, entries }
  }

  it('flush sobe digimon+pokemon, pull traz o estado do servidor e o sync seguinte não sobrescreve', async () => {
    const { repository, entries } = makeRepository()
    seedBits(500)
    seedCollection([card('sv03.5-205', 'exotic', 'Mew')], 1)
    configureAccountSyncForTests({
      repositoryFactory: () => repository,
      owner: OWNER_ID,
      email: 'clean@example.com',
    })

    await expect(flushAccountSync()).resolves.toBe(true)
    expect(useAccountSync.getState().status).toBe('synced')
    expect(entries.get('pokemon')?.payload).toMatchObject({
      cards: { 'sv03.5-205': { count: 1 } },
    })
    expect(entries.get('digimon')?.payload).toMatchObject({ tamer: { bits: 500 } })

    // Servidor muda via RPC simulada: carta vendida (escrow→comprador)
    // e Bits creditados, com revisões novas.
    const serverPokemon = structuredClone(entries.get('pokemon')!.payload) as PokemonCollection
    delete serverPokemon.cards['sv03.5-205']
    await repository.write('pokemon', entries.get('pokemon')!.revision, serverPokemon)
    const serverDigimon = structuredClone(entries.get('digimon')!.payload) as {
      tamer: { bits: number }
    }
    serverDigimon.tamer.bits = 900
    await repository.write('digimon', entries.get('digimon')!.revision, serverDigimon)

    // Mudança local durante a operação (tick de Bits) não pode
    // sobrescrever o servidor: pull restaura por cima e o checkpoint
    // atualizado faz o sync seguinte ser no-op.
    seedBits(501)
    const resume = pauseAccountSync()
    await syncAccountNow() // pausado: não roda
    expect(entries.get('digimon')?.payload).toMatchObject({ tamer: { bits: 900 } })
    await expect(pullAccountItems(['digimon', 'pokemon'])).resolves.toBe(true)
    resume()

    expect(getPokemonBitsBalance(USER_ID)).toBe(900)
    expect(loadPokemonCollection(USER_ID).cards['sv03.5-205']).toBeUndefined()

    await expect(flushAccountSync()).resolves.toBe(true)
    expect(entries.get('digimon')?.payload).toMatchObject({ tamer: { bits: 900 } })
    expect(entries.get('pokemon')?.payload).toMatchObject({ cards: {} })
  })

  it('flush sem login retorna false', async () => {
    await expect(flushAccountSync()).resolves.toBe(false)
  })
})
