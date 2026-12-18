import { createClient, type Session } from '@supabase/supabase-js'
import { create } from 'zustand'
import { z } from 'zod'
import { getLocalStorage } from '../../store/persistedState'
import { DEFAULT_ACCOUNT_SYNC_URL, PROXY_ACCOUNT_KEY, resolveAccountSyncConfig } from './config'
import {
  LEGACY_DEVICE_SAVE_ID,
  LEGACY_PREFERENCES_KEY,
  computeDeviceMetaRevisionsSignature,
  createDeviceSaveMeta,
  deleteRemoteDeviceSave,
  deviceMetaKey,
  deviceSaveMetaSchema,
  formatDevicePlatformLabel,
  getDefaultDeviceSaveName,
  isDeviceSaveKey,
  listRemoteDeviceSaves,
  sanitizeDeviceSaveName,
  sortDeviceSaves,
  type DeviceSaveMeta,
  type DeviceSaveOption,
  type DeviceSavePlatform,
} from './deviceSaves'
import {
  createLocalAccountData,
  restoreLocalPreferences,
  watchAccountData,
  type DeviceSaveBinding,
} from './localData'
import { accountItemDigest, reconcileAccount, type AccountItem, type AccountRepository, type Checkpoints } from './reconcile'
import { pendingAccountMfa, type PendingAccountMfa } from './mfa'

export {
  DEFAULT_ACCOUNT_SYNC_URL,
  LEGACY_DEVICE_SAVE_ID,
  PROXY_ACCOUNT_KEY,
  formatDevicePlatformLabel,
  getDefaultDeviceSaveName,
  resolveAccountSyncConfig,
  type DeviceSaveMeta,
  type DeviceSaveOption,
  type DeviceSavePlatform,
}

const metadataKey = 'lira_account_sync_v1'
const pageSize = 100
const refreshInterval = 45_000

const accountConfig = resolveAccountSyncConfig(import.meta.env)
export const accountSyncAvailable = !!accountConfig

export type MarketListingRow = {
  id: string
  seller_id: string
  seller_name: string
  card_id: string
  set_id: string
  card_name: string
  rarity: string
  rank: string
  local_id: string
  image: string | null
  price: number
  status: string
  buyer_id: string | null
  created_at: string
  expires_at: string
  sold_at: string | null
  first_obtained_at: number
}

type Database = {
  public: {
    Tables: {
      lira_account_items: {
        Row: { owner_id: string; item_key: string; revision: string; payload: AccountItem }
        Insert: { owner_id: string; item_key: string; payload: AccountItem }
        Update: { revision?: string; payload?: AccountItem }
        Relationships: []
      }
      lira_market_listings: {
        Row: MarketListingRow
        Insert: MarketListingRow
        Update: Partial<MarketListingRow>
        Relationships: []
      }
    }
    Views: Record<never, never>
    Functions: {
      lira_account_mfa_allowed: {
        Args: Record<string, never>
        Returns: boolean
      }
      lira_write_account_item: {
        Args: { p_owner: string; p_key: string; p_revision: string | null; p_payload: AccountItem }
        Returns: string | null
      }
      lira_market_publish: {
        Args: { p_card_id: string; p_price: number; p_seller_name: string }
        Returns: MarketListingRow
      }
      lira_market_cancel: {
        Args: { p_listing_id: string }
        Returns: MarketListingRow
      }
      lira_market_buy: {
        Args: { p_listing_id: string }
        Returns: MarketListingRow
      }
      lira_market_claim_expired: {
        Args: Record<string, never>
        Returns: number
      }
    }
  }
}

let client: ReturnType<typeof createClient<Database>> | undefined

export function getAccountClient() {
  if (!accountConfig) throw new Error('Sincronização de contas indisponível nesta versão.')
  client ??= createClient<Database>(accountConfig.url, accountConfig.key, {
    auth: { detectSessionInUrl: false, storageKey: 'lira_account_auth_v1' },
    global: {
      fetch: (input, init) => {
        const timeout = AbortSignal.timeout(15_000)
        const signal = init?.signal ? AbortSignal.any([init.signal, timeout]) : timeout
        return fetch(input, { ...init, signal })
      },
    },
  })
  return client
}

