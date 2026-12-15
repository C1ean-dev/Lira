export type AccountItem = object | null
type Checkpoint = { digest: string; revision: string }
export type Checkpoints = Record<string, Checkpoint>

export interface AccountData {
  keys(): string[]
  read(key: string): Promise<AccountItem>
  restore(key: string, item: AccountItem, unchanged: () => boolean): Promise<boolean>
  supports(key: string): boolean
  preserveConflict?(key: string, item: NonNullable<AccountItem>, digest: string, unchanged: () => boolean): Promise<boolean>
}

export interface AccountRepository {
  list(): Promise<Map<string, string>>
  read(key: string, revision: string): Promise<{ payload: AccountItem } | null>
  write(key: string, revision: string | null, payload: AccountItem): Promise<string | null>
}

const deletedDigest = 'deleted'
const fingerprints = new WeakMap<NonNullable<AccountItem>, Promise<string>>()

/** Digest estável de um item da conta (mesmo usado nos checkpoints). */
export async function accountItemDigest(item: AccountItem): Promise<string> {
  return fingerprint(item)
}

async function fingerprint(item: AccountItem): Promise<string> {
  if (item === null) return deletedDigest
  const existing = fingerprints.get(item)
  if (existing) return existing
  const bytes = new TextEncoder().encode(JSON.stringify(item))
  const pending = crypto.subtle.digest('SHA-256', bytes).then(hash =>
    Array.from(new Uint8Array(hash), byte => byte.toString(16).padStart(2, '0')).join(''),
  )
  fingerprints.set(item, pending)
  return pending
}

export async function reconcileAccount(
  local: AccountData,
  remote: AccountRepository,
  checkpoints: Checkpoints,
  isCurrent: () => boolean,
  record: (key: string, checkpoint: Checkpoint) => void,
): Promise<boolean> {
  const revisions = await remote.list()
  let complete = true

  for (const key of new Set([...local.keys(), ...revisions.keys(), ...Object.keys(checkpoints)])) {
    if (!isCurrent()) return false
    if (!local.supports(key)) continue
    const checkpoint = Object.prototype.hasOwnProperty.call(checkpoints, key) ? checkpoints[key] : undefined
    const revision = revisions.get(key)
    const item = await local.read(key)
    const digest = await fingerprint(item)
    if (!isCurrent()) return false

    const changedInBothPlaces = checkpoint && checkpoint.digest !== digest && checkpoint.revision !== revision
    const spaceConflict = key.startsWith('space:') && changedInBothPlaces
    // On the first sync, adopt items already saved in the account.
    if (revision && (!checkpoint || checkpoint.digest === digest || spaceConflict)) {
      if (checkpoint?.revision === revision) continue
      const entry = await remote.read(key, revision)
      if (!isCurrent()) return false
      if (!entry || await fingerprint(await local.read(key)) !== digest || !isCurrent()) {
        complete = false
        continue
      }
      if (spaceConflict && item && local.preserveConflict && !await local.preserveConflict(key, item, digest, isCurrent)) {
        complete = false
        continue
      }
      if (!isCurrent() || (spaceConflict && await fingerprint(await local.read(key)) !== digest)) {
        complete = false
        continue
      }
      const restored = await local.restore(key, entry.payload, isCurrent)
      if (!restored) {
        complete = false
        continue
      }
      const restoredDigest = await fingerprint(await local.read(key))
      if (!isCurrent()) return false
      record(key, { digest: restoredDigest, revision })
    } else if (item !== null || (revision && checkpoint?.digest !== deletedDigest)) {
      const savedRevision = await remote.write(key, revision ?? null, item)
      if (!isCurrent()) return false
      if (!savedRevision) {
        complete = false
        continue
      }
      record(key, { digest, revision: savedRevision })
    }
  }

  return complete
}
