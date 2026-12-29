// 목표 시트가 보드를 담는 것 — 실제 화면(ProjectGoalsSheet.vue 와 goals/*, 실제 스토어)과 실제 서버의 길 · DB, 보이지 않는 브라우저로 (change goals-board 4.1~4.5).
// 모델만 가짜다.
//   GBS-S-01 말 → 먼저 보임(저장 전) → 저장 → 기록에서 되돌리기                       GBS-S-02 묻고, 고른 답으로 다시
//   GBS-S-03 겹쳐 고침: 다른 사람이 먼저 저장하면 고친 것은 남고 새 보드 위에 얹힌다        GBS-S-04 저장하지 않고 닫으려 하면 한 번 묻는다
//   GBS-S-05 맡기기: 주인이 맡기면 그 사람의 화면이 바뀌고, 거두면 돌아간다 · 읽기만 하는 사람   GBS-S-06 확인 · 근거로 가기 · 줄에서 열기
//   GBS-S-07 「이렇게 이해했어요」: 초안의 연산이 보드로 · 못 읽은 것 · 고친 것까지 한 번에 정함 · 닫았다 열어도 남음     GBS-S-08 옛 일거리는 전의 화면으로
//   GBS-S-09 방의 칩: 맡은 사람도 계획을 되돌린다     GBS-S-10 Escape: 카드 → 묻기 → 시트, 위에 뜬 시트가 먼저, 보드 없는 시트는 전과 같이
//   GBS-S-12 초안에서 말로 고치기: 저장 전 그대로, 초안이 더한 줄까지 가리키고, 정하면 함께 남는다 · 초안의 날짜가 다른 일 · 넣지 못한 일
//   GBS-S-13 다시 읽기: 읽는 중(닫았다 열어도) → 보드에 얹어 보기 → 고른 것만 저장 · 같은 것은 다시 나오지 않는다 · 읽는 사이 바뀐 보드 · 실패
//   GBS-S-14 방의 카드: 저장 · 되물음 · 취소 · 그사이 바뀜 · 다른 사람에게는 단추가 없다 · 보드에서 보기
//   GBS-S-11 휴대폰 · 영어 · 밤: 옆으로 넘치지 않고, 영어판에 한국어 화면 글이 남지 않는다
// Run: cd server && node --test --test-concurrency=1 --test-timeout=240000 test/projectBoardSayUi.test.js   (GBS_SHOTS=<폴더>: 사진)
import test, { after } from 'node:test'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import fs from 'node:fs'
import http from 'node:http'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import express from 'express'

const ROOT = fileURLToPath(new URL('../..', import.meta.url)).replace(/\/$/, '')
const rid = crypto.randomBytes(3).toString('hex'), TENANT = `sayui-${rid}`, SHOTS = process.env.GBS_SHOTS || ''
delete process.env.PRO_TENANT_FROM_HEADER
let answers = []
const heard = []
const llm = http.createServer((req, res) => {
  let body = ''
  req.on('data', (d) => { body += d }).on('end', () => {
    const j = JSON.parse(body)
    heard.push(j.messages.at(-1).content)
    const a = answers.shift()
    res.setHeader('content-type', 'application/json')
    res.end(JSON.stringify({ choices: [{ message: { role: 'assistant', content: JSON.stringify(typeof a === 'function' ? a(heard.at(-1)) : a || { ops: [], asks: [], note: '' }) }, finish_reason: 'stop' }], usage: {} }))
  })
}).listen(0, '127.0.0.1')
await new Promise((ok) => { llm.once('listening', ok) })
Object.assign(process.env, { PRO_BACKGROUND: '0', PRO_TENANT_ID: TENANT, PRO_ONTOLOGY_BOLT_URL: '', PRO_CONTEXT_ROUTER_URL: '', PRO_MEMENTO_URL: 'http://127.0.0.1:9', PRO_JUDGE_URL: '', PRO_DEEPAGENTS_URL: 'http://127.0.0.1:9',
  PRO_LLM_BASE_URL: `http://127.0.0.1:${llm.address().port}/v1`, PRO_LLM_API_KEY: 'test', PRO_LLM_KEYS: 'off' })
const { q, pool } = await import('../lib/supa.js')
const { ensureTenantRow } = await import('../lib/tenant.js')
const PS = await import('../lib/projectStore.js')
const PG = await import('../lib/projectGoals.js')
const PMS = await import('../lib/projectMilestones.js')
const [there] = await q(`select to_regclass('public.pro_project_initiatives') as t`).catch(() => [null])
const tools = await Promise.all([import('vite'), import('@vitejs/plugin-vue'), import('playwright')]).catch(() => null)
let browser = null
if (tools) browser = await tools[2].chromium.launch({ headless: true }).catch(() => null)
const skip = !there ? 'no database' : !there.t ? '107_goals_board is not applied here' : !tools ? 'no vite or playwright here' : !browser && 'no browser here'

const people = [], files = new Map(), ORIGIN = 'http://goals-sheet.test'
const app = express(), auth = (req, _res, next) => { req.user = { id: req.get('x-user') }; next() }
app.use(express.json({ limit: '4mb' }))
for (const [f, k] of [['projectBoard', 'projectBoardRoutes'], ['projectGoals', 'projectGoalRoutes'], ['projectChanges', 'projectChangeRoutes'], ['projectMilestones', 'projectMilestoneRoutes']]) { const m = await import(`../routes/${f}.js`); app.use('/api', (m[k] || Object.values(m).find((x) => typeof x === 'function'))(auth)) }
const server = app.listen(0, '127.0.0.1')
await new Promise((ok) => { server.once('listening', ok) })
after(async () => {
  await browser?.close()
  const ids = people.map((u) => u.id)
  await q('delete from pro_threads where user_id = any($1::uuid[])', [ids]).catch(() => {})
  for (const t of ['pro_project_call_log', 'pro_team_members', 'users']) await q(`delete from ${t} where tenant_id = $1`, [TENANT]).catch(() => {})
  await q('delete from pro_profile where user_id = any($1::uuid[])', [ids]).catch(() => {})
  await q('delete from tenants where id = $1', [TENANT]).catch(() => {})
  await Promise.all([server, llm].map((s) => new Promise((ok) => { s.close(ok); s.closeAllConnections() })))
  await pool.end()
})

