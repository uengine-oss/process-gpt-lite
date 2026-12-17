// Run explicitly with initdb/pg_ctl in PATH. Private socket-only database, no .env or model provider.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { retryForChat } from '../lib/modelRetryRuns.js'

test('실제 runTurn · 임시 PostgreSQL에서 재시도, 중복 방지, 답 멈추기', { timeout: 30000 }, async t => {
  const dir = mkdtempSync(join(tmpdir(), 'mrpg-'))
  const db = join(dir, 'pg')
  const pg = (cmd, args) => execFileSync(cmd, args, { env: { PATH: process.env.PATH, HOME: dir } })
  const port = 19529
  let pool, started = false
  t.after(async () => {
    await pool?.end()
    if (started) pg('pg_ctl', ['-D', db, 'stop'])
    rmSync(dir, { recursive:true, force:true })
  })
  pg('initdb', ['-U', 'postgres', '-A', 'trust', '-E', 'UTF8', '--locale=C', '-D', db])
  pg('pg_ctl', ['-D', db, '-l', join(dir, 'server.log'), '-o', `-p ${port} -k ${dir} -h ''`, 'start'])
  started = true
  const hook = registerHooks({ load(url, context, next) {
    if (url !== new URL('../config.js', import.meta.url).href) return next(url, context)
    const src = readFileSync(new URL(url), 'utf8')
    return { format:'module', shortCircuit:true, source:src.slice(0, src.indexOf('const local =')) +
      `const get = (k, d) => (${JSON.stringify({ PRO_DB_HOST:dir, PRO_DB_PORT:port, SERVICE_ROLE_KEY:'test', PRO_TENANT_ID:'retry-test' })})[k] ?? d\n` +
      src.slice(src.indexOf('export function withDefaults')) }
  } })
  t.after(() => hook.deregister())
  t.mock.method(globalThis, 'fetch', async () => { throw Error('no network in this test') })
  const { config } = await import('../config.js')
  assert.equal(config.db.host, dir)
  const supa = await import('../lib/supa.js')
  pool = supa.pool
  const { q } = supa
  await q('create role anon; create role authenticated;')
  await q(readFileSync(new URL('../sql/001_pro.sql', import.meta.url), 'utf8').split('create table if not exists pro_actions')[0])
  await q(readFileSync(new URL('../sql/090_model_retry.sql', import.meta.url), 'utf8'))
  const { runTurn, stopTurns } = await import('../lib/agent.js')
  const user = { id: crypto.randomUUID() }
  const [room] = await q("insert into pro_threads(user_id, kind) values ($1,'chat') returning *", [user.id])
  const body = { text: '새 기능 출시 안내를 작성해 줘', modelRetry: { job:'draft', external:true } }
  const calls = []
  const policy = { limit:2, budget:1, external:true, models:[{id:'local',local:true,maxCost:0},{id:'haiku',local:false,maxCost:1}] }
  const deps = { q, tenant: () => config.tenantId,
    async call(opts) {
      calls.push(opts.model)
      assert.equal(opts.tools, undefined)
      assert.equal(opts.messages[1].content, body.text)
      return { finish:'stop', content: JSON.stringify(opts.model === 'local' ? {status:'incomplete'} :
        {status:'ok',sections:{ '초안':'이번 주 새 기능을 공개합니다.', '검토할 점':'일정 확인' }}) }
    } }
  const run = (clientId) => runTurn({ user, threadId:room.id, text:body.text, clientId,
    disconnect:new AbortController().signal, retry:retryForChat(deps, user, room, body, clientId, policy) })
  const id = crypto.randomUUID()
  const results = await Promise.all([run(id), run(id)])
  assert.equal(results.filter(x => x.duplicate).length, 1)
  assert.equal(results.find(x => x.content).content.modelRetry.state, 'pending')
  assert.deepEqual(calls, ['local','haiku'])
  assert.equal((await q('select * from pro_messages')).length, 2)
  const begin = Promise.withResolvers()
  deps.call = async ({signal, model}) => {
    calls.push(model)
    begin.resolve()
    await new Promise(resolve => signal.addEventListener('abort', resolve, {once:true}))
    throw Error('cancelled')
  }
  const second = run(crypto.randomUUID())
  await begin.promise
  assert.equal((await stopTurns({user, threadId:room.id})).stopped, 1)
  const aborted = await second
  assert.equal(aborted.content.stopped, true)
  assert.equal(aborted.content.modelRetry.state, 'stopped')
  assert.deepEqual(calls, ['local','haiku','local'])
  assert.equal((await q('select status from pro_threads'))[0].status, null)
  assert.equal(globalThis.fetch.mock.callCount(), 0)

  // 보관 기한(회사 설정, 기본 90일): 지난 기록은 지우고 저장된(스킬이 된) 기록은 남긴다 — 회사마다 자기 기한
  const { sweepExpired, saveSettings, settingsOf } = await import('../lib/modelRetrySettings.js')
  await q('delete from pro_model_retry')
  assert.equal((await settingsOf(q, 'short')).enabled, false)
  await saveSettings(q, 'short', { enabled: false, retentionDays: 30 }, null)
  assert.equal((await settingsOf(q, 'short')).retentionDays, 30)
  const old = (tenant, run, state, days) => q(`insert into pro_model_retry(tenant_id,user_id,run_id,job,state,created_at)
    values ($1,'a',$2,'plan',$3, now() - make_interval(days => $4))`, [tenant, run, state, days])
  for (const [tenant, days] of [['short', 45], ['default', 45], ['default', 120]])
    for (const state of ['pending', 'done', 'stopped', 'rejected', 'saving', 'saved']) await old(tenant, `${days}-${state}`, state, days)
  assert.equal(await sweepExpired(q), 10)
  const left = (await q('select tenant_id, run_id from pro_model_retry order by 1,2')).map(r => `${r.tenant_id}:${r.run_id}`)
  assert.deepEqual(left, ['default:120-saved', ...['done','pending','rejected','saved','saving','stopped'].map(s => `default:45-${s}`), 'short:45-saved'])
  assert.equal(await sweepExpired(q), 0)
})
