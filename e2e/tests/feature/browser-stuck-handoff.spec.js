// 멈춘 브라우저 작업을 사람에게 넘기고 다시 받기(change browser-stuck-handoff — 2026-12-14 녹화: 「이 PC에서 보기」로 사람이 해 준 뒤 돌려줄 길이
// 없음 · 로그인 화면에서 볼트가 열리지 않음). 모델 · 데스크톱 없이 고정 카드로: 단추가 무엇을 보내는지는 page.route 로 받아 본다.
//   F-BSH-01 휴대폰(390): PC 에서 「같은 화면에서 멈춤」으로 기다리는 카드 — 이유는 「이 PC에서 보기」 → 「계속하기」를 말하고 단추는 「직접 확인 ·
//            이 PC에서 보기 · 멈추기」, 그 PC 에 창을 보인 뒤(pcShown)는 「계속하기」가 첫 단추 → /api/browser/resume 으로 그 작업에 「계속하기」
//   F-BSH-02 휴대폰(390): PC 의 로그인 화면에서 저장된 로그인이 없을 때 — 「직접 로그인 · 로그인 정보 저장 · 이 PC에서 보기 · 멈추기」(네 단추가
//            가로로 넘치지 않음), 「로그인 정보 저장」은 보관함 카드로
//   cd e2e && PGPT_URL=http://127.0.0.1:5273 API_URL=http://127.0.0.1:8873 npx playwright test --project=feature tests/feature/browser-stuck-handoff.spec.js
import fs from 'node:fs'
import path from 'node:path'
import { test, expect } from '../../lib/fixtures.js'
import { PNG } from '../../lib/seed.js'

const PHONE = { viewport: { width: 390, height: 844 } }
const shot = PNG(640, 400, [40, 120, 200]).toString('base64')
const steps = [{ text: '가나정밀 열기', done: true }, { text: '상품 찾기', done: false }, { text: '바로 구매', done: false }]
const onPc = { kind: 'local', device: '윤가람-노트북', deviceId: 'dev-1' }
async function photo(page, testInfo, name) {
  const dir = process.env.BSH_SHOTS || testInfo.outputDir
  fs.mkdirSync(dir, { recursive: true })
  const file = path.join(dir, `${name}.png`)
  await page.screenshot({ path: file })
  await testInfo.attach(name, { path: file, contentType: 'image/png' })
}
const toChat = (page) => page.locator('button, a').filter({ hasText: /^채팅$/ }).first().click()
function listen(page) {
  const sent = []
  page.route(/\/api\/browser\/(show|route|resume|cancel)$/, (route) => {
    const r = route.request()
    sent.push([r.url().split('/').pop(), r.postDataJSON()])
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true }) })
  })
  return sent
}
const STUCK = 'www.gana.example의 같은 화면에서 5번 해 봤지만 화면이 바뀌지 않아 멈췄어요(마지막: 화면 내리기). 카드의 「이 PC에서 보기」로 그 PC 창에서 다음 화면까지 넘긴 뒤 「계속하기」를 누르면 그 화면에서 이어서 해요. 필요 없으면 「멈추기」를 눌러 주세요.'

