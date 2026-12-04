import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import { DigimonEvolutionGraphModal } from '../../components/chat/digibot/DigimonEvolutionGraphModal'
import { DIGIMON_SPECIES } from '../../services/bots/digimonCatalog'

describe('DigimonEvolutionGraphModal SSR compatibility (no document)', () => {
  it('renders nothing when closed and renders full catalog/graph markup inline when open', () => {
    const closedHtml = renderToStaticMarkup(
      <DigimonEvolutionGraphModal open={false} onOpenChange={vi.fn()} />
    )
    expect(closedHtml).toBe('')

    const openHtml = renderToStaticMarkup(
      <DigimonEvolutionGraphModal
        open={true}
        onOpenChange={vi.fn()}
        initialSpeciesId={2}
      />
    )
    expect(openHtml).toContain('Digimons Disponíveis')
    expect(openHtml).toContain(`${DIGIMON_SPECIES.length} disponíveis`)
    expect(openHtml).toContain('Agumon')
    expect(openHtml).toContain('Omnimon')
  })
})
