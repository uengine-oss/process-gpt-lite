// 그림 PDF 읽기 · 받아쓰기 키 거절 — 통합(가짜 모델 · 실제 일거리 줄). 2026-12-12 운영(change agent-ocr-transcribe): 프로젝트의 슬라이드 PDF 13쪽(그림뿐)을 읽지 못해
// 샌드박스 OCR 로 갔고, 오디오 오버뷰 m4a 받아쓰기는 http-401 로 두 번 실패했다. 실제 poppler(pdftotext · pdfinfo · pdftoppm) · 실제 llm.js · 실제
// lib/meetings/transcribe.js · 실제 /mcp/models(JSON-RPC, 사람의 토큰)를, 가짜 LiteLLM 하나(채팅 · 받아쓰기 — 이 파일이 띄움) 앞에서 돌린다.
// 가짜 모델은 그림을 읽지 못한다: 받은 쪽 머리([n쪽])와 그림의 형식 · 크기를 기록하고, 쪽마다 정해 둔 글로 답한다. 사람 · 회사 이름은 지어낸 것.
//   AOT-I-01 그림만 든 슬라이드 PDF(server/fixtures/pages/slides-ko.pdf, 3쪽)를 chat_file_read 로 → 쪽 그림 세 장(JPEG · 긴 변 1568 · [1쪽]…[3쪽])이 한 번에
//            모델로, 답은 쪽마다 옮긴 글(read_by model · read_pages 1-3) — 「글을 찾지 못했어요」가 아니다
//   AOT-I-02 글이 있는 PDF(notice-text.pdf)는 그대로 글 — 모델을 부르지 않는다
//   AOT-I-03 pages 로 한 쪽만(「2」) — 그 쪽만 그려 모델로
//   (AOT-I-01~03 의 쪽 읽기는 일거리로 간다: 앱이 pro_pdf_page_jobs 에 넣고 기다리고, 이 프로세스의 작업자가 집어 읽는다 — 사용자 결정 12-12 「작업 파드로」)
//   AOT-I-04 /mcp/models transcribe_audio: 받아쓰기 서비스가 두 모델 모두 401(키를 받지 않음) → isError · code key_refused · retry false · 「다시 불러도 같아요」,
//            서비스는 모델마다 한 번씩만 불렸다(로컬 Supabase 저장소가 없으면 건너뜀)
//   AOT-I-05 일거리: 행이 queued → running → done(이 프로세스의 작업자 id), PDF 사본은 끝나면 지워짐, 같은 읽기를 다시 부르면 남은 결과(모델을 다시 부르지 않음)
//   AOT-I-06 작업자가 없으면 정해진 시간 뒤 pending(일거리 id · 「다시 부르면」) — 작업자가 돌아오면 같은 호출이 그 일거리의 결과를 받는다(새 일거리 없음)
//   AOT-I-07 사람의 줄: 한 사람 PRO_PDF_PAGES_PER_PERSON 개를 넘으면 바로 busy(429 · 30초 뒤), 줄 전체 PRO_PDF_PAGES_QUEUE 도
//   AOT-I-08 회사 상한 · 임대: 회사에 running 이 상한이면 다음 것은 집지 않음, 임대가 끝난 running 은 한 번 더 집고, 두 번 끝나면 sweep 이 failed(lease)
//   AOT-I-10 아무도 집지 않은 일거리(30분)는 넣는 쪽의 sweep 이 no-worker 로 끝낸다 — 작업 파드가 없어도 사람의 줄이 영원히 차지 않는다
//   AOT-I-11 모델이 한 쪽도 답하지 않은 읽기는 failed(unread) — 남겨 다시 쓰지 않고, 다음 호출은 다시 읽는다
//   AOT-I-09 따로 도는 작업 파드: server/workers/pdfPages.js 를 다른 프로세스로 띄우면 그 프로세스가 집어 읽고(행의 worker 가 그 프로세스),
//            SIGTERM 에 일을 마치고 끝난다
// Run: cd server && NODE_PATH=<node_modules with word-extractor> node --test --test-concurrency=1 test/agentOcrTranscribe.integration.test.js
//   (개발 DB 에 server/sql/086 이 있어야 한다)
import test, { after } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import crypto from 'node:crypto'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import http from 'node:http'
import { fileURLToPath } from 'node:url'

