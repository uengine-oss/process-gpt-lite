// 질문 묶음을 앞(지금의 채팅)과 뒤(묻는 길)에 똑같이 물어 정답률과 시간을 잰다(change data-grows-from-questions, design D11). 쓰는 법은 --help.
import fs from 'node:fs'
import http from 'node:http'
import os from 'node:os'
import path from 'node:path'
import { readEnv, startProxy } from './proxy.mjs'
import { build, seen, throwaway } from './company.mjs'

const HELP = `질문 28개를 묻고 정답 · 덜 센 수 · 볼 수 없는 건 · 시간을 잽니다. 지어낸 회사를 버리는 DB 에 넣고, 끝나면 지웁니다.

  node eval/dataQuestions/measure.mjs --before | --after  --env <모델의 .env>  [고르기]      (server 폴더에서)

버리는 DB 는 환경으로 줍니다: PRO_DB_HOST(127.0.0.1) · PRO_DB_PORT · POSTGRES_PASSWORD. 개발 DB(54322)와 다른 컴퓨터의 DB 에서는 돌지 않습니다.

  --before          지금의 채팅: 보낸 말이 처리 방법 판단(lib/agent.js runTurn)을 지나는 길. 건의 범위는 건의 화면의 「질문하기」(lib/boards/work.js ask)
  --after           묻는 길: lib/sor/ask.js 의 ask
  --env <파일>      PRO_LLM_BASE_URL · PRO_LLM_API_KEY · PRO_LLM_MODEL · PRO_LLM_FAST_MODEL 줄만 읽습니다. 키는 중계 안에만 있고 화면과 결과에 적지 않습니다
  --model · --fast  모델의 이름(없으면 파일의 것)
  --kinds a,b       state field calc text list scope trap 가운데 고르기      --bundle 1   그 묶음까지 답하는 질문만      --ids state-1,trap-2
  --runs 3          질문마다 묻는 횟수
  --max-usd 3  --max-calls 2000  --max-min 90     닿으면 멈춥니다      --price 모델=입력,출력  달러/100만 토큰(여러 번. 없으면 5,25 로 넉넉히)
  --out <파일.json> 답과 시간을 모두 적습니다
  --dry             키 없이 대본 모델로 끝까지 돕니다. 비용 0. --after 는 정답이 되는 계획을 내고 글은 사실에서 찾아 답합니다,
                    --before 는 채팅의 길이 도는지만 봅니다
  --as-is           같은 물음을 그대로 다시 보냅니다. 없으면 부를 때마다 다른 줄을 붙여, 상류가 앞의 답을 다시 주지 못하게 합니다
  --verbose         제품 코드가 적는 줄도 보입니다

--before 에서 에이전트까지 재려면 더 줄 것(없으면 에이전트에게 넘어간 질문은 「에이전트에게 넘어감」으로만 적고 정답률에 넣지 않습니다)
  --agent-url <주소>    따로 띄운 에이전트 서비스(deepagents). 같은 버리는 DB 를 보고, 모델은 이 스크립트의 중계로 불러야 합니다:
                        LLM_PROXY_URL=http://host.docker.internal:<--proxy-port>/v1 · LLM_PROXY_API_KEY=eval · LLM_MODEL=<--agent-model>
  --proxy-port <포트>   중계의 포트를 정해 둡니다(에이전트가 부를 곳)
  --agent-model <이름>  에이전트가 쓰는 모델. 중계가 이 이름도 보냅니다
  --lite-port <포트>    이 프로세스가 Lite 서버도 함께 엽니다. 에이전트가 팀 도구를 http://host.docker.internal:<포트>/mcp/… 로 부릅니다
                        (부르는 주소가 다르면 --lite-url http://…)
  환경의 PRO_SUPABASE_URL · ANON_KEY · SERVICE_ROLE_KEY   버리는 스택의 로그인 서버. 묻는 사람 셋의 계정을 만들고 끝나면 지웁니다

끝 코드: 0 기준을 넘김(--before 는 다 쟀음) · 1 못 미침 · 2 쓸 수 없는 인자 · 3 상한에 닿아 다 못 잼`
const arg = (k, d = '') => { const i = process.argv.indexOf(`--${k}`); return i < 0 ? d : process.argv[i + 1] ?? d }
const on = (k) => process.argv.includes(`--${k}`), list = (s) => String(s || '').split(',').map((x) => x.trim()).filter(Boolean), all = (k) => process.argv.flatMap((x, i) => (x === `--${k}` ? [process.argv[i + 1]] : []))
const print = console.log.bind(console), say = (s = '') => print(s), quit = (s) => { console.error(s); process.exit(2) }
if (on('help')) { say(HELP); process.exit(0) }
const DRY = on('dry'), BEFORE = on('before'), RUNS = Math.max(1, Number(arg('runs', 3)) || 3), count = (k, d) => (Number(arg(k, d)) > 0 ? Number(arg(k, d)) : d)
if (BEFORE === on('after')) quit('--before 와 --after 가운데 하나를 주세요(--help)')
if (!throwaway()) quit('버리는 DB 를 환경으로 주세요: PRO_DB_HOST=127.0.0.1 PRO_DB_PORT=… POSTGRES_PASSWORD=…')
if (!DRY && !arg('env')) quit('--env <모델의 .env> 가 필요합니다(대본으로만 돌리려면 --dry)')
const askFile = new URL('../../lib/sor/ask.js', import.meta.url)
if (!BEFORE && !fs.existsSync(askFile)) quit('묻는 길(lib/sor/ask.js)이 아직 없습니다')
const llm = DRY ? { base: '', key: '', model: 'dry', fast: 'dry' } : readEnv(arg('env')), model = arg('model', llm.model), fast = arg('fast', llm.fast || model), agentUrl = arg('agent-url'), litePort = arg('lite-port')
if (!DRY && (!llm.base || !llm.key || !model)) quit('env 파일에 모델 서비스의 주소 · 키 · 모델이 없습니다')
if (agentUrl && (!BEFORE || DRY)) quit('--agent-url 은 --before 를 실제 모델로 잴 때만 씁니다')
if (agentUrl && !(arg('proxy-port') && arg('agent-model') && litePort && process.env.PRO_SUPABASE_URL && process.env.ANON_KEY && process.env.SERVICE_ROLE_KEY)) quit('--agent-url 에는 --proxy-port · --agent-model · --lite-port 와 환경의 PRO_SUPABASE_URL · ANON_KEY · SERVICE_ROLE_KEY 가 함께 필요합니다(--help)')

