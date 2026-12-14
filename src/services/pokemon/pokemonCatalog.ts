/**
 * Catálogo de cartas Pokémon (TCGdex) para o gacha.
 *
 * Set inicial: Scarlet & Violet — 151 (`sv03.5`, 207 cartas).
 * A lista do set na TCGdex traz id/nome/imagem, mas não a raridade;
 * a raridade vem de consultas filtradas por `set` + `rarity` (verificado
 * ao vivo em 2026-12-14: o filtro `eq:` é sensível a maiúsculas, ex.
 * "Ultra Rare" com R maiúsculo e "Double rare" com r minúsculo).
 */

export type PokemonCardTier = 'common' | 'uncommon' | 'rare' | 'ultra' | 'secret'

export interface PokemonCard {
  id: string
  localId: string
  name: string
  /** Raridade original da TCGdex (ex.: "Special illustration rare"). */
  rarity: string
  tier: PokemonCardTier
  /** URL base da imagem na TCGdex, sem sufixo de qualidade. */
  image?: string
}

export interface PokemonCatalog {
  setId: string
  setName: string
  fetchedAt: number
  cards: PokemonCard[]
}

export const POKEMON_SET_ID = 'sv03.5'
export const POKEMON_SET_NAME = '151'
export const POKEMON_SET_SERIES = 'Scarlet & Violet'

const TCGDEX_API = 'https://api.tcgdex.net/v2/en'
const CATALOG_CACHE_KEY = `lira_pokemon_catalog_v1:${POKEMON_SET_ID}`
const CATALOG_CACHE_TTL_MS = 7 * 24 * 60 * 60 * 1000

export const POKEMON_TIER_ORDER: PokemonCardTier[] = ['common', 'uncommon', 'rare', 'ultra', 'secret']

export const POKEMON_TIER_LABELS: Record<PokemonCardTier, string> = {
  common: 'Comum',
  uncommon: 'Incomum',
  rare: 'Rara',
  ultra: 'Ultra rara',
  secret: 'Secreta',
}

/** Raridades reais do set 151 na TCGdex mapeadas para os tiers do gacha. */
export const POKEMON_RARITY_TIERS: Record<string, PokemonCardTier> = {
  Common: 'common',
  Uncommon: 'uncommon',
  Rare: 'rare',
  'Double rare': 'rare',
  'Illustration rare': 'ultra',
  'Ultra Rare': 'ultra',
  'Special illustration rare': 'secret',
  'Hyper rare': 'secret',
}

export function pokemonTierForRarity(rarity: string): PokemonCardTier {
  return POKEMON_RARITY_TIERS[rarity] ?? 'rare'
}

export function pokemonCardImageUrl(card: Pick<PokemonCard, 'image'>, quality: 'low' | 'high'): string | undefined {
  if (!card.image) return undefined
  return `${card.image}/${quality}.webp`
}

interface TcgdexCardBrief {
  id?: unknown
  localId?: unknown
  name?: unknown
  image?: unknown
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value)
}

function parseBrief(value: unknown): { id: string; localId: string; name: string; image?: string } | null {
  if (!isRecord(value)) return null
  const brief = value as TcgdexCardBrief
  if (typeof brief.id !== 'string' || !brief.id) return null
  if (typeof brief.name !== 'string' || !brief.name) return null
  return {
    id: brief.id,
    localId: typeof brief.localId === 'string' ? brief.localId : brief.id.split('-').pop() ?? '',
    name: brief.name,
    image: typeof brief.image === 'string' && brief.image.startsWith('https://') ? brief.image : undefined,
  }
}

export function parsePokemonCatalog(value: unknown): PokemonCatalog | null {
  if (!isRecord(value)) return null
  if (value.setId !== POKEMON_SET_ID || !Array.isArray(value.cards) || !value.cards.length) return null
  const cards: PokemonCard[] = []
  for (const raw of value.cards) {
    const brief = parseBrief(raw)
    if (!brief || !isRecord(raw)) return null
    const rarity = typeof raw.rarity === 'string' && raw.rarity ? raw.rarity : 'Rare'
    cards.push({ ...brief, rarity, tier: pokemonTierForRarity(rarity) })
  }
  return {
    setId: POKEMON_SET_ID,
    setName: typeof value.setName === 'string' && value.setName ? value.setName : POKEMON_SET_NAME,
    fetchedAt: typeof value.fetchedAt === 'number' && Number.isFinite(value.fetchedAt) ? value.fetchedAt : 0,
    cards: sortPokemonCards(cards),
  }
}

