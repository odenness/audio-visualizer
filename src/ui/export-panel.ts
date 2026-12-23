import type { Track } from '../audio/player.ts'
import { findExportProblem, runExport } from '../export/export.ts'
import { outputSize, type Settings } from '../settings.ts'
import { element, formatTime } from './dom.ts'

interface Source {
  track: Track | null
  settings: Settings
  image: Blob | null
}

export function createExportPanel(read: () => Source, onStart: () => void) {
  const button = element<HTMLButtonElement>('export')
  const summary = element('export-summary')
  const status = element('export-status')
  const progress = element<HTMLProgressElement>('progress')
  const progressText = element('progress-text')
  let running: AbortController | null = null
  let latestCheck = 0

  const report = (message: string, isError = false) => {
    status.textContent = message
    status.classList.toggle('error', isError)
  }

  /** Updates the summary and whether this song and size can be exported here. */
  async function refresh() {
    const { track, settings } = read()
    const check = ++latestCheck
    const { width, height } = outputSize(settings)
    if (!track) {
      button.disabled = true
      summary.textContent = `${width} × ${height}, ${settings.fps} fps. Choose a song to export.`
      return
    }
    const problem = await findExportProblem(
      { width, height, fps: Number(settings.fps) },
      { channels: track.channels.length, sampleRate: track.buffer.sampleRate },
    )
    if (check !== latestCheck) return
    button.disabled = problem !== null
    summary.textContent = problem ?? `${width} × ${height}, ${settings.fps} fps, ${formatTime(track.buffer.duration)} long`
  }

  async function start() {
    const { track, settings, image } = read()
    if (!track || running) return
    const name = fileName(settings.title || track.name)
    const file = await chooseFile(name)
    if (file === 'dismissed') return

    running = new AbortController()
    onStart()
    report('')
    button.hidden = true
    element('export-progress').hidden = false
    progress.value = 0
    progressText.textContent = 'Starting'
    const startedAt = performance.now()
    const { width, height } = outputSize(settings)
    try {
      const result = await runExport(
        { analysis: track.analysis, channels: track.channels, settings, image, width, height, fps: Number(settings.fps), file },
        (frame, frames) => {
          const done = frame / frames
          const left = ((performance.now() - startedAt) / 1000) * (1 / done - 1)
          progress.value = done
          progressText.textContent = `${Math.floor(done * 100)}%, ${formatTime(left)} left`
        },
        running.signal,
      )
      if (result.status === 'cancelled') {
        await removeIfEmpty(file)
        report('Export cancelled.')
      } else {
        if (result.blob) download(result.blob, name)
        report(`Saved ${file?.name ?? name} in ${formatTime((performance.now() - startedAt) / 1000)}.`)
      }
    } catch (error) {
      await removeIfEmpty(file)
      report(`Export failed. ${error instanceof Error ? error.message : error}`, true)
    } finally {
      running = null
      element('export-progress').hidden = true
      button.hidden = false
    }
  }

  button.addEventListener('click', () => void start())
  element('cancel').addEventListener('click', () => {
    progressText.textContent = 'Cancelling'
    running?.abort()
  })
  window.addEventListener('beforeunload', (event) => {
    if (running) event.preventDefault()
  })
  return { refresh }
}

type SavePicker = (options: object) => Promise<FileSystemFileHandle>

/** Asks where to save. Returns null where the browser can only download from memory. */
async function chooseFile(name: string): Promise<FileSystemFileHandle | null | 'dismissed'> {
  const picker = (window as { showSaveFilePicker?: SavePicker }).showSaveFilePicker
  if (!picker) return null
  try {
    return await picker.call(window, {
      suggestedName: name, types: [{ description: 'MP4 video', accept: { 'video/mp4': ['.mp4'] } }],
    })
  } catch (error) {
    return error instanceof DOMException && error.name === 'AbortError' ? 'dismissed' : null
  }
}

/** The save dialog creates an empty file. Remove it, but never one that has contents. */
async function removeIfEmpty(file: FileSystemFileHandle | null): Promise<void> {
  if (!file) return
  try {
    if ((await file.getFile()).size === 0) await (file as unknown as { remove?(): Promise<void> }).remove?.()
  } catch {
    // Leaving an empty file behind is harmless.
  }
}

export function fileName(title: string): string {
  const safe = title.replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').trim().replace(/^\.+/, '')
  return `${safe.slice(0, 100) || 'visual'}.mp4`
}

function download(blob: Blob, name: string): void {
  const url = URL.createObjectURL(blob)
  Object.assign(document.createElement('a'), { href: url, download: name }).click()
  setTimeout(() => URL.revokeObjectURL(url), 60_000)
}
