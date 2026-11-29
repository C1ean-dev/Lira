import { describe, it, expect } from 'vitest'
import { RnnoiseProcessor } from '../../media/RnnoiseProcessor'
import { RnnoiseRustProcessor } from '../../media/RnnoiseRustProcessor'
import { useMediaStore } from '../../store/useMediaStore'

describe('Noise Gate Hold Time (Hangover) & Adaptive Threshold Features', () => {
  it('RnnoiseProcessor exposes a standard 220ms hold time', () => {
    const rnn = new RnnoiseProcessor()
    expect(rnn.getHoldTimeMs()).toBe(220)
  })

  it('RnnoiseRustProcessor exposes a standard 220ms hold time', () => {
    const rust = new RnnoiseRustProcessor()
    expect(rust.getHoldTimeMs()).toBe(220)
  })

  it('useMediaStore stores and updates autoThresholdPercent cleanly', () => {
    useMediaStore.setState({ autoThresholdPercent: 0 })
    expect(useMediaStore.getState().autoThresholdPercent).toBe(0)

    useMediaStore.getState().setLocalAudioLevel(0.25, true, 14)
    expect(useMediaStore.getState().autoThresholdPercent).toBe(14)
    expect(useMediaStore.getState().localAudioLevel).toBe(0.25)
    expect(useMediaStore.getState().isGateOpen).toBe(true)
  })

  it('useMediaStore setLocalAudioLevel ignores negligible level changes when gate and threshold are unchanged', () => {
    useMediaStore.setState({ localAudioLevel: 0.100, isGateOpen: false, autoThresholdPercent: 12 })
    
    useMediaStore.getState().setLocalAudioLevel(0.102, false, 12)
    expect(useMediaStore.getState().localAudioLevel).toBe(0.100)

    useMediaStore.getState().setLocalAudioLevel(0.102, true, 12)
    expect(useMediaStore.getState().isGateOpen).toBe(true)
  })
})

