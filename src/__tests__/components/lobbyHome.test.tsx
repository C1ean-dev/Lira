// @vitest-environment jsdom
import React from 'react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { App } from '../../App'
import { AudioSettingsModal } from '../../components/AudioSettingsModal'
import { LobbyModal } from '../../components/LobbyModal'
import { createEmptyWorkspace } from '../../editor/templates'
import { useGameStore } from '../../store/useGameStore'
import { SHORT_ROOM_LINK_BASE } from '../../utils/spaceInviteLink'
import { getLocalDmChannelId, useChatStore } from '../../store/useChatStore'
import { useMediaStore } from '../../store/useMediaStore'
import { useMapStore } from '../../store/useMapStore'
import { useSavedSpacesStore } from '../../store/useSavedSpacesStore'
import { useProfileModalStore } from '../../store/useProfileModalStore'
import { useLobbyLayoutStore } from '../../store/useLobbyLayoutStore'
import { PublicRoomsService } from '../../services/publicRoomsService'
import { FriendsPresenceService } from '../../services/friendsPresenceService'
import { MediaManager } from '../../media/MediaManager'
import { PeerManager } from '../../p2p/PeerManager'
import * as avatarUtils from '../../utils/avatarUtils'

vi.mock('../../components/MapViewport', () => ({ MapViewport: () => <div data-testid="map" /> }))
vi.mock('../../components/MiniCallOverlay', () => ({ MiniCallOverlay: () => <div data-testid="call" /> }))
vi.mock('../../components/collaboration/WhiteboardPanel', () => ({ WhiteboardPanel: () => null }))
vi.mock('../../services/updateScheduler', () => ({ startAutoUpdateChecks: vi.fn() }))
vi.mock('../../services/bots/digimonRuntime', () => ({ startDigibotCallLoop: vi.fn() }))
vi.mock('../../services/callNotificationService', () => ({
  callNotificationService: { init: vi.fn(), clearNotification: vi.fn() },
}))

const game = useGameStore.getState()
const chat = useChatStore.getState()
const media = useMediaStore.getState()
const spaces = useSavedSpacesStore.getState()
const map = useMapStore.getState()
const room = {
  id: 'a', name: 'Café', code: 'CAFE', hostName: 'Bia', hostId: 'host', hostKeyFp: 'a'.repeat(64),
  playerCount: 1, maxPlayers: 8, color: '#abcdef', createdAt: 1, lastHeartbeat: Date.now(),
}
const button = (name: string) => screen.getByRole('button', { name })

beforeEach(() => {
  useGameStore.setState({ localPlayer: { ...game.localPlayer, name: 'Ana' }, roomId: null })
  useSavedSpacesStore.setState({ savedSpaces: [{
    id: 's', roomCode: 'LOFT', name: 'Loft', createdAt: 1, updatedAt: 1,
    mapLoaded: true, mapData: createEmptyWorkspace(),
  }] })
  vi.spyOn(PublicRoomsService, 'getInstance').mockReturnValue({
    subscribe: listener => { listener([room]); return () => {} },
    getRooms: () => [room], refresh: vi.fn(),
    subscribeBrokerStatus: () => () => {}, getRoomPublicationServers: () => [],
    getBrokerStatus: () => 'connected', getBrokerServerHost: () => null, getBrokerServers: () => [],
  } as PublicRoomsService)
  vi.spyOn(FriendsPresenceService.getInstance(), 'connectFriendsNetwork').mockImplementation(() => {})
  vi.spyOn(MediaManager.getInstance(), 'startMedia').mockResolvedValue(null)
  vi.spyOn(PeerManager.getInstance(), 'joinRoom').mockImplementation(async () => {
    useGameStore.setState({ roomId: room.code, roomName: room.name })
  })
  vi.spyOn(PeerManager.getInstance(), 'createRoom').mockResolvedValue('LOFT')
})

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  useProfileModalStore.getState().closeProfile()
  useLobbyLayoutStore.getState().setLayout('modern')
  localStorage.removeItem('lira-lobby-layout')
  useMediaStore.setState(media)
  useGameStore.setState(game)
  useChatStore.setState(chat)
  useSavedSpacesStore.setState(spaces)
  useMapStore.setState(map)
})

