// 프로세스 보드 — 실제 DB 위의 서버 동작(change process-kanban-sales-example, server/lib/boards/service.js · question.js, design §3 · §8 · §9 · §10).
// 판정 서버 · 모델은 이 파일이 띄운 대역이다(질문의 글을 보고 대본대로 — 시험의 대역이지 앱의 판단이 아니다).
//   PB-I-01 프로세스의 단계에서 초안 · 관리자만 만들기 · 영업 템플릿 + 예제 건(가상) · 역할 담당 자동 · 프로세스 하나에 보드 하나
//   PB-I-02 신청: 첫 단계 · 번호 · 담당 배정(열린 건이 가장 적은 사람) · 담당에게 알림 · 신청한 사람은 자기 건만 본다(다른 건은 404)
//   PB-I-03 옮기기: 신청한 사람은 못 옮김 · 들어가려면 채울 칸(409) · 채우며 옮김 · 앞 단계가 바뀌었으면 409 stale · 실패는 까닭 · 알림
//   PB-I-04 승인: 관문(409) · 승인 요청 · 두 번째 요청 409 · 다른 역할은 결정 못 함 · 팀장이 승인하면 같은 트랜잭션에서 계약으로 · 알림
//   PB-I-05 질문: AI 가 안내로 답함(근거) · 사람(역할)에게 넘김 · 안내에 없으면 담당 · 모델이 없으면 담당 · 「사람에게 묻기」
//   PB-I-06 회사 경계: 다른 회사에서는 보드 · 카드가 없다(404), 목록에도 없다
//   PB-I-07 보드 고치기: 카드가 있는 단계는 못 뺌(409) · 관리자 · 주인만 · 참여자는 팀원만
//   PB-I-08 판정 중 서버가 내려가 「읽는 중」으로 남은 질문은 다음에 카드를 열 때 담당에게
//   PB-I-09 회사 프로세스 지도의 프로세스: 흔한 길(주 입구 → 가장 흔한 다음)의 일, 그 밖의 일은 뒤에 — 지도 읽기는 대역
//   PB-I-10 네 눈: 자기가 낸 승인 요청은 관리자라도 결정하지 못하고(403 self_decide), 관문 역할의 다른 사람이 결정한다
// 데이터베이스가 없으면 건너뜀. 시험 회사 pb-it-<무작위>, 사람 · 회사는 지어낸 것. 끝나면 지움.
//   cd server && NODE_PATH=<word-extractor 가 든 node_modules — 지도 프로세스 시험이 lib/ontology/run.js 를 읽음> node --test --test-concurrency=1 test/boards.integration.test.js
import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import http from 'node:http'
import crypto from 'node:crypto'

// ---- the stand-in judge and model (one server), set before config.js reads the environment ----
const seen = { judge: [], answer: [] }
const qOf = (state) => /\[(?:질문|Question)\] (.*)$/m.exec(String(state || ''))?.[1] || ''
const bodyOf = (req) => new Promise((ok) => { let raw = ''; req.on('data', (c) => { raw += c }); req.on('end', () => { try { ok(JSON.parse(raw)) } catch { ok({}) } }) })
const json = (res, o, status = 200) => { res.writeHead(status, { 'content-type': 'application/json' }); res.end(JSON.stringify(o)) }
const fakes = http.createServer(async (req, res) => {
  const b = await bodyOf(req)
  if (req.url.startsWith('/judge')) {
    const said = qOf(b.state)
    seen.judge.push({ said, options: (b.options || []).map((o) => o.key) })
    const keys = (b.options || []).map((o) => o.key)
    if (keys.includes('ai')) return json(res, { probabilities: /유효|할인 한도/.test(said) || /재고/.test(said) ? { ai: 0.9, person: 0.1 } : { ai: 0.1, person: 0.9 }, model: 'stand-in' })
    // routing: 15% discount → the sales lead; anything else → the owner
    return json(res, { probabilities: Object.fromEntries(keys.map((k) => [k, /15%/.test(said) ? (k === 'role_lead' ? 0.85 : 0.05) : (k === 'owner' ? 0.8 : 0.05)])), model: 'stand-in' })
  }
  const user = String(b.messages?.at(-1)?.content || '')
  const said = qOf(user)
  seen.answer.push(said)
  const content = /재고/.test(said) ? { found: false, answer: '', basis: '' } : { found: true, answer: '견적은 보낸 날부터 30일 동안 유효해요.', basis: '안내 · 견적 유효 기간' }
  json(res, { choices: [{ message: { role: 'assistant', content: JSON.stringify(content) }, finish_reason: 'stop' }] })
})
await new Promise((ok) => fakes.listen(0, '127.0.0.1', ok))
const FAKE = `http://127.0.0.1:${fakes.address().port}`
const TENANT = `pb-it-${crypto.randomBytes(3).toString('hex')}`
const OTHER = `${TENANT}-x`
Object.assign(process.env, {
  PRO_TENANT_ID: TENANT, PRO_TENANT_HOSTS: `pb-other.localhost=${OTHER}`, PRO_JUDGE_URL: `${FAKE}/judge`, PRO_JUDGE_LLM: '0', PRO_LLM_BASE_URL: `${FAKE}/v1`, PRO_LLM_API_KEY: 'test', PRO_LLM_KEYS: 'off',
  PRO_LLM_FAST_MODEL: 'fast-fake', PRO_LLM_MODEL: 'main-fake', PRO_ONTOLOGY_BOLT_URL: '',
})

