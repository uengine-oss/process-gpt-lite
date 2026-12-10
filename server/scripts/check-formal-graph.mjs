// 정식 프로세스(PR #161 · 스펙 openspec/specs/process-map-formal)의 Cypher 를 실제 Ontological 엔진에서 확인한다 — 손으로 돌리는 점검(opt-in).
// 회사 그래프를 제품의 쓰기 길로만 채우고(재료로 새 프로세스 → Classic 옮기기 작업 → 단계 설정 → 레인 → 채택 → 지우고 다시 옮기기), 새 길마다
// 실제 Express 라우트를 부른다(routes/ontologyFormal.js · ontologyLanes.js · ontology.js, 로그인만 헤더 대역 — index.js 는 띄우지 않는다).
// DB 는 이 컴퓨터의 Supabase(새 회사 하나, 끝나면 그 회사의 행과 그래프를 모두 지움). 모델은 부르지 않는다. 사람 · 회사는 지어낸 것.
//   묶음: schema(Task.done · 옛 그래프 올리기 · 시계) · material · material.suggestion(materials:[…]) · classic.list/plan/apply/reapply ·
//         settings(체크포인트 하나) · fold(옛 정의의 done 합치기 — 조건부 쓰기) · lanes · bpmn · simulate · adopt · classic.again(바뀐 정의 다시 옮기기 — reimported) · remove+re-move ·
//         clock-ahead(이 서버 시계가 한 시간 앞서도 — graphNow) · map-screen(시간) — 묶음마다 확인 항목, 그 묶음이 보낸 Cypher(문장 · 행 · 쓰기 수 · ms)
//   --parity: 같은 순서를 메모리 대역(test/fixtures/fakeGraph.mjs)으로 한 번 더 돌려(다른 회사) 묶음마다 응답을 맞대 본다
// Run (server/, 엔진이 있을 때만 — 없으면 알리고 끝남):
//   PRO_ONTOLOGY_BOLT_URL=bolt://127.0.0.1:7687 PRO_ONTOLOGY_USER=… PRO_ONTOLOGY_PASSWORD=… PRO_ONTOLOGY_INSTALL=bolt \
//     node scripts/check-formal-graph.mjs [--parity] [--rounds 5] [--note '<image · database>'] [--out ../openspec/specs/process-map-formal/e2e/results/real-engine.txt]
// 출력에는 비밀(암호 · 주소의 계정)도 실제 사람 이름도 없다.
process.env.DOTENV_CONFIG_QUIET = 'true'
import { spawnSync } from 'node:child_process'
import crypto from 'node:crypto'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const here = fileURLToPath(import.meta.url)
const argOf = (k, d) => { const i = process.argv.indexOf(k); return i > 0 && process.argv[i + 1] && !process.argv[i + 1].startsWith('--') ? process.argv[i + 1] : d }
const has = (k) => process.argv.includes(k)
const FAKE = has('--fake')
if (!FAKE && !process.env.PRO_ONTOLOGY_BOLT_URL) {
  console.error('check-formal-graph: PRO_ONTOLOGY_BOLT_URL is not set — this check needs a real Ontological engine (Bolt). Nothing was run.')
  process.exit(2)
}
// (the store is wrapped to see each statement — node:test module mocks)
if (!process.execArgv.includes('--experimental-test-module-mocks')) {
  const r = spawnSync(process.execPath, ['--experimental-test-module-mocks', '--disable-warning=ExperimentalWarning', ...process.execArgv, here, ...process.argv.slice(2)], { stdio: 'inherit', env: process.env })
  process.exit(r.status ?? 1)
}

const TENANT = argOf('--tenant', `pfcheck-${crypto.randomBytes(3).toString('hex')}`)
const ROUNDS = Math.max(1, Number(argOf('--rounds', '5')) || 5)
const OUT = argOf('--out', null)
const JSON_OUT = argOf('--json', null)
delete process.env.PRO_TENANT_FROM_HEADER
Object.assign(process.env, {
  PRO_BACKGROUND: '0', PRO_TENANT_ID: TENANT, PRO_TENANT_HOSTS: '', PRO_ONTOLOGY_WORKER: '0', PRO_CONTEXT_ROUTER_URL: '', PRO_JUDGE_URL: '', PRO_EMBED_URL: '',
  PRO_LLM_BASE_URL: 'http://127.0.0.1:9/v1', PRO_LLM_API_KEY: 'test', PRO_LLM_KEYS: 'off', PRO_SCENARIOS: 'off',
  ...(FAKE ? { PRO_ONTOLOGY_BOLT_URL: 'bolt://fake.invalid:7687' } : {}),
})

const lines = []
const say = (s = '') => { lines.push(s); if (!JSON_OUT) console.log(s) }

// ---------- the store: real (each statement recorded) or the stand-in ----------
const { mock } = await import('node:test')
const storeUrl = new URL('../lib/ontology/store.js', import.meta.url).href
let FG = null, realCypher = null, realReadGraph = null
const calls = []
let group = 'setup'
const isWrite = (qy) => /\b(CREATE|MERGE|SET|DELETE|REMOVE)\b/.test(qy) && !/^CALL og_outside\./.test(qy)
const norm = (qy) => String(qy).replace(/\s+/g, ' ').trim()
if (FAKE) {
  const { fakeGraph } = await import('../test/fixtures/fakeGraph.mjs')
  FG = await fakeGraph(mock)
} else {
  const real = await import(storeUrl)
  realCypher = real.cypher
  realReadGraph = real.readGraph
  const recorded = async (query, params = {}, meta = {}, ...rest) => {
    const t0 = performance.now()
    const c = { group, q: norm(query), write: isWrite(norm(query)), ms: 0, rows: 0, err: null, validFrom: meta?.validFrom || null }
    calls.push(c)
    try { const r = await real.cypher(query, params, meta, ...rest); c.rows = r.length; return r } catch (e) { c.err = String(e.message).slice(0, 300); throw e } finally { c.ms = performance.now() - t0 }
  }
  // (readGraph sends its 15 reads itself — one line per call here, its statements in Server-Timing)
  const readGraphRec = async (at = {}) => {
    const t0 = performance.now()
    const c = { group, q: 'readGraph() — MATCH (t:Task) RETURN t · NEXT · End · Process · Event · TRIGGERS · RAISES · STARTS_ON · HAS_TASK · Role · PERFORMED_BY · Performer · PLAYS · OF_ROLE · Way · Meta', write: false, ms: 0, rows: 0, err: null }
    calls.push(c)
    try { const g = await real.readGraph(at); c.rows = g.tasks.length; return g } catch (e) { c.err = String(e.message).slice(0, 300); throw e } finally { c.ms = performance.now() - t0 }
  }
  mock.module(storeUrl, { namedExports: { ...real, cypher: recorded, readGraph: readGraphRec } })
}
const store = await import(storeUrl)

const { config } = await import('../config.js')
if (!['127.0.0.1', 'localhost', '::1'].includes(String(config.db.host))) {
  console.error(`check-formal-graph: DB host is not this machine — the check writes rows of a throwaway company to the local development DB only`)
  process.exit(2)
}
const { q, pool } = await import('../lib/supa.js')
const { withTenant } = await import('../lib/tenant.js')
const { classicKey, classicOps } = await import('../lib/ontology/classic.js')
const { actId } = await import('../lib/ontology/run.js')
const { QUOTE_DEF } = await import('../test/fixtures/classicQuote.mjs')

const DEF = 'hanbit_quote', DEF2 = 'pfc_purchase'
const KEY = classicKey(TENANT, DEF)
const PURCHASE_DEF = () => ({
  processDefinitionId: DEF2, processDefinitionName: '구매 요청', description: '부품 구매 요청부터 발주까지',
  roles: [{ name: '영업', endpoint: '', resolutionRule: '' }, { name: '대표', endpoint: '', resolutionRule: '' }, { name: '재무', endpoint: '', resolutionRule: '' }],
  events: [{ id: 'start', name: '시작', type: 'startEvent' }, { id: 'end', name: '끝', type: 'endEvent' }], gateways: [],
  activities: [
    { id: 'req', name: '구매 요청서 작성', role: '영업', type: 'userTask', agentMode: 'none', description: '필요한 부품과 수량을 적어요.' },
    { id: 'ceo', name: '대표 승인', role: '대표', type: 'userTask', agentMode: 'none' },
    { id: 'po', name: '발주', role: '재무', type: 'userTask', agentMode: 'none' },
  ],
  sequences: [{ id: 's1', source: 'start', target: 'req' }, { id: 's2', source: 'req', target: 'ceo' }, { id: 's3', source: 'ceo', target: 'po' }, { id: 's4', source: 'po', target: 'end' }],
})

// ---------- people and rows (SQL — the graph is only written by the product below) ----------
const users = {}
async function person(label, name, { admin = false } = {}) {
  const id = crypto.randomUUID()
  const u = { id, email: `pfc-${id.slice(0, 8)}@lite.example`, name, label }
  users[label] = u
  await q(`insert into users (id, email, username, tenant_id, is_admin) values ($1,$2,$3,$4,$5)`, [id, u.email, name, TENANT, admin])
  await q(`insert into pro_profile(user_id,name,email) values ($1,$2,$3) on conflict (user_id) do nothing`, [id, name, u.email])
  return u
}

