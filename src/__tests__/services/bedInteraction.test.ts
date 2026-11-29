import '../helpers/mockAssetPersistence'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { useGameStore } from '../../store/useGameStore'
import { useMapStore } from '../../store/useMapStore'
import { useCustomAssetsStore } from '../../store/useCustomAssetsStore'
import { useBedStore } from '../../store/useBedStore'
import { handleBedInteractionKey, handleBedInteractionShortcut, receiveBedInteraction, reconcileBedInteractions, respondToBedInvitation, startBedInteractionLifecycle, getBedScene } from '../../services/bedInteraction'
import { processNetworkMessage } from '../../p2p/messageHandlers'
import type { NetworkMessage } from '../../types/p2p'
const network = vi.hoisted(() => ({ broadcast: vi.fn(), getPeerId: undefined as undefined | (() => string | null) }))
vi.mock('../../p2p/PeerManager', () => ({ PeerManager: { getInstance: () => network } }))
const game = useGameStore.getState(), map = useMapStore.getState(), assets = useCustomAssetsStore.getState()
const player = (id: string, col: number) => ({ ...game.localPlayer, id, name: id, x: 5 + col, y: 6, isMoving: false, seatedOn: `bed:1:${col}`, currentZoneId: null })
const message = (action: string, senderId = 'a'): NetworkMessage => ({ type: 'BED_INTERACTION', senderId, timestamp: Date.now(), payload: action === 'invite'
  ? { action, session: { id: 'invitation', roomId: 'space', furnitureId: 'bed', initiatorId: 'a', targetId: 'b', createdAt: Date.now() } }
  : { action, furnitureId: 'bed', sessionId: 'invitation' } })