const metadataSchema = z.object({
  owner: z.uuid(),
  deviceSave: deviceSaveMetaSchema.optional(),
  checkpoints: z.record(z.string(), z.object({ digest: z.string(), revision: z.uuid() })),
  lastSync: z.number().optional(),
})

type AccountSyncMetadata = z.infer<typeof metadataSchema>

function getMetadata(): AccountSyncMetadata | null {
  const raw = getLocalStorage()?.getItem(metadataKey)
  return raw ? metadataSchema.parse(JSON.parse(raw)) : null
}

function writeMetadata(metadata: AccountSyncMetadata): void {
  const storage = getLocalStorage()
  if (!storage) throw new Error('Armazenamento local indisponível.')
  storage.setItem(metadataKey, JSON.stringify(metadata))
}

function stripDeviceAndLegacyCheckpoints(checkpoints: Checkpoints): Checkpoints {
  const next: Checkpoints = {}
  for (const [key, checkpoint] of Object.entries(checkpoints)) {
    if (key === LEGACY_PREFERENCES_KEY || isDeviceSaveKey(key)) continue
    next[key] = checkpoint
  }
  return next
}

function upsertDeviceSaveOption(list: DeviceSaveOption[], item: DeviceSaveMeta): DeviceSaveOption[] {
  const filtered = list.filter(entry => entry.id !== item.id && !entry.isLegacy)
  return sortDeviceSaves([...filtered, item])
}

function withCachedList(remote: AccountRepository, initialRevisions: Map<string, string>): AccountRepository {
  let consumed = false
  return {
    async list() {
      if (!consumed) {
        consumed = true
        return new Map(initialRevisions)
      }
      return remote.list()
    },
    read: (key, revision) => remote.read(key, revision),
    write: (key, revision, payload) => remote.write(key, revision, payload),
  }
}

function createSupabaseRepository(owner: string): AccountRepository {
  const api = getAccountClient()
  return {
    async list() {
      const revisions = new Map<string, string>()
      for (let offset = 0; ; offset += pageSize) {
        const { data, error } = await api.from('lira_account_items').select('item_key, revision')
          .eq('owner_id', owner).order('item_key').range(offset, offset + pageSize - 1)
        if (error) throw error
        for (const row of data) revisions.set(row.item_key, row.revision)
        if (data.length < pageSize) return revisions
      }
    },
    async read(key, revision) {
      const { data, error } = await api.from('lira_account_items').select('payload')
        .eq('owner_id', owner).eq('item_key', key).eq('revision', revision).maybeSingle()
      if (error) throw error
      return data
    },
    async write(key, revision, payload) {
      const { data, error } = await api.rpc('lira_write_account_item', {
        p_owner: owner, p_key: key, p_revision: revision, p_payload: payload,
      })
      if (error) throw error
      return data
    },
  }
}

export type AccountSyncStatus =
  | 'starting'
  | 'signed-out'
  | 'verify-mfa'
  | 'choose-device-save'
  | 'pending'
  | 'syncing'
  | 'synced'
  | 'offline'
  | 'error'
  | 'other-account'

export interface AccountSyncState {
  email: string | null
  status: AccountSyncStatus
  recoveringPassword?: boolean
  pendingMfa?: PendingAccountMfa | null
  lastSync?: number
  activeDeviceSave: DeviceSaveMeta | null
  availableDeviceSaves: DeviceSaveOption[]
  loadingDeviceSaves?: boolean
}

export const useAccountSync = create<AccountSyncState>(() => ({
  email: null,
  status: 'starting',
  activeDeviceSave: null,
  availableDeviceSaves: [],
  loadingDeviceSaves: false,
}))

export interface AccountSyncRuntimeOptions {
  repositoryFactory?: (owner: string) => AccountRepository
}

