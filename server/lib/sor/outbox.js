// 회사 자료 — 끝난 단계의 값을 회사 테이블에 쓰기(data-architecture.md 5절). 엔진에 훅을 걸지 않는다: 끝난 할 일과 보낼 것을 견주어 읽는다.
//   fill      끝난 단계 → pro_sor_outbox (Lite 의 DB, 한 트랜잭션). key = step:<할 일>:<판>
//   deliver   하나씩 회사 DB 에서 한 트랜잭션으로 「받은 것」에 key 를 넣고 행을 쓴다. key 가 있으면 쓰지 않는다 → 보냈다고 적는다
// 두 DB 는 한 트랜잭션이 아니다. 어디서 죽어도 다음 차례가 같은 key 로 이어서 하고 한 번만 들어간다. 메모리에 두는 상태는 없다.
import crypto from 'node:crypto'
import os from 'node:os'
import { config } from '../../config.js'
import { pool, q } from '../supa.js'
import { every } from '../every.js'
import { people } from '../people.js'
import { tenants, withTenant } from '../tenant.js'
import { L } from './say.js'
import * as DB from './db.js'
import * as SRC from './sources.js'
import { owners } from './access.js'
import { mustFill, read, tableOf, columnOf, own, titleOf, at, selectList, show } from './catalog.js'
import { quoted, valueOf, same, UUID } from './types.js'
import { insertRow, updateRow } from './rows.js'
import { names } from './was.js'
import { lookAlikes } from './merge.js'
import { requestText } from '../boards/workRules.js'
import * as G from './grown.js'
import { procId } from './origin.js'

export const WHO = `${os.hostname()}:${process.pid}:${crypto.randomBytes(3).toString('hex')}`
export const BATCH = 200
const LEASE_S = 60, IDLE_S = 20, BUSY_S = 3, DEEP_MIN = 10, DEF_MIN = 5
const personOf = (userId) => String(userId || '').split(',').map((x) => x.trim()).find((x) => UUID.test(x)) || null
const blank = (v) => v === null || v === undefined || v === '' || v === false || (Array.isArray(v) && !v.length)

export async function bindingOf(p, version = p.binding_version, c = null) {
  const { rows: [b] } = await (c || pool).query('select * from pro_sor_bindings where process_id=$1 and version=$2', [p.id, version])
  return b || null
}
// (one that was filled in and is refused or short again is asked again; one a person left as it was stays closed)
export async function issue(x) {
  await q(`insert into pro_sor_issues (tenant_id, process_id, key, kind, table_id, row_id, case_id, detail) values ($1,$2,$3,$4,$5,$6,$7,$8)
    on conflict (tenant_id, key) do update set detail=excluded.detail, row_id=excluded.row_id, state='open', answer=null, answered_by=null, answered_at=null
    where pro_sor_issues.state='open' or pro_sor_issues.answer->>'take' in ('fill', 'again')`, [x.tenant || config.tenantId, x.process || null, x.key, x.kind, x.table || null, x.row || null, x.case || null, JSON.stringify(x.detail || {})])
}

// ---------- finished steps → what is to be sent ----------
// where a request's own words went before its process was linked (snapshots.js): 「<table> <column>」
const requestWent = async (tenant) => new Set((await q(`select l->>'table' as t, l->>'column' as c from pro_sor_bindings b join pro_sor_processes p on p.id = b.process_id cross join lateral jsonb_array_elements(b.links) l
  where p.tenant_id=$1 and l->>'step' = 'intake' and l->>'source' = 'body'`, [tenant])).map((l) => `${l.t} ${l.c}`))
