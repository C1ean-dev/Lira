import { createClient, type Session } from '@supabase/supabase-js'
import { create } from 'zustand'
import { z } from 'zod'
import { getLocalStorage } from '../../store/persistedState'
import { localAccountData, watchAccountData } from './localData'
import { reconcileAccount, type AccountItem, type AccountRepository } from './reconcile'

const databaseUrl = import.meta.env.VITE_SUPABASE_URL?.trim()
const publicKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim()
const metadataKey = 'lira_account_sync_v1'
const pageSize = 100
const refreshInterval = 45_000

function getServerUrl(): string | undefined {
  if (!databaseUrl || !publicKey?.startsWith('sb_publishable_')) return undefined
  try {
    const url = new URL(databaseUrl)
    if (url.protocol === 'https:' || (url.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(url.hostname))) return url.origin
  } catch { /* An invalid URL disables account sync. */ }
}

const serverUrl = getServerUrl()
export const accountSyncAvailable = !!serverUrl
type Database = {
  public: {
    Tables: {
      lira_account_items: {
        Row: { owner_id: string; item_key: string; revision: string; payload: AccountItem }
        Insert: { owner_id: string; item_key: string; payload: AccountItem }
        Update: { revision?: string; payload?: AccountItem }
        Relationships: []
      }
    }
    Views: Record<never, never>
    Functions: {
      lira_write_account_item: {
        Args: { p_owner: string; p_key: string; p_revision: string | null; p_payload: AccountItem }
        Returns: string | null
      }
    }
  }
}
let client: ReturnType<typeof createClient<Database>> | undefined

export function getAccountClient() {
  if (!serverUrl || !publicKey) throw new Error('Sincronização de contas indisponível nesta versão.')
  client ??= createClient<Database>(serverUrl, publicKey, {
    auth: { detectSessionInUrl: false },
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
  checkpoints: z.record(z.string(), z.object({ digest: z.string(), revision: z.uuid() })),
  lastSync: z.number().optional(),
})

function getMetadata(): z.infer<typeof metadataSchema> | null {
  const raw = getLocalStorage()?.getItem(metadataKey)
  return raw ? metadataSchema.parse(JSON.parse(raw)) : null
}

function accountRepository(owner: string): AccountRepository {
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

interface AccountSyncState {
  email: string | null
  status: 'starting' | 'signed-out' | 'pending' | 'syncing' | 'synced' | 'offline' | 'error' | 'other-account'
  recoveringPassword?: boolean
  lastSync?: number
}

export const useAccountSync = create<AccountSyncState>(() => ({ email: null, status: 'starting' }))

let started = false
let activeOwner: string | undefined
let timer: ReturnType<typeof setTimeout> | undefined
let inFlight: Promise<void> | undefined
let queued = false
let localChanges = 0
let sessionGeneration = 0

function scheduleSync(delay = 1_200) {
  if (!activeOwner) return
  clearTimeout(timer)
  timer = setTimeout(() => { void syncAccountNow() }, delay)
}

function updateSession(session: Session | null) {
  const owner = session?.user.id
  if (owner && owner === activeOwner) return
  activeOwner = owner
  sessionGeneration++
  clearTimeout(timer)
  useAccountSync.setState({ email: session?.user.email ?? null, status: owner ? 'pending' : 'signed-out', lastSync: undefined,
    ...(owner ? {} : { recoveringPassword: false }),
  })
  if (owner) scheduleSync(0)
}

export function startAccountSync(): void {
  if (started || !accountSyncAvailable) return
  started = true
  getAccountClient().auth.onAuthStateChange((event, session) => {
    if (event === 'PASSWORD_RECOVERY') useAccountSync.setState({ recoveringPassword: true })
    updateSession(session)
  })
  watchAccountData(() => {
    if (!activeOwner || useAccountSync.getState().status === 'other-account') return
    localChanges++
    if (useAccountSync.getState().status === 'synced') useAccountSync.setState({ status: 'pending' })
    scheduleSync()
  })
  window.addEventListener('online', () => scheduleSync(0))
  window.addEventListener('focus', () => scheduleSync(0))
  window.setInterval(() => { void syncAccountNow() }, refreshInterval)
}

async function sync(owner: string) {
  const generation = sessionGeneration
  const isCurrent = () => activeOwner === owner && sessionGeneration === generation
  if (!isCurrent()) return
  if (navigator.onLine === false) {
    useAccountSync.setState({ status: 'offline' })
    return
  }
  const storage = getLocalStorage()
  if (!storage) throw new Error('Armazenamento local indisponível.')
  const previous = getMetadata()
  if (previous && previous.owner !== owner) {
    useAccountSync.setState({ status: 'other-account' })
    return
  }
  const metadata = previous ?? { owner, checkpoints: {} }
  const saveMetadata = () => storage.setItem(metadataKey, JSON.stringify(metadata))
  // Bind the local workspace before exchanging data, even if the first sync fails partway.
  if (!previous) saveMetadata()
  const startingChanges = localChanges
  useAccountSync.setState({ status: 'syncing', lastSync: metadata.lastSync })
  const complete = await reconcileAccount(localAccountData, accountRepository(owner), metadata.checkpoints, isCurrent, (key, checkpoint) => {
    metadata.checkpoints[key] = checkpoint
    saveMetadata()
  })
  if (!isCurrent()) return
  if (!complete || localChanges !== startingChanges) {
    useAccountSync.setState({ status: 'pending' })
    return
  }
  metadata.lastSync = Date.now()
  saveMetadata()
  useAccountSync.setState({ status: 'synced', lastSync: metadata.lastSync })
}

export async function syncAccountNow(): Promise<void> {
  const owner = activeOwner
  if (!owner || useAccountSync.getState().recoveringPassword) return
  if (inFlight) {
    queued = true
    return inFlight
  }
  inFlight = (async () => {
    try {
      if (navigator.locks) await navigator.locks.request(metadataKey, () => sync(owner))
      else await sync(owner)
    } catch {
      if (activeOwner === owner) useAccountSync.setState({ status: navigator.onLine === false ? 'offline' : 'error' })
    }
  })()
  try {
    await inFlight
  } finally {
    inFlight = undefined
    if (queued) {
      queued = false
      scheduleSync()
    }
  }
}
