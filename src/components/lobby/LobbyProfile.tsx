import React, { useEffect, useState } from 'react'
import { ChevronDown, ChevronUp, HeadphoneOff, Headphones, Mic, MicOff, Settings } from 'lucide-react'
import { MediaManager } from '../../media/MediaManager'
import { useGameStore } from '../../store/useGameStore'
import { useMediaStore } from '../../store/useMediaStore'
import { useProfileModalStore } from '../../store/useProfileModalStore'
import { STATUS_META } from '../../types/game'
import { PlayerAvatar } from '../common/PlayerAvatar'
import { Popover, PopoverContent, PopoverTrigger } from '../ui/Popover'
import { toDeviceOptions } from '../settings/deviceOptions'

const control = 'grid h-9 w-8 shrink-0 place-items-center rounded-lg hover:bg-lira-quiet/50 focus-visible:outline-lira-accent'
const selectClass = 'mt-1 block w-full truncate rounded-md bg-lira-surface p-2 text-xs text-lira-muted'

function VoiceOptions({ input = false }: { input?: boolean }) {
  const [open, setOpen] = useState(false)
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([])
  const [failed, setFailed] = useState(false)
  const selected = useMediaStore(s => input ? s.selectedAudioInput : s.selectedAudioOutput)
  const volume = useMediaStore(s => input ? s.inputVolume : s.outputVolume)
  const sensitivity = useMediaStore(s => s.sensitivityMode)
  const kind = input ? 'entrada' : 'saída'
  const options = toDeviceOptions(devices, input ? 'Microfone' : 'Fone', () => null)

  useEffect(() => {
    if (!open || !navigator.mediaDevices?.enumerateDevices) return
    const media = navigator.mediaDevices
    let active = true
    const refresh = async () => {
      try {
        const list = await media.enumerateDevices()
        if (active) setDevices(list.filter(d => d.deviceId && d.kind === (input ? 'audioinput' : 'audiooutput')))
      } catch {
        if (active) setFailed(true)
      }
    }
    void refresh()
    media.addEventListener?.('devicechange', refresh)
    return () => { active = false; media.removeEventListener?.('devicechange', refresh) }
  }, [open, input])

  const changeDevice = async (id: string) => {
    const state = useMediaStore.getState()
    setFailed(false)
    // Choosing a future microphone in the lobby must not start capture.
    if (input && !state.localStream) {
      state.setSelectedAudioInput(id)
      return
    }
    const manager = MediaManager.getInstance()
    const ok = await (input ? manager.changeAudioInput(id) : manager.changeAudioOutput(id))
    setFailed(!ok)
  }
  const changeVolume = (value: number) => {
    if (input) {
      useMediaStore.getState().setInputVolume(value)
      MediaManager.getInstance().updateInputVolume(value)
    } else useMediaStore.getState().setOutputVolume(value)
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger aria-label={`Opções de ${kind}`} title={`Opções de ${kind}`}
        className="grid h-9 w-5 shrink-0 place-items-center rounded-md text-lira-muted hover:bg-lira-quiet/50 data-[state=open]:bg-lira-quiet">
        {open ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
      </PopoverTrigger>
      <PopoverContent side="top" sideOffset={14} collisionPadding={8} aria-label={`Opções de ${kind}`}
        className="z-[90] max-h-[var(--radix-popover-content-available-height)] max-w-[95vw] space-y-4 overflow-y-auto border-solid p-4 text-sm shadow-xl">
        <label className="block">
          Dispositivo de {kind}
          <select aria-label={`Dispositivo de ${kind}`} value={selected} onChange={e => void changeDevice(e.target.value)} className={selectClass}>
            {options.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>
        </label>
        {failed && <p role="alert" className="text-xs text-lira-error">Não foi possível acessar o dispositivo.</p>}
        {input && <label className="block">
          Perfil de entrada
          <select aria-label="Perfil de entrada" value={sensitivity} className={selectClass} onChange={e => {
            const mode = e.target.value === 'manual' ? 'manual' : 'auto'
            const state = useMediaStore.getState()
            state.setSensitivityMode(mode)
            MediaManager.getInstance().updateSensitivity(mode, state.manualSensitivityThreshold)
          }}>
            <option value="auto">Sensibilidade automática</option>
            <option value="manual">Personalizado</option>
          </select>
        </label>}
        <label className="block border-y border-lira-quiet py-4">
          <span className="flex justify-between">Volume de {kind}<span className="text-xs text-lira-accent">{volume}%</span></span>
          <input type="range" aria-label={`Volume de ${kind}`} min={0} max={input ? 200 : 100} value={volume}
            className="mt-3 block w-full accent-lira-accent" onChange={e => changeVolume(e.target.valueAsNumber)} />
        </label>
        <button type="button" className="flex w-full items-center gap-2 hover:text-lira-accent" onClick={() => {
          setOpen(false)
          useMediaStore.getState().setSettingsModalOpen(true, 'devices')
        }}><Settings size={17} />Configurações de voz</button>
      </PopoverContent>
    </Popover>
  )
}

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
      <VoiceOptions input />
      <button type="button" className={control} aria-label={outputLabel} title={outputLabel} onClick={() => useMediaStore.getState().toggleDeafen()}>
        {deafened ? <HeadphoneOff className="text-lira-error" size={18} /> : <Headphones size={18} />}
      </button>
      <VoiceOptions />
      <button type="button" className={control} aria-label="Configurações" title="Configurações" onClick={() => useMediaStore.getState().setSettingsModalOpen(true)}>
        <Settings size={18} />
      </button>
    </div>
  )
}
