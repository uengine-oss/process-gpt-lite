// 예약마다 로그인 동의 (spec openspec/specs/scheduled-login-consent, design openspec/changes/scheduled-login-consent/design.md). 2026-12-09:
// a schedule 「매월 1일 … NotebookLM 에서 2개월 넘은 노트를 … 백업한 뒤 삭제」 ran in a browser with no sign-in and saw only the service's intro
// page — 「왜 로그인이 자동으로 안되나. 나의 vault 에 이미 로그인 정보가 다 들어있을텐데」 → the person chose 「예약마다 동의」.
//
// One consent per schedule, on the schedule's own row (pro_schedules.state.login — beside its alarm and channels): its sites, their sign-in
// hosts, its status (asked · granted · declined · revoked · void; expired = granted past `until`), the fingerprint of the schedule's work it was
// given for, and the company policy its card showed (guard 'ask' — the 「내 계정으로 하는 작업」 guardrail set to 묻기: the card is that
// question's answer, and every grant leaves a line in the decision ledger — user decision 2026-12-09 (다)). Every change is a conditional
// update on the consent's id and status, so two answers (two devices, two servers) leave one. Deleting the schedule deletes it with the row.
//   afterSchedule — right after a schedule is made (lib/agent.js schedule_task): the sites its words name (the agent browser's own site reading),
//                   then whether its work is the person's own account's (a model — the skill schedule-login), then the outer cap → the card
//   answer · grant · revoke · list — the card, Settings › 예약된 작업 (routes/scheduleLogins.js); the owner only, this company only
//   consentFor    — a scheduled run's browser task (lib/agentBrowser.js startTask): may it work as the person on this task's site? → {use} or {why}
//   planOf        — the schedule's sites as a plan (a 「지금 실행」 the person typed in chat — attended, confined to those sites), and its work
//   allowLines · rememberAllow · revokeAllow — the consent's remembered approvals (「다음부터 묻지 않기」 on a removal's card — lib/browser.js
//                   effectGate; 2026-12-10 D-1210-01): kept on the consent itself, so a new consent (re-granted, the work changed, expired) has none
//   askLater      — a schedule with no consent at all (made before consents existed): its next run asks once, as a new schedule does
// Never by words: the sites are the model's reading, the account question the judge's; hosts and fingerprints are structure.
import crypto from 'node:crypto'
import { q } from './supa.js'
import { L } from './lang.js'
import { config } from '../config.js'
import { addMessage, updateMessage } from './store.js'
import { emit } from './bus.js'
import { judge as askJudge, judgeAvailable } from './judge.js'
import { skillPack } from './skillPack.js'
import { browserSkills } from './browserSkills.js'
import { fromSkill } from './modelTrace.js'

export const SKILL = 'schedule-login'
export const DEFAULTS = { accountMin: 0.6, timeoutMs: 8000, textChars: 600 }
const int = (v, d, lo, hi) => { const n = Math.round(Number(v)); return Number.isFinite(n) && n >= lo ? Math.min(n, hi) : d }

// ---- settings (server/.env.example · install/README.md) ----
// PRO_SCHEDULE_LOGINS: consent (default) — asked per schedule and used; off — this server's scheduled runs never sign in (every company here)
export const mode = () => (String(process.env.PRO_SCHEDULE_LOGINS || '').trim().toLowerCase() === 'off' ? 'off' : 'consent')
export const maxDays = () => int(process.env.PRO_SCHEDULE_LOGIN_MAX_DAYS, 365, 1, 3650)
export const days = () => Math.min(int(process.env.PRO_SCHEDULE_LOGIN_DAYS, 90, 1, 3650), maxDays())
export const approvalHours = () => int(process.env.PRO_SCHEDULE_APPROVAL_HOURS, 12, 1, 72)
export const approvalMs = () => approvalHours() * 3_600_000

// the fixed reasons a scheduled run's task only reads (its card's readOnlyWhy, the agent's read_only_why — spec agent-browser)
export const WHY = {
  none: 'a scheduled run with no consent to sign in',
  expired: 'a scheduled run whose consent expired',
  changed: 'a scheduled run whose consent no longer matches the schedule',
  policy: 'a scheduled run whose consent was given before the company asked for it',
  offSite: 'the consent of this schedule does not cover this site',
  off: 'this server does not let scheduled runs sign in',
  guarded: "the company's guardrail does not let a task the agent started work as the person (their signed-in browser)",
}

