import React, { useEffect, useId, useMemo, useRef, useState } from 'react'
import {
  AlertTriangle,
  ArrowRight,
  Box,
  CheckCircle2,
  GitBranch,
  Layers,
  RotateCcw,
  Search,
  Sparkles,
  ZoomIn,
  ZoomOut,
} from 'lucide-react'
import {
  DIGIMON_SPECIES,
  STARTER_DIGIMON_IDS,
  type DigimonAttribute,
  type DigimonSpecies,
  type DigimonStage,
} from '../../../services/bots/digimonCatalog'
import { STAT_KEYS, STAT_LABELS } from '../../../services/bots/digimonEvolution'
import {
  DIGIMON_ATTRIBUTE_ORDER,
  DIGIMON_STAGE_ORDER,
  GRAPH_NODE_WIDTH,
  buildDigimonSystemCatalogAndGraphs,
  getHighlightedEvolutionPath,
  layoutEvolutionGraph,
  matchesDigimonSearch,
  type DigimonEvolutionGraphIndex,
  type DigimonSystemEntry,
  type EvolutionEdgeKind,
} from '../../../services/bots/digimonEvolutionGraph'
import type { TamerProfile } from '../../../services/bots/digimonStore'
import { CustomDropdown, type DropdownOption } from '../../common/CustomDropdown'
import { Badge } from '../../ui/Badge'
import { Input } from '../../ui/Input'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../../ui/Tabs'
import { DigimonSprite } from './DigibotRpgHelpers'
import { DigimonVoxelStage } from './DigimonVoxelStage'
import { hasInteractiveVoxelModel } from './voxel/voxelRegistry'

export type DigimonGraphTab = 'graph' | 'catalog'

interface DigimonEvolutionGraphExplorerProps {
  initialTab?: DigimonGraphTab
  initialSpeciesId?: number
  tamer?: TamerProfile
  speciesList?: readonly DigimonSpecies[]
  checkHasVoxelModel?: (species: Pick<DigimonSpecies, 'imageSlug'>) => boolean
}

type CatalogStatusFilter =
  | 'all'
  | 'with_evo'
  | 'isolated'
  | 'voxel_3d'
  | 'no_voxel'
  | 'owned'
  | 'digidex'

const RARITY_LABEL: Record<DigimonSpecies['rarity'], string> = {
  common: 'Comum',
  uncommon: 'Incomum',
  rare: 'Raro',
  mega: 'Mega',
}

const MIN_ZOOM = 0.35
const MAX_ZOOM = 1.6
const BUTTON_ZOOM_STEP = 0.15
const WHEEL_ZOOM_STEP = 0.1
const RIGHT_MOUSE_BUTTON = 2
const RIGHT_MOUSE_BUTTON_MASK = 2

function clampZoom(value: number): number {
  return Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, Number(value.toFixed(2))))
}

const EDGE_KIND_STYLE: Record<
  EvolutionEdgeKind,
  { stroke: string; strokeActive: string; badgeVariant: 'default' | 'amber' | 'error'; label: string }
> = {
  standard: {
    stroke: '#64748b',
    strokeActive: '#38bdf8',
    badgeVariant: 'default',
    label: 'Padrão',
  },
  catalyst: {
    stroke: '#d97706',
    strokeActive: '#f59f00',
    badgeVariant: 'amber',
    label: 'Catalisador',
  },
  dark: {
    stroke: '#e11d48',
    strokeActive: '#fb7185',
    badgeVariant: 'error',
    label: 'Dark',
  },
}

function resolveDefaultSpeciesId(
  index: DigimonEvolutionGraphIndex,
  initialSpeciesId: number | undefined,
  tamer: TamerProfile | undefined
): number | undefined {
  if (initialSpeciesId !== undefined && index.entriesById.has(initialSpeciesId)) {
    return initialSpeciesId
  }
  const selectedUid = tamer?.selectedDigimonUid
  const activePartner = selectedUid
    ? tamer?.digimons.find((d) => d.uid === selectedUid)
    : tamer?.digimons[0]
  if (activePartner && index.entriesById.has(activePartner.speciesId)) {
    return activePartner.speciesId
  }
  for (const starterId of STARTER_DIGIMON_IDS) {
    if (index.entriesById.has(starterId)) return starterId
  }
  return index.entries[0]?.species.id
}

