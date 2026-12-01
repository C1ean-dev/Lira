import { EditorHistoryControls } from './EditorHistoryControls'
import React, { useState, useMemo, useRef } from 'react'
import {
  Layers,
  Plus,
  X,
  Armchair,
  LayoutGrid,
  Square,
  Sparkles,
  ChevronDown,
  ChevronUp,
  Home,
  ArrowLeft,
  Crown,
} from 'lucide-react'
import { selectActiveMapData, useMapStore } from '../store/useMapStore'
import { useGameStore } from '../store/useGameStore'
import { useCustomAssetsStore } from '../store/useCustomAssetsStore'
import { WallType, FloorType } from '../types/map'
import { Direction } from '../types/game'
import { CustomAsset } from '../types/customAsset'
import { FURNITURE_CATALOG } from '../engine/Constants'
import {
  canPlayerEditHouse,
  getHouseOwner,
  isPlayerHouseOwner,
  preserveOtherOwnersHouses,
  resolveHouseOwnerDisplayName,
} from '../engine/houseOwnership'
import { exitHouse } from '../services/houseNavigation'
import { createEmptyWorkspace } from './templates'
import { broadcastRootMapSync } from './custom-element/houseOwnerControl'
import { PeerManager } from '../p2p/PeerManager'
import { ActiveItemSummary } from './palette/ActiveItemSummary'
import { FurnitureTab } from './palette/tabs/FurnitureTab'
import { FloorsTab } from './palette/tabs/FloorsTab'
import { ZonesTab } from './palette/tabs/ZonesTab'
import { HousesTab, type HousePaletteItem } from './palette/tabs/HousesTab'
import { PaletteFooterActions } from './palette/PaletteFooterActions'
import { ConfirmModal } from '../components/ConfirmModal'
import { AvatarSpritesheetSlicerModal } from '../components/avatar-customizer/AvatarSpritesheetSlicerModal'
import { AtlasImportModal } from '../components/avatar-customizer/AtlasImportModal'
import { AtlasExportModal } from '../components/avatar-customizer/AtlasExportModal'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../components/ui/Tabs'