// ---------- the routes, as the BFF mounts them ----------
let base = null, server = null
async function call(u, method, p, body) {
  if (!base) {
    const express = (await import('express')).default
    const { ontologyFormalRoutes } = await import('../routes/ontologyFormal.js')
    const { ontologyLaneRoutes } = await import('../routes/ontologyLanes.js')
    const { ontologyRoutes } = await import('../routes/ontology.js')
    const app = express()
    app.use(express.json({ limit: '2mb' }))
    const auth = (req, res, next) => {
      const me = Object.values(users).find((x) => x.id === req.headers['x-test-user'])
      if (!me) return res.status(401).json({ error: 'unauthorized' })
      req.user = { id: me.id, email: me.email, name: me.name }
      withTenant(TENANT, next)
    }
    app.use('/api', ontologyFormalRoutes(auth))
    app.use('/api', ontologyLaneRoutes(auth))
    app.use('/api', ontologyRoutes(auth))
    server = await new Promise((ok) => { const x = app.listen(0, '127.0.0.1', () => ok(x)) })
    base = `http://127.0.0.1:${server.address().port}/api`
  }
  const t0 = performance.now()
  const r = await fetch(`${base}${p}`, { method, headers: { 'x-test-user': u.id, 'content-type': 'application/json' }, body: body ? JSON.stringify(body) : undefined })
  const text = await r.text()
  const ms = performance.now() - t0
  const st = /cypher x(\d+)";dur=([\d.]+)/.exec(r.headers.get('server-timing') || '')
  let json = null
  try { json = JSON.parse(text) } catch { json = { raw: text.slice(0, 200) } }
  return { status: r.status, body: json, ms, cypherN: st ? Number(st[1]) : null, cypherMs: st ? Number(st[2]) : null }
}
const pathOf = (key, p) => `/ontology/processes/${encodeURIComponent(key)}/${p}`
const inT = (fn) => withTenant(TENANT, fn)
async function applyAndWait(u, ids, { again = null } = {}) {
  const r = await call(u, 'POST', '/ontology/classic/apply', { ids, ...(again ? { again } : {}) })
  if (r.status !== 200) return { status: r.status, body: r.body }
  const until = Date.now() + 180_000
  for (;;) {
    const j = await call(u, 'GET', `/ontology/jobs/${r.body.job}`)
    if (j.body?.status && j.body.status !== 'running') return { status: 200, body: j.body, ms: performance.now() }
    if (Date.now() > until) throw new Error(`job ${r.body.job} did not end`)
    await new Promise((ok) => setTimeout(ok, 150))
  }
}

// the graph as the product reads it (store.readGraph) — the fields the formal paths write
async function graphDump() {
  const g = await inT(() => (realReadGraph || store.readGraph)({}))
  const pick = (o, ks) => Object.fromEntries(ks.map((k) => [k, o[k] ?? null]))
  return {
    tasks: g.tasks.map((t) => pick(t, ['key', 'role', 'kind', 'status', 'n', 'pinned', 'definition_md', 'skills', 'checkpoints', 'outputs', 'autonomy', 'done', 'sources', 'proc', 'procs']))
      .sort((a, b) => a.key.localeCompare(b.key)),
    processes: g.processes.map((b) => pick(b, ['key', 'name', 'summary', 'status', 'kind', 'band', 'autonomy', 'tasks', 'entries', 'cases', 'theta', 'owner'])).sort((a, b) => a.name.localeCompare(b.name)),
    // (by the process's name — its key is the company's own)
    hasTask: g.hasTask.map((x) => ({ ...pick(x, ['from', 'to', 'n', 'share', 'entry_share']), of: g.processes.find((b) => b.key === x.from)?.name || '' }))
      .sort((a, b) => `${a.of}|${a.to}`.localeCompare(`${b.of}|${b.to}`)),
    next: g.edges.length,
    // (the order readGraph's MATCH (t:Task) RETURN t gives — no ORDER BY)
    order: g.tasks.map((t) => t.key),
  }
}
// (a raw property as the engine keeps it — the stand-in keeps the same value)
async function rawTask(key, prop) {
  if (FAKE) return FG.graph(TENANT).nodes.Task?.get(key)?.[prop] ?? null
  const [r] = await inT(() => realCypher(`MATCH (t:Task {key:$key}) RETURN t.${prop} AS v`, { key }))
  return r ? r.v : null
}

// ---------- groups ----------
const groups = []
const results = {}
let cur = null
async function run(name, fn, { realOnly = false } = {}) {
  if (realOnly && FAKE) return
  group = name
  cur = { name, checks: [], error: null, t0: performance.now(), w0: FAKE ? FG.writes(TENANT) : 0 }
  try { results[name] = await fn() } catch (e) { cur.error = String(e.stack || e.message).split('\n').slice(0, 3).join(' | ') }
  cur.ms = performance.now() - cur.t0
  cur.fakeWrites = FAKE ? FG.writes(TENANT) - cur.w0 : null
  groups.push(cur)
  group = 'between'
}
const check = (name, ok, detail = '') => { cur.checks.push({ name, ok: !!ok, detail: ok ? '' : String(detail).slice(0, 400) }); return ok }
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b)
const writesIn = (name) => calls.filter((c) => c.group === name && c.write).length

