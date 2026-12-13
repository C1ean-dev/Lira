import React, { useState } from 'react'
import { X, FileText, Download, Sparkles, Trash2 } from 'lucide-react'
import { useMeetingStore } from '../../store/useMeetingStore'
import {
  generateMeetingSummary,
  getLlmProviderPreset,
  isLocalLlmEndpoint,
  LLM_PROTOCOL_OPTIONS,
  LLM_PROVIDER_PRESETS,
  loadMeetingSummaryPreferences,
  meetingMarkdown,
  saveMeetingSummaryPreferences,
  type LlmProtocol,
  type LlmProviderId,
  type MeetingSummaryPreferences,
} from '../../services/meetingSummary'
import { downloadText } from './downloadText'
import { useSpaceTranscription } from '../../hooks/useSpaceTranscription'
import { TranscriptionControls } from '../grid/TranscriptionControls'
import { CustomDropdown, type DropdownOption } from '../common/CustomDropdown'
import { Dialog, DialogClose, DialogContent, DialogTitle } from '../ui'

const PROVIDER_OPTIONS: DropdownOption<LlmProviderId>[] = LLM_PROVIDER_PRESETS.map(preset => ({
  value: preset.id,
  label: preset.label,
}))

const PROTOCOL_OPTIONS: DropdownOption<LlmProtocol>[] = LLM_PROTOCOL_OPTIONS.map(option => ({
  value: option.value,
  label: option.label,
}))

