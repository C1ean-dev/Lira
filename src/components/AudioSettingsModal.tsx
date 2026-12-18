import React, { useState, useEffect } from 'react'
import { X, Sliders, Mic, Sparkles, Monitor, Bug, Wrench, UserRound } from 'lucide-react'
import { useMediaStore } from '../store/useMediaStore'
import { MediaManager } from '../media/MediaManager'
import { ExportLogsButton } from './ExportLogsButton'
import { ReportIssueModal } from './ReportIssueModal'
import { AudioDeviceInfo } from '../types/audio'
import { AudioDevicesTab } from './settings/AudioDevicesTab'
import { AdvancedAudioTab } from './settings/AdvancedAudioTab'
import { SystemSettingsTab } from './settings/SystemSettingsTab'
import { MaintenanceTab } from './settings/MaintenanceTab'
import { AccountSettingsTab } from './settings/AccountSettingsTab'
import { useAccountSync } from '../services/accountSync'
import { Dialog, DialogContent, DialogDescription, DialogTitle, Tabs, TabsContent, TabsList, TabsTrigger } from './ui'

const settingsTabs = [
  { value: 'devices', label: 'Áudio & Câmera', Icon: Mic },
  { value: 'advanced', label: 'Anti-Eco & DSP', Icon: Sparkles },
  { value: 'system', label: 'Sistema & Inicialização', Icon: Monitor },
  { value: 'maintenance', label: 'Manutenção', Icon: Wrench },
  { value: 'account', label: 'Conta', Icon: UserRound },
]

