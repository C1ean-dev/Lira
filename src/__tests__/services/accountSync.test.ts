// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const { mockConnectFriendsNetwork } = vi.hoisted(() => ({
  mockConnectFriendsNetwork: vi.fn(),
}))

vi.mock('../../services/friendsPresenceService', () => ({
  FriendsPresenceService: {
    getInstance: () => ({
      connectFriendsNetwork: mockConnectFriendsNetwork,
    }),
  },
}))

import { reconcileAccount, type AccountData, type AccountItem, type AccountRepository, type Checkpoints } from '../../services/accountSync/reconcile'
import { DEFAULT_ACCOUNT_SYNC_URL, PROXY_ACCOUNT_KEY, resolveAccountSyncConfig } from '../../services/accountSync/config'
import { localAccountData, watchAccountData } from '../../services/accountSync/localData'
import { restoreAccountProfile, useGameStore } from '../../store/useGameStore'
import { useSavedSpacesStore } from '../../store/useSavedSpacesStore'
import { useProfileModalStore } from '../../store/useProfileModalStore'
import { createEmptyWorkspace } from '../../editor/templates'
import {
  createCaughtDigimon,
  getDigibotProfileState,
  getOrCreateTamer,
  resetDigibotProfileState,
  saveDigibotProfileState,
} from '../../services/bots/digimonStore'

function makeRepository() {
  let nextRevision = 0
  const entries = new Map<string, { payload: AccountItem; revision: string }>()
  const repository: AccountRepository = {
    async list() { return new Map([...entries].map(([key, item]) => [key, item.revision])) },
    async read(key, revision) {
      const entry = entries.get(key)
      return entry?.revision === revision ? structuredClone(entry) : null
    },
    async write(key, revision, payload) {
      if ((entries.get(key)?.revision ?? null) !== revision) return null
      const savedRevision = `revision-${++nextRevision}`
      entries.set(key, { revision: savedRevision, payload: structuredClone(payload) })
      return savedRevision
    },
  }
  return { repository, entries }
}

function makeDevice(repository: AccountRepository, seed: Record<string, AccountItem> = {}) {
  const items = new Map(Object.entries(seed))
  const checkpoints: Checkpoints = {}
  const local: AccountData = {
    keys: () => [...items.keys()],
    supports: () => true,
    async read(key) { return items.get(key) ?? null },
    async restore(key, item) {
      if (item === null) items.delete(key)
      else items.set(key, item)
      return true
    },
    async preserveConflict(key, item) {
      items.set(`${key}-copy`, item)
      return true
    },
  }
  return {
    items, local,
    sync: (isCurrent = () => true) => reconcileAccount(local, repository, checkpoints, isCurrent, (key, checkpoint) => {
      checkpoints[key] = checkpoint
    }),
  }
}

