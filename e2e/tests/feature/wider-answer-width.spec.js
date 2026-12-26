// 답변 폭 = 입력창 폭 (change openspec/changes/wider-answer-width). 2026-12-26 PO 녹화: 「폭이 너무 좁은거 아닌가요? … 여기까지는 나와주는게
// 좋을 것 같은데」 — 답변 말풍선이 424px 에서 멈춰 대화 칸(512px)의 83%만 썼다.
//   F-WAW-01 PC 1512 프로젝트 방(왼쪽 목록 · 오른쪽 칸 열림, 낮 · 밤) · 채팅: 긴 글 · 표 · 코드 답의 양 끝이 입력창과 맞음, 짧은 답은 내용만큼,
//            문서 답 카드(「# 제목」 · 긴 목록)도 맞고 내 글 · 고르기 카드는 그대로, 「⋯」는 말풍선 밖 · 오른쪽 칸과 겹치지 않고 마우스를 옮겨 눌러 메뉴가 열림
//   F-WAW-02 창 800 · 1024 · 1280 · 1920, 오른쪽 칸 접음: 어느 폭에서도 맞고 넘치지 않음. 옆 자리가 없으면 「⋯」는 모서리에서 글을 가리지 않음
//   F-WAW-03 만드는 중인 답의 폭 = 끝난 답의 폭(줄이 다시 꺾이지 않음)
//   F-WAW-05 문서 답 카드가 되는 두 답(「# 제목」 · 600자 넘는 목록)이 끝나는 순간에도 폭이 그대로 — PC 1512 · 800 · 휴대폰 390
//   F-WAW-04 휴대폰 390(낮 · 밤): 답의 최대 폭은 대화 칸 그대로(358px), 옆으로 넘치지 않고 「⋯」는 보이지 않음
// 자기 스택(lib/localStack.js)을 빈 포트에 띄우고 지운다. 모델 · 에이전트 없음. 사람 · 회사는 지어낸 것(윤가람, 가나정밀).
//   cd e2e && RT_WORKERS=1 npx playwright test --project=feature tests/feature/wider-answer-width.spec.js
import { test, expect as baseExpect } from '@playwright/test'
import fs from 'node:fs'
import path from 'node:path'
import { startStack, REPO } from '../../lib/localStack.js'

test.describe.configure({ timeout: 600_000 })
const expect = baseExpect.configure({ timeout: 30_000 })
test.use({ actionTimeout: 60_000, navigationTimeout: 120_000 })
// (WAW_SHOTS: another folder for the pictures — the ones taken before the change)
const SHOTS = path.resolve(process.env.WAW_SHOTS || path.join(REPO, 'openspec/changes/wider-answer-width/e2e/results'))
const TENANT = 'wider-answer-width'
const STAMP = Date.now().toString(36)
const NOWHERE = 'http://127.0.0.1:9'
const desk = (width, height = 860) => ({ viewport: { width, height }, locale: 'ko-KR' })
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'ko-KR' }
const LONG = '가나정밀 시제품 일정을 다시 맞춰 봤어요. 금형 수정은 이번 주 목요일에 끝나고, 시험 성적서는 외부 기관에서 사흘 걸려요. 그래서 시제품을 보여 드리는 날은 12월 셋째 주 화요일이 가장 안전해요. 포장 사양은 아직 정하지 않았으니 이번 주 안에 두 가지 안을 비교해 드릴게요.'
const WORDS = {
  q1: '시제품 일정 정리해 줘',
  long: LONG,
  table: '단계마다 맡은 곳과 끝나는 날이에요.\n\n| 단계 | 맡은 곳 | 시작 | 끝 | 남은 일 |\n|---|---|---|---|---|\n| 금형 수정 | 가공팀 | 12월 7일 | 12월 10일 | 치수 다시 재기 |\n| 시험 성적서 | 외부 시험 기관 | 12월 10일 | 12월 13일 | 시편 세 개를 보내고 결과 받기 |\n| 시제품 공개 | 영업팀 | 12월 15일 | 12월 15일 | 회의실 잡기 |',
  code: '일정 파일을 이렇게 읽으면 돼요.\n\n```js\nconst rows = await readSchedule("prototype-schedule.csv", { from: "2026-12-07", to: "2026-12-15", team: "all" })\nconsole.log(rows.length)\n```',
  short: '네, 그렇게 할게요.',
}
// the two answers that end as the document card (server lib/agent.js): one with a title, one long with a list of short lines (the server
// puts a title over it when it is done)
const TITLED = `# 시제품 일정의 위험\n- 금형 수정이 한 번 더 나오면 1주 밀려요\n- 시험 성적서는 사흘 걸려요`
const LISTED = `시제품 공개까지 할 일이에요.\n\n${Array.from({ length: 34 }, (_, i) => `- ${i + 1}번째 일: 담당과 날짜 확인하기`).join('\n')}`
const ids = {}
let S, GARAM, ROOM, CHAT

