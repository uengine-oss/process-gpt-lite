// LiteLLM 모델 공통 도구 서버(pgpt-models, /mcp/models — mcp/models.js)를 MCP 로 부른다: 에이전트(deepagents)가 부르는 그대로 JSON-RPC 로,
// 사람의 토큰(Bearer {{user_jwt}})과 함께. 2026-12-03 사용자 결정 — 「우리 라이트 LLM 쪽에서 전체적으로 에이전트들한테 그런 모델들을 공급해주는
// [인터페이스가] SDK 에 없어」 → 채팅 외 모델은 공통 MCP 서버 하나로, 첫 도구는 받아쓰기(transcribe_audio). 받아쓰기 서비스는 가짜, 저장소 ·
// 공유 폴더는 로컬 Supabase(없으면 그 시험만 건너뜀). 사람 · 회사 이름은 지어낸 것.
//   TA-M-01 기본 도구 목록에 pgpt-models(/mcp/models), 도구 목록에 transcribe_audio — 「설치하거나 내려받지 마세요」 · file · folder · path · language,
//           모델 종류 표(종류 · LiteLLM 경로 · 기존 설정 이름 · 준비 여부)로 늘릴 수 있다
//   TA-M-02 토큰 없이 부르면 거절, 이 서버가 모르는 토큰은 401
//   TA-M-03 사람의 토큰으로: 그 사람의 채팅 첨부(저장소 주소)를 받아쓴다 — 주 언어 · 모델 · 길이, 남의 첨부 · 다른 호스트는 거절(그 호스트를 부르지 않음)
//   TA-M-04 공유 폴더의 녹음은 folder · path 로 — 구성원이 아니면 폴더를 찾지 못한다 · 25MB 넘는 녹음은 크기만 보고 읽지 않는다(ffmpeg 없는 서버)
//   cd server && node --test test/modelsMcp.test.js
import test, { after } from 'node:test'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import http from 'node:http'
import { fileURLToPath } from 'node:url'

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pgpt-models-mcp-'))
process.env.PRO_FOLDERS_ROOT = tmp
process.env.PRO_BACKGROUND = '0'
process.env.PRO_TRANSCRIBE_API_KEY = 'test-key-not-real'
process.env.PRO_TRANSCRIBE_MODEL = 'gpt-4o-mini-transcribe'
process.env.PRO_TRANSCRIBE_FALLBACK_MODEL = 'whisper-1'
process.env.PRO_TRANSCRIBE_SELFTEST_MIN = '0'
// (the parts are sent as the file is when this machine has no ffmpeg — the call is the same either way)
process.env.PRO_FFMPEG = '0'

const here = path.dirname(fileURLToPath(import.meta.url))
const CALL = fs.readFileSync(path.join(here, '../fixtures/stt/call-ko.m4a')) // macOS say -v Yuna, a made-up call

// ---- the fake /v1/audio/transcriptions, and a stand-in for any other host (it must never be called) ----
const seen = []
const fake = http.createServer(async (req, res) => {
  const chunks = []
  for await (const c of req) chunks.push(c)
  if (!req.url.endsWith('/audio/transcriptions')) { seen.push({ other: req.url }); res.writeHead(404).end(); return }
  const form = await new Request('http://fake' + req.url, { method: 'POST', headers: req.headers, body: Buffer.concat(chunks) }).formData()
  const file = form.get('file')
  seen.push({ model: form.get('model'), language: form.get('language'), fileName: file?.name, size: file?.size })
  res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify({ text: '여보세요, 달빛 커피 김하늘입니다. 내일 오전 열 시에 원두 스무 봉 배송 부탁드립니다.' }))
})
await new Promise((ok) => fake.listen(0, '127.0.0.1', ok))
const FAKE = `http://127.0.0.1:${fake.address().port}`
process.env.PRO_TRANSCRIBE_BASE_URL = `${FAKE}/v1`