// ---------- the page: the sheet and the panel's group as the app mounts them ----------
const ENTRY = `
import { isEnglish } from '${ROOT}/src/i18n/lang.js'
import { createApp, h, ref } from 'vue'
import { createPinia } from 'pinia'
import { createRouter, createWebHistory, RouterView } from 'vue-router'
import '${ROOT}/src/styles/base.css'
import ProjectGoalsSheet from '${ROOT}/src/components/ProjectGoalsSheet.vue'
import ProjectGoals from '${ROOT}/src/components/ProjectGoals.vue'
import SheetShell from '${ROOT}/src/components/goals/SheetShell.vue'
import ProjectChangeChip from '${ROOT}/src/components/ProjectChangeChip.vue'
import BoardSayCard from '${ROOT}/src/components/goals/BoardSayCard.vue'
import { useApp } from '${ROOT}/src/stores/app.js'
const cfg = window.__cfg, Blank = { render: () => h('p', { 'data-test': 'place' }, 'x') }
const router = createRouter({ history: createWebHistory(), routes: [{ path: '/', component: Blank }, { path: '/projects/:id', component: Blank }, { path: '/folders/:slug', component: Blank }] })
const over = window.__over = ref(false)
const Page = { setup() { const app = useApp(); window.__app = app; window.__router = router
  if (cfg.me) app.me = { user: { id: cfg.me } }
  if (cfg.card) app.messages[cfg.tid] = [cfg.card]
  return () => h('div', { style: 'width:320px;padding:12px' }, [h(RouterView), h(ProjectGoals, { thread: { id: cfg.tid, kind: 'project' } }), cfg.chip ? h(ProjectChangeChip, { msg: { id: cfg.chip.id, thread_id: cfg.tid, content: { projectChange: { changeId: cfg.chip.change } } } }) : null,
    ...(cfg.card ? app.messages[cfg.tid].map((m) => h(BoardSayCard, { key: m.id, msg: m })) : []),
    app.goalsOpen ? h(ProjectGoalsSheet, { key: app.goalsOpen.threadId }) : null, over.value && app.goalsOpen ? h(SheetShell, { top: true, title: 'x', test: 'over', onClose: () => { over.value = false } }, () => 'x') : null]) } }
if (isEnglish) await import('${ROOT}/src/i18n/english.js').then((m) => m.installEnglish())
createApp(Page).use(createPinia()).use(router).mount('#app')
`
if (!skip) {
  const id = 'virtual:goals-sheet'
  const r = await tools[0].build({ root: ROOT, configFile: false, envFile: false, logLevel: 'error', publicDir: false, mode: 'development', define: { 'process.env.NODE_ENV': '"development"' }, cacheDir: path.join(os.tmpdir(), `goals-sheet-${rid}`),
    plugins: [{ name: 'entry', enforce: 'pre', resolveId: (x) => (x === id ? `\0${id}` : null), load: (x) => (x === `\0${id}` ? ENTRY : null) }, tools[1].default()],
    build: { write: false, minify: false, rollupOptions: { input: id, onwarn() {} } } })
  for (const f of r.output) files.set(`/${f.fileName}`, f)
}
async function open(u, tid, { lang = 'ko', phone = false, dark = false, ...cfg } = {}) {
  const ctx = await browser.newContext(phone ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'ko-KR' } : { viewport: { width: 1366, height: 900 }, locale: 'ko-KR' }), page = await ctx.newPage()
  page.errors = []
  page.on('pageerror', (e) => page.errors.push(e.message))
  page.on('console', (m) => { if (/Vue warn/.test(m.text())) page.errors.push(m.text().slice(0, 300)) })
  await page.addInitScript((c) => { window.__cfg = c }, { tid, ...cfg })
  await page.route('**/*', async (route) => {
    const req = route.request(), url = new URL(req.url())
    if (url.origin !== ORIGIN) return route.abort()
    if (url.pathname.startsWith('/api/')) {
      const r = await fetch(`http://127.0.0.1:${server.address().port}${url.pathname}${url.search}`, { method: req.method(), headers: { 'x-user': u.id, 'content-type': 'application/json' }, ...(req.postData() ? { body: req.postData() } : {}) })
      return route.fulfill({ status: r.status, contentType: r.headers.get('content-type') || 'text/plain', body: await r.text() }).catch(() => {})
    }
    const f = files.get(url.pathname)
    if (f) return route.fulfill({ contentType: f.type === 'chunk' ? 'text/javascript' : /\.css$/.test(f.fileName) ? 'text/css' : 'application/octet-stream', body: Buffer.from(f.code ?? f.source) })
    if (/\.\w+$/.test(url.pathname)) return route.fulfill({ status: 404 })
    return route.fulfill({ contentType: 'text/html', body: `<!doctype html><html lang="ko" data-theme="${dark ? 'dark' : 'light'}"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
      ${[...files.values()].filter((x) => x.fileName.endsWith('.css')).map((x) => `<link rel="stylesheet" href="/${x.fileName}">`).join('')}<div id="app"></div>${[...files.values()].filter((x) => x.isEntry).map((x) => `<script type="module" src="/${x.fileName}"></script>`).join('')}</html>` })
  })
  await page.goto(`${ORIGIN}/?lang=${lang}`)
  await T(page, 'project-goals').waitFor()
  return page
}
const T = (p, id) => p.locator(`[data-test="${id}"]`)
const sheet = async (u, tid, o = {}) => { const p = await open(u, tid, o); await p.evaluate(([id, w]) => window.__app.showGoals(id, w ? { wire: w } : {}), [tid, o.wire]); await T(p, 'project-board').waitFor(); return p }
// (the event stream is not here: what the server would tell each open page)
const told = (p, tid, tick = 'goalsTick') => p.evaluate(([id, k]) => { const a = window.__app; a[k] = { ...a[k], [id]: (a[k][id] || 0) + 1 } }, [tid, tick])
const shot = async (p, name) => { if (!SHOTS) return; fs.mkdirSync(SHOTS, { recursive: true }); await p.waitForTimeout(350); await p.screenshot({ path: path.join(SHOTS, `${name}.png`) }) }
const until = async (fn, what) => { for (let i = 0; i < 100; i++) { if (await fn()) return; await new Promise((ok) => { setTimeout(ok, 50) }) } assert.fail(`no ${what}`) }
const done = async (p) => { assert.deepEqual(p.errors, []); await p.context().close() }

