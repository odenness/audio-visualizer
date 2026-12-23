import { expect, test, type Page } from '@playwright/test'
import { createDemoTune } from '../../src/audio/demo.ts'
import { MODES } from '../../src/settings.ts'

let problems: string[]
test.beforeEach(async ({ page }) => {
  problems = []
  page.on('pageerror', (error) => problems.push(error.message))
  page.on('console', (message) => {
    if (message.type() === 'error' || message.type() === 'warning') problems.push(message.text())
  })
  await page.goto('/')
})
test.afterEach(() => expect(problems).toEqual([]))

function wav(seconds: number): Buffer {
  const [left] = createDemoTune(seconds)
  const file = Buffer.alloc(44 + left.length * 2)
  file.write('RIFF', 0)
  file.writeUInt32LE(36 + left.length * 2, 4)
  file.write('WAVEfmt ', 8)
  file.writeUInt32LE(16, 16)
  file.writeUInt16LE(1, 20)
  file.writeUInt16LE(1, 22)
  file.writeUInt32LE(48000, 24)
  file.writeUInt32LE(96000, 28)
  file.writeUInt16LE(2, 32)
  file.writeUInt16LE(16, 34)
  file.write('data', 36)
  file.writeUInt32LE(left.length * 2, 40)
  left.forEach((value, i) => file.writeInt16LE(Math.round(Math.max(-1, Math.min(1, value)) * 32767), 44 + i * 2))
  return file
}
const openSong = async (page: Page, seconds = 3) => {
  await page.setInputFiles('#audio-file', { name: 'My song.wav', mimeType: 'audio/wav', buffer: wav(seconds) })
  await expect(page.locator('#track-name')).toHaveText('My song')
  await expect(page.locator('#export')).toBeEnabled()
}
/** Swaps the save dialog, which tests cannot click, for a real file in the browser's private storage. */
const useStoredFile = (page: Page, contents = '') => page.evaluate(async (contents) => {
  const root = await navigator.storage.getDirectory()
  const handle = await root.getFileHandle('out.mp4', { create: true })
  const writable = await handle.createWritable()
  await writable.write(contents)
  await writable.close()
  Object.assign(window, { showSaveFilePicker: async () => handle })
}, contents)
const storedText = (page: Page) => page.evaluate(async () => {
  const root = await navigator.storage.getDirectory()
  try { return await (await (await root.getFileHandle('out.mp4')).getFile()).text() } catch { return null }
})

test('plays, pauses, seeks and shows every look', async ({ page }) => {
  await openSong(page, 10)
  await page.getByRole('button', { name: 'Play', exact: true }).dblclick()
  await page.getByRole('button', { name: 'Play', exact: true }).click()
  await expect.poll(async () => Number(await page.locator('#seek').inputValue())).toBeGreaterThan(0.3)
  for (const mode of MODES) {
    await page.locator(`input[value="${mode}"]`).check()
    await page.waitForTimeout(80)
  }
  await page.getByRole('button', { name: 'Pause' }).click()
  // The slider catches up on the next drawn frame.
  await page.waitForTimeout(100)
  const paused = await page.locator('#seek').inputValue()
  await page.waitForTimeout(200)
  expect(await page.locator('#seek').inputValue()).toBe(paused)
  await page.locator('#seek').fill('8')
  await expect(page.locator('#elapsed')).toHaveText('0:08')
})

test('reaches the end and can play again', async ({ page }) => {
  await openSong(page, 1)
  await page.getByRole('button', { name: 'Play', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Pause' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Play', exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Play', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Pause' })).toBeVisible()
})

test('downloads an MP4 where the browser has no save dialog', async ({ page }) => {
  await page.evaluate(() => Object.assign(window, { showSaveFilePicker: undefined }))
  await openSong(page, 2)
  await page.locator('[name="title"]').fill('Night / Drive')
  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Export MP4' }).click()
  expect((await download).suggestedFilename()).toBe('Night Drive.mp4')
  await expect(page.locator('#export-status')).toContainText('Saved Night Drive.mp4')
})

