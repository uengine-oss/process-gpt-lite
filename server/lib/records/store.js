// 업무 원장 — 저장(design.md R1 · R2). 이벤트를 덧붙이고 접은 상태를 같은 트랜잭션에서 고친다.
//   · 쓰는 쪽은 모두 원장 줄(pro_records)을 잠근 뒤에 덧붙인다 → 이벤트의 차례(seq)가 커밋 차례와 같다. 서버가 몇 대든 그대로다.
//   · (record_id, key) 가 같으면 한 번만 들어간다 → 같은 일을 두 번 받아도 한 번.
//   · 접은 상태(objects · issues · cases · DB 저장소의 표)는 언제든 이벤트에서 다시 만든다(rebuild).
import { pool, q } from '../supa.js'
import { L } from '../lang.js'
import * as F from './fold.js'
import * as TB from './table.js'

const err = (status, message, code) => Object.assign(new Error(message), { status, code })
export const isMissing = (e) => e?.code === '42P01' || e?.code === '42703' && /record/.test(e.message || '')

export async function tx(fn) {
  const c = await pool.connect()
  try {
    await c.query('begin')
    const out = await fn(c)
    await c.query('commit')
    return out
  } catch (e) { await c.query('rollback').catch(() => {}); throw e } finally { c.release() }
}
// the record's line, held to the end of the transaction
export async function lockRecord(c, id) {
  const { rows: [r] } = await c.query('select * from pro_records where id=$1 for update', [id])
  if (!r) throw err(404, L('업무 기록을 찾지 못했어요.', "I couldn't find those records."), 'not_found')
  return r
}
export async function mappingOf(c, rec, version = rec.mapping_version) {
  const run = c?.query ? async (s, p) => (await c.query(s, p)).rows : q
  const [m] = await run('select * from pro_record_mappings where record_id=$1 and version=$2', [rec.id, version])
  return m || null
}

const EV = `e.seq::float8 as seq, e.id, e.key, e.kind, e.at, e.started_at, e.actor, e.actor_kind, e.case_id, e.inst_id, e.step_id, e.step_name, e.todo_id, e.rev, e.mapping_version, e.body,
  coalesce((select jsonb_agg(jsonb_build_object('object_id', d.object_id, 'type', d.type, 'vals', d.vals, 'base', d.base, 'bad', d.bad) order by d.type, d.object_id) from pro_record_event_data d where d.event_id = e.id), '[]'::jsonb) as data`
export async function eventsOf(c, recordId, { after = 0, upTo = null, objects = null, limit = null } = {}) {
  const p = [recordId, after]
  let where = 'e.record_id=$1 and e.seq > $2'
  if (upTo !== null) { p.push(upTo); where += ` and e.seq <= $${p.length}` }
  if (objects) { p.push(objects); where += ` and e.id in (select event_id from pro_record_event_data where record_id=$1 and object_id = any($${p.length}::uuid[]))` }
  return (await c.query(`select ${EV} from pro_record_events e where ${where} order by e.seq${limit ? ` limit ${Number(limit)}` : ''}`, p)).rows
}

const objOf = (r) => ({ id: r.id, type: r.type, vals: r.vals, meta: r.meta, active: r.active, gone: r.gone, merged_into: r.merged_into, via: r.via, cases: r.cases, seq: Number(r.seq), created_at: r.created_at, created_by: r.created_by })
const caseRow = (r) => ({ case_id: r.case_id, state: r.state, rev: r.rev, links: r.links, insts: r.insts, started_at: r.started_at, ended_at: r.ended_at })