async function person(name) {
  const u = { id: crypto.randomUUID(), name, email: `gbu-${crypto.randomBytes(4).toString('hex')}@lite.example` }
  people.push(u)
  await ensureTenantRow(TENANT).catch(() => {})
  await q('insert into users (id, email, username, tenant_id) values ($1,$2,$3,$4)', [u.id, u.email, name, TENANT])
  await q('insert into pro_profile(user_id,name,email) values ($1,$2,$3) on conflict (user_id) do nothing', [u.id, name, u.email])
  await q('insert into pro_team_members(tenant_id,user_id,added_by) values ($1,$2,$2) on conflict do nothing', [TENANT, u.id])
  return u
}
const call = async (u, method, url, body) => { const r = await fetch(`http://127.0.0.1:${server.address().port}/api/threads/${url}`, { method, headers: { 'x-user': u.id, 'content-type': 'application/json' }, ...(body ? { body: JSON.stringify(body) } : {}) }); return { status: r.status, ...(await r.json()) } }
const boardOf = (u, tid) => call(u, 'GET', `${tid}/board`)
const row = (b, k) => b.wires.find((w) => w.key === k)
async function project({ set = true } = {}) {
  const owner = await person('정하윤'), mate = await person('한서준')
  const tid = (await PS.createProject({ userId: owner.id, title: '스마트 창고 전환 시범' })).id
  for (const [t, n] of [['1차 시연', 14], ['2차 시연', 40]]) await PMS.addItem(owner.id, tid, { title: t, date: PMS.addDays(PMS.today(), n) })
  const m1 = (await q(`insert into pro_messages(thread_id,role,kind,content) values ($1,'user','text',$2) returning id`, [tid, { text: '검수에 하루가 걸리는 것을 어제 확인했어요' }]))[0].id
  const { rules: R } = await PG.goalsSkill(), ms = (await PMS.readFor(owner.id, tid)).items.map((i) => i.id)
  const ops = R.wires.flatMap((w) => w.levels.ko.map((_, i) => ({ op: 'add_check', id: `new:${w.key}-${i + 1}`, wire: w.key, level: i + 1, text: `${w.ko} ${i + 1}단계에 이르렀다`, by: 'assistant', ...(w.key === 'opportunity' && !i ? { found: { messageId: m1, text: '검수에 하루가 걸리는 것' } } : {}) })))
    .concat([{ op: 'set_target', milestone: ms[0], wire: 'result', level: 2 }, { op: 'set_target', milestone: ms[1], wire: 'result', level: 3 }])
  if (set) assert.ok((await PG.put(owner.id, tid, { doc: { goals: [{ title: '검수를 네 시간 안에 끝낸다', wire: 'result' }] }, board: { ops } })).id)
  await q(`insert into pro_project_members(thread_id,user_id,state,invited_by,answered_at,tenant_id) values ($1,$2,'accepted',$3,now(),$4)`, [tid, mate.id, owner.id, TENANT])
  return { owner, mate, tid, ms, m1, ops }
}
const op = (o) => ({ item: null, wire: null, level: null, fields: [], ...o })
const say = async (p, text) => { await T(p, 'board-say-text').fill(text); await T(p, 'board-say-send').click() }

test('GBS-S-01 말로 고치면 먼저 보이고, 저장은 사람이 한다', { skip }, async () => {
  const { owner, tid, ms } = await project(), was = await boardOf(owner, tid), p = await sheet(owner, tid)
  answers = [{ ops: [op({ op: 'set_target', item: 'm2', wire: 'w4', level: 4 })], asks: [], note: '2차 시연의 프로덕트를 4단계까지로 옮길게요.' }]
  await say(p, '두 번째 마일스톤을 내보낼 준비 됨까지로 옮겨 줘')
  await until(() => T(p, 'board-save').isEnabled(), '「저장」')
  assert.ok((await T(p, 'board-say-note').textContent()).includes('옮길게요'))
  assert.equal(await T(p, 'board-say-text').inputValue(), '')
  await shot(p, 'say-preview')
  assert.equal((await boardOf(owner, tid)).rev, was.rev, '아직 저장하지 않았다')
  await T(p, 'board-save').click()
  await until(async () => (await boardOf(owner, tid)).rev !== was.rev, '저장')
  const now = await boardOf(owner, tid)
  assert.equal(now.targets[ms[1]][row(now, 'result').id], 4)
  assert.equal((await q('select detail->>\'via\' as via from pro_project_changes where id=$1', [now.rev]))[0].via, 'words')
  await T(p, 'goals-history').locator('summary').click()
  await T(p, 'goals-revert').first().click()
  await until(async () => (await boardOf(owner, tid)).targets[ms[1]][row(now, 'result').id] === 3, '되돌리기')
  await until(async () => (await T(p, 'goals-history').textContent()).includes('되돌렸어요'), '되돌린 기록')
  await done(p)
})

test('GBS-S-02 분명하지 않으면 묻는다', { skip }, async () => {
  const { owner, tid } = await project(), p = await sheet(owner, tid)
  answers = [{ ops: [], asks: [{ text: '어느 시연인가요?', options: ['m1', 'm2'].map((item) => ({ text: '', wire: null, level: null, item })) }], note: '' }, { ops: [op({ op: 'set_target', item: 'm1', wire: 'w4', level: 3 })], asks: [], note: '1차 시연을 옮길게요.' }]
  await say(p, '시연을 쓸 수 있음까지로')
  await T(p, 'board-say-ask').waitFor()
  assert.equal(await T(p, 'board-save').count() ? await T(p, 'board-save').isEnabled() : false, false, '묻는 동안 바뀔 것은 없다')
  await shot(p, 'say-ask')
  await T(p, 'board-say-option').first().click()
  await until(async () => await T(p, 'board-save').count() && T(p, 'board-save').isEnabled(), '바뀔 것')
  assert.ok(heard.at(-1).endsWith('시연을 쓸 수 있음까지로\n(물음: 어느 시연인가요? 답: 「1차 시연」)'))
  await done(p)
})

