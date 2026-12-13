import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { OnlineUsersMenu } from '../../components/OnlineUsersMenu'
import { useGameStore } from '../../store/useGameStore'

vi.mock('../../components/common/PlayerAvatar', () => ({ PlayerAvatar: () => <span /> }))
const controls = vi.hoisted(() => ({ index: 0, pending: null as string | null, failure: null as string | null }))
vi.mock('react', async importOriginal => {
  const actual = await importOriginal<typeof import('react')>()
  const useState = (initial: any) => {
    const slot = controls.index++
    // Slots = ordem dos useState em OnlineUsersMenuInner: 2 selectedUserMenuId,
    // 6 transferTargetId, 7 transferError (5 é friendToRemove, do C3).
    const value = slot === 2 ? Object.keys(useGameStore.getState().remotePlayers)[0]
      : slot === 6 ? controls.pending : slot === 7 ? controls.failure : typeof initial === 'function' ? initial() : initial
    return [value, vi.fn()]
  }
  return { ...actual, useState, default: { ...actual.default, useState } }
})
vi.mock('../../store/useGameStore', async importOriginal => {
  const actual = await importOriginal<typeof import('../../store/useGameStore')>()
  const hook = Object.assign((selector?: (state: ReturnType<typeof actual.useGameStore.getState>) => unknown) =>
    selector ? selector(actual.useGameStore.getState()) : actual.useGameStore.getState(), actual.useGameStore)
  return { ...actual, useGameStore: hook }
})
const HOST = 'lira-ROOM-host'
const TARGET = 'lira-ROOM-peer-target'
const original = useGameStore.getState()

beforeEach(() => {
  vi.spyOn(console, 'debug').mockImplementation(() => {})
  controls.pending = null; controls.failure = null
  const base = { ...original.localPlayer, x: 0, y: 0, isHost: false, role: 'member' as const }
  useGameStore.setState({
    isOnlineUsersOpen: true, isHost: true, connectionHostId: HOST, hostTransferAvailable: true,
    localPlayer: { ...base, id: HOST, gameId: 'host', name: 'Ana', isHost: true, role: 'host' },
    remotePlayers: { [TARGET]: { ...base, id: TARGET, gameId: 'target', name: 'Target' } },
  })
})
afterEach(() => { useGameStore.setState(original); vi.restoreAllMocks() })
const render = () => { controls.index = 0; return renderToStaticMarkup(<OnlineUsersMenu />) }
const transferButton = (html: string) => (html.match(/<button\b[^>]*>.*?<\/button>/gs) || []).find(button => /Tornar Host|Transferindo|Host Ativo/.test(button))!

describe('manual host transfer controls', () => {
  it('requires being the active host to offer a manual transfer', () => {
    useGameStore.setState({ isHost: false })
    expect(transferButton(render())).toBeUndefined()
  })

  it('disables the transfer with an explanation while the room is not eligible', () => {
    useGameStore.setState({ hostTransferAvailable: false })
    const button = transferButton(render())
    expect(button).toContain('disabled=""')
    expect(button).toContain('conexão segura')
  })

  it('shows the pending transfer without announcing an active host or allowing duplicate requests', () => {
    controls.pending = TARGET
    const html = render()
    const button = transferButton(html)
    expect(button).toContain('Transferindo')
    expect(button).toContain('disabled=""')
    expect(html).not.toContain('Host Ativo')
  })

  it('shows a failed transfer and keeps the original host indicator', () => {
    controls.failure = 'O participante não confirmou a transferência.'
    const html = render()
    expect(html).toContain('role="alert"')
    expect(html).toContain(controls.failure)
    expect(transferButton(html)).toContain('Tornar Host')
    expect(html).not.toContain('Host Ativo')
  })

  it('shows a single Host badge', () => {
    const html = render()
    expect(html.match(/>Host<\//g)).toHaveLength(1)
    expect(html).not.toContain('>Dono<')
    expect(html).not.toContain('Host de Conexão')
  })
})
