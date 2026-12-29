// A company whose data was linked before start-fills-first-step and moved by it without its title (tests/feature/keep-title-data.spec.js and its demo):
//   stuck(process, table)    such a linking with four cases gone by, held still (nobody's turn) until letGo(id)
//   saved(process, table)    the same, and a person then kept it on the screen of that time — one more column, no case name to choose (change title-after-saved-link)
//   dropped(process, table)  the same, and an administrator then confirmed it as it was: without the title
import crypto from 'node:crypto'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { startStack, REPO } from './localStack.js'

export const TENANT = 'sor-test-ktd'
const A = '요청 적기', B = '요청 확인', NAMES = { 'p:ktd-a': '비품 요청(가상)', 'p:ktd-b': '수리 요청(가상)', 'p:ktd-c': '회의실 요청(가상)', 'p:ktd-d': '공구 요청(가상)' }
export async function boot({ slug = 'ktd', ...ports }) {
  process.env.PRO_TENANT_ID = TENANT; process.env.PRO_BACKGROUND = '0'
  const DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'ktd-')), NOWHERE = 'http://127.0.0.1:9', at = (f) => path.join(REPO, f)
  const FX = await import(at('server/test/fixtures/sor.mjs'))
  const S = await startStack({ tenant: TENANT, graph: true, ...ports, env: { PRO_ONTO_ENGINE: 'map', PRO_SOR_TICK_MS: '700', PRO_LLM_BASE_URL: `${NOWHERE}/v1`, PRO_LLM_API_KEY: 'fake', PRO_LLM_KEYS: 'off', PRO_COMPLETION_URL: NOWHERE, PRO_DEEPAGENTS_URL: NOWHERE, PRO_FOLDERS_ROOT: path.join(DIR, 'folders'), PRO_WORKSPACE_DIR: path.join(DIR, 'workspace'), PRO_CONTEXT_ROUTER_URL: '', PRO_JUDGE_URL: NOWHERE, PRO_JUDGE_LLM: '0', PRO_EMBED_URL: '', PRO_MINER_URL: NOWHERE, PRO_TEAM_ASSIST: '0', PRO_MCP_HUB_URL: NOWHERE, PRO_MEMENTO_URL: NOWHERE } })
  const W = await FX.world({ admin: '백도현' }), me = W.admin
  const SEO = await S.person(`pro-rt-${slug}-a@uengine.org`, '정하윤'); await S.join(SEO); await S.api(SEO.token, '/me/lang', { method: 'PUT', body: { lang: 'ko' } }).catch(() => {}); W.made.users.push(SEO.id)
  await S.q('update users set is_admin=true where id=$1', [SEO.id])
  const task = (key, more = '') => ({ key, role: '총무', n: 9, definition_md: `---\nrole: 총무\n${more}---\n${key}(가상)` })
  await S.graph.seed({ tasks: [task(A, 'outputs:\n  - name: 요청 기록\n'), task(B)], processes: Object.entries(NAMES).map(([key, name]) => ({ key, name, tasks: [A, B], entries: [A], status: 'suggested', cases: 9 })), next: [{ from: A, to: B, p: 1, n: 9 }, { from: B, to: '__end__', p: 1, n: 9 }], roles: [] })
  // (server/lib/ontology/run.js actId · lib/sor/sources.js outputKey: the same keys, without loading the map here)
  const { outputKey } = await import(at('server/lib/sor/sources.js')), { actId } = await import(at('server/lib/ontology/run.js')), SOR = await import(at('server/lib/sor/index.js')), OB = await import(at('server/lib/sor/outbox.js')), PV = await import(at('server/lib/sor/provision.js'))
  const FIELD = outputKey({ name: '요청 기록' }), J = JSON.stringify, first = actId(A)
  const ran = async (bundle, { subject = '', body, out, next = null, ago }) => {
    const inst = `onto-map.${crypto.randomUUID()}`
    await S.q(`insert into bpm_proc_inst (proc_inst_id, proc_inst_name, tenant_id, status, participants, start_date, updated_at) values ($1,$2,$3,'RUNNING',$4,now(),now())`, [inst, subject || body, TENANT, [SEO.id]])
    await S.q(`insert into pro_po_cases (tenant_id, bundle, entry_task, started_by, engine, request, instances, snapshots, trigger, run_mode) values ($1,$2,$3,$4,'map',$5,$6,'{}','{}','hitl')`, [TENANT, bundle, A, SEO.id, { subject, body }, [inst]])
    await W.step(inst, null, first, out, { by: SEO, startedAgo: ago, endedAgo: ago - 0.4, name: A, formId: `onto-map_${first}_form` })
    if (next) await W.step(inst, null, actId(B), next, { by: SEO, startedAgo: ago - 1, endedAgo: ago - 1.4, name: B, formId: `onto-map_${actId(B)}_form` })
  }
  async function link(bundle, label) {
    const conn = await PV.ensureHome(me), t = `t-${bundle.slice(-1)}-${W.stamp}`
    await SOR.apply(me, { ops: [{ op: 'add_table', id: t, label, see: 'team', title: `${t}-s`, columns: [{ id: `${t}-s`, label: '제목', kind: 'text', required: true }, { id: `${t}-b`, label: '요청 내용', kind: 'longtext', required: true }] }] })
    for (const c of [{ subject: '모니터 요청', body: '모니터 두 대', out: { [FIELD]: '모니터 두 대' }, ago: 9 }, { body: '의자 하나', out: { [FIELD]: '의자 하나' }, next: { decision: '승인', decision_reason: '예산 안', result: '창고에 있음' }, ago: 8 }, { body: '책상 셋', out: { result: '책상 셋' }, ago: 7 }, { body: '전등 넷', out: { [FIELD]: '전등 넷' }, ago: 6 }]) await ran(bundle, c)
    const [p] = await S.q(`insert into pro_sor_processes (tenant_id, proc_kind, proc_key, title, binding_version, created_by, lease_by, lease_until, def_checked_at, def_change) values ($1,'map',$2,$3,2,$4,'held',now() + interval '1 day',now(),$5) returning id`, [TENANT, bundle, NAMES[bundle], me.id, { added: [], gone: [{ step: 'intake', key: 'subject' }], retyped: [] }])
    const put = (v, links, steps) => S.q('insert into pro_sor_bindings (process_id, version, links, tables, steps, confirmed_by) values ($1,$2,$3,$4,$5,$6)', [p.id, v, J(links), J({ [t]: { rows: 'case' } }), J(steps), me.id])
    await put(1, [{ step: 'intake', source: 'subject', table: t, column: `${t}-s` }, { step: 'intake', source: 'body', table: t, column: `${t}-b` }], [{ id: 'intake', name: '요청 접수', fields: [] }, { id: first, name: A, fields: [] }])
    await put(2, [{ step: first, source: FIELD, table: t, column: `${t}-b` }], [])
    await S.q(`insert into pro_sor_owners (connection_id, table_id, tenant_id, proc_kind, proc_key) values ($1,$2,$3,'map',$4)`, [conn.id, t, TENANT, bundle])
    await OB.drain(p.id)
    return { id: p.id, t }
  }
  const letGo = (id) => S.q('update pro_sor_processes set lease_by=null, lease_until=null, next_run_at=now() where id=$1', [id])
  const dropped = async (bundle, label) => {
    const x = await link(bundle, label), snap = (await S.api(SEO.token, `/data/processes/${x.id}`))
    const b = snap.body || snap.json || snap
    await S.q('insert into pro_sor_bindings (process_id, version, links, tables, ignored, steps, confirmed_by) select process_id, 3, links, tables, $2, $3, $4 from pro_sor_bindings where process_id=$1 and version=2', [x.id, J([{ step: actId(B), source: 'result' }]), J(b.steps), me.id])
    await S.q('update pro_sor_processes set binding_version=3, def_change=null where id=$1', [x.id]); await letGo(x.id)
    return x
  }
  const saved = async (bundle, label) => {
    const x = await link(bundle, label), SRC = await import(at('server/lib/sor/sources.js')), known = [{ id: first, name: A, role: '총무', formId: `onto-map_${first}_form`, fields: [{ key: FIELD, name: '요청 기록', type: 'text' }] }, { id: actId(B), name: B, role: '총무', formId: `onto-map_${actId(B)}_form`, fields: SRC.fieldsOfStep({ name: B }, null) }]
    await SOR.apply(me, { ops: [{ op: 'add_column', table: x.t, column: { id: `${x.t}-n`, label: '확인한 것', kind: 'longtext' } }] })
    await S.q('insert into pro_sor_bindings (process_id, version, links, tables, steps, confirmed_by) select process_id, 3, links || $2::jsonb, tables, $3, $4 from pro_sor_bindings where process_id=$1 and version=2', [x.id, J([{ step: actId(B), source: 'result', table: x.t, column: `${x.t}-n` }]), J(known), me.id])
    await S.q('update pro_sor_processes set binding_version=3, def_change=null where id=$1', [x.id]); await OB.drain(x.id)
    return x
  }
  const stop = async () => {
    fs.mkdirSync(at('e2e/reports'), { recursive: true }); fs.writeFileSync(at(`e2e/reports/bff-${TENANT}.log`), S.logs.join(''))
    await S.q('delete from bpm_proc_inst where tenant_id=$1', [TENANT]).catch(() => {}); await W.clean(); await S.q('delete from auth.users where id::text=$1', [SEO.id]).catch(() => {}); await S.stop(); fs.rmSync(DIR, { recursive: true, force: true })
  }
  return { S, SEO, stuck: link, dropped, saved, letGo, stop }
}
