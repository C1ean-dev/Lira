import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { MediaManager } from '../../media/MediaManager'
import { NativeGStreamerCapture } from '../../media/gstreamerReceiver'
import { PeerManager } from '../../p2p/PeerManager'
import {
  __resetVideoSendPolicyForTests,
  adaptScreenToEncoder,
  beginScreenShare,
  endScreenShare,
  screenCaps,
  setCaptureSource,
  setScreenDegradationPreference,
} from '../../p2p/videoSendPolicy'
import { useGameStore } from '../../store/useGameStore'
import { useMediaStore } from '../../store/useMediaStore'

vi.mock('../../data/nativeAssets.json', () => ({ default: { assets: [], categories: [] } }))

class Track {
  enabled = true
  readyState = 'live'
  contentHint = ''
  onended: (() => void) | null = null
  cloned?: Track
  constructor(public kind: string, public id = kind) {}
  stop = vi.fn(() => { this.readyState = 'ended' })
  clone = vi.fn(() => {
    this.cloned = new Track(this.kind, `${this.id}-send`)
    return this.cloned
  })
  getSettings = () => ({ width: 1920, height: 1080, frameRate: 60 })
}

class Stream {
  constructor(private tracks: Track[] = []) {}
  getTracks() { return [...this.tracks] }
  getAudioTracks() { return this.tracks.filter(track => track.kind === 'audio') }
  getVideoTracks() { return this.tracks.filter(track => track.kind === 'video') }
  addTrack(track: Track) { this.tracks.push(track) }
  removeTrack(track: Track) { this.tracks = this.tracks.filter(item => item !== track) }
}

const originalGame = useGameStore.getState()
const originalMedia = useMediaStore.getState()
let manager: MediaManager
let peer: Record<string, ReturnType<typeof vi.fn>>

beforeEach(() => {
  __resetVideoSendPolicyForTests()
  vi.stubGlobal('navigator', { mediaDevices: { getDisplayMedia: vi.fn(), addEventListener: vi.fn() } })
  vi.stubGlobal('window', {})
  vi.stubGlobal('MediaStream', Stream)
  peer = Object.fromEntries(
    ['primeScreenShare', 'cancelScreenSharePrime', 'replaceVideoTrack', 'replaceAudioTrack',
      'sendPlayerUpdate', 'startLiveVoiceCalls', 'stopLiveVoiceCalls', 'logSenderSnapshot',
      'updateScreenShareOptimizationMode', 'setGStreamerCapture'].map(name => [name, vi.fn()]),
  )
  vi.spyOn(PeerManager, 'getInstance').mockReturnValue(peer as any)
  manager = new (MediaManager as any)()
  useMediaStore.setState({
    localStream: new Stream([new Track('audio', 'mic'), new Track('video', 'camera')]) as any,
    localScreenStream: null,
    isScreenSharing: false,
    isHardwareAccelerationEnabled: true,
    screenShareOptimizationMode: 'quality',
  })
  useGameStore.setState({
    localPlayer: { ...originalGame.localPlayer, currentZoneId: 'room', isScreenSharing: false },
    remotePlayers: {},
  })
})

afterEach(() => {
  manager.stopScreenShare()
  endScreenShare()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  useGameStore.setState(originalGame)
  useMediaStore.setState(originalMedia)
})

describe('live 60fps não pode degradar para 2-5fps (#345/#347)', () => {
  it('native GStreamer 1080p60 em quality: sender recebe clone isolado do preview, maintain-framerate e teto da fonte nativa (8 Mbps)', async () => {
    const api = {
      setScreenSource: vi.fn(async () => true),
      startGStreamerCapture: vi.fn(),
      stopGStreamerCapture: vi.fn(async () => {}),
      sendGStreamerSignal: vi.fn(),
      onGStreamerSignal: vi.fn(() => vi.fn()),
    }
    vi.stubGlobal('window', { electronAPI: api })
    const previewTrack = new Track('video', 'native-preview')
    const native = new Stream([previewTrack])
    vi.spyOn(NativeGStreamerCapture.prototype, 'start').mockResolvedValue(native as any)

    const result = await manager.startScreenShare({
      sourceId: 'window:123:0', fps: 60, resolution: '1080p', optimizationMode: 'quality',
    })

    expect(result).toBe(native)
    expect(previewTrack.clone).toHaveBeenCalledOnce()
    const sendTrack = previewTrack.cloned!
    // O preview do apresentador nunca é a track entregue aos senders:
    // a adaptação do encoder (scale/degradação) não pode atingir o preview.
    expect(peer.replaceVideoTrack).toHaveBeenCalledWith(sendTrack, true, 8_000_000, 60, 'maintain-framerate')
    expect(sendTrack).not.toBe(previewTrack)
    expect(sendTrack.contentHint).toBe('motion')
    // updateScreenShareOptimizationMode não pode reverter para maintain-resolution a 60fps.
    expect(peer.updateScreenShareOptimizationMode).toHaveBeenCalledWith('quality', 60)

    manager.stopScreenShare()
    expect(sendTrack.stop).toHaveBeenCalled()
  })

  it('com maintain-framerate a proteção de overload reduz a altura em vez de derrubar o fps', () => {
    setScreenDegradationPreference('maintain-framerate')
    beginScreenShare(screenCaps(8_000_000, 60, true))
    setCaptureSource(new Track('video', 'capture') as any)
    const overloaded = { fps: 5, height: 1080, encodeMs: 40, limitation: 'cpu' }
    expect(adaptScreenToEncoder('peer-1', overloaded)).toBeUndefined()
    expect(adaptScreenToEncoder('peer-1', overloaded)).toBe(720)
  })
})
