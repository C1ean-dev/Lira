import React from 'react'
import { UserPlus, UserMinus, Clock, Copy, UserCircle } from 'lucide-react'
import { ChatUserFriendState } from '../../utils/chatUserActions'
import { PointMenu } from '../ui/PointMenu'

interface Props {
  x: number
  y: number
  name: string
  friendState: ChatUserFriendState
  onViewProfile?: () => void
  onAddFriend: () => void
  onRemoveFriend: () => void
  onCopySelection?: () => void
  onCopyContent?: () => void
  onCopyName?: () => void
  onClose: () => void
}

const itemClass =
  'w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-left text-xs font-mono font-semibold transition-colors'

export const ChatUserContextMenu: React.FC<Props> = ({
  x,
  y,
  name,
  friendState,
  onViewProfile,
  onAddFriend,
  onRemoveFriend,
  onCopySelection,
  onCopyContent,
  onCopyName,
  onClose,
}) => {
  const run = (action: () => void) => (e: React.MouseEvent) => {
    e.stopPropagation()
    action()
    onClose()
  }

  return (
    <PointMenu
      x={x}
      y={y}
      onClose={onClose}
      role="menu"
      onOpenAutoFocus={(e) => e.preventDefault()}
      onCloseAutoFocus={(e) => e.preventDefault()}
    >
      <div className="px-2.5 py-1.5 mb-1 border-b border-dashed border-lira-rule/60 text-xs font-display font-bold text-lira-accent truncate">
        {friendState === 'self' ? `${name} (Você)` : name}
      </div>

      {onViewProfile && (
        <button type="button" role="menuitem" onClick={run(onViewProfile)} className={`${itemClass} hover:bg-indigo-600/20 text-slate-100`}>
          <UserCircle className="w-4 h-4 text-sky-400 shrink-0" />
          <span>Ver perfil</span>
        </button>
      )}

      {friendState === 'can-add' && (
        <button type="button" role="menuitem" onClick={run(onAddFriend)} className={`${itemClass} hover:bg-lira-surface text-lira-ink`}>
          <UserPlus className="w-4 h-4 text-lira-accent shrink-0" />
          <span>Adicionar aos amigos</span>
        </button>
      )}

      {friendState === 'pending' && (
        <button type="button" role="menuitem" disabled className={`${itemClass} opacity-50 cursor-not-allowed text-lira-muted`}>
          <Clock className="w-4 h-4 text-lira-amber shrink-0" />
          <span>Solicitação pendente</span>
        </button>
      )}

      {friendState === 'friend' && (
        <button type="button" role="menuitem" onClick={run(onRemoveFriend)} className={`${itemClass} hover:bg-lira-error/15 text-lira-error`}>
          <UserMinus className="w-4 h-4 text-lira-error shrink-0" />
          <span>Remover dos amigos</span>
        </button>
      )}

      {onCopySelection && (
        <button
          type="button"
          role="menuitem"
          onMouseDown={(e) => e.preventDefault()}
          onClick={run(onCopySelection)}
          className={`${itemClass} hover:bg-lira-surface text-lira-ink`}
        >
          <Copy className="w-4 h-4 text-lira-accent shrink-0" />
          <span>Copiar seleção</span>
        </button>
      )}

      {onCopyContent ? (
        <button type="button" role="menuitem" onClick={run(onCopyContent)} className={`${itemClass} hover:bg-lira-surface text-lira-ink`}>
          <Copy className="w-4 h-4 text-lira-muted shrink-0" />
          <span>Copiar conteúdo</span>
        </button>
      ) : onCopyName ? (
        <button type="button" role="menuitem" onClick={run(onCopyName)} className={`${itemClass} hover:bg-lira-surface text-lira-ink`}>
          <Copy className="w-4 h-4 text-lira-muted shrink-0" />
          <span>Copiar nome</span>
        </button>
      ) : null}
    </PointMenu>
  )
}
