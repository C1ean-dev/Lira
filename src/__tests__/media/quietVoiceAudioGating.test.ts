import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { RnnoiseProcessor } from '../../media/RnnoiseProcessor'
import { RnnoiseRustProcessor } from '../../media/RnnoiseRustProcessor'
import { MediaManager } from '../../media/MediaManager'
import { PeerManager } from '../../p2p/PeerManager'
import { useMediaStore } from '../../store/useMediaStore'
import { useGameStore } from '../../store/useGameStore'

class MockAudioParam {
  value = 1
  setValueAtTime = vi.fn((v: number) => { this.value = v })
  setTargetAtTime = vi.fn((v: number) => { this.value = v })
  linearRampToValueAtTime = vi.fn((v: number) => { this.value = v })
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

class MockDynamicsCompressorNode extends MockAudioNode {
  threshold = new MockAudioParam()
  knee = new MockAudioParam()
  ratio = new MockAudioParam()
  attack = new MockAudioParam()
  release = new MockAudioParam()
}

class MockAnalyserNode extends MockAudioNode {
  fftSize = 512
  frequencyBinCount = 256
  mockValue = 0

  getFloatTimeDomainData = vi.fn((buffer: Float32Array) => {
    buffer.fill(this.mockValue)
  })
}

class MockAudioContext {
  sampleRate = 48000
  currentTime = 10
  state = 'running'
  audioWorklet = {
    addModule: vi.fn(async () => {}),
  }
  resume = vi.fn(async () => { this.state = 'running' })
  close = vi.fn(async () => { this.state = 'closed' })
  createGain = vi.fn(() => new MockGainNode())
  createBiquadFilter = vi.fn(() => new MockBiquadFilterNode())
  createDynamicsCompressor = vi.fn(() => new MockDynamicsCompressorNode())
  createAnalyser = vi.fn(() => new MockAnalyserNode())
  createMediaStreamSource = vi.fn(() => new MockAudioNode())
  createMediaStreamDestination = vi.fn(() => ({
    stream: { getAudioTracks: () => [{ id: 'mock-processed-audio', kind: 'audio', enabled: true }] },
  }))
}

class MockAudioWorkletNode extends MockAudioNode {
  private _onmessage: any = null
  port = {
    get onmessage() { return this._onmessage },
    set onmessage(fn: any) {
      this._onmessage = fn
      if (fn) {
        Promise.resolve().then(() => {
          try {
            fn({ data: { type: 'ready' } })
          } catch {}
        })
      }
    },
    postMessage: vi.fn(),
    close: vi.fn(),
  }
}

;(globalThis as any).window = globalThis
;(globalThis as any).AudioContext = MockAudioContext
;(globalThis as any).webkitAudioContext = MockAudioContext
;(globalThis as any).AudioWorkletNode = MockAudioWorkletNode

if (typeof (globalThis as any).addEventListener === 'undefined') {
  ;(globalThis as any).addEventListener = vi.fn()
  ;(globalThis as any).removeEventListener = vi.fn()
}

if (typeof (globalThis as any).requestAnimationFrame === 'undefined') {
  ;(globalThis as any).requestAnimationFrame = (cb: () => void) => setTimeout(cb, 16) as any
  ;(globalThis as any).cancelAnimationFrame = (id: any) => clearTimeout(id)
}

describe('Quiet Voice Gating & Background Processing Regression Tests', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  afterEach(() => {
    vi.restoreAllMocks()
    vi.useRealTimers()
  })

  describe('1. Audio Engine Gating Thresholds for Quiet Microphones (RMS 0.003 - 0.008)', () => {

    it('RnnoiseRustProcessor fallback level gating opens at soft speech level (level > 0.025 / RMS > 0.004)', async () => {
      vi.useFakeTimers()
      const rust = new RnnoiseRustProcessor()
      const mockTrack = { id: 'track-rust', kind: 'audio', enabled: true }
      const mockStream = {
        getAudioTracks: () => [mockTrack],
        getVideoTracks: () => [],
      } as any

      let reportedGate = false
      await rust.processStream(
        mockStream,
        true,
        100,
        'auto',
        20,
        (_level, gateOpen) => {
          reportedGate = gateOpen
        }
      )

      const analyser = (rust as any).engine.analyser as MockAnalyserNode
      expect(analyser).toBeDefined()

      analyser.mockValue = 0.006

      vi.advanceTimersByTime(50)

      expect(reportedGate).toBe(true)

      rust.dispose()
      vi.useRealTimers()
    })

    it('RnnoiseProcessor fallback level gating opens at soft speech level (level > 0.025 / RMS > 0.004)', async () => {
      vi.useFakeTimers()
      const rnn = new RnnoiseProcessor()
      const mockTrack = { id: 'track-rnn', kind: 'audio', enabled: true }
      const mockStream = {
        getAudioTracks: () => [mockTrack],
        getVideoTracks: () => [],
      } as any

      let reportedGate = false
      await rnn.processStream(
        mockStream,
        true,
        100,
        'auto',
        20,
        (_level, gateOpen) => {
          reportedGate = gateOpen
        }
      )

      const analyser = (rnn as any).analyser as MockAnalyserNode
      expect(analyser).toBeDefined()

      analyser.mockValue = 0.006

      vi.advanceTimersByTime(50)

      expect(reportedGate).toBe(true)

      rnn.dispose()
      vi.useRealTimers()
    })
  })

  describe('2. Background Tab Resilience (Continuous Level Interval)', () => {
    it('RnnoiseProcessor maintains active timer interval so backgrounded tabs continue audio processing', async () => {
      vi.useFakeTimers()
      const rnn = new RnnoiseProcessor()
      const mockTrack = { id: 'track-bg', kind: 'audio', enabled: true }
      const mockStream = {
        getAudioTracks: () => [mockTrack],
        getVideoTracks: () => [],
      } as any

      let callbackCalls = 0
      await rnn.processStream(mockStream, true, 100, 'auto', 20, () => {
        callbackCalls++
      })

      const initialCalls = callbackCalls

      vi.advanceTimersByTime(120)
      expect(callbackCalls).toBeGreaterThan(initialCalls)

      rnn.dispose()
      const callsAfterDispose = callbackCalls
      vi.advanceTimersByTime(120)
      expect(callbackCalls).toBe(callsAfterDispose)

      vi.useRealTimers()
    })

  })

  describe('3. WebRTC Senders Mute & Unmute Synchronization', () => {
    it('syncSenderTracksMuteState sets sender.track.enabled accurately across all active peer calls', () => {
      const pm = PeerManager.getInstance()

      const mockAudioSender1 = {
        track: { kind: 'audio', enabled: false, id: 'audio-sender-1' },
      }
      const mockVideoSender1 = {
        track: { kind: 'video', enabled: true, id: 'video-sender-1' },
      }
      const mockAudioSender2 = {
        track: { kind: 'audio', enabled: false, id: 'audio-sender-2' },
      }

      const mockCall1 = {
        peer: 'peer-alice',
        peerConnection: {
          getSenders: () => [mockAudioSender1, mockVideoSender1],
        },
      }
      const mockCall2 = {
        peer: 'peer-bob',
        peerConnection: {
          getSenders: () => [mockAudioSender2],
        },
      }

      ;(pm as any).mediaCalls = new Map([
        ['peer-alice', mockCall1],
        ['peer-bob', mockCall2],
      ])

      pm.syncSenderTracksMuteState(true)
      expect(mockAudioSender1.track.enabled).toBe(true)
      expect(mockAudioSender2.track.enabled).toBe(true)
      expect(mockVideoSender1.track.enabled).toBe(true)

      pm.syncSenderTracksMuteState(false)
      expect(mockAudioSender1.track.enabled).toBe(false)
      expect(mockAudioSender2.track.enabled).toBe(false)
    })

    it('MediaManager.syncMuteState wakes suspended AudioContext and propagates unmuted state to WebRTC senders', async () => {
      const mm = MediaManager.getInstance()
      const pm = PeerManager.getInstance()

      const senderSyncSpy = vi.spyOn(pm, 'syncSenderTracksMuteState')

      const mockResume = vi.fn(async () => {})
      ;(mm as any).activeEngine = {
        resumeContext: mockResume,
        dispose: vi.fn(),
      }

      const mockTrack = { kind: 'audio', enabled: false, id: 'local-audio' }
      useMediaStore.setState({
        isMuted: true,
        localStream: {
          getAudioTracks: () => [mockTrack],
        } as any,
      })

      mm.syncMuteState(false)

      expect(useMediaStore.getState().isMuted).toBe(false)
      expect(mockTrack.enabled).toBe(true)
      expect(senderSyncSpy).toHaveBeenCalledWith(true)
      expect(mockResume).toHaveBeenCalled()
      expect(useGameStore.getState().localPlayer.isMuted).toBe(false)
    })
  })
})

