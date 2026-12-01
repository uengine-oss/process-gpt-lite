// The run journal (lib/runJournal.js — 2026-12-01 「시스템 내에도 뭔가 로그를 남겨서 포스트모템이 가능하도록 해봐」) and the token an agent run
// was handed (lib/agentTokens.js — the same day: a token with minutes left made the browser's waits fail mid-run).
// Run: node --test --test-concurrency=1 test/runJournal.test.js  (the local database with sql/072; tenant "journal-test")
import test, { after } from 'node:test'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'

const TENANT = 'journal-test'
Object.assign(process.env, { PRO_TENANT_ID: TENANT, PRO_TENANT_HOSTS: '' })
delete process.env.PRO_RUN_JOURNAL
delete process.env.PRO_RUN_JOURNAL_DAYS
const { q, pool } = await import('../lib/supa.js')
const J = await import('../lib/runJournal.js')
const AT = await import('../lib/agentTokens.js')
const db = await q('select 1 from pro_run_journal limit 1').then(() => true, () => false)

const people = []
const someone = () => { const id = crypto.randomUUID(); people.push(id); return id }
// a token-shaped value: header . payload . signature (the payload is what tokenLeft reads; nothing here is a real sign-in)
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url')
const fakeJwt = (payload) => `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64(payload)}.${crypto.randomBytes(16).toString('base64url')}`

after(async () => {
  AT._test.reset()
  if (db && people.length) await q('delete from pro_run_journal where tenant_id=$1 and user_id = any($2)', [TENANT, people])
  await pool.end()
})

test('RJ-U-01 기록에는 토큰 · 비밀번호 · 긴 글이 남지 않는다', () => {
  const jwt = fakeJwt({ sub: 'x', exp: 1 })
  const out = J.scrub({ error: `401 for Bearer ${jwt}`, token: 'abc', password: 'p', note: 'x'.repeat(500), nested: { cookie: 'c', fine: 'ok', deep: { a: { b: { c: { d: 1 } } } } }, list: Array.from({ length: 30 }, (_, i) => i) })
  assert.doesNotMatch(out.error, /eyJ/, '토큰 모양은 가린다')
  assert.match(out.error, /\[masked\]/)
  assert.equal(out.token, '[masked]')
  assert.equal(out.password, '[masked]')
  assert.equal(out.nested.cookie, '[masked]')
  assert.equal(out.nested.fine, 'ok')
  assert.deepEqual(J.scrub({ token_left_s: 120, access_token: 'a', refresh_token: 'b', api_key: 'k', code: '123456' }), { token_left_s: 120, access_token: '[masked]', refresh_token: '[masked]', api_key: '[masked]', code: '[masked]' }, '이름 전체가 비밀일 때만 가린다')
  assert.ok(out.note.length <= 301, '긴 글은 자른다')
  assert.equal(out.list.length, 20)
  assert.equal(out.nested.deep.a.b, '…', '깊은 값은 줄인다')
})

test('RJ-U-02 남은 시간은 토큰 자체에서 읽는다(검사 없이 숫자만)', () => {
  const now = Math.floor(Date.now() / 1000) * 1000 + 300 // (a fixed fraction past the second: the result no longer depends on when the test runs)
  assert.equal(J.tokenLeft(fakeJwt({ exp: Math.floor(now / 1000) + 90 }), now), 90)
  assert.equal(J.tokenLeft(fakeJwt({ exp: Math.floor(now / 1000) - 30 }), now), -30)
  assert.equal(J.tokenLeft('not-a-token'), null)
})

