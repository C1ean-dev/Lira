// @vitest-environment jsdom
import React, { useState } from 'react'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

const mocks = vi.hoisted(() => ({
  updateNoiseSuppression: vi.fn(),
  updateCaptureProcessing: vi.fn(async () => {}),
  reprocessStream: vi.fn(async () => {}),
  setTestMic: vi.fn(async () => {}),
  playAudioTestBeep: vi.fn(async () => {}),
  stopAudioTestBeep: vi.fn(),
}))

vi.mock('../../data/nativeAssets.json', () => ({ default: { categories: [], assets: [] } }))
vi.mock('../../p2p/PeerManager', () => ({
  PeerManager: {
    getInstance: () => ({
      broadcast: vi.fn(),
      sendPlayerUpdate: vi.fn(),
      sendChatMessage: vi.fn(),
      sendMapEdit: vi.fn(),
    }),
  },
}))
vi.mock('../../media/MediaManager', () => ({
  MediaManager: {
    getInstance: () => ({
      updateNoiseSuppression: mocks.updateNoiseSuppression,
      updateCaptureProcessing: mocks.updateCaptureProcessing,
      reprocessStream: mocks.reprocessStream,
      setTestMic: mocks.setTestMic,
      playAudioTestBeep: mocks.playAudioTestBeep,
      stopAudioTestBeep: mocks.stopAudioTestBeep,
      updateInputVolume: vi.fn(),
      updateSensitivity: vi.fn(),
      startScreenShare: vi.fn(async () => null),
      cancelPendingScreenShare: vi.fn(),
      startMedia: vi.fn(async () => {}),
    }),
  },
}))
vi.mock('../../services/friendsPresenceService', () => ({
  FriendsPresenceService: {
    getInstance: () => ({
      subscribe: vi.fn(() => () => {}),
      getFriendStatus: vi.fn(() => ({ isOnline: true, status: 'available' })),
      getAllPresences: () => [],
      sendDirectMessage: vi.fn(),
      sendReadReceipt: vi.fn(),
      broadcastPresence: vi.fn(),
    }),
  },
}))
vi.mock('../../services/publicRoomsService', () => ({
  PublicRoomsService: {
    getInstance: () => ({
      subscribe: vi.fn(() => () => {}),
      getRooms: vi.fn(() => []),
      refresh: vi.fn(),
      getBrokerStatus: vi.fn(() => 'disconnected'),
      getBrokerServerHost: vi.fn(() => null),
      getBrokerServers: vi.fn(() => []),
      subscribeBrokerStatus: vi.fn(() => () => {}),
      testConnection: vi.fn(async () => false),
    }),
  },
}))

import { SystemSettingsTab } from '../../components/settings/SystemSettingsTab'
import { AdvancedAudioTab } from '../../components/settings/AdvancedAudioTab'
import { AudioDevicesTab } from '../../components/settings/AudioDevicesTab'
import { AvatarEffectsPanel } from '../../components/avatar-customizer/AvatarEffectsPanel'
import { AvatarEffectCreatorModal } from '../../components/avatar-customizer/AvatarEffectCreatorModal'
import { RoomSettingsModal } from '../../components/RoomSettingsModal'
import { ScreenShareModal } from '../../components/ScreenShareModal'
import { UserProfileModal } from '../../components/profile/UserProfileModal'
import { LobbyModal } from '../../components/LobbyModal'
import { AssetPalette } from '../../editor/AssetPalette'
import { CustomElementModal } from '../../editor/CustomElementModal'
import { DEFAULT_AVATAR } from '../../engine/Constants'
import { useMediaStore } from '../../store/useMediaStore'
import { useGameStore } from '../../store/useGameStore'
import { useProfileModalStore } from '../../store/useProfileModalStore'
import { useMapStore } from '../../store/useMapStore'
import { useCustomAssetsStore } from '../../store/useCustomAssetsStore'
import type { PrivateZone } from '../../types/map'

const initialMedia = useMediaStore.getState()
const initialGame = useGameStore.getState()
const initialProfileModal = useProfileModalStore.getState()
const initialMap = useMapStore.getState()
const initialCustomAssets = useCustomAssetsStore.getState()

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
    setLineDash: vi.fn(),
    createLinearGradient: vi.fn(() => gradient),
    createRadialGradient: vi.fn(() => gradient),
    measureText: vi.fn(() => ({ width: 20 })),
    fillText: vi.fn(),
  } as unknown as CanvasRenderingContext2D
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
})

