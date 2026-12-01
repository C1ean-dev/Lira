// @vitest-environment jsdom
import React from 'react'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

vi.mock('../../data/nativeAssets.json', () => ({ default: { assets: [], categories: [] } }))
vi.mock('../../p2p/PeerManager', () => ({ PeerManager: { getInstance: () => ({}) } }))
vi.mock('../../media/MediaManager', () => ({
  MediaManager: {
    getInstance: () => ({
      updateNoiseSuppression: vi.fn(),
      reprocessStream: vi.fn(async () => {}),
      stopScreenShare: vi.fn(),
    }),
  },
}))
vi.mock('../../components/RoomSettingsModal', () => ({ RoomSettingsModal: () => null }))

import { UpdateChangelogHover } from '../../components/common/UpdateChangelogHover'
import { MapControlsWidget } from '../../components/MapControlsWidget'
import { CallControlsBar } from '../../components/grid/CallControlsBar'
import { useGameStore } from '../../store/useGameStore'
import { useMediaStore } from '../../store/useMediaStore'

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

const initialGame = useGameStore.getState()
const initialMedia = useMediaStore.getState()

const sampleUpdateInfo = {
  hasUpdate: true,
  currentVersion: '1.1.217',
  latestVersion: 'v1.1.218',
  releaseName: 'Lira v1.1.218',
  releaseNotes: '* feat(ui): adota Radix Popover',
  downloadUrl: null,
  releaseUrl: 'https://github.com/C1ean-dev/Lira/releases/tag/v1.1.218',
}

beforeEach(() => {
  useGameStore.setState(initialGame)
  useMediaStore.setState(initialMedia)
})

afterEach(() => {
  cleanup()
  useGameStore.setState(initialGame)
  useMediaStore.setState(initialMedia)
})