// ---- the consent ----
const sorted = (v) => (Array.isArray(v) ? v.map(sorted) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, sorted(v[k])])) : v)
// the schedule's work, as it was when the consent was given: its words, its skill, its inputs, its process
export function fingerprint(s) {
  const work = { prompt: String(s?.prompt || ''), skill: s?.skill || null, process: s?.process_id || null, params: sorted(s?.params || {}) }
  return crypto.createHash('sha256').update(JSON.stringify(work)).digest('hex').slice(0, 16)
}
export const loginOf = (s) => (s?.state?.login && typeof s.state.login === 'object' ? s.state.login : null)
// the schedule's work as its card shows it (the intent question's 「the schedule's work」 — lib/browser.js by_schedule): its words, or the person's
// own words a skill schedule keeps with its inputs
export const workOf = (s) => String(s?.prompt || s?.params?.request || '').replace(/\s+/g, ' ').trim().slice(0, 600)
// the remembered approvals a consent keeps (the newest ALLOW_KEEP)
export const ALLOW_KEEP = 6
// → none · asked · granted · expired · declined · revoked · void
export function statusOf(login, now = Date.now()) {
  if (!login?.status) return 'none'
  if (login.status === 'granted' && login.until && Date.parse(login.until) <= now) return 'expired'
  return login.status
}
const untilFrom = (now = Date.now()) => new Date(now + days() * 86_400_000).toISOString()

// The outer cap at these sites: this server's switch, then the company's 「내 계정으로 하는 작업」 guardrail there (the strictest of them).
// → { capped: 'off' | 'guarded' | null, guard: 'auto' | 'audit' | 'ask' | 'deny' }
// deps (tests): guardOf — lib/agentBrowser.js asPersonMode
export async function capOf(sites = [], { guardOf = null } = {}) {
  if (mode() === 'off') return { capped: 'off', guard: 'auto' }
  const of = guardOf || (await import('./agentBrowser.js')).asPersonMode
  const guard = await Promise.resolve(of(sites)).catch(() => 'ask')
  return { capped: guard === 'deny' ? 'guarded' : null, guard }
}

// The sites a schedule's words name — the agent browser's own reading of a person's words (lib/agentBrowser.js namedSites: the hosts and the
// browser skills it picked), from the person's words when it was made, its name and its work. → { sites, labels, skills, signIns, unread }
// deps (tests): sitesOf — namedSites; skillsOf — browserSkills
export async function readSites({ s, text = '' }, { sitesOf = null, skillsOf = browserSkills } = {}) {
  const words = [text, s?.params?.request, s?.name, s?.prompt].map((x) => String(x || '').trim()).filter(Boolean)
  const said = [...new Set(words)].join('\n').slice(0, 1500)
  let unread = false
  const read = sitesOf || (await import('./agentBrowser.js')).namedSites
  const hosts = said ? await Promise.resolve(read(said, { unread: () => { unread = true } })).catch(() => { unread = true; return [] }) : []
  const all = skillsOf() || []
  const bare = (h) => String(h || '').toLowerCase().replace(/^www\./, '').replace(/\.$/, '')
  const signInHosts = new Set(all.flatMap((k) => String(k.signIn || '').split(/[\s,]+/).map(bare).filter(Boolean)))
  // (a host that is some skill's sign-in page — accounts.google.com — is not a site the schedule works on: it is where it signs in)
  const sites = [...new Set((hosts || []).map(bare).filter((h) => h && !signInHosts.has(h)))].slice(0, 8)
  const skills = all.filter((k) => (k.hosts || []).some((h) => sites.includes(bare(h))))
  const signIns = [...new Set(skills.flatMap((k) => String(k.signIn || '').split(/[\s,]+/).map(bare).filter(Boolean)))]
  const labels = sites.map((h) => skills.find((k) => (k.hosts || []).map(bare).includes(h))?.label || h)
  return { sites, labels, skills: skills.map((k) => k.name), signIns, unread }
}

