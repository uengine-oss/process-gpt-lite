// 태블릿 · PC 의 산출물 상자를 위로는 머리줄까지, 모자라면 열을 늘려 스크롤 없이 (변경 openspec/changes/artifact-popup-taller, 스펙 chat-artifacts
// 「좁으면 입력창을 가리지 않는 더미」 · top-tabs 「머리줄의 탭과 단추는 어느 폭에서도 겹치지 않는다」, 계산 src/artifactScope.js boxFit ·
// 화면 components/ArtifactStack.vue). 2026-12-10 대시보드 「새 요청」 녹화: 「여기 공간이 좀 남잖아 · 공간이 스크롤을 만들 필요 없이 ·
// 이 공간까지 사실 위에 여기까지도 덮어버려도 괜찮아」 — 태블릿(약 920×610)에서 「채팅의 산출물 21개」 상자가 세 줄만 보였다.
//   F-APT-01 태블릿 1200×900 · 1024×768 · 녹화한 기기 920×610 · 세로 834×1194, 산출물 21개: 스크롤 없이 모두, 위 끝 ≥ 8px, 아래 끝 그대로
//            (APT_BEFORE=1 로 고치기 전 작업 트리에서 돌리면 「상자 안 스크롤」로 실패 — 그 수치 · 사진을 apt-00-before-* 로 남긴다)
//   F-APT-02 30개: 920×610 은 6열 · 위 끝 8px · 넘친 만큼만 스크롤 · 「N개 · 모두 공유」 줄이 위에 붙음, 1200×900 · 834×1194 는 스크롤 없음
//   F-APT-03 5개: 채팅은 부채꼴 그대로, 프로젝트 방의 상자는 내용 높이만큼(머리줄에 닿지 않음) · 4열
//   F-APT-04 · 04b 40개(6열로도 넘침)의 상자가 머리줄을 덮고, 손가락으로 머리줄을 누르면 상자만 닫힘 · 부채꼴도 · 키보드로 탭을 고르면 그 화면
//   F-APT-05 열린 채 창 높이 900 → 610 → 900: 열이 늘었다 4열로 · 열린 채 파일이 더 오면 다시 계산
//   F-APT-06 프로젝트 방(폴더 보기 · 최근 순) · 대화 하나 화면 · PC 1280(Home) · 1600(오른쪽 목록) · 채팅 위의 Home 은 더미를 누르면 먼저 닫힘
//   F-APT-07 밤 테마(40개, 끝까지 내림) · 휴대폰 390 그대로
//   F-APT-08 프로젝트 원칙을 읽는 화면도 위로(60% 넘게) — 머리 · 「고치기 · 바뀐 기록」 그대로, 본문만 스크롤, 같은 폭으로 돌아옴
//   F-APT-09 설치한 앱 · 데스크톱 앱의 창 단추: 걸치면 그 아래 8px · 「모두 공유」가 눌림 · 끌기 영역 아님, 왼쪽에만 있으면 맨 위까지, stack 꼴
//   F-APT-10 휴대폰을 옆으로 든 844×390 은 그대로(F-SPL-07)
// 자체 스택(lib/localStack.js: 회사 popup-taller-ui 의 BFF + Vite, 9161 · 5561 부터 빈 곳)을 띄우고 지운다. 모델 · 에이전트는 부르지 않는다 —
// 방 · 메시지 · 파일 카드 · 원칙은 DB 에 바로 넣는다. 사람 · 회사는 지어낸 것이다(윤가람, 가나정밀).
//   cd e2e && ~/.claude/tools/lite/reclock.sh run popup-taller -- env RT_WORKERS=1 npx playwright test --project=feature tests/feature/artifact-popup-taller.spec.js
import { test, expect } from '@playwright/test'
import fs from 'node:fs'
import path from 'node:path'
import { startStack, REPO } from '../../lib/localStack.js'

// (on the code before this change every test runs, each failing where it does — not stopped at the first)
test.describe.configure({ mode: process.env.APT_BEFORE ? 'default' : 'serial', timeout: 300_000 })
test.use({ actionTimeout: 30_000, navigationTimeout: 120_000 })
const SHOTS = process.env.APT_SHOTS || path.join(REPO, 'openspec/specs/chat-artifacts/e2e/results')
const BEFORE = !!process.env.APT_BEFORE
const PFX = BEFORE ? 'apt-00-before-' : 'apt-'
const NOWHERE = 'http://127.0.0.1:9'
const TENANT = 'popup-taller-ui'
const PORTS = [Number(process.env.RT_API_FROM) || 9161, Number(process.env.RT_WEB_FROM) || 5561]
const base = { locale: 'ko-KR', timezoneId: 'Asia/Seoul' }
const TAB = (width, height) => ({ ...base, viewport: { width, height }, isMobile: true, hasTouch: true })
const PC = (width, height) => ({ ...base, viewport: { width, height } })
const PHONE = { ...base, viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }
const SIDEWAYS = { ...base, viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true }
const RECORDED = [920, 610]

// file names as a long chat leaves them: short and long (two lines under a tile), every kind
const STEMS = ['가나정밀 설비 점검 보고서 2차 초안', '라인1 점검표', '현장 사진', '유압 점검 기록', '회의메모', '점검 결과 요약 — 라인별 이상 항목과 조치 계획',
  '고객 요청 메일 정리', '공정도', '통화 녹음 가나정밀 생산팀', '부품 목록', '1896fd42-2365-493d-8449-13c4a1b2', '교육 자료 묶음', '설비 배치도', '월간 보고',
  '견적 비교표', '작업 지시서', '안전 점검 체크리스트(12월)', '납품 일정', '도면 수정 요청', '품질 기준서', '출장 결과 보고']
