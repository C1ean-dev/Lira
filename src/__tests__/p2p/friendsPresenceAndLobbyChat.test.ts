import { describe, it, expect, beforeEach, vi } from 'vitest'
import { FriendsPresenceService } from '../../services/friendsPresenceService'
import { useGameStore } from '../../store/useGameStore'
import { useChatStore, getDmChannelId } from '../../store/useChatStore'
import { PublicRoomsService } from '../../services/publicRoomsService'
import { FriendProfile } from '../../types/game'
import { ChatMessage } from '../../types/chat'

describe('Friends Presence & Lobby Chat Integration', () => {
  beforeEach(() => {
    useGameStore.setState({
      localPlayer: {
        id: 'player-alice',
        name: 'Alice',
        x: 10,
        y: 10,
        direction: 'down',
        isMoving: false,
        avatar: { skin: '#ffd1a4', hair: '#000', hairStyle: 'short', shirtColor: '#4c6ef5', pantsColor: '#1a1f2c' },
      },
      friends: [],
      friendProfiles: {},
      roomId: null,
      roomName: 'Lobby',
    })

    useChatStore.setState({
      channels: [
        { id: 'general', name: 'general', type: 'general', unreadCount: 0 },
        { id: 'social', name: 'social', type: 'social', unreadCount: 0 },
        { id: 'current-zone', name: 'zona-atual', type: 'zone', unreadCount: 0 },
      ],
      messages: [],
      activeChannelId: 'general',
      isChatOpen: false,
    })
  })

  it('manages friend profiles in useGameStore', () => {
    const { addFriend, updateFriendProfile, removeFriend } = useGameStore.getState()

    addFriend({
      id: 'friend-bob',
      name: 'Bob',
      lastSeen: Date.now(),
      statusText: 'Disponível',
    })

    let state = useGameStore.getState()
    expect(state.friends).toContain('friend-bob')
    expect(state.friendProfiles['friend-bob']).toBeDefined()
    expect(state.friendProfiles['friend-bob'].name).toBe('Bob')

    updateFriendProfile('friend-bob', {
      lastRoomName: 'Sala de Testes',
      lastRoomCode: 'test-room-123',
    })

    state = useGameStore.getState()
    expect(state.friendProfiles['friend-bob'].lastRoomName).toBe('Sala de Testes')
    expect(state.friendProfiles['friend-bob'].lastRoomCode).toBe('test-room-123')

    removeFriend('friend-bob')
    state = useGameStore.getState()
    expect(state.friends).not.toContain('friend-bob')
    expect(state.friendProfiles['friend-bob']).toBeUndefined()
  })

  it('detects online status and room presence in FriendsPresenceService', () => {
    const service = FriendsPresenceService.getInstance()

    const bobProfile: FriendProfile = {
      id: 'bob-123',
      name: 'Bob',
      lastSeen: Date.now() - 50000,
    }

    const statusBefore = service.getFriendStatus(bobProfile)
    expect(statusBefore.isOnline).toBe(false)

    const handleMsg = (service as any).handleIncomingMessage.bind(service)
    handleMsg({
      type: 'PRESENCE_HEARTBEAT',
      presence: {
        userId: 'bob-123',
        name: 'Bob',
        roomCode: 'code-xyz',
        roomName: 'Espaço dos Desenvolvedores',
        inRoom: true,
        lastHeartbeat: Date.now(),
      },
      timestamp: Date.now(),
    })

    const statusAfter = service.getFriendStatus(bobProfile)
    expect(statusAfter.isOnline).toBe(true)
    expect(statusAfter.inRoom).toBe(true)
    expect(statusAfter.roomCode).toBe('code-xyz')
    expect(statusAfter.roomName).toBe('Espaço dos Desenvolvedores')

    handleMsg({
      type: 'PRESENCE_OFFLINE',
      userId: 'bob-123',
      timestamp: Date.now(),
    })

    const statusOffline = service.getFriendStatus(bobProfile)
    expect(statusOffline.isOnline).toBe(false)
  })

  const publishedRoom = {
    id: 'room-1', code: 'charlie-room', name: 'Escritório de Charlie',
    hostId: 'room-1-host', hostName: 'Charlie', playerCount: 1, maxPlayers: 20,
    color: '#4c6ef5', createdAt: Date.now(), lastHeartbeat: Date.now(), isServerPublished: true,
  }

  it('does not identify a friend by the display name of a public room host', () => {
    const service = FriendsPresenceService.getInstance()
    const rooms = vi.spyOn(PublicRoomsService.getInstance(), 'getRooms').mockReturnValue([publishedRoom])
    const charlieProfile: FriendProfile = {
      id: 'charlie-id',
      name: 'Charlie',
      lastSeen: 0,
    }

    const status = service.getFriendStatus(charlieProfile)
    rooms.mockRestore()
    expect(status).toMatchObject({ isOnline: false, inRoom: false, roomCode: null, roomName: null })
  })

  it('does not revive an expired presence while the last room is still published', () => {
    const service = FriendsPresenceService.getInstance()
    const friend = { id: 'former-guest', name: 'Guest', lastSeen: Date.now() }
    useGameStore.getState().addFriend(friend)
    const room = { ...publishedRoom, playerCount: 0 }
    const rooms = vi.spyOn(PublicRoomsService.getInstance(), 'getRooms').mockReturnValue([room])
    const clock = vi.spyOn(Date, 'now').mockReturnValue(friend.lastSeen)
    try {
      ;(service as any).handleIncomingMessage({
        type: 'PRESENCE_HEARTBEAT',
        presence: {
          userId: friend.id, name: friend.name, inRoom: true,
          roomCode: room.code, roomName: room.name, lastHeartbeat: friend.lastSeen,
        },
      })
      const stored = useGameStore.getState().friendProfiles[friend.id]
      expect(stored.lastRoomCode).toBe(room.code)
      expect(service.getFriendStatus(stored)).toMatchObject({ isOnline: true, inRoom: true })
      clock.mockReturnValue(friend.lastSeen + 9000)
      expect(service.getFriendStatus(stored)).toMatchObject({
        isOnline: false, inRoom: false, roomCode: null, roomName: null, lastSeen: stored.lastSeen,
      })
    } finally {
      clock.mockRestore()
      rooms.mockRestore()
    }
  })

  it('clears location from an invisible heartbeat and excludes it from online discovery', () => {
    const service = FriendsPresenceService.getInstance()
    const friend = { id: 'friend-invisible-lan', name: 'Carol', lastSeen: 100 }
    useGameStore.getState().addFriend(friend)
    const receive = (status: string) => (service as any).handleIncomingMessage({
      type: 'PRESENCE_HEARTBEAT',
      presence: {
        userId: friend.id, name: friend.name, status, statusText: 'Em reunião', inRoom: true,
        roomCode: 'ROOM-12', roomName: 'Sala 12', lastHeartbeat: Date.now(),
      },
      timestamp: Date.now(),
    })
    receive('available')
    const lastSeen = useGameStore.getState().friendProfiles[friend.id].lastSeen
    receive('invisible')

    const stored = useGameStore.getState().friendProfiles[friend.id]
    expect(service.getFriendStatus(stored)).toMatchObject({
      isOnline: false, inRoom: false, roomCode: null, roomName: null, statusText: 'Offline', lastSeen,
    })
    expect(stored.lastRoomName).toBeUndefined()
    expect(service.getAllPresences().some(p => p.userId === friend.id)).toBe(false)
  })

  it('persists and loads DMs in useChatStore', () => {
    const { addMessage } = useChatStore.getState()
    const channelId = getDmChannelId('player-alice', 'bob-123')

    const dm: ChatMessage = {
      id: 'msg-alice-bob-1',
      senderId: 'player-alice',
      senderName: 'Alice',
      channelId,
      recipientId: 'bob-123',
      content: 'Oi Bob, vamos nos reunir na sala?',
      timestamp: Date.now(),
    }

    addMessage(dm)

    const state = useChatStore.getState()
    expect(state.messages).toContainEqual(expect.objectContaining({ id: 'msg-alice-bob-1' }))

    const dmChannel = state.channels.find((c) => c.id === channelId)
    expect(dmChannel).toBeDefined()
    expect(dmChannel?.type).toBe('dm')
  })

  it('increments unread count when incoming DM arrives from a friend', () => {
    const { addMessage } = useChatStore.getState()
    const { addFriend } = useGameStore.getState()

    addFriend({
      id: 'friend-bob-xyz',
      name: 'Bob',
      actualUserId: 'bob-real-id',
      lastSeen: Date.now(),
    })

    const incomingDm: ChatMessage = {
      id: 'dm-bob-to-alice-1',
      senderId: 'bob-real-id',
      senderName: 'Bob',
      channelId: 'dm-friend-alice-abc-bob-real-id',
      recipientId: 'player-alice',
      recipientName: 'Alice',
      content: 'E aí Alice!',
      timestamp: Date.now(),
    }

    addMessage(incomingDm)

    const chatState = useChatStore.getState()
    const totalUnread = chatState.getTotalUnreadDMs()
    expect(totalUnread).toBe(1)

    const bobProfile = {
      id: 'friend-bob-xyz',
      name: 'Bob',
      actualUserId: 'bob-real-id',
    }

    const unreadBob = chatState.getUnreadCountForFriend(bobProfile)
    expect(unreadBob).toBe(1)

    const lastMsg = chatState.getLastMessageWithFriend(bobProfile)
    expect(lastMsg).toBeDefined()
    expect(lastMsg?.content).toBe('E aí Alice!')

    chatState.markPeerAsRead(['Bob', 'friend-bob-xyz', 'bob-real-id'])

    const afterReadState = useChatStore.getState()
    expect(afterReadState.getUnreadCountForFriend(bobProfile)).toBe(0)
    expect(afterReadState.getTotalUnreadDMs()).toBe(0)
  })

  it('sends friend request and creates pending request card message', () => {
    const { sendFriendRequest, getFriendRequestStatus } = useChatStore.getState()

    const reqId = sendFriendRequest({
      id: 'player-carol',
      name: 'Carol',
    })

    expect(reqId).toBeDefined()
    const reqStatus = getFriendRequestStatus('Carol')
    expect(reqStatus).toBeDefined()
    expect(reqStatus?.status).toBe('pending')
    expect(reqStatus?.toUserName).toBe('Carol')
    expect(reqStatus?.fromUserId).toBe('player-alice')

    const msgs = useChatStore.getState().messages
    const reqMsg = msgs.find((m) => m.friendRequest?.requestId === reqId)
    expect(reqMsg).toBeDefined()
    expect(reqMsg?.friendRequest?.status).toBe('pending')
  })

  it('handles accepting friend request with mutual friendship addition', () => {
    const incomingRequest: ChatMessage = {
      id: 'dm-req-bob-1',
      senderId: 'player-bob',
      senderName: 'Bob',
      channelId: 'dm-player-alice-player-bob',
      recipientId: 'player-alice',
      recipientName: 'Alice',
      content: '🤝 Enviou uma solicitação de amizade!',
      timestamp: Date.now(),
      friendRequest: {
        requestId: 'freq-bob-to-alice-101',
        fromUserId: 'player-bob',
        fromUserName: 'Bob',
        toUserId: 'player-alice',
        toUserName: 'Alice',
        status: 'pending',
      },
    }

    useChatStore.getState().addMessage(incomingRequest)

    expect(useChatStore.getState().getFriendRequestStatus('Bob')?.status).toBe('pending')
    expect(useGameStore.getState().friends).not.toContain('player-bob')

    useChatStore.getState().respondToFriendRequest('freq-bob-to-alice-101', 'accepted')

    expect(useChatStore.getState().getFriendRequestStatus('Bob')?.status).toBe('accepted')
    expect(useGameStore.getState().friends).toContain('player-bob')
    expect(useGameStore.getState().friendProfiles['player-bob']?.name).toBe('Bob')

    const msgs = useChatStore.getState().messages
    const acceptedMsg = msgs.find((m) => m.friendRequest?.requestId === 'freq-bob-to-alice-101')
    expect(acceptedMsg).toBeDefined()
    expect(acceptedMsg?.friendRequest?.status).toBe('accepted')

    useGameStore.setState({
      localPlayer: {
        id: 'player-bob',
        name: 'Bob',
        x: 0,
        y: 0,
        direction: 'down',
        isMoving: false,
      } as any,
      friends: [],
      friendProfiles: {},
    })

    useChatStore.getState().addMessage(acceptedMsg!)
    expect(useGameStore.getState().friends).toContain('player-alice')
    expect(useGameStore.getState().friendProfiles['player-alice']?.name).toBe('Alice')
  })

  it('handles declining friend request without adding to friends', () => {
    const incomingRequest: ChatMessage = {
      id: 'dm-req-eve-1',
      senderId: 'player-eve',
      senderName: 'Eve',
      channelId: 'dm-player-alice-player-eve',
      recipientId: 'player-alice',
      recipientName: 'Alice',
      content: '🤝 Enviou uma solicitação de amizade!',
      timestamp: Date.now(),
      friendRequest: {
        requestId: 'freq-eve-to-alice-202',
        fromUserId: 'player-eve',
        fromUserName: 'Eve',
        toUserId: 'player-alice',
        toUserName: 'Alice',
        status: 'pending',
      },
    }

    useChatStore.getState().addMessage(incomingRequest)
    expect(useChatStore.getState().getFriendRequestStatus('Eve')?.status).toBe('pending')

    useChatStore.getState().respondToFriendRequest('freq-eve-to-alice-202', 'declined')

    expect(useChatStore.getState().getFriendRequestStatus('Eve')?.status).toBe('declined')
    expect(useGameStore.getState().friends).not.toContain('player-eve')
  })
})
