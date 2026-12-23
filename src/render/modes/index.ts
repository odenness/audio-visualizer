import type { Mode } from '../../settings.ts'
import { mirror } from './mirror.ts'
import type { ModeDefinition } from './mode.ts'
import { nebula } from './nebula.ts'
import { particles } from './particles.ts'
import { radial } from './radial.ts'
import { terrain } from './terrain.ts'
import { tunnel } from './tunnel.ts'
import { waveform } from './waveform.ts'

export const MODE_DEFINITIONS: Record<Mode, ModeDefinition> = {
  mirror, radial, waveform, particles, nebula, tunnel, terrain,
}
