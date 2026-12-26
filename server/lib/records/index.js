// 업무 원장 — 프로세스를 돌리면 저절로 쌓이는 업무 기록(change process-system-of-record). 화면과 다른 모듈이 부르는 곳이다.
//   이벤트(store.js)가 원본이고, 접은 상태 · 표(table.js) · 엑셀(sheet.js)은 거기서 만든 사본이다. 진행 보드는 이것을 읽지 않는다.
//   installPack(procKey, pack) · linkFor(procKey) — 예제 프로세스 · 진행 보드가 쓰는 계약(I3)
import crypto from 'node:crypto'
import { config } from '../../config.js'
import { admin, q } from '../supa.js'
import { statusSql } from '../enums.js'
import { namesOf } from '../people.js'
import { isAdmin } from '../team.js'
import * as FD from '../folders/service.js'
import { L } from '../lang.js'
import * as SRC from './sources.js'
import * as F from './fold.js'
import * as MP from './mapping.js'
import * as ST from './store.js'
import * as TB from './table.js'
import * as CU from './catchup.js'
import * as SH from './sheet.js'
import * as AC from './access.js'
import * as STATS from './stats.js'
import { threeWay } from './merge.js'

const T = () => config.tenantId
const err = (status, message, code) => Object.assign(new Error(message), { status, code })
const hand = () => `hand:${crypto.randomUUID()}`

// a server newer than its database (sql/095 not run): the screens say so, nothing else changes
export async function ready() {
  const [r] = await q(`select to_regclass('public.pro_records') is not null and to_regprocedure('panel_data.record_cases(uuid)') is not null as ok`)
  return !!r?.ok
}
export async function assertReady() { if (!await ready()) throw err(503, L('업무 기록은 준비 중이에요. 데이터베이스 준비가 끝나면 쓸 수 있어요.', 'Records are being set up. They can be used once the database is ready.'), 'not_ready') }

// a process key → which engine it runs on: a registered definition, else a process of the company map
export async function kindOf(key) {
  const [d] = await q('select id from proc_def where tenant_id=$1 and lower(id)=lower($2) and coalesce(isdeleted,false)=false limit 1', [T(), String(key)])
  return d ? { kind: 'def', key: d.id } : { kind: 'map', key: String(key) }
}

// ---------- what others call (I3) ----------
export async function installPack(procKey, pack, { kind = null } = {}) {
  if (!pack || typeof pack !== 'object' || !Array.isArray(pack.objects)) throw err(400, L('꾸러미의 모양이 올바르지 않아요.', 'The pack is not in a valid form.'), 'pack')
  const at = kind ? { kind, key: String(procKey) } : await kindOf(procKey)
  await q(`insert into pro_record_packs (tenant_id, proc_kind, proc_key, pack) values ($1,$2,$3,$4) on conflict (tenant_id, proc_kind, proc_key) do update set pack=excluded.pack, updated_at=now()`, [T(), at.kind, at.key, JSON.stringify(pack)])
  return { ok: true, kind: at.kind, key: at.key }
}
// where a process's records are, for whoever draws a link to them → {id, state, store, title, url} | null
export async function linkFor(procKey, { kind = null } = {}) {
  try {
    const at = kind ? { kind, key: String(procKey) } : await kindOf(procKey)
    const [r] = await q('select id, state, store, title from pro_records where tenant_id=$1 and proc_kind=$2 and lower(proc_key)=lower($3) and mapping_version > 0', [T(), at.kind, at.key])
    return r ? { ...r, url: `/records/${r.id}` } : null
  } catch (e) { if (ST.isMissing(e)) return null; throw e }
}
// the same, for one person's screen (the board's 「기록 · 통계」): none when they could not open it. Read with the board, never kept with it
export async function linkForUser(user, procKey, kind) {
  try {
    const r = await linkFor(procKey, { kind })
    return r && await AC.open(user, r.id).then(() => ({ id: r.id, url: r.url, state: r.state }), (e) => { if (e.status === 404) return null; throw e })
  } catch (e) { console.warn('[records] link', e.message); return null }
}
const packOf = async (kind, key) => (await q('select pack from pro_record_packs where tenant_id=$1 and proc_kind=$2 and lower(proc_key)=lower($3)', [T(), kind, key]))[0]?.pack || null

