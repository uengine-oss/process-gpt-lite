import { Router } from 'express'
import { randomUUID } from 'node:crypto'
import { mkdtemp, writeFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { chatJob, markdown, policyOf, validJob } from '../lib/modelRetry.js'
import { executeRetry, fingerprint, key, validId } from '../lib/modelRetryRuns.js'

// deps: tenant() · q · save(user, dir, name) (the private skill store) · settings(tenant) → the company's settings (lib/modelRetrySettings.js)
//   · saveSettings(tenant, input, userId) · isAdmin(user)
export function modelRetryRoutes(auth, deps) {
  const { tenant, q, save } = deps
  const router = Router()
  const base = '/api/model-retry'
  // the company's policy, read for every request (another server may have changed it a moment ago)
  const access = [auth, async (req, res, next) => {
    res.set('Cache-Control', 'no-store')
    try { req.retryPolicy = policyOf(await deps.settings(tenant())) } catch (e) { return next(e) }
    next()
  }]
  // 설정 › 시스템 설정 › 단계별 모델 전환 (company administrators): on/off, the four steps, the cost cap of a run, how long records stay
  const adminOnly = async (req, res, next) => ((await deps.isAdmin(req.user).catch(() => false)) ? next() : res.status(403).json({ error: '회사 관리자만 바꿀 수 있어요.' }))
  // (with what the administrator chooses from — the gateway's models — and what raising still lacks: lib/raise/ladder.js adminView)
  const shown = async s => ({ ...s, ...(deps.adminView ? await deps.adminView(s) : {}) })
  router.get('/api/admin/model-retry', auth, adminOnly, async (req, res, next) => {
    res.set('Cache-Control', 'no-store')
    try { res.json(await shown(await deps.settings(tenant()))) } catch (e) { next(e) }
  })
  router.put('/api/admin/model-retry', auth, adminOnly, async (req, res) => {
    try { res.json(await shown(await deps.saveSettings(tenant(), req.body, req.user.id, req))) }
    catch (e) { res.status(e.status || 500).json({ error: e.status ? e.message : '설정을 저장하지 못했어요.' }) }
  })
  router.get(base, access, (req, res) => {
    const p = req.retryPolicy
    res.json({ enabled: !!p, external: p?.external === true, providers: p?.providers || [], externalFirst: !!p?.externalFirst })
  })
  router.post(base + '/:id', access, async (req, res) => {
    const id = req.params.id.toLowerCase()
    const { text, job, external } = req.body || {}
    if (!req.retryPolicy) return res.sendStatus(403)
    if (!validId(id) || !validJob(job) || typeof text !== 'string' || !text.trim() || text.length > 4000) return res.sendStatus(400)
    const abort = new AbortController()
    res.once('close', () => abort.abort())
    const result = await executeRetry(deps, { user: req.user, id, job, text, external, signal: abort.signal, policy: req.retryPolicy })
    return result ? res.json(result) : res.sendStatus(409)
  })

  router.get(base + '/:id', access, async (req, res) => {
    if (!validId(req.params.id)) return res.sendStatus(400)
    const [row] = await q(`select state from pro_model_retry where ${key}`, [tenant(), req.user.id, req.params.id.toLowerCase()])
    return row ? res.json({ state: row.state }) : res.sendStatus(404)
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
    const name = `${chatJob(job) ? 'answer' : 'extract'}-${job}-${randomUUID()}`
    const dir = await mkdtemp(join(tmpdir(), 'retry-skill-'))
    try {
      await writeFile(join(dir, 'SKILL.md'), markdown(job, method, name), { mode: 0o600 })
      await save(req.user, dir, name)
    } catch {
      // The skill was not saved: back to the same pending candidate (same recipe hash), so the owner can approve again
      // instead of a run left in 'saving' that no button can finish.
      await q(`update pro_model_retry set state='pending' where ${key} and state='saving'`, args).catch(() => {})
      return res.status(500).json({ state: 'pending', error: '스킬을 저장하지 못했어요. 다시 승인해 주세요.' })
    } finally {
      await rm(dir, { recursive: true, force: true })
    }
    await q(`update pro_model_retry set state='saved',saved_at=current_timestamp,skill=$4 where ${key} and state='saving'`, [...args, name])
    res.json({ state: 'saved', name })
  })
  router.use([base, '/api/admin/model-retry'], (err, req, res, next) => {
    if (res.headersSent) return next(err)
    res.status(500).json({ error: '작업 상태를 확인하지 못했어요.' })
  })
  return router
}
