import { resizeDrawingLayer } from './custom-element/resizeDrawingLayer'
import { AssetDrawingStudio } from './custom-element/AssetDrawingStudio'
import {
  applyPixelLayer,
  cloneCompositeLayers,
  fitLayerForStudioBoard,
  fitResizedDrawingLayer,
  frameLayersWithActiveEdits,
  hydrateStudioFrames,
  rescaleLayersForStudioBoard,
  resolveCompositionStage,
  resolveHydratedLayerLayout,
  shouldPreserveSingleLayerRaster,
  type PixelLayerEdit,
} from './custom-element/assetStudioDraft'
import { generateUUID } from '../utils/uuid'
import { setRasterImageSource } from '../utils/rasterImageSource'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '../components/ui/Dialog'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../components/ui/Tabs'
import React, { useState, useRef, useEffect } from 'react'
import {
  X,
  Sparkles,
  Scissors,
  Pencil,
  Check,
  RotateCcw,
} from 'lucide-react'
import { useCustomAssetsStore } from '../store/useCustomAssetsStore'
import { useMapStore } from '../store/useMapStore'
import { useGameStore } from '../store/useGameStore'
import { PeerManager } from '../p2p/PeerManager'
import { CustomAsset, CustomAssetType, DEFAULT_FURNITURE_LIGHT, DEFAULT_HOUSE_SHELL, DirectionalDimension, FurnitureLightConfig, HouseDoorCell, HouseShellConfig } from '../types/customAsset'
import { buildHouseCollisionGrid, resolveHouseDoorCells } from '../engine/houseInterior'
import { HouseConfigControls } from './custom-element/HouseConfigControls'
import { Direction } from '../types/game'
import {
  cropImage,
  applyBackgroundRemoval,
  getTrimmedBounds,
  RGBColor,
  PRESET_BG_COLORS,
} from '../utils/imageTransparency'
import {
  resizeImageToTarget,
  calculateHighFidelityBakeScale,
  bakeLayersToDataUrl,
  bakeLayersToDataUrlSync,
} from '../utils/imageResize'
import { CropStudio, CroppedClip } from './custom-element/CropStudio'
import { CompositionStudio, CompositeLayer } from './custom-element/CompositionStudio'
import { CroppedClipsList } from './custom-element/CroppedClipsList'
import { LayerManager } from './custom-element/LayerManager'
import { AnimationTimeline } from './custom-element/AnimationTimeline'
import { TransparencyControls } from './custom-element/TransparencyControls'
import { AssetPropertiesForm } from './custom-element/AssetPropertiesForm'
import { FurnitureLightControls } from './custom-element/FurnitureLightControls'

