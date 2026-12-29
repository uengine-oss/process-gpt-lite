// change keep-title-on-moved-binding: a linking moved to its process keeps the request's title as the case's name, and one that lost it is
// put right by the server once — the cases that waited for it come in, one row each
import test, { after, mock } from 'node:test'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import { env, world, TENANT } from './fixtures/sor.mjs'
await env({ PRO_ONTO_ENGINE: 'map', PRO_ONTOLOGY_WORKER: '0', PRO_STEP_UI: 'off', PRO_MINER_URL: '', PRO_DEEPAGENTS_URL: 'http://127.0.0.1:9' })
const { fakeGraph } = await import('./fixtures/fakeGraph.mjs')
const G = await fakeGraph(mock)
const { q } = await import('../lib/supa.js')
const { actId, startCase } = await import('../lib/ontology/run.js')
const S = await import('../lib/sor/index.js'), OB = await import('../lib/sor/outbox.js'), SRC = await import('../lib/sor/sources.js')
const W = await world(), me = W.admin
const garam = await W.person('윤가람', 'garam')
await q(`insert into pro_role_assignments(tenant_id,proc_def_id,role,user_id,updated_by) values ($1,'*','총무',$2,$2)`, [TENANT, garam.id])
const A = '물품 요청', B = '물품 확인', KEYS = ['p:kt-a', 'p:kt-b', 'p:kt-c', 'p:kt-d', 'p:kt-e', 'p:kt-f', 'p:kt-g', ...'hijklmno'.split('').map((x) => `p:kt-${x}`)]
G.seed(TENANT, {
  tasks: [{ key: A, role: '총무', n: 9, definition_md: `---\nrole: 총무\noutputs:\n  - name: 요청 기록\n---\n${A}(가상)` }, { key: B, role: '총무', n: 9, definition_md: `---\nrole: 총무\n---\n${B}(가상)` }],
  processes: KEYS.map((key) => ({ key, name: `물품(가상) ${key.at(-1)}`, tasks: [A, B], entries: [A], status: 'suggested', cases: 9 })),
  next: [{ from: A, to: B, p: 1, n: 9 }, { from: B, to: '__end__', p: 1, n: 9 }],
})
after(async () => { for (const t of ['pro_case_steps', 'pro_case_runs', 'pro_case_lanes', 'pro_role_assignments']) await q(`delete from ${t} where tenant_id=$1`, [TENANT]).catch(() => {}); await W.clean(); setTimeout(() => process.exit(), 300).unref() })
const FIELD = (await SRC.stepsOf('map', KEYS[0])).steps[0].fields.find((f) => f.name === '요청 기록').key

const cypherSnap = async (id, proc) => (await import('../lib/ontology/store.js')).cypher('MERGE (s:Snapshot {key:$key}) SET s.proc=$proc, s.proc_def_id=$pid', { key: `k-${id}`, proc, pid: id })
const run = async (id) => { await q('update pro_sor_processes set next_run_at=now(), deep_at=null, lease_until=null where id=$1', [id]); return OB.tick({ only: id, tenant: TENANT, max: 1 }) }
const rows = async (t) => { const r = await S.rows.list(me, null, t); return r.rows.map((x) => Object.fromEntries(r.columns.map((c) => [c.label, x.vals[c.id]]))) }
const said = async (t) => (await rows(t)).map((r) => [r['제목'], r['요청 내용']]).sort((a, b) => (a[0] < b[0] ? -1 : 1))
const now = async (id) => (await q('select * from pro_sor_processes where id=$1', [id]))[0]