// what a finished step says, by its links. filled: the one text field a step names when it was handed in under no field's name (a person's or an agent's
// plain text, a case from before the field was named) — that text is the field's. And where the request's own words were kept before, a step that left
// that field empty keeps them there: the case still comes in
async function saysOf(r, step, links, went) {
  const { values } = SRC.readOutput(r.output, step?.formId), filled = new Set()
  if (r.case_name && links.some((l) => l.source === SRC.CASE)) values[SRC.CASE] = r.case_name
  const mine = (step?.fields || []).filter((f) => f.key !== SRC.CASE), texts = mine.filter((f) => ['text', 'longtext'].includes(f.type)), f = texts.length === 1 ? texts[0] : null, to = f ? links.filter((l) => l.source === f.key) : []
  if (to.length && mine.every((x) => blank(values[x.key]))) {
    let v = values.skipped !== true && !blank(values.result) ? values.result : null
    if (blank(v) && requestText(r.request) && await went().then((w) => to.some((l) => w.has(`${l.table} ${l.column}`)))) v = String(r.request.body || '').trim() || requestText(r.request)
    if (!blank(v)) { values[f.key] = v; filled.add(f.key) }
  }
  return { values, filled }
}
export async function fill(processId, { limit = BATCH, deep = null } = {}) {
  const c = await pool.connect()
  try {
    await c.query('begin')
    const { rows: [p] } = await c.query('select * from pro_sor_processes where id=$1 for update', [processId])
    if (!p || p.state !== 'on' || !p.binding_version) { await c.query('commit'); return { read: 0, more: false } }
    const now = await bindingOf(p, p.binding_version, c), kept = new Map([[p.binding_version, now]])
    const useDeep = deep ?? (!p.deep_at || Date.now() - new Date(p.deep_at).getTime() > DEEP_MIN * 60_000)
    const rows = await SRC.changedSteps(c, p, { limit, deep: useDeep })
    let n = 0
    let old = null
    const went = () => (old ||= requestWent(p.tenant_id))
    for (const r of rows) {
      const step = now.steps.find((x) => x.id === r.activity_id)
      const links = now.links.filter((l) => l.step === r.activity_id && !l.source.startsWith('$row:'))
      const { values, filled } = await saysOf(r, step, links, went)
      const had = r.had_rev != null, sameOut = had && r.had_fp === r.fp
      let only = null
      const wasNamed = sameOut && r.had_version === p.binding_version && r.case_name && r.src_text === r.had_src
      if (wasNamed && ['held', 'wait'].includes(r.had_state)) { // (not in yet: it goes by the name the case has now)
        await c.query(`update pro_sor_outbox set payload=jsonb_set(payload, '{values,$case}', to_jsonb($4::text)) where process_id=$1 and todo_id=$2 and rev=$3`, [p.id, r.todo_id, r.had_rev, r.case_name]); continue
      }
      if (wasNamed) only = links.filter((l) => l.source === SRC.CASE).map((l) => `${l.source} ${l.table} ${l.column}`)
      else if (sameOut) {
        if (r.had_version !== p.binding_version) {
          // the same hand-in under a new linking: only what is newly linked is sent
          if (!kept.has(r.had_version)) kept.set(r.had_version, await bindingOf(p, r.had_version, c))
          const was = new Set((kept.get(r.had_version)?.links || []).filter((l) => l.step === r.activity_id).map((l) => `${l.source} ${l.table} ${l.column}`))
          // (and what could not be told to be its field's then: nothing went, or that linking knew no fields)
          const late = !r.had_tables?.length || !kept.get(r.had_version)?.steps?.length
          only = links.filter((l) => (!was.has(`${l.source} ${l.table} ${l.column}`) || (late && filled.has(l.source))) && l.source in values).map((l) => `${l.source} ${l.table} ${l.column}`)
        }
        if (!only?.length) { await c.query('update pro_sor_outbox set src_at=$4::text::timestamptz, version=$5 where process_id=$1 and todo_id=$2 and rev=$3', [p.id, r.todo_id, r.had_rev, r.src_text, p.binding_version]); continue }
      }
      if (wasNamed && !only.length) continue
      const rev = (r.had_rev || 0) + 1, sent = Object.fromEntries(Object.entries(values).filter(([k]) => links.some((l) => l.source === k)))
      const carries = links.length || now.links.some((l) => l.step === r.activity_id && l.source.startsWith('$row:'))
      await c.query(`insert into pro_sor_outbox (process_id, todo_id, rev, tenant_id, key, case_id, step_id, step_name, actor, started_at, ended_at, fp, src_at, version, payload, state, tables)
        values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13::text::timestamptz,$14,$15,$16,$17) on conflict do nothing`,
      [p.id, r.todo_id, rev, p.tenant_id, `step:${r.todo_id}:${rev}`, r.case_id, r.activity_id, r.activity_name, personOf(r.user_id), r.start_date, r.end_date || r.updated_at, r.fp, r.src_text, p.binding_version, carries ? JSON.stringify({ values: sent, ...(only ? { only } : {}) }) : null, carries ? 'wait' : 'none', carries ? [...split({ step_id: r.activity_id, payload: { values: sent, only } }, now).keys()] : []])
      n++
    }
    const more = rows.length === limit
    if (useDeep && !more) await c.query('update pro_sor_processes set deep_at=now() where id=$1', [p.id])
    await c.query('commit')
    return { read: n, more }
  } catch (e) { await c.query('rollback').catch(() => {}); throw e } finally { c.release() }
}

// ---------- one of them → the company's tables ----------
// what a payload says for each table: Map(table id → Map(column id | '$row' → {raw, options, source, name}))
export function split(item, binding) {
  const out = new Map(), step = binding.steps.find((s) => s.id === item.step_id)
  for (const l of binding.links.filter((x) => x.step === item.step_id)) {
    if (l.source.startsWith('$row:')) { out.set(l.table, (out.get(l.table) || new Map()).set(l.column, { parent: l.source.slice(5) })); continue }
    if (item.payload?.only && !item.payload.only.includes(`${l.source} ${l.table} ${l.column}`)) continue
    if (!(l.source in (item.payload?.values || {}))) continue
    const f = step?.fields.find((x) => x.key === l.source), m = out.get(l.table) || new Map()
    let raw = item.payload.values[l.source]
    if (f?.type === 'multi') raw = (Array.isArray(raw) ? raw : [raw]).map((v) => f.options?.find((o) => o.value === String(v))?.label ?? v).filter((v) => !blank(v)).join(', ')
    // two fields of one step on one column: an empty one does not wipe the other
    if (!m.has(l.column) || !blank(raw)) m.set(l.column, { raw, options: f?.options || null, source: l.source, name: f?.name || l.source, step: item.step_id, at: item.ended_at })
    out.set(l.table, m)
  }
  // (what a person filled in for a row that could not be made yet — issues.js)
  for (const [t, cols] of Object.entries(item.payload?.extra || {})) { const m = out.get(t) || new Map(); for (const [c, raw] of Object.entries(cols)) m.set(c, { raw, options: null, name: c }); out.set(t, m) }
  for (const t of item.payload?.skip || []) out.delete(t) // (settled already, while another table of the same step still waits: leave())
  for (const [t, m] of [...out]) if ([...m.values()].every((v) => v.parent)) out.delete(t) // only its parent: this step says nothing of it
  return out
}
// what the database itself will not take of these values (a unique or check rule, a length, a trigger somebody added there): a matter of this one step,
// asked of a person. Anything else (no connection, a lock, a structure that just changed) is tried again as a whole
const wontTake = (e) => /^(22|23|44)/.test(String(e?.code)) || ['P0001', '428C9'].includes(e?.code)
async function tried(c, fn) {
  await c.query('savepoint one')
  try { const out = await fn(); await c.query('set constraints all immediate'); await c.query('release savepoint one'); return { out } } catch (e) {
    if (!wontTake(e)) throw e
    await c.query('rollback to savepoint one'); await c.query('release savepoint one')
    return { refused: e }
  }
}
// the columns a refusal is about: named by it, or the ones its rule or index looks at; when neither is known, every value that was sent
async function about(c, cat, t, e, vals) {
  const by = e.column ? [e.column] : e.constraint ? (await c.query(`select a.attname as n from pg_attribute a where a.attrelid = $1::regclass and (a.attnum = any(array(select unnest(k.conkey) from pg_constraint k where k.conrelid = $1::regclass and k.conname = $2)) or a.attnum = any(array(select unnest(x.indkey::int2[]) from pg_index x join pg_class i on i.oid = x.indexrelid where x.indrelid = $1::regclass and i.relname = $2)))`, [at(cat, t), e.constraint])).rows.map((r) => r.n) : []
  const cols = own(t).filter((x) => by.includes(x.name) && x.kind !== 'other')
  return cols.length ? cols : [...vals.keys()].filter((x) => vals.get(x) !== null).slice(0, 12)
}
const HAND = new Set(['hand', 'sheet', 'import', 'direct', 'merge'])

