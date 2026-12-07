import {
  getDigimonSpeciesById,
  normalizeDigimonName,
  type DigimonEmotion,
  type DigimonRarity,
  type DigimonSpecies,
  type DigimonStatKey,
  type EvolutionRoute,
} from './digimonCatalog'
import type { CaughtDigimon, DigimonEmotions, DigimonIvs } from './digimonStore'

export const EMOTION_META: Record<DigimonEmotion, { label: string }> = {
  light: { label: 'Luz' },
  fury: { label: 'Fúria' },
  harmony: { label: 'Harmonia' },
  shadow: { label: 'Sombra' },
}

export const STAT_KEYS: readonly DigimonStatKey[] = ['hp', 'atk', 'def', 'spa', 'spd', 'spe']

export const STAT_LABELS: Record<DigimonStatKey, string> = {
  hp: 'HP',
  atk: 'ATK',
  def: 'DEF',
  spa: 'SPA',
  spd: 'SPD',
  spe: 'SPE',
}

/**
 * Emoção que cada foco de `/train` alimenta: ofensa (ATK/SPA) é Fúria,
 * defesa (DEF/SPD) é Harmonia, vida (HP) é Luz e velocidade (SPE) é Sombra.
 */
export const TRAINING_EMOTION_BY_STAT: Record<DigimonStatKey, DigimonEmotion> = {
  hp: 'light',
  atk: 'fury',
  def: 'harmony',
  spa: 'fury',
  spd: 'harmony',
  spe: 'shadow',
}

export const TRAINING_EMOTION_GAIN = 8

export interface FoodItemEffect {
  emotion: DigimonEmotion
  emotionGain: number
  /** Emoção oposta que a comida reduz (ganha uma, perde a outra). */
  oppositeEmotion: DigimonEmotion
  emotionLoss: number
  stat: DigimonStatKey
  statGain: number
  stressDelta: number
  bondDelta: number
}

/**
 * Efeito de uso de um consumível/ferramenta da loja (aplicado via `/catalyst <id>`
 * no parceiro selecionado). Campos ausentes não fazem nada.
 */
export interface ShopConsumableEffect {
  /** XP instantâneo (pode subir de nível e evoluir). */
  xp?: number
  bondDelta?: number
  stressDelta?: number
  careMistakesDelta?: number
  /** Cargas extras de `/train`. */
  trainingCharges?: number
  /** Limpa o travamento de recuperação (`restingUntil`) do parceiro. */
  clearRest?: boolean
  /** Sorteia novamente os IVs do parceiro. */
  rerollIvs?: boolean
  /** Espaços permanentes de parceiro no Digivice. */
  partnerSlots?: number
}

export interface DigibotShopItem {
  id: string
  name: string
  aliases: string[]
  price: number
  kind: 'egg' | 'catalyst' | 'consumable' | 'food' | 'tool'
  description: string
  foodEffect?: FoodItemEffect
  useEffect?: ShopConsumableEffect
  /** Texto de ajuda exibido quando o item não tem efeito direto de uso (ex.: Rede de Captura). */
  useHint?: string
}