// a finished case of the map. first: what its first step handed in · second: the same of the next step
async function ran(bundle, { subject = '', body, first, second = null, snap = null, ago }) {
  const id = crypto.randomUUID(), inst = `${snap || 'onto-map'}.${crypto.randomUUID()}`, name = `건 · ${subject || body}`
  await q(`insert into bpm_proc_inst (proc_inst_id, proc_inst_name, proc_def_id, tenant_id, status, participants, start_date, updated_at) values ($1,$2,$3,$4,'RUNNING',$5,now(),now())`, [inst, name, snap, TENANT, [garam.id]])
  await q(`insert into pro_po_cases (id, tenant_id, bundle, entry_task, started_by, engine, request, instances, snapshots, trigger, run_mode) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,'{}','hitl')`, [id, TENANT, bundle, A, garam.id, snap ? 'bpm' : 'map', { subject, body }, [inst], snap ? [snap] : []])
  if (snap) await W.step(inst, snap, 'intake', { subject, body }, { by: garam, startedAgo: ago + 1, endedAgo: ago + 0.9, name: '요청 접수', formId: `${snap}_intake_form` })
  const step = (t, v, d) => W.step(inst, snap, actId(t), v, { by: garam, startedAgo: ago - d, endedAgo: ago - d - 0.4, name: t, formId: `${snap || 'onto-map'}_${actId(t)}_form` })
  await step(A, first, 0)
  if (second) await step(B, second, 1)
  return { id, inst, name }
}
// four cases gone by: by its named field · the same, and a decision at the next step · a text without the field's name (handed in before the
// definition named one) · nothing written at the step, so the request's own words are all there is
const FOUR = [
  { subject: '모니터 요청', body: '모니터 두 대', first: { [FIELD]: '모니터 두 대', result: '모니터 두 대' }, ago: 9 },
  { body: '의자 하나', first: { [FIELD]: '의자 하나' }, second: { decision: '승인', decision_reason: '예산 안', result: '확인함' }, ago: 8 },
  { body: '책상 셋', first: { result: '책상 셋' }, ago: 7 },
  { body: '전등 넷', first: { [FIELD]: '' }, ago: 6 },
]
const WANT = [['건 · 의자 하나', '의자 하나'], ['건 · 전등 넷', '전등 넷'], ['건 · 책상 셋', '책상 셋'], ['모니터 요청', '모니터 두 대']]
const snapshotDef = async (id) => { await q(`insert into proc_def (id, name, definition, bpmn, tenant_id, isdeleted, type) values ($1,$2,$3,'',$4,false,'bpmn')`, [id, '물품(가상) · 물품 요청부터', { activities: [{ id: 'intake', name: '요청 접수', type: 'userTask', tool: `formHandler:${id}_intake_form` }, { id: actId(A), name: A, type: 'userTask' }], sequences: [{ source: 'start', target: 'intake' }, { source: 'intake', target: actId(A) }] }, TENANT]); W.made.defs.push(id); return id }
// a table whose title and text must both be filled, linked to the definition's own 「요청 접수」 (as it was before start-fills-first-step)
async function oldLink(defId, label, { kind = 'def', key = defId } = {}) {
  const conn = await (await import('../lib/sor/provision.js')).ensureHome(me), t = `t-${defId}`
  await S.apply(me, { ops: [{ op: 'add_table', id: t, label, see: 'team', title: `${t}-s`, columns: [{ id: `${t}-s`, label: '제목', kind: 'text', required: true }, { id: `${t}-b`, label: '요청 내용', kind: 'longtext', required: true }] }] })
  const [p] = await q(`insert into pro_sor_processes (tenant_id, proc_kind, proc_key, title, binding_version, created_by) values ($1,$2,$3,$4,1,$5) returning *`, [TENANT, kind, key, '물품(가상) · 물품 요청부터', me.id])
  await q('insert into pro_sor_bindings (process_id, version, links, tables, steps, confirmed_by) values ($1,1,$2,$3,$4,$5)', [p.id, JSON.stringify([{ step: 'intake', source: 'subject', table: t, column: `${t}-s` }, { step: 'intake', source: 'body', table: t, column: `${t}-b` }]), JSON.stringify({ [t]: { rows: 'case' } }), JSON.stringify([{ id: 'intake', name: '요청 접수', formId: `${defId}_intake_form`, fields: [{ key: 'subject', name: '제목', type: 'text' }, { key: 'body', name: '요청 내용', type: 'longtext' }] }, { id: actId(A), name: A, fields: [] }]), me.id])
  await q(`insert into pro_sor_owners (connection_id, table_id, tenant_id, proc_kind, proc_key) values ($1,$2,$3,$4,$5)`, [conn.id, t, TENANT, kind, key])
  return { p, t }
}
// the same as start-fills-first-step left it: on the process, its text only — the title had no place in the first step — and what that did to the cases
async function movedLink(defId, bundle, label) {
  const { p, t } = await oldLink(defId, label, { kind: 'map', key: bundle })
  await q('insert into pro_sor_bindings (process_id, version, links, tables, steps, confirmed_by) values ($1,2,$2,$3,$4,$5)', [p.id, JSON.stringify([{ step: actId(A), source: FIELD, table: t, column: `${t}-b` }]), JSON.stringify({ [t]: { rows: 'case' } }), '[]', me.id])
  await q(`update pro_sor_processes set binding_version=2, def_checked_at=now(), def_change=$2 where id=$1`, [p.id, { added: [], gone: [{ step: 'intake', key: 'subject' }], retyped: [] }])
  await OB.drain(p.id)
  return { p, t }
}