let repositoryFactory: (owner: string) => AccountRepository = createSupabaseRepository
let started = false
let activeOwner: string | undefined
let timer: ReturnType<typeof setTimeout> | undefined
let inFlight: Promise<void> | undefined
let queued = false
let localChanges = 0
let sessionGeneration = 0
let restoringPreferencesDepth = 0
let syncPauseDepth = 0
let lastMetaRevisionsSignature: string | null = null

export function configureAccountSyncForTests(options: AccountSyncRuntimeOptions & {
  owner?: string
  email?: string | null
  reset?: boolean
  session?: Session | null
}) {
  if (options.reset) {
    clearTimeout(timer)
    timer = undefined
    inFlight = undefined
    queued = false
    localChanges = 0
    restoringPreferencesDepth = 0
    syncPauseDepth = 0
    lastMetaRevisionsSignature = null
    activeOwner = undefined
    sessionGeneration++
    repositoryFactory = createSupabaseRepository
    useAccountSync.setState({
      email: null,
      status: 'starting',
      recoveringPassword: false,
      pendingMfa: null,
      lastSync: undefined,
      activeDeviceSave: null,
      availableDeviceSaves: [],
      loadingDeviceSaves: false,
    })
  }
  if (options.repositoryFactory) {
    repositoryFactory = options.repositoryFactory
  }
  if ('owner' in options) {
    activeOwner = options.owner
    sessionGeneration++
    lastMetaRevisionsSignature = null
    useAccountSync.setState({
      email: options.email ?? (options.owner ? 'test@example.com' : null),
      status: options.owner ? 'pending' : 'signed-out',
      lastSync: undefined,
      activeDeviceSave: null,
      availableDeviceSaves: [],
      loadingDeviceSaves: false,
      pendingMfa: null,
      ...(options.owner ? {} : { recoveringPassword: false }),
    })
  }
  if ('session' in options) updateSession(options.session ?? null)
}

function scheduleSync(delay = 1_200) {
  if (!activeOwner || syncPauseDepth > 0) return
  const status = useAccountSync.getState().status
  if (status === 'other-account' || status === 'choose-device-save') return
  clearTimeout(timer)
  timer = setTimeout(() => { void syncAccountNow() }, delay)
}

function updateSession(session: Session | null) {
  const pendingMfa = session ? pendingAccountMfa(session) : null
  if (pendingMfa) {
    // The password/OTP session is not an authenticated Lira account yet.
    activeOwner = undefined
    sessionGeneration++
    lastMetaRevisionsSignature = null
    clearTimeout(timer)
    useAccountSync.setState({
      email: null,
      status: 'verify-mfa',
      pendingMfa,
      lastSync: undefined,
      activeDeviceSave: null,
      availableDeviceSaves: [],
      loadingDeviceSaves: false,
    })
    return
  }
  const owner = session?.user.id
  if (owner && owner === activeOwner) return
  activeOwner = owner
  sessionGeneration++
  lastMetaRevisionsSignature = null
  clearTimeout(timer)
  const stored = owner ? (() => {
    try {
      const meta = getMetadata()
      return meta && meta.owner === owner ? meta : null
    } catch {
      return null
    }
  })() : null
  useAccountSync.setState({
    email: session?.user.email ?? null,
    pendingMfa: null,
    status: owner ? 'pending' : 'signed-out',
    lastSync: stored?.lastSync,
    activeDeviceSave: stored?.deviceSave ?? null,
    availableDeviceSaves: stored?.deviceSave ? [stored.deviceSave] : [],
    loadingDeviceSaves: false,
    ...(owner ? {} : { recoveringPassword: false }),
  })
  if (owner) scheduleSync(0)
}

function bumpActiveDeviceSaveTimestamp(): void {
  if (!activeOwner || restoringPreferencesDepth > 0) return
  try {
    const metadata = getMetadata()
    if (!metadata || metadata.owner !== activeOwner || !metadata.deviceSave) return
    const nextUpdatedAt = Math.max(Date.now(), metadata.deviceSave.updatedAt + 1)
    const nextMeta: DeviceSaveMeta = { ...metadata.deviceSave, updatedAt: nextUpdatedAt }
    metadata.deviceSave = nextMeta
    writeMetadata(metadata)
    useAccountSync.setState(state => ({
      activeDeviceSave: nextMeta,
      availableDeviceSaves: upsertDeviceSaveOption(state.availableDeviceSaves, nextMeta),
    }))
  } catch {
    // Ignore storage read/write errors here; sync will surface them if storage is unavailable.
  }
}

