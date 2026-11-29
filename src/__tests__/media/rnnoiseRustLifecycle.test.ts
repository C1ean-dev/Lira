import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { RnnoiseRustProcessor } from '../../media/RnnoiseRustProcessor'
import { MediaManager } from '../../media/MediaManager'
import { PeerManager } from '../../p2p/PeerManager'
import { useMediaStore } from '../../store/useMediaStore'

class MockAudioParam {
  value = 1
  setValueAtTime = vi.fn((v: number) => { this.value = v })
  setTargetAtTime = vi.fn((v: number) => { this.value = v })
  cancelScheduledValues = vi.fn()
}

class MockAudioNode {
  connect = vi.fn()
  disconnect = vi.fn()
}

class MockGainNode extends MockAudioNode {
  gain = new MockAudioParam()
}

class MockBiquadFilterNode extends MockAudioNode {
  type = 'lowpass'
  frequency = new MockAudioParam()
  Q = new MockAudioParam()
  gain = new MockAudioParam()
}

class MockAnalyserNode extends MockAudioNode {
  fftSize = 512
  mockValue = 0
  getFloatTimeDomainData = vi.fn((buffer: Float32Array) => {
    buffer.fill(this.mockValue)
  })
}

let addModuleImpl: () => Promise<void> = async () => {}
const contexts: MockAudioContext[] = []
const workletNodes: MockAudioWorkletNode[] = []

class MockAudioContext {
  sampleRate = 48000
  currentTime = 10
  state = 'running'
  destination = new MockAudioNode()
  audioWorklet = { addModule: vi.fn(() => addModuleImpl()) }
  resume = vi.fn(async () => { this.state = 'running' })
  close = vi.fn(async () => { this.state = 'closed' })
  createGain = vi.fn(() => new MockGainNode())
  createBiquadFilter = vi.fn(() => new MockBiquadFilterNode())
  createAnalyser = vi.fn(() => new MockAnalyserNode())
  createMediaStreamSource = vi.fn(() => new MockAudioNode())
  createMediaStreamDestination = vi.fn(() => {
    const audioTrack = { id: 'processed-audio', kind: 'audio', enabled: true, stop: vi.fn() }
    return {
      stream: {
        getAudioTracks: () => [audioTrack],
        getVideoTracks: () => [],
        getTracks: () => [audioTrack],
        addTrack: vi.fn(),
      },
    }
  })
  constructor(public options?: AudioContextOptions) {
    contexts.push(this)
  }
}

class MockAudioWorkletNode extends MockAudioNode {
  onprocessorerror: ((event: { message?: string }) => void) | null = null
  port = {
    onmessage: null as ((e: { data: unknown }) => void) | null,
    postMessage: vi.fn(),
    close: vi.fn(),
  }
  constructor() {
    super()
    workletNodes.push(this)
  }
  emit(data: unknown) {
    this.port.onmessage?.({ data })
  }
  emitProcessorError(message = 'processor crashed') {
    this.onprocessorerror?.({ message })
  }
}

;(globalThis as any).window = globalThis
;(globalThis as any).AudioContext = MockAudioContext
;(globalThis as any).webkitAudioContext = MockAudioContext
;(globalThis as any).AudioWorkletNode = MockAudioWorkletNode
;(globalThis as any).requestAnimationFrame = (cb: () => void) => setTimeout(cb, 16) as any
;(globalThis as any).cancelAnimationFrame = (id: any) => clearTimeout(id)
if (typeof (globalThis as any).addEventListener === 'undefined') {
  ;(globalThis as any).addEventListener = vi.fn()
  ;(globalThis as any).removeEventListener = vi.fn()
}

const makeMicStream = () =>
  ({
    getAudioTracks: () => [{ id: 'mic', kind: 'audio', enabled: true }],
    getVideoTracks: () => [],
    getTracks: () => [],
  }) as any

const flush = async () => {
  for (let i = 0; i < 20; i++) await Promise.resolve()
}

const lastNode = () => workletNodes[workletNodes.length - 1]

function track<T>(promise: Promise<T>) {
  const state: { settled: boolean; value?: T } = { settled: false }
  promise.then((value) => {
    state.settled = true
    state.value = value
  })
  return state
}

