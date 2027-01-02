// 자리 비움 대신 답(스펙 openspec/specs/away-auto-reply, 설계 openspec/changes/away-auto-reply/design.md, 스킬 skills/away-reply, SQL 084).
// 2026-12-10 사용자: 「사용자가 부재시 응답을 승인을 해놓은 경우에는 내가 없어도 내가 하고 있는 일에 대해서 응답을 줄 수 있도록 … 민감한 주제를
// 다루고 있는 부분이면 얘가 알아서 차단을 해야 되잖아 … 그 판단이 명확치 않다면 문제가 크게 될 수 있는 소지가 있는데 시범적으로 한번 구현을
// 해볼까?」 — 조사(research/20261210-away-reply.md) 「조건부 가능」 뒤 「좁힌 시범」:
//   설정     getMode · saveMode — 사람마다 한 행(pro_away_modes), 기본 꺼짐, 켤 때 기간 · 허락 프로젝트 · 주제 · 메모, 켤 때마다 새 회차.
//            회사 정책 「자리 비움 대신 답 허용」(away-reply-allow)이 켜진 회사만(회사에 꺼진 채로 들어감 — 관리자가 켠다, 사용자 결정 12-10).
//   받기     onRoomMessage(보내기 요청 길 — routes/team.js) · watch(방 이벤트 길 — messenger.onChat): 1.5초 묶은 뒤 handle.
//   대상     handle — 모델보다 먼저 서버가 정한다: 사람 둘뿐인 1:1 방의 사람 글, 주인이 켜 두었고 기간 안, 둘 다 지금 팀원, 묻는 사람이
//            주인이 허락한 프로젝트 하나 이상의 구성원, 묻는 사람의 더 새 글 · 주인이 그 뒤에 쓴 글 · 열린 「AI 가 대신 묻는 중」이 없음.
//            아니면 아무것도 쓰지 않고 기록도 없다. 대상이면 (tenant, chat_uuid) 유일 키로 기록 행을 잡은 서버만 일한다.
//   일       work — 회사 정책(결정 원장 context.away_reply) → 상한(주인 · 묻는 사람 · 회사, 시간당) → 「확인 중」 → 자료(허락 ∩ 구성원
//            프로젝트의 원칙 · 마일스톤 + 메모, core.keepMaterial) → 판정 · 답 쓰기(pipeline.answer, 빠른 모델, 시간 한도) → 방에 주인의
//            에이전트 행(pgpt.kind 'away') → 기록 · 원장 결과. 넘김 문구는 같은 사람에게 조용한 시간 안에 한 번.
//   돌아옴   closeEnded(홈 · 설정을 열 때) · 끄기 → 회차마다 홈 카드 하나(type away_back) · replies · correct(주인의 메시지로 정정, 한 번).
// 사람 말의 뜻은 판정 모델이 읽는다 — 여기에는 정규식 · 낱말 목록으로 뜻을 읽는 코드가 없다.
import crypto from 'node:crypto'
import { config } from '../../config.js'
import { q } from '../supa.js'
import { emit } from '../bus.js'
import { L, langOf, withLang } from '../lang.js'
import { withUsage, jobOf } from '../usage.js'
import { withTenant } from '../tenant.js'
import { skillPack } from '../skillPack.js'
import { OPEN as ASK_OPEN } from '../team/askView.js'
import * as C from './core.js'
import * as DC from '../dayCalendar.js'
import * as MAT from './material.js'
import { answer } from './pipeline.js'

const T = () => config.tenantId
const TZ = () => process.env.PRO_TZ || 'Asia/Seoul'
const UUID = /^[0-9a-f-]{36}$/i
const KEEP_DAYS = 90
const M = () => import('../team/messenger.js')

export class AwayError extends Error {
  constructor(status, message, code = null, extra = {}) { super(message); this.status = status; this.code = code; Object.assign(this, extra) }
}

// ---------- SQL 084 not applied: the feature is off for a minute, then looked for again ----------
let missingUntil = 0
export const isMissing = (e) => e?.code === '42P01' && /pro_away_/.test(String(e?.message || ''))
export const off = () => Date.now() < missingUntil
function noteMissing(e) {
  if (!isMissing(e)) return false
  if (!off()) console.warn('[away] sql/084_away_replies.sql is not applied — away replies are off (looked for again in a minute)')
  missingUntil = Date.now() + 60_000
  return true
}
const unavailable = () => new AwayError(503, L('자리 비움 대신 답은 곧 쓸 수 있어요.', 'Away replies will be available soon.'), 'away_off')

