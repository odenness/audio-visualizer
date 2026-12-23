import { BAND_COUNT, type Analysis } from '../audio/analysis.ts'
import { averageOf, bandsAt, pulseAt, toBars, travelAt, WAVE_POINTS, waveAt } from '../audio/frame.ts'
import type { Mode, Settings } from '../settings.ts'
import { createProgram, createTarget, createTexture, deleteTarget, type Gl, type Program, type Target } from './gl.ts'
import { MODE_DEFINITIONS } from './modes/index.ts'
import { COMMON } from './modes/mode.ts'
import { HISTORY_ROWS, ROW_SECONDS } from './modes/terrain.ts'
import { drawOverlay } from './overlay.ts'
import { buildPalette, extractColors, PALETTE_SIZE, type Rgb } from './palette.ts'

const FULLSCREEN = `#version 300 es
void main() {
  gl_Position = vec4(vec2(gl_VertexID % 2, gl_VertexID / 2) * 4.0 - 1.0, 0.0, 1.0);
}`

/** Glow is computed at a fixed height so preview and 4K export look the same. */
const GLOW_HEIGHT = 270

const GLOW_FRAGMENT = `#version 300 es
precision highp float;
uniform sampler2D uSource;
uniform vec2 uSize, uDirection;
uniform float uLod, uKnee;
out vec4 outColor;
void main() {
  vec2 uv = gl_FragCoord.xy / uSize;
  vec3 sum = vec3(0.0);
  float total = 0.0;
  for (int i = -6; i <= 6; i++) {
    float weight = exp(-float(i * i) / 14.0);
    vec3 c = textureLod(uSource, uv + uDirection * float(i) / uSize, uLod).rgb;
    sum += c * weight * mix(1.0, smoothstep(0.1, 0.8, max(c.r, max(c.g, c.b))), uKnee);
    total += weight;
  }
  outColor = vec4(sum / total, 1.0);
}`

const COMPOSITE_FRAGMENT = `#version 300 es
precision highp float;
uniform sampler2D uScene, uGlowTight, uGlowWide, uImage, uText, uPalette;
uniform vec2 uSize, uImageScale;
uniform float uGlow, uDim, uFlash, uBass;
uniform bool uHasImage, uHasText;
out vec4 outColor;
void main() {
  vec2 uv = gl_FragCoord.xy / uSize;
  vec2 centred = uv - 0.5;
  vec3 tint = texture(uPalette, vec2(0.5)).rgb;
  float falloff = exp(-dot(centred, centred) * 3.5);
  vec3 color = vec3(0.022, 0.024, 0.032) + tint * falloff * (0.05 + 0.035 * uBass);
  if (uHasImage) {
    vec2 at = centred * uImageScale + 0.5;
    if (all(greaterThanEqual(at, vec2(0.0))) && all(lessThanEqual(at, vec2(1.0)))) {
      vec4 image = texture(uImage, vec2(at.x, 1.0 - at.y));
      color = mix(color, image.rgb, image.a);
    }
    color *= 1.0 - uDim;
  }
  vec4 scene = texture(uScene, uv);
  color = color * (1.0 - clamp(scene.a, 0.0, 1.0)) + scene.rgb;
  color += (texture(uGlowTight, uv).rgb * 0.55 + texture(uGlowWide, uv).rgb * 0.75) * uGlow;
  color += tint * uFlash * (0.04 + 0.1 * falloff);
  // Roll highlights off gently instead of clipping them.
  color = mix(color, 1.0 - exp(-(color - 0.7) / 0.3) * 0.3, step(0.7, color));
  if (uHasText) {
    vec4 text = texture(uText, vec2(uv.x, 1.0 - uv.y));
    color = color * (1.0 - text.a) + text.rgb;
  }
  // A fixed grain hides banding in dark gradients.
  float grain = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  outColor = vec4(color + (grain - 0.5) / 255.0, 1.0);
}`

/**
 * Draws any moment of a song. The picture depends only on the time, settings,
 * analysis and image, never on earlier frames, so preview and export agree.
 */
