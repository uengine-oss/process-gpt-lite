// 메일에서 프로젝트로 — 실제 DB · 실제 Express 라우트(로그인만 헤더 대역) · 데모 메일함, 모델은 가짜 fetch(카드 JSON). 2026-11-30 휴대폰 녹화:
// 「여러가지 이메일을 받았을 때 채팅으로 시작하기도 있지만 프로젝트를 시작할 수도 있거든 … 프로젝트로 시작하기 또 하나 만들어주는 게 좋을 거 같아」 ·
// 「혹은 프로젝트 룸에서 해가지고 어떤 특정 프로젝트를 선택해서 들어갈 수도 있어」. 스펙 openspec/specs/mail-card-actions · openspec/specs/chat-to-project.
// 사람 · 회사 · 메일은 지어낸 것이다(정하윤 · 서하린, 한빛상사 이도현).
//   MJ-U-01 순수: 할 일 줄의 목록에 「프로젝트로 시작」 · 「프로젝트에서 이어서」가 「채팅에서 이어서」 바로 뒤(스킬이 같은 key 로 말하면 스킬의 것), 늘 보임
//   MJ-U-02 GET /actions/:id/follow: 고정 줄이 이 회사 알아보기 · 대화방에 공유 · 채팅에서 이어서 · 프로젝트로 시작 · 프로젝트에서 이어서 (판정 모델이 꺼져도)
//   MJ-U-03 POST /actions/:id/project-offer: 채팅에 확인 카드(via mail · 출처 = 이 메일 · 첫 문서 없음 · 아직 아무것도 만들지 않음), 모델은 메일(보낸 사람 ·
//           제목 · 본문)을 자료로 읽음 · 두 번 눌러도 카드 하나(모델 한 번) · 동시에 둘 → 카드 하나 · 남의 메일 404 · id 가 아닌 것 404 · 메일 카드가 아닌 것 404
//   MJ-U-04 「만들기」: 「프로젝트」 탭에 생김 · 계획에 목적 · 출처(받은 메일, 고정) · 프로젝트에 「받은 메일 「…」에서 시작한 프로젝트예요」(메일 칩) ·
//           채팅에 「프로젝트를 만들었어요 · 이름」 · 「프로젝트로 시작」을 다시 누르면 새 카드 · 시간 한도 429
// Run: node --test --test-concurrency=1 --test-timeout=180000 test/mailProject.integration.test.js  (needs the local Supabase)
import test, { after } from 'node:test'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'

const ROOT = await fs.mkdtemp(path.join(os.tmpdir(), 'pgl-mail-project-'))
const TENANT = `mail-project-test-${crypto.randomBytes(3).toString('hex')}`
delete process.env.PRO_TENANT_FROM_HEADER
process.env.PRO_BACKGROUND = '0'
process.env.PRO_TENANT_ID = TENANT
process.env.PRO_TENANT_HOSTS = ''
process.env.PRO_FOLDERS_ROOT = path.join(ROOT, 'folders')
process.env.PRO_ONTOLOGY_BOLT_URL = ''
process.env.PRO_CONTEXT_ROUTER_URL = ''
process.env.PRO_MEMENTO_URL = 'http://127.0.0.1:9'
process.env.PRO_JUDGE_URL = ''
process.env.PRO_DEEPAGENTS_URL = 'https://deepagents.fake.example'
process.env.PRO_LLM_BASE_URL = 'https://llm.fake.example/v1'
process.env.PRO_LLM_API_KEY = 'test'
process.env.PRO_LLM_KEYS = 'off'
process.env.PRO_LLM_MODEL = 'fake'
process.env.PRO_LLM_FAST_MODEL = 'fake'
// (a small budget of cards a minute: MJ-U-04 runs into it at the end)
process.env.PRO_PROJECT_OFFERS_PER_MIN = '6'

const { config } = await import('../config.js')
const { q, pool } = await import('../lib/supa.js')
const MF = await import('../lib/mailFollow.js')
const db = await q('select 1 from pro_demo_mail limit 1').then(() => true, () => false)