describe('Switches com Radix Switch', () => {
  beforeEach(() => {
    mocks.updateNoiseSuppression.mockClear()
    mocks.updateCaptureProcessing.mockClear()
    useMediaStore.setState(initialMedia)
    useGameStore.setState(initialGame)
    useProfileModalStore.setState(initialProfileModal)
    useMapStore.setState(initialMap)
    useCustomAssetsStore.setState(initialCustomAssets)
  })

  afterEach(() => {
    cleanup()
    useMediaStore.setState(initialMedia)
    useGameStore.setState(initialGame)
    useProfileModalStore.setState(initialProfileModal)
    useMapStore.setState(initialMap)
    useCustomAssetsStore.setState(initialCustomAssets)
  })

  it('SystemSettingsTab exposes all 5 Radix switches and toggles via click and Space', async () => {
    const user = userEvent.setup()
    render(<SystemSettingsTab />)

    const labels = [
      'Inicialização Automática',
      'Atualizar automaticamente ao ligar o PC',
      'Manter rodando nos ícones ocultos ao fechar (X)',
      'Minimizar para a bandeja ao clicar em minimizar',
      'Aceleração por Hardware GPU (Live & Vídeo)',
    ]

    for (const label of labels) {
      expect(screen.getByRole('switch', { name: label })).toBeTruthy()
    }

    const gpuSwitch = screen.getByRole('switch', { name: 'Aceleração por Hardware GPU (Live & Vídeo)' })
    const initialGpu = useMediaStore.getState().isHardwareAccelerationEnabled
    expect(gpuSwitch.getAttribute('aria-checked')).toBe(String(initialGpu))

    gpuSwitch.focus()
    await user.keyboard(' ')
    expect(useMediaStore.getState().isHardwareAccelerationEnabled).toBe(!initialGpu)
    expect(gpuSwitch.getAttribute('aria-checked')).toBe(String(!initialGpu))

    await user.click(gpuSwitch)
    expect(useMediaStore.getState().isHardwareAccelerationEnabled).toBe(initialGpu)
  })

  it('AdvancedAudioTab exposes 3 DSP Radix switches and updates store + MediaManager on click and Space', async () => {
    const user = userEvent.setup()
    useMediaStore.setState({
      isNoiseSuppressionEnabled: true,
      echoCancellation: true,
      autoGainControl: true,
    })

    render(<AdvancedAudioTab />)

    const nsSwitch = screen.getByRole('switch', { name: 'Supressor de Ruído DSP' })
    const aecSwitch = screen.getByRole('switch', { name: 'Cancelamento de Eco Acústico (AEC)' })
    const agcSwitch = screen.getByRole('switch', { name: 'Controle Automático de Ganho (AGC)' })

    nsSwitch.focus()
    await user.keyboard(' ')
    expect(useMediaStore.getState().isNoiseSuppressionEnabled).toBe(false)
    expect(mocks.updateNoiseSuppression).toHaveBeenCalledWith(false)

    await user.click(aecSwitch)
    expect(useMediaStore.getState().echoCancellation).toBe(false)
    expect(mocks.updateCaptureProcessing).toHaveBeenCalled()

    agcSwitch.focus()
    await user.keyboard(' ')
    expect(useMediaStore.getState().autoGainControl).toBe(false)
  })

  it('AudioDevicesTab exposes Radix Switch for Efeitos Sonoros', async () => {
    const user = userEvent.setup()
    useMediaStore.setState({ soundEffectsEnabled: true })

    render(
      <AudioDevicesTab
        inputDevices={[]}
        outputDevices={[]}
        videoDevices={[]}
        isPlayingTestSound={false}
        onPlayTestSound={vi.fn()}
      />
    )

    const switchEl = screen.getByRole('switch', { name: 'Efeitos Sonoros' })
    expect(switchEl.getAttribute('aria-checked')).toBe('true')
    expect(screen.getByText('Volume dos Efeitos')).toBeTruthy()

    switchEl.focus()
    await user.keyboard(' ')
    expect(useMediaStore.getState().soundEffectsEnabled).toBe(false)
    expect(screen.queryByText('Volume dos Efeitos')).toBeNull()
  })

  it('AvatarEffectsPanel and AvatarEffectCreatorModal use Radix Switch for Círculo no chão', async () => {
    const user = userEvent.setup()

    const ControlledPanel = () => {
      const [avatar, setAvatar] = useState({
        ...DEFAULT_AVATAR,
        aura: { style: 'sparkles' as const, color: '#a855f7', groundCircle: false },
      })
      return <AvatarEffectsPanel kind="aura" avatar={avatar} onChangeAvatar={setAvatar} />
    }

    render(<ControlledPanel />)
    const panelSwitch = screen.getByRole('switch', { name: 'Círculo no chão' })
    expect(panelSwitch.getAttribute('aria-checked')).toBe('false')
    await user.click(panelSwitch)
    expect(panelSwitch.getAttribute('aria-checked')).toBe('true')

    cleanup()
    render(<AvatarEffectCreatorModal isOpen={true} kind="aura" onClose={vi.fn()} onSave={vi.fn()} />)
    const modalSwitch = screen.getByRole('switch', { name: 'Círculo no chão' })
    expect(modalSwitch.getAttribute('aria-checked')).toBe('false')
    modalSwitch.focus()
    await user.keyboard(' ')
    expect(modalSwitch.getAttribute('aria-checked')).toBe('true')
  })
})

