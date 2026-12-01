import type { ChatBotEmbed, ChatMention, ChatMessage } from '../../types/chat'
import { DIGIBOT_ID } from '../../utils/roomChannels'
import {
  ALLOWED_PICK_STARTER_IDS,
  DIGIMON_SPECIES,
  IN_TRAINING_SPECIES_IDS,
  ROOKIE_SPECIES_IDS,
  STARTER_DIGIMON_IDS,
  buildDigimonHint,
  fetchDigimonDescription,
  findDigimonSpeciesByName,
  getDigimonArtworkUrl,
  getDigimonSpeciesById,
  getEvolutionRoutes,
  getPriorSpeciesIds,
  normalizeDigimonName,
  pickRandomWildDigimon,
  type DigimonSpecies,
  type DigimonStatKey,
} from './digimonCatalog'
import {
  DIGIBOT_SHOP_ITEMS,
  EMOTION_META,
  STAT_KEYS,
  STAT_LABELS,
  evaluateEvolutionRoutes,
  findShopItem,
  formatEmotionSummary,
  formatRouteHint,
  getDominantEmotion,
  getMicroEventById,
  getShopItemById,
  pickAnomalyDropItem,
  pickRandomMicroEvent,
  type DigibotMicroEvent,
} from './digimonEvolution'
import {
  MAX_TAMER_DIGIMONS,
  addInventoryItem,
  adjustBond,
  adjustStress,
  applyEmotionDelta,
  canAddPartner,
  consumeInventoryItem,
  createCaughtDigimon,
  dedigivolveSelectedDigimon,
  getDigibotSpaceState,
  getOrCreateTamer,
  getSelectedDigimon,
  grantDigimonXp,
  grantSelectedDigimonXp,
  registerDigimonCatch,
  rollDigimonIvs,
  saveDigibotSpaceState,
  type CaughtDigimon,
  type DigibotSpaceState,
  type DigimonXpGainResult,
  type TamerProfile,
  type WildDigimonSpawn,
} from './digimonStore'

const BOT_SENDER_ID = `bot:${DIGIBOT_ID}`
const BOT_SENDER_NAME = 'DigiBot'
const BOT_ACCENT_COLOR = '#f59f00'
const AUTO_SPAWN_COOLDOWN_MS = 12_000
const MANUAL_SPAWN_COOLDOWN_MS = 8_000
const CARE_COOLDOWN_MS = 30_000
const MANUAL_EVENT_COOLDOWN_MS = 5 * 60_000
const CALL_BITS_PER_TICK = 5
const CALL_XP_PER_TICK = 10
const CALL_TICK_MIN_GAP_MS = 55_000
const AUTO_EVENT_COOLDOWN_MS = 10 * 60_000

const processedMessageIds = new Set<string>()

function rememberProcessedMessage(id: string): boolean {
  if (processedMessageIds.has(id)) return false
  processedMessageIds.add(id)
  if (processedMessageIds.size > 500) {
    const oldest = processedMessageIds.values().next().value
    if (oldest) processedMessageIds.delete(oldest)
  }
  return true
}

export function clearProcessedDigibotMessages(): void {
  processedMessageIds.clear()
}

export interface ParsedDigibotInvocation {
  command: string
  args: string
}

const COMMAND_ALIASES: Record<string, string> = {
  intercept: 'intercept',
  confrontar: 'intercept',
  c: 'intercept',
  catch: 'intercept',
  capturar: 'intercept',
  scan: 'intercept',
  h: 'hint',
  hint: 'hint',
  dica: 'hint',
  anomaly: 'anomaly',
  invasao: 'anomaly',
  spawn: 'anomaly',
  invocar: 'anomaly',
  hatch: 'hatch',
  chocar: 'hatch',
  ovo: 'hatch',
  d: 'digimon',
  dg: 'digimon',
  digimon: 'digimon',
  time: 'digimon',
  i: 'info',
  info: 'info',
  s: 'select',
  select: 'select',
  dex: 'digidex',
  digidex: 'digidex',
  start: 'start',
  preview: 'preview',
  ver: 'preview',
  pick: 'pick',
  nick: 'nickname',
  nickname: 'nickname',
  release: 'release',
  top: 'ranking',
  ranking: 'ranking',
  bal: 'ranking',
  tree: 'tree',
  evo: 'tree',
  teia: 'tree',
  care: 'care',
  cuidar: 'care',
  train: 'train',
  treinar: 'train',
  event: 'event',
  evento: 'event',
  shop: 'shop',
  loja: 'shop',
  buy: 'buy',
  comprar: 'buy',
  catalyst: 'catalyst',
  item: 'catalyst',
  catalisador: 'catalyst',
  dedigivolve: 'dedigivolve',
  regredir: 'dedigivolve',
  digihelp: 'digihelp',
  regras: 'digihelp',
  rules: 'digihelp',
  guia: 'digihelp',
  help: 'help',
  ajuda: 'help',
}

export function parseDigibotInvocation(content: string, mentions?: ChatMention[]): ParsedDigibotInvocation | null {
  const trimmed = content.trim()
  if (!trimmed) return null

  if (trimmed.startsWith('/')) {
    const withoutSlash = trimmed.slice(1).trim()
    if (!withoutSlash) return null
    const spaceIdx = withoutSlash.search(/\s/)
    const rawCmd = (spaceIdx === -1 ? withoutSlash : withoutSlash.slice(0, spaceIdx)).toLowerCase()
    const command = COMMAND_ALIASES[rawCmd]
    if (!command) return null
    const args = spaceIdx === -1 ? '' : withoutSlash.slice(spaceIdx + 1).trim()
    return { command, args }
  }

  const hasBotMention = Array.isArray(mentions) && mentions.some((m) => m.kind === 'bot' && m.id === DIGIBOT_ID)
  const mentionPrefixMatch = /^@(digibot|digimon)\b[\s,:-]*(.*)$/iu.exec(trimmed)
  if (!hasBotMention && !mentionPrefixMatch) return null

  let body = mentionPrefixMatch
    ? mentionPrefixMatch[2].trim()
    : trimmed.replace(/@(digibot|digimon)\b/giu, '').trim()
  if (body.startsWith('/')) body = body.slice(1).trim()
  if (!body) return { command: 'help', args: '' }

  const spaceIdx = body.search(/\s/)
  const rawCmd = (spaceIdx === -1 ? body : body.slice(0, spaceIdx)).toLowerCase()
  const command = COMMAND_ALIASES[rawCmd]
  if (!command) {
    return { command: 'help', args: '' }
  }
  const args = spaceIdx === -1 ? '' : body.slice(spaceIdx + 1).trim()
  return { command, args }
}

interface BotMentionTarget {
  id: string
  name: string
}

function makeBotReply(
  channelId: string,
  content: string,
  botEmbed?: ChatBotEmbed,
  timestamp?: number,
  mentionTarget?: BotMentionTarget
): ChatMessage {
  const mentionName = mentionTarget?.name.trim()
  const shouldMention = Boolean(mentionTarget?.id && mentionName)
  const mentionPrefix = shouldMention ? `@${mentionName}` : ''
  const finalContent = shouldMention
    ? content
      ? `${mentionPrefix} ${content}`
      : mentionPrefix
    : content
  const mentions: ChatMention[] | undefined = shouldMention
    ? [
        {
          kind: 'person',
          id: mentionTarget!.id,
          name: mentionName!,
          start: 0,
          end: mentionPrefix.length,
        },
      ]
    : undefined

  return {
    id: `bot-${DIGIBOT_ID}-${Math.random().toString(36).slice(2, 10)}`,
    senderId: BOT_SENDER_ID,
    senderName: BOT_SENDER_NAME,
    channelId,
    content: finalContent,
    timestamp: timestamp ?? Date.now(),
    status: 'delivered',
    botId: DIGIBOT_ID,
    ...(mentions ? { mentions } : {}),
    ...(botEmbed ? { botEmbed } : {}),
  }
}

function createWildSpawn(
  channelId: string,
  now: number,
  rng: () => number = Math.random
): { spawn: WildDigimonSpawn; species: DigimonSpecies } {
  const { species, rareData } = pickRandomWildDigimon(rng)
  const level = 3 + Math.floor(rng() * 33)
  const { ivs, ivPercent } = rollDigimonIvs(rng)
  const spawn: WildDigimonSpawn = {
    spawnId: `dspawn-${Math.random().toString(36).slice(2, 10)}`,
    speciesId: species.id,
    rareData,
    level,
    ivs,
    ivPercent,
    spawnedAt: now,
    channelId,
  }
  return { spawn, species }
}

function formatDigimonDisplayName(species: DigimonSpecies, d: Pick<CaughtDigimon, 'nickname' | 'rareData'>): string {
  const badge = d.rareData ? '[Raro] ' : ''
  return d.nickname ? `${badge}${species.name} "${d.nickname}"` : `${badge}${species.name}`
}

function getEvolutionChainLabel(species: DigimonSpecies): string {
  const parts: string[] = [species.name]
  const visited = new Set<number>([species.id])
  let current: DigimonSpecies | undefined = species
  while (current?.evolvesTo) {
    const next = getDigimonSpeciesById(current.evolvesTo.id)
    if (!next || visited.has(next.id)) break
    visited.add(next.id)
    parts.push(`${next.name} (Lv.${current.evolvesTo.level})`)
    current = next
  }
  const primaryChain = parts.join(' → ')

  const direct = getEvolutionRoutes(species.id)
  if (direct.length > 1) {
    const branches = direct
      .slice(0, 5)
      .map((r) => {
        const target = getDigimonSpeciesById(r.targetId)
        return target ? `• ${target.name} (${formatRouteHint(r)})` : ''
      })
      .filter(Boolean)
    return `${primaryChain}\n**Ramos diretos:**\n${branches.join('\n')}`
  }

  return primaryChain
}

