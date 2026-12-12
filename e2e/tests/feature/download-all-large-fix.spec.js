// 「모두 내려받기」 — 큰 묶음(동영상)도 기기 메모리에 담지 않고 받기 · 읽지 못한 파일은 빼고 알리기 (변경 openspec/changes/download-all-large-fix,
// 스펙 specs/chat-artifacts 「산출물을 한꺼번에 zip 하나로 내려받는다」). 2026-12-10 19:17 운영 · 태블릿: 산출물 59개(동영상 셋)에서 「모두 내려받기」
// → 「내려받지 못했어요 — 연결을 확인하고 다시 시도해 주세요.」.
//   F-DLF-00 태블릿 1200: 59개 · 동영상 셋(약 140 MB) · 느린 연결 · 받는 도중 탭이 2분 넘게 멈춤(백그라운드) → 그래도 받아지고, 페이지가 묶음을 메모리에
//            담지 않는다(고치기 전 코드: 134 MB 묶음에 페이지 메모리 +160 MB)
//   F-DLF-01 휴대폰 390: 같은 프로젝트에서 받는 도중 저장소의 파일 하나가 사라짐 → 나머지는 받아지고 그 파일은 이름과 함께 「읽지 못해 뺐어요」
//            (고치기 전: 서버가 zip 전체를 끊었고 페이지는 「받는 중 99%」에서 끝나지 않음)
//   (진단 · DLF_DIAG=1: 예전 길 POST /api/artifacts/zip 의 첫 응답 시간과, 받는 쪽이 2분 넘게 읽지 않을 때)
//   고치기 전 기록: openspec/specs/chat-artifacts/e2e/results/download-all-large-fix-before.txt
//   F-DLF-02 휴대폰 390(밝은 · 밤): 동영상을 더해 수백 MB(약 320 MB · 63개) → 「만드는 중 N/M」 진행 뒤 브라우저의 내려받기로 받아 풀어 확인
//   F-DLF-03 태블릿 1200 밤 · PC 1280: 진행 · 결과 · 읽지 못한 파일 안내의 자리(상자 안 · 오른쪽 목록)
//   F-DLF-04 HTTP: 서명 주소 — 로그인 없이 그 파일만 · 바꾼 서명 403 · 이어 받기(Range 206) · 남의 묶음 상태 404 · 새 묶음을 만들면 예전 주소 410
//            (만료 시각이 지난 뒤의 410 은 server/test/artifactsZipJobs.test.js DLF-I-01 — 이 스택은 기본 15분)
// 자기 스택(lib/localStack.js: 회사 download-all-large-fix 의 BFF + Vite)을 띄우고 지운다. 가짜 모델 · 가짜 deepagents 는 이 파일이 빈 포트에 띄운다
// (artifacts-download-all.spec.js 와 같은 방법). 동영상은 무작위 바이트(이 맥의 저장소는 파일 하나 50 MB 까지 — 동영상 하나 45 MB). 사람 · 회사는
// 지어낸 것이다(윤가람 · 정하윤 · 문태오, 가나정밀).
//   cd e2e && RT_WORKERS=1 npx playwright test --project=feature tests/feature/download-all-large-fix.spec.js
import { test, expect as baseExpect } from '@playwright/test'
import http from 'node:http'
import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { createRequire } from 'node:module'
import { startStack, REPO } from '../../lib/localStack.js'

test.describe.configure({ mode: 'serial', timeout: 900_000 })
const expect = baseExpect.configure({ timeout: 30_000 })
test.use({ actionTimeout: 60_000, navigationTimeout: 120_000 })
const JSZip = createRequire(path.join(REPO, 'server/package.json'))('jszip')
const SHOTS = path.join(REPO, 'openspec/specs/chat-artifacts/e2e/results')
const DESK = { viewport: { width: 1280, height: 860 }, locale: 'ko-KR' }
const TABLET = { viewport: { width: 1200, height: 1600 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true, locale: 'ko-KR' }
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'ko-KR' }
const NOWHERE = 'http://127.0.0.1:9'
const TENANT = 'download-all-large-fix'
const TITLE = '가나정밀 교육 영상'
const ZIPNAME = `${TITLE} 산출물.zip`
const FAILED = '내려받지 못했어요 — 연결을 확인하고 다시 시도해 주세요.'
const MB = 1024 * 1024
const { PGPT_ROOT } = await import(path.join(REPO, 'server/lib/paths.js'))
const WORKSPACE = path.join(PGPT_ROOT, 'services/deepagents/workspace', TENANT)