export function startAccountSync(): void {
  if (started || !accountSyncAvailable) return
  started = true
  getAccountClient().auth.onAuthStateChange((event, session) => {
    if (event === 'PASSWORD_RECOVERY') useAccountSync.setState({ recoveringPassword: true })
    updateSession(session)
  })
  watchAccountData((scope) => {
    if (!activeOwner || restoringPreferencesDepth > 0) return
    const status = useAccountSync.getState().status
    if (status === 'other-account' || status === 'choose-device-save') return
    localChanges++
    if (scope === 'preferences') bumpActiveDeviceSaveTimestamp()
    if (status === 'synced') useAccountSync.setState({ status: 'pending' })
    scheduleSync()
  })
  window.addEventListener('online', () => {
    if (useAccountSync.getState().status !== 'choose-device-save') scheduleSync(0)
  })
  window.addEventListener('focus', () => {
    if (useAccountSync.getState().status !== 'choose-device-save') scheduleSync(0)
  })
  window.setInterval(() => {
    if (useAccountSync.getState().status !== 'choose-device-save') void syncAccountNow()
  }, refreshInterval)
}

async function runWithLock<T>(task: () => Promise<T>): Promise<T> {
  if (typeof navigator !== 'undefined' && navigator.locks) {
    return navigator.locks.request(metadataKey, task)
  }
  return task()
}

async function runExclusive<T>(task: () => Promise<T>): Promise<T> {
  while (inFlight) {
    try {
      await inFlight
    } catch {
      // Previous operation settled with error; proceed with our operation.
    }
  }
  let result!: T
  const current = (async () => {
    result = await runWithLock(task)
  })()
  inFlight = current
  try {
    await current
    return result
  } finally {
    if (inFlight === current) inFlight = undefined
    if (queued) {
      queued = false
      scheduleSync()
    }
  }
}