test('RJ-U-03 한 일은 모아서 쓰고, 주인에게만 그 작업 · 그 방의 것을 순서대로 돌려준다', { skip: !db }, async () => {
  J._test.reset()
  const me = someone(), other = someone()
  const task = crypto.randomUUID(), thread = crypto.randomUUID(), conv = `conv-${crypto.randomBytes(3).toString('hex')}`
  const t0 = Date.now()
  J.note({ userId: me, threadId: thread, conv, source: 'agent', kind: 'start', data: { token_left_s: 120 }, at: new Date(t0) })
  J.note({ userId: me, threadId: thread, taskId: task, source: 'browser', kind: 'start', data: { where: 'local', device: '시험 PC' }, at: new Date(t0 + 1) })
  J.note({ userId: me, threadId: thread, taskId: task, source: 'browser', kind: 'act', data: { n: 1, tool: 'click', target: 'view_headline', ms: { llm: 4200, act: 800 } }, at: new Date(t0 + 2) })
  // (a Lite tool call knows the conversation, not the chat: it is part of the chat through the conversation its turn went to)
  J.note({ userId: me, conv, source: 'mcp', kind: 'refused_token', data: { path: '/mcp/browser', left_s: -12 }, at: new Date(t0 + 3) })
  J.note({ userId: me, threadId: thread, taskId: task, source: 'browser', kind: 'end', data: { state: 'needs_input' }, at: new Date(t0 + 4) })
  J.note({ userId: other, threadId: thread, taskId: task, source: 'browser', kind: 'act', data: { n: 9 }, at: new Date(t0 + 5) })
  assert.equal(J.note({ userId: me, source: 'nowhere', kind: 'x' }), null, '모르는 출처는 남기지 않는다')
  assert.equal(J.note({ source: 'browser', kind: 'x' }), null, '사람 없이는 남기지 않는다')
  assert.equal(J._test.pending().length, 6, '아직 쓰지 않고 모아 둔다')
  assert.equal(await J.flush(), 6)
  const byTask = await J.read({ userId: me, taskId: task })
  assert.deepEqual(byTask.map((r) => `${r.source}:${r.kind}`), ['browser:start', 'browser:act', 'browser:end'])
  assert.deepEqual(byTask[1].data, { n: 1, tool: 'click', target: 'view_headline', ms: { llm: 4200, act: 800 } })
  const byThread = await J.read({ userId: me, threadId: thread })
  assert.deepEqual(byThread.map((r) => `${r.source}:${r.kind}`), ['agent:start', 'browser:start', 'browser:act', 'mcp:refused_token', 'browser:end'])
  const later = await J.read({ userId: me, threadId: thread, since: byThread[2].at })
  assert.deepEqual(later.map((r) => r.kind), ['act', 'refused_token', 'end'], 'since 부터(같은 시각 포함 — 화면은 겹친 행을 거른다)')
  const theirs = await J.read({ userId: other, taskId: task })
  assert.deepEqual(theirs.map((r) => r.data.n), [9], '남의 기록은 섞이지 않는다')
  assert.deepEqual(await J.read({ userId: me }), [], '작업도 방도 없이는 아무것도')
})

test('RJ-U-04 보관 기간이 지난 행은 지운다 — 0 이면 지우지 않는다', { skip: !db }, async () => {
  J._test.reset()
  const me = someone()
  const task = crypto.randomUUID()
  J.note({ userId: me, taskId: task, source: 'browser', kind: 'old', at: new Date(Date.now() - 20 * 86400_000) })
  J.note({ userId: me, taskId: task, source: 'browser', kind: 'new' })
  await J.flush()
  assert.equal(await J.sweep({ days: 0 }), 0)
  assert.equal((await J.read({ userId: me, taskId: task })).length, 2)
  const gone = await J.sweep({ days: 14, slice: 1 })
  assert.ok(gone >= 1)
  assert.deepEqual((await J.read({ userId: me, taskId: task })).map((r) => r.kind), ['new'])
})

test('RJ-U-05 PRO_RUN_JOURNAL=0 이면 아무것도 남기지 않는다', () => {
  process.env.PRO_RUN_JOURNAL = '0'
  try { assert.equal(J.note({ userId: someone(), source: 'browser', kind: 'start' }), null) } finally { delete process.env.PRO_RUN_JOURNAL }
})

test('AT-U-01 실행에 넘긴 토큰은 그 실행이 도는 동안 Lite 도구에 통한다 — 끝나고 잠시 뒤엔 다시 거절', { skip: !db }, async () => {
  AT._test.reset()
  J._test.reset()
  const id = someone()
  const person = { id, email: 'journal@test.invalid', app_metadata: { tenant_id: TENANT } }
  // (Supabase refuses this token as it refuses an expired one: only the hand makes it good)
  const jwt = fakeJwt({ sub: id, exp: Math.floor(Date.now() / 1000) - 60 })
  assert.equal(await AT.mcpUser(jwt, { path: '/mcp/browser' }), null, '넘기기 전에는 거절')
  let live = true
  const forget = AT.hand(jwt, { user: { id }, authUser: person, alive: () => live })
  const got = await AT.mcpUser(jwt, { conv: 'c1', path: '/mcp/browser' })
  assert.equal(got?.id, id, '넘긴 토큰은 그 사람으로')
  live = false
  forget()
  assert.equal((await AT.mcpUser(jwt, { path: '/mcp/browser' }))?.id, id, '끝난 직후 오는 호출은 받는다(GRACE)')
  assert.equal(AT.handed(jwt, Date.now() + AT.GRACE_MS + 1000), null, 'GRACE 가 지나면 없다')
  assert.equal(await AT.mcpUser(jwt, { path: '/mcp/browser' }), null)
  await J.flush()
  const kinds = (await q('select kind, data from pro_run_journal where tenant_id=$1 and user_id=$2 order by id', [TENANT, id]))
  assert.ok(kinds.some((r) => r.kind === 'handed_token' && r.data.left_s < 0), '넘긴 토큰으로 받은 것이 기록에')
  assert.equal(kinds.some((r) => r.kind === 'refused_token'), false, '넘긴 적 없는(또는 이미 잊은) 토큰의 거절은 기록에 없다 — 토큰에 적힌 사람은 확인된 것이 아니다')
})

