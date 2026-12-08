import type { LocalIdentity } from '../crypto/identityStore'
import { computeKeyFingerprint, importIdentityPublicKey, signData, utf8Bytes, verifySignature } from '../crypto/primitives'
import type { NetworkMessage } from '../types/p2p'

type TransferPayload = NetworkMessage<'HOST_TRANSFER'>['payload']
export type RoomOwnerProof = Omit<Extract<TransferPayload, { kind: 'owner' }>, 'id'>
export type SignedTransferPlan = Extract<TransferPayload, { kind: 'proposal' | 'authorized' | 'prepare' }>
export type FailoverRosterPayload = Extract<TransferPayload, { kind: 'failover-roster' }>
export type FailoverRosterCandidate = FailoverRosterPayload['candidates'][number]

function ownerBytes(roomCode: string, publicKey: string) {
  return utf8Bytes(JSON.stringify(['lira-room-owner-v1', roomCode, publicKey]))
}

export async function createRoomOwnerProof(roomCode: string, identity: LocalIdentity): Promise<RoomOwnerProof> {
  const publicKey = identity.publicKeyB64
  return { kind: 'owner', publicKey, signature: await signData(identity.privateKey, ownerBytes(roomCode, publicKey)) }
}

export async function verifyRoomOwnerProof(roomCode: string, proof: RoomOwnerProof, ownerKeyFp: string): Promise<boolean> {
  try {
    if (await computeKeyFingerprint(proof.publicKey) !== ownerKeyFp) return false
    const key = await importIdentityPublicKey(proof.publicKey)
    return await verifySignature(key, proof.signature, ownerBytes(roomCode, proof.publicKey))
  } catch {
    return false
  }
}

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