export const DIGIBOT_SHOP_ITEMS: readonly DigibotShopItem[] = [
  {
    id: 'digitama_classic',
    name: 'DigiTama Clássico',
    aliases: ['digitama', 'ovo classico', 'classico', 'in-training', 'bebe', 'egg'],
    price: 120,
    kind: 'egg',
    description: 'Choca um Digimon In-Training (Lv. 1) aleatório para criar do zero pela teia (use /hatch).',
  },
  {
    id: 'digitama_rookie',
    name: 'DigiTama de Batalha',
    aliases: ['ovo batalha', 'ovo rookie', 'rookie', 'batalha'],
    price: 180,
    kind: 'egg',
    description: 'Choca um Digimon Rookie (Lv. 5) aleatório pronto para iniciar sua teia evolutiva (use /hatch).',
  },
  {
    id: 'digitama_champion',
    name: 'DigiTama Campeão',
    aliases: ['ovo campeao', 'ovo champion', 'champion', 'campeao'],
    price: 350,
    kind: 'egg',
    description: 'Choca um Digimon Champion (Lv. 30) aleatório para pular direto ao meio da teia evolutiva (use /hatch).',
  },
  {
    id: 'digi_egg_hope',
    name: 'Digi-Ovo da Esperança',
    aliases: ['esperanca', 'hope', 'ovo esperanca', 'pegasusmon'],
    price: 80,
    kind: 'catalyst',
    description: 'Catalisador que guia Patamon para Pegasusmon.',
  },
  {
    id: 'digi_egg_courage',
    name: 'Digi-Ovo da Coragem',
    aliases: ['coragem', 'courage', 'flamedramon'],
    price: 80,
    kind: 'catalyst',
    description: 'Catalisador que guia Veemon para Flamedramon.',
  },
  {
    id: 'digi_egg_friendship',
    name: 'Digi-Ovo da Amizade',
    aliases: ['amizade', 'friendship', 'raidramon'],
    price: 80,
    kind: 'catalyst',
    description: 'Catalisador que guia Veemon para Raidramon.',
  },
  {
    id: 'digi_egg_miracles',
    name: 'Digi-Ovo dos Milagres',
    aliases: ['milagres', 'miracles', 'magnamon'],
    price: 180,
    kind: 'catalyst',
    description: 'Catalisador dourado que guia a linha do Veemon para Magnamon.',
  },
  {
    id: 'metal_chip',
    name: 'Chip Cibernético',
    aliases: ['chip metal', 'cibernetico', 'metal', 'andromon', 'machinedramon'],
    price: 120,
    kind: 'catalyst',
    description: 'Catalisador mecânico que guia para rotas cibernéticas (Andromon / Machinedramon).',
  },
  {
    id: 'dark_chip',
    name: 'Chip Sombrio',
    aliases: ['chip sombrio', 'sombrio', 'dark', 'virus'],
    price: 60,
    kind: 'catalyst',
    description: 'Catalisador que força Dark Digivolution sem depender de erros de cuidado.',
  },
  {
    id: 'omega_crest',
    name: 'Brasão Ômega',
    aliases: ['omega', 'brasao omega', 'omnimon', 'omegamon'],
    price: 300,
    kind: 'catalyst',
    description: 'Catalisador lendário que guia WarGreymon ou MetalGarurumon para Omnimon.',
  },
  {
    id: 'calm_berry',
    name: 'Fruta Digital Serena',
    aliases: ['fruta', 'serena', 'berry', 'calm', 'descanso'],
    price: 70,
    kind: 'consumable',
    description: 'Zera o Estresse, concede +10 Vínculo e recupera 1 Erro de Cuidado.',
    useEffect: { stressDelta: -100, bondDelta: 10, careMistakesDelta: -1 },
  },
  {
    id: 'food_light',
    name: 'Fruta Solar',
    aliases: ['fruta solar', 'comida luz', 'luz', 'light', 'solar'],
    price: 30,
    kind: 'food',
    description: 'Comida de Luz: -15 Estresse, +5 Vínculo, +10 Luz, -10 Sombra e +1 SPA.',
    foodEffect: { emotion: 'light', emotionGain: 10, oppositeEmotion: 'shadow', emotionLoss: 10, stat: 'spa', statGain: 1, stressDelta: -15, bondDelta: 5 },
  },
  {
    id: 'food_fury',
    name: 'Carne Rubra',
    aliases: ['carne rubra', 'comida furia', 'furia', 'fury', 'carne'],
    price: 30,
    kind: 'food',
    description: 'Comida de Fúria: -15 Estresse, +5 Vínculo, +10 Fúria, -10 Harmonia e +1 ATK.',
    foodEffect: { emotion: 'fury', emotionGain: 10, oppositeEmotion: 'harmony', emotionLoss: 10, stat: 'atk', statGain: 1, stressDelta: -15, bondDelta: 5 },
  },
  {
    id: 'food_harmony',
    name: 'Bolinho Harmônico',
    aliases: ['bolinho harmonico', 'comida harmonia', 'harmonia', 'harmony', 'bolinho'],
    price: 30,
    kind: 'food',
    description: 'Comida de Harmonia: -15 Estresse, +5 Vínculo, +10 Harmonia, -10 Fúria e +1 HP.',
    foodEffect: { emotion: 'harmony', emotionGain: 10, oppositeEmotion: 'fury', emotionLoss: 10, stat: 'hp', statGain: 1, stressDelta: -15, bondDelta: 5 },
  },
  {
    id: 'food_shadow',
    name: 'Cogumelo Sombrio',
    aliases: ['cogumelo sombrio', 'comida sombra', 'sombra', 'shadow', 'cogumelo'],
    price: 30,
    kind: 'food',
    description: 'Comida de Sombra: -15 Estresse, +5 Vínculo, +10 Sombra, -10 Luz e +1 SPE.',
    foodEffect: { emotion: 'shadow', emotionGain: 10, oppositeEmotion: 'light', emotionLoss: 10, stat: 'spe', statGain: 1, stressDelta: -15, bondDelta: 5 },
  },
  {
    id: 'capture_net',
    name: 'Rede de Captura',
    aliases: ['rede', 'captura', 'capture', 'rede captura', 'net'],
    price: 150,
    kind: 'tool',
    description: 'Ao vencer uma anomalia com uma Rede na mochila, capture o Digimon selvagem derrotado (1 uso).',
    useHint:
      'A Rede de Captura é usada ao vencer uma anomalia: se houver uma na mochila e espaço no Digivice, use /capture para capturar o Digimon derrotado.',
  },
  {
    id: 'repair_kit',
    name: 'Kit de Reparo',
    aliases: ['kit', 'reparo', 'repair', 'kit reparo', 'cura'],
    price: 60,
    kind: 'tool',
    description: 'Limpa imediatamente a recuperação do parceiro (5 min) e reduz -30 de Estresse.',
    useEffect: { clearRest: true, stressDelta: -30 },
  },
  {
    id: 'xp_dice',
    name: 'Dados de Experiência',
    aliases: ['dados xp', 'xp', 'dados experiencia', 'experiencia', 'dice'],
    price: 50,
    kind: 'tool',
    description: 'Concede +50 XP instantâneos ao parceiro selecionado.',
    useEffect: { xp: 50 },
  },
  {
    id: 'toy_digital',
    name: 'Brinquedo Digital',
    aliases: ['brinquedo', 'toy', 'brinquedo digital'],
    price: 25,
    kind: 'tool',
    description: 'Brinquedo que diverte o parceiro: +15 Vínculo, sem estresse.',
    useEffect: { bondDelta: 15 },
  },
  {
    id: 'training_supplement',
    name: 'Suplemento de Treino',
    aliases: ['suplemento', 'treino', 'suplemento treino', 'carga'],
    price: 40,
    kind: 'tool',
    description: 'Suplemento energético: +1 carga de treino (/train) para o parceiro selecionado.',
    useEffect: { trainingCharges: 1 },
  },
  {
    id: 'digivice_expansion',
    name: 'Expansão de Digivice',
    aliases: ['expansao', 'expansao digivice', 'slot', 'espaco', 'expansion'],
    price: 500,
    kind: 'tool',
    description: 'Expansão permanente do Digivice: +1 espaço de parceiro (máx. 8 no total).',
    useEffect: { partnerSlots: 1 },
  },
  {
    id: 'iv_dice',
    name: 'Dados de IV',
    aliases: ['dados iv', 'iv', 'reroll', 'dados de iv'],
    price: 200,
    kind: 'tool',
    description: 'Rola novamente os IVs do parceiro selecionado (sorte pura, sem volta).',
    useEffect: { rerollIvs: true },
  },
]