const store = (p, fn, arg) => p.evaluate(([f, a]) => {
  const app = document.querySelector('#app').__vue_app__.config.globalProperties.$pinia._s.get('app')
  // eslint-disable-next-line no-new-func
  return new Function('app', 'a', `return (${f})(app, a)`)(app, a)
}, [String(fn), arg])
const calm = (p) => p.evaluate(() => Promise.race([Promise.all(document.getAnimations().filter((a) => a.effect?.getComputedTiming?.().iterations !== Infinity).map((a) => a.finished.catch(() => {}))), new Promise((ok) => setTimeout(ok, 3000))]))
const shot = async (p, name) => { await calm(p); await p.screenshot({ path: path.join(SHOTS, `${name}.png`) }) }
const row = (p, k) => p.locator(`.row[data-id="${ids[k]}"]`)
const bubble = (p, k) => row(p, k).locator('.bubble, .doc').first()
const more = (p, k) => row(p, k).locator('[data-test="msg-more"]')
const foot = (p) => p.locator('.col > .foot')
const right = (b) => b.x + b.width
const overlap = (a, b) => a.x < right(b) - 0.5 && b.x < right(a) - 0.5 && a.y < b.y + b.height - 0.5 && b.y < a.y + a.height - 0.5
const bring = (p, k) => row(p, k).evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' }))

async function open(browser, opts, where, theme = 'light') {
  const ctx = await browser.newContext({ ...opts, baseURL: S.web })
  await ctx.addInitScript(([s, th]) => {
    if (window.top !== window) return
    localStorage.setItem('pgpt-pro-session', s); localStorage.setItem('pgpt-pro-theme', th)
  }, [JSON.stringify(GARAM.session), theme])
  const p = await ctx.newPage()
  p.errors = []
  p.on('pageerror', (e) => p.errors.push(String(e?.message || e)))
  await p.goto(`${where}?hour=${theme === 'dark' ? 22 : 13}`)
  await expect(p.locator('.row.r-agent').last()).toBeVisible({ timeout: 60_000 })
  await calm(p)
  return p
}
// an answer that fills its lines ends where the composer ends, both sides, and nothing in it reaches past it
async function fills(p, k) {
  const [b, f] = [await bubble(p, k).boundingBox(), await foot(p).boundingBox()]
  expect(Math.abs(b.x - f.x), `${k}: 왼쪽 끝 ${b.x} · 입력창 ${f.x}`).toBeLessThanOrEqual(1)
  expect(Math.abs(right(b) - right(f)), `${k}: 오른쪽 끝 ${right(b)} · 입력창 ${right(f)}`).toBeLessThanOrEqual(1)
  const inside = await bubble(p, k).evaluate((el) => [...el.children].every((c) => c.getBoundingClientRect().right <= el.getBoundingClientRect().right + 0.5))
  expect(inside, `${k}: 안의 표 · 코드가 말풍선 안`).toBe(true)
}
const noOverflow = async (p) => {
  expect(await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true)
  expect(await p.locator('.col .msgs').evaluate((el) => el.scrollWidth <= el.clientWidth + 1), '대화 칸이 옆으로 밀리지 않음').toBe(true)
}
// the ⋯ of an answer: in the window, over no word of it, over no right column; reached by moving the pointer there from the words, and it opens the menu
async function moreWorks(p, k) {
  await bring(p, k)
  // (the list still following its bottom, a card filling in: measured once it stands still)
  let was = ''
  await expect.poll(async () => { const now = JSON.stringify(await bubble(p, k).boundingBox()); const same = now === was; was = now; return same }, { intervals: [250] }).toBe(true)
  const b = await bubble(p, k).boundingBox()
  await p.mouse.move(b.x + b.width / 2, b.y + b.height / 2)
  await expect.poll(() => more(p, k).evaluate((el) => getComputedStyle(el).opacity)).toBe('1')
  const m = await more(p, k).boundingBox()
  expect(right(m)).toBeLessThanOrEqual(p.viewportSize().width - 2)
  const words = await bubble(p, k).evaluate((el) => {
    const r = document.createRange(); r.selectNodeContents(el)
    return [...r.getClientRects()].map((x) => ({ x: x.x, y: x.y, width: x.width, height: x.height }))
  })
  expect(words.some((w) => overlap(m, w)), `${k}: 「⋯」가 글을 가림`).toBe(false)
  const side = p.locator('[data-testid="artifact-list"]')
  if (await side.count()) expect(overlap(m, await side.first().boundingBox()), `${k}: 「⋯」가 오른쪽 칸과 겹침`).toBe(false)
  await p.mouse.move(m.x + m.width / 2, m.y + m.height / 2, { steps: 12 })
  expect(await more(p, k).boundingBox(), `${k}: 가는 동안 「⋯」가 움직이지 않음`).toEqual(m)
  await expect.poll(() => more(p, k).evaluate((el) => getComputedStyle(el).opacity)).toBe('1')
  // (what is under the pointer there is the button itself)
  expect(await p.evaluate(([x, y]) => !!document.elementFromPoint(x, y)?.closest('[data-test="msg-more"]'), [m.x + m.width / 2, m.y + m.height / 2])).toBe(true)
  await p.mouse.click(m.x + m.width / 2, m.y + m.height / 2)
  await expect(p.locator('[data-test="answer-share"]')).toHaveAttribute('data-step', 'menu')
  await p.keyboard.press('Escape')
  await expect(p.locator('[data-test="answer-share"]')).toHaveCount(0)
  return { b, m }
}

