// SFL-I-01 실제 fork 사본이 실행에 들어간다 (spec skill-lifecycle 「그 사람의 이후 실행은 반영 전까지 내 fork 를 쓰고 …」): a person's turn
// (lib/agent.js runTurn → delegate) with the development database, real git skill folders and a scripted deepagents:
//   · 윤가람 — not the skill's author, not a member of its folder, only the run role a company-shared skill gives everyone — has a fork in use:
//     their turn is told to follow it (folder_read · line my-fork); the MCP folder_read with that line gives the fork's SKILL.md, not main's
//   · the stream's folder_read call is a fork run (done), with the answer and the turn's file cards as pointers
//   · 정하윤 asking the same reads no fork of 윤가람's (「내 fork 가 없어요」); 정하윤's own turn gets no fork note and is no run
//   · a process step's run (silent delegate) gets no fork note (SFL-U-18)
// Run: cd server && node --test --test-concurrency=1 test/skillForks.integration.test.js  (local database with sql/080; tenant "skillfork-it")
import test, { after } from 'node:test'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import os from 'node:os'
import path from 'node:path'
import fsp from 'node:fs/promises'
import fs from 'node:fs'

const TENANT = 'skillfork-it'
const ROOT = await fsp.mkdtemp(path.join(os.tmpdir(), 'pgl-skillfork-it-'))
{
  const repo = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..', '..')
  const real = [path.join(repo, 'backends', 'process-gpt'), path.join(os.homedir(), 'process-gpt')].find((p) => fs.existsSync(path.join(p, 'services')))
  const env = real && fs.existsSync(path.join(real, '.env')) ? (await import('dotenv')).parse(fs.readFileSync(path.join(real, '.env'))) : {}
  for (const [k, v] of Object.entries(env)) if (process.env[k] === undefined) process.env[k] = v
}
Object.assign(process.env, { PRO_TENANT_ID: TENANT, PRO_TENANT_HOSTS: '', PRO_FOLDERS_ROOT: path.join(ROOT, 'folders'), PGPT_ROOT: path.join(ROOT, 'pgpt'),
  PRO_LLM_BASE_URL: 'http://127.0.0.1:9/v1', PRO_JUDGE_URL: '', PRO_CONTEXT_ROUTER_URL: '' })
const SKILL = `견적서-쓰기-${crypto.randomBytes(2).toString('hex')}`
const installed = path.join(ROOT, 'pgpt', 'services/deepagents/skills', TENANT, 'local', SKILL)
await fsp.mkdir(installed, { recursive: true })
await fsp.writeFile(path.join(installed, 'SKILL.md'), `---\nname: ${SKILL}\ndescription: 견적 요청으로 견적서를 쓴다\n---\n# 견적서 쓰기\n단가는 원 단위로 쓴다(메인).\n`)
await fsp.mkdir(path.join(ROOT, 'pgpt', 'services/deepagents/workspace', TENANT), { recursive: true })

const { config } = await import('../config.js')
const { q, pool } = await import('../lib/supa.js')
const up = await q('select 1 from pro_skill_fork_runs limit 1').then(() => true, () => false)

