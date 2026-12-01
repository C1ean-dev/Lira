import { describe, expect, it } from 'vitest'
import { findMentionQuery, insertMention, updateMentions, resolveMentions, mentionSegments, isPersonMentioned, prepareMentionMessage } from '../../utils/chatMentions'

const options = [
  { kind: 'person' as const, id: 'ana', name: 'Ana Silva' },
  { kind: 'person' as const, id: 'bia-1', name: 'Bia' },
  { kind: 'person' as const, id: 'bia-2', name: 'Bia' },
]

describe('chat mentions', () => {
  it('finds an @ query at the cursor without matching email addresses', () => {
    expect(findMentionQuery('oi @Bi', 6)).toEqual({ start: 3, end: 6, query: 'Bi' })
    expect(findMentionQuery('ana@example', 11)).toBeNull()
    expect(findMentionQuery('oi @Ana Silva', 13)).toEqual({ start: 3, end: 13, query: 'Ana Silva' })
  })
  it('inserts the selected identity and preserves it across edits outside its span', () => {
    const result = insertMention('oi @Bi!', { start: 3, end: 6 }, options[2], [])
    expect(result.text).toBe('oi @Bia !')
    expect(result.mentions[0]).toMatchObject({ kind: 'person', id: 'bia-2', start: 3, end: 7 })
    const updated = updateMentions(result.text, 'Olá ' + result.text, result.mentions)
    expect(updated[0]).toMatchObject({ id: 'bia-2', start: 7, end: 11 })
    expect(updateMentions(result.text, 'oi @Bi !', result.mentions)).toEqual([])
  })
  it('resolves typed unambiguous names without inventing an identity for duplicate names', () => {
    const result = resolveMentions('@Ana Silva oi @Bia', options, [])
    expect(result).toEqual([expect.objectContaining({ kind: 'person', id: 'ana', name: 'Ana Silva' })])
  })
  it('keeps the selected person identity when names are duplicated', () => {
    const selected = insertMention('@Bi', { start: 0, end: 3 }, options[1], [])
    expect(resolveMentions(selected.text, options, selected.mentions)).toEqual([expect.objectContaining({ kind: 'person', id: 'bia-1' })])
  })
  it('prepares the trimmed message and resolved person mentions', () => {
    const first = insertMention('  oi @Bi', { start: 5, end: 8 }, options[1], [])
    const draft = first.text + 'como vai?'
    const prepared = prepareMentionMessage(draft, options, first.mentions)
    expect(prepared.text).toBe('oi @Bia como vai?')
    expect(prepared.mentions).toEqual([expect.objectContaining({ kind: 'person', id: 'bia-1', start: 3, end: 7 })])
  })
  it('recognizes only a valid mention of the person by stable id', () => {
    const mentions = [{ kind: 'person' as const, id: 'ana', name: 'Ana', start: 3, end: 7 }]
    expect(isPersonMentioned('oi @Ana', mentions, ['ana'])).toBe(true)
    expect(isPersonMentioned('oi @Ana', mentions, ['other'])).toBe(false)
    expect(isPersonMentioned('oi xxxx', mentions, ['ana'])).toBe(false)
  })
  it('renders valid mention ranges and ignores malformed metadata', () => {
    expect(mentionSegments('oi @Ana Silva!', [{ kind: 'person', id: 'ana', name: 'Ana Silva', start: 3, end: 13 }])).toEqual([
      { text: 'oi ' }, { text: '@Ana Silva', mention: true }, { text: '!' },
    ])
    expect(mentionSegments('hello', [{ kind: 'person', id: 'ana', name: 'Ana', start: 0, end: 4 }])).toEqual([{ text: 'hello' }])
  })
})
