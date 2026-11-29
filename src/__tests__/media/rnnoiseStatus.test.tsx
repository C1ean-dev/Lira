import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AdvancedAudioTab } from '../../components/settings/AdvancedAudioTab'
import { MultiEngineAudioPlayer } from '../../components/settings/MultiEngineAudioPlayer'

const state = vi.hoisted(() => ({
  audioProcessorMode: 'rnnoise' as 'rnnoise' | 'rnnoise-rust',
  hasUserChosenProcessorMode: true,
  selectedAudioInput: 'default',
  micCalibrations: {},
  isNoiseSuppressionEnabled: true,
  rnnoiseStatus: 'ready',
  rnnoiseError: null as string | null,
  rnnoiseStage: '',
  rnnoiseRustStatus: 'idle',
  rnnoiseRustError: null as string | null,
  rnnoiseRustStage: '',
}))
vi.mock('../../store/useMediaStore', () => ({
  useMediaStore: (selector: (value: typeof state) => unknown) => selector(state),
}))
vi.mock('../../media/MediaManager', () => ({ MediaManager: { getInstance: vi.fn() } }))

describe('RNNoise status in audio settings', () => {
  beforeEach(() => {
    state.audioProcessorMode = 'rnnoise'
    state.hasUserChosenProcessorMode = true
    state.isNoiseSuppressionEnabled = true
    state.rnnoiseStatus = 'ready'
    state.rnnoiseError = null
    state.rnnoiseRustStatus = 'idle'
    state.rnnoiseRustError = null
  })

  it.each([
    ['ready', 'idle', 'Rede neural ativa'],
    ['idle', 'idle', 'Aguardando microfone…'],
    ['loading', 'idle', 'Carregando RNNoise C…'],
    ['error', 'idle', 'Falha no RNNoise C — tente novamente'],
    ['fallback', 'ready', 'RNNoise Rust ativo — fallback do RNNoise C'],
  ])('describes RNNoise C %s with RNNoise Rust %s', (status, fallbackStatus, text) => {
    state.audioProcessorMode = 'rnnoise'
    state.rnnoiseStatus = status
    state.rnnoiseRustStatus = fallbackStatus
    const html = renderToStaticMarkup(<AdvancedAudioTab />)
    expect(html).toContain(text)
    expect(html).not.toContain('DeepFilterNet')
    expect(html).not.toContain('DSP Clássico')
  })

  it.each([
    ['ready', 'idle', 'Rede neural ativa'],
    ['loading', 'idle', 'Carregando RNNoise Rust…'],
    ['error', 'idle', 'Falha no RNNoise Rust — tente novamente'],
    ['fallback', 'ready', 'RNNoise C ativo — fallback do RNNoise Rust'],
  ])('describes RNNoise Rust %s with RNNoise C %s', (status, fallbackStatus, text) => {
    state.audioProcessorMode = 'rnnoise-rust'
    state.rnnoiseRustStatus = status
    state.rnnoiseStatus = fallbackStatus
    const html = renderToStaticMarkup(<AdvancedAudioTab />)
    expect(html).toContain(text)
  })

  it('compares RNNoise C and RNNoise Rust calibration samples', () => {
    const html = renderToStaticMarkup(
      <MultiEngineAudioPlayer
        recommendedMode="rnnoise"
        activeMode="rnnoise"
        recommendedSensitivity={20}
        onApplyEngine={() => {}}
        samples={{
          rnnoise: { audioUrl: 'blob:rnnoise-c' },
          'rnnoise-rust': { audioUrl: 'blob:rnnoise-rust' },
        }}
      />
    )
    expect(html).toContain('RNNoise C')
    expect(html).toContain('RNNoise Rust')
    expect(html).not.toContain('DeepFilterNet')
    expect(html).not.toContain('DSP Clássico')
    expect(html).toContain('blob:rnnoise-c')
    expect(html).toContain('blob:rnnoise-rust')
    expect(html.indexOf('RNNoise C')).toBeLessThan(html.indexOf('RNNoise Rust'))
    expect(html).toContain('Comparação A/B')
  })

  it('shows the two RNNoise engines in advanced audio settings', () => {
    const html = renderToStaticMarkup(<AdvancedAudioTab />)
    const controls = html.slice(html.indexOf('Motor de Supressão de Ruído'))
    expect(controls.indexOf('>RNNoise C')).toBeLessThan(controls.indexOf('>RNNoise Rust'))
    expect(controls).not.toContain('DeepFilterNet')
    expect(controls).not.toContain('DSP Clássico')
  })

  it('displays Rust as the default and C as its active fallback', () => {
    state.hasUserChosenProcessorMode = false
    state.rnnoiseRustStatus = 'fallback'
    const html = renderToStaticMarkup(<AdvancedAudioTab />)
    expect(html).toContain('RNNoise C ativo — fallback do RNNoise Rust')
    expect(html).toContain('Motor neural padrão em Rust')
  })

  it.each(['ready', 'loading', 'fallback', 'error', 'idle'])('shows suppression disabled when bypassed (engine=%s)', (status) => {
    state.rnnoiseStatus = status
    state.isNoiseSuppressionEnabled = false
    const html = renderToStaticMarkup(<AdvancedAudioTab />)

    expect(html).toContain('Supressão desativada')
    expect(html).not.toContain('Rede neural ativa')
  })
})
