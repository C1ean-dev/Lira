import type { Channel } from '../types/chat'
import { useChatStore, type ChannelEditResult } from '../store/useChatStore'
import { useGameStore } from '../store/useGameStore'
import { PeerManager } from '../p2p/PeerManager'
import { publishRoomChannels } from './roomChannelsService'
import { getBotDefinition } from './bots/botRegistry'
import { clearDigibotSpaceSpawn } from './bots/digimonStore'
import { sendBotWelcomeMessage } from './bots/digimonRuntime'

const NOT_OWNER = 'Só o dono do espaço pode adicionar ou remover bots.'

export function canManageRoomBots(): boolean {
  const { roomId, isOwner } = useGameStore.getState()
  return !!roomId && isOwner
}

export function getInstalledBotIds(channels: Channel[]): string[] {
  return channels.filter((c) => c.type === 'bot' && typeof c.botId === 'string').map((c) => c.botId!)
}

export function isBotInstalled(botId: string, channels: Channel[]): boolean {
  return channels.some((c) => c.type === 'bot' && c.botId === botId)
}

export function getBotChannel(botId: string, channels: Channel[]): Channel | undefined {
  return channels.find((c) => c.type === 'bot' && c.botId === botId)
}

export function addRoomBot(botId: string): ChannelEditResult {
  if (!canManageRoomBots()) return { ok: false, error: NOT_OWNER }
  const bot = getBotDefinition(botId)
  if (!bot) return { ok: false, error: 'Bot não encontrado.' }

  const alreadyInstalled = isBotInstalled(bot.id, useChatStore.getState().channels)
  const result = useChatStore.getState().installBotChannel({
    id: bot.id,
    channelId: bot.channelId,
    channelName: bot.channelName,
    description: bot.description,
  })
  if (result.ok && !alreadyInstalled) {
    publishRoomChannels()
    sendBotWelcomeMessage(result.channelId)
    PeerManager.getInstance().broadcastDigibotState?.(useGameStore.getState().roomId)
  }
  return result
}

export function removeRoomBot(botId: string): boolean {
  if (!canManageRoomBots()) return false
  const removed = useChatStore.getState().removeBotChannel(botId)
  if (removed) {
    clearDigibotSpaceSpawn(useGameStore.getState().roomId)
    publishRoomChannels()
  }
  return removed
}
