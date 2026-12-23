export interface ModeDefinition {
  label: string
  /** Body of a GLSL function `vec4 shade(vec2 p)` returning premultiplied colour. */
  fragment: string
  /** Point-based modes also supply a vertex shader and a point count. */
  points?: { vertex: string; count: number }
}

/**
 * Shared by every mode. `p` is centred on the frame, and the shorter side runs
 * from -0.5 to 0.5. `uPixel` is the size of one output pixel in those units.
 */
export const COMMON = `#version 300 es
precision highp float;
precision highp int;
precision highp sampler2D;
uniform vec2 uHalf;
uniform float uPixel, uTravel, uBass, uMid, uHigh, uBeat, uPulse;
uniform float uSensitivity, uThickness, uZoom;
uniform int uBarCount;
uniform float uRowShift;
uniform sampler2D uBars, uWave, uHistory, uPalette;

vec3 palette(float t) { return texture(uPalette, vec2(clamp(t, 0.0, 1.0) * 0.996 + 0.002, 0.5)).rgb; }
/** Runs through the palette and back again, so it never jumps. */
vec3 paletteLoop(float t) { return palette(abs(fract(t * 0.5) * 2.0 - 1.0)); }
float bar(int i) { return min(1.15, texelFetch(uBars, ivec2(clamp(i, 0, uBarCount - 1), 0), 0).r * uSensitivity); }
float hash(float n) {
  vec3 q = fract(vec3(n + 1.7) * vec3(0.1031, 0.1030, 0.0973));
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
float roundedBox(vec2 p, vec2 halfSize, float r) {
  vec2 q = abs(p) - halfSize + r;
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
}
/** Like smoothstep, but also defined when it runs downhill (from > to). */
float ramp(float from, float to, float x) {
  float t = clamp((x - from) / (to - from), 0.0, 1.0);
  return t * t * (3.0 - 2.0 * t);
}
float cover(float distance) { return ramp(uPixel, -uPixel, distance); }
`