test('GBS-S-03 겹쳐 고침', { skip }, async () => {
  const { owner, mate, tid } = await project()
  await call(owner, 'PUT', `${tid}/board/planners`, { userIds: [mate.id] })
  const p = await sheet(mate, tid), b = await boardOf(mate, tid), work = row(b, 'work').levels[0].checks[0]
  answers = [{ ops: [op({ op: 'set_target', item: 'm1', wire: 'w5', level: 2 })], asks: [], note: '옮길게요.' }]
  await say(p, '1차 시연까지 일은 준비됨까지')
  await until(async () => await T(p, 'board-save').count() && T(p, 'board-save').isEnabled(), '바뀔 것')
  const theirs = await call(owner, 'POST', `${tid}/board/ops`, { rev: b.rev, ops: [{ op: 'edit_check', check: work.id, text: '주인이 먼저 고친 글' }] })
  assert.equal(theirs.status, 200)
  await T(p, 'board-save').click()
  await T(p, 'board-error').waitFor()
  assert.equal(await p.evaluate((id) => window.__app.boards[id].rev, tid), theirs.rev, '새 보드를 읽었다')
  await until(() => T(p, 'board-save').isEnabled(), '남은 고침')
  await shot(p, 'stale')
  await T(p, 'board-save').click()
  await until(async () => (await boardOf(owner, tid)).rev !== theirs.rev, '다시 저장')
  const now = await boardOf(owner, tid)
  assert.deepEqual([row(now, 'work').levels[0].checks[0].text, now.targets[now.milestones[0].id][row(now, 'work').id]], ['주인이 먼저 고친 글', 2])
  // said on a board that moved on meanwhile: read again and asked once more by itself
  await call(owner, 'POST', `${tid}/board/ops`, { rev: now.rev, ops: [{ op: 'edit_check', check: work.id, text: '또 고친 글' }] })
  const n = heard.length
  answers = [{ ops: [op({ op: 'set_target', item: 'm1', wire: 'w6', level: 2 })], asks: [], note: '팀도 옮길게요.' }]
  await say(p, '팀도 2단계까지')
  await until(async () => (await T(p, 'board-say-note').count()) && (await T(p, 'board-say-note').textContent()).includes('팀도'), '답')
  assert.equal(heard.length, n + 1)
  await done(p)
})

test('GBS-S-04 저장하지 않고 닫으려 하면 한 번 묻는다', { skip }, async () => {
  const { owner, tid } = await project(), p = await sheet(owner, tid), was = (await boardOf(owner, tid)).rev
  answers = [{ ops: [op({ op: 'set_target', item: 'm1', wire: 'w5', level: 2 })], asks: [], note: '옮길게요.' }]
  await say(p, '1차 시연까지 일은 준비됨까지')
  await until(async () => await T(p, 'board-save').count() && T(p, 'board-save').isEnabled(), '바뀔 것')
  await T(p, 'goals-sheet-close').click()
  await T(p, 'goals-leave').waitFor()
  await shot(p, 'leave')
  await T(p, 'goals-leave-stay').click()
  assert.deepEqual([await T(p, 'goals-leave').count(), await T(p, 'board-save').isEnabled()], [0, true])
  await T(p, 'goals-sheet-close').click()
  await T(p, 'goals-leave-go').click()
  await T(p, 'goals-sheet').waitFor({ state: 'detached' })
  assert.equal((await boardOf(owner, tid)).rev, was)
  // nothing changed: closed at once, also by Escape
  await p.evaluate((id) => window.__app.showGoals(id), tid)
  await T(p, 'project-board').waitFor()
  await p.keyboard.press('Escape')
  await T(p, 'goals-sheet').waitFor({ state: 'detached' })
  await done(p)
})

test('GBS-S-05 맡기기와 맡은 사람의 화면', { skip }, async () => {
  const { owner, mate, tid } = await project(), p = await sheet(owner, tid), m = await sheet(mate, tid)
  assert.deepEqual([await T(m, 'board-say').count(), await T(m, 'board-planner').count(), await T(m, 'goal-add').count(), await T(m, 'goals-revert').count()], [0, 0, 0, 0])
  assert.ok((await T(m, 'board-my-part').textContent()).includes('읽기만'))
  await T(p, 'board-planner').click()
  await until(async () => (await boardOf(mate, tid)).canPlan, '맡김')
  assert.equal(await T(p, 'board-planner').isChecked(), true)
  await told(m, tid)
  await T(m, 'board-say').waitFor()
  assert.ok((await T(m, 'board-my-part').textContent()).includes('맡고 있어요'))
  assert.equal(await T(m, 'board-planner').count(), 0)
  await shot(m, 'planner')
  // taken back while they have something not saved: the server refuses it, and the screen says why
  answers = [{ ops: [op({ op: 'set_target', item: 'm1', wire: 'w5', level: 2 })], asks: [], note: '옮길게요.' }]
  await say(m, '1차 시연까지 일은 준비됨까지')
  await until(async () => await T(m, 'board-save').count() && T(m, 'board-save').isEnabled(), '바뀔 것')
  await T(p, 'board-planner').click()
  await until(async () => !(await boardOf(mate, tid)).canPlan, '거둠')
  await T(m, 'board-save').click()
  await until(async () => (await T(m, 'board-say').count()) === 0, '읽기만 하는 화면')
  assert.ok((await T(m, 'board-error').textContent()).includes('계획 관리를 맡은 사람'))
  await done(m); await done(p)
})

test('GBS-S-06 확인 · 근거로 가기 · 줄에서 열기', { skip }, async () => {
  const { owner, tid, m1 } = await project(), b = await boardOf(owner, tid), opp = row(b, 'opportunity'), p = await sheet(owner, tid, { wire: opp.id })
  await p.locator(`[data-cell="${opp.id}|1"]`).click()
  await T(p, 'board-level').waitFor()
  await T(p, 'board-confirm').first().click()
  await until(async () => row(await boardOf(owner, tid), 'opportunity').level === 1, '확인')
  await until(async () => (await p.locator(`[data-row="${opp.id}"]`).getAttribute('data-level')) === '1', '보드의 단계')
  assert.ok((await T(p, 'goals-said').textContent()).includes('찾음'))
  await T(p, 'board-source-go').first().click()
  await T(p, 'goals-sheet').waitFor({ state: 'detached' })
  assert.equal(await p.evaluate(() => window.__router.currentRoute.value.fullPath), `/projects/${tid}?m=${m1}`)
  await done(p)
})