const session = () => useBedStore.getState().sessions.bed
beforeEach(() => {
  vi.useFakeTimers(); vi.setSystemTime(100000); vi.clearAllMocks()
  network.getPeerId = undefined
  useBedStore.setState({ sessions: {}, seenInvites: [] })
  useGameStore.setState({ isConnected: true, roomId: 'space', localPlayer: player('a', 0), remotePlayers: { b: player('b', 1) } })
  useMapStore.setState({ isEditorOpen: false, mapData: { ...map.mapData, furniture: [{ id: 'bed', defId: 'romantic-bed', x: 5, y: 5, direction: 'down' }] } })
  useCustomAssetsStore.setState({ customAssets: [{ id: 'romantic-bed', name: 'Cama', category: 'Quarto', type: 'furniture', width: 2, height: 3, isObstacle: true, seatGrid: [[false, false], [true, true]], frames: ['idle'], bedAnimation: { frames: ['covered1', 'covered2'], frameRateMs: 320 }, createdAt: 1 }] })
})
afterEach(() => { vi.useRealTimers(); useGameStore.setState(game); useMapStore.setState(map); useCustomAssetsStore.setState(assets); useBedStore.setState({ sessions: {} }) })
it('requires two distinct occupied seats on this bed before inviting, and consumes E while waiting alone', () => {
  useGameStore.setState({ remotePlayers: {} })
  expect(handleBedInteractionKey()).toBe(true)
  expect(network.broadcast).not.toHaveBeenCalled()
  useGameStore.setState({ remotePlayers: { b: player('b', 1) } })
  expect(handleBedInteractionKey()).toBe(true)
  expect(network.broadcast).toHaveBeenCalledWith(expect.objectContaining({ type: 'BED_INTERACTION', payload: expect.objectContaining({ action: 'invite' }) }))
  expect(session()).toMatchObject({ initiatorId: 'a', targetId: 'b', stage: 'invited' })
  expect(getBedScene('bed')).toBeNull()
  handleBedInteractionKey()
  expect(network.broadcast).toHaveBeenCalledTimes(1)
})
it('starts the animation only after the invited player explicitly accepts, using the same time for every client', () => {
  expect(receiveBedInteraction(message('invite'))).toBe(true)
  expect(receiveBedInteraction(message('accept', 'a'))).toBe(false)
  expect(getBedScene('bed')).toBeNull()
  expect(receiveBedInteraction(message('accept', 'b'))).toBe(true)
  expect(session()).toMatchObject({ stage: 'active', acceptedAt: Date.now() })
  expect(getBedScene('bed')).toMatchObject({ participantIds: ['a', 'b'], frame: 'covered1' })
  vi.advanceTimersByTime(320)
  expect(getBedScene('bed')?.frame).toBe('covered2')
  expect(getBedScene('bed')?.elapsedMs).toBe(320)
  vi.advanceTimersByTime(100)
  expect(getBedScene('bed')?.elapsedMs).toBe(420)
})
it('lets the recipient accept with E and either participant cancel the scene', () => {
  receiveBedInteraction(message('invite'))
  useGameStore.setState({ localPlayer: player('b', 1), remotePlayers: { a: player('a', 0) } })
  handleBedInteractionKey()
  expect(network.broadcast).toHaveBeenLastCalledWith(expect.objectContaining({ senderId: 'b', payload: expect.objectContaining({ action: 'accept' }) }))
  expect(session()?.stage).toBe('active')
  handleBedInteractionKey()
  expect(session()).toBeUndefined()
})
it('declines without animating and never accepts a delayed response to that invitation', () => {
  receiveBedInteraction(message('invite'))
  useGameStore.setState({ localPlayer: player('b', 1), remotePlayers: { a: player('a', 0) } })
  respondToBedInvitation(false)
  expect(session()).toBeUndefined()
  expect(receiveBedInteraction(message('accept', 'b'))).toBe(false)
})
it.each(['standing', 'same-seat', 'different-bed', 'bot', 'fake-position', 'editor'])('rejects an invitation when eligibility changes: %s', scenario => {
  const b = player('b', 1)
  if (scenario === 'standing') b.seatedOn = null as any
  if (scenario === 'same-seat') { b.seatedOn = 'bed:1:0'; b.x = 5 }
  if (scenario === 'different-bed') b.seatedOn = 'other:1:1'
  if (scenario === 'bot') b.isDjBot = true
  if (scenario === 'fake-position') b.x = 12
  if (scenario === 'editor') useMapStore.setState({ isEditorOpen: true })
  useGameStore.setState({ remotePlayers: { b } })
  expect(receiveBedInteraction(message('invite'))).toBe(false)
})
it('rejects strangers, old invites, other spaces and stale or replayed acceptance', () => {
  const invite = message('invite')
  expect(receiveBedInteraction({ ...invite, senderId: 'stranger' })).toBe(false)
  expect(receiveBedInteraction({ ...invite, payload: { action: 'invite', session: { ...invite.payload.session, roomId: 'other' } } })).toBe(false)
  vi.advanceTimersByTime(21000)
  expect(receiveBedInteraction(invite)).toBe(false)
  expect(receiveBedInteraction(message('accept', 'b'))).toBe(false)
  receiveBedInteraction(message('invite'))
  receiveBedInteraction(message('accept', 'b'))
  const started = session()?.acceptedAt
  vi.advanceTimersByTime(500)
  expect(receiveBedInteraction(message('accept', 'b'))).toBe(false)
  expect(session()?.acceptedAt).toBe(started)
})
it.each(['leave-seat', 'disconnect', 'remove-bed', 'leave-space'])('cleans up an active scene automatically: %s', change => {
  receiveBedInteraction(message('invite')); receiveBedInteraction(message('accept', 'b'))
  if (change === 'leave-seat') useGameStore.getState().setLocalPlayer({ seatedOn: null })
  if (change === 'disconnect') useGameStore.setState({ remotePlayers: {} })
  if (change === 'remove-bed') useMapStore.setState({ mapData: { ...useMapStore.getState().mapData, furniture: [] } })
  if (change === 'leave-space') useGameStore.setState({ roomId: 'other' })
  expect(getBedScene('bed')).toBeNull()
  reconcileBedInteractions()
  expect(session()).toBeUndefined()
})
it('keeps active scene running continuously beyond timer until a player presses E to exit', () => {
  receiveBedInteraction(message('invite'))
  receiveBedInteraction(message('accept', 'b'))
  expect(session()?.stage).toBe('active')
  expect(getBedScene('bed')).not.toBeNull()

  // Advance time well past previous 12s scene limit (e.g. 60 seconds)
  vi.advanceTimersByTime(60000)
  reconcileBedInteractions()
  expect(session()?.stage).toBe('active')
  expect(getBedScene('bed')).not.toBeNull()

  // Pressing E cancels and exits the active scene
  expect(handleBedInteractionKey()).toBe(true)
  expect(session()).toBeUndefined()
  expect(getBedScene('bed')).toBeNull()
})
it('expires unanswered invitations and observes movements without needing another key press', () => {
  const stop = startBedInteractionLifecycle()
  receiveBedInteraction(message('invite'))
  vi.advanceTimersByTime(21000)
  expect(session()).toBeUndefined()
  receiveBedInteraction(message('invite')); receiveBedInteraction(message('accept', 'b'))
  useGameStore.getState().setLocalPlayer({ seatedOn: null })
  expect(session()).toBeUndefined()
  stop()
  expect(vi.getTimerCount()).toBe(0)
})
it('relays valid consent messages through the host and rejects spoofed senders', () => {
  const relay = vi.fn(), invite = message('invite')
  processNetworkMessage(invite, 'b', true, relay, vi.fn(), vi.fn(), 'host')
  expect(relay).not.toHaveBeenCalled()
  processNetworkMessage(invite, 'a', true, relay, vi.fn(), vi.fn(), 'host')
  expect(relay).toHaveBeenCalledWith(invite, 'a')
})
it('leaves E available for the editor away from the bed', () => {
  useGameStore.getState().setLocalPlayer({ seatedOn: null })
  expect(handleBedInteractionKey()).toBe(false)
})
it('does not restore consent by replaying an invitation and its acceptance after cancellation', () => {
  const invite = message('invite'), accept = message('accept', 'b')
  receiveBedInteraction(invite); receiveBedInteraction(accept)
  expect(receiveBedInteraction(message('cancel', 'a'))).toBe(true)
  expect(receiveBedInteraction(invite)).toBe(false)
  expect(receiveBedInteraction(accept)).toBe(false)
  expect(getBedScene('bed')).toBeNull()
})
it('shows the shared animation to a spectator even while that spectator has the editor open', () => {
  useGameStore.setState({ localPlayer: { ...player('observer', 0), seatedOn: null, x: 12 }, remotePlayers: { a: player('a', 0), b: player('b', 1) } })
  useMapStore.setState({ isEditorOpen: true })
  expect(receiveBedInteraction(message('invite'))).toBe(true)
  expect(receiveBedInteraction(message('accept', 'b'))).toBe(true)
  expect(getBedScene('bed')).not.toBeNull()
})
it('resolves simultaneous invitations consistently while still requiring acceptance', () => {
  useGameStore.setState({ localPlayer: player('b', 1), remotePlayers: { a: player('a', 0) } })
  handleBedInteractionKey()
  expect(session()?.initiatorId).toBe('b')
  expect(receiveBedInteraction(message('invite'))).toBe(true)
  expect(session()).toMatchObject({ initiatorId: 'a', targetId: 'b', stage: 'invited' })
  expect(getBedScene('bed')).toBeNull()
  handleBedInteractionKey()
  expect(session()?.stage).toBe('active')
})
it('ignores typing, modifiers and repeated E presses while routing a fresh bed shortcut', () => {
  const event = (change = {}) => ({ key: 'e', target: { tagName: 'DIV' }, preventDefault: vi.fn(), repeat: false, ...change }) as unknown as KeyboardEvent
  for (const change of [{ target: { tagName: 'INPUT' } }, { target: { tagName: 'TEXTAREA' } }, { target: { isContentEditable: true } }, { ctrlKey: true }, { metaKey: true }, { altKey: true }]) {
    expect(handleBedInteractionShortcut(event(change))).toBe(false)
  }
  expect(network.broadcast).not.toHaveBeenCalled()
  expect(handleBedInteractionShortcut(event({ repeat: true }))).toBe(true)
  expect(network.broadcast).not.toHaveBeenCalled()
  const key = event()
  expect(handleBedInteractionShortcut(key)).toBe(true)
  expect(key.preventDefault).toHaveBeenCalled()
  expect(network.broadcast).toHaveBeenCalledTimes(1)
})
it('accepts response and plays animation when peers have skewed system clocks', () => {
  receiveBedInteraction(message('invite'))
  // Guest clock is 12 seconds ahead
  const acceptFromFuture = {
    ...message('accept', 'b'),
    timestamp: Date.now() + 12000,
  }
  expect(receiveBedInteraction(acceptFromFuture)).toBe(true)
  expect(session()?.stage).toBe('active')
  expect(getBedScene('bed')).not.toBeNull()
})
it('tolerates zone mismatch when zone is null vs undefined (outside private zones)', () => {
  // Remote player has currentZoneId undefined while local player has null
  useGameStore.setState({
    localPlayer: { ...player('a', 0), currentZoneId: null },
    remotePlayers: { b: { ...player('b', 1), currentZoneId: undefined } },
  })
  expect(handleBedInteractionKey()).toBe(true)
  expect(session()).toMatchObject({ stage: 'invited', initiatorId: 'a', targetId: 'b' })
  expect(receiveBedInteraction({ ...message('accept', 'b'), payload: { action: 'accept', furnitureId: 'bed', sessionId: session()!.id } })).toBe(true)
  expect(session()?.stage).toBe('active')
  expect(getBedScene('bed')).not.toBeNull()
})
it('authenticates network message when peerId or gameId is used as senderId', () => {
  useGameStore.setState({
    remotePlayers: {
      'peer-b': { ...player('peer-b', 1), gameId: 'user-b' },
    },
  })
  useBedStore.setState({
    sessions: {
      bed: { id: 'invitation', roomId: 'space', furnitureId: 'bed', initiatorId: 'a', targetId: 'peer-b', createdAt: Date.now(), stage: 'invited' },
    },
  })
  const relay = vi.fn()
  const acceptMsg: NetworkMessage = {
    type: 'BED_INTERACTION',
    senderId: 'user-b',
    timestamp: Date.now(),
    payload: { action: 'accept', furnitureId: 'bed', sessionId: 'invitation' },
  }
  processNetworkMessage(acceptMsg, 'peer-b', true, relay, vi.fn(), vi.fn(), 'host')
  // Should not be rejected by host verification check
  expect(relay).toHaveBeenCalledWith(acceptMsg, 'peer-b')
})