describe('RNNoise Rust lifecycle & cross-fallback', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    addModuleImpl = async () => {}
    workletNodes.length = 0
    contexts.length = 0
    useMediaStore.getState().setRnnoiseStatus('idle', null)
    useMediaStore.getState().setRnnoiseRustStatus('idle', null)
  })

  afterEach(() => {
    vi.restoreAllMocks()
    vi.useRealTimers()
  })

  it('requests the same latencyHint (0.02) and exposes standard 220ms hold time', async () => {
    const rust = new RnnoiseRustProcessor()
    expect(rust.getHoldTimeMs()).toBe(220)

    const start = track(rust.processStream(makeMicStream()))
    await flush()
    lastNode().emit({ type: 'ready' })
    await flush()

    expect(start.settled).toBe(true)
    expect(contexts[0].options).toMatchObject({ sampleRate: 48000, latencyHint: 0.02 })
    expect(useMediaStore.getState().rnnoiseRustStatus).toBe('ready')
    expect(rust.isReady()).toBe(true)
    rust.dispose()
  })

  it('handles startup error, timeout, cancel on dispose, and mid-call failure', async () => {
    const rust = new RnnoiseRustProcessor()
    const mic = makeMicStream()

    const first = track(rust.processStream(mic))
    await flush()
    lastNode().emit({ type: 'error', message: 'rust wasm failed' })
    await flush()
    expect(first.value).toBe(mic)
    expect(useMediaStore.getState().rnnoiseRustStatus).toBe('error')
    expect(useMediaStore.getState().rnnoiseRustError).toBe('rust wasm failed')

    const onFailure = vi.fn()
    rust.setRuntimeFailureHandler(onFailure)
    const second = track(rust.processStream(mic))
    await flush()
    lastNode().emit({ type: 'ready' })
    await flush()
    expect(second.value).not.toBe(mic)

    lastNode().emitProcessorError('rust worklet crashed')
    expect(onFailure).toHaveBeenCalledExactlyOnceWith('rust worklet crashed')
    expect(useMediaStore.getState().rnnoiseRustStatus).toBe('error')

    rust.dispose()
  })

  it('falls back from RNNoise Rust to RNNoise C on runtime failure while preserving preference', async () => {
    const mm = MediaManager.getInstance()
    vi.spyOn(mm, 'stopScreenShare').mockImplementation(() => {})
    const replaceAudioTrack = vi
      .spyOn(PeerManager.getInstance(), 'replaceAudioTrack')
      .mockImplementation((() => {}) as any)
    const rawTrack = { id: 'mic', kind: 'audio', enabled: true, stop: vi.fn() }
    ;(mm as any).rawUserStream = {
      getAudioTracks: () => [rawTrack],
      getVideoTracks: () => [],
      getTracks: () => [rawTrack],
    }

    useMediaStore.setState({
      audioProcessorMode: 'rnnoise-rust',
      hasUserChosenProcessorMode: true,
      isNoiseSuppressionEnabled: true,
    })

    const started = track(mm.reprocessStream())
    await flush()
    lastNode().emit({ type: 'ready' })
    await flush()
    expect(started.value).toBe(true)
    expect(useMediaStore.getState().rnnoiseRustStatus).toBe('ready')
    expect((mm as any).activeEngine).toBe((mm as any).rnnoiseRustEngine)

    lastNode().emit({ type: 'error', fatal: true, message: 'RNNoise exceeded the real-time audio processing budget' })
    await flush()
    lastNode().emit({ type: 'ready' })
    await flush()

    expect(useMediaStore.getState().audioProcessorMode).toBe('rnnoise-rust')
    expect(useMediaStore.getState().rnnoiseRustStatus).toBe('fallback')
    expect(useMediaStore.getState().rnnoiseStatus).toBe('ready')
    expect((mm as any).activeEngine).toBe((mm as any).rnnoiseEngine)
    expect(replaceAudioTrack).toHaveBeenCalledTimes(2)

    mm.stopAllMedia()
  })

  it('returns raw inputStream with error status when both RNNoise engines fail', async () => {
    const mm = MediaManager.getInstance()
    vi.spyOn(mm, 'stopScreenShare').mockImplementation(() => {})
    const mic = makeMicStream()
    useMediaStore.setState({
      audioProcessorMode: 'rnnoise-rust',
      hasUserChosenProcessorMode: true,
      isNoiseSuppressionEnabled: true,
    })

    const start = track((mm as any).runEngine(mic, () => {}))
    await flush()
    lastNode().emit({ type: 'error', message: 'rust init failed' })
    await flush()
    lastNode().emit({ type: 'error', message: 'c init failed' })
    await flush()

    expect(start.settled).toBe(true)
    expect(start.value).toBe(mic)
    expect(useMediaStore.getState().rnnoiseRustStatus).toBe('error')
    expect(useMediaStore.getState().rnnoiseRustError).toBe('rust init failed')
    expect(useMediaStore.getState().rnnoiseStatus).toBe('error')

    mm.stopAllMedia()
  })

  it('starts with Rust without a manual choice and falls back to C if Rust cannot start', async () => {
    const mm = MediaManager.getInstance()
    vi.spyOn(mm, 'stopScreenShare').mockImplementation(() => {})
    const mic = makeMicStream()
    useMediaStore.setState({
      audioProcessorMode: 'rnnoise',
      hasUserChosenProcessorMode: false,
      isNoiseSuppressionEnabled: true,
    })

    try {
      const start = track((mm as any).runEngine(mic, () => {}))
      await flush()
      expect(useMediaStore.getState().rnnoiseRustStatus).toBe('loading')
      lastNode().emit({ type: 'error', message: 'rust init failed' })
      await flush()
      expect(useMediaStore.getState().rnnoiseRustStatus).toBe('fallback')
      expect(useMediaStore.getState().rnnoiseStatus).toBe('loading')
      lastNode().emit({ type: 'ready' })
      await flush()
      expect(start.settled).toBe(true)
      expect(start.value).not.toBe(mic)
      expect((mm as any).activeEngine).toBe((mm as any).rnnoiseEngine)
      expect(useMediaStore.getState().hasUserChosenProcessorMode).toBe(false)
    } finally {
      mm.stopAllMedia()
    }
  })

  it('uses the raw mic after consecutive runtime failures and retries only when requested', async () => {
    const mm = MediaManager.getInstance()
    vi.spyOn(mm, 'stopScreenShare').mockImplementation(() => {})
    const replaceAudioTrack = vi
      .spyOn(PeerManager.getInstance(), 'replaceAudioTrack')
      .mockImplementation((() => {}) as any)
    const mic = makeMicStream()
    ;(mm as any).rawUserStream = mic
    useMediaStore.setState({
      audioProcessorMode: 'rnnoise-rust',
      hasUserChosenProcessorMode: true,
      isNoiseSuppressionEnabled: true,
    })

    try {
      const start = track(mm.reprocessStream())
      await flush()
      lastNode().emit({ type: 'ready' })
      await flush()
      expect(start.value).toBe(true)

      lastNode().emitProcessorError('rust runtime failed')
      await flush()
      lastNode().emit({ type: 'ready' })
      await flush()
      expect(workletNodes).toHaveLength(2)
      expect(useMediaStore.getState().rnnoiseStatus).toBe('ready')

      lastNode().emitProcessorError('c runtime failed')
      await flush()
      expect(workletNodes).toHaveLength(2)
      expect(useMediaStore.getState().localStream).toBe(mic)
      expect(replaceAudioTrack).toHaveBeenLastCalledWith(mic.getAudioTracks()[0])
      expect(useMediaStore.getState().rnnoiseRustStatus).toBe('error')
      expect(useMediaStore.getState().rnnoiseRustError).toBe('rust runtime failed')
      expect(useMediaStore.getState().rnnoiseStatus).toBe('error')
      expect(useMediaStore.getState().rnnoiseError).toBe('c runtime failed')

      const retry = track(mm.reprocessStream())
      await flush()
      expect(workletNodes).toHaveLength(3)
      lastNode().emit({ type: 'ready' })
      await flush()
      expect(retry.value).toBe(true)
      expect(useMediaStore.getState().rnnoiseRustStatus).toBe('ready')
    } finally {
      mm.stopAllMedia()
    }
  })
})