// a draft as the work leaves it: result.draft as today, ops · read · unread beside it
async function drafted({ ops = true, missing = [], more = [], extra = {} } = {}) {
  const x = await project({ set: false }), { rules: R } = await PG.goalsSkill()
  const wires = R.wires.map((w) => ({ id: crypto.randomBytes(4).toString('hex'), key: w.key, view: w.view, title: w.ko, about: '', levels: w.levels.ko.map((name) => ({ id: crypto.randomBytes(4).toString('hex'), name, checks: [{ id: crypto.randomBytes(4).toString('hex'), text: `${name}에 이르렀다`, state: 'open', by: 'assistant' }] })) }))
  const draft = { goals: [{ id: 'aaaaaaaa', title: '검수를 네 시간 안에 끝낸다', wire: wires[3].id, by: 'assistant' }], wires, targets: {}, stakeholders: [{ id: 'bbbbbbbb', role: '센터장', key: true, name: '', wants: '' }] }
  const list = x.ops.filter((o) => !missing.includes(o.wire))
  const result = { draft, ...(missing.length ? { missing: wires.filter((w) => missing.includes(w.key)).map((w) => w.id) } : {}), ...(ops ? { ...extra, ops: [...list, ...more], read: { messages: 42, files: 3 }, unread: [{ name: '일정.pdf', place: '21~40쪽', why: 'limit' }] } : {}) }
  await q(`insert into pro_project_goal_jobs(tenant_id, project_id, user_id, kind, status, input, result, finished_at) values ($1,$2,$3,'draft','done',$4,$5,now())`, [TENANT, x.tid, x.owner.id, { answers: [] }, result])
  return x
}
const interview = async (u, tid, o) => { const p = await open(u, tid, o); await p.evaluate((id) => window.__app.showGoals(id, { view: 'interview' }), tid); await p.locator('[data-test="goals-interview-body"][data-at="recap"]').waitFor(); return p }

test('GBS-S-07 「이렇게 이해했어요」가 채운 보드로 보인다', { skip }, async () => {
  const { owner, tid, ms } = await drafted({ missing: ['team'] }), p = await interview(owner, tid)
  await T(p, 'project-board').waitFor()
  assert.equal(await T(p, 'recap-wire').count(), 0)
  assert.ok((await T(p, 'recap-read').textContent()).includes('대화 42개와 문서 3개'))
  await T(p, 'recap-unread').locator('summary').click()
  assert.ok((await T(p, 'recap-unread').textContent()).includes('일정.pdf · 21~40쪽'))
  assert.ok((await T(p, 'recap-lack').textContent()).includes('팀'))
  await shot(p, 'draft')
  // changed by the person, closed, opened again: still there
  const change = [{ op: 'edit_check', check: 'new:work-1', text: '계약서에 서명했다' }, { op: 'set_target', milestone: ms[0], wire: 'work', level: 2 }]
  const board = (c = null) => p.evaluate((x) => { let v = document.querySelector('[data-test="project-board"]').__vueParentComponent; while (!v.exposed?.propose) v = v.parent; if (x) v.exposed.propose(x); return v.exposed.pending() }, c)
  await board(change)
  assert.equal((await board()).length, 2)
  await T(p, 'goals-interview-close').click()
  await T(p, 'goals-interview').waitFor({ state: 'detached' })
  await p.evaluate((id) => window.__app.showGoals(id, { view: 'interview' }), tid)
  await T(p, 'project-board').waitFor()
  await until(async () => (await board()).length === 2, '고친 것')
  assert.equal((await boardOf(owner, tid)).empty, true, '정하기 전에는 아무것도 저장하지 않는다')
  await T(p, 'goals-keep').click()
  await T(p, 'goals-sheet').waitFor()
  const b = await boardOf(owner, tid), checks = b.wires.flatMap((w) => w.levels.flatMap((l) => l.checks))
  assert.deepEqual([b.empty, row(b, 'work').levels[0].checks[0].text, b.targets[ms[0]][row(b, 'work').id], b.targets[ms[1]][row(b, 'result').id]], [false, '계약서에 서명했다', 2, 3])
  assert.deepEqual([checks.filter((c) => c.state === 'done').length, checks.filter((c) => c.state === 'proposed').length, row(b, 'team').levels.every((l) => l.checks.length === 1)], [0, 1, true])
  const g = await call(owner, 'GET', `${tid}/goals`)
  assert.deepEqual([g.goals[0].wire, g.stakeholders[0].role], [row(b, 'result').id, '센터장'])
  await done(p)
  // set on another screen while this one was open: said, and the board is a press away
  const y = await drafted(), late = await interview(y.owner, y.tid)
  await T(late, 'project-board').waitFor()
  assert.ok((await PG.put(y.owner.id, y.tid, { doc: { goals: [{ title: '다른 화면의 목표' }] }, board: { ops: y.ops } })).id)
  await T(late, 'goals-keep').click()
  await T(late, 'goals-see-board').click()
  await T(late, 'goals-sheet').waitFor()
  assert.equal((await call(y.owner, 'GET', `${y.tid}/goals`)).goals[0].title, '다른 화면의 목표')
  await done(late)
})

test('GBS-S-08 옛 일거리는 전의 화면으로 보이고 정해진다', { skip }, async () => {
  const { owner, tid } = await drafted({ ops: false }), p = await interview(owner, tid)
  assert.deepEqual([await T(p, 'recap-wire').count(), await T(p, 'project-board').count(), await T(p, 'recap-read').count()], [7, 0, 0])
  await T(p, 'goals-keep').click()
  await T(p, 'project-board').waitFor()
  const b = await boardOf(owner, tid)
  assert.deepEqual([b.empty, b.wires.length, b.initiatives], [false, 7, []])
  await done(p)
})

