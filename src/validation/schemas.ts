import { z } from 'zod'
import type { Player, PublicRoomInfo, ReactionItem, RoomKnockRequest } from '../types/game'
import type { UserProfile } from '../types/profile'
import { MAX_CHAT_FILE_BYTES, type ChatMessage, type RoomChannel } from '../types/chat'
import type { MapData, StoredMapData, PlacedFurniture, PrivateZone, FloorType, WallType, HouseInteriorSpace, StoredHouseInteriorSpace } from '../types/map'
import { MISSING_FURNITURE_DEF_ID } from '../types/map'
import type { CustomAsset } from '../types/customAsset'
import type { PersistedAtlas } from '../assets/atlasFormat'
import type { AtlasChunk } from '../assets/atlasChunks'
import type { LibraryMessage } from '../assets/individualLibrarySync'
import type { ZoneJamSession, SharedSpotifyTrack, SpotifyDjState } from '../types/spotifyJam'
import type { SpotifyPlaybackCommand, SpotifyPlaybackResult } from '../types/spotifyPlayback'
import type { SpotifySearchResult, SpotifySearchTrack } from '../types/spotifySearch'
import type { SpotifyDjRequestResult } from '../types/spotifyDjRequests'
import { whiteboardOperationSchema } from '../collaboration/whiteboard'
import { gstreamerSignalSchema } from '../media/gstreamerProtocol'
import { isSpacePicture } from '../utils/spacePicture'

const finite = z.number().finite()
const id = z.string().min(1).max(512)
const text = z.string()
const object = z.object({}).passthrough()
// Domain schemas preserve optional fields owned by their existing specialized validators.
const domain = <T>(schema: z.ZodType): z.ZodType<T> => schema as z.ZodType<T>
const optionalFinite = finite.optional()
const optionalBool = z.boolean().optional()
const spacePicture = z.string().refine(isSpacePicture).nullable()

export const graphicsSettingsSchema = z.object({
  targetFps: optionalFinite, showFpsCounter: optionalBool, enableCulling: optionalBool,
  moveSpeed: optionalFinite, showNameTags: optionalBool,
  lightingEnabled: optionalBool, lightingMode: z.enum(['day', 'sunset', 'night', 'auto']).optional(),
})
export const audioSettingsSchema = z.object({
  selectedAudioInput: text.optional(), selectedAudioOutput: text.optional(), selectedVideoInput: text.optional(),
  inputVolume: optionalFinite, outputVolume: optionalFinite, manualSensitivityThreshold: optionalFinite,
  screenShareAudioVolume: optionalFinite, isNoiseSuppressionEnabled: optionalBool,
  echoCancellation: optionalBool, autoGainControl: optionalBool, duckingEnabled: optionalBool,
  screenShareIsolateCallAudio: optionalBool,
}).catchall(z.union([text, finite, z.boolean(), z.null(), z.array(finite), object]))
export const attachmentSchema = z.object({ id, name: text, size: finite.nonnegative(), type: text,
  dataUrl: text.startsWith('data:') }).passthrough()
export const chatFileOfferSchema = z.object({
  id: id.max(64), name: text.min(1).max(255), size: finite.int().positive().max(MAX_CHAT_FILE_BYTES), type: text.max(128),
})
const botImageUrlSchema = text
  .max(1024)
  .refine((value) => value.startsWith('https://') || value.startsWith('data:image/'), {
    message: 'Invalid bot image URL',
  })

const botEmbedSchema = z.object({
  title: text.max(256),
  description: text.max(4000).optional(),
  color: text.max(32).optional(),
  imageUrl: botImageUrlSchema.optional(),
  thumbnailUrl: botImageUrlSchema.optional(),
  footer: text.max(256).optional(),
  fields: z
    .array(
      z.object({
        name: text.max(128),
        value: text.max(1024),
        inline: optionalBool,
      })
    )
    .max(15)
    .optional(),
  actions: z
    .array(
      z.object({
        id: text.min(1).max(64),
        label: text.min(1).max(64),
        command: text.min(1).max(256),
        variant: z.enum(['primary', 'secondary']).optional(),
        autoSubmit: optionalBool,
      })
    )
    .max(6)
    .optional(),
})

