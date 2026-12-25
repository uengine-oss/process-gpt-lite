// 태블릿 길게 누르기 메뉴 — 긴 메뉴 스크롤 · 목록 메뉴가 사라지지 않음 · 글에도 메뉴 · 글 언급하기 (change
// openspec/changes/tablet-longpress-menus). 2026-12-13 대시보드 · PO, 태블릿 가로 녹화: 「여기에도 스크롤이 안됩니다 … 길게 눌러서 밑에 메뉴를
// 선택할 수 없다」 · 「왼쪽 … 길게 눌렀을때 이게 그냥 갑자기 사라져버립니다」 · 「글에도 컨텍스트 메뉴가 나와야 합니다」 · 「저게 선택이 되었으면
// 이게 그 해당 글이 여기 언급이 되야 됩니다 … 댓글처럼 우리가 이걸 추가적인 일을 할 수 있어야」.
//   F-TLM-01 긴 메뉴: 파일 메뉴(녹화의 항목 그대로 — 추천 정리 포함) · 답 메뉴가 화면보다 길면 메뉴 안에서 밀어 올려 맨 아래 항목을 누른다 —
//            태블릿 가로 1180×820 · 세로 820×1180 · 휴대폰 390 · 주소창이 큰 태블릿 가로 1180×640
//   F-TLM-02 목록 메뉴: 프로젝트 목록 줄을 길게 누르면 메뉴가 뜨고, 안드로이드가 길게 누르기 끝에 보내는 contextmenu 가 메뉴를 닫지 않는다(그 앞 ·
//            뒤 어느 때 와도) — 태블릿 가로(넓은 칸) · 세로(좁은 칸) · 휴대폰(목록 화면)
//   F-TLM-03 글 메뉴: 프로젝트 방의 AI 답(대답 단추가 붙은 답 · 문서 답 · 짧은 답) · 내 글을 길게 누르면 메뉴, Lite 가 보낸 알림 줄(브라우저 작업
//            넘김)에는 메뉴가 없다 — 태블릿 가로 · 세로 · 휴대폰
//   F-TLM-04 글 언급하기: 답 · 내 글 메뉴의 「언급하기」 → 입력창에 글 칩(파일 칩과 같은 줄 · 같은 글은 칩 하나) → 보내면 보낸 글에 칩이 남고
//            에이전트가 그 글을 맥락으로 받는다(에이전트 대역이 받은 요청을 읽음) — 태블릿 가로 · 휴대폰
// 안드로이드 Chrome 은 길게 누르기 끝(기기 설정 0.3 ~ 1 초)에 손가락 아래의 것에 contextmenu 를 보낸다. 데스크톱 Chrome 의 터치 흉내는 이것을
// 보내지 않으므로(시험으로 확인함) 이 파일이 같은 때 · 같은 자리에 손가락 아래 요소로 보낸다(androidHold).
// 자기 스택(lib/localStack.js: 회사 tablet-longpress-menus 의 BFF + Vite, 빈 포트)을 띄우고 지운다. 모델은 빈 답만 하는 대역, 에이전트는 받은
// 요청을 적어 두고 한 줄로 답하는 대역이다. 메시지 · 파일 카드 · 저장소 객체는 이 파일이 넣는다. 사람 · 회사는 지어낸 것이다(윤가람).
//   cd e2e && ~/.claude/tools/lite/reclock.sh run tlm -- env NODE_PATH=<word-extractor> RT_WORKERS=1 npx playwright test --project=feature tests/feature/tablet-longpress-menus.spec.js
import { test, expect as baseExpect } from '@playwright/test'
import fs from 'node:fs'
import path from 'node:path'
import http from 'node:http'
import { startStack, REPO, freePort } from '../../lib/localStack.js'

