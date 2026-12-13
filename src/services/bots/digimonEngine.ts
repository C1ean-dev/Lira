import type { ChatBotEmbed, ChatMention, ChatMessage } from '../../types/chat'
import { DIGIBOT_ID } from '../../utils/roomChannels'
import {
  ALLOWED_PICK_STARTER_IDS,
  CHAMPION_SPECIES_IDS,
  DIGIMON_SPECIES,
  IN_TRAINING_SPECIES_IDS,
  ROOKIE_SPECIES_IDS,
  STARTER_DIGIMON_IDS,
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
  canBattleWhilePartnerSleeps,
  computeAnomalyLevel,
  createAnomalyBattle,
  executeBattleTurn,
  formatAttributeMatchupLabel,
  getReferenceTeamLevel,
  getWeaknessAttribute,
  type ActiveAnomalyBattle,
  type BattleTurnAction,
} from './digimonBattle'
import {
  DIGIBOT_FOOD_ITEMS,
  DIGIBOT_SHOP_CATEGORIES,
  EMOTION_META,
  STAT_KEYS,
  STAT_LABELS,
  TRAINING_EMOTION_BY_STAT,
  TRAINING_EMOTION_GAIN,
  evaluateEvolutionRoutes,
  findFoodItem,
  findShopItem,
  formatEmotionSummary,
  formatRouteHint,
  getDominantEmotion,
  getMicroEventById,
  getShopItemById,
  pickAnomalyDropItem,
  pickRandomMicroEvent,
  type DigibotMicroEvent,
  type DigibotShopItem,
} from './digimonEvolution'
import {
  MAX_EXTRA_PARTNER_SLOTS,
  MAX_TAMER_DIGIMONS,
  addInventoryItem,
  adjustBond,
  adjustStress,
  applyEmotionDelta,
  canAddPartner,
  consumeInventoryItem,
  createCaughtDigimon,
  dedigivolveSelectedDigimon,
  getDigibotProfileState,
  getDigimonRecoveryRemainingMs,
  getMaxPartnerSlots,
  getOrCreateTamer,
  getSelectedDigimon,
  getStatTrainingCap,
  grantDigimonXp,
  grantSelectedDigimonXp,
  isDigimonLocked,
  registerDigimonCatch,
  rollDigimonIvs,
  saveDigibotProfileState,
  type CaughtDigimon,
  type DigibotProfileState,
  type DigimonXpGainResult,
  type TamerProfile,
  type WildDigimonSpawn,
} from './digimonStore'

import {
  BATTLE_FLEE_COOLDOWN_MS,
  CARE_COOLDOWN_MS,
  DIGIMON_REST_LOCK_MS,
  MANUAL_EVENT_COOLDOWN_MS,
  MANUAL_SPAWN_COOLDOWN_MS,
  formatCooldownLabel,
} from './digimonCooldowns'

const BOT_SENDER_ID = `bot:${DIGIBOT_ID}`
const BOT_SENDER_NAME = 'DigiBot'
const BOT_ACCENT_COLOR = '#f59f00'
const AUTO_SPAWN_COOLDOWN_MS = 12_000
const CALL_BITS_PER_TICK = 1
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
  battle: 'battle',
  batalha: 'battle',
  batalhar: 'battle',
  lutar: 'battle',
  intercept: 'battle',
  confrontar: 'battle',
  c: 'battle',
  catch: 'battle',
  capturar: 'battle',
  scan: 'battle',
  capture: 'capture',
  captura: 'capture',
  attack: 'battle_attack',
  atacar: 'battle_attack',
  atk: 'battle_attack',
  special: 'battle_special',
  especial: 'battle_special',
  skill: 'battle_special',
  tecnica: 'battle_special',
  defend: 'battle_defend',
  defender: 'battle_defend',
  guarda: 'battle_defend',
  def: 'battle_defend',
  switch: 'battle_switch',
  trocar: 'battle_switch',
  flee: 'battle_flee',
  fugir: 'battle_flee',
  recuar: 'battle_flee',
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
  rng: () => number = Math.random,
  referenceLevel = 5
): { spawn: WildDigimonSpawn; species: DigimonSpecies } {
  const { species, rareData } = pickRandomWildDigimon(rng)
  const level = computeAnomalyLevel(species, referenceLevel, rng)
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
  const weakness = getWeaknessAttribute(species.attribute)
  return {
    title: `Anomalia Digital detectada: ${spawn.rareData ? '[Raro] ' : ''}${species.name}!`,
    description:
      (description ? `${description}\n\n` : '') +
      `Enfrente **${species.name}** com o seu time usando \`/battle\` para ganhar **Bits**, **XP bônus** no seu parceiro e chance de **Catalisador**!`,
    color: species.rarity === 'mega' ? '#e64980' : BOT_ACCENT_COLOR,
    imageUrl: getDigimonArtworkUrl(species),
    fields: [
      { name: 'Estágio', value: species.stage, inline: true },
      { name: 'Atributo', value: species.attribute, inline: true },
      { name: 'Raridade', value: rarityLabel[species.rarity], inline: true },
      { name: 'Nível', value: `Lv. ${spawn.level}`, inline: true },
      { name: 'Fraqueza', value: weakness ? `${weakness} (+30%)` : 'Neutro', inline: true },
    ],
    footer: 'Anomalia Digital • Batalhe com seu time! Se todo o time cair, a anomalia escapa.',
    actions: [
      { id: 'battle-start', label: 'Batalhar (/battle)', command: '/battle', variant: 'primary', autoSubmit: true },
    ],
  }
}

function buildTextHpBar(hp: number, maxHp: number): string {
  const ratio = maxHp > 0 ? Math.max(0, Math.min(1, hp / maxHp)) : 0
  const filled = Math.round(ratio * 10)
  return `${'█'.repeat(filled)}${'░'.repeat(10 - filled)} ${hp}/${maxHp}`
}

function buildBattleEmbed(battle: ActiveAnomalyBattle, tamerName: string, turnLog?: string[]): ChatBotEmbed {
  const enemy = battle.enemy
  const active = battle.party[battle.activeMemberIndex] ?? battle.party[0]
  const enemySpecies = getDigimonSpeciesById(enemy.speciesId)
  const matchup = formatAttributeMatchupLabel(active.attribute, enemy.attribute)

  const partyLines = battle.party.map((member, idx) => {
    const label = member.nickname ? `${member.name} "${member.nickname}"` : member.name
    if (member.hp <= 0) return `#${idx + 1} ${label} — **KO**`
    const activeTag = idx === battle.activeMemberIndex ? ' **[Ativo]**' : ''
    return `#${idx + 1} ${label} (Lv.${member.level}) — ${member.hp}/${member.maxHp} HP${activeTag}`
  })

  const recentLog = (turnLog && turnLog.length ? turnLog : battle.log.slice(-4)).join('\n')
  const enemyStatusNotes: string[] = []
  if (enemy.charging) {
    enemyStatusNotes.push('⚠️ **Carregando Ataque Sobrecarregado!** (Use `/battle defend`)')
  }
  const allyStatusNotes: string[] = [matchup.label]
  if (active.charged) allyStatusNotes.push('Focado (+35% dano)')
  if (active.specialCooldown > 0) allyStatusNotes.push(`Especial: ${active.specialCooldown}t`)

  const nextAliveIdx = battle.party.findIndex((m, idx) => idx !== battle.activeMemberIndex && m.hp > 0)
  const actions: ChatBotEmbed['actions'] = [
    { id: 'battle-attack', label: 'Atacar', command: '/battle attack', variant: 'primary', autoSubmit: true },
    ...(active.specialCooldown === 0
      ? [{ id: 'battle-special', label: 'Especial', command: '/battle special', variant: 'secondary' as const, autoSubmit: true }]
      : []),
    { id: 'battle-defend', label: 'Defender', command: '/battle defend', variant: 'secondary', autoSubmit: true },
    ...(nextAliveIdx !== -1
      ? [
          {
            id: 'battle-switch',
            label: `Trocar → ${battle.party[nextAliveIdx].name}`,
            command: `/battle switch ${nextAliveIdx + 1}`,
            variant: 'secondary' as const,
            autoSubmit: true,
          },
        ]
      : []),
    { id: 'battle-flee', label: 'Fugir', command: '/battle flee', variant: 'secondary', autoSubmit: true },
  ]

  return {
    title: `Batalha de Anomalia — ${tamerName} (Turno ${battle.turn})`,
    description:
      `**Inimigo:** ${enemy.rareData ? '[Raro] ' : ''}${enemy.name} (Lv. ${enemy.level} • ${enemy.attribute})\n` +
      `HP: \`${buildTextHpBar(enemy.hp, enemy.maxHp)}\`\n` +
      (enemyStatusNotes.length ? `${enemyStatusNotes.join('\n')}\n\n` : '\n') +
      `**Ativo:** ${active.name} (Lv. ${active.level} • ${active.attribute})\n` +
      `HP: \`${buildTextHpBar(active.hp, active.maxHp)}\` • ${allyStatusNotes.join(' • ')}\n\n` +
      `**Time:**\n${partyLines.join('\n')}` +
      (recentLog ? `\n\n**Combate:**\n${recentLog}` : ''),
    color: enemy.charging ? '#fa5252' : BOT_ACCENT_COLOR,
    thumbnailUrl: enemySpecies ? getDigimonArtworkUrl(enemySpecies) : undefined,
    footer: 'Use os botões abaixo ou /battle <attack|special|defend|switch n|flee>',
    actions,
  }
}

