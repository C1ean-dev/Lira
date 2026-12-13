import React from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { spriteFrame } from '../../assets/spriteFrame'
import { CustomElementModal } from '../../editor/CustomElementModal'
import { CompositionStudio } from '../../editor/custom-element/CompositionStudio'
import { AssetDrawingStudio } from '../../editor/custom-element/AssetDrawingStudio'
import { AssetPropertiesForm } from '../../editor/custom-element/AssetPropertiesForm'
import {
  fitResizedDrawingLayer,
  hydrateStudioFrames,
  resolveCompositionStage,
  shouldPreserveSingleLayerRaster,
} from '../../editor/custom-element/assetStudioDraft'
import { Tabs } from '../../components/ui/Tabs'
import { bakeLayersToDataUrl } from '../../utils/imageResize'
import { resizeDrawingLayer } from '../../editor/custom-element/resizeDrawingLayer'
import type { CustomAsset } from '../../types/customAsset'

const mocks = vi.hoisted(() => ({
  store: {} as Record<string, any>,
  update: vi.fn(async () => {}),
  useState: vi.fn(),
  useRef: vi.fn(),
  useEffect: vi.fn(),
}))

vi.mock('react', async (importOriginal) => ({
  ...(await importOriginal<typeof import('react')>()),
  useState: mocks.useState,
  useRef: mocks.useRef,
  useEffect: mocks.useEffect,
}))
vi.mock('../../store/useCustomAssetsStore', () => ({ useCustomAssetsStore: () => mocks.store }))
vi.mock('../../store/useMapStore', () => ({
  useMapStore: () => ({ setSelectedFurnitureDefId: vi.fn(), setActiveTool: vi.fn() }),
}))
vi.mock('../../utils/imageResize', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../utils/imageResize')>()),
  bakeLayersToDataUrl: vi.fn(async () => 'baked-frame'),
  bakeLayersToDataUrlSync: vi.fn(() => 'baked-frame'),
}))
vi.mock('../../editor/custom-element/resizeDrawingLayer', () => ({
  resizeDrawingLayer: vi.fn(async (_source, width, height) => ({
    dataUrl: `resized-${width}x${height}`,
    width,
    height,
  })),
}))

let slots: any[]
let cursor: number
let dirty: boolean
let effects: Array<() => void>
let tree: React.ReactNode

function render(component: () => React.ReactNode = () => CustomElementModal({})) {
  for (let pass = 0; pass < 25; pass++) {
    cursor = 0
    dirty = false
    effects = []
    tree = component()
    effects.forEach((effect) => effect())
    if (!dirty) return
  }
  throw new Error('Component did not settle')
}

function elements(node: React.ReactNode): React.ReactElement[] {
  if (Array.isArray(node)) return node.flatMap(elements)
  if (!React.isValidElement(node)) return []
  return [node, ...elements((node.props as any).children)]
}

const studio = () =>
  elements(tree).find((element) => element.type === CompositionStudio)!.props as React.ComponentProps<
    typeof CompositionStudio
  >
const properties = () =>
  elements(tree).find((element) => element.type === AssetPropertiesForm)!.props as React.ComponentProps<
    typeof AssetPropertiesForm
  >
const selectTab = (mode: 'draw' | 'crop' | 'compose') => {
  ;(elements(tree).find((element) => element.type === Tabs)!.props as any).onValueChange(mode)
  render()
}

async function save() {
  const button = elements(tree).find(
    (element) =>
      element.type === 'button' &&
      elements((element.props as any).children).some(
        (child) => child.props.children === 'Salvar Elemento no Catálogo'
      )
  )!
  await (button.props as any).onClick()
  return mocks.update.mock.calls.at(-1)![1] as CustomAsset
}

const WITCH_TOWER_FRAME = spriteFrame('./assets/packs/halloween.png', 356, 34, 121, 188)

