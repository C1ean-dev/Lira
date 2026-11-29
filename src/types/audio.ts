export interface AudioDeviceInfo {
  deviceId: string
  label: string
  groupId?: string
}

export type SensitivityMode = 'auto' | 'manual'

export type AudioProcessorMode = 'rnnoise' | 'rnnoise-rust'
export const DEFAULT_AUDIO_PROCESSOR_MODE: AudioProcessorMode = 'rnnoise-rust'

export type NoiseEngineStatus = 'idle' | 'loading' | 'ready' | 'fallback' | 'error'

export function normalizeAudioProcessorMode(mode: unknown): AudioProcessorMode {
  return mode === 'rnnoise' || mode === 'rnnoise-rust' ? mode : DEFAULT_AUDIO_PROCESSOR_MODE
}

export type SoundTheme = 'auto' | 'default' | 'halloween' | 'christmas'

export interface AudioSettings {
  selectedAudioInput: string
  selectedAudioOutput: string
  selectedVideoInput?: string
  inputVolume: number
  outputVolume: number
  sensitivityMode: SensitivityMode
  manualSensitivityThreshold: number
  echoCancellation: boolean
  autoGainControl: boolean
  audioProcessorMode: AudioProcessorMode
  screenShareAudioVolume: number
  duckingEnabled: boolean
  soundEffectsEnabled?: boolean
  soundEffectsVolume?: number
  soundTheme?: SoundTheme
}