// the links a case's 「요청 접수」 was sent by, of these tables, and the text its request filled the first step with (read from what was sent, not kept beside the values: a step sent again after a restore is
// looked at the same way). A company whose processes were never linked that way has none — one small query
async function linkedBefore(tenant, caseId, tables) {
  const old = await q(`select b.process_id, b.version, b.links from pro_sor_bindings b join pro_sor_processes p on p.id = b.process_id where p.tenant_id=$1 and b.links @> '[{"step":"intake"}]'
    and exists (select 1 from jsonb_array_elements(b.links) l where l->>'step' = 'intake' and l->>'table' = any($2))`, [tenant, tables])
  if (!old.length) return null
  const rows = await q(`select o.process_id::text || ' ' || o.version as k, c.request from pro_po_cases c join todolist t on t.proc_inst_id = any(c.instances) and t.activity_id = 'intake'
    join pro_sor_outbox o on o.process_id = any($3) and o.todo_id = t.id where c.tenant_id=$1 and c.id=$2::uuid`, [tenant, caseId, old.map((b) => b.process_id)]), sent = new Set(rows.map((r) => r.k))
  const links = old.filter((b) => sent.has(`${b.process_id} ${b.version}`)).flatMap((b) => b.links)
  return links.length ? { links, text: requestText(rows[0].request) } : null
}
export async function deliverOne(conn, cat, p, item, { hooks = {}, name = null } = {}) {
  const binding = await bindingOf(p, item.version), owns = await owners(conn)
  const told = [], parts = split(item, binding), slotOf = (t, x) => (binding.tables?.[t]?.rows === 'step' ? x.todo_id : '')
  const say = (kind, table, column, detail, row = null) => told.push({ tenant: p.tenant_id, process: p.id, case: item.case_id, kind, table, row, key: `${item.key}:${table}:${column || kind}`, detail: { column, step: item.step_name, step_id: item.step_id, at: item.ended_at, by: item.actor, ...detail } })
  // (a column whose source a person set since (source.js) takes no value of another field, also when an earlier linking sends its step again)
  const set = item.version === p.binding_version ? binding : await bindingOf(p) || binding, movedOf = (t, k) => set.tables?.[t]?.moved?.[k]
  const held_ = (m, t) => { for (const [k, v] of [...m]) { const to = v.source && movedOf(t, k); if (to?.length && !to.some((x) => x.step === v.step && x.source === v.source)) m.delete(k) } return m }
  for (const [t, m] of [...parts]) if (held_(m, t).size === 0) parts.delete(t)
  // parents before the tables that point to them
  const order = [...parts.keys()].sort((a, b) => ([...parts.get(b).values()].some((v) => v.parent === a) ? -1 : [...parts.get(a).values()].some((v) => v.parent === b) ? 1 : 0))
  // (and what waited under a linking since moved into this one: its 「요청 접수」, by the links it was read with, for the columns that are linked still)
  const early = await q(`select o.* from pro_sor_outbox o join pro_sor_processes m on m.id = o.process_id where o.case_id=$2 and o.state='held' and o.seq < $3 and (o.process_id=$1 or ($4 and m.tenant_id=$5 and m.proc_kind='def' and m.state='off' and m.binding_version=0)) order by o.seq`, [p.id, item.case_id, item.seq, p.proc_kind === 'map' && UUID.test(item.case_id), p.tenant_id])
  const partsOf = new Map()
  for (const e of early) {
    if (e.step_id !== 'intake') { partsOf.set(e, new Map([...split(e, binding)].map(([t, m]) => [t, held_(m, t)]))); continue }
    const was = await bindingOf({ id: e.process_id }, e.version), on = new Set(binding.links.map((l) => `${l.table} ${l.column}`))
    partsOf.set(e, new Map([...(was ? split(e, was) : [])].map(([t, m]) => [t, new Map([...m].filter(([c]) => on.has(`${t} ${c}`)))]).filter(([, m]) => m.size)))
  }
  // (the columns a person filled in for a row of this case that could not be made yet)
  const byHand = new Set((await q(`select table_id || ' ' || c as k from pro_sor_issues cross join lateral jsonb_array_elements_text(coalesce(detail->'missing', '[]')) c where tenant_id=$1 and case_id=$2 and kind='need' and answer->>'take'='fill'`, [p.tenant_id, item.case_id])).map((r) => r.k))
  // (somebody said it is not to be made of this step: it stays so, also when the step is sent again after a restore)
  const no = new Set((await q(`select table_id from pro_sor_issues where process_id=$1 and kind='need' and state='done' and answer->>'take'='keep' and key like $2`, [p.id, `${item.key}:%`])).map((r) => r.table_id))
  // a case whose request was sent under an earlier linking (lib/sor/snapshots.js): into a column that request was linked to, a field linked since goes only
  // while the column is empty. Other words than the ones there: a person chooses, nothing is dropped unsaid
  // — but the request's own text, handed in as the step was filled with it, says nothing new
  const was = p.proc_kind === 'map' && UUID.test(item.case_id) ? await linkedBefore(p.tenant_id, item.case_id, [...parts.keys()]) : null
  const asked = (tid, col, source) => was.links.some((l) => l.table === tid && l.column === col && l.step === 'intake') && !was.links.some((l) => l.table === tid && l.column === col && l.step === item.step_id && l.source === source)
  // the cases whose row a person had taken out of the gathered table this one was raised from (gather.js): no row is made of them, and nobody is asked
  const views = new Map((await q('select id::text as id, raised_to from pro_sor_queries where tenant_id=$1 and raised_to = any($2::text[])', [p.tenant_id, [...parts.keys()]])).map((r) => [r.id, r.raised_to])), proc = procId(p.proc_kind, p.proc_key)
  const act = { via: 'step', actor: item.actor, name, at: item.ended_at, case_id: item.case_id, step_id: item.step_id, step_name: item.step_name, key: item.key }
  const sys = quoted(DB.sysOf(conn)), held = [], joined = [], there = [], back = []
  // (the same step was done again and that one is still on its way: what a person corrected stays where it is until then, so that it is the last one it is compared with)
  const later = new Set((await q(`select distinct o.step_id || ' ' || k as k from pro_sor_outbox o cross join lateral jsonb_object_keys(coalesce(o.payload->'values', '{}')) k where o.process_id=$1 and o.case_id=$2 and o.state='wait' and o.seq > $3`, [p.id, item.case_id, item.seq])).map((r) => r.k))
  await DB.tx(conn, { act }, async (c) => {
    // what people said of this case's values while they stood in the steps alone (grown.js): from here on the table keeps them
    await G.hold(c, conn)
    const fields = [...new Map([...parts.values(), ...[...partsOf.values()].flatMap((m) => [...m.values()])].flatMap((m) => [...m.values()]).filter((v) => v.source && v.step).map((v) => [`${v.step} ${v.source}`, { proc, step: v.step, key: v.source }])).values()].sort((a, b) => (G.keyOf(a) < G.keyOf(b) ? -1 : 1))
    for (const f of fields) await c.query("select pg_advisory_xact_lock(hashtextextended(concat_ws(' ', 'grown', $1::text, $2::text, $3::text, $4::text), 0))", [f.proc, f.step, f.key, item.case_id])
    const said = await G.lines(conn, fields, { cases: [item.case_id], c }), of = (v) => (v.source ? said.filter((l) => l.step === v.step && l.key === v.source) : [])
    for (const r of views.size ? (await c.query(`select view_id from ${sys}.grown_values where state='row_out' and case_id=$1 and view_id = any($2::text[])`, [item.case_id, [...views.keys()]])).rows : []) no.add(views.get(r.view_id))
    const rowIn = async (tid, slot = '') => (await c.query(`select row_id from ${sys}.cases where case_id=$1 and table_id=$2 and slot=$3`, [item.case_id, tid, slot])).rows[0]?.row_id || null
    for (const tid of order) {
      const t = tableOf(cat, tid)
      const labelled = [...parts.get(tid)].map(([k, v]) => v.name || k).filter((x) => !x.startsWith('name:')).slice(0, 5)
      if (!t || t.id !== tid) { say('no_table', tid, null, { fields: labelled }); continue }
      const o = owns.get(tid)
      // only the main process writes a table; another one only points to its rows
      if (!o || o.kind !== p.proc_kind || String(o.key).toLowerCase() !== String(p.proc_key).toLowerCase()) { say('not_owner', tid, null, { table: t.label, fields: labelled }); continue }
      if (!(await c.query(`select ${sys}.receive($1, $2) as ok`, [`${item.key}:${tid}`, item.case_id])).rows[0].ok) {
        // (written already, by a server that stopped before it could say so here: what waited for the row is told now)
        if (slotOf(tid, item) === '' && await rowIn(tid)) { there.push(tid); back.push(tid) }
        continue
      }
      if (no.has(tid)) { await c.query(`select ${sys}.received($1, $2)`, [`${item.key}:${tid}`, [tid]]); continue }
      const slot = slotOf(tid, item)
      let row = await rowIn(tid, slot)
      if (row && !(await c.query(`select 1 from ${at(cat, t)} where id=$1`, [row])).rows.length) { say('row_gone', tid, null, { table: t.label, fields: labelled }, row); await c.query(`select ${sys}.received($1, $2)`, [`${item.key}:${tid}`, [tid]]); continue }
      const say_ = [...parts.get(tid)]
      const before = slot === '' && !row ? early.filter((e) => partsOf.get(e).has(tid)) : []
      const all = new Map([...before.flatMap((e) => [...partsOf.get(e).get(tid)]), ...say_.filter(([k, v]) => !blank(v.raw) || v.parent || !before.length || !before.some((e) => partsOf.get(e).get(tid).has(k)))])
      const vals = new Map(), fixed = new Map(), cut = new Set()
      for (const [k, given] of all) {
        const lines = of(given), gone = lines.some((l) => l.state === 'out' || (l.state === 'erased' && !(new Date(given.at) > new Date(l.src_at)))), v = gone ? { ...given, raw: null } : given
        if (gone) cut.add(k)
        if (k === '$row') { // the step picked which row it is about (「고칠 고객」)
          const id = valueOf({ kind: 'ref' }, v.raw)
          if (id.ok && id.value && (await c.query(`select 1 from ${at(cat, t)} where id=$1::uuid`, [id.value])).rows.length) row = id.value
          else if (!blank(v.raw)) say('no_row', tid, null, { name: v.name, sent: textOf(v.raw), table: t.label })
          continue
        }
        const col = columnOf(t, k)
        if (!col || col.id !== k) { say('no_column', tid, k, { name: v.name, sent: textOf(v.raw) }); continue }
        if (v.parent) { const r = await rowIn(v.parent); if (r) vals.set(col, r); continue }
        const mine = !gone && lines.find((l) => l.state === 'fixed'), got = valueOf(col, v.raw, v.options)
        if (mine) { const y = valueOf(col, col.kind === 'file' && mine.value ? JSON.parse(mine.value) : mine.value); if (y.ok) { fixed.set(col, { line: mine, value: y.value, two: got.ok && new Date(v.at) > new Date(mine.src_at) && !same(got.value, y.value) && G.print(got.value) !== mine.src_fp, sent: got.ok ? got.value : null, name: v.name }); if (!got.ok) continue } }
        if (!got.ok) { say(col.ref ? 'no_row' : 'bad', tid, k, { name: v.name, sent: textOf(v.raw), sensitive: col.sensitive }, row); continue }
        if (got.value !== null && col.ref) {
          const to = tableOf(cat, col.ref.table)
          if (!to || !(await c.query(`select 1 from ${at(cat, to)} where ${quoted(col.ref.on)}=$1::uuid`, [got.value])).rows.length) { say('no_row', tid, k, { name: v.name, sent: textOf(v.raw), sensitive: col.sensitive }, row); continue }
        }
        vals.set(col, got.value)
      }
      if (row) {
        const { rows: [now] } = await c.query(`select ${selectList(own(t))} from ${at(cat, t)} where id=$1::uuid for update`, [row])
        // (the log keeps the names of its time: a column renamed since is still the one a person wrote in)
        const then = vals.size ? await names(c, conn, t) : null, by = new Map()
        for (const r of then ? (await c.query(`select * from ${sys}.last_writers($1, $2)`, [tid, row])).rows : []) { const x = then.column(r.col, r.seq); if (x && !(Number(by.get(x.id)?.seq) > Number(r.seq))) by.set(x.id, r) }
        // what was erased does not come back from an earlier step: not into the cell, and not as a question that quotes it
        for (const x of (await c.query(`select col, at from ${sys}.erased_of($1, $2)`, [tid, row])).rows) if (new Date(item.ended_at) <= new Date(x.at)) {
          for (const col of [...vals.keys()]) if (col.id === x.col) vals.delete(col)
          for (let i = told.length - 1; i >= 0; i--) if (told[i].table === tid && told[i].detail.column === x.col) told.splice(i, 1)
        }
        for (const [col, v] of [...vals]) {
          const w = by.get(col.id), cur = now[col.name]
          // (corrected before it came here: that is what stands — unless somebody has since written in the table itself)
          if (fixed.has(col)) { if (w && HAND.has(w.via) && new Date(w.at) > new Date(fixed.get(col).line.updated_at)) fixed.get(col).past = true; else { vals.delete(col); continue } }
          if (same(cur, v) || (v === null && cur !== null)) { vals.delete(col); continue }
          const src = parts.get(tid).get(col.id)?.source, from = was && cur !== null ? src : null
          // (filled in by a person because it was missing: a link added since, or the case's name, does not write over it)
          if (cur !== null && byHand.has(`${tid} ${col.id}`) && (item.payload?.only || src === SRC.CASE)) { vals.delete(col); continue }
          // (the source of this column was changed: what a person had corrected stays, and nobody is asked about it)
          if (item.payload?.only && movedOf(tid, col.id) && w && HAND.has(w.via) && cur !== null) { vals.delete(col); continue }
          if (from && asked(tid, col.id, from)) { if (from !== SRC.CASE && String(v).trim() !== was.text) say('two', tid, col.id, { name: col.label, sent: v, now: cur, sensitive: col.sensitive }, row); vals.delete(col); continue }
          if (src === SRC.CASE && item.payload?.only && w && HAND.has(w.via) && cur !== null) { vals.delete(col); continue } // (a case named later asks nobody about a title a person wrote)
          // what a person wrote after this step began is not written over: both values are shown and somebody chooses
          if (w && HAND.has(w.via) && cur !== null && new Date(w.at) > new Date(item.started_at || item.ended_at)) { say('two', tid, col.id, { name: col.label, sent: v, now: cur, sensitive: col.sensitive }, row); vals.delete(col); continue }
          if (w && w.via === 'step' && item.ended_at && new Date(w.at) > new Date(item.ended_at)) vals.delete(col) // a step that finished earlier came later
        }
        // all at once; if the database will not take them, one by one, so that only what it refuses is left out
        if ((await tried(c, () => updateRow(c, cat, t, row, vals))).refused) for (const [col, v] of vals) if ((await tried(c, () => updateRow(c, cat, t, row, new Map([[col, v]])))).refused) say('bad', tid, col.id, { name: col.label, sent: v, sensitive: col.sensitive, refused: true }, row)
      } else {
        // (a required cell that only what a person wrote fills: the row is made with it)
        for (const [col, f] of fixed) if (mustFill(col) && (vals.get(col) ?? null) === null) vals.set(col, f.value)
        const need = own(t).filter((x) => mustFill(x) && (vals.get(x) ?? null) === null)
        if (!fixed.size && ![...vals.values()].some((v) => v !== null)) { await c.query(`select ${sys}.received($1, $2)`, [`${item.key}:${tid}`, [tid]]); continue }
        if (need.length) {
          // no row yet: what is missing may come with a later step. Nothing is lost — it waits, and the key is given back
          held.push(tid)
          say('need', tid, null, { table: t.label, missing: need.map((x) => x.id), names: need.map((x) => (cut.has(x.id) ? L(`${x.label} (지워진 값)`, `${x.label} (erased)`) : x.label)) })
          continue
        }
        const made = await tried(c, () => insertRow(c, cat, t, vals))
        if (made.refused) { // the same as what is missing: the step waits with its values, and is made when somebody (or a later step) gives others
          const cols = await about(c, cat, t, made.refused, vals)
          held.push(tid)
          say('need', tid, null, { table: t.label, missing: cols.map((x) => x.id), names: cols.map((x) => x.label), refused: true, was: Object.fromEntries(cols.filter((x) => !x.ref && !x.sensitive).map((x) => [x.id, vals.get(x) ?? null])) })
          continue
        }
        row = made.out
        for (const x of told) if (x.table === tid && !x.row) x.row = row // (what did not fit is asked about the row it belongs to)
        for (const e of before) { joined.push([e, tid]); await c.query(`select ${sys}.receive($1, $2), ${sys}.received($1, $3)`, [`${e.key}:${tid}`, item.case_id, [tid]]) }
        const title = titleOf(t), text = title && vals.get(title)
        // (two cases may well be named alike: only a name a step wrote is asked about)
        if (text && title.kind === 'text' && all.get(title.id)?.source !== SRC.CASE) {
          const names = (await c.query(`select id::text as id, ${show(title)} as name from ${at(cat, t)} where id <> $1 and ${quoted(title.name)} is not null order by created_at desc limit 2000`, [row])).rows
          for (const x of lookAlikes(text, names)) say('same', tid, `same:${x}`, { with: x }, row)
        }
      }
      await c.query(`select ${sys}.hold_case($1, $2, $3, $4)`, [item.case_id, tid, slot, row])
      for (const [col, f] of fixed) {
        if (f.past) { await G.drop(c, conn, [f.line.id]); continue }
        await DB.acting(c, conn, { via: 'hand', actor: f.line.by_id, name: f.line.by_name, at: f.line.updated_at })
        if ((await tried(c, () => updateRow(c, cat, t, row, new Map([[col, f.value]])))).refused) { say('bad', tid, col.id, { name: col.label, sent: f.value, sensitive: col.sensitive, refused: true }, row); continue }
        if (later.has(`${f.line.step} ${f.line.key}`)) continue
        await G.drop(c, conn, [f.line.id])
        if (f.two) say('two', tid, col.id, { name: f.name, sent: f.sent, now: f.value, sensitive: col.sensitive }, row)
      }
      if (fixed.size) await DB.acting(c, conn, act)
      if (slot === '') there.push(tid)
      await c.query(`select ${sys}.received($1, $2)`, [`${item.key}:${tid}`, [tid]])
    }
    // (told before the rows are kept: a crash in between tells again under the same key, and never loses it)
    for (const x of told) await issue(x)
    if (held.length) await c.query(`select ${sys}.give_back($1)`, [held.map((t) => `${item.key}:${t}`)])
    if (hooks.beforeCommit) await hooks.beforeCommit(c)
  })
  if (hooks.afterCommit) await hooks.afterCommit()
  // (before this one is marked as sent: a server that stops in between does all of it again, and it comes out the same)
  if (back.length && early.length) {
    const took = new Set((await DB.tx(conn, { role: 'own', readOnly: true }, (c) => c.query(`select key from ${sys}.inbox where key = any($1)`, [early.flatMap((e) => back.map((t) => `${e.key}:${t}`))]))).rows.map((r) => r.key))
    for (const e of early) for (const t of back) if (took.has(`${e.key}:${t}`)) joined.push([e, t])
  }
  for (const [e, tid] of joined) { await q(`update pro_sor_issues set state='done', answered_at=now(), detail=detail - 'sent' - 'now' - 'was' where tenant_id=$1 and kind='need' and process_id=$2 and key like $3 and table_id=$4 and state='open'`, [p.tenant_id, e.process_id, `${e.key}:%`, tid]); await leave(e.process_id, e.key, tid) }
  // the row is there: what waits of the same case after this one goes in too, and this one's own question is settled
  if (there.length) await q(`update pro_sor_outbox set state='wait' where process_id=$1 and case_id=$2 and state='held' and seq > $3 and tables && $4::text[]`, [p.id, item.case_id, item.seq, there])
  const settled = order.filter((t) => !held.includes(t)).map((t) => `${item.key}:${t}:need`)
  if (settled.length) await q(`update pro_sor_issues set state='done', answered_at=now(), detail=detail - 'sent' - 'now' - 'was' where tenant_id=$1 and kind='need' and state='open' and key = any($2)`, [p.tenant_id, settled])
  await q(`update pro_sor_outbox set state=$4, payload=case when $4='held' then payload when payload->'values'->>'$case' is not null then jsonb_build_object('named', md5(payload->'values'->>'$case')) end, sent_at=now() where process_id=$1 and todo_id=$2 and rev=$3`, [p.id, item.todo_id, item.rev, held.length ? 'held' : 'sent'])
  return { held: held.length, told: told.length }
}
// one table of a step that waits is settled (made by a later step, or not to be made). What the step has for its other tables goes on waiting;
// only when none is left are its values let go of
export async function leave(processId, key, table) {
  await q(`update pro_sor_outbox set payload=jsonb_set(coalesce(payload, '{}'), '{skip}', coalesce(payload->'skip', '[]') || to_jsonb($3::text)) where process_id=$1 and key=$2 and state='held'`, [processId, key, table])
  await q(`update pro_sor_outbox o set state='sent', payload=null, sent_at=now() where process_id=$1 and key=$2 and state='held'
    and not exists (select 1 from pro_sor_issues i where i.process_id=o.process_id and i.kind='need' and i.state='open' and i.key like o.key || ':%' and not (o.payload->'skip') ? i.table_id)`, [processId, key])
}
const textOf = (v) => (v === null || v === undefined ? '' : typeof v === 'object' ? String(v.name ?? v.label ?? JSON.stringify(v)).slice(0, 500) : String(v).slice(0, 500))

