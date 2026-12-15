// @vitest-environment jsdom
import React from 'react'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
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
  POKEMON_CARD_BACK_FALLBACK_IMAGE_URL,
  POKEMON_CARD_BACK_IMAGE_URL,
} from '../../services/pokemon/pokemonCatalog'
import {
  createEmptyPokemonCollection,
  loadPokemonCollection,
  savePokemonCollection,
} from '../../services/pokemon/pokemonCollection'

const USER_ID = 'u-pokemon-ui'
const initialGame = useGameStore.getState()

const FIXTURES: Record<string, { name: string; cards: { id: string; localId: string; name: string; rarity: string }[] }> = {
  'sv03.5': {
    name: '151',
    cards: [
      { id: 'sv03.5-001', localId: '001', name: 'Bulbasaur', rarity: 'Common' },
      { id: 'sv03.5-002', localId: '002', name: 'Ivysaur', rarity: 'Uncommon' },
      { id: 'sv03.5-025', localId: '025', name: 'Pikachu', rarity: 'Common' },
      { id: 'sv03.5-149', localId: '149', name: 'Dragonite', rarity: 'Rare' },
      { id: 'sv03.5-003', localId: '003', name: 'Venusaur ex', rarity: 'Double rare' },
      { id: 'sv03.5-173', localId: '173', name: 'Pikachu', rarity: 'Illustration rare' },
      { id: 'sv03.5-199', localId: '199', name: 'Charizard ex', rarity: 'Special illustration rare' },
    ],
  },
  'sv08.5': {
    name: 'Prismatic Evolutions',
    cards: [
      { id: 'sv08.5-001', localId: '001', name: 'Exeggcute', rarity: 'Common' },
      { id: 'sv08.5-131', localId: '131', name: 'Treasure Tracker', rarity: 'ACE SPEC Rare' },
      { id: 'sv08.5-161', localId: '161', name: 'Umbreon ex', rarity: 'Special illustration rare' },
    ],
  },
  sv10: {
    name: 'Destined Rivals',
    cards: [
      { id: 'sv10-001', localId: '001', name: "Ethan's Pinsir", rarity: 'Uncommon' },
      { id: 'sv10-231', localId: '231', name: "Team Rocket's Mewtwo ex", rarity: 'Special illustration rare' },
    ],
  },
}

