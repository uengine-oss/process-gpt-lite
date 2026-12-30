// What a running CLI waits for from its person (change local-agent-no-stall — 2026-12-29: a step's run said 「로컬 에이전트 실행 중」 for hours
// while its Claude Code stood at a question): relay.js says so per session (S.need — a question the CLI told about, or a screen it stops at),
// and here it becomes
//   · the card's words and its pill (needView — steps.js · chat.js cardOf · stateText): what it waits for instead of 「실행 중」
//   · one notice to the person whose computer it is (notify — the bell, Home and the phone's push all read the same `notifications` rows),
//     when nobody has answered for a while (relay.js needNotifyMs); checked off when the wait is over (settle)
// Nobody else is notified: only the CLI's owner can answer. The notice names the step and what kind of answer, not the command or the
// screen's words (a phone shows it on its lock screen).
import { config } from '../../config.js'
import { q } from '../supa.js'
import { emit } from '../bus.js'
import { L, langOf, withLang } from '../lang.js'
import { josa } from '../josa.js'
import * as A from './agents.js'
import * as J from './jobs.js'
import * as R from './relay.js'

const T = () => config.tenantId
export const TYPE = 'local_wait'
const LABEL = (a) => L(A.LABEL, A.LABEL_EN)[a] || a
const TOOL = () => ({ Bash: L('명령 실행', 'run a command'), Write: L('파일 쓰기', 'write a file'), Edit: L('파일 고치기', 'edit a file'), MultiEdit: L('파일 고치기', 'edit a file'),
  WebFetch: L('웹 읽기', 'read a web page'), WebSearch: L('웹 검색', 'search the web') })
const cut = (s, n) => { const t = String(s || '').replace(/\s+/g, ' ').trim(); return t.length > n ? `${t.slice(0, n - 1)}…` : t }

// → {kind: 'permission' | 'question' | 'screen', text} for the card (text: what it waits for, one line) — null when it waits for nothing
export function needView(need) {
  if (!need) return null
  if (need.kind === 'ask' && need.ask?.kind === 'permission') {
    const what = TOOL()[need.ask.tool] || cut(need.ask.tool, 60)
    return { kind: 'permission', text: L(`${what}${josa(what, '을', '를')} 허락할까요?${need.ask.brief ? ` ${cut(need.ask.brief, 100)}` : ''}`, `Allow it to ${what}?${need.ask.brief ? ` ${cut(need.ask.brief, 100)}` : ''}`) }
  }
  if (need.kind === 'ask') return { kind: 'question', text: cut(need.ask?.questions?.[0]?.question, 160) || L('골라야 할 것이 있어요', 'There is something to choose') }
  return { kind: 'screen', text: cut(need.explain, 160) || L('터미널 화면을 보고 답해 주세요', 'Look at its terminal and answer') }
}
export const needOf = (job) => (job?.state === 'running' ? R.find(T(), job.kind === 'chat' ? 'chat' : 'step', job.id)?.need || null : null)
export const needText = (agent, v) => { const a = LABEL(agent); return L(`${a}${josa(a)} 답을 기다려요 — ${v.text}`, `${a} is waiting for an answer — ${v.text}`) }

const SHORT = () => ({ permission: L('허락할지 정해 주세요', 'It asks for your permission'), question: L('질문이 있어요', 'It has a question'), screen: L('터미널 화면을 보고 답해 주세요', 'Look at its terminal and answer') })
// the notice names its run at the end of where it opens (?run=<job>): two runs of one instance, or of one project, each have their own
const RUN = /[?&]run=([0-9a-f-]{36})$/i
export const runUrl = (url, id) => `${url}${String(url).includes('?') ? '&' : '?'}run=${id}`
/** the notice for the run's person: once while it waits (a server that came back finds the one it left) → the row's id or null */
export async function notify(job, need, url) {
  const u = String(job.user_id)
  url = runUrl(url, job.id)
  const [had] = await q(`select id from notifications where tenant_id=$1 and user_id=$2 and type=$3 and url=$4 and not coalesce(is_checked,false) limit 1`, [T(), u, TYPE, url])
  if (had) return had.id
  const { notifyUser } = await import('../notify.js')
  return withLang(await langOf(u).catch(() => 'ko'), () => {
    const a = LABEL(job.agent)
    const what = job.activity_name || job.chat?.title || ''
    return notifyUser(u, { type: TYPE, title: L(`${a}${josa(a)} 답을 기다려요`, `${a} is waiting for your answer`), text: [what && L(`「${cut(what, 60)}」`, `“${cut(what, 60)}”`), SHORT()[needView(need).kind]].filter(Boolean).join(' · '), url })
  })
}
/** the wait is over: its notice checked off */
export async function settle(job) {
  const rows = await q(`update notifications set is_checked=true where tenant_id=$1 and user_id=$2 and type=$3 and right(url, 40)=$4 and not coalesce(is_checked,false) returning id`, [T(), String(job.user_id), TYPE, `run=${job.id}`])
  if (rows.length) emit(String(job.user_id), 'notifications', {})
  return rows.length
}
/** Home's list (notify.js listFor): does that run still wait? A run that ended does not, nor one whose terminal is here and waits for nothing — its
 *  notice goes (a wait that ended while the server was off is told by nobody). A terminal that came back a moment ago (its screen not read
 *  yet) keeps it, and so does one this server does not have: another server may have it, or its PC is off — it goes when the run ends. */
const SETTLING_MS = 120_000
export async function stillWaiting(url, { now = Date.now() } = {}) {
  const id = RUN.exec(String(url || ''))?.[1]
  const job = id ? await J.byId(id) : null
  if (!job || job.state !== 'running') return false
  const S = R.find(T(), job.kind === 'chat' ? 'chat' : 'step', job.id)
  return S ? !!S.need || now - S.openedAt < SETTLING_MS : true
}
/** a kind's hooks for relay.js: byId(ref) → the job · note(job, what) → its card said again · urlOf(job) → where its card is */
export const hooks = ({ byId, note, urlOf }) => ({
  needs: async (S, need) => {
    const job = await byId(S.ref)
    if (!job) return
    if (!need) await settle(job).catch((e) => console.warn('[local-agents] notice', e.message))
    if (job.state === 'running') await note(job, 'needs')
  },
  needNotify: async (S, need) => {
    const job = await byId(S.ref)
    if (job && ['offered', 'running'].includes(job.state)) await notify(job, need, await urlOf(job))
    // (answered while the row was written: checked off at once)
    if (job && S.need?.id !== need.id && !S.need) await settle(job)
  },
})
