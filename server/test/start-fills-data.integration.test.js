// 자료가 실제로 쌓이는가 — 실제 DB(이 시험만의 회사) · 실제 지도 엔진, 회사 그래프는 메모리 대역, 모델은 부르지 않는다(change start-fills-first-step).
//   SF-D-01 지도의 프로세스에 이으면(칸 없는 글 단계) 끝난 단계마다 값이 들어간다: 건 이름 · 첫 단계의 글 · 다음 단계의 글
//   SF-D-02 지도가 만든 정의(onto_…)는 고르는 목록에 없고, 그것으로 제안 · 확인해도 그 프로세스에 이어진다 · 이미 쌓는 것은 구별된다
//   SF-D-03 그런 정의에 이미 걸린 이음(0건)이 저절로 프로세스로 옮겨지고, 지난 건이 한 번씩만 들어가며, 사람이 고친 값은 그대로다 · 두 번 돌려도 같다
//   SF-D-04 그 정의로 돌아 이미 들어간 행이 있으면 같은 건의 행이 둘이 되지 않는다
//   SF-D-05 짝이 하나로 정해지지 않는 칸은 만들지 않고 사람에게 알린다
//   SF-D-06 이은 단계를 어느 건도 지나지 않으면 그렇다고 말한다
//   SF-D-07 있는 테이블에 새 칸을 더해 잇는다 · 지난 건의 값도 채운다
//   (등록된 정의의 양식 없는 단계: SF-D-06 · 07 이 그 정의로 돈다)
// Run: node --test --test-concurrency=1 --experimental-test-module-mocks test/start-fills-data.integration.test.js
import test, { after, mock } from 'node:test'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import { env, world, TENANT, clone } from './fixtures/sor.mjs'
await env({ PRO_ONTO_ENGINE: 'map', PRO_ONTOLOGY_WORKER: '0', PRO_STEP_UI: 'off', PRO_MINER_URL: '', PRO_DEEPAGENTS_URL: 'http://127.0.0.1:9' })
const { fakeGraph } = await import('./fixtures/fakeGraph.mjs')
const G = await fakeGraph(mock)
const { q } = await import('../lib/supa.js')
const { cypher } = await import('../lib/ontology/store.js')
const { actId } = await import('../lib/ontology/run.js')
const S = await import('../lib/sor/index.js'), OB = await import('../lib/sor/outbox.js'), SN = await import('../lib/sor/snapshots.js'), SRC = await import('../lib/sor/sources.js')
const W = await world(), me = W.admin
const garam = await W.person('윤가람', 'garam'), hayun = await W.person('정하윤', 'hayun')
const A = '요청 받기', B = '처리하기', role = { [A]: '영업', [B]: '영업', '접수': '영업' }
const proc = (key, name, tasks) => ({ key, name, tasks, entries: [tasks[0]], status: 'suggested', cases: 9 })
G.seed(TENANT, {
  tasks: [...[A, B].map((key) => ({ key, role: role[key], n: 9, definition_md: `---\nrole: 영업\n---\n${key}(가상)` })), { key: '접수', role: '영업', n: 9, definition_md: '---\nrole: 영업\noutputs:\n  - name: 물품\n  - name: 까닭\n---\n접수(가상)' }],
  processes: [proc('p:sf-a', '비품 요청(가상)', [A, B]), proc('p:sf-b', '장비 요청(가상)', [A, B]), proc('p:sf-c', '수리 요청(가상)', [A, B]), proc('p:sf-d', '두 칸 접수(가상)', ['접수'])],
  next: [{ from: A, to: B, p: 1, n: 9 }, { from: B, to: '__end__', p: 1, n: 9 }, { from: '접수', to: '__end__', p: 1, n: 9 }],
})
after(async () => { for (const t of ['pro_case_steps', 'pro_case_runs', 'pro_case_lanes']) await q(`delete from ${t} where tenant_id=$1`, [TENANT]).catch(() => {}); await W.clean(); setTimeout(() => process.exit(), 300).unref() })