it('lists public rooms before saved spaces and joins the selected saved map with the chosen mic state', async () => {
  const user = userEvent.setup()
  const joined = vi.fn()
  render(<LobbyModal onJoined={joined} onOpenAvatarCustomizer={vi.fn()} />)
  const available = button('Entrar em Café')
  const saved = button('Abrir sala salva Loft')
  expect(available.compareDocumentPosition(saved) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  await user.click(button('Ativar microfone'))
  await user.click(saved)
  await waitFor(() => expect(joined).toHaveBeenCalledOnce())
  expect(joined).toHaveBeenCalledWith('chat')
  expect(MediaManager.getInstance().startMedia).not.toHaveBeenCalled()
  expect(PeerManager.getInstance().createRoom).toHaveBeenCalledWith(
    expect.any(String), expect.objectContaining({ isMuted: false, chatOnly: true }), expect.objectContaining({ roomName: 'Loft' }),
  )
})

it('opens the rail room with live chat and people, then enters the world without joining twice', async () => {
  const user = userEvent.setup()
  const update = vi.spyOn(PeerManager.getInstance(), 'sendPlayerUpdate').mockImplementation(() => {})
  render(<App />)
  await user.click(button('Entrar em Café'))
  await screen.findByRole('button', { name: 'Entrar no mundo' }, { timeout: 10000 })
  expect(screen.getByText('Chat & Canais')).toBeTruthy()
  expect(screen.queryByTestId('map')).toBeNull()
  expect(screen.queryByTestId('call')).toBeNull()
  expect(useGameStore.getState().localPlayer.chatOnly).toBe(true)
  expect(PeerManager.getInstance().joinRoom).toHaveBeenCalledWith('CAFE',
    expect.objectContaining({ chatOnly: true }), 0, undefined, false, room.hostKeyFp, room.hostId)
  act(() => {
    useGameStore.getState().setRemotePlayer({ ...game.localPlayer, id: 'bia', name: 'Bia', gameId: 'bia' })
    useChatStore.getState().addMessage({
      id: 'welcome', senderId: 'bia', senderName: 'Bia', channelId: 'general',
      content: 'Bem-vinda ao Café!', timestamp: Date.now(),
    })
  })
  expect(screen.getByTitle('Bia está neste espaço')).toBeTruthy()
  expect(screen.getByText('Bem-vinda ao Café!')).toBeTruthy()
  fireEvent.keyDown(window, { key: 'c' })
  expect(screen.getByText('Chat & Canais')).toBeTruthy()
  await user.click(screen.getByTitle('Voltar ao início'))
  await user.click(button('Voltar para Café'))
  expect(screen.queryByTestId('map')).toBeNull()
  expect(MediaManager.getInstance().startMedia).not.toHaveBeenCalled()
  await user.click(button('Entrar no mundo'))
  expect(screen.getByTestId('map')).toBeTruthy()
  expect(screen.getByTestId('call')).toBeTruthy()
  expect(screen.queryByText('Chat & Canais')).toBeNull()
  expect(useGameStore.getState().localPlayer.chatOnly).toBe(false)
  expect(update).toHaveBeenCalledWith({ chatOnly: false })
  expect(MediaManager.getInstance().startMedia).toHaveBeenCalledOnce()
  expect(PeerManager.getInstance().joinRoom).toHaveBeenCalledOnce()
  await user.click(button('Início do Lira'))
  await user.click(button('Entrar em Café'))
  await user.click(button('Entrar no mundo'))
  expect(MediaManager.getInstance().startMedia).toHaveBeenCalledOnce()
  expect(PeerManager.getInstance().joinRoom).toHaveBeenCalledOnce()
}, 15000)

it('shows the space settings only to the host in chat and saves the new name', async () => {
  const user = userEvent.setup()
  vi.stubGlobal('ResizeObserver', class { observe() {}; unobserve() {}; disconnect() {} })
  const peer = PeerManager.getInstance()
  vi.mocked(peer.joinRoom).mockImplementation(async () => {
    useGameStore.setState({ roomId: 'CAFE', roomName: 'Original', isHost: false, isRoomPublic: false, isServerPublished: false })
  })
  vi.spyOn(peer, 'sendRoomDetails').mockImplementation(() => {})
  const picture = 'data:image/png;base64,YWJj'
  const crop = vi.spyOn(avatarUtils, 'cropImageToSquare').mockReturnValue(picture)
  render(<App />)
  await user.click(button('Entrar em Café'))
  await screen.findByRole('button', { name: 'Entrar no mundo' }, { timeout: 10000 })
  expect(screen.queryByRole('button', { name: 'Configurações do espaço' })).toBeNull()
  act(() => { useGameStore.setState({ isHost: true }) })
  await user.click(button('Configurações do espaço'))
  const name = screen.getByLabelText('Nome do espaço')
  await user.clear(name)
  await user.type(name, 'Meu estúdio')
  fireEvent.change(screen.getByLabelText('Selecionar foto do espaço'), { target: { files: [new File(['picture'], 'photo.png', { type: 'image/png' })] } })
  await screen.findByRole('dialog', { name: 'Recortar foto do espaço' })
  const source = screen.getByRole('img', { name: 'Imagem para recorte' })
  Object.defineProperties(source, { naturalWidth: { value: 640 }, naturalHeight: { value: 320 } })
  fireEvent.load(source)
  await user.click(screen.getByTitle('Aumentar Zoom'))
  fireEvent.keyDown(screen.getByRole('group', { name: 'Área de recorte da imagem' }), { key: 'ArrowRight' })
  await user.click(button('Confirmar Recorte'))
  expect(crop).toHaveBeenCalledWith(source, expect.any(Number), expect.any(Number), expect.any(Number), 192, 'image/webp', 0.8)
  expect(crop.mock.calls[0][3]).toBeLessThan(320)
  await screen.findByRole('img', { name: 'Foto do espaço' })
  await user.click(button('Salvar alterações'))
  await waitFor(() => expect(useGameStore.getState().roomName).toBe('Meu estúdio'))
  expect(useGameStore.getState().roomPicture).toBe(picture)
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(peer.sendRoomDetails).toHaveBeenCalledOnce()
})

it('keeps the server list live and switches between public and saved chats without starting the world', async () => {
  const user = userEvent.setup()
  const next = { ...room, id: 'b', code: 'PRAIA', name: 'Praia', picture: 'data:image/webp;base64,YWJj' }
  let refresh!: (rooms: typeof room[]) => void
  vi.spyOn(PublicRoomsService.getInstance(), 'subscribe').mockImplementation(listener => {
    refresh = listener
    listener([room])
    return () => {}
  })
  const peer = PeerManager.getInstance()
  const disconnect = vi.spyOn(peer, 'disconnect').mockImplementation(() => {})
  vi.mocked(peer.joinRoom).mockImplementation(async code => {
    useGameStore.setState({ roomId: code, roomName: code === room.code ? room.name : next.name })
  })
  vi.mocked(peer.createRoom).mockImplementation(async code => {
    useGameStore.setState({ roomId: code, roomName: 'Loft' })
    return code
  })
  render(<App />)
  const rail = screen.getByRole('tablist', { name: 'Início e salas' })
  await user.click(button('Entrar em Café'))
  await screen.findByRole('button', { name: 'Entrar no mundo' }, { timeout: 10000 })
  expect(screen.getByRole('tablist', { name: 'Início e salas' })).toBe(rail)
  expect(button('Entrar em Café').getAttribute('aria-current')).toBe('location')
  expect(button('Abrir sala salva Loft')).toBeTruthy()
  expect(button('Sair da sala')).toBeTruthy()
  expect(useChatStore.getState().roomChatHidden).toBe(false)
  await user.click(button('Entrar em Café'))
  expect(peer.joinRoom).toHaveBeenCalledOnce()
  await user.click(screen.getByRole('tab', { name: /Salas Disponíveis/ }))
  expect(useChatStore.getState().roomChatHidden).toBe(true)
  await user.click(button('Voltar para Café'))
  expect(disconnect).not.toHaveBeenCalled()
  expect(button('Entrar no mundo')).toBeTruthy()
  act(() => {
    refresh([room, next])
    useChatStore.getState().addMessage({
      id: 'cafe', senderId: 'bia', senderName: 'Bia', channelId: 'general',
      content: 'Só no Café', timestamp: Date.now(),
    })
  })
  expect(screen.getByText('Só no Café')).toBeTruthy()
  await user.click(button('Entrar em Praia'))
  await waitFor(() => expect(button('Entrar em Praia').getAttribute('aria-current')).toBe('location'))
  expect(button('Entrar em Café').getAttribute('aria-current')).toBeNull()
  expect(screen.queryByText('Só no Café')).toBeNull()
  expect(button('Entrar no mundo')).toBeTruthy()
  expect(disconnect).toHaveBeenCalledOnce()
  expect(peer.joinRoom).toHaveBeenCalledTimes(2)
  await user.click(button('Abrir sala salva Loft'))
  await waitFor(() => expect(button('Abrir sala salva Loft').getAttribute('aria-current')).toBe('location'))
  expect(button('Entrar em Praia')).toBeTruthy()
  expect(button('Entrar em Praia').querySelector('img')?.getAttribute('src')).toBe(next.picture)
  expect(button('Entrar no mundo')).toBeTruthy()
  expect(screen.queryByTestId('map')).toBeNull()
  expect(disconnect).toHaveBeenCalledTimes(2)
  expect(MediaManager.getInstance().startMedia).not.toHaveBeenCalled()
}, 20000)

async function joinCafeFromHub(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole('tab', { name: /Salas Disponíveis/ }))
  await user.click(screen.getAllByRole('button', { name: 'Entrar' }).find(b => !b.hasAttribute('disabled'))!)
}