test('GBS-S-09 방의 칩에서 맡은 사람이 되돌린다', { skip }, async () => {
  const { owner, mate, tid } = await project(), b = await boardOf(owner, tid), work = row(b, 'work').levels[0].checks[0]
  await call(owner, 'PUT', `${tid}/board/planners`, { userIds: [mate.id] })
  const saved = await call(owner, 'POST', `${tid}/board/ops`, { rev: b.rev, ops: [{ op: 'edit_check', check: work.id, text: '고친 글' }] })
  const [chip] = await q(`insert into pro_messages(thread_id,role,kind,content) values ($1,'assistant','chip',$2) returning id`, [tid, { projectChange: { changeId: saved.saved.change } }])
  const p = await open(mate, tid, { chip: { id: chip.id, change: saved.saved.change } })
  await p.locator('[data-testid="goals-change-undo"]').click()
  await p.locator('[data-testid="goals-change-undone"]').waitFor()
  assert.equal(row(await boardOf(owner, tid), 'work').levels[0].checks[0].text, work.text)
  await done(p)
})

test('GBS-S-10 Escape', { skip }, async () => {
  const { owner, tid } = await project(), b = await boardOf(owner, tid), p = await sheet(owner, tid), cell = p.locator(`[data-cell="${row(b, 'work').id}|1"]`)
  const gone = (id) => T(p, id).waitFor({ state: 'detached' }), here = async () => assert.equal(await T(p, 'goals-sheet').count(), 1)
  // a sheet over this one goes first, the board under it is not asked
  await p.evaluate(() => { window.__over.value = true })
  await T(p, 'over').waitFor()
  await p.keyboard.press('Escape'); await gone('over'); await here()
  // the open card: with the focus in it, and with the focus on plain ground
  await cell.click(); await T(p, 'board-level').waitFor()
  await p.keyboard.press('Escape'); await gone('board-level'); await here()
  await cell.click(); await T(p, 'board-level').waitFor()
  await T(p, 'goals-sheet').evaluate((e) => e.focus())
  await p.keyboard.press('Escape'); await gone('board-level'); await here()
  // changes not saved: asked, and Escape there goes back to them
  answers = [{ ops: [op({ op: 'set_target', item: 'm1', wire: 'w5', level: 2 })], asks: [], note: '옮길게요.' }]
  await say(p, '1차 시연까지 일은 준비됨까지')
  await until(async () => await T(p, 'board-save').count() && T(p, 'board-save').isEnabled(), '바뀔 것')
  await T(p, 'goals-sheet').evaluate((e) => e.focus())
  await p.keyboard.press('Escape'); await T(p, 'goals-leave').waitFor()
  await p.keyboard.press('Escape'); await gone('goals-leave'); await here()
  assert.equal(await T(p, 'board-save').isEnabled(), true)
  await done(p)
  // a sheet without a board: closed at once, as before
  const x = await drafted({ ops: false }), i = await interview(x.owner, x.tid)
  await i.keyboard.press('Escape')
  await T(i, 'goals-interview').waitFor({ state: 'detached' })
  await done(i)
})

const pending = (p) => p.evaluate(() => { let v = document.querySelector('[data-test="project-board"]').__vueParentComponent; while (!v.exposed?.propose) v = v.parent; return v.exposed.pending() })
test('GBS-S-12 초안에서 말로 고치기', { skip }, async () => {
  const from = { file: 'folder:daon:추진 계획서.docx', name: '추진 계획서.docx', place: '표 2', text: '검수 화면 3/5' }
  const { owner, tid } = await drafted({ more: [{ op: 'add_wire', id: 'new:safe', title: '안전', view: 'work', levels: ['앎', '배움', '이어짐'], by: 'assistant' }, { op: 'add_check', id: 'new:safe-1', wire: 'new:safe', level: 1, text: '위험한 자리를 적었다', by: 'assistant' }],
    extra: { conflicts: [{ title: '검수 화면', dates: [{ due: '2027-03-05', from }, { due: '2027-03-12' }] }], unplaced: [{ text: '전산 심사', due: '2030-05-20', from }, { text: '장비 임대 알아보기', lead: '총무팀' }] } })
  const p = await interview(owner, tid)
  await T(p, 'project-board').waitFor()
  answers = [{ ops: [op({ op: 'set_target', item: 'm1', wire: 'w8', level: 1 }), op({ op: 'add_check', item: 'n1', wire: 'w8', level: 2, fields: [{ name: 'text', value: '장비 교육을 받았다' }] })], asks: [], note: '안전 줄을 1차 시연까지 앎으로 하고 하나를 더할게요.' }]
  await say(p, '안전은 1차 시연까지 앎으로, 배움에는 장비 교육을 더해 줘')
  await until(async () => (await pending(p)).length === 2, '초안에 얹은 것')
  await shot(p, 'draft-say')
  assert.equal((await boardOf(owner, tid)).empty, true)
  // …and the next words know of it
  const n = heard.length
  answers = [{ ops: [], asks: [], note: '이미 그래요.' }]
  await say(p, '장비 교육 담당을 비워 줘')
  await until(() => heard.length > n, '다음 말')
  assert.ok(heard.at(-1).includes('장비 교육을 받았다'))
  // what the reading leaves for the person
  await T(p, 'read-conflicts').locator('summary').click(); await T(p, 'read-unplaced').locator('summary').click()
  assert.deepEqual([await T(p, 'read-date').count(), await T(p, 'read-loose').count(), await T(p, 'read-milestone').count(), await T(p, 'read-use').count()], [2, 2, 1, 0])
  assert.ok((await T(p, 'read-conflicts').textContent()).includes('추진 계획서.docx · 표 2'))
  await T(p, 'read-notes').scrollIntoViewIfNeeded()
  await shot(p, 'draft-notes')
  await T(p, 'read-milestone').click()
  await until(async () => (await PMS.readFor(owner.id, tid)).items.some((i) => i.title === '전산 심사'), '마일스톤')
  await until(async () => (await T(p, 'board-milestones').textContent()).includes('전산 심사'), '보드의 마일스톤')
  assert.equal((await pending(p)).length, 2, '고친 것은 그대로')
  await T(p, 'goals-keep').click()
  await T(p, 'goals-sheet').waitFor()
  const b = await boardOf(owner, tid), safe = b.wires.at(-1)
  assert.deepEqual([safe.title, safe.levels.map((l) => l.checks.map((c) => c.text)), b.targets[b.milestones[0].id][safe.id]], ['안전', [['위험한 자리를 적었다'], ['장비 교육을 받았다'], []], 1])
  await done(p)
})

