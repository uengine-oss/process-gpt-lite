// 브라우저 작업을 서버 브라우저로 — PC 가 켜져 있어도(스펙 browser-handoff 「서버 브라우저를 고르기」 · 「PC 화면이 오지 않을 때」,
// 2026-12-02 사용자: 「Pc 에 연결된 브라우저 사용시 진행상태가 보이지 않음 … pc 에 연결된 브라우저에서 동작하길 원치 않고 서버 파드에서
// 돌리고 싶은 경우도 지원」). 모델 · 데스크톱 없이 고정 카드로, 단추가 보내는 것은 page.route 로 받아 본다.
//   F-BW-01 휴대폰(390): PC 에서 일하는 카드의 확장 화면 — 「서버에서 이어서」 → /api/browser/route { taskId, to: 'server' }, 단추는 모두 화면 안에
//           (두 줄로 넘어가도) 단추 글자가 두 줄로 깨지지 않는다(전에는 「계획 / 2/6」 · 「작업 취 / 소」)
//   F-BW-02 PC 화면이 오지 않는 카드(noDraw): 그 자리에 「서버에서 이어서」, PC 앱이 옛 판이면 「PC 앱을 0.2.13 버전으로 올리면 진행 화면이
//           보여요」와 내려받기 — 옮길 수 없다는 답이면 까닭을 말한다
//   F-BW-03 PC 브라우저를 기다리며 줄 선 카드(pcLine): 「서버에서 바로 시작」 → /api/browser/route { taskId, to: 'server' }
//   F-BW-04 설정 「브라우저 작업 위치」(웹 · 휴대폰에서도 바꿈): 「늘 서버」 → PUT /api/browser/where { where: 'server' }, 지금 어디서
//           도는지 줄이 바뀐다 · 저장할 곳이 없으면(kept: false) 칸이 잠기고 그렇게 말한다
//   F-BW-05 서버 브라우저를 고른 작업의 카드(where.why asked · person)는 「서버 브라우저」라고 말한다
//   cd e2e && PGPT_URL=http://127.0.0.1:5273 API_URL=http://127.0.0.1:8873 npx playwright test --project=feature tests/feature/browser-where.spec.js
import fs from 'node:fs'
import path from 'node:path'
import { test, expect } from '../../lib/fixtures.js'
import { PNG } from '../../lib/seed.js'

const PHONE = { viewport: { width: 390, height: 844 } }
const shot = PNG(640, 400, [40, 120, 200]).toString('base64')
const steps = [{ text: '상점 열기', done: true }, { text: '찾기', done: false }]
const onPc = { kind: 'local', device: '테스트 맥', deviceId: 'dev-1' }
async function photo(page, testInfo, name) {
  const dir = process.env.BW_SHOTS || testInfo.outputDir
  fs.mkdirSync(dir, { recursive: true })
  const file = path.join(dir, `${name}.png`)
  await page.screenshot({ path: file })
  await testInfo.attach(name, { path: file, contentType: 'image/png' })
}
const toChat = (page) => page.locator('button, a').filter({ hasText: /^채팅$/ }).first().click()
// what the card's buttons send (answered here: ok, or what the test says)
function listen(page, answer = () => ({ ok: true })) {
  const sent = []
  page.route(/\/api\/browser\/(route|show|resume)$/, (route) => {
    const r = route.request()
    const name = r.url().split('/').pop()
    sent.push([name, r.postDataJSON()])
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(name === 'route' ? answer() : { ok: true }) })
  })
  return sent
}