const T0 = Date.now()
let procPurchase = null, procSuggestion = null
const DEF3 = 'pfc_clock', KEY3 = classicKey(TENANT, DEF3)
try {
  // ---- setup ----
  await q('insert into tenants (id) values ($1) on conflict (id) do nothing', [TENANT])
  const boss = await person('admin', '김도현', { admin: true })
  const ha = await person('sales', '정하윤')
  const oh = await person('finance', '오세린')
  const mun = await person('ceo', '문태경')
  for (const [id, name, def] of [[DEF, '견적 요청 처리', QUOTE_DEF()], [DEF2, '구매 요청', PURCHASE_DEF()]]) {
    await q(`insert into proc_def (id, name, definition, tenant_id, type, isdeleted, saved_at) values ($1,$2,$3,$4,'bpmn',false, now() - interval '3 days')`, [id, name, def, TENANT])
  }
  await q(`insert into pro_role_assignments (tenant_id, proc_def_id, role, user_id) values ($1,'*','영업',$2), ($1,'*','재무',$3)`, [TENANT, ha.id, oh.id])
  await q(`insert into pro_local_devices (tenant_id, user_id, name, token_hash, caps, prefs) values ($1,$2,'영업 노트북',$3,$4,$5)`,
    [TENANT, ha.id, `pfc-${crypto.randomUUID()}`, { clis: { 'claude-code': { installed: true, loggedIn: true }, codex: { installed: true, loggedIn: true } } }, { enabled: true }])

  // ---- schema: the company graph with Task.done; a graph made before it gets the property ----
  await run('schema', async () => {
    const c = store.ontologyConfig()
    check('production install path (INSTALL=bolt, no admin SQL URL)', c.install === 'bolt' && !c.admin, `install=${c.install || '-'} admin=${c.admin ? 'set' : '-'}`)
    const t0 = performance.now()
    await store.ensureGraph(TENANT)
    const ensureMs = performance.now() - t0
    // a graph made with the schema before this branch (no Task.done), then the same ensure_graph Lite sends at its first statement
    const OLD = store.SCHEMA.map(([type, kind, props, temp]) => [type, kind, type === 'Task' ? props.filter(([p]) => p !== 'done') : props, temp])
    const out = { ensureMs: Math.round(ensureMs) }
    // the engine's own version (the gateway answers this in any graph)
    {
      const s0 = store.boltDriver().session({ database: store.graphName(TENANT) })
      try { const r = await s0.run('CALL og_outside.stats()'); const x = r.records[0]?.toObject() || {}; out.engine = `${x.version || '?'} (${x.commit || '?'}) · Postgres TLS ${x.pg_tls || '?'}` } catch (e) { out.engine = `unknown (${String(e.message).slice(0, 80)})` } finally { await s0.close() }
    }
    const drop = (s, g) => s.run('CALL og_outside.admin($fn, $args)', { fn: 'og_drop_graph', args: [g] }).catch((e) => { out[`drop_${g}`] = e.message })
    const up = `${store.graphName(TENANT)}_legacy`
    let s = store.boltDriver().session({ database: up })
    try {
      await store.ensureGraphOverBolt(up, OLD)
      await s.run(`CREATE (t:Task {key:'probe', name:'probe', status:'active', kind:'said', n:0})`)
      const t1 = performance.now()
      out.upgrade = await store.ensureGraphOverBolt(up, store.SCHEMA)
      out.upgradeMs = Math.round(performance.now() - t1)
      check('ensure_graph adds Task.done to a graph made without it', (out.upgrade?.properties_added || []).some((x) => /done/.test(JSON.stringify(x))), JSON.stringify(out.upgrade))
      await s.run('MATCH (t:Task {key:$key}) SET t.done=$done', { key: 'probe', done: '["완료 기준"]' })
      const r = await s.run('MATCH (t:Task {key:$key}) RETURN t.done AS done', { key: 'probe' })
      out.after = r.records[0]?.get('done') ?? null
      check('Task.done written and read back after the upgrade', out.after === '["완료 기준"]', JSON.stringify(out.after))
      out.again = await store.ensureGraphOverBolt(up, store.SCHEMA)
      check('a second ensure_graph adds nothing', !(out.again?.properties_added || []).length && !(out.again?.types_created || []).length, JSON.stringify(out.again))
    } finally { await drop(s, up); await s.close() }
    // what the engine says to a property a graph never declared (taskdef.js saveDefinition retries without done when the message names it)
    const raw = `${store.graphName(TENANT)}_undeclared`
    s = store.boltDriver().session({ database: raw })
    try {
      await store.ensureGraphOverBolt(raw, OLD)
      await s.run(`CREATE (t:Task {key:'probe', name:'probe', status:'active', kind:'said', n:0})`)
      try { await s.run('MATCH (t:Task {key:$key}) SET t.done=$done', { key: 'probe', done: '["x"]' }); out.undeclared = 'accepted' } catch (e) { out.undeclared = `refused: ${String(e.message).slice(0, 160)}` }
      const r = await s.run('MATCH (t:Task {key:$key}) RETURN t.done AS done', { key: 'probe' }).catch((e) => ({ records: [], err: e.message }))
      out.undeclaredRead = r.records?.[0]?.get('done') ?? r.err ?? null
      out.undeclaredThen = await store.ensureGraphOverBolt(raw, store.SCHEMA)
      check('an undeclared done: accepted (read back the same) or refused naming done', (out.undeclared === 'accepted' && out.undeclaredRead === '["x"]') || /done/i.test(out.undeclared), `${out.undeclared} · ${JSON.stringify(out.undeclaredRead)}`)
    } finally { await drop(s, raw); await s.close() }
    // the clocks: editmap createSaid writes a new process with validFrom = this server's clock, and its MATCH … CREATE HAS_TASK · classic.js
    // writeDrafts · taskdef saveDefinition then MATCH it — the engine reads a MATCH at the database's now, whatever validFrom a statement
    // carries, so a node made "in the future" (this clock ahead) is not there for them until the database's clock gets there
    const ck = `${store.graphName(TENANT)}_clock`
    s = store.boltDriver().session({ database: ck })
    try {
      await store.ensureGraphOverBolt(ck, store.SCHEMA)
      const skews = []
      for (let i = 0; i < 5; i++) {
        const a = Date.now()
        const r = await s.run('RETURN datetime() AS t')
        const b = Date.now()
        skews.push(Date.parse(String(r.records[0].get('t')).replace(/(\.\d{3})\d*/, '$1')) - (a + b) / 2)
      }
      out.skewMs = Math.round(skews.sort((x, y) => x - y)[2])
      // (negative: this server's clock is ahead of the database's)
      check('this server’s clock is not ahead of the database’s by more than 50 ms', out.skewMs > -50, `${out.skewMs} ms`)
      // graphNow (editmap.js — the time createSaid · removeSaid stamp) is Lite's database's now: the same clock as the engine's database in
      // production (one Supabase); here it is measured against the engine's
      const { graphNow } = await import('../lib/ontology/editmap.js')
      const gn = []
      for (let i = 0; i < 5; i++) {
        const a = await graphNow()
        const r = await s.run('RETURN datetime() AS t')
        const b = await graphNow()
        gn.push(Date.parse(String(r.records[0].get('t')).replace(/(\.\d{3})\d*/, '$1')) - (Date.parse(a) + Date.parse(b)) / 2)
      }
      out.graphNowMs = Math.round(gn.sort((x, y) => x - y)[2])
      check('graphNow() (Lite’s database) and the engine’s database agree within 50 ms', Math.abs(out.graphNowMs) < 50, `${out.graphNowMs} ms`)
      await s.run(`CREATE (t:Task {key:'ahead', name:'ahead', status:'active', kind:'said', n:0})`, {}, { metadata: { validFrom: new Date(Date.now() + 5000).toISOString() } })
      const r = await s.run('MATCH (t:Task {key:$k}) SET t.definition_md=$md RETURN t.key AS k', { k: 'ahead', md: 'x' }, { metadata: { validFrom: new Date(Date.now() + 5100).toISOString() } })
      out.futureMatch = r.records.length
      check('engine semantics (recorded): a MATCH reads at the database’s now — a node made 5 s ahead is not matched yet', out.futureMatch === 0, `matched ${out.futureMatch}`)
    } finally { await drop(s, ck); await s.close() }
    return out
  }, { realOnly: true })

  // ---- material: a Classic definition is not a material (400 — the Classic import links it); a new process with a time-made key from the
  //      definition's steps as a chat draft gives them (classic.js classicOps → POST /ontology/edit/apply) ----
  await run('material', async () => {
    const refused = await call(boss, 'POST', '/ontology/edit/material', { kind: 'classic', id: DEF2 })
    check('POST /ontology/edit/material refuses a Classic definition (400)', refused.status === 400, JSON.stringify(refused.body))
    const [row] = await q(`select id, name, description, type, definition from proc_def where tenant_id=$1 and id=$2`, [TENANT, DEF2])
    const p = { status: 200, body: { words: `「${row?.name}」을 말로 만든 프로세스로`, ops: classicOps(row || {}).ops, material: null, scope: 'new' } }
    const np = p.body?.ops?.find((x) => x.op === 'new_process')
    check('one new_process of 3 steps', np && np.args.steps.length === 3, JSON.stringify(p.body?.ops))
    const a = await call(boss, 'POST', '/ontology/edit/apply', { words: p.body?.words, ops: p.body?.ops })
    check('POST /ontology/edit/apply 200', a.status === 200, JSON.stringify(a.body))
    procPurchase = a.body?.proc?.key || null
    check('a said: process made', /^said:/.test(procPurchase || ''), procPurchase)
    const g = await graphDump()
    const b = g.processes.find((x) => x.key === procPurchase)
    check('the process is on the graph (제안, its 3 steps)', b && b.status === 'suggested' && eq(b.tasks, ['구매 요청서 작성', '대표 승인', '발주']), JSON.stringify(b))
    check('3 HAS_TASK from it', g.hasTask.filter((x) => x.from === procPurchase).length === 3)
    check('its steps are said tasks', ['구매 요청서 작성', '대표 승인', '발주'].every((k) => g.tasks.find((t) => t.key === k)?.kind === 'said'))
    return { plan: { words: p.body?.words, ops: p.body?.ops, material: p.body?.material, scope: p.body?.scope }, apply: { applied: a.body?.applied?.map((x) => x.op), said: a.body?.said, steps: a.body?.steps }, graph: g }
  })

  // ---- material: a mining recommendation as materials:[…] (one material with steps and no words — no model), applied (a time-made key) ----
  await run('material.suggestion', async () => {
    const [sg] = await q(`insert into pro_mining_suggestions (tenant_id, pattern_key, process_id, name, summary, pattern) values ($1,'pfc','pfc',$2,$3,$4) returning id::text as id`,
      [TENANT, '입고 검수', '마이닝 추천', { main_variant: ['입고 확인', '검수 기록', '대금 청구'], steps: [{ activity: '입고 확인', role: '품질' }, { activity: '검수 기록', role: '품질' }, { activity: '대금 청구', role: '재무' }] }])
    const no = await call(ha, 'POST', '/ontology/edit/material', { materials: [{ kind: 'suggestion', id: sg.id }] })
    check('a member may not use a mining recommendation (403)', no.status === 403, JSON.stringify(no.body))
    const p = await call(boss, 'POST', '/ontology/edit/material', { materials: [{ kind: 'suggestion', id: sg.id }] })
    check('POST /ontology/edit/material {materials:[…]} 200', p.status === 200, JSON.stringify(p.body))
    const np = p.body?.ops?.find((x) => x.op === 'new_process')
    check('its steps in the pattern’s order, with their roles', eq(np?.args?.steps?.map((x) => [x.name, x.role]), [['입고 확인', '품질'], ['검수 기록', '품질'], ['대금 청구', '재무']]), JSON.stringify(np?.args?.steps))
    check('the materials it read', eq(p.body?.materials?.map((m) => [m.kind, m.name]), [['suggestion', '입고 검수']]), JSON.stringify(p.body?.materials))
    const a = await call(boss, 'POST', '/ontology/edit/apply', { words: p.body?.words, ops: p.body?.ops })
    check('POST /ontology/edit/apply 200', a.status === 200, JSON.stringify(a.body))
    procSuggestion = a.body?.proc?.key || null
    const g = await graphDump()
    const b = g.processes.find((x) => x.key === procSuggestion)
    check('the process is on the graph (제안, 3 steps, 3 HAS_TASK)', b?.status === 'suggested' && b.tasks.length === 3 && g.hasTask.filter((x) => x.from === procSuggestion).length === 3, JSON.stringify(b))
    return { plan: { words: p.body?.words, ops: p.body?.ops, materials: p.body?.materials?.map(({ id, ...m }) => m) }, apply: { applied: a.body?.applied?.map((x) => x.op), steps: a.body?.steps }, process: b }
  })

  // ---- Classic: list · plan (nothing written) ----
  await run('classic.list+plan', async () => {
    const g0 = await graphDump()
    const l = await call(boss, 'GET', '/ontology/classic')
    check('GET /ontology/classic 200', l.status === 200, JSON.stringify(l.body))
    const ids = (l.body?.defs || []).map((d) => [d.id, d.steps, d.linked, d.stale]).sort()
    check('both definitions listed, not moved yet', eq(ids, [[DEF, 6, false, false], [DEF2, 3, false, false]].sort()), JSON.stringify(ids))
    const p = await call(ha, 'POST', '/ontology/classic/plan', { ids: [DEF] })
    check('POST /ontology/classic/plan 200 (anyone)', p.status === 200, JSON.stringify(p.body))
    const x = p.body?.plans?.[0] || {}
    check('fixed key = classicKey(company, definition)', x.key === KEY, x.key)
    check('6 steps · one operation', x.steps === 6 && x.ops?.length === 1)
    check('merges: 대표 승인 is already on the company map', (x.merges || []).some((m) => m.kind === 'company' && m.task === '대표 승인'), JSON.stringify(x.merges))
    check('preview after: 5 new + 1 shared', (x.after?.tasks || []).length === 6, JSON.stringify(x.after?.tasks?.map((t) => [t.key, t.diff])))
    check('canApply false for a non-admin', p.body?.canApply === false)
    check('no graph write', FAKE ? FG.writes(TENANT) === cur.w0 : writesIn('classic.list+plan') === 0, writesIn('classic.list+plan'))
    check('the graph reads the same after', eq(await graphDump(), g0))
    return { defs: l.body?.defs?.map(({ savedAt, linkedAt, ...d }) => d).sort((a, b) => a.id.localeCompare(b.id)), plan: x, canApply: p.body?.canApply }
  })

  // ---- Classic: apply (a job — moveOne → applyEdit with the fixed key → drafts · lanes) ----
  await run('classic.apply', async () => {
    const j = await applyAndWait(boss, [DEF])
    check('job done', j.body?.status === 'done', JSON.stringify(j.body).slice(0, 300))
    const r = j.body?.detail?.results?.[0] || {}
    check('made · 6 steps', r.state === 'made' && r.steps === 6 && r.proc === KEY, JSON.stringify(r))
    const g = await graphDump()
    const b = g.processes.find((x) => x.key === KEY)
    check('the process on the graph, 제안, 6 steps, starts at 요청 접수', b && b.status === 'suggested' && b.tasks.length === 6 && eq(b.entries, ['요청 접수']), JSON.stringify(b))
    check('6 HAS_TASK from it', g.hasTask.filter((x) => x.from === KEY).length === 6)
    const draft = g.tasks.find((t) => t.key === '견적서 작성')
    check('the drafts are on the tasks as read now (definition_md · checkpoints)', /classic: hanbit_quote/.test(draft?.definition_md || '') && eq(draft?.checkpoints, ['단가는 지난 견적과 비교', '납기 기재']),
      JSON.stringify({ md: draft?.definition_md?.slice(0, 80), cp: draft?.checkpoints }))
    check('자료 조사 draft says runner agent', /runner: agent/.test(g.tasks.find((t) => t.key === '자료 조사')?.definition_md || ''))
    check('대표 승인 (the company task) is shared, not duplicated', g.tasks.filter((t) => t.key === '대표 승인').length === 1 && eq(g.tasks.find((t) => t.key === '대표 승인').procs?.slice().sort(), [KEY, procPurchase].sort()))
    const [link] = await q('select proc_key, state from pro_def_links where tenant_id=$1 and proc_def_id=$2', [TENANT, DEF])
    check('pro_def_links linked', link?.state === 'linked' && link.proc_key === KEY)
    return { result: r, graph: g }
  })

  // ---- Classic: apply again — nothing new ----
  await run('classic.reapply', async () => {
    const before = await graphDump()
    const j = await applyAndWait(boss, [DEF])
    const r = j.body?.detail?.results?.[0] || {}
    check('linked (already moved)', r.state === 'linked', JSON.stringify(r))
    const after = await graphDump()
    check('graph unchanged', eq(before, after))
    check('no graph write', FAKE ? FG.writes(TENANT) === cur.w0 : writesIn('classic.reapply') === 0, writesIn('classic.reapply'))
    return { result: r }
  })

  // ---- step settings: 체크포인트(완료 기준) — one list (taskdef setSettings → saveDefinition SET … t.checkpoints; t.done no longer written) ----
  await run('settings', async () => {
    const DONE = ['견적서.xlsx 첨부', '합계 금액 확인', '유효기간 기재']
    const ALL = ['단가는 지난 견적과 비교', '납기 기재', ...DONE]
    // (an older screen still sends done beside checkpoints: folded into checkpoints)
    const s1 = await call(boss, 'PUT', `/ontology/tasks/${encodeURIComponent('견적서 작성')}/settings`, { done: DONE, checkpoints: ['단가는 지난 견적과 비교', '납기 기재'] })
    check('PUT settings 200', s1.status === 200, JSON.stringify(s1.body))
    check('parsed.checkpoints: the one list (checkpoints, then done)', eq(s1.body?.parsed?.checkpoints, ALL) && s1.body?.parsed?.done === undefined, JSON.stringify(s1.body?.parsed))
    check('the definition has no done', !/^done:/m.test(s1.body?.definition || '') && /지난 견적 단가를 먼저 확인한다/.test(s1.body?.definition || ''), s1.body?.definition)
    const s2 = await call(boss, 'PUT', `/ontology/tasks/${encodeURIComponent('재무 검토')}/settings`, { done: ['마진 15% 이상'], runner: 'person' })
    check('PUT settings (재무 검토, done only) 200 → checkpoints', s2.status === 200 && eq(s2.body?.parsed?.checkpoints, ['마진 15% 이상']), JSON.stringify(s2.body))
    const s3 = await call(ha, 'PUT', `/ontology/tasks/${encodeURIComponent('재무 검토')}/settings`, { checkpoints: ['x'] })
    check('a non-admin gets 403', s3.status === 403)
    const raw = await rawTask('견적서 작성', 'checkpoints')
    check('Task.checkpoints kept as JSON text', raw === JSON.stringify(ALL), JSON.stringify(raw))
    check('Task.done not written', (await rawTask('견적서 작성', 'done')) == null, JSON.stringify(await rawTask('견적서 작성', 'done')))
    const g = await graphDump()
    check('readGraph: checkpoints, no done', eq(g.tasks.find((t) => t.key === '견적서 작성')?.checkpoints, ALL) && g.tasks.find((t) => t.key === '견적서 작성')?.done == null)
    const t = await call(ha, 'GET', `/ontology/tasks/${encodeURIComponent('견적서 작성')}`)
    check('GET /ontology/tasks/:key 200 with checkpoints', t.status === 200 && eq(t.body?.parsed?.checkpoints, ALL), JSON.stringify(t.body?.parsed))
    // (with the process the panel is on: what the step now runs as there — lanes.js effectiveFor, read through the map)
    const s4 = await call(boss, 'PUT', `/ontology/tasks/${encodeURIComponent('견적서 작성')}/settings?proc=${encodeURIComponent(KEY)}`, { checkpoints: ALL })
    check('PUT settings ?proc= → effective (task · role · mode)', s4.status === 200 && s4.body?.effective?.task === '견적서 작성' && s4.body?.effective?.role === '영업' && s4.body?.effective?.proc === KEY && typeof s4.body?.effective?.effectiveMode === 'string', JSON.stringify(s4.body?.effective))
    const errs = calls.filter((c) => c.group === 'settings' && c.err)
    check('no statement failed · none writes t.done', !errs.length && !calls.some((c) => c.group === 'settings' && /t\.done/.test(c.q)), JSON.stringify(errs))
    return { parsed1: s1.body?.parsed, parsed2: s2.body?.parsed, effective: s4.body?.effective, raw, task: g.tasks.filter((x) => ['견적서 작성', '재무 검토'].includes(x.key)), get: t.body?.parsed }
  })

  // ---- the fold job (taskdef.js foldJob — POST /ontology/checkpoints/fold): an old definition with done, as an earlier Lite wrote it, is written
  //      again with checkpoints only — the write conditional on the text read (WHERE t.definition_md = $old); again: nothing ----
  await run('fold', async () => {
    const KEYF = '구매 요청서 작성'
    const OLD = `---\nname: ${KEYF}\nkind: task\nrole: 영업\ncheckpoints:\n  - 부품 번호 기재\ndone:\n  - 부품 번호 기재\n  - "수량: 단위까지"\n---\n\n## 하는 일\n1. 요청서를 쓴다\n`
    await inT(() => store.cypher('MATCH (t:Task {key:$key}) SET t.definition_md=$md', { key: KEYF, md: OLD }, { reason: '옛 Lite 가 쓴 일 정의(점검)' }))
    const want = ['부품 번호 기재', '수량: 단위까지']
    const before = await call(ha, 'GET', `/ontology/tasks/${encodeURIComponent(KEYF)}`)
    check('read folded before the job (no migration run)', eq(before.body?.parsed?.checkpoints, want) && /^done:/m.test(before.body?.definition || ''), JSON.stringify(before.body?.parsed))
    const w0 = FAKE ? FG.writes(TENANT) : calls.filter((c) => c.write).length
    const r = await call(boss, 'POST', '/ontology/checkpoints/fold')
    check('POST fold 200 · folded 1', r.status === 200 && r.body?.folded === 1 && r.body?.raced === 0 && r.body?.tasks > 1, JSON.stringify(r.body))
    const md = await rawTask(KEYF, 'definition_md')
    check('the definition: checkpoints only, the body as it was', !/^done:/m.test(md || '') && /checkpoints:\n  - 부품 번호 기재\n  - "수량: 단위까지"/.test(md || '') && /## 하는 일\n1\. 요청서를 쓴다/.test(md || ''), md)
    check('Task.checkpoints: the folded list', (await rawTask(KEYF, 'checkpoints')) === JSON.stringify(want))
    check('one write (the conditional SET)', (FAKE ? FG.writes(TENANT) : calls.filter((c) => c.write).length) - w0 === 1)
    check('the conditional SET ran on the engine', FAKE || calls.some((c) => c.group === 'fold' && /WHERE t\.definition_md = \$old SET t\.definition_md=\$md, t\.checkpoints=\$cp RETURN t\.key AS key$/.test(c.q) && !c.err && c.rows === 1))
    const again = await call(boss, 'POST', '/ontology/checkpoints/fold')
    check('again: nothing to fold', again.status === 200 && again.body?.folded === 0, JSON.stringify(again.body))
    check('a non-admin gets 403', (await call(ha, 'POST', '/ontology/checkpoints/fold')).status === 403)
    // the text changed after it was read: no write (a person's save wins)
    const { foldOne } = await import('../lib/ontology/taskdef.js')
    const raced = await inT(() => foldOne({ key: KEYF, md: OLD }))
    check('a text read before a save: raced, nothing written', raced?.state === 'raced' && (await rawTask(KEYF, 'definition_md')) === md, JSON.stringify(raced))
    const [jobs] = await q(`select count(*)::int as n from pro_onto_jobs where tenant_id=$1 and kind='fold_checkpoints' and status='done'`, [TENANT])
    check('a job row per run', jobs.n === 2, JSON.stringify(jobs))
    return { first: r.body, again: again.body }
  })

  // ---- lanes (lanes.js — rolesOf reads the map through procGraph) ----
  await run('lanes', async () => {
    const p1 = await call(boss, 'PUT', pathOf(KEY, 'lanes'), { role: '영업', scope: 'process', mode: 'draft', agents: ['local:claude-code', 'local:codex', 'onto'], reason: '점검' })
    check('PUT 영업 (process) 200', p1.status === 200, JSON.stringify(p1.body))
    const p2 = await call(boss, 'PUT', pathOf(KEY, 'lanes'), { role: '재무', scope: 'company', mode: 'complete', agents: ['onto'] })
    check('PUT 재무 (company) 200', p2.status === 200, JSON.stringify(p2.body))
    const bad = await call(boss, 'PUT', pathOf(KEY, 'lanes'), { role: '영업', scope: 'process', mode: 'draft', agents: ['deepagents', 'onto'] })
    check('deepagents first → 400', bad.status === 400)
    const g = await call(ha, 'GET', pathOf(KEY, 'lanes'))
    check('GET lanes 200', g.status === 200, JSON.stringify(g.body))
    const lane = (r) => g.body?.lanes?.find((l) => l.role === r)
    check('a lane for each role of the process', eq((g.body?.lanes || []).map((l) => l.role).sort(), ['AI 리서처', '대표', '영업', '재무'].sort()), JSON.stringify(g.body?.lanes?.map((l) => l.role)))
    check('영업 from process · draft · 3 agents', lane('영업')?.from === 'process' && lane('영업')?.mode === 'draft' && lane('영업')?.agents?.length === 3)
    check('재무 from company', lane('재무')?.from === 'company')
    check('AI 리서처 (Classic agent role) lane draft moved over', lane('AI 리서처')?.from === 'process' && lane('AI 리서처')?.mode === 'complete', JSON.stringify(lane('AI 리서처')))
    return { lanes: g.body }
  })

  // ---- BPMN view (procbpmn processBpmn — reads only) ----
  await run('bpmn', async () => {
    const g0 = await graphDump()
    const c0 = Number((await q('select count(*) n from proc_def where tenant_id=$1', [TENANT]))[0].n)
    const r = await call(ha, 'GET', pathOf(KEY, 'bpmn'))
    check('GET bpmn 200', r.status === 200, JSON.stringify(r.body))
    check('entry 요청 접수', r.body?.entry === '요청 접수')
    check('tasks in order', eq(r.body?.tasks?.map((t) => t.key), ['요청 접수', '자료 조사', '견적서 작성', '재무 검토', '대표 승인', '고객 회신']), JSON.stringify(r.body?.tasks))
    check('element ids', (r.body?.tasks || []).every((t) => t.elementId === actId(t.key) && r.body.xml.includes(`id="${t.elementId}"`)))
    check('영업 lane label names the person', /name="영업 · 정하윤"/.test(r.body?.xml || ''))
    check('대표 lane warns no_person', r.body?.lanes?.find((l) => l.role === '대표')?.warn === 'no_person')
    const e = await call(ha, 'GET', `${pathOf(KEY, 'bpmn')}?entry=${encodeURIComponent('견적서 작성')}`)
    check('from 견적서 작성', e.status === 200 && e.body?.entry === '견적서 작성' && !e.body?.tasks?.some((t) => t.key === '요청 접수'))
    check('no proc_def saved', Number((await q('select count(*) n from proc_def where tenant_id=$1', [TENANT]))[0].n) === c0)
    check('no graph write', FAKE ? FG.writes(TENANT) === cur.w0 : writesIn('bpmn') === 0, writesIn('bpmn'))
    check('the graph reads the same after', eq(await graphDump(), g0))
    return { view: r.body, fromDraft: { entry: e.body?.entry, tasks: e.body?.tasks } }
  })

  // ---- simulation (procbpmn simulateProcess — reads only) ----
  await run('simulate', async () => {
    const g0 = await graphDump()
    const at = (r, k) => r?.steps?.find((s) => s.task === k)
    const big = await call(ha, 'POST', pathOf(KEY, 'simulate'), { amount: 12_000_000 })
    check('POST simulate 200', big.status === 200, JSON.stringify(big.body))
    check('1,200만 원 goes through 재무 검토', eq(big.body?.steps?.map((s) => s.task), ['요청 접수', '자료 조사', '견적서 작성', '재무 검토', '대표 승인', '고객 회신']), JSON.stringify(big.body?.steps?.map((s) => s.task)))
    const small = await call(ha, 'POST', pathOf(KEY, 'simulate'), { amount: '5,000,000원' })
    check('500만 원 skips 재무 검토', eq(small.body?.steps?.map((s) => s.task), ['요청 접수', '자료 조사', '견적서 작성', '대표 승인', '고객 회신']), JSON.stringify(small.body?.steps?.map((s) => s.task)))
    const q1 = at(big.body, '견적서 작성')
    check('견적서 작성: AI 초안 먼저 on the person’s computer (Claude Code), the 5 checkpoints', q1?.kind === 'draft' && q1?.agent === 'local:claude-code' && eq(q1?.checkpoints, ['단가는 지난 견적과 비교', '납기 기재', '견적서.xlsx 첨부', '합계 금액 확인', '유효기간 기재']), JSON.stringify(q1))
    check('재무 검토: the company lane — the business agent to the end', at(big.body, '재무 검토')?.kind === 'agent' && at(big.body, '재무 검토')?.agent === 'onto', JSON.stringify(at(big.body, '재무 검토')))
    check('warnings: 대표 has nobody · 고객 회신 has no checkpoints', big.body?.warnings?.some((w) => w.kind === 'no_person' && w.at === '대표') && big.body?.warnings?.some((w) => w.kind === 'no_checkpoints' && w.at === '고객 회신'), JSON.stringify(big.body?.warnings))
    const started = await call(ha, 'POST', pathOf(KEY, 'simulate'), { amount: 12_000_000, starter: mun.id, mode: 'adopted' })
    check('starter holds the empty role', at(started.body, '대표 승인')?.person?.id === mun.id, JSON.stringify(at(started.body, '대표 승인')))
    // (why each agent was skipped is for company admins — a member gets the same route without it)
    const off = await call(boss, 'POST', pathOf(KEY, 'simulate'), { amount: 12_000_000, offline: [ha.id] })
    check('computer off → the next agent (onto), tried no_device ×2 (admin)', at(off.body, '견적서 작성')?.agent === 'onto' && eq(at(off.body, '견적서 작성')?.tried?.map((x) => x.why), ['no_device', 'no_device']), JSON.stringify(at(off.body, '견적서 작성')))
    const offM = await call(ha, 'POST', pathOf(KEY, 'simulate'), { amount: 12_000_000, offline: [ha.id] })
    check('a member: the same agent, no skip reasons (limited)', offM.body?.limited === true && at(offM.body, '견적서 작성')?.agent === 'onto' && !(at(offM.body, '견적서 작성')?.tried || []).length, JSON.stringify(at(offM.body, '견적서 작성')))
    const chosen = await call(ha, 'POST', pathOf(KEY, 'simulate'), { amount: 12_000_000, choices: { '대표 승인': '끝' } })
    check('a chosen way', chosen.body?.steps?.at(-1)?.task === '대표 승인')
    check('no graph write', FAKE ? FG.writes(TENANT) === cur.w0 : writesIn('simulate') === 0, writesIn('simulate'))
    check('the graph reads the same after', eq(await graphDump(), g0))
    return { big: big.body, small: small.body?.steps?.map((s) => s.task), started: at(started.body, '대표 승인'), off: at(off.body, '견적서 작성'), chosen: chosen.body?.steps?.map((s) => s.task) }
  })

  // ---- adopt (routes/ontology.js POST /ontology/processes/status — SET … RETURN, the reason in the ledger) ----
  await run('adopt', async () => {
    // (the server walks the pre-adoption check on every 「자동」 request — one with no ack at all is told to refresh when it warns)
    const old = await call(boss, 'POST', '/ontology/processes/status', { key: KEY, status: 'adopted', name: '다른 이름', warnings: 0 })
    const seen = old.status === 409 ? old.body?.warnings : 0
    check('no ack: checked anyway (409 refresh with its count, or 200 when it does not warn)', (old.status === 409 && old.body?.check === 'refresh' && seen > 0) || old.status === 200, JSON.stringify(old.body))
    const r = old.status === 200 ? old : await call(boss, 'POST', '/ontology/processes/status', { key: KEY, status: 'adopted', name: '다른 이름', reason: '점검 경고를 보고 채택', warnings: seen, ack: true })
    check('POST status 200 · adopted', r.status === 200 && r.body?.status === 'adopted' && r.body?.key === KEY, JSON.stringify(r.body))
    const g = await graphDump()
    const b = g.processes.find((x) => x.key === KEY)
    check('the graph says adopted, owner the admin', b?.status === 'adopted' && b?.owner === boss.email, JSON.stringify(b))
    const [led] = await q(`select facts from pro_policy_decisions where tenant_id=$1 and action_kind='ontology.promote' order by created_at desc limit 1`, [TENANT]).catch(() => q(`select facts from pro_policy_decisions where tenant_id=$1 and action_kind='ontology.promote' limit 1`, [TENANT]))
    check("ledger keeps the reason and the server's count", old.status === 200 || (led?.facts?.reason === '점검 경고를 보고 채택' && led?.facts?.warnings === seen), JSON.stringify(led?.facts))
    const missing = await call(boss, 'POST', '/ontology/processes/status', { key: 'said:nope', status: 'adopted' })
    check('a process not there → 404', missing.status === 404)
    const sim = await call(ha, 'POST', pathOf(KEY, 'simulate'), { amount: 12_000_000 })
    check('simulation now runs hotl (자동)', sim.body?.mode === 'hotl', sim.body?.mode)
    const v = await call(ha, 'GET', pathOf(KEY, 'bpmn'))
    check('BPMN after adopt 200', v.status === 200)
    return { status: r.body, process: b, simMode: sim.body?.mode, bpmnLanes: v.body?.lanes }
  })

  // ---- Classic: the definition changed after it was moved — 「정의가 바뀜」 only, then chosen again (again) → the same process takes the
  //      definition as it is now (createSaid replace: SET name · summary · tasks · entries), its stage (adopted) kept ----
  await run('classic.again', async () => {
    const def = QUOTE_DEF()
    def.processDefinitionName = '견적 요청 처리(개정)'
    def.activities.find((a) => a.id === 'reply').name = '고객 회신 메일'
    // (대표 승인 → 대표이사 승인: the old step is the purchase process's too — it stays; 고객 회신 is this process's own — it goes off the map)
    def.activities.find((a) => a.id === 'ceo').name = '대표이사 승인'
    await q(`update proc_def set name=$3, definition=$4 where tenant_id=$1 and id=$2`, [TENANT, DEF, '견적 요청 처리(개정)', def])
    const l = await call(boss, 'GET', `/ontology/classic?q=${encodeURIComponent(DEF)}`)
    check('listed as moved · changed (stale)', eq(l.body?.defs?.map((d) => [d.id, d.linked, d.stale]), [[DEF, true, true]]), JSON.stringify(l.body?.defs))
    const g0 = await graphDump()
    const w0 = calls.filter((c) => c.write).length
    const s = await applyAndWait(boss, [DEF])
    check('without again: stale, the map as it was', s.body?.detail?.results?.[0]?.state === 'stale' && eq(await graphDump(), g0) && (FAKE || calls.filter((c) => c.write).length === w0), JSON.stringify(s.body?.detail?.results))
    // (검토 N9: a case pinned to its start before the re-import reads the map as of then — the time the next move must not change)
    const { graphNow } = await import('../lib/ontology/clock.js')
    const pin = await graphNow()
    await new Promise((ok) => setTimeout(ok, 20))
    const j = await applyAndWait(boss, [DEF], { again: [DEF] })
    const r = j.body?.detail?.results?.[0] || {}
    check('again: reimported, the same key, 6 steps', r.state === 'reimported' && r.proc === KEY && r.steps === 6 && r.again === true, JSON.stringify(r))
    const g = await graphDump()
    const ps = g.processes.filter((x) => x.key === KEY)
    const b = ps[0]
    check('one process with the key', ps.length === 1)
    check('name · steps replaced (고객 회신 → 고객 회신 메일, 대표 승인 → 대표이사 승인), start kept', b?.name === '견적 요청 처리(개정)' && b.tasks.includes('고객 회신 메일') && b.tasks.includes('대표이사 승인')
      && !b.tasks.includes('고객 회신') && !b.tasks.includes('대표 승인') && eq(b.entries, ['요청 접수']), JSON.stringify(b))
    // the steps it no longer has: its own (made by words, no cases, no other process) off the map — another process's step stays; HAS_TASK stays
    check('retired: 고객 회신 only (in the job result)', eq(r.retired, ['고객 회신']), JSON.stringify(r.retired))
    check('고객 회신 is gone — not on the map read', (await rawTask('고객 회신', 'status')) === 'gone' && !g.tasks.some((t) => t.key === '고객 회신'))
    check('대표 승인 stays (the purchase process lists it), active, the purchase process’s only', g.tasks.find((t) => t.key === '대표 승인')?.status === 'active' && eq(g.tasks.find((t) => t.key === '대표 승인')?.procs, [procPurchase]),
      JSON.stringify(g.tasks.find((t) => t.key === '대표 승인')))
    const links = FAKE ? FG.graph(TENANT).rels.filter((x) => x.type === 'HAS_TASK' && x.from === KEY).map((x) => x.to)
      : (await inT(() => realCypher('MATCH (b:Process {key:$key})-[:HAS_TASK]->(t:Task) RETURN t.key AS key', { key: KEY }))).map((x) => x.key)
    check('the HAS_TASK to the retired step is kept (no DELETE) — the map read leaves it out', links.includes('고객 회신') && !g.hasTask.some((x) => x.from === KEY && x.to === '고객 회신'), JSON.stringify(links))
    check('the retire ran as 이 프로세스 지우기’s statement', FAKE || calls.some((c) => c.group === 'classic.again' && c.q === "UNWIND $keys AS k MATCH (t:Task {key:k}) SET t.status='gone'" && !c.err))
    const [led] = await q(`select facts, subject from pro_policy_decisions where tenant_id=$1 and action_kind='ontology.edit' and subject like '%다시 옮긴%'`, [TENANT])
    check('the ledger line names it', eq(led?.facts?.retired, ['고객 회신']) && /지도에서 내린 일: 고객 회신/.test(led?.subject || ''), JSON.stringify(led))
    const mp = await call(ha, 'GET', '/ontology/map')
    check('the map leaves the retired step out', mp.status === 200 && !(mp.body?.tasks || []).some((t) => t.key === '고객 회신') && (mp.body?.tasks || []).some((t) => t.key === '대표 승인'))
    check('the stage kept (adopted, its owner)', b?.status === 'adopted' && b?.owner === boss.email, JSON.stringify(b && { status: b.status, owner: b.owner }))
    check('each step of the process has one HAS_TASK', b && b.tasks.every((k) => g.hasTask.filter((x) => x.from === KEY && x.to === k).length === 1), JSON.stringify(g.hasTask.filter((x) => x.from === KEY).map((x) => x.to)))
    check('the new step is a said task', g.tasks.find((t) => t.key === '고객 회신 메일')?.kind === 'said')
    check('the replace ran as one SET (name · summary · tasks · entries)', FAKE || calls.some((c) => c.group === 'classic.again' && /SET b\.name=\$name, b\.summary=\$summary, b\.tasks=\$tasks, b\.entries=\$entries$/.test(c.q) && !c.err))
    const cs = await q(`select args, why, at from pro_corrections where tenant_id=$1 and proc_key=$2 and op='new_process' order by at, id`, [TENANT, KEY])
    check('새 프로세스 rows: the earlier kept as it was, the re-import one more (after the pin) with the new step, its note names the retired one',
      cs.length === 2 && cs[0].args.steps.some((x) => x.name === '고객 회신') && !cs[0].args.steps.some((x) => x.name === '고객 회신 메일')
      && cs[1].args.steps.some((x) => x.name === '고객 회신 메일') && /지도에서 내린 일: 고객 회신/.test(cs[1].why || '') && new Date(cs[1].at) > new Date(pin),
      JSON.stringify(cs.map((c) => [c.args?.steps?.map((x) => x.name), c.why])))
    // the map as of the pin (a pinned case · a past view): the earlier steps — the graph's then and the earlier row
    const past = await call(ha, 'GET', `${pathOf(KEY, 'bpmn')}?at=${encodeURIComponent(pin)}`)
    check('BPMN as of before the re-import draws the earlier steps', past.status === 200 && past.body?.tasks?.some((t) => t.key === '고객 회신') && !past.body?.tasks?.some((t) => t.key === '고객 회신 메일'),
      JSON.stringify(past.body?.tasks?.map((t) => t.key) || past.body))
    const [link] = await q('select state from pro_def_links where tenant_id=$1 and proc_def_id=$2', [TENANT, DEF])
    check('pro_def_links linked again', link?.state === 'linked')
    check('the lane a person may have set is kept', r.lanes?.kept === 1, JSON.stringify(r.lanes))
    const v = await call(ha, 'GET', pathOf(KEY, 'bpmn'))
    check('BPMN draws the new step', v.status === 200 && v.body?.tasks?.some((t) => t.key === '고객 회신 메일') && !v.body?.tasks?.some((t) => t.key === '고객 회신'), JSON.stringify(v.body?.tasks?.map((t) => t.key)))
    const sim = await call(boss, 'POST', pathOf(KEY, 'simulate'), { amount: 12_000_000 })
    check('the simulation ends at the new step', sim.body?.steps?.at(-1)?.task === '고객 회신 메일', JSON.stringify(sim.body?.steps?.map((x) => x.task)))
    const once = await applyAndWait(boss, [DEF], { again: [DEF] })
    const g2 = await graphDump()
    check('again once more, nothing changed: linked, nothing written', once.body?.detail?.results?.[0]?.state === 'linked' && eq(g2, g), JSON.stringify(once.body?.detail?.results))
    // (the steps the definition no longer has: what is left of them — the same on both stores)
    const left = { retired: { status: await rawTask('고객 회신', 'status'), link: links.includes('고객 회신') }, kept: { status: await rawTask('대표 승인', 'status'), link: links.includes('대표 승인') } }
    return { result: { ...r, by: undefined, req: undefined }, process: b, hasTask: g.hasTask.filter((x) => x.from === KEY).map((x) => x.to).sort(), left, bpmn: v.body?.tasks?.map((t) => t.key),
      pastBpmn: past.body?.tasks?.map((t) => t.key), sim: sim.body?.steps?.map((x) => x.task) }
  })

  // ---- remove (이 프로세스 지우기) and move again: the same key comes back as 제안, no second HAS_TASK ----
  await run('remove+re-move', async () => {
    const d = await call(boss, 'DELETE', `/ontology/said/${encodeURIComponent(KEY)}`)
    check('DELETE said 200', d.status === 200, JSON.stringify(d.body))
    check('its 6 own steps off the map (대표 승인 is no longer its step — the purchase process keeps it)', !(d.body?.tasks || []).includes('대표 승인') && (d.body?.tasks || []).length === 6, JSON.stringify(d.body?.tasks))
    const gone = await inT(() => (realReadGraph || store.readGraph)({}))
    check('off the map', !gone.processes.some((b) => b.key === KEY) && !gone.tasks.some((t) => t.key === '견적서 작성'))
    const j = await applyAndWait(boss, [DEF])
    const r = j.body?.detail?.results?.[0] || {}
    check('made again with the same key', r.state === 'made' && r.proc === KEY, JSON.stringify(r))
    const g = await graphDump()
    const b = g.processes.find((x) => x.key === KEY)
    check('back as 제안 with its 6 steps', b?.status === 'suggested' && b.tasks.length === 6, JSON.stringify(b))
    check('each of its 6 steps has one HAS_TASK (none doubled)', b && b.tasks.every((k) => g.hasTask.filter((x) => x.from === KEY && x.to === k).length === 1), JSON.stringify(g.hasTask.filter((x) => x.from === KEY).map((x) => x.to)))
    check('its tasks active again', b && b.tasks.every((k) => g.tasks.find((t) => t.key === k)?.status === 'active'))
    check('the settings kept (견적서 작성 checkpoints)', eq(g.tasks.find((t) => t.key === '견적서 작성')?.checkpoints, ['단가는 지난 견적과 비교', '납기 기재', '견적서.xlsx 첨부', '합계 금액 확인', '유효기간 기재']),
      JSON.stringify(g.tasks.find((t) => t.key === '견적서 작성')?.checkpoints))
    const n = Number((await q(`select count(*) n from pro_corrections where tenant_id=$1 and proc_key=$2 and op='new_process'`, [TENANT, KEY]))[0].n)
    check('one 새 프로세스 row', n === 1, n)
    return { removed: d.body, result: r, graph: g }
  })

  // ---- this server's clock an hour ahead of the database's (as found on the engine): a Classic move still makes its process whole — the
  //      writes are stamped with the database's time (editmap graphNow), so the MATCHes after them find what was just made ----
  await run('clock-ahead', async () => {
    const def = { processDefinitionId: DEF3, processDefinitionName: '시계 확인', roles: [{ name: '총무' }], events: [{ id: 'start', type: 'startEvent' }, { id: 'end', type: 'endEvent' }], gateways: [],
      activities: [{ id: 'a1', name: '비품 요청 접수', role: '총무', type: 'userTask', agentMode: 'none', description: '요청 품목을 확인해요.' },
        { id: 'a2', name: '비품 지급', role: '총무', type: 'userTask', agentMode: 'none', description: '지급하고 기록해요.' }],
      sequences: [{ id: 's1', source: 'start', target: 'a1' }, { id: 's2', source: 'a1', target: 'a2' }, { id: 's3', source: 'a2', target: 'end' }] }
    await q(`insert into proc_def (id, name, definition, tenant_id, type, isdeleted, saved_at) values ($1,$2,$3,$4,'bpmn',false, now())`, [DEF3, '시계 확인', def, TENANT])
    const RealDate = Date, SKEW = 3600_000
    class Ahead extends RealDate {
      constructor(...a) { if (a.length) super(...a); else super(RealDate.now() + SKEW) }
      static now() { return RealDate.now() + SKEW }
    }
    const n0 = calls.length
    let j
    globalThis.Date = Ahead
    try { j = await applyAndWait(boss, [DEF3]) } finally { globalThis.Date = RealDate }
    const r = j.body?.detail?.results?.[0] || {}
    check('made', r.state === 'made' && r.proc === KEY3, JSON.stringify(r))
    const g = await graphDump()
    const b = g.processes.find((x) => x.key === KEY3)
    check('the process is there now (read at the database’s now)', b?.status === 'suggested' && eq(b?.tasks, ['비품 요청 접수', '비품 지급']), JSON.stringify(b))
    check('its 2 HAS_TASK were made (their MATCH found the new tasks)', g.hasTask.filter((x) => x.from === KEY3).length === 2, JSON.stringify(g.hasTask.filter((x) => x.from === KEY3)))
    check('the definition drafts were written (writeDrafts’ MATCH found them)', ['비품 요청 접수', '비품 지급'].every((k) => /classic: pfc_clock/.test(g.tasks.find((t) => t.key === k)?.definition_md || '')), JSON.stringify(g.tasks.filter((t) => t.key.startsWith('비품')).map((t) => [t.key, !!t.definition_md])))
    let stamped = []
    if (!FAKE) {
      const [db] = await q(`select (extract(epoch from now()) * 1000)::float8 as ms`)
      stamped = calls.slice(n0).filter((c) => c.validFrom)
      check('every stamped write carries the database’s time, not this server’s (an hour ahead)', stamped.length >= 5 && stamped.every((c) => Math.abs(Date.parse(c.validFrom) - Number(db.ms)) < 120_000),
        JSON.stringify(stamped.map((c) => c.validFrom).slice(0, 4)))
    }
    return { result: { state: r.state, steps: r.steps, drafts: r.drafts }, process: b, hasTask: g.hasTask.filter((x) => x.from === KEY3).map((x) => x.to) }
  })

  // ---- the map screen: status + map (load), BPMN tab (bpmn + lanes), step panel, simulation ----
  await run('map-screen', async () => {
    const plan = [
      ['status', () => call(ha, 'GET', '/ontology/status')],
      ['map', () => call(ha, 'GET', '/ontology/map')],
      ['bpmn', () => call(ha, 'GET', pathOf(KEY, 'bpmn'))],
      ['lanes', () => call(ha, 'GET', pathOf(KEY, 'lanes'))],
      ['task', () => call(ha, 'GET', `/ontology/tasks/${encodeURIComponent('견적서 작성')}`)],
      ['simulate', () => call(ha, 'POST', pathOf(KEY, 'simulate'), { amount: 12_000_000 })],
      ['classic', () => call(boss, 'GET', '/ontology/classic')],
    ]
    const times = Object.fromEntries(plan.map(([k]) => [k, []]))
    const screens = []
    let mapBody = null
    for (let i = 0; i <= ROUNDS; i++) {
      let screen = 0
      for (const [k, fn] of plan) {
        const r = await fn()
        check(`${k} 200`, r.status === 200, `${k}: ${r.status} ${JSON.stringify(r.body).slice(0, 200)}`)
        if (k === 'map') mapBody = r.body
        if (i > 0) times[k].push(r)
        if (['status', 'map', 'bpmn', 'lanes'].includes(k)) screen += r.ms
      }
      if (i > 0) screens.push(screen)
    }
    const p50 = (xs) => { const s = [...xs].sort((a, b) => a - b); return s.length ? s[Math.floor((s.length - 1) / 2)] : null }
    const timing = Object.fromEntries(Object.entries(times).map(([k, rs]) => [k, { p50: p50(rs.map((r) => r.ms)), max: Math.max(...rs.map((r) => r.ms)), cypherN: rs[0]?.cypherN ?? null, cypherMs: p50(rs.map((r) => r.cypherMs).filter((x) => x != null)) }]))
    const procs = (mapBody?.processes || []).map((b) => ({ key: b.key, name: b.name, status: b.status, tasks: b.tasks })).sort((a, b) => a.name.localeCompare(b.name))
    check('the map shows both processes', procs.some((b) => b.key === KEY) && procs.some((b) => b.key === procPurchase), JSON.stringify(procs.map((b) => b.key)))
    return { timing, screen: { p50: p50(screens), max: Math.max(...screens) }, map: { processes: procs, tasks: (mapBody?.tasks || []).map((t) => t.key).sort() } }
  })
} catch (e) {
  groups.push({ name: 'setup', checks: [], error: String(e.stack || e.message).split('\n').slice(0, 3).join(' | ') })
}

// ---------- clean up: the graph, every row of the throwaway company ----------
const cleanup = { graph: null, rows: {}, left: {} }
group = 'cleanup'
try { server?.close() } catch { /* gone */ }
if (!FAKE) { try { cleanup.graph = await store.dropGraph(TENANT) } catch (e) { cleanup.graph = `failed: ${e.message}` } }
const tables = (await q(`select table_name from information_schema.columns where table_schema='public' and column_name='tenant_id'
                         and table_name in (select table_name from information_schema.tables where table_schema='public' and table_type='BASE TABLE')`)).map((r) => r.table_name)
for (const t of tables) {
  const n = Number((await q(`select count(*) n from ${t} where tenant_id=$1`, [TENANT]).catch(() => [{ n: 0 }]))[0].n)
  if (n) cleanup.rows[t] = n
}
await q('delete from pro_profile where user_id = any($1::uuid[])', [Object.values(users).map((u) => u.id)]).catch(() => {})
for (let pass = 0; pass < 4; pass++) {
  for (const t of Object.keys(cleanup.rows)) { if (t !== 'tenants') await q(`delete from ${t} where tenant_id=$1`, [TENANT]).catch(() => {}) }
}
await q('delete from tenants where id=$1', [TENANT]).catch((e) => { cleanup.tenant = e.message })
for (const t of tables) {
  const n = Number((await q(`select count(*) n from ${t} where tenant_id=$1`, [TENANT]).catch(() => [{ n: 0 }]))[0].n)
  if (n) cleanup.left[t] = n
}
cleanup.tenantRow = Number((await q('select count(*) n from tenants where id=$1', [TENANT]))[0].n)
cleanup.profiles = Number((await q('select count(*) n from pro_profile where user_id = any($1::uuid[])', [Object.values(users).map((u) => u.id)]))[0].n)
await pool.end()
if (!FAKE) await store.closeOntology().catch(() => {})

// ---------- normalize (ids, times, the company's own keys) for the side-by-side ----------
function normalizer() {
  const swaps = [[TENANT, '<company>'], [KEY, '<proc:quote>'], [KEY3, '<proc:clock>'], ...(procPurchase ? [[procPurchase, '<proc:purchase>']] : []), ...(procSuggestion ? [[procSuggestion, '<proc:suggestion>']] : []),
    ...Object.values(users).flatMap((u) => [[u.id, `<user:${u.label}>`], [u.email, `<email:${u.label}>`]])]
  const s = (v) => {
    let x = v
    for (const [a, b] of swaps) x = x.split(a).join(b)
    return x.replace(/onto_[0-9a-f]{12}/g, 'onto_<id>').replace(/\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]\d{2}:?\d{2})?/g, '<time>').replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, '<uuid>')
  }
  const walk = (v) => (typeof v === 'string' ? s(v) : Array.isArray(v) ? v.map(walk) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [s(k), walk(x)])) : v)
  return walk
}
const normal = normalizer()(Object.fromEntries(Object.entries(results).filter(([k]) => !['schema', 'map-screen'].includes(k)).map(([k, v]) => [k, v])))
if (results['map-screen']) normal['map-screen'] = normalizer()({ map: results['map-screen'].map })

