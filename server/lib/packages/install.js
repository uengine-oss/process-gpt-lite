// 프로세스 패키지 설치 — 관리자가 고른 패키지의 스킬 · 회사 자료 테이블 · 프로세스를 한 번에 넣는다 (change company-process-examples, design.md D2).
// 다 되거나 하나도 안 된다: 스킬 → 테이블 → 마지막에 프로세스(정의 · 양식 · 역할 담당 · 설치 기록)를 한 트랜잭션으로 넣고, 가운데서 멈추면 한 일을 거꾸로
// 되돌린다. 한 일은 하기 전에 설치 기록(pro_packages.undo)에 적어 두므로, 서버가 꺼져도 다음에 목록을 열거나 설치할 때 되돌린다.
// 회사에 있던 것은 소리 없이 바꾸지 않는다 — 프로세스 · 스킬은 이름이 겹치면 다른 이름으로, 테이블은 다른 프로세스가 맡고 있으면 사람이 「테이블 없이」를 고른다.
// 패키지는 정의일 뿐이다: 진행 중인 건도 쌓인 자료도 들어오지 않는다.
//   engine 'def' — 등록된 프로세스(Process GPT 의 엔진) · 'map' — 회사 프로세스 지도의 프로세스(지도에서 바로 도는 건)
import crypto from 'node:crypto'
import { config } from '../../config.js'
import { pool, q } from '../supa.js'
import { L } from '../lang.js'
import { isAdmin, listTeam } from '../team.js'
import { cypher, ontologyEnabled } from '../ontology/store.js'
import * as X from './spec.js'
import { newer } from './format.js'
import * as SRC from './source.js'
import * as SKILL from './skills.js'
import { defBpmn } from './bpmn.js'

const T = () => config.tenantId
const err = (status, message, code, more = {}) => Object.assign(new Error(message), { status, code, ...more })
export const LEASE_MIN = 10
export const TEST = { stopAt: null } // (tests: the installation stops there — 'crash:<at>' leaves it as a server that went down)
const sor = () => import('../sor/index.js')
const changed = () => err(409, L('살펴보는 동안 회사의 프로세스나 테이블이 달라졌어요. 다시 확인하고 설치해 주세요.', 'Something changed while you were looking. Check again and install.'), 'changed')
export const assertAdmin = async (user) => { if (!await isAdmin(user)) throw err(403, L('패키지는 관리자만 설치할 수 있어요.', 'Only an administrator can install a package.'), 'not_admin') }
const markOf = (spec) => JSON.stringify({ package: spec.id })
const sorted = (v) => (Array.isArray(v) ? v.map(sorted) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, sorted(v[k])])) : v)
const printOf = (def) => crypto.createHash('sha256').update(JSON.stringify(sorted(def))).digest('hex')
const formPrint = (f) => printOf({ html: f.html, fields: f.fields_json })
const FORMS = 'select uuid, id, html, activity_id, fields_json from form_def where lower(proc_def_id)=lower($1) and tenant_id=$2'
// (an id written inside a definition, a drawing or a form, given another name)
const renameIn = (text, names) => { let t = String(text ?? ''); for (const [a, b] of names) t = t.replace(new RegExp(`(?<![A-Za-z0-9_])${a.replace(/[^A-Za-z0-9_]/g, '\\$&')}(?![A-Za-z0-9_])`, 'g'), b); return t }
const boardOf = (engine, key) => (engine === 'map' ? `/boards/map/${encodeURIComponent(key)}` : `/boards/${key}`)
const mapOf = (engine, key) => (engine === 'map' ? `/process-map?proc=${encodeURIComponent(key)}` : `/boards/${key}?view=bpmn`)

// ---------- what is there now ----------
const defAt = async (id) => (await q('select id, name, definition, coalesce(isdeleted,false) as gone from proc_def where lower(id)=lower($1) and tenant_id=$2', [id, T()]))[0] || null
const mapStatus = async () => new Map((await cypher('MATCH (b:Process) RETURN b.key AS key, b.status AS status, b.name AS name')).map((r) => [r.key, r]))
const journal = async () => new Map((await q('select * from pro_packages where tenant_id=$1', [T()])).map((r) => [`${r.engine} ${r.package_id}`, r]))
// installed: its record says so, and its process is really there
async function thereOf(row, onMap) {
  if (!row || row.state !== 'on') return null
  if (row.engine === 'map') { const m = onMap?.get(row.proc_key); return onMap && (!m || m.status === 'gone') ? null : { version: row.version, key: row.proc_key, name: m?.name || row.name } }
  const d = await defAt(row.proc_key)
  return d && !d.gone ? { version: row.version, key: d.id, name: d.name } : null
}
async function mapNow() { if (!ontologyEnabled()) return null; try { return await mapStatus() } catch (e) { console.warn('[packages] map', e.message); return null } }
const pkgOf = (c, id) => c.packages.get(String(id)) || (() => { throw err(404, L('저장소에 그런 패키지가 없어요.', 'The repository has no such package.'), 'no_package') })()
const viewOf = (p, there, row) => ({ installed: there ? { version: there.version, name: there.name, board: boardOf(row.engine, there.key), map: mapOf(row.engine, there.key), at: row.installed_at, commit: row.commit_sha } : null, newer: !!there && row.engine === 'def' && newer(p.manifest.version, there.version), busy: row?.state === 'installing' })