it('returns to friends from the room logo and resumes the same call without disconnecting', async () => {
  const user = userEvent.setup()
  const disconnect = vi.spyOn(PeerManager.getInstance(), 'disconnect').mockImplementation(() => {})
  render(<App />)
  await joinCafeFromHub(user)
  const logo = await screen.findByRole('button', { name: 'Início do Lira' }, { timeout: 10000 })
  const call = screen.getByTestId('call')
  expect(screen.getByTestId('map')).toBeTruthy()
  expect(screen.queryByRole('tab', { name: /Adicionar sala/ })).toBeNull()
  await user.click(logo)
  expect(screen.queryByRole('button', { name: 'Início do Lira' })).toBeNull()
  expect(screen.queryByTestId('map')).toBeNull()
  expect(screen.getByTestId('call')).toBe(call)
  expect(screen.getByRole('tab', { name: /Amigos/ })).toBeTruthy()
  expect(button('Entrar em Café').getAttribute('aria-current')).toBe('location')
  expect(button('Abrir sala salva Loft').getAttribute('aria-current')).toBeNull()
  const open = useChatStore.getState().isChatOpen
  fireEvent.keyDown(window, { key: 'c' })
  expect(useChatStore.getState().isChatOpen).toBe(open)
  await user.click(button('Voltar para Café'))
  expect(button('Início do Lira')).toBe(logo)
  expect(screen.getByTestId('call')).toBe(call)
  expect(screen.getByTestId('map')).toBeTruthy()
  expect(PeerManager.getInstance().joinRoom).toHaveBeenCalledOnce()
  expect(disconnect).not.toHaveBeenCalled()
}, 15000)

