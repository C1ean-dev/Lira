import Peer, { MediaConnection } from 'peerjs'
import { Player } from '../types/game'
import { useGameStore } from '../store/useGameStore'
import { useMediaStore } from '../store/useMediaStore'
import {
  prioritizeH264HardwareCodec,
  fallbackVideoToVp8,
  prioritizeCodecInSdp,
  isConnectionSendingH264,
  isHardwareAccelerationEnabled,
} from '../media/hardwareCodec'
import { silentAudioTrack } from '../media/silentAudioTrack'
import { djMusicSdp } from './djMusicSdp'
import { opusVoiceSdp } from './opusVoiceSdp'
import { buildIceServers } from './rtcIceServers'
import { DynamicBufferManager } from '../services/DynamicBufferManager'
import { SuperPeerVoiceRelay } from './SuperPeerVoiceRelay'
import { arePlayersCallEligible } from '../engine/proximityCall'
import { diagLog, summarizeStream } from '../utils/diagnosticLogger'
import { logVideoCodecsOnce, watchLiveQuality } from './liveQualityLog'
import { DIRECT_ATTEMPT_MS, RELAY_ATTEMPT_MS, TURN_ICE_RESTART_EVENT, VOICE_QUALITY_SAMPLE_MS, getConnectionTransportInfo, observeVoiceRoute, type VoiceRouteSample } from './rtcTransportPriority'
import {
  CAMERA_CAPS,
  isAlmViewer,
  VideoDegradation,
  activeScreenCaps,
  adaptScreenToEncoder,
  applyCameraCaps,
  applyScreenCaps,
  applyVideoCaps,
  askedHeight,
  beginScreenShare,
  endScreenShare,
  findVideoSender,
  forgetAllViewers,
  forgetViewer,
  liveGuard,
  noteViewRequest,
  screenCaps,
  setCaptureSource,
  setScreenDegradationPreference,
  setScreenShareBitrate,
  setViewerOptInLookup,
  syncScreenCaps,
  takeExpiredRequest,
  viewerMode,
  viewerSend,
  watchScreenShareRamp,
  watchesLive,
} from './videoSendPolicy'

export const MBB_SWITCH_TIMEOUT_MS = 12_000
export const MBB_BIDIRECTIONAL_RTP_GRACE_MS = 2_500

export interface TransportSwitchCallMetadata {
  kind?: 'main'
  liraTransportSwitch?: 'direct' | 'turn'
  replacesConnectionId?: string
  switchSource?: 'manual' | 'auto'
  e2eeMedia?: boolean
}

export interface MakeBeforeBreakSwitchResult {
  ok: boolean
  reason?: string
}

setViewerOptInLookup((peerId) => useGameStore.getState().remotePlayers[peerId]?.liveOptIn === true)

// PeerJS uses trickle ICE. A prefetched pool reproduced one-sided ICE success
// with DTLS/SCTP still connecting in real browser sessions. Collect candidates
// on demand for data channels and media alike.
const ICE_POOL_SIZE = 0

export const ICE_CONNECT_TIMEOUT_MS = 1200
const INCOMING_CALL_NEGOTIATION_GRACE_MS = DIRECT_ATTEMPT_MS + RELAY_ATTEMPT_MS
const OUTGOING_GLARE_WINDOW_MS = INCOMING_CALL_NEGOTIATION_GRACE_MS
const OUTGOING_CONNECTED_GLARE_GRACE_MS = 1500
const TURN_REDIAL_DELAY_MS = 150
const TURN_ANSWERER_REDIAL_DELAY_MS = 350
const callStartedAt = new WeakMap<MediaConnection, number>()
const callConnectedAt = new WeakMap<MediaConnection, number>()
const callEndReasons = new WeakMap<MediaConnection, string>()

export type CallDirection = 'in' | 'out'

export function resolveCallGlare(
  myId: string,
  remoteId: string,
  existingDir: CallDirection | undefined
): 'drop-incoming' | 'replace-with-incoming' {
  if (!existingDir) return 'replace-with-incoming'
  if (existingDir === 'out') {
    return myId < remoteId ? 'drop-incoming' : 'replace-with-incoming'
  }
  return 'replace-with-incoming'
}

const shortTrackId = (id: string | undefined): string | null => {
  if (!id) return null
  return id.length <= 10 ? id : `${id.slice(0, 6)}…${id.slice(-4)}`
}

export const SHARED_RTC_CONFIG: RTCConfiguration = {
  iceServers: buildIceServers(),
  iceTransportPolicy: 'all',
  bundlePolicy: 'max-bundle',
  rtcpMuxPolicy: 'require',
  iceCandidatePoolSize: ICE_POOL_SIZE,
}

export class MediaCallHandler {
  public static readonly VOICE_MIN_JITTER_BUFFER_MS = 40
  public static readonly VOICE_MIN_PLAYOUT_DELAY_SEC = 0.04
  public static readonly VOICE_MAX_PLAYOUT_DELAY_SEC = 0.5
  public static readonly VOICE_MAX_JITTER_BUFFER_MS = 500
  public static readonly VIDEO_MAX_PLAYOUT_DELAY_SEC = 1.5
  public static readonly VIDEO_MAX_JITTER_BUFFER_MS = 1500
  public static readonly DEFAULT_LIVE_BUFFER_MS = 1

  static applyReceiverBuffer(
    pc: RTCPeerConnection,
    videoDelayMs: number,
    audioDelayMs?: number
  ) {
    let safeAudioMs = audioDelayMs
    if (safeAudioMs === undefined) {
      try {
        safeAudioMs = DynamicBufferManager.getInstance().getBuffers().audio.currentMs
      } catch {
        safeAudioMs = Math.min(videoDelayMs, MediaCallHandler.VOICE_MAX_JITTER_BUFFER_MS)
      }
    }
    safeAudioMs = Math.max(MediaCallHandler.VOICE_MIN_JITTER_BUFFER_MS, Math.min(MediaCallHandler.VOICE_MAX_JITTER_BUFFER_MS, safeAudioMs))
    const safeVideoMs = Math.min(videoDelayMs, MediaCallHandler.VIDEO_MAX_JITTER_BUFFER_MS)
    const audioDelaySec = Math.max(MediaCallHandler.VOICE_MIN_PLAYOUT_DELAY_SEC, Math.min(MediaCallHandler.VOICE_MAX_PLAYOUT_DELAY_SEC, safeAudioMs / 1000))
    const videoDelaySec = Math.max(0.001, Math.min(MediaCallHandler.VIDEO_MAX_PLAYOUT_DELAY_SEC, safeVideoMs / 1000))
    try {
      if (pc && pc.getReceivers) {
        pc.getReceivers().forEach((receiver) => {
          const isAudio = (receiver as any).track?.kind === 'audio'
          const delaySec = isAudio ? audioDelaySec : videoDelaySec
          const jitterMs = isAudio ? safeAudioMs : safeVideoMs
          try {
            ;(receiver as any).playoutDelayHint = delaySec
          } catch (e) {}
          try {
            if ('jitterBufferTarget' in receiver) {
              ;(receiver as any).jitterBufferTarget = jitterMs
            }
          } catch (e) {}
        })
      }
    } catch (e) {}
  }

  public static readonly directPeerStreams: Map<string, MediaStream> = new Map()

  public static switchPeerToRelayStream(peerId: string, relayStream: MediaStream): void {
    const currentStream = useMediaStore.getState().peerStreams[peerId]
    if (currentStream && currentStream !== relayStream) {
      MediaCallHandler.directPeerStreams.set(peerId, currentStream)
      // Regra 3: Silencia o áudio da rota direta para eliminar eco/comb filtering
      currentStream.getAudioTracks().forEach((track) => {
        track.enabled = false
      })
    }
    useMediaStore.getState().setPeerStream(peerId, relayStream)
    console.log(`[VoiceRelay] Stream de ${peerId} chaveada para relay do Super-Peer (rota direta em standby)`)
    diagLog('p2p', 'voice-relay.switched-to-relay', { peerId })
  }

  public static restorePeerDirectStream(peerId: string): void {
    const directStream = MediaCallHandler.directPeerStreams.get(peerId)
    if (directStream) {
      MediaCallHandler.directPeerStreams.delete(peerId)
      const tracks = directStream.getAudioTracks()
      const isDead = tracks.length === 0 || tracks.every((track) => track.readyState === 'ended')
      if (isDead) {
        console.warn(`[VoiceRelay] Stream direta de ${peerId} possui tracks finalizadas; descartando stream morta`)
        SuperPeerVoiceRelay.getInstance().stopRelay(peerId)
        return
      }

      // Regra 3 & 4: Reativa o áudio da rota direta original
      tracks.forEach((track) => {
        track.enabled = true
      })
      useMediaStore.getState().setPeerStream(peerId, directStream)
      console.log(`[VoiceRelay] Stream direta de ${peerId} restaurada com sucesso`)
      diagLog('p2p', 'voice-relay.restored-direct', { peerId })
    }
  }

  private static buildOutboundStream(peerId?: string): MediaStream {
    const isSharing = useMediaStore.getState().isScreenSharing
    const screenStream = useMediaStore.getState().localScreenStream
    const localStream = useMediaStore.getState().localStream
    const isMuted = useMediaStore.getState().isMuted

    if (localStream) {
      localStream.getAudioTracks().forEach((t) => {
        t.enabled = !isMuted
      })
    }

    if (isSharing) {
      const combined = new MediaStream()
      const liveAudioTrack = screenStream?.getAudioTracks().find(
        (track) => (track as any).__screenShareLiveAudio === true && track.readyState !== 'ended'
      )
      if (liveAudioTrack) {
        const audio = MediaCallHandler.audioTrackFor(peerId, liveAudioTrack)
        if (audio) combined.addTrack(audio)
      } else {
        const silent = MediaCallHandler.quietAudioTrack()
        if (silent) combined.addTrack(silent)
      }
      const videoTracks = screenStream?.getVideoTracks() || localStream?.getVideoTracks() || []
      videoTracks.forEach((t) => combined.addTrack(t))
      return combined
    }
    return localStream || new MediaStream()
  }

  private static liveAudioTrack(): MediaStreamTrack | null {
    const media = useMediaStore.getState()
    if (!media.isScreenSharing) return null
    return (
      media.localScreenStream?.getAudioTracks?.().find((track) => (track as any).__screenShareLiveAudio === true && track.readyState !== 'ended') ??
      null
    )
  }

  private static quietAudioTrack(): MediaStreamTrack | null {
    // The microphone already travels over the auxiliary live-voice call.
    // Reusing it here plays the presenter twice when this stream is rendered.
    return silentAudioTrack()
  }

  private static audioTrackFor(peerId: string | undefined, track: MediaStreamTrack): MediaStreamTrack | null {
    if (isAlmViewer(peerId)) return MediaCallHandler.quietAudioTrack()
    let source = track
    if ((source as any).__screenShareLiveAudio !== true && useMediaStore.getState().isScreenSharing) {
      const liveAudio = MediaCallHandler.liveAudioTrack()
      if (!liveAudio) return MediaCallHandler.quietAudioTrack()
      source = liveAudio
    }
    if ((source as any).__screenShareLiveAudio !== true || watchesLive(peerId)) return source
    return MediaCallHandler.quietAudioTrack()
  }

