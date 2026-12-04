// @vitest-environment jsdom
import React from 'react'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ChatDrawer } from '../../components/ChatDrawer'
import { BotEmbedCard } from '../../components/chat/BotEmbedCard'
import { PersonalDigibotModal } from '../../components/chat/digibot/PersonalDigibotModal'
import { BotsIntegrationsTab } from '../../components/settings/BotsIntegrationsTab'
import { useChatStore } from '../../store/useChatStore'
import { useGameStore } from '../../store/useGameStore'
import { DIGIBOT_ID } from '../../utils/roomChannels'

const { mockSendChatMessage, mockSendRoomChannels } = vi.hoisted(() => ({
  mockSendChatMessage: vi.fn(),
  mockSendRoomChannels: vi.fn(),
}))

vi.mock('../../p2p/PeerManager', () => ({
  PeerManager: {
    getInstance: () => ({
      sendChatMessage: mockSendChatMessage,
      sendRoomChannels: mockSendRoomChannels,
      sendMessageStatus: vi.fn(),
      disconnect: vi.fn(),
    }),
  },
}))

vi.mock('../../services/friendsPresenceService', () => ({
  FriendsPresenceService: {
    getInstance: () => ({
      subscribe: vi.fn(() => () => {}),
      getFriendStatus: vi.fn(() => ({ isOnline: true, status: 'available' })),
      sendDirectMessage: vi.fn(),
      sendReadReceipt: vi.fn(),
    }),
  },
}))

