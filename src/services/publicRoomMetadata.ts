import type { PublicRoomInfo } from '../types/game'
import type { LocalIdentity } from '../crypto/identityStore'
import { computeKeyFingerprint, importIdentityPublicKey, sha256, signData, toHex, utf8Bytes, verifySignature } from '../crypto/primitives'

export function publicRoomMetadata(room: PublicRoomInfo): Omit<PublicRoomInfo, 'hostAvatar' | 'hostKeyFp'> {
  return {
    id: room.id, code: room.code, name: room.name, description: room.description,
    hostId: room.hostId, hostName: room.hostName, hostColor: room.hostColor,
    playerCount: room.playerCount, maxPlayers: room.maxPlayers, color: room.color,
    createdAt: room.createdAt, lastHeartbeat: room.lastHeartbeat,
    zonesCount: room.zonesCount, isOfficial: room.isOfficial, announcementId: room.announcementId,
    ...(room.picture !== undefined ? { picture: room.picture } : {}),
  }
}

export interface RoomAnnouncementSignature {
  publicKey: string
  value: string
  avatarHash?: string
  pictureValue?: string
}

interface RoomAnnouncement {
  type: string
  timestamp: number
  roomId?: string
  roomInfo?: PublicRoomInfo
  signature?: RoomAnnouncementSignature
}

function announcementBytes(event: RoomAnnouncement, avatarHash?: string) {
  const metadata = event.roomInfo ? publicRoomMetadata(event.roomInfo) : null
  // Keep the original signature valid for clients that do not support room pictures.
  if (metadata) delete metadata.picture
  return utf8Bytes(JSON.stringify(['lira:room-announcement:v1', event.type, event.timestamp, event.roomId ?? null,
    metadata, avatarHash ?? null]))
}

const pictureBytes = (value: string, picture: string | null) => utf8Bytes(JSON.stringify(['lira:room-picture:v1', value, picture]))

async function hashAvatar(avatarJson?: string) {
  return avatarJson === undefined ? undefined : toHex(await sha256(utf8Bytes(avatarJson)))
}

export async function signRoomAnnouncement(event: RoomAnnouncement, identity: LocalIdentity,
  avatarJson = JSON.stringify(event.roomInfo?.hostAvatar)): Promise<RoomAnnouncementSignature> {
  const avatarHash = await hashAvatar(avatarJson)
  const value = await signData(identity.privateKey, announcementBytes(event, avatarHash))
  const picture = event.roomInfo?.picture
  return { publicKey: identity.publicKeyB64, value, avatarHash,
    ...(picture !== undefined ? { pictureValue: await signData(identity.privateKey, pictureBytes(value, picture)) } : {}) }
}

export async function verifyRoomAnnouncement(event: RoomAnnouncement): Promise<string | null> {
  const signature = event.signature
  if (!signature) return null
  try {
    const key = await importIdentityPublicKey(signature.publicKey)
    if (!await verifySignature(key, signature.value, announcementBytes(event, signature.avatarHash))) return null
    if (event.roomInfo?.hostAvatar !== undefined && await hashAvatar(JSON.stringify(event.roomInfo.hostAvatar)) !== signature.avatarHash) return null
    if (event.roomInfo?.picture !== undefined && (!signature.pictureValue || !await verifySignature(key, signature.pictureValue, pictureBytes(signature.value, event.roomInfo.picture)))) return null
    return await computeKeyFingerprint(signature.publicKey)
  } catch {
    return null
  }
}
