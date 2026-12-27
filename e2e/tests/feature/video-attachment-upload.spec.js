// 채팅에 붙인 화면 녹화: 얼마나 올라갔는지 보이고, 끊겨도 이어지고, 글 없이 보내도 영상의 말과 화면으로 시킨 일을 안다
// (change video-attachment-upload — 2026-12-27 녹화: 휴대폰 화면 녹화를 붙이자 「올리는 중…」만 몇 분, 「첨부만 붙여서 바로 샌드를 하면
// 의도는 이 영상을 보라는 거지」). 고치기 전: 99MB 를 1.5MB/s 로 올리면 66.2초 동안 「올리는 중…」만 보이다가 「50MB 보다 큰 파일은 …」.
//   F-VAU-01 PC 1280: 한도를 넘는 파일은 고르자마자 한도와 까닭 · 아무것도 보내지 않음 · 그대로 보내기를 누르면 멈추고 알림
//   F-VAU-02 휴대폰 390: 200MB 화면 녹화가 진행률과 함께 올라가고, 올라가는 중에 보낸 말은 다 올라간 뒤 한 번만 저절로 간다 · 서버 메모리
//   F-VAU-03 휴대폰 390: 연결이 끊기면 기다렸다가 그 조각부터 잇는다 · 새로 고친 뒤 같은 파일을 붙이면 이어 올린다
//   F-VAU-04 PC: 올라가는 중에 그만두면 글과 파일이 입력창으로 돌아오고, ×로 빼면 올라간 조각이 지워진다
//   F-VAU-05 PC: 끝내 못 올린 첨부가 있으면 보내지 않고 까닭을 말한다 · 「다시」로 이어 올려 한 번 보낸다
//   F-VAU-06 휴대폰 390 · 밤: 영상만 보내면 말과 그때 화면이 함께 모델에게 가고, 알아들은 것이 대화에 보이며, 에이전트가 그 일을 받는다
//   F-VAU-07 PC: 말이 없는 영상은 솔직히 묻고, 사람이 한 줄로 답하면 그 영상과 함께 에이전트에게 간다 · 받아쓰기 연결이 안 되면 그렇게 말한다
// 화면 녹화는 이 파일이 만든 것(지어낸 견적 화면 세 장 + server/fixtures/stt/call-ko.m4a 의 소리). 모델 · 에이전트 · 받아쓰기는 대역.
//   cd e2e && ~/.claude/tools/lite/reclock.sh run vau -- env RT_WORKERS=1 npx playwright test --project=feature tests/feature/video-attachment-upload.spec.js
import { test, expect } from '@playwright/test'
import { execFileSync } from 'node:child_process'
import http from 'node:http'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { startStack, REPO } from '../../lib/localStack.js'

test.describe.configure({ mode: 'serial' })
const SHOTS = path.join(REPO, 'openspec/specs/chat-video-attachment/e2e/results')
const DESK = { viewport: { width: 1280, height: 860 }, locale: 'ko-KR' }
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'ko-KR' }
const TENANT = 'video-attach-ui'
const MB = 1048576
const NOWHERE = 'http://127.0.0.1:9'
const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms))
let S, A, dir, servers = [], heardOk = true
const measured = {}

