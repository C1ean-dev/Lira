import { describe, expect, it } from 'vitest'
import { buildMentionCandidates } from '../../utils/mentionCandidates'

describe('mention candidates', () => {
  const local = { id: 'self', name: 'Ana', currentZoneId: 'zone', avatar: { pet: { type: 'custom' as const, name: 'Mingau' } } }
  const remote = [{ id: 'other', gameId: 'stable', name: 'Bia', currentZoneId: 'zone' }]
  it('includes people in the space and excludes equipped pets', () => {
    const candidates = buildMentionCandidates(local, remote, { id: 'general', type: 'general', name: 'general', unreadCount: 0 })
    expect(candidates).toEqual([
      expect.objectContaining({ kind: 'person', id: 'self', name: 'Ana' }),
      expect.objectContaining({ kind: 'person', id: 'stable', name: 'Bia' }),
    ])
  })
  it('includes a private conversation recipient', () => {
    const candidates = buildMentionCandidates(local, remote, { id: 'dm-x', type: 'dm', name: 'Carla', recipientId: 'carla', unreadCount: 0 })
    expect(candidates).toContainEqual(expect.objectContaining({ kind: 'person', id: 'carla', name: 'Carla' }))
  })
})
