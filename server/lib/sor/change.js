// 회사 자료 — 구조 바꾸기(data-architecture.md 6절): 미리 보기 → 백업 → 이관 → 대조 → 기록, 모두 한 트랜잭션. 어긋나면 저절로 되돌아간다.
//   preview(conn, ops)               같은 문장을 돌리고 되돌린다 → 전 · 후 · 잃을 것 · 확인값(token)
//   apply(conn, ops, {token})        잃을 것이 있으면 그 확인값이 있어야 한다. 그사이 잃을 것이 달라졌으면 거절
//   undo(conn, id, {values, token})  행마다 맞춰 넣기. 그 뒤에 들어온 행은 남기고 센다. values: 그때의 값과 지워진 행까지 되살림
//   daily(conn) · prune(conn)        하루 한 벌 · 보관 기한
//   past(conn, {mark})               변경 기록으로 만든 지난날의 표(운영자가 꺼내 볼 때 — scripts/company-data-past.mjs)
import crypto from 'node:crypto'
import { L } from './say.js'
import * as DB from './db.js'
import { read, own, tableOf, at, tableComment, columnComment } from './catalog.js'
import { compile } from './plan.js'
import { trackSql } from './provision.js'
import { kept, placeOf } from './kept.js'
import { mark, marks, way, rowsSql, shapes } from './past.js'
import { err, quoted, literal, isNumeric } from './types.js'

export const KEEP = { days: 30, changes: 20, daily: 7, past: 7, bytes: () => Number(process.env.PRO_SOR_BACKUP_MAX_MB || 2048) * 1024 * 1024 }
const sha = (x) => crypto.createHash('sha256').update(JSON.stringify(x)).digest('hex')
const example = (list, col) => { const eg = (list || []).filter((x) => x !== null).slice(0, 3).map((x) => String(x).slice(0, 30)); return eg.length && !col?.sensitive ? L(` (예: ${eg.join(', ')})`, ` (e.g. ${eg.join(', ')})`) : '' }
export const structureOf = (t) => ({ id: t.id, name: t.name, label: t.label, desc: t.desc, see: t.see, roles: t.roles, title: t.title, key: t.key, rows: t.rows, columns: t.columns, indexes: t.indexes, checks: t.checks, logged: t.logged })

// how much is in each table and what it adds up to: rows, the sum of every number, and a print of every column by row — a sum alone does not see
// two rows that swapped their values
async function prints(c, cat, t, cols) {
  const one = cols.map((p, i) => [`sum(hashtextextended(id::text || '|' || ${quoted(p.name)}::text, 0)::numeric) as h${i}`, ...(isNumeric(p.kind) ? [`sum(${quoted(p.name)}) as s${i}`] : [])]).flat()
  const { rows: [r] } = await c.query(`select count(*)::bigint as n${one.length ? `, ${one.join(', ')}` : ''} from ${at(cat, t)}`)
  return r
}
async function run(c, cat, plan) {
  const found = []
  for (let i = 0; i <= plan.sql.length; i++) {
    for (const l of plan.losses.filter((x) => x.at === i)) {
      const { rows: [r] } = await c.query(l.sql)
      if (r.n > 0) found.push({ block: !!l.block, n: r.n, text: l.say(r.n, example(r.eg, l.column)), plain: l.say(r.n, ''), table: l.table.id, column: l.column?.id || null })
    }
    if (found.some((x) => x.block)) return found
    if (i < plan.sql.length) await c.query(plan.sql[i])
  }
  return found
}
export async function backUp(c, conn, cat, tables, { change = null, kind }) { // (locked before by a change: every line up to seq is in the copy)
  const sys = quoted(DB.sysOf(conn)), out = []
  const { rows: [{ seq }] } = await c.query(`select coalesce(max(seq), 0)::text as seq from ${sys}.log`)
  for (const t of tables) {
    const copy = `b_${crypto.randomBytes(6).toString('hex')}`
    await c.query(`create table ${sys}.${quoted(copy)} as select a.* from ${quoted(placeOf(conn, t))}.${quoted(t.name)} a where ${kept(t).where || 'true'}`)
    const { rows: [b] } = await c.query(`insert into ${sys}.backups (change_id, kind, table_id, table_name, copy, rows, bytes, structure, log_seq)
      select $1, $2, $3, $4, $5, (select count(*) from ${sys}.${quoted(copy)}), pg_total_relation_size(${literal(`${sys}.${quoted(copy)}`)}::regclass), $6, $7 returning id, rows::int as rows, bytes::text as bytes`,
    [change, kind, t.id, t.name, copy, JSON.stringify(structureOf(t)), seq])
    out.push({ ...b, table: t.id })
  }
  return { backups: out, seq }
}
// the plan as it is kept once it is done: the names somebody matched are the company's data, and stay in its tables only
export const forRecord = (ops) => ops.map((o) => (o.op === 'merge_text' ? { ...o, matches: (o.matches || []).length } : o))
export const shut = (e) => { if (e?.status) return e; const x = err(422, L(`바꾸지 않았어요. 데이터베이스가 거절했어요: ${String(e.message).slice(0, 200)}`, `Nothing was changed. The database refused: ${String(e.message).slice(0, 200)}`), 'refused'); x.cause = e; return ['55P03', '40P01'].includes(e.code) ? e : x }
export const OPTS = { role: 'own', statementMs: DB.LIMITS.changeMs }
class Back extends Error {}