const rereading = async (x, o) => { await q('delete from pro_project_goal_jobs where project_id=$1', [x.tid]); return (await q(`insert into pro_project_goal_jobs(tenant_id, project_id, user_id, kind, status, input, progress, result, error, lease_until, worker, created_at, finished_at) values ($1,$2,$3,'start',$4,'{"reread":true}',$5,$6,$7,now() + interval '1 hour','test',now() - interval '3 minutes',$8) returning id::text as id`,
  [TENANT, x.tid, x.owner.id, o.status, o.progress || {}, o.result || null, o.error || null, o.status === 'running' ? null : new Date()]))[0].id }
test('GBS-S-13 다시 읽기', { skip }, async () => {
  const x = await project(), { owner, mate, tid, ms } = x, b0 = await boardOf(owner, tid), work = row(b0, 'work'), first = work.levels[0].checks[0]
  const m = await sheet(mate, tid)
  assert.equal(await T(m, 'goals-reread-box').count(), 0, '주인만')
  await done(m)
  await rereading(x, { status: 'running', progress: { step: 'files', files: 14, file: 3, name: '일정.pptx', chunk: 12, chunks: 80 } })
  let p = await open(owner, tid)
  assert.equal(await T(p, 'goals-again-job').getAttribute('data-status'), 'running')
  await T(p, 'goals-again-job').click()
  await until(async () => (await T(p, 'reread-step').nth(1).textContent()).includes('산출물 3/14 · 일정.pptx (12/80)'), '읽는 중인 것')
  assert.ok((await T(p, 'goals-reread-box').textContent()).includes('3분 됐어요'))
  await shot(p, 'reread-going')
  // stopped: asked of the server once, and said until it has (the stand-in answers as lib/projectGoalJobs.js does)
  const stops = []
  await p.route('**/goals/job', async (r) => { const b = r.request().postDataJSON?.(); if (b?.kind !== 'stop') return r.fallback(); stops.push(b); await r.fulfill({ json: { job: { id: '00000000-0000-4000-8000-000000000001', kind: 'reread', status: 'running', stopping: true, seconds: 1, progress: {} } } }) })
  await T(p, 'reread-halt').click()
  await until(async () => (await T(p, 'reread-halt').textContent()).includes('멈추는 중'), '멈추는 중')
  assert.deepEqual([stops, await T(p, 'reread-halt').isDisabled()], [[{ kind: 'stop' }], true])
  await p.unroute('**/goals/job')
  await T(p, 'goals-sheet-close').click()
  const from = { messageId: x.m1, name: '일정.pptx', place: '2쪽 그림', text: '반품 4/2' }
  const result = { mode: 'reread', rev: b0.rev, read: { messages: 50, files: 4 }, unread: [{ name: '큰 표.xlsx', why: 'limit' }], conflicts: [{ title: first.text, id: first.id, now: {}, dates: [{ due: '2027-04-02', from }] }], unplaced: [],
    ops: [{ op: 'add_initiative', id: 'new:i1', title: '반품 처리', from, by: 'assistant' }, { op: 'add_check', id: 'new:k1', wire: work.id, level: 2, text: '반품 규칙을 정했다', initiative: 'new:i1', from, by: 'assistant' }, { op: 'add_check', id: 'new:k2', wire: work.id, level: 3, text: '반품 상자를 읽는다', initiative: 'new:i1', by: 'assistant' }, { op: 'edit_check', check: work.levels[1].checks[0].id, due: '2027-03-02' }] }
  await rereading(x, { status: 'done', result })
  // (someone fixed something while it was read: what was found still stands)
  assert.equal((await call(owner, 'POST', `${tid}/board/ops`, { rev: b0.rev, ops: [{ op: 'edit_check', check: work.levels[1].checks[0].id, due: '2027-02-20' }] })).status, 200)
  await told(p, tid)
  await until(async () => await T(p, 'goals-again-job').getAttribute('data-status') === 'done', '패널')
  await T(p, 'goals-again-job').click()
  await T(p, 'reread-count').waitFor()
  assert.ok((await T(p, 'reread-count').textContent()).includes('3가지'), '사람이 채운 날짜는 다시 묻지 않는다')
  assert.deepEqual([await T(p, 'reread-partial').count(), await T(p, 'board-bar').count()], [1, 0], '보기 전에는 계획 고치기가 아니다')
  await T(p, 'reread-lay').click()
  await until(async () => (await pending(p)).length === 3, '얹은 것')
  await shot(p, 'reread-pick')
  // the initiative left out: its checkpoints come as everyone's; one more left out
  await T(p, 'reread-pick').nth(0).click()
  await until(async () => (await pending(p)).length === 2, '과제를 뺀 것')
  await T(p, 'reread-pick').nth(2).click()
  await until(async () => (await pending(p)).length === 1, '하나 더 뺀 것')
  assert.deepEqual([(await pending(p))[0].text, (await pending(p))[0].initiative, await T(p, 'reread-pick').evaluateAll((l) => l.map((e) => e.checked))], ['반품 규칙을 정했다', null, [false, true, false]])
  await T(p, 'board-save').click()
  await until(async () => row(await boardOf(owner, tid), 'work').levels[1].checks.length === 2, '저장')
  const now = await boardOf(owner, tid)
  assert.deepEqual([now.initiatives, row(now, 'work').levels[2].checks.length, (await q('select detail->>\'via\' as via from pro_project_changes where id=$1', [now.rev]))[0].via], [[], 1, 'reread'])
  await until(async () => (await T(p, 'reread-start').count()) === 1, '다 본 것은 치운다')
  await done(p)
  // a day chosen of those that differ · nothing to add · a reading that failed
  await rereading(x, { status: 'done', result: { ...result, rev: now.rev, ops: [] } })
  p = await sheet(owner, tid)
  await T(p, 'read-conflicts').locator('summary').click()
  await T(p, 'read-use').click()
  assert.deepEqual((await pending(p)).map((o) => [o.op, o.check, o.due]), [['edit_check', first.id, '2027-04-02']])
  await done(p)
  await rereading(x, { status: 'failed', error: 'timeout' })
  p = await sheet(owner, tid)
  await T(p, 'reread-fail').waitFor()
  await shot(p, 'reread-failed')
  await T(p, 'reread-start').click()
  await until(async () => ['queued', 'running'].includes(await T(p, 'goals-reread-box').getAttribute('data-status')), '다시 읽기')
  await done(p)
  assert.ok(ms.length)
})