test.describe('브라우저 작업 · 서버 브라우저를 고르기', () => {
  test('F-BW-01 휴대폰: PC 에서 일하는 카드의 확장 화면 「서버에서 이어서」 — 단추는 모두 화면 안에, 글자가 깨지지 않는다', async ({ pageAs, db }, testInfo) => {
    const page = await pageAs('bw-card-move', PHONE)
    const th = await db.clearMain(page.user.id)
    const [, task] = await db.addMessages(th, [
      { role: 'user', kind: 'text', content: { text: '가상 영상 사이트에 가상 영상 올려 줘' } },
      { role: 'agent', kind: 'task', content: { title: '가상 영상 올리기', goal: 'g', steps, state: 'running', shot, where: onPc } },
    ])
    const sent = listen(page)
    await page.goto('/chat')
    await toChat(page)
    const card = page.locator(`.row[data-id="${task.id}"]`)
    await expect(card.getByTestId('task-where')).toHaveText('내 PC · 테스트 맥', { timeout: 20_000 })
    await card.getByRole('button', { name: '확장' }).click()
    const full = page.locator('.handoff')
    await expect(full).toBeVisible()
    const move = full.getByTestId('task-move-server')
    await expect(move).toHaveText('서버에서 이어서')
    // every pill one line high (40 px) — the row scrolls sideways instead
    const pills = full.locator('.bar .pill')
    const n = await pills.count()
    expect(n).toBeGreaterThanOrEqual(5)
    // (the full view grows in — measured once it has)
    await expect.poll(async () => Math.round((await pills.first().boundingBox()).height)).toBe(40)
    for (let i = 0; i < n; i++) expect(Math.round((await pills.nth(i).boundingBox()).height), `단추 ${i} 한 줄`).toBe(40)
    // every pill on the screen (a second row when they do not fit one)
    for (let i = 0; i < n; i++) { const b = await pills.nth(i).boundingBox(); expect(b.x >= 0 && b.x + b.width <= 390, `단추 ${i} 화면 안`).toBe(true) }
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
    await page.waitForTimeout(600)
    await photo(page, testInfo, 'bw-f01-full-move')
    await move.scrollIntoViewIfNeeded()
    await move.click()
    await expect.poll(() => sent.filter(([n]) => n === 'route').length).toBe(1)
    expect(sent.find(([n]) => n === 'route')[1]).toEqual({ taskId: task.id, to: 'server' })
    expect(page.errors).toEqual([])
  })

  test('F-BW-02 PC 화면이 오지 않는 카드: 그 자리에 「서버에서 이어서」, 옛 PC 앱이면 새 판과 내려받기 — 옮길 수 없으면 까닭', async ({ pageAs, db }, testInfo) => {
    const page = await pageAs('bw-card-nodraw', PHONE)
    const th = await db.clearMain(page.user.id)
    const where = { ...onPc, update: { have: '0.2.10', latest: '0.2.13', download: 'https://www.uengine.org/contents/processgptlite.html#desktop' } }
    const [, task] = await db.addMessages(th, [
      { role: 'user', kind: 'text', content: { text: '가상 영상 사이트에 가상 영상 올려 줘' } },
      { role: 'agent', kind: 'task', content: { title: '가상 영상 올리기', goal: 'g', steps, state: 'running', where } },
    ])
    await page.route(/\/api\/browser\/frame\?taskId=/, (route) => route.fulfill({ status: 200, contentType: 'application/json',
      body: JSON.stringify({ data: null, url: 'https://video.example/upload', running: true, taskId: task.id, where, noDraw: true }) }))
    let answer = { ok: false }
    const sent = listen(page, () => answer)
    await page.goto('/chat')
    await toChat(page)
    const card = page.locator(`.row[data-id="${task.id}"]`)
    const nd = card.getByTestId('task-nodraw')
    await expect(nd.locator('.still')).toHaveText('PC 화면을 받지 못하고 있어요 — 작업은 이어서 해요', { timeout: 20_000 })
    await expect(card.getByTestId('task-pc-update')).toContainText('PC 앱을 0.2.13 버전으로 올리면 진행 화면이 보여요')
    await expect(card.getByTestId('task-pc-update').getByRole('link', { name: '내려받기' })).toHaveAttribute('href', where.update.download)
    await card.scrollIntoViewIfNeeded()
    await photo(page, testInfo, 'bw-f02-nodraw-move')
    // the server says it cannot move it now (it waits for an answer): said, not silent
    await card.getByTestId('task-nodraw-move').click()
    await expect(card.getByTestId('task-move-error')).toHaveText('지금은 옮길 수 없어요 — 답을 기다리는 중이거나 이미 끝났어요.')
    answer = { ok: true }
    await card.getByTestId('task-nodraw-move').click()
    await expect.poll(() => sent.filter(([n]) => n === 'route').length).toBe(2)
    expect(sent.filter(([n]) => n === 'route')[1][1]).toEqual({ taskId: task.id, to: 'server' })
    await expect(card.getByTestId('task-move-error')).toHaveCount(0)
    // the screen-tap still opens the full view (the button did not)
    await expect(page.locator('.handoff')).toHaveCount(0)
    expect(page.errors).toEqual([])
  })

  test('F-BW-03 PC 브라우저를 기다리며 줄 선 카드: 「서버에서 바로 시작」', async ({ pageAs, db }, testInfo) => {
    const page = await pageAs('bw-card-queued', PHONE)
    const th = await db.clearMain(page.user.id)
    const [, task] = await db.addMessages(th, [
      { role: 'user', kind: 'text', content: { text: '가상 상점에서 가상 배 찾아 줘' } },
      { role: 'agent', kind: 'task', content: { title: '가상 상점에서 배 찾기', goal: 'g', steps, state: 'queued', pcLine: true, noFront: true,
        reason: "PC 브라우저는 작업을 하나씩 해요. 앞 작업 '가상 영상 올리기'이(가) 끝나면 시작해요." } },
    ])
    const sent = listen(page)
    await page.goto('/chat')
    await toChat(page)
    const card = page.locator(`.row[data-id="${task.id}"]`)
    const go = card.getByTestId('task-q-server')
    await expect(go).toHaveText('서버에서 바로 시작', { timeout: 20_000 })
    await expect(card.getByTestId('task-q-cancel')).toHaveText('취소')
    await card.scrollIntoViewIfNeeded()
    await photo(page, testInfo, 'bw-f03-queued-pc')
    await go.click()
    await expect.poll(() => sent.length).toBe(1)
    expect(sent[0]).toEqual(['route', { taskId: task.id, to: 'server' }])
    expect(page.errors).toEqual([])
  })

  test('F-BW-04 설정 「브라우저 작업 위치」: 웹 · 휴대폰에서 「늘 서버」로 — 저장할 곳이 없으면 칸이 잠긴다', async ({ pageAs }, testInfo) => {
    const page = await pageAs('bw-settings', PHONE)
    const pcFirst = {
      person: 'pc', kept: true,
      own: { where: 'local', why: null, device: { id: 'dev-1', name: '테스트 맥' } },
      unattended: { where: 'server', why: 'not-own', device: null },
      devices: [{ id: 'dev-1', name: '테스트 맥', browser: true, pref: 'own', enabled: true }], min: '0.2.6',
    }
    const always = { ...pcFirst, person: 'server', own: { where: 'server', why: 'person', device: null }, unattended: { where: 'server', why: 'person', device: null } }
    const puts = []
    let first = pcFirst
    await page.route(/\/api\/browser\/where$/, (route) => {
      const r = route.request()
      // (kept: the next look sees it, as the server's would)
      if (r.method() === 'PUT') { puts.push(r.postDataJSON()); first = always; return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(always) }) }
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(first) })
    })
    await page.goto('/settings/accounts')
    const box = page.locator('[data-test=browser-local]')
    const sel = box.locator('[data-test=browser-person-pref]')
    await expect(sel).toHaveValue('pc', { timeout: 20_000 })
    await expect(box.locator('[data-test=browser-local-own]')).toContainText('「테스트 맥」의 브라우저에서 해요')
    await sel.selectOption('server')
    await expect.poll(() => puts.length).toBe(1)
    expect(puts[0]).toEqual({ where: 'server' })
    await expect(box.locator('[data-test=browser-local-own]')).toContainText('「브라우저 작업 위치」를 「늘 서버」로 정했어요')
    await expect(sel).toHaveValue('server')
    // (the PCs' own settings stay read-only here)
    await expect(box.locator('select')).toHaveCount(1)
    await box.scrollIntoViewIfNeeded()
    await photo(page, testInfo, 'bw-f04-settings')
    // without its column (sql/076 not run): the field is locked and says why
    first = { ...pcFirst, kept: false }
    await page.reload()
    await expect(sel).toBeDisabled({ timeout: 20_000 })
    await expect(box.locator('[data-test=browser-person]')).toContainText('이 설정을 저장할 곳이 아직 없어요')
    expect(page.errors).toEqual([])
  })

  test('F-BW-05 서버 브라우저를 고른 작업의 카드는 「서버 브라우저」', async ({ pageAs, db }) => {
    const page = await pageAs('bw-card-server', PHONE)
    const th = await db.clearMain(page.user.id)
    const [, asked, person, plain] = await db.addMessages(th, [
      { role: 'user', kind: 'text', content: { text: '서버에서 가상 상점 열어 줘' } },
      { role: 'agent', kind: 'task', content: { title: '서버에서 열기', goal: 'g1', steps, state: 'running', shot, where: { kind: 'server', why: 'asked' } } },
      { role: 'agent', kind: 'task', content: { title: '기본값 서버', goal: 'g2', steps, state: 'running', shot, where: { kind: 'server', why: 'person' } } },
      { role: 'agent', kind: 'task', content: { title: 'PC 없음', goal: 'g3', steps, state: 'running', shot, where: { kind: 'server', why: 'no-desktop' } } },
    ])
    await page.goto('/chat')
    await toChat(page)
    await expect(page.locator(`.row[data-id="${asked.id}"]`).getByTestId('task-where')).toHaveText('서버 브라우저', { timeout: 20_000 })
    await expect(page.locator(`.row[data-id="${person.id}"]`).getByTestId('task-where')).toHaveText('서버 브라우저')
    await expect(page.locator(`.row[data-id="${plain.id}"]`).getByTestId('task-where')).toHaveCount(0)
    await expect(page.locator(`.row[data-id="${asked.id}"]`).getByTestId('task-nodraw-move')).toHaveCount(0)
    expect(page.errors).toEqual([])
  })
})
