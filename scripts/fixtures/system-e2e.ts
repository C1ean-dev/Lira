// The real application is bootstrapped after the test installs its local network
// endpoints. Scenario actions use the UI; explicit fixture setup makes random
// starting data reproducible when a scenario needs a particular edge case.
import { useGameStore } from '../../src/store/useGameStore'
import { useMediaStore } from '../../src/store/useMediaStore'
import { useMapStore } from '../../src/store/useMapStore'
import { PeerManager } from '../../src/p2p/PeerManager'
import { SHARED_RTC_CONFIG } from '../../src/p2p/mediaCalls'
import { useWhiteboardStore } from '../../src/store/useWhiteboardStore'
import { useChatStore } from '../../src/store/useChatStore'
import { parseNetworkMessage } from '../../src/validation/schemas'
import { almAudioOutput, isAlmStream } from '../../src/media/almStreams'
import { appTrail } from '../../src/utils/breadcrumbs'
import { getPlayerUserId } from '../../src/utils/userId'
import { getDigibotProfileState, saveDigibotProfileState, updateDigibotProfile, type DigimonIvs } from '../../src/services/bots/digimonStore'

SHARED_RTC_CONFIG.iceServers = []
useMediaStore.setState({ soundEffectsEnabled: false, soundEffectsVolume: 0 })
const meters = new WeakMap<MediaStream, AnalyserNode>()
// ALM playback is gated on VideoDecoder (supportsAlmPlayback), so removing it
// is what forces the RTP path; MediaStreamTrackProcessor only gates encoding.
const videoDecoder = Object.getOwnPropertyDescriptor(globalThis, 'VideoDecoder')
let audioContext: AudioContext | undefined
const received: unknown[] = [], observed = new WeakSet<object>()
setInterval(() => {
  for (const connection of PeerManager.getInstance().connections.values()) {
    if (observed.has(connection)) continue
    observed.add(connection)
    connection.on('data', data => {
      if (received.length < 100) received.push({ type: data?.type, ...(data?.type === 'CHAT_MESSAGE' ? { raw: data, valid: !!parseNetworkMessage(data) } : {}) })
    })
  }
}, 100)
async function rms(stream: MediaStream) {
  audioContext ??= new AudioContext()
  await audioContext.resume()
  let analyser = meters.get(stream)
  if (!analyser) {
    analyser = audioContext.createAnalyser(); analyser.fftSize = 4096
    audioContext.createMediaStreamSource(stream).connect(analyser)
    meters.set(stream, analyser)
  }
  const samples = new Float32Array(analyser.fftSize)
  analyser.getFloatTimeDomainData(samples)
  return Math.sqrt(samples.reduce((sum, sample) => sum + sample * sample, 0) / samples.length)
}