function createWitchTowerAsset(): CustomAsset {
  return {
    id: 'lira_house_witch_tower_v1',
    name: 'Torre da Bruxa',
    type: 'furniture',
    category: 'Casas',
    width: 8,
    height: 6,
    pixelWidth: 256,
    pixelHeight: 192,
    isObstacle: true,
    collisionGrid: Array.from({ length: 6 }, (_, r) =>
      Array.from({ length: 8 }, (_, c) => !(r === 5 && (c === 2 || c === 3)))
    ),
    houseShell: {
      doorCols: [2, 3],
      doorCells: [
        { col: 2, row: 5 },
        { col: 3, row: 5 },
      ],
      overhangPx: 218,
      defaultInteriorWidth: 12,
      defaultInteriorHeight: 12,
    },
    frames: [WITCH_TOWER_FRAME],
    createdAt: 1,
  }
}

beforeEach(() => {
  slots = []
  mocks.update.mockClear()
  vi.mocked(bakeLayersToDataUrl).mockClear()
  vi.mocked(resizeDrawingLayer).mockClear()
  vi.useFakeTimers()
  vi.stubGlobal('window', new EventTarget())
  vi.stubGlobal(
    'Image',
    class {
      src = ''
      complete = true
      naturalWidth = 121
      naturalHeight = 188
      onload: (() => void) | null = null
      onerror: (() => void) | null = null
    }
  )
  mocks.useState.mockImplementation((initial: any) => {
    const index = cursor++
    if (!(index in slots)) slots[index] = typeof initial === 'function' ? initial() : initial
    return [
      slots[index],
      (value: any) => {
        const next = typeof value === 'function' ? value(slots[index]) : value
        if (!Object.is(next, slots[index])) {
          slots[index] = next
          dirty = true
        }
      },
    ]
  })
  mocks.useRef.mockImplementation((initial: any) => {
    const index = cursor++
    return slots[index] ?? (slots[index] = { current: initial })
  })
  mocks.useEffect.mockImplementation((effect: () => unknown, deps?: unknown[]) => {
    const index = cursor++
    const previous = slots[index]
    if (!previous || !deps || deps.some((value, i) => !Object.is(value, previous[i]))) {
      slots[index] = deps
      effects.push(() => {
        effect()
      })
    }
  })
})

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

