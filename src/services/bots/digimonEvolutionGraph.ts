import {
  ALLOWED_PICK_STARTER_IDS,
  DIGIMON_SPECIES,
  STARTER_DIGIMON_IDS,
  getDigimonVoxelArtworkUrl,
  normalizeDigimonName,
  type DigimonAttribute,
  type DigimonSpecies,
  type DigimonStage,
  type EvolutionRoute,
} from './digimonCatalog'
import { formatRouteHint } from './digimonEvolution'

export const DIGIMON_STAGE_ORDER: readonly DigimonStage[] = [
  'In-Training',
  'Rookie',
  'Champion',
  'Ultimate',
  'Mega',
]

export const DIGIMON_ATTRIBUTE_ORDER: readonly DigimonAttribute[] = [
  'Vaccine',
  'Data',
  'Virus',
  'Free',
  'Unknown',
]

export const STAGE_INDEX: Record<DigimonStage, number> = {
  'In-Training': 0,
  Rookie: 1,
  Champion: 2,
  Ultimate: 3,
  Mega: 4,
}

const PRIMARY_STARTER_SET = new Set<number>(STARTER_DIGIMON_IDS)
const PICK_STARTER_SET = new Set<number>(ALLOWED_PICK_STARTER_IDS)

export type EvolutionEdgeKind = 'standard' | 'catalyst' | 'dark'

export interface EvolutionGraphEdge {
  id: string
  sourceId: number
  targetId: number
  route: EvolutionRoute
  kind: EvolutionEdgeKind
  hint: string
}

export interface IncomingEvolutionLink {
  sourceId: number
  route: EvolutionRoute
  kind: EvolutionEdgeKind
  hint: string
}

export interface DigimonSystemEntry {
  species: DigimonSpecies
  hasVoxel3d: boolean
  hasLocalSprite: boolean
  isPrimaryStarter: boolean
  isStarter: boolean
  incomingRoutes: IncomingEvolutionLink[]
  outgoingRoutes: EvolutionGraphEdge[]
  componentId: string
  isIsolated: boolean
}

export interface EvolutionGraphComponent {
  id: string
  title: string
  subtitle: string
  rootSpeciesIds: number[]
  speciesIds: number[]
  edges: EvolutionGraphEdge[]
  isIsolated: boolean
  hasStarter: boolean
  maxStageIndex: number
}

export interface UnresolvedEvolutionRoute {
  sourceId: number
  sourceName: string
  targetId: number
}

export interface DigimonEvolutionGraphIndex {
  speciesCount: number
  voxel3dCount: number
  localSpriteCount: number
  connectedComponentsCount: number
  isolatedCount: number
  withEvolutionsCount: number
  totalRoutesCount: number
  unresolvedRoutes: UnresolvedEvolutionRoute[]
  entries: DigimonSystemEntry[]
  entriesById: Map<number, DigimonSystemEntry>
  components: EvolutionGraphComponent[]
  componentsById: Map<string, EvolutionGraphComponent>
  stagesSummary: Record<DigimonStage, number>
  attributesSummary: Record<DigimonAttribute, number>
}

export interface BuildDigimonGraphOptions {
  speciesList?: readonly DigimonSpecies[]
  hasVoxelModel?: (species: Pick<DigimonSpecies, 'imageSlug'>) => boolean
  hasLocalSprite?: (species: Pick<DigimonSpecies, 'imageSlug'>) => boolean
}

export const GRAPH_NODE_WIDTH = 176
export const GRAPH_NODE_HEIGHT = 70
export const GRAPH_COL_GAP = 64
export const GRAPH_ROW_GAP = 14
export const GRAPH_PADDING_X = 20
export const GRAPH_PADDING_TOP = 42
export const GRAPH_PADDING_BOTTOM = 20

export interface PositionedEvolutionNode {
  species: DigimonSpecies
  entry: DigimonSystemEntry
  col: number
  row: number
  x: number
  y: number
  width: number
  height: number
  isFocus: boolean
}

export interface PositionedEvolutionEdge {
  edge: EvolutionGraphEdge
  sourceNode: PositionedEvolutionNode
  targetNode: PositionedEvolutionNode
  path: string
  isBackward: boolean
}

