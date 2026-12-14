import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Coins, LoaderCircle, RefreshCw, Search, Store, Tag, UserRound } from 'lucide-react'
import { Button } from '../ui'
import { accountSyncAvailable, getAccountOwnerId, useAccountSync } from '../../services/accountSync'
import {
  POKEMON_PACKS,
  POKEMON_RANK_LABELS,
  POKEMON_RANK_ORDER,
  POKEMON_TOTAL_CARDS,
  getPokemonPack,
  type PokemonCard,
  type PokemonCardRank,
  type PokemonCatalog,
} from '../../services/pokemon/pokemonCatalog'
import {
  PokemonInsufficientBitsError,
  loadPokemonCollection,
  type PokemonCollection,
} from '../../services/pokemon/pokemonCollection'
import {
  POKEMON_MARKET_LISTING_DAYS,
  POKEMON_MARKET_MAX_ACTIVE_LISTINGS,
  POKEMON_MARKET_MAX_PRICE,
  POKEMON_MARKET_PRICES,
  PokemonDailyShowcaseError,
  buyDailyShowcaseCard,
  buyPokemonMarketListing,
  cancelPokemonMarketListing,
  claimExpiredPokemonMarketListings,
  createSupabasePokemonMarketApi,
  filterPokemonMarketListings,
  getDailyShowcase,
  publishPokemonMarketListing,
  toPokemonMarketError,
  type PokemonDailyShowcase,
  type PokemonMarketApi,
  type PokemonMarketListing,
  type PokemonMarketSort,
} from '../../services/pokemon/pokemonMarket'
import { CardImage, RANK_GLOW, RANK_RING, RANK_TEXT } from './PokemonCardVisuals'
import { POKEMON_PAGE_SIZE, PokemonPagination } from './PokemonPagination'

export interface PokemonMarketTabProps {
  userId: string
  playerName: string
  balance: number
  collection: PokemonCollection
  catalogs: Record<string, PokemonCatalog>
  catalogsLoading: boolean
  catalogsFailed: boolean
  onEnsureCatalogs: () => void
  onCollectionChange: (collection: PokemonCollection) => void
  /** Injetável para testes; por padrão usa a conta Supabase. */
  marketApi?: PokemonMarketApi
}

function listingCard(listing: PokemonMarketListing): PokemonCard {
  return {
    id: listing.cardId,
    setId: listing.setId,
    localId: listing.localId,
    name: listing.cardName,
    rarity: listing.rarity,
    rank: listing.rank,
    image: listing.image,
  }
}

function timeRemainingLabel(expiresAt: string, now: number): string {
  const ms = new Date(expiresAt).getTime() - now
  if (!Number.isFinite(ms) || ms <= 0) return 'expirado'
  const hours = Math.floor(ms / 3_600_000)
  if (hours >= 48) return `${Math.floor(hours / 24)} dias restantes`
  if (hours >= 1) return `${hours}h restantes`
  return `${Math.max(1, Math.floor(ms / 60_000))}min restantes`
}

function hoursUntilMidnight(now: Date): number {
  const midnight = new Date(now)
  midnight.setHours(24, 0, 0, 0)
  return Math.max(1, Math.ceil((midnight.getTime() - now.getTime()) / 3_600_000))
}