test.describe.configure({ mode: 'serial', timeout: 600_000 })
const expect = baseExpect.configure({ timeout: 30_000 })
// TLM_REPRO=1: the reproduction before a fix — each case is said (soft) and the run goes on to the next screen size
const REPRO = !!process.env.TLM_REPRO
const check = (v, what) => (REPRO ? new Proxy({}, { get: (_, k) => (...a) => {
  try { expect(v, what)[k](...a) } catch (e) { console.log(`[repro] 남음 · ${what || ''} — ${String(e.message).split('\n').filter(Boolean).slice(0, 8).join(' ')}`) }
} }) : expect(v, what))
test.use({ actionTimeout: 60_000, navigationTimeout: 120_000 })
// (the change is archived — openspec/changes/archive/2026-12-12-tablet-longpress-menus: new photos go to the spec's evidence folder)
const SHOTS = path.join(REPO, 'openspec/specs/answer-share/e2e/results')
const touch = (w, h, dpr = 2) => ({ viewport: { width: w, height: h }, deviceScaleFactor: dpr, isMobile: true, hasTouch: true, locale: 'ko-KR' })
// the recording's tablet (about 1180 × 820 in CSS pixels, held sideways) · held upright · the same tablet with the browser's bars taking more
// room · a phone
const TAB_L = touch(1180, 820)
const TAB_P = touch(820, 1180)
const TAB_SHORT = touch(1180, 640)
const PHONE = touch(390, 844)
const NOWHERE = 'http://127.0.0.1:9'
const TENANT = 'tablet-longpress-menus'
const STAMP = Date.now().toString(36)
let S, GARAM, PROJ, admin, FAKE, AGENT
const OTHERS = ['가나정밀 견적 비교', '시제품 일정 점검', '설비 점검 보고', '신입 온보딩 계획', '월간 보고', '협력사 계약서 검토']
const keys = []
const ids = {}
// the agent's stand-in (deepagents' /chat/stream): keeps each request, answers one line
const agentTurns = []
function fakeAgent(port) {
  const srv = http.createServer((req, res) => {
    let body = ''
    req.on('data', (d) => { body += d })
    req.on('end', () => {
      if (!req.url.startsWith('/chat/stream')) { res.writeHead(200, { 'Content-Type': 'application/json' }); return res.end(req.url.startsWith('/chat/stop') ? '{"stopped":false}' : '{}') }
      let b = {}
      try { b = JSON.parse(body || '{}') } catch { /* none */ }
      agentTurns.push(b)
      res.writeHead(200, { 'Content-Type': 'text/event-stream' })
      if (b.conversation_id) res.write(`event: metadata\ndata: ${JSON.stringify({ conversation_id: b.conversation_id })}\n\n`)
      res.write(`data: ${JSON.stringify({ type: 'done', content: '가리킨 글을 읽고 표로 정리했어요.' })}\n\n`)
      res.end()
    })
  })
  return new Promise((ok) => srv.listen(port, '127.0.0.1', () => ok(srv)))
}
// the model's stand-in: an empty JSON for a JSON question, no words for a free one — never a made-up answer
function fakeModel(port) {
  const srv = http.createServer((req, res) => {
    let body = ''
    req.on('data', (d) => { body += d })
    req.on('end', () => {
      let b = {}
      try { b = JSON.parse(body || '{}') } catch { /* none */ }
      res.writeHead(200, { 'Content-Type': 'application/json' })
      res.end(JSON.stringify({ id: 'fake', object: 'chat.completion', model: b.model || 'fake', choices: [{ index: 0, message: { role: 'assistant', content: b.response_format ? '{}' : '' }, finish_reason: 'stop' }], usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 } }))
    })
  })
  return new Promise((ok) => srv.listen(port, '127.0.0.1', () => ok(srv)))
}

