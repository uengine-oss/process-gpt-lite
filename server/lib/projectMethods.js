// 방법(method) — 프로젝트 목표가 쓰는 줄(알파)과 단계의 정의 (change project-goals-alignment, data-model.md 3.1). 서버가 쓰는 원본은 테이블이다:
// pro_methods → pro_alpha_defs → pro_alpha_state_defs. 스킬 project-goals 의 rules.json(wires)은 그 씨앗이다 — 기본판은 tenant_id '*', 회사가 제 스킬로
// 단계 표를 바꾸면 그 회사의 판(source 'company')이 새 version 으로 생긴다. 있던 판은 고치지도 지우지도 않는다(진행 중인 프로젝트가 가리킨다).
// 심기는 여러 번 · 여러 서버에서 해도 같다: 회사마다 한 번에 하나(advisory lock)이고, 무엇을 심었는지는 pro_methods.seed(표의 해시)가 말한다.
//   · 스크립트 server/scripts/project-seed-methods.mjs, 그리고 아직 심지 않은 표를 처음 쓸 때 methodFor 가 스스로.
import crypto from 'node:crypto'
import { config } from '../config.js'
import { q } from './supa.js'
import { transaction } from './projectStore.js'

export const METHOD = 'essence-kernel'
const TITLE = 'Essence'
// the page's viewpoints (rules.json) ↔ the areas of concern (the tables)
export const areaOf = (view) => (view === 'work' ? 'endeavor' : view === 'solution' ? 'solution' : 'customer')
export const viewOf = (area) => (area === 'endeavor' ? 'work' : area)

const KEY = /^[a-z][a-z0-9_-]{0,30}$/
const word = (x) => (typeof x === 'string' ? x.replace(/\s+/g, ' ').trim().slice(0, 60) : '')
// a skill's table as it is seeded, or null when it is no table (a wire without a key, names or levels — form only)
export function tableOf(wires) {
  const out = []
  for (const w of Array.isArray(wires) ? wires : []) {
    const key = String(w?.key || ''), ko = word(w?.ko) || word(w?.en), en = word(w?.en) || ko
    const lk = Array.isArray(w?.levels?.ko) ? w.levels.ko.map(word) : [], le = Array.isArray(w?.levels?.en) ? w.levels.en.map(word) : lk
    if (!KEY.test(key) || key === 'custom' || !ko || !lk.length || lk.length > 10 || le.length !== lk.length || [...lk, ...le].some((x) => !x) || out.some((x) => x.key === key)) return null
    out.push({ key, area: areaOf(w.view), ko, en, levels: lk.map((x, i) => ({ ko: x, en: le[i] })) })
  }
  return out.length ? out : null
}
export const seedOf = (table) => crypto.createHash('sha1').update(JSON.stringify(table)).digest('hex').slice(0, 16)

const versions = (run, tenant) => run(`select id, version, seed, created_at > now() - interval '1 minute' as fresh from pro_methods where tenant_id=$1 and key=$2 order by version desc`, [tenant, METHOD])
// Whether this table has to be seeded: the bundled one when no version holds it (an older server beside a newer one never turns it back); a company's
// when its newest version is another — unless that one was made a moment ago (this server still reads the skill as it was: skillPack's cache)
export function needsSeed(rows, seed, tenant) {
  if (!rows.length) return true
  if (tenant === '*') return !rows.some((r) => r.seed === seed)
  return rows[0].seed !== seed && !(rows[0].fresh && rows.some((r) => r.seed === seed))
}
// one method's rows (run: a transaction's query) → 'seeded' · 'same'
export async function seedMethod(run, { tenant, table }) {
  const seed = seedOf(table)
  await run('select pg_advisory_xact_lock(hashtext($1))', [`pro-methods:${tenant}`])
  const have = await versions(run, tenant)
  if (!needsSeed(have, seed, tenant)) return 'same'
  const id = crypto.randomUUID()
  await run(`insert into pro_methods(id, tenant_id, key, kind, title, version, source, seed) values ($1, $2, $3, 'kernel', $4, $5, $6, $7)`,
    [id, tenant, METHOD, TITLE, (have[0]?.version || 0) + 1, tenant === '*' ? 'bundled' : 'company', seed])
  const alphas = table.map((w, i) => ({ id: crypto.randomUUID(), key: w.key, area: w.area, title_ko: w.ko, title_en: w.en, ord: i + 1 }))
  await run(`insert into pro_alpha_defs(id, tenant_id, method_id, key, area, title_ko, title_en, ord)
    select id, $2, $3, key, area, title_ko, title_en, ord from jsonb_populate_recordset(null::pro_alpha_defs, $1::jsonb)`, [JSON.stringify(alphas), tenant, id])
  await run(`insert into pro_alpha_state_defs(tenant_id, alpha_def_id, ord, name_ko, name_en) select $2, alpha_def_id, ord, name_ko, name_en from jsonb_populate_recordset(null::pro_alpha_state_defs, $1::jsonb)`,
    [JSON.stringify(table.flatMap((w, i) => w.levels.map((l, n) => ({ alpha_def_id: alphas[i].id, ord: n + 1, name_ko: l.ko, name_en: l.en })))), tenant])
  return 'seeded'
}

// the newest version's wires, in the shape of the skill's table: {key, view, ko, en, levels: {ko, en}, defId, stateIds}
async function wiresOf(methodId) {
  const rows = await q(`select a.id, a.key, a.area, a.title_ko, a.title_en, s.id as state_id, s.name_ko, s.name_en from pro_alpha_defs a join pro_alpha_state_defs s on s.alpha_def_id = a.id
    where a.method_id=$1 order by a.ord, a.key, s.ord`, [methodId])
  const by = new Map()
  for (const r of rows) {
    const w = by.get(r.id) || { key: r.key, view: viewOf(r.area), ko: r.title_ko, en: r.title_en, levels: { ko: [], en: [] }, defId: r.id, stateIds: [] }
    w.levels.ko.push(r.name_ko); w.levels.en.push(r.name_en); w.stateIds.push(r.state_id)
    by.set(r.id, w)
  }
  return [...by.values()]
}
// The method this request's company works by → { id, version, tenant, wires }. company: the wires of its own copy of the skill (null: it has none, or
// it left the table as it came); bundled: those that come with Lite
export async function methodFor({ company = null, bundled }) {
  const base = tableOf(bundled), own = company && tableOf(company)
  if (company && !own) console.warn('[goals] the company skill has no usable table of levels — the bundled one is used')
  // (a company whose copy of the skill holds the table of an earlier version Lite came with has changed nothing of it: it goes on with Lite's)
  const mine = own && seedOf(own) !== seedOf(base) && !(await versions(q, '*')).some((r) => r.seed === seedOf(own))
  const tenant = mine ? config.tenantId : '*', table = mine ? own : base
  let have = await versions(q, tenant)
  if (needsSeed(have, seedOf(table), tenant)) {
    await transaction((run) => seedMethod(run, { tenant, table }))
    have = await versions(q, tenant)
  }
  return { id: have[0].id, version: have[0].version, tenant, wires: await wiresOf(have[0].id) }
}
