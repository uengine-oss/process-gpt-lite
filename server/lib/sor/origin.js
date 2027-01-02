// 회사 자료 — 원본: 프로세스의 건과 단계, 단계의 칸에 적힌 값(change data-grows-from-questions, design D5 · D10 · D14). 읽기만 한다.
//   「건」(@cases) · 「단계」(@steps)는 저장하지 않는 테이블이다. 볼 때마다 그 사람이 볼 수 있는 건으로만 만든다(processes.js INVOLVED — 보드와 같은 규칙).
//   지금 단계 · 들어온 때도 보드의 규칙(boards/rules.js instanceStages · enteredAt)을 SQL 로 옮긴 것이다. 두 답이 같은지는 시험이 본다.
//   칸은 @def/<프로세스>/<단계>/<칸>(지도는 @map/…)으로 부른다. 그 값이 저장된 자리를 아는 SQL 은 valueSql 하나뿐이다(D10 의 약속 2).
import { config } from '../../config.js'
import { q, ENGINE_TZ } from '../supa.js'
import { notCancelledSql, CANCEL_MARK } from '../enums.js'
import { INVOLVED, listDefinitions } from '../processes.js'
import { UNDERWAY } from '../boards/rules.js'
import { BOARD_MAX } from '../boards/service.js'
import { isMapSnapshot } from '../ontology/classic.js'
import { L } from './say.js'
import * as DB from './db.js'
import * as AC from './access.js'
import * as SRC from './sources.js'
import { read, tableOf, columnOf } from './catalog.js'
import { KINDS, quoted } from './types.js'

