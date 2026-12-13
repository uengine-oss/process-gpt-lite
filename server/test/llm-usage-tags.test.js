// LiteLLM 사용량 꼬리표(change llm-usage-tags): 모든 모델 호출이 기능 · 일 · 프로젝트 · 회사 꼬리표(x-litellm-tags)와 사람(user ·
// x-litellm-end-user-id)을 달고 나간다 — PRO_LLM_KEYS 와 무관하게. 실제 요청을 받는 흉내 서버로 — 네트워크 · DB 없이.
import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'

const PERSON = '8f0c2a8e-3b1d-4c55-9a7e-1f2d3c4b5a6e'
const ROOM = '0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d'
const seen = []
let refuseUser = false
const server = http.createServer((req, res) => {
  let body = ''
  req.on('data', (d) => { body += d })
  req.on('end', () => {
    const b = JSON.parse(body || '{}')
    seen.push({ headers: req.headers, body: b })
    // a strict OpenAI-compatible server that does not take the user field (OpenAI's own wording for an unknown argument)
    if (refuseUser && 'user' in b) {
      res.writeHead(400, { 'Content-Type': 'application/json' })
      return res.end(JSON.stringify({ error: { message: 'Unrecognized request argument supplied: user', type: 'invalid_request_error' } }))
    }
    res.writeHead(200, { 'Content-Type': 'application/json' })
    res.end(JSON.stringify({ choices: [{ message: { role: 'assistant', content: '{"ok":true}' }, finish_reason: 'stop' }] }))
  })
})
let llm, U, lang, meta, T
before(async () => {
  await new Promise((r) => server.listen(0, '127.0.0.1', r))
  process.env.PRO_LLM_BASE_URL = `http://127.0.0.1:${server.address().port}/v1`
  process.env.PRO_LLM_API_KEY = 'test'
  llm = await import('../lib/llm.js')
  U = await import('../lib/usage.js')
  lang = await import('../lib/lang.js')
  meta = await import('../lib/agentMeta.js')
  // (the install's company — PRO_TENANT_ID, localhost by default)
  T = `tenant:${(await import('../config.js')).config.tenantId}`
})
after(() => server.close())

const ask = () => llm.chat({ messages: [{ role: 'user', content: 'q' }], model: `m-${Math.random()}` })
const tagsOf = (r) => String(r.headers['x-litellm-tags'] || '').split(',')

test('UT-01 요청 경로의 호출: 기능 꼬리표(경로의 영역) · 회사 꼬리표 · 사람(user 와 end-user 머리)', async () => {
  await U.withUsage({ userId: PERSON, feature: U.featureOf('/api/threads/abc/messages') }, ask)
  const r = seen.at(-1)
  assert.deepEqual(tagsOf(r), ['feature:chat', T])
  assert.equal(r.body.user, PERSON, 'OpenAI 호환 user 필드 = 사람 id')
  assert.equal(r.headers['x-litellm-end-user-id'], PERSON)
  assert.ok(!('metadata' in r.body), 'PRO_LLM_KEYS 가 꺼져 있으면 본문은 그대로(OpenAI 는 metadata.tags 목록을 거부한다)')
  // the areas people use most count under their own feature, not other
  for (const [p, f] of [['/api/ontology/map', 'process_map'], ['/api/local-agents/x', 'local_agent'], ['/api/agenda', 'agenda'], ['/api/mail-out/x', 'mail'], ['/api/nothing', 'other']]) {
    assert.equal(U.featureOf(p), f, p)
  }
})

test('UT-02 뒷일(사람이 부르지 않은 일): job 꼬리표와 그 일의 기능 — 사람이 없으면 user 는 「system」', async () => {
  await U.asJob('mail_poll', ask)
  let r = seen.at(-1)
  assert.deepEqual(tagsOf(r), ['feature:mail', 'job:mail_poll', T])
  // (no one's work names 'system': LiteLLM would otherwise give it the end user its key last had — LUT-E-01)
  assert.equal(r.body.user, 'system', '누구의 일도 아니면 「system」(회사의 일)')
  assert.equal(r.headers['x-litellm-end-user-id'], 'system')
  // asUser(사람, 일, jobOf(…)): the person's, as that job; a job's own timers keep the labels
  lang.rememberLang(PERSON, 'ko')
  await lang.asUser(PERSON, ask, U.jobOf('schedule_run'))
  r = seen.at(-1)
  assert.deepEqual(tagsOf(r), ['feature:mission', 'job:schedule_run', T])
  assert.equal(r.body.user, PERSON)
  await U.asJob('agenda_tick', () => new Promise((done) => setTimeout(() => ask().then(done), 5)))
  assert.deepEqual(tagsOf(seen.at(-1)), ['feature:agenda', 'job:agenda_tick', T], '일이 건 타이머도 꼬리표를 지닌다')
  // asUser inside a job keeps the job's feature and job
  await U.asJob('mail_poll', () => lang.asUser(PERSON, ask))
  assert.deepEqual(tagsOf(seen.at(-1)), ['feature:mail', 'job:mail_poll', T])
  // a tool of Lite's tool servers the agent called: the job and that server's feature
  await U.withUsage(U.jobOf('agent_tool', { feature: 'knowledge' }), ask)
  assert.deepEqual(tagsOf(seen.at(-1)), ['feature:knowledge', 'job:agent_tool', T])
})

