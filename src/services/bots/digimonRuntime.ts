import type { ChatMessage } from '../../types/chat'
import { PeerManager } from '../../p2p/PeerManager'
import { useChatStore } from '../../store/useChatStore'
import { useGameStore } from '../../store/useGameStore'
import { isWithinProximityCall } from '../../engine/proximityCall'
import { getPlayerUserId } from '../../utils/userId'
import { DIGIBOT_ID } from '../../utils/roomChannels'
import { getDigimonArtworkUrl, getDigimonSpeciesById } from './digimonCatalog'
import {
  processDigibotCallTick,
  processDigibotMessage,
  type InCallParticipant,
} from './digimonEngine'
import { getDigibotSpaceState } from './digimonStore'

export function resolvePersistentPlayerId(senderId: string): string {
  const { localPlayer, remotePlayers } = useGameStore.getState()
  if (senderId === localPlayer.id || (localPlayer.gameId && senderId === localPlayer.gameId)) {
    return getPlayerUserId(localPlayer)
  }
  const directRemote = remotePlayers[senderId]
  if (directRemote) {
    return getPlayerUserId(directRemote)
  }
  for (const remote of Object.values(remotePlayers)) {
    if (remote.id === senderId || (remote.gameId && remote.gameId === senderId)) {
      return getPlayerUserId(remote)
    }
  }
  return senderId
}

export function collectInCallParticipants(): InCallParticipant[] {
  const game = useGameStore.getState()
  const { localPlayer, remotePlayers, proximityPeerIds, callStates } = game
  const participants: InCallParticipant[] = []
  const seen = new Set<string>()

  const isLocalInCall =
    Boolean(localPlayer.currentZoneId) ||
    proximityPeerIds.length > 0 ||
    Object.values(callStates).some((state) => state === 'connected')

  if (isLocalInCall && localPlayer.id) {
    const persistentId = getPlayerUserId(localPlayer)
    seen.add(persistentId)
    participants.push({ id: persistentId, name: localPlayer.name || 'Você' })
  }

  const allHumans = [localPlayer, ...Object.values(remotePlayers).filter((p) => !p.isDjBot && !p.id.startsWith('dj-'))]
  for (const remote of Object.values(remotePlayers)) {
    if (!remote?.id || remote.isDjBot || remote.id.startsWith('dj-')) continue
    const persistentId = getPlayerUserId(remote)
    if (seen.has(persistentId)) continue
    const inZone = Boolean(remote.currentZoneId)
    const connected = remote.callState === 'connected' || callStates[remote.id] === 'connected'
    const nearAnyHuman = allHumans.some((other) => other.id !== remote.id && isWithinProximityCall(remote, other, false))
    if (inZone || connected || nearAnyHuman) {
      seen.add(persistentId)
      participants.push({ id: persistentId, name: remote.name || 'Digiescolhido' })
    }
  }

  return participants
}

export async function runDigibotCallTickNow(now = Date.now()): Promise<void> {
  const game = useGameStore.getState()
  if (!game.roomId || !game.isHost) return

  const channel = useChatStore.getState().channels.find((c) => c.type === 'bot' && c.botId === DIGIBOT_ID)
  if (!channel) return

  const participants = collectInCallParticipants()
  if (!participants.length) return

  const prevUpdatedAt = getDigibotSpaceState(game.roomId).updatedAt
  const replies = processDigibotCallTick({
    roomId: game.roomId,
    channelId: channel.id,
    participants,
    now,
  })
  const nextUpdatedAt = getDigibotSpaceState(game.roomId).updatedAt

  for (const reply of replies) {
    const currentChannel = useChatStore.getState().channels.find((c) => c.id === reply.channelId && c.botId === DIGIBOT_ID)
    if (!currentChannel) continue
    useChatStore.getState().addMessage(reply)
    PeerManager.getInstance().sendChatMessage(reply)
  }

  if (nextUpdatedAt !== prevUpdatedAt) {
    PeerManager.getInstance().broadcastDigibotState?.(game.roomId)
  }
}

export function startDigibotCallLoop(intervalMs = 60_000): () => void {
  const timer = setInterval(() => {
    void runDigibotCallTickNow()
  }, intervalMs)
  return () => clearInterval(timer)
}

export async function handleRoomChatMessageForBots(msg: ChatMessage): Promise<void> {
  if (!msg || msg.botId || msg.senderId === 'system' || msg.senderId === 'sistema' || msg.senderId.startsWith('bot:')) {
    return
  }

  const game = useGameStore.getState()
  if (!game.roomId || !game.isHost) return

  const channel = useChatStore.getState().channels.find((c) => c.id === msg.channelId)
  if (!channel || channel.type !== 'bot' || channel.botId !== DIGIBOT_ID) return

  const persistentId = resolvePersistentPlayerId(msg.senderId)
  const prevUpdatedAt = getDigibotSpaceState(game.roomId).updatedAt

  const replies = await processDigibotMessage({
    roomId: game.roomId,
    channelId: channel.id,
    messageId: msg.id,
    tamerId: persistentId,
    senderId: persistentId,
    senderName: msg.senderName,
    content: msg.content || '',
    mentions: msg.mentions,
    now: msg.timestamp,
  })
  const nextUpdatedAt = getDigibotSpaceState(game.roomId).updatedAt

  for (const reply of replies) {
    const currentChannel = useChatStore.getState().channels.find((c) => c.id === reply.channelId && c.botId === DIGIBOT_ID)
    if (!currentChannel) continue
    useChatStore.getState().addMessage(reply)
    PeerManager.getInstance().sendChatMessage(reply)
  }

  if (nextUpdatedAt !== prevUpdatedAt) {
    PeerManager.getInstance().broadcastDigibotState?.(game.roomId)
  }
}

export function sendBotWelcomeMessage(channelId: string): void {
  const game = useGameStore.getState()
  if (!game.roomId || !game.isHost) return
  const channel = useChatStore.getState().channels.find((c) => c.id === channelId && c.botId === DIGIBOT_ID)
  if (!channel) return

  const agumon = getDigimonSpeciesById(2)!
  const welcome: ChatMessage = {
    id: `bot-${DIGIBOT_ID}-welcome-${Math.random().toString(36).slice(2, 9)}`,
    senderId: `bot:${DIGIBOT_ID}`,
    senderName: 'DigiBot',
    channelId,
    content: '',
    timestamp: Date.now(),
    status: 'delivered',
    botId: DIGIBOT_ID,
    botEmbed: {
      title: 'DigiBot conectado ao espaço!',
      description:
        `Este canal é exclusivo do **DigiBot** — suas permissões valem apenas aqui.\n` +
        `Ganhe **XP e Bits por tempo em chamada** (mesmo sozinho!), molde emoções com \`/care\`, \`/train\` e \`/event\`, compre catalisadores na \`/shop\` e explore toda a teia em \`/tree\`!`,
      color: '#f59f00',
      thumbnailUrl: getDigimonArtworkUrl(agumon),
      actions: [
        { id: 'start', label: 'Começar (/start)', command: '/start', variant: 'primary', autoSubmit: true },
        { id: 'anomaly', label: 'Anomalia Digital', command: '/anomaly', variant: 'secondary', autoSubmit: true },
      ],
    },
  }

  useChatStore.getState().addMessage(welcome)
  PeerManager.getInstance().sendChatMessage(welcome)
}
