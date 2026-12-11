import type { CompositeLayer } from './CompositionStudio'
import type { TrimBounds } from './pixelEditor'
import { generateUUID } from '../../utils/uuid'
import type { CustomAsset, HouseShellConfig, PreservedDrawingRaster } from '../../types/customAsset'
import type { Direction } from '../../types/game'
import { readSpriteFrame } from '../../assets/spriteFrame'
import { resolveSpritePlacement } from '../../engine/rendering/spritePlacement'
import { fitLayerToBounds, rescaleLayersForNewBoard } from '../../utils/imageResize'

export interface PixelLayerEdit {
  dataUrl: string
  width: number
  height: number
  bounds?: TrimBounds
  preservedRaster?: PreservedDrawingRaster
}

export interface CompositionStageMetrics {
  width: number
  height: number
  footprintOffsetY: number
  overhangPx: number
}

export function cloneCompositeLayers(layers: CompositeLayer[]): CompositeLayer[] {
  if (typeof structuredClone === 'function') return structuredClone(layers)
  return JSON.parse(JSON.stringify(layers))
}

export function resolveNaturalSpriteSize(dataUrl?: string): { width: number; height: number } | null {
  if (!dataUrl) return null
  try {
    const frame = readSpriteFrame(dataUrl)
    if (frame && frame.width > 0 && frame.height > 0) {
      return { width: frame.width, height: frame.height }
    }
  } catch {
    return null
  }
  return null
}

export function resolveHouseVisualHeight(
  footprintW: number,
  footprintH: number,
  origW: number,
  origH: number
): number {
  if (footprintW <= 0 || footprintH <= 0 || origW <= 0 || origH <= 0) {
    return Math.max(1, Math.round(footprintH || 1))
  }
  const aspectH = Math.max(1, Math.round(footprintW * (origH / origW)))
  return Math.max(footprintH, aspectH)
}

export function resolveHydratedLayerLayout(
  origW: number,
  origH: number,
  boardW: number,
  boardH: number,
  isHouse: boolean,
  overhangPx = 0
): { x: number; y: number; width: number; height: number } {
  const safeBoardW = Math.max(1, Math.round(boardW))
  const safeBoardH = Math.max(1, Math.round(boardH))
  const safeOrigW = Math.max(1, Math.round(origW))
  const safeOrigH = Math.max(1, Math.round(origH))

  if (isHouse) {
    const aspectH = Math.max(1, Math.round(safeBoardW * (safeOrigH / safeOrigW)))
    if (overhangPx > 0 || aspectH > safeBoardH + 1) {
      return {
        x: 0,
        y: aspectH >= safeBoardH ? 0 : safeBoardH - aspectH,
        width: safeBoardW,
        height: aspectH,
      }
    }
  }

  const placed = resolveSpritePlacement(safeOrigW, safeOrigH, safeBoardW, safeBoardH)
  return {
    x: placed.offsetX,
    y: placed.offsetY,
    width: placed.drawWidth,
    height: placed.drawHeight,
  }
}

export function resolveCompositionStage(
  footprintW: number,
  footprintH: number,
  isHouse: boolean,
  layers: Pick<CompositeLayer, 'y' | 'height' | 'width' | 'origWidth' | 'origHeight'>[],
  houseShell?: HouseShellConfig
): CompositionStageMetrics {
  const width = Math.max(1, Math.round(footprintW))
  const baseH = Math.max(1, Math.round(footprintH))
  if (!isHouse) {
    return { width, height: baseH, footprintOffsetY: 0, overhangPx: 0 }
  }

  let visualH = baseH
  for (const layer of layers) {
    const layerBottom = Math.ceil((layer.y || 0) + (layer.height || 0))
    if (layerBottom > visualH) visualH = layerBottom
  }

  if (layers.length === 0 && houseShell?.overhangPx && houseShell.overhangPx > 0) {
    visualH = Math.max(visualH, Math.round(baseH + houseShell.overhangPx))
  }

  const overhangPx = Math.max(0, visualH - baseH)
  return {
    width,
    height: visualH,
    footprintOffsetY: overhangPx,
    overhangPx,
  }
}

export function fitLayerForStudioBoard<T extends Pick<CompositeLayer, 'x' | 'y' | 'width' | 'height' | 'origWidth' | 'origHeight'>>(
  layer: T,
  boardWidth: number,
  boardHeight: number,
  mode: 'fit' | 'stretch' = 'fit',
  isHouse = false
): T {
  if (boardWidth <= 0 || boardHeight <= 0) return layer
  const baseW = Math.max(1, layer.origWidth || layer.width)
  const baseH = Math.max(1, layer.origHeight || layer.height)

  if (isHouse && mode === 'fit') {
    const aspectH = Math.max(1, Math.round(boardWidth * (baseH / baseW)))
    return {
      ...layer,
      origWidth: baseW,
      origHeight: baseH,
      x: 0,
      y: aspectH >= boardHeight ? 0 : boardHeight - aspectH,
      width: Math.max(1, Math.round(boardWidth)),
      height: aspectH,
    }
  }

  return fitLayerToBounds(layer, boardWidth, boardHeight, mode)
}