// ---------- turning on ----------
const kindIn = (k) => { if (!['def', 'map'].includes(k)) throw err(400, L('프로세스의 종류가 올바르지 않아요.', 'The kind of process is not valid.')); return k }
// processes that have no records yet, for the ones who may turn them on
export async function candidates(user) {
  await assertReady()
  const admin_ = await isAdmin(user)
  const defs = await q(`select d.id as key, d.name, d.owner from proc_def d where d.tenant_id=$1 and coalesce(d.isdeleted,false)=false and coalesce(d.type,'') <> 'dmn' and ($2 or d.owner is null or d.owner='' or d.owner=$3)
      and not exists (select 1 from pro_records r where r.tenant_id=$1 and r.proc_kind='def' and lower(r.proc_key)=lower(d.id) and r.mapping_version > 0) order by d.name`, [T(), admin_, String(user.id)])
  const out = defs.map((d) => ({ kind: 'def', key: d.key, name: d.name || d.key }))
  if (admin_) {
    try {
      const MB = await import('../boards/mapBoard.js')
      const have = new Set((await q(`select proc_key from pro_records where tenant_id=$1 and proc_kind='map' and mapping_version > 0`, [T()])).map((r) => r.proc_key))
      for (const b of await MB.mapBoards(user)) { const key = b.id; if (key && !have.has(key)) out.push({ kind: 'map', key, name: b.name || key }) }
    } catch (e) { console.warn('[records] map processes', e.message) }
  }
  return out
}
export async function propose(user, { kind, key }, deps = {}) {
  await assertReady()
  await AC.assertSetUp(user, kindIn(kind), key)
  const { name, steps } = await SRC.stepsOf(kind, key, deps)
  const p = await MP.propose({ name, steps, pack: await packOf(kind, key) }, deps)
  return { name, steps, ...p }
}

