import { afterEach, describe, expect, it, vi } from 'vitest'
import { randomBytes } from '../../crypto/primitives'
import { PeerManager } from '../../p2p/PeerManager'
import {
  runDigibotCallTickNow,
  runPersonalDigibotCommand,
  useDigibotActivity,
} from '../../services/bots/digimonRuntime'
import { getDigibotProfileState, getOrCreateTamer } from '../../services/bots/digimonStore'
import { useGameStore } from '../../store/useGameStore'
import { useChatStore } from '../../store/useChatStore'

const initialGame = useGameStore.getState()
const HOST = 'lira-HBOT-host'
const GUEST = 'lira-HBOT-peer-guest'
const USER = 'u-persistent-digibot'

afterEach(() => {
  useGameStore.setState(initialGame)
  useDigibotActivity.setState({}, true)
  vi.unstubAllGlobals()
})

describe('personal DigiBot progress', () => {
  it('keeps the same party, balance and cooldowns across room entry and host transfer', async () => {
    const player = { ...initialGame.localPlayer, id: GUEST, gameId: USER, name: 'Kari', currentZoneId: 'zone-a' }
    useGameStore.setState({ roomId: 'ROOM-A', isConnected: true, isHost: false, localPlayer: player })
    await runPersonalDigibotCommand('/pick patamon', 1_000)
    await runDigibotCallTickNow(60_000)
    const before = getDigibotProfileState(USER).tamers[USER]
    const partnerId = before.selectedDigimonUid

    useGameStore.setState({ roomId: 'ROOM-B', isHost: true, localPlayer: { ...player, id: 'lira-ROOM-B-host' } })
    await runDigibotCallTickNow(80_000)
    expect(before.bits).toBe(101)
    expect(before.callMinutesTotal).toBe(1)
    await runDigibotCallTickNow(120_000)
    await runPersonalDigibotCommand('/info', 120_100)

    expect(getDigibotProfileState(USER).tamers[USER]).toMatchObject({
      selectedDigimonUid: partnerId, bits: 102, callMinutesTotal: 2, digidexIds: [13],
    })
    expect(before.digimons[0].xp).toBe(20)
    expect(useDigibotActivity.getState()[USER].at(-1)?.botEmbed?.title).toContain('Patamon')

    useGameStore.setState({ roomId: null, isConnected: false })
    await runDigibotCallTickNow(180_000)
    expect(before.bits).toBe(102)
    await runPersonalDigibotCommand('/info', 180_100)
    expect(useDigibotActivity.getState()[USER].at(-1)?.botEmbed?.title).toContain('Patamon')

    useGameStore.setState({ localPlayer: { ...player, gameId: 'u-different-player' } })
    expect(getDigibotProfileState('u-different-player').tamers).toEqual({})
    expect(useDigibotActivity.getState()['u-different-player']).toBeUndefined()
  })

  it('consumes the legacy encrypted room snapshot without updating the personal save', async () => {
    const host = new (PeerManager as any)()
    const guest = new (PeerManager as any)()
    guest.peer = { id: GUEST, destroyed: false }
    guest.roomCode = 'HBOT'
    guest.isHost = false
    const sendKey = randomBytes(32)
    const receiveKey = randomBytes(32)
    host.pairwiseRatchets.initSession(GUEST, sendKey, receiveKey)
    guest.pairwiseRatchets.initSession(HOST, receiveKey, sendKey)
    useGameStore.setState({ roomId: 'HBOT', connectionHostId: HOST, localPlayer: { ...initialGame.localPlayer, id: GUEST } })

    const userId = 'u-legacy-packet'
    const profile = getDigibotProfileState(userId)
    getOrCreateTamer(profile, userId, 'Kari').bits = 50
    const packet = await host.pairwiseRatchets.encryptJson(GUEST, HOST, GUEST, {
      kind: 'bot-state', roomId: 'HBOT', state: { tamers: { [userId]: { id: userId, bits: 999 } } },
    })
    await guest.handleIncomingDirectEnvelope(HOST, { ...packet, kind: 'bot-state' })
    expect(getDigibotProfileState(userId).tamers[userId].bits).toBe(50)

    useChatStore.getState().resetRoomChannels()
    const history = await host.pairwiseRatchets.encryptJson(GUEST, HOST, GUEST, {
      kind: 'room-history',
      messages: [{ id: 'after-legacy-snapshot', senderId: HOST, senderName: 'Host', channelId: 'general', timestamp: 1, content: 'Olá' }],
    })
    await guest.handleIncomingDirectEnvelope(HOST, { ...history, kind: 'room-history' })
    expect(useChatStore.getState().messages.some(message => message.id === 'after-legacy-snapshot')).toBe(true)
  })

  it('recovers the most recent personal progress from saved rooms and reads it after restart', async () => {
    const userId = 'u-saved-room-progress'
    const legacyKey = 'lira_digibot_state_v1'
    const profileKey = 'lira_digibot_profile_v1:' + userId
    const oldTamer = { id: userId, name: 'Kari', bits: 45, lastCareAt: 600, inventory: { food_light: 1 } }
    const latestTamer = {
      ...oldTamer,
      bits: 81,
      lastCareAt: 800,
      inventory: { food_light: 2 },
      selectedDigimonUid: 'partner-1',
      digimons: [{ uid: 'partner-1', speciesId: 13, level: 8, xp: 60, caughtAt: 150 }],
      digidexIds: [13],
    }
    const original = JSON.stringify({
      OLD: { updatedAt: 2_000, tamers: { [userId]: oldTamer } },
      LATEST: { updatedAt: 1_000, tamers: { [userId]: latestTamer, other: { id: 'other', bits: 999 } } },
    })
    const disk = new Map([[legacyKey, original]])
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => disk.get(key) ?? null,
      setItem: (key: string, value: string) => disk.set(key, value),
    })

    const { lastCareAt, ...latestProgress } = latestTamer
    const expectedProgress = { ...latestProgress, lastFeedOrPetAt: lastCareAt }
    const { tamers } = getDigibotProfileState(userId)
    expect(Object.keys(tamers)).toEqual([userId])
    expect(tamers[userId]).toMatchObject(expectedProgress)
    expect(disk.get(legacyKey)).toBe(original)
    expect(disk.has(profileKey)).toBe(true)

    disk.delete(legacyKey)
    vi.resetModules()
    const { getDigibotProfileState: loadProfile } = await import('../../services/bots/digimonStore')
    expect(loadProfile(userId).tamers[userId]).toMatchObject(expectedProgress)
  })

  it('uses a newer saved tick from another window before awarding more voice XP', async () => {
    const userId = 'u-shared-window'
    const profileKey = 'lira_digibot_profile_v1:' + userId
    const disk = new Map<string, string>()
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => disk.get(key) ?? null,
      setItem: (key: string, value: string) => disk.set(key, value),
    })
    useGameStore.setState({
      roomId: 'ROOM-B', isConnected: true,
      localPlayer: { ...initialGame.localPlayer, gameId: userId, name: 'Tai', currentZoneId: 'zone-b' },
    })
    await runPersonalDigibotCommand('/pick agumon', 1_000)
    const saved = JSON.parse(disk.get(profileKey)!)
    const tamer = saved.tamers[userId]
    tamer.bits += 1
    tamer.callMinutesTotal = 1
    tamer.lastCallTickAt = 60_000
    tamer.digimons[0].xp = 10
    saved.updatedAt += 1
    disk.set(profileKey, JSON.stringify(saved))

    await runDigibotCallTickNow(80_000)
    expect(getDigibotProfileState(userId).tamers[userId]).toMatchObject({ bits: 101, callMinutesTotal: 1 })
    expect(getDigibotProfileState(userId).tamers[userId].digimons[0].xp).toBe(10)
  })
})
