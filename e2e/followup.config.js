// No shared server, sign-in, cleanup hooks or database.
import { defineConfig } from '@playwright/test'
export default defineConfig({
  testDir: 'isolated', testMatch: 'followup.spec.js', workers: 1, timeout: 60000,
  projects: [{ width: 390, height: 844 }, { width: 1280, height: 900 }].map(viewport => ({
    name: String(viewport.width), use: { viewport, video: { mode: 'on', size: viewport } },
  })),
  outputDir: 'reports/followup', use: { locale: 'ko-KR', serviceWorkers: 'block' },
})
