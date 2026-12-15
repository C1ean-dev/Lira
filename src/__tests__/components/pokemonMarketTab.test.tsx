// @vitest-environment jsdom
import React from 'react'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const account = vi.hoisted(() => ({
  email: null as string | null,
  status: 'signed-out' as string,
  ownerId: null as string | null,
}))

vi.mock('../../services/accountSync', () => ({
  accountSyncAvailable: true,
  getAccountOwnerId: () => account.ownerId,
  useAccountSync: (selector: (state: { email: string | null; status: string }) => unknown) =>
    selector({ email: account.email, status: account.status }),
  getAccountClient: () => {
    throw new Error('sem cliente real no teste')
  },
  flushAccountSync: vi.fn(async () => true),
  pauseAccountSync: vi.fn(() => () => {}),
  pullAccountItems: vi.fn(async () => true),
}))

import { PokemonMarketTab } from '../../components/pokemon/PokemonMarketTab'
import {
  getDigibotProfileState,
  getOrCreateTamer,
  resetDigibotProfileState,
  saveDigibotProfileState,
} from '../../services/bots/digimonStore'
import {
  POKEMON_PACKS,
  POKEMON_RANK_ORDER,
  type PokemonCard,
  type PokemonCatalog,
} from '../../services/pokemon/pokemonCatalog'
import {
  createEmptyPokemonCollection,
  getPokemonBitsBalance,
  loadPokemonCollection,
  savePokemonCollection,
  type PokemonCollection,
} from '../../services/pokemon/pokemonCollection'
import type {
  PokemonMarketApi,
  PokemonMarketListing,
} from '../../services/pokemon/pokemonMarket'

const USER_ID = 'u-market-ui'

function makeCatalogs(): Record<string, PokemonCatalog> {
  const catalogs: Record<string, PokemonCatalog> = {}
  for (const pack of POKEMON_PACKS) {
    const cards: PokemonCard[] = []
    for (const rank of POKEMON_RANK_ORDER) {
      for (let i = 0; i < 8; i += 1) {
        const localId = `${rank}-${i}`
        cards.push({
          id: `${pack.setId}-${localId}`,
          setId: pack.setId,
          localId,
          name: `${pack.name} ${rank} ${i}`,
          rarity: 'Rare',
          rank,
          image: `https://assets.tcgdex.net/en/sv/${pack.setId}/${localId}`,
        })
      }
    }
    catalogs[pack.setId] = { setId: pack.setId, setName: pack.name, fetchedAt: Date.now(), cards }
  }
  return catalogs
}

function seed(bits: number): PokemonCollection {
  const state = getDigibotProfileState(USER_ID)
  const tamer = getOrCreateTamer(state, USER_ID, 'Clean')
  tamer.bits = bits
  saveDigibotProfileState(USER_ID, state)

  const collection = createEmptyPokemonCollection()
  collection.cards['sv03.5-common-0'] = {
    count: 3,
    setId: 'sv03.5',
    name: '151 common 0',
    rarity: 'Common',
    rank: 'common',
    localId: 'common-0',
    image: 'https://assets.tcgdex.net/en/sv/sv03.5/common-0',
    firstObtainedAt: 1,
  }
  collection.cards['sv03.5-exotic-0'] = {
    count: 1,
    setId: 'sv03.5',
    name: '151 exotic 0',
    rarity: 'Special illustration rare',
    rank: 'exotic',
    localId: 'exotic-0',
    image: 'https://assets.tcgdex.net/en/sv/sv03.5/exotic-0',
    firstObtainedAt: 1,
  }
  savePokemonCollection(USER_ID, collection)
  return collection
}

function listing(overrides: Partial<PokemonMarketListing>): PokemonMarketListing {
  return {
    id: 'listing-1',
    sellerId: 'outro-usuario',
    sellerName: 'Ana',
    cardId: 'sv08.5-161',
    setId: 'sv08.5',
    cardName: 'Umbreon ex',
    rarity: 'Special illustration rare',
    rank: 'exotic',
    localId: '161',
    image: 'https://assets.tcgdex.net/en/sv/sv08.5/161',
    price: 450,
    status: 'active',
    createdAt: new Date().toISOString(),
    expiresAt: new Date(Date.now() + 6 * 24 * 3600_000).toISOString(),
    ...overrides,
  }
}