const chatWireSchema = z.object({ id, senderId: id, senderName: text, channelId: id,
  content: text, timestamp: finite.nonnegative(), attachment: attachmentSchema.optional(),
  fileOffer: chatFileOfferSchema.optional(),
  recipientId: text.optional(), zoneId: text.optional(), encrypted: z.boolean().optional(),
  status: z.enum(['sent', 'delivered', 'read']).optional(),
  botId: text.max(64).optional(),
  botEmbed: botEmbedSchema.optional(),
  mentions: z.array(z.object({ kind: z.enum(['person', 'bot', 'pet']), id, name: text,
    start: finite.int().nonnegative(), end: finite.int().nonnegative() }))
    .transform((list) => list.filter((m): m is { kind: 'person' | 'bot'; id: string; name: string; start: number; end: number } => m.kind === 'person' || m.kind === 'bot')).optional(),
}).passthrough()
export const chatMessageSchema = domain<ChatMessage>(chatWireSchema)
export const publicRoomSchema = domain<PublicRoomInfo>(z.object({ id, code: id, name: text,
  hostId: id, hostName: text, playerCount: finite.int().nonnegative(), maxPlayers: finite.int().positive(),
  color: text, picture: spacePicture.optional(), createdAt: finite.default(0), lastHeartbeat: finite.default(0),
}).passthrough())
const directionSchema = z.enum(['up', 'down', 'left', 'right'])
const presenceStatusSchema = z.enum(['available', 'busy', 'focusing', 'away', 'invisible'])
const avatarEffectShapeSchema = z.enum([
  'flower', 'petal', 'star', 'sparkle', 'heart', 'flame', 'ember',
  'sunray', 'lightning', 'snowflake', 'leaf', 'bubble', 'music',
])
const customAvatarEffectSchema = z.object({
  id: z.string().min(1).max(128),
  name: z.string().min(1).max(64),
  kind: z.enum(['aura', 'steps']),
  shapes: z.array(avatarEffectShapeSchema).max(16),
  pixelMatrix: z.array(z.string().max(12)).max(12).optional(),
  color: text.max(32),
  motion: z.enum(['float', 'rise', 'fall', 'orbit', 'spark']),
  density: z.enum(['subtle', 'normal', 'intense']),
  groundCircle: optionalBool,
  groundCircleSize: optionalFinite,
}).passthrough()
const avatarAuraStyleSchema = z.enum([
  'none', 'floral_stars', 'fire', 'sunlight', 'hearts', 'stardust',
  'lightning', 'frost', 'nature', 'petals', 'bubbles', 'music', 'custom',
])
const avatarStepsStyleSchema = z.enum([
  'none', 'floral_stars', 'fire', 'sunlight', 'lightning', 'frost',
  'nature', 'petals', 'stars', 'hearts', 'bubbles', 'music', 'custom',
])
const avatarSchema = z.object({
  ...Object.fromEntries(['skinTone', 'skinColor', 'skinDetail', 'eyeType', 'eyeColor', 'hairStyle', 'hairColor', 'facialHair', 'facialHairColor', 'topType', 'shirtType', 'topColor', 'shirtColor', 'jacketType', 'jacketColor', 'bottomType', 'bottomColor', 'pantsColor', 'shoesType', 'shoesColor', 'hatType', 'hatColor', 'glassesType', 'glassesColor', 'accessory', 'accessoryColor', 'otherType', 'otherColor', 'customSkinUrl', 'customAvatarId'].map(key => [key, text.optional()])),
  pet: z.object({ type: z.enum(['none', 'dog', 'cat', 'meowth', 'slime', 'chick', 'custom']), name: text.optional(), color: text.optional(), customAssetId: text.optional(),
    directionalFrames: z.record(directionSchema, z.union([text, z.array(text)]).optional()).optional() }).optional(),
  aura: z.object({ style: avatarAuraStyleSchema, color: text.optional(), custom: customAvatarEffectSchema.optional(), groundCircle: optionalBool, groundCircleSize: optionalFinite }).optional(),
  steps: z.object({ style: avatarStepsStyleSchema, color: text.optional(), custom: customAvatarEffectSchema.optional() }).optional(),
  customComponents: z.record(text, z.union([text, z.record(directionSchema, z.union([text, z.array(text)]).optional())])).optional(),
}).passthrough()
export const userProfileSchema = domain<UserProfile>(z.object({
  handle: text.optional(),
  pronouns: text.optional(),
  bio: text.optional(),
  memberSince: optionalFinite,
  bannerPreset: text.optional(),
  bannerColor: text.optional(),
  bannerImage: text.optional(),
  themePrimary: text.optional(),
  themeAccent: text.optional(),
  avatarFrame: text.optional(),
  nameplate: text.optional(),
  nameplateColor: text.optional(),
  nameplateAccent: text.optional(),
  medals: z.array(text).optional(),
  games: z.array(text).optional(),
}).passthrough())

