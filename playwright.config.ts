import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: 'tests/browser',
  outputDir: 'test-results',
  // Rendering and encoding share one graphics card, so more workers make results less reliable.
  workers: 2,
  fullyParallel: true,
  timeout: 60_000,
  forbidOnly: !!process.env.CI,
  use: {
    baseURL: 'http://localhost:5199',
    // Bundled Chromium has no H.264 encoder, so the tests need the real Chrome.
    channel: 'chrome',
    viewport: { width: 1440, height: 900 },
  },
  webServer: { command: 'npx vite --port 5199 --strictPort', url: 'http://localhost:5199', reuseExistingServer: !process.env.CI },
})