const EXTS = ['pdf', 'xlsx', 'png', 'md', 'txt', 'pdf', 'docx', 'svg', 'm4a', 'xlsx', 'pdf', 'zip', 'png', 'hwp', 'xlsx', 'docx', 'md', 'xlsx', 'pdf', 'pdf', 'docx']
const nameOf = (i) => `${STEMS[i % STEMS.length]}${i >= STEMS.length ? ` ${Math.floor(i / STEMS.length) + 1}` : ''}.${EXTS[i % EXTS.length]}`

let S, GARAM, MAIN, PRJ, PRJ5
const ROOM_FILES = {}
async function seedChat(n, { conv = null } = {}) {
  await S.q('delete from pro_messages where thread_id=$1', [MAIN.id])
  await S.q('delete from context_threads where tenant_id=$1 and user_id=$2', [TENANT, GARAM.id]).catch(() => {})
  const ctx = (id, title) => ({ conversationId: id, action: 'new', title, by: 'judge' })
  const say = async (role, text, min, context = null) => S.q(`insert into pro_messages(thread_id,role,kind,content,created_at) values ($1,$2,'text',$3, now() - ($4 || ' minutes')::interval)`,
    [MAIN.id, role, { text, ...(context ? { context } : {}) }, String(min)])
  const files = async (from, count, min) => {
    for (let i = 0; i < count; i++) {
      await S.q(`insert into pro_messages(thread_id,role,kind,content,created_at) values ($1,'agent','file',$2, now() - ($3 || ' minutes')::interval + make_interval(secs => $4))`,
        [MAIN.id, { name: nameOf(from + i), type: 'application/octet-stream' }, String(min), i])
    }
  }
  if (conv) {
    // two conversations of the chat: a short one, then the long one (/chat/c/:cid)
    await say('user', '이번 주 가나정밀 출장 일정 정리해 줘', 90)
    await say('agent', '출장 일정과 숙소 비교를 정리했어요.', 89, ctx('rt-apt-trip', '출장 일정'))
    await files(100, 3, 88)
    await say('user', '가나정밀 설비 점검 자료 전부 정리해 줘', 60)
    await say('agent', '점검 자료를 파일로 정리했어요.', 59, ctx(conv, '설비 점검 자료'))
    await files(0, n, 58)
    for (const [id, title] of [['rt-apt-trip', '출장 일정'], [conv, '설비 점검 자료']]) {
      await S.q(`insert into context_threads(tenant_id,user_id,conversation_id,title,summary,gist,turns,updated_at) values ($1,$2,$3,$4,'','',1,now())
        on conflict (tenant_id,user_id,conversation_id) do update set title=excluded.title, updated_at=now()`, [TENANT, GARAM.id, id, title])
    }
    return
  }
  await say('user', '가나정밀 설비 점검 자료 전부 정리해 줘', 60)
  await say('agent', '라인별 점검표 · 사진 · 보고서 초안을 파일로 정리했어요. 산출물에서 바로 열어 보세요.', 59)
  await files(0, n, 58)
  await say('agent', '추가로 필요한 자료가 있으면 말씀해 주세요.', 1)
}
const LONG_PLAN = {
  v: 1, intent: '가나정밀 라인1 · 라인2 정기 점검을 12월 안에 마치고, 라인별 이상 항목과 조치 계획을 1차 보고서로 정리해 생산팀 확인을 받은 뒤 고객사에 보낸다',
  deliverables: ['라인별 점검표(엑셀)', '현장 사진 묶음', '1차 보고서 초안(워드)', '조치 계획표', '부품 교체 견적 비교', '생산팀 확인 회의록'].map((text) => ({ text })),
  tools: [{ name: '사내 위키', kind: 'service', ref: '', how: '점검 기준서와 지난 보고서를 찾아 본다' }],
  constraints: ['고객사 담당자 실명 · 연락처는 보고서에 넣지 않는다', '사진은 설비만 보이게 자른다(사람 얼굴 · 명찰 제외)', '조치 계획은 생산팀 확인 전에는 고객사로 보내지 않는다',
    '압력 · 온도 수치는 기준값과 나란히 적는다', '라인 정지 시간은 분 단위로 적는다'].map((text) => ({ text })),
  decisions: ['1차 보고서는 12월 19일까지', '라인2 유압 이상 두 건은 「조치 필요」로 분류', '부품 견적은 세 곳에서 받는다', '사진은 라인마다 10장 안쪽으로'].map((text) => ({ text })),
}
async function seedRoom(title, n, { plan = LONG_PLAN } = {}) {
  await S.q(`delete from pro_threads where user_id=$1 and kind='project' and title=$2`, [GARAM.id, title])
  const [{ id }] = await S.q(`with t as (insert into pro_threads(user_id,kind,title) values ($1,'project',$2) returning *), p as (insert into pro_projects(id, kind, tenant_id) select id, kind, '${TENANT}' from t) select id from t`, [GARAM.id, title])
  await S.q(`insert into pro_messages(thread_id,role,kind,content,created_at) values ($1,'user','text',$2, now() - interval '40 minutes')`, [id, { text: '라인별 점검 자료를 정리해 줘' }])
  if (plan) {
    await S.q(`insert into pro_messages(thread_id,role,kind,content,created_at) values ($1,'system','note',$2, now() - interval '35 minutes')`, [id,
      { projectNote: { ...plan, editedBy: 'assistant', change: { kind: 'backfill', by: 'assistant', at: new Date(Date.now() - 35 * 60_000).toISOString(), text: '프로젝트 원칙을 채웠어요' } } }])
  }
  for (let i = 0; i < n; i++) {
    // half of them in a work folder (the folder view: a folder tile, then the files at the top)
    const name = nameOf(i)
    const content = { name, type: 'application/octet-stream', ...(i % 2 ? { path: `/workspace/점검자료/${name}` } : {}) }
    await S.q(`insert into pro_messages(thread_id,role,kind,content,created_at) values ($1,'agent','file',$2, now() - interval '30 minutes' + make_interval(secs => $3))`, [id, content, i])
  }
  await S.q(`insert into pro_messages(thread_id,role,kind,content,created_at) values ($1,'agent','text',$2, now() - interval '5 minutes')`,
    [id, { text: '라인2 유압 점검에서 기준보다 낮은 항목이 두 개 있어요. 보고서 초안의 「조치 필요」 칸에 넣었어요.' }])
  ROOM_FILES[id] = n
  return id
}

