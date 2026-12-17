import React, { useEffect, useRef, useState } from 'react'
import { ChevronDown, ChevronUp, Radio, Settings, Square } from 'lucide-react'
import { MediaManager } from '../../media/MediaManager'
import { useMediaStore } from '../../store/useMediaStore'
import { Popover, PopoverContent, PopoverTrigger } from '../ui/Popover'
import { toDeviceOptions } from '../settings/deviceOptions'

const defaultTriggerClass =
  'grid h-9 w-5 shrink-0 place-items-center rounded-md text-lira-muted hover:bg-lira-quiet/50 data-[state=open]:bg-lira-quiet'
const selectClass = 'mt-1 block w-full truncate rounded-md bg-lira-surface p-2 text-xs text-lira-muted'

interface VoiceOptionsMenuProps {
  input?: boolean
  triggerClassName?: string
  sideOffset?: number
}

export const VoiceOptionsMenu: React.FC<VoiceOptionsMenuProps> = ({
  input = false,
  triggerClassName = defaultTriggerClass,
  sideOffset = 14,
}) => {
  const [open, setOpen] = useState(false)
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([])
  const [failed, setFailed] = useState(false)
  const [isTogglingTest, setIsTogglingTest] = useState(false)
  const startedTestRef = useRef(false)
  const selected = useMediaStore(s => input ? s.selectedAudioInput : s.selectedAudioOutput)
  const volume = useMediaStore(s => input ? s.inputVolume : s.outputVolume)
  const isTestingMic = useMediaStore(s => s.isTestingMic)
  const localAudioLevel = useMediaStore(s => s.localAudioLevel)
  const isGateOpen = useMediaStore(s => s.isGateOpen)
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

  const stopTestIfStartedHere = () => {
    if (!input || !startedTestRef.current) return
    startedTestRef.current = false
    if (useMediaStore.getState().isTestingMic) {
      void MediaManager.getInstance().setTestMic(false)
    }
  }

  useEffect(() => () => stopTestIfStartedHere(), [])

  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen) stopTestIfStartedHere()
    setOpen(nextOpen)
  }

  const handleToggleMicTest = async () => {
    if (isTogglingTest) return
    const nextTesting = !isTestingMic
    setIsTogglingTest(true)
    setFailed(false)
    try {
      startedTestRef.current = nextTesting
      await MediaManager.getInstance().setTestMic(nextTesting)
    } catch {
      startedTestRef.current = false
      setFailed(true)
    } finally {
      setIsTogglingTest(false)
    }
  }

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
    } else {
      useMediaStore.getState().setOutputVolume(value)
    }
  }

  return (
    <Popover open={open} onOpenChange={handleOpenChange}>
      <PopoverTrigger
        data-no-drag="true"
        aria-label={`Opções de ${kind}`}
        title={`Opções de ${kind}`}
        className={triggerClassName}
      >
        {open ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
      </PopoverTrigger>
      <PopoverContent
        side="top"
        sideOffset={sideOffset}
        collisionPadding={8}
        aria-label={`Opções de ${kind}`}
        className="z-[90] max-h-[var(--radix-popover-content-available-height)] max-w-[95vw] space-y-4 overflow-y-auto border-solid p-4 text-sm shadow-xl"
      >
        <label className="block">
          Dispositivo de {kind}
          <select
            aria-label={`Dispositivo de ${kind}`}
            value={selected}
            onChange={e => void changeDevice(e.target.value)}
            className={selectClass}
          >
            {options.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>
        </label>
        {failed && <p role="alert" className="text-xs text-lira-error">Não foi possível acessar o dispositivo.</p>}
        {input && (
          <div className="space-y-2">
            <span className="block">Testar microfone</span>
            <button
              type="button"
              disabled={isTogglingTest}
              aria-pressed={isTestingMic}
              onClick={() => void handleToggleMicTest()}
              className={`flex w-full items-center justify-center gap-2 rounded-md border px-3 py-2 text-xs font-semibold transition-colors disabled:opacity-60 ${
                isTestingMic
                  ? 'border-lira-error/50 bg-lira-error/15 text-lira-error hover:bg-lira-error/25'
                  : 'border-lira-rule bg-lira-surface text-lira-ink hover:border-lira-accent hover:text-lira-accent'
              }`}
            >
              {isTestingMic ? (
                <>
                  <Square className="h-3.5 w-3.5 shrink-0 fill-current" />
                  <span>Parar teste</span>
                </>
              ) : (
                <>
                  <Radio className="h-3.5 w-3.5 shrink-0" />
                  <span>Testar microfone</span>
                </>
              )}
            </button>
            {isTestingMic && (
              <div className="space-y-1.5">
                <div className="h-2 w-full overflow-hidden rounded-full border border-lira-quiet bg-lira-ground p-0.5">
                  <div
                    className={`h-full rounded-full transition-all duration-75 ${
                      isGateOpen ? 'bg-lira-online' : 'bg-lira-accent/70'
                    }`}
                    style={{ width: `${Math.min(100, Math.max(0, localAudioLevel * 100))}%` }}
                  />
                </div>
                <p className="text-[11px] leading-snug text-lira-muted">
                  Microfone silenciado na chamada durante o teste.
                </p>
              </div>
            )}
          </div>
        )}
        <label className="block border-y border-lira-quiet py-4">
          <span className="flex justify-between">
            Volume de {kind}
            <span className="text-xs text-lira-accent">{volume}%</span>
          </span>
          <input
            type="range"
            aria-label={`Volume de ${kind}`}
            min={0}
            max={input ? 200 : 100}
            value={volume}
            className="mt-3 block w-full accent-lira-accent"
            onChange={e => changeVolume(e.target.valueAsNumber)}
          />
        </label>
        <button
          type="button"
          className="flex w-full items-center gap-2 hover:text-lira-accent"
          onClick={() => {
            stopTestIfStartedHere()
            setOpen(false)
            useMediaStore.getState().setSettingsModalOpen(true, 'devices')
          }}
        >
          <Settings size={17} />
          Configurações de voz
        </button>
      </PopoverContent>
    </Popover>
  )
}