export class Renderer {
  private readonly gl: Gl
  private readonly hdr: boolean
  private readonly programs = new Map<Mode, Program>()
  private readonly glowProgram: Program
  private readonly composite: Program
  private readonly textures: Record<'bars' | 'wave' | 'history' | 'palette' | 'image' | 'text', WebGLTexture>
  private scene: Target | null = null
  private glow: Target[] = []
  private image: { width: number; height: number; colors: Rgb[] } | null = null
  private hasText = false
  private overlayKey = ''
  private paletteKey = ''
  private readonly bands = new Float32Array(BAND_COUNT)
  private readonly wave = new Float32Array(WAVE_POINTS)
  private readonly history = new Float32Array(BAND_COUNT * HISTORY_ROWS)

  constructor(readonly canvas: HTMLCanvasElement | OffscreenCanvas) {
    const gl = canvas.getContext('webgl2', {
      alpha: false, antialias: false, depth: false, preserveDrawingBuffer: true, powerPreference: 'high-performance',
    }) as Gl | null
    if (!gl) throw new Error('This browser cannot start WebGL 2, which the visuals need. Check that hardware acceleration is on.')
    this.gl = gl
    this.hdr = gl.getExtension('EXT_color_buffer_float') !== null || gl.getExtension('EXT_color_buffer_half_float') !== null
    this.glowProgram = createProgram(gl, FULLSCREEN, GLOW_FRAGMENT)
    this.composite = createProgram(gl, FULLSCREEN, COMPOSITE_FRAGMENT)
    this.textures = {
      bars: createTexture(gl, gl.NEAREST),
      wave: createTexture(gl, gl.NEAREST),
      history: createTexture(gl, gl.LINEAR),
      palette: createTexture(gl, gl.LINEAR),
      image: createTexture(gl, gl.LINEAR, gl.LINEAR_MIPMAP_LINEAR),
      text: createTexture(gl, gl.LINEAR),
    }
    gl.bindVertexArray(gl.createVertexArray())
    gl.disable(gl.DITHER)
  }

  get lost(): boolean {
    return this.gl.isContextLost()
  }

  resize(width: number, height: number): void {
    if (this.scene?.width === width && this.scene.height === height) return
    const { gl } = this
    this.canvas.width = width
    this.canvas.height = height
    deleteTarget(gl, this.scene)
    this.glow.forEach((target) => deleteTarget(gl, target))
    this.scene = createTarget(gl, width, height, this.hdr, true)
    const scale = GLOW_HEIGHT / Math.min(width, height)
    const glowSize = [Math.max(1, Math.round(width * scale)), Math.max(1, Math.round(height * scale))] as const
    this.glow = [0, 1, 2, 3].map(() => createTarget(gl, ...glowSize, this.hdr))
    this.overlayKey = ''
  }