export async function preview(conn, ops, more = {}) {
  return DB.patient(async () => {
    let out
    try {
      await DB.tx(conn, { ...OPTS, ...more }, async (c) => {
        const cat = await read(conn, c), plan = compile(cat, ops)
        if (plan.blocks.length) { out = { before: cat, after: plan.after, done: plan.done, losses: [], blocks: plan.blocks, token: null }; throw new Back() }
        const found = await run(c, cat, plan), blocks = found.filter((x) => x.block).map((x) => x.text), losses = found.filter((x) => !x.block)
        out = { before: cat, after: plan.after, done: plan.done, losses, blocks, token: tokenOf(cat, ops, losses) }
        throw new Back()
      })
    } catch (e) { if (!(e instanceof Back)) throw shut(e) }
    return out
  })
}
// what a person agreed to: this plan, on this structure, losing exactly this much
const tokenOf = (cat, ops, losses) => sha([cat.tables.map((t) => [t.id, t.name, t.columns.map((c) => [c.id, c.name, c.type, c.required])]), ops, losses.map((l) => [l.table, l.column, l.n, l.text])])

export async function apply(conn, ops, { user, token = null, id = crypto.randomUUID(), hooks = {} } = {}) {
  return DB.patient(async () => {
    try {
      return await DB.tx(conn, { ...OPTS, act: { via: 'change', actor: user?.id, name: user?.name, change_id: id } }, async (c) => {
        const sys = quoted(DB.sysOf(conn))
        // one change at a time in a company; what it reads is what it changes
        await c.query('select pg_advisory_xact_lock(hashtextextended($1, 0))', [`sor:${conn.schema_name}`])
        const cat = await read(conn, c), plan = compile(cat, ops)
        if (plan.blocks.length) throw err(422, plan.blocks.join(' '), 'blocked', { plan: plan.blocks })
        for (const t of plan.touched) await c.query(`lock table ${at(cat, t)} in share row exclusive mode`)
        const { backups, seq } = await backUp(c, conn, cat, plan.touched, { change: id, kind: 'change' })
        const was = new Map()
        for (const k of plan.kept) was.set(k.id, await prints(c, cat, k.before, k.columns.map((p) => ({ name: p.was.name, kind: p.was.kind }))))
        const found = await run(c, cat, plan), blocks = found.filter((x) => x.block), losses = found.filter((x) => !x.block)
        if (blocks.length) throw err(422, blocks.map((x) => x.text).join(' '), 'blocked')
        if (losses.length && token !== tokenOf(cat, ops, losses)) throw err(409, L('사라질 것이 있어서 한 번 더 확인해 주세요. 미리 본 뒤에 달라졌을 수도 있어요.', 'Something will be lost, so please confirm once more. It may have changed since the preview.'), 'confirm', { losses: losses.map((l) => l.text) })
        if (hooks.beforeCheck) await hooks.beforeCheck(c, cat)
        for (const k of plan.kept) {
          const a = was.get(k.id), b = await prints(c, plan.after, k.after, k.columns.map((p) => ({ name: p.now.name, kind: p.now.kind })))
          const same = (k.grows ? Number(b.n) >= Number(a.n) : a.n === b.n) && (k.grows || Object.keys(a).every((x) => String(a[x]) === String(b[x])))
          if (!same) throw err(409, L(`바꾸지 않았어요. 「${k.before.label}」을(를) 옮긴 뒤에 견주어 보니 값이 맞지 않아서 처음대로 되돌렸어요.`, `Nothing was changed. After moving "${k.before.label}" the values did not match, so it was put back.`), 'mismatch')
        }
        const after = await read(conn, c)
        const ids = [...new Set([...plan.touched.map((t) => t.id), ...plan.done.map((d) => d.table)])]
        const pick = (x) => ids.map((i) => tableOf(x, i)).filter((t, i) => t && t.id === ids[i]).map(structureOf)
        const result = { done: plan.done.map((d) => d.text), about: plan.done.map((d) => d.about || null), losses: losses.map((l) => l.plain), backups: backups.map((b) => ({ table: b.table, rows: b.rows, bytes: Number(b.bytes) })) }
        await c.query(`insert into ${sys}.structure (id, actor, actor_name, ops, before, after, result, log_seq) values ($1,$2,$3,$4,$5,$6,$7,$8)`, [id, user?.id || null, user?.name || null, JSON.stringify(forRecord(ops)), JSON.stringify(pick(cat)), JSON.stringify(pick(after)), JSON.stringify(result), seq])
        return { id, before: cat, after, done: plan.done, losses, result, tables: ids }
      })
    } catch (e) { throw shut(e) }
  })
}

