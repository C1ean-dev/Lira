import { afterEach, describe, expect, it, vi } from 'vitest'
import { useChatStore } from '../../store/useChatStore'
import { useGameStore } from '../../store/useGameStore'
import { sendNotification } from '../../services/notificationService'
import { playMessageNotificationChime } from '../../utils/audioChime'

vi.mock('../../services/notificationService', () => ({ sendNotification: vi.fn() }))
vi.mock('../../utils/audioChime', () => ({ playMessageNotificationChime: vi.fn() }))
vi.mock('../../p2p/PeerManager', () => ({ PeerManager: { getInstance: () => ({}) } }))

const chat = useChatStore.getState()
const game = useGameStore.getState()

afterEach(() => {
  useChatStore.setState({ ...chat, mutedChannelIds: {} })
  useGameStore.setState(game)
  vi.clearAllMocks()
})

describe('chat mention, muted channel, and busy status notifications', () => {
  it('notifies a mentioned participant even when the chat is open', () => {
    useGameStore.setState({ localPlayer: { ...game.localPlayer, id: 'ana', gameId: 'ana', name: 'Ana', status: 'available' } })
    useChatStore.setState({
      isChatOpen: true,
      activeChannelId: 'general',
      messages: [],
      mutedChannelIds: {},
      channels: [{ id: 'general', name: 'general', type: 'general', unreadCount: 0 }],
    })
    useChatStore.getState().addMessage({
      id: 'm1',
      senderId: 'other',
      senderName: 'Bia',
      channelId: 'general',
      content: 'oi @Ana',
      timestamp: 1,
      mentions: [{ kind: 'person', id: 'ana', name: 'Ana', start: 3, end: 7 }],
    })
    expect(sendNotification).toHaveBeenCalledOnce()
    expect(sendNotification).toHaveBeenCalledWith(expect.objectContaining({ title: expect.stringContaining('mencionou') }))
  })

  it('suppresses notifications in a muted channel unless the user is mentioned', () => {
    useGameStore.setState({ localPlayer: { ...game.localPlayer, id: 'ana', gameId: 'ana', name: 'Ana', status: 'available' } })
    useChatStore.setState({
      isChatOpen: false,
      activeChannelId: 'general',
      messages: [],
      mutedChannelIds: {},
      channels: [
        { id: 'general', name: 'general', type: 'general', unreadCount: 0 },
        { id: 'social', name: 'social', type: 'social', unreadCount: 0 },
      ],
    })

    useChatStore.getState().toggleChannelMute('social')
    expect(useChatStore.getState().isChannelMuted('social')).toBe(true)

    // Regular message in muted channel -> silent
    useChatStore.getState().addMessage({
      id: 'm-muted-1',
      senderId: 'other',
      senderName: 'Bia',
      channelId: 'social',
      content: 'oi pessoal',
      timestamp: 1,
    })
    expect(sendNotification).not.toHaveBeenCalled()

    // Mention in muted channel -> notifies
    useChatStore.getState().addMessage({
      id: 'm-muted-2',
      senderId: 'other',
      senderName: 'Bia',
      channelId: 'social',
      content: 'ei @Ana',
      timestamp: 2,
      mentions: [{ kind: 'person', id: 'ana', name: 'Ana', start: 3, end: 7 }],
    })
    expect(sendNotification).toHaveBeenCalledOnce()
    expect(sendNotification).toHaveBeenCalledWith(expect.objectContaining({ title: expect.stringContaining('mencionou') }))
  })

  it('suppresses channel and DM notifications when local status is busy unless mentioned', () => {
    useGameStore.setState({ localPlayer: { ...game.localPlayer, id: 'ana', gameId: 'ana', name: 'Ana', status: 'busy' } })
    useChatStore.setState({
      isChatOpen: false,
      activeChannelId: 'general',
      messages: [],
      mutedChannelIds: {},
      channels: [
        { id: 'general', name: 'general', type: 'general', unreadCount: 0 },
        { id: 'social', name: 'social', type: 'social', unreadCount: 0 },
        { id: 'dm-ana-other', name: 'Bia', type: 'dm', unreadCount: 0, recipientId: 'other' },
      ],
    })

    // Unmentioned message in non-muted channel while busy -> silent
    useChatStore.getState().addMessage({
      id: 'm-busy-chan',
      senderId: 'other',
      senderName: 'Bia',
      channelId: 'social',
      content: 'alguém aí?',
      timestamp: 1,
    })
    expect(sendNotification).not.toHaveBeenCalled()

    // Unmentioned DM while busy -> silent (no chime, no notification)
    useChatStore.getState().addMessage({
      id: 'm-busy-dm',
      senderId: 'other',
      senderName: 'Bia',
      recipientId: 'ana',
      channelId: 'dm-ana-other',
      content: 'oi na dm',
      timestamp: 2,
    })
    expect(playMessageNotificationChime).not.toHaveBeenCalled()
    expect(sendNotification).not.toHaveBeenCalled()

    // Mentioned while busy -> notifies
    useChatStore.getState().addMessage({
      id: 'm-busy-mention',
      senderId: 'other',
      senderName: 'Bia',
      channelId: 'social',
      content: '@Ana urgente',
      timestamp: 3,
      mentions: [{ kind: 'person', id: 'ana', name: 'Ana', start: 0, end: 4 }],
    })
    expect(sendNotification).toHaveBeenCalledOnce()
  })
})
