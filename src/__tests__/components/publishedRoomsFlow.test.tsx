import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { LobbyModal } from '../../components/LobbyModal'
import { useGameStore } from '../../store/useGameStore'
import { useMapStore, autoSaveCurrentSpace } from '../../store/useMapStore'
import { useSavedSpacesStore } from '../../store/useSavedSpacesStore'
import { PeerManager } from '../../p2p/PeerManager'
import { MediaManager } from '../../media/MediaManager'
import { PublicRoomsService } from '../../services/publicRoomsService'
import { PublishedRoomsService } from '../../services/publishedRoomsService'
import { createEmptyWorkspace } from '../../editor/templates'

const captured = vi.hoisted(() => ({
  directProps: null as any,
  savedProps: null as any,
  publicProps: null as any,
}))

vi.mock('../../components/ui', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../components/ui')>()
  return {
    ...actual,
    Tabs: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
    TabsList: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
    TabsTrigger: ({ children }: { children: React.ReactNode }) => <button type="button">{children}</button>,
    TabsContent: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  }
})
vi.mock('../../components/lobby/DirectConnectTab', () => ({
  DirectConnectTab: (props: any) => { captured.directProps = props; return null },
}))
vi.mock('../../components/lobby/SavedSpacesTab', () => ({
  SavedSpacesTab: (props: any) => { captured.savedProps = props; return null },
}))
vi.mock('../../components/lobby/PublicRoomsTab', () => ({
  PublicRoomsTab: (props: any) => { captured.publicProps = props; return null },
}))
vi.mock('../../components/lobby/FriendsTab', () => ({
  FriendsTab: () => null,
}))
vi.mock('../../components/collaboration/MeetingHistoryAccess', () => ({
  MeetingHistoryAccess: () => null,
}))
vi.mock('../../components/common/UpdateChangelogHover', () => ({
  UpdateChangelogHover: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}))