test('KT-01 앞 change 가 이미 옮겨 제목의 짝을 잃은 이음 — 저절로 바로잡고 지난 건이 건마다 한 줄이 된다', async () => {
  const d = await snapshotDef('onto_kta000000001')
  for (const c of FOUR) await ran('p:kt-a', c)
  const { p, t } = await movedLink(d, 'p:kt-a', '물품 요청 자료')
  // as it stands before: no row, the cases wait
  assert.equal((await rows(t)).length, 0); assert.ok((await S.issues.list(me, { process: p.id })).filter((x) => x.kind === 'need').length >= 2)
  // several servers at once
  await Promise.all([run(p.id), OB.tick({ only: p.id, tenant: TENANT, max: 1 }), OB.tick({ only: p.id, tenant: TENANT, max: 1 })])
  for (let i = 0; i < 3; i++) await run(p.id)
  assert.deepEqual(await said(t), WANT)
  assert.deepEqual(await S.issues.list(me, { process: p.id }), [], '이 까닭으로 멈춘 것은 닫히고, 테이블에 짝이 없는 결정은 묻지 않는다')
  const b = await S.binding(me, p.id)
  assert.deepEqual([b.version, b.change, b.counts.held], [3, null, 0]); assert.deepEqual(b.links.map((l) => [l.step, l.source, l.column]).sort(), [[actId(A), '$case', `${t}-s`], [actId(A), FIELD, `${t}-b`]])
  assert.equal((await S.model(me)).processes.find((x) => x.id === p.id).changed, false)
  // a case from now on comes in the same way
  await ran('p:kt-a', { body: '컵 다섯', first: { [FIELD]: '컵 다섯' }, ago: 1 }); await run(p.id)
  assert.equal((await rows(t)).length, 5); assert.equal((await now(p.id)).binding_version, 3)
})
test('KT-02 옛 판에서 바로 오는 이음 — 멈춰 있던 「요청 접수」까지 한 줄이 된다', async () => {
  const d = await snapshotDef('onto_ktb000000001'), { p, t } = await oldLink(d, '물품 접수 자료')
  for (const [i, c] of FOUR.entries()) await ran('p:kt-b', { ...c, snap: i % 2 ? d : null })
  await cypherSnap(d, 'p:kt-b')
  // (the request without a title waited under the old linking already)
  await OB.drain(p.id); assert.equal((await rows(t)).length, 0); assert.equal((await S.issues.list(me, { process: p.id })).filter((x) => x.kind === 'need').length, 2)
  for (let i = 0; i < 4; i++) await run(p.id)
  assert.deepEqual([(await now(p.id)).proc_key, (await now(p.id)).def_change], ['p:kt-b', null])
  assert.deepEqual(await said(t), WANT); assert.deepEqual((await S.issues.list(me, { process: p.id })).filter((x) => x.kind !== 'loose'), [])
  assert.equal((await S.binding(me, p.id)).counts.held, 0)
})
test('KT-03 프로세스의 이음에 합쳐진 옛 이음 — 제목도 따라오고, 멈춰 있던 것이 닫힌다', async () => {
  const c = await S.confirm(me, await S.propose(me, { kind: 'map', key: 'p:kt-c' })), d = await snapshotDef('onto_ktc000000001'), { p, t } = await oldLink(d, '물품 합침 자료')
  for (const x of FOUR) await ran('p:kt-c', { ...x, snap: d })
  await OB.drain(p.id); assert.equal((await S.issues.list(me, { process: p.id })).filter((x) => x.kind === 'need').length, 3)
  await run(p.id); for (let i = 0; i < 3; i++) await run(c.id)
  assert.deepEqual((await said(t)).map((r) => r[1]).sort(), ['모니터 두 대', '의자 하나', '전등 넷', '책상 셋'])
  assert.deepEqual((await S.issues.list(me)).filter((x) => x.kind === 'need' && x.table?.id === t), [])
})
test('KT-04 사람이 채운 제목 · 사람이 뺀 이음은 그대로 둔다', async () => {
  const d = await snapshotDef('onto_ktd000000001'); for (const c of FOUR.slice(0, 2)) await ran('p:kt-d', c)
  const { p, t } = await movedLink(d, 'p:kt-d', '물품 손질 자료')
  const wait = (await S.issues.list(me, { process: p.id })).filter((x) => x.kind === 'need'); assert.equal(wait.length, 2)
  // one of the two was filled in by a person before the servers were new
  const [first] = await q(`select i.id from pro_sor_issues i join pro_po_cases c on c.id::text = i.case_id where i.process_id=$1 and i.kind='need' and c.request->>'body'='의자 하나'`, [p.id])
  await S.issues.answer(me, first.id, { take: 'fill', vals: { [`${t}-s`]: '사람이 적은 의자 제목' } }); await OB.deliver(p.id)
  assert.deepEqual(await said(t), [['사람이 적은 의자 제목', '의자 하나']])
  for (let i = 0; i < 3; i++) await run(p.id)
  assert.deepEqual(await said(t), [['모니터 요청', '모니터 두 대'], ['사람이 적은 의자 제목', '의자 하나']])

  // a person looked at the moved linking and kept it without the title: not ours to put back
  const e = await snapshotDef('onto_kte000000001'); await ran('p:kt-e', FOUR[0])
  const m = await movedLink(e, 'p:kt-e', '물품 뺀 자료'), b = await S.binding(me, m.p.id)
  assert.ok(b.steps[0].fields.some((f) => f.key === '$case'), '건 이름을 이음 화면에서 고를 수 있다')
  await S.confirm(me, { kind: b.kind, key: b.key, version: b.version, tables: b.tables, owns: b.owns, queries: [], ops: [], links: b.links, ignored: [{ step: actId(B), source: 'result' }] })
  for (let i = 0; i < 2; i++) await run(m.p.id)
  assert.deepEqual([(await now(m.p.id)).binding_version, (await rows(m.t)).length], [3, 0])
  const [need] = (await S.issues.list(me, { process: m.p.id })).filter((x) => x.kind === 'need'); assert.deepEqual([need.of, need.missing.map((c) => c.label)], ['모니터 요청', ['제목']])
  assert.deepEqual((await S.model(me)).places.flatMap((x) => x.tables).find((x) => x.id === m.t).waits, { n: 1, for: ['제목'] }, '테이블이 몇 건이 무엇을 기다리는지 말한다')
})
test('KT-05 이름 붙은 칸이 있는 첫 단계의 건 이름은 고를 수 있을 뿐, 묻거나 새 칸으로 만들지 않는다', async () => {
  const p = await S.propose(me, { kind: 'map', key: 'p:kt-f' })
  assert.deepEqual(p.steps[0].fields.map((f) => [f.name, !!f.optional]), [['요청 기록', false], ['건 이름', true]])
  assert.deepEqual(p.ops[0].columns.map((c) => c.label), ['요청 기록', `${B} 결과`]); assert.ok(!p.ignored.some((x) => x.source === '$case'))
  // linked before there was such a field: the definition did not change
  const BD = await import('../lib/sor/bind.js'), before = p.steps.map((s) => ({ ...s, fields: s.fields.filter((f) => f.key !== '$case') }))
  assert.equal(BD.changeOf(before, p.steps, p.links), null)
})

