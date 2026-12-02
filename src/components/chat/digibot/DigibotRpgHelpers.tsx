import React, { useEffect, useState } from 'react'
import { Bot } from 'lucide-react'
import { cn } from '../../../lib/cn'
import {
  getDigimonArtworkUrl,
  getDigimonFallbackArtworkUrl,
  type DigimonSpecies,
} from '../../../services/bots/digimonCatalog'
import { formatCooldownLabel, type CooldownEntry } from '../../../services/bots/digimonCooldowns'

export interface DigimonSpriteProps {
  species: DigimonSpecies
  size?: 'sm' | 'md' | 'lg'
  rareGlow?: boolean
  hidden?: boolean
  onClick?: () => void
  className?: string
}

const SPRITE_SIZE_CLASS: Record<NonNullable<DigimonSpriteProps['size']>, string> = {
  sm: 'w-9 h-9',
  md: 'w-14 h-14',
  lg: 'w-24 h-24',
}

export const DigimonSprite: React.FC<DigimonSpriteProps> = ({
  species,
  size = 'md',
  rareGlow = false,
  hidden = false,
  onClick,
  className,
}) => {
  const [hasError, setHasError] = useState(false)
  const [useFallback, setUseFallback] = useState(false)
  const primaryUrl = getDigimonArtworkUrl(species)
  const fallbackUrl = getDigimonFallbackArtworkUrl(species)
  const url = useFallback ? fallbackUrl : primaryUrl

  useEffect(() => {
    setHasError(false)
    setUseFallback(false)
  }, [species.id])

  const frameClass = cn(
    'relative rounded-lg border bg-lira-ground/80 flex items-center justify-center overflow-hidden shrink-0 select-none',
    SPRITE_SIZE_CLASS[size],
    rareGlow
      ? 'border-lira-amber shadow-[0_0_12px_rgba(245,159,0,0.28)]'
      : 'border-lira-rule',
    onClick ? 'cursor-pointer hover:border-lira-accent transition-colors' : '',
    className
  )

  if (hidden) {
    return (
      <div className={frameClass} title="Espécie não descoberta">
        <span className="font-display font-bold text-sm text-lira-muted">???</span>
      </div>
    )
  }

  if (hasError) {
    const initials = species.name.slice(0, 2).toUpperCase()
    return (
      <div className={frameClass} title={species.name}>
        <div className="flex flex-col items-center justify-center text-lira-amber">
          <Bot className={size === 'lg' ? 'w-7 h-7' : 'w-4 h-4'} />
          <span className="text-[9px] font-bold font-mono leading-none mt-0.5">{initials}</span>
        </div>
      </div>
    )
  }

  return (
    <div
      className={frameClass}
      onClick={onClick}
      role={onClick ? 'button' : undefined}
      tabIndex={onClick ? 0 : undefined}
      onKeyDown={
        onClick
          ? (e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault()
                onClick()
              }
            }
          : undefined
      }
      title={onClick ? `Ampliar ${species.name}` : species.name}
    >
      <img
        src={url}
        alt={species.name}
        onError={() => {
          if (!useFallback && primaryUrl !== fallbackUrl) {
            setUseFallback(true)
            return
          }
          setHasError(true)
        }}
        className="w-full h-full object-contain p-1"
      />
    </div>
  )
}

export type RpgBarTone =
  | 'accent'
  | 'online'
  | 'amber'
  | 'error'
  | 'light'
  | 'fury'
  | 'harmony'
  | 'shadow'

const BAR_FILL_CLASS: Record<RpgBarTone, string> = {
  accent: 'bg-lira-accent',
  online: 'bg-lira-online',
  amber: 'bg-lira-amber',
  error: 'bg-lira-error',
  light: 'bg-amber-300',
  fury: 'bg-rose-500',
  harmony: 'bg-emerald-400',
  shadow: 'bg-violet-400',
}

export interface RpgProgressBarProps {
  label: string
  value: number
  max: number
  valueLabel?: string
  tone?: RpgBarTone
  compact?: boolean
  className?: string
}