describe('Server-published rooms and private-by-default flow', () => {
  const createRoomMock = vi.fn().mockResolvedValue('ok')
  const joinRoomMock = vi.fn().mockResolvedValue(undefined)
  const startMediaMock = vi.fn().mockResolvedValue(undefined)
  const publishRoomMock = vi.fn()
  const unpublishRoomMock = vi.fn()
  const enterPublishedRoomMock = vi.fn()
  const scheduleMapSaveMock = vi.fn()
  const startActiveSessionHeartbeatMock = vi.fn()
  const releasePublishedSessionMock = vi.fn().mockResolvedValue(undefined)
  const syncServerPublishedRoomsMock = vi.fn().mockResolvedValue([])

  beforeEach(() => {
    vi.clearAllMocks()
    captured.directProps = null
    captured.savedProps = null
    captured.publicProps = null

    useGameStore.setState({
      roomId: null,
      isHost: false,
      isRoomPublic: false,
      isServerPublished: false,
      publishedOwnerKeyFp: null,
      localPlayer: {
        ...useGameStore.getState().localPlayer,
        id: 'local-1',
        name: 'Lucas',
      },
    })

    const starterMap = createEmptyWorkspace()
    starterMap.name = 'Espaço Privado'
    useSavedSpacesStore.setState({
      savedSpaces: [
        {
          id: 'space-private-1',
          roomCode: 'ROOM-11111111-1111-4111-8111-111111111111',
          name: 'Espaço Privado',
          description: 'Local',
          createdAt: 1000,
          updatedAt: 1000,
          mapData: starterMap,
          color: '#4c6ef5',
          zonesCount: starterMap.zones.length,
          furnitureCount: starterMap.furniture.length,
          mapLoaded: true,
        },
      ],
      activeSpaceId: 'space-private-1',
    })

    vi.spyOn(PeerManager, 'getInstance').mockReturnValue({
      createRoom: createRoomMock,
      joinRoom: joinRoomMock,
      joinAllInvite: vi.fn(),
    } as any)
    vi.spyOn(MediaManager, 'getInstance').mockReturnValue({
      startMedia: startMediaMock,
    } as any)
    vi.spyOn(PublicRoomsService, 'getInstance').mockReturnValue({
      getRooms: () => [],
      subscribe: () => () => {},
      refresh: vi.fn(),
      syncServerPublishedRooms: syncServerPublishedRoomsMock,
      startHosting: vi.fn(),
      stopHosting: vi.fn(),
    } as any)
    vi.spyOn(PublishedRoomsService, 'getInstance').mockReturnValue({
      publishRoom: publishRoomMock,
      unpublishRoom: unpublishRoomMock,
      enterPublishedRoom: enterPublishedRoomMock,
      scheduleMapSave: scheduleMapSaveMock,
      startActiveSessionHeartbeat: startActiveSessionHeartbeatMock,
      releasePublishedSession: releasePublishedSessionMock,
    } as any)
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('creates new spaces and enters private saved spaces with isPublic: false by default', async () => {
    const onJoined = vi.fn()
    renderToStaticMarkup(<LobbyModal onJoined={onJoined} onOpenAvatarCustomizer={vi.fn()} />)

    await captured.directProps.onCreate()
    expect(createRoomMock).toHaveBeenCalledTimes(1)
    expect(createRoomMock.mock.calls[0][2]?.isPublic).toBe(false)

    createRoomMock.mockClear()
    await captured.savedProps.handleEnterSavedSpace('space-private-1')
    expect(createRoomMock).toHaveBeenCalledTimes(1)
    expect(createRoomMock.mock.calls[0][2]?.isPublic).toBe(false)
  })

  it('publishes a saved space to lira-signaling and duplicates published spaces as private', async () => {
    publishRoomMock.mockResolvedValue({
      id: 'room-ROOM-11111111-1111-4111-8111-111111111111',
      code: 'ROOM-11111111-1111-4111-8111-111111111111',
      name: 'Espaço Privado',
      color: '#4c6ef5',
      maxPlayers: 25,
      ownerKeyFp: 'owner-fp-1',
      hostId: '',
      hostName: 'Lucas',
      hostKeyFp: 'owner-fp-1',
      playerCount: 0,
      createdAt: 1000,
      lastHeartbeat: 1000,
      revision: 1,
      isServerPublished: true,
    })

    renderToStaticMarkup(<LobbyModal onJoined={vi.fn()} onOpenAvatarCustomizer={vi.fn()} />)
    expect(typeof captured.savedProps.onPublishSpace).toBe('function')

    await captured.savedProps.onPublishSpace('space-private-1')
    expect(publishRoomMock).toHaveBeenCalledTimes(1)
    const updated = useSavedSpacesStore.getState().getSpaceById('space-private-1')
    expect(updated?.isPublished).toBe(true)
    expect(updated?.publishedOwnerKeyFp).toBe('owner-fp-1')

    // Entering a linked published space from SavedSpacesTab uses the shared server session
    // so everyone enters the same room.
    enterPublishedRoomMock.mockResolvedValue({
      role: 'guest',
      hostId: 'lira-ROOM-11111111-1111-4111-8111-111111111111-host-bob',
      hostKeyFp: 'bob-fp',
      hostName: 'Bob',
      room: {
        id: 'room-ROOM-11111111-1111-4111-8111-111111111111',
        code: 'ROOM-11111111-1111-4111-8111-111111111111',
        name: 'Espaço Privado',
        color: '#4c6ef5',
        maxPlayers: 25,
        ownerKeyFp: 'owner-fp-1',
        hostId: 'lira-ROOM-11111111-1111-4111-8111-111111111111-host-bob',
        hostName: 'Bob',
        hostKeyFp: 'bob-fp',
        playerCount: 1,
        createdAt: 1000,
        lastHeartbeat: 1000,
        isServerPublished: true,
      },
    })
    await captured.savedProps.handleEnterSavedSpace('space-private-1')
    expect(enterPublishedRoomMock).toHaveBeenCalledTimes(1)
    expect(joinRoomMock).toHaveBeenCalledTimes(1)

    const copy = useSavedSpacesStore.getState().duplicateSavedSpace('space-private-1')
    expect(copy?.isPublished).toBe(false)
    expect(copy?.publishedOwnerKeyFp).toBeUndefined()
  })

  it('first entrant into a 0-online published room loads server map and hosts with the claimed hostId', async () => {
    const serverMap = createEmptyWorkspace()
    serverMap.id = 'server-map-v5'
    serverMap.name = 'Vila Compartilhada'
    serverMap.furniture = [{ id: 'desk-99', defId: 'desk', x: 8, y: 9 } as any]

    enterPublishedRoomMock.mockResolvedValue({
      role: 'host',
      hostId: 'lira-VILA-PUB-host-abc',
      hostKeyFp: 'my-fp',
      room: {
        id: 'room-VILA-PUB',
        code: 'VILA-PUB',
        name: 'Vila Compartilhada',
        description: 'Persistente',
        color: '#20c997',
        maxPlayers: 25,
        ownerKeyFp: 'owner-fp',
        hostId: 'lira-VILA-PUB-host-abc',
        hostName: 'Lucas',
        hostKeyFp: 'my-fp',
        playerCount: 1,
        createdAt: 1000,
        lastHeartbeat: 1000,
        revision: 5,
        isServerPublished: true,
      },
      mapData: serverMap,
    })

    const onJoined = vi.fn()
    renderToStaticMarkup(<LobbyModal onJoined={onJoined} onOpenAvatarCustomizer={vi.fn()} />)

    await captured.publicProps.handleJoinPublicRoom({
      id: 'room-VILA-PUB',
      code: 'VILA-PUB',
      name: 'Vila Compartilhada',
      color: '#20c997',
      maxPlayers: 25,
      ownerKeyFp: 'owner-fp',
      hostId: '',
      hostName: 'Ana',
      hostKeyFp: 'owner-fp',
      playerCount: 0,
      createdAt: 1000,
      lastHeartbeat: 1000,
      isServerPublished: true,
    })

    expect(enterPublishedRoomMock).toHaveBeenCalledTimes(1)
    expect(useMapStore.getState().mapData.id).toBe('server-map-v5')
    expect(useMapStore.getState().mapData.furniture).toHaveLength(1)
    expect(createRoomMock).toHaveBeenCalledTimes(1)
    expect(createRoomMock.mock.calls[0][0]).toBe('VILA-PUB')
    expect(createRoomMock.mock.calls[0][2]).toMatchObject({
      isPublic: true,
      isServerPublished: true,
      publishedOwnerKeyFp: 'owner-fp',
    })
    expect(onJoined).toHaveBeenCalledTimes(1)
  })

  it('second entrant into an occupied published room joins the active host as guest', async () => {
    const serverMap = createEmptyWorkspace()
    serverMap.id = 'server-map-v5'

    enterPublishedRoomMock.mockResolvedValue({
      role: 'guest',
      hostId: 'lira-VILA-PUB-host-alice',
      hostKeyFp: 'alice-fp',
      hostName: 'Alice',
      room: {
        id: 'room-VILA-PUB',
        code: 'VILA-PUB',
        name: 'Vila Compartilhada',
        color: '#20c997',
        maxPlayers: 25,
        ownerKeyFp: 'owner-fp',
        hostId: 'lira-VILA-PUB-host-alice',
        hostName: 'Alice',
        hostKeyFp: 'alice-fp',
        playerCount: 1,
        createdAt: 1000,
        lastHeartbeat: 1000,
        isServerPublished: true,
      },
      mapData: serverMap,
    })

    const onJoined = vi.fn()
    renderToStaticMarkup(<LobbyModal onJoined={onJoined} onOpenAvatarCustomizer={vi.fn()} />)

    await captured.publicProps.handleJoinPublicRoom({
      id: 'room-VILA-PUB',
      code: 'VILA-PUB',
      name: 'Vila Compartilhada',
      color: '#20c997',
      maxPlayers: 25,
      ownerKeyFp: 'owner-fp',
      hostId: 'lira-VILA-PUB-host-alice',
      hostName: 'Alice',
      hostKeyFp: 'alice-fp',
      playerCount: 1,
      createdAt: 1000,
      lastHeartbeat: 1000,
      isServerPublished: true,
    })

    expect(joinRoomMock).toHaveBeenCalledWith(
      'VILA-PUB',
      expect.anything(),
      0,
      undefined,
      false,
      'alice-fp',
      'lira-VILA-PUB-host-alice',
    )
    expect(createRoomMock).not.toHaveBeenCalled()
    expect(onJoined).toHaveBeenCalledTimes(1)
  })

  it('autoSaveCurrentSpace syncs map changes to server without duplicating local spaces for non-owner hosts', () => {
    const map = createEmptyWorkspace()
    map.name = 'Sala do Servidor'
    useMapStore.getState().setMapData(map)
    useSavedSpacesStore.setState({ activeSpaceId: null })
    const countBefore = useSavedSpacesStore.getState().savedSpaces.length

    useGameStore.setState({
      roomId: 'VILA-PUB',
      roomName: 'Sala do Servidor',
      roomDescription: 'Persistente',
      roomColor: '#20c997',
      isHost: true,
      isRoomPublic: true,
      isServerPublished: true,
      publishedOwnerKeyFp: 'owner-fp',
    })

    autoSaveCurrentSpace()

    expect(scheduleMapSaveMock).toHaveBeenCalledTimes(1)
    expect(scheduleMapSaveMock.mock.calls[0][0]).toBe('VILA-PUB')
    expect(useSavedSpacesStore.getState().savedSpaces.length).toBe(countBefore)
  })
})