  setImage(bitmap: ImageBitmap | null): void {
    const { gl } = this
    this.paletteKey = ''
    this.image = null
    if (!bitmap) return
    gl.bindTexture(gl.TEXTURE_2D, this.textures.image)
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, bitmap)
    gl.generateMipmap(gl.TEXTURE_2D)
    const sample = new OffscreenCanvas(64, 64).getContext('2d')
    sample?.drawImage(bitmap, 0, 0, 64, 64)
    const colors = sample ? extractColors(sample.getImageData(0, 0, 64, 64).data) : []
    this.image = { width: bitmap.width, height: bitmap.height, colors }
  }

  render(analysis: Analysis, settings: Settings, time: number): void {
    const { scene } = this
    if (!scene) throw new Error('resize() must be called before render()')
    this.updatePalette(settings)
    this.updateOverlay(settings)

    bandsAt(analysis, time, this.bands)
    const bass = averageOf(this.bands, 0, 28)
    const calm = settings.reduceFlashing ? 0.25 : 1
    const beat = pulseAt(analysis.flashes, time, 0.16) * calm
    const pulse = pulseAt(analysis.beats, time, 0.18) * calm

    this.drawScene(analysis, settings, time, { bass, beat, pulse })
    this.drawGlow(scene)
    this.drawComposite(settings, bass, settings.reduceFlashing ? 0 : beat)
  }

  dispose(): void {
    this.gl.getExtension('WEBGL_lose_context')?.loseContext()
  }

  private drawScene(
    analysis: Analysis, settings: Settings, time: number, levels: { bass: number; beat: number; pulse: number },
  ): void {
    const { gl } = this
    const scene = this.scene as Target
    const mode = MODE_DEFINITIONS[settings.mode]
    const program = this.programFor(settings.mode)
    const shortSide = Math.min(scene.width, scene.height)
    const zoom = settings.scale * (1 + 0.025 * levels.pulse)

    this.uploadRow('bars', toBars(this.bands, settings.barCount))
    if (settings.mode === 'waveform') {
      waveAt(analysis, time, this.wave)
      this.uploadRow('wave', this.wave)
    }
    const row = Math.floor(time / ROW_SECONDS)
    if (settings.mode === 'terrain') {
      for (let k = 0; k < HISTORY_ROWS; k++) bandsAt(analysis, (row - k) * ROW_SECONDS, this.history, k * BAND_COUNT)
      gl.bindTexture(gl.TEXTURE_2D, this.textures.history)
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.R16F, BAND_COUNT, HISTORY_ROWS, 0, gl.RED, gl.FLOAT, this.history)
    }

    gl.bindFramebuffer(gl.FRAMEBUFFER, scene.framebuffer)
    gl.viewport(0, 0, scene.width, scene.height)
    gl.clearColor(0, 0, 0, 0)
    gl.clear(gl.COLOR_BUFFER_BIT)
    gl.useProgram(program.handle)
    const set = (name: string, value: number) => gl.uniform1f(program.uniform(name), value)
    gl.uniform2f(program.uniform('uHalf'), scene.width / shortSide / 2, scene.height / shortSide / 2)
    gl.uniform2f(program.uniform('uSize'), scene.width, scene.height)
    set('uShortSide', shortSide)
    set('uPixel', 0.75 / shortSide / zoom)
    set('uZoom', zoom)
    set('uTravel', travelAt(analysis, time))
    set('uBass', levels.bass)
    set('uMid', averageOf(this.bands, 28, 82))
    set('uHigh', averageOf(this.bands, 82, BAND_COUNT))
    set('uBeat', levels.beat)
    set('uPulse', levels.pulse)
    set('uSensitivity', settings.sensitivity)
    set('uThickness', settings.thickness)
    set('uRowShift', time / ROW_SECONDS - row)
    gl.uniform1i(program.uniform('uBarCount'), settings.barCount)
    this.bind(program, 'uBars', 0, this.textures.bars)
    this.bind(program, 'uWave', 1, this.textures.wave)
    this.bind(program, 'uHistory', 2, this.textures.history)
    this.bind(program, 'uPalette', 3, this.textures.palette)
    if (mode.points) {
      gl.enable(gl.BLEND)
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
      gl.drawArrays(gl.POINTS, 0, mode.points.count)
      gl.disable(gl.BLEND)
    } else {
      gl.drawArrays(gl.TRIANGLES, 0, 3)
    }
    gl.bindTexture(gl.TEXTURE_2D, scene.texture)
    gl.generateMipmap(gl.TEXTURE_2D)
  }

  /** Two blurs: a tight one from the scene, then a wide one from the tight one. */
  private drawGlow(scene: Target): void {
    const { gl, glow, glowProgram: program } = this
    const lod = Math.max(0, Math.log2(Math.min(scene.width, scene.height) / GLOW_HEIGHT))
    gl.useProgram(program.handle)
    const pass = (source: Target, target: Target, x: number, y: number, first: boolean) => {
      gl.bindFramebuffer(gl.FRAMEBUFFER, target.framebuffer)
      gl.viewport(0, 0, target.width, target.height)
      gl.uniform2f(program.uniform('uSize'), target.width, target.height)
      gl.uniform2f(program.uniform('uDirection'), x, y)
      gl.uniform1f(program.uniform('uLod'), first ? lod : 0)
      gl.uniform1f(program.uniform('uKnee'), first ? 1 : 0)
      this.bind(program, 'uSource', 0, source.texture)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
    }
    pass(scene, glow[0], 1, 0, true)
    pass(glow[0], glow[1], 0, 1, false)
    pass(glow[1], glow[2], 3, 0, false)
    pass(glow[2], glow[3], 0, 3, false)
  }

  private drawComposite(settings: Settings, bass: number, flash: number): void {
    const { gl, composite: program, image } = this
    const scene = this.scene as Target
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    gl.viewport(0, 0, scene.width, scene.height)
    gl.useProgram(program.handle)
    this.bind(program, 'uScene', 0, scene.texture)
    this.bind(program, 'uGlowTight', 1, this.glow[1].texture)
    this.bind(program, 'uGlowWide', 2, this.glow[3].texture)
    this.bind(program, 'uImage', 3, this.textures.image)
    this.bind(program, 'uText', 4, this.textures.text)
    this.bind(program, 'uPalette', 5, this.textures.palette)
    gl.uniform2f(program.uniform('uSize'), scene.width, scene.height)
    gl.uniform1f(program.uniform('uGlow'), settings.glow)
    gl.uniform1f(program.uniform('uDim'), settings.dim)
    gl.uniform1f(program.uniform('uFlash'), flash)
    gl.uniform1f(program.uniform('uBass'), bass)
    gl.uniform1i(program.uniform('uHasImage'), image ? 1 : 0)
    gl.uniform1i(program.uniform('uHasText'), this.hasText ? 1 : 0)
    if (image) {
      const [x, y] = imageScale(scene, image, settings)
      gl.uniform2f(program.uniform('uImageScale'), x, y)
    }
    gl.drawArrays(gl.TRIANGLES, 0, 3)
  }

  private programFor(mode: Mode): Program {
    const existing = this.programs.get(mode)
    if (existing) return existing
    const { fragment, points } = MODE_DEFINITIONS[mode]
    const main = `
uniform vec2 uSize;
out vec4 outColor;
void main() {
  vec2 p = (gl_FragCoord.xy / uSize * 2.0 - 1.0) * uHalf / uZoom;
  outColor = shade(p);
}`
    const program = createProgram(this.gl, points ? COMMON + points.vertex : FULLSCREEN, COMMON + fragment + main)
    this.programs.set(mode, program)
    return program
  }

  private bind(program: Program, name: string, unit: number, texture: WebGLTexture): void {
    this.gl.activeTexture(this.gl.TEXTURE0 + unit)
    this.gl.bindTexture(this.gl.TEXTURE_2D, texture)
    this.gl.uniform1i(program.uniform(name), unit)
  }

  private uploadRow(name: 'bars' | 'wave', values: Float32Array): void {
    const { gl } = this
    gl.bindTexture(gl.TEXTURE_2D, this.textures[name])
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R16F, values.length, 1, 0, gl.RED, gl.FLOAT, values)
  }

  private updatePalette(settings: Settings): void {
    const key = [settings.scheme, settings.color1, settings.color2, settings.color3].join()
    if (key === this.paletteKey) return
    this.paletteKey = key
    const { gl } = this
    gl.bindTexture(gl.TEXTURE_2D, this.textures.palette)
    const strip = buildPalette(settings, this.image?.colors ?? [])
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, PALETTE_SIZE, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, strip)
  }

  private updateOverlay(settings: Settings): void {
    const { gl } = this
    const { width, height } = this.scene as Target
    const key = JSON.stringify([settings.title, settings.artist, settings.textPosition, width, height])
    if (key === this.overlayKey) return
    this.overlayKey = key
    const overlay = drawOverlay(settings, width, height)
    this.hasText = overlay !== null
    if (!overlay) return
    gl.bindTexture(gl.TEXTURE_2D, this.textures.text)
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, overlay)
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false)
  }
}

/** How much of the image the frame spans on each axis, keeping its proportions. */
export function imageScale(
  frame: { width: number; height: number }, image: { width: number; height: number }, settings: Settings,
): [number, number] {
  const frameRatio = frame.width / frame.height
  const imageRatio = image.width / image.height
  const wider = frameRatio > imageRatio
  const matchWidth = settings.fit === 'cover' ? wider : !wider
  const [x, y] = matchWidth ? [1, imageRatio / frameRatio] : [frameRatio / imageRatio, 1]
  return [x / settings.backgroundScale, y / settings.backgroundScale]
}