export const DIGIBOT_FOOD_ITEMS: readonly DigibotShopItem[] = DIGIBOT_SHOP_ITEMS.filter(
  (item) => item.kind === 'food'
)

export const DIGIBOT_SHOP_CATEGORIES = [
  {
    id: 'digitama',
    name: 'DigiTama',
    description: 'Choque um DigiTama para adicionar um Digimon à sua equipe.',
    items: DIGIBOT_SHOP_ITEMS.filter((item) => item.kind === 'egg'),
  },
  {
    id: 'catalisadores',
    name: 'Catalisadores',
    description: 'Equipe um catalisador para guiar seu Digimon por uma rota de evolução.',
    items: DIGIBOT_SHOP_ITEMS.filter((item) => item.kind === 'catalyst'),
  },
  {
    id: 'comidas',
    name: 'Comidas',
    description: 'Cuide do seu Digimon com comidas que reduzem o estresse, fortalecem o vínculo ou melhoram atributos.',
    items: DIGIBOT_SHOP_ITEMS.filter((item) => item.kind === 'food' || item.kind === 'consumable'),
  },
  {
    id: 'ferramentas',
    name: 'Ferramentas',
    description: 'Itens úteis para batalhas, treino e expansão do Digivice.',
    items: DIGIBOT_SHOP_ITEMS.filter((item) => item.kind === 'tool'),
  },
] as const

