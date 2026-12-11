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
import {
  LEGACY_DEVICE_SAVE_ID,
  LEGACY_PREFERENCES_KEY,
  createDeviceSaveMeta,
  deleteRemoteDeviceSave,
  deviceMetaKey,
  devicePreferencesKey,
  listRemoteDeviceSaves,
  parseDeviceSaveKey,
  sanitizeDeviceSaveName,
} from '../../services/accountSync/deviceSaves'
import {
  configureAccountSyncForTests,
  createNewDeviceSave,
  deleteDeviceSave,
  renameActiveDeviceSave,
  selectExistingDeviceSave,
  syncAccountNow,
  useAccountSync,
} from '../../services/accountSync'
import { localAccountData, watchAccountData } from '../../services/accountSync/localData'
import { restoreAccountProfile, useGameStore } from '../../store/useGameStore'
import { useSavedSpacesStore } from '../../store/useSavedSpacesStore'
import { useProfileModalStore } from '../../store/useProfileModalStore'
import { useSettingsStore } from '../../store/useSettingsStore'
import { useThemeStore } from '../../store/useThemeStore'
import { readAccountAudioSettings, restoreAccountAudioSettings, useMediaStore } from '../../store/useMediaStore'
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

function makeUuidRepository() {
  const entries = new Map<string, { payload: AccountItem; revision: string }>()
  const repository: AccountRepository = {
    async list() { return new Map([...entries].map(([key, item]) => [key, item.revision])) },
    async read(key, revision) {
      const entry = entries.get(key)
      return entry?.revision === revision ? structuredClone(entry) : null
    },
    async write(key, revision, payload) {
      if ((entries.get(key)?.revision ?? null) !== revision) return null
      const savedRevision = crypto.randomUUID()
      entries.set(key, { revision: savedRevision, payload: structuredClone(payload) })
      return savedRevision
    },
  }
  return { repository, entries }
}

