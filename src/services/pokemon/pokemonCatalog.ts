/**
 * Catálogo de cartas Pokémon (TCGdex) para o gacha.
 *
 * Três packs baseados em sets reais da era Scarlet & Violet:
 * 151 (`sv03.5`, 207 cartas), Prismatic Evolutions (`sv08.5`, 180) e
 * Destined Rivals (`sv10`, 244) — IDs, contagens e logos conferidos ao
 * vivo na TCGdex em 2026-12-14. As capas reais dos booster packs
 * (1 arte no 151, 4 no Prismatic Evolutions, 4 no Destined Rivals)
 * vêm das páginas de set do Pokémon Dungeon, conferidas ao vivo na
 * mesma data; são imagens externas por URL, sem binário no repo.
 *
 * A lista do set na TCGdex traz id/nome/imagem, mas não a raridade;
 * a raridade vem de consultas filtradas por `set` + `rarity` (o filtro
 * `eq:` é sensível a maiúsculas, ex. "Ultra Rare" com R maiúsculo e
 * "Double rare" com r minúsculo).
 *
 * Cada carta tem um RANK próprio do gacha, de Comum a Exótica, mapeado
 * da raridade real do set.
 */

export type PokemonCardRank = 'common' | 'uncommon' | 'rare' | 'epic' | 'legendary' | 'exotic'

export const POKEMON_RANK_ORDER: PokemonCardRank[] = [
  'common',
  'uncommon',
  'rare',
  'epic',
  'legendary',
  'exotic',
]

export const POKEMON_RANK_LABELS: Record<PokemonCardRank, string> = {
  common: 'Comum',
  uncommon: 'Incomum',
  rare: 'Rara',
  epic: 'Épica',
  legendary: 'Lendária',
  exotic: 'Exótica',
}

/**
 * Verso real da carta do Pokémon TCG (azul com redemoinho, Pokébola no
 * centro, logo amarelo em cima e invertido embaixo), usado nas cartas
 * viradas aguardando revelação. Imagem externa por URL — arquivo
 * `File:Cardback.jpg` da Bulbapedia (745×1040), conferido ao vivo em
 * 2026-12-14; sem binário no repo.
 */
export const POKEMON_CARD_BACK_IMAGE_URL =
  'https://archives.bulbagarden.net/media/upload/1/17/Cardback.jpg'

/**
 * Mesmo verso hospedado na Wikimedia (arquivo da Wikipédia inglesa),
 * usado se a Bulbapedia bloquear a imagem (403 de hotlink observado
 * em 2026-12-14); se as duas falharem, volta o verso em CSS.
 */
export const POKEMON_CARD_BACK_FALLBACK_IMAGE_URL =
  'https://upload.wikimedia.org/wikipedia/en/3/36/Pokemon_Trading_Card_Game_cardback.png'

/**
 * Raridades reais dos sets Scarlet & Violet na TCGdex → rank do gacha.
 * 151 e Destined Rivals têm Illustration rare; Prismatic Evolutions não
 * tem, mas é o único dos três com ACE SPEC Rare (→ Épica, como Double rare).
 */
export const POKEMON_RARITY_RANKS: Record<string, PokemonCardRank> = {
  Common: 'common',
  Uncommon: 'uncommon',
  Rare: 'rare',
  'Double rare': 'epic',
  'ACE SPEC Rare': 'epic',
  'Illustration rare': 'legendary',
  'Ultra Rare': 'legendary',
  'Special illustration rare': 'exotic',
  'Hyper rare': 'exotic',
}

export function pokemonRankForRarity(rarity: string): PokemonCardRank {
  return POKEMON_RARITY_RANKS[rarity] ?? 'rare'
}

export interface PokemonPackCover {
  /** Personagens da arte da capa (ex.: "Eevee e Sylveon"). */
  name: string
  /** URL direta da arte real do booster pack. */
  imageUrl: string
}

export interface PokemonPack {
  setId: string
  /** Nome real do pack/set. */
  name: string
  series: string
  tagline: string
  /** Total de cartas do set (inclui secretas), conferido na TCGdex. */
  totalCards: number
  priceBits: number
  /** URL base do logo do set na TCGdex, sem extensão. */
  logo: string
  /** Artes reais da capa do booster pack (variantes do pack físico). */
  covers: PokemonPackCover[]
}

