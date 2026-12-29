// 회사 자료 — 정의가 적은 칸과 끝난 단계의 값을 읽는 곳(change process-system-of-record, 계약 I1 · I2 · I6).
//   I2 단계의 항목 목록   양식 칸(key · text · type · items) 또는 activity.outputs[{key, name, type, format, options}]. key 없는 남길 것은
//                        o_ + sha1(name) 앞 8자 — 뜻을 읽지 않고, 같은 이름이면 늘 같은 key
//   I1 끝난 단계의 값     todolist.output[<formId>] = {<key>: 값, result, extra?, <파일 key>: {url, name}, a2ui: {event, button, way: {kind, toId, toName}, at}}
//                        없는 칸은 없는 대로 둔다(옛 건 · Process GPT 본판에서 낸 건)
//   칸이 없는 단계      화면이 받는 글 하나(result)가 그 단계의 칸이다. 글도 값이므로 쌓는다(change start-fills-first-step)
// 이름의 뜻으로 고르지 않는다. 종류(type)와 key 만 본다.
import crypto from 'node:crypto'
import { config } from '../../config.js'
import { q } from '../supa.js'
import { notCancelledSql } from '../enums.js'
import { L } from './say.js'
import { RESERVED as SCREEN_WORDS } from '../stepUi/catalogInfo.js'

const T = () => config.tenantId
const err = (status, message, code) => Object.assign(new Error(message), { status, code })
const sha1 = (s) => crypto.createHash('sha1').update(String(s)).digest('hex')

// what a step writes beside its items (the composed text, an agent's title and summary, checks, the way chosen at a fork — ontology/decision.js): an item only when the definition names it
// (the words of the engine itself, and of a step it skipped — ontology/steprule.js: no field of the step, so there is no place to ask for)
export const SKIPPED = new Set(['skipped', 'reason', 'by', 'at']), ENGINE_WORDS = ['decision', 'decision_reason', ...SKIPPED]
export const PLAIN_WORDS = new Set(['result', 'summary', 'title', 'checkpoints', 'mail', 'assumptions', 'checkpointCheck', 'doneCheck', 'doneChecked', 'decision', 'decision_reason'])
// the pressed button, the model's own fields, the ticks: never items
const NOT_ITEMS = new Set(['extra', 'a2ui', 'checkpointsChecked', 'lite_cancelled'])
// the words a screen may not bind
const RESERVED = new Set([...SCREEN_WORDS, 'extra'])
const KEY = /^[A-Za-z][A-Za-z0-9_]{0,47}$/
// the same rule as the step's screen (lib/stepUi/fields.js): a key that can be bound is kept, else one made from the name
export const outputKey = (o) => { const k = String(o?.key || '').trim(); return KEY.test(k) && !RESERVED.has(k) ? k : `o_${sha1(String(o?.name || '').trim() || k).slice(0, 8)}` }

