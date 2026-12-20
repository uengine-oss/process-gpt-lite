// 재생 중인 미디어가 다른 메뉴로 가도 창 안의 창(미니 플레이어)으로 이어 재생 (change media-mini-player-across-menus — 2026-12-20 PO, Lite
// 태블릿의 프로젝트 대화방에서 NotebookLM 오디오 개요를 16:01 / 29:27 까지 듣던 중: 「다른 메뉴에 들어가도 플레이하던 미디어는 창안의창으로
// 유지해 플레이해준다」). 지어낸 사람 · 회사: 윤가람, 가나정밀.
//   F-MINI-01 PC 1280 밝은: 프로젝트 대화방에서 오디오 재생 → 「지식」 · 「팀」 → 계속 재생(currentTime 이 늘고 멈춘 적 없음) · 막대형 미니
//             플레이어(제목 · 재생/멈춤 · 진행 막대 · 닫기 · 「원래 자리로」), 가릴 것(메뉴)을 가리지 않음 → 「원래 자리로」 → 그 대화방 그 메시지,
//             그 자리 플레이어가 같은 요소로 이어 재생(위치 그대로, 한 번도 멈추지 않음) · 미니 플레이어는 들어감
//   F-MINI-02 PC 1280 밤: 영상 → 「지식」 → 작은 영상 창(그림이 나옴 · 화면 속 화면 단추는 브라우저가 지원할 때) → 「원래 자리로」 → 그 자리에서
//             이어 재생 → 오디오를 재생하면 영상은 멈춤(하나만) → 「채팅」의 다른 소리를 재생하면 미니 플레이어가 그것으로 바뀜 → 입력 줄 위로
//             끌어다 놓으면 입력 줄을 비켜 앉음 → ✕ 로 닫으면 멈추고 사라짐
//   F-MINI-03 휴대폰 390 밝은 · 밤: 프로젝트 대화방 오디오 → 「지식」 → 막대가 화면 안(옆으로 넘치지 않음) → 「채팅」에서 입력 줄 · 메뉴를 가리지
//             않음 → 「원래 자리로」
//   F-MINI-04 태블릿 1180 × 820(요청의 화면 — 손가락): 프로젝트 대화방 오디오 → 「지식」 · 「채팅」 → 입력 줄 · 산출물 · 메뉴를 가리지 않음
//   F-MINI-05 팀 메신저 대화방(정하윤이 보낸 녹음): 재생 → 메신저를 닫아도 미니 플레이어(장소는 그 대화방) → 「원래 자리로」 → 메신저가 그
//             대화방을 열고 그 자리 플레이어가 같은 요소로 이어 재생
// 사진은 이 change 폴더의 e2e/ 에. 자기 스택(lib/localStack.js — 회사 minipl-ui 의 BFF + Vite, 빈 포트)을 띄우고 지운다. 모델 · 공용 서비스는
// 부르지 않는다. 소리 · 영상은 ffmpeg 로 만든 진짜 파일(소리 29분 27초 — 요청 화면의 길이).
//   cd e2e && npx playwright test --project=feature tests/feature/media-mini-player.spec.js
import { test, expect } from '@playwright/test'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import { startStack, REPO, SERVER } from '../../lib/localStack.js'

