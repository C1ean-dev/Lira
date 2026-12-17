import React from 'react'
import { HeadphoneOff, Headphones, Mic, MicOff, Settings } from 'lucide-react'
import { useGameStore } from '../../store/useGameStore'
import { useMediaStore } from '../../store/useMediaStore'
import { useProfileModalStore } from '../../store/useProfileModalStore'
import { STATUS_META } from '../../types/game'
import { PlayerAvatar } from '../common/PlayerAvatar'
import { VoiceOptionsMenu } from '../common/VoiceOptionsMenu'

const control = 'grid h-9 w-8 shrink-0 place-items-center rounded-lg hover:bg-lira-quiet/50 focus-visible:outline-lira-accent'

export function LobbyProfile() {
  const player = useGameStore(s => s.localPlayer)
  const muted = useMediaStore(s => s.isMuted)
  const deafened = useMediaStore(s => s.isDeafened)
  const micLabel = muted ? 'Ativar microfone' : 'Silenciar microfone'
  const outputLabel = deafened ? 'Ativar saída' : 'Silenciar saída'
  return (
    <div className="flex items-center gap-0.5 bg-lira-surface p-2">
      <button type="button" className="mr-1 flex min-w-0 flex-1 items-center gap-2 rounded-lg p-1 text-left hover:bg-lira-quiet/40"
        aria-label={`Editar perfil de ${player.name || 'Você'}`} title="Editar perfil"
        onClick={() => useProfileModalStore.getState().openLocalProfile('edit')}>
        <PlayerAvatar player={player} showStatus className="rounded-full" />
        <span className="min-w-0">
          <span className="block truncate text-xs font-bold">{player.name || 'Seu perfil'}</span>
          <span className="mt-1 block truncate text-[10px] text-lira-muted">{player.statusText || STATUS_META[player.status || 'available']?.label}</span>
        </span>
      </button>
      <button type="button" className={control} aria-label={micLabel} title={micLabel} onClick={() => useMediaStore.getState().toggleMute()}>
        {muted ? <MicOff className="text-lira-error" size={18} /> : <Mic size={18} />}
      </button>
      <VoiceOptionsMenu input />
      <button type="button" className={control} aria-label={outputLabel} title={outputLabel} onClick={() => useMediaStore.getState().toggleDeafen()}>
        {deafened ? <HeadphoneOff className="text-lira-error" size={18} /> : <Headphones size={18} />}
      </button>
      <VoiceOptionsMenu />
      <button type="button" className={control} aria-label="Configurações" title="Configurações" onClick={() => useMediaStore.getState().setSettingsModalOpen(true)}>
        <Settings size={18} />
      </button>
    </div>
  )
}