async function put(name, data) {
  admin ||= (await import(path.join(REPO, 'server/lib/supa.js'))).admin
  const key = `e2e-${TENANT}/${Date.now().toString(36)}-${keys.length}.${name.split('.').pop()}`
  const { error } = await admin.storage.from('files').upload(key, Buffer.from(data), { upsert: true, contentType: 'application/octet-stream' })
  if (error) throw error
  keys.push(key)
  return `${(await import(path.join(REPO, 'server/config.js'))).config.supabaseUrl}/storage/v1/object/public/files/${key}`
}
let tick = 0
async function msg(threadId, role, kind, content) {
  const [r] = await S.q(`insert into pro_messages (thread_id, role, kind, content, created_at) values ($1,$2,$3,$4, now() - make_interval(secs => $5)) returning id`, [threadId, role, kind, content, 3600 - (tick++) * 2])
  return r.id
}
// a project room shaped as the recording's (its names and words made up — 가나정밀 교육 자료 제작): a file the agent made with a folder suggested,
// an answer that asks with reply buttons, my reply, a document answer (「교육 일정 확인 요청」), Lite's own line handing a browser task back, my
// words, a short answer
const WORDS = {
  q1: '가나정밀 신입 교육 자료를 슬라이드와 오디오로 만들어 줘',
  a1: '오디오 받아쓰기를 두 번 더 시도했는데, 이번에는 http-429(요청 한도 초과)로 실패했어요. 슬라이드 PDF 는 그림으로만 된 쪽이 있어 글을 꺼낼 수 없어요.\n\n다시 시도했지만 아직 자료를 읽지 못했어요. 어떻게 진행할까요?\n\n- 조금 뒤 다시 시도\n- 해당 부분을 직접 알려줄게요\n- 일반적인 개념으로 진행',
  q2: '조금 뒤 다시 시도',
  doc: '# 교육 일정 확인 요청\n아직 진행하지 못했어요. 2주 차 실습 일정이 두 가지로 적혀 있어요.\n\n「그래」만으로는 어느 쪽인지 정할 수 없어서, 제가 대신 고르지 않았어요. 일정표를 바꾸면 안내 메일도 다시 보내야 하니 직접 골라 주세요.\n\n- 안 1: 화요일 오전 실습\n- 안 2: 목요일 오후 실습',
  back: '브라우저 작업이 끝났어요. 에이전트가 결과를 읽고 남은 일을 이어서 해요.',
  q3: '2주 차 실습은 목요일 오후로 하자',
  a2: '\'가나정밀 신입 교육 자료\' 작업을 말씀하신 대로 이어서 할게요.',
}
const PDF = '가나정밀 신입 교육 - 슬라이드 자료 (안전 · 품질 기본).pdf'