  static applyEncoderCaps(pc: RTCPeerConnection, maxBitrate?: number, maxFramerate?: number, peerId?: string) {
    if (!pc || typeof pc.getSenders !== 'function') return
    const sharing = maxBitrate === undefined && maxFramerate === undefined && activeScreenCaps() !== null
    try {
      pc.getSenders().forEach((sender) => {
        if (!sender.track || sender.track.kind !== 'video') return
        if (sharing) {
          applyScreenCaps(sender, peerId)
        } else {
          applyVideoCaps(
            sender,
            {
              maxBitrate: maxBitrate ?? CAMERA_CAPS.maxBitrate,
              maxFramerate: maxFramerate ?? CAMERA_CAPS.maxFramerate,
            },
            'maintain-framerate'
          )
        }
      })
    } catch (e) {}

    try {
      prioritizeH264HardwareCodec(pc)
    } catch (e) {}
  }

  private static audioCodecStats(stats: RTCStatsReport, codecId?: string) {
    const codec = codecId ? stats.get(codecId) : undefined
    const mimeType: string | null = codec?.mimeType ?? null
    const opusFecAdvertised = mimeType?.toLowerCase() === 'audio/opus'
      ? /(?:^|;)\s*useinbandfec\s*=\s*1\s*(?:;|$)/i.test(codec.sdpFmtpLine ?? '')
      : null
    return { mimeType, opusFecAdvertised }
  }

  static logSenderSnapshot(mediaCalls: Map<string, MediaConnection>, reason: string) {
    mediaCalls.forEach((call, peerId) => {
      try {
        const pc = (call as unknown as { peerConnection?: RTCPeerConnection }).peerConnection
        if (!pc || typeof pc.getSenders !== 'function') return
        let senders: unknown[] = []
        try {
          senders = pc.getSenders().map((s) => ({
            kind: s.track?.kind ?? null,
            enabled: s.track ? !!s.track.enabled : null,
            ready: s.track ? s.track.readyState : null,
            id: shortTrackId(s.track?.id),
          }))
        } catch {
          return
        }
        let transport: unknown = null
        try {
          const tpc = pc as RTCPeerConnection
          transport = {
            ice: (tpc as any).iceConnectionState ?? null,
            conn: (tpc as any).connectionState ?? null,
            sig: (tpc as any).signalingState ?? null,
            transceivers:
              typeof tpc.getTransceivers === 'function'
                ? tpc.getTransceivers().map((t: any) => ({
                    kind: t.receiver?.track?.kind ?? t.sender?.track?.kind ?? t.kind ?? null,
                    dir: t.direction ?? null,
                    cur: t.currentDirection ?? null,
                  }))
                : null,
          }
        } catch {}
        diagLog('p2p', 'sender-state', { toPeer: peerId, reason, senders, transport })
        try {
          pc.getStats().then(
            (stats) => {
              const outbound: Record<string, unknown> = {}
              try {
                stats.forEach((r: any) => {
                  if (r && r.type === 'outbound-rtp' && !r.isRemote && (r.kind === 'audio' || r.kind === 'video')) {
                    const codec = r.kind === 'audio' ? MediaCallHandler.audioCodecStats(stats, r.codecId) : undefined
                    outbound[r.kind] = {
                      bytesSent: r.bytesSent ?? null,
                      packetsSent: r.packetsSent ?? null,
                      framesSent: r.framesSent ?? null,
                      ...(codec && { codec: codec.mimeType, remoteOpusFecAdvertised: codec.opusFecAdvertised }),
                    }
                  }
                })
              } catch {}
              diagLog('p2p', 'sender-stats', { toPeer: peerId, reason, outbound })
            },
            () => {}
          )
        } catch {}
      } catch {}
    })
  }

  static watchRemoteTracks(pc: RTCPeerConnection | null | undefined, peerId: string, side: 'in' | 'out') {
    if (!pc || typeof pc.addEventListener !== 'function') return
    try {
      pc.addEventListener('track', (evt) => {
        try {
          const track = (evt as RTCTrackEvent).track as MediaStreamTrack | undefined
          if (!track || (track as any).__diagWatched) return
          ;(track as any).__diagWatched = true
          diagLog('p2p', 'call.remote-track', {
            fromPeer: peerId,
            side,
            kind: track.kind,
            muted: track.muted,
            ready: track.readyState,
            id: shortTrackId(track.id),
          })
          const onState = () => {
            try {
              diagLog('p2p', 'call.remote-track-state', {
                fromPeer: peerId,
                side,
                kind: track.kind,
                muted: track.muted,
                ready: track.readyState,
                id: shortTrackId(track.id),
              })
            } catch {}
          }
          track.addEventListener('mute', onState)
          track.addEventListener('unmute', onState)
          track.addEventListener('ended', onState)
        } catch {}
      })
    } catch {}
  }

  static isDjTransportReady(pc: RTCPeerConnection | null | undefined) {
    if (!pc || ['disconnected', 'failed', 'closed'].includes(pc.iceConnectionState)) return false
    return pc.connectionState === 'connected' ||
      (pc.connectionState == null && ['connected', 'completed'].includes(pc.iceConnectionState))
  }

  static evaluateCallReadiness(
    pc: RTCPeerConnection | null | undefined,
    remoteStream: MediaStream | null | undefined,
    isDjBot: boolean = false
  ) {
    const senders = (() => {
      try {
        return pc && typeof pc.getSenders === 'function' ? pc.getSenders() : []
      } catch {
        return []
      }
    })()
    const receivers = (() => {
      try {
        return pc && typeof pc.getReceivers === 'function' ? pc.getReceivers() : []
      } catch {
        return []
      }
    })()
    const transceivers = (() => {
      try {
        return pc && typeof pc.getTransceivers === 'function' ? pc.getTransceivers() : []
      } catch {
        return []
      }
    })()

    const isUsableTrack = (track: MediaStreamTrack | null | undefined, kind: 'audio' | 'video') =>
      !!track && track.kind === kind && track.readyState !== 'ended'

    const senderIsAllowed = (sender: RTCRtpSender | undefined) => {
      if (!sender) return false
      const matching = transceivers.find((t: any) => t?.sender === sender)
      const direction = matching?.currentDirection || matching?.direction
      return direction !== 'recvonly' && direction !== 'inactive'
    }

    const receiverIsAllowed = (receiver: RTCRtpReceiver | undefined) => {
      if (!receiver) return false
      const matching = transceivers.find((t: any) => t?.receiver === receiver)
      const direction = matching?.currentDirection || matching?.direction
      return direction !== 'sendonly' && direction !== 'inactive'
    }

    const audioSender = senders.find((sender) => isUsableTrack(sender.track, 'audio') && senderIsAllowed(sender))
    const videoSender = senders.find((sender) => isUsableTrack(sender.track, 'video') && senderIsAllowed(sender))
    const audioReceiver = receivers.find((receiver) => isUsableTrack(receiver.track, 'audio') && receiverIsAllowed(receiver))
    const videoReceiver = receivers.find((receiver) => isUsableTrack(receiver.track, 'video') && receiverIsAllowed(receiver))

    const remoteAudio = (() => {
      try {
        return !!remoteStream?.getAudioTracks?.().some((track) => isUsableTrack(track, 'audio'))
      } catch {
        return false
      }
    })()
    const remoteVideo = (() => {
      try {
        return !!remoteStream?.getVideoTracks?.().some((track) => isUsableTrack(track, 'video'))
      } catch {
        return false
      }
    })()

    const iceState = (pc as any)?.iceConnectionState
    const connectionState = (pc as any)?.connectionState
    const signalingState = (pc as any)?.signalingState
    const transportReady = isDjBot
      ? MediaCallHandler.isDjTransportReady(pc)
      : iceState === 'connected' || iceState === 'completed' || connectionState === 'connected'
    const signalingReady = signalingState === undefined || signalingState === null || signalingState === 'stable'
    const sendAudioReady = isDjBot || !!audioSender
    const sendVideoReady = !!videoSender
    const receiveAudioReady = remoteAudio && (!audioReceiver || receiverIsAllowed(audioReceiver))
    const receiveVideoReady = remoteVideo && (!videoReceiver || receiverIsAllowed(videoReceiver))

    const ok = isDjBot
      ? (transportReady && signalingReady && (receiveAudioReady || remoteAudio || !!audioReceiver))
      : (transportReady && signalingReady && sendAudioReady && receiveAudioReady)

    return {
      ok,
      transportReady,
      signalingReady,
      sendAudioReady,
      receiveAudioReady,
      sendVideoReady,
      receiveVideoReady,
      iceState: iceState ?? null,
      connectionState: connectionState ?? null,
      signalingState: signalingState ?? null,
    }
  }

  static async evaluateAudioRtpReadiness(
    pc: RTCPeerConnection | null | undefined,
    isDjBot: boolean = false,
    requireBidirectional: boolean = false
  ) {
    if (!pc || typeof pc.getStats !== 'function') {
      return { available: false, ready: true, outboundAudio: false, inboundAudio: false }
    }
    try {
      const stats = await pc.getStats()
      let outboundAudio = false
      let inboundAudio = false
      stats.forEach((report: any) => {
        if (!report) return
        const kind = report.kind || report.mediaType
        if (kind !== 'audio') return
        if (report.type === 'outbound-rtp' && !report.isRemote) outboundAudio = true
        if (report.type === 'inbound-rtp' && !report.isRemote) inboundAudio = true
      })
      return {
        available: true,
        ready: isDjBot ? true : requireBidirectional ? (outboundAudio && inboundAudio) : (outboundAudio || inboundAudio),
        outboundAudio,
        inboundAudio,
      }
    } catch {
      return { available: false, ready: true, outboundAudio: false, inboundAudio: false }
    }
  }

  public static readonly callRetryCounts = new Map<string, number>()
  private static readonly vp8Peers = new WeakMap<Map<string, MediaConnection>, Set<string>>()

  static preferVp8ForPeer(mediaCalls: Map<string, MediaConnection>, peerId: string): boolean {
    const peers = this.vp8Peers.get(mediaCalls) ?? new Set<string>()
    if (peers.has(peerId)) return false
    peers.add(peerId)
    this.vp8Peers.set(mediaCalls, peers)
    return true
  }

  static clearVideoPreference(mediaCalls: Map<string, MediaConnection>, peerId?: string): void {
    if (peerId === undefined) this.vp8Peers.delete(mediaCalls)
    else this.vp8Peers.get(mediaCalls)?.delete(peerId)
  }

  private static zoneVideoSdp(sdp: string, mediaCalls: Map<string, MediaConnection>, peerId: string): string {
    return this.vp8Peers.get(mediaCalls)?.has(peerId) ? fallbackVideoToVp8(sdp) : prioritizeCodecInSdp(sdp)
  }
  public static readonly callRetryTimers = new Map<string, any>()
  public static readonly iceDisconnectTimers = new Map<string, any>()
  private static readonly standbyCalls = new Map<
    string,
    {
      call: MediaConnection
      source: 'manual' | 'auto'
      cancel: (reason: string) => void
      onPreviousCallLost?: () => void
    }
  >()

