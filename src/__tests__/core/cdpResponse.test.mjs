import { describe, expect, it, vi } from 'vitest'
import { settleCdpResponse } from '../../../scripts/cdp-response.mjs'

describe('CDP response validation', () => {
  it('settles a known safe request exactly once', () => {
    const callback = vi.fn()
    const pending = new Map([[1, callback]])
    const response = '{"id":1,"result":{"value":42}}'
    settleCdpResponse(response, pending)
    settleCdpResponse(response, pending)
    expect(callback).toHaveBeenCalledExactlyOnceWith({ id: 1, result: { value: 42 } })
    expect(pending.size).toBe(0)
  })

  it('ignores malformed, unsolicited and nonnumeric responses without removing valid requests', () => {
    const callback = vi.fn()
    const pending = new Map([[1, callback], [2, null]])
    for (const data of [null, '{', 'null', '[]', 'true', '{}', '{"id":"1"}', '{"id":-1}', '{"id":0}', '{"id":1.5}', '{"id":9007199254740992}', '{"id":2}', '{"id":99}', '{"method":"Page.event"}']) {
      expect(() => settleCdpResponse(data, pending)).not.toThrow()
    }
    expect(callback).not.toHaveBeenCalled()
    expect(pending.has(1)).toBe(true)
  })
})
