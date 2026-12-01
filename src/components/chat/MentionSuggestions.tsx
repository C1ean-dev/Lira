import React, { useEffect, useRef } from 'react'
import { Bot } from 'lucide-react'
import type { MentionCandidate } from '../../utils/chatMentions'

type Props = { candidates: MentionCandidate[]; selectedIndex: number; onSelect(candidate: MentionCandidate): void }
export const MentionSuggestions: React.FC<Props> = ({ candidates, selectedIndex, onSelect }) => {
  const listRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const el = listRef.current?.children?.[selectedIndex] as HTMLElement | undefined
    el?.scrollIntoView?.({ block: 'nearest' })
  }, [selectedIndex, candidates.length])

  if (!candidates.length) return null
  return (
    <div
      ref={listRef}
      id="chat-mention-suggestions"
      role="listbox"
      aria-label="Pessoas e bots para mencionar"
      className="mb-2 max-h-48 overflow-y-auto rounded-xl border border-dashed border-lira-rule bg-lira-surface p-1 font-mono"
    >
      {candidates.map((candidate, index) => (
        <button
          type="button"
          role="option"
          aria-selected={index === selectedIndex}
          key={`${candidate.kind}:${candidate.id}`}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => onSelect(candidate)}
          className={`w-full flex items-center justify-between gap-2 text-left px-2 py-1.5 rounded-lg text-xs transition-colors ${
            index === selectedIndex
              ? 'bg-lira-amber/15 text-lira-amber border border-lira-amber/40'
              : 'text-lira-ink hover:bg-lira-panel border border-transparent'
          }`}
        >
          <span className="flex items-center gap-1.5 min-w-0">
            {candidate.kind === 'bot' && <Bot className="w-3.5 h-3.5 text-lira-amber shrink-0" />}
            <span className="font-semibold truncate">@{candidate.name}</span>
          </span>
          {candidate.kind === 'bot' ? (
            <span className="shrink-0 text-[10px] px-1.5 py-0.5 rounded bg-lira-amber/15 text-lira-amber border border-lira-amber/40 font-bold">
              BOT
            </span>
          ) : (
            <span className="shrink-0 text-lira-muted">{candidate.subtitle || 'Pessoa'}</span>
          )}
        </button>
      ))}
    </div>
  )
}
