// 2026-12-02 05:55 휴대폰 녹화의 경우를 서버 끝에서 끝까지 — 실제 DB(로컬 Supabase) · 실제 턴(lib/agent.js runTurn), 라우터 · deepagents · 모델은 가짜 fetch.
// 프로젝트 방에서 「Claude Code · 내 PC」 실행이 데모 영상을 만들어 「VID demo.webm」 · 「IMG 01-login.png」 카드가 바로 위에 있고, 사람이 같은 말을
// CLI 에 한 번, 기본에게 한 번 보냈다 — 「이 영상을 내 유튭 계정에 올려줘」. 녹화에서는 「새 주제」(logprob 0.77)로 가서 에이전트가 「이 대화와 내 업로드
// 폴더에는 영상 파일이 없어요」라고 했다. 사람 · 폴더 이름은 지어낸 것이다(정하윤).
//   TV-I-01 라우터가 받는 후보: 방금 있던 주제(진행 중)의 요약이 「방금까지 사람이 있던 주제 · 이 주제에 올라온 파일: …demo.webm(영상, Claude Code · 내 PC)」로
//           시작하고 판단 모델이 읽는 앞 160자 안에 든다(요지가 길어도) · 라우터에는 사람이 쓴 말만
//   TV-I-02 라우터가 새 주제를 골라도(녹화 그대로) 에이전트가 받는 메시지에 「[이 방의 최근 결과물]」 — demo.webm 이 실행 · 폴더 경로 · 실행에 한 요청과 함께
//   TV-I-03 라우터가 같은 주제로 이어 가면 그 주제의 대화로, 같은 자료와 함께
//   TV-I-04 파일 찾기: demo.webm 은 이 대화의 파일(「내 PC」 CLI 가 만든 파일) — 이름으로도, 공유 폴더 경로로도 하나로 찾고, 그 카드의 사본으로 읽는다
//   TV-I-05 영상이 둘이면: 에이전트 자료에 둘 다 적히고 라우터 후보에도 둘 다 · 같은 이름이 두 곳에 있으면 이름으로는 고르지 않고 묻는다(ambiguous)
// Run: cd server && node --test --test-concurrency=1 test/thisVideo.integration.test.js  (needs the local Supabase)
import test, { after } from 'node:test'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'

const TENANT = `this-video-test-${crypto.randomBytes(3).toString('hex')}`
delete process.env.PRO_TENANT_FROM_HEADER
process.env.PRO_BACKGROUND = '0'
process.env.PRO_TENANT_ID = TENANT
process.env.PRO_TENANT_HOSTS = ''
process.env.PRO_ONTOLOGY_BOLT_URL = ''
process.env.PRO_CONTEXT_ROUTER_URL = 'https://router.fake.example'
process.env.PRO_MEMENTO_URL = 'http://127.0.0.1:9'
process.env.PRO_JUDGE_URL = ''
process.env.PRO_DEEPAGENTS_URL = 'https://deepagents.fake.example'
process.env.PRO_LLM_BASE_URL = 'https://llm.fake.example/v1'
process.env.PRO_LLM_API_KEY = 'test'
process.env.PRO_LLM_KEYS = 'off'
process.env.PRO_LLM_MODEL = 'fake'
process.env.PRO_LLM_FAST_MODEL = 'fake'
process.env.PRO_WORK_FOLDERS = '0'

const { config } = await import('../config.js')
const { q, pool } = await import('../lib/supa.js')
const PT = await import('../lib/projectTopics.js')
const BF = await import('../lib/browserFiles.js')

// ---------- the fakes: the router answers as told and keeps what it was sent; deepagents answers at once and keeps what it was sent ----------
const router = { calls: [], answer: null }
const agentCalls = []
const real = globalThis.fetch
globalThis.fetch = async (url, init = {}) => {
  const u = String(url)
  if (u.startsWith(config.contextRouterUrl)) {
    const body = init.body ? JSON.parse(init.body) : {}
    if (u.endsWith('/route')) {
      router.calls.push(body)
      return Response.json(router.answer(body))
    }
    return Response.json({})
  }
  if (u.startsWith(config.llm.baseUrl)) return Response.json({ choices: [{ message: { content: '{}' }, finish_reason: 'stop' }] })
  if (u.startsWith(config.deepagentsUrl)) {
    const body = init.body ? JSON.parse(init.body) : {}
    if (u.endsWith('/chat/stream')) {
      agentCalls.push(body)
      const enc = new TextEncoder()
      const ev = (e, d) => enc.encode(`event: ${e}\ndata: ${JSON.stringify(d)}\n\n`)
      const rs = new ReadableStream({ start(c) { if (body.conversation_id) c.enqueue(ev('metadata', { conversation_id: body.conversation_id })); c.enqueue(ev('message', { type: 'token', content: 'demo.webm 을 올릴게요.' })); c.close() } })
      return new Response(rs, { headers: { 'Content-Type': 'text/event-stream' } })
    }
    return Response.json(u.endsWith('/chat/stop') ? { stopped: false } : [])
  }
  if (/\/servers$|\/bindings$|\/skills\?/.test(u)) return Response.json([])
  return real(url, init)
}

