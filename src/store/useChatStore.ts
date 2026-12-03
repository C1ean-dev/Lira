import { z } from 'zod'
import { createStoredState, getLocalStorage } from './persistedState'
import { reportStorageFailure } from '../utils/storageReport'
import {
  decryptDmPayload,
  encryptDmPayload,
  isEncryptedDmEnvelope,
  type EncryptedDmStorageEnvelope,
} from '../crypto/dmStorageCrypto'
import { chatMessageSchema } from '../validation/schemas'
import { create } from 'zustand'
import { Channel, ChatMessage, FriendRequestData, MessageDeliveryStatus, RoomChannel } from '../types/chat'
import { useGameStore, getLocalUserId } from './useGameStore'
import { playMessageNotificationChime } from '../utils/audioChime'
import { FriendsPresenceService } from '../services/friendsPresenceService'
import { PeerManager } from '../p2p/PeerManager'
import { sendNotification } from '../services/notificationService'
import { isUserId, isSameParticipant } from '../utils/userId'
import { registerReportContext } from '../utils/reportContext'
import {
  DEFAULT_ROOM_CHANNELS,
  DIGIBOT_CHANNEL_ID,
  DIGIBOT_DEFAULT_CHANNEL,
  DIGIBOT_ID,
  GENERAL_CHANNEL_ID,
  MAX_ROOM_CHANNELS,
  applyRoomChannels,
  canDeleteChannel,
  canRenameChannel,
  getRoomChannels,
  isRoomChannel,
  normalizeChannelName,
  validateChannelName,
} from '../utils/roomChannels'
import { buildRoomInviteMessage } from '../utils/roomInvite'
import { isPersonMentioned } from '../utils/chatMentions'
import { handleRoomChatMessageForBots } from '../services/bots/digimonRuntime'

export const getDmChannelId = (userId1: string, userId2: string): string => {
  const sorted = [userId1, userId2].sort()
  return `dm-${sorted[0]}-${sorted[1]}`
}

export const getLocalDmChannelId = (targetId: string): string => {
  const local = useGameStore.getState().localPlayer
  const localId = isUserId(targetId) ? getLocalUserId() : local?.id || 'local'
  return getDmChannelId(localId, targetId)
}

export const STATUS_RANK: Record<MessageDeliveryStatus, number> = {
  sent: 1,
  delivered: 2,
  read: 3,
}

export function shouldNotifyChatMessage(params: {
  isDm: boolean
  isCurrent: boolean
  mentioned: boolean
  isChannelMuted: boolean
  localStatus?: string
}): boolean {
  if (params.isChannelMuted) {
    return false
  }
  if (params.localStatus === 'busy') {
    return params.mentioned
  }
  return params.isDm || !params.isCurrent || params.mentioned
}

export type ChannelEditResult = { ok: true; channelId: string } | { ok: false; error: string }

interface ChatStore {
  channels: Channel[]
  activeChannelId: string
  messages: ChatMessage[]
  isChatOpen: boolean
  lastReadByPeer: Record<string, number>
  mutedChannelIds: Record<string, boolean>
  roomSendNotices: Record<string, { text: string; retry: boolean }>
  dmHistoryNotice: string | null
  setRoomSendNotice: (id: string, notice?: { text: string; retry: boolean }) => void

  setActiveChannel: (channelId: string) => void
  toggleChat: () => void
  setChatOpen: (open: boolean) => void
  toggleChannelMute: (channelId: string) => void
  setChannelMuted: (channelId: string, muted: boolean) => void
  isChannelMuted: (channelId: string) => boolean
  addMessage: (message: ChatMessage) => void
  mergeRoomHistory: (history: ChatMessage[]) => void
  updateMessageStatus: (messageId: string | string[], status: MessageDeliveryStatus) => void
  updateMessagesStatusForPeer: (peerIdOrName: string, status: MessageDeliveryStatus, upToTimestamp?: number) => void
  addReactionToMessage: (messageId: string, emoji: string, userId: string) => void
  markChannelAsRead: (channelId: string) => void
  markPeerAsRead: (peerIdentifiers: string[]) => void
  getUnreadCountForFriend: (friend: { id: string; name: string; actualUserId?: string }) => number
  getTotalUnreadDMs: () => number
  getLastMessageWithFriend: (friend: { id: string; name: string; actualUserId?: string }) => ChatMessage | null
  updateZoneChannel: (zoneName: string | null) => void
  openDirectMessage: (targetUser: { id: string; name: string }) => void
  sendFriendRequest: (target: { id?: string; name: string; avatar?: any }) => string
  respondToFriendRequest: (requestId: string, status: 'accepted' | 'declined') => void
  getFriendRequestStatus: (userIdOrName: string) => FriendRequestData | null

  createRoomChannel: (name: string) => ChannelEditResult
  renameRoomChannel: (channelId: string, name: string) => ChannelEditResult
  deleteRoomChannel: (channelId: string) => boolean
  installBotChannel: (bot: { id: string; channelId: string; channelName: string; description: string }) => ChannelEditResult
  removeBotChannel: (botId: string) => boolean
  setRoomChannels: (channels: RoomChannel[]) => void
  resetRoomChannels: () => void

  closeDirectMessage: (channelId: string) => void
  sendRoomInvite: (target: { id: string; name: string }) => boolean
}

const DEFAULT_CHANNELS: Channel[] = [
  {
    id: 'general',
    name: 'general',
    type: 'general',
    description: 'Canal de avisos e conversas gerais de todo o espaço',
    unreadCount: 0,
  },
  {
    id: 'social',
    name: 'social',
    type: 'social',
    description: 'Bate-papo descontraído, memes e café',
    unreadCount: 0,
  },
  {
    id: DIGIBOT_CHANNEL_ID,
    name: DIGIBOT_DEFAULT_CHANNEL.name,
    type: 'bot',
    description: DIGIBOT_DEFAULT_CHANNEL.description,
    botId: DIGIBOT_ID,
    unreadCount: 0,
  },
  {
    id: 'current-zone',
    name: 'zona-atual',
    type: 'zone',
    description: 'Mensagens exclusivas para quem está na mesma sala/mesa que você',
    unreadCount: 0,
  },
]