function clearBattlesForSpawn(state: DigibotProfileState, spawnId: string): void {
  for (const profile of Object.values(state.tamers)) {
    if (profile.activeBattle?.spawnId === spawnId) {
      profile.activeBattle = undefined
    }
  }
}

function parseBattleTurnInput(
  command: string,
  args: string
): { action: BattleTurnAction | null; error?: string } {
  const normArgs = args.trim()
  if (command === 'battle_attack') return { action: { type: 'attack' } }
  if (command === 'battle_special') return { action: { type: 'special' } }
  if (command === 'battle_defend') return { action: { type: 'defend' } }
  if (command === 'battle_flee') return { action: { type: 'flee' } }
  if (command === 'battle_switch') {
    const slot = Number.parseInt(normArgs, 10)
    if (!Number.isFinite(slot) || slot < 1) {
      return { action: null, error: 'Informe o número do parceiro para trocar. Ex.: `/battle switch 2`.' }
    }
    return { action: { type: 'switch', targetSlot: slot } }
  }

  if (!normArgs) return { action: null }
  const parts = normArgs.split(/\s+/).filter(Boolean)
  const sub = parts[0].toLowerCase()
  if (sub === 'attack' || sub === 'atacar' || sub === 'atk') {
    return { action: { type: 'attack' } }
  }
  if (sub === 'special' || sub === 'especial' || sub === 'skill' || sub === 'tecnica') {
    return { action: { type: 'special' } }
  }
  if (sub === 'defend' || sub === 'defender' || sub === 'guarda' || sub === 'def') {
    return { action: { type: 'defend' } }
  }
  if (sub === 'flee' || sub === 'fugir' || sub === 'recuar') {
    return { action: { type: 'flee' } }
  }
  if (sub === 'switch' || sub === 'trocar') {
    const slot = Number.parseInt(parts[1] ?? '', 10)
    if (!Number.isFinite(slot) || slot < 1) {
      return { action: null, error: 'Informe o número do parceiro para trocar. Ex.: `/battle switch 2`.' }
    }
    return { action: { type: 'switch', targetSlot: slot } }
  }

  return { action: null }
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

function formatDigimonLockStatus(digimon: Pick<CaughtDigimon, 'recoveryReason'>): string {
  return digimon.recoveryReason === 'defeat' ? 'em recuperação' : 'descansando'
}

function buildLockedDigimonReply(
  channelId: string,
  digimon: CaughtDigimon,
  species: DigimonSpecies,
  now: number,
  replyTarget: BotMentionTarget
): ChatMessage {
  const remaining = formatCooldownLabel(getDigimonRecoveryRemainingMs(digimon, now)) || '5:00'
  const reasonLabel = formatDigimonLockStatus(digimon)
  return makeBotReply(
    channelId,
    `**${formatDigimonDisplayName(species, digimon)}** está **${reasonLabel}** por mais **${remaining}**. Durante esse período todas as interações com ele ficam travadas (use \`/select\` se quiser interagir com outro parceiro).`,
    undefined,
    now + 1,
    replyTarget
  )
}

function feedDigimonWithItem(
  tamer: TamerProfile,
  digimon: CaughtDigimon,
  species: DigimonSpecies,
  foodItem: DigibotShopItem,
  now: number
): string {
  const effect = foodItem.foodEffect!
  tamer.lastFeedOrPetAt = now
  adjustStress(digimon, effect.stressDelta)
  adjustBond(digimon, effect.bondDelta)
  applyEmotionDelta(digimon, {
    [effect.emotion]: effect.emotionGain,
    [effect.oppositeEmotion]: -effect.emotionLoss,
  })

  const statCap = getStatTrainingCap(digimon, effect.stat)
  const currentStat = digimon.trainedStats[effect.stat] ?? 0
  let statNote = ''
  if (currentStat < statCap) {
    const nextStat = Math.min(statCap, currentStat + effect.statGain)
    const gained = nextStat - currentStat
    digimon.trainedStats[effect.stat] = nextStat
    statNote = `, **${STAT_LABELS[effect.stat]} +${gained}** (${nextStat}/${statCap})`
  } else {
    statNote = ` (**${STAT_LABELS[effect.stat]}** já no teto ${statCap}/${statCap})`
  }

  return (
    `Você alimentou **${species.name}** com **${foodItem.name}**! ` +
    `Estresse **${digimon.stress}/100**, Vínculo **${digimon.bond}/100** ` +
    `(${EMOTION_META[effect.emotion].label} +${effect.emotionGain}, ${EMOTION_META[effect.oppositeEmotion].label} -${effect.emotionLoss}${statNote}).`
  )
}

/**
 * Valida o uso de um consumível/ferramenta no parceiro selecionado antes de
 * consumi-lo da mochila. Retorna a mensagem de bloqueio ou null quando pode usar.
 */
function validateShopItemUse(
  tamer: TamerProfile,
  digimon: CaughtDigimon,
  item: DigibotShopItem
): string | null {
  const effect = item.useEffect
  if (!effect) return null
  if (effect.partnerSlots && getMaxPartnerSlots(tamer) >= MAX_TAMER_DIGIMONS + MAX_EXTRA_PARTNER_SLOTS) {
    return `Seu Digivice já está no máximo de **${MAX_TAMER_DIGIMONS + MAX_EXTRA_PARTNER_SLOTS} espaços**!`
  }
  if (effect.xp && digimon.level >= 100) {
    const species = getDigimonSpeciesById(digimon.speciesId)
    return `**${species?.name ?? 'Seu Digimon'}** já está no nível máximo!`
  }
  return null
}

/**
 * Aplica o efeito de um consumível/ferramenta da loja no parceiro selecionado.
 * O item já deve ter sido consumido da mochila antes de chamar.
 */
function applyShopItemUse(
  tamer: TamerProfile,
  digimon: CaughtDigimon,
  item: DigibotShopItem,
  now: number
): { message: string; xpResult: DigimonXpGainResult | null } {
  const effect = item.useEffect!
  const parts: string[] = []
  let xpResult: DigimonXpGainResult | null = null

  if (effect.clearRest) {
    digimon.restingUntil = undefined
    digimon.recoveryReason = undefined
    parts.push('recuperação limpa')
  }
  if (typeof effect.stressDelta === 'number' && effect.stressDelta !== 0) {
    adjustStress(digimon, effect.stressDelta)
    parts.push(digimon.stress === 0 ? 'Estresse zerado (**0/100**)' : `Estresse **${digimon.stress}/100**`)
  }
  if (typeof effect.bondDelta === 'number' && effect.bondDelta !== 0) {
    adjustBond(digimon, effect.bondDelta)
    parts.push(`Vínculo **${digimon.bond}/100**`)
  }
  if (typeof effect.careMistakesDelta === 'number' && effect.careMistakesDelta !== 0) {
    digimon.careMistakes = Math.max(0, digimon.careMistakes + effect.careMistakesDelta)
    parts.push(`Erros **${digimon.careMistakes}**`)
  }
  if (typeof effect.trainingCharges === 'number' && effect.trainingCharges !== 0) {
    digimon.trainingCharges = Math.max(0, Math.min(999, digimon.trainingCharges + effect.trainingCharges))
    parts.push(`Cargas de treino **${digimon.trainingCharges}**`)
  }
  if (effect.rerollIvs) {
    const { ivs, ivPercent } = rollDigimonIvs()
    digimon.ivs = ivs
    digimon.ivPercent = ivPercent
    parts.push(`novos IVs **${ivPercent}%**`)
  }
  if (typeof effect.partnerSlots === 'number' && effect.partnerSlots > 0) {
    tamer.extraPartnerSlots = Math.min(
      MAX_EXTRA_PARTNER_SLOTS,
      (tamer.extraPartnerSlots ?? 0) + effect.partnerSlots
    )
    parts.push(`Digivice expandido para **${getMaxPartnerSlots(tamer)} espaços**`)
  }
  if (typeof effect.xp === 'number' && effect.xp > 0) {
    xpResult = grantDigimonXp(tamer, digimon, effect.xp, now, { bypassCooldown: true })
    parts.push(`**+${effect.xp} XP** (Lv. ${digimon.level})`)
  }

  const species = getDigimonSpeciesById(digimon.speciesId)
  const name = species ? formatDigimonDisplayName(species, digimon) : 'seu Digimon'
  return {
    message: `Você usou **${item.name}** em **${name}**! ${parts.join(' • ')}.`,
    xpResult,
  }
}

export interface ProcessDigibotInput {
  channelId: string
  messageId: string
  senderId: string
  senderName: string
  content: string
  mentions?: ChatMention[]
  now?: number
  rng?: () => number
  skipDescriptionFetch?: boolean
}

export async function processDigibotMessage(input: ProcessDigibotInput): Promise<ChatMessage[]> {
  if (!rememberProcessedMessage(`${input.senderId}:${input.messageId}`)) return []

  const now = input.now ?? Date.now()
  const rng = input.rng ?? Math.random
  const resolvedTamerId = input.senderId
  const state: DigibotProfileState = getDigibotProfileState(resolvedTamerId)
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
              { name: 'Anomalias', value: '`/anomaly`, `/battle [attack|special|defend|switch|flee]`, `/hint`, `/capture` (dá Bits, XP e drops)', inline: false },
              { name: 'Digivice (máx. 5, expansível até 8)', value: '`/start`, `/pick`, `/hatch`, `/digimon`, `/select <nº>`, `/info [nº]`', inline: false },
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
      saveDigibotProfileState(resolvedTamerId, state)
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
                  'Fique em uma zona de chamada (mesmo sozinho!) ou em chamada por proximidade para ganhar **+10 XP** no parceiro ativo e **+1 Bit** por minuto. Conversar no chat não dá XP nem altera emoções.',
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
                  'Use `/care`: `alimentar` usa comidas dos 4 elementos compradas na `/shop` (cada uma dá +10 da sua emoção e -10 da oposta: Luz↔Sombra, Fúria↔Harmonia) e `carinho` aumenta +10 Vínculo. Essas duas ações compartilham um intervalo de 5 min. `descansar` reduz -20 Estresse e deixa o parceiro dormindo por 5 min. `/train <stat>` consome **1 carga** (ganha +1 por nível), não dá XP, respeita o teto `valor_base + ABI × 2` e gera **+8 da emoção do atributo** (HP Luz, ATK/SPA Fúria, DEF/SPD Harmonia, SPE Sombra) e **+30 Estresse**. Treinar com Estresse ≥ 70 (ou ficar 3 min em chamada com Estresse ≥ 80) gera **Erros de Cuidado** e abre **Dark Digivolution**.',
                inline: false,
              },
              {
                name: 'Micro-Eventos',
                value:
                  'Acontecem a cada **10 min** em chamada (ou manualmente com `/event` a cada **5 min**). Suas escolhas moldam a personalidade do parceiro.',
                inline: false,
              },
              {
                name: 'Digivice (máx. 5 parceiros, expansível até 8) & DigiTamas',
                value:
                  'Você pode manter até **5 parceiros** simultâneos (expansível até **8** com a **Expansão de Digivice** da `/shop`). Novos parceiros nascem comprando **DigiTamas** na `/shop` e chocando com `/hatch` (In-Training Lv.1, Rookie Lv.5 ou Champion Lv.30). Com uma **Rede de Captura** na mochila, derrote uma anomalia e use `/capture` para capturar o selvagem. Libere espaço com `/release <nº>`.',
                inline: false,
              },
              {
                name: 'Anomalias Digitais',
                value:
                  'Anomalias surgem no seu Digivice com `/anomaly` ou por atividade no DigiBot com nível escalado pelo seu time. Batalhe com `/battle` para ganhar **+25 a +75 Bits**, **+15 a +35 XP bônus** e drops, gerando **+50 Estresse** ao final. Parceiros dormindo, em recuperação ou com Estresse ≥ 80 ficam fora do combate. Derrota coloca o time em **recuperação (5 min)** e fugir bloqueia novas batalhas por **5 min**.',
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
      saveDigibotProfileState(resolvedTamerId, state)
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
      saveDigibotProfileState(resolvedTamerId, state)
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
        saveDigibotProfileState(resolvedTamerId, state)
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
      saveDigibotProfileState(resolvedTamerId, state)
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
        saveDigibotProfileState(resolvedTamerId, state)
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
        saveDigibotProfileState(resolvedTamerId, state)
        return replies
      }
      const { ivs, ivPercent } = rollDigimonIvs(rng)
      const starter = createCaughtDigimon({ speciesId: species.id, rareData: false, level: 5, ivs, ivPercent, now })
      registerDigimonCatch(tamer, starter)
      tamer.starterClaimed = true
      tamer.bits += 100
      saveDigibotProfileState(resolvedTamerId, state)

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
            `Já há uma Anomalia Digital ativa! Use \`/battle\` para enfrentá-la com seu time ou \`/hint\` para dica tática.`,
            buildAnomalyEmbed(state.activeSpawn, existingSpecies),
            now + 1,
            replyTarget
          )
        )
        saveDigibotProfileState(resolvedTamerId, state)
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
        saveDigibotProfileState(resolvedTamerId, state)
        return replies
      }
      const referenceLevel = getReferenceTeamLevel(state, tamer)
      const { spawn, species } = createWildSpawn(input.channelId, now, rng, referenceLevel)
      state.activeSpawn = spawn
      // Uma nova anomalia faz a captura pendente anterior expirar.
      tamer.pendingCapture = undefined
      state.lastSpawnAt = now
      state.lastManualSpawnAt = now
      state.messageCounter = 0
      saveDigibotProfileState(resolvedTamerId, state)
      const description = input.skipDescriptionFetch ? null : await fetchDigimonDescription(species.apiId)
      replies.push(makeBotReply(input.channelId, '', buildAnomalyEmbed(spawn, species, description), now + 1))
      return replies
    }

    if (command === 'hint') {
      if (!state.activeSpawn) {
        replies.push(
          makeBotReply(
            input.channelId,
            `Não há nenhuma Anomalia Digital ativa agora. Continue usando o DigiBot ou execute \`/anomaly\`.`,
            undefined,
            now + 1,
            replyTarget
          )
        )
        saveDigibotProfileState(resolvedTamerId, state)
        return replies
      }
      const species = getDigimonSpeciesById(state.activeSpawn.speciesId)!
      const weakness = getWeaknessAttribute(species.attribute)
      const tacticText = weakness
        ? `Digimons **${weakness}** causam **+30% de dano**!`
        : `Atributo **${species.attribute}** — neutro contra todos os atributos.`
      replies.push(
        makeBotReply(
          input.channelId,
          `Dica tática — **${species.name}** (${species.stage} • ${species.attribute} • Lv. ${state.activeSpawn.level}): ${tacticText} Use \`/battle\` para enfrentar com seu time.`,
          undefined,
          now + 1,
          replyTarget
        )
      )
      return replies
    }

    if (
      command === 'battle' ||
      command === 'battle_attack' ||
      command === 'battle_special' ||
      command === 'battle_defend' ||
      command === 'battle_switch' ||
      command === 'battle_flee'
    ) {
      if (!state.activeSpawn) {
        if (tamer.activeBattle) {
          tamer.activeBattle = undefined
        }
        replies.push(
          makeBotReply(
            input.channelId,
            `Não há nenhuma Anomalia Digital ativa agora. Use \`/anomaly\` para rastrear uma!`,
            undefined,
            now + 1,
            replyTarget
          )
        )
        saveDigibotProfileState(resolvedTamerId, state)
        return replies
      }

      const spawn = state.activeSpawn
      const targetSpecies = getDigimonSpeciesById(spawn.speciesId)!
      if (tamer.activeBattle && tamer.activeBattle.spawnId !== spawn.spawnId) {
        tamer.activeBattle = undefined
      }

      if (!tamer.digimons.length) {
        replies.push(
          makeBotReply(
            input.channelId,
            `Você precisa de pelo menos um parceiro no seu time para batalhar! Use \`/start\` para escolher seu inicial.`,
            undefined,
            now + 1,
            replyTarget
          )
        )
        saveDigibotProfileState(resolvedTamerId, state)
        return replies
      }

      const parsed = parseBattleTurnInput(command, args)
      if (parsed.error) {
        replies.push(makeBotReply(input.channelId, parsed.error, undefined, now + 1, replyTarget))
        saveDigibotProfileState(resolvedTamerId, state)
        return replies
      }

      if (!tamer.activeBattle) {
        if (parsed.action?.type === 'flee') {
          replies.push(
            makeBotReply(
              input.channelId,
              `Você ainda não entrou em batalha contra **${targetSpecies.name}**.`,
              undefined,
              now + 1,
              replyTarget
            )
          )
          saveDigibotProfileState(resolvedTamerId, state)
          return replies
        }

        const battleCdUntil = tamer.battleCooldownUntil ?? 0
        if (battleCdUntil > now) {
          const waitLabel = formatCooldownLabel(battleCdUntil - now) || '5:00'
          replies.push(
            makeBotReply(
              input.channelId,
              `Você recuou de uma batalha recentemente. Aguarde **${waitLabel}** antes de entrar em outro combate.`,
              undefined,
              now + 1,
              replyTarget
            )
          )
          saveDigibotProfileState(resolvedTamerId, state)
          return replies
        }

        const selectedForBattle = getSelectedDigimon(tamer)
        if (selectedForBattle) {
          const selectedBattleSpecies = getDigimonSpeciesById(selectedForBattle.speciesId)!
          if (isDigimonLocked(selectedForBattle, now)) {
            if (!canBattleWhilePartnerSleeps(tamer, selectedForBattle, now)) {
              saveDigibotProfileState(resolvedTamerId, state)
              replies.push(buildLockedDigimonReply(input.channelId, selectedForBattle, selectedBattleSpecies, now, replyTarget))
              return replies
            }
          } else if (selectedForBattle.stress >= 80) {
            saveDigibotProfileState(resolvedTamerId, state)
            replies.push(
              makeBotReply(
                input.channelId,
                `**${formatDigimonDisplayName(selectedBattleSpecies, selectedForBattle)}** está com Estresse **${selectedForBattle.stress}/100** (máximo permitido para batalhar: **79**). Cuide do seu Digimon com \`/care\` antes de entrar em combate.`,
                undefined,
                now + 1,
                replyTarget
              )
            )
            return replies
          }
        }

        const createdBattle = createAnomalyBattle(spawn, targetSpecies, tamer, now)
        if (createdBattle.party.length === 0) {
          saveDigibotProfileState(resolvedTamerId, state)
          replies.push(
            makeBotReply(
              input.channelId,
              `Nenhum parceiro do seu Digivice está apto para batalhar agora (descansando, em recuperação ou com Estresse ≥ 80).`,
              undefined,
              now + 1,
              replyTarget
            )
          )
          return replies
        }

        // Iniciar uma nova batalha faz a captura pendente anterior expirar.
        tamer.pendingCapture = undefined
        tamer.activeBattle = createdBattle
        if (!parsed.action) {
          saveDigibotProfileState(resolvedTamerId, state)
          replies.push(
            makeBotReply(
              input.channelId,
              '',
              buildBattleEmbed(tamer.activeBattle, tamer.name),
              now + 1,
              replyTarget
            )
          )
          return replies
        }
      }

      if (!parsed.action) {
        saveDigibotProfileState(resolvedTamerId, state)
        replies.push(
          makeBotReply(
            input.channelId,
            '',
            buildBattleEmbed(tamer.activeBattle, tamer.name),
            now + 1,
            replyTarget
          )
        )
        return replies
      }

      const result = executeBattleTurn(tamer.activeBattle, parsed.action, rng)
      if (result.error) {
        saveDigibotProfileState(resolvedTamerId, state)
        replies.push(makeBotReply(input.channelId, result.error, undefined, now + 1, replyTarget))
        return replies
      }

      if (result.outcome === 'fled') {
        tamer.activeBattle = undefined
        tamer.battleCooldownUntil = now + BATTLE_FLEE_COOLDOWN_MS
        saveDigibotProfileState(resolvedTamerId, state)
        replies.push(
          makeBotReply(
            input.channelId,
            `${result.turnLog[0] ?? `Você recuou da batalha contra **${targetSpecies.name}**.`} Você poderá iniciar outra batalha em **5:00**.`,
            undefined,
            now + 1,
            replyTarget
          )
        )
        return replies
      }

      if (result.outcome === 'defeat') {
        const battleParty = result.battle.party
        for (const member of battleParty) {
          const partner = tamer.digimons.find((d) => d.uid === member.uid)
          if (!partner) continue
          adjustStress(partner, 50)
          partner.restingUntil = now + DIGIMON_REST_LOCK_MS
          partner.recoveryReason = 'defeat'
          partner.highStressTicks = 0
        }
        state.activeSpawn = null
        clearBattlesForSpawn(state, spawn.spawnId)
        saveDigibotProfileState(resolvedTamerId, state)
        replies.push(
          makeBotReply(
            input.channelId,
            '',
            {
              title: `Anomalia Escapou! (${tamer.name} foi derrotado)`,
              description:
                result.turnLog.join('\n') +
                `\n\nSeu time foi derrotado e **${targetSpecies.name}** escapou do canal.\n` +
                `Todos os parceiros do combate sofreram **+50 Estresse** e entraram **em recuperação por 5:00** (interações travadas nesse período).`,
              color: '#fa5252',
              thumbnailUrl: getDigimonArtworkUrl(targetSpecies),
              footer: 'Cuide e treine seu time • Use /anomaly para procurar outra anomalia',
            },
            now + 1,
            replyTarget
          )
        )
        return replies
      }

      if (result.outcome === 'victory') {
        const battleParty = result.battle.party
        for (const member of battleParty) {
          if (!member.participated) continue
          const partner = tamer.digimons.find((d) => d.uid === member.uid)
          if (!partner) continue
          adjustStress(partner, 50)
        }
        state.activeSpawn = null
        clearBattlesForSpawn(state, spawn.spawnId)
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
        const activeMember = battleParty[result.battle.activeMemberIndex]
        const rewardPartner = battleParty.some((member) => member.uid === selectedPartner?.uid)
          ? selectedPartner
          : tamer.digimons.find((partner) => partner.uid === activeMember?.uid)
        const partnerSpecies = rewardPartner ? getDigimonSpeciesById(rewardPartner.speciesId) : undefined
        const xpResult = rewardPartner
          ? grantDigimonXp(tamer, rewardPartner, bonusXp, now, { bypassCooldown: true })
          : null

        const droppedItem = pickAnomalyDropItem(targetSpecies.rarity, rng)
        if (droppedItem) {
          addInventoryItem(tamer, droppedItem.id, 1)
        }
        // Captura com a Rede: só vale para o Digimon que acabou de ser derrotado.
        const canCapture = (tamer.inventory['capture_net'] ?? 0) > 0 && canAddPartner(tamer)
        tamer.pendingCapture = canCapture
          ? { speciesId: targetSpecies.id, level: spawn.level, rareData: spawn.rareData }
          : undefined
        saveDigibotProfileState(resolvedTamerId, state)

        const lines: string[] = [
          ...result.turnLog,
          '',
          `Você derrotou **${spawn.rareData ? '[Raro] ' : ''}${targetSpecies.name}** (${targetSpecies.stage} • Lv. ${spawn.level}) e recebeu **+${rewardBits} Bits**!`,
          `Participantes do combate acumularam **+50 Estresse** pelo desgaste da batalha.`,
        ]
        if (partnerSpecies) {
          lines.push(`Seu parceiro **${partnerSpecies.name}** absorveu **+${bonusXp} XP** dos dados da anomalia!`)
        }
        if (droppedItem) {
          lines.push(`**Drop raro!** Você encontrou **${droppedItem.name}** (adicionado à mochila).`)
        }
        if (canCapture) {
          lines.push(`Você tem uma **Rede de Captura** na mochila! Use \`/capture\` para capturar **${targetSpecies.name}** (Lv. ${spawn.level}) antes que ele desapareça.`)
        }

        const victoryActions: NonNullable<ChatBotEmbed['actions']> = [
          ...(droppedItem
            ? [
                {
                  id: 'use-drop',
                  label: droppedItem.kind === 'consumable' ? `Usar ${droppedItem.name}` : `Equipar ${droppedItem.name}`,
                  command: `/catalyst ${droppedItem.id}`,
                  variant: 'primary' as const,
                  autoSubmit: true,
                },
              ]
            : []),
          ...(canCapture
            ? [
                {
                  id: 'capture-net',
                  label: 'Capturar com Rede de Captura',
                  command: '/capture',
                  variant: 'primary' as const,
                  autoSubmit: true,
                },
              ]
            : []),
        ]

        replies.push(
          makeBotReply(
            input.channelId,
            '',
            {
              title: `Anomalia Derrotada por ${tamer.name}!`,
              description: lines.join('\n'),
              color: spawn.rareData ? '#fcc419' : '#40c057',
              thumbnailUrl: getDigimonArtworkUrl(targetSpecies),
              footer: `Saldo: ${tamer.bits} Bits • Use /shop para comprar DigiTamas e catalisadores`,
              actions: victoryActions.length > 0 ? victoryActions : undefined,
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

      tamer.activeBattle = result.battle
      saveDigibotProfileState(resolvedTamerId, state)
      replies.push(
        makeBotReply(
          input.channelId,
          '',
          buildBattleEmbed(result.battle, tamer.name, result.turnLog),
          now + 1,
          replyTarget
        )
      )
      return replies
    }

    if (command === 'capture') {
      const pending = tamer.pendingCapture
      if (!pending) {
        replies.push(
          makeBotReply(
            input.channelId,
            `Não há nenhum Digimon selvagem aguardando captura. Derrote uma anomalia com uma **Rede de Captura** na mochila para poder capturar.`,
            undefined,
            now + 1,
            replyTarget
          )
        )
        saveDigibotProfileState(resolvedTamerId, state)
        return replies
      }
      const species = getDigimonSpeciesById(pending.speciesId)
      if (!species) {
        tamer.pendingCapture = undefined
        saveDigibotProfileState(resolvedTamerId, state)
        replies.push(makeBotReply(input.channelId, `Não foi possível identificar o Digimon a ser capturado.`, undefined, now + 1, replyTarget))
        return replies
      }
      if ((tamer.inventory['capture_net'] ?? 0) <= 0) {
        replies.push(
          makeBotReply(
            input.channelId,
            `Você não tem nenhuma **Rede de Captura** na mochila. Compre uma em \`/shop\` por 150 Bits.`,
            undefined,
            now + 1,
            replyTarget
          )
        )
        saveDigibotProfileState(resolvedTamerId, state)
        return replies
      }
      if (!canAddPartner(tamer)) {
        replies.push(
          makeBotReply(
            input.channelId,
            `Seu Digivice está cheio (**${tamer.digimons.length}/${getMaxPartnerSlots(tamer)} parceiros**)! Use \`/release <nº>\` para abrir espaço antes de capturar **${species.name}**.`,
            undefined,
            now + 1,
            replyTarget
          )
        )
        saveDigibotProfileState(resolvedTamerId, state)
        return replies
      }
      consumeInventoryItem(tamer, 'capture_net')
      const { ivs, ivPercent } = rollDigimonIvs()
      const caught = createCaughtDigimon({
        speciesId: species.id,
        rareData: pending.rareData,
        level: pending.level,
        ivs,
        ivPercent,
        now,
      })
      registerDigimonCatch(tamer, caught)
      tamer.pendingCapture = undefined
      saveDigibotProfileState(resolvedTamerId, state)
      replies.push(
        makeBotReply(
          input.channelId,
          '',
          {
            title: `Captura concluída: ${species.name}!`,
            description:
              `Você lançou a **Rede de Captura** e **${species.name}** (Lv. ${pending.level}) entrou para o seu Digivice! ` +
              `IVs: **${caught.ivPercent}%** • Digivice **${tamer.digimons.length}/${getMaxPartnerSlots(tamer)}**.`,
            color: '#40c057',
            thumbnailUrl: getDigimonArtworkUrl(species),
            footer: `Use /select ${tamer.digimons.length} para torná-lo seu parceiro ativo`,
          },
          now + 1,
          replyTarget
        )
      )
      return replies
    }

    if (command === 'hatch') {
      if (!canAddPartner(tamer)) {
        replies.push(
          makeBotReply(
            input.channelId,
            `Seu Digivice atingiu o limite máximo de **${tamer.digimons.length}/${getMaxPartnerSlots(tamer)} parceiros**! Use \`/release <nº>\` para abrir espaço antes de chocar outro DigiTama.`,
            undefined,
            now + 1,
            replyTarget
          )
        )
        saveDigibotProfileState(resolvedTamerId, state)
        return replies
      }

      const eggItem = args
        ? findShopItem(args)
        : getShopItemById(
            (tamer.inventory['digitama_champion'] ?? 0) > 0
              ? 'digitama_champion'
              : (tamer.inventory['digitama_rookie'] ?? 0) > 0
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
        saveDigibotProfileState(resolvedTamerId, state)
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
        saveDigibotProfileState(resolvedTamerId, state)
        return replies
      }

      const pool =
        eggItem.id === 'digitama_classic'
          ? IN_TRAINING_SPECIES_IDS
          : eggItem.id === 'digitama_champion'
          ? CHAMPION_SPECIES_IDS
          : ROOKIE_SPECIES_IDS
      const undiscovered = pool.filter((id) => !tamer.digidexIds.includes(id))
      const candidates = undiscovered.length > 0 ? undiscovered : pool
      const chosenId = candidates[Math.min(candidates.length - 1, Math.floor(rng() * candidates.length))]
      const species = getDigimonSpeciesById(chosenId)!

      const { ivs, ivPercent } = rollDigimonIvs(rng)
      const rareData = rng() < 1 / 32
      const startLevel = eggItem.id === 'digitama_classic' ? 1 : eggItem.id === 'digitama_champion' ? 30 : 5
      const hatched = createCaughtDigimon({
        speciesId: species.id,
        rareData,
        level: startLevel,
        ivs,
        ivPercent,
        now,
      })
      const { isNewDex } = registerDigimonCatch(tamer, hatched)
      saveDigibotProfileState(resolvedTamerId, state)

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
            footer: `Slot #${slotIdx}/${getMaxPartnerSlots(tamer)} no seu Digivice`,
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
        saveDigibotProfileState(resolvedTamerId, state)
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
        saveDigibotProfileState(resolvedTamerId, state)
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
            title: `Digivice de ${tamer.name} (${tamer.digimons.length}/${getMaxPartnerSlots(tamer)})`,
            description: lines.join('\n'),
            color: '#4c6ef5',
            footer: `Página ${page}/${totalPages} • Máx. ${getMaxPartnerSlots(tamer)} parceiros • /select <nº> ou /info <nº>`,
          },
          now + 1,
          replyTarget
        )
      )
      saveDigibotProfileState(resolvedTamerId, state)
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
        saveDigibotProfileState(resolvedTamerId, state)
        return replies
      }
      const chosen = tamer.digimons[num - 1]
      const species = getDigimonSpeciesById(chosen.speciesId)!
      tamer.selectedDigimonUid = chosen.uid
      saveDigibotProfileState(resolvedTamerId, state)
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
        saveDigibotProfileState(resolvedTamerId, state)
        return replies
      }
      const { digimon, index } = resolved
      const species = getDigimonSpeciesById(digimon.speciesId)!
      const evaluated = evaluateEvolutionRoutes(digimon, species)
      const topRoute = evaluated.find((r) => r.eligible) ?? evaluated[0]
      const catItem = getShopItemById(digimon.equippedCatalyst)
      const dominantEmotion = getDominantEmotion(digimon.emotions)
      const statsText = STAT_KEYS.map(
        (k) =>
          `${STAT_LABELS[k]} ${digimon.ivs[k]}${digimon.trainedStats[k] ? `+${digimon.trainedStats[k]}` : ''}/${getStatTrainingCap(digimon, k)}`
      ).join(' • ')
      const isLocked = isDigimonLocked(digimon, now)
      const lockLine = isLocked
        ? `\nStatus: **${formatDigimonLockStatus(digimon)}** (${formatCooldownLabel(getDigimonRecoveryRemainingMs(digimon, now))})`
        : ''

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
                  `Erros de cuidado: **${digimon.careMistakes}** • ABI: **${digimon.abi}** • Cargas de treino: **${digimon.trainingCharges}**\n` +
                  `Dominante: **${EMOTION_META[dominantEmotion].label}**` +
                  lockLine +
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
      saveDigibotProfileState(resolvedTamerId, state)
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
        saveDigibotProfileState(resolvedTamerId, state)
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
      saveDigibotProfileState(resolvedTamerId, state)
      return replies
    }

    if (command === 'nickname') {
      const resolved = resolveTamerDigimon(tamer, '')
      if (!resolved) {
        replies.push(
          makeBotReply(input.channelId, `Selecione um Digimon primeiro com \`/select <nº>\`.`, undefined, now + 1, replyTarget)
        )
        saveDigibotProfileState(resolvedTamerId, state)
        return replies
      }
      if (isDigimonLocked(resolved.digimon, now)) {
        const lockedSpecies = getDigimonSpeciesById(resolved.digimon.speciesId)!
        saveDigibotProfileState(resolvedTamerId, state)
        replies.push(buildLockedDigimonReply(input.channelId, resolved.digimon, lockedSpecies, now, replyTarget))
        return replies
      }
      if (!args) {
        replies.push(
          makeBotReply(input.channelId, `Informe um apelido ou \`reset\`. Ex.: \`/nickname Relâmpago\`.`, undefined, now + 1, replyTarget)
        )
        saveDigibotProfileState(resolvedTamerId, state)
        return replies
      }
      const species = getDigimonSpeciesById(resolved.digimon.speciesId)!
      if (args.toLowerCase() === 'reset') {
        resolved.digimon.nickname = undefined
        saveDigibotProfileState(resolvedTamerId, state)
        replies.push(makeBotReply(input.channelId, `Apelido de **${species.name}** removido.`, undefined, now + 1, replyTarget))
      } else {
        resolved.digimon.nickname = args.slice(0, 24)
        saveDigibotProfileState(resolvedTamerId, state)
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
        saveDigibotProfileState(resolvedTamerId, state)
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
        saveDigibotProfileState(resolvedTamerId, state)
        return replies
      }
      const [removed] = tamer.digimons.splice(num - 1, 1)
      const species = getDigimonSpeciesById(removed.speciesId)!
      if (tamer.selectedDigimonUid === removed.uid) {
        tamer.selectedDigimonUid = tamer.digimons[0]?.uid
      }
      tamer.bits += 15
      saveDigibotProfileState(resolvedTamerId, state)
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
      replies.push(
        makeBotReply(
          input.channelId,
          '',
          {
            title: 'Meu progresso no DigiBot',
            fields: [
              { name: 'DigiDex', value: String(tamer.digidexIds.length), inline: true },
              { name: 'Parceiros', value: String(tamer.digimons.length), inline: true },
              { name: 'Bits', value: String(tamer.bits), inline: true },
            ],
            color: BOT_ACCENT_COLOR,
          },
          now + 1,
          replyTarget
        )
      )
      saveDigibotProfileState(resolvedTamerId, state)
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
        saveDigibotProfileState(resolvedTamerId, state)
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
      saveDigibotProfileState(resolvedTamerId, state)
      return replies
    }

    if (command === 'care') {
      const selected = getSelectedDigimon(tamer)
      if (!selected) {
        replies.push(
          makeBotReply(input.channelId, `Você precisa de um Digimon selecionado primeiro (\`/start\` ou \`/select <nº>\`).`, undefined, now + 1, replyTarget)
        )
        saveDigibotProfileState(resolvedTamerId, state)
        return replies
      }
      const species = getDigimonSpeciesById(selected.speciesId)!
      const rawTrimmed = args.trim()
      const careParts = rawTrimmed ? rawTrimmed.split(/\s+/) : []
      const action = normalizeDigimonName(careParts[0] ?? '')
      const isRestAction = action === 'descansar' || action === 'rest'
      const subArg = careParts.slice(1).join(' ').trim()

      if (!action) {
        const lockNote = isDigimonLocked(selected, now)
          ? `\n**Status:** ${formatDigimonLockStatus(selected)} (${formatCooldownLabel(getDigimonRecoveryRemainingMs(selected, now))})`
          : ''
        replies.push(
          makeBotReply(
            input.channelId,
            '',
            {
              title: `Cuidado — ${formatDigimonDisplayName(species, selected)}`,
              description:
                `**Vínculo:** ${selected.bond}/100 • **Estresse:** ${selected.stress}/100 • **Erros:** ${selected.careMistakes}\n` +
                formatEmotionSummary(selected.emotions) +
                lockNote,
              color: selected.stress >= 70 ? '#fa5252' : '#40c057',
              thumbnailUrl: getDigimonArtworkUrl(species),
              footer: 'Alimentar e dar carinho compartilham um intervalo de 5 min • O parceiro dorme por 5 min ao descansar',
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
        saveDigibotProfileState(resolvedTamerId, state)
        return replies
      }

      if (isDigimonLocked(selected, now)) {
        saveDigibotProfileState(resolvedTamerId, state)
        replies.push(buildLockedDigimonReply(input.channelId, selected, species, now, replyTarget))
        return replies
      }

      if (!isRestAction && tamer.lastFeedOrPetAt > 0 && now - tamer.lastFeedOrPetAt < CARE_COOLDOWN_MS) {
        const waitLabel = formatCooldownLabel(CARE_COOLDOWN_MS - (now - tamer.lastFeedOrPetAt)) || '5:00'
        replies.push(
          makeBotReply(input.channelId, `Aguarde **${waitLabel}** antes de cuidar do seu Digimon novamente.`, undefined, now + 1, replyTarget)
        )
        saveDigibotProfileState(resolvedTamerId, state)
        return replies
      }

      let messageText = ''
      if (action === 'alimentar' || action === 'feed') {
        if (subArg) {
          const foodItem = findFoodItem(subArg)
          if (!foodItem) {
            saveDigibotProfileState(resolvedTamerId, state)
            replies.push(
              makeBotReply(
                input.channelId,
                `Comida não encontrada. Opções na \`/shop\`: \`food_light\` (Fruta Solar), \`food_fury\` (Carne Rubra), \`food_harmony\` (Bolinho Harmônico) e \`food_shadow\` (Cogumelo Sombrio).`,
                undefined,
                now + 1,
                replyTarget
              )
            )
            return replies
          }
          if (!consumeInventoryItem(tamer, foodItem.id)) {
            saveDigibotProfileState(resolvedTamerId, state)
            replies.push(
              makeBotReply(
                input.channelId,
                `Você não possui **${foodItem.name}** na mochila. Compre na \`/shop\` por **${foodItem.price} Bits** (\`/buy ${foodItem.id}\`).`,
                undefined,
                now + 1,
                replyTarget
              )
            )
            return replies
          }
          messageText = feedDigimonWithItem(tamer, selected, species, foodItem, now)
        } else {
          const ownedFoods = DIGIBOT_FOOD_ITEMS.filter((item) => (tamer.inventory[item.id] ?? 0) > 0)
          if (ownedFoods.length === 0) {
            saveDigibotProfileState(resolvedTamerId, state)
            replies.push(
              makeBotReply(
                input.channelId,
                `Você precisa comprar comida elemental na \`/shop\` (**30 Bits** cada: **Fruta Solar**, **Carne Rubra**, **Bolinho Harmônico** ou **Cogumelo Sombrio**) antes de alimentar **${species.name}**.`,
                undefined,
                now + 1,
                replyTarget
              )
            )
            return replies
          }
          if (ownedFoods.length === 1) {
            consumeInventoryItem(tamer, ownedFoods[0].id)
            messageText = feedDigimonWithItem(tamer, selected, species, ownedFoods[0], now)
          } else {
            saveDigibotProfileState(resolvedTamerId, state)
            replies.push(
              makeBotReply(
                input.channelId,
                '',
                {
                  title: `Escolha uma comida para ${formatDigimonDisplayName(species, selected)}`,
                  description: ownedFoods
                    .map((item) => `• **${item.name}** (\`${item.id}\`) x${tamer.inventory[item.id]} — ${item.description}`)
                    .join('\n'),
                  color: '#40c057',
                  footer: 'Use /care alimentar <comida> ou clique em uma opção abaixo',
                  actions: ownedFoods.map((item) => ({
                    id: `feed-${item.id}`,
                    label: `${item.name} (x${tamer.inventory[item.id]})`,
                    command: `/care alimentar ${item.id}`,
                    variant: 'secondary' as const,
                    autoSubmit: true,
                  })),
                },
                now + 1,
                replyTarget
              )
            )
            return replies
          }
        }
      } else if (isRestAction) {
        if (tamer.activeBattle?.party.some((member) => member.uid === selected.uid)) {
          saveDigibotProfileState(resolvedTamerId, state)
          replies.push(
            makeBotReply(
              input.channelId,
              `**${species.name}** está em combate ativo agora! Finalize ou recue da batalha antes de descansar.`,
              undefined,
              now + 1,
              replyTarget
            )
          )
          return replies
        }
        adjustStress(selected, -20)
        selected.highStressTicks = 0
        adjustBond(selected, 4)
        applyEmotionDelta(selected, { light: 5 })
        selected.restingUntil = now + DIGIMON_REST_LOCK_MS
        selected.recoveryReason = 'rest'
        messageText = `**${species.name}** descansou (**-20 Estresse**, agora **${selected.stress}/100**, Luz +5, Vínculo +4) e ficará **dormindo por 5:00**.`
      } else if (action === 'carinho' || action === 'pet') {
        tamer.lastFeedOrPetAt = now
        adjustStress(selected, -10)
        adjustBond(selected, 10)
        applyEmotionDelta(selected, { light: 8 })
        messageText = `**${species.name}** adorou o carinho! Vínculo **${selected.bond}/100**, Estresse **${selected.stress}/100** (Luz +8).`
      } else {
        messageText = `Ação inválida. Use \`/care alimentar [comida]\`, \`/care descansar\` ou \`/care carinho\`.`
      }

      saveDigibotProfileState(resolvedTamerId, state)
      replies.push(makeBotReply(input.channelId, messageText, undefined, now + 1, replyTarget))
      return replies
    }

    if (command === 'train') {
      const selected = getSelectedDigimon(tamer)
      if (!selected) {
        replies.push(
          makeBotReply(input.channelId, `Você precisa de um Digimon selecionado primeiro (\`/start\` ou \`/select <nº>\`).`, undefined, now + 1, replyTarget)
        )
        saveDigibotProfileState(resolvedTamerId, state)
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
                `Cada sessão consome **1 carga de treino** (disponíveis: **${selected.trainingCharges}**), aumenta até **+3** até o teto (**IV + ABI × 2**), gera **0 XP**, **+8 da emoção do atributo** e **+30 Estresse**.\n` +
                (selected.stress >= 100
                  ? `**Bloqueado:** Estresse máximo (**100/100**). Reduza com \`/care\`.\n`
                  : selected.stress >= 70
                  ? `**Atenção:** Estresse atual em **${selected.stress}/100**! Treinar agora causará **Sobrecarga (+1 Erro de Cuidado & Sombra ↑)**.\n`
                  : `Estresse atual: **${selected.stress}/100**\n`) +
                `Escolha o foco em \`/train <hp|atk|def|spa|spd|spe>\`:`,
              color: selected.stress >= 70 ? '#fa5252' : BOT_ACCENT_COLOR,
              actions: [
                { id: 'train-hp', label: 'HP (+8 Luz)', command: '/train hp', variant: 'secondary', autoSubmit: true },
                { id: 'train-atk', label: 'ATK (+8 Fúria)', command: '/train atk', variant: 'secondary', autoSubmit: true },
                { id: 'train-def', label: 'DEF (+8 Harmonia)', command: '/train def', variant: 'secondary', autoSubmit: true },
                { id: 'train-spa', label: 'SPA (+8 Fúria)', command: '/train spa', variant: 'secondary', autoSubmit: true },
                { id: 'train-spd', label: 'SPD (+8 Harmonia)', command: '/train spd', variant: 'secondary', autoSubmit: true },
                { id: 'train-spe', label: 'SPE (+8 Sombra)', command: '/train spe', variant: 'secondary', autoSubmit: true },
              ],
            },
            now + 1,
            replyTarget
          )
        )
        saveDigibotProfileState(resolvedTamerId, state)
        return replies
      }

      if (isDigimonLocked(selected, now)) {
        saveDigibotProfileState(resolvedTamerId, state)
        replies.push(buildLockedDigimonReply(input.channelId, selected, species, now, replyTarget))
        return replies
      }

      if (selected.trainingCharges <= 0) {
        saveDigibotProfileState(resolvedTamerId, state)
        replies.push(
          makeBotReply(
            input.channelId,
            `**${species.name}** não possui cargas de treino disponíveis (**0**). Suba de nível em chamada ou batalhas para ganhar **+1 carga** por nível!`,
            undefined,
            now + 1,
            replyTarget
          )
        )
        return replies
      }

      if (selected.stress >= 100) {
        saveDigibotProfileState(resolvedTamerId, state)
        replies.push(
          makeBotReply(
            input.channelId,
            `**${species.name}** está com Estresse máximo (**100/100**) e não pode treinar agora. Cuide do seu Digimon com \`/care\` antes de treinar novamente.`,
            undefined,
            now + 1,
            replyTarget
          )
        )
        return replies
      }

      const statCap = getStatTrainingCap(selected, statArg)
      const currentTrained = selected.trainedStats[statArg] ?? 0
      if (currentTrained >= statCap) {
        saveDigibotProfileState(resolvedTamerId, state)
        replies.push(
          makeBotReply(
            input.channelId,
            `**${STAT_LABELS[statArg]}** de **${species.name}** já atingiu o teto de treinamento (**${currentTrained}/${statCap}** = IV ${selected.ivs[statArg]} + ABI ${selected.abi} × 2). Use \`/dedigivolve\` para aumentar o ABI e expandir o teto!`,
            undefined,
            now + 1,
            replyTarget
          )
        )
        return replies
      }

      const overloaded = selected.stress >= 70
      const gained = Math.min(3, statCap - currentTrained)
      selected.trainingCharges -= 1
      selected.trainedStats[statArg] = currentTrained + gained
      adjustStress(selected, 30)
      const trainingEmotion = TRAINING_EMOTION_BY_STAT[statArg]
      applyEmotionDelta(selected, { [trainingEmotion]: TRAINING_EMOTION_GAIN })
      if (overloaded) {
        selected.careMistakes += 1
        applyEmotionDelta(selected, { shadow: 14 })
        adjustBond(selected, -6)
      }

      saveDigibotProfileState(resolvedTamerId, state)

      const warningLine = overloaded
        ? `\n**Sobrecarga!** Você forçou demais seu Digimon — **Erro de Cuidado +1** (total: ${selected.careMistakes}, ${EMOTION_META[trainingEmotion].label} +${TRAINING_EMOTION_GAIN}, Sombra +14, Estresse ${selected.stress}/100).`
        : `\nEstresse atual: **${selected.stress}/100** • ${EMOTION_META[trainingEmotion].label} +${TRAINING_EMOTION_GAIN} • 0 XP`

      replies.push(
        makeBotReply(
          input.channelId,
          `**${species.name}** treinou **${STAT_LABELS[statArg]} +${gained}** (${selected.trainedStats[statArg]}/${statCap})! Cargas restantes: **${selected.trainingCharges}**.${warningLine}`,
          undefined,
          now + 1,
          replyTarget
        )
      )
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
          saveDigibotProfileState(resolvedTamerId, state)
          replies.push(makeBotReply(input.channelId, `Este micro-evento já foi respondido ou expirou. Use \`/event\` para gerar um novo.`, undefined, now + 1, replyTarget))
          return replies
        }
        if (requestedInstanceId && tamer.pendingEvent.instanceId !== requestedInstanceId) {
          saveDigibotProfileState(resolvedTamerId, state)
          replies.push(makeBotReply(input.channelId, `Este micro-evento já foi substituído por outro ou expirou.`, undefined, now + 1, replyTarget))
          return replies
        }
        if (!Number.isFinite(choiceNum) || choiceNum < 1 || choiceNum > 3) {
          saveDigibotProfileState(resolvedTamerId, state)
          replies.push(makeBotReply(input.channelId, `Escolha inválida. Informe \`1\`, \`2\` ou \`3\`.`, undefined, now + 1, replyTarget))
          return replies
        }

        const pending = tamer.pendingEvent
        const ev = getMicroEventById(pending.eventId)
        const targetDigimon = tamer.digimons.find((d) => d.uid === pending.digimonUid)
        if (targetDigimon && isDigimonLocked(targetDigimon, now)) {
          const lockedSpecies = getDigimonSpeciesById(targetDigimon.speciesId)!
          saveDigibotProfileState(resolvedTamerId, state)
          replies.push(buildLockedDigimonReply(input.channelId, targetDigimon, lockedSpecies, now, replyTarget))
          return replies
        }
        tamer.pendingEvent = undefined

        if (!ev) {
          saveDigibotProfileState(resolvedTamerId, state)
          replies.push(makeBotReply(input.channelId, `Evento expirado. Use \`/event\` para gerar um novo.`, undefined, now + 1, replyTarget))
          return replies
        }
        if (!targetDigimon) {
          saveDigibotProfileState(resolvedTamerId, state)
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
        saveDigibotProfileState(resolvedTamerId, state)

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
          saveDigibotProfileState(resolvedTamerId, state)
          return replies
        }
        tamer.pendingEvent = undefined
      }

      const selected = getSelectedDigimon(tamer)
      if (!selected) {
        replies.push(
          makeBotReply(input.channelId, `Você precisa de um Digimon selecionado para participar de micro-eventos.`, undefined, now + 1, replyTarget)
        )
        saveDigibotProfileState(resolvedTamerId, state)
        return replies
      }
      const species = getDigimonSpeciesById(selected.speciesId)!
      if (isDigimonLocked(selected, now)) {
        saveDigibotProfileState(resolvedTamerId, state)
        replies.push(buildLockedDigimonReply(input.channelId, selected, species, now, replyTarget))
        return replies
      }

      if (now - tamer.lastEventAt < MANUAL_EVENT_COOLDOWN_MS) {
        const waitSec = Math.ceil((MANUAL_EVENT_COOLDOWN_MS - (now - tamer.lastEventAt)) / 1000)
        replies.push(
          makeBotReply(input.channelId, `Aguarde ${waitSec}s antes de iniciar outro micro-evento.`, undefined, now + 1, replyTarget)
        )
        saveDigibotProfileState(resolvedTamerId, state)
        return replies
      }

      const ev = pickRandomMicroEvent(rng)
      const instanceId = `ev-${Math.random().toString(36).slice(2, 8)}`
      tamer.pendingEvent = { instanceId, eventId: ev.id, digimonUid: selected.uid, createdAt: now }
      tamer.lastEventAt = now
      saveDigibotProfileState(resolvedTamerId, state)
      replies.push(buildMicroEventReply(input.channelId, ev, instanceId, formatDigimonDisplayName(species, selected), now + 1, replyTarget))
      return replies
    }

    if (command === 'shop') {
      const categoryId = normalizeDigimonName(args)
      const category = DIGIBOT_SHOP_CATEGORIES.find((entry) => entry.id === categoryId)
      const visibleCategories = category ? [category] : DIGIBOT_SHOP_CATEGORIES
      const fields = visibleCategories.map((entry) => {
        const products = entry.items.map((item) => {
          const summary = `• **${item.name}** (\`${item.id}\`) — **${item.price} Bits**`
          return category ? `${summary}\n${item.description}` : summary
        })
        return { name: entry.name, value: `${entry.description}\n\n${products.join(category ? '\n\n' : '\n')}`, inline: false }
      })
      const actions: ChatBotEmbed['actions'] = category
        ? [
            ...category.items.map((item) => ({
              id: `buy-${item.id}`,
              label: `${item.name} (${item.price} Bits)`,
              command: `/buy ${item.id}`,
              autoSubmit: true,
            })),
            { id: 'shop-all', label: 'Todas as categorias', command: '/shop', autoSubmit: true },
          ]
        : DIGIBOT_SHOP_CATEGORIES.map((entry) => ({
            id: `shop-${entry.id}`,
            label: entry.name,
            command: `/shop ${entry.id}`,
            autoSubmit: true,
          }))
      replies.push(
        makeBotReply(
          input.channelId,
          '',
          {
            title: `Loja Digital — Saldo: ${tamer.bits} Bits`,
            description: categoryId && !category
              ? 'Categoria desconhecida. Escolha DigiTama, Catalisadores, Comidas ou Ferramentas.'
              : undefined,
            fields,
            color: BOT_ACCENT_COLOR,
            footer: category
              ? 'Use /buy <id> para comprar.'
              : 'Abra uma categoria para ver os efeitos dos itens ou use /buy <id> para comprar.',
            actions,
          },
          now + 1,
          replyTarget
        )
      )
      saveDigibotProfileState(resolvedTamerId, state)
      return replies
    }

    if (command === 'buy') {
      const item = findShopItem(args)
      if (!item) {
        replies.push(
          makeBotReply(input.channelId, `Item não encontrado. Veja os IDs disponíveis em \`/shop\`.`, undefined, now + 1, replyTarget)
        )
        saveDigibotProfileState(resolvedTamerId, state)
        return replies
      }
      if (tamer.bits < item.price) {
        replies.push(
          makeBotReply(
            input.channelId,
            `Bits insuficientes! **${item.name}** custa **${item.price} Bits** (seu saldo: **${tamer.bits} Bits**). Fique em chamada ou derrote anomalias em \`/battle\` para ganhar mais Bits.`,
            undefined,
            now + 1,
            replyTarget
          )
        )
        saveDigibotProfileState(resolvedTamerId, state)
        return replies
      }

      tamer.bits -= item.price
      addInventoryItem(tamer, item.id, 1)
      saveDigibotProfileState(resolvedTamerId, state)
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
                    : item.kind === 'food'
                    ? `Alimentar com ${item.name}`
                    : item.kind === 'consumable' || item.kind === 'tool'
                    ? `Usar ${item.name}`
                    : `Equipar ${item.name}`,
                command:
                  item.kind === 'egg'
                    ? `/hatch ${item.id}`
                    : item.kind === 'food'
                    ? `/care alimentar ${item.id}`
                    : `/catalyst ${item.id}`,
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
        saveDigibotProfileState(resolvedTamerId, state)
        return replies
      }
      const species = getDigimonSpeciesById(selected.speciesId)!
      const norm = normalizeDigimonName(args)

      // O Kit de Reparo existe justamente para limpar a trava de recuperação,
      // então ele é a única exceção ao bloqueio de Digimon travado no /catalyst.
      const useItem = norm ? findShopItem(args) : undefined
      if (norm && isDigimonLocked(selected, now) && !useItem?.useEffect?.clearRest) {
        saveDigibotProfileState(resolvedTamerId, state)
        replies.push(buildLockedDigimonReply(input.channelId, selected, species, now, replyTarget))
        return replies
      }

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
        saveDigibotProfileState(resolvedTamerId, state)
        return replies
      }

      if (norm === 'remover' || norm === 'unequip') {
        if (!selected.equippedCatalyst) {
          replies.push(makeBotReply(input.channelId, `Nenhum catalisador equipado em **${species.name}**.`, undefined, now + 1, replyTarget))
          saveDigibotProfileState(resolvedTamerId, state)
          return replies
        }
        const prev = selected.equippedCatalyst
        selected.equippedCatalyst = undefined
        addInventoryItem(tamer, prev, 1)
        saveDigibotProfileState(resolvedTamerId, state)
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
        saveDigibotProfileState(resolvedTamerId, state)
        return replies
      }
      if (item?.kind === 'food') {
        if ((tamer.inventory[item.id] ?? 0) <= 0) {
          replies.push(
            makeBotReply(input.channelId, `Você não possui **${item.name}** na mochila. Compre em \`/shop\`.`, undefined, now + 1, replyTarget)
          )
          saveDigibotProfileState(resolvedTamerId, state)
          return replies
        }
        if (tamer.lastFeedOrPetAt > 0 && now - tamer.lastFeedOrPetAt < CARE_COOLDOWN_MS) {
          const waitLabel = formatCooldownLabel(CARE_COOLDOWN_MS - (now - tamer.lastFeedOrPetAt)) || '5:00'
          replies.push(
            makeBotReply(input.channelId, `Aguarde **${waitLabel}** antes de cuidar do seu Digimon novamente.`, undefined, now + 1, replyTarget)
          )
          saveDigibotProfileState(resolvedTamerId, state)
          return replies
        }
        consumeInventoryItem(tamer, item.id)
        const feedMsg = feedDigimonWithItem(tamer, selected, species, item, now)
        saveDigibotProfileState(resolvedTamerId, state)
        replies.push(makeBotReply(input.channelId, feedMsg, undefined, now + 1, replyTarget))
        return replies
      }
      if (item?.kind === 'consumable' || item?.kind === 'tool') {
        if (!item.useEffect) {
          saveDigibotProfileState(resolvedTamerId, state)
          replies.push(
            makeBotReply(
              input.channelId,
              item.useHint ??
                `**${item.name}** não pode ser usado diretamente pelo parceiro selecionado.`,
              undefined,
              now + 1,
              replyTarget
            )
          )
          return replies
        }
        const blockReason = validateShopItemUse(tamer, selected, item)
        if (blockReason) {
          saveDigibotProfileState(resolvedTamerId, state)
          replies.push(makeBotReply(input.channelId, blockReason, undefined, now + 1, replyTarget))
          return replies
        }
        if (!consumeInventoryItem(tamer, item.id)) {
          replies.push(
            makeBotReply(input.channelId, `Você não possui **${item.name}** na mochila. Compre em \`/shop\`.`, undefined, now + 1, replyTarget)
          )
          saveDigibotProfileState(resolvedTamerId, state)
          return replies
        }
        const useResult = applyShopItemUse(tamer, selected, item, now)
        saveDigibotProfileState(resolvedTamerId, state)
        replies.push(makeBotReply(input.channelId, useResult.message, undefined, now + 1, replyTarget))
        if (useResult.xpResult) {
          const xpReply = buildXpNotificationReply(input.channelId, tamer, useResult.xpResult, now + 2, replyTarget)
          if (xpReply) replies.push(xpReply)
        }
        return replies
      }

      if (!item || !consumeInventoryItem(tamer, item.id)) {
        replies.push(
          makeBotReply(input.channelId, `Você não possui esse item na mochila. Compre em \`/shop\`.`, undefined, now + 1, replyTarget)
        )
        saveDigibotProfileState(resolvedTamerId, state)
        return replies
      }

      if (selected.equippedCatalyst) {
        addInventoryItem(tamer, selected.equippedCatalyst, 1)
      }
      selected.equippedCatalyst = item.id
      saveDigibotProfileState(resolvedTamerId, state)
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
      const preSelected = getSelectedDigimon(tamer)
      if (preSelected && isDigimonLocked(preSelected, now)) {
        const preSpecies = getDigimonSpeciesById(preSelected.speciesId)!
        saveDigibotProfileState(resolvedTamerId, state)
        replies.push(buildLockedDigimonReply(input.channelId, preSelected, preSpecies, now, replyTarget))
        return replies
      }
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
        saveDigibotProfileState(resolvedTamerId, state)
        return replies
      }
      const fromSpecies = getDigimonSpeciesById(result.fromSpeciesId)!
      const toSpecies = getDigimonSpeciesById(result.toSpeciesId)!
      saveDigibotProfileState(resolvedTamerId, state)

      replies.push(
        makeBotReply(
          input.channelId,
          '',
          {
            title: `De-Digivolution: ${fromSpecies.name} → ${toSpecies.name}!`,
            description:
              `**${toSpecies.name}** voltou ao estágio **${toSpecies.stage}** (Lv. ${result.newLevel}) com **Sincronia (ABI) ${result.newAbi}**, Estresse reduzido e emoções reiniciadas (Luz/Fúria/Harmonia/Sombra = 10)!\nAgora você pode treinar ou usar outro catalisador para seguir um novo galho da teia.`,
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

  // Atividade no DigiBot conta apenas para Anomalias Digitais (XP e Bits vêm por tempo em chamada)
  state.messageCounter += 1
  if (!state.activeSpawn && state.messageCounter >= state.nextSpawnAtCount && now - state.lastSpawnAt >= AUTO_SPAWN_COOLDOWN_MS) {
    const referenceLevel = getReferenceTeamLevel(state, tamer)
    const { spawn, species } = createWildSpawn(input.channelId, now, rng, referenceLevel)
    state.activeSpawn = spawn
    // Uma nova anomalia faz a captura pendente anterior expirar.
    tamer.pendingCapture = undefined
    state.messageCounter = 0
    state.nextSpawnAtCount = 5 + Math.floor(rng() * 4)
    state.lastSpawnAt = now
    saveDigibotProfileState(resolvedTamerId, state)
    const description = input.skipDescriptionFetch ? null : await fetchDigimonDescription(species.apiId)
    replies.push(makeBotReply(input.channelId, '', buildAnomalyEmbed(spawn, species, description), now + 2))
    return replies
  }

  saveDigibotProfileState(resolvedTamerId, state)
  return replies
}

export interface InCallParticipant {
  id: string
  name: string
}

export interface ProcessDigibotCallTickInput {
  channelId: string
  participants: InCallParticipant[]
  now?: number
  rng?: () => number
}

export function processDigibotCallTick(input: ProcessDigibotCallTickInput): ChatMessage[] {
  if (!input.participants.length) return []
  const now = input.now ?? Date.now()
  const rng = input.rng ?? Math.random
  const replies: ChatMessage[] = []

  for (const participant of input.participants) {
    if (!participant.id || participant.id.startsWith('bot:')) continue
    const state = getDigibotProfileState(participant.id)
    const tamer = getOrCreateTamer(state, participant.id, participant.name)
    if (now - tamer.lastCallTickAt < CALL_TICK_MIN_GAP_MS) continue

    tamer.lastCallTickAt = now
    tamer.callMinutesTotal += 1
    tamer.bits += CALL_BITS_PER_TICK

    const replyTarget: BotMentionTarget = { id: tamer.id, name: tamer.name }
    const selected = getSelectedDigimon(tamer)
    if (!selected) {
      saveDigibotProfileState(participant.id, state)
      continue
    }

    const selectedSpecies = getDigimonSpeciesById(selected.speciesId)
    if (isDigimonLocked(selected, now)) {
      selected.highStressTicks = 0
    } else if (selected.stress >= 80) {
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
    saveDigibotProfileState(participant.id, state)
  }
  return replies
}