export async function deliver(processId, { limit = BATCH, hooks } = {}) {
  const [p] = await q('select * from pro_sor_processes where id=$1', [processId])
  const items = p ? await q(`select * from pro_sor_outbox where process_id=$1 and state='wait' order by seq limit $2`, [processId, limit]) : []
  if (!items.length) return { sent: 0, more: false }
  const conn = await DB.home(p.tenant_id)
  if (!conn) return { sent: 0, more: false }
  await (await import('./provision.js')).upgrade(conn)
  const cat = await read(conn), who = await people([...new Set(items.map((i) => i.actor).filter(Boolean))])
  let n = 0
  for (const i of items) {
    await deliverOne(conn, cat, p, i, { hooks, name: i.actor ? who.get(String(i.actor))?.name || null : null }); n++
    if (n % 20 === 0) await q('update pro_sor_processes set lease_until=now() + make_interval(secs => $2) where id=$1 and lease_by=$3', [p.id, LEASE_S, WHO])
  }
  return { sent: n, more: items.length === limit }
}
// read and send everything there is (tests, the first fill)
export async function drain(processId, opts = {}) { let n = 0, r; do { r = await fill(processId, opts); let d; do { d = await deliver(processId, opts); n += d.sent } while (d.more) } while (r.more); return n }

