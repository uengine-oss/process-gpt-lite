// 업무 원장 — 따라잡기(design.md R2). 엔진에 훅을 걸지 않는다: 끝난 할 일과 접수표를 견주어 아직 읽지 않은 것을 읽는다.
//   여러 서버가 같은 원장을 두고 다투지 않게 원장 하나를 점유(for update skip locked + lease)하고, 메모리에 남기는 상태는 없다.
//   한 트랜잭션: 원장 줄 잠금 → 밀린 이벤트 접기 → 새로 끝난 단계 읽기 → 이벤트 · 접은 상태 · DB 표. 중간에 죽으면 아무것도 남지 않고 다음 차례에 다시 한다.
import crypto from 'node:crypto'
import os from 'node:os'
import { config } from '../../config.js'
import { q } from '../supa.js'
import { every } from '../every.js'
import { tenants, withTenant } from '../tenant.js'
import * as SRC from './sources.js'
import * as F from './fold.js'
import * as MP from './mapping.js'
import * as ST from './store.js'
import * as SH from './sheet.js'
import { lookAlikes } from './merge.js'

export const WHO = `${os.hostname()}:${process.pid}:${crypto.randomBytes(3).toString('hex')}`
export const BATCH = 200
const LEASE_S = 60, IDLE_S = 20, BUSY_S = 3, DEEP_MIN = 10, DEF_MIN = 5
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const personOf = (userId) => String(userId || '').split(',').map((x) => x.trim()).find((x) => UUID.test(x)) || null

// ---------- one finished step → an event ----------
// what of the values goes to which field. only: the fields a new mapping newly links
export function readValues(stepId, values, mapping, stepDefs, { only = null } = {}) {
  const links = new Map(mapping.links.filter((l) => l.step === stepId).map((l) => [l.source, l]))
  const ignored = new Set(mapping.ignored.filter((l) => l.step === stepId).map((l) => l.source))
  const def = stepDefs.find((s) => s.id === stepId)
  const named = new Set((def?.fields || []).map((f) => f.key))
  const byType = new Map(), unknown = []
  for (const [k, raw] of Object.entries(values)) {
    const l = links.get(k)
    if (!l) {
      const blank = raw === null || raw === '' || raw === false || (Array.isArray(raw) && !raw.length)
      if (!only && !ignored.has(k) && !blank && !(SRC.PLAIN_WORDS.has(k) && !named.has(k))) unknown.push(k)
      continue
    }
    if (only && !only.has(k)) continue
    const o = mapping.objects.find((x) => x.type === l.object), f = o.fields.find((x) => x.key === l.field)
    const got = MP.valueOf(f, raw, def?.fields.find((x) => x.key === k)?.options || null)
    if (!byType.has(o.type)) byType.set(o.type, { type: o.type, vals: {}, bad: {} })
    const d = byType.get(o.type)
    // two sources of one step on one field: a blank one does not wipe the other
    if (!got.ok) d.bad[f.key] = typeof raw === 'object' ? JSON.stringify(raw).slice(0, 500) : String(raw).slice(0, 500)
    else if (!(f.key in d.vals) || got.value !== '') d.vals[f.key] = got.value
  }
  return { data: [...byType.values()].filter((d) => Object.values(d.vals).some((v) => v !== '') || Object.keys(d.bad).length || d.vals && Object.keys(d.vals).length), unknown: [...new Set(unknown)].sort() }
}

// which object each part is about, decided under the record's lock
async function resolve(s, caseId, d) {
  const o = s.mapping.objects.find((x) => x.type === d.type)
  if (o.per === 'case') return { id: F.caseObjectId(s.rec.id, d.type, caseId) }
  const held = s.state.cases.get(caseId)?.links[d.type]
  const cur = held ? s.state.objects.get(F.finalId(s.state, held)) : null
  const told = o.identity.some((k) => (d.vals[k] ?? '') !== '')
  if (cur && !told) return { id: cur.id }
  const identity = Object.fromEntries(o.identity.map((k) => [k, d.vals[k] ?? cur?.vals[k] ?? '']))
  const whole = Object.values(identity).every((v) => v !== '')
  if (!whole) return { id: cur?.id || crypto.randomUUID(), named: false }
  if (cur && o.identity.every((k) => F.same(cur.vals[k] ?? '', identity[k]))) return { id: cur.id }
  const there = await s.exact(d.type, identity)
  if (cur) {
    const unnamed = o.identity.some((k) => (cur.vals[k] ?? '') === ''), alone = cur.cases.every((c) => c === caseId)
    if (there && unnamed && alone) return { id: there.id, absorb: cur.id } // what was written before the name was known joins it
    if (there) return { id: there.id }
    if (alone) return { id: cur.id, named: true } // only this case's: it was renamed
    return { id: crypto.randomUUID(), named: true, like: [cur.id] } // others share it: a new one, and a person says whether it is the same
  }
  return there ? { id: there.id } : { id: crypto.randomUUID(), named: true }
}
// look-alikes of a newly named shared object → pairs a person decides on
export async function similarOf(s, type, id, name, extra = []) {
  const o = s.mapping.objects.find((x) => x.type === type)
  if (!o || o.per !== 'shared' || !name) return []
  const others = await s.namesOf(type, o.identity[0])
  const list = lookAlikes(name, [...others].filter(([x]) => x !== id).map(([x, n]) => ({ id: x, name: n })))
  return [...new Set([...extra, ...list])].map((x) => [id, x])
}