// ---- 「is this the person's own account's work?」 — the skill schedule-login (a company's own copy wins — lib/skillPack.js) ----
const clip = (v, n) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, n)
export async function loginSkill() {
  const s = await skillPack(SKILL)
  return { ...s, rules: { ...DEFAULTS, ...s.rules } }
}
export function judgeInput({ text, name, prompt, sites = [], labels = [] }, pack) {
  const P = pack.prompts || {}
  const n = pack.rules?.textChars || DEFAULTS.textChars
  const where = sites.map((h, i) => (labels[i] && labels[i] !== h ? `${labels[i]} (${h})` : h)).join(', ')
  const state = [P.judge || '', '---', `사람이 한 말: «${clip(text, n)}»`, `예약 이름: «${clip(name, 120)}»`, `예약이 할 일: «${clip(prompt, n)}»`, `일할 사이트: ${where || '-'}`].join('\n')
  return { state, question: clip(P.question || '', 300), options: ['account', 'public'].map((key) => ({ key, label: clip(P[`option-${key}`] || key, 400) })) }
}
// → { need, p, via } — no judgment (no judge, an error) → no card (the person can still grant it in Settings)
export async function decideNeed({ text = '', name = '', prompt = '', sites = [], labels = [] } = {}, { judgeFn = askJudge, available = judgeAvailable, pack = null } = {}) {
  try {
    if (!available()) return { need: false, p: 0, via: 'none' }
    const skill = pack || await loginSkill()
    const rules = { ...DEFAULTS, ...skill.rules }
    const j = await judgeFn({ ...judgeInput({ text, name, prompt, sites, labels }, skill), timeoutMs: rules.timeoutMs, prompt: fromSkill(skill, 'judge') })
    const p = Number(j?.probabilities?.account) || 0
    return { need: p >= rules.accountMin, p, via: j?.via || 'judge' }
  } catch (e) {
    console.warn('[schedule-login] judge', String(e.message || e).slice(0, 80))
    return { need: false, p: 0, via: 'error' }
  }
}

// ---- the card ----
const where = (login) => (login.labels || login.sites || []).map((l, i) => (l && l !== login.sites?.[i] ? `${l}(${login.sites[i]})` : login.sites?.[i] || l)).join(' · ')
const dateText = (iso) => (iso ? new Date(iso).toLocaleDateString(L('ko-KR', 'en-US'), { timeZone: 'Asia/Seoul', year: 'numeric', month: 'long', day: 'numeric' }) : '')
export const scopeText = () => L('읽기 · 내려받기 · 내 작업 공간에 저장은 저절로, 지우기는 이 예약의 할 일이 시키거나 한 번 승인하면 저절로, 보내기 · 게시 · 결제는 그때마다 승인 카드로 물어요',
  'Reading, downloading and saving in your own workspace go on by themselves; deleting goes on when this schedule\'s work asks for it or once you approved it; sending, publishing and paying ask on an approval card each time')
export const policyText = () => L('회사 정책: 내 계정으로 하는 작업은 먼저 묻기 — 이 허락이 그 물음의 답이 되고, 관리자가 볼 수 있는 기록이 남아요',
  "Company policy: working as you asks first — this permission answers that question, and a line admins can see is kept")
export function cardText(s, login, { again = '' } = {}) {
  const lead = again === 'expired' ? L('허락한 기간이 끝났어요. ', 'The permission has ended. ')
    : again === 'changed' ? L('예약의 할 일이 바뀌어 다시 여쭤요. ', 'The schedule\'s work changed, so I ask again. ')
      : again === 'policy' ? L('회사가 내 계정으로 하는 작업을 먼저 묻게 바꾸어 다시 여쭤요. ', 'The company now asks before working as you, so I ask again. ') : ''
  return L(`${lead}「${s.name}」 예약은 내 계정으로 ${where(login)}에 로그인해야 해요. 예약 실행 때 로그인해도 될까요?`,
    `${lead}The schedule "${s.name}" needs to sign in to ${where(login)} as you. May its runs sign in?`)
}
const cardContent = (s, login, again = '') => ({ icon: 'key', text: cardText(s, login, { again }), scheduleId: s.id,
  loginAsk: { id: login.id, state: 'pending', sites: login.sites, labels: login.labels || [], days: days(), until: untilFrom(), scope: scopeText(), ...(login.work ? { work: login.work } : {}), ...(login.guard === 'ask' ? { guard: 'ask', policy: policyText() } : {}) } })
// a line instead of the card: this server's switch or the company's guardrail keeps scheduled runs from signing in
export const cappedText = (capped) => (capped === 'off'
  ? L('이 서버의 설정으로 예약 실행은 내 계정으로 로그인하지 않아요. 공개 페이지만 읽어요. 내 계정이 필요한 일은 채팅에서 직접 맡겨 주세요(지켜보는 작업이라 로그인해요).',
    "This server's settings keep scheduled runs from signing in as you: they only read public pages. Ask in the chat for work that needs your account (you are there, so it signs in).")
  : L('회사 가드레일 「내 계정(로그인한 브라우저)으로 하는 작업」이 막아 두어, 예약 실행은 내 계정으로 로그인하지 않아요. 공개 페이지만 읽어요.',
    "The company's guardrail 「working as you (your signed-in browser)」 is set to block, so scheduled runs do not sign in as you: they only read public pages."))

