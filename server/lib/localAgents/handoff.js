// What only the person's own PC can tell (change my-pc-handoff — spec openspec/specs/local-agents 「내 PC 에서만 알 수 있는 일은 기본 에이전트가
// 그 사람의 PC 의 CLI 에 넘겨 답한다」). The 2026-12-09 answer the user pasted: 「제가 노트북에서 시리얼 넘버를 직접 읽어 올 수는 없어요 … 이 방에서
// 「내 PC」 에이전트(Claude Code·Codex)를 쓰고 계시니, 그 에이전트에게 위 명령을 실행해 달라고 하면 …」, and the next day 「내 pc 시리얼 넘버
// 확인했나?」. The 「기본」 turn's front router (lib/agent.js routeTurn) had no way to the PC: it delegated, and the server's agent had only the
// server's tools. Now the router has 「내 PC 에 맡기기」 (my_pc) when the person's desktop app reports a CLI, and the model decides — never
// words matched here. The work goes the way a message to 「내 PC」 goes (chat.js send — the queue, the person's own desktop only, the run
// card, the wait while the PC is off, the answer as a chat message), on the chat's hand-over session (key …#pc) in the person's own folder.
//   read      handed over at once — the CLI is told to change nothing and to read only the device's details and the paths the person named
//   change    installing, settings, writing or moving files: a card 「내 PC 에서 할까요?」 first (the delegated decision in the proposal)
//   delete    the person's own words asked for exactly it: at once (the user's 2026-12-10 rule); otherwise the card — the company's browser
//             guardrails are not the PC's (the user's choice 2026-12-10: the card and the CLI's own 「권한 확인」 guard the person's machine)
//   private   secret files (keys, tokens, .env, password or browser stores, hidden folders in the home folder): the card first, even to read
//   ask       the desktop's 「실행 전에 묻기」 is on: the card first, even to read (a run the person did not pick is not exempt)
// Secret values never reach the chat: the CLI is told so, and the server puts known key and token shapes out of sight in its answer and in the
// run's conversation (chat.js answer · relay.js — lib/folders/secrets.js maskShapes).
// The card (message kind 'pc_handoff') is answered once (a conditional update — any server, any device), by its person only, within a day.
import { q } from '../supa.js'
import { addMessage, emitToRoom } from '../store.js'
import { L, langOf, withLang } from '../lang.js'
import * as A from './agents.js'
import * as H from './hub.js'
import * as D from './devices.js'
import * as CH from './chat.js'
import { config } from '../../config.js'

