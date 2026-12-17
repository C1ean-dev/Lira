import { TILE_SIZE } from '../Constants'

export type IndicatorEdge = 'left' | 'right' | 'top' | 'bottom'

export interface OffscreenIndicatorTarget {
  id: string
  gameId?: string
  name: string
  x: number
  y: number
  currentHouseId?: string | null
  chatOnly?: boolean
  isDjBot?: boolean
}

export interface OffscreenIndicatorBoxSize {
  width: number
  height: number
}

export interface OffscreenPlayerIndicator {
  id: string
  x: number
  y: number
  edge: IndicatorEdge
  angleRad: number
  angleDeg: number
  arrowOffsetX: number
  arrowOffsetY: number
  distanceTiles: number
}

export interface OffscreenIndicatorOptions {
  boxSizes?: Record<string, OffscreenIndicatorBoxSize>
  defaultBoxWidth?: number
  defaultBoxHeight?: number
  edgePadding?: number
  minGap?: number
}

interface PlacedCandidate {
  id: string
  x: number
  y: number
  minX: number
  maxX: number
  minY: number
  maxY: number
  boxW: number
  boxH: number
  edge: IndicatorEdge
  screenX: number
  screenY: number
  distanceTiles: number
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value))
}

function separateAxis(
  items: PlacedCandidate[],
  axis: 'x' | 'y',
  minGap: number
): void {
  if (items.length <= 1) return

  const sizeKey = axis === 'y' ? 'boxH' : 'boxW'
  const minKey = axis === 'y' ? 'minY' : 'minX'
  const maxKey = axis === 'y' ? 'maxY' : 'maxX'

  items.sort((a, b) => a[axis] - b[axis] || a.id.localeCompare(b.id))

  for (let pass = 0; pass < 2; pass++) {
    for (let i = 1; i < items.length; i++) {
      const prev = items[i - 1]
      const curr = items[i]
      const requiredGap = (prev[sizeKey] + curr[sizeKey]) / 2 + minGap
      if (curr[axis] - prev[axis] < requiredGap) {
        curr[axis] = clamp(prev[axis] + requiredGap, curr[minKey], curr[maxKey])
      }
    }
    for (let i = items.length - 2; i >= 0; i--) {
      const curr = items[i]
      const next = items[i + 1]
      const requiredGap = (curr[sizeKey] + next[sizeKey]) / 2 + minGap
      if (next[axis] - curr[axis] < requiredGap) {
        curr[axis] = clamp(next[axis] - requiredGap, curr[minKey], curr[maxKey])
      }
    }
  }
}

/**
 * Computes screen-space positions and directional arrow vectors for remote players
 * located outside the current camera viewport in the same subspace.
 */
