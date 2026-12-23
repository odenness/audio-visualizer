import { describe, expect, it } from 'vitest'
import { applyChanges, ASPECTS, DEFAULTS, outputSize, QUALITIES } from '../../src/settings.ts'

describe('settings', () => {
  it('ignores unknown keys, wrong types and invalid choices', () => {
    const changes = { mode: 'nope', color1: 'red', scale: 'big', extra: 1, reduceFlashing: 'yes', glow: NaN }
    expect(applyChanges(DEFAULTS, changes)).toEqual(DEFAULTS)
    expect(applyChanges(DEFAULTS, null)).toEqual(DEFAULTS)
  })

  it('clamps numbers to their range', () => {
    expect(applyChanges(DEFAULTS, { barCount: 9999 }).barCount).toBe(128)
    expect(applyChanges(DEFAULTS, { customWidth: 1 }).customWidth).toBe(240)
  })
})

describe('output size', () => {
  it.each([
    ['16:9', '720', 1280, 720],
    ['16:9', '1080', 1920, 1080],
    ['16:9', '2160', 3840, 2160],
    ['9:16', '1080', 1080, 1920],
    ['1:1', '1080', 1080, 1080],
    ['4:3', '1080', 1440, 1080],
    ['21:9', '1080', 2560, 1080],
  ] as const)('%s at %s is %i × %i', (aspect, quality, width, height) => {
    expect(outputSize({ ...DEFAULTS, aspect, quality })).toEqual({ width, height })
  })

  it('is always even and within the encoder limit', () => {
    for (const aspect of ASPECTS) {
      for (const quality of QUALITIES) {
        const { width, height } = outputSize({ ...DEFAULTS, aspect, quality, customWidth: 1001, customHeight: 777 })
        expect([width % 2, height % 2]).toEqual([0, 0])
        expect(Math.max(width, height)).toBeLessThanOrEqual(4096)
      }
    }
  })
})