const SHOP_BY_ID = new Map<string, DigibotShopItem>(DIGIBOT_SHOP_ITEMS.map((item) => [item.id, item]))

export function getShopItemById(id: string | undefined): DigibotShopItem | undefined {
  if (!id) return undefined
  return SHOP_BY_ID.get(id)
}

export function findShopItem(rawQuery: string): DigibotShopItem | undefined {
  const norm = normalizeDigimonName(rawQuery)
  if (!norm) return undefined
  const compact = norm.replace(/\s+/g, '')

  for (const item of DIGIBOT_SHOP_ITEMS) {
    if (normalizeDigimonName(item.id) === norm || normalizeDigimonName(item.name) === norm) {
      return item
    }
    if (item.aliases.some((alias) => normalizeDigimonName(alias) === norm)) {
      return item
    }
  }

  for (const item of DIGIBOT_SHOP_ITEMS) {
    const idNorm = normalizeDigimonName(item.id).replace(/\s+/g, '')
    const nameNorm = normalizeDigimonName(item.name).replace(/\s+/g, '')
    if (idNorm.includes(compact) || nameNorm.includes(compact)) {
      return item
    }
    if (item.aliases.some((alias) => normalizeDigimonName(alias).replace(/\s+/g, '').includes(compact))) {
      return item
    }
  }

  return undefined
}

export function findFoodItem(rawQuery: string): DigibotShopItem | undefined {
  const norm = normalizeDigimonName(rawQuery)
  if (!norm) return undefined
  const compact = norm.replace(/\s+/g, '')

  for (const item of DIGIBOT_FOOD_ITEMS) {
    if (normalizeDigimonName(item.id) === norm || normalizeDigimonName(item.name) === norm) {
      return item
    }
    if (item.aliases.some((alias) => normalizeDigimonName(alias) === norm)) {
      return item
    }
  }

  for (const item of DIGIBOT_FOOD_ITEMS) {
    const idNorm = normalizeDigimonName(item.id).replace(/\s+/g, '')
    const nameNorm = normalizeDigimonName(item.name).replace(/\s+/g, '')
    if (idNorm.includes(compact) || nameNorm.includes(compact)) {
      return item
    }
    if (item.aliases.some((alias) => normalizeDigimonName(alias).replace(/\s+/g, '').includes(compact))) {
      return item
    }
  }

  return undefined
}

export function pickAnomalyDropItem(rarity: DigimonRarity, rng: () => number = Math.random): DigibotShopItem | null {
  const dropChance = rarity === 'rare' || rarity === 'mega' ? 0.35 : 0.18
  if (rng() >= dropChance) return null
  const pool = DIGIBOT_SHOP_ITEMS.filter(
    (item) => item.kind !== 'egg' && item.kind !== 'tool' && (item.id !== 'omega_crest' || rarity === 'mega')
  )
  if (!pool.length) return null
  const idx = Math.min(pool.length - 1, Math.floor(rng() * pool.length))
  return pool[idx]
}

