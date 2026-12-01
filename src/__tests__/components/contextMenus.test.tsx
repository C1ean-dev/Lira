// @vitest-environment jsdom
import React from 'react'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

vi.mock('../../data/nativeAssets.json', () => ({ default: { categories: [], assets: [] } }))
vi.mock('../../p2p/PeerManager', () => ({ PeerManager: { getInstance: () => ({}) } }))
vi.mock('../../media/MediaManager', () => ({ MediaManager: { getInstance: () => ({ setDjVolume: vi.fn() }) } }))
vi.mock('../../store/useMapStore', () => ({ useMapStore: (select: any) => select({ mapData: { zones: [] } }) }))
vi.mock('../../store/useNetworkQualityStore', () => ({
  useUserNetworkQuality: () => ({ rating: 'good', pingMs: 10, lossPct: 0 }),
}))
vi.mock('../../store/useMediaStore', async () => {
  const actual = await vi.importActual<typeof import('../../store/useMediaStore')>('../../store/useMediaStore')
  return {
    ...actual,
    useMediaStore: Object.assign((select: any) => select(actual.useMediaStore.getState()), actual.useMediaStore),
  }
})

import { ChatContextMenu, ChatMenuItem } from '../../components/chat/ChatContextMenu'
import { ChatUserContextMenu } from '../../components/chat/ChatUserContextMenu'
import { ParticipantContextMenu } from '../../components/grid/ParticipantContextMenu'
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

const originalMediaState = useMediaStore.getState()

afterEach(() => {
  cleanup()
  useMediaStore.setState(originalMediaState)
})

describe('Context menus jsdom integration', () => {
  describe('ChatContextMenu', () => {
    const items: ChatMenuItem[] = [
      { id: 'message', label: 'Enviar mensagem' },
      { id: 'invite', label: 'Convidar (indisponível)', disabled: true },
    ]

    it('mounts into document.body via portal, executes enabled items, and ignores disabled items', async () => {
      const user = userEvent.setup()
      const onSelect = vi.fn()
      const onClose = vi.fn()

      render(
        <div data-testid="chat-root">
          <ChatContextMenu
            x={80}
            y={90}
            title="Canal Geral"
            items={items}
            onSelect={onSelect}
            onClose={onClose}
          />
        </div>
      )

      const root = screen.getByTestId('chat-root')
      const menu = screen.getByRole('menu')
      expect(document.body.contains(menu)).toBe(true)
      expect(root.contains(menu)).toBe(false)

      await user.click(screen.getByRole('menuitem', { name: 'Convidar (indisponível)' }))
      expect(onSelect).not.toHaveBeenCalled()
      expect(onClose).not.toHaveBeenCalled()

      await user.click(screen.getByRole('menuitem', { name: 'Enviar mensagem' }))
      expect(onSelect).toHaveBeenCalledWith('message')
      expect(onClose).toHaveBeenCalledTimes(1)
    })

    it('closes on Escape and on outside click', async () => {
      const user = userEvent.setup()
      const onClose = vi.fn()

      render(
        <div>
          <button type="button">Fora</button>
          <ChatContextMenu x={50} y={50} title="Bob" items={items} onSelect={vi.fn()} onClose={onClose} />
        </div>
      )

      await user.keyboard('{Escape}')
      expect(onClose).toHaveBeenCalledTimes(1)

      onClose.mockClear()
      await user.click(screen.getByRole('button', { name: 'Fora' }))
      expect(onClose).toHaveBeenCalledTimes(1)
    })
  })

  describe('ChatUserContextMenu', () => {
    it('mounts into document.body, preserves prior focus for selection copy, and invokes actions', async () => {
      const user = userEvent.setup()
      const onAddFriend = vi.fn()
      const onCopySelection = vi.fn()
      const onClose = vi.fn()

      const { rerender } = render(
        <div data-testid="user-root">
          <input aria-label="Mensagem selecionada" />
        </div>
      )

      const input = screen.getByLabelText('Mensagem selecionada')
      input.focus()
      expect(document.activeElement).toBe(input)

      rerender(
        <div data-testid="user-root">
          <input aria-label="Mensagem selecionada" />
          <ChatUserContextMenu
            x={100}
            y={120}
            name="Alice"
            friendState="can-add"
            onAddFriend={onAddFriend}
            onRemoveFriend={vi.fn()}
            onCopySelection={onCopySelection}
            onClose={onClose}
          />
        </div>
      )

      const root = screen.getByTestId('user-root')
      const menu = screen.getByRole('menu')
      expect(document.body.contains(menu)).toBe(true)
      expect(root.contains(menu)).toBe(false)
      expect(document.activeElement).toBe(input)

      await user.click(screen.getByRole('menuitem', { name: 'Copiar seleção' }))
      expect(onCopySelection).toHaveBeenCalledTimes(1)
      expect(onClose).toHaveBeenCalledTimes(1)

      onClose.mockClear()
      await user.click(screen.getByRole('menuitem', { name: 'Adicionar aos amigos' }))
      expect(onAddFriend).toHaveBeenCalledTimes(1)
      expect(onClose).toHaveBeenCalledTimes(1)
    })

    it('closes on Escape and on outside click', async () => {
      const user = userEvent.setup()
      const onClose = vi.fn()

      render(
        <div>
          <button type="button">Fora</button>
          <ChatUserContextMenu
            x={40}
            y={60}
            name="Bob"
            friendState="can-add"
            onAddFriend={vi.fn()}
            onRemoveFriend={vi.fn()}
            onCopyName={vi.fn()}
            onClose={onClose}
          />
        </div>
      )

      await user.keyboard('{Escape}')
      expect(onClose).toHaveBeenCalledTimes(1)

      onClose.mockClear()
      await user.click(screen.getByRole('button', { name: 'Fora' }))
      expect(onClose).toHaveBeenCalledTimes(1)
    })
  })

  describe('ParticipantContextMenu', () => {
    const remoteUser = { id: 'peer-1', name: 'Carlos', stream: null }

    it('mounts into document.body via portal and keeps menu open when adjusting internal volume preset', async () => {
      const user = userEvent.setup()
      const onClose = vi.fn()
      useMediaStore.setState({ participantVolumes: { 'peer-1': 100 } })

      render(
        <div data-testid="grid-root">
          <button type="button">Fora</button>
          <ParticipantContextMenu user={remoteUser} x={100} y={100} onClose={onClose} />
        </div>
      )

      const root = screen.getByTestId('grid-root')
      const title = screen.getByText('Carlos')
      expect(document.body.contains(title)).toBe(true)
      expect(root.contains(title)).toBe(false)

      await user.click(screen.getByRole('button', { name: '200%' }))
      expect(useMediaStore.getState().participantVolumes['peer-1']).toBe(200)
      expect(onClose).not.toHaveBeenCalled()

      await user.keyboard('{Escape}')
      expect(onClose).toHaveBeenCalledTimes(1)

      onClose.mockClear()
      await user.click(screen.getByRole('button', { name: 'Fora' }))
      expect(onClose).toHaveBeenCalledTimes(1)
    })
  })
})
