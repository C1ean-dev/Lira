import { describe, it, expect } from 'vitest'
import { TILE_SIZE } from '../../engine/Constants'
import {
  computeOffscreenPlayerIndicators,
  type OffscreenIndicatorTarget,
} from '../../engine/camera/offscreenIndicators'

const VIEWPORT = { width: 1000, height: 600 }
const CAMERA = { x: 20 * TILE_SIZE, y: 20 * TILE_SIZE, zoom: 2.0 }
const LOCAL: Pick<OffscreenIndicatorTarget, 'id' | 'currentHouseId'> = {
  id: 'local-1',
  currentHouseId: null,
}

describe('computeOffscreenPlayerIndicators', () => {
  it('omits players currently visible inside the viewport', () => {
    const indicators = computeOffscreenPlayerIndicators(CAMERA, VIEWPORT, LOCAL, [
      { id: 'near', name: 'Perto', x: 21, y: 20, currentHouseId: null },
      { id: 'center', name: 'Centro', x: 19.5, y: 19.5, currentHouseId: null },
    ])
    expect(indicators).toEqual([])
  })

  it('places indicators on all four cardinal edges with matching arrow direction', () => {
    const indicators = computeOffscreenPlayerIndicators(CAMERA, VIEWPORT, LOCAL, [
      { id: 'east', name: 'Leste', x: 40, y: 19.5, currentHouseId: null },
      { id: 'west', name: 'Oeste', x: 0, y: 19.5, currentHouseId: null },
      { id: 'north', name: 'Norte', x: 19.5, y: 0, currentHouseId: null },
      { id: 'south', name: 'Sul', x: 19.5, y: 40, currentHouseId: null },
    ])

    const byId = Object.fromEntries(indicators.map((i) => [i.id, i]))

    expect(byId.east.edge).toBe('right')
    expect(byId.east.x).toBeGreaterThan(VIEWPORT.width - 140)
    expect(byId.east.arrowOffsetX).toBeGreaterThan(0)
    expect(Math.abs(byId.east.angleDeg)).toBeLessThan(15)

    expect(byId.west.edge).toBe('left')
    expect(byId.west.x).toBeLessThan(140)
    expect(byId.west.arrowOffsetX).toBeLessThan(0)
    expect(Math.abs(Math.abs(byId.west.angleDeg) - 180)).toBeLessThan(15)

    expect(byId.north.edge).toBe('top')
    expect(byId.north.y).toBeLessThan(140)
    expect(byId.north.arrowOffsetY).toBeLessThan(0)
    expect(byId.north.angleDeg).toBeLessThan(-60)

    expect(byId.south.edge).toBe('bottom')
    expect(byId.south.y).toBeGreaterThan(VIEWPORT.height - 100)
    expect(byId.south.arrowOffsetY).toBeGreaterThan(0)
    expect(byId.south.angleDeg).toBeGreaterThan(60)
  })

  it('handles diagonal off-screen players and clamps within safe viewport bounds', () => {
    const indicators = computeOffscreenPlayerIndicators(CAMERA, VIEWPORT, LOCAL, [
      { id: 'ne', name: 'Nordeste', x: 60, y: -10, currentHouseId: null },
      { id: 'sw', name: 'Sudoeste', x: -20, y: 60, currentHouseId: null },
    ])

    expect(indicators).toHaveLength(2)
    for (const ind of indicators) {
      expect(ind.x).toBeGreaterThan(0)
      expect(ind.x).toBeLessThan(VIEWPORT.width)
      expect(ind.y).toBeGreaterThan(0)
      expect(ind.y).toBeLessThan(VIEWPORT.height)
    }

    const ne = indicators.find((i) => i.id === 'ne')!
    expect(ne.arrowOffsetX).toBeGreaterThan(0)
    expect(ne.arrowOffsetY).toBeLessThan(0)

    const sw = indicators.find((i) => i.id === 'sw')!
    expect(sw.arrowOffsetX).toBeLessThan(0)
    expect(sw.arrowOffsetY).toBeGreaterThan(0)
  })

  it('filters out DJ bots, local player aliases, and players in different houses', () => {
    const indicators = computeOffscreenPlayerIndicators(CAMERA, VIEWPORT, LOCAL, [
      { id: 'local-1', name: 'Eu', x: 60, y: 60, currentHouseId: null },
      { id: 'alias', gameId: 'local-1', name: 'Eu Alias', x: 60, y: 60, currentHouseId: null },
      { id: 'dj-bot', name: 'DJ', x: 60, y: 60, isDjBot: true, currentHouseId: null },
      { id: 'dj-123', name: 'Spotify DJ', x: 60, y: 60, currentHouseId: null },
      { id: 'in-house', name: 'Dentro Casa', x: 60, y: 60, currentHouseId: 'house-1' },
      { id: 'valid', name: 'Valido', x: 60, y: 20, currentHouseId: null },
    ])

    expect(indicators.map((i) => i.id)).toEqual(['valid'])
  })

  it('includes off-screen players when both local and remote are in the same house', () => {
    const indicators = computeOffscreenPlayerIndicators(
      CAMERA,
      VIEWPORT,
      { id: 'local-1', currentHouseId: 'house-42' },
      [
        { id: 'roommate', name: 'Colega', x: 50, y: 20, currentHouseId: 'house-42' },
        { id: 'outside', name: 'Fora', x: 50, y: 20, currentHouseId: null },
      ]
    )

    expect(indicators.map((i) => i.id)).toEqual(['roommate'])
  })

  it('separates multiple indicators clustered on the same edge without overlapping', () => {
    const indicators = computeOffscreenPlayerIndicators(
      CAMERA,
      VIEWPORT,
      LOCAL,
      [
        { id: 'p1', name: 'Player 1', x: 60, y: 20, currentHouseId: null },
        { id: 'p2', name: 'Player 2', x: 60, y: 20.1, currentHouseId: null },
        { id: 'p3', name: 'Player 3', x: 60, y: 20.2, currentHouseId: null },
      ],
      { defaultBoxHeight: 32, minGap: 10 }
    )

    expect(indicators).toHaveLength(3)
    const ys = indicators.map((i) => i.y).sort((a, b) => a - b)
    expect(ys[1] - ys[0]).toBeGreaterThanOrEqual(42)
    expect(ys[2] - ys[1]).toBeGreaterThanOrEqual(42)
  })

  it('avoids overlapping the top-center location pill and bottom-right map controls', () => {
    const indicators = computeOffscreenPlayerIndicators(CAMERA, VIEWPORT, LOCAL, [
      { id: 'top-center', name: 'Topo', x: 19.5, y: -10, currentHouseId: null },
      { id: 'bottom-right', name: 'Canto', x: 42, y: 31, currentHouseId: null },
    ])

    const topInd = indicators.find((i) => i.id === 'top-center')!
    expect(topInd.y).toBeGreaterThanOrEqual(58 + 10 + 16)

    const brInd = indicators.find((i) => i.id === 'bottom-right')!
    expect(brInd.y + 16).toBeLessThanOrEqual(VIEWPORT.height - 68)
  })
})
