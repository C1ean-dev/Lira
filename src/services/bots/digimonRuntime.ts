import type { ChatMessage } from '../../types/chat'
import { PeerManager } from '../../p2p/PeerManager'
import { useChatStore } from '../../store/useChatStore'
import { useGameStore } from '../../store/useGameStore'
import { isWithinProximityCall } from '../../engine/proximityCall'
import { DIGIBOT_ID } from '../../utils/roomChannels'
import { getDigimonArtworkUrl, getDigimonSpeciesById } from './digimonCatalog'
import {
  processDigibotCallTick,
  processDigibotMessage,
  type InCallParticipant,
} from './digimonEngine'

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
    seen.add(localPlayer.id)
    participants.push({ id: localPlayer.id, name: localPlayer.name || 'Você' })
  }

  const allHumans = [localPlayer, ...Object.values(remotePlayers).filter((p) => !p.isDjBot && !p.id.startsWith('dj-'))]
  for (const remote of Object.values(remotePlayers)) {
    if (!remote?.id || remote.isDjBot || remote.id.startsWith('dj-') || seen.has(remote.id)) continue
    const inZone = Boolean(remote.currentZoneId)
    const connected = remote.callState === 'connected' || callStates[remote.id] === 'connected'
    const nearAnyHuman = allHumans.some((other) => other.id !== remote.id && isWithinProximityCall(remote, other, false))
    if (inZone || connected || nearAnyHuman) {
      seen.add(remote.id)
      participants.push({ id: remote.id, name: remote.name || 'Digiescolhido' })
    }
  }

  return participants
}

export async function runDigibotCallTickNow(now = Date.now()): Promise<void> {
  const game = useGameStore.getState()
  if (!game.roomId || (!game.isHost && !game.isOwner)) return

  const channel = useChatStore.getState().channels.find((c) => c.type === 'bot' && c.botId === DIGIBOT_ID)
  if (!channel) return

  const participants = collectInCallParticipants()
  if (!participants.length) return

  const replies = processDigibotCallTick({
    roomId: game.roomId,
    channelId: channel.id,
    participants,
    now,
  })

  for (const reply of replies) {
    const currentChannel = useChatStore.getState().channels.find((c) => c.id === reply.channelId && c.botId === DIGIBOT_ID)
    if (!currentChannel) continue
    useChatStore.getState().addMessage(reply)
    PeerManager.getInstance().sendChatMessage(reply)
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
  if (!game.roomId || (!game.isHost && !game.isOwner)) return

  const channel = useChatStore.getState().channels.find((c) => c.id === msg.channelId)
  if (!channel || channel.type !== 'bot' || channel.botId !== DIGIBOT_ID) return

  const replies = await processDigibotMessage({
    roomId: game.roomId,
    channelId: channel.id,
    messageId: msg.id,
    senderId: msg.senderId,
    senderName: msg.senderName,
    content: msg.content || '',
    mentions: msg.mentions,
    now: msg.timestamp,
  })

  for (const reply of replies) {
    const currentChannel = useChatStore.getState().channels.find((c) => c.id === reply.channelId && c.botId === DIGIBOT_ID)
    if (!currentChannel) continue
    useChatStore.getState().addMessage(reply)
    PeerManager.getInstance().sendChatMessage(reply)
  }
}

export function sendBotWelcomeMessage(channelId: string): void {
  const game = useGameStore.getState()
  if (!game.roomId || (!game.isHost && !game.isOwner)) return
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