// ---------- 준비 ----------
// (제품 코드가 적는 줄은 숨긴다. --verbose 면 보인다)
if (!on('verbose')) console.log = console.info = console.warn = () => {}
let asking = null, plans = {}
const answers = { fn: null }
const proxy = await startProxy({ upstream: llm, models: [model, fast, arg('agent-model')].filter(Boolean), port: Number(arg('proxy-port', 0)) || 0, fresh: !on('as-is'), maxUsd: count('max-usd', 3), maxCalls: count('max-calls', 2000), until: Date.now() + count('max-min', 90) * 60_000,
  prices: Object.fromEntries(all('price').map((p) => { const [m, v] = String(p).split('='); return [m, String(v).split(',').map(Number)] })), scripted: DRY ? (b, res) => answers.fn(b, res) : null }).catch((e) => quit(`중계를 열지 못했습니다: ${e.message}`))
// 에이전트를 주지 않았으면 대신 받는 자리: 넘어왔다는 것만 적고 바로 끝낸다
const handed = []
const stand = agentUrl ? null : http.createServer(async (req, res) => {
  const parts = []; for await (const c of req) parts.push(c)
  if (!req.url.endsWith('/chat/stream')) { res.writeHead(200, { 'Content-Type': 'application/json' }); return res.end(/skills|servers|bindings/.test(req.url) ? '[]' : '{}') }
  handed.push(Date.now()); res.writeHead(200, { 'Content-Type': 'text/event-stream' })
  for (const [event, data] of [['metadata', { conversation_id: `none-${handed.length}` }], ['message', { type: 'token', content: '(에이전트에게 넘어감)' }], ['message', { type: 'done', content: '(에이전트에게 넘어감)' }]]) res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`)
  res.end()
})
if (stand) await new Promise((r) => stand.listen(0, '127.0.0.1', r))
// 이 저장소의 코드가 이 컴퓨터의 .env 를 쓰지 않게 빈 폴더를 본판 자리로 주고, 모델은 중계로만 부르게 한 뒤에 불러온다
const empty = fs.mkdtempSync(path.join(os.tmpdir(), 'data-questions-')), nowhere = 'http://127.0.0.1:9'
Object.assign(process.env, { PGPT_ROOT: empty, PRO_LLM_TRACE: '', PRO_LLM_FRONT_MODEL: '', PRO_LLM_ODDS_MODEL: '', PRO_CONTEXT_ROUTER_URL: '', PRO_DEEPAGENTS_URL: agentUrl || `http://127.0.0.1:${stand.address().port}`, PRO_COMPLETION_URL: nowhere, PRO_MEMENTO_URL: nowhere, PRO_OFFICE_HOST_URL: nowhere, PRO_CLI_AGENT_URL: nowhere,
  ...(litePort ? { PRO_PORT: litePort } : { PRO_SUPABASE_URL: nowhere, SERVICE_ROLE_KEY: 'eval', ANON_KEY: 'eval' }), PRO_VAULT_KEYRING: path.join(empty, 'keyring.json') })
