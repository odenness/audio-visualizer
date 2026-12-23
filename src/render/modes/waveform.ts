import type { ModeDefinition } from './mode.ts'

export const waveform: ModeDefinition = {
  label: 'Waveform',
  fragment: `
float height(int i, float gain) {
  float x = float(i) / 511.0;
  float taper = ramp(0.0, 0.14, x) * ramp(1.0, 0.86, x);
  float v = texelFetch(uWave, ivec2(clamp(i, 0, 511), 0), 0).r * uSensitivity * gain;
  return v / (1.0 + 0.35 * abs(v)) * taper * uHalf.y * 0.85;
}
float strand(vec2 p, float gain) {
  float step = uHalf.x * 2.0 / 511.0;
  int middle = int(floor((p.x + uHalf.x) / step));
  float nearest = 1e3;
  for (int i = middle - 5; i <= middle + 5; i++) {
    vec2 a = vec2(float(i) * step - uHalf.x, height(i, gain));
    vec2 b = vec2(float(i + 1) * step - uHalf.x, height(i + 1, gain));
    vec2 along = b - a;
    nearest = min(nearest, length(p - a - along * clamp(dot(p - a, along) / dot(along, along), 0.0, 1.0)));
  }
  return nearest;
}
vec4 shade(vec2 p) {
  vec3 color = vec3(0.0);
  float alpha = 0.0;
  float x = p.x / uHalf.x * 0.5 + 0.5;
  for (int layer = 3; layer >= 0; layer--) {
    float depth = float(layer);
    float line = 0.0042 * uThickness * (1.0 - depth * 0.18);
    float a = cover(strand(p, 1.25 - depth * 0.45) - line) * (1.0 - depth * 0.24);
    color = mix(color, palette(x + depth * 0.06) * (0.85 + 0.35 * uBass), a);
    alpha = max(alpha, a);
  }
  return vec4(color * alpha, alpha);
}`,
}