// ---- the project's files: 56 small ones in folders (documents, pictures, captions) and 3 videos — 59, as the 19:17 photo ----
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAFklEQVR4nGP8z8DAwMDAxMDAwMDAAAANHQEDasKb6QAAAABJRU5ErkJggg==', 'base64')
const rand = (n) => crypto.randomBytes(n)
const FILES = {}
for (let i = 1; i <= 20; i++) FILES[`강의자료/${String(i).padStart(2, '0')}장/요약.md`] = `# ${i}장 요약\n\n- 스펙 주도 개발 ${i}\n`
for (let i = 1; i <= 16; i++) FILES[`화면/${String(i).padStart(2, '0')}-screen.png`] = PNG
for (let i = 1; i <= 12; i++) FILES[`실습/${String(i).padStart(2, '0')}-과제.md`] = `# 과제 ${i}\n\n${'설명 '.repeat(40 * i)}\n`
for (let i = 1; i <= 5; i++) FILES[`자막/demo-${i}.srt`] = `1\n00:00:0${i},000 --> 00:00:0${i + 1},000\n안녕하세요 ${i}\n`
FILES['README.md'] = `# ${TITLE}\n`
FILES['demo-report.md'] = '# 시연 보고\n\n영상 셋을 만들었어요.\n'
FILES['일정.md'] = '# 일정\n\n- 12. 23.(수) 1차 시연\n'
FILES['demo.mp4'] = rand(45 * MB)
FILES['영상/demo.mp4'] = rand(45 * MB)
FILES['demo.webm'] = rand(44 * MB)
// F-DLF-02: the second turn's videos (4 × 45 MB) — 63 files, about 320 MB
const MORE = { '영상/추가/1부.mp4': rand(45 * MB), '영상/추가/2부.mp4': rand(45 * MB), '영상/추가/3부.mp4': rand(45 * MB), '영상/추가/4부.webm': rand(45 * MB) }
const bytesOf = (o) => Object.values(o).reduce((n, v) => n + Buffer.byteLength(v), 0)

// ---- the fake model: the router always says DELEGATE; the plan card a light plan; a judge its last option; the project's title ----
function answerLlm(b) {
  const all = (b.messages || []).map((m) => (typeof m.content === 'string' ? m.content : '')).join('\n')
  const sys = String(b.messages?.[0]?.content || '')
  if (b.logprobs) {
    const options = [...all.matchAll(/^([A-Z])\) (.+)$/gm)].map((m) => ({ letter: m[1], label: m[2] }))
    const pick = (options.at(-1) || { letter: 'A' }).letter
    const other = options.find((o) => o.letter !== pick)?.letter || 'Z'
    return { choices: [{ message: { content: pick }, logprobs: { content: [{ token: pick, logprob: Math.log(0.88), top_logprobs: [{ token: pick, logprob: Math.log(0.88) }, { token: other, logprob: Math.log(0.12) }] }] } }] }
  }
  let content = b.response_format ? '{}' : 'OK'
  if (sys.includes('what you understood and how the work will go')) content = JSON.stringify({ understood: '요청한 자료를 만들려는 것으로 이해했어요.', steps: ['자료 만들기'], tier: 'light', certainty: 'sure' })
  else if (b.tools) content = 'DELEGATE'
  else if (/프로젝트 제목|project title/.test(sys)) content = TITLE
  return { choices: [{ message: { role: 'assistant', content }, finish_reason: 'stop' }] }
}

