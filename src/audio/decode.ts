export const SAMPLE_RATE = 48000
/** Decoded audio takes about 23 MB a minute, so very long files would exhaust the tab. */
export const MAX_MINUTES = 30

/** Decodes any format the browser supports to one or two 48 kHz channels. */
export async function decodeAudio(file: Blob): Promise<AudioBuffer> {
  const minutes = (await readDuration(file)) / 60
  if (minutes > MAX_MINUTES) {
    throw new Error(`That file is ${Math.round(minutes)} minutes long. The limit is ${MAX_MINUTES} minutes.`)
  }
  const context = new OfflineAudioContext(2, 1, SAMPLE_RATE)
  let decoded: AudioBuffer
  try {
    decoded = await context.decodeAudioData(await file.arrayBuffer())
  } catch {
    throw new Error('That file couldn’t be read as audio. Try an MP3, WAV, M4A, OGG or FLAC file.')
  }
  if (decoded.length === 0) throw new Error('That file has no sound in it.')
  if (decoded.numberOfChannels <= 2) return decoded
  const mix = new OfflineAudioContext(2, decoded.length, SAMPLE_RATE)
  const source = new AudioBufferSourceNode(mix, { buffer: decoded })
  source.connect(mix.destination)
  source.start()
  return mix.startRendering()
}

/** Length in seconds from the file's header, or 0 if it does not say. */
function readDuration(file: Blob): Promise<number> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file)
    const audio = new Audio()
    const finish = (seconds: number) => {
      clearTimeout(timer)
      URL.revokeObjectURL(url)
      resolve(Number.isFinite(seconds) ? seconds : 0)
    }
    const timer = setTimeout(() => finish(0), 3000)
    audio.preload = 'metadata'
    audio.onloadedmetadata = () => finish(audio.duration)
    audio.onerror = () => finish(0)
    audio.src = url
  })
}