// ---- stand-ins ----
const video = [], agent = [], stt = []
const REQUEST = '견적서에서 동그라미 친 「고정 브래킷」 단가 12,500원을 11,800원으로 고치고, 납기를 1월 15일로 바꿔 주세요.'
let answer = null
const ASKED = { asks: true, request: REQUEST, seen: [{ at: '00:06', what: '견적서 표의 「고정 브래킷」 단가 12,500원에 빨간 동그라미' }, { at: '00:10', what: '납기 1월 22일에 빨간 동그라미' }], shots: [2, 3], question: '' }
function answerLlm(b) {
  const parts = (b.messages || []).flatMap((m) => (Array.isArray(m.content) ? m.content : []))
  if (parts.some((x) => x?.type === 'image_url')) { video.push(parts); return { content: JSON.stringify(answer || ASKED) } }
  const all = (b.messages || []).map((m) => (typeof m.content === 'string' ? m.content : '')).join('\n')
  const sys = String(b.messages?.[0]?.content || '')
  if (b.logprobs) {
    const options = [...all.matchAll(/^([A-Z])\) (.+)$/gm)].map((m) => m[1])
    const pick = options.at(-1) || 'A'
    return { body: { choices: [{ message: { content: pick }, logprobs: { content: [{ token: pick, logprob: Math.log(0.9), top_logprobs: [{ token: pick, logprob: Math.log(0.9) }, { token: options[0] || 'B', logprob: Math.log(0.05) }] }] } }] } }
  }
  if (sys.includes('what you understood and how the work will go')) return { content: JSON.stringify({ understood: '견적서의 단가와 납기를 고칠게요.', steps: ['견적서 열기', '단가 · 납기 고치기'], tier: 'light', certainty: 'sure' }) }
  if (b.tools) return { content: 'DELEGATE' }
  if (/제목을|A title for/.test(sys)) return { content: '견적서 고치기' }
  return { content: b.response_format ? '{}' : 'OK' }
}
const listen = (fn) => new Promise((ok) => { const s = http.createServer(fn); s.listen(0, '127.0.0.1', () => { servers.push(s); ok(s.address().port) }) })
const bodyOf = (req) => new Promise((ok) => { const c = []; req.on('data', (x) => c.push(x)); req.on('end', () => ok(Buffer.concat(c))) })
const json = (res, o, code = 200) => res.writeHead(code, { 'content-type': 'application/json' }).end(JSON.stringify(o))

// ---- a screen recording made here: three screens of a made-up quotation, and a made-up call as its sound ----
const FF = process.env.RT_FFMPEG || 'ffmpeg'
const page = (mark) => `<!doctype html><meta charset="utf-8"><style>body{margin:0;font:22px sans-serif;background:#f3f5f9;color:#1b2430}header{background:#24324a;color:#fff;padding:26px 24px}main{padding:22px}
table{width:100%;border-collapse:collapse;background:#fff}td,th{border-bottom:1px solid #dde3ec;padding:18px 12px;text-align:left}.o{outline:6px solid #e0342b;outline-offset:6px;border-radius:40px}</style>
<header>가나정밀 견적서</header><main><table><tr><th>품목<th>수량<th>단가<tr><td>고정 브래킷<td>200<td><span class="${mark === 1 ? 'o' : ''}">12,500원</span><tr><td>육각 볼트<td>1,000<td>320원</table>
<p style="margin-top:46px">납기 <span class="${mark === 2 ? 'o' : ''}">1월 22일</span><p>담당 윤가람</main>`
async function record(browser, name, { sound = true, size = 0 } = {}) {
  const ctx = await browser.newContext({ viewport: { width: 540, height: 960 } })
  const p = await ctx.newPage()
  for (const n of [0, 1, 2]) { await p.setContent(page(n)); await p.screenshot({ path: path.join(dir, `s${n}.png`) }) }
  await ctx.close()
  const out = path.join(dir, name)
  execFileSync(FF, ['-y', '-loglevel', 'error', ...[0, 1, 2].flatMap((n) => ['-loop', '1', '-t', '4', '-i', path.join(dir, `s${n}.png`)]),
    ...(sound ? ['-i', path.join(REPO, 'server/fixtures/stt/call-ko.m4a')] : []),
    '-filter_complex', '[0:v][1:v][2:v]concat=n=3:v=1:a=0,fps=10,format=yuv420p[v]', '-map', '[v]', ...(sound ? ['-map', '3:a', '-c:a', 'aac'] : []), '-c:v', 'libx264', out])
  // (as big as a phone's: a `free` box after the movie — still a whole, playable file)
  const n = fs.statSync(out).size
  if (size > n) { const h = Buffer.alloc(8); h.writeUInt32BE(size - n, 0); h.write('free', 4); fs.appendFileSync(out, h); fs.truncateSync(out, size) }
  return out
}

