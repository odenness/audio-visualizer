import { defineConfig } from 'vitest/config'

export default defineConfig({
  // Relative paths work both locally and under /audio-visualizer/ on GitHub Pages.
  base: './',
  build: { target: 'es2023' },
  worker: { format: 'es' },
  test: { include: ['tests/unit/**/*.test.ts'] },
})