const T = () => config.tenantId
export const EFFECTS = ['read', 'change', 'delete']
export const CARD_HOURS = 24
export const PENDING_MAX = 10
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const LABEL = (a) => L(A.LABEL, A.LABEL_EN)[a] || a
const err = (status, message, extra = {}) => Object.assign(new Error(message), { status, ...extra })
const clean = (t, n) => String(t ?? '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, ' ').trim().slice(0, n)
const oneLine = (t, n) => clean(t, n * 2).replace(/\s+/g, ' ').slice(0, n)

// ---------- which CLI, which PC ----------
// the agent of this chat's last run on the person's PC (the one they used here last)
async function lastAgentOf(user, threadId) {
  const [r] = await q(`select agent from pro_local_jobs where tenant_id=$1 and user_id=$2 and kind='chat' and thread_id=$3 order by created_at desc limit 1`, [T(), user.id, threadId])
  return r?.agent || null
}
// whether a desktop of the person asks before each run (its 「실행 전에 묻기」): the desktops on now, else what the linked ones said last
async function askOf(user, { online }) {
  if (online) return H.linksOf(T(), user.id).some((l) => l.prefs?.ask === true)
  return (await D.list(user)).some((d) => !d.revoked && d.prefs?.ask === true)
}
// → { agent, label, device, online, ask } or null (no desktop linked, none that reported a CLI, or the one on cannot run one)
// From the composer picker's own reading (chat.js availability): a desktop on — the CLIs it can run now; none on — the CLIs the linked ones
// reported last (the run then waits for that PC). Which: the one this chat used last, else Claude Code, else Codex.
export async function pcFor(user, threadId = null, { availability = CH.availability, lastAgent = lastAgentOf, asks = askOf } = {}) {
  const av = await availability(user)
  if (!av?.desktop?.linked) return null
  const locals = (av.agents || []).filter((a) => CH.isAgent(a.id))
  const online = (Number(av.desktop.online) || 0) > 0
  const pool = online ? locals.filter((a) => a.available) : locals.filter((a) => (a.devices || []).length)
  if (!pool.length) return null
  const last = threadId ? await lastAgent(user, threadId).catch(() => null) : null
  const a = pool.find((x) => x.id === last) || pool.find((x) => x.id === 'claude-code') || pool[0]
  const device = oneLine((a.devices || [])[0] || av.desktop.names?.[0] || '', 60)
  return { agent: a.id, label: LABEL(a.id), device, online, ask: !!(await asks(user, { online }).catch(() => false)) }
}

// The router's line about the person's PC (lib/agent.js routeTurn — the tool my_pc is offered only with it). '' when there is no PC to hand to.
export async function routerHint(user, threadId = null, deps = {}) {
  const pc = await pcFor(user, threadId, deps)
  if (!pc) return ''
  const name = pc.device ? `「${pc.device}」` : ''
  return L(`\n[내 PC] 이 사람의 PC${name}에 데스크톱 앱과 CLI 에이전트 ${pc.label}가 이어져 있다(지금 ${pc.online ? '켜짐' : '꺼짐 — 맡기면 켜질 때 이어서 한다'}). 답에 그 PC 에서만 얻을 수 있는 것(장치 정보 · 시리얼 넘버 · 그 PC 의 파일 · 그 PC 에서 돌린 명령의 결과 · 설치된 앱)이 필요하거나 그 PC 에서 할 일(설치 · 설정 바꾸기 · 파일 쓰기 · 지우기)이면, 사람에게 직접 하라고 안내하지 말고 my_pc 로 맡긴다. 메일 · 캘린더 · 드라이브 · 공유 폴더 · 웹 · 문서는 서버가 하는 일이다.`,
    `\n[My PC] This person's PC${pc.device ? ` "${pc.device}"` : ''} has the desktop app and the CLI agent ${pc.label} linked (now ${pc.online ? 'on' : 'off — handed over, it goes on once it is on'}). When the answer needs something only that PC has (device details, serial number, files on it, the output of a command run there, installed apps) or work to be done there (install, change a setting, write or delete files), hand it over with my_pc instead of telling the person to do it themselves. Mail, calendar, Drive, shared folders, the web and documents are the server's work.`)
}

// ---------- what to do ----------
// → { effect, step: 'go' | 'ask' }. effect: what the router model read (unknown → change: asked first). privateFiles: the work needs secret
// files. asked: the router model read the person's words as asking for exactly this deletion; own: those words are the person's own typed
// message (lib/guardrailChat.js ownWords). ask: their desktop asks before each run.
export function decide({ effect, privateFiles = false, asked = false, own = false, ask = false } = {}) {
  const e = EFFECTS.includes(effect) ? effect : 'change'
  let step
  if (e === 'read') step = privateFiles ? 'ask' : 'go'
  else if (e === 'change') step = 'ask'
  else step = asked && own ? 'go' : 'ask'
  if (step === 'go' && ask) step = 'ask'
  return { effect: e, step }
}

// the rules the CLI gets with the work, by what it is and what the person allowed
function ruleOf({ effect, privateFiles, approved, person }) {
  const who = person || L('사용자', 'the user')
  const lines = []
  if (effect === 'read') {
    lines.push(L('- 읽기만 하세요. 설치 · 설정 바꾸기 · 파일 쓰기 · 옮기기 · 지우기를 하지 마세요. 바꿔야만 알 수 있으면 멈추고 그렇다고 말해 주세요.',
      '- Only read. Do not install, change settings, write, move or delete anything. If it can only be found by changing something, stop and say so.'))
    lines.push(L(`- 읽는 것은 이 PC 의 장치 정보(시리얼 넘버 · 모델 · OS 버전 · 디스크 · 배터리 · 네트워크 · 설치된 앱)와 ${who} 님이 말한 경로(그 아래 포함)뿐이에요.`,
      `- Read only this PC's device details (serial number, model, OS version, disk, battery, network, installed apps) and the paths ${who} named (and what is under them).`))
    if (privateFiles && approved) lines.push(L(`- ${who} 님이 카드에서 이 일에 필요한 비밀 파일을 읽는 것을 허락했어요. 할 일에 적힌 그 파일만 읽고, 값은 답에 쓰지 마세요.`,
      `- ${who} allowed, on a card, reading the secret files this work needs. Read only the files the work names, and never write their values in the answer.`))
  } else if (effect === 'delete') {
    lines.push(approved
      ? L(`- ${who} 님이 카드에서 이 지우기를 허락했어요. 할 일에 적힌 그것만 지우고, 그 밖의 것은 바꾸거나 지우지 마세요. 무엇을 지웠는지 답에 적어 주세요.`,
        `- ${who} allowed this deletion on a card. Delete only what the work names, change or delete nothing else, and say in the answer what was deleted.`)
      : L(`- ${who} 님이 이 지우기를 직접 시켰어요. 말한 그것만 지우고, 그 밖의 것은 바꾸거나 지우지 마세요. 무엇을 지웠는지 답에 적어 주세요.`,
        `- ${who} asked for this deletion in their own words. Delete only what they named, change or delete nothing else, and say in the answer what was deleted.`))
  } else {
    lines.push(L(`- ${who} 님이 카드에서 이 일을 허락했어요. 할 일에 적힌 그 일만 하고, 그 밖의 것은 바꾸거나 지우지 마세요.`,
      `- ${who} allowed this work on a card. Do only what the work names; change or delete nothing else.`))
  }
  return lines.join('\n')
}
// the hand-over as the CLI gets it (the bundled prompt local-handoff — a company may word it its own way)
export async function handoverWords({ person, label, device, folder, said, goal, effect, privateFiles = false, approved = false }) {
  let tpl = ''
  try { tpl = await (await import('../ontology/discovery.js')).prompt('local-handoff') } catch { /* the words below */ }
  const base = tpl || '[Lite 가 넘긴 일] {person}\n\n[{person} 님의 말]\n{said}\n\n[할 일]\n{goal}\n\n[지킬 것]\n{rule}'
  const v = { person: person || L('사용자', 'the user'), agent: label, device: device || L('이 PC', 'this PC'), folder: folder || '', said: said || goal, goal,
    rule: ruleOf({ effect, privateFiles, approved, person }) }
  return String(base).replace(/\{(\w+)\}/g, (m, k) => v[k] ?? m).trim()
}

// ---------- the words in the chat ----------
const at = (pc) => (pc.device ? L(`내 PC(${pc.device})`, `my PC (${pc.device})`) : L('내 PC', 'my PC'))
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1)
export function startedText(pc, effect) {
  if (!pc.online) return L(`${at(pc)}가 꺼져 있어요 — 켜지면 ${pc.label}에게 맡겨 이어서 답할게요.`, `${cap(at(pc))} is off — I'll hand it to ${pc.label} and answer here once it's on.`)
  return effect === 'read'
    ? L(`${at(pc)}의 ${pc.label}에게 알아봐 달라고 했어요 — 답이 오면 여기에 올려요.`, `I asked ${pc.label} on ${at(pc)} to look it up — the answer will show up here.`)
    : L(`${at(pc)}의 ${pc.label}에게 맡겼어요 — 끝나면 여기에 알려요.`, `I handed it to ${pc.label} on ${at(pc)} — I'll say here when it's done.`)
}
export const NONE = () => L('내 PC 에 맡길 수 없어요 — 이어진 PC 앱이 없거나 그 PC 에서 CLI 를 실행할 수 없어요. 설정 › 계정 › 내 컴퓨터의 에이전트를 확인해 주세요.',
  "I can't hand this to your PC — no desktop app is linked, or it cannot run a CLI. Check Settings › Account › Agents on my computer.")