const here = path.dirname(fileURLToPath(import.meta.url))
const SLIDES = fs.readFileSync(path.join(here, '../fixtures/pages/slides-ko.pdf'))
const NOTICE = fs.readFileSync(path.join(here, '../fixtures/pages/notice-text.pdf'))
const CALL = fs.readFileSync(path.join(here, '../fixtures/stt/call-ko.m4a'))
const poppler = (() => { try { execFileSync('which', ['pdftoppm'], { stdio: 'ignore' }); execFileSync('which', ['pdftotext'], { stdio: 'ignore' }); return true } catch { return false } })()
const PAGE_TEXT = { 1: 'AI 광고 자판기 시스템\n- 가나정밀 · 2026 기획안', 2: '시스템 구성\n- 한 대 월 광고비 14,000원', 3: '광고 유치 채널\n- 첫 달 목표: 자판기 30대' }

// ---- the fake LiteLLM: chat (reads the page headers it was given) and transcription (refuses the key) ----
const chats = [], stt = []
const fake = http.createServer(async (req, res) => {
  const chunks = []
  for await (const c of req) chunks.push(c)
  const raw = Buffer.concat(chunks)
  if (req.url.endsWith('/audio/transcriptions')) {
    const form = await new Request('http://fake' + req.url, { method: 'POST', headers: req.headers, body: raw }).formData()
    stt.push({ model: form.get('model'), auth: req.headers.authorization })
    return res.writeHead(401, { 'content-type': 'application/json' }).end(JSON.stringify({ error: { message: 'Authentication Error, key not allowed to access model', type: 'auth_error', code: '401' } }))
  }
  const body = JSON.parse(raw.toString() || '{}')
  const content = body.messages?.at(-1)?.content
  const parts = Array.isArray(content) ? content : []
  const pages = parts.filter((p) => p.type === 'text' && p.text.startsWith('[') && p.text.endsWith('쪽]')).map((p) => Number(p.text.slice(1, -2)))
  const pics = parts.filter((p) => p.type === 'image_url').map((p) => {
    const url = p.image_url.url
    const jpg = Buffer.from(url.slice(url.indexOf(',') + 1), 'base64')
    const i = jpg.indexOf(Buffer.from([0xff, 0xc0]))
    return { mime: url.slice(5, url.indexOf(';')), width: i > 0 ? jpg.readUInt16BE(i + 7) : 0 }
  })
  chats.push({ model: body.model, prompt: parts[0]?.text || '', pages, pics })
  const answer = pages.map((n) => `[${n}쪽]\n${PAGE_TEXT[n] || ''}`).join('\n\n')
  res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({ choices: [{ message: { role: 'assistant', content: answer }, finish_reason: 'stop' }] }))
})
await new Promise((ok) => fake.listen(0, '127.0.0.1', ok))
const FAKE = `http://127.0.0.1:${fake.address().port}/v1`
process.env.PRO_LLM_BASE_URL = FAKE
process.env.PRO_LLM_API_KEY = 'fake'
process.env.PRO_LLM_KEYS = 'off'
process.env.PRO_LLM_MODEL = 'main-fake'
process.env.PRO_TRANSCRIBE_BASE_URL = FAKE
process.env.PRO_TRANSCRIBE_API_KEY = 'fake-transcribe-key'
process.env.PRO_TRANSCRIBE_MODEL = 'gpt-4o-mini-transcribe'
process.env.PRO_TRANSCRIBE_FALLBACK_MODEL = 'whisper-1'
process.env.PRO_TRANSCRIBE_SELFTEST_MIN = '0'
process.env.PRO_FFMPEG = '0'
process.env.PRO_BACKGROUND = '0'
process.env.PRO_CONTEXT_ROUTER_URL = ''

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pgpt-aot-'))
process.env.PRO_PDF_PAGES_TICK_MS = '200'
const CR = await import('../lib/chatFileRead.js')
const { withLang } = await import('../lib/lang.js')
const { config } = await import('../config.js')
const M = await import('../mcp/models.js')
const AGT = await import('../lib/agentTokens.js')
const { admin, pool } = await import('../lib/supa.js')
const PJ = await import('../lib/pdfPageJobs.js')
const { q } = await import('../lib/supa.js')
const jobsUp = !(await PJ.tableMissing())
const storageUp = await admin.storage.from('files').list('pgpt-pro', { limit: 1 }).then((r) => !r.error, () => false)