test.describe.configure({ mode: 'serial' })
const SHOTS = path.join(REPO, 'openspec/changes/mini-player-lockscreen-title-only/e2e')
const DESK = { viewport: { width: 1280, height: 720 }, locale: 'ko-KR' }
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'ko-KR' }
const TABLET = { viewport: { width: 1180, height: 820 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true, locale: 'ko-KR' }
const NOWHERE = 'http://127.0.0.1:9'
const TENANT = 'minipl-ui'
const PROJECT = '가나정밀 온톨로지 학습'
// what the request's screen showed: an audio overview a NotebookLM task brought back, 29:27 long; a demo video; another sound in the chat
const AUD = { name: '온톨로지 학습 01 · RDF와 Linked Data · 오디오 개요.m4a', type: 'audio/mp4' }
const VID = { name: '설비 점검 시연.mp4', type: 'video/mp4' }
const AUD2 = { name: '주간 회의 녹음.m4a', type: 'audio/mp4' }
const AUD3 = { name: '현장 인터뷰 녹음.m4a', type: 'audio/mp4' }

function media(kind, secs) {
  const out = path.join(os.tmpdir(), `rt-mini-${process.pid}-${Date.now()}.${kind}`)
  const args = {
    m4a: ['-f', 'lavfi', '-i', `sine=frequency=330:duration=${secs}`, '-ac', '1', '-ar', '16000', '-c:a', 'aac', '-b:a', '12k', out],
    mp4: ['-f', 'lavfi', '-i', `testsrc=size=320x180:rate=10:duration=${secs}`, '-f', 'lavfi', '-i', `sine=frequency=550:duration=${secs}`, '-c:v', 'libx264', '-preset', 'veryfast',
      '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '24k', '-shortest', '-movflags', '+faststart', out],
  }[kind]
  execFileSync('ffmpeg', ['-v', 'error', '-y', ...args])
  const b = fs.readFileSync(out); fs.rmSync(out, { force: true }); return b
}

let S, GARAM, HAYUN, MAIN, PRJ, ROOM
const ids = {}
async function rawPost(token, p, buf, headers) {
  const r = await fetch(`http://127.0.0.1:${S.apiPort}/api${p}`, { method: 'POST', body: buf, headers: { Authorization: `Bearer ${token}`, ...headers } })
  const t = await r.text()
  if (!r.ok) throw new Error(`POST ${p} → ${r.status} ${t.slice(0, 200)}`)
  return JSON.parse(t)
}
// a file card the work left in a conversation (as a browser task's download is): its message id
async function fileCard(threadId, f, ago, extra = {}) {
  const a = await rawPost(GARAM.token, '/attachments', f.buf, { 'Content-Type': f.type, 'X-File-Name': encodeURIComponent(f.name) })
  const [{ id }] = await S.q(`insert into pro_messages(thread_id, role, kind, content, created_at) values ($1, 'agent', 'file', $2, now() - make_interval(mins => $3)) returning id`,
    [threadId, { name: a.name, url: a.url, type: f.type, ...extra }, ago])
  return id
}
const say = (threadId, role, text, ago) => S.q(`insert into pro_messages(thread_id, role, kind, content, created_at) values ($1, $2, 'text', $3, now() - make_interval(mins => $4))`, [threadId, role, { text }, ago])

async function cleanData() {
  if (!GARAM) return
  const { admin } = await import(path.join(SERVER, 'lib/supa.js'))
  const urls = await S.q(`select content->>'url' as url from pro_messages m join pro_threads t on t.id=m.thread_id where t.user_id=$1 and m.kind='file'`, [GARAM.id]).catch(() => [])
  const keys = urls.map(({ url }) => /\/object\/public\/files\/(.+)$/.exec(url || '')?.[1]).filter(Boolean).map(decodeURIComponent)
  if (keys.length) await admin.storage.from('files').remove([...new Set(keys)]).catch(() => {})
  await S.q('delete from pro_messages where thread_id in (select id from pro_threads where user_id=$1)', [GARAM.id]).catch(() => {})
  await S.q(`delete from pro_threads where user_id=$1 and kind <> 'chat'`, [GARAM.id]).catch(() => {})
  await S.q('delete from notifications where user_id::text = $1', [String(GARAM.id)]).catch(() => {})
  // the messenger's room, its messages and shares (this test's company only), and what was uploaded for it
  const objs = await admin.storage.from('files').list(`artifacts/${TENANT}/objects`, { limit: 1000 }).catch(() => ({ data: [] }))
  if (objs.data?.length) await admin.storage.from('files').remove(objs.data.map((o) => `artifacts/${TENANT}/objects/${o.name}`)).catch(() => {})
  for (const sql of ['delete from pro_shares where tenant_id=$1', 'delete from chats where tenant_id=$1',
    'delete from pro_chat_reads where room_id in (select id from chat_rooms where tenant_id=$1)', 'delete from chat_rooms where tenant_id=$1']) await S.q(sql, [TENANT]).catch(() => {})
  if (HAYUN) await S.q('delete from notifications where user_id::text = $1', [String(HAYUN.id)]).catch(() => {})
}

test.beforeAll(async ({ browser }) => {
  test.setTimeout(420_000)
  fs.mkdirSync(SHOTS, { recursive: true })
  AUD.buf = media('m4a', 1767)
  VID.buf = media('mp4', 90)
  AUD2.buf = media('m4a', 240)
  S = await startStack({ tenant: TENANT, apiFrom: Number(process.env.RT_API_FROM) || 8960, webFrom: Number(process.env.RT_WEB_FROM) || 5360, env: {
    PRO_LLM_BASE_URL: `${NOWHERE}/v1`, PRO_LLM_API_KEY: 'fake', PRO_LLM_KEYS: 'off', PRO_DEEPAGENTS_URL: NOWHERE, PRO_CONTEXT_ROUTER_URL: '', PRO_COMPLETION_URL: NOWHERE,
    PRO_JUDGE_URL: NOWHERE, PRO_JUDGE_LLM: '0', PRO_EMBED_URL: '', PRO_MEMENTO_URL: NOWHERE, PRO_ONTOLOGY_BOLT_URL: '', PRO_TZ: 'Asia/Seoul' } })
  console.log(`[${TENANT}] stack on BFF ${S.apiPort} · web ${S.webPort}`)
  GARAM = await S.person(`pro-rt-${TENANT}-a@uengine.org`, '윤가람')
  HAYUN = await S.person(`pro-rt-${TENANT}-b@uengine.org`, '정하윤')
  for (const x of [GARAM, HAYUN]) { await S.join(x); await S.api(x.token, '/me/lang', { method: 'PUT', body: { lang: 'ko' } }); await S.api(x.token, '/team') }
  await cleanData()
  ;[MAIN] = await S.api(GARAM.token, '/threads')
  // the project's room of the request: the request, the audio overview a NotebookLM task brought back, a demo video, the agent's answer
  ;[{ id: PRJ }] = await S.q(`insert into pro_threads(user_id, kind, title) values ($1, 'project', $2) returning id`, [GARAM.id, PROJECT])
  await say(PRJ, 'user', '온톨로지 학습 노트북을 만들고 오디오 개요도 받아 줘', 50)
  ids.aud = await fileCard(PRJ, AUD, 40, { fromTask: { title: '온톨로지 학습 노트북 생성', by: 'agent' } })
  ids.vid = await fileCard(PRJ, VID, 35)
  await say(PRJ, 'agent', 'NotebookLM 에 「온톨로지 학습 01 · RDF와 Linked Data」 노트북을 만들고 오디오 개요와 시연 영상을 받아 왔어요.', 30)
  // another sound in the main chat (the one started there replaces the mini player)
  await say(MAIN.id, 'user', '주간 회의 녹음 올려 줘', 20)
  ids.aud2 = await fileCard(MAIN.id, AUD2, 19)
  // 정하윤 → 윤가람 in the messenger: a recording (as the messenger sends a file)
  AUD3.buf = media('m4a', 300)
  ROOM = (await S.api(HAYUN.token, '/team/threads', { method: 'POST', body: { members: [GARAM.id] } })).id
  const up = await rawPost(HAYUN.token, '/team/uploads', AUD3.buf, { 'Content-Type': 'application/octet-stream', 'X-File-Name': encodeURIComponent(AUD3.name), 'X-File-Type': AUD3.type })
  await S.api(HAYUN.token, `/team/threads/${ROOM}/messages`, { method: 'POST', body: { text: '현장 인터뷰 녹음이에요', artifactIds: [up.id] } })
  // (a fresh stack compiles the app the first time: warmed once)
  const w = await open(browser, DESK)
  await w.goto('/chat', { timeout: 300_000 })
  await w.locator('[data-test="chat-composer"]').first().waitFor({ timeout: 300_000 })
  await w.context().close()
})
test.afterAll(async () => {
  if (!S) return
  await cleanData().catch(() => {})
  const { PGPT_ROOT } = await import(path.join(SERVER, 'lib/paths.js'))
  fs.rmSync(path.join(PGPT_ROOT, 'services', 'deepagents', 'workspace', TENANT), { recursive: true, force: true })
  await S.stop()
})

async function open(browser, opts, { theme = 'light' } = {}) {
  const ctx = await browser.newContext({ ...opts, baseURL: S.web })
  await ctx.addInitScript(([s, th]) => {
    if (window.top !== window) return
    localStorage.setItem('pgpt-pro-session', s)
    localStorage.setItem('pgpt-pro-theme', th)
    try { localStorage.removeItem('pgl-mini-at') } catch { /* none */ }
  }, [JSON.stringify(GARAM.session), theme])
  const p = await ctx.newPage()
  p.errors = []
  p.on('pageerror', (e) => p.errors.push(String(e?.message || e)))
  return p
}
const shot = async (p, name) => { await p.waitForTimeout(400); await p.screenshot({ path: path.join(SHOTS, `${name}.png`) }) }
const card = (p, f) => p.locator('.row.k-file').filter({ has: p.locator(`[data-test="file-card"][data-file="${f.name}"]`) }).last()
const inPlace = (p, f) => card(p, f).locator('[data-test="media-host"] audio, [data-test="media-host"] video')
const mini = (p) => p.locator('[data-test="mini-player"]')
const mt = (p, id) => mini(p).locator(`[data-test="${id}"]`)
const tab = (p, id) => p.locator(`.seg button[data-tab="${id}"]`)
// the element's state, wherever it is now (found by the mark put on it before leaving — the same element, not a new one)
const state = (p, mark) => p.evaluate((m) => {
  const el = document.querySelector(`[data-mark="${m}"]`)
  return el ? { t: el.currentTime, paused: el.paused, inMini: !!el.closest('[data-test="mini-player"]'), inPlace: !!el.closest('[data-test="media-host"]'), pauses: el.__pauses || 0 } : null
}, mark)
// play the in-place player as a person does (its ▶ — the left of the browser's controls), and mark the element, counting its pauses
async function play(p, f, mark) {
  const el = inPlace(p, f)
  await el.scrollIntoViewIfNeeded()
  await el.evaluate((e, m) => { e.dataset.mark = m; e.__pauses = 0; e.addEventListener('pause', () => { e.__pauses++ }) }, mark)
  const b = await el.boundingBox()
  await p.mouse.click(b.x + (f === VID ? b.width / 2 : 26), b.y + b.height / 2)
  // (a video's middle starts it on some builds, not on others: its own play() after the person's press)
  await p.waitForTimeout(600)
  if (await el.evaluate((e) => e.paused)) await el.evaluate((e) => e.play())
  await expect.poll(() => el.evaluate((e) => (!e.paused ? e.currentTime : 0)), { timeout: 15000 }).toBeGreaterThan(0.3)
  await el.evaluate((e) => { e.__pauses = 0 })
}
const later = async (p, mark, t0, by = 0.8) => expect.poll(async () => (await state(p, mark))?.t || 0, { timeout: 10000 }).toBeGreaterThan(t0 + by)
// the mini player: on the screen, over nothing that must stay clear (the menu, the composer's row, the pile, the messenger's composer)
async function clearOfAll(p) {
  const r = await p.evaluate(() => {
    const m = document.querySelector('[data-test="mini-player"]').getBoundingClientRect()
    const hit = [...document.querySelectorAll('[data-keep-clear]')].map((e) => ({ e, r: e.getBoundingClientRect() }))
      .filter(({ r }) => r.width > 0 && r.height > 0 && r.bottom > 0 && r.top < innerHeight)
      .filter(({ r }) => m.left < r.right && m.right > r.left && m.top < r.bottom && m.bottom > r.top)
      .map(({ e }) => e.className || e.tagName)
    return { m: { x: m.left, y: m.top, w: m.width, h: m.height }, hit, vw: innerWidth, vh: innerHeight, sw: document.documentElement.scrollWidth,
      clears: [...document.querySelectorAll('[data-keep-clear]')].filter((e) => e.getBoundingClientRect().width > 0).map((e) => e.className || e.tagName) }
  })
  expect(r.hit, `covers ${r.hit.join(', ')}`).toEqual([])
  expect(r.m.x).toBeGreaterThanOrEqual(0)
  expect(r.m.y).toBeGreaterThanOrEqual(0)
  expect(r.m.x + r.m.w).toBeLessThanOrEqual(r.vw + 0.5)
  expect(r.m.y + r.m.h).toBeLessThanOrEqual(r.vh + 0.5)
  expect(r.sw).toBeLessThanOrEqual(r.vw + 1)
  return r
}
const openProject = async (p) => {
  await p.goto(`/projects/${PRJ}`)
  await expect(card(p, AUD)).toBeVisible({ timeout: 30000 })
}
// in the app (no page load — that would end everything playing): 「프로젝트」, then the project in the list
async function toProject(p) {
  await tab(p, 'project').click()
  await p.locator(`[data-project="${PRJ}"]`).first().click()
  await expect(card(p, AUD)).toBeVisible({ timeout: 30000 })
}

test('F-MINI-01 PC 1280: 프로젝트 대화방의 오디오가 「지식」 · 「팀」 에서도 미니 플레이어로 이어 재생, 「원래 자리로」 → 그 자리에서 같은 위치로', async ({ browser }) => {
  const p = await open(browser, DESK)
  await openProject(p)
  await expect(card(p, AUD).getByTestId('file-from-task')).toContainText('온톨로지 학습 노트북 생성')
  await expect(mini(p)).toBeHidden()
  await play(p, AUD, 'aud')
  // (where the request's screen was: 16:01 of 29:27)
  await inPlace(p, AUD).evaluate((e) => { e.currentTime = 961 })
  await expect(mini(p)).toBeHidden()
  await shot(p, 'mini01-1-room-playing')

  // 「지식」: the sound goes on, in the mini player — the same element, never paused
  const t0 = (await state(p, 'aud')).t
  await tab(p, 'folders').click()
  await expect(p).toHaveURL(/\/folders/)
  await expect(mini(p)).toBeVisible()
  await expect(mini(p)).toHaveAttribute('data-kind', 'audio')
  await expect(mt(p, 'mini-name')).toHaveText(AUD.name)
  await expect(mini(p)).toContainText(PROJECT)
  // 잠금 화면 · 알림(미디어 세션)에는 파일 이름만 — 프로젝트 · 대화방 이름은 없다(change mini-player-lockscreen-title-only)
  const meta = await p.evaluate(() => { const m = navigator.mediaSession?.metadata; return m ? { title: m.title, artist: m.artist, album: m.album } : null })
  expect(meta?.title).toBe(AUD.name)
  expect(JSON.stringify(meta)).not.toContain(PROJECT)
  expect(meta?.album).toBe('')
  for (const id of ['mini-toggle', 'mini-seek', 'mini-back', 'mini-close']) await expect(mt(p, id)).toBeVisible()
  await expect(mt(p, 'mini-back')).toHaveText('원래 자리로')
  await expect(mt(p, 'mini-toggle')).toHaveAttribute('aria-label', '일시 정지')
  await later(p, 'aud', t0)
  let s = await state(p, 'aud')
  expect(s.inMini).toBe(true)
  expect(s.paused).toBe(false)
  expect(s.pauses).toBe(0)
  await expect(mt(p, 'mini-time')).toContainText('/ 29:27')
  await expect(mt(p, 'mini-time')).toContainText('16:0')
  await clearOfAll(p)
  await shot(p, 'mini01-2-knowledge')

  // 「팀」: still on
  await tab(p, 'team').click()
  await expect(p).toHaveURL(/\/team-activity/)
  await later(p, 'aud', s.t)
  s = await state(p, 'aud')
  expect(s.paused).toBe(false)
  expect(s.pauses).toBe(0)
  await expect(mini(p)).toBeVisible()
  await clearOfAll(p)
  await shot(p, 'mini01-3-team')

  // 「원래 자리로」: the room, at that message; its own player has the same element, at the same place, still playing
  const before = (await state(p, 'aud')).t
  await mt(p, 'mini-back').click()
  await expect(p).toHaveURL(new RegExp(`/projects/${PRJ}\\?m=${ids.aud}`))
  await expect(mini(p)).toBeHidden()
  await expect.poll(async () => (await state(p, 'aud'))?.inPlace, { timeout: 15000 }).toBe(true)
  s = await state(p, 'aud')
  expect(s.t).toBeGreaterThanOrEqual(before)
  expect(s.paused).toBe(false)
  expect(s.pauses).toBe(0)
  await expect(inPlace(p, AUD)).toHaveAttribute('data-mark', 'aud')
  await expect(inPlace(p, AUD)).toHaveAttribute('controls', '')
  await later(p, 'aud', s.t, 0.5)
  await expect(card(p, AUD)).toBeInViewport()
  await shot(p, 'mini01-4-back-in-room')
  // paused in place and left: no mini player — its place is kept for the next time
  await inPlace(p, AUD).evaluate((e) => e.pause())
  const kept = (await state(p, 'aud')).t
  await tab(p, 'folders').click()
  await expect(p).toHaveURL(/\/folders/)
  await p.waitForTimeout(600)
  await expect(mini(p)).toBeHidden()
  await toProject(p)
  const fresh = inPlace(p, AUD)
  await fresh.evaluate((e) => e.play())
  await expect.poll(() => fresh.evaluate((e) => e.currentTime), { timeout: 15000 }).toBeGreaterThan(kept - 1)
  await fresh.evaluate((e) => e.pause())
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-MINI-02 PC 1280 밤: 영상은 작은 창으로 · 하나만 재생 · 새 미디어가 미니 플레이어를 바꿈 · 끌어 놓으면 입력 줄을 비켜 앉음 · ✕', async ({ browser }) => {
  const p = await open(browser, DESK, { theme: 'dark' })
  await openProject(p)
  await play(p, VID, 'vid')
  const t0 = (await state(p, 'vid')).t
  await tab(p, 'folders').click()
  await expect(p).toHaveURL(/\/folders/)
  await expect(mini(p)).toBeVisible()
  await expect(mini(p)).toHaveAttribute('data-kind', 'video')
  // the picture shows in the window, playing
  const v = mini(p).locator('[data-test="mini-video"] video')
  await expect(v).toBeVisible()
  const vb = await v.boundingBox()
  expect(vb.width).toBeGreaterThan(200)
  expect(vb.height).toBeGreaterThan(100)
  await later(p, 'vid', t0)
  expect((await state(p, 'vid')).pauses).toBe(0)
  await expect.poll(() => v.evaluate((e) => e.videoWidth)).toBe(320)
  // the system's picture-in-picture: offered where the browser has it
  const pipOk = await p.evaluate(() => !!document.pictureInPictureEnabled)
  if (pipOk) await expect(mt(p, 'mini-pip')).toBeVisible()
  else await expect(mt(p, 'mini-pip')).toHaveCount(0)
  await clearOfAll(p)
  await shot(p, 'mini02-1-video-window-dark')

  // back: the video goes on in its place; then the sound started — the video stops (one at a time)
  await mt(p, 'mini-back').click()
  await expect(p).toHaveURL(new RegExp(`\\?m=${ids.vid}`))
  await expect.poll(async () => (await state(p, 'vid'))?.inPlace, { timeout: 15000 }).toBe(true)
  expect((await state(p, 'vid')).paused).toBe(false)
  await play(p, AUD, 'aud')
  await expect.poll(async () => (await state(p, 'vid')).paused).toBe(true)

  // the chat's own sound started: the mini player becomes that one, the project's is let go
  await tab(p, 'folders').click()
  await expect(mini(p)).toHaveAttribute('data-kind', 'audio')
  await expect(mt(p, 'mini-name')).toHaveText(AUD.name)
  await tab(p, 'chat').click()
  await expect(card(p, AUD2)).toBeVisible({ timeout: 30000 })
  await expect(mini(p)).toBeVisible()
  await clearOfAll(p)
  await shot(p, 'mini02-2-chat-with-mini-dark')
  await play(p, AUD2, 'aud2')
  await expect(mini(p)).toBeHidden()
  expect(await state(p, 'aud')).toBeNull()
  await tab(p, 'team').click()
  await expect(mini(p)).toBeVisible()
  await expect(mt(p, 'mini-name')).toHaveText(AUD2.name)
  await expect(mini(p)).toContainText('채팅')

  // dragged onto the composer's row (「새 프로젝트」's — this sound's own chat would take it back): it settles clear of it, the spot kept
  await tab(p, 'project').click()
  await expect(p).toHaveURL(/\/projects$/)
  const comp = p.locator('[data-test="chat-composer"]').first()
  await expect(comp).toBeVisible({ timeout: 20000 })
  await expect(mini(p)).toBeVisible()
  await p.waitForTimeout(800)
  await clearOfAll(p)
  const box = await mini(p).boundingBox()
  const cb = await comp.boundingBox()
  await p.mouse.move(box.x + box.width / 2, box.y + 12)
  await p.mouse.down()
  await p.mouse.move(cb.x + cb.width / 2, cb.y + cb.height / 2, { steps: 10 })
  await p.mouse.up()
  await p.waitForTimeout(500)
  const after = await clearOfAll(p)
  expect(Math.abs(after.m.y - box.y) + Math.abs(after.m.x - box.x)).toBeGreaterThan(20)
  expect(await p.evaluate(() => localStorage.getItem('pgl-mini-at'))).toContain('audio')
  await shot(p, 'mini02-3-dragged-dark')

  // ✕: stopped and gone
  await mt(p, 'mini-close').click()
  await expect(mini(p)).toBeHidden()
  expect(await state(p, 'aud2')).toBeNull()
  expect(p.errors).toEqual([])
  await p.context().close()
})

for (const theme of ['light', 'dark']) {
  test(`F-MINI-03 휴대폰 390 ${theme === 'dark' ? '밤' : '밝은'}: 「지식」 에서 막대가 화면 안 · 「채팅」 에서 입력 줄 · 메뉴를 가리지 않음 · 「원래 자리로」`, async ({ browser }) => {
    const p = await open(browser, PHONE, { theme })
    await openProject(p)
    await play(p, AUD, 'aud')
    const t0 = (await state(p, 'aud')).t
    await tab(p, 'folders').click()
    await expect(p).toHaveURL(/\/folders/)
    await expect(mini(p)).toBeVisible()
    await later(p, 'aud', t0)
    const r = await clearOfAll(p)
    expect(r.m.w).toBeLessThanOrEqual(390 - 24 + 0.5)
    await shot(p, `mini03-1-phone-knowledge-${theme}`)
    await tab(p, 'chat').click()
    await expect(p.locator('[data-test="chat-composer"]').first()).toBeVisible({ timeout: 20000 })
    await expect(mini(p)).toBeVisible()
    await p.waitForTimeout(900)
    await clearOfAll(p)
    await shot(p, `mini03-2-phone-chat-${theme}`)
    expect((await state(p, 'aud')).pauses).toBe(0)
    await mt(p, 'mini-back').click()
    await expect(p).toHaveURL(new RegExp(`/projects/${PRJ}\\?m=${ids.aud}`))
    await expect.poll(async () => (await state(p, 'aud'))?.inPlace, { timeout: 15000 }).toBe(true)
    expect((await state(p, 'aud')).paused).toBe(false)
    await expect(mini(p)).toBeHidden()
    await shot(p, `mini03-3-phone-back-${theme}`)
    await inPlace(p, AUD).evaluate((e) => e.pause())
    expect(p.errors).toEqual([])
    await p.context().close()
  })
}

test('F-MINI-04 태블릿 1180 × 820: 「지식」 · 「채팅」 에서 입력 줄 · 산출물 · 메뉴를 가리지 않음', async ({ browser }) => {
  const p = await open(browser, TABLET)
  await openProject(p)
  await expect(p.locator('.astack')).toBeVisible()
  await play(p, AUD, 'aud')
  await inPlace(p, AUD).evaluate((e) => { e.currentTime = 961 })
  await shot(p, 'mini04-1-tablet-room')
  await tab(p, 'folders').click()
  await expect(mini(p)).toBeVisible()
  await clearOfAll(p)
  await shot(p, 'mini04-2-tablet-knowledge')
  await tab(p, 'chat').click()
  await expect(p.locator('[data-test="chat-composer"]').first()).toBeVisible({ timeout: 20000 })
  await p.waitForTimeout(900)
  await clearOfAll(p)
  await shot(p, 'mini04-3-tablet-chat')
  expect((await state(p, 'aud')).pauses).toBe(0)
  await mt(p, 'mini-close').click()
  await expect(mini(p)).toBeHidden()
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-MINI-05 팀 메신저 대화방의 녹음: 메신저를 닫아도 미니 플레이어로 이어 재생, 「원래 자리로」 → 그 대화방을 다시 열고 그 자리에서', async ({ browser }) => {
  const p = await open(browser, DESK)
  await p.goto('/chat')
  await p.locator('button.msg-btn').click()
  await p.locator('.ms').waitFor()
  await p.locator('[data-test="msg-chip-all"]').click()
  await p.locator('.ms .th').filter({ hasText: '정하윤' }).first().click()
  const el = p.locator(`.ms [data-test="media-preview"][data-file="${AUD3.name}"] audio`).last()
  await expect(el).toBeVisible({ timeout: 20000 })
  await el.evaluate((e) => { e.dataset.mark = 'aud3'; e.__pauses = 0; e.addEventListener('pause', () => { e.__pauses++ }) })
  const b = await el.boundingBox()
  await p.mouse.click(b.x + 22, b.y + b.height / 2)
  await p.waitForTimeout(600)
  if (await el.evaluate((e) => e.paused)) await el.evaluate((e) => e.play())
  await expect.poll(() => el.evaluate((e) => (!e.paused ? e.currentTime : 0)), { timeout: 15000 }).toBeGreaterThan(0.3)
  await el.evaluate((e) => { e.__pauses = 0 })
  await shot(p, 'mini05-1-room-playing')
  // the messenger put away: the recording goes on in the mini player, its place the room
  const t0 = (await state(p, 'aud3')).t
  await p.locator('.ms [data-test="msg-close"]').click()
  await expect(p.locator('.ms')).toHaveCount(0)
  await expect(mini(p)).toBeVisible()
  await expect(mt(p, 'mini-name')).toHaveText(AUD3.name)
  await expect(mini(p)).toContainText('정하윤')
  await later(p, 'aud3', t0)
  expect((await state(p, 'aud3')).pauses).toBe(0)
  await tab(p, 'folders').click()
  await expect(p).toHaveURL(/\/folders/)
  await clearOfAll(p)
  await shot(p, 'mini05-2-room-mini')
  // 「원래 자리로」: the messenger opens that room, its player has the same element, still playing
  await mt(p, 'mini-back').click()
  await expect(p.locator('.ms')).toBeVisible()
  await expect.poll(async () => (await state(p, 'aud3'))?.inPlace, { timeout: 15000 }).toBe(true)
  const s = await state(p, 'aud3')
  expect(s.paused).toBe(false)
  expect(s.pauses).toBe(0)
  await expect(mini(p)).toBeHidden()
  await shot(p, 'mini05-3-room-back')
  await el.evaluate((e) => e.pause())
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-MINI-06 미니 플레이어에서 주소가 끊기면(서명 주소 만료처럼) 그렇게 알리고, 「원래 자리로」 에서 새 주소로 같은 위치부터 이어 재생', async ({ browser }) => {
  const p = await open(browser, DESK)
  await openProject(p)
  await play(p, AUD, 'aud')
  await inPlace(p, AUD).evaluate((e) => { e.currentTime = 961 })
  await tab(p, 'folders').click()
  await expect(mini(p)).toBeVisible()
  await later(p, 'aud', 961)
  // the address stops answering while it plays here (a link that ran out)
  const at = await p.evaluate(() => {
    const el = document.querySelector('[data-mark="aud"]')
    const t = el.currentTime
    el.src = 'http://127.0.0.1:9/ran-out.m4a'
    el.play().catch(() => {})
    return t
  })
  await expect(mt(p, 'mini-failed')).toBeVisible({ timeout: 15000 })
  await expect(mt(p, 'mini-toggle')).toHaveAttribute('aria-label', '재생')
  await shot(p, 'mini06-1-failed-in-mini')
  await mt(p, 'mini-back').click()
  await expect(p).toHaveURL(new RegExp(`/projects/${PRJ}\\?m=${ids.aud}`))
  await expect(mini(p)).toBeHidden()
  // the room's player has the fresh address: it goes on from where it was
  await expect.poll(async () => { const s = await state(p, 'aud'); return s && s.inPlace && !s.paused && s.t >= at - 1 }, { timeout: 20000 }).toBe(true)
  await later(p, 'aud', at, 0.5)
  await shot(p, 'mini06-2-back-playing')
  await inPlace(p, AUD).evaluate((e) => e.pause())
  await p.context().close()
})

test('F-MINI-07 어떤 길로 재생해도 한 번에 하나: 다른 플레이어(보기 화면 같은 열쇠 없는 것)가 재생되면 미니 플레이어의 것이 멈추고, 미니 플레이어를 재생하면 그것이 멈춘다', async ({ browser }) => {
  const p = await open(browser, DESK)
  await openProject(p)
  await play(p, AUD, 'aud')
  await tab(p, 'folders').click()
  await expect(mini(p)).toBeVisible()
  await later(p, 'aud', 0)
  // another player of the page (the viewer's is the same kind: no key, no card) starts
  await p.evaluate(() => {
    const src = document.querySelector('[data-mark="aud"]').src
    const a = document.createElement('audio')
    a.dataset.mark = 'rogue'
    a.src = src
    document.body.appendChild(a)
    a.play().catch(() => {})
  })
  await expect.poll(async () => (await state(p, 'rogue'))?.paused === false, { timeout: 15000 }).toBe(true)
  await expect.poll(async () => (await state(p, 'aud'))?.paused, { timeout: 10000 }).toBe(true)
  await expect(mt(p, 'mini-toggle')).toHaveAttribute('aria-label', '재생')
  // the mini player's ▶: the other one stops
  await mt(p, 'mini-toggle').click()
  await expect.poll(async () => (await state(p, 'aud'))?.paused, { timeout: 10000 }).toBe(false)
  await expect.poll(async () => (await state(p, 'rogue'))?.paused, { timeout: 10000 }).toBe(true)
  await mt(p, 'mini-close').click()
  expect(p.errors).toEqual([])
  await p.context().close()
})