// ---- the row ----
const T = () => config.tenantId
// the schedule of this person in this company (an older one with no company is the person's own — sql/022)
export async function ownSchedule(userId, scheduleId, { query = q } = {}) {
  const [s] = await query(`select * from pro_schedules where id::text=$1 and user_id::text=$2 and coalesce(tenant_id, $3)=$3`, [String(scheduleId), String(userId), String(T())])
  return s || null
}
// next in place of what was there: from {id, status} (null — no consent yet). → the row, or null when it moved meanwhile
export async function swap(userId, scheduleId, next, from = null, { query = q } = {}) {
  const [s] = await query(`update pro_schedules set state = jsonb_set(coalesce(state,'{}'::jsonb), '{login}', $3::jsonb)
    where id::text=$1 and user_id::text=$2 and coalesce(state->'login'->>'id','') = $4 and coalesce(state->'login'->>'status','') = $5 returning *`,
  [String(scheduleId), String(userId), JSON.stringify(next), from?.id || '', from?.status || ''])
  if (s) emit(String(userId), 'mission', { scheduleId: s.id, login: true })
  return s || null
}
const newLogin = (s, read, { status, guard = '', threadId = null }) => ({ id: crypto.randomUUID(), status, sites: read.sites, labels: read.labels || [], skills: read.skills || [],
  signIns: read.signIns || [], fp: fingerprint(s), work: workOf(s), ...(guard ? { guard } : {}), askedAt: new Date().toISOString(), ...(threadId ? { threadId: String(threadId) } : {}) })
const fail = (status, code, message) => Object.assign(new Error(message), { status, code })

// the decision ledger's line for a grant (spec 「설치 설정과 회사 가드레일이 바깥 상한이다」): 묻기 — the person answered the company's question
// (require_approval · approved by them), 기록 — an ordinary 「기록」 line. Never stands in the way
async function ledger(userId, s, login, guard, { audit = null } = {}) {
  if (guard !== 'ask' && guard !== 'audit') return null
  const rec = audit || (await import('./browserApprovals.js')).recordAudit
  return rec({ userId: String(userId), cls: 'account', host: (login.sites || []).join(' · '), what: L(`예약 「${s.name}」의 내 계정 로그인 허락`, `permission for the schedule "${s.name}" to sign in as the person`),
    ...(guard === 'ask' ? { decision: 'require_approval', status: 'approved', approvedBy: String(userId) } : {}) }).catch(() => null)
}

// Right after a plain prompt or skill schedule is made (lib/agent.js schedule_task — not awaited; a process's schedule and a company timer
// never ask). deps (tests): read — readSites; decide — decideNeed; cap — capOf; add — addMessage
// aside: the conversation the card goes to is the schedule's own in the main chat (askLater — lib/ownConversations.js aside)
export async function afterSchedule({ userId, threadId, s, text = '', aside = null }, { read = readSites, decide = decideNeed, cap = capOf, add = addMessage, update = updateMessage } = {}) {
  if (!s?.id || s.process_id || s.params?.onto_event) return { asked: false, why: 'not a schedule that works as the person' }
  const r = await read({ s, text })
  if (!r.sites.length) { console.log(`[schedule-login] ${String(s.id).slice(0, 8)}: no site in its words${r.unread ? ' (no reading came)' : ''}`); return { asked: false, why: 'no site', unread: !!r.unread } }
  const d = await decide({ text, name: s.name, prompt: s.prompt, sites: r.sites, labels: r.labels })
  if (!d.need) { console.log(`[schedule-login] ${String(s.id).slice(0, 8)}: not asked — ${d.via === 'judge' || d.via === 'fake' ? `public (${d.p.toFixed(2)})` : `no judgment (${d.via})`}`); return { asked: false, why: 'not needed', via: d.via } }
  const c = await cap(r.sites)
  if (c.capped) {
    await add(userId, threadId, 'agent', 'chip', { icon: 'key', text: cappedText(c.capped), scheduleId: s.id, loginCapped: c.capped, ...(aside || {}) })
    return { asked: false, why: c.capped }
  }
  const login = newLogin(s, r, { status: 'asked', guard: c.guard === 'ask' ? 'ask' : '', threadId })
  if (!(await swap(userId, s.id, login, null))) return { asked: false, why: 'it has a consent already' }
  const m = await add(userId, threadId, 'agent', 'chip', { ...cardContent(s, login), ...(aside || {}) })
  if (m?.id) await swap(userId, s.id, { ...login, cardId: m.id }, { id: login.id, status: 'asked' }).catch(() => null)
  return { asked: true, login, card: m }
}

