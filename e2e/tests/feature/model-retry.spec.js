import { test, expect } from '@playwright/test'
import { once } from 'node:events'
import { fileURLToPath } from 'node:url'
import { build } from 'vite'
import { readFileSync } from 'node:fs'
import vue from '@vitejs/plugin-vue'
import { fixture } from '../../../server/test/modelRetryFixture.mjs'

// Keep fixture chrome responsive. Use the app's dark tokens locally without loading the remote font imports.
const tokens = readFileSync(new URL('../../../src/styles/base.css', import.meta.url), 'utf8').match(/:root\s*\{[^}]*\}/)[0]
const mobileShell = `<meta name="viewport" content="width=device-width, initial-scale=1"><style>
@media(max-width:500px){body{padding:10px}main{padding:12px}}
@media(prefers-color-scheme:dark){${tokens}
  :root{color-scheme:dark;--sub:var(--text-primary);--muted:var(--text-primary)}
  body{color:var(--text-primary);background:#101012}main,.pmenu{background:var(--surface-secondary)!important}
  small{color:var(--text-primary)}.request{background:var(--chip-bg)}
}</style>`

// Mount the actual Skills settings component without loading app credentials or starting background services.
test('F-MR-02 • 채팅 입력창에서 계획 검증 실패, 전환, 승인, 로컬 재사용', async ({ page }, info) => {
  const { app, db, calls, skills } = fixture()
  const root = fileURLToPath(new URL('../../../', import.meta.url))
  const entry = 'retry-entry.js'
  const result = await build({ root, resolve: { alias: { pako: root + 'e2e/node_modules/pako/index.js' } }, configFile: false, envFile: false, logLevel: 'error', plugins: [vue(), {
    name: 'retry-screen', resolveId(id) { if (id === entry) return id },
    load(id) { if (id === entry) return `
      import { createApp } from 'vue'
      import { createPinia } from 'pinia'
      import { createRouter, createMemoryHistory } from 'vue-router'
      import { ref, h } from 'vue'
      import { useApp } from '/src/stores/app.js'
      import Composer from '/src/components/Composer.vue'
      import Reply from '/src/components/ModelRetryReply.vue'
      const UI = { setup() {
        const app = useApp(), rows = ref([])
        app.mainThread = { id:'chat', kind:'chat' }
        app.activeId = 'chat'
        app.me = { user: { id:'a' } }
        app.loadConversations = async () => {}
        async function send(text, options) {
          await app.send(text, 'chat', undefined, [], options)
          rows.value = (await (await fetch('/api/threads/chat/messages')).json()).slice(-2)
        }
        return () => [h(Composer, { onSend:send }), ...rows.value.map(r => r.modelRetry ?
          h(Reply, { key:r.modelRetry.id, content:r }) : h('p',{class:'request'},r.text))]
      } }
      createApp(UI).use(createPinia()).use(createRouter({ history:createMemoryHistory(), routes:[{path:'/',component:UI}] })).mount('#app')` },
  }], build: { write: false, minify: false, rollupOptions: { input: entry, output: { codeSplitting: false } } } })
  for (const f of result.output) app.get('/' + f.fileName, (_, res) => res.type(f.type === 'chunk' ? 'js' : 'css').send(f.code || f.source))
  const files = result.output.map(f => f.fileName)
  app.get('/', (_, res) => res.send(`<!doctype html><meta charset="utf-8">
    <link rel="stylesheet" href="/${files.find(f => f.endsWith('.css'))}">
    <style>:root{--text:#202c46;--sub:#43506c;--ink:#202c46;--accent:#3546a3;--muted:#43506c} #app{display:flex;flex-direction:column;min-height:640px}.composer{order:1;margin-top:auto}.pmenu{background:white!important;box-shadow:0 8px 28px #23305633!important}.box{display:flex;align-items:center;border:1px solid #aab3ca;border-radius:15px;padding:10px;gap:8px} textarea{flex:1;font:inherit;resize:none;border:none} button{border:none;background:none} .request{padding:10px 15px;border-radius:14px;background:#ebeffd;text-align:right} .composer{margin-bottom:16px} body{font:16px system-ui;color:#202c46;background:#f2f5fa;margin:0 auto;padding:24px;max-width:820px}main{background:white;border-radius:18px;padding:22px}h2{margin:0 0 16px}small{color:#53618a}</style>${mobileShell}
    <small>Process GPT Lite　 /　 채팅　　 ·　　 로컬 시험　모델 대역</small>
    <main><h2>단계별 답변</h2><div id="app"></div></main><script type="module" src="/${files.find(f => f.endsWith('.js'))}"></script>`))
  const server = app.listen(19522, '127.0.0.1')
  await once(server, 'listening')
  try {
    const url = 'http://127.0.0.1:19522'
    await page.route('**/*', r => r.request().url().startsWith(url + '/') ? r.continue() : r.abort())
    page.on('pageerror', e => console.error(e.message))
    const shot = async name => {
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize().width)
      await page.screenshot({ path: info.outputPath(name + '.png'), fullPage: true, animations: 'disabled' })
      if (process.env.RETRY_DEMO && info.project.name === 'desktop') await page.waitForTimeout(2600)
    }
    page.setDefaultTimeout(6000)
    await page.goto(url)
    const submit = async (text, external) => {
      await expect(page.getByLabel('이번 답변 방식')).toHaveCount(0)
      await page.locator('[data-test=chat-composer] textarea').fill(text)
      await page.getByTestId('composer-plus').click()
      if (process.env.RETRY_DEMO && info.project.name === 'desktop') await page.waitForTimeout(720)
      await page.getByTestId('plus-retry').click()
      await page.getByLabel('이번 답변 방식').selectOption('plan', { timeout: 5000 })
      if (process.env.RETRY_DEMO && info.project.name === 'desktop') await page.waitForTimeout(840)
      if (external) {
        await page.getByRole('checkbox').check()
        await shot('chat-menu')
      }
      await page.getByRole('button', { name:'확인', exact:true }).click()
      await page.getByRole('button', { name:'보내기', exact:true }).click()
    }
    await submit('이번 주 금요일에 공개할 시제품 준비 계획을 세워 줘.', false)
    await expect(page.getByText('다음 모델 또는 외부 전달 미허용')).toBeVisible()
    await shot('chat-blocked')
    await submit('금요일까지 시제품 공개 준비 계획을 세워 줘.', true)
    await expect(page.getByText('Claude Haiku · 성공')).toBeVisible()
    await expect(page.getByText('로컬 프렌티스 · 필수 항목 누락')).toBeVisible()
    await expect(page.getByText(/내 일반 에이전트도 이 절차를 쓸 수 있어요/)).toBeVisible()
    await shot('chat-pending')
    await page.getByRole('button', { name:'승인하고 내 스킬에 저장' }).click()
    await expect(page.getByText('내 스킬에 저장했어요.', { exact:false })).toBeVisible()
    expect(skills.size).toBe(1)
    await shot('chat-saved')
    await submit('다음 주 시제품 회고 계획을 작성해 줘.', false)
    await expect(page.getByText('승인한 내 스킬을 첫 시도에 적용했어요.')).toBeVisible()
    await expect(page.getByText('로컬 프렌티스 · 성공')).toBeVisible()
    await expect(page.getByText(/시제품 사용성 회고/)).toBeVisible()
    expect(calls.length).toBe(4)
    await shot('chat-reused')
    // F-CPL-08 — keyboard navigation and the accessible name after choosing a mode.
    const plus = page.getByTestId('composer-plus')
    await expect(plus).toHaveAccessibleName('추가 메뉴')
    await plus.press('ArrowDown')
    await expect(page.getByRole('menuitem')).toHaveCount(5)
    await page.keyboard.press('ArrowDown')
    await expect(page.getByTestId('plus-retry')).toBeFocused()
    await page.keyboard.press('Enter')
    const mode = page.getByRole('combobox', { name: '이번 답변 방식' })
    await expect(mode).toBeFocused()
    await mode.selectOption('plan')
    await page.keyboard.press('Tab')
    await expect(page.getByRole('button', { name:'확인', exact:true })).toBeFocused()
    await page.keyboard.press('Enter')
    await expect(plus).toBeFocused()
    await expect(plus).toHaveAccessibleName('추가 메뉴 · 이번 답변 방식 · 계획 수립')
    await plus.press('Enter')
    await page.getByTestId('plus-retry').press('Enter')
    await expect(mode).toBeFocused()
    await page.keyboard.press('Escape')
    await expect(plus).toBeFocused()
    expect(calls.length).toBe(4)
  } finally { server.close(); db.close() }
})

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
    <style>body{font:16px system-ui;color:#202c46;background:#f2f5fa;margin:0 auto;padding:24px;max-width:820px}main{background:white;border-radius:18px;padding:22px}h2{margin:0 0 16px}small{color:#53618a}</style>${mobileShell}
    <small>Process GPT Lite　 /　 설정　 /　 스킬　　 ·　　 로컬 시험　모델 대역</small>
    <main><h2>스킬</h2><div id="app"></div></main><script type="module" src="/${files.find(f => f.endsWith('.js'))}"></script>`))
  const server = app.listen(19521, '127.0.0.1')
  await once(server, 'listening')
  try {
    const url = 'http://127.0.0.1:19521'
    await page.route('**/*', r => r.request().url().startsWith(url + '/') ? r.continue() : r.abort())
    page.on('pageerror', e => console.error(e.message))
    const shot = async name => {
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize().width)
      await page.screenshot({ path: info.outputPath(name + '.png'), fullPage: true, animations: 'disabled' })
      if (process.env.RETRY_DEMO && info.project.name === 'desktop') await page.waitForTimeout(2600)
    }
    page.setDefaultTimeout(6000)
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
      await expect(page.getByText(/내 일반 에이전트도 이 절차를 쓸 수 있어요/)).toBeVisible()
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