export async function list(user, jwt, { fresh = false } = {}) {
  await assertAdmin(user)
  await recover(user, jwt)
  const c = await SRC.catalog({ fresh }), rows = await journal(), onMap = await mapNow(), out = []
  for (const [id, p] of [...c.packages].sort(([a], [b]) => (a < b ? -1 : 1))) {
    const at = {}
    for (const e of ['def', 'map']) { const row = rows.get(`${e} ${id}`); at[e] = viewOf(p, await thereOf(row, onMap), row) }
    out.push({ id, name: p.spec.name, icon: p.spec.icon, description: p.spec.description, version: p.manifest.version, category: p.manifest.category || '', tags: p.manifest.tags || [], author: p.manifest.author,
      steps: p.spec.steps.length, skills: p.skills.length, tables: p.pack.owns.length, needs: p.manifest.dependencies.packages.map((n) => ({ id: n, name: c.packages.get(n)?.spec.name || n })), at })
  }
  return { repo: { name: c.repo, web: c.web, commit: c.commit, commitUrl: `${c.web}/commit/${c.commit}`, readAt: new Date(c.at).toISOString() }, packages: out, broken: c.broken.map((b) => ({ id: b.id, why: b.problems.map((x) => `${x.at} — ${L(x.ko, x.en)}`) })) }
}

const FIELD = (o) => o.columns.map((c) => ({ label: c.label, sensitive: !!c.sensitive, to: c.ref ? true : undefined }))
export async function detail(user, jwt, id, { engine = 'def' } = {}) {
  const all = await list(user, jwt), card = all.packages.find((x) => x.id === id), c = await SRC.catalog(), p = pkgOf(c, id), spec = p.spec, onMap = await mapNow()
  if (!card) throw changed()
  const pl = await planOf(c, p, engine)
  const people = (await listTeam()).map((x) => ({ id: String(x.id), name: x.name })), agents = await q('select id::text as id, username as name from users where tenant_id=$1 and is_agent and not coalesce(is_draft,false) order by username', [T()])
  const held = pl.key ? new Map((await q('select role, user_id::text as id from pro_role_assignments where tenant_id=$1 and proc_def_id=lower($2)', [T(), pl.key])).map((r) => [r.role, r.id])) : new Map()
  const now = pl.do === 'update' ? await defAt(pl.key) : null
  const rolesOf = (s) => s.roles.map((r) => ({ name: r.name, hint: r.hint, agent: !!r.agent && engine === 'def', holder: held.get(r.name) || now?.definition?.roles?.find((x) => x.name === r.name)?.endpoint || null, steps: s.steps.filter((x) => x.role === r.name).map((x) => x.name) }))
  return { ...card, repo: all.repo, map: !!onMap, me: String(user.id), people, agents, bpmn: defBpmn(p.def),
    roles: rolesOf(spec),
    process: spec.steps.map((s) => ({ name: s.name, role: s.role, text: s.text, ways: (s.ways || []).map((w) => ({ label: w.label, to: w.to === X.END ? null : X.stepBy(spec, w.to).name, kind: w.kind })), doc: s.doc ? { name: s.doc.name, format: s.doc.format, auto: !!s.doc.auto } : null, skills: s.skills || [] })),
    skillList: p.skills.map((s) => ({ name: s.name, description: s.description, steps: spec.steps.filter((x) => x.skills?.includes(s.name)).map((x) => x.name), text: s.files.get('SKILL.md').toString('utf8').replace(/^---\n[\s\S]*?\n---\n/, '').trim(), files: [...s.files.keys()].filter((f) => f !== 'SKILL.md') })),
    tableList: p.pack.ops.map((o) => ({ label: o.label, desc: o.desc || '', own: p.pack.owns.includes(o.id), rows: p.pack.tables[o.id]?.rows || null, see: o.see, fields: FIELD(o) })), stats: p.pack.queries.map((x) => x.name),
    plan: { ...pl, was: undefined, binding: undefined, with: pl.with.map((w) => ({ id: w.id, name: w.name, only: w.only, trashed: !!w.plan?.trashed, roles: rolesOf(w.p.spec).filter(() => w.only !== 'data') })) } }
}

