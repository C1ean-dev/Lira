import React, { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import { Coins, LoaderCircle, PackageOpen, RefreshCw, Sparkles } from 'lucide-react'
import { Button, Dialog, DialogContent, DialogDescription, DialogTitle } from '../ui'
import { useGameStore } from '../../store/useGameStore'
import { getPlayerUserId } from '../../utils/userId'
import { getDigibotStateVersion, subscribeDigibotState } from '../../services/bots/digimonStore'
import {
  POKEMON_SET_NAME,
  POKEMON_SET_SERIES,
  POKEMON_TIER_LABELS,
  POKEMON_TIER_ORDER,
  loadPokemonCatalog,
  pokemonCardImageUrl,
  type PokemonCard,
  type PokemonCardTier,
  type PokemonCatalog,
} from '../../services/pokemon/pokemonCatalog'
import {
  POKEMON_BOOSTER_PRICE_BITS,
  POKEMON_BOOSTER_SIZE,
  POKEMON_PITY_BOOSTERS,
  POKEMON_TIER_WEIGHTS,
} from '../../services/pokemon/pokemonGacha'
import {
  PokemonInsufficientBitsError,
  getPokemonBitsBalance,
  loadPokemonCollection,
  openPokemonBooster,
  type PokemonBoosterCardResult,
  type PokemonCollection,
} from '../../services/pokemon/pokemonCollection'
import { PokemonCardIcon } from './PokemonCardIcon'

const TIER_RING: Record<PokemonCardTier, string> = {
  common: 'border-lira-quiet',
  uncommon: 'border-emerald-400/70',
  rare: 'border-sky-400/80',
  ultra: 'border-fuchsia-400/80',
  secret: 'border-amber-300',
}

const TIER_TEXT: Record<PokemonCardTier, string> = {
  common: 'text-lira-muted',
  uncommon: 'text-emerald-400',
  rare: 'text-sky-400',
  ultra: 'text-fuchsia-400',
  secret: 'text-amber-300',
}

type AlbumFilter = 'all' | 'missing' | PokemonCardTier

interface AlbumEntry {
  card: PokemonCard
  count: number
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

export function PokemonCardsModal({ onClose }: { onClose: () => void }) {
  const localPlayer = useGameStore((s) => s.localPlayer)
  const userId = getPlayerUserId(localPlayer)
  const playerName = localPlayer.name || 'Treinador'

  // Saldo de Bits ao vivo (cai 1/min em chamada de voz).
  useSyncExternalStore(subscribeDigibotState, getDigibotStateVersion, getDigibotStateVersion)
  const balance = getPokemonBitsBalance(userId)

  const [collection, setCollection] = useState<PokemonCollection>(() => loadPokemonCollection(userId))
  const [catalog, setCatalog] = useState<PokemonCatalog | null>(null)
  const [catalogError, setCatalogError] = useState(false)
  const [loadingCatalog, setLoadingCatalog] = useState(true)
  const [opening, setOpening] = useState(false)
  const [openError, setOpenError] = useState<string | null>(null)
  const [reveal, setReveal] = useState<PokemonBoosterCardResult[] | null>(null)
  const [filter, setFilter] = useState<AlbumFilter>('all')
  const [selected, setSelected] = useState<AlbumEntry | null>(null)

  const fetchCatalog = useCallback(async () => {
    setLoadingCatalog(true)
    setCatalogError(false)
    try {
      setCatalog(await loadPokemonCatalog())
    } catch {
      setCatalogError(true)
    } finally {
      setLoadingCatalog(false)
    }
  }, [])

  useEffect(() => {
    void fetchCatalog()
  }, [fetchCatalog])

  useEffect(() => {
    setCollection(loadPokemonCollection(userId))
    setReveal(null)
  }, [userId])

  const ownedCount = Object.keys(collection.cards).length
  const totalCount = catalog?.cards.length ?? null
  const missingBits = Math.max(0, POKEMON_BOOSTER_PRICE_BITS - balance)
  const canOpen = !!catalog && !opening && missingBits === 0

  const albumEntries = useMemo<AlbumEntry[]>(() => {
    if (catalog) {
      return catalog.cards.map((card) => ({ card, count: collection.cards[card.id]?.count ?? 0 }))
    }
    // Offline sem catálogo: álbum a partir dos snapshots salvos.
    return Object.entries(collection.cards)
      .map(([id, saved]) => ({
        card: { id, localId: saved.localId, name: saved.name, rarity: saved.rarity, tier: saved.tier, image: saved.image },
        count: saved.count,
      }))
      .sort((a, b) => Number.parseInt(a.card.localId, 10) - Number.parseInt(b.card.localId, 10))
  }, [catalog, collection])

  const visibleEntries = albumEntries.filter((entry) => {
    if (filter === 'all') return true
    if (filter === 'missing') return entry.count === 0
    return entry.card.tier === filter
  })

  const handleOpenBooster = async () => {
    if (!catalog || opening) return
    setOpening(true)
    setOpenError(null)
    try {
      const result = await openPokemonBooster({
        userId,
        playerName,
        catalogCards: catalog.cards,
      })
      setCollection(result.collection)
      setReveal(result.cards)
    } catch (error) {
      if (error instanceof PokemonInsufficientBitsError) {
        setOpenError(`Faltam ${error.missingBits} Bits para abrir o booster.`)
      } else {
        setOpenError('Não foi possível abrir o booster agora. Tente de novo.')
      }
    } finally {
      setOpening(false)
    }
  }

  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose() }}>
      <DialogContent
        className="z-[125] flex h-[min(900px,94dvh)] w-[calc(100vw-1rem)] max-w-5xl flex-col overflow-hidden p-0"
        overlayClassName="z-[124]"
      >
        <header className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-lira-rule px-4 py-3 pr-14">
          <div className="flex items-center gap-2.5">
            <PokemonCardIcon className="h-7 w-7 text-lira-ink" />
            <div>
              <DialogTitle>Cartas Pokémon</DialogTitle>
              <DialogDescription className="text-xs text-lira-muted">
                Coleção {POKEMON_SET_SERIES} — {POKEMON_SET_NAME}
                {totalCount ? ` · ${ownedCount}/${totalCount} cartas` : ` · ${ownedCount} cartas`}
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
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3">
          <section aria-label="Booster de cartas" className="rounded-[12px] border border-lira-rule bg-lira-surface/60 p-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <h3 className="flex items-center gap-2 text-sm font-bold text-lira-ink">
                  <PackageOpen className="h-4 w-4 text-lira-accent" aria-hidden="true" />
                  Booster {POKEMON_SET_NAME} — {POKEMON_BOOSTER_SIZE} cartas
                </h3>
                <p className="mt-1 text-xs text-lira-muted">
                  Última carta garantida rara ou melhor. Ganhe 1 Bit por minuto em chamada de voz.
                </p>
                <p className="mt-1 text-[11px] text-lira-muted">
                  {POKEMON_TIER_ORDER.map((tier) => `${POKEMON_TIER_LABELS[tier]} ${Math.round(POKEMON_TIER_WEIGHTS[tier] * 100)}%`).join(' · ')}
                  {' · '}duplicata vira Bits
                </p>
                <p className="mt-1 text-[11px] text-lira-muted" aria-label={`Garantia de ultra rara: ${Math.min(collection.pityCounter, POKEMON_PITY_BOOSTERS)} de ${POKEMON_PITY_BOOSTERS} boosters`}>
                  Garantia ultra rara: {Math.min(collection.pityCounter, POKEMON_PITY_BOOSTERS)}/{POKEMON_PITY_BOOSTERS} boosters
                  {collection.boostersOpened > 0 && ` · ${collection.boostersOpened} abertos`}
                </p>
              </div>
              <div className="flex flex-col items-stretch gap-1.5">
                <Button
                  type="button"
                  size="lg"
                  disabled={!canOpen}
                  onClick={() => void handleOpenBooster()}
                  aria-label={`Abrir booster por ${POKEMON_BOOSTER_PRICE_BITS} Bits`}
                >
                  {opening ? (
                    <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <Sparkles className="h-4 w-4" aria-hidden="true" />
                  )}
                  Abrir booster · {POKEMON_BOOSTER_PRICE_BITS} Bits
                </Button>
                {missingBits > 0 && (
                  <p className="text-center text-[11px] text-lira-muted">
                    Faltam {missingBits} Bits (≈{missingBits} min de chamada)
                  </p>
                )}
              </div>
            </div>

            {loadingCatalog && (
              <p className="mt-3 flex items-center gap-2 text-xs text-lira-muted" role="status">
                <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />
                Carregando o catálogo de cartas…
              </p>
            )}
            {catalogError && !catalog && (
              <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-lira-error" role="alert">
                <span>Não foi possível carregar o catálogo. Seu álbum salvo continua abaixo.</span>
                <Button type="button" size="sm" variant="quiet" onClick={() => void fetchCatalog()}>
                  <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                  Tentar de novo
                </Button>
              </div>
            )}
            {openError && (
              <p className="mt-3 text-xs text-lira-error" role="alert">{openError}</p>
            )}

            {reveal && (
              <div aria-label="Cartas do booster" className="mt-4 grid grid-cols-3 gap-2 sm:grid-cols-5">
                {reveal.map((result, index) => (
                  <figure
                    key={`${result.card.id}-${index}`}
                    className={`animate-pokemon-card-reveal rounded-[10px] border-2 bg-lira-panel p-1.5 ${TIER_RING[result.card.tier]}`}
                    style={{ animationDelay: `${index * 140}ms` }}
                  >
                    <CardImage card={result.card} quality="low" />
                    <figcaption className="mt-1.5 space-y-0.5 text-center">
                      <span className="block truncate text-[11px] font-bold text-lira-ink" title={result.card.name}>
                        {result.card.name}
                      </span>
                      <span className={`block text-[10px] font-semibold ${TIER_TEXT[result.card.tier]}`}>
                        {POKEMON_TIER_LABELS[result.card.tier]}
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
                    </figcaption>
                  </figure>
                ))}
              </div>
            )}
          </section>

          <section aria-label="Álbum de cartas" className="mt-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-lira-ink">
                Álbum{totalCount ? ` — ${ownedCount}/${totalCount}` : ''}
              </h3>
              <div role="group" aria-label="Filtrar álbum" className="flex flex-wrap gap-1">
                {([
                  { id: 'all', label: 'Todas' },
                  { id: 'missing', label: 'Faltantes' },
                  ...POKEMON_TIER_ORDER.map((tier) => ({ id: tier as AlbumFilter, label: POKEMON_TIER_LABELS[tier] })),
                ] as { id: AlbumFilter; label: string }[]).map((option) => (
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
            </div>

            {totalCount !== null && (
              <div
                className="mt-2 h-2 overflow-hidden rounded-full bg-lira-surface"
                role="progressbar"
                aria-label="Progresso da coleção"
                aria-valuemin={0}
                aria-valuemax={totalCount}
                aria-valuenow={ownedCount}
              >
                <div
                  className="h-full bg-lira-accent transition-[width]"
                  style={{ width: `${Math.round((ownedCount / totalCount) * 100)}%` }}
                />
              </div>
            )}

            {visibleEntries.length === 0 ? (
              <p className="mt-4 text-center text-xs text-lira-muted">
                {filter === 'missing' && catalog
                  ? 'Coleção completa! Nenhuma carta faltando.'
                  : 'Nenhuma carta aqui ainda. Abra um booster para começar a coleção.'}
              </p>
            ) : (
              <ul className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-8">
                {visibleEntries.map(({ card, count }) => (
                  <li key={card.id}>
                    {count > 0 ? (
                      <button
                        type="button"
                        onClick={() => setSelected({ card, count })}
                        aria-label={`Ampliar carta ${card.name}, ${POKEMON_TIER_LABELS[card.tier]}, ${count} na coleção`}
                        className={`relative block w-full rounded-[10px] border-2 bg-lira-panel p-1 text-left transition-colors hover:border-lira-accent focus-visible:outline focus-visible:outline-2 focus-visible:outline-lira-accent ${TIER_RING[card.tier]}`}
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
                      </button>
                    ) : (
                      <div
                        aria-label={`Carta ${card.localId} ainda não obtida`}
                        className="rounded-[10px] border-2 border-dashed border-lira-quiet bg-lira-surface/40 p-1"
                      >
                        <div className="flex aspect-[63/88] w-full flex-col items-center justify-center gap-1 rounded-[8px] text-lira-muted">
                          <PokemonCardIcon className="h-8 w-8 opacity-40" />
                          <span className="text-sm font-bold">???</span>
                        </div>
                        <span className="mt-1 block px-0.5 text-[10px] font-semibold text-lira-muted">
                          #{card.localId}
                        </span>
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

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
              <p className={`mt-1 text-xs font-semibold ${TIER_TEXT[selected.card.tier]}`}>
                {selected.card.rarity} · {selected.count} na coleção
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
