// 고친 파일 · 새 판은 원래 파일 이름으로 — 실제 DB · Storage(개발 Supabase) 위에서, 운영처럼 에이전트의 작업 공간이 이 서버에 없을 때
// (첨부가 주소로 가는 길: PGPT_ROOT 를 workspace 가 없는 시험 폴더로). 맥락 라우터 · deepagents 는 이 파일이 흉내 낸 스트림(대역).
//   KN-I-01 운영에서 본 에이전트(주소 끝 이름으로 받아 그 이름으로 고친 판을 둠 — 대역): 결과 카드 이름은 「가나정밀 납품 공문.pdf」, 바이트는 고친 판
//   KN-I-02 안내를 따르는 에이전트(턴 글의 「받을 자리」에 받아 같은 이름으로 고침 — 대역): 결과 카드 이름은 원래 이름. 턴 글에 이름 · 주소 · 받을 자리 짝
//   KN-I-03 다음 턴(첨부 없이 「단가 하나 더 고쳐 줘」): 앞 턴의 주소로 다시 받아 키 이름_반영 · 키 이름으로 → 「가나정밀 납품 공문_반영.pdf」 ·
//           「가나정밀 납품 공문.pdf」(같은 이름 = 새 판)
//   KN-I-04 이 대화에 없는 키 이름(다른 방의 첨부 · 아무 uuid)은 바꾸지 않음
//   KN-I-05 ArtCraft 도구에 그 주소를 주면 카드 이름으로 /workspace/uploads/<사람>/<id>/가나정밀 납품 공문.pdf 에 받음(실제 DB 이름 찾기 · 실제 내려받기)
// 개발 DB(supabase-db)가 없으면 건너뜀. 시험 사용자는 무작위 id, 끝나면 그 사람의 방 · 메시지 · 저장 파일을 지움. 회사 · 사람은 지어낸 것.
import test, { after } from 'node:test'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

// ---- the agent's workspace is not on this server (production): process-gpt's .env for the dev keys, no services/ beside it ----
const realRoot = [process.env.PGPT_ROOT, path.join(os.homedir(), 'process-gpt')].find((p) => p && fs.existsSync(path.join(p, '.env')))
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'keepname-int-'))
const fakeRoot = path.join(tmp, 'pgpt')
fs.mkdirSync(fakeRoot)
if (realRoot) fs.symlinkSync(path.join(realRoot, '.env'), path.join(fakeRoot, '.env'))
process.env.PGPT_ROOT = fakeRoot
process.env.PRO_CRAFT_WORK_ROOT = path.join(tmp, 'work')
process.env.PRO_DEEPAGENTS_URL = 'http://agent.kn.invalid'
process.env.PRO_CONTEXT_ROUTER_URL = 'http://router.kn.invalid'
process.env.PRO_MEMENTO_URL = 'http://127.0.0.1:9'
process.env.PRO_LLM_BASE_URL = 'http://127.0.0.1:9/v1'
process.env.PRO_COMPLETION_URL = 'http://127.0.0.1:9'
process.env.PRO_MCP_HUB_URL = 'http://127.0.0.1:9'
process.env.PRO_JUDGE_URL = ''
process.env.PRO_ONTOLOGY_BOLT_URL = ''

const { config } = await import('../config.js')
const { q, pool, admin } = await import('../lib/supa.js')
const up = !!realRoot && await q('select 1').then(() => true, () => false)

