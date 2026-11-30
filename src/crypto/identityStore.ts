import {
  computeKeyFingerprint,
  exportPublicKeyB64,
  generateIdentityKeyPair,
} from './primitives'
import { useSecurityStore } from '../store/useSecurityStore'
import { readStoredKey, storeKeyIfMissing } from './keyDatabase'

export interface LocalIdentity {
  publicKey: CryptoKey
  privateKey: CryptoKey
  publicKeyB64: string
  fingerprint: string
}

const DB_NAME = 'lira-e2ee-identity-v1'
const KEY_ID = 'local-identity'

let cachedIdentity: LocalIdentity | null = null
let pendingLoad: Promise<LocalIdentity> | null = null

function decodeIdentity(value: unknown): LocalIdentity | null {
  if (!value || typeof value !== 'object') return null
  const identity = value as Partial<LocalIdentity>
  if (!identity.publicKey || !identity.privateKey || typeof identity.publicKeyB64 !== 'string'
    || typeof identity.fingerprint !== 'string') return null
  return identity as LocalIdentity
}

export async function createEphemeralIdentityForTests(): Promise<LocalIdentity> {
  const pair = await generateIdentityKeyPair()
  const publicKeyB64 = await exportPublicKeyB64(pair.publicKey)
  const fingerprint = await computeKeyFingerprint(publicKeyB64)
  return {
    publicKey: pair.publicKey,
    privateKey: pair.privateKey,
    publicKeyB64,
    fingerprint,
  }
}

export async function getLocalIdentity(): Promise<LocalIdentity> {
  if (cachedIdentity) return cachedIdentity
  if (pendingLoad) return pendingLoad

  pendingLoad = (async () => {
    const stored = decodeIdentity(await readStoredKey(DB_NAME, KEY_ID))
    if (stored) {
      cachedIdentity = stored
    } else {
      const created = await createEphemeralIdentityForTests()
      cachedIdentity = await storeKeyIfMissing(DB_NAME, KEY_ID, created, decodeIdentity) ?? created
    }
    try {
      useSecurityStore.getState().setLocalIdentity(cachedIdentity.publicKeyB64, cachedIdentity.fingerprint)
    } catch {}
    return cachedIdentity
  })().finally(() => {
    pendingLoad = null
  })

  return pendingLoad
}

export function getCachedLocalIdentity(): LocalIdentity | null {
  return cachedIdentity
}

export function resetLocalIdentityForTests(): void {
  cachedIdentity = null
  pendingLoad = null
}
