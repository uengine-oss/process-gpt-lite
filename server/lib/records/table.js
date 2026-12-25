// 업무 원장 — DB 저장소의 표(design.md R1 · R6): 대상 종류마다 패널 앱 하나. 표는 이벤트에서 만든 사본이라 사람이 바로 쓰지 못한다
// (쓰기 권한이 없다 — 고침은 서버가 이벤트로 받는다). 행은 원장의 보는 범위(panel_data.record_objects)대로, 민감 항목은 건의 사람에게만 보인다.
import * as R from '../panelApps/rules.js'
import { L } from '../lang.js'
import { flat, isSensitive } from './mapping.js'

const V = (app) => `panel_data.${R.ident(R.viewName(app.id))}`
const choiceText = (f) => ({ ...f, type: f.type === 'file' ? 'text' : f.type })

// the panel app's definition of one kind of object
export function appDef(rec, o, tier) {
  const fields = o.fields.map((f) => ({ ...choiceText({ key: f.key, label: f.label, type: f.type, ...(f.choices ? { choices: f.choices } : {}) }), sensitivity: isSensitive(f) ? 'sensitive' : 'internal' }))
    .filter((f) => tier === 'db' || f.sensitivity !== 'sensitive')
  if (!fields.length) return null
  const title = fields.some((f) => f.key === o.title) ? o.title : fields[0].key
  const rest = fields.filter((f) => f.key !== title)
  const amount = rest.find((f) => f.type === 'number'), badge = rest.find((f) => f.type === 'choice')
  return {
    version: 1, title: `${rec.title} · ${o.label}`.slice(0, 80), icon: o.icon, description: L(`「${rec.title}」 프로세스를 하면서 저절로 쌓이는 업무 기록이에요. 고치기와 통계는 업무 기록 화면에서 해요.`, `Records kept by running the process "${rec.title}". Edit and see statistics on the records screen.`),
    sheet: String(o.label).replace(/[\\/?*[\]:]/g, '').slice(0, 28) || L('기록', 'Records'), fields, computed: [],
    views: { list: { title, subtitle: rest.filter((f) => ['text', 'date'].includes(f.type)).slice(0, 2).map((f) => f.key), ...(amount ? { value: amount.key } : {}), ...(badge ? { badge: badge.key } : {}) }, summary: [L({ label: '전체', agg: 'count', suffix: '건' }, { label: 'Total', agg: 'count' })] },
    form: fields.map((f) => f.key), tier, access: { read: ['member'], create: ['nobody'], update: ['nobody'], delete: ['nobody'] }, fieldRules: {}, record: { id: rec.id, type: o.type },
  }
}

const column = (f) => `${R.col(f.key)} ${R.SQL_TYPE[f.type] || 'text'}`
export function createSql(app, rec) {
  const Q = R.qualified(app.id)
  return [
    `create table ${Q} (id uuid primary key, created_by uuid, created_at timestamptz not null default now(), updated_at timestamptz not null default now()${app.def.fields.map((f) => `, ${column(f)}`).join('')})`,
    `alter table ${Q} enable row level security`,
    ...accessSql(app, rec),
  ]
}
function accessSql(app, rec) {
  const Q = R.qualified(app.id), id = `${R.literal(rec.id)}::uuid`
  const open = ['id', 'created_by', 'created_at', 'updated_at', ...app.def.fields.filter((f) => f.sensitivity !== 'sensitive').map((f) => `c_${f.key}`)]
  const hidden = app.def.fields.filter((f) => f.sensitivity === 'sensitive')
  const cols = app.def.fields.map((f) => (f.sensitivity === 'sensitive' ? `case when p.id is not null then t.${R.col(f.key)} end as ${R.col(f.key)}` : `t.${R.col(f.key)}`))
  return [
    `drop view if exists ${V(app)}`,
    `drop policy if exists "pa_read" on ${Q}`,
    `create policy "pa_read" on ${Q} for select to authenticated using (id in (select panel_data.record_objects(${id}, 'row')))`,
    `revoke all on ${Q} from public, anon, authenticated`,
    `grant select (${open.map(R.ident).join(', ')}) on ${Q} to authenticated`,
    `create view ${V(app)} with (security_barrier = true) as select t.id, t.created_by, t.created_at, t.updated_at, ${cols.join(', ')},
       ${hidden.length ? `case when p.id is null then array[${hidden.map((f) => R.literal(f.key)).join(', ')}]::text[] else '{}'::text[] end` : `'{}'::text[]`} as _hidden
       from ${Q} t left join (select x as id from panel_data.record_objects(${id}, 'people') x) p on p.id = t.id
       where t.id in (select panel_data.record_objects(${id}, 'row'))`,
    `revoke all on ${V(app)} from public, anon, authenticated`,
    `grant select on ${V(app)} to authenticated`,
  ]
}
// the fields moved with a new mapping: the table is made again (it is only a copy of the events)
export const dropSql = (app) => [`drop view if exists ${V(app)}`, `drop table if exists ${R.qualified(app.id)}`]
export const run = async (c, statements) => { for (const s of statements) await c.query(s); await c.query(`notify pgrst, 'reload schema'`) }

export const appsOf = async (c, rec) => (await c.query('select * from pro_panel_apps where record_id=$1 order by created_at', [rec.id])).rows

// (a value kept under an earlier mapping may be of another kind: it is not forced into the column)
const FITS = { number: (v) => typeof v === 'number', date: (v) => /^\d{4}-\d{2}-\d{2}$/.test(v), checkbox: (v) => typeof v === 'boolean' }
export const cell = (f, v) => { const x = flat(v); return x === '' || (FITS[f.type] && !FITS[f.type](x)) ? null : x }
export async function upsert(c, rec, mapping, objects) {
  for (const app of await appsOf(c, rec)) {
    if (app.tier !== 'db') continue
    const mine = objects.filter((o) => o.type === app.record_type)
    const gone = mine.filter((o) => !o.active).map((o) => o.id)
    if (gone.length) await c.query(`delete from ${R.qualified(app.id)} where id = any($1::uuid[])`, [gone])
    const live = mine.filter((o) => o.active)
    const cols = app.def.fields.map((f) => R.col(f.key))
    for (let i = 0; i < live.length; i += 500) {
      const rows = live.slice(i, i + 500).map((o) => ({ id: o.id, created_by: o.created_by, created_at: o.created_at, ...Object.fromEntries(app.def.fields.map((f) => [`c_${f.key}`, cell(f, o.vals[f.key])])) }))
      await c.query(`insert into ${R.qualified(app.id)} (id, created_by, created_at, ${cols.join(', ')})
          select id, created_by, coalesce(created_at, now()), ${cols.join(', ')} from jsonb_populate_recordset(null::${R.qualified(app.id)}, $1::jsonb)
          on conflict (id) do update set updated_at = now(), ${cols.map((k) => `${k}=excluded.${k}`).join(', ')}`, [JSON.stringify(rows)])
    }
  }
}
export async function clear(c, rec) { for (const app of await appsOf(c, rec)) if (app.tier === 'db') await c.query(`delete from ${R.qualified(app.id)}`) }