export interface EvolutionGraphColumn {
  col: number
  layer: number
  x: number
  label: string
  nodeCount: number
}

export interface EvolutionGraphLayout {
  nodes: PositionedEvolutionNode[]
  edges: PositionedEvolutionEdge[]
  columns: EvolutionGraphColumn[]
  width: number
  height: number
  component: EvolutionGraphComponent
  isLineageSubset: boolean
}

export function classifyEvolutionRouteKind(route: EvolutionRoute): EvolutionEdgeKind {
  if (route.isDark) return 'dark'
  if (route.requiresCatalyst || route.preferredCatalyst) return 'catalyst'
  return 'standard'
}

function compareSpeciesPriority(a: DigimonSpecies, b: DigimonSpecies): number {
  const stageDiff = STAGE_INDEX[a.stage] - STAGE_INDEX[b.stage]
  if (stageDiff !== 0) return stageDiff
  const aPrimary = PRIMARY_STARTER_SET.has(a.id) ? 0 : PICK_STARTER_SET.has(a.id) ? 1 : 2
  const bPrimary = PRIMARY_STARTER_SET.has(b.id) ? 0 : PICK_STARTER_SET.has(b.id) ? 1 : 2
  if (aPrimary !== bPrimary) return aPrimary - bPrimary
  return a.id - b.id
}

function buildComponentTitle(
  speciesIds: number[],
  rootSpeciesIds: number[],
  edges: EvolutionGraphEdge[],
  speciesById: Map<number, DigimonSpecies>
): string {
  if (speciesIds.length === 1) {
    return speciesById.get(speciesIds[0])?.name ?? `#${speciesIds[0]}`
  }

  const sortedRoots = [...rootSpeciesIds]
    .map((id) => speciesById.get(id))
    .filter((sp): sp is DigimonSpecies => Boolean(sp))
    .sort(compareSpeciesPriority)

  if (sortedRoots.length === 0) {
    const first = speciesById.get(speciesIds[0])
    return first ? `Teia de ${first.name}` : 'Teia Evolutiva'
  }

  if (sortedRoots.length === 1) {
    const root = sortedRoots[0]
    const outCounts = new Map<number, number>()
    const inCounts = new Map<number, number>()
    for (const edge of edges) {
      outCounts.set(edge.sourceId, (outCounts.get(edge.sourceId) ?? 0) + 1)
      inCounts.set(edge.targetId, (inCounts.get(edge.targetId) ?? 0) + 1)
    }
    const isBranching =
      Array.from(outCounts.values()).some((c) => c > 1) ||
      Array.from(inCounts.values()).some((c) => c > 1)
    return isBranching ? `Teia de ${root.name}` : `Linha ${root.name}`
  }

  const starterPreview = sortedRoots.slice(0, 3).map((s) => s.name)
  const extra = sortedRoots.length - starterPreview.length
  return extra > 0
    ? `Teia: ${starterPreview.join(', ')} (+${extra})`
    : `Teia: ${starterPreview.join(', ')}`
}

