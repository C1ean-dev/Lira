// @vitest-environment jsdom
import React from 'react'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

const mocks = vi.hoisted(() => ({
  exportCategoryAtlas: vi.fn(),
}))

vi.mock('../../engine/avatar/avatarAtlasExporter', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../engine/avatar/avatarAtlasExporter')>()
  return {
    ...actual,
    exportCategoryAtlas: mocks.exportCategoryAtlas,
  }
})

vi.mock('../../p2p/PeerManager', () => ({
  PeerManager: {
    getInstance: () => ({
      broadcast: vi.fn(),
      sendPlayerUpdate: vi.fn(),
      sendChatMessage: vi.fn(),
    }),
  },
}))

vi.mock('../../components/avatar-customizer/AvatarPreviewCanvas', () => ({
  AvatarPreviewCanvas: () => <div data-testid="avatar-preview-canvas" />,
}))

vi.mock('../../editor/PixelArtThumbnail', () => ({
  PixelArtThumbnail: ({ id }: { id: string }) => <div data-testid={`thumb-${id}`} />,
}))

import { AvatarCustomizerModal } from '../../components/AvatarCustomizerModal'
import { AtlasExportModal } from '../../components/avatar-customizer/AtlasExportModal'
import { AtlasImportModal } from '../../components/avatar-customizer/AtlasImportModal'
import { AvatarEffectCreatorModal } from '../../components/avatar-customizer/AvatarEffectCreatorModal'
import { AvatarSpritesheetSlicerModal } from '../../components/avatar-customizer/AvatarSpritesheetSlicerModal'
import { AvatarPixelArtModal } from '../../editor/avatar/AvatarPixelArtModal'
import { CustomElementModal } from '../../editor/CustomElementModal'
import { DEFAULT_AVATAR } from '../../engine/Constants'
import { useGameStore } from '../../store/useGameStore'
import { useCustomAssetsStore } from '../../store/useCustomAssetsStore'
import type { CustomAsset } from '../../types/customAsset'

const initialGameState = useGameStore.getState()
const initialCustomAssetsState = useCustomAssetsStore.getState()

const createCanvas2dContextStub = () => {
  const gradient = { addColorStop: vi.fn() }
  return {
    fillStyle: '#000000',
    strokeStyle: '#000000',
    lineWidth: 1,
    font: '12px monospace',
    textAlign: 'left',
    textBaseline: 'top',
    globalAlpha: 1,
    imageSmoothingEnabled: false,
    clearRect: vi.fn(),
    fillRect: vi.fn(),
    strokeRect: vi.fn(),
    drawImage: vi.fn(),
    getImageData: vi.fn((_x: number, _y: number, w = 1, h = 1) => ({
      width: w,
      height: h,
      data: new Uint8ClampedArray(Math.max(1, w) * Math.max(1, h) * 4),
    })),
    putImageData: vi.fn(),
    createImageData: vi.fn((w = 1, h = 1) => ({
      width: w,
      height: h,
      data: new Uint8ClampedArray(Math.max(1, w) * Math.max(1, h) * 4),
    })),
    save: vi.fn(),
    restore: vi.fn(),
    translate: vi.fn(),
    scale: vi.fn(),
    rotate: vi.fn(),
    beginPath: vi.fn(),
    closePath: vi.fn(),
    arc: vi.fn(),
    fill: vi.fn(),
    stroke: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    setLineDash: vi.fn(),
    createLinearGradient: vi.fn(() => gradient),
    createRadialGradient: vi.fn(() => gradient),
    measureText: vi.fn(() => ({ width: 20 })),
    fillText: vi.fn(),
    strokeText: vi.fn(),
  } as unknown as CanvasRenderingContext2D
}

class MockImage {
  naturalWidth = 64
  naturalHeight = 64
  width = 64
  height = 64
  complete = true
  crossOrigin: string | null = null
  onload: ((ev: Event) => void) | null = null
  onerror: ((ev: Event) => void) | null = null
  private _src = ''

  get src() {
    return this._src
  }

