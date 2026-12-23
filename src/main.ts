import { analyse, type Analysis } from './audio/analysis.ts'
import { decodeAudio, SAMPLE_RATE } from './audio/decode.ts'
import { createDemoTune } from './audio/demo.ts'
import { createTrack, Player, type Track } from './audio/player.ts'
import { Renderer } from './render/renderer.ts'
import { outputSize, type Settings } from './settings.ts'
import { createControls } from './ui/controls.ts'
import { element, formatTime } from './ui/dom.ts'
import { createExportPanel } from './ui/export-panel.ts'

const app = element('app')
const stage = element('stage')
const notice = element('notice')
const playButton = element<HTMLButtonElement>('play')
const seek = element<HTMLInputElement>('seek')
const audioInput = element<HTMLInputElement>('audio-file')
const imageInput = element<HTMLInputElement>('image-file')

const IDLE_TIME = 4.35
let track: Track | null = null
let image: Blob | null = null
let loadNumber = 0
let renderer: Renderer | null = null
let needsDraw = true
/** Shown quietly behind the welcome text, so the page opens with a real preview. */
let idle: Analysis | null = analyse(createDemoTune(6), SAMPLE_RATE)

const player = new Player(() => {
  playButton.classList.toggle('playing', player.playing)
  playButton.setAttribute('aria-label', player.playing ? 'Pause' : 'Play')
  needsDraw = true
})
const controls = createControls((settings) => {
  fitCanvas(settings)
  void exportPanel.refresh()
  showImageOptions()
})
const exportPanel = createExportPanel(() => ({ track, settings: controls.settings, image }), () => player.pause())

function showNotice(message: string) {
  notice.textContent = message
  notice.hidden = message === ''
}
const describe = (error: unknown) => (error instanceof Error ? error.message : String(error))

/** Loads a song. If another is chosen meanwhile, the older result is dropped. */
async function openTrack(name: string, read: () => Promise<AudioBuffer>) {
  const number = ++loadNumber
  showNotice('Reading the song…')
  try {
    const next = await createTrack(name, await read())
    if (number !== loadNumber) return
    track = next
    idle = null
    player.load(track.buffer)
    element('welcome').hidden = true
    element('track-name').textContent = name
    element('duration').textContent = formatTime(player.duration)
    seek.max = String(player.duration)
    seek.disabled = playButton.disabled = false
    showNotice('')
    await exportPanel.refresh()
  } catch (error) {
    if (number === loadNumber) showNotice(describe(error))
  }
}

const openAudioFile = (file: File) => openTrack(file.name.replace(/\.[^.]+$/, ''), () => decodeAudio(file))

const openDemo = () => openTrack('Demo tune', async () => {
  const channels = createDemoTune()
  const buffer = new AudioBuffer({ length: channels[0].length, numberOfChannels: 2, sampleRate: SAMPLE_RATE })
  channels.forEach((channel, i) => buffer.copyToChannel(channel as Float32Array<ArrayBuffer>, i))
  return buffer
})

async function setImage(file: File | null) {
  try {
    const bitmap = file ? await createImageBitmap(file) : null
    renderer?.setImage(bitmap)
    bitmap?.close()
    image = file
    needsDraw = true
    showNotice('')
  } catch {
    showNotice('That picture couldn’t be opened. Try a JPG, PNG or WebP file.')
  }
  showImageOptions()
}

function showImageOptions() {
  element('image-options').hidden = element('clear-image').hidden = image === null
  element('image-hint').hidden = image !== null || controls.settings.scheme !== 'image'
}

/** Sizes the preview to the space available, in the shape of the finished video. */
function fitCanvas(settings: Settings) {
  if (!renderer) return
  const output = outputSize(settings)
  const margin = 24
  const fit = Math.min((stage.clientWidth - margin) / output.width, (stage.clientHeight - margin) / output.height)
  const width = Math.max(1, output.width * fit)
  const height = Math.max(1, output.height * fit)
  const canvas = element<HTMLCanvasElement>('canvas')
  canvas.style.width = `${width}px`
  canvas.style.height = `${height}px`
  const density = Math.min(devicePixelRatio, 2, 1920 / Math.max(width, height))
  renderer.resize(Math.round(width * density), Math.round(height * density))
  needsDraw = true
}

function tick() {
  requestAnimationFrame(tick)
  if (!renderer || renderer.lost || !(player.playing || needsDraw)) return
  needsDraw = false
  const { time } = player
  const analysis = track?.analysis ?? idle
  if (analysis) renderer.render(analysis, controls.settings, track ? time : IDLE_TIME)
  element('elapsed').textContent = formatTime(time)
  seek.value = String(time)
  seek.setAttribute('aria-valuetext', `${formatTime(time)} of ${formatTime(player.duration)}`)
}

function togglePanel() {
  const hidden = app.classList.toggle('panel-hidden')
  const button = element('toggle-panel')
  button.textContent = hidden ? 'Show controls' : 'Hide controls'
  button.setAttribute('aria-expanded', String(!hidden))
}

function startRenderer() {
  try {
    renderer = new Renderer(element<HTMLCanvasElement>('canvas'))
    fitCanvas(controls.settings)
    if (image) void setImage(image as File)
  } catch (error) {
    showNotice(describe(error))
  }
}

const togglePlay = () => (player.playing ? player.pause() : void player.play())

const actions: Record<string, () => void> = {
  'open-audio': () => audioInput.click(),
  'open-image': () => imageInput.click(),
  'clear-image': () => void setImage(null),
  demo: () => void openDemo(),
}
document.addEventListener('click', ({ target }) => {
  const action = (target as HTMLElement).closest<HTMLElement>('[data-action]')?.dataset.action
  if (action) actions[action]?.()
})
for (const [input, open] of [[audioInput, openAudioFile], [imageInput, setImage]] as const) {
  input.addEventListener('change', () => {
    const file = input.files?.[0]
    // Clearing the field lets the same file be chosen again.
    input.value = ''
    if (file) void open(file)
  })
}
playButton.addEventListener('click', togglePlay)
seek.addEventListener('input', () => void player.seek(Number(seek.value)))
element<HTMLInputElement>('volume').addEventListener('input', (event) => {
  player.setVolume(Number((event.target as HTMLInputElement).value))
})
element('toggle-panel').addEventListener('click', togglePanel)

document.addEventListener('keydown', (event) => {
  const target = event.target as HTMLElement
  if (event.metaKey || event.ctrlKey || event.altKey || target.closest('input, select, button')) return
  if (event.key === ' ' && track) togglePlay()
  else if (event.key === 'ArrowLeft') void player.seek(player.time - 5)
  else if (event.key === 'ArrowRight') void player.seek(player.time + 5)
  else if (event.key.toLowerCase() === 'h') togglePanel()
  else return
  event.preventDefault()
})

document.addEventListener('dragover', (event) => {
  event.preventDefault()
  app.classList.add('dragging')
})
document.addEventListener('dragleave', (event) => {
  if (!event.relatedTarget) app.classList.remove('dragging')
})
document.addEventListener('drop', (event) => {
  event.preventDefault()
  app.classList.remove('dragging')
  for (const file of event.dataTransfer?.files ?? []) {
    if (file.type.startsWith('image/')) void setImage(file)
    else void openAudioFile(file)
  }
})

const canvas = element<HTMLCanvasElement>('canvas')
canvas.addEventListener('webglcontextlost', (event) => event.preventDefault())
canvas.addEventListener('webglcontextrestored', startRenderer)
new ResizeObserver(() => fitCanvas(controls.settings)).observe(stage)

startRenderer()
showImageOptions()
void exportPanel.refresh()
tick()