// the skill (a company's own version first — lib/skillPack.js), its rules over the defaults
export async function awaySkill() {
  const s = await skillPack(C.SKILL)
  return { ...s, rules: C.rulesOf(s.rules) }
}
const nameOf = async (id, fallback = '') => (await import('../people.js').then((P) => P.person(String(id))).catch(() => null))?.name || fallback || L('팀원', 'Teammate')

async function modeRow(userId) {
  const [r] = await q('select * from pro_away_modes where tenant_id=$1 and user_id=$2', [T(), userId])
  return r || null
}
// the company's switch: the allow policy is on (Settings › 정책) — it goes into a company switched off (catalog seedOff)
export async function companyOn() {
  const { policiesOf } = await import('../policy/pdp.js')
  return (await policiesOf(T(), { all: true })).some((r) => r.id === C.POLICY.allow && r.enabled)
}

// a pending record past twice the time limit: its server went away while working — 「처리하지 못함」, never answered again
async function failStale(ownerId, R) {
  await q(`update pro_away_replies set state='failed', why='lost', done_at=now() where tenant_id=$1 and owner_id=$2 and state='pending'
           and created_at < now() - make_interval(secs => $3)`, [T(), ownerId, Math.ceil((R.timeoutMs * 2) / 1000)])
}
// records older than KEEP_DAYS go (the ledger keeps its lines — no words in them)
const prune = (ownerId) => q(`delete from pro_away_replies where tenant_id=$1 and owner_id=$2 and created_at < now() - make_interval(days => $3)`, [T(), ownerId, KEEP_DAYS])

export async function sessionCounts(ownerId, session) {
  if (!session) return { answered: 0, handedOff: 0 }
  const rows = await q('select state from pro_away_replies where tenant_id=$1 and owner_id=$2 and session=$3', [T(), ownerId, session])
  return C.counts(rows.map((r) => r.state))
}

// ---------- settings ----------
function modeView(row, choices) {
  if (!row) return { on: false, start: null, end: null, projects: [], allowTopics: '', neverTopics: '', note: '', session: null }
  const by = new Map(choices.map((c) => [c.id, c]))
  return {
    on: !!row.is_on, session: row.session || null,
    start: row.starts_at ? C.dayOf(row.starts_at, TZ()) : null, end: row.ends_at ? C.dayOf(row.ends_at, TZ()) : null,
    // (a project no longer theirs to allow — left, removed, deleted — is shown as gone and never used)
    projects: (Array.isArray(row.projects) ? row.projects : []).map(String).map((id) => ({ id, title: by.get(id)?.title || '', gone: !by.has(id) })),
    allowTopics: row.allow_topics || '', neverTopics: row.never_topics || '', note: row.note || '',
  }
}
export async function getMode(me) {
  if (off()) return { available: false }
  try {
    await closeEnded(me)
    const R = (await awaySkill()).rules
    const [row, choices, company] = await Promise.all([modeRow(me.id), MAT.choosable(me.id), companyOn().catch(() => false)])
    const t = C.textOf(R, await langOf(me.id))
    return {
      available: true, company: { on: company }, mode: modeView(row, choices), candidates: choices,
      counts: row?.is_on ? await sessionCounts(me.id, row.session) : { answered: 0, handedOff: 0 },
      limits: { maxDays: R.maxDays, maxProjects: R.maxProjects, topicChars: R.topicChars, noteChars: R.noteChars },
      today: C.dayOf(Date.now(), TZ()), handoff: C.handoffText(t, me.name || await nameOf(me.id)),
    }
  } catch (e) { if (noteMissing(e)) return { available: false }; throw e }
}