const users = []
after(async () => {
  for (const u of users) {
    await q('delete from pro_messages where thread_id in (select id from pro_threads where user_id=$1)', [u.id]).catch(() => {})
    await q('delete from pro_threads where user_id=$1', [u.id]).catch(() => {})
    await q('delete from pro_profile where user_id=$1', [u.id]).catch(() => {})
    await q('delete from pro_team_members where user_id=$1', [u.id]).catch(() => {})
    await q('delete from users where id=$1', [u.id]).catch(() => {})
  }
  await q('delete from context_threads where tenant_id=$1', [TENANT]).catch(() => {})
  await q('delete from tenants where id=$1', [TENANT]).catch(() => {})
  await pool.end()
  globalThis.fetch = real
})

async function person(name) {
  const id = crypto.randomUUID()
  const u = { id, email: `tv-${id.slice(0, 8)}@lite.example`, name }
  users.push(u)
  await q(`insert into users (id, email, username, tenant_id) values ($1,$2,$3,$4)`, [id, u.email, `pgpt-${id.slice(0, 6)}`, TENANT])
  await q(`insert into pro_profile(user_id,name,email) values ($1,$2,$3) on conflict (user_id) do nothing`, [id, name, u.email])
  await q(`insert into pro_team_members(tenant_id,user_id,added_by) values ($1,$2,$2) on conflict do nothing`, [TENANT, id])
  return u
}
const ago = (min) => new Date(Date.now() - min * 60_000).toISOString()
const ins = async (tid, role, kind, content, min) => (await q(`insert into pro_messages(thread_id,role,kind,content,created_at) values ($1,$2,$3,$4,$5) returning *`, [tid, role, kind, content, ago(min)]))[0]
const FOLDER = '내 PC 에이전트 작업 · 정하윤'
const VID = 'army-vibe-coding-lab/v1/demo/output/demo.webm'
const IMG = 'army-vibe-coding-lab/v1/demo/output/01-login.png'
const CLI = { id: 'claude-code', label: 'Claude Code', where: '내 PC' }
const WORDS = '이 영상을 내 유튭 계정에 올려줘'
const runCard = (name, p, extra = {}) => ({ name, url: `http://127.0.0.1:9/storage/v1/object/public/files/folders/my-pc/${p.split('/').map(encodeURIComponent).join('/')}`,
  folder: { slug: 'my-pc-work', name: FOLDER, path: p, sha: 'abc123', editable: false }, localRun: { jobId: crypto.randomUUID(), agent: 'claude-code', folder: FOLDER, path: p, mode: 'personal' }, ...extra })
// what the router's judge reads of a candidate besides its title (context-router router/select.py hint, a context of the last day)
const judgeReads = (c) => [c.gist, c.summary].filter(Boolean).join(' / ').slice(0, 160)