const express = (await import('express')).default
const app = express()
app.use(express.json({ limit: '2mb' }))
M.mountModels(app)
const srv = await new Promise((ok) => { const x = app.listen(0, '127.0.0.1', () => ok(x)) })
const keys = []
after(async () => {
  await PJ.stopPdfPageWorker({ graceMs: 5000 })
  const left = await q(`delete from pro_pdf_page_jobs where user_id = any($1::uuid[]) returning object_key`, [people]).catch(() => [])
  const objs = left.map((r) => r.object_key).filter(Boolean)
  if (objs.length) await admin.storage.from('lite-private').remove(objs).catch(() => {})
  srv.close(); fake.closeAllConnections?.(); fake.close()
  if (keys.length) await admin.storage.from('files').remove(keys).catch(() => {})
  await pool.end().catch(() => {})
  fs.rmSync(tmp, { recursive: true, force: true })
})

// the room as a test gives it: these cards, and the bytes kept for each (never an address fetched); the reading itself is the real one
const ME = { id: crypto.randomUUID(), email: 'aot@example.test' }
const people = [ME.id]
const PUB = 'https://supa.example.test/storage/v1/object/public/files/'
const card = (n, name) => ({ id: `card:${n}`, name, size: 0, from: 'chat', kind: 'pdf', src: { card: n, path: '', url: `${PUB}pgpt-pro/${ME.id}/att/${n}.pdf`, key: '' } })
const CARDS = [card('aaaaaaaa-0000-4000-8000-0000000000a1', '온라인 현금 자판기 슬라이드.pdf'), card('aaaaaaaa-0000-4000-8000-0000000000a2', '설치 안내 공문.pdf')]
const BYTES = { [CARDS[0].src.card]: SLIDES, [CARDS[1].src.card]: NOTICE }
const room = {
  who: async (_u, conv) => ({ threadId: 't-1', turn: { agent: true, threadId: 't-1', conv }, how: 'turn' }),
  live: async () => null, attended: async () => false, thread: async () => ({ conversation_id: 'c-1' }),
  list: async () => CARDS,
  copy: async (f) => {
    const n = String(f.url).split('/').pop().replace('.pdf', '')
    const file = path.join(tmp, `${n}.pdf`)
    fs.writeFileSync(file, BYTES[n])
    return { file, done: async () => fs.rmSync(file, { force: true }) }
  },
}

