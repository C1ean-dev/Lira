import type { UserProfile } from './profile'

export type Direction = 'up' | 'down' | 'left' | 'right'
export type AvatarActivityAnimation = 'yawn' | 'sleep' | (string & {})

export type PresenceStatus = 'available' | 'busy' | 'focusing' | 'away' | 'invisible'

export interface StatusMeta {
  label: string
  moonPhase: string
  moonEmoji: string
  dotColor: string
  hexColor: string
  bgColor: string
}

export const STATUS_META: Record<PresenceStatus, StatusMeta> = {
  available: {
    label: 'Disponível',
    moonPhase: 'Terra',
    moonEmoji: '🌍',
    dotColor: 'bg-emerald-400',
    hexColor: '#34d399',
    bgColor: '#142e22',
  },
  focusing: {
    label: 'Em foco',
    moonPhase: 'Lua e silêncio',
    moonEmoji: '🌙',
    dotColor: 'bg-purple-400',
    hexColor: '#c084fc',
    bgColor: '#251a3a',
  },
  away: {
    label: 'Ausente',
    moonPhase: 'Lua dourada',
    moonEmoji: '🌕',
    dotColor: 'bg-amber-400',
    hexColor: '#fbbf24',
    bgColor: '#352914',
  },
  busy: {
    label: 'Ocupado',
    moonPhase: 'Marte',
    moonEmoji: '🪐',
    dotColor: 'bg-rose-500',
    hexColor: '#ef4444',
    bgColor: '#35151b',
  },
  invisible: {
    label: 'Invisível',
    moonPhase: 'Aparecer offline',
    moonEmoji: '🌑',
    dotColor: 'bg-slate-400',
    hexColor: '#94a3b8',
    bgColor: '#1e293b',
  },
}

export const STATUS_OPTIONS: {
  value: PresenceStatus
  label: string
  moonPhase: string
  moonEmoji: string
  dotColor: string
  hexColor: string
  bgColor: string
}[] = (
  Object.entries(STATUS_META) as [PresenceStatus, StatusMeta][]
).map(([value, meta]) => ({
  value,
  label: meta.label,
  moonPhase: meta.moonPhase,
  moonEmoji: meta.moonEmoji,
  dotColor: meta.dotColor,
  hexColor: meta.hexColor,
  bgColor: meta.bgColor,
}))

export interface PresenceInfo {
  status: PresenceStatus
  statusText: string
  statusEmoji: string
}

export function sanitizePresence(
  presence?: {
    status?: PresenceStatus
    statusText?: string
    statusEmoji?: string
  } | null,
  options?: { allowManualAway?: boolean }
): PresenceInfo {
  const isAutoAfk =
    presence?.statusText === 'Ausente (AFK)' || presence?.statusEmoji === '💤'
  const isAllowedStatus =
    presence?.status &&
    (options?.allowManualAway
      ? !isAutoAfk
      : presence.status !== 'away')

  const status = isAllowedStatus && presence?.status ? presence.status : 'available'
  const statusText =
    presence?.statusText && presence.statusText !== 'Ausente (AFK)' ? presence.statusText : 'Disponível'
  const statusEmoji = presence?.statusEmoji && presence.statusEmoji !== '💤' ? presence.statusEmoji : ''

  return { status, statusText, statusEmoji }
}

