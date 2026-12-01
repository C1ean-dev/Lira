import type { Channel } from '../types/chat'
import { getBotByChannel } from '../services/bots/botRegistry'
import type { MentionCandidate } from './chatMentions'
import { getPlayerUserId } from './userId'

type Player = { id: string; gameId?: string; name: string }
export function buildMentionCandidates(local: Player, others: Player[], channel: Channel | undefined): MentionCandidate[] {
  const people: MentionCandidate[] = [local, ...others].map(player => ({ kind: 'person', id: getPlayerUserId(player), name: player.name }))
  if (channel?.type === 'dm' && channel.recipientId && !people.some(person => person.id === channel.recipientId)) {
    people.push({ kind: 'person', id: channel.recipientId, name: channel.name })
  }
  const bot = getBotByChannel(channel)
  if (bot) {
    return [
      { kind: 'bot', id: bot.id, name: bot.mentionHandle, subtitle: 'Bot do canal' },
      ...people,
    ]
  }
  return people
}