async function makeFolder(user, title) {
  const base = L(`${title} 업무 기록`, `${title} records`).slice(0, 60)
  for (let i = 1; i < 20; i++) {
    try { return await FD.createFolder(user, { name: i === 1 ? base : `${base} ${i}`, description: L(`「${title}」 프로세스의 업무 기록이 만드는 지식이에요.`, `Made by the records of the process "${title}".`) }) } catch (e) { if (e.status !== 409) throw e }
  }
  throw err(409, L('업무 기록을 둘 지식을 만들지 못했어요.', "I couldn't make the knowledge for the records."))
}
// (the knowledge it was in may have been removed since: a new one is made)
async function ensureFolder(rec, user) {
  if (rec.folder_id && await FD.folderById(rec.folder_id)) return
  await q('update pro_records set folder_id=$2 where id=$1 and folder_id is not distinct from $3', [rec.id, (await makeFolder(user, rec.title)).id, rec.folder_id])
}
// one panel app per kind of object, in the store the record uses. Inside the caller's transaction.
async function placeTables(c, rec, mapping, user) {
  const had = await TB.appsOf(c, rec)
  const removed = []
  for (const a of had.filter((x) => !mapping.objects.some((o) => o.type === x.record_type))) {
    if (a.tier === 'db') await TB.run(c, TB.dropSql(a)); else removed.push(a)
    await c.query('delete from pro_panel_apps where id=$1', [a.id])
  }
  for (const o of mapping.objects) {
    const def = TB.appDef(rec, o, rec.store)
    let app = had.find((x) => x.record_type === o.type)
    if (app?.tier === 'db') await TB.run(c, TB.dropSql(app)); else if (app && (rec.store === 'db' || !def)) removed.push(app)
    // (every field sensitive: there is no sheet to show, and the one there was goes too)
    if (!def) { if (app) await c.query('delete from pro_panel_apps where id=$1', [app.id]); continue }
    if (app) { [app] = (await c.query(`update pro_panel_apps set title=$2, icon=$3, def=$4, tier=$5, folder_id=$6, db_table=null, updated_at=now() where id=$1 returning *`, [app.id, def.title, def.icon, def, rec.store, rec.folder_id])).rows }
    else {
      const file = `${def.title}`.replace(/[\\/:*?"<>|\n\r\t]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60)
      ;[app] = (await c.query(`insert into pro_panel_apps (folder_id, title, icon, def_path, sheet_path, def, created_by, tier, kind, privacy_ack, record_id, record_type)
          values ($1,$2,$3,$4,$5,$6,$7,$8,'list',true,$9,$10) returning *`, [rec.folder_id, def.title, def.icon, `apps/${file} (${o.type}).panel.json`, `apps/${file} (${o.type}).xlsx`, def, user.id, rec.store, rec.id, o.type])).rows
      // (it lives on the records screen: a person puts it on their Home if they want it there)
      await c.query('insert into pro_panel_app_prefs (user_id, app_id, hidden) values ($1,$2,true) on conflict (user_id, app_id) do nothing', [user.id, app.id])
    }
    if (rec.store === 'db') {
      await TB.run(c, TB.createSql(app, rec))
      await c.query('update pro_panel_apps set db_table=$2 where id=$1', [app.id, `panel_data.app_${app.id.replace(/-/g, '').slice(0, 16)}`])
      const { rows } = await c.query('select * from pro_record_objects where record_id=$1 and type=$2 and active', [rec.id, o.type])
      if (rows.length) await TB.upsert(c, rec, mapping, rows)
    }
  }
  return removed
}
// files a store no longer keeps (what the folder's history has stays there — said on the screen)
async function dropFiles(rec, apps, user) {
  if (!apps.length) return
  const { default: fs } = await import('node:fs/promises'), { default: path } = await import('node:path')
  const folder = await FD.folderById(rec.folder_id)
  if (!folder) return
  for (const a of apps) await fs.rm(path.join(folder.repo_path, a.sheet_path), { force: true })
  await q('delete from pro_record_sheets where record_id=$1 and type = any($2)', [rec.id, apps.map((a) => a.record_type)])
  await FD.commitMain(folder, { name: user.name, email: user.email }, L(`업무 기록: 엑셀 사본을 내림(${rec.title})`, `Records: sheet copy taken down (${rec.title})`)).catch((e) => console.warn('[records] commit', e.message))
}
const knownOf = (mapping) => [...mapping.links, ...mapping.ignored].map((l) => `${l.step} ${l.source}`)
async function writeVersion(s, mapping, steps, user, source) {
  const v = s.rec.mapping_version + 1
  await s.c.query('insert into pro_record_mappings (record_id, version, mapping, steps, source, confirmed_by) values ($1,$2,$3,$4,$5,$6)', [s.rec.id, v, JSON.stringify(mapping), JSON.stringify(steps), source, user.id])
  await s.c.query('update pro_records set mapping_version=$2, def_change=null, def_checked_at=now(), next_run_at=now(), updated_at=now() where id=$1', [s.rec.id, v])
  Object.assign(s.rec, { mapping_version: v, def_change: null })
  s.mapping = mapping
  await s.append({ key: `mapping:${v}`, kind: 'mapping', actor: user.id, body: { version: v, known: knownOf(mapping) } })
  return v
}

// A person confirms the mapping they looked at: the records begin. backfill: read what was finished before today too
export async function enable(user, { kind, key, mapping, store = 'db', visibility = 'people', backfill = true, title = '', source = 'person' }) {
  await assertReady()
  await AC.assertSetUp(user, kindIn(kind), key)
  const { name, steps } = await SRC.stepsOf(kind, key)
  const m = MP.normalize(mapping, steps)
  checkPlace(store, visibility)
  if (visibility === 'team') await assertWiden(user, kind, key)
  const [had] = await q('select * from pro_records where tenant_id=$1 and proc_kind=$2 and lower(proc_key)=lower($3)', [T(), kind, key])
  if (had?.mapping_version > 0) throw Object.assign(err(409, L('이 프로세스는 이미 업무 기록을 하고 있어요.', 'This process already keeps records.'), 'exists'), { id: had.id })
  const name_ = String(title || name).trim().slice(0, 60)
  const [rec] = await q(`insert into pro_records (tenant_id, proc_kind, proc_key, title, store, visibility, since, created_by, next_run_at) values ($1,$2,$3,$4,$5,$6,$7,$8, now())
      on conflict (tenant_id, proc_kind, proc_key) do update set title=excluded.title, store=excluded.store, visibility=excluded.visibility, since=excluded.since where pro_records.mapping_version = 0 returning *`,
  [T(), kind, key, name_, store, visibility, backfill ? null : new Date().toISOString(), user.id])
  if (!rec) throw err(409, L('이 프로세스는 이미 업무 기록을 하고 있어요.', 'This process already keeps records.'), 'exists')
  await ensureFolder(rec, user)
  await ST.change(rec.id, async (s) => {
    if (s.rec.mapping_version > 0) throw err(409, L('이 프로세스는 이미 업무 기록을 하고 있어요.', 'This process already keeps records.'), 'exists')
    await writeVersion(s, m, MP.stepsSnapshot(steps), user, source)
    await placeTables(s.c, s.rec, m, user)
  })
  return { id: rec.id }
}
function checkPlace(store, visibility) {
  if (!['db', 'sheet'].includes(store) || !['people', 'team'].includes(visibility)) throw err(400, L('저장할 곳이나 보는 범위가 올바르지 않아요.', 'The store or who may see it is not valid.'))
  if (store === 'sheet' && visibility !== 'team') throw err(422, L('엑셀 파일은 행을 사람마다 가려 줄 수 없어서, 보는 범위가 「팀 전체」일 때만 고를 수 있어요.', "An Excel file can't hide rows from some people, so it can be chosen only when the whole team may see the records."), 'visibility')
}
// showing every row to the whole team: the ones who see every row themselves — an administrator or the definition's named owner
async function assertWiden(user, kind, key) {
  const [own_] = await q(`select 1 from proc_def where tenant_id=$1 and lower(id)=lower($2) and owner=$3`, [T(), String(key), String(user.id)])
  if (!(kind === 'def' && own_) && !await isAdmin(user)) throw err(403, L('「팀 전체」에게 보이게 하는 것은 관리자나 이 프로세스의 담당자만 할 수 있어요.', "Only an administrator or this process's named owner can show the records to the whole team."), 'forbidden')
}

// ---------- the record ----------
export async function list(user) {
  await assertReady()
  const rows = await q(`select r.*, (select count(*)::int from pro_record_cases c where c.record_id=r.id and c.state <> 'cancelled') as cases from pro_records r where r.tenant_id=$1 and r.mapping_version > 0 order by r.title`, [T()])
  const out = []
  for (const r of rows) {
    const a = await AC.open(user, r.id).catch((e) => { if (e.status === 404) return null; throw e })
    if (!a) continue
    const m = await ST.mappingOf(null, r)
    const waiting = (await issues(user, r.id, { access: a })).length
    out.push({ id: r.id, title: r.title, kind: r.proc_kind, state: r.state, store: r.store, visibility: r.visibility, objects: m.mapping.objects.map((o) => ({ label: o.label, icon: o.icon })), cases: a.mine && r.visibility !== 'team' ? a.mine.size : r.cases, waiting, def_change: !!r.def_change, updated_at: r.updated_at, synced_at: r.synced_at })
  }
  return out
}
export async function get(user, id) {
  await assertReady()
  const { rec, manager, setUp, all } = await AC.open(user, id)
  CU.nudge(rec.id)
  const m = await ST.mappingOf(null, rec)
  const folder = rec.folder_id ? await FD.folderById(rec.folder_id) : null
  const [behind] = await q('select max(last_error) as e, count(*) filter (where seq < $2)::int as n from pro_record_sheets where record_id=$1', [rec.id, rec.folded_seq])
  return {
    id: rec.id, title: rec.title, kind: rec.proc_kind, key: rec.proc_key, state: rec.state, store: rec.store, visibility: rec.visibility, since: rec.since, version: rec.mapping_version, seq: Number(rec.folded_seq), synced_at: rec.synced_at, error: setUp || manager ? rec.last_error || behind?.e || null : rec.last_error ? 'yes' : null,
    objects: m.mapping.objects.map((o) => ({ ...o, fields: o.fields.map((f) => ({ ...f, sensitive: MP.isSensitive(f) })), sheet: SH.sheetFields(o).length > 0 })),
    def_change: rec.def_change, folder: folder ? { slug: folder.slug, name: folder.name } : null, issues: (await issues(user, id)).length,
    can: { setUp, manage: manager, all, widen: manager },
  }
}
export async function mapping(user, id) {
  const { rec, setUp } = await AC.open(user, id)
  if (!setUp) await AC.assertSetUp(user, rec.proc_kind, rec.proc_key)
  const m = await ST.mappingOf(null, rec)
  let steps = m.steps, now = null
  try { now = (await SRC.stepsOf(rec.proc_kind, rec.proc_key)).steps } catch (e) { if (e.status !== 404) console.warn('[records] steps', e.message) }
  const change = now ? MP.changeOf(m.steps, now, m.mapping) : { missing: true }
  return { version: rec.mapping_version, mapping: m.mapping, steps: now || steps, change, confirmed_at: m.confirmed_at, confirmed_by: m.confirmed_by ? (await namesOf([m.confirmed_by]))[m.confirmed_by] : null }
}
export async function confirmMapping(user, id, { mapping: raw, version }) {
  const { rec } = await AC.open(user, id)
  await AC.assertSetUp(user, rec.proc_kind, rec.proc_key)
  const { steps } = await SRC.stepsOf(rec.proc_kind, rec.proc_key)
  const m = MP.normalize(raw, steps)
  // what the whole team would newly see there: an item that is not sensitive any more (its kept values), or a step's item newly linked to
  // an item that is not one. The same people who may widen the records
  const shownNow = (x) => {
    const shown = new Set(x.objects.flatMap((o) => o.fields.filter((f) => f.sensitive === false).map((f) => `${o.type} ${f.key}`)))
    return new Set([...shown, ...x.links.filter((l) => shown.has(`${l.object} ${l.field}`)).map((l) => `link ${l.step} ${l.source}`)])
  }
  if (rec.visibility === 'team') {
    const was = shownNow((await ST.mappingOf(null, rec)).mapping)
    if ([...shownNow(m)].some((k) => !was.has(k))) await assertWiden(user, rec.proc_kind, rec.proc_key)
  }
  await ensureFolder(rec, user)
  let removed = []
  await ST.change(rec.id, async (s) => {
    if (Number(version) !== s.rec.mapping_version) throw err(409, L('다른 사람이 먼저 연결을 바꿨어요. 새로 불러온 연결을 확인해 주세요.', 'Someone else changed the mapping first. Check the one just loaded.'), 'version')
    for (const o of m.objects) { const was = s.mapping.objects.find((x) => x.type === o.type); if (was && was.per !== o.per) throw err(422, L(`이미 쌓인 「${o.label}」은(는) 「건마다 하나」와 「여러 건이 함께」 사이를 바꿀 수 없어요. 새 업무 대상으로 만들어 주세요.`, `"${o.label}" already has records, so it cannot change between one per case and shared. Make a new business object.`), 'mapping') }
    await writeVersion(s, m, MP.stepsSnapshot(steps), user, 'person')
    removed = await placeTables(s.c, s.rec, m, user)
  })
  await dropFiles(rec, removed, user)
  await SH.refresh(rec.id).catch((e) => console.warn('[records] sheet', e.message))
  return get(user, id)
}
export async function settings(user, id, { store, visibility, state }) {
  const { rec } = await AC.open(user, id)
  await AC.assertSetUp(user, rec.proc_kind, rec.proc_key)
  if (state !== undefined && !['on', 'paused'].includes(state)) throw err(400, L('상태가 올바르지 않아요.', 'The state is not valid.'))
  if (store && store !== rec.store) await ensureFolder(rec, user)
  let removed = []
  await ST.change(rec.id, async (s) => {
    const next = { store: store ?? s.rec.store, visibility: visibility ?? s.rec.visibility }
    if (s.rec.store === 'sheet' && next.store === 'sheet' && next.visibility === 'people') throw err(422, L('엑셀에 두는 동안에는 보는 범위를 좁힐 수 없어요. 저장할 곳을 먼저 데이터베이스로 바꿔 주세요.', 'While the records are kept in Excel their audience cannot be narrowed. Move them to the database first.'), 'visibility')
    checkPlace(next.store, next.visibility)
    if (next.visibility === 'team' && s.rec.visibility !== 'team') await assertWiden(user, rec.proc_kind, rec.proc_key)
    const moved = next.store !== s.rec.store
    await s.c.query('update pro_records set store=$2, visibility=$3, state=$4, next_run_at=now(), updated_at=now() where id=$1', [rec.id, next.store, next.visibility, state ?? s.rec.state])
    Object.assign(s.rec, next)
    if (moved) removed = await placeTables(s.c, s.rec, s.mapping, user)
  })
  await dropFiles(rec, removed, user)
  await SH.refresh(rec.id).catch((e) => console.warn('[records] sheet', e.message))
  return get(user, id)
}
export async function rebuild(user, id) {
  const { rec } = await AC.open(user, id)
  await AC.assertSetUp(user, rec.proc_kind, rec.proc_key)
  const r = await ST.rebuild(rec.id)
  await q('update pro_record_sheets set seq=0 where record_id=$1', [rec.id])
  await SH.refresh(rec.id).catch((e) => console.warn('[records] sheet', e.message))
  return r
}

// ---------- rows ----------
const objectOf = (m, type) => m.mapping.objects.find((o) => o.type === type) || (() => { throw err(404, L('그런 업무 대상이 없어요.', 'There is no such business object.'), 'not_found') })()
const shown = (o, obj, full) => Object.fromEntries(o.fields.filter((f) => full || !MP.isSensitive(f)).map((f) => [f.key, obj.vals[f.key] ?? '']))
async function caseNames(rec, ids) {
  if (!ids.length) return new Map()
  const rows = await q(`select c.case_id, c.state, c.insts, coalesce(i.proc_inst_name, c.case_id) as name from pro_record_cases c left join bpm_proc_inst i on i.proc_inst_id = c.insts[cardinality(c.insts)] and i.tenant_id=$3 where c.record_id=$1 and c.case_id = any($2)`, [rec.id, ids, rec.tenant_id])
  return new Map(rows.map((r) => [r.case_id, { id: r.case_id, name: r.name, state: r.state, inst: r.insts.at(-1) || null }]))
}
export async function rows(user, id, { type, search = '', page = 0, size = 100 } = {}) {
  const a = await AC.open(user, id)
  const m = await ST.mappingOf(null, a.rec)
  const o = objectOf(m, type || m.mapping.objects[0].type)
  const [ids, people] = [await AC.idsFor(user, id, 'row'), await AC.idsFor(user, id, 'people')]
  let all = (await q('select id, vals, cases, seq::float8 as seq, via, created_at from pro_record_objects where record_id=$1 and type=$2 and active and id = any($3::uuid[]) order by created_at desc, id', [id, o.type, [...ids]]))
    .map((r) => ({ _id: r.id, _seq: r.seq, _edit: people.has(r.id), _via: r.via, _at: r.created_at, cases: r.cases, vals: shown(o, r, people.has(r.id)) }))
  const total = all.length
  const s = String(search).trim().toLowerCase()
  if (s) all = all.filter((r) => Object.values(r.vals).some((v) => String(MP.flat(v)).toLowerCase().includes(s)))
  const part = all.slice(page * size, (page + 1) * size)
  // (the names of cases the person is not in stay out)
  const names = await caseNames(a.rec, [...new Set(part.flatMap((r) => r.cases))].filter((c) => !a.mine || a.mine.has(c)))
  return { type: o.type, total, found: all.length, page, size, seq: Number(a.rec.folded_seq), rows: part.map((r) => ({ ...r, cases: r.cases.map((c) => names.get(c)).filter(Boolean).slice(-3), caseCount: r.cases.length })) }
}
function valuesOf(o, vals) {
  const out = {}, bad = []
  for (const [k, raw] of Object.entries(vals || {})) {
    const f = o.fields.find((x) => x.key === k)
    if (!f || f.type === 'file') continue
    const v = MP.valueOf(f, raw)
    if (v.ok) out[k] = v.value; else bad.push(f.label)
  }
  if (bad.length) throw Object.assign(err(422, L(`값의 형식이 맞지 않아요: ${bad.join(', ')}`, `These values don't fit: ${bad.join(', ')}`), 'value'), { problems: bad })
  return out
}
const editable = async (user, id, objectId) => { const a = await AC.open(user, id); await AC.assertPeople(user, id, objectId); return a }
const live = async (s, objectId) => { await s.loadObjects([objectId]); const o = s.state.objects.get(F.finalId(s.state, objectId)); if (!o) throw err(404, L('그 기록이 없거나 볼 수 없어요.', "That record isn't there, or you can't see it."), 'not_found'); return o }
const after = (id) => SH.refresh(id).catch((e) => console.warn('[records] sheet', e.message))

export async function addRow(user, id, { type, vals }) {
  const a = await AC.open(user, id)
  const objectId = crypto.randomUUID()
  await ST.change(a.rec.id, async (s) => {
    const o = objectOf({ mapping: s.mapping }, type)
    const v = Object.fromEntries(Object.entries(valuesOf(o, vals)).filter(([, x]) => x !== '' && x !== false))
    if (!Object.keys(v).length) throw err(422, L('적은 값이 없어요.', 'Nothing was entered.'), 'value')
    await s.append({ key: hand(), kind: 'add', actor: user.id, body: { similar: await SH.renamed(s, o, objectId, v) }, data: [{ object_id: objectId, type, vals: v }] })
  })
  await after(id)
  return { id: objectId }
}
// seq: where the record stood when the person read the row. What moved since is not overwritten: it waits as something to check
export async function editRow(user, id, objectId, { vals, seq }) {
  await editable(user, id, objectId)
  const out = await ST.change(id, async (s) => {
    const cur = await live(s, objectId)
    const o = objectOf({ mapping: s.mapping }, cur.type)
    const v = valuesOf(o, vals)
    const at = Number.isFinite(Number(seq)) && Number(seq) > 0 ? Number(seq) : cur.seq
    const r = threeWay({ fields: Object.keys(v), rows: [{ id: cur.id, vals: v }], given: null, base: await ST.objectsAt(s.c, id, at, [cur.id]), now: new Map([[cur.id, cur]]), baseSeq: at })
    for (const x of r.edits) await s.append({ key: hand(), kind: 'edit', actor: user.id, body: { similar: await SH.renamed(s, o, x.id, x.vals) }, data: [{ object_id: x.id, type: cur.type, vals: x.vals }] })
    for (const x of r.conflicts) await s.append({ key: hand(), kind: 'conflict', actor: user.id, body: { what: 'edit' }, data: [{ object_id: x.id, type: cur.type, vals: x.vals, base: x.base }] })
    return { applied: r.applied, waiting: r.waiting }
  })
  await after(id)
  return out
}
export async function removeRow(user, id, objectId) {
  await editable(user, id, objectId)
  await ST.change(id, async (s) => { const o = await live(s, objectId); if (o.active) await s.append({ key: hand(), kind: 'remove', actor: user.id, data: [{ object_id: o.id, type: o.type }] }) })
  await after(id)
  return { ok: true }
}
// how a row came to be what it is
export async function history(user, id, objectId) {
  const a = await AC.open(user, id)
  if (!(await AC.idsFor(user, id, 'row')).has(objectId)) throw err(404, L('그 기록이 없거나 볼 수 없어요.', "That record isn't there, or you can't see it."), 'not_found')
  const full = (await AC.idsFor(user, id, 'people')).has(objectId)
  const m = await ST.mappingOf(null, a.rec)
  const [obj] = await q('select type from pro_record_objects where record_id=$1 and id=$2', [id, objectId])
  const o = m.mapping.objects.find((x) => x.type === obj.type)
  const merged = (await q('select id from pro_record_objects where record_id=$1 and merged_into=$2', [id, objectId])).map((r) => r.id)
  const ev = await ST.tx((c) => ST.eventsOf(c, id, { objects: [objectId, ...merged] }))
  const names = await namesOf([...new Set(ev.map((e) => e.actor).filter(Boolean))])
  return ev.map((e) => ({ seq: e.seq, kind: e.kind, at: e.at, step: e.step_name, actor: names[e.actor] || null, agent: e.actor_kind === 'agent', what: e.body.what || e.body.via || null, again: !!e.body.reread,
    changes: e.data.filter((d) => [objectId, ...merged].includes(d.object_id)).flatMap((d) => Object.entries(d.vals).map(([k, v]) => { const f = o?.fields.find((x) => x.key === k); return f && (full || !MP.isSensitive(f)) ? { label: f.label, value: MP.flat(v) } : null })).filter(Boolean),
    erased: e.kind === 'erase' ? (o?.fields || []).filter((f) => e.body.fields?.includes(f.key)).map((f) => f.label) : undefined }))
}
// values taken out for good: from the state, the table, the sheet and the events' own values. The envelope and the fact that it was erased stay.
// What is elsewhere stays: the work item's own hand-in, older versions of the folder's file, files people downloaded.
export async function erase(user, id, objectId, { fields = null } = {}) {
  const a = await AC.open(user, id)
  if (!a.manager) throw err(403, L('값을 지우는 것은 기록 관리자(관리자 · 프로세스 담당자)만 할 수 있어요.', 'Only the record managers (administrators and the process owner) can erase values.'), 'forbidden')
  await ST.change(id, async (s) => {
    const cur = await live(s, objectId)
    const merged = [cur.id]
    for (let i = 0; i < 20; i++) { const { rows: more } = await s.c.query('select id from pro_record_objects where record_id=$1 and merged_into = any($2::uuid[]) and not id = any($2::uuid[])', [id, merged]); if (!more.length) break; merged.push(...more.map((r) => r.id)) }
    const { rows: had } = await s.c.query(`select distinct k from pro_record_event_data d, lateral (select jsonb_object_keys(d.vals) k union select jsonb_object_keys(coalesce(d.base, '{}')) union select jsonb_object_keys(coalesce(d.bad, '{}'))) x where d.record_id=$1 and d.object_id = any($2::uuid[])`, [id, merged])
    const every_ = [...new Set([...had.map((r) => r.k), ...Object.keys(cur.vals), ...(fields ? [] : s.mapping.objects.find((o) => o.type === cur.type)?.fields.map((f) => f.key) || [])])]
    const list_ = fields ? every_.filter((k) => fields.includes(k)) : every_
    if (fields && !fields.length) throw err(400, L('지울 항목을 골라 주세요.', 'Choose the fields to erase.'))
    await s.c.query('update pro_record_event_data set vals = vals - $3::text[], base = base - $3::text[], bad = bad - $3::text[] where record_id=$1 and object_id = any($2::uuid[])', [id, merged, list_])
    await s.append({ key: hand(), kind: 'erase', actor: user.id, body: { fields: list_, all: !fields }, data: merged.map((x) => ({ object_id: x, type: cur.type })) })
  })
  // sheets opened earlier were copied to storage under keys of their own: those copies go too
  const dir = `pgpt-pro/records/${id}`
  let copies = true
  try {
    for (let i = 0; i < 50; i++) {
      const { data: files, error } = await admin.storage.from('files').list(dir, { limit: 1000 })
      if (error) throw error
      if (!files.length) break
      const gone = await admin.storage.from('files').remove(files.map((f) => `${dir}/${f.name}`))
      if (gone.error) throw gone.error
    }
  } catch (e) { copies = false; console.warn('[records] erase copies', e.message) }
  await after(id)
  return { ok: true, copies, stays: ['todolist', 'folder_history', 'downloads'] }
}

// ---------- 확인할 것 ----------
export async function issues(user, id, { access = null } = {}) {
  const a = access || await AC.open(user, id)
  const list_ = await q('select key, kind, object_id, field, detail, seq::float8 as seq from pro_record_issues where record_id=$1 order by seq desc limit 500', [id])
  if (!list_.length) return []
  const people = await AC.idsFor(user, id, 'people')
  const m = await ST.mappingOf(null, a.rec)
  const ids = [...new Set(list_.flatMap((x) => [x.object_id, x.detail.with]).filter(Boolean))]
  const objs = new Map((await q('select id, type, vals, cases, active, gone from pro_record_objects where record_id=$1 and id = any($2::uuid[])', [id, ids])).map((o) => [o.id, o]))
  const names = await namesOf([...new Set(list_.map((x) => x.detail.actor).filter(Boolean))])
  const about = (oid) => { const x = objs.get(oid), o = x && m.mapping.objects.find((y) => y.type === x.type); return x && o ? { id: oid, object: o.label, title: String(MP.flat(x.vals[o.title]) || L('(이름 없음)', '(no name)')).slice(0, 80), cases: x.cases.length, vals: o.fields.filter((f) => (x.vals[f.key] ?? '') !== '').slice(0, 6).map((f) => ({ label: f.label, value: MP.flat(x.vals[f.key]) })) } : null }
  const out = []
  for (const x of list_) {
    const general = ['unknown', 'file'].includes(x.kind)
    // both values of a clash are shown whole: only to the ones who may see and change that row
    if (general ? !(a.setUp || a.manager) : !people.has(x.object_id) || (x.kind === 'same' && !people.has(x.detail.with))) continue
    const o = objs.get(x.object_id), od = o && m.mapping.objects.find((y) => y.type === o.type), f = od?.fields.find((y) => y.key === x.field)
    if (!general && (!od || (x.field && !f))) continue
    out.push({ key: x.key, kind: x.kind, at: x.detail.at || null, who: names[x.detail.actor] || null, step: x.detail.stepName || x.detail.step || null, by: x.detail.by || null, what: x.detail.what || null,
      about: x.object_id ? about(x.object_id) : null, other: x.detail.with ? about(x.detail.with) : null,
      ...(f ? { field: { key: f.key, label: f.label, type: f.type, choices: f.choices }, now: MP.flat(o.vals[f.key]), sent: x.kind === 'bad' ? x.detail.raw : MP.flat(x.detail.sent), base: MP.flat(x.detail.base) } : {}),
      ...(x.kind === 'unknown' ? { source: x.field } : {}), ...(x.kind === 'file' ? { problem: x.detail.problem } : {}) })
  }
  return out
}
export async function resolve(user, id, { key, take: choice, value, into }) {
  const a = await AC.open(user, id)
  const mine = (await issues(user, id, { access: a })).find((x) => x.key === key)
  if (!mine) throw err(404, L('이미 처리됐거나 볼 수 없는 항목이에요.', 'This was already handled, or you cannot see it.'), 'not_found')
  await ST.change(id, async (s) => {
    const x = s.state.issues.get(key)
    if (!x) throw err(409, L('다른 사람이 먼저 처리했어요.', 'Someone else handled it first.'), 'handled')
    const base = { key: hand(), actor: user.id }
    const o = x.object_id ? await live(s, x.object_id) : null
    const row = o && [{ object_id: o.id, type: o.type }]
    if (choice === 'keep' && x.kind !== 'same') return s.append({ ...base, kind: 'dismiss', body: { issue: key }, data: row || [] })
    if (x.kind === 'conflict' && choice === 'sent') return s.append({ ...base, kind: 'resolve', body: { issue: key }, data: [{ ...row[0], vals: { [x.field]: x.detail.sent } }] })
    if (['conflict', 'bad'].includes(x.kind) && choice === 'value') {
      const v = valuesOf(s.mapping.objects.find((y) => y.type === o.type), { [x.field]: value })
      return s.append({ ...base, kind: 'resolve', body: { issue: key }, data: [{ ...row[0], vals: v }] })
    }
    if (x.kind === 'gone' && choice === 'restore') return s.append({ ...base, kind: 'restore', body: {}, data: row })
    if (x.kind === 'remove' && choice === 'remove') return s.append({ ...base, kind: 'remove', data: row })
    if (x.kind === 'same' && choice === 'merge') {
      const other = await live(s, x.detail.with)
      const keep = into === other.id ? other : o, from = keep === o ? other : o
      return s.append({ ...base, kind: 'merge', body: { from: from.id, into: keep.id }, data: [from, keep].map((y) => ({ object_id: y.id, type: y.type })) })
    }
    if (x.kind === 'same' && choice === 'differ') return s.append({ ...base, kind: 'differ', body: { a: x.object_id, b: x.detail.with }, data: [x.object_id, x.detail.with].map((y) => ({ object_id: y, type: o.type })) })
    throw err(400, L('그렇게 처리할 수 없는 항목이에요.', 'This cannot be handled that way.'))
  })
  await after(id)
  return { ok: true }
}

// ---------- the sheet ----------
export async function sheet(user, id, { type }) { const a = await AC.open(user, id); return SH.open(user, a.rec, type) }
export async function sheetSaved(user, id, { type, url, seq }) { const a = await AC.open(user, id); return SH.saved(user, a.rec, type, { url, seq }) }

// ---------- 통계 ----------
// over what this person may see: every case, or the ones they are in
export async function stats(user, id, { from = null } = {}) {
  const a = await AC.open(user, id)
  const { rec } = a
  const m = await ST.mappingOf(null, rec)
  const seeAll = a.all
  const since = from && /^\d{4}-\d{2}-\d{2}$/.test(from) ? new Date(`${from}T00:00:00+09:00`) : null
  const cases = (await q('select case_id, state, insts, started_at, ended_at from pro_record_cases where record_id=$1', [id])).filter((c) => (seeAll || a.mine?.has(c.case_id)) && (!since || new Date(c.started_at) >= since))
  const ids = cases.map((c) => c.case_id), has = new Set(ids)
  const events = await q(`select seq::float8 as seq, kind, at, started_at, actor, case_id, step_id, step_name, todo_id, rev, body from pro_record_events where record_id=$1 and kind='step' and case_id = any($2) order by seq`, [id, ids])
  const inst = new Map(cases.filter((c) => c.state === 'running').flatMap((c) => c.insts.map((i) => [i, c.case_id])))
  const now = (await q(`select distinct t.proc_inst_id, t.activity_id, t.activity_name from todolist t where t.tenant_id=$1 and t.proc_inst_id = any($2) and ${statusSql('t.')} in ('IN_PROGRESS','PENDING','SUBMITTED') and coalesce(t.activity_id,'') <> 'intake'`, [rec.tenant_id, [...inst.keys()]]))
    .map((t) => ({ case_id: inst.get(t.proc_inst_id), step_id: t.activity_id, step_name: t.activity_name }))
  const [seen, open] = [await AC.idsFor(user, id, 'row'), await AC.idsFor(user, id, 'people')]
  const objects = (await q('select id, type, vals, cases from pro_record_objects where record_id=$1 and active', [id])).filter((o) => seen.has(o.id) && (!since || !o.cases.length || o.cases.some((c) => has.has(c)))).map((o) => ({ ...o, cases: o.cases.filter((c) => has.has(c)) }))
  const names = await namesOf([...new Set(events.map((e) => e.actor).filter(Boolean))])
  const steps = m.steps.map((s) => ({ id: s.id, name: s.name }))
  return { scope: seeAll ? 'all' : 'mine', k: STATS.K, ...STATS.common({ cases, events, steps, now }), own: STATS.own({ stats: m.mapping.stats, mapping: m.mapping, objects, events, cases, now, names, open, ranged: !!since }), at: new Date().toISOString() }
}
