import type { ModeDefinition } from './mode.ts'

/** Each particle's position is a formula of travel, so any frame can be drawn on its own. */
export const particles: ModeDefinition = {
  label: 'Particles',
  points: {
    count: 1600,
    vertex: `
uniform float uShortSide;
out vec3 vColor;
out float vAlpha;
void main() {
  float id = float(gl_VertexID);
  float a = hash(id), b = hash(id + 5000.0), c = hash(id + 9000.0);
  int band = int(a * a * float(uBarCount));
  float level = bar(band);
  float journey = b + uTravel * (0.05 + 0.09 * c);
  float life = fract(journey);
  float angle = 6.2831853 * hash(id * 1.37 + 13000.0 + floor(journey) * 61.0) + (uTravel * 0.12 + life * 1.1) * (c < 0.5 ? 1.0 : 0.6);
  float reach = length(uHalf) * 1.05;
  float radius = 0.03 + pow(life, 1.45) * reach + 0.05 * level * life + 0.012 * uPulse;
  vec2 p = vec2(cos(angle), sin(angle)) * radius * uZoom;
  gl_Position = vec4(p / uHalf, 0.0, 1.0);
  float size = (0.0022 + 0.0085 * c * c + 0.016 * level * level) * uThickness * (0.5 + life);
  gl_PointSize = max(1.5, size * 2.0 * uZoom * uShortSide);
  vColor = palette(a) * (0.5 + 0.65 * level + 0.2 * uBeat);
  vAlpha = ramp(0.0, 0.12, life) * ramp(1.0, 0.8, life) * (0.35 + 0.65 * level);
}`,
  },
  fragment: `
in vec3 vColor;
in float vAlpha;
vec4 shade(vec2 p) {
  float d = length(gl_PointCoord - 0.5) * 2.0;
  float a = ramp(1.0, 0.55, d) * vAlpha;
  return vec4(vColor * a, a * 0.7);
}`,
}