test('saves straight to the chosen file', async ({ page }) => {
  await openSong(page, 2)
  await useStoredFile(page)
  await page.locator('[name="aspect"]').selectOption('9:16')
  await page.getByRole('button', { name: 'Export MP4' }).click()
  await expect(page.locator('#export-status')).toContainText('Saved out.mp4')
  const file = await page.evaluate(async () => {
    const { inspect } = await import(/* @vite-ignore */ '/tests/browser/inspect.ts' as string)
    const root = await navigator.storage.getDirectory()
    return inspect(await (await root.getFileHandle('out.mp4')).getFile())
  })
  expect(file).toMatchObject({ width: 1080, height: 1920, frames: 120, audioCodec: 'aac' })
})

test('cancelling keeps the file that was going to be replaced', async ({ page }) => {
  await openSong(page, 24)
  await useStoredFile(page, 'my earlier video')
  await page.getByRole('button', { name: 'Export MP4' }).click()
  await expect(page.locator('#progress-text')).toContainText('left')
  await page.getByRole('button', { name: 'Cancel' }).click()
  await expect(page.locator('#export-status')).toHaveText('Export cancelled.')
  await expect(page.getByRole('button', { name: 'Export MP4' })).toBeEnabled()
  expect(await storedText(page)).toBe('my earlier video')
})

test('cancelling a new export leaves no empty file behind', async ({ page }) => {
  await openSong(page, 24)
  await useStoredFile(page)
  await page.getByRole('button', { name: 'Export MP4' }).click()
  await expect(page.locator('#progress-text')).toContainText('left')
  await page.getByRole('button', { name: 'Cancel' }).click()
  await expect(page.locator('#export-status')).toHaveText('Export cancelled.')
  expect(await storedText(page)).toBeNull()
})

test('explains bad files and keeps the current song', async ({ page }) => {
  await openSong(page)
  await page.setInputFiles('#audio-file', { name: 'broken.mp3', mimeType: 'audio/mpeg', buffer: Buffer.from('not audio') })
  await expect(page.locator('#notice')).toContainText('couldn’t be read as audio')
  await expect(page.locator('#track-name')).toHaveText('My song')
  await page.setInputFiles('#image-file', { name: 'broken.png', mimeType: 'image/png', buffer: Buffer.from('not a picture') })
  await expect(page.locator('#notice')).toContainText('couldn’t be opened')
})

test('blocks export with a reason when MP4 is unsupported', async ({ page }) => {
  await page.evaluate(() => Object.assign(window, { VideoEncoder: undefined }))
  await page.getByRole('button', { name: 'Try the demo tune' }).click()
  await expect(page.locator('#export-summary')).toContainText('Open this page in Chrome or Edge')
  await expect(page.locator('#export')).toBeDisabled()
  await expect(page.locator('#play')).toBeEnabled()
})

test('remembers the look, and survives damaged saved settings', async ({ page }) => {
  await page.locator('input[value="tunnel"]').check()
  await page.locator('[data-preset="ocean"]').click()
  await page.reload()
  await expect(page.locator('input[value="tunnel"]')).toBeChecked()
  await expect(page.locator('[name="scheme"]')).toHaveValue('gradient')
  await page.evaluate(() => localStorage.setItem('audio-visualizer-settings', '{"mode":7,'))
  await page.reload()
  await expect(page.locator('input[value="mirror"]')).toBeChecked()
})

test('custom sizes can be typed and are clamped', async ({ page }) => {
  await page.locator('[name="aspect"]').selectOption('custom')
  await page.locator('[name="customWidth"]').fill('801')
  await expect(page.locator('#export-summary')).toContainText('802 × 1080')
  await page.locator('[name="customWidth"]').fill('9')
  await expect(page.locator('#export-summary')).toContainText('802 × 1080')
  await page.locator('[name="customWidth"]').fill('99999')
  await page.locator('[name="customWidth"]').blur()
  await expect(page.locator('[name="customWidth"]')).toHaveValue('4096')
})
