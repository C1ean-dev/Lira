import 'fake-indexeddb/auto'
import { deleteDB, openDB } from 'idb'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { writeIndexedDBAtlas } from '../../assets/atlasStorage'
import { createEphemeralIdentityForTests, getLocalIdentity, resetLocalIdentityForTests } from '../../crypto/identityStore'
import { decryptDmPayload, encryptDmPayload, resetDmStorageCryptoForTests } from '../../crypto/dmStorageCrypto'

const atlasDb = 'lira-atlases'
const identityDb = 'lira-e2ee-identity-v1'
const dmDb = 'lira-e2ee-dm-storage-v1'

afterEach(async () => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  resetDmStorageCryptoForTests()
  resetLocalIdentityForTests()
  await Promise.all([atlasDb, identityDb, dmDb].map(name => deleteDB(name)))
})

async function openLegacyDb(name: string, store: string) {
  return openDB(name, 1, { upgrade(db) { db.createObjectStore(store) } })
}

describe('existing atlas and key databases', () => {
  it('updates the legacy atlas record only after XML and PNG commit together', async () => {
    const db = await openLegacyDb(atlasDb, 'atlases')
    try {
      await db.put('atlases', { xml: 'old', png: new Blob(['old'], { type: 'image/png' }) }, 'library')
      await writeIndexedDBAtlas({ xml: 'new', png: 'data:image/png;base64,bmV3' })
      const record = await db.get('atlases', 'library')
      expect(record.xml).toBe('new')
      expect(record.png.type).toBe('image/png')
      expect(await record.png.text()).toBe('new')
    } finally { db.close() }
  })

  it('loads a legacy identity and reuses an IndexedDB DM key after resetting the cache', async () => {
    const identity = await createEphemeralIdentityForTests()
    const db = await openLegacyDb(identityDb, 'keys')
    try { await db.put('keys', identity, 'local-identity') }
    finally { db.close() }
    expect(await getLocalIdentity()).toMatchObject({ publicKeyB64: identity.publicKeyB64, fingerprint: identity.fingerprint })

    const dm = await openLegacyDb(dmDb, 'keys')
    const key = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt'])
    try { await dm.put('keys', key, 'dm-rest-key') }
    finally { dm.close() }
    const payload = await encryptDmPayload('mensagens antigas')
    resetDmStorageCryptoForTests()
    await expect(decryptDmPayload(payload)).resolves.toBe('mensagens antigas')
  })

  it('keeps an existing localStorage DM key when IndexedDB becomes available again', async () => {
    const items = new Map<string, string>()
    vi.stubGlobal('localStorage', { getItem: (key: string) => items.get(key) ?? null, setItem: (key: string, value: string) => items.set(key, value) })
    const original = globalThis.indexedDB
    vi.stubGlobal('indexedDB', undefined)
    const payload = await encryptDmPayload('mensagens do fallback')

    vi.stubGlobal('indexedDB', original)
    resetDmStorageCryptoForTests()
    await expect(decryptDmPayload(payload)).resolves.toBe('mensagens do fallback')
  })
})
