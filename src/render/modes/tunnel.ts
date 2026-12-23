import type { ModeDefinition } from './mode.ts'

export const tunnel: ModeDefinition = {
  label: 'Tunnel',
  fragment: `
vec4 shade(vec2 p) {
  const float PI = 3.14159265;
  // The vanishing point wanders slowly to keep the camera alive.
  p -= 0.05 * vec2(sin(uTravel * 0.31), cos(uTravel * 0.23));
  float r = length(p);
  float depth = 0.32 / max(r, 0.004);
  float z = depth + uTravel * 1.5;
  float turn = atan(p.x, -p.y) + 0.22 * sin(z * 0.24) + uTravel * 0.05;
  float side = abs(mod(turn + PI, 2.0 * PI) - PI) / PI;

  float rows = z * 1.6;
  float row = floor(rows);
  float sectors = 14.0;
  float sector = min(sectors - 1.0, floor(side * sectors));
  // Tiles further away repeat a little less energy, like an echo down the tunnel.
  float level = bar(int((sector + 0.5) / sectors * 0.85 * float(uBarCount)));
  float lit = pow(level, 1.3) * (0.45 + 0.75 * hash(row * 7.0 + sector * 3.1));

  vec2 tile = vec2((fract(side * sectors) - 0.5) / sectors * PI * r, (fract(rows) - 0.5) * r * r / (0.32 * 1.6));
  vec2 size = vec2(0.5 / sectors * PI * r, 0.5 * r * r / (0.32 * 1.6));
  float gap = 0.12 * min(size.x, size.y) + 0.0008;
  vec2 inside = size - gap;
  float edge = roundedBox(tile, inside, 0.25 * min(inside.x, inside.y));
  float fill = cover(edge);
  float rim = cover(abs(edge + 0.0014 * uThickness) - 0.0012 * uThickness);

  float fog = ramp(0.02, 0.24, r);
  vec3 tint = paletteLoop(side * 0.9 + row * 0.055);
  vec3 color = tint * (fill * (0.05 + 1.05 * lit) + rim * (0.22 + 0.5 * lit + 0.25 * uBeat)) * fog;
  float core = exp(-r * r * 190.0 / (1.0 + 1.6 * uBass));
  color += palette(0.5) * core * (0.25 + 0.8 * uBass);
  return vec4(color, clamp(max(fill * fog * 0.85, core), 0.0, 1.0));
}`,
}