describe('Element Studio anti-distortion & proportion preservation', () => {
  it('hydrates Torre da Bruxa at its true 121x188 resolution and 256x398 overhang stage without stretching', () => {
    const tower = createWitchTowerAsset()
    const draft = hydrateStudioFrames(tower)
    const baseLayer = draft.frameLayers[0][0]

    expect(baseLayer.origWidth).toBe(121)
    expect(baseLayer.origHeight).toBe(188)
    expect(baseLayer.x).toBe(0)
    expect(baseLayer.y).toBe(0)
    expect(baseLayer.width).toBe(256)
    expect(baseLayer.height).toBe(398)

    const stage = resolveCompositionStage(256, 192, true, draft.frameLayers[0], tower.houseShell)
    expect(stage).toEqual({
      width: 256,
      height: 398,
      footprintOffsetY: 206,
      overhangPx: 206,
    })
    expect(shouldPreserveSingleLayerRaster(stage.width, stage.height, true, draft.frameLayers[0])).toBe(true)
  })

  it('hydrates non-house pack props at exact 1:1 sprite placement without stretching to tile bounds', () => {
    const pumpkin: CustomAsset = {
      id: 'pumpkin',
      name: 'Abóbora',
      type: 'furniture',
      category: 'Halloween',
      width: 2,
      height: 2,
      pixelWidth: 64,
      pixelHeight: 64,
      isObstacle: true,
      frames: [spriteFrame('./assets/packs/halloween.png', 261, 229, 54, 42)],
      createdAt: 1,
    }
    const bench: CustomAsset = {
      id: 'bench',
      name: 'Banco',
      type: 'furniture',
      category: 'Vila',
      width: 2,
      height: 1,
      pixelWidth: 64,
      pixelHeight: 32,
      isObstacle: true,
      frames: [spriteFrame('./assets/packs/village.png', 208, 25, 32, 23)],
      createdAt: 1,
    }

    const pLayer = hydrateStudioFrames(pumpkin).frameLayers[0][0]
    expect(pLayer).toMatchObject({ origWidth: 54, origHeight: 42, width: 54, height: 42, x: 5, y: 22 })

    const bLayer = hydrateStudioFrames(bench).frameLayers[0][0]
    expect(bLayer).toMatchObject({ origWidth: 32, origHeight: 23, width: 32, height: 23, x: 16, y: 9 })
  })

  it('preserves Torre da Bruxa proportions across open, canvas resize (122x188), save, and reopen without squashing', async () => {
    const tower = createWitchTowerAsset()
    mocks.store = {
      isCustomModalOpen: true,
      editingAssetId: tower.id,
      initialStudioMode: 'compose',
      getAssetById: () => tower,
      getAllCategories: () => ['Casas'],
      updateCustomAsset: mocks.update,
      setCustomModalOpen: vi.fn(),
    }
    render()

    // Initial open: native 121x188 art, 256x192 map footprint, 398 visual height with 206px overhang
    expect(properties().canvasWidth).toBe(121)
    expect(properties().canvasHeight).toBe(188)
    expect(properties().pixelWidth).toBe(256)
    expect(properties().pixelHeight).toBe(192)
    expect(properties().visualHeight).toBe(398)
    expect(properties().overhangPx).toBe(206)

    // Saving immediately without drawing must preserve original crisp sprite (no squash into 256x192!)
    const untouchedSave = await save()
    expect(untouchedSave.frames[0]).toBe(WITCH_TOWER_FRAME)
    expect(untouchedSave.pixelWidth).toBe(256)
    expect(untouchedSave.pixelHeight).toBe(192)
    expect(untouchedSave.houseShell?.overhangPx).toBe(206)
    expect(vi.mocked(bakeLayersToDataUrl)).not.toHaveBeenCalled()

    // Resize canvas to 122x188 -> must stay full width 256 and proportional height 394 (NOT shrunk to 125x192)
    await properties().onSetCanvasSize(122, 188)
    render()
    expect(properties().canvasWidth).toBe(122)
    expect(properties().canvasHeight).toBe(188)
    expect(properties().pixelWidth).toBe(256)
    expect(properties().pixelHeight).toBe(192)
    expect(properties().visualHeight).toBe(394)
    expect(properties().overhangPx).toBe(202)

    // Switch to Draw tab -> canvas receives exact 122x188
    selectTab('draw')
    const drawing = elements(tree).find((e) => e.type === AssetDrawingStudio)!.props
    expect(drawing.width).toBe(122)
    expect(drawing.height).toBe(188)

    // Save -> preserves crisp 122x188 frame and updated overhangPx = 202
    const editedSave = await save()
    expect(editedSave.frames[0]).toBe('resized-122x188')
    expect(editedSave.pixelWidth).toBe(256)
    expect(editedSave.pixelHeight).toBe(192)
    expect(editedSave.houseShell?.overhangPx).toBe(202)
    expect(editedSave.frameLayers?.[0][0]).toMatchObject({
      x: 0,
      y: 0,
      width: 256,
      height: 394,
      origWidth: 122,
      origHeight: 188,
    })

    // Reopen saved asset ("salvar e voltar") -> exact same 122x188 canvas & 256x394 visual stage
    mocks.store.editingAssetId = 'reopened-tower'
    mocks.store.getAssetById = () => ({ ...JSON.parse(JSON.stringify(editedSave)), id: 'reopened-tower' })
    render()
    expect(properties().canvasWidth).toBe(122)
    expect(properties().canvasHeight).toBe(188)
    expect(properties().pixelWidth).toBe(256)
    expect(properties().pixelHeight).toBe(192)
    expect(properties().visualHeight).toBe(394)
    expect(properties().overhangPx).toBe(202)
  })

  it('maps collision and door clicks below the house overhang onto the bottom footprint accurately', async () => {
    const tower = createWitchTowerAsset()
    mocks.store = {
      isCustomModalOpen: true,
      editingAssetId: tower.id,
      initialStudioMode: 'compose',
      getAssetById: () => tower,
      getAllCategories: () => ['Casas'],
      updateCustomAsset: mocks.update,
      setCustomModalOpen: vi.fn(),
    }
    render()
    studio().composeCanvasRef.current = {
      getBoundingClientRect: () => ({ left: 0, top: 0 }),
      getContext: () => null,
    } as unknown as HTMLCanvasElement

    // composeZoom auto-defaults to 1 for tall 256x398 stage; footprintOffsetY = 206
    expect(studio().composeZoom).toBe(1)
    studio().setComposeTool('collision')
    render()

    // Click inside roof overhang (y = 50 < 206): must NOT alter row 0 collision
    studio().onComposeMouseDown({ clientX: 16, clientY: 50 } as React.MouseEvent<HTMLCanvasElement>)
    studio().onComposeMouseUp()
    render()
    expect(studio().collisionGrid[0][0]).toBe(true)

    // Click inside footprint row 0, col 0 (y = 206 + 16 = 222): toggles (0,0) from true to false
    studio().onComposeMouseDown({ clientX: 16, clientY: 222 } as React.MouseEvent<HTMLCanvasElement>)
    studio().onComposeMouseUp()
    render()
    expect(studio().collisionGrid[0][0]).toBe(false)
  })

  it('never cumulatively shrinks or drifts a layer across repeated canvas size changes', () => {
    let layers = [
      {
        id: 'l1',
        clipId: 'c1',
        name: 'Arte',
        dataUrl: 'a.png',
        x: 0,
        y: 0,
        width: 256,
        height: 192,
        origWidth: 256,
        origHeight: 192,
        flipH: false,
        opacity: 1,
      },
    ]

    // Simulate resizing 256 -> 1 -> 12 -> 122 -> 256
    for (const nextW of [1, 12, 122, 256]) {
      const prev = layers[0]
      layers = fitResizedDrawingLayer(
        [{ ...prev, origWidth: nextW, origHeight: 192 }],
        'l1',
        prev,
        256,
        192,
        'fit',
        false
      )
    }

    expect(layers[0]).toMatchObject({ x: 0, y: 0, width: 256, height: 192, origWidth: 256, origHeight: 192 })
  })

  it('does not trigger intermediate destructive resizes in AssetPropertiesForm while typing digits', () => {
    const onSetPixelSize = vi.fn()
    const onSetCanvasSize = vi.fn()
    const renderForm = () =>
      render(() =>
        AssetPropertiesForm({
          elementName: 'Torre',
          setElementName: vi.fn(),
          elementType: 'furniture',
          onSelectElementType: vi.fn(),
          category: 'Casas',
          setCategory: vi.fn(),
          allCategories: ['Casas'],
          isCreatingNewCategory: false,
          setIsCreatingNewCategory: vi.fn(),
          newCategoryName: '',
          setNewCategoryName: vi.fn(),
          onAddNewCategory: vi.fn(),
          canvasWidth: 121,
          canvasHeight: 188,
          onSetCanvasSize,
          tileWidth: 8,
          tileHeight: 6,
          onSetBoardSizeInTiles: vi.fn(),
          pixelWidth: 256,
          pixelHeight: 192,
          onSetPixelSize,
          scaleFitMode: 'fit',
          setScaleFitMode: vi.fn(),
          studioMode: 'compose',
        })
      )

    renderForm()
    const getPixelWidthInput = () =>
      elements(tree).find(
        (el) => el.type === 'input' && (el.props as any)['aria-label'] === 'Largura final no mapa em pixels'
      )!

    // Simulate typing "256" -> "25" -> "2" -> "128"
    ;(getPixelWidthInput().props as any).onChange({ target: { value: '25' } })
    renderForm()
    ;(getPixelWidthInput().props as any).onChange({ target: { value: '2' } })
    renderForm()
    ;(getPixelWidthInput().props as any).onChange({ target: { value: '128' } })
    renderForm()

    expect(onSetPixelSize).not.toHaveBeenCalled()

    // Committing on blur fires once with final value 128
    ;(getPixelWidthInput().props as any).onBlur()
    expect(onSetPixelSize).toHaveBeenCalledTimes(1)
    expect(onSetPixelSize).toHaveBeenCalledWith(128, 192)
  })
})