export const MeetingSummaryPanel: React.FC = () => {
  const { meetings, isOpen, setOpen, setSummary, remove, storageError } = useMeetingStore()
  const transcription = useSpaceTranscription()
  const [selected, setSelected] = useState<string>()
  const [prefs, setPrefs] = useState<MeetingSummaryPreferences>(() => loadMeetingSummaryPreferences())
  const [keysByProvider, setKeysByProvider] = useState<Partial<Record<LlmProviderId, string>>>({})
  const [busy, setBusy] = useState<string>()
  const [error, setError] = useState('')
  const meeting = meetings.find(m => m.id === selected) || meetings[0]

  if (!isOpen) return null

  const preset = getLlmProviderPreset(prefs.provider)
  const model = prefs.modelsByProvider[preset.id] ?? preset.defaultModel
  const baseUrl = preset.editableBaseUrl
    ? (prefs.baseUrlsByProvider[preset.id] ?? preset.defaultBaseUrl)
    : preset.defaultBaseUrl
  const protocol: LlmProtocol = preset.editableProtocol ? prefs.customProtocol : preset.protocol
  const apiKey = keysByProvider[preset.id] ?? ''
  const isLocal = isLocalLlmEndpoint(baseUrl)

  const updatePrefs = (updater: (current: MeetingSummaryPreferences) => MeetingSummaryPreferences) => {
    setPrefs(current => {
      const next = updater(current)
      saveMeetingSummaryPreferences(next)
      return next
    })
  }

  const handleProviderChange = (provider: LlmProviderId) => {
    setError('')
    updatePrefs(current => ({ ...current, provider }))
  }

  const handleModelChange = (value: string) => {
    updatePrefs(current => ({
      ...current,
      modelsByProvider: { ...current.modelsByProvider, [preset.id]: value },
    }))
  }

  const handleBaseUrlChange = (value: string) => {
    updatePrefs(current => ({
      ...current,
      baseUrlsByProvider: { ...current.baseUrlsByProvider, [preset.id]: value },
    }))
  }

  const handleProtocolChange = (nextProtocol: LlmProtocol) => {
    updatePrefs(current => ({ ...current, customProtocol: nextProtocol }))
  }

  const generate = async () => {
    if (!meeting || busy || !meeting.endedAt) return
    const id = meeting.id
    setBusy(id); setError('')
    try {
      setSummary(id, await generateMeetingSummary({
        provider: preset.id,
        apiKey,
        model,
        baseUrl: preset.editableBaseUrl ? baseUrl : undefined,
        protocol: preset.editableProtocol ? protocol : undefined,
      }, meeting.entries))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível gerar o resumo.')
    } finally {
      setBusy(undefined)
    }
  }

  return (
    <Dialog open={isOpen} onOpenChange={setOpen}>
      <DialogContent
        aria-labelledby="meeting-history-title"
        aria-describedby={undefined}
        hideCloseButton
        overlayClassName="z-[110]"
        className="z-[110] w-[min(920px,96vw)] max-w-[min(920px,96vw)] max-h-[90vh] overflow-auto font-mono select-text"
      >
        <header className="flex items-center justify-between gap-3 mb-4 border-b border-dashed border-lira-rule/60 pb-3">
          <DialogTitle id="meeting-history-title" className="font-display text-lg font-bold text-lira-accent flex gap-2 items-center">
            <FileText size={18} aria-hidden="true" />Transcrições e resumo
          </DialogTitle>
          <DialogClose asChild>
            <button
              type="button"
              aria-label="Fechar transcrições e resumo"
              className="-my-2 -mr-2 rounded-[8px] border border-transparent p-2.5 text-lira-muted transition-colors hover:border-lira-quiet hover:bg-lira-surface hover:text-lira-ink"
            >
              <X size={20} />
            </button>
          </DialogClose>
        </header>

        {transcription ? <section aria-label="Transcrição da sala atual" className="mb-5 space-y-3 border-b border-dashed border-lira-rule/60 pb-5">
          <h3 className="text-sm font-display font-bold text-lira-ink">{transcription.canStart ? `Sala atual: ${transcription.zoneName}` : 'Transcrição no mapa 2D'}</h3>
          <TranscriptionControls {...transcription} hasEntries={transcription.entries.length > 0}
            onStart={() => { setSelected(undefined); transcription.start() }} onStop={transcription.stop} />
        </section> : <p className="mb-4 text-xs text-lira-muted">Para iniciar uma transcrição, entre em um espaço e abra este painel pelo mapa 2D.</p>}

        {storageError && <p role="alert" className="mb-3 text-xs text-lira-amber">Não foi possível salvar no dispositivo. Exporte a reunião antes de fechar o Lira para preservar suas falas e o resumo.</p>}

        <h3 className="mb-3 text-sm font-display font-bold text-lira-accent">Transcrições e resumos salvos</h3>

        {!meetings.length ? <p className="text-sm text-lira-muted">As falas ficam salvas neste dispositivo. Ao finalizar a transcrição, você pode gerar o resumo aqui.</p> : <div className="grid md:grid-cols-[200px_1fr] gap-4">
          <nav aria-label="Reuniões salvas" className="space-y-2 max-h-60 md:max-h-[65vh] overflow-auto">
            {meetings.map(m => <button type="button" key={m.id} onClick={() => { setSelected(m.id); setError('') }} aria-current={meeting?.id === m.id ? 'true' : undefined} className={`w-full rounded-[8px] border p-3 text-left text-xs transition-colors ${meeting?.id === m.id ? 'bg-lira-surface border-lira-accent text-lira-ink' : 'bg-lira-ground border-lira-quiet text-lira-muted hover:border-lira-rule hover:text-lira-ink'}`}>
              <strong className="block break-words text-lira-ink">{m.title}</strong>{new Date(m.startedAt).toLocaleString('pt-BR')}<span className="block text-lira-muted">{m.endedAt ? `${m.entries.length} falas` : 'Transcrição em andamento'}</span>
            </button>)}
          </nav>

          {meeting && <section className="min-w-0 space-y-3">
            <h3 className="font-display text-base font-bold text-lira-ink break-words">{meeting.title}</h3>
            {meeting.endedAt && (
              <div className="space-y-2.5">
                <p className="text-xs text-lira-muted">
                  {isLocal
                    ? 'A transcrição Whisper fica neste dispositivo. Ao gerar o resumo, o texto será enviado apenas ao endpoint local configurado. A chave fica apenas na memória.'
                    : `A transcrição Whisper fica neste dispositivo. Ao gerar o resumo, o texto será enviado ao provedor selecionado (${preset.label}). A chave fica apenas na memória.`}
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div className="min-w-0">
                    <span className="block text-xs text-lira-ink mb-1">Provedor de IA</span>
                    <CustomDropdown<LlmProviderId>
                      value={preset.id}
                      options={PROVIDER_OPTIONS}
                      onChange={handleProviderChange}
                      title="Provedor de IA"
                      size="md"
                      fullWidth
                    />
                  </div>
                  <label className="block min-w-0 text-xs text-lira-ink">
                    Modelo
                    <input
                      type="text"
                      value={model}
                      onChange={e => handleModelChange(e.target.value)}
                      autoComplete="off"
                      spellCheck={false}
                      placeholder={preset.modelPlaceholder}
                      className="mt-1 w-full rounded-[8px] bg-lira-ground border border-lira-rule p-2 text-lira-ink placeholder:text-lira-muted/70 focus:border-lira-accent focus:outline-none"
                    />
                  </label>
                </div>

                {preset.editableBaseUrl && (
                  <div className={`grid grid-cols-1 ${preset.editableProtocol ? 'sm:grid-cols-2' : ''} gap-2.5`}>
                    <label className="block min-w-0 text-xs text-lira-ink">
                      URL da API
                      <input
                        type="url"
                        value={baseUrl}
                        onChange={e => handleBaseUrlChange(e.target.value)}
                        autoComplete="off"
                        spellCheck={false}
                        placeholder={preset.baseUrlPlaceholder}
                        className="mt-1 w-full rounded-[8px] bg-lira-ground border border-lira-rule p-2 text-lira-ink placeholder:text-lira-muted/70 focus:border-lira-accent focus:outline-none"
                      />
                    </label>
                    {preset.editableProtocol && (
                      <div className="min-w-0">
                        <span className="block text-xs text-lira-ink mb-1">Formato da API</span>
                        <CustomDropdown<LlmProtocol>
                          value={protocol}
                          options={PROTOCOL_OPTIONS}
                          onChange={handleProtocolChange}
                          title="Formato da API"
                          size="md"
                          fullWidth
                        />
                      </div>
                    )}
                  </div>
                )}

                <label className="block text-xs text-lira-ink">
                  {preset.requiresApiKey
                    ? `Chave de API (${preset.label})`
                    : `Chave de API (${preset.label}, opcional)`}
                  <input
                    type="password"
                    value={apiKey}
                    onChange={e => setKeysByProvider(prev => ({ ...prev, [preset.id]: e.target.value }))}
                    autoComplete="off"
                    placeholder={preset.apiKeyPlaceholder}
                    className="mt-1 w-full rounded-[8px] bg-lira-ground border border-lira-rule p-2 text-lira-ink placeholder:text-lira-muted/70 focus:border-lira-accent focus:outline-none"
                  />
                </label>
              </div>
            )}

            <div className="flex flex-wrap gap-2 text-xs">
              <button type="button" disabled={!!busy || !meeting.endedAt || !meeting.entries.length} onClick={() => void generate()} className="flex gap-2 items-center rounded-[8px] border-2 border-lira-accent bg-lira-accent px-3 py-2 font-bold text-lira-ground transition-colors hover:bg-lira-ink hover:border-lira-ink disabled:opacity-40"><Sparkles size={14} />{busy === meeting.id ? 'Gerando resumo…' : 'Gerar resumo com IA'}</button>
              <button type="button" onClick={() => downloadText(`reuniao-${meeting.id}.md`, meetingMarkdown(meeting))} className="flex gap-2 items-center rounded-[8px] border border-lira-rule bg-lira-surface px-3 py-2 font-medium text-lira-accent transition-colors hover:border-lira-accent hover:text-lira-ink"><Download size={14} />Exportar</button>
              <button type="button" disabled={!!busy || !meeting.endedAt} onClick={() => remove(meeting.id)} aria-label="Excluir reunião deste dispositivo" className="rounded-[8px] border border-lira-error/50 bg-lira-surface p-2 text-lira-error transition-colors hover:bg-lira-error hover:text-lira-ground disabled:opacity-40"><Trash2 size={14} /></button>
            </div>
            {!meeting.endedAt && <p role="status" className="text-xs text-lira-amber">Finalize a transcrição para gerar o resumo com todas as falas.</p>}
            {error && <p role="alert" className="text-sm text-lira-error">{error}</p>}
            {meeting.endedAt && <div className="max-h-[35vh] overflow-auto whitespace-pre-wrap break-words rounded-[8px] border border-dashed border-lira-rule/60 bg-lira-ground p-4 text-sm text-lira-ink">{meeting.summary || 'O resumo da reunião aparecerá aqui.'}</div>}
            <details open={!meeting.endedAt} className="text-xs"><summary className="cursor-pointer text-lira-accent hover:text-lira-ink">Ver transcrição ({meeting.entries.length} falas)</summary><div className="mt-2 max-h-60 overflow-auto space-y-2 rounded-[8px] border border-lira-quiet bg-lira-ground p-2">{meeting.entries.map(e => <p key={`${e.timestamp}-${e.id}-${e.speakerId}`}><strong className="text-lira-accent">{e.speakerName}:</strong> {e.text}</p>)}</div></details>
          </section>}
        </div>}
      </DialogContent>
    </Dialog>
  )
}
