/** A short generated tune, so the visuals can be tried without a file. */
export function createDemoTune(seconds = 24, sampleRate = 48000): Float32Array[] {
  const length = Math.floor(seconds * sampleRate)
  const left = new Float32Array(length)
  const right = new Float32Array(length)
  const beat = 60 / 112
  const chords = [[220, 261.63, 329.63], [174.61, 220, 261.63], [130.81, 196, 329.63], [196, 246.94, 293.66]]
  const wave = (frequency: number, t: number) => Math.sin(2 * Math.PI * frequency * t)
  let noise = 1
  for (let i = 0; i < length; i++) {
    const t = i / sampleRate
    const inBeat = t % beat
    const inHalf = (t + beat / 2) % beat
    const chord = chords[Math.floor(t / (beat * 4)) % chords.length]
    noise = (noise * 16807) % 2147483647
    const hiss = (noise / 2147483647) * 2 - 1

    const kick = Math.sin(2 * Math.PI * (48 * inBeat + 6 * (1 - Math.exp(-inBeat * 28)))) * Math.exp(-inBeat * 9)
    const hat = hiss * Math.exp(-inHalf * 60) * 0.16
    const bass = wave(chord[0] / 4, t) * 0.22 * (1 - Math.exp(-inBeat * 12))
    const step = Math.floor(t / (beat / 2))
    const inStep = t % (beat / 2)
    const note = chord[step % 3] * (step % 4 === 3 ? 4 : 2)
    const pluck = (wave(note, t) + 0.4 * wave(note * 2, t)) * Math.exp(-inStep * 9) * 0.16
    const pad = chord.reduce((sum, f) => sum + wave(f, t) + 0.3 * wave(f * 2.003, t), 0) * 0.035
    const fade = Math.min(1, t * 4, (seconds - t) * 1.5)
    const centre = kick * 0.5 + bass + pad
    const pan = step % 2 ? 0.7 : 0.3
    left[i] = (centre + hat + pluck * pan * 1.4) * fade * 0.85
    right[i] = (centre + hat + pluck * (1 - pan) * 1.4) * fade * 0.85
  }
  return [left, right]
}