export const TOO_MANY = () => L('답을 기다리는 내 PC 카드가 많아요 — 먼저 답해 주세요.', 'Several "my PC" cards are waiting for your answer — please answer them first.')

// ---------- handing over ----------
// The router chose my_pc in this turn. user · thread: the person and the room the turn runs in; said: their words as typed (saidId: that
// message); args: the router's {goal, effect, private_files, asked}; own: the words are their own typed message; conv · convTitle: the
// conversation the turn is pinned to (the main chat's view, a project's sub-topic); tag: what the turn's own answers carry for it.
// → the message that answers the turn (the words, or the card). deps (tests): pcFor's, post (lib/store.js addMessage), send (chat.js send)
export async function handOff({ user, thread, said = '', saidId = null, args = {}, own = false, conv = null, convTitle = null, tag = {}, deps = {} }) {
  const post = deps.post || addMessage
  const typed = clean(said, 4000)
  const goal = clean(args.goal, 2000) || typed
  const pc = await pcFor(user, thread.id, deps)
  if (!pc) return post(user.id, thread.id, 'agent', 'text', { text: NONE(), ...tag })
  const d = decide({ effect: args.effect, privateFiles: args.private_files === true, asked: args.asked === true, own, ask: pc.ask })
  const job = { effect: d.effect, privateFiles: args.private_files === true, goal, typed, saidId, conv, convTitle }
  console.log(`[my-pc] ${String(thread.id).slice(0, 8)} → ${pc.agent}${pc.online ? '' : ' (off)'} · ${d.effect}${job.privateFiles ? ' · private' : ''}${pc.ask ? ' · asks' : ''} → ${d.step}`)
  if (d.step === 'ask') return offer({ user, thread, pc, job, tag, post })
  return (await start({ user, thread, pc, job, approved: false, tag, post, send: deps.send })).message
}

