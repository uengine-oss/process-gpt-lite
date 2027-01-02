// 채팅 · 건의 화면 · 에이전트의 도구에서 회사 자료를 묻는다(change data-ask-anywhere D5 ~ D8)를 실제 DB 로. 모델의 답만 시험이 준다.
import test from 'node:test'
import assert from 'node:assert/strict'
import * as F from './fixtures/sor.mjs'

await F.env({ PRO_SOR_PRIVATE_HOSTS: '1' })
const S = await import('../lib/sor/index.js'), DB = await import('../lib/sor/db.js'), CD = await import('../lib/companyData.js'), W0 = await import('../lib/boards/work.js'), TM = await import('../mcp/team.js'), MO = await import('../lib/mailOut.js'), RD = await import('../lib/sor/reading.js')
const { q, pool } = await import('../lib/supa.js'), { config } = await import('../config.js'), { mainThread, roomRows } = await import('../lib/store.js'), BUS = await import('../lib/bus.js'), { instanceThread } = await import('../lib/engine.js')
const [{ ok }] = await q(`select exists (select 1 from information_schema.columns where table_name='pro_sor_questions' and column_name='read_state') as ok`).catch(() => [{ ok: false }])
const t = (name, fn) => test(name, { skip: ok ? false : '108 을 돌리지 않은 DB' }, fn)
const W = ok ? await F.world() : null, P = {}, D = {}, C = {}, threads = []
if (ok) {
  P.boss = W.admin; P.lee = await W.person('윤서아', 'lee'); P.moon = await W.person('문하준', 'moon')
  D.sales = await W.define('sales', { owner: P.lee.id }); D.customer = await W.define('customer', { owner: P.lee.id })
  await W.form(D.customer, 'register', [...F.FORMS.register]) 
}
let conn
test.after(async () => { if (ok) { await RD.stopReadWorker({ graceMs: 500 }); await q('delete from pro_messages where thread_id = any($1::uuid[])', [threads]); await q('delete from pro_project_members where thread_id = any($1::uuid[])', [threads]).catch(() => {}); await q('delete from pro_threads where user_id = any($1::uuid[])', [W.made.users]).catch(() => {}); await W.clean(); if (conn) await DB.forgetPool(conn.id) } await pool.end() })
const lead = async (amount, name, people = [P.lee]) => { const i = await W.start(D.sales, { people, name }); await W.step(i, D.sales, 'lead', { subject: name }, { by: P.lee, startedAgo: 9, endedAgo: 8 }); await W.step(i, D.sales, 'quote', { amount, currency: 'KRW' }, { by: P.lee, startedAgo: 7, endedAgo: 6 }); return i }
const idOf = (x, step, name) => x.processes.flatMap((p) => p.steps).find((s) => s.name === step)?.fields.find((f) => f.name === name)?.id
const COUNT = { plan: { table: 'cases', measures: [{ op: 'count' }] } }
let reply = COUNT
const data = { chatFn: async (_, u) => (typeof reply === 'function' ? reply(JSON.parse(u)) : reply) }
const thread = async (user, kind, title, conv = null) => { const [r] = await q('insert into pro_threads (user_id, kind, title, conversation_id) values ($1,$2,$3,$4) returning *', [user.id, kind, title, conv]); threads.push(r.id); return r }
const say = (user, th, text, more = {}) => CD.chatTurn({ user, threadId: th.id, thread: th, text, hist: [{ role: 'user', content: text }], deps: data, ...more })

