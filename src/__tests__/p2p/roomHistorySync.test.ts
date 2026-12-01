import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { randomBytes } from '../../crypto/primitives'
import { PeerManager } from '../../p2p/PeerManager'
import * as digimonRuntime from '../../services/bots/digimonRuntime'
import { useChatStore } from '../../store/useChatStore'
import { useGameStore } from '../../store/useGameStore'
import { useSecurityStore } from '../../store/useSecurityStore'
import { DIGIBOT_CHANNEL_ID, DIGIBOT_ID } from '../../utils/roomChannels'
import type { ChatMessage } from '../../types/chat'

const HOST = 'lira-HIST-host'
const GUEST = 'lira-HIST-peer-guest1'

describe('room chat history sync on join', () => {
  beforeEach(() => {
    useChatStore.getState().resetRoomChannels()
    useChatStore.setState({ messages: [], activeChannelId: 'general', isChatOpen: false })
  })

  afterEach(() => {
    vi.restoreAllMocks()
    useSecurityStore.getState().reset()
  })

  it('merges room history chronologically before newer messages, deduplicates, ignores DM/zone, and never re-triggers bots', () => {
    const botSpy = vi.spyOn(digimonRuntime, 'handleRoomChatMessageForBots').mockResolvedValue(undefined)

    const liveMsg: ChatMessage = {
      id: 'live-1',
      senderId: GUEST,
      senderName: 'Convidado',
      channelId: DIGIBOT_CHANNEL_ID,
      content: '/start',
      timestamp: 500,
    }
    useChatStore.setState({
      messages: [liveMsg],
    })

    const olderBotMsg: ChatMessage = {
      id: 'hist-bot-1',
      senderId: `bot:${DIGIBOT_ID}`,
      senderName: 'DigiBot',
      channelId: DIGIBOT_CHANNEL_ID,
      content: '',
      timestamp: 200,
      botId: DIGIBOT_ID,
      botEmbed: { title: 'Player #8 fez parceria com Agumon!' },
    }
    const olderUserMsg: ChatMessage = {
      id: 'hist-user-1',
      senderId: HOST,
      senderName: 'Host',
      channelId: 'general',
      content: 'Oi turma!',
      timestamp: 100,
    }
    const leakedDm: ChatMessage = {
      id: 'hist-dm',
      senderId: HOST,
      senderName: 'Host',
      channelId: 'dm-a-b',
      recipientId: 'b',
      content: 'segredo dm',
      timestamp: 150,
    }
    const leakedZone: ChatMessage = {
      id: 'hist-zone',
      senderId: HOST,
      senderName: 'Host',
      channelId: 'current-zone',
      zoneId: 'zone-1',
      content: 'segredo zona',
      timestamp: 160,
    }

    useChatStore.getState().mergeRoomHistory([olderBotMsg, olderUserMsg, liveMsg, leakedDm, leakedZone])

    const messages = useChatStore.getState().messages
    expect(messages.map((m) => m.id)).toEqual(['hist-user-1', 'hist-bot-1', 'live-1'])
    expect(useChatStore.getState().channels.find((c) => c.id === DIGIBOT_CHANNEL_ID)?.unreadCount).toBe(0)
    expect(botSpy).not.toHaveBeenCalled()
  })

  it('encrypts and delivers room + bot history from host to joining guest over E2EE, excluding DMs and zones, and blocks guest spoofing', async () => {
    const hostPm = new (PeerManager as any)()
    const guestPm = new (PeerManager as any)()
    hostPm.peer = { id: HOST, destroyed: false }
    hostPm.isHost = true
    guestPm.peer = { id: GUEST, destroyed: false }
    guestPm.isHost = false

    const sendKey = randomBytes(32)
    const recvKey = randomBytes(32)
    hostPm.pairwiseRatchets.initSession(GUEST, sendKey, recvKey)
    guestPm.pairwiseRatchets.initSession(HOST, recvKey, sendKey)

    const sentToGuest: any[] = []
    hostPm.connections.set(GUEST, {
      open: true,
      peer: GUEST,
      send: (pkt: any) => sentToGuest.push(pkt),
    })

    useGameStore.setState({
      roomId: 'HIST',
      isHost: true,
      isOwner: true,
      connectionHostId: HOST,
      localPlayer: { ...useGameStore.getState().localPlayer, id: HOST, name: 'Host' },
    })

    useChatStore.setState({
      messages: [
        {
          id: 'welcome-msg',
          senderId: 'system',
          senderName: 'Lira Bot',
          channelId: 'general',
          content: 'welcome',
          timestamp: 1,
        },
        {
          id: 'm-gen-1',
          senderId: HOST,
          senderName: 'Host',
          channelId: 'general',
          content: 'Olá no geral',
          timestamp: 100,
        },
        {
          id: 'm-digi-user',
          senderId: HOST,
          senderName: 'Host',
          channelId: DIGIBOT_CHANNEL_ID,
          content: '/pick agumon',
          timestamp: 200,
        },
        {
          id: 'm-digi-bot',
          senderId: `bot:${DIGIBOT_ID}`,
          senderName: 'DigiBot',
          channelId: DIGIBOT_CHANNEL_ID,
          content: '',
          timestamp: 201,
          botId: DIGIBOT_ID,
          botEmbed: {
            title: 'Host fez parceria com Agumon!',
            description: 'Seu parceiro Lv. 5!',
          },
        },
        {
          id: 'm-dm-secret',
          senderId: HOST,
          senderName: 'Host',
          channelId: 'dm-host-other',
          recipientId: 'other',
          content: 'DM privada',
          timestamp: 250,
        },
        {
          id: 'm-zone-secret',
          senderId: HOST,
          senderName: 'Host',
          channelId: 'current-zone',
          zoneId: 'zone-a',
          content: 'Sala privada',
          timestamp: 260,
        },
      ],
    })

    await hostPm.sendRoomChatHistoryToPeer(GUEST)

    expect(sentToGuest).toHaveLength(1)
    expect(sentToGuest[0].type).toBe('E2EE_DIRECT_ENVELOPE')
    expect(sentToGuest[0].payload.kind).toBe('room-history')

    useGameStore.setState({
      roomId: 'HIST',
      isHost: false,
      isOwner: false,
      connectionHostId: HOST,
      localPlayer: { ...useGameStore.getState().localPlayer, id: GUEST, name: 'Convidado' },
    })
    useChatStore.setState({ messages: [] })

    await guestPm.handleIncomingDirectEnvelope(HOST, sentToGuest[0].payload)

    const guestMsgs = useChatStore.getState().messages
    expect(guestMsgs.map((m) => m.id)).toEqual(['m-gen-1', 'm-digi-user', 'm-digi-bot'])
    expect(guestMsgs[2].botEmbed?.title).toBe('Host fez parceria com Agumon!')
    expect(guestMsgs.every((m) => m.encrypted === true)).toBe(true)

    const spoofEnv = await guestPm.pairwiseRatchets.encryptJson(HOST, GUEST, HOST, {
      kind: 'room-history',
      messages: [
        {
          id: 'spoof-hist',
          senderId: HOST,
          senderName: 'Host',
          channelId: 'general',
          content: 'injetado',
          timestamp: 50,
        },
      ],
    })
    useChatStore.setState({ messages: [] })
    await hostPm.handleIncomingDirectEnvelope(GUEST, { ...spoofEnv, kind: 'room-history' })
    expect(useChatStore.getState().messages).toHaveLength(0)
  })
})