  static hasStandbyCall(peerId: string): boolean {
    return this.standbyCalls.has(peerId)
  }

  static getStandbyCall(peerId: string): MediaConnection | undefined {
    return this.standbyCalls.get(peerId)?.call
  }

  static cancelStandbyCall(peerId: string, reason = 'cancelled'): void {
    const entry = this.standbyCalls.get(peerId)
    if (entry) entry.cancel(reason)
  }

  static cancelAllStandbyCalls(reason = 'cancelled'): void {
    for (const entry of [...this.standbyCalls.values()]) {
      entry.cancel(reason)
    }
  }

  static clearCallRetryTimer(peerId: string) {
    const timer = this.callRetryTimers.get(peerId)
    if (timer) {
      clearTimeout(timer)
      this.callRetryTimers.delete(peerId)
    }
  }

  static clearIceDisconnectTimer(peerId: string) {
    const timer = this.iceDisconnectTimers.get(peerId)
    if (timer) {
      clearTimeout(timer)
      this.iceDisconnectTimers.delete(peerId)
    }
  }

  static setupCallLifecycle({
    call,
    peerId,
    direction,
    remotePlayerName,
    mediaCalls,
    endMediaCallWithPeer,
    onCallConnected,
    attemptRedialIfEligible,
    onPeerConnectionReady,
    initialRemoteStream,
    skipBufferReset = false,
  }: {
    call: MediaConnection
    peerId: string
    direction: 'in' | 'out'
    remotePlayerName?: string
    mediaCalls: Map<string, MediaConnection>
    endMediaCallWithPeer: (peerId: string) => void
    onCallConnected?: (peerId: string) => void
    attemptRedialIfEligible?: () => void
    onPeerConnectionReady?: (peerId: string, pc: RTCPeerConnection, call: MediaConnection) => boolean | void
    initialRemoteStream?: MediaStream | null
    skipBufferReset?: boolean
  }) {
    const pc = (call as any).peerConnection as RTCPeerConnection | undefined
    // PeerJS installs tracks synchronously and negotiates asynchronously.
    // Attach the transforms in this task before the first SDP is sent.
    if (onPeerConnectionReady && (!pc || onPeerConnectionReady(peerId, pc, call) === false)) {
      if (mediaCalls.get(peerId) === call) mediaCalls.delete(peerId)
      try { call.close() } catch {}
      useGameStore.getState().setCallState(peerId, 'failed')
      return
    }
    if (pc) {
      try {
        prioritizeH264HardwareCodec(pc)
        if (pc.addEventListener) {
          pc.addEventListener('negotiationneeded', () => {
            prioritizeH264HardwareCodec(pc)
          })
        }
      } catch (e) {}

      MediaCallHandler.watchRemoteTracks(pc, peerId, direction)

      if (activeScreenCaps() && viewerMode(peerId) === 'off') {
        try {
          const videoSender = findVideoSender(pc)
          if (videoSender) applyScreenCaps(videoSender, peerId)
        } catch (e) {}
      }
    }
    logVideoCodecsOnce()

    const applyBuffer = () => {
      if (!pc) return
      const bufs = DynamicBufferManager.getInstance().getBuffers()
      MediaCallHandler.applyReceiverBuffer(pc, bufs.video.currentMs, bufs.audio.currentMs)
    }

    try {
      if (pc && pc.addEventListener) {
        pc.addEventListener('track', () => {
          setTimeout(applyBuffer, 50)
        })
      }
    } catch (e) {}

    if (!skipBufferReset) {
      if (mediaCalls.size <= 1) {
        DynamicBufferManager.getInstance().resetForNewCall()
      } else {
        DynamicBufferManager.getInstance().resetForPeer(peerId)
      }
    }

    let isConnected = false
    let iceTimeout: any = null
    let disconnectGraceTimer: any = null
    let readinessTimeout: any = null
    let qualityTimer: ReturnType<typeof setInterval> | undefined
    let readinessPollTimer: any = null
    let remoteStream: MediaStream | null = initialRemoteStream ?? null
    let lastReadinessSignature = ''
    let readinessStatsInFlight = false
    let tryFinalizeReadiness: (reason: string) => void = () => {}

    const clearLocalTimers = () => {
      if (iceTimeout) {
        clearTimeout(iceTimeout)
        iceTimeout = null
      }
      if (disconnectGraceTimer) {
        clearTimeout(disconnectGraceTimer)
        disconnectGraceTimer = null
      }
      if (readinessTimeout) {
        clearTimeout(readinessTimeout)
        readinessTimeout = null
      }
      if (readinessPollTimer) {
        clearInterval(readinessPollTimer)
        readinessPollTimer = null
      }
    }

    const isDjBot = peerId.startsWith('dj-') || !!useGameStore.getState().remotePlayers[peerId]?.isDjBot
    const startedAt = Date.now()
    callStartedAt.set(call, startedAt)
    const isCurrent = () => mediaCalls.get(peerId) === call
    const transport = () => ({
      connectionId: call.connectionId,
      iceState: pc?.iceConnectionState,
      connectionState: pc?.connectionState,
      signalingState: pc?.signalingState,
      elapsedMs: Date.now() - startedAt,
    })
    const logTransport = (event: string) => {
      if (isCurrent()) diagLog('p2p', 'call.transport-state', { withPeer: peerId, direction, event, ...transport() }, call.connectionId)
    }
    const stopQualitySampling = () => clearInterval(qualityTimer)
    const startQualitySampling = () => {
      if (isDjBot || typeof pc?.getStats !== 'function') return
      let sampling = false
      qualityTimer = setInterval(async () => {
        if (!isCurrent()) { stopQualitySampling(); return }
        if (sampling) return
        sampling = true
        await MediaCallHandler.logReceiverSnapshot(call, peerId, 'periodic', isCurrent)
        sampling = false
      }, VOICE_QUALITY_SAMPLE_MS)
    }

    const markConnected = (reason: string) => {
      if (mediaCalls.get(peerId) !== call) return
      clearLocalTimers()
      MediaCallHandler.clearIceDisconnectTimer(peerId)
      MediaCallHandler.callRetryCounts.delete(peerId)
      MediaCallHandler.clearCallRetryTimer(peerId)

      if (!isConnected) {
        isConnected = true
        callConnectedAt.set(call, Date.now())
        startQualitySampling()
        console.log(`[Zone Call] Connected (${direction}) with ${remotePlayerName || peerId} (${reason})`)
        diagLog('p2p', direction === 'out' ? 'call.outgoing-connected' : 'call.incoming-connected', {
          withPeer: peerId,
          fromPeer: peerId,
          reason,
          ...transport(),
        })
        MediaCallHandler.logSenderSnapshot(mediaCalls, direction === 'out' ? 'outgoing-connected' : 'incoming-connected')
        if (pc) {
          MediaCallHandler.applyEncoderCaps(pc, undefined, undefined, peerId)
          if (activeScreenCaps()) {
            if (viewerMode(peerId) !== 'off') watchScreenShareRamp(pc, peerId, 'join')
            MediaCallHandler.watchLive(mediaCalls, call, pc, peerId)
          }
        }
        const mediaState = useMediaStore.getState()
        const screenAudioTrack = MediaCallHandler.liveAudioTrack()
        const localAudioTrack = screenAudioTrack || (mediaState.isScreenSharing
          ? MediaCallHandler.quietAudioTrack()
          : mediaState.localStream?.getAudioTracks?.()[0]) || null
        if (!isDjBot) {
          MediaCallHandler.replaceAudioTrack(mediaCalls, localAudioTrack, 'connected-reconcile', peerId)
        }
        applyBuffer()
        if (remoteStream) {
          useMediaStore.getState().setPeerStream(peerId, remoteStream)
        } else if (isDjBot) {
          const rxTrack = pc?.getReceivers?.().find((r) => r.track?.kind === 'audio' && r.track.readyState !== 'ended')?.track
          if (rxTrack) {
            useMediaStore.getState().setPeerStream(peerId, new MediaStream([rxTrack]))
          }
        }
        onCallConnected?.(peerId)
      }
      useGameStore.getState().setCallState(peerId, 'connected')
    }

    tryFinalizeReadiness = (reason: string) => {
      if (mediaCalls.get(peerId) !== call) return
      if (isConnected) {
        // An established call may temporarily lose ICE during capture startup.
        // Restore its state and cancel the previous grace timer on recovery,
        // without re-running media setup or creating another voice call.
        const ice = pc?.iceConnectionState
        const connection = pc?.connectionState
        const transportRecovered = isDjBot ? MediaCallHandler.isDjTransportReady(pc) :
          (ice === 'connected' || ice === 'completed' || connection === 'connected') &&
            !['disconnected', 'failed', 'closed'].includes(ice ?? '') &&
            !['disconnected', 'failed', 'closed'].includes(connection ?? '')
        if (transportRecovered) {
          if (isDjBot && remoteStream?.getAudioTracks().some((track) => track.readyState !== 'ended')) {
            const mediaState = useMediaStore.getState()
            if (mediaState.peerStreams[peerId] !== remoteStream) mediaState.setPeerStream(peerId, remoteStream)
          }
          markConnected(`transport-recovered:${reason}`)
        }
        return
      }
      const readiness = MediaCallHandler.evaluateCallReadiness(pc, remoteStream, isDjBot)
      const signature = JSON.stringify(readiness)
      if (signature !== lastReadinessSignature) {
        lastReadinessSignature = signature
        diagLog('p2p', readiness.ok ? 'call.readiness-ready' : 'call.readiness-pending', {
          withPeer: peerId,
          direction,
          reason,
          ...readiness,
        })
      }
      if (!readiness.ok || readinessStatsInFlight) return

      if (!pc || typeof pc.getStats !== 'function') {
        markConnected(`media-ready:${reason}`)
        return
      }

      readinessStatsInFlight = true
      void MediaCallHandler.evaluateAudioRtpReadiness(pc, isDjBot).then((stats) => {
        readinessStatsInFlight = false
        if (isConnected || mediaCalls.get(peerId) !== call) return
        if (isDjBot && !MediaCallHandler.isDjTransportReady(pc)) return
        if (!stats.ready) {
          diagLog('p2p', 'call.readiness-audio-stats-pending', {
            withPeer: peerId,
            direction,
            reason,
            ...stats,
          })
          return
        }
        diagLog('p2p', 'call.readiness-audio-stats-ready', {
          withPeer: peerId,
          direction,
          reason,
          ...stats,
        })
        markConnected(`media-ready:${reason}`)
      })
    }

    const handleCallFailure = (reason: string) => {
      clearLocalTimers()
      stopQualitySampling()
      MediaCallHandler.clearIceDisconnectTimer(peerId)
      if (mediaCalls.get(peerId) !== call) return

      const activeStandby = MediaCallHandler.standbyCalls.get(peerId)
      if (activeStandby && activeStandby.call !== call) {
        isConnected = false
        callEndReasons.set(call, reason)
        diagLog('p2p', 'call.previous-closed-during-mbb', {
          withPeer: peerId,
          standbyConnectionId: activeStandby.call.connectionId,
          reason,
          ...transport(),
        })
        mediaCalls.delete(peerId)
        try {
          call.close()
        } catch {}
        activeStandby.onPreviousCallLost?.()
        return
      }

      isConnected = false
      callEndReasons.set(call, reason)
      console.warn(`[Zone Call] Call (${direction}) with ${remotePlayerName || peerId} degraded/failed (${reason})`)
      diagLog('p2p', direction === 'out' ? 'call.outgoing-failed' : 'call.incoming-failed', {
        withPeer: peerId,
        fromPeer: peerId,
        reason,
        ...transport(),
      })

      endMediaCallWithPeer(peerId)

      const localPlayer = useGameStore.getState().localPlayer
      const remotePlayer = useGameStore.getState().remotePlayers[peerId]
      const stillInSameZone = Boolean(
        remotePlayer && arePlayersCallEligible(localPlayer, remotePlayer, true).eligible
      )

      if (stillInSameZone) {
        const retries = (MediaCallHandler.callRetryCounts.get(peerId) || 0) + 1
        if (retries <= 3) {
          MediaCallHandler.callRetryCounts.set(peerId, retries)
          useGameStore.getState().setCallState(peerId, 'reconnecting')
          const fastTurnRedial = retries === 1 && reason.startsWith('turn-ice-restart-')
          // Give the previous caller the first chance to redial.
          const firstTurnDelay = direction === 'out' ? TURN_REDIAL_DELAY_MS : TURN_ANSWERER_REDIAL_DELAY_MS
          const backoff = fastTurnRedial ? firstTurnDelay : Math.min(3000, 1000 * Math.pow(1.5, retries - 1))
          console.log(`[Zone Call] Scheduling auto-recovery with ${remotePlayerName || peerId} (attempt ${retries}/3 in ${backoff}ms)...`)
          diagLog('p2p', 'call.redial-scheduled', {
            withPeer: peerId, reason, attempt: retries, delayMs: backoff, ...transport(),
          })

          MediaCallHandler.clearCallRetryTimer(peerId)
          const retryTimer = setTimeout(() => {
            MediaCallHandler.callRetryTimers.delete(peerId)
            attemptRedialIfEligible?.()
          }, backoff)
          MediaCallHandler.callRetryTimers.set(peerId, retryTimer)
        } else {
          MediaCallHandler.callRetryCounts.delete(peerId)
          useGameStore.getState().setCallState(peerId, 'failed')
          console.warn(`[Zone Call] Auto-recovery retries exhausted for ${remotePlayerName || peerId}`)
        }
      } else {
        MediaCallHandler.callRetryCounts.delete(peerId)
        useGameStore.getState().setCallState(peerId, 'idle')
      }
    }

    if (pc && pc.addEventListener) {
      logTransport('setup')
      pc.addEventListener(TURN_ICE_RESTART_EVENT, () => {
        if (!isCurrent() || !isConnected) return
        if (getConnectionTransportInfo(call)?.iceRestartPending) {
          useGameStore.getState().setCallState(peerId, 'reconnecting')
        } else {
          tryFinalizeReadiness('turn-ice-restart')
        }
      })
      pc.addEventListener('signalingstatechange', () => logTransport('signaling'))
      pc.addEventListener('iceconnectionstatechange', () => {
        if (mediaCalls.get(peerId) !== call) return
        logTransport('ice')
        const s = pc.iceConnectionState
        if (s === 'connected' || s === 'completed') {
          tryFinalizeReadiness('ice=' + s)
        } else if (s === 'disconnected') {
          if (isConnected) {
            useGameStore.getState().setCallState(peerId, 'reconnecting')
            if (!disconnectGraceTimer) {
              disconnectGraceTimer = setTimeout(() => {
                disconnectGraceTimer = null
                if (!getConnectionTransportInfo(call)?.iceRestartPending &&
                  ['disconnected', 'failed'].includes(pc.iceConnectionState)) {
                  handleCallFailure('ice=disconnected-timeout')
                }
              }, 3500)
            }
          }
        } else if (s === 'failed') {
          handleCallFailure('ice=failed')
        }
      })

      pc.addEventListener('connectionstatechange', () => {
        if (mediaCalls.get(peerId) !== call) return
        logTransport('connection')
        const s = pc.connectionState
        if (s === 'connected') {
          tryFinalizeReadiness('pc=connected')
        } else if (s === 'failed' || s === 'closed') {
          handleCallFailure('pc=' + s)
        }
      })
    }

    iceTimeout = setTimeout(() => {
      try {
        const s = pc?.iceConnectionState
        if (s === 'connected' || s === 'completed') {
          tryFinalizeReadiness('late-ice=' + s)
        }
      } catch (e) {}
    }, ICE_CONNECT_TIMEOUT_MS)

    call.on('stream', (incomingStream) => {
      if (mediaCalls.get(peerId) !== call) {
        diagLog('p2p', 'call.remote-stream-stale', { fromPeer: peerId })
        return
      }
      if (pc?.iceConnectionState !== 'failed' && pc?.connectionState !== 'failed') {
        remoteStream = incomingStream
      }
      applyBuffer()
      diagLog('p2p', 'call.remote-stream', {
        fromPeer: peerId,
        tracks: summarizeStream(incomingStream),
      })
      void MediaCallHandler.logReceiverSnapshot(call, peerId, 'remote-stream', isCurrent)
      tryFinalizeReadiness('remote-stream')
    })

    call.on('close', () => {
      clearLocalTimers()
      stopQualitySampling()
      const reason = callEndReasons.get(call) ?? getConnectionTransportInfo(call)?.closeReason ?? 'call-closed'
      diagLog('p2p', 'call.closed', {
        withPeer: peerId,
        current: mediaCalls.get(peerId) === call,
        reason,
        ...transport(),
      })
      if (mediaCalls.get(peerId) === call) {
        handleCallFailure(reason)
      }
    })

    call.on('error', (err) => {
      clearLocalTimers()
      stopQualitySampling()
      diagLog('p2p', 'call.error', {
        withPeer: peerId,
        current: mediaCalls.get(peerId) === call,
        error: String((err as any)?.message || err || ''),
      })
      if (mediaCalls.get(peerId) === call) {
        handleCallFailure('call-error')
      }
    })

    if (initialRemoteStream !== undefined) {
      markConnected('mbb-promoted')
    } else {
      readinessTimeout = setTimeout(() => {
        if (!isConnected) {
          handleCallFailure('media-readiness-timeout')
        }
      }, 12000)
      readinessPollTimer = setInterval(() => {
        tryFinalizeReadiness('readiness-poll')
      }, 250)
    }
  }