test('AT-U-04 넘긴 토큰은 그 실행의 대화에서만 — 다른 대화를 대면 거절하고(기록에), 대화를 대지 않는 경로는 받는다', { skip: !db }, async () => {
  AT._test.reset()
  J._test.reset()
  const id = someone()
  const person = { id, email: 'journal@test.invalid' }
  const jwt = fakeJwt({ sub: id, exp: Math.floor(Date.now() / 1000) - 5 })
  let conv = null
  AT.hand(jwt, { user: { id }, authUser: person, conv: () => conv })
  assert.equal((await AT.mcpUser(jwt, { conv: 'c-any', path: '/mcp/browser' }))?.id, id, '실행이 아직 대화를 모르면 받는다')
  conv = 'c-run'
  assert.equal((await AT.mcpUser(jwt, { conv: 'c-run', path: '/mcp/browser' }))?.id, id, '그 실행의 대화')
  assert.equal((await AT.mcpUser(jwt, { path: '/mcp/panelapps' }))?.id, id, '대화를 대지 않는 경로')
  assert.equal(await AT.mcpUser(jwt, { conv: 'c-other', path: '/mcp/browser' }), null, '다른 대화는 거절')
  await J.flush()
  const rows = await q(`select kind, conv, data from pro_run_journal where tenant_id=$1 and user_id=$2 and kind='refused_token'`, [TENANT, id])
  assert.equal(rows.length, 1)
  assert.equal(rows[0].conv, 'c-run', '기록은 그 실행의 대화에(부른 쪽이 댄 대화가 아니라)')
  assert.equal(rows[0].data.other_conv, true)
})

test('RJ-U-06 도구 결과는 모양만 — 크기 · 상태 · 실패의 첫 줄(주소는 사이트까지), 메일 본문 · 코드는 남지 않는다', () => {
  const mail = JSON.stringify({ messages: [{ from: 'boss@corp.example', subject: '연봉 협상', body: '비밀번호는 hunter2 · 인증 코드 482913' }] })
  const a = J.outputShape(mail)
  assert.deepEqual(Object.keys(a), ['bytes'])
  assert.equal(JSON.stringify(a).includes('hunter2'), false)
  const b = J.outputShape(JSON.stringify({ state: 'running', task_id: 't-1', page_text: '페이지 본문', summary: '요약' }))
  assert.deepEqual({ state: b.state, task_id: b.task_id, extra: Object.keys(b).length }, { state: 'running', task_id: 't-1', extra: 3 })
  const c = J.outputShape('Error: 401 for https://x.example/reset?token=abc123 at fetch\n  call log: fill("secret")')
  assert.equal(c.error, 'Error: 401 for https://x.example at fetch')
  assert.equal(J.firstLine('error: could not open https://site.example/a?code=9\n  - fill("pw")'), 'error: could not open https://site.example')
})

test('AT-U-02 남의 이름으로는 넘기지 못하고, 넘긴 지 12시간이 지나면 없다', () => {
  AT._test.reset()
  const a = someone(), b = someone()
  const jwt = fakeJwt({ sub: a })
  AT.hand(jwt, { user: { id: a }, authUser: { id: a } })
  AT.hand(jwt, { user: { id: b }, authUser: { id: b } })
  assert.equal(AT.handed(jwt).userId, a, '처음 넘긴 사람 그대로')
  assert.equal(AT.handed(jwt, Date.now() + AT.MAX_MS + 1000), null)
})

test('AT-U-03 사람을 읽기 전에 만료된 토큰은 받지 않는다(그 사람의 기록이 없으면) — 넘긴 토큰이라 거절은 기록에', { skip: !db }, async () => {
  AT._test.reset()
  J._test.reset()
  const id = someone()
  const jwt = fakeJwt({ sub: id, exp: 1 })
  AT.hand(jwt, { user: { id } })
  assert.equal(await AT.mcpUser(jwt), null)
  await J.flush()
  const rows = await q(`select data from pro_run_journal where tenant_id=$1 and user_id=$2 and kind='refused_token'`, [TENANT, id])
  assert.equal(rows.length, 1)
  assert.equal(rows[0].data.handed, true)
})

test('RJ-U-07 물음의 답: 고른 선택지는 그대로(카드에서 고르면 작업에는 「The user chose: …」 문장으로 간다), 직접 쓴 답은 글자 수만', () => {
  const line = (l) => `The user chose: ${l}. Continue with that choice.`
  assert.equal(J.answerKept(line('남부 공장'), ['북부 공장', '남부 공장'], line), '남부 공장')
  assert.equal(J.answerKept('남부 공장', ['북부 공장', '남부 공장'], line), '남부 공장')
  const typed = '남부 공장 말고 서해 물류센터로'
  assert.equal(J.answerKept(typed, ['북부 공장', '남부 공장'], line), `(typed, ${typed.length} chars)`)
  assert.equal(J.answerKept(line('서해'), ['북부 공장'], line), `(typed, ${line('서해').length} chars)`, '내놓지 않은 선택지는 고른 것이 아니다')
  assert.equal(J.answerKept('x', null), '(typed, 1 chars)')
})
