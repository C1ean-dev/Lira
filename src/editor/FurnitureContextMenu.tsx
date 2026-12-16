import React, { useState, useEffect, useCallback } from 'react'
import { Move, Trash2, Palette, X, Check, Pencil, RotateCw, Lightbulb, DoorOpen, Home, Crown, Lock } from 'lucide-react'
import { selectActiveMapData, useMapStore } from '../store/useMapStore'
import { useGameStore } from '../store/useGameStore'
import { useCustomAssetsStore } from '../store/useCustomAssetsStore'
import { FURNITURE_CATALOG } from '../engine/Constants'
import { PeerManager } from '../p2p/PeerManager'
import { Direction } from '../types/game'
import { DEFAULT_FURNITURE_LIGHT, DEFAULT_HOUSE_SHELL, type FurnitureLightConfig, type HouseShellConfig } from '../types/customAsset'
import { enterHouse } from '../services/houseNavigation'
import { findBorderWallType } from '../engine/houseInterior'
import {
  canPlayerEditHouse,
  getHouseOwner,
  isPlayerHouseOwner,
  resolveHouseOwnerDisplayName,
} from '../engine/houseOwnership'
import { FurnitureLightControls } from './custom-element/FurnitureLightControls'
import { HouseConfigControls } from './custom-element/HouseConfigControls'
import { HouseOwnerTransfer } from './custom-element/HouseOwnerTransfer'
import { broadcastRootMapSync, buildHouseOwnerControlProps } from './custom-element/houseOwnerControl'
import { ConfirmModal } from '../components/ConfirmModal'

const TINT_PALETTE = [
  { name: 'Original', color: undefined },
  { name: 'Vermelho', color: '#ef4444' },
  { name: 'Laranja', color: '#f97316' },
  { name: 'Dourado', color: '#eab308' },
  { name: 'Verde', color: '#22c55e' },
  { name: 'Ciano', color: '#06b6d4' },
  { name: 'Azul', color: '#3b82f6' },
  { name: 'Roxo', color: '#8b5cf6' },
  { name: 'Rosa', color: '#ec4899' },
  { name: 'Madeira Escura', color: '#78350f' },
  { name: 'Madeira Clara', color: '#d4a373' },
  { name: 'Grafite', color: '#1e293b' },
  { name: 'Branco', color: '#ffffff' },
]