const SAVED_DMS_STORAGE_KEY = 'lira_saved_dms'
const SAVED_DM_CHANNELS_STORAGE_KEY = 'lira_saved_dm_channels'
const SAVED_LAST_READ_KEY = 'lira_saved_last_read_dms'
const SAVED_MUTED_CHANNELS_KEY = 'lira_muted_channels'

const channelSchema = z.custom<Channel>(value => !!value && typeof value === 'object' && typeof (value as Channel).id === 'string')
const savedDmChannels = createStoredState(SAVED_DM_CHANNELS_STORAGE_KEY, z.array(channelSchema), [])
const lastReadPreferences = createStoredState(SAVED_LAST_READ_KEY, z.record(z.string(), z.number().finite()), {})
const mutedChannelsPreferences = createStoredState(SAVED_MUTED_CHANNELS_KEY, z.record(z.string(), z.boolean()), {})
const loadSavedDmChannels = () => savedDmChannels.getState()

function dedupeFriendRequestMessages(messages: ChatMessage[]): ChatMessage[] {
  const seenRequestIds = new Set<string>()
  const seenAcceptedChannels = new Set<string>()
  return messages.map(m => {
    if (!m.friendRequest) return m
    const reqId = m.friendRequest.requestId, chId = m.channelId || ''
    if (seenRequestIds.has(reqId) || (m.friendRequest.status === 'accepted' && chId && seenAcceptedChannels.has(chId))) {
      const { friendRequest, ...rest } = m
      return rest
    }
    seenRequestIds.add(reqId)
    if (m.friendRequest.status === 'accepted' && chId) seenAcceptedChannels.add(chId)
    return m
  })
}

function readInitialSavedDmState(): {
  messages: ChatMessage[]
  pendingEnvelope: EncryptedDmStorageEnvelope | null
  needsMigration: boolean
  readFailed?: boolean
  raw?: string | null
} {
  let raw: string | null | undefined
  try {
    const storage = getLocalStorage()
    if (!storage) return { messages: [], pendingEnvelope: null, needsMigration: false }
    raw = storage.getItem(SAVED_DMS_STORAGE_KEY)
    if (!raw) return { messages: [], pendingEnvelope: null, needsMigration: false }
    const data: unknown = JSON.parse(raw)
    const value =
      data && typeof data === 'object' && 'state' in data && 'version' in data
        ? (data as { state: unknown }).state
        : data
    if (isEncryptedDmEnvelope(value)) {
      return { messages: [], pendingEnvelope: value, needsMigration: false, raw }
    }
    const result = z.array(chatMessageSchema).safeParse(value)
    if (!result.success) throw result.error
    const normalized = dedupeFriendRequestMessages(result.data)
    return { messages: normalized, pendingEnvelope: null, needsMigration: normalized.length > 0 }
  } catch (error) {
    reportStorageFailure('read', SAVED_DMS_STORAGE_KEY, error)
    return { messages: [], pendingEnvelope: null, needsMigration: false, readFailed: true, raw }
  }
}

let dmPersistSeq = 0
let dmPersistQueue: Promise<void> = Promise.resolve()
let dmStartupReady: Promise<boolean>
let dmHistoryRecovered = false
let dmRecoveryKey: string | undefined

async function persistEncryptedDmMessages(): Promise<void> {
  const seq = ++dmPersistSeq
  const task = dmPersistQueue.then(async () => {
    const needsRecovery = !(await dmStartupReady) && !dmHistoryRecovered
    if (seq !== dmPersistSeq) return
    try {
      const snapshot = useChatStore.getState().messages
        .filter(m => m.channelId?.startsWith('dm-') || !!m.recipientId)
        .slice(-300)
      const envelope = await encryptDmPayload(JSON.stringify(snapshot))
      if (seq !== dmPersistSeq) return
      const target = getLocalStorage()
      if (!target) throw new Error('Armazenamento local indisponível')
      if (needsRecovery) {
        const latest = target.getItem(SAVED_DMS_STORAGE_KEY)
        if (latest !== null) {
          if (initialDmState.raw !== latest) throw new Error('O histórico foi alterado em outra instância')
          dmRecoveryKey ??= `${SAVED_DMS_STORAGE_KEY}_recovery_${crypto.randomUUID()}`
          target.setItem(dmRecoveryKey, latest)
        }
      }
      target.setItem(SAVED_DMS_STORAGE_KEY, JSON.stringify(envelope))
      if (needsRecovery) dmHistoryRecovered = true
      useChatStore.setState({ dmHistoryNotice: dmRecoveryKey
        ? 'O histórico anterior ficou guardado para recuperação. As novas DMs estão sendo salvas.' : null })
    } catch (error) {
      reportStorageFailure('write', SAVED_DMS_STORAGE_KEY, error)
      useChatStore.setState({ dmHistoryNotice: 'Não foi possível salvar as DMs neste dispositivo.' })
    }
  })
  dmPersistQueue = task.catch(() => {})
  return task
}

export async function flushDmPersistence(): Promise<void> {
  await dmPersistQueue
}

const loadSavedLastRead = () => lastReadPreferences.getState()
const saveLastRead = (data: Record<string, number>) => lastReadPreferences.setState(data, true)
const loadSavedMutedChannels = () => mutedChannelsPreferences.getState()
const saveMutedChannels = (data: Record<string, boolean>) => mutedChannelsPreferences.setState(data, true)
const persistDmsAndChannels = (channels: Channel[]) => {
  void persistEncryptedDmMessages()
  savedDmChannels.setState(channels.filter(c => c.type === 'dm'), true)
}

