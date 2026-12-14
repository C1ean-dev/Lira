import React, { useEffect, useState } from 'react'
import { RoomPicker } from './RoomPicker'
import { Crown, Home, Lock, UserCheck, UserX } from 'lucide-react'
import { DEFAULT_HOUSE_SHELL, type HouseShellConfig } from '../../types/customAsset'
import type { WallType } from '../../types/map'
import { MAX_HOUSE_INTERIOR_HEIGHT, MAX_HOUSE_INTERIOR_WIDTH, MIN_HOUSE_INTERIOR_HEIGHT, MIN_HOUSE_INTERIOR_WIDTH } from '../../engine/houseInterior'

export interface HouseOwnerCandidate {
  id: string
  name: string
  isLocal?: boolean
  ownedHouseId?: string
  ownedHouseName?: string
}

export interface HouseOwnerControlProps {
  houseId: string
  ownerId?: string
  ownerName?: string
  isLocalOwner: boolean
  canEditOwner: boolean
  localUserId: string
  localUserName: string
  localOwnedHouseId?: string
  localOwnedHouseName?: string
  candidates: HouseOwnerCandidate[]
  onSetOwner: (owner: { ownerId: string; ownerName?: string } | null) => void
}

const WALL_OPTIONS: Array<{ value: WallType | ''; label: string }> = [
  { value: '', label: 'Sem parede' },
  { value: 'wood_panel', label: 'Painel Madeira' },
  { value: 'drywall_white', label: 'Alvenaria Branca' },
  { value: 'brick_red', label: 'Tijolo Vermelho' },
  { value: 'stone_dark', label: 'Pedra Escura' },
  { value: 'glass_modern', label: 'Vidro Moderno' },
  { value: 'forge_stone_wall', label: 'Pedra Rústica' },
  { value: 'forge_dark_brick', label: 'Tijolo Escuro' },
]

interface Props {
  isHouse: boolean
  onToggleHouse?: (enabled: boolean) => void
  houseShell: HouseShellConfig
  onChange: (next: HouseShellConfig) => void
  houseName?: string
  onChangeHouseName?: (name: string) => void
  ownerConfig?: HouseOwnerControlProps
  compact?: boolean
  showDoorPaintingHint?: boolean
}

