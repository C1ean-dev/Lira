import { expect, it, vi } from 'vitest'
import { PairwiseRatchetManager } from '../../crypto/ratchet'

it('uses Web Crypto for a new session ID and preserves supplied IDs', () => {
  const manager = new PairwiseRatchetManager()
  const key = new Uint8Array(32)
  const random = vi.spyOn(globalThis.crypto, 'getRandomValues')
  try {
    manager.initSession('existing', key, key, 'existing-session')
    expect(random).not.toHaveBeenCalled()
    manager.initSession('new', key, key)
    expect(random).toHaveBeenCalledTimes(1)
    expect(random.mock.calls[0][0]).toBeInstanceOf(Uint8Array)
    expect(random.mock.calls[0][0]?.byteLength).toBe(8)
    expect(manager.hasSession('new')).toBe(true)
  } finally {
    random.mockRestore()
  }
})