// ---- the fake deepagents: writes the project's files in its folder and leaves them in the room's storage (as deepagents uploads a room) ----
let admin
const SAFE = /^[A-Za-z0-9_/!\-.*'() &$@=;:+,?]*$/
const seg = (s) => (SAFE.test(s) && !s.startsWith('__u8__') ? s : `__u8__${Buffer.from(s, 'utf8').toString('base64url')}`)
const seedKey = (rel) => (rel.includes('/') ? `__u8__${Buffer.from(rel, 'utf8').toString('base64url')}` : seg(rel))
const walk = (root, sub = '') => fs.readdirSync(path.join(root, sub), { withFileTypes: true }).flatMap((e) => (e.name === '.git' ? [] : e.isDirectory() ? walk(root, sub ? `${sub}/${e.name}` : e.name) : [sub ? `${sub}/${e.name}` : e.name]))
async function uploadRoom(container, local) {
  admin ||= (await import(path.join(REPO, 'server/lib/supa.js'))).admin
  const m = /^\/workspace\/\.bpmn\/([^/]+)\/(.*)$/.exec(container)
  const prefix = `skills/${TENANT}/${m[1]}/${m[2].split('/').map(seg).join('/')}`
  for (const rel of walk(local)) {
    const { error } = await admin.storage.from('files').upload(`${prefix}/${seedKey(rel)}`, fs.readFileSync(path.join(local, rel)), { upsert: true, contentType: 'application/octet-stream' })
    if (error) throw new Error(`room upload ${rel}: ${error.message}`)
  }
}
async function runAgent(body, res) {
  const say = (o) => { if (!res.writableEnded) res.write(`data: ${JSON.stringify(o)}\n\n`) }
  const conv = body.conversation_id || `dlf-${Date.now().toString(36)}`
  res.write(`event: metadata\ndata: ${JSON.stringify({ conversation_id: conv })}\n\n`)
  const msg = String(body.message || '')
  const container = /(\/workspace\/\.bpmn\/[^\s'"]+\/folders\/[^\s'")]+)/.exec(msg)?.[1]
  const local = container && path.join(WORKSPACE, container.slice('/workspace/'.length))
  const first = msg.split('\n')[0]
  const set = first.includes('교육 자료 만들어') ? FILES : first.includes('영상 더 만들어') ? MORE : null
  let answer = '알겠어요.'
  if (local && set) {
    say({ type: 'tool_start', tool: 'write_file', input: { file_path: container } })
    for (const [rel, data] of Object.entries(set)) { fs.mkdirSync(path.dirname(path.join(local, rel)), { recursive: true }); fs.writeFileSync(path.join(local, rel), data) }
    await uploadRoom(container, local)
    say({ type: 'tool_end', tool: 'write_file', output: 'ok' })
    for (const rel of Object.keys(set)) say({ type: 'file_artifact', name: rel.split('/').pop(), path: `${container}/${rel}`, ext: rel.split('.').pop() })
    answer = set === FILES ? '교육 자료와 시연 영상을 만들었어요.' : '영상을 더 만들었어요.'
  }
  say({ type: 'token', content: answer })
  say({ type: 'done', content: answer })
  res.end()
}

let servers = []
const listen = (srv) => new Promise((ok, no) => srv.once('error', no).listen(0, '127.0.0.1', () => { servers.push(srv); ok(srv.address().port) }))
const bodyOf = (req) => new Promise((ok) => { let raw = ''; req.on('data', (c) => { raw += c }); req.on('end', () => { try { ok(JSON.parse(raw)) } catch { ok({}) } }) })
let S, GARAM, HAYUN, TAEO, PRJ
const extra = []   // cards this file added — removed after each
async function call(who, method, p, body, { raw = false, headers = {} } = {}) {
  const r = await fetch(`http://127.0.0.1:${S.apiPort}/api${p}`, { method, headers: { ...(who ? { Authorization: `Bearer ${who.token}` } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}), ...headers }, body: body ? JSON.stringify(body) : undefined })
  if (raw) return r
  const t = await r.text()
  let j = t
  try { j = JSON.parse(t) } catch { /* text or a stream */ }
  return { status: r.status, body: j }
}
const fileIds = async () => (await S.q(`select id from pro_messages where thread_id=$1 and kind='file' order by created_at desc`, [PRJ.id])).map((r) => r.id)
const turn = async (text, count) => {
  const r = await call(GARAM, 'POST', `/threads/${PRJ.id}/messages`, { text })
  expect(r.status).toBe(200)
  await expect.poll(async () => (await fileIds()).length, { timeout: 300_000, intervals: [2000] }).toBe(count)
}

test.beforeAll(async ({ browser }) => {
  test.setTimeout(900_000)
  fs.mkdirSync(SHOTS, { recursive: true })
  const port = await listen(http.createServer(async (req, res) => {
    const b = await bodyOf(req)
    if (/\/chat\/completions$/.test(req.url)) { res.writeHead(200, { 'content-type': 'application/json' }); return res.end(JSON.stringify(answerLlm(b))) }
    if (!req.url.startsWith('/chat/stream')) { res.writeHead(200, { 'content-type': 'application/json' }); return res.end(req.url.startsWith('/chat/stop') ? '{"stopped":false}' : '[]') }
    res.writeHead(200, { 'content-type': 'text/event-stream' })
    runAgent(b, res).catch((e) => { console.warn('[fake agent]', e.message); res.end() })
  }))
  S = await startStack({ tenant: TENANT, apiFrom: 8870, webFrom: 5270, env: {
    PRO_LLM_BASE_URL: `http://127.0.0.1:${port}/v1`, PRO_LLM_API_KEY: 'fake', PRO_LLM_KEYS: 'off',
    PRO_LLM_MODEL: 'main-fake', PRO_LLM_FAST_MODEL: 'fast-fake', PRO_LLM_FRONT_MODEL: 'front-fake', PRO_LLM_ODDS_MODEL: 'fast-fake',
    PRO_DEEPAGENTS_URL: `http://127.0.0.1:${port}`, PRO_CONTEXT_ROUTER_URL: '', PRO_COMPLETION_URL: NOWHERE, PRO_JUDGE_URL: NOWHERE, PRO_JUDGE_LLM: '0', PRO_EMBED_URL: '',
    ...(process.env.DLF_ENV ? JSON.parse(process.env.DLF_ENV) : {}),
  } })
  console.log(`[download-all-large-fix] stack on BFF ${S.apiPort} · web ${S.webPort}`)
  const again = async (fn) => { for (let i = 0; ; i++) { try { return await fn() } catch (e) { if (i >= 4 || e.status) throw e; await new Promise((r) => setTimeout(r, 3000)) } } }
  GARAM = await again(() => S.person(`pro-dlf-${TENANT}-owner@uengine.org`, '윤가람'))
  HAYUN = await again(() => S.person(`pro-dlf-${TENANT}-hayun@uengine.org`, '정하윤'))
  TAEO = await again(() => S.person(`pro-dlf-${TENANT}-taeo@uengine.org`, '문태오'))
  for (const p of [GARAM, HAYUN, TAEO]) await again(() => S.join(p))
  PRJ = (await call(GARAM, 'POST', '/threads', { text: TITLE })).body
  await S.q(`insert into pro_project_members (thread_id, user_id, state, invited_by, tenant_id) values ($1,$2,'accepted',$3,$4)`, [PRJ.id, HAYUN.id, GARAM.id, TENANT])
  await turn('가나정밀 교육 자료 만들어 줘', Object.keys(FILES).length)
  const w = await open(browser, GARAM, DESK)
  await w.goto(`/projects/${PRJ.id}`, { timeout: 300_000 })
  await w.locator('[data-test="chat-composer"]').first().waitFor({ timeout: 300_000 }).catch(() => {})
  await w.context().close()
})
test.afterEach(async () => {
  while (extra.length) await S.q('delete from pro_messages where id=$1', [extra.pop()]).catch(() => {})
})
test.afterAll(async () => {
  for (const s of servers) await new Promise((ok) => s.close(ok))
  servers = []
  if (!S) return
  fs.mkdirSync(path.join(REPO, 'e2e/reports'), { recursive: true })
  fs.writeFileSync(path.join(REPO, 'e2e/reports', `bff-${TENANT}.log`), S.logs.join(''))
  const keys = (await S.q(`select name from storage.objects where bucket_id='files' and (starts_with(name, $1) or starts_with(name, $2))`, [`skills/${TENANT}/`, `e2e-${TENANT}/`]).catch(() => [])).map((r) => r.name)
  if (keys.length) { admin ||= (await import(path.join(REPO, 'server/lib/supa.js'))).admin; for (let i = 0; i < keys.length; i += 100) await admin.storage.from('files').remove(keys.slice(i, i + 100)).catch(() => {}) }
  fs.rmSync(WORKSPACE, { recursive: true, force: true })
  for (const p of [GARAM, HAYUN, TAEO].filter(Boolean)) {
    await S.q('delete from pro_threads where user_id=$1', [p.id]).catch(() => {})
    await S.q(`delete from context_threads where tenant_id=$1 and (user_id=$2 or user_id like $3)`, [TENANT, p.id, `${p.id}/project/%`]).catch(() => {})
    await S.q('delete from pro_profile where user_id=$1', [p.id]).catch(() => {})
  }
  await S.q('delete from pro_project_members where tenant_id=$1', [TENANT]).catch(() => {})
  await S.q('delete from chats where id in (select id from chat_rooms where tenant_id=$1)', [TENANT]).catch(() => {})
  await S.q('delete from chat_rooms where tenant_id=$1', [TENANT]).catch(() => {})
  await S.q('delete from notifications where tenant_id=$1', [TENANT]).catch(() => {})
  await S.q('delete from pro_team_members where tenant_id=$1', [TENANT]).catch(() => {})
  await S.q('delete from users where tenant_id=$1', [TENANT]).catch(() => {})
  await S.stop()
})

async function open(browser, who, opts, { theme = 'light', view = 'folders' } = {}) {
  const ctx = await browser.newContext({ ...opts, baseURL: S.web, acceptDownloads: true })
  await ctx.addInitScript(([s, th, v]) => {
    if (window.top !== window) return
    localStorage.setItem('pgpt-pro-session', s)
    localStorage.setItem('pgpt-pro-theme', th)
    localStorage.setItem('pgl-lang', 'ko')
    localStorage.setItem('pgl-install', JSON.stringify({ never: true }))
    localStorage.setItem('pgl-artifact-view', v)
  }, [JSON.stringify(who.session), theme, view])
  const p = await ctx.newPage()
  p.errors = []
  p.on('pageerror', (e) => p.errors.push(String(e?.message || e)))
  return p
}
const calm = (p) => p.evaluate(() => Promise.race([Promise.all(document.getAnimations().filter((a) => a.effect?.getComputedTiming?.().iterations !== Infinity).map((a) => a.finished.catch(() => {}))), new Promise((ok) => setTimeout(ok, 1500))]))
const shot = async (p, name) => { await calm(p); await p.waitForTimeout(200); await p.screenshot({ path: path.join(SHOTS, `${name}.png`), timeout: 60_000 }) }
const noSideScroll = async (p) => expect(await p.evaluate(() => document.scrollingElement.scrollWidth)).toBeLessThanOrEqual(await p.evaluate(() => window.innerWidth) + 1)
const inside = async (p, loc) => { const b = await loc.boundingBox(); const w = await p.evaluate(() => window.innerWidth); expect(b.x).toBeGreaterThanOrEqual(-1); expect(b.x + b.width).toBeLessThanOrEqual(w + 1) }
async function pileBox(p) {
  await calm(p)
  const box = p.locator('[data-test="pile-box"]')
  if (!(await box.isVisible())) await p.locator('[data-test="pile"]').click({ force: true, timeout: 60_000 })
  await expect(box).toBeVisible({ timeout: 60_000 })
  return box
}
// a download: saved by the browser (no new window), under its name — read back: its files (sha256 · size of each) and whether every non-ASCII
// name says UTF-8 (general purpose bit 11 of the local headers)
async function zipOf(dl) {
  const file = await dl.path()
  const buf = fs.readFileSync(file)
  const z = await JSZip.loadAsync(buf)
  const out = {}
  for (const f of Object.values(z.files).filter((f) => !f.dir)) { const b = await f.async('nodebuffer'); out[f.name] = { sha: crypto.createHash('sha256').update(b).digest('hex'), size: b.length } }
  // (the central directory — the videos' random bytes would look like headers to a scan of the whole file)
  const names = []
  let end = buf.length - 22
  while (end >= 0 && buf.readUInt32LE(end) !== 0x06054b50) end--
  for (let i = buf.readUInt32LE(end + 16), k = buf.readUInt16LE(end + 10); k > 0; k--) {
    const flags = buf.readUInt16LE(i + 8), n = buf.readUInt16LE(i + 28), x = buf.readUInt16LE(i + 30), c = buf.readUInt16LE(i + 32), raw = buf.subarray(i + 46, i + 46 + n)
    if (!raw.toString('utf8').endsWith('/')) names.push({ name: raw.toString('utf8'), utf8: !!(flags & 0x0800), ascii: raw.every((b) => b < 0x80) })
    i += 46 + n + x + c
  }
  return { name: dl.suggestedFilename(), size: buf.length, files: out, names }
}
const shaOf = (v) => crypto.createHash('sha256').update(Buffer.from(v)).digest('hex')
// the zip holds these files, as the project's folder has them (paths, 한글 names, contents)
function holds(zip, want) {
  for (const [rel, data] of Object.entries(want)) {
    const got = zip.files[rel.normalize('NFC')]
    expect(got, `zip 안에 ${rel}`).toBeTruthy()
    expect(got.sha, rel).toBe(shaOf(data))
  }
  for (const h of zip.names) if (!h.ascii) expect(h.utf8, `UTF-8 이름 표시 · ${h.name}`).toBe(true)
}
// the page's own memory (its JavaScript heap and the backing stores of its array buffers): sampled until stop() → the peak over the start
async function memoryWatch(p) {
  const cdp = await p.context().newCDPSession(p)
  const now = async () => { const h = await cdp.send('Runtime.getHeapUsage'); return (h.usedSize || 0) + (h.backingStorageSize || 0) + (h.embedderHeapUsedSize || 0) }
  await cdp.send('HeapProfiler.collectGarbage').catch(() => {})
  const base = await now()
  let peak = base, on = true
  const loop = (async () => { while (on) { try { peak = Math.max(peak, await now()) } catch { /* frozen or gone */ } await new Promise((r) => setTimeout(r, 250)) } })()
  return { cdp, base, stop: async () => { on = false; await loop; return { base, peak, grew: peak - base } } }
}
// a slow connection (a tablet on the road): the page's requests and what it downloads, bytes a second
const slow = (cdp, bps) => cdp.send('Network.enable').then(() => cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 40, downloadThroughput: bps, uploadThroughput: 2 * MB }))
// what the page says about its download (the box's line under its head, or the note beside the pile)
const noteOf = (p) => p.locator('[data-test="pile-dl-note"]').first()
// → 'download' (with it) or the failure line the page showed — whichever comes first
async function outcome(p, ms) {
  const dl = p.waitForEvent('download', { timeout: ms }).then((d) => ({ dl: d })).catch(() => null)
  const fail = p.getByText(FAILED).first().waitFor({ timeout: ms }).then(() => ({ failed: FAILED })).catch(() => null)
  return (await Promise.race([dl.then((x) => x || fail), fail.then((x) => x || dl)])) || { none: true }
}
// every text the page's note and button showed while it worked (a progress line may last less than a screenshot takes)
async function sayings(p) {
  await p.evaluate(() => {
    window.__said = []
    const look = () => { for (const el of document.querySelectorAll('[data-test="pile-dl-note"], [data-test="pile-download-all"], [data-testid="artifact-dl-note"]')) { const t = el.textContent.trim(); if (t && window.__said.at(-1) !== t) window.__said.push(t) } }
    new MutationObserver(look).observe(document.body, { subtree: true, childList: true, characterData: true })
  })
  return () => p.evaluate(() => window.__said)
}
const log = []
const note = (s) => { log.push(s); console.log(`[F-DLF] ${s}`) }
test.afterAll(() => { if (log.length) fs.writeFileSync(path.join(REPO, 'e2e/reports', `dlf-${process.env.DLF_TAG || 'run'}.txt`), `${log.join('\n')}\n`) })