export function PokemonMarketTab({
  userId,
  playerName,
  balance,
  collection,
  catalogs,
  catalogsLoading,
  catalogsFailed,
  onEnsureCatalogs,
  onCollectionChange,
  marketApi,
}: PokemonMarketTabProps) {
  const accountEmail = useAccountSync((state) => state.email)
  const accountStatus = useAccountSync((state) => state.status)
  const ownerId = getAccountOwnerId()
  const loggedIn = !!ownerId && !!accountEmail

  const [showcase, setShowcase] = useState<PokemonDailyShowcase | null>(null)
  const [buyingShowcaseId, setBuyingShowcaseId] = useState<string | null>(null)

  const [listings, setListings] = useState<PokemonMarketListing[]>([])
  const [listingsLoading, setListingsLoading] = useState(false)
  const [listingsError, setListingsError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  const [busyListingId, setBusyListingId] = useState<string | null>(null)
  const [confirmBuy, setConfirmBuy] = useState<PokemonMarketListing | null>(null)

  const [query, setQuery] = useState('')
  const [packFilter, setPackFilter] = useState('all')
  const [rankFilter, setRankFilter] = useState<PokemonCardRank | 'all'>('all')
  const [sort, setSort] = useState<PokemonMarketSort>('recent')

  const [listingsPage, setListingsPage] = useState(1)
  // Grade de vender: revela de 48 em 48 em vez de montar a coleção
  // inteira (até 631 cartas) de uma vez.
  const [sellVisibleCount, setSellVisibleCount] = useState(48)

  const [sellCardId, setSellCardId] = useState<string | null>(null)
  const [sellPrice, setSellPrice] = useState('')
  const [publishing, setPublishing] = useState(false)

  const apiRef = useRef<PokemonMarketApi | null>(null)
  const getApi = useCallback((): PokemonMarketApi => {
    if (marketApi) return marketApi
    apiRef.current ??= createSupabasePokemonMarketApi()
    return apiRef.current
  }, [marketApi])

  const allCards = useMemo(
    () => POKEMON_PACKS.flatMap((pack) => catalogs[pack.setId]?.cards ?? []),
    [catalogs],
  )
  const allCatalogsReady = POKEMON_PACKS.every((pack) => catalogs[pack.setId])

  useEffect(() => {
    onEnsureCatalogs()
  }, [onEnsureCatalogs])

  // Vitrine do dia: monta quando os catálogos chegam (a seleção fica
  // salva no aparelho, então reabrir mostra as mesmas cartas). Espera
  // os 3 packs — montar com o primeiro que carregar enviesaria a
  // seleção do dia inteiro para um pack só. Se algum pack falhar,
  // monta com os que houver.
  useEffect(() => {
    if (!allCards.length) return
    if (!allCatalogsReady && !catalogsFailed) return
    setShowcase((current) => {
      const next = getDailyShowcase({ userId, allCards, collection })
      if (
        current &&
        current.date === next.date &&
        current.cards.map((card) => card.id).join() === next.cards.map((card) => card.id).join() &&
        current.boughtCardIds.join() === next.boughtCardIds.join()
      ) {
        return current
      }
      return next
    })
    // A coleção entra só na montagem do dia; comprar não remonta a vitrine.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [allCards, allCatalogsReady, catalogsFailed, userId])

  const refreshCollection = useCallback(() => {
    onCollectionChange(loadPokemonCollection(userId))
  }, [onCollectionChange, userId])

  const loadListings = useCallback(
    async (withClaim: boolean) => {
      if (!loggedIn) return
      setListingsLoading(true)
      setListingsError(null)
      try {
        const api = getApi()
        if (withClaim) {
          try {
            const { claimed } = await claimExpiredPokemonMarketListings(api)
            if (claimed > 0) {
              refreshCollection()
              setNotice(
                claimed === 1
                  ? '1 anúncio expirado: a carta voltou para a sua coleção.'
                  : `${claimed} anúncios expirados: as cartas voltaram para a sua coleção.`,
              )
            }
          } catch (error) {
            // Claim falhar (ex.: sync pendente) não esconde a vitrine.
            setActionError(toPokemonMarketError(error).message)
          }
        }
        setListings(await api.listListings())
      } catch (error) {
        setListingsError(toPokemonMarketError(error).message)
      } finally {
        setListingsLoading(false)
      }
    },
    [getApi, loggedIn, refreshCollection],
  )

  // Ao abrir o mercado logado: devolve expirados e carrega os anúncios.
  const claimedForOwnerRef = useRef<string | null>(null)
  useEffect(() => {
    if (!loggedIn || !ownerId) return
    const withClaim = claimedForOwnerRef.current !== ownerId
    claimedForOwnerRef.current = ownerId
    void loadListings(withClaim)
  }, [loadListings, loggedIn, ownerId])

  const now = Date.now()
  const activeListings = listings.filter(
    (listing) => listing.status === 'active' && new Date(listing.expiresAt).getTime() > now,
  )
  const otherListings = filterPokemonMarketListings(
    activeListings.filter((listing) => listing.sellerId !== ownerId),
    { query, packId: packFilter, rank: rankFilter, sort },
  )
  // Anúncios paginados como o catálogo: só a página atual no DOM.
  const listingsTotalPages = Math.max(1, Math.ceil(otherListings.length / POKEMON_PAGE_SIZE))
  const listingsCurrentPage = Math.min(listingsPage, listingsTotalPages)
  const listingsPageItems = otherListings.slice(
    (listingsCurrentPage - 1) * POKEMON_PAGE_SIZE,
    listingsCurrentPage * POKEMON_PAGE_SIZE,
  )

  const myListings = listings
    .filter((listing) => listing.sellerId === ownerId && listing.status === 'active')
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))

  const sellableCards = useMemo(
    () =>
      Object.entries(collection.cards)
        .map(([id, card]) => ({ id, ...card }))
        .sort((a, b) => {
          const duplicates = Number(b.count > 1) - Number(a.count > 1)
          if (duplicates) return duplicates
          const rank = POKEMON_RANK_ORDER.indexOf(b.rank) - POKEMON_RANK_ORDER.indexOf(a.rank)
          return rank || a.name.localeCompare(b.name)
        }),
    [collection],
  )
  const sellCard = sellableCards.find((card) => card.id === sellCardId) ?? null

  const handleBuyShowcase = async (card: PokemonCard) => {
    if (buyingShowcaseId) return
    setBuyingShowcaseId(card.id)
    setActionError(null)
    setNotice(null)
    try {
      const result = await buyDailyShowcaseCard({ userId, playerName, card })
      onCollectionChange(result.collection)
      setShowcase((current) =>
        current ? { ...current, boughtCardIds: [...current.boughtCardIds, card.id] } : current,
      )
      setNotice(`${card.name} comprada por ${result.priceBits} Bits e adicionada à coleção!`)
    } catch (error) {
      if (error instanceof PokemonInsufficientBitsError) {
        setActionError(
          `Faltam ${error.missingBits} Bits para comprar ${card.name} (≈${error.missingBits} min de chamada).`,
        )
      } else if (error instanceof PokemonDailyShowcaseError) {
        setActionError(error.message)
      } else {
        setActionError('Não foi possível comprar agora. Tente de novo.')
      }
    } finally {
      setBuyingShowcaseId(null)
    }
  }

  const handleBuyListing = async (listing: PokemonMarketListing) => {
    if (busyListingId) return
    setBusyListingId(listing.id)
    setActionError(null)
    setNotice(null)
    try {
      const { refreshed } = await buyPokemonMarketListing(getApi(), listing.id)
      setConfirmBuy(null)
      refreshCollection()
      setNotice(
        refreshed
          ? `${listing.cardName} comprada por ${listing.price} Bits de ${listing.sellerName}!`
          : `${listing.cardName} comprada por ${listing.price} Bits! A coleção atualiza no próximo sync da conta.`,
      )
      await loadListings(false)
    } catch (error) {
      setActionError(toPokemonMarketError(error).message)
      await loadListings(false)
    } finally {
      setBusyListingId(null)
    }
  }

  const handlePublish = async () => {
    if (!sellCard || publishing) return
    const price = Number.parseInt(sellPrice, 10)
    setPublishing(true)
    setActionError(null)
    setNotice(null)
    try {
      const { refreshed } = await publishPokemonMarketListing(getApi(), {
        cardId: sellCard.id,
        price,
        sellerName: playerName,
      })
      setSellCardId(null)
      setSellPrice('')
      refreshCollection()
      setNotice(
        refreshed
          ? `${sellCard.name} anunciada por ${price} Bits. Ela sai do álbum enquanto estiver à venda (expira em ${POKEMON_MARKET_LISTING_DAYS} dias).`
          : `${sellCard.name} anunciada por ${price} Bits. O álbum atualiza no próximo sync da conta.`,
      )
      await loadListings(false)
    } catch (error) {
      setActionError(toPokemonMarketError(error).message)
    } finally {
      setPublishing(false)
    }
  }

  const handleCancel = async (listing: PokemonMarketListing) => {
    if (busyListingId) return
    setBusyListingId(listing.id)
    setActionError(null)
    setNotice(null)
    try {
      await cancelPokemonMarketListing(getApi(), listing.id)
      refreshCollection()
      setNotice(`Anúncio de ${listing.cardName} cancelado: a carta voltou para a coleção.`)
      await loadListings(false)
    } catch (error) {
      setActionError(toPokemonMarketError(error).message)
      await loadListings(false)
    } finally {
      setBusyListingId(null)
    }
  }

  const ownedTotal = Object.keys(collection.cards).length
  const collectionComplete = ownedTotal >= POKEMON_TOTAL_CARDS

  return (
    <div className="space-y-5">
      {notice && (
        <p className="rounded-[10px] border border-emerald-400/50 bg-emerald-400/10 px-3 py-2 text-xs font-semibold text-lira-ink" role="status">
          {notice}
        </p>
      )}
      {actionError && (
        <p className="rounded-[10px] border border-lira-error/50 bg-lira-error/10 px-3 py-2 text-xs font-semibold text-lira-error" role="alert">
          {actionError}
        </p>
      )}

      <section aria-label="Vitrine do dia">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h3 className="flex items-center gap-2 text-sm font-bold text-lira-ink">
            <Store className="h-4 w-4 text-lira-accent" aria-hidden="true" />
            Vitrine do dia
          </h3>
          <p className="text-[11px] text-lira-muted">
            Cartas que você ainda não tem · renova amanhã à meia-noite (em ~{hoursUntilMidnight(new Date())}h)
          </p>
        </div>

        {!allCatalogsReady && catalogsLoading && (
          <p className="mt-3 flex items-center gap-2 text-xs text-lira-muted" role="status">
            <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />
            Montando a vitrine de hoje…
          </p>
        )}
        {!allCards.length && catalogsFailed && !catalogsLoading && (
          <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-lira-error" role="alert">
            <span>Não foi possível carregar os packs para montar a vitrine.</span>
            <Button type="button" size="sm" variant="quiet" onClick={onEnsureCatalogs}>
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              Tentar de novo
            </Button>
          </div>
        )}
        {showcase && showcase.cards.length === 0 && (
          <p className="mt-3 rounded-[10px] border border-lira-rule bg-lira-surface/60 px-3 py-3 text-center text-xs font-semibold text-lira-ink">
            {collectionComplete
              ? 'Coleção completa! Você já tem todas as cartas — a vitrine não tem o que oferecer. Parabéns!'
              : 'Nenhuma carta faltante para a vitrine de hoje.'}
          </p>
        )}
        {showcase && showcase.cards.length > 0 && (
          <ul className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-6" aria-label="Cartas da vitrine do dia">
            {showcase.cards.map((card) => {
              const price = POKEMON_MARKET_PRICES[card.rank]
              const bought = showcase.boughtCardIds.includes(card.id)
              const missing = Math.max(0, price - balance)
              const glow = RANK_GLOW[card.rank]
              return (
                <li
                  key={card.id}
                  className={`rounded-[10px] border-2 bg-lira-panel p-1.5 ${RANK_RING[card.rank]}`}
                  style={
                    card.rank === 'legendary' || card.rank === 'exotic'
                      ? { boxShadow: `0 0 ${glow.blurPx / 2}px rgba(${glow.rgb}, ${glow.alpha})` }
                      : undefined
                  }
                >
                  <div className="relative">
                    <CardImage card={card} quality="low" />
                    {bought && (
                      <span className="absolute inset-0 flex items-center justify-center rounded-[8px] bg-lira-ground/70 text-[11px] font-black tracking-wide text-lira-ink">
                        ESGOTADA
                      </span>
                    )}
                  </div>
                  <span className="mt-1 block truncate text-[11px] font-bold text-lira-ink" title={card.name}>
                    {card.name}
                  </span>
                  <span className={`block truncate text-[9px] font-bold ${RANK_TEXT[card.rank]}`}>
                    {POKEMON_RANK_LABELS[card.rank]} · {getPokemonPack(card.setId)?.name}
                  </span>
                  <Button
                    type="button"
                    size="xs"
                    className="mt-1.5 w-full"
                    disabled={bought || buyingShowcaseId !== null || missing > 0}
                    onClick={() => void handleBuyShowcase(card)}
                    aria-label={
                      bought
                        ? `${card.name} esgotada na vitrine de hoje`
                        : `Comprar ${card.name} da vitrine por ${price} Bits`
                    }
                  >
                    {buyingShowcaseId === card.id ? (
                      <LoaderCircle className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                    ) : (
                      <Coins className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                    {bought ? 'Comprada' : `${price} Bits`}
                  </Button>
                  {!bought && missing > 0 && (
                    <span className="mt-1 block text-center text-[9px] text-lira-muted">
                      faltam {missing} Bits
                    </span>
                  )}
                </li>
              )
            })}
          </ul>
        )}
      </section>

      <section aria-label="Anúncios dos usuários">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h3 className="flex items-center gap-2 text-sm font-bold text-lira-ink">
            <Tag className="h-4 w-4 text-lira-accent" aria-hidden="true" />
            Anúncios dos usuários
          </h3>
          {loggedIn && (
            <Button
              type="button"
              size="xs"
              variant="quiet"
              disabled={listingsLoading}
              onClick={() => void loadListings(false)}
              aria-label="Atualizar anúncios"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${listingsLoading ? 'animate-spin' : ''}`} aria-hidden="true" />
              Atualizar
            </Button>
          )}
        </div>

        {!accountSyncAvailable ? (
          <p className="mt-3 rounded-[10px] border border-lira-rule bg-lira-surface/60 px-3 py-3 text-xs text-lira-muted">
            Anúncios entre usuários não estão disponíveis nesta versão. A vitrine do dia funciona normalmente.
          </p>
        ) : !loggedIn ? (
          <div className="mt-3 rounded-[10px] border border-lira-rule bg-lira-surface/60 px-3 py-3 text-xs text-lira-muted">
            <p className="flex items-center gap-2 font-semibold text-lira-ink">
              <UserRound className="h-4 w-4 text-lira-accent" aria-hidden="true" />
              Entre na sua conta para comprar e vender com outros usuários
            </p>
            <p className="mt-1">
              {accountStatus === 'starting'
                ? 'Verificando sua conta…'
                : 'A conta fica em Configurações → Conta. Com ela, sua coleção e seus Bits sincronizam e os anúncios usam escrow: a carta sai do álbum do vendedor e só troca de mãos no pagamento.'}
            </p>
          </div>
        ) : (
          <>
            <div className="mt-3 flex flex-wrap items-center gap-1.5">
              <label className="relative min-w-[160px] flex-1">
                <span className="sr-only">Buscar anúncio por nome da carta</span>
                <Search className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-lira-muted" aria-hidden="true" />
                <input
                  type="search"
                  value={query}
                  onChange={(event) => { setQuery(event.target.value); setListingsPage(1) }}
                  placeholder="Buscar carta…"
                  className="w-full rounded-[8px] border border-lira-rule bg-lira-surface py-1.5 pl-7 pr-2 text-xs text-lira-ink placeholder:text-lira-muted focus-visible:outline focus-visible:outline-2 focus-visible:outline-lira-accent"
                />
              </label>
              <div role="group" aria-label="Filtrar anúncios por pack" className="flex flex-wrap gap-1">
                {[{ id: 'all', label: 'Todos' }, ...POKEMON_PACKS.map((pack) => ({ id: pack.setId, label: pack.name }))].map(
                  (option) => (
                    <Button
                      key={option.id}
                      type="button"
                      size="xs"
                      variant={packFilter === option.id ? 'primary' : 'quiet'}
                      aria-pressed={packFilter === option.id}
                      onClick={() => { setPackFilter(option.id); setListingsPage(1) }}
                    >
                      {option.label}
                    </Button>
                  ),
                )}
              </div>
              <label className="flex items-center gap-1 text-[11px] text-lira-muted">
                Rank
                <select
                  value={rankFilter}
                  onChange={(event) => { setRankFilter(event.target.value as PokemonCardRank | 'all'); setListingsPage(1) }}
                  className="rounded-[8px] border border-lira-rule bg-lira-surface px-1.5 py-1.5 text-xs text-lira-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-lira-accent"
                >
                  <option value="all">Todos</option>
                  {POKEMON_RANK_ORDER.map((rank) => (
                    <option key={rank} value={rank}>
                      {POKEMON_RANK_LABELS[rank]}
                    </option>
                  ))}
                </select>
              </label>
              <label className="flex items-center gap-1 text-[11px] text-lira-muted">
                Ordenar
                <select
                  value={sort}
                  onChange={(event) => { setSort(event.target.value as PokemonMarketSort); setListingsPage(1) }}
                  className="rounded-[8px] border border-lira-rule bg-lira-surface px-1.5 py-1.5 text-xs text-lira-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-lira-accent"
                >
                  <option value="recent">Mais recentes</option>
                  <option value="price-asc">Menor preço</option>
                  <option value="price-desc">Maior preço</option>
                </select>
              </label>
            </div>

            {listingsLoading && listings.length === 0 && (
              <p className="mt-3 flex items-center gap-2 text-xs text-lira-muted" role="status">
                <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />
                Carregando anúncios…
              </p>
            )}
            {listingsError && (
              <div className="mt-3 flex flex-wrap items-center gap-2 rounded-[10px] border border-lira-rule bg-lira-surface/60 px-3 py-3 text-xs text-lira-muted" role="alert">
                <span>{listingsError}</span>
                <Button type="button" size="sm" variant="quiet" onClick={() => void loadListings(false)}>
                  <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                  Tentar de novo
                </Button>
              </div>
            )}
            {!listingsLoading && !listingsError && otherListings.length === 0 && (
              <p className="mt-3 text-center text-xs text-lira-muted">
                {activeListings.length === 0
                  ? 'Nenhum anúncio ativo por enquanto. Publique uma carta sua abaixo!'
                  : 'Nenhum anúncio bate com a busca/filtros.'}
              </p>
            )}
            {otherListings.length > 0 && (
              <>
              <PokemonPagination
                page={listingsCurrentPage}
                totalPages={listingsTotalPages}
                totalItems={otherListings.length}
                onPageChange={setListingsPage}
                label="anúncios"
                itemLabel="anúncios"
              />
              <ul className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-4 md:grid-cols-6" aria-label="Anúncios ativos">
                {listingsPageItems.map((listing) => {
                  const glow = RANK_GLOW[listing.rank]
                  const owned = !!collection.cards[listing.cardId]
                  return (
                    <li
                      key={listing.id}
                      className={`rounded-[10px] border-2 bg-lira-panel p-1.5 ${RANK_RING[listing.rank]}`}
                      style={
                        listing.rank === 'legendary' || listing.rank === 'exotic'
                          ? { boxShadow: `0 0 ${glow.blurPx / 2}px rgba(${glow.rgb}, ${glow.alpha})` }
                          : undefined
                      }
                    >
                      <CardImage card={listingCard(listing)} quality="low" />
                      <span className="mt-1 block truncate text-[11px] font-bold text-lira-ink" title={listing.cardName}>
                        {listing.cardName}
                        {owned && <span className="ml-1 text-[9px] font-semibold text-lira-muted">(você tem)</span>}
                      </span>
                      <span className={`block truncate text-[9px] font-bold ${RANK_TEXT[listing.rank]}`}>
                        {POKEMON_RANK_LABELS[listing.rank]} · {getPokemonPack(listing.setId)?.name}
                      </span>
                      <span className="block truncate text-[9px] text-lira-muted" title={listing.sellerName}>
                        por {listing.sellerName} · {timeRemainingLabel(listing.expiresAt, now)}
                      </span>
                      <Button
                        type="button"
                        size="xs"
                        className="mt-1.5 w-full"
                        disabled={busyListingId !== null}
                        onClick={() => setConfirmBuy(listing)}
                        aria-label={`Comprar ${listing.cardName} de ${listing.sellerName} por ${listing.price} Bits`}
                      >
                        <Coins className="h-3.5 w-3.5" aria-hidden="true" />
                        {listing.price} Bits
                      </Button>
                    </li>
                  )
                })}
              </ul>
              <PokemonPagination
                page={listingsCurrentPage}
                totalPages={listingsTotalPages}
                totalItems={otherListings.length}
                onPageChange={setListingsPage}
                label="anúncios (rodapé)"
                itemLabel="anúncios"
              />
              </>
            )}

            {confirmBuy && (
              <div
                role="alertdialog"
                aria-label={`Confirmar compra de ${confirmBuy.cardName}`}
                className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-[10px] border border-lira-accent/60 bg-lira-surface px-3 py-3"
              >
                <p className="text-xs text-lira-ink">
                  Comprar <strong>{confirmBuy.cardName}</strong> ({POKEMON_RANK_LABELS[confirmBuy.rank]}) de{' '}
                  <strong>{confirmBuy.sellerName}</strong> por <strong>{confirmBuy.price} Bits</strong>?
                  <span className="block text-lira-muted">
                    Seu saldo: {balance} → {balance - confirmBuy.price} Bits
                    {balance < confirmBuy.price &&
                      ` — faltam ${confirmBuy.price - balance} Bits (≈${confirmBuy.price - balance} min de chamada)`}
                  </span>
                </p>
                <div className="flex gap-1.5">
                  <Button type="button" size="sm" variant="quiet" onClick={() => setConfirmBuy(null)}>
                    Voltar
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    disabled={busyListingId !== null || balance < confirmBuy.price}
                    onClick={() => void handleBuyListing(confirmBuy)}
                    aria-label={`Confirmar compra de ${confirmBuy.cardName} por ${confirmBuy.price} Bits`}
                  >
                    {busyListingId === confirmBuy.id ? (
                      <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />
                    ) : (
                      <Coins className="h-4 w-4" aria-hidden="true" />
                    )}
                    Confirmar compra
                  </Button>
                </div>
              </div>
            )}

            <div className="mt-5 border-t border-lira-rule pt-4">
              <h4 className="text-sm font-bold text-lira-ink">Vender uma carta</h4>
              <p className="mt-0.5 text-[11px] text-lira-muted">
                Até {POKEMON_MARKET_MAX_ACTIVE_LISTINGS} anúncios ativos, expiram em {POKEMON_MARKET_LISTING_DAYS} dias
                (a carta volta para você). Duplicatas aparecem primeiro.
              </p>
              {sellableCards.length === 0 ? (
                <p className="mt-2 text-xs text-lira-muted">
                  Sua coleção está vazia: abra boosters ou compre na vitrine para ter o que vender.
                </p>
              ) : (
                <>
                  <ul className="mt-2 grid max-h-64 grid-cols-4 gap-2 overflow-y-auto pr-1 sm:grid-cols-6 md:grid-cols-8" aria-label="Suas cartas para vender">
                    {sellableCards.slice(0, sellVisibleCount).map((card) => (
                      <li key={card.id}>
                        <button
                          type="button"
                          aria-pressed={sellCardId === card.id}
                          aria-label={`Vender ${card.name}, rank ${POKEMON_RANK_LABELS[card.rank]}, ${card.count} na coleção`}
                          onClick={() => {
                            setSellCardId(card.id)
                            setSellPrice(String(POKEMON_MARKET_PRICES[card.rank]))
                          }}
                          className={`relative block w-full rounded-[10px] border-2 bg-lira-panel p-1 text-left transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-lira-accent ${
                            sellCardId === card.id ? 'border-lira-accent' : RANK_RING[card.rank]
                          }`}
                        >
                          <CardImage
                            card={{
                              id: card.id,
                              setId: card.setId,
                              localId: card.localId,
                              name: card.name,
                              rarity: card.rarity,
                              rank: card.rank,
                              image: card.image,
                            }}
                            quality="low"
                          />
                          {card.count > 1 && (
                            <span className="absolute right-1.5 top-1.5 rounded-full bg-lira-ground/85 px-1.5 py-0.5 text-[10px] font-bold text-lira-ink">
                              ×{card.count}
                            </span>
                          )}
                          <span className="mt-1 block truncate px-0.5 text-[10px] font-semibold text-lira-ink" title={card.name}>
                            {card.name}
                          </span>
                          <span className={`block truncate px-0.5 text-[9px] font-bold ${RANK_TEXT[card.rank]}`}>
                            {POKEMON_RANK_LABELS[card.rank]}
                            {card.count > 1 ? ' · duplicata' : ''}
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                  {sellableCards.length > sellVisibleCount && (
                    <Button
                      type="button"
                      size="xs"
                      variant="quiet"
                      className="mt-2"
                      onClick={() => setSellVisibleCount((count) => count + 48)}
                      aria-label={`Mostrar mais cartas para vender (${sellVisibleCount} de ${sellableCards.length} exibidas)`}
                    >
                      Mostrar mais cartas ({sellVisibleCount} de {sellableCards.length})
                    </Button>
                  )}
                  {sellCard && (
                    <div className="mt-3 flex flex-wrap items-end gap-2 rounded-[10px] border border-lira-rule bg-lira-surface/60 px-3 py-3">
                      <label className="text-[11px] font-semibold text-lira-muted">
                        Preço de {sellCard.name} (Bits)
                        <input
                          type="number"
                          inputMode="numeric"
                          min={1}
                          max={POKEMON_MARKET_MAX_PRICE}
                          value={sellPrice}
                          onChange={(event) => setSellPrice(event.target.value)}
                          aria-label={`Preço de venda de ${sellCard.name} em Bits`}
                          className="mt-1 block w-32 rounded-[8px] border border-lira-rule bg-lira-surface px-2 py-1.5 text-sm font-bold text-lira-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-lira-accent"
                        />
                      </label>
                      <p className="min-w-[200px] flex-1 text-[11px] text-lira-muted">
                        Sugestão para {POKEMON_RANK_LABELS[sellCard.rank]}: {POKEMON_MARKET_PRICES[sellCard.rank]} Bits.
                        {sellCard.count === 1 &&
                          ' É sua única cópia: ela sai do álbum enquanto estiver anunciada e volta se cancelar ou expirar.'}
                      </p>
                      <Button
                        type="button"
                        disabled={publishing || myListings.filter((l) => new Date(l.expiresAt).getTime() > now).length >= POKEMON_MARKET_MAX_ACTIVE_LISTINGS}
                        onClick={() => void handlePublish()}
                        aria-label={`Publicar anúncio de ${sellCard.name} por ${sellPrice || '?'} Bits`}
                      >
                        {publishing ? (
                          <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />
                        ) : (
                          <Tag className="h-4 w-4" aria-hidden="true" />
                        )}
                        Publicar anúncio
                      </Button>
                    </div>
                  )}
                </>
              )}

              <h4 className="mt-5 text-sm font-bold text-lira-ink">
                Meus anúncios{myListings.length > 0 ? ` (${myListings.length})` : ''}
              </h4>
              {myListings.length === 0 ? (
                <p className="mt-1 text-xs text-lira-muted">Nenhum anúncio ativo seu.</p>
              ) : (
                <ul className="mt-2 space-y-1.5" aria-label="Meus anúncios ativos">
                  {myListings.map((listing) => (
                    <li
                      key={listing.id}
                      className="flex flex-wrap items-center gap-3 rounded-[10px] border border-lira-rule bg-lira-surface/60 px-3 py-2"
                    >
                      <span className="w-10 shrink-0">
                        <CardImage card={listingCard(listing)} quality="low" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-xs font-bold text-lira-ink">{listing.cardName}</span>
                        <span className={`block text-[10px] font-bold ${RANK_TEXT[listing.rank]}`}>
                          {POKEMON_RANK_LABELS[listing.rank]} · {getPokemonPack(listing.setId)?.name} ·{' '}
                          {timeRemainingLabel(listing.expiresAt, now)}
                        </span>
                      </span>
                      <span className="flex items-center gap-1 text-sm font-bold text-lira-amber">
                        <Coins className="h-4 w-4" aria-hidden="true" />
                        {listing.price} Bits
                      </span>
                      <Button
                        type="button"
                        size="sm"
                        variant="quiet"
                        disabled={busyListingId !== null}
                        onClick={() => void handleCancel(listing)}
                        aria-label={`Cancelar anúncio de ${listing.cardName}`}
                      >
                        {busyListingId === listing.id ? (
                          <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />
                        ) : null}
                        Cancelar
                      </Button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </>
        )}
      </section>
    </div>
  )
}