export const AudioSettingsModal: React.FC = () => {
  const isSettingsModalOpen = useMediaStore((s) => s.isSettingsModalOpen)
  const focusAudioDevices = useMediaStore((s) => s.focusAudioDevices)
  const setSettingsModalOpen = useMediaStore((s) => s.setSettingsModalOpen)
  const isTestingMic = useMediaStore((s) => s.isTestingMic)
  const accountSyncStatus = useAccountSync().status

  const [inputDevices, setInputDevices] = useState<AudioDeviceInfo[]>([])
  const [outputDevices, setOutputDevices] = useState<AudioDeviceInfo[]>([])
  const [videoDevices, setVideoDevices] = useState<AudioDeviceInfo[]>([])
  const [activeTab, setActiveTab] = useState('devices')
  const [isPlayingTestSound, setIsPlayingTestSound] = useState(false)
  const [isReportIssueOpen, setIsReportIssueOpen] = useState(false)
  const wasSettingsOpenRef = React.useRef(isSettingsModalOpen)

  React.useLayoutEffect(() => {
    if (isSettingsModalOpen && focusAudioDevices) setActiveTab('devices')
  }, [isSettingsModalOpen, focusAudioDevices])

  const refreshDevices = async () => {
    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.enumerateDevices) return

      const devices = await navigator.mediaDevices.enumerateDevices()

      const inputs: AudioDeviceInfo[] = devices
        .filter((d) => d.kind === 'audioinput')
        .map((d, idx) => ({
          deviceId: d.deviceId,
          label: d.label || `Microfone ${idx + 1}`,
          groupId: d.groupId,
        }))

      const outputs: AudioDeviceInfo[] = devices
        .filter((d) => d.kind === 'audiooutput')
        .map((d, idx) => ({
          deviceId: d.deviceId,
          label: d.label || `Alto-Falante/Fone ${idx + 1}`,
          groupId: d.groupId,
        }))

      const videos: AudioDeviceInfo[] = devices
        .filter((d) => d.kind === 'videoinput')
        .map((d, idx) => ({
          deviceId: d.deviceId,
          label: d.label || `Câmera ${idx + 1}`,
          groupId: d.groupId,
        }))

      setInputDevices(inputs)
      setOutputDevices(outputs)
      setVideoDevices(videos)
    } catch (err) {
      console.warn('Could not enumerate audio/video devices:', err)
    }
  }

  useEffect(() => {
    if (isSettingsModalOpen) {
      refreshDevices()
      const handler = () => refreshDevices()
      window.addEventListener('lira:devices-changed', handler)
      if (navigator.mediaDevices && navigator.mediaDevices.addEventListener) {
        navigator.mediaDevices.addEventListener('devicechange', handler)
      }
      return () => {
        window.removeEventListener('lira:devices-changed', handler)
        if (navigator.mediaDevices && navigator.mediaDevices.removeEventListener) {
          navigator.mediaDevices.removeEventListener('devicechange', handler)
        }
      }
    } else if (wasSettingsOpenRef.current) {
      if (isTestingMic) {
        MediaManager.getInstance().setTestMic(false)
      }
    }
    wasSettingsOpenRef.current = isSettingsModalOpen
  }, [isSettingsModalOpen, isTestingMic])

  if (!isSettingsModalOpen) return null

  const handleClose = () => {
    if (isTestingMic) {
      MediaManager.getInstance().setTestMic(false)
    }
    MediaManager.getInstance().stopAudioTestBeep()
    setIsPlayingTestSound(false)
    setSettingsModalOpen(false)
  }

  const handlePlayTestSound = async (deviceId?: string) => {
    if (isPlayingTestSound) return
    setIsPlayingTestSound(true)
    try {
      await MediaManager.getInstance().playAudioTestBeep(deviceId)
    } finally {
      setIsPlayingTestSound(false)
    }
  }

  return (
    <>
      <Dialog open onOpenChange={(next) => { if (!next && !isReportIssueOpen) handleClose() }}>
        <DialogContent
          hideCloseButton
          overlayClassName="z-[120] bg-lira-ground/80"
          className="z-[120] max-w-2xl p-0 overflow-hidden flex flex-col max-h-[90vh] select-none font-mono"
          onEscapeKeyDown={(e) => { if (isReportIssueOpen) e.preventDefault() }}
          onPointerDownOutside={(e) => { if (isReportIssueOpen) e.preventDefault() }}
        >
          <div className="flex items-center justify-between px-6 py-4 border-b border-dashed border-lira-rule/60 bg-lira-surface/50">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-[8px] bg-lira-surface border border-lira-rule flex items-center justify-center text-lira-accent">
                <Sliders className="w-5 h-5" />
              </div>
              <div>
                <DialogTitle className="font-display text-lg font-bold text-lira-accent">
                  Configurações do Espaço
                </DialogTitle>
                <DialogDescription className="text-xs font-mono text-lira-muted">
                  Áudio, câmera, sistema, manutenção e conta
                </DialogDescription>
              </div>
            </div>
            <button
              type="button"
              onClick={handleClose}
              aria-label="Fechar configurações"
              className="p-2 rounded-[8px] border border-lira-rule bg-lira-surface text-lira-muted hover:text-lira-ink hover:border-lira-accent transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

        <Tabs value={activeTab} onValueChange={setActiveTab} className="flex min-h-0 flex-1 flex-col">
          <TabsList aria-label="Configurações do Espaço" className="grid shrink-0 grid-cols-2 sm:grid-cols-5 items-stretch gap-1 rounded-none border-0 border-b border-dashed border-lira-rule/60 bg-lira-panel px-2 pt-2 pb-0 sm:px-6">
            {settingsTabs.map(({ value, label, Icon }) => (
              <TabsTrigger
                key={value}
                value={value}
                className="flex-col gap-1 whitespace-normal rounded-none border-0 border-b-2 px-0.5 py-2 text-[10px] font-bold leading-tight data-[state=active]:border-lira-accent data-[state=active]:bg-transparent sm:flex-row sm:gap-2 sm:px-2 sm:text-xs"
              >
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="inline-flex items-center gap-1.5">
                  {label}
                  {value === 'account' && (accountSyncStatus === 'choose-device-save' || accountSyncStatus === 'verify-mfa') && (
                    <span
                      className="h-2 w-2 rounded-full bg-lira-amber"
                      title={accountSyncStatus === 'verify-mfa' ? 'Conclua a verificação em duas etapas' : 'Escolha o save deste dispositivo'}
                      aria-label="Ação pendente na conta"
                    />
                  )}
                </span>
              </TabsTrigger>
            ))}
          </TabsList>

          <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-6">
            <TabsContent value="devices" className="mt-0 space-y-6">
              <AudioDevicesTab
                inputDevices={inputDevices}
                outputDevices={outputDevices}
                videoDevices={videoDevices}
                isPlayingTestSound={isPlayingTestSound}
                onPlayTestSound={handlePlayTestSound}
              />
            </TabsContent>
            <TabsContent value="advanced" className="mt-0 space-y-6"><AdvancedAudioTab /></TabsContent>
            <TabsContent value="system" className="mt-0 space-y-6"><SystemSettingsTab /></TabsContent>
            <TabsContent value="maintenance" className="mt-0"><MaintenanceTab /></TabsContent>
            <TabsContent value="account" className="mt-0"><AccountSettingsTab /></TabsContent>
          </div>
        </Tabs>

        <div className="p-4 border-t border-dashed border-lira-rule/60 bg-lira-surface/50 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <ExportLogsButton className="flex items-center gap-1.5 px-3 py-1.5 rounded-[8px] bg-lira-surface hover:border-lira-accent border border-lira-rule text-lira-ink hover:text-lira-accent text-[11px] font-mono font-bold transition-colors disabled:opacity-60" />
            <button
              type="button"
              onClick={() => setIsReportIssueOpen(true)}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-[8px] bg-lira-error/15 hover:bg-lira-error/25 border border-lira-error/40 text-lira-error text-[11px] font-mono font-bold transition-colors"
              title="Relatar um problema no GitHub com diagnóstico e logs do app"
            >
              <Bug className="w-3.5 h-3.5" />
              <span>Reportar problema</span>
            </button>
          </div>

            <button
              onClick={handleClose}
              className="px-6 py-2 rounded-[8px] text-xs font-mono font-bold bg-lira-accent hover:bg-lira-ink border border-lira-accent hover:border-lira-ink text-lira-ground transition-colors"
            >
              Concluir
            </button>
          </div>
        </DialogContent>
      </Dialog>
      <ReportIssueModal isOpen={isReportIssueOpen} onClose={() => setIsReportIssueOpen(false)} />
    </>
  )
}