test.beforeAll(async ({ browser }) => {
  test.setTimeout(420_000)
  fs.mkdirSync(SHOTS, { recursive: true })
  S = await startStack({ tenant: TENANT, apiFrom: PORTS[0], webFrom: PORTS[1], env: {
    PRO_LLM_BASE_URL: `${NOWHERE}/v1`, PRO_LLM_API_KEY: 'fake', PRO_LLM_KEYS: 'off',
    PRO_DEEPAGENTS_URL: NOWHERE, PRO_CONTEXT_ROUTER_URL: '', PRO_COMPLETION_URL: NOWHERE, PRO_JUDGE_URL: NOWHERE, PRO_JUDGE_LLM: '0', PRO_EMBED_URL: '',
    PRO_MEMENTO_URL: NOWHERE, PRO_ONTOLOGY_BOLT_URL: '', PRO_TZ: 'Asia/Seoul',
  } })
  console.log(`[${TENANT}] stack on BFF ${S.apiPort} · web ${S.webPort}${BEFORE ? ' (before this change)' : ''}`)
  GARAM = await S.person(`pro-rt-${TENANT}-a@uengine.org`, '윤가람')
  await S.join(GARAM)
  await S.api(GARAM.token, '/me/lang', { method: 'PUT', body: { lang: 'ko' } })
  ;[MAIN] = await S.api(GARAM.token, '/threads')
  await S.q(`delete from pro_threads where user_id=$1 and kind='project'`, [GARAM.id])
  PRJ = await seedRoom('가나정밀 설비 점검', 12)
  PRJ5 = await seedRoom('가나정밀 교육 준비', 5, { plan: { v: 1, intent: '가나정밀 신입 교육 자료를 준비한다', deliverables: [{ text: '교육안' }], tools: [], constraints: [], decisions: [] } })
  await seedChat(21)
  // (a fresh stack compiles the app the first time: warmed once)
  const w = await open(browser, TAB(1024, 768))
  await w.goto('/chat', { timeout: 300_000 })
  await ta(w).waitFor({ timeout: 300_000 })
  await w.context().close()
})
test.afterAll(async () => {
  if (!S) return
  fs.mkdirSync(path.join(REPO, 'e2e/reports'), { recursive: true })
  fs.writeFileSync(path.join(REPO, 'e2e/reports', `bff-${TENANT}.log`), S.logs.join(''))
  if (GARAM) {
    await S.q('delete from pro_messages where thread_id in (select id from pro_threads where user_id=$1)', [GARAM.id]).catch(() => {})
    await S.q(`delete from pro_threads where user_id=$1 and kind='project'`, [GARAM.id]).catch(() => {})
    await S.q('delete from context_threads where tenant_id=$1 and user_id=$2', [TENANT, GARAM.id]).catch(() => {})
  }
  await S.stop()
})

