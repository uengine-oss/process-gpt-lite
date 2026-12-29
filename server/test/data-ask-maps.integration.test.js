// 지도에서 온 프로세스에도 같은 길로 묻는다(change data-grows-from-questions, DG-03 · 06): 건은 pro_po_cases, 단계의 값은 그 인스턴스들의 할 일에 있다.
import test, { after, mock } from 'node:test'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import { env, world, TENANT } from './fixtures/sor.mjs'
await env({ PRO_ONTO_ENGINE: 'map', PRO_ONTOLOGY_WORKER: '0', PRO_STEP_UI: 'off', PRO_MINER_URL: '', PRO_DEEPAGENTS_URL: 'http://127.0.0.1:9' })
const { fakeGraph } = await import('./fixtures/fakeGraph.mjs'), G = await fakeGraph(mock)
const { q } = await import('../lib/supa.js'), { actId } = await import('../lib/ontology/run.js')
const S = await import('../lib/sor/index.js'), SRC = await import('../lib/sor/sources.js')
const W = await world(), garam = await W.person('윤가람', 'garam'), other = await W.person('문하준', 'other')
const A = '물품 요청', B = '물품 확인', KEY = 'p:ask-a', AT = '@map/p:ask-a'
G.seed(TENANT, {
  tasks: [{ key: A, role: '총무', n: 9, definition_md: `---\nrole: 총무\noutputs:\n  - name: 요청 기록\n---\n${A}(가상)` }, { key: B, role: '총무', n: 9, definition_md: `---\nrole: 총무\n---\n${B}(가상)` }],
  processes: [{ key: KEY, name: '물품(가상)', tasks: [A, B], entries: [A], status: 'suggested', cases: 9 }],
  next: [{ from: A, to: B, p: 1, n: 9 }, { from: B, to: '__end__', p: 1, n: 9 }],
})
after(async () => { await W.clean(); setTimeout(() => process.exit(), 300).unref() })
const FIELD = (await SRC.stepsOf('map', KEY)).steps[0].fields.find((f) => f.name === '요청 기록').key
async function start(name, who, said) {
  const id = crypto.randomUUID(), inst = `onto-map.${crypto.randomUUID()}`
  await q(`insert into bpm_proc_inst (proc_inst_id, proc_inst_name, tenant_id, status, participants, start_date, updated_at, current_activity_ids) values ($1,$2,$3,'RUNNING',$4,now(),now(),$5)`, [inst, name, TENANT, [who.id], [actId(said ? B : A)]])
  await q(`insert into pro_po_cases (id, tenant_id, bundle, entry_task, started_by, engine, request, instances, snapshots, trigger, run_mode) values ($1,$2,$3,$4,$5,'map',$6,$7,'{}','{}','hitl')`, [id, TENANT, KEY, A, who.id, { subject: name, body: name }, [inst]])
  if (said) await W.step(inst, null, actId(A), { [FIELD]: said }, { by: who, startedAgo: 3, endedAgo: 2, name: A, formId: `onto-map_${actId(A)}_form` })
  return inst
}
const at = { column: 'process', op: 'is', value: AT }, steps = { table: 'steps', measures: [{ op: 'count' }], group: [{ column: 'step' }], where: [at, { column: 'state', op: 'is', value: 'now' }] }, by = (r) => Object.fromEntries(r.rows.map((x) => [x.labels[0].replace(/^.*› /, ''), Number(x.values[0])]))

test('DGA-M-01 지도의 건도 지금 단계별로 세고 단계에 적힌 값을 보여 준다. 볼 수 있는 건만', async () => {
  const one = await start('모니터 둘(가상)', garam, '모니터 두 대'); await start('의자 하나(가상)', garam, null); await start('전등 넷(가상)', other, '전등 네 개')
  assert.deepEqual(by(await S.stats.run(W.admin, null, steps)), { [A]: 1, [B]: 2 }); assert.deepEqual(by(await S.stats.run(garam, null, steps)), { [A]: 1, [B]: 1 })
  const list = { table: 'cases', list: [{ column: 'name' }, { column: `${AT}/${actId(A)}/${FIELD}` }], where: [at] }, r = await S.stats.run(garam, null, list)
  assert.deepEqual(r.list.rows.map((x) => x.cells).sort(), [['모니터 둘(가상)', '모니터 두 대'], ['의자 하나(가상)', null]].sort()); assert.ok(r.list.rows.some((x) => x.url === `/routines/${encodeURIComponent(one)}/work`)); assert.ok(!JSON.stringify(r).includes('전등')); assert.match(r.notes.join(' '), /1건은 아직 값을 적는 단계에 이르지 않아 값이 없어요/)
  // the same through words: the model is told of the process by a short name
  const a = await S.ask(garam, { text: '물품 요청이 단계별로 몇 건이야' }, { chatFn: async (_, body) => { const p = JSON.parse(body).processes.find((x) => x.name === '물품(가상)'); return { plan: { ...steps, where: [{ ...at, value: p.id }, steps.where[1]] } } } })
  assert.equal(a.kind, 'answer'); assert.deepEqual(by(a.result), { [A]: 1, [B]: 1 })
})
