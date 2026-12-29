// 회사 자료 — 회사 테이블에서 사람이 지운 행과 「다시 넣기」(change data-ask-anywhere, design D12 · DG-20). 관리하는 사람만 한다.
// 변경 기록에 남은 지운 때의 값으로 같은 번호의 행을 다시 만든다. 기록이 없으면 단계에 적힌 값으로 만들고 그렇게 말한다. 지워진 값(erased)은 돌아오지 않는다.
// 손으로 더했던 행(hand:)은 건이 아니라서 여기에 세지 않는다. 모아 보는 테이블에서 뺀 행은 gather.js taken · back 이다.
import { config } from '../../config.js'
import { q } from '../supa.js'
import { namesOf } from '../people.js'
import { L } from './say.js'
import * as DB from './db.js'
import * as O from './origin.js'
import * as R from './rows.js'
import * as SRC from './sources.js'
import * as B from './bind.js'
import { fresh } from './source.js'
import { own, at, cast, titleOf } from './catalog.js'
import { names as namesThen } from './was.js'
import { err, quoted, valueOf, UUID } from './types.js'

const forbid = () => err(403, L('뺀 행은 관리하는 사람만 보고 다시 넣을 수 있어요.', 'Only the managers can see and put back what was taken out.'), 'forbidden')
const nameless = () => L('(이름 없음)', '(no name)')
// the rows a case made and a person deleted, with what the log kept of each → [{case_id, row, old, seq, gone_at, actor, actor_name}]
const goneRows = async (c, a, row = null) => (await c.query(`select k.case_id, k.row_id::text as row, d.old, d.seq::text as seq, d.at as gone_at, d.via, d.actor::text as actor, d.actor_name
    from ${quoted(DB.sysOf(a.conn))}.cases k left join ${at(a.cat, a.t)} s on s.id = k.row_id
    left join lateral (select l.old, l.seq, l.at, x.via, x.actor, x.actor_name from ${quoted(DB.sysOf(a.conn))}.log l left join ${quoted(DB.sysOf(a.conn))}.acts x on x.id = l.act where l.table_id = $1 and l.row_id = k.row_id and l.op = 'D' order by l.seq desc limit 1) d on true
    where k.table_id = $1 and s.id is null and k.case_id not like 'hand:%' and ($2::uuid is null or k.row_id = $2) order by d.at desc nulls last limit 500`, [a.t.id, row])).rows.filter((r) => r.via !== 'merge')
const open = async (user, tableId) => { const a = await R.open(user, null, tableId); if (a.conn.kind === 'outside' || !a.may.manage) throw forbid(); return a }
const title = (a, then, r) => { const t = titleOf(a.t); for (const [k, v] of Object.entries(r.old || {})) if (t && then.column(k, r.seq)?.id === t.id && v !== null) return String(v); return null }

export async function taken(user, tableId) {
  const a = await open(user, tableId)
  let then
  const rows = await DB.tx(a.conn, { role: 'own', readOnly: true }, async (c) => { then = await namesThen(c, a.conn, a.t); return goneRows(c, a) })
  const one = [...new Map(rows.map((r) => [r.row, r])).values()], who = await namesOf([...new Set(one.map((r) => r.actor).filter(Boolean))])
  const names = new Map((await q(`select i.proc_inst_id as id, i.proc_inst_name as name, i.proc_inst_id as inst from bpm_proc_inst i where i.tenant_id=$1 and i.proc_inst_id = any($2) union all select p.id::text, p.request->>'subject', p.instances[1] from pro_po_cases p where p.tenant_id=$1 and p.id::text = any($2)`, [config.tenantId, one.map((r) => r.case_id)])).map((r) => [r.id, r]))
  return { list: one.map((r) => ({ row: r.row, name: title(a, then, r) || names.get(r.case_id)?.name || nameless(), url: names.get(r.case_id)?.inst ? O.caseUrl(names.get(r.case_id).inst) : null, by: who[r.actor] || r.actor_name || null, at: r.gone_at, kept: !!r.old })) }
}