export async function saveMode(me, body = {}) {
  if (off()) throw unavailable()
  try {
    await closeEnded(me)
    const R = (await awaySkill()).rules
    const choices = await MAT.choosable(me.id)
    const chk = C.checkMode(body, { choosable: new Set(choices.map((c) => c.id)), rules: R, tz: TZ() })
    if (chk.errors) throw new AwayError(400, chk.errors.map((x) => L(x.ko, x.en)).join(' '), 'invalid', { fields: [...new Set(chk.errors.map((x) => x.field))] })
    const v = chk.value
    const cur = await modeRow(me.id)
    if (v.on && !(await companyOn().catch(() => false))) {
      throw new AwayError(409, L('회사 정책으로 꺼져 있어요 — 관리자가 설정 › 정책에서 「자리 비움 대신 답 허용」을 켜야 해요.', 'Your company has this off — an administrator turns on "Away replies allowed" in Settings › Policies.'), 'company_off')
    }
    const range = v.end ? C.dayRange(v.start, v.end, TZ()) : { startsAt: C.dayStart(v.start, TZ()), endsAt: null }
    // on from off: a new session; on while on: the same one goes on (its card comes when it ends)
    const session = v.on ? (cur?.is_on && cur.session ? cur.session : crypto.randomUUID()) : cur?.session || null
    await q(`insert into pro_away_modes(tenant_id, user_id, is_on, session, starts_at, ends_at, projects, allow_topics, never_topics, note, updated_at)
             values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10, now())
             on conflict (tenant_id, user_id) do update set is_on=$3, session=$4, starts_at=$5, ends_at=$6, projects=$7, allow_topics=$8, never_topics=$9, note=$10, updated_at=now()`,
    [T(), me.id, v.on, session, range.startsAt, range.endsAt, JSON.stringify(v.projects), v.allowTopics, v.neverTopics, v.note])
    // turned off: the session ends here — its card now
    if (!v.on && cur?.is_on && cur.session) await makeCard(me, cur.session)
    console.log(`[away] ${v.on ? (cur?.is_on ? 'updated' : 'on') : 'off'} · ${v.projects.length} project(s) · ${v.start}~${v.end || '-'}`)
    return getMode(me)
  } catch (e) { if (noteMissing(e)) throw unavailable(); throw e }
}

// ---------- the session's end: one Home card per session ----------
// called before Home's list (lib/notify.js listFor) and the settings: a session whose last day has passed is closed now
export async function closeEnded(me) {
  if (off()) return null
  try {
    const row = await modeRow(me.id)
    if (!row?.session) return null
    if (C.ended(row)) await q('update pro_away_modes set is_on=false, updated_at=now() where tenant_id=$1 and user_id=$2 and session=$3 and is_on', [T(), me.id, row.session])
    const card = !row.is_on || C.ended(row) ? await makeCard(me, row.session) : null
    await prune(me.id).catch((e) => console.warn('[away] prune', e.message))
    return card
  } catch (e) { if (noteMissing(e)) return null; throw e }
}
// the card, once: the update that moves noticed_session to this session is the one that writes it (several devices · servers at once)
export async function makeCard(me, session) {
  const [claim] = await q(`update pro_away_modes set noticed_session=$3 where tenant_id=$1 and user_id=$2 and session=$3 and noticed_session is distinct from $3 returning user_id`,
    [T(), me.id, session])
  if (!claim) return null
  await failStale(me.id, (await awaySkill()).rules)
  const c = await sessionCounts(me.id, session)
  if (c.answered + c.handedOff === 0) return null
  const en = (await langOf(me.id)) === 'en'
  const title = en ? `While you were away: answered ${c.answered} · handed to you ${c.handedOff}` : `자리 비운 동안 대신 답한 것 ${c.answered}건 · 넘긴 것 ${c.handedOff}건`
  const text = en ? 'Open to see each one, and send a correction where needed.' : '펼쳐서 건마다 보고, 필요하면 정정을 보내세요.'
  const [n] = await q(`insert into notifications(id,user_id,title,type,description,url,tenant_id) values (gen_random_uuid(),$1,$2,'away_back',$3,$4,$5) returning id`,
    [me.id, title, text, `/pro/away/${session}`, T()])
  emit(me.id, 'notifications', {})
  console.log(`[away] back card · ${c.answered} answered · ${c.handedOff} handed off`)
  return n?.id || null
}

