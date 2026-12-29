// Ways of working learned from raised work (change learn-from-raised-model, spec learned-ways · sql/106): a way is a private skill of the
// person who kept it (its text is in the skill's folder, git) with a row here for how it is doing. Each run that really read one is a
// pro_model_retry row (job 'way'), with no word of what was asked:
//   running → watching (the end check says every step was done) → did (a day passed and the person did not raise that answer)
//                                                     ↘ missed (a step was not done, the run failed, or the person raised it)
//           → unknown (the end could not be checked, stopped, or it asked the person)
// Three missed in a row and the way rests. Every step is a conditional update, so any server may do it and only one does.
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import crypto from 'node:crypto'
import { config } from '../../config.js'
import { q } from '../supa.js'
import { L } from '../lang.js'
import { emit } from '../bus.js'
import * as SK from '../folders/skills.js'
import * as SF from '../folders/skillForks.js'
import * as S from '../folders/service.js'
import * as G from '../folders/git.js'
import { skillName } from '../skills.js'
import { ownNote } from '../raise/outward.js'
import { raiseOn } from '../raise/ladder.js'
import { asJob } from '../usage.js'
import { chatJson } from '../llm.js'
import * as D from './draft.js'
import * as ST from './study.js'
import * as C from './cases.js'

const T = () => config.tenantId
export const REST_AT = 3, ASK_AT = 2, SHARE_AT = 3, WATCH = "interval '24 hours'"
const STUCK_MS = 240_000, TRIES = 20 // (drafting and saving one answer's way call models: at most so many times)
const err = (status, message, code, data = {}) => Object.assign(new Error(message), { status, code, data })
export const learnOn = async () => !!(await raiseOn(T()))?.learn

const rowOf = async (skill, userId) => (await q('select * from pro_learned_ways where tenant_id=$1 and skill=$2 and user_id=$3', [T(), String(skill), String(userId)]))[0] || null
const patchMsg = async (userId, id, patch, when = 'true') => {
  const [m] = await q(`update pro_messages set content = content || $2::jsonb where id=$1 and ${when} returning *`, [id, JSON.stringify(patch)])
  if (m) emit(userId, 'message', m)
  return m || null
}

// ---------- a turn ----------
// The person's ways offered to the agent's model by name and description, the latest used or learned first; the model chooses. called: the one called by
// `/<name>` (also when it rests). One the person follows a fork of is read from the fork, and such a run is not counted. folderId: the project's folder — the ways picked there come
// first. This is the only note that names a learned way (the forks' and the picked skills' leave them out). → {text, ways: [{skill, slug, version}], forks}
export async function turnNote(user, { called = null, only = false, folderId = null } = {}) {
  const none = { text: '', ways: [], forks: [] }
  if (!user?.id || !(await learnOn())) return none
  const picked = folderId ? ((await (await import('../folders/threadFolders.js')).sourcesOf([folderId]).catch(() => new Map())).get(String(folderId)) || []).map((x) => String(x.slug)) : []
  const rows = await q(`select w.skill, w.version, w.links, f.slug, f.description from pro_learned_ways w
      join pro_skill_visibility v on v.tenant_id=w.tenant_id and v.skill_name=w.skill and v.visibility='private' and v.author_id::text=w.user_id
      join pro_folders f on f.tenant_id=w.tenant_id and f.kind='skill' and f.settings->>'skill_name'=w.skill and ${S.notTrashed('f')}
      where w.tenant_id=$1 and w.user_id=$2 and w.removed_at is null and (not w.paused or w.skill=$3)
      order by (w.skill = coalesce($3,'')) desc, (f.slug = any($5::text[])) desc, coalesce(w.last_used_at, w.created_at) desc limit $4`, [T(), String(user.id), called, ST.LIMITS.live + (called ? 1 : 0), picked])
  if (only) rows.splice(0, rows.length, ...rows.filter((r) => r.skill === called))
  const forks = (rows.length ? await SF.inUse(user, { max: 50 }).catch(() => []) : []).filter((f) => rows.some((r) => r.skill === f.skill)).map(({ id, slug, skill }) => ({ id, slug, skill }))
  for (const r of rows) r.line = forks.some((f) => f.skill === r.skill) ? SF.LINE : null
  // (a guide stands before the two ways it ties, and only while both are in use)
  if (!only) {
    for (const g of rows.filter((r) => r.links && !r.links.every((x) => rows.some((y) => y.skill === x)))) rows.splice(rows.indexOf(g), 1)
    for (const g of rows.filter((r) => r.links)) for (const x of [...g.links].reverse()) { const k = rows.find((y) => y.skill === x); if (!k.under) { rows.splice(rows.indexOf(k), 1); k.under = g.skill; rows.splice(rows.indexOf(g) + 1, 0, k) } }
  }
  return rows.length ? { text: noteOf(rows, called), ways: rows.filter((r) => !r.line).map(({ skill, slug, version, links }) => ({ skill, slug, version, ...(links ? { guide: true } : {}) })), forks } : none
}
// a way called by `/<name>` that is not to be used: put away, or the company has learning off → its name and why
export async function offCalled(user, text) {
  if (!user?.id || !String(text || '').includes('/')) return null
  const rows = await q(`select w.skill, w.removed_at from pro_learned_ways w join pro_skill_visibility v on v.tenant_id=w.tenant_id and v.skill_name=w.skill and v.visibility='private'
    where w.tenant_id=$1 and w.user_id=$2`, [T(), String(user.id)]).catch(() => [])
  const [name] = rows.length ? await SK.calledSkills(text, rows.map((r) => r.skill)) : []
  const hit = rows.find((r) => r.skill === name)
  if (!hit) return null
  const on = await learnOn()
  return on && !hit.removed_at ? null : { skill: hit.skill, why: on ? L('직접 거둔 방식이에요', 'it was removed') : L('회사 관리자가 배우기 기능을 켜지 않았어요', 'the company has learned ways turned off') }
}
// a scheduled task written in words that calls a way by `/<name>` → {calledWay} to hand it, or words that say why it is not used
export async function calledIn(user, text) {
  const own = String(text || '').includes('/') ? await SK.privateSkillFor(user, text).catch(() => null) : null
  const off = own ? null : await offCalled(user, text)
  if (off) return { calledWay: null, words: L(`\n\n(배운 방식 '${off.skill}' 은(는) 지금 쓰지 않아요 — ${off.why}. 그 방식 없이 처리하고, 답의 첫 줄에 이 까닭을 적어 주세요)`, `\n\n(The learned way '${off.skill}' is not in use — ${off.why}. Do this without it, and say so in the first line of the answer)`) }
  return { calledWay: own?.learned ? own.name : null, words: '' }
}
// the words the model gets (eval/learnedWays measures these same words)
export function noteOf(rows, called = null) {
  const line = (r) => r.line ? `line "${r.line}", ` : ''
  const lines = rows.map((r) => L(`${r.under ? '  ' : ''}- '${r.skill}': ${r.links ? '(언제 무엇을 쓸지 정하는 안내 — 먼저 읽기) ' : ''}${r.description} — folder_read 도구로 folder "${r.slug}", ${line(r)}path "SKILL.md"`, `${r.under ? '  ' : ''}- '${r.skill}': ${r.links ? '(a guide to which one, when — read it first) ' : ''}${r.description} — folder_read tool, folder "${r.slug}", ${line(r)}path "SKILL.md"`))
  const head = L('[배운 방식] 이 사람이 전에 배워 둔 일하는 순서예요. 이번 요청이 설명과 같은 종류의 일일 때만 먼저 읽고 그 순서로 하세요. 낱말만 비슷하면 쓰지 마세요. 순서만 알려 주는 글이라 도구 권한 · 승인 · 프로젝트 원칙 · 이번 요청의 말이 늘 앞서요:',
    '[Learned ways] Ways of working this person kept earlier. Only when this request is the same kind of job as a description, read that one first and work in its order. Do not use one because some words look alike. They only say the order of work: tool permissions, approvals, the principles of the project and the words of this request always come first:')
  const hit = called && rows.some((r) => r.skill === called) ? `\n${L(`사람이 '${called}' 을(를) 불렀어요 — 이것을 읽고 하세요.`, `The person called '${called}' — read and use this one.`)}` : ''
  return `\n\n${head}\n${lines.join('\n')}${hit}`
}
// which way a finished tool call read: folder_read of its SKILL.md that gave the file back (its own first lines) — never the words
export function wayRead(ways, tool, input, output) {
  if (!ways?.length || !/(^|[_.:-])folder_read$/.test(String(tool || ''))) return null
  let i = input
  if (typeof i === 'string') { try { i = JSON.parse(i) } catch { return null } }
  const w = ways.find((x) => x.slug === String(i?.folder || '').trim() || x.skill === String(i?.folder || '').trim())
  if (!w || i.line || String(i.path || '').replace(/^\/+/, '').toLowerCase() !== 'skill.md') return null
  return (typeof output === 'string' ? output : JSON.stringify(output ?? '')).includes(`name: ${w.skill}`) ? w : null
}
// (a run that read a guide and then the way it led to is that way's run)
export async function begin({ way, run, user, threadId }) {
  await q(`insert into pro_model_retry (tenant_id,user_id,run_id,job,state,skill,version,thread_id) values ($1,$2,$3,'way','running',$4,$5,$6) on conflict (tenant_id,user_id,run_id) do update set skill=excluded.skill, version=excluded.version where pro_model_retry.job='way' and pro_model_retry.state='running'`,
    [T(), String(user.id), run, way.skill, way.version, threadId])
}
// every way a run opened, also the second one: how two ways are found to go together
export async function noteRead({ way, run, user }) {
  await C.noteRead(user, run, way.skill)
  await q('update pro_learned_ways set last_used_at=now() where tenant_id=$1 and skill=$2', [T(), way.skill])
}

