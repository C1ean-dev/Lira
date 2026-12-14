import React, { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { BookOpen, Coins, LoaderCircle, PackageOpen, RefreshCw, SkipForward, Sparkles } from 'lucide-react'
import { Button, Dialog, DialogContent, DialogDescription, DialogTitle } from '../ui'
import { useGameStore } from '../../store/useGameStore'
import { getPlayerUserId } from '../../utils/userId'
import { getDigibotStateVersion, subscribeDigibotState } from '../../services/bots/digimonStore'
import {
  POKEMON_CARD_BACK_FALLBACK_IMAGE_URL,
  POKEMON_CARD_BACK_IMAGE_URL,
  POKEMON_PACKS,
  POKEMON_RANK_LABELS,
  POKEMON_RANK_ORDER,
  POKEMON_TOTAL_CARDS,
  getPokemonPack,
  loadPokemonCatalog,
  pickPokemonPackCover,
  pokemonCardImageUrl,
  pokemonPackLogoUrl,
  type PokemonCard,
  type PokemonCardRank,
  type PokemonCatalog,
  type PokemonPack,
  type PokemonPackCover,
} from '../../services/pokemon/pokemonCatalog'
import {
  POKEMON_BOOSTER_SIZE,
  POKEMON_PITY_BOOSTERS,
  POKEMON_RANK_WEIGHTS,
} from '../../services/pokemon/pokemonGacha'
import {
  PokemonInsufficientBitsError,
  countOwnedByPack,
  getPokemonBitsBalance,
  loadPokemonCollection,
  openPokemonBooster,
  type PokemonBoosterCardResult,
  type PokemonCollection,
} from '../../services/pokemon/pokemonCollection'
import { PokemonCardIcon } from './PokemonCardIcon'

/** Cor de cada rank, de Comum a Exótica. */
const RANK_RING: Record<PokemonCardRank, string> = {
  common: 'border-lira-quiet',
  uncommon: 'border-emerald-400/70',
  rare: 'border-sky-400/80',
  epic: 'border-violet-400/90',
  legendary: 'border-amber-300 shadow-[0_0_12px_rgba(252,211,77,0.4)]',
  exotic: 'border-rose-400 shadow-[0_0_14px_rgba(251,113,133,0.45)]',
}

const RANK_TEXT: Record<PokemonCardRank, string> = {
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
const RANK_GLOW: Record<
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

function rankGlowStyle(rank: PokemonCardRank): React.CSSProperties {
  const glow = RANK_GLOW[rank]
  return {
    ['--rank-glow-rgb' as string]: glow.rgb,
    ['--rank-glow-alpha' as string]: String(glow.alpha),
    ['--rank-glow-blur' as string]: `${glow.blurPx}px`,
    borderColor: `rgba(${glow.rgb}, ${Math.min(1, glow.alpha + 0.25)})`,
  }
}

/** Maior rank entre as cartas do booster (cor do brilho do pack). */
function maxRankOf(cards: PokemonBoosterCardResult[]): PokemonCardRank {
  let max: PokemonCardRank = 'common'
  for (const { card } of cards) {
    if (POKEMON_RANK_ORDER.indexOf(card.rank) > POKEMON_RANK_ORDER.indexOf(max)) {
      max = card.rank
    }
  }
  return max
}

/** Identidade visual de cada pack na aba Boosters. */
const PACK_GRADIENT: Record<string, string> = {
  'sv03.5': 'linear-gradient(135deg, rgba(239,68,68,0.35), rgba(249,115,22,0.18) 55%, rgba(0,0,0,0.25))',
  'sv08.5': 'linear-gradient(135deg, rgba(217,70,239,0.35), rgba(99,102,241,0.22) 55%, rgba(34,211,238,0.25))',
  sv10: 'linear-gradient(135deg, rgba(220,38,38,0.4), rgba(63,63,70,0.35) 60%, rgba(0,0,0,0.4))',
}

type CardsTab = 'boosters' | 'catalog'
type CatalogFilter = 'all' | 'missing' | PokemonCardRank

interface CatalogEntry {
  card: PokemonCard
  count: number
  pack: PokemonPack
}

function CardImage({ card, quality, className }: { card: PokemonCard; quality: 'low' | 'high'; className?: string }) {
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
 * Capa real do booster pack. Se a imagem externa falhar, cai para o
 * logo do set sobre o gradiente do pack (visual anterior).
 */
function PackCoverImage({
  pack,
  cover,
  className,
  style,
  decorative = false,
}: {
  pack: PokemonPack
  cover: PokemonPackCover
  className?: string
  style?: React.CSSProperties
  decorative?: boolean
}) {
  const [failed, setFailed] = useState(false)
  if (failed) {
    return (
      <div
        role={decorative ? undefined : 'img'}
        aria-label={decorative ? undefined : `Capa do pack ${pack.name} — ${cover.name}`}
        aria-hidden={decorative || undefined}
        className={`flex flex-col items-center justify-center gap-1.5 rounded-[8px] border border-lira-quiet p-2 ${className ?? ''}`}
        style={{ background: PACK_GRADIENT[pack.setId], ...style }}
      >
        <img src={pokemonPackLogoUrl(pack)} alt="" loading="lazy" className="max-h-10 max-w-full object-contain drop-shadow" />
        <span className="text-center text-[10px] font-bold text-lira-ink">{pack.name}</span>
      </div>
    )
  }
  return (
    <img
      src={cover.imageUrl}
      alt={decorative ? '' : `Capa do pack ${pack.name} — ${cover.name}`}
      aria-hidden={decorative || undefined}
      loading="lazy"
      onError={() => setFailed(true)}
      className={`object-contain drop-shadow-[0_6px_10px_rgba(0,0,0,0.45)] ${className ?? ''}`}
      style={style}
    />
  )
}

/** Capas do pack em leque: a sorteada na frente, as variantes atrás. */
function PackCoverFan({ pack, cover }: { pack: PokemonPack; cover: PokemonPackCover }) {
  const others = pack.covers.filter((variant) => variant.imageUrl !== cover.imageUrl)
  return (
    <span className="relative block h-[124px] w-[88px] shrink-0" aria-hidden="false">
      {others.map((variant, index) => {
        const offset = index - (others.length - 1) / 2
        return (
          <PackCoverImage
            key={variant.imageUrl}
            pack={pack}
            cover={variant}
            decorative
            className="absolute left-1/2 top-1 h-[116px] w-auto max-w-none opacity-80"
            style={{
              transform: `translateX(calc(-50% + ${offset * 13}px)) rotate(${offset * 8}deg)`,
              zIndex: index,
            }}
          />
        )
      })}
      <PackCoverImage
        key={cover.imageUrl}
        pack={pack}
        cover={cover}
        className="absolute left-1/2 top-0 z-10 h-[124px] w-auto max-w-none"
        style={{ transform: 'translateX(-50%)' }}
      />
    </span>
  )
}

/**
 * Verso real da carta Pokémon, usado nas cartas viradas da abertura.
 * Com `rank`, o verso brilha na cor/intensidade do rank da carta
 * escondida — é o spoiler visual pedido: dá para comparar as cartas
 * viradas lado a lado. Se a imagem externa falhar, volta o verso azul
 * desenhado em CSS (a carta nunca fica vazia).
 */
function PokemonCardBack({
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

const OPENING_PARTICLES = [
  { x: -92, y: -86, delay: 0 },
  { x: -58, y: -118, delay: 45 },
  { x: -24, y: -96, delay: 90 },
  { x: 18, y: -124, delay: 30 },
  { x: 54, y: -92, delay: 75 },
  { x: 90, y: -70, delay: 15 },
  { x: -104, y: -34, delay: 105 },
  { x: 106, y: -28, delay: 60 },
  { x: -40, y: -140, delay: 120 },
  { x: 38, y: -146, delay: 100 },
]

/**
 * Fases da abertura: pack balançando → rasgando → cartas viradas
 * aguardando o clique do usuário para revelar uma a uma.
 */
type OpeningPhase = 'pack' | 'tear' | 'awaiting'

interface OpeningAnimation {
  pack: PokemonPack
  cover: PokemonPackCover
  phase: OpeningPhase
  /** Maior rank do booster: cor/intensidade do brilho do pack. */
  maxRank: PokemonCardRank
}

function prefersReducedMotion(): boolean {
  try {
    return globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false
  } catch {
    return false
  }
}

export function PokemonCardsModal({ onClose }: { onClose: () => void }) {
  const localPlayer = useGameStore((s) => s.localPlayer)
  const userId = getPlayerUserId(localPlayer)
  const playerName = localPlayer.name || 'Treinador'

  // Saldo de Bits ao vivo (cai 1/min em chamada de voz).
  useSyncExternalStore(subscribeDigibotState, getDigibotStateVersion, getDigibotStateVersion)
  const balance = getPokemonBitsBalance(userId)

  const [tab, setTab] = useState<CardsTab>('boosters')
  const [collection, setCollection] = useState<PokemonCollection>(() => loadPokemonCollection(userId))
  const [catalogs, setCatalogs] = useState<Record<string, PokemonCatalog>>({})
  const [catalogErrors, setCatalogErrors] = useState<Record<string, boolean>>({})
  const [loadingSets, setLoadingSets] = useState<Record<string, boolean>>({})
  const loadingRef = useRef<Set<string>>(new Set())

  const [selectedPackId, setSelectedPackId] = useState(POKEMON_PACKS[0].setId)
  const [opening, setOpening] = useState(false)
  const [openError, setOpenError] = useState<string | null>(null)
  const [reveal, setReveal] = useState<{
    pack: PokemonPack
    cover: PokemonPackCover
    cards: PokemonBoosterCardResult[]
  } | null>(null)
  // Capa mostrada no card de seleção de cada pack (sorteada ao abrir o modal).
  const [coverByPack, setCoverByPack] = useState<Record<string, PokemonPackCover>>(() =>
    Object.fromEntries(POKEMON_PACKS.map((pack) => [pack.setId, pickPokemonPackCover(pack)])),
  )
  const [openingAnimation, setOpeningAnimation] = useState<OpeningAnimation | null>(null)
  // Cartas já reveladas pelo clique (índices no booster) e o atraso do
  // flip de cada uma (escalonado no "Revelar todas").
  const [revealedIndexes, setRevealedIndexes] = useState<number[]>([])
  const [flipDelayByIndex, setFlipDelayByIndex] = useState<Record<number, number>>({})
  const animationTimersRef = useRef<number[]>([])
  const skipAnimationRef = useRef(false)

  const animating = !!openingAnimation && openingAnimation.phase !== 'awaiting'
  const pendingReveal =
    !!reveal &&
    openingAnimation?.phase === 'awaiting' &&
    revealedIndexes.length < reveal.cards.length

  const clearAnimationTimers = useCallback(() => {
    for (const timer of animationTimersRef.current) window.clearTimeout(timer)
    animationTimersRef.current = []
  }, [])

  useEffect(() => clearAnimationTimers, [clearAnimationTimers])

  // Pré-carrega o verso real da carta para ele já estar pronto quando
  // as cartas saírem viradas do pack.
  useEffect(() => {
    const preload = new Image()
    preload.src = POKEMON_CARD_BACK_IMAGE_URL
  }, [])

  // Pular pula só a animação do pack: cai nas cartas viradas, sem revelar.
  const skipOpeningAnimation = useCallback(() => {
    skipAnimationRef.current = true
    clearAnimationTimers()
    setOpeningAnimation((current) => (current ? { ...current, phase: 'awaiting' } : current))
  }, [clearAnimationTimers])

  const revealCard = useCallback((index: number) => {
    setFlipDelayByIndex((prev) => ({ ...prev, [index]: 0 }))
    setRevealedIndexes((prev) => (prev.includes(index) ? prev : [...prev, index]))
  }, [])

  const revealAllCards = useCallback(() => {
    if (!reveal) return
    const delays: Record<number, number> = {}
    reveal.cards.forEach((_, index) => {
      if (!revealedIndexes.includes(index)) delays[index] = index * 170
    })
    setFlipDelayByIndex((prev) => ({ ...prev, ...delays }))
    setRevealedIndexes(reveal.cards.map((_, index) => index))
  }, [reveal, revealedIndexes])

  const [catalogPackId, setCatalogPackId] = useState<string>(POKEMON_PACKS[0].setId)
  const [filter, setFilter] = useState<CatalogFilter>('all')
  const [selected, setSelected] = useState<CatalogEntry | null>(null)

  const selectedPack = getPokemonPack(selectedPackId) ?? POKEMON_PACKS[0]
  const ownedByPack = useMemo(() => countOwnedByPack(collection), [collection])
  const ownedTotal = Object.keys(collection.cards).length

  /** Carrega o catálogo de um pack sob demanda (cache local por set). */
  const ensureCatalog = useCallback((setId: string) => {
    if (loadingRef.current.has(setId)) return
    loadingRef.current.add(setId)
    setLoadingSets((prev) => ({ ...prev, [setId]: true }))
    setCatalogErrors((prev) => ({ ...prev, [setId]: false }))
    loadPokemonCatalog(setId)
      .then((catalog) => setCatalogs((prev) => ({ ...prev, [setId]: catalog })))
      .catch(() => setCatalogErrors((prev) => ({ ...prev, [setId]: true })))
      .finally(() => {
        loadingRef.current.delete(setId)
        setLoadingSets((prev) => ({ ...prev, [setId]: false }))
      })
  }, [])

  useEffect(() => {
    if (tab === 'boosters') {
      ensureCatalog(selectedPackId)
    } else if (catalogPackId === 'all') {
      for (const pack of POKEMON_PACKS) ensureCatalog(pack.setId)
    } else {
      ensureCatalog(catalogPackId)
    }
  }, [tab, selectedPackId, catalogPackId, ensureCatalog])

  useEffect(() => {
    setCollection(loadPokemonCollection(userId))
    setReveal(null)
    setRevealedIndexes([])
    setOpeningAnimation(null)
    clearAnimationTimers()
  }, [userId, clearAnimationTimers])

  const selectedCatalog = catalogs[selectedPackId]
  const missingBits = Math.max(0, selectedPack.priceBits - balance)
  // Novo booster só depois de revelar todas as cartas do anterior
  // (o botão "Revelar todas" está sempre visível, ninguém fica travado).
  const canOpen = !!selectedCatalog && !opening && !animating && !pendingReveal && missingBits === 0

  const handleSelectPack = (setId: string) => {
    if (animating || pendingReveal) return
    clearAnimationTimers()
    setSelectedPackId(setId)
    setReveal(null)
    setRevealedIndexes([])
    setOpeningAnimation(null)
    setOpenError(null)
  }

  const handleOpenBooster = async () => {
    if (!selectedCatalog || opening || animating || pendingReveal) return
    // Cartas e débito são decididos e salvos na compra, antes da
    // animação — assim o pack já nasce brilhando na cor do maior rank
    // sorteado, e fechar o modal no meio não perde nada.
    const cover = pickPokemonPackCover(selectedPack)
    skipAnimationRef.current = false
    clearAnimationTimers()
    setCoverByPack((prev) => ({ ...prev, [selectedPack.setId]: cover }))
    setReveal(null)
    setRevealedIndexes([])
    setFlipDelayByIndex({})
    setOpeningAnimation(null)
    setOpening(true)
    setOpenError(null)
    try {
      const result = await openPokemonBooster({
        userId,
        playerName,
        pack: selectedPack,
        catalogCards: selectedCatalog.cards,
      })
      setCollection(result.collection)
      setReveal({ pack: result.pack, cover, cards: result.cards })
      // Pré-carrega as artes durante o rasgo para o flip não mostrar carta vazia.
      for (const { card } of result.cards) {
        const url = pokemonCardImageUrl(card, 'low')
        if (url) {
          const preload = new Image()
          preload.src = url
        }
      }
      const maxRank = maxRankOf(result.cards)
      if (skipAnimationRef.current || prefersReducedMotion()) {
        // Sem animação: direto para as cartas viradas aguardando clique.
        setOpeningAnimation({ pack: result.pack, cover, phase: 'awaiting', maxRank })
      } else {
        setOpeningAnimation({ pack: result.pack, cover, phase: 'pack', maxRank })
        const advance = (phase: OpeningPhase, delayMs: number) => {
          animationTimersRef.current.push(
            window.setTimeout(() => {
              setOpeningAnimation((current) =>
                current && current.cover.imageUrl === cover.imageUrl ? { ...current, phase } : current,
              )
            }, delayMs),
          )
        }
        advance('tear', 750)
        advance('awaiting', 1500)
      }
    } catch (error) {
      setOpeningAnimation(null)
      if (error instanceof PokemonInsufficientBitsError) {
        setOpenError(`Faltam ${error.missingBits} Bits para abrir o booster ${selectedPack.name}.`)
      } else {
        setOpenError('Não foi possível abrir o booster agora. Tente de novo.')
      }
    } finally {
      setOpening(false)
    }
  }

  const catalogPacks = catalogPackId === 'all'
    ? POKEMON_PACKS
    : POKEMON_PACKS.filter((pack) => pack.setId === catalogPackId)

  const catalogEntries = useMemo<CatalogEntry[]>(() => {
    const entries: CatalogEntry[] = []
    for (const pack of catalogPacks) {
      const catalog = catalogs[pack.setId]
      if (catalog) {
        for (const card of catalog.cards) {
          entries.push({ card, count: collection.cards[card.id]?.count ?? 0, pack })
        }
      } else {
        // Offline sem catálogo: só os snapshots salvos daquele pack.
        for (const [id, saved] of Object.entries(collection.cards)) {
          if (saved.setId !== pack.setId) continue
          entries.push({
            card: {
              id,
              setId: saved.setId,
              localId: saved.localId,
              name: saved.name,
              rarity: saved.rarity,
              rank: saved.rank,
              image: saved.image,
            },
            count: saved.count,
            pack,
          })
        }
      }
    }
    return entries
  }, [catalogPacks, catalogs, collection])

  const visibleEntries = catalogEntries.filter((entry) => {
    if (filter === 'all') return true
    if (filter === 'missing') return entry.count === 0
    return entry.card.rank === filter
  })

  const catalogOwned = catalogPacks.reduce((sum, pack) => sum + (ownedByPack[pack.setId] ?? 0), 0)
  const catalogTotal = catalogPacks.reduce((sum, pack) => sum + pack.totalCards, 0)
  const catalogLoading = catalogPacks.some((pack) => loadingSets[pack.setId])
  const catalogFailed = catalogPacks.some((pack) => catalogErrors[pack.setId] && !catalogs[pack.setId])

  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose() }}>
      <DialogContent
        className="z-[125] flex h-[min(900px,94dvh)] w-[calc(100vw-1rem)] max-w-5xl flex-col overflow-hidden p-0"
        overlayClassName="z-[124]"
      >
        <header className="shrink-0 border-b border-lira-rule px-4 py-3 pr-14">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <PokemonCardIcon className="h-7 w-7 text-lira-ink" />
              <div>
                <DialogTitle>Cartas Pokémon</DialogTitle>
                <DialogDescription className="text-xs text-lira-muted">
                  Coleção {ownedTotal}/{POKEMON_TOTAL_CARDS} cartas · {POKEMON_PACKS.length} packs
                </DialogDescription>
              </div>
            </div>
            <div
              aria-label={`Saldo: ${balance} Bits`}
              className="flex items-center gap-1.5 rounded-[10px] border border-lira-rule bg-lira-surface px-3 py-1.5 text-sm font-bold text-lira-amber"
            >
              <Coins className="h-4 w-4" aria-hidden="true" />
              {balance} Bits
            </div>
          </div>

          <div role="tablist" aria-label="Cartas Pokémon" className="mt-3 flex gap-1">
            {([
              { id: 'boosters', label: 'Boosters', icon: PackageOpen },
              { id: 'catalog', label: 'Catálogo', icon: BookOpen },
            ] as const).map(({ id, label, icon: Icon }) => (
              <Button
                key={id}
                type="button"
                role="tab"
                id={`pokemon-tab-${id}`}
                aria-selected={tab === id}
                aria-controls={`pokemon-panel-${id}`}
                variant={tab === id ? 'primary' : 'quiet'}
                onClick={() => setTab(id)}
                className="flex-1 sm:flex-none"
              >
                <Icon className="h-4 w-4" aria-hidden="true" />
                {label}
              </Button>
            ))}
          </div>
        </header>

        {tab === 'boosters' ? (
          <div
            role="tabpanel"
            id="pokemon-panel-boosters"
            aria-labelledby="pokemon-tab-boosters"
            className="min-h-0 flex-1 overflow-y-auto px-4 py-3"
          >
            <p className="text-xs text-lira-muted">
              Ganhe 1 Bit por minuto em chamada de voz e troque por boosters de {POKEMON_BOOSTER_SIZE} cartas.
              Última carta garantida Rara ou melhor; duplicata vira Bits.
            </p>

            <div role="group" aria-label="Escolher pack" className="mt-3 grid gap-2 sm:grid-cols-3">
              {POKEMON_PACKS.map((pack) => {
                const owned = ownedByPack[pack.setId] ?? 0
                const isSelected = pack.setId === selectedPackId
                const cover = coverByPack[pack.setId] ?? pack.covers[0]
                return (
                  <button
                    key={pack.setId}
                    type="button"
                    aria-pressed={isSelected}
                    aria-label={`Pack ${pack.name}, ${owned} de ${pack.totalCards} cartas, ${pack.priceBits} Bits`}
                    disabled={animating || pendingReveal}
                    onClick={() => handleSelectPack(pack.setId)}
                    className={`flex items-center gap-3 overflow-hidden rounded-[12px] border-2 p-3 text-left transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-lira-accent disabled:cursor-not-allowed disabled:opacity-70 ${
                      isSelected ? 'border-lira-accent' : 'border-lira-quiet hover:border-lira-accent/60'
                    }`}
                    style={{ background: PACK_GRADIENT[pack.setId] }}
                  >
                    <PackCoverFan pack={pack} cover={cover} />
                    <span className="min-w-0 flex-1">
                      <img
                        src={pokemonPackLogoUrl(pack)}
                        alt={`Logo ${pack.name}`}
                        loading="lazy"
                        className="h-8 max-w-full object-contain object-left drop-shadow"
                      />
                      <span className="mt-1.5 block text-sm font-bold text-lira-ink">{pack.name}</span>
                      <span className="block text-[11px] text-lira-muted">
                        {pack.series} · {pack.tagline}
                      </span>
                      <span className="mt-1 block text-[10px] font-semibold text-lira-muted">
                        {pack.covers.length > 1
                          ? `${pack.covers.length} capas reais · capa ${cover.name}`
                          : `Capa ${cover.name}`}
                      </span>
                      <span className="mt-2 flex items-center justify-between text-[11px] font-semibold text-lira-ink">
                        <span>{owned}/{pack.totalCards} cartas</span>
                        <span className="text-lira-amber">{pack.priceBits} Bits</span>
                      </span>
                      <span className="mt-1 block h-1.5 overflow-hidden rounded-full bg-lira-ground/60">
                        <span
                          className="block h-full bg-lira-accent"
                          style={{ width: `${Math.round((owned / pack.totalCards) * 100)}%` }}
                        />
                      </span>
                    </span>
                  </button>
                )
              })}
            </div>

            <section
              aria-label={`Booster ${selectedPack.name}`}
              className="mt-3 rounded-[12px] border border-lira-rule bg-lira-surface/60 p-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                  <h3 className="flex items-center gap-2 text-sm font-bold text-lira-ink">
                    <PackageOpen className="h-4 w-4 text-lira-accent" aria-hidden="true" />
                    Booster {selectedPack.name} — {POKEMON_BOOSTER_SIZE} cartas
                  </h3>
                  <p className="mt-1.5 flex flex-wrap gap-x-2 gap-y-0.5 text-[11px] font-semibold">
                    {POKEMON_RANK_ORDER.map((rank) => (
                      <span key={rank} className={RANK_TEXT[rank]}>
                        {POKEMON_RANK_LABELS[rank]} {Math.round(POKEMON_RANK_WEIGHTS[rank] * 100)}%
                      </span>
                    ))}
                  </p>
                  <p
                    className="mt-1 text-[11px] text-lira-muted"
                    aria-label={`Garantia de Lendária: ${Math.min(collection.pityCounter, POKEMON_PITY_BOOSTERS)} de ${POKEMON_PITY_BOOSTERS} boosters`}
                  >
                    Garantia Lendária: {Math.min(collection.pityCounter, POKEMON_PITY_BOOSTERS)}/{POKEMON_PITY_BOOSTERS} boosters
                    {collection.boostersOpened > 0 && ` · ${collection.boostersOpened} abertos no total`}
                  </p>
                </div>
                <div className="flex flex-col items-stretch gap-1.5">
                  <Button
                    type="button"
                    size="lg"
                    disabled={!canOpen}
                    onClick={() => void handleOpenBooster()}
                    aria-label={`Abrir booster ${selectedPack.name} por ${selectedPack.priceBits} Bits`}
                  >
                    {opening || animating ? (
                      <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />
                    ) : (
                      <Sparkles className="h-4 w-4" aria-hidden="true" />
                    )}
                    {animating
                      ? 'Abrindo…'
                      : pendingReveal
                        ? 'Revele as cartas primeiro'
                        : `Abrir booster · ${selectedPack.priceBits} Bits`}
                  </Button>
                  {missingBits > 0 && (
                    <p className="text-center text-[11px] text-lira-muted">
                      Faltam {missingBits} Bits (≈{missingBits} min de chamada)
                    </p>
                  )}
                </div>
              </div>

              {loadingSets[selectedPackId] && !selectedCatalog && (
                <p className="mt-3 flex items-center gap-2 text-xs text-lira-muted" role="status">
                  <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />
                  Carregando o pack {selectedPack.name}…
                </p>
              )}
              {catalogErrors[selectedPackId] && !selectedCatalog && (
                <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-lira-error" role="alert">
                  <span>Não foi possível carregar o pack {selectedPack.name}.</span>
                  <Button type="button" size="sm" variant="quiet" onClick={() => ensureCatalog(selectedPackId)}>
                    <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                    Tentar de novo
                  </Button>
                </div>
              )}
              {openError && (
                <p className="mt-3 text-xs text-lira-error" role="alert">{openError}</p>
              )}

              {openingAnimation && openingAnimation.phase !== 'awaiting' && (() => {
                // O pack brilha com a raridade máxima do booster: aura,
                // clarão e partículas na cor/intensidade do maior rank.
                const maxGlow = RANK_GLOW[openingAnimation.maxRank]
                return (
                <div
                  role="status"
                  data-max-rank={openingAnimation.maxRank}
                  aria-label={`Abrindo booster ${openingAnimation.pack.name}, capa ${openingAnimation.cover.name}`}
                  onClick={skipOpeningAnimation}
                  className="relative mt-4 flex min-h-[360px] cursor-pointer flex-col items-center justify-center overflow-hidden rounded-[12px] border px-4 py-5"
                  style={{
                    borderColor: `rgba(${maxGlow.rgb}, ${Math.min(1, maxGlow.alpha + 0.2)})`,
                    background: `radial-gradient(circle at 50% 38%, rgba(${maxGlow.rgb}, ${maxGlow.alpha * 0.42}) 0%, transparent 62%)`,
                    boxShadow: `inset 0 0 ${maxGlow.blurPx * 2}px rgba(${maxGlow.rgb}, ${maxGlow.alpha * 0.35})`,
                  }}
                >
                  <div className="relative flex h-[292px] w-[210px] items-center justify-center">
                    <span
                      aria-hidden="true"
                      data-pack-aura={openingAnimation.maxRank}
                      className={`absolute left-1/2 top-1/2 h-[300px] w-[300px] -translate-x-1/2 -translate-y-1/2 rounded-full ${maxGlow.pulse ? 'animate-pokemon-rank-glow-pulse' : ''}`}
                      style={{
                        ...rankGlowStyle(openingAnimation.maxRank),
                        background: `radial-gradient(circle, rgba(${maxGlow.rgb}, ${maxGlow.alpha * 0.5}) 0%, transparent 68%)`,
                      }}
                    />
                    {openingAnimation.phase === 'pack' ? (
                      <PackCoverImage
                        key={openingAnimation.cover.imageUrl}
                        pack={openingAnimation.pack}
                        cover={openingAnimation.cover}
                        className="animate-pokemon-pack-wiggle relative h-[292px] w-auto max-w-full"
                        style={{
                          filter: `drop-shadow(0 0 ${maxGlow.blurPx}px rgba(${maxGlow.rgb}, ${maxGlow.alpha}))`,
                        }}
                      />
                    ) : (
                      <>
                        <span
                          aria-hidden="true"
                          className="animate-pokemon-pack-flash absolute left-1/2 top-[22%] h-44 w-44 -translate-x-1/2 -translate-y-1/2 rounded-full"
                          style={{
                            background: `radial-gradient(circle, rgba(255,255,255,0.95), rgba(${maxGlow.rgb}, ${maxGlow.alpha}) 42%, transparent 70%)`,
                          }}
                        />
                        {OPENING_PARTICLES.map((particle, index) => (
                          <span
                            key={index}
                            aria-hidden="true"
                            className="animate-pokemon-pack-particle absolute left-1/2 top-[24%] h-2 w-2 rounded-[2px]"
                            style={{
                              ['--particle-x' as string]: `${particle.x}px`,
                              ['--particle-y' as string]: `${particle.y}px`,
                              animationDelay: `${particle.delay}ms`,
                              backgroundColor: `rgb(${maxGlow.rgb})`,
                              boxShadow: `0 0 ${maxGlow.blurPx / 2}px rgba(${maxGlow.rgb}, ${maxGlow.alpha})`,
                            }}
                          />
                        ))}
                        {(reveal?.cards ?? []).map((result, index) => (
                          <PokemonCardBack
                            key={index}
                            rank={result.card.rank}
                            className="animate-pokemon-card-emerge absolute bottom-8 left-1/2 h-[104px] w-[74px]"
                            style={{
                              ['--emerge-rotate' as string]: `${(index - 2) * 9}deg`,
                              marginLeft: `${(index - 2) * 34 - 37}px`,
                              animationDelay: `${index * 55}ms`,
                              zIndex: index,
                            }}
                          />
                        ))}
                        <PackCoverImage
                          key={`${openingAnimation.cover.imageUrl}-bottom`}
                          pack={openingAnimation.pack}
                          cover={openingAnimation.cover}
                          decorative
                          className="animate-pokemon-pack-tear-bottom absolute inset-0 z-10 h-full w-full"
                          style={{ clipPath: 'polygon(0 17%, 100% 13%, 100% 100%, 0 100%)' }}
                        />
                        <PackCoverImage
                          key={`${openingAnimation.cover.imageUrl}-top`}
                          pack={openingAnimation.pack}
                          cover={openingAnimation.cover}
                          decorative
                          className="animate-pokemon-pack-tear-top absolute inset-0 z-20 h-full w-full"
                          style={{ clipPath: 'polygon(0 0, 100% 0, 100% 14%, 0 18%)' }}
                        />
                      </>
                    )}
                  </div>
                  <p className="mt-2 text-center text-sm font-bold text-lira-ink">
                    {openingAnimation.phase === 'pack'
                      ? `Abrindo ${openingAnimation.pack.name}…`
                      : 'Rasgando o pack…'}
                  </p>
                  <p className="mt-0.5 text-center text-[11px] text-lira-muted">
                    Capa {openingAnimation.cover.name}
                  </p>
                  <Button
                    type="button"
                    size="sm"
                    variant="quiet"
                    className="absolute bottom-3 right-3"
                    aria-label="Pular animação de abertura"
                    onClick={(event) => {
                      event.stopPropagation()
                      skipOpeningAnimation()
                    }}
                  >
                    <SkipForward className="h-4 w-4" aria-hidden="true" />
                    Pular
                  </Button>
                </div>
                )
              })()}

              {reveal && openingAnimation?.phase === 'awaiting' && (
                <div className="mt-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs font-semibold text-lira-muted" role="status">
                      {pendingReveal
                        ? 'Clique numa carta para revelar — o brilho entrega a raridade dela.'
                        : 'Booster revelado!'}
                    </p>
                    {pendingReveal && (
                      <Button
                        type="button"
                        size="sm"
                        variant="quiet"
                        onClick={revealAllCards}
                        aria-label="Revelar todas as cartas do booster"
                      >
                        <Sparkles className="h-4 w-4" aria-hidden="true" />
                        Revelar todas
                      </Button>
                    )}
                  </div>
                  <div
                    aria-label={`Cartas do booster ${reveal.pack.name}`}
                    className="mt-2 grid grid-cols-3 gap-2 sm:grid-cols-5"
                  >
                    {reveal.cards.map((result, index) => {
                      const revealed = revealedIndexes.includes(index)
                      const highRank = result.card.rank === 'legendary' || result.card.rank === 'exotic'
                      const glow = RANK_GLOW[result.card.rank]
                      const flipDelay = flipDelayByIndex[index] ?? 0
                      const content = (
                        <>
                          <div className="pokemon-flip-card">
                            <div
                              className="pokemon-flip-inner"
                              style={{
                                transform: revealed ? 'rotateY(0deg)' : 'rotateY(180deg)',
                                transitionDelay: `${flipDelay}ms`,
                              }}
                            >
                              <div className="pokemon-flip-face relative overflow-hidden rounded-[8px]">
                                <CardImage card={result.card} quality="low" />
                                {revealed && highRank && (
                                  <span
                                    aria-hidden="true"
                                    className="animate-pokemon-rank-shine pointer-events-none absolute inset-y-0 left-0 w-1/2 bg-gradient-to-r from-transparent via-white/70 to-transparent"
                                    style={{ animationDelay: `${flipDelay + 330}ms` }}
                                  />
                                )}
                              </div>
                              <PokemonCardBack
                                rank={result.card.rank}
                                className="pokemon-flip-face pokemon-flip-back-face h-full w-full"
                              />
                            </div>
                          </div>
                          {revealed ? (
                            <span
                              className="animate-pokemon-reveal-caption mt-1.5 block space-y-0.5 text-center"
                              style={{ animationDelay: `${flipDelay + 280}ms` }}
                            >
                              <span className="block truncate text-[11px] font-bold text-lira-ink" title={result.card.name}>
                                {result.card.name}
                              </span>
                              <span className={`block text-[10px] font-bold ${RANK_TEXT[result.card.rank]}`}>
                                {POKEMON_RANK_LABELS[result.card.rank]}
                              </span>
                              {result.isNew ? (
                                <span className="inline-block rounded-full bg-lira-accent px-2 py-0.5 text-[10px] font-bold text-lira-ground">
                                  NOVA
                                </span>
                              ) : (
                                <span className="inline-block rounded-full border border-lira-amber/60 px-2 py-0.5 text-[10px] font-bold text-lira-amber">
                                  Duplicada +{result.refundBits} Bits
                                </span>
                              )}
                            </span>
                          ) : (
                            <span className="mt-1.5 block space-y-0.5 text-center">
                              <span className={`block text-[10px] font-bold ${RANK_TEXT[result.card.rank]}`}>
                                {POKEMON_RANK_LABELS[result.card.rank]}
                              </span>
                              <span
                                className="inline-block rounded-full border px-2 py-0.5 text-[10px] font-bold text-lira-ink"
                                style={{
                                  borderColor: `rgba(${glow.rgb}, ${Math.min(1, glow.alpha + 0.3)})`,
                                  boxShadow: `0 0 ${glow.blurPx / 2}px rgba(${glow.rgb}, ${glow.alpha})`,
                                }}
                              >
                                Clique para revelar
                              </span>
                            </span>
                          )}
                        </>
                      )
                      return (
                        <figure
                          key={`${result.card.id}-${index}`}
                          data-revealed={revealed}
                          className={`relative rounded-[10px] border-2 bg-lira-panel p-1.5 ${RANK_RING[result.card.rank]}`}
                          style={{
                            zIndex: POKEMON_RANK_ORDER.indexOf(result.card.rank),
                            ...(revealed
                              ? null
                              : {
                                  borderColor: `rgba(${glow.rgb}, ${Math.min(1, glow.alpha + 0.3)})`,
                                  boxShadow: `0 0 ${glow.blurPx}px rgba(${glow.rgb}, ${glow.alpha})`,
                                }),
                          }}
                        >
                          {revealed ? (
                            content
                          ) : (
                            <button
                              type="button"
                              onClick={() => revealCard(index)}
                              aria-label={`Carta virada com brilho ${POKEMON_RANK_LABELS[result.card.rank]}. Clique para revelar`}
                              className="block w-full cursor-pointer rounded-[8px] text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2"
                              style={{ outlineColor: `rgb(${glow.rgb})` }}
                            >
                              {content}
                            </button>
                          )}
                        </figure>
                      )
                    })}
                  </div>
                </div>
              )}
            </section>
          </div>
        ) : (
          <div
            role="tabpanel"
            id="pokemon-panel-catalog"
            aria-labelledby="pokemon-tab-catalog"
            className="min-h-0 flex-1 overflow-y-auto px-4 py-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-lira-ink">
                Catálogo — {catalogOwned}/{catalogTotal}
              </h3>
              <div role="group" aria-label="Filtrar catálogo por pack" className="flex flex-wrap gap-1">
                {[
                  { id: 'all', label: `Todos (${ownedTotal}/${POKEMON_TOTAL_CARDS})` },
                  ...POKEMON_PACKS.map((pack) => ({
                    id: pack.setId,
                    label: `${pack.name} (${ownedByPack[pack.setId] ?? 0}/${pack.totalCards})`,
                  })),
                ].map((option) => (
                  <Button
                    key={option.id}
                    type="button"
                    size="xs"
                    variant={catalogPackId === option.id ? 'primary' : 'quiet'}
                    aria-pressed={catalogPackId === option.id}
                    onClick={() => setCatalogPackId(option.id)}
                  >
                    {option.label}
                  </Button>
                ))}
              </div>
            </div>

            <div
              className="mt-2 h-2 overflow-hidden rounded-full bg-lira-surface"
              role="progressbar"
              aria-label="Progresso da coleção"
              aria-valuemin={0}
              aria-valuemax={catalogTotal}
              aria-valuenow={catalogOwned}
            >
              <div
                className="h-full bg-lira-accent transition-[width]"
                style={{ width: `${catalogTotal ? Math.round((catalogOwned / catalogTotal) * 100) : 0}%` }}
              />
            </div>

            <div role="group" aria-label="Filtrar catálogo por rank" className="mt-3 flex flex-wrap gap-1">
              {([
                { id: 'all', label: 'Todas' },
                { id: 'missing', label: 'Faltantes' },
                ...POKEMON_RANK_ORDER.map((rank) => ({ id: rank as CatalogFilter, label: POKEMON_RANK_LABELS[rank] })),
              ] as { id: CatalogFilter; label: string }[]).map((option) => (
                <Button
                  key={option.id}
                  type="button"
                  size="xs"
                  variant={filter === option.id ? 'primary' : 'quiet'}
                  aria-pressed={filter === option.id}
                  onClick={() => setFilter(option.id)}
                >
                  {option.label}
                </Button>
              ))}
            </div>

            {catalogLoading && (
              <p className="mt-3 flex items-center gap-2 text-xs text-lira-muted" role="status">
                <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />
                Carregando o catálogo…
              </p>
            )}
            {catalogFailed && (
              <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-lira-error" role="alert">
                <span>Não foi possível carregar parte do catálogo. Suas cartas salvas continuam abaixo.</span>
                <Button
                  type="button"
                  size="sm"
                  variant="quiet"
                  onClick={() => catalogPacks.forEach((pack) => ensureCatalog(pack.setId))}
                >
                  <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                  Tentar de novo
                </Button>
              </div>
            )}

            {visibleEntries.length === 0 && !catalogLoading ? (
              <p className="mt-4 text-center text-xs text-lira-muted">
                {filter === 'missing'
                  ? 'Nada faltando aqui. Coleção completa neste filtro!'
                  : 'Nenhuma carta aqui ainda. Abra boosters na aba Boosters para começar a coleção.'}
              </p>
            ) : (
              <ul className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-8">
                {visibleEntries.map(({ card, count, pack }) => (
                  <li key={card.id}>
                    {count > 0 ? (
                      <button
                        type="button"
                        onClick={() => setSelected({ card, count, pack })}
                        aria-label={`Ampliar carta ${card.name}, rank ${POKEMON_RANK_LABELS[card.rank]}, pack ${pack.name}, ${count} na coleção`}
                        className={`relative block w-full rounded-[10px] border-2 bg-lira-panel p-1 text-left transition-colors hover:border-lira-accent focus-visible:outline focus-visible:outline-2 focus-visible:outline-lira-accent ${RANK_RING[card.rank]}`}
                      >
                        <CardImage card={card} quality="low" />
                        {count > 1 && (
                          <span className="absolute right-1.5 top-1.5 rounded-full bg-lira-ground/85 px-1.5 py-0.5 text-[10px] font-bold text-lira-ink">
                            ×{count}
                          </span>
                        )}
                        <span className="mt-1 block truncate px-0.5 text-[10px] font-semibold text-lira-ink" title={card.name}>
                          #{card.localId} {card.name}
                        </span>
                        <span className={`block truncate px-0.5 text-[9px] font-bold ${RANK_TEXT[card.rank]}`}>
                          {POKEMON_RANK_LABELS[card.rank]}
                          {catalogPackId === 'all' ? ` · ${pack.name}` : ''}
                        </span>
                      </button>
                    ) : (
                      <div
                        aria-label={`Carta ${card.localId} do pack ${pack.name} ainda não obtida`}
                        className="rounded-[10px] border-2 border-dashed border-lira-quiet bg-lira-surface/40 p-1"
                      >
                        <div className="relative aspect-[63/88] w-full">
                          <PokemonCardBack className="absolute inset-0 h-full w-full opacity-40 saturate-50" />
                          <span className="absolute inset-0 flex items-center justify-center text-sm font-bold text-white drop-shadow-[0_1px_3px_rgba(0,0,0,0.9)]">
                            ???
                          </span>
                        </div>
                        <span className="mt-1 block px-0.5 text-[10px] font-semibold text-lira-muted">
                          #{card.localId}
                        </span>
                        <span className="block truncate px-0.5 text-[9px] font-semibold text-lira-muted">
                          {catalogPackId === 'all' ? pack.name : ' '}
                        </span>
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

        {selected && (
          <Dialog open onOpenChange={(open) => { if (!open) setSelected(null) }}>
            <DialogContent
              aria-describedby={undefined}
              className="z-[127] w-[calc(100vw-1rem)] max-w-sm"
              overlayClassName="z-[126]"
            >
              <DialogTitle className="pr-10">
                #{selected.card.localId} {selected.card.name}
              </DialogTitle>
              <p className={`mt-1 text-xs font-bold ${RANK_TEXT[selected.card.rank]}`}>
                Rank {POKEMON_RANK_LABELS[selected.card.rank]} · {selected.card.rarity} · pack {selected.pack.name} · {selected.count} na coleção
              </p>
              <div className="mt-3">
                <CardImage card={selected.card} quality="high" />
              </div>
            </DialogContent>
          </Dialog>
        )}
      </DialogContent>
    </Dialog>
  )
}
