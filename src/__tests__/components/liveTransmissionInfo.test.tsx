// @vitest-environment jsdom
import React, { useState } from 'react'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

const statsMock = vi.hoisted(() => ({ stats: [] as any[] }))
vi.mock('../../hooks/useLiveTransmissionStats', () => ({
  useLiveTransmissionStats: vi.fn(() => statsMock.stats),
}))
vi.mock('../../store/useGameStore', () => ({
  useGameStore: { getState: () => ({ remotePlayers: { peer: { name: 'Pessoa' } } }) },
}))

import { LiveTransmissionInfo } from '../../components/grid/LiveTransmissionInfo'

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

const baseProps = { stream: null, local: true, peerName: 'Você', onOpenSettings: vi.fn() }

beforeEach(() => {
  vi.clearAllMocks()
  statsMock.stats = []
})

afterEach(cleanup)

describe('transmission information', () => {
  it('uses a small circular icon instead of a text badge and opens without focusing the tile', async () => {
    const user = userEvent.setup()
    const onTileClick = vi.fn()
    const onOpenChange = vi.fn()

    render(
      <div onClick={onTileClick}>
        <LiveTransmissionInfo {...baseProps} onOpenChange={onOpenChange} />
      </div>
    )

    const trigger = screen.getByRole('button', { name: 'Informações da transmissão' })
    expect(trigger.className).toContain('rounded-full')
    expect(trigger.getAttribute('aria-expanded')).toBe('false')
    expect(screen.queryByText('Resolução e FPS')).toBeNull()
    expect(screen.queryByText('TRANSMISSÃO AO VIVO')).toBeNull()

    await user.click(trigger)
    expect(onTileClick).not.toHaveBeenCalled()
    expect(onOpenChange).toHaveBeenCalledWith(true)
    expect(trigger.getAttribute('aria-expanded')).toBe('true')
    expect(screen.getByRole('region', { name: 'Estatísticas da transmissão' })).toBeDefined()
  })

  it('shows measured statistics with unavailable values distinct from zero and preserves capture settings', async () => {
    const user = userEvent.setup()
    statsMock.stats = [
      {
        id: 'video',
        peerId: 'peer',
        width: 1920,
        height: 1080,
        fps: 60,
        bitrateKbps: 2400,
        bytes: 1048576,
        bufferMs: 0,
        rttMs: null,
        jitterMs: null,
        lossPct: 0,
        droppedFrames: null,
        codec: 'VP9',
        limitation: 'bandwidth',
      },
    ]

    render(<LiveTransmissionInfo {...baseProps} />)
    await user.click(screen.getByRole('button', { name: 'Informações da transmissão' }))

    for (const value of ['1920 × 1080', '60 FPS', '2.4 Mbps', '1 MB', 'Fila de envio', '0 ms', 'VP9', 'Rede', 'Envio para Pessoa']) {
      expect(screen.getByText(value)).toBeDefined()
    }
    expect(screen.getAllByText('—').length).toBeGreaterThanOrEqual(2)

    await user.click(screen.getByRole('button', { name: 'Resolução e FPS' }))
    expect(baseProps.onOpenSettings).toHaveBeenCalledOnce()
    expect(screen.queryByRole('region', { name: 'Estatísticas da transmissão' })).toBeNull()
  })

  it('shows received bitrate and playback buffer for viewers without local capture settings', async () => {
    const user = userEvent.setup()
    statsMock.stats = [
      {
        id: 'remote',
        peerId: 'peer',
        width: null,
        height: null,
        fps: null,
        bitrateKbps: null,
        bytes: null,
        bufferMs: 20,
        rttMs: null,
        jitterMs: null,
        lossPct: null,
        droppedFrames: 2,
        codec: null,
        freezeCount: 6,
        freezeDurationSec: 7.4,
      },
    ]

    render(<LiveTransmissionInfo {...baseProps} local={false} peerName="Pessoa" />)
    await user.click(screen.getByRole('button', { name: 'Informações da transmissão' }))

    expect(screen.getByText('Bitrate recebido')).toBeDefined()
    expect(screen.getByText('Buffer de reprodução')).toBeDefined()
    expect(screen.getByText('20 ms')).toBeDefined()
    expect(screen.getByText('Quadros descartados')).toBeDefined()
    expect(screen.getByText('Congelamentos')).toBeDefined()
    expect(screen.getByText('6')).toBeDefined()
    expect(screen.getByText('Tempo congelado')).toBeDefined()
    expect(screen.getByText('7.4 s')).toBeDefined()
    expect(screen.queryByText('Resolução e FPS')).toBeNull()
  })

  it('closes on Escape (restoring focus) and on outside click', async () => {
    const user = userEvent.setup()
    render(
      <div>
        <button type="button">Fora</button>
        <LiveTransmissionInfo {...baseProps} />
      </div>
    )

    const trigger = screen.getByRole('button', { name: 'Informações da transmissão' })
    await user.click(trigger)
    expect(screen.getByRole('region', { name: 'Estatísticas da transmissão' })).toBeDefined()

    await user.keyboard('{Escape}')
    expect(screen.queryByRole('region', { name: 'Estatísticas da transmissão' })).toBeNull()
    expect(document.activeElement).toBe(trigger)

    await user.click(trigger)
    expect(screen.getByRole('region', { name: 'Estatísticas da transmissão' })).toBeDefined()
    await user.click(screen.getByRole('button', { name: 'Fora' }))
    expect(screen.queryByRole('region', { name: 'Estatísticas da transmissão' })).toBeNull()
  })

  it('portals inside portalContainer and isolates first Escape from window dialog listeners', async () => {
    const user = userEvent.setup()
    const onWindowEscape = vi.fn()

    function TheaterHarness() {
      const [container, setContainer] = useState<HTMLDivElement | null>(null)
      return (
        <div ref={setContainer} role="dialog" aria-label="Transmissão em tela cheia">
          <LiveTransmissionInfo {...baseProps} portalContainer={container} />
        </div>
      )
    }

    const listener = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onWindowEscape()
    }
    window.addEventListener('keydown', listener)
    try {
      render(<TheaterHarness />)
      const dialog = screen.getByRole('dialog', { name: 'Transmissão em tela cheia' })
      await user.click(screen.getByRole('button', { name: 'Informações da transmissão' }))

      const panel = screen.getByRole('region', { name: 'Estatísticas da transmissão' })
      expect(dialog.contains(panel)).toBe(true)

      await user.keyboard('{Escape}')
      expect(screen.queryByRole('region', { name: 'Estatísticas da transmissão' })).toBeNull()
      expect(onWindowEscape).not.toHaveBeenCalled()

      await user.keyboard('{Escape}')
      expect(onWindowEscape).toHaveBeenCalledTimes(1)
    } finally {
      window.removeEventListener('keydown', listener)
    }
  })
})