const { q, pool } = await import('../lib/supa.js')
const { withTenant } = await import('../lib/tenant.js')
const { withLang } = await import('../lib/lang.js')
const B = await import('../lib/boards/service.js')
const QN = await import('../lib/boards/question.js')
const up = await q('select 1').then(() => true, () => false)
const skip = up ? false : 'no database'

const person = (name) => ({ id: crypto.randomUUID(), email: `pb-${crypto.randomBytes(3).toString('hex')}@example.test`, name })
const ADMIN = person('권태오'), GARAM = person('윤가람'), HAYUN = person('정하윤'), LEAD = person('문서윤'), MATE = person('한지우'), OUT = person('바깥사람')
const DEF = `pb_sales_${crypto.randomBytes(3).toString('hex')}`
let BOARD, CARD
const T = (fn) => withTenant(TENANT, () => withLang('ko', fn))
const code = async (p, c) => { try { await p; assert.fail(`expected ${c}`) } catch (e) { assert.equal(e.code, c, e.message); return e } }
const waitFor = async (fn, ms = 8000) => { const t = Date.now(); for (;;) { const v = await fn(); if (v) return v; if (Date.now() - t > ms) throw new Error('timed out'); await new Promise((r) => setTimeout(r, 100)) } }
const noticesOf = (u) => q(`select title, url from notifications where tenant_id=$1 and user_id=$2 order by time_stamp`, [TENANT, u.id])

before(async () => {
  if (!up) return
  for (const t of [TENANT, OTHER]) await q(`insert into tenants (id) values ($1) on conflict (id) do nothing`, [t])
  for (const [u, admin] of [[ADMIN, true], [GARAM, false], [HAYUN, false], [LEAD, false], [MATE, false]]) {
    await q(`insert into users (id, email, username, tenant_id, is_admin) values ($1,$2,$3,$4,$5)`, [u.id, u.email, u.name, TENANT, admin])
    await q(`insert into pro_team_members (tenant_id, user_id, added_by) values ($1,$2,$2) on conflict do nothing`, [TENANT, u.id])
  }
  await q(`insert into users (id, email, username, tenant_id, is_admin) values ($1,$2,$3,$4,false)`, [OUT.id, OUT.email, OUT.name, OTHER])
  await q(`insert into pro_team_members (tenant_id, user_id, added_by) values ($1,$2,$2)`, [OTHER, OUT.id])
  // the 「영업 관리(가상)」 process — a registered definition (read only by the boards)
  const acts = [['a1', '리드 접수', '영업 담당'], ['a2', '상담 · 요구 파악', '영업 담당'], ['a3', '제안 · 데모', '프리세일즈'], ['a4', '견적', '영업 담당'], ['a5', '계약', '영업 팀장']]
  await q(`insert into proc_def (id, name, definition, tenant_id) values ($1,$2,$3,$4)`, [DEF, '영업 관리(가상)', {
    roles: [{ name: '영업 담당' }, { name: '프리세일즈' }, { name: '영업 팀장' }],
    activities: acts.map(([id, name, role]) => ({ id, name, role, type: 'userTask' })),
    events: [{ id: 'start', type: 'startEvent' }, { id: 'end', type: 'endEvent' }],
    sequences: [['start', 'a1'], ['a1', 'a2'], ['a2', 'a3'], ['a3', 'a4'], ['a4', 'a5'], ['a5', 'end']].map(([source, target]) => ({ source, target })),
  }, TENANT])
  // the company's tenant-wide role holders (설정 › 팀 · 역할): the board takes them for roles of the same name
  for (const [role, u] of [['영업 담당', GARAM], ['영업 팀장', LEAD]]) await q(`insert into pro_role_assignments (tenant_id, proc_def_id, role, user_id, updated_by) values ($1,'*',$2,$3,$3)`, [TENANT, role, u.id])
})
after(async () => {
  if (up) {
    for (const t of [TENANT, OTHER]) {
      for (const sql of ['delete from pro_boards where tenant_id=$1', 'delete from notifications where tenant_id=$1', 'delete from pro_role_assignments where tenant_id=$1',
        'delete from proc_def where tenant_id=$1', 'delete from pro_team_members where tenant_id=$1', 'delete from users where tenant_id=$1', 'delete from tenants where id=$1']) await q(sql, [t]).catch(() => {})
    }
    await pool.end().catch(() => {})
  }
  fakes.close()
})