// ---------- what installing would do ----------
const free = (name, taken) => { let n = name; for (let i = 2; taken.has(n.toLowerCase()); i++) n = `${name} ${i}`; return n }
// → { do: 'install' | 'update' | 'none', stop, key, name, named, trashed, edited, openAt, with: [{id, name, only}], skills, tables, tablesStop, data, from }
async function planOf(c, p, engine, { rows = null } = {}) {
  const { spec } = p, S = await sor(), R = rows || await journal(), row = R.get(`${engine} ${spec.id}`), onMap = engine === 'map' ? await mapNow() : null
  const out = { was: row?.parts?.skills || {}, binding: row?.parts?.binding || null, do: 'install', stop: null, key: null, name: spec.name, named: false, trashed: false, edited: false, openAt: [], with: [], skills: [], tables: [], tablesStop: null, data: false, from: null }
  if (row?.state === 'installing') { out.do = 'none'; out.busy = true; out.stop = L('지금 이 패키지를 설치하는 중이에요. 끝난 뒤 다시 열어 주세요.', 'This package is being installed now. Open it again when that is done.'); return out }
  if (engine === 'map' && !onMap) { out.do = 'none'; out.stop = L('회사 프로세스 지도가 연결되지 않아 지도에 넣지 못해요.', "The company's process map is not connected."); return out }
  // (a case standing at a step the new version doesn't have would have nowhere to go on)
  const openCases = async (key) => {
    const left = await q(`select activity_name as name, count(distinct proc_inst_id)::int as n from todolist where tenant_id=$1 and lower(proc_def_id)=lower($2) and status::text not in ('DONE','CANCELLED','COMPLETED') and not (activity_id = any($3)) group by 1`, [T(), key, spec.steps.map((s) => s.id)])
    if (left.length) out.openAt = left
    if (left.length) out.stop = L(`새 버전에 없는 단계에서 진행 중인 건이 있어요: ${left.map((x) => `「${x.name}」 ${x.n}건`).join(' · ')}. 그 건을 먼저 마쳐 주세요.`, `Cases are open at steps the new version doesn't have: ${left.map((x) => `"${x.name}" (${x.n})`).join(', ')}. Finish them first.`)
  }
  const there = await thereOf(row, onMap)
  if (there) {
    out.from = there.version; out.key = there.key; out.name = there.name
    if (engine === 'map' || !newer(p.manifest.version, there.version)) { out.do = 'none'; out.stop = newer(p.manifest.version, there.version) ? L('지도에 설치한 프로세스는 새 버전으로 바꾸지 않아요. 고칠 것은 회사 프로세스 지도에서 고쳐 주세요.', "A process installed on the map isn't changed to a new version. Change it on the company's process map.") : null; return out }
    out.do = 'update'
    const d = await defAt(there.key)
    // (its forms are the company's too: a definition doesn't hold their fields)
    const forms = new Map((await q(FORMS, [d.id, T()])).map((f) => [f.id, formPrint(f)]))
    out.edited = printOf(d.definition) !== row.parts.def || Object.entries(row.parts.forms || {}).some(([id, print]) => forms.get(id) !== print)
    await openCases(there.key)
  } else if (engine === 'def') {
    const defs = await q('select id, name, coalesce(isdeleted,false) as gone from proc_def where tenant_id=$1', [T()]), at = new Map(defs.map((d) => [d.id.toLowerCase(), d]))
    let key = row && row.proc_key || spec.pid
    // (in the trash: this package's own comes back out of it under its id; anybody else's there is left alone, and another id is taken)
    const ours = (k) => at.get(k.toLowerCase()).gone && row?.proc_key?.toLowerCase() === k.toLowerCase()
    for (let i = 2; at.has(key.toLowerCase()) && !ours(key); i++) key = `${spec.pid}_${i}`
    out.key = key; out.trashed = at.has(key.toLowerCase())
    if (out.trashed) await openCases(key)
    out.name = free(spec.name, new Set(defs.filter((d) => !d.gone).map((d) => String(d.name || '').toLowerCase()))); out.named = out.name !== spec.name
  } else {
    out.key = spec.mapKey
    if (onMap.has(spec.mapKey) && onMap.get(spec.mapKey).status !== 'gone') { out.do = 'none'; out.stop = L('지도에 같은 프로세스가 이미 있어요. 「등록된 프로세스」로 설치할 수 있어요.', 'The map already has this process. You can install it as a registered process.'); return out }
    const have = new Map((await cypher('MATCH (t:Task) RETURN t.key AS key, t.sources AS sources, t.status AS status')).map((r) => [r.key, r]))
    const taken = spec.steps.filter((s) => have.has(s.name) && have.get(s.name).status !== 'gone' && have.get(s.name).sources !== markOf(spec)).map((s) => s.name)
    if (taken.length) { out.do = 'none'; out.stop = L(`지도에 같은 이름의 단계가 이미 있어요: ${taken.map((x) => `「${x}」`).join(' · ')}. 「등록된 프로세스」로 설치할 수 있어요.`, `The map already has steps of the same name: ${taken.join(', ')}. You can install it as a registered process.`); return out }
  }
  // the company's tables: held to what is there now, in the order they would be made
  out.data = await S.ready().catch(() => false)
  if (out.data) {
    const D = await import('../sor/db.js'), { read } = await import('../sor/catalog.js'), { owners } = await import('../sor/access.js'), home = await D.home()
    let cat = home ? await read(home) : { kind: 'inside', schema: D.schemaFor(T()), tables: [] }
    const owns = home ? await owners(home) : new Map(), was = new Map(cat.tables.map((t) => [t.id, t]))
    for (const id of p.manifest.dependencies.packages) {
      const dep = pkgOf(c, id)
      if (dep.pack.owns.every((t) => was.has(t) && owns.has(t))) continue
      const its = R.get(`${engine} ${id}`), at = await thereOf(its, onMap)
      const sub = at ? null : await planOf({ ...c, packages: c.packages }, dep, engine, { rows: R })
      out.with.push({ id, name: dep.spec.name, only: at ? 'data' : null, p: dep, plan: sub, key: at ? at.key : sub.key })
      if (sub?.stop) { out.do = 'none'; out.busy = !!sub.busy; out.stop = `「${dep.spec.name}」 — ${sub.stop}`; return out }
    }
    for (const x of [...out.with.map((w) => ({ p: w.p, key: w.key, from: w.name })), { p, key: out.key, from: null }]) {
      const pack = X.packFor(x.p.spec, engine), ops = await opsFor(cat, pack)
      for (const id of pack.owns) {
        const op = pack.ops.find((o) => o.id === id), t = was.get(id), o = owns.get(id), mine = o && o.kind === engine && o.key.toLowerCase() === x.key.toLowerCase(), more = ops.filter((y) => y.op === 'add_column' && y.table === id).map((y) => y.column.label)
        const e = { label: t?.label || op.label, from: x.from, state: !t ? 'new' : o && !mine ? 'owned' : more.length ? 'columns' : 'there', columns: more, by: null, ...(x.from && !t ? { desc: op.desc || '', see: op.see, fields: FIELD(op) } : {}) }
        if (e.state === 'owned') { e.by = (await (await import('../sor/bind.js')).nameOf(o).catch(() => null)) || o.key; out.tablesStop ||= L(`「${e.label}」 테이블은 「${e.by}」 프로세스가 이미 맡고 있어요. 그 테이블은 그대로 둡니다.`, `The table "${e.label}" is already kept by the process "${e.by}". It stays as it is.`) }
        out.tables.push(e)
      }
      if (out.tablesStop) break
      try { if (ops.length) { const r = (await import('../sor/plan.js')).compile(cat, ops); if (r.blocks.length) throw new Error(r.blocks.join(' ')); cat = r.after } } catch (e) { out.tablesStop = e.message }
      if (out.tablesStop) break
    }
  }
  const taken = new Set()
  for (const w of out.with) if (!w.only) out.skills.push(...(await SKILL.plan(w.p.skills, w.plan.was, taken)).map((s) => ({ ...s, from: w.name, of: w.id })))
  out.skills.push(...(await SKILL.plan(p.skills, out.was, taken)).map((s) => ({ ...s, from: null, of: spec.id })))
  return out
}
// the pack's tables that are not there yet, and the columns a table there does not have yet — nothing there is changed or taken away
async function opsFor(cat, pack) {
  const at = new Map(cat.tables.map((t) => [t.id, t]))
  return pack.ops.flatMap((o) => { const t = at.get(o.id); return !t ? [o] : !pack.owns.includes(o.id) ? [] : o.columns.filter((c) => !t.columns.some((x) => x.id === c.id)).map((c) => ({ op: 'add_column', table: o.id, column: c })) })
}

