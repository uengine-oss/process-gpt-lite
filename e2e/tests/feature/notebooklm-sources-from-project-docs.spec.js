// 링크를 모아 둔 문서로 NotebookLM 노트북 — 계획이 맡은 스킬을 읽어 「목록 만들기 → 알리기 → 하나씩 넣기」 단계를 넣는다. 실제 Lite 채팅에서
// (변경 openspec/changes/notebooklm-sources-from-project-docs, 스펙 browser-handoff 「브라우저 작업의 계획은 맡은 스킬을 읽고 세운다」 ·
// 「문서에 적힌 웹 주소를 서버에서 읽는다」 · 「NotebookLM 스킬은 링크를 모아 둔 문서를 목록으로 만들어 하나씩 넣게 한다」).
// 2026-12-20 PO 피드백: 「노트북엘엠에 소스로 넣을때부터 본뮨 내용의 링크를 쪼개어 하나씩 넣을 목록화를 그 사이에 한번 해줬어야하는 단계로
// 인식했느냐」 — 사람은 「하나씩」도 「링크」도 말하지 않는다. 그 단계는 NotebookLM 스킬(왜 · 어떻게)에서 계획으로 온다.
//   F-NLS-01 PC 1280(밝은): 채팅에 AI 가 만든 조사 보고서(03_표준비교_조사보고서.md) → 「앞서 조사한 보고서의 교재들로 NotebookLM 학습 노트북 만들어
//            줘」 → 에이전트(대역)가 NotebookLM 스킬로 브라우저 작업을 맡김(보고서는 목표에, 파일로 넘기지 않음) → 계획 모델이 받은 것에 스킬의
//            「링크를 모아 둔 문서로 노트북을 만들 때」 절이 있고, 작업 카드의 단계가 「목록 만들기 → 알리기 → 하나씩 넣기」 → 작업은 스킬을 읽고
//            read_links 로 보고서의 주소를 서버에서 읽어 목록을 채팅에 알림(교재 6개 · 뺀 주소 3개) → 대역 NotebookLM 에 웹사이트로 하나씩
//            → 로그인이 필요한 사내 강의 노트는 건너뜀 → 5개 들어감 → 끝 보고와 「한 일」에 뺀 주소 · 건너뛴 주소. 사람에게 묻는 카드 0
//   F-NLS-02 휴대폰 390(밤): 같은 흐름 — 넘치지 않는다
// 자기 스택과 대역(모델 · 판정 · deepagents · NotebookLM)은 lib/notebookSourcesWorld.js — 브라우저 작업은 그 BFF 의 진짜 Chromium 이 한다.
// 사진: openspec/specs/browser-handoff/e2e/results/nls*.png
//   cd e2e && ~/.claude/tools/lite/reclock.sh run nls -- npx playwright test --project=feature tests/feature/notebooklm-sources-from-project-docs.spec.js --workers=1
import { test, expect } from '@playwright/test'
import fs from 'node:fs'
import path from 'node:path'
import { REPO } from '../../lib/localStack.js'
import { startWorld, seen, DOC, ASK, GOAL, TITLE, MATERIALS, ADDED, BLOCKED, LIST_STEPS, SKILL_SECTION } from '../../lib/notebookSourcesWorld.js'

test.use({ channel: 'chromium', trace: 'off', video: 'off' })
test.describe.configure({ mode: 'serial' })
const SHOTS = path.join(REPO, 'openspec/specs/browser-handoff/e2e/results')
const [API_FROM, WEB_FROM, FAKE_FROM] = (process.env.RT_NLS_PORTS || '9381,5781,9386').split(',').map(Number)
const DESK = { viewport: { width: 1280, height: 860 }, locale: 'ko-KR' }
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'ko-KR' }
let W

