// Missions: scheduled runs of a deepagents tenant skill, fired by pg_cron (see scheduler.js).
// Each run is a fresh deepagents conversation as the user (real JWT, so per-user connectors work).
// The run is asked to end with `MISSION_RESULT: {...}`; state carried between runs (e.g. seen video
// ids) lives in pro_schedules.state. A run that finished without that line still succeeded (whether
// anything changed is then unknown, so the person hears about it); the chat stays quiet only for a
// successful run that found nothing new. A failed run — a skill, a process or a plain prompt — is
// recorded in the task's run history and announced in chat and on Home.
import { config } from '../config.js'
import { asAgentRun } from './mailOut.js'
import { agentMetadata } from './agentMeta.js'
import { q, sessionFor } from './supa.js'
import { emit } from './bus.js'
import { notifyUser } from './notify.js'
import { mainThread, addMessage } from './store.js'
import { createSchedule } from './scheduler.js'
import { startProcess, instanceThread, notifyInstance } from './engine.js'
import { execFile } from 'node:child_process'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { privateSkillFor, ensureSkillFolder } from './folders/skills.js'
import { PGPT_ROOT } from './paths.js'
import { fetchRoomDir, rmRoomCopy } from './roomStore.js'
import { L, isEn, locale, asUser, langInstruction } from './lang.js'
import { withTenant } from './tenant.js'
import { jobOf } from './usage.js'
import { sendsToTelegram } from './scheduleIntent.js'
import { marketHint } from './marketHint.js'
import { handed } from './modelTrace.js'
import { alarmOf, urgencyOfRoutine, NOTICE_TYPE } from './alarms.js'
import { scheduleConversation, scheduleAgentConversation, aside, pinOf, listOwn } from './ownConversations.js'

const PGPT = PGPT_ROOT

// The sandbox sees /workspace; on the host that is deepagents/workspace/<tenant> (per-tenant since
// the 2026-10 deepagents), or deepagents/workspace on older builds.
export async function workspaceHostPath(dir) {
  // deepagents reports some files relative to the workspace root (/.bpmn/<room>/process-…/ for a
  // process generation folder): those live under /workspace too
  if (/^\/\.bpmn\//.test(dir)) dir = `/workspace${dir}`
  if (!dir.startsWith('/workspace')) return dir
  const rest = dir.slice('/workspace'.length)
  for (const base of [`${PGPT}/services/deepagents/workspace/${config.tenantId}`, `${PGPT}/services/deepagents/workspace`]) {
    try { await fs.access(base + rest); return base + rest } catch { /* try next */ }
  }
  throw new Error(`workspace folder not found: ${dir}`)
}

// Save a skill-creator draft (a folder in the deepagents workspace) as a tenant skill through
// deepagents' own POST /skills/upload, exactly like the process-gpt UI's save button. Where the
// workspace is not on this machine (the agent's pods), the room's copy in storage (lib/roomStore.js).
export async function saveSkillDraft({ dir, name, jwt, ownerId }) {
  let copy = null
  const host = await workspaceHostPath(dir).catch(async (e) => {
    copy = await fetchRoomDir(dir)
    if (!copy) throw e
    return copy
  })
  try { return await uploadSkillDir({ host, name, jwt, ownerId }) } finally { if (copy) await rmRoomCopy(copy) }
}
async function uploadSkillDir({ host, name, jwt, ownerId }) {
  const tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'pro-skill-'))
  const zip = path.join(tmp, `${name}.zip`)
  try {
    await new Promise((resolve, reject) => execFile('zip', ['-qr', zip, path.basename(host)], { cwd: path.dirname(host) }, (e) => (e ? reject(e) : resolve())))
    const form = new FormData()
    form.set('tenant_id', config.tenantId)
    form.set('owner_id', ownerId)
    form.set('file', new Blob([await fs.readFile(zip)]), `${name}.zip`)
    const r = await fetch(`${config.deepagentsUrl}/skills/upload`, { method: 'POST', headers: { Authorization: `Bearer ${jwt}` }, body: form })
    const j = await r.json().catch(() => ({}))
    if (!r.ok) throw new Error(j.error || `upload ${r.status}`)
    return j
  } finally { await fs.rm(tmp, { recursive: true, force: true }) }
}

const now = () => new Date().toLocaleString(locale(), { timeZone: 'Asia/Seoul', dateStyle: 'full', timeStyle: 'short' })

export function parseResult(text) {
  const line = [...String(text).matchAll(/MISSION_RESULT:\s*(\{[\s\S]*?\})\s*$/gm)].pop()
  if (!line) return null
  try { return JSON.parse(line[1]) } catch { return null }
}

