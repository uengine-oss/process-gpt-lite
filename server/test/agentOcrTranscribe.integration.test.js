// 그림 PDF 읽기 · 받아쓰기 키 거절 — 통합(가짜 모델). 2026-12-12 운영(change agent-ocr-transcribe): 프로젝트의 슬라이드 PDF 13쪽(그림뿐)을 읽지 못해
// 샌드박스 OCR 로 갔고, 오디오 오버뷰 m4a 받아쓰기는 http-401 로 두 번 실패했다. 실제 poppler(pdftotext · pdfinfo · pdftoppm) · 실제 llm.js · 실제
// lib/meetings/transcribe.js · 실제 /mcp/models(JSON-RPC, 사람의 토큰)를, 가짜 LiteLLM 하나(채팅 · 받아쓰기 — 이 파일이 띄움) 앞에서 돌린다.
// 가짜 모델은 그림을 읽지 못한다: 받은 쪽 머리([n쪽])와 그림의 형식 · 크기를 기록하고, 쪽마다 정해 둔 글로 답한다. 사람 · 회사 이름은 지어낸 것.
//   AOT-I-01 그림만 든 슬라이드 PDF(server/fixtures/pages/slides-ko.pdf, 3쪽)를 chat_file_read 로 → 쪽 그림 세 장(JPEG · 긴 변 1568 · [1쪽]…[3쪽])이 한 번에
//            모델로, 답은 쪽마다 옮긴 글(read_by model · read_pages 1-3) — 「글을 찾지 못했어요」가 아니다
//   AOT-I-02 글이 있는 PDF(notice-text.pdf)는 그대로 글 — 모델을 부르지 않는다
//   AOT-I-03 pages 로 한 쪽만(「2」) — 그 쪽만 그려 모델로
//   AOT-I-04 /mcp/models transcribe_audio: 받아쓰기 서비스가 두 모델 모두 401(키를 받지 않음) → isError · code key_refused · retry false · 「다시 불러도 같아요」,
//            서비스는 모델마다 한 번씩만 불렸다(로컬 Supabase 저장소가 없으면 건너뜀)
// Run: cd server && NODE_PATH=<node_modules with word-extractor> node --test --test-concurrency=1 test/agentOcrTranscribe.integration.test.js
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
const CR = await import('../lib/chatFileRead.js')
const { withLang } = await import('../lib/lang.js')
const { config } = await import('../config.js')
const M = await import('../mcp/models.js')
const AGT = await import('../lib/agentTokens.js')
const { admin, pool } = await import('../lib/supa.js')
const storageUp = await admin.storage.from('files').list('pgpt-pro', { limit: 1 }).then((r) => !r.error, () => false)

const express = (await import('express')).default
const app = express()
app.use(express.json({ limit: '2mb' }))
M.mountModels(app)
const srv = await new Promise((ok) => { const x = app.listen(0, '127.0.0.1', () => ok(x)) })
const keys = []
after(async () => {
  srv.close(); fake.closeAllConnections?.(); fake.close()
  if (keys.length) await admin.storage.from('files').remove(keys).catch(() => {})
  await pool.end().catch(() => {})
  fs.rmSync(tmp, { recursive: true, force: true })
})

// the room as a test gives it: these cards, and the bytes kept for each (never an address fetched); the reading itself is the real one
const ME = { id: crypto.randomUUID(), email: 'aot@example.test' }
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

test('AOT-I-01 그림만 든 슬라이드 PDF 를 chat_file_read 로 — 쪽 그림 세 장이 모델로, 답은 쪽마다 옮긴 글', { skip: !poppler && 'no poppler on this machine' }, async () => {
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

test('AOT-I-03 pages 로 한 쪽만 — 그 쪽만 그려 모델로', { skip: !poppler && 'no poppler on this machine' }, async () => {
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
