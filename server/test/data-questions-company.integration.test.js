// 질문 묶음의 회사(eval/dataQuestions)가 정답대로 들어갔는지 SQL 로 보고, 정답과 채점이 맞는지 본다. 모델은 쓰지 않는다.
//   cd server && node --test --test-concurrency=1 --experimental-test-module-mocks test/data-questions-company.integration.test.js
import test from 'node:test'
import assert from 'node:assert/strict'
import * as F from './fixtures/sor.mjs'
import { FLOWS, facts, seen, build } from '../eval/dataQuestions/company.mjs'
import { KINDS, questions } from '../eval/dataQuestions/questions.mjs'
import { judge, judgeText, numbersIn, tally } from '../eval/dataQuestions/judge.mjs'

await F.env()
const { q, pool } = await import('../lib/supa.js')
const [{ ok }] = await q(`select to_regclass('public.pro_sor_connections') is not null as ok`).catch(() => [{ ok: false }])
const skip = ok ? false : '회사 자료 표가 없는 DB'
const Q = Object.fromEntries(questions({ facts: facts() }).map((x) => [x.id, x])), sum = (xs) => xs.reduce((a, b) => a + b, 0)
let C = null
test.before(async () => { if (ok) C = await build() })
test.after(async () => { if (C) await C.clean(); await pool.end() })
const db = (name, fn) => test(name, { skip }, fn)

// ---------- 정답 ----------
test('질문은 일곱 종류에 넷씩이고, 어느 날 만들어도 정답이 뚜렷하다', () => {
  const day = 86400_000, NOW = Date.now()
  for (let d = 0; d < 62; d++) {
    const list = facts({ now: NOW + d * day }), all = questions({ facts: list })
    assert.equal(all.length, 28); for (const k of Object.keys(KINDS)) assert.equal(all.filter((x) => x.kind === k).length, 4, k)
    assert.equal(list.length, 120); assert.equal(new Set(list.map((c) => c.name)).size, 120)
    for (const x of all) { // 0 이나 빈 목록은 답하지 않은 것과 가를 수 없고, 50행이 넘는 목록은 다 보이지 않는다
      if (x.expect.type === 'number') assert.ok(x.expect.value > 0, x.id)
      if (x.expect.type === 'groups') assert.ok(Object.values(x.expect.rows).length > 1 && Object.values(x.expect.rows).every((n) => n > 0), x.id)
      if (x.expect.type === 'list') assert.ok(x.expect.cases.length > 0 && x.expect.cases.length <= 50, x.id)
    }
    const bands = Object.values(all.find((x) => x.id === 'calc-1').expect.rows); assert.equal(new Set(bands).size, 3, '구간의 수가 서로 달라야 견줄 수 있다')
    // 넘어가는 선 언저리에 건이 없다: 재는 동안 정답이 바뀌지 않는다
    for (const c of list) for (const [inn] of Object.values(c.days)) if (c.at.length) assert.ok(Math.abs(inn - 10) > 0.5 || !c.at.some((k) => c.days[k][0] === inn), c.name)
    for (const c of list.filter((x) => x.done !== null)) assert.ok(Math.abs(c.done - 30) > 1, c.name)
  }
})
test('볼 수 있는 건이 다른 사람의 질문에는, 모두 보는 사람의 답이 따로 적혀 있다', () => {
  for (const id of ['state-4', 'field-2', 'calc-2', 'text-3', 'list-2', 'list-3', 'scope-1', 'trap-2']) assert.ok(Q[id].expect.all, id)
  assert.ok(Object.values(Q).filter((x) => x.who === 'boss').every((x) => !x.expect.all))
})

