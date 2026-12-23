import { createFft } from './fft.ts'

/** Analysis frames per second. Rendering interpolates, so it is independent of export fps. */
export const ANALYSIS_RATE = 60
export const BAND_COUNT = 128
export const MIN_HZ = 32
export const MAX_HZ = 16000

/** General flash guidance is no more than three per second. */
export const MIN_FLASH_GAP = 0.34

const SPECTRUM_SIZE = 4096
/** How far each window reaches past its frame. Any further and bars visibly move before the sound. */
const SPECTRUM_LOOKAHEAD = 1024
const ONSET_SIZE = 1024
const DYNAMIC_RANGE_DB = 48
const SILENCE_DB = -75
const MIN_BEAT_GAP = 0.2

export interface Analysis {
  duration: number
  sampleRate: number
  frameCount: number
  mono: Float32Array
  /** frameCount × BAND_COUNT levels, 0 to 1, log-spaced in frequency. */
  bands: Float32Array
  /** Running total of loudness over time. Drives motion without per-frame state. */
  travel: Float32Array
  /** Beat times in seconds. */
  beats: Float32Array
  /** Beats spaced far enough apart to drive brightness safely. */
  flashes: Float32Array
}

export const bandFrequency = (band: number): number =>
  MIN_HZ * (MAX_HZ / MIN_HZ) ** (band / BAND_COUNT)

export function mixToMono(channels: Float32Array[]): Float32Array {
  const mono = new Float32Array(channels[0]?.length ?? 0)
  for (const channel of channels) {
    for (let i = 0; i < mono.length; i++) mono[i] += channel[i] / channels.length
  }
  return mono
}

export function analyse(channels: Float32Array[], sampleRate: number): Analysis {
  const mono = mixToMono(channels)
  const duration = mono.length / sampleRate
  const frameCount = Math.max(1, Math.ceil(duration * ANALYSIS_RATE) + 1)
  const bands = smooth(normalise(measureBands(mono, sampleRate, frameCount)), frameCount)
  const beats = findBeats(measureOnsets(mono, sampleRate, frameCount))
  return {
    duration, sampleRate, frameCount, mono, bands,
    travel: accumulateTravel(bands, frameCount),
    beats: Float32Array.from(beats),
    flashes: Float32Array.from(spaceOut(beats, MIN_FLASH_GAP)),
  }
}

/** Band levels in decibels for every frame. */
function measureBands(mono: Float32Array, sampleRate: number, frameCount: number): Float32Array {
  const fft = createFft(SPECTRUM_SIZE)
  const spectrum = new Float32Array(SPECTRUM_SIZE / 2)
  const levels = new Float32Array(frameCount * BAND_COUNT)
  const binHz = sampleRate / SPECTRUM_SIZE
  const last = spectrum.length - 1
  const edges = Array.from({ length: BAND_COUNT + 1 }, (_, i) => Math.min(last, bandFrequency(i) / binHz))
  const at = (position: number) => {
    const i = Math.min(last - 1, Math.floor(position))
    return spectrum[i] + (spectrum[i + 1] - spectrum[i]) * (position - i)
  }

  for (let frame = 0; frame < frameCount; frame++) {
    fft(mono, Math.round((frame / ANALYSIS_RATE) * sampleRate) + SPECTRUM_LOOKAHEAD - SPECTRUM_SIZE, spectrum)
    for (let band = 0; band < BAND_COUNT; band++) {
      const from = edges[band]
      const to = edges[band + 1]
      // Low bands are narrower than one bin, so sample between bins there.
      let peak = Math.max(at(from), at((from + to) / 2))
      for (let bin = Math.ceil(from); bin < to; bin++) peak = Math.max(peak, spectrum[bin])
      // Music loses energy as pitch rises. A gentle tilt keeps the treble visible.
      const tilt = 3 * Math.log2(bandFrequency(band) / 1000)
      levels[frame * BAND_COUNT + band] = 20 * Math.log10(peak + 1e-9) + tilt
    }
  }
  return levels
}

