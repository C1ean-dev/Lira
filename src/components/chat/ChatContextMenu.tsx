import React from 'react'
import { PointMenu } from '../ui/PointMenu'

export interface ChatMenuItem {
  id: string
  label: string
  icon?: React.ReactNode
  tone?: 'danger'
  disabled?: boolean
}

interface Props {
  x: number
  y: number
  title: string
  items: ChatMenuItem[]
  note?: string
  onSelect: (id: string) => void
  onClose: () => void
}

const itemClass =
  'w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-left text-xs font-mono font-semibold transition-colors'

export const ChatContextMenu: React.FC<Props> = ({ x, y, title, items, note, onSelect, onClose }) => {
  return (
    <PointMenu
      x={x}
      y={y}
      onClose={onClose}
      role="menu"
      onCloseAutoFocus={(e) => e.preventDefault()}
    >
      <div className="px-2.5 py-1.5 mb-1 border-b border-dashed border-lira-rule/60 text-xs font-display font-bold text-lira-accent truncate">
        {title}
      </div>

      {items.map((item) => (
        <button
          key={item.id}
          type="button"
          role="menuitem"
          disabled={item.disabled}
          onClick={(e) => {
            e.stopPropagation()
            onSelect(item.id)
            onClose()
          }}
          className={`${itemClass} ${
            item.disabled
              ? 'opacity-50 cursor-not-allowed text-lira-muted'
              : item.tone === 'danger'
              ? 'hover:bg-lira-error/15 text-rose-300 text-lira-error'
              : 'hover:bg-lira-surface text-lira-ink'
          }`}
        >
          {item.icon}
          <span>{item.label}</span>
        </button>
      ))}

      {note && <div className="px-2.5 py-1.5 text-[11px] leading-snug text-lira-muted">{note}</div>}
    </PointMenu>
  )
}