export const FurnitureContextMenu: React.FC = () => {
  const activeMap = useMapStore(selectActiveMapData)
  const {
    mapData: rootMapData,
    selectedPlacedFurnitureId,
    setSelectedPlacedFurnitureId,
    isMovingFurniture,
    setIsMovingFurniture,
    updateFurniture,
    removeFurnitureById,
    updateHouseInteriorConfig,
    setHouseOwner,
    isEditorOpen,
  } = useMapStore()

  const localPlayer = useGameStore((s) => s.localPlayer)
  const isHost = useGameStore((s) => s.isHost)
  const remotePlayers = useGameStore((s) => s.remotePlayers)
  const friendProfiles = useGameStore((s) => s.friendProfiles)

  const [showColorPalette, setShowColorPalette] = useState<boolean>(false)
  const [showLightPanel, setShowLightPanel] = useState<boolean>(false)
  const [showHousePanel, setShowHousePanel] = useState<boolean>(false)
  const [furnToDelete, setFurnToDelete] = useState<{ id: string; name: string; isHouse: boolean; x: number; y: number } | null>(null)

  const selectedFurn = selectedPlacedFurnitureId
    ? activeMap.furniture.find((f) => f.id === selectedPlacedFurnitureId)
    : null
  const customAsset = selectedFurn ? useCustomAssetsStore.getState().getAssetById(selectedFurn.defId) : undefined
  const isHouse = Boolean(customAsset?.houseShell)
  const houseOwner = selectedFurn && isHouse ? getHouseOwner(rootMapData, selectedFurn.id) : null
  const canEditSelectedHouse = selectedFurn && isHouse ? canPlayerEditHouse(rootMapData, selectedFurn.id, localPlayer) : true

  const handleRotate = useCallback(() => {
    if (!selectedFurn || (isHouse && !canEditSelectedHouse)) return
    const order: Direction[] = ['down', 'left', 'up', 'right']
    const curDir: Direction = selectedFurn.direction || (
      selectedFurn.rotation === 90 ? 'left' :
      selectedFurn.rotation === 180 ? 'up' :
      selectedFurn.rotation === 270 ? 'right' : 'down'
    )
    const nextIdx = (order.indexOf(curDir) + 1) % 4
    const nextDir = order[nextIdx]
    const rotMap: Record<Direction, 0 | 90 | 180 | 270> = { down: 0, left: 90, up: 180, right: 270 }
    const nextRot = rotMap[nextDir]

    updateFurniture(selectedFurn.id, { direction: nextDir, rotation: nextRot })
    PeerManager.getInstance().sendMapEdit('add_furniture', {
      furniture: { ...selectedFurn, direction: nextDir, rotation: nextRot },
    })
  }, [selectedFurn, updateFurniture])

  useEffect(() => {
    if (!isEditorOpen || !selectedFurn) return

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return
      if (e.key === 'r' || e.key === 'R') {
        if (isHouse && !canEditSelectedHouse) return
        e.preventDefault()
        handleRotate()
      } else if (e.key === 'Escape') {
        e.preventDefault()
        setSelectedPlacedFurnitureId(null)
        setIsMovingFurniture(false)
        setShowColorPalette(false)
        setShowLightPanel(false)
        setShowHousePanel(false)
      } else if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) {
        if (isHouse && !canEditSelectedHouse) return
        e.preventDefault()
        const dx = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0
        const dy = e.key === 'ArrowUp' ? -1 : e.key === 'ArrowDown' ? 1 : 0
        const newX = Math.max(0, Math.min(activeMap.width - 1, selectedFurn.x + dx))
        const newY = Math.max(0, Math.min(activeMap.height - 1, selectedFurn.y + dy))
        updateFurniture(selectedFurn.id, { x: newX, y: newY })
        PeerManager.getInstance().sendMapEdit('add_furniture', {
          furniture: { ...selectedFurn, x: newX, y: newY },
        })
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [isEditorOpen, selectedFurn, isHouse, canEditSelectedHouse, handleRotate, setSelectedPlacedFurnitureId, setIsMovingFurniture, activeMap.width, activeMap.height, updateFurniture])

  const confirmDeleteFurniture = () => {
    if (!furnToDelete) return
    removeFurnitureById(furnToDelete.id)
    if (furnToDelete.isHouse) {
      broadcastRootMapSync()
    } else {
      PeerManager.getInstance().sendMapEdit('remove_furniture', { id: furnToDelete.id, x: furnToDelete.x, y: furnToDelete.y })
    }
    setFurnToDelete(null)
    setSelectedPlacedFurnitureId(null)
  }

  const deleteConfirmModal = (
    <ConfirmModal
      isOpen={!!furnToDelete}
      title={furnToDelete?.isHouse ? `Apagar a casa "${furnToDelete.name}"?` : `Apagar "${furnToDelete?.name}" do mapa?`}
      message={furnToDelete?.isHouse
        ? 'A casa posicionada, o interior e a zona vinculada somem do mapa para todos. Dá para desfazer com Ctrl+Z no editor.'
        : 'O móvel some do mapa para todos neste espaço. Dá para desfazer com Ctrl+Z no editor.'}
      confirmText={furnToDelete?.isHouse ? 'Apagar casa' : 'Apagar móvel'}
      cancelText="Cancelar"
      variant="danger"
      icon="alert"
      onCancel={() => setFurnToDelete(null)}
      onConfirm={confirmDeleteFurniture}
    />
  )

  if (!isEditorOpen || !selectedPlacedFurnitureId || !selectedFurn) {
    return furnToDelete ? deleteConfirmModal : null
  }

  const furnDef = customAsset || FURNITURE_CATALOG.find((f) => f.id === selectedFurn.defId)
  const existingInterior = isHouse ? rootMapData.houseInteriors?.[selectedFurn.id] : undefined
  const furnName = selectedFurn.houseName || existingInterior?.name || furnDef?.name || 'Mobília Selecionada'
  const ownerDisplayName = houseOwner
    ? resolveHouseOwnerDisplayName(houseOwner, localPlayer, remotePlayers, friendProfiles)
    : ''
  const isLocalOwner = Boolean(houseOwner && isPlayerHouseOwner(houseOwner.ownerId, localPlayer))

  const handleDelete = () => {
    if (isHouse && !canEditSelectedHouse) return
    setFurnToDelete({ id: selectedFurn.id, name: furnName, isHouse, x: selectedFurn.x, y: selectedFurn.y })
  }

  const handleStartMove = () => {
    setIsMovingFurniture(!isMovingFurniture)
  }

  const handleSelectColor = (colorHex?: string) => {
    updateFurniture(selectedFurn.id, { tintColor: colorHex })
    PeerManager.getInstance().sendMapEdit('add_furniture', {
      furniture: { ...selectedFurn, tintColor: colorHex },
    })
  }

  const effectiveLight: FurnitureLightConfig =
    selectedFurn.light ?? customAsset?.light ?? { ...DEFAULT_FURNITURE_LIGHT }

  const handleChangeLight = (nextLight?: FurnitureLightConfig) => {
    updateFurniture(selectedFurn.id, { light: nextLight })
    PeerManager.getInstance().sendMapEdit('add_furniture', {
      furniture: { ...selectedFurn, light: nextLight },
    })
  }

  const dirBadge = (() => {
    const dir: Direction = selectedFurn.direction || (
      selectedFurn.rotation === 90 ? 'left' :
      selectedFurn.rotation === 180 ? 'up' :
      selectedFurn.rotation === 270 ? 'right' : 'down'
    )
    if (dir === 'left') return { label: 'Esquerda', icon: '⬅️' }
    if (dir === 'up') return { label: 'Costas', icon: '⬆️' }
    if (dir === 'right') return { label: 'Direita', icon: '➡️' }
    return { label: 'Frente', icon: '⬇️' }
  })()

  const liveHouseShell: HouseShellConfig = {
    ...DEFAULT_HOUSE_SHELL,
    ...(customAsset?.houseShell || {}),
    defaultInteriorWidth: existingInterior?.width ?? customAsset?.houseShell?.defaultInteriorWidth ?? DEFAULT_HOUSE_SHELL.defaultInteriorWidth,
    defaultInteriorHeight: existingInterior?.height ?? customAsset?.houseShell?.defaultInteriorHeight ?? DEFAULT_HOUSE_SHELL.defaultInteriorHeight,
    defaultInteriorFloor: existingInterior?.defaultFloor ?? customAsset?.houseShell?.defaultInteriorFloor ?? DEFAULT_HOUSE_SHELL.defaultInteriorFloor,
    defaultInteriorWall:
      existingInterior
        ? findBorderWallType(existingInterior.walls)
        : (customAsset?.houseShell?.defaultInteriorWall !== undefined
            ? customAsset.houseShell.defaultInteriorWall
            : DEFAULT_HOUSE_SHELL.defaultInteriorWall),
    defaultZoneColor: existingInterior?.accentColor ?? selectedFurn.tintColor ?? customAsset?.houseShell?.defaultZoneColor ?? DEFAULT_HOUSE_SHELL.defaultZoneColor,
  }

  const ownerConfig = isHouse
    ? buildHouseOwnerControlProps({
        houseId: selectedFurn.id,
        mapData: rootMapData,
        localPlayer,
        remotePlayers,
        friendProfiles,
        onSetOwner: (owner) => {
          const res = setHouseOwner(selectedFurn.id, owner)
          if (res.ok) broadcastRootMapSync()
        },
      })
    : undefined

  if (isHouse && !canEditSelectedHouse) {
    return (
      <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 flex flex-col items-center gap-2 font-mono text-lira-ink">
        {isHost && ownerConfig && (
          <div className="w-80 rounded-xl border border-lira-rule bg-lira-panel p-2">
            <HouseOwnerTransfer key={selectedFurn.id} {...ownerConfig} />
          </div>
        )}
        <div className="bg-lira-panel px-4 py-2.5 rounded-[12px] border border-dashed border-lira-amber/60 flex items-center gap-3">
          <div className="flex items-center gap-2 pr-3 border-r border-dashed border-lira-rule/60">
            <div
              className="w-3.5 h-3.5 rounded-[4px] border border-lira-rule shrink-0"
              style={{
                backgroundColor: selectedFurn.tintColor || furnDef?.iconColor || '#f59e0b',
              }}
            />
            <span className="text-xs font-mono font-bold text-lira-ink max-w-[140px] truncate">{furnName}</span>
            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-[4px] bg-lira-amber/15 border border-lira-amber/40 text-lira-amber text-[10px] font-bold">
              <Crown className="w-3 h-3 shrink-0" />
              <span>Dono: {ownerDisplayName}</span>
            </span>
          </div>

          <span className="inline-flex items-center gap-1.5 text-[11px] text-lira-muted">
            <Lock className="w-3.5 h-3.5 text-lira-amber shrink-0" />
            <span>Somente o dono pode editar</span>
          </span>

          <button
            type="button"
            onClick={() => {
              setSelectedPlacedFurnitureId(null)
              setShowHousePanel(false)
              enterHouse(selectedFurn.id)
            }}
            className="px-3 py-1.5 rounded-[8px] bg-lira-online hover:bg-lira-ink text-lira-ground text-xs font-mono font-bold flex items-center gap-1.5 transition-colors"
            title="Entrar nesta casa como visitante"
          >
            <DoorOpen className="w-3.5 h-3.5" />
            <span>Entrar no Interior</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setSelectedPlacedFurnitureId(null)
              setIsMovingFurniture(false)
              setShowColorPalette(false)
              setShowLightPanel(false)
              setShowHousePanel(false)
            }}
            className="p-1.5 text-lira-muted hover:text-lira-ink rounded-[6px] hover:bg-lira-surface transition-colors ml-1"
            title="Fechar seleção"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 flex flex-col items-center gap-2 font-mono text-lira-ink">
      {showHousePanel && isHouse && (
        <div className="bg-lira-panel p-3 rounded-[12px] border border-dashed border-lira-amber/70 flex flex-col gap-2 w-80 max-h-[70vh] overflow-y-auto">
          <div className="flex items-center justify-between text-xs font-mono font-bold text-lira-amber pb-1 border-b border-dashed border-lira-rule/60">
            <span>Configurar Interior da Casa</span>
            <button
              type="button"
              onClick={() => setShowHousePanel(false)}
              className="text-lira-muted hover:text-lira-ink p-0.5"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          <HouseConfigControls
            compact
            isHouse
            houseName={selectedFurn.houseName ?? existingInterior?.name ?? customAsset?.name ?? ''}
            onChangeHouseName={(name) => {
              updateHouseInteriorConfig(selectedFurn.id, { name })
              broadcastRootMapSync()
            }}
            houseShell={liveHouseShell}
            onChange={(next) => {
              updateHouseInteriorConfig(selectedFurn.id, {
                width: next.defaultInteriorWidth,
                height: next.defaultInteriorHeight,
                wallType: next.defaultInteriorWall,
                roomPreset: next.defaultRoomPreset,
              })
              broadcastRootMapSync()
            }}
            ownerConfig={ownerConfig}
          />
          <button
            type="button"
            onClick={() => {
              setShowHousePanel(false)
              setSelectedPlacedFurnitureId(null)
              enterHouse(selectedFurn.id)
            }}
            className="w-full py-1.5 rounded-[8px] bg-lira-amber hover:bg-lira-ink text-lira-ground text-xs font-bold flex items-center justify-center gap-1.5 transition-colors"
          >
            <DoorOpen className="w-3.5 h-3.5" />
            <span>Entrar no Interior para Mobiliar</span>
          </button>
        </div>
      )}

      {showLightPanel && (
        <div className="bg-lira-panel p-3 rounded-[12px] border border-dashed border-lira-rule flex flex-col gap-2">
          <div className="flex items-center justify-between text-xs font-mono font-bold text-lira-amber pb-1 border-b border-dashed border-lira-rule/60">
            <span>Iluminação 2D da Mobília</span>
            <button
              type="button"
              onClick={() => setShowLightPanel(false)}
              className="text-lira-muted hover:text-lira-ink p-0.5"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          <FurnitureLightControls
            compact
            light={effectiveLight}
            onChange={(next) => handleChangeLight(next)}
            onResetToDefault={selectedFurn.light !== undefined ? () => handleChangeLight(undefined) : undefined}
          />
        </div>
      )}

      {showColorPalette && (
        <div className="bg-lira-panel p-3 rounded-[12px] border border-dashed border-lira-rule flex flex-col gap-2">
          <div className="flex items-center justify-between text-xs font-mono font-bold text-lira-accent pb-1 border-b border-dashed border-lira-rule/60">
            <span>Escolher Cor da Mobília</span>
            <button
              type="button"
              onClick={() => setShowColorPalette(false)}
              className="text-lira-muted hover:text-lira-ink p-0.5"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="flex items-center gap-1.5 flex-wrap max-w-xs">
            {TINT_PALETTE.map((item) => {
              const isSelected = selectedFurn.tintColor === item.color
              return (
                <button
                  key={item.name}
                  type="button"
                  onClick={() => handleSelectColor(item.color)}
                  className={`w-7 h-7 rounded-[6px] border flex items-center justify-center ${
                    isSelected
                      ? 'border-lira-accent ring-2 ring-lira-accent/50'
                      : 'border-lira-rule hover:border-lira-ink'
                  }`}
                  style={{
                    backgroundColor: item.color || '#1e162b',
                    backgroundImage: item.color
                      ? undefined
                      : 'repeating-conic-gradient(#1e162b 0% 25%, #100c18 0% 50%) 50% / 8px 8px',
                  }}
                  title={item.name}
                >
                  {isSelected && <Check className="w-3.5 h-3.5 text-white" />}
                </button>
              )
            })}
          </div>
        </div>
      )}

      <div className="bg-lira-panel px-4 py-2.5 rounded-[12px] border border-dashed border-lira-rule flex items-center gap-3">
        <div className="flex items-center gap-2 pr-3 border-r border-dashed border-lira-rule/60">
          <div
            className="w-3.5 h-3.5 rounded-[4px] border border-lira-rule shrink-0"
            style={{
              backgroundColor: selectedFurn.tintColor || furnDef?.iconColor || '#d1b5ff',
            }}
          />
          <span className="text-xs font-mono font-bold text-lira-ink max-w-[140px] truncate">{furnName}</span>
          {isHouse && isLocalOwner && (
            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-[4px] bg-lira-online/15 border border-lira-online/40 text-lira-online text-[10px] font-bold shrink-0">
              <Crown className="w-2.5 h-2.5" />
              <span>Sua casa</span>
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={handleStartMove}
          className={`px-3 py-1.5 rounded-[8px] text-xs font-mono font-bold flex items-center gap-1.5 transition-colors ${
            isMovingFurniture
              ? 'bg-lira-amber text-lira-ground'
              : 'bg-lira-accent hover:bg-lira-ink text-lira-ground'
          }`}
          title="Arraste a mobília diretamente pelo mapa para movê-la"
        >
          <Move className="w-3.5 h-3.5" />
          <span>{isMovingFurniture ? 'Arraste no mapa' : 'Mover'}</span>
        </button>

        <button
          type="button"
          onClick={handleRotate}
          className="px-3 py-1.5 rounded-[8px] bg-lira-surface hover:border-lira-accent text-lira-ink border border-lira-rule text-xs font-mono font-bold flex items-center gap-1.5 transition-colors"
          title="Girar mobília (tecla R) — Alterna entre as 4 direções"
        >
          <RotateCw className="w-3.5 h-3.5 text-lira-amber" />
          <span>Girar <span className="text-lira-amber font-mono text-[11px]">({dirBadge.icon} {dirBadge.label})</span></span>
        </button>

        {isHouse && (
          <>
            <button
              type="button"
              onClick={() => {
                setSelectedPlacedFurnitureId(null)
                setShowHousePanel(false)
                enterHouse(selectedFurn.id)
              }}
              className="px-3 py-1.5 rounded-[8px] bg-lira-online hover:bg-lira-ink text-lira-ground text-xs font-mono font-bold flex items-center gap-1.5 transition-colors"
              title="Entrar nesta casa para decorar ou ajustar o espaço interno"
            >
              <DoorOpen className="w-3.5 h-3.5" />
              <span>Entrar no Interior</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setShowHousePanel(!showHousePanel)
                setShowColorPalette(false)
                setShowLightPanel(false)
              }}
              className={`px-3 py-1.5 rounded-[8px] text-xs font-mono font-bold flex items-center gap-1.5 transition-colors border ${
                showHousePanel
                  ? 'bg-lira-amber text-lira-ground border-lira-amber'
                  : 'bg-lira-surface hover:border-lira-amber text-lira-amber border-lira-rule'
              }`}
              title="Definir nome e tamanho customizado do interior da casa"
            >
              <Home className="w-3.5 h-3.5" />
              <span>Configurar Casa</span>
            </button>
          </>
        )}

        {!isHouse && (
          <button
            type="button"
            onClick={() => {
              setShowColorPalette(!showColorPalette)
              setShowLightPanel(false)
              setShowHousePanel(false)
            }}
            className={`px-3 py-1.5 rounded-[8px] text-xs font-mono font-bold flex items-center gap-1.5 transition-colors border ${
              showColorPalette
                ? 'bg-lira-online text-lira-ground border-lira-online'
                : 'bg-lira-surface hover:border-lira-accent text-lira-ink border-lira-rule'
            }`}
            title="Trocar cor ou aplicar tom na mobília"
          >
            <Palette className="w-3.5 h-3.5 text-lira-online" />
            <span>Trocar de Cor</span>
          </button>
        )}

        <button
          type="button"
          onClick={() => {
            setShowLightPanel(!showLightPanel)
            setShowColorPalette(false)
            setShowHousePanel(false)
          }}
          className={`px-3 py-1.5 rounded-[8px] text-xs font-mono font-bold flex items-center gap-1.5 transition-colors border ${
            showLightPanel || effectiveLight.enabled
              ? 'bg-lira-amber text-lira-ground border-lira-amber'
              : 'bg-lira-surface hover:border-lira-amber text-lira-ink border-lira-rule'
          }`}
          title="Adicionar ou editar luz 2D emitida por esta mobília"
        >
          <Lightbulb className="w-3.5 h-3.5" />
          <span>Luz</span>
        </button>

        {customAsset && (
          <button
            type="button"
            onClick={() => {
              useCustomAssetsStore.getState().openEditModal(selectedFurn.defId, 'compose')
            }}
            className="px-3 py-1.5 rounded-[8px] bg-lira-surface hover:bg-lira-accent text-lira-accent hover:text-lira-ground border border-lira-rule text-xs font-mono font-bold flex items-center gap-1.5 transition-colors"
            title="Editar esta mobília no Estúdio de Criação"
          >
            <Pencil className="w-3.5 h-3.5" />
            <span>Editar</span>
          </button>
        )}

        <button
          type="button"
          onClick={handleDelete}
          className="px-3 py-1.5 rounded-[8px] bg-lira-error/15 hover:bg-lira-error text-lira-error hover:text-lira-ground border border-lira-error/40 text-xs font-mono font-bold flex items-center gap-1.5 transition-colors"
          title="Apagar esta mobília do mapa"
        >
          <Trash2 className="w-3.5 h-3.5" />
          <span>Apagar</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setSelectedPlacedFurnitureId(null)
            setIsMovingFurniture(false)
            setShowColorPalette(false)
            setShowLightPanel(false)
            setShowHousePanel(false)
          }}
          className="p-1.5 text-lira-muted hover:text-lira-ink rounded-[6px] hover:bg-lira-surface transition-colors ml-1"
          title="Fechar seleção"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
      {deleteConfirmModal}
    </div>
  )
}