test('F-DLF-00 태블릿 1200: 59개 · 동영상 셋 · 느린 연결 · 받는 도중 탭이 2분 넘게 멈춰도 받아지고, 페이지가 묶음을 메모리에 담지 않는다', async ({ browser }) => {
  const p = await open(browser, GARAM, TABLET)
  await p.goto(`/projects/${PRJ.id}`)
  const box = await pileBox(p)
  await expect(box.locator('[data-test="pile-outputs"]')).toContainText(`이 프로젝트의 산출물 ${Object.keys(FILES).length}개`)
  const mem = await memoryWatch(p)
  // (about 140 MB at 4 MB a second: half a minute and more on the wire — the tab is put away while it is on the way)
  await slow(mem.cdp, 4 * MB)
  const t0 = Date.now()
  const res = outcome(p, 600_000)
  await box.locator('[data-test="pile-download-all"]').click()
  await expect(noteOf(p)).toContainText(/받는 중|만드는 중|묶는 중|내려받기를 시작/, { timeout: 120_000 })
  note(`00 진행이 보임 ${(Date.now() - t0) / 1000}s · ${await noteOf(p).innerText()}`)
  await shot(p, 'f-dlf-00-progress-tablet-1200')
  // the tab goes to the background (a phone's Chrome freezes it) for longer than the server waits for a reader (2 minutes)
  await mem.cdp.send('Page.setWebLifecycleState', { state: 'frozen' })
  await new Promise((r) => setTimeout(r, 140_000))
  await mem.cdp.send('Page.setWebLifecycleState', { state: 'active' })
  const got = await res
  const m = await mem.stop()
  note(`00 결과 ${(Date.now() - t0) / 1000}s · ${got.failed ? `실패 「${got.failed}」` : got.dl ? '내려받음' : '아무것도'} · 페이지 메모리 ${Math.round(m.base / MB)} → 최고 ${Math.round(m.peak / MB)} MB (+${Math.round(m.grew / MB)} MB)`)
  await shot(p, 'f-dlf-00-after-tablet-1200')
  expect(got.failed, '「연결을 확인」으로 실패하지 않는다').toBeUndefined()
  expect(got.dl, '브라우저가 zip 을 내려받는다').toBeTruthy()
  const zip = await zipOf(got.dl)
  expect(zip.name).toBe(ZIPNAME)
  expect(Object.keys(zip.files).length).toBe(Object.keys(FILES).length)
  holds(zip, FILES)
  note(`00 zip ${Math.round(zip.size / MB)} MB · 파일 ${Object.keys(zip.files).length}개`)
  // the page never held the bundle: its memory grew by far less than the zip (≈ 140 MB)
  expect(m.grew, `페이지 메모리 증가 ${Math.round(m.grew / MB)} MB`).toBeLessThan(40 * MB)
  expect(p.context().pages().length).toBe(1)
  await p.context().close()
})

