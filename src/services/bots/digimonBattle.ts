import {
  getDigimonSpeciesById,
  type DigimonAttribute,
  type DigimonRarity,
  type DigimonSpecies,
  type DigimonStage,
} from './digimonCatalog'
import {
  isDigimonLocked,
  type CaughtDigimon,
  type DigibotProfileState,
  type TamerProfile,
  type WildDigimonSpawn,
} from './digimonStore'

export type BattleActionType = 'attack' | 'special' | 'defend' | 'switch' | 'flee'

export type BattleTurnAction =
  | { type: 'attack' }
  | { type: 'special' }
  | { type: 'defend' }
  | { type: 'switch'; targetSlot: number }
  | { type: 'flee' }

export interface BattlePartyMember {
  uid: string
  speciesId: number
  name: string
  nickname?: string
  level: number
  attribute: DigimonAttribute
  stage: DigimonStage
  rareData: boolean
  hp: number
  maxHp: number
  atk: number
  def: number
  spa: number
  spd: number
  spe: number
  specialCooldown: number
  defending: boolean
  charged: boolean
  participated?: boolean
}

export interface BattleEnemyState {
  speciesId: number
  name: string
  level: number
  attribute: DigimonAttribute
  stage: DigimonStage
  rarity: DigimonRarity
  rareData: boolean
  hp: number
  maxHp: number
  atk: number
  def: number
  spa: number
  spd: number
  spe: number
  charging: boolean
}

export interface ActiveAnomalyBattle {
  battleId: string
  spawnId: string
  turn: number
  activeMemberIndex: number
  party: BattlePartyMember[]
  enemy: BattleEnemyState
  log: string[]
  startedAt: number
}

export interface BattleTurnResult {
  battle: ActiveAnomalyBattle
  outcome: 'ongoing' | 'victory' | 'defeat' | 'fled'
  turnLog: string[]
  error?: string
}

export interface PartnerCombatStats {
  maxHp: number
  atk: number
  def: number
  spa: number
  spd: number
  spe: number
}

const STRONG_AGAINST: Partial<Record<DigimonAttribute, DigimonAttribute>> = {
  Vaccine: 'Virus',
  Virus: 'Data',
  Data: 'Vaccine',
}

const WEAK_TO: Partial<Record<DigimonAttribute, DigimonAttribute>> = {
  Virus: 'Vaccine',
  Data: 'Virus',
  Vaccine: 'Data',
}

const RARITY_POWER_MULT: Record<DigimonRarity, number> = {
  common: 0.88,
  uncommon: 0.95,
  rare: 1.04,
  mega: 1.12,
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value))
}

export function getAttributeMultiplier(attacker: DigimonAttribute, defender: DigimonAttribute): number {
  if (STRONG_AGAINST[attacker] === defender) return 1.3
  if (STRONG_AGAINST[defender] === attacker) return 0.8
  return 1.0
}

export function getWeaknessAttribute(defender: DigimonAttribute): DigimonAttribute | null {
  return WEAK_TO[defender] ?? null
}

export function formatAttributeMatchupLabel(
  attacker: DigimonAttribute,
  defender: DigimonAttribute
): { label: string; tone: 'effective' | 'resist' | 'neutral' } {
  const mult = getAttributeMultiplier(attacker, defender)
  if (mult > 1) return { label: 'Super efetivo (+30%)', tone: 'effective' }
  if (mult < 1) return { label: 'Pouco efetivo (-20%)', tone: 'resist' }
  return { label: 'Neutro', tone: 'neutral' }
}

export function getReferenceTeamLevel(state: DigibotProfileState, tamer?: TamerProfile): number {
  if (tamer && tamer.digimons.length > 0) {
    const sorted = tamer.digimons.map((d) => d.level).sort((a, b) => b - a)
    if (sorted.length === 1) return clamp(Math.round(sorted[0]), 1, 100)
    return clamp(Math.round((sorted[0] + sorted[1]) / 2), 1, 100)
  }

  const maxLevels: number[] = []
  for (const profile of Object.values(state.tamers)) {
    if (!profile.digimons.length) continue
    maxLevels.push(Math.max(...profile.digimons.map((d) => d.level)))
  }
  if (maxLevels.length > 0) {
    const avg = maxLevels.reduce((sum, lvl) => sum + lvl, 0) / maxLevels.length
    return clamp(Math.round(avg), 1, 100)
  }

  return 5
}