export const RpgProgressBar: React.FC<RpgProgressBarProps> = ({
  label,
  value,
  max,
  valueLabel,
  tone = 'accent',
  compact = false,
  className,
}) => {
  const safeMax = max > 0 ? max : 100
  const pct = Math.min(100, Math.max(0, Math.round((value / safeMax) * 100)))
  const displayValue = valueLabel ?? `${value}/${max}`

  return (
    <div className={cn('space-y-0.5', className)}>
      <div className="flex items-center justify-between gap-2 font-mono leading-none">
        <span className={cn('uppercase tracking-wider font-bold text-lira-muted', compact ? 'text-[9px]' : 'text-[10px]')}>
          {label}
        </span>
        <span className={cn('font-semibold text-lira-ink tabular-nums', compact ? 'text-[9px]' : 'text-[10px]')}>
          {displayValue}
        </span>
      </div>
      <div
        role="progressbar"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={safeMax}
        aria-valuenow={Math.min(safeMax, Math.max(0, Math.round(value)))}
        className={cn(
          'w-full rounded-[4px] bg-lira-ground border border-lira-quiet overflow-hidden',
          compact ? 'h-1.5' : 'h-2'
        )}
      >
        <div
          className={cn('h-full transition-[width] duration-200', BAR_FILL_CLASS[tone])}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  )
}

export interface RpgCooldownButtonProps {
  label: string
  sublabel?: string
  icon?: React.ReactNode
  variant?: 'primary' | 'secondary' | 'danger'
  cooldown?: CooldownEntry | null
  pending?: boolean
  disabled?: boolean
  title?: string
  onClick: () => void
  className?: string
}

export const RpgCooldownButton: React.FC<RpgCooldownButtonProps> = ({
  label,
  sublabel,
  icon,
  variant = 'secondary',
  cooldown,
  pending = false,
  disabled = false,
  title,
  onClick,
  className,
}) => {
  const onCooldown = Boolean(cooldown && !cooldown.ready)
  const isDisabled = disabled || onCooldown || pending
  const cdLabel = onCooldown && cooldown ? formatCooldownLabel(cooldown.remainingMs) : ''

  const variantClasses = isDisabled
    ? 'bg-lira-ground/80 text-lira-muted border-lira-quiet cursor-not-allowed opacity-75'
    : variant === 'primary'
    ? 'bg-lira-accent text-lira-ground border-lira-accent hover:bg-lira-ink hover:border-lira-ink'
    : variant === 'danger'
    ? 'bg-lira-error/15 text-lira-error border-lira-error/50 hover:bg-lira-error/25'
    : 'bg-lira-surface text-lira-ink border-lira-rule hover:border-lira-accent hover:text-lira-accent'

  return (
    <button
      type="button"
      disabled={isDisabled}
      onClick={() => {
        if (isDisabled) return
        onClick()
      }}
      title={title}
      className={cn(
        'relative overflow-hidden rounded-lg border px-2.5 py-1.5 text-left font-mono transition-colors select-none',
        variantClasses,
        className
      )}
    >
      {onCooldown && cooldown && (
        <span
          aria-hidden="true"
          className="absolute inset-y-0 left-0 bg-lira-amber/20 pointer-events-none transition-[width] duration-200"
          style={{ width: `${Math.round(cooldown.remainingRatio * 100)}%` }}
        />
      )}
      <div className="relative z-10 flex items-center justify-between gap-1.5">
        <div className="flex items-center gap-1.5 min-w-0">
          {icon && <span className="shrink-0">{icon}</span>}
          <div className="min-w-0">
            <div className="text-[11px] font-bold leading-tight truncate">{label}</div>
            {sublabel && (
              <div className="text-[9px] opacity-80 leading-tight truncate">{sublabel}</div>
            )}
          </div>
        </div>
        {(cdLabel || pending) && (
          <span className="shrink-0 px-1 py-0.5 rounded bg-lira-ground/85 border border-lira-amber/40 text-[9px] font-bold text-lira-amber tabular-nums">
            {pending ? '...' : cdLabel}
          </span>
        )}
      </div>
    </button>
  )
}
