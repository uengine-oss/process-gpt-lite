// 「더 높은 모델로」 시험과 데모의 자기 스택 (change raise-model-and-learn): lib/localStack.js 의 BFF + Vite 에 이 파일의 대역 둘을 붙인다.
//   모델 게이트웨이 — 모델 셋(local-small · mid-model · top-model, 단가 1 · 5 · 25)과 앞단 계획 · 끝 확인 · 바깥 일 읽기
//   에이전트 서비스 — 등급 표를 받는 판(capable=false 면 옛 판). 표의 모델을 그대로 h.model 로 알려 준다. 도구가 바깥에 한 일은 world 에 남는다
// 실제 모델 · 에이전트 · 바깥 서비스는 부르지 않는다. script(h) 를 바꿔 에이전트가 무엇을 하는지 정한다.
import { spawn } from 'node:child_process'
import http from 'node:http'
import path from 'node:path'
import { SERVER, startStack } from './localStack.js'

export const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms))
const NOWHERE = 'http://127.0.0.1:9'
export const STEPS = [
  { key: 'r-small', name: '빠른', model: 'local-small', tier: null, external: false, provider: '', maxCost: 0, on: true },
  { key: 'r-mid', name: '중간', model: 'mid-model', tier: 'standard', external: true, provider: 'OpenAI', maxCost: 0, on: true },
  { key: 'r-top', name: '높은', model: 'top-model', tier: 'pro', external: true, provider: 'Claude', maxCost: 0, on: true },
]
const listen = (srv, port) => new Promise((ok, no) => srv.once('error', no).listen(port, '127.0.0.1', () => ok(srv)))
const bodyOf = (req) => new Promise((ok) => { let raw = ''; req.on('data', (c) => { raw += c }); req.on('end', () => { try { ok(JSON.parse(raw)) } catch { ok({}) } }) })

