import React, { useEffect, useMemo, useRef, useState } from 'react'
import {
  AlertTriangle,
  Award,
  BookOpen,
  Coins,
  Cpu,
  Dumbbell,
  Egg,
  GitBranch,
  Heart,
  HelpCircle,
  Info,
  Moon,
  Network,
  Pencil,
  PhoneCall,
  Radar,
  RotateCcw,
  ShoppingBag,
  Sparkles,
  Swords,
  Trash2,
  Users,
  Utensils,
  Zap,
} from 'lucide-react'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../../ui/Tabs'
import {
  DIGIMON_SPECIES,
  STARTER_DIGIMON_IDS,
  getDigimonArtworkUrl,
  getDigimonSpeciesById,
  getPriorSpeciesIds,
  type DigimonEmotion,
  type DigimonSpecies,
  type DigimonStatKey,
} from '../../../services/bots/digimonCatalog'
import {
  formatCooldownLabel,
  type DigibotCooldownSnapshot,
} from '../../../services/bots/digimonCooldowns'
import {
  DIGIBOT_FOOD_ITEMS,
  DIGIBOT_SHOP_ITEMS,
  EMOTION_META,
  STAT_KEYS,
  STAT_LABELS,
  evaluateEvolutionRoutes,
  formatRouteHint,
  getDominantEmotion,
  getMicroEventById,
  getShopItemById,
} from '../../../services/bots/digimonEvolution'
import {
  MAX_TAMER_DIGIMONS,
  getStatTrainingCap,
  type CaughtDigimon,
  type DigibotSpaceState,
  type TamerProfile,
} from '../../../services/bots/digimonStore'
import {
  DigimonSprite,
  RpgCooldownButton,
  RpgProgressBar,
  type RpgBarTone,
} from './DigibotRpgHelpers'
import { DigibotAnomalyBattleCard } from './DigibotAnomalyBattleCard'
import { DigimonEvolutionGraphModal } from './DigimonEvolutionGraphModal'
import { DigimonVoxelModal } from './DigimonVoxelModal'
import { DigimonVoxelStage, type VoxelActionTrigger } from './DigimonVoxelStage'
import { hasInteractiveVoxelModel } from './voxel/voxelRegistry'

export interface DigibotRpgScreenProps {
  roomId: string | null | undefined
  state: DigibotSpaceState
  version: number
  tamer: TamerProfile | undefined
  selectedDigimon: CaughtDigimon | undefined
  isInCall: boolean
  cooldowns: DigibotCooldownSnapshot
  playerName: string
  onExecuteCommand: (command: string) => void
  onImageClick?: (image: { url: string; name: string }) => void
}

const EMOTION_TONE: Record<DigimonEmotion, RpgBarTone> = {
  light: 'light',
  fury: 'fury',
  harmony: 'harmony',
  shadow: 'shadow',
}

const SHOP_KIND_LABEL: Record<'egg' | 'catalyst' | 'consumable' | 'food', string> = {
  egg: 'DigiTama',
  catalyst: 'Catalisador',
  consumable: 'Consumível',
  food: 'Comida',
}

function getStressTone(stress: number): RpgBarTone {
  if (stress >= 70) return 'error'
  if (stress >= 40) return 'amber'
  return 'online'
}