export function buildDigimonSystemCatalogAndGraphs(
  options: BuildDigimonGraphOptions = {}
): DigimonEvolutionGraphIndex {
  const speciesList = options.speciesList ?? DIGIMON_SPECIES
  const checkVoxel = options.hasVoxelModel ?? (() => false)
  const checkLocalSprite =
    options.hasLocalSprite ?? ((sp) => Boolean(getDigimonVoxelArtworkUrl(sp)))

  const speciesById = new Map<number, DigimonSpecies>()
  for (const sp of speciesList) {
    if (!speciesById.has(sp.id)) {
      speciesById.set(sp.id, sp)
    }
  }

  const orderedSpecies = Array.from(speciesById.values()).sort((a, b) => a.id - b.id)

  const stagesSummary: Record<DigimonStage, number> = {
    'In-Training': 0,
    Rookie: 0,
    Champion: 0,
    Ultimate: 0,
    Mega: 0,
  }
  const attributesSummary: Record<DigimonAttribute, number> = {
    Vaccine: 0,
    Data: 0,
    Virus: 0,
    Free: 0,
    Unknown: 0,
  }

  const outgoingById = new Map<number, EvolutionGraphEdge[]>()
  const incomingById = new Map<number, IncomingEvolutionLink[]>()
  const undirectedAdj = new Map<number, Set<number>>()
  const unresolvedRoutes: UnresolvedEvolutionRoute[] = []

  for (const sp of orderedSpecies) {
    stagesSummary[sp.stage] += 1
    attributesSummary[sp.attribute] += 1
    outgoingById.set(sp.id, [])
    incomingById.set(sp.id, [])
    undirectedAdj.set(sp.id, new Set())
  }

  let totalRoutesCount = 0
  for (const sp of orderedSpecies) {
    const seenTargets = new Set<number>()
    for (const route of sp.evolutions ?? []) {
      const target = speciesById.get(route.targetId)
      if (!target) {
        unresolvedRoutes.push({
          sourceId: sp.id,
          sourceName: sp.name,
          targetId: route.targetId,
        })
        continue
      }
      if (seenTargets.has(route.targetId)) continue
      seenTargets.add(route.targetId)

      const kind = classifyEvolutionRouteKind(route)
      const hint = formatRouteHint(route)
      const edge: EvolutionGraphEdge = {
        id: `${sp.id}->${route.targetId}`,
        sourceId: sp.id,
        targetId: route.targetId,
        route,
        kind,
        hint,
      }
      outgoingById.get(sp.id)!.push(edge)
      incomingById.get(route.targetId)!.push({
        sourceId: sp.id,
        route,
        kind,
        hint,
      })
      undirectedAdj.get(sp.id)!.add(route.targetId)
      undirectedAdj.get(route.targetId)!.add(sp.id)
      totalRoutesCount += 1
    }
  }

  const visited = new Set<number>()
  const componentBySpeciesId = new Map<number, string>()
  const components: EvolutionGraphComponent[] = []

  for (const sp of orderedSpecies) {
    if (visited.has(sp.id)) continue
    const queue = [sp.id]
    visited.add(sp.id)
    const compIds: number[] = []
    while (queue.length > 0) {
      const curr = queue.shift()!
      compIds.push(curr)
      for (const next of undirectedAdj.get(curr) ?? []) {
        if (!visited.has(next)) {
          visited.add(next)
          queue.push(next)
        }
      }
    }

    compIds.sort((a, b) => compareSpeciesPriority(speciesById.get(a)!, speciesById.get(b)!))
    const minId = Math.min(...compIds)
    const componentId = `comp-${minId}`
    for (const id of compIds) {
      componentBySpeciesId.set(id, componentId)
    }

    const compEdges: EvolutionGraphEdge[] = []
    for (const id of compIds) {
      compEdges.push(...(outgoingById.get(id) ?? []))
    }

    const rootSpeciesIds = compIds.filter((id) => (incomingById.get(id)?.length ?? 0) === 0)
    const effectiveRoots = rootSpeciesIds.length > 0 ? rootSpeciesIds : [compIds[0]]
    const isIsolated = compIds.length === 1 && compEdges.length === 0
    const hasStarter = compIds.some((id) => PRIMARY_STARTER_SET.has(id) || PICK_STARTER_SET.has(id))
    const maxStageIndex = compIds.reduce(
      (max, id) => Math.max(max, STAGE_INDEX[speciesById.get(id)!.stage]),
      0
    )

    components.push({
      id: componentId,
      title: buildComponentTitle(compIds, effectiveRoots, compEdges, speciesById),
      subtitle: isIsolated
        ? 'Sem evolução cadastrada'
        : `${compIds.length} espécies • ${compEdges.length} rotas`,
      rootSpeciesIds: effectiveRoots,
      speciesIds: compIds,
      edges: compEdges,
      isIsolated,
      hasStarter,
      maxStageIndex,
    })
  }

  components.sort((a, b) => {
    if (a.isIsolated !== b.isIsolated) return a.isIsolated ? 1 : -1
    if (a.speciesIds.length !== b.speciesIds.length) {
      return b.speciesIds.length - a.speciesIds.length
    }
    if (a.hasStarter !== b.hasStarter) return a.hasStarter ? -1 : 1
    return (a.speciesIds[0] ?? 0) - (b.speciesIds[0] ?? 0)
  })

  const componentsById = new Map<string, EvolutionGraphComponent>(
    components.map((comp) => [comp.id, comp])
  )

  let voxel3dCount = 0
  let localSpriteCount = 0
  let isolatedCount = 0

  const entries: DigimonSystemEntry[] = orderedSpecies.map((species) => {
    const hasVoxel3d = Boolean(checkVoxel(species))
    const hasLocalSprite = Boolean(checkLocalSprite(species))
    if (hasVoxel3d) voxel3dCount += 1
    if (hasLocalSprite) localSpriteCount += 1

    const incomingRoutes = incomingById.get(species.id) ?? []
    const outgoingRoutes = outgoingById.get(species.id) ?? []
    const isIsolated = incomingRoutes.length === 0 && outgoingRoutes.length === 0
    if (isIsolated) isolatedCount += 1

    return {
      species,
      hasVoxel3d,
      hasLocalSprite,
      isPrimaryStarter: PRIMARY_STARTER_SET.has(species.id),
      isStarter: PRIMARY_STARTER_SET.has(species.id) || PICK_STARTER_SET.has(species.id),
      incomingRoutes,
      outgoingRoutes,
      componentId: componentBySpeciesId.get(species.id) ?? `comp-${species.id}`,
      isIsolated,
    }
  })

  const entriesById = new Map<number, DigimonSystemEntry>(
    entries.map((entry) => [entry.species.id, entry])
  )

  return {
    speciesCount: entries.length,
    voxel3dCount,
    localSpriteCount,
    connectedComponentsCount: components.filter((c) => !c.isIsolated).length,
    isolatedCount,
    withEvolutionsCount: entries.length - isolatedCount,
    totalRoutesCount,
    unresolvedRoutes,
    entries,
    entriesById,
    components,
    componentsById,
    stagesSummary,
    attributesSummary,
  }
}