export const playerSchema = domain<Partial<Player>>(z.object({
  id: id.optional(), gameId: id.optional(), name: text.optional(), profilePicture: text.optional(),
  profile: userProfileSchema.optional(),
  x: optionalFinite, y: optionalFinite, targetX: optionalFinite, targetY: optionalFinite,
  direction: directionSchema.optional(), isMoving: optionalBool, seatedOn: text.nullable().optional(),
  activityAnimation: text.optional(), activityAnimationStartedAt: optionalFinite, activityAnimationManual: optionalBool,
  currentZoneId: text.nullable().optional(), currentHouseId: text.nullable().optional(), avatar: avatarSchema.optional(),
  status: presenceStatusSchema.optional(), statusText: text.optional(), statusEmoji: text.optional(),
  lastUpdated: optionalFinite, ping: optionalFinite, isHost: optionalBool,
  role: z.enum(['host', 'admin', 'member', 'guest', 'owner']).optional(),
  permissions: z.object({ canEditMap: optionalBool, canManageRoles: optionalBool, canMuteOthers: optionalBool, canKick: optionalBool }).optional(),
  isMuted: optionalBool, isMutedByAdmin: optionalBool, isDeafened: optionalBool, isCameraOff: optionalBool,
  isScreenSharing: optionalBool, liveOptIn: optionalBool, chatOnly: optionalBool,
  callState: z.enum(['idle', 'connecting', 'connected', 'reconnecting', 'failed']).optional(),
  spotifyActivity: z.object({ track: text, artist: text, isPlaying: z.boolean(), startedAt: optionalFinite }).optional(),
  isDjBot: optionalBool, djOwnerId: text.optional(), appVersion: text.optional(), minCompatibleVersion: text.optional(), isOutdated: optionalBool,
  identityKey: text.max(256).optional(), e2eeVersion: optionalFinite,
}).passthrough().transform(player => {
  // Older clients still send room ownership fields in their roster.
  delete player.isOwner
  if (player.role === 'owner') delete player.role
  return player
}))
const furnitureLightSchema = z.object({
  enabled: z.boolean(),
  color: text.max(32),
  radius: finite.min(20).max(600),
  intensity: finite.min(0).max(1.5),
  flicker: optionalBool,
}).passthrough()
const furnitureWireSchema = z.object({ id, defId: id, x: finite, y: finite, rotation: z.union([z.literal(0), z.literal(90), z.literal(180), z.literal(270)]).optional(), direction: directionSchema.optional(), tintColor: text.optional(), houseName: text.optional(), houseOwnerId: id.optional(), houseOwnerName: text.optional(), consumptionStage: finite.int().min(0).max(3).optional(), light: furnitureLightSchema.optional() }).passthrough()
const furniture = domain<PlacedFurniture>(furnitureWireSchema)
const identityFingerprint = z.string().regex(/^[a-f0-9]{64}$/)
const zoneWireSchema = z.object({ id, name: text, color: text.optional(), x: finite, y: finite, width: finite.positive(), height: finite.positive(), description: text.optional(), maxCapacity: optionalFinite, hasWalls: optionalBool, wallType: text.optional(), admins: z.array(id).optional(), moderatorIdentities: z.record(id, identityFingerprint).optional(), members: z.array(id).optional(), authorizedPeers: z.array(id).optional(), knockGrants: z.array(identityFingerprint).optional(), isLocked: optionalBool, allowKnock: optionalBool, welcomeMessage: text.optional() }).passthrough()
const zone = domain<PrivateZone>(zoneWireSchema)
const innerMapWireSchema = z.object({
  id, name: text, width: finite.positive(), height: finite.positive(),
  tileSize: finite.positive(), defaultFloor: text.optional(),
  floorRectangles: z.array(z.object({ x: finite, y: finite, width: finite.positive(), height: finite.positive(), floor: text })).optional(),
  floorOverrides: z.record(text, text).optional(),
  wallOverrides: z.record(text, text.nullable()).optional(),
  spawnPoint: z.object({ x: finite, y: finite }),
  furniture: z.array(furniture), zones: z.array(zone), floors: z.array(z.array(text)), walls: z.array(z.array(text.nullable())),
}).passthrough()
const houseInteriorWireSchema = innerMapWireSchema.omit({ id: true }).extend({
  houseId: id,
  defId: text,
  ownerId: id.optional(),
  ownerName: text.optional(),
  exitDoor: z.object({ x: finite, y: finite, width: finite.positive() }),
  accentColor: text.optional(),
})
const mapWireSchema = innerMapWireSchema.extend({
  houseInteriors: z.record(id, houseInteriorWireSchema).optional(),
})
export const mapSchema = domain<MapData>(mapWireSchema)
const storedZoneSchema = zoneWireSchema.extend({
  welcomeMessage: text.nullish().transform(message => message ?? undefined),
})
const storedFurnitureSchema = furnitureWireSchema.extend({
  defId: z.preprocess(value => {
    if (value == null || (typeof value === 'string' && value.trim() === '')) return MISSING_FURNITURE_DEF_ID
    return value
  }, id),
})
const storedHouseInteriorSchema = domain<StoredHouseInteriorSpace>(innerMapWireSchema.partial().omit({ id: true }).extend({
  houseId: id.optional(),
  defId: text.optional(),
  ownerId: id.optional(),
  ownerName: text.optional(),
  exitDoor: z.object({ x: finite, y: finite, width: finite.positive() }).optional(),
  accentColor: text.optional(),
  furniture: z.array(storedFurnitureSchema).optional(),
  zones: z.array(storedZoneSchema).optional(),
}))
export const storedMapSchema = domain<StoredMapData>(mapWireSchema.partial().extend({
  id: id.default('custom_map'),
  furniture: z.array(storedFurnitureSchema).optional(),
  zones: z.array(storedZoneSchema).optional(),
  houseInteriors: z.record(id, storedHouseInteriorSchema).optional(),
}))
export const savedSpaceSchema = z.object({ id: text.optional(), roomCode: text.optional(), name: text.optional(), description: text.optional(), color: text.optional(), picture: spacePicture.optional().catch(null), createdAt: optionalFinite, updatedAt: optionalFinite, mapData: storedMapSchema.optional(), channels: z.array(z.object({ id, name: text, description: text.optional(), botId: text.max(64).optional() })).optional(), isPublished: z.boolean().optional(), publishedOwnerKeyFp: text.optional(), publishedAt: optionalFinite, publishedRevision: optionalFinite }).passthrough()
const channel = domain<RoomChannel>(z.object({ id, name: text, description: text.optional(), botId: text.max(64).optional() }))
const optionalHouseId = { houseId: id.nullable().optional() }
const mapEdit = z.discriminatedUnion('action', [
  z.object({ action: z.literal('consume_furniture'), data: z.object({ mapId: id, id, expected: finite.int(), ...optionalHouseId }) }),
  z.object({ action: z.literal('set_floor'), data: z.object({ x: finite, y: finite, floor: domain<FloorType>(text), ...optionalHouseId }) }),
  z.object({ action: z.literal('paint_floor_in_zone'), data: z.object({ zoneId: id, floor: domain<FloorType>(text), ...optionalHouseId }) }),
  z.object({ action: z.literal('set_wall'), data: z.object({ x: finite, y: finite, wall: domain<WallType>(text).nullable(), ...optionalHouseId }) }),
  z.object({ action: z.literal('add_furniture'), data: z.object({ furniture, ...optionalHouseId }) }),
  z.object({ action: z.literal('remove_furniture'), data: z.object({ id: id.optional(), x: optionalFinite, y: optionalFinite, ...optionalHouseId }) }),
  z.object({ action: z.literal('add_zone'), data: z.object({ zone, ...optionalHouseId }) }),
  z.object({ action: z.literal('remove_zone'), data: z.object({ id, ...optionalHouseId }) }),
  z.object({ action: z.literal('update_zone'), data: z.object({ id, partial: domain<Partial<PrivateZone>>(zoneWireSchema.partial()).optional(), zone: zone.optional(), ...optionalHouseId }) }),
])
const atlas = domain<PersistedAtlas>(object)
const asset = domain<CustomAsset>(z.object({ id, name: text, type: text }).passthrough())
const sessionEnvelope = { zoneId: id, ownerId: id, startedAt: finite, requestId: id }
const djPayload = z.object({ ...sessionEnvelope, query: text.optional(), recipientId: id.optional(),
  track: domain<SpotifySearchTrack>(object).optional(), result: domain<SpotifySearchResult & SpotifyDjRequestResult & SpotifyPlaybackResult>(object).optional(),
  command: domain<SpotifyPlaybackCommand>(z.object({ action: z.enum(['shuffle', 'previous', 'playpause', 'next', 'repeat', 'seek']), fraction: optionalFinite })).optional(),
}).passthrough()
const boardBase = { roomId: id, schemaVersion: z.literal(2) }

