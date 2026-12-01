// @vitest-environment jsdom
import React from 'react'
import { afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { CustomAsset } from '../../types/customAsset'

const mocks = vi.hoisted(() => ({ send: vi.fn() }))

vi.mock('../../p2p/PeerManager', () => ({ PeerManager: { getInstance: () => ({ sendPlayerUpdate: mocks.send }) } }))

import { AvatarAnimationsButton } from '../../components/AvatarAnimationsButton'
import { useGameStore } from '../../store/useGameStore'
import { useCustomAssetsStore } from '../../store/useCustomAssetsStore'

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
const initialAssets = useCustomAssetsStore.getState()

beforeEach(() => {
  mocks.send.mockClear()
  useGameStore.setState({
    ...initialGame,
    localPlayer: {
      ...initialGame.localPlayer,
      avatar: { ...initialGame.localPlayer.avatar, customAvatarId: 'hero', otherType: 'none' },
      activityAnimation: 'none',
    },
  })
  useCustomAssetsStore.setState({
    ...initialAssets,
    customAssets: [{ id: 'hero', type: 'avatar', activityAnimations: { sleep: ['sleep'], yawn: ['yawn'] } } as CustomAsset],
  })
})

afterEach(() => {
  cleanup()
  useGameStore.setState(initialGame)
  useCustomAssetsStore.setState(initialAssets)
})

it('opens a line-icon button with every available animation, selects an action and can stop it', async () => {
  const user = userEvent.setup()
  render(<AvatarAnimationsButton />)

  const trigger = screen.getByRole('button', { name: 'Animações do personagem' })
  expect(trigger.querySelector('svg')).not.toBeNull()
  expect(trigger.getAttribute('aria-expanded')).toBe('false')

  await user.click(trigger)
  expect(trigger.getAttribute('aria-expanded')).toBe('true')
  expect(screen.getByText('Dormir')).toBeDefined()
  expect(screen.getByText('Bocejar')).toBeDefined()

  await user.click(screen.getByRole('button', { name: 'Dormir' }))
  expect(useGameStore.getState().localPlayer.activityAnimation).toBe('sleep')
  expect(mocks.send).toHaveBeenLastCalledWith({
    activityAnimation: 'sleep',
    activityAnimationStartedAt: expect.any(Number),
  })
  expect(trigger.getAttribute('aria-expanded')).toBe('false')

  await user.click(trigger)
  await user.click(screen.getByRole('button', { name: 'Parar animação' }))
  expect(useGameStore.getState().localPlayer.activityAnimation).toBe('none')
})

it('updates the open list when animations or the selected character change', async () => {
  const user = userEvent.setup()
  render(<AvatarAnimationsButton />)

  await user.click(screen.getByRole('button', { name: 'Animações do personagem' }))
  expect(screen.queryByText('Acenar')).toBeNull()

  useCustomAssetsStore.setState({
    customAssets: [
      {
        id: 'hero',
        type: 'avatar',
        activityAnimations: { sleep: ['sleep'], yawn: ['yawn'], acenar: ['wave'] },
      } as CustomAsset,
    ],
  })
  expect(await screen.findByText('Acenar')).toBeDefined()

  useGameStore.setState({
    localPlayer: {
      ...useGameStore.getState().localPlayer,
      avatar: { ...useGameStore.getState().localPlayer.avatar, customAvatarId: 'missing' },
    },
  })
  expect(await screen.findByText('Este personagem ainda não tem animações.')).toBeDefined()
  expect(screen.queryByText('Dormir')).toBeNull()
})

it('closes with Escape or an outside click via portal', async () => {
  const user = userEvent.setup()
  render(
    <div data-testid="animations-root">
      <button type="button">Fora</button>
      <AvatarAnimationsButton />
    </div>
  )

  const root = screen.getByTestId('animations-root')
  const trigger = screen.getByRole('button', { name: 'Animações do personagem' })

  await user.click(trigger)
  const panel = screen.getByRole('dialog', { name: 'Escolher animação do personagem' })
  expect(document.body.contains(panel)).toBe(true)
  expect(root.contains(panel)).toBe(false)

  await user.keyboard('{Escape}')
  expect(trigger.getAttribute('aria-expanded')).toBe('false')
  expect(screen.queryByRole('dialog', { name: 'Escolher animação do personagem' })).toBeNull()
  expect(document.activeElement).toBe(trigger)

  await user.click(trigger)
  expect(screen.getByRole('dialog', { name: 'Escolher animação do personagem' })).toBeDefined()
  await user.click(screen.getByRole('button', { name: 'Fora' }))
  expect(trigger.getAttribute('aria-expanded')).toBe('false')
})

it('shows plain animation labels without decorative emoji prefixes and uses a line icon for stop', async () => {
  const user = userEvent.setup()
  useCustomAssetsStore.setState({
    customAssets: [
      {
        id: 'hero',
        type: 'avatar',
        activityAnimations: { sleep: ['sleep'], yawn: ['yawn'], custom: ['wave'] },
        activityAnimationNames: { custom: 'Minha animação' },
      } as CustomAsset,
    ],
  })

  render(<AvatarAnimationsButton />)
  await user.click(screen.getByRole('button', { name: 'Animações do personagem' }))

  const panel = screen.getByRole('dialog', { name: 'Escolher animação do personagem' })
  const rows = Array.from(panel.querySelectorAll('button[data-animation]'))
  expect(rows).toHaveLength(3)
  for (const row of rows) {
    expect(row.querySelector('[aria-hidden="true"]')).toBeNull()
  }
  expect(screen.getByText('Minha animação')).toBeDefined()
  expect(screen.getByRole('button', { name: 'Parar animação' }).querySelector('svg')).not.toBeNull()
})