function collectReachableIds(
  startId: number,
  getNeighbors: (id: number) => readonly number[]
): Set<number> {
  const visited = new Set<number>([startId])
  const queue = [startId]
  while (queue.length > 0) {
    const curr = queue.shift()!
    for (const nextId of getNeighbors(curr)) {
      if (!visited.has(nextId)) {
        visited.add(nextId)
        queue.push(nextId)
      }
    }
  }
  return visited
}

export function extractLineageSubgraphIds(
  index: DigimonEvolutionGraphIndex,
  focusSpeciesId: number
): Set<number> {
  if (!index.entriesById.has(focusSpeciesId)) return new Set<number>()

  const ancestors = collectReachableIds(
    focusSpeciesId,
    (id) => index.entriesById.get(id)?.incomingRoutes.map((link) => link.sourceId) ?? []
  )
  const descendants = collectReachableIds(
    focusSpeciesId,
    (id) => index.entriesById.get(id)?.outgoingRoutes.map((edge) => edge.targetId) ?? []
  )

  return new Set<number>([...ancestors, ...descendants])
}

export interface HighlightedEvolutionPath {
  ancestorIds: Set<number>
  descendantIds: Set<number>
  highlightedNodeIds: Set<number>
  highlightedEdgeIds: Set<string>
}