const T = () => config.tenantId
export const CASES = '@cases', STEPS = '@steps'
export const isVirtual = (table) => [CASES, STEPS, 'cases', 'steps'].includes(String(table))
const esc = (s) => String(s).replace(/%/g, '%25').replace(/\//g, '%2F')
export const procId = (kind, key) => `@${kind}/${esc(key)}`
export const stepId = (proc, step) => `${proc}/${esc(step)}`
export const fieldId = (proc, step, key) => `${stepId(proc, step)}/${esc(key)}`

// ---------- what can be asked: the processes, their steps, their fields ----------
const kept = new Map(), KEEP_MS = 10_000
async function stepsOf(p) {
  const k = `${T()} ${p.id}`, had = kept.get(k)
  if (had && Date.now() - had.at < KEEP_MS && process.env.PRO_BACKGROUND !== '0') return had.steps
  const { steps } = await SRC.stepsOf(p.kind, p.key)
  if (kept.size > 500) kept.clear()
  kept.set(k, { at: Date.now(), steps })
  return steps
}
// need: the words of a plan — only the processes it names have their steps read. null: all of them
async function processes(user, need) {
  const defs = (await listDefinitions()).filter((d) => !isMapSnapshot(d.id)).map((d) => ({ kind: 'def', key: d.id, name: d.name || d.id }))
  const anyMap = need === null || need.includes('@map/') || !need.includes('@def/')
  const maps = anyMap ? await import('../boards/mapBoard.js').then((m) => m.mapBoards(user)).catch((e) => { console.warn('[company data] map processes', e.message); return [] }) : []
  const list = [...defs, ...maps.map((b) => ({ kind: 'map', key: b.id, name: b.name }))].map((p) => ({ ...p, id: procId(p.kind, p.key), steps: [] }))
  const low = need?.toLowerCase(), all = need === null || (!low.includes('@def/') && !low.includes('@map/'))
  await Promise.all(list.filter((p) => all || low.includes(p.id.toLowerCase())).map(async (p) => { try { p.steps = await stepsOf(p); p.read = true } catch (e) { console.warn('[company data] steps of', p.id, e.message) } }))
  return list
}
const KIND = { text: 'text', longtext: 'longtext', number: 'number', money: 'money', date: 'date', datetime: 'datetime', choice: 'choice', multi: 'text', checkbox: 'checkbox', file: 'file', email: 'email', phone: 'phone', ref: 'text' }
const typeOf = (kind) => KINDS[kind]?.sql || 'text'
// a step's field as a column. link: where it goes in the company's tables {process, table, column, rows}; seen: this person may see that column
function fieldColumn(p, s, f, link, seen) {
  const c = seen ? link.c : null, kind = c && c.kind !== 'other' ? c.kind : KIND[f.type] || 'text'
  return { id: fieldId(p.id, s.id, f.key), label: f.name, kind, type: ['ref', 'person', 'file'].includes(kind) ? 'text' : typeOf(kind), sensitive: false, field: { proc: p.id, step: s.id, formId: s.formId, key: f.key, type: f.type, options: f.options || null, alone: alone(s, f) }, link, seen,
    ...(kind === 'choice' ? { choices: c?.choices || f.options || [] } : {}), ...(c?.unit ? { unit: c.unit } : {}), ...(c?.ref ? { ref: { table: c.ref.table } } : {}) }
}
// the one text field of a step takes a text handed in under no field's name (outbox.js saysOf): the step's other fields, to see that they are empty
const alone = (s, f) => { const mine = s.fields.filter((x) => x.key !== SRC.CASE), texts = mine.filter((x) => ['text', 'longtext'].includes(x.type)); return texts.length === 1 && texts[0].key === f.key ? mine.map((x) => x.key) : null }

// the model of the company as one person may ask of it: the cases and steps, beside the tables they may see (reached from a case by a path)
export async function catalog(user, { w = null, need = null, home: had = null } = {}) {
  const me = w || await AC.who(user), said = need === null ? null : typeof need === 'string' ? need : JSON.stringify(need)
  const conn = had ? had.conn : await DB.home(), home = { conn, down: false, cat: null, owns: new Map(), procs: [] }
  if (conn) {
    home.owns = await AC.owners(conn)
    home.procs = await q(`select p.id, p.proc_kind, p.proc_key, b.links, b.tables, b.steps from pro_sor_processes p join pro_sor_bindings b on b.process_id=p.id and b.version=p.binding_version where p.tenant_id=$1`, [T()])
    try { home.cat = had?.cat || await read(conn) } catch (e) { console.warn('[company data] read', conn.id, e.code || e.message); home.down = true }
  }
  const seen = home.cat ? AC.visible(me, home.cat, home.owns) : { schema: null, tables: [] }
  const procs = await processes(user, said), multi = procs.filter((p) => p.read).length > 1
  const linkOf = (p, s, f) => {
    const b = home.procs.find((x) => procId(x.proc_kind, x.proc_key).toLowerCase() === p.id.toLowerCase())
    const l = b?.links.find((x) => x.step === s.id && x.source === f.key && home.owns.get(x.table)?.kind === p.kind)
    if (!l) return null
    const t = home.cat && tableOf(home.cat, l.table)
    return { process: b.id, table: l.table, column: l.column, rows: b.tables?.[l.table]?.rows || 'case', t, c: t && columnOf(t, l.column) }
  }
  const fields = []
  for (const p of procs) for (const s of p.steps) for (const f of s.fields) {
    if (f.key === SRC.CASE) continue
    const link = linkOf(p, s, f), t = link?.c && seen.tables.some((x) => x.id === link.table) ? link.t : null
    fields.push(fieldColumn(p, s, f, link, !!t))
  }
  // (an amount says the column its currency is in: the field that goes to that column)
  for (const c of fields) if (c.seen && c.link.c.currency_by) { const by = columnOf(c.link.t, c.link.c.currency_by), x = by && fields.find((y) => y.seen && y.link.table === c.link.table && y.link.column === by.id); if (x) c.currency_by = x.id }
  const col = (id, ko, en, kind, more = {}) => ({ id, label: L(ko, en), kind, type: kind === 'person' ? 'text' : typeOf(kind), sensitive: false, ...more })
  const process = col('process', '프로세스', 'Process', 'choice', { choices: procs.map((p) => ({ value: p.id, label: p.name })) })
  const steps = procs.flatMap((p) => p.steps.map((s) => ({ value: stepId(p.id, s.id), label: multi ? `${s.name} (${p.name})` : s.name, name: s.name })))
  const mine = [process, col('name', '건 이름', 'Case name', 'text'), col('started_at', '시작한 때', 'Started', 'datetime')]
  const far = seen.tables.filter((t) => home.procs.some((b) => b.links.some((l) => l.table === t.id) && (b.tables?.[t.id]?.rows || 'case') === 'case')).map((t) => ({ id: t.id, label: t.label, kind: 'ref', type: 'text', sensitive: false, home: true, ref: { table: t.id } }))
  const named = (list) => list.map((c) => ({ ...c, name: c.id, virtual: true }))
  const cases = { id: CASES, name: 'cases', label: L('건', 'Cases'), title: 'name', virtual: true, columns: named([...mine,
    col('state', '상태', 'State', 'choice', { choices: [{ value: 'open', label: L('진행 중', 'Under way') }, { value: 'done', label: L('끝남', 'Finished') }] }),
    col('step', '지금 단계', 'Step now', 'choice', { choices: steps, many: true }), col('ended_at', '끝난 때', 'Finished at', 'datetime'), col('moved_at', '마지막으로 바뀐 때', 'Last changed', 'datetime'),
    col('entered_at', '지금 단계가 시작된 때', 'Current step started', 'datetime'), col('stayed_days', '지금 단계에서 지난 날수', 'Days in this step', 'number', { unit: L('일', 'days') }), col('took_days', '시작부터 걸린 날수', 'Days since it started', 'number', { unit: L('일', 'days') }), ...fields, ...far]) }
  const stepT = { id: STEPS, name: 'steps', label: L('단계', 'Steps'), title: 'name', virtual: true, columns: named([...mine,
    col('step', '단계', 'Step', 'choice', { choices: steps }), col('state', '상태', 'State', 'choice', { choices: [{ value: 'now', label: L('진행 중', 'Under way') }, { value: 'done', label: L('끝남', 'Finished') }] }),
    col('person', '담당자', 'Person in charge', 'person'), col('entered_at', '단계가 시작된 때', 'Step started', 'datetime'), col('ended_at', '끝난 때', 'Finished at', 'datetime'), col('stayed_days', '단계에서 보낸 날수', 'Days in the step', 'number', { unit: L('일', 'days') }), ...fields, ...far]) }
  return { connection: null, schema: seen.schema, virtual: true, tables: [cases, stepT, ...seen.tables], procs, fields, home, w: me }
}

// ---------- SQL ----------
// (every query here has the tenant, the person's address and their id first: INVOLVED reads $2 and $3)
export const start = (user) => { const params = [T(), user.email || '(no-email)', String(user.id)]; return { params, add: (v) => { params.push(v); return `$${params.length}` } } }
const tz = (x) => `(${x} at time zone '${ENGINE_TZ}')`
const NOT_ITEMS = `array['extra','a2ui','checkpointsChecked','${CANCEL_MARK}']`

// the cases of some processes, as rows of a CTE. all: also the ones thrown away and the ones this person can't see, told apart (gone · mine)
// old: the board doesn't show it — finished more than 30 days ago, or past the 500 that moved last (boards/service.js · mapBoard.js)
// gone: also the one thrown away, for whoever may see it (asked on its own screen)
export function basesSql(s, procs, { all = false, gone: thrown = false } = {}) {
  const old = (gone, moved) => (all ? gone : `(${gone}) or row_number() over (partition by d.id, (${gone}) order by ${moved} desc nulls last) > ${BOARD_MAX}`)
  const of = (kind) => { const l = procs.filter((p) => p.kind === kind); return l.length ? `unnest(${s.add(l.map((p) => (kind === 'def' ? p.key.toLowerCase() : p.key)))}::text[], ${s.add(l.map((p) => p.id))}::text[]) d(k, id)` : null }
  const def = of('def'), map = of('map'), kst = `(now() at time zone '${ENGINE_TZ}')`, may = all ? 'true' : thrown ? INVOLVED : `not coalesce(i.is_deleted,false) and ${INVOLVED}`, told = all ? `, coalesce(i.is_deleted,false) as gone, ${INVOLVED} as mine` : ''
  const parts = [
    def && `select i.proc_inst_id as id, d.id as process, i.proc_inst_name as name, array[i.proc_inst_id] as insts, i.proc_inst_id as inst, i.status::text = 'COMPLETED' as done, ${tz('i.start_date')} as started_at,
        case when i.status::text = 'COMPLETED' then coalesce(${tz('i.end_date')}, i.updated_at) end as ended_at, coalesce(i.updated_at, ${tz('i.start_date')}) as moved_at, i.current_activity_ids::text[] as acts,
        ${old(`i.status::text = 'COMPLETED' and coalesce(coalesce(i.end_date, i.start_date) <= ${kst} - interval '30 days', true)`, `coalesce(i.updated_at, ${tz('i.start_date')})`)} as old${told}
      from ${def} join bpm_proc_inst i on lower(i.proc_def_id) = d.k where i.tenant_id = $1 and ${may}`,
    map && `select c.id::text as id, d.id as process, coalesce(nullif(c.request->>'subject', ''), i.proc_inst_name) as name, c.instances as insts, i.proc_inst_id as inst, c.status <> 'running' or i.status::text = 'COMPLETED' as done, c.created_at as started_at,
        case when c.status <> 'running' or i.status::text = 'COMPLETED' then coalesce(${tz('i.end_date')}, i.updated_at, c.updated_at) end as ended_at, coalesce(i.updated_at, c.updated_at) as moved_at, i.current_activity_ids::text[] as acts,
        ${old(`(c.status <> 'running' or i.status::text = 'COMPLETED') and coalesce(i.updated_at, c.updated_at) <= now() - interval '30 days'`, 'coalesce(i.updated_at, c.updated_at)')} as old${told}
      from ${map} join pro_po_cases c on c.bundle = d.k join bpm_proc_inst i on i.proc_inst_id = c.instances[cardinality(c.instances)] and i.tenant_id = c.tenant_id where c.tenant_id = $1 and ${may}`,
  ].filter(Boolean)
  return parts.join('\n union all ') || `select null::text as id, null::text as process, null::text as name, null::text[] as insts, null::text as inst, false as done, null::timestamptz as started_at, null::timestamptz as ended_at, null::timestamptz as moved_at, null::text[] as acts, false as old${all ? ', false as gone, false as mine' : ''} where false`
}
const INSTS = 'insts as (select b.id, b.process, u.i as inst from base b cross join lateral unnest(b.insts) u(i))'
const stepSql = (proc, act) => `${proc} || '/' || replace(replace(${act}, '%', '%25'), '/', '%2F')`
// where every open case is now — the board's rule: what is under way, in the definition's steps; one that is in none of them is in the first
export function nowSql(s, procs) {
  const st = procs.flatMap((p) => p.steps.map((x, i) => [p.id, String(x.id), i]))
  return [`st as (select * from unnest(${s.add(st.map((x) => x[0]))}::text[], ${s.add(st.map((x) => x[1]))}::text[], ${s.add(st.map((x) => x[2]))}::int[]) x(p, a, o))`,
    `under as (select t.proc_inst_id as inst, t.activity_id as act, max(coalesce(${tz('t.start_date')}, t.updated_at)) as at, (array_agg(t.user_id order by coalesce(${tz('t.start_date')}, t.updated_at) desc nulls last))[1] as person, bool_or(t.status::text = any(${s.add(UNDERWAY)}::text[])) as going
       from base b join todolist t on t.proc_inst_id = b.inst where not b.done and t.tenant_id = $1 and ${notCancelledSql('t.')} group by 1, 2)`,
    `act as (select b.id, b.process, b.inst, a.act from base b cross join lateral unnest(b.acts) a(act) where not b.done union select b.id, b.process, b.inst, u.act from base b join under u on u.inst = b.inst and u.going where not b.done)`,
    `hit as (select a.*, st.o from act a left join st on st.p = a.process and st.a = a.act where a.act is not null and (st.a is not null or (a.process like '@map/%' and a.act <> 'intake')))`,
    `at_ as (select * from hit union all select b.id, b.process, b.inst, st.a, 0 from base b join st on st.p = b.process and st.o = 0 where not b.done and not exists (select 1 from hit h where h.id = b.id))`,
    `now_ as (select a.id, a.process, a.act, ${stepSql('a.process', 'a.act')} as step, a.o, coalesce(u.at, b.moved_at) as entered_at, u.person from at_ a join base b on b.id = a.id left join under u on u.inst = a.inst and u.act = a.act)`]
}
// the last finished hand-in of one step in every case: when it ended, its item and its fingerprint (D10 의 약속 5), and what it says as one object.
// name: a CTE. The output is {<form>: {…}}, one object under another form's id, or the values themselves (sources.js readOutput)
export function handedSql(s, name, { step, formId }) {
  const o = `case when jsonb_typeof(x.output) = 'object' then x.output else '{}'::jsonb end`, form = formId ? s.add(String(formId)) : null
  return `${name} as (select x.id, x.todo, x.ended_at, x.fp, ${form ? `case when jsonb_typeof(x.output->${form}::text) = 'object' then x.output->${form}::text else ` : ''}coalesce((select case when count(*) filter (where e.o) = 1 and bool_and(e.o or e.k = any(${NOT_ITEMS})) then (jsonb_agg(e.v) filter (where e.o))->0 end
        from (select k, v, jsonb_typeof(v) = 'object' and k <> all(${NOT_ITEMS}) and not (v ? 'url' and v ? 'name') as o from jsonb_each(${o}) j(k, v)) e), ${o})${form ? ' end' : ''} as v
      from (select distinct on (n.id) n.id, t.id::text as todo, coalesce(${tz('t.end_date')}, t.updated_at) as ended_at, t.output, md5(t.output::text) as fp from insts n join todolist t on t.proc_inst_id = n.inst
        where t.tenant_id = $1 and t.activity_id = ${s.add(String(step))} and t.status::text = 'DONE' and t.output is not null and ${notCancelledSql('t.')} order by n.id, t.end_date desc nulls last, t.updated_at desc nulls last, t.id) x)`
}
// one field of what a step handed in → {raw: jsonb, value: SQL of the column's type, null when it can't be read so} — read as types.js valueOf reads it
export function valueSql(s, c, v) {
  const f = c.field, key = s.add(f.key), blank = (x) => `(${x} is null or ${x} in ('null'::jsonb, '""'::jsonb, '[]'::jsonb))`
  let raw = `${v}->${key}::text`
  if (f.alone) raw = `case when ${f.alone.map((k) => blank(`${v}->${s.add(k)}::text`)).join(' and ')} and ${v}->'skipped' is distinct from 'true'::jsonb then ${v}->'result' else ${raw} end`
  const one = `(case when jsonb_typeof(r.r) = 'array' and jsonb_array_length(r.r) = 1 then r.r->0 else r.r end)`, obj = `jsonb_typeof(${one}) = 'object'`, text = `(${one} #>> '{}')`
  const list = f.type === 'multi' ? `(select string_agg(coalesce(${s.add(JSON.stringify(Object.fromEntries((f.options || []).map((o) => [o.value, o.label]))))}::jsonb->>x, x), ', ' order by n) from jsonb_array_elements_text(case when jsonb_typeof(r.r) = 'array' then r.r else jsonb_build_array(r.r) end) with ordinality e(x, n))` : null
  const words = list || `case when ${obj} then coalesce(${one}->>'label', ${one}->>'name') when jsonb_typeof(${one}) = 'array' then (select string_agg(x, ', ' order by n) from jsonb_array_elements_text(${one}) with ordinality e(x, n)) else ${text} end`
  const plain = `case when jsonb_typeof(${one}) in ('object', 'array') then null else ${text} end`
  let value
  switch (c.kind) {
    case 'number': case 'money': value = `pro_sor_as_number(${plain})`; break
    case 'date': value = `pro_sor_as_date(${plain})`; break
    case 'datetime': value = `pro_sor_as_time(${plain})`; break
    case 'checkbox': value = `pro_sor_as_bool(${plain})`; break
    case 'ref': case 'person': value = `substring(lower(btrim(case when ${obj} then ${one}->>'id' else ${plain} end)) from '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$')`; break
    case 'choice': {
      const to = {}, put = (k, x) => { if (!(k in to)) to[k] = x }
      for (const x of c.choices || []) put(x.value, x.value)
      for (const x of c.choices || []) put(x.label, x.value)
      for (const o of f.options || []) { const hit = (c.choices || []).find((x) => x.label === o.label); if (hit) put(o.value, hit.value) }
      const said = `btrim(case when ${obj} then coalesce(${one}->>'value', ${one}->>'label') else ${plain} end)`
      value = c.choices?.length ? `${s.add(JSON.stringify(to))}::jsonb->>(${said})` : said; break
    }
    case 'file': value = `case when ${obj} then coalesce(${one}->>'name', ${one}->>'url') else ${plain} end`; break
    default: value = `left(${words}, 20000)`
  }
  return { raw, value, blank: blank('r.r') }
}

// The cases (or steps) as a relation for query.js: one column for each thing the plan uses, and for each field how it stands —
//   ok · blank(the step left it empty) · before(the step isn't finished) · bad(it can't be read) · out(a person took it out) · na(of another process)
// uses: [{key, column, over}] — over: {ids, states, values} what the company's tables say of the cases that have it there (coverage.js)
// steps: null | 'now' | 'done' | 'both' (the rows of @steps) · cuts: how far back a process is counted, when it has more cases than are looked at at once
// only: the ids of the cases it is narrowed to (a project, one case, what everybody in a room may see)
export function relation(s, { procs, uses, rows = null, only = null, cuts = [], gone = false }) {
  const has = (id) => uses.some((u) => u.column.id === id), fields = uses.filter((u) => u.column.field), far = uses.filter((u) => u.far), base = basesSql(s, procs, { gone })
  const cut = [only && `b.id = any(${s.add(only)}::text[])`, cuts.length && sinceSql(s, cuts)].filter(Boolean), ctes = [cut.length ? `base as materialized (select * from (${base}) b where ${cut.join(' and ')})` : `base as (${base})`, INSTS]
  const needNow = rows ? rows !== 'done' : ['step', 'entered_at', 'stayed_days'].some(has)
  if (needNow || rows) ctes.push(...nowSql(s, procs))
  const by = new Map() // (process, step) → its CTE
  for (const u of fields) { const k = stepId(u.column.field.proc, u.column.field.step); if (!by.has(k)) { const name = `h${by.size}`; by.set(k, name); ctes.push(handedSql(s, name, u.column.field)) } }
  const span = (a, b) => `round((extract(epoch from (${b} - ${a})) / 86400)::numeric, 4)`
  const OWN = rows
    ? { process: 'b.process', name: 'b.name', started_at: 'b.started_at', step: 'r.step', state: 'r.state', person: `(select x.id::text from users x where x.id::text = btrim(split_part(r.person, ',', 1)) or lower(x.email) = lower(btrim(split_part(r.person, ',', 1))) limit 1)`, entered_at: 'r.entered_at', ended_at: 'r.ended_at', stayed_days: span('r.entered_at', 'coalesce(r.ended_at, now())') }
    : { process: 'b.process', name: 'b.name', started_at: 'b.started_at', state: `case when b.done then 'done' else 'open' end`, step: 'g.steps', ended_at: 'b.ended_at', moved_at: 'b.moved_at', entered_at: 'g.entered_at', stayed_days: span('g.entered_at', 'now()'), took_days: span('b.started_at', 'coalesce(b.ended_at, now())') }
  if (rows) {
    const done = `select b.id, ${stepSql('b.process', 't.activity_id')}, 'done', ${tz('t.start_date')}, coalesce(${tz('t.end_date')}, t.updated_at), t.user_id from insts n join base b on b.id = n.id join todolist t on t.proc_inst_id = n.inst
      where t.tenant_id = $1 and t.status::text = 'DONE' and ${notCancelledSql('t.')} and (exists (select 1 from st where st.p = b.process and st.a = t.activity_id) or (b.process like '@map/%' and t.activity_id <> 'intake'))`
    const now = `select id, step, 'now' as state, entered_at, null::timestamptz as ended_at, person from now_`
    ctes.push(`rows_(id, step, state, entered_at, ended_at, person) as (${[rows !== 'done' && now, rows !== 'now' && done].filter(Boolean).join(' union all ')})`)
  } else if (needNow) ctes.push(`g as (select id, array_agg(step order by o nulls last, step) as steps, min(entered_at) as entered_at from now_ group by id)`)
  const joins = [], cols = ['b.id', 'b.inst', 'b.old', 'b.name as "_name"', 'b.moved_at as "_moved"']
  if (rows) joins.push('join rows_ r on r.id = b.id'); else if (needNow) joins.push('left join g on g.id = b.id')
  for (const n of by.values()) joins.push(`left join ${n} on ${n}.id = b.id`)
  uses.forEach((u, i) => {
    const c = u.column, name = quoted(u.key)
    if (far.includes(u)) {
      joins.push(`left join unnest(${s.add(u.over.ids)}::text[], ${s.add(u.over.states)}::text[], ${s.add(u.over.values)}::text[]) o${i}(id, s, v) on o${i}.id = b.id`)
      cols.push(`case when o${i}.s = 'ok' then ${cast(c, `o${i}.v`)} end as ${name}`, `coalesce(o${i}.s, 'before') as ${quoted(`${u.key}_st`)}`)
    } else if (c.field) {
      const h = by.get(stepId(c.field.proc, c.field.step)), x = valueSql(s, c, `${h}.v`), p = s.add(c.field.proc)
      joins.push(`cross join lateral (select ${x.raw} as r) r${i}`, `cross join lateral (select ${x.value.replace(/\br\.r\b/g, `r${i}.r`)} as v, ${x.blank.replace(/\br\.r\b/g, `r${i}.r`)} as e) v${i}`)
      if (u.when) cols.push(`${h}.ended_at as ${quoted(`${u.key}_at`)}`)
      const own = `case when ${h}.id is null then 'before' when v${i}.e then 'blank' when v${i}.v is null then 'bad' else 'ok' end`
      if (u.over?.ids.length) {
        joins.push(`left join unnest(${s.add(u.over.ids)}::text[], ${s.add(u.over.states)}::text[], ${s.add(u.over.values)}::text[]) o${i}(id, s, v) on o${i}.id = b.id`)
        cols.push(`case when b.process <> ${p} or o${i}.s = 'out' then null when o${i}.s = 'ok' then ${cast(c, `o${i}.v`)} else v${i}.v end as ${name}`, `case when b.process <> ${p} then 'na' when o${i}.s = 'out' then 'out' when o${i}.s = 'ok' then case when o${i}.v is null then 'blank' else 'ok' end else ${own} end as ${quoted(`${u.key}_st`)}`)
      } else cols.push(`case when b.process = ${p} then v${i}.v end as ${name}`, `case when b.process <> ${p} then 'na' else ${own} end as ${quoted(`${u.key}_st`)}`)
    } else cols.push(`${OWN[c.id]} as ${name}`)
  })
  return `(with ${ctes.join(',\n')} select ${cols.join(', ')} from base b ${joins.join('\n ')})`
}
const cast = (c, x) => (c.type === 'text' ? x : `(${x})::${c.type}`)

// the cases of a plan with the last finished hand-in of each step, newest first: what the company's tables are asked about (coverage.js)
//   → {rows: [{id, name, inst, mine, gone, <n>: [todo, ended_at] …}], total}
export async function units(c, user, procs, steps, { all = false, limit = 100_000 } = {}) {
  const s = start(user), ctes = [`base as (${basesSql(s, procs, { all })})`, INSTS]
  steps.forEach((x, i) => ctes.push(`h${i} as (select distinct on (n.id) n.id, t.id::text as todo, coalesce(${tz('t.end_date')}, t.updated_at) as ended_at from insts n join todolist t on t.proc_inst_id = n.inst
    where t.tenant_id = $1 and t.activity_id = ${s.add(String(x))} and t.status::text = 'DONE' and t.output is not null and ${notCancelledSql('t.')} order by n.id, t.end_date desc nulls last, t.updated_at desc nulls last, t.id)`))
  const { rows } = await c.query(`with ${ctes.join(',\n')} select b.id, b.name, b.inst${all ? ', b.gone, b.mine' : ''}, b.moved_at::text as moved, count(*) over()::int as total${steps.map((_, i) => `, h${i}.todo as t${i}, h${i}.ended_at as e${i}`).join('')} from base b ${steps.map((_, i) => `left join h${i} on h${i}.id = b.id`).join(' ')} ${all && steps.length ? `where ${steps.map((_, i) => `h${i}.id is not null`).join(' or ')}` : ''} order by b.moved_at desc nulls last, b.id limit ${limit}`, s.params)
  return { rows: rows.map((r) => ({ id: r.id, name: r.name, inst: r.inst, mine: r.mine ?? true, gone: r.gone ?? false, done: Object.fromEntries(steps.map((x, i) => [x, r[`t${i}`] ? { todo: r[`t${i}`], at: r[`e${i}`] } : null]).filter(([, v]) => v)) })), total: rows[0]?.total || 0, last: rows.length ? { at: rows.at(-1).moved, id: rows.at(-1).id } : null }
}
// cuts: [{process, at, id}] — the last case units() came to. In its order: the ones that moved later, and of the same time the ones before it
const sinceSql = (s, cuts) => cuts.map((k) => { const at = `${s.add(k.at)}::timestamptz`, same = `b.moved_at is not distinct from ${at} and b.id <= ${s.add(k.id)}`; return `(b.process <> ${s.add(k.process)} or ${k.at ? `b.moved_at > ${at}` : 'b.moved_at is not null'} or (${same}))` }).join(' and ')
// how many of the cases this person sees are counted so → {of, n}
export async function counted(c, user, procs, cuts) {
  const s = start(user)
  return (await c.query(`select count(*)::int as of, count(*) filter (where ${sinceSql(s, cuts)})::int as n from (${basesSql(s, procs)}) b`, s.params)).rows[0]
}
// what the steps of some cases say, by the same reading → Map(case → {<column id>: {st, v}})
// (at: when the step it is written in last ended)
export async function values(c, user, procs, columns, ids, { gone = false } = {}) {
  const s = start(user), uses = columns.map((column, i) => ({ key: `f${i}`, column, when: true })), rel = relation(s, { procs, uses, only: ids, gone })
  const { rows } = await c.query(`select s.id${uses.map((u) => `, s.${u.key}::text as ${u.key}, s.${u.key}_st as ${u.key}_st, s.${u.key}_at as ${u.key}_at`).join('')} from ${rel} s`, s.params)
  return new Map(rows.map((r) => [r.id, Object.fromEntries(uses.map((u) => [u.column.id, { st: r[`${u.key}_st`], v: r[u.key], at: r[`${u.key}_at`] }]))]))
}
// the cases one person may see, of some processes → [{id, process, inst, name, moved, done}], the one that moved last first
export async function casesOf(c, user, procs, { gone = false, only = null, limit = 100_000 } = {}) {
  const s = start(user), base = basesSql(s, procs, { gone })
  return (await c.query(`select b.id, b.process, b.inst, b.name, b.done, b.moved_at as moved, count(*) over()::int as total from (${base}) b ${only ? `where b.id = any(${s.add(only)}::text[])` : ''} order by b.moved_at desc nulls last, b.id limit ${Number(limit)}`, s.params)).rows
}
export const caseUrl = (inst) => `/routines/${encodeURIComponent(inst)}/work`