// a card (or the settings row) shows what became of it
async function markCard(userId, login, patch) {
  if (!login?.cardId) return
  const [m] = await q('select content from pro_messages where id=$1', [login.cardId]).catch(() => [])
  if (m?.content?.loginAsk) await updateMessage(String(userId), login.cardId, { loginAsk: { ...m.content.loginAsk, ...patch } }).catch(() => {})
}

// The person's answer on the card (POST /api/schedules/:id/login {consentId, answer}). → the consent. 404 (not theirs here), 409 answered,
// 409 capped. deps (tests): cap — capOf; audit — recordAudit
export async function answer(user, scheduleId, { consentId = '', answer: a = '' } = {}, { cap = capOf, audit = null } = {}) {
  if (!['grant', 'decline'].includes(a)) throw fail(400, 'bad_answer', 'answer must be grant or decline')
  const s = await ownSchedule(user.id, scheduleId)
  if (!s) throw fail(404, 'not_found', 'no such schedule')
  if (!consentId) return grant(user, scheduleId, { cap, audit })
  const login = loginOf(s)
  if (!login || login.id !== consentId || login.status !== 'asked') throw Object.assign(fail(409, 'answered', L('이미 답한 카드예요.', 'This card was answered already.')), { login: login ? publicOf(s, login) : null })
  if (a === 'decline') {
    const next = { ...login, status: 'declined', answeredAt: new Date().toISOString() }
    if (!(await swap(user.id, s.id, next, { id: login.id, status: 'asked' }))) throw fail(409, 'answered', L('이미 답한 카드예요.', 'This card was answered already.'))
    await markCard(user.id, login, { state: 'declined' })
    console.log(`[schedule-login] ${String(s.id).slice(0, 8)}: declined`)
    return publicOf(s, next)
  }
  const c = await cap(login.sites)
  if (c.capped) throw fail(409, 'capped', cappedText(c.capped))
  const next = { ...login, status: 'granted', answeredAt: new Date().toISOString(), until: untilFrom(), ...(c.guard === 'ask' ? { guard: 'ask' } : {}) }
  if (!(await swap(user.id, s.id, next, { id: login.id, status: 'asked' }))) throw fail(409, 'answered', L('이미 답한 카드예요.', 'This card was answered already.'))
  await ledger(user.id, s, next, c.guard, { audit })
  await markCard(user.id, login, { state: 'granted', until: next.until })
  console.log(`[schedule-login] ${String(s.id).slice(0, 8)}: granted until ${next.until.slice(0, 10)}${c.guard !== 'auto' ? ` (guardrail ${c.guard})` : ''}`)
  return publicOf(s, next)
}

// 「내 계정 로그인 허락하기」 in Settings — the same as the card's 「허락」: the sites its reading gives (or the consent's own), the company's
// policy read again here (never what the screen sent), the ledger's line. deps (tests): read · cap · audit
export async function grant(user, scheduleId, { read = readSites, cap = capOf, audit = null } = {}) {
  const s = await ownSchedule(user.id, scheduleId)
  if (!s) throw fail(404, 'not_found', 'no such schedule')
  if (s.process_id || s.params?.onto_event) throw fail(409, 'not_a_task', L('이 예약은 내 계정으로 일하지 않아요.', 'This schedule does not work as you.'))
  const login = loginOf(s)
  const st = statusOf(login)
  if (st === 'granted' && login.fp === fingerprint(s)) return publicOf(s, login)
  const r = login?.sites?.length && login.fp === fingerprint(s) ? login : await read({ s })
  if (!r.sites?.length) throw fail(422, 'no_sites', L('이 예약의 말에서 로그인할 사이트를 찾지 못했어요.', "Couldn't find a site to sign in to in this schedule's words."))
  const c = await cap(r.sites)
  if (c.capped) throw fail(409, 'capped', cappedText(c.capped))
  const next = { ...newLogin(s, r, { status: 'granted', guard: c.guard === 'ask' ? 'ask' : '', threadId: login?.threadId || null }), answeredAt: new Date().toISOString(), until: untilFrom(), via: 'settings' }
  if (!(await swap(user.id, s.id, next, login ? { id: login.id, status: login.status } : null))) throw fail(409, 'answered', L('그사이 바뀌었어요. 다시 열어 주세요.', 'It changed meanwhile. Open it again.'))
  if (login?.status === 'asked') await markCard(user.id, login, { state: 'granted', until: next.until })
  await ledger(user.id, s, next, c.guard, { audit })
  console.log(`[schedule-login] ${String(s.id).slice(0, 8)}: granted in Settings until ${next.until.slice(0, 10)}`)
  return publicOf(s, next)
}