function buildXpNotificationReply(
  channelId: string,
  tamer: TamerProfile,
  xpResult: DigimonXpGainResult,
  timestamp: number,
  replyTarget: BotMentionTarget
): ChatMessage | null {
  if (!xpResult.leveledUpTo && !xpResult.evolvedToSpeciesId) return null
  const species = getDigimonSpeciesById(xpResult.digimon.speciesId)!
  const isEvo = Boolean(xpResult.evolvedToSpeciesId)
  const reasonText = xpResult.evolutionReasons?.length
    ? `\n**Motivo:** ${xpResult.evolutionReasons.join(' • ')}`
    : ''
  const title = isEvo
    ? xpResult.isDarkEvolution
      ? `Dark Digivolution! ${xpResult.evolvedFromName} corrompeu para ${species.name}!`
      : `${xpResult.evolvedFromName} digievoluiu para ${species.name}!`
    : `${species.name} subiu para o nível ${xpResult.leveledUpTo}!`

  return makeBotReply(
    channelId,
    '',
    {
      title,
      description:
        `Digiescolhido: **${tamer.name}** • Nível atual: **Lv. ${xpResult.digimon.level}**` + reasonText,
      color: xpResult.isDarkEvolution ? '#e64980' : '#40c057',
      thumbnailUrl: getDigimonArtworkUrl(species),
      footer: isEvo ? 'Use /tree para explorar os próximos caminhos da teia' : undefined,
    },
    timestamp,
    replyTarget
  )
}

function buildMicroEventReply(
  channelId: string,
  ev: DigibotMicroEvent,
  instanceId: string,
  partnerName: string,
  timestamp: number,
  replyTarget: BotMentionTarget
): ChatMessage {
  return makeBotReply(
    channelId,
    '',
    {
      title: `Micro-Evento: ${ev.title}`,
      description:
        `${ev.prompt}\n\n` +
        `Parceiro vinculado: **${partnerName}**\n` +
        ev.choices.map((c, idx) => `**${idx + 1}.** ${c.label}`).join('\n'),
      color: '#fab005',
      footer: 'Escolha uma opção abaixo ou use /event <1|2|3>',
      actions: ev.choices.map((c, idx) => ({
        id: `event-choice-${idx + 1}`,
        label: c.label,
        command: `/event ${instanceId} ${idx + 1}`,
        variant: idx === 0 ? 'primary' : 'secondary',
        autoSubmit: true,
      })),
    },
    timestamp,
    replyTarget
  )
}

function buildAnomalyEmbed(spawn: WildDigimonSpawn, species: DigimonSpecies, description?: string | null): ChatBotEmbed {
  const rarityLabel: Record<DigimonSpecies['rarity'], string> = {
    common: 'Comum',
    uncommon: 'Incomum',
    rare: 'Raro',
    mega: 'Mega / Lendário',
  }
  return {
    title: 'Uma Anomalia Digital invadiu o canal!',
    description:
      (description ? `${description}\n\n` : '') +
      `Identifique e intercepte o invasor com \`/intercept <nome>\` para ganhar **Bits**, **XP bônus** no seu parceiro e chance de **Catalisador**!`,
    color: species.rarity === 'mega' ? '#e64980' : BOT_ACCENT_COLOR,
    imageUrl: getDigimonArtworkUrl(species),
    fields: [
      { name: 'Estágio', value: species.stage, inline: true },
      { name: 'Atributo', value: species.attribute, inline: true },
      { name: 'Raridade', value: rarityLabel[species.rarity], inline: true },
      { name: 'Nível', value: `Lv. ${spawn.level}`, inline: true },
    ],
    footer: 'Anomalia Digital • Não captura — fortalece seu parceiro! Use /hint para dica',
    actions: [
      { id: 'hint', label: 'Dica', command: '/hint', variant: 'secondary', autoSubmit: true },
      { id: 'intercept', label: 'Interceptar', command: '/intercept ', variant: 'primary', autoSubmit: false },
    ],
  }
}

function resolveTamerDigimon(
  tamer: ReturnType<typeof getOrCreateTamer>,
  rawIndex: string
): { digimon: CaughtDigimon; index: number } | null {
  if (!tamer.digimons.length) return null
  if (!rawIndex) {
    const selectedIdx = tamer.digimons.findIndex((d) => d.uid === tamer.selectedDigimonUid)
    const idx = selectedIdx !== -1 ? selectedIdx : 0
    return { digimon: tamer.digimons[idx], index: idx + 1 }
  }
  const num = Number.parseInt(rawIndex, 10)
  if (!Number.isFinite(num) || num < 1 || num > tamer.digimons.length) return null
  return { digimon: tamer.digimons[num - 1], index: num }
}

export interface ProcessDigibotInput {
  roomId?: string | null
  channelId: string
  messageId: string
  senderId: string
  tamerId?: string
  senderName: string
  content: string
  mentions?: ChatMention[]
  now?: number
  rng?: () => number
  skipDescriptionFetch?: boolean
}

