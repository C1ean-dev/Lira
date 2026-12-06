// @vitest-environment jsdom
import React from 'react'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { DigimonEvolutionGraphExplorer } from '../../components/chat/digibot/DigimonEvolutionGraphExplorer'
import { PersonalDigibotModal } from '../../components/chat/digibot/PersonalDigibotModal'
import { hasInteractiveVoxelModel } from '../../components/chat/digibot/voxel/voxelRegistry'
import { DIGIMON_SPECIES, type DigimonSpecies } from '../../services/bots/digimonCatalog'
import { clearProcessedDigibotMessages, processDigibotMessage } from '../../services/bots/digimonEngine'
import { resetDigibotProfileState } from '../../services/bots/digimonStore'
import { useGameStore } from '../../store/useGameStore'
import { DIGIBOT_CHANNEL_ID } from '../../utils/roomChannels'

beforeAll(() => {
  if (!window.PointerEvent) window.PointerEvent = MouseEvent as typeof PointerEvent
  HTMLElement.prototype.hasPointerCapture = () => false
  HTMLElement.prototype.setPointerCapture = () => {}
  HTMLElement.prototype.releasePointerCapture = () => {}
  HTMLElement.prototype.scrollIntoView = () => {}
  if (typeof globalThis.ResizeObserver === 'undefined') {
    globalThis.ResizeObserver = class ResizeObserver {
      observe() {}
      unobserve() {}
      disconnect() {}
    }
  }
})