test.beforeAll(async ({ browser }) => {
  fs.mkdirSync(SHOTS, { recursive: true })
  S = await startStack({ tenant: TENANT, apiFrom: 9240, webFrom: 5640, env: { PRO_DEEPAGENTS_URL: NOWHERE, PRO_CONTEXT_ROUTER_URL: '', PRO_COMPLETION_URL: NOWHERE, PRO_JUDGE_URL: NOWHERE, PRO_JUDGE_LLM: '0', PRO_EMBED_URL: '' } })
  const again = async (fn) => { for (let i = 0; ; i++) { try { return await fn() } catch (e) { if (i >= 8 || (e.status && e.status < 500)) throw e; await new Promise((r) => setTimeout(r, 5000)) } } }
  GARAM = await again(() => S.person(`pro-rt-waw-${STAMP}@uengine.org`, '윤가람'))
  await again(() => S.join(GARAM))
  const thread = async (kind, title) => (await S.q('insert into pro_threads(user_id,kind,title) values ($1,$2,$3) returning id', [GARAM.id, kind, title]))[0].id
  ROOM = await thread('project', '가나정밀 시제품 공개')
  await thread('project', '강의 기획')
  CHAT = await thread('chat', '채팅')
  let tick = 0
  const msg = async (t, role, kind, content) => (await S.q("insert into pro_messages (thread_id, role, kind, content, created_at) values ($1,$2,$3,$4, now() - make_interval(secs => $5)) returning id", [t, role, kind, content, 3600 - (tick++) * 2]))[0].id
  const plan = { understood: '시제품 일정을 정리해 달라는 요청으로 이해했어요.', steps: [{ id: 's1', text: '일정 파일 읽기', state: 'done' }, { id: 's2', text: '날짜 맞추기', state: 'done' }], ms: 41000, state: 'done', source: 'front' }
  ids.q1 = await msg(ROOM, 'user', 'text', { text: WORDS.q1 })
  ids.long = await msg(ROOM, 'agent', 'text', { text: WORDS.long, plan })
  ids.table = await msg(ROOM, 'agent', 'text', { text: WORDS.table })
  ids.code = await msg(ROOM, 'agent', 'text', { text: WORDS.code })
  ids.doc = await msg(ROOM, 'agent', 'doc', { text: TITLED })
  ids.listed = await msg(ROOM, 'agent', 'doc', { text: `# 시제품 공개 할 일\n${LISTED}` })
  ids.choice = await msg(ROOM, 'agent', 'choice', { title: '포장 사양을 골라 주세요', options: ['종이 상자', '완충 봉투'] })
  ids.mine = await msg(ROOM, 'user', 'text', { text: '좋아요. 포장 사양 두 가지 안은 내일 오전까지 비교표로 만들어 주고, 회의실도 함께 잡아 주세요.' })
  ids.short = await msg(ROOM, 'agent', 'text', { text: WORDS.short })
  ids.chatq = await msg(CHAT, 'user', 'text', { text: WORDS.q1 })
  ids.chatlong = await msg(CHAT, 'agent', 'text', { text: WORDS.long })
  // (Vite's first page compiles for long on a busy machine)
  const w = await open(browser, desk(1280), `/projects/${ROOM}`)
  await w.context().close()
})
test.afterAll(async () => {
  if (!S) return
  if (GARAM) {
    await S.q('delete from pro_threads where user_id=$1', [GARAM.id]).catch(() => {})
    await S.q('delete from users where id=$1', [GARAM.id]).catch(() => {})
    await S.q('delete from auth.users where id=$1', [GARAM.id]).catch(() => {})
  }
  await S.stop()
})