describe('Tabs com Radix Tabs', () => {
  const originalElectronApi = (window as any).electronAPI

  beforeEach(() => {
    useMediaStore.setState(initialMedia)
    useGameStore.setState(initialGame)
    useProfileModalStore.setState(initialProfileModal)
    useMapStore.setState(initialMap)
    useCustomAssetsStore.setState(initialCustomAssets)
  })

  afterEach(() => {
    cleanup()
    ;(window as any).electronAPI = originalElectronApi
    useMediaStore.setState(initialMedia)
    useGameStore.setState(initialGame)
    useProfileModalStore.setState(initialProfileModal)
    useMapStore.setState(initialMap)
    useCustomAssetsStore.setState(initialCustomAssets)
  })

  it('RoomSettingsModal supports Radix Tabs and keyboard ArrowRight navigation', async () => {
    const user = userEvent.setup()
    const zone: PrivateZone = {
      id: 'z-1',
      name: 'Sala Alpha',
      x: 0,
      y: 0,
      width: 4,
      height: 4,
      color: '#6366f1',
      admins: [],
      allowedUsers: [],
    }

    render(<RoomSettingsModal zone={zone} isOpen={true} onClose={vi.fn()} />)

    const generalTab = screen.getByRole('tab', { name: /Geral & Identificação/i })
    const permTab = screen.getByRole('tab', { name: /Permissões & Membros/i })
    expect(generalTab.getAttribute('aria-selected')).toBe('true')

    generalTab.focus()
    await user.keyboard('{ArrowRight}')
    expect(permTab.getAttribute('aria-selected')).toBe('true')
    expect(screen.getByText('Política de Acesso da Sala')).toBeTruthy()
  })

  it('ScreenShareModal switches between screen and window tabs with ArrowRight', async () => {
    const user = userEvent.setup()
    ;(window as any).electronAPI = {
      getSources: vi.fn(async () => [
        { id: 'screen:0:0', name: 'Tela 1', thumbnail: '' },
        { id: 'window:1:0', name: 'Chrome', thumbnail: '' },
      ]),
      getProcessAudioCaptureInfo: vi.fn(async () => ({ supported: true })),
    }

    render(<ScreenShareModal isOpen={true} onClose={vi.fn()} />)

    const screenTab = await screen.findByRole('tab', { name: /Telas Inteiras/i })
    const windowTab = screen.getByRole('tab', { name: /Janelas de Aplicativos/i })

    screenTab.focus()
    await user.keyboard('{ArrowRight}')
    expect(windowTab.getAttribute('aria-selected')).toBe('true')
    expect(screen.getByText(/Para remover a borda o aplicativo precisa estar em tela cheia/i)).toBeTruthy()
  })

  it('UserProfileModal switches between Mural and Atividade with Radix Tabs', async () => {
    const user = userEvent.setup()
    useProfileModalStore.getState().openLocalProfile('view')

    render(<UserProfileModal />)

    const muralTab = screen.getByRole('tab', { name: /^Mural$/i })
    const activityTab = screen.getByRole('tab', { name: /^Atividade$/i })
    expect(muralTab.getAttribute('aria-selected')).toBe('true')

    muralTab.focus()
    await user.keyboard('{ArrowRight}')
    expect(activityTab.getAttribute('aria-selected')).toBe('true')
    expect(screen.getByText('Presença Atual')).toBeTruthy()
  })

  it('opens on friends and supports keyboard navigation down the room rail', async () => {
    const user = userEvent.setup()
    render(<LobbyModal onJoined={vi.fn()} onOpenAvatarCustomizer={vi.fn()} />)

    expect(screen.getByRole('tablist')).toBeTruthy()
    const connectTab = screen.getByRole('tab', { name: /Adicionar sala/i })
    const roomsTab = screen.getByRole('tab', { name: /Salas Disponíveis \(Hub\)/i })
    const friendsTab = screen.getByRole('tab', { name: /^Amigos/i })
    const savedTab = screen.getByRole('tab', { name: /^Salas Salvas/i })

    expect(friendsTab.getAttribute('aria-selected')).toBe('true')
    friendsTab.focus()
    await user.keyboard('{ArrowDown}')
    expect(roomsTab.getAttribute('aria-selected')).toBe('true')

    await user.click(savedTab)
    expect(savedTab.getAttribute('aria-selected')).toBe('true')
    await user.click(connectTab)
    expect(screen.getByLabelText('Código da sala')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Criar espaço' })).toBeTruthy()
    await user.click(friendsTab)
    expect(screen.getByRole('button', { name: /Adicionar amigo/i })).toBeTruthy()
  })

  it('AssetPalette switches tool tabs via Radix Tabs and updates activeTool', async () => {
    const user = userEvent.setup()
    useMapStore.setState({ isEditorOpen: true, activeTool: 'place_furniture' })

    render(<AssetPalette />)

    const furnitureTab = screen.getByRole('tab', { name: /Mobília/i })
    const floorsTab = screen.getByRole('tab', { name: /Pisos/i })
    expect(furnitureTab.getAttribute('aria-selected')).toBe('true')

    furnitureTab.focus()
    await user.keyboard('{ArrowRight}')
    expect(floorsTab.getAttribute('aria-selected')).toBe('true')
    expect(useMapStore.getState().activeTool).toBe('paint_floor')
    await user.click(furnitureTab)

    useMapStore.getState().setActiveTool('select')
    await user.click(furnitureTab)
    expect(useMapStore.getState().activeTool).toBe('place_furniture')

    useMapStore.getState().setActiveTool('select')
    await user.keyboard('{Enter}')
    expect(useMapStore.getState().activeTool).toBe('place_furniture')
  })

  it('AssetPalette waits for text composition to finish before saving a category with Enter', async () => {
    const user = userEvent.setup()
    const addCategory = vi.fn(async () => {})
    useMapStore.setState({ isEditorOpen: true, activeTool: 'place_furniture' })
    useCustomAssetsStore.setState({ addCategory })

    render(<AssetPalette />)
    await user.click(screen.getByTitle('Criar nova categoria personalizada'))
    const input = screen.getByPlaceholderText('Nome...')
    fireEvent.change(input, { target: { value: '家具' } })

    fireEvent.keyDown(input, { key: 'Enter', isComposing: true })
    fireEvent.keyDown(input, { key: 'Enter', keyCode: 229 })
    expect(addCategory).not.toHaveBeenCalled()

    await user.keyboard('{Enter}')
    expect(addCategory).toHaveBeenCalledExactlyOnceWith('家具')
  })

  it('CustomElementModal navigates studio modes with ArrowRight and ArrowLeft via Radix Tabs', async () => {
    const user = userEvent.setup()
    useCustomAssetsStore.getState().openCreateModal('draw', 'Geral', 'furniture')

    render(<CustomElementModal />)

    const drawTab = screen.getByRole('tab', { name: /Desenhar/i })
    const cropTab = screen.getByRole('tab', { name: /Importar e recortar/i })
    const composeTab = screen.getByRole('tab', { name: /Montagem e colisão/i })

    expect(drawTab.getAttribute('aria-selected')).toBe('true')
    drawTab.focus()
    await user.keyboard('{ArrowRight}')
    expect(cropTab.getAttribute('aria-selected')).toBe('true')
    await user.keyboard('{ArrowRight}')
    expect(composeTab.getAttribute('aria-selected')).toBe('true')
    await user.keyboard('{ArrowLeft}')
    expect(cropTab.getAttribute('aria-selected')).toBe('true')
  })
})