test('AOT-I-01 그림만 든 슬라이드 PDF 를 chat_file_read 로 — 쪽 그림 세 장이 모델로, 답은 쪽마다 옮긴 글', { skip: !(poppler && jobsUp) && 'no poppler or no jobs table (server/sql/086)' }, async () => {
  PJ.startPdfPageWorker({ tickMs: 200 })
  chats.length = 0
  const r = await withLang('ko', () => CR.readChatFile(ME, { name: '온라인 현금 자판기 슬라이드.pdf', why: 'AI 광고 자판기 설계' }, { conv: 'c-1' }, room))
  assert.equal(r.kind, 'document')
  assert.equal(r.no_text, undefined, '「글을 찾지 못했어요」가 아니다')
  assert.equal(r.read_by, 'model')
  assert.deepEqual([r.pages, r.pages_total, r.read_pages], [3, 3, [1, 2, 3]])
  for (const n of [1, 2, 3]) assert.ok(r.text.includes(`[${n}쪽]\n${PAGE_TEXT[n]}`), `${n}쪽`)
  assert.match(r.note, /그림으로 된 PDF 라 3쪽을 그림으로 읽어/)
  // one model call (3 pages ≤ 4 a call): the pictures in page order, JPEG, the longer side 1568, and why it is read
  assert.equal(chats.length, 1)
  assert.deepEqual(chats[0].pages, [1, 2, 3])
  assert.deepEqual(chats[0].pics, [1, 2, 3].map(() => ({ mime: 'image/jpeg', width: 1568 })))
  assert.match(chats[0].prompt, /쪽마다/)
  assert.match(chats[0].prompt, /AI 광고 자판기 설계/)
})

test('AOT-I-02 글이 있는 PDF 는 그대로 글 — 모델을 부르지 않는다', { skip: !poppler && 'no poppler on this machine' }, async () => {
  chats.length = 0
  const r = await CR.readChatFile(ME, { name: '설치 안내 공문.pdf' }, { conv: 'c-1' }, room)
  assert.match(r.text, /지하철 역사 매장 3곳/)
  assert.equal(r.read_by, undefined)
  assert.equal(chats.length, 0)
})

test('AOT-I-03 pages 로 한 쪽만 — 그 쪽만 그려 모델로', { skip: !(poppler && jobsUp) && 'no poppler or no jobs table (server/sql/086)' }, async () => {
  chats.length = 0
  const r = await CR.readChatFile(ME, { name: '온라인 현금 자판기 슬라이드.pdf', pages: '2' }, { conv: 'c-1' }, room)
  assert.deepEqual(r.read_pages, [2])
  assert.match(r.text, /14,000원/)
  assert.deepEqual(chats.map((c) => c.pages), [[2]])
  assert.equal(r.more, '3-3')
})