test.beforeAll(async () => {
  test.setTimeout(240_000)
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vau-'))
  fs.mkdirSync(SHOTS, { recursive: true })
  const llm = await listen(async (req, res) => {
    let b = {}
    try { b = JSON.parse((await bodyOf(req)).toString()) } catch { /* not json */ }
    const r = answerLlm(b)
    json(res, r.body || { choices: [{ message: { role: 'assistant', content: r.content }, finish_reason: 'stop' }], usage: { prompt_tokens: 100, completion_tokens: 20 } })
  })
  const da = await listen(async (req, res) => {
    const raw = (await bodyOf(req)).toString()
    if (req.url.startsWith('/mcp/common')) return json(res, { servers: ['pgpt-folders', 'pgpt-models'] })
    if (!req.url.startsWith('/chat/stream')) return json(res, req.url.startsWith('/chat/stop') ? { stopped: false } : [])
    const body = JSON.parse(raw)
    agent.push(body)
    const say = (o) => res.write(`data: ${JSON.stringify(o)}\n\n`)
    res.writeHead(200, { 'content-type': 'text/event-stream' })
    if (body.conversation_id) res.write(`event: metadata\ndata: ${JSON.stringify({ conversation_id: body.conversation_id })}\n\n`)
    const t = '견적서의 고정 브래킷 단가를 11,800원으로, 납기를 1월 15일로 고쳤어요.'
    say({ type: 'token', content: t }); say({ type: 'done', content: t }); res.end()
  })
  const sp = await listen(async (req, res) => {
    await bodyOf(req)
    stt.push(req.url)
    heardOk ? json(res, { text: '여기 단가 만이천오백 원을 만천팔백 원으로 고치고, 납기는 1월 15일로 바꿔 줘.' }) : json(res, { error: { message: 'no' } }, 401)
  })
  S = await startStack({ tenant: TENANT, apiFrom: 9241, webFrom: 5641, env: {
    PRO_LLM_BASE_URL: `http://127.0.0.1:${llm}/v1`, PRO_LLM_API_KEY: 'fake', PRO_LLM_KEYS: 'off', PRO_LLM_MODEL: 'main-fake', PRO_LLM_FAST_MODEL: 'fast-fake', PRO_LLM_FRONT_MODEL: 'front-fake', PRO_LLM_ODDS_MODEL: 'fast-fake',
    PRO_DEEPAGENTS_URL: `http://127.0.0.1:${da}`, PRO_CONTEXT_ROUTER_URL: NOWHERE, PRO_COMPLETION_URL: NOWHERE, PRO_JUDGE_URL: NOWHERE, PRO_EMBED_URL: '', PRO_MEMENTO_URL: NOWHERE, PRO_MCP_HUB_URL: NOWHERE,
    PRO_TRANSCRIBE_BASE_URL: `http://127.0.0.1:${sp}/v1`, PRO_TRANSCRIBE_API_KEY: 'fake', PRO_TRANSCRIBE_MODEL: 'stt-fake', PRO_TRANSCRIBE_FALLBACK_MODEL: '', PRO_TRANSCRIBE_SELFTEST_MIN: '0' } })
  A = await S.person('pro-rt-video-attachment-upload-a@uengine.org', '윤가람')
  await S.join(A)
})
const kept = () => S.q(`select name, (metadata->>'size')::bigint as size from storage.objects where bucket_id='lite-private' and name like $1`, [`chat/${TENANT}/${A.id}/%`])
test.afterAll(async () => {
  for (const s of servers) { s.closeAllConnections(); await new Promise((ok) => s.close(ok)) }
  if (S) {
    fs.mkdirSync(path.join(REPO, 'e2e/reports'), { recursive: true })
    fs.writeFileSync(path.join(REPO, 'e2e/reports', `bff-${TENANT}.log`), S.logs.join(''))
    if (Object.keys(measured).length) console.log('[measured]', JSON.stringify(measured))
    if (A) {
      const { admin } = await import('../../../server/lib/supa.js')
      const priv = (await kept().catch(() => [])).map((r) => r.name)
      for (let i = 0; i < priv.length; i += 100) await admin.storage.from('lite-private').remove(priv.slice(i, i + 100)).catch(() => {})
      const pub = (await S.q(`select name from storage.objects where bucket_id='files' and name like $1`, [`pgpt-pro/${A.id}/%`]).catch(() => [])).map((r) => r.name)
      if (pub.length) await admin.storage.from('files').remove(pub).catch(() => {})
      await S.q('delete from pro_video_read_jobs where user_id=$1', [A.id]).catch(() => {})
      await S.q('delete from pro_messages where thread_id in (select id from pro_threads where user_id=$1)', [A.id]).catch(() => {})
    }
    await S.q('delete from pro_team_members where tenant_id=$1', [TENANT]).catch(() => {})
    await S.q('delete from users where tenant_id=$1', [TENANT]).catch(() => {})
    await S.stop()
  }
  fs.rmSync(dir, { recursive: true, force: true })
})

