// The signed note that lets the agent service run one request on another model than its own (change raise-model-and-learn, design 결정 4):
// metadata.model_ticket = base64url(JSON) "." base64url(HMAC-SHA256(secret, base64url(JSON))), no padding. The service (process-gpt-deepagents
// core/llm/model_ticket.py) checks the signature, who and where it is for, that it has not passed, and its own list of allowed models. Lite
// writes one only after its own checks (the person's seat, their usage, the day's count).
import { createHmac } from 'node:crypto'
import { config } from '../../config.js'

export const TICKET_SECONDS = 300
export const secretReady = (secret = config.agentModelSecret) => String(secret || '').length >= 32
const b64 = (x) => Buffer.from(x).toString('base64url')

export function modelTicket({ model, user, tenant, conv, now = Date.now(), secret = config.agentModelSecret }) {
  if (!secretReady(secret)) throw new Error('PRO_AGENT_MODEL_SECRET is not set')
  if (!model || !user || !tenant || !conv) throw new Error('a model ticket names its model, person, company and conversation')
  const body = b64(JSON.stringify({ v: 1, model, user, tenant, conv, exp: Math.floor(now / 1000) + TICKET_SECONDS }))
  return `${body}.${createHmac('sha256', secret).update(body).digest('base64url')}`
}
