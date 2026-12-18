import { parseNetworkMessage } from '../validation/schemas'
import { omitUndefinedFields } from './wireData'
import { chatFileTransfer, type ChatFileRoute } from './chatFileTransfer'
import { sendAtlasChunks } from '../assets/atlasChunks'
import { getTransferAtlas } from '../assets/atlasTransferCache'
import { IndividualLibrarySync, type LibraryMessage } from '../assets/individualLibrarySync'
import Peer, { DataConnection, MediaConnection } from 'peerjs'
import { NetworkMessage, SignalingTier, CURRENT_LIRA_VERSION, MIN_COMPATIBLE_VERSION } from '../types/p2p'
import { ChatMessage, MessageDeliveryStatus, RoomChannel } from '../types/chat'
import { Player, RoomKnockRequest } from '../types/game'
import { useGameStore } from '../store/useGameStore'
import { useMapStore } from '../store/useMapStore'
import { useMediaStore } from '../store/useMediaStore'
import { useCustomAssetsStore } from '../store/useCustomAssetsStore'
import { useChatStore } from '../store/useChatStore'
import { buildAtlas, atlasDigest } from '../assets/atlasService'
import { CustomAsset } from '../types/customAsset'
import { PublicRoomsService } from '../services/publicRoomsService'
import { PublishedRoomsService } from '../services/publishedRoomsService'
import { processNetworkMessage } from './messageHandlers'
import { failoverRosterBytes, hostTransferBytes, type FailoverRosterCandidate, type SignedTransferPlan } from './hostTransferAuth'
import {
  isKnockMessage,
  isRoomControl,
  KNOCK_LIFETIME_MS,
  recordMalformedKnockAttempt,
  recordRejectedKnockAttempt,
  RoomControlChannel,
  RoomKnocks,
  type KnockRejectReason,
  type VerifiedRoomControl,
} from './roomControl'
import {
  MediaCallHandler,
  ICE_CONNECT_TIMEOUT_MS,
  SHARED_RTC_CONFIG,
  resolveCallGlare,
  type TransportSwitchCallMetadata,
} from './mediaCalls'
import {
  arePlayersCallEligible,
  isPlayerInCorridor,
  isWithinProximityCall,
} from '../engine/proximityCall'
import { VideoDegradation, setAlmViewer, findVideoSender, syncScreenCaps, setNativeLiveViewer } from './videoSendPolicy'
import { prioritizeH264HardwareCodec, isHardwareAccelerationEnabled } from '../media/hardwareCodec'
import { AlmLive } from './almLive'
import { GStreamerRoom } from './gstreamerRoom'
import type { NativeGStreamerCapture } from '../media/gstreamerReceiver'
import { isAlmStream } from '../media/almStreams'
import { useLiveWatchStore } from '../store/useLiveWatchStore'
import { MediaManager } from '../media/MediaManager'
import { silentAudioTrack } from '../media/silentAudioTrack'
import { waitForDjPeerReady } from './djPeerReady'
import { getDjPeerIdPrefix } from './djPeerId'
import { djMusicSdp } from './djMusicSdp'
import { connectLiveView, liveViewReporter } from '../media/liveView'
import { DynamicBufferManager } from '../services/DynamicBufferManager'
import {
  useNetworkQualityStore,
  type ConnectionRoute,
  type TurnProvider,
  type TransportPreference,
} from '../store/useNetworkQualityStore'
import { diagLog, summarizeStream } from '../utils/diagnosticLogger'
import { reportError } from '../utils/logger'
import { registerReportContext } from '../utils/reportContext'
import { sanitizeRoomCode } from '../utils/roomCode'
import { getPlayerUserId, findFriendKey } from '../utils/userId'
import { getRoomChannels, isRoomChannel } from '../utils/roomChannels'
import { restoreRoomChannels } from '../services/roomChannelsService'
import { useSpotifyJamStore } from '../store/useSpotifyJamStore'
import { E2EESessionManager, type E2EEHandshakePayload, type EstablishedE2EESession } from '../crypto/sessionManager'
import { getLocalIdentity, type LocalIdentity } from '../crypto/identityStore'
import { getConnectionDtlsBinding } from '../crypto/dtlsBinding'
import { PairwiseRatchetManager, type DirectCipherEnvelope } from '../crypto/ratchet'
import {
  SenderKeyManager,
  type GroupCipherEnvelope,
  type SenderKeyDistributionPayload,
} from '../crypto/senderKeys'
import {
  encryptAttachment,
  decryptAttachment,
  type EncryptedAttachmentDescriptor,
} from '../crypto/attachmentCrypto'
import {
  importIdentityPublicKey,
  signData,
  toBase64Url,
  fromBase64Url,
  utf8Bytes,
  verifySignature,
} from '../crypto/primitives'
import {
  MediaE2EEManager,
  signCallDtlsSignal,
  verifyCallDtlsSignal,
  type CallDtlsSignalPayload,
} from '../crypto/mediaE2ee'
import {
  senderKeyDistributionSchema,
  chatMessageSchema,
  almLiveKeyDistributionSchema,
} from '../validation/schemas'
import { useSecurityStore } from '../store/useSecurityStore'
import { buildIceServers } from './rtcIceServers'
import { loadCloudflareIceServers } from './cloudflareTurn'
import { loadMeteredIceServers } from './meteredTurn'

async function loadDynamicRelayIceServers(): Promise<RTCIceServer[]> {
  const cloudflare = await loadCloudflareIceServers().catch(() => [])
  if (cloudflare.length > 0) return cloudflare
  return loadMeteredIceServers().catch(() => [])
}
import {
  installRtcTransportPriority,
  forceDegradedUpgrade,
  switchConnectionTransport,
  setConnectionTransportAuto,
  pinConnectionTransportMode,
  getConnectionTransportInfo,
  preparePeerTransport,
  preparePeerManualTransport,
  snapshotPeerTransport,
  restorePeerTransport,
  setPeerVoiceRelayUpgradeHandler,
  clearPeerManualTransport,
  notifyRemoteClearManualTransport,
} from './rtcTransportPriority'
import { SuperPeerVoiceRelay } from './SuperPeerVoiceRelay'
import { createOfflinePeer, getDirectSignaling, installDirectSignaling, isValidDirectSignal } from './directSignaling'
import { ManualConnection } from './manualConnection'
import { decodeDirectInvite, decodeLanInvite, encodeAllInvite, encodeDirectInvite, encodeLanInvite, isGlobalIpv6InviteAddress, signLanInvitation, verifyLanInvitation, type AllInvite, type LanInvite } from './directInvite'
import { createLanPeer } from './lanPeer'
import { createHostPeerId, RANDOM_HOST_PEER_ID, type LanTransport } from './lanProtocol'

export type { SignalingTier }
export const SIGNALING_TIERS: SignalingTier[] = ['render', 'public', 'local', 'direct']
export const RENDER_SIGNALING_HOST = 'p01--lira--tj9yvq5j5cgs.code.run'
const HOST_TRANSPORT_TIMEOUT_MS = 30_000
const ROOM_E2EE_VERSION = 2
const HOST_RECONNECT_DELAY_MS = 2500
// Keep one attempt alive through the direct and both relay windows (8.5s).
const HOST_RECONNECT_ATTEMPT_MS = 10_000
const HOST_RECONNECT_ROUND_MS = 17_500
const HOST_REGISTRATION_TIMEOUT_MS = 15_000
const HOST_TRANSFER_PREPARE_TIMEOUT_MS = 5000
const HOST_TRANSFER_CONFIRM_TIMEOUT_MS = 45_000
const HOST_TRANSFER_PLAN_TTL_MS = 15_000
const HOST_TRANSFER_CLAIM_RETRY_MS = 500
const E2EE_CALL_FALLBACK_TIMEOUT_MS = 2500

let activeSignalingTier: SignalingTier = 'render'
const tierFailedUntil: Record<SignalingTier, number> = {
  render: 0,
  public: 0,
  local: 0,
  direct: 0,
}

export function getActiveSignalingTier(): SignalingTier {
  return activeSignalingTier
}

export function setActiveSignalingTier(tier: SignalingTier) {
  activeSignalingTier = tier
}

export function markSignalingTierFailed(tier: SignalingTier, durationMs: number = 2 * 60 * 1000) {
  tierFailedUntil[tier] = Date.now() + durationMs
}

export function getPreferredSignalingTier(): SignalingTier {
  const now = Date.now()
  for (const tier of SIGNALING_TIERS) {
    if (tier === 'direct') continue // Friend discovery still needs a shared server.
    if (now >= tierFailedUntil[tier]) {
      return tier
    }
  }
  return 'render'
}

export function shouldPreferLocalSignaling(): boolean {
  if (
    typeof window !== 'undefined' &&
    ((window as any).__LIRA_LOCAL_SIGNALING_PORT__ || (window as any).electronAPI?.localSignalingPort)
  ) {
    if (Date.now() < tierFailedUntil.render && Date.now() < tierFailedUntil.public) return true
  }
  return false
}

export function createPeerInstance(
  id: string,
  options?: { tier?: SignalingTier; useLocalFallback?: boolean; endpoint?: LanTransport; hostPeerId?: string }
): Peer {
  const prioritize = (peer: Peer) => {
    if (typeof peer.socket?.send === 'function') {
      const router = installDirectSignaling(peer, id)
      if (options?.hostPeerId) router.setHost(options.hostPeerId)
    }
    return installRtcTransportPriority(peer, {
      discovery: SHARED_RTC_CONFIG.iceServers || [],
      cloudflare: loadCloudflareIceServers,
      metered: loadMeteredIceServers,
    })
  }
  const localPort =
    (typeof window !== 'undefined' &&
      ((window as any).__LIRA_LOCAL_SIGNALING_PORT__ ||
        (window as any).electronAPI?.localSignalingPort)) ||
    9000

  const tier: SignalingTier = options?.tier || (options?.useLocalFallback ? 'local' : activeSignalingTier)
  if (tier === 'direct') return prioritize(createOfflinePeer(id, SHARED_RTC_CONFIG))

  if (tier === 'render') {
    console.log(`[P2P] Connecting via Primary Render signaling server (${RENDER_SIGNALING_HOST}:443)...`)
    return prioritize(new Peer(id, {
      host: RENDER_SIGNALING_HOST,
      port: 443,
      path: '/',
      secure: true,
      config: SHARED_RTC_CONFIG,
    }))
  }

  if (tier === 'public') {
    console.log('[P2P] Connecting via Fallback public signaling server (0.peerjs.com)...')
    return prioritize(new Peer(id, {
      config: SHARED_RTC_CONFIG,
    }))
  }

  const host = options?.endpoint?.host || '127.0.0.1'
  const port = options?.endpoint?.port || localPort
  console.log(`[P2P] Connecting via Embedded local signaling server (${host}:${port})...`)
  return prioritize(createLanPeer(id, {
    host,
    port,
    token: crypto.randomUUID(),
    path: '/',
    secure: true,
    config: SHARED_RTC_CONFIG,
  }, options?.endpoint))
}

interface HostRecovery {
  roomCode: string
  hostPeerId: string
  clientPeerId: string
  attempts: number
  reconnectDeadline: number
  candidateRank: number
  preferredCandidate: string | null
  preferenceExpiresAt: number
  allowFailover: boolean
  fallbackHostFingerprints: Set<string> | null
  round: number
  registrationFailures: number
  phase: 'waiting' | 'claiming' | 'restoring-client'
  startedAt: number
  timer: ReturnType<typeof setTimeout> | null
  connection: DataConnection | null
}

interface HostTransferPlan {
  id: string
  roomCode: string
  hostPeerId: string
  targetPeerId: string
  targetGameId: string
  targetFingerprint?: string
  expiresAt: number
}

interface HostTransfer extends HostTransferPlan {
  plan?: SignedTransferPlan
  requesterPeerId?: string
  room: SignedTransferPlan['room']
  readyConnections: Map<DataConnection, EstablishedE2EESession>
  coordinator: boolean
  released: boolean
  timer: ReturnType<typeof setTimeout> | null
  resolve: () => void
  reject: (error: Error) => void
}

export class PeerManager {
  private static instance: PeerManager
  private peer: Peer | null = null
  private connections: Map<string, DataConnection> = new Map()
  private mediaCalls: Map<string, MediaConnection> = new Map()
  private liveVoiceCalls: Map<string, MediaConnection> = new Map()
  private incomingLiveVoiceCalls: Map<string, MediaConnection> = new Map()
  private liveVoiceRetryTimers = new Map<string, ReturnType<typeof setTimeout>>()
  private liveVoiceReadyTimers = new Map<string, ReturnType<typeof setTimeout>>()
  private liveVoiceRetryCounts = new Map<string, number>()
  private autoTurnUpgradeState = new Map<string, { count: number; lastAt: number }>()
  private protectedCallIds = new Set<string>()
  private verifiedDtlsCallIds = new Set<string>()
  private peerLastSeen: Map<string, number> = new Map()
  private pendingHeartbeats = new Map<string, { connection: DataConnection; timestamp: number }>
  private hostRecovery: HostRecovery | null = null
  private hostTransfer: HostTransfer | null = null
  private preparedHostTransfer: HostTransferPlan | null = null
  private pendingZoneCalls = new Map<string, Peer>()
  private zoneCallTimer: ReturnType<typeof setTimeout> | null = null
  private proximitySyncTimer: ReturnType<typeof setTimeout> | null = null
  private heartbeatInterval: any = null
  private staleCheckInterval: any = null
  private roomCode: string | null = null
  private roomHostId: string | null = null
  public isHost: boolean = false
  private currentSignalingTier: SignalingTier = 'render'
  private isUsingLocalSignaling = false
  private lanEndpoint?: LanInvite
  private lanJoinGeneration = 0
  private lanRelay?: { owner: Peer; ready: Promise<string | undefined> }
  private requireFreshHostProof = false
  private verifiedHostConnections = new WeakSet<DataConnection>()
  private afterHostVerification = new WeakMap<DataConnection, () => void>()
  private manualConnections = new Set<ManualConnection>()
  private pendingManualInvite?: ManualConnection
  private sharedManualInvites?: Map<string, ManualConnection>
  private sharedInviteGeneration = 0
  private manualJoinReject?: (error: Error) => void
  private manualGeneration = 0
  private isIntentionalDisconnect = false
  private signalingReconnectTimer: any = null
  private signalingReconnectAttempts = 0
  private djPeer: Peer | null = null
  private djMediaCalls: Map<string, MediaConnection> = new Map()
  private djCallUnreadySince = new WeakMap<MediaConnection, number>()
  private djAudioStream: MediaStream | null = null
  private djBotId: string | null = null
  private djHealthCheckTimer: any = null
  private djSignalingReconnectTimer: ReturnType<typeof setTimeout> | null = null
  private djSignalingReconnectAttempts = 0
  private almSession?: AlmLive
  private nativeLive?: GStreamerRoom
  private nativeCapture?: NativeGStreamerCapture
  private e2eeSessions = new E2EESessionManager()
  private pairwiseRatchets = new PairwiseRatchetManager()
  private senderKeys = new SenderKeyManager()
  private e2eeInboundQueues = new Map<string, Promise<unknown>>()
  private outboundScopeQueues = new Map<string, Promise<unknown>>()
  private pendingRoomDms = new Map<string, { peerId: string; send: () => void; timer: ReturnType<typeof setTimeout> }>()
  private lastBroadcastZoneId: string | null | undefined = undefined
  private lastPeerZones = new Map<string, string | null | undefined>()
  private mediaE2EE = new MediaE2EEManager(undefined, undefined, peers => {
    this.unprotectedCallPeers ??= new Set()
    for (const peerId of peers) {
      this.unprotectedCallPeers.add(peerId)
      this.reportCallEncryptionUnavailable(peerId)
      this.endMediaCallWithPeer(peerId)
      const remote = useGameStore.getState().remotePlayers[peerId]
      if (remote) this.checkZoneCallEligibility(remote)
    }
  })
  private integrityFailedPeers = new Set<string>()
  private unprotectedCallPeers = new Set<string>()
  private e2eeCallFallbackTimers = new Map<string, ReturnType<typeof setTimeout>>()
  private pendingCallDtlsSigs = new Map<string, { dtlsFingerprint: string; verifiedAt: number }>()
  private sentCallDtlsSigs = new Map<string, string>()
  private almLiveKeys = new Map<string, { keyRaw: Uint8Array; salt: Uint8Array }>()
  private attachedCallSecurityPcs = new WeakSet<RTCPeerConnection>()
  private expectedHostFingerprint: string | null = null
  private acceptedHostTransfers = new Map<string, number>()
  private failoverCandidates = new Map<string, string>()
  private failoverRosterVersion = 0
  private failoverRosterHostFingerprint: string | null = null
  private failoverRosterBroadcastSeq = 0
  private allowedFailoverHostFingerprints: Set<string> | null = null
  private pendingHostMessages = new WeakMap<DataConnection, NetworkMessage[]>()
  private lastIntroductionRepair = new WeakMap<DataConnection, number>()
  private roomControlChannels = new WeakMap<DataConnection, RoomControlChannel>()
  private roomKnocks = new RoomKnocks()
  private outgoingKnocks = new Map<string, ReturnType<typeof setTimeout>>()
  private authenticatedHostFingerprint: string | null = null
  private localIdentity: LocalIdentity | null = null
  private get gstreamer(): GStreamerRoom {
    return this.nativeLive ??= new GStreamerRoom({
      rtc: { ...SHARED_RTC_CONFIG, iceServers: SHARED_RTC_CONFIG.iceServers?.filter(server =>
        (Array.isArray(server.urls) ? server.urls : [server.urls]).every(url => url.startsWith('stun:'))) },
      send: (to, signal) => {
        if (!this.peer) return
        this.forwardGStreamer({ type: 'LIVE_GSTREAMER', senderId: this.peer.id, payload: { to, signal }, timestamp: Date.now() })
      },
      eligible: id => useMediaStore.getState().isScreenSharing && this.sameLiveZone(id),
      watching: id => this.sameLiveZone(id) && !!useGameStore.getState().remotePlayers[id]?.isScreenSharing &&
        !!useLiveWatchStore.getState().watching[id],
      stream: (id, track, present) => {
        const media = useMediaStore.getState()
        if (present) media.setPeerScreenStream(id, new MediaStream([track, ...(media.peerStreams[id]?.getAudioTracks() ?? [])]))
        else if (media.peerScreenStreams[id]?.getVideoTracks().includes(track)) media.removePeerScreenStream(id)
      },
      rtp: (id, playing) => {
        setNativeLiveViewer(id, playing)
        const pc = this.mediaCalls.get(id)?.peerConnection
        const sender = pc && findVideoSender(pc)
        if (sender) syncScreenCaps(sender, id)
        MediaCallHandler.syncViewerAudio(this.mediaCalls, id)
      },
      e2ee: {
        signSdp: async (to, session, type, sdp) => {
          const owner = this.peer
          if (!owner || !this.e2eeSessions?.getSession(to)) return null
          const identity = await this.ensureLocalIdentity()
          return signData(
            identity.privateKey,
            utf8Bytes(`lira-e2ee-gst-v1|${owner.id}|${to}|${session}|${type}|${sdp}`)
          )
        },
        verifySdp: async (from, session, type, sdp, sig) => {
          const owner = this.peer
          const peerSession = this.e2eeSessions?.getSession(from)
          if (!owner || !peerSession) return true
          if (!sig) {
            useSecurityStore.getState().recordAlert({
              peerId: from,
              reason: 'plaintext_downgrade',
              message: `SDP GStreamer sem assinatura rejeitado de ${from}.`,
            })
            return false
          }
          const pubKey = await importIdentityPublicKey(peerSession.remoteIdentityPub)
          const ok = await verifySignature(
            pubKey,
            sig,
            utf8Bytes(`lira-e2ee-gst-v1|${from}|${owner.id}|${session}|${type}|${sdp}`)
          )
          if (!ok) {
            useSecurityStore.getState().recordAlert({
              peerId: from,
              reason: 'invalid_signature',
              message: `Assinatura SDP GStreamer inválida de ${from}.`,
            })
          }
          return ok
        },
      },
    })
  }

  private sameLiveZone(id: string): boolean {
    const { localPlayer, remotePlayers, proximityPeerIds } = useGameStore.getState()
    const peer = remotePlayers[id]
    if (!peer) return false
    const connected = this.mediaCalls.has(id) || proximityPeerIds.includes(id)
    return arePlayersCallEligible(localPlayer, peer, connected).eligible
  }

  private forwardGStreamer(msg: NetworkMessage<'LIVE_GSTREAMER'>): void {
    const direct = this.connections.get(msg.payload.to)
    const host = useGameStore.getState().connectionHostId
    const conn = direct?.open ? direct : !this.isHost && host ? this.connections.get(host) : undefined
    if (conn?.open) this.sendToPeer(conn, msg)
  }

  public setGStreamerCapture(capture?: NativeGStreamerCapture): void {
    this.nativeCapture = capture
    if (capture) this.gstreamer.setCapture(capture)
    else this.nativeLive?.setCapture()
  }

  public getGStreamerConnection(stream: MediaStream) { return this.nativeLive?.connection(stream) }

  private get alm(): AlmLive { return this.almSession ??= new AlmLive({
    id: () => this.peer?.id ?? null,
    peers: () => Object.keys(useGameStore.getState().remotePlayers),
    eligible: (id, root) => {
      const state = useGameStore.getState()
      const local = state.localPlayer
      const presenter = root === this.peer?.id ? local : state.remotePlayers[root]
      const participant = id === this.peer?.id ? local : state.remotePlayers[id]
      if (!presenter || !participant || presenter.isScreenSharing !== true || participant.isDjBot) return false
      if (local.currentZoneId != null) {
        return presenter.currentZoneId === local.currentZoneId && participant.currentZoneId === local.currentZoneId
      }
      const presenterOk =
        presenter === local ||
        arePlayersCallEligible(
          local,
          presenter,
          this.mediaCalls.has(presenter.id) || state.proximityPeerIds.includes(presenter.id)
        ).eligible
      const participantOk =
        participant === local ||
        arePlayersCallEligible(
          local,
          participant,
          this.mediaCalls.has(participant.id) || state.proximityPeerIds.includes(participant.id)
        ).eligible
      return presenterOk && participantOk
    },
    watching: root => !!useLiveWatchStore.getState().watching[root],
    send: (to, payload) => {
      if (this.peer) this.broadcast({ type: 'LIVE_ALM', senderId: this.peer.id, payload: { to, ...payload }, timestamp: Date.now() })
    },
    ice: async () => {
      const relays = await loadDynamicRelayIceServers()
      return { ...SHARED_RTC_CONFIG, iceServers: [...(SHARED_RTC_CONFIG.iceServers || []), ...relays] }
    },
    stream: (root, stream) => {
      if (stream) {
        const current = useMediaStore.getState().peerScreenStreams[root]
        if (current?.getVideoTracks()[0] !== stream.getVideoTracks()[0])
          useMediaStore.getState().setPeerScreenStream(root, stream)
      }
      else useMediaStore.getState().removePeerScreenStream(root)
    },
    rtp: (viewer, playing) => {
      setAlmViewer(viewer, playing)
      const pc = this.mediaCalls.get(viewer)?.peerConnection
      if (pc) { const sender = findVideoSender(pc); if (sender) syncScreenCaps(sender, viewer) }
      MediaCallHandler.syncViewerAudio(this.mediaCalls, viewer)
    },
    log: (event, data) => diagLog('screenshare', `alm-${event}`, data),
    e2ee: {
      signSignal: async (to, root, epoch, edgeId, sdp) => {
        const owner = this.peer
        if (!owner || !this.e2eeSessions?.getSession(to)) return null
        const identity = await this.ensureLocalIdentity()
        return signData(
          identity.privateKey,
          utf8Bytes(`lira-e2ee-alm-v1|${owner.id}|${to}|${root}|${epoch}|${edgeId}|${sdp}`)
        )
      },
      verifySignal: async (from, root, epoch, edgeId, sdp, sig) => {
        const owner = this.peer
        const peerSession = this.e2eeSessions?.getSession(from)
        if (!owner || !peerSession) return true
        if (!sig) {
          useSecurityStore.getState().recordAlert({
            peerId: from,
            reason: 'plaintext_downgrade',
            message: `Sinalização ALM sem assinatura rejeitada de ${from}.`,
          })
          return false
        }
        const pubKey = await importIdentityPublicKey(peerSession.remoteIdentityPub)
        const ok = await verifySignature(
          pubKey,
          sig,
          utf8Bytes(`lira-e2ee-alm-v1|${from}|${owner.id}|${root}|${epoch}|${edgeId}|${sdp}`)
        )
        if (!ok) {
          useSecurityStore.getState().recordAlert({
            peerId: from,
            reason: 'invalid_signature',
            message: `Assinatura ALM inválida de ${from}.`,
          })
        }
        return ok
      },
      distributeLiveKey: async (viewerId, root, epoch, keyRaw, salt, generation) => {
        const owner = this.peer
        if (!owner || !this.pairwiseRatchets?.hasSession(viewerId)) return false
        const identity = await this.ensureLocalIdentity()
        const keyB64 = toBase64Url(keyRaw)
        const saltB64 = toBase64Url(salt)
        const sig = await signData(
          identity.privateKey,
          utf8Bytes(`lira-e2ee-alm-key-v1|${root}|${epoch}|${generation}|${keyB64}|${saltB64}`)
        )
        const payload = {
          version: 1 as const,
          kind: 'alm-live-key' as const,
          root,
          almEpoch: epoch,
          keyGeneration: generation,
          keyB64,
          saltB64,
          senderPubB64: identity.publicKeyB64,
          signature: sig,
        }
        const scope = `alm:${root}:${epoch}`
        const envelope = await this.pairwiseRatchets.encryptJson(
          viewerId,
          owner.id,
          viewerId,
          payload
        )
        return this.sendUnicastViaTopology(viewerId, {
          type: 'E2EE_KEY_DISTRIBUTION',
          senderId: owner.id,
          payload: {
            to: viewerId,
            scope,
            epoch: generation,
            envelope,
          },
          timestamp: Date.now(),
        })
      },
      getLiveKey: (root, epoch, generation) => {
        return this.almLiveKeys?.get(`${root}::${epoch}::${generation}`) ?? null
      },
    },
  }) }

  private handleNetworkOnline = () => {
    if (this.isIntentionalDisconnect || !this.roomCode || this.hostRecovery) return
    if (useGameStore.getState().connectionStatus === 'connected' &&
        this.peer?.open && !this.peer.destroyed && !this.peer.disconnected) return
    this.reconnect()
  }