  static setupStandbyLifecycle({
    call,
    peerId,
    direction,
    source,
    remotePlayerName,
    mediaCalls,
    endMediaCallWithPeer,
    onCallConnected,
    attemptRedialIfEligible,
    onPeerConnectionReady,
    onPromoted,
    onFailed,
    timeoutMs = MBB_SWITCH_TIMEOUT_MS,
  }: {
    call: MediaConnection
    peerId: string
    direction: 'in' | 'out'
    source: 'manual' | 'auto'
    remotePlayerName?: string
    mediaCalls: Map<string, MediaConnection>
    endMediaCallWithPeer: (peerId: string) => void
    onCallConnected?: (peerId: string) => void
    attemptRedialIfEligible?: () => void
    onPeerConnectionReady?: (peerId: string, pc: RTCPeerConnection, call: MediaConnection) => boolean | void
    onPromoted?: (stream: MediaStream | null) => void
    onFailed?: (reason: string) => void
    timeoutMs?: number
  }) {
    const pc = (call as any).peerConnection as RTCPeerConnection | undefined
    if (onPeerConnectionReady && (!pc || onPeerConnectionReady(peerId, pc, call) === false)) {
      try {
        call.close()
      } catch {}
      onFailed?.('security_failed')
      return
    }
    if (pc) {
      try {
        prioritizeH264HardwareCodec(pc)
      } catch {}
      MediaCallHandler.watchRemoteTracks(pc, peerId, direction)
    }

    let settled = false
    let checkInFlight = false
    let previousCallLost = false
    let standbyStream: MediaStream | null = (call as any).remoteStream ?? null
    let pollTimer: any = null
    let timeoutTimer: any = null
    const standbyStartedAt = Date.now()

    const onStream = (incoming: MediaStream) => {
      if (settled) return
      standbyStream = incoming
      void tryPromote()
    }
    const onIceState = () => {
      if (settled || !pc) return
      const s = pc.iceConnectionState
      if (s === 'connected' || s === 'completed') void tryPromote()
      else if (s === 'failed' || s === 'closed') abort('switch_failed')
    }
    const onConnState = () => {
      if (settled || !pc) return
      const s = pc.connectionState
      if (s === 'connected') void tryPromote()
      else if (s === 'failed' || s === 'closed') abort('switch_failed')
    }
    const onClose = () => abort('switch_failed')
    const onError = () => abort('switch_failed')

    const cleanup = () => {
      if (pollTimer) {
        clearInterval(pollTimer)
        pollTimer = null
      }
      if (timeoutTimer) {
        clearTimeout(timeoutTimer)
        timeoutTimer = null
      }
      if (MediaCallHandler.standbyCalls.get(peerId)?.call === call) {
        MediaCallHandler.standbyCalls.delete(peerId)
      }
      try {
        ;(call as any).off?.('stream', onStream)
        ;(call as any).off?.('close', onClose)
        ;(call as any).off?.('error', onError)
        ;(call as any).removeListener?.('stream', onStream)
        ;(call as any).removeListener?.('close', onClose)
        ;(call as any).removeListener?.('error', onError)
      } catch {}
      if (pc && pc.removeEventListener) {
        try {
          pc.removeEventListener('iceconnectionstatechange', onIceState)
          pc.removeEventListener('connectionstatechange', onConnState)
        } catch {}
      }
    }

    const abort = (reason: string) => {
      if (settled) return
      settled = true
      cleanup()
      diagLog('p2p', 'call.mbb-standby-aborted', {
        withPeer: peerId,
        connectionId: call.connectionId,
        direction,
        source,
        reason,
      })
      try {
        call.close()
      } catch {}
      onFailed?.(reason)

      if (previousCallLost && !mediaCalls.has(peerId)) {
        useMediaStore.getState().removePeerStream(peerId)
        const localPlayer = useGameStore.getState().localPlayer
        const remotePlayer = useGameStore.getState().remotePlayers[peerId]
        const stillInSameZone = Boolean(
          remotePlayer && arePlayersCallEligible(localPlayer, remotePlayer, true).eligible
        )
        if (stillInSameZone && attemptRedialIfEligible) {
          const retries = (MediaCallHandler.callRetryCounts.get(peerId) || 0) + 1
          if (retries <= 3) {
            MediaCallHandler.callRetryCounts.set(peerId, retries)
            useGameStore.getState().setCallState(peerId, 'reconnecting')
            const backoff = Math.min(3000, 1000 * Math.pow(1.5, retries - 1))
            MediaCallHandler.clearCallRetryTimer(peerId)
            const retryTimer = setTimeout(() => {
              MediaCallHandler.callRetryTimers.delete(peerId)
              attemptRedialIfEligible()
            }, backoff)
            MediaCallHandler.callRetryTimers.set(peerId, retryTimer)
          } else {
            MediaCallHandler.callRetryCounts.delete(peerId)
            useGameStore.getState().setCallState(peerId, 'failed')
          }
        } else {
          MediaCallHandler.callRetryCounts.delete(peerId)
          useGameStore.getState().setCallState(peerId, 'idle')
        }
      }
    }

    const promote = () => {
      if (settled) return
      settled = true
      cleanup()
      const previousCall = mediaCalls.get(peerId)
      ;(call as unknown as { __dir?: CallDirection }).__dir = direction
      mediaCalls.set(peerId, call)
      diagLog('p2p', 'call.mbb-standby-promoted', {
        withPeer: peerId,
        connectionId: call.connectionId,
        replacesConnectionId: previousCall?.connectionId,
        direction,
        source,
      })
      MediaCallHandler.setupCallLifecycle({
        call,
        peerId,
        direction,
        remotePlayerName,
        mediaCalls,
        endMediaCallWithPeer,
        onCallConnected,
        attemptRedialIfEligible,
        initialRemoteStream: standbyStream,
        skipBufferReset: true,
      })
      if (previousCall && previousCall !== call) {
        try {
          previousCall.close()
        } catch {}
      }
      onPromoted?.(standbyStream)
    }

    const tryPromote = async () => {
      if (settled || checkInFlight) return
      const readiness = MediaCallHandler.evaluateCallReadiness(pc, standbyStream, false)
      if (!readiness.ok) return
      if (pc && typeof pc.getStats === 'function') {
        checkInFlight = true
        const requireBidirectional =
          !previousCallLost && Date.now() - standbyStartedAt < MBB_BIDIRECTIONAL_RTP_GRACE_MS
        const stats = await MediaCallHandler.evaluateAudioRtpReadiness(pc, false, requireBidirectional)
        checkInFlight = false
        if (settled || !stats.ready) return
      }
      promote()
    }

    const onPreviousCallLost = () => {
      if (settled) return
      previousCallLost = true
      void tryPromote()
    }

    MediaCallHandler.standbyCalls.set(peerId, { call, source, cancel: abort, onPreviousCallLost })
    call.on('stream', onStream)
    call.on('close', onClose)
    call.on('error', onError)
    if (pc && pc.addEventListener) {
      pc.addEventListener('iceconnectionstatechange', onIceState)
      pc.addEventListener('connectionstatechange', onConnState)
    }
    pollTimer = setInterval(() => {
      void tryPromote()
    }, 200)
    timeoutTimer = setTimeout(() => abort('switch_timeout'), timeoutMs)
  }

