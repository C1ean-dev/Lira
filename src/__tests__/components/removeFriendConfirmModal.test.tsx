// @vitest-environment jsdom
import React from 'react'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import { RemoveFriendConfirmModal } from '../../components/RemoveFriendConfirmModal'
import { useGameStore } from '../../store/useGameStore'
import { canManageZoneSettings } from '../../utils/roomPermissions'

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

beforeEach(() => {
  useGameStore.setState({
    friends: ['bruno-id'],
    friendProfiles: { 'bruno-id': { id: 'bruno-id', name: 'Bruno', lastSeen: 0 } },
  })
})

afterEach(() => {
  cleanup()
  useGameStore.setState({ friends: [], friendProfiles: {} })
})

describe('RemoveFriendConfirmModal (C3)', () => {
  it('cancelar preserva a amizade e fecha', async () => {
    const user = userEvent.setup()
    const onClose = vi.fn()
    render(
      <RemoveFriendConfirmModal
        friendToRemove={{ key: 'bruno-id', name: 'Bruno' }}
        onClose={onClose}
      />
    )

    expect(screen.getByText('Remover Bruno dos amigos?')).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Cancelar' }))

    expect(onClose).toHaveBeenCalledTimes(1)
    expect(useGameStore.getState().friends).toEqual(['bruno-id'])
  })

  it('confirmar remove o amigo e fecha', async () => {
    const user = userEvent.setup()
    const onClose = vi.fn()
    render(
      <RemoveFriendConfirmModal
        friendToRemove={{ key: 'bruno-id', name: 'Bruno' }}
        onClose={onClose}
      />
    )

    await user.click(screen.getByRole('button', { name: 'Sim, Remover' }))

    expect(onClose).toHaveBeenCalledTimes(1)
    expect(useGameStore.getState().friends).toEqual([])
    expect(useGameStore.getState().friendProfiles).toEqual({})
  })

  it('sem amigo pendente não renderiza diálogo', () => {
    render(<RemoveFriendConfirmModal friendToRemove={null} onClose={() => {}} />)
    expect(screen.queryByRole('dialog')).toBeNull()
  })
})

describe('canManageZoneSettings (C8)', () => {
  it('host em sala conectada pode gerenciar', () => {
    expect(canManageZoneSettings({ roomId: 'ROOM-1', connectionHostId: 'host-1', isHost: true })).toBe(true)
  })

  it('convidado em sala conectada não pode gerenciar', () => {
    expect(canManageZoneSettings({ roomId: 'ROOM-1', connectionHostId: 'host-1', isHost: false })).toBe(false)
    expect(canManageZoneSettings({ roomId: null, connectionHostId: 'host-1', isHost: false })).toBe(false)
    expect(canManageZoneSettings({ roomId: 'ROOM-1', connectionHostId: null, isHost: false })).toBe(false)
  })

  it('espaço local/offline continua gerenciável pelo dono', () => {
    expect(canManageZoneSettings({ roomId: null, connectionHostId: null, isHost: false })).toBe(true)
  })
})
