import { describe, expect, it } from 'vitest'
import { createConversationPages } from '../../../scripts/conversation-pages.mjs'

describe('conversation benchmark fixture pages', () => {
  it('serves only pre-rendered pages for configured fixtures', () => {
    const pages = createConversationPages(['current', 'rnnoise-v2'])
    expect(pages.get('current').host).toContain('src="/current/conversation.js"')
    expect(pages.get('rnnoise-v2').peer).toContain('src="/rnnoise-v2/conversation-peer.js"')
    expect(pages.get('rnnoise-v2').peer).toContain('Object.defineProperty(window,"localStorage"')
    for (const key of ['unknown', '__proto__', '../current', 'current" onclick="alert(1)']) {
      expect(pages.get(key)).toBeUndefined()
    }
  })

  it('rejects unsafe fixture names before they can appear in HTML', () => {
    for (const name of ['', 'current\n', '../current', 'x" onerror="alert(1)', '<script>']) {
      expect(() => createConversationPages([name])).toThrow('Invalid conversation fixture name')
    }
  })
})
