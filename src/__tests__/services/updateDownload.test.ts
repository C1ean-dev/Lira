import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  createThrottledProgressEmitter,
  createUpdateDownloadGate,
  createVerifiedReleaseRegistry,
  normalizeReleaseVersion,
  singleFlightDownload,
} from '../../../electron/updateDownload'

afterEach(() => {
  vi.useRealTimers()
})

describe('update download concurrency', () => {
  it('joins an active download before a second attempt can clean its temporary file', async () => {
    let finish!: (ok: boolean) => void
    const cleanup = vi.fn()
    const run = singleFlightDownload(async () => { cleanup(); return new Promise<boolean>(resolve => { finish = resolve }) })
    const first = run('url', '1.2')
    const second = run('url', '1.2')
    expect(cleanup).toHaveBeenCalledOnce()
    finish(true)
    expect(await first).toBe(true)
    expect(await second).toBe(true)
    const retry = run('url', '1.2')
    expect(cleanup).toHaveBeenCalledTimes(2)
    finish(false)
    expect(await retry).toBe(false)
  })
})

describe('createThrottledProgressEmitter', () => {
  it('suppresses rapid intermediate updates, skips duplicates, and flushes resets and completion', () => {
    let clock = 1000
    const emitted: Array<{ percent: number; downloaded: number; total: number }> = []
    const emit = createThrottledProgressEmitter((p) => emitted.push(p), {
      minIntervalMs: 150,
      now: () => clock,
    })

    // First call emits immediately
    emit(0, 0, 1000)
    // Within 150ms: suppressed
    clock += 20
    emit(10, 100, 1000)
    clock += 50
    emit(25, 250, 1000)
    expect(emitted).toHaveLength(1)

    // After interval elapses: emits latest
    clock += 100 // total 170ms since first
    emit(30, 300, 1000)
    expect(emitted).toEqual([
      { percent: 0, downloaded: 0, total: 1000 },
      { percent: 30, downloaded: 300, total: 1000 },
    ])

    // Identical payload after interval: skipped
    clock += 200
    emit(30, 300, 1000)
    expect(emitted).toHaveLength(2)

    // Reset (percent < lastPercent) emits immediately even within interval
    clock += 10
    emit(5, 50, 1000)
    expect(emitted).toHaveLength(3)
    expect(emitted[2]).toEqual({ percent: 5, downloaded: 50, total: 1000 })

    // Terminal (>= 100) emits immediately even within interval
    clock += 5
    emit(100, 1000, 1000)
    expect(emitted).toHaveLength(4)
    expect(emitted[3]).toEqual({ percent: 100, downloaded: 1000, total: 1000 })
  })
})

describe('createUpdateDownloadGate', () => {
  it('pauses waitIfPaused until resumed, notifies subscribers, and fast-paths when unpaused', async () => {
    const gate = createUpdateDownloadGate()
    const events: boolean[] = []
    const unsub = gate.subscribe((paused) => events.push(paused))

    expect(gate.paused).toBe(false)
    await expect(gate.waitIfPaused()).resolves.toBeUndefined()

    gate.pause(5000)
    expect(gate.paused).toBe(true)
    expect(events).toEqual([true])

    let unblocked = false
    const waiting = gate.waitIfPaused().then(() => { unblocked = true })
    await Promise.resolve()
    expect(unblocked).toBe(false)

    gate.resume()
    await waiting
    expect(unblocked).toBe(true)
    expect(gate.paused).toBe(false)
    expect(events).toEqual([true, false])

    unsub()
  })

  it('auto-resumes after maxDurationMs safety timeout', async () => {
    vi.useFakeTimers()
    const gate = createUpdateDownloadGate({ defaultMaxPauseMs: 500 })
    gate.pause()
    expect(gate.paused).toBe(true)

    let unblocked = false
    const waiting = gate.waitIfPaused().then(() => { unblocked = true })
    await vi.advanceTimersByTimeAsync(499)
    expect(gate.paused).toBe(true)
    expect(unblocked).toBe(false)

    await vi.advanceTimersByTimeAsync(1)
    await waiting
    expect(gate.paused).toBe(false)
    expect(unblocked).toBe(true)
  })
})

describe('createVerifiedReleaseRegistry', () => {
  const v295 = { latestVersion: 'v1.1.295', downloadUrl: 'https://example.com/1.1.295.exe' }
  const v296 = { latestVersion: 'v1.1.296', downloadUrl: 'https://example.com/1.1.296.exe' }

  it('normalizes semantic release versions', () => {
    expect(normalizeReleaseVersion('v1.1.295')).toBe('1.1.295')
    expect(normalizeReleaseVersion('1.1.296')).toBe('1.1.296')
    expect(normalizeReleaseVersion('invalid')).toBeNull()
    expect(normalizeReleaseVersion(undefined)).toBeNull()
  })

  it('tracks sequential verified releases without invalidating the previously ready version until pruned', () => {
    const registry = createVerifiedReleaseRegistry<typeof v295>()

    registry.record(v295)
    expect(registry.latest).toEqual(v295)
    expect(registry.matchesLatest('v1.1.295')).toBe(true)
    expect(registry.matchesLatest('1.1.295')).toBe(true)
    expect(registry.matchesLatest(undefined)).toBe(true)

    registry.record(v296)
    expect(registry.latest).toEqual(v296)
    expect(registry.matchesLatest('v1.1.296')).toBe(true)
    expect(registry.matchesLatest('v1.1.295')).toBe(false)
    expect(registry.resolve('v1.1.296')).toEqual(v296)
    expect(registry.resolve('v1.1.295')).toEqual(v295)
    expect(registry.resolve(undefined)).toEqual(v296)

    registry.keepOnlyLatest()
    expect(registry.resolve('v1.1.295')).toBeNull()
    expect(registry.resolve('v1.1.296')).toEqual(v296)

    registry.clear()
    expect(registry.latest).toBeNull()
    expect(registry.resolve('v1.1.296')).toBeNull()
  })
})
