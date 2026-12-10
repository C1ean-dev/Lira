import type { PrivateZone } from '../types/map'

export function canManageRoom({ roomId, isHost }: { roomId: string | null; isHost: boolean }): boolean {
  return !!roomId && isHost
}

export function canModerateZone(
  isHost: boolean,
  zone?: Pick<PrivateZone, 'moderatorIdentities'>,
  fingerprint?: string,
): boolean {
  return isHost || !!fingerprint && Object.values(zone?.moderatorIdentities ?? {}).includes(fingerprint)
}