export const e2eeHandshakeSchema = z.object({
  v: z.literal(1),
  to: id,
  from: id,
  phase: z.enum(['init', 'ack']),
  sessionNonce: z.string().min(8).max(128),
  peerNonce: z.string().min(8).max(128).optional(),
  identityPub: z.string().min(32).max(256),
  ephemeralPub: z.string().min(32).max(256),
  dtlsFingerprint: z.string().max(512).optional(),
  remoteDtlsFingerprint: z.string().max(512).optional(),
  timestamp: finite,
  signature: z.string().min(32).max(256),
})

export const senderKeyDistributionSchema = z.object({
  version: z.literal(1),
  senderId: id,
  scope: id,
  epoch: finite.int().positive(),
  seq: finite.int().nonnegative(),
  chainKeyB64: text,
  senderPubB64: z.string().min(32).max(256),
  signature: z.string().min(32).max(256),
})

export const directCipherEnvelopeSchema = z.object({
  version: z.literal(1),
  senderId: id,
  recipientId: id,
  seq: finite.int().nonnegative(),
  iv: text,
  ciphertext: text,
})

export const groupCipherEnvelopeSchema = z.object({
  version: z.literal(1),
  senderId: id,
  scope: id,
  epoch: finite.int().positive(),
  seq: finite.int().nonnegative(),
  iv: text,
  ciphertext: text,
  signature: z.string().min(32).max(256),
  attachmentDigest: text.optional(),
})