test('PB-I-01 초안 · 만들기 · 템플릿 예제 · 역할 담당 · 프로세스 하나에 보드 하나', { skip }, async () => {
  await T(async () => {
    const d = await B.draft(ADMIN, { kind: 'def', key: DEF })
    assert.equal(d.process.name, '영업 관리(가상)')
    assert.deepEqual(d.board.stages.map((s) => s.name), ['리드 접수', '상담 · 요구 파악', '제안 · 데모', '견적', '계약', '완료', '중단'])
    assert.deepEqual(d.board.roles.map((r) => r.name), ['영업 담당', '프리세일즈', '영업 팀장'])
    assert.equal(d.holders.r1[0].id, GARAM.id)
    const t = await B.draft(ADMIN, { kind: 'def', key: DEF, template: 'sales' })
    assert.equal(t.board.template, 'sales')
    assert.equal(t.board.examples, 7)
    await code(B.createBoard(GARAM, { process: { kind: 'def', key: DEF }, ...t.board }), 'not_admin')
    await code(B.createBoard(ADMIN, { process: { kind: 'def', key: 'no_such' }, ...t.board }), 'no_process')
    const { board } = await B.createBoard(ADMIN, { process: { kind: 'def', key: DEF }, ...t.board, template: 'sales', examples: true })
    BOARD = board.id
    assert.equal(board.process.kind, 'def')
    const members = await q(`select user_id::text as id, role from pro_board_members where board_id=$1 order by role`, [BOARD])
    assert.deepEqual(members, [{ id: LEAD.id, role: 'lead' }, { id: GARAM.id, role: 'sales' }])
    // HAYUN joins sales too (the board's people, replaced as a list)
    await B.setMembers(ADMIN, BOARD, [...members.map((m) => ({ user_id: m.id, role: m.role })), { user_id: HAYUN.id, role: 'sales' }])
    const g = await B.getBoard(ADMIN, BOARD)
    assert.equal(g.cards.length, 7)
    assert.ok(g.cards.every((c) => /\(가상\)/.test(c.title)))
    assert.equal(g.cards.filter((c) => c.pending_to === 'contract').length, 1)
    assert.equal((await B.boardFor(ADMIN, { kind: 'def', key: DEF })).board, BOARD)
    await code(B.createBoard(ADMIN, { process: { kind: 'def', key: DEF }, ...t.board }), 'exists')
  })
})