  private constructor() {
    registerReportContext('p2p', () => this.describeForReport())
    connectLiveView({
      send: (sharerId, watch, h) => this.sendLiveView(sharerId, watch, h),
      stats: (sharerId) => {
        const pc = this.mediaCalls.get(sharerId)?.peerConnection
        if (!pc || typeof pc.getStats !== 'function') return null
        return pc.getStats().then(stats => this.mediaCalls.get(sharerId)?.peerConnection === pc ? stats : null)
      },
      decoderFailed: (sharerId) => this.recoverLiveVideo(sharerId),
    })
    if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
      const handleBufferChanged = (e: any) => {
        const ms = e.detail || MediaCallHandler.DEFAULT_LIVE_BUFFER_MS
        MediaCallHandler.applyJitterBuffer(this.mediaCalls, ms)
      }
      window.addEventListener('lira:live-buffer-changed', handleBufferChanged)
      window.addEventListener('online', this.handleNetworkOnline)
    }
  }

  public static getInstance(): PeerManager {
    if (!PeerManager.instance) {
      PeerManager.instance = new PeerManager()
    }
    return PeerManager.instance
  }

  public getMediaCalls(forLocalLive = false): Map<string, MediaConnection> {
    if (forLocalLive && this.nativeCapture)
      return new Map([...this.mediaCalls].filter(([id]) => !this.nativeLive?.isSendingVideo(id)))
    return this.mediaCalls
  }

  public hasActiveMediaCall(peerId: string): boolean {
    return Boolean(
      this.mediaCalls.get(peerId) ||
      this.liveVoiceCalls.get(peerId) ||
      this.incomingLiveVoiceCalls.get(peerId)
    )
  }

  public refreshPeerConnectionStats(): void {
    void DynamicBufferManager.getInstance().evaluateAndAdjustBuffer()
  }

  public async switchPeerConnectionTransport(
    peerId: string,
    target: TransportPreference
  ): Promise<{ ok: boolean; route?: ConnectionRoute; turnProvider?: TurnProvider; reason?: string }> {
    const calls = Array.from(
      new Set(
        [
          this.mediaCalls.get(peerId),
          this.liveVoiceCalls.get(peerId),
          this.incomingLiveVoiceCalls.get(peerId),
        ].filter((c): c is MediaConnection => Boolean(c))
      )
    )
    if (calls.length === 0) {
      return { ok: false, reason: 'no_active_call' }
    }

    const bufferMgr = DynamicBufferManager.getInstance()
    const qualityStore = useNetworkQualityStore.getState()
    const previousQuality = qualityStore.peerQualities[peerId]
    const previousPref = previousQuality?.transportPreference ?? 'auto'

    if (target === 'auto') {
      await preparePeerManualTransport(this.peer, peerId, 'auto')
      for (const call of calls) setConnectionTransportAuto(call)
      bufferMgr.setPeerManualTransport(peerId, 'auto')
      qualityStore.setPeerQuality(peerId, {
        transportPreference: 'auto',
        isSwitchingTransport: false,
      })
      diagLog('p2p', 'rtc.manual-transport-auto', { peerId })
      void bufferMgr.evaluateAndAdjustBuffer()
      return { ok: true, route: previousQuality?.route }
    }

    const superPeerRelay = SuperPeerVoiceRelay.getInstance()
    const wasSuperPeerActive =
      superPeerRelay.isRelayActiveForPeer(peerId) || bufferMgr.getPeerRoutingTier(peerId) === 2

    if (wasSuperPeerActive) {
      superPeerRelay.stopRelay(peerId)
      MediaCallHandler.restorePeerDirectStream(peerId)
    }

    const anyOnTurn = calls.some((c) => getConnectionTransportInfo(c)?.mode === 'turn')
    if (
      target === 'direct' &&
      !anyOnTurn &&
      previousQuality?.route !== 'turn' &&
      (wasSuperPeerActive || previousQuality?.route === 'direct')
    ) {
      await preparePeerManualTransport(this.peer, peerId, 'direct')
      for (const call of calls) pinConnectionTransportMode(call, 'direct')
      bufferMgr.setPeerManualTransport(peerId, 'direct')
      qualityStore.setPeerQuality(peerId, {
        route: 'direct',
        turnProvider: undefined,
        transportPreference: 'direct',
        isSwitchingTransport: false,
      })
      void bufferMgr.evaluateAndAdjustBuffer()
      return { ok: true, route: 'direct' }
    }

    if (
      target === 'turn' &&
      !wasSuperPeerActive &&
      previousQuality?.route === 'turn' &&
      calls.every((c) => getConnectionTransportInfo(c)?.mode === 'turn')
    ) {
      await preparePeerManualTransport(this.peer, peerId, 'turn')
      for (const call of calls) pinConnectionTransportMode(call, 'turn')
      bufferMgr.setPeerManualTransport(peerId, 'turn')
      qualityStore.setPeerQuality(peerId, {
        route: 'turn',
        transportPreference: 'turn',
        isSwitchingTransport: false,
      })
      void bufferMgr.evaluateAndAdjustBuffer()
      return { ok: true, route: 'turn', turnProvider: previousQuality?.turnProvider }
    }

    const remotePlayer = useGameStore.getState().remotePlayers[peerId]
    if (this.peer && remotePlayer && this.mediaCalls.has(peerId)) {
      const prevSnapshot = snapshotPeerTransport(this.peer, peerId)
      const prep = await preparePeerTransport(this.peer, peerId, target, true)
      if (!prep.ok) {
        restorePeerTransport(this.peer, peerId, prevSnapshot)
        qualityStore.setPeerQuality(peerId, {
          transportPreference: previousPref,
          isSwitchingTransport: false,
        })
        return { ok: false, reason: prep.reason || 'switch_failed' }
      }

      qualityStore.setPeerQuality(peerId, {
        isSwitchingTransport: true,
      })
      diagLog('p2p', 'rtc.manual-transport-mbb', {
        peerId,
        target,
        relayTier: prep.relayTier,
      })
      const mbbResult = await MediaCallHandler.switchCallMakeBeforeBreak({
        remotePlayer,
        peer: this.peer,
        mediaCalls: this.mediaCalls,
        target,
        source: 'manual',
        e2eeMedia: this.shouldUseProtectedMediaForCall(peerId),
        endMediaCallWithPeer: (pid) => this.endMediaCallWithPeer(pid),
        onCallConnected: (pid) => this.onMediaCallConnected(pid),
        attemptRedialIfEligible: () => this.checkZoneCallEligibility(remotePlayer),
        onPeerConnectionReady: (pid, pc, call) => this.attachCallSecurity(pid, call, 'main', pc),
      })

      if (mbbResult.ok) {
        const activeTurnProvider =
          target === 'turn'
            ? (getConnectionTransportInfo(this.mediaCalls.get(peerId))?.relayTier ?? prep.relayTier)
            : undefined
        bufferMgr.setPeerManualTransport(peerId, target)
        qualityStore.setPeerQuality(peerId, {
          route: target === 'turn' ? 'turn' : 'direct',
          turnProvider: activeTurnProvider,
          transportPreference: target,
          isSwitchingTransport: false,
        })
        void bufferMgr.evaluateAndAdjustBuffer()
        return {
          ok: true,
          route: target === 'turn' ? 'turn' : 'direct',
          ...(activeTurnProvider ? { turnProvider: activeTurnProvider } : {}),
        }
      }

      restorePeerTransport(this.peer, peerId, prevSnapshot)
      qualityStore.setPeerQuality(peerId, {
        route: previousQuality?.route,
        turnProvider: previousQuality?.turnProvider,
        transportPreference: previousPref,
        isSwitchingTransport: false,
      })
      return { ok: false, reason: mbbResult.reason || 'switch_failed' }
    }

    // Fallback when remotePlayer or active mediaCall record isn't present: attempt in-place switch.
    const prep = await preparePeerManualTransport(this.peer, peerId, target)
    if (!prep.ok) {
      qualityStore.setPeerQuality(peerId, {
        transportPreference: previousPref,
        isSwitchingTransport: false,
      })
      return { ok: false, reason: prep.reason || 'switch_failed' }
    }

    if (target === 'direct') {
      for (const call of calls) {
        notifyRemoteClearManualTransport(this.peer, peerId, call.connectionId)
      }
    }
    const results = await Promise.all(
      calls.map((call) => switchConnectionTransport(call, target, 'manual_user_switch'))
    )
    const primaryResult = results[0]
    const anySucceeded = results.some((r) => r.ok)

    if (!anySucceeded) {
      clearPeerManualTransport(this.peer, peerId)
      qualityStore.setPeerQuality(peerId, {
        transportPreference: previousPref,
        isSwitchingTransport: false,
      })
      return { ok: false, reason: primaryResult?.reason || 'switch_failed' }
    }

    bufferMgr.setPeerManualTransport(peerId, target)
    const relayTier = results.find((r) => r.relayTier)?.relayTier
    qualityStore.setPeerQuality(peerId, {
      transportPreference: target,
      ...(target === 'turn' && relayTier ? { turnProvider: relayTier } : {}),
      isSwitchingTransport: calls.some((c) => Boolean(getConnectionTransportInfo(c)?.switching)),
    })
    void bufferMgr.evaluateAndAdjustBuffer()
    return {
      ok: true,
      route: target === 'turn' ? 'turn' : 'direct',
      ...(relayTier ? { turnProvider: relayTier } : {}),
    }
  }

  public getAlmTransmissionCounters(stream: MediaStream, local: boolean) {
    return this.almSession?.transmissionCounters(stream, local)
  }

  public getRoomCode(): string | null {
    return this.roomCode
  }

  public getConnection(peerId: string): DataConnection | undefined {
    return this.connections.get(peerId)
  }

  public async ensureLocalIdentity(): Promise<LocalIdentity> {
    if (!this.localIdentity) {
      this.localIdentity = await getLocalIdentity()
    }
    return this.localIdentity
  }

  public getRoomHostKeyFp(): string | null {
    if (this.isHost) {
      return this.localIdentity?.fingerprint ?? null
    }
    return this.getPinnedHostFingerprint()
  }

  private getPinnedHostFingerprint(): string | null {
    return this.expectedHostFingerprint ?? this.authenticatedHostFingerprint
  }

  private hasExpectedHostIdentity(): boolean {
    return Boolean(this.getPinnedHostFingerprint() || this.allowedFailoverHostFingerprints?.size)
  }

  private getRoomHostId(): string | null {
    return this.roomHostId ?? (this.roomCode ? `lira-${this.roomCode}-host` : null)
  }

  public getE2EESessionManager(): E2EESessionManager {
    return this.e2eeSessions
  }

  public getPairwiseRatchetManager(): PairwiseRatchetManager {
    return this.pairwiseRatchets
  }

  public getSenderKeyManager(): SenderKeyManager {
    return this.senderKeys
  }

  public getMediaE2EEManager(): MediaE2EEManager {
    return this.mediaE2EE
  }

  public hasPairwiseE2EESession(peerId: string): boolean {
    return this.pairwiseRatchets?.hasSession(peerId) ?? false
  }

  private clearCallDtlsForPeer(peerId: string) {
    const prefix = `${peerId}::`
    if (this.pendingCallDtlsSigs) {
      for (const k of Array.from(this.pendingCallDtlsSigs.keys())) {
        if (k.startsWith(prefix)) this.pendingCallDtlsSigs.delete(k)
      }
    }
    if (this.sentCallDtlsSigs) {
      for (const k of Array.from(this.sentCallDtlsSigs.keys())) {
        if (k.startsWith(prefix)) this.sentCallDtlsSigs.delete(k)
      }
    }
    if (useSecurityStore.getState().peers[peerId]) {
      useSecurityStore.getState().updatePeerMediaSecurity(peerId, { mediaEncrypted: false, callDtlsVerified: false })
    }
  }

  private clearE2EEState() {
    this.roomControlChannels = new WeakMap()
    this.roomKnocks = new RoomKnocks()
    this.outgoingKnocks?.forEach(clearTimeout)
    this.outgoingKnocks = new Map()
    this.authenticatedHostFingerprint = null
    this.cancelPendingRoomDms()
    this.e2eeSessions?.clear()
    this.pairwiseRatchets?.clear()
    this.senderKeys?.clear()
    this.e2eeInboundQueues?.clear()
    this.outboundScopeQueues?.clear()
    this.lastPeerZones?.clear()
    this.mediaE2EE?.clearAll()
    this.pendingCallDtlsSigs?.clear()
    this.sentCallDtlsSigs?.clear()
    this.almLiveKeys?.clear()
    this.autoTurnUpgradeState?.clear()
    this.protectedCallIds?.clear()
    this.verifiedDtlsCallIds?.clear()
    this.integrityFailedPeers?.clear()
    this.unprotectedCallPeers?.clear()
    this.e2eeCallFallbackTimers?.forEach((timer) => clearTimeout(timer))
    this.e2eeCallFallbackTimers?.clear()
    this.lastBroadcastZoneId = undefined
  }

  public async requestAutomaticTurnUpgrade(
    peerId: string,
    pc?: RTCPeerConnection,
    reason = 'sustained_packet_loss_or_jitter'
  ): Promise<boolean> {
    const remotePlayer = useGameStore.getState().remotePlayers[peerId]
    const activeCall = this.mediaCalls.get(peerId)
    if (!this.peer || !remotePlayer || !activeCall) {
      return pc ? forceDegradedUpgrade(pc, reason) : false
    }

    const qualityStore = useNetworkQualityStore.getState()
    const currentQuality = qualityStore.peerQualities[peerId]
    const transportInfo = getConnectionTransportInfo(activeCall)
    if (transportInfo?.manualOverride === 'direct' || currentQuality?.transportPreference === 'direct') {
      return false
    }
    if (MediaCallHandler.hasStandbyCall(peerId)) {
      return false
    }

    const now = Date.now()
    const prevUpgrade = this.autoTurnUpgradeState.get(peerId)
    if (prevUpgrade && (prevUpgrade.count >= 1 || now - prevUpgrade.lastAt < 45_000)) {
      return false
    }

    const prevSnapshot = snapshotPeerTransport(this.peer, peerId)
    const prep = await preparePeerTransport(this.peer, peerId, 'turn', false)
    if (!prep.ok) {
      restorePeerTransport(this.peer, peerId, prevSnapshot)
      return false
    }

    this.autoTurnUpgradeState.set(peerId, {
      count: (prevUpgrade?.count ?? 0) + 1,
      lastAt: now,
    })
    qualityStore.setPeerQuality(peerId, {
      isSwitchingTransport: true,
    })
    diagLog('p2p', 'rtc.auto-turn-mbb-start', {
      peerId,
      reason,
      relayTier: prep.relayTier,
    })

    const mbbResult = await MediaCallHandler.switchCallMakeBeforeBreak({
      remotePlayer,
      peer: this.peer,
      mediaCalls: this.mediaCalls,
      target: 'turn',
      source: 'auto',
      e2eeMedia: this.shouldUseProtectedMediaForCall(peerId),
      endMediaCallWithPeer: (pid) => this.endMediaCallWithPeer(pid),
      onCallConnected: (pid) => this.onMediaCallConnected(pid),
      attemptRedialIfEligible: () => this.checkZoneCallEligibility(remotePlayer),
      onPeerConnectionReady: (pid, callPc, call) => this.attachCallSecurity(pid, call, 'main', callPc),
    })

    if (mbbResult.ok) {
      qualityStore.setPeerQuality(peerId, {
        route: 'turn',
        turnProvider: prep.relayTier,
        isSwitchingTransport: false,
      })
      void DynamicBufferManager.getInstance().evaluateAndAdjustBuffer()
      return true
    }

    restorePeerTransport(this.peer, peerId, prevSnapshot)
    const currentUpgrade = this.autoTurnUpgradeState.get(peerId)
    if (currentUpgrade && currentUpgrade.lastAt === now) {
      this.autoTurnUpgradeState.set(peerId, {
        count: Math.max(0, currentUpgrade.count - 1),
        lastAt: now,
      })
    }
    qualityStore.setPeerQuality(peerId, {
      route: currentQuality?.route,
      turnProvider: currentQuality?.turnProvider,
      isSwitchingTransport: false,
    })
    return false
  }

  public sendVoiceRelayControl(targetPeerId: string, payload: any): void {
    const conn = this.connections.get(targetPeerId)
    if (conn?.open) {
      this.sendToPeer(conn, {
        type: 'VOICE_RELAY_CONTROL',
        senderId: this.peer?.id || useGameStore.getState().localPlayer.id,
        payload,
        timestamp: Date.now(),
      } as any)
    }
  }

  public sendVersionIncompatible(targetPeerId: string, minVersion: string, currentVersion: string, message?: string): void {
    let conn = this.connections.get(targetPeerId)
    if (!conn) {
      for (const [id, c] of this.connections.entries()) {
        if (id === targetPeerId || c.peer === targetPeerId) {
          conn = c
          break
        }
      }
    }
    if (conn?.open) {
      const warningText = message || `⚠️ Incompatibilidade de versão: este espaço exige o Lira >= v${minVersion} (versão atual: ${currentVersion}). Por favor, atualize o aplicativo.`
      this.sendToPeer(conn, {
        type: 'VERSION_INCOMPATIBLE',
        senderId: this.peer?.id || useGameStore.getState().localPlayer.id,
        payload: {
          minVersion,
          currentVersion,
          message: warningText,
        },
        timestamp: Date.now(),
      })

      // Also deliver as a standard CHAT_MESSAGE packet so legacy clients (< 1.1.210) receive
      // and display the warning in their chat window (#general) instead of silently ignoring it.
      this.sendToPeer(conn, {
        type: 'CHAT_MESSAGE',
        senderId: 'sistema',
        payload: {
          message: {
            id: 'version-incompatible-warning',
            senderId: 'sistema',
            senderName: 'Sistema',
            channelId: 'general',
            content: warningText,
            timestamp: Date.now(),
          },
        },
        timestamp: Date.now(),
      })
    }
  }

  public getPeerId(): string | null {
    return this.peer ? this.peer.id : null
  }

  public getSignalingTier(): SignalingTier {
    return this.currentSignalingTier
  }

  private describeForReport() {
    const peer = this.peer
    let open = 0
    for (const conn of this.connections.values()) if (conn.open) open++
    const now = Date.now()
    let quietestPeerMs = 0
    for (const seen of this.peerLastSeen.values()) quietestPeerMs = Math.max(quietestPeerMs, now - seen)
    return {
      peerId: peer ? peer.id : null,
      tier: this.currentSignalingTier,
      signaling: !peer ? 'none' : peer.destroyed ? 'destroyed' : peer.disconnected ? 'disconnected' : peer.open ? 'open' : 'connecting',
      roomCode: this.roomCode,
      host: this.isHost,
      connections: { total: this.connections.size, open },
      mediaCalls: this.mediaCalls.size,
      liveDistribution: this.alm.describe(),
      reconnectAttempts: this.signalingReconnectAttempts,
      reconnectPending: !!this.signalingReconnectTimer,
      leaving: this.isIntentionalDisconnect,
      quietestPeerMs: this.peerLastSeen.size > 0 ? quietestPeerMs : undefined,
      hostRecovery: this.hostRecovery ? {
        phase: this.hostRecovery.phase,
        round: this.hostRecovery.round,
        attempts: this.hostRecovery.attempts,
        candidateRank: this.hostRecovery.candidateRank,
        preferredCandidate: this.hostRecovery.preferredCandidate,
        preferenceRemainingMs: Math.max(0, this.hostRecovery.preferenceExpiresAt - now),
        clientPeerId: this.hostRecovery.clientPeerId,
        hostPeerId: this.hostRecovery.hostPeerId,
        elapsedMs: now - this.hostRecovery.startedAt,
      } : null,
    }
  }

  public async getLanInvites(): Promise<string[]> {
    const owner = this.peer
    const room = this.roomCode
    if (!this.isHost || !room || !owner) return []
    const target = this.currentSignalingTier === 'local' ? owner.id : getDirectSignaling(owner)?.getLanPeerId()
    if (!target) return []
    const route = await this.getSignedLanRoute(owner, room, target)
    if (!route || this.peer !== owner || this.roomCode !== room || !this.isHost) return []
    const { addresses, ...proof } = route
    return addresses.map(host => encodeLanInvite({ ...proof, room, host }))
  }

  private async registerLanPeer(id: string): Promise<Peer> {
    const peer = createPeerInstance(id, { tier: 'local' })
    try {
      await new Promise<void>((resolve, reject) => {
        const error = new Error('Não foi possível ativar a rede local neste computador. Tente novamente.')
        const timeout = setTimeout(() => reject(error), 4000)
        peer.on('open', () => { clearTimeout(timeout); resolve() })
        peer.on('error', () => { clearTimeout(timeout); reject(error) })
      })
    } catch (error) {
      peer.destroy()
      throw error
    } finally {
      peer.removeAllListeners()
    }
    return peer
  }

  private async getSignedLanRoute(owner: Peer, room: string, target: string): Promise<AllInvite['ipv6']> {
    const config = await window.electronAPI?.getSignalingConfig?.(target)
    if (this.peer !== owner || !config?.certificate || !config.admissionKey || !config.addresses.length) return
    const identity = await this.ensureLocalIdentity()
    if (this.peer !== owner || this.roomCode !== room || !this.isHost) return
    const proof = await signLanInvitation(room, { port: config.port, certificate: config.certificate,
      admissionKey: config.admissionKey, hostPeerId: owner.id, signalingPeerId: target }, identity)
    if (this.peer === owner && this.isHost) return { ...proof, addresses: config.addresses }
  }

  private async prepareIpv6Invite(owner: Peer, room: string): Promise<AllInvite['ipv6']> {
    const config = await window.electronAPI?.getSignalingConfig?.()
    if (!config?.certificate || !config.addresses.some(isGlobalIpv6InviteAddress) || this.peer !== owner) return
    let target: string | undefined = owner.id
    if (this.currentSignalingTier !== 'local') {
      const router = getDirectSignaling(owner)
      if (!router) return
      target = router.getLanPeerId()
      if (!target) {
        if (this.lanRelay?.owner !== owner) {
          const ready = this.registerLanPeer(createHostPeerId(room)).then(lanPeer => {
            if (this.peer !== owner || owner.destroyed) { lanPeer.destroy(); return }
            router.attachLanPeer(lanPeer, room)
            return lanPeer.id
          }).finally(() => { if (this.lanRelay?.ready === ready) this.lanRelay = undefined })
          this.lanRelay = { owner, ready }
        }
        target = await this.lanRelay.ready
      }
    }
    const route = target && await this.getSignedLanRoute(owner, room, target)
    if (!route) return
    const addresses = [...new Set(route.addresses.filter(isGlobalIpv6InviteAddress))].slice(0, 4)
    if (addresses.length) return { ...route, addresses }
  }

  public async enableLanHosting(): Promise<string[]> {
    const owner = this.peer
    const room = this.roomCode
    if (!owner || !room || !this.isHost) throw new Error('Somente o anfitrião pode ativar a rede local.')

    const existing = this.currentSignalingTier === 'local' ? owner.id : getDirectSignaling(owner)?.getLanPeerId()
    if (existing) return this.getLanInvites()
    const config = await window.electronAPI?.getSignalingConfig?.()
    if (!config?.addresses?.length) throw new Error('Nenhum endereço de rede disponível. Verifique a conexão deste computador.')
    if (this.peer !== owner || this.roomCode !== room || !this.isHost) throw new Error('O espaço mudou. Abra Convites individuais novamente.')

    const ensureRoomIsEmpty = () => {
      if (this.connections.size || Object.values(owner.connections || {}).some(connections => connections.length)
        || [...this.manualConnections].some(session => session.isLinked())) {
        throw new Error('Ative a rede local quando estiver sozinho no espaço.')
      }
      if (this.manualConnections.size) throw new Error('Expire os convites diretos pendentes antes de ativar a rede local.')
    }
    ensureRoomIsEmpty()

    const localPeer = await this.registerLanPeer(createHostPeerId(room))
    try {
      if (this.peer !== owner || this.roomCode !== room || !this.isHost) throw new Error('O espaço mudou. Abra Convites individuais novamente.')
      ensureRoomIsEmpty()
    } catch (error) {
      localPeer.destroy()
      throw error
    }

    clearTimeout(this.signalingReconnectTimer)
    this.signalingReconnectTimer = null
    this.signalingReconnectAttempts = 0
    this.lanEndpoint = undefined
    this.peer = localPeer
    this.roomHostId = localPeer.id
    this.currentSignalingTier = 'local'
    this.isUsingLocalSignaling = true
    owner.removeAllListeners()
    owner.destroy()
    this.setupPeerListeners()
    this.setupSignalingListeners(localPeer)
    const state = useGameStore.getState()
    state.setLocalPlayer({ id: localPeer.id })
    state.setConnectionHostId(localPeer.id)
    state.setSignalingTier('local')
    state.setConnected(true)
    state.setIsRoomPublic(false)
    return this.getLanInvites()
  }

  private async newManualConnection(onEnd?: () => void): Promise<ManualConnection> {
    const owner = this.peer
    if (!owner) throw new Error('Entre em um espaço antes de gerar um convite.')
    const relays = await loadDynamicRelayIceServers()
    const iceServers = [...buildIceServers(), ...relays]
    if (this.peer !== owner || owner.destroyed) throw new Error('A sala foi encerrada.')
    const session = new ManualConnection(() => new RTCPeerConnection({ ...SHARED_RTC_CONFIG, iceServers, iceTransportPolicy: 'all' }),
      (remote, channel, pc) => {
        if (this.peer !== owner || owner.destroyed) { pc.close(); return }
        const router = getDirectSignaling(owner)!
        channel.addEventListener('message', event => {
          if (this.peer !== owner || typeof event.data !== 'string' || event.data.length > 160000) return
          try { router.receive(JSON.parse(event.data), remote) } catch { }
        })
        const remove = router.addLink(remote, packet => {
          if (channel.readyState !== 'open' || channel.bufferedAmount > 1024 * 1024) throw new Error('Canal ocupado')
          channel.send(JSON.stringify(packet))
        })
        channel.addEventListener('close', () => { remove(); this.manualConnections.delete(session); onEnd?.() }, { once: true })
      }, error => {
        this.manualConnections.delete(session)
        onEnd?.()
        if (this.peer === owner) this.manualJoinReject?.(error)
      })
    this.manualConnections.add(session)
    return session
  }

  public async createDirectInvite(): Promise<string> {
    const room = this.roomCode
    const host = this.peer?.id
    if (!this.isHost || !room || !host) throw new Error('Somente o anfitrião pode gerar um convite direto.')
    this.cancelDirectInvite()
    const generation = this.manualGeneration
    const [session, identity] = await Promise.all([
      this.newManualConnection(),
      this.ensureLocalIdentity().catch(() => null),
    ])
    if (generation !== this.manualGeneration) {
      session.close(); this.manualConnections.delete(session)
      throw new Error('Convite direto cancelado.')
    }
    this.pendingManualInvite = session
    return session.offer(room, host, identity?.fingerprint)
  }
  public async acceptDirectAnswer(answer: string): Promise<void> {
    const { session } = decodeDirectInvite(answer)
    const pending = this.sharedManualInvites?.get(session) ?? this.pendingManualInvite
    if (!pending) throw new Error('Gere um convite antes de receber uma resposta.')
    await pending.accept(answer)
    this.sharedManualInvites?.delete(session)
  }

  private async createSharedDirectOffer(
    room: string,
    host: string,
    hostFingerprint: Promise<string | undefined>
  ) {
    const generation = this.sharedInviteGeneration
    const invites = this.sharedManualInvites ??= new Map()
    if (invites.size >= 25) return
    let id: string | undefined
    const session = await this.newManualConnection(() => { if (id) invites.delete(id) })
    try {
      if (generation !== this.sharedInviteGeneration) throw new Error('Convite direto expirado pelo anfitrião.')
      const hostKeyFp = await hostFingerprint
      const offer = decodeDirectInvite(await session.offer(room, host, hostKeyFp))
      if (!this.manualConnections.has(session)) throw new Error('O espaço mudou. Copie o convite novamente.')
      id = offer.session
      invites.set(id, session)
      return offer
    } catch (error) {
      session.close()
      this.manualConnections.delete(session)
      throw error
    }
  }

  public async createAllInvite(): Promise<string> {
    const owner = this.peer
    const room = this.roomCode
    if (!owner || !room || !this.isHost) throw new Error('Somente o anfitrião pode gerar um convite completo.')
    const generation = this.sharedInviteGeneration
    const hostFingerprint = this.ensureLocalIdentity().then(identity => identity.fingerprint).catch(() => undefined)
    const [ipv6, direct, fingerprint] = await Promise.allSettled([
      this.prepareIpv6Invite(owner, room),
      this.createSharedDirectOffer(room, owner.id, hostFingerprint),
      hostFingerprint,
    ])
    if (this.peer !== owner || this.roomCode !== room || !this.isHost) throw new Error('O espaço mudou. Copie o convite novamente.')
    const hostKeyFp = fingerprint.status === 'fulfilled' ? fingerprint.value : undefined
    const tier = this.currentSignalingTier
    const online = (tier === 'render' || tier === 'public') && !!hostKeyFp
    const invite: AllInvite = {
      version: 1, room,
      ...(online ? { signaling: tier } : {}),
      ...(online && RANDOM_HOST_PEER_ID.test(owner.id) ? { hostPeerId: owner.id } : {}),
      ipv6: ipv6.status === 'fulfilled' ? ipv6.value : undefined,
      direct: generation === this.sharedInviteGeneration && direct.status === 'fulfilled' ? direct.value : undefined,
      ...(hostKeyFp ? { hostKeyFp } : {}),
    }
    if (!invite.signaling && !invite.ipv6 && !invite.direct) throw new Error('Não foi possível gerar um convite. Verifique sua conexão e tente novamente.')
    return encodeAllInvite(invite)
  }

  public getOnlineRoomInvite(): string | undefined {
    const tier = this.currentSignalingTier
    const hostPeerId = this.getRoomHostId()
    const hostKeyFp = this.getRoomHostKeyFp()
    if (!this.roomCode || !hostPeerId || !hostKeyFp || (tier !== 'render' && tier !== 'public')) return
    return encodeAllInvite({ version: 1, room: this.roomCode, signaling: tier, hostKeyFp,
      ...(RANDOM_HOST_PEER_ID.test(hostPeerId) ? { hostPeerId } : {}) })
  }

  public async joinAllInvite(invite: AllInvite, player: Player): Promise<string | undefined> {
    const directHostKeyFp = invite.direct?.hostKeyFp
    if (invite.hostKeyFp && directHostKeyFp && invite.hostKeyFp !== directHostKeyFp) {
      throw new Error('A identidade do anfitrião diverge entre as rotas do convite. Peça um novo convite.')
    }
    const hostKeyFp = invite.hostKeyFp ?? directHostKeyFp
    const routes = []
    if (invite.signaling && hostKeyFp) routes.push({ code: invite.room, tier: invite.signaling })
    if (invite.ipv6) {
      const { addresses, ...proof } = invite.ipv6
      for (const host of addresses) routes.push({ code: encodeLanInvite({ ...proof, room: invite.room, host }), tier: 'local' as const })
    }
    for (const { code, tier } of routes) {
      try {
        await this.joinRoom(code, player, SIGNALING_TIERS.indexOf(tier), undefined, true, hostKeyFp, invite.hostPeerId)
        return
      } catch (error) {
        const hasDirectFallback = invite.direct && invite.direct.expiresAt > Date.now()
        if (this.isIntentionalDisconnect || (routes.length === 1 && !hasDirectFallback)) throw error
      }
    }
    if (invite.direct && invite.direct.expiresAt > Date.now()) {
      this.expectedHostFingerprint = hostKeyFp ?? null
      return encodeDirectInvite({ ...invite.direct, hostKeyFp })
    }
    throw new Error('Nenhuma rota do convite conectou. Peça ao anfitrião um novo convite.')
  }
  public cancelDirectInvite() {
    this.manualGeneration++
    const session = this.pendingManualInvite
    this.pendingManualInvite = undefined
    if (session && !session.isLinked()) { session.close(); this.manualConnections.delete(session) }
  }

  public expirePendingDirectInvites(): number {
    if (!this.isHost) return 0
    this.manualGeneration++
    this.sharedInviteGeneration++
    this.pendingManualInvite = undefined
    this.sharedManualInvites?.clear()
    let expired = 0
    for (const session of this.manualConnections) {
      if (session.isLinked()) continue
      this.manualConnections.delete(session)
      session.close()
      expired++
    }
    return expired
  }
  public async prepareDirectJoin(text: string, player: Player): Promise<{ answer: string; connected: Promise<void> }> {
    const invite = decodeDirectInvite(text)
    if (invite.kind !== 'offer') throw new Error('Cole o convite enviado pelo anfitrião.')
    const connected = this.joinRoom(invite.room, player, SIGNALING_TIERS.indexOf('direct'), invite.guest, false, invite.hostKeyFp, invite.host)
    const owner = this.peer
    void connected.catch(() => {})
    try {
      const session = await this.newManualConnection()
      const answer = await session.answer(text)
      return { answer, connected }
    } catch (error) { if (this.peer === owner) this.disconnect(); throw error }
  }

  private clearManualConnections() {
    this.manualGeneration++
    this.manualJoinReject?.(new Error('Conexão direta cancelada.'))
    this.manualJoinReject = undefined
    for (const session of this.manualConnections) session.close()
    this.manualConnections.clear()
    this.sharedManualInvites?.clear()
    this.pendingManualInvite = undefined
  }

  public getCurrentHostPeerId(): string | null {
    return this.peer?.id ?? this.roomHostId
  }

  public async createRoom(
    roomCode: string,
    localPlayer: Player,
    options?: {
      roomName?: string
      roomDescription?: string
      picture?: string | null
      isPublic?: boolean
      maxPlayers?: number
      color?: string
      connectionMode?: 'auto' | 'lan' | 'direct'
      isServerPublished?: boolean
      publishedOwnerKeyFp?: string | null
    },
    tierIndex: number = 0,
    retryCount: number = 0,
    recovering = false,
    rejoinHostId?: string,
  ): Promise<string> {
    this.lanJoinGeneration++
    this.clearManualConnections()
    this.lanEndpoint = undefined
    if (tierIndex === 0) {
      if (!recovering) {
        this.acceptedHostTransfers.clear()
      }
      if (options?.connectionMode === 'lan') tierIndex = SIGNALING_TIERS.indexOf('local')
      if (options?.connectionMode === 'direct') tierIndex = SIGNALING_TIERS.indexOf('direct')
    }
    this.cancelHostTransfer()
    this.cancelHostRecovery()
    this.stopHeartbeat()
    if (!recovering && this.roomCode && this.roomCode !== sanitizeRoomCode(roomCode)) {
      void PublishedRoomsService.getInstance().flushPendingMapSaves()
      PublishedRoomsService.getInstance().stopActiveSessionHeartbeat(true)
    }
    this.clearPendingZoneCalls()
    this.roomCode = sanitizeRoomCode(roomCode)
    this.isHost = true
    this.requireFreshHostProof = false
    useGameStore.setState({ hostTransferAvailable: false })
    this.expectedHostFingerprint = null
    this.allowedFailoverHostFingerprints = null
    this.failoverCandidates?.clear()
    this.failoverRosterVersion = 0
    this.failoverRosterHostFingerprint = null
    this.failoverRosterBroadcastSeq = 0
    this.clearE2EEState()
    void this.ensureLocalIdentity().catch(() => {})
    this.isIntentionalDisconnect = false
    if (this.signalingReconnectTimer) {
      clearTimeout(this.signalingReconnectTimer)
      this.signalingReconnectTimer = null
    }
    this.signalingReconnectAttempts = 0
    const currentTier: SignalingTier = SIGNALING_TIERS[tierIndex] || 'render'
    const hostPeerId = rejoinHostId ?? (retryCount > 0 && this.roomHostId && RANDOM_HOST_PEER_ID.exec(this.roomHostId)?.[1] === this.roomCode
      ? this.roomHostId : createHostPeerId(this.roomCode))
    this.roomHostId = hostPeerId

    if (this.peer) {
      try {
        this.peer.removeAllListeners?.()
        this.peer.destroy()
      } catch (e) { }
      this.peer = null
    }

    this.currentSignalingTier = currentTier
    this.isUsingLocalSignaling = (currentTier === 'local')

    return new Promise((resolve, reject) => {
      let resolved = false
      let hostTimeout: any = null

      diagLog('room', 'create-begin', { roomCode: this.roomCode, hostPeerId, tier: currentTier })

      const tryNextTier = (reason: string) => {
        if (resolved) return
        if (this.peer !== myPeer) return
        resolved = true
        if (hostTimeout) clearTimeout(hostTimeout)
        try {
          myPeer.removeAllListeners?.()
          myPeer.destroy()
        } catch (e) { }
        if (this.peer === myPeer) {
          this.peer = null
        }
        markSignalingTierFailed(currentTier, 2 * 60 * 1000)

        if (retryCount > 0) {
          // A reclaim belongs to the original room's signaling server.
          useGameStore.getState().setConnected(false)
          useGameStore.getState().setConnectionStatus('disconnected')
          reject(new Error(`Não foi possível retomar o espaço no servidor P2P (${reason}). Tente novamente em instantes.`))
        } else if (tierIndex < SIGNALING_TIERS.length - 1) {
          const nextTier = SIGNALING_TIERS[tierIndex + 1]
          console.warn(`[P2P Host] Signaling tier '${currentTier}' failed (${reason}). Falling back to '${nextTier}'...`)
          this.createRoom(this.roomCode!, localPlayer, options, tierIndex + 1, 0, recovering, rejoinHostId)
            .then(resolve)
            .catch(reject)
        } else {
          useGameStore.getState().setConnected(false)
          useGameStore.getState().setConnectionStatus('disconnected')
          reject(new Error('Tempo limite de conexão excedido ao registrar o espaço no servidor P2P (todos os servidores falharam).'))
        }
      }

      // [Tentativa 1: Primário] Render (timeout 4s)
      // [Tentativa 2: Fallback] Público 0.peerjs.com (timeout 5s)
      // [Tentativa 3: Local] 127.0.0.1 (timeout 4s)
      const timeoutMs = currentTier === 'render' ? 4000 : currentTier === 'public' ? 5000 : 4000
      hostTimeout = setTimeout(() => {
        if (!resolved) {
          if (this.peer !== myPeer) return
          console.warn(`[P2P Host] Host registration timeout (${hostPeerId}) on tier '${currentTier}'`)
          diagLog('room', 'create-timeout', { roomCode: this.roomCode, hostPeerId, tier: currentTier })
          tryNextTier('timeout')
        }
      }, timeoutMs)

      let myPeer: Peer
      try { myPeer = createPeerInstance(hostPeerId, { tier: currentTier }) }
      catch (error) {
        resolved = true
        clearTimeout(hostTimeout)
        markSignalingTierFailed(currentTier)
        if (retryCount === 0 && tierIndex < SIGNALING_TIERS.length - 1) {
          this.createRoom(this.roomCode!, localPlayer, options, tierIndex + 1, 0, recovering, rejoinHostId).then(resolve, reject)
        } else reject(error)
        return
      }
      this.peer = myPeer

      this.peer.on('open', (id) => {
        if (resolved) {
          if (this.peer === myPeer) {
            this.signalingReconnectAttempts = 0
            if (this.signalingReconnectTimer) {
              clearTimeout(this.signalingReconnectTimer)
              this.signalingReconnectTimer = null
            }
            useGameStore.getState().setConnected(true)
            useGameStore.getState().setConnectionStatus('connected')
            this.recheckZoneCalls()
          }
          return
        }
        if (this.peer !== myPeer) {
          try {
            myPeer.destroy()
          } catch { }
          return
        }
        resolved = true
        this.currentSignalingTier = currentTier
        if (currentTier !== 'direct') setActiveSignalingTier(currentTier)
        this.isUsingLocalSignaling = (currentTier === 'local')
        useGameStore.getState().setSignalingTier(currentTier)
        this.signalingReconnectAttempts = 0
        if (this.signalingReconnectTimer) {
          clearTimeout(this.signalingReconnectTimer)
          this.signalingReconnectTimer = null
        }
        if (hostTimeout) clearTimeout(hostTimeout)
        console.log(`[P2P] Room created with Host ID: ${id} on tier: ${currentTier}`)
        diagLog('room', 'create-open', { roomCode: this.roomCode, hostPeerId: id, tier: currentTier })
        const currentLocal = useGameStore.getState().localPlayer
        useGameStore.getState().setLocalPlayer({
          id,
          gameId: currentLocal.gameId || currentLocal.id,
          isHost: true,
          role: 'host',
        })
        if (recovering) useGameStore.getState().setConnectionHostId(id)
        else useGameStore.getState().setRoomSession(this.roomCode!, true, options)
        if (useGameStore.getState().isServerPublished && this.roomCode) {
          PublishedRoomsService.getInstance().startActiveSessionHeartbeat(
            this.roomCode,
            id,
            () => {
              const s = useGameStore.getState()
              return {
                hostName: s.localPlayer.name,
                hostColor: s.localPlayer.avatar?.shirtColor || s.roomColor,
                playerCount: Object.keys(s.remotePlayers).length + 1,
              }
            },
          )
        }
        restoreRoomChannels(this.roomCode!)
        useGameStore.getState().setConnected(true)
        useGameStore.getState().setConnectionStatus('connected')
        this.setupPeerListeners()
        this.setupSignalingListeners(myPeer)
        this.startHeartbeat()
        resolve(this.roomCode!)
      })

      this.peer.on('error', async (err: any) => {
        if (resolved) {
          if (this.peer !== myPeer) return
          console.warn('[P2P] Runtime error on host peer:', err)
          const errType = err?.type || ''
          if (errType === 'network' || errType === 'server-error' || errType === 'socket-error' || errType === 'socket-closed') {
            useGameStore.getState().setConnectionStatus('reconnecting')
            this.scheduleSignalingReconnect()
          }
          if (errType === 'peer-unavailable' || err?.message?.includes('Could not connect to peer')) {
            this.handlePeerUnavailable(err)
          }
          return
        }
        if (this.peer !== myPeer) return
        if (hostTimeout) clearTimeout(hostTimeout)
        console.warn(`[P2P] Error hosting room on tier '${currentTier}':`, err)
        diagLog('room', 'create-error', {
          roomCode: this.roomCode,
          tier: currentTier,
          type: err?.type || null,
          message: String(err?.message || err || '').slice(0, 160),
        })

        if (err?.type === 'unavailable-id' || err?.message?.includes('is taken')) {
          resolved = true
          myPeer.removeAllListeners?.()
          try { myPeer.destroy() } catch { }
          // A previous registration can outlive its socket. Retry hosting on the same tier only.
          if (retryCount === 0 && (currentTier === 'render' || currentTier === 'public')) {
            await new Promise<void>(done => setTimeout(done, 1000))
            if (this.peer !== myPeer || this.isIntentionalDisconnect) {
              reject(new Error('Conexão cancelada durante a abertura da sala.'))
              return
            }
            this.peer = null
            this.createRoom(roomCode, localPlayer, options, tierIndex, retryCount + 1, recovering, rejoinHostId).then(resolve, reject)
          } else {
            this.peer = null
            useGameStore.getState().setConnected(false)
            useGameStore.getState().setConnectionStatus('disconnected')
            reject(err)
          }
        } else if (
          err?.type === 'network' ||
          err?.type === 'server-error' ||
          err?.type === 'socket-error' ||
          err?.type === 'socket-closed'
        ) {
          tryNextTier(err?.type || 'network-error')
        } else if (tierIndex < SIGNALING_TIERS.length - 1) {
          tryNextTier(err?.message || 'error')
        } else {
          resolved = true
          try {
            if (this.peer) {
              this.peer.removeAllListeners?.()
              this.peer.destroy()
              this.peer = null
            }
          } catch (e) { }
          useGameStore.getState().setConnected(false)
          useGameStore.getState().setConnectionStatus('disconnected')
          useGameStore.getState().setRoomSession('', false)

          let friendlyMsg = err?.message || `Falha ao registrar espaço P2P: ${err?.type || 'erro de rede'}`
          if (err?.type === 'network' || err?.type === 'socket-error' || err?.type === 'socket-closed') {
            friendlyMsg = 'Não foi possível conectar ao servidor de sinalização P2P. Verifique sua conexão ou tente novamente em instantes.'
          }
          reject(new Error(friendlyMsg))
        }
      })
    })
  }

  public async joinRoom(
    roomCode: string,
    localPlayer: Player,
    tierIndex: number = 0,
    directPeerId?: string,
    onlyTier = false,
    expectedHostKeyFp?: string,
    invitedHostId?: string,
  ): Promise<void> {
    const generation = ++this.lanJoinGeneration
    let lanInvite: ReturnType<typeof decodeLanInvite> | undefined
    if (roomCode.trim().startsWith('LIRA-LAN:')) {
      lanInvite = decodeLanInvite(roomCode)
      const fingerprint = await verifyLanInvitation(lanInvite)
      if (generation !== this.lanJoinGeneration) throw new Error('Conexão cancelada.')
      if (expectedHostKeyFp && fingerprint !== expectedHostKeyFp) throw new Error('A identidade do anfitrião diverge do convite.')
      expectedHostKeyFp = fingerprint
      invitedHostId = lanInvite.hostPeerId
      roomCode = lanInvite.room
      tierIndex = SIGNALING_TIERS.indexOf('local')
      onlyTier = true
    }
    if (SIGNALING_TIERS[tierIndex] === 'local' && !lanInvite) {
      useGameStore.getState().setConnected(false)
      useGameStore.getState().setConnectionStatus('disconnected')
      throw new Error('O servidor de sinalização online não encontrou o anfitrião. Use um convite de conexão direta ou da rede local enviado por ele.')
    }
    const nextRoom = sanitizeRoomCode(roomCode)
    if (invitedHostId && invitedHostId !== `lira-${nextRoom}-host`) {
      if (RANDOM_HOST_PEER_ID.exec(invitedHostId)?.[1] !== nextRoom || (!expectedHostKeyFp && !directPeerId)) {
        throw new Error('Peça ao anfitrião um convite com a identidade da sala.')
      }
    }
    this.clearManualConnections()
    this.lanEndpoint = lanInvite
    this.expectedHostFingerprint = expectedHostKeyFp ?? null
    this.allowedFailoverHostFingerprints = null
    this.failoverCandidates?.clear()
    this.failoverRosterVersion = 0
    this.failoverRosterHostFingerprint = null
    this.failoverRosterBroadcastSeq = 0
    const requireFreshHostProof = !!expectedHostKeyFp
    this.requireFreshHostProof = requireFreshHostProof
    this.clearE2EEState()
    void this.ensureLocalIdentity().catch(() => {})
    if (SIGNALING_TIERS[tierIndex] === 'direct' && !directPeerId) {
      useGameStore.getState().setConnected(false)
      useGameStore.getState().setConnectionStatus('disconnected')
      throw new Error('Os servidores de sinalização estão indisponíveis. Use um convite de conexão direta ou da rede local para encontrar o anfitrião.')
    }
    this.cancelHostTransfer()
    this.cancelHostRecovery()
    this.stopHeartbeat()
    if (this.roomCode && this.roomCode !== nextRoom) {
      void PublishedRoomsService.getInstance().flushPendingMapSaves()
      PublishedRoomsService.getInstance().stopActiveSessionHeartbeat(true)
    }
    this.clearPendingZoneCalls()
    if (this.roomCode !== nextRoom) {
      this.acceptedHostTransfers.clear()
    }
    this.roomCode = nextRoom
    this.isHost = false
    useGameStore.setState({ hostTransferAvailable: false })
    this.isIntentionalDisconnect = false
    if (this.signalingReconnectTimer) {
      clearTimeout(this.signalingReconnectTimer)
      this.signalingReconnectTimer = null
    }
    this.signalingReconnectAttempts = 0
    const clientPeerId = directPeerId || `lira-${this.roomCode}-peer-${crypto.randomUUID()}`
    const hostPeerId = invitedHostId ?? `lira-${this.roomCode}-host`
    this.roomHostId = hostPeerId

    if (this.peer) {
      try {
        this.peer.removeAllListeners?.()
        this.peer.destroy()
      } catch (e) { }
      this.peer = null
    }

    const currentTier: SignalingTier = SIGNALING_TIERS[tierIndex] || 'render'
    this.currentSignalingTier = currentTier
    this.isUsingLocalSignaling = (currentTier === 'local')

    return new Promise((resolve, reject) => {
      let isResolved = false
      let fallbackTimer: any = null
      let joinTimeout: any = null
      let hostConnection: DataConnection | null = null

      diagLog('room', 'join-begin', { roomCode: this.roomCode, clientPeerId, tier: currentTier })

      const failHostConnection = (reason: string) => {
        if (isResolved || this.peer !== myPeer || this.isIntentionalDisconnect) return
        isResolved = true
        if (fallbackTimer) clearTimeout(fallbackTimer)
        if (joinTimeout) clearTimeout(joinTimeout)
        const pc = hostConnection?.peerConnection
        diagLog('room', 'join-host-failed', {
          roomCode: this.roomCode,
          tier: currentTier,
          reason,
          connectionState: pc?.connectionState ?? null,
          iceConnectionState: pc?.iceConnectionState ?? null,
          iceGatheringState: pc?.iceGatheringState ?? null,
          signalingState: pc?.signalingState ?? null,
          relayConfigured: SHARED_RTC_CONFIG.iceServers?.some(server =>
            (typeof server.urls === 'string' ? [server.urls] : server.urls).some(url => /^turns?:/.test(url))) ?? false,
        })
        // A registered signaling peer is not proof of an established transport.
        // A failed transport is not proof that the host has left, either.
        this.peer = null
        if (currentTier === 'direct') this.clearManualConnections()
        if (this.connections.get(hostPeerId) === hostConnection) this.connections.delete(hostPeerId)
        this.stopHeartbeat()
        myPeer.removeAllListeners?.()
        try { myPeer.destroy() } catch { }
        useGameStore.getState().setConnected(false)
        useGameStore.getState().setConnectionHostId(null)
        useGameStore.getState().setConnectionStatus('disconnected')
        const message = reason === 'host-verification'
          ? 'Não foi possível verificar a identidade do anfitrião. Peça um novo convite.'
          : `Não foi possível estabelecer conexão com o anfitrião da sala ${this.roomCode}. A rede pode estar bloqueando a conexão entre os participantes. Confira a conexão dos dois participantes ou tente outra rede.`
        reject(new Error(message))
      }

      const tryNextTier = () => {
        if (isResolved) return
        if (this.peer !== myPeer) return
        if (onlyTier) { failHostConnection('signaling-unavailable'); return }
        isResolved = true
        if (fallbackTimer) clearTimeout(fallbackTimer)
        if (joinTimeout) clearTimeout(joinTimeout)

        try {
          myPeer.removeAllListeners?.()
          myPeer.destroy()
        } catch (e) { }
        if (this.peer === myPeer) {
          this.peer = null
        }
        markSignalingTierFailed(currentTier, 2 * 60 * 1000)

        if (tierIndex < SIGNALING_TIERS.length - 1) {
          const nextTier = SIGNALING_TIERS[tierIndex + 1]
          console.log(`[P2P Join] Signaling tier '${currentTier}' unreachable. Trying fallback tier '${nextTier}'...`)
          this.joinRoom(this.roomCode!, localPlayer, tierIndex + 1, undefined, false, expectedHostKeyFp, invitedHostId)
            .then(resolve)
            .catch(reject)
        } else {
          this.stopHeartbeat()
          useGameStore.getState().setConnected(false)
          useGameStore.getState().setConnectionStatus('disconnected')
          reject(new Error('Não foi possível conectar aos servidores de sinalização P2P. Verifique sua conexão ou tente novamente em instantes.'))
        }
      }

      joinTimeout = setTimeout(() => {
        if (!isResolved) {
          if (this.peer !== myPeer) return
          console.warn(`[P2P Join] Connection timeout on tier '${currentTier}' for room ${this.roomCode}`)
          diagLog('room', 'join-tier-timeout', { roomCode: this.roomCode, tier: currentTier })
          tryNextTier()
        }
      }, 10000)

      let myPeer: Peer
      try { myPeer = createPeerInstance(clientPeerId, { tier: currentTier, endpoint: lanInvite, hostPeerId }) }
      catch (error) {
        isResolved = true
        clearTimeout(joinTimeout)
        if (!onlyTier) markSignalingTierFailed(currentTier)
        if (!onlyTier && tierIndex < SIGNALING_TIERS.length - 1) {
          this.joinRoom(this.roomCode!, localPlayer, tierIndex + 1, undefined, false, expectedHostKeyFp, invitedHostId).then(resolve, reject)
        } else reject(error)
        return
      }
      this.peer = myPeer
      if (currentTier === 'direct') this.manualJoinReject = error => {
        if (isResolved || this.peer !== myPeer) return
        isResolved = true
        clearTimeout(joinTimeout)
        clearTimeout(fallbackTimer)
        this.manualJoinReject = undefined
        this.stopHeartbeat()
        this.peer = null
        myPeer.removeAllListeners?.()
        myPeer.destroy()
        useGameStore.getState().setConnected(false)
        useGameStore.getState().setConnectionStatus('disconnected')
        reject(error)
      }

      this.peer.on('open', (id) => {
        console.log(`[P2P] Joined peer network with ID: ${id} on tier: ${currentTier}`)
        if (isResolved) {
          if (this.peer === myPeer) {
            this.signalingReconnectAttempts = 0
            if (this.signalingReconnectTimer) {
              clearTimeout(this.signalingReconnectTimer)
              this.signalingReconnectTimer = null
            }
            if (!requireFreshHostProof || (this.connections.get(hostPeerId)?.open && !this.requiresHostVerification(hostPeerId))) {
              useGameStore.getState().setConnected(true)
              useGameStore.getState().setConnectionStatus('connected')
              this.recheckZoneCalls()
            } else this.scheduleSignalingReconnect(true)
          }
          return
        }
        if (this.peer !== myPeer) return
        // Registration and ICE negotiation have separate deadlines. Changing
        // signaling servers during ICE can split visitors from an active host.
        if (joinTimeout) clearTimeout(joinTimeout)
        diagLog('room', 'join-open', { roomCode: this.roomCode, clientPeerId: id, tier: currentTier })
        const currentLocal = useGameStore.getState().localPlayer
        useGameStore.getState().setLocalPlayer({
          id,
          gameId: currentLocal.gameId || currentLocal.id,
          isHost: false,
        })
        useGameStore.getState().setRoomSession(this.roomCode!, false)
        useChatStore.getState().resetRoomChannels()
        useGameStore.getState().setConnected(!requireFreshHostProof)
        useGameStore.getState().setConnectionStatus('connecting')
        this.setupPeerListeners()
        this.setupSignalingListeners(myPeer)
        this.startHeartbeat()

        const minimalMetadata = {
          id: currentLocal.id || id,
          name: currentLocal.name,
          gameId: currentLocal.gameId || currentLocal.id,
        }
        try {
          hostConnection = myPeer.connect(hostPeerId, {
            metadata: { ...(this.expectedHostFingerprint ? {} : { player: minimalMetadata }),
              assetAtlasChunks: 'binary-v1', individualLibrary: 2 },
            reliable: true,
          })
        } catch {
          failHostConnection('dial-error')
          return
        }
        const conn = hostConnection
        if (!conn) {
          failHostConnection('dial-unavailable')
          return
        }

        fallbackTimer = setTimeout(() => {
          failHostConnection(requireFreshHostProof && conn.open ? 'host-verification' : 'timeout')
        }, currentTier === 'direct' ? 10 * 60000 : HOST_TRANSPORT_TIMEOUT_MS)

        const finishJoin = () => {
          if (!isResolved && this.peer === myPeer && !this.isIntentionalDisconnect) {
            if (fallbackTimer) clearTimeout(fallbackTimer)
            if (joinTimeout) clearTimeout(joinTimeout)
            isResolved = true
            this.manualJoinReject = undefined
            this.currentSignalingTier = currentTier
            if (currentTier !== 'direct') setActiveSignalingTier(currentTier)
            this.isUsingLocalSignaling = (currentTier === 'local')
            useGameStore.getState().setSignalingTier(currentTier)
            this.signalingReconnectAttempts = 0
            if (this.signalingReconnectTimer) {
              clearTimeout(this.signalingReconnectTimer)
              this.signalingReconnectTimer = null
            }
            diagLog('room', 'join-host-open', { roomCode: this.roomCode, tier: currentTier })
            useGameStore.getState().setConnected(true)
            useGameStore.getState().setConnectionStatus('connected')
            resolve()
          }
        }
        if (requireFreshHostProof) {
          this.afterHostVerification.set(conn, finishJoin)
          if (currentTier === 'direct') {
            conn.on('open', () => {
              if (isResolved) return
              clearTimeout(fallbackTimer)
              fallbackTimer = setTimeout(() => failHostConnection('host-verification'), HOST_TRANSPORT_TIMEOUT_MS)
            })
          }
        } else conn.on('open', finishJoin)

        conn.on('error', (connErr) => {
          console.warn(`[P2P Data] Failed to connect to host:`, connErr)
          if (!isResolved) {
            failHostConnection('data-error')
          }
        })

        conn.on('close', () => {
          if (!isResolved) {
            console.warn(`[P2P Data] Host connection closed before joining`)
            const wasVerifyingHost = requireFreshHostProof && this.connections.get(hostPeerId) === conn
            failHostConnection(wasVerifyingHost ? 'host-verification' : 'data-closed')
          }
        })

        this.setupDataConnection(conn)
      })

      this.peer.on('error', (err: any) => {
        console.warn(`[P2P] Peer network warning/error on tier '${currentTier}':`, err)
        if (isResolved) {
          if (this.peer !== myPeer) return
          const errType = err?.type || ''
          if (errType === 'network' || errType === 'server-error' || errType === 'socket-error' || errType === 'socket-closed') {
            useGameStore.getState().setConnectionStatus('reconnecting')
            this.scheduleSignalingReconnect()
          }
          if (errType === 'peer-unavailable' || err?.message?.includes('Could not connect to peer')) {
            this.handlePeerUnavailable(err)
          }
          return
        }

        if (this.peer !== myPeer) return
        diagLog('room', 'join-error', {
          roomCode: this.roomCode,
          tier: currentTier,
          type: err?.type || null,
          message: String(err?.message || err || '').slice(0, 160),
        })

        if (err?.type === 'webrtc') {
          failHostConnection('webrtc-error')
        } else {
          tryNextTier()
        }
      })
    })
  }

  private setupSignalingListeners(myPeer: Peer) {
    myPeer.on('open', () => {
      if (this.peer !== myPeer || this.isIntentionalDisconnect || !this.roomCode) return
      clearTimeout(this.signalingReconnectTimer)
      this.signalingReconnectTimer = null
      this.signalingReconnectAttempts = 0
      if (this.isHost || [...this.connections.values()].some(connection => connection.open && !this.requiresHostVerification(connection.peer))) {
        useGameStore.getState().setConnected(true)
        useGameStore.getState().setConnectionStatus('connected')
      } else if (this.lanEndpoint) {
        this.scheduleSignalingReconnect(true)
      }
      for (const [peerId, state] of Object.entries(useGameStore.getState().callStates)) {
        if (state === 'failed' && !this.mediaCalls.has(peerId)) this.retryZoneCall(peerId)
      }
      this.liveVoiceRetryCounts.clear()
      if (useMediaStore.getState().isScreenSharing) this.startLiveVoiceCalls()
    })
    myPeer.on('disconnected', (previousId) => {
      console.warn(`[P2P Signaling] Disconnected from server (Peer ID: ${previousId || myPeer.id})`)
      diagLog('room', 'peer-disconnected', { roomCode: this.roomCode, peerId: previousId || myPeer.id })

      if (this.isIntentionalDisconnect || !this.roomCode || this.peer !== myPeer) return

      useGameStore.getState().setConnectionStatus(getDirectSignaling(myPeer)?.hasLinks() ? 'connected' : 'reconnecting')
      if (this.hostRecovery) {
        this.retryHostRecoveryClient(this.hostRecovery, 'signaling-disconnected')
        return
      }
      this.scheduleSignalingReconnect()
    })

    myPeer.on('close', () => {
      console.log(`[P2P Signaling] Peer connection closed (Peer ID: ${myPeer.id})`)
      diagLog('room', 'peer-closed', { roomCode: this.roomCode, peerId: myPeer.id })
      if (!this.isIntentionalDisconnect && this.roomCode && this.peer === myPeer) {
        if (this.hostRecovery) this.retryHostRecoveryClient(this.hostRecovery, 'signaling-closed')
        else useGameStore.getState().setConnectionStatus('disconnected')
      }
    })

    myPeer.on('error', (err: any) => {
      if (this.peer !== myPeer) return
      if (err?.type === 'peer-unavailable' || err?.message?.includes('Could not connect to peer')) {
        this.handlePeerUnavailable(err)
      }
    })
  }

  public reconnect() {
    if (this.currentSignalingTier === 'direct') return
    if (this.isIntentionalDisconnect || !this.roomCode || this.hostRecovery) return
    if (this.signalingReconnectTimer) clearTimeout(this.signalingReconnectTimer)
    this.signalingReconnectTimer = null
    this.signalingReconnectAttempts = 0
    useGameStore.getState().setConnectionStatus('reconnecting')
    this.scheduleSignalingReconnect(true)
  }

  public scheduleSignalingReconnect(immediate = false) {
    if (this.currentSignalingTier === 'direct') return
    if (this.signalingReconnectTimer || this.isIntentionalDisconnect || !this.roomCode || this.hostRecovery) return
    const owner = this.peer

    this.signalingReconnectAttempts++
// A prolonged outage must not permanently disable recovery. Keep one
    // bounded retry pending until the session recovers or the user leaves.
    useGameStore.getState().setConnectionStatus(getDirectSignaling(owner)?.hasLinks() ? 'connected' : 'reconnecting')
    const delay = immediate ? 0 : Math.min(8000, 1000 * Math.pow(1.5, Math.min(6, this.signalingReconnectAttempts - 1)))
    console.log(`[P2P Signaling] Scheduling reconnect attempt #${this.signalingReconnectAttempts} in ${delay}ms...`)

    this.signalingReconnectTimer = setTimeout(() => {
      this.signalingReconnectTimer = null
      if (this.peer !== owner || this.isIntentionalDisconnect || !this.roomCode) return

      // PeerJS retains the reconnect ID internally and clears public id on disconnect.
      const lostHostConnection = owner?.open && !this.isHost && ![...this.connections.values()].some(connection => connection.open)
      if (owner && !owner.destroyed && (owner.id || owner.disconnected) && !lostHostConnection) {
        console.log('[P2P Signaling] Calling this.peer.reconnect()...')
        this.signalingReconnectTimer = setTimeout(() => {
          const stalled = this.peer === owner && !this.isIntentionalDisconnect && this.roomCode && !owner?.open
          if (stalled && owner && !owner.destroyed && !owner.disconnected) {
            // reconnect() clears disconnected before OPEN arrives. Reset only
            // the signaling socket so a silent handshake can actually retry.
            // Keep this timer registered while disconnect emits to avoid a
            // second retry being scheduled by the disconnected listener.
            try { owner.disconnect() } catch {}
          }
          this.signalingReconnectTimer = null
          if (stalled && this.peer === owner) {
            this.scheduleSignalingReconnect()
          }
        }, 5000)
        try {
          if (owner.disconnected === false) owner.disconnect()
          owner.reconnect()
        } catch (err) {
          clearTimeout(this.signalingReconnectTimer)
          this.signalingReconnectTimer = null
          console.warn('[P2P Signaling] peer.reconnect() error:', err)
          this.scheduleSignalingReconnect()
        }
      } else {
        console.log('[P2P Signaling] Peer destroyed or missing ID, attempting full re-join...')
        const state = useGameStore.getState()
        const localPlayer = state.localPlayer
        const roomCode = this.roomCode
        const tierIdx = SIGNALING_TIERS.indexOf(this.currentSignalingTier)
        const safeTier = tierIdx >= 0 ? tierIdx : 0
        const roomOptions = { roomName: state.roomName, roomDescription: state.roomDescription,
          isPublic: state.isRoomPublic, maxPlayers: state.maxPlayers, color: state.roomColor }
        const hostFingerprint = this.getPinnedHostFingerprint() ?? undefined
        const rejoining = this.isHost
          ? this.roomHostId
            ? this.createRoom(roomCode, localPlayer, roomOptions, safeTier, 1, true, this.roomHostId)
            : this.createRoom(roomCode, localPlayer, roomOptions, safeTier, 0, true)
          : this.lanEndpoint
            ? this.joinRoom(encodeLanInvite(this.lanEndpoint), localPlayer, safeTier, undefined, false, hostFingerprint)
            : this.roomHostId || hostFingerprint
              ? this.joinRoom(roomCode, localPlayer, safeTier, undefined, false, hostFingerprint, this.roomHostId ?? undefined)
              : this.joinRoom(roomCode, localPlayer, safeTier)
        rejoining.catch(error => {
          if (this.roomCode !== roomCode || this.isIntentionalDisconnect || useGameStore.getState().isConnected) return
          diagLog('room', 'reconnect-failed', { roomCode, error: String(error?.message || error).slice(0, 160) })
          useGameStore.getState().setConnectionStatus('disconnected')
        })
      }
    }, delay)
  }

  private setupPeerListeners() {
    if (!this.peer) return

    setPeerVoiceRelayUpgradeHandler(this.peer, (peerId, reason) =>
      this.requestAutomaticTurnUpgrade(peerId, undefined, reason)
    )

    this.peer.on('connection', (conn) => {
      this.setupDataConnection(conn)
    })

    this.peer.on('call', (call) => {
      const owner = this.peer
      const remotePlayer = useGameStore.getState().remotePlayers[call.peer]
      if (this.isIdentityBlocked(call.peer) || this.requiresHostVerification(call.peer)) {
        call.close()
        return
      }
      if (remotePlayer?.isOutdated) {
        console.warn(`[P2P Media] Chamada de voz recusada: par ${call.peer} desatualizado.`)
        try { call.close() } catch {}
        return
      }
      if (!MediaCallHandler.isIncomingCallAuthorized(call.peer, this.mediaCalls)) {
        console.warn(`[P2P Media] Chamada não autorizada recusada de ${call.peer}.`)
        diagLog('p2p', 'call.incoming-rejected-unauthorized', {
          fromPeer: call.peer,
          kind: (call.metadata as { kind?: string } | undefined)?.kind ?? 'main',
        })
        try { call.close() } catch {}
        return
      }
      const incomingMeta = call.metadata as { kind?: string; e2eeMedia?: boolean } | undefined
      if (!call.peer.startsWith('dj-') && !remotePlayer?.isDjBot) {
        const isLegacyPeer =
          Boolean(remotePlayer) &&
          (remotePlayer.e2eeVersion ?? 0) < 1 &&
          !this.e2eeSessions?.getSession(call.peer) &&
          !this.canStartProtectedCall(call.peer, false)
        const incomingUnprotected =
          incomingMeta?.e2eeMedia === false ||
          (incomingMeta?.e2eeMedia === undefined && isLegacyPeer)
        if (incomingUnprotected) {
          this.unprotectedCallPeers ??= new Set()
          this.unprotectedCallPeers.add(call.peer)
          this.clearE2EECallFallbackTimer(call.peer)
          this.reportUnprotectedCallWarning(call.peer)
        } else if (!this.shouldUseProtectedMediaForCall(call.peer)) {
          if (this.shouldDeferCallForE2EE(call.peer)) {
            this.ensurePeerE2EESession(call.peer, !this.integrityFailedPeers?.has(call.peer))
            try { call.close() } catch {}
            return
          }
          try { call.close() } catch {}
          this.unprotectedCallPeers ??= new Set()
          this.unprotectedCallPeers.add(call.peer)
          this.reportUnprotectedCallWarning(call.peer)
          if (incomingMeta?.kind !== 'live-voice' && remotePlayer) {
            this.checkZoneCallEligibility(remotePlayer)
          }
          return
        }
      }
      if (incomingMeta?.kind === 'live-voice') {
        this.handleIncomingLiveVoiceCall(call)
        return
      }

      const switchMeta = call.metadata as TransportSwitchCallMetadata | undefined
      const targetTransport =
        switchMeta?.liraTransportSwitch === 'direct' || switchMeta?.liraTransportSwitch === 'turn'
          ? switchMeta.liraTransportSwitch
          : null

      const acceptIncoming = (
        onPromoted?: (meta: TransportSwitchCallMetadata) => void,
        onFailed?: (reason: string) => void
      ) => {
        MediaCallHandler.handleIncomingCall({
          call,
          myId: this.peer ? this.peer.id : '',
          mediaCalls: this.mediaCalls,
          endMediaCallWithPeer: (pid) => this.endMediaCallWithPeer(pid),
          onCallConnected: (pid) => this.onMediaCallConnected(pid),
          enforceAuthorization: true,
          onPeerConnectionReady: (pid, pc, activeCall) => {
            return this.attachCallSecurity(pid, activeCall, 'main', pc)
          },
          onIncomingStandbyPromoted: onPromoted,
          onIncomingStandbyFailed: onFailed,
          attemptRedialIfEligible: () => {
            const rp = useGameStore.getState().remotePlayers[call.peer]
            if (rp) {
              if (rp.isDjBot || call.peer.startsWith('dj-')) {
                this.retryZoneCall(call.peer)
              } else {
                this.checkZoneCallEligibility(rp)
              }
            }
          },
        })
      }

      if (targetTransport && owner && this.mediaCalls.has(call.peer)) {
        const peerId = call.peer
        const isManual = switchMeta?.switchSource === 'manual'
        const prevSnapshot = snapshotPeerTransport(owner, peerId)
        const qualityStore = useNetworkQualityStore.getState()
        const prevQuality = qualityStore.peerQualities[peerId]
        const prevPref = prevQuality?.transportPreference ?? 'auto'
        let incomingClosed = false
        const onIncomingClose = () => {
          incomingClosed = true
        }
        ;(call as any).once?.('close', onIncomingClose)

        void (async () => {
          const prep = await preparePeerTransport(owner, peerId, targetTransport, isManual).catch(() => ({
            ok: false,
            relayTier: undefined,
          }))
          ;(call as any).off?.('close', onIncomingClose)
          ;(call as any).removeListener?.('close', onIncomingClose)
          const callWasClosed =
            incomingClosed ||
            (call as any).closed === true ||
            ('provider' in (call as any) && (call as any).provider === null)
          if (this.peer !== owner || this.isIntentionalDisconnect || callWasClosed || !this.mediaCalls.has(peerId)) {
            restorePeerTransport(owner, peerId, prevSnapshot)
            return
          }
          if (targetTransport === 'turn' && !prep.ok) {
            clearPeerManualTransport(owner, peerId)
          }
          qualityStore.setPeerQuality(peerId, { isSwitchingTransport: true })
          acceptIncoming(
            (meta) => {
              const nextMode = meta.liraTransportSwitch === 'turn' ? 'turn' : 'direct'
              const activeTurnProvider =
                nextMode === 'turn'
                  ? (getConnectionTransportInfo(this.mediaCalls.get(peerId))?.relayTier ?? prep.relayTier)
                  : undefined
              if (meta.switchSource === 'manual') {
                DynamicBufferManager.getInstance().setPeerManualTransport(peerId, nextMode)
              }
              useNetworkQualityStore.getState().setPeerQuality(peerId, {
                route: nextMode,
                turnProvider: activeTurnProvider,
                ...(meta.switchSource === 'manual' ? { transportPreference: nextMode } : {}),
                isSwitchingTransport: false,
              })
              void DynamicBufferManager.getInstance().evaluateAndAdjustBuffer()
            },
            () => {
              restorePeerTransport(owner, peerId, prevSnapshot)
              useNetworkQualityStore.getState().setPeerQuality(peerId, {
                route: prevQuality?.route,
                turnProvider: prevQuality?.turnProvider,
                transportPreference: prevPref,
                isSwitchingTransport: false,
              })
            }
          )
        })()
        return
      }

      acceptIncoming()
    })
  }

  private setupDataConnection(conn: DataConnection) {
    const owner = this.peer
    const roomCode = this.roomCode
    let retired = false
    const isCurrentSession = () => !retired && this.peer === owner && this.roomCode === roomCode && !this.isIntentionalDisconnect
    const isActive = () => isCurrentSession() && this.connections.get(conn.peer) === conn
    let openHandled = false
    let removeDirectLink: (() => void) | undefined
    const bindDirectLink = (router: NonNullable<ReturnType<typeof getDirectSignaling>>) => {
      removeDirectLink?.()
      removeDirectLink = router.addLink(conn.peer, packet => {
        if (this.requiresHostVerification(conn.peer)) throw new Error('Identidade do anfitrião pendente.')
        conn.send(packet)
      })
    }
    const handleOpen = () => {
      if (openHandled) return
      if (!isCurrentSession()) { conn.close(); return }
      // Record the actual host transport before processing its first relayed message.
      // A data event can arrive before PeerJS emits the connection's open event.
      if (!this.isHost && conn.peer === this.getRoomHostId()) {
        useGameStore.getState().setConnectionHostId(conn.peer)
      }
      this.pendingHeartbeats.delete(conn.peer)
      console.log('[P2P Data] Connected to peer:', conn.peer)
      this.connections.set(conn.peer, conn)
      if (!this.requiresHostVerification(conn.peer)) useGameStore.getState().setConnectionStatus('connected')
      // Early inbound data can precede PeerJS's writable/open state. Register
      // ownership now, but let the open event send the initial state once.
      if (!conn.open) return
      openHandled = true
      if (getDirectSignaling(owner)) conn.send({ __liraSignalHello: 1 })
      this.peerLastSeen.set(conn.peer, Date.now())
      if (!this.requiresHostVerification(conn.peer)) this.sendPeerIntroduction(conn)
      void this.initiateE2EEHandshake(conn.peer, conn)

      if (this.isHost) {
        this.updateHostTransferAvailability()
        void this.broadcastFailoverRoster()
        const currentMap = useMapStore.getState().mapData
        this.sendToPeer(conn, {
          type: 'MAP_SYNC',
          senderId: this.peer!.id,
          payload: { mapData: currentMap },
          timestamp: Date.now(),
        })

        this.sendToPeer(conn, {
          type: 'CHANNELS_SYNC',
          senderId: this.peer!.id,
          payload: { channels: getRoomChannels(useChatStore.getState().channels) },
          timestamp: Date.now(),
        })
        this.sendRoomDetails(conn)

        const customAssets = useCustomAssetsStore.getState().customAssets
        const customCategories = useCustomAssetsStore.getState().customCategories
        if (customAssets.length) {
          const sender = this.peer!
          this.queueAssetTransfer(async () => {
            if (await this.confirmIndividualLibrary(conn)) {
              await this.offerIndividualLibrary(conn, customAssets, customCategories)
              return
            }
            if (this.peer !== sender || !conn.open || this.connections.get(conn.peer) !== conn) return
            const { atlas, digest } = await getTransferAtlas(customAssets, customCategories)
            if (this.peer !== sender) return
            if (conn.metadata?.assetAtlasChunks === 'binary-v1') {
              await sendAtlasChunks(atlas, digest, chunk => this.sendToPeer(conn, {
                type: 'CUSTOM_ASSETS_SYNC', senderId: sender.id,
                payload: { chunk }, timestamp: Date.now(),
              }), () => this.peer === sender && conn.open && this.connections.get(conn.peer) === conn,
              () => conn.dataChannel?.bufferedAmount || 0)
            } else {
              // Keep the legacy payload for clients that do not advertise chunk support.
              this.sendToPeer(conn, {
                type: 'CUSTOM_ASSETS_SYNC', senderId: sender.id,
                payload: { atlas, digest }, timestamp: Date.now(),
              })
            }
          })
        }

        const remotePlayers = useGameStore.getState().remotePlayers
        Object.values(remotePlayers).forEach((p) => {
          this.sendToPeer(conn, {
            type: 'PLAYER_JOIN',
            senderId: p.id,
            payload: {
              player: {
                ...p,
                isCameraOff: p.isCameraOff !== undefined ? p.isCameraOff : true,
                appVersion: p.appVersion,
                minCompatibleVersion: p.minCompatibleVersion,
              },
            },
            timestamp: Date.now(),
          })
        })

        for (const [zoneId, djState] of Object.entries(useSpotifyJamStore.getState().djStateByZone)) {
          if (djState.isDjActive) this.sendToPeer(conn, {
            type: 'SPOTIFY_DJ_STATUS', senderId: djState.djPeerId,
            payload: { zoneId, djState }, timestamp: Date.now(),
          })
        }
        const jamsByZone = useSpotifyJamStore.getState().jamsByZone
        Object.entries(jamsByZone).forEach(([zoneId, session]) => {
          if (session && session.isActive) {
            this.sendToPeer(conn, {
              type: 'SPOTIFY_JAM_SYNC',
              senderId: this.peer!.id,
              payload: { zoneId, session },
              timestamp: Date.now(),
            })
          }
        })
      }
    }

    conn.on('open', handleOpen)

    conn.on('data', (data: any) => {
      if (!isCurrentSession()) return
      if (!openHandled && (!this.connections.has(conn.peer) || this.connections.get(conn.peer) === conn)) {
        handleOpen()
      }
      if (!isActive()) return
      this.peerLastSeen.set(conn.peer, Date.now())
      const router = getDirectSignaling(owner)
      if (router && data?.__liraSignalHello === 1) {
        bindDirectLink(router)
        return
      }
      if (data?.__liraSignal === 1) {
        if (this.isUnauthenticatedHostTransport(conn.peer)) return
        if (router && !removeDirectLink && isValidDirectSignal(data.message)) {
          bindDirectLink(router)
        }
        router?.receive(data, conn.peer)
        return
      }
      if (router?.receive(data, conn.peer)) return
      this.handleNetworkMessage(data as NetworkMessage, conn.peer)
    })

    let dataCloseReason = 'data-channel-closed'
    conn.on('close', () => {
      removeDirectLink?.()
      const active = isActive()
      retired = true
      if (!active) return
      console.log('[P2P Data] Peer disconnected cleanly:', conn.peer)
      this.removePeer(conn.peer, dataCloseReason)
    })

    conn.on('error', (err) => {
      if (err.type === 'negotiation-failed' || err.type === 'connection-closed') {
        dataCloseReason = `data-${err.type}`
      }
      console.warn('[P2P Data] Peer connection error:', conn.peer, err)
    })

    const pc = (conn as any).peerConnection as RTCPeerConnection
    if (pc) {
      SuperPeerVoiceRelay.getInstance().attachPeerConnection(conn.peer, pc, this.isHost)
      let dataConnDisconnectTimer: any = null

      const clearDisconnectTimer = () => {
        if (dataConnDisconnectTimer) {
          clearTimeout(dataConnDisconnectTimer)
          dataConnDisconnectTimer = null
        }
      }
      conn.on('close', clearDisconnectTimer)

      pc.addEventListener('connectionstatechange', () => {
        if (!isActive()) return
        const state = pc.connectionState
        if (state === 'connected') {
          clearDisconnectTimer()
        } else if (state === 'closed' || state === 'failed') {
          clearDisconnectTimer()
          console.log(`[P2P WebRTC] Terminal connection state ${state} for ${conn.peer}`)
          this.removePeer(conn.peer, `data-pc=${state}`)
        } else if (state === 'disconnected') {
          console.log(`[P2P WebRTC] Transient disconnected state for ${conn.peer}, starting 8s grace period...`)
          if (!dataConnDisconnectTimer) {
            dataConnDisconnectTimer = setTimeout(() => {
              dataConnDisconnectTimer = null
              if (!isActive()) return
              if (['disconnected', 'failed', 'closed'].includes(pc.connectionState)) {
                console.log(`[P2P WebRTC] Disconnect grace period expired for ${conn.peer}. Removing peer.`)
                this.removePeer(conn.peer, `data-pc=${pc.connectionState}-after-grace`)
              }
            }, 8000)
          }
        }
      })

      pc.addEventListener('iceconnectionstatechange', () => {
        if (!isActive()) return
        const ice = pc.iceConnectionState
        if (ice === 'connected' || ice === 'completed') {
          clearDisconnectTimer()
        } else if (ice === 'failed' || ice === 'closed') {
          clearDisconnectTimer()
          console.log(`[P2P ICE] Terminal ICE state ${ice} for ${conn.peer}`)
          this.removePeer(conn.peer, `data-ice=${ice}`)
        } else if (ice === 'disconnected') {
          console.log(`[P2P ICE] Transient ICE disconnected for ${conn.peer}, starting 8s grace period...`)
          if (!dataConnDisconnectTimer) {
            dataConnDisconnectTimer = setTimeout(() => {
              dataConnDisconnectTimer = null
              if (!isActive()) return
              if (['disconnected', 'failed', 'closed'].includes(pc.iceConnectionState)) {
                console.log(`[P2P ICE] Disconnect grace period expired for ${conn.peer}. Removing peer.`)
                this.removePeer(conn.peer, `data-ice=${pc.iceConnectionState}-after-grace`)
              }
            }, 8000)
          }
        }
      })
    }
  }

  private removePeer(peerId: string, reason = 'peer-removed') {
    this.roomKnocks?.cancelRequester(peerId)
    this.cancelPendingRoomDms(peerId)
    this.e2eeSessions?.removePeer(peerId)
    this.pairwiseRatchets?.removeSession(peerId)
    this.senderKeys?.unmarkPeer(peerId)
    this.senderKeys?.clearRemotePeer(peerId)
    this.senderKeys?.rotateAllActiveScopes()
    this.e2eeInboundQueues?.delete(peerId)
    this.lastPeerZones?.delete(peerId)
    this.mediaE2EE?.clearPeer(peerId)
    this.clearCallDtlsForPeer(peerId)
    this.clearE2EECallFallbackTimer(peerId)
    this.integrityFailedPeers?.delete(peerId)
    this.unprotectedCallPeers?.delete(peerId)
    this.autoTurnUpgradeState?.delete(peerId)
    useSecurityStore.getState().clearPeer(peerId)
    SuperPeerVoiceRelay.getInstance().stopRelay(peerId)
    MediaCallHandler.clearVideoPreference(this.mediaCalls, peerId)
    this.alm.peerLeft(peerId)
    this.nativeLive?.peerLeft(peerId)
    const departingPlayer = useGameStore.getState().remotePlayers[peerId]
    this.peerLastSeen.delete(peerId)
    this.pendingHeartbeats.delete(peerId)
    const conn = this.connections.get(peerId)
    diagLog('room', 'peer-removed', {
      peerId, reason, connectionId: conn?.connectionId, mediaConnectionId: this.mediaCalls.get(peerId)?.connectionId,
    })
    if (conn) {
      this.connections.delete(peerId)
      try {
        conn.close()
      } catch (e) { }
    }

    const wasHost = peerId === this.getRoomHostId() || peerId === useGameStore.getState().connectionHostId

    useGameStore.getState().removeRemotePlayer(peerId)
    this.endMediaCallWithPeer(peerId, reason)
    this.removeDepartedDj(peerId, departingPlayer)
    useMapStore.getState().checkAndUnlockEmptyZones()

    if (this.isHost) {
      this.updateHostTransferAvailability()
      void this.broadcastFailoverRoster()
      if (useGameStore.getState().isRoomPublic) {
        const totalPlayers = Object.keys(useGameStore.getState().remotePlayers).length + 1
        PublicRoomsService.getInstance().updateHosting({ playerCount: totalPlayers })
        if (useGameStore.getState().isServerPublished) {
          PublishedRoomsService.getInstance().updateActiveSessionNow()
        }
      }
      this.broadcast(
        {
          type: 'PLAYER_LEAVE',
          senderId: this.peer ? this.peer.id : 'system',
          payload: { peerId },
          timestamp: Date.now(),
        },
        peerId
      )
    } else if (wasHost && this.roomCode && !this.isIntentionalDisconnect) {
      this.handleHostDisconnected(peerId, undefined, undefined, reason)
    }
  }

  private removeDepartedDj(peerId: string, departingPlayer?: Player) {
    const bots = Object.values(useGameStore.getState().remotePlayers)
      .filter(player => player.isDjBot && player.djOwnerId === peerId)
    const departedIds = new Set([peerId, ...bots.map(bot => bot.id)])
    // A normal DJ stop can announce the bot leaving before its final status.
    if (departingPlayer?.isDjBot && departingPlayer.djOwnerId) departedIds.add(departingPlayer.djOwnerId)

    for (const [zoneId, djState] of Object.entries(useSpotifyJamStore.getState().djStateByZone)) {
      if (!departedIds.has(djState.djPeerId)) continue
      useSpotifyJamStore.getState().syncDjStateFromPeer(zoneId, null)
      if (this.isHost) this.broadcast({
        type: 'SPOTIFY_DJ_STATUS',
        senderId: this.peer?.id || 'system',
        payload: { zoneId, djState: null },
        timestamp: Date.now(),
      })
    }
    // Use the ordinary removal path to close audio, cancel retries and relay
    // the bot departure. The owner has already been removed before recursing.
    for (const bot of bots) this.removePeer(bot.id)
  }

  private hostTransferConnections(): DataConnection[] {
    return [...this.connections.values()].filter(connection => connection.open && !connection.peer.startsWith('dj-'))
  }

  private canTransferHost(connections: DataConnection[]): boolean {
    return connections.length > 0 && connections.every(connection => !!this.roomControlChannels.get(connection)?.session)
  }

  private updateHostTransferAvailability() {
    const available = this.canTransferHost(this.hostTransferConnections())
    if (useGameStore.getState().hostTransferAvailable === available) return
    useGameStore.setState({ hostTransferAvailable: available })
    if (this.peer) this.broadcast({ type: 'HOST_TRANSFER', senderId: this.peer.id, timestamp: Date.now(),
      payload: { kind: 'availability', id: 'host-transfer-availability', available } })
  }

  private async broadcastFailoverRoster(): Promise<void> {
    const owner = this.peer
    const roomCode = this.roomCode
    if (!this.isHost || !owner || owner.destroyed || !roomCode || this.isIntentionalDisconnect) return
    const candidates: FailoverRosterCandidate[] = []
    for (const connection of this.hostTransferConnections()) {
      const fingerprint = this.roomControlChannels.get(connection)?.session?.remoteFingerprint
      if (fingerprint) candidates.push({ peerId: connection.peer, fingerprint })
    }
    candidates.sort((a, b) => a.peerId.localeCompare(b.peerId))
    const version = (this.failoverRosterBroadcastSeq ?? 0) + 1
    this.failoverRosterBroadcastSeq = version
    const identity = this.localIdentity ?? await this.ensureLocalIdentity().catch(() => null)
    if (!identity || !this.isHost || this.peer !== owner || this.roomCode !== roomCode ||
      this.isIntentionalDisconnect || version !== this.failoverRosterBroadcastSeq) return
    const roster = { version, hostFingerprint: identity.fingerprint, candidates }
    const signature = await signData(identity.privateKey, failoverRosterBytes(roomCode, roster)).catch(() => null)
    if (!signature || !this.isHost || this.peer !== owner || this.roomCode !== roomCode ||
      this.isIntentionalDisconnect || version !== this.failoverRosterBroadcastSeq) return
    this.broadcast({
      type: 'HOST_TRANSFER',
      senderId: owner.id,
      timestamp: Date.now(),
      payload: { kind: 'failover-roster', id: 'failover-roster', ...roster, signature },
    })
  }

  public async transferConnectionHost(targetPeerId: string): Promise<void> {
    const peer = this.peer
    if (!this.isHost || !useGameStore.getState().isHost) {
      throw new Error('Apenas o host da sala pode transferir o host.')
    }
    const identity = this.localIdentity ?? await this.ensureLocalIdentity().catch(() => null)
    if (this.peer !== peer || !identity) {
      throw new Error('A identidade do host ainda não foi confirmada.')
    }
    await this.startHostTransfer(targetPeerId)
  }

  private startHostTransfer(targetPeerId: string, id: string = crypto.randomUUID()): Promise<void> {
    if (!this.isHost) return Promise.reject(new Error('Apenas o host da sala pode transferir o host.'))
    if (this.currentSignalingTier === 'local') return Promise.reject(new Error('Para trocar de anfitrião pela rede local, gere um convite no novo computador.'))
    const state = useGameStore.getState()
    const target = targetPeerId === state.localPlayer.id ? state.localPlayer : state.remotePlayers[targetPeerId]
    const hostPeerId = this.getRoomHostId()!
    const connection = this.connections.get(targetPeerId)
    if (!this.roomCode || !this.peer || this.peer.destroyed || this.isIntentionalDisconnect || this.hostRecovery || this.hostTransfer) {
      return Promise.reject(new Error('Aguarde a conexão da sala antes de transferir o host.'))
    }
    if (!target || target.isDjBot || targetPeerId.startsWith('dj-') || targetPeerId === hostPeerId || !connection?.open) {
      return Promise.reject(new Error('O participante selecionado não está disponível para receber o host.'))
    }
    if (!this.canTransferHost(this.hostTransferConnections())) {
      return Promise.reject(new Error('Aguarde todos os participantes concluírem a conexão segura antes de transferir o host.'))
    }
    const identity = this.localIdentity
    const targetFingerprint = this.getRoomControlFingerprint(targetPeerId)
    const hostFingerprint = identity?.fingerprint
    if (!identity || !targetFingerprint || !hostFingerprint) {
      return Promise.reject(new Error('A identidade do host ou do participante ainda não foi confirmada.'))
    }
    return new Promise<void>((resolve, reject) => {
      const transfer: HostTransfer = {
        id, roomCode: this.roomCode!, hostPeerId, targetPeerId, targetGameId: target.gameId || target.id,
        targetFingerprint, expiresAt: Date.now() + HOST_TRANSFER_PLAN_TTL_MS,
        room: { roomName: (state.roomName || '').slice(0, 256), roomDescription: (state.roomDescription || '').slice(0, 2000),
          isPublic: state.isRoomPublic, maxPlayers: state.maxPlayers, color: state.roomColor.slice(0, 32) },
        readyConnections: new Map(),
        coordinator: true, released: false, timer: null, resolve, reject,
      }
      this.hostTransfer = transfer
      this.armHostTransferTimeout(transfer, HOST_TRANSFER_PREPARE_TIMEOUT_MS)
      diagLog('room', 'host-transfer-request', { roomCode: transfer.roomCode, targetPeerId, id })
      const plan: SignedTransferPlan = {
        kind: 'proposal', id, targetPeerId, targetGameId: transfer.targetGameId, hostFingerprint,
        targetFingerprint, expiresAt: transfer.expiresAt, room: transfer.room,
      }
      void signData(identity.privateKey, hostTransferBytes(transfer.roomCode, plan)).then(signature => {
        if (this.hostTransfer === transfer) this.broadcastHostTransferPlan(transfer, plan, signature)
      }).catch(() => {
        if (this.hostTransfer === transfer) this.finishHostTransfer(new Error('Não foi possível assinar a transferência.'))
      })
    })
  }

  private broadcastHostTransferPlan(transfer: HostTransfer, plan: SignedTransferPlan, signature: string) {
    transfer.plan = { ...plan, kind: 'prepare', signature }
    this.broadcast({ type: 'HOST_TRANSFER', senderId: transfer.hostPeerId, timestamp: Date.now(), payload: transfer.plan })
  }

  private armHostTransferTimeout(transfer: HostTransfer, delay: number) {
    if (transfer.timer !== null) clearTimeout(transfer.timer)
    transfer.timer = setTimeout(() => {
      if (this.hostTransfer === transfer) this.finishHostTransfer(new Error(transfer.released
        ? 'Não foi possível confirmar a transferência para o participante escolhido. A sala continuará tentando se reconectar.'
        : 'O participante não confirmou a transferência. O host atual foi mantido.'))
    }, delay)
  }

  private finishHostTransfer(error?: Error) {
    const transfer = this.hostTransfer
    this.hostTransfer = null
    if (!transfer) return
    if (transfer.timer !== null) clearTimeout(transfer.timer)
    if (this.preparedHostTransfer?.id === transfer.id) this.preparedHostTransfer = null
    diagLog('room', error ? 'host-transfer-failed' : 'host-transfer-confirmed', {
      roomCode: transfer.roomCode, targetPeerId: transfer.targetPeerId, message: error?.message,
    })
    if (error && transfer.coordinator && !transfer.released && this.isHost) {
      this.broadcast({ type: 'HOST_TRANSFER', senderId: this.peer!.id, timestamp: Date.now(),
        payload: { kind: 'cancel', id: transfer.id, message: error.message } })
    }
    if (error) transfer.reject(error)
    else transfer.resolve()
  }

  private confirmHostTransfer(hostIdentity: unknown) {
    const transfer = this.hostTransfer
    if (!transfer?.released || transfer.roomCode !== this.roomCode) return
    this.finishHostTransfer(hostIdentity === transfer.targetGameId ? undefined
      : new Error('A sala foi recuperada por outro participante; a transferência solicitada não foi confirmada.'))
  }

  private cancelHostTransfer() {
    this.finishHostTransfer(new Error('Transferência cancelada ao sair ou trocar de sala.'))
    this.preparedHostTransfer = null
  }

  private async handleHostTransfer(msg: NetworkMessage<'HOST_TRANSFER'>, peerId: string) {
    const payload = msg.payload
    const peer = this.peer
    const roomCode = this.roomCode
    if (!peer || !roomCode || payload.id.length > 128 || msg.senderId !== peerId) return
    const connection = this.connections.get(peerId)
    if (!connection?.open) return
    const session = this.roomControlChannels.get(connection)?.session
    const hostPeerId = this.getRoomHostId()!
    const isCurrent = () => this.peer === peer && this.roomCode === roomCode &&
      this.connections.get(peerId) === connection && connection.open &&
      this.roomControlChannels.get(connection)?.session === session
    if (payload.kind === 'ready') {
      const transfer = this.hostTransfer
      if (!this.isHost || !transfer?.coordinator || transfer.released || transfer.id !== payload.id || !session ||
        transfer.plan?.kind !== 'prepare' || transfer.expiresAt <= Date.now() ||
        (peerId === transfer.targetPeerId && session.remoteFingerprint !== transfer.targetFingerprint)) return
      transfer.readyConnections.set(connection, session)
      const participants = this.hostTransferConnections()
      const target = this.connections.get(transfer.targetPeerId)
      if (!target?.open || this.roomControlChannels.get(target)?.session?.remoteFingerprint !== transfer.targetFingerprint ||
        !this.canTransferHost(participants) || !participants.every(participant =>
          transfer.readyConnections.get(participant) === this.roomControlChannels.get(participant)?.session)) return
      transfer.released = true
      this.armHostTransferTimeout(transfer, HOST_TRANSFER_CONFIRM_TIMEOUT_MS)
      diagLog('room', 'host-transfer-release', { roomCode: this.roomCode, targetPeerId: peerId, id: transfer.id })
      PublicRoomsService.getInstance().stopHosting()
      this.isHost = false
      this.expectedHostFingerprint = transfer.targetFingerprint ?? null
      this.allowedFailoverHostFingerprints = null
      this.failoverCandidates.clear()
      this.failoverRosterVersion = 0
      this.failoverRosterHostFingerprint = null
      this.requireFreshHostProof = !!this.expectedHostFingerprint && RANDOM_HOST_PEER_ID.test(hostPeerId)
      useGameStore.setState({ isHost: false })
      useGameStore.getState().setLocalPlayer({
        isHost: false,
        role: 'member',
        permissions: { canEditMap: false, canManageRoles: false, canMuteOthers: false, canKick: false },
      })
      const clientPeerId = `lira-${this.roomCode}-peer-${crypto.randomUUID()}`
      this.handleHostDisconnected(hostPeerId, clientPeerId, transfer.targetPeerId, 'host-transfer')
      const recovery = this.hostRecovery
      if (recovery) {
        this.retireRecoveryPeer()
        this.restoreRecoveryClient(recovery)
      }
      return
    }
    if (this.isHost || peerId !== hostPeerId || !session) return
    if (payload.kind === 'availability') {
      useGameStore.setState({ hostTransferAvailable: payload.available })
      return
    }
    if (payload.kind === 'failover-roster') {
      if (payload.hostFingerprint !== session.remoteFingerprint) return
      if (this.failoverRosterHostFingerprint === payload.hostFingerprint && payload.version <= (this.failoverRosterVersion ?? 0)) return
      try {
        const key = await importIdentityPublicKey(session.remoteIdentityPub)
        if (!await verifySignature(key, payload.signature, failoverRosterBytes(roomCode, payload)) || !isCurrent()) return
      } catch {
        return
      }
      this.failoverRosterHostFingerprint = payload.hostFingerprint
      this.failoverRosterVersion = payload.version
      this.failoverCandidates ??= new Map()
      this.failoverCandidates.clear()
      for (const candidate of payload.candidates) {
        if (candidate.peerId && candidate.peerId !== hostPeerId && !candidate.peerId.startsWith('dj-')) {
          this.failoverCandidates.set(candidate.peerId, candidate.fingerprint)
        }
      }
      return
    }
    if (payload.kind === 'prepare') {
      const now = Date.now()
      if (payload.hostFingerprint !== session.remoteFingerprint ||
        payload.expiresAt <= now || payload.expiresAt > now + HOST_TRANSFER_PLAN_TTL_MS * 2) return
      const { localPlayer, remotePlayers } = useGameStore.getState()
      const targetsLocal = payload.targetPeerId === peer.id
      const target = targetsLocal ? localPlayer : remotePlayers[payload.targetPeerId]
      const targetFingerprint = targetsLocal ? this.localIdentity?.fingerprint
        : this.e2eeSessions?.getSession(payload.targetPeerId)?.remoteFingerprint
      if (!target || target.isDjBot || payload.targetPeerId.startsWith('dj-') || payload.targetPeerId === hostPeerId ||
        payload.targetGameId !== (target.gameId || target.id) ||
        ((targetsLocal || targetFingerprint) && payload.targetFingerprint !== targetFingerprint)) return
      const key = await importIdentityPublicKey(session.remoteIdentityPub)
      if (!await verifySignature(key, payload.signature, hostTransferBytes(roomCode, payload)) ||
        !isCurrent() || payload.expiresAt <= Date.now()) return
      for (const [id, expiresAt] of this.acceptedHostTransfers) {
        if (expiresAt <= Date.now()) this.acceptedHostTransfers.delete(id)
      }
      if (this.acceptedHostTransfers.has(payload.id)) return
      this.acceptedHostTransfers.set(payload.id, payload.expiresAt)
      this.preparedHostTransfer = { id: payload.id, roomCode, hostPeerId,
        targetPeerId: payload.targetPeerId, targetGameId: payload.targetGameId,
        targetFingerprint: payload.targetFingerprint, expiresAt: payload.expiresAt }
      const room = payload.room
      useGameStore.setState({ roomName: room.roomName, roomDescription: room.roomDescription,
        isRoomPublic: room.isPublic, maxPlayers: room.maxPlayers, roomColor: room.color })
      const pending = this.hostTransfer
      if (pending && pending.id === payload.id) this.armHostTransferTimeout(pending, HOST_TRANSFER_CONFIRM_TIMEOUT_MS)
      this.sendToPeer(connection, {
        type: 'HOST_TRANSFER', senderId: peer.id, timestamp: Date.now(), payload: { kind: 'ready', id: payload.id },
      })
    } else if (payload.kind === 'cancel' || payload.kind === 'rejected') {
      if (this.preparedHostTransfer?.id === payload.id) this.preparedHostTransfer = null
      if (this.hostTransfer?.id === payload.id) this.finishHostTransfer(new Error(typeof payload.message === 'string' ? payload.message : 'Transferência recusada pelo host atual.'))
    }
  }

  private handleHostDisconnected(hostPeerId: string, clientPeerId?: string, preferredCandidate?: string, reason = 'host-link-lost') {
    if (!this.roomCode || !this.peer || this.peer.destroyed || this.isHost || this.isIntentionalDisconnect || this.hostRecovery) return
    const prepared = this.preparedHostTransfer
    const plan = prepared?.roomCode === this.roomCode && prepared.hostPeerId === hostPeerId && prepared.expiresAt > Date.now()
      ? prepared : null
    if (this.lanEndpoint) {
      useGameStore.getState().setConnectionHostId(null)
      useGameStore.getState().setConnected(false)
      this.scheduleSignalingReconnect(true)
      return
    }
    const myId = clientPeerId || this.peer.id || useGameStore.getState().localPlayer.id
    const effectivePreferred = preferredCandidate ?? plan?.targetPeerId
    const rawCandidates = [...new Set([
      myId,
      ...(effectivePreferred ? [effectivePreferred] : []),
      ...Object.values(useGameStore.getState().remotePlayers)
        .filter(player => !player.isDjBot).map(player => player.id),
    ])].filter(id => id && id !== hostPeerId && !id.startsWith('dj-')).sort()

    let candidates = rawCandidates
    const coordinator = !!preferredCandidate && this.hostTransfer?.coordinator
    const hostFingerprint = coordinator ? this.localIdentity?.fingerprint : this.getPinnedHostFingerprint()
    const authenticateSuccessor = this.requireFreshHostProof || this.hasExpectedHostIdentity() || !!hostFingerprint
    const knownFingerprints = new Set(this.failoverCandidates?.values())
    if (hostFingerprint) knownFingerprints.add(hostFingerprint)
    if (coordinator) {
      for (const connection of this.hostTransferConnections()) {
        const fingerprint = this.roomControlChannels.get(connection)?.session?.remoteFingerprint
        if (fingerprint) knownFingerprints.add(fingerprint)
      }
    }
    let allowFailover = !authenticateSuccessor
    let allowedFailoverFingerprints: Set<string> | null = null
    if (plan || effectivePreferred) {
      allowFailover = false
      if (effectivePreferred && candidates.includes(effectivePreferred)) {
        candidates.splice(candidates.indexOf(effectivePreferred), 1)
        candidates.unshift(effectivePreferred)
      }
    } else if (authenticateSuccessor) {
      const authenticatedCandidates = rawCandidates.filter(id =>
        id === myId ? !!this.localIdentity && this.failoverCandidates?.get(id) === this.localIdentity.fingerprint
          : Boolean(this.failoverCandidates?.has(id))
      )
      if (!authenticatedCandidates.length) {
        useGameStore.getState().setConnectionHostId(null)
        useGameStore.getState().setConnected(false)
        this.scheduleSignalingReconnect(true)
        return
      }
      candidates = authenticatedCandidates
      allowFailover = true
      allowedFailoverFingerprints = knownFingerprints
    }

    if (plan) {
      preferredCandidate ??= plan.targetPeerId
      if (plan.targetFingerprint) this.expectedHostFingerprint = plan.targetFingerprint
    }
    this.allowedFailoverHostFingerprints = allowedFailoverFingerprints
    this.preparedHostTransfer = null
    useGameStore.setState({ hostTransferAvailable: false })
    if (this.hostTransfer?.roomCode === this.roomCode) {
      this.hostTransfer.released = true
      this.armHostTransferTimeout(this.hostTransfer, HOST_TRANSFER_CONFIRM_TIMEOUT_MS)
    }
    useGameStore.getState().setConnectionHostId(null)
    useGameStore.getState().setConnected(false)
    useGameStore.getState().setConnectionStatus('reconnecting')
    this.stopHeartbeat()
    if (this.signalingReconnectTimer) clearTimeout(this.signalingReconnectTimer)
    this.signalingReconnectTimer = null

    this.roomKnocks = new RoomKnocks()
    useGameStore.setState({ pendingKnocks: [], myKnockStatus: {} })
    const recovery: HostRecovery = {
      roomCode: this.roomCode, hostPeerId, clientPeerId: myId,
      attempts: 0, reconnectDeadline: Date.now() + HOST_RECONNECT_ROUND_MS, timer: null, connection: null,
      candidateRank: Math.max(0, candidates.indexOf(myId)), round: 0,
      preferredCandidate: preferredCandidate || null,
      preferenceExpiresAt: preferredCandidate ? Date.now() + HOST_TRANSFER_CONFIRM_TIMEOUT_MS : 0,
      allowFailover,
      fallbackHostFingerprints: effectivePreferred && authenticateSuccessor ? knownFingerprints : null,
      registrationFailures: 0, phase: 'waiting', startedAt: Date.now(),
    }
    this.hostRecovery = recovery
    diagLog('room', 'host-recovery-start', {
      roomCode: recovery.roomCode, hostPeerId, clientPeerId: myId,
      candidate: candidates[0], candidateRank: recovery.candidateRank, candidates: candidates.length, reason,
    })
    if (candidates[0] === myId) {
      this.promoteToHost(recovery)
    } else {
      this.scheduleHostReconnect(recovery)
    }
  }

  private isCurrentHostRecovery(recovery: HostRecovery) {
    return this.hostRecovery === recovery && this.roomCode === recovery.roomCode && !this.isIntentionalDisconnect
  }

  private cancelHostRecovery() {
    const recovery = this.hostRecovery
    this.hostRecovery = null
    if (!recovery) return
    this.clearHostRecoveryAttempt(recovery)
  }

  private clearHostRecoveryAttempt(recovery: HostRecovery) {
    if (recovery.timer !== null) clearTimeout(recovery.timer)
    recovery.timer = null
    const connection = recovery.connection
    recovery.connection = null
    try { connection?.close() } catch { }
  }

  private retryHostRecoveryClient(recovery: HostRecovery, reason: string) {
    if (!this.isCurrentHostRecovery(recovery)) return
    const phase = recovery.phase
    this.clearHostRecoveryAttempt(recovery)
    this.retireRecoveryPeer()
    useGameStore.getState().setConnectionStatus('reconnecting')
    diagLog('room', 'host-recovery-registration-failed', { roomCode: recovery.roomCode, phase, reason, round: recovery.round })
    if (phase === 'claiming') {
      if (recovery.preferredCandidate === recovery.clientPeerId && Date.now() < recovery.preferenceExpiresAt) {
        // The signaling server can retain a retired ID briefly. Do not send
        // the chosen successor back to its equally reserved former client ID.
        const delay = Math.min(2000, HOST_TRANSFER_CLAIM_RETRY_MS * 2 ** Math.min(recovery.registrationFailures++, 2),
          recovery.preferenceExpiresAt - Date.now())
        diagLog('room', 'host-transfer-claim-retry', { roomCode: recovery.roomCode, delay, reason })
        recovery.timer = setTimeout(() => {
          recovery.timer = null
          if (!this.isCurrentHostRecovery(recovery)) return
          if (Date.now() < recovery.preferenceExpiresAt) this.promoteToHost(recovery)
          else this.restoreRecoveryClient(recovery)
        }, delay)
        return
      }
      this.restoreRecoveryClient(recovery)
    } else {
      const delay = Math.min(15_000, HOST_RECONNECT_DELAY_MS * 2 ** Math.min(recovery.registrationFailures++, 3))
      recovery.phase = 'restoring-client'
      recovery.timer = setTimeout(() => {
        recovery.timer = null
        if (this.isCurrentHostRecovery(recovery)) this.restoreRecoveryClient(recovery)
      }, delay)
    }
  }

  private setupRecoveredPeerListeners(peer: Peer) {
    this.setupPeerListeners()
    this.setupSignalingListeners(peer)
    const isCurrent = () => this.peer === peer && !this.isIntentionalDisconnect && !this.hostRecovery
    peer.on('open', () => {
      if (!isCurrent()) return
      const hostPeerId = this.getRoomHostId()
      if (!this.isHost && hostPeerId && !this.connections.get(hostPeerId)?.open) {
        // Signaling registration alone does not restore a follower's room.
        // Resume the existing failover/rejoin policy if its host link was lost.
        this.handleHostDisconnected(hostPeerId, peer.id || useGameStore.getState().localPlayer.id, undefined, 'host-link-absent-after-signaling-reconnect')
        return
      }
      if (this.signalingReconnectTimer) clearTimeout(this.signalingReconnectTimer)
      this.signalingReconnectTimer = null
      this.signalingReconnectAttempts = 0
      useGameStore.getState().setConnected(true)
      useGameStore.getState().setConnectionStatus('connected')
      this.recheckZoneCalls()
    })
    peer.on('error', error => {
      if (!isCurrent()) return
      if (['network', 'server-error', 'socket-error', 'socket-closed'].includes(error.type)) {
        useGameStore.getState().setConnectionStatus('reconnecting')
        this.scheduleSignalingReconnect()
      }
      if (error?.type === 'peer-unavailable' || error?.message?.includes('Could not connect to peer')) {
        this.handlePeerUnavailable(error)
      }
    })
  }

  private retireRecoveryPeer() {
    const peer = this.peer
    this.peer = null
    this.connections.clear()
    this.peerLastSeen.clear()
    this.stopHeartbeat()
    // Retire the session before closing: close events may fire synchronously.
    this.stopLiveVoiceCalls()
    this.incomingLiveVoiceCalls?.forEach(call => { try { call.close() } catch { } })
    this.incomingLiveVoiceCalls?.clear()
    this.mediaCalls.forEach(call => { try { call.close() } catch { } })
    MediaCallHandler.clearVideoPreference(this.mediaCalls)
    this.mediaCalls.clear()
    useMediaStore.getState().clearAllPeerStreams()
    try {
      peer?.removeAllListeners?.()
      peer?.destroy()
    } catch { }
  }

  private promoteToHost(recovery: HostRecovery) {
    if (!this.isCurrentHostRecovery(recovery)) return
    const canRestoreHost = Date.now() >= recovery.preferenceExpiresAt && !!this.localIdentity &&
      recovery.fallbackHostFingerprints?.has(this.localIdentity.fingerprint)
    if ((this.requireFreshHostProof || recovery.fallbackHostFingerprints) && !recovery.allowFailover &&
      recovery.preferredCandidate !== recovery.clientPeerId && !canRestoreHost) {
      recovery.reconnectDeadline = Date.now() + HOST_RECONNECT_ROUND_MS
      this.scheduleHostReconnect(recovery)
      return
    }
    this.clearHostRecoveryAttempt(recovery)
    this.retireRecoveryPeer()
    recovery.phase = 'claiming'
    diagLog('room', 'host-recovery-claim', {
      roomCode: recovery.roomCode, clientPeerId: recovery.clientPeerId,
      hostPeerId: recovery.hostPeerId, round: recovery.round,
    })
    let claimant: Peer
    try { claimant = createPeerInstance(recovery.hostPeerId, { tier: this.currentSignalingTier }) }
    catch { this.retryHostRecoveryClient(recovery, 'host-peer-creation-failed'); return }
    this.peer = claimant
    const isCurrent = () => this.isCurrentHostRecovery(recovery) && this.peer === claimant
    recovery.timer = setTimeout(() => {
      if (!isCurrent()) return
      this.retryHostRecoveryClient(recovery, 'host-registration-timeout')
    }, HOST_REGISTRATION_TIMEOUT_MS)

    claimant.on('open', (id) => {
      if (!isCurrent()) return
      diagLog('room', 'host-recovery-promoted', { roomCode: recovery.roomCode, hostPeerId: id, round: recovery.round })
      this.cancelHostRecovery()
      this.isHost = true
      this.expectedHostFingerprint = null
      this.authenticatedHostFingerprint = null
      this.requireFreshHostProof = false
      this.allowedFailoverHostFingerprints = null
      this.failoverCandidates.clear()
      this.failoverRosterVersion = 0
      this.failoverRosterHostFingerprint = null
      this.failoverRosterBroadcastSeq = 0
      useGameStore.getState().setSignalingTier(this.currentSignalingTier)
      useGameStore.setState({ isHost: true })
      const currentLocal = useGameStore.getState().localPlayer
      useGameStore.getState().setLocalPlayer({
        id,
        gameId: currentLocal.gameId || currentLocal.id,
        isHost: true,
        role: 'host',
      })
      useGameStore.getState().setConnectionHostId(id)
      useGameStore.getState().updatePlayerRole(id, 'host', {
        canEditMap: true, canManageRoles: true, canMuteOthers: true, canKick: true,
      })
      useGameStore.getState().setConnected(true)
      useGameStore.getState().setConnectionStatus('connected')
      this.setupRecoveredPeerListeners(claimant)
      this.startHeartbeat()
      this.confirmHostTransfer(currentLocal.gameId || currentLocal.id)

      if (useGameStore.getState().isRoomPublic) {
        PublicRoomsService.getInstance().startHosting({
          id: 'room-' + recovery.roomCode,
          code: recovery.roomCode,
          name: useGameStore.getState().roomName,
          description: useGameStore.getState().roomDescription,
          hostId: id,
          hostName: currentLocal.name,
          hostAvatar: currentLocal.avatar,
          hostColor: currentLocal.avatar?.shirtColor || '#4c6ef5',
          playerCount: Object.keys(useGameStore.getState().remotePlayers).length + 1,
          maxPlayers: useGameStore.getState().maxPlayers,
          color: useGameStore.getState().roomColor,
          picture: useGameStore.getState().roomPicture,
        }, useGameStore.getState().localPlayer.status === 'invisible')
      }
      if (useGameStore.getState().isServerPublished) {
        const published = PublishedRoomsService.getInstance()
        const playerCount = Object.keys(useGameStore.getState().remotePlayers).length + 1
        void published.enterPublishedRoom(recovery.roomCode, {
          hostId: id,
          hostName: currentLocal.name,
          hostColor: currentLocal.avatar?.shirtColor || useGameStore.getState().roomColor,
          playerCount,
          includeMap: false,
          takeover: true,
        }).catch(() => {})
        published.startActiveSessionHeartbeat(
          recovery.roomCode,
          id,
          () => {
            const s = useGameStore.getState()
            return {
              hostName: s.localPlayer.name,
              hostColor: s.localPlayer.avatar?.shirtColor || s.roomColor,
              playerCount: Object.keys(s.remotePlayers).length + 1,
            }
          },
        )
      }
    })

    claimant.on('error', (error) => {
      if (!isCurrent()) return
      this.retryHostRecoveryClient(recovery, error.type)
    })
    claimant.on('disconnected', () => { if (isCurrent()) this.retryHostRecoveryClient(recovery, 'host-signaling-disconnected') })
    claimant.on('close', () => { if (isCurrent()) this.retryHostRecoveryClient(recovery, 'host-signaling-closed') })
  }

  private restoreRecoveryClient(recovery: HostRecovery) {
    if (!this.isCurrentHostRecovery(recovery)) return
    this.clearHostRecoveryAttempt(recovery)
    recovery.phase = 'restoring-client'
    let client: Peer
    try { client = createPeerInstance(recovery.clientPeerId, { tier: this.currentSignalingTier }) }
    catch { this.retryHostRecoveryClient(recovery, 'client-peer-creation-failed'); return }
    this.peer = client
    let registered = false
    const isCurrent = () => this.isCurrentHostRecovery(recovery) && this.peer === client
    recovery.timer = setTimeout(() => {
      if (!isCurrent()) return
      this.retryHostRecoveryClient(recovery, 'client-registration-timeout')
    }, HOST_REGISTRATION_TIMEOUT_MS)
    client.on('open', (id) => {
      if (!isCurrent() || registered) return
      registered = true
      if (recovery.timer !== null) clearTimeout(recovery.timer)
      recovery.timer = null
      recovery.registrationFailures = 0
      recovery.attempts = 0
      recovery.reconnectDeadline = Date.now() + HOST_RECONNECT_ROUND_MS
      const currentLocal = useGameStore.getState().localPlayer
      useGameStore.getState().setLocalPlayer({ id, gameId: currentLocal.gameId || currentLocal.id, isHost: false })
      this.setupRecoveredPeerListeners(client)
      this.scheduleHostReconnect(recovery)
    })
    client.on('error', (error) => {
      if (!isCurrent() || error.type === 'peer-unavailable') return
      if (error.type === 'unavailable-id') {
        // A fresh transport ID avoids waiting on the server's old reservation;
        // gameId continues to identify the same participant in the room.
        recovery.clientPeerId = `lira-${recovery.roomCode}-peer-${crypto.randomUUID()}`
      }
      this.retryHostRecoveryClient(recovery, error.type)
    })
    // Registration can fail before the shared signaling listeners are installed.
    client.on('disconnected', () => { if (isCurrent() && !registered) this.retryHostRecoveryClient(recovery, 'client-signaling-disconnected') })
    client.on('close', () => { if (isCurrent() && !registered) this.retryHostRecoveryClient(recovery, 'client-signaling-closed') })
  }

  private scheduleHostReconnect(recovery: HostRecovery, delayMs = HOST_RECONNECT_DELAY_MS) {
    if (!this.isCurrentHostRecovery(recovery)) return
    recovery.phase = 'waiting'
    recovery.timer = setTimeout(() => {
      recovery.timer = null
      if (!this.isCurrentHostRecovery(recovery)) return
      const preferenceRemaining = recovery.preferredCandidate ? recovery.preferenceExpiresAt - Date.now() : 0
      const waitingForPreferred = preferenceRemaining > 0
      // The signed target keeps priority until the handoff deadline expires.
      if (!waitingForPreferred && recovery.fallbackHostFingerprints?.size) {
        this.allowedFailoverHostFingerprints = recovery.fallbackHostFingerprints
      }
      if (Date.now() >= recovery.reconnectDeadline && !waitingForPreferred) {
        recovery.round++
        // Every survivor eventually gets a chance, even if the first candidate
        // was stale or frozen. The signaling server arbitrates the shared ID.
        const delay = Math.min(recovery.candidateRank, 20) * 250
        diagLog('room', 'host-recovery-next-round', { roomCode: recovery.roomCode, round: recovery.round, delay })
        recovery.timer = setTimeout(() => {
          recovery.timer = null
          if (this.isCurrentHostRecovery(recovery)) this.promoteToHost(recovery)
        }, delay)
        return
      }
      if (waitingForPreferred && preferenceRemaining < HOST_RECONNECT_ATTEMPT_MS) {
        this.scheduleHostReconnect(recovery, preferenceRemaining)
        return
      }
      recovery.attempts++
      this.reconnectToHost(recovery)
    }, delayMs)
  }

  private reconnectToHost(recovery: HostRecovery) {
    if (!this.peer || this.peer.destroyed) {
      this.scheduleHostReconnect(recovery)
      return
    }
    const localPlayer = useGameStore.getState().localPlayer
    const minimalMetadata = {
      id: localPlayer.id,
      name: localPlayer.name,
      gameId: localPlayer.gameId || localPlayer.id,
    }
    let connection: DataConnection | undefined
    try {
      connection = this.peer.connect(recovery.hostPeerId, {
        metadata: { ...(this.hasExpectedHostIdentity() ? {} : { player: minimalMetadata }),
          assetAtlasChunks: 'binary-v1', individualLibrary: 2 },
        reliable: true,
      })
    } catch (error) {
      console.warn('[P2P Failover] Could not create host connection:', error)
    }
    const conn = connection
    if (!conn) {
      diagLog('room', 'host-recovery-attempt-failed', {
        hostPeerId: recovery.hostPeerId, round: recovery.round, attempt: recovery.attempts, reason: 'no-connection',
      })
      this.scheduleHostReconnect(recovery)
      return
    }
    if (!this.isCurrentHostRecovery(recovery)) { conn.close(); return }
    recovery.connection = conn
    const startedAt = Date.now()
    const pc = conn.peerConnection
    const attempt = { hostPeerId: recovery.hostPeerId, connectionId: conn.connectionId, round: recovery.round, attempt: recovery.attempts }
    const transport = () => ({
      attemptMs: Date.now() - startedAt, iceState: pc?.iceConnectionState,
      connectionState: pc?.connectionState, signalingState: pc?.signalingState,
    })
    const fail = (reason: string, errorType?: string) => {
      if (!this.isCurrentHostRecovery(recovery) || recovery.connection !== conn) return
      diagLog('room', 'host-recovery-attempt-failed', { ...attempt, ...transport(), reason, errorType })
      this.clearHostRecoveryAttempt(recovery)
      this.scheduleHostReconnect(recovery, reason === 'timeout' ? 0 : HOST_RECONNECT_DELAY_MS)
    }
    diagLog('room', 'host-recovery-dial', { ...attempt, timeoutMs: HOST_RECONNECT_ATTEMPT_MS })
    recovery.timer = setTimeout(() => fail('timeout'), HOST_RECONNECT_ATTEMPT_MS)
    conn.on('error', error => fail('error', error.type))
    conn.on('close', () => fail('closed'))
    // Retire stale opens before setupDataConnection can publish a player.
    const finishRecovery = () => {
      if (!this.isCurrentHostRecovery(recovery) || recovery.connection !== conn) {
        conn.close()
        return
      }
      recovery.connection = null
      diagLog('room', 'host-recovery-connected', {
        roomCode: recovery.roomCode, ...attempt, ...transport(), recoveryMs: Date.now() - recovery.startedAt,
      })
      this.cancelHostRecovery()
      useGameStore.getState().setConnectionHostId(recovery.hostPeerId)
      useGameStore.getState().setConnected(true)
      useGameStore.getState().setConnectionStatus('connected')
      this.startHeartbeat()
    }
    if (this.requireFreshHostProof || this.hasExpectedHostIdentity()) {
      this.afterHostVerification.set(conn, finishRecovery)
    } else conn.on('open', finishRecovery)
    this.setupDataConnection(conn)
  }

  private handleNetworkMessage(raw: unknown, peerId: string) {
    let type = 'none'
    try {
      const descriptor = raw && typeof raw === 'object' ? Object.getOwnPropertyDescriptor(raw, 'type') : undefined
      if (typeof descriptor?.value === 'string') type = descriptor.value.slice(0, 40)
      const msg = parseNetworkMessage(raw)
      if (!msg) {
        recordMalformedKnockAttempt(raw, peerId)
        throw new Error('Invalid network message')
      }
      if (isRoomControl(msg.type) && !msg.roomControlProof) {
        if (isKnockMessage(msg)) {
          recordRejectedKnockAttempt({
            peerId,
            messageType: msg.type,
            reason: 'missing_signature',
            detail: 'Mensagem de knock sem assinatura E2EE (roomControlProof) rejeitada.',
            zoneId: msg.payload.zoneId,
            requesterId: msg.payload.requesterId,
            requestId: msg.type === 'ROOM_KNOCK_REQUEST' ? msg.payload.id : msg.payload.requestId,
          })
        }
        return
      }
      this.peerLastSeen.set(peerId, Date.now())
      const host = useGameStore.getState().connectionHostId ?? this.getRoomHostId()
      if (this.isUnauthenticatedHostTransport(peerId)) {
        // The host can send room state during the handshake. Replay each packet
        // only after this transport has proved the host's identity.
        if (msg.type !== 'E2EE_HANDSHAKE') {
          const connection = this.connections.get(peerId)
          if (connection) {
            const pending = this.pendingHostMessages.get(connection) ?? []
            if (pending.length < 128) pending.push(msg)
            this.pendingHostMessages.set(connection, pending)
          }
          return
        }
        if (msg.senderId !== host || msg.payload.from !== host) return
      }
      if (msg.type === 'VOICE_RELAY_CONTROL') {
        SuperPeerVoiceRelay.getInstance().handleControlMessage(msg.payload, peerId)
        return
      }
      if (msg.type === 'E2EE_HANDSHAKE') {
        const host = useGameStore.getState().connectionHostId
        if (this.isHost) {
          if (msg.senderId !== peerId || msg.payload.from !== peerId) return
        } else if (peerId !== host && msg.senderId !== peerId) {
          return
        }
        if (msg.payload.to === this.peer?.id) {
          void this.enqueueE2EEInbound(msg.payload.from, () =>
            this.handleIncomingE2EEHandshake(msg.payload, peerId)
          )
        } else if (this.isHost) {
          const targetConn = this.connections.get(msg.payload.to)
          if (targetConn?.open) {
            this.sendToPeer(targetConn, msg)
          }
        }
        return
      }
      if (msg.type === 'E2EE_KEY_DISTRIBUTION') {
        const host = useGameStore.getState().connectionHostId
        if (this.isHost) {
          if (msg.senderId !== peerId || msg.payload.envelope.senderId !== peerId) return
        } else if (peerId !== host && msg.senderId !== peerId) {
          return
        } else if (msg.payload.envelope.senderId !== msg.senderId) {
          return
        }
        if (msg.payload.to === this.peer?.id) {
          void this.enqueueE2EEInbound(msg.senderId, () =>
            this.handleIncomingKeyDistribution(msg.senderId, msg.payload)
          )
        } else if (this.isHost) {
          const targetConn = this.connections.get(msg.payload.to)
          if (targetConn?.open) {
            this.sendToPeer(targetConn, msg)
          }
        }
        return
      }
      if (msg.type === 'E2EE_DIRECT_ENVELOPE') {
        const host = useGameStore.getState().connectionHostId
        if (this.isHost) {
          if (msg.senderId !== peerId || msg.payload.senderId !== peerId) return
        } else if (peerId !== host && msg.senderId !== peerId) {
          return
        } else if (msg.payload.senderId !== msg.senderId) {
          return
        }
        if (msg.payload.recipientId === this.peer?.id) {
          void this.enqueueE2EEInbound(msg.senderId, () =>
            this.handleIncomingDirectEnvelope(msg.senderId, msg.payload)
          )
        } else if (this.isHost) {
          const targetConn = this.resolveTargetConnection(msg.payload.recipientId)
          if (targetConn?.open && targetConn.peer !== peerId) {
            this.sendToPeer(targetConn, msg)
          }
        }
        return
      }
      if (msg.type === 'E2EE_GROUP_ENVELOPE') {
        const host = useGameStore.getState().connectionHostId
        if (this.isHost) {
          if (msg.senderId !== peerId || msg.payload.senderId !== peerId) return
        } else if (peerId !== host && msg.senderId !== peerId) {
          return
        } else if (msg.payload.senderId !== msg.senderId) {
          return
        }
        if (this.isHost) {
          this.relayGroupEnvelope(msg, peerId)
        }
        if (msg.senderId !== this.peer?.id) {
          void this.enqueueE2EEInbound(msg.senderId, () =>
            this.handleIncomingGroupEnvelope(msg.senderId, msg.payload)
          )
        }
        return
      }
      if (msg.type === 'E2EE_CALL_SIGNAL') {
        const host = useGameStore.getState().connectionHostId
        if (this.isHost) {
          if (msg.senderId !== peerId) return
        } else if (peerId !== host && msg.senderId !== peerId) {
          return
        }
        if (msg.payload.to === this.peer?.id) {
          void this.enqueueE2EEInbound(msg.senderId, () =>
            this.handleIncomingCallSignal(msg.senderId, msg.payload)
          )
        } else if (this.isHost) {
          const targetConn = this.connections.get(msg.payload.to)
          if (targetConn?.open) {
            this.sendToPeer(targetConn, msg)
          }
        }
        return
      }
      if (msg.type === 'LIVE_ALM') {
        // Room clients may relay only through the authenticated room host.
        const host = useGameStore.getState().connectionHostId
        if (this.isHost ? msg.senderId !== peerId : peerId !== host && msg.senderId !== peerId) return
        if (this.isHost) this.broadcast(msg, peerId)
        if (msg.payload?.to === this.peer?.id)
          void this.alm.receive(msg.senderId, msg.payload).catch(error => diagLog('screenshare', 'alm-control-error', { error: String(error) }))
        return
      }
      if (msg.type === 'LIVE_GSTREAMER') {
        const host = useGameStore.getState().connectionHostId
        if (this.isHost ? msg.senderId !== peerId : peerId !== host && msg.senderId !== peerId) return
        if (msg.payload.to === this.peer?.id) {
          void this.gstreamer.receive(msg.senderId, msg.payload.signal)
            .catch(error => diagLog('screenshare', 'gstreamer-control-error', { error: String(error) }))
        } else if (this.isHost) {
          const { remotePlayers } = useGameStore.getState()
          const from = remotePlayers[msg.senderId]
          const to = remotePlayers[msg.payload.to]
          if (from && to && arePlayersCallEligible(from, to, true).eligible)
            this.forwardGStreamer(msg)
        }
        return
      }
      if (isRoomControl(msg.type)) {
        const conn = this.connections.get(peerId)
        const localPeer = this.peer
        const roomCode = this.roomCode
        const isHost = this.isHost
        const logKnockFailure = (reason: KnockRejectReason, detail: string) => {
          if (!isKnockMessage(msg)) return
          recordRejectedKnockAttempt({
            peerId,
            messageType: msg.type,
            reason,
            detail,
            zoneId: msg.payload.zoneId,
            requesterId: msg.payload.requesterId,
            requestId: msg.type === 'ROOM_KNOCK_REQUEST' ? msg.payload.id : msg.payload.requestId,
          })
        }
        if (!conn?.open || !localPeer || !roomCode || (isHost ? msg.senderId !== peerId : peerId !== host)) {
          logKnockFailure(
            isHost && msg.senderId !== peerId ? 'sender_mismatch' : 'untrusted_transport',
            'Mensagem de knock rejeitada por transporte ou senderId não autenticado.'
          )
          return
        }
        void this.enqueueE2EEInbound(peerId, async () => {
          const channel = this.roomControlChannels.get(conn)
          const session = channel?.session
          const isCurrent = () => this.peer === localPeer && this.roomCode === roomCode && this.isHost === isHost &&
            conn.open && this.connections.get(peerId) === conn && this.roomControlChannels.get(conn) === channel &&
            (isHost || this.isAuthenticatedRoomHost(peerId))
          if (!channel || !session || !isCurrent()) {
            logKnockFailure('missing_e2ee_session', 'Canal E2EE de controle da sala ausente ou desatualizado.')
            return
          }
          if (!await channel.verify(roomCode, peerId, localPeer.id, msg) || !isCurrent()) {
            logKnockFailure('invalid_signature', 'Assinatura E2EE ou sequência da mensagem de knock inválida.')
            return
          }
          if (msg.type === 'HOST_TRANSFER') await this.handleHostTransfer(msg, peerId)
          else this.applyRoomControl(msg, peerId, {
            knocks: this.roomKnocks, fingerprint: session.remoteFingerprint,
          })
        }).catch(() => {})
        return
      }
      if (msg.type === 'HEARTBEAT' || msg.type === 'HEARTBEAT_ACK') {
        const connection = this.connections.get(peerId)
        if (!connection?.open || !this.peer) return
        if (msg.type === 'HEARTBEAT') {
          this.sendToPeer(connection, {
            type: 'HEARTBEAT_ACK', senderId: this.peer.id,
            payload: { clientTimestamp: msg.timestamp }, timestamp: Date.now(),
          })
          // A live channel does not guarantee that the first PLAYER_JOIN reached
          // the remote roster. Repair only on the authenticated direct transport.
          if (msg.payload.requestIntroduction === true && msg.senderId === peerId &&
            this.canRepairPeerIntroduction(connection)) {
            const now = Date.now()
            const last = this.lastIntroductionRepair.get(connection)
            if (last === undefined || now - last >= 2000) {
              if (this.sendLocalPlayerIntroduction(connection)) {
                this.lastIntroductionRepair.set(connection, now)
                diagLog('p2p', 'peer-introduction-repaired', { peerId })
              }
            }
          }
        } else {
          const pending = this.pendingHeartbeats.get(peerId)
          if (pending?.connection === connection && msg.senderId === peerId &&
            pending.timestamp === msg.payload?.clientTimestamp) {
            this.pendingHeartbeats.delete(peerId)
            useGameStore.getState().updatePlayerPing(peerId, Math.max(1, Math.round(Date.now() - pending.timestamp)))
          }
        }
        return
      }
      if (msg.type === 'INDIVIDUAL_LIBRARY') {
        const connection = this.connections.get(peerId)
        if (connection?.open && this.peer) {
          if ((msg.payload.kind === 'hello' && msg.payload.catalogVersion === 3) || (msg.payload.kind === 'offer' && msg.payload.catalog.version === 3)) this.individualLibraryVersions.set(connection, 3)
          else if (!this.individualLibraryVersions.has(connection)) this.individualLibraryVersions.set(connection, 2)
          this.individualLibraryPeers.add(connection)
          for (const ready of this.individualLibraryReady.get(connection) || []) ready()
          if (msg.payload?.kind === 'hello') return
          const owner = this.peer
          void this.individualLibrarySession(connection).receive(msg.payload,
            payload => this.sendIndividualLibraryMessage(connection, payload),
            async document => {
              if (this.peer === owner && this.connections.get(peerId) === connection && connection.open) {
                await useCustomAssetsStore.getState().syncRemoteCustomAssets(document.assets, document.categories)
                if (document.deletedAssetIds?.length) {
                  for (const id of document.deletedAssetIds) {
                    await useCustomAssetsStore.getState().syncRemoteAssetDelete(id)
                    if (this.isHost) this.sendCustomAssetDelete(id)
                  }
                }
                if (this.isHost) {
                  this.queueAssetTransfer(async () => {
                    const legacyConnections = [...this.connections.entries()].filter(([pid, c]) => pid !== peerId && c.open && !this.individualLibraryPeers.has(c))
                    for (const [pid, c] of this.connections.entries()) {
                      if (pid !== peerId && c.open && this.individualLibraryPeers.has(c)) {
                        await this.offerIndividualLibrary(c, document.assets, document.categories)
                      }
                    }
                    if (!legacyConnections.length) return
                    const atlas = await buildAtlas(document.assets, document.categories)
                    const digest = await atlasDigest(atlas)
                    if (this.peer !== owner) return
                    for (const [, c] of legacyConnections) {
                      this.sendToPeer(c, {
                        type: 'CUSTOM_ASSETS_SYNC',
                        senderId: owner.id,
                        payload: { atlas, digest },
                        timestamp: Date.now(),
                      })
                    }
                  })
                }
              }
            }).catch(error => console.error('[Assets] Invalid individual image transfer:', error))
        }
        return
      }
      processNetworkMessage(
        msg,
        peerId,
        this.isHost,
        (m, exclude) => this.broadcast(m, exclude),
        (pid) => this.removePeer(pid),
        (remotePlayer) => this.checkZoneCallEligibility(remotePlayer),
        this.peer ? this.peer.id : null,
        (listenerId) => {
          if (this.isDjBotRunning()) this.redialDjToPeer(listenerId)
        },
        (targetPeerId, m) => this.sendToTargetPeer(targetPeerId, m)
      )
      if (!this.isHost && peerId === host && msg.type === 'PLAYER_JOIN') {
        const joinedId = msg.senderId || msg.payload?.player?.id
        const hostPeerId = this.getRoomHostId()
        if (
          joinedId &&
          joinedId !== this.peer?.id &&
          joinedId !== hostPeerId &&
          !joinedId.startsWith('dj-') &&
          (msg.payload?.player?.e2eeVersion ?? 0) >= 1
        ) {
          void this.initiatePeerToPeerHandshake(joinedId)
        }
      }
      const transfer = this.hostTransfer
      const source = this.connections.get(peerId)
      if (transfer?.released && transfer.roomCode === this.roomCode && msg.type === 'PLAYER_JOIN' &&
        peerId === transfer.hostPeerId && msg.senderId === peerId &&
        source && this.roomControlChannels.get(source)?.session?.remoteFingerprint === transfer.targetFingerprint) {
        const hostIdentity = msg.payload?.player?.gameId || msg.payload?.player?.id
        this.confirmHostTransfer(hostIdentity)
      }

      if (msg.type === 'PEER_UNREACHABLE_REPORT') {
        this.handlePeerUnreachableReport(msg)
      }

      if (msg.type === 'LIVE_VIEW') this.handleLiveView(msg)
      if (msg.type === 'PLAYER_UPDATE' && msg.payload?.player?.isScreenSharing !== undefined) {
        if (msg.payload.player.isScreenSharing === false && !useGameStore.getState().remotePlayers[msg.senderId]?.isScreenSharing)
          this.nativeLive?.watch(msg.senderId, false)
        if (useMediaStore.getState().isScreenSharing) {
          try {
            const { targetBitrate } = MediaManager.resolveOptimalScreenQuality()
            this.updateScreenShareBitrate(targetBitrate)
          } catch { }
        }
      }
    } catch (error) {
      reportError(error, {
        scope: 'P2P Message',
        message: `handler failed for ${type}`,
        data: { type, from: peerId, host: this.isHost },
      })
    }
  }

  private handleLiveView(msg: NetworkMessage<'LIVE_VIEW'>) {
    const myId = this.peer?.id
    const payload = msg.payload
    if (!myId || !payload || typeof payload !== 'object' || payload.to !== myId) return
    const viewerId = msg.senderId
    if (typeof viewerId !== 'string' || !viewerId || viewerId === myId) return
    const height = typeof payload.h === 'number' && Number.isFinite(payload.h) && payload.h >= 0 ? payload.h : null
    MediaCallHandler.applyViewerRequest(this.mediaCalls, viewerId, payload.watch === true, height)
  }

  public sendLiveView(sharerId: string, watch: boolean, h: number | null) {
    if (!this.peer) return
    this.alm.watch(sharerId, watch, h)
    if (watch && this.sameLiveZone(sharerId) && typeof RTCPeerConnection === 'function') this.gstreamer.watch(sharerId, true)
    else this.nativeLive?.watch(sharerId, false)
    this.broadcast({
      type: 'LIVE_VIEW',
      senderId: this.peer.id,
      payload: { to: sharerId, watch, h },
      timestamp: Date.now(),
    })
  }

  private onMediaCallConnected(peerId: string) {
    liveViewReporter.callConnected(peerId)
    const activeCall = this.mediaCalls?.get(peerId)
    const activeCid = activeCall?.connectionId
    if (activeCid) {
      const key = `${peerId}::${activeCid}`
      const mediaEncrypted = this.protectedCallIds?.has(key) ?? false
      const callDtlsVerified = this.verifiedDtlsCallIds?.has(key) ?? false
      if (mediaEncrypted || callDtlsVerified) {
        useSecurityStore.getState().updatePeerMediaSecurity(peerId, {
          ...(mediaEncrypted ? { mediaEncrypted: true } : {}),
          ...(callDtlsVerified ? { callDtlsVerified: true } : {}),
        })
      }
    }
    if (useMediaStore.getState().isScreenSharing) this.startLiveVoiceCall(peerId)
    void DynamicBufferManager.getInstance().evaluateAndAdjustBuffer()
  }

  private recoverLiveVideo(sharerId: string): void {
    const { localPlayer, remotePlayers } = useGameStore.getState()
    const sharer = remotePlayers[sharerId]
    if (!this.peer?.open || !this.mediaCalls.has(sharerId) || !sharer?.isScreenSharing ||
      !this.sameLiveZone(sharerId) ||
      !useLiveWatchStore.getState().watching[sharerId]) return
    const live = useMediaStore.getState().peerScreenStreams[sharerId]
    if (live && (isAlmStream(live) || this.getGStreamerConnection(live))) return
    if (!MediaCallHandler.preferVp8ForPeer(this.mediaCalls, sharerId)) return
    diagLog('screenshare', 'decoder-retry', { fromPeer: sharerId, codec: 'VP8' })
    this.retryZoneCall(sharerId)
  }

  private handleIncomingLiveVoiceCall(call: MediaConnection): void {
    const incomingMeta = call.metadata as { e2eeMedia?: boolean } | undefined
    const isUnprotected = incomingMeta?.e2eeMedia === false
    if (!isUnprotected && !this.shouldUseProtectedMediaForCall(call.peer)) {
      if (this.shouldDeferCallForE2EE(call.peer)) {
        call.close()
        return
      }
    }
    const previous = this.incomingLiveVoiceCalls.get(call.peer)
    if (previous && previous !== call) previous.close()
    this.incomingLiveVoiceCalls.set(call.peer, call)
    const silent = silentAudioTrack()
    call.answer(silent ? new MediaStream([silent]) : new MediaStream())
    if (!this.attachCallSecurity(call.peer, call, 'live-voice')) {
      this.incomingLiveVoiceCalls.delete(call.peer)
      call.close()
      return
    }
    call.on('stream', (stream) => {
      if (this.incomingLiveVoiceCalls.get(call.peer) === call) {
        useMediaStore.getState().setPeerVoiceStream(call.peer, stream)
      }
    })
    const cleanup = () => {
      if (this.incomingLiveVoiceCalls.get(call.peer) !== call) return
      this.incomingLiveVoiceCalls.delete(call.peer)
      useMediaStore.getState().removePeerVoiceStream(call.peer)
    }
    call.on('close', cleanup)
    call.on('error', cleanup)
  }

  private startLiveVoiceCall(peerId: string): void {
    if (peerId.startsWith('dj-') || useGameStore.getState().remotePlayers[peerId]?.isDjBot) return
    const mainCall = this.mediaCalls.get(peerId)
    const owner = this.peer
    if (!owner || owner.destroyed || this.isIntentionalDisconnect || !useMediaStore.getState().isScreenSharing ||
        this.liveVoiceCalls.has(peerId) || !mainCall || this.liveVoiceRetryTimers.has(peerId) ||
        (this.liveVoiceRetryCounts.get(peerId) || 0) > 3 || this.shouldDeferCallForE2EE(peerId)) return
    const liveAudio = useMediaStore.getState().localScreenStream?.getAudioTracks().find((track) => (track as any).__screenShareLiveAudio)
    MediaCallHandler.replaceAudioTrack(new Map([[peerId, mainCall]]), liveAudio || silentAudioTrack())
    const microphone = useMediaStore.getState().localStream?.getAudioTracks()[0]
    if (!microphone) return
    const eligible = () => this.peer === owner && !owner.destroyed && !this.isIntentionalDisconnect &&
      useMediaStore.getState().isScreenSharing && this.mediaCalls.get(peerId) === mainCall
    const retry = () => {
      if (!eligible() || this.liveVoiceRetryTimers.has(peerId)) return
      const attempts = (this.liveVoiceRetryCounts.get(peerId) || 0) + 1
      this.liveVoiceRetryCounts.set(peerId, attempts)
      if (attempts > 3) return
      this.liveVoiceRetryTimers.set(peerId, setTimeout(() => {
        this.liveVoiceRetryTimers.delete(peerId)
        if (eligible()) this.startLiveVoiceCall(peerId)
      }, Math.min(3000, 1000 * 1.5 ** (attempts - 1))))
    }
    let call: MediaConnection | undefined
    const useSframe = this.shouldUseProtectedMediaForCall(peerId)
    try { call = owner.call(peerId, new MediaStream([microphone]), { metadata: { kind: 'live-voice', e2eeMedia: useSframe } }) }
    catch (error) { diagLog('p2p', 'live-voice.dial-error', { peerId, error: String(error) }); retry(); return }
    if (!call) { retry(); return }
    const voiceCall = call
    this.liveVoiceCalls.set(peerId, call)
    if (!this.attachCallSecurity(peerId, voiceCall, 'live-voice')) {
      this.liveVoiceCalls.delete(peerId)
      voiceCall.close()
      retry()
      return
    }
    const clearReadyTimer = () => {
      clearTimeout(this.liveVoiceReadyTimers.get(peerId))
      this.liveVoiceReadyTimers.delete(peerId)
    }
    const ready = () => {
      if (this.liveVoiceCalls.get(peerId) !== voiceCall) return
      clearReadyTimer()
      this.liveVoiceRetryCounts.delete(peerId)
    }
    const cleanup = () => {
      if (this.liveVoiceCalls.get(peerId) !== voiceCall) return
      this.liveVoiceCalls.delete(peerId)
      clearReadyTimer()
      try { voiceCall.close() } catch {}
      retry()
    }
    call.on('close', cleanup)
    call.on('error', cleanup)
    call.on('stream', ready)
    call.peerConnection?.addEventListener?.('connectionstatechange', () => {
      if (call!.peerConnection?.connectionState === 'connected') ready()
      else if (['failed', 'closed'].includes(call!.peerConnection?.connectionState || '')) cleanup()
    })
    this.liveVoiceReadyTimers.set(peerId, setTimeout(cleanup, 12000))
  }

  public startLiveVoiceCalls(): void {
    this.mediaCalls.forEach((_call, peerId) => this.startLiveVoiceCall(peerId))
  }

  public stopLiveVoiceCalls(): void {
    const calls = [...(this.liveVoiceCalls?.values() || [])]
    this.liveVoiceCalls?.clear()
    this.liveVoiceRetryTimers?.forEach(clearTimeout)
    this.liveVoiceRetryTimers?.clear()
    this.liveVoiceReadyTimers?.forEach(clearTimeout)
    this.liveVoiceReadyTimers?.clear()
    this.liveVoiceRetryCounts?.clear()
    calls.forEach(call => { try { call.close() } catch {} })
  }

  private endLiveVoiceCallsWithPeer(peerId: string): void {
    const outgoing = this.liveVoiceCalls?.get(peerId)
    this.liveVoiceCalls?.delete(peerId)
    clearTimeout(this.liveVoiceRetryTimers?.get(peerId))
    this.liveVoiceRetryTimers?.delete(peerId)
    clearTimeout(this.liveVoiceReadyTimers?.get(peerId))
    this.liveVoiceReadyTimers?.delete(peerId)
    this.liveVoiceRetryCounts?.delete(peerId)
    outgoing?.close()
    const incoming = this.incomingLiveVoiceCalls?.get(peerId)
    this.incomingLiveVoiceCalls?.delete(peerId)
    incoming?.close()
    useMediaStore.getState().removePeerVoiceStream(peerId)
  }

  private startHeartbeat() {
    this.stopHeartbeat()

    if (this.isHost) {
      const now = Date.now()
      for (const [peerId, player] of Object.entries(useGameStore.getState().remotePlayers)) {
        if (!player.isDjBot && !peerId.startsWith('dj-') && peerId !== this.getRoomHostId() && !this.peerLastSeen.has(peerId)) {
          this.peerLastSeen.set(peerId, now)
        }
      }
    }

    this.heartbeatInterval = setInterval(() => {
      if (!this.peer || this.connections.size === 0) return
      const senderId = this.peer.id
      const timestamp = Date.now()
      const remotePlayers = useGameStore.getState().remotePlayers
      this.connections.forEach((connection, peerId) => {
        if (!connection.open) return
        const requestIntroduction = !remotePlayers[peerId] && this.canRepairPeerIntroduction(connection)
        const pingMsg: NetworkMessage<'HEARTBEAT'> = {
          type: 'HEARTBEAT', senderId, timestamp,
          payload: requestIntroduction ? { requestIntroduction: true } : {},
        }
        this.pendingHeartbeats.set(peerId, { connection, timestamp })
        this.sendToPeer(connection, pingMsg)
      })
    }, 3000)

    this.staleCheckInterval = setInterval(() => {
      const now = Date.now()

      if (this.isHost) {
        const remotePlayers = useGameStore.getState().remotePlayers
        for (const [peerId, player] of Object.entries(remotePlayers)) {
          if (player.isDjBot || peerId.startsWith('dj-') || peerId === this.getRoomHostId()) continue
          if (!this.peerLastSeen.has(peerId)) {
            this.peerLastSeen.set(peerId, now)
          }
        }
      }

      this.peerLastSeen.forEach((lastSeen, peerId) => {
        const hasActiveMedia = this.mediaCalls.has(peerId)
        const timeoutMs = hasActiveMedia ? 25000 : 18000
        if (now - lastSeen > timeoutMs) {
          console.log(`[P2P] Peer ${peerId} timed out (${now - lastSeen}ms silent). Pruning.`)
          this.removePeer(peerId, 'heartbeat-timeout')
        }
      })
    }, 4000)
  }

  private stopHeartbeat() {
    this.pendingHeartbeats.clear()
    if (this.heartbeatInterval) {
      clearInterval(this.heartbeatInterval)
      this.heartbeatInterval = null
    }
    if (this.staleCheckInterval) {
      clearInterval(this.staleCheckInterval)
      this.staleCheckInterval = null
    }
  }

  public broadcast(msg: NetworkMessage, excludePeerId?: string) {
    this.connections.forEach((conn, pid) => {
      if (pid !== excludePeerId && conn.open) {
        this.sendToPeer(conn, msg)
      }
    })
  }

  private sendPeerIntroduction(conn: DataConnection) {
    if (!this.peer) return
    const id = this.peer.id
    this.sendToPeer(conn, { type: 'INDIVIDUAL_LIBRARY', senderId: id,
      payload: { kind: 'hello', id: 'individual-images-v2', catalogVersion: 3 }, timestamp: Date.now() })
    this.sendLocalPlayerIntroduction(conn)
  }

  private canRepairPeerIntroduction(conn: DataConnection): boolean {
    return conn.open && this.connections.get(conn.peer) === conn &&
      !this.isIdentityBlocked(conn.peer) &&
      (this.isHost
        ? this.roomControlChannels.get(conn)?.session?.dtlsBound === true
        : this.isAuthenticatedRoomHost(conn.peer))
  }

  private sendLocalPlayerIntroduction(conn: DataConnection): boolean {
    if (!this.peer) return false
    const id = this.peer.id
    const localPlayer = useGameStore.getState().localPlayer
    return this.sendToPeer(conn, {
      type: 'PLAYER_JOIN', senderId: id, timestamp: Date.now(),
      payload: { player: {
        ...localPlayer, id, gameId: localPlayer.gameId || localPlayer.id,
        isCameraOff: localPlayer.isCameraOff ?? true, liveOptIn: true,
        appVersion: CURRENT_LIRA_VERSION, minCompatibleVersion: MIN_COMPATIBLE_VERSION,
        ...(this.localIdentity ? { identityKey: this.localIdentity.publicKeyB64 } : {}),
        e2eeVersion: ROOM_E2EE_VERSION,
      } },
    })
  }

  private sendToPeer(conn: DataConnection, msg: NetworkMessage) {
    if (msg.type !== 'E2EE_HANDSHAKE' && this.requiresHostVerification(conn.peer)) return false
    if (isRoomControl(msg.type)) return this.sendRoomControl(conn, msg)
    return this.sendWireMessage(conn, msg)
  }

  private sendWireMessage(conn: DataConnection, msg: NetworkMessage) {
    if (conn.open) {
      try {
        conn.send(omitUndefinedFields(msg))
        return true
      } catch (err) {
        console.warn(`[P2P Data] Failed to send ${msg.type} to ${conn.peer}:`, err)
      }
    }
    return false
  }

  private sendRoomControl(conn: DataConnection, msg: NetworkMessage): boolean {
    const localPeer = this.peer
    const roomCode = this.roomCode
    const isHost = this.isHost
    if (!localPeer || !roomCode || !conn.open || (!isHost && conn.peer !== useGameStore.getState().connectionHostId)) return false
    let channel = this.roomControlChannels.get(conn)
    if (!channel) {
      channel = new RoomControlChannel(conn.connectionId)
      this.roomControlChannels.set(conn, channel)
    }
    const packet = parseNetworkMessage(omitUndefinedFields({ ...msg,
      senderId: isHost ? msg.senderId : localPeer.id, roomControlProof: undefined }))
    if (!packet) return false
    if (!channel.session) {
      if (channel.pending.length >= 128) return false
      channel.pending.push(packet)
      return true
    }
    const activeChannel = channel
    const isCurrent = () => this.peer === localPeer && this.roomCode === roomCode && this.isHost === isHost &&
      this.connections.get(conn.peer) === conn && this.roomControlChannels.get(conn) === activeChannel && conn.open &&
      (isHost || useGameStore.getState().connectionHostId === conn.peer)
    channel.outbound = channel.outbound.then(async () => {
      const identity = await this.ensureLocalIdentity()
      if (!isCurrent()) return
      const signed = await activeChannel.sign(roomCode, localPeer.id, conn.peer, identity.privateKey, packet)
      if (isCurrent()) this.sendWireMessage(conn, signed)
    }).catch(() => {})
    return true
  }

  private applyRoomControl(msg: NetworkMessage, peerId: string, control: VerifiedRoomControl) {
    processNetworkMessage(msg, peerId, this.isHost, (packet, exclude) => this.broadcast(packet, exclude),
      pid => this.removePeer(pid), player => this.checkZoneCallEligibility(player), this.peer?.id,
      undefined, undefined, { ...control, requesterFingerprint: id => this.getRoomControlFingerprint(id) })
  }

  private publishRoomControl(msg: NetworkMessage) {
    if (this.isHost) this.applyRoomControl(msg, msg.senderId, {
      knocks: this.roomKnocks, fingerprint: this.localIdentity?.fingerprint ?? '', local: true,
    })
    else this.broadcast(msg)
  }

  public checkZoneCallEligibility(remotePlayer: Player) {
    if (!this.peer || this.isIntentionalDisconnect) return
    if (!this.sameLiveZone(remotePlayer.id)) this.nativeLive?.peerLeft(remotePlayer.id)
    this.pendingZoneCalls.set(remotePlayer.id, this.peer)
    this.scheduleZoneCallCheck()
  }

  private scheduleZoneCallCheck() {
    if (this.zoneCallTimer !== null || this.pendingZoneCalls.size === 0) return
    // Yield to input and rendering between negotiations. Do not wait for ICE
    // readiness before allowing the next participant or map update to proceed.
    this.zoneCallTimer = setTimeout(() => {
      this.zoneCallTimer = null
      const next = this.pendingZoneCalls.entries().next().value
      if (!next) return
      const [peerId, ownerPeer] = next
      this.pendingZoneCalls.delete(peerId)
      const remotePlayer = useGameStore.getState().remotePlayers[peerId]
      try {
        if (remotePlayer && this.peer === ownerPeer && !ownerPeer.destroyed && !this.isIntentionalDisconnect) {
          if (!this.mediaCalls.has(peerId) && this.shouldDeferCallForE2EE(peerId)) return
          MediaCallHandler.checkZoneCallEligibility(
            remotePlayer, ownerPeer, this.mediaCalls,
            (pid) => this.endMediaCallWithPeer(pid),
            (pid) => this.onMediaCallConnected(pid),
            (pid, pc, call) => this.attachCallSecurity(pid, call, 'main', pc),
            (pid) => ({ e2eeMedia: this.shouldUseProtectedMediaForCall(pid) })
          )
          if (this.isDjBotRunning()) this.recheckDjCalls()
        }
      } catch (error) {
        console.warn('[P2P Media] Could not start zone call:', peerId, error)
      } finally {
        this.scheduleZoneCallCheck()
      }
    }, 16)
  }

  private clearPendingZoneCalls() {
    this.pendingZoneCalls.clear()
    if (this.zoneCallTimer !== null) clearTimeout(this.zoneCallTimer)
    this.zoneCallTimer = null
    if (this.proximitySyncTimer !== null) clearTimeout(this.proximitySyncTimer)
    this.proximitySyncTimer = null
  }

  public scheduleProximitySync() {
    if (this.proximitySyncTimer !== null) return
    this.proximitySyncTimer = setTimeout(() => {
      this.proximitySyncTimer = null
      this.syncProximityCalls()
    }, 120)
  }

  public syncProximityCalls() {
    const state = useGameStore.getState()
    const local = state.localPlayer
    const remotes = state.remotePlayers
    const prevIds = state.proximityPeerIds
    const prevSet = new Set(prevIds)

    if (!isPlayerInCorridor(local)) {
      if (prevIds.length > 0) {
        state.setProximityState([])
      }
      return
    }

    const nextIds: string[] = []
    for (const remote of Object.values(remotes)) {
      const connected = prevSet.has(remote.id) || this.mediaCalls.has(remote.id)
      if (isWithinProximityCall(local, remote, connected)) {
        nextIds.push(remote.id)
      }
    }
    nextIds.sort()

    state.setProximityState(nextIds)

    const nextSet = new Set(nextIds)
    for (const id of nextIds) {
      if (!prevSet.has(id) && remotes[id]) {
        this.checkZoneCallEligibility(remotes[id])
      }
    }
    for (const id of prevIds) {
      if (!nextSet.has(id)) {
        if (remotes[id]) {
          this.checkZoneCallEligibility(remotes[id])
        } else {
          this.endMediaCallWithPeer(id)
        }
      }
    }
    for (const id of this.mediaCalls.keys()) {
      if (!nextSet.has(id) && remotes[id] && !remotes[id].isDjBot && !id.startsWith('dj-')) {
        this.checkZoneCallEligibility(remotes[id])
      }
    }

    if (prevIds.length > 0 && nextIds.length === 0) {
      if (useMediaStore.getState().isScreenSharing) {
        MediaManager.getInstance().stopScreenShare()
      }
      useMediaStore.getState().setGridCallOpen(false)
    }
  }

  private handlePeerUnavailable(err: any) {
    const match = /peer\s+(\S+)\s*$/i.exec(String(err?.message || ''))
    const peerId = err?.peer || match?.[1] || null
    if (!peerId) return

    console.warn(`[P2P] Handling peer-unavailable error for ${peerId}`)
    diagLog('p2p', 'peer-unavailable', { peerId, message: String(err?.message || err) })

    MediaCallHandler.handlePeerUnavailable(
      peerId,
      this.mediaCalls,
      (pid) => this.endMediaCallWithPeer(pid)
    )

    if (this.isHost && (!this.connections.has(peerId) || !this.connections.get(peerId)?.open)) {
      console.warn(`[P2P] Peer ${peerId} unavailable on signaling and has no data connection. Evicting.`)
      this.removePeer(peerId, 'signaling-peer-unavailable')
    } else if (!this.isHost && this.roomCode) {
      const hostPeerId = this.getRoomHostId()!
      const hostConn = this.connections.get(hostPeerId)
      if (hostConn && hostConn.open) {
        this.sendToPeer(hostConn, {
          type: 'PEER_UNREACHABLE_REPORT',
          senderId: this.peer?.id || useGameStore.getState().localPlayer.id,
          payload: { peerId },
          timestamp: Date.now(),
        })
      }
    }
  }

  public handlePeerUnreachableReport(msg: NetworkMessage<'PEER_UNREACHABLE_REPORT'>) {
    if (!this.isHost) return
    const targetPeerId = msg.payload?.peerId
    if (typeof targetPeerId !== 'string' || !targetPeerId) return
    if (targetPeerId.startsWith('dj-') || targetPeerId === this.peer?.id) return

    const conn = this.connections.get(targetPeerId)
    if (!conn || !conn.open) {
      console.warn(`[P2P] Peer ${targetPeerId} was reported unreachable via signaling and has no active data connection. Evicting.`)
      diagLog('room', 'ghost-peer-evicted-by-report', { targetPeerId, reporter: msg.senderId })
      this.removePeer(targetPeerId, 'peer-unreachable-report')
    }
  }

  public recheckZoneCalls() {
    this.syncProximityCalls()
    const remotePlayers = useGameStore.getState().remotePlayers
    Object.values(remotePlayers).forEach((p) => {
      this.checkZoneCallEligibility(p)
    })
    if (this.isDjBotRunning()) {
      this.recheckDjCalls()
    }
  }

  public getDjBotId(): string | null {
    return this.djBotId
  }

  public isDjBotRunning(): boolean {
    return Boolean(this.djPeer && this.djBotId)
  }

  public async startDjBot(audioStream: MediaStream): Promise<{ ok: boolean; error?: string }> {
    try {
      if (this.djPeer && this.djBotId) {
        return { ok: true }
      }

      this.djAudioStream = audioStream

      const localPlayer = useGameStore.getState().localPlayer
      const djPeerIdPrefix = getDjPeerIdPrefix(this.roomCode || 'room', this.peer?.id || localPlayer.id)

      let newDjPeer: Peer | null = null
      let djBotId = ''
      const maxAttempts = 3

      for (let attempt = 1; attempt <= maxAttempts; attempt++) {
        const sessionSuffix = Date.now().toString(36).slice(-4) + Math.random().toString(36).slice(2, 6)
        djBotId = `${djPeerIdPrefix}${sessionSuffix}`
        this.djBotId = djBotId

        const candidatePeer = createPeerInstance(djBotId, { tier: this.currentSignalingTier })
        this.djPeer = candidatePeer

        try {
          await waitForDjPeerReady(candidatePeer)
          if (this.djPeer !== candidatePeer || candidatePeer.destroyed) {
            throw new Error('Inicialização do DJ cancelada.')
          }
          newDjPeer = candidatePeer
          break
        } catch (err: any) {
          try { candidatePeer.destroy() } catch { }
          this.djPeer = null
          const isTaken = String(err?.message || err).toLowerCase().includes('taken') ||
                          String(err?.type || '').toLowerCase().includes('unavailable-id')
          if (isTaken && attempt < maxAttempts) {
            console.warn(`[PeerManager DJ] ID "${djBotId}" taken, retrying with fresh ID (attempt ${attempt + 1}/${maxAttempts})...`)
            continue
          }
          throw err
        }
      }

      if (!newDjPeer) {
        throw new Error('Falha ao inicializar bot DJ.')
      }
      newDjPeer.on('error', (err) => {
        console.warn('[PeerManager DJ Bot Peer Error]:', err)
        const msg = String(err?.message || err)
        if (msg.includes('Lost connection to server') || msg.includes('lost-connection')) {
          this.scheduleDjSignalingReconnect()
        }
      })
      newDjPeer.on('disconnected', () => {
        console.log('[PeerManager DJ] Disconnected from signaling server')
        this.scheduleDjSignalingReconnect()
      })
      newDjPeer.on('open', () => {
        console.log('[PeerManager DJ] Signaling connection opened')
        this.djSignalingReconnectAttempts = 0
        if (this.djSignalingReconnectTimer) {
          clearTimeout(this.djSignalingReconnectTimer)
          this.djSignalingReconnectTimer = null
        }
        if (this.isDjBotRunning()) {
          this.recheckDjCalls()
        }
      })

      const djPlayer: Player = {
        id: djBotId,
        gameId: djBotId,
        name: 'DJ',
        isDjBot: true,
        djOwnerId: this.peer?.id || localPlayer.id,
        x: localPlayer.x,
        y: localPlayer.y,
        direction: 'down',
        isMoving: false,
        avatar: {
          skinTone: '#1db954',
          skinDetail: 'smooth',
          hairStyle: 'none',
          hairColor: '#1db954',
          facialHair: 'none',
          facialHairColor: '#1db954',
          topType: 'tshirt',
          topColor: '#1db954',
          jacketType: 'none',
          jacketColor: '#1db954',
          bottomType: 'jeans',
          bottomColor: '#191414',
          shoesType: 'sneakers',
          shoesColor: '#1db954',
          hatType: 'none',
          hatColor: '#1db954',
          glassesType: 'sunglasses',
          glassesColor: '#191414',
          otherType: 'headphones',
          otherColor: '#1db954',
        },
        status: 'available',
        statusText: 'Tocando para a sala',
        statusEmoji: '🎧',
        currentZoneId: localPlayer.currentZoneId,
        currentHouseId: localPlayer.currentHouseId ?? null,
        lastUpdated: Date.now(),
        role: 'member',
        isCameraOff: true,
        isMuted: false,
        isDeafened: false,
      }

      useGameStore.getState().setRemotePlayer(djPlayer)
      useMediaStore.getState().setPeerStream(djBotId, audioStream)
      useGameStore.getState().setCallState(djBotId, 'connected')
      const listening = useSpotifyJamStore.getState()
      useMediaStore.getState().setParticipantVolume(djBotId, listening.isMuted ? 0 : listening.volume)

      this.broadcast({
        type: 'PLAYER_JOIN',
        senderId: djBotId,
        payload: { player: djPlayer },
        timestamp: Date.now(),
      })

      newDjPeer.on('call', (call) => {
        console.log('[PeerManager DJ] Answering call from peer:', call.peer)
        const existing = this.djMediaCalls.get(call.peer)
        if (existing) this.closeDjCall(call.peer, existing)
        call.answer(this.djAudioStream || new MediaStream(), { sdpTransform: djMusicSdp })
        this.trackDjCall(call.peer, call)
      })

      this.recheckDjCalls()

      if (this.djHealthCheckTimer) clearInterval(this.djHealthCheckTimer)
      this.djHealthCheckTimer = setInterval(() => {
        if (this.isDjBotRunning()) {
          this.recheckDjCalls()
        } else {
          if (this.djHealthCheckTimer) {
            clearInterval(this.djHealthCheckTimer)
            this.djHealthCheckTimer = null
          }
        }
      }, 3000)

      return { ok: true }
    } catch (err) {
      console.error('[PeerManager] Failed to start DJ bot:', err)
      this.stopDjBot()
      return { ok: false, error: err instanceof Error ? err.message : String(err) }
    }
  }

  public scheduleDjSignalingReconnect(immediate = false) {
    if (this.djSignalingReconnectTimer || !this.djPeer || this.djPeer.destroyed || !this.djBotId) return
    const owner = this.djPeer
    this.djSignalingReconnectAttempts++
    const delay = immediate ? 0 : Math.min(8000, 1000 * Math.pow(1.5, Math.min(6, this.djSignalingReconnectAttempts - 1)))
    console.log(`[PeerManager DJ] Scheduling signaling reconnect attempt #${this.djSignalingReconnectAttempts} in ${delay}ms...`)

    this.djSignalingReconnectTimer = setTimeout(() => {
      this.djSignalingReconnectTimer = null
      if (this.djPeer !== owner || owner.destroyed || !this.djBotId) return
      if (!owner.disconnected) {
        this.djSignalingReconnectAttempts = 0
        return
      }

      console.log('[PeerManager DJ] Calling this.djPeer.reconnect()...')
      try {
        owner.reconnect()
      } catch (err) {
        console.warn('[PeerManager DJ] djPeer.reconnect() error:', err)
        this.scheduleDjSignalingReconnect()
      }
    }, delay)
  }

  public callPeerFromDj(remotePeerId: string) {
    if (!this.djPeer || !this.djAudioStream || !this.djBotId) return
    if (this.djMediaCalls.has(remotePeerId)) return

    if (this.djPeer.disconnected) {
      this.scheduleDjSignalingReconnect(true)
      return
    }

    try {
      console.log('[PeerManager DJ] Calling peer:', remotePeerId)
      const call = this.djPeer.call(remotePeerId, this.djAudioStream, { sdpTransform: djMusicSdp })
      if (call) this.trackDjCall(remotePeerId, call)
    } catch (e) {
      console.warn('[PeerManager DJ] Failed to call peer:', remotePeerId, e)
    }
  }

  private trackDjCall(listenerId: string, call: MediaConnection) {
    this.djMediaCalls.set(listenerId, call)
    this.djCallUnreadySince.set(call, Date.now())
    call.on('close', () => {
      if (this.djMediaCalls.get(listenerId) === call) this.djMediaCalls.delete(listenerId)
    })
    call.on('error', (err) => {
      if (this.djMediaCalls.get(listenerId) !== call) return
      console.warn('[PeerManager DJ] Call error with:', listenerId, err)
      this.closeDjCall(listenerId, call)
    })

    const pc = call.peerConnection
    const closeFailed = () => {
      if (pc.connectionState === 'failed' || pc.iceConnectionState === 'failed') {
        this.closeDjCall(listenerId, call)
      }
    }
    pc?.addEventListener?.('connectionstatechange', closeFailed)
    pc?.addEventListener?.('iceconnectionstatechange', closeFailed)
  }

  private closeDjCall(listenerId: string, call: MediaConnection) {
    if (this.djMediaCalls.get(listenerId) !== call) return
    this.djMediaCalls.delete(listenerId)
    try { call.close() } catch { }
  }

  private isDjCallConnected(call: MediaConnection) {
    const pc = call.peerConnection
    return pc && !['disconnected', 'failed', 'closed'].includes(pc.iceConnectionState) &&
      !['disconnected', 'failed', 'closed'].includes(pc.connectionState) &&
      (pc.connectionState === 'connected' || ['connected', 'completed'].includes(pc.iceConnectionState))
  }

  public redialDjToPeer(listenerId: string) {
    if (!this.djPeer || !this.djAudioStream || !this.djBotId) return
    const existingCall = this.djMediaCalls.get(listenerId)
    if (existingCall) {
      if (!this.isDjCallConnected(existingCall)) return
      this.closeDjCall(listenerId, existingCall)
    }
    this.callPeerFromDj(listenerId)
  }

  public recheckDjCalls() {
    if (!this.djPeer || !this.djAudioStream || !this.djBotId) return

    const localPlayer = useGameStore.getState().localPlayer
    const remotePlayers = useGameStore.getState().remotePlayers

    const currentDj = remotePlayers[this.djBotId]
    const localHouseId = localPlayer.currentHouseId ?? null
    const djHouseId = currentDj?.currentHouseId ?? null
    if (currentDj && (currentDj.currentZoneId !== localPlayer.currentZoneId || djHouseId !== localHouseId)) {
      const updatedDj: Player = {
        ...currentDj,
        currentZoneId: localPlayer.currentZoneId,
        currentHouseId: localHouseId,
        ...(djHouseId !== localHouseId ? { x: localPlayer.x, y: localPlayer.y } : {}),
      }
      useGameStore.getState().setRemotePlayer(updatedDj)
      this.broadcast({
        type: 'PLAYER_UPDATE',
        senderId: this.djBotId,
        payload: { player: updatedDj },
        timestamp: Date.now(),
      })
    }

    Object.values(remotePlayers).forEach((p) => {
      if (p.id === this.djBotId || p.isDjBot || p.id.startsWith('dj-')) return
      const inSameZone =
        localPlayer.currentZoneId !== null &&
        localPlayer.currentZoneId !== undefined &&
        p.currentZoneId === localPlayer.currentZoneId

      const existingCall = this.djMediaCalls.get(p.id)
      if (existingCall) {
        const pc = existingCall.peerConnection
        if (!inSameZone || pc?.connectionState === 'closed' || pc?.iceConnectionState === 'closed') {
          this.closeDjCall(p.id, existingCall)
        } else if (this.isDjCallConnected(existingCall)) {
          this.djCallUnreadySince.delete(existingCall)
        } else {
          // Allow the offer/answer and ICE fallbacks to finish between health checks.
          const now = Date.now()
          const unreadySince = this.djCallUnreadySince.get(existingCall) ?? now
          this.djCallUnreadySince.set(existingCall, unreadySince)
          if (now - unreadySince >= 12000) this.closeDjCall(p.id, existingCall)
        }
      }
      if (inSameZone && !this.djMediaCalls.has(p.id)) this.callPeerFromDj(p.id)
    })
  }

  public stopDjBot() {
    if (this.djHealthCheckTimer) {
      clearInterval(this.djHealthCheckTimer)
      this.djHealthCheckTimer = null
    }
    if (this.djSignalingReconnectTimer) {
      clearTimeout(this.djSignalingReconnectTimer)
      this.djSignalingReconnectTimer = null
    }
    this.djSignalingReconnectAttempts = 0

    if (this.djBotId) {
      this.broadcast({
        type: 'PLAYER_LEAVE',
        senderId: this.djBotId,
        payload: { peerId: this.djBotId },
        timestamp: Date.now(),
      })
      useGameStore.getState().removeRemotePlayer(this.djBotId)
      useMediaStore.getState().removePeerStream(this.djBotId)
    }

    this.djMediaCalls.forEach((call) => {
      try {
        call.close()
      } catch { }
    })
    this.djMediaCalls.clear()

    if (this.djPeer) {
      try {
        this.djPeer.destroy()
      } catch { }
      this.djPeer = null
    }

    this.djAudioStream = null
    this.djBotId = null
  }

  public endMediaCallWithPeer(peerId: string, reason?: string) {
    if (!this.sameLiveZone(peerId)) this.nativeLive?.peerLeft(peerId)
    this.pendingZoneCalls.delete(peerId)
    this.endLiveVoiceCallsWithPeer(peerId)
    MediaCallHandler.endMediaCall(this.mediaCalls, peerId, reason)
    this.clearCallDtlsForPeer(peerId)
    const prevUpgrade = this.autoTurnUpgradeState?.get(peerId)
    if (prevUpgrade) {
      this.autoTurnUpgradeState.set(peerId, { count: 0, lastAt: prevUpgrade.lastAt })
    }
  }

  public retryZoneCall(peerId: string) {
    const remotePlayer = useGameStore.getState().remotePlayers[peerId]
    if (remotePlayer) {
      if (remotePlayer.isDjBot || peerId.startsWith('dj-')) {
        useGameStore.getState().setCallState(peerId, 'connecting')
        if (this.isDjBotRunning()) {
          this.recheckDjCalls()
        } else {
          this.broadcast({
            type: 'DJ_CALL_REQUEST',
            senderId: this.peer?.id || useGameStore.getState().localPlayer.id,
            payload: { listenerId: this.peer?.id || useGameStore.getState().localPlayer.id },
            timestamp: Date.now(),
          })
        }
        return
      }

      if (this.shouldDeferCallForE2EE(peerId)) return
      MediaCallHandler.retryCall(
        remotePlayer,
        this.peer,
        this.mediaCalls,
        (pid) => this.endMediaCallWithPeer(pid),
        (pid) => this.onMediaCallConnected(pid),
        (pid, pc, call) => this.attachCallSecurity(pid, call, 'main', pc),
        (pid) => ({ e2eeMedia: this.shouldUseProtectedMediaForCall(pid) })
      )
    }
  }

  public redialZoneCalls() {
    const localPlayer = useGameStore.getState().localPlayer
    if (!localPlayer) return
    const remotePlayers = useGameStore.getState().remotePlayers
    Object.values(remotePlayers).forEach((p) => {
      if (this.mediaCalls.has(p.id) && arePlayersCallEligible(localPlayer, p, true).eligible) {
        this.retryZoneCall(p.id)
      }
    })
  }

  public logSenderSnapshot(reason: string) {
    MediaCallHandler.logSenderSnapshot(this.mediaCalls, reason)
  }

  public endAllZoneMediaCalls() {
    this.alm.close()
    this.nativeLive?.close()
    if (this.nativeCapture) this.nativeLive?.setCapture(this.nativeCapture)
    this.clearPendingZoneCalls()
    this.stopLiveVoiceCalls()
    this.mediaCalls.forEach((_, peerId) => {
      clearPeerManualTransport(this.peer, peerId)
      this.clearCallDtlsForPeer(peerId)
    })
    this.incomingLiveVoiceCalls?.forEach((call) => call.close())
    this.incomingLiveVoiceCalls?.clear()
    this.autoTurnUpgradeState?.clear()
    useMediaStore.getState().clearAllPeerStreams()
    MediaCallHandler.endAllMediaCalls(this.mediaCalls)
    useGameStore.getState().setProximityState([])
  }

  public replaceVideoTrack(
    newTrack: MediaStreamTrack | null,
    isScreenShare: boolean = false,
    maxBitrate: number = 8_000_000,
    maxFramerate: number = 60,
    degradationPreference?: VideoDegradation,
    minBitrate?: number
  ) {
    MediaCallHandler.replaceVideoTrack(
      this.mediaCalls,
      newTrack,
      isScreenShare,
      maxBitrate,
      maxFramerate,
      degradationPreference,
      (peerId) => this.retryZoneCall(peerId),
      minBitrate
    )
    if (isScreenShare && newTrack && !this.nativeCapture) {
      const audio = useMediaStore.getState().localScreenStream?.getAudioTracks().find(track =>
        (track as any).__screenShareLiveAudio === true && track.readyState === 'live')
      void this.alm.start(newTrack, maxBitrate, maxFramerate, isHardwareAccelerationEnabled(), audio)
    } else this.alm.stopSource()
  }

  public updateScreenShareOptimizationMode(mode: 'quality' | 'smoothness') {
    const degradation: VideoDegradation = mode === 'quality' ? 'maintain-resolution' : 'maintain-framerate'
    MediaCallHandler.updateScreenDegradationPreference(this.mediaCalls, degradation)
  }

  public primeScreenShare(maxBitrate: number, maxFramerate: number) {
    MediaCallHandler.primeScreenShare(this.mediaCalls, maxBitrate, maxFramerate)
  }

  public cancelScreenSharePrime() {
    MediaCallHandler.cancelScreenSharePrime(this.mediaCalls)
  }

  public updateScreenShareBitrate(maxBitrate: number) {
    MediaCallHandler.updateScreenShareBitrate(this.mediaCalls, maxBitrate)
    this.alm.updateBitrate(maxBitrate)
  }

  public replaceAudioTrack(newTrack: MediaStreamTrack | null) {
    if (useMediaStore.getState().isScreenSharing && !(newTrack as any)?.__screenShareLiveAudio) {
      this.liveVoiceCalls.forEach((call) => {
        const senders = (call as any).peerConnection?.getSenders?.() as RTCRtpSender[] | undefined
        senders?.filter((sender) => sender.track?.kind === 'audio').forEach((sender) => {
          void sender.replaceTrack(newTrack).catch(() => {})
        })
      })
      if (newTrack) this.startLiveVoiceCalls()
      return
    }
    MediaCallHandler.replaceAudioTrack(this.mediaCalls, newTrack)
  }

  public syncSenderTracksMuteState(enabled: boolean): void {
    useMediaStore.getState().localStream?.getAudioTracks().forEach((track) => { track.enabled = enabled })
    this.mediaCalls.forEach((call) => {
      try {
        const pc = (call as any).peerConnection as RTCPeerConnection | undefined
        if (pc && typeof pc.getSenders === 'function') {
          pc.getSenders().forEach((sender) => {
            if (sender.track && sender.track.kind === 'audio' && !(sender.track as any).__screenShareLiveAudio) {
              sender.track.enabled = enabled
            }
          })
        }
      } catch { }
    })
  }

  public sendPlayerMove(x: number, y: number, direction: 'up' | 'down' | 'left' | 'right', isMoving: boolean) {
    if (!this.peer) return
    const msg: NetworkMessage = {
      type: 'PLAYER_MOVE',
      senderId: this.peer.id,
      payload: { x, y, direction, isMoving },
      timestamp: Date.now(),
    }
    this.broadcast(msg)
  }

  public sendMovement(x: number, y: number, direction: 'up' | 'down' | 'left' | 'right', isMoving: boolean) {
    this.sendPlayerMove(x, y, direction, isMoving)
  }

  public sendPlayerUpdate(player: Partial<Player>) {
    if (!this.peer) return
    if (player.currentZoneId !== undefined && player.currentZoneId !== this.lastBroadcastZoneId) {
      if (this.lastBroadcastZoneId) {
        this.senderKeys?.rotateScope(`zone:${this.lastBroadcastZoneId}`)
        for (const pid of this.connections?.keys() ?? []) {
          this.senderKeys?.clearRemotePeer(pid, `zone:${this.lastBroadcastZoneId}`)
        }
      }
      this.lastBroadcastZoneId = player.currentZoneId ?? null
    }
    const msg: NetworkMessage = {
      type: 'PLAYER_UPDATE',
      senderId: this.peer.id,
      payload: { player },
      timestamp: Date.now(),
    }
    this.broadcast(msg)

    this.syncProximityCalls()
    const remotePlayers = useGameStore.getState().remotePlayers
    Object.values(remotePlayers).forEach((p) => {
      this.checkZoneCallEligibility(p)
    })
  }

  private assetTransferQueue: Promise<void> = Promise.resolve()
  private individualLibrarySessions = new WeakMap<DataConnection, IndividualLibrarySync>()
  private individualLibraryPeers = new WeakSet<DataConnection>()
  private individualLibraryVersions = new WeakMap<DataConnection, 2 | 3>()
  private individualLibraryReady = new WeakMap<DataConnection, Set<() => void>>()
  private async confirmIndividualLibrary(connection: DataConnection): Promise<boolean> {
    if (this.individualLibraryPeers.has(connection)) return true
    if (connection.metadata?.individualLibrary !== 2) return false
    const owner = this.peer
    return new Promise(resolve => {
      let listeners = this.individualLibraryReady.get(connection)
      if (!listeners) { listeners = new Set(); this.individualLibraryReady.set(connection, listeners) }
      const finish = () => {
        clearTimeout(timeout)
        listeners!.delete(finish)
        resolve(this.peer === owner && connection.open && this.connections.get(connection.peer) === connection && this.individualLibraryPeers.has(connection))
      }
      const timeout = setTimeout(finish, 500)
      listeners.add(finish)
    })
  }
  private individualLibrarySession(connection: DataConnection) {
    let session = this.individualLibrarySessions.get(connection)
    if (!session) { session = new IndividualLibrarySync(); this.individualLibrarySessions.set(connection, session) }
    return session
  }
  private async sendIndividualLibraryMessage(connection: DataConnection, payload: LibraryMessage) {
    const owner = this.peer
    while ((connection.dataChannel?.bufferedAmount || 0) > 512 * 1024) {
      if (!owner || this.peer !== owner || !connection.open || this.connections.get(connection.peer) !== connection) throw new Error('Transferência interrompida')
      await new Promise(resolve => setTimeout(resolve, 10))
    }
    if (!owner || this.peer !== owner || !connection.open || this.connections.get(connection.peer) !== connection) throw new Error('Transferência interrompida')
    this.sendToPeer(connection, { type: 'INDIVIDUAL_LIBRARY', senderId: owner.id, payload, timestamp: Date.now() })
  }
  private async offerIndividualLibrary(connection: DataConnection, assets: CustomAsset[], categories: string[] = []) {
    await this.individualLibrarySession(connection).offer({ assets, categories }, payload => this.sendIndividualLibraryMessage(connection, payload), this.individualLibraryVersions.get(connection) || 2)
  }
  private queueAssetTransfer(action: () => Promise<void>) {
    const sender = this.peer
    this.assetTransferQueue = this.assetTransferQueue.then(async () => {
      if (sender && this.peer === sender) await action()
    }).catch(error => console.error('[Assets] Transfer failed:', error))
  }

  public sendCustomAssetAddOrUpdate(asset: CustomAsset) {
    const sender = this.peer
    if (!sender) return
    this.queueAssetTransfer(async () => {
      const legacyConnections = [...this.connections.values()].filter(connection => connection.open && !this.individualLibraryPeers.has(connection))
      for (const connection of this.connections.values()) if (connection.open && this.individualLibraryPeers.has(connection)) await this.offerIndividualLibrary(connection, [asset])
      if (!legacyConnections.length) return
      const atlas = await buildAtlas([asset])
      const digest = await atlasDigest(atlas)
      if (this.peer !== sender) return
      for (const connection of legacyConnections) this.sendToPeer(connection, { type: 'CUSTOM_ASSET_ADD_OR_UPDATE', senderId: sender.id,
        payload: { atlas, digest }, timestamp: Date.now() })
    })
  }

  public sendCustomAssetDelete(id: string) {
    if (!this.peer) return
    this.queueAssetTransfer(async () => {
      const msg: NetworkMessage = {
        type: 'CUSTOM_ASSET_DELETE',
        senderId: this.peer!.id,
        payload: { id },
        timestamp: Date.now(),
      }
      this.broadcast(msg)
    })
  }

  public sendCustomAssetsSync(customAssets: CustomAsset[], categories?: string[]) {
    const sender = this.peer
    if (!sender) return
    this.queueAssetTransfer(async () => {
      const legacyConnections = [...this.connections.values()].filter(connection => connection.open && !this.individualLibraryPeers.has(connection))
      for (const connection of this.connections.values()) if (connection.open && this.individualLibraryPeers.has(connection)) await this.offerIndividualLibrary(connection, customAssets, categories)
      if (!legacyConnections.length) return
      const atlas = await buildAtlas(customAssets, categories)
      const digest = await atlasDigest(atlas)
      if (this.peer !== sender) return
      for (const connection of legacyConnections) this.sendToPeer(connection, { type: 'CUSTOM_ASSETS_SYNC', senderId: sender.id,
        payload: { atlas, digest }, timestamp: Date.now() })
    })
  }

  public sendMapEdit(action: string, data: unknown) {
    if (!this.peer) return
    const activeHouseId = useMapStore.getState().activeHouseId
    const enrichedData =
      data && typeof data === 'object' && !Array.isArray(data) && !('houseId' in data) && activeHouseId
        ? { ...(data as Record<string, unknown>), houseId: activeHouseId }
        : data
    const msg = parseNetworkMessage({
      type: 'MAP_EDIT',
      senderId: this.peer.id,
      payload: { action, data: enrichedData },
      timestamp: Date.now(),
    })
    if (msg) this.broadcast(msg)
  }

  private async initiateE2EEHandshake(targetPeerId: string, conn: DataConnection) {
    const owner = this.peer
    try {
      if (!owner || !conn.open || this.connections.get(conn.peer) !== conn) return
      await this.ensureLocalIdentity()
      if (this.peer !== owner || !conn.open || this.connections.get(conn.peer) !== conn) return
      const dtls = getConnectionDtlsBinding((conn as any).peerConnection)
      const payload = await this.e2eeSessions.startHandshake(targetPeerId, owner.id, dtls)
      if (this.peer !== owner || !conn.open || this.connections.get(conn.peer) !== conn) return
      this.sendToPeer(conn, {
        type: 'E2EE_HANDSHAKE',
        senderId: owner.id,
        payload,
        timestamp: Date.now(),
      })
    } catch {}
  }

  private async initiatePeerToPeerHandshake(targetPeerId: string) {
    const owner = this.peer
    const roomCode = this.roomCode
    if (!owner || !roomCode || this.isHost) return
    const hostPeerId = this.getRoomHostId()!
    const hostConn = this.connections.get(hostPeerId)
    if (!hostConn?.open) return
    try {
      await this.ensureLocalIdentity()
      if (this.peer !== owner || !hostConn.open) return
      const payload = await this.e2eeSessions.startHandshake(targetPeerId, owner.id)
      if (this.peer !== owner || !hostConn.open) return
      this.sendToPeer(hostConn, {
        type: 'E2EE_HANDSHAKE',
        senderId: owner.id,
        payload,
        timestamp: Date.now(),
      })
    } catch {}
  }

  private async handleIncomingE2EEHandshake(payload: E2EEHandshakePayload, transportPeerId: string) {
    const owner = this.peer
    if (!owner) return
    const isDirect = payload.from === transportPeerId
    const directConn = isDirect ? this.connections.get(transportPeerId) : undefined
    const dtls = isDirect ? getConnectionDtlsBinding((directConn as any)?.peerConnection) : undefined
    const hostPeerId = this.getRoomHostId()
    const isHostPeer = !this.isHost && !!hostPeerId && payload.from === hostPeerId
    const allowedFingerprints = isHostPeer && this.allowedFailoverHostFingerprints?.size
      ? [...this.allowedFailoverHostFingerprints]
      : undefined
    const expectedFingerprint = isHostPeer && !allowedFingerprints
      ? this.getPinnedHostFingerprint() ?? undefined
      : undefined
    const expectsHostKey = Boolean(expectedFingerprint || allowedFingerprints?.length)
    const mustProveHost = isHostPeer && !!directConn
    const hasHostDtlsProof = !!(dtls?.local && dtls.remote && payload.dtlsFingerprint && payload.remoteDtlsFingerprint)

    const gameState = useGameStore.getState()
    const remotePlayer = gameState.remotePlayers[payload.from]
    const friendKey = findFriendKey(gameState.friends, gameState.friendProfiles, [
      remotePlayer?.gameId,
      payload.from,
    ])
    const friendProfile = friendKey ? gameState.friendProfiles[friendKey] : undefined
    const pinnedIdentityPub = friendProfile?.identityKey

    try {
      const previousSession = this.e2eeSessions.getSession(payload.from)
      const res = await this.e2eeSessions.handleHandshake(payload, {
        localId: owner.id,
        remotePeerId: payload.from,
        dtls,
        expectedFingerprint,
        expectedFingerprints: allowedFingerprints,
        pinnedIdentityPub,
      })

      if (this.peer !== owner || (isDirect && this.connections.get(transportPeerId) !== directConn)) return

      if (!res.ok) {
        const status =
          res.reason === 'pinned_key_changed' || res.reason === 'host_key_mismatch'
            ? 'key_changed'
            : 'mitm_blocked'
        if (!previousSession) {
          this.integrityFailedPeers ??= new Set()
          this.integrityFailedPeers.add(payload.from)
          this.unprotectedCallPeers ??= new Set()
          this.unprotectedCallPeers.add(payload.from)
          this.clearE2EECallFallbackTimer(payload.from)
        }
        useSecurityStore.getState().setPeerSecurity(payload.from, {
          status,
          fingerprint: res.remoteFingerprint,
          publicKey: res.remoteIdentityPub,
          mediaEncrypted: false,
          callDtlsVerified: false,
          reason: res.message,
        })
        const peerName = this.getPeerDisplayName(payload.from)
        const keyMismatch = res.reason === 'pinned_key_changed' || res.reason === 'host_key_mismatch'
        useSecurityStore.getState().recordAlert({
          peerId: payload.from,
          reason: res.reason,
          message: keyMismatch ? `${peerName}: ${res.message} Conexão bloqueada.`
            : `${peerName}: ${res.message} A participação na chamada continua permitida sem E2EE.`,
        })
        diagLog('p2p', 'e2ee.handshake-failed', { peerId: payload.from, reason: res.reason })
        if (res.reason === 'host_key_mismatch') {
          if (directConn && (this.requireFreshHostProof || this.hostRecovery)) directConn.close()
          else this.disconnect()
          return
        }
        if (res.reason === 'pinned_key_changed') {
          this.mediaCalls.get(payload.from)?.close()
          this.endLiveVoiceCallsWithPeer(payload.from)
          return
        }
        const remote = useGameStore.getState().remotePlayers[payload.from]
        if (remote) this.checkZoneCallEligibility(remote)
        return
      }
      if (mustProveHost && !hasHostDtlsProof) return

      this.integrityFailedPeers?.delete(payload.from)
      this.unprotectedCallPeers?.delete(payload.from)
      this.clearE2EECallFallbackTimer(payload.from)

      const isVerifiedFriend = Boolean(
        friendProfile?.identityKeyVerified && friendProfile.identityKey === res.session.remoteIdentityPub
      )
      useSecurityStore.getState().setPeerSecurity(payload.from, {
        status: isVerifiedFriend ? 'verified' : 'encrypted',
        fingerprint: res.session.remoteFingerprint,
        publicKey: res.session.remoteIdentityPub,
        sas: res.session.sas,
        dtlsBound: res.session.dtlsBound,
      })
      const newSession = previousSession !== res.session
      const verifiedNow = mustProveHost && payload.phase === 'ack' && res.session.dtlsBound && !this.verifiedHostConnections.has(directConn)
      if (verifiedNow) this.verifiedHostConnections.add(directConn)
      if (newSession) {
        this.pairwiseRatchets.initSession(payload.from, res.session.sendChainKey, res.session.recvChainKey)
        if (this.mediaE2EE && previousSession) {
          this.mediaE2EE.clearPeer(payload.from)
          this.endMediaCallWithPeer(payload.from)
        }
      }

      if (res.reply) {
        const replyConn = isDirect
          ? directConn
          : hostPeerId
            ? this.connections.get(hostPeerId)
            : undefined
        if (replyConn?.open) {
          this.sendToPeer(replyConn, {
            type: 'E2EE_HANDSHAKE',
            senderId: owner.id,
            payload: res.reply,
            timestamp: Date.now(),
          })
        }
      }
      const previousControlSession = directConn && this.roomControlChannels.get(directConn)?.session
      if (directConn?.open) {
        if (!isHostPeer || this.verifiedHostConnections.has(directConn)) {
          this.bindRoomControl(directConn, res.session)
        }
        const hostAuthenticated = isHostPeer && this.isAuthenticatedRoomHost(transportPeerId)
        if (hostAuthenticated && expectsHostKey) {
          this.expectedHostFingerprint = res.session.remoteFingerprint
          this.allowedFailoverHostFingerprints = null
          if (this.failoverRosterHostFingerprint !== res.session.remoteFingerprint) {
            this.failoverRosterHostFingerprint = null
            this.failoverRosterVersion = 0
          }
        }
        if (hostAuthenticated) {
          if (expectsHostKey && previousControlSession !== res.session) this.sendPeerIntroduction(directConn)
          const pending = this.pendingHostMessages.get(directConn)
          this.pendingHostMessages.delete(directConn)
          for (const message of pending ?? []) this.handleNetworkMessage(message, transportPeerId)
          this.afterHostVerification.get(directConn)?.()
          this.afterHostVerification.delete(directConn)
        }
      }
      if (this.isHost && directConn && previousControlSession !== res.session &&
        this.roomControlChannels.get(directConn)?.session === res.session) {
        // The open event may have announced the host before the guest could
        // process it. Publish a fresh snapshot after the DTLS-bound handshake.
        this.sendLocalPlayerIntroduction(directConn)
        this.updateHostTransferAvailability()
        void this.broadcastFailoverRoster()
      }
      if (newSession) this.flushPendingRoomDms(payload.from)
      if (newSession && this.isHost) {
        void this.sendRoomChatHistoryToPeer(payload.from)
      }
      if (newSession && this.mediaE2EE) {
        void this.mediaE2EE.configurePeerKeys(payload.from, owner.id, res.session.rootKey, 0)
          .then(() => {
            if (this.peer !== owner || this.e2eeSessions.getSession(payload.from) !== res.session) return
            if (!this.mediaE2EE.hasPeerKeys(payload.from)) {
              this.unprotectedCallPeers ??= new Set()
              this.unprotectedCallPeers.add(payload.from)
              this.reportCallEncryptionUnavailable(payload.from)
            }
            const remote = useGameStore.getState().remotePlayers[payload.from]
            if (remote) this.checkZoneCallEligibility(remote)
          })
          .catch(() => {
            if (this.peer === owner && this.e2eeSessions.getSession(payload.from) === res.session) {
              this.unprotectedCallPeers ??= new Set()
              this.unprotectedCallPeers.add(payload.from)
              this.reportCallEncryptionUnavailable(payload.from)
              const remote = useGameStore.getState().remotePlayers[payload.from]
              if (remote) this.checkZoneCallEligibility(remote)
            }
          })
      }
    } catch {}
  }

  private enqueueE2EEInbound(peerId: string, op: () => Promise<void>): Promise<void> {
    const prev = this.e2eeInboundQueues.get(peerId) ?? Promise.resolve()
    const next = prev.then(op, op)
    const settled = next.then(
      () => undefined,
      () => undefined
    )
    this.e2eeInboundQueues.set(peerId, settled)
    return next
  }

  private bindRoomControl(conn: DataConnection, session: EstablishedE2EESession) {
    if (!session.dtlsBound || this.connections.get(conn.peer) !== conn ||
      (!this.isHost && (conn.peer !== this.getRoomHostId() || conn.peer !== useGameStore.getState().connectionHostId))) return
    const fingerprint = session.remoteFingerprint
    if (!this.isHost) {
      if (this.hasExpectedHostIdentity() && !this.isExpectedHostFingerprint(fingerprint)) {
        this.roomControlChannels.delete(conn)
        return
      }
      // A code-only invitation learns the host key on its first authenticated connection.
      this.authenticatedHostFingerprint = fingerprint
    }
    const previous = this.roomControlChannels.get(conn)
    if (previous?.session === session) return
    const channel = new RoomControlChannel(conn.connectionId)
    channel.session = session
    this.roomControlChannels.set(conn, channel)
    for (const packet of previous?.pending ?? []) this.sendRoomControl(conn, packet)
  }

  private enqueueOutboundScope<T>(scope: string, op: () => Promise<T>): Promise<T> {
    const prev = this.outboundScopeQueues.get(scope) ?? Promise.resolve()
    const next = prev.then(op, op)
    const settled = next.then(
      () => undefined,
      () => undefined
    )
    this.outboundScopeQueues.set(scope, settled)
    return next
  }

  private getHostPeerId(): string | undefined {
    const fromStore = useGameStore.getState().connectionHostId
    if (fromStore && this.connections.get(fromStore)?.open) return fromStore
    const candidate = this.getRoomHostId()
    if (candidate && this.connections.get(candidate)?.open) return candidate
    return undefined
  }

  private resolveTargetPeerId(recipientId?: string, channelId?: string): string | undefined {
    if (recipientId && this.connections.get(recipientId)?.open) {
      return recipientId
    }
    const remotePlayers = useGameStore.getState().remotePlayers
    for (const [pid, player] of Object.entries(remotePlayers)) {
      if (recipientId) {
        if (pid === recipientId || player.id === recipientId || player.gameId === recipientId) {
          return pid
        }
      } else if (channelId?.startsWith('dm-')) {
        if (
          channelId.includes(pid) ||
          (player.id && channelId.includes(player.id)) ||
          (player.gameId && channelId.includes(player.gameId))
        ) {
          return pid
        }
      }
    }
    if (recipientId && this.pairwiseRatchets?.hasSession(recipientId)) {
      return recipientId
    }
    return undefined
  }

  private hasAnyActiveRatchets(): boolean {
    if (!this.pairwiseRatchets) return false
    for (const pid of this.connections?.keys() ?? []) {
      if (this.pairwiseRatchets.hasSession(pid)) return true
    }
    for (const pid of Object.keys(useGameStore.getState().remotePlayers)) {
      if (this.pairwiseRatchets.hasSession(pid)) return true
    }
    return false
  }

  private sendUnicastViaTopology(targetPeerId: string, msg: NetworkMessage): boolean {
    if (this.isHost || this.connections.get(targetPeerId)?.open) {
      return this.sendToTargetPeer(targetPeerId, msg)
    }
    const hostPeerId = this.getHostPeerId()
    if (!hostPeerId) return false
    return this.sendToTargetPeer(hostPeerId, msg)
  }

  private isPeerEligibleForScope(peerId: string, scope: string): boolean {
    if (!peerId || peerId === this.peer?.id || peerId.startsWith('dj-')) return false
    if (this.isHost) {
      const conn = this.connections.get(peerId)
      if (!conn?.open) return false
    }
    if (scope === 'room') return true
    if (!scope.startsWith('zone:')) return false
    const zoneId = scope.slice(5)
    const remote = useGameStore.getState().remotePlayers[peerId]
    if (!remote || remote.currentZoneId !== zoneId) return false
    return useMapStore.getState().isPeerAuthorizedForZone(zoneId, remote.id, remote.name)
  }

  private getEligiblePeersForScope(scope: string): string[] {
    const candidates = new Set<string>()
    if (this.isHost) {
      for (const [pid, conn] of this.connections.entries()) {
        if (conn.open) candidates.add(pid)
      }
    } else {
      const hostPeerId = this.getHostPeerId()
      if (hostPeerId) candidates.add(hostPeerId)
      for (const pid of Object.keys(useGameStore.getState().remotePlayers)) {
        candidates.add(pid)
      }
    }
    return Array.from(candidates).filter((pid) => this.isPeerEligibleForScope(pid, scope))
  }

  private relayGroupEnvelope(msg: NetworkMessage<'E2EE_GROUP_ENVELOPE'>, excludePeerId: string) {
    const scope = msg.payload.scope
    if (scope === 'room') {
      for (const [pid, conn] of this.connections.entries()) {
        if (pid !== excludePeerId && !pid.startsWith('dj-') && conn.open) {
          this.sendToPeer(conn, msg)
        }
      }
      return
    }
    if (scope.startsWith('zone:')) {
      for (const [pid, conn] of this.connections.entries()) {
        if (pid !== excludePeerId && conn.open && this.isPeerEligibleForScope(pid, scope)) {
          this.sendToPeer(conn, msg)
        }
      }
    }
  }

  private async handleIncomingKeyDistribution(
    senderPeerId: string,
    payload: { to: string; scope: string; epoch: number; envelope: DirectCipherEnvelope }
  ) {
    const owner = this.peer
    if (!owner || payload.to !== owner.id) return
    if (!this.pairwiseRatchets.hasSession(senderPeerId)) return
    const session = this.e2eeSessions.getSession(senderPeerId)
    if (!session) return
    try {
      const rawDist = await this.pairwiseRatchets.decryptJson<any>(
        senderPeerId,
        payload.envelope
      )
      if (payload.scope.startsWith('alm:')) {
        const parsedAlm = almLiveKeyDistributionSchema.safeParse(rawDist)
        if (!parsedAlm.success) return
        const dist = parsedAlm.data
        if (
          dist.root !== senderPeerId ||
          payload.scope !== `alm:${dist.root}:${dist.almEpoch}` ||
          dist.keyGeneration !== payload.epoch ||
          dist.senderPubB64 !== session.remoteIdentityPub
        ) {
          return
        }
        const pubKey = await importIdentityPublicKey(session.remoteIdentityPub)
        const sigOk = await verifySignature(
          pubKey,
          dist.signature,
          utf8Bytes(
            `lira-e2ee-alm-key-v1|${dist.root}|${dist.almEpoch}|${dist.keyGeneration}|${dist.keyB64}|${dist.saltB64}`
          )
        )
        if (!sigOk) {
          useSecurityStore.getState().recordAlert({
            peerId: senderPeerId,
            reason: 'invalid_signature',
            message: `Chave de transmissão ALM inválida de ${senderPeerId}.`,
          })
          return
        }
        const keyRaw = fromBase64Url(dist.keyB64)
        const salt = fromBase64Url(dist.saltB64)
        if (keyRaw.byteLength !== 32 || salt.byteLength !== 12) return
        this.almLiveKeys ??= new Map()
        this.almLiveKeys.set(`${dist.root}::${dist.almEpoch}::${dist.keyGeneration}`, {
          keyRaw,
          salt,
        })
        return
      }
      const parsed = senderKeyDistributionSchema.safeParse(rawDist)
      if (!parsed.success) return
      const dist = parsed.data
      if (dist.senderId !== senderPeerId || dist.scope !== payload.scope || dist.epoch !== payload.epoch) {
        return
      }
      await this.senderKeys.acceptDistribution(dist, session.remoteIdentityPub)
    } catch {
      useSecurityStore.getState().recordAlert({
        peerId: senderPeerId,
        reason: 'invalid_signature',
        message: `Distribuição de Sender Key inválida rejeitada de ${senderPeerId}.`,
      })
    }
  }

  private getPeerDisplayName(peerId: string): string {
    const gameState = useGameStore.getState()
    const remote = gameState.remotePlayers[peerId]
    if (remote?.name) return remote.name
    const fk = findFriendKey(gameState.friends, gameState.friendProfiles, [peerId, remote?.gameId])
    return (fk && gameState.friendProfiles[fk]?.name) || peerId
  }

  private clearE2EECallFallbackTimer(peerId: string): void {
    const timer = this.e2eeCallFallbackTimers?.get(peerId)
    if (timer !== undefined) {
      clearTimeout(timer)
      this.e2eeCallFallbackTimers.delete(peerId)
    }
  }

  private hasPeerIntegrityFailure(peerId: string): boolean {
    if (this.integrityFailedPeers?.has(peerId)) return true
    const status = useSecurityStore.getState().peers[peerId]?.status
    return status === 'mitm_blocked' || status === 'key_changed' || status === 'legacy'
  }

  private isIdentityBlocked(peerId: string): boolean {
    return useSecurityStore.getState().peers[peerId]?.status === 'key_changed'
  }

  private isExpectedHostFingerprint(fingerprint?: string | null): boolean {
    if (!fingerprint) return false
    if (this.allowedFailoverHostFingerprints?.size) {
      return this.allowedFailoverHostFingerprints.has(fingerprint)
    }
    return fingerprint === this.getPinnedHostFingerprint()
  }

  private requiresHostVerification(peerId: string): boolean {
    return this.hasExpectedHostIdentity() && this.isUnauthenticatedHostTransport(peerId)
  }

  private isUnauthenticatedHostTransport(peerId: string): boolean {
    return !this.isHost &&
      (peerId === this.getRoomHostId() || peerId === useGameStore.getState().connectionHostId) &&
      !this.isAuthenticatedRoomHost(peerId)
  }

  private isAuthenticatedRoomHost(peerId: string): boolean {
    if (this.isHost || peerId !== this.getRoomHostId() || peerId !== useGameStore.getState().connectionHostId) return false
    const connection = this.connections.get(peerId)
    if (!connection?.open || (this.requireFreshHostProof && !this.verifiedHostConnections.has(connection))) return false
    const session = this.roomControlChannels.get(connection)?.session
    return !!session?.dtlsBound &&
      (!this.hasExpectedHostIdentity() || this.isExpectedHostFingerprint(session.remoteFingerprint))
  }

  private shouldUseProtectedMediaForCall(peerId: string): boolean {
    const player = useGameStore.getState().remotePlayers[peerId]
    if (peerId.startsWith('dj-') || player?.isDjBot) return true
    return (
      !this.unprotectedCallPeers?.has(peerId) &&
      !this.hasPeerIntegrityFailure(peerId) &&
      this.canStartProtectedCall(peerId, false)
    )
  }

  private scheduleE2EECallFallback(peerId: string): void {
    this.e2eeCallFallbackTimers ??= new Map()
    if (this.e2eeCallFallbackTimers.has(peerId)) return
    const owner = this.peer
    if (!owner || owner.destroyed || this.isIntentionalDisconnect) return
    const timer = setTimeout(() => {
      this.e2eeCallFallbackTimers?.delete(peerId)
      if (this.peer !== owner || owner.destroyed || this.isIntentionalDisconnect) return
      if (this.canStartProtectedCall(peerId, false)) return
      this.unprotectedCallPeers ??= new Set()
      this.unprotectedCallPeers.add(peerId)
      this.reportUnprotectedCallWarning(peerId)
      const remote = useGameStore.getState().remotePlayers[peerId]
      if (remote) this.checkZoneCallEligibility(remote)
    }, E2EE_CALL_FALLBACK_TIMEOUT_MS)
    this.e2eeCallFallbackTimers.set(peerId, timer)
  }

  private shouldDeferCallForE2EE(peerId: string): boolean {
    if (this.isIdentityBlocked(peerId)) return true
    const player = useGameStore.getState().remotePlayers[peerId]
    if (peerId.startsWith('dj-') || player?.isDjBot) return false
    if (this.canStartProtectedCall(peerId, false)) return false
    if (this.unprotectedCallPeers?.has(peerId) || this.hasPeerIntegrityFailure(peerId)) return false
    const session = this.e2eeSessions?.getSession(peerId)
    if (session && !this.mediaE2EE?.hasPeerKeys(peerId)) {
      this.scheduleE2EECallFallback(peerId)
      return true
    }
    if (!session && this.mediaE2EE?.isAvailable() && (player?.e2eeVersion ?? 0) >= 1) {
      this.ensurePeerE2EESession(peerId)
      this.scheduleE2EECallFallback(peerId)
      return true
    }
    return false
  }

  private reportUnprotectedCallWarning(peerId: string): void {
    const security = useSecurityStore.getState()
    const specificReasons = new Set([
      'timestamp_skew',
      'invalid_signature',
      'dtls_mismatch',
      'pinned_key_changed',
      'host_key_mismatch',
      'invalid_payload',
      'call_e2ee_unavailable',
      'call_e2ee_legacy_peer',
      'call_unprotected_integrity',
    ])
    if (security.alerts.some((alert) => alert.peerId === peerId && specificReasons.has(alert.reason))) {
      return
    }
    const player = useGameStore.getState().remotePlayers[peerId]
    const session = this.e2eeSessions?.getSession(peerId)
    const name = this.getPeerDisplayName(peerId)
    if (!this.mediaE2EE?.isAvailable()) {
      this.reportCallEncryptionUnavailable(peerId)
      return
    }
    if (player && (player.e2eeVersion ?? 0) < 1 && !session) {
      const currentStatus = security.peers[peerId]?.status
      if (!currentStatus || currentStatus === 'pending') {
        security.setPeerSecurity(peerId, {
          status: 'legacy',
          mediaEncrypted: false,
          callDtlsVerified: false,
          reason: `${name} está usando uma versão sem E2EE.`,
        })
      }
      this.reportCallEncryptionUnavailable(peerId, name)
      return
    }
    const existingPeer = security.peers[peerId]
    if (!existingPeer || existingPeer.status === 'pending') {
      security.setPeerSecurity(peerId, {
        status: 'legacy',
        mediaEncrypted: false,
        callDtlsVerified: false,
        reason: 'Participando da chamada sem proteção E2EE.',
      })
    } else {
      security.updatePeerMediaSecurity(peerId, { mediaEncrypted: false, callDtlsVerified: false })
    }
    security.recordAlert({
      peerId,
      reason: 'call_unprotected_integrity',
      message: `${name} está participando da chamada sem integridade E2EE verificada.`,
    })
  }

  private reportCallEncryptionUnavailable(peerId: string, legacyName?: string): void {
    const security = useSecurityStore.getState()
    const reason = legacyName ? 'call_e2ee_legacy_peer' : 'call_e2ee_unavailable'
    if (security.alerts.some(alert => alert.peerId === peerId && alert.reason === reason)) return
    security.recordAlert({ peerId, reason, message: legacyName
      ? `${legacyName} está em uma versão sem E2EE e participa da chamada sem criptografia de mídia.`
      : 'A proteção de mídia E2EE está indisponível neste ambiente. A chamada continua sem criptografia SFrame.' })
  }

  private canStartProtectedCall(peerId: string, report = false): boolean {
    const player = useGameStore.getState().remotePlayers[peerId]
    if (peerId.startsWith('dj-') || player?.isDjBot) return true
    const session = this.e2eeSessions?.getSession(peerId)
    if (session && this.mediaE2EE?.hasPeerKeys(peerId)) return true
    if (report) {
      if (!this.mediaE2EE?.isAvailable()) this.reportCallEncryptionUnavailable(peerId)
      else if (player && (player.e2eeVersion ?? 0) < 1 && !session) {
        this.reportCallEncryptionUnavailable(peerId, player.name || 'Este participante')
      }
    }
    return false
  }

  public attachCallSecurity(
    peerId: string,
    call: MediaConnection,
    kind: 'main' | 'live-voice' = 'main',
    explicitPc?: RTCPeerConnection
  ): boolean {
    const owner = this.peer
    if (!owner || !peerId || !call) return false
    if (peerId.startsWith('dj-') || useGameStore.getState().remotePlayers[peerId]?.isDjBot) return true
    const callMeta = (call as any).metadata as { e2eeMedia?: boolean } | undefined
    const peerRequestedUnprotected = callMeta?.e2eeMedia === false
    const useProtected = !peerRequestedUnprotected && this.shouldUseProtectedMediaForCall(peerId)

    const clearMediaStatus = () => {
      if (call.connectionId) {
        const key = `${peerId}::${call.connectionId}`
        this.protectedCallIds?.delete(key)
        this.verifiedDtlsCallIds?.delete(key)
      }
      if (this.mediaCalls.get(peerId) === call) {
        useSecurityStore.getState().updatePeerMediaSecurity(peerId, { mediaEncrypted: false, callDtlsVerified: false })
      }
    }

    if (!useProtected) {
      if (peerRequestedUnprotected) {
        this.unprotectedCallPeers ??= new Set()
        this.unprotectedCallPeers.add(peerId)
      }
      this.reportUnprotectedCallWarning(peerId)
      if (kind === 'main') {
        if (this.mediaCalls.get(peerId) === call) {
          useSecurityStore.getState().updatePeerMediaSecurity(peerId, { mediaEncrypted: false, callDtlsVerified: false })
        }
        call.on?.('close', clearMediaStatus)
        call.on?.('error', clearMediaStatus)
      }
      return true
    }

    const pc = explicitPc || ((call as any).peerConnection as RTCPeerConnection | undefined)
    if (!pc) {
      this.reportCallEncryptionUnavailable(peerId)
      return false
    }
    if (kind === 'main' && this.mediaCalls.get(peerId) === call) {
      useSecurityStore.getState().updatePeerMediaSecurity(peerId, { mediaEncrypted: false })
    }
    const onFailure = () => {
      this.unprotectedCallPeers ??= new Set()
      this.unprotectedCallPeers.add(peerId)
      this.reportCallEncryptionUnavailable(peerId)
      call.close()
      const remote = useGameStore.getState().remotePlayers[peerId]
      if (remote) this.checkZoneCallEligibility(remote)
    }
    if (!this.mediaE2EE.attachPeerConnection(pc, peerId, onFailure, () => {
      if (kind === 'main') {
        if (call.connectionId) {
          this.protectedCallIds ??= new Set()
          this.protectedCallIds.add(`${peerId}::${call.connectionId}`)
        }
        if (this.mediaCalls.get(peerId) === call) {
          useSecurityStore.getState().updatePeerMediaSecurity(peerId, { mediaEncrypted: true })
        }
      }
    })) {
      this.reportCallEncryptionUnavailable(peerId)
      return false
    }
    if (kind === 'main') {
      call.on('close', clearMediaStatus)
      call.on('error', clearMediaStatus)
    }

    const syncDtls = async () => {
      if (this.peer !== owner || !call.connectionId) return
      const binding = getConnectionDtlsBinding(pc)
      const sigKey = `${peerId}::${call.connectionId}`
      if (binding.local && this.e2eeSessions?.getSession(peerId)) {
        this.sentCallDtlsSigs ??= new Map()
        if (this.sentCallDtlsSigs.get(sigKey) !== binding.local) {
          this.sentCallDtlsSigs.set(sigKey, binding.local)
          try {
            const identity = await this.ensureLocalIdentity()
            if (this.peer !== owner) return
            const payload = await signCallDtlsSignal(
              identity,
              owner.id,
              peerId,
              call.connectionId,
              binding.local,
              kind
            )
            this.sendUnicastViaTopology(peerId, {
              type: 'E2EE_CALL_SIGNAL',
              senderId: owner.id,
              payload,
              timestamp: Date.now(),
            })
          } catch {}
        }
      }
      if (binding.remote && this.e2eeSessions?.getSession(peerId)) {
        const expected = this.pendingCallDtlsSigs?.get(sigKey)
        if (expected) {
          this.verifyMatchedDtls(peerId, binding.remote, expected.dtlsFingerprint, call.connectionId)
        }
      }
    }

    this.attachedCallSecurityPcs ??= new WeakSet()
    if (!this.attachedCallSecurityPcs.has(pc)) {
      this.attachedCallSecurityPcs.add(pc)
      try {
        pc.addEventListener?.('signalingstatechange', () => { void syncDtls() })
        pc.addEventListener?.('iceconnectionstatechange', () => { void syncDtls() })
        pc.addEventListener?.('connectionstatechange', () => { void syncDtls() })
      } catch {}
    }

    void syncDtls()
    return true
  }

  private verifyMatchedDtls(peerId: string, remoteDtls: string, expectedDtls: string, connectionId?: string): boolean {
    if (remoteDtls !== expectedDtls) {
      const peerName = this.getPeerDisplayName(peerId)
      useSecurityStore.getState().setPeerSecurity(peerId, {
        status: 'mitm_blocked',
        callDtlsVerified: false,
        reason: 'Fingerprint DTLS da chamada não confere com a assinatura do par.',
      })
      useSecurityStore.getState().recordAlert({
        peerId,
        reason: 'dtls_mismatch',
        message: `${peerName}: fingerprint DTLS da chamada divergente (possível MITM). Participante mantido na chamada sem integridade verificada.`,
      })
      return false
    }
    if (connectionId) {
      this.verifiedDtlsCallIds ??= new Set()
      this.verifiedDtlsCallIds.add(`${peerId}::${connectionId}`)
    }
    if (!connectionId || !this.mediaCalls.has(peerId) || this.mediaCalls.get(peerId)?.connectionId === connectionId) {
      useSecurityStore.getState().updatePeerMediaSecurity(peerId, { callDtlsVerified: true })
    }
    return true
  }

  private async handleIncomingCallSignal(
    senderPeerId: string,
    payload: CallDtlsSignalPayload
  ): Promise<void> {
    const owner = this.peer
    if (!owner || payload.to !== owner.id) return
    const session = this.e2eeSessions?.getSession(senderPeerId)
    if (!session) return

    const ok = await verifyCallDtlsSignal(senderPeerId, payload, session.remoteIdentityPub)
    if (!ok) {
      const peerName = this.getPeerDisplayName(senderPeerId)
      useSecurityStore.getState().setPeerSecurity(senderPeerId, {
        status: 'mitm_blocked',
        callDtlsVerified: false,
        reason: 'Sinalização DTLS de chamada com assinatura ou timestamp inválido.',
      })
      useSecurityStore.getState().recordAlert({
        peerId: senderPeerId,
        reason: 'invalid_signature',
        message: `${peerName}: assinatura ou timestamp DTLS inválido na chamada. Participante mantido na chamada sem integridade verificada.`,
      })
      return
    }

    this.pendingCallDtlsSigs ??= new Map()
    this.pendingCallDtlsSigs.set(`${senderPeerId}::${payload.connectionId}`, {
      dtlsFingerprint: payload.dtlsFingerprint,
      verifiedAt: Date.now(),
    })

    const calls = [
      this.mediaCalls?.get(senderPeerId),
      MediaCallHandler.getStandbyCall(senderPeerId),
      this.liveVoiceCalls?.get(senderPeerId),
      this.incomingLiveVoiceCalls?.get(senderPeerId),
    ]
    for (const activeCall of calls) {
      if (!activeCall || activeCall.connectionId !== payload.connectionId) continue
      const pc = (activeCall as any).peerConnection as RTCPeerConnection | undefined
      const remoteDtls = getConnectionDtlsBinding(pc).remote
      if (remoteDtls) {
        this.verifyMatchedDtls(senderPeerId, remoteDtls, payload.dtlsFingerprint, activeCall.connectionId)
      }
    }
  }

  private async handleIncomingDirectEnvelope(
    senderPeerId: string,
    envelope: DirectCipherEnvelope & { kind?: 'dm' | 'dm-receipt' | 'room-history' | 'bot-state' }
  ) {
    const owner = this.peer
    if (!owner || envelope.recipientId !== owner.id || envelope.senderId !== senderPeerId) return
    if (!this.pairwiseRatchets.hasSession(senderPeerId)) return
    try {
      const decoded = await this.pairwiseRatchets.decryptJson<{
        kind?: 'dm' | 'dm-receipt' | 'room-history' | 'bot-state'
        message?: any
        fileTransfer?: unknown
        receipt?: any
        messages?: any[]
        roomId?: string
      }>(senderPeerId, envelope)

      const kind = envelope.kind || decoded.kind || (decoded.receipt ? 'dm-receipt' : 'dm')
      const remote = useGameStore.getState().remotePlayers[senderPeerId]
      if (kind === 'dm' && decoded.fileTransfer) {
        const route = this.getChatFileRoute(senderPeerId)
        if (route) {
          void chatFileTransfer.receive(route, decoded.fileTransfer, ({ message, roomId }) => {
            const current = useGameStore.getState()
            if (this.peer !== owner || !roomId || current.roomId !== roomId) return false
            if (message.recipientId) return this.resolveTargetPeerId(message.recipientId) === senderPeerId
            if (message.zoneId && current.localPlayer.currentZoneId !== message.zoneId) return false
            return this.isPeerEligibleForScope(senderPeerId, message.zoneId ? `zone:${message.zoneId}` : 'room')
          }).catch(() => {})
        }
        return
      }
      // Older peers can still send bot snapshots. Consume the message in the ratchet without applying it.
      if (kind === 'bot-state') return
      if (kind === 'room-history' && Array.isArray(decoded.messages)) {
        if (this.isHost) return
        const isHostSender = senderPeerId === useGameStore.getState().connectionHostId
        if (!isHostSender) return

        const validChannels = new Map(
          useChatStore
            .getState()
            .channels.filter(isRoomChannel)
            .map((c) => [c.id, c])
        )
        const validMessages: ChatMessage[] = []
        for (const rawMsg of decoded.messages.slice(0, 100)) {
          const parsed = chatMessageSchema.safeParse(rawMsg)
          if (!parsed.success) continue
          const chatMsg = parsed.data
          if (
            chatMsg.recipientId ||
            chatMsg.zoneId ||
            chatMsg.channelId === 'current-zone' ||
            chatMsg.channelId.startsWith('dm-')
          ) {
            continue
          }
          const ch = validChannels.get(chatMsg.channelId)
          if (!ch) continue
          if (chatMsg.botId || chatMsg.senderId.startsWith('bot:')) {
            const isValidBot =
              typeof chatMsg.botId === 'string' &&
              chatMsg.senderId === `bot:${chatMsg.botId}` &&
              ch.botId === chatMsg.botId
            if (!isValidBot) continue
          }
          validMessages.push({ ...chatMsg, encrypted: true })
        }
        if (validMessages.length > 0) {
          useChatStore.getState().mergeRoomHistory(validMessages)
        }
        return
      }
      if (kind === 'dm-receipt' && decoded.receipt) {
        const { senderId, senderName, recipientId, messageId, status, upToTimestamp } =
          decoded.receipt
        const validAuthor =
          senderId === senderPeerId ||
          (remote && (senderId === remote.id || senderId === remote.gameId))
        if (!validAuthor || !status) return
        const local = useGameStore.getState().localPlayer
        const isForMe =
          !recipientId ||
          recipientId === local.id ||
          (local.gameId && recipientId === local.gameId) ||
          recipientId === owner.id
        if (!isForMe) return
        const chatStore = useChatStore.getState()
        if (messageId) chatStore.updateMessageStatus(messageId, status)
        if (senderId) chatStore.updateMessagesStatusForPeer(senderId, status, upToTimestamp)
        if (senderName) chatStore.updateMessagesStatusForPeer(senderName, status, upToTimestamp)
        return
      }

      if (decoded.message) {
        let chatMsg = decoded.message
        const isFriendReply = Boolean(
          chatMsg?.friendRequest &&
            (chatMsg.friendRequest.status === 'accepted' ||
              chatMsg.friendRequest.status === 'declined')
        )
        const validAuthor =
          chatMsg.senderId === senderPeerId ||
          (remote && (chatMsg.senderId === remote.id || chatMsg.senderId === remote.gameId)) ||
          (isFriendReply &&
            (chatMsg.friendRequest?.toUserId === senderPeerId ||
              (remote &&
                (chatMsg.friendRequest?.toUserId === remote.id ||
                  chatMsg.friendRequest?.toUserId === remote.gameId))))
        if (!validAuthor) return

        if (chatMsg.encryptedAttachment) {
          const decryptedAtt = await decryptAttachment(
            chatMsg.encryptedAttachment as EncryptedAttachmentDescriptor
          )
          const { encryptedAttachment: _stripped, ...rest } = chatMsg
          chatMsg = { ...rest, attachment: decryptedAtt }
        }
        const validated = chatMessageSchema.safeParse(chatMsg)
        if (!validated.success) return
        useChatStore.getState().addMessage({ ...validated.data, encrypted: true })
      }
    } catch {
      useSecurityStore.getState().recordAlert({
        peerId: senderPeerId,
        reason: 'invalid_signature',
        message: `Falha ao verificar/descriptografar DM E2EE de ${senderPeerId}.`,
      })
    }
  }

  private async handleIncomingGroupEnvelope(
    senderPeerId: string,
    envelope: GroupCipherEnvelope
  ) {
    const owner = this.peer
    if (!owner || envelope.senderId !== senderPeerId) return
    const session = this.e2eeSessions.getSession(senderPeerId)
    if (!session) return

    if (envelope.scope.startsWith('zone:')) {
      const zoneId = envelope.scope.slice(5)
      const local = useGameStore.getState().localPlayer
      if (local.currentZoneId !== zoneId) return
      if (!useMapStore.getState().isPeerAuthorizedForZone(zoneId, local.id, local.name)) {
        return
      }
    }

    try {
      const decoded = await this.senderKeys.decryptGroupJson<{ message: any }>(
        envelope,
        session.remoteIdentityPub
      )
      if (!decoded?.message) return
      let chatMsg = decoded.message
      const remote = useGameStore.getState().remotePlayers[senderPeerId]
      const isHostSender = senderPeerId === useGameStore.getState().connectionHostId
      const isAuthorizedBotMessage =
        isHostSender &&
        typeof chatMsg.botId === 'string' &&
        chatMsg.senderId === `bot:${chatMsg.botId}` &&
        useChatStore.getState().channels.some((c) => c.id === chatMsg.channelId && c.botId === chatMsg.botId)
      const validAuthor =
        isAuthorizedBotMessage ||
        chatMsg.senderId === senderPeerId ||
        (remote && (chatMsg.senderId === remote.id || chatMsg.senderId === remote.gameId))
      if (!validAuthor) return

      if (chatMsg.encryptedAttachment) {
        const desc = chatMsg.encryptedAttachment as EncryptedAttachmentDescriptor
        if (envelope.attachmentDigest && desc.digestB64 !== envelope.attachmentDigest) {
          throw new Error('Encrypted attachment digest mismatch')
        }
        const decryptedAtt = await decryptAttachment(desc)
        const { encryptedAttachment: _stripped, ...rest } = chatMsg
        chatMsg = { ...rest, attachment: decryptedAtt }
      }

      if (envelope.scope.startsWith('zone:')) {
        chatMsg = {
          ...chatMsg,
          channelId: 'current-zone',
          zoneId: envelope.scope.slice(5),
        }
      }

      const validated = chatMessageSchema.safeParse(chatMsg)
      if (!validated.success) return
      useChatStore.getState().addMessage({ ...validated.data, encrypted: true })
    } catch {
      useSecurityStore.getState().recordAlert({
        peerId: senderPeerId,
        reason: 'invalid_signature',
        message: `Mensagem de grupo inválida ou adulterada rejeitada de ${senderPeerId}.`,
      })
    }
  }

  public handlePeerZoneChange(peerId: string, nextZoneId: string | null | undefined) {
    if (!this.lastPeerZones) {
      this.lastPeerZones = new Map()
    }
    const prevZoneId = this.lastPeerZones.get(peerId)
    if (prevZoneId === nextZoneId) return
    this.lastPeerZones.set(peerId, nextZoneId ?? null)
    if (prevZoneId) {
      this.senderKeys?.unmarkPeer(peerId)
      this.senderKeys?.clearRemotePeer(peerId, `zone:${prevZoneId}`)
      this.senderKeys?.rotateScope(`zone:${prevZoneId}`)
    }
  }

  public handleZoneLockToggled(zoneId: string) {
    if (!zoneId) return
    this.senderKeys?.rotateScope(`zone:${zoneId}`)
  }

  public shouldRejectPlaintextDowngrade(peerId: string, msg: NetworkMessage): boolean {
    if (msg.type !== 'CHAT_MESSAGE' && msg.type !== 'CHAT_MESSAGE_STATUS') return false
    if (!this.pairwiseRatchets) return false
    const msgSender = msg.type === 'CHAT_MESSAGE' ? msg.payload?.message?.senderId : undefined
    const isHostSource = !this.isHost && peerId === useGameStore.getState().connectionHostId
    if ((msgSender === 'sistema' || msgSender === 'system') && isHostSource) {
      return false
    }
    const authorId = msg.senderId || peerId
    const recipientId = msg.type === 'CHAT_MESSAGE' ? msg.payload.message.recipientId : msg.payload.recipientId
    if (this.isHost && authorId === peerId && recipientId) {
      const target = this.resolveTargetPeerId(recipientId)
      if (target && target !== peerId && this.isKnownLegacyPeer(target)) return false
    }
    const relayedFromLegacy = isHostSource && authorId !== peerId && this.isKnownLegacyPeer(authorId)
    const activeE2EE = this.pairwiseRatchets.hasSession(authorId) ||
      (!relayedFromLegacy && this.pairwiseRatchets.hasSession(peerId)) ||
      (useGameStore.getState().remotePlayers[authorId]?.e2eeVersion ?? 0) >= 1
    if (!activeE2EE) return false
    useSecurityStore.getState().recordAlert({
      peerId: authorId,
      reason: 'plaintext_downgrade',
      message: `Downgrade para texto plano bloqueado de ${authorId} durante sessão E2EE ativa.`,
    })
    return true
  }

  public ensurePeerE2EESession(targetPeerId: string, force = false) {
    if (!this.peer || this.isHost || !this.e2eeSessions) return
    if (
      !targetPeerId ||
      targetPeerId === this.peer.id ||
      targetPeerId.startsWith('dj-') ||
      targetPeerId === this.getRoomHostId()
    ) {
      return
    }
    if (!force && this.integrityFailedPeers?.has(targetPeerId)) return
    if (this.e2eeSessions.getSession(targetPeerId)) return
    if (force || this.peer.id < targetPeerId) {
      void this.initiatePeerToPeerHandshake(targetPeerId)
    }
  }

  private resolveTargetConnection(recipientId?: string, channelId?: string): DataConnection | undefined {
    if (recipientId) {
      const direct = this.connections.get(recipientId)
      if (direct?.open) return direct
    }
    const remotePlayers = useGameStore.getState().remotePlayers
    for (const [pid, player] of Object.entries(remotePlayers)) {
      const conn = this.connections.get(pid)
      if (!conn?.open) continue
      if (recipientId) {
        if (pid === recipientId || player.id === recipientId || player.gameId === recipientId) {
          return conn
        }
      } else if (channelId?.startsWith('dm-')) {
        if (
          channelId.includes(pid) ||
          (player.id && channelId.includes(player.id)) ||
          (player.gameId && channelId.includes(player.gameId))
        ) {
          return conn
        }
      }
    }
    return undefined
  }

  private sendToTargetPeer(targetPeerId: string, msg: NetworkMessage): boolean {
    const conn = this.connections.get(targetPeerId)
    if (!conn?.open) return false
    return this.sendToPeer(conn, msg)
  }

  private isKnownLegacyPeer(peerId: string): boolean {
    const { remotePlayers, friends, friendProfiles } = useGameStore.getState()
    const player = remotePlayers[peerId]
    if (!player || (player.e2eeVersion ?? 0) >= 1 || this.e2eeSessions?.getSession(peerId) ||
        this.pairwiseRatchets?.hasSession(peerId) || useSecurityStore.getState().peers[peerId]) return false
    const friendKey = findFriendKey(friends, friendProfiles, [peerId, player.gameId])
    return !friendKey || !friendProfiles[friendKey]?.identityKey
  }

  private sendLegacyRoomDm(peerId: string, message: NetworkMessage): boolean {
    if (this.isHost || this.connections.get(peerId)?.open) return this.sendToTargetPeer(peerId, message)
    const host = this.getHostPeerId()
    if (!host || !this.pairwiseRatchets?.hasSession(host)) return false
    const version = useGameStore.getState().remotePlayers[host]?.e2eeVersion ?? 0
    return version >= ROOM_E2EE_VERSION && this.sendToTargetPeer(host, message)
  }

  private queueRoomDm(peerId: string, message: Parameters<PeerManager['sendChatMessage']>[0]) {
    if (this.pendingRoomDms.has(message.id)) return
    const notify = useChatStore.getState().setRoomSendNotice
    if (this.pendingRoomDms.size >= 100) {
      notify(message.id, { text: 'Fila de mensagens privadas da sala cheia.', retry: true })
      return
    }
    notify(message.id, { text: 'Aguardando conexão segura com o destinatário na sala…', retry: false })
    const timer = setTimeout(() => {
      this.pendingRoomDms.delete(message.id)
      notify(message.id, { text: 'A conexão segura com o destinatário na sala não ficou pronta.', retry: true })
    }, 10_000)
    this.pendingRoomDms.set(message.id, { peerId, timer, send: () => this.sendChatMessage(message) })
    const conn = this.connections.get(peerId)
    if (conn?.open) void this.initiateE2EEHandshake(peerId, conn)
    else this.ensurePeerE2EESession(peerId, true)
  }

  private flushPendingRoomDms(peerId: string) {
    for (const [id, pending] of this.pendingRoomDms ?? []) {
      if (pending.peerId !== peerId) continue
      clearTimeout(pending.timer)
      this.pendingRoomDms.delete(id)
      pending.send()
    }
  }

  private cancelPendingRoomDms(peerId?: string) {
    for (const [id, pending] of this.pendingRoomDms ?? []) {
      if (peerId && pending.peerId !== peerId) continue
      clearTimeout(pending.timer)
      this.pendingRoomDms.delete(id)
      useChatStore.getState().setRoomSendNotice(id, { text: 'Conexão da sala encerrada antes do envio.', retry: true })
    }
  }

  private async sendRoomChatHistoryToPeer(peerId: string): Promise<void> {
    const owner = this.peer
    if (!this.isHost || !owner || !this.pairwiseRatchets?.hasSession(peerId)) return

    const { channels, messages } = useChatStore.getState()
    const validRoomChannelIds = new Set(channels.filter(isRoomChannel).map((c) => c.id))
    const eligible = messages
      .filter(
        (m) =>
          m.id !== 'welcome-msg' &&
          m.senderId !== 'system' &&
          !m.recipientId &&
          !m.zoneId &&
          m.channelId !== 'current-zone' &&
          !m.channelId.startsWith('dm-') &&
          validRoomChannelIds.has(m.channelId)
      )
      .sort((a, b) => a.timestamp - b.timestamp)
      .slice(-100)

    if (eligible.length === 0) return

    const prepared = eligible.map((m) => {
      if (m.attachment && m.attachment.dataUrl.length > 48_000) {
        const { attachment: _stripped, ...rest } = m
        return rest
      }
      return m
    })

    const batches: ChatMessage[][] = []
    let currentBatch: ChatMessage[] = []
    let currentBytes = 0

    for (const msg of prepared) {
      const msgBytes = JSON.stringify(msg).length
      if (currentBatch.length >= 20 || (currentBatch.length > 0 && currentBytes + msgBytes > 48_000)) {
        batches.push(currentBatch)
        currentBatch = []
        currentBytes = 0
      }
      currentBatch.push(msg)
      currentBytes += msgBytes
    }
    if (currentBatch.length > 0) batches.push(currentBatch)

    for (const batch of batches) {
      if (this.peer !== owner || !this.pairwiseRatchets?.hasSession(peerId)) return
      try {
        const envelope = await this.pairwiseRatchets.encryptJson(peerId, owner.id, peerId, {
          kind: 'room-history',
          messages: batch,
        })
        if (this.peer !== owner) return
        const netMsg: NetworkMessage = {
          type: 'E2EE_DIRECT_ENVELOPE',
          senderId: owner.id,
          payload: { ...envelope, kind: 'room-history' },
          timestamp: Date.now(),
        }
        this.sendUnicastViaTopology(peerId, netMsg)
      } catch {
        return
      }
    }
  }

  public sendChatMessage(message: any) {
    void this.sendChatMessageEncrypted(message).catch(() => {
      if (message?.id) useChatStore.getState().setRoomSendNotice(message.id, { text: 'Falha ao enviar pela sala.', retry: true })
    })
  }

  public getChatFileRoute(recipientId: string): ChatFileRoute | undefined {
    const owner = this.peer
    const peerId = this.resolveTargetPeerId(recipientId)
    if (!owner || !peerId || !this.pairwiseRatchets.hasSession(peerId)) return
    const nextHop = this.isHost || this.connections.get(peerId)?.open ? peerId : this.getHostPeerId()
    if (!nextHop || !this.connections.get(nextHop)?.open) return
    return {
      key: `room:${peerId}`,
      send: async (packet) => {
        if (this.peer !== owner) return false
        const envelope = await this.pairwiseRatchets.encryptJson(peerId, owner.id, peerId, { fileTransfer: packet })
        return this.peer === owner && this.sendUnicastViaTopology(peerId, {
          type: 'E2EE_DIRECT_ENVELOPE', senderId: owner.id,
          payload: { ...envelope, kind: 'dm' }, timestamp: Date.now(),
        })
      },
    }
  }

  private async sendChatMessageEncrypted(message: any) {
    const owner = this.peer
    if (!owner) return
    if (message?.senderId === 'sistema' || message?.senderId === 'system') {
      const msg: NetworkMessage = {
        type: 'CHAT_MESSAGE',
        senderId: owner.id,
        payload: { message },
        timestamp: Date.now(),
      }
      this.broadcast(msg)
      return
    }

    const isDm = Boolean(message?.recipientId) || Boolean(message?.channelId?.startsWith('dm-'))
    const notify = useChatStore.getState().setRoomSendNotice
    if (isDm) {
      const targetPeerId = this.resolveTargetPeerId(message.recipientId, message.channelId)
      if (targetPeerId && this.pairwiseRatchets?.hasSession(targetPeerId)) {
        let wireMessage: any = message
        if (message.attachment) {
          const encryptedAttachment = await encryptAttachment(message.attachment)
          const { attachment: _stripped, ...rest } = message
          wireMessage = { ...rest, encryptedAttachment }
        }
        const envelope = await this.pairwiseRatchets.encryptJson(
          targetPeerId,
          owner.id,
          targetPeerId,
          { kind: 'dm', message: wireMessage }
        )
        const netMsg: NetworkMessage = {
          type: 'E2EE_DIRECT_ENVELOPE',
          senderId: owner.id,
          payload: { ...envelope, kind: 'dm' },
          timestamp: Date.now(),
        }
        if (this.peer === owner && this.sendUnicastViaTopology(targetPeerId, netMsg)) notify(message.id)
        else notify(message.id, { text: 'A rota da mensagem privada na sala foi interrompida.', retry: true })
        return
      }
      if (!targetPeerId) return
      if (!this.isKnownLegacyPeer(targetPeerId)) {
        this.queueRoomDm(targetPeerId, message)
        return
      }
      const fallbackMsg: NetworkMessage = {
        type: 'CHAT_MESSAGE',
        senderId: owner.id,
        payload: { message },
        timestamp: Date.now(),
      }
      // Only an explicit recipient may use the compatibility route through the host.
      const sent = Boolean(message.recipientId && this.sendLegacyRoomDm(targetPeerId, fallbackMsg))
      notify(message.id, sent
        ? { text: 'Enviada pela sala em modo compatível, sem E2EE.', retry: false }
        : { text: 'A mensagem privada não pôde ser encaminhada pela sala.', retry: true })
      return
    }

    const isZone = message?.channelId === 'current-zone' || Boolean(message?.zoneId)
    const zoneId = isZone
      ? message.zoneId || useGameStore.getState().localPlayer.currentZoneId
      : undefined
    if (isZone && !zoneId) return
    const scope = zoneId ? `zone:${zoneId}` : 'room'

    const runGroup = async () => {
      if (this.peer !== owner) return
      const eligiblePeers = this.getEligiblePeersForScope(scope)
      const encryptedPeers = eligiblePeers.filter((pid) => this.pairwiseRatchets?.hasSession(pid))
      const unpairedPeers = eligiblePeers.filter((pid) => !this.pairwiseRatchets?.hasSession(pid))

      for (const pid of unpairedPeers) {
        this.ensurePeerE2EESession(pid, true)
      }

      if (encryptedPeers.length === 0) {
        if (eligiblePeers.length === 0) {
          notify(message.id)
          return
        }
        if (scope !== 'room' || !eligiblePeers.every(pid => this.isKnownLegacyPeer(pid))) {
          notify(message.id, { text: 'Nenhum destinatário da sala tem uma sessão segura pronta.', retry: true })
          return
        }
        this.broadcast({
          type: 'CHAT_MESSAGE',
          senderId: owner.id,
          payload: { message },
          timestamp: Date.now(),
        })
        notify(message.id, { text: 'Enviada em modo compatível, sem E2EE.', retry: false })
        return
      }

      const localIdentity = await this.ensureLocalIdentity()
      if (this.peer !== owner) return
      const epoch = this.senderKeys.getOrCreateOutbound(scope).epoch
      const recipients: string[] = []

      for (const pid of encryptedPeers) {
        if (!this.isPeerEligibleForScope(pid, scope)) continue
        if (this.senderKeys.needsDistribution(scope, pid)) {
          const dist = await this.senderKeys.exportDistribution(scope, owner.id, localIdentity)
          const distEnv = await this.pairwiseRatchets.encryptJson(pid, owner.id, pid, dist)
          const distMsg: NetworkMessage = {
            type: 'E2EE_KEY_DISTRIBUTION',
            senderId: owner.id,
            payload: {
              to: pid,
              scope,
              epoch: dist.epoch,
              envelope: distEnv,
            },
            timestamp: Date.now(),
          }
          if (this.peer !== owner) return
          if (dist.epoch !== epoch || this.senderKeys.getOrCreateOutbound(scope).epoch !== epoch) break
          if (!this.isPeerEligibleForScope(pid, scope) || !this.sendUnicastViaTopology(pid, distMsg)) continue
          this.senderKeys.markDistributed(scope, pid)
          if (zoneId) {
            this.lastPeerZones.set(pid, zoneId)
          }
        }
        recipients.push(pid)
      }
      if (recipients.length === 0 || this.senderKeys.getOrCreateOutbound(scope).epoch !== epoch) {
        notify(message.id, { text: 'Não foi possível distribuir a chave da mensagem.', retry: true })
        return
      }

      let wireMessage: any = zoneId ? { ...message, channelId: 'current-zone', zoneId } : message
      let attachmentDigest: string | undefined
      if (message.attachment) {
        const encryptedAttachment = await encryptAttachment(message.attachment)
        attachmentDigest = encryptedAttachment.digestB64
        const { attachment: _stripped, ...rest } = wireMessage
        wireMessage = { ...rest, encryptedAttachment }
      }

      const groupEnv = await this.senderKeys.encryptGroupJson(
        scope,
        owner.id,
        localIdentity,
        { message: wireMessage },
        attachmentDigest
      )
      if (this.peer !== owner) return
      if (groupEnv.epoch !== epoch || this.senderKeys.getOrCreateOutbound(scope).epoch !== epoch) {
        notify(message.id, { text: 'A chave do grupo mudou durante o envio.', retry: true })
        return
      }
      const netMsg: NetworkMessage = {
        type: 'E2EE_GROUP_ENVELOPE',
        senderId: owner.id,
        payload: groupEnv,
        timestamp: Date.now(),
      }
      if (this.peer !== owner) return
      let submitted = 0
      if (this.isHost) {
        for (const pid of recipients) {
          if (this.isPeerEligibleForScope(pid, scope) && this.sendToTargetPeer(pid, netMsg)) submitted++
        }
      } else {
        const hostPeerId = this.getHostPeerId()
        if (hostPeerId && this.sendToTargetPeer(hostPeerId, netMsg)) submitted = recipients.length
      }
      if (submitted < eligiblePeers.length) {
        notify(message.id, { text: `Envio seguro encaminhado para ${submitted} de ${eligiblePeers.length} participantes.`, retry: true })
      } else {
        notify(message.id)
      }
    }
    if (this.outboundScopeQueues) {
      await this.enqueueOutboundScope(scope, runGroup)
    } else {
      await runGroup()
    }
  }

  public sendRoomChannels(channels: RoomChannel[]) {
    if (!this.peer || !this.isHost) return
    const msg: NetworkMessage = {
      type: 'CHANNELS_SYNC',
      senderId: this.peer.id,
      payload: { channels },
      timestamp: Date.now(),
    }
    this.broadcast(msg)
  }

  public sendRoomDetails(conn?: DataConnection) {
    if (!this.peer || !this.isHost) return
    const state = useGameStore.getState()
    const msg: NetworkMessage = {
      type: 'ROOM_DETAILS_SYNC', senderId: this.peer.id, timestamp: Date.now(),
      payload: { roomName: state.roomName.slice(0, 256), roomDescription: state.roomDescription.slice(0, 2000), color: state.roomColor, picture: state.roomPicture },
    }
    if (conn) this.sendToPeer(conn, msg)
    else this.broadcast(msg)
  }

  public sendMessageStatus(
    recipientId?: string,
    channelId?: string,
    status: MessageDeliveryStatus = 'delivered',
    messageId?: string,
    upToTimestamp?: number
  ) {
    void this.sendMessageStatusEncrypted(recipientId, channelId, status, messageId, upToTimestamp)
  }

  private async sendMessageStatusEncrypted(
    recipientId?: string,
    channelId?: string,
    status: MessageDeliveryStatus = 'delivered',
    messageId?: string,
    upToTimestamp?: number
  ) {
    const owner = this.peer
    if (!owner) return
    const local = useGameStore.getState().localPlayer
    const receipt = {
      senderId: getPlayerUserId(local),
      senderName: local.name,
      recipientId,
      channelId,
      messageId,
      status,
      upToTimestamp: upToTimestamp || Date.now(),
      timestamp: Date.now(),
    }
    const isDm = Boolean(recipientId) || Boolean(channelId?.startsWith('dm-'))
    if (isDm) {
      const targetPeerId = this.resolveTargetPeerId(recipientId, channelId)
      if (targetPeerId && this.pairwiseRatchets?.hasSession(targetPeerId)) {
        const envelope = await this.pairwiseRatchets.encryptJson(
          targetPeerId,
          owner.id,
          targetPeerId,
          { kind: 'dm-receipt', receipt }
        )
        this.sendUnicastViaTopology(targetPeerId, {
          type: 'E2EE_DIRECT_ENVELOPE',
          senderId: owner.id,
          payload: { ...envelope, kind: 'dm-receipt' },
          timestamp: Date.now(),
        })
        return
      }
      if (!targetPeerId || !recipientId || !this.isKnownLegacyPeer(targetPeerId)) return
      const msg: NetworkMessage = {
        type: 'CHAT_MESSAGE_STATUS',
        senderId: owner.id,
        payload: receipt,
        timestamp: Date.now(),
      }
      this.sendLegacyRoomDm(targetPeerId, msg)
      return
    }
    if (this.hasAnyActiveRatchets()) return
    this.broadcast({
      type: 'CHAT_MESSAGE_STATUS',
      senderId: owner.id,
      payload: receipt,
      timestamp: Date.now(),
    })
  }

  public sendReaction(reaction: any) {
    if (!this.peer) return
    const msg: NetworkMessage = {
      type: 'REACTION',
      senderId: this.peer.id,
      payload: { reaction },
      timestamp: Date.now(),
    }
    this.broadcast(msg)
  }

  public sendRoomLockToggle(zoneId: string, isLocked: boolean, houseId?: string) {
    if (!this.isHost || !this.peer) return
    if (!isLocked && !houseId) this.roomKnocks.cancelZone(zoneId)
    this.handleZoneLockToggled(zoneId)
    this.broadcast({
      type: 'ROOM_LOCK_TOGGLE',
      senderId: this.peer.id,
      payload: { zoneId, isLocked, houseId },
      timestamp: Date.now(),
    })
  }

  public sendRoomKnockRequest(request: RoomKnockRequest) {
    const timer = this.outgoingKnocks.get(request.zoneId)
    if (timer) clearTimeout(timer)
    const room = this.roomCode
    this.outgoingKnocks.set(request.zoneId, setTimeout(() => {
      this.outgoingKnocks.delete(request.zoneId)
      const state = useGameStore.getState()
      if (this.roomCode === room && state.myKnockStatus[request.zoneId] === 'knocking') state.setMyKnockStatus(request.zoneId, 'idle')
    }, KNOCK_LIFETIME_MS))
    const senderId = this.peer ? this.peer.id : useGameStore.getState().localPlayer.id
    this.publishRoomControl({
      type: 'ROOM_KNOCK_REQUEST',
      senderId,
      payload: request,
      timestamp: Date.now(),
    })
  }

  public sendRoomKnockResponse(request: RoomKnockRequest, approved: boolean) {
    const senderId = this.peer ? this.peer.id : useGameStore.getState().localPlayer.id
    this.publishRoomControl({
      type: 'ROOM_KNOCK_RESPONSE',
      senderId,
      payload: { requestId: request.id, zoneId: request.zoneId, requesterId: request.requesterId, approved },
      timestamp: Date.now(),
    })
  }

  public getRoomControlFingerprint(peerId?: string): string | undefined {
    if (!peerId || peerId === this.peer?.id) return this.localIdentity?.fingerprint
    const connection = this.connections.get(peerId)
    if (connection?.open) return this.roomControlChannels.get(connection)?.session?.remoteFingerprint
    // Guests also establish end-to-end identity sessions through the host relay.
    if (!this.isHost && peerId !== this.getHostPeerId()) return this.e2eeSessions?.getSession(peerId)?.remoteFingerprint
  }

  public sendUserAudioIsolation(targetUserId: string, isSilenced: boolean) {
    const localPlayer = useGameStore.getState().localPlayer
    const senderId = this.peer ? this.peer.id : localPlayer.id
    const msg: NetworkMessage = {
      type: 'USER_AUDIO_ISOLATION',
      senderId,
      payload: {
        targetUserId,
        sourceUserId: localPlayer.id,
        sourceUserName: localPlayer.name,
        isSilenced,
      },
      timestamp: Date.now(),
    }
    this.broadcast(msg)
  }

  public sendAdminMuteParticipant(targetUserId: string, mute: boolean, targetUserName?: string, targetGameId?: string) {
    const localPlayer = useGameStore.getState().localPlayer
    const senderId = this.peer ? this.peer.id : localPlayer.id
    const msg: NetworkMessage = {
      type: 'ADMIN_MUTE_PARTICIPANT',
      senderId,
      payload: {
        targetUserId,
        targetGameId,
        targetUserName,
        mute,
        adminName: localPlayer.name,
      },
      timestamp: Date.now(),
    }
    this.publishRoomControl(msg)
  }

  public sendAdminDeafenParticipant(targetUserId: string, deafen: boolean, targetUserName?: string, targetGameId?: string) {
    const localPlayer = useGameStore.getState().localPlayer
    const senderId = this.peer ? this.peer.id : localPlayer.id
    const msg: NetworkMessage = {
      type: 'ADMIN_DEAFEN_PARTICIPANT',
      senderId,
      payload: {
        targetUserId,
        targetGameId,
        targetUserName,
        deafen,
        adminName: localPlayer.name,
      },
      timestamp: Date.now(),
    }
    this.publishRoomControl(msg)
  }

  public disconnect() {
    this.lanJoinGeneration++
    this.clearE2EEState()
    this.expectedHostFingerprint = null
    this.requireFreshHostProof = false
    this.allowedFailoverHostFingerprints = null
    this.failoverCandidates?.clear()
    this.failoverRosterVersion = 0
    this.failoverRosterHostFingerprint = null
    this.failoverRosterBroadcastSeq = 0
    this.acceptedHostTransfers?.clear()
    useSecurityStore.getState().clearRoomPeers()
    SuperPeerVoiceRelay.getInstance().reset()
    this.clearManualConnections()
    this.lanEndpoint = undefined
    this.roomHostId = null
    this.cancelHostTransfer()
    this.isIntentionalDisconnect = true
    this.cancelHostRecovery()
    if (this.isDjBotRunning()) {
      this.stopDjBot()
    }
    if (this.signalingReconnectTimer) {
      clearTimeout(this.signalingReconnectTimer)
      this.signalingReconnectTimer = null
    }
    this.signalingReconnectAttempts = 0
    this.stopHeartbeat()
    PublicRoomsService.getInstance().stopHosting()
    void PublishedRoomsService.getInstance().flushPendingMapSaves()
    PublishedRoomsService.getInstance().stopActiveSessionHeartbeat(true)

    if (this.peer && this.connections.size > 0) {
      const leaveMsg: NetworkMessage = {
        type: 'PLAYER_LEAVE',
        senderId: this.peer.id,
        payload: { peerId: this.peer.id },
        timestamp: Date.now(),
      }
      this.broadcast(leaveMsg)
    }

    this.peerLastSeen.clear()

    this.endAllZoneMediaCalls()

    this.connections.forEach((conn) => {
      try {
        conn.close()
      } catch (e) { }
    })
    this.connections.clear()

    if (this.peer) {
      try {
        this.peer.destroy()
      } catch (e) { }
      this.peer = null
    }

    DynamicBufferManager.getInstance().resetForNewCall()

    this.roomCode = null
    this.isHost = false

    const currentLocal = useGameStore.getState().localPlayer
    if (currentLocal.gameId) {
      useGameStore.getState().setLocalPlayer({ id: currentLocal.gameId })
    }

    useGameStore.getState().setConnected(false)
    useGameStore.getState().setConnectionStatus('disconnected')
    useGameStore.getState().setRoomSession('', false)
    useGameStore.getState().setSignalingTier('render')
    useGameStore.getState().clearRemotePlayers()
    useMediaStore.getState().clearAllPeerStreams()
    useChatStore.getState().resetRoomChannels()
  }
}
