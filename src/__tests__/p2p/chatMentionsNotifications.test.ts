import { afterEach, describe, expect, it, vi } from 'vitest'
import { shouldNotifyChatMessage, useChatStore } from '../../store/useChatStore'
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

  it('suppresses all popups in a muted channel (even when mentioned) and only counts unread mentions', () => {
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

    // Regular message in muted channel -> silent & does not increment unreadCount
    useChatStore.getState().addMessage({
      id: 'm-muted-1',
      senderId: 'other',
      senderName: 'Bia',
      channelId: 'social',
      content: 'oi pessoal',
      timestamp: 1,
    })
    expect(sendNotification).not.toHaveBeenCalled()
    expect(useChatStore.getState().channels.find((c) => c.id === 'social')?.unreadCount).toBe(0)

    // Mention in muted channel -> increments unreadCount to 1, still NO Windows popup
    useChatStore.getState().addMessage({
      id: 'm-muted-2',
      senderId: 'other',
      senderName: 'Bia',
      channelId: 'social',
      content: 'ei @Ana',
      timestamp: 2,
      mentions: [{ kind: 'person', id: 'ana', name: 'Ana', start: 3, end: 7 }],
    })
    expect(sendNotification).not.toHaveBeenCalled()
    expect(useChatStore.getState().channels.find((c) => c.id === 'social')?.unreadCount).toBe(1)

    // Subsequent regular message -> unreadCount stays 1, still silent
    useChatStore.getState().addMessage({
      id: 'm-muted-3',
      senderId: 'other',
      senderName: 'Bia',
      channelId: 'social',
      content: 'mais uma msg normal',
      timestamp: 3,
    })
    expect(sendNotification).not.toHaveBeenCalled()
    expect(useChatStore.getState().channels.find((c) => c.id === 'social')?.unreadCount).toBe(1)

    // Second mention -> unreadCount becomes 2, still NO Windows popup
    useChatStore.getState().addMessage({
      id: 'm-muted-4',
      senderId: 'other',
      senderName: 'Bia',
      channelId: 'social',
      content: '@Ana olha isso',
      timestamp: 4,
      mentions: [{ kind: 'person', id: 'ana', name: 'Ana', start: 0, end: 4 }],
    })
    expect(sendNotification).not.toHaveBeenCalled()
    expect(useChatStore.getState().channels.find((c) => c.id === 'social')?.unreadCount).toBe(2)

    // Mark as read resets unreadCount and unreadMentionCount to 0
    useChatStore.getState().markChannelAsRead('social')
    const socialAfterRead = useChatStore.getState().channels.find((c) => c.id === 'social')
    expect(socialAfterRead?.unreadCount).toBe(0)
    expect(socialAfterRead?.unreadMentionCount).toBe(0)
  })

  it('drops existing unreadCount to mention-only count when muting a channel', () => {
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

    // 2 regular + 1 mention while unmuted -> unreadCount = 3
    useChatStore.getState().addMessage({
      id: 'm-pre-1',
      senderId: 'other',
      senderName: 'Bia',
      channelId: 'social',
      content: 'msg 1',
      timestamp: 1,
    })
    useChatStore.getState().addMessage({
      id: 'm-pre-2',
      senderId: 'other',
      senderName: 'Bia',
      channelId: 'social',
      content: 'ei @Ana',
      timestamp: 2,
      mentions: [{ kind: 'person', id: 'ana', name: 'Ana', start: 3, end: 7 }],
    })
    useChatStore.getState().addMessage({
      id: 'm-pre-3',
      senderId: 'other',
      senderName: 'Bia',
      channelId: 'social',
      content: 'msg 3',
      timestamp: 3,
    })
    expect(useChatStore.getState().channels.find((c) => c.id === 'social')?.unreadCount).toBe(3)

    // Muting drops unreadCount to 1 (the mention)
    useChatStore.getState().toggleChannelMute('social')
    expect(useChatStore.getState().channels.find((c) => c.id === 'social')?.unreadCount).toBe(1)

    // Muting a channel with only regular unread messages drops unreadCount to 0
    useChatStore.setState({
      channels: [
        { id: 'general', name: 'general', type: 'general', unreadCount: 4 },
        { id: 'social', name: 'social', type: 'social', unreadCount: 1, unreadMentionCount: 1 },
      ],
    })
    useChatStore.getState().setChannelMuted('general', true)
    expect(useChatStore.getState().channels.find((c) => c.id === 'general')?.unreadCount).toBe(0)
  })

  it('suppresses popups/chime and counts only mentions for a muted DM channel', () => {
    useGameStore.setState({
      localPlayer: { ...game.localPlayer, id: 'ana', gameId: 'ana', name: 'Ana', status: 'available' },
      friends: ['other'],
      friendProfiles: { other: { id: 'other', actualUserId: 'other', name: 'Bia', lastSeen: 1 } },
    })
    useChatStore.setState({
      isChatOpen: false,
      activeChannelId: 'general',
      messages: [],
      lastReadByPeer: {},
      mutedChannelIds: { 'dm-ana-other': true },
      channels: [
        { id: 'general', name: 'general', type: 'general', unreadCount: 0 },
        { id: 'dm-ana-other', name: 'Bia', type: 'dm', unreadCount: 0, recipientId: 'other' },
      ],
    })

    // Unmentioned DM while muted
    useChatStore.getState().addMessage({
      id: 'dm-muted-1',
      senderId: 'other',
      senderName: 'Bia',
      recipientId: 'ana',
      channelId: 'dm-ana-other',
      content: 'oi na dm',
      timestamp: 10,
    })
    expect(sendNotification).not.toHaveBeenCalled()
    expect(playMessageNotificationChime).not.toHaveBeenCalled()
    expect(useChatStore.getState().channels.find((c) => c.id === 'dm-ana-other')?.unreadCount).toBe(0)
    expect(useChatStore.getState().getUnreadCountForFriend({ id: 'other', actualUserId: 'other', name: 'Bia' })).toBe(0)
    expect(useChatStore.getState().getTotalUnreadDMs()).toBe(0)

    // Mentioned DM while muted -> counts unread, NO popup, NO chime
    useChatStore.getState().addMessage({
      id: 'dm-muted-2',
      senderId: 'other',
      senderName: 'Bia',
      recipientId: 'ana',
      channelId: 'dm-ana-other',
      content: '@Ana responde aqui',
      timestamp: 20,
      mentions: [{ kind: 'person', id: 'ana', name: 'Ana', start: 0, end: 4 }],
    })
    expect(sendNotification).not.toHaveBeenCalled()
    expect(playMessageNotificationChime).not.toHaveBeenCalled()
    expect(useChatStore.getState().channels.find((c) => c.id === 'dm-ana-other')?.unreadCount).toBe(1)
    expect(useChatStore.getState().getUnreadCountForFriend({ id: 'other', actualUserId: 'other', name: 'Bia' })).toBe(1)
    expect(useChatStore.getState().getTotalUnreadDMs()).toBe(1)
  })

  it('suppresses channel and DM notifications when local status is busy unless mentioned (and never notifies if muted)', () => {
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

    // Mentioned while busy on unmuted channel -> notifies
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

    vi.clearAllMocks()

    // Mentioned while busy on muted channel -> drops previous non-mention unread, increments to 2 mentions, NO popup
    useChatStore.getState().setChannelMuted('social', true)
    expect(useChatStore.getState().channels.find((c) => c.id === 'social')?.unreadCount).toBe(1)
    useChatStore.getState().addMessage({
      id: 'm-busy-muted-mention',
      senderId: 'other',
      senderName: 'Bia',
      channelId: 'social',
      content: '@Ana no canal mutado',
      timestamp: 4,
      mentions: [{ kind: 'person', id: 'ana', name: 'Ana', start: 0, end: 4 }],
    })
    expect(sendNotification).not.toHaveBeenCalled()
    expect(useChatStore.getState().channels.find((c) => c.id === 'social')?.unreadCount).toBe(2)
  })

  it('shouldNotifyChatMessage always returns false when channel is muted', () => {
    expect(shouldNotifyChatMessage({ isDm: false, isCurrent: false, mentioned: true, isChannelMuted: true, localStatus: 'available' })).toBe(false)
    expect(shouldNotifyChatMessage({ isDm: true, isCurrent: false, mentioned: true, isChannelMuted: true, localStatus: 'busy' })).toBe(false)
    expect(shouldNotifyChatMessage({ isDm: false, isCurrent: false, mentioned: false, isChannelMuted: true })).toBe(false)
    expect(shouldNotifyChatMessage({ isDm: false, isCurrent: false, mentioned: true, isChannelMuted: false, localStatus: 'busy' })).toBe(true)
  })
})
