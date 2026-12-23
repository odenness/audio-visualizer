import type { Analysis } from './analysis.ts'

export interface Track {
  name: string
  buffer: AudioBuffer
  channels: Float32Array[]
  analysis: Analysis
}

/** Analyses off the main thread, so the page stays responsive. */
export function createTrack(name: string, buffer: AudioBuffer): Promise<Track> {
  const channels = Array.from({ length: buffer.numberOfChannels }, (_, i) => buffer.getChannelData(i))
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('./analysis.worker.ts', import.meta.url), { type: 'module' })
    worker.onmessage = ({ data }: MessageEvent<Analysis>) => {
      worker.terminate()
      resolve({ name, buffer, channels, analysis: data })
    }
    worker.onerror = () => {
      worker.terminate()
      reject(new Error('The song couldn’t be analysed. Reload the page and try again.'))
    }
    worker.postMessage({ channels, sampleRate: buffer.sampleRate })
  })
}

/** Plays a decoded buffer. Its clock is sample-accurate, unlike seeking in an MP3. */
export class Player {
  private context: AudioContext | null = null
  private gain: GainNode | null = null
  private source: AudioBufferSourceNode | null = null
  private buffer: AudioBuffer | null = null
  private startedAt = 0
  private position = 0
  private level = 1

  constructor(private readonly onChange: () => void) {}

  get playing(): boolean {
    return this.source !== null
  }

  get duration(): number {
    return this.buffer?.duration ?? 0
  }

  /** What is being heard now, allowing for the delay in the speakers. */
  get time(): number {
    if (!this.source || !this.context) return this.position
    const heard = this.context.currentTime - this.startedAt - (this.context.outputLatency || 0)
    return Math.min(this.duration, Math.max(this.position, heard))
  }

  load(buffer: AudioBuffer): void {
    this.stopSource()
    this.buffer = buffer
    this.position = 0
    this.onChange()
  }

  async play(): Promise<void> {
    if (!this.buffer || this.source) return
    if (!this.context) {
      this.context = new AudioContext({ sampleRate: this.buffer.sampleRate })
      this.gain = new GainNode(this.context, { gain: this.level })
      this.gain.connect(this.context.destination)
    }
    const { context } = this
    if (context.state !== 'running') await context.resume()
    // A second press may have started playback while the context was waking up.
    if (this.source) return
    if (this.position >= this.duration - 0.05) this.position = 0
    const source = new AudioBufferSourceNode(context, { buffer: this.buffer })
    source.connect(this.gain as GainNode)
    source.onended = () => {
      if (this.source !== source) return
      this.source = null
      this.position = this.duration
      this.onChange()
    }
    this.startedAt = context.currentTime - this.position
    source.start(0, this.position)
    this.source = source
    this.onChange()
  }

  pause(): void {
    if (!this.source) return
    const { time } = this
    this.stopSource()
    this.position = time
    this.onChange()
  }

  async seek(time: number): Promise<void> {
    const wasPlaying = this.playing
    this.stopSource()
    this.position = Math.min(this.duration, Math.max(0, time))
    if (wasPlaying && this.position < this.duration) await this.play()
    else this.onChange()
  }

  setVolume(level: number): void {
    this.level = level
    if (this.gain) this.gain.gain.value = level
  }

  private stopSource(): void {
    const { source } = this
    this.source = null
    source?.stop()
    source?.disconnect()
  }
}
