import { defineConfig } from '@playwright/test'
export default defineConfig({
  testDir: 'tests/feature', testMatch: 'model-retry.spec.js', workers: 1, timeout: 60000,
  outputDir: 'reports/model-retry', use: { locale: 'ko-KR' },
  projects: [
    { name: 'desktop', use: { viewport: { width: 1280, height: 900 }, video: { mode: 'on', size: { width: 1280, height: 900 } } } },
    { name: 'phone', use: { viewport: { width: 390, height: 844 }, isMobile: true, colorScheme: 'dark' } },
  ],
})