export function rescaleLayersForStudioBoard<T extends Pick<CompositeLayer, 'x' | 'y' | 'width' | 'height' | 'origWidth' | 'origHeight'>>(
  layers: T[],
  newBoardW: number,
  newBoardH: number,
  oldBoardW?: number,
  oldBoardH?: number,
  isHouse = false
): T[] {
  if (!isHouse || newBoardW <= 0 || newBoardH <= 0) {
    return rescaleLayersForNewBoard(layers, newBoardW, newBoardH, oldBoardW, oldBoardH)
  }

  return layers.map((layer) => {
    const baseW = Math.max(1, layer.origWidth || layer.width)
    const baseH = Math.max(1, layer.origHeight || layer.height)
    const aspectH = Math.max(1, Math.round(newBoardW * (baseH / baseW)))
    const spansOldWidth = !oldBoardW || Math.abs(layer.width - oldBoardW) <= 2

    if (spansOldWidth && (aspectH > newBoardH + 1 || layer.height > (oldBoardH || newBoardH) + 1)) {
      return {
        ...layer,
        origWidth: baseW,
        origHeight: baseH,
        x: 0,
        y: aspectH >= newBoardH ? 0 : newBoardH - aspectH,
        width: Math.max(1, Math.round(newBoardW)),
        height: aspectH,
      }
    }

    return rescaleLayersForNewBoard([layer], newBoardW, newBoardH, oldBoardW, oldBoardH)[0]
  })
}

export function fitResizedDrawingLayer(
  layers: CompositeLayer[],
  layerId: string,
  previousLayer: CompositeLayer | undefined,
  boardWidth: number,
  boardHeight: number,
  mode: 'fit' | 'stretch',
  isHouse: boolean
): CompositeLayer[] {
  return layers.map((layer) => {
    if (layer.id !== layerId) return layer
    if (layers.length <= 1 || !previousLayer) {
      return fitLayerForStudioBoard(layer, boardWidth, boardHeight, mode, isHouse)
    }

    const prevOrigW = Math.max(1, previousLayer.origWidth || previousLayer.width)
    const prevOrigH = Math.max(1, previousLayer.origHeight || previousLayer.height)
    const nextOrigW = Math.max(1, layer.origWidth || layer.width)
    const nextOrigH = Math.max(1, layer.origHeight || layer.height)
    const pxScale = Math.min(previousLayer.width / prevOrigW, previousLayer.height / prevOrigH)
    let drawW = Math.max(1, Math.round(nextOrigW * pxScale))
    let drawH = Math.max(1, Math.round(nextOrigH * pxScale))

    const maxH = isHouse ? Math.max(boardHeight, Math.round(boardWidth * (nextOrigH / nextOrigW))) : boardHeight
    if (drawW > boardWidth || drawH > maxH) {
      return fitLayerForStudioBoard(layer, boardWidth, boardHeight, mode, isHouse)
    }

    const x = Math.max(0, Math.min(Math.max(0, boardWidth - drawW), Math.round(previousLayer.x)))
    const y = Math.max(0, Math.min(Math.max(0, maxH - drawH), Math.round(previousLayer.y)))
    return {
      ...layer,
      origWidth: nextOrigW,
      origHeight: nextOrigH,
      x,
      y,
      width: drawW,
      height: drawH,
    }
  })
}

export function shouldPreserveSingleLayerRaster(
  stageW: number,
  stageH: number,
  isHouse: boolean,
  layers: CompositeLayer[]
): boolean {
  if (!isHouse || layers.length !== 1) return false
  const layer = layers[0]
  if (!layer.dataUrl || layer.flipH || (layer.opacity ?? 1) < 0.999) return false
  if (Math.abs(layer.x) > 1 || Math.abs(layer.y) > 1) return false
  if (Math.abs(layer.width - stageW) > 1.5 || Math.abs(layer.height - stageH) > 1.5) return false
  const origW = layer.origWidth || layer.width
  const origH = layer.origHeight || layer.height
  if (origW <= 0 || origH <= 0 || stageW <= 0 || stageH <= 0) return false
  const origRatio = origW / origH
  const stageRatio = stageW / stageH
  return Math.abs(origRatio - stageRatio) / Math.max(origRatio, stageRatio) <= 0.025
}