// ---------- the record: the owner's own only ----------
export async function replies(me, session = null) {
  if (off()) throw unavailable()
  try {
    const R = (await awaySkill()).rules
    await failStale(me.id, R)
    const row = await modeRow(me.id)
    const s = session || row?.session || null
    if (session && !UUID.test(String(session))) throw new AwayError(404, L('기록을 찾지 못했어요.', "I couldn't find that record."))
    const list = s ? await q(`select id, room_id, chat_uuid, asker_id::text as asker_id, question, state, posted, reply, reply_uuid, judge, used, why, ms, created_at, done_at, corrected_at, correction_uuid
                               from pro_away_replies where tenant_id=$1 and owner_id=$2 and session=$3 and state <> 'pending' order by created_at desc limit 200`, [T(), me.id, s]) : []
    if (session && !list.length) {
      // (someone else's session, or one with nothing in it: the same answer — nothing shows)
      const [mine] = await q('select 1 from pro_away_modes where tenant_id=$1 and user_id=$2 and session=$3', [T(), me.id, s])
      if (!mine) throw new AwayError(404, L('기록을 찾지 못했어요.', "I couldn't find that record."))
    }
    const names = new Map()
    for (const id of [...new Set(list.map((r) => r.asker_id))]) names.set(id, await nameOf(id))
    return {
      session: s, counts: C.counts(list.map((r) => r.state)),
      items: list.map((r) => ({ id: r.id, at: r.created_at, roomId: r.room_id, messageId: r.chat_uuid, asker: { id: r.asker_id, name: names.get(r.asker_id) },
        question: r.question, state: r.state, posted: !!r.posted, reply: r.reply || null, replyId: r.reply_uuid || null, why: r.why || null,
        reason: r.judge?.reason || null, confidence: r.judge?.confidence ?? null, used: Array.isArray(r.used) ? r.used.length : 0, ms: r.ms,
        correctedAt: r.corrected_at || null, correctable: !r.corrected_at && ['answered', 'partial', 'handoff'].includes(r.state) })),
    }
  } catch (e) { if (noteMissing(e)) throw unavailable(); throw e }
}

// 「정정 보내기」: the owner's own message into that 1:1 room, once per record (the update that sets corrected_at is the one that sends; a send
// that fails takes it back — the record stays uncorrected)
export async function correct(me, id, text) {
  if (off()) throw unavailable()
  const words = String(text ?? '').replace(/\r\n?/g, '\n').trim()
  if (!words) throw new AwayError(400, L('바로잡을 말을 적어 주세요.', 'Write the correction.'))
  if (words.length > 1000) throw new AwayError(400, L('정정은 1000자까지 쓸 수 있어요.', 'A correction can be up to 1000 characters.'))
  if (!UUID.test(String(id || ''))) throw new AwayError(404, L('기록을 찾지 못했어요.', "I couldn't find that record."))
  const [r] = await q(`update pro_away_replies set corrected_at=now() where id=$1 and tenant_id=$2 and owner_id=$3 and corrected_at is null
                         and state in ('answered','partial','handoff') returning *`, [id, T(), me.id])
  if (!r) {
    const [mine] = await q('select corrected_at, state from pro_away_replies where id=$1 and tenant_id=$2 and owner_id=$3', [id, T(), me.id])
    if (!mine) throw new AwayError(404, L('기록을 찾지 못했어요.', "I couldn't find that record."))
    throw new AwayError(409, mine.corrected_at ? L('이미 정정을 보냈어요.', 'You already sent a correction.') : L('이 건은 정정할 답이 없어요.', 'There is no reply to correct here.'), 'corrected')
  }
  const R = (await awaySkill()).rules
  const t = C.textOf(R, await langOf(me.id))
  try {
    const msg = await (await M()).post(me, r.room_id, { body: `${t.correction}\n${words}`, context: { awayCorrection: r.id } })
    await q('update pro_away_replies set correction_uuid=$2 where id=$1', [r.id, msg.id])
    console.log(`[away] correction sent · record ${r.id.slice(0, 8)}`)
    return { ok: true, id: r.id, correctedAt: r.corrected_at, message: msg }
  } catch (e) {
    await q('update pro_away_replies set corrected_at=null where id=$1', [r.id]).catch(() => {})
    throw new AwayError(e.status === 403 || e.status === 404 ? e.status : 500, e.status ? e.message : L('정정을 보내지 못했어요.', "I couldn't send the correction."), 'send_failed')
  }
}

