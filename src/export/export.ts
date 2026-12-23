import { canEncodeAudio, canEncodeVideo, Quality } from 'mediabunny'
import { AUDIO_BITRATE, videoBitrate, type ExportJob, type ExportReply, type ExportRequest } from './protocol.ts'

export type ExportResult = { status: 'done'; blob: Blob | null } | { status: 'cancelled' }

/** Returns why this browser cannot export at this size, or null if it can. */
export async function findExportProblem(
  size: { width: number; height: number; fps: number }, audio: { channels: number; sampleRate: number },
): Promise<string | null> {
  if (typeof VideoEncoder === 'undefined' || typeof AudioEncoder === 'undefined') {
    return 'This browser can’t create MP4 files. Open this page in Chrome or Edge to export.'
  }
  const { width, height, fps } = size
  const [video, sound] = await Promise.all([
    canEncodeVideo('avc', { width, height, frameRate: fps, quality: new Quality({ bitrate: videoBitrate(width, height, fps) }) }),
    canEncodeAudio('aac', {
      numberOfChannels: audio.channels, sampleRate: audio.sampleRate, quality: new Quality({ bitrate: AUDIO_BITRATE }),
    }),
  ])
  if (!sound) return 'This browser can’t create MP4 sound (AAC). Open this page in Chrome or Edge to export.'
  if (!video) return `This computer can’t encode ${width} × ${height} video in this browser. Try a lower resolution.`
  return null
}

export function runExport(
  job: ExportJob, onProgress: (frame: number, frames: number) => void, signal: AbortSignal,
): Promise<ExportResult> {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' })
    const send = (request: ExportRequest) => worker.postMessage(request)
    const cancel = () => send({ type: 'cancel' })
    const finish = (settle: () => void) => {
      signal.removeEventListener('abort', cancel)
      worker.terminate()
      settle()
    }
    signal.addEventListener('abort', cancel)
    worker.onerror = (event) => finish(() => reject(new Error(event.message || 'The export stopped unexpectedly.')))
    worker.onmessage = ({ data }: MessageEvent<ExportReply>) => {
      switch (data.type) {
        case 'progress': return onProgress(data.frame, data.frames)
        case 'cancelled': return finish(() => resolve({ status: 'cancelled' }))
        case 'failed': return finish(() => reject(new Error(data.message)))
        case 'done': {
          const blob = data.bytes ? new Blob([data.bytes], { type: 'video/mp4' }) : null
          return finish(() => resolve({ status: 'done', blob }))
        }
      }
    }
    send({ type: 'start', job })
  })
}