export const almLiveKeyDistributionSchema = z.object({
  version: z.literal(1),
  kind: z.literal('alm-live-key'),
  root: id,
  almEpoch: id,
  keyGeneration: finite.int().positive(),
  keyB64: text,
  saltB64: text,
  senderPubB64: z.string().min(32).max(256),
  signature: z.string().min(32).max(256),
})

const hostTransferDetails = z.object({
  id, targetPeerId: id, targetGameId: id,
  hostFingerprint: z.string().regex(/^[a-f0-9]{64}$/), targetFingerprint: z.string().regex(/^[a-f0-9]{64}$/),
  expiresAt: finite.int(),
  room: z.object({ roomName: z.string().max(256), roomDescription: z.string().max(2000), isPublic: z.boolean(),
    maxPlayers: finite.int().min(1).max(1000), color: z.string().max(32) }),
})
const p256Signature = z.string().regex(/^[A-Za-z0-9_-]{86}$/)

export const networkPayloadSchemas = {
  PLAYER_JOIN: z.object({ player: playerSchema }),
  PLAYER_UPDATE: z.object({ player: playerSchema }),
  PLAYER_MOVE: z.object({ x: finite, y: finite, direction: z.enum(['up', 'down', 'left', 'right']), isMoving: z.boolean() }),
  PLAYER_LEAVE: z.object({ peerId: id.optional() }),
  VERSION_INCOMPATIBLE: z.object({ minVersion: text.optional(), currentVersion: text.optional(), message: text.optional() }),
  MAP_SYNC: z.object({ mapData: mapSchema }), MAP_EDIT: mapEdit,
  CUSTOM_ASSETS_SYNC: z.object({ atlas: atlas.optional(), digest: text.optional(), chunk: domain<AtlasChunk>(object).optional(), customAssets: z.array(asset).optional(), categories: z.array(text).optional() }),
  CUSTOM_ASSET_ADD_OR_UPDATE: z.object({ atlas: atlas.optional(), digest: text.optional(), asset: asset.optional() }),
  CUSTOM_ASSET_DELETE: z.object({ id }), INDIVIDUAL_LIBRARY: domain<LibraryMessage>(z.object({ kind: z.enum(['hello', 'offer', 'request', 'image']), id }).passthrough()),
  CHAT_MESSAGE: z.object({ message: chatMessageSchema }),
  CHAT_MESSAGE_STATUS: z.object({ senderId: id.optional(), senderName: text.optional(), recipientId: text.optional(), messageId: id.optional(),
    channelId: text.optional(), status: z.enum(['sent', 'delivered', 'read']), upToTimestamp: optionalFinite, timestamp: optionalFinite }),
  CHANNELS_SYNC: z.object({ channels: z.array(channel).max(100) }),
  ROOM_DETAILS_SYNC: z.object({ roomName: z.string().trim().min(1).max(256), roomDescription: z.string().max(2000), color: z.string().regex(/^#[a-f0-9]{6}$/i), picture: spacePicture }),
  REACTION: z.object({ reaction: domain<ReactionItem>(z.object({ id, playerId: id, emoji: text, x: finite, y: finite, createdAt: finite }).passthrough()) }), REQUEST_MAP: object,
  HEARTBEAT: z.object({ requestIntroduction: z.boolean().optional() }).passthrough(),
  HEARTBEAT_ACK: z.object({ clientTimestamp: finite }),
  HOST_TRANSFER: z.discriminatedUnion('kind', [
    z.object({ kind: z.literal('availability'), id, available: z.boolean() }),
    z.object({
      kind: z.literal('failover-roster'),
      id,
      version: finite.int().nonnegative(),
      hostFingerprint: z.string().regex(/^[a-f0-9]{64}$/),
      candidates: z.array(z.object({ peerId: id, fingerprint: z.string().regex(/^[a-f0-9]{64}$/) })).max(200),
      signature: p256Signature,
    }),
    z.object({ kind: z.literal('request'), id, targetPeerId: id }),
    hostTransferDetails.extend({ kind: z.literal('proposal') }),
    hostTransferDetails.extend({ kind: z.enum(['authorized', 'prepare']), signature: p256Signature }),
    z.object({ kind: z.enum(['release', 'reject', 'confirm', 'ready', 'cancel', 'rejected']), id, message: text.optional() }),
  ]),
  PEER_UNREACHABLE_REPORT: z.object({ peerId: id }),
  ROOM_LOCK_TOGGLE: z.object({ zoneId: id, isLocked: z.boolean(), houseId: id.optional() }),
  ROOM_KNOCK_REQUEST: domain<RoomKnockRequest>(z.object({ id, zoneId: id, requesterId: id, timestamp: finite }).passthrough()),
  ROOM_KNOCK_RESPONSE: z.object({ requestId: id, zoneId: id, requesterId: id, approved: z.boolean() }),
  USER_AUDIO_ISOLATION: z.object({ targetUserId: text, sourceUserId: text, sourceUserName: text.optional(), isSilenced: z.boolean() }),
  ADMIN_MUTE_PARTICIPANT: z.object({ targetUserId: text.optional(), targetGameId: text.optional(), targetUserName: text.optional(), mute: z.boolean(), adminName: text.optional() }),
  ADMIN_DEAFEN_PARTICIPANT: z.object({ targetUserId: text.optional(), targetGameId: text.optional(), targetUserName: text.optional(), deafen: z.boolean(), adminName: text.optional() }),
  LIVE_VIEW: z.object({ to: id, watch: z.boolean(), h: finite.nonnegative().nullable() }), LIVE_ALM: z.object({ to: id }).passthrough(),
  LIVE_GSTREAMER: z.object({ to: id, signal: gstreamerSignalSchema }),
  SPOTIFY_JAM_SYNC: z.object({ zoneId: id.optional(), session: domain<ZoneJamSession>(object).nullable() }),
  SPOTIFY_TRACK_SHARE: z.object({ zoneId: id, track: domain<SharedSpotifyTrack>(object) }),
  SPOTIFY_DJ_STATUS: z.object({ zoneId: id, djState: domain<SpotifyDjState>(object).nullable() }),
  SPOTIFY_DJ_STOP: z.object({ zoneId: id, ownerId: id, startedAt: optionalFinite }),
  SPOTIFY_DJ_COMMAND: djPayload.extend({ startedAt: finite.optional() }),
  SPOTIFY_DJ_COMMAND_RESULT: z.object({ requestId: id, result: domain<SpotifyPlaybackResult>(z.object({ ok: z.boolean() }).passthrough()) }),
  SPOTIFY_DJ_REQUEST: djPayload, SPOTIFY_DJ_REQUEST_RESULT: djPayload.extend({ result: domain<SpotifyDjRequestResult>(z.object({ ok: z.boolean(), error: text.optional(), uncertain: optionalBool })).optional() }),
  SPOTIFY_DJ_SEARCH: djPayload, SPOTIFY_DJ_SEARCH_ACK: djPayload, SPOTIFY_DJ_SEARCH_RESULT: djPayload.extend({ result: domain<SpotifySearchResult>(object).optional() }),
  DJ_CALL_REQUEST: z.object({ listenerId: id }), VOICE_RELAY_CONTROL: z.object({ type: z.enum(['VOICE_RELAY_REQUEST', 'VOICE_RELAY_INSTRUCT_START', 'VOICE_RELAY_ACCEPT', 'VOICE_RELAY_STOP', 'VOICE_RELAY_INSTRUCT_STOP']), sourcePeer: id, targetPeer: id }),
  CALL_TTS: z.object({ id, zoneId: id, text: text.trim().min(1).max(2000) }),
  BED_INTERACTION: z.object({ action: z.enum(['invite', 'accept', 'decline', 'cancel', 'finish']), furnitureId: text.optional(),
    session: z.object({ id, roomId: id, furnitureId: id, initiatorId: id, targetId: id, createdAt: finite, stage: z.enum(['invited', 'active']).optional(), acceptedAt: optionalFinite }).optional(),
  }).passthrough(),
  WHITEBOARD_OP: z.object({ ...boardBase, operation: whiteboardOperationSchema }),
  WHITEBOARD_REQUEST: z.object({ ...boardBase, fileIds: z.array(id).max(1000).optional() }),
  WHITEBOARD_STATE: z.object({ ...boardBase, to: id, operations: z.array(whiteboardOperationSchema).max(16), complete: optionalBool }),
  WHITEBOARD_POINTER: z.object({ ...boardBase, point: z.object({ x: finite, y: finite }).nullable(), seq: finite.int().nonnegative() }),
  E2EE_HANDSHAKE: e2eeHandshakeSchema,
  E2EE_KEY_DISTRIBUTION: z.object({
    to: id,
    scope: id,
    epoch: finite.int().positive(),
    envelope: directCipherEnvelopeSchema,
  }).passthrough(),
  E2EE_DIRECT_ENVELOPE: directCipherEnvelopeSchema.extend({
    kind: z.enum(['dm', 'dm-receipt', 'room-history', 'bot-state']).optional(),
  }),
  E2EE_GROUP_ENVELOPE: groupCipherEnvelopeSchema,
  E2EE_CALL_SIGNAL: z.object({
    to: id,
    connectionId: id,
    dtlsFingerprint: text,
    signature: text,
    timestamp: finite,
    kind: z.enum(['main', 'live-voice']).optional(),
  }).passthrough(),
} as const

export const roomControlProofSchema = z.object({ sequence: finite.int().positive(), signature: z.string().regex(/^[A-Za-z0-9_-]{86}$/) })

export type ValidatedNetworkMessage = { [K in keyof typeof networkPayloadSchemas]: {
  type: K; senderId: string; timestamp: number; payload: z.output<(typeof networkPayloadSchemas)[K]>
  roomControlProof?: z.output<typeof roomControlProofSchema>
} }[keyof typeof networkPayloadSchemas]

const envelopeSchema = z.object({ type: text, senderId: id, timestamp: finite, payload: z.unknown(), roomControlProof: roomControlProofSchema.optional() })
export function parseNetworkMessage(raw: unknown): ValidatedNetworkMessage | null {
  const envelope = envelopeSchema.safeParse(raw)
  if (!envelope.success || !Object.prototype.hasOwnProperty.call(networkPayloadSchemas, envelope.data.type)) return null
  const type = envelope.data.type as keyof typeof networkPayloadSchemas
  const payload = networkPayloadSchemas[type].safeParse(envelope.data.payload)
  return payload.success ? { ...envelope.data, type, payload: payload.data } as ValidatedNetworkMessage : null
}

export const hubMessageSchema = z.object({ type: z.enum(['ANNOUNCE_ROOM', 'UNREGISTER_ROOM', 'QUERY_ROOMS', 'HEARTBEAT']),
  roomId: id.optional(), roomInfo: publicRoomSchema.optional(), timestamp: finite.default(0),
  signature: z.object({
    publicKey: z.string().regex(/^[A-Za-z0-9_-]{87}$/), value: z.string().regex(/^[A-Za-z0-9_-]{86}$/),
    avatarHash: z.string().regex(/^[a-f0-9]{64}$/).optional(),
    pictureValue: z.string().regex(/^[A-Za-z0-9_-]{86}$/).optional(),
  }).optional(),
})
const presenceFields = {
  userId: id, gameId: text.optional(), name: text, profilePicture: text.optional(), avatar: avatarSchema.optional(),
  profile: userProfileSchema.optional(),
  status: presenceStatusSchema.optional(), statusText: text.optional(), statusEmoji: text.optional(),
  roomCode: text.nullable().optional(), roomName: text.nullable().optional(), inRoom: z.boolean(), lastHeartbeat: finite,
}
export const userPresenceSchema = z.object(presenceFields)
const receiptSchema = z.object({ receiptId: text.optional(), senderId: id, senderName: text.optional(), recipientId: id,
  recipientName: text.optional(), channelId: text.optional(), messageId: text.optional(), messageIds: z.array(id).optional(),
  status: z.enum(['sent', 'delivered', 'read']), timestamp: finite, upToTimestamp: optionalFinite })
export const presenceMessageSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('PRESENCE_HEARTBEAT'), presence: userPresenceSchema, timestamp: finite.default(0) }),
  z.object({ type: z.literal('PRESENCE_OFFLINE'), userId: id, timestamp: finite.default(0) }),
  z.object({ type: z.literal('DIRECT_MESSAGE'), message: chatMessageSchema, timestamp: finite.default(0) }),
  z.object({ type: z.literal('MESSAGE_STATUS'), statusReceipt: receiptSchema, timestamp: finite.default(0) }),
])
export const friendPacketSchema = z.discriminatedUnion('t', [
  z.object({ t: z.literal('ping') }), z.object({ t: z.literal('bye') }),
  z.object({ t: z.literal('presence'), presence: userPresenceSchema.partial().nullable() }),
  z.object({ t: z.literal('dm'), message: chatWireSchema.partial().required({ id: true }) }),
  z.object({ t: z.literal('receipt'), receipt: receiptSchema.partial().required({ status: true }) }),
  z.object({ t: z.literal('e2ee-hello'), payload: e2eeHandshakeSchema }),
  z.object({
    t: z.literal('e2ee'),
    payload: z.object({
      kind: z.enum(['dm', 'receipt', 'room-entry']),
      envelope: directCipherEnvelopeSchema,
    }),
  }),
])