export function computeAnomalyLevel(
  species: DigimonSpecies,
  referenceLevel: number,
  rng: () => number = Math.random
): number {
  const ref = clamp(Math.round(referenceLevel), 1, 100)
  const roll = clamp(rng(), 0, 0.999999)
  let rawLevel = ref
  if (species.rarity === 'common') {
    rawLevel = ref - 1 + Math.floor(roll * 2)
  } else if (species.rarity === 'uncommon') {
    rawLevel = ref - 1 + Math.floor(roll * 3)
  } else if (species.rarity === 'rare') {
    rawLevel = ref + Math.floor(roll * 3)
  } else {
    rawLevel = ref + 1 + Math.floor(roll * 3)
  }
  const minLevel = species.rarity === 'mega' ? 3 : 2
  return clamp(rawLevel, minLevel, 100)
}

export function computePartnerCombatStats(
  digimon: CaughtDigimon,
  species: DigimonSpecies
): PartnerCombatStats {
  const [baseHp, baseAtk, baseDef, baseSpa, baseSpd, baseSpe] = species.baseStats
  const bonusMult =
    (digimon.rareData ? 1.05 : 1) * (1 + digimon.bond * 0.0008 + digimon.abi * 0.0008)
  const level = clamp(digimon.level, 1, 100)

  const maxHp = Math.max(
    40,
    Math.round((baseHp + digimon.ivs.hp * 0.6 + digimon.trainedStats.hp * 1.2) * (0.9 + level * 0.065) * bonusMult)
  )
  const calcStat = (base: number, iv: number, trained: number) =>
    Math.max(12, Math.round((base + iv * 0.5 + trained * 1.1) * (0.75 + level * 0.04) * bonusMult))

  return {
    maxHp,
    atk: calcStat(baseAtk, digimon.ivs.atk, digimon.trainedStats.atk),
    def: calcStat(baseDef, digimon.ivs.def, digimon.trainedStats.def),
    spa: calcStat(baseSpa, digimon.ivs.spa, digimon.trainedStats.spa),
    spd: calcStat(baseSpd, digimon.ivs.spd, digimon.trainedStats.spd),
    spe: calcStat(baseSpe, digimon.ivs.spe, digimon.trainedStats.spe),
  }
}

export function computeAnomalyCombatStats(
  spawn: WildDigimonSpawn,
  species: DigimonSpecies,
  party: BattlePartyMember[],
  partyBaseStatAvgs: number[]
): PartnerCombatStats {
  const [baseHp, baseAtk, baseDef, baseSpa, baseSpd, baseSpe] = species.baseStats
  const enemyAvgBase = (baseHp + baseAtk + baseDef + baseSpa + baseSpd + baseSpe) / 6
  const teamMaxAvgBase = Math.max(...partyBaseStatAvgs, 45)
  const tierCapRatio = enemyAvgBase > teamMaxAvgBase * 1.15 ? (teamMaxAvgBase * 1.15) / enemyAvgBase : 1

  const rarityPowerMult = RARITY_POWER_MULT[species.rarity] * (spawn.rareData ? 1.05 : 1)
  const teamHpFactor = 1 + Math.min(4, Math.max(0, party.length - 1)) * 0.35
  const level = clamp(spawn.level, 1, 100)

  const scaledHpBase = baseHp * tierCapRatio
  const maxHp = Math.max(
    45,
    Math.round((scaledHpBase + spawn.ivs.hp * 0.6) * (0.9 + level * 0.065) * teamHpFactor * rarityPowerMult)
  )
  const calcEnemyStat = (base: number, iv: number) =>
    Math.max(12, Math.round((base * tierCapRatio + iv * 0.5) * (0.75 + level * 0.04) * rarityPowerMult))

  return {
    maxHp,
    atk: calcEnemyStat(baseAtk, spawn.ivs.atk),
    def: calcEnemyStat(baseDef, spawn.ivs.def),
    spa: calcEnemyStat(baseSpa, spawn.ivs.spa),
    spd: calcEnemyStat(baseSpd, spawn.ivs.spd),
    spe: calcEnemyStat(baseSpe, spawn.ivs.spe),
  }
}

