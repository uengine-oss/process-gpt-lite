// 고르는 칸(참조) — 다른 테이블의 행을 가리키는 칸은 글로 적지 않고 찾아서 고른다 (change process-board-case-flow D16, 회사 자료와의 계약 I6 —
// change process-system-of-record). 어느 칸이 그런 칸인지는 회사 자료가 말한다(lib/sor refsFor: 정의의 type 'ref', 또는 테이블의 참조 열에 이은 칸).
//   - 그리는 것은 호스트다(화면 FormCard → RefField). 모델이 만든 화면에는 넣지 않는다: 누가 무엇을 볼 수 있는지는 볼 때마다 서버가 정한다.
//   - 값은 {id, name}. 낼 때 서버가 다시 읽는다: 지금 있고 이 사람이 볼 수 있는 행이어야 하고, 이름은 보낸 것이 아니라 테이블의 것이다.
// 회사 자료가 없는 설치(모듈 · 표가 없음)에서는 그런 칸이 하나도 없다 — 정의의 ref 칸은 글 한 칸으로 남는다.
import { q } from '../supa.js'
import { config } from '../../config.js'
import { L } from '../lang.js'

const missing = (e) => e?.code === 'ERR_MODULE_NOT_FOUND' && String(e.message).includes('/lib/sor/')
let given = null
export const useSor = (m) => { given = m } // (tests)
async function sor() {
  if (given) return given
  const at = '../sor/index.js'
  try { return await import(at) } catch (e) { if (missing(e)) return null; throw e }
}
// the process a work item belongs to, as the company's data names it: a case of the map by its process there (run by either engine), else its definition
async function processOf(t) {
  const [c] = await q('select bundle from pro_po_cases where tenant_id=$1 and $2 = any(instances) limit 1', [config.tenantId, t.proc_inst_id]).catch(() => [])
  return c?.bundle ? { kind: 'map', key: c.bundle } : t.proc_def_id ? { kind: 'def', key: t.proc_def_id } : null
}
// → {<key of the field>: {table, label, can, main}} for a process's step; {} when there is none. When the company's data can't be read the step
// still opens (its fields as before) — but what was picked is then not taken unchecked (unchecked)
export async function refsAt(me, at) {
  if (!at?.key || !at.step) return {}
  try { const S = await sor(); return S ? await S.refsFor(me, at) : {} } catch (e) { console.warn('[step-ui] refs', e.message); return Object.defineProperty({}, 'failed', { value: true }) }
}
export async function refsOf(me, t) {
  const p = await processOf(t)
  return p ? refsAt(me, { ...p, step: t.activity_id }) : {}
}
// a field as the host draws it: {key, text, type: 'ref', ref}
export const asField = ({ key, name }, r) => ({ key, text: name, type: 'ref', ref: { table: r.can !== false ? r.table : null, label: r.label, can: r.can !== false, main: r.main || null } })
export const withRefs = (form, refs) => (form?.fields?.some((f) => refs[f.key]) ? { ...form, fields: form.fields.map((f) => (refs[f.key] ? asField({ key: f.key, name: f.text || f.key }, refs[f.key]) : f)) } : form)