export interface MicroEventChoice {
  label: string
  outcomeText: string
  emotions?: Partial<DigimonEmotions>
  bond?: number
  stress?: number
  careMistakes?: number
  xp?: number
  bits?: number
}

export interface DigibotMicroEvent {
  id: string
  title: string
  prompt: string
  choices: readonly [MicroEventChoice, MicroEventChoice, MicroEventChoice]
}

export const DIGIBOT_MICRO_EVENTS: readonly DigibotMicroEvent[] = [
  {
    id: 'corrupted_data',
    title: 'Fragmento de Dados Instável',
    prompt: 'Seu parceiro encontrou um pacote de dados corrompidos pulsando na rede!',
    choices: [
      {
        label: 'Purificar juntos',
        outcomeText: 'Vocês estabilizaram o pacote em segurança. Seu parceiro sente confiança!',
        emotions: { light: 12, harmony: 4 },
        bond: 8,
        stress: -8,
        xp: 12,
      },
      {
        label: 'Absorver poder bruto',
        outcomeText: 'Os dados aumentaram o poder imediato, mas deixaram ruído sombrio e tensão.',
        emotions: { shadow: 15, fury: 8 },
        bond: -2,
        stress: 18,
        xp: 28,
        bits: 10,
      },
      {
        label: 'Converter em Bits',
        outcomeText: 'Você reciclou o fragmento com calma e evitou sobrecarregar o parceiro.',
        emotions: { harmony: 12 },
        bond: 4,
        stress: -5,
        bits: 18,
      },
    ],
  },
  {
    id: 'overclock_sparring',
    title: 'Simulador de Combate em Sobrecarga',
    prompt: 'Uma arena holográfica abriu um desafio de alta intensidade para testar limites.',
    choices: [
      {
        label: 'Forçar limite máximo',
        outcomeText: 'Treino extremo! A fúria disparou e rendeu muito XP, mas o estresse subiu forte.',
        emotions: { fury: 16, shadow: 6 },
        bond: -4,
        stress: 26,
        careMistakes: 1,
        xp: 35,
      },
      {
        label: 'Treino técnico focado',
        outcomeText: 'Movimentos precisos e controlados fortaleceram a disciplina e o vínculo.',
        emotions: { light: 8, harmony: 8 },
        bond: 7,
        stress: 6,
        xp: 18,
      },
      {
        label: 'Recusar e descansar',
        outcomeText: 'Você poupou seu parceiro da sobrecarga. Ele recuperou o fôlego tranquilo.',
        emotions: { harmony: 10, light: 6 },
        bond: 6,
        stress: -22,
      },
    ],
  },
  {
    id: 'stray_digitama',
    title: 'Eco de um Digimon Perdido',
    prompt: 'Um sinal de socorro fraco ecoou perto da sua sessão de chamada.',
    choices: [
      {
        label: 'Ajudar o viajante',
        outcomeText: 'Seu parceiro guiou o sinal até um porto seguro e ficou radiante!',
        emotions: { light: 14, harmony: 6 },
        bond: 10,
        stress: -6,
        bits: 12,
      },
      {
        label: 'Desafiar pelo território',
        outcomeText: 'Uma escaramuça rápida mostrou ferocidade e rendeu experiência.',
        emotions: { fury: 14 },
        bond: 2,
        stress: 12,
        xp: 22,
      },
      {
        label: 'Ignorar e seguir sozinho',
        outcomeText: 'Frieza calculista isolou seu parceiro, alimentando desconfiança.',
        emotions: { shadow: 14 },
        bond: -5,
        stress: 10,
        bits: 15,
      },
    ],
  },
  {
    id: 'quiet_rest',
    title: 'Pausa no Núcleo Digital',
    prompt: 'Os dados ao redor desaceleraram por alguns instantes. Como aproveitar a pausa?',
    choices: [
      {
        label: 'Preparar ração especial',
        outcomeText: 'Refeição reforçada! O estresse caiu e a sintonia aumentou.',
        emotions: { harmony: 14, light: 4 },
        bond: 9,
        stress: -24,
      },
      {
        label: 'Praticar golpes rápidos',
        outcomeText: 'Mesmo na pausa ele quis treinar — um pouco cansativo, mas produtivo.',
        emotions: { fury: 10 },
        bond: 3,
        stress: 12,
        xp: 20,
      },
      {
        label: 'Meditar em silêncio',
        outcomeText: 'Calma profunda alinhou os dados do parceiro com clareza.',
        emotions: { light: 14 },
        bond: 7,
        stress: -18,
        xp: 10,
      },
    ],
  },
]