// what a person does: 「새 건」, by the engine itself
const begin = (bundle, text) => startCase(garam, { procKey: bundle, entry: A, body: '', values: { [FIELD]: text }, typed: true })
const nameOf = async (r) => (await q('select proc_inst_name as n from bpm_proc_inst where proc_inst_id=$1', [r.instId]))[0].n
test('KT-06 새로 시작한 건도 건 이름이 제목이 된다 — 옮겨진 이음 · 처음부터 만든 이음, 사람 손 없이', async () => {
  const moved = (await q(`select id from pro_sor_processes where tenant_id=$1 and proc_key='p:kt-a'`, [TENANT]))[0].id, t = 't-onto_kta000000001'
  const a = await begin('p:kt-a', '화이트보드 둘'); await run(moved)
  assert.deepEqual((await said(t)).filter((r) => r[1] === '화이트보드 둘'), [[await nameOf(a), '화이트보드 둘']])
  // made from the start with a title that must be filled
  const t2 = 't-kt-new', c = await S.confirm(me, { kind: 'map', key: 'p:kt-f', ops: [{ op: 'add_table', id: t2, label: '물품 새 자료', see: 'team', title: `${t2}-s`, columns: [{ id: `${t2}-s`, label: '제목', kind: 'text', required: true }, { id: `${t2}-b`, label: '요청 내용', kind: 'longtext', required: true }] }], owns: [t2], tables: { [t2]: { rows: 'case' } }, queries: [], ignored: [], links: [{ step: actId(A), source: '$case', table: t2, column: `${t2}-s` }, { step: actId(A), source: FIELD, table: t2, column: `${t2}-b` }] })
  const b = await begin('p:kt-f', '연장선 셋'); await run(c.id)
  assert.deepEqual(await said(t2), [[await nameOf(b), '연장선 셋']])
  assert.deepEqual((await S.issues.list(me)).filter((x) => x.kind === 'need' && [t, t2].includes(x.table?.id)), [])
})
test('KT-07 자료 쪽이 느리거나 실패해도 단계는 끝나고, 되살아난 뒤 한 번만 들어간다', async () => {
  const c = await S.confirm(me, await S.propose(me, { kind: 'map', key: 'p:kt-g' })), t = c.tables[0]
  const DB = await import('../lib/sor/db.js'), { read, tableOf, at } = await import('../lib/sor/catalog.js'), { pool } = await import('../lib/supa.js')
  const conn = await DB.home(), cat = await read(conn), where = at(cat, tableOf(cat, t)), held = await pool.connect()
  let turn, done
  try {
    // the company's table answers nobody
    await held.query('begin'); await held.query(`lock table ${where} in access exclusive mode`)
    const one = await begin('p:kt-g', '느린 동안 하나')
    turn = run(c.id); await new Promise((r) => setTimeout(r, 150))
    // while the server waits for it, another case is started and ended as ever
    done = await Promise.race([begin('p:kt-g', '느린 동안 둘'), new Promise((_, no) => setTimeout(() => no(new Error('단계가 자료를 기다렸다')), 1500))])
    for (const r of [one, done]) assert.equal((await q('select status::text as s from todolist where proc_inst_id=$1 and activity_id=$2', [r.instId, actId(A)]))[0].s, 'DONE')
    await turn; assert.ok((await now(c.id)).last_error, '넣지 못한 차례는 까닭을 남기고 다음 차례를 기다린다')
  } finally { await held.query('rollback'); held.release() }
  for (let i = 0; i < 3; i++) await run(c.id)
  assert.deepEqual((await rows(t)).map((r) => r['요청 기록']).sort(), ['느린 동안 둘', '느린 동안 하나']); assert.equal((await now(c.id)).last_error, null)
})
test('KT-08 건 이름이 첫 단계 뒤에 지어져도 제목이 따라가고, 사람이 고친 제목은 그대로다', async () => {
  const [{ id }] = await q(`select id from pro_sor_processes where tenant_id=$1 and proc_key='p:kt-f'`, [TENANT]), t = 't-kt-new', title = async (text) => (await rows(t)).find((r) => r['요청 내용'] === text)?.['제목']
  const rename = (r, name) => q('update bpm_proc_inst set proc_inst_name=$2 where proc_inst_id=$1', [r.instId, name])
  const a = await begin('p:kt-f', '멀티탭 둘'), b = await begin('p:kt-f', '문서함 하나'); await run(id)
  await rename(a, '멀티탭 구매'); await run(id); assert.equal(await title('멀티탭 둘'), '멀티탭 구매')
  assert.equal((await OB.fill(id)).read, 0, '이름이 그대로면 다시 보내지 않는다')
  const list = await S.rows.list(me, null, t), one = list.rows.find((r) => r.vals[`${t}-b`] === '문서함 하나'); await S.rows.edit(me, null, t, one.id, { vals: { [`${t}-s`]: '사람이 적은 문서함' }, was: one.vals })
  await rename(b, '문서함 구매'); for (let i = 0; i < 2; i++) await run(id)
  assert.equal(await title('문서함 하나'), '사람이 적은 문서함'); assert.deepEqual((await S.issues.list(me, { process: id })).filter((x) => x.kind !== 'loose'), [])
  // one that waits for another column: it comes in by the name the case has then
  const [w] = await q(`select id from pro_sor_processes where tenant_id=$1 and proc_key='p:kt-a'`, [TENANT]), h = await ran('p:kt-a', { body: '', first: { [FIELD]: '' }, ago: 0.6 }); await run(w.id)
  const need = (await S.issues.list(me, { process: w.id })).find((x) => x.kind === 'need'); assert.deepEqual(need.missing.map((c) => c.label), ['요청 내용'])
  await q('update bpm_proc_inst set proc_inst_name=$2 where proc_inst_id=$1', [h.inst, '나중에 지은 이름']); await run(w.id)
  await S.issues.answer(me, need.id, { take: 'fill', vals: { 't-onto_kta000000001-b': '사람이 채운 내용' } }); await run(w.id)
  assert.ok((await said('t-onto_kta000000001')).some((r) => r[0] === '나중에 지은 이름' && r[1] === '사람이 채운 내용'))
})
test('KT-09 글 칸이 둘인 단계에서 칸 없이 낸 글은 짐작해 넣지 않고 알린다', async () => {
  const id = await W.define('two', { id: `kt_two_${W.stamp}`, name: '두 칸 물품(가상)', steps: [['ask', '적기', '총무']], forms: { ask: [{ key: 'what', text: '무엇', type: 'textarea' }, { key: 'why', text: '까닭', type: 'textarea' }] } })
  const c = await S.confirm(me, await S.propose(me, { kind: 'def', key: id })), inst = await W.start(id, { people: [garam], name: '두 칸 건' })
  await W.step(inst, id, 'ask', { result: '칸을 나누지 않은 글' }, { by: garam, name: '적기' }); await run(c.id)
  assert.equal((await rows(c.tables[0])).length, 0)
  const said_ = async () => (await S.issues.list(me, { process: c.id })).map((x) => [x.kind, x.source, x.step])
  assert.deepEqual(await said_(), [['loose', 'result', '적기']])
  await (await import('../lib/sor/bind.js')).checkDefinition(await now(c.id)); assert.equal((await said_()).length, 1, '정의를 다시 견주어도 닫히지 않는다')
})

