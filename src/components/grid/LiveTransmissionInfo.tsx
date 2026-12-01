import React, { useId, useState } from 'react'
import { Info, Settings2, X } from 'lucide-react'
import { useLiveTransmissionStats } from '../../hooks/useLiveTransmissionStats'
import { useGameStore } from '../../store/useGameStore'
import { Popover, PopoverContent, PopoverTrigger } from '../ui/Popover'

interface Props {
  stream: MediaStream | null
  local: boolean
  peerName: string
  onOpenSettings?: () => void
  onOpenChange?: (open: boolean) => void
  portalContainer?: HTMLElement | null
}

const measure = (value: number | null, unit: string, decimals = 1) =>
  value === null ? '—' : `${Number(value.toFixed(decimals))} ${unit}`
const limits: Record<string, string> = { none: 'Nenhuma', cpu: 'Processamento', bandwidth: 'Rede', other: 'Outro' }

export function LiveTransmissionInfo({ stream, local, peerName, onOpenSettings, onOpenChange, portalContainer }: Props) {
  const [open, setOpen] = useState(false)
  const id = useId()
  const stats = useLiveTransmissionStats(open, stream, local)
  const handleOpenChange = (nextOpen: boolean) => {
    setOpen(nextOpen)
    onOpenChange?.(nextOpen)
  }

  return (
    <div className="relative pointer-events-auto" onClick={event => event.stopPropagation()}>
      <Popover open={open} onOpenChange={handleOpenChange}>
        <PopoverTrigger asChild>
          <button
            type="button"
            aria-label="Informações da transmissão"
            title="Informações da transmissão"
            aria-expanded={open}
            aria-controls={id}
            className="w-7 h-7 rounded-full bg-lira-surface text-lira-accent hover:border-lira-accent hover:text-lira-ink flex items-center justify-center border border-lira-rule transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-lira-accent"
          >
            <Info className="w-4 h-4" aria-hidden="true" />
          </button>
        </PopoverTrigger>
        <PopoverContent
          id={id}
          container={portalContainer}
          side="bottom"
          align="start"
          sideOffset={8}
          collisionPadding={12}
          onEscapeKeyDown={event => { event.stopPropagation() }}
          onClick={event => event.stopPropagation()}
          className="z-[120] w-72 max-w-[calc(100vw-3rem)] max-h-[60vh] overflow-y-auto p-3 text-xs font-mono"
        >
          <section aria-label="Estatísticas da transmissão">
            <div className="flex items-center justify-between gap-2 mb-2 pb-2 border-b border-dashed border-lira-rule/60">
              <h3 className="font-display text-sm font-bold text-lira-accent">Estatísticas da transmissão</h3>
              <button
                type="button"
                aria-label="Fechar estatísticas"
                onClick={() => handleOpenChange(false)}
                className="p-1 rounded-[6px] text-lira-muted hover:text-lira-ink hover:bg-lira-surface transition-colors"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            {!stats.length && (
              <p role="status" className="text-lira-muted py-2">
                {local ? 'Aguardando dados de envio aos participantes...' : 'Aguardando dados de reprodução...'}
              </p>
            )}
            {stats.map(row => (
              <div key={row.id} className="border-t border-dashed border-lira-rule/60 pt-2 mt-2">
                <p className="font-semibold text-lira-ink mb-2 truncate">
                  {local ? `Envio para ${useGameStore.getState().remotePlayers[row.peerId]?.name || 'participante'}` : `Recebido de ${peerName}`}
                </p>
                <dl className="grid grid-cols-[1fr_auto] gap-x-3 gap-y-1.5 [&>dd]:text-right [&>dd]:font-mono [&>dd]:tabular-nums [&>dd]:text-lira-ink [&>dt]:text-lira-muted">
                  <dt>Resolução</dt><dd>{row.width && row.height ? `${row.width} × ${row.height}` : '—'}</dd>
                  <dt>FPS</dt><dd>{measure(row.fps, 'FPS')}</dd>
                  <dt>{local ? 'Bitrate enviado' : 'Bitrate recebido'}</dt><dd>{row.bitrateKbps === null ? '—' : row.bitrateKbps >= 1000 ? measure(row.bitrateKbps / 1000, 'Mbps', 2) : measure(row.bitrateKbps, 'kbps', 0)}</dd>
                  <dt>{local ? 'Dados enviados' : 'Dados recebidos'}</dt><dd>{measure(row.bytes === null ? null : row.bytes / 1048576, 'MB', 2)}</dd>
                  <dt title={local ? 'Tempo médio dos pacotes na fila de envio no último intervalo' : 'Tempo médio dos quadros no buffer de reprodução no último intervalo'}>{local ? 'Fila de envio' : 'Buffer de reprodução'}</dt><dd>{measure(row.bufferMs, 'ms')}</dd>
                  <dt>Latência (RTT)</dt><dd>{measure(row.rttMs, 'ms', 0)}</dd>
                  <dt>Jitter</dt><dd>{measure(row.jitterMs, 'ms')}</dd>
                  <dt>Perda de pacotes</dt><dd>{measure(row.lossPct, '%')}</dd>
                  {!local && (
                    <>
                      <dt>Quadros descartados</dt><dd>{row.droppedFrames ?? '—'}</dd>
                      <dt>Congelamentos</dt><dd>{row.freezeCount ?? '—'}</dd>
                      <dt>Tempo congelado</dt><dd>{row.freezeDurationSec === null || row.freezeDurationSec === undefined ? '—' : row.freezeDurationSec < 1 ? measure(row.freezeDurationSec * 1000, 'ms', 0) : measure(row.freezeDurationSec, 's', 1)}</dd>
                    </>
                  )}
                  <dt>Codec</dt><dd>{row.codec || '—'}</dd>
                  {row.videoEngine && <><dt>Motor de vídeo</dt><dd>{row.videoEngine}</dd></>}
                  {local && <><dt>Limitação de qualidade</dt><dd>{row.limitation ? limits[row.limitation] || row.limitation : '—'}</dd></>}
                </dl>
              </div>
            ))}
            <p className="text-[10px] text-lira-muted mt-3">Atualiza a cada segundo. — indica dado ainda indisponível.</p>
            {local && onOpenSettings && (
              <button
                type="button"
                onClick={() => {
                  handleOpenChange(false)
                  onOpenSettings()
                }}
                className="mt-3 w-full flex items-center justify-center gap-2 rounded-[8px] border border-lira-rule bg-lira-surface hover:border-lira-accent text-lira-accent hover:text-lira-ink py-2 font-mono font-medium transition-colors"
              >
                <Settings2 className="w-3.5 h-3.5" />Resolução e FPS
              </button>
            )}
          </section>
        </PopoverContent>
      </Popover>
    </div>
  )
}