// ---------- installing ----------
// each role's holder, checked: a person of the team — an agent of this company only where the package says an agent may hold it
async function holders(spec, given, engine) {
  const people = new Set((await listTeam()).map((p) => String(p.id))), agents = new Set((await q('select id::text as id from users where tenant_id=$1 and is_agent and not coalesce(is_draft,false)', [T()])).map((r) => r.id)), roles = {}, byAgent = {}
  for (const r of spec.roles) {
    const id = String(given?.[r.name] || '')
    if (people.has(id) && !agents.has(id)) roles[r.name] = id
    else if (engine === 'def' && r.agent && agents.has(id)) byAgent[r.name] = id
    else throw err(400, L(`「${r.name}」을(를) 맡을 사람을 골라 주세요.`, `Choose who holds "${r.name}".`), 'role')
  }
  return { roles, agents: byAgent }
}
const step = (at) => { if (TEST.stopAt === at) throw err(500, `stopped at ${at}`, 'test'); if (TEST.stopAt === `crash:${at}`) throw err(500, `crashed at ${at}`, 'crash') }

export async function install(user, jwt, id, { commit = '', engine = 'def', roles = {}, name = '', withoutTables = false, replace = false } = {}) {
  await assertAdmin(user)
  if (!['def', 'map'].includes(engine)) throw err(400, L('어디에서 돌릴지 골라 주세요.', 'Choose where it runs.'), 'engine')
  await recover(user, jwt)
  // (what the person looked at is what is put in: the repository's newest is still that commit)
  const c = await SRC.catalog({ fresh: true })
  if (commit !== c.commit) throw err(409, L('그사이 패키지 저장소가 바뀌었어요. 내용을 다시 확인하고 설치해 주세요.', 'The package repository changed meanwhile. Look at it again, then install.'), 'commit')
  const p = pkgOf(c, id), pl = await planOf(c, p, engine)
  if (pl.do === 'none' || pl.stop) throw err(409, pl.stop || L('이미 설치한 패키지예요.', 'This package is already installed.'), pl.busy ? 'busy' : pl.stop ? 'stop' : 'on')
  if (pl.edited && !replace) throw err(409, L('설치한 뒤에 회사에서 프로세스나 양식을 고쳤어요. 새 버전으로 바꾸면 지금 것은 이전 버전으로 남아요. 바꿀지 골라 주세요.', 'The company changed this process or its forms after it was installed. The new version replaces it, and what is there now is kept as an earlier version. Say whether to replace it.'), 'edited')
  if (pl.tablesStop && !withoutTables) throw err(409, `${pl.tablesStop} ${L('테이블 없이 설치할 수 있어요.', 'You can install without the tables.')}`, 'tables')
  const tables = pl.data && !withoutTables, title = String(name || '').replace(/\s+/g, ' ').trim().slice(0, 60)
  if (pl.do === 'install' && engine === 'def') {
    if (title && title !== pl.name) { const [x] = await q('select 1 from proc_def where tenant_id=$1 and lower(name)=lower($2) and not coalesce(isdeleted,false)', [T(), title]); if (x) throw err(409, L(`「${title}」 이름의 프로세스가 이미 있어요. 다른 이름을 적어 주세요.`, `There already is a process named "${title}". Write another name.`), 'name'); pl.name = title }
  }
  // the packages of this press, the ones needed first (their process, or only their tables)
  const all = [...(tables ? pl.with : []).map((w) => ({ p: w.p, plan: w.plan, only: w.only, key: w.key, name: w.plan?.name || w.name })), { p, plan: pl, only: null, key: pl.key, name: pl.name }]
  for (const x of all) { x.spec = { ...x.p.spec, name: x.name, ...(engine === 'def' ? { pid: x.key } : { mapKey: x.key }) }; x.who = x.only ? null : await holders(x.spec, roles, engine) }
  const run = crypto.randomUUID()
  const mine = all.filter((x) => !x.only)
  await take(user, run, mine, { engine, c })
  const did = async (entry) => { const r = await q(`update pro_packages set undo = case when package_id=$5 then undo || jsonb_build_array($3::jsonb || jsonb_build_object('at', clock_timestamp())) else undo end, lease_until = now() + make_interval(mins => $4), updated_at=now() where tenant_id=$1 and run=$2 returning package_id as id`, [T(), run, JSON.stringify(entry), LEASE_MIN, id]); if (!r.some((x) => x.id === id)) throw changed() } // (every record of this press is held on to, the ones put in along with it too)
  const as = new Map(), S = tables || pl.data ? await sor() : null
  try {
    for (const s of pl.skills) {
      const from = all.find((x) => x.spec.id === s.of)
      if (!from) continue
      const skill = from.p.skills.find((k) => k.name === s.name)
      if (s.state === 'new' || s.state === 'renamed') { await did({ do: 'skill', as: s.as }); await SKILL.add(user, jwt, skill, s.as) }
      if (s.state === 'update') { await did({ do: 'skill-text', as: s.as, files: [...await SKILL.filesNow(s.as)].map(([k, b]) => [k, b.toString('base64')]) }); await SKILL.replace(user, s.as, SKILL.filesAs(skill, s.as), L(`패키지 ${from.spec.name} ${from.spec.version}`, `Package ${from.spec.name} ${from.spec.version}`)) }
      as.set(`${s.of} ${s.name}`, s.as)
      step('skill')
    }
    for (const x of all) x.spec.steps = x.spec.steps.map((s) => (s.skills ? { ...s, skills: s.skills.map((n) => as.get(`${x.spec.id} ${n}`) || n) } : s))
    for (const x of all) if (S) {
      x.steps = await stepsOf(x.spec, engine)
      const pack = X.packFor(x.spec, engine)
      await did({ do: 'pack', key: x.key, had: (await (await import('../sor/bind.js')).packOf(x.key)) })
      await S.installPack(x.key, pack)
      if (tables) x.binding = await keep(user, S, x, pack, engine, did)
      step('tables')
    }
    if (engine === 'map') for (const x of mine) { await did({ do: 'map', key: x.key, mark: markOf(x.spec), tasks: x.spec.steps.map((s) => s.name) }); await toMap(user, x.spec, () => { step('map'); return setRoles((t, v) => q(t, v), user, x) }) }
    // (all of them written: now they show, together)
    if (engine === 'map') for (const x of mine) await cypher(`MATCH (b:Process {key:$key}) SET b.status='suggested'`, { key: x.key }, { actor: user.email || String(user.id), reason: `패키지 설치 — ${x.spec.name}` })
    await finish(user, run, all, pl, { engine })
  } catch (e) {
    if (e.code === 'crash') throw e
    const left = await takeBack(run, { user, jwt }).catch((x) => { console.error('[packages] take back', x.message); return true })
    console.warn('[packages] install', id, e.message)
    if (e.status && e.status < 500) throw e
    throw Object.assign(err(e.status || 502, left ? L(`설치하지 못했어요. 되돌리는 중에도 문제가 생겨서 ${LEASE_MIN}분 안에 다시 정리해요.`, `It could not be installed. Taking it back also met a problem, and is tried again within ${LEASE_MIN} minutes.`) : `${L('설치하지 못해서 처음대로 되돌렸어요.', 'It could not be installed, so everything was put back.')}${e.code === 'skill' ? ` ${e.message}` : ''}`, e.code === 'skill' ? 'skill' : 'failed'), { cause: e })
  }
  if (S) for (const x of all) if (x.binding) await q('update pro_sor_processes set def_change=null, def_checked_at=now(), next_run_at=now() where id=$1', [x.binding.id]).catch(() => {})
  console.log(`[packages] ${id} ${p.manifest.version} · ${engine} · ${c.commit.slice(0, 7)}${pl.do === 'update' ? ` (was ${pl.from})` : ''}`)
  const last = all.at(-1)
  return { ok: true, id, engine, version: p.manifest.version, updated: pl.do === 'update', name: last.name, board: boardOf(engine, last.key), map: mapOf(engine, last.key), data: last.binding ? `/data?tab=stats&process=${last.binding.id}` : null, also: all.slice(0, -1).map((x) => ({ id: x.spec.id, name: x.name, board: boardOf(engine, x.key) })), tables: !!last.binding }
}
// the record of this press, held for a while: two who press at once — one goes on
async function take(user, run, list, { engine, c }) {
  const db = await pool.connect()
  try {
    await db.query('begin')
    for (const x of [...list].sort((a, b) => (a.spec.id < b.spec.id ? -1 : 1))) {
      const { rows } = await db.query(`insert into pro_packages as r (tenant_id, package_id, engine, state, version, repo, commit_sha, digest, proc_key, name, run, lease_until, installed_by) values ($1,$2,$3,'installing',$4,$5,$6,$7,$8,$9,$10,now() + make_interval(mins => $12),$11)
        on conflict (tenant_id, package_id, engine) do update set was = to_jsonb(r) - 'was' - 'undo' - 'run', state='installing', undo='[]', version=excluded.version, repo=excluded.repo, commit_sha=excluded.commit_sha, digest=excluded.digest, proc_key=excluded.proc_key, name=excluded.name, run=excluded.run, lease_until=excluded.lease_until, installed_by=excluded.installed_by, updated_at=now()
        where r.state='on' returning 1 as ok`, [T(), x.spec.id, engine, x.spec.version, c.repo, c.commit, x.p.digest, x.key, x.name, run, user.id, LEASE_MIN])
      if (!rows.length) throw err(409, L('다른 사람이 지금 이 패키지를 설치하고 있어요. 끝난 뒤 다시 열어 주세요.', 'Someone else is installing this package now. Open it again when that is done.'), 'busy')
    }
    await db.query('commit')
  } catch (e) { await db.query('rollback').catch(() => {}); throw e } finally { db.release() }
}
// the steps as the company's data reads them, before the process is there (sor/sources.js stepsOf gives the same once it is)
async function stepsOf(spec, engine) {
  const { fieldsOfStep, withCase } = await import('../sor/sources.js')
  if (engine === 'def') return { name: spec.name, steps: X.formsOf(spec).map((f, i) => ({ id: f.step, name: spec.steps[i].name, role: spec.steps[i].role, formId: f.id, fields: withCase(fieldsOfStep({ name: spec.steps[i].name }, f), !i) })) }
  const { taskDefinition } = await import('../ontology/taskdef.js')
  return { name: spec.name, steps: await Promise.all(spec.steps.map(async (s, i) => ({ id: X.mapActId(s.name), name: s.name, role: s.role, formId: `onto-map_${X.mapActId(s.name)}_form`, fields: withCase(fieldsOfStep({ ...await taskDefinition(s.name, { definition_md: X.taskMd(s) }), name: s.name }, null), !i) }))) }
}
// its tables and the lines from its steps. An update whose lines the company changed keeps the company's
async function keep(user, S, x, pack, engine, did) {
  const [had] = await q('select id::text as id, binding_version as v from pro_sor_processes where tenant_id=$1 and proc_kind=$2 and lower(proc_key)=lower($3)', [T(), engine, x.key])
  if (had?.v && x.plan?.binding && had.v !== x.plan.binding) return { id: had.id, version: had.v }
  const D = await import('../sor/db.js'), { read } = await import('../sor/catalog.js'), home = await D.home(), cat = home ? await read(home) : { tables: [] }
  const ops = await opsFor(cat, pack)
  await did({ do: 'tables', kind: engine, key: x.key, had: had?.v || 0, making: ops.map((o) => (o.op === 'add_table' ? o.id : o.column.id)), owns: pack.owns })
  const r = await S.confirm(user, { kind: engine, key: x.key, ...pack, ops, version: had ? had.v : null }, x.only ? {} : { steps: x.steps })
  return { id: r.id, version: r.version }
}
const setRoles = async (run, user, x) => { for (const [role, userId] of Object.entries(x.who.roles)) await run(`insert into pro_role_assignments(tenant_id,proc_def_id,role,user_id,updated_by) values ($1,$2,$3,$4,$5)
  on conflict (tenant_id,proc_def_id,role) do update set user_id=excluded.user_id, updated_by=excluded.updated_by, updated_at=now()`, [T(), x.key.toLowerCase(), role, userId, user.id]) }