test('UT-03 프로젝트 안의 일: project 꼬리표 — 그 일에만, 시작한 요청 · 일에는 번지지 않는다', async () => {
  await U.withUsage({ userId: PERSON, feature: 'chat' }, async () => {
    // a turn (lib/agent.js runTurn): its own context, the project set once its room is known
    await U.withUsage({}, async () => {
      U.setUsage({ project: ROOM })
      await ask()
    })
    assert.deepEqual(tagsOf(seen.at(-1)), ['feature:chat', `project:${ROOM}`, T])
    await ask()
    assert.deepEqual(tagsOf(seen.at(-1)), ['feature:chat', T], '턴 밖의 호출에는 프로젝트가 없다')
    // the plan's and the milestones' model calls (lib/projectNote.js · lib/projectMilestones.js) from a route
    await U.forProject(ROOM, ask)()
    assert.deepEqual(tagsOf(seen.at(-1)), ['feature:chat', `project:${ROOM}`, T])
  })
  // the agent's own model calls (deepagents) get the same labels in the request's metadata
  const m = await U.withUsage({ userId: PERSON, feature: 'chat', project: ROOM }, () => meta.agentMetadata({ client: 'x' }))
  assert.deepEqual(m.llm_tags, ['feature:chat', `project:${ROOM}`, T])
  assert.equal(m.llm_user, PERSON)
  // the source: a project room's turn sets it, the plan and milestones calls go through forProject
  const src = (f) => fs.readFileSync(path.join(import.meta.dirname, '..', 'lib', f), 'utf8')
  assert.match(src('agent.js'), /return withUsage\(\{\}, \(\) => turnCtx\.run\(/)
  assert.match(src('agent.js'), /if \(room0\.kind === 'project'\) setUsage\(\{ project:/)
  assert.match(src('projectNote.js'), /call = forProject\(threadId, chatJson\)/)
  assert.match(src('projectMilestones.js'), /call = forProject\(threadId, chatJson\)/)
})

test('UT-04 개인정보 없음: 꼬리표 · user 는 id 와 정해진 낱말만 — 모양이 아니면 다듬지 않고 뺀다', async () => {
  await U.withUsage({ userId: 'kim@corp.com', feature: '메일 확인', job: 'Mail Poll!', project: '견적서 초안' }, ask)
  const r = seen.at(-1)
  assert.deepEqual(tagsOf(r), ['feature:other', T])
  assert.equal(r.body.user, 'system', '주소는 사람 id 가 아니다 — 누구의 것도 아닌 일로')
  assert.equal(r.headers['x-litellm-end-user-id'], 'system')
  assert.doesNotMatch(JSON.stringify(r.headers) + JSON.stringify(r.body.user || ''), /kim|corp|견적|메일/)
  // the company's own work (lib/llmKeys.js SYSTEM)
  await U.withUsage({ userId: 'system', feature: 'mail' }, ask)
  assert.equal(seen.at(-1).body.user, 'system')
  // a comma never splits a tag (x-litellm-tags is comma-separated): such a value is not of its shape
  assert.deepEqual(U.withUsage({ feature: 'chat', project: 'a,b' }, U.labels).tags, ['feature:chat', T])
})

test('UT-05 user 필드를 거부하는 끝점: 그 모델은 user 없이 다시 보낸다(사람은 머리로 남는다)', async () => {
  refuseUser = true
  try {
    const model = 'strict-model'
    await U.withUsage({ userId: PERSON, feature: 'chat' }, () => llm.chat({ messages: [{ role: 'user', content: 'q' }], model }))
    const r = seen.at(-1)
    assert.ok(!('user' in r.body), '다시 보낸 요청에는 user 가 없다')
    assert.equal(r.headers['x-litellm-end-user-id'], PERSON)
    assert.deepEqual(tagsOf(r), ['feature:chat', T])
  } finally { refuseUser = false }
})

test('UT-06 PRO_LLM_KEYS=litellm: 같은 꼬리표가 본문 metadata.tags 에도(기능 예산 확인) — pool:extra 까지 머리와 같게', async () => {
  const { config } = await import('../config.js')
  const K = await import('../lib/llmKeys.js')
  const was = { ...config.llmKeys }
  Object.assign(config.llmKeys, { mode: 'litellm', secret: 'test-secret' })
  try {
    const auth = U.withUsage({ userId: PERSON, feature: 'mail', job: 'mail_poll' }, () => K.current('extra'))
    assert.deepEqual(auth.tags, ['feature:mail', 'job:mail_poll', T, 'pool:extra'])
    assert.deepEqual(K.bodyTags(auth), { metadata: { tags: auth.tags } })
    assert.equal(U.usageHeaders(U.labels(), auth.tags)['x-litellm-tags'], auth.tags.join(','))
  } finally { Object.assign(config.llmKeys, was) }
})

test('UT-07 뒷일 이름은 한 목록(JOBS)에서만: 코드에 쓴 일 이름이 모두 목록에 있고, 주요 뒷일 시작점에 이름이 붙어 있다', () => {
  const root = path.join(import.meta.dirname, '..')
  const files = []
  const walk = (d) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      if (['node_modules', 'test', 'sql'].includes(e.name)) continue
      const p = path.join(d, e.name)
      if (e.isDirectory()) walk(p)
      else if (p.endsWith('.js')) files.push(p)
    }
  }
  walk(root)
  const used = new Set()
  for (const f of files) for (const m of fs.readFileSync(f, 'utf8').matchAll(/\b(?:asJob|jobOf)\('([a-z_]+)'/g)) used.add(m[1])
  for (const j of used) assert.ok(j in U.JOBS, `${j} 가 JOBS 에 없다`)
  for (const j of ['mail_poll', 'schedule_run', 'folder_index', 'map_step', 'mining_scan', 'away_reply', 'ask_teammate', 'browser_step', 'pdf_pages', 'agent_tool']) {
    assert.ok(used.has(j), `${j} 를 다는 곳이 없다`)
  }
})