export const POKEMON_PACKS: PokemonPack[] = [
  {
    setId: 'sv03.5',
    name: '151',
    series: 'Scarlet & Violet',
    tagline: 'Os 151 originais de Kanto',
    totalCards: 207,
    priceBits: 60,
    logo: 'https://assets.tcgdex.net/en/sv/sv03.5/logo',
    covers: [
      {
        name: 'Mew',
        imageUrl: 'https://pokemondungeon.com/wp-content/uploads/2026/08/151_Booster.png',
      },
    ],
  },
  {
    setId: 'sv08.5',
    name: 'Prismatic Evolutions',
    series: 'Scarlet & Violet',
    tagline: 'Eevee e suas evoluções',
    totalCards: 180,
    priceBits: 60,
    logo: 'https://assets.tcgdex.net/en/sv/sv08.5/logo',
    covers: [
      {
        name: 'Eevee e Sylveon',
        imageUrl: 'https://pokemondungeon.com/wp-content/uploads/2026/09/Prismatic_Evolutions_Booster_Eevee_Sylveon.png',
      },
      {
        name: 'Vaporeon, Jolteon e Flareon',
        imageUrl: 'https://pokemondungeon.com/wp-content/uploads/2026/09/Prismatic_Evolutions_Booster_Vaporeon_Jolteon_Flareon.png',
      },
      {
        name: 'Espeon e Umbreon',
        imageUrl: 'https://pokemondungeon.com/wp-content/uploads/2026/09/Prismatic_Evolutions_Booster_Espeon_Umbreon.png',
      },
      {
        name: 'Leafeon e Glaceon',
        imageUrl: 'https://pokemondungeon.com/wp-content/uploads/2026/09/Prismatic_Evolutions_Booster_Leafeon_Glaceon.png',
      },
    ],
  },
  {
    setId: 'sv10',
    name: 'Destined Rivals',
    series: 'Scarlet & Violet',
    tagline: 'Equipe Rocket contra os treinadores',
    totalCards: 244,
    priceBits: 60,
    logo: 'https://assets.tcgdex.net/en/sv/sv10/logo',
    covers: [
      {
        name: 'Equipe Rocket',
        imageUrl: 'https://pokemondungeon.com/wp-content/uploads/2026/09/SV10_Booster_Team_Rocket.png',
      },
      {
        name: 'Giovanni e Mewtwo',
        imageUrl: 'https://pokemondungeon.com/wp-content/uploads/2026/09/SV10_Booster_Giovanni_Mewtwo.png',
      },
      {
        name: 'Cynthia e Garchomp',
        imageUrl: 'https://pokemondungeon.com/wp-content/uploads/2026/09/SV10_Booster_Cynthia_Garchomp.png',
      },
      {
        name: 'Ethan e Ho-Oh',
        imageUrl: 'https://pokemondungeon.com/wp-content/uploads/2026/09/SV10_Booster_Ethan_Ho-Oh.png',
      },
    ],
  },
]

export const POKEMON_DEFAULT_PACK = POKEMON_PACKS[0]
export const POKEMON_TOTAL_CARDS = POKEMON_PACKS.reduce((sum, pack) => sum + pack.totalCards, 0)

export function getPokemonPack(setId: string): PokemonPack | undefined {
  return POKEMON_PACKS.find((pack) => pack.setId === setId)
}

export interface PokemonCard {
  id: string
  setId: string
  localId: string
  name: string
  /** Raridade original da TCGdex (ex.: "Special illustration rare"). */
  rarity: string
  rank: PokemonCardRank
  /** URL base da imagem na TCGdex, sem sufixo de qualidade. */
  image?: string
}

export interface PokemonCatalog {
  setId: string
  setName: string
  fetchedAt: number
  cards: PokemonCard[]
}

const TCGDEX_API = 'https://api.tcgdex.net/v2/en'
const CATALOG_CACHE_TTL_MS = 7 * 24 * 60 * 60 * 1000

function catalogCacheKey(setId: string): string {
  return `lira_pokemon_catalog_v1:${setId}`
}

export function pokemonCardImageUrl(card: Pick<PokemonCard, 'image'>, quality: 'low' | 'high'): string | undefined {
  if (!card.image) return undefined
  return `${card.image}/${quality}.webp`
}

export function pokemonPackLogoUrl(pack: Pick<PokemonPack, 'logo'>): string {
  return `${pack.logo}.png`
}

