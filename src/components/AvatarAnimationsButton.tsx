import React, { useState } from 'react'
import { Smile, Square } from 'lucide-react'
import { useGameStore } from '../store/useGameStore'
import { useCustomAssetsStore } from '../store/useCustomAssetsStore'
import { avatarAnimationOptions } from '../utils/avatarAnimationOptions'
import { playAvatarAnimation } from '../engine/avatar/avatarAnimationControls'
import { Popover, PopoverContent, PopoverTrigger } from './ui/Popover'

export const AvatarAnimationsButton: React.FC = () => {
  const avatar = useGameStore(state => state.localPlayer.avatar)
  const activity = useGameStore(state => state.localPlayer.activityAnimation)
  const assets = useCustomAssetsStore(state => state.customAssets)
  const options = avatarAnimationOptions(avatar, assets)
  const active = options.find(option => option.id === activity)
  const [open, setOpen] = useState(false)

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label="Animações do personagem"
          title="Animações do personagem"
          aria-haspopup="dialog"
          aria-expanded={open}
          aria-controls={open ? 'avatar-animations-panel' : undefined}
          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] border font-mono transition-colors ${active ? 'border-lira-accent bg-lira-accent text-lira-ground' : 'border-lira-quiet bg-lira-surface text-lira-ink hover:border-lira-accent hover:text-lira-accent'}`}
        >
          <Smile aria-hidden="true" className="h-4 w-4" />
        </button>
      </PopoverTrigger>
      <PopoverContent
        id="avatar-animations-panel"
        role="dialog"
        aria-label="Escolher animação do personagem"
        data-no-drag="true"
        side="top"
        align="end"
        sideOffset={8}
        collisionPadding={8}
        className="z-[160] w-64 max-w-[calc(100vw-16px)] max-h-[288px] overflow-y-auto p-2 font-mono"
      >
        <div className="mb-1 flex items-center justify-between border-b border-dashed border-lira-rule/60 px-2 py-1">
          <span className="font-display text-xs font-bold text-lira-accent">Animações</span>
          <button
            type="button"
            aria-label="Fechar animações"
            onClick={() => setOpen(false)}
            className="rounded-[6px] px-2 text-lira-muted hover:bg-lira-surface hover:text-lira-ink"
          >
            ×
          </button>
        </div>
        {options.length ? (
          options.map(option => (
            <button
              key={option.id}
              type="button"
              data-animation={option.id}
              aria-pressed={activity === option.id}
              onClick={() => {
                if (playAvatarAnimation(option.id)) setOpen(false)
              }}
              className={`flex w-full items-center gap-3 rounded-[8px] border px-3 py-2 text-left text-xs text-lira-ink transition-colors ${activity === option.id ? 'border-lira-accent bg-lira-surface text-lira-accent font-semibold' : 'border-transparent hover:border-lira-quiet hover:bg-lira-surface'}`}
            >
              <span>{option.label}</span>
            </button>
          ))
        ) : (
          <p className="px-3 py-2 text-xs text-lira-muted">Este personagem ainda não tem animações.</p>
        )}
        <button
          type="button"
          aria-label="Parar animação"
          disabled={!activity || activity === 'none'}
          onClick={() => {
            playAvatarAnimation('none')
            setOpen(false)
          }}
          className="mt-2 flex w-full items-center gap-3 rounded-[8px] border-t border-dashed border-lira-rule/60 px-3 py-2 text-xs text-lira-error hover:bg-lira-surface disabled:opacity-40"
        >
          <Square aria-hidden="true" className="h-3.5 w-3.5" />
          Parar animação
        </button>
      </PopoverContent>
    </Popover>
  )
}