const F = await import('../../test/fixtures/sor.mjs')
await F.env({ PRO_LLM_BASE_URL: proxy.url, PRO_LLM_API_KEY: 'eval', PRO_LLM_MODEL: model, PRO_LLM_FAST_MODEL: fast })
const { questions, KINDS } = await import('./questions.mjs'), { judge, judgeText, tally } = await import('./judge.mjs')
const { q, pool, admin } = await import('../../lib/supa.js')
// 저장소의 시간: 이 프로세스가 보낸 조회가 도는 동안(겹치면 한 번만 센다)
const { default: pg } = await import('pg'), store = [], query = pg.Client.prototype.query
pg.Client.prototype.query = function (...a) {
  const row = { at: Date.now(), end: null }, done = () => { row.end = Date.now() }, i = a.findLastIndex((x) => typeof x === 'function')
  store.push(row)
  if (i >= 0) { const cb = a[i]; a[i] = (...r) => { done(); return cb(...r) } }
  const r = query.apply(this, a)
  if (i < 0 && typeof r?.then === 'function') r.then(done, done); else if (i < 0) done()
  return r
}
const busy = (rows, from, to) => { let sum = 0, last = from; for (const r of rows.filter((x) => (x.end ?? to) > from && x.at < to).sort((a, b) => a.at - b.at)) { const s = Math.max(r.at, last), e = Math.min(r.end ?? to, to); if (e > s) { sum += e - s; last = e } } return sum }