export type SkinDetailType = 'smooth' | 'vitiligo1' | 'vitiligo2' | 'freckles' | 'blush'
export type EyeType = 'normal' | 'anime' | 'focused' | 'happy' | 'wink' | 'closed'
export type HairStyleType = 'none' | 'bald' | 'messy' | 'anime' | 'long_bangs' | 'short_wavy' | 'curly_afro' | 'twin_tails' | 'ponytail' | 'bob' | 'buzz' | 'short' | 'spiky' | 'long' | 'curly'
export type FacialHairType = 'none' | 'full_beard' | 'mustache' | 'goatee' | 'stubble'
export type TopType = 'none' | 'kimono' | 'yukata' | 'tshirt' | 'sweater' | 'dress_shirt' | 'hoodie' | 'suit' | 'tank'
export type JacketType = 'none' | 'hoodie_open' | 'cardigan' | 'blazer' | 'denim'
export type BottomType = 'none' | 'kimono_skirt' | 'jeans' | 'sweatpants' | 'skirt' | 'shorts'
export type ShoesType = 'none' | 'sneakers' | 'boots' | 'loafers' | 'sandals'
export type HatType = 'none' | 'ribbon_bow' | 'cap_forward' | 'cap_backward' | 'beanie' | 'headband'
export type GlassesType = 'none' | 'round' | 'square' | 'sunglasses' | 'wireframe' | 'glasses'
export type OtherType = 'none' | 'headphones' | 'mask' | 'badge' | 'default' | (string & {})

export type AvatarComponentSlot =
  | 'hair'
  | 'top'
  | 'jacket'
  | 'bottom'
  | 'shoes'
  | 'hat'
  | 'glasses'
  | 'other'
  | 'facialHair'
  | 'eyes'
  | 'skin'
  | 'pet'

export type PetType = 'none' | 'dog' | 'cat' | 'meowth' | 'slime' | 'chick' | 'custom'

export type AvatarEffectShape =
  | 'flower'
  | 'petal'
  | 'star'
  | 'sparkle'
  | 'heart'
  | 'flame'
  | 'ember'
  | 'sunray'
  | 'lightning'
  | 'snowflake'
  | 'leaf'
  | 'bubble'
  | 'music'

export type AvatarEffectMotion = 'float' | 'rise' | 'fall' | 'orbit' | 'spark'
export type AvatarEffectDensity = 'subtle' | 'normal' | 'intense'

export interface CustomAvatarEffectSpec {
  id: string
  name: string
  kind: 'aura' | 'steps'
  shapes: AvatarEffectShape[]
  /** Optional custom pixel art matrix ('0' transparent, '1' primary, '2' accent, '3' outline). */
  pixelMatrix?: string[]
  color: string
  motion: AvatarEffectMotion
  density: AvatarEffectDensity
  /** Whether to render a glowing magic circle on the ground under the avatar (aura only). */
  groundCircle?: boolean
  /** Diameter (width in world px, 24..128) of the ground circle (aura only). */
  groundCircleSize?: number
}

export type AvatarAuraStyle =
  | 'none'
  | 'floral_stars'
  | 'fire'
  | 'sunlight'
  | 'hearts'
  | 'stardust'
  | 'lightning'
  | 'frost'
  | 'nature'
  | 'petals'
  | 'bubbles'
  | 'music'
  | 'custom'

export type AvatarStepsStyle =
  | 'none'
  | 'floral_stars'
  | 'fire'
  | 'sunlight'
  | 'lightning'
  | 'frost'
  | 'nature'
  | 'petals'
  | 'stars'
  | 'hearts'
  | 'bubbles'
  | 'music'
  | 'custom'

export interface AvatarAuraConfig {
  style: AvatarAuraStyle
  color?: string
  custom?: CustomAvatarEffectSpec
  groundCircle?: boolean
  groundCircleSize?: number
}

export interface AvatarStepsConfig {
  style: AvatarStepsStyle
  color?: string
  custom?: CustomAvatarEffectSpec
}

export interface PetConfig {
  type: PetType
  name?: string
  color?: string
  customAssetId?: string
  directionalFrames?: Partial<Record<Direction, string | string[]>>
}

export interface AvatarConfig {
  pet?: PetConfig
  aura?: AvatarAuraConfig
  steps?: AvatarStepsConfig

  customSkinUrl?: string
  customAvatarId?: string
  customComponents?: Partial<Record<AvatarComponentSlot, string | Partial<Record<Direction, string | string[]>>>>

  skinTone: string
  skinColor?: string
  skinDetail: SkinDetailType
  eyeType?: EyeType
  eyeColor?: string

  hairStyle: HairStyleType
  hairColor: string

  facialHair: FacialHairType
  facialHairColor: string