test('F-DLF-01 휴대폰 390: 받는 도중 저장소의 파일 하나가 사라져도 나머지는 받아지고, 그 파일은 이름과 함께 알린다', async ({ browser }) => {
  admin ||= (await import(path.join(REPO, 'server/lib/supa.js'))).admin
  const cfg = (await import(path.join(REPO, 'server/config.js'))).config
  // a card whose file is only in storage — the oldest, so the zip comes to it last
  const key = `e2e-${TENANT}/memo/${Date.now()}.md`
  const { error } = await admin.storage.from('files').upload(key, Buffer.from('# 지난주 메모\n'), { upsert: true, contentType: 'text/markdown' })
  expect(error).toBeNull()
  const [gone] = await S.q(`insert into pro_messages (thread_id, role, kind, content, created_at) values ($1,'agent','file',$2, now() - interval '30 days') returning id`,
    [PRJ.id, { name: '지난주 메모.md', url: `${cfg.supabaseUrl}/storage/v1/object/public/files/${key}`, ext: 'md' }])
  extra.push(gone.id)
  const p = await open(browser, GARAM, PHONE)
  await p.goto(`/projects/${PRJ.id}`)
  const box = await pileBox(p)
  await expect(box.locator('[data-test="pile-outputs"]')).toContainText(`${Object.keys(FILES).length + 1}개`)
  const cdp = await p.context().newCDPSession(p)
  await slow(cdp, 4 * MB)
  const res = outcome(p, 600_000)
  await box.locator('[data-test="pile-download-all"]').click()
  await expect(noteOf(p)).toContainText(/받는 중|만드는 중|묶는 중/, { timeout: 120_000 })
  // its file goes from storage while the download is on its way
  await admin.storage.from('files').remove([key])
  note('01 저장소에서 지움 — 받는 중')
  const got = await res
  note(`01 결과 · ${got.failed ? `실패 「${got.failed}」` : got.dl ? '내려받음' : '아무것도'}`)
  await shot(p, 'f-dlf-01-gone-phone-390')
  expect(got.failed, '「연결을 확인」으로 실패하지 않는다').toBeUndefined()
  expect(got.dl).toBeTruthy()
  const zip = await zipOf(got.dl)
  holds(zip, FILES)
  // the memo either made it before it went (read whole) or is named as left out — never a broken or empty one
  if (zip.files['지난주 메모.md']) expect(zip.files['지난주 메모.md'].sha).toBe(shaOf('# 지난주 메모\n'))
  else await expect(noteOf(p)).toContainText(/1개는 읽지 못해 뺐어요.*지난주 메모\.md/)
  note(`01 zip 파일 ${Object.keys(zip.files).length}개 · 안내 「${await noteOf(p).innerText().catch(() => '')}」`)
  await p.context().close()
})