// the line every mission run is asked to end with (skill-creator's drafts do not add it on their own)
export const RESULT_LINE_EN = 'When you are done, write the result on the very last line, as one line: MISSION_RESULT: {"changed": true|false, "summary": "one English sentence with the result"} — changed is true when something is new or different since the previous run. If the skill document gives its own result-line format, follow that format (with the summary in English).'
export const RESULT_LINE = '끝나면 맨 마지막 줄에 결과를 한 줄로 적으세요: MISSION_RESULT: {"changed": true|false, "summary": "결과 한 문장(해요체)"} — changed 는 직전 실행 뒤로 새로 생기거나 바뀐 것이 있으면 true. 스킬 문서에 결과 줄 형식이 따로 있으면 그 형식을 따르세요.'

// A skill saved to run on a schedule gets the result step when its SKILL.md has none (skill-creator
// does not add it): missions then know whether anything changed.
export async function ensureResultLine(hostDir) {
  const file = path.join(hostDir, 'SKILL.md')
  const md = await fs.readFile(file, 'utf8').catch(() => null)
  if (md === null || /MISSION_RESULT/.test(md)) return false
  // (the result step in the language the skill was written in)
  if (isEn() && !/[가-힣]/.test(md)) {
    await fs.writeFile(file, `${md.replace(/\s*$/, '')}\n\n## Scheduled run result\n\nWhen it runs on a schedule (as a mission), print the result as one line on the very last line, after all the steps:\n\n\`\`\`\nMISSION_RESULT: {"changed": true, "summary": "one sentence with the result"}\n\`\`\`\n\n- changed: true when something is new or different since the previous run, otherwise false\n- summary: one sentence with the result to tell the user\n`)
    return true
  }
  await fs.writeFile(file, `${md.replace(/\s*$/, '')}\n\n## 예약 실행 결과\n\n예약 실행(미션)으로 돌 때는 모든 단계를 마친 뒤 맨 마지막 줄에 결과를 한 줄로 출력한다:\n\n\`\`\`\nMISSION_RESULT: {"changed": true, "summary": "결과 한 문장"}\n\`\`\`\n\n- changed: 직전 실행 뒤로 새로 생기거나 바뀐 것이 있으면 true, 없으면 false\n- summary: 사용자에게 알릴 결과 한 문장(해요체)\n`)
  return true
}