// last, in one transaction: the processes are there for everybody, and the record says what was put in
async function finish(user, run, all, pl, { engine }) {
  const c = await pool.connect()
  try {
    await c.query('begin')
    const { rows: held } = await c.query(`select package_id from pro_packages where tenant_id=$1 and run=$2 and state='installing' for update`, [T(), run])
    const mine = all.filter((x) => !x.only)
    if (held.length !== mine.length) throw changed()
    for (const x of mine) {
      const def = X.definitionOf(x.spec, { agents: x.who.agents })
      if (engine === 'def') { await toDefinition(c, user, x, def); await setRoles((t, v) => c.query(t, v), user, x) }
      const forms = engine === 'def' ? Object.fromEntries((await c.query(FORMS, [x.key, T()])).rows.map((f) => [f.id, formPrint(f)])) : {}
      const skills = Object.fromEntries(pl.skills.filter((s) => s.of === x.spec.id).map((s) => [s.name, { as: s.as, digest: s.digest }]))
      await c.query(`update pro_packages set state='on', run=null, undo='[]', was=null, lease_until=null, installed_at=now(), updated_at=now(), parts=$4 where tenant_id=$1 and run=$2 and package_id=$3`, [T(), run, x.spec.id, JSON.stringify({ skills, def: printOf(def), forms, binding: x.binding?.version || null })])
    }
    step('finish')
    await c.query('commit')
  } catch (e) { await c.query('rollback').catch(() => {}); throw e } finally { c.release() }
}
async function toDefinition(c, user, x, def) {
  const { spec } = x, id = x.key, bpmn = defBpmn(def)
  const { rows: [had] } = await c.query('select id, name, definition, bpmn, coalesce(isdeleted,false) as gone from proc_def where lower(id)=lower($1) and tenant_id=$2 for update', [id, T()])
  if (had && !had.gone && x.plan.do !== 'update') throw changed()
  if (had && (x.plan.trashed ? !had.gone : x.plan.do !== 'update')) throw changed()
  if (had) {
    // (what is there now — in use, or in the trash — stays as an earlier version, then the new one is the newest — as every other way of saving a process does)
    const { rows: vs } = await c.query(`select version, arcv_id, definition from proc_def_version where lower(proc_def_id)=lower($1) and tenant_id=$2 and not coalesce(is_draft,false) order by "timeStamp" asc nulls first`, [had.id, T()])
    let n = Math.max(0, ...vs.map((v) => parseInt(String(v.version), 10) || 0)), parent = vs.at(-1)?.arcv_id || null
    const keepOne = async (d, b, message, ago) => { n++; const arcv = `${had.id}_${n}.0`; await c.query(`insert into proc_def_version (arcv_id, proc_def_id, version, version_tag, "timeStamp", snapshot, definition, diff, message, tenant_id, parent_version, is_draft, owner) values ($1,$2,$3,'major',now() - make_interval(secs => $4),$5,$6,null,$7,$8,$9,false,$10)`, [arcv, had.id, `${n}.0`, ago, b, d, message, T(), parent, String(user.id)]); parent = arcv }
    // the forms about to be written over are kept with that version, under ids of their own that only it names: going back to it brings them back
    const next = new Map(X.formsOf(spec).map((f) => [f.id, formPrint({ html: X.formHtml(f.id, f.fields), fields_json: f.fields })])), over = (await c.query(FORMS, [had.id, T()])).rows.filter((f) => next.has(f.id) && next.get(f.id) !== formPrint(f)), names = over.map((f) => [f.id, `${f.id}__${n + 1}`])
    for (const f of over) await c.query('insert into form_def (uuid, id, html, proc_def_id, activity_id, tenant_id, fields_json) values (gen_random_uuid(),$1,$2,$3,$4,$5,$6)', [`${f.id}__${n + 1}`, renameIn(f.html, names), `${had.id}_${n + 1}.0`, f.activity_id, T(), JSON.stringify(f.fields_json)])
    if (!vs.length || over.length || printOf(vs.at(-1).definition) !== printOf(had.definition)) await keepOne(JSON.parse(renameIn(JSON.stringify(had.definition), names)), had.bpmn && renameIn(had.bpmn, names), L(`패키지를 ${spec.version} 버전으로 바꾸기 전`, `Before the package became version ${spec.version}`), 1)
    await keepOne(def, bpmn, L(`패키지 ${spec.version} 버전`, `Package version ${spec.version}`), 0)
    await c.query('update proc_def set definition=$3, bpmn=$4, description=$5, name=$6, isdeleted=false, saved_at=now() where id=$1 and tenant_id=$2', [had.id, T(), def, bpmn, spec.description, had.gone ? spec.name : had.name])
    await c.query('delete from form_def where lower(proc_def_id)=lower($1) and tenant_id=$2 and id = any($3)', [had.id, T(), X.formsOf(spec).map((f) => f.id)])
  } else {
    await c.query(`insert into proc_def (id, name, definition, bpmn, tenant_id, isdeleted, type, is_draft, description, saved_at, owner) values ($1,$2,$3,$4,$5,false,'bpmn',false,$6,now(),$7)`, [id, spec.name, def, bpmn, T(), spec.description, String(user.id)])
  }
  for (const f of X.formsOf(spec)) await c.query('insert into form_def (uuid, id, html, proc_def_id, activity_id, tenant_id, fields_json) values (gen_random_uuid(),$1,$2,$3,$4,$5,$6)', [f.id, X.formHtml(f.id, f.fields), had ? had.id : id, f.step, T(), JSON.stringify(f.fields)])
}

