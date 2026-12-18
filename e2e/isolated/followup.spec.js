// Run from repo root with e2e/node_modules/.bin/playwright test -c e2e/followup.config.js
import { test, expect } from '@playwright/test'
import { fileURLToPath } from 'node:url'
import { build } from 'vite'
import vue from '@vitejs/plugin-vue'

const origin = 'http://127.0.0.1:19540'
const files = new Map()
test.beforeAll(async () => {
  const root = fileURLToPath(new URL('../..', import.meta.url))
  const result = await build({
    root, configFile: false, envFile: false, plugins: [vue()], logLevel: 'error',
    resolve: { alias: { pako: root + 'e2e/node_modules/pako/index.js' } },
    build: { write: false, minify: false, rollupOptions: { input: root + 'e2e/isolated/followup.entry.js', output: { codeSplitting: false } } },
  })
  for (const file of result.output) files.set('/' + file.fileName, file)
})
const row = (id, role, kind, content) => ({
  id, thread_id: 'chat', role, kind, content, created_at: '2026-12-15T05:10:00.000Z',
})
const user = (id, text) => row(id, 'user', 'text', { text })
const answer = (id, text) => row(id, 'agent', 'text', { text, localAgent: { id: 'codex', label: 'Codex', where: '내 PC', jobId: 'job1' } })
const card = (id, extra) => row(id, 'agent', 'local_run', {
  chat: true, worker: true, jobId: id, person: '김하늘', device: '내 PC', label: 'Codex',
  state: 'running', text: '내 PC에서 Codex 실행 중', ...extra,
})
const followup = (state, extra) => card('job1', {
  followupMessageId: 'ask2', followupSteerId: 's2',
  steering: ['pending', 'sent', 'received'].includes(state), steers: [{ id: 's2', state, reason: state === 'failed' ? '연결이 끊겼어요' : null }],
  ...extra,
})
test('F-LFP-01 추가 요청과 카드의 위치, 재진입, 완료, 새 작업, 전달 실패', async ({ page }, info) => {
  const errors = []
  page.on('pageerror', e => { errors.push(e.message); console.error(e.message) })
  // Fulfil every request in memory, including the application bundle.
  await page.route('**/*', route => {
    const url = new URL(route.request().url())
    if (url.origin !== origin) return route.abort()
    if (url.pathname === '/') return route.fulfill({ contentType: 'text/html', body: `<!doctype html><html lang="ko" data-theme="light"><meta charset="utf-8">
      <link rel="stylesheet" href="${[...files.keys()].find(f => f.endsWith('.css'))}">
      <style>body {background:linear-gradient(140deg,#e8edfa,#f3f5f9 60%,#dfe8f9)}header{position:fixed;top:0;padding:22px 0;background:#e8edfa;left:0;right:0;text-align:center;color:#43506d;z-index:5;font:600 14px system-ui}</style>
      <header>Process GPT Lite　 ·　 내 PC 채팅　 ·　 모의 실행</header><div id="app"></div>
      <script type="module" src="${[...files.keys()].find(f => f.endsWith('.js'))}"></script></html>` })
    const file = files.get(url.pathname)
    if (!file) return route.fulfill({ json: [] })
    return route.fulfill({ contentType: file.type === 'chunk' ? 'text/javascript' : 'text/css', body: file.code ?? file.source })
  })
  const event = m => page.evaluate(msg => window.messageEvent(msg), m)
  const rows = page.locator('.inner > .row[data-id]')
  const order = ids => expect.poll(() => rows.evaluateAll(elements => elements.map(e => e.dataset.id))).toEqual(ids)
  const shot = async name => {
    await page.waitForTimeout(500)
    await page.screenshot({ path: info.outputPath(name + '.png') })
    if (process.env.FOLLOWUP_DEMO) await page.waitForTimeout(2300)
  }
  await page.goto(origin)
  await page.waitForFunction(() => typeof window.messageEvent === 'function')
  await event(user('ask1', '지난달 지출 내역을 표로 정리해 줘.'))
  await event(card('job1'))
  await event(answer('answer1', '지출 내역을 날짜별로 정리했어요.'))
  await order(['ask1', 'job1', 'answer1'])
  const job = page.locator('[data-job=job1]')
  const handle = await job.elementHandle()
  await shot('initial')
  await event(user('ask2', '교통비와 숙박비 합계도 추가해 줘.'))
  await event(followup('pending'))
  const after = ['ask1', 'answer1', 'ask2', 'job1']
  await order(after)
  await expect(job).toHaveCount(1)
  expect(await handle.evaluate(el => el.isConnected)).toBe(true)
  const progress = job.locator('[data-test=local-run-followup]')
  await expect(progress).toHaveAttribute('data-state', 'pending')
  await expect(progress).toBeInViewport()
  await shot('pending')
  await event(followup('sent'))
  await expect(progress).toHaveAttribute('data-state', 'sent')
  await shot('sent')
  await event(followup('received'))
  await expect(progress).toHaveAttribute('data-state', 'received')
  await order(after)
  await shot('received')
  await page.reload()
  await order(after)
  await expect(progress).toHaveAttribute('data-state', 'received')
  await event(followup('applied'))
  await expect(progress).toHaveAttribute('data-state', 'applied')
  await shot('applied')
  await event(followup('applied', { state: 'done', text: '세션을 닫았어요 — 다음 메시지는 같은 세션을 이어요' }))
  await event(answer('answer2', '교통비 4만 원, 숙박비 9만 원을 추가했어요. 총 13만 원입니다.'))
  await order([...after, 'answer2'])
  await expect(job).toHaveAttribute('data-state', 'done')
  await shot('completed')
  await event(user('ask3', '이번 달 지출도 정리해 줘.'))
  await event(card('job2', { text: '내 PC에서 Codex 실행 중 · 같은 세션을 이어서' }))
  await order([...after, 'answer2', 'ask3', 'job2'])
  await shot('next')
  await event(user('ask4', '식비는 빼 줘.'))
  await event(card('job2', { state: 'failed', followupMessageId: 'ask4', followupSteerId: 's4',
    text: '멈췄어요. PC 연결이 끊겼어요.', steers: [{ id: 's4', state: 'failed', failed: true, reason: '세션이 종료됐어요.' }] }))
  await order([...after, 'answer2', 'ask3', 'ask4', 'job2'])
  const failure = page.locator('[data-job=job2] [data-test=local-run-followup]')
  await expect(failure).toContainText('추가 요청을 전달하지 못했어요.')
  await expect(failure).toBeInViewport()
  await shot('failed')
  expect(errors).toEqual([])
})