export async function back(user, tableId, rowId) {
  const a = await open(user, tableId)
  if (!UUID.test(String(rowId))) throw forbid()
  // what the steps say of it, where the log no longer has the row (read before the row is held: it is another database)
  const steps = async (r) => {
    const o = a.owns, p = o ? await B.processOf(o.kind, o.key) : null, [b] = p?.binding_version ? await q('select * from pro_sor_bindings where process_id=$1 and version=$2', [p.id, p.binding_version]) : [], vals = new Map()
    for (const c of own(a.t)) {
      let best = null
      for (const l of (b?.links || []).filter((x) => x.table === a.t.id && x.column === c.id && !x.source.startsWith('$row:'))) {
        const g = l.source === SRC.CASE ? await caseName(user, r.case_id) : (await fresh(user, a.w, a.conn, p, c, l, [r.case_id])).get(r.case_id)
        if (g && g.v !== null && !(best && new Date(best.at || 0) > new Date(g.at || 0))) best = g
      }
      if (best) vals.set(c, best.v)
    }
    return vals
  }
  const first = await DB.tx(a.conn, { role: 'own', readOnly: true }, (c) => goneRows(c, a, rowId))
  if (!first.length) throw err(404, L('이미 다시 들어왔거나 없는 행이에요. 다시 열어 주세요.', 'It is already back, or it is gone. Open the list again.'), 'not_found')
  const old = first[0].old ? null : await steps(first[0]), notes = [], lost = []
  if (old) notes.push(L('지운 때의 기록이 없어서 지금 단계에 적힌 값으로 넣었어요.', 'There is no record of the row as it was, so it was made from what the steps say now.'))
  let name = null
  await DB.patient(() => DB.tx(a.conn, { role: 'own', act: { via: 'hand', actor: user.id, name: user.name } }, async (c) => {
    // (two who press at once: only the first puts it in)
    await c.query("select pg_advisory_xact_lock(hashtextextended($1, 0))", [`sor-back:${rowId}`])
    const [r] = await goneRows(c, a, rowId)
    if (!r) throw err(409, L('다른 사람이 먼저 다시 넣었어요.', 'Someone else put it back first.'), 'changed')
    const then = await namesThen(c, a.conn, a.t), erased = new Set((await c.query(`select e.col from ${quoted(DB.sysOf(a.conn))}.erased_of($1, $2::uuid) e`, [a.t.id, rowId])).rows.map((x) => x.col)), vals = old || new Map()
    if (!old) for (const [k, v] of Object.entries(r.old)) {
      const c_ = own(a.t).find((x) => x.id === then.column(k, r.seq)?.id)
      if (!c_) continue
      const got = valueOf(c_, v)
      if (got.ok) vals.set(c_, got.value); else lost.push(c_.label)
    }
    for (const c_ of [...vals.keys()]) if (erased.has(c_.id)) vals.delete(c_)
    const need = own(a.t).filter((c_) => c_.required && (vals.get(c_) ?? null) === null)
    if (need.length) throw err(422, L(`꼭 채워야 하는 「${need.map((x) => x.label).join(' · ')}」의 값이 없어서 다시 넣지 못했어요.`, `"${need.map((x) => x.label).join(', ')}" is required and has no value, so it wasn't put back.`), 'required')
    const cols = [...vals.keys()], made = r.old?.created_at || null
    await c.query(`insert into ${at(a.cat, a.t)} (id${made ? ', created_at' : ''}${cols.map((x) => `, ${quoted(x.name)}`).join('')}) values ($1::uuid${made ? ', $2::timestamptz' : ''}${cols.map((x, i) => `, ${cast(x, i + (made ? 3 : 2))}`).join('')})`, [rowId, ...(made ? [made] : []), ...cols.map((x) => (x.kind === 'file' && vals.get(x) ? JSON.stringify(vals.get(x)) : vals.get(x)))])
    name = title(a, then, r) || (titleOf(a.t) && vals.get(titleOf(a.t))) || nameless()
  })).catch((e) => { throw e.code === '23505' ? err(422, L('같은 값을 둘 수 없는 열에 같은 값의 행이 이미 있어서 다시 넣지 못했어요.', 'A row with the same value is already there in a column that takes each value once, so it was not put back.'), 'value') : R.explain(e, a.t) })
  if (lost.length) notes.push(L(`그 뒤에 열이 바뀌어 「${lost.join(' · ')}」의 값은 넣지 못했어요.`, `The columns have changed since, so "${lost.join(', ')}" was left empty.`))
  await q(`insert into pro_sor_changes (tenant_id, connection_id, state, kind, ops, tables, result, asked_by, decided_by, decided_at) values ($1,$2,'applied','row','[]','{}',$3,$4,$4,now())`, [config.tenantId, a.conn.id, JSON.stringify({ done: [L(`「${a.t.label}」에 「${name}」 행을 다시 넣음`, `Put the row "${name}" back into "${a.t.label}"`)], notes, of: a.owns ? [a.owns] : [] }), user.id])
  return { ok: true, id: String(rowId), notes }
}
async function caseName(user, id) {
  const [r] = await q(`select coalesce((select nullif(p.request->>'subject', '') from pro_po_cases p where p.tenant_id=$1 and p.id::text=$2), (select i.proc_inst_name from bpm_proc_inst i where i.tenant_id=$1 and i.proc_inst_id=$2)) as v`, [config.tenantId, id])
  return r?.v ? { v: r.v, at: 0 } : null
}