// ---- a scripted deepagents: every /chat/stream call becomes a stream the test writes into ----
const realFetch = globalThis.fetch
const streams = []
let wake = []
const enc = new TextEncoder()
globalThis.fetch = async (url, opts = {}) => {
  const u = String(url)
  if (u.startsWith(config.deepagentsUrl)) {
    const body = opts.body ? JSON.parse(opts.body) : {}
    if (u.endsWith('/chat/stop')) return new Response('{}', { headers: { 'Content-Type': 'application/json' } })
    if (u.endsWith('/chat/stream')) {
      let ctl
      const h = { body, closed: false }
      const rs = new ReadableStream({ start(c) { ctl = c } })
      h.push = (event, data) => ctl.enqueue(enc.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`))
      h.end = () => { if (!h.closed) { h.closed = true; ctl.close() } }
      opts.signal?.addEventListener('abort', () => { if (!h.closed) { h.closed = true; ctl.error(Object.assign(new Error('aborted'), { name: 'AbortError' })) } })
      if (body.conversation_id) h.push('metadata', { conversation_id: body.conversation_id })
      streams.push(h)
      for (const w of wake.splice(0)) w()
      return new Response(rs, { headers: { 'Content-Type': 'text/event-stream' } })
    }
  }
  if (/\/servers$|\/bindings$/.test(u)) return new Response('[]', { headers: { 'Content-Type': 'application/json' } })
  return realFetch(url, opts)
}
const nth = async (n) => { while (streams.length < n) await new Promise((r) => wake.push(r)); return streams[n - 1] }

const { runTurn, delegate } = await import('../lib/agent.js')
const SK = await import('../lib/folders/skills.js')
const SF = await import('../lib/folders/skillForks.js')
const S = await import('../lib/folders/service.js')
const G = await import('../lib/folders/git.js')
const { callTool } = await import('../mcp/folders.js')
const session = { access_token: 'test-token' }
const users = []
const threads = []
async function person(name) {
  const u = { id: crypto.randomUUID(), name, email: `${crypto.randomBytes(3).toString('hex')}@skillfork-it.test` }
  users.push(u)
  await q(`insert into pro_profile (user_id, name, email) values ($1,$2,$3) on conflict (user_id) do update set name=$2`, [u.id, name, u.email])
  await q(`insert into users (id, email, username, tenant_id) values ($1,$2,$3,$4)`, [u.id, u.email, name, TENANT])
  return u
}
async function thread(u) {
  const [t] = await q(`insert into pro_threads(user_id,kind,title,conversation_id) values ($1,'project','견적',$2) returning id`, [u.id, `sfl-it-${crypto.randomBytes(4).toString('hex')}`])
  threads.push(t.id)
  return t.id
}
const msgs = (tid) => q('select id, role, kind, content from pro_messages where thread_id=$1 order by created_at', [tid])
const parse = (r) => JSON.parse(r.content[0].text)

after(async () => {
  globalThis.fetch = realFetch
  if (up) {
    await q(`delete from pro_skill_fork_runs where tenant_id=$1`, [TENANT]).catch(() => {})
    await q(`delete from resource_pull_requests where tenant_id=$1`, [TENANT]).catch(() => {})
    for (const t of ['pro_folders', 'pro_skill_visibility']) await q(`delete from ${t} where tenant_id=$1`, [TENANT]).catch(() => {})
    if (threads.length) { await q('delete from pro_messages where thread_id = any($1)', [threads]).catch(() => {}); await q('delete from pro_threads where id = any($1)', [threads]).catch(() => {}) }
    for (const u of users) {
      await q(`delete from notifications where user_id=$1`, [u.id]).catch(() => {})
      await q(`delete from pro_profile where user_id=$1`, [u.id]).catch(() => {})
      await q(`delete from users where id=$1`, [u.id]).catch(() => {})
    }
  }
  await pool.end()
  const { closeOntology } = await import('../lib/ontology/store.js')
  await closeOntology().catch(() => {})
  await fsp.rm(ROOT, { recursive: true, force: true })
})

test('SFL-I-01 작성자도 구성원도 아닌 runner 의 턴이 자기 fork 를 읽고, 그 턴이 fork 실행으로 남는다', { skip: !up && 'no database with sql/080' }, async () => {
  await q('insert into tenants (id) values ($1) on conflict do nothing', [TENANT])
  const 한도윤 = await person('한도윤'), 윤가람 = await person('윤가람'), 정하윤 = await person('정하윤')
  await q(`insert into pro_skill_visibility (tenant_id, skill_name, visibility, author_id) values ($1,$2,'tenant',$3)`, [TENANT, SKILL, 한도윤.id])
  const folder = await SK.ensureSkillFolder(SKILL)
  assert.equal(await S.roleOf(folder, 윤가람), 'runner', '구성원이 아닌 runner')
  // 윤가람's fork with an edited SKILL.md (as a refinement leaves it)
  const { v } = await SF.forkFor(folder, 윤가람)
  const dir = path.join(ROOT, 'wt-fork')
  await G.git(folder.repo_path, ['worktree', 'add', '-q', dir, v.branch])
  await fsp.writeFile(path.join(dir, 'SKILL.md'), `---\nname: ${SKILL}\ndescription: 견적 요청으로 견적서를 쓴다\n---\n# 견적서 쓰기\n단가는 천 원 단위에서 올림한다(내 fork).\n`)
  await G.commitAll(dir, '반올림', { name: '윤가람', email: 윤가람.email })
  await G.git(folder.repo_path, ['worktree', 'remove', '--force', dir])
  await S.setStatus(v, 'ready')

  // the person's turn: told to follow the fork
  const tid = await thread(윤가람)
  const n0 = streams.length
  const p = runTurn({ user: 윤가람, session, threadId: tid, text: '다음 견적서 써 줘: 볼트 1,234개 단가 812원' })
  const h = await nth(n0 + 1)
  assert.match(h.body.message, /\[내 fork\]/)
  assert.ok(h.body.message.includes(`folder "${folder.slug}", line "my-fork", path "SKILL.md"`), 'fork 를 읽는 방법')
  // the agent reads it as told (MCP folder_read with the line): the fork's text, not main's — as 윤가람
  const read = parse(await callTool(윤가람, 'folder_read', { folder: folder.slug, path: 'SKILL.md', line: 'my-fork' }))
  assert.match(read.text, /천 원 단위에서 올림한다\(내 fork\)/)
  assert.doesNotMatch(read.text, /\(메인\)/)
  // 정하윤 with the same arguments reads no fork of 윤가람's
  const other = parse(await callTool(정하윤, 'folder_read', { folder: folder.slug, path: 'SKILL.md', line: 'my-fork' }))
  assert.equal(other.noFork, true)
  assert.equal(other.text, undefined)
  h.push('message', { type: 'tool_start', tool: 'folder_read', input: { folder: folder.slug, path: 'SKILL.md', line: 'my-fork' } })
  h.push('message', { type: 'tool_end', tool: 'folder_read', output: JSON.stringify(read) })
  h.push('message', { type: 'token', content: '견적서를 썼어요: 볼트 1,234개 × 1,000원(천 원 단위 올림).' })
  h.end()
  const answer = await p
  assert.match(answer.content.text, /견적서를 썼어요/)
  const [run] = await q(`select * from pro_skill_fork_runs where variation_id=$1`, [v.id])
  assert.ok(run, 'fork 실행 기록')
  assert.equal(run.status, 'done')
  assert.equal(run.user_id, 윤가람.id)
  assert.equal(String(run.message_id), String(answer.id))

  // 정하윤's own turn: no fork note, no run
  const tid2 = await thread(정하윤)
  const p2 = runTurn({ user: 정하윤, session, threadId: tid2, text: '견적서 써 줘: 너트 10개' })
  const h2 = await nth(n0 + 2)
  assert.doesNotMatch(h2.body.message, /\[내 fork\]/)
  h2.push('message', { type: 'token', content: '썼어요.' }); h2.end()
  await p2
  assert.equal((await q(`select count(*)::int as n from pro_skill_fork_runs where variation_id=$1`, [v.id]))[0].n, 1)

  // a process step's run (silent): no fork note — the step follows main
  const tid3 = await thread(윤가람)
  const p3 = delegate({ user: 윤가람, session, threadId: tid3, silent: true, text: "프로세스의 '견적' 단계예요." })
  const h3 = await nth(n0 + 3)
  assert.doesNotMatch(h3.body.message, /\[내 fork\]/, 'SFL-U-18 프로세스 단계에는 안내가 가지 않는다')
  h3.push('message', { type: 'token', content: '단계 결과' }); h3.end()
  await p3
  const all = await msgs(tid)
  assert.ok(all.some((m) => m.role === 'agent'))
})