const { config } = await import('../config.js')
const { LITE_TOOL_SERVERS } = await import('../mcp/toolServers.js')
const M = await import('../mcp/models.js')
const AGT = await import('../lib/agentTokens.js')
const { q, pool, admin } = await import('../lib/supa.js')
const storageUp = await admin.storage.from('files').list('pgpt-pro', { limit: 1 }).then((r) => !r.error, () => false)
const db = await q('select 1 from pro_folders limit 1').then(() => true, () => false)

const express = (await import('express')).default
const app = express()
app.use(express.json({ limit: '2mb' }))
M.mountModels(app)
const srv = await new Promise((ok) => { const x = app.listen(0, '127.0.0.1', () => ok(x)) })
const URL_ = `http://127.0.0.1:${srv.address().port}/mcp/models`

const keys = [], folders = []
after(async () => {
  srv.close(); fake.closeAllConnections?.(); fake.close()
  if (keys.length) await admin.storage.from('files').remove(keys).catch(() => {})
  for (const f of folders) await q('delete from pro_folders where id=$1', [f.id]).catch(() => {})
  await pool.end().catch(() => {})
  fs.rmSync(tmp, { recursive: true, force: true })
})

let id = 0
async function rpc(method, params, jwt) {
  const r = await fetch(URL_, { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream', ...(jwt != null ? { authorization: `Bearer ${jwt}` } : {}) },
    body: JSON.stringify({ jsonrpc: '2.0', id: ++id, method, params }) })
  const body = await r.text()
  let j
  try { j = JSON.parse(body) } catch { j = JSON.parse(/^data: (.*)$/m.exec(body)[1]) }
  return { status: r.status, ...j }
}
const call = (args, jwt) => rpc('tools/call', { name: 'transcribe_audio', arguments: args }, jwt)
const out = (r) => { const t = r.result?.content?.[0]?.text; try { return JSON.parse(t) } catch { return t } }
// a person, and the token a turn handed their agent run (lib/agentTokens.js — accepted while the run lives)
function person() {
  const u = { id: crypto.randomUUID(), email: `ta-m-${crypto.randomBytes(3).toString('hex')}@lite.example` }
  const jwt = `test-run-token-${crypto.randomUUID()}`
  AGT.hand(jwt, { user: u, authUser: u, alive: () => true })
  return { ...u, jwt }
}

test('TA-M-01 pgpt-models 는 기본 도구이고, 첫 도구는 transcribe_audio — 모델 종류 표로 늘린다', async () => {
  assert.deepEqual(LITE_TOOL_SERVERS.find((t) => t.key === 'models'), { key: 'models', paths: ['models'], server: 'pgpt-models' })
  const r = await rpc('tools/list', {})
  const tools = r.result.tools
  assert.deepEqual(tools.map((t) => t.name), ['transcribe_audio', 'read_video'])
  const t = tools[0]
  assert.match(t.description, /설치하거나 내려받지 마세요/)
  assert.match(t.description, /「첨부 파일」/)
  assert.deepEqual(Object.keys(t.inputSchema.properties).sort(), ['file', 'folder', 'language', 'path'])
  // the table more kinds go into: what it is, LiteLLM's path, the settings that point at it (the existing ones), whether it is set up
  assert.deepEqual(M.MODEL_KINDS.map((k) => [k.kind, k.endpoint, k.tool.name]), [['transcription', '/audio/transcriptions', 'transcribe_audio'], ['video', '/chat/completions', 'read_video']])
  assert.deepEqual(M.MODEL_KINDS[0].settings, ['PRO_TRANSCRIBE_BASE_URL', 'PRO_TRANSCRIBE_API_KEY', 'PRO_TRANSCRIBE_MODEL', 'PRO_TRANSCRIBE_FALLBACK_MODEL'])
  assert.equal(M.MODEL_KINDS[0].ready(), true)
})

test('TA-M-02 토큰 없이는 거절, 모르는 토큰은 401', async () => {
  const none = await call({ file: 'x' })
  assert.equal(none.result.isError, true)
  assert.match(out(none), /unauthorized/)
  const bad = await call({ file: 'x' }, `never-handed-${crypto.randomUUID()}`)
  assert.equal(bad.status, 401)
  assert.equal(bad.error.code, -32001)
  assert.equal(seen.length, 0)
})