// what a person asked to be erased does not come in again from an older hand-in: neither the erased items, nor — when an old hand-in is read
// once more under a new mapping, where the same value may have another name — anything of that object
function dropErased(o, d, at, again) {
  if (!o) return
  const gone = Object.entries(o.meta).filter(([, m]) => m.erased && new Date(at) <= new Date(m.at)).map(([k]) => k)
  if (!gone.length) return
  for (const x of [d.vals, d.bad]) for (const k of again || o.gone === 'erased' ? Object.keys(x) : gone) delete x[k]
}

async function readStep(s, row, versions) {
  const { mapping, rec } = s
  const defs = versions.steps
  const step = defs.find((x) => x.id === row.activity_id)
  const { values, way } = SRC.readOutput(row.output, step?.formId)
  const had = row.had_rev != null
  const again = had && row.had_fp === row.fp && row.had_version !== rec.mapping_version
  let only = null
  if (again) {
    // the same hand-in under a new mapping: only what is newly linked is read
    const old = await versions.get(row.had_version)
    const id = (m, l) => `${l.source} ${l.object} ${l.field} ${m.objects.find((o) => o.type === l.object)?.fields.find((f) => f.key === l.field)?.type}`
    const was = new Set((old?.mapping.links || []).filter((l) => l.step === row.activity_id).map((l) => id(old.mapping, l)))
    only = new Set(mapping.links.filter((l) => l.step === row.activity_id && !was.has(id(mapping, l))).map((l) => l.source))
  }
  const same = had && !again && row.had_fp === row.fp
  const { data, unknown } = same ? { data: [], unknown: [] } : readValues(row.activity_id, values, mapping, defs, { only })
  const rev = (row.had_rev || 0) + 1
  let write = !had || (!same && !again) || (again && data.length > 0)
  if (write) {
    const out = [], similar = []
    for (const d of data) {
      const r = await resolve(s, row.case_id, d)
      const cur = s.state.objects.get(r.id)
      dropErased(cur, d, row.end_date || row.updated_at, again)
      if (!Object.keys(d.vals).length && !Object.keys(d.bad).length) continue
      // a step that only left blanks makes no object
      if (!cur && !Object.values(d.vals).some((v) => v !== '') && !Object.keys(d.bad).length) continue
      if (r.absorb) await s.append({ key: `merge:${r.absorb}:${r.id}`, kind: 'merge', at: new Date().toISOString(), actor_kind: 'system', body: { from: r.absorb, into: r.id }, data: [{ object_id: r.absorb, type: d.type }, { object_id: r.id, type: d.type }] })
      const o = mapping.objects.find((x) => x.type === d.type)
      if (r.named) similar.push(...await similarOf(s, d.type, r.id, String(d.vals[o.identity[0]] ?? cur?.vals[o.identity[0]] ?? ''), r.like))
      out.push({ object_id: r.id, type: d.type, vals: d.vals, bad: d.bad })
    }
    const actor = personOf(row.user_id)
    write = !again || out.length > 0
    if (write) await s.append({ key: `step:${row.todo_id}:${rev}`, kind: 'step', at: row.end_date || row.updated_at || new Date().toISOString(), started_at: row.start_date || null,
      actor, actor_kind: row.agent_mode === 'COMPLETE' || !actor ? 'agent' : 'person', case_id: row.case_id, inst_id: row.proc_inst_id, step_id: row.activity_id, step_name: row.activity_name, todo_id: row.todo_id, rev,
      body: { ...(way ? { way } : {}), ...(unknown.length ? { unknown } : {}), ...(again ? { reread: true } : {}), ...(similar.length ? { similar } : {}) }, data: out })
  }
  await s.c.query(`insert into pro_record_sources (record_id, todo_id, rev, fp, src_at, mapping_version) values ($1,$2,$3,$4,$5::text::timestamptz,$6)
      on conflict (record_id, todo_id) do update set rev=excluded.rev, fp=excluded.fp, src_at=excluded.src_at, mapping_version=excluded.mapping_version`,
  [rec.id, row.todo_id, write ? rev : row.had_rev, row.fp, row.src_text, rec.mapping_version])
  return write
}

