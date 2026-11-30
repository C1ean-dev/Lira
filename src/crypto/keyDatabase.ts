import { openDB, type DBSchema, type IDBPDatabase } from 'idb'

interface KeyDatabase extends DBSchema {
  keys: { key: string; value: unknown }
}

async function withKeyDatabase<T>(name: string, operation: (db: IDBPDatabase<KeyDatabase>) => Promise<T>): Promise<T | null> {
  if (typeof globalThis.indexedDB === 'undefined') return null
  try {
    const db = await openDB<KeyDatabase>(name, 1, {
      upgrade(database) { database.createObjectStore('keys') },
    })
    try { return await operation(db) }
    finally { db.close() }
  } catch {
    return null
  }
}

export function readStoredKey(name: string, id: string): Promise<unknown> {
  return withKeyDatabase(name, db => db.get('keys', id))
}

export function storeKeyIfMissing<T>(name: string, id: string, key: T, decode: (value: unknown) => T | null): Promise<T | null> {
  return withKeyDatabase(name, async db => {
    const tx = db.transaction('keys', 'readwrite')
    const selected = tx.store.get(id).then(async value => {
      const existing = decode(value)
      if (existing) return existing
      await tx.store.put(key, id)
      return key
    })
    const [stored] = await Promise.all([selected, tx.done])
    return stored
  })
}
