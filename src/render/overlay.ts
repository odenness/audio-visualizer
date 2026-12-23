import type { Settings } from '../settings.ts'

/** Draws the title and artist on a transparent canvas, or returns null if both are empty. */
export function drawOverlay(settings: Settings, width: number, height: number): OffscreenCanvas | null {
  const title = settings.title.trim()
  const artist = settings.artist.trim()
  if (!title && !artist) return null

  const canvas = new OffscreenCanvas(width, height)
  const context = canvas.getContext('2d')
  if (!context) return null
  const unit = Math.min(width, height)
  const margin = unit * 0.07
  const maxWidth = width - margin * 2
  const centred = settings.textPosition === 'center' || settings.textPosition === 'bottom-center'
  context.textAlign = centred ? 'center' : 'left'
  context.textBaseline = 'alphabetic'
  context.shadowColor = 'rgba(0, 0, 0, 0.65)'
  context.shadowBlur = unit * 0.02

  const lines = [
    { text: title, size: unit * 0.052, weight: 650, color: '#ffffff' },
    { text: artist, size: unit * 0.03, weight: 450, color: 'rgba(255, 255, 255, 0.82)' },
  ].filter((line) => line.text)
  const setFont = (line: (typeof lines)[number]) => {
    context.font = `${line.weight} ${line.size}px system-ui, -apple-system, "Segoe UI", sans-serif`
  }
  for (const line of lines) {
    setFont(line)
    line.size *= Math.min(1, maxWidth / context.measureText(line.text).width)
  }

  const blockHeight = lines.reduce((sum, line) => sum + line.size * 1.3, 0)
  const x = centred ? width / 2 : margin
  let y = height - margin - blockHeight
  if (settings.textPosition === 'top-left') y = margin
  if (settings.textPosition === 'center') y = (height - blockHeight) / 2
  for (const line of lines) {
    setFont(line)
    context.fillStyle = line.color
    context.fillText(line.text, x, y + line.size)
    y += line.size * 1.3
  }
  return canvas
}