/**
 * Sorteia a arte da capa do pack, como no pack físico: 151 tem uma
 * arte só; Prismatic Evolutions e Destined Rivals têm quatro cada.
 */
export function pickPokemonPackCover(
  pack: Pick<PokemonPack, 'covers'>,
  rng: () => number = Math.random,
): PokemonPackCover {
  const index = Math.min(pack.covers.length - 1, Math.max(0, Math.floor(rng() * pack.covers.length)))
  return pack.covers[index]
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

export function parsePokemonCatalog(value: unknown, setId: string): PokemonCatalog | null {
  const pack = getPokemonPack(setId)
  if (!pack || !isRecord(value) || value.setId !== setId || !Array.isArray(value.cards) || !value.cards.length) {
    return null
  }
  const cards: PokemonCard[] = []
  for (const raw of value.cards) {
    const brief = parseBrief(raw)
    if (!brief || !isRecord(raw)) return null
    const rarity = typeof raw.rarity === 'string' && raw.rarity ? raw.rarity : 'Rare'
    cards.push({ ...brief, setId, rarity, rank: pokemonRankForRarity(rarity) })
  }
  return {
    setId,
    setName: typeof value.setName === 'string' && value.setName ? value.setName : pack.name,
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

function readCachedCatalog(setId: string): PokemonCatalog | null {
  try {
    const raw = globalThis.localStorage?.getItem(catalogCacheKey(setId))
    if (!raw) return null
    return parsePokemonCatalog(JSON.parse(raw), setId)
  } catch {
    return null
  }
}

function writeCachedCatalog(catalog: PokemonCatalog): void {
  try {
    globalThis.localStorage?.setItem(catalogCacheKey(catalog.setId), JSON.stringify(catalog))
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
 * Busca o catálogo completo de UM pack: 1 consulta do set + 1 por
 * raridade. Carregado sob demanda (só o pack usado) e cacheado por set.
 * Usa o cache local quando fresco; se a rede falhar, devolve o cache
 * mesmo vencido (catálogo e booster continuam funcionando offline).
 */
const catalogInFlight = new Map<string, Promise<PokemonCatalog>>()

export async function loadPokemonCatalog(
  setId: string,
  options: { fetchFn?: typeof fetch; now?: number; forceRefresh?: boolean } = {},
): Promise<PokemonCatalog> {
  const pack = getPokemonPack(setId)
  if (!pack) throw new Error(`Pack desconhecido: ${setId}`)
  const now = options.now ?? Date.now()
  const cached = readCachedCatalog(setId)
  if (cached && !options.forceRefresh && now - cached.fetchedAt < CATALOG_CACHE_TTL_MS) {
    return cached
  }
  const inFlight = catalogInFlight.get(setId)
  if (inFlight && !options.fetchFn) return inFlight
  const promise = fetchPokemonCatalog(pack, options, now, cached)
  if (!options.fetchFn) {
    catalogInFlight.set(setId, promise)
    promise.catch(() => {}).finally(() => {
      if (catalogInFlight.get(setId) === promise) catalogInFlight.delete(setId)
    })
  }
  return promise
}

async function fetchPokemonCatalog(
  pack: PokemonPack,
  options: { fetchFn?: typeof fetch; forceRefresh?: boolean },
  now: number,
  cached: PokemonCatalog | null,
): Promise<PokemonCatalog> {
  const fetchFn = options.fetchFn ?? globalThis.fetch.bind(globalThis)
  try {
    const rarities = Object.keys(POKEMON_RARITY_RANKS)
    const [setData, ...rarityLists] = await Promise.all([
      fetchJson(`${TCGDEX_API}/sets/${pack.setId}`, fetchFn),
      ...rarities.map((rarity) =>
        fetchJson(
          `${TCGDEX_API}/cards?set=eq:${pack.setId}&rarity=eq:${encodeURIComponent(rarity)}&pagination:itemsPerPage=250`,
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
      cards.push({ ...brief, setId: pack.setId, rarity, rank: pokemonRankForRarity(rarity) })
    }
    if (!cards.length) throw new Error('Catálogo vazio da TCGdex')

    const catalog: PokemonCatalog = {
      setId: pack.setId,
      setName: typeof setData.name === 'string' && setData.name ? setData.name : pack.name,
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