// a format that is a kind of file: the item is the file itself
const FILES = new Set(['docx', 'xlsx', 'pptx', 'hwpx', 'hwp', 'pdf', 'zip', 'csv', 'txt', 'md', 'dwg', 'svg', 'png', 'jpg', 'jpeg', 'gif', 'webp', 'mp4', 'mov', 'webm', 'mp3', 'wav', 'm4a', 'html'])
const isFile = (format) => FILES.has(String(format || '').toLowerCase().replace(/^\./, ''))
// a form field's (or an output's) type as the record keeps it
const TYPE = {
  text: 'text', textarea: 'longtext', 'textarea-field': 'longtext', report: 'longtext', 'report-field': 'longtext', longtext: 'longtext', number: 'number', date: 'date', 'datetime-local': 'datetime',
  select: 'choice', radio: 'choice', choice: 'choice', multiselect: 'multi', checkbox: 'checkbox', boolean: 'checkbox', file: 'file', email: 'email', tel: 'phone', phone: 'phone',
  ref: 'ref', reference: 'ref', integer: 'number', float: 'number', currency: 'money', amount: 'money', money: 'money', datetime: 'datetime', enum: 'choice', multi: 'multi', bool: 'checkbox', markdown: 'longtext',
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
// a reference (계약 I6): type 'ref' + table = the id of the table its rows are picked from. Its value is {id, name}
function fieldOf({ key, name, type, options, format, table }) {
  const opts = optionsOf(options)
  const kind = String(type || '').trim().toLowerCase()
  let t = TYPE[kind] || TYPE[kind.replace(/-field$/, '')] || (isFile(format) ? 'file' : opts.length ? 'choice' : 'text')
  if (t === 'checkbox' && opts.length) t = 'choice'
  if (['choice', 'multi'].includes(t) && !opts.length) t = 'text'
  if (t === 'ref' && !table) t = 'text'
  return { key, name: String(name || '').trim() || String(key), type: t, ...(['choice', 'multi'].includes(t) ? { options: opts } : {}), ...(t === 'ref' ? { table: String(table) } : {}), ...(format ? { format: String(format) } : {}) }
}
const formIdOf = (a) => (String(a?.tool || '').startsWith('formHandler:') ? a.tool.slice('formHandler:'.length) : null)

// a definition the company's process map made for the cases it runs (lib/ontology/run.js contractOf): never what data is kept for (snapshots.js)
export const isSnapshot = (kind, key) => kind === 'def' && String(key || '').toLowerCase().startsWith('onto_')
// the case's own name, as a source of its first step: a table of written texts needs something its rows can be told apart by
export const CASE = '$case'
// one step's fields: its form's, else the outputs its definition names, else the one text the step hands in
export function fieldsOfStep(act, form) {
  const seen = new Set()
  const take = (list) => list.filter((f) => f.key && !seen.has(f.key) && seen.add(f.key))
  const own = take((form?.fields || []).filter((f) => f?.key).map((f) => fieldOf({ key: f.key, name: f.text, type: f.type, options: f.items, table: f.table })))
  // (a form of the one free field 「result」 is no form: the outputs name what the step leaves)
  if (own.some((f) => f.key !== 'result')) return own
  seen.clear()
  const listed = take((Array.isArray(act?.outputs) ? act.outputs : []).filter((o) => o && typeof o === 'object' && !Array.isArray(o) && (String(o.name || '').trim() || String(o.key || '').trim())).map((o) => fieldOf({ key: outputKey(o), name: String(o.name || '').trim() || String(o.key).trim(), type: o.type, options: o.options || o.items, format: o.format, table: o.table })))
  if (listed.length) return listed
  return own.length ? own : [{ key: 'result', name: act?.name ? L(`${act.name} 결과`, `${act.name} result`) : L('결과', 'Result'), type: 'longtext' }]
}

// the first step's fields with the case's name beside them. A step that hands in one text needs it (its rows are told apart by nothing else); one with
// fields of its own may use it (optional: nothing asks where it goes, and it is no change of the definition)
export function withCase(fields, first) {
  if (!first || !fields.length || fields.some((f) => f.key === CASE)) return fields
  const it = { key: CASE, name: L('건 이름', 'Case name'), type: 'text' }
  return fields.length === 1 && fields[0].key === 'result' ? [it, ...fields] : [...fields, { ...it, optional: true }]
}
export const asked = (steps) => steps.map((s) => ({ ...s, fields: s.fields.filter((f) => !f.optional) }))
// the steps of a process with their fields, as its definition says now: [{id, name, role, formId, fields}]
export async function stepsOf(kind, key, deps = {}) {
  // (a package being installed: its steps are known before its process is there for anybody — lib/packages/install.js)
  if (deps.steps) return deps.steps
  if (kind === 'map') {
    const MB = deps.mapBoard || await import('../boards/mapBoard.js')
    const { taskDefinition } = await import('../ontology/taskdef.js')
    const { view, walks, actId } = await MB.mapDefinition(key)
    const ids = [...new Set(walks.flat())], first = new Set(walks.map((w) => w[0]))
    const steps = []
    for (const k of ids) {
      const t = view.tasks.get(k)
      if (!t) continue
      const d = await taskDefinition(t.key, t)
      steps.push({ id: actId(t.key), name: t.key, role: t.role || '', formId: `onto-map_${actId(t.key)}_form`, fields: withCase(fieldsOfStep({ ...d, name: t.key }, null), first.has(k)) })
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
    steps.push({ id: String(s.id), name: s.name, role: s.role || '', formId, fields: withCase(fieldsOfStep({ ...a, name: s.name }, formId ? await P.getForm(formId) : null), !steps.length) })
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

// ---------- what changed since it was read last ----------
// The finished steps not read yet, or read before they changed. Only DONE, never SUBMITTED, never a cancelled one, never the snapshot's own
// 「요청 접수」. deep: the output's fingerprint is compared too, for a database whose updated_at does not move by itself.
export async function changedSteps(c, p, { limit, deep = false }) {
  const map = p.proc_kind === 'map'
  const cols = `t.id::text as todo_id, t.proc_inst_id, t.activity_id, t.activity_name, t.user_id, t.output, t.start_date, t.end_date, t.updated_at, t.updated_at::text as src_text, s.src_at::text as had_src, md5(t.output::text) as fp, s.rev as had_rev, s.fp as had_fp, s.version as had_version, s.tables as had_tables, s.state as had_state`
  const last = `left join lateral (select o.rev, o.fp, o.src_at, o.version, o.tables, o.state, case when o.state in ('held', 'wait') then md5(o.payload->'values'->>'$case') else o.payload->>'named' end as named from pro_sor_outbox o where o.process_id = $3 and o.todo_id = t.id order by o.rev desc limit 1) s on true`
  // (the name a case was sent by is not the last one: it is named from its first step's words a moment after that step ends — instanceName.js)
  const renamed = (name) => `(s.named is not null and s.named <> md5(${name}))`
  const moved = (name) => `(coalesce(${renamed(name)}, false) or s.rev is null or s.src_at is distinct from t.updated_at or s.version <> $4${deep ? ' or s.fp is distinct from md5(t.output::text)' : ''})`
  const since = `($5::timestamptz is null or coalesce(t.end_date at time zone 'Asia/Seoul', t.updated_at) >= $5 or s.rev is not null)`
  // (said once: two conditions on the status make the planner expect almost nothing, and a large table is then joined row by row)
  const done = `t.tenant_id = $1 and t.status::text = 'DONE' and t.output is not null and ${notCancelledSql('t.')}`
  const order = 'order by t.end_date nulls last, t.id limit $6'
  if (map) {
    return (await c.query(`with k as materialized (select p.id::text as case_id, u.inst, coalesce(nullif(p.request->>'subject', ''), (select i.proc_inst_name from bpm_proc_inst i where i.proc_inst_id = p.instances[1] limit 1)) as case_name, p.request
        from pro_po_cases p cross join lateral unnest(p.instances) u(inst) where p.tenant_id = $1 and p.bundle = $2)
      select ${cols}, k.case_id, k.case_name, k.request from k join todolist t on t.proc_inst_id = k.inst ${last} where ${done} and coalesce(t.activity_id,'') <> 'intake' and ${moved('k.case_name')} and ${since} ${order}`,
    [p.tenant_id, p.proc_key, p.id, p.binding_version, p.since, limit])).rows
  }
  return (await c.query(`select ${cols}, t.proc_inst_id as case_id, (select i.proc_inst_name from bpm_proc_inst i where i.proc_inst_id = t.proc_inst_id limit 1) as case_name from todolist t ${last} where ${done} and t.proc_def_id = any($2) and ${moved('(select i.proc_inst_name from bpm_proc_inst i where i.proc_inst_id = t.proc_inst_id limit 1)')} and ${since} ${order}`,
    [p.tenant_id, [...new Set([p.proc_key, p.proc_key.toLowerCase()])], p.id, p.binding_version, p.since, limit])).rows
}