test('TA-M-03 사람의 토큰으로 그 사람의 채팅 첨부를 받아쓴다 · 남의 첨부 · 다른 호스트는 거절', { skip: !storageUp && 'no local storage' }, async () => {
  const a = person(), b = person()
  const key = `pgpt-pro/${a.id}/att/${crypto.randomUUID()}.m4a`
  const { error } = await admin.storage.from('files').upload(key, CALL, { contentType: 'application/octet-stream' })
  assert.ifError(error)
  keys.push(key)
  const url = `${config.supabaseUrl}/storage/v1/object/public/files/${key}`
  seen.length = 0
  const r = await call({ file: url }, a.jwt)
  assert.equal(r.result.isError, undefined, JSON.stringify(r.result))
  const got = out(r)
  assert.equal(got.text, '여보세요, 달빛 커피 김하늘입니다. 내일 오전 열 시에 원두 스무 봉 배송 부탁드립니다.')
  assert.deepEqual([got.language, got.model, got.duration_s, got.parts], ['ko', 'gpt-4o-mini-transcribe', 9.9, 1])
  assert.deepEqual(seen, [{ model: 'gpt-4o-mini-transcribe', language: 'ko', fileName: 'speech.m4a', size: CALL.length }])
  // someone else's attachment: not theirs to read
  const other = await call({ file: url }, b.jwt)
  assert.equal(other.result.isError, true)
  assert.equal(out(other).code, 'not_allowed')
  // another host with the same path (here the fake's own address): refused, and that host is never called
  const ssrf = await call({ file: `${FAKE}/storage/v1/object/public/files/${key}` }, a.jwt)
  assert.equal(out(ssrf).code, 'not_allowed')
  assert.equal(seen.length, 1, 'nothing more reached any host')
  // the person speaks another language in this recording: the agent names it
  await call({ file: url, language: 'en' }, a.jwt)
  assert.equal(seen.at(-1).language, 'en')
})

test('TA-M-04 공유 폴더의 녹음은 folder · path 로, 구성원이 아니면 찾지 못한다', { skip: !(db && storageUp) && 'no local database' }, async () => {
  const S = await import('../lib/folders/service.js')
  const a = person(), b = person()
  const f = await S.createFolder({ id: a.id, email: a.email, name: '한서연' }, { name: `통화 녹음 ${Date.now()}` })
  folders.push(f)
  await S.upload(f, { id: a.id, email: a.email, name: '한서연' }, '고객/달빛 커피 통화.m4a', CALL)
  seen.length = 0
  const r = await call({ folder: f.name, path: '고객/달빛 커피 통화.m4a' }, a.jwt)
  const got = out(r)
  assert.equal(got.file, '달빛 커피 통화.m4a')
  assert.match(got.text, /달빛 커피 김하늘/)
  assert.equal(seen.length, 1)
  const no = await call({ folder: f.name, path: '고객/달빛 커피 통화.m4a' }, b.jwt)
  assert.equal(no.result.isError, true)
  assert.match(JSON.stringify(out(no)), /찾지 못했어요/)
  assert.equal(seen.length, 1)
  // a recording past what this server can send (no ffmpeg here: 25 MB): refused by its size (git cat-file -s), not read
  const big = Buffer.concat([CALL, Buffer.alloc(26 * 1024 * 1024 - CALL.length)])
  await S.upload(f, { id: a.id, email: a.email, name: '한서연' }, '고객/긴 통화.m4a', big)
  const S2 = await import('../lib/folders/service.js')
  const r2 = await call({ folder: f.name, path: '고객/긴 통화.m4a' }, a.jwt)
  assert.equal(r2.result.isError, true)
  assert.equal(out(r2).code, 'too_large')
  assert.equal(out(r2).limit_mb, 25)
  assert.equal(await S2.blobSize(f, 'main', '고객/긴 통화.m4a'), big.length)
  assert.equal(seen.length, 1, 'nothing more went to the service')

})