// 진단(DLF_DIAG=1 일 때만): 이 변경 전 화면이 쓰던 길(POST /api/artifacts/zip — 만들면서 바로 보냄)을 HTTP 로 재 본다 — 첫 바이트까지의 시간(앞단
// 프록시의 「응답 머리까지」 한도와 견줌), 받는 쪽이 2분 넘게 읽지 않으면(휴대폰 브라우저가 백그라운드 탭을 멈출 때) 서버가 연결을 끊는지
test('F-DLF-00 진단(HTTP): 바로 보내는 zip — 첫 응답까지의 시간 · 받는 쪽이 2분 넘게 읽지 않을 때', async () => {
  test.skip(!process.env.DLF_DIAG, '진단은 DLF_DIAG=1 일 때만')
  const ids = await fileIds()
  const t0 = Date.now()
  const r = await call(GARAM, 'POST', '/artifacts/zip', { ids, name: TITLE }, { raw: true })
  note(`진단 첫 응답 ${r.status} · ${(Date.now() - t0) / 1000}s · X-Zip-Bytes ${r.headers.get('x-zip-bytes')} · X-Zip-Count ${r.headers.get('x-zip-count')}`)
  expect(r.status).toBe(200)
  const reader = r.body.getReader()
  let got = 0
  got += (await reader.read()).value?.length || 0
  note(`진단 첫 조각 뒤 읽기를 멈춤 · ${got} B`)
  await new Promise((ok) => setTimeout(ok, 135_000))
  let err = null
  try { for (;;) { const { done, value } = await reader.read(); if (done) break; got += value.length } } catch (e) { err = e }
  note(`진단 135초 뒤 다시 읽음 → ${err ? `끊김(${err.cause?.code || err.code || err.name}: ${String(err.cause?.message || err.message).slice(0, 80)})` : '끝까지 받음'} · 받은 양 ${Math.round(got / MB)} MB / ${Math.round(Number(r.headers.get('x-zip-bytes')) / MB)} MB`)
})