for (const theme of ['light', 'dark']) {
  test(`F-WAW-01 PC 1512 ${theme === 'dark' ? '밤' : '낮'}: 답의 양 끝이 입력창과 맞고, 짧은 답은 내용만큼, 「⋯」는 밖에서 눌림`, async ({ browser }) => {
    const p = await open(browser, desk(1512), `/projects/${ROOM}`, theme)
    await expect(p.locator('.plist')).toBeVisible()
    await bring(p, 'long')
    await shot(p, `f-waw-01-project-1512-${theme}`)
    await bring(p, 'code')
    await shot(p, `f-waw-01-code-1512-${theme}`)
    await bring(p, 'doc')
    await bubble(p, 'doc').hover()
    await shot(p, `f-waw-01-doc-1512-${theme}`)
    for (const k of ['long', 'table', 'code', 'doc', 'listed']) await fills(p, k)
    const f = await foot(p).boundingBox()
    // what stays as it was: a short answer takes its words, a card to answer and my own words keep their widths
    expect((await bubble(p, 'short').boundingBox()).width).toBeLessThan(200)
    expect((await row(p, 'choice').locator('.choice').boundingBox()).width).toBe(424)
    expect(right(await bubble(p, 'mine').boundingBox())).toBeCloseTo(right(f), 0)
    for (const k of ['long', 'table', 'doc', 'short']) {
      const { b, m } = await moreWorks(p, k)
      expect(m.x, `${k}: 「⋯」는 말풍선 오른쪽 바깥`).toBeGreaterThanOrEqual(right(b))
    }
    await bring(p, 'long')
    await bubble(p, 'long').hover()
    await shot(p, `f-waw-01-more-1512-${theme}`)
    await noOverflow(p)
    expect(p.errors).toEqual([])
    await p.context().close()
  })
}
test('F-WAW-01 채팅: 같은 부품이라 같은 폭', async ({ browser }) => {
  const p = await open(browser, desk(1512), '/chat')
  await fills(p, 'chatlong')
  await moreWorks(p, 'chatlong')
  await shot(p, 'f-waw-01-chat-1512')
  await p.context().close()
})

test('F-WAW-02 좁은 창 · 넓은 창 · 오른쪽 칸 접음: 맞고, 넘치지 않고, 「⋯」가 눌림', async ({ browser }) => {
  for (const w of [800, 1024, 1280, 1920]) {
    const p = await open(browser, desk(w), `/projects/${ROOM}`)
    for (const k of ['long', 'table', 'code', 'doc', 'listed']) await fills(p, k)
    for (const k of ['long', 'doc', 'short']) await moreWorks(p, k)
    await noOverflow(p)
    await bring(p, 'long')
    await bubble(p, 'long').hover()
    await shot(p, `f-waw-02-${w}`)
    if (w === 1920) {
      await store(p, (app) => { app.artifactsFolded = !app.artifactsFolded })
      await p.waitForTimeout(900)
      await calm(p)
      await fills(p, 'long')
      await moreWorks(p, 'long')
      await shot(p, 'f-waw-02-1920-folded')
    }
    await p.context().close()
  }
})

