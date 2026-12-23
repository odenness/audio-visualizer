import type { Settings } from '../settings.ts'

export type Rgb = [number, number, number]
export const PALETTE_SIZE = 256

export const hexToRgb = (hex: string): Rgb => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as Rgb

const mix = (a: Rgb, b: Rgb, t: number): Rgb => [0, 1, 2].map((i) => a[i] + (b[i] - a[i]) * t) as Rgb

/** Samples evenly spaced stops at `t` between 0 and 1. */
function sampleStops(stops: Rgb[], t: number): Rgb {
  if (stops.length === 1) return stops[0]
  const position = t * (stops.length - 1)
  const index = Math.min(stops.length - 2, Math.floor(position))
  return mix(stops[index], stops[index + 1], position - index)
}

function hue(degrees: number): Rgb {
  const channel = (offset: number) => {
    const k = (offset + degrees / 30) % 12
    return 255 * (0.6 - 0.4 * Math.max(-1, Math.min(k - 3, 9 - k, 1)))
  }
  return [channel(0), channel(8), channel(4)]
}

/**
 * Every scheme becomes one strip of colours. Modes only read the strip, so any
 * scheme works with any mode.
 */
export function buildPalette(settings: Settings, imageColors: Rgb[]): Uint8Array {
  const chosen = [settings.color1, settings.color2, settings.color3].map(hexToRgb)
  const colorAt = (t: number): Rgb => {
    switch (settings.scheme) {
      case 'rainbow': return hue(t * 330)
      case 'custom': return sampleStops(chosen, t)
      case 'gradient': return sampleStops(chosen.slice(0, 2), t)
      case 'mono': return sampleStops([mix(chosen[0], [255, 255, 255], 0.55), chosen[0]], t)
      case 'image': return sampleStops(imageColors.length > 0 ? imageColors : chosen, t)
    }
  }
  const strip = new Uint8Array(PALETTE_SIZE * 4)
  for (let i = 0; i < PALETTE_SIZE; i++) {
    const [r, g, b] = colorAt(i / (PALETTE_SIZE - 1))
    strip.set([Math.round(r), Math.round(g), Math.round(b), 255], i * 4)
  }
  return strip
}

/** Picks up to four distinct, vivid colours from RGBA pixels, ordered dark to light. */
export function extractColors(pixels: Uint8ClampedArray): Rgb[] {
  const buckets = new Map<number, { sum: Rgb; count: number }>()
  for (let i = 0; i < pixels.length; i += 4) {
    if (pixels[i + 3] < 128) continue
    const key = ((pixels[i] >> 5) << 6) | ((pixels[i + 1] >> 5) << 3) | (pixels[i + 2] >> 5)
    const bucket = buckets.get(key) ?? { sum: [0, 0, 0] as Rgb, count: 0 }
    for (let c = 0; c < 3; c++) bucket.sum[c] += pixels[i + c]
    bucket.count++
    buckets.set(key, bucket)
  }
  const candidates = [...buckets.values()]
    .map(({ sum, count }) => {
      const color = sum.map((v) => v / count) as Rgb
      const max = Math.max(...color)
      const saturation = max === 0 ? 0 : (max - Math.min(...color)) / max
      return { color, score: Math.sqrt(count) * (0.15 + saturation) * (0.1 + max / 255) }
    })
    .sort((a, b) => b.score - a.score)

  const picked: Rgb[] = []
  for (const { color } of candidates) {
    if (picked.every((other) => Math.hypot(...color.map((v, i) => v - other[i])) > 60)) picked.push(color)
    if (picked.length === 4) break
  }
  const brightness = (c: Rgb) => 0.3 * c[0] + 0.59 * c[1] + 0.11 * c[2]
  // Very dark colours would vanish against the dimmed background, so lift them.
  return picked
    .map((c): Rgb => {
      const lift = Math.max(1, 110 / Math.max(1, ...c))
      return c.map((v) => Math.min(255, v * lift)) as Rgb
    })
    .sort((a, b) => brightness(a) - brightness(b))
}
