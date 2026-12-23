import type { ModeDefinition } from './mode.ts'

export const radial: ModeDefinition = {
  label: 'Radial',
  fragment: `
vec4 shade(vec2 p) {
  const float PI = 3.14159265;
  float count = float(uBarCount);
  float inner = 0.18 * (1.0 + 0.16 * uBass + 0.05 * uPulse);
  float r = length(p);
  // Bass starts at the bottom and rises up both sides.
  float side = abs(atan(p.x, -p.y)) / PI;
  float i = min(count - 1.0, floor(side * count));
  float level = bar(int(i));
  float arc = (side * count - i - 0.5) * PI / count * r;
  float halfWidth = 0.5 * PI / count * inner * clamp(0.62 * uThickness, 0.08, 0.96);
  float halfLength = max(level * 0.15, halfWidth);
  float a = cover(roundedBox(vec2(arc, r - inner - halfLength), vec2(halfWidth, halfLength), halfWidth));
  vec3 color = palette((i + 0.5) / count) * (0.6 + 0.35 * level + 0.12 * uBeat) * a;

  float ring = cover(abs(r - inner + 0.014) - 0.0016 * uThickness);
  color = mix(color, palette(side) * (0.7 + 0.5 * uBass), ring);
  a = max(a, ring);
  return vec4(color, a);
}`,
}
