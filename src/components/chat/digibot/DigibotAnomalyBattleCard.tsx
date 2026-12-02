import React from 'react'
import { AlertTriangle, LogOut, Radar, Shield, Sparkles, Swords, Zap } from 'lucide-react'
import {
  formatAttributeMatchupLabel,
  getWeaknessAttribute,
  type ActiveAnomalyBattle,
} from '../../../services/bots/digimonBattle'
import {
  getDigimonArtworkUrl,
  getDigimonSpeciesById,
  type DigimonSpecies,
} from '../../../services/bots/digimonCatalog'
import type { WildDigimonSpawn } from '../../../services/bots/digimonStore'
import { formatCooldownLabel, type CooldownEntry } from '../../../services/bots/digimonCooldowns'
import { DigimonSprite, RpgProgressBar, type RpgBarTone } from './DigibotRpgHelpers'
import { DigimonVoxelStage, type VoxelActionTrigger } from './DigimonVoxelStage'
import { hasInteractiveVoxelModel } from './voxel/voxelRegistry'

const RARITY_LABEL: Record<DigimonSpecies['rarity'], string> = {
  common: 'Comum',
  uncommon: 'Incomum',
  rare: 'Raro',
  mega: 'Mega',
}

function getAllyHpTone(hp: number, maxHp: number): RpgBarTone {
  if (maxHp <= 0) return 'online'
  const ratio = hp / maxHp
  if (ratio <= 0.25) return 'error'
  if (ratio <= 0.55) return 'amber'
  return 'online'
}

export interface DigibotAnomalyBattleCardProps {
  spawn: WildDigimonSpawn
  species: DigimonSpecies
  battle?: ActiveAnomalyBattle
  hasTeam: boolean
  battleCooldown?: CooldownEntry
  battleBlockReason?: string | null
  pendingCommands: Record<string, boolean>
  allyVoxelAction?: VoxelActionTrigger | null
  pauseVoxel?: boolean
  onExpandVoxel?: (species: DigimonSpecies, rareGlow?: boolean) => void
  onRunCommand: (command: string, pendingKey?: string) => void
  onImageClick?: (image: { url: string; name: string }) => void
}