// after the company's tables went back in time: what was sent since and is not in its 「받은 것」 any more is sent once more, from the steps themselves
export async function reopen(conn, tableIds = null) {
  let n = 0, from = null
  do { const r = await reopenSome(conn, tableIds, from); n += r.again; from = r.next } while (from)
  return n
}
// (a few hundred steps at a time: what each of them said is read again)
async function reopenSome(conn, tableIds, from, limit = 300) {
  // (what each table was last sent of a step, by whichever hand-in or linking carried it: a link added later sends its own table only)
  const list = await q(`with page as (select distinct process_id, todo_id from pro_sor_outbox where tenant_id=$1 and ($2::uuid is null or (process_id, todo_id) > ($2::uuid, $3::uuid)) order by process_id, todo_id limit $4),
      last as (select distinct on (o.process_id, o.todo_id, k.id) o.process_id, o.todo_id, o.rev, o.key, o.step_id, o.version, o.state, k.id as table_id from page join pro_sor_outbox o using (process_id, todo_id) cross join lateral unnest(o.tables) k(id) order by o.process_id, o.todo_id, k.id, o.rev desc)
    select page.process_id, page.todo_id::text as todo_id, l.rev, l.key, l.step_id, l.version, l.state, l.table_id, t.output, (select c.request from pro_po_cases c where c.tenant_id=$1 and t.proc_inst_id = any(c.instances) limit 1) as request, coalesce((select coalesce(nullif(c.request->>'subject', ''), i.proc_inst_name) from pro_po_cases c join bpm_proc_inst i on i.proc_inst_id = c.instances[1] where c.tenant_id=$1 and t.proc_inst_id = any(c.instances) limit 1), (select i.proc_inst_name from bpm_proc_inst i where i.proc_inst_id = t.proc_inst_id limit 1)) as case_name from page left join last l on l.process_id=page.process_id and l.todo_id=page.todo_id and (l.state='sent' or (l.state='held' and $5::text[] is not null)) and ($5::text[] is null or l.table_id = any($5)) left join todolist t on t.id=l.todo_id order by page.process_id, page.todo_id`, [conn.tenant_id, from?.process_id || null, from?.todo_id || null, limit, tableIds])
  if (!list.length) return { again: 0, next: null }
  // (the daily look: a table that is gone, or that another process keeps now, is not missing anything)
  const cat = tableIds ? null : await read(conn), owns = tableIds ? null : await owners(conn), by = new Map((await q('select id, proc_kind, proc_key from pro_sor_processes where tenant_id=$1', [conn.tenant_id])).map((p) => [p.id, p]))
  const takes = (x) => { const o = owns.get(x.table_id), p = by.get(x.process_id); return tableOf(cat, x.table_id)?.id === x.table_id && !!o && o.kind === p?.proc_kind && String(o.key).toLowerCase() === String(p.proc_key).toLowerCase() }
  const want = list.filter((x) => x.key && x.output && (tableIds || takes(x))).map((x) => ({ x, key: `${x.key}:${x.table_id}` }))
  const have = new Set((await DB.tx(conn, { role: 'own', readOnly: true }, (c) => c.query(`select key from ${quoted(DB.sysOf(conn))}.inbox where key = any($1)`, [want.map((w) => w.key)]))).rows.map((r) => r.key))
  const bindings = new Map(), again = new Map()
  let old = null
  const went = () => (old ||= requestWent(conn.tenant_id))
  for (const { x } of want.filter((w) => !have.has(w.key))) again.set(x.key + x.process_id, { x, tables: [...(again.get(x.key + x.process_id)?.tables || []), x.table_id] })
  for (const [k, { x, tables }] of again) {
    if (x.state === 'held') { await q(`update pro_sor_outbox set state='wait' where process_id=$1 and todo_id=$2 and rev=$3 and state='held'`, [x.process_id, x.todo_id, x.rev]); continue } // (it still has its values)
    const v = `${x.process_id} ${x.version}`
    if (!bindings.has(v)) bindings.set(v, await bindingOf({ id: x.process_id }, x.version))
    const b = bindings.get(v), links = b.links.filter((l) => l.step === x.step_id && tables.includes(l.table) && !l.source.startsWith('$row:')), { values } = await saysOf(x, b.steps.find((s) => s.id === x.step_id), links, went)
    if (!links.some((l) => l.source in values)) { again.delete(k); continue }
    await q(`update pro_sor_outbox set state='wait', payload=$4 where process_id=$1 and todo_id=$2 and rev=$3 and state='sent'`, [x.process_id, x.todo_id, x.rev, JSON.stringify({ values: Object.fromEntries(Object.entries(values).filter(([s]) => links.some((l) => l.source === s))), only: links.map((l) => `${l.source} ${l.table} ${l.column}`) })])
  }
  // (after a restore a value somebody chose or filled in is gone with the rest, so it is asked again. What was closed as it is stays closed)
  if (again.size && tableIds) await q(`update pro_sor_issues i set answer='{"take":"again"}' from unnest($2::text[]) k where i.tenant_id=$1 and i.state='done' and coalesce(i.answer->>'take', '') not in ('keep', 'apart') and i.key like k || ':%'`, [conn.tenant_id, [...again.values()].map((w) => w.x.key)])
  if (again.size) await q('update pro_sor_processes set next_run_at=now() where id = any($1::uuid[])', [[...new Set([...again.values()].map((w) => w.x.process_id))]])
  return { again: again.size, next: new Set(list.map((x) => `${x.process_id} ${x.todo_id}`)).size === limit ? list.at(-1) : null }
}

