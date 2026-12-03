import { Channel, ChannelType, RoomChannel } from '../types/chat'

export const GENERAL_CHANNEL_ID = 'general'
export const ZONE_CHANNEL_ID = 'current-zone'
export const DIGIBOT_ID = 'digibot'
export const DIGIBOT_CHANNEL_ID = 'bot-digibot'
export const MAX_ROOM_CHANNELS = 30
export const MAX_CHANNEL_NAME_LENGTH = 24
const MAX_CHANNEL_DESCRIPTION_LENGTH = 120
const CHANNEL_ID_PATTERN = /^[a-z0-9][a-z0-9-]{0,39}$/
const BOT_ID_PATTERN = /^[a-z0-9-]{1,32}$/

export const DIGIBOT_DEFAULT_CHANNEL: RoomChannel = {
  id: DIGIBOT_CHANNEL_ID,
  name: 'digibot',
  description: 'Canal exclusivo do DigiBot — capture, treine e digievolua Digimons',
  botId: DIGIBOT_ID,
}

export const DEFAULT_ROOM_CHANNELS: RoomChannel[] = [
  {
    id: GENERAL_CHANNEL_ID,
    name: 'general',
    description: 'Canal de avisos e conversas gerais de todo o espaço',
  },
  {
    id: 'social',
    name: 'social',
    description: 'Bate-papo descontraído, memes e café',
  },
  DIGIBOT_DEFAULT_CHANNEL,
]

export function normalizeChannelName(raw: string): string {
  const cleaned = raw
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '-')
    .replace(/[^\p{L}\p{N}_-]/gu, '')
    .replace(/-{2,}/g, '-')
  return cleaned.replace(/^-+/, '').slice(0, MAX_CHANNEL_NAME_LENGTH).replace(/-+$/, '')
}

export const isRoomChannel = (channel: Channel): boolean => channel.type !== 'dm' && channel.type !== 'zone'

export const canRenameChannel = (channel: Channel): boolean => isRoomChannel(channel) && channel.type !== 'bot'

export const canDeleteChannel = (channel: Channel): boolean =>
  isRoomChannel(channel) && channel.id !== GENERAL_CHANNEL_ID && channel.type !== 'bot'

export type ChannelNameCheck = { ok: true; name: string } | { ok: false; error: string }

export function validateChannelName(raw: string, channels: Channel[], ignoreChannelId?: string): ChannelNameCheck {
  const name = normalizeChannelName(raw)
  if (!name) return { ok: false, error: 'Dê um nome ao canal.' }
  const taken = channels.some((c) => isRoomChannel(c) && c.id !== ignoreChannelId && c.name === name)
  if (taken) return { ok: false, error: 'Já existe um canal com esse nome.' }
  return { ok: true, name }
}

export function getRoomChannels(channels: Channel[]): RoomChannel[] {
  return channels.filter(isRoomChannel).map((c) => {
    const shared: RoomChannel = { id: c.id, name: c.name }
    if (c.description) shared.description = c.description
    if (c.botId) shared.botId = c.botId
    return shared
  })
}

export function sanitizeRoomChannels(raw: unknown): RoomChannel[] | null {
  if (!Array.isArray(raw)) return null
  const ids = new Set<string>()
  const names = new Set<string>()
  const botIds = new Set<string>()
  const channels: RoomChannel[] = []

  for (const item of raw) {
    if (channels.length >= MAX_ROOM_CHANNELS) break
    if (!item || typeof item !== 'object') continue
    const id = typeof item.id === 'string' ? item.id : ''
    if (!CHANNEL_ID_PATTERN.test(id) || id === ZONE_CHANNEL_ID || id.startsWith('dm-')) continue
    const name = normalizeChannelName(typeof item.name === 'string' ? item.name : '')
    if (!name || ids.has(id) || names.has(name)) continue
    const rawBotId = typeof (item as { botId?: unknown }).botId === 'string' ? (item as { botId: string }).botId : undefined
    const botId = rawBotId && BOT_ID_PATTERN.test(rawBotId) ? rawBotId : undefined
    if (rawBotId && !botId) continue
    if (botId && botIds.has(botId)) continue
    ids.add(id)
    names.add(name)
    if (botId) botIds.add(botId)
    const channel: RoomChannel = { id, name }
    if (typeof item.description === 'string' && item.description) {
      channel.description = item.description.slice(0, MAX_CHANNEL_DESCRIPTION_LENGTH)
    }
    if (botId) {
      channel.botId = botId
    }
    channels.push(channel)
  }

  if (ids.has(GENERAL_CHANNEL_ID)) return channels
  const general = DEFAULT_ROOM_CHANNELS[0]
  return [general, ...channels.filter((c) => c.name !== general.name)].slice(0, MAX_ROOM_CHANNELS)
}

const channelTypeOf = (id: string, botId?: string): ChannelType =>
  botId ? 'bot' : id === GENERAL_CHANNEL_ID ? 'general' : id === 'social' ? 'social' : 'custom'

export function applyRoomChannels(current: Channel[], room: RoomChannel[]): Channel[] {
  const previous = new Map(current.map((c) => [c.id, c]))
  const roomChannels: Channel[] = room.map((rc) => {
    const prev = previous.get(rc.id)
    return {
      id: rc.id,
      name: rc.name,
      type: channelTypeOf(rc.id, rc.botId),
      description: rc.description,
      botId: rc.botId,
      unreadCount: prev?.unreadCount || 0,
      ...(prev?.unreadMentionCount ? { unreadMentionCount: prev.unreadMentionCount } : {}),
    }
  })
  return [
    ...roomChannels,
    ...current.filter((c) => c.type === 'zone'),
    ...current.filter((c) => c.type === 'dm'),
  ]
}

export type ChannelAction = 'mark-read' | 'toggle-mute' | 'rename' | 'delete' | 'create'

export interface ChannelMenuItem {
  action: ChannelAction
  label: string
  tone?: 'danger'
  disabled?: boolean
}

export function getChannelMenu(
  channel: Channel | null,
  ctx: { canManage: boolean; isMuted?: boolean }
): { items: ChannelMenuItem[]; note?: string } {
  const items: ChannelMenuItem[] = []
  if (channel) {
    items.push({ action: 'mark-read', label: 'Marcar como lido', disabled: !channel.unreadCount })
    items.push({
      action: 'toggle-mute',
      label: ctx.isMuted ? 'Ativar notificações' : 'Silenciar canal',
    })
  }
  if (!ctx.canManage) {
    return { items, note: 'Só o dono do espaço cria ou altera canais.' }
  }
  if (channel && canRenameChannel(channel)) items.push({ action: 'rename', label: 'Renomear canal' })
  if (channel && canDeleteChannel(channel)) items.push({ action: 'delete', label: 'Excluir canal', tone: 'danger' })
  items.push({ action: 'create', label: 'Novo canal' })
  return {
    items,
    note:
      channel?.type === 'zone'
        ? 'Este canal acompanha a sala em que você está.'
        : channel?.type === 'bot'
        ? 'Gerencie este bot em Configurações → Bots & Integrações.'
        : undefined,
  }
}
