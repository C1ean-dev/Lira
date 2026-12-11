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
import { PublicRoomsService } from '../../services/publicRoomsService'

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

  it('waits for the signed Hub announcement and explains when the room is gone', async () => {
    vi.useFakeTimers()
    try {
      vi.spyOn(PublicRoomsService, 'getInstance').mockReturnValue(
        { refresh: vi.fn(), getRooms: () => [] } as any)
      renderToStaticMarkup(<LobbyModal onJoined={vi.fn()} onOpenAvatarCustomizer={() => {}} />)
      const joining = captured.props.handleJoinByCode('ROOM')
      await vi.advanceTimersByTimeAsync(12500)
      await joining
      expect(PeerManager.getInstance().joinRoom).not.toHaveBeenCalled()
      expect(captured.state).toContain(
        'Não encontramos esta sala pública no Hub. Ela pode ter fechado ou ficado privada; peça um novo link ou convite ao anfitrião.')
    } finally {
      vi.useRealTimers()
    }
  })

  it('joins by bare code once the signed announcement reaches the Hub list', async () => {
    vi.useFakeTimers()
    try {
      const room = { code: 'ROOM', hostId: 'lira-ROOM-host', hostKeyFp: 'a'.repeat(64) }
      let calls = 0
      vi.spyOn(PublicRoomsService, 'getInstance').mockReturnValue(
        { refresh: vi.fn(), getRooms: () => (++calls > 2 ? [room] : []) } as any)
      const join = vi.spyOn(PeerManager.getInstance(), 'joinRoom').mockResolvedValue(undefined as any)
      const onJoined = vi.fn()
      renderToStaticMarkup(<LobbyModal onJoined={onJoined} onOpenAvatarCustomizer={() => {}} />)
      const joining = captured.props.handleJoinByCode('ROOM')
      await vi.advanceTimersByTimeAsync(2000)
      await joining
      expect(join).toHaveBeenCalledWith('ROOM', expect.any(Object), 0, undefined, false, room.hostKeyFp, room.hostId)
      expect(onJoined).toHaveBeenCalledOnce()
    } finally {
      vi.useRealTimers()
    }
  })

  it('resolves a short public-room link before joining', async () => {
    const room = { code: 'ROOM-42', hostId: 'lira-ROOM-42-host', hostKeyFp: 'b'.repeat(64) }
    vi.spyOn(PublicRoomsService, 'getInstance').mockReturnValue(
      { refresh: vi.fn(), getRooms: () => [room] } as any)
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ code: 'ROOM-42' }), { status: 200 })))
    const join = vi.spyOn(PeerManager.getInstance(), 'joinRoom').mockResolvedValue(undefined as any)
    const onJoined = vi.fn()
    try {
      renderToStaticMarkup(<LobbyModal onJoined={onJoined} onOpenAvatarCustomizer={() => {}} />)
      await captured.props.handleJoinByCode('https://p01--lira--tj9yvq5j5cgs.code.run/r/yq7rsknPxO')
      expect(join).toHaveBeenCalledWith('ROOM-42', expect.any(Object), 0, undefined, false, room.hostKeyFp, room.hostId)
      expect(onJoined).toHaveBeenCalledOnce()
    } finally {
      vi.unstubAllGlobals()
    }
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