async function start({ user, thread, pc, job, approved, tag = {}, post = addMessage, send = null, quiet = false }) {
  const folder = await CH.personalFolder(user)
  const person = await import('../people.js').then((m) => m.person(user.id)).catch(() => null)
  const words = await handoverWords({ person: person?.name || user.name || '', label: pc.label, device: pc.device, folder: folder?.name || '', said: job.typed, goal: job.goal,
    effect: job.effect, privateFiles: job.privateFiles, approved })
  const message = quiet ? null : await post(user.id, thread.id, 'agent', 'text', { text: startedText(pc, job.effect), myPc: { agent: pc.agent, device: pc.device, online: pc.online, effect: job.effect }, ...tag })
  const run = await (send || CH.send)({ user, thread, agent: pc.agent, conversation: job.conv ? { id: job.conv, title: job.convTitle || '' } : null,
    handoff: { msgId: job.saidId, typed: job.typed, words, effect: job.effect, goal: job.goal, approved, private: job.privateFiles } })
  return { message, run }
}

// the card 「내 PC 에서 할까요?」 (Message kind pc_handoff — src/components/PcHandoffCard.vue)
async function offer({ user, thread, pc, job, tag = {}, post = addMessage }) {
  const [{ n }] = await q(`select count(*)::int as n from pro_messages where kind='pc_handoff' and content->>'user'=$1 and content->>'state'='pending'
                           and created_at > now() - make_interval(hours => $2)`, [String(user.id), CARD_HOURS])
  if (n >= PENDING_MAX) return post(user.id, thread.id, 'agent', 'text', { text: TOO_MANY(), ...tag })
  return post(user.id, thread.id, 'agent', 'pc_handoff', {
    user: String(user.id), state: 'pending', effect: job.effect, private: !!job.privateFiles, goal: job.goal, said: job.typed, saidId: job.saidId || null,
    agent: pc.agent, label: pc.label, device: pc.device, online: pc.online, ask: pc.ask, conv: job.conv || null, convTitle: job.convTitle || null,
    expiresAt: new Date(Date.now() + CARD_HOURS * 3600_000).toISOString(), ...tag,
  })
}