export function getHighlightedEvolutionPath(
  layout: Pick<EvolutionGraphLayout, 'nodes' | 'edges'> | null | undefined,
  focusSpeciesId: number | null | undefined
): HighlightedEvolutionPath {
  const empty: HighlightedEvolutionPath = {
    ancestorIds: new Set(),
    descendantIds: new Set(),
    highlightedNodeIds: new Set(),
    highlightedEdgeIds: new Set(),
  }
  if (!layout || focusSpeciesId === null || focusSpeciesId === undefined) return empty
  if (!layout.nodes.some((n) => n.species.id === focusSpeciesId)) return empty

  const incomingById = new Map<number, number[]>()
  const outgoingById = new Map<number, number[]>()
  for (const posEdge of layout.edges) {
    const { sourceId, targetId } = posEdge.edge
    const outList = outgoingById.get(sourceId) ?? []
    outList.push(targetId)
    outgoingById.set(sourceId, outList)

    const inList = incomingById.get(targetId) ?? []
    inList.push(sourceId)
    incomingById.set(targetId, inList)
  }

  const ancestorIds = collectReachableIds(
    focusSpeciesId,
    (id) => incomingById.get(id) ?? []
  )
  const descendantIds = collectReachableIds(
    focusSpeciesId,
    (id) => outgoingById.get(id) ?? []
  )
  const highlightedNodeIds = new Set<number>([...ancestorIds, ...descendantIds])

  const highlightedEdgeIds = new Set<string>()
  for (const posEdge of layout.edges) {
    const { id, sourceId, targetId } = posEdge.edge
    const onAncestorPath = ancestorIds.has(sourceId) && ancestorIds.has(targetId)
    const onDescendantPath = descendantIds.has(sourceId) && descendantIds.has(targetId)
    if (onAncestorPath || onDescendantPath) {
      highlightedEdgeIds.add(id)
    }
  }

  return {
    ancestorIds,
    descendantIds,
    highlightedNodeIds,
    highlightedEdgeIds,
  }
}

function formatColumnStageLabel(layer: number, nodes: DigimonSystemEntry[]): string {
  const stages = new Set<DigimonStage>()
  for (const entry of nodes) {
    stages.add(entry.species.stage)
  }
  const ordered = DIGIMON_STAGE_ORDER.filter((stage) => stages.has(stage))
  if (layer > 4 && ordered.length === 1 && ordered[0] === 'Mega') {
    return 'Mega+ / Fusão'
  }
  if (layer > 4) {
    return `${ordered.join(' / ')} +`
  }
  return ordered.join(' / ') || 'Estágio'
}

