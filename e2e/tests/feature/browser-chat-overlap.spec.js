// F-BCO-01/02: render the actual project column with local messages and no BFF or external sites.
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
  const id = height < 640 ? 'F-BCO-02' : 'F-BCO-01'
  test(`${id} 진행 중인 미리보기 · 전달 내용 · 다음 답 · 승인 (${width})`, async ({ page }, info) => {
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
    await approve.focus()
    await page.keyboard.press('Tab')
    await expect(live.getByTestId('task-decline')).toBeFocused()
    await page.keyboard.press('Shift+Tab')
    await expect(approve).toBeFocused()
    await approve.click({ trial: true })
    const decline = width === 390
    await (decline ? live.getByTestId('task-decline') : approve).click()
    await expect.poll(() => decisions).toEqual([decline ? '취소' : '승인'])

    // A filtered project has its own pinned topic bar. Its controls must remain usable.
    await page.evaluate(() => {
      const store = window.store
      store.messages.project.pop()
      for (const m of store.messages.project) m.content.conv = 'training'
      store.messages.project.find(m => m.id === 'live').content.state = 'running'
      store.topics.project = [{ id: 'training', title: '연수 자료' }]
      store.topicFilter = 'training'
    })
    await expect(page.getByTestId('cbar-all')).toBeVisible()
    await place(25)
    if (height >= 640) {
      const bar = page.getByTestId('cbar')
      expect(await top(preview)).toBeGreaterThan(await bottom(bar))
      // The bar can grow when its content wraps.
      await bar.evaluate(el => { el.style.minHeight = '68px' })
      await expect.poll(async () => await top(preview) - await bottom(bar)).toBeGreaterThan(0)
    }
    await page.getByTestId('cbar-all').click({ trial: true })
    await page.getByTestId('cbar-current').click({ trial: true })
    await info.attach('topic', { path: await snap(page, info, 'topic') })
    await page.getByTestId('cbar').evaluate(el => el.style.removeProperty('min-height'))
    await page.evaluate(() => {
      const store = window.store
      store.$patch({ activeId: 'main', mode: 'chat', mainThread: { id: 'main', kind: 'chat' },
        messages: { main: store.thread.map(m => ({ ...m, thread_id: 'main', content: { ...m.content, context: { conversationId: 'training', action: 'continue' } } })) },
        conversations: [{ id: 'training', title: '연수 자료' }], topicFilter: null, convFilter: 'training' })
    })
    const chatBar = page.getByTestId('cbar')
    await expect(chatBar).toHaveAttribute('data-scope', 'chat')
    await place(25)
    if (height >= 640) expect(await top(preview)).toBeGreaterThan(await bottom(chatBar))
    await page.getByTestId('cbar-all').click({ trial: true })
    await info.attach('filtered-chat', { path: await snap(page, info, 'filtered-chat') })
    await page.evaluate(() => { window.store.convFilter = null })
    await place(25)
    if (height >= 640) expect(await top(preview)).toBeCloseTo(96, 0)
  })
}
