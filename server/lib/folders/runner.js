// A deepagents turn run in the background on a folder checkout (a variation handed to an agent, a
// merge conflict handed to a resolving agent). The checkout sits inside the conversation's run
// folder, so the sandbox's per-run scope already covers it; git stays with this server.
import crypto from 'node:crypto'
import { config } from '../../config.js'
import { agentMetadata } from '../agentMeta.js'
import { L, isEn, langInstruction } from '../lang.js'
import { refusal } from '../agent.js'
import { handed } from '../modelTrace.js'

export const RULES = '이 폴더 안의 파일만 읽고 고치세요. git 명령(commit, checkout, merge 등)은 쓰지 마세요 — 바뀐 내용은 시스템이 변형에 커밋합니다. 새 파일을 만들 때도 이 폴더 안에 두세요.'
export const RULES_EN = 'Read and change only the files in this folder. Do not use git commands (commit, checkout, merge …) — the system commits the changes to the variation. Put any new file in this folder too.'
export const rules = () => L(RULES, RULES_EN)

// signal: stops waiting (a verification's deadline); the agent's own turn is left to deepagents (stopAgent stops it too)
// profile: the agent it runs as (metadata agent_profile) — its own name and rules in place of the general chat's
// hide: the only tools this run gets, and those it must not (lib/agentMeta.js) · origin: who asked · onEvent: each event of its stream
// (one node of the run's record of model calls — lib/modelTrace.js)
export const runAgent = (a) => handed('deepagents', (failed) => askAgent(a, failed), a.signal)
async function askAgent({ jwt, user, conversationId, message, onText, onEvent, signal, hide = null, origin = 'pgpt-pro-folders', profile = null }, failed) {
  const res = await fetch(`${config.deepagentsUrl}/chat/stream`, {
    method: 'POST',
    signal,
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${jwt}`, 'X-Tenant-Id': config.tenantId },
    body: JSON.stringify({
      // English mode (lib/lang.js): the agent is told to answer and write in English
      message: message + langInstruction(), message_uuid: crypto.randomUUID(), tenant_id: config.tenantId,
      user_uid: user.id, user_email: user.email, user_name: user.name, user_jwt: jwt,
      conversation_id: conversationId, stream: true,
      metadata: agentMetadata({ client: 'pgpt-pro', origin, ...(profile ? { agent_profile: profile } : {}), style: isEn() ? 'English, concise.' : 'Korean 해요체, concise.' }, hide),
    }),
  })
  if (!res.ok) throw Object.assign(new Error(`deepagents ${res.status}${await refusal(res)}`), { http: res.status })
  const reader = res.body.getReader()
  const dec = new TextDecoder()
  let buf = '', out = ''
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
      onEvent?.(j)
      if (j.type === 'token' && j.content) { out += j.content; onText?.(j.content) }
      if (j.type === 'error') failed()
      if (j.type === 'error') out += L(`\n(오류: ${j.message || j.error || ''})`, `\n(error: ${j.message || j.error || ''})`)
    }
  }
  return out.trim()
}
// 멈추기: deepagents' own /chat/stop (the run ends on its server, not only the stream here) → whether it was running there
export async function stopAgent({ jwt, conversationId }) {
  const r = await fetch(`${config.deepagentsUrl}/chat/stop`, { method: 'POST', signal: AbortSignal.timeout(20_000),
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${jwt}`, 'X-Tenant-Id': config.tenantId }, body: JSON.stringify({ conversation_id: conversationId, tenant_id: config.tenantId }) }).then((x) => x.json()).catch(() => ({}))
  return !!r.stopped
}