// ---- the page ----
async function open(browser, opts, { theme = 'light', init = null } = {}) {
  const ctx = await browser.newContext({ ...opts, baseURL: S.web })
  if (init) await ctx.addInitScript(init)
  await ctx.addInitScript(([s, th]) => {
    if (window.top !== window) return
    localStorage.setItem('pgpt-pro-session', s)
    localStorage.setItem('pgpt-pro-theme', th)
    localStorage.setItem('pgl-lang', 'ko')
    localStorage.setItem('pgl-install', JSON.stringify({ never: true }))
    // the room's files newest first unless a test asks for folders
    if (!localStorage.getItem('pgl-artifact-view')) localStorage.setItem('pgl-artifact-view', 'recent')
  }, [JSON.stringify(GARAM.session), theme])
  const p = await ctx.newPage()
  p.errors = []
  p.on('pageerror', (e) => p.errors.push(String(e?.message || e)))
  return p
}
const ta = (p) => p.locator('.col > .foot [data-test="chat-composer"] textarea').first()
const stack = (p) => p.locator('.astack')
const pileBtn = (p) => p.locator('[data-test="pile"]')
const box = (p) => p.locator('[data-test="pile-box"]')
const calm = (p) => p.evaluate(() => Promise.race([
  Promise.all(document.getAnimations().filter((a) => a.effect?.getComputedTiming?.().iterations !== Infinity).map((a) => a.finished.catch(() => {}))),
  new Promise((ok) => setTimeout(ok, 2000)),
]))
const settle = async (p) => { await calm(p); await p.waitForTimeout(350); await p.evaluate(() => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok)))) }
const shot = async (p, name) => { await settle(p); await p.screenshot({ path: path.join(SHOTS, `${PFX}${name}.png`) }) }
const save = (name, data) => fs.writeFileSync(path.join(SHOTS, `${PFX}${name}.json`), `${JSON.stringify(data, null, 2)}\n`)
const app = (p, fn, arg) => p.evaluate(([f, a]) => { const s = document.querySelector('#app').__vue_app__.config.globalProperties.$pinia._s.get('app'); return new Function('app', 'arg', `return (${f})(app, arg)`)(s, a) }, [String(fn), arg])
async function chat(p, to = '/chat') {
  await p.goto(to)
  if (p.viewportSize().width <= 760) await p.locator('.seg button').filter({ hasText: '채팅' }).click()
  await ta(p).waitFor({ timeout: 60_000 })
  await expect(stack(p)).toBeVisible({ timeout: 30_000 })
  await settle(p)
}
async function room(p, id) {
  await p.goto(`/projects/${id}`)
  await ta(p).waitFor({ timeout: 60_000 })
  await expect(stack(p)).toBeVisible({ timeout: 30_000 })
  // (the room's messages come after the page: its files counted on the pile)
  await expect(stack(p).locator('.count')).toHaveText(String(ROOM_FILES[id]), { timeout: 30_000 })
  await settle(p)
}
async function openBox(p) {
  const tap = (await p.evaluate(() => matchMedia('(pointer: coarse)').matches))
  // (the pile bobs — never 「stable」: pressed where it is)
  if (tap) await pileBtn(p).tap({ force: true }); else await pileBtn(p).click({ force: true })
  await expect(box(p)).toBeVisible()
  await settle(p)
}
// what the open box shows: its rect, its tiles inside it, its columns, whether it scrolls, its 「N개 · 모두 공유」 line, its layer
const boxInfo = (p) => p.evaluate(() => {
  const b = document.querySelector('[data-test="pile-box"]')
  if (!b) return null
  const r = b.getBoundingClientRect()
  const tiles = [...b.querySelectorAll('[data-test="pile-item"], [data-test="folder-tile"]')]
  const rects = tiles.map((t) => t.getBoundingClientRect())
  const inside = rects.filter((t) => t.top >= r.top - 0.5 && t.bottom <= r.bottom + 0.5).length
  const cols = new Set(rects.map((t) => Math.round(t.left))).size
  const cap = b.querySelector('[data-test="pile-outputs"]')?.getBoundingClientRect()
  const share = b.querySelector('[data-test="pile-share-all"]')?.getBoundingClientRect()
  const st = document.querySelector('.astack')
  const cs = getComputedStyle(b)
  return { top: Math.round(r.top), bottom: Math.round(r.bottom), left: Math.round(r.left), right: Math.round(r.right), width: Math.round(r.width), height: Math.round(r.height),
    tiles: tiles.length, inside, cols, scrolls: b.scrollHeight > b.clientHeight + 1, scrollH: b.scrollHeight, clientH: b.clientHeight, maxH: cs.maxHeight,
    cap: cap ? { top: Math.round(cap.top), bottom: Math.round(cap.bottom) } : null, share: share ? { x: share.x + share.width / 2, y: share.y + share.height / 2 } : null,
    tall: b.classList.contains('tall'), z: getComputedStyle(st).zIndex, viewH: innerHeight, viewW: innerWidth, dataCols: b.dataset.cols || null }
})
// the top bar's tab pill and each tab
const tabs = (p) => p.evaluate(() => [...document.querySelectorAll('header.top .seg button')].map((t) => { const r = t.getBoundingClientRect(); return { text: t.textContent.trim(), x: r.x + r.width / 2, y: r.y + r.height / 2, left: r.left, right: r.right } }))
const pillRect = (p) => p.evaluate(() => { const r = document.querySelector('header.top .seg').getBoundingClientRect(); return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) } })
const under = (p, x, y) => p.evaluate(([X, Y]) => { const e = document.elementFromPoint(X, Y); return e?.closest('.astack') ? (e.closest('[data-test="pile-box"]') ? 'box' : 'veil') : e?.closest('header.top') ? 'bar' : e?.tagName || null }, [x, y])
// all of them visible without scrolling, up to the top less 8px at most, the bottom where it was
function allShown(i, what) {
  expect(i.scrolls, `${what}: no scroll in the box (${i.scrollH} > ${i.clientH})`).toBe(false)
  expect(i.inside, `${what}: every tile inside the box`).toBe(i.tiles)
  expect(i.top, `${what}: the box's top 8px or more under the screen's`).toBeGreaterThanOrEqual(8)
}

