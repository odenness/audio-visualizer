import { ALL_FORMATS, AudioBufferSink, BlobSource, CanvasSink, Input } from 'mediabunny'

/** Reads a finished video file back. Onsets are only measured when asked for, as it decodes every frame. */
export async function inspect(blob: Blob, measureOnsets = false) {
  const input = new Input({ formats: ALL_FORMATS, source: new BlobSource(blob) })
  const video = await input.getPrimaryVideoTrack()
  const audio = await input.getPrimaryAudioTrack()
  if (!video || !audio) throw new Error('The file is missing a track')
  const stats = await video.computePacketStats()

  let peak = 0
  let quietUntil = 0
  const soundOnsets: number[] = []
  for await (const { buffer, timestamp } of new AudioBufferSink(audio).buffers()) {
    const samples = buffer.getChannelData(0)
    samples.forEach((value, i) => {
      peak = Math.max(peak, Math.abs(value))
      const time = timestamp + i / buffer.sampleRate
      if (Math.abs(value) > 0.1 && time > quietUntil) {
        soundOnsets.push(time)
        quietUntil = time + 0.4
      }
    })
  }

  const pictureOnsets: number[] = []
  if (measureOnsets) {
    let previous = Infinity
    for await (const { canvas, timestamp } of new CanvasSink(video, { width: 32, height: 18, fit: 'fill' }).canvases()) {
      const context = canvas.getContext('2d') as OffscreenCanvasRenderingContext2D
      const pixels = context.getImageData(0, 0, 32, 18).data
      let sum = 0
      for (let i = 0; i < pixels.length; i += 4) sum += pixels[i] + pixels[i + 1] + pixels[i + 2]
      const brightness = sum / (32 * 18 * 3)
      if (brightness - previous > 2.5 && timestamp - (pictureOnsets.at(-1) ?? -1) > 0.4) pictureOnsets.push(timestamp)
      previous = brightness
    }
  }

  return {
    width: video.displayWidth, height: video.displayHeight, videoCodec: video.codec,
    audioCodec: audio.codec, channels: audio.numberOfChannels, sampleRate: audio.sampleRate,
    frames: stats.packetCount, fps: stats.averagePacketRate, duration: await input.computeDuration(),
    size: blob.size, peak, soundOnsets, pictureOnsets,
  }
}
