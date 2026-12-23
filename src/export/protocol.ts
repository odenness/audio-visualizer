import type { Analysis } from '../audio/analysis.ts'
import type { Settings } from '../settings.ts'

export const AUDIO_BITRATE = 192_000

export interface ExportJob {
  analysis: Analysis
  /** One or two channels, all the same length. */
  channels: Float32Array[]
  settings: Settings
  image: Blob | null
  width: number
  height: number
  fps: number
  /** Where to write. When null, the finished file comes back in memory. */
  file: FileSystemFileHandle | null
}

export type ExportRequest = { type: 'start'; job: ExportJob } | { type: 'cancel' }

export type ExportReply =
  | { type: 'progress'; frame: number; frames: number }
  | { type: 'done'; bytes: ArrayBuffer | null }
  | { type: 'cancelled' }
  | { type: 'failed'; message: string }

/** Generous rates, because platforms compress uploads again. */
export const videoBitrate = (width: number, height: number, fps: number): number =>
  Math.round(Math.min(80_000_000, Math.max(4_000_000, width * height * fps * 0.15)))
