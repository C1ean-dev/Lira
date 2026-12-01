import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import { MentionSuggestions } from '../../components/chat/MentionSuggestions'

describe('mention suggestions', () => {
  it('lists person mention candidates distinguishing people with identical names', () => {
    const html = renderToStaticMarkup(<MentionSuggestions selectedIndex={0} onSelect={vi.fn()} candidates={[
      { kind: 'person', id: 'ana-1', name: 'Ana' },
      { kind: 'person', id: 'ana-2', name: 'Ana' },
    ]} />)
    expect(html).toContain('@Ana')
    expect(html).toContain('Pessoa')
    expect(html).not.toContain('Pet de')
    expect(html).toContain('role="listbox"')
  })
})