// what a step's context is with its picked fields taken out of the screen's own (index.js contextOf): refs: [{key, name, table, …}] · free: the
// definition lists nothing, the model makes the fields · refOnly: everything it lists is picked
export function split(ctx, refs) {
  const names = ctx.mode === 'form' ? (ctx.form?.fields || []).map((f) => ({ key: f.key, name: f.text || f.key })) : ctx.listed
  const mine = names.filter((f) => refs[f.key]).map((f) => ({ key: f.key, name: f.name, ...refs[f.key] })), has = new Set(mine.map((f) => f.key))
  const free = ctx.mode === 'full' && !ctx.listed.length
  if (refs.failed) return { ...ctx, refs: [], refsFailed: true, free, refOnly: false }
  if (!mine.length) return { ...ctx, refs: [], free, refOnly: false }
  if (ctx.mode === 'form') return { ...ctx, refs: mine, free: false, refOnly: false }
  const listed = ctx.listed.filter((f) => !has.has(f.key))
  return { ...ctx, refs: mine, listed, fields: listed, free: false, refOnly: !listed.length }
}
// What was picked, looked at once more → {<key>: {id, name}} for the picked fields that hold something. A name typed instead of a pick is refused:
// which row it means is the person's to say
export async function pickedOf(me, refs, values) {
  const out = {}
  for (const r of refs) {
    const v = values?.[r.key]
    if (v === undefined || v === null || v === '') continue
    const id = typeof v === 'object' ? v.id : null
    if (!id) throw Object.assign(new Error(L(`「${r.name}」은 「${r.label}」에서 찾아 골라 주세요.`, `Pick "${r.name}" from "${r.label}".`)), { status: 422, code: 'reference', field: r.key })
    const S = await sor()
    if (!S) throw notNow()
    out[r.key] = await S.assertPicked(me, r.table, String(id))
  }
  return out
}
// the values as they are handed in: a picked field holds what the server read, or nothing
export async function checked(me, refs, values) {
  if (!refs?.length) return values
  const got = await pickedOf(me, refs, values), out = { ...values }
  for (const r of refs) if (got[r.key]) out[r.key] = got[r.key]; else delete out[r.key]
  return out
}
// a start form (a process begun with its first step's values)
export const startRefs = async (me, def) => (def?.firstActivity || def?.steps ? refsAt(me, { kind: 'def', key: def.id, step: (def.steps || []).find((s) => s.kind === 'human' || s.kind === 'agent')?.id }) : {})
export async function checkedStart(me, def, values) {
  const refs = await startRefs(me, def)
  unchecked(refs.failed, values)
  return checked(me, (def?.startForm?.fields || []).filter((f) => refs[f.key]).map((f) => ({ key: f.key, name: f.text || f.key, ...refs[f.key] })), values)
}
// A start nobody is at (a schedule's, a mail's — engine.js startProcess unattended): there is no one to pick, and the work must not be lost. What the
// values pick is looked at once more like any other; a name written instead, or a pick that isn't there any more, stays as its name — text, never a
// row: the case shows it, a later step's person picks, and the company's data asks about it (「확인할 것」)
export async function unattendedStart(me, def, values) {
  const refs = await startRefs(me, def), out = { ...values }
  if (refs.failed) { for (const [k, v] of Object.entries(out)) if (isPick(v)) out[k] = v.name; return out }
  for (const f of (def?.startForm?.fields || []).filter((x) => refs[x.key])) {
    const v = out[f.key]
    if (!v || typeof v !== 'object') continue
    const got = v.id ? await pickedOf(me, [{ key: f.key, name: f.text || f.key, ...refs[f.key] }], { [f.key]: v }).catch((e) => { if ([403, 404, 422, 503].includes(e.status)) return {}; throw e }) : {}
    if (got[f.key]) out[f.key] = got[f.key]; else if (typeof v.name === 'string' && v.name.trim()) out[f.key] = v.name; else delete out[f.key]
  }
  return out
}
// refs that couldn't be read, and values that hold a pick: handed in again later, never as they came
const isPick = (v) => v && typeof v === 'object' && !Array.isArray(v) && typeof v.id === 'string' && typeof v.name === 'string' && Object.keys(v).length === 2
export function unchecked(failed, values) {
  if (failed && Object.values(values || {}).some(isPick)) throw notNow()
}
const notNow = () => Object.assign(new Error(L('지금은 고른 것을 확인하지 못해요. 잠시 뒤에 다시 내 주세요.', "What was picked can't be checked right now. Hand it in again shortly.")), { status: 503, code: 'reference' })
export const linesOf = (refs, got) => refs.filter((r) => got[r.key]).map((r) => `${r.name}: ${got[r.key].name}`)