  static switchCallMakeBeforeBreak({
    remotePlayer,
    peer,
    mediaCalls,
    target,
    source = 'manual',
    e2eeMedia,
    endMediaCallWithPeer,
    onCallConnected,
    onPeerConnectionReady,
    attemptRedialIfEligible,
    timeoutMs = MBB_SWITCH_TIMEOUT_MS,
  }: {
    remotePlayer: Player
    peer: Peer | null
    mediaCalls: Map<string, MediaConnection>
    target: 'direct' | 'turn'
    source?: 'manual' | 'auto'
    e2eeMedia?: boolean
    endMediaCallWithPeer: (peerId: string) => void
    onCallConnected?: (peerId: string) => void
    onPeerConnectionReady?: (peerId: string, pc: RTCPeerConnection, call: MediaConnection) => boolean | void
    attemptRedialIfEligible?: () => void
    timeoutMs?: number
  }): Promise<MakeBeforeBreakSwitchResult> {
    const peerId = remotePlayer.id
    const existingCall = mediaCalls.get(peerId)
    if (!existingCall) return Promise.resolve({ ok: false, reason: 'no_active_call' })

    const activeStandby = MediaCallHandler.standbyCalls.get(peerId)
    if (activeStandby) {
      if (source === 'manual' && activeStandby.source === 'auto') {
        activeStandby.cancel('superseded_by_manual')
      } else {
        return Promise.resolve({ ok: false, reason: 'busy' })
      }
    }

    const localStream = useMediaStore.getState().localStream
    const isSharing = useMediaStore.getState().isScreenSharing
    const screenStream = useMediaStore.getState().localScreenStream
    const hasUsableAudio = (track: MediaStreamTrack | undefined) =>
      !!track && track.kind === 'audio' && track.readyState !== 'ended'
    const hasScreenAudio = !!screenStream?.getAudioTracks?.().some(
      (track) => isSharing && (track as any).__screenShareLiveAudio === true && hasUsableAudio(track)
    )
    const hasAudioTrack = Boolean(localStream?.getAudioTracks?.().some((track) => hasUsableAudio(track)) || hasScreenAudio)

    if (!peer || !localStream || !hasAudioTrack) {
      return Promise.resolve({ ok: false, reason: 'no_local_audio' })
    }

    const streamToSend = MediaCallHandler.buildOutboundStream(peerId)
    const metadata: TransportSwitchCallMetadata = {
      kind: 'main',
      liraTransportSwitch: target,
      replacesConnectionId: existingCall.connectionId,
      switchSource: source,
      ...(e2eeMedia !== undefined ? { e2eeMedia } : {}),
    }

    let call: MediaConnection | undefined
    try {
      call = peer.call(peerId, streamToSend, {
        metadata,
        sdpTransform: (sdp: string) => opusVoiceSdp(MediaCallHandler.zoneVideoSdp(sdp, mediaCalls, peerId)),
      })
    } catch {
      return Promise.resolve({ ok: false, reason: 'switch_failed' })
    }
    if (!call) {
      return Promise.resolve({ ok: false, reason: 'switch_failed' })
    }

    diagLog('p2p', 'call.mbb-dial', {
      toPeer: peerId,
      target,
      source,
      connectionId: call.connectionId,
      replacesConnectionId: existingCall.connectionId,
    })

    return new Promise<MakeBeforeBreakSwitchResult>((resolve) => {
      MediaCallHandler.setupStandbyLifecycle({
        call: call!,
        peerId,
        direction: 'out',
        source,
        remotePlayerName: remotePlayer.name,
        mediaCalls,
        endMediaCallWithPeer,
        onCallConnected,
        attemptRedialIfEligible,
        onPeerConnectionReady,
        timeoutMs,
        onPromoted: () => resolve({ ok: true }),
        onFailed: (reason) => resolve({ ok: false, reason }),
      })
    })
  }

  static isIncomingCallAuthorized(peerId: string, mediaCalls?: Map<string, MediaConnection>): boolean {
    const state = useGameStore.getState()
    const local = state.localPlayer
    const remote = state.remotePlayers[peerId]
    if (!remote || remote.isOutdated) return false
    const isDj = remote.isDjBot || peerId.startsWith('dj-')
    if (isDj) {
      return (
        local.currentZoneId !== null &&
        local.currentZoneId !== undefined &&
        remote.currentZoneId === local.currentZoneId
      )
    }
    const currentlyConnected =
      Boolean(mediaCalls?.has(peerId)) || state.proximityPeerIds.includes(peerId)
    return arePlayersCallEligible(local, remote, currentlyConnected).eligible
  }