// a case as either engine leaves it: map (no definition on its steps) | the definition the map made for it, with its 「요청 접수」
async function ran(p, { said, did, snap = null, by = garam, ago = 5 }) {
  const id = crypto.randomUUID(), inst = `${snap || 'onto-map'}.${crypto.randomUUID()}`
  await q(`insert into bpm_proc_inst (proc_inst_id, proc_inst_name, proc_def_id, tenant_id, status, participants, start_date, updated_at) values ($1,$2,$3,$4,'RUNNING',$5,now(),now())`, [inst, `건 · ${said}`, snap, TENANT, [by.id]])
  await q(`insert into pro_po_cases (id, tenant_id, bundle, entry_task, started_by, engine, request, instances, snapshots, trigger, run_mode) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,'{}','hitl')`, [id, TENANT, p, A, by.id, snap ? 'bpm' : 'map', { subject: '', body: said }, [inst], snap ? [snap] : []])
  if (snap) await W.step(inst, snap, 'intake', { subject: `제목 ${said}`, body: said }, { by, startedAgo: ago + 1, endedAgo: ago + 0.9, name: '요청 접수', formId: `${snap}_intake_form` })
  const form = (t) => (snap ? `${snap}_${actId(t)}_form` : `onto-map_${actId(t)}_form`)
  await W.step(inst, snap, actId(A), { result: snap ? `${said} — 확인함` : said }, { by, startedAgo: ago, endedAgo: ago - 0.5, name: A, formId: form(A) })
  if (did) await W.step(inst, snap, actId(B), { result: did }, { by, startedAgo: ago - 1, endedAgo: ago - 1.5, name: B, formId: form(B) })
  return { id, inst }
}
const snapshotDef = async (id, entry = A) => { await q(`insert into proc_def (id, name, definition, bpmn, tenant_id, isdeleted, type) values ($1,$2,$3,'',$4,false,'bpmn')`, [id, '비품 요청(가상) · 요청 받기부터', { activities: [{ id: 'intake', name: '요청 접수', type: 'userTask', tool: `formHandler:${id}_intake_form` }, { id: actId(entry), name: entry, type: 'userTask' }], sequences: [{ source: 'start', target: 'intake' }, { source: 'intake', target: actId(entry) }] }, TENANT]); W.made.defs.push(id); return id }
// what was made before this change: a table, and links from the definition's own 「요청 접수」
async function oldLink(defId, label) {
  const conn = await (await import('../lib/sor/provision.js')).ensureHome(me), t = `t-${defId}`
  await S.apply(me, { ops: [{ op: 'add_table', id: t, label, see: 'team', title: `${t}-s`, columns: [{ id: `${t}-s`, label: '제목', kind: 'text' }, { id: `${t}-b`, label: '요청 내용', kind: 'longtext' }] }] })
  const [p] = await q(`insert into pro_sor_processes (tenant_id, proc_kind, proc_key, title, binding_version, created_by) values ($1,'def',$2,$3,1,$4) returning *`, [TENANT, defId, '비품 요청(가상) · 요청 받기부터', me.id])
  await q('insert into pro_sor_bindings (process_id, version, links, tables, steps) values ($1,1,$2,$3,$4)', [p.id, JSON.stringify([{ step: 'intake', source: 'subject', table: t, column: `${t}-s` }, { step: 'intake', source: 'body', table: t, column: `${t}-b` }]), JSON.stringify({ [t]: { rows: 'case' } }), JSON.stringify([{ id: 'intake', name: '요청 접수', formId: `${defId}_intake_form`, fields: [{ key: 'subject', name: '제목', type: 'text' }, { key: 'body', name: '요청 내용', type: 'longtext' }] }, { id: actId(A), name: A, fields: [] }])])
  await q(`insert into pro_sor_owners (connection_id, table_id, tenant_id, proc_kind, proc_key) values ($1,$2,$3,'def',$4)`, [conn.id, t, TENANT, defId])
  return { p, t }
}
const run = async (id) => { await q('update pro_sor_processes set next_run_at=now(), deep_at=null where id=$1', [id]); return OB.tick({ only: id, tenant: TENANT, max: 1 }) }
const rows = async (t, who = me) => { const r = await S.rows.list(who, null, t); return r.rows.map((x) => Object.fromEntries(r.columns.map((c) => [c.label, x.vals[c.id]]))) }

