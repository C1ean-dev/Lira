// @vitest-environment jsdom
import React from 'react'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createVillagePackAssets } from '../../assets/villagePackAssets'
import { CallControlsBar } from '../../components/grid/CallControlsBar'
import { MiniCallOverlay } from '../../components/MiniCallOverlay'
import { PeerManager } from '../../p2p/PeerManager'
import { useCustomAssetsStore } from '../../store/useCustomAssetsStore'
import { useGameStore } from '../../store/useGameStore'
import { houseZoneIdForFurniture, useMapStore } from '../../store/useMapStore'
import { useMediaStore } from '../../store/useMediaStore'

vi.mock('../../components/common/RemoteAudio', () => ({ RemoteAudio: () => null }))
vi.mock('../../data/nativeAssets.json', () => ({ default: { categories: [], assets: [] } }))

if (typeof globalThis.ResizeObserver === 'undefined') {
  globalThis.ResizeObserver = class ResizeObserver {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
}
vi.mock('../../components/ScreenShareModal', () => ({ ScreenShareModal: () => null }))
vi.mock('../../components/RoomSettingsModal', () => ({ RoomSettingsModal: () => null }))
vi.mock('../../components/common/PlayerAvatar', () => ({ PlayerAvatar: ({ name }: { name: string }) => <span>avatar {name}</span> }))
vi.mock('../../hooks/useLiveViewBox', () => ({ useLiveViewBox: () => {} }))
vi.mock('../../hooks/useLiveFrameFit', () => ({ useLiveFrameFit: () => undefined }))
vi.mock('../../media/attachVideoElement', () => ({ attachStreamToVideo: () => () => {} }))
vi.mock('../../store/useNetworkQualityStore', () => ({ useUserNetworkQuality: () => ({ rating: 'good', pingMs: 10, lossPct: 0 }) }))
vi.mock('../../utils/soundEffects', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../utils/soundEffects')>()
  return {
    ...actual,
    playSoundEffect: vi.fn(),
  }
})
vi.mock('../../engine/pet/PetManager', () => ({
  PetManager: {
    getInstance: () => ({
      teleportPetToPlayer: vi.fn(),
    }),
  },
}))
vi.mock('../../hooks/usePlayerDetails', () => ({
  useLocalPlayerDetails: () => useGameStore((s) => s.localPlayer),
  useZonePeerDetails: () => {
    const localPlayer = useGameStore((s) => s.localPlayer)
    const remotePlayers = useGameStore((s) => s.remotePlayers)
    const proximityPeerIds = useGameStore((s) => s.proximityPeerIds)
    if (!localPlayer.currentZoneId) {
      return proximityPeerIds.map((id) => remotePlayers[id]).filter(Boolean)
    }
    return Object.values(remotePlayers).filter((p) => p.currentZoneId === localPlayer.currentZoneId)
  },
}))

const originalAssets = useCustomAssetsStore.getState()
const originalMap = useMapStore.getState().mapData
const originalGame = useGameStore.getState()
const originalMedia = useMediaStore.getState()

