import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { LobbyModal } from '../../components/LobbyModal'
import { PeerManager } from '../../p2p/PeerManager'
import { MediaManager } from '../../media/MediaManager'
import { useGameStore } from '../../store/useGameStore'
import { encodeAllInvite, encodeLanInvite } from '../../p2p/directInvite'
import { FriendsPresenceService } from '../../services/friendsPresenceService'
import { lanProof } from '../p2p/lanFixture'
import { FriendsTab } from '../../components/lobby/FriendsTab'

const captured = vi.hoisted(() => ({ props: {} as any, state: [] as unknown[] }))
vi.mock('react', async importOriginal => {
  const actual = await importOriginal<typeof import('react')>()
  return { ...actual, useState: (initial: unknown) => {
    const [value, setValue] = actual.useState(initial === 'connect' ? 'available_rooms' : initial)
    return [value, (next: unknown) => { captured.state.push(next); setValue(next) }]
  } }
})
vi.mock('../../components/lobby/PublicRoomsTab', () => ({
  PublicRoomsTab: (props: unknown) => { captured.props = props; return null },
}))
vi.mock('../../store/useGameStore', async importOriginal => {
  const actual = await importOriginal<typeof import('../../store/useGameStore')>()
  return { ...actual, useGameStore: Object.assign(
    (selector?: (state: ReturnType<typeof actual.useGameStore.getState>) => unknown) =>
      selector ? selector(actual.useGameStore.getState()) : actual.useGameStore.getState(),
    actual.useGameStore,
  ) }
})

const originalGame = useGameStore.getState()
const message = 'Não foi possível estabelecer conexão com o anfitrião. A rede pode estar bloqueando a conexão.'

beforeEach(() => {
  captured.state = []
  useGameStore.setState({ localPlayer: { ...originalGame.localPlayer, name: 'Guest' } })
  vi.spyOn(PeerManager.getInstance(), 'joinRoom').mockRejectedValue(new Error(message))
  vi.spyOn(MediaManager.getInstance(), 'startMedia').mockResolvedValue(undefined)
  vi.spyOn(console, 'error').mockImplementation(() => {})
})
afterEach(() => { vi.restoreAllMocks(); useGameStore.setState(originalGame) })

describe('joining a space from the lobby', () => {
  it.each(['public room', 'LAN invitation'])('preserves the connection diagnosis for a %s', async entry => {
    const onJoined = vi.fn()
    renderToStaticMarkup(<LobbyModal onJoined={onJoined} onOpenAvatarCustomizer={() => {}} />)
    if (entry === 'public room') {
      await captured.props.handleJoinPublicRoom({ code: 'ROOM', name: 'Test space', hostId: lanProof.hostPeerId, hostKeyFp: 'a'.repeat(64) })
    } else {
      await captured.props.handleJoinByCode(encodeLanInvite({ ...lanProof, room: 'ROOM', host: '192.168.1.20' }))
    }
    expect(PeerManager.getInstance().joinRoom).toHaveBeenCalledOnce()
    expect(captured.state).toContain(message)
    expect(onJoined).not.toHaveBeenCalled()
  })

  it('requires an authenticated Hub entry or an invitation for a bare code', async () => {
    renderToStaticMarkup(<LobbyModal onJoined={vi.fn()} onOpenAvatarCustomizer={() => {}} />)
    await captured.props.handleJoinByCode('ROOM')
    expect(PeerManager.getInstance().joinRoom).not.toHaveBeenCalled()
    expect(captured.state).toContain('Cole um convite do anfitrião ou entre por uma sala autenticada no Hub.')
  })

  it('uses the authenticated invitation from a friend for a private room outside the Hub', async () => {
    const friend = 'u-bbbbbbbbbbbbbbbbbbbb'
    const invite = { version: 1 as const, room: 'ROOM-PRIVATE', signaling: 'render' as const, hostKeyFp: 'a'.repeat(64) }
    const request = vi.spyOn(FriendsPresenceService.getInstance(), 'requestRoomInvite').mockResolvedValue(encodeAllInvite(invite))
    const join = vi.spyOn(PeerManager.getInstance(), 'joinAllInvite').mockResolvedValue(undefined)
    const onJoined = vi.fn()
    renderToStaticMarkup(<LobbyModal onJoined={onJoined} onOpenAvatarCustomizer={() => {}} />)
    await captured.props.handleJoinByCode('ROOM-PRIVATE', friend)
    expect(request).toHaveBeenCalledWith(friend, 'ROOM-PRIVATE')
    expect(join).toHaveBeenCalledWith(invite, expect.any(Object))
    expect(onJoined).toHaveBeenCalledOnce()
  })

  it('exposes the friend entry rejection as an alert in the Friends tab', async () => {
    const reason = 'Seu amigo saiu desta sala.'
    vi.spyOn(FriendsPresenceService.getInstance(), 'requestRoomInvite').mockRejectedValue(new Error(reason))
    const onJoined = vi.fn()
    renderToStaticMarkup(<LobbyModal onJoined={onJoined} onOpenAvatarCustomizer={() => {}} />)
    await captured.props.handleJoinByCode('ROOM-PRIVATE', 'u-bbbbbbbbbbbbbbbbbbbb')
    expect(captured.state).toContain(reason)
    expect(PeerManager.getInstance().joinRoom).not.toHaveBeenCalled()
    expect(onJoined).not.toHaveBeenCalled()
    const html = renderToStaticMarkup(<FriendsTab onOpenChat={vi.fn()} onJoinRoom={vi.fn()} error={reason} />)
    expect(html).toMatch(/role="alert"[^>]*>Seu amigo saiu desta sala\./)
  })

  it('accepts a complete invitation without depending on the friend link', async () => {
    const invite = { version: 1 as const, room: 'ROOM-PRIVATE', signaling: 'render' as const, hostKeyFp: 'a'.repeat(64) }
    const join = vi.spyOn(PeerManager.getInstance(), 'joinAllInvite').mockResolvedValue(undefined)
    const onJoined = vi.fn()
    renderToStaticMarkup(<LobbyModal onJoined={onJoined} onOpenAvatarCustomizer={() => {}} />)
    await captured.props.handleJoinByCode(encodeAllInvite(invite), 'u-bbbbbbbbbbbbbbbbbbbb')
    expect(join).toHaveBeenCalledWith(invite, expect.any(Object))
    expect(onJoined).toHaveBeenCalledOnce()
  })
})
