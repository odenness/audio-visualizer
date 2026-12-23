import { ANALYSIS_RATE, BAND_COUNT, type Analysis } from './analysis.ts'

export const WAVE_POINTS = 512
const WAVE_SECONDS = 0.04

/** Fills `out` with band levels at `time`, interpolated between analysis frames. */
export function bandsAt(analysis: Analysis, time: number, out: Float32Array, offset = 0): void {
  const last = analysis.frameCount - 1
  const position = time * ANALYSIS_RATE
  if (position < 0 || position > last) {
    out.fill(0, offset, offset + BAND_COUNT)
    return
  }
  const frame = Math.min(last, Math.floor(position))
  const next = Math.min(last, frame + 1)
  const mix = position - frame
  for (let band = 0; band < BAND_COUNT; band++) {
    const a = analysis.bands[frame * BAND_COUNT + band]
    const b = analysis.bands[next * BAND_COUNT + band]
    out[offset + band] = a + (b - a) * mix
  }
}

/** Averages the bands down to the requested number of bars. */
export function toBars(bands: Float32Array, count: number): Float32Array {
  const bars = new Float32Array(count)
  for (let i = 0; i < count; i++) {
    const from = Math.floor((i * BAND_COUNT) / count)
    const to = Math.max(from + 1, Math.floor(((i + 1) * BAND_COUNT) / count))
    for (let band = from; band < to; band++) bars[i] += bands[band] / (to - from)
  }
  return bars
}

export function travelAt(analysis: Analysis, time: number): number {
  const last = analysis.frameCount - 1
  const position = Math.min(last, Math.max(0, time * ANALYSIS_RATE))
  const frame = Math.floor(position)
  const a = analysis.travel[frame]
  return a + (analysis.travel[Math.min(last, frame + 1)] - a) * (position - frame)
}

/** 1 on a beat, decaying to 0. Depends only on time. */
export function pulseAt(times: Float32Array, time: number, decay: number): number {
  let low = 0
  let high = times.length
  while (low < high) {
    const middle = (low + high) >> 1
    if (times[middle] <= time + 1e-6) low = middle + 1
    else high = middle
  }
  return low === 0 ? 0 : Math.exp(-(time - times[low - 1]) / decay)
}

/** The real waveform around `time`, started at a rising zero crossing so it holds still. */
export function waveAt(analysis: Analysis, time: number, out: Float32Array): void {
  const { mono, sampleRate } = analysis
  const span = WAVE_SECONDS * sampleRate
  let start = Math.round(time * sampleRate - span / 2)
  const limit = start + Math.round(sampleRate / 60)
  for (let i = Math.max(1, start); i < limit && i < mono.length; i++) {
    if (mono[i - 1] < 0 && mono[i] >= 0) {
      start = i
      break
    }
  }
  for (let i = 0; i < WAVE_POINTS; i++) {
    const position = start + (i / (WAVE_POINTS - 1)) * span
    const index = Math.floor(position)
    const a = mono[index] ?? 0
    out[i] = a + ((mono[index + 1] ?? 0) - a) * (position - index)
  }
}

export function averageOf(values: Float32Array, from: number, to: number): number {
  let sum = 0
  for (let i = from; i < to; i++) sum += values[i]
  return sum / (to - from)
}