async function sync(owner: string, initialRemoteRevisions?: Map<string, string>): Promise<void> {
  const generation = sessionGeneration
  const isCurrent = () => activeOwner === owner && sessionGeneration === generation
  if (!isCurrent()) return
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    useAccountSync.setState({ status: 'offline', loadingDeviceSaves: false })
    return
  }
  const storage = getLocalStorage()
  if (!storage) throw new Error('Armazenamento local indisponível.')

  const previous = getMetadata()
  if (previous && previous.owner !== owner) {
    useAccountSync.setState({
      status: 'other-account',
      activeDeviceSave: null,
      availableDeviceSaves: [],
      loadingDeviceSaves: false,
    })
    return
  }

  const remote = repositoryFactory(owner)
  let metadata = previous

  if (!metadata?.deviceSave) {
    useAccountSync.setState({ status: 'syncing', loadingDeviceSaves: true, lastSync: metadata?.lastSync })
    const listed = await listRemoteDeviceSaves(remote, initialRemoteRevisions)
    if (!isCurrent()) return
    lastMetaRevisionsSignature = listed.metaRevisionsSignature

    const canAutoMigrateExistingInstall =
      Boolean(metadata && metadata.owner === owner) && listed.saves.every(save => save.isLegacy)

    if (listed.saves.length > 0 && !canAutoMigrateExistingInstall) {
      useAccountSync.setState({
        status: 'choose-device-save',
        activeDeviceSave: null,
        availableDeviceSaves: listed.saves,
        loadingDeviceSaves: false,
        lastSync: metadata?.lastSync,
      })
      return
    }

    const deviceSave = createDeviceSaveMeta()
    metadata = {
      owner,
      deviceSave,
      checkpoints: stripDeviceAndLegacyCheckpoints(metadata?.checkpoints ?? {}),
      lastSync: metadata?.lastSync,
    }
    writeMetadata(metadata)
    initialRemoteRevisions = listed.revisions
  }

  const boundMetadata: AccountSyncMetadata & { deviceSave: DeviceSaveMeta } = {
    ...metadata,
    deviceSave: metadata.deviceSave!,
  }
  const saveMetadata = () => writeMetadata(boundMetadata)

  const startingChanges = localChanges
  useAccountSync.setState(state => ({
    status: 'syncing',
    lastSync: boundMetadata.lastSync,
    activeDeviceSave: boundMetadata.deviceSave,
    availableDeviceSaves: upsertDeviceSaveOption(state.availableDeviceSaves, boundMetadata.deviceSave),
    loadingDeviceSaves: false,
  }))

  const revisions = initialRemoteRevisions ?? (await remote.list())
  if (!isCurrent()) return

  const remoteMetaSigBefore = computeDeviceMetaRevisionsSignature(revisions)
  const revisionsAfterSync = new Map(revisions)
  let activeDeviceSaveDeleted = false

  const binding: DeviceSaveBinding = {
    readMeta: () => boundMetadata.deviceSave,
    restoreMeta: (next) => {
      if (next === null) {
        activeDeviceSaveDeleted = true
        return false
      }
      boundMetadata.deviceSave = next
      saveMetadata()
      return true
    },
  }

  const localData = createLocalAccountData(binding, {
    onBeforeRestorePreferences: () => { restoringPreferencesDepth++ },
    onAfterRestorePreferences: () => { restoringPreferencesDepth = Math.max(0, restoringPreferencesDepth - 1) },
  })

  const complete = await reconcileAccount(
    localData,
    withCachedList(remote, revisions),
    boundMetadata.checkpoints,
    isCurrent,
    (key, checkpoint) => {
      boundMetadata.checkpoints[key] = checkpoint
      revisionsAfterSync.set(key, checkpoint.revision)
      saveMetadata()
    },
  )
  if (!isCurrent()) return

  if (activeDeviceSaveDeleted) {
    const resetMetadata: AccountSyncMetadata = {
      owner,
      checkpoints: stripDeviceAndLegacyCheckpoints(boundMetadata.checkpoints),
      lastSync: boundMetadata.lastSync,
    }
    writeMetadata(resetMetadata)
    const listed = await listRemoteDeviceSaves(remote)
    if (!isCurrent()) return
    lastMetaRevisionsSignature = listed.metaRevisionsSignature
    if (listed.saves.length > 0) {
      useAccountSync.setState({
        status: 'choose-device-save',
        activeDeviceSave: null,
        availableDeviceSaves: listed.saves,
        loadingDeviceSaves: false,
      })
      return
    }
    await sync(owner, listed.revisions)
    return
  }

  let availableSaves = upsertDeviceSaveOption(
    useAccountSync.getState().availableDeviceSaves,
    boundMetadata.deviceSave,
  )
  const shouldRefreshDeviceList =
    lastMetaRevisionsSignature === null || remoteMetaSigBefore !== lastMetaRevisionsSignature
  if (shouldRefreshDeviceList) {
    const listed = await listRemoteDeviceSaves(remote, revisionsAfterSync)
    if (!isCurrent()) return
    availableSaves = upsertDeviceSaveOption(listed.saves, boundMetadata.deviceSave)
  }
  lastMetaRevisionsSignature = computeDeviceMetaRevisionsSignature(revisionsAfterSync)

  if (!complete || localChanges !== startingChanges) {
    useAccountSync.setState({
      status: 'pending',
      activeDeviceSave: boundMetadata.deviceSave,
      availableDeviceSaves: availableSaves,
      loadingDeviceSaves: false,
    })
    return
  }

  boundMetadata.lastSync = Date.now()
  saveMetadata()
  useAccountSync.setState({
    status: 'synced',
    lastSync: boundMetadata.lastSync,
    activeDeviceSave: boundMetadata.deviceSave,
    availableDeviceSaves: availableSaves,
    loadingDeviceSaves: false,
  })
}