// the room as the recording showed it (an older sub-topic answered by 기본 an hour ago, with a long gist; then the 「내 PC」 run)
async function room(me, { second = null } = {}) {
  const [t] = await q(`insert into pro_threads(user_id,kind,title,conversation_id) values ($1,'project','부대 바이브코딩 실습',$2) returning *`, [me.id, `army-${crypto.randomBytes(3).toString('hex')}`])
  const army = t.conversation_id
  await q(`insert into context_threads(tenant_id,user_id,conversation_id,title,summary,gist,kind,turns,updated_at) values ($1,$2,$3,$4,$5,$6,'conversation',4,$7)`,
    [TENANT, PT.scopeKey(me.id, t.id), army, '부대 바이브코딩 실습 준비', '최근 요청: 실습 안내문 써 줘\n최근 답: 안내문을 썼어요',
      Array.from({ length: 8 }, (_, i) => `실습 ${i + 1}일차 준비물과 시간표를 정리해 줘`).join(' · ').slice(0, 200), ago(60)])
  await ins(t.id, 'user', 'text', { text: '실습 안내문 써 줘', conv: army }, 61)
  await ins(t.id, 'agent', 'text', { text: '안내문을 썼어요', conv: army, context: { title: '부대 바이브코딩 실습 준비', action: 'continue', conversationId: army } }, 60)
  if (second) await ins(t.id, 'agent', 'file', second, 50)
  await ins(t.id, 'user', 'text', { text: '로그인부터 화면 데모 영상 만들어 줘', agent: CLI, typed: true }, 12)
  await ins(t.id, 'agent', 'local_run', { jobId: 'job', state: 'running' }, 12)
  await ins(t.id, 'agent', 'text', { text: '데모 영상을 만들었어요. demo.webm 과 화면 사진을 올렸어요.', localAgent: { id: 'claude-code', label: 'Claude Code', where: '내 PC' } }, 3)
  const video = await ins(t.id, 'agent', 'file', runCard('demo.webm', VID, { type: 'video/webm' }), 3)
  await ins(t.id, 'agent', 'file', runCard('01-login.png', IMG, { type: 'image/png' }), 3)
  await ins(t.id, 'user', 'text', { text: WORDS, agent: CLI, typed: true }, 2)
  return { t, army, video }
}

let me = null
async function who() {
  if (me) return me
  const { ensureTenantRow } = await import('../lib/tenant.js')
  await ensureTenantRow(TENANT).catch(() => {})
  me = await person('정하윤')
  return me
}
async function ask(t) {
  const { runTurn } = await import('../lib/agent.js')
  const before = agentCalls.length, routed = router.calls.length
  await runTurn({ user: me, session: { access_token: 'test' }, threadId: t.id, text: WORDS })
  return { call: agentCalls.slice(before).at(-1), route: router.calls.slice(routed).at(-1) }
}

test('TV-I-01 · 02 라우터가 받는 후보에 바로 위의 영상 · 새 주제로 가도(녹화 그대로) 에이전트는 「[이 방의 최근 결과물]」로 demo.webm 을 받는다', async () => {
  await who()
  const { t, army } = await room(me)
  router.answer = () => ({ conversation_id: 'fresh-topic-1', action: 'new', context: null, decision: { strategy: 'logprob', choice: '__new__', confidence: 0.77 } })
  const { call, route } = await ask(t)
  // what the router was given: the person's words only, and the sub-topic they were just in with the run's files at the head of what its judge reads
  assert.equal(route.message, WORDS)
  assert.equal(route.conversation_id, army)
  const cand = route.metadata.contexts.find((c) => c.conversation_id === army)
  assert.ok(cand, JSON.stringify(route.metadata.contexts))
  assert.equal(cand.active, true)
  assert.match(cand.summary.split('\n')[0], /^방금까지 사람이 있던 주제\(마지막 \d+분 전\) · 이 주제에 올라온 파일: 01-login\.png\(그림, Claude Code · 내 PC\), demo\.webm\(영상, Claude Code · 내 PC\)$/)
  assert.match(judgeReads(cand), /demo\.webm\(영상, Claude Code · 내 PC\)/, 'within the 160 characters the judge reads, even with a long gist')
  assert.match(cand.summary, /최근 요청: 실습 안내문 써 줘/)
  // the turn went where the router said — a conversation with no history — and still carries the video above
  assert.equal(call.conversation_id, 'fresh-topic-1')
  const msg = String(call.message)
  assert.ok(msg.startsWith(WORDS), msg.slice(0, 80))
  assert.match(msg, /\[이 방의 최근 결과물\]/)
  const lines = msg.split('\n').filter((l) => /^\d\) /.test(l))
  assert.match(lines[1], new RegExp(`^2\\) demo\\.webm · 영상 · Claude Code · 내 PC 실행이 만듦 · \\d+분 전 · 공유 폴더 "${FOLDER}"의 ${VID.replace(/\./g, '\\.')} · 요청: "로그인부터 화면 데모 영상 만들어 줘"$`))
  assert.match(lines[0], /^1\) 01-login\.png · 그림 · Claude Code · 내 PC 실행이 만듦/)
  assert.match(msg, /맞는 것이 하나뿐이면 그 파일로 하고 어느 것인지 되묻지 않는다/)
  // the person's message is filed under the new sub-topic, as before
  const [mine] = await q(`select content from pro_messages where thread_id=$1 and role='user' and content->>'text'=$2 and not (content ? 'agent')`, [t.id, WORDS])
  assert.equal(mine.content.conv, 'fresh-topic-1')
})