test.beforeAll(async ({ browser }) => {
  test.setTimeout(600_000)
  fs.mkdirSync(SHOTS, { recursive: true })
  const modelPort = freePort(9170)
  FAKE = await fakeModel(modelPort)
  const agentPort = freePort(9180)
  AGENT = await fakeAgent(agentPort)
  S = await startStack({ tenant: TENANT, apiFrom: 9120, webFrom: 5520, env: {
    PRO_LLM_BASE_URL: `http://127.0.0.1:${modelPort}/v1`, PRO_LLM_API_KEY: 'fake', PRO_LLM_KEYS: 'off', PRO_DEEPAGENTS_URL: `http://127.0.0.1:${agentPort}`, PRO_MCP_HUB_URL: NOWHERE,
    PRO_CONTEXT_ROUTER_URL: '', PRO_COMPLETION_URL: NOWHERE, PRO_JUDGE_URL: NOWHERE, PRO_JUDGE_LLM: '0', PRO_EMBED_URL: '', PRO_ROUTER_REPLY: 'off',
  } })
  console.log(`[tablet-longpress-menus] stack on BFF ${S.apiPort} · web ${S.webPort}`)
  // (the shared dev DB goes into recovery mode under load now and then: a 5xx is tried again)
  const again = async (fn) => { for (let i = 0; ; i++) { try { return await fn() } catch (e) { if (i >= 8 || (e.status && e.status < 500)) throw e; await new Promise((r) => setTimeout(r, 5000)) } } }
  GARAM = await again(() => S.person(`pro-tlm-${STAMP}-owner@uengine.org`, '윤가람'))
  await again(() => S.join(GARAM))
  await S.q('delete from pro_threads where user_id=$1', [GARAM.id])
  await S.q(`insert into pro_threads(user_id,kind,title) values ($1,'chat','채팅')`, [GARAM.id])
  // the projects of the list (the newest on top: the recording's one last)
  for (const t of [...OTHERS].reverse()) await S.q(`insert into pro_threads(user_id,kind,title,updated_at) values ($1,'project',$2, now() - interval '1 day')`, [GARAM.id, t])
  ;[PROJ] = await S.q(`insert into pro_threads(user_id,kind,title) values ($1,'project','가나정밀 교육 자료 제작') returning *`, [GARAM.id])
  ids.q1 = await msg(PROJ.id, 'user', 'text', { text: WORDS.q1 })
  ids.pdf = await msg(PROJ.id, 'agent', 'file', { name: PDF, url: await put('slides.pdf', '%PDF-1.4\n%%EOF\n'),
    filing: { suggestion: { newFolder: { name: '교육 · 온보딩 자료' }, confidence: 0.81 } } })
  ids.a1 = await msg(PROJ.id, 'agent', 'text', { text: WORDS.a1 })
  ids.q2 = await msg(PROJ.id, 'user', 'text', { text: WORDS.q2 })
  ids.doc = await msg(PROJ.id, 'agent', 'doc', { text: WORDS.doc })
  ids.back = await msg(PROJ.id, 'user', 'text', { text: WORDS.back, handback: true })
  ids.q3 = await msg(PROJ.id, 'user', 'text', { text: WORDS.q3 })
  ids.a2 = await msg(PROJ.id, 'agent', 'text', { text: WORDS.a2 })
  const w = await open(browser, TAB_L)
  await w.goto(`/projects/${PROJ.id}`, { timeout: 300_000 })
  await w.locator('textarea').first().waitFor({ timeout: 300_000 }).catch(() => {})
  await w.context().close()
})
test.afterAll(async () => {
  if (!S) return
  fs.mkdirSync(path.join(REPO, 'e2e/reports'), { recursive: true })
  fs.writeFileSync(path.join(REPO, 'e2e/reports', `bff-${TENANT}.log`), S.logs.join(''))
  admin ||= (await import(path.join(REPO, 'server/lib/supa.js'))).admin
  if (keys.length) await admin.storage.from('files').remove(keys).catch(() => {})
  if (GARAM) {
    await S.q('delete from pro_threads where user_id=$1', [GARAM.id]).catch(() => {})
    await S.q(`delete from context_threads where tenant_id=$1 and (user_id=$2 or user_id like $3)`, [TENANT, GARAM.id, `${GARAM.id}/project/%`]).catch(() => {})
    await S.q('delete from pro_profile where user_id=$1', [GARAM.id]).catch(() => {})
  }
  await S.q('delete from notifications where tenant_id=$1', [TENANT]).catch(() => {})
  await S.q('delete from pro_team_members where tenant_id=$1', [TENANT]).catch(() => {})
  await S.q('delete from users where tenant_id=$1', [TENANT]).catch(() => {})
  await S.q(`delete from auth.users where email like $1`, [`pro-tlm-${STAMP}-%`]).catch(() => {})
  await S.stop()
  FAKE?.close()
  AGENT?.close()
})