test('SF-D-01 지도의 프로세스에 이으면 끝난 단계의 글이 쌓인다', async () => {
  const p = await S.propose(me, { kind: 'map', key: 'p:sf-a' })
  assert.deepEqual(p.steps.map((s) => s.fields.map((f) => [f.key, f.name])), [[['$case', '건 이름'], ['result', `${A} 결과`]], [['result', `${B} 결과`]]])
  assert.equal(p.source, 'plain'); assert.equal(p.short, 'late')
  const c = await S.confirm(me, p)
  await ran('p:sf-a', { said: '모니터 두 대', did: '주문함' })
  await run(c.id)
  assert.deepEqual(await rows(c.tables[0]), [{ '건 이름': '건 · 모니터 두 대', [`${A} 결과`]: '모니터 두 대', [`${B} 결과`]: '주문함' }])
  // the same process run through a definition the map made for it
  await ran('p:sf-a', { said: '의자', did: '구매', snap: await snapshotDef('onto_sfa000000001') })
  await run(c.id); await run(c.id)
  assert.deepEqual((await rows(c.tables[0])).map((r) => r[`${B} 결과`]).sort(), ['구매', '주문함'])
  assert.equal((await S.issues.list(me)).length, 0)
})
test('SF-D-02 지도가 만든 정의는 고를 것이 아니고, 이미 쌓는 프로세스는 구별된다', async () => {
  const d = await snapshotDef('onto_sfb000000001'); await ran('p:sf-b', { said: '노트북', snap: d })
  const list = await S.candidates(me)
  assert.ok(!list.some((x) => String(x.key).startsWith('onto_')))
  assert.ok(list.find((x) => x.key === 'p:sf-a').on); assert.equal(list.find((x) => x.key === 'p:sf-b').on, undefined)
  const p = await S.propose(me, { kind: 'def', key: d }); assert.deepEqual([p.kind, p.key], ['map', 'p:sf-b'])
  const c = await S.confirm(me, { ...p, kind: 'def', key: d })
  assert.deepEqual(await q('select proc_kind, proc_key from pro_sor_processes where id=$1', [c.id]), [{ proc_kind: 'map', proc_key: 'p:sf-b' }])
  await run(c.id); assert.equal((await rows(c.tables[0])).length, 1)
})
test('SF-D-03 이미 만든 이음이 저절로 옮겨지고 지난 건이 한 번씩만 들어간다', async () => {
  const d = await snapshotDef('onto_sfc000000001'), { p, t } = await oldLink(d, '수리 요청')
  // (the board's cases do not run it: only the map knows whose definition it is)
  await cypher('MERGE (s:Snapshot {key:$key}) SET s.proc=$proc, s.proc_def_id=$pid', { key: 'k-sfc', proc: 'p:sf-c', pid: d })
  await ran('p:sf-c', { said: '프린터', did: '고침', ago: 9 }); await ran('p:sf-c', { said: '책상', ago: 7 })
  await run(p.id)
  const [now] = await q('select * from pro_sor_processes where id=$1', [p.id])
  assert.deepEqual([now.proc_kind, now.proc_key, now.title, now.binding_version, now.last_error], ['map', 'p:sf-c', '수리 요청(가상)', 2, null])
  assert.deepEqual((await rows(t)).map((r) => [r['제목'], r['요청 내용']]).sort(), [['건 · 책상', '책상'], ['건 · 프린터', '프린터']])
  const list = await S.rows.list(me, null, t), one = list.rows.find((r) => r.vals[`${t}-b`] === '책상')
  await S.rows.edit(me, null, t, one.id, { vals: { [`${t}-b`]: '사람이 고친 책상' }, was: one.vals })
  for (let i = 0; i < 3; i++) await run(p.id)
  assert.equal(await SN.toProcess({ ...p }).then((x) => x.id), p.id, '이미 옮긴 것은 그대로')
  assert.equal(await OB.drain(p.id, { deep: true }), 0)
  assert.deepEqual((await rows(t)).map((r) => r['요청 내용']).sort(), ['사람이 고친 책상', '프린터'])
  assert.equal((await S.linkFor('p:sf-c', { kind: 'map', user: me })).id, p.id); assert.equal((await S.model(me)).processes.find((x) => x.id === p.id).idle, false)
  // the text of the step that was never linked is asked about, not dropped
  assert.deepEqual((await S.issues.list(me, { process: p.id })).map((x) => [x.kind, x.step]), [['loose', B]])
})
test('SF-D-04 이미 들어간 행이 있는 건은 행이 하나로 남고 요청 내용이 덮이지 않는다', async () => {
  const d = await snapshotDef('onto_sfe000000001'), { p, t } = await oldLink(d, '장비 접수')
  const c = await ran('p:sf-b', { said: '카메라', did: '빌려 줌', snap: d })
  // (as it was sent before: by the definition, each case under its instance's id)
  const step = { ...(await q('select * from todolist where proc_inst_id=$1 and activity_id=$2', [c.inst, 'intake']))[0] }
  const [ob] = await q(`insert into pro_sor_outbox (process_id, todo_id, rev, tenant_id, key, case_id, step_id, step_name, actor, started_at, ended_at, fp, src_at, version, tables, payload, state) values ($1,$2,1,$3,$4,$5,'intake','요청 접수',$6,now()-interval '6 hours',now()-interval '6 hours','x',now(),1,$7,$8,'wait') returning *`, [p.id, step.id, TENANT, `step:${step.id}:1`, c.inst, garam.id, [t], JSON.stringify({ values: { subject: '제목 카메라', body: '카메라' } })])
  assert.ok(ob); await OB.deliver(p.id); assert.deepEqual(await rows(t), [{ '제목': '제목 카메라', '요청 내용': '카메라' }])
  // (the process itself keeps its data already — SF-D-02 — so the two become one linking)
  await run(p.id)
  const [there] = await q(`select * from pro_sor_processes where tenant_id=$1 and proc_kind='map' and proc_key='p:sf-b'`, [TENANT]), [was] = await q('select state, binding_version from pro_sor_processes where id=$1', [p.id])
  assert.deepEqual(was, { state: 'off', binding_version: 0 })
  await run(there.id); await run(there.id)
  assert.deepEqual(await rows(t).then((r) => r.filter((x) => x['제목'] === '제목 카메라')), [{ '제목': '제목 카메라', '요청 내용': '카메라' }])
  assert.equal((await rows(t)).length, 2, '노트북 건도 한 줄, 카메라 건도 한 줄')
  assert.equal((await S.issues.list(me)).filter((x) => x.kind === 'not_owner').length, 0)
})
test('SF-D-05 짝이 하나가 아닌 칸은 만들지 않고 알린다', async () => {
  const d = await snapshotDef('onto_sfd000000001', '접수'), { p } = await oldLink(d, '두 칸')
  const id = crypto.randomUUID(); await q(`insert into pro_po_cases (id, tenant_id, bundle, entry_task, started_by, engine, request, instances, snapshots, trigger) values ($1,$2,'p:sf-d','접수',$3,'bpm','{}','{}',$4,'{}')`, [id, TENANT, me.id, [d]])
  await run(p.id)
  const b = await S.binding(me, p.id)
  assert.equal(b.key, 'p:sf-d'); assert.deepEqual(b.links, []); assert.deepEqual(b.change.added.map((f) => f.name), ['물품', '까닭'])
  assert.equal((await S.model(me)).processes.find((x) => x.id === p.id).changed, true)
  const steps = (await SRC.stepsOf('map', 'p:sf-c')).steps
  assert.deepEqual(SN.moved([{ step: 'intake', source: '$row:x', table: 't', column: 'c' }], steps, null), { links: [], left: [] }, '부모만 남은 행은 없다')
})
test('SF-D-06 · 07 이은 단계를 지난 건이 없으면 말하고, 있는 테이블에 새 칸을 더해 지난 값까지 채운다', async () => {
  const id = await W.define('customer', { id: `sf_plain_${W.stamp}`, name: '방문 기록(가상)', steps: [['visit', '방문', '영업'], ['note', '정리', '영업']], forms: { visit: [{ key: 'result', text: '방문 내용', type: 'textarea' }], note: [{ key: 'result', text: '정리한 글', type: 'textarea' }] } })
  const p = await S.propose(me, { kind: 'def', key: id }); assert.deepEqual(p.steps[0].fields.map((f) => f.name), ['건 이름', '방문 내용'])
  // (linked to the second step only, which no case has reached)
  const one = clone(p); one.links = one.links.filter((l) => l.step === 'note'); one.ignored = [{ step: 'visit', source: 'result' }, { step: 'visit', source: '$case' }]
  const c = await S.confirm(me, one), inst = await W.start(id, { people: [hayun], name: '가나정밀 방문' })
  await W.step(inst, id, 'visit', { result: '설비를 둘러봄' }, { by: hayun, name: '방문' })
  await run(c.id)
  const b = await S.binding(me, c.id)
  assert.deepEqual([b.use.idle, b.use.done, b.use.passed, b.use.never], [true, 1, ['방문'], ['정리']]); assert.equal((await S.model(me)).processes.find((x) => x.id === c.id).idle, true)
  await S.confirm(me, { kind: b.kind, key: b.key, version: b.version, tables: b.tables, owns: b.owns, queries: [], ignored: [{ step: 'visit', source: '$case' }], ops: [{ op: 'add_column', table: c.tables[0], column: { id: 'c-new', label: '방문한 내용', kind: 'longtext', sensitive: false } }], links: [...b.links, { step: 'visit', source: 'result', table: c.tables[0], column: 'c-new' }] })
  await run(c.id)
  assert.equal((await rows(c.tables[0]))[0]['방문한 내용'], '설비를 둘러봄'); assert.equal((await S.binding(me, c.id)).use.idle, false)
})
