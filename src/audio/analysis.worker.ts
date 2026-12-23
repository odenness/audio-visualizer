import { analyse } from './analysis.ts'

self.onmessage = ({ data }: MessageEvent<{ channels: Float32Array[]; sampleRate: number }>) => {
  const result = analyse(data.channels, data.sampleRate)
  const buffers = [result.mono, result.bands, result.travel, result.beats, result.flashes].map((a) => a.buffer)
  ;(self as unknown as Worker).postMessage(result, buffers)
}