const shortLink = SHORT_ROOM_LINK_BASE + 'abcdefghij'

async function browseFromCafe() {
  const user = userEvent.setup()
  const disconnect = vi.spyOn(PeerManager.getInstance(), 'disconnect').mockImplementation(() => {})
  render(<App />)
  await joinCafeFromHub(user)
  await user.click(await screen.findByRole('button', { name: 'Início do Lira' }, { timeout: 10000 }))
  return { user, disconnect }
}

async function pasteShortLink(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole('tab', { name: 'Adicionar sala' }))
  fireEvent.change(screen.getByLabelText('Código da sala'), { target: { value: shortLink } })
  await user.click(button('Entrar na sala'))
}

it('resumes the current room after resolving its short link without restarting media', async () => {
  const { user, disconnect } = await browseFromCafe()
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({ code: room.code }))))
  await pasteShortLink(user)
  await screen.findByRole('button', { name: 'Início do Lira' })
  expect(disconnect).not.toHaveBeenCalled()
  expect(PeerManager.getInstance().joinRoom).toHaveBeenCalledOnce()
  expect(MediaManager.getInstance().startMedia).toHaveBeenCalledOnce()
}, 15000)

it.each(['form', 'DM'])('ignores a late short link from the %s after returning to the call', async source => {
  const next = { ...room, id: 'b', code: 'OUTRA', name: 'Outra' }
  vi.spyOn(PublicRoomsService.getInstance(), 'subscribe').mockImplementation(listener => {
    listener([room, next])
    return () => {}
  })
  const { user, disconnect } = await browseFromCafe()
  let resolve!: (response: Response) => void
  const fetchLink = vi.fn((_url: string, _options: RequestInit) => new Promise<Response>(done => { resolve = done }))
  vi.stubGlobal('fetch', fetchLink)
  if (source === 'form') {
    await pasteShortLink(user)
  } else {
    act(() => useChatStore.getState().addMessage({
      id: 'invite', senderId: 'bia', senderName: 'Bia', channelId: getLocalDmChannelId('bia'),
      content: shortLink, timestamp: Date.now(),
    }))
    await user.click(button('Mensagem para Bia'))
    await user.click(screen.getByRole('link', { name: shortLink }))
  }
  expect(fetchLink).toHaveBeenCalledOnce()
  await user.click(button('Voltar para Café'))
  expect(fetchLink.mock.calls[0][1].signal?.aborted).toBe(true)
  // Some transports can still deliver a response after cancellation.
  await act(async () => resolve(new Response(JSON.stringify({ code: next.code }))))
  expect(disconnect).not.toHaveBeenCalled()
  expect(PeerManager.getInstance().joinRoom).toHaveBeenCalledOnce()
  expect(button('Início do Lira')).toBeTruthy()
}, 15000)