describe('MiniCallOverlay "Sair da chamada" teleport-to-owned-house button', () => {
  beforeEach(() => {
    const packAssets = createVillagePackAssets('./')
    useCustomAssetsStore.setState({ customAssets: packAssets })
    useMapStore.getState().setActiveHouseId(null)
    useMapStore.getState().resetEmptyWorkspace()

    useGameStore.setState({
      localPlayer: {
        ...originalGame.localPlayer,
        id: 'u-alice',
        gameId: 'u-alice',
        name: 'Alice',
        x: 5,
        y: 5,
        currentZoneId: 'zone-reuniao',
        currentHouseId: null,
      },
      remotePlayers: {
        'u-bob': {
          ...originalGame.localPlayer,
          id: 'u-bob',
          gameId: 'u-bob',
          name: 'Bob',
          x: 6,
          y: 5,
          currentZoneId: 'zone-reuniao',
          currentHouseId: null,
        },
      },
      proximityPeerIds: [],
      friendProfiles: {},
      callStates: {},
    })
    useMediaStore.setState({ isGridCallOpen: false, isScreenSharing: false })

    useMapStore.getState().addOrUpdateZone({
      id: 'zone-reuniao',
      name: 'Sala de Reunião',
      color: '#4c6ef5',
      x: 3,
      y: 3,
      width: 6,
      height: 6,
    })
  })

  afterEach(() => {
    cleanup()
    useMapStore.getState().setActiveHouseId(null)
    useMapStore.getState().setMapData(originalMap)
    useCustomAssetsStore.setState(originalAssets)
    useGameStore.setState(originalGame)
    useMediaStore.setState(originalMedia, true)
    vi.restoreAllMocks()
  })

  it('does not render "Sair da chamada" when the user does not own any house', () => {
    useMapStore.getState().addFurniture({ id: 'house-b', defId: 'lira_house_village_red_v1', x: 18, y: 12 })

    render(<MiniCallOverlay />)
    expect(screen.queryByRole('button', { name: 'Sair da chamada' })).toBeNull()
  })

  it('renders "Sair da chamada" when in a zone call and teleports user to their owned house', () => {
    useMapStore.getState().addFurniture({
      id: 'house-alice',
      defId: 'lira_house_village_red_v1',
      x: 18,
      y: 12,
      houseName: 'Casa da Alice',
    })
    useMapStore.getState().setHouseOwner('house-alice', { ownerId: 'u-alice', ownerName: 'Alice' })

    const endCallsSpy = vi.spyOn(PeerManager.getInstance(), 'endAllZoneMediaCalls').mockImplementation(() => {})
    const sendUpdateSpy = vi.spyOn(PeerManager.getInstance(), 'sendPlayerUpdate').mockImplementation(() => {})

    render(<MiniCallOverlay />)
    const leaveBtn = screen.getByRole('button', { name: 'Sair da chamada' })
    expect(leaveBtn).toBeTruthy()
    expect(leaveBtn.textContent?.trim()).toBe('')

    fireEvent.click(leaveBtn)

    expect(endCallsSpy).toHaveBeenCalledTimes(1)
    expect(useMapStore.getState().activeHouseId).toBe('house-alice')
    expect(useGameStore.getState().localPlayer.currentHouseId).toBe('house-alice')
    expect(useGameStore.getState().localPlayer.currentZoneId).toBe(houseZoneIdForFurniture('house-alice'))
    expect(sendUpdateSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        currentHouseId: 'house-alice',
        currentZoneId: houseZoneIdForFurniture('house-alice'),
      })
    )

    // Once inside their own house, the button disappears
    expect(screen.queryByRole('button', { name: 'Sair da chamada' })).toBeNull()
  })

  it('renders "Sair da chamada" during a proximity call and teleports user to their owned house', () => {
    useMapStore.getState().addFurniture({
      id: 'house-alice',
      defId: 'lira_house_village_red_v1',
      x: 18,
      y: 12,
    })
    useMapStore.getState().setHouseOwner('house-alice', { ownerId: 'u-alice', ownerName: 'Alice' })

    useGameStore.setState((state) => ({
      localPlayer: { ...state.localPlayer, currentZoneId: null, currentHouseId: null },
      remotePlayers: {
        'u-bob': { ...state.remotePlayers['u-bob'], currentZoneId: null, currentHouseId: null },
      },
      proximityPeerIds: ['u-bob'],
    }))

    vi.spyOn(PeerManager.getInstance(), 'endAllZoneMediaCalls').mockImplementation(() => {})
    vi.spyOn(PeerManager.getInstance(), 'sendPlayerUpdate').mockImplementation(() => {})

    render(<MiniCallOverlay />)
    const leaveBtn = screen.getByRole('button', { name: 'Sair da chamada' })
    fireEvent.click(leaveBtn)

    expect(useMapStore.getState().activeHouseId).toBe('house-alice')
    expect(useGameStore.getState().localPlayer.currentHouseId).toBe('house-alice')
  })

  it('renders "Sair da chamada" when visiting another house and teleports user to their own house', () => {
    useMapStore.getState().addFurniture({ id: 'house-alice', defId: 'lira_house_village_red_v1', x: 18, y: 12 })
    useMapStore.getState().addFurniture({ id: 'house-bob', defId: 'lira_house_village_red_v1', x: 26, y: 12 })
    useMapStore.getState().setHouseOwner('house-alice', { ownerId: 'u-alice', ownerName: 'Alice' })

    useMapStore.getState().setActiveHouseId('house-bob')
    useGameStore.setState((state) => ({
      localPlayer: {
        ...state.localPlayer,
        currentHouseId: 'house-bob',
        currentZoneId: houseZoneIdForFurniture('house-bob'),
      },
      remotePlayers: {
        'u-bob': {
          ...state.remotePlayers['u-bob'],
          currentHouseId: 'house-bob',
          currentZoneId: houseZoneIdForFurniture('house-bob'),
        },
      },
    }))

    vi.spyOn(PeerManager.getInstance(), 'endAllZoneMediaCalls').mockImplementation(() => {})
    vi.spyOn(PeerManager.getInstance(), 'sendPlayerUpdate').mockImplementation(() => {})

    render(<MiniCallOverlay />)
    const leaveBtn = screen.getByRole('button', { name: 'Sair da chamada' })
    fireEvent.click(leaveBtn)

    expect(useMapStore.getState().activeHouseId).toBe('house-alice')
    expect(useGameStore.getState().localPlayer.currentHouseId).toBe('house-alice')
  })

  it('renders icon-only "Sair da chamada" in CallControlsBar (full-screen grid) and teleports user to their house', () => {
    useMapStore.getState().addFurniture({ id: 'house-alice', defId: 'lira_house_village_red_v1', x: 18, y: 12 })
    useMapStore.getState().setHouseOwner('house-alice', { ownerId: 'u-alice', ownerName: 'Alice' })

    const endCallsSpy = vi.spyOn(PeerManager.getInstance(), 'endAllZoneMediaCalls').mockImplementation(() => {})
    const sendUpdateSpy = vi.spyOn(PeerManager.getInstance(), 'sendPlayerUpdate').mockImplementation(() => {})
    useMediaStore.setState({ isGridCallOpen: true })

    render(<CallControlsBar onToggleScreenShare={() => {}} onLeaveCall={() => {}} />)

    const leaveBtn = screen.getByRole('button', { name: 'Sair da chamada' })
    expect(leaveBtn.textContent?.trim()).toBe('')
    fireEvent.click(leaveBtn)

    expect(endCallsSpy).toHaveBeenCalledTimes(1)
    expect(useMediaStore.getState().isGridCallOpen).toBe(false)
    expect(useMapStore.getState().activeHouseId).toBe('house-alice')
    expect(useGameStore.getState().localPlayer.currentHouseId).toBe('house-alice')
    expect(sendUpdateSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        currentHouseId: 'house-alice',
        currentZoneId: houseZoneIdForFurniture('house-alice'),
      })
    )
    expect(screen.queryByRole('button', { name: 'Sair da chamada' })).toBeNull()
  })
})