t('채팅에서 물으면 센 답이 글과 함께 온다. 회사 자료로 답할 수 없으면 까닭을 달아 넘긴다', async () => {
  C.a = await lead(1000000, '가온 증설'); C.b = await lead(2000000, '나래 교체', [P.lee, P.moon])
  const th = await thread(P.lee, 'chat', '채팅'), a = await say(P.lee, th, '영업 건은 몇 건이야?')
  assert.equal(a.done, true); assert.match(a.msg.content.text, /\*\*2건\*\*/); assert.equal(a.msg.content.data.kind, 'answer'); assert.equal(a.msg.content.data.asker, P.lee.id)
  reply = { none: true }; const b = await say(P.lee, th, '우리 회사 전망은?'); assert.equal(b.done, undefined); assert.match(b.why, /회사 자료에서 센 것이 아니/)
  assert.equal((await roomRows(th.id, P.lee.id)).length, 1, '넘긴 물음은 여기서 답하지 않는다')
  reply = (x) => { assert.ok(x.last_plan); return COUNT }; await say(P.lee, th, '그 가운데 이번 달은?')
})
t('프로젝트 방에서는 방의 모두가 볼 수 있는 것만 답하고, 더 볼 수 있는 것은 물은 사람의 채팅에만 온다', async () => {
  const th = await thread(P.lee, 'project', '증설 프로젝트'); await q(`insert into pro_project_members(thread_id, user_id, state, invited_by, tenant_id) values ($1,$2,'accepted',$3,$4)`, [th.id, P.moon.id, P.lee.id, config.tenantId])
  for (const i of [C.a, C.b]) await q('insert into pro_instance_projects (tenant_id, proc_inst_id, thread_id) values ($1,$2,$3)', [config.tenantId, i, th.id])
  const heard = {}, ear = (p) => { heard[p.id] = []; BUS.subscribe(p.id, { write: (x) => { heard[p.id].push(String(x)); return true }, on() {}, once() {}, writableLength: 0, end() {}, destroy() {} }) }; ear(P.lee); ear(P.moon)
  reply = COUNT; const a = await say(P.lee, th, '이 프로젝트의 건은 몇 건?'); assert.match(a.msg.content.text, /\*\*1건\*\*/); assert.match(a.msg.content.text, /방의 모두/); assert.equal(a.msg.content.data.more, true)
  // (that there is more is the asker's own to know: the server tells nobody else, now or when the room is read again)
  const dataOf = async (p) => (await roomRows(th.id, p.id)).at(-1).content.data; assert.equal((await dataOf(P.lee)).more, true); assert.equal('more' in await dataOf(P.moon), false); assert.equal((await dataOf(P.moon)).kind, 'answer')
  assert.ok(heard[P.lee.id].join('').includes('"more":true')); assert.ok(heard[P.moon.id].join('').includes('방의 모두')); assert.ok(!heard[P.moon.id].join('').includes('"more"'))
  const r = await CD.alone(P.lee, a.msg.content.data.id, data); assert.equal(r.thread, (await mainThread(P.lee.id)).id); threads.push(r.thread)
  const mine = (await roomRows(r.thread, P.lee.id)).at(-1); assert.match(mine.content.text, /\*\*2건\*\*/); assert.equal(mine.content.private.owner, P.lee.id)
  assert.equal((await roomRows(th.id, P.moon.id)).filter((m) => /\*\*2건/.test(m.content.text)).length, 0)
  await assert.rejects(CD.alone(P.moon, a.msg.content.data.id, data), (e) => e.status === 404)
  assert.equal((await CD.chatTurn({ user: P.boss, threadId: th.id, thread: th, text: '몇 건?', deps: data })).done, undefined, '그 방의 사람이 아니면 답하지 않는다')
  await q('delete from pro_instance_projects where thread_id=$1', [th.id])
})
t('민감한 열은 관리자가 물어도 방에서 답하지 않고, 그 사람의 채팅에는 답한다', async () => {
  await S.installPack(D.customer, F.PACKS.customer); await S.confirm(P.boss, { kind: 'def', key: D.customer, ...await S.propose(P.boss, { kind: 'def', key: D.customer }) })
  conn = await DB.home(); assert.ok(conn, '회사 자료의 집'); C.cust = await W.run(D.customer, 'register', { name: '가온테크', grade: '핵심', contact: '010-0000-1111' }, { by: P.lee }); const OB = await import('../lib/sor/outbox.js'); await OB.glance()
  const m = await S.model(P.boss), tab = m.places.flatMap((p) => p.tables).find((x) => x.label === '고객'), col = tab.columns.find((c) => c.label === '연락처' || c.label.includes('연락처'))
  if (!col.sensitive) await S.apply(P.boss, { connection: conn.id, ops: [{ op: 'set_column', table: tab.id, column: col.id, sensitive: true }] })
  const th = await thread(P.boss, 'project', '고객 방'); await q(`insert into pro_project_members(thread_id, user_id, state, invited_by, tenant_id) values ($1,$2,'accepted',$3,$4)`, [th.id, P.moon.id, P.boss.id, config.tenantId])
  reply = (x) => ({ plan: { table: 't1', measures: [{ op: 'count' }], where: [{ column: x.tables[0].columns.find((c) => /연락처/.test(c.label || c.name))?.name || 'contact', op: 'empty' }] } })
  const a = await say(P.boss, th, '연락처가 빈 고객은 몇이야?'); assert.equal(a.msg.content.data.why, 'room', a.msg.content.text); assert.equal(a.msg.content.text, '이 방에서 알려 줄 수 없는 열이 들어 있어요.'); assert.equal(a.msg.content.data.more, true); assert.ok(!a.msg.content.data.result)
  const r = await CD.alone(P.boss, a.msg.content.data.id, data); threads.push(r.thread); assert.match((await roomRows(r.thread, P.boss.id)).at(-1).content.text, /\*\*0건\*\*|\*\*0/)
})
t('건의 화면: 값을 물으면 단계의 이름과 함께 답하고, 까닭은 지운 값을 뺀 글로 답한다', async () => {
  reply = (x) => ({ plan: { table: 'cases', list: [{ column: idOf(x, '견적', '예상 금액') }] } })
  const deps = { engine: { instanceThread }, data }, a = await W0.ask(P.lee, C.a, { text: '예상 금액이 얼마야?' }, deps); assert.match(a.answer, /예상 금액 \(견적\): 1,000,000/); assert.equal(a.data.kind, 'answer')
  const v = (await S.gather.make(P.boss, { name: '영업', plan: { table: 'cases', list: [{ column: 'name' }, { column: `@def/${D.sales}/quote/amount` }], where: [{ column: 'process', op: 'is', value: `@def/${D.sales}` }] } })).id
  await S.gather.erase(P.boss, v, { case: C.a, column: '1' })
  reply = { none: true }; const seen = [], llm = { chatJson: async (_, u) => { seen.push(JSON.parse(u)); return { answer: '그 값은 지워졌어요.' } } }
  const b = await W0.ask(P.lee, C.a, { text: '금액이 왜 필요했어?' }, { ...deps, llm }); assert.equal(b.answer, '그 값은 지워졌어요.'); assert.ok(!JSON.stringify(seen).includes('1000000')); assert.deepEqual(seen[0].erased, ['견적 · 예상 금액'])
  assert.equal(seen[0].output.subject, '가온 증설'); assert.equal(seen[0].company_rows, undefined)
  // the company-table rows of this case, as this person sees them there: a sensitive column only for who may
  await (await import('../lib/sor/outbox.js')).drain((await q('select id from pro_sor_processes where tenant_id=$1', [config.tenantId]))[0].id)
  const inst = C.cust, look = async (p) => { seen.length = 0; await W0.ask(p, inst, { text: '이 고객은 왜 핵심이야?' }, { ...deps, llm }); return seen[0].company_rows }
  const all = await look(P.boss); assert.equal(all.length, 1); assert.equal(all[0].table, '고객'); assert.ok(all[0].values.some((v) => v.value === '가온테크'))
  await S.rows.erase(P.boss, null, (await S.model(P.boss)).places[0].tables.find((x) => x.label === '고객').id, (await S.rows.list(P.boss, null, (await S.model(P.boss)).places[0].tables.find((x) => x.label === '고객').id)).rows[0].id, { columns: [(await S.model(P.boss)).places[0].tables.find((x) => x.label === '고객').columns.find((c) => c.label.includes('연락처')).id] })
  assert.ok(!JSON.stringify([await look(P.boss), seen]).includes('010-0000-1111'), '지운 값은 테이블에서도 산출물에서도 주지 않는다')
})
t('내 차례의 대화창: 값을 물으면 출력이 그대로고 같은 길로 답한다. 고쳐 달라면 고친다', async () => {
  const i = await W.start(D.sales, { people: [P.lee], name: '다온 이전' }); C.c = i; await W.step(i, D.sales, 'lead', { subject: '다온 이전' }, { by: P.lee, startedAgo: 9, endedAgo: 8 })
  const todo = await W.step(i, D.sales, 'quote', null, { by: P.lee, status: 'IN_PROGRESS' }); await q('update bpm_proc_inst set current_activity_ids=$2 where proc_inst_id=$1', [i, ['quote']])
  let out = { question: true }; const got = [], deps = { engine: { instanceThread }, data, llm: { chatJson: async (_, u) => { got.push(JSON.parse(u)); return out } } }
  reply = (x) => ({ plan: { table: 'cases', list: [{ column: idOf(x, '리드 접수', '건명') }] } })
  const a = await W0.redraft(P.lee, todo, { ask: '건명이 뭐였지?', values: { amount: '500' } }, deps); assert.deepEqual(a.changed, []); assert.equal(a.values.amount, '500'); assert.match(a.note, /건명 \(리드 접수\): 다온 이전/)
  out = { values: { amount: 3000000 }, note: '금액을 바꿨어요.' }; const b = await W0.redraft(P.lee, todo, { ask: '금액을 300만 원으로 바꿔 줘' }, deps); assert.deepEqual(b.changed, ['amount'])
  // the company's database can't be reached: a value isn't told, a change is made without the earlier outputs and that is said
  const down = { ...deps, originals: { outputs: async () => ({ history: [], erased: [], down: true }) } }
  out = { values: { amount: 3100000 }, note: '부드럽게 고쳤어요.' }; const c = await W0.redraft(P.lee, todo, { ask: '부드럽게' }, down); assert.equal(got.at(-1).earlier, ''); assert.equal(got.at(-1).earlier_unread, true); assert.deepEqual(c.changed, ['amount'])
  const lines = await roomRows(await instanceThread(P.lee.id, i, ''), P.lee.id); assert.match(lines.at(-1).content.text, /앞 단계 산출물은 지금 읽지 못해/)
})
t('에이전트의 도구: 그 사람과 그 방의 권한으로 세고, 방을 모르면 숫자를 주지 않는다', async () => {
  const conv = 'data-agent-' + Date.now(), th = await thread(P.lee, 'project', '방', conv); await q(`insert into pro_project_members(thread_id, user_id, state, invited_by, tenant_id) values ($1,$2,'invited',$3,$4)`, [th.id, P.moon.id, P.lee.id, config.tenantId])
  for (const i of [C.a, C.b]) await q('insert into pro_instance_projects (tenant_id, proc_inst_id, thread_id) values ($1,$2,$3)', [config.tenantId, i, th.id])
  const call = async (user, args, o) => JSON.parse((await TM.callTool(user, CD.AGENT, args, { deps: data, ...o })).content[0].text)
  reply = COUNT; const none = await call(P.lee, { question: '몇 건?' }, { conv: '모르는 대화' }); assert.equal(none.ok, false); assert.match(none.cannot, /데이터 화면/); assert.ok(!/\d건/.test(JSON.stringify(none)))
  assert.match((await call(P.lee, { question: '몇 건?' }, { conv })).answer, /\*\*1건\*\*/, '대화의 방으로 알아본다: 초대받은 사람도 방의 사람이다')
  const own = await thread(P.lee, 'chat', '예약'); assert.match((await MO.asAgentRun({ userId: P.lee.id, threadId: own.id, agentConv: 'sched' }, () => call(P.lee, { question: '몇 건?' }, { conv: 'sched' }))).answer, /\*\*4건\*\*/)
  assert.ok((await TM.tools('ko')).some((x) => x.name === CD.AGENT))
  // read for longer than a call may take: told so, and the same question goes on with it
  reply = (x) => (x.cases ? { cases: x.cases.map((c) => ({ n: c.n, value: true })) } : { read: { name: '증설', kind: 'checkbox', rule: '증설이면 예', from: [idOf(x, '리드 접수', '건명')] }, plan: { table: 'cases', measures: [{ op: 'count' }], where: [{ column: 'read', op: 'is', value: true }] } })
  const a = await call(P.lee, { question: '증설은 몇 건?' }, { conv, deps: { ...data, maxMs: 0 } }); assert.equal(a.ok, false); assert.ok(a.still_reading); RD.startReadWorker({ ...data, tickMs: 100 })
  assert.match((await call(P.lee, { question: '증설은 몇 건?' }, { conv })).answer, /\*\*1건\*\*/)
  assert.equal((await q('select count(*)::int as n from pro_sor_questions where tenant_id=$1 and said=$2', [config.tenantId, '증설은 몇 건?']))[0].n, 1)
  await q('delete from pro_instance_projects where thread_id=$1', [th.id])
})
t('채팅에서 읽는 도중에 멈추면 「멈췄어요」 한 마디와 다시 찾을 자리만 남고, 못 했다는 말이 따라오지 않는다', async () => {
  const th = await thread(P.lee, 'chat', '멈춤'), turns = await import('../lib/turns.js'), turn = turns.enqueue({ userId: P.lee.id, threadId: th.id })
  reply = (x) => (x.cases ? { cases: [] } : { read: { name: '멈춤', kind: 'checkbox', rule: '멈춤이면 예', from: [idOf(x, '리드 접수', '건명')] }, plan: { table: 'cases', measures: [{ op: 'count' }], where: [{ column: 'read', op: 'is', value: true }] } })
  await RD.stopReadWorker({ graceMs: 500 }); const now = say(P.lee, th, '멈춘 건은 몇 건?', { turn }) // (nobody reads: it stays in the line)
  for (let i = 0; i < 100 && !(await q(`select 1 from pro_sor_questions where tenant_id=$1 and said='멈춘 건은 몇 건?' and read_state='wait'`, [config.tenantId])).length; i++) await new Promise((r) => setTimeout(r, 50))
  await new Promise((r) => setTimeout(r, 900)); turn.stopped = true; turn.abort.abort()
  await assert.rejects(now, (e) => e.turnStopped === true, '멈춘 턴이다: 실패로 말하지 않는다'); turn.finish()
  const got = await roomRows(th.id, P.lee.id)
  assert.equal(got.length, 1); assert.equal(got[0].content.data.kind, 'stopped'); assert.ok(got[0].content.data.id); assert.equal(turn.told, true)
})
const TRUE = (x) => (x.cases ? { cases: x.cases.map((c) => ({ n: c.n, value: true, at: c.texts[0]?.at })) } : { read: { name: '살핌', kind: 'checkbox', rule: '모두 예', from: [idOf(x, '리드 접수', '건명')] }, plan: { table: 'cases', measures: [{ op: 'count' }], where: [{ column: 'read', op: 'is', value: true }] } })
t('방에서 멈춘 뒤 사람이 들어오면 「다시 찾기」는 지금 방의 모두가 볼 수 있는 건만 읽고, 방을 나간 사람의 것은 거절한다', async () => {
  const th = await thread(P.lee, 'project', '새 사람'), join = () => q(`insert into pro_project_members(thread_id, user_id, state, invited_by, tenant_id) values ($1,$2,'accepted',$3,$4)`, [th.id, P.moon.id, P.lee.id, config.tenantId])
  for (const i of [C.a, C.b]) await q('insert into pro_instance_projects (tenant_id, proc_inst_id, thread_id) values ($1,$2,$3)', [config.tenantId, i, th.id])
  reply = TRUE; await RD.stopReadWorker({ graceMs: 500 }); const now = say(P.lee, th, '살핀 건은 몇 건?')
  let row; for (let i = 0; i < 100 && !row; i++) { [row] = await q(`select id::text as id from pro_sor_questions where tenant_id=$1 and said='살핀 건은 몇 건?' and read_state='wait'`, [config.tenantId]); await new Promise((r) => setTimeout(r, 50)) }
  await RD.stop(P.lee, row.id); const m = (await now).msg; assert.equal(m.content.data.kind, 'stopped')
  await join(); RD.startReadWorker({ ...data, tickMs: 100 })
  await CD.redo(P.lee, row.id, { message: String(m.id), signal: AbortSignal.abort() }); /* (the screen was left: the answer still comes to the room) */ const got = (await roomRows(th.id, P.lee.id)).find((x) => x.id === m.id).content
  assert.match(got.text, /\*\*1건\*\*/, '새로 온 사람이 볼 수 없는 건은 세지 않는다'); assert.equal(got.data.more, true); assert.ok(!JSON.stringify(got).includes('가온 증설'))
  assert.equal('more' in (await roomRows(th.id, P.moon.id)).find((x) => x.id === m.id).content.data, false)
  const his = (await say(P.moon, th, '살핀 건은 모두 몇 건?')).msg; await q('delete from pro_project_members where thread_id=$1', [th.id])
  await assert.rejects(CD.redo(P.moon, his.content.data.id, { message: String(his.id) }), (e) => e.status === 404 || e.status === 403)
  await join()
  // the project's cases only, and then every process — in a room still only what everyone there may see
  await q('delete from pro_instance_projects where thread_id=$1 and proc_inst_id=$2', [th.id, C.b]); reply = COUNT
  const near = (await say(P.lee, th, '몇 건?')).msg; assert.match(near.content.text, /\*\*0건\*\*/); await CD.wide(P.lee, near.content.data.id, { ...data, message: String(near.id) })
  const far = (await roomRows(th.id, P.lee.id)).at(-1).content, both = (await S.ask(P.moon, { text: '몇 건?' }, data)).result.rows?.[0]?.values?.[0]; assert.equal(far.data.scope.kind, 'all'); assert.ok(far.text.includes(`**${both}건**`), `${far.text} / ${both}`)
  await assert.rejects(CD.wide(P.moon, near.content.data.id, data), (e) => e.status === 404)
  await q('delete from pro_instance_projects where thread_id=$1', [th.id])
})
t('건의 화면에서 글을 읽는 동안: 읽은 건 수가 오고, 화면을 떠나면 멈춘다', async () => {
  const seen = [], llm = { chatJson: async () => { throw new Error('부르지 않는다') } }, deps = { engine: { instanceThread }, data, llm }
  reply = TRUE; RD.startReadWorker({ ...data, tickMs: 100 }); const a = await W0.ask(P.lee, C.a, { text: '이 건은 살핀 건이야?' }, { ...deps, on: { live: (x) => seen.push(x.phase || x) } }); assert.equal(a.data.kind, 'answer'); assert.ok(seen.includes('read') || seen.includes('line'), String(seen))
  await RD.stopReadWorker({ graceMs: 500 }); const gone = new AbortController(), b = await W0.ask(P.lee, C.a, { text: '이 건도 살폈어?' }, { ...deps, on: { signal: gone.signal, live: (x) => x.phase === 'line' && gone.abort() } }); assert.equal(b.data.kind, 'stopped')
  assert.equal((await q('select read_state from pro_sor_questions where id::text=$1', [b.data.id]))[0].read_state, 'stopped')
})