// how a run went, from its answer: a step not done (or done another way) is a miss; not checked is not known
export function outcomeOf({ content, checked = false, failed = false, ended = false, asked = false }) {
  if (failed) return 'missed'
  if (ended || asked) return 'unknown'
  const p = content?.plan
  if (Array.isArray(p?.steps) && checked && !p.unchecked && !p.checking && p.steps.length) return p.steps.every((s) => s.state === 'done') ? 'watching' : 'missed'
  return 'unknown'
}
const move = async (run, from, to, msgId = null) => (await q(`update pro_model_retry set state=$4, beat_at=now(), target=coalesce($5, target) where tenant_id=$1 and run_id=$2 and job='way' and state = any($3) returning *`, [T(), run, from, to, msgId]))[0] || null

// the misses in a row since the way was made, changed or turned on again: a run still watched, or done, ends the row; one not known does not count
export function inARow(states) {
  let n = 0
  for (const s of states) { if (s === 'missed') n++; else if (s === 'did' || s === 'watching') break }
  return n
}
// → 'twice' · 'paused' when this just became so (one caller hears it), else null
export async function judge(skill) {
  const [w] = await q('select * from pro_learned_ways where tenant_id=$1 and skill=$2', [T(), skill])
  if (!w) return null
  const rows = await q(`select state from pro_model_retry where tenant_id=$1 and skill=$2 and job='way' and version=$3 and created_at >= $4 order by created_at desc limit 50`, [T(), skill, w.version, w.since])
  const n = inARow(rows.map((r) => r.state))
  const [now] = await q(`update pro_learned_ways set failures=$3, paused = paused or $3 >= ${REST_AT} where tenant_id=$1 and skill=$2 and version=$4 and failures <> $3 returning failures`, [T(), skill, n, w.version])
  if (!now || n < w.failures || w.paused) return null
  return n >= REST_AT ? 'paused' : n === ASK_AT ? 'twice' : null
}
// a run is over → what to say of its way under the answer
export async function finish({ run, skill, state, msgId = null, from = ['running'] }) {
  const r = await move(run, from, state, msgId)
  return r && state === 'missed' ? judge(skill) : null
}
// the person raised the answer a way made: it was not good enough — within its day
export async function raisedFrom(way) {
  if (!way?.run) return null
  const [fresh] = await q(`select 1 from pro_model_retry where tenant_id=$1 and run_id=$2 and job='way' and created_at > now() - ${WATCH}`, [T(), way.run])
  return fresh ? finish({ run: way.run, skill: way.skill, state: 'missed', from: ['running', 'watching', 'unknown'] }) : null
}
async function noticeDone(user, msgId, skill, what) {
  const [x] = await q(`update pro_messages set content = jsonb_set(content, '{wayNotice,done}', to_jsonb($3::text)) where id=$1 and content->'wayNotice'->>'skill'=$2 and coalesce(content->'way'->>'by', content->'raise'->>'by')=$4 returning *`, [msgId, skill, what, String(user.id)])
  if (x) emit(user.id, 'message', x)
}
export const notice = (userId, msgId, skill, kind) => patchMsg(userId, msgId, { wayNotice: { skill, kind } })

// (one company) runs whose day has passed: done and never raised → did (and after three, sharing is asked once, in the person's own chat); a run
// whose server went away → not known; what is left of a skill or a draft no one kept goes
export async function sweep() {
  const did = await q(`update pro_model_retry set state='did' where tenant_id=$1 and job='way' and state='watching' and created_at < now() - ${WATCH} returning user_id, skill, version`, [T()])
  await q(`update pro_model_retry set state='unknown' where tenant_id=$1 and job='way' and state='running' and created_at < now() - ${WATCH}`, [T()])
  await q(`delete from pro_learned_ways w where w.tenant_id=$1 and w.created_at < now() - interval '1 hour' and not exists (select 1 from pro_skill_visibility v where v.tenant_id=w.tenant_id and v.skill_name=w.skill)`, [T()])
  await q(`delete from pro_learned_drafts where tenant_id=$1 and updated_at < now() - make_interval(days => coalesce((select retention_days from pro_model_retry_settings where tenant_id=$1), 90))`, [T()])
  await C.sweep()
  for (const k of new Set(did.map((r) => JSON.stringify([r.user_id, r.skill, r.version])))) await afterDid(...JSON.parse(k)).catch((e) => console.warn('[learned] did', e.message))
}
export async function afterDid(userId, skill, version) {
  await judge(skill)
  const [{ n }] = await q(`select count(*)::int as n from pro_model_retry where tenant_id=$1 and skill=$2 and job='way' and version=$3 and state='did'`, [T(), skill, version])
  if (n < SHARE_AT || !(await rowOf(skill, userId))) return null
  const [main] = await q(`select id from pro_threads where user_id::text=$1 and kind='chat' order by created_at limit 1`, [String(userId)])
  return main ? SK.askShareAfterUse({ id: userId }, main.id, skill) : null
}

