import { expect, test } from '@playwright/test'

/**
 * Exports through the real worker, then reads the finished file back and checks
 * what is actually inside it.
 */
async function exportAndInspect(page: import('@playwright/test').Page, options: {
  width: number; height: number; fps: number; seconds: number; clicks?: number[]
}) {
  await page.goto('/tests/browser/blank.html')
  return page.evaluate(async ({ width, height, fps, seconds, clicks }) => {
    const load = (path: string) => import(/* @vite-ignore */ path)
    const { analyse } = await load('/src/audio/analysis.ts')
    const { createDemoTune } = await load('/src/audio/demo.ts')
    const { runExport } = await load('/src/export/export.ts')
    const { DEFAULTS } = await load('/src/settings.ts')
    const { inspect } = await load('/tests/browser/inspect.ts')
    const rate = 48000
    let channels: Float32Array[] = createDemoTune(seconds)
    if (clicks) {
      const track = new Float32Array(seconds * rate)
      for (const t of clicks) for (let i = 0; i < 2400; i++) track[t * rate + i] = 0.9 * Math.sin(i * 0.05) * Math.exp(-i / 500)
      channels = [track, track.slice()]
    }
    const settings = clicks ? { ...DEFAULTS, mode: 'nebula', glow: 1.5 } : DEFAULTS
    const result = await runExport(
      { analysis: analyse(channels, rate), channels, settings, image: null, width, height, fps, file: null },
      () => {}, new AbortController().signal,
    )
    return inspect(result.blob, clicks !== undefined)
  }, options)
}

for (const [name, width, height, fps, seconds] of [
  ['1080p at 60 fps', 1920, 1080, 60, 3],
  ['4K at 30 fps', 3840, 2160, 30, 2],
  ['vertical 1080p at 30 fps', 1080, 1920, 30, 3],
] as const) {
  test(`exports ${name}`, async ({ page }) => {
    const file = await exportAndInspect(page, { width, height, fps, seconds })
    expect(file).toMatchObject({ width, height, videoCodec: 'avc', audioCodec: 'aac', channels: 2, sampleRate: 48000 })
    expect(file.frames).toBe(fps * seconds)
    expect(Math.abs(file.fps - fps)).toBeLessThan(0.1)
    expect(Math.abs(file.duration - seconds)).toBeLessThan(0.1)
    expect(file.peak).toBeGreaterThan(0.2)
  })
}

test('keeps picture and sound within one frame of each other', async ({ page }) => {
  const clicks = [0.5, 1.25, 2, 2.75]
  const file = await exportAndInspect(page, { width: 640, height: 360, fps: 60, seconds: 4, clicks })
  console.log('sound', file.soundOnsets, 'picture', file.pictureOnsets)
  expect(file.soundOnsets).toHaveLength(clicks.length)
  expect(file.pictureOnsets).toHaveLength(clicks.length)
  file.soundOnsets.forEach((sound: number, i: number) => {
    expect(Math.abs(sound - clicks[i])).toBeLessThan(0.01)
    expect(Math.abs(file.pictureOnsets[i] - sound)).toBeLessThanOrEqual(1 / 60 + 0.002)
  })
})