export function computeOffscreenPlayerIndicators(
  camera: { x: number; y: number; zoom: number },
  viewport: { width: number; height: number },
  localPlayer: Pick<OffscreenIndicatorTarget, 'id' | 'currentHouseId'>,
  remotePlayers: OffscreenIndicatorTarget[] | Record<string, OffscreenIndicatorTarget>,
  options?: OffscreenIndicatorOptions
): OffscreenPlayerIndicator[] {
  if (
    viewport.width <= 0 ||
    viewport.height <= 0 ||
    !Number.isFinite(camera.zoom) ||
    camera.zoom <= 0 ||
    !Number.isFinite(camera.x) ||
    !Number.isFinite(camera.y)
  ) {
    return []
  }

  const list = Array.isArray(remotePlayers) ? remotePlayers : Object.values(remotePlayers)
  const localHouseId = localPlayer.currentHouseId ?? null
  const cx = viewport.width / 2
  const cy = viewport.height / 2
  const edgePadding = options?.edgePadding ?? 16
  const arrowClearance = 10
  const minGap = options?.minGap ?? 10
  const defaultBoxWidth = options?.defaultBoxWidth ?? 124
  const defaultBoxHeight = options?.defaultBoxHeight ?? 32
  const avoidHud = viewport.width >= 420 && viewport.height >= 260

  const byEdge: Record<IndicatorEdge, PlacedCandidate[]> = {
    left: [],
    right: [],
    top: [],
    bottom: [],
  }

  for (const p of list) {
    if (!p || p.chatOnly || p.isDjBot || p.id.startsWith('dj-')) continue
    if (p.id === localPlayer.id || (p.gameId && p.gameId === localPlayer.id)) continue
    if ((p.currentHouseId ?? null) !== localHouseId) continue
    if (!Number.isFinite(p.x) || !Number.isFinite(p.y)) continue

    const worldX = (p.x + 0.5) * TILE_SIZE
    const worldY = (p.y + 0.5) * TILE_SIZE
    const screenX = (worldX - camera.x) * camera.zoom + cx
    const screenY = (worldY - camera.y) * camera.zoom + cy

    if (screenX >= 0 && screenX <= viewport.width && screenY >= 0 && screenY <= viewport.height) {
      continue
    }

    const boxW = options?.boxSizes?.[p.id]?.width || defaultBoxWidth
    const boxH = options?.boxSizes?.[p.id]?.height || defaultBoxHeight
    const minX = Math.min(cx, edgePadding + arrowClearance + boxW / 2)
    const maxX = Math.max(cx, viewport.width - edgePadding - arrowClearance - boxW / 2)
    const minY = Math.min(cy, edgePadding + arrowClearance + boxH / 2)
    const maxY = Math.max(cy, viewport.height - edgePadding - arrowClearance - boxH / 2)

    const dx = screenX - cx
    const dy = screenY - cy
    const tx = dx > 0 ? (maxX - cx) / dx : dx < 0 ? (minX - cx) / dx : Infinity
    const ty = dy > 0 ? (maxY - cy) / dy : dy < 0 ? (minY - cy) / dy : Infinity
    const t = Math.min(tx, ty)

    let x = clamp(cx + dx * (Number.isFinite(t) ? t : 0), minX, maxX)
    let y = clamp(cy + dy * (Number.isFinite(t) ? t : 0), minY, maxY)
    const edge: IndicatorEdge = tx < ty ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'bottom' : 'top')

    if (avoidHud) {
      if (edge === 'top' && Math.abs(x - cx) < 150) {
        y = clamp(Math.max(y, 58 + arrowClearance + boxH / 2), minY, maxY)
      }
      if (x + boxW / 2 > viewport.width - 250 && y + boxH / 2 > viewport.height - 68) {
        y = clamp(Math.min(y, viewport.height - 72 - arrowClearance - boxH / 2), minY, maxY)
      }
    }

    const distanceTiles = Math.round(Math.hypot(worldX - camera.x, worldY - camera.y) / TILE_SIZE)

    byEdge[edge].push({
      id: p.id,
      x,
      y,
      minX,
      maxX,
      minY,
      maxY,
      boxW,
      boxH,
      edge,
      screenX,
      screenY,
      distanceTiles,
    })
  }

  separateAxis(byEdge.left, 'y', minGap)
  separateAxis(byEdge.right, 'y', minGap)
  separateAxis(byEdge.top, 'x', minGap)
  separateAxis(byEdge.bottom, 'x', minGap)

  const all = [...byEdge.left, ...byEdge.right, ...byEdge.top, ...byEdge.bottom]
  return all.map((item) => {
    const angleRad = Math.atan2(item.screenY - item.y, item.screenX - item.x)
    const angleDeg = (angleRad * 180) / Math.PI
    const cos = Math.cos(angleRad)
    const sin = Math.sin(angleRad)
    const s = Math.min(
      Math.abs(cos) > 1e-6 ? (item.boxW / 2) / Math.abs(cos) : Infinity,
      Math.abs(sin) > 1e-6 ? (item.boxH / 2) / Math.abs(sin) : Infinity
    )
    const distFromCenter = (Number.isFinite(s) ? s : 0) + 6

    return {
      id: item.id,
      x: item.x,
      y: item.y,
      edge: item.edge,
      angleRad,
      angleDeg,
      arrowOffsetX: cos * distFromCenter,
      arrowOffsetY: sin * distFromCenter,
      distanceTiles: item.distanceTiles,
    }
  })
}