const savedChannels = loadSavedDmChannels()
const initialDmState = readInitialSavedDmState()
const savedMessages = initialDmState.messages
const savedLastRead = loadSavedLastRead()
const savedMutedChannels = loadSavedMutedChannels()

export const useChatStore = create<ChatStore>((set, get) => ({
  roomSendNotices: {},
  dmHistoryNotice: initialDmState.readFailed ? 'Não foi possível abrir o histórico de DMs.' : null,
  setRoomSendNotice: (id, notice) => set(state => {
    const { [id]: previous, ...remaining } = state.roomSendNotices
    if (!notice && !previous) return state
    return { roomSendNotices: notice
      ? Object.fromEntries([...Object.entries(remaining), [id, notice]].slice(-300))
      : remaining }
  }),
  channels: [...DEFAULT_CHANNELS, ...savedChannels],
  activeChannelId: 'general',
  messages: [
    {
      id: 'welcome-msg',
      senderId: 'system',
      senderName: 'Lira Bot',
      channelId: 'general',
      content: '👋 Bem-vindo ao seu espaço virtual Lira! Use WASD ou clique com o mouse para andar pelo escritório.',
      timestamp: Date.now(),
    },
    ...savedMessages,
  ],
  isChatOpen: false,
  lastReadByPeer: savedLastRead,
  mutedChannelIds: savedMutedChannels,

  setActiveChannel: (channelId) => {
    set((state) => ({
      activeChannelId: channelId,
      channels: state.channels.map((c) => (c.id === channelId ? { ...c, unreadCount: 0, unreadMentionCount: 0 } : c)),
    }))
    get().markChannelAsRead(channelId)
  },

  toggleChat: () => set((state) => ({ isChatOpen: !state.isChatOpen })),
  setChatOpen: (open) => set({ isChatOpen: open }),

  toggleChannelMute: (channelId) =>
    set((state) => {
      const currentlyMuted = Boolean(state.mutedChannelIds[channelId])
      const next = { ...state.mutedChannelIds }
      if (currentlyMuted) {
        delete next[channelId]
        saveMutedChannels(next)
        return { mutedChannelIds: next }
      }
      next[channelId] = true
      saveMutedChannels(next)
      let dmChanged = false
      const channels = state.channels.map((c) => {
        if (c.id !== channelId) return c
        if (c.type === 'dm') dmChanged = true
        return { ...c, unreadCount: c.unreadMentionCount || 0 }
      })
      if (dmChanged) persistDmsAndChannels(channels)
      return { mutedChannelIds: next, channels }
    }),

  setChannelMuted: (channelId, muted) =>
    set((state) => {
      const next = { ...state.mutedChannelIds }
      if (muted) {
        next[channelId] = true
        saveMutedChannels(next)
        let dmChanged = false
        const channels = state.channels.map((c) => {
          if (c.id !== channelId) return c
          if (c.type === 'dm') dmChanged = true
          return { ...c, unreadCount: c.unreadMentionCount || 0 }
        })
        if (dmChanged) persistDmsAndChannels(channels)
        return { mutedChannelIds: next, channels }
      }
      delete next[channelId]
      saveMutedChannels(next)
      return { mutedChannelIds: next }
    }),

  isChannelMuted: (channelId) => Boolean(get().mutedChannelIds[channelId]),

  openDirectMessage: (targetUser) => {
    const channelId = getLocalDmChannelId(targetUser.id)

    set((state) => {
      const existing = state.channels.find(
        (c) =>
          c.id === channelId ||
          (c.type === 'dm' &&
            (c.recipientId === targetUser.id ||
              (targetUser.id && c.id.includes(targetUser.id))))
      )
      const targetChannelId = existing ? existing.id : channelId

      let channels = state.channels
      if (!existing) {
        const newDmChannel: Channel = {
          id: targetChannelId,
          name: targetUser.name,
          type: 'dm',
          description: `Conversa direta com ${targetUser.name}`,
          unreadCount: 0,
          unreadMentionCount: 0,
          recipientId: targetUser.id,
        }
        channels = [...channels, newDmChannel]
      } else {
        channels = channels.map((c) =>
          c.id === targetChannelId
            ? { ...c, name: targetUser.name, unreadCount: 0, unreadMentionCount: 0, recipientId: targetUser.id }
            : c
        )
      }

      persistDmsAndChannels(channels)

      return {
        channels,
        activeChannelId: targetChannelId,
        isChatOpen: true,
      }
    })

    get().markChannelAsRead(get().activeChannelId)
  },

  addMessage: (message) => {
    let botTriggerMessage: ChatMessage | null = null
    set((state) => {
      const local = useGameStore.getState().localPlayer
      const alreadyHasMessage = state.messages.some((m) => m.id === message.id)
      const localId = local?.id || 'local'
      const isFromMe =
        message.senderId === localId ||
        (local.gameId && message.senderId === local.gameId)

      const isDm = message.channelId?.startsWith('dm-') || !!message.recipientId
      let targetChannelId = message.channelId

      const otherParticipantId = isFromMe ? message.recipientId : message.senderId
      const otherParticipantName = isFromMe ? message.recipientName : message.senderName
      const canMatchByName = !isUserId(otherParticipantId)

      const channelIndex = state.channels.findIndex(
        (c) =>
          c.id === targetChannelId ||
          (isDm &&
            c.type === 'dm' &&
            ((otherParticipantId && (c.recipientId === otherParticipantId || c.id.includes(otherParticipantId))) ||
             (canMatchByName &&
               !isUserId(c.recipientId) &&
               otherParticipantName &&
               c.name.toLowerCase() === otherParticipantName.toLowerCase())))
      )

      if (channelIndex !== -1) {
        targetChannelId = state.channels[channelIndex].id
      }

      if (channelIndex === -1 && !isDm) return state

      const isCurrent =
        state.isChatOpen &&
        (state.activeChannelId === targetChannelId ||
          (channelIndex !== -1 && state.activeChannelId === state.channels[channelIndex].id))

      const mentioned = isPersonMentioned(
        message.content || '',
        message.mentions,
        [local.id, local.gameId, getLocalUserId()]
      )
      const isChannelMuted = Boolean(state.mutedChannelIds[targetChannelId])
      const shouldIncrementUnread = !isCurrent && !isFromMe && !alreadyHasMessage
      const shouldCountUnread = shouldIncrementUnread && (!isChannelMuted || mentioned)
      const shouldCountMention = shouldIncrementUnread && mentioned

      let updatedChannels = state.channels

      if (channelIndex === -1) {
        const otherName = isFromMe ? (message.recipientName || 'Amigo') : message.senderName
        const newChannel: Channel = {
          id: targetChannelId,
          name: otherName,
          type: isDm ? 'dm' : 'general',
          description: isDm ? `Conversa direta com ${otherName}` : undefined,
          unreadCount: shouldCountUnread ? 1 : 0,
          unreadMentionCount: shouldCountMention ? 1 : 0,
          recipientId: otherParticipantId || undefined,
        }
        updatedChannels = [...updatedChannels, newChannel]
      } else {
        updatedChannels = state.channels.map((c, idx) => {
          if (idx === channelIndex && shouldCountUnread) {
            return {
              ...c,
              unreadCount: c.unreadCount + 1,
              unreadMentionCount: shouldCountMention
                ? (c.unreadMentionCount || 0) + 1
                : (c.unreadMentionCount || 0),
            }
          }
          return c
        })
      }

      let normalizedMessage: ChatMessage = {
        ...message,
        channelId: targetChannelId,
        status: message.status || (isFromMe ? 'sent' : isCurrent ? 'read' : 'delivered'),
      }

      let nextMessages = [...state.messages]
      let incomingReq = normalizedMessage.friendRequest

      if (incomingReq) {
        const gameStore = useGameStore.getState()
        const amISender =
          incomingReq.fromUserId === localId ||
          (local?.gameId && incomingReq.fromUserId === local.gameId)
        const peerId = amISender ? incomingReq.toUserId : incomingReq.fromUserId
        const peerName = amISender ? incomingReq.toUserName : incomingReq.fromUserName
        const isAlreadyFriend = gameStore.friends.some((key) =>
          isSameParticipant(gameStore.friendProfiles[key] || { id: key }, peerId, peerName)
        )

        if (incomingReq.status === 'accepted' && !amISender && !isAlreadyFriend) {
          incomingReq = { ...incomingReq, status: 'pending' }
          normalizedMessage = { ...normalizedMessage, friendRequest: incomingReq }
        }

        const requestId = incomingReq.requestId
        const existingReqIndex = nextMessages.findIndex(
          (m) => m.friendRequest?.requestId === requestId
        )
        if (existingReqIndex !== -1) {
          const currentStatus = nextMessages[existingReqIndex].friendRequest?.status
          let resolvedStatus = incomingReq.status
          if (currentStatus === 'accepted' || currentStatus === 'declined') {
            resolvedStatus = currentStatus
          }
          if (isAlreadyFriend) {
            resolvedStatus = 'accepted'
          }

          nextMessages[existingReqIndex] = {
            ...nextMessages[existingReqIndex],
            friendRequest: {
              ...nextMessages[existingReqIndex].friendRequest!,
              status: resolvedStatus,
            },
          }
        }

        const effectiveStatus = isAlreadyFriend ? 'accepted' : incomingReq.status
        if (effectiveStatus === 'accepted') {
          if (peerId && peerName) {
            useGameStore.getState().addFriend({
              id: peerId,
              name: peerName,
              actualUserId: peerId,
              lastSeen: Date.now(),
            })
          }
        }

        if (existingReqIndex !== -1) {
          if (!alreadyHasMessage && normalizedMessage.content) {
            const { friendRequest, ...plainMsg } = normalizedMessage
            nextMessages = [...nextMessages, plainMsg]
          }
        } else if (isAlreadyFriend) {
          if (!alreadyHasMessage && normalizedMessage.content) {
            const { friendRequest, ...plainMsg } = normalizedMessage
            nextMessages = [...nextMessages, plainMsg]
          }
        } else if (!alreadyHasMessage) {
          nextMessages = [...nextMessages, normalizedMessage]
        }
      } else {
        if (!alreadyHasMessage) {
          nextMessages = [...nextMessages, normalizedMessage]
        }
      }

      const shouldNotify =
        !alreadyHasMessage &&
        Boolean(message.senderId) &&
        !isFromMe &&
        message.senderId !== 'system' &&
        shouldNotifyChatMessage({
          isDm,
          isCurrent,
          mentioned,
          isChannelMuted,
          localStatus: local.status,
        })

      if (isDm) {
        persistDmsAndChannels(updatedChannels)
        if (shouldNotify) {
          playMessageNotificationChime()
        }
      }

      if (isDm && !isFromMe && message.senderId) {
        const ackStatus: MessageDeliveryStatus = isCurrent ? 'read' : 'delivered'
        try {
          FriendsPresenceService.getInstance().sendMessageStatusReceipt({
            senderId: getLocalUserId(),
            senderName: local.name,
            recipientId: message.senderId,
            recipientName: message.senderName,
            channelId: targetChannelId,
            messageId: message.id,
            status: ackStatus,
            timestamp: Date.now(),
            upToTimestamp: message.timestamp,
          })
        } catch (e) {}
        try {
          PeerManager.getInstance().sendMessageStatus(
            message.senderId,
            targetChannelId,
            ackStatus,
            message.id,
            message.timestamp
          )
        } catch (e) {}
      }

      if (shouldNotify) {
        sendNotification({
          title: mentioned ? `${message.senderName} mencionou você` : isDm ? `Mensagem de ${message.senderName}` : `#${message.channelId} - ${message.senderName}`,
          body: message.content,
          soundType: 'message',
          tag: `chat-${message.id}`,
          onClick: () => {
            get().setActiveChannel(targetChannelId)
            get().setChatOpen(true)
          },
        })
      }

      const targetChannel = channelIndex !== -1 ? updatedChannels[channelIndex] : undefined
      if (
        !alreadyHasMessage &&
        !isDm &&
        targetChannel?.type === 'bot' &&
        !normalizedMessage.botId &&
        normalizedMessage.senderId !== 'system' &&
        normalizedMessage.senderId !== 'sistema' &&
        !normalizedMessage.senderId.startsWith('bot:')
      ) {
        botTriggerMessage = normalizedMessage
      }

      return {
        messages: nextMessages,
        channels: updatedChannels,
      }
    })
    if (botTriggerMessage) {
      const msgForBot = botTriggerMessage
      queueMicrotask(() => {
        void handleRoomChatMessageForBots(msgForBot)
      })
    }
  },

  mergeRoomHistory: (history) =>
    set((state) => {
      if (!Array.isArray(history) || history.length === 0) return state
      const validChannelIds = new Set(state.channels.filter(isRoomChannel).map((c) => c.id))
      const existingIds = new Set(state.messages.map((m) => m.id))
      const incoming: ChatMessage[] = []

      for (const m of history) {
        if (!m || typeof m.id !== 'string' || existingIds.has(m.id)) continue
        if (m.recipientId || m.zoneId || !m.channelId || m.channelId.startsWith('dm-')) continue
        if (!validChannelIds.has(m.channelId)) continue
        existingIds.add(m.id)
        incoming.push({
          ...m,
          status: m.status || 'read',
          encrypted: m.encrypted ?? true,
        })
      }

      if (incoming.length === 0) return state

      const nonRoomMessages: ChatMessage[] = []
      const roomMessages: Array<{ msg: ChatMessage; order: number }> = []
      let order = 0

      for (const msg of state.messages) {
        if (!msg.recipientId && !msg.zoneId && msg.channelId && !msg.channelId.startsWith('dm-') && validChannelIds.has(msg.channelId)) {
          roomMessages.push({ msg, order: order++ })
        } else {
          nonRoomMessages.push(msg)
        }
      }
      for (const msg of incoming) {
        roomMessages.push({ msg, order: order++ })
      }

      roomMessages.sort((a, b) => a.msg.timestamp - b.msg.timestamp || a.order - b.order)

      return {
        messages: [...nonRoomMessages, ...roomMessages.map((item) => item.msg)],
      }
    }),

  updateMessageStatus: (messageIdOrIds, status) => {
    const ids = Array.isArray(messageIdOrIds) ? messageIdOrIds : [messageIdOrIds]
    if (ids.length === 0) return

    set((state) => {
      const newRank = STATUS_RANK[status] || 1
      let changed = false
      const updatedMessages = state.messages.map((m) => {
        if (ids.includes(m.id)) {
          const currentRank = STATUS_RANK[m.status || 'sent'] || 1
          if (newRank > currentRank) {
            changed = true
            return { ...m, status }
          }
        }
        return m
      })

      if (!changed) return state

      persistDmsAndChannels(state.channels)
      return { messages: updatedMessages }
    })
  },

  updateMessagesStatusForPeer: (peerIdOrName, status, upToTimestamp = Date.now()) => {
    const peerLower = (peerIdOrName || '').trim().toLowerCase()
    if (!peerLower) return

    set((state) => {
      const local = useGameStore.getState().localPlayer
      const localId = local?.id || 'local'
      const localGameId = local?.gameId
      const newRank = STATUS_RANK[status] || 1

      let changed = false
      const updatedMessages = state.messages.map((m) => {
        const isFromMe =
          m.senderId === localId ||
          (localGameId && m.senderId === localGameId)
        if (!isFromMe) return m

        const rIdLower = (m.recipientId || '').toLowerCase()
        const rNameLower = (m.recipientName || '').toLowerCase()
        const channelLower = (m.channelId || '').toLowerCase()

        const isMatch =
          rIdLower === peerLower ||
          rNameLower === peerLower ||
          channelLower.includes(peerLower)

        if (isMatch && m.timestamp <= upToTimestamp) {
          const currentRank = STATUS_RANK[m.status || 'sent'] || 1
          if (newRank > currentRank) {
            changed = true
            return { ...m, status }
          }
        }
        return m
      })

      if (!changed) return state

      persistDmsAndChannels(state.channels)
      return { messages: updatedMessages }
    })
  },

  addReactionToMessage: (messageId, emoji, userId) =>
    set((state) => ({
      messages: state.messages.map((m) => {
        if (m.id !== messageId) return m
        const currentReactions = { ...(m.reactions || {}) }
        const users = currentReactions[emoji] || []
        if (users.includes(userId)) {
          currentReactions[emoji] = users.filter((u) => u !== userId)
          if (currentReactions[emoji].length === 0) {
            delete currentReactions[emoji]
          }
        } else {
          currentReactions[emoji] = [...users, userId]
        }
        return { ...m, reactions: currentReactions }
      }),
    })),

  markChannelAsRead: (channelId) => {
    const state = get()
    const targetChannel = state.channels.find((c) => c.id === channelId)
    set((s) => ({
      channels: s.channels.map((c) => (c.id === channelId ? { ...c, unreadCount: 0, unreadMentionCount: 0 } : c)),
    }))
    if (targetChannel && targetChannel.type === 'dm') {
      const identifiers = [targetChannel.recipientId, targetChannel.name].filter(Boolean) as string[]
      if (identifiers.length > 0) {
        state.markPeerAsRead(identifiers)
      }
    }
  },

  markPeerAsRead: (peerIdentifiers: string[]) => {
    const now = Date.now()
    set((state) => {
      const nextLastRead = { ...state.lastReadByPeer }
      const normalizedIds = peerIdentifiers
        .map((id) => (id || '').trim().toLowerCase())
        .filter(Boolean)

      normalizedIds.forEach((id) => {
        nextLastRead[id] = now
      })
      saveLastRead(nextLastRead)

      const updatedChannels = state.channels.map((c) => {
        if (c.type !== 'dm') return c
        const cNameLower = (c.name || '').trim().toLowerCase()
        const cRecipientLower = (c.recipientId || '').trim().toLowerCase()
        const isMatch = normalizedIds.some(
          (nid) =>
            c.id.toLowerCase() === nid ||
            c.id.toLowerCase().includes(nid) ||
            cNameLower === nid ||
            cRecipientLower === nid
        )
        if (isMatch) {
          return { ...c, unreadCount: 0, unreadMentionCount: 0 }
        }
        return c
      })

      persistDmsAndChannels(updatedChannels)
      return {
        lastReadByPeer: nextLastRead,
        channels: updatedChannels,
      }
    })

    try {
      peerIdentifiers.forEach((peerId) => {
        if (!peerId) return
        FriendsPresenceService.getInstance().sendReadReceipt(peerId, peerId, undefined, now)
        try {
          PeerManager.getInstance().sendMessageStatus(peerId, undefined, 'read', undefined, now)
        } catch (e) {}
      })
    } catch (e) {}
  },

  getUnreadCountForFriend: (friend) => {
    const state = get()
    const local = useGameStore.getState().localPlayer
    const localIds = [local.id, local.gameId, getLocalUserId()]
    const friendNameLower = friend.name.trim().toLowerCase()

    const lastRead = Math.max(
      state.lastReadByPeer[friend.id.toLowerCase()] || 0,
      friend.actualUserId ? (state.lastReadByPeer[friend.actualUserId.toLowerCase()] || 0) : 0,
      state.lastReadByPeer[friendNameLower] || 0
    )

    let unreadFromChannels = 0
    const targetChannelId = getLocalDmChannelId(friend.id)
    const actualChannelId = friend.actualUserId ? getLocalDmChannelId(friend.actualUserId) : null
    let isMutedDm =
      Boolean(state.mutedChannelIds[targetChannelId]) ||
      Boolean(actualChannelId && state.mutedChannelIds[actualChannelId])

    state.channels.forEach((c) => {
      if (c.type !== 'dm') return
      const matches =
        c.id === targetChannelId ||
        (actualChannelId && c.id === actualChannelId) ||
        c.recipientId === friend.id ||
        (friend.actualUserId && c.recipientId === friend.actualUserId) ||
        (!isUserId(c.recipientId) && c.name && c.name.toLowerCase() === friendNameLower) ||
        (c.id && c.id.includes(friend.id)) ||
        (friend.actualUserId && c.id && c.id.includes(friend.actualUserId))

      if (matches) {
        if (state.mutedChannelIds[c.id]) isMutedDm = true
        if (c.unreadCount > 0) {
          unreadFromChannels += c.unreadCount
        }
      }
    })

    let unreadFromMessages = 0
    state.messages.forEach((m) => {
      const isDmMsg = m.channelId?.startsWith('dm-') || !!m.recipientId
      if (!isDmMsg) return
      if (isSameParticipant(local, m.senderId, m.senderName)) return

      if (isSameParticipant(friend, m.senderId, m.senderName) && m.timestamp > lastRead) {
        const msgMuted = isMutedDm || Boolean(m.channelId && state.mutedChannelIds[m.channelId])
        if (!msgMuted || isPersonMentioned(m.content || '', m.mentions, localIds)) {
          unreadFromMessages++
        }
      }
    })

    return Math.max(unreadFromMessages, unreadFromChannels)
  },

  getTotalUnreadDMs: () => {
    const state = get()
    const gameStore = useGameStore.getState()
    const friends = gameStore.friends
    const profiles = gameStore.friendProfiles

    let total = 0
    friends.forEach((id) => {
      const p = profiles[id] || { id, name: 'Amigo', lastSeen: 0 }
      total += state.getUnreadCountForFriend(p)
    })

    state.channels.forEach((c) => {
      if (c.type === 'dm' && c.unreadCount > 0) {
        const isFriendChannel = friends.some((fid) => {
          const fp = profiles[fid]
          return (
            c.recipientId === fid ||
            (fp?.actualUserId && c.recipientId === fp.actualUserId) ||
            (!isUserId(c.recipientId) && fp?.name && c.name.toLowerCase() === fp.name.toLowerCase())
          )
        })
        if (!isFriendChannel) {
          total += c.unreadCount
        }
      }
    })

    return total
  },

  getLastMessageWithFriend: (friend) => {
    const state = get()

    for (let i = state.messages.length - 1; i >= 0; i--) {
      const m = state.messages[i]

      const isMatch =
        isSameParticipant(friend, m.senderId, m.senderName) ||
        isSameParticipant(friend, m.recipientId, m.recipientName)

      if (isMatch) {
        return m
      }
    }
    return null
  },

  updateZoneChannel: (zoneName) =>
    set((state) => ({
      channels: state.channels.map((c) => {
        if (c.type === 'zone') {
          return {
            ...c,
            name: zoneName ? zoneName.toLowerCase().replace(/\s+/g, '-') : 'sem-zona',
            description: zoneName
              ? `Mensagens exclusivas da sala "${zoneName}"`
              : 'Entre em uma sala demarcada para conversar com o time local',
          }
        }
        return c
      }),
    })),

  sendFriendRequest: (target) => {
    const state = get()
    const gameStore = useGameStore.getState()
    const local = gameStore.localPlayer
    const localId = getLocalUserId()
    const targetName = target.name.trim()
    const targetId = target.id || `friend-${targetName.toLowerCase().replace(/\s+/g, '-')}`

    if (
      targetId === localId ||
      targetId === local.id ||
      (local.gameId && targetId === local.gameId)
    ) {
      return ''
    }

    const isAlreadyFriend = gameStore.friends.some((key) => {
      const fp = gameStore.friendProfiles[key] || { id: key }
      return (
        key === targetId ||
        (fp.actualUserId && fp.actualUserId === targetId) ||
        (fp.gameId && fp.gameId === targetId) ||
        isSameParticipant(fp, targetId, targetName)
      )
    })
    if (isAlreadyFriend) {
      state.openDirectMessage({ id: targetId, name: targetName })
      return ''
    }

    const existingReq = state.getFriendRequestStatus(targetId) || state.getFriendRequestStatus(targetName)
    if (existingReq?.status === 'pending') {
      state.openDirectMessage({ id: targetId, name: targetName })
      return existingReq.requestId
    }

    const channelId = getLocalDmChannelId(targetId)
    const requestId = `freq-${Date.now()}-${Math.random().toString(36).substring(2, 8)}`

    const friendRequest: FriendRequestData = {
      requestId,
      fromUserId: localId,
      fromUserName: local.name || 'Você',
      toUserId: targetId,
      toUserName: targetName,
      status: 'pending',
    }

    const newMsg: ChatMessage = {
      id: `dm-freq-${Date.now()}-${Math.random().toString(36).substring(2, 8)}`,
      senderId: localId,
      senderName: local.name || 'Você',
      channelId,
      recipientId: targetId,
      recipientName: targetName,
      content: `🤝 Enviou uma solicitação de amizade para ${targetName}!`,
      timestamp: Date.now(),
      avatarConfig: local.avatar,
      friendRequest,
      status: 'sent',
    }

    state.openDirectMessage({ id: targetId, name: targetName })

    get().addMessage(newMsg)

    FriendsPresenceService.getInstance().sendDirectMessage(newMsg)
    try {
      PeerManager.getInstance().sendChatMessage(newMsg)
    } catch (e) {
    }

    return requestId
  },

  respondToFriendRequest: (requestId: string, status: 'accepted' | 'declined') => {
    const state = get()
    const local = useGameStore.getState().localPlayer
    const localId = local?.id || 'local'

    const targetIndex = state.messages.findIndex(
      (m) => m.friendRequest?.requestId === requestId
    )
    if (targetIndex === -1) return

    const originalMsg = state.messages[targetIndex]
    const req = originalMsg.friendRequest
    if (!req) return

    if (req.status === status) return

    const updatedReq: FriendRequestData = {
      ...req,
      status,
    }

    if (status === 'accepted') {
      const requesterId = req.fromUserId
      const requesterName = req.fromUserName
      useGameStore.getState().addFriend({
        id: requesterId,
        name: requesterName,
        actualUserId: requesterId,
        lastSeen: Date.now(),
      })
    }

    const updatedOriginalMsg: ChatMessage = {
      ...originalMsg,
      friendRequest: updatedReq,
    }

    const updatedMessages = state.messages.map((m) =>
      m.friendRequest?.requestId === requestId
        ? { ...m, friendRequest: updatedReq }
        : m
    )

    persistDmsAndChannels(state.channels)
    set({ messages: updatedMessages })

    FriendsPresenceService.getInstance().sendDirectMessage(updatedOriginalMsg)
    try {
      PeerManager.getInstance().sendChatMessage(updatedOriginalMsg)
    } catch (e) {
    }
  },

  getFriendRequestStatus: (userIdOrName: string) => {
    const state = get()
    const targetLower = (userIdOrName || '').trim().toLowerCase()
    if (!targetLower) return null

    for (let i = state.messages.length - 1; i >= 0; i--) {
      const req = state.messages[i].friendRequest
      if (!req) continue
      const matches =
        (req.toUserId && req.toUserId.toLowerCase() === targetLower) ||
        (req.fromUserId && req.fromUserId.toLowerCase() === targetLower) ||
        (req.toUserName && req.toUserName.toLowerCase() === targetLower) ||
        (req.fromUserName && req.fromUserName.toLowerCase() === targetLower)
      if (matches) {
        return req
      }
    }
    return null
  },

  createRoomChannel: (rawName) => {
    const state = get()
    if (state.channels.filter(isRoomChannel).length >= MAX_ROOM_CHANNELS) {
      return { ok: false, error: `Um espaço tem no máximo ${MAX_ROOM_CHANNELS} canais.` }
    }
    const check = validateChannelName(rawName, state.channels)
    if (!check.ok) return check
    const channelId = 'ch-' + Math.random().toString(36).substring(2, 10)
    set({
      channels: applyRoomChannels(state.channels, [
        ...getRoomChannels(state.channels),
        { id: channelId, name: check.name },
      ]),
      activeChannelId: channelId,
    })
    return { ok: true, channelId }
  },

  renameRoomChannel: (channelId, rawName) => {
    const state = get()
    const target = state.channels.find((c) => c.id === channelId)
    if (!target || !canRenameChannel(target)) return { ok: false, error: 'Este canal não pode ser renomeado.' }
    const check = validateChannelName(rawName, state.channels, channelId)
    if (!check.ok) return check
    set({ channels: state.channels.map((c) => (c.id === channelId ? { ...c, name: check.name } : c)) })
    return { ok: true, channelId }
  },

  deleteRoomChannel: (channelId) => {
    const state = get()
    const target = state.channels.find((c) => c.id === channelId)
    if (!target || !canDeleteChannel(target)) return false
    set({
      channels: state.channels.filter((c) => c.id !== channelId),
      messages: state.messages.filter((m) => m.channelId !== channelId),
      activeChannelId: state.activeChannelId === channelId ? GENERAL_CHANNEL_ID : state.activeChannelId,
    })
    return true
  },

  installBotChannel: (bot) => {
    const state = get()
    const existing = state.channels.find((c) => c.botId === bot.id || c.id === bot.channelId)
    if (existing) {
      set({ activeChannelId: existing.id })
      return { ok: true, channelId: existing.id }
    }
    if (state.channels.filter(isRoomChannel).length >= MAX_ROOM_CHANNELS) {
      return { ok: false, error: `Um espaço tem no máximo ${MAX_ROOM_CHANNELS} canais.` }
    }
    const baseName = normalizeChannelName(bot.channelName) || normalizeChannelName(bot.id) || 'bot'
    let candidateName = baseName
    let suffix = 2
    while (state.channels.some((c) => isRoomChannel(c) && c.name === candidateName)) {
      candidateName = normalizeChannelName(`${baseName}-${suffix++}`)
    }
    set({
      channels: applyRoomChannels(state.channels, [
        ...getRoomChannels(state.channels),
        { id: bot.channelId, name: candidateName, description: bot.description, botId: bot.id },
      ]),
      activeChannelId: bot.channelId,
    })
    return { ok: true, channelId: bot.channelId }
  },

  removeBotChannel: (botId) => {
    const state = get()
    const target = state.channels.find((c) => c.botId === botId)
    if (!target) return false
    set({
      channels: state.channels.filter((c) => c.id !== target.id),
      messages: state.messages.filter((m) => m.channelId !== target.id),
      activeChannelId: state.activeChannelId === target.id ? GENERAL_CHANNEL_ID : state.activeChannelId,
    })
    return true
  },

  setRoomChannels: (roomChannels) =>
    set((state) => {
      const channels = applyRoomChannels(state.channels, roomChannels)
      const kept = new Set(channels.map((c) => c.id))
      const gone = state.channels.filter((c) => isRoomChannel(c) && !kept.has(c.id)).map((c) => c.id)
      return {
        channels,
        messages: gone.length > 0 ? state.messages.filter((m) => !gone.includes(m.channelId)) : state.messages,
        activeChannelId: kept.has(state.activeChannelId) ? state.activeChannelId : GENERAL_CHANNEL_ID,
      }
    }),

  resetRoomChannels: () => get().setRoomChannels(DEFAULT_ROOM_CHANNELS),

  closeDirectMessage: (channelId) =>
    set((state) => {
      const target = state.channels.find((c) => c.id === channelId)
      if (!target || target.type !== 'dm') return state
      const channels = state.channels.filter((c) => c.id !== channelId)
      persistDmsAndChannels(channels)
      return {
        channels,
        activeChannelId: state.activeChannelId === channelId ? GENERAL_CHANNEL_ID : state.activeChannelId,
      }
    }),

  sendRoomInvite: (target) => {
    const { roomId, roomName, localPlayer } = useGameStore.getState()
    if (!roomId || !target.id) return false

    get().openDirectMessage({ id: target.id, name: target.name })
    const hostKeyFp = PeerManager.getInstance?.().getRoomHostKeyFp?.() ?? undefined
    const message = buildRoomInviteMessage({
      id: `dm-invite-${Date.now()}-${Math.random().toString(36).substring(2, 8)}`,
      from: { id: getLocalUserId(), name: localPlayer.name || 'Você', avatar: localPlayer.avatar },
      to: { id: target.id, name: target.name },
      room: { code: roomId, name: roomName, ...(hostKeyFp ? { hostKeyFp } : {}) },
      channelId: get().activeChannelId,
      timestamp: Date.now(),
    })
    get().addMessage(message)
    FriendsPresenceService.getInstance().sendDirectMessage(message)
    return true
  },
}))