async function open(browser, opts, { theme = 'dark' } = {}) {
  const ctx = await browser.newContext({ ...opts, baseURL: S.web })
  await ctx.addInitScript(([s, th]) => {
    if (window.top !== window) return
    localStorage.setItem('pgpt-pro-session', s)
    localStorage.setItem('pgpt-pro-theme', th)
    localStorage.setItem('pgl-lang', 'ko')
    localStorage.setItem('pgl-install', JSON.stringify({ never: true }))
    localStorage.setItem('pgl-hold-hint', '1')
  }, [JSON.stringify(GARAM.session), theme])
  const p = await ctx.newPage()
  p.errors = []
  p.on('pageerror', (e) => p.errors.push(String(e?.message || e)))
  return p
}
const calm = (p) => p.evaluate(() => Promise.race([Promise.all(document.getAnimations().filter((a) => a.effect?.getComputedTiming?.().iterations !== Infinity).map((a) => a.finished.catch(() => {}))), new Promise((ok) => setTimeout(ok, 1500))]))
// (the reproduction's pictures are kept apart: before-…)
const shot = async (p, name) => { await calm(p); await p.waitForTimeout(200); await p.screenshot({ path: path.join(SHOTS, `${REPRO && !name.includes('before') ? 'before-' : ''}${name}.png`), timeout: 60_000 }) }
const tag = (o) => `${o.viewport.width}x${o.viewport.height}`
// A long press as an Android phone or tablet makes it: the finger down; at osAt the browser's own long press — a contextmenu to whatever is
// under the finger by then (the menu Lite opened at 450 ms, when osAt is later); the finger up at upAt. → what got the contextmenu
async function androidHold(p, el, { osAt = 520, upAt = 900 } = {}) {
  await el.evaluate((e) => e.scrollIntoView({ block: 'center' }))
  await calm(p)
  const b = await el.boundingBox()
  const x = b.x + Math.min(b.width / 2, 40), y = b.y + Math.min(b.height / 2, 20)
  const cdp = await p.context().newCDPSession(p)
  const t0 = Date.now()
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] })
  await p.waitForTimeout(osAt)
  const hit = await p.evaluate(([x, y]) => {
    const t = document.elementFromPoint(x, y)
    const ok = t?.dispatchEvent(new PointerEvent('contextmenu', { bubbles: true, cancelable: true, composed: true, clientX: x, clientY: y, pointerType: 'touch' }))
    return { tag: t?.tagName || '', test: t?.closest('[data-testid], [data-test]')?.getAttribute('data-testid') || t?.closest('[data-test]')?.getAttribute('data-test') || '', prevented: !ok }
  }, [x, y])
  await p.waitForTimeout(Math.max(0, upAt - (Date.now() - t0)))
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  await cdp.detach().catch(() => {})
  return hit
}
// a finger pushing the menu up (a touch scroll gesture where the menu is)
async function swipeUp(p, loc, dy = 700) {
  const b = await loc.boundingBox()
  const cdp = await p.context().newCDPSession(p)
  await cdp.send('Input.synthesizeScrollGesture', { x: Math.round(b.x + b.width / 2), y: Math.round(b.y + Math.min(b.height * 0.7, b.height - 20)), yDistance: -dy, gestureSourceType: 'touch', speed: 1600, preventFling: true })
  await cdp.detach().catch(() => {})
  await p.waitForTimeout(300)
}
// the item is on screen, inside the sheet, and a finger there presses it (nothing over it)
async function pressable(p, item, sheet) {
  const ib = await item.boundingBox()
  const sb = await sheet.boundingBox()
  const vh = await p.evaluate(() => window.innerHeight)
  const cx = ib.x + ib.width / 2, cy = ib.y + ib.height / 2
  const top = await p.evaluate(([x, y]) => { const t = document.elementFromPoint(x, y); return t ? t.closest('[role="menuitem"]')?.textContent?.trim().slice(0, 20) || t.tagName : '' }, [cx, cy])
  return { inView: ib.y >= 0 && ib.y + ib.height <= vh + 0.5, inSheet: ib.y >= sb.y - 0.5 && ib.y + ib.height <= sb.y + sb.height + 0.5, top }
}
const row = (p, key) => p.locator(`.row[data-id="${ids[key]}"]`)
const bubble = (p, key) => row(p, key).locator('.bubble, .doc').first()
const share = (p) => p.locator('[data-test="answer-share"]')
const fileMenu = (p) => p.locator('[data-test="file-menu"]')
async function room(p) {
  await p.goto(`/projects/${PROJ.id}`)
  // (a phone opens on its home: the project's room is a page of its own there)
  await expect(bubble(p, 'a2')).toBeVisible({ timeout: 120_000 })
  await calm(p)
}

