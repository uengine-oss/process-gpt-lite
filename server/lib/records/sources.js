// 업무 원장 — 정의가 적은 항목과 끝난 단계의 값을 읽는 곳(change process-system-of-record, design.md R3 · 계약 I1 · I2).
//   I2 단계의 항목 목록   양식 칸(key · text · type · items) 또는 activity.outputs[{key, name, type, format, options}]. key 없는 남길 것은
//                        o_ + sha1(name) 앞 8자 — 뜻을 읽지 않고, 같은 이름이면 늘 같은 key
//   I1 끝난 단계의 값     todolist.output[<formId>] = {<key>: 값, result, extra?, <파일 key>: {url, name}, a2ui: {event, button, way: {kind, toId, toName}, at}}
//                        없는 칸은 없는 대로 둔다(옛 건 · Process GPT 본판에서 낸 건)
// 이름의 뜻으로 고르지 않는다. 종류(type)와 key 만 본다.
import crypto from 'node:crypto'
import { config } from '../../config.js'
import { q } from '../supa.js'
import { notCancelledSql } from '../enums.js'
import { L } from '../lang.js'

const T = () => config.tenantId
const err = (status, message, code) => Object.assign(new Error(message), { status, code })
const sha1 = (s) => crypto.createHash('sha1').update(String(s)).digest('hex')

// what a step writes beside its items (the composed text, an agent's title and summary, checks): an item only when the definition names it
export const PLAIN_WORDS = new Set(['result', 'summary', 'title', 'checkpoints', 'mail', 'assumptions', 'checkpointCheck', 'doneCheck', 'doneChecked'])
// the pressed button, the model's own fields, the ticks: never items
const NOT_ITEMS = new Set(['extra', 'a2ui', 'checkpointsChecked', 'lite_cancelled'])
// the words a screen may not bind (the same list as lib/stepUi/catalogInfo.js RESERVED)
const RESERVED = new Set([...PLAIN_WORDS, 'extra', 'a2ui', 'checkpointsChecked'])
const KEY = /^[A-Za-z][A-Za-z0-9_]{0,47}$/
// the same rule as the step's screen (lib/stepUi/fields.js): a key that can be bound is kept, else one made from the name
export const outputKey = (o) => { const k = String(o?.key || '').trim(); return KEY.test(k) && !RESERVED.has(k) ? k : `o_${sha1(String(o?.name || '').trim() || k).slice(0, 8)}` }

// a format that is a kind of file: the item is the file itself
const FILES = new Set(['docx', 'xlsx', 'pptx', 'hwpx', 'hwp', 'pdf', 'zip', 'csv', 'txt', 'md', 'dwg', 'svg', 'png', 'jpg', 'jpeg', 'gif', 'webp', 'mp4', 'mov', 'webm', 'mp3', 'wav', 'm4a', 'html'])
const isFile = (format) => FILES.has(String(format || '').toLowerCase().replace(/^\./, ''))
// a form field's (or an output's) type as the record keeps it
const TYPE = {
  text: 'text', textarea: 'longtext', 'textarea-field': 'longtext', report: 'longtext', 'report-field': 'longtext', longtext: 'longtext', number: 'number', date: 'date', 'datetime-local': 'date',
  select: 'choice', radio: 'choice', choice: 'choice', multiselect: 'choice', checkbox: 'checkbox', boolean: 'checkbox', file: 'file', email: 'email', tel: 'phone', phone: 'phone',
  integer: 'number', float: 'number', currency: 'number', amount: 'number', datetime: 'date', enum: 'choice', multi: 'choice', bool: 'checkbox', markdown: 'longtext',
}
// [{"yes":"승인"}] · ["승인"] · [{value,label}] → [{value, label}]
export function optionsOf(items) {
  const out = []
  for (const x of Array.isArray(items) ? items : []) {
    if (x == null) continue
    if (typeof x !== 'object') { out.push({ value: String(x), label: String(x) }); continue }
    if ('value' in x || 'key' in x) { const v = x.value ?? x.key; out.push({ value: String(v), label: String(x.label ?? x.text ?? v) }); continue }
    for (const [value, label] of Object.entries(x)) out.push({ value, label: String(label) })
  }
  return out.filter((o) => o.label.trim())
}
function fieldOf({ key, name, type, options, format }) {
  const opts = optionsOf(options)
  const kind = String(type || '').trim().toLowerCase()
  let t = TYPE[kind] || TYPE[kind.replace(/-field$/, '')] || (isFile(format) ? 'file' : opts.length ? 'choice' : 'text')
  if (t === 'checkbox' && opts.length) t = 'choice'
  if (t === 'choice' && !opts.length) t = 'text'
  return { key, name: String(name || '').trim() || String(key), type: t, ...(t === 'choice' ? { options: opts } : {}), ...(format ? { format: String(format) } : {}) }
}
const formIdOf = (a) => (String(a?.tool || '').startsWith('formHandler:') ? a.tool.slice('formHandler:'.length) : null)

