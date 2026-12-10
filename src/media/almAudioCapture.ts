import { ALM_OPUS_RATE, isOpusSampleRate } from './almOpus'

type AudioProcessor = { readable: ReadableStream<AudioData> }
type AudioScope = typeof globalThis & {
  MediaStreamTrackProcessor?: new (options: { track: MediaStreamTrack }) => AudioProcessor
}

/** Owns the clone, PCM reader and any resampling graph used for Live capture. */
export class AlmAudioCapture {
  private reader?: ReadableStreamDefaultReader<AudioData>
  private first?: AudioData
  private resampler?: AudioContext
  private tracks: MediaStreamTrack[] = []
  private closed = false

  constructor(private failed: (error: unknown) => void) {}

  async start(track: MediaStreamTrack) {
    const Processor = (globalThis as AudioScope).MediaStreamTrackProcessor
    if (!Processor) throw new Error('Synchronized ALM audio capture unavailable')
    if (this.closed) throw new Error('ALM audio capture closed')
    const capture = track.clone()
    this.tracks.push(capture)
    let first: AudioData | undefined
    try {
      this.reader = new Processor({ track: capture }).readable.getReader()
      // Track settings may omit the rate or differ from what the processor delivers.
      first = (await this.reader.read()).value
      if (this.closed || !first) throw new Error('Live audio capture ended')
      if (first.numberOfChannels !== 1 && first.numberOfChannels !== 2)
        throw new Error('Unsupported ALM audio capture format')
      const channels: 1 | 2 = first.numberOfChannels
      const captureRate = first.sampleRate
      const sampleRate = isOpusSampleRate(captureRate) ? captureRate : ALM_OPUS_RATE
      if (sampleRate !== captureRate) {
        first.close()
        first = undefined
        await this.reader.cancel()
        if (this.closed) throw new Error('ALM audio capture closed')
        this.resampler = new AudioContext({ sampleRate })
        const output = this.resampler.createMediaStreamDestination()
        const resampled = output.stream.getAudioTracks()[0]
        this.tracks.push(resampled)
        this.resampler.createMediaStreamSource(new MediaStream([capture])).connect(output)
        this.reader = new Processor({ track: resampled }).readable.getReader()
        void this.resampler.resume().catch(error => { if (!this.closed) this.failed(error) })
        first = (await this.reader.read()).value
        if (this.closed || !first) throw new Error('Live audio capture ended')
      }
      this.first = first
      return { sampleRate, channels, firstTimestampUs: first.timestamp, firstDurationUs: first.duration }
    } catch (error) {
      first?.close()
      this.close()
      throw error
    }
  }

  read(): Promise<ReadableStreamReadResult<AudioData>> {
    const first = this.first
    this.first = undefined
    if (first) return Promise.resolve({ value: first, done: false })
    return this.reader!.read()
  }

  close(): void {
    if (this.closed) return
    this.closed = true
    this.first?.close()
    this.first = undefined
    void this.reader?.cancel().catch(() => {})
    for (const track of this.tracks) track.stop()
    void this.resampler?.close().catch(() => {})
  }
}