export function applyPixelLayer(
  layers: CompositeLayer[],
  selectedId: string | null,
  edit: PixelLayerEdit,
  boardWidth: number,
  boardHeight: number,
  isHouse = false
): CompositeLayer[] {
  const selected = layers.find((layer) => layer.id === selectedId)
  if (!selected) {
    const layout =
      edit.width === boardWidth && edit.height === boardHeight
        ? { x: 0, y: 0, width: boardWidth, height: boardHeight }
        : fitLayerForStudioBoard(
            { x: 0, y: 0, width: edit.width, height: edit.height, origWidth: edit.width, origHeight: edit.height },
            boardWidth,
            boardHeight,
            'fit',
            isHouse
          )
    return [
      ...layers,
      {
        id: selectedId || generateUUID(),
        clipId: generateUUID(),
        name: 'Desenho',
        dataUrl: edit.dataUrl,
        x: layout.x,
        y: layout.y,
        width: layout.width,
        height: layout.height,
        origWidth: edit.width,
        origHeight: edit.height,
        preservedRaster: edit.preservedRaster,
        flipH: false,
        opacity: 1,
      },
    ]
  }
  return layers.map((layer) => {
    if (layer.id !== selectedId) return layer
    const bounds = edit.bounds
    const scaleX = bounds ? layer.width / bounds.sourceWidth : 1
    const scaleY = bounds ? layer.height / bounds.sourceHeight : 1
    return {
      ...layer,
      dataUrl: edit.dataUrl,
      origWidth: edit.width,
      origHeight: edit.height,
      preservedRaster: edit.preservedRaster,
      ...(bounds
        ? {
            x: layer.x + (layer.flipH ? bounds.sourceWidth - bounds.x - bounds.width : bounds.x) * scaleX,
            y: layer.y + bounds.y * scaleY,
            width: bounds.width * scaleX,
            height: bounds.height * scaleY,
          }
        : {}),
    }
  })
}

export function frameLayersWithActiveEdits(
  frames: CompositeLayer[][],
  index: number | null,
  layers: CompositeLayer[]
): CompositeLayer[][] {
  const next = [...frames]
  next[Math.max(0, index ?? 0)] = layers
  return next
}

export function hydrateStudioFrames(asset: CustomAsset) {
  const directionalFrames = { down: [] as string[], left: [] as string[], up: [] as string[], right: [] as string[] }
  const directionalFrameLayers = {
    down: [] as CompositeLayer[][],
    left: [] as CompositeLayer[][],
    up: [] as CompositeLayer[][],
    right: [] as CompositeLayer[][],
  }
  const directionalDimensions = {} as Record<
    Direction,
    { tileWidth: number; tileHeight: number; pixelWidth: number; pixelHeight: number }
  >
  const autoHydratedLayerIds: string[] = []
  const isHouse = Boolean(asset.houseShell)
  const overhangPx = asset.houseShell?.overhangPx ?? 0

  for (const direction of ['down', 'left', 'up', 'right'] as Direction[]) {
    const size = asset.directionalDimensions?.[direction]
    const pixelWidth = size?.pixelWidth || (size?.width ? size.width * 32 : asset.pixelWidth || asset.width * 32)
    const pixelHeight = size?.pixelHeight || (size?.height ? size.height * 32 : asset.pixelHeight || asset.height * 32)
    directionalDimensions[direction] = {
      tileWidth: size?.width || asset.width,
      tileHeight: size?.height || asset.height,
      pixelWidth,
      pixelHeight,
    }
    const frames = asset.directionalFrames?.[direction]
    directionalFrames[direction] = (
      typeof frames === 'string'
        ? [frames]
        : frames?.length
        ? [...frames]
        : direction === 'down'
        ? [...(asset.frames || [])]
        : []
    ).filter(Boolean)

    const layers = asset.directionalFrameLayers?.[direction] || (direction === 'down' ? asset.frameLayers : undefined)
    directionalFrameLayers[direction] = layers?.length
      ? layers.map((frame) =>
          frame.map((layer) => {
            const natural = resolveNaturalSpriteSize(layer.dataUrl)
            if (natural && (layer.origWidth !== natural.width || layer.origHeight !== natural.height)) {
              return { ...layer, origWidth: natural.width, origHeight: natural.height }
            }
            return { ...layer }
          })
        )
      : directionalFrames[direction].map((dataUrl, index) => {
          const id = `${asset.id}-${direction}-${index}`
          const natural = resolveNaturalSpriteSize(dataUrl)
          if (natural) {
            const layout = resolveHydratedLayerLayout(
              natural.width,
              natural.height,
              pixelWidth,
              pixelHeight,
              isHouse,
              overhangPx
            )
            return [
              {
                id,
                clipId: id,
                name: `Camada Base (${index + 1})`,
                dataUrl,
                x: layout.x,
                y: layout.y,
                width: layout.width,
                height: layout.height,
                origWidth: natural.width,
                origHeight: natural.height,
                flipH: false,
                opacity: 1,
              },
            ]
          }

          autoHydratedLayerIds.push(id)
          return [
            {
              id,
              clipId: id,
              name: `Camada Base (${index + 1})`,
              dataUrl,
              x: 0,
              y: 0,
              width: pixelWidth,
              height: pixelHeight,
              origWidth: pixelWidth,
              origHeight: pixelHeight,
              flipH: false,
              opacity: 1,
            },
          ]
        })
  }

  return {
    frames: directionalFrames.down,
    frameLayers: directionalFrameLayers.down,
    directionalFrames,
    directionalFrameLayers,
    directionalDimensions,
    autoHydratedLayerIds,
  }
}