test('F-TLM-01 긴 메뉴 — 파일 메뉴 · 답 메뉴가 화면보다 길면 메뉴 안에서 밀어 올려 맨 아래 항목을 누른다', async ({ browser }) => {
  const out = []
  for (const o of [TAB_L, TAB_P, PHONE, TAB_SHORT]) {
    const p = await open(browser, o)
    await room(p)
    // the file card: held — its menu (열기 … 여러 개 고르기 · 지식에 정리: the suggested new knowledge · 다른 지식 고르기), as in the recording,
    // and at the bottom under its line 「내 산출물 목록에서 삭제」 (a file of the room's list — spec chat-artifacts, change artifact-list-remove)
    await androidHold(p, row(p, 'pdf').locator('button.file'))
    const fm = fileMenu(p)
    await expect(fm).toBeVisible()
    await calm(p)
    const items = fm.locator('[role="menuitem"]')
    const last = items.last()
    await expect(last).toHaveAttribute('data-test', 'file-menu-remove')
    const other = items.filter({ hasText: '다른 지식 고르기' })
    await expect(other).toHaveCount(1)
    // the sheet stays on the screen
    const sb = await fm.boundingBox()
    const vh = await p.evaluate(() => window.innerHeight)
    expect(sb.y).toBeGreaterThanOrEqual(-0.5)
    expect(sb.y + sb.height).toBeLessThanOrEqual(vh + 0.5)
    if (o === TAB_SHORT) await shot(p, `f-tlm-01-file-menu-${tag(o)}`)
    // pushed up inside the menu: its last item comes into the sheet, and pressing it presses it
    await swipeUp(p, fm.locator('[role="menu"]'))
    const at = await pressable(p, last, fm)
    out.push({ size: tag(o), menu: 'file', ...at })
    check(at, `${tag(o)} 파일 메뉴의 맨 아래 항목`).toMatchObject({ inView: true, inSheet: true })
    check(at.top).toContain('내 산출물 목록에서 삭제')
    await shot(p, `f-tlm-01-file-menu-scrolled-${tag(o)}`)
    if (!REPRO) {
      await other.tap()
      await expect(fm).toHaveAttribute('data-step', 'pick')
    }
    await fm.locator('[data-test="file-menu-close"]').tap()
    await expect(fm).toHaveCount(0)
    // the answer's menu: 대화방 · 사람에게 보내기 … 글 복사 — its last item pressed the same way
    await androidHold(p, bubble(p, 'a1'))
    const sh = share(p)
    await expect(sh).toBeVisible()
    await calm(p)
    const alast = sh.locator('[role="menu"] > [role="menuitem"]').last()
    await expect(alast).toContainText('글 복사')
    await swipeUp(p, sh.locator('[role="menu"]'))
    const aat = await pressable(p, alast, sh)
    out.push({ size: tag(o), menu: 'answer', ...aat })
    check(aat, `${tag(o)} 답 메뉴의 맨 아래 항목`).toMatchObject({ inView: true, inSheet: true })
    check(aat.top).toContain('글 복사')
    await shot(p, `f-tlm-01-answer-menu-scrolled-${tag(o)}`)
    await sh.locator('[data-test="answer-share-close"]').tap()
    expect(p.errors).toEqual([])
    await p.context().close()
  }
  console.log('[F-TLM-01]', JSON.stringify(out))
})