test('F-APT-01 · APT-U-01 태블릿에서 산출물 21개 — 1200×900 · 1024×768 · 녹화한 기기 920×610 · 세로 834×1194: 스크롤 없이 모두, 위 끝 8px 이상, 아래 끝 그대로', async ({ browser }) => {
  await seedChat(21)
  const seen = {}
  for (const [W, H] of [[1200, 900], [1024, 768], RECORDED, [834, 1194]]) {
    const p = await open(browser, TAB(W, H))
    await chat(p)
    const pileTop = await stack(p).evaluate((el) => Math.round(el.getBoundingClientRect().bottom))
    await openBox(p)
    const i = await boxInfo(p)
    // the box's bottom: 92px over the stack's bottom, as before
    i.gapToStack = pileTop - i.bottom
    seen[`${W}x${H}`] = i
    await shot(p, `01-${W}x${H}`)
    if (BEFORE) { save('01-metrics', seen); await p.context().close(); continue }
    allShown(i, `${W}×${H}`)
    expect(i.gapToStack, `${W}×${H}: the box's bottom where it was`).toBe(92)
    expect(i.cols, `${W}×${H}: 4 to 6 columns`).toBeGreaterThanOrEqual(4)
    expect(i.cols).toBeLessThanOrEqual(6)
    expect(i.tall).toBe(true)
    if ((W === 1200 && H === 900) || W === 834) expect(i.cols, `${W}×${H}: four columns as before`).toBe(4)
    // within the chat's room (16px in from its left edge)
    const chatLeft = await p.evaluate(() => Math.round(document.querySelector('.col').getBoundingClientRect().left))
    expect(i.left).toBeGreaterThanOrEqual(chatLeft + 16 - 1)
    expect(p.errors).toEqual([])
    await p.context().close()
  }
  save('01-metrics', seen)
  if (BEFORE) {
    // the code before this change: the box stops at 56% of the screen and scrolls inside (on the recording's device: three rows)
    for (const [k, i] of Object.entries(seen)) expect(i.scrolls, `${k}: before — scrolls inside`).toBe(false)
  }
})

test('F-APT-02 · APT-U-02 30개 — 녹화한 기기 920×610 은 6열 · 위 끝 8px · 넘친 만큼만 스크롤, 끝까지 내려도 「N개 · 모두 공유」 줄이 보이고 눌림 · 1200×900 · 834×1194 는 스크롤 없음', async ({ browser }) => {
  await seedChat(30)
  const p = await open(browser, TAB(...RECORDED))
  await chat(p)
  await openBox(p)
  let i = await boxInfo(p)
  await shot(p, '02-920x610-top')
  if (!BEFORE) {
    expect(i.cols).toBe(6)
    expect(i.top).toBe(8)
    expect(i.scrolls).toBe(true)
  }
  await box(p).evaluate((el) => { el.scrollTop = el.scrollHeight })
  await settle(p)
  i = await boxInfo(p)
  await shot(p, '02-920x610-end')
  save('02-metrics', { recorded: i })
  if (!BEFORE) {
    // the line stuck at the box's top, its band drawn over the tiles going under it
    expect(i.cap.top).toBeGreaterThanOrEqual(i.top - 1)
    expect(i.cap.bottom).toBeLessThanOrEqual(i.top + 48)
    expect(await box(p).evaluate((el) => el.classList.contains('scrolled') && getComputedStyle(el.querySelector('.cap'), '::before').opacity)).toBe('1')
    expect(await under(p, i.share.x, i.share.y)).toBe('box')
    expect(await p.evaluate(([x, y]) => document.elementFromPoint(x, y)?.closest('[data-test="pile-share-all"]') != null, [i.share.x, i.share.y])).toBe(true)
  }
  await p.context().close()
  for (const [W, H] of [[1200, 900], [834, 1194]]) {
    const q = await open(browser, TAB(W, H))
    await chat(q)
    await openBox(q)
    const j = await boxInfo(q)
    await shot(q, `02-${W}x${H}`)
    if (!BEFORE) allShown(j, `${W}×${H} · 30`)
    await q.context().close()
  }
})

test('F-APT-03 5개 — 채팅은 부채꼴 그대로, 프로젝트 방의 상자는 내용 높이만큼(머리줄에 닿지 않음) · 4열', async ({ browser }) => {
  await seedChat(5)
  const p = await open(browser, TAB(1024, 768))
  await chat(p)
  await openBox(p).catch(() => {})
  // the fan: no box, its five tiles risen over the pile
  await expect(box(p)).toHaveCount(0)
  await expect(p.locator('.fan [data-test="pile-item"]')).toHaveCount(5)
  await shot(p, '03-chat-fan')
  await p.keyboard.press('Escape')
  await room(p, PRJ5)
  await openBox(p)
  const i = await boxInfo(p)
  await shot(p, '03-room-5')
  save('03-metrics', { room: i })
  allShown(i, 'room · 5')
  expect(i.cols).toBe(4)
  expect(i.top, 'not up to the top bar').toBeGreaterThan(68)
  await p.context().close()
})

