// @vitest-environment jsdom
import React, { useState } from 'react'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

vi.mock('../../data/nativeAssets.json', () => ({ default: { categories: [], assets: [] } }))
vi.mock('../../media/MediaManager', () => ({
  MediaManager: {
    getInstance: () => ({
      updateInputVolume: vi.fn(),
      updateSensitivity: vi.fn(),
      updateScreenShareAudioVolume: vi.fn(),
      setTestMic: vi.fn(async () => {}),
      playAudioTestBeep: vi.fn(async () => {}),
      stopAudioTestBeep: vi.fn(),
      startScreenShare: vi.fn(async () => null),
      cancelPendingScreenShare: vi.fn(),
    }),
  },
}))

import { ScalarSlider } from '../../components/ui'
import { AudioDevicesTab } from '../../components/settings/AudioDevicesTab'
import { ScreenShareModal } from '../../components/ScreenShareModal'
import { SpotifyPlaybackFrame } from '../../components/spotify/SpotifyPlaybackCrop'
import { ColorWheelPicker } from '../../components/common/ColorWheelPicker'
import { FurnitureLightControls } from '../../editor/custom-element/FurnitureLightControls'
import { TransparencyControls } from '../../editor/custom-element/TransparencyControls'
import { AnimationTimeline } from '../../editor/custom-element/AnimationTimeline'
import { InputHandler } from '../../engine/input/InputHandler'
import { useMediaStore } from '../../store/useMediaStore'
import { DEFAULT_FURNITURE_LIGHT } from '../../types/customAsset'

const initialMedia = useMediaStore.getState()

const createCanvas2dContextStub = () => {
  const gradient = { addColorStop: vi.fn() }
  return {
    fillStyle: '#000000',
    strokeStyle: '#000000',
    lineWidth: 1,
    font: '12px monospace',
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
    beginPath: vi.fn(),
    closePath: vi.fn(),
    arc: vi.fn(),
    fill: vi.fn(),
    stroke: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    createLinearGradient: vi.fn(() => gradient),
    createRadialGradient: vi.fn(() => gradient),
  } as unknown as CanvasRenderingContext2D
}

beforeAll(() => {
  if (!window.PointerEvent) window.PointerEvent = MouseEvent as typeof PointerEvent
  HTMLElement.prototype.hasPointerCapture = () => false
  HTMLElement.prototype.setPointerCapture = () => {}
  HTMLElement.prototype.releasePointerCapture = () => {}
  HTMLElement.prototype.scrollIntoView = () => {}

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
} )