// ---------- change title-after-saved-link: a person kept the moved linking on the screen that had no place for the case's name yet ----------
// that screen: the steps as they were known then (no optional case name), one more column for the next step, the title's column linked to nothing
const LATER = { step: actId(B), source: 'result' }
async function keptThen(m, bundle, { version = 3, links = null, ignored = [], steps = null } = {}) {
  const { snapshot } = await import('../lib/sor/bind.js'), known = steps || snapshot(SRC.asked((await SRC.stepsOf('map', bundle)).steps)), [b] = await q('select * from pro_sor_bindings where process_id=$1 and version=$2', [m.p.id, version - 1])
  await S.apply(me, { ops: [{ op: 'add_column', table: m.t, column: { id: `${m.t}-n${version}`, label: `확인 결과 ${version}`, kind: 'longtext' } }] })
  await q('insert into pro_sor_bindings (process_id, version, links, tables, ignored, steps, confirmed_by) values ($1,$2,$3,$4,$5,$6,$7)', [m.p.id, version, JSON.stringify(links || [...b.links, { ...LATER, table: m.t, column: `${m.t}-n${version}` }]), JSON.stringify(b.tables), JSON.stringify(ignored), JSON.stringify(known), garam.id])
  await q('update pro_sor_processes set binding_version=$2, def_change=null, def_checked_at=now() where id=$1', [m.p.id, version])
  await OB.drain(m.p.id)
}
const FIVE = [...FOUR, { body: '컵 다섯', first: { [FIELD]: '컵 다섯' }, second: { result: '컵 확인함' }, ago: 5 }], WANT5 = [...WANT, ['건 · 컵 다섯', '컵 다섯']].sort((a, b) => (a[0] < b[0] ? -1 : 1))
const bound = async (m) => (await q('select b.* from pro_sor_bindings b join pro_sor_processes p on p.id=b.process_id and p.binding_version=b.version where p.id=$1', [m.p.id]))[0]
const needs = async (m) => (await S.issues.list(me, { process: m.p.id })).filter((x) => x.kind === 'need')