describe('DigimonEvolutionGraphExplorer & personal panel integration', () => {
  const USER_ID = 'u-tk'
  const originalPlayer = useGameStore.getState().localPlayer

  beforeEach(() => {
    localStorage.clear()
    resetDigibotProfileState(USER_ID)
    clearProcessedDigibotMessages()
    useGameStore.setState({ localPlayer: { ...originalPlayer, gameId: USER_ID, name: 'TK' } })
  })

  afterEach(() => {
    cleanup()
    useGameStore.setState({ localPlayer: originalPlayer })
    vi.restoreAllMocks()
  })

  it('opens Grafos before picking a starter and supports graph inspection and catalog search', async () => {
    const user = userEvent.setup()
    const onClose = vi.fn()
    render(<PersonalDigibotModal onClose={onClose} />)

    expect(screen.getByText('Escolha seu Parceiro Inicial')).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Grafos', exact: true }))

    const dialog = screen.getByRole('dialog', { name: 'Meus Digimons' })
    expect(screen.getAllByRole('dialog')).toHaveLength(1)
    expect(within(dialog).getByText(`${DIGIMON_SPECIES.length} disponíveis`)).toBeTruthy()
    expect(
      within(dialog).getByText(`${DIGIMON_SPECIES.length}/${DIGIMON_SPECIES.length} Voxel 3D`)
    ).toBeTruthy()

    // Default lineage graph focuses on starter Agumon (Koromon -> Agumon -> ... -> Omnimon)
    const canvas = within(dialog).getByTestId('digimon-evolution-graph-canvas')
    expect(within(canvas).getByTestId('graph-node-1')).toBeTruthy() // Koromon
    expect(within(canvas).getByTestId('graph-node-2')).toBeTruthy() // Agumon
    expect(within(canvas).getByTestId('graph-node-11')).toBeTruthy() // Omnimon
    expect(canvas.querySelectorAll('svg path').length).toBeGreaterThan(5)

    // Clicking Greymon node updates inspector and reveals focus action
    await user.click(within(canvas).getByTestId('graph-node-3'))
    const inspector = within(dialog).getByTestId('digimon-graph-inspector')
    expect(within(inspector).getByRole('heading', { name: 'Greymon' })).toBeTruthy()
    expect(within(inspector).getByRole('button', { name: /Focar linhagem de Greymon/i })).toBeTruthy()

    // Switching to "Grupo Completo" shows the full interconnected web: with the
    // routes that unlock the 18 previously unreachable species, the whole catalog
    // is a single connected component.
    await user.click(within(dialog).getByRole('button', { name: 'Grupo Completo' }))
    expect(within(dialog).getByText(new RegExp(`${DIGIMON_SPECIES.length} nós`))).toBeTruthy()

    // Switch to "Todos os Digimons" tab and search for Gammamon (formerly isolated)
    await user.click(within(dialog).getByRole('tab', { name: /Todos os Digimons/i }))
    const searchInput = within(dialog).getByLabelText('Buscar Digimon')
    await user.type(searchInput, 'Gammamon')

    const catalogGrid = within(dialog).getByTestId('digimon-catalog-grid')
    expect(within(catalogGrid).getByTestId('catalog-card-125')).toBeTruthy()
    expect(within(catalogGrid).queryByTestId('catalog-card-2')).toBeNull()

    // Gammamon is no longer isolated, so its card offers the evolution graph
    await user.click(within(catalogGrid).getByRole('button', { name: /Ver grafo de evolução/i }))
    expect(within(dialog).getByTestId('digimon-evolution-graph-canvas')).toBeTruthy()
    // Gammamon now has an evolution graph: the universal dark route to Sukamon
    const gammamonInspector = within(dialog).getByTestId('digimon-graph-inspector')
    expect(within(gammamonInspector).getByText(/Próximas Evoluções \(1\)/)).toBeTruthy()
    expect(within(gammamonInspector).getByText('Sukamon')).toBeTruthy()
    expect(
      within(gammamonInspector).queryByText(/ainda não possui grafo de evolução cadastrado/i)
    ).toBeNull()

    await user.keyboard('{Escape}')
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('opens directly from the Teia and Equipe/DigiDex shortcuts when a partner is active', async () => {
    const user = userEvent.setup()
    await processDigibotMessage({
      channelId: DIGIBOT_CHANNEL_ID,
      messageId: 'graph-pick-patamon',
      senderId: USER_ID,
      senderName: 'TK',
      content: '/pick patamon',
      now: 1000,
      skipDescriptionFetch: true,
    })

    render(<PersonalDigibotModal onClose={vi.fn()} />)
    const dialog = screen.getByRole('dialog', { name: 'Meus Digimons' })

    // Teia tab -> Abrir Grafo opens focused on Patamon
    fireEvent.mouseDown(screen.getByRole('tab', { name: /Teia/i }))
    fireEvent.click(screen.getByRole('tab', { name: /Teia/i }))
    await user.click(screen.getByRole('button', { name: 'Abrir Grafo' }))

    expect(screen.getAllByRole('dialog')).toHaveLength(1)
    expect(
      within(within(dialog).getByTestId('digimon-graph-inspector')).getByRole('heading', {
        name: 'Patamon',
      })
    ).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'RPG', exact: true }))

    // Equipe tab -> Explorar Catálogo opens directly on catalog tab
    fireEvent.mouseDown(screen.getByRole('tab', { name: /Equipe/i }))
    fireEvent.click(screen.getByRole('tab', { name: /Equipe/i }))
    await user.click(screen.getByRole('button', { name: 'Explorar Catálogo' }))

    expect(screen.getAllByRole('dialog')).toHaveLength(1)
    expect(within(dialog).getByTestId('digimon-catalog-grid')).toBeTruthy()
  })

  it('automatically verifies newly added Digimons and evolution routes passed to the system', async () => {
    const user = userEvent.setup()
    const newMonA: DigimonSpecies = {
      id: 950,
      apiId: 9950,
      name: 'Pulsemon',
      aliases: [],
      stage: 'Rookie',
      attribute: 'Vaccine',
      rarity: 'uncommon',
      spawnWeight: 10,
      evolvesTo: { id: 951, level: 16 },
      evolutions: [{ targetId: 951, minLevel: 16 }],
      imageSlug: 'Pulsemon_Future',
      baseStats: [55, 65, 50, 58, 52, 72],
    }
    const newMonB: DigimonSpecies = {
      id: 951,
      apiId: 9951,
      name: 'Bulkmon',
      aliases: [],
      stage: 'Champion',
      attribute: 'Vaccine',
      rarity: 'uncommon',
      spawnWeight: 6,
      evolutions: [],
      imageSlug: 'Bulkmon_Future',
      baseStats: [85, 98, 80, 70, 68, 86],
    }
    const expandedList = [...DIGIMON_SPECIES, newMonA, newMonB]

    const { container } = render(
      <DigimonEvolutionGraphExplorer
        initialTab="catalog"
        speciesList={expandedList}
        checkHasVoxelModel={hasInteractiveVoxelModel}
      />
    )

    const catalog = within(container)
    expect(catalog.getByText(`${DIGIMON_SPECIES.length + 2} disponíveis`)).toBeTruthy()
    expect(
      catalog.getByText(`${DIGIMON_SPECIES.length}/${DIGIMON_SPECIES.length + 2} Voxel 3D`)
    ).toBeTruthy()

    const searchInput = catalog.getByLabelText('Buscar Digimon')
    await user.type(searchInput, 'Pulsemon')

    const pulsemonCard = catalog.getByTestId('catalog-card-950')
    expect(within(pulsemonCard).getByText('Sprite 2D')).toBeTruthy()
    await user.click(within(pulsemonCard).getByRole('button', { name: /Ver grafo de evolução/i }))

    const canvas = catalog.getByTestId('digimon-evolution-graph-canvas')
    expect(within(canvas).getByTestId('graph-node-950')).toBeTruthy()
    expect(within(canvas).getByTestId('graph-node-951')).toBeTruthy()
  })

  it('highlights full transitive evolution path for HippoGryphonmon and supports Ctrl+scroll zoom on graph canvas', async () => {
    const user = userEvent.setup()

    const { container } = render(<DigimonEvolutionGraphExplorer initialSpeciesId={134} />)
    const graph = within(container)
    await user.click(graph.getByRole('button', { name: 'Grupo Completo' }))

    const canvas = graph.getByTestId('digimon-evolution-graph-canvas')

    // Full path for HippoGryphonmon (#134): Tokomon (#12) -> Patamon (#13) -> Pegasusmon (#126) -> HippoGryphonmon -> Valdurmon (#141) / Valkyrimon (#56)
    expect(within(canvas).getByTestId('graph-node-12').getAttribute('data-highlighted')).toBe('true')
    expect(within(canvas).getByTestId('graph-node-13').getAttribute('data-highlighted')).toBe('true')
    expect(within(canvas).getByTestId('graph-node-126').getAttribute('data-highlighted')).toBe('true')
    expect(within(canvas).getByTestId('graph-node-134').getAttribute('data-highlighted')).toBe('true')
    expect(within(canvas).getByTestId('graph-node-141').getAttribute('data-highlighted')).toBe('true')
    expect(within(canvas).getByTestId('graph-node-56').getAttribute('data-highlighted')).toBe('true')

    expect(within(canvas).getByTestId('graph-edge-12->13').getAttribute('data-highlighted')).toBe('true')
    expect(within(canvas).getByTestId('graph-edge-13->126').getAttribute('data-highlighted')).toBe('true')
    expect(within(canvas).getByTestId('graph-edge-126->134').getAttribute('data-highlighted')).toBe('true')
    expect(within(canvas).getByTestId('graph-edge-134->141').getAttribute('data-highlighted')).toBe('true')
    expect(within(canvas).getByTestId('graph-edge-134->56').getAttribute('data-highlighted')).toBe('true')

    // Sibling branches off Patamon stay unhighlighted
    expect(within(canvas).getByTestId('graph-node-14').getAttribute('data-highlighted')).toBe('false')
    expect(within(canvas).getByTestId('graph-edge-13->14').getAttribute('data-highlighted')).toBe('false')

    // Ctrl + mouse wheel zooms in and out; regular scroll does not change zoom
    expect(graph.getByText('100%')).toBeTruthy()

    const zoomInEvent = new WheelEvent('wheel', { deltaY: -120, ctrlKey: true, cancelable: true, bubbles: true })
    fireEvent(canvas, zoomInEvent)
    expect(zoomInEvent.defaultPrevented).toBe(true)
    expect(graph.getByText('110%')).toBeTruthy()

    const zoomOutEvent = new WheelEvent('wheel', { deltaY: 120, ctrlKey: true, cancelable: true, bubbles: true })
    fireEvent(canvas, zoomOutEvent)
    expect(zoomOutEvent.defaultPrevented).toBe(true)
    expect(graph.getByText('100%')).toBeTruthy()

    const zoomOutBelowEvent = new WheelEvent('wheel', { deltaY: 120, ctrlKey: true, cancelable: true, bubbles: true })
    fireEvent(canvas, zoomOutBelowEvent)
    expect(graph.getByText('90%')).toBeTruthy()

    const plainScrollEvent = new WheelEvent('wheel', { deltaY: -120, ctrlKey: false, cancelable: true, bubbles: true })
    fireEvent(canvas, plainScrollEvent)
    expect(graph.getByText('90%')).toBeTruthy()
  })

  it('pans the complete graph with a right-button drag while keeping left-click selection', async () => {
    const user = userEvent.setup()
    render(<DigimonEvolutionGraphExplorer />)
    await user.click(screen.getByRole('button', { name: 'Grupo Completo' }))

    const canvas = screen.getByTestId('digimon-evolution-graph-canvas')
    const greymon = within(canvas).getByTestId('graph-node-3')
    const inspector = within(screen.getByTestId('digimon-graph-inspector'))

    fireEvent.pointerDown(greymon, { pointerId: 1, button: 2, buttons: 2, clientX: 200, clientY: 180 })
    fireEvent.pointerMove(canvas, { pointerId: 1, buttons: 2, clientX: 120, clientY: 130 })
    expect([canvas.scrollLeft, canvas.scrollTop]).toEqual([80, 50])
    expect(inspector.getByRole('heading', { name: 'Agumon' })).toBeTruthy()

    fireEvent.pointerUp(canvas, { pointerId: 1, button: 2, buttons: 0 })
    expect(canvas.classList.contains('cursor-grabbing')).toBe(false)
    expect(fireEvent.contextMenu(document.body, { button: 2 })).toBe(false)
    fireEvent.pointerMove(canvas, { pointerId: 1, buttons: 0, clientX: 100, clientY: 110 })
    expect([canvas.scrollLeft, canvas.scrollTop]).toEqual([80, 50])

    fireEvent.pointerDown(document.body, { pointerId: 1, button: 2, buttons: 2 })
    expect(fireEvent.contextMenu(document.body, { button: 2 })).toBe(true)
    await user.click(greymon)
    expect(inspector.getByRole('heading', { name: 'Greymon' })).toBeTruthy()
  })

  it('switches between RPG, Chat and Grafos in the same personal panel', async () => {
    const user = userEvent.setup()

    const { unmount } = render(<PersonalDigibotModal onClose={vi.fn()} />)

    const personalDialog = screen.getByRole('dialog', { name: 'Meus Digimons' })
    const panel = within(personalDialog)
    expect(personalDialog.className).toContain('z-[125]')
    expect(panel.queryByRole('button', { name: 'RPG + Grafos' })).toBeNull()
    expect(panel.queryByRole('button', { name: 'Digimons & Grafos' })).toBeNull()
    expect(panel.queryByTitle('Ver progresso e DigiDex')).toBeNull()

    expect(panel.getByTestId('digibot-rpg-screen')).toBeTruthy()
    expect(panel.getByRole('region', { name: 'Chat do DigiBot' })).toBeTruthy()
    expect(panel.queryByRole('region', { name: 'Grafos de Evolução do DigiBot' })).toBeNull()

    await user.click(panel.getByRole('button', { name: 'Grafos' }))
    expect(panel.queryByTestId('digibot-rpg-screen')).toBeNull()
    expect(panel.queryByRole('region', { name: 'Chat do DigiBot' })).toBeNull()
    expect(panel.getByRole('region', { name: 'Grafos de Evolução do DigiBot' })).toBeTruthy()

    await user.click(panel.getByRole('button', { name: 'RPG' }))
    expect(panel.getByTestId('digibot-rpg-screen')).toBeTruthy()
    expect(panel.queryByRole('region', { name: 'Chat do DigiBot' })).toBeNull()
    expect(panel.queryByRole('region', { name: 'Grafos de Evolução do DigiBot' })).toBeNull()

    await user.click(panel.getByRole('button', { name: 'RPG + Chat' }))
    expect(panel.getByTestId('digibot-rpg-screen')).toBeTruthy()
    expect(panel.getByRole('region', { name: 'Chat do DigiBot' })).toBeTruthy()

    await user.click(panel.getByRole('button', { name: 'Chat', exact: true }))
    expect(panel.queryByTestId('digibot-rpg-screen')).toBeNull()
    expect(panel.getByRole('region', { name: 'Chat do DigiBot' })).toBeTruthy()

    unmount()
    render(<PersonalDigibotModal onClose={vi.fn()} />)
    expect(screen.getByRole('button', { name: 'Chat', exact: true }).getAttribute('aria-pressed')).toBe('true')
    expect(screen.queryByTestId('digibot-rpg-screen')).toBeNull()
  })
})