export const HouseConfigControls: React.FC<Props> = ({
  isHouse,
  onToggleHouse,
  houseShell,
  onChange,
  houseName,
  onChangeHouseName,
  ownerConfig,
  compact = false,
  showDoorPaintingHint = false,
}) => {
  const width = houseShell.defaultInteriorWidth ?? DEFAULT_HOUSE_SHELL.defaultInteriorWidth
  const height = houseShell.defaultInteriorHeight ?? DEFAULT_HOUSE_SHELL.defaultInteriorHeight
  const wall =
    houseShell.defaultInteriorWall === null
      ? ''
      : (houseShell.defaultInteriorWall ?? DEFAULT_HOUSE_SHELL.defaultInteriorWall ?? 'wood_panel')

  const [widthText, setWidthText] = useState(String(width))
  const [heightText, setHeightText] = useState(String(height))

  useEffect(() => {
    setWidthText(String(width))
  }, [width])

  useEffect(() => {
    setHeightText(String(height))
  }, [height])

  const handleDimensionChange = (
    raw: string,
    min: number,
    max: number,
    setText: (v: string) => void,
    field: 'defaultInteriorWidth' | 'defaultInteriorHeight'
  ) => {
    const digitsOnly = raw.replace(/\D/g, '')
    setText(digitsOnly)
    if (!digitsOnly) return
    const parsed = parseInt(digitsOnly, 10)
    if (Number.isFinite(parsed) && parsed >= min && parsed <= max) {
      onChange({ ...houseShell, defaultRoomPreset: undefined, [field]: parsed })
    }
  }

  const commitDimension = (
    draft: string,
    currentVal: number,
    min: number,
    max: number,
    setText: (v: string) => void,
    field: 'defaultInteriorWidth' | 'defaultInteriorHeight'
  ) => {
    if (!draft) {
      setText(String(currentVal))
      return
    }
    const parsed = parseInt(draft, 10)
    if (!Number.isFinite(parsed)) {
      setText(String(currentVal))
      return
    }
    const clamped = Math.max(min, Math.min(max, parsed))
    setText(String(clamped))
    if (clamped !== currentVal) {
      onChange({ ...houseShell, defaultRoomPreset: undefined, [field]: clamped })
    }
  }

  return (
    <div className={`flex flex-col gap-2.5 font-mono text-lira-ink ${compact ? '' : 'p-3 rounded-[10px] border border-dashed border-lira-amber/60 bg-lira-surface/70'}`}>
      {onToggleHouse && (
        <label className="flex items-center justify-between gap-2 cursor-pointer">
          <span className="flex items-center gap-2 text-xs font-bold text-lira-amber">
            <Home className="w-4 h-4" />
            <span>É uma Casa / Portal com Interior</span>
          </span>
          <input
            type="checkbox"
            checked={isHouse}
            onChange={(e) => onToggleHouse(e.target.checked)}
            className="w-4 h-4 accent-lira-amber"
          />
        </label>
      )}

      {isHouse && (
        <div className="flex flex-col gap-2 pt-1">
          {onChangeHouseName && (
            <label className="flex flex-col gap-1 text-[11px]">
              <span className="text-lira-muted font-semibold">Nome da Casa / Interior</span>
              <input
                type="text"
                value={houseName ?? ''}
                onChange={(e) => onChangeHouseName(e.target.value)}
                placeholder="Ex: Casa do Lago"
                className="px-2.5 py-1.5 rounded-[8px] bg-lira-ground border border-lira-rule text-xs text-lira-ink focus:outline-none focus:border-lira-amber"
              />
            </label>
          )}

          <div className="grid grid-cols-2 gap-2">
            <label className="flex flex-col gap-1 text-[11px]">
              <span className="text-lira-muted font-semibold">
                Largura ({MIN_HOUSE_INTERIOR_WIDTH}-{MAX_HOUSE_INTERIOR_WIDTH})
              </span>
              <input
                type="text"
                inputMode="numeric"
                maxLength={2}
                value={widthText}
                onChange={(e) =>
                  handleDimensionChange(
                    e.target.value,
                    MIN_HOUSE_INTERIOR_WIDTH,
                    MAX_HOUSE_INTERIOR_WIDTH,
                    setWidthText,
                    'defaultInteriorWidth'
                  )
                }
                onBlur={() =>
                  commitDimension(
                    widthText,
                    width,
                    MIN_HOUSE_INTERIOR_WIDTH,
                    MAX_HOUSE_INTERIOR_WIDTH,
                    setWidthText,
                    'defaultInteriorWidth'
                  )
                }
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.nativeEvent.isComposing && e.nativeEvent.keyCode !== 229) {
                    e.preventDefault()
                    commitDimension(
                      widthText,
                      width,
                      MIN_HOUSE_INTERIOR_WIDTH,
                      MAX_HOUSE_INTERIOR_WIDTH,
                      setWidthText,
                      'defaultInteriorWidth'
                    )
                    e.currentTarget.blur()
                  }
                }}
                className="px-2.5 py-1 rounded-[8px] bg-lira-ground border border-lira-rule text-xs text-lira-ink focus:outline-none focus:border-lira-amber"
              />
            </label>

            <label className="flex flex-col gap-1 text-[11px]">
              <span className="text-lira-muted font-semibold">
                Altura ({MIN_HOUSE_INTERIOR_HEIGHT}-{MAX_HOUSE_INTERIOR_HEIGHT})
              </span>
              <input
                type="text"
                inputMode="numeric"
                maxLength={2}
                value={heightText}
                onChange={(e) =>
                  handleDimensionChange(
                    e.target.value,
                    MIN_HOUSE_INTERIOR_HEIGHT,
                    MAX_HOUSE_INTERIOR_HEIGHT,
                    setHeightText,
                    'defaultInteriorHeight'
                  )
                }
                onBlur={() =>
                  commitDimension(
                    heightText,
                    height,
                    MIN_HOUSE_INTERIOR_HEIGHT,
                    MAX_HOUSE_INTERIOR_HEIGHT,
                    setHeightText,
                    'defaultInteriorHeight'
                  )
                }
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.nativeEvent.isComposing && e.nativeEvent.keyCode !== 229) {
                    e.preventDefault()
                    commitDimension(
                      heightText,
                      height,
                      MIN_HOUSE_INTERIOR_HEIGHT,
                      MAX_HOUSE_INTERIOR_HEIGHT,
                      setHeightText,
                      'defaultInteriorHeight'
                    )
                    e.currentTarget.blur()
                  }
                }}
                className="px-2.5 py-1 rounded-[8px] bg-lira-ground border border-lira-rule text-xs text-lira-ink focus:outline-none focus:border-lira-amber"
              />
            </label>
          </div>

          <RoomPicker
            key={ownerConfig?.houseId}
            houseShell={houseShell}
            live={Boolean(onChangeHouseName)}
            onChange={onChange}
          />
          <details className="text-[11px] text-lira-muted">
            <summary className="cursor-pointer">Personalizar paredes</summary>
            <label className="flex flex-col gap-1 pt-1">
              <span className="sr-only">Parede</span>
              <select
                value={wall}
                onChange={(e) =>
                  onChange({
                    ...houseShell,
                    defaultRoomPreset: undefined,
                    defaultInteriorWall: e.target.value ? (e.target.value as WallType) : null,
                  })
                }
                className="px-2 py-1 rounded-[8px] bg-lira-ground border border-lira-rule text-xs text-lira-ink focus:outline-none focus:border-lira-amber"
              >
                {WALL_OPTIONS.map((opt) => (
                  <option key={opt.value || 'none'} value={opt.value}>{opt.label}</option>
                ))}
              </select>
            </label>
          </details>

          <div className="flex items-center justify-between gap-2 text-[10px] text-lira-muted">
            <span>Para mudar o chão, entre na casa e use a aba Pisos.</span>
            <span className="shrink-0 font-semibold text-lira-ink">{width}×{height}</span>
          </div>

          {ownerConfig && (
            <div className="flex flex-col gap-1.5 pt-2 border-t border-dashed border-lira-rule/60">
              <div className="flex items-center justify-between gap-2 text-[11px]">
                <span className="text-lira-muted font-semibold flex items-center gap-1">
                  <Crown className="w-3.5 h-3.5 text-lira-amber shrink-0" />
                  <span>Dono da Casa</span>
                </span>
                <span
                  className={`text-[10px] font-bold px-1.5 py-0.5 rounded-[4px] border truncate max-w-[160px] ${
                    ownerConfig.ownerId
                      ? ownerConfig.isLocalOwner
                        ? 'bg-lira-online/15 text-lira-online border-lira-online/40'
                        : 'bg-lira-amber/15 text-lira-amber border-lira-amber/40'
                      : 'bg-lira-ground text-lira-muted border-lira-quiet'
                  }`}
                >
                  {ownerConfig.ownerId
                    ? ownerConfig.isLocalOwner
                      ? 'Sua casa'
                      : ownerConfig.ownerName || ownerConfig.ownerId
                    : 'Sem dono'}
                </span>
              </div>

              {!ownerConfig.canEditOwner && ownerConfig.ownerId ? (
                <div className="flex items-center gap-1.5 text-[10px] text-lira-amber bg-lira-amber/10 border border-lira-amber/30 rounded-[6px] px-2 py-1.5">
                  <Lock className="w-3 h-3 shrink-0" />
                  <span>Somente {ownerConfig.ownerName || ownerConfig.ownerId} pode editar esta casa.</span>
                </div>
              ) : (
                <>
                  {!ownerConfig.ownerId && (
                    <button
                      type="button"
                      disabled={Boolean(ownerConfig.localOwnedHouseId)}
                      onClick={() =>
                        ownerConfig.onSetOwner({
                          ownerId: ownerConfig.localUserId,
                          ownerName: ownerConfig.localUserName,
                        })
                      }
                      className="w-full py-1.5 px-2 rounded-[8px] bg-lira-amber/15 hover:bg-lira-amber text-lira-amber hover:text-lira-ground border border-lira-amber/40 disabled:opacity-45 disabled:cursor-not-allowed text-[11px] font-bold flex items-center justify-center gap-1.5 transition-colors"
                    >
                      <UserCheck className="w-3.5 h-3.5 shrink-0" />
                      <span>Assumir como minha casa</span>
                    </button>
                  )}

                  {!ownerConfig.ownerId && ownerConfig.localOwnedHouseId && (
                    <p className="text-[10px] text-lira-muted leading-snug">
                      Você já é dono de {ownerConfig.localOwnedHouseName || 'outra casa'} (limite de 1 casa por usuário).
                    </p>
                  )}

                  {ownerConfig.ownerId && ownerConfig.isLocalOwner && (
                    <p className="text-[10px] text-lira-online leading-snug">
                      Apenas você pode editar esta casa.
                    </p>
                  )}

                  <div className="flex items-center gap-1.5">
                    <select
                      aria-label="Selecionar dono da casa"
                      value={ownerConfig.ownerId || ''}
                      onChange={(e) => {
                        const selectedId = e.target.value
                        if (!selectedId) {
                          ownerConfig.onSetOwner(null)
                          return
                        }
                        const candidate = ownerConfig.candidates.find((c) => c.id === selectedId)
                        ownerConfig.onSetOwner({
                          ownerId: selectedId,
                          ownerName: candidate?.name,
                        })
                      }}
                      className="flex-1 min-w-0 px-2 py-1 rounded-[8px] bg-lira-ground border border-lira-rule text-[11px] text-lira-ink focus:outline-none focus:border-lira-amber"
                    >
                      <option value="">Sem dono (editável por todos)</option>
                      {ownerConfig.candidates.map((candidate) => {
                        const ownsOtherHouse = Boolean(
                          candidate.ownedHouseId && candidate.ownedHouseId !== ownerConfig.houseId
                        )
                        return (
                          <option key={candidate.id} value={candidate.id} disabled={ownsOtherHouse}>
                            {candidate.isLocal ? `${candidate.name} (Você)` : candidate.name}
                            {ownsOtherHouse
                              ? ` (já possui: ${candidate.ownedHouseName || 'outra casa'})`
                              : ''}
                          </option>
                        )
                      })}
                    </select>

                    {ownerConfig.ownerId && (
                      <button
                        type="button"
                        onClick={() => ownerConfig.onSetOwner(null)}
                        title="Remover dono desta casa"
                        className="px-2 py-1 rounded-[8px] bg-lira-error/15 hover:bg-lira-error text-lira-error hover:text-lira-ground border border-lira-error/40 text-[10px] font-bold flex items-center gap-1 shrink-0 transition-colors"
                      >
                        <UserX className="w-3 h-3" />
                        <span>Remover</span>
                      </button>
                    )}
                  </div>
                </>
              )}
            </div>
          )}

          {showDoorPaintingHint && (
            <p className="text-[10px] text-lira-amber/90 leading-snug">
              Use a ferramenta <strong className="underline">Pintar Porta (Portal)</strong> no estúdio de composição para marcar em qual tile o jogador entra nesta casa.
            </p>
          )}
        </div>
      )}
    </div>
  )
}
