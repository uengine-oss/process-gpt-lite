import { Router } from 'express'
import { createHash, randomUUID } from 'node:crypto'
import { mkdtemp, writeFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { extract, markdown, policyFor, procedure, validJob } from '../lib/modelRetry.js'

// A rolling upgrade must not save instructions different from the ones shown.
const fingerprint = (job, method) => createHash('sha256').update(markdown(job, method, '')).digest('hex')
const key = 'tenant_id=$1 and user_id=$2 and run_id=$3'
const validId = id => typeof id === 'string' && /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(id)

export function modelRetryRoutes(auth, { tenant, policy, q, call, save, readPrivate }) {
  const router = Router()
  const base = '/api/model-retry'
  const access = [auth, (req, res, next) => {
    res.set('Cache-Control', 'no-store')
    req.retryPolicy = policyFor(policy(), tenant(), req.user.id)
    next()
  }]
  router.get(base, access, (req, res) => {
    const p = req.retryPolicy
    res.json({ enabled: !!p, external: p?.external === true && p.limit > 1 && !!p.models[1] })
  })
  router.post(base + '/:id', access, async (req, res) => {
    const id = req.params.id.toLowerCase()
    const { text, job, external } = req.body || {}
    if (!req.retryPolicy) return res.sendStatus(403)
    if (!validId(id) || !validJob(job) || typeof text !== 'string' || !text.trim() || text.length > 4000) return res.sendStatus(400)
    const abort = new AbortController()
    res.once('close', () => abort.abort())
    const owner = [tenant(), req.user.id]
    const args = [...owner, id]
    const claimed = await q(`insert into pro_model_retry(tenant_id,user_id,run_id,job,state)
      values($1,$2,$3,$4,'running') on conflict do nothing returning run_id`, [...args, job])
    if (!claimed.length) return res.sendStatus(409)

    const [prior] = await q(`select skill,method from pro_model_retry where tenant_id=$1 and user_id=$2
      and job=$3 and state='saved' order by created_at desc,run_id desc limit 1`, [...owner, job])
    let learned
    if (prior && await readPrivate(req.user, prior.skill) === markdown(job, prior.method, prior.skill)) learned = prior.method
    const outcome = await extract({ job, text, external, signal: abort.signal, policy: req.retryPolicy, call, learned })
    const { method, ...report } = outcome
    const state = method ? 'pending' : report.reason ? 'stopped' : 'done'
    await q(`update pro_model_retry set state=$4, method=$5, recipe_hash=$6 where ${key}`,
      [...args, state, method ?? null, method ? fingerprint(job, method) : null])
    res.json({ ...report, state, ...(method ? { steps: procedure(job, method) } : {}) })
  })

  router.post(base + '/:id/decision', access, async (req, res) => {
    const id = req.params.id.toLowerCase()
    const decision = req.body?.decision
    if (!validId(id) || !['approve', 'reject'].includes(decision)) return res.sendStatus(400)
    const approve = decision === 'approve'
    if (approve && !req.retryPolicy) return res.sendStatus(403)
    const args = [tenant(), req.user.id, id]
    if (!approve) {
      const rejected = await q(`update pro_model_retry set state='rejected', method=null, recipe_hash=null
        where ${key} and state='pending' returning run_id`, args)
      return rejected.length ? res.json({ state: 'rejected' }) : res.sendStatus(409)
    }
    const [candidate] = await q(`select job,method from pro_model_retry where ${key} and state='pending'`, args)
    if (!candidate) return res.sendStatus(409)
    const { job, method } = candidate
    const saving = await q(`update pro_model_retry set state='saving' where ${key} and state='pending'
      and recipe_hash=$4 returning run_id`, [...args, fingerprint(job, method)])
    if (!saving.length) return res.sendStatus(409)
    const name = `extract-${job}-${randomUUID()}`
    const dir = await mkdtemp(join(tmpdir(), 'retry-skill-'))
    try {
      await writeFile(join(dir, 'SKILL.md'), markdown(job, method, name), { mode: 0o600 })
      await save(req.user, dir, name)
      await q(`update pro_model_retry set state='saved',skill=$4 where ${key} and state='saving'`, [...args, name])
      res.json({ state: 'saved', name })
    } finally {
      await rm(dir, { recursive: true, force: true })
    }
  })
  router.use(base, (err, req, res, next) => {
    if (res.headersSent) return next(err)
    res.status(500).json({ error: '작업 상태를 확인하지 못했어요.' })
  })
  return router
}