describe('account synchronization', () => {
  it('restores existing data to a new installation and uploads distinct maps', async () => {
    const { repository } = makeRepository()
    const original = makeDevice(repository, {
      profile: { id: 'existing-player', name: 'Pilar' },
      preferences: { theme: 'nature' },
      'friend:ana': { name: 'Ana' },
      'space:east': { roomCode: 'code-123' },
    })
    await expect(original.sync()).resolves.toBe(true)

    const reinstalled = makeDevice(repository, {
      profile: { id: 'new-player', name: 'Player' },
      'space:west': { roomCode: 'code-456' },
    })
    await expect(reinstalled.sync()).resolves.toBe(true)
    expect(Object.fromEntries(reinstalled.items)).toEqual({ ...Object.fromEntries(original.items), 'space:west': { roomCode: 'code-456' } })
    await original.sync()
    expect(original.items.get('space:west')).toEqual(reinstalled.items.get('space:west'))
  })

  it('propagates offline deletions and keeps changes to independent items', async () => {
    const { repository, entries } = makeRepository()
    const first = makeDevice(repository, { 'friend:ana': { id: 'ana' }, 'space:east': { name: 'Antigo' } })
    const second = makeDevice(repository)
    await first.sync()
    await second.sync()

    first.items.delete('friend:ana')
    second.items.set('space:east', { name: 'Novo' })
    await second.sync()
    await first.sync()
    await second.sync()
    expect(entries.get('friend:ana')?.payload).toBeNull()
    expect(second.items.has('friend:ana')).toBe(false)
    expect(first.items.get('space:east')).toEqual({ name: 'Novo' })
  })

  it('preserves both versions when two devices edit the same map', async () => {
    const { repository } = makeRepository()
    const first = makeDevice(repository, { 'space:east': { name: 'Original' } })
    const second = makeDevice(repository)
    await first.sync()
    await second.sync()

    first.items.set('space:east', { name: 'Primeira alteração' })
    second.items.set('space:east', { name: 'Segunda alteração' })
    await first.sync()
    await second.sync()
    expect(second.items.get('space:east')).toEqual({ name: 'Primeira alteração' })
    expect(second.items.get('space:east-copy')).toEqual({ name: 'Segunda alteração' })
    await second.sync()
    await first.sync()
    expect(first.items.get('space:east-copy')).toEqual(second.items.get('space:east-copy'))
  })

  it('retries after a concurrent write and leaves edits made during a download in place', async () => {
    const { repository } = makeRepository()
    const device = makeDevice(repository, { profile: { name: 'Local' } })
    const write = vi.spyOn(repository, 'write').mockResolvedValueOnce(null)
    await expect(device.sync()).resolves.toBe(false)
    await expect(device.sync()).resolves.toBe(true)
    expect(write).toHaveBeenCalledTimes(2)

    const revision = (await repository.list()).get('profile')!
    await repository.write('profile', revision, { name: 'Nuvem' })
    const read = repository.read
    vi.spyOn(repository, 'read').mockImplementationOnce(async (key, version) => {
      device.items.set(key, { name: 'Editado durante o download' })
      return read(key, version)
    })
    await expect(device.sync()).resolves.toBe(false)
    await expect(device.sync()).resolves.toBe(true)
    expect(device.items.get('profile')).toEqual({ name: 'Editado durante o download' })
  })

  it('does not apply a download completed after sign-out', async () => {
    const { repository } = makeRepository()
    await repository.write('profile', null, { name: 'Na conta' })
    const device = makeDevice(repository)
    let current = true
    const read = repository.read
    vi.spyOn(repository, 'read').mockImplementationOnce(async (key, revision) => {
      current = false
      return read(key, revision)
    })
    await expect(device.sync(() => current)).resolves.toBe(false)
    expect(device.items.has('profile')).toBe(false)
  })
})

describe('resolveAccountSyncConfig', () => {
  it('defaults to the hosted lira-signaling /account proxy with no Supabase keys in client', () => {
    expect(DEFAULT_ACCOUNT_SYNC_URL).toBe('https://p01--lira--tj9yvq5j5cgs.code.run/account')
    expect(resolveAccountSyncConfig({})).toEqual({
      url: 'https://p01--lira--tj9yvq5j5cgs.code.run/account',
      key: PROXY_ACCOUNT_KEY,
      mode: 'proxy',
    })
  })

  it('supports custom proxy URLs, local http endpoints, and explicit opt-out', () => {
    expect(resolveAccountSyncConfig({ VITE_ACCOUNT_SYNC_URL: 'https://custom.example/account/' })).toEqual({
      url: 'https://custom.example/account',
      key: PROXY_ACCOUNT_KEY,
      mode: 'proxy',
    })
    expect(resolveAccountSyncConfig({ VITE_ACCOUNT_SYNC_URL: 'http://127.0.0.1:9000/account' })).toEqual({
      url: 'http://127.0.0.1:9000/account',
      key: PROXY_ACCOUNT_KEY,
      mode: 'proxy',
    })
    expect(resolveAccountSyncConfig({ VITE_ACCOUNT_SYNC_URL: 'http://remote.example/account' })).toBeUndefined()
    expect(resolveAccountSyncConfig({ VITE_ACCOUNT_SYNC_URL: 'https://user:pass@example.com/account' })).toBeUndefined()
    expect(resolveAccountSyncConfig({ VITE_ACCOUNT_SYNC_URL: 'off' })).toBeUndefined()
    expect(resolveAccountSyncConfig({ VITE_ACCOUNT_SYNC_URL: 'disabled' })).toBeUndefined()
  })

  it('uses direct Supabase mode only when a valid publishable key is configured, never a secret key', () => {
    expect(
      resolveAccountSyncConfig({
        VITE_SUPABASE_URL: 'https://demo.supabase.co/extra',
        VITE_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_123',
      }),
    ).toEqual({
      url: 'https://demo.supabase.co',
      key: 'sb_publishable_123',
      mode: 'direct',
    })

    expect(
      resolveAccountSyncConfig({
        VITE_SUPABASE_URL: 'https://demo.supabase.co',
        VITE_SUPABASE_PUBLISHABLE_KEY: 'sb_secret_nope',
      }),
    ).toEqual({
      url: DEFAULT_ACCOUNT_SYNC_URL,
      key: PROXY_ACCOUNT_KEY,
      mode: 'proxy',
    })
  })
})

