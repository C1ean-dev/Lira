export type ChannelType = 'general' | 'social' | 'zone' | 'dm' | 'custom' | 'bot'

export interface Channel {
  id: string
  name: string
  type: ChannelType
  description?: string
  unreadCount: number
  unreadMentionCount?: number
  recipientId?: string
  zoneId?: string
  botId?: string
}

export interface RoomChannel {
  id: string
  name: string
  description?: string
  botId?: string
}

export const MAX_CHAT_FILE_BYTES = 1024 ** 3

export interface ChatFileOffer {
  id: string
  name: string
  size: number
  type: string
}

export interface ChatAttachment extends ChatFileOffer {
  dataUrl: string
}

export type FriendRequestStatus = 'pending' | 'accepted' | 'declined'

export interface FriendRequestData {
  requestId: string
  fromUserId: string
  fromUserName: string
  toUserId?: string
  toUserName: string
  status: FriendRequestStatus
}

export interface RoomInviteData {
  roomCode: string
  roomName: string
  hostKeyFp?: string
  connectionInvite?: string
}

export type MessageDeliveryStatus = 'sent' | 'delivered' | 'read'

export interface ChatMention {
  kind: 'person' | 'bot'
  id: string
  name: string
  start: number
  end: number
}

export interface ChatBotEmbedField {
  name: string
  value: string
  inline?: boolean
}

export interface ChatBotEmbedAction {
  id: string
  label: string
  command: string
  variant?: 'primary' | 'secondary'
  autoSubmit?: boolean
}

export interface ChatBotEmbed {
  title: string
  description?: string
  color?: string
  imageUrl?: string
  thumbnailUrl?: string
  footer?: string
  fields?: ChatBotEmbedField[]
  actions?: ChatBotEmbedAction[]
}

export interface ChatMessage {
  id: string
  senderId: string
  senderName: string
  channelId: string
  content: string
  timestamp: number
  avatarConfig?: any
  reactions?: Record<string, string[]>
  attachment?: ChatAttachment
  fileOffer?: ChatFileOffer
  recipientId?: string
  recipientName?: string
  friendRequest?: FriendRequestData
  roomInvite?: RoomInviteData
  status?: MessageDeliveryStatus
  mentions?: ChatMention[]
  zoneId?: string
  encrypted?: boolean
  botId?: string
  botEmbed?: ChatBotEmbed
}

