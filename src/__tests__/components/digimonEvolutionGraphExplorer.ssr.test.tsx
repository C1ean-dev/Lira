import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { DigimonEvolutionGraphExplorer } from '../../components/chat/digibot/DigimonEvolutionGraphExplorer'
import { DIGIMON_SPECIES } from '../../services/bots/digimonCatalog'

describe('DigimonEvolutionGraphExplorer SSR compatibility (no document)', () => {
  it('renders the graph and catalog tabs inline', () => {
    const html = renderToStaticMarkup(
      <DigimonEvolutionGraphExplorer initialSpeciesId={2} />
    )
    expect(html).toContain('Todos os Digimons')
    expect(html).toContain(`${DIGIMON_SPECIES.length} disponíveis`)
    expect(html).toContain('Agumon')
    expect(html).toContain('Omnimon')
  })
})
