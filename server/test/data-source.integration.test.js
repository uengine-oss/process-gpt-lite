// 「자료가 온 곳」을 보고 말로 바로잡기(change data-ask-anywhere, DG-14 · DG-15 · DG-16 · DG-17)와 지운 행 다시 넣기(DG-20)를 실제 DB 로. 모델의 답만 시험이 준다.
import test from 'node:test'
import assert from 'node:assert/strict'
import * as F from './fixtures/sor.mjs'

await F.env({ PRO_SOR_PRIVATE_HOSTS: '1' })
const S = await import('../lib/sor/index.js'), OB = await import('../lib/sor/outbox.js'), DB = await import('../lib/sor/db.js'), B = await import('../lib/sor/bind.js')
const { q, pool } = await import('../lib/supa.js'), { config } = await import('../config.js')
const [{ ok }] = await q(`select exists (select 1 from information_schema.columns where table_name='pro_sor_queries' and column_name='gathered') as ok`).catch(() => [{ ok: false }])
const t = (name, fn) => test(name, { skip: ok ? false : '108 을 돌리지 않은 DB' }, fn)
const W = ok ? await F.world() : null, P = {}, C = {}
let def, conn, pid, change
const STEPS = [['take', '접수', '운영'], ['study', '분석', '운영']], FORMS = { take: [{ key: 'title', text: '제목', type: 'text' }, { key: 'body', text: '문의 내용', type: 'textarea' }, { key: 'due', text: '기한', type: 'date' }], study: [{ key: 'need', text: '요청 내용', type: 'textarea' }, { key: 'price', text: '금액', type: 'number' }] }
const PACK = { ops: [{ op: 'add_table', id: 't-ask', name: 'asks', label: '요청', see: 'team', title: 'a-title', columns: [{ id: 'a-title', name: 'title', label: '제목', kind: 'text', required: true }, { id: 'a-need', name: 'need', label: '요청 내용', kind: 'longtext' }, { id: 'a-due', name: 'due', label: '기한', kind: 'date' }] }],
  links: [{ step: 'take', source: 'title', table: 't-ask', column: 'a-title' }, { step: 'take', source: 'body', table: 't-ask', column: 'a-need' }, { step: 'take', source: 'due', table: 't-ask', column: 'a-due' }], owns: ['t-ask'], queries: [] }
if (ok) { P.boss = W.admin; P.lee = await W.person('윤서아', 'lee'); P.moon = await W.person('문하준', 'moon'); def = await W.define('ask', { name: '요청 처리(가상)', owner: P.lee.id, steps: STEPS, forms: FORMS }) }
test.after(async () => { if (ok) { await W.clean(); if (conn) await DB.forgetPool(conn.id) } await pool.end() })
const one = async (name, body, need, more = {}) => { const i = await W.start(def, { people: [P.lee], name }); await W.step(i, def, 'take', { title: name, body, due: '2026-01-05' }, { by: P.lee, startedAgo: 9, endedAgo: 8, ...more }); if (need !== undefined) await W.step(i, def, 'study', { need, price: 1000 }, { by: P.lee, startedAgo: 7, endedAgo: 6 }); return i }
const turn = async () => { await q('update pro_sor_processes set next_run_at=now() where id=$1', [pid]); await OB.drain(pid) }
const table = async (who = P.boss) => new Map((await S.rows.list(who, null, 't-ask', { sort: 'a-title', dir: 'asc' })).rows.map((r) => [r.vals['a-title'], r])), needs = async () => Object.fromEntries([...await table()].map(([k, r]) => [k, r.vals['a-need']]))
const idOf = (x, step, name) => x.processes.flatMap((p) => p.steps).find((s) => s.name === step)?.fields.find((f) => f.name === name)?.id
const denied = (p, code) => assert.rejects(p, (e) => (assert.equal(e.code || e.status, code, e.message), true)), opened = async () => (await q(`select count(*)::int as n from pro_sor_issues where tenant_id=$1 and state='open'`, [config.tenantId]))[0].n
const NEED = { table: 't-ask', column: 'a-need', step: 'study', source: 'need' }