export async function syncAccountNow(): Promise<void> {
  const owner = activeOwner
  if (!owner || syncPauseDepth > 0 || useAccountSync.getState().recoveringPassword) return
  if (inFlight) {
    queued = true
    return inFlight
  }
  const current = (async () => {
    try {
      await runWithLock(() => sync(owner))
    } catch (error) {
      if (activeOwner === owner) {
        // A factor may have been enabled on another device after this session was cached.
        if (error && typeof error === 'object' && 'message' in error && error.message === 'lira_mfa_required') {
          try {
            const { data } = await getAccountClient().auth.refreshSession()
            if (data.session) updateSession(data.session)
          } catch { /* Preserve the local data; no sync can proceed without server approval. */ }
          if (activeOwner !== owner) return
        }
        useAccountSync.setState({
          status: typeof navigator !== 'undefined' && navigator.onLine === false ? 'offline' : 'error',
          loadingDeviceSaves: false,
        })
      }
    }
  })()
  inFlight = current
  try {
    await current
  } finally {
    if (inFlight === current) inFlight = undefined
    if (queued) {
      queued = false
      scheduleSync()
    }
  }
}

export async function createNewDeviceSave(name?: string): Promise<void> {
  const owner = activeOwner
  if (!owner || useAccountSync.getState().recoveringPassword) return
  const generation = sessionGeneration
  const isCurrent = () => activeOwner === owner && sessionGeneration === generation

  await runExclusive(async () => {
    try {
      if (!isCurrent()) return
      const previous = getMetadata()
      if (previous && previous.owner !== owner) {
        useAccountSync.setState({ status: 'other-account', loadingDeviceSaves: false })
        return
      }
      const deviceSave = createDeviceSaveMeta(sanitizeDeviceSaveName(name ?? ''))
      const metadata: AccountSyncMetadata = {
        owner,
        deviceSave,
        checkpoints: stripDeviceAndLegacyCheckpoints(previous?.checkpoints ?? {}),
        lastSync: previous?.lastSync,
      }
      writeMetadata(metadata)
      lastMetaRevisionsSignature = null
      await sync(owner)
    } catch {
      if (isCurrent()) {
        useAccountSync.setState({
          status: typeof navigator !== 'undefined' && navigator.onLine === false ? 'offline' : 'error',
          loadingDeviceSaves: false,
        })
      }
    }
  })
}

export async function selectExistingDeviceSave(saveId: string, customNameForLegacy?: string): Promise<void> {
  const owner = activeOwner
  if (!owner || useAccountSync.getState().recoveringPassword) return
  const generation = sessionGeneration
  const isCurrent = () => activeOwner === owner && sessionGeneration === generation

  await runExclusive(async () => {
    try {
      if (!isCurrent()) return
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        useAccountSync.setState({ status: 'offline', loadingDeviceSaves: false })
        return
      }
      const previous = getMetadata()
      if (previous && previous.owner !== owner) {
        useAccountSync.setState({ status: 'other-account', loadingDeviceSaves: false })
        return
      }
      useAccountSync.setState({ status: 'syncing', loadingDeviceSaves: true })
      const remote = repositoryFactory(owner)
      const revisions = await remote.list()
      if (!isCurrent()) return

      let deviceSave: DeviceSaveMeta
      if (saveId === LEGACY_DEVICE_SAVE_ID) {
        const legacyRev = revisions.get(LEGACY_PREFERENCES_KEY)
        if (!legacyRev) throw new Error('Save anterior não encontrado na conta.')
        const legacyEntry = await remote.read(LEGACY_PREFERENCES_KEY, legacyRev)
        if (!isCurrent()) return
        if (!legacyEntry || legacyEntry.payload === null) {
          throw new Error('Save anterior indisponível.')
        }
        restoringPreferencesDepth++
        try {
          restoreLocalPreferences(legacyEntry.payload)
        } finally {
          restoringPreferencesDepth = Math.max(0, restoringPreferencesDepth - 1)
        }
        deviceSave = createDeviceSaveMeta(sanitizeDeviceSaveName(customNameForLegacy ?? ''))
      } else {
        const metaKey = deviceMetaKey(saveId)
        const metaRev = revisions.get(metaKey)
        if (!metaRev) throw new Error('Save do dispositivo não encontrado na conta.')
        const metaEntry = await remote.read(metaKey, metaRev)
        if (!isCurrent()) return
        if (!metaEntry || metaEntry.payload === null) {
          throw new Error('Save do dispositivo foi removido.')
        }
        const parsed = deviceSaveMetaSchema.parse(metaEntry.payload)
        if (parsed.id !== saveId) throw new Error('Identificador do save inválido.')
        deviceSave = parsed
      }

      const metadata: AccountSyncMetadata = {
        owner,
        deviceSave,
        checkpoints: stripDeviceAndLegacyCheckpoints(previous?.checkpoints ?? {}),
        lastSync: previous?.lastSync,
      }
      writeMetadata(metadata)
      lastMetaRevisionsSignature = null
      await sync(owner, revisions)
    } catch {
      if (isCurrent()) {
        useAccountSync.setState({
          status: typeof navigator !== 'undefined' && navigator.onLine === false ? 'offline' : 'error',
          loadingDeviceSaves: false,
        })
      }
    }
  })
}

