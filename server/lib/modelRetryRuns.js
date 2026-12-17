import { createHash } from 'node:crypto'
import { chatJob, markdown, procedure, runSteps } from './modelRetry.js'

export const fingerprint = (job, method) => createHash('sha256').update(markdown(job, method, '')).digest('hex')
export const key = 'tenant_id=$1 and user_id=$2 and run_id=$3'
export const validId = id => typeof id === 'string' && /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(id)

// Claim before writing the person's chat message or calling any model. A failed run is never replayed.
export async function executeRetry({ tenant, q, call, readPrivate, modelAllowed }, { user, id, job, text, external, signal, policy, onClaim }) {
  const owner = [tenant(), user.id]
  const args = [...owner, id]
  const claimed = await q(`insert into pro_model_retry(tenant_id,user_id,run_id,job,state)
    values($1,$2,$3,$4,'running') on conflict do nothing returning run_id`, [...args, job])
  if (!claimed.length) return null
  try {
    await onClaim?.()
    const [prior] = await q(`select skill,method from pro_model_retry where tenant_id=$1 and user_id=$2
      and job=$3 and state='saved' order by saved_at desc nulls last,run_id desc limit 1`, [...owner, job])
    let learned
    if (prior && await readPrivate(user, prior.skill) === markdown(job, prior.method, prior.skill)) learned = prior.method
    const { method, ...report } = await runSteps({ job, text, external, signal, policy, learned,
      async call({ step, ...opts }) {
        // (the person's plan, read again before each step: a seat without the step's tier is not called — lib/modelRetrySettings.js)
        if (modelAllowed && !await modelAllowed(...owner, step)) throw new Error('model denied')
        signal.throwIfAborted()
        return call(opts)
      } })
    const state = method ? 'pending' : report.reason ? 'stopped' : 'done'
    await q(`update pro_model_retry set state=$4, method=$5, recipe_hash=$6 where ${key}`,
      [...args, state, method ?? null, method ? fingerprint(job, method) : null])
    if (signal.aborted) {
      if (method) await q(`update pro_model_retry set state='stopped', method=null, recipe_hash=null where ${key} and state='pending'`, args)
      return { attempts: report.attempts, state: 'stopped', reason: '사용자 중단' }
    }
    return { ...report, state, ...(method ? { steps: procedure(job, method) } : {}) }
  } catch (error) {
    await q(`update pro_model_retry set state='stopped' where ${key} and state='running'`, args).catch(() => {})
    throw error
  }
}

// Only an explicit plain-text request in the owner's main chat. Reject mixed payloads instead
// of falling back to the normal router (which could execute the requested action).
// policy: the company's (modelRetry.js policyOf of its settings, read by the caller for this request); null — off
export function retryForChat(deps, user, room, body, clientId, policy) {
  const { job, external } = body?.modelRetry || {}
  if (!policy || room.kind !== 'chat' || String(room.user_id) !== user.id || !validId(clientId)
    || !chatJob(job) || typeof external !== 'boolean' || typeof body.text !== 'string'
    || !body.text.trim() || body.text.length > 4000 || body.files?.length || body.refs?.length
    || body.context || body.openDoc || body.answers || body.conversation || body.fresh
    || (body.agent && body.agent !== 'default')) return null
  const id = clientId.toLowerCase()
  return async ({ signal, onClaim }) => {
    const result = await executeRetry(deps, { user, id, job, text: body.text, external, signal, policy, onClaim })
    if (!result) return { duplicate: true }
    const { answer, ...report } = result
    return { text: answer || report.reason, modelRetry: { id, ...report }, ...(signal.aborted ? { stopped: true } : {}) }
  }
}