  set src(value: string) {
    this._src = value
    if (value) {
      queueMicrotask(() => {
        this.onload?.(new Event('load'))
      })
    }
  }
}

beforeAll(() => {
  if (!window.PointerEvent) window.PointerEvent = MouseEvent as typeof PointerEvent
  HTMLElement.prototype.hasPointerCapture = () => false
  HTMLElement.prototype.setPointerCapture = () => {}
  HTMLElement.prototype.releasePointerCapture = () => {}
  HTMLElement.prototype.scrollIntoView = () => {}
  HTMLElement.prototype.scrollTo = () => {}

  if (typeof globalThis.ResizeObserver === 'undefined') {
    globalThis.ResizeObserver = class ResizeObserver {
      observe() {}
      unobserve() {}
      disconnect() {}
    }
  }

  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation((contextId: string) => {
    if (contextId === '2d') return createCanvas2dContextStub()
    return null
  })
  vi.spyOn(HTMLCanvasElement.prototype, 'toDataURL').mockImplementation(() => 'data:image/png;base64,AA==')
  vi.stubGlobal('Image', MockImage)
})

const sampleAssets: CustomAsset[] = [
  {
    id: 'furn_chair',
    name: 'Cadeira Azul',
    type: 'furniture',
    category: 'Geral',
    width: 1,
    height: 1,
    isObstacle: true,
    frames: ['data:image/png;base64,chair'],
    createdAt: 1,
  },
]

const clickOutsideOverlay = async (user: ReturnType<typeof userEvent.setup>) => {
  const overlays = Array.from(document.body.querySelectorAll('.fixed.inset-0'))
  const overlay = overlays.at(-1) as HTMLElement | undefined
  expect(overlay).toBeTruthy()
  await user.click(overlay!)
}