describe('localAccountData reinstall & wipe recovery', () => {
  const origUserId = 'u-orig1234567890abcdef'
  const freshUserId = 'u-fresh9876543210zyxwv'
  const friendId = 'u-friend1234567890abcd'
  const initialGame = useGameStore.getState()
  const initialSpaces = useSavedSpacesStore.getState()
  const initialProfileModal = useProfileModalStore.getState()
  let stopWatching: (() => void) | void

  beforeEach(() => {
    localStorage.clear()
    mockConnectFriendsNetwork.mockClear()
    resetDigibotProfileState(origUserId)
    resetDigibotProfileState(freshUserId)
    useGameStore.setState({
      ...initialGame,
      roomId: null,
      friends: [],
      friendProfiles: {},
      localPlayer: {
        ...initialGame.localPlayer,
        id: origUserId,
        gameId: origUserId,
        name: 'Player',
      },
    })
    useSavedSpacesStore.setState({ ...initialSpaces, savedSpaces: [], activeSpaceId: null })
    useProfileModalStore.setState({ ...initialProfileModal, notes: {} })
  })

  afterEach(() => {
    if (typeof stopWatching === 'function') {
      stopWatching()
      stopWatching = undefined
    }
    resetDigibotProfileState(origUserId)
    resetDigibotProfileState(freshUserId)
    useGameStore.setState(initialGame)
    useSavedSpacesStore.setState(initialSpaces)
    useProfileModalStore.setState(initialProfileModal)
    localStorage.clear()
  })

  it('recovers profile, friends, created maps, Digimons, and private notes after uninstall/wipe', async () => {
    const { repository } = makeRepository()
    const checkpoints1: Checkpoints = {}

    // Seed Device 1
    restoreAccountProfile({
      id: origUserId,
      name: 'Erick',
      profile: { ...initialGame.localPlayer.profile!, bio: 'Criador do Lira' },
    })
    useGameStore.getState().addFriend({
      id: friendId,
      gameId: friendId,
      actualUserId: friendId,
      name: 'Ana',
      friendSince: 1000,
    })
    const createdSpace = useSavedSpacesStore.getState().createSavedSpace('Mapa da Galera', createEmptyWorkspace(), 'Espaço criado')
    const digiState = getDigibotProfileState(origUserId)
    const tamer = getOrCreateTamer(digiState, origUserId, 'Erick')
    tamer.bits = 350
    tamer.starterClaimed = true
    tamer.extraPartnerSlots = 1
    const partner = createCaughtDigimon({
      speciesId: 2,
      rareData: false,
      level: 7,
      ivs: { hp: 12, atk: 14, def: 10, spa: 8, spd: 9, spe: 11 },
      ivPercent: 34.4,
      now: 123456,
    })
    tamer.digimons = [partner]
    tamer.selectedDigimonUid = partner.uid
    tamer.digidexIds = [2]
    tamer.inventory = { 'digi-meat': 4 }
    saveDigibotProfileState(origUserId, digiState)
    useProfileModalStore.getState().setNote(friendId, 'Parceira de testes')

    const ok1 = await reconcileAccount(localAccountData, repository, checkpoints1, () => true, (key, cp) => {
      checkpoints1[key] = cp
    })
    expect(ok1).toBe(true)

    // Simulate full uninstall + data wipe + fresh reinstall
    localStorage.clear()
    resetDigibotProfileState(origUserId)
    resetDigibotProfileState(freshUserId)
    restoreAccountProfile({
      id: freshUserId,
      name: 'Player',
      profile: { ...initialGame.localPlayer.profile!, bio: '' },
    })
    useGameStore.setState({
      ...useGameStore.getState(),
      roomId: null,
      friends: [],
      friendProfiles: {},
    })
    useSavedSpacesStore.setState({ ...initialSpaces, savedSpaces: [], activeSpaceId: null })
    useProfileModalStore.setState({ ...initialProfileModal, notes: {} })

    const checkpoints2: Checkpoints = {}
    const ok2 = await reconcileAccount(localAccountData, repository, checkpoints2, () => true, (key, cp) => {
      checkpoints2[key] = cp
    })
    expect(ok2).toBe(true)

    const recoveredGame = useGameStore.getState()
    expect(recoveredGame.localPlayer.gameId).toBe(origUserId)
    expect(recoveredGame.localPlayer.name).toBe('Erick')
    expect(recoveredGame.localPlayer.profile?.bio).toBe('Criador do Lira')
    expect(recoveredGame.friends).toContain(friendId)
    expect(recoveredGame.friendProfiles[friendId]?.name).toBe('Ana')

    const recoveredSpace = useSavedSpacesStore.getState().savedSpaces.find(s => s.id === createdSpace.id)
    expect(recoveredSpace?.name).toBe('Mapa da Galera')
    expect(recoveredSpace?.roomCode).toBe(createdSpace.roomCode)
    expect(recoveredSpace?.mapData.width).toBe(createdSpace.mapData.width)

    const recoveredTamer = getDigibotProfileState(origUserId).tamers[origUserId]
    expect(recoveredTamer).toBeTruthy()
    expect(recoveredTamer.bits).toBe(350)
    expect(recoveredTamer.starterClaimed).toBe(true)
    expect(recoveredTamer.extraPartnerSlots).toBe(1)
    expect(recoveredTamer.digimons).toHaveLength(1)
    expect(recoveredTamer.digimons[0].speciesId).toBe(2)
    expect(recoveredTamer.inventory['digi-meat']).toBe(4)

    expect(useProfileModalStore.getState().notes[friendId]).toBe('Parceira de testes')

    const writeSpy = vi.spyOn(repository, 'write')
    const ok3 = await reconcileAccount(localAccountData, repository, checkpoints2, () => true, (key, cp) => {
      checkpoints2[key] = cp
    })
    expect(ok3).toBe(true)
    expect(writeSpy).not.toHaveBeenCalled()
  })

  it('returns null for digimon when the user has no DigiBot progress', async () => {
    expect(await localAccountData.read('digimon')).toBeNull()
  })

  it('defers digimon restore while inside an open room with a different local user id', async () => {
    useGameStore.setState({
      roomId: 'ROOM-OPEN',
      localPlayer: { ...useGameStore.getState().localPlayer, id: freshUserId, gameId: freshUserId },
    })
    const payload = {
      activeSpawn: null,
      messageCounter: 0,
      nextSpawnAtCount: 6,
      lastSpawnAt: 0,
      lastManualSpawnAt: 0,
      tamer: { id: origUserId, name: 'Erick', bits: 100, starterClaimed: true, digimons: [], digidexIds: [] },
    }
    expect(await localAccountData.restore('digimon', payload, () => true)).toBe(false)
    expect(getDigibotProfileState(freshUserId).tamers[freshUserId]).toBeUndefined()
  })

  it('watches digimon, notes, and synced friend profile updates while ignoring lastSeen heartbeats', () => {
    const onChange = vi.fn()
    stopWatching = watchAccountData(onChange) as unknown as (() => void) | void

    useGameStore.getState().addFriend({
      id: friendId,
      gameId: friendId,
      actualUserId: friendId,
      name: 'Ana',
      lastSeen: 1000,
    })
    expect(onChange).toHaveBeenCalledTimes(1)

    onChange.mockClear()
    useGameStore.setState((state) => ({
      friendProfiles: {
        ...state.friendProfiles,
        [friendId]: { ...state.friendProfiles[friendId], lastSeen: 9999 },
      },
    }))
    expect(onChange).not.toHaveBeenCalled()

    useGameStore.setState((state) => ({
      friendProfiles: {
        ...state.friendProfiles,
        [friendId]: { ...state.friendProfiles[friendId], name: 'Ana Clara' },
      },
    }))
    expect(onChange).toHaveBeenCalledTimes(1)

    onChange.mockClear()
    const state = getDigibotProfileState(origUserId)
    getOrCreateTamer(state, origUserId, 'Erick')
    saveDigibotProfileState(origUserId, state)
    expect(onChange).toHaveBeenCalledTimes(1)

    onChange.mockClear()
    useProfileModalStore.getState().setNote(friendId, 'Nota atualizada')
    expect(onChange).toHaveBeenCalledTimes(1)
  })
})
