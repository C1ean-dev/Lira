import type { NoiseEngineStatus } from '../types/audio'

const labels = {
  idle: { badge: 'Aguardando', notice: 'Aguardando microfone.' },
  loading: { badge: 'Carregando', notice: 'Carregando RNNoise C…' },
  ready: { badge: 'Ativo', notice: null },
  error: { badge: 'Falha', notice: 'Falha no RNNoise C. O áudio do microfone segue sem o filtro.' },
} satisfies Record<NoiseEngineStatus, { badge: string; notice: string | null }>

export function noiseSuppressionDisplay(enabled: boolean, status: NoiseEngineStatus) {
  if (!enabled) {
    return { badge: 'Desligado', notice: null, canRetry: false, title: 'Ativar supressão de ruído' }
  }

  const { badge, notice } = labels[status]
  return {
    badge,
    notice,
    canRetry: status === 'error',
    title: notice ?? 'Supressão de ruído ativa (RNNoise C)',
  }
}