// One locked piece of work on a record. What an event touches is loaded when it is needed, folded with the same function a rebuild uses, and
// written back once at the end.
export class Session {
  constructor(c, rec) { this.c = c; this.rec = rec; this.state = F.emptyState(); this.appended = 0; this.names = new Map(); this.known = { objects: new Set(), cases: new Set() }; this.before = new Map() }
  static async open(c, id) {
    const s = new Session(c, await lockRecord(c, id))
    for (const r of (await c.query('select key, kind, object_id, field, detail, seq from pro_record_issues where record_id=$1', [id])).rows) s.state.issues.set(r.key, { ...r, seq: Number(r.seq) })
    s.issuesBefore = new Map([...s.state.issues].map(([k, v]) => [k, JSON.stringify(v)]))
    s.mapping = (await mappingOf(c, s.rec))?.mapping || null
    await s.catchBacklog()
    return s
  }
  async loadObjects(ids) {
    let want = [...new Set(ids)].filter((id) => id && !this.known.objects.has(id))
    while (want.length) {
      want.forEach((id) => this.known.objects.add(id))
      const { rows } = await this.c.query('select * from pro_record_objects where record_id=$1 and id = any($2::uuid[])', [this.rec.id, want])
      for (const r of rows) this.state.objects.set(r.id, objOf(r))
      want = rows.map((r) => r.merged_into).filter((id) => id && !this.known.objects.has(id))
    }
  }
  async loadCases(ids) {
    const want = [...new Set(ids)].filter((id) => id && !this.known.cases.has(id))
    if (!want.length) return
    want.forEach((id) => this.known.cases.add(id))
    for (const r of (await this.c.query('select * from pro_record_cases where record_id=$1 and case_id = any($2)', [this.rec.id, want])).rows) this.state.cases.set(r.case_id, caseRow(r))
  }
  // the cases a batch is about, with every object they point at
  async preload(caseIds) {
    await this.loadCases(caseIds)
    const ids = []
    for (const id of caseIds) { const c = this.state.cases.get(id); if (c) ids.push(...Object.values(c.links)) }
    for (const o of this.mapping?.objects || []) if (o.per === 'case') for (const id of caseIds) ids.push(F.caseObjectId(this.rec.id, o.type, id))
    await this.loadObjects(ids)
  }
  async needs(ev) {
    await this.loadObjects([...(ev.data || []).map((d) => d.object_id), ...(ev.body?.similar || []).flat(), ev.body?.from, ev.body?.into])
    const cases = [ev.case_id, ...(ev.kind === 'merge' ? this.state.objects.get(ev.body.from)?.cases || [] : [])]
    if (ev.kind === 'case') {
      const { rows } = await this.c.query('select id, cases from pro_record_objects where record_id=$1 and $2 = any(cases)', [this.rec.id, ev.case_id])
      await this.loadObjects(rows.map((r) => r.id))
      cases.push(...rows.flatMap((r) => r.cases))
    }
    // whether every case of an object was cancelled is asked whenever it is written
    for (const d of ev.data || []) cases.push(...(this.state.objects.get(F.finalId(this.state, d.object_id))?.cases || []))
    await this.loadCases(cases)
  }
  // events another writer appended without folding them
  async catchBacklog() {
    const list = await eventsOf(this.c, this.rec.id, { after: Number(this.rec.folded_seq) })
    for (const ev of list) await this.fold(ev)
  }
  async fold(ev) { await this.needs(ev); F.apply(this.state, ev); this.rec.folded_seq = ev.seq }

  // → the event with its seq, or null when it was already there
  async append(ev) {
    const e = { schema: 1, rev: 1, actor_kind: 'person', at: new Date().toISOString(), body: {}, data: [], ...ev }
    const { rows: [row] } = await this.c.query(`insert into pro_record_events (tenant_id, record_id, key, schema, kind, at, started_at, actor, actor_kind, case_id, inst_id, step_id, step_name, todo_id, rev, mapping_version, body)
        values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17) on conflict (record_id, key) do nothing returning seq::float8 as seq, id, at, started_at`,
    [this.rec.tenant_id, this.rec.id, e.key, e.schema, e.kind, e.at, e.started_at || null, e.actor || null, e.actor_kind, e.case_id || null, e.inst_id || null, e.step_id || null, e.step_name || null, e.todo_id || null, e.rev, this.rec.mapping_version, JSON.stringify(e.body)])
    if (!row) return null
    for (const d of e.data) {
      await this.c.query('insert into pro_record_event_data (event_id, record_id, object_id, type, vals, base, bad) values ($1,$2,$3,$4,$5,$6,$7)',
        [row.id, this.rec.id, d.object_id, d.type, JSON.stringify(d.vals || {}), d.base ? JSON.stringify(d.base) : null, d.bad && Object.keys(d.bad).length ? JSON.stringify(d.bad) : null])
    }
    this.appended++
    const full = { ...e, ...row }
    await this.fold(full)
    return full
  }

  // the objects of a shared kind that are the same one: exactly equal on every item a person said makes it the same
  async exact(type, identity) {
    const flat = Object.entries(identity)
    const here = [...this.state.objects.values()].filter((o) => o.type === type && o.active && flat.every(([k, v]) => F.same(o.vals[k] ?? '', v)))
    const { rows } = await this.c.query('select id from pro_record_objects where record_id=$1 and type=$2 and active and vals @> $3::jsonb order by created_at, id limit 5', [this.rec.id, type, JSON.stringify(identity)])
    await this.loadObjects(rows.map((r) => r.id))
    const list = [...here, ...rows.map((r) => this.state.objects.get(r.id))].filter((o) => o?.active && flat.every(([k, v]) => F.same(o.vals[k] ?? '', v)))
    return list.sort((a, b) => new Date(a.created_at) - new Date(b.created_at) || (a.id < b.id ? -1 : 1))[0] || null
  }
  // names of the live objects of a kind, for the look-alikes
  async namesOf(type, key) {
    const k = `${type} ${key}`
    if (!this.names.has(k)) {
      const { rows } = await this.c.query('select id, vals ->> $3 as name from pro_record_objects where record_id=$1 and type=$2 and active and vals ? $3', [this.rec.id, type, key])
      this.names.set(k, new Map(rows.map((r) => [r.id, r.name])))
    }
    const m = this.names.get(k)
    for (const o of this.state.objects.values()) if (o.type === type) { if (o.active && o.vals[key]) m.set(o.id, String(o.vals[key])); else m.delete(o.id) }
    return m
  }