export async function processDigibotMessage(input: ProcessDigibotInput): Promise<ChatMessage[]> {
  if (!rememberProcessedMessage(input.messageId)) return []

  const now = input.now ?? Date.now()
  const rng = input.rng ?? Math.random
  const resolvedTamerId = input.tamerId || input.senderId
  const state: DigibotSpaceState = getDigibotSpaceState(input.roomId)
  const tamer = getOrCreateTamer(state, resolvedTamerId, input.senderName)
  const replyTarget: BotMentionTarget = { id: resolvedTamerId, name: input.senderName }
  const replies: ChatMessage[] = []

  const invocation = parseDigibotInvocation(input.content, input.mentions)

  if (invocation) {
    const { command, args } = invocation

    if (command === 'help') {
      replies.push(
        makeBotReply(
          input.channelId,
          '',
          {
            title: 'DigiBot no Lira — Comandos',
            description: 'Você pode usar comandos com `/` ou mencionando `@DigiBot`.',
            color: BOT_ACCENT_COLOR,
            fields: [
              { name: 'Anomalias', value: '`/anomaly`, `/hint`, `/intercept <nome>` (dá Bits, XP e drops)', inline: false },
              { name: 'Digivice (máx. 5)', value: '`/start`, `/pick`, `/hatch`, `/digimon`, `/select <nº>`, `/info [nº]`', inline: false },
              { name: 'Evolução & Cuidado', value: '`/tree [espécie]`, `/care`, `/train <stat>`, `/event`, `/dedigivolve`', inline: false },
              { name: 'Loja & Coleção', value: '`/shop`, `/buy <item>`, `/catalyst`, `/digidex`, `/nickname`, `/release`, `/ranking`, `/digihelp`', inline: false },
            ],
            footer: 'XP e Bits são ganhos por tempo em chamada de voz (mesmo sozinho!).',
            actions: [
              { id: 'digihelp', label: 'Ler Regras (/digihelp)', command: '/digihelp', variant: 'primary', autoSubmit: true },
            ],
          },
          now + 1,
          replyTarget
        )
      )
      saveDigibotSpaceState(input.roomId, state)
      return replies
    }

    if (command === 'digihelp') {
      replies.push(
        makeBotReply(
          input.channelId,
          '',
          {
            title: 'Guia & Regras do DigiBot',
            description: 'Entenda como criar, treinar e digievoluir seus parceiros pela teia evolutiva no Lira:',
            color: '#4c6ef5',
            fields: [
              {
                name: 'XP & Bits por Chamada',
                value:
                  'Fique em uma zona de chamada (mesmo sozinho!) ou em chamada por proximidade para ganhar **+10 XP** no parceiro ativo e **+5 Bits** por minuto. Conversar no chat não dá XP nem altera emoções.',
                inline: false,
              },
              {
                name: 'Teia de Evolução & De-Digivolution',
                value:
                  'Cada espécie tem múltiplos caminhos que se ramificam e reconvergem. A rota depende das **4 emoções** (Luz, Fúria, Harmonia, Sombra), **Vínculo**, **Atributo treinado**, **Erros de Cuidado** e **Catalisadores**. Use `/tree` para ver a teia e `/dedigivolve` para regredir 1 estágio (+5 ABI) e explorar outro galho.',
                inline: false,
              },
              {
                name: 'Cuidado, Treino & Dark Digivolution',
                value:
                  'Use `/care` (cooldown 30s) para aliviar estresse e aumentar vínculo. `/train <stat>` fortalece um atributo (+8 Fúria, +22 Estresse), mas **treinar com Estresse ≥ 70** (ou ficar 3 min em chamada com Estresse ≥ 80) gera **Erros de Cuidado** e abre **Dark Digivolution**.',
                inline: false,
              },
              {
                name: 'Micro-Eventos',
                value:
                  'Acontecem a cada **10 min** em chamada (ou manualmente com `/event` a cada **5 min**). Suas escolhas moldam a personalidade do parceiro.',
                inline: false,
              },
              {
                name: 'Digivice (máx. 5 parceiros) & DigiTamas',
                value:
                  'Você pode manter até **5 parceiros** simultâneos. Novos parceiros nascem comprando **DigiTamas** na `/shop` e chocando com `/hatch` (sempre em In-Training Lv.1 ou Rookie Lv.5). Libere espaço com `/release <nº>`.',
                inline: false,
              },
              {
                name: 'Anomalias Digitais',
                value:
                  'Anomalias surgem no canal (`/anomaly` ou atividade no chat). Intercepte com `/intercept <nome>` para ganhar **+25 a +75 Bits**, **+15 a +35 XP bônus** no parceiro ativo e chance de dropar **Catalisadores** — sem capturar Digimons prontos.',
                inline: false,
              },
            ],
            footer: 'Use /help para a lista rápida de comandos',
            actions: [
              { id: 'rules-start', label: 'Começar (/start)', command: '/start', variant: 'primary', autoSubmit: true },
              { id: 'rules-tree', label: 'Ver Teia (/tree)', command: '/tree', variant: 'secondary', autoSubmit: true },
              { id: 'rules-shop', label: 'Loja (/shop)', command: '/shop', variant: 'secondary', autoSubmit: true },
            ],
          },
          now + 1,
          replyTarget
        )
      )
      saveDigibotSpaceState(input.roomId, state)
      return replies
    }

    if (command === 'start' && !args) {
      const starters = STARTER_DIGIMON_IDS.map((id) => getDigimonSpeciesById(id)!).map(
        (s) => `• **${s.name}** (${s.attribute} • ${s.stage})`
      )
      const agumon = getDigimonSpeciesById(2)!
      replies.push(
        makeBotReply(
          input.channelId,
          '',
          {
            title: `Bem-vindo ao Mundo Digital, ${tamer.name}!`,
            description:
              `Clique em um Digimon para ver sua imagem e características antes de confirmar, ou use \`/pick <nome>\`:\n` +
              starters.join('\n'),
            color: '#40c057',
            thumbnailUrl: getDigimonArtworkUrl(agumon),
            footer: 'Clicar abre a prévia — nada é escolhido até você confirmar.',
            actions: STARTER_DIGIMON_IDS.map((id) => {
              const s = getDigimonSpeciesById(id)!
              return {
                id: `preview-${s.id}`,
                label: s.name,
                command: `/preview ${s.name.toLowerCase()}`,
                variant: 'secondary',
                autoSubmit: true,
              }
            }),
          },
          now + 1,
          replyTarget
        )
      )
      saveDigibotSpaceState(input.roomId, state)
      return replies
    }

    if (command === 'preview' || (command === 'start' && args)) {
      const species = findDigimonSpeciesByName(args)
      if (!species) {
        replies.push(
          makeBotReply(
            input.channelId,
            `Informe um Digimon válido para visualizar. Ex.: \`/preview agumon\` ou veja os iniciais com \`/start\`.`,
            undefined,
            now + 1,
            replyTarget
          )
        )
        saveDigibotSpaceState(input.roomId, state)
        return replies
      }

      const description = input.skipDescriptionFetch ? null : await fetchDigimonDescription(species.apiId)
      const [hp, atk, def, spa, spd, spe] = species.baseStats
      const canConfirmStarter =
        !tamer.starterClaimed &&
        tamer.digimons.length === 0 &&
        ALLOWED_PICK_STARTER_IDS.includes(species.id as (typeof ALLOWED_PICK_STARTER_IDS)[number])

      const actions = [
        ...(canConfirmStarter
          ? [
              {
                id: 'confirm-pick',
                label: `Confirmar ${species.name}`,
                command: `/pick ${species.name.toLowerCase()}`,
                variant: 'primary' as const,
                autoSubmit: true,
              },
            ]
          : []),
        ...STARTER_DIGIMON_IDS.filter((id) => id !== species.id).map((id) => {
          const other = getDigimonSpeciesById(id)!
          return {
            id: `preview-${other.id}`,
            label: `Ver ${other.name}`,
            command: `/preview ${other.name.toLowerCase()}`,
            variant: 'secondary' as const,
            autoSubmit: true,
          }
        }),
      ]

      replies.push(
        makeBotReply(
          input.channelId,
          '',
          {
            title: `Prévia do Parceiro — ${species.name}`,
            description:
              (description ? `${description}\n\n` : '') +
              (canConfirmStarter
                ? `Clique em **Confirmar ${species.name}** abaixo se quiser começar sua jornada com ele, ou explore os outros iniciais.`
                : tamer.digimons.length > 0
                ? `Você já iniciou sua jornada (use \`/digimon\` para ver sua equipe).`
                : `Use \`/start\` para ver os parceiros iniciais disponíveis.`),
            color: '#40c057',
            imageUrl: getDigimonArtworkUrl(species),
            fields: [
              { name: 'Estágio', value: species.stage, inline: true },
              { name: 'Atributo', value: species.attribute, inline: true },
              { name: 'Ramos de Digievolução', value: getEvolutionChainLabel(species), inline: false },
              {
                name: 'Atributos Base',
                value: `HP ${hp} • ATK ${atk} • DEF ${def}\nSPA ${spa} • SPD ${spd} • SPE ${spe}`,
                inline: false,
              },
            ],
            footer: canConfirmStarter ? 'Nenhuma escolha feita ainda — confirme quando decidir!' : 'DigiBot • Prévia de espécie',
            actions,
          },
          now + 1,
          replyTarget
        )
      )
      saveDigibotSpaceState(input.roomId, state)
      return replies
    }

    if (command === 'pick') {
      if (tamer.starterClaimed || tamer.digimons.length > 0) {
        replies.push(
          makeBotReply(
            input.channelId,
            `Você já resgatou seu parceiro inicial! Use \`/digimon\` para ver seu time ou compre um DigiTama em \`/shop\`.`,
            undefined,
            now + 1,
            replyTarget
          )
        )
        saveDigibotSpaceState(input.roomId, state)
        return replies
      }
      const species = findDigimonSpeciesByName(args)
      if (!species || !ALLOWED_PICK_STARTER_IDS.includes(species.id as (typeof ALLOWED_PICK_STARTER_IDS)[number])) {
        replies.push(
          makeBotReply(
            input.channelId,
            `Escolha um parceiro inicial válido: Agumon, Gabumon, Patamon ou Veemon (ou outro Rookie clássico). Ex.: \`/pick agumon\`.`,
            undefined,
            now + 1,
            replyTarget
          )
        )
        saveDigibotSpaceState(input.roomId, state)
        return replies
      }
      const { ivs, ivPercent } = rollDigimonIvs(rng)
      const starter = createCaughtDigimon({ speciesId: species.id, rareData: false, level: 5, ivs, ivPercent, now })
      registerDigimonCatch(tamer, starter)
      tamer.starterClaimed = true
      tamer.bits += 100
      saveDigibotSpaceState(input.roomId, state)

      replies.push(
        makeBotReply(
          input.channelId,
          '',
          {
            title: `${tamer.name} fez parceria com ${species.name}!`,
            description: `Seu **${species.name}** Lv. 5 (${ivPercent}% dados) já está selecionado para ganhar XP e Bits por **tempo em chamada** (mesmo sozinho) e reagir a micro-eventos! Você também ganhou **100 Bits**.`,
            color: '#40c057',
            thumbnailUrl: getDigimonArtworkUrl(species),
            footer: 'Use /info, /tree ou /care para acompanhar sua evolução',
          },
          now + 1,
          replyTarget
        )
      )
      return replies
    }

    if (command === 'anomaly') {
      if (state.activeSpawn) {
        const existingSpecies = getDigimonSpeciesById(state.activeSpawn.speciesId)!
        replies.push(
          makeBotReply(
            input.channelId,
            `Já há uma Anomalia Digital ativa no canal! Use \`/hint\` para dica ou \`/intercept <nome>\` para derrotá-la.`,
            buildAnomalyEmbed(state.activeSpawn, existingSpecies),
            now + 1,
            replyTarget
          )
        )
        saveDigibotSpaceState(input.roomId, state)
        return replies
      }
      if (now - state.lastManualSpawnAt < MANUAL_SPAWN_COOLDOWN_MS) {
        const waitSec = Math.ceil((MANUAL_SPAWN_COOLDOWN_MS - (now - state.lastManualSpawnAt)) / 1000)
        replies.push(
          makeBotReply(
            input.channelId,
            `Aguarde ${waitSec}s antes de detectar outra Anomalia manualmente.`,
            undefined,
            now + 1,
            replyTarget
          )
        )
        saveDigibotSpaceState(input.roomId, state)
        return replies
      }
      const { spawn, species } = createWildSpawn(input.channelId, now, rng)
      state.activeSpawn = spawn
      state.lastSpawnAt = now
      state.lastManualSpawnAt = now
      state.messageCounter = 0
      saveDigibotSpaceState(input.roomId, state)
      const description = input.skipDescriptionFetch ? null : await fetchDigimonDescription(species.apiId)
      replies.push(makeBotReply(input.channelId, '', buildAnomalyEmbed(spawn, species, description), now + 1))
      return replies
    }

    if (command === 'hint') {
      if (!state.activeSpawn) {
        replies.push(
          makeBotReply(
            input.channelId,
            `Não há nenhuma Anomalia Digital ativa agora. Converse no canal ou use \`/anomaly\`.`,
            undefined,
            now + 1,
            replyTarget
          )
        )
        saveDigibotSpaceState(input.roomId, state)
        return replies
      }
      const species = getDigimonSpeciesById(state.activeSpawn.speciesId)!
      if (!state.activeSpawn.hintText) {
        state.activeSpawn.hintText = buildDigimonHint(species.name, rng)
        saveDigibotSpaceState(input.roomId, state)
      }
      replies.push(
        makeBotReply(
          input.channelId,
          `Dica da Anomalia Digital: \`${state.activeSpawn.hintText}\` (${species.stage} • ${species.attribute})`,
          undefined,
          now + 1,
          replyTarget
        )
      )
      return replies
    }

    if (command === 'intercept') {
      if (!state.activeSpawn) {
        replies.push(
          makeBotReply(
            input.channelId,
            `Não há nenhuma Anomalia Digital no canal agora. Use \`/anomaly\` para rastrear uma!`,
            undefined,
            now + 1,
            replyTarget
          )
        )
        saveDigibotSpaceState(input.roomId, state)
        return replies
      }
      if (!args) {
        replies.push(
          makeBotReply(input.channelId, `Informe o nome do Digimon invasor. Ex.: \`/intercept agumon\`.`, undefined, now + 1, replyTarget)
        )
        saveDigibotSpaceState(input.roomId, state)
        return replies
      }
      const guessed = findDigimonSpeciesByName(args)
      const spawn = state.activeSpawn
      const targetSpecies = getDigimonSpeciesById(spawn.speciesId)!
      const isDirectNormalizedMatch = normalizeDigimonName(args) === normalizeDigimonName(targetSpecies.name)
      if (!isDirectNormalizedMatch && guessed?.id !== targetSpecies.id) {
        replies.push(
          makeBotReply(
            input.channelId,
            `Esse não é o Digimon da anomalia! Tente novamente ou use \`/hint\`.`,
            undefined,
            now + 1,
            replyTarget
          )
        )
        saveDigibotSpaceState(input.roomId, state)
        return replies
      }

      state.activeSpawn = null
      const bitsByRarity: Record<DigimonSpecies['rarity'], number> = {
        common: 25,
        uncommon: 35,
        rare: 50,
        mega: 75,
      }
      const xpByRarity: Record<DigimonSpecies['rarity'], number> = {
        common: 15,
        uncommon: 15,
        rare: 25,
        mega: 35,
      }
      const rewardBits = bitsByRarity[targetSpecies.rarity] + (spawn.rareData ? 25 : 0)
      const bonusXp = xpByRarity[targetSpecies.rarity]
      tamer.bits += rewardBits
      if (!tamer.digidexIds.includes(targetSpecies.id)) {
        tamer.digidexIds.push(targetSpecies.id)
      }

      const selectedPartner = getSelectedDigimon(tamer)
      const partnerSpecies = selectedPartner ? getDigimonSpeciesById(selectedPartner.speciesId) : undefined
      const xpResult = selectedPartner
        ? grantSelectedDigimonXp(tamer, bonusXp, now, { bypassCooldown: true })
        : null

      const droppedItem = pickAnomalyDropItem(targetSpecies.rarity, rng)
      if (droppedItem) {
        addInventoryItem(tamer, droppedItem.id, 1)
      }
      saveDigibotSpaceState(input.roomId, state)

      const lines: string[] = [
        `Você neutralizou **${spawn.rareData ? '[Raro] ' : ''}${targetSpecies.name}** (${targetSpecies.stage}) e recebeu **+${rewardBits} Bits**!`,
      ]
      if (partnerSpecies) {
        lines.push(`Seu parceiro **${partnerSpecies.name}** absorveu **+${bonusXp} XP** dos dados da anomalia!`)
      } else {
        lines.push(`Escolha um parceiro com \`/start\` para também absorver XP nas anomalias.`)
      }
      if (droppedItem) {
        lines.push(`**Drop raro!** Você encontrou **${droppedItem.name}** (adicionado à mochila).`)
      }

      replies.push(
        makeBotReply(
          input.channelId,
          '',
          {
            title: `Anomalia Interceptada por ${tamer.name}!`,
            description: lines.join('\n'),
            color: spawn.rareData ? '#fcc419' : '#40c057',
            thumbnailUrl: getDigimonArtworkUrl(targetSpecies),
            footer: `Saldo: ${tamer.bits} Bits • Use /shop para comprar DigiTamas e catalisadores`,
            actions: droppedItem
              ? [
                  {
                    id: 'use-drop',
                    label: droppedItem.kind === 'consumable' ? `Usar ${droppedItem.name}` : `Equipar ${droppedItem.name}`,
                    command: `/catalyst ${droppedItem.id}`,
                    variant: 'primary',
                    autoSubmit: true,
                  },
                ]
              : undefined,
          },
          now + 1,
          replyTarget
        )
      )

      if (xpResult) {
        const evoMsg = buildXpNotificationReply(input.channelId, tamer, xpResult, now + 2, replyTarget)
        if (evoMsg) replies.push(evoMsg)
      }
      return replies
    }

    if (command === 'hatch') {
      if (!canAddPartner(tamer)) {
        replies.push(
          makeBotReply(
            input.channelId,
            `Seu Digivice atingiu o limite máximo de **${MAX_TAMER_DIGIMONS}/${MAX_TAMER_DIGIMONS} parceiros**! Use \`/release <nº>\` para abrir espaço antes de chocar outro DigiTama.`,
            undefined,
            now + 1,
            replyTarget
          )
        )
        saveDigibotSpaceState(input.roomId, state)
        return replies
      }

      const eggItem = args
        ? findShopItem(args)
        : getShopItemById(
            (tamer.inventory['digitama_rookie'] ?? 0) > 0
              ? 'digitama_rookie'
              : (tamer.inventory['digitama_classic'] ?? 0) > 0
              ? 'digitama_classic'
              : undefined
          )

      if (!eggItem || eggItem.kind !== 'egg') {
        replies.push(
          makeBotReply(
            input.channelId,
            `Você não possui nenhum **DigiTama** na mochila (ou o item informado não é um ovo). Compre em \`/shop\`!`,
            undefined,
            now + 1,
            replyTarget
          )
        )
        saveDigibotSpaceState(input.roomId, state)
        return replies
      }

      if (!consumeInventoryItem(tamer, eggItem.id)) {
        replies.push(
          makeBotReply(
            input.channelId,
            `Você não possui **${eggItem.name}** na mochila. Compre em \`/shop\`!`,
            undefined,
            now + 1,
            replyTarget
          )
        )
        saveDigibotSpaceState(input.roomId, state)
        return replies
      }

      const pool = eggItem.id === 'digitama_classic' ? IN_TRAINING_SPECIES_IDS : ROOKIE_SPECIES_IDS
      const undiscovered = pool.filter((id) => !tamer.digidexIds.includes(id))
      const candidates = undiscovered.length > 0 ? undiscovered : pool
      const chosenId = candidates[Math.min(candidates.length - 1, Math.floor(rng() * candidates.length))]
      const species = getDigimonSpeciesById(chosenId)!

      const { ivs, ivPercent } = rollDigimonIvs(rng)
      const rareData = rng() < 1 / 32
      const startLevel = eggItem.id === 'digitama_classic' ? 1 : 5
      const hatched = createCaughtDigimon({
        speciesId: species.id,
        rareData,
        level: startLevel,
        ivs,
        ivPercent,
        now,
      })
      const { isNewDex } = registerDigimonCatch(tamer, hatched)
      saveDigibotSpaceState(input.roomId, state)

      const slotIdx = tamer.digimons.length
      replies.push(
        makeBotReply(
          input.channelId,
          '',
          {
            title: `Um DigiTama chocou! Nasceu ${rareData ? '[Raro] ' : ''}${species.name}!`,
            description:
              `**Estágio:** ${species.stage} (${species.attribute}) • **Lv. ${startLevel}** (**${ivPercent}% IV**)\n` +
              (isNewDex ? `Novo registro na sua DigiDex!` : `Crie-o por um novo galho da teia evolutiva!`),
            color: rareData ? '#fcc419' : '#40c057',
            thumbnailUrl: getDigimonArtworkUrl(species),
            footer: `Slot #${slotIdx}/${MAX_TAMER_DIGIMONS} no seu Digivice`,
            actions: [
              { id: 'select-hatched', label: 'Selecionar', command: `/select ${slotIdx}`, variant: 'primary', autoSubmit: true },
              { id: 'tree-hatched', label: 'Ver Teia', command: `/tree ${species.name.toLowerCase()}`, variant: 'secondary', autoSubmit: true },
            ],
          },
          now + 1,
          replyTarget
        )
      )
      return replies
    }

    if (command === 'digimon') {
      if (!tamer.digimons.length) {
        replies.push(
          makeBotReply(
            input.channelId,
            `Você ainda não tem parceiros. Use \`/start\` para escolher seu inicial ou \`/shop\` para comprar DigiTamas!`,
            undefined,
            now + 1,
            replyTarget
          )
        )
        saveDigibotSpaceState(input.roomId, state)
        return replies
      }
      const pageArg = Number.parseInt(args, 10)
      const filterText = Number.isFinite(pageArg) ? '' : normalizeDigimonName(args)
      const entries = tamer.digimons
        .map((d, idx) => ({ d, idx: idx + 1, species: getDigimonSpeciesById(d.speciesId)! }))
        .filter(({ d, species }) => {
          if (!filterText) return true
          if (filterText === 'raro' || filterText === 'rare') return d.rareData
          return (
            normalizeDigimonName(species.name).includes(filterText) ||
            species.aliases.some((a) => normalizeDigimonName(a).includes(filterText)) ||
            (d.nickname && normalizeDigimonName(d.nickname).includes(filterText))
          )
        })

      if (!entries.length) {
        replies.push(
          makeBotReply(input.channelId, `Nenhum Digimon encontrado para "${args}".`, undefined, now + 1, replyTarget)
        )
        saveDigibotSpaceState(input.roomId, state)
        return replies
      }

      const perPage = 10
      const totalPages = Math.max(1, Math.ceil(entries.length / perPage))
      const page = Number.isFinite(pageArg) ? Math.min(totalPages, Math.max(1, pageArg)) : 1
      const slice = entries.slice((page - 1) * perPage, page * perPage)
      const lines = slice.map(({ d, idx, species }) => {
        const selectedMark = d.uid === tamer.selectedDigimonUid ? ' [Ativo]' : ''
        return `**#${idx}** ${formatDigimonDisplayName(species, d)} (${species.stage}) • Lv.${d.level} • ${d.ivPercent}%${selectedMark}`
      })

      replies.push(
        makeBotReply(
          input.channelId,
          '',
          {
            title: `Digivice de ${tamer.name} (${tamer.digimons.length}/${MAX_TAMER_DIGIMONS})`,
            description: lines.join('\n'),
            color: '#4c6ef5',
            footer: `Página ${page}/${totalPages} • Máx. ${MAX_TAMER_DIGIMONS} parceiros • /select <nº> ou /info <nº>`,
          },
          now + 1,
          replyTarget
        )
      )
      saveDigibotSpaceState(input.roomId, state)
      return replies
    }

    if (command === 'select') {
      const num = Number.parseInt(args, 10)
      if (!Number.isFinite(num) || num < 1 || num > tamer.digimons.length) {
        replies.push(
          makeBotReply(
            input.channelId,
            `Número inválido. Informe entre 1 e ${tamer.digimons.length} (veja em \`/digimon\`).`,
            undefined,
            now + 1,
            replyTarget
          )
        )
        saveDigibotSpaceState(input.roomId, state)
        return replies
      }
      const chosen = tamer.digimons[num - 1]
      const species = getDigimonSpeciesById(chosen.speciesId)!
      tamer.selectedDigimonUid = chosen.uid
      saveDigibotSpaceState(input.roomId, state)
      replies.push(
        makeBotReply(
          input.channelId,
          `Você selecionou **#${num} ${formatDigimonDisplayName(species, chosen)}** (Lv. ${chosen.level})!`,
          undefined,
          now + 1,
          replyTarget
        )
      )
      return replies
    }

    if (command === 'info') {
      const resolved = resolveTamerDigimon(tamer, args)
      if (!resolved) {
        replies.push(
          makeBotReply(
            input.channelId,
            `Você ainda não possui Digimons ou o índice informado é inválido.`,
            undefined,
            now + 1,
            replyTarget
          )
        )
        saveDigibotSpaceState(input.roomId, state)
        return replies
      }
      const { digimon, index } = resolved
      const species = getDigimonSpeciesById(digimon.speciesId)!
      const evaluated = evaluateEvolutionRoutes(digimon, species)
      const topRoute = evaluated.find((r) => r.eligible) ?? evaluated[0]
      const catItem = getShopItemById(digimon.equippedCatalyst)
      const dominantEmotion = getDominantEmotion(digimon.emotions)
      const statsText = STAT_KEYS.map(
        (k) => `${STAT_LABELS[k]} ${digimon.ivs[k]}${digimon.trainedStats[k] ? `+${digimon.trainedStats[k]}` : ''}`
      ).join(' • ')

      replies.push(
        makeBotReply(
          input.channelId,
          '',
          {
            title: `#${index} — ${formatDigimonDisplayName(species, digimon)} (Lv. ${digimon.level})`,
            description:
              `**Estágio:** ${species.stage} • **Atributo:** ${species.attribute}\n` +
              `**XP:** ${digimon.xp}/${digimon.maxXp} • **Tempo em chamada:** ${tamer.callMinutesTotal} min\n` +
              (topRoute
                ? `**Tendência atual:** ${topRoute.targetSpecies.name} (Lv.${topRoute.route.minLevel}${
                    topRoute.reasons.length ? ` • ${topRoute.reasons.join(', ')}` : ''
                  })`
                : '**Estágio máximo alcançado**'),
            color: '#7950f2',
            thumbnailUrl: getDigimonArtworkUrl(species),
            fields: [
              {
                name: 'Cuidado & Personalidade',
                value:
                  `Vínculo: **${digimon.bond}/100** • Estresse: **${digimon.stress}/100**\n` +
                  `Erros de cuidado: **${digimon.careMistakes}** • ABI: **${digimon.abi}**\n` +
                  `Dominante: **${EMOTION_META[dominantEmotion].label}**` +
                  (catItem ? `\nCatalisador: **${catItem.name}**` : ''),
                inline: false,
              },
              {
                name: 'Emoções',
                value: formatEmotionSummary(digimon.emotions),
                inline: false,
              },
              {
                name: `Dados / IVs (${digimon.ivPercent}%) + Treino`,
                value: statsText,
                inline: false,
              },
            ],
            footer: digimon.uid === tamer.selectedDigimonUid ? 'Parceiro selecionado atualmente' : `Use /select ${index} para selecionar`,
            actions: [
              { id: 'tree', label: 'Ver Teia', command: '/tree', variant: 'secondary', autoSubmit: true },
              { id: 'care', label: 'Cuidar', command: '/care', variant: 'secondary', autoSubmit: true },
              { id: 'train', label: 'Treinar', command: '/train', variant: 'secondary', autoSubmit: true },
            ],
          },
          now + 1,
          replyTarget
        )
      )
      saveDigibotSpaceState(input.roomId, state)
      return replies
    }

    if (command === 'digidex') {
      const specific = args && Number.isNaN(Number(args)) ? findDigimonSpeciesByName(args) : undefined
      if (specific) {
        const caught = tamer.digidexIds.includes(specific.id)
        const description = input.skipDescriptionFetch ? null : await fetchDigimonDescription(specific.apiId)
        replies.push(
          makeBotReply(
            input.channelId,
            '',
            {
              title: `#${String(specific.id).padStart(3, '0')} ${specific.name}`,
              description: (description ? `${description}\n\n` : '') + (caught ? 'Registrado na sua DigiDex!' : 'Ainda não escaneado.'),
              color: caught ? '#40c057' : '#868e96',
              thumbnailUrl: getDigimonArtworkUrl(specific),
              fields: [
                { name: 'Estágio', value: specific.stage, inline: true },
                { name: 'Atributo', value: specific.attribute, inline: true },
                { name: 'Raridade', value: specific.rarity, inline: true },
              ],
            },
            now + 1,
            replyTarget
          )
        )
        saveDigibotSpaceState(input.roomId, state)
        return replies
      }

      const page = Math.max(1, Number.parseInt(args, 10) || 1)
      const perPage = 15
      const totalPages = Math.ceil(DIGIMON_SPECIES.length / perPage)
      const safePage = Math.min(totalPages, page)
      const slice = DIGIMON_SPECIES.slice((safePage - 1) * perPage, safePage * perPage)
      const lines = slice.map((s) => {
        const mark = tamer.digidexIds.includes(s.id) ? '[x]' : '[ ]'
        return `${mark} \`#${String(s.id).padStart(3, '0')}\` **${s.name}** (${s.stage} • ${s.attribute})`
      })

      replies.push(
        makeBotReply(
          input.channelId,
          '',
          {
            title: `DigiDex de ${tamer.name} — ${tamer.digidexIds.length}/${DIGIMON_SPECIES.length}`,
            description: lines.join('\n'),
            color: '#fa5252',
            footer: `Página ${safePage}/${totalPages} • Use /digidex <página> ou /digidex <nome>`,
          },
          now + 1,
          replyTarget
        )
      )
      saveDigibotSpaceState(input.roomId, state)
      return replies
    }

    if (command === 'nickname') {
      const resolved = resolveTamerDigimon(tamer, '')
      if (!resolved) {
        replies.push(
          makeBotReply(input.channelId, `Selecione um Digimon primeiro com \`/select <nº>\`.`, undefined, now + 1, replyTarget)
        )
        saveDigibotSpaceState(input.roomId, state)
        return replies
      }
      if (!args) {
        replies.push(
          makeBotReply(input.channelId, `Informe um apelido ou \`reset\`. Ex.: \`/nickname Relâmpago\`.`, undefined, now + 1, replyTarget)
        )
        saveDigibotSpaceState(input.roomId, state)
        return replies
      }
      const species = getDigimonSpeciesById(resolved.digimon.speciesId)!
      if (args.toLowerCase() === 'reset') {
        resolved.digimon.nickname = undefined
        saveDigibotSpaceState(input.roomId, state)
        replies.push(makeBotReply(input.channelId, `Apelido de **${species.name}** removido.`, undefined, now + 1, replyTarget))
      } else {
        resolved.digimon.nickname = args.slice(0, 24)
        saveDigibotSpaceState(input.roomId, state)
        replies.push(
          makeBotReply(
            input.channelId,
            `**${species.name}** agora se chama **"${resolved.digimon.nickname}"**!`,
            undefined,
            now + 1,
            replyTarget
          )
        )
      }
      return replies
    }

    if (command === 'release') {
      if (tamer.digimons.length <= 1) {
        replies.push(
          makeBotReply(
            input.channelId,
            `Você não pode liberar seu único parceiro! Choque outro DigiTama com \`/hatch\` antes de liberar este.`,
            undefined,
            now + 1,
            replyTarget
          )
        )
        saveDigibotSpaceState(input.roomId, state)
        return replies
      }
      const num = Number.parseInt(args, 10)
      if (!Number.isFinite(num) || num < 1 || num > tamer.digimons.length) {
        replies.push(
          makeBotReply(
            input.channelId,
            `Informe o número do Digimon para liberar (1 a ${tamer.digimons.length}).`,
            undefined,
            now + 1,
            replyTarget
          )
        )
        saveDigibotSpaceState(input.roomId, state)
        return replies
      }
      const [removed] = tamer.digimons.splice(num - 1, 1)
      const species = getDigimonSpeciesById(removed.speciesId)!
      if (tamer.selectedDigimonUid === removed.uid) {
        tamer.selectedDigimonUid = tamer.digimons[0]?.uid
      }
      tamer.bits += 15
      saveDigibotSpaceState(input.roomId, state)
      replies.push(
        makeBotReply(
          input.channelId,
          `Você liberou **${formatDigimonDisplayName(species, removed)}** de volta ao Mundo Digital e recebeu **+15 Bits** (saldo: ${tamer.bits}).`,
          undefined,
          now + 1,
          replyTarget
        )
      )
      return replies
    }

    if (command === 'ranking') {
      const list = Object.values(state.tamers)
        .sort((a, b) => b.digidexIds.length - a.digidexIds.length || b.digimons.length - a.digimons.length)
        .slice(0, 10)
      const lines = list.length
        ? list.map((t, idx) => `**${idx + 1}.** ${t.name} — ${t.digidexIds.length} dex • ${t.digimons.length} Digimon • ${t.bits} Bits`)
        : ['Nenhum Digiescolhido capturou Digimons ainda.']
      replies.push(
        makeBotReply(
          input.channelId,
          '',
          {
            title: 'Ranking da Sala — DigiBot',
            description: lines.join('\n'),
            color: BOT_ACCENT_COLOR,
          },
          now + 1,
          replyTarget
        )
      )
      saveDigibotSpaceState(input.roomId, state)
      return replies
    }

    if (command === 'tree') {
      const selected = getSelectedDigimon(tamer)
      const targetSpecies = args ? findDigimonSpeciesByName(args) : selected ? getDigimonSpeciesById(selected.speciesId) : undefined
      if (!targetSpecies) {
        replies.push(
          makeBotReply(
            input.channelId,
            `Selecione um parceiro ou informe o nome de um Digimon. Ex.: \`/tree patamon\`.`,
            undefined,
            now + 1,
            replyTarget
          )
        )
        saveDigibotSpaceState(input.roomId, state)
        return replies
      }

      const priorIds = getPriorSpeciesIds(targetSpecies.id)
      const priorNames = priorIds.map((id) => getDigimonSpeciesById(id)?.name).filter(Boolean)
      const isViewingSelected = Boolean(selected && selected.speciesId === targetSpecies.id && !args)
      const routes = isViewingSelected && selected
        ? evaluateEvolutionRoutes(selected, targetSpecies)
        : getEvolutionRoutes(targetSpecies.id).map((route) => ({
            route,
            targetSpecies: getDigimonSpeciesById(route.targetId)!,
            eligible: true,
            blockedReason: undefined,
            score: 0,
            reasons: [],
          }))

      const routeLines = routes.length
        ? routes
            .filter((entry) => Boolean(entry.targetSpecies))
            .map((entry, idx) => {
              const discovered = tamer.digidexIds.includes(entry.targetSpecies.id)
              const displayName = discovered ? `**${entry.targetSpecies.name}**` : `**???** *(não descoberto)*`
              const statusTag = entry.eligible ? (idx === 0 && isViewingSelected ? ' [Tendência]' : '') : ` (Bloqueado: ${entry.blockedReason})`
              return `• ${displayName} — ${formatRouteHint(entry.route)}${statusTag}`
            })
        : ['• Espécie no estágio máximo da sua teia (use `/dedigivolve` se quiser explorar outros ramos).']

      replies.push(
        makeBotReply(
          input.channelId,
          '',
          {
            title: `Teia Evolutiva — ${targetSpecies.name} (${targetSpecies.stage})`,
            description:
              (priorNames.length ? `**Origens possíveis:** ${priorNames.join(', ')}\n\n` : '') +
              `**Próximas digievoluções:**\n${routeLines.join('\n')}` +
              (isViewingSelected && selected
                ? `\n\n**Estado atual:** ${formatEmotionSummary(selected.emotions)}\nVínculo **${selected.bond}** • Estresse **${selected.stress}/100** • Erros **${selected.careMistakes}**`
                : ''),
            color: '#4c6ef5',
            thumbnailUrl: getDigimonArtworkUrl(targetSpecies),
            footer: '[Tendência] indica o caminho mais provável • ??? revela ao descobrir na DigiDex',
          },
          now + 1,
          replyTarget
        )
      )
      saveDigibotSpaceState(input.roomId, state)
      return replies
    }

    if (command === 'care') {
      const selected = getSelectedDigimon(tamer)
      if (!selected) {
        replies.push(
          makeBotReply(input.channelId, `Você precisa de um Digimon selecionado primeiro (\`/start\` ou \`/select <nº>\`).`, undefined, now + 1, replyTarget)
        )
        saveDigibotSpaceState(input.roomId, state)
        return replies
      }
      const species = getDigimonSpeciesById(selected.speciesId)!
      const action = normalizeDigimonName(args)

      if (!action) {
        replies.push(
          makeBotReply(
            input.channelId,
            '',
            {
              title: `Cuidado — ${formatDigimonDisplayName(species, selected)}`,
              description:
                `**Vínculo:** ${selected.bond}/100 • **Estresse:** ${selected.stress}/100 • **Erros:** ${selected.careMistakes}\n` +
                formatEmotionSummary(selected.emotions),
              color: selected.stress >= 70 ? '#fa5252' : '#40c057',
              thumbnailUrl: getDigimonArtworkUrl(species),
              footer: 'Estresse ≥ 80 em chamadas gera Erros de Cuidado e abre Dark Digivolution.',
              actions: [
                { id: 'care-feed', label: 'Alimentar', command: '/care alimentar', variant: 'secondary', autoSubmit: true },
                { id: 'care-rest', label: 'Descansar', command: '/care descansar', variant: 'primary', autoSubmit: true },
                { id: 'care-pet', label: 'Carinho', command: '/care carinho', variant: 'secondary', autoSubmit: true },
              ],
            },
            now + 1,
            replyTarget
          )
        )
        saveDigibotSpaceState(input.roomId, state)
        return replies
      }

      if (now - tamer.lastCareAt < CARE_COOLDOWN_MS) {
        const waitSec = Math.ceil((CARE_COOLDOWN_MS - (now - tamer.lastCareAt)) / 1000)
        replies.push(
          makeBotReply(input.channelId, `Aguarde ${waitSec}s antes de cuidar do seu Digimon novamente.`, undefined, now + 1, replyTarget)
        )
        saveDigibotSpaceState(input.roomId, state)
        return replies
      }

      let messageText = ''
      if (action === 'alimentar' || action === 'feed') {
        tamer.lastCareAt = now
        adjustStress(selected, -15)
        adjustBond(selected, 6)
        applyEmotionDelta(selected, { harmony: 6 })
        messageText = `Você alimentou **${species.name}**! Estresse **${selected.stress}/100**, Vínculo **${selected.bond}/100** (Harmonia +6).`
      } else if (action === 'descansar' || action === 'rest') {
        tamer.lastCareAt = now
        adjustStress(selected, -35)
        selected.highStressTicks = 0
        adjustBond(selected, 4)
        applyEmotionDelta(selected, { light: 5 })
        messageText = `**${species.name}** descansou bastante! Estresse caiu para **${selected.stress}/100** (Luz +5).`
      } else if (action === 'carinho' || action === 'pet') {
        tamer.lastCareAt = now
        adjustStress(selected, -10)
        adjustBond(selected, 10)
        applyEmotionDelta(selected, { light: 8 })
        messageText = `**${species.name}** adorou o carinho! Vínculo **${selected.bond}/100**, Estresse **${selected.stress}/100** (Luz +8).`
      } else {
        messageText = `Ação inválida. Use \`/care alimentar\`, \`/care descansar\` ou \`/care carinho\`.`
      }

      saveDigibotSpaceState(input.roomId, state)
      replies.push(makeBotReply(input.channelId, messageText, undefined, now + 1, replyTarget))
      return replies
    }

    if (command === 'train') {
      const selected = getSelectedDigimon(tamer)
      if (!selected) {
        replies.push(
          makeBotReply(input.channelId, `Você precisa de um Digimon selecionado primeiro (\`/start\` ou \`/select <nº>\`).`, undefined, now + 1, replyTarget)
        )
        saveDigibotSpaceState(input.roomId, state)
        return replies
      }
      const species = getDigimonSpeciesById(selected.speciesId)!
      const statArg = normalizeDigimonName(args) as DigimonStatKey

      if (!statArg || !STAT_KEYS.includes(statArg)) {
        replies.push(
          makeBotReply(
            input.channelId,
            '',
            {
              title: `Treinamento — ${formatDigimonDisplayName(species, selected)}`,
              description:
                `Treinar aumenta **+3** no atributo escolhido, **+10 XP** e **+8 Fúria**, mas sobe **+22 Estresse**.\n` +
                (selected.stress >= 70
                  ? `**Atenção:** Estresse atual em **${selected.stress}/100**! Treinar agora causará **Sobrecarga (+1 Erro de Cuidado & Sombra ↑)**.\n`
                  : `Estresse atual: **${selected.stress}/100**\n`) +
                `Escolha o foco em \`/train <hp|atk|def|spa|spd|spe>\`:`,
              color: selected.stress >= 70 ? '#fa5252' : BOT_ACCENT_COLOR,
              actions: [
                { id: 'train-atk', label: 'ATK', command: '/train atk', variant: 'secondary', autoSubmit: true },
                { id: 'train-spa', label: 'SPA', command: '/train spa', variant: 'secondary', autoSubmit: true },
                { id: 'train-spe', label: 'SPE', command: '/train spe', variant: 'secondary', autoSubmit: true },
                { id: 'train-def', label: 'DEF', command: '/train def', variant: 'secondary', autoSubmit: true },
                { id: 'train-hp', label: 'HP', command: '/train hp', variant: 'secondary', autoSubmit: true },
              ],
            },
            now + 1,
            replyTarget
          )
        )
        saveDigibotSpaceState(input.roomId, state)
        return replies
      }

      const overloaded = selected.stress >= 70
      selected.trainedStats[statArg] = (selected.trainedStats[statArg] ?? 0) + 3
      adjustStress(selected, 22)
      applyEmotionDelta(selected, { fury: 8 })
      if (overloaded) {
        selected.careMistakes += 1
        applyEmotionDelta(selected, { shadow: 14 })
        adjustBond(selected, -6)
      }

      const xpResult = grantSelectedDigimonXp(tamer, 10, now, { bypassCooldown: true })
      saveDigibotSpaceState(input.roomId, state)

      const warningLine = overloaded
        ? `\n**Sobrecarga!** Você forçou demais seu Digimon — **Erro de Cuidado +1** (total: ${selected.careMistakes}, Sombra +14, Estresse ${selected.stress}/100).`
        : `\nEstresse atual: **${selected.stress}/100** • Fúria +8`

      replies.push(
        makeBotReply(
          input.channelId,
          `**${species.name}** treinou **${STAT_LABELS[statArg]} +3** e ganhou **+10 XP**!${warningLine}`,
          undefined,
          now + 1,
          replyTarget
        )
      )
      if (xpResult) {
        const evoMsg = buildXpNotificationReply(input.channelId, tamer, xpResult, now + 2, replyTarget)
        if (evoMsg) replies.push(evoMsg)
      }
      return replies
    }

    if (command === 'event') {
      const eventParts = args ? args.split(/\s+/).filter(Boolean) : []
      let requestedInstanceId: string | null = null
      let rawChoice: string | undefined
      if (eventParts.length >= 2) {
        requestedInstanceId = eventParts[0]
        rawChoice = eventParts[1]
      } else if (eventParts.length === 1) {
        rawChoice = eventParts[0]
      }
      const choiceNum = rawChoice ? Number.parseInt(rawChoice, 10) : Number.NaN

      if (requestedInstanceId || (Number.isFinite(choiceNum) && choiceNum >= 1 && choiceNum <= 3)) {
        if (!tamer.pendingEvent) {
          saveDigibotSpaceState(input.roomId, state)
          replies.push(makeBotReply(input.channelId, `Este micro-evento já foi respondido ou expirou. Use \`/event\` para gerar um novo.`, undefined, now + 1, replyTarget))
          return replies
        }
        if (requestedInstanceId && tamer.pendingEvent.instanceId !== requestedInstanceId) {
          saveDigibotSpaceState(input.roomId, state)
          replies.push(makeBotReply(input.channelId, `Este micro-evento já foi substituído por outro ou expirou.`, undefined, now + 1, replyTarget))
          return replies
        }
        if (!Number.isFinite(choiceNum) || choiceNum < 1 || choiceNum > 3) {
          saveDigibotSpaceState(input.roomId, state)
          replies.push(makeBotReply(input.channelId, `Escolha inválida. Informe \`1\`, \`2\` ou \`3\`.`, undefined, now + 1, replyTarget))
          return replies
        }

        const pending = tamer.pendingEvent
        const ev = getMicroEventById(pending.eventId)
        const targetDigimon = tamer.digimons.find((d) => d.uid === pending.digimonUid)
        tamer.pendingEvent = undefined

        if (!ev) {
          saveDigibotSpaceState(input.roomId, state)
          replies.push(makeBotReply(input.channelId, `Evento expirado. Use \`/event\` para gerar um novo.`, undefined, now + 1, replyTarget))
          return replies
        }
        if (!targetDigimon) {
          saveDigibotSpaceState(input.roomId, state)
          replies.push(makeBotReply(input.channelId, `O parceiro vinculado a este micro-evento não está mais no seu Digivice.`, undefined, now + 1, replyTarget))
          return replies
        }

        const targetSpecies = getDigimonSpeciesById(targetDigimon.speciesId)!
        const choice = ev.choices[choiceNum - 1]
        if (choice.emotions) applyEmotionDelta(targetDigimon, choice.emotions)
        if (choice.bond) adjustBond(targetDigimon, choice.bond)
        if (choice.stress) adjustStress(targetDigimon, choice.stress)
        if (choice.careMistakes) targetDigimon.careMistakes += choice.careMistakes
        if (choice.bits) tamer.bits += choice.bits

        const xpResult = choice.xp ? grantDigimonXp(tamer, targetDigimon, choice.xp, now, { bypassCooldown: true }) : null
        saveDigibotSpaceState(input.roomId, state)

        const bonuses: string[] = []
        if (choice.xp) bonuses.push(`+${choice.xp} XP`)
        if (choice.bits) bonuses.push(`+${choice.bits} Bits`)
        if (choice.bond) bonuses.push(`${choice.bond > 0 ? '+' : ''}${choice.bond} Vínculo`)
        if (choice.stress) bonuses.push(`${choice.stress > 0 ? '+' : ''}${choice.stress} Estresse`)
        if (choice.careMistakes) bonuses.push(`+${choice.careMistakes} Erro`)

        replies.push(
          makeBotReply(
            input.channelId,
            '',
            {
              title: `${ev.title} — Resultado`,
              description: `${choice.outcomeText}` + (bonuses.length ? `\n\n**Efeitos:** ${bonuses.join(' • ')}` : ''),
              color: '#40c057',
              footer: `Parceiro: ${formatDigimonDisplayName(targetSpecies, targetDigimon)} • Saldo: ${tamer.bits} Bits`,
            },
            now + 1,
            replyTarget
          )
        )
        if (xpResult) {
          const evoMsg = buildXpNotificationReply(input.channelId, tamer, xpResult, now + 2, replyTarget)
          if (evoMsg) replies.push(evoMsg)
        }
        return replies
      }

      if (tamer.pendingEvent) {
        const pendingEv = getMicroEventById(tamer.pendingEvent.eventId)
        const pendingPartner = tamer.digimons.find((d) => d.uid === tamer.pendingEvent!.digimonUid)
        if (pendingEv && pendingPartner) {
          const pendingSpecies = getDigimonSpeciesById(pendingPartner.speciesId)!
          replies.push(
            buildMicroEventReply(
              input.channelId,
              pendingEv,
              tamer.pendingEvent.instanceId,
              formatDigimonDisplayName(pendingSpecies, pendingPartner),
              now + 1,
              replyTarget
            )
          )
          saveDigibotSpaceState(input.roomId, state)
          return replies
        }
        tamer.pendingEvent = undefined
      }

      const selected = getSelectedDigimon(tamer)
      if (!selected) {
        replies.push(
          makeBotReply(input.channelId, `Você precisa de um Digimon selecionado para participar de micro-eventos.`, undefined, now + 1, replyTarget)
        )
        saveDigibotSpaceState(input.roomId, state)
        return replies
      }
      const species = getDigimonSpeciesById(selected.speciesId)!

      if (now - tamer.lastEventAt < MANUAL_EVENT_COOLDOWN_MS) {
        const waitSec = Math.ceil((MANUAL_EVENT_COOLDOWN_MS - (now - tamer.lastEventAt)) / 1000)
        replies.push(
          makeBotReply(input.channelId, `Aguarde ${waitSec}s antes de iniciar outro micro-evento.`, undefined, now + 1, replyTarget)
        )
        saveDigibotSpaceState(input.roomId, state)
        return replies
      }

      const ev = pickRandomMicroEvent(rng)
      const instanceId = `ev-${Math.random().toString(36).slice(2, 8)}`
      tamer.pendingEvent = { instanceId, eventId: ev.id, digimonUid: selected.uid, createdAt: now }
      tamer.lastEventAt = now
      saveDigibotSpaceState(input.roomId, state)
      replies.push(buildMicroEventReply(input.channelId, ev, instanceId, formatDigimonDisplayName(species, selected), now + 1, replyTarget))
      return replies
    }

    if (command === 'shop') {
      const lines = DIGIBOT_SHOP_ITEMS.map(
        (item) => `• **${item.name}** (\`${item.id}\`) — **${item.price} Bits**\n  ↳ ${item.description}`
      )
      const quickIds = ['digitama_classic', 'digitama_rookie', 'digi_egg_hope', 'calm_berry']
      replies.push(
        makeBotReply(
          input.channelId,
          '',
          {
            title: `Loja Digital — Saldo: ${tamer.bits} Bits`,
            description: lines.join('\n\n'),
            color: BOT_ACCENT_COLOR,
            footer: 'Use /buy <id> para comprar, /hatch para chocar DigiTamas e /catalyst <id> para equipar',
            actions: DIGIBOT_SHOP_ITEMS.filter((item) => quickIds.includes(item.id)).map((item) => ({
              id: `buy-${item.id}`,
              label: `${item.name} (${item.price} Bits)`,
              command: `/buy ${item.id}`,
              variant: 'secondary',
              autoSubmit: true,
            })),
          },
          now + 1,
          replyTarget
        )
      )
      saveDigibotSpaceState(input.roomId, state)
      return replies
    }

    if (command === 'buy') {
      const item = findShopItem(args)
      if (!item) {
        replies.push(
          makeBotReply(input.channelId, `Item não encontrado. Veja os IDs disponíveis em \`/shop\`.`, undefined, now + 1, replyTarget)
        )
        saveDigibotSpaceState(input.roomId, state)
        return replies
      }
      if (tamer.bits < item.price) {
        replies.push(
          makeBotReply(
            input.channelId,
            `Bits insuficientes! **${item.name}** custa **${item.price} Bits** (seu saldo: **${tamer.bits} Bits**). Fique em chamada ou intercepte anomalias para ganhar mais Bits.`,
            undefined,
            now + 1,
            replyTarget
          )
        )
        saveDigibotSpaceState(input.roomId, state)
        return replies
      }

      tamer.bits -= item.price
      addInventoryItem(tamer, item.id, 1)
      saveDigibotSpaceState(input.roomId, state)
      replies.push(
        makeBotReply(
          input.channelId,
          '',
          {
            title: `Compra concluída: ${item.name}`,
            description: `Adicionado à sua mochila! Saldo restante: **${tamer.bits} Bits**.`,
            color: '#40c057',
            actions: [
              {
                id: 'use-item',
                label:
                  item.kind === 'egg'
                    ? `Chocar ${item.name}`
                    : item.kind === 'consumable'
                    ? `Usar ${item.name}`
                    : `Equipar ${item.name}`,
                command: item.kind === 'egg' ? `/hatch ${item.id}` : `/catalyst ${item.id}`,
                variant: 'primary',
                autoSubmit: true,
              },
            ],
          },
          now + 1,
          replyTarget
        )
      )
      return replies
    }

    if (command === 'catalyst') {
      const selected = getSelectedDigimon(tamer)
      if (!selected) {
        replies.push(
          makeBotReply(input.channelId, `Selecione um Digimon primeiro com \`/select <nº>\`.`, undefined, now + 1, replyTarget)
        )
        saveDigibotSpaceState(input.roomId, state)
        return replies
      }
      const species = getDigimonSpeciesById(selected.speciesId)!
      const norm = normalizeDigimonName(args)

      if (!norm) {
        const equipped = getShopItemById(selected.equippedCatalyst)
        const ownedEntries = Object.entries(tamer.inventory)
          .filter(([, qty]) => qty > 0)
          .map(([id, qty]) => {
            const it = getShopItemById(id)
            return `• **${it?.name ?? id}** (\`${id}\`) x${qty}`
          })
        replies.push(
          makeBotReply(
            input.channelId,
            '',
            {
              title: `Catalisadores & Mochila — ${species.name}`,
              description:
                `**Equipado atualmente:** ${equipped ? equipped.name : 'Nenhum'}\n\n` +
                `**Na mochila:**\n${ownedEntries.length ? ownedEntries.join('\n') : 'Vazia (visite `/shop`)'}`,
              color: '#7950f2',
              footer: 'Use /catalyst <id> para equipar/usar ou /catalyst remover',
            },
            now + 1,
            replyTarget
          )
        )
        saveDigibotSpaceState(input.roomId, state)
        return replies
      }

      if (norm === 'remover' || norm === 'unequip') {
        if (!selected.equippedCatalyst) {
          replies.push(makeBotReply(input.channelId, `Nenhum catalisador equipado em **${species.name}**.`, undefined, now + 1, replyTarget))
          saveDigibotSpaceState(input.roomId, state)
          return replies
        }
        const prev = selected.equippedCatalyst
        selected.equippedCatalyst = undefined
        addInventoryItem(tamer, prev, 1)
        saveDigibotSpaceState(input.roomId, state)
        replies.push(makeBotReply(input.channelId, `Catalisador removido e devolvido à sua mochila.`, undefined, now + 1, replyTarget))
        return replies
      }

      const item = findShopItem(args)
      if (item?.kind === 'egg') {
        replies.push(
          makeBotReply(
            input.channelId,
            `**${item.name}** é um DigiTama! Use \`/hatch ${item.id}\` para chocá-lo em um novo parceiro.`,
            undefined,
            now + 1,
            replyTarget
          )
        )
        saveDigibotSpaceState(input.roomId, state)
        return replies
      }
      if (!item || !consumeInventoryItem(tamer, item.id)) {
        replies.push(
          makeBotReply(input.channelId, `Você não possui esse item na mochila. Compre em \`/shop\`.`, undefined, now + 1, replyTarget)
        )
        saveDigibotSpaceState(input.roomId, state)
        return replies
      }

      if (item.kind === 'consumable') {
        selected.stress = 0
        selected.highStressTicks = 0
        adjustBond(selected, 10)
        selected.careMistakes = Math.max(0, selected.careMistakes - 1)
        saveDigibotSpaceState(input.roomId, state)
        replies.push(
          makeBotReply(
            input.channelId,
            `Você usou **${item.name}** em **${species.name}**! Estresse zerado (**0/100**), Vínculo **${selected.bond}/100**, Erros **${selected.careMistakes}**.`,
            undefined,
            now + 1,
            replyTarget
          )
        )
        return replies
      }

      if (selected.equippedCatalyst) {
        addInventoryItem(tamer, selected.equippedCatalyst, 1)
      }
      selected.equippedCatalyst = item.id
      if (item.emotionBoost) {
        applyEmotionDelta(selected, item.emotionBoost)
      }
      saveDigibotSpaceState(input.roomId, state)
      replies.push(
        makeBotReply(
          input.channelId,
          `**${item.name}** equipado em **${species.name}**! Ele influenciará a próxima digievolução.`,
          undefined,
          now + 1,
          replyTarget
        )
      )
      return replies
    }

    if (command === 'dedigivolve') {
      const result = dedigivolveSelectedDigimon(tamer)
      if (!result) {
        replies.push(
          makeBotReply(
            input.channelId,
            `Seu Digimon selecionado não possui forma anterior registrada na teia para regredir.`,
            undefined,
            now + 1,
            replyTarget
          )
        )
        saveDigibotSpaceState(input.roomId, state)
        return replies
      }
      const fromSpecies = getDigimonSpeciesById(result.fromSpeciesId)!
      const toSpecies = getDigimonSpeciesById(result.toSpeciesId)!
      saveDigibotSpaceState(input.roomId, state)

      replies.push(
        makeBotReply(
          input.channelId,
          '',
          {
            title: `De-Digivolution: ${fromSpecies.name} → ${toSpecies.name}!`,
            description:
              `**${toSpecies.name}** voltou ao estágio **${toSpecies.stage}** (Lv. ${result.newLevel}) com **Sincronia (ABI) ${result.newAbi}** e Estresse reduzido!\nAgora você pode treinar ou usar outro catalisador para seguir um novo galho da teia.`,
            color: '#4c6ef5',
            thumbnailUrl: getDigimonArtworkUrl(toSpecies),
            actions: [
              { id: 'see-tree', label: 'Ver Teia', command: '/tree', variant: 'primary', autoSubmit: true },
            ],
          },
          now + 1,
          replyTarget
        )
      )
      return replies
    }
  }

  // Mensagens normais no canal do bot contam apenas para Anomalias Digitais (XP e Bits vêm por tempo em chamada)
  state.messageCounter += 1
  if (!state.activeSpawn && state.messageCounter >= state.nextSpawnAtCount && now - state.lastSpawnAt >= AUTO_SPAWN_COOLDOWN_MS) {
    const { spawn, species } = createWildSpawn(input.channelId, now, rng)
    state.activeSpawn = spawn
    state.messageCounter = 0
    state.nextSpawnAtCount = 5 + Math.floor(rng() * 4)
    state.lastSpawnAt = now
    saveDigibotSpaceState(input.roomId, state)
    const description = input.skipDescriptionFetch ? null : await fetchDigimonDescription(species.apiId)
    replies.push(makeBotReply(input.channelId, '', buildAnomalyEmbed(spawn, species, description), now + 2))
    return replies
  }

  saveDigibotSpaceState(input.roomId, state)
  return replies
}

