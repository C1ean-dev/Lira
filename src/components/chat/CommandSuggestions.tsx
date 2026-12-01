import React, { useEffect, useRef } from 'react'
import { Bot, Terminal } from 'lucide-react'
import type { SlashCommandCandidate } from '../../utils/chatCommands'

type Props = {
  commands: SlashCommandCandidate[]
  selectedIndex: number
  onSelect: (command: SlashCommandCandidate) => void
}

export const CommandSuggestions: React.FC<Props> = ({ commands, selectedIndex, onSelect }) => {
  const listRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const el = listRef.current?.children?.[selectedIndex] as HTMLElement | undefined
    el?.scrollIntoView?.({ block: 'nearest' })
  }, [selectedIndex, commands.length])

  if (!commands.length) return null

  return (
    <div
      ref={listRef}
      id="chat-command-suggestions"
      role="listbox"
      aria-label="Comandos disponíveis"
      className="mb-2 max-h-52 overflow-y-auto rounded-xl border border-dashed border-lira-rule bg-lira-surface p-1 font-mono"
    >
      {commands.map((cmd, index) => {
        const isSelected = index === selectedIndex
        return (
          <button
            type="button"
            role="option"
            aria-selected={isSelected}
            key={`${cmd.source}:${cmd.name}`}
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => onSelect(cmd)}
            className={`w-full flex items-start justify-between gap-2 text-left px-2.5 py-1.5 rounded-lg text-xs transition-colors ${
              isSelected
                ? 'bg-lira-accent/15 text-lira-accent border border-lira-accent/40'
                : 'text-lira-ink hover:bg-lira-panel border border-transparent'
            }`}
          >
            <div className="min-w-0 flex-1 space-y-0.5">
              <div className="flex items-center gap-1.5 flex-wrap">
                {cmd.source === 'bot' ? (
                  <Bot className="w-3.5 h-3.5 text-lira-amber shrink-0" />
                ) : (
                  <Terminal className="w-3.5 h-3.5 text-lira-accent shrink-0" />
                )}
                <span className="font-bold">/{cmd.name}</span>
                <span className="text-[10px] text-lira-muted truncate">{cmd.usage}</span>
              </div>
              <div className="text-[11px] text-lira-muted truncate">{cmd.description}</div>
            </div>
            <span
              className={`shrink-0 text-[10px] px-1.5 py-0.5 rounded border ${
                cmd.source === 'bot'
                  ? 'bg-lira-amber/15 text-lira-amber border-lira-amber/40'
                  : 'bg-lira-ground text-lira-muted border-lira-quiet'
              }`}
            >
              {cmd.botName || 'Chat'}
            </span>
          </button>
        )
      })}
    </div>
  )
}