// ---------- 「이렇게 답해요」: the materials and a sample answer, nothing posted, nothing recorded ----------
const previewed = new Map() // userId → [times]  (a guard on model calls from the settings screen)
export async function preview(me, body = {}, deps = {}) {
  if (off()) throw unavailable()
  const sk = deps.skill || await awaySkill()
  const R = sk.rules
  const choices = await MAT.choosable(me.id)
  const chk = C.checkMode({ ...body, on: false }, { choosable: new Set(choices.map((c) => c.id)), rules: R, tz: TZ() })
  if (chk.errors) throw new AwayError(400, chk.errors.map((x) => L(x.ko, x.en)).join(' '), 'invalid', { fields: [...new Set(chk.errors.map((x) => x.field))] })
  const v = chk.value
  const mine = await MAT.stillMine(me.id, v.projects)
  const kept = C.keepMaterial(await MAT.materialFor(mine, v.note, R, deps.material), new Set(mine.map((p) => p.id)), R)
  const lang = await langOf(me.id)
  const t = C.textOf(R, lang)
  const owner = me.name || await nameOf(me.id)
  const out = { material: kept.map((f) => ({ from: f.source === 'note' ? L('메모', 'Note') : f.projectName, kind: f.kind, text: f.text })), handoff: C.handoffText(t, owner) }
  const question = String(body.question ?? '').trim().slice(0, R.questionChars)
  if (!question) return out
  const now = Date.now()
  const list = (previewed.get(me.id) || []).filter((x) => now - x < 600_000)
  if (list.length >= 20) throw new AwayError(429, L('미리 보기를 너무 자주 눌렀어요. 잠시 뒤에 다시 해 주세요.', 'Too many previews. Try again in a moment.'))
  list.push(now); previewed.set(me.id, list)
  const calendar = await withLang(lang, () => DC.readCalendarSafe())
  const r = await withLang(lang, () => withUsage({ userId: me.id, ...jobOf('away_reply') }, () => answer({
    owner, allowTopics: v.allowTopics, neverTopics: v.neverTopics, today: C.dayOf(now, TZ()), question, kept, rules: R, text: t, prompts: sk.prompts, source: sk.source === 'bundled' ? 'bundled' : 'company', calendar,
    relation: L(`같은 회사 팀원 · 함께 있는 허락 프로젝트: ${mine.map((p) => p.title).join(', ')}`, `A teammate in the same company · allowed projects they are in: ${mine.map((p) => p.title).join(', ')}`),
    noteLabel: L('자리 비움 메모', 'Away note'), chat: deps.chat || (async (a) => (await import('../llm.js')).chat(a)), model: config.llm.fastModel,
  })))
  out.sample = { question, decision: r.final, reply: r.final === 'none' ? null : r.reply, why: r.why }
  return out
}

// ---------- a message in a room ----------
const timers = new Map() // message uuid → its debounce timer (this server)
const skip = (why, uuid) => { if (why !== 'not-away') console.log(`[away] skip ${why} · ${String(uuid || '').slice(0, 8)}`); return { state: 'skipped', why } }

