// AI 가 방금 받은 ZIP 을 드라이브에 올리는 브라우저 작업 — 실제 Lite 채팅에서 (변경 openspec/changes/browser-downloaded-file-followup, 스펙 browser-handoff).
// 2026-12-15 녹화: 「AI가 아까 다운로드받아 놓은 Windows용 Claude Code ZIP을 구글 드라이브에 올리라고 했는데 반대로 드라이브에 이미 있는 파일을
// 고르라고 합니다. 정정해도 같은 목록이 나옵니다.」
//   F-BDF-01 PC 1280(밝은): 채팅에 강의자료 여섯 개 → 「…ZIP을 받아서 구글 드라이브 교육 자료 폴더에 올려 줘」 → 에이전트가 ZIP 을 받고(이번 실행의
//            산출물, 아직 파일 카드 없음) 브라우저 작업을 맡김 → 작업 카드의 파일 고르기에 「ClaudeCode-Windows.zip · 이번 작업」이 맨 위, 강의자료와
//            함께 여섯 개 → 강의자료 하나를 눌러 둔 채 채팅으로 「강의자료 말고 방금 받은 윈도우용 ZIP을 올려 줘」 → 카드가 새 질문으로 바뀌고(받은 지시에
//            그 말, 고른 것 풀림, ZIP 맨 위) → ZIP 을 골라 확인 → 대역 드라이브에 그 ZIP 이 올라감(바이트 같음), 작업 끝남, 에이전트 답
//   F-BDF-02 휴대폰 390(밤): 같은 흐름 — 카드가 옆으로 넘치지 않고, 정정 뒤 새 카드 · 올라간 뒤 답
// 자기 스택과 대역(모델 · 판정 · deepagents · 드라이브)은 lib/zipFollowupWorld.js — 브라우저 작업은 그 BFF 의 진짜 Chromium 이 한다.
// 사진: openspec/specs/browser-handoff/e2e/results/bdf*.png
//   cd e2e && ~/.claude/tools/lite/reclock.sh run bdff -- npx playwright test --project=feature tests/feature/browser-downloaded-file-followup.spec.js --workers=1
import { test, expect } from '@playwright/test'
import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import { REPO } from '../../lib/localStack.js'
import { startWorld, seen, ZIP, DOCS, ASK, FIX, TITLE } from '../../lib/zipFollowupWorld.js'

test.use({ channel: 'chromium', trace: 'off', video: 'off' })
test.describe.configure({ mode: 'serial' })
const SHOTS = path.join(REPO, 'openspec/specs/browser-handoff/e2e/results')
const [API_FROM, WEB_FROM, FAKE_FROM] = (process.env.RT_BDF_PORTS || '9361,5761,9366').split(',').map(Number)
const DESK = { viewport: { width: 1280, height: 860 }, locale: 'ko-KR' }
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'ko-KR' }
let W, PDF

test.beforeAll(async ({ browser }) => {
  test.setTimeout(240_000)
  fs.mkdirSync(SHOTS, { recursive: true })
  const pg = await browser.newPage()
  PDF = async () => null
  const pages = {}
  for (const name of DOCS.filter((d) => d.endsWith('.pdf'))) {
    await pg.setContent(`<!doctype html><meta charset="utf-8"><body style="font-family:'Apple SD Gothic Neo';padding:60px"><h1>${name.replace('.pdf', '')}</h1><p>가나정밀 신입 교육 (시험용으로 지어낸 자료)</p></body>`)
    pages[name] = await pg.pdf({ format: 'A4' })
  }
  await pg.close()
  W = await startWorld({ tenant: 'browser-downloaded-file-followup', apiFrom: API_FROM, webFrom: WEB_FROM, fakeFrom: FAKE_FROM })
  PDF = (name) => pages[name]
})
test.afterAll(async () => {
  if (W) {
    fs.writeFileSync(path.join('/tmp', 'bdf-bff.log'), W.S.logs.join(''))
    await W.stop()
  }
})

async function pageAs(browser, opts, theme = 'light') {
  const ctx = await browser.newContext({ ...opts, baseURL: W.S.web })
  await ctx.addInitScript(([s, t]) => { if (window.top !== window) return; localStorage.setItem('pgpt-pro-session', s); localStorage.setItem('pgpt-pro-theme', t); localStorage.setItem('pgl-install', JSON.stringify({ never: true })) }, [JSON.stringify(W.P.session), theme])
  const p = await ctx.newPage()
  p.errors = []
  p.on('pageerror', (e) => p.errors.push(String(e?.message || e)))
  return p
}
async function shot(p, name) {
  await p.waitForTimeout(500)
  await p.screenshot({ path: path.join(SHOTS, `${name}.png`) })
}
const box = (p) => p.locator('[data-test="chat-composer"] textarea').last()
const taskRow = async () => (await W.S.q(`select id, content from pro_messages where thread_id=$1 and kind='task' order by created_at desc limit 1`, [W.thread.id]))[0]
const choices = async () => W.S.q(`select id, content from pro_messages where thread_id=$1 and kind='choice' order by created_at`, [W.thread.id])
const noOverflow = (p) => p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)