export async function renameActiveDeviceSave(newName: string): Promise<void> {
  const owner = activeOwner
  if (!owner || useAccountSync.getState().recoveringPassword) return
  const generation = sessionGeneration
  const isCurrent = () => activeOwner === owner && sessionGeneration === generation

  await runExclusive(async () => {
    try {
      if (!isCurrent()) return
      const metadata = getMetadata()
      if (!metadata || metadata.owner !== owner || !metadata.deviceSave) return
      const nextName = sanitizeDeviceSaveName(newName, metadata.deviceSave.name)
      if (nextName === metadata.deviceSave.name) return
      const nextMeta: DeviceSaveMeta = {
        ...metadata.deviceSave,
        name: nextName,
        updatedAt: Math.max(Date.now(), metadata.deviceSave.updatedAt + 1),
      }
      metadata.deviceSave = nextMeta
      writeMetadata(metadata)
      useAccountSync.setState(state => ({
        activeDeviceSave: nextMeta,
        availableDeviceSaves: upsertDeviceSaveOption(state.availableDeviceSaves, nextMeta),
      }))
      await sync(owner)
    } catch {
      if (isCurrent()) {
        useAccountSync.setState({
          status: typeof navigator !== 'undefined' && navigator.onLine === false ? 'offline' : 'error',
          loadingDeviceSaves: false,
        })
      }
    }
  })
}

export async function deleteDeviceSave(saveId: string): Promise<boolean> {
  const owner = activeOwner
  if (!owner || saveId === LEGACY_DEVICE_SAVE_ID) return false
  const generation = sessionGeneration
  const isCurrent = () => activeOwner === owner && sessionGeneration === generation

  return runExclusive(async () => {
    if (!isCurrent()) return false
    const metadata = getMetadata()
    if (metadata?.owner === owner && metadata.deviceSave?.id === saveId) return false
    useAccountSync.setState({ loadingDeviceSaves: true })
    try {
      const remote = repositoryFactory(owner)
      const deleted = await deleteRemoteDeviceSave(remote, saveId)
      if (!isCurrent()) return false
      if (deleted) {
        const listed = await listRemoteDeviceSaves(remote)
        if (!isCurrent()) return false
        lastMetaRevisionsSignature = listed.metaRevisionsSignature
        useAccountSync.setState(state => ({
          availableDeviceSaves: state.activeDeviceSave
            ? upsertDeviceSaveOption(listed.saves, state.activeDeviceSave)
            : listed.saves,
          loadingDeviceSaves: false,
        }))
      } else {
        useAccountSync.setState({ loadingDeviceSaves: false })
      }
      return deleted
    } catch {
      if (isCurrent()) useAccountSync.setState({ loadingDeviceSaves: false })
      return false
    }
  })
}