test('TV-I-03 라우터가 같은 주제로 이어 가면 그 주제의 대화로 — 같은 자료와 함께', async () => {
  await who()
  const { t, army } = await room(me)
  router.answer = (b) => ({ conversation_id: army, action: 'continue', context: b.metadata.contexts.find((c) => c.conversation_id === army), decision: { strategy: 'logprob', confidence: 0.91 } })
  const { call } = await ask(t)
  assert.equal(call.conversation_id, army)
  assert.match(String(call.message), /2\) demo\.webm · 영상 · Claude Code · 내 PC 실행이 만듦/)
})

test('TV-I-04 파일 찾기 — demo.webm 은 이 대화의 파일(「내 PC」 CLI 가 만든 파일): 이름으로도 폴더 경로로도 하나, 카드의 사본으로 읽는다', async () => {
  await who()
  const { t, video } = await room(me)
  const list = await BF.fileCandidates(me, t.id, { deps: { link: null, shares: [] } })
  const v = list.find((c) => c.name === 'demo.webm')
  assert.ok(v, list.map((c) => c.name).join())
  assert.equal(v.from, 'local')
  assert.equal(BF.fromText(v.from), '이 방에서 내 PC 의 CLI 에이전트(Claude Code · Codex)가 만든 파일')
  assert.equal(v.src.card, video.id)
  assert.ok(String(v.src.url).endsWith('/demo.webm'))
  // newest first: the run's two cards lead the room's files
  assert.deepEqual(list.slice(0, 2).map((c) => c.name).sort(), ['01-login.png', 'demo.webm'])
  for (const name of ['demo.webm', VID]) {
    const r = await BF.namedFiles(me, t.id, [name], { deps: { link: null, shares: [] } })
    assert.equal(r.found.length, 1, `${name}: ${JSON.stringify(r)}`)
    assert.equal(r.found[0].src.card, video.id)
    // what a browser task is handed: the card's copy, never a path on the PC
    const f = BF.asTaskFile(r.found[0])
    assert.equal(f.from, 'local')
    assert.ok(f.url && !f.path, JSON.stringify(f))
  }
  // the judge's label for the browser task's own pick (pick_file)
  assert.match(BF.fileOptions([v])[0].label, /^demo\.webm · webm · 이 방에서 내 PC 의 CLI 에이전트/)
})

test('TV-I-05 영상이 둘이면 둘 다 적힌다(에이전트가 묻는다) · 같은 이름이 두 곳이면 이름으로 고르지 않는다', async () => {
  await who()
  const intro = { name: '소개 영상.mp4', path: '/workspace/.bpmn/x/소개 영상.mp4', type: 'video/mp4' }
  const { t, army } = await room(me, { second: { ...intro, conv: null } })
  router.answer = () => ({ conversation_id: 'fresh-topic-2', action: 'new', context: null, decision: { strategy: 'logprob', confidence: 0.77 } })
  const { call, route } = await ask(t)
  const videos = String(call.message).split('\n').filter((l) => /^\d\) .* · 영상 · /.test(l))
  assert.deepEqual(videos.map((l) => l.split(' · ')[0].replace(/^\d\) /, '')), ['demo.webm', '소개 영상.mp4'])
  assert.match(videos[1], /이 방의 AI 가 만듦/)
  assert.match(String(call.message), /여럿이 맞으면 어느 것인지 묻는다/)
  // the router sees both too (the newest three files of the sub-topic)
  const cand = route.metadata.contexts.find((c) => c.conversation_id === army)
  assert.match(cand.summary.split('\n')[0], /demo\.webm\(영상, Claude Code · 내 PC\), 소개 영상\.mp4\(영상\)$/)
  // a demo.webm in two places (another run's copy): a name alone picks neither — the lookup says which are there, and the caller asks
  await ins(t.id, 'agent', 'file', runCard('demo.webm', 'other-lab/v2/demo.webm'), 1)
  const r = await BF.namedFiles(me, t.id, ['demo.webm'], { deps: { link: null, shares: [] } })
  assert.equal(r.found.length, 0)
  assert.equal(r.ambiguous.length, 1)
  assert.equal(r.ambiguous[0].options.length, 2)
  assert.ok(r.ambiguous[0].options.every((o) => /CLI agent on the person's PC/.test(o.from)), JSON.stringify(r.ambiguous[0].options))
})