// ---------- asking to learn ----------
const names = (ran = []) => ran.map((r) => r.tool).filter((t) => t && !ownNote(t)).filter((t, i, a) => t !== a[i - 1]).slice(0, 40)
export const toolsOf = names
// a skill of the company the run read: its SKILL.md by path (the installed copies are under …/skills/…/<name>/SKILL.md)
export async function companySkillOf(ran = []) {
  for (const r of ran) {
    const m = /\/skills\/(?:[^"'\s]*\/)?([^/"'\s]+)\/SKILL\.md/.exec(String(r.input || ''))
    if (m && !String(r.input).includes('/.pro-skills/') && (await SK.visibility(m[1]).catch(() => null))?.visibility === 'tenant') return m[1]
  }
  return null
}
// after a raised answer: ask once whether to keep how it was done. checked: the end check came back
export async function offer({ user, msg, checked, ran, below = [], was = null }) {
  const tools = names(ran)
  if (!msg || !tools.length || !(await learnOn())) return null
  const o = outcomeOf({ content: msg.content, checked })
  if (o === 'missed') return null
  const known = was && await rowOf(was, user.id)
  const mine = known && !known.removed_at && (await SK.visibility(was))?.visibility === 'private'
  const company = mine ? null : (known && !mine && !known.removed_at ? was : await companySkillOf(ran))
  const kind = mine ? 'again' : company ? 'fork' : 'new'
  return patchMsg(user.id, msg.id, { learn: { state: o === 'watching' ? 'offer' : 'ask', kind, ...(mine || company ? { skill: mine ? was : company } : {}), tools, below,
    ...(kind === 'fork' && !(await SF.ready()) ? { cannot: true } : {}) } }, "not (content ? 'learn')")
}
async function owned(user, msgId) {
  // (the raise it came from is a row of this company: the answer of another company's room is none of it)
  const [m] = await q(`select m.* from pro_messages m where m.id=$1 and m.role='agent' and m.content->'raise'->>'by'=$2 and m.content ? 'learn'
    and exists (select 1 from pro_model_retry r where r.tenant_id=$3 and r.job='raise' and r.run_id::text = m.content->'raise'->>'run')`, [msgId, String(user.id), T()])
  if (!m) throw err(404, L('이 답에서 배워 둘 내용이 없어요.', 'There is nothing to learn from this answer.'), 'none')
  return m
}
const setLearn = (user, m, from, to) => q(`update pro_messages set content = jsonb_set(content, '{learn,state}', to_jsonb($2::text)) where id=$1 and content->'learn'->>'state' = any($3) returning *`, [m.id, to, from])
  .then(([x]) => { if (x) emit(user.id, 'message', x); return x || null })
export async function answer(user, msgId, said) {
  const m = await owned(user, msgId)
  // (being saved in another window: that one goes through)
  if (said !== 'good' && (await draftOf(user, msgId))?.state === 'saving') throw busyErr()
  const x = said === 'good' ? await setLearn(user, m, ['ask'], 'offer') : await setLearn(user, m, ['ask', 'offer', 'draft'], 'declined')
  // (a draft put away goes with it — one being saved stays)
  if (x && said !== 'good') {
    const [d] = await q(`delete from pro_learned_drafts where tenant_id=$1 and msg_id=$2 and user_id=$3 and (state <> 'saving' or updated_at < now() - interval '${STUCK_MS / 1000} seconds') returning case_id`, [T(), msgId, String(user.id)])
    if (d?.case_id) await C.dropCase(user, d.case_id)
  }
  return { state: (x || m).content.learn.state }
}

// (the server went away: a draft half made is failed, one half saved is still here as the person left it — to be saved again)
const seenDraft = (d) => d && ({ state: ['making', 'saving'].includes(d.state) && d.stuck ? (d.state === 'saving' ? 'ready' : 'failed') : d.state, kind: d.kind, skill: d.skill, name: d.name, description: d.description, body: d.body, marks: d.marks,
  doing: d.doing, decided: d.decided && { to: d.decided.to, why: d.decided.why, split: d.decided.split, unseen: d.decided.unseen }, ...(d.checked ? { checked: { cases: d.checked.cases, hidden: d.checked.hidden, calls: d.checked.calls, broken: (d.checked.broken || []).map(({ kind, texts }) => ({ kind, texts })) } } : {}) })
export async function draftOf(user, msgId) {
  // (how old: by the database's clock alone, as where it is taken over — a server's own may differ)
  const [d] = await q(`select *, updated_at < now() - interval '${STUCK_MS / 1000} seconds' as stuck from pro_learned_drafts where tenant_id=$1 and msg_id=$2 and user_id=$3`, [T(), msgId, String(user.id)])
  const usd = d?.spend_run ? (await costOf([d.spend_run])).get(d.spend_run) : null
  return d ? { ...seenDraft(d), ...(usd != null ? { usd } : {}) } : null
}
// Whose a draft is: making it and saving it each start by taking the row (from one of `from`, or from one whose server went away), and the row's
// `tries` as it then stands is that run's own. Everything it writes later asks for that number, so one that was taken over writes nothing.
const JSONB = ['marks', 'doing', 'decided', 'checked']
const colsOf = (set, at) => Object.keys(set).map((k, i) => `, ${k}=$${i + at}${JSONB.includes(k) ? '::jsonb' : ''}`).join('')
const valuesOf = (set) => Object.entries(set).map(([k, v]) => (JSONB.includes(k) ? JSON.stringify(v) : v))
const takeDraft = async (msgId, user, from, set) => (await q(`update pro_learned_drafts set updated_at=now(), tries=tries+1${colsOf(set, 6)}
    where tenant_id=$1 and msg_id=$2 and user_id=$3 and (state = any($4) or (state=$5 and updated_at < now() - interval '${STUCK_MS / 1000} seconds')) returning *`,
[T(), msgId, String(user.id), from, set.state, ...valuesOf(set)]))[0] || null
const setMine = async (d, state, set = {}, db = q) => (await db(`update pro_learned_drafts set updated_at=now()${colsOf(set, 5)} where tenant_id=$1 and msg_id=$2 and state=$3 and tries=$4 returning *`,
  [T(), d.msg_id, state, d.tries, ...valuesOf(set)]))[0] || null
// While one goes on (minutes, with a model that thinks) it says so in its row, well inside STUCK_MS: alive is never taken for gone, on any server.
// Its server gone or hung, that stops by itself; after an hour it is given up. touch: the row, or null when it is another's now — then no more
// model is called. → {ask, stop}
export const HOLD = { every: 30_000, most: 3_600_000 }
function hold(touch, ask = chatJson) {
  const end = Date.now() + HOLD.most
  let lost = false
  const t = setInterval(async () => { if (Date.now() > end || !(await touch().catch(() => true))) { lost = true; clearInterval(t) } }, HOLD.every)
  t.unref()
  return { ask: (...a) => (lost ? Promise.reject(Object.assign(new Error('taken over, put away or an hour old'), { learn: 'lost' })) : ask(...a)), stop: () => clearInterval(t) }
}
async function spent(msgId, user) {
  const [d] = await q('select tries from pro_learned_drafts where tenant_id=$1 and msg_id=$2 and user_id=$3', [T(), msgId, String(user.id)])
  if (d?.tries >= TRIES) throw err(429, L(`이 답에서 초안 만들기와 저장을 합쳐 ${TRIES}번 모두 시도했어요. 더 시도하려면 다른 답에서 배워 주세요.`, 'No more tries for this answer. Discard the draft, or learn from another answer.'), 'tries')
}
// what the draft is made from, and the names it must not carry
async function jobOf(user, m) {
  const c = m.content, [said] = await q('select content from pro_messages where id=$1', [c.raise.said])
  const [low] = c.raise.of ? await q('select content from pro_messages where id=$1 and thread_id=$2', [c.raise.of, m.thread_id]) : []
  const [room] = await q('select title, kind from pro_threads where id=$1', [m.thread_id])
  const files = (await q(`select distinct content->>'name' as n from pro_messages where thread_id=$1 and kind='file' and content->>'name' is not null limit 300`, [m.thread_id])).map((r) => r.n)
  const people = (await q('select username, email from users where tenant_id=$1 and not coalesce(is_agent, false)', [T()])).flatMap((u) => [u.username, u.email])
  const [co] = await q('select id from tenants where id=$1', [T()]).catch(() => [])
  return { known: { people: [...people, user.name, user.email], places: [room?.kind === 'project' ? room.title : '', co?.id], files: [...files, ...(said?.content?.files || []).map((x) => x?.name)].filter(Boolean) },
    job: { request: said?.content?.text || '', understood: c.plan?.understood || '', steps: c.plan?.steps || [], tools: c.learn.tools || [], below: c.learn.below || [],
      stuck: (low?.content?.plan?.steps || []).filter((s) => s.state !== 'done') } }
}
// the usual model (the ladder's first rung) is the one that tries a text on the cases: it is the one that will work by it
const trier = async () => (await raiseOn(T()).catch(() => null))?.rungs?.[0]?.model || config.llm.model
export const dayLimit = async () => (await raiseOn(T()).catch(() => null))?.learnDay || 30
async function dayOver(n, user) {
  const each = C.shareOf(n), { mine } = await C.today(user.id)
  return err(429, mine >= each ? L(`오늘 한 사람이 배울 수 있는 ${each}번을 다 썼어요. 내일 다시 눌러 주세요.`, `You have used your ${each} learnings for today. Try again tomorrow.`)
    : L(`오늘 회사 전체가 배울 수 있는 ${n}번을 다 썼어요. 내일 다시 눌러 주세요.`, `Your company has used its ${n} learnings for today. Try again tomorrow.`), 'day')
}
const movedErr = () => err(409, L('초안을 만드는 사이 다른 곳에서 이 방식이 바뀌었어요. 지금 저장하면 바뀐 내용이 사라져요. 바뀐 내용을 반영하도록 초안을 다시 만들어 주세요.', 'This way changed meanwhile. Make the draft again from the changed text, so nothing earlier is lost.'), 'moved')
const mustBeOn = async () => { if (!(await learnOn())) throw err(409, L('회사에서 배우기 기능을 꺼 두었어요.', 'The company has learned ways turned off.'), 'learn_off') }
const offErr = () => err(409, L('초안을 만드는 사이 이 방식을 쉬게 했거나 거두었어요. 쉬는 방식은 다시 켜고, 거둔 방식은 되살린 뒤 저장해 주세요.', 'This way was rested or removed meanwhile. Turn it on again, then save.'), 'off')
const writingErr = () => err(409, L('다른 곳에서 이 방식을 저장하고 있어요. 잠시 뒤에 다시 해 주세요.', 'This way is being saved elsewhere. Try again in a moment.'), 'writing')
const wayName = (s) => skillName(s) || skillName(String(s).replace(/[^\p{L}\p{N}_ -]+/gu, ' ').trim()) || L('새-방식', 'new-way')
const fullErr = () => err(409, L(`쓰는 방식이 한도인 ${ST.LIMITS.live}개에 이르렀어요. 설정 › 스킬에서 쓰지 않는 방식을 쉬게 하거나 거둔 뒤 다시 해 주세요.`, `You already have ${ST.LIMITS.live} ways in use. Rest or remove one in Settings › Skills first.`), 'full')
// the ways as they were when a text was tested: another way kept, changed or put away since, and the test says nothing any more
const othersSha = (ways, skill) => listSha(ways.filter((w) => w.skill !== skill))
const listSha = (ways) => ST.sha(...ways.map((w) => [w.skill, w.description, w.body].join('\n')).sort())
const waySha = (ways, skill) => { const w = ways.find((x) => x.skill === skill); return w ? ST.sha(w.description, w.body) : null }

// 배워 두기 → the case, the decision and the tested text are being made (study.js); once, whoever presses and however often. done: when it is
// ready (for a caller that waits)
export async function makeDraft(user, msgId, { ask } = {}) {
  const m = await owned(user, msgId), l = m.content.learn
  await mustBeOn()
  if (l.cannot) throw err(409, L('지금 사용하는 환경에서는 내 fork를 쓸 수 없어 회사 스킬에 더할 내용을 저장하지 못해요.', 'Forks are not available on this server, so changes to a company skill cannot be kept.'), 'no_fork')
  if (!['offer', 'draft'].includes(l.state)) throw err(409, L('이미 저장했거나 배우지 않기로 한 답이에요.', 'Already decided.'), 'decided')
  const [made] = await q(`insert into pro_learned_drafts (tenant_id,msg_id,user_id,kind,skill,state,run_id,tries) values ($1,$2,$3,$4,$5,'making',$6,1) on conflict do nothing returning *`,
    [T(), msgId, String(user.id), l.kind, l.skill || null, m.content.raise.run || null])
  if (!made) await spent(msgId, user)
  const d = made || await takeDraft(msgId, user, ['failed'], { state: 'making', doing: null })
  if (!d) return { state: (await draftOf(user, msgId))?.state || 'making', done: Promise.resolve() }
  const limit = await dayLimit()
  if (!(await C.takeDay(limit, user.id))) {
    await (made ? q(`delete from pro_learned_drafts where tenant_id=$1 and msg_id=$2 and state='making' and tries=1`, [T(), msgId]) : setMine(d, 'making', { state: 'failed' }))
    throw await dayOver(limit, user)
  }
  await setLearn(user, m, ['offer'], 'draft')
  return { state: 'making', done: learnFrom(user, m, d, { ask }) }
}
// (the way the job was done with is read also while it rests: three misses in a row, and learning again is how it comes back)
const againOf = (l) => (l.kind === 'again' ? l.skill : null)
async function learnFrom(user, m, d, { ask } = {}) {
  const l = m.content.learn, run = crypto.randomUUID(), mine = (set, db) => setMine(d, 'making', set, db), beat = (doing) => mine({ doing }).catch(() => {}), held = hold(mine, ask)
  try {
    if (!(await mine({ spend_run: run }))) return null
    const r = await asJob('learn_way', async () => {
      let text = ''
      const [{ job, known }, had] = await Promise.all([jobOf(user, m), q('select id from pro_learned_cases where tenant_id=$1 and msg_id=$2', [T(), m.id])])
      const have = await C.haveOf(user, { except: had[0]?.id || null, also: againOf(l) })
      const out = await ST.study({ job, known, have, used: { kind: l.kind, skill: l.skill || null }, forks: await SF.ready(), read: async (s) => (text = (await C.skillText(user, s)).text), name: wayName }, { ask: held.ask, model: await trier(), beat })
      return { have, text, ...out }
    }, { userId: user.id, costRun: run })
    await C.spentCalls(r.calls)
    const decided = r.decided && { ...r.decided, alike: undefined }
    // (put away, or taken over by another server while this went on: nothing of it is put down)
    const kept = await C.whileMine(d, 'making', async (db) => {
      const c = await C.putCase(user, m.id, r.fresh, db)
      if (r.out !== 'skip') return mine({ ...r.fields, kind: r.kind, skill: r.kind === 'new' ? null : r.skill, name: r.skill, marks: r.marks, state: r.marks.length ? 'blocked' : 'ready', case_id: c.id, decided,
        checked: { ...r.checked, alike: r.alike, calls: r.calls, list: listSha(r.have.ways), way: r.kind === 'fork' ? C.forkSha(r.text, r.have, r.skill) : waySha(r.have.ways, r.skill), ...(r.have.ways.find((w) => w.skill === r.skill)?.paused ? { rested: true } : {}) } }, db)
      // nothing is kept as a way: the case stays with the way that handled it, or by itself for when the same kind of job comes again
      if (r.why === 'enough') await C.keepSeen(user, c.id, r.skill, { sha: ST.sha(r.have.ways.find((w) => w.skill === r.skill).body), ok: r.checked.base.fresh }, db)
      else if (r.why === 'none' && r.decided.to.length) {
        // (one of the person's ways is said to cover it: kept there to test with, not yet tried. A company skill, habit or process has no use for it)
        const at = r.decided.to.find((x) => x.type === 'way')
        await (at ? C.keepSeen(user, c.id, at.skill, null, db) : C.dropCase(user, c.id, db))
      }
      if (r.why === 'link') await C.found(user.id, ...r.decided.to.map((x) => x.skill), 1, db)
      return mine({ state: 'skip', case_id: c.id, decided, checked: { ...r.checked, calls: r.calls } }, db)
    })
    if (kept?.state === 'skip') await patchMsg(user.id, m.id, { learn: { ...l, state: 'noted', why: r.why, to: r.why === 'enough' ? [{ type: 'way', name: r.skill, skill: r.skill }] : r.decided?.to || [], said: r.decided?.why || '' } }, "content->'learn'->>'state' <> 'declined'")
  } catch (e) { console.warn('[learned] draft', String(e.message).slice(0, 160)); await mine({ state: 'failed', doing: { why: e.learn || 'error' } }).catch(() => {}) } finally { held.stop() }
  return null
}

// Keeping it: what the person sends is screened again, whole — edited or not — and tested again when it is not the text that was tested or the
// ways changed since. Nothing is kept while something is caught, an earlier case got worse, or a check did not answer. → {skill}
export async function save(user, msgId, given = {}, { ask } = {}) {
  const m = await owned(user, msgId)
  await mustBeOn()
  const [had] = await q('select * from pro_learned_drafts where tenant_id=$1 and msg_id=$2 and user_id=$3', [T(), msgId, String(user.id)])
  if (had?.state === 'saved') return { skill: had.skill, already: true }
  const fields = { name: had?.kind === 'new' ? skillName(given.name) : had?.skill, description: String(given.description || '').replace(/\s+/g, ' ').trim().slice(0, 200), body: String(given.body || '').trim().slice(0, 20_000) }
  if (!had || had.state === 'skip') throw err(404, L('초안이 없어요.', 'There is no draft.'), 'none')
  if (!fields.name) throw err(400, L('이름은 글자와 숫자로 적어 주세요. 띄어쓰기는 자동으로 -로 바뀌어요.', 'Use letters and digits for the name (spaces become -).'), 'name')
  if (!fields.body || (had.kind !== 'fork' && !fields.description)) throw err(400, L('언제 쓰는지와 일하는 순서를 적어 주세요.', 'Say when to use it and the steps.'), 'empty')
  // (a save cut short may have made it already, under the name it had then: this answer goes on with that one)
  if (had.kind === 'new') { const [w] = await q('select skill from pro_learned_ways where tenant_id=$1 and user_id=$2 and msg_id=$3', [T(), String(user.id), msgId]); if (w) fields.name = w.skill }
  await spent(msgId, user)
  const d = await takeDraft(msgId, user, ['ready', 'blocked'], { ...fields, state: 'saving', doing: null })
  if (!d) throw busyErr()
  const held = hold(() => setMine(d, 'saving'), ask)
  try { return await saveMine(user, m, d, fields, { ask: held.ask }) } finally { held.stop() }
}
const busyErr = () => err(409, L('저장하는 중이에요.', 'It is being saved.'), 'busy')
async function saveMine(user, m, d, fields, { ask }) {
  const msgId = m.id, mine = (set, db) => setMine(d, 'saving', set, db), back = (state, set = {}) => mine({ state, ...set })
  // (said to the person also when they stopped waiting for this answer: the draft carries why)
  const no = async (e, state = 'ready', set = {}) => { await back(state, { doing: { why: e.code, text: e.message }, ...set }); return e }
  let marks
  try {
    const { job, known } = await jobOf(user, m)
    const sm = ST.meter(ask)
    marks = await asJob('learn_way', () => D.screen(D.fieldsText(d.kind === 'fork' ? { body: fields.body } : fields), { known, source: D.sourceOf(job), ask: sm.ask }), { userId: user.id, costRun: d.spend_run || undefined })
    await C.spentCalls(sm.calls)
  } catch (e) {
    console.warn('[learned] screen', String(e.message).slice(0, 160))
    throw await no(err(503, L('고객 정보가 남았는지 확인하지 못해 저장하지 않았어요. 다시 저장해 주세요.', "Couldn't check whether customer details are left, so it was not saved. Save again."), 'unchecked'))
  }
  if (marks.length) throw await no(err(409, L('표시한 곳을 고친 뒤 저장해 주세요.', 'Change the marked places, then save.'), 'marks', { marks }), 'blocked', { marks })
  let checked = d.checked || {}, tested = null // (tested: the way's own text, as it was when the new one was tested against it)
  try {
    // (made by a save that was cut short: it was tested then)
    const made = d.kind === 'fork' ? null : await rowOf(d.kind === 'new' ? fields.name : d.skill, user.id)
    const have = await C.haveOf(user, { except: d.case_id, light: true, also: againOf(m.content.learn) })
    tested = waySha(have.ways, d.skill)
    // (this answer's own text is in the folder already, only the row was never written)
    const half = d.kind === 'again' && !!tested && made?.writing?.by === String(msgId) && made.writing.sha === tested
    const goOn = !!made && (d.kind === 'new' ? String(made.msg_id) === String(msgId) : (!!d.run_id && made.versions.some((x) => x.run === d.run_id)) || (half && tested === ST.sha(fields.description, fields.body)))
    const fresh = (await C.casesOf(user.id)).find((c) => c.id === d.case_id)
    if (!fresh) throw err(409, L('이 초안의 바탕이 된 사례를 지워서 저장할 수 없어요.', 'The case this draft came from was deleted, so it cannot be saved.'), 'gone')
    if (d.kind === 'new' && !goOn && have.ways.filter((w) => !w.paused).length >= ST.LIMITS.live) throw fullErr()
    if (d.kind === 'again' && !goOn && have.ways.some((w) => w.skill === d.skill && w.paused) && !checked.rested) throw offErr()
    if (d.kind === 'again' && !goOn && !half && checked.way !== undefined && tested !== checked.way) {
      if (!have.ways.some((w) => w.skill === d.skill)) throw offErr()
      throw movedErr()
    }
    const co = d.kind === 'fork' ? await C.skillText(user, d.skill) : null, coSha = co && C.forkSha(co.text, have, d.skill)
    const kept = !!co && co.text.includes(sectionOf(fields)) // (added already by a save that was cut short)
    if (co?.fork && !kept) tested = co.text
    const same = checked.sha === ST.sha(fields.description, fields.body) && !checked.broken?.length && (co ? kept || checked.way === coSha : goOn || checked.list === listSha(have.ways))
    if (!same && !goOn) {
      const limit = await dayLimit()
      if (!(await C.takeDay(limit, user.id))) throw await dayOver(limit, user)
      const beat = (doing) => mine({ doing }).catch(() => {})
      const g = await asJob('learn_way', async () => ST.recheck({ kind: d.kind, skill: d.kind === 'new' ? fields.name : d.skill, fields, fresh, have, alike: checked.alike || [], before: co?.text ?? null }, { ask, model: await trier(), beat }), { userId: user.id, costRun: d.spend_run || undefined })
      await C.spentCalls(g.calls)
      checked = { ...g, ...(checked.rested ? { rested: true } : {}), alike: checked.alike, calls: (checked.calls || 0) + g.calls, list: listSha(have.ways), way: co ? coSha : waySha(have.ways, d.skill) }
      if (g.broken.length) throw await no(err(409, L('고친 글로는 전에 되던 일이 안 돼요. 아래를 보고 다시 고쳐 주세요.', 'With this text something that worked before no longer does. See below and change it again.'), 'broken', { broken: g.broken.map(({ kind, texts }) => ({ kind, texts })) }), 'ready', { checked })
      // (another way kept while this was tested: which one is opened was tested without it)
      if (d.kind !== 'fork' && othersSha((await C.haveOf(user, { light: true })).ways, d.skill) !== othersSha(have.ways.filter((w) => !w.paused), d.skill)) throw err(409, L('확인하는 사이 다른 방식이 바뀌었어요. 다시 저장하면 바뀐 방식까지 넣어 확인해요.', 'Another way changed while this was tested. Save again to test with it.'), 'list')
      await mine({ checked })
    }
  } catch (e) {
    if (e.code === 'broken') throw e
    if (e.status) throw await no(e, e.code === 'moved' ? 'failed' : 'ready')
    console.warn('[learned] test', String(e.message).slice(0, 160))
    throw await no(err(503, L('모델이 답하지 않아 이전 사례가 새 순서로도 되는지 확인하지 못했어요. 저장하지 않았으니 다시 저장해 주세요.', "Couldn't test the earlier cases, so it was not saved. Save again."), 'untested'))
  }
  try {
    if (!(await mine())) throw busyErr() // (another save took this one over: the way is that one's to write)
    const skill = d.kind === 'fork' ? await keepInFork(user, d, fields, tested) : d.kind === 'again' ? await keepAgain(user, d, msgId, fields, tested) : await keepNew(user, { msgId: m.id, run: d.run_id }, fields)
    const saved = await C.whileMine(d, 'saving', async (db) => {
      await C.settleCases(user, skill, [d.case_id, ...(checked.alike || [])].filter(Boolean), { body: fields.body, base: d.kind === 'fork' ? {} : checked.base, fresh: d.case_id }, db)
      return mine({ state: 'saved', skill, body: null, description: null, marks: [], doing: null, checked: { cases: checked.cases, hidden: checked.hidden, calls: checked.calls } }, db)
    })
    if (!saved) throw busyErr()
    await setLearn(user, m, ['draft', 'offer'], 'saved')
    await patchMsg(user.id, m.id, { learned: { skill, kind: d.kind } })
    // (the notice on this answer, or on the one it was raised from, asks no more)
    if (d.kind === 'again') for (const id of [m.id, m.content.raise.of].filter(Boolean)) await noticeDone(user, id, skill, 'again')
    return { skill, kind: d.kind }
  } catch (e) {
    if (e.status) throw await no(e, e.code === 'moved' ? 'failed' : 'ready')
    console.warn('[learned] save', String(e.message).slice(0, 160))
    throw await no(err(500, L('저장하지 못했어요. 초안은 그대로 있어요. 다시 저장해 주세요.', "Couldn't save it. The draft is still here. Save again."), 'failed'))
  }
}
const costOf = async (runs) => {
  const ids = [...new Set(runs.filter(Boolean))]
  if (!ids.length) return new Map()
  return new Map((await q('select run_id, sum(cost_usd)::float8 as usd from pro_billing_usage where tenant_id=$1 and run_id = any($2) group by 1', [T(), ids]).catch(() => [])).map((r) => [r.run_id, r.usd]))
}
const versionRow = async (f, v, run) => ({ v, sha: await G.head(f.repo_path, f.default_branch), run: run || null, cost: (await costOf([run])).get(run) ?? null, at: new Date().toISOString() })
// (a server that went away half way, or a folder that could not be written, leaves a row or two: the same answer's save goes on from there —
// it is kept only when the folder holds the text)
async function keepNew(user, { msgId, run = null, links = null }, fields) {
  const taken = () => err(409, L(`「${fields.name}」 이름의 스킬이 이미 있어요. 다른 이름을 적어 주세요.`, `A skill named '${fields.name}' already exists. Choose another name.`), 'taken')
  const was = await rowOf(fields.name, user.id), mine = !!was && (msgId ? String(was.msg_id) === String(msgId) : !!links && !was.versions.length && !was.removed_at && String(was.links) === String(links)), vis = await SK.visibility(fields.name)
  if (vis && !mine) throw taken()
  if (!mine) {
    const at = await C.takePlace(user.id, fields.name, (c) => c.query('insert into pro_learned_ways (tenant_id, skill, user_id, msg_id, links) values ($1,$2,$3,$4,$5) on conflict (tenant_id, skill) do nothing returning skill', [T(), fields.name, String(user.id), msgId, links]))
    if (!at) throw fullErr()
    if (!at.r.rows.length) throw taken()
  }
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'learned-way-')), md = D.markdown(fields)
  try {
    await fs.writeFile(path.join(dir, 'SKILL.md'), md, { mode: 0o600 })
    let f = vis && await SK.skillFolder(fields.name)
    if (!vis) f = await SK.saveDraftPrivate(user, dir, fields.name, { cards: false })
    else if (!f) { f = await SK.ensureSkillFolder(fields.name, { fromDir: dir, author: user, cards: false }); await SK.materialize(f) }
    else if ((await G.show(f.repo_path, f.default_branch, 'SKILL.md').catch(() => '')).toString('utf8') !== md) await writeWay(user, fields.name, md)
    await q(`update pro_learned_ways set versions=$3::jsonb where tenant_id=$1 and skill=$2 and versions = '[]'::jsonb`, [T(), fields.name, JSON.stringify([await versionRow(f, 1, run)])])
    return fields.name
  } catch (e) {
    // (no folder: nothing of it stays, so the name is free again)
    if (!(await SK.skillFolder(fields.name).catch(() => true))) {
      await q(`delete from pro_skill_visibility where tenant_id=$1 and skill_name=$2 and visibility='private' and author_id::text=$3`, [T(), fields.name, String(user.id)]).catch(() => {})
      await q('delete from pro_learned_ways where tenant_id=$1 and skill=$2 and msg_id is not distinct from $3', [T(), fields.name, msgId]).catch(() => {})
    }
    throw e
  } finally { await fs.rm(dir, { recursive: true, force: true }) }
}
async function writeWay(user, skill, md) {
  const f = await SK.skillFolder(skill)
  if (!f) throw err(404, L('배운 방식의 파일을 찾지 못했어요.', "Couldn't find this way's file."), 'none')
  await S.upload(f, user, 'SKILL.md', Buffer.from(md, 'utf8'))
  await q('update pro_folders set description=$2 where id=$1', [f.id, D.fieldsFrom(md).description.slice(0, 160)])
  await SK.materialize(f)
  return f
}
// The text of a way is changed by one at a time, on whichever server: the writer takes the way's row, looks once more at the text it is about to
// replace, writes the folder, then the row. What it writes is noted first, so that one cut short between the two can go on. → what fn returned
async function writing(user, skill, by, fn) {
  const [w] = await q(`update pro_learned_ways set writing = case when writing->>'by'=$4 then writing else jsonb_build_object('by', $4::text) end, writing_at=now()
    where tenant_id=$1 and skill=$2 and user_id=$3 and removed_at is null and (writing is null or writing->>'by'=$4 or writing_at is null or writing_at < now() - interval '${STUCK_MS / 1000} seconds') returning *`, [T(), skill, String(user.id), by])
  if (!w) throw (await rowOf(skill, user.id))?.removed_at ? err(409, L('거둔 방식이에요. 되살린 뒤 다시 해 주세요.', 'This way was removed. Restore it first.'), 'off') : writingErr()
  try {
    const f = await SK.skillFolder(skill)
    if (!f) throw err(404, L('배운 방식의 파일을 찾지 못했어요.', "Couldn't find this way's file."), 'none')
    return await fn(w, f, async (md) => {
      const [still] = await q(`update pro_learned_ways set writing = jsonb_build_object('by', $3::text, 'sha', $4::text), writing_at=now() where tenant_id=$1 and skill=$2 and writing->>'by'=$3 returning skill`, [T(), skill, by, textSha(md)])
      if (!still) throw writingErr()
      return writeWay(user, skill, md)
    })
  } catch (e) {
    await q(`update pro_learned_ways set writing_at=null where tenant_id=$1 and skill=$2 and writing->>'by'=$3`, [T(), skill, by]).catch(() => {}) // (another may go; the note stays)
    throw e
  }
}
const textSha = (md) => { const x = D.fieldsFrom(String(md)); return ST.sha(x.description, x.body) }
const readWay = async (f, at = f.default_branch) => (await G.show(f.repo_path, at, 'SKILL.md')).toString('utf8')
// tested: the text the new one was tested against — another in its place by now, and nothing is written
async function keepAgain(user, d, msgId, fields, tested) {
  const by = String(msgId), md = D.markdown({ ...fields, name: d.skill }), had = await rowOf(d.skill, user.id)
  if (!had) throw err(404, L('배운 방식을 찾지 못했어요.', "Couldn't find that way."), 'none')
  if (d.run_id && had.versions.some((x) => x.run === d.run_id)) return d.skill // (cut short after its version was written: it is kept, whatever came after)
  await writing(user, d.skill, by, async (w, f, write) => {
    const now = textSha(await readWay(f))
    if (now !== textSha(md) && now !== tested) throw movedErr()
    // (one that rested takes its place among those in use first; not written after all, and it rests again)
    if (w.paused) await turnOn(user, d.skill)
    try { await write(md) } catch (e) { if (w.paused) await q('update pro_learned_ways set paused=true where tenant_id=$1 and skill=$2', [T(), d.skill]).catch(() => {}); throw e }
    const v = Math.max(w.version, ...w.versions.map((x) => x.v)) + 1
    const [x] = await q(`update pro_learned_ways set version=$3, versions = versions || $4::jsonb, failures=0, since=now(), writing=null, writing_at=null where tenant_id=$1 and skill=$2 and writing->>'by'=$5 returning skill`, [T(), d.skill, v, JSON.stringify([await versionRow(f, v, d.run_id)]), by])
    if (!x) throw writingErr()
  })
  return d.skill
}
async function turnOn(user, skill) {
  if (!(await C.takePlace(user.id, skill, (c) => c.query('update pro_learned_ways set paused=false, failures=0, since=now(), removed_at=null where tenant_id=$1 and skill=$2', [T(), skill])))) throw fullErr()
}
const sectionOf = (fields) => `## ${L('더 높은 모델이 해낸 방식', 'How a higher model did it')}\n\n${fields.body.replace(/^## /gm, '### ')}`.trim()
async function keepInFork(user, d, fields, tested) {
  const f = await SK.ensureSkillFolder(d.skill)
  if (!(await SK.runAccess(f, user))) throw err(403, L('이 스킬은 지금 쓸 수 없어요.', "This skill can't be used right now."), 'no_access')
  await SF.addSection(f, user, sectionOf(fields), { expect: tested })
  return d.skill
}

