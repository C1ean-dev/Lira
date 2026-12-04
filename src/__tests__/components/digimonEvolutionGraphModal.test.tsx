// @vitest-environment jsdom
import React from 'react'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { DigibotRpgScreen } from '../../components/chat/digibot/DigibotRpgScreen'
import { DigimonEvolutionGraphModal } from '../../components/chat/digibot/DigimonEvolutionGraphModal'
import { hasInteractiveVoxelModel } from '../../components/chat/digibot/voxel/voxelRegistry'
import { DIGIMON_SPECIES, type DigimonSpecies } from '../../services/bots/digimonCatalog'
import { getDigibotCooldowns } from '../../services/bots/digimonCooldowns'
import { clearProcessedDigibotMessages, processDigibotMessage } from '../../services/bots/digimonEngine'
import {
  getDigibotSpaceState,
  getSelectedDigimon,
  resetDigibotSpaceState,
} from '../../services/bots/digimonStore'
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

describe('DigimonEvolutionGraphModal & DigibotRpgScreen integration', () => {
  const ROOM_ID = 'ROOM-EVO-GRAPH-MODAL-TEST'

  beforeEach(() => {
    localStorage.clear()
    resetDigibotSpaceState(ROOM_ID)
    clearProcessedDigibotMessages()
  })

  afterEach(() => {
    cleanup()
    vi.restoreAllMocks()
  })

  it('opens from DigibotRpgScreen before picking a starter, renders all species & graphs, and supports inspector + catalog search', async () => {
    const user = userEvent.setup()
    const state = getDigibotSpaceState(ROOM_ID)
    const cooldowns = getDigibotCooldowns(state, undefined, 1000)

    render(
      <DigibotRpgScreen
        roomId={ROOM_ID}
        state={state}
        version={1}
        tamer={undefined}
        selectedDigimon={undefined}
        isInCall={false}
        cooldowns={cooldowns}
        playerName="Tai"
        onExecuteCommand={vi.fn()}
      />
    )

    const openBtn = screen.getByTestId('digibot-evolution-graph-button')
    expect(openBtn).toBeTruthy()
    await user.click(openBtn)

    const dialog = screen.getByRole('dialog')
    expect(document.body.contains(dialog)).toBe(true)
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

    // Switching to "Grupo Completo" shows full 79-node interconnected web
    await user.click(within(dialog).getByRole('button', { name: 'Grupo Completo' }))
    expect(within(dialog).getByText(/79 nós/)).toBeTruthy()

    // Switch to "Todos os Digimons" tab and search for an isolated Digimon (Gammamon)
    await user.click(within(dialog).getByRole('tab', { name: /Todos os Digimons/i }))
    const searchInput = within(dialog).getByLabelText('Buscar Digimon')
    await user.type(searchInput, 'Gammamon')

    const catalogGrid = within(dialog).getByTestId('digimon-catalog-grid')
    expect(within(catalogGrid).getByTestId('catalog-card-125')).toBeTruthy()
    expect(within(catalogGrid).queryByTestId('catalog-card-2')).toBeNull()

    await user.click(within(catalogGrid).getByRole('button', { name: /Inspecionar espécie/i }))
    expect(within(dialog).getByTestId('digimon-evolution-graph-canvas')).toBeTruthy()
    expect(
      within(within(dialog).getByTestId('digimon-graph-inspector')).getByText(
        /ainda não possui grafo de evolução cadastrado/i
      )
    ).toBeTruthy()

    // Escape closes the Radix Dialog
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('opens directly from the Teia and Equipe/DigiDex shortcuts when a partner is active', async () => {
    const user = userEvent.setup()
    await processDigibotMessage({
      roomId: ROOM_ID,
      channelId: DIGIBOT_CHANNEL_ID,
      messageId: 'graph-pick-patamon',
      senderId: 'u-tk',
      senderName: 'TK',
      content: '/pick patamon',
      now: 1000,
      skipDescriptionFetch: true,
    })

    const state = getDigibotSpaceState(ROOM_ID)
    const tamer = state.tamers['u-tk']
    const selected = getSelectedDigimon(tamer)
    const cooldowns = getDigibotCooldowns(state, tamer, 2000, selected)

    render(
      <DigibotRpgScreen
        roomId={ROOM_ID}
        state={state}
        version={1}
        tamer={tamer}
        selectedDigimon={selected}
        isInCall={true}
        cooldowns={cooldowns}
        playerName="TK"
        onExecuteCommand={vi.fn()}
      />
    )

    // Teia tab -> Abrir Grafo opens focused on Patamon
    fireEvent.mouseDown(screen.getByRole('tab', { name: /Teia/i }))
    fireEvent.click(screen.getByRole('tab', { name: /Teia/i }))
    await user.click(screen.getByRole('button', { name: 'Abrir Grafo' }))

    let dialog = screen.getByRole('dialog')
    expect(
      within(within(dialog).getByTestId('digimon-graph-inspector')).getByRole('heading', {
        name: 'Patamon',
      })
    ).toBeTruthy()
    await user.keyboard('{Escape}')

    // Equipe tab -> Explorar Catálogo opens directly on catalog tab
    fireEvent.mouseDown(screen.getByRole('tab', { name: /Equipe/i }))
    fireEvent.click(screen.getByRole('tab', { name: /Equipe/i }))
    await user.click(screen.getByRole('button', { name: 'Explorar Catálogo' }))

    dialog = screen.getByRole('dialog')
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

    render(
      <DigimonEvolutionGraphModal
        open={true}
        onOpenChange={vi.fn()}
        initialTab="catalog"
        speciesList={expandedList}
        checkHasVoxelModel={hasInteractiveVoxelModel}
      />
    )

    const dialog = screen.getByRole('dialog')
    expect(within(dialog).getByText(`${DIGIMON_SPECIES.length + 2} disponíveis`)).toBeTruthy()
    expect(
      within(dialog).getByText(`${DIGIMON_SPECIES.length}/${DIGIMON_SPECIES.length + 2} Voxel 3D`)
    ).toBeTruthy()

    const searchInput = within(dialog).getByLabelText('Buscar Digimon')
    await user.type(searchInput, 'Pulsemon')

    const pulsemonCard = within(dialog).getByTestId('catalog-card-950')
    expect(within(pulsemonCard).getByText('Sprite 2D')).toBeTruthy()
    await user.click(within(pulsemonCard).getByRole('button', { name: /Ver grafo de evolução/i }))

    const canvas = within(dialog).getByTestId('digimon-evolution-graph-canvas')
    expect(within(canvas).getByTestId('graph-node-950')).toBeTruthy()
    expect(within(canvas).getByTestId('graph-node-951')).toBeTruthy()
  })

  it('highlights full transitive evolution path for HippoGryphonmon and supports Ctrl+scroll zoom on graph canvas', async () => {
    const user = userEvent.setup()

    render(
      <DigimonEvolutionGraphModal
        open={true}
        onOpenChange={vi.fn()}
        initialSpeciesId={134}
      />
    )

    const dialog = screen.getByRole('dialog')
    await user.click(within(dialog).getByRole('button', { name: 'Grupo Completo' }))

    const canvas = within(dialog).getByTestId('digimon-evolution-graph-canvas')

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
    expect(within(dialog).getByText('100%')).toBeTruthy()

    const zoomInEvent = new WheelEvent('wheel', { deltaY: -120, ctrlKey: true, cancelable: true, bubbles: true })
    fireEvent(canvas, zoomInEvent)
    expect(zoomInEvent.defaultPrevented).toBe(true)
    expect(within(dialog).getByText('110%')).toBeTruthy()

    const zoomOutEvent = new WheelEvent('wheel', { deltaY: 120, ctrlKey: true, cancelable: true, bubbles: true })
    fireEvent(canvas, zoomOutEvent)
    expect(zoomOutEvent.defaultPrevented).toBe(true)
    expect(within(dialog).getByText('100%')).toBeTruthy()

    const zoomOutBelowEvent = new WheelEvent('wheel', { deltaY: 120, ctrlKey: true, cancelable: true, bubbles: true })
    fireEvent(canvas, zoomOutBelowEvent)
    expect(within(dialog).getByText('90%')).toBeTruthy()

    const plainScrollEvent = new WheelEvent('wheel', { deltaY: -120, ctrlKey: false, cancelable: true, bubbles: true })
    fireEvent(canvas, plainScrollEvent)
    expect(within(dialog).getByText('90%')).toBeTruthy()
  })
})