// ---------- one piece of work on one record ----------
export async function work(recordId, { limit = BATCH, deep = null, hooks = {} } = {}) {
  const out = await ST.change(recordId, async (s) => {
    const { c, rec } = s
    if (!s.mapping || rec.state !== 'on') return { more: false, read: 0, cases: 0 }
    const m = await ST.mappingOf(c, rec)
    const versions = { steps: m.steps, kept: new Map(), get: async (v) => { if (!versions.kept.has(v)) versions.kept.set(v, await ST.mappingOf(c, rec, v)); return versions.kept.get(v) } }
    const cases = await SRC.changedCases(c, rec, limit)
    const useDeep = deep ?? (!rec.deep_at || Date.now() - new Date(rec.deep_at).getTime() > DEEP_MIN * 60_000)
    const steps = await SRC.changedSteps(c, rec, { limit, deep: useDeep })
    await s.preload([...new Set([...cases, ...steps].map((x) => x.case_id))])
    for (const x of cases) {
      const rev = (s.state.cases.get(x.case_id)?.rev || 0) + 1
      await s.append({ key: `case:${x.case_id}:${x.state}:${rev}`, kind: 'case', at: rev === 1 && x.state === 'running' ? x.started_at || x.moved_at : x.ended_at || x.moved_at || new Date().toISOString(), actor_kind: 'system', case_id: x.case_id, inst_id: x.insts?.[0],
        body: { state: x.state, rev, insts: x.insts, started_at: x.started_at, ended_at: x.state === 'running' ? null : x.ended_at || x.moved_at } })
    }
    let read = 0
    for (const row of steps) if (await readStep(s, row, versions)) read++
    if (hooks.beforeCommit) await hooks.beforeCommit(s)
    const more = steps.length === limit || cases.length === limit
    await c.query(`update pro_records set ${useDeep && !more ? 'deep_at=now(),' : ''} synced_at=now(), last_error=null, tries=0 where id=$1`, [rec.id])
    return { more, read, cases: cases.length, appended: s.appended }
  })
  if (hooks.afterCommit) await hooks.afterCommit()
  await SH.refresh(recordId).catch((e) => console.warn('[records] sheet', e.message))
  return out
}
// read everything there is to read (tests, first fill)
export async function drain(recordId, opts = {}) { let n = 0, r; do { r = await work(recordId, opts); n += r.read } while (r.more); return n }

// ---------- the turn ----------
// every company this server serves (behind the gateway they are not listed: all of them)
const served = () => (config.tenantFromHeader ? null : tenants())
export async function claim({ only = null, tenant = null } = {}) {
  const list = tenant ? [tenant] : served()
  const [r] = await q(`update pro_records set lease_by=$1, lease_until=now() + make_interval(secs => $2) where id = (
      select id from pro_records where ($3::text[] is null or tenant_id = any($3)) and state='on' and next_run_at <= now() and (lease_until is null or lease_until < now()) and ($4::uuid is null or id=$4)
      order by next_run_at limit 1 for update skip locked) returning *`, [WHO, LEASE_S, list, only])
  return r || null
}
async function release(rec, { next, error = null }) {
  await q(`update pro_records set lease_by=null, lease_until=null, next_run_at = now() + make_interval(secs => $3), tries = case when $4::text is null then 0 else tries + 1 end, last_error=$4 where id=$1 and lease_by=$2`, [rec.id, WHO, next, error])
}
// a definition edited since the mapping was confirmed: told, never taken over by itself
export async function checkDefinition(rec) {
  const m = await ST.mappingOf(null, rec)
  let change = null
  try { change = MP.changeOf(m.steps, (await SRC.stepsOf(rec.proc_kind, rec.proc_key)).steps, m.mapping) } catch (e) { change = e.status === 404 ? { missing: true } : rec.def_change }
  await q('update pro_records set def_change=$2, def_checked_at=now() where id=$1', [rec.id, change ? JSON.stringify(change) : null])
  return change
}
export async function tick({ max = 20, only = null, tenant = null } = {}) {
  let n = 0
  for (let i = 0; i < max; i++) {
    const rec = await claim({ only, tenant }).catch((e) => { if (ST.isMissing(e)) return null; throw e })
    if (!rec) break
    n += await withTenant(rec.tenant_id, () => turn(rec))
  }
  return n
}
async function turn(rec) {
  try {
    const t0 = Date.now()
    const r = await work(rec.id)
    // looking costs one pass over the work items (they have no index by process): a quiet record waits sixty times what its look took
    const quiet = Math.min(600, Math.max(IDLE_S, Math.round((Date.now() - t0) * 60 / 1000)))
    if (!rec.def_checked_at || Date.now() - new Date(rec.def_checked_at).getTime() > DEF_MIN * 60_000) {
      await checkDefinition(rec)
      await SH.clearCopies(rec).catch((e) => console.warn('[records] copies', e.message))
    }
    await release(rec, { next: r.more ? 0 : r.read || r.cases ? BUSY_S : quiet })
    return r.read
  } catch (e) {
    console.warn('[records] catch-up', rec.id, e.message)
    await release(rec, { next: Math.min(600, 5 * 2 ** Math.min(rec.tries, 7)), error: String(e.message).slice(0, 300) }).catch(() => {})
    return 0
  }
}
// someone looks at the record: its next turn comes at once
export const nudge = (id) => q('update pro_records set next_run_at=least(next_run_at, now()) where id=$1', [id]).catch(() => {})
// PRO_RECORDS_TICK_MS: how often a server looks for a record whose turn has come (5000; 0: this server does not)
export const tickMs = () => Number(process.env.PRO_RECORDS_TICK_MS ?? 5000)
export function startRecords() { return every(tickMs(), () => tick(), { first: Math.min(3000, tickMs()) }) }