test('F-APT-04 · F-APT-04b 40개의 상자가 머리줄을 덮고, 손가락으로 머리줄을 누르면 상자만 닫힘 · 부채꼴도 · 키보드로 탭을 고르면 그 화면', async ({ browser }) => {
  await seedChat(40)
  const p = await open(browser, TAB(1024, 768))
  await chat(p)
  const pill = await pillRect(p)
  await openBox(p)
  const i = await boxInfo(p)
  await shot(p, '04-covers-bar')
  if (!BEFORE) {
    expect(i.top).toBe(8)
    expect(i.z).toBe('22')
  }
  // the tabs: under the box where it covers them (the box shows there), the rest of the bar still drawn but under the veil
  const ts = await tabs(p)
  const covered = ts.filter((t) => t.x > i.left && t.x < i.right)
  const free = ts.filter((t) => !(t.x > i.left && t.x < i.right))
  save('04-metrics', { box: i, pill, covered: covered.map((t) => t.text), free: free.map((t) => t.text) })
  if (!BEFORE) {
    expect(covered.length, 'the box covers some of the tabs').toBeGreaterThan(0)
    for (const t of covered) expect(await under(p, t.x, t.y), `${t.text}: the box shows there`).toBe('box')
  }
  // a finger on the bar where the box is not: a tab if one is left uncovered, else Home's round button — only the box goes
  const homeBtn = await p.locator('header.top .home').first().boundingBox()
  const target = free.find((t) => t.text === '프로젝트') || free[0] || { text: 'Home', x: homeBtn.x + homeBtn.width / 2, y: homeBtn.y + homeBtn.height / 2 }
  if (!BEFORE) expect(await under(p, target.x, target.y), `${target.text}: the veil takes the press`).toBe('veil')
  const dock = await app(p, (a) => a.dockOpen)
  await p.touchscreen.tap(target.x, target.y)
  await settle(p)
  if (!BEFORE) {
    await expect(box(p)).toHaveCount(0)
    expect(new URL(p.url()).pathname).toBe('/chat')
    expect(await app(p, (a) => a.dockOpen), 'Home as it was').toBe(dock)
    expect(await stack(p).evaluate((el) => getComputedStyle(el).zIndex), 'let down after the box went').toBe('8')
    expect(await pillRect(p), 'the bar where it was').toEqual(pill)
  }
  await shot(p, '04-closed')
  // the bar pressed again: its tab opens
  const proj = (await tabs(p)).find((t) => t.text === '프로젝트')
  await p.touchscreen.tap(proj.x, proj.y)
  await expect(p).toHaveURL(/\/projects/)
  // F-APT-04b: the keyboard — a tab chosen with Enter while the box is open: the box goes and the tab's screen opens
  await chat(p)
  await openBox(p)
  await p.locator('header.top .seg button').filter({ hasText: '프로젝트' }).focus()
  await p.keyboard.press('Enter')
  await expect(p).toHaveURL(/\/projects/)
  await settle(p)
  await expect(box(p)).toHaveCount(0)
  await p.context().close()
  // the fan (5 files): a tab pressed while it is open — only the fan goes
  await seedChat(5)
  const q = await open(browser, TAB(1024, 768))
  await chat(q)
  await openBox(q).catch(() => {})
  await expect(q.locator('.fan [data-test="pile-item"]')).toHaveCount(5)
  const t2 = (await tabs(q)).find((t) => t.text === '프로젝트')
  await q.touchscreen.tap(t2.x, t2.y)
  await settle(q)
  if (!BEFORE) {
    await expect(q.locator('.fan [data-test="pile-item"]')).toHaveCount(0)
    expect(new URL(q.url()).pathname).toBe('/chat')
  }
  await q.context().close()
})

test('F-APT-05 · APT-U-03 열린 채 창 높이 900 → 610 → 900 · 열린 채 파일이 더 오면 다시 계산', async ({ browser }) => {
  await seedChat(21)
  const p = await open(browser, TAB(1200, 900))
  await chat(p)
  await openBox(p)
  const a = await boxInfo(p)
  await p.setViewportSize({ width: 1200, height: 610 })
  await settle(p)
  const b = await boxInfo(p)
  await shot(p, '05-1200x610')
  await p.setViewportSize({ width: 1200, height: 900 })
  await settle(p)
  const c = await boxInfo(p)
  const out = { at900: a, at610: b, back900: c }
  if (!BEFORE) {
    expect(a.cols).toBe(4)
    allShown(b, '1200×610')
    expect(b.cols).toBeGreaterThan(4)
    expect(c.cols).toBe(4)
    allShown(c, 'back to 900')
  }
  await p.context().close()
  // files coming while it is open (1200×900, 21 in four columns): the box stays open, measured again, more columns for 33
  const q = await open(browser, TAB(1200, 900))
  await chat(q)
  await openBox(q)
  const d = await boxInfo(q)
  await app(q, (s, n) => {
    const list = s.messages[s.mainThread.id]
    for (let k = 0; k < n; k++) list.push({ id: `apt-more-${k}`, thread_id: s.mainThread.id, role: 'agent', kind: 'file', content: { name: `추가 점검 사진 ${k + 1}.png`, type: 'image/png' }, created_at: new Date(Date.now() + k * 1000).toISOString() })
  }, 12)
  await settle(q)
  const e = await boxInfo(q)
  await shot(q, '05-more-files')
  Object.assign(out, { before6: d, after6: e })
  save('05-metrics', out)
  if (!BEFORE) {
    expect(d.cols).toBe(4)
    expect(e.tiles).toBe(33)
    expect(e.cols, 'more columns for the files that came').toBeGreaterThan(d.cols)
    allShown(e, '27 files')
  }
  await q.context().close()
})