test.describe('멈춘 브라우저 작업 · 사람에게 넘기고 다시 받기', () => {
  test('F-BSH-01 휴대폰: PC 의 「같은 화면에서 멈춤」 — 「이 PC에서 보기」로 창을 보인 뒤에는 「계속하기」가 첫 단추, 누르면 그 작업으로', async ({ pageAs, db }, testInfo) => {
    const page = await pageAs('bsh-stuck', PHONE)
    const th = await db.clearMain(page.user.id)
    const base = { title: '가나정밀에서 물 한 박스 바로 구매', goal: '가나정밀에서 1.5L 12개 박스 바로 구매까지 진행', steps, state: 'needs_input', need: 'stuck', reason: STUCK, site: 'www.gana.example', siteName: '가나정밀', shot, where: onPc }
    const [, before, after] = await db.addMessages(th, [
      { role: 'user', kind: 'text', content: { text: '가나정밀에서 1.5L 12개 박스 바로 구매까지 진행할게요' } },
      { role: 'agent', kind: 'task', content: base },
      { role: 'agent', kind: 'task', content: { ...base, title: '가나정밀에서 물 한 박스 · 창을 보인 뒤', pcShown: true } },
    ])
    const sent = listen(page)
    await page.goto('/chat')
    await toChat(page)
    // before the window is shown on the PC: 「직접 확인 · 이 PC에서 보기 · 멈추기」, and the reason says the way
    const c1 = page.locator(`.row[data-id="${before.id}"]`)
    await expect(c1.getByTestId('task-reason')).toHaveText(STUCK, { timeout: 20_000 })
    await expect(c1.locator('.acts button')).toHaveText(['직접 확인', '이 PC에서 보기', '멈추기'])
    await expect(c1.getByTestId('task-continue')).toHaveCount(0)
    await c1.scrollIntoViewIfNeeded()
    await photo(page, testInfo, 'bsh-f01-stuck-before-show')
    await c1.getByTestId('task-pc').click()
    await expect.poll(() => sent.length).toBe(1)
    expect(sent[0]).toEqual(['show', { taskId: before.id }])
    // shown there (content.pcShown): 「계속하기」 first
    const c2 = page.locator(`.row[data-id="${after.id}"]`)
    await expect(c2.locator('.acts button')).toHaveText(['계속하기', '이 PC에서 보기', '멈추기'])
    await expect(c2.getByTestId('task-continue')).toHaveClass(/go/)
    await c2.scrollIntoViewIfNeeded()
    await photo(page, testInfo, 'bsh-f01-stuck-continue')
    await c2.getByTestId('task-continue').click()
    await expect.poll(() => sent.length).toBe(2)
    expect(sent[1][0]).toBe('resume')
    expect(sent[1][1].taskId).toBe(after.id)
    expect(sent[1][1].text).toMatch(/pressed Continue/)
    // no 「…에서 이어서 하는 중」 above the composer for a task that waits (the server does not say it — this card's page shows none)
    await expect(page.getByText(/에서 이어서 하는 중/)).toHaveCount(0)
    expect(page.errors).toEqual([])
  })

  test('F-BSH-02 휴대폰: PC 의 로그인 화면 · 저장된 로그인 없음 — 「직접 로그인 · 로그인 정보 저장 · 이 PC에서 보기 · 멈추기」, 넘치지 않음', async ({ pageAs, db }, testInfo) => {
    const page = await pageAs('bsh-login', PHONE)
    await page.addInitScript(() => localStorage.setItem('pgpt-pro-theme', 'dark'))
    const th = await db.clearMain(page.user.id)
    const reason = '이 브라우저에서 가나정밀에 한 번 로그인해야 이어서 진행할 수 있어요. 카드에 로그인 정보를 저장하면 제가 입력해 로그인해요. 「직접 로그인」을 눌러 직접 해도 돼요. 직접 입력한 로그인 정보도 보관함에 저장할 수 있어요. 다음부터는 제가 입력해요.'
    const [, task] = await db.addMessages(th, [
      { role: 'user', kind: 'text', content: { text: '가나정밀에서 1.5L 12개 박스 바로 구매까지 진행할게요' } },
      { role: 'agent', kind: 'task', content: { title: '가나정밀에서 물 한 박스 바로 구매', goal: 'g', steps, state: 'needs_input', need: 'login', reason, site: 'login.gana.example', siteName: '가나정밀', shot, where: onPc } },
    ])
    await db.addMessages(th, [{ role: 'agent', kind: 'vault', content: { kind: 'login', site: 'login.gana.example', mode: 'request', state: 'pending', taskId: task.id } }])
    listen(page)
    await page.goto('/chat')
    await toChat(page)
    const card = page.locator(`.row[data-id="${task.id}"]`)
    await expect(card.getByTestId('task-reason')).toHaveText(reason, { timeout: 20_000 })
    await expect(card.locator('.acts button')).toHaveText(['직접 로그인', '로그인 정보 저장', '이 PC에서 보기', '멈추기'])
    // four buttons wrap inside the card on a phone
    const box = await card.locator('.acts').boundingBox()
    expect(box.x + box.width).toBeLessThanOrEqual(390)
    const overflow = await card.locator('.acts').evaluate((el) => el.scrollWidth > el.clientWidth + 1)
    expect(overflow).toBe(false)
    await card.scrollIntoViewIfNeeded()
    await photo(page, testInfo, 'bsh-f02-login-vault')
    expect(page.errors).toEqual([])
  })
})