// 거두기: the consent is not used again; a consented task of this schedule under way (or waiting on an approval card) stops — deps (tests): stop
export async function revoke(user, scheduleId, { stop = null } = {}) {
  const s = await ownSchedule(user.id, scheduleId)
  if (!s) throw fail(404, 'not_found', 'no such schedule')
  const login = loginOf(s)
  if (!login || !['granted', 'asked'].includes(login.status)) return publicOf(s, login)
  const next = { ...login, status: 'revoked', revokedAt: new Date().toISOString() }
  if (!(await swap(user.id, s.id, next, { id: login.id, status: login.status }))) throw fail(409, 'answered', L('그사이 바뀌었어요. 다시 열어 주세요.', 'It changed meanwhile. Open it again.'))
  if (login.status === 'asked') await markCard(user.id, login, { state: 'revoked' })
  const halt = stop || ((u, id) => import('./browser.js').then((B) => B.stopConsented(u, id)))
  const n = await Promise.resolve(halt(String(user.id), String(s.id))).catch(() => 0)
  console.log(`[schedule-login] ${String(s.id).slice(0, 8)}: revoked${n ? ` — ${n} task(s) stopped` : ''}`)
  return publicOf(s, next)
}

// what the screen gets for one schedule's consent
export function publicOf(s, login, { capped = null, guard = null } = {}) {
  const st = statusOf(login)
  return { scheduleId: s.id, name: s.name, status: st, ...(login ? { id: login.id, sites: login.sites || [], labels: login.labels || [], until: login.until || null, answeredAt: login.answeredAt || null,
    ...(login.guard ? { guard: login.guard } : {}), ...(login.via ? { via: login.via } : {}),
    ...(st === 'granted' && Array.isArray(login.allow) && login.allow.length ? { allow: login.allow.slice(-ALLOW_KEEP).reverse().map((x) => ({ site: x.site, line: x.line, at: x.at })) } : {}) } : { sites: [] }),
    work: (login && login.fp === fingerprint(s) && login.work) || workOf(s),
    ...(login && st !== 'none' && login.fp && login.fp !== fingerprint(s) ? { changed: true } : {}),
    scope: scopeText(), ...(capped ? { capped, cappedText: cappedText(capped) } : {}), ...(guard === 'ask' ? { policy: policyText() } : {}) }
}

// Settings › 예약된 작업: every schedule of mine in this company that works as me (not a process's), with its consent, what caps it now, and the
// policy line a grant would show
export async function list(user, { cap = capOf } = {}) {
  const rows = await q(`select * from pro_schedules where user_id::text=$1 and coalesce(tenant_id, $2)=$2 and process_id is null and not (coalesce(params,'{}'::jsonb) ? 'onto_event')
                        order by created_at desc`, [String(user.id), String(T())])
  const out = []
  for (const s of rows) {
    const login = loginOf(s)
    const c = await cap(login?.sites || []).catch(() => ({ capped: null, guard: 'auto' }))
    out.push(publicOf(s, login, { capped: c.capped, guard: c.guard }))
  }
  return out
}

// ---- a scheduled run's browser task ----
const bareHost = (h) => String(h || '').toLowerCase().replace(/^www\./, '').replace(/\.$/, '')
const hostOfUrl = (u) => { try { return bareHost(new URL(u).hostname) } catch { return '' } }
// the card again, once (expired · the work changed · the company now asks): in the conversation the schedule reports to. Not when it is
// asked already, nor over what the person chose (revoked · declined)
export async function reask(s, why, { add = addMessage } = {}) {
  const login = loginOf(s)
  if (!login || ['asked', 'revoked', 'declined'].includes(login.status)) return null
  const M = await import('./missions.js')
  const OC = await import('./ownConversations.js')
  const at = await M.reportTo(s).catch(() => null)
  if (!at?.threadId) return null
  const c = await capOf(login.sites).catch(() => ({ capped: null, guard: 'auto' }))
  if (c.capped) return null
  const next = { ...newLogin(s, login, { status: 'asked', guard: c.guard === 'ask' ? 'ask' : '', threadId: at.threadId }), again: why }
  if (!(await swap(s.user_id, s.id, next, { id: login.id, status: login.status }))) return null
  const m = await add(s.user_id, at.threadId, 'agent', 'chip', { ...cardContent(s, next, why), ...OC.aside(at.own) })
  if (m?.id) await swap(s.user_id, s.id, { ...next, cardId: m.id }, { id: next.id, status: 'asked' }).catch(() => null)
  console.log(`[schedule-login] ${String(s.id).slice(0, 8)}: asked again (${why})`)
  return next
}