// ---------- the turn: any number of servers, one at a time for a process ----------
const served = () => (config.tenantFromHeader ? null : tenants())
export async function claim({ only = null, tenant = null } = {}) {
  const list = tenant ? [tenant] : served()
  const [r] = await q(`update pro_sor_processes set lease_by=$1, lease_until=now() + make_interval(secs => $2) where id = (
      select id from pro_sor_processes where ($3::text[] is null or tenant_id = any($3)) and state='on' and binding_version > 0 and next_run_at <= now() and (lease_until is null or lease_until < now()) and ($4::uuid is null or id=$4)
      order by next_run_at limit 1 for update skip locked) returning *`, [WHO, LEASE_S, list, only])
  return r || null
}
const release = (p, { next, error = null, took = null }) => q(`update pro_sor_processes set lease_by=null, lease_until=null, next_run_at = now() + make_interval(secs => $3), tries = case when $4::text is null then 0 else tries + 1 end, last_error=$4, looked_at=now(), look_ms=coalesce($5::int, look_ms) where id=$1 and lease_by=$2`, [p.id, WHO, next, error, took])
export const missing = (e) => ['42P01', '42703'].includes(e?.code)
export async function tick({ max = 20, only = null, tenant = null } = {}) {
  let n = 0
  for (let i = 0; i < max; i++) {
    const p = await claim({ only, tenant }).catch((e) => { if (missing(e)) return null; throw e })
    if (!p) break
    n += await withTenant(p.tenant_id, () => turn(p))
  }
  return n
}
async function turn(p) {
  try {
    // (linked to a definition the map made for some cases, not to the process itself: moved to the process first — snapshots.js)
    if (SRC.isSnapshot(p.proc_kind, p.proc_key)) {
      const to = await (await import('./snapshots.js')).toProcess(p)
      if (to?.elsewhere) { await release(p, { next: 600 }); return 0 } // (the process was linked already: it is that one's turn next)
      p = to || p
    } else if (p.proc_kind === 'map') p = await (await import('./snapshots.js')).retitle(p) || p // (moved before a title had its place: put right once)
    const t0 = Date.now(), r = await fill(p.id)
    // looking costs one pass over the work items (they have no index by process): a quiet one waits sixty times what its look took
    const took = Date.now() - t0, quiet = Math.min(600, Math.max(IDLE_S, Math.round(took * 60 / 1000)))
    const d = await deliver(p.id)
    if (!p.def_checked_at || Date.now() - new Date(p.def_checked_at).getTime() > DEF_MIN * 60_000) await (await import('./bind.js')).checkDefinition(p)
    await release(p, { next: r.more || d.more ? 0 : r.read || d.sent ? BUSY_S : quiet, took })
    return d.sent
  } catch (e) {
    console.warn('[company data] steps', p.id, e.message)
    await release(p, { next: Math.min(600, 5 * 2 ** Math.min(p.tries, 7)), error: String(e.message).slice(0, 300) }).catch(() => {})
    return 0
  }
}
// somebody looks: its next turn comes at once
// somebody looks at the company's data: a process that was quiet is read soon, not at the end of its rest. However many look, it is read again
// only after five seconds and ten times what its last look took
export const glance = () => q(`update pro_sor_processes set next_run_at=now() where tenant_id=$1 and state='on' and binding_version > 0 and last_error is null and next_run_at > now()
  and (looked_at is null or looked_at < now() - make_interval(secs => greatest(5, look_ms / 100.0)))`, [config.tenantId]).catch(() => {})