test('PB-I-02 신청 → 카드 · 담당 · 알림 · 신청한 사람은 자기 건만', { skip }, async () => {
  await T(async () => {
    await code(B.createCard(MATE, BOARD, { values: { company: '' } }), 'invalid_fields')
    const before = await B.getBoard(ADMIN, BOARD)
    const openOf = (u) => before.cards.filter((c) => c.owner_id === u.id && !c.closed_at).length
    const fewer = openOf(GARAM) <= openOf(HAYUN) ? GARAM : HAYUN
    const { card } = await B.createCard(MATE, BOARD, { values: { company: '자람소프트(가상)', contact: '홍가은(가상)', product: 'Process GPT Lite', size: '900', need: '사내 결재 흐름(가상)' } })
    CARD = card.id
    assert.equal(card.stage, 'lead')
    assert.equal(card.key, `영업-${card.no}`)
    assert.equal(card.title, '자람소프트(가상) · Process GPT Lite')
    assert.equal(card.owner_id, fewer.id)
    const n = await noticesOf(fewer)
    assert.ok(n.some((x) => x.title.startsWith(`새 신청 · ${card.key}`) && x.url === `/boards/${BOARD}?card=${CARD}`))
    // the requester is not on the board: their own card only
    const mine = await B.getBoard(MATE, BOARD)
    assert.deepEqual(mine.cards.map((c) => c.id), [CARD])
    assert.equal(mine.access.seeAll, false)
    const other = before.cards[0].id
    await code(B.getCard(MATE, other), 'not_found')
    const c = await B.getCard(MATE, CARD)
    assert.equal(c.can.work, false)
    assert.equal(c.events[0].kind, 'created')
  })
})

test('PB-I-03 옮기기 — 권한 · 채울 칸 · stale · 실패 까닭 · 알림', { skip }, async () => {
  await T(async () => {
    await code(B.moveCard(MATE, CARD, { to: 'discovery' }), 'no_move')
    const c0 = await B.getCard(ADMIN, CARD)
    const owner = [GARAM, HAYUN].find((u) => u.id === c0.card.owner_id)
    await B.moveCard(owner, CARD, { to: 'discovery', from: 'lead' })
    await code(B.moveCard(owner, CARD, { to: 'proposal', from: 'lead' }), 'stale')
    const e = await code(B.moveCard(owner, CARD, { to: 'quote' }), 'needs_fields')
    assert.deepEqual(e.fields.map((f) => f.key), ['amount'])
    const { card } = await B.moveCard(owner, CARD, { to: 'quote', values: { amount: '810', discount: '10' } })
    assert.equal(card.stage, 'quote')
    assert.equal(card.fields.amount, 810)
    await code(B.moveCard(owner, CARD, { to: 'lost' }), 'needs_reason')
    const n = await noticesOf(MATE)
    assert.ok(n.some((x) => x.title === `${card.key} → 견적`), JSON.stringify(n))
    const ev = (await B.getCard(owner, CARD)).events.filter((x) => x.kind === 'moved').map((x) => [x.data.from, x.data.to])
    assert.deepEqual(ev, [['lead', 'discovery'], ['discovery', 'quote']])
  })
})

test('PB-I-04 승인 관문 → 요청 → 결정 → 같은 트랜잭션에서 이동', { skip }, async () => {
  await T(async () => {
    const c0 = await B.getCard(ADMIN, CARD)
    const O = [GARAM, HAYUN].find((u) => u.id === c0.card.owner_id)
    await code(B.moveCard(O, CARD, { to: 'contract' }), 'needs_fields')
    await code(B.postEvent(O, CARD, { kind: 'approval_request', to: 'contract', body: '계약으로 옮길게요' }), 'needs_fields')
    await B.editCard(O, CARD, { values: { contract_date: '2027-01-20' } })
    await code(B.moveCard(O, CARD, { to: 'contract' }), 'needs_approval')
    const { event } = await B.postEvent(O, CARD, { kind: 'approval_request', to: 'contract', body: '할인 10% 안이라 계약으로 옮길게요' })
    assert.equal(event.state, 'pending')
    await code(B.postEvent(O, CARD, { kind: 'approval_request', to: 'contract', body: '한 번 더' }), 'pending_exists')
    assert.ok((await noticesOf(LEAD)).some((x) => x.title.startsWith('승인 요청 · ') && x.title.endsWith('→ 계약')))
    await code(B.decide(O, event.id, { decision: 'approve' }), 'self_decide')
    await code(B.decide(MATE, event.id, { decision: 'approve' }), 'no_decide')
    const { card } = await B.decide(LEAD, event.id, { decision: 'approve', note: '좋아요' })
    assert.equal(card.stage, 'contract')
    await code(B.decide(LEAD, event.id, { decision: 'approve' }), 'decided')
    const ev = (await B.getCard(ADMIN, CARD)).events
    const d = ev.find((x) => x.kind === 'decision')
    assert.equal(d.reply_to, event.id)
    assert.equal(d.state, 'approved')
    assert.equal(ev.at(-1).kind, 'moved')
    assert.equal(ev.at(-1).data.approval, event.id)
    assert.ok((await noticesOf(O)).some((x) => x.title.startsWith('승인됨 · ')) || (await noticesOf(O)).some((x) => x.title.endsWith('→ 계약')))
    assert.ok((await noticesOf(MATE)).some((x) => x.title.endsWith('→ 계약')))
  })
})