export function sortPokemonCards(cards: PokemonCard[]): PokemonCard[] {
  return [...cards].sort((a, b) => {
    const byNumber = Number.parseInt(a.localId, 10) - Number.parseInt(b.localId, 10)
    return Number.isFinite(byNumber) && byNumber !== 0 ? byNumber : a.id.localeCompare(b.id)
  })
}

function readCachedCatalog(): PokemonCatalog | null {
  try {
    const raw = globalThis.localStorage?.getItem(CATALOG_CACHE_KEY)
    if (!raw) return null
    return parsePokemonCatalog(JSON.parse(raw))
  } catch {
    return null
  }
}

function writeCachedCatalog(catalog: PokemonCatalog): void {
  try {
    globalThis.localStorage?.setItem(CATALOG_CACHE_KEY, JSON.stringify(catalog))
  } catch {
    // Cache é otimização; sem espaço o catálogo continua em memória.
  }
}

async function fetchJson(url: string, fetchFn: typeof fetch): Promise<unknown> {
  const response = await fetchFn(url)
  if (!response.ok) throw new Error(`TCGdex respondeu ${response.status}`)
  return response.json()
}

/**
 * Busca o catálogo completo do set: 1 consulta do set + 1 por raridade.
 * Usa o cache local quando fresco; se a rede falhar, devolve o cache
 * mesmo vencido (álbum e booster continuam funcionando offline).
 */
let catalogInFlight: Promise<PokemonCatalog> | null = null

export async function loadPokemonCatalog(
  options: { fetchFn?: typeof fetch; now?: number; forceRefresh?: boolean } = {},
): Promise<PokemonCatalog> {
  const now = options.now ?? Date.now()
  const cached = readCachedCatalog()
  if (cached && !options.forceRefresh && now - cached.fetchedAt < CATALOG_CACHE_TTL_MS) {
    return cached
  }
  if (catalogInFlight && !options.fetchFn) return catalogInFlight
  const promise = fetchPokemonCatalog(options, now, cached)
  if (!options.fetchFn) {
    catalogInFlight = promise
    promise.catch(() => {}).finally(() => {
      if (catalogInFlight === promise) catalogInFlight = null
    })
  }
  return promise
}

async function fetchPokemonCatalog(
  options: { fetchFn?: typeof fetch; forceRefresh?: boolean },
  now: number,
  cached: PokemonCatalog | null,
): Promise<PokemonCatalog> {

  const fetchFn = options.fetchFn ?? globalThis.fetch.bind(globalThis)
  try {
    const rarities = Object.keys(POKEMON_RARITY_TIERS)
    const [setData, ...rarityLists] = await Promise.all([
      fetchJson(`${TCGDEX_API}/sets/${POKEMON_SET_ID}`, fetchFn),
      ...rarities.map((rarity) =>
        fetchJson(
          `${TCGDEX_API}/cards?set=eq:${POKEMON_SET_ID}&rarity=eq:${encodeURIComponent(rarity)}&pagination:itemsPerPage=250`,
          fetchFn,
        ),
      ),
    ])

    if (!isRecord(setData) || !Array.isArray(setData.cards)) {
      throw new Error('Resposta inesperada da TCGdex')
    }

    const rarityById = new Map<string, string>()
    rarityLists.forEach((list, index) => {
      if (!Array.isArray(list)) return
      for (const item of list) {
        const brief = parseBrief(item)
        if (brief) rarityById.set(brief.id, rarities[index])
      }
    })

    const cards: PokemonCard[] = []
    for (const item of setData.cards) {
      const brief = parseBrief(item)
      if (!brief) continue
      const rarity = rarityById.get(brief.id) ?? 'Rare'
      cards.push({ ...brief, rarity, tier: pokemonTierForRarity(rarity) })
    }
    if (!cards.length) throw new Error('Catálogo vazio da TCGdex')

    const catalog: PokemonCatalog = {
      setId: POKEMON_SET_ID,
      setName: typeof setData.name === 'string' && setData.name ? setData.name : POKEMON_SET_NAME,
      fetchedAt: now,
      cards: sortPokemonCards(cards),
    }
    writeCachedCatalog(catalog)
    return catalog
  } catch (error) {
    if (cached) return cached
    throw error
  }
}