// the other person of a 1:1 room this message is in, when their away mode is on and the time is inside its window — the cheap look before waiting
async function awayOwnerOf(roomId, senderId) {
  const [room] = await q('select participants, context from chat_rooms where id=$1 and tenant_id=$2', [roomId, T()])
  if (!room) return null
  const { humans } = (await M()).split(room.participants)
  const kind = room.context?.pgpt?.kind || (humans.length > 2 ? 'group' : 'direct')
  if (kind !== 'direct' || humans.length !== 2 || !humans.some((h) => String(h.id) === senderId)) return null
  const other = humans.find((h) => String(h.id) !== senderId)
  const mode = other && await modeRow(String(other.id))
  return mode && C.inWindow(mode) ? other : null
}
// one message → after the debounce, handle (the route's path does not wait; tests await the promise)
function consider(msg, deps = {}) {
  if (off() || timers.has(msg.uuid)) return null
  const tenant = T()
  return (async () => {
    const owner = await awayOwnerOf(msg.roomId, msg.senderId).catch((e) => { if (!noteMissing(e)) console.warn('[away] look', e.message); return null })
    if (!owner || timers.has(msg.uuid)) return null
    const wait = deps.debounceMs ?? (await awaySkill()).rules.debounceMs
    return new Promise((resolve) => {
      timers.set(msg.uuid, setTimeout(() => {
        timers.delete(msg.uuid)
        withTenant(tenant, () => handle(msg, deps)).then(resolve, (e) => { console.warn('[away]', e.message); resolve(null) })
      }, wait))
    })
  })()
}
// the route's path (routes/team.js — a message sent here): m is the sent message as its sender sees it
export function onRoomMessage(me, roomId, m, deps = {}) {
  if (!m?.id || (m.kind && m.kind !== 'text') || m.toAi || !String(m.body || '').trim()) return null
  return consider({ uuid: String(m.id), roomId: String(roomId), senderId: String(me.id) }, deps)
}
// the room feed's path (rows written anywhere — Process GPT's own screens too; a server with the feed only)
export function watch() {
  if (watch.on) return
  watch.on = true
  M().then((Ms) => Ms.onChat((row) => {
    const msg = row.messages || {}
    if (msg.role !== 'user' || !msg.userId || msg.pgpt?.ai || (msg.pgpt?.kind && msg.pgpt.kind !== 'text') || String(msg.__hidden) === 'true') return
    const p = consider({ uuid: String(row.uuid), roomId: String(row.id), senderId: String(msg.userId) })
    if (p) p.catch((e) => console.warn('[away] feed', e.message))
  })).catch((e) => console.warn('[away] watch', e.message))
}

// the asker's own lines one after another up to this one (the question), newest last
async function burstLines(roomId, senderId, uuid, R) {
  const rows = await q(`select messages->>'userId' as uid, messages->>'role' as role, messages->>'content' as content, messages->'pgpt'->>'kind' as kind,
                               coalesce(public.pro_chat_ts(messages), now()) as ts
                        from chats where id=$1 and coalesce(messages->>'__hidden','false') <> 'true'
                          and coalesce(public.pro_chat_ts(messages), now()) <= (select coalesce(public.pro_chat_ts(messages), now()) from chats where uuid=$2)
                        order by coalesce(public.pro_chat_ts(messages), now()) desc limit $3`, [roomId, uuid, R.burstLines + 5])
  const out = []
  for (const r of rows) {
    if (r.role !== 'user' || r.uid !== senderId || (r.kind && r.kind !== 'text')) break
    out.unshift({ text: r.content, at: r.ts })
    if (out.length >= R.burstLines) break
  }
  return out
}