// May this scheduled run's browser task work as the person — the schedule's consent, for the task's sites (its skill's hosts or its start
// address), within this server's switch and the company's guardrail. → { use: {consentId, scheduleId, name, sites, signIns, until,
// approvalMs, guard} } or { why } (a fixed reason — WHY). deps (tests): cap — capOf; again — reask; schedule — the row
export async function consentFor({ userId, scheduleId, sk = null, startUrl = '' }, { cap = capOf, again = reask, schedule = null } = {}) {
  if (mode() === 'off') return { why: WHY.off }
  const s = schedule || await ownSchedule(userId, scheduleId).catch(() => null)
  const login = loginOf(s)
  const st = statusOf(login)
  // (no consent at all — a schedule made before consents existed: its run reads, and it is asked once, in the background — askLater)
  if (s && !login) later(s)
  if (!s || !login || !['granted', 'expired'].includes(st)) return { why: WHY.none }
  if (st === 'expired') { await Promise.resolve(again(s, 'expired')).catch(() => null); return { why: WHY.expired } }
  if (login.fp !== fingerprint(s)) { await Promise.resolve(again(s, 'changed')).catch(() => null); return { why: WHY.changed } }
  const hosts = [...new Set([...(sk?.hosts || []).map(bareHost), hostOfUrl(startUrl)].filter(Boolean))]
  const sites = (login.sites || []).map(bareHost)
  if (!hosts.length || !hosts.some((h) => sites.includes(h))) return { why: WHY.offSite }
  const c = await cap(sites)
  if (c.capped === 'off') return { why: WHY.off }
  if (c.capped) return { why: WHY.guarded }
  if (c.guard === 'ask' && login.guard !== 'ask') { await Promise.resolve(again(s, 'policy')).catch(() => null); return { why: WHY.policy } }
  return { use: { consentId: login.id, scheduleId: String(s.id), name: s.name, sites, signIns: login.signIns || [], until: login.until, approvalMs: approvalMs(), guard: c.guard,
    // (the schedule's work as its card showed it — fixed by the fingerprint checked above; an older consent kept none: the work now, the same)
    work: login.work || workOf(s) } }
}

// ---- a schedule with no consent (made before consents existed — 2026-12-10: the NotebookLM backup-and-delete schedule only read) ----
// Its run asks once, in the background (the run does not wait): the same reading as a new schedule's (afterSchedule) — sites, whether it is the
// person's own account's work, the outer cap — and the card goes to the schedule's own conversation. Once for the same work: a mark with the
// work's fingerprint (state.loginChecked) is set first, in one statement, so two servers do not both ask; a reading that did not come takes the
// mark back (the next run tries again). deps (tests): after — afterSchedule; query
export async function askLater(s, { after = afterSchedule, query = q, at = null } = {}) {
  if (!s?.id || s.process_id || s.params?.onto_event || loginOf(s)) return { asked: false, why: 'not one to ask' }
  const fp = fingerprint(s)
  if (s.state?.loginChecked === fp) return { asked: false, why: 'asked for this work already' }
  const [mark] = await query(`update pro_schedules set state = jsonb_set(coalesce(state,'{}'::jsonb), '{loginChecked}', to_jsonb($2::text))
    where id::text=$1 and coalesce(state->>'loginChecked','') <> $2 and state->'login' is null returning id`, [String(s.id), fp])
  if (!mark) return { asked: false, why: 'another run asks' }
  const back = () => query(`update pro_schedules set state = state - 'loginChecked' where id::text=$1 and state->>'loginChecked' = $2`, [String(s.id), fp]).catch(() => null)
  try {
    const where = at || await (await import('./missions.js')).reportTo(s).catch(() => null)
    if (!where?.threadId) { await back(); return { asked: false, why: 'no conversation' } }
    const OC = await import('./ownConversations.js')
    const r = await after({ userId: s.user_id, threadId: where.threadId, s, aside: where.own ? OC.aside(where.own) : null })
    if (r.unread || r.via === 'error' || r.via === 'none') await back()
    console.log(`[schedule-login] ${String(s.id).slice(0, 8)}: no consent — ${r.asked ? 'asked on its next run' : `not asked (${r.why})`}`)
    return r
  } catch (e) { await back(); throw e }
}
const later = (s) => { askLater(s).catch((e) => console.warn('[schedule-login] ask later', String(e?.message || e).slice(0, 80))) }