export function layoutEvolutionGraph(
  index: DigimonEvolutionGraphIndex,
  options: {
    mode: 'lineage' | 'component'
    focusSpeciesId?: number
    componentId?: string
  }
): EvolutionGraphLayout | null {
  const fallbackEntry = index.entries[0]
  if (!fallbackEntry) return null

  const focusEntry =
    (options.focusSpeciesId !== undefined
      ? index.entriesById.get(options.focusSpeciesId)
      : undefined) ?? undefined

  const component =
    (options.componentId ? index.componentsById.get(options.componentId) : undefined) ??
    (focusEntry ? index.componentsById.get(focusEntry.componentId) : undefined) ??
    index.components[0]

  if (!component) return null

  const activeFocusId =
    focusEntry && component.speciesIds.includes(focusEntry.species.id)
      ? focusEntry.species.id
      : component.rootSpeciesIds[0] ?? component.speciesIds[0]

  const selectedIds =
    options.mode === 'lineage' && activeFocusId !== undefined
      ? extractLineageSubgraphIds(index, activeFocusId)
      : new Set<number>(component.speciesIds)

  const nodeIds = Array.from(selectedIds).filter((id) => index.entriesById.has(id))
  if (nodeIds.length === 0) return null

  const edges: EvolutionGraphEdge[] = []
  for (const id of nodeIds) {
    const entry = index.entriesById.get(id)!
    for (const edge of entry.outgoingRoutes) {
      if (selectedIds.has(edge.targetId)) {
        edges.push(edge)
      }
    }
  }

  // Cycle-safe topological sort via DFS to determine forward edges for layering
  const state = new Map<number, 'visiting' | 'done'>()
  const topoReverse: number[] = []
  const forwardAdjacency = new Map<number, number[]>()
  for (const id of nodeIds) {
    forwardAdjacency.set(id, [])
  }

  const orderedForDfs = [...nodeIds].sort((a, b) =>
    compareSpeciesPriority(index.entriesById.get(a)!.species, index.entriesById.get(b)!.species)
  )

  const dfs = (u: number) => {
    state.set(u, 'visiting')
    const entry = index.entriesById.get(u)!
    for (const edge of entry.outgoingRoutes) {
      if (!selectedIds.has(edge.targetId)) continue
      const targetState = state.get(edge.targetId)
      if (targetState === 'visiting') {
        // Back-edge (cycle): skip for DAG layer relaxation
        continue
      }
      forwardAdjacency.get(u)!.push(edge.targetId)
      if (!targetState) {
        dfs(edge.targetId)
      }
    }
    state.set(u, 'done')
    topoReverse.push(u)
  }

  for (const id of orderedForDfs) {
    if (!state.has(id)) dfs(id)
  }

  const topoOrder = topoReverse.reverse()
  const layerById = new Map<number, number>()
  for (const id of nodeIds) {
    layerById.set(id, STAGE_INDEX[index.entriesById.get(id)!.species.stage])
  }
  for (const u of topoOrder) {
    const uLayer = layerById.get(u)!
    for (const v of forwardAdjacency.get(u) ?? []) {
      const nextLayer = Math.max(layerById.get(v)!, uLayer + 1)
      layerById.set(v, nextLayer)
    }
  }

  const uniqueLayers = Array.from(new Set(layerById.values())).sort((a, b) => a - b)
  const colIndexByLayer = new Map<number, number>(uniqueLayers.map((layer, idx) => [layer, idx]))

  const columnsNodes: number[][] = uniqueLayers.map(() => [])
  for (const id of orderedForDfs) {
    const colIdx = colIndexByLayer.get(layerById.get(id)!)!
    columnsNodes[colIdx].push(id)
  }

  // Barycenter sweeps to reduce crossing edges between columns
  const rowIndexById = new Map<number, number>()
  const refreshRowIndices = () => {
    for (const colList of columnsNodes) {
      colList.forEach((id, rowIdx) => rowIndexById.set(id, rowIdx))
    }
  }
  refreshRowIndices()

  for (let sweep = 0; sweep < 4; sweep += 1) {
    for (let c = 1; c < columnsNodes.length; c += 1) {
      const colList = columnsNodes[c]
      colList.sort((a, b) => {
        const predsA = index.entriesById
          .get(a)!
          .incomingRoutes.filter(
            (r) => selectedIds.has(r.sourceId) && colIndexByLayer.get(layerById.get(r.sourceId)!)! < c
          )
        const predsB = index.entriesById
          .get(b)!
          .incomingRoutes.filter(
            (r) => selectedIds.has(r.sourceId) && colIndexByLayer.get(layerById.get(r.sourceId)!)! < c
          )
        const avgA =
          predsA.length > 0
            ? predsA.reduce((sum, r) => sum + (rowIndexById.get(r.sourceId) ?? 0), 0) / predsA.length
            : rowIndexById.get(a) ?? 0
        const avgB =
          predsB.length > 0
            ? predsB.reduce((sum, r) => sum + (rowIndexById.get(r.sourceId) ?? 0), 0) / predsB.length
            : rowIndexById.get(b) ?? 0
        if (Math.abs(avgA - avgB) > 0.01) return avgA - avgB
        return index.entriesById.get(a)!.species.id - index.entriesById.get(b)!.species.id
      })
      refreshRowIndices()
    }

    for (let c = columnsNodes.length - 2; c >= 0; c -= 1) {
      const colList = columnsNodes[c]
      colList.sort((a, b) => {
        const nextA = index.entriesById
          .get(a)!
          .outgoingRoutes.filter(
            (e) => selectedIds.has(e.targetId) && colIndexByLayer.get(layerById.get(e.targetId)!)! > c
          )
        const nextB = index.entriesById
          .get(b)!
          .outgoingRoutes.filter(
            (e) => selectedIds.has(e.targetId) && colIndexByLayer.get(layerById.get(e.targetId)!)! > c
          )
        const avgA =
          nextA.length > 0
            ? nextA.reduce((sum, e) => sum + (rowIndexById.get(e.targetId) ?? 0), 0) / nextA.length
            : rowIndexById.get(a) ?? 0
        const avgB =
          nextB.length > 0
            ? nextB.reduce((sum, e) => sum + (rowIndexById.get(e.targetId) ?? 0), 0) / nextB.length
            : rowIndexById.get(b) ?? 0
        if (Math.abs(avgA - avgB) > 0.01) return avgA - avgB
        return index.entriesById.get(a)!.species.id - index.entriesById.get(b)!.species.id
      })
      refreshRowIndices()
    }
  }

  const maxRows = Math.max(1, ...columnsNodes.map((c) => c.length))
  const maxColHeight = maxRows * GRAPH_NODE_HEIGHT + (maxRows - 1) * GRAPH_ROW_GAP

  const positionedNodes: PositionedEvolutionNode[] = []
  const nodeById = new Map<number, PositionedEvolutionNode>()
  const columns: EvolutionGraphColumn[] = []

  columnsNodes.forEach((colList, colIdx) => {
    const x = GRAPH_PADDING_X + colIdx * (GRAPH_NODE_WIDTH + GRAPH_COL_GAP)
    const colHeight = colList.length * GRAPH_NODE_HEIGHT + Math.max(0, colList.length - 1) * GRAPH_ROW_GAP
    const startY = GRAPH_PADDING_TOP + (maxColHeight - colHeight) / 2

    const colEntries = colList.map((id) => index.entriesById.get(id)!)
    columns.push({
      col: colIdx,
      layer: uniqueLayers[colIdx],
      x,
      label: formatColumnStageLabel(uniqueLayers[colIdx], colEntries),
      nodeCount: colList.length,
    })

    colEntries.forEach((entry, rowIdx) => {
      const y = startY + rowIdx * (GRAPH_NODE_HEIGHT + GRAPH_ROW_GAP)
      const posNode: PositionedEvolutionNode = {
        species: entry.species,
        entry,
        col: colIdx,
        row: rowIdx,
        x,
        y,
        width: GRAPH_NODE_WIDTH,
        height: GRAPH_NODE_HEIGHT,
        isFocus: entry.species.id === activeFocusId,
      }
      positionedNodes.push(posNode)
      nodeById.set(entry.species.id, posNode)
    })
  })

  const positionedEdges: PositionedEvolutionEdge[] = edges
    .map((edge) => {
      const sourceNode = nodeById.get(edge.sourceId)
      const targetNode = nodeById.get(edge.targetId)
      if (!sourceNode || !targetNode) return null

      const isBackward = targetNode.col <= sourceNode.col
      let path: string
      if (!isBackward) {
        const x1 = sourceNode.x + sourceNode.width
        const y1 = sourceNode.y + sourceNode.height / 2
        const x2 = targetNode.x
        const y2 = targetNode.y + targetNode.height / 2
        const dx = Math.max(24, (x2 - x1) * 0.48)
        path = `M ${x1} ${y1} C ${x1 + dx} ${y1}, ${x2 - dx} ${y2}, ${x2} ${y2}`
      } else {
        const x1 = sourceNode.x + sourceNode.width / 2
        const y1 = sourceNode.y
        const x2 = targetNode.x + targetNode.width / 2
        const y2 = targetNode.y
        const midX = (x1 + x2) / 2
        const arcTop = Math.min(y1, y2) - 34
        path = `M ${x1} ${y1} Q ${midX} ${arcTop}, ${x2} ${y2}`
      }

      return {
        edge,
        sourceNode,
        targetNode,
        path,
        isBackward,
      }
    })
    .filter((item): item is PositionedEvolutionEdge => Boolean(item))

  const width =
    GRAPH_PADDING_X * 2 +
    columnsNodes.length * GRAPH_NODE_WIDTH +
    Math.max(0, columnsNodes.length - 1) * GRAPH_COL_GAP
  const height = GRAPH_PADDING_TOP + maxColHeight + GRAPH_PADDING_BOTTOM

  return {
    nodes: positionedNodes,
    edges: positionedEdges,
    columns,
    width,
    height,
    component,
    isLineageSubset: selectedIds.size < component.speciesIds.length,
  }
}

export function matchesDigimonSearch(entry: DigimonSystemEntry, rawQuery: string): boolean {
  const trimmed = rawQuery.trim()
  if (!trimmed) return true

  const idMatch = trimmed.replace(/^#/, '')
  if (/^\d+$/.test(idMatch) && String(entry.species.id).padStart(3, '0').includes(idMatch)) {
    return true
  }

  const norm = normalizeDigimonName(trimmed)
  if (!norm) return true
  if (normalizeDigimonName(entry.species.name).includes(norm)) return true
  if (normalizeDigimonName(entry.species.imageSlug).includes(norm)) return true
  return entry.species.aliases.some((alias) => normalizeDigimonName(alias).includes(norm))
}