// ---------- taking back ----------
// the ones a server left halfway (its time is past): taken back before anything else is shown or put in
export async function recover(user, jwt) {
  for (const { run } of await q(`select distinct run::text as run from pro_packages where tenant_id=$1 and state='installing' and lease_until < now()`, [T()])) {
    // (one server takes it back: the time is set forward by the one that does)
    const [ok] = await q(`update pro_packages set lease_until=now() + interval '2 minutes' where tenant_id=$1 and run::text=$2 and lease_until < now() returning 1 as ok`, [T(), run])
    if (ok) await takeBack(run, { user, jwt }).catch((e) => console.error('[packages] recover', e.message))
  }
}
async function takeBack(run, { user, jwt }) {
  const rows = await q('select * from pro_packages where tenant_id=$1 and run::text=$2', [T(), String(run)]), list = rows.flatMap((r) => r.undo.map((u) => ({ ...u, by: r.installed_by })))
  for (const u of list.reverse()) await UNDO[u.do](u, { user, jwt })
  const back = await pool.connect()
  try {
    await back.query('begin')
    for (const r of rows) {
      if (!r.was) await back.query('delete from pro_packages where tenant_id=$1 and package_id=$2 and engine=$3 and run::text=$4', [T(), r.package_id, r.engine, String(run)])
      else await back.query(`update pro_packages set state='on', version=$5, repo=$6, commit_sha=$7, digest=$8, proc_key=$9, name=$10, parts=$11, installed_by=$12, installed_at=$13, run=null, undo='[]', was=null, lease_until=null, updated_at=now() where tenant_id=$1 and package_id=$2 and engine=$3 and run::text=$4`, [T(), r.package_id, r.engine, String(run), r.was.version, r.was.repo, r.was.commit_sha, r.was.digest, r.was.proc_key, r.was.name, JSON.stringify(r.was.parts), r.was.installed_by, r.was.installed_at])
    }
    await back.query('commit')
  } catch (e) { await back.query('rollback').catch(() => {}); throw e } finally { back.release() }
  return false
}
const UNDO = {
  skill: (u, x) => SKILL.remove(u.by, x.jwt, u.as, u.at),
  'skill-text': (u, x) => SKILL.replace(x.user, u.as, new Map(u.files.map(([k, b]) => [k, Buffer.from(b, 'base64')])), L('패키지 설치가 멈춰 되돌림', 'Put back: the installation stopped')),
  pack: (u) => (u.had ? q('update pro_sor_packs set pack=$3, updated_at=now() where tenant_id=$1 and proc_key=$2', [T(), u.key, JSON.stringify(u.had)]) : q('delete from pro_sor_packs where tenant_id=$1 and proc_key=$2', [T(), u.key])),
  // the tables and columns this press made go again; one somebody has already put a row in stays, and so does what was there before
  tables: async (u, x) => {
    const S = await sor(), D = await import('../sor/db.js'), home = await D.home()
    if (!home) return
    const [p] = await q('select id, binding_version as v from pro_sor_processes where tenant_id=$1 and proc_kind=$2 and lower(proc_key)=lower($3)', [T(), u.kind, u.key])
    if (p && !u.had) {
      await q('delete from pro_sor_queries where tenant_id=$1 and proc_kind=$2 and lower(proc_key)=lower($3)', [T(), u.kind, u.key])
      await q('delete from pro_sor_owners where tenant_id=$1 and proc_kind=$2 and lower(proc_key)=lower($3)', [T(), u.kind, u.key])
      await q('delete from pro_sor_processes where id=$1', [p.id])
    } else if (p && p.v > u.had) { await q('update pro_sor_processes set binding_version=$2 where id=$1', [p.id, u.had]); await q('delete from pro_sor_bindings where process_id=$1 and version > $2', [p.id, u.had]) }
    if (!u.making.length) return
    const made = await q(`select c.id::text as id from pro_sor_changes c where c.connection_id=$1 and c.state='applied' and c.kind='change' and c.asked_by=$2 and c.created_at >= $3::timestamptz
      and exists (select 1 from jsonb_array_elements(c.ops) o where (o->>'op'='add_table' and o->>'id' = any($4)) or (o->>'op'='add_column' and o->'column'->>'id' = any($4))) order by c.created_at desc`, [home.id, u.by, u.at, u.making])
    for (const m of made) {
      const see = await S.undo(x.user, m.id, { dry: true })
      if (see.losses.length) { console.warn('[packages] tables stay', see.losses.join(' ')); continue }
      await S.undo(x.user, m.id, { token: see.token })
    }
  },
  map: async (u, x) => {
    const w = { actor: x.user.email || String(x.user.id), reason: '패키지 설치가 멈춰 되돌림' }
    await cypher(`MATCH (b:Process {key:$key}) SET b.status='gone'`, { key: u.key }, w)
    for (const t of u.tasks) await cypher(`MATCH (t:Task {key:$key}) WHERE t.sources=$mark SET t.status='gone'`, { key: t, mark: u.mark }, w)
    await q('delete from pro_role_assignments where tenant_id=$1 and proc_def_id=$2', [T(), u.key.toLowerCase()])
  },
}

