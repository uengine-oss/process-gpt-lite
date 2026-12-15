import { defineConfig } from '@playwright/test'
export default defineConfig({
  testDir: 'tests/feature', testMatch: 'model-retry.spec.js', workers: 1, timeout: 60000,
  outputDir: 'reports/model-retry', use: { locale: 'ko-KR', viewport: { width: 1200, height: 900 },
    video: { mode: 'on', size: { width: 1200, height: 900 } } },
})