function renderTab(collection: PokemonCollection, marketApi?: PokemonMarketApi, balance = 1000) {
  return render(
    <PokemonMarketTab
      userId={USER_ID}
      playerName="Clean"
      balance={balance}
      collection={collection}
      catalogs={makeCatalogs()}
      catalogsLoading={false}
      catalogsFailed={false}
      onEnsureCatalogs={() => {}}
      onCollectionChange={() => {}}
      marketApi={marketApi}
    />,
  )
}

beforeEach(() => {
  localStorage.clear()
  resetDigibotProfileState(USER_ID)
  account.email = null
  account.status = 'signed-out'
  account.ownerId = null
})

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

describe('aba Mercado', () => {
  it('sem login: vitrine do dia funciona e anúncios pedem conta', async () => {
    const collection = seed(1000)
    renderTab(collection)

    expect(screen.getByRole('heading', { name: 'Vitrine do dia' })).toBeTruthy()
    const showcase = screen.getByRole('list', { name: 'Cartas da vitrine do dia' })
    expect(showcase.querySelectorAll('li')).toHaveLength(6)
    // Carta possuída não entra na vitrine.
    expect(showcase.textContent).not.toContain('151 common 0')
    expect(screen.getByText(/Entre na sua conta para comprar e vender/)).toBeTruthy()

    const buyButtons = screen.getAllByRole('button', { name: /Comprar .* da vitrine por \d+ Bits/ })
    expect(buyButtons.length).toBeGreaterThan(0)
    fireEvent.click(buyButtons[0])
    await waitFor(() => expect(screen.getByText('ESGOTADA')).toBeTruthy())
    expect(getPokemonBitsBalance(USER_ID)).toBeLessThan(1000)
    expect(Object.keys(loadPokemonCollection(USER_ID).cards).length).toBe(3)
  })

  it('logado: lista anúncios, compra com confirmação, vende duplicata e cancela o próprio', async () => {
    account.email = 'clean@example.com'
    account.status = 'synced'
    account.ownerId = 'meu-owner'
    const collection = seed(1000)

    const other = listing({})
    const mine = listing({
      id: 'listing-mine',
      sellerId: 'meu-owner',
      sellerName: 'Clean',
      cardId: 'sv03.5-199',
      setId: 'sv03.5',
      cardName: 'Charizard ex',
      price: 700,
    })
    const api: PokemonMarketApi = {
      listListings: vi.fn(async () => [other, mine]),
      publish: vi.fn(async () => listing({ id: 'listing-new', sellerId: 'meu-owner' })),
      cancel: vi.fn(async () => ({ ...mine, status: 'cancelled' as const })),
      buy: vi.fn(async () => ({ ...other, status: 'sold' as const })),
      claimExpired: vi.fn(async () => 0),
    }
    renderTab(collection, api)

    // Claim de expirados ao abrir + anúncios carregados.
    await waitFor(() => expect(screen.getByText('Umbreon ex')).toBeTruthy())
    expect(api.claimExpired).toHaveBeenCalledTimes(1)
    expect(screen.getByText(/por Ana/)).toBeTruthy()
    expect(screen.getByRole('heading', { name: /Meus anúncios \(1\)/ })).toBeTruthy()
    expect(screen.getByText('Charizard ex')).toBeTruthy()

    // Comprar pede confirmação mostrando saldo depois.
    fireEvent.click(
      screen.getByRole('button', { name: 'Comprar Umbreon ex de Ana por 450 Bits' }),
    )
    expect(screen.getByText(/Seu saldo: 1000 → 550 Bits/)).toBeTruthy()
    fireEvent.click(
      screen.getByRole('button', { name: 'Confirmar compra de Umbreon ex por 450 Bits' }),
    )
    await waitFor(() => expect(api.buy).toHaveBeenCalledWith('listing-1'))
    await waitFor(() =>
      expect(screen.getByText(/Umbreon ex comprada por 450 Bits de Ana/)).toBeTruthy(),
    )

    // Vender: duplicata selecionada sugere preço do rank e publica.
    fireEvent.click(
      screen.getByRole('button', { name: /Vender 151 common 0, rank Comum, 3 na coleção/ }),
    )
    const priceInput = screen.getByLabelText('Preço de venda de 151 common 0 em Bits') as HTMLInputElement
    expect(priceInput.value).toBe('25')
    fireEvent.change(priceInput, { target: { value: '40' } })
    fireEvent.click(screen.getByRole('button', { name: 'Publicar anúncio de 151 common 0 por 40 Bits' }))
    await waitFor(() =>
      expect(api.publish).toHaveBeenCalledWith('sv03.5-common-0', 40, 'Clean'),
    )

    // Cancelar o próprio anúncio.
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar anúncio de Charizard ex' }))
    await waitFor(() => expect(api.cancel).toHaveBeenCalledWith('listing-mine'))
  })

  it('anúncios têm rolamento infinito de 15 em 15 e busca reseta', async () => {
    account.email = 'clean@example.com'
    account.status = 'synced'
    account.ownerId = 'meu-owner'
    const collection = seed(1000)
    const many = Array.from({ length: 40 }, (_, index) => {
      const n = String(index + 1).padStart(2, '0')
      return listing({
        id: `listing-${n}`,
        cardId: `sv03.5-${n}`,
        setId: 'sv03.5',
        cardName: `Carta ${n}`,
        localId: n,
        rank: 'common',
        rarity: 'Common',
        price: 25,
        createdAt: new Date(Date.now() - index * 60_000).toISOString(),
      })
    })
    const api: PokemonMarketApi = {
      listListings: vi.fn(async () => many),
      publish: vi.fn(),
      cancel: vi.fn(),
      buy: vi.fn(),
      claimExpired: vi.fn(async () => 0),
    }
    renderTab(collection, api)

    const grid = await screen.findByRole('list', { name: 'Anúncios ativos' })
    await waitFor(() => expect(grid.querySelectorAll(':scope > li')).toHaveLength(15))
    expect(screen.getAllByText(/Mostrando 15 de 40 anúncios · role para carregar mais/)).toHaveLength(2)
    expect(screen.queryByRole('button', { name: /Página anterior|Próxima página/ })).toBeNull()

    // Botão de fallback revela o próximo lote de 15.
    fireEvent.click(screen.getByRole('button', { name: /Mostrar mais anúncios do mercado/ }))
    expect(grid.querySelectorAll(':scope > li')).toHaveLength(30)

    // Buscar reseta para o primeiro lote do recorte (Carta 10–19).
    fireEvent.change(screen.getByPlaceholderText('Buscar carta…'), { target: { value: 'Carta 1' } })
    expect(grid.querySelectorAll(':scope > li')).toHaveLength(10)
    expect(screen.getAllByText(/Mostrando 10 de 10 anúncios/)).toHaveLength(2)
  })

  it('mercado indisponível (migration não aplicada) não quebra a vitrine', async () => {
    account.email = 'clean@example.com'
    account.status = 'synced'
    account.ownerId = 'meu-owner'
    const collection = seed(1000)
    const api: PokemonMarketApi = {
      listListings: vi.fn(async () => {
        throw new Error('indisponível')
      }),
      publish: vi.fn(),
      cancel: vi.fn(),
      buy: vi.fn(),
      claimExpired: vi.fn(async () => {
        throw new Error('indisponível')
      }),
    }
    // Erros crus viram mensagem clara via toPokemonMarketError no serviço;
    // aqui o mock lança Error simples, a UI mostra a mensagem traduzida.
    renderTab(collection, api)
    await waitFor(() =>
      expect(screen.getByRole('list', { name: 'Cartas da vitrine do dia' })).toBeTruthy(),
    )
    await waitFor(() => expect(screen.getAllByRole('alert').length).toBeGreaterThan(0))
  })
})
