import { utf8Bytes } from '../crypto/primitives'
import type { NetworkMessage } from '../types/p2p'

type TransferPayload = NetworkMessage<'HOST_TRANSFER'>['payload']
export type SignedTransferPlan = Extract<TransferPayload, { kind: 'proposal' | 'authorized' | 'prepare' }>
export type FailoverRosterPayload = Extract<TransferPayload, { kind: 'failover-roster' }>
export type FailoverRosterCandidate = FailoverRosterPayload['candidates'][number]

export function hostTransferBytes(roomCode: string, plan: SignedTransferPlan) {
  const { room } = plan
  return utf8Bytes(JSON.stringify([
    'lira-host-transfer-v1', roomCode, plan.id, plan.hostFingerprint, plan.targetPeerId,
    plan.targetGameId, plan.targetFingerprint, plan.expiresAt, room.roomName, room.roomDescription,
    room.isPublic, room.maxPlayers, room.color,
  ]))
}

export function failoverRosterBytes(
  roomCode: string,
  roster: Pick<FailoverRosterPayload, 'version' | 'hostFingerprint' | 'candidates'>,
) {
  return utf8Bytes(JSON.stringify([
    'lira-failover-roster-v1',
    roomCode,
    roster.version,
    roster.hostFingerprint,
    roster.candidates.map(candidate => [candidate.peerId, candidate.fingerprint]),
  ]))
}
