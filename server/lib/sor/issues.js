// 회사 자료 — 「확인할 것」: 사람이 정해야 하는 것(data-architecture.md 5 · 8절). 버리는 값은 없다.
//   two     사람이 고친 값과 단계의 값이 다름        bad      그 칸에 넣을 수 없는 값          no_row  고른 행이 없음
//   need    꼭 채울 칸이 비어 행을 만들지 못함        same     이름이 비슷한 행이 있음          loose   이어지지 않은 칸(더 묻지 않는다. 옛 서버가 남긴 것은 보이지 않는다)
//   no_column · no_table · not_owner · row_gone      이음이나 테이블이 달라져 넣지 못함
import { config } from '../../config.js'
import { q } from '../supa.js'
import { namesOf } from '../people.js'
import { L } from './say.js'
import * as DB from './db.js'
import * as AC from './access.js'
import * as R from './rows.js'
import { read, tableOf, columnOf, own, titleOf, at, show, selectList } from './catalog.js'
import { err, quoted, valueOf, same, UUID } from './types.js'
import { nudge, leave } from './outbox.js'

const T = () => config.tenantId
export async function list(user, { process = null, table = null } = {}, given = {}) {
  const conn = await DB.home()
  if (!conn) return []
  const rows = await q(`select i.*, p.title as process, p.proc_kind, p.proc_key from pro_sor_issues i left join pro_sor_processes p on p.id=i.process_id where i.tenant_id=$1 and i.state='open' and i.kind <> 'loose' and ($2::text is null or i.process_id::text=$2) and ($3::text is null or i.table_id=$3) order by i.created_at desc limit 500`, [T(), process, table])
  if (!rows.length) return []
  const w = given.w || await AC.who(user), cat = given.cat || await read(conn), owns = await AC.owners(conn), cases = new Set(w.cases)
  const names = await namesOf([...new Set(rows.map((r) => r.detail.by).filter(Boolean))])
  // (a row not made yet has no name to go by: the case's own — what its title would be)
  const called = new Map((await q(`select k.id, coalesce((select coalesce(nullif(c.request->>'subject', ''), i.proc_inst_name) from pro_po_cases c join bpm_proc_inst i on i.proc_inst_id = c.instances[1] where c.tenant_id=$1 and c.id::text = k.id limit 1), (select i.proc_inst_name from bpm_proc_inst i where i.tenant_id=$1 and i.proc_inst_id = k.id limit 1)) as name from unnest($2::text[]) k(id)`, [T(), [...new Set(rows.filter((r) => r.kind === 'need' && r.case_id).map((r) => r.case_id))]])).map((r) => [r.id, r.name]))
  const out = [], ask = new Map(), point = await AC.pointers(w, cat, owns), to = (c) => { const { ref, ...x } = point(c); return { ...x, ref: ref?.table || null } }
  for (const r of rows) {
    const t = r.table_id && tableOf(cat, r.table_id), manage = r.proc_key ? AC.keeps(w, r.proc_kind, r.proc_key) : w.admin
    // about a link: whoever keeps the process. About a row: the managers of that table, and the ones of that case who may see the table (both values
    // of a clash are shown whole to them) — being in the case opens no table that is closed to them
    const may = t ? AC.over(w, t, owns.get(t.id)) : { sees: 'none', manage }
    if (['no_table', 'no_column', 'not_owner'].includes(r.kind) ? !manage : !(may.manage || (cases.has(r.case_id) && may.sees !== 'none'))) continue
    const named = t && may.sees !== 'none' ? { id: t.id, label: t.label } : !t && r.detail.table ? { id: null, label: r.detail.table } : null
    const c = named?.id && r.detail.column ? columnOf(t, r.detail.column) : null
    const x = { id: r.id, kind: r.kind, case: r.case_id, at: r.detail.at || r.created_at, process: r.process, step: r.detail.stepName || r.detail.step || null, who: names[r.detail.by] || null, table: named, row: r.row_id, name: r.detail.name || null, sent: r.detail.sent ?? null, now: r.detail.now ?? null, fields: r.detail.fields || r.detail.names || [],
      ...(c ? { column: { id: c.id, label: c.label, kind: c.kind, choices: c.choices, unit: c.unit, ...to(c) } } : {}), ...(r.kind === 'need' && t ? { of: called.get(r.case_id) || null, missing: (r.detail.missing || []).map((k) => columnOf(t, k)).filter(Boolean).map((k) => ({ id: k.id, label: k.label, kind: k.kind, choices: k.choices, unit: k.unit, ...to(k) })), refused: !!r.detail.refused, was: r.detail.was || {} } : {}), ...(r.kind === 'loose' ? { source: r.detail.source } : {}), ...(r.kind === 'same' ? { with: r.detail.with } : {}) }
    out.push(x)
    for (const id of [r.row_id, r.detail.with]) if (id && named?.id) ask.set(t.id, (ask.get(t.id) || new Set()).add(id))
  }
  // the rows they are about, as this person may see them: of a table seen by case, another case's row is not told (a look-alike of it is its managers' to settle)
  const about = new Map()
  for (const [tid, ids] of ask) {
    const t = tableOf(cat, tid), may = AC.over(w, t, owns.get(tid)), title = titleOf(t), few = own(t).filter((c) => c !== title && !c.sensitive && !c.ref && !['longtext', 'file', 'other'].includes(c.kind)).slice(0, 3), params = [[...ids]]
    const mine = may.manage ? 'true' : AC.mineSql(conn, t, w, 's', params)
    for (const r of (await DB.tx(conn, { readOnly: true }, (c) => c.query(`select s.id::text as id, ${mine} as mine, ${title ? `${show(title, 's.')}::text` : 'null'} as "_t"${few.length ? `, ${selectList(few, 's.')}` : ''} from ${at(cat, t)} s where s.id = any($1::uuid[])`, params))).rows) if (may.sees === 'all' || r.mine) about.set(r.id, { id: r.id, title: r.mine || !title?.sensitive ? r._t || L('(이름 없음)', '(no name)') : L('(가려짐)', '(hidden)'), cells: few.filter((c) => r[c.name] !== null).map((c) => ({ label: c.label, value: c.choices?.find((x) => x.value === r[c.name])?.label ?? r[c.name], unit: c.unit })) })
  }
  return out.filter((x) => x.kind !== 'same' || (about.has(x.row) && about.has(x.with))).map((x) => ({ ...x, about: about.get(x.row) || null, other: x.with ? about.get(x.with) || null : null }))
}

