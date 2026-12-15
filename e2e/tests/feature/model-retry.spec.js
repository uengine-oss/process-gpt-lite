import { test, expect } from '@playwright/test'
import { once } from 'node:events'
import { fileURLToPath } from 'node:url'
import { build } from 'vite'
import vue from '@vitejs/plugin-vue'
import { fixture } from '../../../server/test/modelRetryFixture.mjs'

// Mount the actual Skills settings component without loading app credentials or starting background services.
test('F-MR-01 • 외부 거절, 전환, 저장 거절, 승인, 다음 글에 재사용', async ({ page }, info) => {
  const { app, db, calls, skills } = fixture()
  const root = fileURLToPath(new URL('../../../', import.meta.url))
  const entry = 'retry-entry.js'
  const result = await build({ root, resolve: { alias: { pako: root + 'e2e/node_modules/pako/index.js' } }, configFile: false, envFile: false, logLevel: 'error', plugins: [vue(), {
    name: 'retry-screen', resolveId(id) { if (id === entry) return id },
    load(id) { if (id === entry) return `
      import { createApp } from 'vue'
      import { createPinia } from 'pinia'
      import { createRouter, createMemoryHistory } from 'vue-router'
      import Skills from '/src/components/SkillList.vue'
      createApp(Skills).use(createPinia()).use(createRouter({ history:createMemoryHistory(), routes:[{path:'/',component:Skills}] })).mount('#app')` },
  }], build: { write: false, minify: false, rollupOptions: { input: entry, output: { codeSplitting: false } } } })
  for (const f of result.output) app.get('/' + f.fileName, (_, res) => res.type(f.type === 'chunk' ? 'js' : 'css').send(f.code || f.source))
  const files = result.output.map(f => f.fileName)
  app.get('/', (_, res) => res.send(`<!doctype html><meta charset="utf-8">
    <link rel="stylesheet" href="/${files.find(f => f.endsWith('.css'))}">
    <style>body{font:16px system-ui;color:#202c46;background:#f2f5fa;margin:0 auto;padding:24px;max-width:820px}main{background:white;border-radius:18px;padding:22px}h2{margin:0 0 16px}small{color:#53618a}</style>
    <small>Process GPT Lite　 /　 설정　 /　 스킬　　 ·　　 로컬 시험　모델 대역</small>
    <main><h2>스킬</h2><div id="app"></div></main><script type="module" src="/${files.find(f => f.endsWith('.js'))}"></script>`))
  const server = app.listen(19521, '127.0.0.1')
  await once(server, 'listening')
  try {
    const url = 'http://127.0.0.1:19521'
    await page.route('**/*', r => r.request().url().startsWith(url + '/') ? r.continue() : r.abort())
    page.on('pageerror', e => console.error(e.message))
    const shot = async name => {
      await page.screenshot({ path: info.outputPath(name + '.png'), fullPage: true })
      if (process.env.RETRY_DEMO) await page.waitForTimeout(2600)
    }
    await page.goto(url)
    await page.locator('summary').click({ timeout: 5000 })
    const input = page.getByLabel('분석할 글')
    const click = name => page.getByRole('button', { name, exact: true }).click()
    await input.fill('금요일에 시제품을 공개한다.\n다음 회의는 월요일이다.')
    await click('추출하기')
    await expect(page.getByText('다음 모델 또는 외부 전달 미허용')).toBeVisible()
    expect(calls.length).toBe(1)
    await shot('blocked')
    for (const yes of [false, true]) {
      await page.getByRole('checkbox').check()
      await click('추출하기')
      await expect(page.getByText('Claude Haiku · 성공')).toBeVisible()
      expect(skills.size).toBe(0)
      if (yes) await shot('pending')
      await click(yes ? '승인하고 내 스킬에 저장' : '저장 안 함')
      await expect(page.getByText(yes ? '내 스킬 · 비공개' : '저장하지 않았어요.')).toBeVisible()
      await shot(yes ? 'saved' : 'rejected')
    }
    await input.fill('화요일에 품질 검사를 시작한다.')
    await click('추출하기')
    await expect(page.getByText('승인한 내 스킬을 첫 시도에 적용했어요.')).toBeVisible()
    await expect(page.getByText('로컬 프렌티스 · 성공')).toBeVisible()
    expect(calls.length).toBe(6)
    await shot('reused')
  } finally { server.close(); db.close() }
})
