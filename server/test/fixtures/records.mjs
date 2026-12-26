// 업무 원장 시험의 회사와 프로세스(모두 지어낸 것 — 가나정밀). 실제 DB(로컬 Supabase)에 이 시험만의 테넌트를 만들고, 끝나면 만든 것만 지운다.
import crypto from 'node:crypto'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'

export const TENANT = process.env.PRO_TENANT_ID?.startsWith('rec-test-') ? process.env.PRO_TENANT_ID : `rec-test-${crypto.randomBytes(3).toString('hex')}`
export async function env(more = {}) {
  delete process.env.PRO_TENANT_FROM_HEADER
  const root = process.env.PRO_FOLDERS_ROOT && process.env.PRO_TENANT_ID === TENANT ? process.env.PRO_FOLDERS_ROOT : await fs.mkdtemp(path.join(os.tmpdir(), 'rec-folders-'))
  Object.assign(process.env, { DOTENV_CONFIG_QUIET: 'true', PRO_BACKGROUND: '0', PRO_TENANT_ID: TENANT, PRO_TENANT_HOSTS: '', PRO_ONTOLOGY_BOLT_URL: '', PRO_JUDGE_URL: '', PRO_LLM_BASE_URL: 'http://127.0.0.1:9/v1', PRO_LLM_API_KEY: 'test', PRO_LLM_KEYS: 'off', PRO_LLM_MODEL: 'fake', PRO_LLM_FAST_MODEL: 'fake', PRO_FOLDERS_ROOT: root, ...more })
  return root
}

// 영업 기회 처리(가상): 접수 → 견적 → 수주 확인
export const FORMS = {
  intake: [{ key: 'company', text: '고객사', type: 'text' }, { key: 'contact', text: '담당자 연락처', type: 'tel' }, { key: 'channel', text: '들어온 길', type: 'select', items: [{ web: '홈페이지' }, { ref: '소개' }, { fair: '전시회' }] }, { key: 'due', text: '납기 희망일', type: 'date' }],
  quote: [{ key: 'company', text: '고객사', type: 'text' }, { key: 'amount', text: '견적 금액', type: 'number' }, { key: 'chance', text: '수주 확률', type: 'number' }, { key: 'file', text: '견적서', type: 'file' }],
  close: [{ key: 'amount', text: '최종 금액', type: 'number' }, { key: 'memo', text: '메모', type: 'textarea' }],
}
export const STEPS = [['intake', '접수', '영업'], ['quote', '견적', '영업'], ['close', '수주 확인', '영업']]
export const MAPPING = {
  objects: [
    { type: 'deal', label: '영업기회', icon: '💼', per: 'case', identity: [], title: 'due', fields: [
      { key: 'channel', label: '들어온 길', type: 'choice', choices: ['홈페이지', '소개', '전시회'], sensitive: false }, { key: 'due', label: '납기', type: 'date', sensitive: false },
      { key: 'amount', label: '금액', type: 'number', sensitive: false }, { key: 'chance', label: '확률', type: 'number', sensitive: false }, { key: 'file', label: '견적서', type: 'file', sensitive: false }, { key: 'memo', label: '메모', type: 'longtext', sensitive: true }] },
    { type: 'customer', label: '고객사', icon: '🏢', per: 'shared', identity: ['name'], title: 'name', fields: [{ key: 'name', label: '이름', type: 'text', sensitive: false }, { key: 'contact', label: '연락처', type: 'phone', sensitive: true }] },
  ],
  links: [
    { step: 'intake', source: 'company', object: 'customer', field: 'name' }, { step: 'intake', source: 'contact', object: 'customer', field: 'contact' }, { step: 'intake', source: 'channel', object: 'deal', field: 'channel' }, { step: 'intake', source: 'due', object: 'deal', field: 'due' },
    { step: 'quote', source: 'company', object: 'customer', field: 'name' }, { step: 'quote', source: 'amount', object: 'deal', field: 'amount' }, { step: 'quote', source: 'chance', object: 'deal', field: 'chance' }, { step: 'quote', source: 'file', object: 'deal', field: 'file' },
    { step: 'close', source: 'amount', object: 'deal', field: 'amount' }, { step: 'close', source: 'memo', object: 'deal', field: 'memo' },
  ],
  ignored: [],
  stats: [{ kind: 'sum', object: 'deal', field: 'amount' }, { kind: 'sum', object: 'deal', field: 'amount', weight: 'chance' }, { kind: 'count', object: 'deal', by: 'channel' }, { kind: 'by_period', object: 'deal', field: 'due' }, { kind: 'repeat', step: 'quote' }],
}

