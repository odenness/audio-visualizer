import { expect, test } from '@playwright/test'
import { MODES, SCHEMES } from '../../src/settings.ts'

/** Draws frames directly and returns their pixels, bypassing the interface. */
test.beforeEach(async ({ page }) => {
  await page.goto('/tests/browser/blank.html')
  await page.evaluate(async () => {
    const load = (path: string) => import(/* @vite-ignore */ path)
    const { analyse } = await load('/src/audio/analysis.ts')
    const { createDemoTune } = await load('/src/audio/demo.ts')
    const { Renderer } = await load('/src/render/renderer.ts')
    const { DEFAULTS } = await load('/src/settings.ts')
    const analysis = analyse(createDemoTune(6), 48000)
    const renderer = new Renderer(new OffscreenCanvas(480, 270))
    Object.assign(window, {
      draw(changes: object, time: number, width = 480, height = 270) {
        renderer.resize(width, height)
        renderer.render(analysis, { ...DEFAULTS, ...changes }, time)
        const flat = new OffscreenCanvas(width, height).getContext('2d')!
        flat.drawImage(renderer.canvas, 0, 0)
        return flat.getImageData(0, 0, width, height).data
      },
      difference(a: Uint8ClampedArray, b: Uint8ClampedArray) {
        let sum = 0
        for (let i = 0; i < a.length; i++) sum += Math.abs(a[i] - b[i])
        return sum / a.length
      },
      renderer,
    })
  })
})

for (const mode of MODES) {
  test(`${mode} draws, moves, repeats exactly and works with every colour scheme`, async ({ page }) => {
    const result = await page.evaluate(({ mode, schemes }) => {
      const { draw, difference } = window as any
      const first = draw({ mode }, 3.2)
      const silent = draw({ mode }, 99)
      const later = draw({ mode }, 3.9)
      const again = draw({ mode }, 3.2)
      const looks = schemes.map((scheme) => draw({ mode, scheme }, 3.2))
      return {
        repeat: difference(first, again),
        motion: difference(first, later),
        reacts: difference(first, silent),
        schemes: looks.slice(1).map((look, i) => difference(look, looks[i])),
      }
    }, { mode, schemes: SCHEMES.filter((s) => s !== 'image') })
    expect(result.repeat).toBe(0)
    expect(result.motion).toBeGreaterThan(0.3)
    expect(result.reacts).toBeGreaterThan(0.3)
    for (const change of result.schemes) expect(change).toBeGreaterThan(0.2)
  })
}

test('looks the same at preview size and at export size', async ({ page }) => {
  const differences = await page.evaluate((modes) => {
    const { draw, difference } = window as any
    const shrink = (pixels: Uint8ClampedArray<ArrayBuffer>, width: number, height: number) => {
      const full = new OffscreenCanvas(width, height)
      full.getContext('2d')!.putImageData(new ImageData(pixels, width, height), 0, 0)
      const small = new OffscreenCanvas(48, 27).getContext('2d')!
      small.imageSmoothingQuality = 'high'
      small.drawImage(full, 0, 0, 48, 27)
      return small.getImageData(0, 0, 48, 27).data
    }
    return modes.map((mode) => difference(
      shrink(draw({ mode }, 3.2, 960, 540), 960, 540), shrink(draw({ mode }, 3.2, 1920, 1080), 1920, 1080),
    ))
  }, [...MODES])
  for (const difference of differences) expect(difference).toBeLessThan(3)
})

test('takes colours from a background image without stretching it', async ({ page }) => {
  const result = await page.evaluate(async () => {
    const { draw, renderer } = window as any
    const image = new OffscreenCanvas(100, 100)
    const context = image.getContext('2d')!
    context.fillStyle = '#d02020'
    context.fillRect(0, 0, 100, 50)
    context.fillStyle = '#2040d0'
    context.fillRect(0, 50, 100, 50)
    renderer.setImage(await createImageBitmap(image))
    const look = { mode: 'waveform', dim: 0, glow: 0, thickness: 0.3 }
    const at = (pixels: Uint8ClampedArray, x: number, y: number) => [...pixels.slice((y * 480 + x) * 4, (y * 480 + x) * 4 + 3)]
    const cover = draw({ ...look, fit: 'cover' }, 99)
    const contain = draw({ ...look, fit: 'contain' }, 99)
    return { top: at(cover, 5, 5), bottom: at(cover, 5, 265), side: at(contain, 5, 20), inside: at(contain, 240, 20) }
  })
  expect(result.top[0]).toBeGreaterThan(150)
  expect(result.bottom[2]).toBeGreaterThan(150)
  expect(Math.max(...result.side)).toBeLessThan(40)
  expect(result.inside[0]).toBeGreaterThan(150)
})