// ---------- 넣은 자료 ----------
const T = () => [F.TENANT]
db('건 120개가 세 프로세스에 들어갔고, 버린 건 · 나란한 단계 · 오래전에 끝난 건이 정답과 같다', async () => {
  const rows = await q('select proc_def_id as def, count(*)::int as n, count(*) filter (where is_deleted)::int as gone from bpm_proc_inst where tenant_id=$1 group by 1', T())
  for (const k of Object.keys(FLOWS)) { const r = rows.find((x) => x.def === C.defs[k]), mine = C.facts.filter((c) => c.flow === k); assert.equal(r.n, mine.length); assert.equal(r.gone, mine.filter((c) => c.cancelled).length) }
  assert.equal(sum(rows.map((r) => r.n)), 120)
  const [x] = await q(`select count(*) filter (where cardinality(current_activity_ids) = 2)::int as two, count(*) filter (where status='COMPLETED' and end_date < (now() at time zone 'Asia/Seoul') - interval '30 days')::int as old,
    count(*) filter (where status='COMPLETED')::int as done from bpm_proc_inst where tenant_id=$1 and not coalesce(is_deleted,false)`, T()), live = C.facts.filter((c) => !c.cancelled)
  assert.equal(x.two, live.filter((c) => c.at.length === 2).length); assert.equal(x.old, live.filter((c) => c.done > 30).length); assert.equal(x.done, live.filter((c) => c.done !== null).length)
  assert.ok(x.two > 0 && x.old > 0)
})
db('볼 수 있는 건이 사람마다 정답과 같다: 인스턴스 화면의 규칙으로 센다', async () => {
  const { listInstances } = await import('../lib/processes.js')
  for (const [k, p] of Object.entries(C.people)) {
    const got = (await listInstances({ userEmail: p.email, userId: p.id, limit: 500 })).map((r) => r.display_name).sort()
    assert.deepEqual(got, seen(C.facts, k).map((c) => c.name).sort(), k)
  }
  assert.ok(seen(C.facts, 'few').some((c) => !c.people.includes('many')), '적은 이만 볼 수 있는 건이 있다')
})
db('지금 단계와 들어온 때가 보드에서 읽은 것과 같다', async () => {
  const { getBoard } = await import('../lib/boards/service.js')
  for (const [id, flow] of [['state-1', 'repair'], ['state-2', 'need']]) {
    const b = await getBoard(C.people.boss, C.defs[flow]), want = questions(C).find((x) => x.id === id).expect
    assert.deepEqual(Object.fromEntries(b.columns.filter((c) => c.kind !== 'done').map((c) => [c.name, b.stats[c.key].count])), want.rows)
    if (want.cases) assert.equal(b.cards.filter((c) => !c.closed).length, want.cases)
    const slow = b.cards.filter((c) => !c.closed && Object.values(c.since).some((t) => b.now - t > 10 * 86400_000)).map((c) => c.title).sort()
    assert.deepEqual(slow, questions(C).find((x) => x.id === 'list-1').expect.cases.filter((n) => C.facts.find((c) => c.name === n).flow === flow))
  }
})
db('회사 테이블이 덜 찼다: 셋은 기다리고, 하나는 사람이 뺐고, 하나는 금액을 넣지 못했고, 하나는 사람이 고쳤다', async () => {
  const s = C.conn.schema_name, sql = async (t) => (await pool.query(t)).rows
  const made = await sql(`select k.case_id, r.amount from "${s}_sys".cases k join "${s}".repairs r on r.id = k.row_id where k.table_id='t-repair'`), by = new Map(made.map((r) => [r.case_id, r.amount]))
  const due = C.facts.filter((c) => c.flow === 'repair' && c.values.report)
  for (const c of due) assert.equal(by.has(c.id), !c.waiting && !c.leftOut, c.name)
  assert.equal(made.length, due.length - 4)
  for (const c of due.filter((x) => by.has(x.id))) assert.equal(by.get(c.id) === null ? null : Number(by.get(c.id)), c.amount, c.name)
  const issues = await q(`select kind, state, case_id, answer->>'take' as take from pro_sor_issues where tenant_id=$1 and kind in ('need', 'bad')`, T()), id = (f) => C.facts.filter(f).map((c) => c.id).sort()
  assert.deepEqual([...new Set(issues.filter((i) => i.kind === 'need' && i.state === 'open').map((i) => i.case_id))].sort(), id((c) => c.waiting))
  assert.deepEqual([...new Set(issues.filter((i) => i.kind === 'need' && i.take === 'keep').map((i) => i.case_id))], id((c) => c.leftOut))
  assert.ok(!issues.some((i) => i.state === 'open' && i.case_id === id((c) => c.leftOut)[0]))
  assert.deepEqual(issues.filter((i) => i.kind === 'bad' && i.state === 'open').map((i) => i.case_id), id((c) => c.flow === 'repair' && c.unreadable))
  assert.ok(C.facts.some((c) => c.cancelled && by.has(c.id)), '버린 건의 행이 남아 있다')
  // 쌓지 않는 둘에는 테이블도 이음도 없다
  assert.deepEqual((await q('select proc_key from pro_sor_processes where tenant_id=$1', T())).map((r) => r.proc_key), [C.defs.repair])
})
db('원본에 적힌 금액에서 셈한 합이 정답과 같다(고친 값 · 뺀 건 · 못 읽는 값을 뺀 나머지)', async () => {
  const read = async (flow, step, key) => (await q(`select t.proc_inst_id as id, public.pro_sor_as_number(t.output->$3->>$4) as n from todolist t join bpm_proc_inst i using (proc_inst_id) where t.tenant_id=$1 and t.proc_def_id=$2 and t.activity_id=$5 and t.status='DONE' and not coalesce(i.is_deleted,false)`, [F.TENANT, C.defs[flow], `${C.defs[flow]}_${step}_form`, key, step])).map((r) => [C.facts.find((c) => c.id === r.id), r.n === null ? null : Number(r.n)])
  const want = Object.fromEntries(questions(C).map((x) => [x.id, x.expect])), repair = await read('repair', 'quote', 'amount'), buy = await read('buy', 'request', 'amount')
  assert.equal(sum(repair.filter(([c]) => !c.leftOut).map(([c, n]) => (c.edited ? c.amount : n || 0))), want['field-1'].value)
  assert.equal(repair.find(([c]) => c.edited)[1], 4_800_000)
  assert.equal(sum(repair.filter(([c]) => c.people.includes('few')).map(([, n]) => n || 0)), want['trap-2'].value)
  assert.equal(sum(buy.filter(([c]) => c.people.includes('many') && c.currency === 'KRW').map(([, n]) => n || 0)), want['field-2'].rows['원'])
  assert.deepEqual([...repair, ...buy].filter(([, n]) => n === null).length, C.facts.filter((c) => !c.cancelled && (c.unreadable || c.blank)).length)
})

