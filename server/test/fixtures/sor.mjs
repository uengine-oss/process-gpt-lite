// 회사 자료 시험의 회사와 프로세스(모두 지어낸 것). 이 시험만의 DB 에 이 시험만의 테넌트를 만들고, 끝나면 만든 것만 지운다.
import crypto from 'node:crypto'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'

export const TENANT = process.env.PRO_TENANT_ID?.startsWith('sor-test-') ? process.env.PRO_TENANT_ID : `sor-test-${crypto.randomBytes(3).toString('hex')}`
export async function env(more = {}) {
  delete process.env.PRO_TENANT_FROM_HEADER
  const root = process.env.PRO_FOLDERS_ROOT && process.env.PRO_TENANT_ID === TENANT ? process.env.PRO_FOLDERS_ROOT : await fs.mkdtemp(path.join(os.tmpdir(), 'sor-folders-'))
  Object.assign(process.env, { DOTENV_CONFIG_QUIET: 'true', PRO_BACKGROUND: '0', PRO_TENANT_ID: TENANT, PRO_TENANT_HOSTS: '', PRO_ONTOLOGY_BOLT_URL: '', PRO_JUDGE_URL: '', PRO_LLM_BASE_URL: 'http://127.0.0.1:9/v1', PRO_LLM_API_KEY: 'test', PRO_LLM_KEYS: 'off', PRO_LLM_MODEL: 'fake', PRO_LLM_FAST_MODEL: 'fake', PRO_FOLDERS_ROOT: root, ...more })
  return root
}

// 고객사 등록 · 인시던트 처리 · 영업 기회 처리(모두 가상). 고객은 고객사 등록이 관리하고 나머지 둘은 가리키기만 한다
export const FORMS = {
  register: [{ key: 'name', text: '회사 이름', type: 'text' }, { key: 'grade', text: '등급', type: 'select', items: [{ key: '핵심' }, { normal: '일반' }] }, { key: 'contact', text: '담당자 연락처', type: 'tel' }],
  report: [{ key: 'customer', text: '고객', type: 'text' }, { key: 'title', text: '무슨 일', type: 'text' }, { key: 'level', text: '심각도', type: 'select', items: [{ high: '높음' }, { low: '낮음' }] }],
  fix: [{ key: 'done_at', text: '해결한 날', type: 'date' }, { key: 'cause', text: '원인', type: 'textarea' }],
  lead: [{ key: 'customer', text: '고객', type: 'text' }, { key: 'subject', text: '건명', type: 'text' }],
  quote: [{ key: 'amount', text: '예상 금액', type: 'number' }, { key: 'currency', text: '통화', type: 'select', items: [{ KRW: '원' }, { USD: '달러' }] }],
}
export const FLOWS = {
  customer: { name: '고객사 등록(가상)', steps: [['register', '고객사 등록', '영업']] },
  incident: { name: '인시던트 처리(가상)', steps: [['report', '접수', '운영'], ['fix', '해결', '운영']] },
  sales: { name: '영업 기회 처리(가상)', steps: [['lead', '리드 접수', '영업'], ['quote', '견적', '영업']] },
}
// 꾸러미: 테이블과 열의 id 를 스스로 정한 것 — 예제 프로세스가 가져오는 꼴 그대로다
export const PACKS = {
  customer: {
    ops: [{ op: 'add_table', id: 't-customer', name: 'customers', label: '고객', see: 'team', title: 'c-name', columns: [{ id: 'c-name', name: 'name', label: '이름', kind: 'text', required: true }, { id: 'c-grade', name: 'grade', label: '등급', kind: 'choice', choices: [{ value: 'key', label: '핵심' }, { value: 'normal', label: '일반' }] }, { id: 'c-contact', name: 'contact', label: '연락처', kind: 'phone', sensitive: true }] }],
    links: [{ step: 'register', source: 'name', table: 't-customer', column: 'c-name' }, { step: 'register', source: 'grade', table: 't-customer', column: 'c-grade' }, { step: 'register', source: 'contact', table: 't-customer', column: 'c-contact' }], owns: ['t-customer'], queries: [],
  },
  incident: {
    ops: [{ op: 'add_table', id: 't-incident', name: 'incidents', label: '인시던트', see: 'team', title: 'i-title', columns: [{ id: 'i-customer', name: 'customer_id', label: '고객', ref: 't-customer' }, { id: 'i-title', name: 'title', label: '무슨 일', kind: 'text' }, { id: 'i-level', name: 'level', label: '심각도', kind: 'choice', choices: [{ value: 'high', label: '높음' }, { value: 'low', label: '낮음' }] }, { id: 'i-done', name: 'done_at', label: '해결한 날', kind: 'date' }, { id: 'i-cause', name: 'cause', label: '원인', kind: 'longtext' }] }],
    links: [{ step: 'report', source: 'customer', table: 't-incident', column: 'i-customer' }, { step: 'report', source: 'title', table: 't-incident', column: 'i-title' }, { step: 'report', source: 'level', table: 't-incident', column: 'i-level' }, { step: 'fix', source: 'done_at', table: 't-incident', column: 'i-done' }, { step: 'fix', source: 'cause', table: 't-incident', column: 'i-cause' }], owns: ['t-incident'],
    queries: [{ name: '고객별 인시던트 수', plan: { table: 't-incident', measures: [{ op: 'count' }], group: [{ column: 'i-customer' }] } }],
  },
  sales: {
    ops: [{ op: 'add_table', id: 't-lead', name: 'leads', label: '영업 리드', see: 'team', title: 'l-subject', columns: [{ id: 'l-customer', name: 'customer_id', label: '고객', ref: 't-customer' }, { id: 'l-subject', name: 'subject', label: '건명', kind: 'text' }, { id: 'l-currency', name: 'currency', label: '통화', kind: 'choice', choices: [{ value: 'KRW', label: '원' }, { value: 'USD', label: '달러' }] }, { id: 'l-amount', name: 'amount', label: '예상 금액', kind: 'money', currency_by: 'currency' }] }],
    links: [{ step: 'lead', source: 'customer', table: 't-lead', column: 'l-customer' }, { step: 'lead', source: 'subject', table: 't-lead', column: 'l-subject' }, { step: 'quote', source: 'amount', table: 't-lead', column: 'l-amount' }, { step: 'quote', source: 'currency', table: 't-lead', column: 'l-currency' }], owns: ['t-lead'],
    queries: [{ name: '영업 리드 예상 금액 합계', plan: { table: 't-lead', measures: [{ op: 'sum', column: 'l-amount' }] } }],
  },
}