// ---------- back to how it was ----------
// Row by row, never the whole table over what is there: rows that came in after stay as they are and are counted.
export async function undo(conn, id, { user, values = false, token = null, dry = false } = {}) {
  const newId = crypto.randomUUID()
  return DB.patient(async () => {
    let out
    try {
      await DB.tx(conn, { ...OPTS, ...(dry ? {} : { act: { via: 'restore', actor: user?.id, name: user?.name, change_id: newId } }) }, async (c) => {
        const sys = quoted(DB.sysOf(conn)), S = quoted(conn.schema_name)
        await c.query('select pg_advisory_xact_lock(hashtextextended($1, 0))', [`sor:${conn.schema_name}`])
        const { rows: [ch] } = await c.query(`select * from ${sys}.structure where id=$1`, [id])
        if (!ch) throw err(404, L('그 변경의 기록이 없어요.', 'There is no record of that change.'), 'not_found')
        const { rows: copies } = await c.query(`select * from ${sys}.backups where change_id=$1`, [id])
        const cat = await read(conn, c)
        const said = [], losses = [], notes = [], restored = []
        const lose = (n, ko, en) => { if (n > 0) losses.push({ n, text: L(ko, en) }) }
        const count = async (sql) => (await c.query(sql)).rows[0].n
        const touched = ch.after.map((t) => tableOf(cat, t.id)).filter((t, i) => t && t.id === ch.after[i].id)
        for (const t of [...ch.before].filter((x) => !touched.some((y) => y.id === x.id))) { const n = tableOf(cat, t.id); if (n?.id === t.id) touched.push(n) }
        for (const t of touched) await c.query(`lock table ${at(cat, t)} in share row exclusive mode`)
        if (!dry) await backUp(c, conn, cat, touched, { change: newId, kind: 'restore' })
        const comment = (t, col) => c.query(col ? `comment on column ${S}.${quoted(t.name)}.${quoted(col.name)} is ${literal(columnComment(col))}` : `comment on table ${S}.${quoted(t.name)} is ${literal(tableComment(t))}`)
        const relate = async (t, col, to) => {
          const target = to || (await read(conn, c)).tables.find((x) => x.id === col.ref.table)
          if (!target) { notes.push(L(`「${t.label} · ${col.label}」이(가) 가리키던 테이블이 지금은 없어서 이어 두지 못했어요.`, `The table "${t.label} · ${col.label}" pointed to is gone, so it is not linked.`)); return }
          const gone = await count(`select count(*)::int as n from ${S}.${quoted(t.name)} s where ${quoted(col.name)} is not null and not exists (select 1 from ${S}.${quoted(target.name)} r where r.id = s.${quoted(col.name)})`)
          if (gone) { await c.query(`update ${S}.${quoted(t.name)} s set ${quoted(col.name)} = null where ${quoted(col.name)} is not null and not exists (select 1 from ${S}.${quoted(target.name)} r where r.id = s.${quoted(col.name)})`); notes.push(L(`「${t.label} · ${col.label}」 ${gone}건은 가리키던 행이 없어져서 비워 두었어요.`, `${gone} rows of "${t.label} · ${col.label}" pointed to rows that are gone and are empty.`)) }
          await c.query(`alter table ${S}.${quoted(t.name)} drop constraint if exists ${quoted(col.ref.constraint)}`)
          await c.query(`alter table ${S}.${quoted(t.name)} add constraint ${quoted(col.ref.constraint)} foreign key (${quoted(col.name)}) references ${S}.${quoted(target.name)} (id) on delete restrict`)
          await c.query(`comment on constraint ${quoted(col.ref.constraint)} on ${S}.${quoted(t.name)} is ${literal(JSON.stringify({ label: col.ref.label }))}`)
        }
        const choiceName = (t, col) => `${t.name.slice(0, 24)}_${col.name.slice(0, 24)}_choice`
        const check = async (t, col) => {
          const n = choiceName(t, col), list = (col.choices || []).map((x) => literal(x.value)).join(', ')
          await c.query(`alter table ${S}.${quoted(t.name)} drop constraint if exists ${quoted(n)}`)
          if (col.kind !== 'choice' || !list) return
          await c.query(`update ${S}.${quoted(t.name)} set ${quoted(col.name)} = null where ${quoted(col.name)} is not null and ${quoted(col.name)} not in (${list})`)
          await c.query(`alter table ${S}.${quoted(t.name)} add constraint ${quoted(n)} check (${quoted(col.name)} in (${list}))`)
        }
        const later = []
        // tables this change made: gone again (what was put in them since is lost, and said)
        for (const t of ch.after.filter((x) => !ch.before.some((y) => y.id === x.id))) {
          const n = touched.find((x) => x.id === t.id)
          if (!n) continue
          const used = cat.tables.filter((x) => x.id !== n.id && !(ch.after.some((y) => y.id === x.id) && !ch.before.some((y) => y.id === x.id))).flatMap((x) => x.columns.filter((y) => y.ref?.table === n.id && !(ch.after.find((z) => z.id === x.id)?.columns.some((z) => z.id === y.id) && !ch.before.find((z) => z.id === x.id)?.columns.some((z) => z.id === y.id))).map((y) => ({ table: x.id, text: `${x.label} · ${y.label}` })))
          if (used.length) throw err(422, L(`「${n.label}」을(를) 그 뒤에 이은 곳이 있어서 되돌릴 수 없어요: ${used.map((x) => x.text).join(', ')}`, `"${n.label}" has been linked since (${used.map((x) => x.text).join(', ')}), so it can't be undone.`), 'blocked', { near: used.map((x) => x.table) })
          lose(await count(`select count(*)::int as n from ${at(cat, n)}`), `「${n.label}」과(와) 그동안 들어온 행이 사라져요.`, `"${n.label}" and the rows that came in go away.`)
          later.push(async () => { await c.query(`drop table ${at(cat, n)} cascade`) }); said.push(L(`「${n.label}」 테이블을 없앴어요`, `Removed the table "${n.label}"`))
        }
        for (const b of ch.before) {
          const copy = copies.find((x) => x.table_id === b.id), n = touched.find((x) => x.id === b.id), B = copy && `${sys}.${quoted(copy.copy)}`
          if (!copy) throw err(410, L('그때의 백업이 보관 기한이 지나 지워졌어요.', 'The backup of that time is past its keeping and was deleted.'), 'gone')
          const cols = b.columns.filter((x) => !x.system)
          if (!n) { // a table this change took away
            if (cat.tables.some((x) => x.name === b.name)) throw err(422, L(`같은 이름의 테이블이 새로 생겨서 되돌릴 수 없어요: ${b.label}`, `A new table has the same name, so it can't be undone: ${b.label}`), 'blocked')
            await c.query(`create table ${S}.${quoted(b.name)} (id uuid primary key default gen_random_uuid(), created_at timestamptz not null default now(), updated_at timestamptz not null default now(), ${cols.map((x) => `${quoted(x.name)} ${x.type}${x.required ? ' not null' : ''}`).join(', ')})`)
            const all = ['id', 'created_at', 'updated_at', ...cols.map((x) => x.name)].map(quoted).join(', ')
            await c.query(`insert into ${S}.${quoted(b.name)} (${all}) select ${all} from ${B}`)
            await comment(b); for (const x of cols) { await comment(b, x); await check(b, x) }
            for (const s of trackSql(conn.schema_name, b.name, b.id)) await c.query(s)
            for (const x of cols.filter((y) => y.ref)) later.push(() => relate(b, x))
            for (const i of b.indexes) later.push(() => c.query(`create index if not exists ${quoted(i.name)} on ${S}.${quoted(b.name)} (${i.columns.map(quoted).join(', ')})`))
            said.push(L(`「${b.label}」 테이블과 ${copy.rows}건을 되살렸어요`, `Brought back "${b.label}" with its ${copy.rows} rows`)); restored.push(b.id)
            continue
          }
          const aft = ch.after.find((x) => x.id === b.id), t = { ...n, name: b.name }
          if (n.name !== b.name) await c.query(`alter table ${at(cat, n)} rename to ${quoted(b.name)}`)
          const T = `${S}.${quoted(b.name)}`
          const news = await count(`select count(*)::int as n from ${T} s where not exists (select 1 from ${B} b where b.id = s.id)`)
          // columns this change added
          for (const x of (aft?.columns || []).filter((y) => !y.system && !b.columns.some((z) => z.id === y.id))) {
            const cur = n.columns.find((y) => y.id === x.id)
            if (!cur) continue
            lose(await count(`select count(*)::int as n from ${T} where ${quoted(cur.name)} is not null`), `「${b.label} · ${cur.label}」에 그동안 적은 값이 사라져요.`, `Values written since in "${b.label} · ${cur.label}" go away.`)
            await c.query(`alter table ${T} drop column ${quoted(cur.name)} cascade`); said.push(L(`「${b.label} · ${cur.label}」을(를) 없앴어요`, `Removed "${b.label} · ${cur.label}"`))
          }
          const back = []
          for (const x of cols) {
            const cur = n.columns.find((y) => y.id === x.id), after = aft?.columns.find((y) => y.id === x.id)
            if (!cur) {
              if (after) continue // taken away by a later change, not this one
              await c.query(`alter table ${T} add column ${quoted(x.name)} ${x.type}`); back.push(x)
              said.push(L(`「${b.label} · ${x.label}」을(를) 되살렸어요`, `Brought back "${b.label} · ${x.label}"`))
              if (news) notes.push(L(`그 뒤에 들어온 「${b.label}」 ${news}건은 「${x.label}」이(가) 비어 있어요.`, `The ${news} rows of "${b.label}" that came in since have no "${x.label}".`))
            } else {
              if (after && cur.name !== x.name && after.name === cur.name) await c.query(`alter table ${T} rename column ${quoted(cur.name)} to ${quoted(x.name)}`)
              const name = after && after.name === cur.name ? x.name : cur.name
              if (after && after.type !== x.type && cur.type === after.type) { // the kind goes back: the old value for the rows of then, what can be read of the new ones
                const tmp = `r_${crypto.randomBytes(4).toString('hex')}`, txt = `${quoted(tmp)}::text`, f = x.type === 'numeric' ? `${sys}.as_number(${txt})` : x.type === 'date' ? `${sys}.as_date(${txt})` : x.type === 'boolean' ? `${sys}.as_bool(${txt})` : x.type === 'timestamp with time zone' ? `${sys}.as_time(${txt})` : x.type === 'text' ? txt : 'null'
                await c.query(`alter table ${T} drop constraint if exists ${quoted(choiceName(b, cur))}`)
                await c.query(`alter table ${T} rename column ${quoted(name)} to ${quoted(tmp)}`)
                await c.query(`alter table ${T} add column ${quoted(x.name)} ${x.type}`)
                // (a row somebody wrote in since keeps what they wrote, read as the old kind; to go back to the values of then is the other choice)
                const written = values ? 'false' : `exists (select 1 from ${sys}.log l where l.table_id = ${literal(b.id)} and l.row_id = s.id and l.seq > ${Number(ch.log_seq)} and l.new ?| array[${[...new Set([cur.name, after.name])].map(literal).join(', ')}])`
                await c.query(`update ${T} s set ${quoted(x.name)} = case when ${written} then ${f.replace(quoted(tmp), `s.${quoted(tmp)}`)} else coalesce((select b.${quoted(x.name)} from ${B} b where b.id = s.id), ${f.replace(quoted(tmp), `s.${quoted(tmp)}`)}) end`)
                lose(await count(`select count(*)::int as n from ${T} s where ${quoted(tmp)} is not null and ${quoted(x.name)} is null`), `「${b.label} · ${x.label}」의 새 값 몇 건은 예전 종류로 읽을 수 없어서 비워져요.`, `Some new values of "${b.label} · ${x.label}" can't be read as the old kind and are emptied.`)
                await c.query(`alter table ${T} drop column ${quoted(tmp)} cascade`)
                said.push(L(`「${b.label} · ${x.label}」을(를) 예전 종류로 되돌렸어요`, `Put "${b.label} · ${x.label}" back to its old kind`))
              } else if (after && (after.label !== x.label || after.name !== x.name)) said.push(L(`「${x.label}」의 이름을 되돌렸어요`, `Put the name of "${x.label}" back`))
              if (!after || JSON.stringify([after.choices, after.kind]) !== JSON.stringify([x.choices, x.kind]) || after.name !== x.name) { await check(b, x); if (x.kind === 'choice' && !values) await c.query(`update ${T} s set ${quoted(x.name)} = b.${quoted(x.name)} from ${B} b where b.id = s.id and s.${quoted(x.name)} is null and b.${quoted(x.name)} is not null`) }
            }
          }
          if (back.length) await c.query(`update ${T} s set ${back.map((x) => `${quoted(x.name)} = b.${quoted(x.name)}`).join(', ')} from ${B} b where b.id = s.id`)
          if (values) {
            const live = (await read(conn, c)).tables.find((x) => x.id === b.id), all = cols.filter((x) => live.columns.some((y) => y.name === x.name && y.type === x.type))
            for (const x of all) if (x.kind === 'choice') await check(b, x)
            const r1 = await c.query(`update ${T} s set ${all.map((x) => `${quoted(x.name)} = b.${quoted(x.name)}`).join(', ')} from ${B} b where b.id = s.id and (${all.map((x) => `s.${quoted(x.name)} is distinct from b.${quoted(x.name)}`).join(' or ')})`)
            const names = ['id', 'created_at', 'updated_at', ...all.map((x) => x.name)].map(quoted).join(', ')
            const r2 = await c.query(`insert into ${T} (${names}) select ${names} from ${B} b where not exists (select 1 from ${T} s where s.id = b.id)`)
            if (r1.rowCount || r2.rowCount) said.push(L(`「${b.label}」의 값 ${r1.rowCount}건을 그때로, 지워진 ${r2.rowCount}건을 되살렸어요`, `Put ${r1.rowCount} rows of "${b.label}" back to that time and brought back ${r2.rowCount} deleted ones`))
            if (news) notes.push(L(`그 뒤에 들어온 「${b.label}」 ${news}건은 그대로 두었어요.`, `The ${news} rows of "${b.label}" that came in since are kept.`))
            // steps taken after that time are given once more: the values they brought were just put back
            await c.query(`delete from ${sys}.inbox where at > $1 and $2 = any(tables)`, [copy.at, b.id])
          }
          for (const x of cols) if (x.ref && (back.includes(x) || !n.columns.find((y) => y.id === x.id)?.ref)) later.push(() => relate(b, x))
          for (const x of cols) {
            const cur = (await read(conn, c)).tables.find((y) => y.id === b.id)?.columns.find((y) => y.name === x.name)
            if (!cur) continue
            if (x.required && !cur.required) { if (await count(`select count(*)::int as n from ${T} where ${quoted(x.name)} is null`)) notes.push(L(`「${x.label}」이(가) 빈 행이 있어서 꼭 채우기로는 되돌리지 못했어요.`, `"${x.label}" is empty in some rows, so it could not be made required again.`)); else await c.query(`alter table ${T} alter column ${quoted(x.name)} set not null`) } else if (!x.required && cur.required && !aft?.columns.find((y) => y.id === x.id && !y.required)) await c.query(`alter table ${T} alter column ${quoted(x.name)} drop not null`)
            await comment(t, x)
          }
          await comment({ ...b }); restored.push(b.id)
        }
        for (const f of later) await f()
        const after = await read(conn, c)
        const agreed = sha(['undo', id, values, losses.map((l) => [l.n, l.text])])
        out = { id: newId, of: id, done: said.map((text) => ({ text })), losses, notes: [...new Set(notes)], before: cat, after, token: agreed, tables: [...new Set([...ch.after, ...ch.before].map((t) => t.id))], reopened: values }
        if (dry) throw new Back()
        if (losses.length && token !== agreed) throw err(409, L('사라질 것이 있어서 한 번 더 확인해 주세요.', 'Something will be lost, so please confirm once more.'), 'confirm', { losses: losses.map((l) => l.text) })
        const pick = (x) => out.tables.map((i) => x.tables.find((t) => t.id === i)).filter(Boolean).map(structureOf)
        await c.query(`insert into ${sys}.structure (id, actor, actor_name, ops, before, after, result, log_seq) select $1,$2,$3,$4,$5,$6,$7, coalesce(max(seq),0) from ${sys}.log`, [newId, user?.id || null, user?.name || null, JSON.stringify([{ op: values ? 'restore' : 'undo', of: id }]), JSON.stringify(pick(cat)), JSON.stringify(pick(after)), JSON.stringify({ done: said, losses: losses.map((l) => l.text), notes: out.notes })])
      })
    } catch (e) { if (!(e instanceof Back)) throw shut(e) }
    return out
  })
}

