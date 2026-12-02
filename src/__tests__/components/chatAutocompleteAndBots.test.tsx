// @vitest-environment jsdom
import React from 'react'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ChatDrawer } from '../../components/ChatDrawer'
import { BotEmbedCard } from '../../components/chat/BotEmbedCard'
import { BotsIntegrationsTab } from '../../components/settings/BotsIntegrationsTab'
import { useChatStore } from '../../store/useChatStore'
import { useGameStore } from '../../store/useGameStore'
import { DIGIBOT_CHANNEL_ID, DIGIBOT_ID } from '../../utils/roomChannels'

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
      activeChannelId: DIGIBOT_CHANNEL_ID,
      messages: [],
    })
  })

  afterEach(() => {
    cleanup()
    vi.clearAllMocks()
  })

  it('filters and selects @ mentions with keyboard arrows, Tab, and click', () => {
    render(<ChatDrawer />)
    const input = screen.getByPlaceholderText('Mensagem em #digibot...') as HTMLInputElement

    fireEvent.change(input, { target: { value: '@', selectionStart: 1 } })
    const listbox = screen.getByRole('listbox', { name: 'Pessoas e bots para mencionar' })
    expect(listbox).toBeTruthy()
    expect(screen.getByText('@DigiBot')).toBeTruthy()
    expect(screen.getByText('@Bia')).toBeTruthy()

    fireEvent.change(input, { target: { value: '@Di', selectionStart: 3 } })
    expect(screen.getByText('@DigiBot')).toBeTruthy()
    expect(screen.queryByText('@Bia')).toBeNull()

    fireEvent.change(input, { target: { value: '@', selectionStart: 1 } })
    fireEvent.keyDown(input, { key: 'ArrowDown' }) // moves from DigiBot to Ana
    fireEvent.keyDown(input, { key: 'ArrowDown' }) // moves from Ana to Bia
    fireEvent.keyDown(input, { key: 'Tab' })
    expect(input.value).toBe('@Bia ')

    fireEvent.change(input, { target: { value: 'oi @Dig', selectionStart: 7 } })
    fireEvent.click(screen.getByRole('option', { name: /@DigiBot/i }))
    expect(input.value).toBe('oi @DigiBot ')
  })

  it('filters and selects / commands with arrows, Tab, Escape, and click', () => {
    render(<ChatDrawer />)
    const input = screen.getByPlaceholderText('Mensagem em #digibot...') as HTMLInputElement

    fireEvent.change(input, { target: { value: '/', selectionStart: 1 } })
    expect(screen.getByRole('listbox', { name: 'Comandos disponíveis' })).toBeTruthy()
    expect(screen.getByRole('option', { name: /\/battle/i })).toBeTruthy()
    expect(screen.getByRole('option', { name: /\/hint/i })).toBeTruthy()

    fireEvent.change(input, { target: { value: '/hi', selectionStart: 3 } })
    expect(screen.getByRole('option', { name: /\/hint/i })).toBeTruthy()
    expect(screen.queryByRole('option', { name: /\/battle/i })).toBeNull()

    fireEvent.keyDown(input, { key: 'Tab' })
    expect(input.value).toBe('/hint ')

    fireEvent.change(input, { target: { value: '/an', selectionStart: 3 } })
    fireEvent.keyDown(input, { key: 'ArrowDown' })
    fireEvent.keyDown(input, { key: 'Escape' })
    expect(screen.queryByRole('listbox', { name: 'Comandos disponíveis' })).toBeNull()

    fireEvent.change(input, { target: { value: '/ha', selectionStart: 3 } })
    fireEvent.click(screen.getByRole('option', { name: /\/hatch/i }))
    expect(input.value).toBe('/hatch ')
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

  it('allows owner to remove and re-add DigiBot in BotsIntegrationsTab and blocks guests', () => {
    render(<BotsIntegrationsTab />)

    expect(screen.getByText('Ativo em #digibot')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /Remover bot/i }))
    expect(useChatStore.getState().channels.some((c) => c.botId === DIGIBOT_ID)).toBe(false)
    expect(mockSendRoomChannels).toHaveBeenCalled()

    fireEvent.click(screen.getByRole('button', { name: /Adicionar bot/i }))
    expect(useChatStore.getState().channels.some((c) => c.botId === DIGIBOT_ID)).toBe(true)

    cleanup()
    useGameStore.setState({ isOwner: false })
    render(<BotsIntegrationsTab />)
    const removeBtn = screen.getByRole('button', { name: /Remover bot/i }) as HTMLButtonElement
    expect(removeBtn.disabled).toBe(true)
    expect(screen.getByText(/Apenas o dono do espaço/)).toBeTruthy()
  })

  it('toggles channel mute from ChatDrawer header and displays busy mention-only badge', () => {
    useGameStore.setState({
      localPlayer: { ...useGameStore.getState().localPlayer, id: 'host-1', gameId: 'u-host', name: 'Ana', status: 'busy' },
    })
    render(<ChatDrawer />)

    expect(screen.getByText('Ocupado • só @menções')).toBeTruthy()

    const muteBtn = screen.getByRole('button', { name: /Silenciar digibot/i })
    expect(muteBtn.getAttribute('aria-pressed')).toBe('false')
    fireEvent.click(muteBtn)

    expect(useChatStore.getState().isChannelMuted(DIGIBOT_CHANNEL_ID)).toBe(true)
    expect(screen.getByRole('button', { name: /Ativar notificações de digibot/i }).getAttribute('aria-pressed')).toBe('true')
  })

  it('highlights @mention inside DigiBot replies alongside inline formatting and embeds', () => {
    useChatStore.setState({
      messages: [
        {
          id: 'bot-mention-ui-1',
          senderId: `bot:${DIGIBOT_ID}`,
          senderName: 'DigiBot',
          channelId: DIGIBOT_CHANNEL_ID,
          content: '@Ana Dica do Digimon selvagem: `A _ _ _ _ n`',
          mentions: [{ kind: 'person', id: 'host-1', name: 'Ana', start: 0, end: 4 }],
          timestamp: Date.now(),
          status: 'delivered',
          botId: DIGIBOT_ID,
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