export const AssetPalette: React.FC = () => {
  const activeMap = useMapStore(selectActiveMapData)
  const {
    isEditorOpen,
    setEditorOpen,
    activeTool,
    setActiveTool,
    selectedFurnitureDefId,
    setSelectedFurnitureDefId,
    selectedFloor,
    setSelectedFloor,
    selectedWall,
    setSelectedWall,
    mapData,
    activeHouseId,
    zoneDraft,
    setZoneDraft,
    removeZone,
    removeFurnitureByDefId,
    replaceFloorGlobally,
    eraserTarget,
    setEraserTarget,
  } = useMapStore()

  const {
    customAssets,
    customCategories,
    addCategory,
    setCustomModalOpen,
    openCreateModal,
    deleteCustomAsset,
    addCustomAsset,
    updateCustomAsset,
    syncAllAssetsToDisk,
    openEditModal,
    getAllCategories,
  } = useCustomAssetsStore()

  const categories = getAllCategories()
  const [activeTab, setActiveTab] = useState<'furniture' | 'floors' | 'zones' | 'houses'>('furniture')
  const [furnitureCategory, setFurnitureCategory] = useState<string>(() => categories[0] || 'Geral')
  const [isCollapsed, setIsCollapsed] = useState(false)

  const directSlicerInputRef = useRef<HTMLInputElement | null>(null)
  const [slicerCategory, setSlicerCategory] = useState<'furniture' | 'floor' | 'wall'>('furniture')
  const [slicerImageSrc, setSlicerImageSrc] = useState<string | null>(null)
  const [slicerImageName, setSlicerImageName] = useState<string>('')
  const [editingSlicerAsset, setEditingSlicerAsset] = useState<CustomAsset | null>(null)
  const [isDirectSlicerOpen, setIsDirectSlicerOpen] = useState(false)

  const [atlasImportModal, setAtlasImportModal] = useState<{
    isOpen: boolean
    category: 'furniture' | 'floor' | 'wall'
  }>({
    isOpen: false,
    category: 'furniture',
  })

  const [atlasExportModal, setAtlasExportModal] = useState<{
    isOpen: boolean
    category: 'furniture' | 'floor' | 'wall'
  }>({
    isOpen: false,
    category: 'furniture',
  })

  const baseFloors: { id: FloorType | string; name: string; isCustom?: boolean }[] = [
    { id: 'wood_parquet', name: 'Piso Padrão (Madeira)' },
  ]
  const customFloors = customAssets
    .filter((a) => a.type === 'floor')
    .map((a) => ({
      id: a.id,
      name: `✨ ${a.name}`,
      isCustom: true,
      width: a.width || 1,
      height: a.height || 1,
      updatedAt: a.updatedAt,
    }))
  const floors = [...customFloors, ...baseFloors]

  const baseWalls: { id: WallType | string; name: string; isCustom?: boolean; updatedAt?: number }[] = [
    { id: 'drywall_white', name: 'Parede Padrão (Drywall)' },
  ]
  const customWalls = customAssets
    .filter((a) => a.type === 'wall')
    .map((a) => ({ id: a.id, name: `✨ ${a.name}`, isCustom: true, updatedAt: a.updatedAt }))
  const walls = [...customWalls, ...baseWalls]

  const allHouses: HousePaletteItem[] = customAssets
    .filter((a): a is CustomAsset & { houseShell: NonNullable<CustomAsset['houseShell']> } =>
      a.type === 'furniture' && Boolean(a.houseShell)
    )
    .map((a) => ({
      id: a.id,
      name: a.name,
      width: a.width,
      height: a.height,
      houseShell: a.houseShell,
      isCustom: true,
      iconColor: a.iconColor || '#f59e0b',
      updatedAt: a.updatedAt,
    }))

  const customFurnitureDefs = customAssets
    .filter((a) => a.type === 'furniture' && !a.houseShell)
    .map((a) => ({
      id: a.id,
      name: a.name,
      category: a.category || 'Geral',
      width: a.width,
      height: a.height,
      isObstacle: a.isObstacle,
      spriteKey: a.id,
      iconColor: a.iconColor || '#e03131',
      light: a.light,
      isCustom: true,
      updatedAt: a.updatedAt,
    }))
  const allFurniture = [...customFurnitureDefs, ...FURNITURE_CATALOG]
  const activeInterior = activeHouseId ? mapData.houseInteriors?.[activeHouseId] ?? null : null

  const furnitureCategories = categories.filter(
    (cat) =>
      cat === 'Todos' ||
      cat === 'Customizados' ||
      cat === 'Geral' ||
      allFurniture.some((f) => f.category === cat)
  )
  const effectiveCategory = furnitureCategories.includes(furnitureCategory)
    ? furnitureCategory
    : (furnitureCategories[0] || 'Geral')

  const filteredFurniture = useMemo(() => {
    if (effectiveCategory === 'Todos') return allFurniture
    if (effectiveCategory === 'Customizados') return allFurniture.filter((f) => (f as any).isCustom)
    return allFurniture.filter((f) => f.category === effectiveCategory)
  }, [allFurniture, effectiveCategory])

  const localPlayer = useGameStore((s) => s.localPlayer)
  const remotePlayers = useGameStore((s) => s.remotePlayers)
  const friendProfiles = useGameStore((s) => s.friendProfiles)
  const canEditActiveHouse = !activeHouseId || canPlayerEditHouse(mapData, activeHouseId, localPlayer)

  const [isResetConfirmOpen, setIsResetConfirmOpen] = useState(false)

  if (!isEditorOpen || !canEditActiveHouse) return null

  const handleDeleteZone = (id: string) => {
    removeZone(id)
    PeerManager.getInstance().sendMapEdit('remove_zone', { id })
  }

  const handleConfirmReset = () => {
    setIsResetConfirmOpen(false)
    if (activeHouseId) {
      if (!canEditActiveHouse) return
      useMapStore.getState().resetActiveHouseInterior()
      broadcastRootMapSync()
      return
    }
    const emptyMap = preserveOtherOwnersHouses(mapData, createEmptyWorkspace(), localPlayer)
    useMapStore.getState().setMapData(emptyMap, true)
    broadcastRootMapSync()
  }

  const handleResetWorkspace = () => {
    setIsResetConfirmOpen(true)
  }

  const openStudioForCreate = (type: 'furniture' | 'floor' | 'wall') => {
    const category = effectiveCategory !== 'Todos' && effectiveCategory !== 'Customizados' ? effectiveCategory : 'Geral'
    openCreateModal('draw', category, type)
  }

  const openStudioForEdit = (id: string, _type: 'furniture' | 'floor' | 'wall') => {
    openEditModal(id, 'draw')
  }

  const handleOpenSlicer = (cat: 'furniture' | 'floor' | 'wall', assetId?: string) => {
    setSlicerCategory(cat)
    if (assetId) {
      const asset = customAssets.find((a) => a.id === assetId)
      if (asset) {
        const preview =
          asset.sourceImageSrc ||
          (typeof asset.directionalFrames?.down === 'string'
            ? asset.directionalFrames.down
            : asset.directionalFrames?.down?.[0]) ||
          asset.frames?.[0] ||
          asset.thumbnail ||
          ''
        setEditingSlicerAsset(asset)
        setSlicerImageSrc(preview)
        setSlicerImageName(asset.sourceFileName || asset.name || `${cat}.png`)
        setIsDirectSlicerOpen(true)
        return
      }
    }
    setEditingSlicerAsset(null)
    directSlicerInputRef.current?.click()
  }

  const handleSlicerFileSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    const reader = new FileReader()
    reader.onload = (evt) => {
      const result = evt.target?.result as string
      if (result) {
        setSlicerImageSrc(result)
        setSlicerImageName(file.name)
        setIsDirectSlicerOpen(true)
      }
    }
    reader.readAsDataURL(file)
  }

  const handleOpenAtlasImport = (cat: 'furniture' | 'floor' | 'wall') => {
    setAtlasImportModal({
      isOpen: true,
      category: cat,
    })
  }

  const handleExportAtlas = (cat: 'furniture' | 'floor' | 'wall') => {
    setAtlasExportModal({
      isOpen: true,
      category: cat,
    })
  }

  const handleSlicerSaveComplete = (createdAssets: CustomAsset[]) => {
    syncAllAssetsToDisk()
    if (createdAssets && createdAssets.length > 0) {
      const last = createdAssets[createdAssets.length - 1]
      if (slicerCategory === 'furniture') {
        setSelectedFurnitureDefId(last.id)
        setActiveTool('place_furniture')
      } else if (slicerCategory === 'floor') {
        setSelectedFloor(last.id as any)
        setActiveTool('paint_floor')
      } else if (slicerCategory === 'wall') {
        setZoneDraft({ ...zoneDraft, wallType: last.id, hasWalls: true })
      }
    }
  }

  const currentFloor = floors.find((f) => f.id === selectedFloor)
  const currentWall = walls.find((w) => w.id === selectedWall)
  const currentFurniture = [...allFurniture, ...allHouses].find((f) => f.id === selectedFurnitureDefId)

  const handleTabChange = (nextTab: 'furniture' | 'floors' | 'zones' | 'houses') => {
    setActiveTab(nextTab)
    if (nextTab === 'furniture') {
      setActiveTool(activeTool === 'eraser' ? 'eraser' : 'place_furniture')
      if (activeTool === 'eraser') setEraserTarget('furniture')
    } else if (nextTab === 'floors') {
      if (activeTool === 'eraser') setEraserTarget('floor')
      else setActiveTool('paint_floor')
    } else if (nextTab === 'zones') {
      if (activeTool === 'eraser') setEraserTarget('zone')
      else setActiveTool('draw_zone')
    } else {
      if (activeTool === 'eraser') setEraserTarget('furniture')
      else setActiveTool(activeHouseId ? 'select' : 'place_furniture')
    }
  }

  const handleActiveTabPress = (event: React.MouseEvent | React.KeyboardEvent) => {
    const target = event.target
    if (!(target instanceof Element) || !target.closest('[role="tab"][aria-selected="true"]')) return

    const isActivation = 'button' in event
      ? event.button === 0 && !event.ctrlKey
      : event.key === 'Enter' || event.key === ' '
    if (isActivation) handleTabChange(activeTab)
  }

  return (
    <>
      <input
        ref={directSlicerInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/gif"
        className="hidden"
        onChange={handleSlicerFileSelected}
      />

      <div
        className={`absolute top-3 sm:top-4 right-2 left-2 sm:left-auto sm:right-4 w-auto sm:w-[380px] max-w-sm sm:max-w-md bg-lira-panel border border-dashed border-lira-rule rounded-[12px] z-40 overflow-hidden flex flex-col font-mono text-lira-ink ${
          isCollapsed ? 'max-h-none' : 'max-h-[52vh] sm:max-h-[calc(100vh-32px)]'
        } select-none`}
      >
        <div className="flex items-center justify-between px-3 sm:px-4 py-2 sm:py-3 border-b border-dashed border-lira-rule/60 bg-lira-sidebar">
          <div className="flex items-center gap-1.5 sm:gap-2">
            <Layers className="w-4 h-4 sm:w-5 sm:h-5 text-lira-accent" />
            <span className="font-display font-bold text-xs sm:text-sm text-lira-accent">
              {activeInterior ? 'Editor de Casa' : 'Editor de Espaço'}
            </span>
          </div>
          <div className="flex items-center gap-1 sm:gap-1.5">
            <EditorHistoryControls />
            <button
              onClick={() => {
                if (activeTab === 'houses') {
                  openCreateModal('compose', 'Casas', 'furniture', true)
                } else {
                  openStudioForCreate(
                    activeTab === 'furniture' ? 'furniture' : activeTab === 'floors' ? 'floor' : 'wall'
                  )
                }
              }}
              className="flex items-center gap-1 px-2 py-1 rounded-[6px] bg-lira-accent hover:bg-lira-ink text-lira-ground font-mono font-bold text-[11px] sm:text-xs transition-colors border border-lira-accent cursor-pointer"
              title="Criar novo elemento no Estúdio Pixel Art"
            >
              <Plus className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
              <span>Criar</span>
            </button>
            <button
              onClick={() => setIsCollapsed(!isCollapsed)}
              className="p-1 rounded-[6px] hover:bg-lira-surface text-lira-muted hover:text-lira-ink transition-colors"
              title={isCollapsed ? 'Expandir painel de ferramentas' : 'Recolher painel para visualizar o mapa'}
            >
              {isCollapsed ? <ChevronDown className="w-4 h-4" /> : <ChevronUp className="w-4 h-4" />}
            </button>
            <button
              onClick={() => setEditorOpen(false)}
              className="p-1 rounded-[6px] hover:bg-lira-surface text-lira-muted hover:text-lira-ink transition-colors"
              title="Fechar editor"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {activeInterior && (() => {
          const activeOwner = activeHouseId ? getHouseOwner(mapData, activeHouseId) : null
          const activeIsLocalOwner = Boolean(activeOwner && isPlayerHouseOwner(activeOwner.ownerId, localPlayer))
          const activeOwnerName = activeOwner
            ? resolveHouseOwnerDisplayName(activeOwner, localPlayer, remotePlayers, friendProfiles)
            : ''
          return (
          <div className="px-3 py-2 bg-lira-amber/10 border-b border-dashed border-lira-amber/40 flex items-center justify-between gap-2 text-[11px] font-mono">
            <div className="flex items-center gap-1.5 min-w-0 text-lira-amber font-bold">
              <Home className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">{activeInterior.name} ({activeInterior.width}×{activeInterior.height})</span>
              {activeOwner && (
                <span
                  className={`inline-flex items-center gap-1 px-1.5 py-0.2 rounded-[4px] border text-[9px] font-bold shrink-0 ${
                    activeIsLocalOwner
                      ? 'bg-lira-online/15 text-lira-online border-lira-online/40'
                      : 'bg-lira-amber/15 text-lira-amber border-lira-amber/40'
                  }`}
                >
                  <Crown className="w-2.5 h-2.5 shrink-0" />
                  <span>{activeIsLocalOwner ? 'Sua casa' : activeOwnerName}</span>
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={() => exitHouse()}
              className="px-2 py-1 rounded-[6px] bg-lira-surface hover:bg-lira-amber text-lira-amber hover:text-lira-ground border border-lira-amber/50 text-[10px] font-bold flex items-center gap-1 shrink-0 transition-colors"
            >
              <ArrowLeft className="w-3 h-3" />
              <span>Voltar ao Mapa</span>
            </button>
          </div>
          )
        })()}
        <ActiveItemSummary
          activeTool={activeTool}
          zoneDraft={zoneDraft}
          currentFloor={currentFloor}
          currentWall={currentWall}
          currentFurniture={currentFurniture}
          selectedFloor={selectedFloor}
          selectedWall={selectedWall}
          selectedFurnitureDefId={selectedFurnitureDefId}
        />

        {!isCollapsed && (
          <>
            <Tabs
              value={activeTab}
              onValueChange={(v) => handleTabChange(v as 'furniture' | 'floors' | 'zones' | 'houses')}
              className="flex flex-col flex-1 min-h-0 overflow-hidden"
            >
              <TabsList
                onMouseDownCapture={handleActiveTabPress}
                onKeyDownCapture={handleActiveTabPress}
                className="grid grid-cols-4 p-1.5 gap-1 bg-lira-sidebar border-0 border-b border-dashed border-lira-rule/60 rounded-none h-auto shrink-0"
              >
                <TabsTrigger
                  value="furniture"
                  className="flex flex-col items-center py-2 px-1 rounded-[8px] text-xs font-mono font-bold transition-colors border border-transparent text-lira-muted hover:text-lira-ink hover:bg-lira-surface data-[state=active]:bg-lira-accent data-[state=active]:text-lira-ground data-[state=active]:border-lira-accent"
                >
                  <Armchair className="w-4 h-4 mb-1" />
                  Mobília
                </TabsTrigger>

                <TabsTrigger
                  value="floors"
                  className="flex flex-col items-center py-2 px-1 rounded-[8px] text-xs font-mono font-bold transition-colors border border-transparent text-lira-muted hover:text-lira-ink hover:bg-lira-surface data-[state=active]:bg-lira-accent data-[state=active]:text-lira-ground data-[state=active]:border-lira-accent"
                >
                  <LayoutGrid className="w-4 h-4 mb-1" />
                  Pisos
                </TabsTrigger>

                <TabsTrigger
                  value="zones"
                  className="flex flex-col items-center py-2 px-1 rounded-[8px] text-xs font-mono font-bold transition-colors border border-transparent text-lira-muted hover:text-lira-ink hover:bg-lira-surface data-[state=active]:bg-lira-accent data-[state=active]:text-lira-ground data-[state=active]:border-lira-accent"
                >
                  <Square className="w-4 h-4 mb-1" />
                  Zonas
                </TabsTrigger>

                <TabsTrigger
                  value="houses"
                  className="flex flex-col items-center py-2 px-1 rounded-[8px] text-xs font-mono font-bold transition-colors border border-transparent text-lira-muted hover:text-lira-amber hover:bg-lira-surface data-[state=active]:bg-lira-amber data-[state=active]:text-lira-ground data-[state=active]:border-lira-amber"
                >
                  <Home className="w-4 h-4 mb-1" />
                  Casas
                </TabsTrigger>
              </TabsList>

              <div className="p-2 sm:p-4 overflow-y-auto flex-1 space-y-3 sm:space-y-4">
                <TabsContent value="furniture" className="mt-0">
                  <FurnitureTab
                    categories={furnitureCategories}
                    furnitureCategory={effectiveCategory}
                    setFurnitureCategory={setFurnitureCategory}
                    addCategory={addCategory}
                    allFurniture={allFurniture}
                    filteredFurniture={filteredFurniture}
                    selectedFurnitureDefId={selectedFurnitureDefId}
                    setSelectedFurnitureDefId={setSelectedFurnitureDefId}
                    activeTool={activeTool}
                    setActiveTool={setActiveTool}
                    deleteCustomAsset={deleteCustomAsset}
                    openEditModal={openEditModal}
                    onDeleteFurniture={(defId) => {
                      removeFurnitureByDefId(defId)
                    }}
                    onOpenStudioCreate={() => openStudioForCreate('furniture')}
                    onOpenStudioEdit={(id) => openStudioForEdit(id, 'furniture')}
                    onOpenSlicer={(id) => handleOpenSlicer('furniture', id)}
                    onOpenAtlasImport={() => handleOpenAtlasImport('furniture')}
                    onExportAtlas={() => handleExportAtlas('furniture')}
                  />
                </TabsContent>

                <TabsContent value="houses" className="mt-0">
                  <HousesTab
                    houses={allHouses}
                    rootMapData={mapData}
                    activeHouseId={activeHouseId}
                    selectedFurnitureDefId={selectedFurnitureDefId}
                    setSelectedFurnitureDefId={setSelectedFurnitureDefId}
                    activeTool={activeTool}
                    setActiveTool={setActiveTool}
                    onOpenHouseCreate={() => openCreateModal('compose', 'Casas', 'furniture', true)}
                    onOpenHouseEdit={(id) => openEditModal(id, 'compose')}
                    onDeleteHouseAsset={(defId) => removeFurnitureByDefId(defId)}
                    deleteCustomAsset={deleteCustomAsset}
                    onOpenAtlasImport={() => handleOpenAtlasImport('furniture')}
                    onExportAtlas={() => handleExportAtlas('furniture')}
                  />
                </TabsContent>

                <TabsContent value="floors" className="mt-0">
                  <FloorsTab
                    floors={floors}
                    selectedFloor={selectedFloor}
                    setSelectedFloor={setSelectedFloor}
                    activeTool={activeTool}
                    setActiveTool={setActiveTool}
                    deleteCustomAsset={deleteCustomAsset}
                    openEditModal={openEditModal}
                    onDeleteFloor={(floorId) => {
                      replaceFloorGlobally(floorId, 'wood_parquet')
                    }}
                    onOpenStudioCreate={() => openStudioForCreate('floor')}
                    onOpenStudioEdit={(id) => openStudioForEdit(id, 'floor')}
                    onOpenSlicer={(id) => handleOpenSlicer('floor', id)}
                    onOpenAtlasImport={() => handleOpenAtlasImport('floor')}
                    onExportAtlas={() => handleExportAtlas('floor')}
                  />
                </TabsContent>

                <TabsContent value="zones" className="mt-0">
                  <ZonesTab
                    activeTool={activeTool}
                    setActiveTool={setActiveTool}
                    zoneDraft={zoneDraft}
                    setZoneDraft={setZoneDraft}
                    walls={walls}
                    mapData={activeMap}
                    handleDeleteZone={handleDeleteZone}
                    openEditModal={openEditModal}
                    deleteCustomAsset={deleteCustomAsset}
                    onOpenStudioCreate={() => openStudioForCreate('wall')}
                    onOpenStudioEdit={(id) => openStudioForEdit(id, 'wall')}
                    onOpenSlicer={(id) => handleOpenSlicer('wall', id)}
                    onOpenAtlasImport={() => handleOpenAtlasImport('wall')}
                    onExportAtlas={() => handleExportAtlas('wall')}
                  />
                </TabsContent>
              </div>
            </Tabs>

            <PaletteFooterActions
              activeTool={activeTool}
              setActiveTool={setActiveTool}
              onResetWorkspace={handleResetWorkspace}
            />
          </>
        )}
      </div>

      <ConfirmModal
        isOpen={isResetConfirmOpen}
        title={activeInterior ? `Limpar Interior: ${activeInterior.name}` : 'Limpar Espaço de Trabalho'}
        message={
          activeInterior
            ? 'Tem certeza que deseja limpar os móveis e divisórias internas desta casa? A casa continuará posicionada no mapa principal.'
            : 'Tem certeza que deseja limpar todo o mapa e começar um espaço em branco? Esta ação apagará todas as mobílias e divisórias atuais.'
        }
        confirmText="Limpar Tudo"
        confirmVariant="danger"
        onConfirm={handleConfirmReset}
        onCancel={() => setIsResetConfirmOpen(false)}
      />

      {isDirectSlicerOpen && slicerImageSrc && (
        <AvatarSpritesheetSlicerModal
          isOpen={isDirectSlicerOpen}
          onClose={() => {
            setIsDirectSlicerOpen(false)
            setEditingSlicerAsset(null)
            if (directSlicerInputRef.current) {
              directSlicerInputRef.current.value = ''
            }
          }}
          editingAsset={editingSlicerAsset}
          imageSrc={slicerImageSrc}
          imageFileName={slicerImageName || `${slicerCategory}.png`}
          category={slicerCategory}
          onSaveComplete={handleSlicerSaveComplete}
        />
      )}

      {atlasImportModal.isOpen && (
        <AtlasImportModal
          isOpen={atlasImportModal.isOpen}
          onClose={() => setAtlasImportModal((prev) => ({ ...prev, isOpen: false }))}
          category={atlasImportModal.category}
          onImportSuccess={() => {
            syncAllAssetsToDisk()
          }}
        />
      )}

      {atlasExportModal.isOpen && (
        <AtlasExportModal
          isOpen={atlasExportModal.isOpen}
          onClose={() => setAtlasExportModal((prev) => ({ ...prev, isOpen: false }))}
          category={atlasExportModal.category}
          customAssets={customAssets}
          initialSubCategory={atlasExportModal.category === 'furniture' ? effectiveCategory : undefined}
        />
      )}
    </>
  )
}