// ---------- keeping ----------
// one set of every table a day, taken when something changed since the last. Kept in the company's own schema beside the tables: it brings back a
// mistake, not a lost database (that is the database's own backup)
// (every table and the day's mark are read at one moment. copies: false — the day is marked and no set is taken: check.js says when that may be)
// a set read as of one moment and an erasing do not overlap: the first waits here, before its moment is chosen (a lock asked for first takes no snapshot),
// and rows.js erase waits for the set, which it then sees and empties too
const apart = (c, conn) => c.query(`lock table ${quoted(DB.sysOf(conn))}.erased in share mode`)
export async function daily(conn, { copies = true, now = false } = {}) {
  if (conn.kind === 'outside') return null
  return DB.patient(() => DB.tx(conn, { ...OPTS, snapshot: true }, async (c) => {
    await apart(c, conn)
    const sys = quoted(DB.sysOf(conn))
    if (!(await c.query('select pg_try_advisory_xact_lock(hashtextextended($1, 0)) as ok', [`sor-daily:${conn.schema_name}`])).rows[0].ok) return null
    // (a day that was marked without a set counts as well, unless sets are to be taken again)
    const { rows: [last] } = await c.query(`select greatest(b.at, m.at) as at, greatest(b.seq, m.seq, -1)::text as seq, (select coalesce(max(seq), 0)::text from ${sys}.log) as now
      from (select max(at) as at, max(log_seq) as seq from ${sys}.backups where kind = 'daily') b, (select max(at) as at, max(seq) as seq from ${sys}.marks where not $1 and not copied) m`, [copies])
    if (!now && last.at && (Date.now() - new Date(last.at).getTime() < 20 * 3600_000 || last.seq === last.now)) return { made: 0 }
    const day = await mark(c, conn, { copied: copies })
    if (!copies) return { made: 0, marked: day.id }
    const cat = await read(conn, c), values = (await shapes(c, conn)).filter((t) => t.id === '@values')
    const { backups } = await backUp(c, conn, cat, [...cat.tables.filter(kept), ...values], { kind: 'daily', change: day.id })
    return { made: backups.length, marked: day.id, bytes: backups.reduce((a, b) => a + Number(b.bytes), 0) }
  }))
}
export async function prune(conn, keep = {}) {
  const k = { ...KEEP, bytes: KEEP.bytes(), ...keep }
  return DB.tx(conn, OPTS, async (c) => {
    const sys = quoted(DB.sysOf(conn))
    const { rows } = await c.query(`select change_id, kind, min(at) as at, sum(bytes)::bigint::text as bytes, array_agg(copy) as copies from ${sys}.backups group by change_id, kind order by min(at) desc`)
    const sets = { daily: rows.filter((r) => r.kind === 'daily'), change: rows.filter((r) => !['daily', 'past'].includes(r.kind)) }
    const gone = new Set([...rows.filter((r) => r.kind === 'past' && Date.now() - new Date(r.at).getTime() > k.past * 86400_000), ...sets.daily.slice(k.daily), ...sets.change.filter((r, i) => i >= k.changes && Date.now() - new Date(r.at).getTime() > k.days * 86400_000)])
    let bytes = rows.filter((r) => !gone.has(r)).reduce((a, r) => a + Number(r.bytes), 0)
    const over = [], newest = rows.find((r) => r.kind !== 'past')
    for (const r of [...rows].reverse().sort((a, b) => (b.kind === 'past') - (a.kind === 'past'))) { // (what an operator took out goes before what an undo needs)
      if (bytes <= k.bytes) break; if (gone.has(r) || r === newest) continue; gone.add(r); over.push(r); bytes -= Number(r.bytes) }
    for (const r of gone) { for (const x of r.copies) await c.query(`drop table if exists ${sys}.${quoted(x)}`); await c.query(`delete from ${sys}.backups where copy = any($1)`, [r.copies]) }
    return { deleted: gone.size, over: over.length, bytes }
  })
}
export async function backups(conn) {
  return DB.tx(conn, { role: 'own', readOnly: true }, async (c) => (await c.query(`select change_id, kind, min(at) as at, count(*)::int as tables, sum(rows)::int as rows, sum(bytes)::bigint::text as bytes, array_agg(table_id) as ids from ${quoted(DB.sysOf(conn))}.backups group by change_id, kind order by min(at) desc limit 100`)).rows)
}
// a day of the past as tables, made from the log (or, where the log does not reach, the kept set). They lie beside the other copies: what is erased is
// erased in them too, and they go after a week. Who took them is noted (checks, kind 'past') → [{table, label, copy, rows, from}] | {why}
export async function past(conn, { mark: id, tables = null, by = null }) {
  return DB.patient(() => DB.tx(conn, { ...OPTS, snapshot: true }, async (c) => {
    await apart(c, conn)
    const sys = quoted(DB.sysOf(conn)), [m] = await marks(c, conn, 'id = $1', [id]), out = [], change = crypto.randomUUID()
    if (!m) throw err(404, L('그런 날이 없어요.', 'There is no such day.'), 'not_found')
    const list = m.shape.filter((t) => !tables || tables.includes(t.id)), ways = new Map()
    for (const t of list) ways.set(t.id, await way(c, conn, m, t))
    const rest = list.filter((t) => !ways.get(t.id).from).map((t) => t.id)
    if (rest.length) { const BA = await import('./base.js'), b = await BA.latest(c, conn); if (b && !b.stale) { const base = await BA.load(c, conn, b, { ids: rest }); for (const t of list) if (rest.includes(t.id)) ways.set(t.id, await way(c, conn, m, t, { base })) } }
    for (const t of list) {
      const w = ways.get(t.id), copy = `b_${crypto.randomBytes(6).toString('hex')}`
      if (!w.from) { out.push({ table: t.id, label: t.label, why: w.why }); continue }
      await c.query(`create table ${sys}.${quoted(copy)} as ${rowsSql(conn, m, t, w)}`)
      const { rows: [b] } = await c.query(`insert into ${sys}.backups (change_id, kind, table_id, table_name, copy, rows, bytes, structure, log_seq) select $1, 'past', $2, $3, $4, (select count(*) from ${sys}.${quoted(copy)}), pg_total_relation_size(${literal(`${sys}.${quoted(copy)}`)}::regclass), $5, $6 returning rows::int as rows`,
        [change, t.id, t.name, copy, JSON.stringify({ id: t.id, name: t.name, label: t.label, columns: t.columns }), m.seq])
      await c.query(`insert into ${sys}.checks (kind, mark_id, table_id, label, result, why, rows) values ('past', $1, $2, $3, 'taken', $4, $5)`, [m.id, t.id, t.label, by, b.rows])
      out.push({ table: t.id, label: t.label, copy, rows: b.rows, from: w.from })
    }
    return out
  }))
}