export async function world({ admin = '한서윤' } = {}) {
  const { q, pool } = await import('../../lib/supa.js')
  const stamp = crypto.randomBytes(3).toString('hex')
  const made = { users: [], defs: [], insts: [], cases: [] }
  await q('insert into tenants (id) values ($1) on conflict (id) do nothing', [TENANT])
  const W = { q, pool, TENANT, made, stamp }
  W.person = async (name, key, { isAdmin = false, member = true } = {}) => {
    const id = crypto.randomUUID(), email = `rec-${key}-${stamp}@example.test`
    await q('insert into users (id, email, username, tenant_id, is_agent, is_admin) values ($1,$2,$3,$4,false,$5)', [id, email, name, TENANT, isAdmin])
    await q('insert into pro_profile (user_id, name, email) values ($1,$2,$3)', [id, name, email])
    if (member) await q('insert into pro_team_members (tenant_id, user_id, added_by) values ($1,$2,$2) on conflict do nothing', [TENANT, id])
    made.users.push(id)
    return { id, name, email }
  }
  W.define = async ({ id = `rec_sales_${stamp}`, name = '영업 기회 처리(가상)', owner = null, forms = FORMS, steps = STEPS } = {}) => {
    const definition = { processDefinitionId: id, processDefinitionName: name, roles: [{ name: '영업' }], activities: steps.map(([k, n, role]) => ({ id: k, name: n, type: 'userTask', role, tool: `formHandler:${id}_${k}_form` })), sequences: steps.slice(1).map((s, i) => ({ id: `s${i}`, source: steps[i][0], target: s[0] })), events: [], gateways: [] }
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
    [id, TENANT, by?.id || null, by?.name || null, inst, def, step, name || STEPS.find((s) => s[0] === step)?.[1] || step, status, startedAgo * 3600, endedAgo * 3600, out ? JSON.stringify(out) : null, agent ? 'COMPLETE' : null])
    return id
  }
  W.close = (inst, { hoursAgo = 0, cancelled = false } = {}) => q(`update bpm_proc_inst set status=case when $3 then status else 'COMPLETED' end, is_deleted=$3, end_date=(now() at time zone 'Asia/Seoul') - make_interval(mins => $2), updated_at=now() where proc_inst_id=$1`, [inst, Math.round(hoursAgo * 60), cancelled])
  W.admin = await W.person(admin, 'admin', { isAdmin: true })
  W.clean = async () => {
    const recs = await q('select id from pro_records where tenant_id=$1', [TENANT]).catch(() => [])
    const apps = await q('select a.id from pro_panel_apps a where record_id = any($1::uuid[])', [recs.map((r) => r.id)]).catch(() => [])
    for (const a of apps) { const t = `app_${a.id.replace(/-/g, '').slice(0, 16)}`; await q(`drop view if exists panel_data."${t}_v"`).catch(() => {}); await q(`drop table if exists panel_data."${t}"`).catch(() => {}) }
    await q('delete from pro_panel_apps where id = any($1::uuid[])', [apps.map((a) => a.id)]).catch(() => {})
    await q('delete from pro_records where tenant_id=$1', [TENANT]).catch(() => {})
    await q('delete from pro_record_packs where tenant_id=$1', [TENANT]).catch(() => {})
    const insts = [...made.insts, ...(await q('select unnest(instances) as i from pro_po_cases where tenant_id=$1', [TENANT]).catch(() => [])).map((r) => r.i)]
    await q(`delete from notifications where url in (select '/todolist/' || id::text from todolist where proc_inst_id = any($1))`, [insts]).catch(() => {})
    await q('delete from todolist where tenant_id=$1', [TENANT]).catch(() => {})
    await q('delete from bpm_proc_inst where proc_inst_id = any($1)', [insts]).catch(() => {})
    for (const t of ['pro_po_cases', 'form_def', 'proc_def', 'notifications', 'pro_team_members']) await q(`delete from ${t} where tenant_id=$1`, [TENANT]).catch(() => {})
    await q('delete from pro_folders where tenant_id=$1', [TENANT]).catch(() => {})
    for (const u of made.users) { await q('delete from pro_profile where user_id=$1', [u]).catch(() => {}); await q('delete from users where id=$1', [u]).catch(() => {}) }
    await q('delete from tenants where id=$1', [TENANT]).catch(() => {})
    if (process.env.PRO_FOLDERS_ROOT?.includes('rec-folders-')) await fs.rm(process.env.PRO_FOLDERS_ROOT, { recursive: true, force: true })
  }
  return W
}
export const clone = (x) => JSON.parse(JSON.stringify(x))