export async function hydrateEncryptedDmsFromStorage(
  envelopeOverride?: EncryptedDmStorageEnvelope
): Promise<ChatMessage[]> {
  try {
    return await readAndHydrateDms(envelopeOverride)
  } catch (error) {
    reportStorageFailure('read', SAVED_DMS_STORAGE_KEY, error)
    return []
  }
}

async function readAndHydrateDms(envelope?: EncryptedDmStorageEnvelope): Promise<ChatMessage[]> {
  if (!envelope) {
    const raw = getLocalStorage()?.getItem(SAVED_DMS_STORAGE_KEY)
    if (!raw) return []
    const parsed: unknown = JSON.parse(raw)
    const value =
      parsed && typeof parsed === 'object' && 'state' in parsed && 'version' in parsed
        ? parsed.state
        : parsed
    if (!isEncryptedDmEnvelope(value)) return []
    envelope = value
  }

  const decryptedJson = await decryptDmPayload(envelope)
  const validated = z.array(chatMessageSchema).safeParse(JSON.parse(decryptedJson))
  if (!validated.success) throw validated.error
  const hydrated = dedupeFriendRequestMessages(validated.data)
  if (hydrated.length > 0) {
    useChatStore.setState((state) => {
      const existingIds = new Set(state.messages.map((m) => m.id))
      const toInsert = hydrated.filter((m) => !existingIds.has(m.id))
      if (toInsert.length === 0) return state
      const welcome = state.messages.filter((m) => m.id === 'welcome-msg')
      const rest = state.messages.filter((m) => m.id !== 'welcome-msg')
      return { messages: [...welcome, ...toInsert, ...rest] }
    })
  }
  return hydrated
}

dmStartupReady = initialDmState.pendingEnvelope
  ? readAndHydrateDms(initialDmState.pendingEnvelope).then(() => true, error => {
      reportStorageFailure('read', SAVED_DMS_STORAGE_KEY, error)
      useChatStore.setState({ dmHistoryNotice: 'Não foi possível abrir o histórico de DMs.' })
      return false
    })
  : Promise.resolve(!initialDmState.readFailed)
if (initialDmState.needsMigration) {
  void persistEncryptedDmMessages()
}

registerReportContext('chat', () => {
  const state = useChatStore.getState()
  return {
    open: state.isChatOpen,
    activeChannel: state.activeChannelId,
    channels: state.channels.length,
    dms: state.channels.filter((channel) => channel.type === 'dm').length,
    messages: state.messages.length,
  }
})
