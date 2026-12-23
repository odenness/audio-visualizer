/** Returns a function writing the magnitude spectrum (size / 2 bins) of a real signal. */
export function createFft(size: number) {
  if (size < 2 || (size & (size - 1)) !== 0) throw new Error('FFT size must be a power of two')
  const re = new Float64Array(size)
  const im = new Float64Array(size)
  const cos = new Float64Array(size / 2)
  const sin = new Float64Array(size / 2)
  const window = new Float64Array(size)
  const reversed = new Uint32Array(size)
  const bits = Math.log2(size)
  for (let i = 0; i < size / 2; i++) {
    cos[i] = Math.cos((2 * Math.PI * i) / size)
    sin[i] = Math.sin((2 * Math.PI * i) / size)
  }
  for (let i = 0; i < size; i++) {
    window[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / size)
    let r = 0
    for (let b = 0; b < bits; b++) r |= ((i >> b) & 1) << (bits - 1 - b)
    reversed[i] = r
  }

  /** Analyses `size` samples from `start`. Samples outside the signal count as silence. */
  return (signal: Float32Array, start: number, out: Float32Array): void => {
    for (let i = 0; i < size; i++) {
      re[reversed[i]] = (signal[start + i] ?? 0) * window[i]
      im[i] = 0
    }
    for (let half = 1; half < size; half *= 2) {
      const step = size / (half * 2)
      for (let block = 0; block < size; block += half * 2) {
        for (let k = 0; k < half; k++) {
          const a = block + k
          const b = a + half
          const c = cos[k * step]
          const s = sin[k * step]
          const tr = re[b] * c + im[b] * s
          const ti = im[b] * c - re[b] * s
          re[b] = re[a] - tr
          im[b] = im[a] - ti
          re[a] += tr
          im[a] += ti
        }
      }
    }
    // A full-scale sine reads as 1 after correcting for the Hann window.
    for (let i = 0; i < size / 2; i++) out[i] = Math.hypot(re[i], im[i]) * (4 / size)
  }
}