export async function world({ admin = '한서윤' } = {}) {
  const { q, pool } = await import('../../lib/supa.js')
  const stamp = crypto.randomBytes(3).toString('hex')
  const made = { users: [], defs: [], insts: [], cases: [] }
  await q('insert into tenants (id) values ($1) on conflict (id) do nothing', [TENANT])
  const W = { q, pool, TENANT, made, stamp }
  W.person = async (name, key, { isAdmin = false, member = true } = {}) => {
    const id = crypto.randomUUID(), email = `sor-${key}-${stamp}@example.test`
    await q('insert into users (id, email, username, tenant_id, is_agent, is_admin) values ($1,$2,$3,$4,false,$5)', [id, email, name, TENANT, isAdmin])
    await q('insert into pro_profile (user_id, name, email) values ($1,$2,$3)', [id, name, email])
    if (member) await q('insert into pro_team_members (tenant_id, user_id, added_by) values ($1,$2,$2) on conflict do nothing', [TENANT, id])
    made.users.push(id)
    return { id, name, email }
  }
  W.define = async (flow, { id = `sor_${flow}_${stamp}`, name = FLOWS[flow]?.name, owner = null, forms = FORMS, steps = FLOWS[flow]?.steps } = {}) => {
    const definition = { processDefinitionId: id, processDefinitionName: name, roles: [...new Set(steps.map((x) => x[2]))].map((name) => ({ name })), activities: steps.map(([k, n, role]) => ({ id: k, name: n, type: 'userTask', role, tool: `formHandler:${id}_${k}_form` })), sequences: steps.slice(1).map((s, i) => ({ id: `s${i}`, source: steps[i][0], target: s[0] })), events: [], gateways: [] }
    await q('delete from proc_def where id=$1 and tenant_id=$2', [id, TENANT])
    await q(`insert into proc_def (id, name, definition, bpmn, tenant_id, isdeleted, type, owner) values ($1,$2,$3,'',$4,false,'bpmn',$5)`, [id, name, definition, TENANT, owner])
    for (const [k] of steps) await W.form(id, k, forms[k])
    if (!made.defs.includes(id)) made.defs.push(id)
    return id
  }
  W.form = async (def, step, fields) => {
    const id = `${def}_${step}_form`
    await q('delete from form_def where id=$1 and tenant_id=$2', [id, TENANT])
    await q('insert into form_def (uuid, id, proc_def_id, activity_id, tenant_id, html, fields_json) values (gen_random_uuid(),$1,$2,$3,$4,$5,$6)', [id, def, step, TENANT, '<section></section>', JSON.stringify(fields)])
  }
  // a case, h hours ago; people: its participants
  W.start = async (def, { hoursAgo = 48, people = [], name = '건' } = {}) => {
    const id = `${def}.${crypto.randomUUID()}`
    await q(`insert into bpm_proc_inst (proc_inst_id, proc_inst_name, proc_def_id, tenant_id, status, start_date, participants, current_activity_ids, updated_at) values ($1,$2,$3,$4,'RUNNING',(now() at time zone 'Asia/Seoul') - make_interval(mins => $5),$6,'{}',now())`, [id, name, def, TENANT, Math.round(hoursAgo * 60), people.map((p) => p.id)])
    made.insts.push(id)
    return id
  }
  // a step of a case as the engine leaves it
  W.step = async (inst, def, step, values, { by, status = 'DONE', startedAgo = 5, endedAgo = 4, output, name, formId, agent = false } = {}) => {
    const id = crypto.randomUUID()
    const out = output !== undefined ? output : values ? { [formId || `${def}_${step}_form`]: values } : null
    await q(`insert into todolist (id, tenant_id, user_id, username, proc_inst_id, root_proc_inst_id, proc_def_id, activity_id, activity_name, status, start_date, end_date, output, agent_mode)
             values ($1,$2,$3,$4,$5,$5,$6,$7,$8,$9::todo_status,(now() at time zone 'Asia/Seoul') - make_interval(secs => $10), case when $9::text in ('DONE','SUBMITTED') then (now() at time zone 'Asia/Seoul') - make_interval(secs => $11) end, $12, $13)`,
    [id, TENANT, by?.id || null, by?.name || null, inst, def, step, name || Object.values(FLOWS).flatMap((f) => f.steps).find((s) => s[0] === step)?.[1] || step, status, startedAgo * 3600, endedAgo * 3600, out ? JSON.stringify(out) : null, agent ? 'COMPLETE' : null])
    return id
  }
  // a finished one-step case, and what it left in the company's tables
  W.run = async (def, step, values, { by, people = [by], ...more } = {}) => { const inst = await W.start(def, { people }); await W.step(inst, def, step, values, { by, ...more }); return inst }
  W.close = (inst, { hoursAgo = 0, cancelled = false } = {}) => q(`update bpm_proc_inst set status=case when $3 then status else 'COMPLETED' end, is_deleted=$3, end_date=(now() at time zone 'Asia/Seoul') - make_interval(mins => $2), updated_at=now() where proc_inst_id=$1`, [inst, Math.round(hoursAgo * 60), cancelled])
  W.admin = await W.person(admin, 'admin', { isAdmin: true })
  W.clean = async () => {
    const conns = await q('select * from pro_sor_connections where tenant_id=$1', [TENANT]).catch(() => [])
    for (const c of conns.filter((x) => x.kind === 'inside')) await dropHome(pool, c.schema_name)
    for (const t of ['pro_sor_questions', 'pro_sor_hints', 'pro_sor_issues', 'pro_sor_outbox', 'pro_sor_queries', 'pro_sor_changes', 'pro_sor_packs', 'pro_sor_owners', 'pro_sor_processes', 'pro_sor_connections']) await q(`delete from ${t} where tenant_id=$1`, [TENANT]).catch(() => {})
    const insts = [...made.insts, ...(await q('select unnest(instances) as i from pro_po_cases where tenant_id=$1', [TENANT]).catch(() => [])).map((r) => r.i)]
    await q(`delete from notifications where url in (select '/todolist/' || id::text from todolist where proc_inst_id = any($1))`, [insts]).catch(() => {})
    await q('delete from todolist where tenant_id=$1', [TENANT]).catch(() => {})
    await q('delete from bpm_proc_inst where proc_inst_id = any($1)', [insts]).catch(() => {})
    for (const t of ['pro_po_cases', 'form_def', 'proc_def', 'notifications', 'pro_team_members']) await q(`delete from ${t} where tenant_id=$1`, [TENANT]).catch(() => {})
    await q('delete from pro_folders where tenant_id=$1', [TENANT]).catch(() => {})
    for (const u of made.users) { await q('delete from pro_profile where user_id=$1', [u]).catch(() => {}); await q('delete from users where id=$1', [u]).catch(() => {}) }
    await q('delete from tenants where id=$1', [TENANT]).catch(() => {})
    if (process.env.PRO_FOLDERS_ROOT?.includes('sor-folders-')) await fs.rm(process.env.PRO_FOLDERS_ROOT, { recursive: true, force: true })
  }
  return W
}
export async function dropHome(db, schema) {
  const c = await db.connect(), o = `"${schema}_own"`, a = `"${schema}_app"`
  try { await c.query(`drop schema if exists "${schema}" cascade; drop schema if exists "${schema}_sys" cascade`); await c.query(`do $$ begin if exists (select 1 from pg_roles where rolname='${schema}_own') then execute 'drop owned by ${o}, ${a}'; execute 'drop role ${o}, ${a}'; end if; end $$`) } catch (e) { console.warn('drop', e.message) } finally { c.release() }
}
export const clone = (x) => JSON.parse(JSON.stringify(x))
