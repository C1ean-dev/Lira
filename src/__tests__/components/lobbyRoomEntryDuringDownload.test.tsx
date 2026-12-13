import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { LobbyModal } from '../../components/LobbyModal'
import { PeerManager } from '../../p2p/PeerManager'
import { MediaManager } from '../../media/MediaManager'
import { useGameStore } from '../../store/useGameStore'
import { useSavedSpacesStore } from '../../store/useSavedSpacesStore'
import { useUpdateStore } from '../../store/useUpdateStore'
import { createEmptyWorkspace } from '../../editor/templates'
import { isGeneratedRoomCode } from '../../utils/roomCode'

const captured = vi.hoisted(() => ({
  initialTab: 'saved_rooms' as 'connect' | 'saved_rooms',
  savedProps: {} as any,
  directProps: {} as any,
}))

vi.mock('react', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react')>()
  return {
    ...actual,
    useState: (initial: unknown) => {
      return actual.useState(initial === 'connect' ? captured.initialTab : initial)
    },
  }
})
vi.mock('../../components/lobby/SavedSpacesTab', () => ({
  SavedSpacesTab: (props: unknown) => {
    captured.savedProps = props
    return null
  },
}))
vi.mock('../../components/lobby/DirectConnectTab', () => ({
  DirectConnectTab: (props: unknown) => {
    captured.directProps = props
    return null
  },
}))
// The join-failure case below goes through waitForSignedHubRoom, which
// polls the Hub for up to HUB_ROOM_WAIT_MS (12s) before failing. Announce
// the room immediately so the test exercises the join failure itself, not
// the production wait (which stays untouched).
vi.mock('../../services/publicRoomsService', () => ({
  PublicRoomsService: {
    getInstance: () => ({
      refresh: () => {},
      getRooms: () => [{ code: 'ROOM-ERR', hostKeyFp: 'test-fingerprint' }],
      subscribe: () => () => {},
    }),
  },
}))
vi.mock('../../store/useGameStore', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../store/useGameStore')>()
  return {
    ...actual,
    useGameStore: Object.assign(
      (selector?: (state: ReturnType<typeof actual.useGameStore.getState>) => unknown) =>
        selector ? selector(actual.useGameStore.getState()) : actual.useGameStore.getState(),
      actual.useGameStore,
    ),
  }
})

const originalGame = useGameStore.getState()
const originalSpaces = useSavedSpacesStore.getState()
const originalUpdate = useUpdateStore.getState()

describe('room entry during background update download', () => {
  let setUpdateDownloadPaused: ReturnType<typeof vi.fn>

  beforeEach(() => {
    captured.initialTab = 'saved_rooms'
    captured.savedProps = {}
    captured.directProps = {}
    setUpdateDownloadPaused = vi.fn().mockResolvedValue(true)
    vi.stubGlobal('window', {
      electronAPI: { setUpdateDownloadPaused },
    })

    const mapData = createEmptyWorkspace()
    useSavedSpacesStore.setState({
      ...originalSpaces,
      savedSpaces: [
        {
          id: 'space-1',
          roomCode: 'ROOM-1',
          name: 'Espaço #1',
          createdAt: 1,
          updatedAt: 1,
          mapData,
          mapLoaded: true,
        },
      ],
      activeSpaceId: 'space-1',
    })
    useGameStore.setState({
      localPlayer: { ...originalGame.localPlayer, name: 'Teste' },
    })
    useUpdateStore.setState({
      ...originalUpdate,
      status: 'downloading',
      progress: { percent: 42, downloaded: 420, total: 1000 },
      updateInfo: {
        hasUpdate: true,
        currentVersion: '1.0.0',
        latestVersion: '1.0.1',
        releaseName: 'v1.0.1',
        releaseNotes: '',
        downloadUrl: 'https://example.com/setup.exe',
        releaseUrl: 'https://example.com/release',
      },
    })

    vi.spyOn(MediaManager.getInstance(), 'startMedia').mockResolvedValue(null)
    vi.spyOn(console, 'error').mockImplementation(() => {})
  })

  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
    useGameStore.setState(originalGame)
    useSavedSpacesStore.setState(originalSpaces)
    useUpdateStore.setState(originalUpdate)
  })

  it('pauses background download when entering a saved space, enters immediately, and resumes after', async () => {
    let seenPausedDuringEnter = false
    vi.spyOn(PeerManager.getInstance(), 'createRoom').mockImplementation(async () => {
      seenPausedDuringEnter = setUpdateDownloadPaused.mock.calls.some(([p]) => p === true)
      return 'ROOM-1'
    })

    const onJoined = vi.fn()
    renderToStaticMarkup(<LobbyModal onJoined={onJoined} onOpenAvatarCustomizer={() => {}} />)

    await captured.savedProps.handleEnterSavedSpace('space-1')

    expect(seenPausedDuringEnter).toBe(true)
    expect(onJoined).toHaveBeenCalledOnce()
    expect(setUpdateDownloadPaused).toHaveBeenNthCalledWith(1, true)
    expect(setUpdateDownloadPaused).toHaveBeenNthCalledWith(2, false)
    expect(useUpdateStore.getState().status).toBe('downloading')
  })

  it('resumes background download in finally when joining a room fails', async () => {
    captured.initialTab = 'connect'
    vi.spyOn(PeerManager.getInstance(), 'joinRoom').mockRejectedValue(new Error('Falha P2P'))
    const onJoined = vi.fn()
    renderToStaticMarkup(<LobbyModal onJoined={onJoined} onOpenAvatarCustomizer={() => {}} />)

    await captured.directProps.onJoin('ROOM-ERR')

    expect(onJoined).not.toHaveBeenCalled()
    expect(setUpdateDownloadPaused).toHaveBeenNthCalledWith(1, true)
    expect(setUpdateDownloadPaused).toHaveBeenNthCalledWith(2, false)
  })

  it('hosts two copies of a legacy map with separate room codes and reuses each new code', async () => {
    const first = useSavedSpacesStore.getState().savedSpaces[0]
    const second = { ...first, id: 'space-2' }
    useSavedSpacesStore.setState({ savedSpaces: [first, second] })
    const startRoom = vi.spyOn(PeerManager.getInstance(), 'createRoom').mockImplementation(async code => code)
    const joinRoom = vi.spyOn(PeerManager.getInstance(), 'joinRoom')
    renderToStaticMarkup(<LobbyModal onJoined={() => {}} onOpenAvatarCustomizer={() => {}} />)

    await captured.savedProps.handleEnterSavedSpace(first.id)
    await captured.savedProps.handleEnterSavedSpace(second.id)
    await captured.savedProps.handleEnterSavedSpace(first.id)

    const [firstCode, secondCode, reopenedCode] = startRoom.mock.calls.map(([code]) => code)
    expect(firstCode).not.toBe(secondCode)
    expect(reopenedCode).toBe(firstCode)
    expect(isGeneratedRoomCode(firstCode)).toBe(true)
    expect(isGeneratedRoomCode(secondCode)).toBe(true)
    expect(joinRoom).not.toHaveBeenCalled()
  })
})
