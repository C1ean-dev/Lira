import { importIdentityPublicKey, signData, toBase64Url, utf8Bytes, verifySignature } from '../crypto/primitives'
import type { EstablishedE2EESession } from '../crypto/sessionManager'
import { useSecurityStore } from '../store/useSecurityStore'
import type { RoomKnockRequest } from '../types/game'
import type { NetworkMessage, NetworkMessageType } from '../types/p2p'
import { roomControlProofSchema } from '../validation/schemas'
import { diagLog } from '../utils/diagnosticLogger'
import { omitUndefinedFields } from './wireData'

const protectedTypes = new Set<NetworkMessageType>([
  'ROOM_LOCK_TOGGLE', 'ROOM_KNOCK_REQUEST', 'ROOM_KNOCK_RESPONSE',
  'ADMIN_MUTE_PARTICIPANT', 'ADMIN_DEAFEN_PARTICIPANT', 'MAP_SYNC', 'MAP_EDIT', 'HOST_TRANSFER',
])

export function isRoomControl(type: NetworkMessageType): boolean {
  return protectedTypes.has(type)
}

function signingBytes(roomCode: string, connectionId: string, signer: string, recipient: string, session: EstablishedE2EESession,
  msg: NetworkMessage, sequence: number) {
  return utf8Bytes(JSON.stringify([
    'lira-room-control-v1', roomCode, connectionId, signer, recipient, toBase64Url(session.rootKey),
    sequence, msg.type, msg.senderId, msg.timestamp, msg.payload,
  ], (_key, value) => {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return value
    return Object.fromEntries(Object.keys(value).sort().map(key => [key, value[key]]))
  }))
}

export class RoomControlChannel {
  session?: EstablishedE2EESession
  readonly pending: NetworkMessage[] = []
  outbound = Promise.resolve()
  private sent = 0
  private received = 0

  constructor(private readonly connectionId = '') {}

  async sign(roomCode: string, signer: string, recipient: string, privateKey: CryptoKey, msg: NetworkMessage) {
    const session = this.session!
    const sequence = ++this.sent
    const packet = omitUndefinedFields(msg)
    const signature = await signData(privateKey, signingBytes(roomCode, this.connectionId, signer, recipient, session, packet, sequence))
    return { ...packet, roomControlProof: { sequence, signature } }
  }

  async verify(roomCode: string, signer: string, recipient: string, msg: NetworkMessage): Promise<boolean> {
    const session = this.session
    const proof = msg.roomControlProof
    if (!session || !proof || proof.sequence <= this.received) return false
    const key = await importIdentityPublicKey(session.remoteIdentityPub)
    if (!await verifySignature(key, proof.signature, signingBytes(roomCode, this.connectionId, signer, recipient, session, msg, proof.sequence))) return false
    this.received = proof.sequence
    return true
  }
}

export const KNOCK_LIFETIME_MS = 120_000

export type KnockAnswerStatus = 'ok' | 'not_found' | 'already_answered' | 'expired' | 'mismatch'

export class RoomKnocks {
  private requests = new Map<string, { request: RoomKnockRequest; fingerprint?: string; expiresAt: number; answered: boolean }>()

  add(request: RoomKnockRequest, fingerprint?: string): boolean {
    const now = Date.now()
    for (const [id, entry] of this.requests) if (entry.expiresAt <= now) this.requests.delete(id)
    if (this.requests.has(request.id) || this.requests.size >= 1024) return false
    for (const entry of this.requests.values()) {
      if (entry.request.zoneId === request.zoneId && entry.request.requesterId === request.requesterId) entry.answered = true
    }
    this.requests.set(request.id, { request, fingerprint, expiresAt: now + KNOCK_LIFETIME_MS, answered: false })
    return true
  }

  answerStatus(
    { requestId, zoneId, requesterId }: NetworkMessage<'ROOM_KNOCK_RESPONSE'>['payload'],
    fingerprint?: string
  ): KnockAnswerStatus {
    const entry = this.requests.get(requestId)
    if (!entry) return 'not_found'
    if (entry.answered) return 'already_answered'
    if (entry.expiresAt <= Date.now()) return 'expired'
    if (entry.request.zoneId !== zoneId || entry.request.requesterId !== requesterId || entry.fingerprint !== fingerprint) {
      return 'mismatch'
    }
    entry.answered = true
    return 'ok'
  }