if (JSON_OUT) {
  fs.writeFileSync(JSON_OUT, JSON.stringify({ groups: groups.map(({ name, checks, error, fakeWrites }) => ({ name, checks, error, fakeWrites })), normal, cleanup }))
  process.exit(0)
}

// ---------- the stand-in, the same steps (--parity) ----------
let parity = null
const DUMP = argOf('--dump', null)
if (has('--parity')) {
  const tmp = path.join(os.tmpdir(), `pfcheck-fake-${process.pid}.json`)
  const env = { ...process.env }
  delete env.PRO_ONTOLOGY_PASSWORD
  const r = spawnSync(process.execPath, ['--experimental-test-module-mocks', '--disable-warning=ExperimentalWarning', here, '--fake', '--json', tmp, '--tenant', `${TENANT}-f`, '--rounds', '1'],
    { env, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })
  try { parity = JSON.parse(fs.readFileSync(tmp, 'utf8')); fs.rmSync(tmp, { force: true }) } catch { parity = { error: `the stand-in run failed: ${String(r.stderr || '').slice(-600)}` } }
  parity.warnings = String(r.stderr || '').split('\n').filter((l) => /\[fake graph\]/.test(l)).slice(0, 20)
  if (DUMP) { fs.mkdirSync(DUMP, { recursive: true }); fs.writeFileSync(path.join(DUMP, 'engine.json'), JSON.stringify(normal, null, 1)); fs.writeFileSync(path.join(DUMP, 'stand-in.json'), JSON.stringify(parity.normal || {}, null, 1)) }
}
// (the graph's row order is compared on its own: an unordered MATCH answers in storage order on the engine)
const diffs = (a, b, at = '', out = []) => {
  if (out.length > 12) return out
  if (/\.order$/.test(at)) return out
  if (JSON.stringify(a) === JSON.stringify(b)) return out
  if (a && b && typeof a === 'object' && typeof b === 'object' && Array.isArray(a) === Array.isArray(b)) {
    for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) diffs(a[k], b[k], `${at}${Array.isArray(a) ? `[${k}]` : `.${k}`}`, out)
    return out
  }
  out.push(`${at || '.'}: engine ${JSON.stringify(a)?.slice(0, 160)} · stand-in ${JSON.stringify(b)?.slice(0, 160)}`)
  return out
}