// ---------- 배운 뒤 (설정 › 스킬) ----------
const tally = (rows) => { const n = { did: 0, missed: 0, unknown: 0, watching: 0 }; for (const r of rows) n[r.state === 'running' ? 'watching' : r.state] !== undefined && n[r.state === 'running' ? 'watching' : r.state]++; return { ...n, used: rows.length } }
const mean = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null)
async function shown(w, runs, costs, vis) {
  const of = (v) => runs.filter((r) => r.skill === w.skill && r.version === v.v)
  const versions = w.versions.map((v) => ({ v: v.v, at: v.at, ...tally(of(v)), before: v.cost ?? costs.get(v.run) ?? null, after: mean(of(v).map((r) => costs.get(r.run_id)).filter((x) => x != null)) }))
  return { skill: w.skill, version: w.version, paused: w.paused, failures: w.failures, removed: !!w.removed_at, shared: vis?.visibility === 'tenant', links: w.links || null, ...(versions.find((v) => v.v === w.version) || tally([])), versions }
}
const runsOf = (where, args) => q(`select run_id, skill, version, state from pro_model_retry where tenant_id=$1 and job='way' and ${where}`, args)
export async function listWays(user) {
  const ways = await q(`select w.*, f.slug, f.description, v.visibility, f.settings->>'skill_audience' = 'members' as members from pro_learned_ways w join pro_skill_visibility v on v.tenant_id=w.tenant_id and v.skill_name=w.skill
    left join pro_folders f on f.tenant_id=w.tenant_id and f.kind='skill' and f.settings->>'skill_name'=w.skill where w.tenant_id=$1 and w.user_id=$2 order by w.last_used_at desc nulls last, w.created_at desc`, [T(), String(user.id)])
  const runs = await runsOf('user_id=$2', [T(), String(user.id)])
  const costs = await costOf([...runs.map((r) => r.run_id), ...ways.flatMap((w) => w.versions.filter((v) => v.cost == null).map((v) => v.run))])
  const cases = await C.casesOf(user.id)
  return Promise.all(ways.map(async (w) => ({ ...(await shown(w, runs, costs, w)), slug: w.slug, description: w.description, audience: w.visibility === 'private' && w.members ? 'members' : null, cases: cases.filter((c) => c.skill === w.skill).length })))
}
export async function wayText(user, skill, v = null) {
  const w = await rowOf(skill, user.id), f = w && await SK.skillFolder(skill)
  if (!f) throw err(404, L('배운 방식을 찾지 못했어요.', "Couldn't find that way."), 'none')
  const sha = v ? w.versions.find((x) => x.v === Number(v))?.sha : f.default_branch
  if (!sha) throw err(404, L('해당 버전을 찾지 못했어요.', "Couldn't find that version."), 'none')
  return D.fieldsFrom((await G.show(f.repo_path, sha, 'SKILL.md')).toString('utf8'))
}
// msgId: said on the notice under an answer (둘째 못 함) — the notice keeps what was chosen. keep: leave the way as it is
export async function act(user, skill, what, v = null, msgId = null) {
  const w = await rowOf(skill, user.id)
  if (!w) throw err(404, L('배운 방식을 찾지 못했어요.', "Couldn't find that way."), 'none')
  if ((await SK.visibility(skill))?.visibility === 'tenant') throw err(409, L('회사에 공유한 스킬은 여기서 고칠 수 없어요. 스킬 화면에서 고쳐 주세요.', 'This is shared with the company. Change it on its skill page.'), 'shared')
  const set = { rest: 'paused=true', remove: 'removed_at=now()', ...(w.paused ? { restore: 'removed_at=null' } : {}) }[what]
  if (what === 'resume' || (what === 'restore' && !w.paused)) await turnOn(user, skill)
  else if (set) await q(`update pro_learned_ways set ${set} where tenant_id=$1 and skill=$2`, [T(), skill])
  else if (what === 'keep') { /* as it is */ } else if (what === 'version') {
    const old = w.versions.find((x) => x.v === Number(v)), by = `back:${crypto.randomUUID()}`
    if (!old?.sha) throw err(404, L('해당 버전을 찾지 못했어요.', "Couldn't find that version."), 'none')
    await writing(user, skill, by, async (_w, f, write) => {
      // (the text and the count start over; one that rests goes on resting until it is turned on)
      await write(await readWay(f, old.sha))
      await q(`update pro_learned_ways set version=$3, failures=0, since=now(), writing=null, writing_at=null where tenant_id=$1 and skill=$2 and writing->>'by'=$4`, [T(), skill, old.v, by])
    })
  } else throw err(400, L('요청을 알아보지 못했어요.', 'Unknown request.'))
  if (msgId) await noticeDone(user, msgId, skill, what)
  return (await listWays(user)).find((x) => x.skill === skill)
}
// the company's sums, with nothing of who or what
export async function totals() {
  const [{ n }] = await q('select count(*)::int as n from pro_learned_ways where tenant_id=$1 and removed_at is null', [T()])
  const runs = await runsOf('true', [T()]), ways = await q('select versions from pro_learned_ways where tenant_id=$1', [T()])
  const vs = ways.flatMap((w) => w.versions), costs = await costOf([...runs.map((r) => r.run_id), ...vs.map((v) => v.run)])
  return { ways: n, ...tally(runs), before: mean(vs.map((v) => v.cost ?? costs.get(v.run)).filter((x) => x != null)), after: mean(runs.map((r) => costs.get(r.run_id)).filter((x) => x != null)) }
}

