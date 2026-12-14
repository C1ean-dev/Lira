import React, { useState } from 'react'
import {
  POKEMON_CARD_BACK_FALLBACK_IMAGE_URL,
  POKEMON_CARD_BACK_IMAGE_URL,
  pokemonCardImageUrl,
  type PokemonCard,
  type PokemonCardRank,
} from '../../services/pokemon/pokemonCatalog'
import { PokemonCardIcon } from './PokemonCardIcon'

/** Cor de cada rank, de Comum a Exótica. */
export const RANK_RING: Record<PokemonCardRank, string> = {
  common: 'border-lira-quiet',
  uncommon: 'border-emerald-400/70',
  rare: 'border-sky-400/80',
  epic: 'border-violet-400/90',
  legendary: 'border-amber-300 shadow-[0_0_12px_rgba(252,211,77,0.4)]',
  exotic: 'border-rose-400 shadow-[0_0_14px_rgba(251,113,133,0.45)]',
}

export const RANK_TEXT: Record<PokemonCardRank, string> = {
  common: 'text-lira-muted',
  uncommon: 'text-emerald-400',
  rare: 'text-sky-400',
  epic: 'text-violet-400',
  legendary: 'text-amber-300',
  exotic: 'text-rose-400',
}

/**
 * Brilho de cada rank: cor e intensidade crescentes, de Comum (quase
 * sem brilho) a Exótica (rosa intensa pulsante). Usado na carta virada
 * aguardando clique e na aura do pack durante a abertura (cor do maior
 * rank sorteado no booster).
 */
export const RANK_GLOW: Record<
  PokemonCardRank,
  { rgb: string; alpha: number; blurPx: number; pulse: boolean }
> = {
  common: { rgb: '148, 163, 184', alpha: 0.16, blurPx: 6, pulse: false },
  uncommon: { rgb: '52, 211, 153', alpha: 0.38, blurPx: 12, pulse: false },
  rare: { rgb: '56, 189, 248', alpha: 0.55, blurPx: 16, pulse: false },
  epic: { rgb: '167, 139, 250', alpha: 0.7, blurPx: 20, pulse: false },
  legendary: { rgb: '252, 211, 77', alpha: 0.85, blurPx: 26, pulse: true },
  exotic: { rgb: '251, 113, 133', alpha: 0.95, blurPx: 34, pulse: true },
}

export function rankGlowStyle(rank: PokemonCardRank): React.CSSProperties {
  const glow = RANK_GLOW[rank]
  return {
    ['--rank-glow-rgb' as string]: glow.rgb,
    ['--rank-glow-alpha' as string]: String(glow.alpha),
    ['--rank-glow-blur' as string]: `${glow.blurPx}px`,
    borderColor: `rgba(${glow.rgb}, ${Math.min(1, glow.alpha + 0.25)})`,
  }
}

/** Maior rank entre as cartas do booster (cor do brilho do pack). */
export function CardImage({ card, quality, className }: { card: PokemonCard; quality: 'low' | 'high'; className?: string }) {
  const src = pokemonCardImageUrl(card, quality)
  if (!src) {
    return (
      <div className={`flex aspect-[63/88] w-full items-center justify-center rounded-[8px] bg-lira-surface text-lira-muted ${className ?? ''}`}>
        <PokemonCardIcon className="h-10 w-10 opacity-50" />
      </div>
    )
  }
  return (
    <img
      src={src}
      alt={`Carta ${card.name}`}
      loading="lazy"
      className={`aspect-[63/88] w-full rounded-[8px] object-cover ${className ?? ''}`}
    />
  )
}

/**
 * Verso real da carta Pokémon, usado nas cartas viradas da abertura.
 * Com `rank`, o verso brilha na cor/intensidade do rank da carta
 * escondida — é o spoiler visual pedido: dá para comparar as cartas
 * viradas lado a lado. Se a imagem externa falhar, volta o verso azul
 * desenhado em CSS (a carta nunca fica vazia).
 */
export function PokemonCardBack({
  rank,
  className,
  style,
}: {
  rank?: PokemonCardRank
  className?: string
  style?: React.CSSProperties
}) {
  const glow = rank ? RANK_GLOW[rank] : null
  // 0 = Bulbapedia, 1 = Wikimedia (se a primeira bloquear), 2 = CSS.
  const [sourceStage, setSourceStage] = useState(0)
  const failed = sourceStage >= 2
  return (
    <div
      aria-hidden="true"
      data-rank-glow={rank}
      // Sem `relative`: quem usa posiciona o verso (flip/emergência/
      // catálogo são absolute), e a imagem absoluta ancora nele.
      className={`flex items-center justify-center overflow-hidden rounded-[8px] border-2 border-amber-200/80 bg-[radial-gradient(circle_at_50%_42%,#3b82f6_0%,#1d4ed8_45%,#172554_100%)] shadow-[inset_0_0_0_4px_rgba(255,255,255,0.14)] ${
        rank ? 'pokemon-card-back-glow' : ''
      } ${glow?.pulse ? 'animate-pokemon-rank-glow-pulse' : ''} ${className ?? ''}`}
      style={{ ...(rank ? rankGlowStyle(rank) : null), ...style }}
    >
      {!failed && (
        <img
          src={sourceStage === 0 ? POKEMON_CARD_BACK_IMAGE_URL : POKEMON_CARD_BACK_FALLBACK_IMAGE_URL}
          alt=""
          aria-hidden="true"
          data-pokemon-card-back="true"
          draggable={false}
          loading="lazy"
          decoding="async"
          onError={() => setSourceStage((stage) => stage + 1)}
          className="absolute inset-0 h-full w-full rounded-[6px] object-cover"
        />
      )}
      {rank === 'exotic' && (
        <span
          aria-hidden="true"
          className="animate-pokemon-rank-shine pointer-events-none absolute inset-y-0 left-0 z-10 w-1/2 bg-gradient-to-r from-transparent via-rose-200/80 to-transparent"
        />
      )}
      {failed && (
        <span
          className="flex h-12 w-12 items-center justify-center rounded-full border-2 border-white/70 bg-lira-ground/25"
          style={
            glow
              ? { boxShadow: `0 0 ${glow.blurPx}px rgba(${glow.rgb}, ${glow.alpha})` }
              : undefined
          }
        >
          <PokemonCardIcon className="h-7 w-7 text-white/90" />
        </span>
      )}
    </div>
  )
}