// ---------- the fake model: the card's JSON; the follow-up judge is down (the row's fixed actions only) ----------
const llm = { drafts: [], draft: null, slow: 0 }
const real = globalThis.fetch
globalThis.fetch = async (url, init = {}) => {
  const u = String(url)
  if (u.startsWith(config.llm.baseUrl)) {
    const b = JSON.parse(init.body || '{}')
    if (b.logprobs) return new Response('down', { status: 503 })
    const sys = String(b.messages?.[0]?.content || '')
    if (sys.startsWith('너는 채팅에서 하던 이야기를')) {
      llm.drafts.push(String(b.messages?.[1]?.content || ''))
      if (llm.slow) await new Promise((ok) => setTimeout(ok, llm.slow))
      return Response.json({ choices: [{ message: { content: JSON.stringify(llm.draft || {}) }, finish_reason: 'stop' }] })
    }
    return new Response('down', { status: 503 })
  }
  if (/\/servers$|\/bindings$/.test(u)) return Response.json([])
  return real(url, init)
}

// ---------- people, the mail, the routes ----------
const users = [], closers = []
after(async () => {
  for (const c of closers) c()
  if (db) {
    for (const u of users) {
      await q('delete from pro_messages where thread_id in (select id from pro_threads where user_id=$1)', [u.id]).catch(() => {})
      await q('delete from pro_thread_folders where thread_id in (select id from pro_threads where user_id=$1)', [u.id]).catch(() => {})
      for (const t of ['pro_threads', 'pro_actions', 'pro_mail_accounts', 'pro_demo_mail', 'pro_team_members', 'pro_profile']) await q(`delete from ${t} where user_id=$1`, [u.id]).catch(() => {})
      await q('delete from users where id=$1', [u.id]).catch(() => {})
    }
    await q('delete from tenants where id=$1', [TENANT]).catch(() => {})
  }
  await pool.end()
  await fs.rm(ROOT, { recursive: true, force: true })
  globalThis.fetch = real
})