/** Maps decibels to 0..1 relative to the loud parts of this song. */
function normalise(levels: Float32Array): Float32Array {
  const stride = Math.max(1, Math.floor(levels.length / 200_000))
  const sample: number[] = []
  for (let i = 0; i < levels.length; i += stride) sample.push(levels[i])
  sample.sort((a, b) => a - b)
  const top = sample[Math.floor((sample.length - 1) * 0.995)]
  if (top < SILENCE_DB) return levels.fill(0)
  const floor = top - DYNAMIC_RANGE_DB
  return levels.map((db) => Math.min(1, Math.max(0, (db - floor) / DYNAMIC_RANGE_DB)) ** 1.6)
}

/** Rises quickly and falls slowly, which reads as punchy without flicker. */
function smooth(levels: Float32Array, frameCount: number): Float32Array {
  for (let frame = 1; frame < frameCount; frame++) {
    for (let band = 0; band < BAND_COUNT; band++) {
      const i = frame * BAND_COUNT + band
      const previous = levels[i - BAND_COUNT]
      levels[i] = previous + (levels[i] - previous) * (levels[i] > previous ? 0.7 : 0.14)
    }
  }
  return levels
}

/** Spectral flux: how much energy appeared since the previous frame. */
function measureOnsets(mono: Float32Array, sampleRate: number, frameCount: number): Float32Array {
  const fft = createFft(ONSET_SIZE)
  let current = new Float32Array(ONSET_SIZE / 2)
  let previous = new Float32Array(ONSET_SIZE / 2)
  const flux = new Float32Array(frameCount)
  const bassBins = Math.max(2, Math.ceil((200 * ONSET_SIZE) / sampleRate))
  for (let frame = 0; frame < frameCount; frame++) {
    fft(mono, Math.round((frame / ANALYSIS_RATE) * sampleRate) - ONSET_SIZE / 2, current)
    let sum = 0
    for (let bin = 1; bin < current.length; bin++) {
      const rise = Math.log1p(100 * current[bin]) - Math.log1p(100 * previous[bin])
      if (rise > 0) sum += rise * (bin <= bassBins ? 6 : 1)
    }
    flux[frame] = sum
    ;[current, previous] = [previous, current]
  }
  return flux
}

function findBeats(flux: Float32Array): number[] {
  const beats: number[] = []
  const reach = Math.round(ANALYSIS_RATE * 0.7)
  const loudest = flux.reduce((max, value) => Math.max(max, value), 0)
  if (loudest < 1) return beats
  for (let i = 0; i < flux.length; i++) {
    if (flux[i] < (flux[i - 1] ?? 0) || flux[i] <= (flux[i + 1] ?? 0)) continue
    let sum = 0
    let squares = 0
    let count = 0
    for (let j = Math.max(0, i - reach); j < Math.min(flux.length, i + reach); j++) {
      sum += flux[j]
      squares += flux[j] ** 2
      count++
    }
    const mean = sum / count
    const deviation = Math.sqrt(Math.max(0, squares / count - mean ** 2))
    if (flux[i] < mean + 1.4 * deviation || flux[i] < loudest * 0.12) continue
    const time = i / ANALYSIS_RATE
    if (beats.length === 0 || time - beats[beats.length - 1] >= MIN_BEAT_GAP) beats.push(time)
  }
  return beats
}

export function spaceOut(times: number[], gap: number): number[] {
  const kept: number[] = []
  for (const time of times) {
    if (kept.length === 0 || time - kept[kept.length - 1] >= gap) kept.push(time)
  }
  return kept
}

function accumulateTravel(bands: Float32Array, frameCount: number): Float32Array {
  const travel = new Float32Array(frameCount)
  for (let frame = 1; frame < frameCount; frame++) {
    let sum = 0
    for (let band = 0; band < BAND_COUNT; band++) sum += bands[frame * BAND_COUNT + band]
    travel[frame] = travel[frame - 1] + (0.25 + 2 * (sum / BAND_COUNT)) / ANALYSIS_RATE
  }
  return travel
}