  topType: TopType
  shirtType?: string
  topColor: string
  shirtColor?: string

  jacketType: JacketType
  jacketColor: string

  bottomType: BottomType
  bottomColor: string
  pantsColor?: string

  shoesType: ShoesType
  shoesColor: string

  hatType: HatType
  hatColor: string

  glassesType: GlassesType
  glassesColor: string
  accessory?: string
  accessoryColor?: string

  otherType: OtherType
  otherColor: string
}

export type UserRole = 'host' | 'admin' | 'member' | 'guest'

export interface PlayerPermissions {
  canEditMap?: boolean
  canManageRoles?: boolean
  canMuteOthers?: boolean
  canKick?: boolean
}

export interface Player {
  id: string
  gameId?: string
  name: string
  profilePicture?: string
  profile?: UserProfile
  x: number
  y: number
  targetX?: number
  targetY?: number
  direction: Direction
  isMoving: boolean
  seatedOn?: string | null
  activityAnimation?: AvatarActivityAnimation | 'none'
  activityAnimationStartedAt?: number
  /** Local choice takes priority over inactivity until stopped or walking. */
  activityAnimationManual?: boolean
  avatar: AvatarConfig
  status: PresenceStatus
  statusText?: string
  statusEmoji?: string
  currentZoneId?: string | null
  currentHouseId?: string | null
  /** Connected to room channels, without an avatar or a proximity call. */
  chatOnly?: boolean
  lastUpdated: number
  isHost?: boolean
  ping?: number
  role?: UserRole
  permissions?: PlayerPermissions
  isMuted?: boolean
  isMutedByAdmin?: boolean
  isDeafened?: boolean
  isCameraOff?: boolean
  isScreenSharing?: boolean
  liveOptIn?: boolean
  callState?: 'idle' | 'connecting' | 'connected' | 'reconnecting' | 'failed'
  spotifyActivity?: {
    track: string
    artist: string
    isPlaying: boolean
    startedAt?: number
  }
  isDjBot?: boolean
  djOwnerId?: string
  appVersion?: string
  minCompatibleVersion?: string
  isOutdated?: boolean
  identityKey?: string
  e2eeVersion?: number
}

export type ConnectionStatus = 'connected' | 'connecting' | 'reconnecting' | 'disconnected'

export interface ReactionItem {
  id: string
  playerId: string
  emoji: string
  x: number
  y: number
  createdAt: number
}

export interface PublicSpaceInfo {
  id: string
  name: string
  description: string
  onlineCount: number
  code: string
  color: string
  tags: string[]
  isOfficial?: boolean
}

export interface PublicRoomInfo {
  id: string
  code: string
  name: string
  description?: string
  picture?: string | null
  hostId: string
  hostName: string
  hostAvatar?: AvatarConfig
  hostColor?: string
  playerCount: number
  maxPlayers: number
  color: string
  createdAt: number
  lastHeartbeat: number
  zonesCount?: number
  furnitureCount?: number
  isOfficial?: boolean
  announcementId?: string
  hostKeyFp?: string
  isServerPublished?: boolean
  ownerKeyFp?: string
  ownerName?: string
  revision?: number
  mapUpdatedAt?: number
}

export interface RoomKnockRequest {
  id: string
  zoneId: string
  zoneName: string
  requesterId: string
  requesterName: string
  requesterProfilePicture?: string
  requesterAvatar?: AvatarConfig
  timestamp: number
}

export type KnockStatus = 'idle' | 'knocking' | 'approved' | 'denied'

export interface FriendProfile {
  id: string
  name: string
  profilePicture?: string
  avatar?: AvatarConfig
  profile?: UserProfile
  gameId?: string
  actualUserId?: string
  status?: PresenceStatus
  statusText?: string
  lastSeen?: number
  friendSince?: number
  lastRoomCode?: string
  lastRoomName?: string
  isOnline?: boolean
  identityKey?: string
  identityKeyFingerprint?: string
  identityKeyVerified?: boolean
}