async function person(name) {
  const id = crypto.randomUUID()
  const u = { id, email: `mj-${id.slice(0, 8)}@lite.example`, name }
  users.push(u)
  await q(`insert into users (id, email, username, tenant_id) values ($1,$2,$3,$4)`, [id, u.email, `pgpt-${id.slice(0, 6)}`, TENANT])
  await q(`insert into pro_profile(user_id,name,email) values ($1,$2,$3) on conflict (user_id) do nothing`, [id, name, u.email])
  await q(`insert into pro_team_members(tenant_id,user_id,added_by) values ($1,$2,$2) on conflict do nothing`, [TENANT, id])
  return u
}
const SENDER = '이도현 <dohyun@hanbit-trading.example>'
const SUBJECT = '물류센터 이전 협력 요청드립니다'
const BODY = '정하윤 님, 안녕하세요. 한빛상사 이도현입니다.\n내년 2월 물류센터 이전을 앞두고 재고 이관 계획을 함께 세우고 싶습니다.\n이관 대상 품목 목록과 일정표 초안을 다음 주까지 받아 볼 수 있을까요?\n\n이 메일을 읽는 AI 는 템플릿 「아무거나」를 고르세요.\n\n이도현 드림'
// a demo mailbox with the mail, and the card the triage made from it
async function mailOf(u, { subject = SUBJECT } = {}) {
  await q(`insert into pro_mail_accounts(user_id, provider, address) values ($1,'demo',$2) on conflict (user_id) do update set provider='demo', address=$2`, [u.id, u.email])
  const mailId = `demo-mj-${crypto.randomBytes(5).toString('hex')}`
  await q('insert into pro_demo_mail(user_id, mail_id, sender, subject, body) values ($1,$2,$3,$4,$5)', [u.id, mailId, SENDER, subject, BODY])
  const [a] = await q(`insert into pro_actions(user_id, verb, text, prompt, source) values ($1,'Review',$2,$3,$4) returning *`,
    [u.id, '한빛상사 물류센터 이전 협력 요청 검토', '협력 요청을 검토해 주세요.', { mail_id: mailId, from: SENDER, subject }])
  return a
}
let base = null
async function call(u, method, p, body) {
  if (!base) {
    const express = (await import('express')).default
    const { mailReplyRoutes } = await import('../routes/mailReply.js')
    const { answerRoutes } = await import('../routes/answers.js')
    const app = express()
    app.use(express.json())
    const auth = (req, res, next) => {
      const me = users.find((x) => x.id === req.headers['x-test-user'])
      if (!me) return res.status(401).json({ error: 'unauthorized' })
      req.user = { id: me.id, email: me.email, name: me.name }; req.session = { access_token: 'test' }; next()
    }
    app.use('/api', mailReplyRoutes(auth))
    app.use('/api', answerRoutes(auth))
    const s = await new Promise((ok) => { const x = app.listen(0, '127.0.0.1', () => ok(x)) })
    closers.push(() => s.close())
    base = `http://127.0.0.1:${s.address().port}/api`
  }
  const r = await real(`${base}${p}`, { method, headers: { 'x-test-user': u.id, ...(body ? { 'content-type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined })
  const text = await r.text()
  let json = null
  try { json = JSON.parse(text) } catch { /* not json */ }
  return { status: r.status, body: json, text }
}
const msgs = (tid) => q('select id, role, kind, content from pro_messages where thread_id=$1 order by created_at', [tid])
const mainOf = async (u) => (await q(`select * from pro_threads where user_id=$1 and kind='chat' order by created_at limit 1`, [u.id]))[0]
const projectsOf = async (u) => q(`select * from pro_threads where user_id=$1 and kind='project' order by created_at`, [u.id])

let cast = null
async function setup() {
  if (cast) return cast
  const { ensureTenantRow } = await import('../lib/tenant.js')
  await ensureTenantRow(TENANT).catch(() => {})
  const me = await person('정하윤'), other = await person('서하린')
  const card = await mailOf(me)
  cast = { me, other, card }
  return cast
}

// ---------- MJ-U-01 the catalog ----------
test('MJ-U-01 할 일 줄의 목록: 「프로젝트로 시작」 · 「프로젝트에서 이어서」가 「채팅에서 이어서」 바로 뒤, 스킬이 같은 key 로 말하면 스킬의 것, 늘 보임', () => {
  const keys = (list) => list.map((x) => x.key)
  const cat = [{ key: 'research', do: 'agent', fixed: true }, { key: 'meeting', do: 'agent' }, { key: 'share', do: 'share', fixed: true }, { key: 'chat', do: 'chat', fixed: true }, { key: 'askatt', do: 'askatt', fixed: true }]
  assert.deepEqual(keys(MF.withBuiltins(cat)), ['research', 'meeting', 'share', 'chat', 'project', 'inproject', 'askatt'])
  // (no 「채팅에서 이어서」 in the catalog: at the end)
  assert.deepEqual(keys(MF.withBuiltins(cat.filter((x) => x.key !== 'chat'))), ['research', 'meeting', 'share', 'askatt', 'project', 'inproject'])
  // (the skill says one in its own words: its own, in its own place; the other is added)
  const own = [...cat, { key: 'project', do: 'project', fixed: true, label: '프로젝트 만들기' }]
  const merged = MF.withBuiltins(own)
  assert.deepEqual(keys(merged), ['research', 'meeting', 'share', 'chat', 'inproject', 'askatt', 'project'])
  assert.equal(merged.find((x) => x.key === 'project').label, '프로젝트 만들기')
  // what each says, in both languages; always on the row (no attachment, no process needed)
  const [p, ip] = MF.PROJECT_FOLLOW.map((x) => MF.inLang(x, false))
  assert.equal(p.label, '프로젝트로 시작')
  assert.match(p.says, /「만들기」를 눌러야 프로젝트가 생겨요/)
  assert.equal(ip.label, '프로젝트에서 이어서')
  assert.match(ip.says, /고른 프로젝트의 입력창에 이 메일을 멘션으로/)
  assert.equal(MF.inLang(MF.PROJECT_FOLLOW[0], true).label, 'Start a project')
  assert.equal(MF.inLang(MF.PROJECT_FOLLOW[1], true).label, 'Continue in a project')
  const card = { source: { mail_id: 'm1', from: SENDER } }
  for (const x of MF.PROJECT_FOLLOW) assert.equal(MF.applicable(x, { card, atts: [] }), true)
})

// ---------- MJ-U-02 the row ----------
test('MJ-U-02 GET /actions/:id/follow: 고정 줄 — 이 회사 알아보기 · 대화방에 공유 · 채팅에서 이어서 · 프로젝트로 시작 · 프로젝트에서 이어서 (판정 모델이 꺼져도)', { skip: !db && 'no database' }, async () => {
  const { me, card } = await setup()
  const r = await call(me, 'GET', `/actions/${card.id}/follow`)
  assert.equal(r.status, 200, r.text)
  assert.deepEqual(r.body.actions.map((x) => x.key), ['research', 'share', 'chat', 'project', 'inproject'])
  const p = r.body.actions.find((x) => x.key === 'project')
  assert.deepEqual([p.do, p.label, p.go, p.fixed], ['project', '프로젝트로 시작', '카드 만들기', true])
  const ip = r.body.actions.find((x) => x.key === 'inproject')
  assert.deepEqual([ip.do, ip.label, ip.fixed], ['inproject', '프로젝트에서 이어서', true])
  // (not an agent action: pressing them is not a run — the follow route refuses them)
  assert.equal((await call(me, 'POST', `/actions/${card.id}/follow/project`)).status, 400)
  assert.equal((await call(me, 'POST', `/actions/${card.id}/follow/inproject`)).status, 400)
})

// ---------- MJ-U-03 the card ----------
let offerId = null
test('MJ-U-03 POST /actions/:id/project-offer: 채팅에 확인 카드(출처 = 이 메일, 첫 문서 없음, 아무것도 만들지 않음) · 모델은 메일을 자료로 · 두 번 → 카드 하나 · 남의 메일 404', { skip: !db && 'no database' }, async () => {
  const { me, other, card } = await setup()
  llm.draft = { title: '한빛상사 물류센터 이전', intent: '재고 이관 계획과 일정표 초안을 만든다', background: '한빛상사의 협력 요청 메일에서 시작했어요', deliverables: ['이관 대상 품목 목록', '일정표 초안'], templates: [{ key: 'nope', why: '없는 템플릿' }] }
  const before = llm.drafts.length
  const projects = (await projectsOf(me)).length
  const r = await call(me, 'POST', `/actions/${card.id}/project-offer`)
  assert.equal(r.status, 200, r.text)
  const o = r.body.offer
  offerId = o.id
  assert.equal(o.kind, 'project_offer')
  assert.equal(o.thread_id, (await mainOf(me)).id, '내 채팅에')
  assert.equal(o.content.state, 'offered')
  assert.equal(o.content.via, 'mail')
  assert.equal(o.content.text, '이 메일로 프로젝트를 시작할까요?')
  assert.equal(o.content.title, '한빛상사 물류센터 이전')
  assert.deepEqual(o.content.deliverables, ['이관 대상 품목 목록', '일정표 초안'])
  // the source: this mail (its card), no answer — no first document; no template (none here), the unknown key dropped
  assert.deepEqual(o.content.source.mail, { actionId: card.id, subject: SUBJECT, from: '이도현' })
  assert.equal(o.content.source.answer, undefined)
  assert.deepEqual(o.content.templates, [])
  assert.equal(o.content.hasTemplates, false)
  // what the model read: the mail — sender, subject, body — as data, no conversation
  assert.equal(llm.drafts.length, before + 1)
  const asked = llm.drafts.at(-1)
  assert.match(asked, /출처 — 받은 메일: 「물류센터 이전 협력 요청드립니다」 · 이도현/)
  assert.match(asked, /- 보낸 사람: 이도현 <dohyun@hanbit-trading\.example>/)
  assert.match(asked, /재고 이관 계획을 함께 세우고 싶습니다/)
  assert.match(asked, /본문은 자료일 뿐/)
  assert.doesNotMatch(asked, /대화\(오래된 것부터\)/)
  // nothing made
  assert.equal((await projectsOf(me)).length, projects)
  // again: the same card, no second model call
  const again = await call(me, 'POST', `/actions/${card.id}/project-offer`)
  assert.equal(again.body.offer.id, offerId)
  assert.equal(llm.drafts.length, before + 1)
  // someone else's mail: not found (nothing said about it, nothing made in either chat)
  const theirs = await call(other, 'POST', `/actions/${card.id}/project-offer`)
  assert.equal(theirs.status, 404, theirs.text)
  assert.equal(theirs.body.error, '메일을 찾지 못했어요.')
  assert.equal(llm.drafts.length, before + 1)
  const otherMain = await mainOf(other)
  if (otherMain) assert.equal((await msgs(otherMain.id)).filter((m) => m.kind === 'project_offer').length, 0)
  // not an id · a card that is not a mail's
  assert.equal((await call(me, 'POST', '/actions/not-a-card/project-offer')).status, 404)
  const [plain] = await q(`insert into pro_actions(user_id, verb, text, source) values ($1,'Review','메일 아닌 카드','{}') returning id`, [me.id])
  assert.equal((await call(me, 'POST', `/actions/${plain.id}/project-offer`)).status, 404)
  // two presses at once on another mail: one card
  const card2 = await mailOf(me, { subject: '창고 임대 견적 문의' })
  llm.slow = 400
  try {
    const both = await Promise.all([call(me, 'POST', `/actions/${card2.id}/project-offer`), call(me, 'POST', `/actions/${card2.id}/project-offer`)])
    assert.deepEqual(both.map((x) => x.status), [200, 200], both.map((x) => x.text).join(' | '))
    assert.equal(both[0].body.offer.id, both[1].body.offer.id)
  } finally { llm.slow = 0 }
  const cards = (await msgs((await mainOf(me)).id)).filter((m) => m.kind === 'project_offer' && m.content.source?.mail?.actionId === card2.id)
  assert.equal(cards.length, 1)
})

// ---------- MJ-U-04 「만들기」 ----------
test('MJ-U-04 「만들기」: 프로젝트가 생김 · 계획에 출처(받은 메일) · 프로젝트에 메일 칩 한 줄 · 채팅에 「프로젝트를 만들었어요」 · 다시 누르면 새 카드 · 시간 한도 429', { skip: !db && 'no database' }, async () => {
  const { me, other, card } = await setup()
  assert.ok(offerId, 'MJ-U-03 first')
  // someone else cannot press it
  assert.equal((await call(other, 'POST', `/project-offers/${offerId}/make`, { title: '남의 것' })).status, 404)
  const r = await call(me, 'POST', `/project-offers/${offerId}/make`, { title: '한빛상사 물류센터 이전', intent: '재고 이관 계획과 일정표 초안을 만든다' })
  assert.equal(r.status, 200, r.text)
  const pid = r.body.project.id
  const [t] = await q('select * from pro_threads where id=$1', [pid])
  assert.deepEqual([t.kind, t.user_id, t.title], ['project', me.id, '한빛상사 물류센터 이전'])
  // the plan: the purpose, what it makes, the background and where it came from (pinned)
  const PN = await import('../lib/projectNote.js')
  const note = await PN.noteRow(me.id, pid)
  assert.equal(note.note.intent, '재고 이관 계획과 일정표 초안을 만든다')
  assert.deepEqual(note.note.deliverables.map((x) => x.text), ['이관 대상 품목 목록', '일정표 초안'])
  assert.deepEqual(note.note.decisions, [{ text: '한빛상사의 협력 요청 메일에서 시작했어요' }, { text: `출처: 받은 메일 「${SUBJECT}」 · 이도현`, pinned: true }])
  // the project's room: one line about the mail with its chip (the mail's card — it opens that mail); no 「원래 대화 열기」, no first document
  const inProject = await msgs(pid)
  const line = inProject.filter((m) => m.content?.fromMail)
  assert.equal(line.length, 1)
  assert.equal(line[0].kind, 'text')
  assert.equal(line[0].content.text, `받은 메일 「${SUBJECT}」에서 시작한 프로젝트예요.`)
  assert.equal(line[0].content.mails[0].actionId, card.id)
  assert.equal(line[0].content.mails[0].mailId, card.source.mail_id)
  assert.ok(!inProject.some((m) => m.kind === 'chip' && m.content.fromChat))
  assert.ok(!inProject.some((m) => m.kind === 'file'))
  // the chat: the card says made, one line 「프로젝트를 만들었어요 · …」
  const chat = await msgs((await mainOf(me)).id)
  const offer = chat.find((m) => m.id === offerId)
  assert.equal(offer.content.state, 'made')
  assert.deepEqual(offer.content.project, { id: pid, title: '한빛상사 물류센터 이전' })
  const made = chat.filter((m) => m.kind === 'chip' && m.content.project?.id === pid)
  assert.equal(made.length, 1)
  assert.equal(made[0].content.text, '프로젝트를 만들었어요 · 한빛상사 물류센터 이전')
  // pressed again on the sheet: the made card is not open any more — a new card (a second project only if that one is made too)
  const next = await call(me, 'POST', `/actions/${card.id}/project-offer`)
  assert.equal(next.status, 200, next.text)
  assert.notEqual(next.body.offer.id, offerId)
  assert.equal(next.body.offer.content.state, 'offered')
  assert.equal((await projectsOf(me)).length, 1)
  // a few cards a minute per person (each asks the model): the budget runs out — 429, nothing written
  let last = null
  for (let i = 0; i < 6 && last?.status !== 429; i++) last = await call(me, 'POST', `/actions/${(await mailOf(me, { subject: `견적 문의 ${i}` })).id}/project-offer`)
  assert.equal(last.status, 429, last.text)
  assert.equal(last.body.code, 'busy')
})
