export interface AudioDeviceInfo {
  deviceId: string
  label: string
  groupId?: string
}

export type SensitivityMode = 'auto' | 'manual'

export type NoiseEngineStatus = 'idle' | 'loading' | 'ready' | 'error'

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
  screenShareAudioVolume: number
  duckingEnabled: boolean
  soundEffectsEnabled?: boolean
  soundEffectsVolume?: number
  soundTheme?: SoundTheme
}