describe('DialogsBatchC — Modais dos estúdios de avatar e assets com Radix Dialog', () => {
  beforeEach(() => {
    mocks.exportCategoryAtlas.mockReset()
    useGameStore.setState(initialGameState)
    useCustomAssetsStore.setState(initialCustomAssetsState)
  })

  afterEach(() => {
    cleanup()
    useGameStore.setState(initialGameState)
    useCustomAssetsStore.setState(initialCustomAssetsState)
  })

  it('AvatarCustomizerModal renders dialog in portal, closes on Escape, and stacks AvatarPixelArtModal at z-[130]', async () => {
    const user = userEvent.setup()
    const onClose = vi.fn()
    const onClosePixel = vi.fn()

    const { rerender } = render(<AvatarCustomizerModal isOpen={true} onClose={onClose} />)

    const customizerDialog = screen.getByRole('dialog', { name: /Editar Avatar/i })
    expect(document.body.contains(customizerDialog)).toBe(true)
    expect(customizerDialog.className).toContain('z-[100]')

    rerender(
      <>
        <AvatarCustomizerModal isOpen={true} onClose={onClose} />
        <AvatarPixelArtModal
          isOpen={true}
          onClose={onClosePixel}
          category="other"
          presetName="Teste"
          avatar={DEFAULT_AVATAR}
          onSave={vi.fn()}
        />
      </>
    )

    const pixelDialog = screen.getByRole('dialog', { name: /Estúdio Pixel Art/i })
    expect(pixelDialog.className).toContain('z-[130]')

    await user.keyboard('{Escape}')
    expect(onClosePixel).toHaveBeenCalledTimes(1)
    expect(onClose).not.toHaveBeenCalled()

    rerender(<AvatarCustomizerModal isOpen={true} onClose={onClose} />)
    await user.keyboard('{Escape}')
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('AtlasExportModal closes on Escape/outside click when idle and blocks dismiss while exporting', async () => {
    const user = userEvent.setup()
    const onClose = vi.fn()

    let resolveExport!: (value: { xmlString: string; pngDataUrl: string }) => void
    mocks.exportCategoryAtlas.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveExport = resolve
        })
    )

    render(
      <AtlasExportModal
        isOpen={true}
        onClose={onClose}
        category="furniture"
        customAssets={sampleAssets}
      />
    )

    const dialog = screen.getByRole('dialog', { name: /Exportar Atlas/i })
    expect(dialog.className).toContain('z-[110]')

    await user.keyboard('{Escape}')
    expect(onClose).toHaveBeenCalledTimes(1)
    onClose.mockClear()

    await clickOutsideOverlay(user)
    expect(onClose).toHaveBeenCalledTimes(1)
    onClose.mockClear()

    await user.click(screen.getByRole('button', { name: /Cadeira Azul/i }))
    await user.click(screen.getByRole('button', { name: 'Exportar (1)' }))

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Exportando/i })).toBeTruthy()
    })

    await user.keyboard('{Escape}')
    await clickOutsideOverlay(user)
    expect(onClose).not.toHaveBeenCalled()

    resolveExport({ xmlString: '<TextureAtlas />', pngDataUrl: 'data:image/png;base64,ok' })
    await waitFor(() => {
      expect(screen.queryByRole('button', { name: /Exportando/i })).toBeNull()
    })
  })

  it('AtlasImportModal renders as dialog and closes on Escape and close button', async () => {
    const user = userEvent.setup()
    const onClose = vi.fn()

    render(<AtlasImportModal isOpen={true} onClose={onClose} category="other" />)

    const dialog = screen.getByRole('dialog', { name: /Importar Atlas Sparrow/i })
    expect(dialog.className).toContain('z-[110]')

    await user.keyboard('{Escape}')
    expect(onClose).toHaveBeenCalledTimes(1)

    await user.click(screen.getByRole('button', { name: 'Fechar' }))
    expect(onClose).toHaveBeenCalledTimes(2)
  })

  it('AvatarEffectCreatorModal prevents accidental outside click and closes on Escape', async () => {
    const user = userEvent.setup()
    const onClose = vi.fn()

    render(
      <AvatarEffectCreatorModal
        isOpen={true}
        kind="aura"
        onClose={onClose}
        onSave={vi.fn()}
      />
    )

    const dialog = screen.getByRole('dialog', { name: /Criar Nova Aura/i })
    expect(dialog.className).toContain('z-[120]')

    await clickOutsideOverlay(user)
    expect(onClose).not.toHaveBeenCalled()

    await user.keyboard('{Escape}')
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('AvatarSpritesheetSlicerModal ignores outside click, cancels eyedropper on first Escape, and stacks XML modal at z-[130]', async () => {
    const user = userEvent.setup()
    const onClose = vi.fn()

    render(
      <AvatarSpritesheetSlicerModal
        isOpen={true}
        onClose={onClose}
        imageSrc="data:image/png;base64,sheet"
        category="other"
      />
    )

    const slicerDialog = screen.getByRole('dialog', { name: /Fatiador com Seletor Livre/i })
    expect(slicerDialog.className).toContain('z-[120]')

    // Ignores outside pointer down to protect slicing work
    await clickOutsideOverlay(user)
    expect(onClose).not.toHaveBeenCalled()

    // Wait for MockImage onload to enable buttons that depend on sourceImg
    const xmlBtn = (await screen.findByRole('button', { name: /Ver XML Gerado/i })) as HTMLButtonElement
    await waitFor(() => expect(xmlBtn.disabled).toBe(false))

    // Open XML submodal -> z-[130], closes on Escape without closing slicer
    await user.click(xmlBtn)
    const xmlDialog = screen.getByRole('dialog', { name: /Sparrow TextureAtlas XML Gerado/i })
    expect(xmlDialog.className).toContain('z-[130]')

    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog', { name: /Sparrow TextureAtlas XML Gerado/i })).toBeNull()
    expect(onClose).not.toHaveBeenCalled()

    // Enable background removal, activate eyedropper -> first Escape disables eyedropper, second Escape closes slicer
    await user.click(screen.getByRole('switch', { name: 'Remoção de Fundo' }))
    await user.click(screen.getByRole('button', { name: /Conta-gotas/i }))
    expect(screen.getByText(/Conta-gotas ativo/i)).toBeTruthy()

    await user.keyboard('{Escape}')
    expect(screen.queryByText(/Conta-gotas ativo/i)).toBeNull()
    expect(onClose).not.toHaveBeenCalled()

    await user.keyboard('{Escape}')
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('AvatarPixelArtModal uses z-[130], blocks outside click, and closes ColorWheel on first Escape', async () => {
    const user = userEvent.setup()
    const onClose = vi.fn()

    render(
      <AvatarPixelArtModal
        isOpen={true}
        onClose={onClose}
        category="other"
        presetName="Hero"
        avatar={DEFAULT_AVATAR}
        onSave={vi.fn()}
      />
    )

    const dialog = screen.getByRole('dialog', { name: /Estúdio Pixel Art/i })
    expect(dialog.className).toContain('z-[130]')

    await clickOutsideOverlay(user)
    expect(onClose).not.toHaveBeenCalled()

    await user.click(screen.getByRole('button', { name: /Roda de Cores/i }))
    await user.keyboard('{Escape}')
    expect(onClose).not.toHaveBeenCalled()

    await user.keyboard('{Escape}')
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('draws the saved pet on the canvas and in both previews when opened from the pet gallery', async () => {
    const frame = 'data:image/png;base64,cGV0'
    useCustomAssetsStore.setState({ customAssets: [{
      id: 'avatar_pet_saved',
      name: 'Pet salvo',
      type: 'avatar',
      category: 'Geral',
      avatarSlot: 'pet',
      width: 2,
      height: 2,
      pixelWidth: 64,
      pixelHeight: 64,
      isObstacle: false,
      frames: [frame],
      directionalFrames: { down: [frame] },
      createdAt: 1,
      creationSource: 'studio',
    }] })

    render(<AvatarCustomizerModal isOpen={true} onClose={vi.fn()} />)
    await userEvent.setup().click(screen.getAllByRole('button', { name: 'Pet / Mascote' })[0])
    fireEvent.click(screen.getByTitle('Pintar / Editar Pixels de Pet salvo no Estúdio Pixel Art'))

    const dialog = screen.getByRole('dialog', { name: /Estúdio Pixel Art/i })
    const studio = within(dialog)
    const saveButton = studio.getByRole('button', { name: 'Salvar Preset' }) as HTMLButtonElement
    const saveWasDisabledWhileLoading = saveButton.disabled

    expect((await studio.findByAltText('1x')).getAttribute('src')).toBe(frame)
    expect(studio.getByAltText('2x').getAttribute('src')).toBe(frame)
    const canvas = dialog.querySelector('canvas')
    const contextMock = vi.mocked(HTMLCanvasElement.prototype.getContext).mock
    const canvasContext = contextMock.results[contextMock.contexts.indexOf(canvas)]?.value as CanvasRenderingContext2D | undefined
    expect(canvasContext?.drawImage).toHaveBeenCalledWith(expect.objectContaining({ src: frame }), 0, 0)
    expect(saveWasDisabledWhileLoading).toBe(true)
    expect(saveButton.disabled).toBe(false)
  })

  it('CustomElementModal preserves the draft on outside click or Escape and closes on Cancel', async () => {
    const user = userEvent.setup()
    useCustomAssetsStore.getState().openCreateModal('draw', 'Geral', 'furniture')

    render(<CustomElementModal />)

    const dialog = screen.getByRole('dialog', { name: /Estúdio de Elementos/i })
    expect(dialog.className).toContain('z-[110]')

    await clickOutsideOverlay(user)
    expect(useCustomAssetsStore.getState().isCustomModalOpen).toBe(true)

    const name = screen.getByDisplayValue(/Nova Mob/i) as HTMLInputElement
    await user.clear(name)
    await user.type(name, 'Mesa nova')
    await user.keyboard('{Escape}')
    expect(useCustomAssetsStore.getState().isCustomModalOpen).toBe(true)
    expect(name.value).toBe('Mesa nova')

    await user.click(screen.getByRole('button', { name: 'Cancelar' }))
    expect(useCustomAssetsStore.getState().isCustomModalOpen).toBe(false)
  })
})
