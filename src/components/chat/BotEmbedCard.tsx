import React, { useEffect, useState } from 'react'
import type { ChatBotEmbed, ChatBotEmbedAction } from '../../types/chat'
import { formatCooldownLabel, type CooldownEntry } from '../../services/bots/digimonCooldowns'
import {
  getDigimonFallbackArtworkUrlFromSrc,
  resolveDigimonEmbedArtworkUrl,
} from '../../services/bots/digimonCatalog'

interface Props {
  embed: ChatBotEmbed
  onAction?: (action: ChatBotEmbedAction) => void
  onImageClick?: (image: { url: string; name: string }) => void
  getActionCooldown?: (command: string) => CooldownEntry | null
}

export function renderBotInlineFormatting(text: string): React.ReactNode[] {
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g)
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={idx} className="font-bold text-lira-ink">
          {part.slice(2, -2)}
        </strong>
      )
    }
    if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
      return (
        <code key={idx} className="px-1 py-0.5 rounded bg-lira-surface border border-lira-quiet text-[11px] text-lira-amber">
          {part.slice(1, -1)}
        </code>
      )
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>
  })
}

export const BotEmbedCard: React.FC<Props> = ({ embed, onAction, onImageClick, getActionCooldown }) => {
  const [imageSrc, setImageSrc] = useState<string | undefined>(() =>
    resolveDigimonEmbedArtworkUrl(embed.imageUrl)
  )
  const [thumbSrc, setThumbSrc] = useState<string | undefined>(() =>
    resolveDigimonEmbedArtworkUrl(embed.thumbnailUrl)
  )

  useEffect(() => {
    setImageSrc(resolveDigimonEmbedArtworkUrl(embed.imageUrl))
  }, [embed.imageUrl])

  useEffect(() => {
    setThumbSrc(resolveDigimonEmbedArtworkUrl(embed.thumbnailUrl))
  }, [embed.thumbnailUrl])

  const handleImageError = (
    setter: React.Dispatch<React.SetStateAction<string | undefined>>
  ) => {
    setter((prev) => {
      const fallback = getDigimonFallbackArtworkUrlFromSrc(prev)
      return fallback && fallback !== prev ? fallback : undefined
    })
  }

  return (
    <div
      className="rounded-lg bg-lira-ground/90 border border-lira-quiet border-l-4 p-2.5 space-y-2 text-xs select-text"
      style={{ borderLeftColor: embed.color || '#f59f00' }}
    >
      <div className="flex items-start justify-between gap-2.5">
        <div className="min-w-0 flex-1 space-y-1">
          <div className="font-display font-bold text-sm text-lira-ink leading-snug">{embed.title}</div>
          {embed.description && (
            <div className="text-xs text-lira-ink/90 whitespace-pre-wrap leading-relaxed">
              {embed.description.split('\n').map((line, i) => (
                <div key={i}>{renderBotInlineFormatting(line)}</div>
              ))}
            </div>
          )}
        </div>
        {thumbSrc && (
          <img
            src={thumbSrc}
            alt={embed.title}
            onError={() => handleImageError(setThumbSrc)}
            className="w-16 h-16 object-contain rounded-lg bg-lira-surface/70 border border-lira-quiet shrink-0 cursor-pointer"
            onClick={() => onImageClick?.({ url: thumbSrc, name: embed.title })}
          />
        )}
      </div>

      {embed.fields && embed.fields.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
          {embed.fields.map((field, idx) => (
            <div
              key={`${field.name}-${idx}`}
              className={`rounded bg-lira-surface/60 border border-lira-quiet/60 px-2 py-1.5 ${
                field.inline === false ? 'sm:col-span-2' : ''
              }`}
            >
              <div className="text-[10px] font-bold uppercase tracking-wider text-lira-muted">{field.name}</div>
              <div className="text-xs text-lira-ink whitespace-pre-wrap mt-0.5">
                {renderBotInlineFormatting(field.value)}
              </div>
            </div>
          ))}
        </div>
      )}

      {imageSrc && (
        <div className="rounded-lg overflow-hidden border border-lira-quiet bg-lira-surface/40 p-2 flex justify-center">
          <img
            src={imageSrc}
            alt={embed.title}
            onError={() => handleImageError(setImageSrc)}
            className="max-h-44 w-auto object-contain cursor-pointer hover:scale-[1.02] transition-transform"
            onClick={() => onImageClick?.({ url: imageSrc, name: embed.title })}
          />
        </div>
      )}

      {embed.actions && embed.actions.length > 0 && onAction && (
        <div className="flex flex-wrap gap-1.5 pt-0.5 select-none">
          {embed.actions.map((action) => {
            const cd = getActionCooldown?.(action.command) ?? null
            const isBlocked = Boolean(cd && !cd.ready)
            const cdLabel = isBlocked && cd ? cd.statusLabel ?? formatCooldownLabel(cd.remainingMs) : ''
            return (
              <button
                key={action.id}
                type="button"
                disabled={isBlocked}
                onClick={() => {
                  if (isBlocked) return
                  onAction(action)
                }}
                className={`relative overflow-hidden px-2.5 py-1 rounded-md text-[11px] font-bold transition-colors border ${
                  isBlocked
                    ? 'bg-lira-ground text-lira-muted border-lira-quiet cursor-not-allowed opacity-70'
                    : action.variant === 'primary'
                    ? 'bg-lira-accent text-lira-ground border-lira-accent hover:bg-lira-ink hover:border-lira-ink'
                    : 'bg-lira-surface text-lira-ink border-lira-rule hover:border-lira-accent hover:text-lira-accent'
                }`}
              >
                {isBlocked && cd && !cd.statusLabel && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-y-0 left-0 bg-lira-amber/20 pointer-events-none transition-[width] duration-200"
                    style={{ width: `${Math.round(cd.remainingRatio * 100)}%` }}
                  />
                )}
                <span className="relative z-10 inline-flex items-center gap-1">
                  <span>{action.label}</span>
                  {cdLabel && <span className="text-[10px] font-mono text-lira-amber">({cdLabel})</span>}
                </span>
              </button>
            )
          })}
        </div>
      )}

      {embed.footer && (
        <div className="text-[10px] text-lira-muted pt-1 border-t border-dashed border-lira-quiet/70">
          {embed.footer}
        </div>
      )}
    </div>
  )
}