function mockCatalogFetch() {
  vi.stubGlobal('fetch', vi.fn(async (url: string) => {
    const parsed = new URL(url)
    const setMatch = parsed.pathname.match(/\/sets\/(.+)$/)
    if (setMatch) {
      const fixture = FIXTURES[decodeURIComponent(setMatch[1])]
      return {
        ok: true,
        status: 200,
        json: async () => ({
          name: fixture.name,
          cards: fixture.cards.map(({ rarity: _rarity, ...brief }) => ({
            ...brief,
            image: `https://assets.tcgdex.net/en/sv/${decodeURIComponent(setMatch[1])}/${brief.localId}`,
          })),
        }),
      }
    }
    const setId = parsed.searchParams.get('set')?.replace('eq:', '') ?? ''
    const rarity = parsed.searchParams.get('rarity')?.replace('eq:', '')
    const fixture = FIXTURES[setId]
    return {
      ok: true,
      status: 200,
      json: async () =>
        (fixture?.cards ?? [])
          .filter((c) => c.rarity === rarity)
          .map(({ rarity: _rarity, ...brief }) => ({
            ...brief,
            image: `https://assets.tcgdex.net/en/sv/${setId}/${brief.localId}`,
          })),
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
    setId: 'sv03.5',
    name: 'Bulbasaur',
    rarity: 'Common',
    rank: 'common',
    localId: '001',
    image: 'https://assets.tcgdex.net/en/sv/sv03.5/001',
    firstObtainedAt: 1,
  }
  collection.cards['sv08.5-161'] = {
    count: 1,
    setId: 'sv08.5',
    name: 'Umbreon ex',
    rarity: 'Special illustration rare',
    rank: 'exotic',
    localId: '161',
    image: 'https://assets.tcgdex.net/en/sv/sv08.5/161',
    firstObtainedAt: 2,
  }
  savePokemonCollection(USER_ID, collection)
}

/** IntersectionObserver controlável: o teste decide quando o sentinel "entra" na tela. */
class MockIntersectionObserver {
  static instances: MockIntersectionObserver[] = []
  callback: IntersectionObserverCallback
  constructor(callback: IntersectionObserverCallback) {
    this.callback = callback
    MockIntersectionObserver.instances.push(this)
  }
  observe() {}
  unobserve() {}
  disconnect() {}
  trigger(isIntersecting = true) {
    act(() => {
      this.callback(
        [{ isIntersecting } as IntersectionObserverEntry],
        this as unknown as IntersectionObserver,
      )
    })
  }
  static latest() {
    return MockIntersectionObserver.instances[MockIntersectionObserver.instances.length - 1]
  }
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
    MockIntersectionObserver.instances = []
    vi.stubGlobal('IntersectionObserver', MockIntersectionObserver)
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

  it('abre na aba Boosters com os 3 packs, sem o catálogo misturado', async () => {
    seed(120)
    render(<PokemonCardsModal onClose={() => {}} />)

    expect(await screen.findByRole('dialog', { name: 'Cartas Pokémon' })).toBeTruthy()
    expect(screen.getByLabelText('Saldo: 120 Bits')).toBeTruthy()
    expect(screen.getByRole('tab', { name: /Boosters/ }).getAttribute('aria-selected')).toBe('true')
    expect(screen.getByRole('tab', { name: /Catálogo/ }).getAttribute('aria-selected')).toBe('false')

    // Os 3 packs reais, com progresso por pack.
    expect(screen.getByRole('button', { name: /Pack 151, 1 de 207 cartas, 60 Bits/ })).toBeTruthy()
    expect(screen.getByRole('button', { name: /Pack Prismatic Evolutions, 1 de 180 cartas, 60 Bits/ })).toBeTruthy()
    expect(screen.getByRole('button', { name: /Pack Destined Rivals, 0 de 244 cartas, 60 Bits/ })).toBeTruthy()

    // Capa real de cada pack no card de seleção.
    expect(screen.getByAltText('Capa do pack 151 — Mew')).toBeTruthy()
    expect(screen.getByAltText(/Capa do pack Prismatic Evolutions — /)).toBeTruthy()
    expect(screen.getByAltText(/Capa do pack Destined Rivals — /)).toBeTruthy()
    expect(screen.getAllByText(/4 capas reais/)).toHaveLength(2)

    // Taxas por rank visíveis e nada do catálogo nesta aba.
    expect(screen.getByText(/Comum 55%/)).toBeTruthy()
    expect(screen.getByText(/Exótica 1%/)).toBeTruthy()
    expect(screen.queryByText(/Catálogo —/)).toBeNull()
    expect(screen.queryByLabelText(/ainda não obtida/)).toBeNull()
  })

  it('seleciona outro pack, pack aguarda clique e pular cai na pilha sem revelar nem debitar duas vezes', async () => {
    seed(120)
    render(<PokemonCardsModal onClose={() => {}} />)

    fireEvent.click(await screen.findByRole('button', { name: /Pack Prismatic Evolutions/ }))
    const openButton = await screen.findByRole('button', { name: 'Abrir booster Prismatic Evolutions por 60 Bits' })
    await waitFor(() => expect((openButton as HTMLButtonElement).disabled).toBe(false))
    fireEvent.click(openButton)

    // Palco de abertura com a capa sorteada e botão de pular; abrir de
    // novo durante a animação não debita outra vez.
    const stage = await screen.findByRole('status', { name: /Abrindo booster Prismatic Evolutions, capa / })
    expect(stage).toBeTruthy()
    // Coreografia nova começa na entrada do pack no palco.
    expect(stage.getAttribute('data-opening-phase')).toBe('enter')
    expect((openButton as HTMLButtonElement).disabled).toBe(true)
    fireEvent.click(openButton)
    fireEvent.click(screen.getByRole('button', { name: 'Pular animação de abertura' }))

    // Pular não revela: cai na pilha ordenada, só a carta do topo
    // clicável, e o próximo booster só libera no fim.
    const stack = await screen.findByLabelText('Pilha de cartas do booster Prismatic Evolutions')
    expect(stack.querySelectorAll('[data-stack-card]')).toHaveLength(5)
    expect(screen.getByText(/Carta 1 de 5 — da menor para a maior raridade/)).toBeTruthy()
    expect(screen.getAllByRole('button', { name: /Carta 1 de 5 virada com brilho .* Clique para revelar/ })).toHaveLength(1)
    expect(stack.textContent).not.toMatch(/NOVA|Duplicada/)
    expect((screen.getByRole('button', { name: /Abrir booster Prismatic Evolutions/ }) as HTMLButtonElement).disabled).toBe(true)
    expect(screen.queryByRole('status', { name: /Abrindo booster/ })).toBeNull()

    // Clique revela a do topo, ela sai e a próxima assume.
    fireEvent.click(screen.getByRole('button', { name: /Carta 1 de 5 virada com brilho/ }))
    expect(stack.querySelector('[data-stack-card="0"]')?.getAttribute('data-revealed')).toBe('true')
    await screen.findByRole('button', { name: /Carta 2 de 5 virada com brilho/ }, { timeout: 4000 })
    expect(screen.getByText(/Carta 2 de 5/)).toBeTruthy()

    // Revelar todas segue a sequência rápida até a grade final com as 5.
    fireEvent.click(screen.getByRole('button', { name: 'Revelar todas as cartas do booster' }))
    const reveal = await screen.findByLabelText('Cartas do booster Prismatic Evolutions', {}, { timeout: 6000 })
    expect(reveal.querySelectorAll('figure')).toHaveLength(5)
    expect(reveal.querySelectorAll('figure[data-revealed="true"]')).toHaveLength(5)
    expect(reveal.textContent).toMatch(/NOVA|Duplicada \+\d+ Bits/)
    expect(reveal.textContent).toMatch(/Comum|Incomum|Rara|Épica|Lendária|Exótica/)
    expect(screen.getByText('Booster revelado!')).toBeTruthy()
    await waitFor(() =>
      expect((screen.getByRole('button', { name: /Abrir booster Prismatic Evolutions/ }) as HTMLButtonElement).disabled).toBe(false),
    )
    await waitFor(() => expect(screen.queryByLabelText('Saldo: 120 Bits')).toBeNull())
    expect(loadPokemonCollection(USER_ID).boostersOpened).toBe(1)
  })

  it('com prefers-reduced-motion, pack aguarda clique e a pilha revela uma a uma sem animação', async () => {
    seed(120)
    vi.stubGlobal('matchMedia', vi.fn(() => ({ matches: true })))
    render(<PokemonCardsModal onClose={() => {}} />)

    const openButton = await screen.findByRole('button', { name: 'Abrir booster 151 por 60 Bits' })
    await waitFor(() => expect((openButton as HTMLButtonElement).disabled).toBe(false))
    fireEvent.click(openButton)

    // Sem animação, mas o pack fica em evidência aguardando o clique.
    const packButton = await screen.findByRole('button', { name: /Clique para abrir o booster 151/ })
    expect(screen.getByText('Clique para abrir')).toBeTruthy()
    fireEvent.click(packButton)

    const stack = await screen.findByLabelText('Pilha de cartas do booster 151')
    expect(stack.querySelectorAll('[data-stack-card]')).toHaveLength(5)
    expect(screen.queryByRole('button', { name: 'Pular animação de abertura' })).toBeNull()

    // O clique revela a do topo e avança para a próxima, sem flip animado.
    fireEvent.click(screen.getByRole('button', { name: /Carta 1 de 5 virada com brilho/ }))
    expect(stack.querySelector('[data-stack-card="0"]')?.getAttribute('data-revealed')).toBe('true')
    await screen.findByRole('button', { name: /Carta 2 de 5 virada com brilho/ }, { timeout: 4000 })
    expect(loadPokemonCollection(USER_ID).boostersOpened).toBe(1)
  })

  it('topo do pack brilha Exótica e a pilha revela da menor para a maior raridade', async () => {
    seed(120)
    render(<PokemonCardsModal onClose={() => {}} />)
    const openButton = await screen.findByRole('button', { name: 'Abrir booster 151 por 60 Bits' })
    await waitFor(() => expect((openButton as HTMLButtonElement).disabled).toBe(false))

    // Sorteio determinístico: capa + (rank, carta) por slot =
    // Comum, Incomum, Rara, Épica, Exótica.
    const rolls = [0, 0.1, 0, 0.6, 0, 0.82, 0, 0.93, 0, 0.995, 0]
    let rollIndex = 0
    vi.spyOn(Math, 'random').mockImplementation(() => rolls[rollIndex++] ?? 0.5)
    fireEvent.click(openButton)

    // Pack em evidência: aura atrás E topo brilhando rosa de
    // Exótica, o maior rank do booster, aguardando o clique.
    const stage = await screen.findByRole('status', { name: /Abrindo booster 151, capa / })
    expect(stage.getAttribute('data-max-rank')).toBe('exotic')
    expect(stage.querySelector('[data-pack-aura="exotic"]')).toBeTruthy()
    expect(stage.querySelector('[data-pack-top-glow="exotic"]')).toBeTruthy()
    expect((stage as HTMLElement).style.boxShadow).toContain('251, 113, 133')
    const packButton = await screen.findByRole('button', { name: /Clique para abrir o booster 151\. O topo brilha Exótica/ }, { timeout: 3000 })
    expect(screen.getByText('Clique para abrir')).toBeTruthy()

    // Clique rasga e a pilha nasce ordenada: topo Comum, fundo Exótica,
    // efeitos em volta na cor da carta atual.
    fireEvent.click(packButton)
    const stack = await screen.findByLabelText('Pilha de cartas do booster 151', {}, { timeout: 4000 })
    expect(stack.getAttribute('data-current-rank')).toBe('common')
    expect(stack.querySelector('[data-stack-aura="common"]')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Carta 1 de 5 virada com brilho Comum. Clique para revelar' })).toBeTruthy()
    const glows = [...stack.querySelectorAll('[data-rank-glow]')]
    expect(glows.map((el) => el.getAttribute('data-rank-glow'))).toEqual([
      'common', 'uncommon', 'rare', 'epic', 'exotic',
    ])
    expect(glows[4].className).toContain('animate-pokemon-rank-glow-pulse')
    expect(glows[0].className).not.toContain('animate-pokemon-rank-glow-pulse')

    // Revelar todas segue a ordem e termina na grade com as 5.
    fireEvent.click(screen.getByRole('button', { name: 'Revelar todas as cartas do booster' }))
    const reveal = await screen.findByLabelText('Cartas do booster 151', {}, { timeout: 8000 })
    const figures = [...reveal.querySelectorAll('figure')]
    expect(figures).toHaveLength(5)
    expect(figures.map((figure) => figure.querySelector('[data-rank-glow]')?.getAttribute('data-rank-glow'))).toEqual([
      'common', 'uncommon', 'rare', 'epic', 'exotic',
    ])
  })

  it('carta virada usa o verso real da carta Pokémon, com fallback se a imagem falhar', async () => {
    seed(120)
    render(<PokemonCardsModal onClose={() => {}} />)
    const openButton = await screen.findByRole('button', { name: 'Abrir booster 151 por 60 Bits' })
    await waitFor(() => expect((openButton as HTMLButtonElement).disabled).toBe(false))
    fireEvent.click(openButton)
    fireEvent.click(await screen.findByRole('button', { name: 'Pular animação de abertura' }))

    const reveal = await screen.findByLabelText('Pilha de cartas do booster 151')
    const backs = [...reveal.querySelectorAll('img[data-pokemon-card-back="true"]')]
    expect(backs).toHaveLength(5)
    for (const back of backs) {
      expect(back.getAttribute('src')).toBe(POKEMON_CARD_BACK_IMAGE_URL)
      expect(POKEMON_CARD_BACK_IMAGE_URL).toContain('archives.bulbagarden.net')
    }
    // Brilho por rank continua ao redor do verso real.
    expect(reveal.querySelectorAll('[data-rank-glow]')).toHaveLength(5)

    // Se a Bulbapedia bloquear, cai para o mesmo verso na Wikimedia;
    // se ele também falhar, volta o verso CSS (ícone) sem perder o
    // brilho nem travar o clique para revelar.
    fireEvent.error(backs[0])
    const fallbackBacks = [...reveal.querySelectorAll('img[data-pokemon-card-back="true"]')]
    expect(fallbackBacks).toHaveLength(5)
    expect(fallbackBacks[0].getAttribute('src')).toBe(POKEMON_CARD_BACK_FALLBACK_IMAGE_URL)
    fireEvent.error(fallbackBacks[0])
    expect(reveal.querySelectorAll('img[data-pokemon-card-back="true"]')).toHaveLength(4)
    const stackCards = [...reveal.querySelectorAll('[data-stack-card]')]
    expect(stackCards[0].querySelector('svg')).toBeTruthy()
    expect(stackCards[0].querySelector('[data-rank-glow]')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /Carta 1 de 5 virada com brilho/ }))
    expect(reveal.querySelector('[data-stack-card="0"]')?.getAttribute('data-revealed')).toBe('true')
  })

  it('pack brilha contido quando a melhor carta é só Rara', async () => {
    seed(120)
    render(<PokemonCardsModal onClose={() => {}} />)
    const openButton = await screen.findByRole('button', { name: 'Abrir booster 151 por 60 Bits' })
    await waitFor(() => expect((openButton as HTMLButtonElement).disabled).toBe(false))

    // Comum, Comum, Incomum, Comum e o slot garantido cai em Rara.
    const rolls = [0, 0.1, 0, 0.1, 0, 0.6, 0, 0.1, 0, 0.5, 0]
    let rollIndex = 0
    vi.spyOn(Math, 'random').mockImplementation(() => rolls[rollIndex++] ?? 0.5)
    fireEvent.click(openButton)

    const stage = await screen.findByRole('status', { name: /Abrindo booster 151, capa / })
    expect(stage.getAttribute('data-max-rank')).toBe('rare')
    expect(stage.querySelector('[data-pack-aura="rare"]')).toBeTruthy()
    expect(stage.querySelector('[data-pack-top-glow="rare"]')).toBeTruthy()
    expect((stage as HTMLElement).style.boxShadow).toContain('56, 189, 248')
    expect((stage as HTMLElement).style.boxShadow).not.toContain('251, 113, 133')
  })

  it('capa que falha ao carregar cai para o logo do pack', async () => {
    seed(120)
    render(<PokemonCardsModal onClose={() => {}} />)

    const cover = await screen.findByAltText('Capa do pack 151 — Mew')
    fireEvent.error(cover)
    const fallback = await screen.findByRole('img', { name: 'Capa do pack 151 — Mew' })
    expect(fallback.textContent).toContain('151')
  })

  it('sem saldo, desabilita o booster e mostra quanto falta', async () => {
    seed(10)
    render(<PokemonCardsModal onClose={() => {}} />)
    const openButton = await screen.findByRole('button', { name: 'Abrir booster 151 por 60 Bits' })
    await waitFor(() => expect(screen.getByText(/Faltam 50 Bits \(≈50 min de chamada\)/)).toBeTruthy())
    expect((openButton as HTMLButtonElement).disabled).toBe(true)
  })

  it('aba Catálogo é separada: sem botão de booster, com filtro por pack e rank', async () => {
    seed(120)
    render(<PokemonCardsModal onClose={() => {}} />)

    fireEvent.click(await screen.findByRole('tab', { name: /Catálogo/ }))
    expect(screen.getByRole('tab', { name: /Catálogo/ }).getAttribute('aria-selected')).toBe('true')
    expect(screen.queryByRole('button', { name: /Abrir booster/ })).toBeNull()

    // Catálogo do pack 151 por padrão, com faltantes.
    await waitFor(() => expect(screen.getByText(/Catálogo — 1\/207/)).toBeTruthy())
    expect(screen.getByLabelText('Carta 025 do pack 151 ainda não obtida')).toBeTruthy()
    // Faltante mostra o verso real esmaecido com o ??? por cima.
    const missing = screen.getByLabelText('Carta 025 do pack 151 ainda não obtida')
    expect(missing.querySelector('img[data-pokemon-card-back="true"]')?.getAttribute('src')).toBe(
      POKEMON_CARD_BACK_IMAGE_URL,
    )
    expect(missing.textContent).toContain('???')
    expect(screen.getByRole('button', { name: /Ampliar carta Bulbasaur, rank Comum, pack 151/ })).toBeTruthy()

    // Troca para Prismatic Evolutions: mostra a Umbreon ex Exótica obtida.
    fireEvent.click(screen.getByRole('button', { name: /Prismatic Evolutions \(1\/180\)/ }))
    await waitFor(() => expect(screen.getByText(/Catálogo — 1\/180/)).toBeTruthy())
    expect(screen.getByRole('button', { name: /Ampliar carta Umbreon ex, rank Exótica, pack Prismatic Evolutions/ })).toBeTruthy()

    // Filtro por rank Exótica esconde as faltantes comuns.
    fireEvent.click(screen.getByRole('button', { name: 'Exótica' }))
    expect(screen.queryByLabelText(/ainda não obtida/)).toBeNull()
    expect(screen.getByRole('button', { name: /Ampliar carta Umbreon ex/ })).toBeTruthy()

    // Filtro de faltantes esconde as obtidas.
    fireEvent.click(screen.getByRole('button', { name: 'Faltantes' }))
    expect(screen.queryByRole('button', { name: /Ampliar carta Umbreon ex/ })).toBeNull()
    expect(screen.getByLabelText('Carta 001 do pack Prismatic Evolutions ainda não obtida')).toBeTruthy()

    // Filtro de obtidas (ao lado de Faltantes) mostra só o que já tem.
    fireEvent.click(screen.getByRole('button', { name: 'Obtidas' }))
    expect(screen.getByRole('button', { name: /Ampliar carta Umbreon ex/ })).toBeTruthy()
    expect(screen.queryByLabelText(/ainda não obtida/)).toBeNull()
  })

  it('catálogo "Todos" soma os packs e mostra o progresso geral', async () => {
    seed(0)
    render(<PokemonCardsModal onClose={() => {}} />)
    fireEvent.click(await screen.findByRole('tab', { name: /Catálogo/ }))
    fireEvent.click(await screen.findByRole('button', { name: /Todos \(2\/631\)/ }))
    await waitFor(() => expect(screen.getByText(/Catálogo — 2\/631/)).toBeTruthy())
    expect(await screen.findByRole('button', { name: /Ampliar carta Umbreon ex, rank Exótica, pack Prismatic Evolutions/ })).toBeTruthy()
    expect(screen.getByRole('button', { name: /Ampliar carta Bulbasaur, rank Comum, pack 151/ })).toBeTruthy()
  })

  it('catálogo tem rolamento infinito de 15 em 15: começa com 15, rolar revela mais, filtro reseta', async () => {
    seed(0)
    const cards = Array.from({ length: 60 }, (_, index) => {
      const localId = String(index + 1).padStart(3, '0')
      return { id: `sv03.5-${localId}`, localId, name: `Carta ${localId}`, image: `https://assets.tcgdex.net/en/sv/sv03.5/${localId}` }
    })
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
      const parsed = new URL(url)
      if (parsed.pathname.includes('/sets/sv03.5')) {
        return { ok: true, status: 200, json: async () => ({ name: '151', cards }) }
      }
      if (parsed.pathname.includes('/sets/')) {
        return { ok: true, status: 200, json: async () => ({ name: 'Outro', cards: [] }) }
      }
      const rarity = parsed.searchParams.get('rarity')?.replace('eq:', '')
      const setId = parsed.searchParams.get('set')?.replace('eq:', '')
      return {
        ok: true,
        status: 200,
        json: async () => (setId === 'sv03.5' && rarity === 'Common' ? cards : []),
      }
    }))

    render(<PokemonCardsModal onClose={() => {}} />)
    fireEvent.click(await screen.findByRole('tab', { name: /Catálogo/ }))

    // Começa com 15 de 60 no DOM; carta 016 ainda não montou e não
    // há botões de avançar/retornar.
    const grid = await screen.findByLabelText('Cartas do catálogo')
    await waitFor(() => expect(grid.querySelectorAll(':scope > li')).toHaveLength(15))
    expect(screen.getAllByText(/Mostrando 15 de 60 cartas · role para carregar mais/)).toHaveLength(2)
    expect(screen.queryByLabelText('Carta 016 do pack 151 ainda não obtida')).toBeNull()
    expect(screen.queryByRole('button', { name: /Página anterior|Próxima página/ })).toBeNull()

    // Rolar até o sentinel revela mais 15 (30 no DOM, 031 fora).
    MockIntersectionObserver.latest().trigger()
    expect(grid.querySelectorAll(':scope > li')).toHaveLength(30)
    expect(screen.getByLabelText('Carta 016 do pack 151 ainda não obtida')).toBeTruthy()
    expect(screen.queryByLabelText('Carta 031 do pack 151 ainda não obtida')).toBeNull()

    // Botão de fallback (teclado/sem observer) revela o próximo lote.
    fireEvent.click(screen.getByRole('button', { name: /Mostrar mais cartas do catálogo/ }))
    expect(grid.querySelectorAll(':scope > li')).toHaveLength(45)

    // Último lote esgota a lista: 60 no DOM, fim do catálogo, sem botão.
    MockIntersectionObserver.latest().trigger()
    expect(grid.querySelectorAll(':scope > li')).toHaveLength(60)
    expect(screen.getByText('Fim do catálogo')).toBeTruthy()
    expect(screen.queryByRole('button', { name: /Mostrar mais cartas do catálogo/ })).toBeNull()

    // Trocar o filtro volta para os primeiros 15 (59 faltantes: 1 obtida).
    fireEvent.click(screen.getByRole('button', { name: 'Faltantes' }))
    expect(grid.querySelectorAll(':scope > li')).toHaveLength(15)
    expect(screen.getAllByText(/Mostrando 15 de 59 cartas/)).toHaveLength(2)

    // Obtidas mostra só a carta que já tem (a 001 do seed).
    fireEvent.click(screen.getByRole('button', { name: 'Obtidas' }))
    expect(grid.querySelectorAll(':scope > li')).toHaveLength(1)
    expect(screen.getByRole('button', { name: /Ampliar carta Carta 001/ })).toBeTruthy()
    expect(screen.queryByLabelText(/ainda não obtida/)).toBeNull()
  })
})