const EVENT_BY_ID = new Map<string, DigibotMicroEvent>(DIGIBOT_MICRO_EVENTS.map((ev) => [ev.id, ev]))

export function getMicroEventById(id: string | undefined): DigibotMicroEvent | undefined {
  if (!id) return undefined
  return EVENT_BY_ID.get(id)
}

export function pickRandomMicroEvent(rng: () => number = Math.random): DigibotMicroEvent {
  const idx = Math.min(DIGIBOT_MICRO_EVENTS.length - 1, Math.floor(rng() * DIGIBOT_MICRO_EVENTS.length))
  return DIGIBOT_MICRO_EVENTS[idx]
}

export function getDominantEmotion(emotions: DigimonEmotions): DigimonEmotion {
  const order: DigimonEmotion[] = ['light', 'fury', 'harmony', 'shadow']
  let best: DigimonEmotion = 'light'
  let bestVal = -1
  for (const key of order) {
    if (emotions[key] > bestVal) {
      bestVal = emotions[key]
      best = key
    }
  }
  return best
}

export function getDominantStat(digimon: Pick<CaughtDigimon, 'ivs' | 'trainedStats'>): DigimonStatKey {
  let best: DigimonStatKey = 'atk'
  let bestTotal = -1
  const trained: Partial<DigimonIvs> = digimon.trainedStats ?? {}
  for (const key of STAT_KEYS) {
    const total = (digimon.ivs?.[key] ?? 0) + (trained[key] ?? 0)
    if (total > bestTotal) {
      bestTotal = total
      best = key
    }
  }
  return best
}

export interface EvaluatedEvolutionRoute {
  route: EvolutionRoute
  targetSpecies: DigimonSpecies
  eligible: boolean
  blockedReason?: string
  score: number
  reasons: string[]
  consumedCatalyst: boolean
}