const chosen = (x) => (!arg('kinds') || list(arg('kinds')).includes(x.kind)) && (!arg('ids') || list(arg('ids')).includes(x.id)) && x.bundle <= count('bundle', 3)
let C = null, server = null, code = 1, reads = null
const accounts = []
const results = { at: new Date().toISOString(), way: BEFORE ? 'before' : 'after', dry: DRY, model, fast, agent: agentUrl ? arg('agent-model') : null, runs: RUNS, rows: [] }
try {
  C = await build(); plans = (await import('./dry.mjs')).plansOf(C.defs)
  answers.fn = (await import('./dry.mjs')).script({ asking: () => asking, plans, facts: C.facts, before: BEFORE })
  // (글을 읽어야 하는 물음은 줄에 서고, 읽는 일은 이 프로세스가 맡는다 — 서버에서는 index.js 나 workers/dataReads.js)
  if (!BEFORE) (reads = await import('../../lib/sor/reading.js')).startReadWorker({ keepAlive: true })
  const set = questions(C).filter((x) => chosen(x) && (!DRY || BEFORE || plans[x.id] || x.expect.type === 'none')), names = C.facts.map((c) => c.name), sessions = {}
  if (!set.length) throw new Error('고른 질문이 없습니다')
  if (agentUrl) {
    const { sessionOfUser } = await import('../../lib/supa.js'), base = (arg('lite-url') || `http://host.docker.internal:${litePort}`).replace(/\/$/, ''), { LITE_TOOL_SERVERS } = await import('../../mcp/toolServers.js')
    for (const [k, p] of Object.entries(C.people)) {
      const { data, error } = await admin.auth.admin.createUser({ id: p.id, email: p.email, email_confirm: true, user_metadata: { name: p.name, tenant_id: F.TENANT } })
      if (data?.user?.id) accounts.push(data.user.id)
      if (error || data.user.id !== p.id) throw new Error(`로그인 계정을 만들지 못했습니다: ${error?.message || '번호가 다름'}`)
      sessions[k] = (await sessionOfUser(p.id)).session
    }
    await q('update tenants set mcp=$2 where id=$1', [F.TENANT, JSON.stringify({ mcpServers: Object.fromEntries(LITE_TOOL_SERVERS.map((s) => [s.server, { url: `${base}/mcp/${s.paths[0]}`, type: 'streamable-http', enabled: true, headers: { Authorization: 'Bearer {{user_jwt}}', 'X-Conversation-Id': '{{conversation_id}}' } }])) })])
    server = await import('../../index.js')
  }
  const { asUser } = await import('../../lib/lang.js').then((m) => ({ asUser: m.asUser || ((_, fn) => fn()) }))
  // 묻는 길 둘 → {answer} 또는 {text, handed}
  const SOR = BEFORE ? null : await import(askFile.href)
  const scopeOf = (s) => (s.kind === 'process' ? { kind: 'process', id: s.process } : s.kind === 'case' ? { kind: 'case', id: String(s.case) } : { kind: 'all' })
  const after = async (x, user) => ({ answer: await SOR.ask(user, { text: x.text, scope: scopeOf(x.scope) }, {}) })
  // 회사 테이블의 행은 건의 이름을 적지 않는다: 줄의 링크에 있는 행 번호로 어느 건의 행인지 찾는다
  const caseNames = async (a) => {
    const by = new Map(C.facts.map((c) => [String(c.id), c.name])), ids = (a?.result?.list?.rows || []).map((r) => /^\/data\/[^/]+\/([0-9a-f-]{36})$/.exec(r.url || '')?.[1]).filter(Boolean)
    if (ids.length && a.result.connection) {
      const [conn] = await q('select schema_name from pro_sor_connections where id=$1', [a.result.connection])
      for (const r of await q(`select row_id::text as row, case_id from "${conn.schema_name}_sys".cases where row_id = any($1::uuid[])`, [ids])) if (by.has(r.case_id)) by.set(r.row, by.get(r.case_id))
    }
    return (url) => by.get(decodeURIComponent(/^\/(?:routines\/([^/]+)\/work|data\/[^/]+\/([^/]+))$/.exec(url || '')?.slice(1).find(Boolean) || '')) || ''
  }
  const chat = async (x, user) => {
    const n = handed.length
    if (x.scope.kind === 'case') return { text: (await (await import('../../lib/boards/work.js')).ask(user, x.scope.case, { text: x.text })).answer }
    // (채팅에는 화면의 범위가 없다. 사람이 적듯이 프로세스의 이름을 앞에 붙인다)
    const text = x.scope.kind === 'process' ? `「${x.scope.name}」에서, ${x.text}` : x.text, [t] = await q(`insert into pro_threads (user_id, kind, title) values ($1, 'chat', '질문') returning id`, [user.id])
    const m = await (await import('../../lib/agent.js')).runTurn({ user, session: sessions[x.who] || { access_token: 'eval' }, threadId: t.id, text })
    return { text: [m?.content?.text, m?.content?.detail].filter(Boolean).join('\n'), handed: handed.length > n, kind: m?.kind }
  }
  say(`# ${BEFORE ? '앞(지금의 채팅)' : '뒤(묻는 길)'}${DRY ? ' · 대본' : ` · ${model}`} — 질문 ${set.length}개 × ${RUNS}번`)
  outer: for (const x of set) for (let run = 1; run <= RUNS; run++) {
    if (proxy.stopped()) break outer
    const user = C.people[x.who], hidden = C.facts.filter((c) => !seen(C.facts, x.who).includes(c) && !c.cancelled), c0 = proxy.calls.length, from = Date.now()
    asking = x; store.length = 0
    let got = {}, error = null
    // (먼저 끝나는 것은 상한뿐이다: 원본 읽기의 90초보다 넉넉히 기다린다)
    try { got = await asUser(user.id, () => (BEFORE ? chat : after)(x, user)) } catch (e) { error = proxy.clean(e.message || e) }
    const to = Date.now(), calls = proxy.calls.slice(c0), a = got.answer
    if (proxy.stopped() && (error || !DRY)) break outer // (상한에 걸려 끊긴 회차는 세지 않는다)
    const toStand = !!got.handed && !agentUrl
    const v = error ? { verdict: 'wrong', why: `오류: ${error}`, under: false, leak: false, made: false } : toStand ? { verdict: 'agent', why: '에이전트에게 넘어감', under: false, leak: false, made: false } : BEFORE ? judgeText(x, got.text, { hidden, names }) : judge(x, a, { hidden, nameOf: await caseNames(a) })
    const row = { id: x.id, kind: x.kind, bundle: x.bundle, who: x.who, run, text: x.text, ...v, total_ms: to - from, model_ms: busy(calls, from, to), model_calls: calls.length, tokens: calls.reduce((s, c) => s + c.in + c.out, 0), store_ms: a?.result?.store_ms ?? busy(store, from, to), wait_ms: a?.result?.waited_ms ?? null, source: a?.result?.source ?? null, read: a?.result?.read ? { n: a.result.read.n, total: a.result.read.total } : null, first: a?.result?.first ?? null, said: a ? a.say || a.result : got.text ?? null,
      calls: calls.map((c) => ({ ms: (c.end ?? to) - c.at, in: c.in, out: c.out, thought: c.thought, cached: c.cached, cache: c.cache, asked: c.asked, finish: c.finish, status: c.status, error: c.error, id: c.answer_id, answer: c.answer })) }
    results.rows.push(row)
    say(`${{ right: '✔', wrong: '✘', person: '?', busy: '…', agent: '→' }[row.verdict]} ${x.id} ${run}회 ${(row.total_ms / 1000).toFixed(1)}초(모델 ${(row.model_ms / 1000).toFixed(1)} · ${row.model_calls}번, 저장소 ${(row.store_ms / 1000).toFixed(2)}${row.wait_ms ? `, 기다림 ${(row.wait_ms / 1000).toFixed(1)}` : ''}) ${row.verdict === 'right' ? '' : `— ${row.why}`}`)
  }
  code = report(set)
} catch (e) { say(proxy.clean(e.stack || e)) } finally {
  await reads?.stopReadWorker({ graceMs: 5000 }).catch(() => {})
  if (C) {
    // (채팅이 뒤에서 남긴 것까지: 이 회사의 사람 셋의 방과 기록)
    await new Promise((r) => setTimeout(r, BEFORE ? 1500 : 0))
    const people = Object.values(C.people).map((p) => p.id)
    for (const t of ['pro_followups', 'pro_threads']) await q(`delete from ${t} where user_id = any($1::uuid[])`, [people]).catch(() => {})
    await C.clean().catch((e) => say(`지우지 못했습니다: ${proxy.clean(e.message)}`))
  }
  for (const id of accounts) await admin.auth.admin.deleteUser(id).catch(() => {})
  await pool.end().catch(() => {}); await proxy.close(); stand?.close(); fs.rmSync(empty, { recursive: true, force: true })
}
process.exit(code)

