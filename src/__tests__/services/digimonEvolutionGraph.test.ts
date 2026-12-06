import { describe, expect, it } from 'vitest'
import { DIGIMON_SPECIES, type DigimonSpecies } from '../../services/bots/digimonCatalog'
import { hasInteractiveVoxelModel } from '../../components/chat/digibot/voxel/voxelRegistry'
import {
  buildDigimonSystemCatalogAndGraphs,
  extractLineageSubgraphIds,
  getHighlightedEvolutionPath,
  layoutEvolutionGraph,
  matchesDigimonSearch,
} from '../../services/bots/digimonEvolutionGraph'

describe('digimonEvolutionGraph dynamic system verification & layout', () => {
  it('verifies all current catalog species, 3D voxel models, connected webs, and isolated species', () => {
    const index = buildDigimonSystemCatalogAndGraphs({
      speciesList: DIGIMON_SPECIES,
      hasVoxelModel: hasInteractiveVoxelModel,
    })

    expect(index.speciesCount).toBe(DIGIMON_SPECIES.length)
    expect(index.voxel3dCount).toBe(DIGIMON_SPECIES.length)
    expect(index.localSpriteCount).toBe(DIGIMON_SPECIES.length)
    expect(index.unresolvedRoutes).toEqual([])
    expect(index.totalRoutesCount).toBeGreaterThan(100)
    // Com as rotas que desbloqueiam as 18 espécies antes inalcançáveis (incl. a
    // rota dark universal de qualquer Rookie -> Sukamon), o catálogo inteiro vira
    // uma única teia conectada, sem nenhuma espécie isolada.
    expect(index.connectedComponentsCount).toBe(1)
    expect(index.isolatedCount).toBe(0)

    // Gammamon ganhou uma saída: a rota dark universal para Sukamon
    const gammamon = index.entriesById.get(125)!
    expect(gammamon.isIsolated).toBe(false)
    expect(gammamon.outgoingRoutes.some((e) => e.targetId === 102)).toBe(true)

    // Agumon has both incoming (Koromon) and outgoing evolutions
    const agumon = index.entriesById.get(2)!
    expect(agumon.isIsolated).toBe(false)
    expect(agumon.incomingRoutes.some((r) => r.sourceId === 1)).toBe(true)
    expect(agumon.outgoingRoutes.some((e) => e.targetId === 3)).toBe(true)
  })

  it('extracts focused lineages including convergent fusions without pulling unrelated starters', () => {
    const index = buildDigimonSystemCatalogAndGraphs({
      speciesList: DIGIMON_SPECIES,
      hasVoxelModel: hasInteractiveVoxelModel,
    })

    const agumonLineage = extractLineageSubgraphIds(index, 2)
    expect(agumonLineage.has(1)).toBe(true) // Koromon ancestor
    expect(agumonLineage.has(2)).toBe(true) // Agumon
    expect(agumonLineage.has(5)).toBe(true) // WarGreymon
    expect(agumonLineage.has(11)).toBe(true) // Omnimon fusion
    expect(agumonLineage.has(13)).toBe(false) // Patamon should not pollute Agumon lineage

    // Inspecting Omnimon brings in BOTH WarGreymon/Agumon and MetalGarurumon/Gabumon
    const omnimonLineage = extractLineageSubgraphIds(index, 11)
    expect(omnimonLineage.has(2)).toBe(true) // Agumon
    expect(omnimonLineage.has(5)).toBe(true) // WarGreymon
    expect(omnimonLineage.has(7)).toBe(true) // Gabumon
    expect(omnimonLineage.has(10)).toBe(true) // MetalGarurumon
  })

  it('places same-stage evolutions (WarGreymon -> Omnimon) into a later column with non-overlapping nodes', () => {
    const index = buildDigimonSystemCatalogAndGraphs({
      speciesList: DIGIMON_SPECIES,
      hasVoxelModel: hasInteractiveVoxelModel,
    })

    const layout = layoutEvolutionGraph(index, {
      mode: 'lineage',
      focusSpeciesId: 2,
    })
    expect(layout).not.toBeNull()

    const warGreymon = layout!.nodes.find((n) => n.species.id === 5)!
    const omnimon = layout!.nodes.find((n) => n.species.id === 11)!
    expect(omnimon.col).toBeGreaterThan(warGreymon.col)

    // Ensure no two nodes overlap
    for (let i = 0; i < layout!.nodes.length; i += 1) {
      for (let j = i + 1; j < layout!.nodes.length; j += 1) {
        const a = layout!.nodes[i]
        const b = layout!.nodes[j]
        const overlapsX = a.x < b.x + b.width && a.x + a.width > b.x
        const overlapsY = a.y < b.y + b.height && a.y + a.height > b.y
        expect(overlapsX && overlapsY).toBe(false)
      }
    }
  })

  it('dynamically verifies newly added Digimons, new routes, missing 3D models, cycles, and unresolved targets', () => {
    const gammamon = DIGIMON_SPECIES.find((s) => s.id === 125)!
    const augmentedGammamon: DigimonSpecies = {
      ...gammamon,
      evolvesTo: { id: 901, level: 16 },
      evolutions: [{ targetId: 901, minLevel: 16, preferredEmotion: 'fury' }],
    }
    const betelGammamon: DigimonSpecies = {
      id: 901,
      apiId: 9001,
      name: 'BetelGammamon',
      aliases: ['Betel Gammamon'],
      stage: 'Champion',
      attribute: 'Virus',
      rarity: 'uncommon',
      spawnWeight: 10,
      evolvesTo: { id: 902, level: 45 },
      evolutions: [{ targetId: 902, minLevel: 45, preferredEmotion: 'light' }],
      imageSlug: 'BetelGammamon_Unregistered',
      baseStats: [84, 96, 76, 80, 72, 88],
    }
    const siriusmon: DigimonSpecies = {
      id: 902,
      apiId: 9002,
      name: 'Siriusmon',
      aliases: [],
      stage: 'Mega',
      attribute: 'Vaccine',
      rarity: 'mega',
      spawnWeight: 2,
      evolutions: [
        // Synthetic cycle back to BetelGammamon + unresolved target #9999 to verify robustness
        { targetId: 901, minLevel: 50, isDark: true },
        { targetId: 9999, minLevel: 60 },
      ],
      imageSlug: 'Siriusmon_Unregistered',
      baseStats: [122, 136, 110, 122, 108, 126],
    }

    const customList = [
      ...DIGIMON_SPECIES.map((s) => (s.id === 125 ? augmentedGammamon : s)),
      betelGammamon,
      siriusmon,
    ]

    const index = buildDigimonSystemCatalogAndGraphs({
      speciesList: customList,
      hasVoxelModel: hasInteractiveVoxelModel,
    })

    expect(index.speciesCount).toBe(DIGIMON_SPECIES.length + 2)
    expect(index.voxel3dCount).toBe(DIGIMON_SPECIES.length) // new ones lack 3D voxel so count reflects reality
    expect(index.unresolvedRoutes).toEqual([
      { sourceId: 902, sourceName: 'Siriusmon', targetId: 9999 },
    ])

    const gammamonEntry = index.entriesById.get(125)!
    const betelEntry = index.entriesById.get(901)!
    const siriusEntry = index.entriesById.get(902)!
    expect(gammamonEntry.isIsolated).toBe(false)
    expect(betelEntry.hasVoxel3d).toBe(false)
    expect(gammamonEntry.componentId).toBe(betelEntry.componentId)
    expect(betelEntry.componentId).toBe(siriusEntry.componentId)

    const layout = layoutEvolutionGraph(index, {
      mode: 'component',
      componentId: gammamonEntry.componentId,
    })
    expect(layout).not.toBeNull()
    expect(layout!.nodes.map((n) => n.species.id).sort((a, b) => a - b)).toEqual([125, 901, 902])
    expect(layout!.edges.some((e) => e.isBackward)).toBe(true)

    expect(matchesDigimonSearch(betelEntry, 'betel')).toBe(true)
    expect(matchesDigimonSearch(betelEntry, '#901')).toBe(true)
    expect(matchesDigimonSearch(betelEntry, 'agumon')).toBe(false)
  })

  it('highlights the complete transitive ancestor and descendant path for a selected node without spilling into sibling branches', () => {
    const index = buildDigimonSystemCatalogAndGraphs({
      speciesList: DIGIMON_SPECIES,
      hasVoxelModel: hasInteractiveVoxelModel,
    })
    const patamonCompId = index.entriesById.get(13)!.componentId
    const fullLayout = layoutEvolutionGraph(index, {
      mode: 'component',
      componentId: patamonCompId,
    })
    expect(fullLayout).not.toBeNull()

    // Selecting HippoGryphonmon (#134) must illuminate Tokomon (#12) -> Patamon (#13) -> Pegasusmon (#126) -> HippoGryphonmon (#134) -> Valdurmon (#141) & Valkyrimon (#56)
    const path = getHighlightedEvolutionPath(fullLayout, 134)
    expect(Array.from(path.highlightedNodeIds).sort((a, b) => a - b)).toEqual([
      12, 13, 56, 126, 134, 141,
    ])
    expect(path.highlightedEdgeIds.has('12->13')).toBe(true)
    expect(path.highlightedEdgeIds.has('13->126')).toBe(true)
    expect(path.highlightedEdgeIds.has('126->134')).toBe(true)
    expect(path.highlightedEdgeIds.has('134->141')).toBe(true)
    expect(path.highlightedEdgeIds.has('134->56')).toBe(true)

    // Sibling branches off Patamon or convergent branches from other Ultimates must NOT light up
    expect(path.highlightedNodeIds.has(14)).toBe(false) // Angemon
    expect(path.highlightedNodeIds.has(86)).toBe(false) // Devimon
    expect(path.highlightedEdgeIds.has('13->14')).toBe(false)
    expect(path.highlightedEdgeIds.has('135->141')).toBe(false) // Chirinmon -> Valdurmon
    expect(path.highlightedEdgeIds.has('40->56')).toBe(false) // Angewomon -> Valkyrimon
  })
})