  answer(payload: NetworkMessage<'ROOM_KNOCK_RESPONSE'>['payload'], fingerprint?: string): boolean {
    return this.answerStatus(payload, fingerprint) === 'ok'
  }

  cancelZone(zoneId: string) {
    for (const entry of this.requests.values()) if (entry.request.zoneId === zoneId) entry.answered = true
  }

  cancelRequester(peerId: string) {
    for (const entry of this.requests.values()) if (entry.request.requesterId === peerId) entry.answered = true
  }
}

export interface VerifiedRoomControl {
  knocks: RoomKnocks
  fingerprint: string
  requesterFingerprint?: (peerId: string) => string | undefined
  local?: boolean
  roomOwner?: boolean
}

export type KnockRejectReason =
  | 'missing_signature'
  | 'invalid_signature'
  | 'missing_e2ee_session'
  | 'untrusted_transport'
  | 'sender_mismatch'
  | 'requester_mismatch'
  | 'unverified_context'
  | 'invalid_zone_state'
  | 'replay_detected'
  | 'unauthorized_moderator'
  | 'unbound_knock_response'

export function isKnockMessage(
  msg: NetworkMessage
): msg is NetworkMessage<'ROOM_KNOCK_REQUEST' | 'ROOM_KNOCK_RESPONSE'> {
  return msg.type === 'ROOM_KNOCK_REQUEST' || msg.type === 'ROOM_KNOCK_RESPONSE'
}

export function recordRejectedKnockAttempt(params: {
  peerId: string
  messageType: 'ROOM_KNOCK_REQUEST' | 'ROOM_KNOCK_RESPONSE'
  reason: KnockRejectReason
  detail: string
  zoneId?: string
  requesterId?: string
  requestId?: string
}) {
  const peerId = params.peerId || 'unknown'
  diagLog('p2p', 'knock.rejected', {
    peerId,
    messageType: params.messageType,
    reason: params.reason,
    zoneId: params.zoneId,
    requesterId: params.requesterId,
    requestId: params.requestId,
  })
  console.warn(`[P2P Knock] Rejeitado ${params.messageType} de ${peerId} (${params.reason}): ${params.detail}`)
  const security = useSecurityStore.getState()
  security.recordKnockRejection({
    peerId,
    messageType: params.messageType,
    reason: params.reason,
    zoneId: params.zoneId,
    requesterId: params.requesterId,
    requestId: params.requestId,
  })
  security.recordAlert({
    peerId,
    reason: 'knock_auth_rejected',
    message: `Mensagem ${params.messageType} rejeitada de ${peerId}: ${params.detail}`,
  })
}

export function recordMalformedKnockAttempt(raw: unknown, peerId: string) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return
  const record = raw as Record<string, unknown>
  const messageType = record.type
  if (messageType !== 'ROOM_KNOCK_REQUEST' && messageType !== 'ROOM_KNOCK_RESPONSE') return

  const payload =
    record.payload && typeof record.payload === 'object' && !Array.isArray(record.payload)
      ? (record.payload as Record<string, unknown>)
      : undefined
  const zoneId = typeof payload?.zoneId === 'string' ? payload.zoneId : undefined
  const requesterId = typeof payload?.requesterId === 'string' ? payload.requesterId : undefined
  const requestId =
    messageType === 'ROOM_KNOCK_REQUEST'
      ? (typeof payload?.id === 'string' ? payload.id : undefined)
      : (typeof payload?.requestId === 'string' ? payload.requestId : undefined)

  const hasProof = 'roomControlProof' in record && record.roomControlProof !== undefined
  const proofValid = hasProof && roomControlProofSchema.safeParse(record.roomControlProof).success
  const reason: KnockRejectReason = !hasProof
    ? 'missing_signature'
    : !proofValid
      ? 'invalid_signature'
      : 'unverified_context'
  const detail = !hasProof
    ? 'Mensagem de knock malformada e sem assinatura E2EE (roomControlProof).'
    : !proofValid
      ? 'Prova criptográfica (roomControlProof) malformada na mensagem de knock.'
      : 'Envelope ou payload de knock malformado.'

  recordRejectedKnockAttempt({
    peerId,
    messageType,
    reason,
    detail,
    zoneId,
    requesterId,
    requestId,
  })
}