// ---- the context router and deepagents, scripted: every /chat/stream becomes a stream this test writes into ----
const realFetch = globalThis.fetch
const streams = []
let wake = []
const enc = new TextEncoder()
const outputs = new Map() // what the agent "stored" for a turn's file: http://agent.kn.invalid/out/<n> → bytes
globalThis.fetch = async (url, opts = {}) => {
  const u = String(url)
  if (u.startsWith(config.deepagentsUrl) || u.startsWith(config.contextRouterUrl)) {
    if (u.includes('/out/')) {
      const b = outputs.get(u)
      return b ? new Response(b, { headers: { 'Content-Type': 'application/pdf' } }) : new Response('no', { status: 404 })
    }
    const body = opts.body ? JSON.parse(opts.body) : {}
    if (u.endsWith('/chat/stop')) return new Response('{"stopped":false}', { headers: { 'Content-Type': 'application/json' } })
    if (u.endsWith('/chat/stream')) {
      let ctl
      const h = { body, url: u, closed: false }
      const rs = new ReadableStream({ start(c) { ctl = c } })
      h.push = (event, data) => ctl.enqueue(enc.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`))
      h.end = () => { if (!h.closed) { h.closed = true; ctl.close() } }
      opts.signal?.addEventListener('abort', () => { if (!h.closed) { h.closed = true; ctl.error(Object.assign(new Error('aborted'), { name: 'AbortError' })) } })
      // the router keeps the conversation the chat names, or opens one (production: a chat's turns go through it, files by address only)
      h.conv = body.conversation_id || `kn${crypto.randomBytes(8).toString('hex')}`
      if (body.metadata?.auto_route) h.push('metadata', { conversation_id: h.conv, routing: { action: body.conversation_id ? 'continue' : 'new', conversation_id: h.conv, context: { title: '납품 공문' } } })
      else h.push('metadata', { conversation_id: h.conv })
      streams.push(h)
      for (const w of wake.splice(0)) w()
      return new Response(rs, { headers: { 'Content-Type': 'text/event-stream' } })
    }
    return new Response('{}', { headers: { 'Content-Type': 'application/json' } })
  }
  if (/\/servers$|\/bindings$/.test(u)) return new Response('[]', { headers: { 'Content-Type': 'application/json' } })
  return realFetch(url, opts)
}
const nth = async (n) => { while (streams.length < n) await new Promise((r) => wake.push(r)); return streams[n - 1] }

const { runTurn } = await import('../lib/agent.js')
const { saveAttachment } = await import('../lib/attachments.js')
const W = await import('../lib/craftWork.js')

const stamp = crypto.randomBytes(3).toString('hex')
const user = { id: crypto.randomUUID(), email: `pro-rt-keep-file-name-${stamp}@uengine.org`, name: '윤가람' }
const session = { access_token: 'test-token' }
const NAME = '가나정밀 납품 공문.pdf'
const threads = []
async function chat() {
  const [t] = await q(`insert into pro_threads(user_id,kind,title) values ($1,'chat','채팅') returning id`, [user.id])
  threads.push(t.id)
  return t.id
}
const cardsOf = async (tid, role = 'agent') => (await q(`select content from pro_messages where thread_id=$1 and kind='file' and role=$2 order by created_at`, [tid, role])).map((r) => r.content)

// a one-page PDF with a line of text (offsets counted, so a viewer takes it)
function PDF(lines) {
  const stream = lines.map((t, i) => `BT /F1 18 Tf 72 ${760 - i * 28} Td (${t}) Tj ET`).join('\n')
  const objs = ['<< /Type /Catalog /Pages 2 0 R >>', '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
    `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>']
  let out = '%PDF-1.4\n'
  const offs = []
  objs.forEach((o, i) => { offs.push(out.length); out += `${i + 1} 0 obj\n${o}\nendobj\n` })
  const x = out.length
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${offs.map((n) => `${String(n).padStart(10, '0')} 00000 n \n`).join('')}`
  out += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${x}\n%%EOF\n`
  return Buffer.from(out, 'latin1')
}
const ORIGINAL = PDF(['Gana Precision - delivery notice', 'Unit price: 12,000'])

// the agent's side: the address it was given in the turn's words (the attachment's own, by its storage key), and the place the hint says
const addressIn = (message) => /(https?:\/\/\S+\/att\/[0-9a-f-]{36}\.pdf)/.exec(message)?.[1]
const placeIn = (message) => /받을 자리 "([^"]+)"/.exec(message)?.[1]
let outN = 0
// a file the agent wrote in its conversation folder and stored for the turn (deepagents: the write, then the stored copy's address)
function wrote(h, name, bytes) {
  const p = `/workspace/.bpmn/${h.conv}/${name}`
  const url = `${config.deepagentsUrl}/out/${++outN}`
  outputs.set(url, bytes)
  h.push('message', { type: 'file_artifact', path: p, name, ext: 'pdf' })
  h.push('message', { type: 'file_artifact', path: p, name, ext: 'pdf', url })
}
// download the attachment as the agent does on its pod (the real storage), and its edit
async function edit(address, line) {
  const r = await realFetch(address)
  assert.equal(r.status, 200, `받기 ${address}`)
  const got = Buffer.from(await r.arrayBuffer())
  assert.ok(got.equals(ORIGINAL), '받은 파일은 올린 파일')
  return PDF(['Gana Precision - delivery notice', line])
}

after(async () => {
  globalThis.fetch = realFetch
  if (up) {
    const l = await admin.storage.from('files').list(`pgpt-pro/${user.id}/att`, { limit: 100 }).catch(() => ({ data: [] }))
    const top = await admin.storage.from('files').list(`pgpt-pro/${user.id}`, { limit: 100 }).catch(() => ({ data: [] }))
    const keys = [...(l.data || []).map((o) => `pgpt-pro/${user.id}/att/${o.name}`), ...(top.data || []).filter((o) => o.id).map((o) => `pgpt-pro/${user.id}/${o.name}`)]
    if (keys.length) await admin.storage.from('files').remove(keys).catch(() => {})
    if (threads.length) await q('delete from pro_threads where id = any($1)', [threads])
    await q('delete from context_threads where user_id=$1', [user.id]).catch(() => {})
  }
  await pool.end()
  const { closeOntology } = await import('../lib/ontology/store.js')
  await closeOntology().catch(() => {})
  fs.rmSync(tmp, { recursive: true, force: true })
})

let tid, att, id
test('KN-I-01 운영에서 본 에이전트(주소 끝 이름으로 받고 고침 — 대역): 결과 카드는 원래 이름, 바이트는 고친 판', { skip: !up }, async () => {
  tid = await chat()
  att = await saveAttachment(user, NAME, 'application/pdf', ORIGINAL)
  // the workspace is not here: the attachment goes by its address, whose last part is its storage key
  assert.equal(att.path, undefined)
  id = /\/att\/([0-9a-f-]{36})\.pdf$/.exec(att.url)[1]
  const n0 = streams.length
  const p = runTurn({ user, session, threadId: tid, text: '이 공문에 단가 반영해 줘', files: [att] })
  const h = await nth(n0 + 1)
  assert.ok(h.url.startsWith(config.contextRouterUrl), '채팅 턴은 맥락 라우터로(운영과 같은 길)')
  assert.equal(addressIn(h.body.message), att.url)
  // what the agent did in production: saved it under the address's last part and kept its edit there
  const edited = await edit(addressIn(h.body.message), 'Unit price: 13,500 (applied)')
  wrote(h, `${id}.pdf`, edited)
  h.push('message', { type: 'token', content: `단가를 반영했어요: /workspace/.bpmn/${h.conv}/${id}.pdf` })
  h.end()
  await p
  const cards = await cardsOf(tid)
  assert.equal(cards.length, 1, JSON.stringify(cards))
  assert.equal(cards[0].name, NAME, '키 이름이 아니라 올린 파일의 이름')
  const got = Buffer.from(await (await realFetch(cards[0].url)).arrayBuffer())
  assert.ok(got.equals(edited), '카드는 고친 판')
  // the person's own attachment card is there too, under its name
  assert.deepEqual((await cardsOf(tid, 'user')).map((c) => c.name), [NAME])
})

test('KN-I-02 안내를 따르는 에이전트(받을 자리에 받아 같은 이름으로 고침 — 대역): 턴 글의 이름 · 주소 · 받을 자리 짝, 결과 카드는 원래 이름', { skip: !up }, async () => {
  const t2 = await chat()
  const a2 = await saveAttachment(user, NAME, 'application/pdf', ORIGINAL)
  const id2 = /\/att\/([0-9a-f-]{36})\.pdf$/.exec(a2.url)[1]
  const n0 = streams.length
  const p = runTurn({ user, session, threadId: t2, text: '이 공문에 단가 반영해 줘', files: [a2] })
  const h = await nth(n0 + 1)
  const m = h.body.message
  assert.ok(m.includes(`${NAME} — 주소 ${a2.url} → 받을 자리 "/workspace/uploads/${user.id}/${id2}/${NAME}"`), m)
  assert.match(m, /주소 끝의 이름\(<uuid>\.<확장자>\)은 저장소 키라서 파일 이름이 아니에요/)
  assert.match(m, /결과 파일도 원래 이름 그대로/)
  const place = placeIn(m)
  const edited = await edit(addressIn(m), 'Unit price: 13,500 (applied)')
  wrote(h, path.posix.basename(place), edited)
  h.push('message', { type: 'token', content: '단가를 반영했어요.' })
  h.end()
  await p
  const cards = await cardsOf(t2)
  assert.deepEqual(cards.map((c) => c.name), [NAME])
})

test('KN-I-03 다음 턴(첨부 없이): 앞 턴의 주소로 다시 받아 키 이름_반영 · 키 이름으로 → 원래 이름_반영 · 원래 이름(같은 이름 = 새 판)', { skip: !up }, async () => {
  assert.ok(tid && att, 'KN-I-01 먼저')
  const n0 = streams.length
  const p = runTurn({ user, session, threadId: tid, text: '단가 하나 더 고쳐 줘' })
  const h = await nth(n0 + 1)
  // (no attachment in this message: the address is the earlier turn's — the agent's history in production)
  assert.equal(addressIn(h.body.message), undefined)
  const v2 = await edit(att.url, 'Unit price: 14,000 (applied again)')
  wrote(h, `${id}_반영.pdf`, v2)
  wrote(h, `${id}.pdf`, v2)
  h.push('message', { type: 'token', content: '한 번 더 고쳤어요.' })
  h.end()
  await p
  const names = (await cardsOf(tid)).map((c) => c.name)
  assert.deepEqual(names, [NAME, '가나정밀 납품 공문_반영.pdf', NAME])
})

test('KN-I-04 이 대화에 없는 키 이름은 바꾸지 않음(다른 방의 첨부 · 아무 uuid)', { skip: !up }, async () => {
  const t4 = await chat()
  const n0 = streams.length
  const p = runTurn({ user, session, threadId: t4, text: '공문 하나 새로 만들어 줘' })
  const h = await nth(n0 + 1)
  const other = crypto.randomUUID()
  wrote(h, `${id}.pdf`, PDF(['other room']))
  wrote(h, `${other}.pdf`, PDF(['any uuid']))
  h.push('message', { type: 'token', content: '만들었어요.' })
  h.end()
  await p
  const names = (await cardsOf(t4)).map((c) => c.name).sort()
  assert.deepEqual(names, [`${id}.pdf`, `${other}.pdf`].sort())
})

test('KN-I-05 ArtCraft 도구에 그 주소를 주면: 카드 이름으로 /workspace/uploads/<사람>/<id>/ 에 받음(실제 DB · Storage)', { skip: !up }, async () => {
  assert.ok(att, 'KN-I-01 먼저')
  const { root, standIn } = await W.craftRoot({ userId: user.id })
  assert.equal(standIn, true)
  const out = await W.prepareArgs({ file: att.url }, { root, standIn, userId: user.id })
  assert.equal(out.file, `/workspace/uploads/${user.id}/${id}/${NAME}`)
  assert.ok(fs.readFileSync(path.join(root, 'uploads', user.id, id, NAME)).equals(ORIGINAL))
})