async function open(browser, opts, { theme = 'light', speed = 0, giveUp = 0 } = {}) {
  const [main] = await S.api(A.token, '/threads')
  await S.q('delete from pro_messages where thread_id=$1', [main.id])
  await S.q('update pro_threads set conversation_id=null, status=null where id=$1', [main.id])
  const ctx = await browser.newContext({ ...opts, baseURL: S.web })
  await ctx.addInitScript(([s, th, g]) => {
    if (window.top !== window) return
    localStorage.setItem('pgpt-pro-session', s); localStorage.setItem('pgpt-pro-theme', th)
    if (g) window.__PGL_UPLOAD_GIVE_UP_MS__ = g
  }, [JSON.stringify(A.session), theme, giveUp])
  const p = await ctx.newPage()
  p.errors = []; p.reqs = []; p.main = main.id
  p.on('pageerror', (e) => p.errors.push(String(e?.message || e)))
  p.on('request', (r) => { if (/\/attachments/.test(r.url())) p.reqs.push({ m: r.method(), u: r.url().replace(/^.*\/api/, '') }) })
  await p.goto('/chat')
  p.box = p.locator('[data-test="chat-composer"]').last()
  await p.box.locator('textarea').waitFor()
  p.speed = async (bps, offline = false) => {
    p.cdp ||= await ctx.newCDPSession(p)
    await p.cdp.send('Network.enable')
    await p.cdp.send('Network.emulateNetworkConditions', { offline, latency: 20, downloadThroughput: -1, uploadThroughput: bps || -1 })
  }
  if (speed) await p.speed(speed)
  p.attach = (f) => p.box.locator('input[type=file]').setInputFiles(f)
  p.chip = p.box.locator('[data-test="chat-attachment"]')
  p.said = p.box.locator('[data-test="chat-attachment-state"]')
  p.line = p.box.locator('[data-test="send-issue"]')
  p.send = async (t = '') => { await p.box.locator('textarea').fill(t); await p.box.locator('textarea').press('Enter') }
  p.mine = () => S.q(`select kind, content from pro_messages where thread_id=$1 and role='user' order by created_at`, [main.id])
  return p
}
const calm = (p) => p.evaluate(() => Promise.race([Promise.all(document.getAnimations().filter((a) => a.effect?.getComputedTiming?.().iterations !== Infinity).map((a) => a.finished.catch(() => {}))), new Promise((ok) => setTimeout(ok, 1500))]))
const shot = async (p, name) => { await calm(p); await p.screenshot({ path: path.join(SHOTS, `${name}.png`) }) }
const pctOf = async (p) => Number(/(\d+)%/.exec(await p.said.first().innerText().catch(() => ''))?.[1] ?? -1)
const fits = async (p) => expect(await p.evaluate(() => document.scrollingElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1)

test('F-VAU-01 한도를 넘는 파일은 고르자마자 한도와 까닭을 말하고, 그대로 보내지 않는다', async ({ browser }) => {
  const p = await open(browser, DESK)
  const big = path.join(dir, '긴 화면 기록.mp4'), pdf = path.join(dir, '도면 묶음.pdf')
  fs.writeFileSync(big, ''); fs.truncateSync(big, 320 * MB)
  fs.writeFileSync(pdf, ''); fs.truncateSync(pdf, 60 * MB)
  const t0 = Date.now()
  await p.attach([big, pdf])
  await expect(p.said.nth(0)).toContainText('320MB예요. 영상 · 녹음은 300MB까지')
  await expect(p.said.nth(1)).toContainText('60MB예요. 저장소가 파일 하나로 받는 크기라서')
  measured.refused_ms = Date.now() - t0
  expect(p.reqs).toEqual([])
  await expect(p.box.locator('[data-test="chat-attachment-again"]')).toHaveCount(0)
  await p.send('이 파일들 봐 줘')
  await expect(p.getByText('올리지 못한 첨부가 있어 보내지 않았어요', { exact: false })).toBeVisible()
  await expect(p.box.locator('textarea')).toHaveValue('이 파일들 봐 줘')
  expect(await p.mine()).toEqual([])
  await shot(p, 'f-vau-01-too-big-desktop')
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-VAU-02 200MB 화면 녹화: 진행률 · 올라가는 중에 보낸 말은 다 올라간 뒤 한 번만', async ({ browser }) => {
  test.setTimeout(240_000)
  const f = await record(browser, '화면 기록 200.mp4', { size: 200 * MB })
  const pid = execFileSync('lsof', ['-nP', '-t', `-iTCP:${S.apiPort}`, '-sTCP:LISTEN']).toString().trim().split('\n')[0]
  const rss = () => Number(execFileSync('ps', ['-o', 'rss=', '-p', pid]).toString()) / 1024
  const p = await open(browser, PHONE, { speed: 12 * MB })
  const before = rss()
  let top = before
  const watch = setInterval(() => { try { top = Math.max(top, rss()) } catch { /* gone */ } }, 200)
  const t0 = Date.now()
  await p.attach(f)
  await expect(p.said).toContainText('/ 200.0MB')
  await expect.poll(() => pctOf(p), { timeout: 30_000 }).toBeGreaterThan(5)
  await shot(p, 'f-vau-02-progress-phone')
  await fits(p)
  await p.send('이 녹화에서 말한 대로 견적서를 고쳐 줘')
  await expect(p.line).toHaveAttribute('data-state', 'uploading')
  await expect(p.line).toContainText('첨부를 다 올리면 저절로 보내요')
  await expect(p.line).toContainText('%')
  await shot(p, 'f-vau-02-send-waits-phone')
  expect(await p.mine(), 'nothing is sent before the file is up').toEqual([])
  await expect.poll(async () => (await p.mine()).filter((m) => m.kind === 'text').length, { timeout: 120_000 }).toBe(1)
  measured.upload_200mb_s = (Date.now() - t0) / 1000
  clearInterval(watch)
  measured.server_rss_mb = { before: Math.round(before), top: Math.round(top) }
  await expect(p.line).toHaveCount(0)
  await expect.poll(() => agent.length, { timeout: 60_000 }).toBeGreaterThan(0)
  await sleep(2000)
  const mine = await p.mine()
  expect(mine.filter((m) => m.kind === 'text').length, 'sent once').toBe(1)
  const card = mine.find((m) => m.kind === 'file').content
  expect(card.video.owner).toBe(A.id)
  expect(JSON.stringify(mine)).not.toContain('sig=')
  expect(agent.at(-1).message).toContain('read_video')
  expect(agent.at(-1).message).toContain(`/api/attachments/video/${card.video.upload}/raw`)
  // it plays in the chat, from its private parts
  const v = p.locator('.row.k-file video').last()
  await expect.poll(() => v.evaluate((x) => x.readyState), { timeout: 20_000 }).toBeGreaterThan(0)
  expect(await v.evaluate((x) => Math.round(x.duration))).toBe(12)
  // (the server's memory is measured apart, with nothing else running: record.md — this one also loads the whole turn's modules)
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-VAU-03 끊기면 기다렸다가 그 조각부터 잇고, 새로 고친 뒤 다시 붙여도 잇는다', async ({ browser }) => {
  test.setTimeout(180_000)
  const f = await record(browser, '화면 기록 60.mp4', { size: 60 * MB })
  const p = await open(browser, PHONE, { speed: 6 * MB })
  await p.attach(f)
  await expect.poll(() => pctOf(p), { timeout: 30_000 }).toBeGreaterThan(20)
  await p.speed(0, true)
  await expect(p.said).toContainText('인터넷 연결을 기다려요', { timeout: 15_000 })
  await shot(p, 'f-vau-03-offline-phone')
  const at = await pctOf(p)
  await p.speed(6 * MB)
  await expect.poll(() => pctOf(p), { timeout: 30_000 }).toBeGreaterThan(at + 10)
  await p.send('녹화 봐 줘')
  await expect(p.line).toHaveAttribute('data-state', 'uploading')
  const id = /parts\/([0-9a-f-]{36})/.exec(p.reqs.find((r) => r.m === 'PUT').u)[1]
  await p.reload()
  await p.box.locator('textarea').waitFor()
  await expect(p.box.locator('textarea')).toHaveValue('녹화 봐 줘')
  await expect(p.box.locator('[data-test="send-back-note"]')).toContainText('파일을 다시 붙여 주세요')
  await expect(p.said).toContainText('파일을 다시 붙여 주세요')
  expect(await p.mine()).toEqual([])
  await shot(p, 'f-vau-03-after-reload-phone')
  const had = (await kept()).filter((r) => r.name.includes(id) && /v-\d{3}$/.test(r.name)).length
  expect(had).toBeGreaterThan(2)
  p.reqs.length = 0
  await p.attach(f)
  await expect(p.chip, 'it takes the place of the lost one').toHaveCount(1)
  await expect(p.chip).toHaveAttribute('data-state', 'ready', { timeout: 60_000 })
  const puts = p.reqs.filter((r) => r.m === 'PUT')
  expect(puts.every((r) => r.u.includes(id)), 'the same upload goes on').toBe(true)
  expect(puts.length).toBeLessThanOrEqual(15 - had)
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-VAU-04 올라가는 중에 그만두면 돌아오고, 빼면 올라간 조각이 지워진다', async ({ browser }) => {
  test.setTimeout(120_000)
  const f = await record(browser, '화면 기록 40.mp4', { size: 40 * MB })
  const p = await open(browser, DESK, { speed: 4 * MB, giveUp: 3000 })
  await p.attach(f)
  await expect.poll(() => pctOf(p), { timeout: 30_000 }).toBeGreaterThan(20)
  await p.send('이거 봐 줘')
  await expect(p.line).toHaveAttribute('data-state', 'uploading')
  await shot(p, 'f-vau-04-send-waits-desktop')
  await p.box.locator('[data-test="send-issue-close"]').click()
  await expect(p.box.locator('textarea')).toHaveValue('이거 봐 줘')
  await expect(p.line).toHaveCount(0)
  await expect(p.chip).toHaveAttribute('data-state', 'uploading')
  const id = /parts\/([0-9a-f-]{36})/.exec(p.reqs.find((r) => r.m === 'PUT').u)[1]
  await p.chip.locator('.x').click()
  await expect(p.chip).toHaveCount(0)
  await expect.poll(async () => (await kept()).filter((r) => r.name.includes(id)).length, { timeout: 15_000 }).toBe(0)
  await sleep(1500)
  expect(await p.mine()).toEqual([])
  // one that stopped partway, taken out: its parts go too
  let down = false
  await p.route('**/api/attachments/parts/*/*', (r) => (down && r.request().method() === 'PUT' ? r.fulfill({ status: 503, body: 'away' }) : r.continue()))
  p.reqs.length = 0
  await p.attach(f)
  await expect.poll(() => pctOf(p), { timeout: 30_000 }).toBeGreaterThan(20)
  down = true
  await expect(p.chip).toHaveAttribute('data-state', 'error', { timeout: 30_000 })
  const cut = /parts\/([0-9a-f-]{36})/.exec(p.reqs.find((r) => r.m === 'PUT').u)[1]
  expect((await kept()).filter((r) => r.name.includes(cut)).length).toBeGreaterThan(2)
  await p.chip.locator('.x').click()
  await expect.poll(async () => (await kept()).filter((r) => r.name.includes(cut)).length, { timeout: 15_000 }).toBe(0)
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-VAU-05 끝내 못 올린 첨부는 말없이 빠지지 않는다 · 다시 누르면 이어 올려 한 번 보낸다', async ({ browser }) => {
  test.setTimeout(120_000)
  const f = await record(browser, '화면 기록 24.mp4', { size: 24 * MB })
  const p = await open(browser, DESK, { speed: 12 * MB, giveUp: 3000 })
  let down = false
  await p.route('**/api/attachments/parts/*/*', (r) => (down && r.request().method() === 'PUT' ? r.fulfill({ status: 503, body: 'away' }) : r.continue()))
  await p.attach(f)
  await expect.poll(() => pctOf(p), { timeout: 30_000 }).toBeGreaterThan(20)
  down = true
  const n = agent.length
  await p.send('이 녹화대로 해 줘')
  await expect(p.box.locator('[data-test="send-back-note"]')).toContainText('첨부 파일을 올리지 못했어요', { timeout: 30_000 })
  await expect(p.box.locator('textarea')).toHaveValue('이 녹화대로 해 줘')
  await expect(p.said).toContainText('연결이 자꾸 끊겨 멈췄어요')
  await shot(p, 'f-vau-05-upload-failed-desktop')
  await p.box.locator('textarea').press('Enter')
  await expect(p.getByText('올리지 못한 첨부가 있어 보내지 않았어요', { exact: false })).toBeVisible()
  expect(await p.mine()).toEqual([])
  expect(agent.length).toBe(n)
  down = false
  await p.box.locator('[data-test="chat-attachment-again"]').click()
  await expect(p.chip).toHaveAttribute('data-state', 'ready', { timeout: 30_000 })
  await p.box.locator('textarea').press('Enter')
  await expect.poll(() => agent.length, { timeout: 60_000 }).toBe(n + 1)
  expect((await p.mine()).filter((m) => m.kind === 'text').length).toBe(1)
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-VAU-06 영상만 보내면 말과 그때의 화면으로 시킨 일을 안다', async ({ browser }) => {
  test.setTimeout(180_000)
  const f = await record(browser, '화면 기록 새것.mp4', { size: 60 * MB })
  const p = await open(browser, PHONE, { theme: 'dark' })
  await p.attach(f)
  await expect(p.chip).toHaveAttribute('data-state', 'ready', { timeout: 60_000 })
  const n = agent.length, k = video.length, h = stt.length, t0 = Date.now()
  await p.send('')
  await expect(p.getByText('영상을 보고 이렇게 알아들었어요', { exact: false })).toBeVisible({ timeout: 60_000 })
  measured.read_12s_video_ms_standins = Date.now() - t0
  await expect(p.getByText('11,800원으로 고쳤어요', { exact: false }).or(p.getByText('11,800원으로, 납기를', { exact: false })).last()).toBeVisible({ timeout: 60_000 })
  expect(video.length).toBe(k + 1)
  expect(stt.length).toBeGreaterThan(h)
  const parts = video.at(-1)
  const pics = parts.filter((x) => x.type === 'image_url').length
  expect(pics).toBeGreaterThanOrEqual(3)
  expect(pics).toBeLessThanOrEqual(12)
  expect(parts.some((x) => /said: 여기 단가/.test(x.text || ''))).toBe(true)
  const m = agent.at(-1).message
  expect(agent.length).toBe(n + 1)
  expect(m).toContain(REQUEST)
  expect(m).toContain('빨간 동그라미')
  expect(JSON.parse(/\[InputData\]\n(\{.*\})/.exec(m)[1]).images.length).toBe(2)
  expect(m, 'it is not sent to be transcribed again').not.toContain('transcribe_audio 도구에')
  await shot(p, 'f-vau-06-video-only-phone-dark')
  await fits(p)
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-VAU-07 알 수 없으면 묻고, 답은 그 영상과 함께 간다 · 받아쓰기 연결이 안 되면 그렇게 말한다', async ({ browser }) => {
  test.setTimeout(180_000)
  const f = await record(browser, '말 없는 기록.mp4', { sound: false })
  const p = await open(browser, DESK)
  answer = { asks: false, request: '', seen: [], shots: [], question: '견적서에서 무엇을 고칠까요?' }
  const n = agent.length
  await p.attach(f)
  await expect(p.chip).toHaveAttribute('data-state', 'ready', { timeout: 30_000 })
  await p.send('')
  await expect(p.getByText('영상에 소리가 없어서 화면만 봤어요', { exact: false })).toBeVisible({ timeout: 60_000 })
  await expect(p.getByText('견적서에서 무엇을 고칠까요?', { exact: false })).toBeVisible()
  expect(agent.length, 'no agent is asked for nothing').toBe(n)
  await shot(p, 'f-vau-07-no-sound-desktop')
  await p.send('동그라미 친 단가를 11,800원으로 고쳐 줘')
  await expect.poll(() => agent.length, { timeout: 60_000 }).toBe(n + 1)
  expect(agent.at(-1).message).toContain('말 없는 기록.mp4')
  expect(agent.at(-1).message).toContain('read_video')
  answer = null
  heardOk = false
  const g = await record(browser, '말 있는 기록.mp4')
  await expect(p.getByText('고쳤어요', { exact: false }).last()).toBeVisible({ timeout: 30_000 })
  await p.attach(g)
  await expect(p.chip).toHaveAttribute('data-state', 'ready', { timeout: 30_000 })
  await p.send('')
  await expect(p.getByText('받아쓰기 서비스가 답하지 않아 말은 듣지 못하고 화면만 봤어요', { exact: false })).toBeVisible({ timeout: 60_000 })
  await shot(p, 'f-vau-07-not-heard-desktop')
  heardOk = true
  expect(p.errors).toEqual([])
  await p.context().close()
})