function formatAllyDisplayName(member: Pick<BattlePartyMember, 'name' | 'nickname'>): string {
  return member.nickname ? `${member.name} "${member.nickname}"` : member.name
}

function isReadyForBattle(digimon: CaughtDigimon, now: number): boolean {
  return !isDigimonLocked(digimon, now) && digimon.stress < 80
}

export function canBattleWhilePartnerSleeps(tamer: TamerProfile, selected: CaughtDigimon, now: number): boolean {
  return selected.recoveryReason !== 'defeat' &&
    tamer.digimons.some((digimon) =>
      digimon.uid !== selected.uid && isReadyForBattle(digimon, now) && getDigimonSpeciesById(digimon.speciesId)
    )
}

export function createAnomalyBattle(
  spawn: WildDigimonSpawn,
  enemySpecies: DigimonSpecies,
  tamer: TamerProfile,
  now: number = Date.now()
): ActiveAnomalyBattle {
  const party: BattlePartyMember[] = []
  const partyBaseStatAvgs: number[] = []

  for (const digimon of tamer.digimons) {
    if (!isReadyForBattle(digimon, now)) continue
    const sp = getDigimonSpeciesById(digimon.speciesId)
    if (!sp) continue
    const stats = computePartnerCombatStats(digimon, sp)
    const baseAvg = sp.baseStats.reduce((sum, val) => sum + val, 0) / sp.baseStats.length
    partyBaseStatAvgs.push(baseAvg)
    party.push({
      uid: digimon.uid,
      speciesId: sp.id,
      name: sp.name,
      ...(digimon.nickname ? { nickname: digimon.nickname } : {}),
      level: digimon.level,
      attribute: sp.attribute,
      stage: sp.stage,
      rareData: digimon.rareData,
      hp: stats.maxHp,
      maxHp: stats.maxHp,
      atk: stats.atk,
      def: stats.def,
      spa: stats.spa,
      spd: stats.spd,
      spe: stats.spe,
      specialCooldown: 0,
      defending: false,
      charged: false,
      participated: false,
    })
  }

  let activeMemberIndex = party.findIndex((m) => m.uid === tamer.selectedDigimonUid)
  if (activeMemberIndex < 0) activeMemberIndex = 0
  if (party[activeMemberIndex]) {
    party[activeMemberIndex].participated = true
  }

  const enemyStats = computeAnomalyCombatStats(spawn, enemySpecies, party, partyBaseStatAvgs)
  const enemy: BattleEnemyState = {
    speciesId: enemySpecies.id,
    name: enemySpecies.name,
    level: spawn.level,
    attribute: enemySpecies.attribute,
    stage: enemySpecies.stage,
    rarity: enemySpecies.rarity,
    rareData: spawn.rareData,
    hp: enemyStats.maxHp,
    maxHp: enemyStats.maxHp,
    atk: enemyStats.atk,
    def: enemyStats.def,
    spa: enemyStats.spa,
    spd: enemyStats.spd,
    spe: enemyStats.spe,
    charging: false,
  }

  const lead = party[activeMemberIndex]
  const leadLabel = lead ? `${formatAllyDisplayName(lead)} (Lv. ${lead.level})` : 'Parceiro'
  const enemyLabel = `${enemy.rareData ? '[Raro] ' : ''}${enemy.name} (Lv. ${enemy.level})`

  return {
    battleId: `dbat-${Math.random().toString(36).slice(2, 10)}`,
    spawnId: spawn.spawnId,
    turn: 1,
    activeMemberIndex,
    party,
    enemy,
    log: [`⚔️ ${leadLabel} entrou em combate contra a Anomalia ${enemyLabel}!`],
    startedAt: now,
  }
}