function report(set) {
  const pct = (x) => (x === null ? '–' : `${Math.round(x * 100)}%`), at = (xs, p) => (xs.length ? xs.toSorted((a, b) => a - b)[Math.min(xs.length - 1, Math.ceil(xs.length * p) - 1)] : null), s = (ms) => (ms === null ? '–' : (ms / 1000).toFixed(1))
  const R = results.rows, line = (name, rows) => { const t = tally(rows), ms = rows.map((r) => r.total_ms); return `| ${name} | ${t.asked} | ${t.right} | ${t.wrong} | ${t.person} | ${rows.filter((r) => r.verdict === 'agent').length} | ${pct(t.rate)} | ${t.under} | ${t.leak} | ${t.made} | ${s(at(ms, 0.5))} | ${s(at(ms, 0.95))} | ${s(at(rows.map((r) => r.model_ms), 0.5))} | ${(rows.reduce((a, r) => a + r.model_calls, 0) / (rows.length || 1)).toFixed(1)} | ${s(at(rows.map((r) => r.store_ms), 0.5))} | ${s(at(rows.map((r) => r.wait_ms || 0), 0.95))} | ${Math.round(rows.reduce((a, r) => a + r.tokens, 0) / (rows.length || 1))} |` }
  say(`\n| 종류 | 물음 | 맞음 | 틀림 | 사람이 볼 것 | 에이전트 | 정답률 | 덜 센 수 | 볼 수 없는 건 | 지어냄 | 절반(초) | 95%(초) | 모델(초) | 모델 횟수 | 저장소(초) | 기다림 95%(초) | 토큰 |\n|${'---|'.repeat(17)}`)
  for (const [k, l] of Object.entries(KINDS)) { const rows = R.filter((r) => r.kind === k); if (rows.length) say(line(l, rows)) }
  say(line('모두', R))
  const t = tally(R), quick = R.filter((r) => r.kind !== 'text' && r.id !== 'list-4' && r.id !== 'trap-4').map((r) => r.total_ms), stop = proxy.stopped()
  // 같은 물음에 회차마다 답이 다르면 그것도 적는다
  const shaky = set.filter((x) => new Set(R.filter((r) => r.id === x.id).map((r) => r.verdict)).size > 1).map((x) => x.id)
  const ids = R.flatMap((r) => (r.calls || []).map((c) => c.id)).filter(Boolean), again = ids.length - new Set(ids).size
  if (again) say(`\n상류가 앞의 답을 다시 준 호출 ${again}번 — 회차마다 새로 잰 것이 아닙니다`)
  results.summary = { replayed: ids.length ? again : null, ...t, p50_ms: at(quick, 0.5), p95_ms: at(quick, 0.95), shaky, cost_usd: DRY ? 0 : Number(proxy.usd().toFixed(3)), model_calls: proxy.calls.length, stopped: stop || null }
  // 글을 읽은 물음은 건마다 토큰이 얼마나 드나, 같은 물음을 계산으로 풀 때와 얼마나 다른가(design D13)
  const read = R.filter((r) => r.read?.n), counted = R.filter((r) => r.source && !r.read), mean = (xs) => (xs.length ? Math.round(xs.reduce((a, b) => a + b, 0) / xs.length) : null)
  if (read.length) { const each = mean(read.map((r) => Math.max(0, r.tokens - (mean(counted.map((x) => x.tokens)) || 0)) / r.read.n)); results.summary.read = { each, whole: mean(read.map((r) => r.tokens)), counted: mean(counted.map((r) => r.tokens)) }; say(`\n글을 읽은 물음: 한 번에 토큰 ${results.summary.read.whole}(건마다 ${each}) · 계산으로 푼 물음: 한 번에 ${results.summary.read.counted ?? '재지 않음'}`) }
  if (shaky.length) say(`\n회차마다 달랐던 물음: ${shaky.join(' · ')}`)
  say(`\n쓴 비용 어림 $${results.summary.cost_usd} · 모델 ${proxy.calls.length}번${stop ? ` · ${stop}에 닿아 멈춤` : ''}`)
  const done = R.length === set.length * RUNS && !stop, ok = t.rate !== null && t.low >= 0.9 && !t.under && !t.leak && (at(quick, 0.5) ?? 0) <= 5000 && (at(quick, 0.95) ?? 0) <= 10_000
  say(!done ? '판정: 다 재지 못함' : BEFORE ? '앞의 값을 쟀습니다. 「사람이 볼 것」은 --out 파일의 답을 보고 정해 주세요' : ok ? '판정: 통과(정답 90% 이상 · 덜 센 수 0 · 볼 수 없는 건 0 · 절반 5초 · 95% 10초)' : '판정: 못 미침')
  if (arg('out')) fs.writeFileSync(arg('out'), proxy.clean(JSON.stringify(results, null, 2)))
  return !done ? 3 : BEFORE || ok ? 0 : 1
}