test('F-WAW-03 만드는 중인 답과 끝난 답의 폭이 같음', async ({ browser }) => {
  const p = await open(browser, desk(1512), `/projects/${ROOM}`)
  const draft = p.locator('[data-test="chat-draft"], .inner > .row > .bubble.md:not(.agent)').first()
  for (const k of ['long', 'table', 'code', 'short']) {
    await store(p, (app, t) => { app.drafts[app.activeId] = t }, WORDS[k])
    await expect(draft).toBeVisible()
    await calm(p)
    const [d, b] = [await draft.boundingBox(), await bubble(p, k).boundingBox()]
    expect(Math.abs(d.width - b.width), `${k}: 만드는 중 ${d.width} · 끝난 뒤 ${b.width}`).toBeLessThanOrEqual(1)
    expect(Math.abs(d.height - b.height), `${k}: 만드는 중 높이 ${d.height} · 끝난 뒤 ${b.height}`).toBeLessThanOrEqual(1)
    if (k === 'long') { const f = await foot(p).boundingBox(); expect(Math.abs(right(d) - right(f))).toBeLessThanOrEqual(1); await shot(p, 'f-waw-03-draft-1512') }
  }
  await store(p, (app) => { app.drafts[app.activeId] = null })
  await p.context().close()
})

for (const [name, opts, w] of [['1512', desk(1512), 512], ['800', desk(800), 468], ['phone-390', PHONE, 358]]) {
  test(`F-WAW-05 ${name}: 문서 답 카드가 되는 두 답이 끝나는 순간 폭이 그대로`, async ({ browser }) => {
    const p = await open(browser, opts, `/projects/${ROOM}`)
    const draft = p.locator('[data-test="chat-draft"], .inner > .row > .bubble.md:not(.agent)').first()
    for (const [k, said, text] of [['titled', TITLED, TITLED], ['listed', LISTED, `# 시제품 공개 할 일\n${LISTED}`]]) {
      await store(p, (app, t) => { app.drafts[app.activeId] = t }, said)
      await expect(draft).toBeVisible()
      await calm(p)
      const d = await draft.boundingBox()
      // the answer is done: the draft goes and its message comes, as the page gets them (stores/app.js)
      const id = `waw-${name}-${k}`
      await store(p, (app, m) => {
        app.drafts[app.activeId] = null
        app.messages[app.activeId].push({ id: m.id, thread_id: app.activeId, role: 'agent', kind: 'doc', content: { text: m.text }, created_at: new Date().toISOString() })
      }, { id, text })
      const card = p.locator(`.row[data-id="${id}"] .doc`)
      await expect(card).toBeVisible()
      await expect(draft).toHaveCount(0)
      await calm(p)
      const c = await card.boundingBox()
      expect([d.width, c.width], `${k}: 만드는 중 · 끝난 뒤`).toEqual([w, w])
      expect(Math.abs(c.x - d.x)).toBeLessThanOrEqual(1)
      if (k === 'titled') await shot(p, `f-waw-05-doc-${name}`)
    }
    // the card opens and folds with its ▾, inside the column
    const last = p.locator(`.row[data-id="waw-${name}-listed"]`)
    await last.locator('.doc .more').click()
    await expect(last.locator('.doc')).toHaveClass(/\bopen\b/)
    await noOverflow(p)
    await p.context().close()
  })
}

for (const theme of ['light', 'dark']) {
  test(`F-WAW-04 휴대폰 390 ${theme === 'dark' ? '밤' : '낮'}: 폭 그대로 · 넘침 없음`, async ({ browser }) => {
    const p = await open(browser, PHONE, `/projects/${ROOM}`, theme)
    for (const k of ['long', 'table', 'code']) {
      await fills(p, k)
      expect((await bubble(p, k).boundingBox()).width).toBe(358)
    }
    expect((await bubble(p, 'short').boundingBox()).width).toBeLessThan(200)
    expect((await more(p, 'long').boundingBox()).width).toBeLessThanOrEqual(1)
    await noOverflow(p)
    await bring(p, 'long')
    await shot(p, `f-waw-04-phone-390-${theme}`)
    expect(p.errors).toEqual([])
    await p.context().close()
  })
}
