import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { MediaManager } from '../../media/MediaManager'
import { PeerManager } from '../../p2p/PeerManager'
import { useGameStore } from '../../store/useGameStore'
import { useMediaStore } from '../../store/useMediaStore'
import { ProcessAudioCapture } from '../../media/ProcessAudioCapture'
import { NativeGStreamerCapture } from '../../media/gstreamerReceiver'

vi.mock('../../data/nativeAssets.json', () => ({ default: { assets: [], categories: [] } }))
class Track {
  enabled = true; readyState = 'live'; contentHint = ''; onended: (() => void) | null = null
  constructor(public kind: string, public id = kind) {}
  stop = vi.fn(() => { this.readyState = 'ended' })
}
class Stream {
  constructor(private tracks: Track[] = []) {}
  getTracks() { return [...this.tracks] }
  getAudioTracks() { return this.tracks.filter(track => track.kind === 'audio') }
  getVideoTracks() { return this.tracks.filter(track => track.kind === 'video') }
  addTrack(track: Track) { this.tracks.push(track) }
  removeTrack(track: Track) { this.tracks = this.tracks.filter(item => item !== track) }
}
function deferred<T>() { let resolve!: (value: T) => void; const promise = new Promise<T>(done => { resolve = done }); return { promise, resolve } }
const originalGame = useGameStore.getState()
const originalMedia = useMediaStore.getState()
let manager: MediaManager
let peer: Record<string, ReturnType<typeof vi.fn>>
let capture: ReturnType<typeof vi.fn>
beforeEach(() => {
  vi.useFakeTimers()
  capture = vi.fn()
  vi.stubGlobal('navigator', { mediaDevices: { getDisplayMedia: capture, addEventListener: vi.fn() } })
  vi.stubGlobal('window', {})
  vi.stubGlobal('MediaStream', Stream)
  peer = Object.fromEntries(['primeScreenShare', 'cancelScreenSharePrime', 'replaceVideoTrack', 'replaceAudioTrack', 'sendPlayerUpdate', 'startLiveVoiceCalls', 'stopLiveVoiceCalls', 'logSenderSnapshot', 'updateScreenShareOptimizationMode'].map(name => [name, vi.fn()]))
  vi.spyOn(PeerManager, 'getInstance').mockReturnValue(peer as any)
  manager = new (MediaManager as any)()
  const mic = new Track('audio', 'microphone')
  useMediaStore.setState({ localStream: new Stream([mic, new Track('video', 'camera')]) as any, localScreenStream: null, isScreenSharing: false, isMuted: false })
  useGameStore.setState({ localPlayer: { ...originalGame.localPlayer, currentZoneId: 'room', isScreenSharing: false }, remotePlayers: {} })
})
afterEach(() => {
  manager.stopScreenShare()
  vi.clearAllTimers(); vi.useRealTimers(); vi.restoreAllMocks(); vi.unstubAllGlobals()
  useGameStore.setState(originalGame); useMediaStore.setState(originalMedia)
})
describe('core screen capture lifetime', () => {
  it.each([true, false])('uses the native stream when ready and Chromium on startup failure (%s)', async nativeReady => {
    const api = {
      setScreenSource: vi.fn(async () => true), startGStreamerCapture: vi.fn(), stopGStreamerCapture: vi.fn(async () => {}),
      sendGStreamerSignal: vi.fn(), onGStreamerSignal: vi.fn(() => vi.fn()),
    }
    vi.stubGlobal('window', { electronAPI: api })
    useMediaStore.setState({ isHardwareAccelerationEnabled: true })
    peer.setGStreamerCapture = vi.fn()
    const native = new Stream([new Track('video', 'native')])
    const chromium = new Stream([new Track('video', 'chromium')])
    const start = vi.spyOn(NativeGStreamerCapture.prototype, 'start').mockResolvedValue(nativeReady ? native as any : null)
    capture.mockResolvedValue(chromium)
    const result = await manager.startScreenShare({ sourceId: 'window:123:0', fps: 60, resolution: '1080p', optimizationMode: 'quality' })
    expect(start).toHaveBeenCalledWith({ sourceId: 'window:123:0', width: 1920, height: 1080, fps: 60 })
    expect(result).toBe(nativeReady ? native : chromium)
    expect(capture).toHaveBeenCalledTimes(nativeReady ? 0 : 1)
    if (nativeReady) expect(peer.setGStreamerCapture).toHaveBeenCalledWith(expect.any(NativeGStreamerCapture))
    manager.stopScreenShare()
    expect(api.stopGStreamerCapture).toHaveBeenCalledOnce()
  })

  it('falls back to the explicitly selected video even after native startup consumes the user gesture', async () => {
    const api = {
      setScreenSource: vi.fn(async () => true), startGStreamerCapture: vi.fn(), stopGStreamerCapture: vi.fn(async () => {}),
      sendGStreamerSignal: vi.fn(), onGStreamerSignal: vi.fn(() => vi.fn()),
    }
    vi.stubGlobal('window', { electronAPI: api })
    useMediaStore.setState({ isHardwareAccelerationEnabled: true })
    vi.spyOn(NativeGStreamerCapture.prototype, 'start').mockResolvedValue(null)
    const fallback = new Stream([new Track('video')])
    const getUserMedia = vi.fn(async () => fallback)
    vi.stubGlobal('navigator', { mediaDevices: { getDisplayMedia: capture, getUserMedia } })
    capture.mockRejectedValue(new DOMException('No transient activation', 'InvalidStateError'))
    expect(await manager.startScreenShare({ sourceId: 'window:123:0', fps: 60, resolution: '1080p', optimizationMode: 'quality' })).toBe(fallback)
    expect(getUserMedia).toHaveBeenCalledExactlyOnceWith({
      audio: false,
      video: { mandatory: { chromeMediaSource: 'desktop', chromeMediaSourceId: 'window:123:0', maxWidth: 1920, maxHeight: 1080, maxFrameRate: 60 } },
    })
  })

  it('uses desktop getUserMedia directly during background Chromium recovery without user activation', async () => {
    const api = {
      setScreenSource: vi.fn(async () => true), startGStreamerCapture: vi.fn(), stopGStreamerCapture: vi.fn(async () => {}),
      sendGStreamerSignal: vi.fn(), onGStreamerSignal: vi.fn(() => vi.fn()),
    }
    vi.stubGlobal('window', { electronAPI: api })
    const fallback = new Stream([new Track('video', 'bg-fallback')])
    const getUserMedia = vi.fn(async () => fallback)
    vi.stubGlobal('navigator', { userActivation: { isActive: false }, mediaDevices: { getDisplayMedia: capture, getUserMedia } })

    expect(await manager.startScreenShare({ sourceId: 'window:123:0', fps: 60, resolution: '1080p', optimizationMode: 'quality' }, true)).toBe(fallback)
    expect(capture).not.toHaveBeenCalled()
    expect(getUserMedia).toHaveBeenCalledExactlyOnceWith({
      audio: false,
      video: { mandatory: { chromeMediaSource: 'desktop', chromeMediaSourceId: 'window:123:0', maxWidth: 1920, maxHeight: 1080, maxFrameRate: 60 } },
    })
  })

  it('falls back to desktop getUserMedia when Electron getDisplayMedia fails with NotReadableError', async () => {
    const api = {
      setScreenSource: vi.fn(async () => true),
      startGStreamerCapture: vi.fn(),
      stopGStreamerCapture: vi.fn(async () => {}),
      sendGStreamerSignal: vi.fn(),
      onGStreamerSignal: vi.fn(() => vi.fn()),
    }
    vi.stubGlobal('window', { electronAPI: api })
    useMediaStore.setState({ isHardwareAccelerationEnabled: false })
    const fallback = new Stream([new Track('video', 'desktop-fallback')])
    const getUserMedia = vi.fn(async () => fallback)
    vi.stubGlobal('navigator', { mediaDevices: { getDisplayMedia: capture, getUserMedia } })
    capture.mockRejectedValue(new DOMException('Could not start video source', 'NotReadableError'))

    expect(await manager.startScreenShare({ sourceId: 'screen:0:0', fps: 60, resolution: '1080p', optimizationMode: 'quality' })).toBe(fallback)
    expect(capture).toHaveBeenCalledOnce()
    expect(getUserMedia).toHaveBeenCalledExactlyOnceWith({
      audio: false,
      video: { mandatory: { chromeMediaSource: 'desktop', chromeMediaSourceId: 'screen:0:0', maxWidth: 1920, maxHeight: 1080, maxFrameRate: 60 } },
    })
  })

  it('does not repeat identical audio-less getDisplayMedia in Electron after NotReadableError without getUserMedia', async () => {
    vi.stubGlobal('window', { electronAPI: { setScreenSource: vi.fn(async () => true) } })
    useMediaStore.setState({ isHardwareAccelerationEnabled: false })
    capture.mockRejectedValue(new DOMException('Could not start video source', 'NotReadableError'))

    expect(await manager.startScreenShare({ sourceId: 'screen:0:0', fps: 60, resolution: '1080p' })).toBeNull()
    expect(capture).toHaveBeenCalledOnce()
  })

  it('aborts a pending startScreenShare when cancelPendingScreenShare is called without stopping an active live', async () => {
    const api = {
      setScreenSource: vi.fn(async () => true),
      startGStreamerCapture: vi.fn(),
      stopGStreamerCapture: vi.fn(async () => {}),
      sendGStreamerSignal: vi.fn(),
      onGStreamerSignal: vi.fn(() => vi.fn()),
    }
    vi.stubGlobal('window', { electronAPI: api })
    useMediaStore.setState({ isHardwareAccelerationEnabled: true })
    peer.setGStreamerCapture = vi.fn()

    const firstStart = deferred<MediaStream | null>()
    vi.spyOn(NativeGStreamerCapture.prototype, 'start').mockReturnValueOnce(firstStart.promise)
    const pendingShare = manager.startScreenShare({ sourceId: 'screen:0:0', sourceName: 'Tela 1', fps: 60, resolution: '1080p', optimizationMode: 'quality' })
    await vi.advanceTimersByTimeAsync(0)

    manager.cancelPendingScreenShare()
    expect(api.stopGStreamerCapture).toHaveBeenCalledOnce()
    expect(peer.cancelScreenSharePrime).toHaveBeenCalled()

    const lateTrack = new Track('video', 'late-native')
    firstStart.resolve(new Stream([lateTrack]) as unknown as MediaStream)
    expect(await pendingShare).toBeNull()
    expect(lateTrack.readyState).toBe('ended')
    expect(useMediaStore.getState().isScreenSharing).toBe(false)

    // Now test cancelling a pending switch while another live is already active
    useMediaStore.setState({ isHardwareAccelerationEnabled: false })
    const activeStream = new Stream([new Track('video', 'active-live')])
    capture.mockResolvedValueOnce(activeStream)
    await manager.startScreenShare({ sourceId: 'screen:0:0', sourceName: 'Tela 1' })
    expect(useMediaStore.getState().isScreenSharing).toBe(true)

    const switchingCapture = deferred<Stream>()
    capture.mockReturnValueOnce(switchingCapture.promise)
    const switching = manager.startScreenShare({ sourceId: 'screen:1:0', sourceName: 'Tela 2' })
    await vi.advanceTimersByTimeAsync(0)
    peer.cancelScreenSharePrime.mockClear()

    manager.cancelPendingScreenShare()
    const obsoleteSwitchTrack = new Track('video', 'obsolete-switch')
    switchingCapture.resolve(new Stream([obsoleteSwitchTrack]))
    expect(await switching).toBeNull()
    expect(obsoleteSwitchTrack.readyState).toBe('ended')
    expect(useMediaStore.getState().isScreenSharing).toBe(true)
    expect(useMediaStore.getState().localScreenStream).toBe(activeStream)
    expect(peer.cancelScreenSharePrime).not.toHaveBeenCalled()
  })

  it.each([true, false])('keeps the native window until the selected monitor is ready (%s)', async ready => {
    const api = {
      setScreenSource: vi.fn(async () => true), startGStreamerCapture: vi.fn(), stopGStreamerCapture: vi.fn(async () => {}),
      sendGStreamerSignal: vi.fn(), onGStreamerSignal: vi.fn(() => vi.fn()),
    }
    vi.stubGlobal('window', { electronAPI: api })
    useMediaStore.setState({ isHardwareAccelerationEnabled: true })
    peer.setGStreamerCapture = vi.fn()
    const windowTrack = new Track('video', 'window')
    const windowStream = new Stream([windowTrack])
    const monitorStream = new Stream([new Track('video', 'monitor')])
    const monitor = deferred<MediaStream | null>()
    const start = vi.spyOn(NativeGStreamerCapture.prototype, 'start')
      .mockResolvedValueOnce(windowStream as unknown as MediaStream)
      .mockReturnValueOnce(monitor.promise)
    capture.mockRejectedValue(Object.assign(new Error('Cancelled'), { name: 'NotAllowedError' }))
    const config = { fps: 60, resolution: '1080p', optimizationMode: 'quality' } as const
    await manager.startScreenShare({ ...config, sourceId: 'window:123:0' })
    const selecting = manager.startScreenShare({ ...config, sourceId: 'screen:2:0' })
    expect(start).toHaveBeenLastCalledWith({ sourceId: 'screen:2:0', width: 1920, height: 1080, fps: 60 })
    expect(windowTrack.readyState).toBe('live')
    expect(api.stopGStreamerCapture).not.toHaveBeenCalled()
    monitor.resolve(ready ? monitorStream as unknown as MediaStream : null)
    expect(await selecting).toBe(ready ? monitorStream : null)
    expect(useMediaStore.getState().localScreenStream).toBe(ready ? monitorStream : windowStream)
    expect(windowTrack.readyState).toBe(ready ? 'ended' : 'live')
    expect(capture).toHaveBeenCalledTimes(ready ? 0 : 1)
    expect(api.stopGStreamerCapture).toHaveBeenCalledOnce()
  })

  it('publishes only one processed application audio track, never the raw capture alongside it', async () => {
    const raw = new Track('audio', 'browser-app-audio')
    const output = new Track('audio', 'processed-app-audio')
    capture.mockResolvedValue(new Stream([new Track('video'), raw]))
    vi.spyOn(manager as any, 'createLiveAudioTrack').mockResolvedValue(output)
    const live = await manager.startScreenShare()
    expect(live!.getAudioTracks()).toEqual([output])
    expect(peer.replaceAudioTrack).toHaveBeenCalledWith(output)
    manager.stopScreenShare()
    expect(raw.stop).toHaveBeenCalled()
  })

  it.each(['unsupported', 'failure', 'success'])('never falls back to desktop audio for an app window when native capture is %s', async (mode) => {
    vi.stubGlobal('window', { electronAPI: { setScreenSource: vi.fn(async () => {}) } })
    vi.spyOn(ProcessAudioCapture, 'isSupported').mockReturnValue(mode !== 'unsupported')
    const raw = new Track('audio', 'unexpected-desktop-audio')
    const isolated = new Track('audio', 'native-app-audio')
    vi.spyOn(ProcessAudioCapture.prototype, 'start').mockImplementation(async () => {
      if (mode === 'failure') throw new Error('Native capture failed')
      return isolated as any
    })
    vi.spyOn(ProcessAudioCapture.prototype, 'stop').mockImplementation(() => {})
    vi.spyOn(manager as any, 'createLiveAudioTrack').mockImplementation(async (source) => source)
    capture.mockResolvedValue(new Stream([new Track('video'), raw]))
    const live = await manager.startScreenShare({ sourceId: 'window:123:0' })
    expect(live!.getAudioTracks()).toEqual(mode === 'success' ? [isolated] : [])
    expect(raw.stop).toHaveBeenCalled()
    expect(useMediaStore.getState().localStream!.getAudioTracks()[0].readyState).toBe('live')
  })

  it.each([
    ['screen:2:0', 'screen:2:0'],
    ['window:123:0', 'window:456:0'],
  ])('uses the video monitor for desktop audio and honors separate audio sources for windows (%s)', async (sourceId, expectedAudioSource) => {
    vi.stubGlobal('window', { electronAPI: { setScreenSource: vi.fn(async () => true) } })
    vi.spyOn(ProcessAudioCapture, 'isSupported').mockReturnValue(true)
    const audio = new Track('audio', 'native')
    const start = vi.spyOn(ProcessAudioCapture.prototype, 'start').mockResolvedValue(audio as unknown as MediaStreamTrack)
    vi.spyOn(ProcessAudioCapture.prototype, 'stop').mockImplementation(() => {})
    vi.spyOn(manager as any, 'createLiveAudioTrack').mockResolvedValue(audio)
    capture.mockResolvedValue(new Stream([new Track('video')]))
    await manager.startScreenShare({ sourceId, audioSourceId: 'window:456:0' })
    expect(start).toHaveBeenCalledExactlyOnceWith(expectedAudioSource)
  })

  it('never reactivates a capture resolved after the user stopped sharing', async () => {
    const pending = deferred<Stream>()
    capture.mockReturnValue(pending.promise)
    const starting = manager.startScreenShare()
    manager.stopScreenShare()
    const track = new Track('video', 'cancelled-screen')
    pending.resolve(new Stream([track]))
    expect(await starting).toBeNull()
    expect(track.stop).toHaveBeenCalledOnce()
    expect(useMediaStore.getState().isScreenSharing).toBe(false)
    expect(peer.replaceVideoTrack.mock.calls.some(([, sharing]) => sharing === true)).toBe(false)
  })
  it('keeps the newest source when two capture requests resolve out of order', async () => {
    const first = deferred<Stream>(); const second = deferred<Stream>()
    capture.mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise)
    const oldRequest = manager.startScreenShare({ sourceName: 'Old' })
    const newRequest = manager.startScreenShare({ sourceName: 'New' })
    const current = new Stream([new Track('video', 'current')])
    second.resolve(current)
    expect(await newRequest).toBe(current)
    const oldTrack = new Track('video', 'old')
    first.resolve(new Stream([oldTrack]))
    expect(await oldRequest).toBeNull()
    expect(oldTrack.stop).toHaveBeenCalledOnce()
    expect(useMediaStore.getState().localScreenStream).toBe(current)
    expect(current.getVideoTracks()[0].readyState).toBe('live')
  })
  it('releases the old capture when selecting a new source', async () => {
    const oldTrack = new Track('video', 'old')
    capture.mockResolvedValueOnce(new Stream([oldTrack])).mockResolvedValueOnce(new Stream([new Track('video', 'new')]))
    await manager.startScreenShare()
    await manager.startScreenShare()
    expect(oldTrack.stop).toHaveBeenCalledOnce()
    expect(oldTrack.onended).toBeNull()
  })
  it('keeps the previous capture and its end handler when selecting another source is cancelled', async () => {
    const previous = new Stream([new Track('video', 'previous')])
    capture.mockResolvedValueOnce(previous).mockRejectedValueOnce(Object.assign(new Error('Cancelled'), { name: 'NotAllowedError' }))
    await manager.startScreenShare({ sourceName: 'Previous' })
    expect(await manager.startScreenShare({ sourceName: 'Cancelled' })).toBeNull()
    expect(useMediaStore.getState().localScreenStream).toBe(previous)
    expect(useMediaStore.getState().isScreenSharing).toBe(true)
    expect(previous.getVideoTracks()[0].readyState).toBe('live')
    expect(useMediaStore.getState().screenShareTargetTitle).toBe('Previous')
    previous.getVideoTracks()[0].onended!()
    expect(useMediaStore.getState().isScreenSharing).toBe(false)
  })
  it.each(['NotAllowedError', 'AbortError'])('does not reopen the permission dialog after %s', async name => {
    capture.mockRejectedValue(Object.assign(new Error('Capture cancelled'), { name }))
    expect(await manager.startScreenShare()).toBeNull()
    expect(capture).toHaveBeenCalledOnce()
    expect(useMediaStore.getState().isScreenSharing).toBe(false)
    expect(peer.cancelScreenSharePrime).toHaveBeenCalled()
  })
  it('never publishes sharing without a usable video track', async () => {
    const audio = new Track('audio')
    capture.mockResolvedValue(new Stream([audio]))
    expect(await manager.startScreenShare()).toBeNull()
    expect(audio.stop).toHaveBeenCalled()
    expect(useMediaStore.getState().isScreenSharing).toBe(false)
    expect(peer.startLiveVoiceCalls).not.toHaveBeenCalled()
  })
  it('disposes a recovery capture that resolves after sharing stopped', async () => {
    const track = new Track('video', 'screen')
    capture.mockResolvedValueOnce(new Stream([track]))
    const setScreenSource = vi.fn(async () => {})
    vi.stubGlobal('window', { electronAPI: { setScreenSource } })
    await manager.startScreenShare({ sourceId: 'window:1' })
    const pending = deferred<Stream>()
    capture.mockReturnValueOnce(pending.promise)
    track.onended!()
    await vi.advanceTimersByTimeAsync(600)
    manager.stopScreenShare()
    peer.replaceVideoTrack.mockClear()
    const late = new Track('video', 'late-recovery')
    pending.resolve(new Stream([late]))
    await vi.advanceTimersByTimeAsync(0)
    expect(late.stop).toHaveBeenCalledOnce()
    expect(useMediaStore.getState().isScreenSharing).toBe(false)
    expect(peer.replaceVideoTrack).not.toHaveBeenCalled()
  })

  it.each([
    { sources: [] },
    { sources: [{ id: 'screen:0:0', name: 'Desktop' }] },
    { sources: [{ id: 'window:other', name: 'Google Chrome - Video' }, { id: 'screen:0:0', name: 'Desktop' }] },
  ])('stops sharing when the selected window disappears, without capturing another source (%j)', async ({ sources }) => {
    const getSources = vi.fn(async () => sources)
    const setScreenSource = vi.fn(async () => true)
    vi.stubGlobal('window', { electronAPI: { getSources, setScreenSource } })
    const video = new Track('video', 'selected-window')
    const audio = new Track('audio', 'window-audio')
    capture.mockResolvedValueOnce(new Stream([video, audio])).mockResolvedValue(new Stream([new Track('video', 'desktop')]))
    await manager.startScreenShare({ sourceId: 'window:selected', sourceName: 'Google Chrome - Video' })
    video.onended!()
    await vi.advanceTimersByTimeAsync(4000)
    expect(capture).toHaveBeenCalledOnce()
    expect(useMediaStore.getState()).toMatchObject({ isScreenSharing: false, localScreenStream: null, screenShareTargetTitle: null })
    expect(useGameStore.getState().localPlayer.isScreenSharing).toBe(false)
    expect(audio.stop).toHaveBeenCalled()
    expect(peer.stopLiveVoiceCalls).toHaveBeenCalled()
    expect(peer.sendPlayerUpdate).toHaveBeenLastCalledWith({ isScreenSharing: false })
  })

  it('recovers the same window after its title changes', async () => {
    const setScreenSource = vi.fn(async () => true)
    vi.stubGlobal('window', { electronAPI: { setScreenSource, getSources: vi.fn(async () => [{ id: 'window:selected', name: 'New title' }]) } })
    const first = new Track('video', 'original')
    const recovered = new Track('video', 'recovered')
    capture.mockResolvedValueOnce(new Stream([first])).mockResolvedValueOnce(new Stream([recovered]))
    await manager.startScreenShare({ sourceId: 'window:selected', sourceName: 'Old title' })
    first.onended!()
    await vi.advanceTimersByTimeAsync(600)
    expect(useMediaStore.getState().isScreenSharing).toBe(true)
    expect(peer.replaceVideoTrack).toHaveBeenLastCalledWith(recovered, true, expect.any(Number), expect.any(Number), expect.anything())
    expect(setScreenSource.mock.calls.every(([id]) => id === 'window:selected')).toBe(true)
  })

  it('does not capture the desktop when selecting the requested window through IPC fails', async () => {
    vi.stubGlobal('window', { electronAPI: { setScreenSource: vi.fn(async () => { throw new Error('Window unavailable') }) } })
    capture.mockResolvedValue(new Stream([new Track('video', 'desktop')]))
    expect(await manager.startScreenShare({ sourceId: 'window:missing' })).toBeNull()
    expect(capture).not.toHaveBeenCalled()
    expect(useMediaStore.getState().isScreenSharing).toBe(false)
  })
  it('does not let recovery of the old source overwrite a newly selected source', async () => {
    vi.stubGlobal('window', { electronAPI: { setScreenSource: vi.fn(async () => {}) } })
    const old = new Stream([new Track('video', 'old')])
    capture.mockResolvedValueOnce(old)
    await manager.startScreenShare({ sourceId: 'window:old' })
    const next = deferred<Stream>()
    capture.mockReturnValueOnce(next.promise)
    const selecting = manager.startScreenShare({ sourceId: 'window:new' })
    await vi.advanceTimersByTimeAsync(0)
    const recovery = deferred<Stream>()
    capture.mockReturnValueOnce(recovery.promise)
    old.getVideoTracks()[0].onended!()
    await vi.advanceTimersByTimeAsync(600)
    const current = new Stream([new Track('video', 'new')])
    next.resolve(current)
    expect(await selecting).toBe(current)
    const late = new Stream([new Track('video', 'obsolete-recovery')])
    recovery.resolve(late)
    await vi.advanceTimersByTimeAsync(0)
    expect(useMediaStore.getState().localScreenStream).toBe(current)
    expect(current.getVideoTracks()[0].id).toBe('new')
    expect(late.getVideoTracks()[0].readyState).toBe('ended')
  })
  it('releases the original audio after a recovered source is replaced', async () => {
    vi.stubGlobal('window', { electronAPI: { setScreenSource: vi.fn(async () => {}) } })
    const audio = new Track('audio', 'old-app-audio')
    const old = new Stream([new Track('video', 'old'), audio])
    capture.mockResolvedValueOnce(old).mockResolvedValueOnce(new Stream([new Track('video', 'recovered')]))
    await manager.startScreenShare({ sourceId: 'window:old' })
    old.getVideoTracks()[0].onended!()
    await vi.advanceTimersByTimeAsync(600)
    capture.mockResolvedValueOnce(new Stream([new Track('video', 'new')]))
    await manager.startScreenShare({ sourceId: 'window:new' })
    expect(audio.readyState).toBe('ended')
  })
  it('closes a late audio context without reactivating a cancelled share', async () => {
    const resumed = deferred<void>()
    const context = { state: 'suspended', resume: vi.fn(() => resumed.promise), close: vi.fn(async () => {}), createMediaStreamSource: vi.fn() }
    vi.stubGlobal('window', { AudioContext: class { constructor() { return context } } })
    const video = new Track('video', 'pending-audio-screen')
    const audio = new Track('audio', 'app-audio')
    capture.mockResolvedValue(new Stream([video, audio]))
    const request = manager.startScreenShare()
    await vi.advanceTimersByTimeAsync(0)
    expect(context.resume).toHaveBeenCalledOnce()
    manager.stopScreenShare()
    resumed.resolve()
    expect(await request).toBeNull()
    expect(context.close).toHaveBeenCalledOnce()
    expect(context.createMediaStreamSource).not.toHaveBeenCalled()
    expect(useMediaStore.getState().isScreenSharing).toBe(false)
    expect(video.readyState).toBe('ended')
  })
  it.each([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12])('preserves one active source through shuffled start/stop/capture events (seed %s)', async seed => {
    let randomState = seed
    const random = () => { randomState = (Math.imul(randomState, 1664525) + 1013904223) >>> 0; return randomState / 2 ** 32 }
    const requests: Array<{ pending: ReturnType<typeof deferred<Stream>>; result: Promise<MediaStream | null>; stream: Stream; resolved: boolean }> = []
    let latest = -1
    let active: Stream | null = null
    const mic = useMediaStore.getState().localStream!.getAudioTracks()[0]
    for (let step = 0; step < 60; step++) {
      const event = random()
      const pending = requests.map((request, i) => ({ request, i })).filter(({ request }) => !request.resolved)
      if (event < 0.4 || requests.length === 0) {
        const pendingCapture = deferred<Stream>()
        capture.mockReturnValueOnce(pendingCapture.promise)
        const result = manager.startScreenShare()
        requests.push({ pending: pendingCapture, result, stream: new Stream([new Track('video', `screen-${step}`)]), resolved: false })
        latest = requests.length - 1
      } else if (event < 0.7 && pending.length) {
        const { request, i } = pending[Math.floor(random() * pending.length)]
        request.pending.resolve(request.stream)
        request.resolved = true
        const result = await request.result
        expect(result).toBe(i === latest ? request.stream : null)
        if (i === latest) active = request.stream
      } else {
        manager.stopScreenShare(); latest = -1; active = null
      }
      expect(useMediaStore.getState().isScreenSharing).toBe(active !== null)
      expect(useMediaStore.getState().localScreenStream).toBe(active)
      expect(mic.readyState).toBe('live')
    }
    manager.stopScreenShare()
    for (const request of requests.filter(item => !item.resolved)) {
      request.pending.resolve(request.stream)
      expect(await request.result).toBeNull()
    }
    expect(requests.every(request => request.stream.getVideoTracks().every(track => track.readyState === 'ended'))).toBe(true)
  })
})