test.beforeAll(async () => {
  test.setTimeout(240_000)
  fs.mkdirSync(SHOTS, { recursive: true })
  W = await startWorld({ tenant: 'notebooklm-sources-from-project-docs', apiFrom: API_FROM, webFrom: WEB_FROM, fakeFrom: FAKE_FROM })
})
test.afterAll(async () => {
  if (W) {
    fs.writeFileSync(path.join('/tmp', 'nls-bff.log'), W.S.logs.join(''))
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
const rows = async () => W.S.q(`select kind, role, content from pro_messages where thread_id=$1 order by created_at`, [W.thread.id])
const noOverflow = (p) => p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)

async function flow(p, tag) {
  const marks = { sources: seen.sources.length, moves: seen.moves.length, judge: seen.judge.length, chooser: seen.chooser.length, agent: seen.agent.length, planner: seen.planner.length }
  await W.seed()
  await p.goto('/chat')
  await expect(box(p)).toBeVisible({ timeout: 30000 })
  // (a phone opens on 홈: the 채팅 tab)
  if ((p.viewportSize()?.width || 1280) < 600) await p.getByRole('navigation').getByRole('button', { name: '채팅' }).click()
  await expect(p.locator('.row').filter({ hasText: DOC }).first()).toBeVisible({ timeout: 20000 })
  await box(p).fill(ASK)
  await box(p).press('Enter')
  // the agent hands the work to the NotebookLM skill, the report in the goal — not uploaded as a file
  const card = p.locator('.row.k-task').last()
  await expect(card).toBeVisible({ timeout: 90000 })
  // the planner got the skill's body — its 「링크를 모아 둔 문서」 section — and the card's steps are the listing ones
  await expect.poll(() => seen.planner.length - marks.planner, { timeout: 60000 }).toBeGreaterThan(0)
  const given = seen.planner.slice(marks.planner).join('\n')
  expect(given).toContain(GOAL)
  expect(given).toContain('The browser skill this task uses — notebooklm (NotebookLM)')
  for (const part of [SKILL_SECTION, '### 왜', '1. **목록 만들기**', '2. **목록 알리기(넣기 전에)**', '3. **하나씩 넣기**']) expect(given).toContain(part)
  await expect.poll(async () => ((await taskRow())?.content?.steps || []).map((x) => x.text), { timeout: 30000 }).toEqual(LIST_STEPS)
  // the task reads the skill, makes the list on the server, tells it in the chat — before any address goes in
  await expect.poll(() => seen.moves.slice(marks.moves).slice(0, 3), { timeout: 60000 }).toEqual(['read_skill', 'read_links', 'tell_user'])
  const told = p.locator('.row.r-agent.k-text').filter({ hasText: `교재 ${MATERIALS.length}개를 찾았어요` }).last()
  await expect(told).toBeVisible({ timeout: 30000 })
  for (const [u] of MATERIALS) await expect(told).toContainText(u)
  await expect(told).toContainText('뺀 주소 3개')
  await card.scrollIntoViewIfNeeded()
  await shot(p, `nls${tag}-1-listed`)
  // the addresses came from the report itself — a table, the running text, a footnote — found by the server and handed to the chooser
  const chose = seen.chooser.slice(marks.chooser).join('\n')
  expect(chose).toContain(`Document: ${DOC}`)
  for (const where of ['in a table cell', 'in the running text', 'in a footnote', 'in a code block', 'in an image link']) expect(chose).toContain(where)
  // one by one into the stand-in NotebookLM as website sources
  await expect.poll(() => seen.sources.length - marks.sources, { timeout: 120000 }).toBeGreaterThanOrEqual(3)
  await card.scrollIntoViewIfNeeded()
  await shot(p, `nls${tag}-2-adding`)
  await expect.poll(async () => (await taskRow())?.content?.state, { timeout: 180000 }).toBe('done')
  const tried = seen.sources.slice(marks.sources)
  expect(tried.map((s) => s.url)).toEqual(MATERIALS.map(([u]) => u))
  expect(tried.filter((s) => s.ok).map((s) => s.url)).toEqual(ADDED)
  expect(tried.find((s) => s.url === BLOCKED).ok).toBe(false)
  const t = (await taskRow()).content
  expect(t.title).toBe(TITLE)
  // (what was left out reaches the person: named in the 「한 일」 line with the reason — they can say 「그것도 넣어」)
  const read = t.did.map((d) => d.text).find((x) => x.startsWith(`「${DOC}」에서 주소 ${MATERIALS.length}개 읽기 · 뺀 주소 3개: `))
  expect(read).toBeTruthy()
  for (const u of ['https://query.example.org/sparql', 'https://images.example.org/cover.png', 'https://creativecommons.org/licenses/by/4.0/']) expect(read).toContain(u)
  expect(read).toContain('교재가 아니라서 뺐어요')
  expect((t.notes || []).some((n) => n.includes('뺀 주소 3개'))).toBe(true)
  expect(t.did.some((d) => d.kind === 'need_user')).toBe(false)
  expect(t.did.some((d) => d.kind === 'attach_file')).toBe(false)
  expect(String(t.summary || t.brief)).toContain(`교재 ${ADDED.length}개를 웹사이트 소스로 넣었어요`)
  // the agent's answer: what went in, and the address skipped
  const answer = p.locator('.row.r-agent.k-text').filter({ hasText: '건너뛴 주소' }).last()
  await expect(answer).toBeVisible({ timeout: 60000 })
  await expect(answer).toContainText(BLOCKED)
  // nobody was asked to paste anything, and no card asked the person
  const all = await rows()
  expect(all.filter((r) => r.kind === 'choice')).toEqual([])
  expect(all.some((r) => JSON.stringify(r.content).includes('붙여넣어 주시면'))).toBe(false)
  expect(seen.agent.slice(marks.agent).find((a) => a.started)).toBeTruthy()
  expect(await noOverflow(p)).toBe(true)
  await answer.scrollIntoViewIfNeeded()
  await shot(p, `nls${tag}-3-done`)
  expect(p.errors).toEqual([])
  // (the goal the agent gave: the report by its name, its addresses as website sources)
  expect(GOAL).toContain(DOC)
}

test('F-NLS-01 PC: 계획이 NotebookLM 스킬을 읽어 「목록 만들기 → 알리기 → 하나씩 넣기」를 넣고, 보고서 속 교재가 하나씩 들어가며 들어가지 않은 주소는 건너뛰어 알린다', async ({ browser }) => {
  test.setTimeout(300_000)
  const p = await pageAs(browser, DESK)
  await flow(p, '01')
  await p.context().close()
})

test('F-NLS-02 휴대폰 390 밤: 같은 흐름이 휴대폰 폭에서 넘치지 않는다', async ({ browser }) => {
  test.setTimeout(300_000)
  const p = await pageAs(browser, PHONE, 'dark')
  await flow(p, '02')
  await p.context().close()
})