  static handleIncomingCall({
    call,
    myId,
    mediaCalls,
    endMediaCallWithPeer,
    onCallConnected,
    attemptRedialIfEligible,
    enforceAuthorization = false,
    onPeerConnectionReady,
    onIncomingStandbyPromoted,
    onIncomingStandbyFailed,
  }: {
    call: MediaConnection
    myId: string
    mediaCalls: Map<string, MediaConnection>
    endMediaCallWithPeer: (peerId: string) => void
    onCallConnected?: (peerId: string) => void
    attemptRedialIfEligible?: () => void
    enforceAuthorization?: boolean
    onPeerConnectionReady?: (peerId: string, pc: RTCPeerConnection, call: MediaConnection) => boolean | void
    onIncomingStandbyPromoted?: (meta: TransportSwitchCallMetadata) => void
    onIncomingStandbyFailed?: (reason: string) => void
  }) {
    console.log('[P2P Media] Incoming call from:', call.peer)
    const remotePlayer = useGameStore.getState().remotePlayers[call.peer]
    if (remotePlayer?.isOutdated) {
      console.warn(`[P2P Media] Recusando chamada recebida de par desatualizado: ${call.peer}`)
      diagLog('p2p', 'call.incoming-rejected-outdated', { fromPeer: call.peer })
      try {
        call.close()
      } catch {}
      return
    }
    if (enforceAuthorization && !MediaCallHandler.isIncomingCallAuthorized(call.peer, mediaCalls)) {
      console.warn(`[P2P Media] Recusando chamada não autorizada de ${call.peer}`)
      diagLog('p2p', 'call.incoming-rejected-unauthorized', { fromPeer: call.peer })
      try {
        call.close()
      } catch {}
      return
    }
    const isDjBot = call.peer.startsWith('dj-') || !!remotePlayer?.isDjBot
    const existing = mediaCalls.get(call.peer)
    const switchMeta = call.metadata as TransportSwitchCallMetadata | undefined
    const isMakeBeforeBreak = Boolean(
      (switchMeta?.liraTransportSwitch === 'direct' || switchMeta?.liraTransportSwitch === 'turn') &&
      existing &&
      existing !== call &&
      !isDjBot
    )
    if (existing && existing !== call && !isMakeBeforeBreak) {
      const previousDirection = (existing as unknown as { __dir?: CallDirection }).__dir
      const previousPc = existing.peerConnection
      const replacingDegradedTurn = getConnectionTransportInfo(existing)?.iceRestartPending === true &&
        (previousPc?.connectionState !== 'connected' ||
          (previousPc.iceConnectionState !== 'connected' && previousPc.iceConnectionState !== 'completed'))
      const incomingUnprotectedFallback =
        (call.metadata as { e2eeMedia?: boolean } | undefined)?.e2eeMedia === false &&
        (existing as unknown as { metadata?: { e2eeMedia?: boolean } })?.metadata?.e2eeMedia === true
      const startedAt = callStartedAt.get(existing)
      const previousAgeMs = startedAt === undefined ? undefined : Date.now() - startedAt
      const stillNegotiating = !isDjBot && previousDirection === 'in' &&
        previousAgeMs !== undefined && previousAgeMs < INCOMING_CALL_NEGOTIATION_GRACE_MS &&
        (previousPc?.iceConnectionState === 'new' || previousPc?.iceConnectionState === 'checking') &&
        (previousPc.connectionState === 'new' || previousPc.connectionState === 'connecting')
      const previousIce = previousPc?.iceConnectionState
      const previousConn = previousPc?.connectionState
      const previousDegraded =
        previousIce === 'disconnected' || previousIce === 'failed' || previousIce === 'closed' ||
        previousConn === 'disconnected' || previousConn === 'failed' || previousConn === 'closed'
      const previousConnected =
        callConnectedAt.has(existing) ||
        previousConn === 'connected' ||
        previousIce === 'connected' ||
        previousIce === 'completed'
      const outgoingGlareEligible =
        previousDirection === 'out' &&
        !previousDegraded &&
        (previousAgeMs === undefined
          ? !previousConnected
          : previousConnected
            ? previousAgeMs < OUTGOING_CONNECTED_GLARE_GRACE_MS
            : previousAgeMs < OUTGOING_GLARE_WINDOW_MS)
      const shouldDropForGlare =
        outgoingGlareEligible && resolveCallGlare(myId, call.peer, previousDirection) === 'drop-incoming'
      const duplicate = {
        fromPeer: call.peer, connectionId: call.connectionId, previousConnectionId: existing.connectionId,
        previousDirection, previousAgeMs, previousIceState: previousPc?.iceConnectionState,
        previousConnectionState: previousPc?.connectionState,
      }
      if (!replacingDegradedTurn && !incomingUnprotectedFallback && (stillNegotiating || shouldDropForGlare)) {
        diagLog('p2p', 'call.duplicate-dropped', {
          ...duplicate, reason: stillNegotiating ? 'existing-incoming-negotiating' : 'outgoing-glare',
        }, call.connectionId)
        try {
          call.close()
        } catch {}
        return
      }
      const replaceReason = replacingDegradedTurn
        ? 'turn-recovery-redial'
        : previousDirection === 'out' && !outgoingGlareEligible
          ? 'remote-recovery-redial'
          : undefined
      diagLog('p2p', 'call.duplicate-replaced', {
        ...duplicate, ...(replaceReason ? { reason: replaceReason } : {}),
      }, call.connectionId)
      mediaCalls.delete(call.peer)
      try {
        ;(existing as unknown as { close?: () => void }).close?.()
      } catch {}
    }

    const localStream = useMediaStore.getState().localStream
    const isSharing = useMediaStore.getState().isScreenSharing
    const screenStream = useMediaStore.getState().localScreenStream
    const isMuted = useMediaStore.getState().isMuted
    const hasUsableAudio = (track: MediaStreamTrack | undefined) =>
      !!track && track.kind === 'audio' && track.readyState !== 'ended'
    const liveScreenAudio = isSharing
      ? screenStream?.getAudioTracks?.().find((track) => (track as any).__screenShareLiveAudio === true && hasUsableAudio(track))
      : undefined
    const localAudioReady = !!localStream?.getAudioTracks?.().some((track) => hasUsableAudio(track)) || !!liveScreenAudio
    if (!localAudioReady && !isDjBot) {
      if (!isMakeBeforeBreak) {
        useGameStore.getState().setCallState(call.peer, 'reconnecting')
      }
      diagLog('p2p', 'call.answer-skipped-no-audio', {
        fromPeer: call.peer,
        sharing: isSharing,
        hasLocalStream: !!localStream,
        localTracks: summarizeStream(localStream),
        screenTracks: summarizeStream(screenStream),
      })
      try {
        call.close()
      } catch {}
      if (isMakeBeforeBreak) onIncomingStandbyFailed?.('no_local_audio')
      return
    }

    if (localStream) {
      localStream.getAudioTracks().forEach((t) => {
        t.enabled = !isMuted
      })
    }

    if (!isMakeBeforeBreak) {
      useGameStore.getState().setCallState(call.peer, 'connecting')
    }

    let streamToAnswer: MediaStream

    if (isDjBot) {
      const silent = silentAudioTrack()
      streamToAnswer = silent ? new MediaStream([silent]) : new MediaStream()
    } else if (isSharing) {
      streamToAnswer = MediaCallHandler.buildOutboundStream(call.peer)
    } else if (localStream) {
      streamToAnswer = localStream
    } else {
      streamToAnswer = new MediaStream()
      diagLog('p2p', 'call.answer-empty-no-local-stream', { fromPeer: call.peer })
    }

    diagLog('p2p', 'call.answer', {
      fromPeer: call.peer,
      sharing: isSharing,
      tracks: summarizeStream(streamToAnswer),
    })
    const pc = (call as any).peerConnection as RTCPeerConnection | undefined
    if (pc) {
      try {
        prioritizeH264HardwareCodec(pc)
      } catch {}
    }
    const sdpTransform = (sdp: string) =>
      isDjBot ? djMusicSdp(prioritizeCodecInSdp(sdp)) : opusVoiceSdp(MediaCallHandler.zoneVideoSdp(sdp, mediaCalls, call.peer))
    call.answer(streamToAnswer, { sdpTransform })
    if (isMakeBeforeBreak) {
      const mbbSource = switchMeta?.switchSource === 'auto' ? 'auto' : 'manual'
      const activeStandby = MediaCallHandler.standbyCalls.get(call.peer)
      if (activeStandby) {
        activeStandby.cancel('superseded_by_incoming_mbb')
      }
      try {
        const answeredPc = (call as any).peerConnection as RTCPeerConnection | undefined
        if (answeredPc) prioritizeH264HardwareCodec(answeredPc)
      } catch {}
      MediaCallHandler.setupStandbyLifecycle({
        call,
        peerId: call.peer,
        direction: 'in',
        source: mbbSource,
        remotePlayerName: remotePlayer?.name,
        mediaCalls,
        endMediaCallWithPeer,
        onCallConnected,
        attemptRedialIfEligible,
        onPeerConnectionReady,
        onPromoted: () => onIncomingStandbyPromoted?.(switchMeta!),
        onFailed: (reason) => onIncomingStandbyFailed?.(reason),
      })
      return
    }
    ;(call as unknown as { __dir?: 'in' | 'out' }).__dir = 'in'
    mediaCalls.set(call.peer, call)
    try {
      const answeredPc = (call as any).peerConnection as RTCPeerConnection | undefined
      if (answeredPc) prioritizeH264HardwareCodec(answeredPc)
    } catch {}

    MediaCallHandler.setupCallLifecycle({
      call,
      peerId: call.peer,
      direction: 'in',
      remotePlayerName: remotePlayer?.name,
      mediaCalls,
      endMediaCallWithPeer,
      onCallConnected,
      attemptRedialIfEligible,
      onPeerConnectionReady,
    })
  }

  static checkZoneCallEligibility(
    remotePlayer: Player,
    peer: Peer | null,
    mediaCalls: Map<string, MediaConnection>,
    endMediaCallWithPeer: (peerId: string) => void,
    onCallConnected?: (peerId: string) => void,
    onPeerConnectionReady?: (peerId: string, pc: RTCPeerConnection, call: MediaConnection) => boolean | void,
    getCallMetadata?: (peerId: string) => Record<string, unknown> | undefined
  ) {
    if (remotePlayer.isDjBot || remotePlayer.id.startsWith('dj-')) {
      return
    }

    const localPlayer = useGameStore.getState().localPlayer
    const localStream = useMediaStore.getState().localStream

    const existingCall = mediaCalls.get(remotePlayer.id)
    const currentlyConnected =
      Boolean(existingCall) || useGameStore.getState().proximityPeerIds.includes(remotePlayer.id)
    const { eligible: shouldBeInCall, mode: callMode } = arePlayersCallEligible(
      localPlayer,
      remotePlayer,
      currentlyConnected
    )

    const isSharing = useMediaStore.getState().isScreenSharing
    const screenStream = useMediaStore.getState().localScreenStream
    const hasUsableAudio = (track: MediaStreamTrack | undefined) =>
      !!track && track.kind === 'audio' && track.readyState !== 'ended'
    const hasScreenAudio = !!screenStream?.getAudioTracks?.().some(
      (track) => isSharing && (track as any).__screenShareLiveAudio === true && hasUsableAudio(track)
    )
    const hasAudioTrack = Boolean(localStream?.getAudioTracks?.().some((track) => hasUsableAudio(track)) || hasScreenAudio)

    if (shouldBeInCall) {
      if (remotePlayer.isOutdated) {
        // Do not auto-dial outdated peers that cannot negotiate modern voice features
        return
      }
      if (!existingCall && (MediaCallHandler.callRetryTimers.has(remotePlayer.id) || useGameStore.getState().callStates[remotePlayer.id] === 'failed')) return
      if (!existingCall && peer && localStream && hasAudioTrack) {
        if (callMode === 'proximity') {
          console.log(`[Proximity Call] Dialing ${remotePlayer.name} in Corredor Geral`)
        } else {
          console.log(`[Zone Call] Dialing ${remotePlayer.name} in zone ${localPlayer.currentZoneId}`)
        }

        useGameStore.getState().setCallState(remotePlayer.id, 'connecting')

        const streamToSend = MediaCallHandler.buildOutboundStream(remotePlayer.id)
        diagLog('p2p', 'call.dial', {
          toPeer: remotePlayer.id,
          toName: remotePlayer.name,
          zone: localPlayer.currentZoneId ?? 'corridor-proximity',
          tracks: summarizeStream(streamToSend),
        })

        let call: MediaConnection | undefined
        const callMetadata = getCallMetadata?.(remotePlayer.id)
        try {
          call = peer.call(remotePlayer.id, streamToSend, {
            ...(callMetadata ? { metadata: callMetadata } : {}),
            sdpTransform: (sdp: string) => opusVoiceSdp(MediaCallHandler.zoneVideoSdp(sdp, mediaCalls, remotePlayer.id)),
          })
        } catch (error) {
          useGameStore.getState().setCallState(remotePlayer.id, 'failed')
          diagLog('p2p', 'call.dial-error', { toPeer: remotePlayer.id, error: String(error) })
          return
        }
        if (!call) {
          useGameStore.getState().setCallState(remotePlayer.id, 'failed')
          diagLog('p2p', 'call.dial-nocall', { toPeer: remotePlayer.id })
          return
        }

        ;(call as unknown as { __dir?: CallDirection }).__dir = 'out'
        mediaCalls.set(remotePlayer.id, call)

        MediaCallHandler.setupCallLifecycle({
          call,
          peerId: remotePlayer.id,
          direction: 'out',
          remotePlayerName: remotePlayer.name,
          mediaCalls,
          endMediaCallWithPeer,
          onCallConnected,
          onPeerConnectionReady,
          attemptRedialIfEligible: () => {
            const curRemote = useGameStore.getState().remotePlayers[remotePlayer.id]
            if (curRemote) {
              if (onPeerConnectionReady || getCallMetadata) {
                MediaCallHandler.checkZoneCallEligibility(
                  curRemote,
                  peer,
                  mediaCalls,
                  endMediaCallWithPeer,
                  onCallConnected,
                  onPeerConnectionReady,
                  getCallMetadata
                )
              } else {
                MediaCallHandler.checkZoneCallEligibility(
                  curRemote,
                  peer,
                  mediaCalls,
                  endMediaCallWithPeer,
                  onCallConnected
                )
              }
            }
          },
        })
      } else if (!existingCall) {
        diagLog('p2p', 'call.dial-skipped', {
          withPeer: remotePlayer.id,
          hasPeer: !!peer,
          hasLocalStream: !!localStream,
          hasAudioTrack,
          localTracks: summarizeStream(localStream),
        })
      }
    } else {
      MediaCallHandler.callRetryCounts.delete(remotePlayer.id)
      MediaCallHandler.clearCallRetryTimer(remotePlayer.id)
      MediaCallHandler.clearIceDisconnectTimer(remotePlayer.id)
      useGameStore.getState().setCallState(remotePlayer.id, 'idle')
      if (existingCall) {
        console.log(`[Zone Call] Leaving zone with ${remotePlayer.name}, terminating media call`)
        diagLog('p2p', 'call.terminated-left-zone', { withPeer: remotePlayer.id })
        endMediaCallWithPeer(remotePlayer.id)
      }
    }
  }

