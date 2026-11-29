import { RnnoiseProcessor } from './RnnoiseProcessor'
import { buildRnnoiseRustModule } from './rnnoiseRustAssets'
import { useMediaStore } from '../store/useMediaStore'

/** RNNoise Rust (pure-Rust RNNoise 0.2 WASM SIMD) sharing the same audio graph, pre-EQ, gate, meters and lifecycle. */
export class RnnoiseRustProcessor {
  private readonly engine: RnnoiseProcessor

  constructor() {
    this.engine = new RnnoiseProcessor({
      id: 'rnnoise-rust',
      name: 'RNNoise Rust',
      buildModule: buildRnnoiseRustModule,
      setStatus: (status, error) => useMediaStore.getState().setRnnoiseRustStatus(status, error),
      setStage: (stage) => useMediaStore.getState().setRnnoiseRustStage(stage),
    })
  }

  processStream(...args: Parameters<RnnoiseProcessor['processStream']>) {
    return this.engine.processStream(...args)
  }
  setRuntimeFailureHandler(...args: Parameters<RnnoiseProcessor['setRuntimeFailureHandler']>) {
    this.engine.setRuntimeFailureHandler(...args)
  }
  setInputVolume(value: number) {
    this.engine.setInputVolume(value)
  }
  setSensitivity(...args: Parameters<RnnoiseProcessor['setSensitivity']>) {
    this.engine.setSensitivity(...args)
  }
  setSuppressionEnabled(value: boolean) {
    this.engine.setSuppressionEnabled(value)
  }
  setTestLoopback(value: boolean) {
    this.engine.setTestLoopback(value)
  }
  updateAudioOutput(value: string) {
    this.engine.updateAudioOutput(value)
  }
  resumeContext() {
    return this.engine.resumeContext()
  }
  isReady() {
    return this.engine.isReady()
  }
  getExecutionMode() {
    return this.engine.getExecutionMode()
  }
  getLastError() {
    return this.engine.getLastError()
  }
  getHoldTimeMs() {
    return this.engine.getHoldTimeMs()
  }
  getCurrentThreshold() {
    return this.engine.getCurrentThreshold()
  }
  getVadProbability() {
    return this.engine.getVadProbability()
  }
  dispose() {
    this.engine.dispose()
  }
}