// On the map: the steps with their definitions, the process (제안 — people do its steps until it is taken in), the flow with its loops, its ways out and
// the roles a way is for. The map's own ways to add a process (말로 만들기 · 옮기기) keep no loops and no roles of a way, so they are written here.
// A step of the same name already on the map is somebody's own work: nothing is written, and it says which.
async function toMap(user, spec, beforeShown) {
  const M = X.mapOf(spec), p = M.processes[0]
  const [was] = await cypher('MATCH (b:Process {key:$key}) RETURN b.status AS status, b.summary AS summary', { key: p.key })
  if (was && was.status !== 'gone') throw changed()
  const have = new Map((await cypher('MATCH (t:Task) RETURN t.key AS key, t.sources AS sources, t.status AS status')).map((r) => [r.key, r]))
  const mark = markOf(spec)
  if (M.tasks.some((t) => have.has(t.key) && have.get(t.key).sources !== mark && have.get(t.key).status !== 'gone')) throw changed()
  const w = { actor: user.email || String(user.id), reason: `패키지 설치 — ${spec.name}` }
  const { saveDefinition } = await import('../ontology/taskdef.js')
  for (const t of M.tasks) {
    if (have.has(t.key)) await cypher('MATCH (t:Task {key:$key}) SET t.status=$status, t.role=$role, t.sources=$sources', { key: t.key, status: 'active', role: t.role, sources: mark }, w)
    else await cypher(`CREATE (t:Task {key:$key, name:$key, role:$role, kind:'said', n:0, n_cases:0, entry_share:0, exit_share:0, people:0, status:'active', pinned:false, candidate:false, sources:$sources})`, { key: t.key, role: t.role, sources: mark }, w)
    await saveDefinition(user, t.key, t.definition_md)
  }
  const [end] = await cypher(`MATCH (e:End {key:'__end__'}) RETURN e.key AS key`)
  if (!end) await cypher(`CREATE (e:End {key:'__end__'})`)
  const edges = new Set((await cypher('MATCH (a:Task)-[e:NEXT]->(b) RETURN a.key AS from, b.key AS to')).map((r) => `${r.from}\u0000${r.to}`))
  for (const e of M.next) {
    const b = e.to === '__end__' ? "(b:End {key:'__end__'})" : '(b:Task {key:$to})', params = { from: e.from, to: e.to, p: e.p, n: e.n, cond: e.cond || '', roles: e.roles || [] }
    if (edges.has(`${e.from}\u0000${e.to}`)) await cypher(`MATCH (a:Task {key:$from})-[e:NEXT]->${b} SET e.p=$p, e.n=$n, e.cond=$cond, e.roles=$roles, e.status='active', e.pinned=true`, params, w)
    else await cypher(`MATCH (a:Task {key:$from}), ${b} CREATE (a)-[e:NEXT {p:$p, n:$n, cond:$cond, roles:$roles, status:'active', pinned:true}]->(b)`, params, w)
  }
  const pp = { key: p.key, name: p.name, summary: p.summary, tasks: p.tasks, entries: p.entries, owner: user.email || '' }
  // (not there for anybody — 'gone' — until its steps are linked: one that stops halfway is taken back — unMap)
  if (was) await cypher(`MATCH (b:Process {key:$key}) SET b.name=$name, b.summary=$summary, b.tasks=$tasks, b.entries=$entries`, pp, w)
  else await cypher(`CREATE (b:Process {key:$key, name:$name, summary:$summary, kind:'flow', status:'gone', autonomy:'draft', tasks:$tasks, entries:$entries, cases:0, band:'said', theta:0.05, summary_theta:0, half_life:0, theta_start:false, owner:$owner})`, pp, w)
  const linked = new Set((await cypher('MATCH (b:Process {key:$key})-[:HAS_TASK]->(t:Task) RETURN t.key AS key', { key: p.key }).catch(() => [])).map((r) => r.key))
  for (const t of p.tasks) if (!linked.has(t)) await cypher(`MATCH (b:Process {key:$key}), (t:Task {key:$task}) CREATE (b)-[:HAS_TASK {n:0, share:0, entry_share:0}]->(t)`, { key: p.key, task: t }, w)
  await beforeShown()
}