test('AOT-I-04 받아쓰기 서비스가 키를 받지 않으면 key_refused · retry false — 모델마다 한 번씩만', { skip: !storageUp && 'no local storage' }, async () => {
  const u = { id: crypto.randomUUID(), email: `aot-${crypto.randomBytes(3).toString('hex')}@lite.example` }
  const jwt = `test-run-token-${crypto.randomUUID()}`
  AGT.hand(jwt, { user: u, authUser: u, alive: () => true })
  const key = `pgpt-pro/${u.id}/att/${crypto.randomUUID()}.m4a`
  const { error } = await admin.storage.from('files').upload(key, CALL, { contentType: 'application/octet-stream' })
  assert.ifError(error)
  keys.push(key)
  stt.length = 0
  const r = await fetch(`http://127.0.0.1:${srv.address().port}/mcp/models`, { method: 'POST',
    headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream', authorization: `Bearer ${jwt}` },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'transcribe_audio', arguments: { file: `${config.supabaseUrl}/storage/v1/object/public/files/${key}` } } }) })
  const text = await r.text()
  let j
  try { j = JSON.parse(text) } catch { j = JSON.parse(/^data: (.*)$/m.exec(text)[1]) }
  assert.equal(j.result.isError, true)
  const got = JSON.parse(j.result.content[0].text)
  assert.deepEqual([got.code, got.reason, got.first, got.retry], ['key_refused', 'http-401', 'http-401', false])
  assert.match(got.error, /다시 불러도 같아요/)
  assert.match(got.error, /관리자/)
  assert.doesNotMatch(JSON.stringify(got), /fake-transcribe-key|127\.0\.0\.1/)
  assert.deepEqual(stt.map((s) => s.model), ['gpt-4o-mini-transcribe', 'whisper-1'])
  assert.equal(stt[0].auth, 'Bearer fake-transcribe-key', 'the server key, not the person\'s token')
})

// ---------- the job queue (lib/pdfPageJobs.js) ----------
const someone = () => { const id = crypto.randomUUID(); people.push(id); return id }
const jobOf = async (id) => (await q('select * from pro_pdf_page_jobs where id=$1', [id]))[0]
const objectThere = async (key) => (await q(`select 1 from storage.objects where bucket_id='lite-private' and name=$1`, [key])).length > 0
// (what an earlier test left in line — e.g. AOT-I-07's waiting read — is ended here, so the next test's claims are its own)
const clearOpen = () => q(`update pro_pdf_page_jobs set status='failed', error='test', finished_at=now(), lease_until=null where user_id = any($1::uuid[]) and status in ('queued','running')`, [people])
const withEnv = async (vars, fn) => {
  const before = Object.fromEntries(Object.keys(vars).map((k) => [k, process.env[k]]))
  Object.assign(process.env, vars)
  try { return await fn() } finally { for (const [k, v] of Object.entries(before)) { if (v === undefined) delete process.env[k]; else process.env[k] = v } }
}

test('AOT-I-05 일거리: queued → running → done(이 작업자), 사본은 지워지고, 같은 읽기는 남은 결과로', { skip: !(poppler && jobsUp) && 'no poppler or no jobs table' }, async () => {
  PJ.startPdfPageWorker({ tickMs: 200 })
  const who = someone()
  chats.length = 0
  const r = await PJ.readPdfPagesQueued(SLIDES, { total: 3, pages: '1-2', why: '구성', who })
  assert.deepEqual(r.read_pages, [1, 2])
  const [row] = await q(`select * from pro_pdf_page_jobs where user_id=$1`, [who])
  assert.equal(row.status, 'done')
  assert.equal(row.worker, PJ.WORKER_ID, '이 프로세스의 작업자가 집었다')
  assert.equal(row.attempts, 1)
  assert.deepEqual(row.result.read_pages, [1, 2])
  assert.equal(await objectThere(row.object_key), false, 'PDF 사본은 끝나면 지운다')
  assert.equal(chats.length, 1)
  // the same read again (same person · bytes · pages): the kept result, no second job, no model call
  const again = await PJ.readPdfPagesQueued(SLIDES, { total: 3, pages: '1-2', why: '구성', who })
  assert.deepEqual(again.read_pages, [1, 2])
  assert.equal((await q(`select count(*)::int as n from pro_pdf_page_jobs where user_id=$1`, [who]))[0].n, 1)
  assert.equal(chats.length, 1)
})

test('AOT-I-06 작업자가 없으면 pending — 돌아오면 같은 호출이 그 일거리의 결과를', { skip: !(poppler && jobsUp) && 'no poppler or no jobs table' }, async () => {
  await PJ.stopPdfPageWorker({ graceMs: 5000 })
  const who = someone()
  const first = await withEnv({ PRO_PDF_PAGES_WAIT_MS: '1500' }, () => PJ.readPdfPagesQueued(SLIDES, { total: 3, pages: '3', who }))
  assert.equal(first.pending, true)
  assert.match(first.note, /다시 부르면/)
  assert.equal((await jobOf(first.job)).status, 'queued')
  PJ.startPdfPageWorker({ tickMs: 200 })
  const later = await PJ.readPdfPagesQueued(SLIDES, { total: 3, pages: '3', who })
  assert.deepEqual(later.read_pages, [3])
  assert.equal((await q(`select count(*)::int as n from pro_pdf_page_jobs where user_id=$1`, [who]))[0].n, 1, '새 일거리를 넣지 않았다')
})

test('AOT-I-07 사람의 줄 · 줄 전체 — 넘으면 바로 busy', { skip: !jobsUp && 'no jobs table' }, async () => {
  await PJ.stopPdfPageWorker({ graceMs: 5000 })
  const who = someone()
  await withEnv({ PRO_PDF_PAGES_PER_PERSON: '1', PRO_PDF_PAGES_WAIT_MS: '600' }, async () => {
    const a = await PJ.readPdfPagesQueued(SLIDES, { total: 3, pages: '1', who })
    assert.equal(a.pending, true)
    await assert.rejects(PJ.readPdfPagesQueued(SLIDES, { total: 3, pages: '2', who }), (e) => e.code === 'busy' && e.status === 429 && e.expose && e.retry_after_s === 30 && /이미 1개/.test(e.message))
    // (the same read is not a second one: it is that job)
    const same = await PJ.readPdfPagesQueued(SLIDES, { total: 3, pages: '1', who })
    assert.equal(same.job, a.job)
  })
  await withEnv({ PRO_PDF_PAGES_QUEUE: '0' }, () => assert.rejects(PJ.readPdfPagesQueued(SLIDES, { total: 3, pages: '2', who: someone() }), (e) => e.code === 'busy' && /줄이 찼어요/.test(e.message)))
  // not there: refused before anything is put in
  await assert.rejects(PJ.readPdfPagesQueued(SLIDES, { total: 3, pages: '40', who }), (e) => e.code === 'bad_pages')
  PJ.startPdfPageWorker({ tickMs: 200 })
})

test('AOT-I-08 회사 상한 · 임대가 끝난 일은 한 번 더, 두 번이면 실패(lease)', { skip: !jobsUp && 'no jobs table' }, async () => {
  await PJ.stopPdfPageWorker({ graceMs: 5000 })
  await clearOpen()
  const a = await withEnv({ PRO_PDF_PAGES_WAIT_MS: '300' }, () => PJ.readPdfPagesQueued(SLIDES, { total: 3, pages: '1', who: someone() }))
  const b = await withEnv({ PRO_PDF_PAGES_WAIT_MS: '300' }, () => PJ.readPdfPagesQueued(SLIDES, { total: 3, pages: '2', who: someone() }))
  const tenants = [config.tenantId]
  await withEnv({ PRO_PDF_PAGES_PER_COMPANY: '1' }, async () => {
    const got = await PJ.claim(tenants)
    assert.ok([a.job, b.job].includes(got.id))
    assert.equal(await PJ.claim(tenants), null, '회사에 running 이 상한(1)이면 다음 것은 집지 않는다')
    // its lease runs out (a pod gone): taken once more
    await q(`update pro_pdf_page_jobs set lease_until=now() - interval '1 second' where id=$1`, [got.id])
    const again = await PJ.claim(tenants)
    assert.equal(again.id, got.id)
    assert.equal(again.attempts, 2)
    // and out again: no third time — the sweep fails it, its copy goes
    await q(`update pro_pdf_page_jobs set lease_until=now() - interval '1 second' where id=$1`, [got.id])
    const other = await PJ.claim(tenants)
    assert.notEqual(other?.id, got.id)
    await PJ.sweep({ force: true })
    const dead = await jobOf(got.id)
    assert.deepEqual([dead.status, dead.error], ['failed', 'lease'])
    assert.equal(await objectThere(dead.object_key), false)
    if (other) await q(`update pro_pdf_page_jobs set status='failed', error='test', finished_at=now() where id=$1`, [other.id])
  })
  PJ.startPdfPageWorker({ tickMs: 200 })
})

test('AOT-I-09 따로 도는 작업 파드(server/workers/pdfPages.js)가 집어 읽고, SIGTERM 에 끝난다', { skip: !(poppler && jobsUp) && 'no poppler or no jobs table' }, async () => {
  await PJ.stopPdfPageWorker({ graceMs: 5000 })
  await clearOpen()
  const { spawn } = await import('node:child_process')
  const pod = spawn(process.execPath, [path.join(here, '../workers/pdfPages.js')], {
    cwd: path.join(here, '..'), stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...process.env, PRO_PDF_PAGES_TICK_MS: '200', PRO_PDF_PAGES_PARALLEL: '1' },
  })
  let out = ''
  pod.stdout.on('data', (c) => { out += c }); pod.stderr.on('data', (c) => { out += c })
  try {
    chats.length = 0
    const who = someone()
    const r = await PJ.readPdfPagesQueued(SLIDES, { total: 3, why: '작업 파드', who })
    assert.deepEqual(r.read_pages, [1, 2, 3], out.slice(-800))
    const [row] = await q(`select * from pro_pdf_page_jobs where user_id=$1`, [who])
    assert.notEqual(row.worker, PJ.WORKER_ID, '다른 프로세스(작업 파드)가 집었다')
    assert.match(row.worker, new RegExp(`:${pod.pid}:`))
    assert.equal(chats.length, 1)
  } finally {
    pod.kill('SIGTERM')
    const code = await new Promise((ok) => pod.once('exit', ok))
    assert.equal(code, 0, out.slice(-800))
    assert.match(out, /stopped — 0 job\(s\) left/)
  }
  PJ.startPdfPageWorker({ tickMs: 200 })
})

test('AOT-I-10 아무도 집지 않은 일거리는 넣는 쪽의 sweep 이 끝낸다 — 사람의 줄이 영원히 차지 않는다', { skip: !jobsUp && 'no jobs table' }, async () => {
  await PJ.stopPdfPageWorker({ graceMs: 5000 })
  await clearOpen()
  const who = someone()
  await withEnv({ PRO_PDF_PAGES_PER_PERSON: '1', PRO_PDF_PAGES_WAIT_MS: '300' }, async () => {
    const a = await PJ.readPdfPagesQueued(SLIDES, { total: 3, pages: '1', who })
    assert.equal(a.pending, true)
    // 31 minutes in line, no work pod took it (an app server with the worker off, no pod)
    await q(`update pro_pdf_page_jobs set created_at=now() - interval '31 minutes' where id=$1`, [a.job])
    await PJ.sweep({ force: true }).catch(() => {})
    const stale = await jobOf(a.job)
    assert.deepEqual([stale.status, stale.error], ['failed', 'no-worker'])
    assert.equal(await objectThere(stale.object_key), false)
    // the person's place is free again
    const b = await PJ.readPdfPagesQueued(SLIDES, { total: 3, pages: '2', who })
    assert.equal(b.pending, true)
  })
  await clearOpen()
  PJ.startPdfPageWorker({ tickMs: 200 })
})

test('AOT-I-11 한 쪽도 못 읽은 읽기는 failed(unread) — 다음 호출은 다시 읽는다', { skip: !jobsUp && 'no jobs table' }, async () => {
  await PJ.stopPdfPageWorker({ graceMs: 5000 })
  await clearOpen()
  const who = someone()
  const nothing = async (_buf, o) => ({ text: '', pages_total: o.total, read_pages: [], missing_pages: [1], incomplete: true, read_by: 'model', note: '' })
  PJ.startPdfPageWorker({ tickMs: 200, read: nothing })
  const first = await PJ.readPdfPagesQueued(SLIDES, { total: 3, pages: '1', who })
  assert.equal(first.failed, 'unread')
  assert.match(first.note, /view_pages/)
  await PJ.stopPdfPageWorker({ graceMs: 5000 })
  PJ.startPdfPageWorker({ tickMs: 200 })
  const again = await PJ.readPdfPagesQueued(SLIDES, { total: 3, pages: '1', who })
  assert.deepEqual(again.read_pages, [1])
  assert.equal((await q(`select count(*)::int as n from pro_pdf_page_jobs where user_id=$1`, [who]))[0].n, 2, '실패한 것은 다시 쓰지 않고 새로 읽었다')
})
