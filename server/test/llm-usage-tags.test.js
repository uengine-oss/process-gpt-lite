// LiteLLM 사용량 꼬리표(change llm-usage-tags): 모든 모델 호출이 기능 · 일 · 프로젝트 · 회사 · 사람 꼬리표(x-litellm-tags — 사람은
// user:<id>, 2026-12-13 사용자 결정)를 달고 나간다 — PRO_LLM_KEYS 와 무관하게. LiteLLM 의 end user 는 대지 않는다. 실제 요청을 받는 흉내 서버로 — 네트워크 · DB 없이.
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

const noPerson = (r) => {
  // the person is a tag, never LiteLLM's end user (2026-12-13 사용자 결정 — the shared key would mix other services in)
  assert.ok(!('user' in r.body), '본문에 user 필드가 없다')
  assert.equal(r.headers['x-litellm-end-user-id'], undefined, 'end user 머리가 없다')
}

test('UT-01 요청 경로의 호출: 기능 꼬리표(경로의 영역) · 회사 꼬리표 · 사람 꼬리표(user:) — end user 는 대지 않는다', async () => {
  await U.withUsage({ userId: PERSON, feature: U.featureOf('/api/threads/abc/messages') }, ask)
  const r = seen.at(-1)
  assert.deepEqual(tagsOf(r), ['feature:chat', T, `user:${PERSON}`])
  noPerson(r)
  assert.ok(!('metadata' in r.body), 'PRO_LLM_KEYS 가 꺼져 있으면 본문은 그대로(OpenAI 는 metadata.tags 목록을 거부한다)')
  // the areas people use most count under their own feature, not other
  for (const [p, f] of [['/api/ontology/map', 'process_map'], ['/api/local-agents/x', 'local_agent'], ['/api/agenda', 'agenda'], ['/api/mail-out/x', 'mail'], ['/api/nothing', 'other']]) {
    assert.equal(U.featureOf(p), f, p)
  }
})

test('UT-02 뒷일(사람이 부르지 않은 일): job 꼬리표와 그 일의 기능 — 사람이 없으면 user:system', async () => {
  await U.asJob('mail_poll', ask)
  let r = seen.at(-1)
  assert.deepEqual(tagsOf(r), ['feature:mail', 'job:mail_poll', T, 'user:system'], '누구의 일도 아니면 user:system(회사의 일)')
  noPerson(r)
  // asUser(사람, 일, jobOf(…)): the person's, as that job; a job's own timers keep the labels
  lang.rememberLang(PERSON, 'ko')
  await lang.asUser(PERSON, ask, U.jobOf('schedule_run'))
  r = seen.at(-1)
  assert.deepEqual(tagsOf(r), ['feature:mission', 'job:schedule_run', T, `user:${PERSON}`])
  noPerson(r)
  await U.asJob('agenda_tick', () => new Promise((done) => setTimeout(() => ask().then(done), 5)))
  assert.deepEqual(tagsOf(seen.at(-1)), ['feature:agenda', 'job:agenda_tick', T, 'user:system'], '일이 건 타이머도 꼬리표를 지닌다')
  // asUser inside a job keeps the job's feature and job
  await U.asJob('mail_poll', () => lang.asUser(PERSON, ask))
  assert.deepEqual(tagsOf(seen.at(-1)), ['feature:mail', 'job:mail_poll', T, `user:${PERSON}`])
  // a tool of Lite's tool servers the agent called: the job and that server's feature
  await U.withUsage(U.jobOf('agent_tool', { feature: 'knowledge' }), ask)
  assert.deepEqual(tagsOf(seen.at(-1)), ['feature:knowledge', 'job:agent_tool', T, 'user:system'])
})

test('DA-UT-04 배우기 한 번(learn_way): 그 안의 모든 호출이 같은 run 꼬리표, 동시에 도는 다른 배우기와 섞이지 않는다', async () => {
  const runs = ['11111111-1111-4111-8111-111111111111', '22222222-2222-4222-8222-222222222222'], from = seen.length
  await Promise.all(runs.map((run) => U.asJob('learn_way', async () => { await ask(); await Promise.all([ask(), ask()]) }, { userId: PERSON, costRun: run })))
  const got = seen.slice(from).map(tagsOf)
  for (const run of runs) assert.equal(got.filter((t) => t.includes(`run:${run}`)).length, 3)
  for (const t of got) assert.deepEqual(t.filter((x) => !x.startsWith('run:')), ['feature:skill', 'job:learn_way', T, `user:${PERSON}`])
  await U.asJob('mail_poll', ask)
  assert.ok(!tagsOf(seen.at(-1)).some((x) => x.startsWith('run:')))
})