export interface InCallParticipant {
  id: string
  name: string
}

export interface ProcessDigibotCallTickInput {
  roomId?: string | null
  channelId: string
  participants: InCallParticipant[]
  now?: number
  rng?: () => number
}

export function processDigibotCallTick(input: ProcessDigibotCallTickInput): ChatMessage[] {
  if (!input.participants.length) return []
  const now = input.now ?? Date.now()
  const rng = input.rng ?? Math.random
  const state = getDigibotSpaceState(input.roomId)
  const replies: ChatMessage[] = []
  let mutated = false

  for (const participant of input.participants) {
    if (!participant.id || participant.id.startsWith('bot:')) continue
    const tamer = getOrCreateTamer(state, participant.id, participant.name)
    if (now - tamer.lastCallTickAt < CALL_TICK_MIN_GAP_MS) continue

    mutated = true
    tamer.lastCallTickAt = now
    tamer.callMinutesTotal += 1
    tamer.bits += CALL_BITS_PER_TICK

    const replyTarget: BotMentionTarget = { id: tamer.id, name: tamer.name }
    const selected = getSelectedDigimon(tamer)
    if (!selected) continue

    const selectedSpecies = getDigimonSpeciesById(selected.speciesId)
    if (selected.stress >= 80) {
      selected.highStressTicks += 1
      if (selected.highStressTicks >= 3) {
        selected.highStressTicks = 0
        selected.careMistakes += 1
        applyEmotionDelta(selected, { shadow: 6 })
        adjustBond(selected, -4)
        replies.push(
          makeBotReply(
            input.channelId,
            '',
            {
              title: `Cuidado negligenciado — ${selectedSpecies?.name ?? 'Parceiro'}`,
              description:
                `Seu Digimon passou tempo demais em chamada com estresse extremo (**${selected.stress}/100**)!\n` +
                `**Erro de Cuidado +1** (total: **${selected.careMistakes}**) e Sombra aumentou.`,
              color: '#fa5252',
              actions: [
                { id: 'rest-now', label: 'Descansar agora', command: '/care descansar', variant: 'primary', autoSubmit: true },
              ],
            },
            now + 1,
            replyTarget
          )
        )
      }
    } else if (selected.stress > 0) {
      adjustStress(selected, -3)
      selected.highStressTicks = 0
    }

    const xpResult = grantSelectedDigimonXp(tamer, CALL_XP_PER_TICK, now, { bypassCooldown: true })
    if (xpResult) {
      const xpReply = buildXpNotificationReply(input.channelId, tamer, xpResult, now + 2, replyTarget)
      if (xpReply) replies.push(xpReply)
    }

    if (
      !tamer.pendingEvent &&
      tamer.callMinutesTotal >= 2 &&
      now - tamer.lastEventAt >= AUTO_EVENT_COOLDOWN_MS &&
      rng() < 0.45
    ) {
      const ev = pickRandomMicroEvent(rng)
      const instanceId = `ev-${Math.random().toString(36).slice(2, 8)}`
      tamer.pendingEvent = { instanceId, eventId: ev.id, digimonUid: selected.uid, createdAt: now }
      tamer.lastEventAt = now
      const currentSpecies = getDigimonSpeciesById(selected.speciesId)
      const currentName = currentSpecies ? formatDigimonDisplayName(currentSpecies, selected) : 'Parceiro'
      replies.push(buildMicroEventReply(input.channelId, ev, instanceId, currentName, now + 3, replyTarget))
    }
  }

  if (mutated) {
    saveDigibotSpaceState(input.roomId, state)
  }
  return replies
}