export const DigibotAnomalyBattleCard: React.FC<DigibotAnomalyBattleCardProps> = ({
  spawn,
  species,
  battle,
  hasTeam,
  battleCooldown,
  battleBlockReason,
  pendingCommands,
  allyVoxelAction = null,
  pauseVoxel = false,
  onExpandVoxel,
  onRunCommand,
  onImageClick,
}) => {
  const activeBattle = battle && battle.spawnId === spawn.spawnId ? battle : undefined

  if (!activeBattle) {
    const weakness = getWeaknessAttribute(species.attribute)
    const isBattleCoolingDown = Boolean(battleCooldown && !battleCooldown.ready)
    const isBattleDisabled =
      !hasTeam ||
      Boolean(pendingCommands['battle-start']) ||
      isBattleCoolingDown ||
      Boolean(battleBlockReason)
    return (
      <div
        data-testid="digibot-anomaly-banner"
        className="rounded-xl border border-lira-amber/60 bg-lira-amber/10 p-2.5 space-y-2.5"
      >
        <div className="flex items-center gap-2.5">
          <DigimonSprite
            species={species}
            size="md"
            rareGlow={spawn.rareData}
            onClick={
              onImageClick
                ? () =>
                    onImageClick({
                      url: getDigimonArtworkUrl(species),
                      name: species.name,
                    })
                : undefined
            }
          />
          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="text-[11px] font-display font-bold text-lira-amber uppercase tracking-wide flex items-center gap-1">
                <Radar className="w-3.5 h-3.5" />
                Anomalia Digital: {species.name}
              </span>
              {spawn.rareData && (
                <span className="px-1.5 py-0.2 rounded bg-lira-amber/20 border border-lira-amber/50 text-[9px] font-bold text-lira-amber">
                  DADOS RAROS
                </span>
              )}
            </div>
            <div className="text-[11px] text-lira-ink/90">
              {species.stage} • {species.attribute} • {RARITY_LABEL[species.rarity]} • Lv. {spawn.level}
            </div>
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-lira-ground/80 border border-lira-quiet text-[10px] font-semibold text-lira-amber">
                {weakness ? `Fraco contra ${weakness} (+30%)` : 'Atributo Neutro'}
              </span>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={isBattleDisabled}
            onClick={() => onRunCommand('/battle', 'battle-start')}
            className="flex-1 min-w-[160px] px-3 py-1.5 rounded-lg bg-lira-amber text-lira-ground font-bold text-[11px] hover:bg-lira-ink disabled:opacity-40 transition-colors flex items-center justify-center gap-1.5"
          >
            <Swords className="w-3.5 h-3.5" />
            <span>
              {isBattleCoolingDown
                ? `Recuo (${formatCooldownLabel(battleCooldown!.remainingMs)})`
                : 'Batalhar com meu time'}
            </span>
          </button>
          {!hasTeam && (
            <span className="text-[10px] text-lira-muted">
              Escolha seu Digimon inicial antes de batalhar.
            </span>
          )}
          {hasTeam && battleBlockReason && (
            <span className="text-[10px] text-lira-error font-semibold">{battleBlockReason}</span>
          )}
        </div>
      </div>
    )
  }

  const enemy = activeBattle.enemy
  const activeAlly = activeBattle.party[activeBattle.activeMemberIndex] ?? activeBattle.party[0]
  const activeAllySpecies = activeAlly ? getDigimonSpeciesById(activeAlly.speciesId) : undefined
  const enemySpecies = getDigimonSpeciesById(enemy.speciesId) ?? species
  const matchup = activeAlly
    ? formatAttributeMatchupLabel(activeAlly.attribute, enemy.attribute)
    : { label: 'Neutro', tone: 'neutral' as const }
  const aliveCount = activeBattle.party.filter((m) => m.hp > 0).length
  const anyTurnPending = Boolean(
    pendingCommands['battle-attack'] ||
      pendingCommands['battle-special'] ||
      pendingCommands['battle-defend'] ||
      pendingCommands['battle-flee'] ||
      pendingCommands['battle-switch']
  )

  return (
    <div
      data-testid="digibot-anomaly-banner"
      className="rounded-xl border border-lira-amber/70 bg-lira-amber/10 p-2.5 space-y-2.5"
    >
      <div data-testid="digibot-battle-arena" className="space-y-2.5">
        {/* Arena Header */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <Swords className="w-3.5 h-3.5 text-lira-amber shrink-0" />
            <span className="text-[11px] font-display font-bold text-lira-amber uppercase tracking-wider">
              Batalha de Anomalia • Turno {activeBattle.turn}
            </span>
          </div>
          <button
            type="button"
            disabled={anyTurnPending}
            onClick={() => onRunCommand('/battle flee', 'battle-flee')}
            className="px-2 py-1 rounded-md border border-lira-rule bg-lira-surface text-[10px] font-bold text-lira-muted hover:text-lira-error hover:border-lira-error disabled:opacity-40 transition-colors flex items-center gap-1"
          >
            <LogOut className="w-3 h-3" />
            <span>Fugir</span>
          </button>
        </div>

        {/* VS Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {/* Enemy Card */}
          <div className="rounded-lg border border-lira-error/40 bg-lira-ground/80 p-2 space-y-1.5">
            <div className="flex items-center gap-2">
              <DigimonSprite
                species={enemySpecies}
                size="sm"
                rareGlow={enemy.rareData}
                onClick={
                  onImageClick
                    ? () => onImageClick({ url: getDigimonArtworkUrl(enemySpecies), name: enemy.name })
                    : undefined
                }
              />
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1 flex-wrap">
                  <span className="text-[11px] font-bold text-lira-ink truncate">{enemy.name}</span>
                  {enemy.rareData && (
                    <span className="px-1 py-0.2 rounded bg-lira-amber/20 text-[8px] font-bold text-lira-amber">
                      RARO
                    </span>
                  )}
                </div>
                <div className="text-[10px] text-lira-muted">
                  Lv. {enemy.level} • {enemy.attribute} • {RARITY_LABEL[enemy.rarity]}
                </div>
              </div>
            </div>
            <RpgProgressBar
              compact
              label="HP Inimigo"
              value={enemy.hp}
              max={enemy.maxHp}
              tone="error"
            />
            {enemy.charging && (
              <div className="px-1.5 py-1 rounded bg-lira-error/15 border border-lira-error/40 text-[9px] font-bold text-lira-error flex items-center gap-1">
                <AlertTriangle className="w-3 h-3 shrink-0" />
                <span>Carregando ataque pesado! Use Defender.</span>
              </div>
            )}
          </div>

          {/* Active Ally Card */}
          {activeAlly && (
            <div className="rounded-lg border border-lira-accent/50 bg-lira-ground/80 p-2 space-y-1.5">
              <div className="flex items-center gap-2">
                {activeAllySpecies && (
                  hasInteractiveVoxelModel(activeAllySpecies) ? (
                    <DigimonVoxelStage
                      species={activeAllySpecies}
                      action={allyVoxelAction}
                      size="md"
                      className="w-16 h-16"
                      rareGlow={activeAlly.rareData}
                      interactive={false}
                      paused={pauseVoxel}
                      onClick={
                        onExpandVoxel
                          ? () => onExpandVoxel(activeAllySpecies, activeAlly.rareData)
                          : undefined
                      }
                    />
                  ) : (
                    <DigimonSprite
                      species={activeAllySpecies}
                      size="sm"
                      rareGlow={activeAlly.rareData}
                    />
                  )
                )}
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1 flex-wrap">
                    <span className="text-[11px] font-bold text-lira-ink truncate">
                      {activeAlly.nickname ? `${activeAlly.name} "${activeAlly.nickname}"` : activeAlly.name}
                    </span>
                  </div>
                  <div className="text-[10px] text-lira-muted">
                    Lv. {activeAlly.level} • {activeAlly.attribute}
                  </div>
                </div>
              </div>
              <RpgProgressBar
                compact
                label="HP Parceiro"
                value={activeAlly.hp}
                max={activeAlly.maxHp}
                tone={getAllyHpTone(activeAlly.hp, activeAlly.maxHp)}
              />
              <div className="flex items-center gap-1 flex-wrap">
                <span
                  className={`px-1.5 py-0.5 rounded text-[9px] font-bold border ${
                    matchup.tone === 'effective'
                      ? 'bg-lira-online/15 border-lira-online/40 text-lira-online'
                      : matchup.tone === 'resist'
                      ? 'bg-lira-error/15 border-lira-error/40 text-lira-error'
                      : 'bg-lira-surface border-lira-quiet text-lira-muted'
                  }`}
                >
                  {matchup.label}
                </span>
                {activeAlly.charged && (
                  <span className="px-1.5 py-0.5 rounded bg-lira-amber/20 border border-lira-amber/50 text-[9px] font-bold text-lira-amber inline-flex items-center gap-0.5">
                    <Sparkles className="w-2.5 h-2.5" />
                    Focado +35%
                  </span>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Combat Actions */}
        <div className="grid grid-cols-3 gap-1.5">
          <button
            type="button"
            disabled={anyTurnPending}
            onClick={() => onRunCommand('/battle attack', 'battle-attack')}
            className="px-2 py-1.5 rounded-lg bg-lira-amber text-lira-ground font-bold text-[11px] hover:bg-lira-ink disabled:opacity-40 transition-colors flex items-center justify-center gap-1"
          >
            <Swords className="w-3.5 h-3.5" />
            <span>Atacar</span>
          </button>
          <button
            type="button"
            disabled={anyTurnPending || (activeAlly?.specialCooldown ?? 0) > 0}
            onClick={() => onRunCommand('/battle special', 'battle-special')}
            className="px-2 py-1.5 rounded-lg bg-lira-accent text-lira-ground font-bold text-[11px] hover:bg-lira-ink disabled:opacity-40 transition-colors flex items-center justify-center gap-1"
          >
            <Zap className="w-3.5 h-3.5" />
            <span>
              {(activeAlly?.specialCooldown ?? 0) > 0
                ? `Especial (${activeAlly!.specialCooldown}t)`
                : 'Especial'}
            </span>
          </button>
          <button
            type="button"
            disabled={anyTurnPending}
            onClick={() => onRunCommand('/battle defend', 'battle-defend')}
            className="px-2 py-1.5 rounded-lg bg-lira-surface border border-lira-rule text-lira-ink font-bold text-[11px] hover:border-lira-online hover:text-lira-online disabled:opacity-40 transition-colors flex items-center justify-center gap-1"
          >
            <Shield className="w-3.5 h-3.5 text-lira-online" />
            <span>Defender</span>
          </button>
        </div>

        {/* Squad Bench Strip */}
        <div className="space-y-1">
          <div className="text-[10px] font-bold uppercase tracking-wider text-lira-muted">
            Time ({aliveCount}/{activeBattle.party.length})
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5">
            {activeBattle.party.map((member, idx) => {
              const memberSpecies = getDigimonSpeciesById(member.speciesId)
              const isCurrent = idx === activeBattle.activeMemberIndex
              const isKo = member.hp <= 0
              const canSwitch = !isCurrent && !isKo && !anyTurnPending
              return (
                <button
                  key={member.uid}
                  type="button"
                  disabled={!canSwitch}
                  onClick={() => onRunCommand(`/battle switch ${idx + 1}`, 'battle-switch')}
                  title={
                    isCurrent
                      ? `${member.name} está ativo`
                      : isKo
                      ? `${member.name} está fora de combate`
                      : `Trocar para #${idx + 1} ${member.name}`
                  }
                  className={`rounded-lg border p-1 flex items-center gap-1.5 text-left transition-colors ${
                    isCurrent
                      ? 'border-lira-accent bg-lira-accent/15 text-lira-ink cursor-default'
                      : isKo
                      ? 'border-lira-quiet/60 bg-lira-ground/40 text-lira-muted/60 opacity-60 cursor-not-allowed'
                      : 'border-lira-quiet bg-lira-surface/70 hover:border-lira-amber text-lira-ink'
                  }`}
                >
                  {memberSpecies && (
                    <DigimonSprite species={memberSpecies} size="sm" rareGlow={member.rareData} />
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="text-[9px] font-bold truncate leading-tight">
                      {member.nickname || member.name}
                    </div>
                    <div className="text-[8px] tabular-nums text-lira-muted leading-tight">
                      {isKo ? 'KO' : `${member.hp}/${member.maxHp}`}
                    </div>
                    {isCurrent && (
                      <span className="inline-block text-[8px] font-bold text-lira-accent leading-none">
                        Ativo
                      </span>
                    )}
                  </div>
                </button>
              )
            })}
          </div>
        </div>

        {/* Compact Combat Log */}
        {activeBattle.log.length > 0 && (
          <div className="rounded-lg border border-lira-quiet bg-lira-ground/80 px-2 py-1.5 space-y-0.5 max-h-24 overflow-y-auto">
            {activeBattle.log.slice(-5).map((entry, idx) => (
              <div key={idx} className="text-[10px] text-lira-ink/90 leading-snug">
                {entry.replace(/\*\*/g, '')}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
