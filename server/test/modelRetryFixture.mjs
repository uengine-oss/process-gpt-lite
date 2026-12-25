import express from 'express'
import { AsyncLocalStorage } from 'node:async_hooks'
import { DatabaseSync } from 'node:sqlite'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { retryForChat } from '../lib/modelRetryRuns.js'
import { openStream } from '../lib/sse.js'
import { modelRetryRoutes } from '../routes/modelRetry.js'

import { policyOf, STEPS, checkSettings } from '../lib/modelRetry.js'

// the company settings the fixture's companies have (one · two on, all four steps; three · others off — no row)
export const settings = { enabled: true, budget: 6, retentionDays: 90,
  steps: STEPS.map((s, i) => ({ key: s.key, model: ['local', 'mid', 'haiku', 'opus'][i], maxCost: i, on: true })) }
export const policy = policyOf(settings)
export const models = policy.models
export function fixture() {
  const app = express()
  const db = new DatabaseSync(':memory:')
  const ddl = readFileSync(new URL('../sql/090_model_retry.sql', import.meta.url), 'utf8').split('alter table')[0]
  db.exec(ddl)
  db.exec(ddl)
  const q = async (sql, values) => {
    const params = []
    const stmt = db.prepare(sql.replace(/\$(\d+)/g, (_, n) => { params.push(values[n - 1]); return '?' }))
    return stmt.all(...params)
  }
  const calls = [], skills = new Map()
  const context = new AsyncLocalStorage()
  const auth = (req, res, next) => { req.user = { id: req.get('x-test-user') || 'a' }; context.run(req.get('x-test-tenant') || 'one', next) }
  const deps = {
    tenant: () => context.getStore(),
    settings: async (tenant) => (['one', 'two'].includes(tenant) ? structuredClone(settings) : { enabled: false }),
    saveSettings: async (tenant, input) => checkSettings(input),
    isAdmin: async (user) => user.id === 'a',
    q,
    async call(opts) {
      calls.push(opts)
      if (opts.messages[0].content.includes('계획 수립')) {
        const good = opts.model !== 'local' || opts.messages[0].content.includes('목표와 제약')
        const next = opts.messages[1].content.includes('회고')
        const sections = next
          ? { 목표: '시제품 사용성 회고', '실행 순서': '팀별 관찰 기록을 모은 뒤 개선 항목에 우선순위를 매깁니다.', '완료 조건': '개선 항목별 담당자와 검증 날짜 확정' }
          : { 목표: '금요일 시제품 공개 준비', '실행 순서': '수요일에 핵심 기능을 점검하고 목요일에 시연을 진행합니다.', '완료 조건': '담당자별 점검표와 공개 승인 확인' }
        if (!good) delete sections['완료 조건']
        return { finish: 'stop', content: JSON.stringify({ status: 'ok', sections }) }
      }
      const content = opts.model === 'local' && !opts.messages[0].content.includes('문장별')
        ? '{"items":["없는 인용"]}' : JSON.stringify({ items: [opts.messages[1].content.split('\n')[0]] })
      return { finish: 'stop', content }
    },
    async save(user, dir, name) { skills.set(name, readFileSync(join(dir, 'SKILL.md'), 'utf8')) },
    async readPrivate(user, name) { return skills.get(name) },
  }
  app.use(express.json())
  app.use(modelRetryRoutes(auth, deps))
  app.get('/api/skills', (_, res) => res.json([]))
  app.get('/api/folders/skills', (_, res) => res.json([...skills.keys()].map(name => ({ name, visibility: 'private', mine: true, folder: { slug: name, description: '핵심 문장 추출' } }))))
  const lines = []
  app.post('/api/threads/chat/messages', auth, async (req, res) => {
    const run = retryForChat(deps, req.user, { user_id: 'a', kind: 'chat' }, req.body, req.body.clientId, policyOf(await deps.settings(deps.tenant())))
    if (!run) return res.sendStatus(403)
    const { send, end } = openStream(res)
    const content = await run({ signal: new AbortController().signal, onClaim() { lines.push({ text: req.body.text }) } })
    lines.push(content)
    send('done', { content })
    end()
  })
  app.get('/api/threads/chat/messages', (_, res) => res.json(lines))
  return { app, calls, skills, db, deps, lines }
}
