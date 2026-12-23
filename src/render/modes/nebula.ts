import type { ModeDefinition } from './mode.ts'

export const nebula: ModeDefinition = {
  label: 'Nebula',
  fragment: `
float cell(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  return mix(mix(cell(i), cell(i + vec2(1, 0)), f.x), mix(cell(i + vec2(0, 1)), cell(i + vec2(1, 1)), f.x), f.y);
}
float cloud(vec2 p) {
  float sum = 0.0, size = 0.5;
  for (int i = 0; i < 5; i++) {
    sum += size * noise(p);
    p = mat2(1.6, 1.2, -1.2, 1.6) * p + 17.0;
    size *= 0.5;
  }
  return sum;
}
vec4 shade(vec2 p) {
  float drift = uTravel * 0.32;
  vec2 q = p * (2.7 - 0.3 * uBass) + 40.0;
  vec2 warp = vec2(cloud(q + vec2(drift * 0.6, 0.0)), cloud(q + vec2(5.2, drift * 0.5)));
  vec2 fold = vec2(cloud(q + 2.4 * warp + vec2(1.7, drift)), cloud(q + 2.4 * warp + vec2(8.3, 2.8 - drift * 0.7)));
  float density = cloud(q + (2.0 + 0.8 * uMid * uSensitivity) * fold);
  float body = ramp(0.36, 0.92, density);
  float filament = pow(1.0 - abs(2.0 * fold.x - 1.0), 7.0);
  float fall = exp(-dot(p, p) * 1.5);
  float energy = 0.3 + (0.6 * uBass + 0.25 * uBeat) * uSensitivity;
  vec3 color = palette(clamp(fold.y * 1.7 - 0.35, 0.0, 1.0)) * body * energy * (0.35 + 0.75 * fall);
  color += palette(clamp(warp.x * 1.8 - 0.4, 0.0, 1.0)) * filament * (0.1 + 0.5 * uHigh * uSensitivity) * body;

  vec2 grid = p * 46.0;
  float seed = cell(floor(grid) + 91.0);
  vec2 offset = fract(grid) - 0.5 - 0.3 * vec2(fract(seed * 57.0) - 0.5, fract(seed * 113.0) - 0.5);
  float star = step(0.955, seed) * ramp(0.1 * uThickness, 0.0, length(offset));
  color += star * (0.25 + 0.9 * uHigh) * mix(vec3(1.0), palette(fract(seed * 31.0)), 0.4);
  return vec4(color, clamp(max(color.r, max(color.g, color.b)), 0.0, 1.0));
}`,
}