// deps (tests): {skill, chat, material: {noteRow, rowOf}, decide, now}
export async function handle({ uuid, roomId, senderId }, deps = {}) {
  const t0 = Date.now()
  const sk = deps.skill || await awaySkill()
  const R = sk.rules
  const Ms = await M()
  const [room] = await q('select id, participants, context from chat_rooms where id=$1 and tenant_id=$2', [roomId, T()])
  if (!room) return skip('no-room', uuid)
  const { humans } = Ms.split(room.participants)
  const kind = room.context?.pgpt?.kind || (humans.length > 2 ? 'group' : 'direct')
  if (kind !== 'direct' || humans.length !== 2) return skip('not-direct', uuid)
  const asker = humans.find((h) => String(h.id) === senderId)
  const ownerP = humans.find((h) => String(h.id) !== senderId)
  if (!asker || !ownerP) return skip('not-in-room', uuid)
  const ownerId = String(ownerP.id)
  // the message as stored: a person's plain words (not a file, a mention, 「@AI」, an AI request — not hidden)
  const [row] = await q('select uuid, messages, coalesce(public.pro_chat_ts(messages), now()) as ts from chats where uuid=$1 and id=$2', [uuid, roomId])
  const m = row?.messages || {}
  if (!row || m.role !== 'user' || String(m.userId) !== senderId || m.pgpt?.ai || (m.pgpt?.kind && m.pgpt.kind !== 'text') || String(m.__hidden) === 'true' || !String(m.content || '').trim()) return skip('not-text', uuid)
  const mode = await modeRow(ownerId)
  if (!C.inWindow(mode, deps.now || Date.now())) return skip('not-away', uuid)
  // later lines: the asker's newer one is the one answered; the owner's own words after it — theirs
  const later = await q(`select messages->>'userId' as uid, messages->>'role' as role from chats where id=$1 and uuid <> $2
                          and coalesce(public.pro_chat_ts(messages), now()) > $3 and coalesce(messages->>'__hidden','false') <> 'true'`, [roomId, uuid, row.ts])
  if (later.some((r) => r.role === 'user' && r.uid === senderId)) return skip('newer', uuid)
  if (later.some((r) => r.role === 'user' && r.uid === ownerId)) return skip('owner-replied', uuid)
  // an open request the AI sent to the asker here (lib/askTeammate.js): their words answer it — not a question for the owner
  const [asked] = await q(`select 1 from chats where id=$1 and messages->'pgpt'->>'kind'='askteam' and messages->'pgpt'->'ask'->>'member'=$2
                             and messages->'pgpt'->'ask'->>'state' = any($3::text[]) limit 1`, [roomId, senderId, ASK_OPEN])
  if (asked) return skip('ask-open', uuid)
  // both on the team now (the same company), the asker in one of the allowed projects at least
  const { isMember } = await import('../team/access.js')
  if (!(await isMember(senderId)) || !(await isMember(ownerId))) return skip('off-team', uuid)
  const shared = await MAT.sharedProjects(ownerId, senderId, mode.projects)
  if (!shared.length) return skip('not-member', uuid)
  // one server, one path: the record's unique key
  const [claim] = await q(`insert into pro_away_replies(tenant_id, owner_id, session, room_id, chat_uuid, asker_id, question) values ($1,$2,$3,$4,$5,$6,$7)
                           on conflict (tenant_id, chat_uuid) do nothing returning id`, [T(), ownerId, mode.session, roomId, uuid, senderId, String(m.content).slice(0, R.questionChars)])
  if (!claim) return skip('taken', uuid)
  try {
    return await work({ id: claim.id, uuid, roomId, senderId, ownerId, ownerP, mode, shared, sk, R, t0, deps })
  } catch (e) {
    await q(`update pro_away_replies set state='failed', why='error', done_at=now(), ms=$2 where id=$1 and state='pending'`, [claim.id, Date.now() - t0]).catch(() => {})
    throw e
  }
}

const STATE = { answer: 'answered', partial: 'partial', handoff: 'handoff', none: 'none' }
async function finish(id, { state, posted = false, reply = null, replyId = null, judge = null, used = [], why = null, policy = null, ms }) {
  await q(`update pro_away_replies set state=$2, posted=$3, reply=$4, reply_uuid=$5, judge=$6, used=$7, why=$8, policy_decision=$9, ms=$10, done_at=now() where id=$1`,
    [id, state, posted, reply, replyId, judge, JSON.stringify(used), why, policy, ms])
}
// the ledger's line gets what came of it — never the words
async function ledger(pid, result, posted) {
  if (!pid) return
  await q('update pro_policy_decisions set status=$2, result=$3 where id=$1', [pid, posted ? 'executed' : 'decided', result]).catch((e) => console.warn('[away] ledger', e.message))
}
async function status(roomId, uuid, R, owner, on) {
  const Ms = await M()
  for (const p of await Ms.membersOf(roomId)) {
    const t = C.textOf(R, await langOf(p.id))
    emit(p.id, 'team', { type: 'ai-status', threadId: roomId, messageId: uuid, text: on ? C.fill(t.checking, { owner }) : null })
  }
}