  async flush() {
    const { c, rec, state } = this
    const objects = [...state.touched].map((id) => state.objects.get(id))
    for (let i = 0; i < objects.length; i += 500) {
      await c.query(`insert into pro_record_objects (record_id, id, type, vals, meta, active, gone, merged_into, via, cases, seq, created_at, created_by)
          select $1, x.id, x.type, x.vals, x.meta, x.active, x.gone, x.merged_into, x.via, array(select jsonb_array_elements_text(x.cases)), x.seq, x.created_at, x.created_by
          from jsonb_to_recordset($2::jsonb) as x(id uuid, type text, vals jsonb, meta jsonb, active boolean, gone text, merged_into uuid, via text, cases jsonb, seq bigint, created_at timestamptz, created_by uuid)
          on conflict (record_id, id) do update set vals=excluded.vals, meta=excluded.meta, active=excluded.active, gone=excluded.gone, merged_into=excluded.merged_into, cases=excluded.cases, seq=excluded.seq`,
      [rec.id, JSON.stringify(objects.slice(i, i + 500))])
    }
    for (const id of state.casesTouched) {
      const x = state.cases.get(id)
      await c.query(`insert into pro_record_cases (record_id, case_id, state, rev, links, insts, started_at, ended_at) values ($1,$2,$3,$4,$5,$6,$7,$8)
          on conflict (record_id, case_id) do update set state=excluded.state, rev=excluded.rev, links=excluded.links, insts=excluded.insts, started_at=excluded.started_at, ended_at=excluded.ended_at`,
      [rec.id, id, x.state, x.rev, JSON.stringify(x.links), x.insts, x.started_at, x.ended_at])
    }
    const gone = [...this.issuesBefore.keys()].filter((k) => !state.issues.has(k))
    if (gone.length) await c.query('delete from pro_record_issues where record_id=$1 and key = any($2)', [rec.id, gone])
    for (const [k, x] of state.issues) {
      if (this.issuesBefore.get(k) === JSON.stringify(x)) continue
      await c.query(`insert into pro_record_issues (record_id, key, kind, object_id, field, detail, seq) values ($1,$2,$3,$4,$5,$6,$7)
          on conflict (record_id, key) do update set kind=excluded.kind, object_id=excluded.object_id, field=excluded.field, detail=excluded.detail, seq=excluded.seq`,
      [rec.id, k, x.kind, x.object_id, x.field, JSON.stringify(x.detail), x.seq])
    }
    if (rec.store === 'db' && objects.length && this.mapping) await TB.upsert(c, rec, this.mapping, objects)
    await c.query('update pro_records set folded_seq=$2, updated_at=case when folded_seq <> $2 then now() else updated_at end where id=$1', [rec.id, rec.folded_seq])
    state.touched.clear(); state.casesTouched.clear()
    this.issuesBefore = new Map([...state.issues].map(([k, v]) => [k, JSON.stringify(v)]))
  }
}

// one locked change: open → do → write back, all or nothing
export const change = (recordId, fn) => tx(async (c) => { const s = await Session.open(c, recordId); const out = await fn(s); await s.flush(); return out })

// the state made again from the events alone
export async function rebuild(recordId) {
  return tx(async (c) => {
    const rec = await lockRecord(c, recordId)
    const s = new Session(c, rec)
    s.mapping = (await mappingOf(c, rec))?.mapping || null
    const state = F.fold(await eventsOf(c, rec.id))
    for (const t of ['pro_record_objects', 'pro_record_issues', 'pro_record_cases']) await c.query(`delete from ${t} where record_id=$1`, [rec.id])
    if (rec.store === 'db') await TB.clear(c, rec)
    s.state = state
    s.issuesBefore = new Map()
    state.touched = new Set(state.objects.keys()); state.casesTouched = new Set(state.cases.keys())
    const { rows: [{ m }] } = await c.query('select coalesce(max(seq), 0)::float8 as m from pro_record_events where record_id=$1', [rec.id])
    rec.folded_seq = m
    await s.flush()
    return { objects: state.objects.size, seq: m }
  })
}
export async function storedState(c, recordId) {
  const run = async (s) => (c ? (await c.query(s, [recordId])).rows : q(s, [recordId]))
  return {
    objects: new Map((await run('select * from pro_record_objects where record_id=$1')).map((r) => [r.id, objOf(r)])),
    issues: new Map((await run('select key, kind, object_id, field, detail, seq from pro_record_issues where record_id=$1')).map((r) => [r.key, { ...r, seq: Number(r.seq) }])),
    cases: new Map((await run('select * from pro_record_cases where record_id=$1')).map((r) => [r.case_id, caseRow(r)])),
  }
}

// some objects as they were when the record stood at `seq` (what a sheet was opened with)
export async function objectsAt(c, recordId, seq, ids) {
  let all = [...new Set(ids)]
  for (let i = 0; i < 5; i++) {
    const { rows } = await c.query('select id from pro_record_objects where record_id=$1 and merged_into = any($2::uuid[]) and not id = any($2::uuid[])', [recordId, all])
    if (!rows.length) break
    all = [...all, ...rows.map((r) => r.id)]
  }
  return all.length ? F.fold(await eventsOf(c, recordId, { upTo: seq, objects: all })).objects : new Map()
}