export function evaluateEvolutionRoutes(
  digimon: CaughtDigimon,
  species: DigimonSpecies
): EvaluatedEvolutionRoute[] {
  const routes = species.evolutions ?? []
  if (!routes.length) return []

  const dominantEmotion = getDominantEmotion(digimon.emotions)
  const dominantStat = getDominantStat(digimon)

  const results: EvaluatedEvolutionRoute[] = []
  for (const route of routes) {
    const targetSpecies = getDigimonSpeciesById(route.targetId)
    if (!targetSpecies) continue

    let blockedReason: string | undefined
    const darkChipActive = digimon.equippedCatalyst === 'dark_chip'

    if (route.requiresCatalyst && digimon.equippedCatalyst !== route.requiresCatalyst) {
      const item = getShopItemById(route.requiresCatalyst)
      blockedReason = `Requer ${item ? item.name : route.requiresCatalyst}`
    } else if (route.requiresBondMin !== undefined && digimon.bond < route.requiresBondMin) {
      blockedReason = `Requer Vínculo ≥ ${route.requiresBondMin}`
    } else if (
      route.requiresCareMistakesMin !== undefined &&
      digimon.careMistakes < route.requiresCareMistakesMin &&
      !(route.isDark && darkChipActive)
    ) {
      blockedReason = `Requer ≥ ${route.requiresCareMistakesMin} erros de cuidado (ou Chip Sombrio)`
    } else if (route.requiresMaxCareMistakes !== undefined && digimon.careMistakes > route.requiresMaxCareMistakes) {
      blockedReason = `Exige ≤ ${route.requiresMaxCareMistakes} erros de cuidado`
    }

    let score = 10
    const reasons: string[] = []
    let consumedCatalyst = false

    if (route.requiresCatalyst && digimon.equippedCatalyst === route.requiresCatalyst) {
      const item = getShopItemById(route.requiresCatalyst)
      score += 100
      consumedCatalyst = true
      reasons.push(`Catalisador (${item?.name ?? route.requiresCatalyst})`)
    } else if (route.preferredCatalyst && digimon.equippedCatalyst === route.preferredCatalyst) {
      const item = getShopItemById(route.preferredCatalyst)
      score += 100
      consumedCatalyst = true
      reasons.push(`Catalisador (${item?.name ?? route.preferredCatalyst})`)
    }

    if (route.isDark && darkChipActive) {
      score += 80
      consumedCatalyst = true
      reasons.push('Chip Sombrio')
    }

    if (route.isDark && (digimon.careMistakes >= (route.requiresCareMistakesMin ?? 1) || digimon.stress >= 80)) {
      score += 50 + digimon.careMistakes * 8
      reasons.push(`Sobrecarga / Erros (${digimon.careMistakes})`)
    }

    if (route.preferredEmotion) {
      const val = digimon.emotions[route.preferredEmotion]
      score += Math.round(val * 0.4)
      if (route.preferredEmotion === dominantEmotion) {
        score += 35
        reasons.push(EMOTION_META[route.preferredEmotion].label)
      }
    }

    if (route.preferredStat && route.preferredStat === dominantStat) {
      score += 20
      reasons.push(`Atributo ${STAT_LABELS[route.preferredStat]}`)
    }

    if (route.requiresBondMin !== undefined && digimon.bond >= route.requiresBondMin) {
      score += 15
      reasons.push(`Vínculo (${digimon.bond})`)
    }

    results.push({
      route,
      targetSpecies,
      eligible: !blockedReason,
      blockedReason,
      score,
      reasons,
      consumedCatalyst,
    })
  }

  return results.sort((a, b) => {
    if (a.eligible !== b.eligible) return a.eligible ? -1 : 1
    return b.score - a.score || a.route.minLevel - b.route.minLevel
  })
}

export function pickNextEvolution(
  digimon: CaughtDigimon,
  species: DigimonSpecies
): EvaluatedEvolutionRoute | null {
  const candidates = evaluateEvolutionRoutes(digimon, species).filter(
    (entry) => entry.eligible && digimon.level >= entry.route.minLevel
  )
  return candidates[0] ?? null
}

export function formatRouteHint(route: EvolutionRoute): string {
  const parts: string[] = [`Lv.${route.minLevel}`]
  if (route.requiresCatalyst) {
    const item = getShopItemById(route.requiresCatalyst)
    parts.push(`${item?.name ?? route.requiresCatalyst}`)
  } else if (route.preferredCatalyst) {
    const item = getShopItemById(route.preferredCatalyst)
    parts.push(`${item?.name ?? route.preferredCatalyst} (ou natural)`)
  }
  if (route.preferredEmotion) {
    parts.push(EMOTION_META[route.preferredEmotion].label)
  }
  if (route.preferredStat) {
    parts.push(STAT_LABELS[route.preferredStat])
  }
  if (route.requiresBondMin !== undefined) {
    parts.push(`Vínculo ≥ ${route.requiresBondMin}`)
  }
  if (route.requiresCareMistakesMin !== undefined) {
    parts.push(`≥ ${route.requiresCareMistakesMin} erros`)
  }
  if (route.requiresMaxCareMistakes !== undefined) {
    parts.push(`≤ ${route.requiresMaxCareMistakes} erros`)
  }
  if (route.isDark) {
    parts.push('Dark')
  }
  return parts.join(' • ')
}

export function formatEmotionSummary(emotions: DigimonEmotions): string {
  return (['light', 'fury', 'harmony', 'shadow'] as const)
    .map((key) => `${EMOTION_META[key].label}: **${emotions[key]}**`)
    .join(' • ')
}