describe('Chat autocomplete (@ and /), BotEmbedCard, and BotsIntegrationsTab', () => {
  beforeEach(() => {
    useGameStore.setState({
      roomId: 'ROOM-BOT-UI',
      isOwner: true,
      isHost: true,
      localPlayer: { ...useGameStore.getState().localPlayer, id: 'host-1', gameId: 'u-host', name: 'Ana' },
      remotePlayers: {
        'peer-2': {
          id: 'peer-2',
          gameId: 'u-bia',
          name: 'Bia',
          x: 0,
          y: 0,
          direction: 'down',
          isMoving: false,
          avatar: {} as any,
        },
      },
    })
    useChatStore.getState().resetRoomChannels()
    useChatStore.setState({
      isChatOpen: true,
      activeChannelId: 'general',
      messages: [],
    })
  })

  afterEach(() => {
    cleanup()
    vi.clearAllMocks()
  })

  it('filters and selects @ mentions with keyboard arrows, Tab, and click', () => {
    render(<ChatDrawer />)
    const input = screen.getByPlaceholderText('Mensagem em #general...') as HTMLInputElement

    fireEvent.change(input, { target: { value: '@', selectionStart: 1 } })
    const listbox = screen.getByRole('listbox', { name: 'Pessoas e bots para mencionar' })
    expect(listbox).toBeTruthy()
    expect(screen.queryByText('@DigiBot')).toBeNull()
    expect(screen.getByText('@Bia')).toBeTruthy()

    fireEvent.change(input, { target: { value: '@Bi', selectionStart: 3 } })
    fireEvent.keyDown(input, { key: 'Tab' })
    expect(input.value).toBe('@Bia ')

    fireEvent.change(input, { target: { value: 'oi @Bi', selectionStart: 6 } })
    fireEvent.click(screen.getByRole('option', { name: /@Bia/i }))
    expect(input.value).toBe('oi @Bia ')
  })

  it('filters and selects / commands in ChatDrawer with arrows, Tab, Escape, and click', () => {
    render(<ChatDrawer />)
    const input = screen.getByPlaceholderText('Mensagem em #general...') as HTMLInputElement

    fireEvent.change(input, { target: { value: '/', selectionStart: 1 } })
    expect(screen.getByRole('listbox', { name: 'Comandos disponíveis' })).toBeTruthy()
    expect(screen.getByRole('option', { name: /\/spotify/i })).toBeTruthy()
    expect(screen.getByRole('option', { name: /\/tts/i })).toBeTruthy()

    fireEvent.change(input, { target: { value: '/sp', selectionStart: 3 } })
    expect(screen.getByRole('option', { name: /\/spotify/i })).toBeTruthy()
    expect(screen.queryByRole('option', { name: /\/tts/i })).toBeNull()

    fireEvent.keyDown(input, { key: 'Tab' })
    expect(input.value).toBe('/spotify ')

    fireEvent.change(input, { target: { value: '/t', selectionStart: 2 } })
    fireEvent.keyDown(input, { key: 'ArrowDown' })
    fireEvent.keyDown(input, { key: 'Escape' })
    expect(screen.queryByRole('listbox', { name: 'Comandos disponíveis' })).toBeNull()

    fireEvent.change(input, { target: { value: '/tt', selectionStart: 3 } })
    fireEvent.click(screen.getByRole('option', { name: /\/tts/i }))
    expect(input.value).toBe('/tts ')
  })

  it('suggests and executes personal DigiBot commands in the chat', async () => {
    render(<PersonalDigibotModal onClose={() => {}} />)
    fireEvent.click(screen.getByRole('button', { name: 'Chat', exact: true }))
    const chat = screen.getByRole('region', { name: 'Chat do DigiBot' })
    const input = within(chat).getByRole('textbox', { name: 'Comando do DigiBot' }) as HTMLInputElement

    fireEvent.change(input, { target: { value: '/' } })
    expect(within(chat).getByRole('option', { name: /\/battle/i })).toBeTruthy()
    fireEvent.keyDown(input, { key: 'ArrowDown' })
    fireEvent.keyDown(input, { key: 'Escape' })
    expect(within(chat).queryByRole('listbox')).toBeNull()
    expect(screen.getByRole('dialog', { name: 'Meus Digimons' })).toBeTruthy()

    fireEvent.change(input, { target: { value: '/hi' } })
    expect(within(chat).queryByRole('option', { name: /\/battle/i })).toBeNull()
    fireEvent.keyDown(input, { key: 'Tab' })
    expect(input.value).toBe('/hint ')

    fireEvent.change(input, { target: { value: '/he' } })
    fireEvent.click(within(chat).getByRole('option', { name: /\/help/i }))
    expect(input.value).toBe('/help ')
    fireEvent.click(within(chat).getByRole('button', { name: 'Enviar' }))
    expect(input.value).toBe('')
    expect(await within(within(chat).getByRole('log')).findByText('DigiBot no Lira — Comandos')).toBeTruthy()
  })

  it('renders BotEmbedCard actions and image error handling', () => {
    const onAction = vi.fn()
    render(
      <BotEmbedCard
        embed={{
          title: 'Um Digimon selvagem surgiu no Mundo Digital!',
          description: 'Use `/catch agumon`',
          imageUrl: 'https://digi-api.com/images/digimon/w/Agumon.png',
          actions: [{ id: 'hint', label: 'Dica', command: '/hint', autoSubmit: true }],
        }}
        onAction={onAction}
      />
    )
    const img = screen.getByRole('img', { name: 'Um Digimon selvagem surgiu no Mundo Digital!' }) as HTMLImageElement
    expect(img.getAttribute('src')).toBe('/assets/digimon-voxel/Agumon.png')

    fireEvent.error(img)
    const fallbackImg = screen.getByRole('img', { name: 'Um Digimon selvagem surgiu no Mundo Digital!' }) as HTMLImageElement
    expect(fallbackImg.getAttribute('src')).toBe('https://digi-api.com/images/digimon/w/Agumon.png')

    fireEvent.error(fallbackImg)
    expect(screen.queryByRole('img')).toBeNull()

    fireEvent.click(screen.getByRole('button', { name: 'Dica' }))
    expect(onAction).toHaveBeenCalledWith(expect.objectContaining({ command: '/hint', autoSubmit: true }))
  })

  it('points room owners and guests to the personal DigiBot panel', () => {
    render(<BotsIntegrationsTab />)
    expect(screen.getByText(/Meus Digimons/)).toBeTruthy()
    expect(useChatStore.getState().channels.some(channel => channel.botId === DIGIBOT_ID)).toBe(false)
    expect(screen.queryByRole('button', { name: /adicionar bot/i })).toBeNull()
    expect(mockSendRoomChannels).not.toHaveBeenCalled()

    cleanup()
    useGameStore.setState({ isOwner: false })
    render(<BotsIntegrationsTab />)
    expect(screen.getByText(/Meus Digimons/)).toBeTruthy()
  })

  it('toggles channel mute from ChatDrawer header and displays busy mention-only badge', () => {
    useGameStore.setState({
      localPlayer: { ...useGameStore.getState().localPlayer, id: 'host-1', gameId: 'u-host', name: 'Ana', status: 'busy' },
    })
    render(<ChatDrawer />)

    expect(screen.getByText('Ocupado • só @menções')).toBeTruthy()

    const muteBtn = screen.getByRole('button', { name: /Silenciar general/i })
    expect(muteBtn.getAttribute('aria-pressed')).toBe('false')
    fireEvent.click(muteBtn)

    expect(useChatStore.getState().isChannelMuted('general')).toBe(true)
    expect(screen.getByRole('button', { name: /Ativar notificações de general/i }).getAttribute('aria-pressed')).toBe('true')
  })

  it('highlights @mention inside room bot replies alongside inline formatting and embeds', () => {
    const bot = { id: 'testbot', channelId: 'bot-testbot', channelName: 'testbot', description: 'Bot de teste' }
    useChatStore.getState().installBotChannel(bot)
    useChatStore.setState({ activeChannelId: bot.channelId,
      messages: [
        {
          id: 'bot-mention-ui-1',
          senderId: `bot:${bot.id}`,
          senderName: 'TestBot',
          channelId: bot.channelId,
          content: '@Ana Dica do Digimon selvagem: `A _ _ _ _ n`',
          mentions: [{ kind: 'person', id: 'host-1', name: 'Ana', start: 0, end: 4 }],
          timestamp: Date.now(),
          status: 'delivered',
          botId: bot.id,
          botEmbed: {
            title: 'Prévia do Parceiro — Agumon',
            description: 'Use `/pick agumon`',
          },
        },
      ],
    })

    render(<ChatDrawer />)

    const mentionEl = screen.getByText('@Ana')
    expect(mentionEl.className).toContain('text-lira-amber')

    const codeEl = screen.getByText('A _ _ _ _ n')
    expect(codeEl.tagName.toLowerCase()).toBe('code')
    expect(screen.getByText('Prévia do Parceiro — Agumon')).toBeTruthy()
  })
})