describe('Floating popovers jsdom integration', () => {
  describe('UpdateChangelogHover', () => {
    it.each(['bottom', 'right'] as const)(
      'opens in document.body portal for placement="%s" and dismisses on Escape and outside click',
      async (placement) => {
        const user = userEvent.setup()

        render(
          <div data-testid="changelog-root">
            <button type="button">Fora</button>
            <UpdateChangelogHover updateInfo={sampleUpdateInfo} placement={placement}>
              <button type="button">Ver novidades</button>
            </UpdateChangelogHover>
          </div>
        )

        const root = screen.getByTestId('changelog-root')
        await user.click(screen.getByRole('button', { name: 'Ver novidades' }))

        const cardTitle = await screen.findByText('Novidades da Atualização')
        expect(document.body.contains(cardTitle)).toBe(true)
        expect(root.contains(cardTitle)).toBe(false)
        expect(screen.getByText('feat(ui): adota Radix Popover')).toBeDefined()

        await user.keyboard('{Escape}')
        expect(screen.queryByText('Novidades da Atualização')).toBeNull()

        await user.click(screen.getByRole('button', { name: 'Ver novidades' }))
        expect(await screen.findByText('Novidades da Atualização')).toBeDefined()
        await user.click(screen.getByRole('button', { name: 'Fora' }))
        expect(screen.queryByText('Novidades da Atualização')).toBeNull()
      }
    )

    it('keeps popover pinned when clicking even more than 150ms after hover enter, and closes on second click', () => {
      vi.useFakeTimers()
      try {
        render(
          <UpdateChangelogHover updateInfo={sampleUpdateInfo} placement="bottom">
            <button type="button">Ver novidades</button>
          </UpdateChangelogHover>
        )

        const trigger = screen.getByRole('button', { name: 'Ver novidades' })
        fireEvent.mouseEnter(trigger)
        expect(screen.getByText('Novidades da Atualização')).toBeDefined()

        vi.advanceTimersByTime(300)
        fireEvent.click(trigger)
        expect(screen.getByText('Novidades da Atualização')).toBeDefined()

        fireEvent.mouseLeave(trigger)
        vi.advanceTimersByTime(250)
        expect(screen.getByText('Novidades da Atualização')).toBeDefined()

        fireEvent.click(trigger)
        expect(screen.queryByText('Novidades da Atualização')).toBeNull()
      } finally {
        vi.useRealTimers()
      }
    })
  })

  describe('MapControlsWidget', () => {
    it('opens Modo de Visualização in document.body portal, switches mode, and dismisses on Escape and outside click', async () => {
      const user = userEvent.setup()
      useGameStore.setState({ mapViewMode: 'immersive' })

      render(
        <div data-testid="map-root">
          <button type="button">Fora</button>
          <MapControlsWidget onZoomIn={vi.fn()} onZoomOut={vi.fn()} onFitScreen={vi.fn()} />
        </div>
      )

      const root = screen.getByTestId('map-root')
      const trigger = screen.getByTitle('Alternar entre Modo Imersivo e Simplificado')
      await user.click(trigger)

      const heading = await screen.findByText('Modo de Visualização')
      expect(document.body.contains(heading)).toBe(true)
      expect(root.contains(heading)).toBe(false)

      await user.click(screen.getByRole('button', { name: /Simplificado/i }))
      expect(useGameStore.getState().mapViewMode).toBe('simplified')
      expect(screen.queryByText('Modo de Visualização')).toBeNull()

      await user.click(screen.getByTitle('Alternar entre Modo Imersivo e Simplificado'))
      expect(await screen.findByText('Modo de Visualização')).toBeDefined()
      await user.keyboard('{Escape}')
      expect(screen.queryByText('Modo de Visualização')).toBeNull()

      await user.click(screen.getByTitle('Alternar entre Modo Imersivo e Simplificado'))
      expect(await screen.findByText('Modo de Visualização')).toBeDefined()
      await user.click(screen.getByRole('button', { name: 'Fora' }))
      expect(screen.queryByText('Modo de Visualização')).toBeNull()
    })
  })

  describe('CallControlsBar', () => {
    it('opens noise suppression menu in document.body portal and closes on Escape and outside click', async () => {
      const user = userEvent.setup()
      useMediaStore.setState({
        isNoiseSuppressionEnabled: true,
        audioProcessorMode: 'rnnoise',
        hasUserChosenProcessorMode: true,
        rnnoiseStatus: 'ready',
      })

      render(
        <div data-testid="call-root">
          <button type="button">Fora</button>
          <CallControlsBar onToggleScreenShare={vi.fn()} onLeaveCall={vi.fn()} />
        </div>
      )

      const root = screen.getByTestId('call-root')
      const noiseTrigger = screen.getByTitle(/Supressor de Ruído/i)
      await user.click(noiseTrigger)

      const header = await screen.findByText('Supressor de Ruído')
      expect(document.body.contains(header)).toBe(true)
      expect(root.contains(header)).toBe(false)

      await user.keyboard('{Escape}')
      expect(screen.queryByText('Supressor de Ruído')).toBeNull()

      await user.click(noiseTrigger)
      expect(await screen.findByText('Supressor de Ruído')).toBeDefined()
      await user.click(screen.getByRole('button', { name: 'Fora' }))
      expect(screen.queryByText('Supressor de Ruído')).toBeNull()
    })

    it('opens live stream menu in document.body portal when screen sharing and closes on Escape and outside click', async () => {
      const user = userEvent.setup()
      useMediaStore.setState({ isScreenSharing: true })

      render(
        <div data-testid="call-root">
          <button type="button">Fora</button>
          <CallControlsBar onToggleScreenShare={vi.fn()} onLeaveCall={vi.fn()} />
        </div>
      )

      const root = screen.getByTestId('call-root')
      const liveTrigger = screen.getByTitle('Opções da Transmissão (Ao Vivo)')
      await user.click(liveTrigger)

      const header = await screen.findByText('Ao Vivo')
      expect(document.body.contains(header)).toBe(true)
      expect(root.contains(header)).toBe(false)

      await user.keyboard('{Escape}')
      expect(screen.queryByText('Ao Vivo')).toBeNull()
      await waitFor(() => expect(document.activeElement).toBe(liveTrigger))

      await user.click(liveTrigger)
      expect(await screen.findByText('Ao Vivo')).toBeDefined()
      await user.click(screen.getByRole('button', { name: 'Fora' }))
      expect(screen.queryByText('Ao Vivo')).toBeNull()
    })

    it('opens share settings from the same button while there is no active stream', async () => {
      const user = userEvent.setup()
      const onToggleScreenShare = vi.fn()
      useMediaStore.setState({ isScreenSharing: false })
      render(<CallControlsBar onToggleScreenShare={onToggleScreenShare} onLeaveCall={vi.fn()} />)

      await user.click(screen.getByTitle('Compartilhar Tela / Janela'))
      expect(onToggleScreenShare).toHaveBeenCalledTimes(1)
      expect(screen.queryByText('Ao Vivo')).toBeNull()
    })
  })
})