// the cases a way is written from — its person's only — and taking one out (the text stays; the next change is tested without it)
export async function wayCases(user, skill) {
  if (!(await rowOf(skill, user.id))) throw err(404, L('배운 방식을 찾지 못했어요.', "Couldn't find that way."), 'none')
  return (await C.casesOf(user.id, skill)).map(({ id, situation, must, solved, hidden, at }) => ({ id, situation, must, solved, hidden, at }))
}
// the person's cases that no way of theirs holds: put aside, or gone into their fork of a company skill
export async function looseCases(user) {
  const mine = new Set((await q('select skill from pro_learned_ways where tenant_id=$1 and user_id=$2', [T(), String(user.id)])).map((r) => r.skill))
  return (await C.casesOf(user.id)).filter((c) => !c.skill || !mine.has(c.skill)).map(({ id, skill, situation, must, at }) => ({ id, skill, situation, must, at }))
}
export async function dropCase(user, id) {
  if (!(await C.dropCase(user, id))) throw err(404, L('사례를 찾지 못했어요.', "Couldn't find that case."), 'none')
  return { ok: true }
}

// ---------- a guide above two ways ----------
// (one company, any server) one pair found together → read, written, tested; the person is told under the answer that opened both last, and in
// 설정 › 스킬. Nothing changes until they keep it
export async function tieNext({ ask } = {}) {
  if (!(await learnOn())) return null
  const limit = await dayLimit(), r = await C.claimLink(limit)
  if (!r) return null
  const link = (set = {}) => C.setLink(r.id, 'making', set, r.tries), held = hold(link, ask)
  try {
    if (!(await C.takeDay(limit, r.user_id))) { await link({ state: 'found', tries: r.tries - 1 }); return null }
    const [u] = await q('select id::text, username as name, email from users where tenant_id=$1 and id::text=$2', [T(), r.user_id])
    const user = u || { id: r.user_id }, run = crypto.randomUUID()
    const { ways } = await C.haveOf(user, { light: true }), [a, b] = [r.a, r.b].map((x) => ways.find((w) => w.skill === x && !w.links))
    // (rested, or the last place taken, just now: it waits until both are in use and there is a place)
    if (!a || !b || ways.length >= ST.LIMITS.live) { await link({ state: 'found', tries: r.tries - 1 }); return null }
    const people = (await q('select username, email from users where tenant_id=$1 and not coalesce(is_agent, false)', [T()])).flatMap((x) => [x.username, x.email])
    const g = await asJob('learn_way', () => ST.tie({ a, b, ways, times: r.times || 1, known: { people, places: [T()] } }, { ask: held.ask }), { userId: r.user_id, costRun: run })
    await C.spentCalls(g.calls)
    const kept = await link(g.out === 'ready' ? { state: 'ready', ...g.fields, name: wayName(g.fields.name), why: g.why, checked: { ...g.checked, calls: g.calls } } : { state: g.failed ? 'failed' : 'none', why: g.why })
    if (kept?.state !== 'ready') return kept
    const [last] = await q(`select w.target from pro_model_retry w where w.tenant_id=$1 and w.user_id=$2 and w.job='way' and w.target is not null
      and (select count(*) from pro_learned_reads x where x.tenant_id=$1 and x.run_id=w.run_id and x.skill = any($3)) = 2 order by w.created_at desc limit 1`, [T(), r.user_id, [r.a, r.b]])
    if (last) await patchMsg(r.user_id, last.target, { wayNotice: { skill: r.a, with: r.b, kind: 'link', link: r.id } }, "not (content ? 'wayNotice')")
    return kept
  } catch (e) { console.warn('[learned] tie', String(e.message).slice(0, 160)); await link({ state: r.tries >= 3 ? 'failed' : 'found' }); return null } finally { held.stop() }
}
export const listLinks = (user) => q(`select id, a, b, name, description, body, why, times, checked from pro_learned_links where tenant_id=$1 and user_id=$2 and state='ready' order by created_at`, [T(), String(user.id)])
export async function answerLink(user, id, keep) {
  const [r] = await q('select * from pro_learned_links where tenant_id=$1 and id=$2 and user_id=$3', [T(), id, String(user.id)])
  if (!r || !['ready', 'saved', 'declined'].includes(r.state)) throw err(404, L('제안을 찾지 못했어요.', "Couldn't find that suggestion."), 'none')
  if (r.state !== 'ready') return { state: r.state, skill: r.skill }
  if (!keep) { await C.setLink(id, 'ready', { state: 'declined' }); return { state: 'declined' } }
  await mustBeOn()
  const live = await C.liveWays(user.id)
  if (![r.a, r.b].every((x) => live.some((w) => w.skill === x))) throw err(409, L('두 방식 중 하나가 쉬고 있거나 거두어졌어요. 쉬는 방식은 다시 켜고, 거둔 방식은 되살린 뒤 저장해 주세요.', 'One of the two ways is resting or removed. Turn it on again, then save.'), 'off')
  if (live.length >= ST.LIMITS.live) throw fullErr()
  // (claimed first: two presses keep one)
  if (!(await C.setLink(id, 'ready', { state: 'saved' }))) return answerLink(user, id, keep)
  try {
    let skill = null
    for (let i = 1; !skill; i++) try { skill = await keepNew(user, { msgId: null, links: [r.a, r.b] }, { name: i > 1 ? `${r.name}-${i}` : r.name, description: r.description, body: r.body }) } catch (e) { if (e.code !== 'taken' || i > 8) throw e }
    await C.setLink(id, 'saved', { skill })
    return { state: 'saved', skill }
  } catch (e) { await C.setLink(id, 'saved', { state: 'ready' }); throw e }
}
export async function usage(user = null) {
  const { mine, ...now } = await C.today(user?.id), limit = await dayLimit()
  return { ...now, limit, each: ST.LIMITS.calls, live: ST.LIMITS.live, ...(user ? { mine, share: C.shareOf(limit) } : {}) }
}
