export const MODES = ['mirror', 'radial', 'waveform', 'particles', 'nebula', 'tunnel', 'terrain'] as const
export const SCHEMES = ['rainbow', 'custom', 'gradient', 'mono', 'image'] as const
export const ASPECTS = ['16:9', '9:16', '1:1', '4:3', '21:9', 'custom'] as const
export const QUALITIES = ['720', '1080', '2160'] as const
export const FRAME_RATES = ['30', '60'] as const
export const FITS = ['cover', 'contain'] as const
export const TEXT_POSITIONS = ['bottom-left', 'bottom-center', 'top-left', 'center'] as const

export type Mode = (typeof MODES)[number]
export type Scheme = (typeof SCHEMES)[number]

export interface Settings {
  mode: Mode
  scheme: Scheme
  color1: string
  color2: string
  color3: string
  scale: number
  sensitivity: number
  thickness: number
  barCount: number
  glow: number
  reduceFlashing: boolean
  fit: (typeof FITS)[number]
  dim: number
  backgroundScale: number
  title: string
  artist: string
  textPosition: (typeof TEXT_POSITIONS)[number]
  aspect: (typeof ASPECTS)[number]
  customWidth: number
  customHeight: number
  quality: (typeof QUALITIES)[number]
  fps: (typeof FRAME_RATES)[number]
}

export const DEFAULTS: Readonly<Settings> = {
  mode: 'mirror',
  scheme: 'custom',
  color1: '#ff5d73',
  color2: '#ffb84d',
  color3: '#4dd6c1',
  scale: 1,
  sensitivity: 1,
  thickness: 1,
  barCount: 64,
  glow: 0.6,
  reduceFlashing: false,
  fit: 'cover',
  dim: 0.35,
  backgroundScale: 1,
  title: '',
  artist: '',
  textPosition: 'bottom-left',
  aspect: '16:9',
  customWidth: 1920,
  customHeight: 1080,
  quality: '1080',
  fps: '60',
}

export const RANGES = {
  scale: [0.4, 1.6],
  sensitivity: [0.4, 2],
  thickness: [0.3, 1.4],
  barCount: [16, 128],
  glow: [0, 1.5],
  dim: [0, 0.9],
  backgroundScale: [1, 2.5],
  customWidth: [240, 4096],
  customHeight: [240, 4096],
} as const satisfies Partial<Record<keyof Settings, readonly [number, number]>>

const CHOICES = {
  mode: MODES,
  scheme: SCHEMES,
  fit: FITS,
  textPosition: TEXT_POSITIONS,
  aspect: ASPECTS,
  quality: QUALITIES,
  fps: FRAME_RATES,
} as const satisfies Partial<Record<keyof Settings, readonly string[]>>

export const PRESETS = {
  neon: { scheme: 'custom', color1: '#ff0080', color2: '#00ff80', color3: '#8000ff' },
  ocean: { scheme: 'gradient', color1: '#006994', color2: '#7fe3ff', color3: '#b3e5fc' },
  sunset: { scheme: 'gradient', color1: '#ff4081', color2: '#ffb050', color3: '#ffcc02' },
  cyberpunk: { scheme: 'custom', color1: '#ff006e', color2: '#00ffff', color3: '#ffbe0b' },
} as const satisfies Record<string, Partial<Settings>>

/** Returns `value` if it is valid for `key`, otherwise undefined. Numbers are clamped. */
function validate(key: keyof Settings, value: unknown): unknown {
  if (key in CHOICES) {
    return (CHOICES[key as keyof typeof CHOICES] as readonly unknown[]).includes(value) ? value : undefined
  }
  if (key in RANGES) {
    if (typeof value !== 'number' || !Number.isFinite(value)) return undefined
    const [min, max] = RANGES[key as keyof typeof RANGES]
    const clamped = Math.min(max, Math.max(min, value))
    return key === 'barCount' || key.startsWith('custom') ? Math.round(clamped) : clamped
  }
  if (key.startsWith('color')) return /^#[\da-f]{6}$/i.test(String(value)) ? value : undefined
  if (typeof value !== typeof DEFAULTS[key]) return undefined
  return typeof value === 'string' ? value.slice(0, 120) : value
}

/** Applies untrusted changes, ignoring unknown keys and invalid values. */
export function applyChanges(current: Settings, changes: unknown): Settings {
  const next: Record<string, unknown> = { ...current }
  if (typeof changes === 'object' && changes !== null) {
    const incoming = changes as Record<string, unknown>
    for (const key of Object.keys(DEFAULTS) as (keyof Settings)[]) {
      const value = key in incoming ? validate(key, incoming[key]) : undefined
      if (value !== undefined) next[key] = value
    }
  }
  return next as unknown as Settings
}

const ASPECT_RATIOS = { '16:9': 16 / 9, '9:16': 9 / 16, '1:1': 1, '4:3': 4 / 3, '21:9': 64 / 27 } as const
/** Widest frame H.264 hardware encoders commonly accept. */
const MAX_SIDE = 4096
const even = (value: number) => Math.round(value / 2) * 2

/** Exact pixel size of the exported video. H.264 needs even dimensions. */
export function outputSize(settings: Settings): { width: number; height: number } {
  if (settings.aspect === 'custom') {
    return { width: even(settings.customWidth), height: even(settings.customHeight) }
  }
  const ratio = ASPECT_RATIOS[settings.aspect]
  const short = Number(settings.quality)
  const width = ratio >= 1 ? short * ratio : short
  const height = ratio >= 1 ? short : short / ratio
  const shrink = Math.min(1, MAX_SIDE / Math.max(width, height))
  return { width: even(width * shrink), height: even(height * shrink) }
}