// one step's fields: its form's, else the outputs its definition names
export function fieldsOfStep(act, form) {
  const seen = new Set()
  const take = (list) => list.filter((f) => f.key && !seen.has(f.key) && seen.add(f.key))
  const own = take((form?.fields || []).filter((f) => f?.key).map((f) => fieldOf({ key: f.key, name: f.text, type: f.type, options: f.items })))
  // (a form of the one free field 「result」 is no form: the outputs name what the step leaves)
  if (own.some((f) => f.key !== 'result')) return own
  seen.clear()
  return take((Array.isArray(act?.outputs) ? act.outputs : []).filter((o) => o && typeof o === 'object' && !Array.isArray(o) && (String(o.name || '').trim() || String(o.key || '').trim())).map((o) => fieldOf({ key: outputKey(o), name: String(o.name || '').trim() || String(o.key).trim(), type: o.type, options: o.options || o.items, format: o.format })))
}

// the steps of a process with their fields, as its definition says now: [{id, name, role, formId, fields}]
export async function stepsOf(kind, key, deps = {}) {
  if (kind === 'map') {
    const MB = deps.mapBoard || await import('../boards/mapBoard.js')
    const { taskDefinition } = await import('../ontology/taskdef.js')
    const { view, walks, actId } = await MB.mapDefinition(key)
    const ids = [...new Set(walks.flat())]
    const steps = []
    for (const k of ids) {
      const t = view.tasks.get(k)
      if (!t) continue
      const d = await taskDefinition(t.key, t)
      steps.push({ id: actId(t.key), name: t.key, role: t.role || '', formId: `onto-map_${actId(t.key)}_form`, fields: fieldsOfStep(d, null) })
    }
    return { name: view.proc.name || key, steps }
  }
  const P = await import('../processes.js')
  const def = await P.getDefinition(key)
  if (!def) throw err(404, L('프로세스를 찾지 못했어요.', 'The process was not found.'), 'not_found')
  const [raw] = await q('select definition from proc_def where id=$1 and tenant_id=$2', [key, T()])
  const acts = new Map((raw?.definition?.activities || []).map((a) => [String(a.id), a]))
  const steps = []
  for (const s of def.steps.filter((x) => ['human', 'agent'].includes(x.kind))) {
    const a = acts.get(String(s.id)) || {}
    const formId = s.formId || formIdOf(a)
    steps.push({ id: String(s.id), name: s.name, role: s.role || '', formId, fields: fieldsOfStep(a, formId ? await P.getForm(formId) : null) })
  }
  return { name: def.name, steps }
}

// ---------- what a finished step says ----------
const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v)

// a work item's output → {values: {key: value}, way: {kind, toId, toName, button, event} | null}
export function readOutput(output, formId) {
  const o = isObj(output) ? output : {}
  let v = formId && isObj(o[formId]) ? o[formId] : null
  if (!v) {
    // an older item keyed by another form's id, or a flat one
    const inner = Object.entries(o).filter(([k, x]) => isObj(x) && !NOT_ITEMS.has(k) && !('url' in x && 'name' in x))
    v = inner.length === 1 && Object.keys(o).every((k) => k === inner[0][0] || NOT_ITEMS.has(k)) ? inner[0][1] : o
  }
  const a = isObj(v.a2ui) ? v.a2ui : null
  const w = isObj(a?.way) ? a.way : null
  const way = w || a?.button || a?.event ? { kind: w?.kind ? String(w.kind) : '', toId: w?.toId ? String(w.toId) : '', toName: w?.toName ? String(w.toName) : '', button: a?.button ? String(a.button).slice(0, 80) : '', event: a?.event ? String(a.event) : '' } : null
  const values = Object.fromEntries(Object.entries(v).filter(([k]) => !NOT_ITEMS.has(k)))
  return { values, way }
}