test('F-TLM-02 목록 메뉴 — 길게 누르면 뜬 메뉴가 안드로이드의 contextmenu 에 닫히지 않는다', async ({ browser }) => {
  const out = []
  for (const o of [TAB_L, TAB_P, PHONE]) {
    const p = await open(browser, o)
    const phone = o.viewport.width <= 760
    await p.goto(phone ? '/projects' : `/projects/${PROJ.id}`)
    const prow = p.locator(`.plist [data-project="${PROJ.id}"]`)
    await expect(prow).toBeVisible({ timeout: 120_000 })
    await calm(p)
    const menu = p.locator('[data-testid="row-menu"]')
    // the browser's long press after Lite's (450 ms): a contextmenu at 520 ms to what is under the finger then — the menu's veil
    for (const osAt of [520, 380, 800]) {
      const hit = await androidHold(p, prow, { osAt, upAt: Math.max(900, osAt + 300) })
      await p.waitForTimeout(250)
      const shown = await menu.isVisible()
      out.push({ size: tag(o), osAt, hit: hit.test || hit.tag, prevented: hit.prevented, shown })
      check(shown, `${tag(o)} 안드로이드 contextmenu ${osAt}ms 뒤에도 메뉴`).toBe(true)
      if (!shown) continue
      await expect(menu.locator('[data-testid="row-menu-delete"]')).toBeVisible()
      if (osAt === 520) await shot(p, `f-tlm-02-list-menu-${tag(o)}`)
      // a press beside the menu puts it away; nothing was deleted
      await p.locator('[data-testid="row-menu-veil"]').tap({ position: { x: 5, y: 5 } })
      await expect(menu).toHaveCount(0)
    }
    expect((await S.q('select count(*)::int as n from pro_threads where id=$1 and deleted_at is null', [PROJ.id]).catch(() => [{ n: 1 }]))[0].n).toBe(1)
    expect(p.errors).toEqual([])
    await p.context().close()
  }
  console.log('[F-TLM-02]', JSON.stringify(out))
})

test('F-TLM-03 글 메뉴 — AI 답(대답 단추가 붙은 답 · 문서 답 · 짧은 답) · 내 글은 길게 누르면 메뉴, Lite 가 보낸 알림 줄은 없음', async ({ browser }) => {
  const out = []
  for (const o of [TAB_L, TAB_P, PHONE]) {
    const p = await open(browser, o)
    await room(p)
    for (const [key, mine] of [['a1', false], ['doc', false], ['a2', false], ['q3', true], ['q1', true]]) {
      await androidHold(p, bubble(p, key))
      await p.waitForTimeout(250)
      const shown = await share(p).isVisible()
      out.push({ size: tag(o), key, shown })
      check(shown, `${tag(o)} ${key} 길게 누르기`).toBe(true)
      if (!shown) continue
      if (mine) await expect(share(p)).toHaveAttribute('data-mine', '')
      else await expect(share(p)).not.toHaveAttribute('data-mine')
      if (mine) await expect(share(p).locator('[data-test="mine-sub"]')).toHaveText('내가 쓴 글')
      if (key === 'doc' || key === 'q3') await shot(p, `f-tlm-03-${key}-menu-${tag(o)}`)
      await share(p).locator('[data-test="answer-share-close"]').tap()
      await expect(share(p)).toHaveCount(0)
    }
    // Lite's own line (a browser task handed back): not the person's words — no message menu
    await androidHold(p, bubble(p, 'back'))
    await p.waitForTimeout(250)
    out.push({ size: tag(o), key: 'back', shown: await share(p).isVisible() })
    if (REPRO && await share(p).isVisible()) await share(p).locator('[data-test="answer-share-close"]').tap()
    else await expect(share(p)).toHaveCount(0)
    expect(p.errors).toEqual([])
    await p.context().close()
  }
  console.log('[F-TLM-03]', JSON.stringify(out))
})

