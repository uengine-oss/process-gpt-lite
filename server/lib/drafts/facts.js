// 초안을 쓰는 데 드는 사실 — 이 건에서 이미 낸 단계들의 항목과 값(정의가 적은 이름 · key 그대로), 비어 있는 항목도 빈 채로 (change company-process-examples D5).
// 발표자료(deck.js)와 영상(video.js)이 함께 쓴다. 값의 뜻은 읽지 않는다: 이름은 정의의 것, 없는 값은 「[확인 필요]」.
import { config } from '../../config.js'
import { q } from '../supa.js'
import { L, isEn } from '../lang.js'
import { stepFields } from '../stepUi/fields.js'
import { fileOf, knownFormat } from '../boards/deliverable.js'
import { DECISION, DECISION_WHY } from '../stepUi/ways.js'
import { readOutput } from '../sor/sources.js'

export const unknown = () => L('[확인 필요]', '[to confirm]')
const T = () => config.tenantId
export function shown(field, v) {
  if (v === undefined || v === null || v === '' || (Array.isArray(v) && !v.length)) return ''
  const say = (x) => field.options?.find((o) => o.value === String(x))?.label ?? x
  if (Array.isArray(v)) return v.map(say).join(' · ')
  if (typeof v === 'object') return fileOf(v)?.name || (typeof v.name === 'string' ? v.name.trim() : '') // (a row picked from a company table: {id, name})
  if (field.type === 'number' && Number.isFinite(Number(v))) return Number(v).toLocaleString(isEn() ? 'en-US' : 'ko-KR')
  return String(say(v)).trim()
}
// todo: the work item's row → {name (the case's), steps: [{id, name, role, at, items: [{key, label, value: '' when nothing was written, raw}]}]} — the latest
// time of each step, in the order they were done; the step's own file and its decision are left out
export async function factsOf(todo) {
  const rows = await q(`select t.id::text as id, t.activity_id, t.activity_name, t.output, t.end_date, t.updated_at, s.act from todolist t left join pro_case_steps s on s.todo_id::text = t.id::text
                        where t.proc_inst_id=$1 and t.tenant_id=$2 and t.status::text in ('DONE','SUBMITTED') and t.id::text <> $3 order by coalesce(t.end_date, t.updated_at), t.updated_at`, [todo.proc_inst_id, T(), String(todo.id)])
  const [inst] = await q('select proc_inst_name from bpm_proc_inst where proc_inst_id=$1 and tenant_id=$2', [todo.proc_inst_id, T()])
  const [def] = await q(`select definition->'activities' as acts from proc_def where id=$1 and tenant_id=$2`, [todo.proc_def_id, T()])
  const acts = new Map((Array.isArray(def?.acts) ? def.acts : []).map((a) => [String(a.id), a])), named = (a) => String(a?.tool || '').replace(/^formHandler:/, '')
  // (the form its definition names — an earlier version gone back to has forms of its own, lib/packages/install.js — else the one of the step; what was handed in says which)
  const forms = await q('select id, proc_def_id, activity_id, fields_json from form_def where tenant_id=$2 and (proc_def_id=$1 or id = any($3))', [todo.proc_def_id, T(), [...acts.values()].map(named).filter(Boolean)])
  const formOf = (r) => { const its = [forms.find((f) => f.id === named(acts.get(String(r.activity_id)))), forms.find((f) => f.proc_def_id === todo.proc_def_id && f.activity_id === r.activity_id)].filter(Boolean); return its.find((f) => r.output && typeof r.output === 'object' && Object.hasOwn(r.output, f.id)) || its[0] || null }
  const latest = new Map()
  for (const r of rows) { latest.delete(r.activity_id); latest.set(r.activity_id, r) }
  return { name: inst?.proc_inst_name || '', steps: [...latest.values()].map((r) => {
    const f = formOf(r), form = f ? { id: f.id, fields: f.fields_json || [] } : null
    const { values } = readOutput(r.output, f?.id)
    // (a form of the one free field 「result」 and the decision is no form — a map process running as its snapshot: what its definition lists is what the step
    //  left, the same rule as the screen's, stepUi/index.js)
    const drawn = form?.fields.some((x) => !['result', DECISION, DECISION_WHY].includes(x.key)) ? form : null
    const items = stepFields({ form: drawn, outputs: r.act?.outputs || acts.get(String(r.activity_id))?.outputs || [], isFile: knownFormat }).filter((x) => x.type !== 'file' && ![DECISION, DECISION_WHY].includes(x.key)).map((x) => ({ key: x.key, label: x.name, value: shown(x, values[x.key]), raw: values[x.key] }))
    return { id: r.activity_id, name: r.activity_name, role: r.act?.role || '', at: r.end_date || r.updated_at, items }
  }) }
}
// the value of a key the case's steps kept (the latest one that has it)
export const valueOf = (facts, key) => { for (const s of [...facts.steps].reverse()) { const i = s.items.find((x) => x.key === key && x.value); if (i) return i.raw } return null }