async function flow(p, tag) {
  const uploadsBefore = seen.uploads.length
  await W.S.q('delete from pro_messages where thread_id=$1', [W.thread.id])
  await W.S.q('update pro_threads set conversation_id=null, status=null where id=$1', [W.thread.id])
  await W.seedDocs(PDF)
  await p.goto('/chat')
  await expect(box(p)).toBeVisible({ timeout: 30000 })
  // (a phone opens on 홈: the 채팅 tab)
  if ((p.viewportSize()?.width || 1280) < 600) await p.getByRole('navigation').getByRole('button', { name: '채팅' }).click()
  await expect(p.locator('.row').filter({ hasText: 'Day 3 강의자료.pptx' }).first()).toBeVisible({ timeout: 20000 })
  await box(p).fill(ASK)
  await box(p).press('Enter')
  // the task card asks which file goes up: this turn's ZIP first, with the lecture files
  const card = p.locator('.row.k-task').last()
  const opt = card.getByTestId('task-option')
  await expect(opt.first()).toBeVisible({ timeout: 90000 })
  await expect(opt).toHaveCount(6)
  await expect(opt.first()).toContainText(ZIP)
  await expect(opt.first()).toContainText('이번 작업')
  await expect(card.getByTestId('task-choose')).toBeDisabled()
  await card.scrollIntoViewIfNeeded()
  await shot(p, `bdf${tag}-1-zip-offered`)
  const first = (await choices()).at(-1)
  expect(first.content.files).toBe(true)
  expect(first.content.options[0]).toContain(ZIP)
  expect(JSON.stringify(first.content)).not.toContain('/workspace/')
  // a lecture file pressed for now, then the request corrected in the chat
  await opt.nth(1).click()
  await expect(card.getByTestId('task-choose')).toBeEnabled()
  await shot(p, `bdf${tag}-2-doc-pressed`)
  await box(p).fill(FIX)
  await box(p).press('Enter')
  await expect.poll(async () => (await choices()).length, { timeout: 30000 }).toBeGreaterThan(1)
  const [old, next] = (await choices()).slice(-2)
  expect(old.id).toBe(first.id)
  expect(old.content.state).not.toBe('pending')
  expect(next.content.state).toBe('pending')
  expect(next.content.question).toContain(FIX)
  await expect(card.getByTestId('task-heard')).toContainText(FIX, { timeout: 20000 })
  await expect(card.getByTestId('task-ask')).toHaveAttribute('data-card', next.id, { timeout: 20000 })
  await expect(opt.first()).toContainText(ZIP)
  await expect(card.getByTestId('task-choose')).toBeDisabled()
  await card.scrollIntoViewIfNeeded()
  await shot(p, `bdf${tag}-3-corrected`)
  await opt.first().click()
  await shot(p, `bdf${tag}-4-zip-picked`)
  await card.getByTestId('task-choose').click()
  // it goes up to the stand-in Drive — those bytes — and the task and the agent's turn end
  await expect.poll(() => seen.uploads.length, { timeout: 60000 }).toBe(uploadsBefore + 1)
  const up = seen.uploads.at(-1)
  expect(up.name).toBe(ZIP)
  expect(up.sha).toBe(crypto.createHash('sha256').update(W.zipBytes).digest('hex'))
  await expect.poll(async () => (await taskRow())?.content?.state, { timeout: 60000 }).toBe('done')
  const t = (await taskRow()).content
  expect(t.title).toBe(TITLE)
  expect((t.files || []).map((f) => f.name)).toEqual([ZIP])
  await expect(p.locator('.row.r-agent.k-text').filter({ hasText: `${ZIP}을(를) 올렸어요` }).last()).toBeVisible({ timeout: 60000 })
  expect(await noOverflow(p)).toBe(true)
  await shot(p, `bdf${tag}-5-uploaded`)
  expect(p.errors).toEqual([])
}

test('F-BDF-01 PC: 이번 실행이 받은 ZIP 이 파일 고르기 맨 위에 오고, 정정하면 새 카드로 다시 묻고, 고른 ZIP 이 드라이브(대역)로 올라간다', async ({ browser }) => {
  const p = await pageAs(browser, DESK)
  await flow(p, '01')
  await p.context().close()
})

test('F-BDF-02 휴대폰 390 밤: 같은 흐름이 휴대폰 폭에서 넘치지 않는다', async ({ browser }) => {
  const p = await pageAs(browser, PHONE, 'dark')
  await flow(p, '02')
  await p.context().close()
})
