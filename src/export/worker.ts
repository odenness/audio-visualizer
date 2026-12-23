import { AudioSample, AudioSampleSource, BufferTarget, CanvasSource, Mp4OutputFormat, Output, Quality, StreamTarget, type StreamTargetChunk } from 'mediabunny'
import { Renderer } from '../render/renderer.ts'
import { AUDIO_BITRATE, videoBitrate, type ExportJob, type ExportReply, type ExportRequest } from './protocol.ts'

const AUDIO_CHUNK_SECONDS = 0.5
const REPORT_EVERY_MS = 100

let cancelled = false
const reply = (message: ExportReply, transfer: Transferable[] = []) =>
  (self as unknown as Worker).postMessage(message, transfer)
/** Lets a pending cancel message through. */
const breathe = () => new Promise((resolve) => setTimeout(resolve))

self.onmessage = async ({ data }: MessageEvent<ExportRequest>) => {
  if (data.type === 'cancel') {
    cancelled = true
    return
  }
  try {
    const result = await exportVideo(data.job)
    if (result === 'cancelled') reply({ type: 'cancelled' })
    else reply({ type: 'done', bytes: result }, result ? [result] : [])
  } catch (error) {
    reply({ type: 'failed', message: error instanceof Error ? error.message : String(error) })
  }
}

/** Returns the file, or null if it was written to disk. A cancel that arrives once the last frame is drawn is too late. */
async function exportVideo(job: ExportJob): Promise<ArrayBuffer | null | 'cancelled'> {
  const { analysis, channels, settings, width, height, fps } = job
  const renderer = new Renderer(new OffscreenCanvas(width, height))
  renderer.resize(width, height)
  if (job.image) renderer.setImage(await createImageBitmap(job.image))

  const buffer = job.file ? null : new BufferTarget()
  const writable = job.file ? await job.file.createWritable() : null
  const target = writable ? new StreamTarget(forwardTo(writable), { chunked: true }) : (buffer as BufferTarget)
  const output = new Output({ format: new Mp4OutputFormat(), target })
  const video = new CanvasSource(renderer.canvas, {
    codec: 'avc',
    quality: new Quality({ bitrate: videoBitrate(width, height, fps) }),
    keyFrameInterval: 2,
  })
  const audio = new AudioSampleSource({ codec: 'aac', quality: new Quality({ bitrate: AUDIO_BITRATE }) })
  output.addVideoTrack(video, { frameRate: fps })
  output.addAudioTrack(audio)
  output.setMetadataTags({
    ...(settings.title && { title: settings.title }),
    ...(settings.artist && { artist: settings.artist }),
  })

  let complete = false
  try {
    await output.start()
    const frames = Math.max(1, Math.ceil(analysis.duration * fps))
    const chunk = Math.round(AUDIO_CHUNK_SECONDS * analysis.sampleRate)
    let audioAt = 0
    let reportedAt = 0
    for (let frame = 0; frame < frames; frame++) {
      const time = frame / fps
      // Keep sound slightly ahead of picture so the file is interleaved for smooth playback.
      while (audioAt < channels[0].length && audioAt / analysis.sampleRate <= time + AUDIO_CHUNK_SECONDS) {
        const sample = audioChunk(channels, analysis.sampleRate, audioAt, chunk)
        await audio.add(sample)
        sample.close()
        audioAt += chunk
      }
      renderer.render(analysis, settings, time)
      if (renderer.lost) throw new Error('The graphics card stopped responding. Try a lower resolution.')
      await video.add(time, 1 / fps)

      if (performance.now() - reportedAt > REPORT_EVERY_MS) {
        reportedAt = performance.now()
        reply({ type: 'progress', frame: frame + 1, frames })
        await breathe()
        if (cancelled) return 'cancelled'
      }
    }
    await output.finalize()
    await writable?.close()
    complete = true
    return buffer?.buffer ?? null
  } finally {
    if (!complete) {
      await output.cancel().catch(() => {})
      // Aborting leaves any file already at this location as it was.
      await writable?.abort().catch(() => {})
    }
    renderer.dispose()
  }
}

/**
 * Passes writes on, but leaves closing to us. The library closes its stream even
 * when cancelled, and closing would replace an existing file with an unfinished one.
 */
function forwardTo(file: FileSystemWritableFileStream): WritableStream<StreamTargetChunk> {
  return new WritableStream({ write: (chunk) => file.write(chunk) })
}

function audioChunk(channels: Float32Array[], sampleRate: number, start: number, length: number): AudioSample {
  const end = Math.min(channels[0].length, start + length)
  const data = new Float32Array((end - start) * channels.length)
  channels.forEach((channel, i) => data.set(channel.subarray(start, end), i * (end - start)))
  return new AudioSample({
    data, format: 'f32-planar', numberOfChannels: channels.length, sampleRate, timestamp: start / sampleRate,
  })
}
