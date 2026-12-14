// @vitest-environment jsdom
import React from 'react'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { PokemonCardsModal } from '../../components/pokemon/PokemonCardsModal'
import { useGameStore } from '../../store/useGameStore'
import {
  getDigibotProfileState,
  getOrCreateTamer,
  resetDigibotProfileState,
  saveDigibotProfileState,
} from '../../services/bots/digimonStore'
import {
  createEmptyPokemonCollection,
  savePokemonCollection,
} from '../../services/pokemon/pokemonCollection'

const USER_ID = 'u-pokemon-ui'
const initialGame = useGameStore.getState()

const FIXTURE = [
  { id: 'sv03.5-001', localId: '001', name: 'Bulbasaur', rarity: 'Common' },
  { id: 'sv03.5-025', localId: '025', name: 'Pikachu', rarity: 'Common' },
  { id: 'sv03.5-003', localId: '003', name: 'Venusaur ex', rarity: 'Double rare' },
  { id: 'sv03.5-166', localId: '166', name: 'Bulbasaur', rarity: 'Illustration rare' },
  { id: 'sv03.5-199', localId: '199', name: 'Charizard ex', rarity: 'Special illustration rare' },
  { id: 'sv03.5-002', localId: '002', name: 'Ivysaur', rarity: 'Uncommon' },
].map((c) => ({ ...c, image: `https://assets.tcgdex.net/en/sv/sv03.5/${c.localId}` }))

function mockCatalogFetch() {
  vi.stubGlobal('fetch', vi.fn(async (url: string) => {
    const parsed = new URL(url)
    if (parsed.pathname.endsWith('/sets/sv03.5')) {
      return {
        ok: true,
        status: 200,
        json: async () => ({
          name: '151',
          cards: FIXTURE.map(({ rarity: _rarity, ...brief }) => brief),
        }),
      }
    }
    const rarity = parsed.searchParams.get('rarity')?.replace('eq:', '')
    return {
      ok: true,
      status: 200,
      json: async () =>
        FIXTURE.filter((c) => c.rarity === rarity).map(({ rarity: _rarity, ...brief }) => brief),
    }
  }))
}

function seed(bits: number) {
  const state = getDigibotProfileState(USER_ID)
  const tamer = getOrCreateTamer(state, USER_ID, 'Clean')
  tamer.bits = bits
  saveDigibotProfileState(USER_ID, state)

  const collection = createEmptyPokemonCollection()
  collection.cards['sv03.5-001'] = {
    count: 1,
    name: 'Bulbasaur',
    rarity: 'Common',
    tier: 'common',
    localId: '001',
    image: 'https://assets.tcgdex.net/en/sv/sv03.5/001',
    firstObtainedAt: 1,
  }
  savePokemonCollection(USER_ID, collection)
}

beforeAll(() => {
  if (typeof globalThis.ResizeObserver === 'undefined') {
    globalThis.ResizeObserver = class ResizeObserver {
      observe() {}
      unobserve() {}
      disconnect() {}
    }
  }
})

describe('PokemonCardsModal', () => {
  beforeEach(() => {
    localStorage.clear()
    resetDigibotProfileState(USER_ID)
    useGameStore.setState({
      ...initialGame,
      localPlayer: { ...initialGame.localPlayer, id: USER_ID, gameId: undefined, name: 'Clean' },
    })
    mockCatalogFetch()
  })

  afterEach(() => {
    cleanup()
    vi.unstubAllGlobals()
    useGameStore.setState(initialGame)
  })

  it('mostra saldo, booster e álbum com faltantes, e abre um booster', async () => {
    seed(120)
    render(<PokemonCardsModal onClose={() => {}} />)

    expect(await screen.findByRole('dialog', { name: 'Cartas Pokémon' })).toBeTruthy()
    expect(screen.getByLabelText('Saldo: 120 Bits')).toBeTruthy()
    expect(screen.getByText(/Ganhe 1 Bit por minuto em chamada de voz/)).toBeTruthy()
    await waitFor(() => expect(screen.getByText(/Álbum — 1\/6/)).toBeTruthy())
    expect(screen.getByLabelText('Carta 025 ainda não obtida')).toBeTruthy()

    const openButton = screen.getByRole('button', { name: 'Abrir booster por 60 Bits' })
    expect((openButton as HTMLButtonElement).disabled).toBe(false)
    fireEvent.click(openButton)

    const reveal = await screen.findByLabelText('Cartas do booster')
    expect(reveal.querySelectorAll('figure')).toHaveLength(5)
    expect(reveal.textContent).toMatch(/NOVA|Duplicada \+\d+ Bits/)
    // 120 - 60 + reembolso de duplicatas (>= 0)
    await waitFor(() => expect(screen.queryByLabelText('Saldo: 120 Bits')).toBeNull())
  })

  it('sem saldo, desabilita o booster e mostra quanto falta', async () => {
    seed(10)
    render(<PokemonCardsModal onClose={() => {}} />)
    await waitFor(() => expect(screen.getByText(/Álbum — 1\/6/)).toBeTruthy())
    const openButton = screen.getByRole('button', { name: 'Abrir booster por 60 Bits' })
    expect((openButton as HTMLButtonElement).disabled).toBe(true)
    expect(screen.getByText(/Faltam 50 Bits \(≈50 min de chamada\)/)).toBeTruthy()
  })

  it('filtro de faltantes esconde as cartas obtidas', async () => {
    seed(0)
    render(<PokemonCardsModal onClose={() => {}} />)
    await waitFor(() => expect(screen.getByText(/Álbum — 1\/6/)).toBeTruthy())
    fireEvent.click(screen.getByRole('button', { name: 'Faltantes' }))
    expect(screen.queryByRole('button', { name: /Ampliar carta Bulbasaur/ })).toBeNull()
    expect(screen.getByLabelText('Carta 025 ainda não obtida')).toBeTruthy()
  })
})
