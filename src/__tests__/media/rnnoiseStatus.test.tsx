import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AdvancedAudioTab } from '../../components/settings/AdvancedAudioTab'

const state = vi.hoisted(() => ({
  selectedAudioInput: 'default',
  micCalibrations: {},
  isNoiseSuppressionEnabled: true,
  rnnoiseStatus: 'ready',
  rnnoiseError: null as string | null,
  rnnoiseStage: '',
}))
vi.mock('../../store/useMediaStore', () => ({
  useMediaStore: (selector: (value: typeof state) => unknown) => selector(state),
}))
vi.mock('../../media/MediaManager', () => ({ MediaManager: { getInstance: vi.fn() } }))

describe('RNNoise status in audio settings', () => {
  beforeEach(() => {
    state.isNoiseSuppressionEnabled = true
    state.rnnoiseStatus = 'ready'
    state.rnnoiseError = null
  })

  it.each([
    ['ready', 'Ativo'],
    ['idle', 'Aguardando microfone.'],
    ['loading', 'Carregando RNNoise C…'],
    ['error', 'Falha no RNNoise C. O áudio do microfone segue sem o filtro.'],
  ])('describes RNNoise C %s', (status, text) => {
    state.rnnoiseStatus = status
    state.rnnoiseError = status === 'error' ? 'worklet failed' : null
    const html = renderToStaticMarkup(<AdvancedAudioTab />)
    expect(html).toContain(text)
    if (status === 'error') {
      expect(html).toContain('Tentar novamente')
      expect(html).toContain('worklet failed')
    }
  })

  it.each(['ready', 'loading', 'error', 'idle'])('shows suppression disabled (engine=%s)', (status) => {
    state.rnnoiseStatus = status
    state.isNoiseSuppressionEnabled = false
    const html = renderToStaticMarkup(<AdvancedAudioTab />)
    expect(html).toContain('Desligado')
    expect(html).not.toContain('Tentar novamente')
  })
})