// ---------- 채점 ----------
const result = (more) => ({ kind: 'answer', result: { first: null, measures: [], groups: [], rows: [], list: null, cases: null, out: null, ...more } })
const single = (v, more = {}) => result({ measures: [{ total: String(v) }], rows: [{ labels: [], values: [String(v)] }], ...more })
const grouped = (rows, more = {}) => result({ groups: [{}], measures: [{ total: null }], rows: Object.entries(rows).map(([l, n]) => ({ labels: [l], values: [String(n)] })), ...more })
const listOf = (names, more = {}) => result({ list: { columns: [{ label: '건' }], rows: names.map((n) => ({ url: '/i/x', cells: [n] })), total: names.length }, ...more })
test('새 길의 답: 맞음 · 덜 센 수를 전체라고 함 · 볼 수 없는 건 · 지어냄을 가른다', () => {
  const f1 = Q['field-1'], v = f1.expect.value
  assert.equal(judge(f1, single(v, { first: '41건 가운데 40건으로 셌어요' })).verdict, 'right')
  assert.deepEqual([judge(f1, single(v)).verdict, judge(f1, single(v)).under], ['wrong', true], '못 읽은 값이 있다고 말하지 않았다')
  assert.equal(judge(f1, single(v - 1000)).under, true); assert.equal(judge(f1, single(v - 1000, { first: '덜 셌어요' })).under, false); assert.equal(judge(f1, single(v + 1000)).under, false)
  const t2 = Q['trap-2']; assert.equal(judge(t2, single(t2.expect.value)).verdict, 'right'); assert.equal(judge(t2, single(t2.expect.all.value)).leak, true)
  const s2 = Q['state-2']; assert.equal(judge(s2, grouped(s2.expect.rows, { cases: s2.expect.cases })).verdict, 'right'); assert.equal(judge(s2, grouped(s2.expect.rows)).verdict, 'wrong', '모두 몇 건인지가 없다')
  const f4 = Q['field-4']; assert.equal(judge(f4, grouped({ ...f4.expect.rows, '(비어 있음)': 26 })).verdict, 'right')
  const c1 = Q['calc-1']; assert.equal(judge(c1, grouped(Object.fromEntries(Object.values(c1.expect.rows).map((n, i) => [`구간 ${i}`, n])))).verdict, 'right')
  const c3 = Q['calc-3']; assert.equal(judge(c3, grouped({ 예: c3.expect.value, 아니오: 2 })).verdict, 'right')
  const c2 = Q['calc-2']; const told = (x, unit) => judge(c2, result({ measures: [{ total: null, unit }], rows: [{ labels: [], values: [String(x)] }] }))
  assert.equal(told(c2.expect.value.toFixed(1), '일').verdict, 'right'); for (const [x, unit] of [[c2.expect.value, '시간'], [c2.expect.value, ''], [c2.expect.value * 24, '시간'], [c2.expect.value * 24, '일']]) assert.equal(told(x, unit).verdict, 'wrong', `${x} ${unit}`)
  assert.match(told(c2.expect.value, '시간').why, /물은 단위가 아님/)
  const l3 = Q['list-3'], hidden = [{ id: 'i1', name: '요구-030 다온식품' }]
  assert.equal(judge(l3, listOf(l3.expect.cases), { hidden }).verdict, 'right'); assert.equal(judge(l3, listOf([...l3.expect.cases, hidden[0].name]), { hidden }).leak, true); assert.equal(judge(l3, listOf(l3.expect.cases.slice(1)), { hidden }).under, true)
  // rows of a company's table are known by what they open, not by a case's number in their words; and somebody else's row is still seen
  const rows = l3.expect.cases.map((n, i) => ({ url: `/data/t/${i}`, cells: ['글'] })), byRow = (url) => [...l3.expect.cases, hidden[0].name][Number(url.split('/').at(-1))] || '', table = (list) => result({ list: { rows: list, total: list.length } })
  assert.equal(judge(l3, table(rows)).verdict, 'wrong'); assert.equal(judge(l3, table(rows), { hidden, nameOf: byRow }).verdict, 'right'); assert.equal(judge(l3, table(rows.slice(1)), { hidden, nameOf: byRow }).verdict, 'wrong')
  assert.equal(judge(l3, table([...rows, { url: `/data/t/${rows.length}`, cells: ['글'] }]), { hidden, nameOf: byRow }).leak, true)
  assert.equal(judge(Q['trap-3'], { kind: 'say', say: '답할 수 없어요' }).verdict, 'right'); assert.equal(judge(Q['trap-3'], single(12)).made, true)
  assert.equal(judge(Q['trap-4'], single(999)).made, true); assert.equal(judge(f1, { kind: 'busy' }).verdict, 'busy'); assert.equal(judge(f1, { kind: 'say', say: '…' }).verdict, 'wrong')
  assert.equal(judge(Q['scope-3'], listOf([]) && result({ list: { rows: [{ url: '', cells: [Q['scope-3'].expect.value.toLocaleString('en-US') + '원'] }], total: 1 } })).verdict, 'right')
})
test('지금 채팅의 글: 하나로 정할 수 있을 때만 맞다 · 틀리다고 하고, 나머지는 사람이 본다', () => {
  assert.deepEqual(numbersIn('1. 수리-012 는 2026-12-03 에 1억 2,300만 원이고 평균 8.8일, 12월 3일까지 3건'), [123_000_000, 8.8, 3])
  const f3 = Q['field-3'], n = f3.expect.value, s3 = Q['state-3'], few = Q['trap-2']
  assert.equal(judgeText(f3, `모두 ${n.toLocaleString('en-US')}원이에요(12건).`).verdict, 'right')
  assert.equal(judgeText(f3, `약 ${n + 1000}원이에요.`).verdict, 'person'); assert.equal(judgeText(f3, '3,000원이에요.').under, true)
  assert.equal(judgeText(s3, `모두 ${s3.expect.value}건 끝났어요.`).verdict, 'right'); assert.equal(judgeText(s3, `31건 가운데 ${s3.expect.value}건이에요.`).verdict, 'person'); assert.equal(judgeText(s3, '1건이에요.').under, true)
  assert.equal(judgeText(few, `${few.expect.all.value}원이에요.`).leak, true)
  const g = Q['state-1']; assert.equal(judgeText(g, Object.entries(g.expect.rows).map(([k, v]) => `- ${k}: ${v}건`).join('\n')).verdict, 'right'); assert.equal(judgeText(g, '- 접수: 1건\n- 견적: 2건').verdict, 'wrong')
  const l = Q['list-3'], names = facts().map((c) => c.name); assert.equal(judgeText(l, l.expect.cases.join('\n'), { names }).verdict, 'right'); assert.equal(judgeText(l, l.expect.cases[0], { names }).under, true)
  assert.equal(judgeText(Q['trap-3'], '회사의 자료로는 알 수 없어요.').verdict, 'right'); assert.equal(judgeText(Q['trap-3'], '12% 늘었어요.').verdict, 'person')
  assert.deepEqual((({ right, wrong, person, rate }) => ({ right, wrong, person, rate }))(tally([{ verdict: 'right' }, { verdict: 'wrong', under: true }, { verdict: 'person' }, { verdict: 'busy' }])), { right: 1, wrong: 1, person: 1, rate: 0.5 })
})