// ---- the consent's remembered approvals (lib/browser.js effectGate — 2026-12-10 D-1210-01) ----
// ref: {consentId?, scheduleId} — a consented run's consent, or the schedule of a 「지금 실행」 the person typed (its consent when it can be used)
const usable = (s, login) => !!login && statusOf(login) === 'granted' && login.fp === fingerprint(s)
// → [{site, line, at}] of this host — only while that consent can be used (granted, not expired, the same work) and is the one asked for
export async function allowLines(userId, ref, host, { schedule = null } = {}) {
  const s = schedule || await ownSchedule(userId, ref?.scheduleId).catch(() => null)
  const login = loginOf(s)
  if (!usable(s, login) || (ref?.consentId && login.id !== ref.consentId)) return []
  const h = bareHost(host)
  return (Array.isArray(login.allow) ? login.allow : []).filter((x) => bareHost(x.site) === h).slice(-ALLOW_KEEP).reverse().map((x) => ({ site: h, line: x.line, at: x.at }))
}
// one line more on that consent (a conditional update on its id and status: a consent replaced meanwhile gets none). → whether it was kept
export async function rememberAllow(userId, ref, { site, line, at = new Date().toISOString(), by = '' } = {}, { query = q } = {}) {
  const s = await ownSchedule(userId, ref?.scheduleId, { query }).catch(() => null)
  const login = loginOf(s)
  if (!usable(s, login) || (ref?.consentId && login.id !== ref.consentId)) return false
  const allow = [...(Array.isArray(login.allow) ? login.allow : []), { site: bareHost(site), line: String(line || '').slice(0, 300), at, by: String(by || userId), cls: 'irreversible' }].slice(-ALLOW_KEEP)
  const [row] = await query(`update pro_schedules set state = jsonb_set(state, '{login,allow}', $3::jsonb) where id::text=$1 and user_id::text=$2 and state->'login'->>'id' = $4 and state->'login'->>'status' = 'granted' returning id`,
    [String(s.id), String(userId), JSON.stringify(allow), login.id])
  if (row) emit(String(userId), 'mission', { scheduleId: s.id, login: true })
  return !!row
}
// 「기억 거두기」 in Settings (POST /api/schedules/:id/login/allow/revoke): the consent stays, its remembered approvals go. → the consent
export async function revokeAllow(user, scheduleId) {
  const s = await ownSchedule(user.id, scheduleId)
  if (!s) throw fail(404, 'not_found', 'no such schedule')
  const login = loginOf(s)
  if (!login?.allow?.length) return publicOf(s, login)
  const [row] = await q(`update pro_schedules set state = state #- '{login,allow}' where id::text=$1 and user_id::text=$2 and state->'login'->>'id' = $3 returning *`, [String(s.id), String(user.id), login.id])
  if (!row) throw fail(409, 'answered', L('그사이 바뀌었어요. 다시 열어 주세요.', 'It changed meanwhile. Open it again.'))
  emit(String(user.id), 'mission', { scheduleId: s.id, login: true })
  console.log(`[schedule-login] ${String(s.id).slice(0, 8)}: remembered approvals withdrawn`)
  return publicOf(row, loginOf(row))
}

// The schedule's sites as a plan (lib/agentBrowser.js planSitesOf's shape — names · skills · sites · signIns): a 「지금 실행」 the person typed
// in chat works on them as the person's own, confined there. The consent's sites when it can be used, else what its words name now
export async function planOf(userId, scheduleId, { read = readSites, skillsOf = browserSkills } = {}) {
  const none = { names: [], skills: [], sites: [], signIns: [] }
  const s = await ownSchedule(userId, scheduleId).catch(() => null)
  if (!s) return none
  const login = loginOf(s)
  const r = statusOf(login) === 'granted' && login.fp === fingerprint(s) ? login : await read({ s })
  const all = skillsOf() || []
  const names = (r.skills || []).filter((n) => all.some((k) => k.name === n))
  return { names, skills: names.map((n) => all.find((k) => k.name === n)), sites: r.sites || [], signIns: r.signIns || [], work: workOf(s), scheduleId: String(s.id) }
}
