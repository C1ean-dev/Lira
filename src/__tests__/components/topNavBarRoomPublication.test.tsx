// @vitest-environment jsdom
import React from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { TopNavBar } from '../../components/TopNavBar'
import { useGameStore } from '../../store/useGameStore'
import { useMapStore } from '../../store/useMapStore'
import { useSavedSpacesStore } from '../../store/useSavedSpacesStore'
import { PeerManager } from '../../p2p/PeerManager'
import { PublicRoomsService } from '../../services/publicRoomsService'
import { PublishedRoomsService } from '../../services/publishedRoomsService'
import { createEmptyWorkspace } from '../../editor/templates'

vi.mock('../../components/ui/Popover', () => ({
  Popover: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  PopoverTrigger: ({ children }: { children: React.ReactNode }) => <>{children}</>,
  PopoverContent: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}))

vi.mock('../../components/ui/Tooltip', () => ({
  TooltipProvider: ({ children }: { children: React.ReactNode }) => <>{children}</>,
  Tooltip: ({ children }: { children: React.ReactNode }) => <>{children}</>,
  TooltipTrigger: ({ children }: { children: React.ReactNode }) => <>{children}</>,
  TooltipContent: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}))

vi.mock('../../components/collaboration/CollaborationButtons', () => ({
  CollaborationButtons: () => null,
}))

vi.mock('../../components/lobby/DirectConnectionPanel', () => ({
  DirectConnectionPanel: () => null,
}))

vi.mock('../../components/ReportIssueModal', () => ({
  ReportIssueModal: () => null,
}))

vi.mock('../../components/common/UpdateDownloadIndicator', () => ({
  UpdateDownloadIndicator: () => null,
}))

vi.mock('../../components/common/UpdateChangelogHover', () => ({
  UpdateChangelogHover: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}))

vi.mock('../../hooks/useRoomPublication', () => ({
  useRoomPublication: (roomId: string | null) =>
    roomId ? [{ name: 'Lira', host: 'p01--lira--tj9yvq5j5cgs.code.run' }] : [],
}))