export const CustomElementModal: React.FC = () => {
  const {
    isCustomModalOpen,
    setCustomModalOpen,
    editingAssetId,
    initialStudioMode,
    initialAssetType,
    initialCategory,
    initialIsHouse,
    updateCustomAsset,
    getAssetById,
    addCustomAsset,
    addCategory,
    getAllCategories,
  } = useCustomAssetsStore()
  const { setSelectedFurnitureDefId, setSelectedFloor, setSelectedWall, setActiveTool } = useMapStore()

  const [studioMode, setStudioMode] = useState<'draw' | 'crop' | 'compose'>(initialStudioMode || 'draw')
  const [isSaving, setIsSaving] = useState(false)
  const [saveError, setSaveError] = useState('')
  const savingRef = useRef(false)
  const newLayerId = useRef(generateUUID())
  const drawRevision = useRef(0)
  const resizeRevision = useRef(0)
  const autoHydratedLayerIdsRef = useRef<Set<string>>(new Set())
  const [isResizingCanvas, setIsResizingCanvas] = useState(false)
  const [pendingCanvasSize, setPendingCanvasSize] = useState<{ width: number; height: number } | null>(null)
  const [blankCanvasSize, setBlankCanvasSize] = useState({ width: 64, height: 64 })

  const [sourceImage, setSourceImage] = useState<HTMLImageElement | null>(null)
  const [sourceImageSrc, setSourceImageSrc] = useState<string>('')
  const [zoom, setZoom] = useState<number>(1)
  const [snapToGrid, setSnapToGrid] = useState<boolean>(true)
  const [gridSnapSize, setGridSnapSize] = useState<number>(32)
  const [isEyedropperActive, setIsEyedropperActive] = useState<boolean>(false)

  const [selection, setSelection] = useState<{ x: number; y: number; w: number; h: number }>({
    x: 0,
    y: 0,
    w: 64,
    h: 128,
  })
  const [isDraggingSelection, setIsDraggingSelection] = useState<boolean>(false)
  const [dragSelectionStart, setDragSelectionStart] = useState<{ x: number; y: number }>({ x: 0, y: 0 })

  const [enableBgRemoval, setEnableBgRemoval] = useState<boolean>(true)
  const [targetColor, setTargetColor] = useState<RGBColor>(PRESET_BG_COLORS.LPC_DARK)
  const [tolerance, setTolerance] = useState<number>(25)
  const [removeWhiteFringe, setRemoveWhiteFringe] = useState<boolean>(true)

  const [croppedClips, setCroppedClips] = useState<CroppedClip[]>([])

  const [tileWidth, setTileWidth] = useState<number>(2)
  const [tileHeight, setTileHeight] = useState<number>(2)
  const [pixelWidth, setPixelWidth] = useState<number>(64)
  const [pixelHeight, setPixelHeight] = useState<number>(64)
  const [compositeBoardWidth, setCompositeBoardWidth] = useState<number>(64)
  const [compositeBoardHeight, setCompositeBoardHeight] = useState<number>(64)
  const [scaleFitMode, setScaleFitMode] = useState<'fit' | 'stretch'>('fit')
  const [compositeLayers, setCompositeLayers] = useState<CompositeLayer[]>([])
  const [selectedLayerId, setSelectedLayerId] = useState<string | null>(null)
  const [isDraggingLayer, setIsDraggingLayer] = useState<boolean>(false)
  const [dragLayerStart, setDragLayerStart] = useState<{ mouseX: number; mouseY: number; layerX: number; layerY: number }>({
    mouseX: 0,
    mouseY: 0,
    layerX: 0,
    layerY: 0,
  })

  const [collisionFromSprite, setCollisionFromSprite] = useState(false)
  const [furnitureLight, setFurnitureLight] = useState<FurnitureLightConfig>({ ...DEFAULT_FURNITURE_LIGHT })
  const [isHouse, setIsHouse] = useState(false)
  const [houseShellConfig, setHouseShellConfig] = useState<HouseShellConfig>({ ...DEFAULT_HOUSE_SHELL })
  const [doorGrid, setDoorGrid] = useState<boolean[][]>([
    [false, false],
    [false, false],
  ])
  const [composeTool, setComposeTool] = useState<'move' | 'collision' | 'seat' | 'door'>('move')
  const [composeZoom, setComposeZoom] = useState<number>(2)
  const [showCollisionOverlay, setShowCollisionOverlay] = useState<boolean>(true)
  const [isPaintingCollision, setIsPaintingCollision] = useState<boolean>(false)
  const [collisionPaintValue, setCollisionPaintValue] = useState<boolean>(true)

  const [collisionGrid, setCollisionGrid] = useState<boolean[][]>(() => {
    const grid: boolean[][] = []
    for (let r = 0; r < 2; r++) {
      const row: boolean[] = []
      for (let c = 0; c < 2; c++) {
        row.push(false)
      }
      grid.push(row)
    }
    return grid
  })

  const [frames, setFrames] = useState<string[]>([])
  const [frameLayerStates, setFrameLayerStates] = useState<CompositeLayer[][]>([])
  const [selectedFrameIdx, setSelectedFrameIdx] = useState<number | null>(0)
  const [frameRateMs, setFrameRateMs] = useState<number>(160)
  const [isPlayingAnim, setIsPlayingAnim] = useState<boolean>(true)
  const [currentPreviewFrameIdx, setCurrentPreviewFrameIdx] = useState<number>(0)

  const [activeDirection, setActiveDirection] = useState<Direction>('down')
  const [directionalFrames, setDirectionalFrames] = useState<Record<Direction, string[]>>({
    down: [],
    left: [],
    up: [],
    right: [],
  })
  const [directionalFrameLayers, setDirectionalFrameLayers] = useState<Record<Direction, CompositeLayer[][]>>({
    down: [],
    left: [],
    up: [],
    right: [],
  })
  const [directionalDimensions, setDirectionalDimensions] = useState<Record<Direction, {
    tileWidth: number
    tileHeight: number
    pixelWidth: number
    pixelHeight: number
  }>>({
    down: { tileWidth: 2, tileHeight: 2, pixelWidth: 64, pixelHeight: 64 },
    left: { tileWidth: 2, tileHeight: 2, pixelWidth: 64, pixelHeight: 64 },
    up: { tileWidth: 2, tileHeight: 2, pixelWidth: 64, pixelHeight: 64 },
    right: { tileWidth: 2, tileHeight: 2, pixelWidth: 64, pixelHeight: 64 },
  })
  const [directionalCollisionGrids, setDirectionalCollisionGrids] = useState<Partial<Record<Direction, boolean[][]>>>({})
  const [seatGrid, setSeatGrid] = useState<boolean[][]>([[false, false], [false, false]])
  const [directionalSeatGrids, setDirectionalSeatGrids] = useState<Partial<Record<Direction, boolean[][]>>>({})

  const handleSelectDirection = (newDir: Direction) => {
    if (newDir === activeDirection) return
    drawRevision.current++

    const currentBoardLayers = cloneCompositeLayers(compositeLayers)
    let currentFrameList = [...frames]
    const currentFrameLayers = frameLayersWithActiveEdits(frameLayerStates, selectedFrameIdx, compositeLayers)

    if (currentFrameList.length === 0 && currentBoardLayers.length > 0) {
      const syncBaked = bakeStudioFrameSync(
        compositeBoardWidth,
        compositeBoardHeight,
        currentBoardLayers,
        cachedLayerImages
      )
      if (syncBaked) {
        currentFrameList = [syncBaked]
      }
    }

    const updatedLayers: Record<Direction, CompositeLayer[][]> = {
      ...directionalFrameLayers,
      [activeDirection]:
        currentFrameLayers.length > 0
          ? currentFrameLayers
          : currentBoardLayers.length > 0
          ? [currentBoardLayers]
          : [],
    }
    const updatedFrames: Record<Direction, string[]> = {
      ...directionalFrames,
      [activeDirection]: currentFrameList,
    }
    const updatedDims = {
      ...directionalDimensions,
      [activeDirection]: {
        tileWidth,
        tileHeight,
        pixelWidth: pixelWidth || tileWidth * 32,
        pixelHeight: pixelHeight || tileHeight * 32,
      },
    }
    const updatedCollisions = {
      ...directionalCollisionGrids,
      [activeDirection]: collisionGrid,
    }
    const updatedSeats = { ...directionalSeatGrids, [activeDirection]: seatGrid }

    setDirectionalFrameLayers(updatedLayers)
    setDirectionalFrames(updatedFrames)
    setDirectionalDimensions(updatedDims)
    setDirectionalCollisionGrids(updatedCollisions)
    setDirectionalSeatGrids(updatedSeats)

    setActiveDirection(newDir)

    const targetDim = updatedDims[newDir] || updatedDims.down || {
      tileWidth: 2,
      tileHeight: 2,
      pixelWidth: 64,
      pixelHeight: 64,
    }

    setTileWidth(targetDim.tileWidth)
    setTileHeight(targetDim.tileHeight)
    setPixelWidth(targetDim.pixelWidth)
    setPixelHeight(targetDim.pixelHeight)
    setCompositeBoardWidth(targetDim.pixelWidth)
    setCompositeBoardHeight(targetDim.pixelHeight)
    setSeatGrid(updatedSeats[newDir] || Array.from({ length: Math.ceil(targetDim.tileHeight) },
      () => Array(Math.ceil(targetDim.tileWidth)).fill(false)))

    if (updatedCollisions[newDir] && updatedCollisions[newDir]!.length === Math.ceil(targetDim.tileHeight)) {
      setCollisionGrid(updatedCollisions[newDir]!)
    } else {
      const newGrid: boolean[][] = []
      for (let r = 0; r < targetDim.tileHeight; r++) {
        const row: boolean[] = []
        for (let c = 0; c < targetDim.tileWidth; c++) {
          row.push(false)
        }
        newGrid.push(row)
      }
      setCollisionGrid(newGrid)
    }

    const nextFrames = updatedFrames[newDir] || []
    const nextLayers = updatedLayers[newDir] || []

    setFrames(nextFrames)
    setFrameLayerStates(nextLayers)
    setSelectedFrameIdx(nextFrames.length > 0 ? 0 : null)

    if (nextLayers.length > 0 && nextLayers[0]?.length > 0) {
      setCompositeLayers(cloneCompositeLayers(nextLayers[0]))
      setSelectedLayerId(nextLayers[0][0]?.id || null)
    } else {
      setCompositeLayers([])
      setSelectedLayerId(null)
    }
  }

  const handleCopyFromDownDirection = () => {
    let sourceLayers: CompositeLayer[] = []
    if (
      directionalFrameLayers.down &&
      directionalFrameLayers.down.length > 0 &&
      directionalFrameLayers.down[0].length > 0
    ) {
      sourceLayers = directionalFrameLayers.down[0]
    } else if (activeDirection === 'down' && compositeLayers.length > 0) {
      sourceLayers = compositeLayers
    }

    if (!sourceLayers || sourceLayers.length === 0) {
      alert('Não há camadas configuradas na visão de Frente (⬇️) para copiar.')
      return
    }

    const copied = sourceLayers.map((layer, idx) => ({
      ...layer,
      id: `layer_${activeDirection}_copy_${Date.now()}_${idx}`,
    }))

    setCompositeLayers(copied)
    setSelectedLayerId(copied[0]?.id || null)
  }

  const handleAutoMirrorLeftRight = () => {
    const oppositeDir: Direction = activeDirection === 'right' ? 'left' : 'right'
    const oppositeDim = directionalDimensions[oppositeDir]

    if (compositeLayers.length === 0) {
      const oppositeLayers = directionalFrameLayers[oppositeDir]?.[0]
      if (oppositeLayers && oppositeLayers.length > 0) {
        if (oppositeDim) {
          setTileWidth(oppositeDim.tileWidth)
          setTileHeight(oppositeDim.tileHeight)
          setPixelWidth(oppositeDim.pixelWidth)
          setPixelHeight(oppositeDim.pixelHeight)
          setCompositeBoardWidth(oppositeDim.pixelWidth)
          setCompositeBoardHeight(oppositeDim.pixelHeight)
          setDirectionalDimensions((prev) => ({
            ...prev,
            [activeDirection]: { ...oppositeDim },
          }))
        }

        const boardW = oppositeDim ? oppositeDim.pixelWidth : compositeBoardWidth
        const mirrored = oppositeLayers.map((l, idx) => ({
          ...l,
          id: `layer_${activeDirection}_mirrored_${Date.now()}_${idx}`,
          x: Math.max(0, boardW - (l.x + l.width)),
          flipH: !l.flipH,
        }))
        setCompositeLayers(mirrored)
        setSelectedLayerId(mirrored[0]?.id || null)
        return
      }
      alert('Adicione camadas primeiro ou configure o lado oposto para espelhar.')
      return
    }

    setCompositeLayers((prev) =>
      prev.map((l) => ({
        ...l,
        x: Math.max(0, compositeBoardWidth - (l.x + l.width)),
        flipH: !l.flipH,
      }))
    )
  }

  const [elementName, setElementName] = useState<string>('Meu Elemento Composto')
  const [elementType, setElementType] = useState<CustomAssetType>(initialAssetType || 'furniture')
  const [category, setCategory] = useState<string>('Geral')
  const [isCreatingNewCategory, setIsCreatingNewCategory] = useState<boolean>(false)
  const [newCategoryName, setNewCategoryName] = useState<string>('')

  const mainCanvasRef = useRef<HTMLCanvasElement>(null!)
  const composeCanvasRef = useRef<HTMLCanvasElement>(null!)
  const singlePreviewCanvasRef = useRef<HTMLCanvasElement>(null!)
  const animCanvasRef = useRef<HTMLCanvasElement>(null!)
  const fileInputRef = useRef<HTMLInputElement>(null!)

  const setBoardSizeInTiles = (wTiles: number, hTiles: number) => {
    const targetW = Math.max(1, Math.min(4096, Math.round(wTiles * 32)))
    const targetH = Math.max(1, Math.min(4096, Math.round(hTiles * 32)))
    const w = targetW / 32
    const h = targetH / 32
    const prevW = compositeBoardWidth
    const prevH = compositeBoardHeight
    const forHouse = elementType === 'furniture' && isHouse
    autoHydratedLayerIdsRef.current.clear()
    setTileWidth(w)
    setTileHeight(h)
    setPixelWidth(targetW)
    setPixelHeight(targetH)
    setCompositeBoardWidth(targetW)
    setCompositeBoardHeight(targetH)
    setCompositeLayers((prev) => rescaleLayersForStudioBoard(prev, targetW, targetH, prevW, prevH, forHouse))
    setFrameLayerStates((prev) =>
      prev.map((layers) => rescaleLayersForStudioBoard(layers, targetW, targetH, prevW, prevH, forHouse))
    )
    if (elementType === 'furniture') {
      setDirectionalDimensions((prev) => ({
        ...prev,
        [activeDirection]: {
          tileWidth: w,
          tileHeight: h,
          pixelWidth: targetW,
          pixelHeight: targetH,
        },
      }))
    }
  }

  const setPixelSize = (pxW: number, pxH: number) => {
    const w = Math.max(1, Math.min(4096, pxW))
    const h = Math.max(1, Math.min(4096, pxH))
    const prevW = compositeBoardWidth
    const prevH = compositeBoardHeight
    const tW = w / 32
    const tH = h / 32
    const forHouse = elementType === 'furniture' && isHouse
    autoHydratedLayerIdsRef.current.clear()
    setPixelWidth(w)
    setPixelHeight(h)
    setTileWidth(tW)
    setTileHeight(tH)
    setCompositeBoardWidth(w)
    setCompositeBoardHeight(h)
    setCompositeLayers((prev) => rescaleLayersForStudioBoard(prev, w, h, prevW, prevH, forHouse))
    setFrameLayerStates((prev) =>
      prev.map((layers) => rescaleLayersForStudioBoard(layers, w, h, prevW, prevH, forHouse))
    )
    if (w <= 16 || h <= 16) {
      setComposeZoom((z) => Math.max(z, 8))
    }
    if (elementType === 'furniture') {
      setDirectionalDimensions((prev) => ({
        ...prev,
        [activeDirection]: {
          tileWidth: tW,
          tileHeight: tH,
          pixelWidth: w,
          pixelHeight: h,
        },
      }))
    }
  }

  const handleFitLayersToBoard = () => {
    const forHouse = elementType === 'furniture' && isHouse
    setCompositeLayers((prev) => {
      if (prev.length === 0) return prev
      const next = prev.map((layer) => {
        if (!selectedLayerId || layer.id === selectedLayerId) {
          autoHydratedLayerIdsRef.current.delete(layer.id)
          return fitLayerForStudioBoard(layer, compositeBoardWidth, compositeBoardHeight, scaleFitMode, forHouse)
        }
        return layer
      })
      setFrameLayerStates((framesPrev) => frameLayersWithActiveEdits(framesPrev, selectedFrameIdx, next))
      return next
    })
  }

  useEffect(() => {
    setSeatGrid(prev => Array.from({ length: Math.ceil(tileHeight) }, (_, r) =>
      Array.from({ length: Math.ceil(tileWidth) }, (_, c) => prev[r]?.[c] ?? false)))
    setDoorGrid(prev => Array.from({ length: Math.ceil(tileHeight) }, (_, r) =>
      Array.from({ length: Math.ceil(tileWidth) }, (_, c) => prev[r]?.[c] ?? false)))
    setCollisionGrid((prev) => {
      const newGrid: boolean[][] = []
      for (let r = 0; r < tileHeight; r++) {
        const row: boolean[] = []
        for (let c = 0; c < tileWidth; c++) {
          if (prev[r] && prev[r][c] !== undefined) {
            row.push(prev[r][c])
          } else {
            row.push(false)
          }
        }
        newGrid.push(row)
      }
      return newGrid
    })
  }, [tileWidth, tileHeight])

  const handleSetAllCollision = (solid: boolean) => {
    setCollisionFromSprite(false)
    setCollisionGrid((prev) => prev.map((row) => row.map(() => solid)))
  }

  const handleSetBottomHalfCollision = () => {
    setCollisionFromSprite(false)
    setCollisionGrid((prev) =>
      prev.map((row, r) => row.map(() => r >= Math.floor(tileHeight / 2)))
    )
  }

  const handleSelectElementType = (newType: CustomAssetType) => {
    setElementType(newType)
    if (newType !== 'furniture') {
      setActiveDirection('down')
      setIsHouse(false)
      if (composeTool === 'seat' || composeTool === 'door') setComposeTool('move')
    }
    if (newType === 'avatar') {
      setTileWidth(1)
      setTileHeight(1)
      setCompositeBoardWidth(32)
      setCompositeBoardHeight(32)
    }
    if (!category) {
      setCategory('Geral')
    }
  }

  useEffect(() => {
    drawRevision.current++
    resizeRevision.current++
    setPendingCanvasSize(null); setIsResizingCanvas(false)
    if (!isCustomModalOpen) return


    setSaveError('')
    if (editingAssetId) {
      const asset = getAssetById(editingAssetId)
      if (asset) {
        setElementName(asset.name)
        setElementType(asset.type)
        setCollisionFromSprite(!!asset.collisionFromSprite)
        setFurnitureLight(asset.light ? { ...DEFAULT_FURNITURE_LIGHT, ...asset.light } : { ...DEFAULT_FURNITURE_LIGHT })
        if (asset.houseShell) {
          setIsHouse(true)
          setHouseShellConfig({ ...DEFAULT_HOUSE_SHELL, ...asset.houseShell })
          const doors = resolveHouseDoorCells(Math.ceil(asset.width), Math.ceil(asset.height), asset.houseShell)
          const dGrid = Array.from({ length: Math.ceil(asset.height) }, () =>
            Array(Math.ceil(asset.width)).fill(false)
          )
          for (const cell of doors) {
            if (dGrid[cell.row]?.[cell.col] !== undefined) dGrid[cell.row][cell.col] = true
          }
          setDoorGrid(dGrid)
        } else {
          setIsHouse(false)
          setHouseShellConfig({ ...DEFAULT_HOUSE_SHELL })
          setDoorGrid(Array.from({ length: Math.ceil(asset.height) }, () => Array(Math.ceil(asset.width)).fill(false)))
        }
        setCategory(asset.category || 'Geral')
        setTileWidth(asset.width)
        setTileHeight(asset.height)
        const initPxW = asset.pixelWidth || asset.width * 32
        const initPxH = asset.pixelHeight || asset.height * 32
        setPixelWidth(initPxW)
        setPixelHeight(initPxH)
        setCompositeBoardWidth(initPxW)
        setCompositeBoardHeight(initPxH)
        setFrames(asset.frames || [])
        setFrameRateMs(asset.frameRateMs || 160)
        setSeatGrid(asset.directionalSeatGrids?.down || asset.seatGrid ||
          Array.from({ length: Math.ceil(asset.height) }, () => Array(Math.ceil(asset.width)).fill(false)))
        setDirectionalSeatGrids(asset.directionalSeatGrids || {})
        setCollisionGrid(asset.collisionGrid?.length ? asset.collisionGrid :
          Array.from({ length: Math.ceil(asset.height) }, () => Array(Math.ceil(asset.width)).fill(asset.isObstacle)))

        const draft = hydrateStudioFrames(asset)
        autoHydratedLayerIdsRef.current = new Set(draft.autoHydratedLayerIds)
        setFrames(draft.frames)
        setFrameLayerStates(draft.frameLayers)
        const initialLayers = draft.frameLayers[0] || []
        setCompositeLayers(initialLayers)
        setSelectedLayerId(initialLayers[0]?.id || null)
        const initialStage = resolveCompositionStage(initPxW, initPxH, Boolean(asset.houseShell), initialLayers, asset.houseShell)
        setComposeZoom(initPxW <= 16 || initPxH <= 16 ? 8 : (initialStage.height > 256 || initialStage.width > 320 ? 1 : 2))
        setActiveDirection('down')
        setDirectionalFrames(draft.directionalFrames)
        setDirectionalFrameLayers(draft.directionalFrameLayers)
        setDirectionalDimensions(draft.directionalDimensions)
        const clips = new Map<string, CroppedClip>()
        Object.values(draft.directionalFrameLayers).flat(2).forEach(layer => {
          if (!clips.has(layer.clipId || layer.id)) clips.set(layer.clipId || layer.id, { id: layer.clipId || layer.id, name: layer.name,
            dataUrl: layer.dataUrl, width: layer.origWidth || layer.width, height: layer.origHeight || layer.height })
        })
        setCroppedClips([...clips.values()])

        if (asset.directionalCollisionGrids) {
          setDirectionalCollisionGrids(asset.directionalCollisionGrids)
        }

        setSelectedFrameIdx(0)
        setStudioMode(initialStudioMode || 'compose')
      }
    } else {
      const startAsHouse = Boolean(initialIsHouse && (initialAssetType || 'furniture') === 'furniture')
      const initW = startAsHouse ? 4 : 2
      const initH = startAsHouse ? 4 : 2
      const initPxW = initW * 32
      const initPxH = initH * 32
      setIsHouse(startAsHouse)
      setHouseShellConfig({ ...DEFAULT_HOUSE_SHELL })
      setElementName(
        startAsHouse
          ? 'Nova Casa'
          : initialAssetType === 'floor'
          ? 'Novo Piso'
          : initialAssetType === 'wall'
          ? 'Nova Parede'
          : 'Nova Mobília'
      )
      setElementType(initialAssetType || 'furniture')
      autoHydratedLayerIdsRef.current.clear()
      setBlankCanvasSize({ width: initPxW, height: initPxH })
      setCollisionFromSprite(false)
      setFurnitureLight({ ...DEFAULT_FURNITURE_LIGHT })
      setCompositeLayers([]); setFrameLayerStates([]); setFrames([]); setCroppedClips([])
      setSelectedLayerId(null); setSelectedFrameIdx(0)
      setTileWidth(initW); setTileHeight(initH); setPixelWidth(initPxW); setPixelHeight(initPxH)
      setCompositeBoardWidth(initPxW); setCompositeBoardHeight(initPxH)
      setSourceImage(null); setSourceImageSrc(''); setSaveError('')
      setActiveDirection('down')
      setDirectionalFrames({ down: [], left: [], up: [], right: [] })
      setDirectionalFrameLayers({ down: [], left: [], up: [], right: [] })
      setDirectionalDimensions({
        down: { tileWidth: initW, tileHeight: initH, pixelWidth: initPxW, pixelHeight: initPxH },
        left: { tileWidth: initW, tileHeight: initH, pixelWidth: initPxW, pixelHeight: initPxH },
        up: { tileWidth: initW, tileHeight: initH, pixelWidth: initPxW, pixelHeight: initPxH },
        right: { tileWidth: initW, tileHeight: initH, pixelWidth: initPxW, pixelHeight: initPxH },
      })
      setDirectionalCollisionGrids({})
      setDirectionalSeatGrids({})
      setSeatGrid(Array.from({ length: initH }, () => Array(initW).fill(false)))
      if (startAsHouse) {
        const defaultDoorCols = [1, 2]
        const initShell: HouseShellConfig = { ...DEFAULT_HOUSE_SHELL, doorCols: defaultDoorCols }
        setCollisionGrid(buildHouseCollisionGrid(initW, initH, initShell))
        const dGrid = Array.from({ length: initH }, () => Array(initW).fill(false))
        dGrid[initH - 1][1] = true
        dGrid[initH - 1][2] = true
        setDoorGrid(dGrid)
      } else {
        setCollisionGrid(Array.from({ length: initH }, () => Array(initW).fill(false)))
        setDoorGrid(Array.from({ length: initH }, () => Array(initW).fill(false)))
      }
      setCategory(initialCategory || 'Geral')
      setStudioMode(initialStudioMode || 'draw')
    }
  }, [isCustomModalOpen, editingAssetId, initialStudioMode, initialCategory, initialAssetType, initialIsHouse])

  useEffect(() => {
    if (!isPlayingAnim || frames.length <= 1) return
    const interval = setInterval(() => {
      setCurrentPreviewFrameIdx((prev) => (prev + 1) % frames.length)
    }, frameRateMs)
    return () => clearInterval(interval)
  }, [isPlayingAnim, frames.length, frameRateMs])

  useEffect(() => {
    const canvas = mainCanvasRef.current
    if (!canvas || !sourceImage) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    canvas.width = sourceImage.naturalWidth * zoom
    canvas.height = sourceImage.naturalHeight * zoom

    ctx.imageSmoothingEnabled = false
    ctx.clearRect(0, 0, canvas.width, canvas.height)
    ctx.drawImage(sourceImage, 0, 0, canvas.width, canvas.height)

    const effectiveSnap = snapToGrid ? Math.max(1, gridSnapSize) : 1
    if (snapToGrid && effectiveSnap > 1) {
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.15)'
      ctx.lineWidth = 1
      const gridPx = effectiveSnap * zoom
      for (let x = 0; x <= canvas.width; x += gridPx) {
        ctx.beginPath()
        ctx.moveTo(x + 0.5, 0)
        ctx.lineTo(x + 0.5, canvas.height)
        ctx.stroke()
      }
      for (let y = 0; y <= canvas.height; y += gridPx) {
        ctx.beginPath()
        ctx.moveTo(0, y + 0.5)
        ctx.lineTo(canvas.width, y + 0.5)
        ctx.stroke()
      }
    }

    const sx = Math.round(selection.x * zoom)
    const sy = Math.round(selection.y * zoom)
    const sw = Math.round(selection.w * zoom)
    const sh = Math.round(selection.h * zoom)

    ctx.fillStyle = 'rgba(0, 0, 0, 0.42)'
    if (sy > 0) ctx.fillRect(0, 0, canvas.width, sy)
    if (sy + sh < canvas.height) ctx.fillRect(0, sy + sh, canvas.width, canvas.height - (sy + sh))
    if (sx > 0) ctx.fillRect(0, sy, sx, sh)
    if (sx + sw < canvas.width) ctx.fillRect(sx + sw, sy, canvas.width - (sx + sw), sh)

    if (enableBgRemoval) {
      const processed = getProcessedSelectionCanvas()
      if (processed) {
        ctx.clearRect(sx, sy, sw, sh)
        ctx.drawImage(processed, sx, sy, sw, sh)
      }
    }

    ctx.fillStyle = 'rgba(59, 130, 246, 0.12)'
    ctx.fillRect(sx, sy, sw, sh)

    ctx.strokeStyle = '#3b82f6'
    ctx.lineWidth = 2
    ctx.strokeRect(sx + 0.5, sy + 0.5, Math.max(1, sw - 1), Math.max(1, sh - 1))

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.7)'
    ctx.lineWidth = 1
    ctx.setLineDash([4, 4])
    ctx.strokeRect(sx + 0.5, sy + 0.5, Math.max(1, sw - 1), Math.max(1, sh - 1))
    ctx.setLineDash([])

    const handleRadius = 4.5
    const handlePoints = [
      [sx, sy],
      [sx + sw / 2, sy],
      [sx + sw, sy],
      [sx + sw, sy + sh / 2],
      [sx + sw, sy + sh],
      [sx + sw / 2, sy + sh],
      [sx, sy + sh],
      [sx, sy + sh / 2],
    ]

    handlePoints.forEach(([hx, hy]) => {
      ctx.fillStyle = '#ffffff'
      ctx.strokeStyle = '#2563eb'
      ctx.lineWidth = 2
      ctx.beginPath()
      ctx.arc(hx, hy, handleRadius, 0, Math.PI * 2)
      ctx.fill()
      ctx.stroke()
    })

    const label = `${selection.w} × ${selection.h} px`
    ctx.font = 'bold 11px monospace'
    const textMetrics = ctx.measureText(label)
    const textW = textMetrics.width
    const pillW = textW + 14
    const pillH = 18
    const pillX = Math.max(4, Math.min(canvas.width - pillW - 4, sx + (sw - pillW) / 2))
    const pillY = sy >= 24 ? sy - 22 : sy + sh + 6

    ctx.fillStyle = 'rgba(15, 23, 42, 0.92)'
    ctx.strokeStyle = '#3b82f6'
    ctx.lineWidth = 1
    ctx.beginPath()
    ctx.roundRect(pillX, pillY, pillW, pillH, 5)
    ctx.fill()
    ctx.stroke()

    ctx.fillStyle = '#38bdf8'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(label, pillX + pillW / 2, pillY + pillH / 2 + 0.5)
  }, [
    sourceImage,
    zoom,
    selection,
    snapToGrid,
    gridSnapSize,
    studioMode,
    isCustomModalOpen,
    enableBgRemoval,
    targetColor,
    tolerance,
    removeWhiteFringe,
  ])

  const getProcessedSelectionCanvas = (): HTMLCanvasElement | null => {
    if (!sourceImage || selection.w <= 0 || selection.h <= 0) return null
    const rawCrop = cropImage(sourceImage, selection.x, selection.y, selection.w, selection.h)
    if (enableBgRemoval) {
      return applyBackgroundRemoval(rawCrop, targetColor, tolerance, removeWhiteFringe)
    }
    return rawCrop
  }

  const [cachedLayerImages, setCachedLayerImages] = useState<{ [id: string]: HTMLImageElement }>({})

  const compositionStage = resolveCompositionStage(
    compositeBoardWidth,
    compositeBoardHeight,
    elementType === 'furniture' && isHouse,
    compositeLayers,
    houseShellConfig
  )

  const bakeStudioFrameSync = (
    boardW: number,
    boardH: number,
    layers: CompositeLayer[],
    imageCache?: Record<string, HTMLImageElement>,
    forHouse = elementType === 'furniture' && isHouse
  ): string | null => {
    if (layers.length === 0) return null
    const stage = resolveCompositionStage(boardW, boardH, forHouse, layers, houseShellConfig)
    if (shouldPreserveSingleLayerRaster(stage.width, stage.height, forHouse, layers)) {
      return layers[0].dataUrl
    }
    return bakeLayersToDataUrlSync(stage.width, stage.height, layers, imageCache)
  }

  const bakeStudioFrame = async (
    boardW: number,
    boardH: number,
    layers: CompositeLayer[],
    imageCache?: Record<string, HTMLImageElement>,
    forHouse = elementType === 'furniture' && isHouse
  ): Promise<string> => {
    if (layers.length === 0) return ''
    const stage = resolveCompositionStage(boardW, boardH, forHouse, layers, houseShellConfig)
    if (shouldPreserveSingleLayerRaster(stage.width, stage.height, forHouse, layers)) {
      return layers[0].dataUrl
    }
    return bakeLayersToDataUrl(stage.width, stage.height, layers, imageCache)
  }

  useEffect(() => {
    let cancelled = false
    const newCache: { [id: string]: HTMLImageElement } = {}
    let loadedCount = 0
    const total = compositeLayers.length

    if (total === 0) {
      setCachedLayerImages({})
      return
    }

    const finalize = () => {
      if (cancelled) return
      loadedCount++
      if (loadedCount === total) {
        setCachedLayerImages(newCache)
        const pendingIds = autoHydratedLayerIdsRef.current
        if (pendingIds.size > 0) {
          const forHouse = elementType === 'furniture' && isHouse
          let repairedAny = false
          const repaired = compositeLayers.map((layer) => {
            if (!pendingIds.has(layer.id)) return layer
            const loaded = newCache[layer.id]
            pendingIds.delete(layer.id)
            if (!loaded || !loaded.naturalWidth || !loaded.naturalHeight) return layer
            if (loaded.naturalWidth === layer.origWidth && loaded.naturalHeight === layer.origHeight) return layer
            repairedAny = true
            const layout = resolveHydratedLayerLayout(
              loaded.naturalWidth,
              loaded.naturalHeight,
              compositeBoardWidth,
              compositeBoardHeight,
              forHouse,
              houseShellConfig.overhangPx ?? 0
            )
            return {
              ...layer,
              x: layout.x,
              y: layout.y,
              width: layout.width,
              height: layout.height,
              origWidth: loaded.naturalWidth,
              origHeight: loaded.naturalHeight,
            }
          })
          if (repairedAny) {
            setCompositeLayers(repaired)
            setFrameLayerStates((prev) => frameLayersWithActiveEdits(prev, selectedFrameIdx, repaired))
          }
        }
      }
    }

    compositeLayers.forEach((layer) => {
      const img = new Image()
      img.onload = finalize
      img.onerror = finalize
      setRasterImageSource(img, layer.dataUrl)
      newCache[layer.id] = img
    })

    return () => {
      cancelled = true
    }
  }, [compositeLayers])

  useEffect(() => {
    const canvas = composeCanvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const renderZoom = composeZoom
    const stageW = compositionStage.width
    const stageH = compositionStage.height
    const footprintOffsetY = compositionStage.footprintOffsetY
    canvas.width = stageW * renderZoom
    canvas.height = stageH * renderZoom

    ctx.imageSmoothingEnabled = false
    ctx.clearRect(0, 0, canvas.width, canvas.height)

    const tileSize = 16
    for (let y = 0; y < canvas.height; y += tileSize) {
      for (let x = 0; x < canvas.width; x += tileSize) {
        ctx.fillStyle = (x / tileSize + y / tileSize) % 2 === 0 ? '#181a20' : '#22252e'
        ctx.fillRect(x, y, tileSize, tileSize)
      }
    }

    if (snapToGrid) {
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.15)'
      ctx.lineWidth = 1
      const gridPx = 32 * renderZoom
      for (let x = 0; x <= canvas.width; x += gridPx) {
        ctx.beginPath()
        ctx.moveTo(x + 0.5, 0)
        ctx.lineTo(x + 0.5, canvas.height)
        ctx.stroke()
      }
      const gridOriginY = (footprintOffsetY * renderZoom) % gridPx
      for (let y = gridOriginY; y <= canvas.height; y += gridPx) {
        ctx.beginPath()
        ctx.moveTo(0, y + 0.5)
        ctx.lineTo(canvas.width, y + 0.5)
        ctx.stroke()
      }
    }

    compositeLayers.forEach((layer) => {
      const img = cachedLayerImages[layer.id]
      if (!img || !img.complete) return

      ctx.save()
      ctx.globalAlpha = layer.opacity ?? 1

      const drawX = layer.x * renderZoom
      const drawY = layer.y * renderZoom
      const drawW = layer.width * renderZoom
      const drawH = layer.height * renderZoom

      if (layer.flipH) {
        ctx.translate(drawX + drawW, drawY)
        ctx.scale(-1, 1)
        ctx.drawImage(img, 0, 0, drawW, drawH)
      } else {
        ctx.drawImage(img, drawX, drawY, drawW, drawH)
      }

      if (composeTool === 'move' && layer.id === selectedLayerId) {
        ctx.strokeStyle = '#38bdf8'
        ctx.lineWidth = 2
        ctx.setLineDash([4, 4])
        ctx.strokeRect(drawX + 0.5, drawY + 0.5, drawW - 1, drawH - 1)
        ctx.setLineDash([])
      }

      ctx.restore()
    })

    if (footprintOffsetY > 0) {
      const lineY = footprintOffsetY * renderZoom + 0.5
      ctx.save()
      ctx.strokeStyle = 'rgba(245, 158, 11, 0.7)'
      ctx.lineWidth = 1.5
      ctx.setLineDash([6, 4])
      ctx.beginPath()
      ctx.moveTo(0, lineY)
      ctx.lineTo(canvas.width, lineY)
      ctx.stroke()
      ctx.setLineDash([])
      ctx.restore()
    }

    if (showCollisionOverlay && collisionGrid && collisionGrid.length > 0) {
      const targetW = pixelWidth || tileWidth * 32
      const targetH = pixelHeight || tileHeight * 32
      for (let r = 0; r < tileHeight; r++) {
        for (let c = 0; c < tileWidth; c++) {
          const isSeat = elementType === 'furniture' && seatGrid[r]?.[c]
          const isDoor = elementType === 'furniture' && isHouse && doorGrid[r]?.[c]
          if (collisionGrid[r]?.[c] || isSeat || isDoor) {
            const cellLeft = c * 32
            const cellTop = footprintOffsetY + r * 32
            const cellRight = Math.min((c + 1) * 32, targetW)
            const cellBottom = footprintOffsetY + Math.min((r + 1) * 32, targetH)
            const cellW = (cellRight - cellLeft) * renderZoom
            const cellH = (cellBottom - cellTop) * renderZoom

            if (cellW > 0 && cellH > 0) {
              const bx = cellLeft * renderZoom
              const by = cellTop * renderZoom
              ctx.fillStyle = isDoor
                ? 'rgba(245, 158, 11, 0.42)'
                : isSeat
                ? 'rgba(16, 185, 129, 0.35)'
                : 'rgba(239, 68, 68, 0.25)'
              ctx.fillRect(bx, by, cellW, cellH)
              ctx.strokeStyle = isDoor ? '#f59e0b' : isSeat ? '#10b981' : '#ef4444'
              ctx.lineWidth = 2
              ctx.strokeRect(bx + 1, by + 1, cellW - 2, cellH - 2)
            }
          }
        }
      }
    }
  }, [
    compositeLayers,
    selectedLayerId,
    compositeBoardWidth,
    compositeBoardHeight,
    compositionStage.width,
    compositionStage.height,
    compositionStage.footprintOffsetY,
    snapToGrid,
    cachedLayerImages,
    studioMode,
    isCustomModalOpen,
    showCollisionOverlay,
    collisionGrid,
    seatGrid,
    doorGrid,
    isHouse,
    elementType,
    composeTool,
    composeZoom,
    tileWidth,
    tileHeight,
    pixelWidth,
    pixelHeight,
  ])

  useEffect(() => {
    const animCanvas = animCanvasRef.current
    if (!animCanvas) return
    const ctx = animCanvas.getContext('2d')
    if (!ctx) return

    ctx.clearRect(0, 0, animCanvas.width, animCanvas.height)

    const tileSize = 8
    for (let y = 0; y < animCanvas.height; y += tileSize) {
      for (let x = 0; x < animCanvas.width; x += tileSize) {
        ctx.fillStyle = (x / tileSize + y / tileSize) % 2 === 0 ? '#1e2029' : '#2b2d38'
        ctx.fillRect(x, y, tileSize, tileSize)
      }
    }

    const currentFrameData = frames[currentPreviewFrameIdx] || frames[0]
    if (!currentFrameData) return

    const img = new Image()
    setRasterImageSource(img, currentFrameData)
    img.onload = () => {
      ctx.imageSmoothingEnabled = false
      const maxDim = Math.max(img.width, img.height)
      const scale = (animCanvas.width - 16) / maxDim
      const drawW = img.width * scale
      const drawH = img.height * scale
      const offX = (animCanvas.width - drawW) / 2
      const offY = (animCanvas.height - drawH) / 2
      ctx.drawImage(img, offX, offY, drawW, drawH)
    }
  }, [frames, currentPreviewFrameIdx])

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    processFile(file)
    e.target.value = ''
  }

  const processFile = (file: File) => {
    if (!file.type.startsWith('image/')) {
      console.warn('[CustomElementModal] dropped file is not an image:', file.type)
      return
    }

    const reader = new FileReader()
    reader.onload = (event) => {
      const dataUrl = event.target?.result as string
      const img = new Image()
      setRasterImageSource(img, dataUrl)
      img.onload = () => {
        setSourceImage(img)
        setSourceImageSrc(dataUrl)
        setSelection({ x: 0, y: 0, w: Math.min(64, img.naturalWidth), h: Math.min(64, img.naturalHeight) })
        if (img.naturalWidth > 640 || img.naturalHeight > 480) {
          const autoFitZoom = Math.max(0.15, Math.min(1, Math.min(640 / img.naturalWidth, 480 / img.naturalHeight)))
          setZoom(Math.round(autoFitZoom * 100) / 100)
        } else {
          setZoom(1)
        }
      }
    }
    reader.readAsDataURL(file)
  }

  type CropDragMode =
    | 'none'
    | 'create'
    | 'move'
    | 'nw'
    | 'n'
    | 'ne'
    | 'e'
    | 'se'
    | 's'
    | 'sw'
    | 'w'

  const cropDragRef = useRef<{
    isDragging: boolean
    mode: CropDragMode
    startClientX: number
    startClientY: number
    startMouseImgX: number
    startMouseImgY: number
    origSelection: { x: number; y: number; w: number; h: number }
  }>({
    isDragging: false,
    mode: 'none',
    startClientX: 0,
    startClientY: 0,
    startMouseImgX: 0,
    startMouseImgY: 0,
    origSelection: { x: 0, y: 0, w: 0, h: 0 },
  })

  const getCropInteractionAtPoint = (
    clientX: number,
    clientY: number,
    rect: DOMRect
  ): { mode: CropDragMode; cursor: string } => {
    if (isEyedropperActive) {
      return { mode: 'none', cursor: 'crosshair' }
    }

    const mx = clientX - rect.left
    const my = clientY - rect.top

    const sx = selection.x * zoom
    const sy = selection.y * zoom
    const sw = selection.w * zoom
    const sh = selection.h * zoom

    const HANDLE_HIT_R = 9

    const handlePoints: { mode: CropDragMode; x: number; y: number; cursor: string }[] = [
      { mode: 'nw', x: sx, y: sy, cursor: 'nwse-resize' },
      { mode: 'n', x: sx + sw / 2, y: sy, cursor: 'ns-resize' },
      { mode: 'ne', x: sx + sw, y: sy, cursor: 'nesw-resize' },
      { mode: 'e', x: sx + sw, y: sy + sh / 2, cursor: 'ew-resize' },
      { mode: 'se', x: sx + sw, y: sy + sh, cursor: 'nwse-resize' },
      { mode: 's', x: sx + sw / 2, y: sy + sh, cursor: 'ns-resize' },
      { mode: 'sw', x: sx, y: sy + sh, cursor: 'nesw-resize' },
      { mode: 'w', x: sx, y: sy + sh / 2, cursor: 'ew-resize' },
    ]

    for (const h of handlePoints) {
      const dx = mx - h.x
      const dy = my - h.y
      if (dx * dx + dy * dy <= HANDLE_HIT_R * HANDLE_HIT_R) {
        return { mode: h.mode, cursor: h.cursor }
      }
    }

    if (mx >= sx && mx <= sx + sw && my >= sy && my <= sy + sh) {
      return { mode: 'move', cursor: 'move' }
    }

    return { mode: 'create', cursor: 'crosshair' }
  }

  const handleCanvasMouseDown = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!mainCanvasRef.current || !sourceImage) return
    const rect = mainCanvasRef.current.getBoundingClientRect()
    const scaleX = mainCanvasRef.current.width / rect.width
    const scaleY = mainCanvasRef.current.height / rect.height
    const canvasPxX = Math.floor((e.clientX - rect.left) * scaleX)
    const canvasPxY = Math.floor((e.clientY - rect.top) * scaleY)

    if (isEyedropperActive) {
      const sampleCanvas = document.createElement('canvas')
      sampleCanvas.width = sourceImage.naturalWidth
      sampleCanvas.height = sourceImage.naturalHeight
      const sampleCtx = sampleCanvas.getContext('2d', { willReadFrequently: true })
      if (sampleCtx) {
        sampleCtx.drawImage(sourceImage, 0, 0)
        const imgX = Math.max(0, Math.min(sourceImage.naturalWidth - 1, Math.floor(canvasPxX / zoom)))
        const imgY = Math.max(0, Math.min(sourceImage.naturalHeight - 1, Math.floor(canvasPxY / zoom)))
        const pixel = sampleCtx.getImageData(imgX, imgY, 1, 1).data
        setTargetColor({
          r: pixel[0],
          g: pixel[1],
          b: pixel[2],
        })
        setEnableBgRemoval(true)
      }
      setIsEyedropperActive(false)
      return
    }

    const { mode, cursor } = getCropInteractionAtPoint(e.clientX, e.clientY, rect)
    mainCanvasRef.current.style.cursor = cursor

    const imgW = sourceImage.naturalWidth
    const imgH = sourceImage.naturalHeight
    const rawMouseImgX = (e.clientX - rect.left) / zoom
    const rawMouseImgY = (e.clientY - rect.top) / zoom

    const effectiveSnap = snapToGrid ? Math.max(1, gridSnapSize) : 1

    if (mode === 'create') {
      let startX = rawMouseImgX
      let startY = rawMouseImgY
      if (effectiveSnap > 1) {
        startX = Math.floor(startX / effectiveSnap) * effectiveSnap
        startY = Math.floor(startY / effectiveSnap) * effectiveSnap
      } else {
        startX = Math.round(startX)
        startY = Math.round(startY)
      }
      startX = Math.max(0, Math.min(imgW - 1, startX))
      startY = Math.max(0, Math.min(imgH - 1, startY))

      cropDragRef.current = {
        isDragging: true,
        mode: 'create',
        startClientX: e.clientX,
        startClientY: e.clientY,
        startMouseImgX: startX,
        startMouseImgY: startY,
        origSelection: { x: startX, y: startY, w: 1, h: 1 },
      }
      setSelection({ x: startX, y: startY, w: 1, h: 1 })
      setIsDraggingSelection(true)
    } else {
      cropDragRef.current = {
        isDragging: true,
        mode,
        startClientX: e.clientX,
        startClientY: e.clientY,
        startMouseImgX: rawMouseImgX,
        startMouseImgY: rawMouseImgY,
        origSelection: { ...selection },
      }
      setIsDraggingSelection(true)
    }
  }

  useEffect(() => {
    if (!isDraggingSelection) return

    const handleWindowMouseMove = (e: MouseEvent) => {
      const canvas = mainCanvasRef.current
      if (!canvas || !sourceImage || !cropDragRef.current.isDragging) return
      const rect = canvas.getBoundingClientRect()

      const imgW = sourceImage.naturalWidth
      const imgH = sourceImage.naturalHeight
      const { mode, startClientX, startClientY, startMouseImgX, startMouseImgY, origSelection } =
        cropDragRef.current

      const baseSnap = snapToGrid ? Math.max(1, gridSnapSize) : 1
      const effectiveSnap = e.altKey ? 1 : baseSnap

      const currentMouseImgX = (e.clientX - rect.left) / zoom
      const currentMouseImgY = (e.clientY - rect.top) / zoom

      if (mode === 'create') {
        let curX = currentMouseImgX
        let curY = currentMouseImgY
        if (effectiveSnap > 1) {
          curX = Math.round(curX / effectiveSnap) * effectiveSnap
          curY = Math.round(curY / effectiveSnap) * effectiveSnap
        } else {
          curX = Math.round(curX)
          curY = Math.round(curY)
        }
        curX = Math.max(0, Math.min(imgW, curX))
        curY = Math.max(0, Math.min(imgH, curY))

        const minX = Math.max(0, Math.min(startMouseImgX, curX))
        const minY = Math.max(0, Math.min(startMouseImgY, curY))
        const maxX = Math.min(imgW, Math.max(startMouseImgX, curX))
        const maxY = Math.min(imgH, Math.max(startMouseImgY, curY))
        const w = Math.max(1, maxX - minX)
        const h = Math.max(1, maxY - minY)

        setSelection({ x: minX, y: minY, w, h })
        return
      }

      if (mode === 'move') {
        const deltaX = (e.clientX - startClientX) / zoom
        const deltaY = (e.clientY - startClientY) / zoom

        let newX = origSelection.x + deltaX
        let newY = origSelection.y + deltaY

        if (effectiveSnap > 1) {
          newX = Math.round(newX / effectiveSnap) * effectiveSnap
          newY = Math.round(newY / effectiveSnap) * effectiveSnap
        } else {
          newX = Math.round(newX)
          newY = Math.round(newY)
        }

        newX = Math.max(0, Math.min(imgW - origSelection.w, newX))
        newY = Math.max(0, Math.min(imgH - origSelection.h, newY))

        setSelection({ x: newX, y: newY, w: origSelection.w, h: origSelection.h })
        return
      }

      const deltaX = (e.clientX - startClientX) / zoom
      const deltaY = (e.clientY - startClientY) / zoom

      let left = origSelection.x
      let right = origSelection.x + origSelection.w
      let top = origSelection.y
      let bottom = origSelection.y + origSelection.h

      if (['e', 'ne', 'se'].includes(mode)) {
        let newRight = right + deltaX
        if (effectiveSnap > 1) {
          newRight = Math.round(newRight / effectiveSnap) * effectiveSnap
        } else {
          newRight = Math.round(newRight)
        }
        right = Math.max(left + 1, Math.min(imgW, newRight))
      }

      if (['w', 'nw', 'sw'].includes(mode)) {
        let newLeft = left + deltaX
        if (effectiveSnap > 1) {
          newLeft = Math.round(newLeft / effectiveSnap) * effectiveSnap
        } else {
          newLeft = Math.round(newLeft)
        }
        left = Math.max(0, Math.min(right - 1, newLeft))
      }

      if (['s', 'se', 'sw'].includes(mode)) {
        let newBottom = bottom + deltaY
        if (effectiveSnap > 1) {
          newBottom = Math.round(newBottom / effectiveSnap) * effectiveSnap
        } else {
          newBottom = Math.round(newBottom)
        }
        bottom = Math.max(top + 1, Math.min(imgH, newBottom))
      }

      if (['n', 'nw', 'ne'].includes(mode)) {
        let newTop = top + deltaY
        if (effectiveSnap > 1) {
          newTop = Math.round(newTop / effectiveSnap) * effectiveSnap
        } else {
          newTop = Math.round(newTop)
        }
        top = Math.max(0, Math.min(bottom - 1, newTop))
      }

      setSelection({
        x: left,
        y: top,
        w: Math.max(1, right - left),
        h: Math.max(1, bottom - top),
      })
    }

    const handleWindowMouseUp = () => {
      cropDragRef.current.isDragging = false
      cropDragRef.current.mode = 'none'
      setIsDraggingSelection(false)
    }

    window.addEventListener('mousemove', handleWindowMouseMove)
    window.addEventListener('mouseup', handleWindowMouseUp)
    return () => {
      window.removeEventListener('mousemove', handleWindowMouseMove)
      window.removeEventListener('mouseup', handleWindowMouseUp)
    }
  }, [isDraggingSelection, snapToGrid, gridSnapSize, zoom, sourceImage])

  const handleCanvasMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!mainCanvasRef.current || !sourceImage) return
    if (cropDragRef.current.isDragging) return
    const rect = mainCanvasRef.current.getBoundingClientRect()
    const { cursor } = getCropInteractionAtPoint(e.clientX, e.clientY, rect)
    mainCanvasRef.current.style.cursor = cursor
  }

  const handleCanvasMouseUp = () => {
    cropDragRef.current.isDragging = false
    cropDragRef.current.mode = 'none'
    setIsDraggingSelection(false)
  }

  const handleAutoCropToContent = () => {
    if (!sourceImage || selection.w <= 0 || selection.h <= 0) return
    const rawCrop = cropImage(sourceImage, selection.x, selection.y, selection.w, selection.h)
    const processed = enableBgRemoval
      ? applyBackgroundRemoval(rawCrop, targetColor, tolerance, removeWhiteFringe)
      : rawCrop

    const bounds = getTrimmedBounds(processed)
    if (bounds) {
      const newX = Math.max(0, selection.x + bounds.x)
      const newY = Math.max(0, selection.y + bounds.y)
      const newW = Math.min(sourceImage.naturalWidth - newX, bounds.w)
      const newH = Math.min(sourceImage.naturalHeight - newY, bounds.h)
      setSelection({ x: newX, y: newY, w: newW, h: newH })
    }
  }

  useEffect(() => {
    if (studioMode !== 'crop' || !sourceImage || !isCustomModalOpen) return

    const handleKeyDown = (e: KeyboardEvent) => {
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes((e.target as HTMLElement)?.tagName)) {
        return
      }

      const imgW = sourceImage.naturalWidth
      const imgH = sourceImage.naturalHeight
      const step = e.shiftKey ? 10 : 1

      if (e.altKey) {
        if (e.key === 'ArrowRight') {
          e.preventDefault()
          setSelection((s) => ({ ...s, w: Math.min(imgW - s.x, s.w + step) }))
        } else if (e.key === 'ArrowLeft') {
          e.preventDefault()
          setSelection((s) => ({ ...s, w: Math.max(1, s.w - step) }))
        } else if (e.key === 'ArrowDown') {
          e.preventDefault()
          setSelection((s) => ({ ...s, h: Math.min(imgH - s.y, s.h + step) }))
        } else if (e.key === 'ArrowUp') {
          e.preventDefault()
          setSelection((s) => ({ ...s, h: Math.max(1, s.h - step) }))
        }
      } else {
        if (e.key === 'ArrowRight') {
          e.preventDefault()
          setSelection((s) => ({ ...s, x: Math.min(imgW - s.w, s.x + step) }))
        } else if (e.key === 'ArrowLeft') {
          e.preventDefault()
          setSelection((s) => ({ ...s, x: Math.max(0, s.x - step) }))
        } else if (e.key === 'ArrowDown') {
          e.preventDefault()
          setSelection((s) => ({ ...s, y: Math.min(imgH - s.h, s.y + step) }))
        } else if (e.key === 'ArrowUp') {
          e.preventDefault()
          setSelection((s) => ({ ...s, y: Math.max(0, s.y - step) }))
        }
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [studioMode, sourceImage, isCustomModalOpen])

  const handleComposeCanvasMouseDown = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!composeCanvasRef.current) return
    const rect = composeCanvasRef.current.getBoundingClientRect()
    const clickX = Math.floor((e.clientX - rect.left) / composeZoom)
    const clickY = Math.floor((e.clientY - rect.top) / composeZoom)

    if (composeTool === 'collision' || composeTool === 'seat' || composeTool === 'door') {
      const targetW = pixelWidth || tileWidth * 32
      const targetH = pixelHeight || tileHeight * 32
      const footprintY = clickY - compositionStage.footprintOffsetY
      if (clickX < 0 || clickX >= targetW || footprintY < 0 || footprintY >= targetH) {
        return
      }

      const tileCol = Math.floor(clickX / 32)
      const tileRow = Math.floor(footprintY / 32)

      if (tileRow >= 0 && tileRow < tileHeight && tileCol >= 0 && tileCol < tileWidth) {
        if (composeTool === 'collision') setCollisionFromSprite(false)
        const activeGrid = composeTool === 'seat' ? seatGrid : composeTool === 'door' ? doorGrid : collisionGrid
        const currentValue = activeGrid[tileRow]?.[tileCol] ?? false
        const nextValue = !currentValue
        setCollisionPaintValue(nextValue)
        setIsPaintingCollision(true)
        const setGrid = composeTool === 'seat' ? setSeatGrid : composeTool === 'door' ? setDoorGrid : setCollisionGrid
        setGrid((prev) =>
          prev.map((row, r) =>
            row.map((val, c) => (r === tileRow && c === tileCol ? nextValue : val))
          )
        )
        if (composeTool === 'door' && nextValue) {
          setCollisionGrid((prev) =>
            prev.map((row, r) => row.map((val, c) => (r === tileRow && c === tileCol ? false : val)))
          )
        }
      }
      return
    }

    for (let i = compositeLayers.length - 1; i >= 0; i--) {
      const layer = compositeLayers[i]
      if (
        clickX >= layer.x &&
        clickX <= layer.x + layer.width &&
        clickY >= layer.y &&
        clickY <= layer.y + layer.height
      ) {
        setSelectedLayerId(layer.id)
        setIsDraggingLayer(true)
        setDragLayerStart({
          mouseX: clickX,
          mouseY: clickY,
          layerX: layer.x,
          layerY: layer.y,
        })
        return
      }
    }

    setSelectedLayerId(null)
  }

  const handleComposeCanvasMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!composeCanvasRef.current) return
    const rect = composeCanvasRef.current.getBoundingClientRect()
    const currentX = Math.floor((e.clientX - rect.left) / composeZoom)
    const currentY = Math.floor((e.clientY - rect.top) / composeZoom)

    if (composeTool === 'collision' || composeTool === 'seat' || composeTool === 'door') {
      if (!isPaintingCollision) return
      const targetW = pixelWidth || tileWidth * 32
      const targetH = pixelHeight || tileHeight * 32
      const footprintY = currentY - compositionStage.footprintOffsetY
      if (currentX < 0 || currentX >= targetW || footprintY < 0 || footprintY >= targetH) {
        return
      }

      const tileCol = Math.floor(currentX / 32)
      const tileRow = Math.floor(footprintY / 32)

      if (tileRow >= 0 && tileRow < tileHeight && tileCol >= 0 && tileCol < tileWidth) {
        const setGrid = composeTool === 'seat' ? setSeatGrid : composeTool === 'door' ? setDoorGrid : setCollisionGrid
        setGrid((prev) =>
          prev.map((row, r) =>
            row.map((val, c) => (r === tileRow && c === tileCol ? collisionPaintValue : val))
          )
        )
        if (composeTool === 'door' && collisionPaintValue) {
          setCollisionGrid((prev) =>
            prev.map((row, r) => row.map((val, c) => (r === tileRow && c === tileCol ? false : val)))
          )
        }
      }
      return
    }

    if (!isDraggingLayer || !selectedLayerId) return

    const deltaX = currentX - dragLayerStart.mouseX
    const deltaY = currentY - dragLayerStart.mouseY

    let newX = dragLayerStart.layerX + deltaX
    let newY = dragLayerStart.layerY + deltaY

    if (snapToGrid) {
      const step = compositeBoardWidth <= 16 || compositeBoardHeight <= 16 ? 1 : 8
      newX = Math.round(newX / step) * step
      newY = Math.round(newY / step) * step
    }

    autoHydratedLayerIdsRef.current.delete(selectedLayerId)
    setCompositeLayers((prev) =>
      prev.map((l) => (l.id === selectedLayerId ? { ...l, x: newX, y: newY } : l))
    )
  }

  const handleComposeCanvasMouseUp = () => {
    setIsDraggingLayer(false)
    setIsPaintingCollision(false)
  }

  const handleSaveCurrentCropToLibrary = () => {
    const processed = getProcessedSelectionCanvas()
    if (!processed) return null

    const targetW = pixelWidth || tileWidth * 32
    const targetH = pixelHeight || tileHeight * 32

    const dataUrl = processed.toDataURL('image/png')
    const clipId = `clip_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`
    const clipName = `Peça ${croppedClips.length + 1} (${processed.width}x${processed.height}px)`

    const newClip: CroppedClip = {
      id: clipId,
      name: clipName,
      dataUrl,
      width: targetW,
      height: targetH,
      origWidth: processed.width,
      origHeight: processed.height,
    }

    setCroppedClips((prev) => [...prev, newClip])
    return newClip
  }

  const handleAddClipToCompositionBoard = (clip: CroppedClip) => {
    const newLayerId = `layer_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`

    const origW = clip.origWidth || clip.width
    const origH = clip.origHeight || clip.height
    const forHouse = elementType === 'furniture' && isHouse

    const fitted = fitLayerForStudioBoard(
      { x: 0, y: 0, width: origW, height: origH, origWidth: origW, origHeight: origH },
      compositeBoardWidth,
      compositeBoardHeight,
      scaleFitMode,
      forHouse
    )

    const newLayer: CompositeLayer = {
      id: newLayerId,
      clipId: clip.id,
      name: clip.name,
      dataUrl: clip.dataUrl,
      x: fitted.x,
      y: fitted.y,
      width: fitted.width,
      height: fitted.height,
      origWidth: origW,
      origHeight: origH,
      flipH: false,
      opacity: 1,
    }

    setCompositeLayers((prev) => [...prev, newLayer])
    setSelectedLayerId(newLayerId)
  }

  const handleBakeCompositionToFrame = () => {
    if (compositeLayers.length === 0) {
      alert('Adicione pelo menos uma camada na mesa de composição antes de mesclar.')
      return
    }

    const forHouse = elementType === 'furniture' && isHouse
    const stage = resolveCompositionStage(
      compositeBoardWidth,
      compositeBoardHeight,
      forHouse,
      compositeLayers,
      houseShellConfig
    )

    let dataUrl = ''
    if (shouldPreserveSingleLayerRaster(stage.width, stage.height, forHouse, compositeLayers)) {
      dataUrl = compositeLayers[0].dataUrl
    } else {
      const { scale, bakeWidth, bakeHeight, useSmoothing } = calculateHighFidelityBakeScale(
        stage.width,
        stage.height,
        compositeLayers
      )

      const offscreen = document.createElement('canvas')
      offscreen.width = bakeWidth
      offscreen.height = bakeHeight
      const ctx = offscreen.getContext('2d')
      if (!ctx) return

      ctx.imageSmoothingEnabled = useSmoothing
      if (useSmoothing) {
        ctx.imageSmoothingQuality = 'high'
      }
      ctx.clearRect(0, 0, offscreen.width, offscreen.height)

      compositeLayers.forEach((layer) => {
        const img = cachedLayerImages[layer.id]
        if (!img) return

        ctx.save()
        ctx.globalAlpha = layer.opacity ?? 1

        const drawX = layer.x * scale
        const drawY = layer.y * scale
        const drawW = layer.width * scale
        const drawH = layer.height * scale

        if (layer.flipH) {
          ctx.translate(drawX + drawW, drawY)
          ctx.scale(-1, 1)
          ctx.drawImage(img, 0, 0, drawW, drawH)
        } else {
          ctx.drawImage(img, drawX, drawY, drawW, drawH)
        }

        ctx.restore()
      })

      dataUrl = offscreen.toDataURL('image/png')
    }

    const layersClone = cloneCompositeLayers(compositeLayers)

    setFrames((prev) => [...prev, dataUrl])
    setFrameLayerStates((prev) => [...prev, layersClone])
    setSelectedFrameIdx(frames.length)

    if (elementType === 'furniture') {
      setDirectionalFrames((prev) => ({
        ...prev,
        [activeDirection]: [...(prev[activeDirection] || []), dataUrl],
      }))
      setDirectionalFrameLayers((prev) => ({
        ...prev,
        [activeDirection]: [...(prev[activeDirection] || []), layersClone],
      }))
    }
  }

  const handleFlipLayer = (id: string) => {
    setCompositeLayers((prev) =>
      prev.map((l) => (l.id === id ? { ...l, flipH: !l.flipH } : l))
    )
  }

  const handleDuplicateLayer = (id: string) => {
    const target = compositeLayers.find((l) => l.id === id)
    if (!target) return
    const clone: CompositeLayer = {
      ...target,
      id: `layer_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      name: `${target.name} (Cópia)`,
      x: target.x + 8,
      y: target.y + 8,
    }
    setCompositeLayers((prev) => [...prev, clone])
    setSelectedLayerId(clone.id)
  }

  const handleDeleteLayer = (id: string) => {
    setCompositeLayers((prev) => prev.filter((l) => l.id !== id))
    if (selectedLayerId === id) setSelectedLayerId(null)
  }

  const handleDeleteClip = (id: string) => {
    setCroppedClips((prev) => prev.filter((c) => c.id !== id))
  }

  const handleMoveLayerOrder = (idx: number, direction: 'up' | 'down') => {
    setCompositeLayers((prev) => {
      const clone = [...prev]
      const targetIdx = direction === 'up' ? idx + 1 : idx - 1
      if (targetIdx < 0 || targetIdx >= clone.length) return prev
      const temp = clone[idx]
      clone[idx] = clone[targetIdx]
      clone[targetIdx] = temp
      return clone
    })
  }

  const handleChangeLayerOpacity = (id: string, opacity: number) => {
    setCompositeLayers((prev) =>
      prev.map((l) => (l.id === id ? { ...l, opacity } : l))
    )
  }

  const handleSelectFrame = (index: number | null) => {
    if (index === null || index === selectedFrameIdx) return
    drawRevision.current++
    const updated = frameLayersWithActiveEdits(frameLayerStates, selectedFrameIdx, compositeLayers)
    const next = updated[index] || []
    setFrameLayerStates(updated)
    setSelectedFrameIdx(index)
    setCompositeLayers(next)
    setSelectedLayerId(next[0]?.id || null)
  }

  const handleDeleteFrame = (idx: number) => {
    setFrames((prev) => prev.filter((_, i) => i !== idx))
    setFrameLayerStates((prev) => prev.filter((_, i) => i !== idx))
    if (elementType === 'furniture') {
      setDirectionalFrames((prev) => ({
        ...prev,
        [activeDirection]: (prev[activeDirection] || []).filter((_, i) => i !== idx),
      }))
      setDirectionalFrameLayers((prev) => ({
        ...prev,
        [activeDirection]: (prev[activeDirection] || []).filter((_, i) => i !== idx),
      }))
    }
    if (selectedFrameIdx === idx) {
      setSelectedFrameIdx(null)
    } else if (selectedFrameIdx !== null && selectedFrameIdx > idx) {
      setSelectedFrameIdx(selectedFrameIdx - 1)
    }
  }

  const handleClearBoard = () => {
    setSourceImage(null)
    setSourceImageSrc('')
    setSelection({ x: 0, y: 0, w: 64, h: 128 })
    setZoom(1)
    setCroppedClips([])
    setCompositeLayers([])
    setSelectedLayerId(null)
    setFrames([])
    setFrameLayerStates([])
    setActiveDirection('down')
    setDirectionalFrames({ down: [], left: [], up: [], right: [] })
    setDirectionalFrameLayers({ down: [], left: [], up: [], right: [] })
    setDirectionalDimensions({
      down: { tileWidth: 2, tileHeight: 2, pixelWidth: 64, pixelHeight: 64 },
      left: { tileWidth: 2, tileHeight: 2, pixelWidth: 64, pixelHeight: 64 },
      up: { tileWidth: 2, tileHeight: 2, pixelWidth: 64, pixelHeight: 64 },
      right: { tileWidth: 2, tileHeight: 2, pixelWidth: 64, pixelHeight: 64 },
    })
    setDirectionalCollisionGrids({})
    setDirectionalSeatGrids({})
    setSeatGrid([[false, false], [false, false]])
    const emptyGrid: boolean[][] = []
    for (let r = 0; r < 2; r++) {
      emptyGrid.push([false, false])
    }
    setCollisionGrid(emptyGrid)
    setSelectedFrameIdx(null)
    setCurrentPreviewFrameIdx(0)
    setTileWidth(2)
    setTileHeight(2)
    setPixelWidth(64)
    setPixelHeight(64)
    setCompositeBoardWidth(64)
    setCompositeBoardHeight(64)
    setStudioMode('crop')
  }

  const drawingLayer = compositeLayers.find(layer => layer.id === selectedLayerId) || compositeLayers[0]
  const handlePixelChange = (edit: PixelLayerEdit, fitCanvas = false) => {
    const forHouse = elementType === 'furniture' && isHouse
    const targetLayerId = drawingLayer?.id || newLayerId.current
    autoHydratedLayerIdsRef.current.delete(targetLayerId)
    let next = applyPixelLayer(compositeLayers, targetLayerId, edit, compositeBoardWidth, compositeBoardHeight, forHouse)
    if (fitCanvas) {
      next = fitResizedDrawingLayer(
        next,
        targetLayerId,
        drawingLayer,
        compositeBoardWidth,
        compositeBoardHeight,
        scaleFitMode,
        forHouse
      )
    }
    setCompositeLayers(next)
    setSelectedLayerId(drawingLayer?.id || next[next.length - 1].id)
    setFrameLayerStates(previous => frameLayersWithActiveEdits(previous, selectedFrameIdx, next))
    const revision = ++drawRevision.current
    const index = Math.max(0, selectedFrameIdx ?? 0)
    void bakeStudioFrame(compositeBoardWidth, compositeBoardHeight, next, undefined, forHouse).then(dataUrl => {
      if (revision !== drawRevision.current || !dataUrl) return
      setFrames(previous => { const updated = [...previous]; updated[index] = dataUrl; return updated })
    }).catch(() => setSaveError('A prévia não pôde ser atualizada. O desenho foi preservado; tente salvar novamente.'))
  }

  const canvasWidth = pendingCanvasSize?.width || drawingLayer?.origWidth || drawingLayer?.width || blankCanvasSize.width
  const canvasHeight = pendingCanvasSize?.height || drawingLayer?.origHeight || drawingLayer?.height || blankCanvasSize.height
  const currentDrawing = useRef({ apply: handlePixelChange, layerId: drawingLayer?.id || newLayerId.current })
  currentDrawing.current = { apply: handlePixelChange, layerId: drawingLayer?.id || newLayerId.current }
  const setDrawingCanvasSize = async (requestedWidth: number, requestedHeight: number) => {
    const width = Math.max(1, Math.min(4096, Math.round(requestedWidth))), height = Math.max(1, Math.min(4096, Math.round(requestedHeight)))
    const revision = ++resizeRevision.current, layerId = currentDrawing.current.layerId
    setPendingCanvasSize({ width, height }); setIsResizingCanvas(true); setSaveError('')
    try {
      const edit = await resizeDrawingLayer(drawingLayer?.dataUrl, width, height, drawingLayer?.preservedRaster)
      if (revision !== resizeRevision.current || layerId !== currentDrawing.current.layerId) return
      setBlankCanvasSize({ width, height })
      currentDrawing.current.apply(edit, true)
    } catch (error) {
      if (revision === resizeRevision.current) setSaveError(error instanceof Error ? error.message : 'Não foi possível redimensionar a tela.')
    } finally {
      if (revision === resizeRevision.current) { setPendingCanvasSize(null); setIsResizingCanvas(false) }
    }
  }

  const saveAssetDraft = async () => {
    let finalFrames: string[] = []
    let finalFrameLayers: CompositeLayer[][] = []
    const finalDirFrames: Partial<Record<Direction, string[]>> = {}
    const finalDirLayers: Partial<Record<Direction, CompositeLayer[][]>> = {}
    const finalDirDims: Partial<Record<Direction, DirectionalDimension>> = {}
    const finalDirCollisionsRecord: Partial<Record<Direction, boolean[][]>> = {}
    const finalSeatGrids = elementType === 'furniture' ? { ...directionalSeatGrids, [activeDirection]: seatGrid } : undefined

    const isFloor = elementType === 'floor'
    const isWall = elementType === 'wall'
    let finalIsObstacle = isFloor
      ? false
      : isWall
      ? true
      : collisionGrid.some((row) => row.some((col) => col === true))
    let finalCollisionGrid = isFloor ? [] : collisionGrid

    let finalCategory = category.trim() || 'Geral'
    if (isCreatingNewCategory && newCategoryName.trim()) {
      finalCategory = newCategoryName.trim()
      addCategory(finalCategory)
    }

    if (elementType === 'furniture') {
      const directions: Direction[] = ['down', 'left', 'up', 'right']

      const currentActiveBoardLayers = cloneCompositeLayers(compositeLayers)
      const currentActiveFrameLayers = frameLayersWithActiveEdits(frameLayerStates, selectedFrameIdx, compositeLayers)
      const currentActiveFrames = [...frames]

      const allDirLayers: Record<Direction, CompositeLayer[][]> = {
        ...directionalFrameLayers,
        [activeDirection]:
          currentActiveFrameLayers.length > 0
            ? currentActiveFrameLayers
            : currentActiveBoardLayers.length > 0
            ? [currentActiveBoardLayers]
            : (directionalFrameLayers[activeDirection] || []),
      }

      const allDirFramesState: Record<Direction, string[]> = {
        ...directionalFrames,
        [activeDirection]: currentActiveFrames,
      }

      const allDirDims: Record<Direction, { tileWidth: number; tileHeight: number; pixelWidth: number; pixelHeight: number }> = {
        ...directionalDimensions,
        [activeDirection]: {
          tileWidth,
          tileHeight,
          pixelWidth: pixelWidth || tileWidth * 32,
          pixelHeight: pixelHeight || tileHeight * 32,
        },
      }

      const allDirCollisions: Partial<Record<Direction, boolean[][]>> = {
        ...directionalCollisionGrids,
        [activeDirection]: collisionGrid,
      }

      for (const d of directions) {
        const layersList = allDirLayers[d] || []
        const dim = allDirDims[d] || {
          tileWidth: 2,
          tileHeight: 2,
          pixelWidth: 64,
          pixelHeight: 64,
        }

        finalDirDims[d] = {
          width: dim.pixelWidth ? dim.pixelWidth / 32 : dim.tileWidth,
          height: dim.pixelHeight ? dim.pixelHeight / 32 : dim.tileHeight,
          pixelWidth: dim.pixelWidth,
          pixelHeight: dim.pixelHeight,
        }

        if (allDirCollisions[d]) {
          finalDirCollisionsRecord[d] = allDirCollisions[d]
        }

        if (layersList.length > 0) {
          finalDirLayers[d] = layersList
          const bakedForD: string[] = []
          for (const frameLayer of layersList) {
            if (frameLayer.length > 0) {
              const bUrl = await bakeStudioFrame(
                dim.pixelWidth,
                dim.pixelHeight,
                frameLayer,
                undefined,
                isHouse
              )
              if (bUrl) bakedForD.push(bUrl)
            }
          }
          if (bakedForD.length > 0) {
            finalDirFrames[d] = bakedForD
          } else if (allDirFramesState[d] && allDirFramesState[d].length > 0) {
            finalDirFrames[d] = allDirFramesState[d]
          }
        } else if (allDirFramesState[d] && allDirFramesState[d].length > 0) {
          finalDirFrames[d] = allDirFramesState[d]
        }
      }

      if (finalDirFrames.down && finalDirFrames.down.length > 0) {
        finalFrames = finalDirFrames.down
        finalFrameLayers = finalDirLayers.down || []
      } else if (finalDirFrames[activeDirection] && finalDirFrames[activeDirection]!.length > 0) {
        finalFrames = finalDirFrames[activeDirection]!
        finalFrameLayers = finalDirLayers[activeDirection] || []
      } else {
        for (const d of directions) {
          if (finalDirFrames[d] && finalDirFrames[d]!.length > 0) {
            finalFrames = finalDirFrames[d]!
            finalFrameLayers = finalDirLayers[d] || []
            break
          }
        }
      }
    } else {
      const updatedFrameLayers = frameLayersWithActiveEdits(frameLayerStates, selectedFrameIdx, compositeLayers)
      if (updatedFrameLayers.some(layers => layers.length > 0)) {
        finalFrameLayers = updatedFrameLayers
        for (let index = 0; index < updatedFrameLayers.length; index++) {
          const layers = updatedFrameLayers[index]
          const baked = layers.length ? await bakeLayersToDataUrl(compositeBoardWidth, compositeBoardHeight, layers) : frames[index]
          if (baked) finalFrames.push(baked)
        }
      } else if (frames.length > 0) {
        finalFrames = [...frames]
        finalFrameLayers = [...frameLayerStates]
      } else if (compositeLayers.length > 0) {
        const baked = await bakeLayersToDataUrl(
          compositeBoardWidth,
          compositeBoardHeight,
          compositeLayers,
          cachedLayerImages
        )
        if (baked) {
          finalFrames = [baked]
          finalFrameLayers = [cloneCompositeLayers(compositeLayers)]
        }
      } else {
        const processed = getProcessedSelectionCanvas()
        if (!processed) {
          alert('Selecione uma área válida da imagem ou adicione camadas na mesa antes de salvar.')
          return
        }
        const targetW = pixelWidth || tileWidth * 32
        const targetH = pixelHeight || tileHeight * 32
        const { bakeWidth, bakeHeight, useSmoothing } = calculateHighFidelityBakeScale(
          targetW,
          targetH,
          [{ width: targetW, height: targetH, origWidth: processed.width, origHeight: processed.height }]
        )
        const scaled = resizeImageToTarget(processed, bakeWidth, bakeHeight, {
          fitMode: scaleFitMode,
          align: 'bottom',
          smooth: useSmoothing,
        })
        finalFrames = [scaled.toDataURL('image/png')]
        finalFrameLayers = [
          [
            {
              id: `layer_${Date.now()}`,
              clipId: `clip_${Date.now()}`,
              name: elementName.trim() || 'Camada Base',
              dataUrl: finalFrames[0],
              x: 0,
              y: 0,
              width: targetW,
              height: targetH,
              origWidth: processed.width,
              origHeight: processed.height,
              flipH: false,
              opacity: 1,
            },
          ],
        ]
      }
    }

    if (finalFrames.length === 0) {
      alert('Não foi possível gerar a imagem do elemento. Certifique-se de adicionar peças ou desenhar na mesa.')
      return
    }

    const primaryDirection = (['down', 'left', 'up', 'right'] as Direction[]).find(direction => finalDirFrames[direction]?.length) || 'down'
    const primaryDimensions = finalDirDims[primaryDirection]
    if (elementType === 'furniture') {
      finalCollisionGrid = finalDirCollisionsRecord[primaryDirection] || collisionGrid
      finalIsObstacle = Object.values(finalDirCollisionsRecord).some(grid => grid.some(row => row.some(Boolean)))
    }

    const baseWidth = elementType === 'furniture' && primaryDimensions ? (primaryDimensions.pixelWidth ? primaryDimensions.pixelWidth / 32 : primaryDimensions.width) : (pixelWidth ? pixelWidth / 32 : tileWidth)
    const baseHeight = elementType === 'furniture' && primaryDimensions ? (primaryDimensions.pixelHeight ? primaryDimensions.pixelHeight / 32 : primaryDimensions.height) : (pixelHeight ? pixelHeight / 32 : tileHeight)
    const basePixelWidth = elementType === 'furniture' && primaryDimensions ? (primaryDimensions.pixelWidth || primaryDimensions.width * 32) : (pixelWidth || tileWidth * 32)
    const basePixelHeight = elementType === 'furniture' && primaryDimensions ? (primaryDimensions.pixelHeight || primaryDimensions.height * 32) : (pixelHeight || tileHeight * 32)

    let savedHouseShell: HouseShellConfig | undefined
    if (elementType === 'furniture' && isHouse) {
      const ceilW = Math.max(1, Math.ceil(baseWidth))
      const ceilH = Math.max(1, Math.ceil(baseHeight))
      const paintedDoorCells: HouseDoorCell[] = []
      for (let r = 0; r < ceilH; r++) {
        for (let c = 0; c < ceilW; c++) {
          if (doorGrid[r]?.[c]) paintedDoorCells.push({ col: c, row: r })
        }
      }
      const resolvedDoors =
        paintedDoorCells.length > 0
          ? paintedDoorCells
          : resolveHouseDoorCells(ceilW, ceilH, houseShellConfig)
      const bottomRowDoors = resolvedDoors.filter((d) => d.row === ceilH - 1).map((d) => d.col)
      const primaryLayers = finalFrameLayers[0] || compositeLayers
      const primaryStage = resolveCompositionStage(
        basePixelWidth,
        basePixelHeight,
        true,
        primaryLayers,
        houseShellConfig
      )
      savedHouseShell = {
        ...houseShellConfig,
        overhangPx: primaryStage.overhangPx,
        doorCells: resolvedDoors,
        doorCols: bottomRowDoors.length > 0 ? bottomRowDoors : [resolvedDoors[0].col],
      }
      const doorSet = new Set(resolvedDoors.map((d) => `${d.col},${d.row}`))
      if (!finalCollisionGrid.some((row) => row.some(Boolean))) {
        finalCollisionGrid = buildHouseCollisionGrid(ceilW, ceilH, savedHouseShell)
      } else {
        finalCollisionGrid = finalCollisionGrid.map((row, r) =>
          row.map((cell, c) => (doorSet.has(`${c},${r}`) ? false : cell))
        )
      }
      finalIsObstacle = true
    }

    if (editingAssetId) {
      await updateCustomAsset(editingAssetId, {
        name: elementName.trim() || 'Elemento Customizado',
        thumbnail: finalFrames[0],
        type: elementType,
        category: finalCategory,
        width: baseWidth,
        height: baseHeight,
        pixelWidth: basePixelWidth,
        pixelHeight: basePixelHeight,
        isObstacle: finalIsObstacle,
        collisionGrid: finalCollisionGrid,
        houseShell: savedHouseShell,
        seatGrid: finalSeatGrids?.down,
        directionalSeatGrids: finalSeatGrids,
        collisionFromSprite: collisionFromSprite || undefined,
        frames: finalFrames,
        frameLayers: finalFrameLayers,
        directionalFrames:
          elementType === 'furniture' && Object.keys(finalDirFrames).length > 0
            ? finalDirFrames
            : undefined,
        directionalFrameLayers:
          elementType === 'furniture' && Object.keys(finalDirLayers).length > 0
            ? finalDirLayers
            : undefined,
        directionalDimensions:
          elementType === 'furniture' && Object.keys(finalDirDims).length > 0
            ? finalDirDims
            : undefined,
        directionalCollisionGrids:
          elementType === 'furniture' && Object.keys(finalDirCollisionsRecord).length > 0
            ? finalDirCollisionsRecord
            : undefined,
        light: elementType === 'furniture' && furnitureLight.enabled ? { ...furnitureLight } : undefined,
        frameRateMs,
      })

      if (elementType === 'furniture') {
        setSelectedFurnitureDefId(editingAssetId)
        setActiveTool('place_furniture')
      } else if (elementType === 'floor') {
        setSelectedFloor(editingAssetId as any)
        setActiveTool('paint_floor')
      } else if (elementType === 'wall') {
        setSelectedWall(editingAssetId as any)
        setActiveTool('paint_wall')
      } else if (elementType === 'avatar') {
        const curAvatar = useGameStore.getState().localPlayer.avatar
        const updatedAvatar = { ...curAvatar, customSkinUrl: undefined, customAvatarId: editingAssetId, customComponents: { ...curAvatar.customComponents, other: editingAssetId } }
        useGameStore.getState().setLocalPlayer({ avatar: updatedAvatar })
        PeerManager.getInstance().sendPlayerUpdate({ avatar: updatedAvatar })
      }

      setCustomModalOpen(false)
      return
    }

    const id = `custom_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`

    const newAsset: CustomAsset = {
      id,
      thumbnail: finalFrames[0],
      name: elementName.trim() || (elementType === 'avatar' ? 'Skin de Avatar' : 'Elemento Customizado'),
      type: elementType,
      category: finalCategory,
      width: baseWidth,
      height: baseHeight,
      pixelWidth: basePixelWidth,
      pixelHeight: basePixelHeight,
      isObstacle: finalIsObstacle,
      collisionGrid: finalCollisionGrid,
      houseShell: savedHouseShell,
      seatGrid: finalSeatGrids?.down,
      directionalSeatGrids: finalSeatGrids,
      frames: finalFrames,
      frameLayers: finalFrameLayers,
      directionalFrames:
        elementType === 'furniture' && Object.keys(finalDirFrames).length > 0
          ? finalDirFrames
          : undefined,
      directionalFrameLayers:
        elementType === 'furniture' && Object.keys(finalDirLayers).length > 0
          ? finalDirLayers
          : undefined,
      directionalDimensions:
        elementType === 'furniture' && Object.keys(finalDirDims).length > 0
          ? finalDirDims
          : undefined,
      directionalCollisionGrids:
        elementType === 'furniture' && Object.keys(finalDirCollisionsRecord).length > 0
          ? finalDirCollisionsRecord
          : undefined,
      light: elementType === 'furniture' && furnitureLight.enabled ? { ...furnitureLight } : undefined,
      frameRateMs,
      iconColor: elementType === 'avatar' ? '#8b5cf6' : isFloor ? '#20c997' : isWall ? '#f59f00' : '#e03131',
      createdAt: Date.now(),
    }

    await addCustomAsset(newAsset)

    if (elementType === 'furniture') {
      setSelectedFurnitureDefId(id)
      setActiveTool('place_furniture')
    } else if (elementType === 'floor') {
      setSelectedFloor(id as any)
      setActiveTool('paint_floor')
    } else if (elementType === 'wall') {
      setSelectedWall(id as any)
      setActiveTool('paint_wall')
    } else if (elementType === 'avatar') {
      const curAvatar = useGameStore.getState().localPlayer.avatar
      const updatedAvatar = { ...curAvatar, customSkinUrl: undefined, customAvatarId: id, customComponents: { ...curAvatar.customComponents, other: id } }
      useGameStore.getState().setLocalPlayer({ avatar: updatedAvatar })
      PeerManager.getInstance().sendPlayerUpdate({ avatar: updatedAvatar })
    }

    setCustomModalOpen(false)
  }

  const handleSaveAsset = async () => {
    if (savingRef.current || isResizingCanvas) return
    savingRef.current = true; setIsSaving(true); setSaveError('')
    try { await saveAssetDraft() }
    catch (error) { setSaveError(error instanceof Error ? error.message : 'Não foi possível salvar. Suas alterações continuam no estúdio.') }
    finally { savingRef.current = false; setIsSaving(false) }
  }

  if (!isCustomModalOpen) return null

  return (
    <Dialog open={isCustomModalOpen}>
      <DialogContent
        hideCloseButton
        overlayClassName="z-[110]"
        aria-labelledby="asset-studio-title"
        className="z-[110] w-[calc(100vw-2rem)] max-w-[1440px] h-[94dvh] max-h-[1000px] p-0 bg-lira-panel border border-dashed border-lira-rule rounded-[12px] overflow-hidden flex flex-col select-none font-mono text-lira-ink"
        onPointerDownOutside={(e) => e.preventDefault()}
        onEscapeKeyDown={(e) => {
          e.preventDefault()
          if (isEyedropperActive && !isSaving && !isResizingCanvas) {
            setIsEyedropperActive(false)
          }
        }}
      >
        <Tabs
          value={studioMode}
          onValueChange={(v) => setStudioMode(v as 'draw' | 'crop' | 'compose')}
          className="flex flex-col flex-1 min-h-0 overflow-hidden"
        >
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 sm:px-6 py-3 border-b border-dashed border-lira-rule/60 bg-lira-sidebar">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-[8px] bg-lira-surface border border-lira-rule flex items-center justify-center text-lira-accent font-display font-bold text-sm">
              ✦
            </div>
            <div>
              <DialogTitle id="asset-studio-title" className="text-sm font-display font-bold text-lira-accent">
                Estúdio de Elementos
              </DialogTitle>
              <DialogDescription className="text-[11px] font-mono text-lira-muted">
                Desenhe, importe imagens e monte seus elementos em um único lugar
              </DialogDescription>
            </div>
          </div>

          <TabsList aria-label="Ferramentas do estúdio" className="flex flex-wrap bg-lira-ground p-1 rounded-[8px] border border-lira-quiet h-auto">
            <TabsTrigger
              value="draw"
              className="px-3 py-1.5 rounded-[6px] border-0 text-xs font-mono font-bold flex items-center gap-1.5 text-lira-muted hover:text-lira-ink data-[state=active]:bg-lira-accent data-[state=active]:text-lira-ground"
            >
              <Pencil className="w-3.5 h-3.5" />Desenhar
            </TabsTrigger>
            <TabsTrigger
              value="crop"
              className="px-3 py-1.5 rounded-[6px] border-0 text-xs font-mono font-bold transition-colors flex items-center gap-1.5 text-lira-muted hover:text-lira-ink data-[state=active]:bg-lira-accent data-[state=active]:text-lira-ground"
            >
              <Scissors className="w-3.5 h-3.5" />
              <span>Importar e recortar</span>
            </TabsTrigger>

            <TabsTrigger
              value="compose"
              className="px-3 py-1.5 rounded-[6px] border-0 text-xs font-mono font-bold transition-colors flex items-center gap-1.5 text-lira-muted hover:text-lira-ink data-[state=active]:bg-lira-accent data-[state=active]:text-lira-ground"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Montagem e colisão</span>
            </TabsTrigger>
          </TabsList>

          <button
            type="button"
            onClick={() => setCustomModalOpen(false)}
            disabled={isSaving || isResizingCanvas}
            aria-label="Fechar"
            className="p-1.5 rounded-[8px] border border-transparent text-lira-muted hover:text-lira-ink hover:bg-lira-surface hover:border-lira-rule transition-colors disabled:opacity-50"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex flex-col lg:flex-row flex-1 min-h-0 overflow-y-auto lg:overflow-hidden">
          <div className="flex-1 min-h-[420px] min-w-0 p-4 flex flex-col gap-3 overflow-hidden">
            <TabsContent value="draw" className="mt-0 flex-1 min-h-0 flex flex-col gap-3 data-[state=inactive]:hidden">
              {studioMode === 'draw' && (
                <AssetDrawingStudio key={drawingLayer?.id || newLayerId.current}
                  width={Math.max(1, Math.round(drawingLayer?.origWidth || drawingLayer?.width || blankCanvasSize.width))}
                  height={Math.max(1, Math.round(drawingLayer?.origHeight || drawingLayer?.height || blankCanvasSize.height))}
                  source={drawingLayer?.dataUrl} preservedRaster={drawingLayer?.preservedRaster} layerName={drawingLayer?.name} onChange={handlePixelChange} />
              )}
            </TabsContent>
            <TabsContent value="crop" className="mt-0 flex-1 min-h-0 flex flex-col gap-3 data-[state=inactive]:hidden">
              {studioMode === 'crop' && (
                <CropStudio
                  sourceImage={sourceImage}
                  sourceImageSrc={sourceImageSrc}
                  zoom={zoom}
                  setZoom={setZoom}
                  snapToGrid={snapToGrid}
                  setSnapToGrid={setSnapToGrid}
                  gridSnapSize={gridSnapSize}
                  setGridSnapSize={setGridSnapSize}
                  selection={selection}
                  setSelection={setSelection}
                  isEyedropperActive={isEyedropperActive}
                  mainCanvasRef={mainCanvasRef}
                  fileInputRef={fileInputRef}
                  onUploadImage={handleFileUpload}
                  onDropFile={processFile}
                  onCanvasMouseDown={handleCanvasMouseDown}
                  onCanvasMouseMove={handleCanvasMouseMove}
                  onCanvasMouseUp={handleCanvasMouseUp}
                  onCropAndSaveClip={handleSaveCurrentCropToLibrary}
                  tileWidth={tileWidth}
                  tileHeight={tileHeight}
                  pixelWidth={pixelWidth}
                  pixelHeight={pixelHeight}
                  onSetBoardSizeInTiles={setBoardSizeInTiles}
                  onSetPixelSize={setPixelSize}
                  onAutoCropToContent={handleAutoCropToContent}
                  scaleFitMode={scaleFitMode}
                />
              )}
            </TabsContent>
            <TabsContent value="compose" className="mt-0 flex-1 min-h-0 flex flex-col gap-3 data-[state=inactive]:hidden">
              {studioMode === 'compose' && (
                <CompositionStudio
                  elementType={elementType}
                  tileWidth={tileWidth}
                  tileHeight={tileHeight}
                  pixelWidth={pixelWidth}
                  pixelHeight={pixelHeight}
                  visualHeight={compositionStage.height}
                  overhangPx={compositionStage.overhangPx}
                  setBoardSizeInTiles={setBoardSizeInTiles}
                  composeCanvasRef={composeCanvasRef}
                  composeTool={composeTool}
                  setComposeTool={setComposeTool}
                  composeZoom={composeZoom}
                  setComposeZoom={setComposeZoom}
                  showCollisionOverlay={showCollisionOverlay}
                  setShowCollisionOverlay={setShowCollisionOverlay}
                  collisionGrid={collisionGrid}
                  onSetAllCollision={handleSetAllCollision}
                  onSetBottomHalfCollision={handleSetBottomHalfCollision}
                  onClearSeats={() => setSeatGrid(prev => prev.map(row => row.map(() => false)))}
                  isHouse={isHouse}
                  onClearDoors={() => {
                    const ceilW = Math.max(1, Math.ceil(tileWidth))
                    const ceilH = Math.max(1, Math.ceil(tileHeight))
                    const defaults = resolveHouseDoorCells(ceilW, ceilH, DEFAULT_HOUSE_SHELL)
                    const next = Array.from({ length: ceilH }, () => Array(ceilW).fill(false))
                    for (const d of defaults) {
                      if (next[d.row]?.[d.col] !== undefined) next[d.row][d.col] = true
                    }
                    setDoorGrid(next)
                  }}
                  onFitLayersToBoard={handleFitLayersToBoard}
                  onComposeMouseDown={handleComposeCanvasMouseDown}
                  onComposeMouseMove={handleComposeCanvasMouseMove}
                  onComposeMouseUp={handleComposeCanvasMouseUp}
                  activeDirection={activeDirection}
                  onSelectDirection={handleSelectDirection}
                  directionalFramesCount={{
                    down: (directionalFrames.down?.length || 0) + (activeDirection === 'down' && frames.length === 0 && compositeLayers.length > 0 ? 1 : 0),
                    left: (directionalFrames.left?.length || 0) + (activeDirection === 'left' && frames.length === 0 && compositeLayers.length > 0 ? 1 : 0),
                    up: (directionalFrames.up?.length || 0) + (activeDirection === 'up' && frames.length === 0 && compositeLayers.length > 0 ? 1 : 0),
                    right: (directionalFrames.right?.length || 0) + (activeDirection === 'right' && frames.length === 0 && compositeLayers.length > 0 ? 1 : 0),
                  }}
                  directionalDimensions={directionalDimensions}
                  onCopyFromDownDirection={handleCopyFromDownDirection}
                  onAutoMirrorLeftRight={handleAutoMirrorLeftRight}
                />
              )}
            </TabsContent>
          </div>

          <div className="w-full lg:w-80 xl:w-96 bg-lira-sidebar border-l border-lira-quiet p-4 flex flex-col gap-4 overflow-y-auto shrink-0">
            <AssetPropertiesForm
              canvasWidth={Math.round(canvasWidth)} canvasHeight={Math.round(canvasHeight)} onSetCanvasSize={setDrawingCanvasSize}
              elementName={elementName}
              setElementName={setElementName}
              elementType={elementType}
              onSelectElementType={handleSelectElementType}
              category={category}
              setCategory={setCategory}
              allCategories={getAllCategories()}
              isCreatingNewCategory={isCreatingNewCategory}
              setIsCreatingNewCategory={setIsCreatingNewCategory}
              newCategoryName={newCategoryName}
              setNewCategoryName={setNewCategoryName}
              onAddNewCategory={() => {
                if (newCategoryName.trim()) {
                  addCategory(newCategoryName.trim())
                  setCategory(newCategoryName.trim())
                  setIsCreatingNewCategory(false)
                  setNewCategoryName('')
                }
              }}
              tileWidth={tileWidth}
              tileHeight={tileHeight}
              onSetBoardSizeInTiles={setBoardSizeInTiles}
              pixelWidth={pixelWidth}
              pixelHeight={pixelHeight}
              onSetPixelSize={setPixelSize}
              scaleFitMode={scaleFitMode}
              setScaleFitMode={setScaleFitMode}
              selection={selection}
              studioMode={studioMode}
              hasSourceImage={Boolean(sourceImage)}
              visualHeight={compositionStage.height}
              overhangPx={compositionStage.overhangPx}
            />

            <label className="flex items-center gap-2 rounded-[8px] border border-lira-quiet bg-lira-ground p-3 text-xs font-mono text-lira-ink">
              <input type="checkbox" checked={elementType === 'wall' || elementType !== 'floor' && collisionGrid.some(row => row.some(Boolean))}
                disabled={elementType === 'floor' || elementType === 'wall'}
                onChange={event => { handleSetAllCollision(event.target.checked); setDirectionalCollisionGrids({}) }} />
              Obstáculo com colisão
              <span className="ml-auto text-[10px] font-mono text-lira-muted">Ajuste por tile em Montagem</span>
            </label>

            {elementType === 'furniture' && (
              <HouseConfigControls
                isHouse={isHouse}
                onToggleHouse={(enabled) => {
                  setIsHouse(enabled)
                  if (enabled) {
                    const ceilW = Math.max(1, Math.ceil(tileWidth))
                    const ceilH = Math.max(1, Math.ceil(tileHeight))
                    const hasDoors = doorGrid.some((row) => row.some(Boolean))
                    if (!hasDoors) {
                      const defaults = resolveHouseDoorCells(ceilW, ceilH, houseShellConfig)
                      const nextDoors = Array.from({ length: ceilH }, () => Array(ceilW).fill(false))
                      for (const d of defaults) {
                        if (nextDoors[d.row]?.[d.col] !== undefined) nextDoors[d.row][d.col] = true
                      }
                      setDoorGrid(nextDoors)
                    }
                    if (!collisionGrid.some((row) => row.some(Boolean))) {
                      setCollisionGrid(buildHouseCollisionGrid(ceilW, ceilH, houseShellConfig))
                    }
                    if (compositeLayers.length === 1) {
                      const l = compositeLayers[0]
                      const origW = l.origWidth || l.width
                      const origH = l.origHeight || l.height
                      if (origW > 0 && origH > 0 && compositeBoardWidth * (origH / origW) > compositeBoardHeight + 1) {
                        const fitted = [fitLayerForStudioBoard(l, compositeBoardWidth, compositeBoardHeight, 'fit', true)]
                        setCompositeLayers(fitted)
                        setFrameLayerStates((prev) => frameLayersWithActiveEdits(prev, selectedFrameIdx, fitted))
                      }
                    }
                  } else {
                    if (composeTool === 'door') setComposeTool('move')
                    if (compositeLayers.some((l) => l.y + l.height > compositeBoardHeight + 1)) {
                      const fitted = compositeLayers.map((l) =>
                        fitLayerForStudioBoard(l, compositeBoardWidth, compositeBoardHeight, scaleFitMode, false)
                      )
                      setCompositeLayers(fitted)
                      setFrameLayerStates((prev) => frameLayersWithActiveEdits(prev, selectedFrameIdx, fitted))
                    }
                  }
                }}
                houseShell={houseShellConfig}
                onChange={setHouseShellConfig}
                showDoorPaintingHint={studioMode === 'compose'}
              />
            )}

            {elementType === 'furniture' && (
              <FurnitureLightControls
                light={furnitureLight}
                onChange={setFurnitureLight}
              />
            )}

            {studioMode === 'draw' && elementType === 'furniture' && <div className="rounded-[8px] border border-lira-quiet bg-lira-panel p-3">
              <p className="text-xs font-mono text-lira-muted mb-2">Direção do desenho</p>
              <div className="grid grid-cols-4 gap-1">{(['down', 'left', 'up', 'right'] as Direction[]).map((direction, index) =>
                <button type="button" key={direction} aria-pressed={direction === activeDirection} onClick={() => { drawRevision.current++; handleSelectDirection(direction) }} className={`rounded-[6px] px-1 py-2 text-[11px] font-mono font-bold border ${direction === activeDirection ? 'bg-lira-accent text-lira-ground border-lira-accent' : 'bg-lira-ground text-lira-muted border-lira-quiet hover:text-lira-ink'}`}>{['Frente', 'Esquerda', 'Costas', 'Direita'][index]}</button>)}</div>
            </div>}

            {studioMode === 'crop' && <TransparencyControls
              enableBgRemoval={enableBgRemoval}
              setEnableBgRemoval={setEnableBgRemoval}
              targetColor={targetColor}
              setTargetColor={setTargetColor}
              tolerance={tolerance}
              setTolerance={setTolerance}
              removeWhiteFringe={removeWhiteFringe}
              setRemoveWhiteFringe={setRemoveWhiteFringe}
              isEyedropperActive={isEyedropperActive}
              setIsEyedropperActive={setIsEyedropperActive}
            />}

            <CroppedClipsList
              croppedClips={croppedClips}
              onAddClipToComposition={handleAddClipToCompositionBoard}
              onDeleteClip={handleDeleteClip}
            />

            {studioMode !== 'crop' && (
              <LayerManager
                compositeLayers={compositeLayers}
                selectedLayerId={selectedLayerId}
                setSelectedLayerId={setSelectedLayerId}
                onFlipLayer={handleFlipLayer}
                onDuplicateLayer={handleDuplicateLayer}
                onDeleteLayer={handleDeleteLayer}
                onMoveLayerOrder={handleMoveLayerOrder}
                onChangeLayerOpacity={handleChangeLayerOpacity}
                onFitLayersToBoard={handleFitLayersToBoard}
              />
            )}

            <AnimationTimeline
              frames={frames}
              selectedFrameIdx={selectedFrameIdx}
              setSelectedFrameIdx={handleSelectFrame}
              onCaptureFrame={handleBakeCompositionToFrame}
              onDeleteFrame={handleDeleteFrame}
              isPlayingAnim={isPlayingAnim}
              setIsPlayingAnim={setIsPlayingAnim}
              frameRateMs={frameRateMs}
              setFrameRateMs={setFrameRateMs}
              animCanvasRef={animCanvasRef}
            />
          </div>
        </div>

        {isResizingCanvas && <p role="status" className="px-4 py-2 text-xs font-mono text-lira-accent">Redimensionando a tela…</p>}
        {saveError && <p role="alert" className="px-4 py-2 text-xs font-mono text-lira-error bg-lira-error/15">{saveError}</p>}
        <div className="p-4 border-t border-dashed border-lira-rule/60 bg-lira-sidebar flex flex-wrap gap-2 items-center justify-between">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleClearBoard}
              className="px-3 py-1.5 rounded-[8px] bg-lira-surface hover:border-lira-accent border border-lira-rule text-lira-muted hover:text-lira-ink text-xs font-mono font-semibold transition-colors flex items-center gap-1.5"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Limpar Mesa</span>
            </button>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setCustomModalOpen(false)}
              disabled={isSaving || isResizingCanvas}
              className="px-4 py-2 rounded-[8px] text-xs font-mono font-bold text-lira-muted hover:text-lira-ink bg-lira-surface border border-lira-rule hover:border-lira-accent transition-colors disabled:opacity-50"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={handleSaveAsset}
              disabled={isSaving || isResizingCanvas}
              className="px-6 py-2 rounded-[8px] text-xs font-mono font-black bg-lira-accent hover:bg-lira-ink text-lira-ground border-2 border-lira-accent hover:border-lira-ink transition-colors flex items-center gap-1.5"
            >
              <Check className="w-4 h-4" />
              <span>{isSaving ? 'Salvando…' : 'Salvar Elemento no Catálogo'}</span>
            </button>
          </div>
        </div>
        </Tabs>
      </DialogContent>
    </Dialog>
  )
}