export async function startRaise({ tenant, llmPort = 8956, agentPort = 8957, apiFrom = 8958, webFrom = 5358, admin = '정하윤', person = '윤가람', slug = tenant, env = {} }) {
  const W = { runs: [], stops: 0, world: [], capable: true, plan: { understood: '올린 자료로 정리해 드릴게요.', steps: ['자료 읽기', '표로 정리하기', '문서로 만들기'], tier: 'standard', certainty: 'sure' },
    check: 'done',
    draft: null, left: [], // 배운 방식의 초안을 쓰는 모델의 답({name, when, steps, tools, check, stuck} 또는 함수, null 이면 답하지 않음)과 거르는 모델이 찾은 것
    // 배우기의 판단과 확인(change learn-from-raised-model): situation 사례의 부탁 · decide 판단(null 이면 쓰던 방식에 더하기, 없으면 새로) · mark 조건 하나가 되었나(조건, 계획)
    // pick 부탁에 고를 방식(null 이면 부탁에 이름이 든 방식) · tie 두 방식을 잇는 안내. learnCalls: 부른 차례
    situation: null, decide: null, mark: null, pick: null, tie: null, learnCalls: [],
    script: (h) => h.answer('다 했어요.') }
  const spaced = (n) => String(n).replace(/-/g, ' ')
  const learning = (sys, user) => {
    const key = Object.entries({ case: 'You turn one finished job', decide: 'You look after one person', near: 'You narrow a long list', try: 'You are about to do a job', mark: 'You check a plan', pick: 'You choose which way', tie: 'Two ways of working' }).find(([, x]) => sys.startsWith(x))?.[0]
    if (!key) return null
    W.learnCalls.push({ key, user })
    const d = (typeof W.draft === 'function' ? W.draft(user) : W.draft) || { name: '빈' }, ways = [...user.matchAll(/^- ([WCP]\d+) "([^"]*)":/gm)]
    if (key === 'case') return { situation: W.situation || `${d.name} 일을 해 달라`, must: ['열 이름을 맞춘다', '겹친 행을 뺀다'], steps: ['맞추고 붙인다'], stuck: [], ...(W.caseOver || {}) }
    if (key === 'decide') { const used = /done with "([^"]+)"/.exec(user)?.[1], at = used && ways.find((x) => x[2] === used)?.[1]; return W.decide ? W.decide(user, ways) : at ? { do: 'add', to: [at], alike: [], why: '같은 종류의 일에서 새로 알게 된 것이 있어요.' } : { do: 'new', to: [], alike: [], why: /in English/.test(sys) ? 'Nothing you have is for this kind of job yet.' : '이런 종류의 일을 다루는 스킬 · 습관 · 프로세스가 아직 없어요.' } }
    if (key === 'near') return { near: [] }
    if (key === 'try') return { steps: user.split('REQUEST:')[0].split('\n').filter((l) => /^\d+\. /.test(l)).concat('넘기기 전에 본다') }
    if (key === 'mark') { const [c, plan] = user.split('PLAN:'); return { ok: c.split('\n').filter((l) => /^\d+\. /.test(l)).map((x) => (W.mark ? !!W.mark(x, plan) : true)) } }
    if (key === 'pick') return { open: user.split('REQUESTS:\n')[1].trim().split('\n').map((l) => (W.pick ? W.pick(l, ways) : ways.find((x) => l.includes(`${spaced(x[2])} 일`))?.[1] || null)) }
    return W.tie ? W.tie(user) : { do: 'none', why: '' }
  }
  const llm = (b) => {
    const sys = String(b.messages?.[0]?.content || ''), user = String(b.messages?.[1]?.content || '')
    if (sys.includes('what you understood and how the work will go')) return { delay: 150, content: JSON.stringify(W.plan) }
    if (sys.includes("You watch an assistant's work")) return W.check === 'none' ? { status: 500 } : { content: JSON.stringify({ off: false, kind: 'none', confidence: 0.1, steps: W.plan.steps.map((_, i) => ({ n: i + 1, state: W.check === 'missed' && i === W.plan.steps.length - 1 ? 'missed' : 'done', why: '' })) }) }
    if (sys.includes('list of tool calls an assistant made')) return { content: JSON.stringify({ calls: [...user.matchAll(/^(\d+)\. tool: (\S+)/gm)].map((m) => ({ n: Number(m[1]), outward: !/search|read/.test(m[2]) })) }) }
    if (sys.startsWith('A higher model finished a job')) { const d = typeof W.draft === 'function' ? W.draft(user) : W.draft; return d ? { delay: 400, content: JSON.stringify(d) } : { status: 500 } }
    const l = learning(sys, user)
    if (l) return { delay: W.learnDelay ?? 120, content: JSON.stringify(l) }
    if (sys.startsWith('You check a reusable work procedure')) return W.left ? { content: JSON.stringify({ left: W.left.filter((x) => user.split('PROCEDURE:\n').pop().includes(x.text)) }) } : { status: 500 }
    if (b.logprobs) {
      const pick = [...user.matchAll(/^([A-Z])\) (.+)$/gm)].map((m) => m[1]).at(-1) || 'A'
      return { body: { choices: [{ message: { content: pick }, logprobs: { content: [{ token: pick, logprob: Math.log(0.9), top_logprobs: [{ token: pick, logprob: Math.log(0.9) }] }] } }] } }
    }
    if (b.tools) return { delay: 80, content: 'DELEGATE' }
    if (/제목을|A title for/.test(sys)) return { content: '자료 정리' }
    return { content: b.response_format ? '{}' : 'OK' }
  }
  const json = (res, o, status = 200) => { res.writeHead(status, { 'content-type': 'application/json' }); res.end(JSON.stringify(o)) }
  const servers = []
  servers.push(await listen(http.createServer(async (req, res) => {
    if (req.url.endsWith('/models')) return json(res, { data: STEPS.map((s) => ({ id: s.model })) })
    if (req.url.endsWith('/model/info')) return json(res, { data: STEPS.map((s, i) => ({ model_name: s.model, model_info: { input_cost_per_token: 5 ** i / 1e6, output_cost_per_token: 5 ** i / 1e6, litellm_provider: ['', 'OpenAI', 'Claude'][i] } })) })
    const asked = await bodyOf(req)
    // (a spec's own answer to one call: {content, finish, delay, usage})
    const r = W.llm?.(asked) || llm(asked)
    if (r.delay) await sleep(r.delay)
    if (r.status) return json(res, { error: { message: 'stand-in: no answer' } }, r.status)
    json(res, r.body || { choices: [{ message: { role: 'assistant', content: r.content }, finish_reason: r.finish || 'stop' }], ...(r.usage ? { usage: r.usage } : {}) })
  }), llmPort))
  servers.push(await listen(http.createServer(async (req, res) => {
    if (req.url.startsWith('/mcp/common')) return json(res, { mcpServers: {}, capabilities: ['hidden_tools', ...(W.capable ? ['model_ticket'] : [])], ...(W.capable ? { models: { current: STEPS[0].model, allowed: STEPS.map((s) => s.model) } } : {}) })
    const body = await bodyOf(req)
    if (req.url.startsWith('/chat/stop')) {
      W.stops++
      const h = W.runs.find((x) => x.conv === body.conversation_id && !x.closed)
      if (h) { h.push({ type: 'error', error: 'turn cancelled' }); h.end() }
      return json(res, { stopped: !!h })
    }
    if (!req.url.startsWith('/chat/stream')) return json(res, [])
    res.writeHead(200, { 'content-type': 'text/event-stream' })
    const ticket = body.metadata?.model_ticket
    const h = { body, conv: body.conversation_id || `rm-${Math.random().toString(36).slice(2, 12)}`, closed: false, message: String(body.message || ''),
      model: ticket ? JSON.parse(Buffer.from(ticket.split('.')[0], 'base64url')).model : STEPS[0].model, hidden: body.metadata?.hidden_tools || [] }
    h.push = (o, event = 'message') => { if (!h.closed) res.write(`event: ${event}\ndata: ${JSON.stringify(o)}\n\n`) }
    h.end = () => { if (!h.closed) { h.closed = true; res.end() } }
    h.todo = (active) => h.push({ type: 'plan_todos', todos: W.plan.steps.map((content, i) => ({ content, status: i < active ? 'completed' : i === active ? 'in_progress' : 'pending' })) })
    // (a tool that leaves something outside: done once, unless the run may not use it)
    h.tool = async (tool, input = {}, { ms = 500, outside = false, connectors = null, output = 'ok' } = {}) => {
      if (h.closed || h.hidden.includes(tool)) return false
      h.push({ type: 'tool_start', tool, input, ...(connectors ? { connectors } : {}), ...(outside ? {} : { read_only: true }) })
      if (outside) W.world.push({ tool, model: h.model })
      await sleep(ms)
      h.push({ type: 'tool_end', tool, output })
      return true
    }
    // (안내에 있는 배운 방식을 읽는다 — 안내에 없으면 아무 일도 없다)
    h.way = async (name) => {
      const m = h.message.match(new RegExp(`'${name}': .*?folder "([^"]+)"`))
      return m ? h.tool('folder_read', { folder: m[1], path: 'SKILL.md' }, { ms: 200, output: JSON.stringify({ text: `---\nname: ${name}\n---` }) }) : false
    }
    h.answer = async (text, { ms = 0 } = {}) => {
      if (ms) for (const part of text.match(/[\s\S]{1,24}/g)) { if (h.closed) return; h.push({ type: 'token', content: part }); await sleep(ms) }
      else h.push({ type: 'token', content: text })
      h.push({ type: 'done', content: text }); h.end()
    }
    res.on('close', () => { h.closed = true })
    h.push({ conversation_id: h.conv }, 'metadata')
    if (h.message.startsWith('연결을 확인하는 중이에요')) { await h.tool('ls', {}, { ms: 150 }); return h.answer('확인') }
    W.runs.push(h)
    Promise.resolve(W.script(h)).catch(() => h.end())
  }), agentPort))
  const llmEnv = { PRO_LLM_BASE_URL: `http://127.0.0.1:${llmPort}/v1`, PRO_LLM_API_KEY: 'fake', PRO_LLM_KEYS: 'off', PRO_PLAN_GUARD: 'on',
    PRO_LLM_MODEL: 'mid-model', PRO_LLM_FAST_MODEL: 'local-small', PRO_LLM_FRONT_MODEL: 'local-small', PRO_LLM_ODDS_MODEL: 'local-small', PRO_AGENT_MODEL_SECRET: 'stand-in-secret-for-tests-only-0123456789',
    PRO_DEEPAGENTS_URL: `http://127.0.0.1:${agentPort}`, PRO_CONTEXT_ROUTER_URL: NOWHERE, PRO_COMPLETION_URL: NOWHERE, PRO_JUDGE_URL: NOWHERE, PRO_EMBED_URL: '', ...env }
  const S = await startStack({ tenant, apiFrom, webFrom, env: llmEnv })
  const A = await S.person(`pro-rt-${slug}-a@uengine.org`, person), B = await S.person(`pro-rt-${slug}-b@uengine.org`, admin)
  for (const p of [A, B]) { await S.join(p); await S.api(p.token, '/me/lang', { method: 'PUT', body: { lang: 'ko' } }) }
  await S.q('update users set is_admin=true where id=$1 and tenant_id=$2', [B.id, tenant])
  Object.assign(W, { S, A, B,
    save: (over = {}) => S.api(B.token, '/admin/model-retry', { method: 'PUT', body: { enabled: false, raise: { enabled: true, dayLimit: 10 }, budget: 0, retentionDays: 90, steps: STEPS, ...over } }),
    // 5분마다 도는 배우기 정리를 지금 한 번(서버와 같은 코드, 다른 프로세스 — 여러 대 가운데 하나처럼)
    tidy: () => new Promise((ok, no) => {
      const c = spawn(process.execPath, ['--input-type=module', '-e', `const { tenantStore } = await import('./lib/tenantStore.js'); const W = await import('./lib/learned/ways.js'); await tenantStore.run({ tenant: ${JSON.stringify(tenant)} }, async () => { await W.sweep(); await W.tieNext() }); process.exit(0)`],
        { cwd: SERVER, env: { ...process.env, PRO_TENANT_ID: tenant, PRO_TENANT_HOSTS: '', PRO_FOLDERS_ROOT: path.join(S.root, 'folders'), ...llmEnv }, stdio: ['ignore', 'ignore', 'pipe'] })
      let e = ''; c.stderr.on('data', (d) => { e += d }); c.on('exit', (n) => (n ? no(new Error(e.slice(-400))) : ok()))
    }),
    async clear(who = A) {
      const [main] = await S.api(who.token, '/threads')
      await S.api(who.token, `/threads/${main.id}/stop`, { method: 'POST', body: {} }).catch(() => {})
      await S.q('delete from pro_messages where thread_id=$1', [main.id])
      await S.q('update pro_threads set conversation_id=null, status=null where id=$1', [main.id])
      await S.q('delete from pro_model_retry where tenant_id=$1', [tenant])
      await S.q('delete from pro_model_consents where tenant_id=$1', [tenant])
      for (const t of ['pro_learned_ways', 'pro_learned_drafts', 'pro_learned_cases', 'pro_learned_reads', 'pro_learned_links', 'pro_learned_days']) await S.q(`delete from ${t} where tenant_id=$1`, [tenant])
      W.runs.length = 0; W.world.length = 0; W.stops = 0
      return main.id
    },
    async stop() {
      for (const h of W.runs) h.end()
      for (const s of servers) { s.closeAllConnections?.(); await new Promise((ok) => s.close(ok)) }
      for (const t of ['pro_model_retry', 'pro_model_consents', 'pro_model_retry_settings', 'pro_learned_ways', 'pro_learned_drafts', 'pro_learned_cases', 'pro_learned_reads', 'pro_learned_links', 'pro_learned_days', 'pro_skill_visibility']) await S.q(`delete from ${t} where tenant_id=$1`, [tenant]).catch(() => {})
      for (const p of [A, B]) await S.q('delete from pro_threads where user_id=$1', [p.id]).catch(() => {})
      await S.q('update users set is_admin=false where tenant_id=$1', [tenant]).catch(() => {})
      await S.stop()
    } })
  return W
}