test('KT-10 고치기 전 화면에서 사람이 저장한 이음 — 다섯 건이 건마다 한 줄이 되고, 저장한 다른 이음은 그대로다', async () => {
  const d = await snapshotDef('onto_kth000000001'); for (const c of FIVE) await ran('p:kt-h', c)
  const m = await movedLink(d, 'p:kt-h', '물품 저장 자료'); await keptThen(m, 'p:kt-h', { ignored: [{ step: actId(B), source: 'summary' }] })
  await S.apply(me, { ops: [{ op: 'set_column', table: m.t, column: `${m.t}-n3`, label: '확인한 것' }] })
  const was = await bound(m); assert.equal((await rows(m.t)).length, 0); assert.ok((await needs(m)).length >= 4)
  // several servers at once, and again
  await Promise.all([run(m.p.id), OB.tick({ only: m.p.id, tenant: TENANT, max: 1 }), OB.tick({ only: m.p.id, tenant: TENANT, max: 1 })]); for (let i = 0; i < 3; i++) await run(m.p.id)
  assert.deepEqual(await said(m.t), WANT5); assert.equal((await rows(m.t)).find((r) => r['요청 내용'] === '컵 다섯')['확인한 것'], '컵 확인함')
  const b = await bound(m)
  assert.equal(b.version, 4, '새 판은 한 번만'); assert.deepEqual(b.links, [...was.links, { step: actId(A), source: '$case', table: m.t, column: `${m.t}-s` }]); assert.deepEqual([b.ignored, b.tables, b.confirmed_by], [was.ignored, was.tables, garam.id])
  assert.deepEqual([(await now(m.p.id)).def_change, (await S.issues.list(me, { process: m.p.id })), (await S.binding(me, m.p.id)).counts.held], [null, [], 0])
  assert.ok(!(await S.model(me)).places.flatMap((x) => x.tables).find((x) => x.id === m.t).waits)
  // two at the very same moment, past the turn's own lease
  await q('delete from pro_sor_bindings where process_id=$1 and version=4', [m.p.id]); await q('update pro_sor_processes set binding_version=3 where id=$1', [m.p.id])
  const SN = await import('../lib/sor/snapshots.js'), at = await now(m.p.id); await Promise.all([SN.retitle(at), SN.retitle(at), SN.retitle(at)])
  assert.deepEqual([(await now(m.p.id)).binding_version, (await bound(m)).links.length], [4, 3]); await run(m.p.id); assert.deepEqual(await said(m.t), WANT5)
})
test('KT-11 고치기 전 화면에서 여러 번 저장했어도 더 앞의 판에서 원래 제목을 찾고, 사람이 채운 제목은 덮지 않는다', async () => {
  const d = await snapshotDef('onto_kti000000001'); for (const c of FOUR.slice(0, 2)) await ran('p:kt-i', c)
  const m = await movedLink(d, 'p:kt-i', '물품 여러 번 자료'); await keptThen(m, 'p:kt-i'); await keptThen(m, 'p:kt-i', { version: 4 })
  const [one] = await q(`select i.id from pro_sor_issues i join pro_po_cases c on c.id::text = i.case_id where i.process_id=$1 and i.kind='need' and i.state='open' and c.request->>'body'='의자 하나'`, [m.p.id])
  await S.issues.answer(me, one.id, { take: 'fill', vals: { [`${m.t}-s`]: '사람이 적은 의자 제목' } }); await OB.deliver(m.p.id)
  for (let i = 0; i < 3; i++) await run(m.p.id)
  assert.deepEqual(await said(m.t), [['모니터 요청', '모니터 두 대'], ['사람이 적은 의자 제목', '의자 하나']]); assert.equal((await bound(m)).version, 5); assert.deepEqual(await needs(m), [], '같은 건에서 함께 기다리던 다른 단계의 값도 들어가고 물음이 닫힌다')
  const chair = (await rows(m.t)).find((r) => r['요청 내용'] === '의자 하나'); assert.deepEqual([chair['확인 결과 3'], chair['확인 결과 4']], ['확인함', '확인함'])
  // a person then takes the title out, on the screen that has it: theirs to say
  const b = await S.binding(me, m.p.id); await S.confirm(me, { kind: b.kind, key: b.key, version: b.version, tables: b.tables, owns: b.owns, queries: [], ops: [], links: b.links.filter((l) => l.source !== '$case'), ignored: [] })
  for (let i = 0; i < 2; i++) await run(m.p.id)
  assert.deepEqual([(await bound(m)).version, (await bound(m)).links.some((l) => l.source === '$case')], [6, false])
})
test('KT-12 사람의 뜻이거나 가릴 수 없으면 바꾸지 않는다', async () => {
  const same = async (m, why) => { const v = (await bound(m)).version; for (let i = 0; i < 2; i++) await run(m.p.id); assert.equal((await bound(m)).version, v, why) }
  const make = async (x, label, o) => { const key = `p:kt-${x}`, d = await snapshotDef(`onto_kt${x}000000001`); await ran(key, FOUR[0]); const m = await movedLink(d, key, label); if (o) await keptThen(m, key, o(m)); return m }
  // the title's column got another field on that screen
  await same(await make('j', '물품 다른 칸 자료', (m) => ({ links: [{ step: actId(A), source: FIELD, table: m.t, column: `${m.t}-b` }, { ...LATER, table: m.t, column: `${m.t}-s` }] })), '제목 열에 사람이 다른 칸을 이었다')
  // the table itself was taken out of the linking
  await same(await make('k', '물품 뺀 테이블 자료', () => ({ links: [] })), '사람이 테이블을 이음에서 뺐다')
  // the title may be empty there: nobody waits, and a person kept it so
  const free = await make('l', '물품 빈 제목 자료', () => ({})); await S.apply(me, { ops: [{ op: 'set_required', table: free.t, column: `${free.t}-s`, required: false }] }); await same(free, '제목이 비어도 되는 테이블')
  // before it was moved a person had taken the request's title out themselves, where it could be chosen
  const own = await make('m', '물품 먼저 뺀 자료'), [v1] = await q('select * from pro_sor_bindings where process_id=$1 and version=1', [own.p.id])
  await q('update pro_sor_bindings set version=version+10 where process_id=$1', [own.p.id]); await q('update pro_sor_bindings set version=1 where process_id=$1 and version=11', [own.p.id]); await q('update pro_sor_bindings set version=3 where process_id=$1 and version=12', [own.p.id])
  await q('insert into pro_sor_bindings (process_id, version, links, tables, steps, confirmed_by) values ($1,2,$2,$3,$4,$5)', [own.p.id, JSON.stringify(v1.links.filter((l) => l.source !== 'subject')), JSON.stringify(v1.tables), JSON.stringify(v1.steps), me.id]); await q('update pro_sor_processes set binding_version=3 where id=$1', [own.p.id])
  await keptThen(own, 'p:kt-m', { version: 4 }); await same(own, '옮기기 전에 사람이 제목을 뺐다')
})
test('KT-13 저장한 뒤 정의에 생긴 칸은 바로잡은 뒤에도 알린다', async () => {
  const d = await snapshotDef('onto_ktn000000001'); await ran('p:kt-n', FOUR[0]); const m = await movedLink(d, 'p:kt-n', '물품 바뀐 자료')
  const { snapshot, checkDefinition } = await import('../lib/sor/bind.js'), then = snapshot(SRC.asked((await SRC.stepsOf('map', 'p:kt-n')).steps)).map((s) => (s.id === actId(B) ? { ...s, fields: [] } : s))
  await keptThen(m, 'p:kt-n', { steps: then, links: [{ step: actId(A), source: FIELD, table: m.t, column: `${m.t}-b` }] }); for (let i = 0; i < 2; i++) await run(m.p.id)
  assert.deepEqual(await said(m.t), [['모니터 요청', '모니터 두 대']]); assert.equal((await bound(m)).version, 4)
  assert.deepEqual((await checkDefinition(await now(m.p.id)))?.added.map((x) => [x.step, x.key]), [[actId(B), 'result']])
})
test('KT-14 행을 만든 직후 서버가 죽어도 같은 건의 나머지 값이 들어가고 물음이 닫힌다', async () => {
  const d = await snapshotDef('onto_kto000000001'); for (const c of [FOUR[1], FIVE[4]]) await ran('p:kt-o', c)
  const m = await movedLink(d, 'p:kt-o', '물품 멈춘 자료'); await keptThen(m, 'p:kt-o')
  const dies = { afterCommit: async () => { throw new Error('서버가 죽었다') } }
  // a person answers the first step's question, and the server stops once the row is written
  const [one] = await q(`select i.id from pro_sor_issues i join pro_po_cases c on c.id::text = i.case_id where i.process_id=$1 and i.kind='need' and i.state='open' and c.request->>'body'='의자 하나' order by i.detail->>'at' limit 1`, [m.p.id])
  await S.issues.answer(me, one.id, { take: 'fill', vals: { [`${m.t}-s`]: '사람이 적은 의자 제목' } }); await assert.rejects(OB.deliver(m.p.id, { hooks: dies }), /죽었다/)
  assert.equal((await rows(m.t)).length, 1)
  // then the linking is put right, and it stops again on the row the case's name makes
  await (await import('../lib/sor/snapshots.js')).retitle(await now(m.p.id)); await OB.fill(m.p.id, { deep: true })
  for (let i = 0; i < 3; i++) await OB.deliver(m.p.id, { hooks: dies }).catch(() => {})
  for (let i = 0; i < 3; i++) await run(m.p.id)
  assert.deepEqual((await rows(m.t)).map((r) => [r['제목'], r['요청 내용'], r['확인 결과 3']]).sort(), [['건 · 컵 다섯', '컵 다섯', '컵 확인함'], ['사람이 적은 의자 제목', '의자 하나', '확인함']])
  assert.deepEqual(await S.issues.list(me, { process: m.p.id }), []); assert.equal((await S.binding(me, m.p.id)).counts.held, 0)
})