// ---------- what changed since the record read last ----------
// The cases of the process: → [{case_id, insts, state, started_at, ended_at}] that differ from what the record has.
const CASE_STATE_BPM = `case when coalesce(i.is_deleted,false) then 'cancelled' when i.status::text = 'COMPLETED' then 'done' else 'running' end`
export async function changedCases(c, rec, limit) {
  if (rec.proc_kind === 'map') {
    return (await c.query(`with x as (
        select p.id::text as case_id, p.instances as insts,
          case when coalesce(i.is_deleted,false) then 'cancelled' when p.status = 'ended_early' then 'ended_early' when p.status = 'done' or i.status::text = 'COMPLETED' then 'done' else 'running' end as state,
          p.created_at as started_at, i.end_date as ended_at, coalesce(i.updated_at, p.updated_at) as moved_at
        from pro_po_cases p left join bpm_proc_inst i on i.proc_inst_id = p.instances[cardinality(p.instances)] and i.tenant_id = p.tenant_id
        where p.tenant_id = $1 and p.bundle = $2)
      select x.* from x left join pro_record_cases r on r.record_id = $3 and r.case_id = x.case_id
      where (r.case_id is null or r.rev = 0 or r.state <> x.state or r.insts is distinct from x.insts) and ($4::timestamptz is null or x.started_at >= $4 or r.case_id is not null)
      order by x.started_at, x.case_id limit $5`, [rec.tenant_id, rec.proc_key, rec.id, rec.since, limit])).rows
  }
  return (await c.query(`with x as (
      select i.proc_inst_id as case_id, array[i.proc_inst_id] as insts, ${CASE_STATE_BPM} as state, i.start_date as started_at, i.end_date as ended_at, i.updated_at as moved_at
      from bpm_proc_inst i where i.tenant_id = $1 and i.proc_def_id = any($2))
    select x.* from x left join pro_record_cases r on r.record_id = $3 and r.case_id = x.case_id
    where (r.case_id is null or r.rev = 0 or r.state <> x.state) and ($4::timestamptz is null or x.started_at at time zone 'Asia/Seoul' >= $4 or r.case_id is not null)
    order by x.started_at nulls last, x.case_id limit $5`, [rec.tenant_id, [...new Set([rec.proc_key, rec.proc_key.toLowerCase()])], rec.id, rec.since, limit])).rows
}

// The finished steps the record has not read, or read before they changed. Only DONE, never SUBMITTED, never a cancelled one, never the
// snapshot's own 「요청 접수」. deep: the output's fingerprint is compared too, for a database whose updated_at does not move by itself.
export async function changedSteps(c, rec, { limit, deep = false }) {
  const map = rec.proc_kind === 'map'
  const cases = map
    ? `select p.id::text as case_id, u.inst from pro_po_cases p cross join lateral unnest(p.instances) u(inst) where p.tenant_id = $1 and p.bundle = $2`
    : null
  const cols = `t.id::text as todo_id, t.proc_inst_id, t.activity_id, t.activity_name, t.user_id, t.output, t.start_date, t.end_date, t.updated_at, t.updated_at::text as src_text, t.agent_mode::text as agent_mode, t.agent_orch, md5(t.output::text) as fp,
    s.rev as had_rev, s.fp as had_fp, s.mapping_version as had_version`
  const moved = `(s.todo_id is null or s.src_at is distinct from t.updated_at or s.mapping_version <> $4${deep ? ' or s.fp is distinct from md5(t.output::text)' : ''})`
  const since = `($5::timestamptz is null or coalesce(t.end_date at time zone 'Asia/Seoul', t.updated_at) >= $5 or s.todo_id is not null)`
  // (said once: two conditions on the status make the planner expect almost nothing, and a large table is then joined row by row)
  const done = `t.tenant_id = $1 and t.status::text = 'DONE' and ${notCancelledSql('t.')}`
  if (map) {
    return (await c.query(`with k as materialized (${cases})
      select ${cols}, k.case_id from k join todolist t on t.proc_inst_id = k.inst left join pro_record_sources s on s.record_id = $3 and s.todo_id = t.id
      where ${done} and coalesce(t.activity_id,'') <> 'intake' and ${moved} and ${since} order by t.end_date nulls last, t.id limit $6`,
    [rec.tenant_id, rec.proc_key, rec.id, rec.mapping_version, rec.since, limit])).rows
  }
  return (await c.query(`select ${cols}, t.proc_inst_id as case_id from todolist t left join pro_record_sources s on s.record_id = $3 and s.todo_id = t.id
    where ${done} and t.proc_def_id = any($2) and ${moved} and ${since} order by t.end_date nulls last, t.id limit $6`,
  [rec.tenant_id, [...new Set([rec.proc_key, rec.proc_key.toLowerCase()])], rec.id, rec.mapping_version, rec.since, limit])).rows
}
