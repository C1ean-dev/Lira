import React, { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { BookOpen, Coins, LoaderCircle, PackageOpen, RefreshCw, Sparkles } from 'lucide-react'
import { Button, Dialog, DialogContent, DialogDescription, DialogTitle } from '../ui'
import { useGameStore } from '../../store/useGameStore'
import { getPlayerUserId } from '../../utils/userId'
import { getDigibotStateVersion, subscribeDigibotState } from '../../services/bots/digimonStore'
import {
  POKEMON_PACKS,
  POKEMON_RANK_LABELS,
  POKEMON_RANK_ORDER,
  POKEMON_TOTAL_CARDS,
  getPokemonPack,
  loadPokemonCatalog,
  pokemonCardImageUrl,
  pokemonPackLogoUrl,
  type PokemonCard,
  type PokemonCardRank,
  type PokemonCatalog,
  type PokemonPack,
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
  legendary: 'border-amber-300',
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
  const [reveal, setReveal] = useState<{ pack: PokemonPack; cards: PokemonBoosterCardResult[] } | null>(null)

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
  }, [userId])

  const selectedCatalog = catalogs[selectedPackId]
  const missingBits = Math.max(0, selectedPack.priceBits - balance)
  const canOpen = !!selectedCatalog && !opening && missingBits === 0

  const handleSelectPack = (setId: string) => {
    setSelectedPackId(setId)
    setReveal(null)
    setOpenError(null)
  }

  const handleOpenBooster = async () => {
    if (!selectedCatalog || opening) return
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
      setReveal({ pack: result.pack, cards: result.cards })
    } catch (error) {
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
                return (
                  <button
                    key={pack.setId}
                    type="button"
                    aria-pressed={isSelected}
                    aria-label={`Pack ${pack.name}, ${owned} de ${pack.totalCards} cartas, ${pack.priceBits} Bits`}
                    onClick={() => handleSelectPack(pack.setId)}
                    className={`rounded-[12px] border-2 p-3 text-left transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-lira-accent ${
                      isSelected ? 'border-lira-accent' : 'border-lira-quiet hover:border-lira-accent/60'
                    }`}
                    style={{ background: PACK_GRADIENT[pack.setId] }}
                  >
                    <img
                      src={pokemonPackLogoUrl(pack)}
                      alt={`Logo ${pack.name}`}
                      loading="lazy"
                      className="h-10 max-w-full object-contain object-left drop-shadow"
                    />
                    <span className="mt-2 block text-sm font-bold text-lira-ink">{pack.name}</span>
                    <span className="block text-[11px] text-lira-muted">
                      {pack.series} · {pack.tagline}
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
                    {opening ? (
                      <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />
                    ) : (
                      <Sparkles className="h-4 w-4" aria-hidden="true" />
                    )}
                    Abrir booster · {selectedPack.priceBits} Bits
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

              {reveal && (
                <div aria-label={`Cartas do booster ${reveal.pack.name}`} className="mt-4 grid grid-cols-3 gap-2 sm:grid-cols-5">
                  {reveal.cards.map((result, index) => (
                    <figure
                      key={`${result.card.id}-${index}`}
                      className={`animate-pokemon-card-reveal rounded-[10px] border-2 bg-lira-panel p-1.5 ${RANK_RING[result.card.rank]}`}
                      style={{ animationDelay: `${index * 140}ms` }}
                    >
                      <CardImage card={result.card} quality="low" />
                      <figcaption className="mt-1.5 space-y-0.5 text-center">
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
                      </figcaption>
                    </figure>
                  ))}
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
                        <div className="flex aspect-[63/88] w-full flex-col items-center justify-center gap-1 rounded-[8px] text-lira-muted">
                          <PokemonCardIcon className="h-8 w-8 opacity-40" />
                          <span className="text-sm font-bold">???</span>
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