function cloneBattle(battle: ActiveAnomalyBattle): ActiveAnomalyBattle {
  return {
    ...battle,
    party: battle.party.map((m) => ({ ...m })),
    enemy: { ...battle.enemy },
    log: [...battle.log],
  }
}

function calcDamage(
  offense: number,
  defense: number,
  power: number,
  attrMult: number,
  charged: boolean,
  crit: boolean,
  rng: () => number
): number {
  const variance = 0.9 + clamp(rng(), 0, 1) * 0.2
  const raw = offense * 0.58 * power * (100 / (100 + defense * 0.65))
  const total = raw * attrMult * (charged ? 1.35 : 1) * (crit ? 1.35 : 1) * variance
  return Math.max(4, Math.round(total))
}

function appendBattleLog(battle: ActiveAnomalyBattle, entries: string[]): void {
  battle.log = [...battle.log, ...entries].slice(-10)
}

function performPlayerStrike(
  active: BattlePartyMember,
  enemy: BattleEnemyState,
  isSpecial: boolean,
  rng: () => number,
  turnLog: string[]
): void {
  const attrMult = getAttributeMultiplier(active.attribute, enemy.attribute)
  const usePhysical = !isSpecial || active.atk >= active.spa
  const offense = isSpecial ? Math.max(active.atk, active.spa) : active.atk
  const defense = usePhysical ? enemy.def : enemy.spd
  const power = isSpecial ? 1.5 : 1.0
  const critChance = isSpecial ? 0.12 : 0.1
  const isCrit = rng() < critChance
  const wasCharged = active.charged
  active.charged = false

  const damage = calcDamage(offense, defense, power, attrMult, wasCharged, isCrit, rng)
  enemy.hp = Math.max(0, enemy.hp - damage)

  if (isSpecial) {
    active.specialCooldown = 2
  }

  const tags: string[] = []
  if (attrMult > 1) tags.push('Super efetivo!')
  else if (attrMult < 1) tags.push('Pouco efetivo')
  if (wasCharged) tags.push('Focado')
  if (isCrit) tags.push('Crítico!')
  const tagText = tags.length ? ` (${tags.join(' • ')})` : ''
  const moveLabel = isSpecial ? 'Golpe Especial' : 'Ataque'

  turnLog.push(
    `🗡️ **${formatAllyDisplayName(active)}** usou **${moveLabel}** e causou **${damage} de dano** em ${enemy.name}${tagText}!`
  )
}

function performEnemyTurn(
  battle: ActiveAnomalyBattle,
  rng: () => number,
  turnLog: string[]
): 'ongoing' | 'defeat' {
  const active = battle.party[battle.activeMemberIndex]
  const enemy = battle.enemy
  if (!active || active.hp <= 0) {
    const nextAlive = battle.party.findIndex((m) => m.hp > 0)
    if (nextAlive === -1) return 'defeat'
    battle.activeMemberIndex = nextAlive
    return 'ongoing'
  }

  if (enemy.charging) {
    enemy.charging = false
    const usePhysical = enemy.atk >= enemy.spa
    const offense = Math.max(enemy.atk, enemy.spa)
    const defense = usePhysical ? active.def : active.spd
    const attrMult = getAttributeMultiplier(enemy.attribute, active.attribute)
    const isCrit = rng() < 0.08
    let damage = calcDamage(offense, defense, 1.55, attrMult, false, isCrit, rng)
    if (active.defending) {
      damage = Math.max(2, Math.round(damage * 0.45))
    }
    active.hp = Math.max(0, active.hp - damage)
    const defendNote = active.defending ? ' (reduzido pela defesa!)' : ''
    turnLog.push(
      `💥 **${enemy.name}** liberou **Ataque Sobrecarregado** e causou **${damage} de dano** em ${formatAllyDisplayName(active)}${defendNote}!`
    )
  } else if (battle.turn >= 2 && rng() < 0.25) {
    enemy.charging = true
    turnLog.push(
      `⚠️ **${enemy.name}** está concentrando energia para um ataque pesado no próximo turno! Use Defender!`
    )
    return 'ongoing'
  } else {
    const isSpecialBlast = rng() < 0.3
    const offense = isSpecialBlast ? enemy.spa : enemy.atk
    const defense = isSpecialBlast ? active.spd : active.def
    const power = isSpecialBlast ? 1.15 : 1.0
    const attrMult = getAttributeMultiplier(enemy.attribute, active.attribute)
    const isCrit = rng() < 0.08
    let damage = calcDamage(offense, defense, power, attrMult, false, isCrit, rng)
    if (active.defending) {
      damage = Math.max(2, Math.round(damage * 0.45))
    }
    active.hp = Math.max(0, active.hp - damage)
    const moveName = isSpecialBlast ? 'Rajada Digital' : 'Investida'
    const defendNote = active.defending ? ' (defendido!)' : ''
    const critNote = isCrit ? ' (Crítico!)' : ''
    turnLog.push(
      `⚡ **${enemy.name}** usou **${moveName}** e causou **${damage} de dano** em ${formatAllyDisplayName(active)}${critNote}${defendNote}!`
    )
  }

  if (active.hp <= 0) {
    turnLog.push(`💀 **${formatAllyDisplayName(active)}** caiu em combate!`)
    const nextAlive = battle.party.findIndex((m) => m.hp > 0)
    if (nextAlive === -1) {
      turnLog.push(`🚨 Todo o seu time foi derrotado! A anomalia ${enemy.name} escapou do canal!`)
      return 'defeat'
    }
    battle.activeMemberIndex = nextAlive
    const replacement = battle.party[nextAlive]
    replacement.participated = true
    turnLog.push(`🔄 **${formatAllyDisplayName(replacement)}** assumiu a linha de frente!`)
  }

  return 'ongoing'
}

