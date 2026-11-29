import { DEFAULT_AUDIO_PROCESSOR_MODE, normalizeAudioProcessorMode, type AudioProcessorMode, type NoiseEngineStatus } from '../types/audio'

export function resolveNoiseProcessorPreference(state: {
  audioProcessorMode?: AudioProcessorMode
  hasUserChosenProcessorMode?: boolean
  selectedAudioInput?: string
  micCalibrations?: Record<string, { recommendedMode: AudioProcessorMode }>
}): AudioProcessorMode {
  return state.hasUserChosenProcessorMode ? normalizeAudioProcessorMode(state.audioProcessorMode) : DEFAULT_AUDIO_PROCESSOR_MODE
}

export function noiseSuppressionDisplay(
  enabled: boolean,
  mode: AudioProcessorMode,
  rnnoiseStatus: NoiseEngineStatus,
  rnnoiseRustStatus: NoiseEngineStatus = 'idle',
) {
  const status = mode === 'rnnoise-rust' ? rnnoiseRustStatus : rnnoiseStatus
  const fallbackMode: AudioProcessorMode = mode === 'rnnoise-rust' ? 'rnnoise' : 'rnnoise-rust'
  const fallbackEngineStatus = mode === 'rnnoise-rust' ? rnnoiseStatus : rnnoiseRustStatus
  const fallback = enabled && status === 'fallback'
  const canRetry = enabled && (status === 'fallback' || status === 'error')
  let activeMode: AudioProcessorMode | null = null
  if (enabled) {
    activeMode = status === 'ready'
      ? mode
      : fallback && fallbackEngineStatus === 'ready'
        ? fallbackMode
        : null
  }
  const names: Record<AudioProcessorMode, string> = {
    rnnoise: 'RNNoise C',
    'rnnoise-rust': 'RNNoise Rust',
  }
  const name = names[mode]
  const notice = !enabled
    ? null
    : fallback
      ? activeMode
        ? `${names[activeMode]} ativo — fallback do ${name}`
        : `Carregando ${names[fallbackMode]} — fallback do ${name}…`
      : status === 'error'
        ? `Falha no ${name} — tente novamente`
        : status === 'loading'
          ? `Carregando ${name}…`
          : status === 'idle'
            ? 'Aguardando microfone…'
            : null
  return {
    activeMode,
    fallback,
    canRetry,
    notice,
    badge: !enabled
      ? 'Desligado'
      : fallback
        ? 'Fallback'
        : status === 'error'
          ? 'Falha'
          : activeMode
            ? 'Ativo'
            : status === 'loading'
              ? 'Carregando'
              : 'Aguardando',
    title: !enabled
      ? 'Ativar / Configurar Supressor de Ruído'
      : notice || `Supressor de Ruído Ativo (${name}) - Clique para alternar motor`,
  }
}
