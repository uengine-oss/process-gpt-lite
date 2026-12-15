import express from 'express'
import { AsyncLocalStorage } from 'node:async_hooks'
import { DatabaseSync } from 'node:sqlite'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { modelRetryRoutes } from '../routes/modelRetry.js'

export const models = ['local', 'haiku', 'sonnet', 'opus'].map((id, i) => ({ id, local: !i, maxCost: i }))
export const policy = { models, budget: 6, external: true, limit: 4 }
export function fixture() {
  const app = express()
  const db = new DatabaseSync(':memory:')
  const ddl = readFileSync(new URL('../sql/087_model_retry.sql', import.meta.url), 'utf8').split('alter table')[0]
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
    policy: () => JSON.stringify(['one', 'two'].flatMap(tenant => ['a', 'b'].map(user => ({ tenant, user, ...policy })))),
    q,
    async call(opts) {
      calls.push(opts)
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
  return { app, calls, skills, db }
}
