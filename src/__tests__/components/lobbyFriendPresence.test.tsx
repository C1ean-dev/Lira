// @vitest-environment jsdom
import React from 'react'
import { afterEach, expect, it, vi } from 'vitest'
import { act, cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { LobbyModal } from '../../components/LobbyModal'
import { FriendsPresenceService } from '../../services/friendsPresenceService'
import { PublicRoomsService } from '../../services/publicRoomsService'
import { useGameStore } from '../../store/useGameStore'

const initialGame = useGameStore.getState()

afterEach(() => {
  cleanup()
  FriendsPresenceService.getInstance().destroy()
  useGameStore.setState(initialGame)
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

it('only offers entry for a present friend while the same space remains published', async () => {
  const user = userEvent.setup()
  const room = {
    id: 'room-42', code: 'ROOM-42', name: 'Vila friends', hostName: 'Aka', hostId: 'room-42-host',
    playerCount: 1, maxPlayers: 20, isServerPublished: true, color: '#4c6ef5',
    createdAt: Date.now(), lastHeartbeat: Date.now(),
  }
  vi.spyOn(PublicRoomsService, 'getInstance').mockReturnValue({
    getRooms: () => [room],
    subscribe: (listener) => { listener([room]); return () => {} },
  } as PublicRoomsService)

  const profiles = ['Ann', 'Ann', 'Aka', 'Raridade', 'Aravon'].map((name, index) => ({
    id: 'u-' + String(index).repeat(20), name, lastSeen: Date.now() - 60000,
    lastRoomCode: room.code, lastRoomName: room.name,
  }))
  useGameStore.setState({
    friends: profiles.map(p => p.id),
    friendProfiles: Object.fromEntries(profiles.map(p => [p.id, p])),
    roomId: null,
  })
  const current = {
    userId: profiles[3].id, name: profiles[3].name, inRoom: true,
    roomCode: room.code, roomName: room.name, lastHeartbeat: Date.now(),
  }
  const lobby = { userId: profiles[4].id, name: profiles[4].name, inRoom: false, lastHeartbeat: Date.now() }
  const broadcastPresence = vi.fn().mockResolvedValue([current, lobby])
  vi.stubGlobal('electronAPI', { broadcastPresence })
  const service = FriendsPresenceService.getInstance()
  await service.sendHeartbeat()

  render(<LobbyModal onJoined={vi.fn()} onOpenAvatarCustomizer={vi.fn()} />)
  const home = screen.getByRole('tab', { name: /Amigos.*Lira/ })
  expect(home.getAttribute('aria-selected')).toBe('true')
  expect(screen.getByRole('region', { name: 'Ativos agora' })).toBeTruthy()
  expect(screen.queryByText('Offline (3)')).toBeNull()
  await user.click(screen.getByRole('button', { name: 'Todos' }))
  expect(screen.getAllByRole('button', { name: 'Entrar' })).toHaveLength(1)
  expect(screen.getByText('Online Agora (2)')).toBeTruthy()
  expect(screen.getByText('Offline (3)')).toBeTruthy()
  expect(screen.getByText('No Lobby / Tela Inicial')).toBeTruthy()
  await user.type(screen.getByPlaceholderText('Buscar amigos por nome ou sala...'), 'Raridade')
  expect(screen.getByTitle('Entrar na sala "Vila friends"')).toBeTruthy()
  await user.click(screen.getByRole('button', { name: 'Chat' }))
  const chat = within(screen.getByRole('region', { name: /Conversa direta com Raridade/ }))
  expect(chat.getByRole('button', { name: 'Entrar na Sala' })).toBeTruthy()

  // Ignore stale room fields when a friend explicitly reports being in the lobby.
  broadcastPresence.mockResolvedValue([lobby, { ...current, inRoom: false, lastHeartbeat: current.lastHeartbeat + 1 }])
  await act(async () => { await service.sendHeartbeat() })
  expect(chat.getByText('No Lobby / Tela Inicial')).toBeTruthy()
  expect(chat.queryByRole('button', { name: 'Entrar na Sala' })).toBeNull()
  expect(screen.queryByTitle('Entrar na sala "Vila friends"')).toBeNull()
  await user.click(screen.getByRole('button', { name: 'Mensagem para Aravon' }))
  expect(screen.getByPlaceholderText('Mensagem para Aravon...')).toBeTruthy()
  await user.click(home)
  expect(screen.queryByPlaceholderText('Mensagem para Aravon...')).toBeNull()
  expect(screen.getByPlaceholderText<HTMLInputElement>('Buscar amigos por nome ou sala...').value).toBe('')
  expect(screen.queryByText('Offline (3)')).toBeNull()
})
