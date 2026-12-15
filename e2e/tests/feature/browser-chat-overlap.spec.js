// F-BCO-01: render the actual project column with local messages and no BFF or external sites.
import { test, expect } from '@playwright/test'
import { createServer } from 'vite'
import vue from '@vitejs/plugin-vue'
import { fileURLToPath } from 'node:url'

async function snap(page, info, name) {
  const path = info.outputPath(name + '.png')
  await page.screenshot({ path })
  return path
}

let server
test.beforeAll(async () => {
  server = await createServer({
    root: fileURLToPath(new URL('../../../', import.meta.url)), configFile: false, envFile: false,
    plugins: [vue()], server: { host: '127.0.0.1', port: 0, hmr: false }, logLevel: 'error',
  })
  await server.listen()
})
test.afterAll(() => server?.close())

for (const [width, height] of [[1280, 800], [390, 844], [844, 390]]) {
  test(`F-BCO-01 진행 중인 미리보기 · 전달 내용 · 다음 답 · 승인 (${width})`, async ({ page }, info) => {
    const base = server.resolvedUrls.local[0]
    const decisions = []
    await page.setViewportSize({ width, height })
    await page.route('**/*', (r) => {
      if (!r.request().url().startsWith(base)) return r.abort()
      if (r.request().isNavigationRequest()) return r.fulfill({ contentType: 'text/html', body: '<div id="app"></div>' })
      if (r.request().url() === base + 'api/choices/ask') decisions.push(r.request().postDataJSON().value)
      if (r.request().url().startsWith(base + 'api/')) return r.fulfill({ json: {} })
      return r.continue()
    })
    await page.goto(base)
    await page.evaluate(() => import('/e2e/fixtures/browser-chat-overlap.js'))
    const live = page.locator('[data-id="live"]')
    const preview = live.locator('.screen')
    const heard = live.getByTestId('task-heard')
    const after = page.locator('[data-id="after0"]')
    await expect(heard).toBeVisible()
    await page.evaluate(() => Promise.all(document.getAnimations().filter(a => Number.isFinite(a.effect.getTiming().iterations)).map(a => a.finished.catch(() => {}))))
    const place = y => live.evaluate((el, top) => {
      const box = el.closest('.msgs')
      box.scrollTop += el.getBoundingClientRect().top - top
    }, y)
    await place(100)
    const top = async el => (await el.boundingBox()).y
    const bottom = async el => { const r = await el.boundingBox(); return r.y + r.height }
    expect(await top(heard)).toBeGreaterThan(await bottom(preview))
    const foot = page.locator('.foot')
    if (height < 640) {
      await place(-230)
      expect(await top(heard)).toBeGreaterThan(90)
    }
    expect(await bottom(heard)).toBeLessThan(await top(foot))
    await info.attach('instructions', { path: await snap(page, info, 'instructions') })
    await place(100)
    const orig = await top(heard)
    await place(25)
    await info.attach('scroll', { path: await snap(page, info, 'scroll') })
    expect(await top(heard)).toBeCloseTo(orig - 75, 0)
    if (height >= 640) expect(await top(preview)).toBeGreaterThan(70)
    else expect(await top(preview)).toBeCloseTo(25, 0)
    await live.getByTestId('run-journal-toggle').click({ trial: true })
    expect(await bottom(live)).toBeLessThanOrEqual(await top(after))
    await place(-530)
    expect(await bottom(preview)).toBeLessThanOrEqual(await top(after))
    await expect(page.getByRole('button', { name: '브라우저 작업 보기' })).toBeVisible()
    await place(height < 640 ? -110 : 100)
    await live.getByRole('button', { name: '작업 취소' }).click({ trial: true })
    await live.getByRole('button', { name: '확장' }).click()
    await page.locator('.handoff').getByRole('button', { name: '닫기' }).click()
    await page.evaluate(() => {
      const task = window.store.messages.project.find(m => m.id === 'live')
      Object.assign(task.content, { state: 'needs_input', need: 'approve', reason: '폴더에 파일을 올릴까요?' })
      window.store.messages.project.push({ ...task, id: 'ask', kind: 'choice', content: { state: 'pending', taskId: 'live', approval: true } })
    })
    const approve = live.getByTestId('task-approve')
    await approve.evaluate(el => el.scrollIntoView({ block: 'center' }))
    expect(await bottom(approve)).toBeLessThan(await top(foot))
    expect(await bottom(live)).toBeLessThanOrEqual(await top(after))
    await info.attach('approval', { path: await snap(page, info, 'approval') })
    const decline = width === 390
    await (decline ? live.getByTestId('task-decline') : approve).click()
    await expect.poll(() => decisions).toEqual([decline ? '취소' : '승인'])
  })
}
