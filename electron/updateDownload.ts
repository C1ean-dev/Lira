// Join before cleanup or file checks: another caller must never delete an active .tmp.
export function singleFlightDownload(work: (url: string, version?: string) => Promise<boolean>) {
  let active: Promise<boolean> | null = null
  return (url: string, version?: string): Promise<boolean> => {
    if (active) return active
    const pending = work(url, version)
    active = pending
    return pending.finally(() => { if (active === pending) active = null })
  }
}

export interface UpdateProgressPayload {
  percent: number
  downloaded: number
  total: number
}

export function createThrottledProgressEmitter(
  emit: (payload: UpdateProgressPayload) => void,
  options?: { minIntervalMs?: number; now?: () => number },
): (percent: number, downloaded: number, total: number) => void {
  const minIntervalMs = options?.minIntervalMs ?? 150
  const now = options?.now ?? (() => Date.now())
  let lastEmitAt = -Infinity
  let lastPercent = -1
  let lastDownloaded = -1
  let lastTotal = -1

  return (percent: number, downloaded: number, total: number) => {
    const t = now()
    const isFirst = lastEmitAt === -Infinity
    const isTerminal = percent >= 100
    const isReset = percent < lastPercent
    const isDuplicate = percent === lastPercent && downloaded === lastDownloaded && total === lastTotal

    if (!isFirst && !isTerminal && !isReset) {
      if (isDuplicate) return
      if (t - lastEmitAt < minIntervalMs) return
    }

    lastEmitAt = t
    lastPercent = percent
    lastDownloaded = downloaded
    lastTotal = total
    emit({ percent, downloaded, total })
  }
}

export interface UpdateDownloadGate {
  readonly paused: boolean
  pause(maxDurationMs?: number): void
  resume(): void
  waitIfPaused(): Promise<void>
  subscribe(listener: (paused: boolean) => void): () => void
}

/**
 * Coordinates temporary pausing of background update downloads (e.g. while entering a room)
 * with a safety auto-resume timeout so downloads cannot remain paused indefinitely.
 */
export function createUpdateDownloadGate(options?: { defaultMaxPauseMs?: number }): UpdateDownloadGate {
  const defaultMaxPauseMs = options?.defaultMaxPauseMs ?? 15_000
  let paused = false
  let autoResumeTimer: ReturnType<typeof setTimeout> | null = null
  const waiters: Array<() => void> = []
  const listeners = new Set<(paused: boolean) => void>()

  const clearAutoResumeTimer = () => {
    if (autoResumeTimer) {
      clearTimeout(autoResumeTimer)
      autoResumeTimer = null
    }
  }

  const notify = (nextPaused: boolean) => {
    for (const listener of listeners) {
      try {
        listener(nextPaused)
      } catch {}
    }
  }

  const resume = () => {
    clearAutoResumeTimer()
    if (!paused) return
    paused = false
    const pending = waiters.splice(0)
    for (const resolve of pending) {
      resolve()
    }
    notify(false)
  }

  const pause = (maxDurationMs?: number) => {
    clearAutoResumeTimer()
    const timeoutMs = maxDurationMs ?? defaultMaxPauseMs
    if (Number.isFinite(timeoutMs) && timeoutMs > 0) {
      autoResumeTimer = setTimeout(() => {
        autoResumeTimer = null
        resume()
      }, timeoutMs)
      autoResumeTimer.unref?.()
    }
    if (paused) return
    paused = true
    notify(true)
  }

  const waitIfPaused = (): Promise<void> => {
    if (!paused) return Promise.resolve()
    return new Promise<void>((resolve) => {
      waiters.push(resolve)
    })
  }

  const subscribe = (listener: (paused: boolean) => void): (() => void) => {
    listeners.add(listener)
    return () => {
      listeners.delete(listener)
    }
  }

  return {
    get paused() {
      return paused
    },
    pause,
    resume,
    waitIfPaused,
    subscribe,
  }
}