it('keeps the hidden room DM unread until its conversation is visible again', async () => {
  const channelId = getLocalDmChannelId('bia')
  useChatStore.setState({
    channels: [...chat.channels, { id: channelId, type: 'dm', name: 'Bia', recipientId: 'bia', unreadCount: 0 }],
    activeChannelId: channelId, isChatOpen: true,
  })
  const ack = vi.spyOn(PeerManager.getInstance(), 'sendMessageStatus').mockImplementation(() => {})
  const { user } = await browseFromCafe()
  ack.mockClear()
  const unread = () => useChatStore.getState().channels.find(c => c.id === channelId)?.unreadCount
  act(() => useChatStore.getState().addMessage({
    id: 'hidden', senderId: 'bia', senderName: 'Bia', channelId, content: 'Olá', timestamp: Date.now(),
  }))
  expect(unread()).toBe(1)
  expect(ack.mock.calls.map(call => call[2])).toEqual(['delivered'])
  await user.click(button('Voltar para Café'))
  expect(unread()).toBe(0)
  expect(ack.mock.calls.some(call => call[2] === 'read')).toBe(true)
}, 15000)

it('shows only private messages in the conversation preview, even when the friend posted in a room later', () => {
  useGameStore.setState({ friends: ['bia'], friendProfiles: { bia: { id: 'bia', name: 'Bia' } } })
  useChatStore.setState({ messages: [
    { id: '1', senderId: 'bia', senderName: 'Bia', channelId: 'dm-bia-ana', content: 'Particular', timestamp: 1 },
    { id: '2', senderId: 'bia', senderName: 'Bia', channelId: 'general', content: 'No grupo', timestamp: 2 },
  ] })
  render(<LobbyModal onJoined={vi.fn()} onOpenAvatarCustomizer={vi.fn()} />)
  expect(button('Mensagem para Bia').textContent).toContain('Particular')
})

it('keeps a new friend request accessible in direct messages before acceptance', async () => {
  const user = userEvent.setup()
  vi.spyOn(FriendsPresenceService.getInstance(), 'sendDirectMessage').mockImplementation(() => {})
  render(<LobbyModal onJoined={vi.fn()} onOpenAvatarCustomizer={vi.fn()} />)
  await user.click(button('Adicionar amigo'))
  await user.type(screen.getByPlaceholderText('Digite o nome ou apelido do amigo...'), 'Carla')
  await user.click(button('Enviar solicitação'))
  expect(screen.getByPlaceholderText('Mensagem para Carla...')).toBeTruthy()
  await user.click(button('Fechar conversa'))
  await user.click(button('Mensagem para Carla'))
  expect(screen.getByPlaceholderText('Mensagem para Carla...')).toBeTruthy()
})