// take: keep (그대로 두기) · sent (단계의 값) · value (적은 값, {value}) · fill (빈 칸 채우기, {vals}) · merge ({into}) · apart (다른 대상)
export async function answer(user, id, { take, value = null, vals = null, into = null }) {
  const mine = (await list(user)).find((x) => x.id === id)
  if (!mine) throw err(404, L('이미 처리됐거나 볼 수 없는 항목이에요.', 'This was already handled, or you cannot see it.'), 'not_found')
  const conn = await DB.home(), cat = await read(conn), t = mine.table?.id && tableOf(cat, mine.table.id), [raw] = await q('select * from pro_sor_issues where id=$1', [id])
  const act = { via: 'hand', actor: user.id, name: user.name }
  const done = async () => { const r = await q(`update pro_sor_issues set state='done', answer=$2, answered_by=$3, answered_at=now(), detail=detail - 'sent' - 'now' - 'was' where id=$1 and state='open' returning id`, [id, JSON.stringify({ take }), user.id]); if (!r.length) throw err(409, L('다른 사람이 먼저 처리했어요.', 'Someone else handled it first.'), 'handled'); return { ok: true } }
  // (not to be made: what the step had is let go of too, and a later step does not take it up)
  if (take === 'keep' && mine.kind === 'need') {
    const key = raw.key.split(':').slice(0, 3).join(':'), sys = quoted(DB.sysOf(conn))
    await DB.tx(conn, { act }, async (c) => { await c.query(`select ${sys}.receive($1, $2)`, [`${key}:${raw.table_id}`, raw.case_id]); await c.query(`select ${sys}.received($1, $2)`, [`${key}:${raw.table_id}`, [raw.table_id]]) })
    await leave(raw.process_id, key, raw.table_id)
  }
  if (take === 'keep') return done()
  if (['two', 'bad', 'no_row'].includes(mine.kind) && ['sent', 'value'].includes(take)) {
    const c = mine.column && columnOf(t, mine.column.id)
    if (!c) throw err(422, L('그 열이 지금은 없어요.', 'That column is no longer there.'), 'column')
    const got = valueOf(c, take === 'sent' ? raw.detail.sent : value)
    if (!got.ok || (got.value === null && c.required)) throw err(422, L(`「${c.label}」에 넣을 수 없는 값이에요.`, `This can't be put in "${c.label}".`), 'value')
    const a = { conn, cat, t, w: await AC.who(user) }
    await R.assertRefs(user, a, new Map([[c, got.value]]))
    // (nothing was made for this case yet: the step is sent once more with what was chosen)
    let row = raw.row_id
    if (!row) row = (await DB.tx(conn, { readOnly: true }, (x) => x.query(`select row_id from ${quoted(DB.sysOf(conn))}.cases where case_id=$1 and table_id=$2 order by at desc limit 1`, [raw.case_id, t.id]))).rows[0]?.row_id
    if (!row) throw err(422, L('아직 만들어진 행이 없어요. 꼭 채워야 하는 값부터 채워 주세요.', 'There is no row yet. Fill in what is required first.'), 'no_row')
    // (of two values, the one there may have changed once more since it was shown: it is not written over unseen)
    let now
    await DB.tx(conn, { act }, async (x) => {
      if (mine.kind === 'two') { now = (await x.query(`select ${selectList([c])} from ${at(cat, t)} where id=$1::uuid for update`, [row])).rows[0]?.[c.name] ?? null; if (!same(now, raw.detail.now ?? null)) throw err(409, L('그사이 이 값이 또 바뀌었어요. 지금 값을 보고 다시 골라 주세요.', 'It changed once more meanwhile. See what it is now and choose again.'), 'changed') }
      else { // (somebody filled the cell by hand since this was asked)
        const [last] = (await x.query(`select via, at from ${quoted(DB.sysOf(conn))}.last_writers($1, $2) where col=$3 order by seq desc limit 1`, [t.id, row, c.name])).rows
        now = (await x.query(`select ${selectList([c])} from ${at(cat, t)} where id=$1::uuid for update`, [row])).rows[0]?.[c.name] ?? null
        if (now !== null && !same(now, got.value) && last && last.via !== 'step' && new Date(last.at) > new Date(raw.created_at)) throw err(409, L('그사이 다른 사람이 이 값을 채웠어요. 그 행을 열어 보고, 그 값이 맞으면 「그대로 두기」를 눌러 주세요.', 'Somebody filled this cell in meanwhile. Open the row, and choose "Keep it" if it is right.'), 'filled')
      }
      await R.updateRow(x, cat, t, row, new Map([[c, got.value]]))
    }).catch(async (e) => {
      if (e.code === 'changed') await q(`update pro_sor_issues set detail = jsonb_set(detail, '{now}', $2::jsonb) where id=$1 and state='open'`, [id, JSON.stringify(now)])
      throw R.explain(e, t)
    })
    return done()
  }
  if (mine.kind === 'need' && take === 'fill') {
    const m = R.valuesFrom(t, vals || {}), miss = (mine.missing || []).filter((c) => (m.get(columnOf(t, c.id)) ?? null) === null)
    if (miss.length) throw err(422, L(`「${miss.map((c) => c.label).join(' · ')}」을(를) 채워 주세요.`, `Fill in "${miss.map((c) => c.label).join(' · ')}".`), 'required')
    await R.assertRefs(user, { conn, cat, t, w: await AC.who(user) }, m)
    const key = raw.key.split(':').slice(0, 3).join(':')
    // (together: the step goes again and the question closes — a value refused once more asks again, outbox.js issue)
    const [r] = await q(`with o as (update pro_sor_outbox set state='wait', payload=jsonb_set(coalesce(payload, '{}'), '{extra}', coalesce(payload->'extra', '{}') || $3::jsonb) where process_id=$1 and key=$2 and state='held' returning process_id),
        i as (update pro_sor_issues set state='done', answer='{"take":"fill"}', answered_by=$5, answered_at=now(), detail=detail - 'sent' - 'now' - 'was' where id=$4 and state='open' and exists (select 1 from o) returning id)
      select (select count(*) from o)::int as sent, (select count(*) from i)::int as closed`, [raw.process_id, key, JSON.stringify({ [t.id]: Object.fromEntries([...m].map(([c, v]) => [c.id, v])) }), id, user.id])
    if (!r.sent) throw err(409, L('그사이 다른 단계가 채워 넣었어요.', 'A later step filled it in meanwhile.'), 'handled')
    await nudge(raw.process_id)
    return { ok: true }
  }
  if (mine.kind === 'same' && take === 'apart') return done()
  if (mine.kind === 'same' && take === 'merge') {
    const keepId = into === mine.with ? mine.with : raw.row_id, goneId = keepId === raw.row_id ? mine.with : raw.row_id
    await mergeRows(user, conn, cat, t, { keep: keepId, gone: goneId })
    await q(`update pro_sor_issues set state='done', answered_at=now(), answered_by=$3 where tenant_id=$1 and kind='same' and state='open' and (row_id=$2 or detail->>'with'=$2::text)`, [T(), goneId, user.id])
    return { ok: true, row: keepId }
  }
  throw err(400, L('고를 수 있는 답이 아니에요. 다른 답을 골라 주세요.', 'That is not one of the answers.'), 'answer')
}
// one of two rows a person says are the same: everything that pointed to the other points to it, its empty cells are filled, and the other goes
export async function mergeRows(user, conn, cat, t, { keep, gone }) {
  const w = await AC.who(user), may = AC.over(w, t, (await AC.owners(conn)).get(t.id))
  if (!may.manage) throw err(403, L('두 행을 하나로 합치는 것은 관리하는 사람만 할 수 있어요.', 'Only the managers can merge two rows.'), 'forbidden')
  if (!UUID.test(String(keep)) || !UUID.test(String(gone)) || keep === gone) throw AC.denied()
  const sys = quoted(DB.sysOf(conn))
  await DB.tx(conn, { role: 'own', act: { via: 'merge', actor: user.id, name: user.name, step_id: t.id, key: `joined:${gone}:${keep}` } }, async (c) => {
    const { rows } = await c.query(`select id::text from ${at(cat, t)} where id = any($1::uuid[]) for update`, [[keep, gone]])
    if (rows.length !== 2) throw err(409, L('두 행 가운데 하나가 지금은 없어요.', 'One of the two rows is no longer there.'), 'gone')
    for (const x of cat.tables) for (const col of own(x).filter((y) => y.ref?.table === t.id)) await c.query(`update ${at(cat, x)} set ${quoted(col.name)}=$1::uuid where ${quoted(col.name)}=$2::uuid`, [keep, gone])
    await c.query(`update ${at(cat, t)} k set ${own(t).map((x) => `${quoted(x.name)} = coalesce(k.${quoted(x.name)}, g.${quoted(x.name)})`).join(', ')} from ${at(cat, t)} g where k.id=$1::uuid and g.id=$2::uuid`, [keep, gone])
    await c.query(`update ${sys}.cases set row_id=$1::uuid where table_id=$3 and row_id=$2::uuid`, [keep, gone, t.id])
    // (what was erased of the one that goes was asked for the same person)
    await c.query(`insert into ${sys}.erased (table_id, row_id, col, at) select table_id, $1::uuid, col, at from ${sys}.erased where table_id=$3 and row_id=$2::uuid on conflict (table_id, row_id, col) do update set at = greatest(erased.at, excluded.at)`, [keep, gone, t.id])
    await c.query(`delete from ${at(cat, t)} where id=$1::uuid`, [gone])
  }).catch((e) => { throw R.explain(e, t) })
}