export const nudge = (id) => q('update pro_sor_processes set next_run_at=least(next_run_at, now()) where id=$1', [id]).catch(() => {})

// once a day for a company: a set of its tables, the old copies cleared, and what a restored database is missing sent again
let dayAt = 0
export async function days() {
  if (Date.now() - dayAt < 30 * 60_000) return
  dayAt = Date.now()
  await import('./saved.js').then((x) => x.sweep()).catch((e) => console.warn('[company data] clearing', e.message)) // (statistics put away 30 days ago, questions of 90)
  const list = served(), CH = await import('./change.js'), CK = await import('./check.js'), { upgrade } = await import('./provision.js'), homes = []
  for (const conn of await q(`select * from pro_sor_connections where kind <> 'outside' and state='on' and ($1::text[] is null or tenant_id = any($1))`, [list]).catch((e) => { if (missing(e)) return []; throw e })) {
    await withTenant(conn.tenant_id, async () => { await upgrade(conn); await G.sweep(conn); await (await import('./gather.js')).heal(conn); await CH.daily(conn, { copies: await CK.copies(conn) }); await CH.prune(conn); homes.push(conn); await (await import('./sheet.js')).clearCopies(); 
      // (what is missing is looked for once a day, by one server: it reads every step that was sent)
      if ((await q(`update pro_sor_connections set looked_at=now() where id=$1 and (looked_at is null or looked_at < now() - interval '20 hours') returning id`, [conn.id])).length) await reopen(conn)
    }).catch((e) => console.warn('[company data] daily', conn.id, e.message))
  }
  // (looking a made day over and the kept set take minutes: the steps waiting for their turn do not wait for them. One company at a time, 25 minutes in all: the rest are for the next round)
  keeping ||= (async () => { const until = Date.now() + 25 * 60_000; for (const conn of homes) if (Date.now() < until) await CK.turn(conn).catch((e) => console.warn('[company data] looking over', conn.id, e.message)) })().finally(() => { keeping = null })
}
let keeping = null
export const kept = () => keeping
// PRO_SOR_TICK_MS: how often a server looks for a process whose turn has come (5000; 0: this server does not)
export const tickMs = () => Number(process.env.PRO_SOR_TICK_MS ?? 5000)
export const start = () => every(tickMs(), async () => { await tick(); await days() }, { first: Math.min(3000, tickMs()) })