it('resolves and animates a bed placed inside a house interior', () => {
  const baseMap = useMapStore.getState().mapData
  useCustomAssetsStore.setState({
    customAssets: [
      {
        id: 'romantic-bed',
        name: 'Cama do Amor',
        category: 'Quarto',
        type: 'furniture',
        width: 3,
        height: 3,
        isObstacle: true,
        seatGrid: [[false, false, false], [true, false, true], [false, false, false]],
        frames: ['idle'],
        bedAnimation: { frames: ['covered1', 'covered2'], frameRateMs: 180 },
        createdAt: 1,
      },
    ],
  })
  useMapStore.setState({
    isEditorOpen: false,
    activeHouseId: 'house-1',
    mapData: {
      ...baseMap,
      furniture: [{ id: 'house-1', defId: 'house-shell', x: 2, y: 2, direction: 'down' }],
      houseInteriors: {
        'house-1': {
          houseId: 'house-1',
          defId: 'house-shell',
          name: 'Quarto',
          width: 12,
          height: 12,
          tileSize: 32,
          spawnPoint: { x: 6, y: 10 },
          exitDoor: { x: 6, y: 11, width: 1 },
          floors: [],
          walls: [],
          zones: [],
          furniture: [{ id: 'bed-in-house', defId: 'romantic-bed', x: 4, y: 4, direction: 'down' }],
        },
      },
    },
  })
  useGameStore.setState({
    isConnected: true,
    roomId: 'space',
    localPlayer: { ...game.localPlayer, id: 'a', name: 'a', x: 4, y: 5, isMoving: false, seatedOn: 'bed-in-house:1:0', currentZoneId: 'house:house-1', currentHouseId: 'house-1' },
    remotePlayers: {
      b: { ...game.localPlayer, id: 'b', name: 'b', x: 6, y: 5, isMoving: false, seatedOn: 'bed-in-house:1:2', currentZoneId: 'house:house-1', currentHouseId: 'house-1' },
    },
  })

  expect(handleBedInteractionKey()).toBe(true)
  const invite = useBedStore.getState().sessions['bed-in-house']
  expect(invite).toMatchObject({ stage: 'invited', initiatorId: 'a', targetId: 'b', furnitureId: 'bed-in-house' })

  expect(receiveBedInteraction({
    type: 'BED_INTERACTION',
    senderId: 'b',
    timestamp: Date.now(),
    payload: { action: 'accept', furnitureId: 'bed-in-house', sessionId: invite.id },
  })).toBe(true)

  expect(useBedStore.getState().sessions['bed-in-house']?.stage).toBe('active')
  expect(getBedScene('bed-in-house')).toMatchObject({ participantIds: ['a', 'b'], frame: 'covered1' })

  vi.advanceTimersByTime(180)
  expect(getBedScene('bed-in-house')?.frame).toBe('covered2')

  // Removing the bed from the house interior clears the active scene.
  const currentMap = useMapStore.getState().mapData
  useMapStore.setState({
    mapData: {
      ...currentMap,
      houseInteriors: {
        'house-1': {
          ...currentMap.houseInteriors!['house-1'],
          furniture: [],
        },
      },
    },
  })
  expect(getBedScene('bed-in-house')).toBeNull()
  reconcileBedInteractions()
  expect(useBedStore.getState().sessions['bed-in-house']).toBeUndefined()
})