test('UT-03 프로젝트 안의 일: project 꼬리표 — 그 일에만, 시작한 요청 · 일에는 번지지 않는다', async () => {
  await U.withUsage({ userId: PERSON, feature: 'chat' }, async () => {
    // a turn (lib/agent.js runTurn): its own context, the project set once its room is known
    await U.withUsage({}, async () => {
      U.setUsage({ project: ROOM })
      await ask()
    })
    assert.deepEqual(tagsOf(seen.at(-1)), ['feature:chat', `project:${ROOM}`, T, `user:${PERSON}`])
    await ask()
    assert.deepEqual(tagsOf(seen.at(-1)), ['feature:chat', T, `user:${PERSON}`], '턴 밖의 호출에는 프로젝트가 없다')
    // the plan's and the milestones' model calls (lib/projectNote.js · lib/projectMilestones.js) from a route
    await U.forProject(ROOM, ask)()
    assert.deepEqual(tagsOf(seen.at(-1)), ['feature:chat', `project:${ROOM}`, T, `user:${PERSON}`])
  })
  // the agent's own model calls (deepagents) get the same labels in the request's metadata — the person among them
  const m = await U.withUsage({ userId: PERSON, feature: 'chat', project: ROOM }, () => meta.agentMetadata({ client: 'x' }))
  assert.deepEqual(m.llm_tags, ['feature:chat', `project:${ROOM}`, T, `user:${PERSON}`])
  assert.ok(!('llm_user' in m), '사람은 꼬리표 안에만')
  // the source: a project room's turn sets it, the plan and milestones calls go through forProject
  const src = (f) => fs.readFileSync(path.join(import.meta.dirname, '..', 'lib', f), 'utf8')
  assert.match(src('agent.js'), /return withUsage\(\{\}, \(\) => turnCtx\.run\(/)
  assert.match(src('agent.js'), /if \(room0\.kind === 'project'\) setUsage\(\{ project:/)
  assert.match(src('projectNote.js'), /call = forProject\(threadId, chatJson\)/)
  assert.match(src('projectMilestones.js'), /call = forProject\(threadId, chatJson\)/)
  // the goals: every one of its model steps (fill · update · need and rank for the company's skills · rank for outside ones); the first set and its draft are the job's (projectGoalJobs.js)
  assert.equal(src('projectGoals.js').match(/call = forProject\(threadId, chatJson\)/g).length, 4)
  assert.match(src('projectGoalJobs.js'), /forProject\(job\.project_id, chatJson\)/)
  assert.doesNotMatch(src('projectGoalStart.js'), /chatJson\(/)
  assert.doesNotMatch(src('projectGoals.js').replaceAll('forProject(threadId, chatJson)', ''), /chatJson\(/)
})

test('UT-04 개인정보 없음: 꼬리표는 id 와 정해진 낱말만 — 모양이 아니면 다듬지 않고 뺀다', async () => {
  await U.withUsage({ userId: 'kim@corp.com', feature: '메일 확인', job: 'Mail Poll!', project: '견적서 초안' }, ask)
  const r = seen.at(-1)
  assert.deepEqual(tagsOf(r), ['feature:other', T, 'user:system'], '주소는 사람 id 가 아니다 — 누구의 것도 아닌 일로')
  noPerson(r)
  assert.doesNotMatch(JSON.stringify(r.headers) + JSON.stringify(r.body), /kim|corp|견적|메일 확인/)
  // the company's own work (lib/llmKeys.js SYSTEM)
  await U.withUsage({ userId: 'system', feature: 'mail' }, ask)
  assert.deepEqual(tagsOf(seen.at(-1)), ['feature:mail', T, 'user:system'])
  // a comma never splits a tag (x-litellm-tags is comma-separated): such a value is not of its shape
  assert.deepEqual(U.withUsage({ feature: 'chat', project: 'a,b', userId: 'x,y' }, U.labels).tags, ['feature:chat', T, 'user:system'])
})

test('UT-05 user 필드를 받지 않는 끝점: 본문은 그대로라 한 번에 답을 받는다', async () => {
  refuseUser = true
  try {
    const before = seen.length
    await U.withUsage({ userId: PERSON, feature: 'chat' }, () => llm.chat({ messages: [{ role: 'user', content: 'q' }], model: 'strict-model' }))
    assert.equal(seen.length - before, 1, '다시 보내지 않는다')
    const r = seen.at(-1)
    noPerson(r)
    assert.deepEqual(tagsOf(r), ['feature:chat', T, `user:${PERSON}`])
    // nothing of the old end-user retry is left
    assert.doesNotMatch(fs.readFileSync(path.join(import.meta.dirname, '..', 'lib', 'llm.js'), 'utf8'), /noUser/)
  } finally { refuseUser = false }
})

test('UT-06 PRO_LLM_KEYS=litellm: 같은 꼬리표가 본문 metadata.tags 에도(기능 예산 확인) — pool:extra 까지 머리와 같게', async () => {
  const { config } = await import('../config.js')
  const K = await import('../lib/llmKeys.js')
  const was = { ...config.llmKeys }
  Object.assign(config.llmKeys, { mode: 'litellm', secret: 'test-secret' })
  try {
    const auth = U.withUsage({ userId: PERSON, feature: 'mail', job: 'mail_poll' }, () => K.current('extra'))
    assert.deepEqual(auth.tags, ['feature:mail', 'job:mail_poll', T, `user:${PERSON}`, 'pool:extra'])
    assert.deepEqual(K.bodyTags(auth), { metadata: { tags: auth.tags } })
    assert.deepEqual(U.usageHeaders(U.labels(), auth.tags), { 'x-litellm-tags': auth.tags.join(',') })
    // the key is still the person's own in their company (that mode's per-person keys)
    assert.equal(auth.userId, PERSON)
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