export const DigimonEvolutionGraphExplorer: React.FC<DigimonEvolutionGraphExplorerProps> = ({
  initialTab = 'graph',
  initialSpeciesId,
  tamer,
  speciesList = DIGIMON_SPECIES,
  checkHasVoxelModel = hasInteractiveVoxelModel,
}) => {
  const markerPrefix = useId().replace(/:/g, '_')

  const graphIndex = useMemo(
    () =>
      buildDigimonSystemCatalogAndGraphs({
        speciesList,
        hasVoxelModel: checkHasVoxelModel,
      }),
    [speciesList, checkHasVoxelModel]
  )

  const ownedSpeciesIds = useMemo(
    () => new Set<number>(tamer?.digimons.map((d) => d.speciesId) ?? []),
    [tamer]
  )
  const digidexSpeciesIds = useMemo(
    () => new Set<number>(tamer?.digidexIds ?? []),
    [tamer]
  )

  const defaultSpeciesId = useMemo(
    () => resolveDefaultSpeciesId(graphIndex, initialSpeciesId, tamer),
    [graphIndex, initialSpeciesId, tamer]
  )

  const [activeTab, setActiveTab] = useState<DigimonGraphTab>(initialTab)
  const [graphMode, setGraphMode] = useState<'lineage' | 'component'>('lineage')
  const [lineageFocusId, setLineageFocusId] = useState<number | undefined>(defaultSpeciesId)
  const [selectedSpeciesId, setSelectedSpeciesId] = useState<number | undefined>(defaultSpeciesId)
  const [hoveredSpeciesId, setHoveredSpeciesId] = useState<number | null>(null)
  const [zoom, setZoom] = useState(1)
  const [show3dPreview, setShow3dPreview] = useState(false)
  const [isPanning, setIsPanning] = useState(false)
  const graphCanvasRef = useRef<HTMLDivElement | null>(null)
  const panPointerRef = useRef<{ id: number; x: number; y: number } | null>(null)
  const suppressPanContextMenuRef = useRef(false)
  const pendingZoomAnchorRef = useRef<{
    worldX: number
    worldY: number
    cursorX: number
    cursorY: number
  } | null>(null)

  const [searchQuery, setSearchQuery] = useState('')
  const [stageFilter, setStageFilter] = useState<'all' | DigimonStage>('all')
  const [attributeFilter, setAttributeFilter] = useState<'all' | DigimonAttribute>('all')
  const [statusFilter, setStatusFilter] = useState<CatalogStatusFilter>('all')

  useEffect(() => {
    setShow3dPreview(false)
  }, [selectedSpeciesId])

  const selectedEntry: DigimonSystemEntry | undefined =
    (selectedSpeciesId !== undefined ? graphIndex.entriesById.get(selectedSpeciesId) : undefined) ??
    (lineageFocusId !== undefined ? graphIndex.entriesById.get(lineageFocusId) : undefined) ??
    graphIndex.entries[0]

  const activeLineageEntry =
    (lineageFocusId !== undefined ? graphIndex.entriesById.get(lineageFocusId) : undefined) ??
    selectedEntry

  const activeComponentId = activeLineageEntry?.componentId ?? graphIndex.components[0]?.id

  const graphLayout = useMemo(() => {
    return layoutEvolutionGraph(graphIndex, {
      mode: graphMode,
      focusSpeciesId: activeLineageEntry?.species.id,
      componentId: activeComponentId,
    })
  }, [graphIndex, graphMode, activeLineageEntry?.species.id, activeComponentId])

  const componentOptions = useMemo<DropdownOption<string>[]>(() => {
    return graphIndex.components.map((comp) => ({
      value: comp.id,
      label: comp.isIsolated
        ? `${comp.title} (sem evolução)`
        : `${comp.title} (${comp.speciesIds.length})`,
    }))
  }, [graphIndex.components])

  const quickSpeciesOptions = useMemo<DropdownOption<string>[]>(() => {
    return graphIndex.entries.map((entry) => ({
      value: String(entry.species.id),
      label: `#${String(entry.species.id).padStart(3, '0')} ${entry.species.name} (${entry.species.stage})`,
    }))
  }, [graphIndex.entries])

  const stageOptions = useMemo<DropdownOption<'all' | DigimonStage>[]>(() => {
    return [
      { value: 'all', label: `Todos estágios (${graphIndex.speciesCount})` },
      ...DIGIMON_STAGE_ORDER.map((stage) => ({
        value: stage,
        label: `${stage} (${graphIndex.stagesSummary[stage]})`,
      })),
    ]
  }, [graphIndex])

  const attributeOptions = useMemo<DropdownOption<'all' | DigimonAttribute>[]>(() => {
    return [
      { value: 'all', label: 'Todos atributos' },
      ...DIGIMON_ATTRIBUTE_ORDER.map((attr) => ({
        value: attr,
        label: `${attr} (${graphIndex.attributesSummary[attr]})`,
      })),
    ]
  }, [graphIndex])

  const statusOptions = useMemo<DropdownOption<CatalogStatusFilter>[]>(() => {
    const base: DropdownOption<CatalogStatusFilter>[] = [
      { value: 'all', label: `Todos (${graphIndex.speciesCount})` },
      { value: 'with_evo', label: `Com evolução (${graphIndex.withEvolutionsCount})` },
      { value: 'isolated', label: `Sem evolução (${graphIndex.isolatedCount})` },
      { value: 'voxel_3d', label: `Com Voxel 3D (${graphIndex.voxel3dCount})` },
    ]
    if (graphIndex.voxel3dCount < graphIndex.speciesCount) {
      base.push({
        value: 'no_voxel',
        label: `Sem Voxel 3D (${graphIndex.speciesCount - graphIndex.voxel3dCount})`,
      })
    }
    if (tamer) {
      base.push(
        { value: 'owned', label: `Na equipe (${ownedSpeciesIds.size})` },
        { value: 'digidex', label: `Na DigiDex (${digidexSpeciesIds.size})` }
      )
    }
    return base
  }, [graphIndex, tamer, ownedSpeciesIds.size, digidexSpeciesIds.size])

  const filteredCatalogEntries = useMemo(() => {
    return graphIndex.entries.filter((entry) => {
      if (stageFilter !== 'all' && entry.species.stage !== stageFilter) return false
      if (attributeFilter !== 'all' && entry.species.attribute !== attributeFilter) return false
      if (statusFilter === 'with_evo' && entry.isIsolated) return false
      if (statusFilter === 'isolated' && !entry.isIsolated) return false
      if (statusFilter === 'voxel_3d' && !entry.hasVoxel3d) return false
      if (statusFilter === 'no_voxel' && entry.hasVoxel3d) return false
      if (statusFilter === 'owned' && !ownedSpeciesIds.has(entry.species.id)) return false
      if (statusFilter === 'digidex' && !digidexSpeciesIds.has(entry.species.id)) return false
      return matchesDigimonSearch(entry, searchQuery)
    })
  }, [
    graphIndex.entries,
    stageFilter,
    attributeFilter,
    statusFilter,
    searchQuery,
    ownedSpeciesIds,
    digidexSpeciesIds,
  ])

  const hasActiveFilters =
    Boolean(searchQuery.trim()) ||
    stageFilter !== 'all' ||
    attributeFilter !== 'all' ||
    statusFilter !== 'all'

  const resetFilters = () => {
    setSearchQuery('')
    setStageFilter('all')
    setAttributeFilter('all')
    setStatusFilter('all')
  }

  const focusSpeciesInGraph = (speciesId: number, switchTab = false) => {
    setSelectedSpeciesId(speciesId)
    setLineageFocusId(speciesId)
    if (switchTab) {
      setGraphMode('lineage')
      setActiveTab('graph')
    }
  }

  const handleSelectComponent = (componentId: string) => {
    const comp = graphIndex.componentsById.get(componentId)
    if (!comp) return
    const nextFocusId = comp.rootSpeciesIds[0] ?? comp.speciesIds[0]
    if (nextFocusId !== undefined) {
      setLineageFocusId(nextFocusId)
      setSelectedSpeciesId(nextFocusId)
    }
  }

  const handleInspectNeighbor = (speciesId: number) => {
    setSelectedSpeciesId(speciesId)
    const inCurrentGraph = graphLayout?.nodes.some((n) => n.species.id === speciesId)
    if (!inCurrentGraph) {
      setLineageFocusId(speciesId)
    }
  }

  const activeHighlightId = hoveredSpeciesId ?? selectedEntry?.species.id ?? null

  const highlightedPath = useMemo(
    () => getHighlightedEvolutionPath(graphLayout, activeHighlightId),
    [graphLayout, activeHighlightId]
  )

  const startGraphPan = (event: React.PointerEvent<HTMLDivElement>) => {
    if (event.button !== RIGHT_MOUSE_BUTTON || !graphLayout || panPointerRef.current) return

    event.preventDefault()
    event.currentTarget.setPointerCapture(event.pointerId)
    panPointerRef.current = { id: event.pointerId, x: event.clientX, y: event.clientY }
    suppressPanContextMenuRef.current = true
    setIsPanning(true)
  }

  const endGraphPan = (event: React.PointerEvent<HTMLDivElement>) => {
    if (panPointerRef.current?.id !== event.pointerId) return

    panPointerRef.current = null
    setIsPanning(false)
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId)
    }
  }

  const moveGraphPan = (event: React.PointerEvent<HTMLDivElement>) => {
    const pointer = panPointerRef.current
    if (!pointer || pointer.id !== event.pointerId) return
    if (!(event.buttons & RIGHT_MOUSE_BUTTON_MASK)) {
      endGraphPan(event)
      return
    }

    const canvas = event.currentTarget
    canvas.scrollLeft += pointer.x - event.clientX
    canvas.scrollTop += pointer.y - event.clientY
    pointer.x = event.clientX
    pointer.y = event.clientY
  }

  useEffect(() => {
    if (activeTab !== 'graph') return

    const resetContextMenu = () => {
      suppressPanContextMenuRef.current = false
    }
    const handleContextMenu = (event: MouseEvent) => {
      if (!suppressPanContextMenuRef.current || event.button !== RIGHT_MOUSE_BUTTON) return
      event.preventDefault()
      resetContextMenu()
    }

    // The browser can dispatch contextmenu outside the canvas after pointerup.
    window.addEventListener('contextmenu', handleContextMenu, true)
    window.addEventListener('pointerdown', resetContextMenu, true)
    return () => {
      window.removeEventListener('contextmenu', handleContextMenu, true)
      window.removeEventListener('pointerdown', resetContextMenu, true)
      resetContextMenu()
    }
  }, [activeTab])

  useEffect(() => {
    const el = graphCanvasRef.current
    if (!el || activeTab !== 'graph' || !graphLayout) return

    const handleWheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return
      e.preventDefault()
      e.stopPropagation()
      if (e.deltaY === 0) return

      const rect = el.getBoundingClientRect()
      const cursorX = e.clientX - rect.left
      const cursorY = e.clientY - rect.top
      const delta = e.deltaY < 0 ? WHEEL_ZOOM_STEP : -WHEEL_ZOOM_STEP

      setZoom((prevZoom) => {
        const nextZoom = clampZoom(prevZoom + delta)
        if (nextZoom !== prevZoom) {
          pendingZoomAnchorRef.current = {
            worldX: (el.scrollLeft + cursorX) / prevZoom,
            worldY: (el.scrollTop + cursorY) / prevZoom,
            cursorX,
            cursorY,
          }
        }
        return nextZoom
      })
    }

    el.addEventListener('wheel', handleWheel, { passive: false })
    return () => el.removeEventListener('wheel', handleWheel)
  }, [activeTab, graphLayout])

  useEffect(() => {
    const anchor = pendingZoomAnchorRef.current
    const el = graphCanvasRef.current
    if (!anchor || !el) return
    pendingZoomAnchorRef.current = null
    el.scrollLeft = Math.max(0, anchor.worldX * zoom - anchor.cursorX)
    el.scrollTop = Math.max(0, anchor.worldY * zoom - anchor.cursorY)
  }, [zoom])

  const summaryBadges = (
    <div className="flex flex-wrap items-center gap-2">
      <Badge variant="amber" className="text-[10px]">
        {graphIndex.speciesCount} disponíveis
      </Badge>
      <Badge variant="online" className="text-[10px]">
        {graphIndex.voxel3dCount}/{graphIndex.speciesCount} Voxel 3D
      </Badge>
    </div>
  )

  const summaryContent = (
    <>
      <span>
        Verificado no sistema: {graphIndex.speciesCount} espécies •{' '}
        {graphIndex.connectedComponentsCount} teias/linhas ({graphIndex.totalRoutesCount} rotas) •{' '}
        {graphIndex.isolatedCount} sem evolução
        {tamer
          ? ` • ${digidexSpeciesIds.size}/${graphIndex.speciesCount} na sua DigiDex`
          : ''}
      </span>
      {graphIndex.unresolvedRoutes.length > 0 && (
        <span className="inline-flex items-center gap-1 text-lira-amber font-semibold">
          <AlertTriangle className="w-3 h-3" />
          {graphIndex.unresolvedRoutes.length} rota(s) aguardando espécie destino
        </span>
      )}
    </>
  )

  return (
    <div className="flex flex-1 min-h-0 flex-col gap-3">
      <div className="shrink-0 pb-2 border-b border-dashed border-lira-quiet space-y-1">
        {summaryBadges}
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] font-mono text-lira-muted leading-relaxed">
          {summaryContent}
        </p>
      </div>

        <Tabs
          value={activeTab}
          onValueChange={(v) => setActiveTab(v as DigimonGraphTab)}
          className="flex-1 min-h-0 flex flex-col"
        >
          <TabsList className="w-full sm:w-auto self-start shrink-0">
            <TabsTrigger value="graph" className="text-xs px-3 py-1">
              <GitBranch className="w-3.5 h-3.5 shrink-0" />
              <span>Grafos de Evolução</span>
            </TabsTrigger>
            <TabsTrigger value="catalog" className="text-xs px-3 py-1">
              <Layers className="w-3.5 h-3.5 shrink-0" />
              <span>Todos os Digimons ({graphIndex.speciesCount})</span>
            </TabsTrigger>
          </TabsList>

          {/* Tab 1: Interactive Evolution Graphs + Species Inspector */}
          <TabsContent
            value="graph"
            className="flex-1 min-h-0 flex flex-col lg:flex-row gap-3 data-[state=inactive]:hidden"
          >
            <div className="flex-1 min-w-0 min-h-0 flex flex-col gap-2">
              {/* Graph Toolbar */}
              <div className="rounded-lg border border-lira-quiet bg-lira-surface/60 p-2 flex flex-wrap items-center gap-2 shrink-0">
                <div className="min-w-[180px] flex-1 max-w-xs">
                  <CustomDropdown
                    value={activeComponentId ?? ''}
                    options={componentOptions}
                    onChange={handleSelectComponent}
                    labelPrefix="Grafo"
                    fullWidth
                    title="Selecionar grupo ou linha evolutiva"
                  />
                </div>
                <div className="min-w-[180px] flex-1 max-w-xs">
                  <CustomDropdown
                    value={selectedEntry ? String(selectedEntry.species.id) : ''}
                    options={quickSpeciesOptions}
                    onChange={(val) => {
                      const id = Number.parseInt(val, 10)
                      if (Number.isFinite(id)) focusSpeciesInGraph(id)
                    }}
                    labelPrefix="Digimon"
                    fullWidth
                    title="Ir direto para um Digimon"
                  />
                </div>

                <div
                  role="group"
                  aria-label="Escopo do grafo de evolução"
                  className="inline-flex items-center gap-0.5 rounded-md border border-lira-quiet bg-lira-ground p-0.5"
                >
                  <button
                    type="button"
                    aria-pressed={graphMode === 'lineage'}
                    onClick={() => setGraphMode('lineage')}
                    className={`px-2 py-1 rounded text-[10px] font-bold transition-colors ${
                      graphMode === 'lineage'
                        ? 'bg-lira-accent text-lira-ground'
                        : 'text-lira-muted hover:text-lira-ink'
                    }`}
                  >
                    Linhagem
                  </button>
                  <button
                    type="button"
                    aria-pressed={graphMode === 'component'}
                    onClick={() => setGraphMode('component')}
                    className={`px-2 py-1 rounded text-[10px] font-bold transition-colors ${
                      graphMode === 'component'
                        ? 'bg-lira-accent text-lira-ground'
                        : 'text-lira-muted hover:text-lira-ink'
                    }`}
                  >
                    Grupo Completo
                  </button>
                </div>

                <div className="inline-flex items-center gap-1 ml-auto">
                  <button
                    type="button"
                    aria-label="Diminuir zoom do grafo"
                    disabled={zoom <= MIN_ZOOM}
                    onClick={() => setZoom((z) => clampZoom(z - BUTTON_ZOOM_STEP))}
                    className="p-1.5 rounded border border-lira-rule bg-lira-surface text-lira-ink hover:border-lira-accent disabled:opacity-40"
                    title="Diminuir zoom (ou Ctrl + Scroll)"
                  >
                    <ZoomOut className="w-3.5 h-3.5" />
                  </button>
                  <span className="text-[10px] text-lira-muted tabular-nums w-10 text-center">
                    {Math.round(zoom * 100)}%
                  </span>
                  <button
                    type="button"
                    aria-label="Aumentar zoom do grafo"
                    disabled={zoom >= MAX_ZOOM}
                    onClick={() => setZoom((z) => clampZoom(z + BUTTON_ZOOM_STEP))}
                    className="p-1.5 rounded border border-lira-rule bg-lira-surface text-lira-ink hover:border-lira-accent disabled:opacity-40"
                    title="Aumentar zoom (ou Ctrl + Scroll)"
                  >
                    <ZoomIn className="w-3.5 h-3.5" />
                  </button>
                  {zoom !== 1 && (
                    <button
                      type="button"
                      aria-label="Resetar zoom do grafo"
                      onClick={() => setZoom(1)}
                      className="p-1.5 rounded border border-lira-rule bg-lira-surface text-lira-muted hover:text-lira-ink"
                      title="Zoom 100%"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>

              {/* Legend & Scope Status */}
              <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] text-lira-muted px-1 shrink-0">
                <div className="flex flex-wrap items-center gap-3">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-4 h-0.5 bg-sky-400 inline-block rounded" />
                    Padrão
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-4 h-0.5 bg-lira-amber inline-block rounded" />
                    Catalisador
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-4 h-0 border-t-2 border-dashed border-rose-400 inline-block" />
                    Dark Digivolution
                  </span>
                  <span className="text-lira-muted/80 hidden sm:inline">
                    • Ctrl + Scroll: zoom
                  </span>
                  {graphLayout && (
                    <span className="text-lira-muted/80 hidden sm:inline">
                      • Segure o botão direito e arraste
                    </span>
                  )}
                </div>
                {graphLayout && (
                  <span className="text-lira-ink font-semibold">
                    {graphLayout.nodes.length} nós • {graphLayout.edges.length} rotas
                    {graphLayout.isLineageSubset
                      ? ` (de ${graphLayout.component.speciesIds.length} no grupo)`
                      : ''}
                  </span>
                )}
              </div>

              {/* Graph Canvas */}
              <div
                ref={graphCanvasRef}
                data-testid="digimon-evolution-graph-canvas"
                onPointerDown={startGraphPan}
                onPointerMove={moveGraphPan}
                onPointerUp={endGraphPan}
                onPointerCancel={endGraphPan}
                onLostPointerCapture={endGraphPan}
                className={`flex-1 min-h-[240px] overflow-auto rounded-xl border border-dashed border-lira-rule bg-lira-ground/80 ${
                  isPanning ? 'cursor-grabbing select-none' : ''
                }`}
              >
                {graphLayout ? (
                  <div
                    className="relative"
                    style={{
                      width: Math.ceil(graphLayout.width * zoom),
                      height: Math.ceil(graphLayout.height * zoom),
                    }}
                  >
                    <div
                      className="relative origin-top-left"
                      style={{
                        width: graphLayout.width,
                        height: graphLayout.height,
                        transform: zoom !== 1 ? `scale(${zoom})` : undefined,
                      }}
                    >
                      {/* Stage Columns Headers */}
                      {graphLayout.columns.map((col) => (
                        <div
                          key={`col-${col.col}-${col.layer}`}
                          style={{ left: col.x, top: 10, width: GRAPH_NODE_WIDTH }}
                          className="absolute flex items-center justify-between px-2 py-0.5 rounded border border-lira-quiet bg-lira-panel/90 text-[10px] font-bold text-lira-muted"
                        >
                          <span className="truncate text-lira-ink">{col.label}</span>
                          <span className="text-[9px] tabular-nums">{col.nodeCount}</span>
                        </div>
                      ))}

                      {/* SVG Edges Layer */}
                      <svg
                        width={graphLayout.width}
                        height={graphLayout.height}
                        className="absolute inset-0 pointer-events-none"
                        aria-hidden="true"
                      >
                        <defs>
                          {(
                            [
                              ['standard', EDGE_KIND_STYLE.standard.stroke],
                              ['standard-active', EDGE_KIND_STYLE.standard.strokeActive],
                              ['catalyst', EDGE_KIND_STYLE.catalyst.stroke],
                              ['catalyst-active', EDGE_KIND_STYLE.catalyst.strokeActive],
                              ['dark', EDGE_KIND_STYLE.dark.stroke],
                              ['dark-active', EDGE_KIND_STYLE.dark.strokeActive],
                            ] as const
                          ).map(([key, color]) => (
                            <marker
                              key={key}
                              id={`${markerPrefix}-arrow-${key}`}
                              viewBox="0 0 10 10"
                              refX="8.5"
                              refY="5"
                              markerWidth="6"
                              markerHeight="6"
                              orient="auto-start-reverse"
                            >
                              <path d="M 0 1.5 L 8.5 5 L 0 8.5 z" fill={color} />
                            </marker>
                          ))}
                        </defs>

                        {graphLayout.edges.map(({ edge, sourceNode, targetNode, path }) => {
                          const isConnected = highlightedPath.highlightedEdgeIds.has(edge.id)
                          const isDimmed = activeHighlightId !== null && !isConnected
                          const style = EDGE_KIND_STYLE[edge.kind]
                          const stroke = isConnected ? style.strokeActive : style.stroke
                          const markerKey = isConnected ? `${edge.kind}-active` : edge.kind
                          return (
                            <path
                              key={edge.id}
                              data-testid={`graph-edge-${edge.id}`}
                              data-highlighted={isConnected ? 'true' : 'false'}
                              d={path}
                              fill="none"
                              stroke={stroke}
                              strokeWidth={isConnected ? 2.6 : 1.6}
                              strokeDasharray={edge.kind === 'dark' ? '6 3' : undefined}
                              strokeOpacity={isDimmed ? 0.16 : isConnected ? 1 : 0.7}
                              markerEnd={`url(#${markerPrefix}-arrow-${markerKey})`}
                            >
                              <title>{`${sourceNode.species.name} → ${targetNode.species.name} (${edge.hint})`}</title>
                            </path>
                          )
                        })}
                      </svg>

                      {/* Node Cards Layer */}
                      {graphLayout.nodes.map((node) => {
                        const sp = node.species
                        const isSelected = selectedEntry?.species.id === sp.id
                        const isOwned = ownedSpeciesIds.has(sp.id)
                        const isInDex = digidexSpeciesIds.has(sp.id)
                        const isOnPath = highlightedPath.highlightedNodeIds.has(sp.id)
                        const isDimmed =
                          activeHighlightId !== null && !isOnPath && !isSelected

                        return (
                          <button
                            key={sp.id}
                            type="button"
                            data-testid={`graph-node-${sp.id}`}
                            data-highlighted={isOnPath || isSelected ? 'true' : 'false'}
                            onClick={() => setSelectedSpeciesId(sp.id)}
                            onDoubleClick={() => focusSpeciesInGraph(sp.id)}
                            onMouseEnter={() => setHoveredSpeciesId(sp.id)}
                            onMouseLeave={() =>
                              setHoveredSpeciesId((curr) => (curr === sp.id ? null : curr))
                            }
                            style={{
                              left: node.x,
                              top: node.y,
                              width: node.width,
                              height: node.height,
                            }}
                            className={`absolute rounded-lg border p-1.5 flex items-center gap-2 text-left transition-all ${
                              isSelected
                                ? 'border-lira-amber bg-lira-surface ring-2 ring-lira-amber/60 shadow-md z-10'
                                : isOnPath
                                ? 'border-lira-accent bg-lira-surface ring-1 ring-lira-accent/45 z-10'
                                : node.isFocus
                                ? 'border-lira-accent/70 bg-lira-panel z-10'
                                : 'border-lira-quiet bg-lira-panel/95 hover:border-lira-accent'
                            } ${isDimmed ? 'opacity-40' : 'opacity-100'}`}
                          >
                            <DigimonSprite species={sp} size="sm" rareGlow={isOwned} />
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center justify-between gap-1">
                                <span className="text-[11px] font-bold text-lira-ink truncate">
                                  {sp.name}
                                </span>
                                <span className="text-[9px] text-lira-muted tabular-nums shrink-0">
                                  #{String(sp.id).padStart(3, '0')}
                                </span>
                              </div>
                              <div className="text-[9px] text-lira-muted truncate">
                                {sp.stage} • {sp.attribute}
                              </div>
                              <div className="flex items-center gap-1 mt-0.5 flex-wrap">
                                {node.entry.hasVoxel3d && (
                                  <span className="px-1 rounded bg-lira-accent/15 text-lira-accent text-[8px] font-bold">
                                    3D
                                  </span>
                                )}
                                {isOwned && (
                                  <span className="px-1 rounded bg-lira-online/15 text-lira-online text-[8px] font-bold">
                                    Equipe
                                  </span>
                                )}
                                {!isOwned && isInDex && (
                                  <span className="px-1 rounded bg-lira-amber/15 text-lira-amber text-[8px] font-bold">
                                    Dex
                                  </span>
                                )}
                              </div>
                            </div>
                          </button>
                        )
                      })}
                    </div>
                  </div>
                ) : (
                  <div className="h-full flex items-center justify-center text-xs text-lira-muted p-4">
                    Nenhum Digimon disponível no catálogo.
                  </div>
                )}
              </div>
            </div>

            {/* Right / Bottom Species Inspector Panel */}
            {selectedEntry && (
              <div
                data-testid="digimon-graph-inspector"
                className="w-full lg:w-80 max-h-[42%] lg:max-h-none shrink-0 overflow-y-auto rounded-xl border border-lira-rule bg-lira-surface/50 p-3 space-y-3"
              >
                <div className="flex items-start gap-2.5">
                  {show3dPreview && selectedEntry.hasVoxel3d ? (
                    <DigimonVoxelStage
                      species={selectedEntry.species}
                      size="md"
                      interactive
                      className="w-20 h-20 shrink-0"
                    />
                  ) : (
                    <DigimonSprite
                      species={selectedEntry.species}
                      size="md"
                      rareGlow={ownedSpeciesIds.has(selectedEntry.species.id)}
                      className="w-16 h-16 shrink-0"
                    />
                  )}
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-[10px] text-lira-muted font-bold tabular-nums">
                        #{String(selectedEntry.species.id).padStart(3, '0')}
                      </span>
                      <h4 className="font-display font-bold text-sm text-lira-ink truncate">
                        {selectedEntry.species.name}
                      </h4>
                    </div>
                    <div className="text-[10px] text-lira-muted">
                      {selectedEntry.species.stage} • {selectedEntry.species.attribute} •{' '}
                      {RARITY_LABEL[selectedEntry.species.rarity]}
                    </div>
                    {selectedEntry.species.aliases.length > 0 && (
                      <div className="text-[9px] text-lira-muted truncate">
                        Aliases: {selectedEntry.species.aliases.join(', ')}
                      </div>
                    )}
                    <div className="flex flex-wrap items-center gap-1 pt-0.5">
                      <Badge
                        variant={selectedEntry.hasVoxel3d ? 'default' : 'quiet'}
                        className="text-[9px] px-1.5 py-0"
                      >
                        {selectedEntry.hasVoxel3d ? 'Voxel 3D' : 'Sprite 2D'}
                      </Badge>
                      {ownedSpeciesIds.has(selectedEntry.species.id) && (
                        <Badge variant="online" className="text-[9px] px-1.5 py-0">
                          Na equipe
                        </Badge>
                      )}
                      {digidexSpeciesIds.has(selectedEntry.species.id) && (
                        <Badge variant="amber" className="text-[9px] px-1.5 py-0">
                          DigiDex
                        </Badge>
                      )}
                      {selectedEntry.hasVoxel3d && (
                        <button
                          type="button"
                          onClick={() => setShow3dPreview((prev) => !prev)}
                          className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded border border-lira-rule bg-lira-panel text-[9px] font-bold text-lira-accent hover:border-lira-accent"
                        >
                          <Box className="w-2.5 h-2.5" />
                          <span>{show3dPreview ? 'Ver 2D' : 'Girar 3D'}</span>
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                {selectedEntry.species.id !== activeLineageEntry?.species.id && (
                  <button
                    type="button"
                    onClick={() => focusSpeciesInGraph(selectedEntry.species.id, true)}
                    className="w-full px-2.5 py-1.5 rounded-lg border border-lira-accent/50 bg-lira-accent/15 text-[11px] font-bold text-lira-accent hover:bg-lira-accent hover:text-lira-ground transition-colors flex items-center justify-center gap-1.5"
                  >
                    <GitBranch className="w-3.5 h-3.5" />
                    <span>Focar linhagem de {selectedEntry.species.name}</span>
                  </button>
                )}

                {/* Base Stats */}
                <div className="grid grid-cols-6 gap-1">
                  {STAT_KEYS.map((statKey, idx) => (
                    <div
                      key={statKey}
                      className="rounded border border-lira-quiet bg-lira-ground/80 px-1 py-1 text-center"
                    >
                      <div className="text-[8px] text-lira-muted font-bold">
                        {STAT_LABELS[statKey]}
                      </div>
                      <div className="text-[10px] font-bold text-lira-ink tabular-nums">
                        {selectedEntry.species.baseStats[idx]}
                      </div>
                    </div>
                  ))}
                </div>

                {/* Incoming Pre-Evolutions */}
                <div className="space-y-1.5">
                  <div className="text-[10px] font-display font-bold uppercase tracking-wider text-lira-muted">
                    Origens ({selectedEntry.incomingRoutes.length})
                  </div>
                  {selectedEntry.incomingRoutes.length === 0 ? (
                    <div className="text-[10px] text-lira-muted rounded-lg border border-dashed border-lira-quiet p-2">
                      Espécie inicial de linha (sem pré-evolução cadastrada).
                    </div>
                  ) : (
                    <div className="space-y-1">
                      {selectedEntry.incomingRoutes.map((link) => {
                        const sourceEntry = graphIndex.entriesById.get(link.sourceId)
                        if (!sourceEntry) return null
                        return (
                          <button
                            key={`in-${link.sourceId}`}
                            type="button"
                            onClick={() => handleInspectNeighbor(link.sourceId)}
                            className="w-full rounded-lg border border-lira-quiet bg-lira-panel/80 hover:border-lira-accent p-1.5 flex items-center gap-2 text-left transition-colors"
                          >
                            <DigimonSprite species={sourceEntry.species} size="sm" />
                            <div className="min-w-0 flex-1">
                              <div className="text-[11px] font-bold text-lira-ink truncate">
                                {sourceEntry.species.name}{' '}
                                <span className="text-[9px] text-lira-muted font-normal">
                                  ({sourceEntry.species.stage})
                                </span>
                              </div>
                              <div className="text-[9px] text-lira-muted truncate">{link.hint}</div>
                            </div>
                            <ArrowRight className="w-3 h-3 text-lira-muted shrink-0" />
                          </button>
                        )
                      })}
                    </div>
                  )}
                </div>

                {/* Outgoing Evolutions */}
                <div className="space-y-1.5">
                  <div className="text-[10px] font-display font-bold uppercase tracking-wider text-lira-accent">
                    Próximas Evoluções ({selectedEntry.outgoingRoutes.length})
                  </div>
                  {selectedEntry.outgoingRoutes.length === 0 ? (
                    <div className="text-[10px] text-lira-muted rounded-lg border border-dashed border-lira-quiet p-2">
                      {selectedEntry.isIsolated
                        ? 'Esta espécie ainda não possui grafo de evolução cadastrado no sistema.'
                        : 'Estágio final desta rota no catálogo atual.'}
                    </div>
                  ) : (
                    <div className="space-y-1">
                      {selectedEntry.outgoingRoutes.map((edge) => {
                        const targetEntry = graphIndex.entriesById.get(edge.targetId)
                        if (!targetEntry) return null
                        const kindStyle = EDGE_KIND_STYLE[edge.kind]
                        return (
                          <button
                            key={`out-${edge.targetId}`}
                            type="button"
                            onClick={() => handleInspectNeighbor(edge.targetId)}
                            className="w-full rounded-lg border border-lira-quiet bg-lira-panel/80 hover:border-lira-accent p-1.5 flex items-center gap-2 text-left transition-colors"
                          >
                            <DigimonSprite species={targetEntry.species} size="sm" />
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-1 flex-wrap">
                                <span className="text-[11px] font-bold text-lira-ink truncate">
                                  {targetEntry.species.name}
                                </span>
                                <span className="text-[9px] text-lira-muted">
                                  ({targetEntry.species.stage})
                                </span>
                                {edge.kind !== 'standard' && (
                                  <Badge
                                    variant={kindStyle.badgeVariant}
                                    className="text-[8px] px-1 py-0"
                                  >
                                    {kindStyle.label}
                                  </Badge>
                                )}
                              </div>
                              <div className="text-[9px] text-lira-muted truncate">{edge.hint}</div>
                            </div>
                          </button>
                        )
                      })}
                    </div>
                  )}
                </div>
              </div>
            )}
          </TabsContent>

          {/* Tab 2: Full Searchable & Filterable Catalog of All Available Digimons */}
          <TabsContent
            value="catalog"
            className="flex-1 min-h-0 flex flex-col gap-2.5 data-[state=inactive]:hidden"
          >
            <div
              className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 shrink-0"
            >
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-lira-muted absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <Input
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Buscar nome, alias ou #ID..."
                  aria-label="Buscar Digimon"
                  className="pl-8 h-8 text-[11px]"
                />
              </div>
              <CustomDropdown
                value={stageFilter}
                options={stageOptions}
                onChange={setStageFilter}
                labelPrefix="Estágio"
                fullWidth
              />
              <CustomDropdown
                value={attributeFilter}
                options={attributeOptions}
                onChange={setAttributeFilter}
                labelPrefix="Atributo"
                fullWidth
              />
              <CustomDropdown
                value={statusFilter}
                options={statusOptions}
                onChange={setStatusFilter}
                labelPrefix="Status"
                fullWidth
              />
            </div>

            <div className="flex items-center justify-between gap-2 text-[11px] text-lira-muted shrink-0">
              <span>
                Mostrando <strong className="text-lira-ink">{filteredCatalogEntries.length}</strong> de{' '}
                <strong className="text-lira-ink">{graphIndex.speciesCount}</strong> Digimons disponíveis
              </span>
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="px-2 py-0.5 rounded border border-lira-rule bg-lira-surface text-[10px] font-semibold text-lira-ink hover:border-lira-accent"
                >
                  Limpar filtros
                </button>
              )}
            </div>

            <div
              data-testid="digimon-catalog-grid"
              className="flex-1 min-h-0 overflow-y-auto pr-1"
            >
              {filteredCatalogEntries.length === 0 ? (
                <div className="rounded-xl border border-dashed border-lira-quiet p-6 text-center text-xs text-lira-muted">
                  Nenhum Digimon encontrado para os filtros atuais.
                </div>
              ) : (
                <div
                  className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2"
                >
                  {filteredCatalogEntries.map((entry) => {
                    const sp = entry.species
                    const isOwned = ownedSpeciesIds.has(sp.id)
                    const isInDex = digidexSpeciesIds.has(sp.id)
                    const [hp, atk, def, , , spe] = sp.baseStats
                    const nextNames = entry.outgoingRoutes
                      .slice(0, 2)
                      .map((e) => graphIndex.entriesById.get(e.targetId)?.species.name)
                      .filter(Boolean)
                    const prevNames = entry.incomingRoutes
                      .slice(0, 2)
                      .map((l) => graphIndex.entriesById.get(l.sourceId)?.species.name)
                      .filter(Boolean)

                    return (
                      <div
                        key={sp.id}
                        data-testid={`catalog-card-${sp.id}`}
                        className="rounded-xl border border-lira-quiet bg-lira-surface/65 hover:border-lira-accent/70 p-2.5 flex flex-col justify-between gap-2 transition-colors"
                      >
                        <div className="flex items-start gap-2.5">
                          <DigimonSprite species={sp} size="md" rareGlow={isOwned} />
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-1">
                              <span className="font-display font-bold text-xs text-lira-ink truncate">
                                {sp.name}
                              </span>
                              <span className="text-[9px] text-lira-muted tabular-nums shrink-0">
                                #{String(sp.id).padStart(3, '0')}
                              </span>
                            </div>
                            <div className="text-[10px] text-lira-muted truncate">
                              {sp.stage} • {sp.attribute} • {RARITY_LABEL[sp.rarity]}
                            </div>
                            <div className="flex flex-wrap items-center gap-1 mt-1">
                              {entry.hasVoxel3d ? (
                                <span className="inline-flex items-center gap-0.5 px-1.5 py-0.2 rounded bg-lira-accent/15 border border-lira-accent/30 text-[9px] font-bold text-lira-accent">
                                  <CheckCircle2 className="w-2.5 h-2.5" />
                                  Voxel 3D
                                </span>
                              ) : (
                                <span className="px-1.5 py-0.2 rounded bg-lira-ground border border-lira-quiet text-[9px] text-lira-muted">
                                  Sprite 2D
                                </span>
                              )}
                              {isOwned && (
                                <span className="px-1.5 py-0.2 rounded bg-lira-online/15 border border-lira-online/40 text-[9px] font-bold text-lira-online">
                                  Equipe
                                </span>
                              )}
                              {!isOwned && isInDex && (
                                <span className="px-1.5 py-0.2 rounded bg-lira-amber/15 border border-lira-amber/40 text-[9px] font-bold text-lira-amber">
                                  DigiDex
                                </span>
                              )}
                              {entry.isStarter && (
                                <span className="inline-flex items-center gap-0.5 px-1.5 py-0.2 rounded bg-lira-panel border border-lira-quiet text-[9px] text-lira-ink">
                                  <Sparkles className="w-2.5 h-2.5 text-lira-amber" />
                                  Inicial
                                </span>
                              )}
                            </div>
                          </div>
                        </div>

                        <div className="text-[9px] text-lira-muted bg-lira-ground/70 rounded px-2 py-1 flex flex-col gap-0.5">
                          <div className="truncate">
                            HP {hp} • ATK {atk} • DEF {def} • SPE {spe}
                          </div>
                          <div className="truncate text-lira-ink/85">
                            {entry.isIsolated ? (
                              <span className="text-lira-muted">Sem grafo de evolução</span>
                            ) : (
                              <>
                                {prevNames.length > 0 && (
                                  <span>
                                    ← {prevNames.join(', ')}
                                    {entry.incomingRoutes.length > 2
                                      ? ` +${entry.incomingRoutes.length - 2}`
                                      : ''}
                                  </span>
                                )}
                                {prevNames.length > 0 && nextNames.length > 0 && ' • '}
                                {nextNames.length > 0 && (
                                  <span>
                                    → {nextNames.join(', ')}
                                    {entry.outgoingRoutes.length > 2
                                      ? ` +${entry.outgoingRoutes.length - 2}`
                                      : ''}
                                  </span>
                                )}
                              </>
                            )}
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => focusSpeciesInGraph(sp.id, true)}
                          className="w-full px-2.5 py-1 rounded-md border border-lira-rule bg-lira-panel text-[10px] font-bold text-lira-ink hover:border-lira-accent hover:text-lira-accent transition-colors flex items-center justify-center gap-1.5"
                        >
                          <GitBranch className="w-3 h-3" />
                          <span>
                            {entry.isIsolated ? 'Inspecionar espécie' : 'Ver grafo de evolução'}
                          </span>
                        </button>
                      </div>
                    )
                  })}
                </div>
              )}
            </div>
          </TabsContent>
        </Tabs>
    </div>
  )
}
