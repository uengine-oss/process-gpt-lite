// 정기 작업 나누기 시험의 세상(change team-shared-jobs): 지어낸 회사와 사람, 대역 모델 · 에이전트. HTTP E2E(teamJobs.e2e.mjs)와 화면 시험
// (e2e/tests/feature/team-shared-jobs.spec.js)이 함께 쓴다. 사람도 회사도 지어냈다.
import http from 'node:http'

export const PEOPLE = [
  { key: 'garam', name: '윤가람', team: 'market' }, { key: 'narae', name: '한나래', team: 'market' },
  { key: 'daon', name: '서다온', team: 'sales' }, { key: 'haneul', name: '문하늘', team: 'lab' },
]
export const mail = (key) => `pro-rt-jobs-${key}@uengine.org`

const bodyOf = (req) => new Promise((ok) => { let raw = ''; req.on('data', (c) => { raw += c }); req.on('end', () => { try { ok(JSON.parse(raw)) } catch { ok({}) } }) })

// agent.on(할 일에 든 말, {text, tools}) — 그 말이 든 예약이 실행되면 이렇게 답한다
export async function startFakes({ llmPort, agentPort }) {
  const model = { calls: [], down: false }
  const agent = { calls: [], rules: [], on(word, out) { this.rules = [{ word, ...out }, ...this.rules.filter((r) => r.word !== word)] } }
  const listen = (fn, port) => new Promise((ok, no) => { const s = http.createServer(fn); s.once('error', no).listen(port, '127.0.0.1', () => ok(s)) })
  const llm = await listen(async (req, res) => {
    const b = await bodyOf(req)
    if (model.down) { res.writeHead(500); return res.end('{}') }
    const sys = String(b.messages?.find((m) => m.role === 'system')?.content || ''), user = String(b.messages?.findLast?.((m) => m.role === 'user')?.content || '')
    let content = '{}'
    if (sys.includes('중복 판별기') && user.includes('팀원의 정기 작업')) {
      const [mine, others] = user.split('팀원의 정기 작업:')
      const topic = ['음원', '환율', '채용'].find((w) => mine.includes(w))
      content = JSON.stringify({ same: others.split('\n').filter((l) => /^\d+\. /.test(l) && topic && l.includes(topic)).map((l) => Number.parseInt(l, 10)) })
      model.calls.push({ what: 'same', user, tags: req.headers['x-litellm-tags'] })
    } else if (sys.includes('나누어도 되는지')) {
      content = JSON.stringify({ personal: user.includes('받은 메일') })
      model.calls.push({ what: 'personal', user, tags: req.headers['x-litellm-tags'] })
    }
    res.writeHead(200, { 'content-type': 'application/json' })
    res.end(JSON.stringify({ choices: [{ message: { role: 'assistant', content }, finish_reason: 'stop' }] }))
  }, llmPort)
  const deep = await listen(async (req, res) => {
    const b = await bodyOf(req)
    if (!req.url.startsWith('/chat/stream')) { res.writeHead(200, { 'content-type': 'application/json' }); return res.end(req.url.startsWith('/chat/stop') ? '{"stopped":false}' : '[]') }
    const msg = String(b.message || '')
    const r = agent.rules.find((x) => msg.includes(x.word)) || { text: '확인했어요.' }
    agent.calls.push({ msg, tags: b.metadata?.llm_tags })
    res.writeHead(200, { 'content-type': 'text/event-stream' })
    const say = (o) => res.write(`data: ${JSON.stringify(o)}\n\n`)
    res.write(`event: metadata\ndata: ${JSON.stringify({ conversation_id: b.conversation_id })}\n\n`)
    for (const tool of r.tools || []) { say({ type: 'tool_start', tool, input: {} }); say({ type: 'tool_end', tool, output: 'ok' }) }
    for (const f of r.files || []) say({ type: 'file_artifact', path: f.path, name: f.name, url: f.url })
    say({ type: 'token', content: r.text }); say({ type: 'done', content: r.text })
    res.end()
  }, agentPort)
  return { model, agent, stop: async () => { for (const s of [llm, deep]) { s.closeAllConnections?.(); await new Promise((ok) => s.close(ok)) } } }
}

export const envFor = ({ llmPort, agentPort }) => ({
  PRO_BACKGROUND: '0', PRO_ONTOLOGY_WORKER: '0', PRO_SCENARIOS: 'off', PRO_LLM_BASE_URL: `http://127.0.0.1:${llmPort}/v1`, PRO_LLM_API_KEY: 'fake', PRO_LLM_KEYS: 'off',
  PRO_LLM_MODEL: 'main-fake', PRO_LLM_FAST_MODEL: 'fast-fake', PRO_LLM_FRONT_MODEL: 'front-fake', PRO_JUDGE_URL: '', PRO_JUDGE_LLM: '0', PRO_EMBED_URL: '',
  PRO_DEEPAGENTS_URL: `http://127.0.0.1:${agentPort}`, PRO_CONTEXT_ROUTER_URL: '', PRO_COMPLETION_URL: 'http://127.0.0.1:9', PRO_MEMENTO_URL: 'http://127.0.0.1:9',
  PRO_MCP_HUB_URL: 'http://127.0.0.1:9', PRO_OFFICE_MCP_URL: 'http://127.0.0.1:9', PRO_ONTOLOGY_BOLT_URL: '', PRO_CRON_MODE: 'server', PRO_DEMO_LOGIN: '1',
})

// 조직도: 사업본부 › 시장팀 · 영업팀, 연구본부 › 실험팀. U: {key: id}, teams: 사람을 다른 팀으로 옮길 때
export async function seedOrg(q, tenant, U, teams = {}) {
  const at = (p) => teams[p.key] || p.team
  const node = (p) => ({ id: U[p.key], name: p.name, data: { id: U[p.key], name: p.name, email: mail(p.key) } })
  const team = (id, name, kids) => ({ id, data: { id, name, isTeam: true }, children: kids })
  const inTeam = (t) => PEOPLE.filter((p) => U[p.key] && at(p) === t).map(node)
  const chart = { id: 'root', data: { id: 'root', name: '새봄상사' }, children: [
    team('biz', '사업본부', [team('market', '시장팀', inTeam('market')), team('sales', '영업팀', inTeam('sales'))]),
    team('rnd', '연구본부', [team('lab', '실험팀', inTeam('lab'))])] }
  await q(`delete from configuration where tenant_id = $1 and key = 'organization'`, [tenant])
  await q(`insert into configuration (key, value, tenant_id) values ('organization', $1, $2)`, [{ chart }, tenant])
}
export async function wipe(q, tenants, ids) {
  for (const t of ['pro_job_shares', 'pro_job_subs', 'pro_job_offers', 'pro_job_matches', 'pro_job_judge_days', 'notifications', 'context_threads', 'pro_context_shares', 'configuration']) await q(`delete from ${t} where tenant_id = any($1::text[])`, [tenants]).catch(() => {})
  await q('delete from pro_schedules where user_id = any($1::uuid[])', [ids])
  await q('delete from pro_messages where thread_id in (select id from pro_threads where user_id = any($1::uuid[]))', [ids])
}