test('PB-I-05 질문 — AI 답 · 역할에게 · 담당에게 · 모델 없음 · 사람에게 묻기', { skip }, async () => {
  await T(async () => {
    const ask = async (who, body) => (await B.postEvent(who, CARD, { kind: 'question', body })).event
    const settle = (id) => waitFor(async () => { const [e] = await q(`select data, state from pro_board_events where id=$1`, [id]); return e.data.routing !== 'reading' ? e : null })
    // 1. the guide answers it — the AI, with its basis
    const q1 = await ask(MATE, '견적은 며칠 동안 유효해요?')
    const r1 = await settle(q1.id)
    assert.equal(r1.data.routing, 'ai')
    assert.equal(r1.state, 'answered')
    const a1 = (await q(`select * from pro_board_events where reply_to=$1`, [q1.id]))[0]
    assert.equal(a1.actor_kind, 'ai')
    assert.equal(a1.data.basis, '안내 · 견적 유효 기간')
    assert.ok((await noticesOf(MATE)).some((x) => x.title.startsWith('AI 답 · ')))
    // 2. a decision — to the role the judgment picks (the sales lead)
    const q2 = await ask(MATE, '이 건 15% 할인해도 돼요?')
    const r2 = await settle(q2.id)
    assert.deepEqual([r2.data.routing, r2.data.route.to, r2.data.route.role, r2.data.route.people], ['person', 'role', 'lead', [LEAD.id]])
    assert.ok((await noticesOf(LEAD)).some((x) => x.title.startsWith('질문 · ')))
    await code(B.answer(MATE, q2.id, { body: '제가 답할게요' }), 'self_answer')
    await B.answer(LEAD, q2.id, { body: '이번엔 12%까지만요.' })
    assert.equal((await q(`select state from pro_board_events where id=$1`, [q2.id]))[0].state, 'answered')
    assert.ok((await noticesOf(MATE)).some((x) => x.title.startsWith('답 · ')))
    // 3. the AI did not find it in the guide or the record — the owner
    const q3 = await ask(MATE, '재고는 언제 들어와요?')
    const r3 = await settle(q3.id)
    assert.deepEqual([r3.data.route.to, r3.data.route.why], ['owner', 'not_found'])
    // 4. no model at all — the owner, at once
    const c = (await B.getCard(ADMIN, CARD))
    const q4 = (await B.postEvent(MATE, CARD, { kind: 'question', body: '다음 연락은 언제예요?' }, { question: { routeQuestion: () => Promise.resolve() } })).event
    const [board] = await q(`select * from pro_boards where id=$1`, [BOARD])
    const [card] = await q(`select * from pro_board_cards where id=$1`, [CARD])
    const r4 = await QN.routeQuestion({ board, card, question: q4, asker: MATE }, { judgeAvailable: () => false })
    assert.deepEqual([r4.to, r4.people], ['owner', [c.card.owner_id]])
    // 5. 「사람에게 묻기」 on the AI's answer: open again, for the owner
    await code(B.askPerson(GARAM, q1.id), 'not_asker')
    const r5 = await B.askPerson(MATE, q1.id)
    assert.equal(r5.routed, true)
    assert.equal((await q(`select state, data->>'routing' as r from pro_board_events where id=$1`, [q1.id]))[0].r, 'person')
    // what the stand-in judge was shown: the question inside the board's state, never as a rule of words in the server
    assert.ok(seen.judge.some((j) => j.said === '견적은 며칠 동안 유효해요?' && j.options.join() === 'ai,person'))
    assert.ok(seen.judge.some((j) => j.options.includes('role_lead') && j.options.includes('owner')))
  })
})