test('F-DLF-02 휴대폰 390(밝은 · 밤): 동영상을 더해 수백 MB(63개) — 「만드는 중 N/M」 뒤 브라우저의 내려받기로 받는다', async ({ browser }) => {
  await turn('가나정밀 영상 더 만들어 줘', Object.keys(FILES).length + Object.keys(MORE).length)
  const ALL = { ...FILES, ...MORE }
  const n = Object.keys(ALL).length
  note(`02 묶음 ${n}개 · ${Math.round(bytesOf(ALL) / MB)} MB`)
  for (const theme of ['light', 'dark']) {
    const p = await open(browser, GARAM, PHONE, { theme })
    await p.goto(`/projects/${PRJ.id}`)
    const box = await pileBox(p)
    await expect(box.locator('[data-test="pile-outputs"]')).toContainText(`이 프로젝트의 산출물 ${n}개`)
    const said = await sayings(p)
    const mem = await memoryWatch(p)
    const res = outcome(p, 600_000)
    await box.locator('[data-test="pile-download-all"]').click()
    // the progress, said by the server's state: shot while it shows
    await expect(noteOf(p)).toContainText(/만드는 중 \d+\/\d+|묶는 중 \d+%|내려받기를 시작/, { timeout: 120_000 })
    const now = await noteOf(p).innerText()
    if (/만드는 중|묶는 중/.test(now)) {
      await inside(p, noteOf(p))
      await inside(p, box.locator('[data-test="pile-download-all"]'))
      await noSideScroll(p)
      await p.screenshot({ path: path.join(SHOTS, `f-dlf-02-progress-phone-390-${theme}.png`) })
    }
    const got = await res
    const m = await mem.stop()
    expect(got.failed).toBeUndefined()
    expect(got.dl).toBeTruthy()
    const zip = await zipOf(got.dl)
    expect(zip.name).toBe(ZIPNAME)
    expect(Object.keys(zip.files).length).toBe(n)
    holds(zip, ALL)
    await expect(noteOf(p)).toContainText(`내려받기를 시작했어요 · ${ZIPNAME} · 파일 ${n}개`)
    await inside(p, noteOf(p))
    await noSideScroll(p)
    await shot(p, `f-dlf-02-done-phone-390-${theme}`)
    const texts = await said()
    note(`02 ${theme} zip ${Math.round(zip.size / MB)} MB · 보인 글 ${JSON.stringify(texts.filter((t) => /만드는|묶는|차례|준비|시작/.test(t)).slice(0, 12))} · 페이지 메모리 +${Math.round(m.grew / MB)} MB`)
    expect(texts.some((t) => new RegExp(`만드는 중 \\d+/${n}`).test(t)), '「만드는 중 N/M」이 보였다').toBe(true)
    expect(m.grew, `페이지 메모리 증가 ${Math.round(m.grew / MB)} MB`).toBeLessThan(40 * MB)
    expect(p.context().pages().length).toBe(1)
    expect(p.errors).toEqual([])
    await p.context().close()
  }
})

