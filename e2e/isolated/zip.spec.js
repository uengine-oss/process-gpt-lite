// Run from repo root with e2e/node_modules/.bin/playwright test -c e2e/zip.config.js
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
    build: { write: false, minify: false, rollupOptions: { input: root + 'e2e/isolated/zip.entry.js', output: { codeSplitting: false } } },
  })
  for (const file of result.output) files.set('/' + file.fileName, file)
})

test('정정 뒤 최신 ZIP 후보를 다시 선택하고 새 카드만 확인한다', async ({ page }, info) => {
  const { selectFile, candidates } = await import('../../server/lib/browserFilePicker.js')
  const errors = [], posts = []
  page.on('pageerror', e => { errors.push(e.message); console.error(e.message) })
  await page.route('**/*', route => {
    const url = new URL(route.request().url())
    if (url.origin !== origin) return route.abort()
    if (url.pathname === '/') return route.fulfill({ contentType: 'text/html', body: `<!doctype html><html lang="ko" data-theme="light"><meta charset="utf-8">
      <link rel="stylesheet" href="${[...files.keys()].find(f => f.endsWith('.css'))}">
      <style>body{background:linear-gradient(140deg,#eaf1fb,#fafafe 60%,#e4e8fa);padding:0 14px;overflow:auto}
      header{padding:16px 0;text-align:center;color:#43506d;font:600 14px system-ui}#app{max-width:480px;margin:auto}</style>
      <header>Process GPT Lite　 ·　 모의 파일 선택</header><div id="app"></div>
      <script type="module" src="${[...files.keys()].find(f => f.endsWith('.js'))}"></script></html>` })
    if (url.pathname.includes('/choices/')) posts.push([url.pathname, route.request().postDataJSON().value])
    const file = files.get(url.pathname)
    if (!file) return route.fulfill({ json: {} })
    return route.fulfill({ contentType: file.type === 'chunk' ? 'text/javascript' : 'text/css', body: file.code ?? file.source })
  })
  await page.goto(origin)
  await page.waitForFunction(() => typeof window.messageEvent === 'function')
  const event = (id, kind, content) => page.evaluate(msg => window.messageEvent(msg), { id, thread_id: 'chat', role: 'agent', kind, content, created_at: new Date().toISOString() })
  const shot = async name => {
    await page.waitForTimeout(450)
    await page.screenshot({ path: info.outputPath(name + '.png') })
    if (process.env.ZIP_DEMO && info.project.name === '390') await page.waitForTimeout(3200)
  }
  const task = { userId: 'owner', threadId: 'chat', sourceTurnId: 'run', heard: [], goal: '자료 업로드' }
  const docs = Array.from({ length: 6 }, (_, i) => ({ id: 'card:' + i, name: 'Day ' + (i%3+1) + ' 강의자료.' + (i < 3 ? 'pdf' : 'pptx'), from: 'chat', src: { key: String(i) } }))
  const zip = { name: 'ClaudeCode-Windows.zip', path: '/workspace/mock/ClaudeCode-Windows.zip' }
  const turn = { userId: 'owner', threadId: 'chat', id: 'run', made: [] }
  const meta = { state: 'needs_input', need: 'choice', title: 'Google Drive에 자료 올리기', site: 'drive.google.com', siteName: 'Google Drive',
    reason: 'drive.google.com에 올릴 원본 파일을 골라 주세요. 찾는 파일이 없으면 채팅에서 요청을 고쳐 주세요.' }
  const msg = { taskId: 'task', state: 'pending', files: true }
  const choice = page.getByTestId('task-option'), submit = page.getByTestId('task-choose')
  const result = await selectFile(task, '', {
    load: () => candidates(task, async () => docs, () => [turn]),
    judge: async () => ({ pick: null, maybe: docs }),
    ask: async options => {
      const corrected = task.heard.length > 0
      await event('task', 'task', { ...meta, ...(corrected ? { steered: { text: task.heard[0] } } : {}) })
      await event(corrected ? 'new' : 'old', 'choice', { ...msg, options })
      await expect(choice).toHaveCount(6)
      await expect(submit).toBeDisabled()
      if (!corrected) {
        await shot('initial')
        await choice.first().click()
        await expect(submit).toBeEnabled()
        await shot('prior')
        task.heard.push('강의자료 대신 방금 받은 윈도우용 ZIP을 올려 줘.')
        turn.made.push(zip)
        await event('old', 'choice', { ...msg, state: 'answered', typed: true, value: task.heard[0] })
        return options[0]
      }
      await expect(choice.first()).toContainText(zip.name)
      await expect(page.getByTestId('task-heard')).toContainText('ZIP')
      await shot('corrected')
      await choice.first().click()
      await shot('selected')
      await submit.click()
      await expect.poll(() => posts.length).toBe(1)
      expect(posts[0][0]).toMatch(/choices\/new$/)
      return posts[0][1]
    },
  })
  expect(result.chosen.name).toBe(zip.name)
  await event('new', 'choice', { ...msg, state: 'answered', value: posts[0][1] })
  await event('task', 'task', { ...meta, need: 'approve', reason: '올릴 파일과 대상 폴더를 확인해 주세요.' })
  await event('approval', 'choice', { taskId: 'task', state: 'pending', approval: true, upload: true, question: 'ClaudeCode-Windows.zip을 Google Drive의 교육 자료 폴더에 올릴까요?' })
  await expect(page.getByTestId('task-approve')).toBeVisible()
  await shot('approval')
  expect(errors).toEqual([])
})