// 「내 PC 에서 하기」 (go) · 「그만두기」 (no) on a card — its person only (404 otherwise, also for a room they can no longer reach), once (409
// answered), within CARD_HOURS (expired). go: the PC is read again now (it may be on or off since the card came) — none to hand to: gone.
// → { state, card }. deps (tests): pcFor's, send
export async function confirm(user, msgId, choice, deps = {}) {
  if (!['go', 'no'].includes(choice)) throw err(400, 'choice: go | no')
  if (!UUID.test(String(msgId || ''))) throw err(404, L('없는 카드예요.', 'No such card.'))
  const [m] = await q(`select * from pro_messages where id=$1 and kind='pc_handoff'`, [msgId])
  if (!m || String(m.content?.user) !== String(user.id)) throw err(404, L('없는 카드예요.', 'No such card.'))
  const thread = await import('../projectMembers.js').then((PM) => PM.turnThread(user.id, m.thread_id)).catch(() => null)
  if (!thread) throw err(404, L('없는 카드예요.', 'No such card.'))
  const c = m.content || {}
  const expired = !(Date.parse(c.expiresAt) > Date.now())
  const next = choice === 'no' ? 'declined' : expired ? 'expired' : 'starting'
  const claimed = await setCard(user, msgId, { state: next, answeredAt: new Date().toISOString() }, { from: 'pending' })
  if (!claimed) throw err(409, L('이미 답한 카드예요.', 'This card was already answered.'), { code: 'answered' })
  if (next !== 'starting') return { state: next, card: claimed.content }
  const pc = await pcFor(user, thread.id, deps).catch(() => null)
  if (!pc) return { state: 'gone', card: (await setCard(user, msgId, { state: 'gone' }))?.content }
  try {
    const lang = await langOf(user.id).catch(() => 'ko')
    const { run } = await withLang(lang, () => start({ user, thread, pc, approved: true, quiet: true, send: deps.send,
      job: { effect: EFFECTS.includes(c.effect) ? c.effect : 'change', privateFiles: !!c.private, goal: clean(c.goal, 2000), typed: clean(c.said, 4000), saidId: c.saidId || null, conv: c.conv || null, convTitle: c.convTitle || null } }))
    const card = await setCard(user, msgId, { state: 'started', jobId: run?.jobId || null, agent: pc.agent, label: pc.label, device: pc.device, online: pc.online })
    return { state: 'started', card: card?.content }
  } catch (e) {
    console.warn('[my-pc] start after the card', e.message)
    const card = await setCard(user, msgId, { state: 'failed', error: String(e.message || e).slice(0, 300) })
    return { state: 'failed', card: card?.content }
  }
}
// the card's content patched — only from the given state when from is set — and every screen of the room told
async function setCard(user, id, patch, { from = null } = {}) {
  const [m] = await q(`update pro_messages set content = content || $2::jsonb where id=$1 ${from ? `and content->>'state'=$3` : ''} returning *`,
    from ? [id, JSON.stringify(patch), from] : [id, JSON.stringify(patch)])
  if (m) await emitToRoom(user.id, m.thread_id, 'message', m)
  return m || null
}