test('F-APT-06 프로젝트 방(폴더 보기 · 최근 순) · 대화 하나 화면 · PC 1280(Home) · 1600(오른쪽 목록) · 채팅 위의 Home 은 더미를 누르면 먼저 닫힘', async ({ browser }) => {
  const out = {}
  // the project's room, 12 files — newest first, then as folders
  const p = await open(browser, TAB(1024, 768))
  await room(p, PRJ)
  await openBox(p)
  out.recent = await boxInfo(p)
  await expect(box(p).locator('[data-test="pile-plan"]')).toBeVisible()
  await shot(p, '06-room-recent')
  if (!BEFORE) {
    const i = out.recent
    if (i.scrolls) { expect(i.top).toBe(8); expect(i.cap.top).toBeGreaterThanOrEqual(i.top - 1) } else allShown(i, 'room · recent')
    // the principles · milestones · people over the files, as before
    const order = await box(p).evaluate((b) => ['[data-test="pile-plan"]', '[data-test="pile-outputs"]', '[data-test="pile-cells"]'].map((s) => Math.round(b.querySelector(s).getBoundingClientRect().top)))
    expect(order[0]).toBeLessThan(order[1])
    expect(order[1]).toBeLessThan(order[2])
  }
  await box(p).locator('[data-test="artifact-view-toggle"]').click()
  await settle(p)
  out.folders = await boxInfo(p)
  await expect(box(p).locator('[data-test="folder-view"]')).toBeVisible()
  await shot(p, '06-room-folders')
  if (!BEFORE && !out.folders.scrolls) allShown(out.folders, 'room · folders')
  await p.context().close()
  // one conversation of the chat (/chat/c/:cid): its 21 files
  await seedChat(21, { conv: 'rt-apt-check' })
  const q = await open(browser, TAB(1024, 768))
  await chat(q, '/chat/c/rt-apt-check')
  await openBox(q)
  out.conv = await boxInfo(q)
  await expect(box(q).locator('[data-test="pile-outputs"]')).toContainText('이 대화의 산출물 21개')
  await shot(q, '06-conv')
  if (!BEFORE) allShown(out.conv, 'conversation')
  await q.context().close()
  // PC 1280 (Home beside: the pile beside the composer) — 21 in the chat
  await seedChat(21)
  const r = await open(browser, PC(1280, 800))
  await chat(r)
  expect(await stack(r).getAttribute('data-place')).toBe('beside')
  await openBox(r)
  out.pc1280 = await boxInfo(r)
  await shot(r, '06-pc1280')
  if (!BEFORE) allShown(out.pc1280, 'PC 1280')
  // 1600: the list in the right column — no pile
  await r.setViewportSize({ width: 1600, height: 900 })
  await settle(r)
  await expect(r.getByTestId('artifact-list')).toBeVisible()
  await expect(stack(r)).toHaveCount(0)
  await shot(r, '06-pc1600-list')
  await r.context().close()
  // a tablet between a phone and a wide page (the recording's 920): Home laid over the chat — pressing the pile puts it away first
  const t = await open(browser, TAB(...RECORDED))
  await chat(t)
  await t.locator('header.top .home').first().tap()
  await expect(t.locator('.content > .over')).toHaveCount(1)
  await pileBtn(t).tap({ force: true })
  await settle(t)
  await expect(t.locator('.content > .over')).toHaveCount(0)
  await expect(box(t)).toBeVisible()
  await shot(t, '06-home-over-then-box')
  await t.context().close()
  save('06-metrics', out)
})

test('F-APT-07 밤 테마(40개, 끝까지 내림) · 휴대폰 390 그대로', async ({ browser }) => {
  await seedChat(40)
  const p = await open(browser, TAB(1024, 768), { theme: 'dark' })
  await chat(p)
  await openBox(p)
  await shot(p, '07-dark-top')
  await box(p).evaluate((el) => { el.scrollTop = el.scrollHeight })
  await settle(p)
  const i = await boxInfo(p)
  await shot(p, '07-dark-end')
  const colors = await box(p).evaluate((b) => ({ cap: getComputedStyle(b.querySelector('.cap')).color, name: getComputedStyle(b.querySelector('.cell small')).color }))
  if (!BEFORE) {
    expect(i.scrolls).toBe(true)
    expect(i.cap.top).toBeGreaterThanOrEqual(i.top - 1)
    expect(colors.name).toBe('rgb(245, 245, 247)')
  }
  await p.context().close()
  // the phone: the box as it was — 358px wide, four columns, under the top bar, its tabs go where they go
  await seedChat(21)
  const q = await open(browser, PHONE)
  await chat(q)
  await openBox(q)
  const j = await boxInfo(q)
  const want = await q.evaluate(() => { const b = parseFloat(getComputedStyle(document.querySelector('.astack')).getPropertyValue('--pile-bottom')); return `${Math.round(Math.min(innerHeight * 0.56, innerHeight - b - 156) * 100) / 100}px` })
  save('07-metrics', { dark: i, darkColors: colors, phone: j, phoneMaxH: want })
  await shot(q, '07-phone')
  expect(j.tall).toBe(false)
  expect(j.width).toBe(358)
  expect(j.cols).toBe(4)
  expect(j.z).toBe('8')
  expect(parseFloat(j.maxH)).toBeCloseTo(parseFloat(want), 0)
  expect(j.top).toBeGreaterThanOrEqual(60)
  await q.locator('.seg button').filter({ hasText: '프로젝트' }).tap()
  await expect(q).toHaveURL(/\/projects/)
  await q.context().close()
})