t('열마다 어느 단계의 무엇에서 왔는지 읽는다', async () => {
  C.a = await one('가온', '느려요', '성능 개선'); C.b = await one('나래', '열리지 않아요', '권한 설정'); C.c = await one('다온', '문의드려요', '보안 점검'); C.d = await one('라임', '아직 분석 전')
  await S.installPack(def, PACK); pid = (await S.confirm(P.lee, { kind: 'def', key: def, ...await S.propose(P.lee, { kind: 'def', key: def }) })).id; await turn(); conn = await DB.home()
  assert.deepEqual(await needs(), { 가온: '느려요', 나래: '열리지 않아요', 다온: '문의드려요', 라임: '아직 분석 전' })
  const x = await S.source.of(P.moon, 't-ask'); assert.deepEqual(x.columns.map((c) => [c.label, c.from.map((f) => `${f.step} ${f.name}`)]), [['제목', ['접수 제목']], ['요청 내용', ['접수 문의 내용']], ['기한', ['접수 기한']]]); assert.equal(x.table.manage, false); assert.equal(x.process.keeps, false)
})
t('말로 출처를 바꾸면 달라질 건 수와 전후의 예가 먼저 보이고, 누르기 전에는 바뀌지 않는다', async () => {
  const row = (await table()).get('다온'); await S.rows.edit(P.lee, null, 't-ask', row.id, { vals: { 'a-need': '사람이 적은 말' }, was: { 'a-need': '문의드려요' } })
  const said = await S.talk.talk(P.lee, { text: '요청 내용은 분석 단계에서 가져와' }, { chatFn: async (_, u) => { const x = JSON.parse(u); return { kind: 'source', table: 'asks', column: 'need', from: idOf(x, '분석', '요청 내용'), say: '분석 단계에서 가져올게요.' } } })
  assert.equal(said.kind, 'source'); assert.equal(said.may, true); assert.equal(said.n, 3); assert.deepEqual(said.examples.map((e) => [e.name, e.from, e.to]).sort(), [['가온', '느려요', '성능 개선'], ['나래', '열리지 않아요', '권한 설정'], ['라임', '아직 분석 전', null]]); assert.match(said.notes.join(' '), /1개는 그대로.*1건은 값이 비게/s); assert.match(said.done, /「접수」 단계의 「문의 내용」 대신 「분석」 단계의 「요청 내용」/)
  assert.equal((await needs()).가온, '느려요'); change = said
})
t('관리하지 않는 사람의 말은 숫자 없는 제안이 된다', async () => {
  const p = await S.source.preview(P.moon, NEED); assert.equal(p.may, false); assert.equal(p.n, undefined); assert.equal(p.examples, undefined)
  await denied(S.source.change(P.moon, { ...NEED, token: change.token }), 'forbidden'); const { id } = await S.source.suggest(P.moon, { ...NEED, said: '분석에서 가져와 주세요' })
  assert.equal((await needs()).가온, '느려요'); const l = (await S.changes(P.boss, { state: 'asked' })).find((c) => c.id === id); assert.equal(l.may, true); assert.equal((await S.change(P.boss, id)).source.n, 3)
  await S.decide(P.boss, id, { yes: false }); assert.equal((await S.changes(P.moon)).find((c) => c.id === id).state, 'refused')
})
t('누르면 지난 건까지 바뀌고 사람이 고친 값은 그대로이며, 물어보는 것도 없다. 늦게 누른 사람의 것은 바뀌지 않는다', async () => {
  await S.source.change(P.lee, { ...NEED, token: change.token, said: '요청 내용은 분석 단계에서 가져와' }); await denied(S.source.change(P.boss, { ...NEED, token: change.token }), 'source')
  const want = { 가온: '성능 개선', 나래: '권한 설정', 다온: '사람이 적은 말', 라임: null }; assert.deepEqual(await needs(), want); await turn(); assert.deepEqual(await needs(), want); assert.equal(await opened(), 0)
  await W.step(C.d, def, 'study', { need: '접근 권한', price: 1 }, { by: P.lee, startedAgo: 1, endedAgo: 0.5 }); await turn(); assert.equal((await needs()).라임, '접근 권한')
  C.e = await one('마루', '첫 글', '분석한 글'); await turn(); assert.equal((await needs()).마루, '분석한 글')
  assert.deepEqual((await S.source.of(P.lee, 't-ask')).columns[1].from.map((f) => f.step), ['분석'])
})
t('두 사람이 같은 것을 열어 두면 먼저 누른 것만 된다', async () => {
  const due = { table: 't-ask', column: 'a-need', step: 'take', source: 'body' }, a = await S.source.preview(P.lee, due), b = await S.source.preview(P.boss, due), r = await Promise.allSettled([S.source.change(P.lee, { ...due, token: a.token }), S.source.change(P.boss, { ...due, token: b.token })])
  assert.deepEqual(r.map((x) => x.status).sort(), ['fulfilled', 'rejected']); assert.ok(['changed', 'source'].includes(r.find((x) => x.status === 'rejected').reason.code))
  await S.undo(P.lee, r.find((x) => x.status === 'fulfilled').value.id); assert.equal((await needs()).가온, '성능 개선')
})
t('「바뀐 기록」에서 되돌리면 옛 값과 옛 출처로 돌아간다', async () => {
  const l = (await S.changes(P.lee)).filter((c) => c.kind === 'links' && c.state === 'applied'); assert.equal(l.length, 1); assert.equal(l[0].undo, true); assert.match((await S.undo(P.lee, l[0].id, { dry: true })).notes[0], /4건/)
  await S.undo(P.lee, l[0].id); const want = { 가온: '느려요', 나래: '열리지 않아요', 다온: '사람이 적은 말', 라임: '아직 분석 전', 마루: '첫 글' }; assert.deepEqual(await needs(), want); await turn(); assert.deepEqual(await needs(), want); assert.equal(await opened(), 0)
  assert.deepEqual((await S.source.of(P.lee, 't-ask')).columns[1].from.map((f) => f.step), ['접수']); assert.equal((await S.changes(P.lee)).find((c) => c.id === l[0].id).undo, false)
})
t('꼭 채울 열을 비어 있어도 넣으라고 하면 기다리던 건이 들어온다', async () => {
  C.f = await one('', '제목 없는 글', '분석', {}); await turn(); assert.equal((await table()).size, 5); assert.equal(await opened(), 1)
  const r = await S.talk.talk(P.lee, { text: '제목이 비어 있어도 넣어 줘' }, { chatFn: async () => ({ kind: 'change', ops: [{ op: 'set_required', table: 'asks', column: 'title', required: false }], say: '비어 있어도 넣을게요.' }) }); assert.equal(r.kind, 'change')
  await S.apply(P.lee, { connection: conn.id, ops: r.ops, token: r.token }); await turn(); assert.equal((await table()).size, 6); assert.equal(await opened(), 0)
})
t('제목을 건의 이름에서 가져오라고 하면 그 이름이 들어가고, 되돌리면 예전 값이다', async () => {
  const chatFn = async () => ({ kind: 'source', table: 'asks', column: 'title', from: 'case_name', say: '건 이름에서 가져올게요.' })
  await q(`update bpm_proc_inst set proc_inst_name='가온 상사 요청' where proc_inst_id=$1`, [C.a])
  const r = await S.talk.talk(P.lee, { text: '제목은 건 이름으로 해 줘' }, { chatFn }); assert.equal(r.kind, 'source', r.say); assert.match(r.done, /「건 이름」에서 가져와요/); assert.ok(r.examples.some((x) => x.from === '가온' && x.to === '가온 상사 요청'))
  const g = await S.source.change(P.lee, r); assert.ok((await table()).get('가온 상사 요청')); assert.equal((await S.source.of(P.lee, 't-ask')).columns[0].from[0].case, true); await turn(); assert.ok((await table()).get('가온 상사 요청'))
  const l = (await S.changes(P.lee)).find((c) => c.id === g.id); assert.equal(l.undo, true); await S.undo(P.lee, g.id, {}); assert.ok((await table()).get('가온'))
})
t('이어 둔 칸이 정의에서 옮겨 가면 묻지 않고 있다가, 자료가 온 곳에서 한 번 눌러 잇는다', async () => {
  await W.form(def, 'take', FORMS.take.filter((f) => f.key !== 'due')); await W.form(def, 'study', [...FORMS.study, { key: 'until', text: '마감일', type: 'date' }]); const p = (await q('select * from pro_sor_processes where id=$1', [pid]))[0]; await B.checkDefinition(p)
  assert.equal(await opened(), 0); const x = await S.source.of(P.lee, 't-ask'); assert.ok(x.columns[2].stopped); assert.equal(x.columns[0].stopped, undefined)
  C.g = await W.start(def, { people: [P.lee], name: '바다' }); await W.step(C.g, def, 'take', { title: '바다', body: '새 글' }, { by: P.lee, startedAgo: 0.4, endedAgo: 0.3 }); await W.step(C.g, def, 'study', { need: '새 분석', until: '2026-03-01' }, { by: P.lee, startedAgo: 0.2, endedAgo: 0.1 }); await turn(); assert.equal((await table()).get('바다').vals['a-due'], null)
  let calls = 0; const chatFn = async (_, u) => { calls++; const y = JSON.parse(u); return { moved: [{ gone: y.gone[0].id, to: y.fields.find((f) => f.name === '마감일').id }] } }
  assert.deepEqual((await S.source.moved(P.moon, 't-ask', { chatFn })).list, []); assert.equal(calls, 0)
  const [m] = (await S.source.moved(P.lee, 't-ask', { chatFn })).list; assert.match(m.ask, /이제 「기한」 값을 「분석」 단계의 「마감일」에서 가져올까요/); await S.source.moved(P.lee, 't-ask', { chatFn }); assert.equal(calls, 1, '한 번 찾은 것은 다시 묻지 않는다')
  await B.checkDefinition((await q('select * from pro_sor_processes where id=$1', [pid]))[0]); await S.source.moved(P.lee, 't-ask', { chatFn }); assert.equal(calls, 1)
  await S.source.change(P.lee, { ...m, token: m.token }); assert.equal((await table()).get('바다').vals['a-due'], '2026-03-01'); assert.equal((await S.source.of(P.lee, 't-ask')).columns[2].stopped, undefined)
})
t('말로 표를 청하면 모아 보는 테이블이 먼저이고, 이미 채우는 프로세스의 테이블은 다시 제안하지 않는다. 멈추고 다시 시작한다', async () => {
  const say = (reply, who = P.lee) => S.talk.talk(who, { text: '표로 보여 줘' }, { chatFn: async (_, u) => reply(JSON.parse(u)) })
  const g = await say((x) => ({ kind: 'gather', process: 'p1', name: '요청 건', columns: ['name', idOf(x, '분석', '요청 내용')], why: '건마다 한 행이면 돼요.' })); assert.equal(g.kind, 'gather'); assert.equal(g.total, 7); assert.ok(g.plan)
  const w = await say(() => ({ kind: 'table', process: 'p1' })); assert.equal(w.kind, 'where'); assert.equal(w.there, true); assert.equal(w.table, 't-ask')
  const s = await say(() => ({ kind: 'state', process: 'p1', on: false })); assert.deepEqual([s.kind, s.on, s.process.id], ['state', false, pid]); await S.setState(P.lee, pid, { state: 'off' }); assert.equal((await say(() => ({ kind: 'state', process: 'p1', on: false }))).refused, true); await S.setState(P.lee, pid, { state: 'on' })
  assert.equal((await say(() => ({ kind: 'state', process: 'p1', on: false }), P.moon)).refused, true)
})
t('회사 테이블을 청했는데 모델이 쓸 수 있는 제안을 하지 못하면 아무것도 만들지 않고 까닭을 말한다', async () => {
  const other = await W.define('note', { name: '메모(가상)', owner: P.lee.id, steps: [['memo', '적기', '운영']], forms: { memo: [{ key: 'client', text: '거래처', type: 'text' }] } }), n = async () => (await S.model(P.boss)).places[0].tables.length, was = await n()
  const go = (made) => S.talk.talk(P.lee, { text: '거래처를 테이블로 관리해 줘' }, { chatFn: async (prompt, u) => (JSON.parse(u).process ? made : { kind: 'table', process: JSON.parse(u).processes.find((p) => p.name.startsWith('메모')).id, why: '여러 프로세스가 함께 써요.' }) })
  const no = await go({}); assert.equal(no.kind, 'say'); assert.ok(no.retry); assert.equal(await n(), was)
  const x = await go({ tables: [{ key: 'client', label: '거래처', name: 'clients', rows: 'case', title: 'name', columns: [{ key: 'name', label: '이름', kind: 'text' }] }], links: [{ step: 'memo', source: 'client', table: 'client', column: 'name' }] }); assert.equal(x.kind, 'table'); assert.equal(x.proposal.source, 'model'); assert.equal(await n(), was)
  await S.confirm(P.lee, { ...x.proposal }); assert.equal(await n(), was + 1); await denied(S.confirm(P.boss, { ...x.proposal, version: 0 }), 'changed'); void other
})
t('지운 행은 관리하는 사람의 목록에 보이고, 다시 넣으면 같은 번호로 지우기 전의 값이 돌아온다', async () => {
  const row = (await table()).get('다온'); await S.rows.remove(P.lee, null, 't-ask', row.id); await denied(S.putback.taken(P.moon, 't-ask'), 'forbidden')
  const hand = await S.rows.add(P.lee, null, 't-ask', { vals: { 'a-title': '손으로 더함' } }); await S.rows.remove(P.lee, null, 't-ask', hand.id)
  const l = (await S.putback.taken(P.lee, 't-ask')).list; assert.deepEqual(l.map((r) => [r.row, r.name, r.by]), [[row.id, '다온', '윤서아']], '손으로 더했던 행은 건이 아니다')
  await denied(S.putback.back(P.moon, 't-ask', row.id), 'forbidden'); const r = await Promise.allSettled([S.putback.back(P.lee, 't-ask', row.id), S.putback.back(P.boss, 't-ask', row.id)]); assert.equal(r.filter((x) => x.status === 'fulfilled').length, 1)
  const now = (await table()).get('다온'); assert.equal(now.id, row.id); assert.equal(now.vals['a-need'], '사람이 적은 말'); assert.equal((await S.putback.taken(P.lee, 't-ask')).list.length, 0)
  const c = (await S.changes(P.lee)).find((x) => x.kind === 'row'); assert.match(c.done[0], /「다온」 행을 다시 넣음/); assert.ok(!(await S.changes(P.moon)).some((x) => x.kind === 'row'))
})
t('지운 값은 행을 다시 넣어도 돌아오지 않고, 기록이 없으면 단계에 적힌 값으로 넣었다고 말한다', async () => {
  const row = (await table()).get('나래'); await S.rows.erase(P.lee, null, 't-ask', row.id, { columns: ['a-need'] }); await S.rows.remove(P.lee, null, 't-ask', row.id); await S.putback.back(P.lee, 't-ask', row.id); assert.equal((await table()).get('나래').vals['a-need'], null)
  const b = (await table()).get('가온'); await S.rows.remove(P.lee, null, 't-ask', b.id); await pool.query(`update "${conn.schema_name}_sys".log set old=null where table_id='t-ask' and op='D'`)
  const r = await S.putback.back(P.lee, 't-ask', b.id); assert.match(r.notes[0], /기록이 없어서/); assert.equal((await table()).get('가온').vals['a-need'], '느려요')
})