it('keeps the call for the same room or a bad invite, and leaves once when switching', async () => {
  const user = userEvent.setup()
  const leave = vi.fn()
  const joined = vi.fn()
  useGameStore.setState({ roomId: 'CAFE', roomName: 'Café' })
  render(<LobbyModal onJoined={joined} onLeaveCurrent={leave} onOpenAvatarCustomizer={vi.fn()} />)
  await user.click(button('Entrar em Café'))
  expect(joined).toHaveBeenCalledOnce()
  await user.click(screen.getByRole('tab', { name: 'Adicionar sala' }))
  await user.type(screen.getByLabelText('Código da sala'), 'LIRA-ALL:invalid')
  await user.click(button('Entrar na sala'))
  expect(await screen.findByRole('alert')).toBeTruthy()
  expect(leave).not.toHaveBeenCalled()
  await user.click(button('Abrir sala salva Loft'))
  expect(leave).toHaveBeenCalledOnce()
  await waitFor(() => expect(joined).toHaveBeenCalledTimes(2))
})

it('opens profile editing, separates audio buttons and applies device, profile and gain changes', async () => {
  const user = userEvent.setup()
  const enumerateDevices = vi.fn().mockResolvedValue([
    { kind: 'audioinput', deviceId: 'mic1', label: 'USB' },
    { kind: 'audiooutput', deviceId: 'out1', label: 'Fone' },
  ])
  vi.stubGlobal('navigator', { mediaDevices: { enumerateDevices } })
  const updateGain = vi.spyOn(MediaManager.getInstance(), 'updateInputVolume').mockImplementation(() => {})
  const setTestMic = vi.spyOn(MediaManager.getInstance(), 'setTestMic').mockImplementation(async enabled => {
    useMediaStore.getState().setIsTestingMic(enabled)
  })
  render(<LobbyModal onJoined={vi.fn()} onOpenAvatarCustomizer={vi.fn()} />)
  await user.click(button('Editar perfil de Ana'))
  expect(useProfileModalStore.getState()).toMatchObject({ isOpen: true, mode: 'edit' })
  useProfileModalStore.getState().closeProfile()
  await user.click(button('Silenciar saída'))
  expect(useMediaStore.getState().isDeafened).toBe(true)
  await user.click(button('Opções de entrada'))
  await screen.findByRole('option', { name: 'USB' })
  await user.selectOptions(screen.getByLabelText('Dispositivo de entrada'), 'mic1')
  expect(screen.queryByLabelText('Perfil de entrada')).toBeNull()
  await user.click(button('Testar microfone'))
  expect(setTestMic).toHaveBeenCalledWith(true)
  expect(button('Parar teste')).toBeTruthy()
  fireEvent.change(screen.getByLabelText('Volume de entrada'), { target: { value: '120' } })
  expect(updateGain).toHaveBeenCalledWith(120)
  expect(useMediaStore.getState()).toMatchObject({ selectedAudioInput: 'mic1', inputVolume: 120, isTestingMic: true })
  expect(MediaManager.getInstance().startMedia).not.toHaveBeenCalled()
  await user.keyboard('{Escape}')
  expect(setTestMic).toHaveBeenCalledWith(false)
  expect(useMediaStore.getState().isTestingMic).toBe(false)
  await user.click(button('Opções de saída'))
  await screen.findByRole('option', { name: 'Fone' })
  await user.selectOptions(screen.getByLabelText('Dispositivo de saída'), 'out1')
  fireEvent.change(screen.getByLabelText('Volume de saída'), { target: { value: '42' } })
  expect(useMediaStore.getState()).toMatchObject({ selectedAudioOutput: 'out1', outputVolume: 42 })
  await user.click(button('Configurações de voz'))
  expect(useMediaStore.getState().isSettingsModalOpen).toBe(true)
})

