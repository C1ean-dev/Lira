// @vitest-environment jsdom
import React from 'react'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { MiniCallOverlay } from '../../components/MiniCallOverlay'
import { MediaManager } from '../../media/MediaManager'
import { useGameStore } from '../../store/useGameStore'
import { useMapStore } from '../../store/useMapStore'
import { useMediaStore } from '../../store/useMediaStore'

vi.mock('../../components/common/RemoteAudio', () => ({ RemoteAudio: () => null }))
vi.mock('../../data/nativeAssets.json', () => ({ default: { categories: [], assets: [] } }))
vi.mock('../../components/ScreenShareModal', () => ({ ScreenShareModal: () => null }))
vi.mock('../../components/RoomSettingsModal', () => ({ RoomSettingsModal: () => null }))
vi.mock('../../components/common/PlayerAvatar', () => ({ PlayerAvatar: ({ name }: { name: string }) => <span>{name}</span> }))
vi.mock('../../hooks/useLiveViewBox', () => ({ useLiveViewBox: () => {} }))
vi.mock('../../hooks/useLiveFrameFit', () => ({ useLiveFrameFit: () => undefined }))
vi.mock('../../media/attachVideoElement', () => ({ attachStreamToVideo: () => () => {} }))
vi.mock('../../store/useNetworkQualityStore', () => ({ useUserNetworkQuality: () => ({ rating: 'good', pingMs: 10, lossPct: 0 }) }))
vi.mock('../../hooks/usePlayerDetails', () => ({
  useLocalPlayerDetails: () => useGameStore((s) => s.localPlayer),
  useZonePeerDetails: () => [],
}))

if (typeof globalThis.ResizeObserver === 'undefined') {
  globalThis.ResizeObserver = class ResizeObserver {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
}

const originalGame = useGameStore.getState()
const originalMedia = useMediaStore.getState()
const originalMap = useMapStore.getState().mapData

beforeEach(() => {
  useMapStore.getState().resetEmptyWorkspace()
  useMapStore.getState().addOrUpdateZone({
    id: 'zone-reuniao',
    name: 'Sala de Reunião',
    color: '#3b82f6',
    bounds: { x: 2, y: 2, width: 6, height: 6 },
    isPrivate: false,
  })
  useGameStore.setState({
    localPlayer: {
      ...originalGame.localPlayer,
      id: 'u-alice',
      gameId: 'u-alice',
      name: 'Alice',
      currentZoneId: 'zone-reuniao',
      currentHouseId: null,
    },
    remotePlayers: {},
    proximityPeerIds: [],
  })
  useMediaStore.setState({
    ...originalMedia,
    isGridCallOpen: false,
    isScreenSharing: false,
    localStream: { getVideoTracks: () => [], getAudioTracks: () => [] } as unknown as MediaStream,
  })
})

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  useMediaStore.setState(originalMedia)
  useGameStore.setState(originalGame)
  useMapStore.getState().setMapData(originalMap)
})

describe('MiniCallOverlay voice options menus', () => {
  it('opens input and output audio dropdowns beside mic and headphones and applies changes', async () => {
    const user = userEvent.setup()
    const enumerateDevices = vi.fn().mockResolvedValue([
      { kind: 'audioinput', deviceId: 'mic1', label: 'Microfone USB' },
      { kind: 'audiooutput', deviceId: 'out1', label: 'Headset Pro' },
    ])
    vi.stubGlobal('navigator', { mediaDevices: { enumerateDevices } })

    const manager = MediaManager.getInstance()
    const changeInput = vi.spyOn(manager, 'changeAudioInput').mockResolvedValue(true)
    const changeOutput = vi.spyOn(manager, 'changeAudioOutput').mockResolvedValue(true)
    const updateInputVolume = vi.spyOn(manager, 'updateInputVolume').mockImplementation(() => {})
    const setTestMic = vi.spyOn(manager, 'setTestMic').mockImplementation(async (enabled) => {
      useMediaStore.getState().setIsTestingMic(enabled)
    })

    render(<MiniCallOverlay />)

    const micButton = screen.getByTitle(/Mutar Microfone|Desmutar Microfone/)
    const inputMenuButton = screen.getByRole('button', { name: 'Opções de entrada' })
    const deafenButton = screen.getByTitle(/Mutar o som para mim|Reativar som da chamada/)
    const outputMenuButton = screen.getByRole('button', { name: 'Opções de saída' })

    expect(micButton.compareDocumentPosition(inputMenuButton) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(deafenButton.compareDocumentPosition(outputMenuButton) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()

    await user.click(inputMenuButton)
    await screen.findByRole('option', { name: 'Microfone USB' })
    await user.selectOptions(screen.getByLabelText('Dispositivo de entrada'), 'mic1')
    await waitFor(() => expect(changeInput).toHaveBeenCalledWith('mic1'))

    expect(screen.queryByLabelText('Perfil de entrada')).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Testar microfone' }))
    expect(setTestMic).toHaveBeenCalledWith(true)
    expect(screen.getByRole('button', { name: 'Parar teste' })).toBeTruthy()
    expect(screen.getByText(/Microfone silenciado na chamada durante o teste/i)).toBeTruthy()

    fireEvent.change(screen.getByLabelText('Volume de entrada'), { target: { value: '135' } })
    expect(useMediaStore.getState().inputVolume).toBe(135)
    expect(updateInputVolume).toHaveBeenCalledWith(135)

    await user.keyboard('{Escape}')
    expect(setTestMic).toHaveBeenCalledWith(false)
    expect(useMediaStore.getState().isTestingMic).toBe(false)

    await user.click(outputMenuButton)
    await screen.findByRole('option', { name: 'Headset Pro' })
    await user.selectOptions(screen.getByLabelText('Dispositivo de saída'), 'out1')
    await waitFor(() => expect(changeOutput).toHaveBeenCalledWith('out1'))

    fireEvent.change(screen.getByLabelText('Volume de saída'), { target: { value: '55' } })
    expect(useMediaStore.getState().outputVolume).toBe(55)

    await user.click(screen.getByRole('button', { name: 'Configurações de voz' }))
    expect(useMediaStore.getState().isSettingsModalOpen).toBe(true)
    expect(useMediaStore.getState().focusAudioDevices).toBe(true)
  })
})