describe('device-specific saves in hybrid account sync', () => {
  const ownerA = '11111111-1111-4111-8111-111111111111'
  const ownerB = '22222222-2222-4222-8222-222222222222'
  const origUserId = 'u-orig1234567890abcdef'
  const freshUserId = 'u-fresh9876543210zyxwv'
  const friendId = 'u-friend1234567890abcd'

  const initialGame = useGameStore.getState()
  const initialSpaces = useSavedSpacesStore.getState()
  const initialProfileModal = useProfileModalStore.getState()
  const initialSettings = useSettingsStore.getState()
  const initialTheme = useThemeStore.getState().theme
  const initialMedia = useMediaStore.getState()

  function resetLocalClientState(userId: string) {
    localStorage.clear()
    resetDigibotProfileState(origUserId)
    resetDigibotProfileState(freshUserId)
    restoreAccountProfile({
      id: userId,
      name: 'Player',
      profile: { ...initialGame.localPlayer.profile!, bio: '' },
    })
    useGameStore.setState({
      ...useGameStore.getState(),
      roomId: null,
      friends: [],
      friendProfiles: {},
      mapViewMode: 'immersive',
      cameraZoom: null,
    })
    useSavedSpacesStore.setState({ ...initialSpaces, savedSpaces: [], activeSpaceId: null })
    useProfileModalStore.setState({ ...initialProfileModal, notes: {} })
    useSettingsStore.getState().setTargetFps(0)
    useSettingsStore.getState().setLightingMode('day')
    useThemeStore.getState().setTheme('night')
    restoreAccountAudioSettings({})
    useMediaStore.setState({
      selectedAudioInput: 'default',
      selectedAudioOutput: 'default',
      selectedVideoInput: 'default',
    })
  }

  beforeEach(() => {
    mockConnectFriendsNetwork.mockClear()
    configureAccountSyncForTests({ reset: true })
    resetLocalClientState(origUserId)
  })

  afterEach(() => {
    configureAccountSyncForTests({ reset: true })
    resetDigibotProfileState(origUserId)
    resetDigibotProfileState(freshUserId)
    useGameStore.setState(initialGame)
    useSavedSpacesStore.setState(initialSpaces)
    useProfileModalStore.setState(initialProfileModal)
    useSettingsStore.setState(initialSettings)
    useThemeStore.getState().setTheme(initialTheme)
    useMediaStore.setState(initialMedia)
    localStorage.clear()
  })

  it('parses device save keys, filters deleted tombstones, and falls back to legacy preferences only when no device saves exist', async () => {
    expect(parseDeviceSaveKey('device:save_1:meta')).toEqual({ saveId: 'save_1', field: 'meta' })
    expect(parseDeviceSaveKey('device:save_1:preferences')).toEqual({ saveId: 'save_1', field: 'preferences' })
    expect(parseDeviceSaveKey('device:bad/id:meta')).toBeNull()
    expect(parseDeviceSaveKey('preferences')).toBeNull()
    expect(sanitizeDeviceSaveName('   PC   da   Sala   ', 'Fallback')).toBe('PC da Sala')
    expect(sanitizeDeviceSaveName('   ', 'Fallback')).toBe('Fallback')

    const { repository } = makeUuidRepository()
    await repository.write(LEGACY_PREFERENCES_KEY, null, { theme: 'nature' })

    const legacyList = await listRemoteDeviceSaves(repository)
    expect(legacyList.saves).toHaveLength(1)
    expect(legacyList.saves[0]).toMatchObject({ id: LEGACY_DEVICE_SAVE_ID, isLegacy: true })

    const meta1 = createDeviceSaveMeta('PC Casa', 1000, 'save-1', 'windows')
    const meta2 = createDeviceSaveMeta('Celular', 2000, 'save-2', 'android')
    await repository.write(deviceMetaKey('save-1'), null, meta1)
    await repository.write(devicePreferencesKey('save-1'), null, { theme: 'day' })
    await repository.write(deviceMetaKey('save-2'), null, meta2)
    await repository.write(devicePreferencesKey('save-2'), null, { theme: 'nature' })

    const activeList = await listRemoteDeviceSaves(repository)
    expect(activeList.saves.map(s => s.id)).toEqual(['save-2', 'save-1'])

    await expect(deleteRemoteDeviceSave(repository, 'save-2')).resolves.toBe(true)
    const afterDelete = await listRemoteDeviceSaves(repository)
    expect(afterDelete.saves.map(s => s.id)).toEqual(['save-1'])
  })

  it('auto-creates a device save on first device, prompts on second device, and keeps device preferences isolated while sharing account data', async () => {
    const { repository, entries } = makeUuidRepository()

    // Device 1 signs in on brand-new account with its own preferences + shared data
    restoreAccountProfile({
      id: origUserId,
      name: 'Erick',
      profile: { ...initialGame.localPlayer.profile!, bio: 'Host' },
    })
    useGameStore.getState().addFriend({
      id: friendId,
      gameId: friendId,
      actualUserId: friendId,
      name: 'Ana',
      friendSince: 500,
    })
    useProfileModalStore.getState().setNote(friendId, 'Nota compartilhada')
    useThemeStore.getState().setTheme('day')
    useSettingsStore.getState().setTargetFps(120)
    useGameStore.getState().setMapViewMode('simplified', true)
    useGameStore.getState().setCameraZoom(1.5)
    useMediaStore.getState().setSoundEffectsVolume(35)
    useMediaStore.getState().setSelectedAudioInput('pc-casa-mic-id')

    configureAccountSyncForTests({
      repositoryFactory: () => repository,
      owner: ownerA,
      email: 'erick@example.com',
    })

    await syncAccountNow()

    const state1 = useAccountSync.getState()
    expect(state1.status).toBe('synced')
    expect(state1.activeDeviceSave).not.toBeNull()
    const device1SaveId = state1.activeDeviceSave!.id
    expect(entries.has(deviceMetaKey(device1SaveId))).toBe(true)
    expect(entries.has(devicePreferencesKey(device1SaveId))).toBe(true)
    expect(entries.has(LEGACY_PREFERENCES_KEY)).toBe(false)
    // Hardware device ID must stay local and not be uploaded in device preferences
    expect(readAccountAudioSettings()).toEqual({ soundEffectsVolume: 35 })

    // Snapshot Device 1 localStorage so we can switch back to Device 1 later
    const device1StorageSnapshot = { ...localStorage }

    // Simulate Device 2 (fresh device) with different local preferences
    configureAccountSyncForTests({ reset: true })
    resetLocalClientState(freshUserId)
    useThemeStore.getState().setTheme('nature')
    useSettingsStore.getState().setTargetFps(30)
    useGameStore.getState().setMapViewMode('immersive', true)
    useGameStore.getState().setCameraZoom(0.8)
    useMediaStore.getState().setSoundEffectsVolume(90)
    useMediaStore.getState().setSelectedAudioInput('notebook-mic-id')

    configureAccountSyncForTests({
      repositoryFactory: () => repository,
      owner: ownerA,
      email: 'erick@example.com',
    })

    await syncAccountNow()

    // Device 2 MUST pause and ask whether to create a new save or reuse an existing save
    const promptState = useAccountSync.getState()
    expect(promptState.status).toBe('choose-device-save')
    expect(promptState.activeDeviceSave).toBeNull()
    expect(promptState.availableDeviceSaves.map(s => s.id)).toEqual([device1SaveId])
    // Local preferences were NOT overwritten and localStorage was NOT locked to ownerA yet
    expect(useThemeStore.getState().theme).toBe('nature')
    expect(useSettingsStore.getState().targetFps).toBe(30)
    expect(localStorage.getItem('lira_account_sync_v1')).toBeNull()

    // Device 2 chooses to create a brand-new save for itself
    await createNewDeviceSave('Notebook')

    const state2 = useAccountSync.getState()
    expect(state2.status).toBe('synced')
    expect(state2.activeDeviceSave?.name).toBe('Notebook')
    const device2SaveId = state2.activeDeviceSave!.id
    expect(device2SaveId).not.toBe(device1SaveId)
    expect(state2.availableDeviceSaves.map(s => s.id)).toContain(device1SaveId)
    expect(state2.availableDeviceSaves.map(s => s.id)).toContain(device2SaveId)

    // Shared account items were restored on Device 2
    expect(useGameStore.getState().localPlayer.name).toBe('Erick')
    expect(useGameStore.getState().friends).toContain(friendId)
    expect(useProfileModalStore.getState().notes[friendId]).toBe('Nota compartilhada')

    // Device 2 kept its OWN preferences in its own device save, without touching Device 1's save
    expect(useThemeStore.getState().theme).toBe('nature')
    expect(useSettingsStore.getState().targetFps).toBe(30)
    expect(useMediaStore.getState().soundEffectsVolume).toBe(90)
    expect(entries.get(devicePreferencesKey(device1SaveId))?.payload).toMatchObject({
      theme: 'day',
      cameraZoom: 1.5,
      graphics: { targetFps: 120 },
      audio: { soundEffectsVolume: 35 },
    })
    expect(entries.get(devicePreferencesKey(device2SaveId))?.payload).toMatchObject({
      theme: 'nature',
      cameraZoom: 0.8,
      graphics: { targetFps: 30 },
      audio: { soundEffectsVolume: 90 },
    })

    // Device 2 edits a shared note and updates its own preference
    useProfileModalStore.getState().setNote(friendId, 'Nota atualizada no Notebook')
    useThemeStore.getState().setTheme('night')
    await syncAccountNow()

    // Switch back to Device 1 and sync: shared note arrives, Device 1's preferences stay 'day' / 120fps
    configureAccountSyncForTests({ reset: true })
    resetLocalClientState(origUserId)
    for (const [k, v] of Object.entries(device1StorageSnapshot)) localStorage.setItem(k, v)
    restoreAccountProfile({
      id: origUserId,
      name: 'Erick',
      profile: { ...initialGame.localPlayer.profile!, bio: 'Host' },
    })
    useGameStore.getState().addFriend({
      id: friendId,
      gameId: friendId,
      actualUserId: friendId,
      name: 'Ana',
      friendSince: 500,
    })
    useProfileModalStore.getState().setNote(friendId, 'Nota compartilhada')
    useThemeStore.getState().setTheme('day')
    useSettingsStore.getState().setTargetFps(120)
    useGameStore.getState().setMapViewMode('simplified', true)
    useGameStore.getState().setCameraZoom(1.5)
    useMediaStore.getState().setSoundEffectsVolume(35)

    configureAccountSyncForTests({
      repositoryFactory: () => repository,
      owner: ownerA,
      email: 'erick@example.com',
    })
    await syncAccountNow()

    expect(useAccountSync.getState().status).toBe('synced')
    expect(useProfileModalStore.getState().notes[friendId]).toBe('Nota atualizada no Notebook')
    expect(useThemeStore.getState().theme).toBe('day')
    expect(useSettingsStore.getState().targetFps).toBe(120)
    expect(useMediaStore.getState().soundEffectsVolume).toBe(35)
  })

  it('allows a reinstalled device to continue an existing save and restores both shared data and that save preferences', async () => {
    const { repository } = makeUuidRepository()

    // Seed Device 1
    restoreAccountProfile({ id: origUserId, name: 'Erick' })
    useThemeStore.getState().setTheme('day')
    useSettingsStore.getState().setTargetFps(144)
    useMediaStore.getState().setSoundEffectsVolume(45)
    useMediaStore.getState().setSelectedAudioInput('old-pc-mic')

    configureAccountSyncForTests({
      repositoryFactory: () => repository,
      owner: ownerA,
      email: 'erick@example.com',
    })
    await syncAccountNow()
    const device1SaveId = useAccountSync.getState().activeDeviceSave!.id

    // Simulate full reinstall with a new local mic device ID
    configureAccountSyncForTests({ reset: true })
    resetLocalClientState(freshUserId)
    useMediaStore.getState().setSelectedAudioInput('fresh-pc-mic')

    configureAccountSyncForTests({
      repositoryFactory: () => repository,
      owner: ownerA,
      email: 'erick@example.com',
    })
    await syncAccountNow()
    expect(useAccountSync.getState().status).toBe('choose-device-save')

    // Continue using Device 1's existing save
    await selectExistingDeviceSave(device1SaveId)

    expect(useAccountSync.getState().status).toBe('synced')
    expect(useAccountSync.getState().activeDeviceSave?.id).toBe(device1SaveId)
    expect(useGameStore.getState().localPlayer.name).toBe('Erick')
    expect(useThemeStore.getState().theme).toBe('day')
    expect(useSettingsStore.getState().targetFps).toBe(144)
    expect(useMediaStore.getState().soundEffectsVolume).toBe(45)
    // Hardware mic ID on the reinstalled machine must NOT be overwritten
    expect(useMediaStore.getState().selectedAudioInput).toBe('fresh-pc-mic')
  })

  it('migrates legacy flat preferences when chosen on a new device and auto-migrates existing bound installs', async () => {
    const { repository, entries } = makeUuidRepository()
    await repository.write('profile', null, { id: origUserId, name: 'Erick' })
    await repository.write(LEGACY_PREFERENCES_KEY, null, {
      theme: 'nature',
      mapViewMode: 'simplified',
      cameraZoom: 2.0,
      graphics: { targetFps: 90 },
    })

    // Fresh device signs into account with only legacy preferences -> prompted with legacy option
    configureAccountSyncForTests({
      repositoryFactory: () => repository,
      owner: ownerA,
      email: 'erick@example.com',
    })
    await syncAccountNow()

    expect(useAccountSync.getState().status).toBe('choose-device-save')
    expect(useAccountSync.getState().availableDeviceSaves).toHaveLength(1)
    expect(useAccountSync.getState().availableDeviceSaves[0].id).toBe(LEGACY_DEVICE_SAVE_ID)

    await selectExistingDeviceSave(LEGACY_DEVICE_SAVE_ID, 'PC Migrado')

    const migratedState = useAccountSync.getState()
    expect(migratedState.status).toBe('synced')
    expect(migratedState.activeDeviceSave?.name).toBe('PC Migrado')
    expect(useThemeStore.getState().theme).toBe('nature')
    expect(useSettingsStore.getState().targetFps).toBe(90)
    expect(useGameStore.getState().mapViewMode).toBe('simplified')
    expect(useGameStore.getState().cameraZoom).toBe(2.0)
    expect(entries.has(devicePreferencesKey(migratedState.activeDeviceSave!.id))).toBe(true)

    // Test auto-migration for an already-bound legacy install (localStorage has owner but no deviceSave)
    const { repository: legacyRepo } = makeUuidRepository()
    const legacyPrefRev = (await legacyRepo.write(LEGACY_PREFERENCES_KEY, null, { theme: 'day' }))!
    configureAccountSyncForTests({ reset: true })
    resetLocalClientState(origUserId)
    useThemeStore.getState().setTheme('day')
    localStorage.setItem('lira_account_sync_v1', JSON.stringify({
      owner: ownerA,
      checkpoints: { [LEGACY_PREFERENCES_KEY]: { digest: 'legacy', revision: legacyPrefRev } },
    }))
    configureAccountSyncForTests({
      repositoryFactory: () => legacyRepo,
      owner: ownerA,
      email: 'erick@example.com',
    })
    await syncAccountNow()
    expect(useAccountSync.getState().status).toBe('synced')
    expect(useAccountSync.getState().activeDeviceSave).not.toBeNull()
  })

  it('supports renaming, switching, deleting inactive saves, remote-delete recovery, and other-account isolation', async () => {
    const { repository } = makeUuidRepository()

    // Create Save 1
    useThemeStore.getState().setTheme('day')
    configureAccountSyncForTests({
      repositoryFactory: () => repository,
      owner: ownerA,
      email: 'erick@example.com',
    })
    await syncAccountNow()
    const save1Id = useAccountSync.getState().activeDeviceSave!.id

    await renameActiveDeviceSave('PC de Casa')
    expect(useAccountSync.getState().activeDeviceSave?.name).toBe('PC de Casa')

    // Create Save 2 from this device with a different theme
    useThemeStore.getState().setTheme('nature')
    await createNewDeviceSave('Notebook')
    const save2Id = useAccountSync.getState().activeDeviceSave!.id
    expect(save2Id).not.toBe(save1Id)

    // Cannot delete active save
    await expect(deleteDeviceSave(save2Id)).resolves.toBe(false)

    // Switch back to Save 1 -> restores Save 1 theme ('day')
    await selectExistingDeviceSave(save1Id)
    expect(useAccountSync.getState().activeDeviceSave?.id).toBe(save1Id)
    expect(useThemeStore.getState().theme).toBe('day')

    // Delete inactive Save 2
    await expect(deleteDeviceSave(save2Id)).resolves.toBe(true)
    expect(useAccountSync.getState().availableDeviceSaves.map(s => s.id)).toEqual([save1Id])

    // If active save is deleted remotely while another save exists, sync recovers into choose-device-save
    const save3Meta = createDeviceSaveMeta('Celular', Date.now() + 1000, 'save-3', 'android')
    await repository.write(deviceMetaKey('save-3'), null, save3Meta)
    await repository.write(devicePreferencesKey('save-3'), null, { theme: 'night' })
    await deleteRemoteDeviceSave(repository, save1Id)

    await syncAccountNow()
    expect(useAccountSync.getState().status).toBe('choose-device-save')
    expect(useAccountSync.getState().availableDeviceSaves.map(s => s.id)).toEqual(['save-3'])
    // Local theme preserved until user chooses
    expect(useThemeStore.getState().theme).toBe('day')

    // Signing in with a different account on an already-bound local workspace triggers other-account
    configureAccountSyncForTests({
      repositoryFactory: () => repository,
      owner: ownerB,
      email: 'other@example.com',
    })
    await syncAccountNow()
    expect(useAccountSync.getState().status).toBe('other-account')
  })
})