test('GBS-S-14 방의 카드', { skip }, async () => {
  const BC = await import('../lib/projectBoardChat.js'), { owner, mate, tid, ms } = await project()
  const move = (level) => ({ ops: [op({ op: 'set_target', item: 'm2', wire: 'w4', level })], asks: [], note: '2차 시연의 프로덕트를 옮길게요.' }), offer = () => BC.offer(owner, { threadId: tid, said: '2차 시연을 옮겨 줘', args: { request: '2차 시연을 옮겨 줘' }, own: true }).then((x) => JSON.parse(JSON.stringify(x)))
  const target = async () => { const b = await boardOf(owner, tid); return b.targets[ms[1]][row(b, 'result').id] }
  answers = [move(4)]
  const card = await offer(), other = await open(mate, tid, { me: mate.id, card })
  assert.deepEqual([await T(other, 'board-card-lines').locator('li').count(), await T(other, 'board-card-save').count()], [1, 0])
  await done(other)
  const p = await open(owner, tid, { me: owner.id, card })
  await shot(p, 'card')
  // looked at on the board, put away, then saved from the card
  await T(p, 'board-card-open').click()
  await until(async () => (await T(p, 'project-board').count()) && (await pending(p)).length === 1, '보드에서 보기')
  await T(p, 'goals-sheet-close').click(); await T(p, 'goals-leave-go').click()
  assert.equal(await target(), 3)
  await T(p, 'board-card-save').click()
  await until(async () => await T(p, 'board-card').getAttribute('data-state') === 'saved', '저장')
  assert.equal(await target(), 4)
  await done(p)
  // asked, answered, and the board moved on before the save
  answers = [{ ops: [], asks: [{ text: '몇 단계까지 옮길까요?', options: [{ text: '', wire: 'w4', level: 2, item: null }, { text: '', wire: 'w4', level: 3, item: null }] }], note: '' }, move(2), move(2)]
  const ask = await offer(), a = await open(owner, tid, { me: owner.id, card: ask })
  await shot(a, 'card-ask')
  await T(a, 'board-card-option').first().click()
  await until(async () => await T(a, 'board-card').getAttribute('data-state') === 'pending', '답')
  const b = await boardOf(owner, tid)
  await call(owner, 'POST', `${tid}/board/ops`, { rev: b.rev, ops: [{ op: 'edit_check', check: row(b, 'work').levels[0].checks[0].id, text: '그사이 고친 글' }] })
  await T(a, 'board-card-save').click()
  await T(a, 'board-card-look').click()
  await until(async () => await T(a, 'board-card').getAttribute('data-state') === 'pending', '다시 보기')
  await T(a, 'board-card-cancel').click()
  await until(async () => await T(a, 'board-card').getAttribute('data-state') === 'cancelled', '취소')
  assert.equal(await target(), 4)
  await done(a)
  // a server stopped while it saved: soon after there is nothing to press; later the same button is back, and it does not say it was undone
  answers = [move(3)]
  const m = await offer(), leave = async (ms) => (await q(`update pro_messages set content = jsonb_set(content, '{boardSay}', content->'boardSay' || $2::jsonb) where id=$1 returning *`, [m.id, JSON.stringify({ state: 'saving', since: new Date(Date.now() - ms).toISOString(), until: new Date(Date.now() - ms + BC.HELD.save).toISOString(), was: { state: 'pending', choice: 'save' } })]))[0]
  const soon = await open(owner, tid, { me: owner.id, card: await leave(5000) })
  assert.deepEqual([await T(soon, 'board-card-done').count(), await T(soon, 'board-card-save').count()], [1, 0])
  await done(soon)
  const late = await open(owner, tid, { me: owner.id, card: await leave(BC.HELD.save + 5000) })
  assert.deepEqual([await T(late, 'board-card-left').count(), await T(late, 'board-card-cancel').count()], [1, 0])
  await shot(late, 'card-left')
  await T(late, 'board-card-save').click()
  await until(async () => await T(late, 'board-card').getAttribute('data-state') === 'saved', '다시 눌러 저장')
  assert.equal(await target(), 3)
  await done(late)
})

test('GBS-S-11 휴대폰 · 영어 · 밤', { skip }, async () => {
  const { owner, mate, tid } = await project()
  const wide = (p) => p.evaluate(() => { const g = document.querySelector('.gbody'); return [document.scrollingElement.scrollWidth - innerWidth, g.scrollWidth - g.clientWidth] })
  const ph = await sheet(owner, tid, { phone: true })
  assert.deepEqual((await wide(ph)).filter((x) => x > 1), [])
  await shot(ph, 'phone-top')
  await ph.locator('.gbody').evaluate((e) => { e.scrollTop = e.scrollHeight })
  await shot(ph, 'phone-end')
  await done(ph)
  for (const u of [owner, mate]) {
    const en = await sheet(u, tid, { lang: 'en' })
    await T(en, 'goals-history').locator('summary').click()
    const left = () => T(en, 'goals-sheet').evaluate((el) => {
      const out = [], w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT)
      while (w.nextNode()) if (/[가-힣]/.test(w.currentNode.data) && !w.currentNode.parentElement.closest('[data-no-i18n]')) out.push(w.currentNode.data.trim())
      for (const e of el.querySelectorAll('[aria-label], [placeholder], [title]')) if (!e.closest('[data-no-i18n]')) for (const a of ['aria-label', 'placeholder', 'title']) if (/[가-힣]/.test(e.getAttribute(a) || '')) out.push(`${a}: ${e.getAttribute(a)}`)
      return out
    })
    for (let i = 0; i < 20 && (await left()).length; i++) await en.waitForTimeout(100)
    assert.deepEqual(await left(), [])
    await shot(en, u === owner ? 'english' : 'english-reader')
    await done(en)
  }
  const d = await sheet(owner, tid, { dark: true })
  await shot(d, 'dark')
  await d.locator('.gbody').evaluate((e) => { e.scrollTop = e.scrollHeight })
  await shot(d, 'dark-end')
  await done(d)
})