export const DigibotRpgScreen: React.FC<DigibotRpgScreenProps> = ({
  state,
  version,
  tamer,
  selectedDigimon,
  isInCall,
  cooldowns,
  playerName,
  onExecuteCommand,
  onImageClick,
}) => {
  const [activeTab, setActiveTab] = useState<'actions' | 'tree' | 'shop' | 'team'>('actions')
  const [pendingCommands, setPendingCommands] = useState<Record<string, boolean>>({})
  const [isEditingNick, setIsEditingNick] = useState(false)
  const [nickInput, setNickInput] = useState('')
  const [confirmDedigivolve, setConfirmDedigivolve] = useState(false)
  const [confirmReleaseSlot, setConfirmReleaseSlot] = useState<number | null>(null)
  const [voxelAction, setVoxelAction] = useState<VoxelActionTrigger | null>(null)
  const [expandedVoxel, setExpandedVoxel] = useState<{
    species: DigimonSpecies
    rareGlow?: boolean
    isSelectedPartner?: boolean
  } | null>(null)
  const [evolutionGraphOpen, setEvolutionGraphOpen] = useState(false)
  const [evolutionGraphInitialTab, setEvolutionGraphInitialTab] = useState<'graph' | 'catalog'>('graph')
  const [evolutionGraphSpeciesId, setEvolutionGraphSpeciesId] = useState<number | undefined>(undefined)

  const openEvolutionGraphModal = (
    tab: 'graph' | 'catalog' = 'graph',
    speciesId?: number
  ) => {
    setEvolutionGraphInitialTab(tab)
    setEvolutionGraphSpeciesId(speciesId)
    setEvolutionGraphOpen(true)
  }

  const pauseBackgroundVoxel = Boolean(expandedVoxel) || evolutionGraphOpen
  const voxelActionSeqRef = useRef(0)
  const lastDirectCareTriggerRef = useRef(0)
  const prevCareSnapshotRef = useRef<{
    lastCareAt: number
    uid?: string
    light: number
    fury: number
    harmony: number
    shadow: number
    trainedSum: number
    bond: number
    stress: number
  } | null>(null)
  const prevTrainSnapshotRef = useRef<{
    uid?: string
    charges: number
    trainedSum: number
  } | null>(null)
  const prevBattleSnapshotRef = useRef<{
    battleId?: string
    turn: number
  } | null>(null)

  const triggerVoxelAction = (type: VoxelActionTrigger['type']) => {
    voxelActionSeqRef.current += 1
    setVoxelAction({ type, id: voxelActionSeqRef.current })
  }

  useEffect(() => {
    setPendingCommands({})
    setConfirmDedigivolve(false)
    setConfirmReleaseSlot(null)
  }, [version])

  useEffect(() => {
    setIsEditingNick(false)
    setNickInput(selectedDigimon?.nickname ?? '')
    setConfirmDedigivolve(false)
  }, [selectedDigimon?.uid, selectedDigimon?.nickname])

  useEffect(() => {
    setVoxelAction(null)
  }, [selectedDigimon?.uid])

  const selectedTrainedSum = selectedDigimon
    ? STAT_KEYS.reduce((sum, key) => sum + (selectedDigimon.trainedStats[key] ?? 0), 0)
    : 0

  useEffect(() => {
    const careAt = tamer?.lastCareAt ?? 0
    const nextSnap = {
      lastCareAt: careAt,
      uid: selectedDigimon?.uid,
      light: selectedDigimon?.emotions.light ?? 0,
      fury: selectedDigimon?.emotions.fury ?? 0,
      harmony: selectedDigimon?.emotions.harmony ?? 0,
      shadow: selectedDigimon?.emotions.shadow ?? 0,
      trainedSum: selectedTrainedSum,
      bond: selectedDigimon?.bond ?? 0,
      stress: selectedDigimon?.stress ?? 0,
    }
    const prev = prevCareSnapshotRef.current
    prevCareSnapshotRef.current = nextSnap

    if (!prev || careAt <= prev.lastCareAt || prev.uid !== nextSnap.uid) return
    if (Date.now() - lastDirectCareTriggerRef.current < 1500) return

    const maxEmotionGain = Math.max(
      nextSnap.light - prev.light,
      nextSnap.fury - prev.fury,
      nextSnap.harmony - prev.harmony,
      nextSnap.shadow - prev.shadow
    )
    const trainedDelta = nextSnap.trainedSum - prev.trainedSum
    const bondDelta = nextSnap.bond - prev.bond
    const stressDelta = nextSnap.stress - prev.stress

    if (maxEmotionGain >= 8 || (trainedDelta >= 1 && stressDelta <= -10)) {
      triggerVoxelAction('eat')
    } else if (bondDelta >= 8) {
      triggerVoxelAction('happy')
    } else if (stressDelta <= -18) {
      triggerVoxelAction('rest')
    }
  }, [
    tamer?.lastCareAt,
    selectedDigimon?.uid,
    selectedDigimon?.emotions.light,
    selectedDigimon?.emotions.fury,
    selectedDigimon?.emotions.harmony,
    selectedDigimon?.emotions.shadow,
    selectedTrainedSum,
    selectedDigimon?.bond,
    selectedDigimon?.stress,
  ])

  useEffect(() => {
    const nextTrainSnap = selectedDigimon
      ? {
          uid: selectedDigimon.uid,
          charges: selectedDigimon.trainingCharges,
          trainedSum: selectedTrainedSum,
        }
      : null
    const prev = prevTrainSnapshotRef.current
    prevTrainSnapshotRef.current = nextTrainSnap

    if (!prev || !nextTrainSnap || prev.uid !== nextTrainSnap.uid) return
    if (Date.now() - lastDirectCareTriggerRef.current < 1500) return

    if (nextTrainSnap.charges < prev.charges && nextTrainSnap.trainedSum > prev.trainedSum) {
      triggerVoxelAction('train')
    }
  }, [selectedDigimon?.uid, selectedDigimon?.trainingCharges, selectedTrainedSum])

  useEffect(() => {
    const battle = tamer?.activeBattle
    const nextBattleSnap = battle
      ? { battleId: battle.spawnId, turn: battle.turn }
      : null
    const prev = prevBattleSnapshotRef.current
    prevBattleSnapshotRef.current = nextBattleSnap

    if (!battle || !prev || prev.battleId !== battle.spawnId || battle.turn <= prev.turn) return
    if (Date.now() - lastDirectCareTriggerRef.current < 1500) return

    const recentLogs = battle.log.slice(-2).join(' ').toLowerCase()
    if (recentLogs.includes('defendeu') || recentLogs.includes('postura defensiva')) {
      triggerVoxelAction('defend')
    } else if (recentLogs.includes('especial')) {
      triggerVoxelAction('special')
    } else {
      triggerVoxelAction('attack')
    }
  }, [tamer?.activeBattle?.spawnId, tamer?.activeBattle?.turn, tamer?.activeBattle?.log])

  const runCommand = (command: string, pendingKey?: string) => {
    const trimmed = command.trim().toLowerCase()
    if (
      trimmed.startsWith('/care alimentar') ||
      trimmed.startsWith('/care feed') ||
      trimmed.startsWith('/care comer')
    ) {
      lastDirectCareTriggerRef.current = Date.now()
      triggerVoxelAction('eat')
    } else if (trimmed.startsWith('/care carinho') || trimmed.startsWith('/care pet')) {
      lastDirectCareTriggerRef.current = Date.now()
      triggerVoxelAction('happy')
    } else if (trimmed.startsWith('/care descansar') || trimmed.startsWith('/care rest')) {
      lastDirectCareTriggerRef.current = Date.now()
      triggerVoxelAction('rest')
    } else if (trimmed.startsWith('/train')) {
      lastDirectCareTriggerRef.current = Date.now()
      triggerVoxelAction('train')
    } else if (
      trimmed === '/battle attack' ||
      trimmed === '/battle a' ||
      trimmed === '/battle atacar'
    ) {
      lastDirectCareTriggerRef.current = Date.now()
      triggerVoxelAction('attack')
    } else if (
      trimmed === '/battle defend' ||
      trimmed === '/battle d' ||
      trimmed === '/battle defender'
    ) {
      lastDirectCareTriggerRef.current = Date.now()
      triggerVoxelAction('defend')
    } else if (
      trimmed === '/battle special' ||
      trimmed === '/battle s' ||
      trimmed === '/battle especial'
    ) {
      lastDirectCareTriggerRef.current = Date.now()
      triggerVoxelAction('special')
    }

    if (pendingKey) {
      setPendingCommands((prev) => ({ ...prev, [pendingKey]: true }))
      setTimeout(() => {
        setPendingCommands((prev) => {
          if (!prev[pendingKey]) return prev
          const next = { ...prev }
          delete next[pendingKey]
          return next
        })
      }, 1500)
    }
    onExecuteCommand(command)
  }

  const selectedSpecies = selectedDigimon ? getDigimonSpeciesById(selectedDigimon.speciesId) : undefined
  const activeSpawnSpecies = state.activeSpawn ? getDigimonSpeciesById(state.activeSpawn.speciesId) : undefined

  const pendingEvent = tamer?.pendingEvent
  const pendingEventDef = pendingEvent ? getMicroEventById(pendingEvent.eventId) : undefined
  const pendingEventPartner = pendingEvent
    ? tamer?.digimons.find((d) => d.uid === pendingEvent.digimonUid)
    : undefined
  const pendingEventPartnerSpecies = pendingEventPartner
    ? getDigimonSpeciesById(pendingEventPartner.speciesId)
    : undefined

  const evaluatedRoutes = useMemo(() => {
    if (!selectedDigimon || !selectedSpecies) return []
    return evaluateEvolutionRoutes(selectedDigimon, selectedSpecies)
  }, [selectedDigimon, selectedSpecies, version])

  const topRoute = useMemo(() => {
    if (!evaluatedRoutes.length) return undefined
    return evaluatedRoutes.find((r) => r.eligible) ?? evaluatedRoutes[0]
  }, [evaluatedRoutes])

  const priorSpeciesIds = useMemo(() => {
    if (!selectedSpecies) return []
    return getPriorSpeciesIds(selectedSpecies.id)
  }, [selectedSpecies])

  const ownedInventoryEntries = useMemo(() => {
    if (!tamer) return []
    return Object.entries(tamer.inventory)
      .filter(([, qty]) => qty > 0)
      .map(([id, qty]) => ({ id, qty, item: getShopItemById(id) }))
  }, [tamer, version])

  const availableEggId = useMemo(() => {
    if (!tamer) return null
    if ((tamer.inventory['digitama_rookie'] ?? 0) > 0) return 'digitama_rookie'
    if ((tamer.inventory['digitama_classic'] ?? 0) > 0) return 'digitama_classic'
    return null
  }, [tamer, version])

  const ownedFoodItems = useMemo(
    () => DIGIBOT_FOOD_ITEMS.filter((item) => (tamer?.inventory[item.id] ?? 0) > 0),
    [tamer, version]
  )

  const isSelectedLocked = Boolean(selectedDigimon && !cooldowns.recovery.ready)
  const prevSelectedLockedRef = useRef(isSelectedLocked)

  useEffect(() => {
    if (prevSelectedLockedRef.current && !isSelectedLocked) {
      setVoxelAction((prev) => (prev?.type === 'rest' ? null : prev))
    }
    prevSelectedLockedRef.current = isSelectedLocked
  }, [isSelectedLocked])
  const recoveryLabel = selectedDigimon?.recoveryReason === 'defeat' ? 'Em recuperação' : 'Descansando'
  const isSelectedInActiveBattle = Boolean(
    selectedDigimon && tamer?.activeBattle?.party.some((m) => m.uid === selectedDigimon.uid)
  )
  const isPendingPartnerLocked = Boolean(
    pendingEventPartner &&
      (pendingEventPartner.uid === selectedDigimon?.uid
        ? isSelectedLocked
        : (pendingEventPartner.restingUntil ?? 0) > Date.now())
  )

  const battleBlockReason = !cooldowns.battle.ready
    ? `Aguarde ${formatCooldownLabel(cooldowns.battle.remainingMs)} após recuar para batalhar novamente.`
    : isSelectedLocked && selectedSpecies
    ? `${selectedSpecies.name} está ${recoveryLabel.toLowerCase()} (${formatCooldownLabel(cooldowns.recovery.remainingMs)}).`
    : selectedDigimon && selectedDigimon.stress >= 80 && selectedSpecies
    ? `${selectedSpecies.name} está com Estresse alto (${selectedDigimon.stress}/100). Reduza abaixo de 80 antes de batalhar.`
    : null

  const roomRanking = useMemo(() => {
    return Object.values(state.tamers)
      .sort((a, b) => b.digidexIds.length - a.digidexIds.length || b.digimons.length - a.digimons.length)
      .slice(0, 8)
  }, [state.tamers, version])

  const handleSaveNickname = (e: React.FormEvent) => {
    e.preventDefault()
    const val = nickInput.trim()
    if (!val) return
    runCommand(`/nickname ${val}`, 'nickname')
    setIsEditingNick(false)
  }

  const digidexCount = tamer?.digidexIds.length ?? 0
  const bitsCount = tamer?.bits ?? 0
  const callMinutes = tamer?.callMinutesTotal ?? 0

  return (
    <div
      data-testid="digibot-rpg-screen"
      className="flex flex-col gap-3 p-3 bg-lira-ground/60 text-lira-ink font-mono select-none"
    >
      {/* Top Digivice HUD Strip */}
      <div className="rounded-xl border border-dashed border-lira-rule bg-lira-sidebar/90 p-2.5 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-lira-amber/15 border border-lira-amber/50 flex items-center justify-center text-lira-amber shrink-0">
            <Cpu className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="font-display font-bold text-xs tracking-wider text-lira-amber">
                DIGIVICE RPG
              </span>
              <span className="text-[10px] text-lira-muted truncate">• {playerName}</span>
            </div>
            <div className="flex items-center gap-1.5 text-[10px] mt-0.5">
              <span
                className={`w-2 h-2 rounded-full shrink-0 ${
                  isInCall ? 'bg-lira-online animate-pulse' : 'bg-lira-muted/50'
                }`}
              />
              <span className={isInCall ? 'text-lira-online font-semibold' : 'text-lira-muted'}>
                {isInCall ? 'Em chamada • +10 XP / +1 Bit/min' : 'Entre em chamada p/ XP'}
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center flex-wrap gap-1.5">
          <div className="px-2 py-1 rounded-md bg-lira-surface border border-lira-quiet flex items-center gap-1 text-[11px] font-bold text-lira-amber">
            <Coins className="w-3.5 h-3.5 shrink-0" />
            <span>{bitsCount} Bits</span>
          </div>
          <div className="px-2 py-1 rounded-md bg-lira-surface border border-lira-quiet flex items-center gap-1 text-[11px] font-semibold text-lira-ink">
            <BookOpen className="w-3.5 h-3.5 text-lira-accent shrink-0" />
            <span>
              {digidexCount}/{DIGIMON_SPECIES.length}
            </span>
          </div>
          <div className="px-2 py-1 rounded-md bg-lira-surface border border-lira-quiet flex items-center gap-1 text-[11px] font-semibold text-lira-muted">
            <PhoneCall className="w-3 h-3 shrink-0" />
            <span>{callMinutes}m</span>
          </div>
          <button
            type="button"
            data-testid="digibot-evolution-graph-button"
            onClick={() => openEvolutionGraphModal('graph', selectedSpecies?.id)}
            title="Ver todos os Digimons disponíveis e seus grafos de evolução"
            className="px-2 py-1 rounded-md bg-lira-accent/15 border border-lira-accent/50 text-[11px] font-bold text-lira-accent hover:bg-lira-accent hover:text-lira-ground flex items-center gap-1 transition-colors"
          >
            <Network className="w-3.5 h-3.5 shrink-0" />
            <span>Digimons &amp; Grafos</span>
          </button>
          <button
            type="button"
            onClick={() => runCommand('/ranking', 'hud-ranking')}
            title="Publicar Ranking da Sala"
            className="p-1.5 rounded-md bg-lira-surface border border-lira-rule text-lira-muted hover:text-lira-amber hover:border-lira-amber transition-colors"
          >
            <Award className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => runCommand('/digihelp', 'hud-digihelp')}
            title="Publicar Guia & Regras no chat"
            className="p-1.5 rounded-md bg-lira-surface border border-lira-rule text-lira-muted hover:text-lira-accent hover:border-lira-accent transition-colors"
          >
            <HelpCircle className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Active Digital Anomaly Banner */}
      {state.activeSpawn && activeSpawnSpecies && (
        <DigibotAnomalyBattleCard
          spawn={state.activeSpawn}
          species={activeSpawnSpecies}
          battle={
            tamer?.activeBattle && tamer.activeBattle.spawnId === state.activeSpawn.spawnId
              ? tamer.activeBattle
              : undefined
          }
          hasTeam={Boolean(tamer && tamer.digimons.length > 0)}
          battleCooldown={cooldowns.battle}
          battleBlockReason={battleBlockReason}
          pendingCommands={pendingCommands}
          allyVoxelAction={voxelAction}
          pauseVoxel={pauseBackgroundVoxel}
          onExpandVoxel={(sp, rare) => setExpandedVoxel({ species: sp, rareGlow: rare })}
          onRunCommand={runCommand}
          onImageClick={onImageClick}
        />
      )}

      {/* Pending Micro-Event Dialogue Box */}
      {pendingEvent && pendingEventDef && (
        <div
          data-testid="digibot-event-banner"
          className="rounded-xl border border-lira-accent/60 bg-lira-accent/10 p-2.5 space-y-2"
        >
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="text-[11px] font-display font-bold text-lira-accent uppercase tracking-wide flex items-center gap-1">
                <Sparkles className="w-3.5 h-3.5" />
                Micro-Evento: {pendingEventDef.title}
              </div>
              <p className="text-[11px] text-lira-ink/90 mt-1 leading-relaxed">
                {pendingEventDef.prompt}
              </p>
              {pendingEventPartnerSpecies && (
                <div className="text-[10px] text-lira-muted mt-0.5">
                  Parceiro: <strong className="text-lira-ink">{pendingEventPartnerSpecies.name}</strong>
                </div>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5">
            {pendingEventDef.choices.map((choice, idx) => (
              <button
                key={`${pendingEvent.instanceId}-${idx}`}
                type="button"
                disabled={isPendingPartnerLocked || Boolean(pendingCommands['event-choice'])}
                onClick={() =>
                  runCommand(`/event ${pendingEvent.instanceId} ${idx + 1}`, 'event-choice')
                }
                className="px-2.5 py-1.5 rounded-lg border border-lira-rule bg-lira-surface hover:border-lira-accent hover:text-lira-accent text-left text-[11px] font-semibold transition-colors disabled:opacity-50"
              >
                <span className="text-lira-accent font-bold mr-1">{idx + 1}.</span>
                {choice.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Starter Selection Screen vs Active Partner RPG HUD */}
      {!tamer || tamer.digimons.length === 0 || !selectedDigimon || !selectedSpecies ? (
        <div className="rounded-xl border border-dashed border-lira-rule bg-lira-panel/90 p-3 space-y-3">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h3 className="font-display font-bold text-sm text-lira-accent">
                Escolha seu Parceiro Inicial
              </h3>
              <p className="text-[11px] text-lira-muted mt-0.5">
                Selecione um Digimon inicial para começar sua jornada (+100 Bits iniciais).
              </p>
            </div>
            {!state.activeSpawn && (
              <RpgCooldownButton
                label="Anomalia"
                icon={<Radar className="w-3.5 h-3.5 text-lira-amber" />}
                cooldown={cooldowns.anomaly}
                pending={Boolean(pendingCommands['anomaly'])}
                onClick={() => runCommand('/anomaly', 'anomaly')}
              />
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {STARTER_DIGIMON_IDS.map((starterId) => {
              const sp = getDigimonSpeciesById(starterId)!
              const [hp, atk, def, , , spe] = sp.baseStats
              const evoTarget = sp.evolvesTo ? getDigimonSpeciesById(sp.evolvesTo.id) : undefined
              return (
                <div
                  key={sp.id}
                  className="rounded-lg border border-lira-quiet bg-lira-surface/70 p-2.5 flex flex-col gap-2"
                >
                  <div className="flex items-center gap-2.5">
                    {hasInteractiveVoxelModel(sp) ? (
                      <DigimonVoxelStage
                        species={sp}
                        size="md"
                        interactive={false}
                        paused={pauseBackgroundVoxel}
                        onClick={() => setExpandedVoxel({ species: sp })}
                      />
                    ) : (
                      <DigimonSprite
                        species={sp}
                        size="md"
                        onClick={
                          onImageClick
                            ? () => onImageClick({ url: getDigimonArtworkUrl(sp), name: sp.name })
                            : undefined
                        }
                      />
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="font-display font-bold text-sm text-lira-ink">{sp.name}</div>
                      <div className="text-[10px] text-lira-muted">
                        {sp.stage} • {sp.attribute}
                      </div>
                      {evoTarget && (
                        <div className="text-[10px] text-lira-accent truncate">
                          → {evoTarget.name} (Lv.{sp.evolvesTo?.level})
                        </div>
                      )}
                    </div>
                  </div>
                  <div className="text-[10px] text-lira-muted bg-lira-ground/70 rounded px-2 py-1">
                    HP {hp} • ATK {atk} • DEF {def} • SPE {spe}
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => runCommand(`/preview ${sp.name.toLowerCase()}`, `preview-${sp.id}`)}
                      className="px-2.5 py-1 rounded-md border border-lira-rule bg-lira-ground text-[11px] font-semibold text-lira-ink hover:border-lira-accent transition-colors"
                    >
                      Prévia
                    </button>
                    <button
                      type="button"
                      disabled={Boolean(pendingCommands['pick'])}
                      onClick={() => runCommand(`/pick ${sp.name.toLowerCase()}`, 'pick')}
                      className="flex-1 px-2.5 py-1 rounded-md bg-lira-accent text-lira-ground text-[11px] font-bold hover:bg-lira-ink disabled:opacity-50 transition-colors"
                    >
                      Escolher {sp.name}
                    </button>
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      ) : (
        <>
          {/* Hero Partner Card */}
          <div className="rounded-xl border border-lira-rule bg-lira-panel/95 p-3 space-y-3">
            <div className="flex flex-col sm:flex-row gap-3">
              {/* Left Pedestal */}
              <div className="flex sm:flex-col items-center gap-2.5 sm:w-32 shrink-0">
                {hasInteractiveVoxelModel(selectedSpecies) ? (
                  <DigimonVoxelStage
                    species={selectedSpecies}
                    action={voxelAction}
                    resting={isSelectedLocked}
                    size="lg"
                    rareGlow={selectedDigimon.rareData}
                    interactive={false}
                    paused={pauseBackgroundVoxel}
                    onClick={() =>
                      setExpandedVoxel({
                        species: selectedSpecies,
                        rareGlow: selectedDigimon.rareData,
                        isSelectedPartner: true,
                      })
                    }
                  />
                ) : (
                  <DigimonSprite
                    species={selectedSpecies}
                    size="lg"
                    rareGlow={selectedDigimon.rareData}
                    onClick={
                      onImageClick
                        ? () =>
                            onImageClick({
                              url: getDigimonArtworkUrl(selectedSpecies),
                              name: selectedSpecies.name,
                            })
                        : undefined
                    }
                  />
                )}
                <div className="flex flex-wrap sm:justify-center gap-1 text-[9px] font-bold">
                  <span className="px-1.5 py-0.5 rounded bg-lira-surface border border-lira-quiet text-lira-ink">
                    {selectedSpecies.stage}
                  </span>
                  <span className="px-1.5 py-0.5 rounded bg-lira-surface border border-lira-quiet text-lira-muted">
                    {selectedSpecies.attribute}
                  </span>
                  <span className="px-1.5 py-0.5 rounded bg-lira-accent/15 border border-lira-accent/40 text-lira-accent">
                    IV {selectedDigimon.ivPercent}%
                  </span>
                  <span className="px-1.5 py-0.5 rounded bg-lira-surface border border-lira-quiet text-lira-amber">
                    ABI {selectedDigimon.abi}
                  </span>
                </div>
              </div>

              {/* Right Gauges & Identity */}
              <div className="flex-1 min-w-0 space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {selectedDigimon.rareData && (
                        <span className="px-1 py-0.5 rounded bg-lira-amber/20 border border-lira-amber/40 text-[9px] font-bold text-lira-amber">
                          RARO
                        </span>
                      )}
                      <h3 className="font-display font-bold text-base text-lira-ink leading-tight truncate">
                        {selectedSpecies.name}
                      </h3>
                      {selectedDigimon.nickname && (
                        <span className="text-xs text-lira-amber font-semibold truncate">
                          &ldquo;{selectedDigimon.nickname}&rdquo;
                        </span>
                      )}
                      <button
                        type="button"
                        disabled={isSelectedLocked}
                        onClick={() => setIsEditingNick((prev) => !prev)}
                        title="Editar apelido"
                        className="p-1 rounded text-lira-muted hover:text-lira-accent hover:bg-lira-surface disabled:opacity-40 transition-colors"
                      >
                        <Pencil className="w-3 h-3" />
                      </button>
                      {isSelectedLocked && (
                        <span className="px-1.5 py-0.5 rounded bg-lira-error/15 border border-lira-error/40 text-[9px] font-bold text-lira-error">
                          {recoveryLabel} • {formatCooldownLabel(cooldowns.recovery.remainingMs)}
                        </span>
                      )}
                    </div>
                    <div className="text-[10px] text-lira-muted mt-0.5">
                      {topRoute
                        ? `Tendência: ${topRoute.targetSpecies.name} (Lv.${topRoute.route.minLevel})`
                        : 'Estágio máximo da teia'}
                      {' • '}
                      Dominante: <strong className="text-lira-ink">{EMOTION_META[getDominantEmotion(selectedDigimon.emotions)].label}</strong>
                    </div>
                  </div>
                  <div className="px-2 py-0.5 rounded-md bg-lira-accent text-lira-ground text-xs font-bold shrink-0 tabular-nums">
                    Lv. {selectedDigimon.level}
                  </div>
                </div>

                {isEditingNick && (
                  <form onSubmit={handleSaveNickname} className="flex items-center gap-1.5">
                    <input
                      type="text"
                      maxLength={24}
                      value={nickInput}
                      onChange={(e) => setNickInput(e.target.value)}
                      placeholder="Novo apelido..."
                      className="flex-1 px-2 py-1 rounded bg-lira-ground border border-lira-rule text-[11px] text-lira-ink focus:outline-none focus:border-lira-accent"
                    />
                    <button
                      type="submit"
                      disabled={!nickInput.trim()}
                      className="px-2 py-1 rounded bg-lira-accent text-lira-ground text-[10px] font-bold disabled:opacity-40"
                    >
                      Salvar
                    </button>
                    {selectedDigimon.nickname && (
                      <button
                        type="button"
                        onClick={() => {
                          runCommand('/nickname reset', 'nickname')
                          setIsEditingNick(false)
                        }}
                        className="px-2 py-1 rounded bg-lira-surface border border-lira-rule text-[10px] text-lira-muted hover:text-lira-ink"
                      >
                        Reset
                      </button>
                    )}
                  </form>
                )}

                {selectedDigimon.equippedCatalyst && (() => {
                  const catItem = getShopItemById(selectedDigimon.equippedCatalyst)
                  return (
                    <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-lira-surface border border-lira-amber/40 text-[10px]">
                      <Sparkles className="w-3 h-3 text-lira-amber shrink-0" />
                      <span className="text-lira-ink font-semibold">
                        Catalisador: {catItem?.name ?? selectedDigimon.equippedCatalyst}
                      </span>
                      <button
                        type="button"
                        disabled={isSelectedLocked}
                        onClick={() => runCommand('/catalyst remover', 'catalyst-remove')}
                        className="text-lira-muted hover:text-lira-error font-bold ml-1 disabled:opacity-40"
                        title="Remover catalisador"
                      >
                        Remover
                      </button>
                    </div>
                  )
                })()}

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <RpgProgressBar
                    label="XP"
                    value={selectedDigimon.xp}
                    max={selectedDigimon.maxXp}
                    tone="accent"
                  />
                  <RpgProgressBar
                    label="Vínculo"
                    value={selectedDigimon.bond}
                    max={100}
                    tone="online"
                  />
                  <RpgProgressBar
                    label={`Estresse (${selectedDigimon.careMistakes} erros)`}
                    value={selectedDigimon.stress}
                    max={100}
                    valueLabel={`${selectedDigimon.stress}/100`}
                    tone={getStressTone(selectedDigimon.stress)}
                  />
                </div>

                {/* Emotions */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 pt-0.5">
                  {(['light', 'fury', 'harmony', 'shadow'] as const).map((emoKey) => (
                    <RpgProgressBar
                      key={emoKey}
                      compact
                      label={EMOTION_META[emoKey].label}
                      value={selectedDigimon.emotions[emoKey]}
                      max={100}
                      valueLabel={String(selectedDigimon.emotions[emoKey])}
                      tone={EMOTION_TONE[emoKey]}
                    />
                  ))}
                </div>

                {/* Stats + IVs */}
                <div className="grid grid-cols-3 sm:grid-cols-6 gap-1">
                  {STAT_KEYS.map((statKey) => {
                    const baseIv = selectedDigimon.ivs[statKey]
                    const bonus = selectedDigimon.trainedStats[statKey]
                    const cap = getStatTrainingCap(selectedDigimon, statKey)
                    return (
                      <div
                        key={statKey}
                        title={`IV ${baseIv} • Treino ${bonus}/${cap}`}
                        className="rounded border border-lira-quiet bg-lira-ground/80 px-1.5 py-1 text-center"
                      >
                        <div className="text-[9px] text-lira-muted font-bold">{STAT_LABELS[statKey]}</div>
                        <div className="text-[11px] font-bold text-lira-ink tabular-nums">
                          {baseIv}
                          {bonus > 0 && <span className="text-lira-online text-[9px]">+{bonus}</span>}
                        </div>
                      </div>
                    )
                  })}
                </div>
              </div>
            </div>

            {/* 5-Slot Party Bar */}
            <div className="pt-2 border-t border-dashed border-lira-quiet space-y-1.5">
              <div className="flex items-center justify-between text-[10px] text-lira-muted">
                <span className="font-bold uppercase tracking-wider">
                  Digivice ({tamer.digimons.length}/{MAX_TAMER_DIGIMONS})
                </span>
                {availableEggId && tamer.digimons.length < MAX_TAMER_DIGIMONS && (
                  <span className="text-lira-online font-semibold">DigiTama pronto para chocar!</span>
                )}
              </div>
              <div className="grid grid-cols-5 gap-1.5">
                {Array.from({ length: MAX_TAMER_DIGIMONS }, (_, idx) => {
                  const partner = tamer.digimons[idx]
                  if (!partner) {
                    const canHatchInSlot = Boolean(availableEggId && idx === tamer.digimons.length)
                    return canHatchInSlot ? (
                      <button
                        key={`slot-empty-${idx}`}
                        type="button"
                        onClick={() => runCommand(`/hatch ${availableEggId}`, 'hatch')}
                        className="rounded-lg border border-dashed border-lira-online/70 bg-lira-online/10 px-1.5 py-1.5 flex flex-col items-center justify-center gap-0.5 text-lira-online hover:bg-lira-online/20 transition-colors"
                        title="Chocar DigiTama da mochila"
                      >
                        <Egg className="w-4 h-4" />
                        <span className="text-[9px] font-bold">Chocar</span>
                      </button>
                    ) : (
                      <div
                        key={`slot-empty-${idx}`}
                        className="rounded-lg border border-dashed border-lira-quiet bg-lira-ground/40 px-1.5 py-2 flex items-center justify-center text-[9px] text-lira-muted/60"
                      >
                        Vazio
                      </div>
                    )
                  }

                  const partnerSpecies = getDigimonSpeciesById(partner.speciesId)
                  const isActive = partner.uid === selectedDigimon.uid
                  return (
                    <button
                      key={partner.uid}
                      type="button"
                      disabled={isActive}
                      onClick={() => runCommand(`/select ${idx + 1}`, `select-${idx + 1}`)}
                      className={`rounded-lg border p-1 flex flex-col items-center gap-0.5 transition-colors text-center ${
                        isActive
                          ? 'border-lira-accent bg-lira-accent/15 text-lira-ink cursor-default'
                          : 'border-lira-quiet bg-lira-surface/60 hover:border-lira-accent text-lira-ink'
                      }`}
                      title={
                        isActive
                          ? `${partnerSpecies?.name ?? 'Parceiro'} (Ativo)`
                          : `Selecionar #${idx + 1} ${partnerSpecies?.name ?? 'Parceiro'}`
                      }
                    >
                      {partnerSpecies && <DigimonSprite species={partnerSpecies} size="sm" rareGlow={partner.rareData} />}
                      <span className="text-[9px] font-bold truncate w-full leading-tight">
                        {partner.nickname || partnerSpecies?.name || `#${idx + 1}`}
                      </span>
                      <span className="text-[8px] text-lira-muted leading-none">
                        Lv.{partner.level}
                      </span>
                    </button>
                  )
                })}
              </div>
            </div>
          </div>

          {/* RPG Command Deck (Radix Tabs) */}
          <Tabs
            value={activeTab}
            onValueChange={(val) => setActiveTab(val as typeof activeTab)}
            className="w-full"
          >
            <TabsList className="w-full grid grid-cols-4">
              <TabsTrigger value="actions" className="text-[11px] px-2 py-1">
                <Swords className="w-3.5 h-3.5 shrink-0" />
                <span>Ações</span>
              </TabsTrigger>
              <TabsTrigger value="tree" className="text-[11px] px-2 py-1">
                <GitBranch className="w-3.5 h-3.5 shrink-0" />
                <span>Teia</span>
              </TabsTrigger>
              <TabsTrigger value="shop" className="text-[11px] px-2 py-1">
                <ShoppingBag className="w-3.5 h-3.5 shrink-0" />
                <span>Loja</span>
              </TabsTrigger>
              <TabsTrigger value="team" className="text-[11px] px-2 py-1">
                <Users className="w-3.5 h-3.5 shrink-0" />
                <span>Equipe</span>
              </TabsTrigger>
            </TabsList>

            {/* Tab 1: Actions */}
            <TabsContent value="actions" className="space-y-3">
              {/* Care */}
              <div className="rounded-xl border border-lira-quiet bg-lira-panel/80 p-2.5 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-display font-bold text-lira-online uppercase tracking-wider">
                    Cuidar (/care)
                  </span>
                  <span className="text-[10px] text-lira-muted">Cooldown compartilhado: 5:00</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5">
                  <RpgCooldownButton
                    label="Alimentar"
                    sublabel={
                      ownedFoodItems.length === 0
                        ? 'Compre comida na Loja (30 Bits)'
                        : '-15 Estresse • +5 Vínculo • +10 Emo • +1 Stat'
                    }
                    icon={<Utensils className="w-3.5 h-3.5 text-lira-online" />}
                    cooldown={cooldowns.care}
                    disabled={isSelectedLocked || ownedFoodItems.length === 0}
                    pending={Boolean(pendingCommands['care'])}
                    onClick={() =>
                      runCommand(
                        ownedFoodItems.length === 1
                          ? `/care alimentar ${ownedFoodItems[0].id}`
                          : '/care alimentar',
                        'care'
                      )
                    }
                  />
                  <RpgCooldownButton
                    label="Descansar"
                    sublabel="-20 Estresse • Trava 5m • +4 Vínculo"
                    icon={<Moon className="w-3.5 h-3.5 text-lira-accent" />}
                    variant="primary"
                    cooldown={cooldowns.care}
                    disabled={isSelectedLocked || isSelectedInActiveBattle}
                    pending={Boolean(pendingCommands['care'])}
                    onClick={() => runCommand('/care descansar', 'care')}
                  />
                  <RpgCooldownButton
                    label="Carinho"
                    sublabel="-10 Estresse • +10 Vínculo • +8 Luz"
                    icon={<Heart className="w-3.5 h-3.5 text-rose-400" />}
                    cooldown={cooldowns.care}
                    disabled={isSelectedLocked}
                    pending={Boolean(pendingCommands['care'])}
                    onClick={() => runCommand('/care carinho', 'care')}
                  />
                </div>
                {ownedFoodItems.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {ownedFoodItems.map((food) => {
                      const effect = food.foodEffect!
                      const qty = tamer.inventory[food.id] ?? 0
                      return (
                        <button
                          key={food.id}
                          type="button"
                          disabled={
                            isSelectedLocked || !cooldowns.care.ready || Boolean(pendingCommands['care'])
                          }
                          onClick={() => runCommand(`/care alimentar ${food.id}`, 'care')}
                          className="px-2 py-1 rounded-md border border-lira-quiet bg-lira-surface/80 hover:border-lira-online text-[10px] font-semibold text-lira-ink disabled:opacity-40 transition-colors"
                        >
                          {food.name} (x{qty}) • +{effect.emotionGain} {EMOTION_META[effect.emotion].label} • +
                          {effect.statGain} {STAT_LABELS[effect.stat]}
                        </button>
                      )
                    })}
                  </div>
                )}
              </div>

              {/* Train */}
              <div className="rounded-xl border border-lira-quiet bg-lira-panel/80 p-2.5 space-y-2">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span className="text-[11px] font-display font-bold text-lira-amber uppercase tracking-wider flex items-center gap-1">
                    <Dumbbell className="w-3.5 h-3.5" />
                    Treinar Atributos (/train)
                  </span>
                  <div className="flex items-center gap-2 text-[10px] text-lira-muted">
                    <span className="px-1.5 py-0.5 rounded bg-lira-amber/15 border border-lira-amber/40 text-lira-amber font-bold">
                      Cargas: {selectedDigimon.trainingCharges}
                    </span>
                    <span>0 XP • +8 Fúria • +30 Estresse</span>
                  </div>
                </div>
                {isSelectedLocked ? (
                  <div className="px-2 py-1.5 rounded-lg bg-lira-error/15 border border-lira-error/40 text-[10px] text-lira-error flex items-center gap-1.5 font-semibold">
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      {selectedSpecies.name} está {recoveryLabel.toLowerCase()} por mais{' '}
                      {formatCooldownLabel(cooldowns.recovery.remainingMs)} — treino travado.
                    </span>
                  </div>
                ) : selectedDigimon.stress >= 100 ? (
                  <div className="px-2 py-1.5 rounded-lg bg-lira-error/15 border border-lira-error/40 text-[10px] text-lira-error flex items-center gap-1.5 font-semibold">
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      Estresse máximo (100/100)! Reduza o estresse com /care antes de treinar novamente.
                    </span>
                  </div>
                ) : (
                  selectedDigimon.stress >= 70 && (
                    <div className="px-2 py-1.5 rounded-lg bg-lira-error/15 border border-lira-error/40 text-[10px] text-lira-error flex items-center gap-1.5 font-semibold">
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                      <span>
                        Estresse alto ({selectedDigimon.stress}/100)! Treinar agora causará Sobrecarga (+1 Erro de Cuidado &amp; +14 Sombra).
                      </span>
                    </div>
                  )
                )}
                <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
                  {STAT_KEYS.map((statKey) => {
                    const cap = getStatTrainingCap(selectedDigimon, statKey)
                    const cur = selectedDigimon.trainedStats[statKey] ?? 0
                    const atCap = cur >= cap
                    return (
                      <RpgCooldownButton
                        key={statKey}
                        label={STAT_LABELS[statKey]}
                        sublabel={atCap ? `Teto ${cur}/${cap}` : `${cur}/${cap} (+${Math.min(3, cap - cur)})`}
                        variant={selectedDigimon.stress >= 70 ? 'danger' : 'secondary'}
                        disabled={
                          isSelectedLocked ||
                          selectedDigimon.trainingCharges <= 0 ||
                          selectedDigimon.stress >= 100 ||
                          atCap
                        }
                        pending={Boolean(pendingCommands[`train-${statKey}`])}
                        onClick={() => runCommand(`/train ${statKey}`, `train-${statKey}`)}
                      />
                    )
                  })}
                </div>
              </div>

              {/* Digital World */}
              <div className="rounded-xl border border-lira-quiet bg-lira-panel/80 p-2.5 space-y-2">
                <div className="text-[11px] font-display font-bold text-lira-accent uppercase tracking-wider">
                  Mundo Digital
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                  <RpgCooldownButton
                    label={state.activeSpawn ? 'Anomalia ativa' : 'Detectar Anomalia'}
                    sublabel="Batalhe com seu time p/ Bits, XP e drops"
                    icon={<Radar className="w-3.5 h-3.5 text-lira-amber" />}
                    cooldown={cooldowns.anomaly}
                    disabled={Boolean(state.activeSpawn)}
                    pending={Boolean(pendingCommands['anomaly'])}
                    onClick={() => runCommand('/anomaly', 'anomaly')}
                  />
                  <RpgCooldownButton
                    label={pendingEvent ? 'Evento pendente' : 'Micro-Evento'}
                    sublabel="Molda emoções e vínculo"
                    icon={<Zap className="w-3.5 h-3.5 text-lira-accent" />}
                    cooldown={cooldowns.event}
                    disabled={Boolean(pendingEvent) || isSelectedLocked}
                    pending={Boolean(pendingCommands['event'])}
                    onClick={() => runCommand('/event', 'event')}
                  />
                  <RpgCooldownButton
                    label="Info no Chat"
                    sublabel="Publicar ficha completa (/info)"
                    icon={<Info className="w-3.5 h-3.5 text-lira-muted" />}
                    pending={Boolean(pendingCommands['info'])}
                    onClick={() => runCommand('/info', 'info')}
                  />
                  {confirmDedigivolve ? (
                    <div className="flex items-center gap-1.5 rounded-lg border border-lira-error/50 bg-lira-error/10 px-2 py-1.5">
                      <button
                        type="button"
                        disabled={isSelectedLocked}
                        onClick={() => {
                          setConfirmDedigivolve(false)
                          runCommand('/dedigivolve', 'dedigivolve')
                        }}
                        className="flex-1 px-2 py-1 rounded bg-lira-error text-lira-ground text-[10px] font-bold disabled:opacity-40"
                      >
                        Confirmar regressão
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDedigivolve(false)}
                        className="px-2 py-1 rounded bg-lira-surface border border-lira-rule text-[10px] text-lira-muted"
                      >
                        Cancelar
                      </button>
                    </div>
                  ) : (
                    <RpgCooldownButton
                      label="De-Digievoluir (+5 ABI)"
                      sublabel={
                        priorSpeciesIds.length > 0
                          ? 'Regredir 1 estágio p/ novo ramo'
                          : 'Sem estágio anterior'
                      }
                      icon={<RotateCcw className="w-3.5 h-3.5 text-lira-accent" />}
                      disabled={priorSpeciesIds.length === 0 || isSelectedLocked}
                      onClick={() => setConfirmDedigivolve(true)}
                    />
                  )}
                </div>
              </div>
            </TabsContent>

            {/* Tab 2: Evolution Web */}
            <TabsContent value="tree" className="space-y-2.5">
              <div className="rounded-xl border border-lira-quiet bg-lira-panel/80 p-2.5 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="text-[11px] font-display font-bold text-lira-accent uppercase tracking-wider">
                      Teia Evolutiva — {selectedSpecies.name}
                    </div>
                    {priorSpeciesIds.length > 0 && (
                      <div className="text-[10px] text-lira-muted">
                        Origens:{' '}
                        {priorSpeciesIds
                          .map((id) => getDigimonSpeciesById(id)?.name)
                          .filter(Boolean)
                          .join(', ')}
                      </div>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => openEvolutionGraphModal('graph', selectedSpecies.id)}
                      className="px-2.5 py-1 rounded-md border border-lira-accent/50 bg-lira-accent/15 text-[10px] font-bold text-lira-accent hover:bg-lira-accent hover:text-lira-ground transition-colors"
                    >
                      Abrir Grafo
                    </button>
                    <button
                      type="button"
                      onClick={() => runCommand('/tree', 'tree')}
                      className="px-2.5 py-1 rounded-md border border-lira-rule bg-lira-surface text-[10px] font-bold text-lira-ink hover:border-lira-accent transition-colors"
                    >
                      Enviar /tree
                    </button>
                  </div>
                </div>

                {evaluatedRoutes.length === 0 ? (
                  <div className="text-[11px] text-lira-muted py-3 text-center border border-dashed border-lira-quiet rounded-lg">
                    Espécie no estágio máximo da teia. Use De-Digievolução para explorar outro ramo.
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    {evaluatedRoutes.map((entry, idx) => {
                      const discovered = tamer.digidexIds.includes(entry.targetSpecies.id)
                      const isTrend = entry.eligible && idx === 0
                      return (
                        <div
                          key={`${entry.route.targetId}-${idx}`}
                          className={`rounded-lg border p-2 flex items-center gap-2.5 ${
                            isTrend
                              ? 'border-lira-accent bg-lira-accent/10'
                              : entry.eligible
                              ? 'border-lira-quiet bg-lira-surface/60'
                              : 'border-lira-quiet/60 bg-lira-ground/50 opacity-80'
                          }`}
                        >
                          <DigimonSprite
                            species={entry.targetSpecies}
                            size="sm"
                            hidden={!discovered}
                          />
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="text-xs font-bold text-lira-ink">
                                {discovered ? entry.targetSpecies.name : '???'}
                              </span>
                              <span className="text-[9px] text-lira-muted">
                                ({entry.targetSpecies.stage})
                              </span>
                              {isTrend && (
                                <span className="px-1.5 py-0.2 rounded bg-lira-accent text-lira-ground text-[9px] font-bold">
                                  Tendência
                                </span>
                              )}
                              {!entry.eligible && entry.blockedReason && (
                                <span className="px-1.5 py-0.2 rounded bg-lira-error/15 text-lira-error border border-lira-error/40 text-[9px] font-semibold">
                                  {entry.blockedReason}
                                </span>
                              )}
                            </div>
                            <div className="text-[10px] text-lira-muted mt-0.5">
                              {formatRouteHint(entry.route)}
                            </div>
                          </div>
                        </div>
                      )
                    })}
                  </div>
                )}
              </div>
            </TabsContent>

            {/* Tab 3: Shop & Inventory */}
            <TabsContent value="shop" className="space-y-2.5">
              {/* Mochila */}
              <div className="rounded-xl border border-lira-quiet bg-lira-panel/80 p-2.5 space-y-2">
                <div className="text-[11px] font-display font-bold text-lira-online uppercase tracking-wider">
                  Mochila
                </div>
                {ownedInventoryEntries.length === 0 ? (
                  <div className="text-[11px] text-lira-muted py-2">
                    Mochila vazia. Compre itens abaixo ou derrote Anomalias Digitais!
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    {ownedInventoryEntries.map(({ id, qty, item }) => {
                      const isEgg = item?.kind === 'egg'
                      const isFood = item?.kind === 'food'
                      const isConsumable = item?.kind === 'consumable'
                      const actionLabel = isEgg
                        ? 'Chocar'
                        : isFood
                        ? 'Alimentar'
                        : isConsumable
                        ? 'Usar'
                        : 'Equipar'
                      const actionCmd = isEgg
                        ? `/hatch ${id}`
                        : isFood
                        ? `/care alimentar ${id}`
                        : `/catalyst ${id}`
                      const disabled = isEgg
                        ? tamer.digimons.length >= MAX_TAMER_DIGIMONS
                        : isFood
                        ? isSelectedLocked || !cooldowns.care.ready
                        : isSelectedLocked
                      return (
                        <div
                          key={id}
                          className="rounded-lg border border-lira-quiet bg-lira-surface/70 px-2.5 py-1.5 flex items-center justify-between gap-2"
                        >
                          <div className="min-w-0">
                            <div className="text-[11px] font-bold text-lira-ink truncate">
                              {item?.name ?? id} <span className="text-lira-amber">x{qty}</span>
                            </div>
                            {item?.description && (
                              <div className="text-[10px] text-lira-muted truncate">{item.description}</div>
                            )}
                          </div>
                          <button
                            type="button"
                            disabled={disabled || Boolean(pendingCommands[`use-${id}`])}
                            onClick={() => runCommand(actionCmd, `use-${id}`)}
                            className="px-2.5 py-1 rounded-md bg-lira-accent text-lira-ground text-[10px] font-bold hover:bg-lira-ink disabled:opacity-40 shrink-0 transition-colors"
                          >
                            {actionLabel}
                          </button>
                        </div>
                      )
                    })}
                  </div>
                )}
              </div>

              {/* Loja Digital */}
              <div className="rounded-xl border border-lira-quiet bg-lira-panel/80 p-2.5 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-display font-bold text-lira-amber uppercase tracking-wider">
                    Loja Digital
                  </span>
                  <span className="text-[11px] font-bold text-lira-amber">{tamer.bits} Bits</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                  {DIGIBOT_SHOP_ITEMS.map((item) => {
                    const canAfford = tamer.bits >= item.price
                    return (
                      <div
                        key={item.id}
                        className="rounded-lg border border-lira-quiet bg-lira-surface/60 p-2 flex flex-col justify-between gap-1.5"
                      >
                        <div>
                          <div className="flex items-center justify-between gap-1">
                            <span className="text-[11px] font-bold text-lira-ink truncate">
                              {item.name}
                            </span>
                            <span className="text-[9px] px-1 py-0.2 rounded bg-lira-ground border border-lira-quiet text-lira-muted shrink-0">
                              {SHOP_KIND_LABEL[item.kind]}
                            </span>
                          </div>
                          <p className="text-[10px] text-lira-muted mt-0.5 leading-snug">
                            {item.description}
                          </p>
                        </div>
                        <div className="flex items-center justify-between gap-2 pt-1">
                          <span className="text-[11px] font-bold text-lira-amber">
                            {item.price} Bits
                          </span>
                          <button
                            type="button"
                            disabled={!canAfford || Boolean(pendingCommands[`buy-${item.id}`])}
                            onClick={() => runCommand(`/buy ${item.id}`, `buy-${item.id}`)}
                            className="px-2.5 py-1 rounded-md bg-lira-surface border border-lira-rule text-[10px] font-bold text-lira-ink hover:border-lira-amber hover:text-lira-amber disabled:opacity-40 transition-colors"
                          >
                            Comprar
                          </button>
                        </div>
                      </div>
                    )
                  })}
                </div>
              </div>
            </TabsContent>

            {/* Tab 4: Team, DigiDex & Room Ranking */}
            <TabsContent value="team" className="space-y-2.5">
              <div className="rounded-xl border border-lira-quiet bg-lira-panel/80 p-2.5 space-y-2">
                <div className="text-[11px] font-display font-bold text-lira-accent uppercase tracking-wider">
                  Equipe ({tamer.digimons.length}/{MAX_TAMER_DIGIMONS})
                </div>
                <div className="space-y-1.5">
                  {tamer.digimons.map((d, idx) => {
                    const sp = getDigimonSpeciesById(d.speciesId)
                    const isActive = d.uid === selectedDigimon.uid
                    const slotNum = idx + 1
                    const isConfirmingRelease = confirmReleaseSlot === slotNum
                    return (
                      <div
                        key={d.uid}
                        className={`rounded-lg border p-2 flex items-center justify-between gap-2 ${
                          isActive
                            ? 'border-lira-accent bg-lira-accent/10'
                            : 'border-lira-quiet bg-lira-surface/60'
                        }`}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          {sp && <DigimonSprite species={sp} size="sm" rareGlow={d.rareData} />}
                          <div className="min-w-0">
                            <div className="text-[11px] font-bold text-lira-ink truncate">
                              #{slotNum} {sp?.name ?? `#${d.speciesId}`}
                              {d.nickname ? ` "${d.nickname}"` : ''}
                            </div>
                            <div className="text-[10px] text-lira-muted">
                              {sp?.stage} • Lv.{d.level} • IV {d.ivPercent}% • Vínculo {d.bond}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          {!isActive && (
                            <button
                              type="button"
                              onClick={() => runCommand(`/select ${slotNum}`, `team-select-${slotNum}`)}
                              className="px-2 py-1 rounded bg-lira-accent text-lira-ground text-[10px] font-bold"
                            >
                              Ativar
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => runCommand(`/info ${slotNum}`, `team-info-${slotNum}`)}
                            className="px-2 py-1 rounded bg-lira-surface border border-lira-rule text-[10px] text-lira-ink hover:border-lira-accent"
                          >
                            Info
                          </button>
                          {tamer.digimons.length > 1 &&
                            (isConfirmingRelease ? (
                              <button
                                type="button"
                                onClick={() => {
                                  setConfirmReleaseSlot(null)
                                  runCommand(`/release ${slotNum}`, `release-${slotNum}`)
                                }}
                                className="px-2 py-1 rounded bg-lira-error text-lira-ground text-[10px] font-bold"
                              >
                                Confirmar
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmReleaseSlot(slotNum)}
                                title="Liberar Digimon (+15 Bits)"
                                className="p-1 rounded bg-lira-surface border border-lira-rule text-lira-muted hover:text-lira-error hover:border-lira-error"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            ))}
                        </div>
                      </div>
                    )
                  })}
                </div>
              </div>

              {/* DigiDex Summary */}
              <div className="rounded-xl border border-lira-quiet bg-lira-panel/80 p-2.5 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-display font-bold text-lira-ink uppercase tracking-wider">
                    DigiDex
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => openEvolutionGraphModal('catalog', selectedSpecies.id)}
                      className="px-2.5 py-1 rounded-md border border-lira-accent/50 bg-lira-accent/15 text-[10px] font-bold text-lira-accent hover:bg-lira-accent hover:text-lira-ground transition-colors"
                    >
                      Explorar Catálogo
                    </button>
                    <button
                      type="button"
                      onClick={() => runCommand('/digidex', 'digidex')}
                      className="px-2.5 py-1 rounded-md border border-lira-rule bg-lira-surface text-[10px] font-bold text-lira-ink hover:border-lira-accent"
                    >
                      Abrir /digidex
                    </button>
                  </div>
                </div>
                <RpgProgressBar
                  label="Espécies Registradas"
                  value={digidexCount}
                  max={DIGIMON_SPECIES.length}
                  tone="amber"
                />
              </div>

              {/* Room Ranking */}
              <div className="rounded-xl border border-lira-quiet bg-lira-panel/80 p-2.5 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-display font-bold text-lira-amber uppercase tracking-wider">
                    Ranking da Sala
                  </span>
                  <button
                    type="button"
                    onClick={() => runCommand('/ranking', 'ranking-tab')}
                    className="px-2.5 py-1 rounded-md border border-lira-rule bg-lira-surface text-[10px] font-bold text-lira-ink hover:border-lira-amber"
                  >
                    Enviar /ranking
                  </button>
                </div>
                {roomRanking.length === 0 ? (
                  <div className="text-[11px] text-lira-muted">Nenhum Digiescolhido na sala ainda.</div>
                ) : (
                  <div className="space-y-1">
                    {roomRanking.map((entry, idx) => (
                      <div
                        key={entry.id}
                        className="flex items-center justify-between text-[11px] px-2 py-1 rounded bg-lira-ground/60 border border-lira-quiet/60"
                      >
                        <span className="truncate font-semibold text-lira-ink">
                          <span className="text-lira-amber mr-1.5">#{idx + 1}</span>
                          {entry.name}
                        </span>
                        <span className="text-[10px] text-lira-muted shrink-0">
                          {entry.digidexIds.length} dex • {entry.digimons.length} dg • {entry.bits} Bits
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </TabsContent>
          </Tabs>
        </>
      )}

      <DigimonEvolutionGraphModal
        open={evolutionGraphOpen}
        onOpenChange={setEvolutionGraphOpen}
        initialTab={evolutionGraphInitialTab}
        initialSpeciesId={evolutionGraphSpeciesId}
        tamer={tamer}
      />

      {expandedVoxel && (
        <DigimonVoxelModal
          species={expandedVoxel.species}
          resting={Boolean(expandedVoxel.isSelectedPartner && isSelectedLocked)}
          rareGlow={expandedVoxel.rareGlow}
          onClose={() => setExpandedVoxel(null)}
        />
      )}
    </div>
  )
}
