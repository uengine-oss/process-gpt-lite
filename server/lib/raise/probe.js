// One small real run on a rung's model before an administrator turns raising on (lib/raise/ladder.js verifySteps): the agent service gets a
// signed ticket for the model and the request to look at its folder with a tool. It passes only when a tool answered and nothing failed.
import crypto from 'node:crypto'
import { config } from '../../config.js'
import { agentMetadata } from '../agentMeta.js'
import * as llmKeys from '../llmKeys.js'
import * as ME from '../modelErrors.js'
import { modelTicket } from './ticket.js'
import { handed } from '../modelTrace.js'

export const PROBE_MS = 90_000
export const probeModel = (a) => handed('deepagents', async (failed) => { const r = await probe(a); if (!r.ok) failed(); return r })
async function probe({ user, session, model, ms = PROBE_MS }) {
  const auth = await llmKeys.admit()
  const conv = crypto.randomUUID().replace(/-/g, '')
  const res = await fetch(`${config.deepagentsUrl}/chat/stream`, {
    method: 'POST', signal: AbortSignal.timeout(ms),
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}`, 'X-Tenant-Id': config.tenantId, ...llmKeys.agentHeaders(auth) },
    body: JSON.stringify({ message: '연결을 확인하는 중이에요. ls 도구로 작업 공간을 한 번만 보고, 「확인」이라고만 답해 주세요.', message_uuid: crypto.randomUUID(), tenant_id: config.tenantId,
      user_uid: user.id, user_email: user.email, user_name: user.name, user_jwt: session.access_token, conversation_id: conv, stream: true,
      metadata: { ...agentMetadata({ client: 'pgpt-pro', language: 'ko' }), model_ticket: modelTicket({ model, user: user.id, tenant: config.tenantId, conv }) } }),
  })
  if (!res.ok) return { ok: false, why: `에이전트 서비스가 거절했어요 (${res.status})` }
  let tool = false, buf = ''
  const dec = new TextDecoder()
  for await (const part of res.body) {
    buf += dec.decode(part, { stream: true })
    const lines = buf.split('\n')
    buf = lines.pop()
    for (const line of lines) {
      if (!line.startsWith('data:')) continue
      let j
      try { j = JSON.parse(line.slice(5)) } catch { continue }
      if (j.type === 'tool_end' || j.type === 'tool_result') tool = true
      if (j.type === 'error') return { ok: false, why: ME.personText(ME.agentErrorOf(String(j.message || j.error || ''))) }
    }
  }
  return tool ? { ok: true } : { ok: false, why: '도구를 부르지 못했어요' }
}