test('F-DLF-03 태블릿 1200 밤 · PC 1280: 진행과 결과가 상자 안 · 더미 옆에 읽힌다', async ({ browser }) => {
  const n = Object.keys(FILES).length + Object.keys(MORE).length
  // the tablet, dark: the box's head
  const t = await open(browser, GARAM, TABLET, { theme: 'dark' })
  await t.goto(`/projects/${PRJ.id}`)
  const box = await pileBox(t)
  const res = outcome(t, 600_000)
  await box.locator('[data-test="pile-download-all"]').click()
  await expect(noteOf(t)).toContainText(/만드는 중|묶는 중|내려받기를 시작/, { timeout: 120_000 })
  if (/만드는 중|묶는 중/.test(await noteOf(t).innerText())) await t.screenshot({ path: path.join(SHOTS, 'f-dlf-03-progress-tablet-1200-dark.png') })
  const got = await res
  expect(got.dl).toBeTruthy()
  expect(Object.keys((await zipOf(got.dl)).files).length).toBe(n)
  await expect(noteOf(t)).toContainText(`파일 ${n}개`)
  // (the line is inside the box and does not cover its buttons)
  const nb = await noteOf(t).boundingBox(), bb = await box.boundingBox(), share = await box.locator('[data-test="pile-share-all"]').boundingBox()
  expect(nb.x).toBeGreaterThanOrEqual(bb.x - 1)
  expect(nb.x + nb.width).toBeLessThanOrEqual(bb.x + bb.width + 1)
  expect(nb.y >= share.y + share.height - 1 || nb.y + nb.height <= share.y + 1).toBe(true)
  // readable on the dark theme: its colour is not the box's
  const [fg, bg] = await noteOf(t).evaluate((el) => { const c = getComputedStyle(el).color; let b = el, bgc = 'rgba(0, 0, 0, 0)'; while (b && (bgc === 'rgba(0, 0, 0, 0)' || bgc === 'transparent')) { bgc = getComputedStyle(b).backgroundColor; b = b.parentElement } return [c, bgc] })
  expect(fg).not.toBe(bg)
  await shot(t, 'f-dlf-03-done-tablet-1200-dark')
  await t.context().close()
  // the PC: the pile's menu, the note beside the pile
  const p = await open(browser, GARAM, DESK)
  await p.goto(`/projects/${PRJ.id}`)
  const pile = p.locator('[data-test="pile"]')
  await expect(pile).toBeVisible({ timeout: 60_000 })
  await calm(p)
  await pile.click({ button: 'right', force: true })
  const res2 = outcome(p, 600_000)
  await p.locator('[data-test="pile-menu-download"]').click()
  await expect(noteOf(p)).toContainText(/만드는 중|묶는 중|내려받기를 시작/, { timeout: 120_000 })
  if (/만드는 중|묶는 중/.test(await noteOf(p).innerText())) await p.screenshot({ path: path.join(SHOTS, 'f-dlf-03-progress-pc-1280.png') })
  const got2 = await res2
  expect(got2.dl).toBeTruthy()
  expect(Object.keys((await zipOf(got2.dl)).files).length).toBe(n)
  await expect(noteOf(p)).toContainText(`파일 ${n}개`)
  await inside(p, noteOf(p))
  await shot(p, 'f-dlf-03-done-pc-1280')
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-DLF-04 HTTP: 서명 주소는 그 zip 하나만 — 로그인 없이 · 바꾼 서명 403 · Range 206 · 남의 상태 404 · 새 묶음을 만들면 예전 주소 410', async () => {
  const ids = (await fileIds()).slice(0, 5)
  const start = await call(GARAM, 'POST', '/artifacts/zip/jobs', { ids, name: '일부' })
  expect(start.status).toBe(202)
  let v
  await expect.poll(async () => (v = (await call(GARAM, 'GET', `/artifacts/zip/jobs/${start.body.id}`)).body).state, { timeout: 120_000 }).toBe('ready')
  expect(Date.parse(v.expiresAt) - Date.now()).toBeGreaterThan(14 * 60_000)
  // another person: not theirs to see
  expect((await call(TAEO, 'GET', `/artifacts/zip/jobs/${start.body.id}`)).status).toBe(404)
  // no sign-in: the zip, whole and in part
  const whole = await call(null, 'GET', v.url, null, { raw: true })
  expect(whole.status).toBe(200)
  expect(whole.headers.get('accept-ranges')).toBe('bytes')
  const buf = Buffer.from(await whole.arrayBuffer())
  expect(buf.length).toBe(v.size)
  expect(Object.values((await JSZip.loadAsync(buf)).files).filter((f) => !f.dir).length).toBe(5)
  const part = await call(null, 'GET', v.url, null, { raw: true, headers: { Range: 'bytes=0-99' } })
  expect(part.status).toBe(206)
  expect(Buffer.compare(Buffer.from(await part.arrayBuffer()), buf.subarray(0, 100))).toBe(0)
  const bent = v.url.replace(/sig=(.)/, (_m, c) => `sig=${c === 'A' ? 'B' : 'A'}`)
  expect((await call(null, 'GET', bent, null, { raw: true })).status).toBe(403)
  // a new one of the same person: the zip made before goes, its address with it
  const next = await call(GARAM, 'POST', '/artifacts/zip/jobs', { ids: ids.slice(0, 2), name: '둘' })
  expect(next.status).toBe(202)
  await expect.poll(async () => (await call(null, 'GET', v.url, null, { raw: true })).status, { timeout: 30_000 }).toBe(410)
  await expect.poll(async () => (await call(GARAM, 'GET', `/artifacts/zip/jobs/${next.body.id}`)).body.state, { timeout: 120_000 }).toBe('ready')
  note('04 서명 주소: 200 · 206 · 403 · 남의 상태 404 · 새 묶음 뒤 410')
})