// An agent's answer without a result line, read as a run's outcome: an error or nothing at all is a
// failure; any other answer finished the job (changed unknown). Summary: the last sentence that says
// something (not a bare path, link or code line).
export function outcomeOf(text) {
  const t = String(text || '').trim()
  if (!t) return { ok: false, summary: L('에이전트가 아무 답도 남기지 않고 끝났어요.', 'The agent finished without leaving any answer.') }
  const err = /\((?:오류|error):\s*([^)]*)\)/.exec(t)
  if (err && t.replace(err[0], '').trim().length < 40) return { ok: false, summary: L(`실행 중 오류: ${err[1].trim() || '원인 미상'}`, `Error while running: ${err[1].trim() || 'unknown cause'}`).slice(0, 300) }
  const lines = t.replace(/```[\s\S]*?```/g, '').split('\n').map((l) => l.replace(/^[\s#>*\-•\d.]+/, '').replace(/\*\*|`/g, '').trim())
    .filter((l) => l.length >= 6 && !/^(\/|~\/|https?:\/\/)\S*$/.test(l) && !/^[\w./-]+\.\w{1,5}$/.test(l) && /[가-힣a-zA-Z]{2}/.test(l))
  return { ok: true, summary: (lines.at(-1) || t.split('\n').filter(Boolean).at(-1) || '').slice(0, 300) }
}

// deepagents' skills API is tenant-guarded: call it with the user's JWT.
export async function listSkills(jwt) {
  try {
    const r = await (await fetch(`${config.deepagentsUrl}/skills?tenant_id=${encodeURIComponent(config.tenantId)}`, { headers: { Authorization: `Bearer ${jwt}` } })).json()
    // path on the deepagents host → the same folder as the sandbox mounts it (/skills/<tenant>/…)
    return (Array.isArray(r) ? r : r.skills || []).map((s) => ({
      name: s.name, description: s.description || '',
      sandboxPath: s.path ? s.path.replace(/^.*\/skills\//, '/skills/') : null,
    }))
  } catch { return [] }
}

export async function createProcessSchedule({ userId, name, cron, processId, params = {}, threadId }) {
  const s = await createSchedule({ userId, name, cron, prompt: L(`프로세스 ${processId} 시작 (${JSON.stringify(params)})`, `Start process ${processId} (${JSON.stringify(params)})`), threadId })
  await q('update pro_schedules set process_id=$2, params=$3, notify=$4 where id=$1', [s.id, processId, params, 'always'])
  return { ...s, process_id: processId, params, notify: 'always' }
}

// A scheduled process run starts one instance; its own steps (agents, people) carry it from there,
// so the run is done once the instance exists and the chat gets a card to follow it.
async function runProcessSchedule(s, run) {
  const [p] = await q('select email, name from pro_profile where user_id=$1', [s.user_id])
  const { request, ...values } = s.params || {}
  const { instId, instName } = await startProcess({ me: { id: s.user_id, email: p.email, name: p.name }, defId: s.process_id, values, unattended: true })
  const [done] = await q(`update pro_mission_runs set finished_at=now(), status='done', changed=true, summary=$2, result=$3, conversation_id=$4 where id=$1 returning *`,
    [run.id, L(`인스턴스 시작 · ${instName}`, `Instance started · ${instName}`), { instId, instName, process: s.process_id }, instId])
  emit(s.user_id, 'mission', { scheduleId: s.id, run: done })
  // the run lives with its instance (its page's conversation) and a Home card opens it; the chat the
  // schedule was made in gets nothing per run (engine.js instanceThread, 2026-11-18)
  const th = await instanceThread(s.user_id, instId, instName)
  await addMessage(s.user_id, th, 'system', 'divider', { text: s.name, scheduleId: s.id })
  await notifyInstance(s.user_id, instId, { type: 'process_started', title: L(`예약 실행 · ${instName}`, `Scheduled run · ${instName}`), text: s.name })
  return done
}

export async function createMission({ userId, name, cron, skill, params = {}, notify = 'on_change', threadId }) {
  const prompt = L(`스킬 ${skill} 실행 (${JSON.stringify(params)})`, `Run skill ${skill} (${JSON.stringify(params)})`)
  const s = await createSchedule({ userId, name, cron, prompt, threadId })
  await q('update pro_schedules set skill=$2, params=$3, notify=$4 where id=$1', [s.id, skill, params, notify])
  return { ...s, skill, params, notify }
}

// Both process-gpt agent types serve the SDK's chat SSE, so one reader covers them. deepagents
// streams 'token' chunks; cli-agent streams 'text' chunks and puts the whole answer on 'done'.
// (one node of the run's record of model calls — lib/modelTrace.js)
const streamAgent = (a) => handed(a.agent?.orch === 'cliagents' ? 'cli-agent' : 'deepagents', (failed) => askAgent(a, failed))
async function askAgent({ user, session, message, agent, gitSkills, agentConv = crypto.randomUUID().replace(/-/g, '') }, failed) {
  const cli = agent?.orch === 'cliagents'
  const base = cli ? config.cliAgentUrl : config.deepagentsUrl
  const res = await fetch(`${base}/chat/stream`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` },
    body: JSON.stringify({
      message, message_uuid: crypto.randomUUID(), tenant_id: config.tenantId,
      user_uid: user.id, user_email: user.email, user_name: user.name, user_jwt: session.access_token,
      // a fresh conversation of its own: deepagents files a chat sent without one under one shared history
      conversation_id: agentConv, stream: true,
      metadata: agentMetadata(cli
        ? { client: 'pgpt-pro-mission', agent_cli: agent.cli || 'claude-code', agent_model: agent.model || '', agent_permission: agent.permission || 'command_exec', ...(isEn() ? { language: 'en' } : {}),
            ...(gitSkills ? { skills: Object.keys(gitSkills), git_skills: gitSkills } : {}) }
        : { client: 'pgpt-pro-mission', ...(isEn() ? { language: 'en', style: 'English, concise.' } : {}) }),
    }),
  })
  if (!res.ok) throw new Error(`${cli ? 'cli-agent' : 'deepagents'} ${res.status}`)
  const reader = res.body.getReader()
  const dec = new TextDecoder()
  let buf = '', text = '', final = '', conversationId = null
  const tools = []
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    buf += dec.decode(value, { stream: true })
    const lines = buf.split('\n')
    buf = lines.pop()
    for (const line of lines) {
      if (!line.startsWith('data:')) continue
      let j
      try { j = JSON.parse(line.slice(5)) } catch { continue }
      if (j.conversation_id && !conversationId) conversationId = j.conversation_id
      if ((j.type === 'token' || j.type === 'text') && j.content) text += j.content
      if (j.type === 'done' && j.content) final = j.content
      if (j.type === 'tool_start') tools.push(j.tool_name || j.name || j.tool)
      if (j.type === 'error') failed()
      if (j.type === 'error') text += L(`\n(오류: ${j.message || j.error || ''})`, `\n(error: ${j.message || j.error || ''})`)
    }
  }
  return { text: final || text, conversationId, tools }
}

// A plain prompt on a schedule ("매일 아침 8시에 …"): the answer goes to the chat as an agent turn; a run
// that found nothing new posts nothing, but every run — and every failure — is in the run history.
// a company timer: which process it starts, and whether it starts by itself, is read from the graph when it rings
async function runTimerSchedule(s, run) {
  const out = await (await import('./ontology/timers.js')).fireTimer(s)
  const [done] = await q(`update pro_mission_runs set finished_at=now(), status=$2, changed=$3, summary=$4, result=$5 where id=$1 returning *`,
    [run.id, out.ok ? 'done' : 'failed', !!out.changed, out.summary, { agent: 'ontology', caseId: out.caseId || null }])
  emit(s.user_id, 'mission', { scheduleId: s.id, run: done })
  return done
}

// a notification of a run opens the task's own conversation (components/NotificationCard.vue — review 11-25 #9)
export const chatUrl = (own) => `/chat/c/${encodeURIComponent(own.conversationId)}`
// Where a task's results go: the chat it reports to, and — when that is the main chat — the task's own conversation there (one per task,
// lib/ownConversations.js): its runs never land in the conversation the person happens to be in. A project's or an instance's thread
// keeps its results as before (its own conversation).
// A room the task's person can no longer reach (a shared project they left or were taken out of — lib/projectMembers.js turnThread) is not
// reported to: the results go to their own chat, in the task's own conversation there.
export async function reportTo(s, asked = null) {
  const main = (await mainThread(s.user_id)).id
  let threadId = asked || s.thread_id || main
  if (threadId !== main && !(await (await import('./projectMembers.js')).turnThread(s.user_id, threadId))) threadId = main
  return { threadId, own: threadId === main ? scheduleConversation(s) : null }
}

// What this task shared last, for a run told to say 「변동 없음」 when nothing differs (review 11-25 #2: the run's agent history starts
// afresh every few runs, so the comparison is given, not left to a long history): the newest result in its own conversation, else the
// summary of its last run that posted something. '' when it never posted.
export async function lastShared(s, threadId, own) {
  if (own) {
    const [m] = await q(`select content->>'text' as text from pro_messages where thread_id=$1 and role='agent' and kind in ('text','doc')
                          and content->'context'->>'conversationId'=$2 order by created_at desc limit 1`, [threadId, own.conversationId])
    if (m?.text) return m.text.trim().slice(0, 1500)
  }
  const [r] = await q(`select summary from pro_mission_runs where schedule_id=$1 and status='done' and (result->>'posted')::boolean is true
                       order by started_at desc limit 1`, [s.id])
  return String(r?.summary || '').trim().slice(0, 1500)
}
// the run's number among this task's runs (this one included): which of its agent histories it continues
const runNumber = async (s) => (await q('select count(*)::int as n from pro_mission_runs where schedule_id=$1', [s.id]))[0]?.n || 1

// trigger · by: which run this is (cron · retry · manual) and, for a 「지금 실행」 the person typed in chat that the router model read so, their
// message ({msgId, said}) — the run is then theirs (lib/agentBrowser.js); the schedule's sign-in permission is found by its id
async function runPromptSchedule(s, run, { threadId: asked, manual = false, trigger = 'cron', by = null } = {}) {
  const [p] = await q('select email, name from pro_profile where user_id=$1', [s.user_id])
  const { user, session } = await sessionFor(p.email, p.name)
  const { threadId, own } = await reportTo(s, asked)
  // a reminder is meant to arrive every time; "no change" only suits a schedule that watches something
  const reminder = s.notify === 'always'
  const last = !reminder && !manual ? await lastShared(s, threadId, own).catch(() => '') : ''
  const before = last ? L(`\n직전 실행에서 공유한 결과:\n«${last}»`, `\nWhat the previous run shared:\n«${last}»`) : ''
  // run now, to try it: the person wants to see what it found, even when nothing crossed the line
  const text = manual ? L(`${s.prompt}\n\n(지금 바로 한 번 시험으로 실행합니다. 조건에 해당하는 게 없어도 확인한 값과 판단을 짧게 보여 주세요. 과정 설명은 빼고 결과만 쓰세요.)`,
    `${s.prompt}\n\n(This is a test run, right now. Even if nothing meets the condition, briefly show the values you checked and your conclusion. Write only the result, without describing the process.)`) : reminder ? L(`${s.prompt}\n\n(예약 실행입니다. 사용자에게 알릴 내용을 과정 설명 없이 답하세요.)`,
    `${s.prompt}\n\n(This is a scheduled run. Answer with what the user should be told, without describing the process.)`) : L(`${s.prompt}\n\n(예약 실행입니다. 직전 실행에서 공유한 것과 달라진 게 없으면 다른 말 없이 정확히 "변동 없음"만 답하세요. 공유할 때는 과정 설명 없이 결과만 쓰세요.)${before}`,
    `${s.prompt}\n\n(This is a scheduled run. If nothing differs from what you shared in the previous run, answer exactly "No change" and nothing else. When you share, write only the result, without describing the process.)${before}`)
  const { delegate } = await import('./agent.js')
  // (in its own conversation; the agent's history of it starts afresh every few runs — ownConversations.scheduleAgentConversation)
  const agentConv = own ? scheduleAgentConversation(own.conversationId, await runNumber(s)) : null
  const { calledWay, words } = await import('./learned/ways.js').then((LW) => LW.calledIn(user, s.prompt)).catch(() => ({ calledWay: null, words: '' }))
  // every tool the run used, kept with the run whether or not it had something to say (lib/teamJobs/deliver.js: what a teammate may be sent)
  const toolsUsed = new Set()
  const msg = await delegate({ user, session, threadId, text: text + words, calledWay, divider: { text: s.name, scheduleId: s.id, ...aside(own, { named: true }) }, quietIfUnchanged: !reminder && !manual, toolsUsed,
    schedule: { id: s.id, trigger, ...(by ? { by } : {}) },
    ...(own ? { pin: { ...pinOf(own), agent: agentConv }, background: true } : {}) })
  // listed in the chat's 대화 once it has something to show (a run that found nothing new posts nothing and does not move it up)
  if (own && msg) await listOwn(s.user_id, own, s.prompt, msg.content?.text).catch((e) => console.warn('[mission] list', e.message))
  const body = String(msg?.content?.text || '')
  const out = msg ? outcomeOf(body) : { ok: true, summary: L('변동 없음', 'No change') }
  const url = own ? chatUrl(own) : `/pro/threads/${threadId}`
  // a strong alarm (lib/alarms.js): a run that has something to say — a reminder or a watch that found a change — rings until it is
  // received (its notice is 'alarm_strong' instead of the plain one); a test run from the page never rings
  // (참고 — info: the same plain notice with its level kept: Home's list only, the app does not sound it — lib/noticeLevels.js)
  if (alarmOf(s) === 'strong' && msg && out.ok && !manual) await notifyUser(s.user_id, { type: NOTICE_TYPE, title: s.name, text: body.slice(0, 300), url, level: 'urgent' })
  else if (reminder && msg && !manual) await notifyUser(s.user_id, { type: 'mission', title: s.name, text: body.slice(0, 300), url, level: urgencyOfRoutine(s) })
  // the answer is already in the chat: a failure is announced by the caller, not repeated here
  // the same answer to Telegram when the task is marked for it (only a run that had something to say)
  const telegram = msg && out.ok ? await deliverTelegram(s, body, threadId, aside(own)) : null
  const [done] = await q(`update pro_mission_runs set finished_at=now(), status=$2, changed=$3, summary=$4, result=$5 where id=$1 returning *`,
    [run.id, out.ok ? 'done' : 'failed', out.ok ? !!msg : null, out.summary, { agent: 'deepagents', posted: !!msg, tools: [...toolsUsed].filter(Boolean), ...(msg?.id ? { said: String(msg.id) } : {}), ...(telegram ? { telegram } : {}) }])
  emit(s.user_id, 'mission', { scheduleId: s.id, run: done })
  if (!out.ok) await announceFailure(s, done, { posted: !!msg })
  return done
}

// a failed run is never silent: a line in the task's chat and a Home card (the run history has it too)
async function announceFailure(s, run, { posted = false } = {}) {
  if (s.notify === 'never') return
  const reason = String(run?.summary || L('원인을 알 수 없어요.', 'The cause is unknown.')).slice(0, 200)
  if (!posted) {
    const { threadId: t, own } = await reportTo(s)
    const said = L(`예약 실행이 실패했어요: ${reason}\n다음 예약 시각에 다시 실행해요. 「${s.name} 관리」에서 실행 기록을 보거나 지금 다시 실행할 수 있어요.`,
      `The scheduled run failed: ${reason}\nIt will run again at the next scheduled time. In "Manage ${s.name}" you can see the run history or run it again now.`)
    await addMessage(s.user_id, t, 'system', 'divider', { text: s.name, scheduleId: s.id, ...aside(own, { named: true }) })
    await addMessage(s.user_id, t, 'agent', 'text', { text: said, ...aside(own) })
    if (own) await listOwn(s.user_id, own, s.prompt, said).catch((e) => console.warn('[mission] list', e.message))
  }
  await notifyUser(s.user_id, { type: 'mission_failed', title: L(`예약 실행 실패: ${s.name}`, `Scheduled run failed: ${s.name}`), text: reason, url: `/settings/schedules?open=${s.id}` })
}

// pg_cron's tick (POST /api/cron/fire). When the database cannot even record the run (recovery mode,
// a restart), the tick is tried again a little later instead of being lost without a trace.
export async function fireSchedule(scheduleId, attempt = 0) {
  try { return await runMission(scheduleId, attempt ? 'retry' : 'cron') } catch (e) {
    if (attempt >= 3) { console.warn(`[cron] ${scheduleId.slice(0, 8)} gave up: ${e.message}`); return null }
    const min = 2 ** attempt
    console.warn(`[cron] ${scheduleId.slice(0, 8)} could not start (${e.message}) — again in ${min} min`)
    await new Promise((r) => setTimeout(r, min * 60000))
    return fireSchedule(scheduleId, attempt + 1)
  }
}

// every run in its owner's saved language (pg_cron's tick carries no person; a manual run from the page
// is the owner's too): the agent's answer, the run summary, the chat lines and the notification
// opts.threadId: a manual run asked for in a conversation ("지금 한 번 실행해 봐") reports there
export async function runMission(scheduleId, trigger = 'cron', opts = {}) {
  const [s] = await q('update pro_schedules set last_run=now() where id=$1 returning *', [scheduleId])
  if (!s || (s.paused && trigger !== 'manual')) return null
  // in the schedule's tenant from here: the timer is read from that tenant's process map, not the default tenant's
  return inScheduleTenant(s, async () => {
    // the company's process map is the record of every timer (lib/ontology/timers.js): stopped or removed there → not run
    if (trigger !== 'manual' && !s.params?.onto_event && !(await import('./ontology/timers.js').then((m) => m.timerOn(s.id)).catch(() => true))) return null
    // pauses before the run: a retry after a failed start must not make it fire twice
    if (s.state?.once && trigger !== 'manual') await q('update pro_schedules set paused=true where id=$1', [s.id])
    const run = await runMissionAs(s, trigger, opts)
    // 정기 작업 나누기 (lib/teamJobs — change team-shared-jobs): a scheduled run's result goes to the teammates who subscribed, and a teammate's
    // like task is offered. Never held up by it, never a run's failure; what is missed here the sweep delivers
    if (trigger !== 'manual' && run?.status === 'done') import('./teamJobs/deliver.js').then((m) => m.afterRun(s.id, run.id)).catch((e) => console.warn('[team-jobs] after run', e.message))
    return run
  })
}

// A task marked to send its results to Telegram too (state.channels, lib/agent.js telegramTurn): what
// the chat got goes to the person's bot. Not connected (yet): a line under the result says where to
// connect it, once per run. The outcome is kept in the run's result.
// tag: where the line about it is filed (the task's own conversation in the main chat)
async function deliverTelegram(s, text, threadId, tag = {}) {
  if (!sendsToTelegram(s) || !String(text || '').trim()) return null
  const flag = (on) => q(`update pro_schedules set state = coalesce(state,'{}'::jsonb) || $2::jsonb where id=$1`, [s.id, JSON.stringify({ telegram_warned: on })]).catch(() => {})
  try {
    const { sendTelegram } = await import('./telegram.js')
    await sendTelegram(s.user_id, String(text), { title: s.name })
    if (s.state?.telegram_warned) await flag(false)
    return 'sent'
  } catch (e) {
    const code = e.code || 'failed'
    console.warn(`[mission] telegram ${s.id.slice(0, 8)}: ${code} ${e.message}`)
    // not connected yet: said once for the task, not under every hourly result
    const notSetUp = code === 'telegram_not_connected' || code === 'telegram_not_linked'
    if (notSetUp && s.state?.telegram_warned) return code
    if (notSetUp) await flag(true)
    if (threadId) {
      await addMessage(s.user_id, threadId, 'agent', 'chip', { icon: 'bell', scheduleId: s.id, ...tag, text: code === 'telegram_not_connected' || code === 'telegram_not_linked'
        ? L('텔레그램이 연결되지 않아 보내지 못했어요 · 설정 › 연결에서 텔레그램 봇을 연결해 주세요', "Couldn't send to Telegram: no bot connected · connect it in Settings › Connections")
        : L(`텔레그램으로 보내지 못했어요 · ${e.message}`.slice(0, 120), `Couldn't send to Telegram · ${e.message}`.slice(0, 120)) }).catch(() => {})
    }
    return code
  }
}

// a run happens in the tenant its schedule was made in (sql/022): the agent checks X-Tenant-Id against
// the person, and the run's chat lines and notification belong there. Older schedules without one: the
// person's own tenant (lib/tenant.js asTenantOf)
export function inScheduleTenant(s, fn) {
  // (its model calls — and its agent's — count as a scheduled run: lib/usage.js)
  const run = () => asUser(s.user_id, fn, jobOf('schedule_run'))
  return s.tenant_id ? withTenant(s.tenant_id, run) : run()
}
// what a skill's scheduled run is given → {own: the private copy to read, offWay: a learned way not to be used and why, gitSkills}
// deepagents pins a skill from a leading '/skill-name'; cli-agent installs the tenant skills
// into the run's project (.claude/skills, .agents/skills), so it is named instead.
// a private skill (lib/folders/skills.js) is not installed: the owner's run reads its copy
export async function skillGiven(user, skill, cli) {
  // (a learned way that is put away, or off for the company: whichever agent runs it does without it and says so)
  const offWay = await import('./learned/ways.js').then((LW) => LW.offCalled(user, `/${skill}`)).catch(() => null)
  if (offWay?.skill === skill) return { own: null, offWay, gitSkills: null }
  // (by its whole name: one whose name only starts the same is another skill)
  const mine = cli ? null : await privateSkillFor(user, `/${skill}`).catch(() => null)
  const own = mine?.name === skill ? mine : null
  // cli-agent installs only the skills of its own skill folders (SKILLS_DIRS: one tenant's, set when it
  // starts), and a private skill's copy is in deepagents' workspace: the run takes this tenant's skill —
  // private or shared — from its skill folder's repository instead (cli-agent's git_skills), and only it
  const folder = cli ? await ensureSkillFolder(skill).catch((e) => { console.warn('[mission] skill folder', skill, e.message); return null }) : null
  return { own, offWay: null, gitSkills: folder?.repo_path ? { [skill]: folder.repo_path } : null }
}
async function runMissionAs(s, trigger, opts = {}) {
  const [run] = await q(`insert into pro_mission_runs(schedule_id, trigger) values ($1,$2) returning *`, [s.id, trigger])
  emit(s.user_id, 'mission', { scheduleId: s.id, run })
  try {
    if (s.params?.onto_event) return await runTimerSchedule(s, run)
    if (s.process_id) return await runProcessSchedule(s, run)
    // (test: "지금 한 번 실행해 봐" from chat — the page's 「지금 실행」 keeps the task's own rules)
    if (!s.skill) return await runPromptSchedule(s, run, { ...opts, manual: trigger === 'manual' && !!opts.test, trigger, by: trigger === 'manual' && opts.test && opts.by ? opts.by : null })
    const [p] = await q('select email, name from pro_profile where user_id=$1', [s.user_id])
    const { user, session } = await sessionFor(p.email, p.name)
    const input = { ...s.params, seen: s.state?.seen || [], now: now() }
    const ask = L(`사용자에게 되묻지 말고 이 스킬의 절차대로 끝까지 실행해 주세요.\n입력:\n${JSON.stringify(input, null, 1)}\n${RESULT_LINE}`,
      `Run this skill's procedure to the end without asking the user anything.\nInput:\n${JSON.stringify(input, null, 1)}\n${RESULT_LINE_EN}`)
    const cli = s.agent?.orch === 'cliagents'
    const { own, offWay, gitSkills } = await skillGiven(user, s.skill, cli)
    // a skill that reads an outside service gets the same fallback order as a chat turn (API → public → browser → what is missing)
    const { connectorHint } = await import('./agent.js')
    const message = (offWay ? L(`배운 방식 '${s.skill}' 은(는) 지금 쓰지 않아요 — ${offWay.why}. 이 방식 없이 할 수 있는 데까지 하고, 결과 첫 줄에 이 까닭을 적으세요. ${ask}`, `The learned way '${s.skill}' is not in use — ${offWay.why}. Do what can be done without it, and say so in the first line of the result. ${ask}`)
      : own ? L(`다음 스킬 문서의 절차대로 실행하세요: ${own.path} (같은 폴더의 파일도 참고). ${ask}`, `Follow the procedure in this skill document: ${own.path} (see the files in the same folder too). ${ask}`)
      : cli
      ? L(`프로젝트에 설치된 \`${s.skill}\` 스킬을 읽고 사용하세요. ${ask}`, `Read and use the \`${s.skill}\` skill installed in the project. ${ask}`)
      : `/${s.skill} ${ask}`) + connectorHint(`${s.skill} ${JSON.stringify(s.params || {})}`) + marketHint(`${s.skill} ${JSON.stringify(s.params || {})}`) + langInstruction()
    // (a mail the run writes for the person — 「내 계정으로 보내기」, lib/mailOut.js — becomes a 「보낼 메일」 card where this task reports: the
    // run is an agent turn of that chat while it lasts, never sent by itself)
    // (the agent's conversation is made here, so its 「보낼 메일」 card finds this run by it — lib/mailOut.js callingTurn)
    const at = await reportTo(s, opts.threadId).catch(() => null)
    const agentConv = crypto.randomUUID().replace(/-/g, '')
    const go = () => streamAgent({ user, session, message, agent: s.agent, gitSkills, agentConv })
    // (schedule: which schedule this run is, where its cards go, and — a 「지금 실행」 the person typed — their message: lib/agentBrowser.js)
    const schedule = { id: String(s.id), trigger, ...(trigger === 'manual' && opts.test && opts.by ? { by: opts.by } : {}), ...(at?.own ? { aside: aside(at.own).context } : {}) }
    const out = at?.threadId ? await asAgentRun({ userId: s.user_id, threadId: at.threadId, conv: at.own?.conversationId || null, agentConv, schedule }, go) : await go()
    const result = parseResult(out.text)
    // no result line: the run still finished (or not) — read the answer itself
    const plain = result ? null : outcomeOf(out.text)
    const ok = !!result || plain.ok
    const changed = result ? !!result.changed : null // null: unknown
    const summary = result?.summary || plain?.summary || L('결과를 확인하지 못했어요.', "I couldn't check the result.")
    if (result?.seen_add?.length) {
      const seen = [...new Set([...(s.state?.seen || []), ...result.seen_add])].slice(-300)
      await q(`update pro_schedules set state = coalesce(state,'{}'::jsonb) || $2::jsonb where id=$1`, [s.id, JSON.stringify({ seen })])
    }
    const [done] = await q(`update pro_mission_runs set finished_at=now(), status=$2, changed=$3, summary=$4, result=$5, conversation_id=$6 where id=$1 returning *`,
      [run.id, ok ? 'done' : 'failed', changed, summary, { ...(result || {}), ...(result ? {} : { result_line: false }), tools: out.tools, agent: s.agent?.orch === 'cliagents' ? s.agent.cli || 'claude-code' : 'deepagents' }, out.conversationId])
    emit(s.user_id, 'mission', { scheduleId: s.id, run: done })
    if (!ok) { await announceFailure(s, done); return done }
    // hark-style: stay quiet only when the run says nothing changed (unknown → the person hears about it);
    // a run asked for now (manual) always answers, in the conversation that asked
    if ((trigger === 'manual' && opts.test) || s.notify === 'always' || (s.notify !== 'never' && changed !== false)) {
      const { threadId: t, own } = await reportTo(s, opts.threadId)
      await addMessage(s.user_id, t, 'system', 'divider', { text: s.name, scheduleId: s.id, ...aside(own, { named: true }) })
      const created = (result?.created || []).map((c) => `- ${c.date} ${c.summary}`).join('\n')
      const said = `${summary}${created ? `\n\n${created}` : ''}`
      const shown = await addMessage(s.user_id, t, 'agent', 'text', { text: said, ...(out.tools?.length ? { work: [...new Set(out.tools)].slice(0, 12).map((tool) => ({ tool })) } : {}), ...aside(own) })
      if (own) await listOwn(s.user_id, own, s.prompt, said).catch((e) => console.warn('[mission] list', e.message))
      // a skill run is the owner's own job: only the person who set it up hears about it
      // (at the mission's level, as a routine's run — change notification-urgency-levels, 2026-12-19 feedback 「말로 주기적임무등을 줄때 …
      // 긴급 등으로 말로 설정하면 그렇게」: 아주 긴급 is the strong alarm's own notice, 참고 stays on Home's list)
      const url = own ? chatUrl(own) : `/pro/threads/${t}`
      if (!(trigger === 'manual' && opts.test)) await notifyUser(s.user_id, alarmOf(s) === 'strong'
        ? { type: NOTICE_TYPE, title: s.name, text: String(summary).slice(0, 300), url, level: 'urgent' }
        : { type: 'mission', title: s.name, text: summary, url, level: urgencyOfRoutine(s) })
      const telegram = await deliverTelegram(s, said, t, aside(own))
      if (telegram || shown?.id) await q(`update pro_mission_runs set result = coalesce(result,'{}'::jsonb) || $2::jsonb where id=$1`, [run.id, JSON.stringify({ ...(telegram ? { telegram } : {}), ...(shown?.id ? { said: String(shown.id) } : {}) })])
    }
    return done
  } catch (e) {
    const [failed] = await q(`update pro_mission_runs set finished_at=now(), status='failed', summary=$2 where id=$1 returning *`, [run.id, e.message.slice(0, 300)])
    emit(s.user_id, 'mission', { scheduleId: s.id, run: failed })
    await announceFailure(s, failed).catch((x) => console.warn('[mission] announce', x.message))
    return failed
  }
}

export async function listMissionRuns(userId, scheduleId, limit = 20) {
  return q(`select r.* from pro_mission_runs r join pro_schedules s on s.id=r.schedule_id
            where s.user_id=$1 and r.schedule_id=$2 order by r.started_at desc limit $3`, [userId, scheduleId, limit])
}