it('handles E shortcut even when a UI button has focus', () => {
  const buttonEvent = { key: 'e', target: { tagName: 'BUTTON' }, preventDefault: vi.fn(), repeat: false } as unknown as KeyboardEvent
  expect(handleBedInteractionShortcut(buttonEvent)).toBe(true)
  expect(buttonEvent.preventDefault).toHaveBeenCalled()
  expect(network.broadcast).toHaveBeenCalledTimes(1)
})

it('accepts local invite/accept when PeerManager peerId differs from localPlayer.id', () => {
  network.getPeerId = () => 'peer-a'
  useGameStore.setState({
    localPlayer: { ...player('user-a', 0), gameId: 'user-a' },
    remotePlayers: { 'peer-b': { ...player('peer-b', 1), gameId: 'user-b' } },
  })

  expect(handleBedInteractionKey()).toBe(true)
  const created = session()
  expect(created).toMatchObject({ stage: 'invited', initiatorId: 'user-a', targetId: 'peer-b' })
  expect(network.broadcast).toHaveBeenCalledWith(expect.objectContaining({
    senderId: 'peer-a',
    payload: expect.objectContaining({ action: 'invite' }),
  }))

  expect(receiveBedInteraction({
    type: 'BED_INTERACTION',
    senderId: 'peer-b',
    timestamp: Date.now(),
    payload: { action: 'accept', furnitureId: 'bed', sessionId: created!.id },
  })).toBe(true)
  expect(getBedScene('bed')).not.toBeNull()
})
