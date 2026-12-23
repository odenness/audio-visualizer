import { describe, expect, it } from 'vitest'
import { analyse, BAND_COUNT, bandFrequency, MIN_FLASH_GAP, spaceOut } from '../../src/audio/analysis.ts'
import { bandsAt, pulseAt, toBars, travelAt, WAVE_POINTS, waveAt } from '../../src/audio/frame.ts'
import { createDemoTune } from '../../src/audio/demo.ts'

const RATE = 48000
const tone = (hz: number, seconds = 1, gain = 0.5) =>
  Float32Array.from({ length: seconds * RATE }, (_, i) => gain * Math.sin((2 * Math.PI * hz * i) / RATE))

const loudestBand = (hz: number) => {
  const bands = new Float32Array(BAND_COUNT)
  bandsAt(analyse([tone(hz)], RATE), 0.5, bands)
  return bands.indexOf(Math.max(...bands))
}

describe('frequency bands', () => {
  it.each([60, 110, 440, 1000, 5000, 12000])('places a %i Hz tone in the matching band', (hz) => {
    const found = bandFrequency(loudestBand(hz) + 0.5)
    // Below about 100 Hz a 4096-point window cannot separate neighbouring bands.
    const tolerance = hz < 150 ? 0.25 : 0.08
    expect(Math.abs(found - hz) / hz).toBeLessThan(tolerance)
  })

  it('stays between 0 and 1', () => {
    const { bands } = analyse(createDemoTune(4), RATE)
    expect(bands.every((v) => v >= 0 && v <= 1)).toBe(true)
    expect(Math.max(...bands)).toBeGreaterThan(0.7)
  })

  it('treats silence as silence', () => {
    const result = analyse([new Float32Array(RATE)], RATE)
    expect(result.bands.every((v) => v === 0)).toBe(true)
    expect(result.beats).toHaveLength(0)
  })

  it('handles an extremely short clip', () => {
    expect(analyse([new Float32Array(10).fill(0.5)], RATE).frameCount).toBeGreaterThan(0)
  })

  it.each([16, 50, 128])('resamples to %i bars without losing a flat level', (count) => {
    const bars = toBars(new Float32Array(BAND_COUNT).fill(0.5), count)
    expect(bars).toHaveLength(count)
    expect(bars.every((v) => Math.abs(v - 0.5) < 1e-6)).toBe(true)
  })
})

describe('beats', () => {
  it('finds each click of a click track within one 60 fps frame', () => {
    const track = new Float32Array(RATE * 5)
    const expected = [0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4]
    for (const time of expected) {
      for (let i = 0; i < 1500; i++) track[time * RATE + i] = Math.sin(i * 0.02) * Math.exp(-i / 300)
    }
    const beats = [...analyse([track], RATE).beats]
    expect(beats).toHaveLength(expected.length)
    beats.forEach((beat, i) => expect(Math.abs(beat - expected[i])).toBeLessThanOrEqual(1 / 60 + 1e-6))
  })

  it('never allows more than three flashes in any second', () => {
    const rapid = Array.from({ length: 200 }, (_, i) => i * 0.05)
    const flashes = spaceOut(rapid, MIN_FLASH_GAP)
    for (const start of flashes) {
      expect(flashes.filter((t) => t >= start && t < start + 1).length).toBeLessThanOrEqual(3)
    }
  })

  it('pulses on the beat and then decays', () => {
    const beats = Float32Array.of(1, 2)
    expect(pulseAt(beats, 0.9, 0.2)).toBe(0)
    expect(pulseAt(beats, 1, 0.2)).toBeCloseTo(1)
    expect(pulseAt(beats, 1.4, 0.2)).toBeLessThan(0.2)
    expect(pulseAt(beats, 2, 0.2)).toBeCloseTo(1)
  })
})

describe('time lookups', () => {
  const analysis = analyse(createDemoTune(3), RATE)

  it('gives the same answer for the same time in any order', () => {
    const first = new Float32Array(BAND_COUNT)
    const again = new Float32Array(BAND_COUNT)
    bandsAt(analysis, 1.234, first)
    bandsAt(analysis, 2.5, again)
    bandsAt(analysis, 1.234, again)
    expect(again).toEqual(first)
  })

  it('only ever travels forwards', () => {
    let previous = -1
    for (let t = 0; t < 3; t += 0.05) {
      expect(travelAt(analysis, t)).toBeGreaterThan(previous)
      previous = travelAt(analysis, t)
    }
  })

  it('returns the real waveform, starting at a rising zero crossing', () => {
    const wave = new Float32Array(WAVE_POINTS)
    waveAt(analyse([tone(200)], RATE), 0.5, wave)
    expect(Math.abs(wave[0])).toBeLessThan(0.05)
    expect(wave[4]).toBeGreaterThan(wave[0])
    expect(Math.max(...wave)).toBeCloseTo(0.5, 1)
    expect(Math.min(...wave)).toBeCloseTo(-0.5, 1)
  })

  it('is silent outside the song', () => {
    const bands = new Float32Array(BAND_COUNT).fill(1)
    bandsAt(analysis, -1, bands)
    expect(bands.every((v) => v === 0)).toBe(true)
  })
})
