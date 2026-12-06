import { afterEach, describe, expect, it, vi } from 'vitest'
import { createMeteredTurnClient, DEFAULT_METERED_TURN_CREDENTIALS_URL } from '../../p2p/meteredTurn'

const meteredServers = [
  {
    urls: [
      'turn:global.relay.metered.ca:80',
      'turn:global.relay.metered.ca:80?transport=tcp',
      'turn:global.relay.metered.ca:443',
      'turns:global.relay.metered.ca:443?transport=tcp',
    ],
    username: 'ephemeral-metered-user',
    credential: 'ephemeral-metered-pass',
  },
]

afterEach(() => { vi.useRealTimers() })

describe('Metered temporary TURN credentials', () => {
  it('points default endpoint at /turn/metered-credentials', () => {
    expect(DEFAULT_METERED_TURN_CREDENTIALS_URL).toBe('https://p01--lira--tj9yvq5j5cgs.code.run/turn/metered-credentials')
  })

  it('deduplicates concurrent requests, caches in memory and renews before expiry', async () => {
    let now = 1000
    const fetcher = vi.fn(async () => ({ ok: true, json: async () => ({ iceServers: meteredServers, expiresAt: now + 3600000 }) }))
    const client = createMeteredTurnClient('https://backend.example/turn/metered-credentials', fetcher as any, () => now)
    const [a, b] = await Promise.all([client(), client()])
    expect(a).toEqual(meteredServers)
    expect(b).toEqual(a)
    await client()
    expect(fetcher).toHaveBeenCalledTimes(1)
    expect(fetcher.mock.calls[0]).toEqual([
      'https://backend.example/turn/metered-credentials',
      expect.objectContaining({ cache: 'no-store', credentials: 'omit', signal: expect.any(AbortSignal) }),
    ])
    now += 3600000 - 30000
    await client()
    expect(fetcher).toHaveBeenCalledTimes(2)
  })

  it('returns empty servers on failure and enforces retry cooldown', async () => {
    vi.useFakeTimers()
    const fetcher = vi.fn(async () => ({ ok: false, status: 503 }))
    const client = createMeteredTurnClient('/turn/metered-credentials', fetcher as any)
    expect(await client()).toEqual([])
    expect(await client()).toEqual([])
    expect(fetcher).toHaveBeenCalledTimes(1)
    await vi.advanceTimersByTimeAsync(30000)
    await client()
    expect(fetcher).toHaveBeenCalledTimes(2)
  })
})