async function work({ id, uuid, roomId, senderId, ownerId, ownerP, mode, shared, sk, R, t0, deps }) {
  const lang = await langOf(senderId)
  const owner = await nameOf(ownerId, ownerP.username || ownerP.name)
  // the reply is in the asker's language; the model calls are the owner's (their agent — lib/usage.js)
  return withLang(lang, () => withUsage({ userId: ownerId, ...jobOf('away_reply') }, async () => {
    const t = C.textOf(R, lang)
    // the company's policy: its allow policy must match (on), nothing may refuse — a ledger line either way, none of the words in it
    let pd = null
    try {
      pd = await (deps.decide || (await import('../policy/pdp.js')).decide)({ userId: ownerId, ref: `away:${id}`,
        action: { kind: C.ACTION, subject: L(`${owner}님 대신 답 · 1:1`, `Away reply for ${owner} · one-to-one`), facts: { direct: true, sameCompany: true, projectMember: true, projects: shared.length } } })
    } catch (e) { console.warn('[away] policy', e.message) }
    const allowed = !!pd && ['allow', 'allow_audit'].includes(pd.decision) && (pd.matched || []).some((x) => x.id === C.POLICY.allow)
    if (!allowed) {
      await finish(id, { state: 'blocked', why: pd ? 'policy' : 'policy_error', policy: pd?.id || null, ms: Date.now() - t0 })
      await ledger(pd?.id, { decision: 'blocked', handoff: false, posted: false, why: pd ? 'policy' : 'policy_error' }, false)
      return skip(pd ? 'policy' : 'policy-error', uuid)
    }
    // the hour's limits: this owner, this asker, this company (the records — the same on every server)
    const [lim] = await q(`select count(*) filter (where owner_id=$2)::int as owner, count(*) filter (where asker_id=$3)::int as asker, count(*)::int as company
                           from pro_away_replies where tenant_id=$1 and id <> $4 and state not in ('blocked') and created_at > now() - interval '1 hour'`, [T(), ownerId, senderId, id])
    const over = lim.owner >= R.perOwnerHour || lim.asker >= R.perAskerHour || lim.company >= R.perCompanyHour
    await status(roomId, uuid, R, owner, true)
    let r
    try {
      if (over) r = { final: 'handoff', why: 'limit', reply: C.handoffText(t, owner), used: [], judge: null }
      else {
        const question = C.questionOf(await burstLines(roomId, senderId, uuid, R), R)
        const kept = C.keepMaterial(await MAT.materialFor(shared, mode.note, R, deps.material), new Set(shared.map((p) => p.id)), R)
        r = await answer({
          owner, allowTopics: mode.allow_topics, neverTopics: mode.never_topics, today: C.dayOf(Date.now(), TZ()), question, kept, rules: R, text: t, prompts: sk.prompts, source: sk.source === 'bundled' ? 'bundled' : 'company',
          calendar: await DC.readCalendarSafe(),
          relation: L(`같은 회사 팀원 · 함께 있는 허락 프로젝트: ${shared.map((p) => p.title).join(', ')}`, `A teammate in the same company · allowed projects they are in: ${shared.map((p) => p.title).join(', ')}`),
          noteLabel: L('자리 비움 메모', 'Away note'), deadline: t0 + R.timeoutMs,
          chat: deps.chat || (async (a) => (await import('../llm.js')).chat(a)), model: config.llm.fastModel,
        })
      }
      // a handoff to the same person a little while ago: recorded, not said again
      let quiet = false
      if (r.final === 'handoff') {
        ;[quiet] = await q(`select 1 from pro_away_replies where tenant_id=$1 and room_id=$2 and asker_id=$3 and state='handoff' and posted and id <> $4
                             and created_at > now() - make_interval(mins => $5) limit 1`, [T(), roomId, senderId, id, R.handoffQuietMinutes])
      }
      let posted = null
      if (r.final !== 'none' && !quiet) {
        posted = await (await M()).postAgent(roomId, { content: r.reply, pgpt: { kind: 'away', by: ownerId, byName: C.fill(t.agent, { owner }), artifacts: [],
          away: { id, decision: r.final, question: uuid } } })
      }
      const ms = Date.now() - t0
      await finish(id, { state: STATE[r.final], posted: !!posted, reply: posted ? r.reply : r.final === 'none' ? null : r.reply, replyId: posted?.uuid || null,
        judge: r.judge ? { ...r.judge, model: config.llm.fastModel, judgeMs: r.judgeMs, composeMs: r.composeMs } : null, used: r.used || [], why: quiet ? `${r.why || 'handoff'}:quiet` : r.why, policy: pd.id, ms })
      await ledger(pd.id, { decision: r.final, used: r.used || [], handoff: r.final === 'handoff', posted: !!posted, why: r.why || null }, !!posted)
      console.log(`[away] ${r.final}${r.why ? ` (${r.why})` : ''}${quiet ? ' · quiet' : ''} · ${(r.used || []).length} fragment(s) · ${ms} ms`)
      return { state: STATE[r.final], id, posted: !!posted, why: r.why || null }
    } finally { await status(roomId, uuid, R, owner, false).catch(() => {}) }
  }))
}