// ---------- the report ----------
const ms = (x) => (x == null ? '-' : `${Math.round(x)}`)
say(`check-formal-graph — 정식 프로세스 Cypher on a real Ontological engine (${new Date().toISOString().slice(0, 10)})`)
const bolt = String(process.env.PRO_ONTOLOGY_BOLT_URL || '').replace(/\/\/[^@/]*@/, '//')
say(`engine: ${results.schema?.engine || '-'} · Bolt ${bolt} · install ${store.ontologyConfig().install || 'sql'} · company <company> (graph pgpt_<company>, dropped at the end) · rounds ${ROUNDS}`)
if (argOf('--note', null)) say(`setup: ${argOf('--note', '')}`)
say(`started ${new Date(T0).toISOString()} · took ${Math.round((Date.now() - T0) / 1000)} s`)
say('')
say('groups')
for (const g of groups) {
  const bad = g.checks.filter((c) => !c.ok)
  const cy = calls.filter((c) => c.group === g.name)
  const errs = cy.filter((c) => c.err)
  const pass = !g.error && !bad.length && !errs.length
  say(`  ${pass ? 'PASS' : 'FAIL'}  ${g.name.padEnd(17)} checks ${g.checks.length - bad.length}/${g.checks.length} · cypher ${cy.length} (writes ${cy.filter((c) => c.write).length}, errors ${errs.length}, ${ms(cy.reduce((s, c) => s + c.ms, 0))} ms) · ${ms(g.ms)} ms`)
  for (const c of bad) say(`        ✗ ${c.name} — ${c.detail}`)
  for (const c of errs) say(`        ! ${c.q.slice(0, 120)} — ${c.err}`)
  if (g.error) say(`        ! ${g.error}`)
}
if (results.schema) {
  const s = results.schema
  say('')
  say(`schema: ensure_graph (fresh company graph, first call) ${s.ensureMs} ms · legacy graph upgrade ${s.upgradeMs} ms → ${JSON.stringify(s.upgrade)} · again ${JSON.stringify(s.again)}`)
  say(`        undeclared Task.done (a graph never upgraded): ${s.undeclared}, read back ${JSON.stringify(s.undeclaredRead)} — so saveDefinition’s retry without done never runs on this engine · after the upgrade: ${JSON.stringify(s.after)}`)
  say(`        graphNow(): engine database − Lite database ${s.graphNowMs} ms (createSaid · removeSaid stamp validFrom with it — production keeps both in one Supabase)`)
  say(`        clock: database − this server ${s.skewMs} ms (createSaid’s validFrom is this server’s clock; its own MATCHes and writeDrafts’ read at the database’s now — a node made ahead of it was matched ${s.futureMatch}×)`)
}
say('')
say('statements (distinct Cypher text the product sent through store.cypher, with the groups that sent them — readGraph() is one line per call: its 15 reads go together, Server-Timing counts them one by one)')
const byQ = new Map()
for (const c of calls.filter((x) => x.group !== 'setup' && x.group !== 'cleanup')) {
  const k = c.q.replace(/'[^']*'/g, "'…'")
  const x = byQ.get(k) || { n: 0, ms: 0, rows: 0, err: 0, write: c.write, groups: new Set() }
  x.n++; x.ms += c.ms; x.rows += c.rows; x.err += c.err ? 1 : 0; x.groups.add(c.group)
  byQ.set(k, x)
}
let i = 0
for (const [k, x] of [...byQ].sort((a, b) => b[1].n - a[1].n)) {
  i++
  say(`  ${String(i).padStart(2)}. ${x.write ? 'W' : 'R'} ×${String(x.n).padEnd(3)} ${ms(x.ms / x.n).padStart(4)} ms/call · rows ${x.rows} · errors ${x.err} · ${[...x.groups].join(', ')}`)
  say(`      ${k.slice(0, 240)}`)
}
const ms1 = results['map-screen']
if (ms1) {
  say('')
  say(`timings (${ROUNDS} rounds after one warm-up, wall ms in this process · p50 / max · Server-Timing cypher count · cypher ms p50)`)
  for (const [k, t] of Object.entries(ms1.timing)) say(`  ${k.padEnd(9)} ${ms(t.p50).padStart(5)} / ${ms(t.max).padStart(5)} ms · cypher x${t.cypherN ?? '-'} ${t.cypherMs == null ? '' : `${ms(t.cypherMs)} ms`}`)
  say(`  map screen (status + map + bpmn + lanes): p50 ${ms(ms1.screen.p50)} ms · max ${ms(ms1.screen.max)} ms`)
}
if (parity) {
  say('')
  say('parity with the stand-in (test/fixtures/fakeGraph.mjs, the same steps on another company — normalized ids · times · keys)')
  if (parity.error) say(`  ! ${parity.error}`)
  else {
    const fakeGroups = new Map(parity.groups.map((g) => [g.name, g]))
    for (const name of Object.keys(normal)) {
      const fg = fakeGroups.get(name)
      const d = diffs(normal[name], parity.normal?.[name])
      const fbad = (fg?.checks || []).filter((c) => !c.ok)
      say(`  ${d.length ? 'DIFF' : 'SAME'}  ${name.padEnd(17)} stand-in checks ${(fg?.checks?.length || 0) - fbad.length}/${fg?.checks?.length || 0}${fg?.error ? ` · error ${fg.error.slice(0, 160)}` : ''}`)
      for (const x of d) say(`        ${x}`)
      for (const c of fbad) say(`        stand-in ✗ ${c.name} — ${c.detail}`)
    }
    const orders = Object.keys(normal).flatMap((k) => ['graph', 'order'].includes(k) ? [] : [[k, normal[k]?.graph?.order, parity.normal?.[k]?.graph?.order]]).filter(([, a, b]) => a && b)
    const moved = orders.filter(([, a, b]) => JSON.stringify(a) !== JSON.stringify(b))
    say(`  row order of MATCH (t:Task) RETURN t (no ORDER BY): differs in ${moved.length}/${orders.length} dumps — the engine answers in storage order, which moves as tasks are written${moved[0] ? ` (e.g. ${moved[0][0]}: engine ${moved[0][1].join(' › ')} · stand-in ${moved[0][2].join(' › ')})` : ''}`)
    for (const w of parity.warnings || []) say(`  stand-in said: ${w.slice(0, 200)}`)
    say(`  stand-in cleanup: rows left ${JSON.stringify(parity.cleanup?.left || {})} · tenant row ${parity.cleanup?.tenantRow ?? '-'}`)
  }
}
say('')
say(`cleanup: graph dropped ${JSON.stringify(cleanup.graph)} · rows written ${JSON.stringify(cleanup.rows)} · rows left ${JSON.stringify(cleanup.left)} · tenant row ${cleanup.tenantRow} · profiles ${cleanup.profiles}`)
const failed = groups.filter((g) => g.error || g.checks.some((c) => !c.ok) || calls.some((c) => c.group === g.name && c.err)).length
say(`result: ${groups.length - failed}/${groups.length} groups pass`)
if (OUT) fs.writeFileSync(OUT, `${lines.join('\n')}\n`)
process.exit(failed ? 1 : 0)
