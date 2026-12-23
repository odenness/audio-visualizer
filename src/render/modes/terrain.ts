import type { ModeDefinition } from './mode.ts'

/** Rows of past spectra recede from the viewer. The newest is at the front. */
export const HISTORY_ROWS = 44
export const ROW_SECONDS = 0.075

export const terrain: ModeDefinition = {
  label: 'Terrain',
  fragment: `
const int ROWS = ${HISTORY_ROWS};
vec4 shade(vec2 p) {
  vec3 color = vec3(0.0);
  float clear = 1.0;
  float bottom = -uHalf.y * 0.8;
  float horizon = uHalf.y * 0.5;
  float line = 0.0021 * uThickness;
  // Front to back: once a nearer slope covers this pixel, nothing behind it shows.
  for (int k = 0; k < ROWS; k++) {
    float z = float(k) + uRowShift;
    float shrink = 1.0 / (1.0 + z * 0.085);
    float base = mix(horizon, bottom, shrink);
    float reach = uHalf.x * 1.7 * shrink;
    float x = p.x / reach;
    if (abs(x) >= 1.0) continue;
    float peak = uHalf.y * 0.62 * shrink;
    if (p.y > base + peak * 1.2 + line * 3.0) continue;

    float row = (float(k) + 0.5) / float(ROWS);
    float taper = ramp(1.0, 0.72, abs(x));
    float at = abs(x) * 0.93 + 0.01;
    float level = texture(uHistory, vec2(at, row)).r * uSensitivity;
    float next = texture(uHistory, vec2(at + 0.006, row)).r * uSensitivity;
    float height = min(1.15, level) * peak * taper;
    float slope = (next - level) * peak * taper / (0.0065 * reach);
    float distance = (p.y - base - height) / sqrt(1.0 + slope * slope);

    float fade = min(1.0, z) * ramp(float(ROWS), float(ROWS) * 0.55, z);
    float stroke = ramp(uPixel, -uPixel, abs(distance) - line * (0.45 + 0.55 * shrink)) * fade;
    vec3 tint = palette(z / float(ROWS)) * (0.35 + 0.8 * level + 0.2 * uBeat);
    color += clear * stroke * tint;
    clear *= 1.0 - stroke;
    float body = ramp(uPixel, -uPixel, distance) * fade * 0.93;
    color += clear * body * tint * 0.055;
    clear *= 1.0 - body;
    if (clear < 0.01) break;
  }
  return vec4(color, 1.0 - clear);
}`,
}