test('F-TLM-04 글 언급하기 — 답 · 내 글 메뉴의 「언급하기」 → 입력창에 글 칩 → 보내면 에이전트가 그 글을 맥락으로 받는다', async ({ browser }) => {
  for (const o of [TAB_L, PHONE]) {
    const p = await open(browser, o)
    await room(p)
    const chips = p.locator('[data-test="chat-ref-chip"]')
    await expect(chips).toHaveCount(0)
    // the document answer: 「언급하기」 first in its menu
    await androidHold(p, bubble(p, 'doc'))
    const sh = share(p)
    await expect(sh).toBeVisible()
    const first = sh.locator('[role="menu"] > [role="menuitem"]').first()
    if (REPRO) {
      console.log('[F-TLM-04]', tag(o), 'answer menu:', JSON.stringify(await sh.locator('[role="menu"] > [role="menuitem"] b').allInnerTexts()))
      await shot(p, `f-tlm-04-before-answer-menu-${tag(o)}`)
      await p.context().close()
      continue
    }
    await expect(first).toHaveAttribute('data-test', 'answer-share-mention')
    await expect(first).toContainText('언급하기')
    await shot(p, `f-tlm-04-answer-menu-${tag(o)}`)
    await first.tap()
    await expect(sh).toHaveCount(0)
    // a chip of that message in the composer (the file chips' row): what it is, its first line
    await expect(chips).toHaveCount(1)
    await expect(chips.first()).toHaveAttribute('data-kind', 'words')
    await expect(chips.first()).toHaveAttribute('data-state', 'ready')
    await expect(chips.first()).toContainText('교육 일정 확인 요청')
    await expect(chips.first()).toContainText('AI 답')
    // my own words too — and the same answer again is still one chip
    await androidHold(p, bubble(p, 'q3'))
    await expect(sh.locator('[role="menu"] > [role="menuitem"]').first()).toContainText('언급하기')
    await sh.locator('[data-test="answer-share-mention"]').tap()
    await androidHold(p, bubble(p, 'doc'))
    await sh.locator('[data-test="answer-share-mention"]').tap()
    await expect(chips).toHaveCount(2)
    await expect(chips.nth(1)).toContainText('2주 차 실습은 목요일 오후로 하자')
    await expect(chips.nth(1)).toContainText('내가 쓴 글')
    await shot(p, `f-tlm-04-chips-${tag(o)}`)
    if (o !== TAB_L) { await p.context().close(); continue }
    // sent: the message keeps the chips, the agent reads the words of both as what the request is about
    const before = agentTurns.length
    await p.locator('textarea').first().fill('이 두 글을 표로 정리해 줘')
    await p.locator('textarea').first().press('Enter')
    await expect.poll(() => agentTurns.length, { timeout: 60_000 }).toBeGreaterThan(before)
    const sent = agentTurns.at(-1).message
    expect(sent).toContain('이 두 글을 표로 정리해 줘')
    expect(sent).toContain('교육 일정 확인 요청')
    expect(sent).toContain('「그래」만으로는 어느 쪽인지 정할 수 없어서')
    expect(sent).toContain(WORDS.q3)
    expect(sent).toMatch(/AI/)
    expect(sent).toContain('윤가람')
    await expect(chips).toHaveCount(0)
    const mine = p.locator('.row.r-user').filter({ hasText: '이 두 글을 표로 정리해 줘' })
    await expect(mine.locator('[data-test="sent-ref"][data-kind="words"]')).toHaveCount(2)
    await expect(p.locator('.row.r-agent').filter({ hasText: '가리킨 글을 읽고 표로 정리했어요.' })).toBeVisible({ timeout: 60_000 })
    await shot(p, `f-tlm-04-sent-${tag(o)}`)
    // (what the agent read about the pointed messages — the request and that block, not the turn's other hints)
    const end = sent.indexOf('\n\n(', sent.indexOf('(사용자가 가리킨 글'))
    fs.writeFileSync(path.join(SHOTS, 'f-tlm-04-agent-request.txt'), `${end > 0 ? sent.slice(0, end) : sent}\n`)
    expect(p.errors).toEqual([])
    await p.context().close()
  }
})