  static handlePeerUnavailable(
    peerId: string,
    mediaCalls: Map<string, MediaConnection>,
    endMediaCallWithPeer: (peerId: string) => void
  ) {
    MediaCallHandler.callRetryCounts.delete(peerId)
    MediaCallHandler.clearCallRetryTimer(peerId)
    MediaCallHandler.clearIceDisconnectTimer(peerId)
    endMediaCallWithPeer(peerId)
    useGameStore.getState().setCallState(peerId, 'failed')
    diagLog('p2p', 'call.outgoing-failed', {
      withPeer: peerId,
      fromPeer: peerId,
      reason: 'peer-unavailable',
    })
  }

  static retryCall(
    remotePlayer: Player,
    peer: Peer | null,
    mediaCalls: Map<string, MediaConnection>,
    endMediaCallWithPeer: (peerId: string) => void,
    onCallConnected?: (peerId: string) => void,
    onPeerConnectionReady?: (peerId: string, pc: RTCPeerConnection, call: MediaConnection) => boolean | void,
    getCallMetadata?: (peerId: string) => Record<string, unknown> | undefined
  ) {
    MediaCallHandler.callRetryCounts.delete(remotePlayer.id)
    MediaCallHandler.clearCallRetryTimer(remotePlayer.id)
    MediaCallHandler.clearIceDisconnectTimer(remotePlayer.id)
    endMediaCallWithPeer(remotePlayer.id)
    useGameStore.getState().setCallState(remotePlayer.id, 'idle')
    if (onPeerConnectionReady || getCallMetadata) {
      MediaCallHandler.checkZoneCallEligibility(
        remotePlayer,
        peer,
        mediaCalls,
        endMediaCallWithPeer,
        onCallConnected,
        onPeerConnectionReady,
        getCallMetadata
      )
    } else {
      MediaCallHandler.checkZoneCallEligibility(
        remotePlayer,
        peer,
        mediaCalls,
        endMediaCallWithPeer,
        onCallConnected
      )
    }
  }

  static applyJitterBuffer(
    mediaCalls: Map<string, MediaConnection>,
    videoDelayMs: number = MediaCallHandler.DEFAULT_LIVE_BUFFER_MS,
    audioDelayMs?: number
  ) {
    mediaCalls.forEach((call) => {
      try {
        const pc = (call as any).peerConnection as RTCPeerConnection
        if (pc) MediaCallHandler.applyReceiverBuffer(pc, videoDelayMs, audioDelayMs)
      } catch (err) {
        console.warn('Error configuring receiver jitter buffer on call:', err)
      }
    })
  }

  static primeScreenShare(mediaCalls: Map<string, MediaConnection>, maxBitrate: number, maxFramerate: number) {
    const caps = screenCaps(maxBitrate, maxFramerate)
    beginScreenShare(caps)
    diagLog('screenshare', 'prime', { calls: mediaCalls.size, ...caps })
    mediaCalls.forEach((call, peerId) => {
      try {
        const pc = (call as any).peerConnection as RTCPeerConnection
        if (!pc || typeof pc.getSenders !== 'function') return
        const videoSender = findVideoSender(pc)
        if (!videoSender) return
        watchScreenShareRamp(pc, peerId, 'prime')
        if (viewerMode(peerId) === 'off') return
        applyScreenCaps(videoSender, peerId)
      } catch (e) {}
    })
  }

  static cancelScreenSharePrime(mediaCalls: Map<string, MediaConnection>) {
    if (!activeScreenCaps()) return
    endScreenShare()
    diagLog('screenshare', 'prime-cancelled', { calls: mediaCalls.size })
    mediaCalls.forEach((call) => {
      try {
        const pc = (call as any).peerConnection as RTCPeerConnection
        if (!pc || typeof pc.getSenders !== 'function') return
        const videoSender = findVideoSender(pc)
        if (videoSender) applyCameraCaps(videoSender)
      } catch (e) {}
    })
  }

  static updateScreenDegradationPreference(
    mediaCalls: Map<string, MediaConnection>,
    degradation: VideoDegradation
  ) {
    setScreenDegradationPreference(degradation)
    mediaCalls.forEach((call, peerId) => {
      try {
        const pc = (call as any).peerConnection as RTCPeerConnection
        if (pc) {
          const videoSender = findVideoSender(pc)
          if (videoSender) {
            syncScreenCaps(videoSender, peerId)
          }
        }
      } catch (e) {}
    })
  }

  static replaceVideoTrack(
    mediaCalls: Map<string, MediaConnection>,
    newTrack: MediaStreamTrack | null,
    isScreenShare: boolean = false,
    maxBitrate: number = 5_500_000,
    maxFramerate: number = 60,
    degradationPreference?: VideoDegradation,
    onRedialNeeded?: (peerId: string) => void,
    minBitrate?: number
  ) {
    if (isScreenShare && degradationPreference) {
      setScreenDegradationPreference(degradationPreference)
    }
    if (newTrack) {
      newTrack.enabled = true
      if (isScreenShare && 'contentHint' in newTrack) {
        if (!newTrack.contentHint) {
          newTrack.contentHint = degradationPreference === 'maintain-resolution' ? 'detail' : 'motion'
        }
      }
    }

    const toScreen = isScreenShare && !!newTrack
    if (toScreen) {
      beginScreenShare(screenCaps(maxBitrate, maxFramerate, undefined, minBitrate))
      setCaptureSource(newTrack)
    } else {
      endScreenShare()
    }

    mediaCalls.forEach((call, peerId) => {
      try {
        const pc = (call as any).peerConnection as RTCPeerConnection
        if (pc) {
          prioritizeH264HardwareCodec(pc)
          const videoSender = findVideoSender(pc)

          const hwEnabled = !MediaCallHandler.vp8Peers.get(mediaCalls)?.has(peerId) && isHardwareAccelerationEnabled()
          const isH264 = isConnectionSendingH264(pc)
          if (toScreen && ((isH264 !== null && hwEnabled !== isH264) || !videoSender)) {
            if (onRedialNeeded) {
              diagLog('screenshare', 'codec-or-sender-mismatch-redialing', { peerId, hwEnabled, isH264, hasSender: !!videoSender })
              onRedialNeeded(peerId)
              return
            }
          }

          if (videoSender) {
            if (toScreen) {
              applyScreenCaps(videoSender, peerId)
              if (viewerMode(peerId) !== 'off') watchScreenShareRamp(pc, peerId, 'live')
              MediaCallHandler.watchLive(mediaCalls, call, pc, peerId)
            }
            videoSender
              .replaceTrack(newTrack)
              .then(() => {
                diagLog('p2p', 'call.replace-ok', {
                  withPeer: peerId,
                  kind: 'video',
                  screen: isScreenShare,
                  trackEnabled: newTrack ? !!newTrack.enabled : null,
                })
                if (newTrack && !toScreen) applyCameraCaps(videoSender)
              })
              .catch((err) => {
                diagLog('p2p', 'call.replace-failed', {
                  withPeer: peerId,
                  kind: 'video',
                  screen: isScreenShare,
                  error: err instanceof Error ? `${err.name}: ${err.message}` : String(err),
                })
                console.warn('Could not replace video track on sender:', err)
              })
          } else if (newTrack) {
            try {
              const localStream = useMediaStore.getState().localStream || new MediaStream()
              pc.addTrack(newTrack, localStream)
            } catch (addErr) {
              console.warn('Could not addTrack on PeerConnection:', addErr)
            }
          }
        }
      } catch (err) {
        console.warn('Error replacing video track:', err)
      }
    })
  }

  static updateScreenShareBitrate(
    mediaCalls: Map<string, MediaConnection>,
    maxBitrate: number
  ) {
    setScreenShareBitrate(maxBitrate)
    const live = activeScreenCaps() !== null
    mediaCalls.forEach((call, peerId) => {
      try {
        const pc = (call as any).peerConnection as RTCPeerConnection
        if (!pc || typeof pc.getSenders !== 'function') return
        const senders = pc.getSenders()
        const videoSender = senders.find((s) => s.track && s.track.kind === 'video')
        if (videoSender && typeof videoSender.getParameters === 'function') {
          if (live) {
            syncScreenCaps(videoSender, peerId)
            return
          }
          const params = videoSender.getParameters()
          if (params && params.encodings && params.encodings.length > 0) {
            params.encodings[0].maxBitrate = maxBitrate
            videoSender.setParameters(params).catch(() => {})
          }
        }
      } catch (e) {}
    })
  }

  static applyViewerRequest(
    mediaCalls: Map<string, MediaConnection>,
    peerId: string,
    watch: boolean,
    height: number | null
  ) {
    const news = noteViewRequest(peerId, watch, height)
    if (news) {
      const send = viewerSend(peerId)
      diagLog('screenshare', 'viewer', { peer: peerId, ...send }, `${peerId}:${send.watch ? send.h : 'off'}`)
    }
    try {
      const call = mediaCalls.get(peerId)
      const pc = (call as any)?.peerConnection as RTCPeerConnection | undefined
      if (!call || !pc || typeof pc.getSenders !== 'function') return
      const videoSender = findVideoSender(pc)
      if (videoSender) {
        const change = syncScreenCaps(videoSender, peerId)
        if (change === 'on' || change === 'more') watchScreenShareRamp(pc, peerId, 'view')
      }
      MediaCallHandler.syncViewerAudio(mediaCalls, peerId)
    } catch (e) {}
  }

  static syncViewerAudio(mediaCalls: Map<string, MediaConnection>, peerId: string) {
    const liveAudio = MediaCallHandler.liveAudioTrack()
    if (!useMediaStore.getState().isScreenSharing) return
    const call = mediaCalls.get(peerId)
    if (!call) return
    MediaCallHandler.putAudioTrack(
      mediaCalls,
      call,
      peerId,
      liveAudio ? MediaCallHandler.audioTrackFor(peerId, liveAudio) : MediaCallHandler.quietAudioTrack(),
      'viewer'
    )
  }

  private static watchLive(
    mediaCalls: Map<string, MediaConnection>,
    call: MediaConnection,
    pc: RTCPeerConnection,
    peerId: string
  ) {
    const sameLive = liveGuard()
    watchLiveQuality({
      pc,
      peerId,
      isActive: () => sameLive() && mediaCalls.get(peerId) === call,
      onTick: () => {
        if (takeExpiredRequest(peerId)) diagLog('screenshare', 'viewer-expired', { peer: peerId }, peerId)
        const videoSender = findVideoSender(pc)
        if (videoSender) syncScreenCaps(videoSender, peerId)
      },
      onEncoderSample: (sample) => {
        const videoSender = findVideoSender(pc)
        if (!videoSender) return
        const maxHeight = adaptScreenToEncoder(peerId, sample)
        if (maxHeight === undefined) return
        syncScreenCaps(videoSender, peerId)
        diagLog('screenshare', 'encoder-overload', { peer: peerId, maxHeight, ...sample })
      },
      viewer: () => ({ mode: viewerMode(peerId), askH: askedHeight(peerId) }),
    })
  }

