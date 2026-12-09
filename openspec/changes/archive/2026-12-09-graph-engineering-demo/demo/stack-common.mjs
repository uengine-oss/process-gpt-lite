// 데모 A · B 가 함께 쓰는 스택 조각 — 제품 코드는 고치지 않는다. 자기 BFF 는 저장소의 e2e/lib/localStack.js(graph: true — 회사 그래프는 BFF 안의
// 메모리 대역 server/test/fixtures/graphBoot.mjs, 나머지는 실제 BFF · 로컬 Supabase)로 띄운다.
//   - 모델 중계: 모든 모델 호출을 회사 게이트웨이로. 주소 · 키는 DEMO_REAL_ENV(개발 .env 파일 경로)의 PRO_LLM_BASE_URL · PRO_LLM_API_KEY · PRO_LLM_MODEL 을
//     이 프로세스 안에서만 읽는다(출력 · 저장하지 않음). 호출마다 무엇을 위한 것인지(시스템 프롬프트 앞부분) · 상태 · 걸린 시간만 남긴다.
//   - 웹: 고정 빌드(vite build → DEMO_SCRATCH/dist-<이름>)를 vite preview 로 — 녹화 도중 HMR 없음.
//   - 정리: 데모 테넌트의 행(tenant_id 가 있는 모든 테이블)과 데모 사람의 행(user_id 가 있는 모든 테이블)을 지우고 남은 행을 센다.
import http from 'node:http'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { spawn, execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { createRequire } from 'node:module'

const here = path.dirname(fileURLToPath(import.meta.url))
export const REPO = path.resolve(here, '../../../..')
export const SCRATCH = process.env.DEMO_SCRATCH || path.join(os.tmpdir(), 'graph-engineering-demo')
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

// ---------- the real model through the company gateway ----------
export function realModel() {
  const file = process.env.DEMO_REAL_ENV
  if (!file || !fs.existsSync(file)) throw new Error('DEMO_REAL_ENV: the dev .env with PRO_LLM_BASE_URL · PRO_LLM_API_KEY · PRO_LLM_MODEL')
  const text = fs.readFileSync(file, 'utf8')
  const real = Object.fromEntries(text.split('\n').filter((l) => /^PRO_LLM_(BASE_URL|API_KEY|MODEL)=/.test(l)).map((l) => { const i = l.indexOf('='); return [l.slice(0, i), l.slice(i + 1).trim().replace(/^["']|["']$/g, '')] }))
  return { base: real.PRO_LLM_BASE_URL, key: real.PRO_LLM_API_KEY, model: real.PRO_LLM_MODEL || 'frentis-ai-model' }
}
const tagOf = (b) => String(b.messages?.find((m) => m.role === 'system')?.content || b.messages?.[0]?.content || '').replace(/\s+/g, ' ').slice(0, 90)
export function startModel(port, calls = []) {
  const real = realModel()
  const srv = http.createServer((req, res) => {
    let raw = ''
    req.on('data', (c) => { raw += c })
    req.on('end', async () => {
      let b = {}
      try { b = JSON.parse(raw) } catch { /* not json */ }
      if (req.method === 'GET') { res.writeHead(200, { 'content-type': 'application/json' }); return res.end(JSON.stringify({ data: [{ id: real.model }] })) }
      const t0 = Date.now()
      const one = { at: new Date().toISOString(), path: req.url, tag: tagOf(b), logprobs: !!b.logprobs, stream: !!b.stream }
      calls.push(one)
      try {
        const r = await fetch(`${real.base.replace(/\/$/, '')}${req.url.replace(/^\/v1/, '')}`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${real.key}` }, body: JSON.stringify({ ...b, model: real.model }) })
        one.status = r.status; one.ms = Date.now() - t0
        res.writeHead(r.status, { 'content-type': r.headers.get('content-type') || 'application/json' })
        if (b.stream && r.body) { for await (const chunk of r.body) res.write(chunk); res.end() } else res.end(await r.text())
      } catch (e) {
        one.status = 502; one.error = e.message
        res.writeHead(502, { 'content-type': 'application/json' }); res.end(JSON.stringify({ error: { message: e.message } }))
      }
    })
  })
  return new Promise((ok, no) => srv.once('error', no).listen(port, '127.0.0.1', () => ok(Object.assign(srv, { model: real.model, calls }))))
}

// ---------- the fixed web build, served by vite preview ----------
export function build(name) {
  const dist = path.join(SCRATCH, `dist-${name}`)
  const head = execFileSync('git', ['-C', REPO, 'rev-parse', 'HEAD']).toString().trim()
  const stamp = path.join(dist, '.built-from')
  if (fs.existsSync(stamp) && fs.readFileSync(stamp, 'utf8').trim() === head && process.env.FORCE_BUILD !== '1') return { dist, head }
  fs.rmSync(dist, { recursive: true, force: true })
  execFileSync(process.execPath, [path.join(REPO, 'node_modules/vite/bin/vite.js'), 'build', '--outDir', dist, '--emptyOutDir'], { cwd: REPO, stdio: 'inherit' })
  fs.writeFileSync(stamp, head)
  return { dist, head }
}
export async function preview(dist, port, apiPort, logs, waitFor) {
  const p = spawn(process.execPath, [path.join(REPO, 'node_modules/vite/bin/vite.js'), 'preview', '--outDir', dist, '--port', String(port), '--strictPort', '--host', '127.0.0.1'],
    { cwd: REPO, env: { ...process.env, PRO_API_TARGET: `http://127.0.0.1:${apiPort}` }, stdio: ['ignore', 'pipe', 'pipe'] })
  for (const s of [p.stdout, p.stderr]) s.on('data', (d) => logs.push(`[preview] ${d}`))
  await waitFor(async () => (await fetch(`http://127.0.0.1:${port}/process-map`).catch(() => null))?.ok, 60000, 'vite preview')
  return p
}

export function portsFree(ports) {
  for (const [k, p] of Object.entries(ports)) {
    try { execFileSync('lsof', ['-nP', `-iTCP:${p}`, '-sTCP:LISTEN'], { stdio: 'ignore' }); throw new Error(`port ${p} (${k}) is taken`) } catch (e) { if (/is taken/.test(e.message)) throw e }
  }
}

// ---------- the demo tenant's rows ----------
const colTables = (q, col) => q(`select c.table_name as t from information_schema.columns c join information_schema.tables t on t.table_name=c.table_name and t.table_schema=c.table_schema
                                 where c.column_name=$1 and c.table_schema='public' and t.table_type='BASE TABLE'`, [col]).then((r) => r.map((x) => x.t))
export async function cleanTenant(q, tenant, ids = []) {
  const tables = (await colTables(q, 'tenant_id')).filter((t) => t !== 'tenants')
  const userTables = await colTables(q, 'user_id')
  if (ids.length) await q('delete from pro_messages where thread_id in (select id from pro_threads where user_id::text = any($1))', [ids]).catch(() => {})
  for (let pass = 0; pass < 3; pass++) {
    for (const t of tables) await q(`delete from "${t}" where tenant_id=$1`, [tenant]).catch(() => {})
    if (ids.length) for (const t of userTables) await q(`delete from "${t}" where user_id::text = any($1)`, [ids]).catch(() => {})
  }
  await q('delete from tenants where id=$1', [tenant]).catch(() => {})
}
export async function leftRows(q, tenant, ids = []) {
  const left = {}
  for (const t of await colTables(q, 'tenant_id')) {
    const col = t === 'tenants' ? 'id' : 'tenant_id'
    const [r] = await q(`select count(*)::int as n from "${t}" where ${col}=$1`, [tenant]).catch(() => [{ n: 0 }])
    if (r.n) left[t] = r.n
  }
  const [tn] = await q('select count(*)::int as n from tenants where id=$1', [tenant])
  if (tn.n) left.tenants = tn.n
  if (ids.length) {
    for (const t of await colTables(q, 'user_id')) {
      const [r] = await q(`select count(*)::int as n from "${t}" where user_id::text = any($1)`, [ids]).catch(() => [{ n: 0 }])
      if (r.n) left[`${t}(user)`] = r.n
    }
  }
  return left
}
// the demo people's sign-in accounts too (auth.users and the users rows of every tenant) — after the tenant's rows
export async function dropAccounts(q, emails) {
  const ids = (await q(`select id::text as id from auth.users where email = any($1)`, [emails])).map((r) => r.id)
  if (!ids.length) return 0
  for (const t of await colTables(q, 'user_id')) await q(`delete from "${t}" where user_id::text = any($1)`, [ids]).catch(() => {})
  await q('delete from users where id::text = any($1)', [ids]).catch(() => {})
  await q('delete from auth.identities where user_id::text = any($1)', [ids]).catch(() => {})
  await q('delete from auth.sessions where user_id::text = any($1)', [ids]).catch(() => {})
  await q('delete from auth.refresh_tokens where user_id = any($1)', [ids]).catch(() => {})
  await q('delete from auth.users where id::text = any($1)', [ids]).catch(() => {})
  return ids.length
}
// a pool of this process on the server's own DB settings (local development DB only)
export async function dbOf() {
  const { config } = await import(path.join(REPO, 'server/config.js'))
  if (!['127.0.0.1', 'localhost', '::1'].includes(String(config.db.host))) throw new Error(`DB host ${config.db.host} is not this machine — the demo writes to the local development DB only`)
  const pg = createRequire(path.join(REPO, 'server/package.json'))('pg')
  const db = new pg.Pool({ ...config.db, max: 2 })
  return { q: async (sql, params = []) => (await db.query(sql, params)).rows, end: () => db.end() }
}
