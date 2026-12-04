import { create } from 'zustand'
import type { ChatMessage } from '../../types/chat'
import { useGameStore } from '../../store/useGameStore'
import { getPlayerUserId } from '../../utils/userId'
import { generateUUID } from '../../utils/uuid'
import { DIGIBOT_CHANNEL_ID } from '../../utils/roomChannels'
import { processDigibotCallTick, processDigibotMessage } from './digimonEngine'
import { updateDigibotProfile } from './digimonStore'

const MAX_ACTIVITY_MESSAGES = 30

export const useDigibotActivity = create<Record<string, ChatMessage[]>>(() => ({}))

function recordReplies(userId: string, replies: ChatMessage[]): void {
  if (!replies.length) return
  useDigibotActivity.setState(activity => ({
    [userId]: [...(activity[userId] ?? []), ...replies].slice(-MAX_ACTIVITY_MESSAGES),
  }))
}

export function isInDigibotCall(game: ReturnType<typeof useGameStore.getState>): boolean {
  return Boolean(game.roomId && game.isConnected && (
    game.localPlayer.currentZoneId ||
    game.proximityPeerIds.length > 0 ||
    Object.values(game.callStates).some(state => state === 'connected')
  ))
}

export async function runPersonalDigibotCommand(content: string, now = Date.now()): Promise<void> {
  const { localPlayer } = useGameStore.getState()
  const userId = getPlayerUserId(localPlayer)
  if (!userId || !content.trim()) return

  const replies = await updateDigibotProfile(userId, () => processDigibotMessage({
    channelId: DIGIBOT_CHANNEL_ID,
    messageId: generateUUID(),
    senderId: userId,
    senderName: localPlayer.name,
    content: content.trim(),
    now,
  }))
  recordReplies(userId, replies)
}

export async function runDigibotCallTickNow(now = Date.now()): Promise<void> {
  const game = useGameStore.getState()
  if (!isInDigibotCall(game)) return
  const userId = getPlayerUserId(game.localPlayer)
  if (!userId) return

  const replies = await updateDigibotProfile(userId, () => processDigibotCallTick({
    channelId: DIGIBOT_CHANNEL_ID,
    participants: [{ id: userId, name: game.localPlayer.name }],
    now,
  }))
  recordReplies(userId, replies)
}

export function startDigibotCallLoop(intervalMs = 60_000): () => void {
  const timer = setInterval(() => {
    void runDigibotCallTickNow().catch(error => console.warn('[DigiBot] Call progress failed', error))
  }, intervalMs)
  return () => clearInterval(timer)
}