test('F-APT-08 프로젝트 원칙을 읽는 화면도 위로 — 머리 · 「고치기 · 바뀐 기록」 그대로, 본문만 스크롤, 같은 폭으로 돌아옴', async ({ browser }) => {
  const p = await open(browser, TAB(1024, 768))
  await room(p, PRJ)
  await openBox(p)
  const files = await boxInfo(p)
  await box(p).locator('[data-test="pile-plan"]').tap()
  await expect(box(p)).toHaveAttribute('data-view', 'plan')
  await settle(p)
  const plan = await box(p).evaluate((b) => {
    const r = b.getBoundingClientRect(), body = b.querySelector('.pbody'), back = b.querySelector('[data-test="pile-plan-back"]').getBoundingClientRect(), edit = b.querySelector('[data-test="pile-plan-edit"]').getBoundingClientRect()
    return { top: Math.round(r.top), height: Math.round(r.height), width: Math.round(r.width), bodyScrolls: body.scrollHeight > body.clientHeight + 1, backIn: back.top >= r.top && back.bottom <= r.bottom, editIn: edit.top >= r.top && edit.bottom <= r.bottom }
  })
  await shot(p, '08-plan')
  await box(p).locator('.pbody').evaluate((el) => { el.scrollTop = el.scrollHeight })
  await shot(p, '08-plan-end')
  await box(p).locator('[data-test="pile-plan-back"]').tap()
  await settle(p)
  const again = await boxInfo(p)
  save('08-metrics', { files, plan, again })
  if (!BEFORE) {
    expect(plan.height, 'over 60% of the screen (before: at most 60%)').toBeGreaterThan(768 * 0.6)
    expect(plan.top).toBeGreaterThanOrEqual(8)
    expect(plan.backIn && plan.editIn).toBe(true)
    expect(plan.width).toBe(files.width)
    expect(again.width).toBe(files.width)
  }
  await p.context().close()
})

test('F-APT-09 설치한 앱 · 데스크톱 앱의 창 단추 — 걸치면 그 아래 8px · 「모두 공유」가 눌림 · 끌기 영역 아님, 왼쪽에만 있으면 맨 위까지, stack 꼴', async ({ browser }) => {
  await seedChat(40)
  // the installed app with Chrome's title bar hidden: its buttons on the right, 138px wide and 33px high (as src/appWindow.js marks them)
  const mark = ([c, v]) => {
    const put = () => { const el = document.documentElement; el.classList.add(...c); for (const [k, x] of Object.entries(v)) el.style.setProperty(k, x) }
    if (document.documentElement) put(); else document.addEventListener('DOMContentLoaded', put)
  }
  const cases = [
    ['wco-right', ['pgl-wco', 'pgl-wco-r'], { '--pgl-tb-left': '0px', '--pgl-tb-right': '138px', '--pgl-tb-h': '33px' }],
    ['desktop-left', ['pgl-desktop', 'pgl-os-darwin'], { '--pgl-tb-left': '78px', '--pgl-tb-right': '0px' }],
    ['wco-stack', ['pgl-wco', 'pgl-wco-stack'], { '--pgl-tb-left': '0px', '--pgl-tb-right': '0px', '--pgl-tb-h': '33px' }],
  ]
  const out = {}
  for (const [name, c, v] of cases) {
    const p = await open(browser, PC(1024, 768), { init: `(${mark.toString()})(${JSON.stringify([c, v])})` })
    await chat(p)
    await openBox(p)
    const i = await boxInfo(p)
    const region = await p.evaluate(() => { const s = getComputedStyle(document.querySelector('.astack .scrim')); return s.getPropertyValue('-webkit-app-region') || s.getPropertyValue('app-region') })
    const colTop = await p.evaluate(() => Math.round(document.querySelector('.col').getBoundingClientRect().top))
    out[name] = { ...i, region, colTop }
    await shot(p, `09-${name}`)
    if (!BEFORE) {
      if (name === 'wco-right') {
        expect(i.right, 'the box reaches across the buttons').toBeGreaterThan(1024 - 138)
        expect(i.top).toBe(33 + 8)
        expect(await p.evaluate(([x, y]) => document.elementFromPoint(x, y)?.closest('[data-test="pile-share-all"]') != null, [i.share.x, i.share.y])).toBe(true)
        expect(region).toBe('no-drag')
      } else if (name === 'desktop-left') {
        expect(i.top).toBe(8)
      } else {
        expect(colTop).toBe(33)
        expect(i.top).toBe(33 + 8)
      }
    }
    await p.context().close()
  }
  save('09-metrics', out)
})

test('F-APT-10 휴대폰을 옆으로 든 844×390 은 그대로 — 머리줄 아래 · 4열 · 탭은 그 화면으로 · 원칙 읽기 F-SPL-07', async ({ browser }) => {
  await seedChat(21)
  const p = await open(browser, SIDEWAYS, { theme: 'dark' })
  await chat(p)
  await openBox(p)
  const i = await boxInfo(p)
  await shot(p, '10-sideways-chat')
  const ts = await tabs(p)
  const proj = ts.find((t) => t.text === '프로젝트')
  expect(i.tall).toBe(false)
  expect(i.cols).toBe(4)
  expect(i.z).toBe('8')
  expect(i.top).toBeGreaterThanOrEqual(60)
  await p.touchscreen.tap(proj.x, proj.y)
  await expect(p).toHaveURL(/\/projects/)
  await room(p, PRJ)
  await openBox(p)
  await box(p).locator('[data-test="pile-plan"]').tap()
  await settle(p)
  const plan = await box(p).evaluate((b) => {
    const H = innerHeight, r = b.getBoundingClientRect(), back = b.querySelector('[data-test="pile-plan-back"]').getBoundingClientRect(), edit = b.querySelector('[data-test="pile-plan-edit"]').getBoundingClientRect()
    return { top: Math.round(r.top), bottom: Math.round(r.bottom), backIn: back.top >= 0 && back.bottom <= H, editIn: edit.top >= 0 && edit.bottom <= H }
  })
  save('10-metrics', { chat: i, plan })
  await shot(p, '10-sideways-plan')
  expect(plan.top).toBeGreaterThanOrEqual(60)
  expect(plan.backIn && plan.editIn).toBe(true)
  await p.context().close()
})