describe('Radix Slider e ScalarSlider', () => {
  beforeEach(() => {
    useMediaStore.setState(initialMedia)
  })

  afterEach(() => {
    cleanup()
    useMediaStore.setState(initialMedia)
  })

  it('ScalarSlider forwards aria-label, updates via keyboard, commits, respects disabled, and applies trackStyle', async () => {
    const user = userEvent.setup()
    const onCommit = vi.fn()

    const Controlled = ({ disabled = false }: { disabled?: boolean }) => {
      const [val, setVal] = useState(50)
      return (
        <ScalarSlider
          min={0}
          max={100}
          step={5}
          value={val}
          disabled={disabled}
          onValueChange={setVal}
          onValueCommit={onCommit}
          aria-label="Controle teste"
          aria-valuetext={`${val}%`}
          trackStyle={{ background: 'linear-gradient(to right, #000, #fff)' }}
        />
      )
    }

    const { rerender } = render(<Controlled />)
    const slider = screen.getByRole('slider', { name: 'Controle teste' })
    expect(slider.getAttribute('aria-valuenow')).toBe('50')
    expect(slider.getAttribute('aria-valuetext')).toBe('50%')
    expect(slider.parentElement?.parentElement?.firstElementChild?.getAttribute('style')).toContain('linear-gradient')

    slider.focus()
    await user.keyboard('{ArrowRight}')
    expect(slider.getAttribute('aria-valuenow')).toBe('55')
    expect(onCommit).toHaveBeenLastCalledWith(55)

    await user.keyboard('{Home}')
    expect(slider.getAttribute('aria-valuenow')).toBe('0')

    await user.keyboard('{End}')
    expect(slider.getAttribute('aria-valuenow')).toBe('100')

    rerender(<Controlled disabled={true} />)
    expect(slider.hasAttribute('data-disabled')).toBe(true)
    expect(slider.closest('[aria-disabled="true"]')).toBeTruthy()
  })

  it('continues syncing Spotify progress after releasing the thumb without moving it', () => {
    const onCommand = vi.fn()
    const frame = { playing: true, buttons: [], seek: { value: 25, position: 50, duration: 200 } }
    const { rerender } = render(<SpotifyPlaybackFrame frame={frame} busy={false} onCommand={onCommand} />)

    const thumb = screen.getByRole('slider')
    vi.spyOn(thumb, 'hasPointerCapture').mockReturnValue(true)
    const pointer = { pointerId: 1, button: 0, pointerType: 'mouse' }
    fireEvent.pointerDown(thumb, pointer)
    fireEvent.pointerUp(thumb, pointer)

    rerender(
      <SpotifyPlaybackFrame
        frame={{ ...frame, seek: { ...frame.seek, value: 30, position: 60 } }}
        busy={false}
        onCommand={onCommand}
      />
    )
    expect(thumb.getAttribute('aria-valuenow')).toBe('30')
    expect(onCommand).not.toHaveBeenCalled()
  })

  it('adjusts a focused slider by keyboard without cancelling the avatar route', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    const input = new InputHandler()
    input.setup()
    try {
      const route = [{ x: 5, y: 5 }]
      input.setPath(route)
      render(<ScalarSlider aria-label="Volume" value={50} onValueChange={onChange} />)
      screen.getByRole('slider', { name: 'Volume' }).focus()
      await user.keyboard('{ArrowRight}')

      expect(onChange).toHaveBeenCalledWith(51)
      expect(input.path).toEqual(route)
    } finally {
      input.dispose()
    }
  })

  it('AudioDevicesTab exposes Radix sliders for input, output, and sound effects volumes', async () => {
    const user = userEvent.setup()
    useMediaStore.setState({ inputVolume: 100, outputVolume: 80, soundEffectsEnabled: true, soundEffectsVolume: 50 })

    render(
      <AudioDevicesTab
        inputDevices={[]}
        outputDevices={[]}
        videoDevices={[]}
        isPlayingTestSound={false}
        onPlayTestSound={vi.fn()}
      />
    )

    const inSlider = screen.getByRole('slider', { name: 'Volume de Entrada (Ganho)' })
    const outSlider = screen.getByRole('slider', { name: 'Volume de Saída dos Participantes' })
    const fxSlider = screen.getByRole('slider', { name: 'Volume dos Efeitos' })

    inSlider.focus()
    await user.keyboard('{ArrowRight}')
    expect(useMediaStore.getState().inputVolume).toBe(101)

    outSlider.focus()
    await user.keyboard('{ArrowLeft}')
    expect(useMediaStore.getState().outputVolume).toBe(79)

    fxSlider.focus()
    await user.keyboard('{ArrowRight}')
    expect(useMediaStore.getState().soundEffectsVolume).toBe(51)
  })

  it('ScreenShareModal uses Radix Slider for audio volume and Radix Switch for Ducking', async () => {
    const user = userEvent.setup()
    useMediaStore.setState({ screenShareAudioVolume: 100, duckingEnabled: true })

    render(<ScreenShareModal isOpen={true} onClose={vi.fn()} />)

    const slider = screen.getByRole('slider', { name: 'Volume do Áudio da Tela' })
    slider.focus()
    await user.keyboard('{ArrowRight}')
    expect(useMediaStore.getState().screenShareAudioVolume).toBe(101)

    const duckSwitch = screen.getByRole('switch', { name: 'Ducking de Voz Inteligente' })
    await user.click(duckSwitch)
    expect(useMediaStore.getState().duckingEnabled).toBe(false)
  })

  it('SpotifyPlaybackFrame uses Radix Slider for seek position and handles busy state', async () => {
    const user = userEvent.setup()
    const onCommand = vi.fn()
    const frame = {
      playing: true,
      buttons: [
        { id: 'previous', label: 'Anterior', disabled: false },
        { id: 'playpause', label: 'Pausar', disabled: false },
        { id: 'next', label: 'Próxima', disabled: false },
      ],
      seek: { value: 25, position: 50, duration: 200 },
    } as any

    const { rerender } = render(<SpotifyPlaybackFrame frame={frame} busy={false} onCommand={onCommand} />)
    const slider = screen.getByRole('slider', { name: 'Posição da música' })
    expect(slider.getAttribute('aria-valuetext')).toBe('0:50 de 3:20')

    slider.focus()
    await user.keyboard('{ArrowRight}')
    expect(onCommand).toHaveBeenCalledWith(expect.objectContaining({ action: 'seek' }))

    rerender(<SpotifyPlaybackFrame frame={frame} busy={true} onCommand={onCommand} />)
    expect(slider.hasAttribute('data-disabled')).toBe(true)
    expect(slider.closest('[aria-disabled="true"]')).toBeTruthy()
  })

  it('ColorWheelPicker uses Radix sliders preserving gradient trackStyle', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    render(<ColorWheelPicker color="#336699" onChange={onChange} />)

    const sat = screen.getByRole('slider', { name: 'Saturação' })
    const light = screen.getByRole('slider', { name: 'Brilho / Luz' })
    expect(sat.parentElement?.parentElement?.firstElementChild?.getAttribute('style')).toContain('linear-gradient')
    expect(light.parentElement?.parentElement?.firstElementChild?.getAttribute('style')).toContain('linear-gradient')

    sat.focus()
    await user.keyboard('{ArrowRight}')
    expect(onChange).toHaveBeenCalled()
  })

  it('FurnitureLightControls, TransparencyControls, and AnimationTimeline expose Radix sliders and switch', async () => {
    const user = userEvent.setup()
    const onLightChange = vi.fn()
    const onToleranceChange = vi.fn()
    const onEnableChange = vi.fn()
    const onRateChange = vi.fn()

    render(
      <>
        <FurnitureLightControls
          light={{ ...DEFAULT_FURNITURE_LIGHT, enabled: true, radius: 120, intensity: 0.5 }}
          onChange={onLightChange}
        />
        <TransparencyControls
          enableBgRemoval={true}
          setEnableBgRemoval={onEnableChange}
          targetColor={{ r: 255, g: 255, b: 255 }}
          setTargetColor={vi.fn()}
          tolerance={20}
          setTolerance={onToleranceChange}
          removeWhiteFringe={false}
          setRemoveWhiteFringe={vi.fn()}
          isEyedropperActive={false}
          setIsEyedropperActive={vi.fn()}
        />
        <AnimationTimeline
          frames={['f1', 'f2']}
          selectedFrameIdx={0}
          setSelectedFrameIdx={vi.fn()}
          onCaptureFrame={vi.fn()}
          onDeleteFrame={vi.fn()}
          isPlayingAnim={false}
          setIsPlayingAnim={vi.fn()}
          frameRateMs={160}
          setFrameRateMs={onRateChange}
          animCanvasRef={{ current: null }}
        />
      </>
    )

    const radiusSlider = screen.getByRole('slider', { name: 'Alcance da luz em pixels' })
    radiusSlider.focus()
    await user.keyboard('{ArrowRight}')
    expect(onLightChange).toHaveBeenCalled()

    const tolSlider = screen.getByRole('slider', { name: 'Tolerância de Cor' })
    tolSlider.focus()
    await user.keyboard('{ArrowRight}')
    expect(onToleranceChange).toHaveBeenCalledWith(21)

    const bgSwitch = screen.getByRole('switch', { name: 'Filtro de Transparência Automática' })
    await user.click(bgSwitch)
    expect(onEnableChange).toHaveBeenCalledWith(false)

    const fpsSlider = screen.getByRole('slider', { name: 'Velocidade da animação' })
    fpsSlider.focus()
    await user.keyboard('{ArrowRight}')
    expect(onRateChange).toHaveBeenCalledWith(180)
  })
})
