import type { PrivateZone } from '../types/map'

export function canManageRoom({ roomId, isHost }: { roomId: string | null; isHost: boolean }): boolean {
  return !!roomId && isHost
}

/**
 * Quem pode salvar as configurações/permissões de uma zona (C8): o host em
 * sala conectada, ou quem edita o próprio espaço local/offline (sem sala).
 * É a mesma condição do `canSave` do RoomSettingsModal — a visibilidade do
 * escudo segue esta função para não mostrar painel que não salva.
 */
export function canManageZoneSettings(
  { roomId, connectionHostId, isHost }:
  { roomId: string | null; connectionHostId: string | null; isHost: boolean },
): boolean {
  return !(roomId || connectionHostId) || isHost
}

export function canModerateZone(
  isHost: boolean,
  zone?: Pick<PrivateZone, 'moderatorIdentities'>,
  fingerprint?: string,
): boolean {
  return isHost || !!fingerprint && Object.values(zone?.moderatorIdentities ?? {}).includes(fingerprint)
}