describe('TopNavBar room privacy vs server publication controls', () => {
  const publishRoomMock = vi.fn()
  const unpublishRoomMock = vi.fn()
  const flushPendingMapSavesMock = vi.fn().mockResolvedValue(undefined)
  const startActiveSessionHeartbeatMock = vi.fn()
  const stopActiveSessionHeartbeatMock = vi.fn()
  const upsertServerPublishedRoomMock = vi.fn()
  const removeServerPublishedRoomMock = vi.fn()

  beforeEach(() => {
    vi.clearAllMocks()
    const starterMap = createEmptyWorkspace()
    starterMap.name = 'Sala Teste'

    useMapStore.setState({ mapData: starterMap })
    useSavedSpacesStore.setState({
      savedSpaces: [
        {
          id: 'space-1',
          roomCode: 'ROOM-1234',
          name: 'Sala Teste',
          description: 'Desc',
          createdAt: 1000,
          updatedAt: 1000,
          mapData: starterMap,
          color: '#4c6ef5',
          zonesCount: starterMap.zones.length,
          furnitureCount: starterMap.furniture.length,
          mapLoaded: true,
        },
      ],
      activeSpaceId: 'space-1',
    })
    useGameStore.setState({
      roomId: 'ROOM-1234',
      isHost: true,
      isRoomPublic: false,
      isServerPublished: false,
      publishedOwnerKeyFp: null,
      roomName: 'Sala Teste',
      roomDescription: 'Desc',
      roomColor: '#4c6ef5',
      maxPlayers: 25,
      remotePlayers: {},
      localPlayer: {
        ...useGameStore.getState().localPlayer,
        id: 'local-host-1',
        name: 'Ana',
      },
    })

    vi.spyOn(PeerManager, 'getInstance').mockReturnValue({
      getCurrentHostPeerId: () => 'lira-ROOM-1234-host-1',
      sendPlayerUpdate: vi.fn(),
    } as any)
    vi.spyOn(PublicRoomsService, 'getInstance').mockReturnValue({
      startHosting: vi.fn(),
      stopHosting: vi.fn(),
      updateHosting: vi.fn(),
      upsertServerPublishedRoom: upsertServerPublishedRoomMock,
      removeServerPublishedRoom: removeServerPublishedRoomMock,
    } as any)
    vi.spyOn(PublishedRoomsService, 'getInstance').mockReturnValue({
      publishRoom: publishRoomMock,
      unpublishRoom: unpublishRoomMock,
      flushPendingMapSaves: flushPendingMapSavesMock,
      startActiveSessionHeartbeat: startActiveSessionHeartbeatMock,
      stopActiveSessionHeartbeat: stopActiveSessionHeartbeatMock,
    } as any)
  })

  afterEach(() => {
    cleanup()
    vi.restoreAllMocks()
  })

  it('allows toggling Sala Pública normally on host PC without publishing to the server', () => {
    render(<TopNavBar onOpenAvatarModal={() => {}} />)

    const privacyBtn = screen.getByRole('button', { name: /Sala Privada/i })
    fireEvent.click(privacyBtn)

    expect(useGameStore.getState().isRoomPublic).toBe(true)
    expect(useGameStore.getState().isServerPublished).toBe(false)
    expect(publishRoomMock).not.toHaveBeenCalled()

    const publicBtn = screen.getByRole('button', { name: /Sala Pública/i })
    fireEvent.click(publicBtn)

    expect(useGameStore.getState().isRoomPublic).toBe(false)
    expect(useGameStore.getState().isServerPublished).toBe(false)
    expect(unpublishRoomMock).not.toHaveBeenCalled()
  })

  it('publishes and unpublishes on the Lira server via the dedicated server button', async () => {
    publishRoomMock.mockResolvedValue({
      id: 'room-ROOM-1234',
      code: 'ROOM-1234',
      name: 'Sala Teste',
      description: 'Desc',
      hostId: 'lira-ROOM-1234-host-1',
      hostName: 'Ana',
      playerCount: 1,
      maxPlayers: 25,
      color: '#4c6ef5',
      createdAt: 1000,
      lastHeartbeat: 1000,
      ownerKeyFp: 'fp-owner-1',
      revision: 1,
      isServerPublished: true,
    })
    unpublishRoomMock.mockResolvedValue(undefined)

    render(<TopNavBar onOpenAvatarModal={() => {}} />)

    fireEvent.click(screen.getByRole('button', { name: /Publicar no servidor/i }))

    await waitFor(() => {
      expect(useGameStore.getState().isServerPublished).toBe(true)
    })
    expect(useGameStore.getState().isRoomPublic).toBe(true)
    expect(publishRoomMock).toHaveBeenCalledTimes(1)
    expect(upsertServerPublishedRoomMock).toHaveBeenCalledTimes(1)
    expect(startActiveSessionHeartbeatMock).toHaveBeenCalledTimes(1)
    expect(useSavedSpacesStore.getState().savedSpaces[0].isPublished).toBe(true)
    expect(screen.getByText('Mapa e alterações salvos no servidor Lira')).toBeTruthy()
    expect((screen.getByRole('button', { name: /Sala Pública/i }) as HTMLButtonElement).disabled).toBe(true)

    fireEvent.click(screen.getByRole('button', { name: /Publicada no servidor/i }))

    await waitFor(() => {
      expect(useGameStore.getState().isServerPublished).toBe(false)
    })
    expect(useGameStore.getState().isRoomPublic).toBe(false)
    expect(flushPendingMapSavesMock).toHaveBeenCalledTimes(1)
    expect(unpublishRoomMock).toHaveBeenCalledWith('ROOM-1234')
    expect(stopActiveSessionHeartbeatMock).toHaveBeenCalledWith(false)
    expect(removeServerPublishedRoomMock).toHaveBeenCalledWith('ROOM-1234')
    expect(useSavedSpacesStore.getState().savedSpaces[0].isPublished).toBe(false)
    expect((screen.getByRole('button', { name: /Sala Privada/i }) as HTMLButtonElement).disabled).toBe(false)
  })

  it('does not flip room privacy or server state when publishing to the server fails', async () => {
    publishRoomMock.mockRejectedValue(new Error('Não foi possível publicar a sala (404).'))

    render(<TopNavBar onOpenAvatarModal={() => {}} />)

    fireEvent.click(screen.getByRole('button', { name: /Publicar no servidor/i }))

    await waitFor(() => {
      expect(screen.getByRole('alert').textContent).toContain('Não foi possível publicar a sala (404).')
    })
    expect(useGameStore.getState().isRoomPublic).toBe(false)
    expect(useGameStore.getState().isServerPublished).toBe(false)
  })
})