Object.assign(window, { liraE2E: {
  async seedDigibotStarterIvs(ivs: DigimonIvs) {
    const userId = getPlayerUserId(useGameStore.getState().localPlayer)
    await updateDigibotProfile(userId, () => {
      const state = getDigibotProfileState(userId)
      const tamer = state.tamers[userId]
      if (!tamer?.starterClaimed || tamer.digimons.length !== 1) {
        throw new Error('Expected a single claimed DigiBot starter before seeding IVs')
      }
      const starter = tamer.digimons[0]
      starter.ivs = { ...ivs }
      starter.ivPercent = Math.round((Object.values(ivs).reduce((sum, iv) => sum + iv, 0) / 186) * 1000) / 10
      saveDigibotProfileState(userId, state)
    })
  },
  snapshot() {
    const game = useGameStore.getState(), media = useMediaStore.getState()
    return {
      roomId: game.roomId, connected: game.isConnected, isHost: game.isHost, isOwner: game.isOwner,
      received, messages: useChatStore.getState().messages,
      connections: [...PeerManager.getInstance().connections].map(([id, connection]) => ({ id, open: connection.open, state: connection.dataChannel?.readyState, buffer: connection.dataChannel?.bufferedAmount, queued: connection.bufferSize })),
      local: game.localPlayer, peers: Object.values(game.remotePlayers),
      zones: useMapStore.getState().mapData.zones,
      board: Object.values(useWhiteboardStore.getState().document.operations)
        .filter(operation => operation.kind === 'element').map(operation => operation.element),
      media: {
        muted: media.isMuted, cameraOff: media.isCameraOff, sharing: media.isScreenSharing,
        deafened: media.isDeafened, noiseEnabled: media.isNoiseSuppressionEnabled,
        rnnoise: media.rnnoiseStatus,
      },
    }
  },
  async rtp() {
    const calls = [...PeerManager.getInstance().mediaCalls.values()]
    return (await Promise.all(calls.map(async call => {
      const report = await call.peerConnection.getStats()
      return [...report.values()].filter(row => row.type === 'inbound-rtp' || row.type === 'outbound-rtp')
        .map(row => ({ ...row, connectionId: call.connectionId, codec: report.get(row.codecId)?.mimeType }))
    }))).flat()
  },
  useRtpOnly(enabled: boolean) {
    if (enabled) Object.defineProperty(globalThis, 'VideoDecoder', { value: undefined, configurable: true })
    else if (videoDecoder) Object.defineProperty(globalThis, 'VideoDecoder', videoDecoder)
    else Reflect.deleteProperty(globalThis, 'VideoDecoder')
  },
  simulateRtpDecoderFailure() {
    const call = [...PeerManager.getInstance().mediaCalls.values()][0]
    const pc = call.peerConnection
    const getStats = pc.getStats.bind(pc)
    pc.getStats = async selector => {
      const report = await getStats(selector)
      if (selector) return report
      const sample = new Map(report)
      for (const [id, row] of report) {
        if (row.type !== 'inbound-rtp' || row.kind !== 'video' || !row.bytesReceived) continue
        sample.set('e2e-failed-codec', { id: 'e2e-failed-codec', type: 'codec', mimeType: 'video/H264' })
        sample.set(id, { ...row, codecId: 'e2e-failed-codec', decoderImplementation: 'NullVideoDecoder',
          framesDecoded: 0, frameWidth: undefined, frameHeight: undefined, framesPerSecond: undefined })
      }
      return sample as unknown as RTCStatsReport
    }
    return call.connectionId
  },
  async audio() {
    const media = useMediaStore.getState()
    const streams = [
      ...Object.entries(media.peerStreams).map(([id, stream]) => ({ id, source: 'call', stream })),
      ...Object.entries(media.peerVoiceStreams).map(([id, stream]) => ({ id, source: 'voice', stream })),
    ]
    const levels = await Promise.all(streams.filter(({ stream }) => stream?.getAudioTracks().length)
      .map(async ({ id, source, stream }) => ({ id, source, rms: await rms(stream!) })))
    const live = Object.entries(media.peerScreenStreams).flatMap(([id, stream]) => {
      const output = almAudioOutput(stream)
      return output ? [{ id, source: 'live', rms: output.level() }] : []
    })
    return [...levels, ...live]
  },
  async outputAudio() {
    return Promise.all(Array.from(document.querySelectorAll('audio'))
      .filter(element => element.srcObject instanceof MediaStream && element.srcObject.getAudioTracks().length)
      .map(async element => ({ muted: element.muted, paused: element.paused, rms: await rms(element.srcObject as MediaStream) })))
  },
  liveDiagnostics() {
    const media = useMediaStore.getState()
    return {
      sharing: media.isScreenSharing,
      screens: Object.values(media.peerScreenStreams).map(stream => ({
        alm: isAlmStream(stream),
        video: stream.getVideoTracks().map(track => ({ state: track.readyState, ...track.getSettings() })),
      })),
      events: appTrail.list().filter(event => event.cat === 'screenshare').slice(-18),
    }
  },
  playback() {
    const media = useMediaStore.getState()
    const remoteTracks = new Set([...Object.values(media.peerStreams), ...Object.values(media.peerScreenStreams)]
      .flatMap(stream => stream?.getVideoTracks().map(track => track.id) || []))
    return Array.from(document.querySelectorAll('video')).filter(video =>
      video.srcObject instanceof MediaStream && video.srcObject.getVideoTracks().some(track => remoteTracks.has(track.id)))
      .map(video => ({ width: video.videoWidth, height: video.videoHeight, frames: video.getVideoPlaybackQuality().totalVideoFrames,
        alm: video.srcObject instanceof MediaStream && isAlmStream(video.srcObject) }))
  },
} })

await import('../../src/bootstrap')