it('opens the audio tab from the voice shortcut after visiting another settings tab', async () => {
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} })
  const user = userEvent.setup()
  render(<><LobbyModal onJoined={vi.fn()} onOpenAvatarCustomizer={vi.fn()} /><AudioSettingsModal /></>)
  await user.click(button('Configurações'))
  await user.click(screen.getByRole('tab', { name: 'Anti-Eco & DSP' }))
  await user.click(button('Fechar configurações'))
  await user.click(button('Opções de entrada'))
  await user.click(button('Configurações de voz'))
  expect(screen.getByRole('tab', { name: 'Áudio & Câmera' }).getAttribute('aria-selected')).toBe('true')
})

it('switches to the classic start screen from the button beside the version and switches back', async () => {
  const user = userEvent.setup()
  render(<LobbyModal onJoined={vi.fn()} onOpenAvatarCustomizer={vi.fn()} />)
  const versionButton = screen.getByTitle(/Versão atual do Lira:/)
  const classicButton = button('Voltar ao layout antigo')
  expect(versionButton.compareDocumentPosition(classicButton) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  expect(screen.getByRole('tablist', { name: 'Início e salas' })).toBeTruthy()

  await user.click(classicButton)
  expect(useLobbyLayoutStore.getState().layout).toBe('classic')
  expect(localStorage.getItem('lira-lobby-layout')).toBe('classic')
  expect(screen.queryByRole('tablist', { name: 'Início e salas' })).toBeNull()
  expect(screen.getByRole('tab', { name: /Conectar/ }).getAttribute('aria-selected')).toBe('true')
  expect(screen.getByRole('tab', { name: /Salas Disponíveis \(Hub\)/ })).toBeTruthy()
  expect(screen.getByRole('tab', { name: /Amigos/ })).toBeTruthy()
  expect(screen.getByRole('tab', { name: /Salas Salvas/ })).toBeTruthy()
  expect(screen.getByTitle('Clique para visualizar ou personalizar seu perfil completo')).toBeTruthy()

  const classicVersion = screen.getByTitle(/Versão atual do Lira:/)
  const modernButton = button('Usar novo layout')
  expect(classicVersion.compareDocumentPosition(modernButton) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()

  await user.click(modernButton)
  expect(useLobbyLayoutStore.getState().layout).toBe('modern')
  expect(localStorage.getItem('lira-lobby-layout')).toBe('modern')
  expect(screen.getByRole('tablist', { name: 'Início e salas' })).toBeTruthy()
  expect(button('Voltar ao layout antigo')).toBeTruthy()
})

it('supports classic tabs, friend chat modal, joining rooms, and returning to the active room', async () => {
  const user = userEvent.setup()
  useGameStore.setState({ friends: ['bia'], friendProfiles: { bia: { id: 'bia', name: 'Bia' } } })
  render(<App />)

  await user.click(button('Voltar ao layout antigo'))
  await user.click(screen.getByRole('tab', { name: /Amigos/ }))
  expect(screen.getByText('Total de amigos:')).toBeTruthy()
  await user.click(button('Chat'))
  expect(screen.getByRole('dialog')).toBeTruthy()
  expect(screen.getByPlaceholderText('Mensagem para Bia...')).toBeTruthy()
  await user.keyboard('{Escape}')
  expect(screen.queryByRole('dialog')).toBeNull()

  await user.click(screen.getByRole('tab', { name: /Salas Disponíveis \(Hub\)/ }))
  await user.click(screen.getAllByRole('button', { name: 'Entrar' }).find(b => !b.hasAttribute('disabled'))!)
  const logo = await screen.findByRole('button', { name: 'Início do Lira' }, { timeout: 10000 })
  expect(screen.getByTestId('map')).toBeTruthy()
  expect(screen.getByTestId('call')).toBeTruthy()

  await user.click(logo)
  expect(button('Usar novo layout')).toBeTruthy()
  expect(button('Voltar para Café')).toBeTruthy()
  expect(button('Sair da sala')).toBeTruthy()
  await user.click(button('Voltar para Café'))
  expect(screen.getByTestId('map')).toBeTruthy()
}, 15000)
