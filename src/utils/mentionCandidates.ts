import type { Channel } from '../types/chat'
import type { MentionCandidate } from './chatMentions'
import { getPlayerUserId } from './userId'

type Player = { id: string; gameId?: string; name: string }
export function buildMentionCandidates(local: Player, others: Player[], channel: Channel | undefined): MentionCandidate[] {
  const people: MentionCandidate[] = [local, ...others].map(player => ({ kind: 'person', id: getPlayerUserId(player), name: player.name }))
  if (channel?.type === 'dm' && channel.recipientId && !people.some(person => person.id === channel.recipientId)) {
    people.push({ kind: 'person', id: channel.recipientId, name: channel.name })
  }
  return people
}
