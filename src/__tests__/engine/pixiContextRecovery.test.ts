// @vitest-environment jsdom

import { Application, RenderTexture } from 'pixi.js'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { CameraManager } from '../../engine/camera/CameraManager'
import { PixiWorldRenderer } from '../../engine/pixi/PixiWorldRenderer'
import { useMapStore } from '../../store/useMapStore'
import { useSettingsStore } from '../../store/useSettingsStore'

const overlayState = { hoverTile: null, zoneDragStart: null, zoneDragCurrent: null, fps: 60 }

function mockPixiApplication() {
  vi.stubGlobal('CanvasRenderingContext2D', class {})
  const context2d = {
    fillRect: vi.fn(),
    createRadialGradient: () => ({ addColorStop: vi.fn() }),
    measureText: (text: string) => ({ width: text.length * 8, actualBoundingBoxAscent: 8, actualBoundingBoxDescent: 2 }),
  }
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation((type: string) => (
    type === '2d' ? context2d as unknown as CanvasRenderingContext2D : null
  ))

  const canvas = document.createElement('canvas')
  const screen = { width: 800, height: 600 }
  const resize = vi.fn((width: number, height: number) => Object.assign(screen, { width, height }))
  const render = vi.fn<(options: { target?: RenderTexture }) => void>()
  const generateTexture = vi.fn(() => RenderTexture.create({ width: 32, height: 32 }))

  const init = vi.spyOn(Application.prototype, 'init').mockImplementation(async function (this: Application) {
    Object.assign(this, { renderer: { canvas, screen, resize, render, generateTexture, background: {} } })
  })
  vi.spyOn(Application.prototype, 'destroy').mockImplementation(function (this: Application) {
    this.stage.destroy({ children: true })
    this.canvas.remove()
  })

  return { canvas, generateTexture, init, render, resize }
}

describe('PixiJS WebGL context recovery', () => {
  const originalMap = useMapStore.getState().mapData
  const { lightingEnabled } = useSettingsStore.getState()
  let renderer: PixiWorldRenderer
  let onRenderError: ReturnType<typeof vi.fn>

  beforeEach(() => {
    useSettingsStore.setState({ lightingEnabled: false })
    useMapStore.setState({
      mapData: {
        id: 'pixi-context-recovery', name: 'Test map', width: 1, height: 1, tileSize: 32,
        spawnPoint: { x: 0, y: 0 }, floors: [['wood_parquet']], walls: [[null]], furniture: [], zones: [],
      },
    })
    onRenderError = vi.fn()
    renderer = new PixiWorldRenderer(document.createElement('div'), onRenderError)
  })

  afterEach(() => {
    renderer.dispose()
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
    useMapStore.setState({ mapData: originalMap })
    useSettingsStore.setState({ lightingEnabled })
  })

  it('resumes drawing and rebuilds the GPU-generated floor textures after WebGL is restored', async () => {
    const { canvas, generateTexture, init, render } = mockPixiApplication()
    const camera = new CameraManager()
    await renderer.init()

    expect(renderer.renderFrame(camera, 0, overlayState)).toBe(true)
    expect(generateTexture).toHaveBeenCalledTimes(1)
    const originalTileTexture = generateTexture.mock.results[0].value
    const originalFloorBake = render.mock.calls[0][0].target
    expect(originalFloorBake).toBeInstanceOf(RenderTexture)

    const lost = new Event('webglcontextlost', { cancelable: true })
    canvas.dispatchEvent(lost)
    expect(lost.defaultPrevented).toBe(true)
    expect(renderer.renderFrame(camera, 16, overlayState)).toBe(false)
    expect(onRenderError).toHaveBeenLastCalledWith(expect.stringContaining('WebGL'))

    canvas.dispatchEvent(new Event('webglcontextrestored'))
    expect(renderer.renderFrame(camera, 32, overlayState)).toBe(true)
    expect(onRenderError).toHaveBeenLastCalledWith(null)
    expect(init).toHaveBeenCalledTimes(1)
    expect(generateTexture).toHaveBeenCalledTimes(2)
    expect(originalTileTexture.destroyed).toBe(true)
    expect(originalFloorBake?.destroyed).toBe(true)
    const floorBakes = render.mock.calls.flatMap(([options]) => options.target ? [options.target] : [])
    expect(floorBakes).toHaveLength(2)
    expect(floorBakes[1]).not.toBe(originalFloorBake)
  })

  it('defers viewport resizes during context loss and applies the latest size on restoration', async () => {
    const { canvas, resize } = mockPixiApplication()
    await renderer.init()

    canvas.dispatchEvent(new Event('webglcontextlost', { cancelable: true }))
    renderer.syncSize(1024, 768)
    renderer.syncSize(1280, 720)
    expect(resize).not.toHaveBeenCalled()

    canvas.dispatchEvent(new Event('webglcontextrestored'))
    expect(resize).toHaveBeenCalledExactlyOnceWith(1280, 720)
  })

  it('ignores context events from a canvas after the world is disposed', async () => {
    const { canvas } = mockPixiApplication()
    await renderer.init()
    renderer.dispose()

    canvas.dispatchEvent(new Event('webglcontextlost', { cancelable: true }))
    canvas.dispatchEvent(new Event('webglcontextrestored'))

    expect(onRenderError).not.toHaveBeenCalled()
  })
})