export async function refreshDeviceSaves(): Promise<void> {
  const owner = activeOwner
  if (!owner) return
  const generation = sessionGeneration
  const isCurrent = () => activeOwner === owner && sessionGeneration === generation

  await runExclusive(async () => {
    if (!isCurrent()) return
    useAccountSync.setState({ loadingDeviceSaves: true })
    try {
      const remote = repositoryFactory(owner)
      const listed = await listRemoteDeviceSaves(remote)
      if (!isCurrent()) return
      lastMetaRevisionsSignature = listed.metaRevisionsSignature
      useAccountSync.setState(state => ({
        availableDeviceSaves: state.activeDeviceSave
          ? upsertDeviceSaveOption(listed.saves, state.activeDeviceSave)
          : listed.saves,
        loadingDeviceSaves: false,
      }))
    } catch {
      if (isCurrent()) useAccountSync.setState({ loadingDeviceSaves: false })
    }
  })
}

/** Id da conta logada (auth.uid), ou null sem login. */
export function getAccountOwnerId(): string | null {
  return activeOwner ?? null
}

/**
 * Pausa o sync automático até a função retornada ser chamada. Usado
 * pelo mercado: entre o flush, a RPC (que mexe nos itens no servidor)
 * e o pull, nenhum sync pode rodar — senão o reconcile enxergaria
 * mudança local e remota e sobrescreveria o servidor com o estado
 * velho, desfazendo a compra/venda.
 */
export function pauseAccountSync(): () => void {
  syncPauseDepth += 1
  clearTimeout(timer)
  let resumed = false
  return () => {
    if (resumed) return
    resumed = true
    syncPauseDepth = Math.max(0, syncPauseDepth - 1)
    if (syncPauseDepth === 0) scheduleSync()
  }
}

/**
 * Sincroniza agora e espera o estado local estar todo na conta
 * (status 'synced'). Retorna false sem login, offline ou em erro —
 * quem chama (mercado) não deve seguir para a RPC nesse caso.
 */
export async function flushAccountSync(maxAttempts = 6): Promise<boolean> {
  if (!activeOwner || syncPauseDepth > 0) return false
  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    await syncAccountNow()
    const status = useAccountSync.getState().status
    if (status === 'synced') return true
    if (status !== 'pending' && status !== 'syncing' && status !== 'starting') return false
  }
  return useAccountSync.getState().status === 'synced'
}

/**
 * Baixa itens específicos da conta e restaura por cima do local,
 * atualizando os checkpoints — o servidor é a verdade depois de uma
 * RPC do mercado ter debitado/creditado Bits ou movido uma carta.
 * Roda mesmo com o sync pausado (é o passo final da operação).
 */
export async function pullAccountItems(keys: string[]): Promise<boolean> {
  const owner = activeOwner
  if (!owner) return false
  const generation = sessionGeneration
  const isCurrent = () => activeOwner === owner && sessionGeneration === generation

  return runExclusive(async () => {
    if (!isCurrent()) return false
    const metadata = getMetadata()
    if (!metadata || metadata.owner !== owner || !metadata.deviceSave) return false
    const remote = repositoryFactory(owner)
    const revisions = await remote.list()
    if (!isCurrent()) return false

    const binding: DeviceSaveBinding = {
      readMeta: () => metadata.deviceSave!,
      restoreMeta: (next) => {
        if (next === null) return false
        metadata.deviceSave = next
        writeMetadata(metadata)
        return true
      },
    }
    const localData = createLocalAccountData(binding)

    for (const key of keys) {
      const revision = revisions.get(key)
      if (!revision) continue
      const entry = await remote.read(key, revision)
      if (!isCurrent()) return false
      if (!entry) return false
      const restored = await localData.restore(key, entry.payload, isCurrent)
      if (!restored || !isCurrent()) return false
      const digest = await accountItemDigest(await localData.read(key))
      metadata.checkpoints[key] = { digest, revision }
      writeMetadata(metadata)
    }
    return true
  })
}