test('PB-I-06 회사 경계', { skip }, async () => {
  await withTenant(OTHER, () => withLang('ko', async () => {
    await code(B.getBoard(OUT, BOARD), 'not_found')
    await code(B.getCard(OUT, CARD), 'not_found')
    await code(B.moveCard(OUT, CARD, { to: 'won' }), 'not_found')
    assert.deepEqual((await B.listBoards(OUT)).boards, [])
  }))
})

test('PB-I-07 보드 고치기', { skip }, async () => {
  await T(async () => {
    const g = await B.getBoard(ADMIN, BOARD)
    await code(B.updateBoard(GARAM, BOARD, { name: '바꿈' }), 'not_manager')
    await code(B.updateBoard(ADMIN, BOARD, { stages: g.board.stages.filter((s) => s.key !== 'quote').map((s) => ({ ...s, requires: s.requires?.filter((k) => k !== 'amount') })) }), 'stage_in_use')
    const { board } = await B.updateBoard(ADMIN, BOARD, { stages: g.board.stages.map((s) => (s.key === 'lead' ? { ...s, name: '리드(문의)' } : s)) })
    assert.equal(board.stages[0].name, '리드(문의)')
    await code(B.setMembers(ADMIN, BOARD, [{ user_id: OUT.id, role: 'sales' }]), 'not_team')
  })
})

test('PB-I-08 읽는 중으로 남은 질문은 다음에 열 때 담당에게', { skip }, async () => {
  await T(async () => {
    const qe = (await B.postEvent(MATE, CARD, { kind: 'question', body: '이 고객 담당 바뀌었어요?' }, { question: { routeQuestion: () => Promise.resolve() } })).event
    await q(`update pro_board_events set data = data || jsonb_build_object('asked_at', (now() - interval '5 minutes')::text) where id=$1`, [qe.id])
    await B.getCard(ADMIN, CARD)
    const [e] = await q(`select data from pro_board_events where id=$1`, [qe.id])
    assert.deepEqual([e.data.routing, e.data.route.why], ['person', 'stale'])
  })
})

test('PB-I-09 지도 프로세스의 단계 — 흔한 길 순서', { skip }, async () => {
  await T(async () => {
    const tasks = new Map([['리드 접수', { name: '리드 접수', role: '영업 담당' }], ['상담', { name: '상담', role: '영업 담당' }], ['정밀 견적', { name: '정밀 견적', role: '영업 팀장' }], ['견적', { name: '견적', role: '영업 담당' }]])
    const run = await import('../lib/ontology/run.js')
    const view = { proc: { key: 'said:sales', name: '영업 관리(가상)', tasks: [...tasks.keys()], entries: ['리드 접수'] }, tasks,
      edges: [{ from: '리드 접수', to: '상담', p: 1 }, { from: '상담', to: '견적', p: 0.7 }, { from: '상담', to: '정밀 견적', p: 0.3 }, { from: '견적', to: '__end__', p: 1 }] }
    const p = await B.processOf('map', 'said:sales', { store: { ontologyEnabled: () => true }, run: { procGraph: async () => view, mainPath: run.mainPath } })
    assert.deepEqual(p.steps.map((s) => s.name), ['리드 접수', '상담', '견적', '정밀 견적'])
    await code(B.processOf('map', 'said:sales', { store: { ontologyEnabled: () => false } }), 'no_map')
  })
})

test('PB-I-10 자기가 낸 승인 요청은 스스로 결정하지 못한다', { skip }, async () => {
  await T(async () => {
    const g = await B.getBoard(ADMIN, BOARD)
    const c = g.cards.find((x) => x.stage === 'quote' && !x.pending_to)
    await B.editCard(ADMIN, c.id, { values: { contract_date: '2027-02-01' } })
    const { event } = await B.postEvent(ADMIN, c.id, { kind: 'approval_request', to: 'contract', body: '관리자가 낸 요청' })
    assert.equal((await B.getCard(ADMIN, c.id)).can.decide, false)
    await code(B.decide(ADMIN, event.id, { decision: 'approve' }), 'self_decide')
    const { card } = await B.decide(LEAD, event.id, { decision: 'approve' })
    assert.equal(card.stage, 'contract')
  })
})
