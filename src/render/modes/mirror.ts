import type { ModeDefinition } from './mode.ts'

export const mirror: ModeDefinition = {
  label: 'Mirror bars',
  fragment: `
vec4 shade(vec2 p) {
  float count = float(uBarCount);
  float width = uHalf.x * 1.84;
  float x = p.x / width + 0.5;
  if (x < 0.0 || x >= 1.0) return vec4(0.0);
  float i = floor(x * count);
  float level = bar(int(i));
  float cell = width / count;
  float halfWidth = 0.5 * cell * clamp(0.62 * uThickness, 0.08, 0.96);
  float halfHeight = max(level * uHalf.y * 0.78, halfWidth);
  vec2 q = vec2((fract(x * count) - 0.5) * cell, p.y);
  float a = cover(roundedBox(q, vec2(halfWidth, halfHeight), halfWidth));
  vec3 color = palette((i + 0.5) / count) * (0.55 + 0.35 * level + 0.12 * uBeat);
  return vec4(color * a, a);
}`,
}
