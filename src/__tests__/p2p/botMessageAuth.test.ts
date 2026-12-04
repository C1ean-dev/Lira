import { beforeEach, describe, expect, it, vi } from 'vitest'
import { processNetworkMessage } from '../../p2p/messageHandlers'
import { useChatStore } from '../../store/useChatStore'
import { useGameStore } from '../../store/useGameStore'
import { chatMessageSchema } from '../../validation/schemas'
import type { NetworkMessage } from '../../types/p2p'

const BOT_ID = 'testbot'
const BOT_CHANNEL_ID = 'bot-testbot'
const HOST = 'lira-ROOM-1-host'
const GUEST = 'lira-ROOM-1-peer-guest1'

describe('bot chat message validation & authorization', () => {
  beforeEach(() => {
    useChatStore.getState().resetRoomChannels()
    useChatStore.getState().installBotChannel({ id: BOT_ID, channelId: BOT_CHANNEL_ID, channelName: 'testbot', description: 'Bot de teste' })
    useChatStore.setState({ messages: [] })
  })

  it('validates botEmbed and botId in chatMessageSchema', () => {
    const parsed = chatMessageSchema.safeParse({
      id: 'bot-msg-1',
      senderId: `bot:${BOT_ID}`,
      senderName: 'TestBot',
      channelId: BOT_CHANNEL_ID,
      content: '',
      timestamp: 100,
      botId: BOT_ID,
      botEmbed: {
        title: 'Agumon',
        imageUrl: 'https://digi-api.com/images/digimon/w/Agumon.png',
        actions: [{ id: 'hint', label: 'Dica', command: '/hint', autoSubmit: true }],
      },
    })
    expect(parsed.success).toBe(true)

    const badUrl = chatMessageSchema.safeParse({
      id: 'bot-msg-bad',
      senderId: `bot:${BOT_ID}`,
      senderName: 'TestBot',
      channelId: BOT_CHANNEL_ID,
      content: '',
      timestamp: 100,
      botId: BOT_ID,
      botEmbed: {
        title: 'Evil',
        imageUrl: 'javascript:alert(1)',
      },
    })
    expect(badUrl.success).toBe(false)
  })

  it('rejects spoofed bot messages sent by guests', () => {
    useGameStore.setState({
      roomId: 'ROOM-1',
      isHost: true,
      isOwner: true,
      localPlayer: { ...useGameStore.getState().localPlayer, id: HOST },
    })

    const spoofMsg: NetworkMessage<'CHAT_MESSAGE'> = {
      type: 'CHAT_MESSAGE',
      senderId: GUEST,
      timestamp: 10,
      payload: {
        message: {
          id: 'spoof-1',
          senderId: `bot:${BOT_ID}`,
          senderName: 'TestBot',
          channelId: BOT_CHANNEL_ID,
          content: 'fake spawn',
          timestamp: 10,
          botId: BOT_ID,
        },
      },
    }

    processNetworkMessage(spoofMsg, GUEST, true, vi.fn(), vi.fn(), vi.fn(), HOST)
    expect(useChatStore.getState().messages.some((m) => m.id === 'spoof-1')).toBe(false)
  })

  it('accepts host bot messages only in the bot dedicated channel', () => {
    useGameStore.setState({
      roomId: 'ROOM-1',
      isHost: false,
      isOwner: false,
      connectionHostId: HOST,
      localPlayer: { ...useGameStore.getState().localPlayer, id: GUEST },
    })

    const validBotMsg: NetworkMessage<'CHAT_MESSAGE'> = {
      type: 'CHAT_MESSAGE',
      senderId: HOST,
      timestamp: 20,
      payload: {
        message: {
          id: 'valid-bot-1',
          senderId: `bot:${BOT_ID}`,
          senderName: 'TestBot',
          channelId: BOT_CHANNEL_ID,
          content: 'Dica: A_u_o_',
          timestamp: 20,
          botId: BOT_ID,
        },
      },
    }

    const wrongChannelBotMsg: NetworkMessage<'CHAT_MESSAGE'> = {
      type: 'CHAT_MESSAGE',
      senderId: HOST,
      timestamp: 21,
      payload: {
        message: {
          id: 'wrong-chan-bot-1',
          senderId: `bot:${BOT_ID}`,
          senderName: 'TestBot',
          channelId: 'general',
          content: 'fora do canal',
          timestamp: 21,
          botId: BOT_ID,
        },
      },
    }

    processNetworkMessage(validBotMsg, HOST, false, vi.fn(), vi.fn(), vi.fn(), GUEST)
    processNetworkMessage(wrongChannelBotMsg, HOST, false, vi.fn(), vi.fn(), vi.fn(), GUEST)

    expect(useChatStore.getState().messages.some((m) => m.id === 'valid-bot-1')).toBe(true)
    expect(useChatStore.getState().messages.some((m) => m.id === 'wrong-chan-bot-1')).toBe(false)
  })
})