  private static findAudioSender(pc: RTCPeerConnection, senders: RTCRtpSender[]): RTCRtpSender | undefined {
    let audioSender = senders.find((s) => s.track && s.track.kind === 'audio')
    if (!audioSender) {
      audioSender = senders.find((s) => (s as any).kind === 'audio')
    }
    if (!audioSender && typeof pc.getTransceivers === 'function') {
      const audioTransceiver = pc.getTransceivers().find((t: any) =>
        t?.sender && (t.sender.track?.kind === 'audio' || t.receiver?.track?.kind === 'audio' || t.kind === 'audio')
      )
      audioSender = audioTransceiver?.sender
    }
    return audioSender
  }

  static replaceAudioTrack(
    mediaCalls: Map<string, MediaConnection>,
    newTrack: MediaStreamTrack | null,
    reason: string = 'replace',
    onlyPeerId?: string
  ) {
    if (newTrack?.readyState === 'ended') return
    mediaCalls.forEach((call, peerId) => {
      if (onlyPeerId !== undefined && peerId !== onlyPeerId) return
      const track = newTrack ? MediaCallHandler.audioTrackFor(peerId, newTrack) : null
      MediaCallHandler.putAudioTrack(mediaCalls, call, peerId, track, reason)
    })
  }

  private static audioReplacements = new WeakMap<RTCRtpSender, {
    track: MediaStreamTrack | null
    done: Promise<void>
  }>()

  private static putAudioTrack(
    mediaCalls: Map<string, MediaConnection>,
    call: MediaConnection,
    peerId: string,
    newTrack: MediaStreamTrack | null,
    reason: string
  ) {
    if (newTrack?.readyState === 'ended') return
    try {
      const pc = (call as any).peerConnection as RTCPeerConnection
      if (pc) {
        const senders = pc.getSenders()
        const audioSender = MediaCallHandler.findAudioSender(pc, senders)
        if (audioSender) {
          const pending = MediaCallHandler.audioReplacements.get(audioSender)
          // enabled is mutable on the attached object. Mute changes need no
          // replacement; a disabled, live microphone remains a valid sender.
          if ((pending ? pending.track : audioSender.track) === newTrack) return
          const replace = async () => {
            if (mediaCalls.get(peerId) !== call || pc.signalingState === 'closed' ||
                newTrack?.readyState === 'ended' || audioSender.track === newTrack) return
            diagLog('p2p', 'audio-replace-request', {
              toPeer: peerId,
              reason,
              track: newTrack ? {
                id: shortTrackId(newTrack.id), kind: newTrack.kind, enabled: newTrack.enabled,
                readyState: newTrack.readyState,
                screenShareAudio: (newTrack as any).__screenShareLiveAudio === true,
              } : null,
            })
            await audioSender.replaceTrack(newTrack)
            diagLog('p2p', 'audio-replace-ok', { toPeer: peerId, trackId: newTrack ? shortTrackId(newTrack.id) : null })
            MediaCallHandler.logSenderSnapshot(new Map([[peerId, call]]), 'audio-replace-ok')
          }
          const entry = { track: newTrack, done: Promise.resolve() }
          // Serialize real device/source changes without delaying the first
          // one. Coalesce duplicate requests while replaceTrack is pending.
          entry.done = (pending ? pending.done.then(replace) : replace())
            .catch(err => {
              const error = err instanceof Error ? `${err.name}: ${err.message}` : String(err)
              diagLog('p2p', 'audio-replace-failed', { toPeer: peerId, error })
              console.warn('Could not replace audio track:', err)
            })
            .finally(() => {
              if (MediaCallHandler.audioReplacements.get(audioSender) === entry) {
                MediaCallHandler.audioReplacements.delete(audioSender)
              }
            })
          MediaCallHandler.audioReplacements.set(audioSender, entry)
        } else {
          if (newTrack && typeof pc.addTrack === 'function') {
            try {
              const localStream = useMediaStore.getState().localStream
              if (localStream) pc.addTrack(newTrack, localStream)
              else pc.addTrack(newTrack)
              diagLog('p2p', 'audio-add-sender', { toPeer: peerId, trackId: shortTrackId(newTrack.id), reason })
              return
            } catch (addErr) {
              diagLog('p2p', 'audio-add-sender-failed', {
                toPeer: peerId,
                reason,
                error: addErr instanceof Error ? `${addErr.name}: ${addErr.message}` : String(addErr),
              })
            }
          }
          diagLog('p2p', 'audio-replace-no-sender', {
            toPeer: peerId,
            hasTrack: !!newTrack,
            senderKinds: senders.map((sender) => sender.track?.kind || null),
          })
        }
      }
    } catch (err) {
      console.warn('Error replacing audio track:', err)
    }
  }

  static async logReceiverSnapshot(call: MediaConnection, peerId: string, reason: string, isCurrent: () => boolean) {
    try {
      const pc = call.peerConnection
      if (!pc || typeof pc.getStats !== 'function') return
      const stats = await pc.getStats()
      if (!isCurrent()) return
      const inbound: Record<string, unknown> = {}
      let remoteAudio: Record<string, unknown> | undefined
      let inboundPackets: VoiceRouteSample['inbound']
      let remoteInboundAudio: (Pick<RTCStats, 'id' | 'timestamp'> & { localId?: string; packetsLost?: number }) | undefined
      let transportId: string | undefined
      let selectedPairId: string | undefined
      stats.forEach(report => {
        if (report?.type === 'transport' && report.selectedCandidatePairId) {
          selectedPairId = report.selectedCandidatePairId
        }
        if ((report?.kind ?? report?.mediaType) !== 'audio') return
        if (report.type === 'inbound-rtp') {
          transportId = report.transportId
          inboundPackets = {
            id: report.id, timestamp: report.timestamp,
            packets: report.packetsReceived + report.packetsLost, lost: report.packetsLost,
          }
          const codec = MediaCallHandler.audioCodecStats(stats, report.codecId)
          inbound.audio = {
            codec: codec.mimeType,
            localOpusFecAdvertised: codec.opusFecAdvertised,
            bytesReceived: report.bytesReceived ?? null,
            packetsReceived: report.packetsReceived ?? null,
            packetsLost: report.packetsLost ?? null,
            jitter: report.jitter ?? null,
            audioLevel: report.audioLevel ?? null,
            concealedSamples: report.concealedSamples ?? null,
            concealmentEvents: report.concealmentEvents ?? null,
            silentConcealedSamples: report.silentConcealedSamples ?? null,
            jitterBufferDelay: report.jitterBufferDelay ?? null,
            jitterBufferEmittedCount: report.jitterBufferEmittedCount ?? null,
          }
        } else if (report.type === 'remote-inbound-rtp') {
          remoteInboundAudio = report
          remoteAudio = {
            packetsLost: report.packetsLost ?? null,
            fractionLost: report.fractionLost ?? null,
            jitter: report.jitter ?? null,
            roundTripTime: report.roundTripTime ?? null,
          }
        }
      })
      const audioTransport = transportId && stats.get?.(transportId)
      const pairId = audioTransport?.selectedCandidatePairId || selectedPairId
      const pair = pairId && stats.get?.(pairId)
      const local = pair && stats.get?.(pair.localCandidateId)
      const remote = pair && stats.get?.(pair.remoteCandidateId)
      const route = pair ? {
        localType: local?.candidateType ?? null,
        remoteType: remote?.candidateType ?? null,
        protocol: local?.protocol ?? null,
        relayProtocol: local?.relayProtocol ?? null,
        rttMs: typeof pair.currentRoundTripTime === 'number' ? Math.round(pair.currentRoundTripTime * 1000) : null,
      } : undefined
      diagLog('p2p', 'receiver-stats', { fromPeer: peerId, connectionId: call.connectionId, reason, inbound, remoteAudio, route })
      if (reason !== 'periodic') return
      const outboundAudio = remoteInboundAudio?.localId ? stats.get?.(remoteInboundAudio.localId) : undefined
      const outbound = remoteInboundAudio && outboundAudio?.type === 'outbound-rtp' ? {
        id: remoteInboundAudio.id, timestamp: remoteInboundAudio.timestamp,
        packets: outboundAudio.packetsSent, lost: remoteInboundAudio.packetsLost ?? NaN,
      } : undefined
      observeVoiceRoute(call, pairId && route?.localType && route.remoteType ? {
        pairId,
        relayed: route.localType === 'relay' || route.remoteType === 'relay',
        rttMs: route.rttMs,
        inbound: inboundPackets,
        outbound,
      } : undefined)
    } catch {
      if (reason === 'periodic' && isCurrent()) observeVoiceRoute(call)
    }
  }

  static endMediaCall(mediaCalls: Map<string, MediaConnection>, peerId: string, reason?: string) {
    MediaCallHandler.cancelStandbyCall(peerId, 'call-ended')
    MediaCallHandler.clearCallRetryTimer(peerId)
    MediaCallHandler.clearIceDisconnectTimer(peerId)
    MediaCallHandler.directPeerStreams.delete(peerId)
    try {
      SuperPeerVoiceRelay.getInstance().stopRelay(peerId)
    } catch {}
    try {
      DynamicBufferManager.getInstance().clearPeerRoutingState(peerId)
    } catch {}
    forgetViewer(peerId)
    const call = mediaCalls.get(peerId)
    // close can synchronously invoke the lifecycle failure handler.
    mediaCalls.delete(peerId)
    if (call) {
      if (reason) callEndReasons.set(call, reason)
      try {
        call.close()
      } catch (e) {}
    }
    useMediaStore.getState().removePeerStream(peerId)
    useGameStore.getState().setCallState(peerId, 'idle')
  }

  static endAllMediaCalls(mediaCalls: Map<string, MediaConnection>) {
    MediaCallHandler.cancelAllStandbyCalls('all-calls-ended')
    MediaCallHandler.clearVideoPreference(mediaCalls)
    MediaCallHandler.callRetryTimers.forEach((t) => clearTimeout(t))
    MediaCallHandler.callRetryTimers.clear()
    MediaCallHandler.callRetryCounts.clear()
    MediaCallHandler.iceDisconnectTimers.forEach((t) => clearTimeout(t))
    MediaCallHandler.iceDisconnectTimers.clear()
    MediaCallHandler.directPeerStreams.clear()
    try {
      SuperPeerVoiceRelay.getInstance().reset()
    } catch {}
    try {
      DynamicBufferManager.getInstance().resetForNewCall()
    } catch {}
    forgetAllViewers()
    const peerIds: string[] = []
    const closingCalls = new Map(mediaCalls)
    mediaCalls.clear()
    closingCalls.forEach((call, peerId) => {
      try {
        call.close()
      } catch (e) {}
      peerIds.push(peerId)
      useMediaStore.getState().removePeerStream(peerId)
    })
    useMediaStore.getState().clearAllPeerStreams()
    peerIds.forEach((pid) => useGameStore.getState().setCallState(pid, 'idle'))
  }
}