function finalizeTurn(
  battle: ActiveAnomalyBattle,
  usedSpecialUid: string | null,
  turnLog: string[]
): void {
  for (const member of battle.party) {
    member.defending = false
    if (member.uid !== usedSpecialUid && member.specialCooldown > 0) {
      member.specialCooldown -= 1
    }
  }
  battle.turn += 1
  appendBattleLog(battle, turnLog)
}

export function executeBattleTurn(
  currentBattle: ActiveAnomalyBattle,
  action: BattleTurnAction,
  rng: () => number = Math.random
): BattleTurnResult {
  const battle = cloneBattle(currentBattle)
  if (!battle.party.length) {
    return {
      battle,
      outcome: 'defeat',
      turnLog: [],
      error: 'Seu time não possui Digimons disponíveis para batalhar.',
    }
  }

  if (battle.activeMemberIndex < 0 || battle.activeMemberIndex >= battle.party.length) {
    const fallback = battle.party.findIndex((m) => m.hp > 0)
    battle.activeMemberIndex = fallback >= 0 ? fallback : 0
  }

  let active = battle.party[battle.activeMemberIndex]
  if (active.hp <= 0) {
    const aliveIdx = battle.party.findIndex((m) => m.hp > 0)
    if (aliveIdx === -1) {
      return { battle, outcome: 'defeat', turnLog: ['Seu time inteiro já está fora de combate.'] }
    }
    battle.activeMemberIndex = aliveIdx
    active = battle.party[aliveIdx]
  }

  if (action.type === 'flee') {
    const turnLog = [`🏃 Você recuou da batalha contra **${battle.enemy.name}**. A anomalia continua no canal.`]
    appendBattleLog(battle, turnLog)
    return { battle, outcome: 'fled', turnLog }
  }

  if (action.type === 'special' && active.specialCooldown > 0) {
    return {
      battle: currentBattle,
      outcome: 'ongoing',
      turnLog: [],
      error: `O Golpe Especial de **${formatAllyDisplayName(active)}** ainda está em recarga (${active.specialCooldown} turno${active.specialCooldown > 1 ? 's' : ''}).`,
    }
  }

  if (action.type === 'switch') {
    const targetIdx = action.targetSlot - 1
    if (!Number.isInteger(action.targetSlot) || targetIdx < 0 || targetIdx >= battle.party.length) {
      return {
        battle: currentBattle,
        outcome: 'ongoing',
        turnLog: [],
        error: `Slot inválido. Escolha um parceiro entre #1 e #${battle.party.length}.`,
      }
    }
    if (targetIdx === battle.activeMemberIndex) {
      return {
        battle: currentBattle,
        outcome: 'ongoing',
        turnLog: [],
        error: `**${formatAllyDisplayName(active)}** já está na linha de frente!`,
      }
    }
    const target = battle.party[targetIdx]
    if (target.hp <= 0) {
      return {
        battle: currentBattle,
        outcome: 'ongoing',
        turnLog: [],
        error: `**${formatAllyDisplayName(target)}** está sem HP (KO) e não pode entrar em combate.`,
      }
    }
  }

  const turnLog: string[] = []
  let usedSpecialUid: string | null = null

  if (action.type === 'switch') {
    active.defending = false
    battle.activeMemberIndex = action.targetSlot - 1
    active = battle.party[battle.activeMemberIndex]
    active.participated = true
    turnLog.push(`🔄 Você trocou para **#${action.targetSlot} ${formatAllyDisplayName(active)}**!`)

    const enemyOutcome = performEnemyTurn(battle, rng, turnLog)
    if (enemyOutcome === 'defeat') {
      appendBattleLog(battle, turnLog)
      return { battle, outcome: 'defeat', turnLog }
    }
    finalizeTurn(battle, usedSpecialUid, turnLog)
    return { battle, outcome: 'ongoing', turnLog }
  }

  if (action.type === 'defend') {
    active.defending = true
    active.charged = true
    const healAmount = Math.max(5, Math.round(active.maxHp * 0.1))
    const prevHp = active.hp
    active.hp = Math.min(active.maxHp, active.hp + healAmount)
    const healed = active.hp - prevHp
    turnLog.push(
      `🛡️ **${formatAllyDisplayName(active)}** entrou em postura defensiva${healed > 0 ? ` (+${healed} HP)` : ''} e carregou o próximo ataque (+35% dano)!`
    )

    const enemyOutcome = performEnemyTurn(battle, rng, turnLog)
    if (enemyOutcome === 'defeat') {
      appendBattleLog(battle, turnLog)
      return { battle, outcome: 'defeat', turnLog }
    }
    finalizeTurn(battle, usedSpecialUid, turnLog)
    return { battle, outcome: 'ongoing', turnLog }
  }

  // Attack or Special
  const isSpecial = action.type === 'special'
  if (isSpecial) {
    usedSpecialUid = active.uid
  }

  const playerActsFirst = active.spe >= battle.enemy.spe
  if (playerActsFirst) {
    performPlayerStrike(active, battle.enemy, isSpecial, rng, turnLog)
    if (battle.enemy.hp <= 0) {
      turnLog.push(`🏆 **${battle.enemy.name}** foi neutralizado!`)
      finalizeTurn(battle, usedSpecialUid, turnLog)
      return { battle, outcome: 'victory', turnLog }
    }

    const enemyOutcome = performEnemyTurn(battle, rng, turnLog)
    if (enemyOutcome === 'defeat') {
      appendBattleLog(battle, turnLog)
      return { battle, outcome: 'defeat', turnLog }
    }
  } else {
    const actingUid = active.uid
    const enemyOutcome = performEnemyTurn(battle, rng, turnLog)
    if (enemyOutcome === 'defeat') {
      appendBattleLog(battle, turnLog)
      return { battle, outcome: 'defeat', turnLog }
    }

    const attackerStillAlive = battle.party.find((m) => m.uid === actingUid && m.hp > 0)
    if (attackerStillAlive) {
      performPlayerStrike(attackerStillAlive, battle.enemy, isSpecial, rng, turnLog)
      if (battle.enemy.hp <= 0) {
        turnLog.push(`🏆 **${battle.enemy.name}** foi neutralizado!`)
        finalizeTurn(battle, usedSpecialUid, turnLog)
        return { battle, outcome: 'victory', turnLog }
      }
    }
  }

  finalizeTurn(battle, usedSpecialUid, turnLog)
  return { battle, outcome: 'ongoing', turnLog }
}
