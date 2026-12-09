// 스킬의 「내 fork」 · 개선 후보 · 고른 파일 반영 · 결과물 허락 (change openspec/changes/skill-fork-lifecycle — spec skill-lifecycle):
//   SFL-U-01 다시 다듬으면 같은 fork 에 이어서 쌓인다 · 이번에 바뀐 것이 없으면 fork 는 그대로
//   SFL-U-02 동시에 만들어도 fork 는 하나
//   SFL-U-03 앞의 다듬기가 도는 동안 다시 다듬으라고 하면 기다리지 않고 알린다(409 fork_busy)
//   SFL-U-04 메인으로 돌아가면 다음 턴에 fork 안내가 없다 · 남의 fork 에 부르면 403
//   SFL-U-05 메인이 바뀌면 fork 가 따라가고, 겹치면 알린다(같은 메인 판에 한 번)
//   SFL-U-06 옛 변형 · 다른 기능이 만든 반영 요청도 같은 목록(옛 후보 · 원래 폴더에서)
//   SFL-U-07 모두 반영되면 fork 가 정리된다(반영됨 · 요청 닫힘 · 실행 기록 지움 · 안내 없음)
//   SFL-U-08 반영 권한이 없으면 403, 후보에 없는 파일이면 400
//   SFL-U-09 결과물: 허락 없음 · 검토자 아님 · 그 후보의 실행에 없는 카드 → 403
//   SFL-U-11 다듬기가 멈춰도 그때까지의 변경은 fork 에, 처음 fork 가 빈 채로 멈추면 남지 않는다
//   SFL-U-12 내 fork 는 인계하지 않는다(409)
//   SFL-U-13 fork 기능이 꺼진 서버(git 공급자 모드)는 지금 길(실행마다 변형)
//   SFL-U-14 폴더에 든 결과물 파일은 검토자의 폴더 권한으로만(없으면 이름만 · 열기 403)
//   SFL-U-15 「지금은 안 함」 뒤에 다시 요청할 수 있고, 같은 날 두 번째 알림은 없다
//   SFL-U-16 묻는 카드는 한 번만 답한다(409) · 다른 사람은 404 · 쓸 수 없게 된 스킬은 409
//   SFL-U-17 남의 fork 는 버릴 수 없다(403) · 주인이 버리면 요청이 닫힌다
//   SFL-U-18 · 19 fork 안내가 가는 턴: 사람의 메시지 턴 · 프롬프트 예약 작업만(silent · 폴더 실행 대화방 · 좁힌 일은 아님)
//   F-SFL-05(서버) 파일 하나만 골라 반영 → 메인에 그 파일만, 나머지는 후보, 작업자에게 「반영됐어요(파일 1개)」
// The database (sql/080), real git folders in a temporary directory (tenant "skillfork-test"), storage of the local Supabase; no model.
//   cd server && node --test --test-concurrency=1 test/skillForks.test.js
import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import http from 'node:http'
import os from 'node:os'
import path from 'node:path'
import fsp from 'node:fs/promises'
import fs from 'node:fs'
import express from 'express'

const TENANT = 'skillfork-test'
const ROOT = await fsp.mkdtemp(path.join(os.tmpdir(), 'pgl-skillfork-'))
{
  const repo = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..', '..')
  const real = [path.join(repo, 'backends', 'process-gpt'), path.join(os.homedir(), 'process-gpt')].find((p) => fs.existsSync(path.join(p, 'services')))
  const env = real && fs.existsSync(path.join(real, '.env')) ? (await import('dotenv')).parse(fs.readFileSync(path.join(real, '.env'))) : {}
  for (const [k, v] of Object.entries(env)) if (process.env[k] === undefined) process.env[k] = v
}
Object.assign(process.env, { PRO_TENANT_ID: TENANT, PRO_TENANT_HOSTS: '', PRO_FOLDERS_ROOT: path.join(ROOT, 'folders'), PGPT_ROOT: path.join(ROOT, 'pgpt'),
  PRO_LLM_BASE_URL: 'http://127.0.0.1:9/v1', PRO_JUDGE_URL: '', PRO_DEEPAGENTS_URL: 'http://127.0.0.1:9' })
const SKILL = `견적서-쓰기-${crypto.randomBytes(2).toString('hex')}`
const installed = path.join(ROOT, 'pgpt', 'services/deepagents/skills', TENANT, 'local', SKILL)
await fsp.mkdir(installed, { recursive: true })
await fsp.writeFile(path.join(installed, 'SKILL.md'), `---\nname: ${SKILL}\ndescription: 견적 요청으로 견적서를 쓴다\n---\n# 견적서 쓰기\n단가는 원 단위로 쓴다.\n`)
await fsp.writeFile(path.join(installed, '예시.md'), '예시 견적서\n')
await fsp.writeFile(path.join(installed, '양식.md'), '양식 v1\n줄 둘\n')
await fsp.mkdir(path.join(ROOT, 'pgpt', 'services/deepagents/workspace', TENANT), { recursive: true })

const { q, pool } = await import('../lib/supa.js')
const db = await q(`select 1 from pro_skill_fork_runs limit 1`).then(() => true).catch(() => false)
const S = await import('../lib/folders/service.js')
const SK = await import('../lib/folders/skills.js')
const SF = await import('../lib/folders/skillForks.js')
const W = await import('../lib/folders/work.js')
const M = await import('../lib/folders/merge.js')
const G = await import('../lib/folders/git.js')
const SE = await import('../lib/folders/seats.js')
const { handover } = await import('../lib/folders/handover.js')
const { folderRoutes } = await import('../routes/folders.js')
const { withLang } = await import('../lib/lang.js')
const skipDb = { skip: !db && 'no database with sql/080' }

const users = []
async function person(name) {
  const u = { id: crypto.randomUUID(), name, email: `${crypto.randomBytes(3).toString('hex')}@skillfork.test` }
  users.push(u)
  await q(`insert into pro_profile (user_id, name, email) values ($1,$2,$3) on conflict (user_id) do update set name=$2`, [u.id, name, u.email])
  await q(`insert into users (id, email, username, tenant_id) values ($1,$2,$3,$4)`, [u.id, u.email, name, TENANT])
  return u
}
let 한도윤, 윤가람, 정하윤, folder, server, base
const threadOf = async (u) => (await q(`insert into pro_threads (user_id, kind, title) values ($1,'chat','채팅') returning id`, [u.id]))[0].id
// one refinement run as the chat runs it (work.js startChatWork → the agent writes in the checkout → finishChatWork), no model
async function refine(u, files, { stopped = false, threadId = null } = {}) {
  const t = threadId || await threadOf(u)
  const work = await W.startChatWork({ user: u, folder, text: '견적서 쓰기 스킬 다듬어', threadId: t })
  const dir = S.runCheckoutDir(work.room, folder)
  for (const [rel, body] of Object.entries(files)) {
    if (body === null) await fsp.rm(path.join(dir, rel), { force: true })
    else { await fsp.mkdir(path.dirname(path.join(dir, rel)), { recursive: true }); await fsp.writeFile(path.join(dir, rel), body) }
  }
  const msg = await W.finishChatWork({ user: u, folder, v: work.v, threadId: t, room: work.room, seeded: null, run: work.run, stopped, fork: work.fork })
  return { work, msg, threadId: t }
}
const main = (p) => G.show(folder.repo_path, folder.default_branch, p).then((b) => b.toString('utf8'), () => null)
const onBranch = async (v, p) => G.show(folder.repo_path, (await S.variationById(v.id)).branch, p).then((b) => b.toString('utf8'), () => null)
const notes = (u, type = 'skill_fork') => q(`select title, description, url from notifications where user_id=$1 and type=$2 order by time_stamp`, [u.id, type])
// the folders router with a stand-in sign-in (x-test-user)
async function call(u, method, p, body) {
  const r = await fetch(`${base}/api${p}`, { method, headers: { 'Content-Type': 'application/json', 'x-test-user': u.id }, body: body ? JSON.stringify(body) : undefined })
  const t = await r.text()
  return { status: r.status, body: t ? JSON.parse(t) : null }
}

before(async () => {
  if (!db) return
  await q('insert into tenants (id) values ($1) on conflict do nothing', [TENANT])
  한도윤 = await person('한도윤'); 윤가람 = await person('윤가람'); 정하윤 = await person('정하윤')
  await q(`insert into pro_skill_visibility (tenant_id, skill_name, visibility, author_id) values ($1,$2,'tenant',$3)`, [TENANT, SKILL, 한도윤.id])
  folder = await SK.ensureSkillFolder(SKILL)
  const app = express()
  app.use(express.json())
  const auth = (req, res, next) => { const u = users.find((x) => x.id === req.headers['x-test-user']); if (!u) return res.status(401).end(); req.user = { ...u }; req.session = { access_token: 'test' }; next() }
  app.use('/api', (req, res, next) => withLang('ko', () => next()), folderRoutes(auth))
  server = http.createServer(app)
  await new Promise((r) => server.listen(0, '127.0.0.1', r))
  base = `http://127.0.0.1:${server.address().port}`
})
after(async () => {
  if (db) {
    await q(`delete from pro_skill_fork_runs where tenant_id=$1`, [TENANT]).catch(() => {})
    await q(`delete from resource_pull_requests where tenant_id=$1`, [TENANT]).catch(() => {})
    await q(`delete from skill_contributions where tenant_id=$1`, [TENANT]).catch(() => {})
    await q(`delete from tenant_git_config where tenant_id=$1`, [TENANT]).catch(() => {})
    for (const t of ['pro_folders', 'pro_skill_visibility']) await q(`delete from ${t} where tenant_id=$1`, [TENANT]).catch(() => {})
    for (const u of users) {
      await q(`delete from notifications where user_id=$1`, [u.id]).catch(() => {})
      await q(`delete from pro_messages where thread_id in (select id from pro_threads where user_id=$1)`, [u.id]).catch(() => {})
      await q(`delete from pro_threads where user_id=$1`, [u.id]).catch(() => {})
      await q(`delete from pro_profile where user_id=$1`, [u.id]).catch(() => {})
      await q(`delete from users where id=$1`, [u.id]).catch(() => {})
    }
  }
  server?.close()
  await pool.end()
  await fsp.rm(ROOT, { recursive: true, force: true })
})

test('SFL-U-18 · 19 fork 안내가 가는 턴은 사람의 메시지 턴과 프롬프트 예약 작업뿐', () => {
  assert.equal(SF.noteApplies({ personTurn: true }), true, '사람의 메시지 턴')
  assert.equal(SF.noteApplies({ scheduleId: 's1' }), true, '프롬프트 예약 작업의 턴')
  assert.equal(SF.noteApplies({ silent: true, personTurn: false }), false, '프로세스 단계 · 마이닝(silent)')
  assert.equal(SF.noteApplies({ silent: true, scheduleId: 's1' }), false)
  assert.equal(SF.noteApplies({ folderPin: true, personTurn: true }), false, '공유 폴더 다듬기 실행 대화방')
  assert.equal(SF.noteApplies({ narrow: true, personTurn: true }), false)
  assert.equal(SF.noteApplies({}), false, '사람의 말도 예약 작업도 아닌 턴')
})

test('F-SFL-01(서버) · SFL-U-01 처음 다듬으면 fork 가 생기고, 다시 다듬으면 같은 fork 에 쌓이며, 바뀐 것이 없으면 그대로', skipDb, async () => {
  assert.equal(await SF.ready(), true)
  const first = await refine(윤가람, { 'SKILL.md': `---\nname: ${SKILL}\ndescription: 견적 요청으로 견적서를 쓴다\n---\n# 견적서 쓰기\n단가는 천 원 단위에서 올림한다.\n` })
  const fork = await SF.forkOf(folder, 윤가람.id)
  assert.ok(fork && SF.isFork(fork) && fork.source.use === true)
  assert.equal(first.msg.kind, 'folder_variation')
  assert.equal(first.msg.content.fork.created, true)
  assert.deepEqual(first.msg.content.files.map((f) => f.path), ['SKILL.md'])
  assert.match(await main('SKILL.md'), /원 단위로/, '메인은 그대로')
  assert.ok(first.msg.content.requested?.pr, '후보 = 반영 요청 행')
  const second = await refine(윤가람, { '예시.md': '예시 견적서 — 천 원 단위 올림\n' })
  const again = await SF.forkOf(folder, 윤가람.id)
  assert.equal(again.id, fork.id, '새 변형 없이 같은 fork')
  assert.deepEqual(second.msg.content.files.map((f) => f.path), ['예시.md'], '이번에 바뀐 파일만')
  assert.equal(second.msg.content.fork.total, 2, 'fork 전체에서 바뀐 파일 2개')
  assert.equal(second.msg.content.requested.pr, first.msg.content.requested.pr, '반영 요청은 하나')
  assert.equal((await q(`select count(*)::int as n from pro_folder_variations where folder_id=$1 and holder_id=$2 and status in ('open','ready','conflicted')`, [folder.id, 윤가람.id]))[0].n, 1)
  const none = await refine(윤가람, {})
  assert.equal(none.msg.kind, 'chip')
  assert.match(none.msg.content.text, /이번에는 바뀐 파일이 없어요/)
  assert.equal((await SF.forkOf(folder, 윤가람.id)).id, fork.id)
  // the author hears it once; the second refinement told nobody again
  const toAuthor = await notes(한도윤, 'merge_request')
  assert.equal(toAuthor.length <= 1, true, `작성자 알림 ${toAuthor.length}`)
})

test('SFL-U-02 동시에 만들어도 fork 는 하나', skipDb, async () => {
  const [a, b] = await Promise.all([SF.forkFor(folder, 정하윤), SF.forkFor(folder, 정하윤)])
  assert.equal(a.v.id, b.v.id)
  assert.equal([a.created, b.created].filter(Boolean).length, 1)
  const [n] = await q(`select count(*)::int as n from pro_folder_variations where folder_id=$1 and holder_id=$2 and source->>'skill_fork'='true' and status in ('open','ready','conflicted')`, [folder.id, 정하윤.id])
  assert.equal(n.n, 1)
  await S.discard(folder, await S.variationById(a.v.id))
})

test('SFL-U-03 앞의 다듬기가 도는 동안의 두 번째 다듬기는 409 fork_busy', skipDb, async () => {
  const t = await threadOf(윤가람)
  const running = await W.startChatWork({ user: 윤가람, folder, text: '다듬어', threadId: t })
  await assert.rejects(W.startChatWork({ user: 윤가람, folder, text: '또 다듬어', threadId: t }), (e) => e.status === 409 && e.code === 'fork_busy' && /다른 다듬기가 진행 중/.test(e.message))
  await W.finishChatWork({ user: 윤가람, folder, v: running.v, threadId: t, room: running.room, seeded: null, run: running.run, fork: running.fork })
})

test('SFL-U-11 멈춘 다듬기도 그때까지의 변경은 fork 에 · 처음 fork 가 빈 채로 멈추면 남지 않는다', skipDb, async () => {
  const before = await G.head(folder.repo_path, `refs/heads/${(await SF.forkOf(folder, 윤가람.id)).branch}`)
  const r = await refine(윤가람, { '메모.md': '멈추기 전에 쓴 줄\n' }, { stopped: true })
  const fork = await SF.forkOf(folder, 윤가람.id)
  assert.match(await onBranch(fork, '메모.md'), /멈추기 전에/)
  assert.equal(await G.mergeBase(folder.repo_path, before, fork.branch), before, '앞의 커밋을 잃지 않는다')
  assert.equal(r.msg.kind, 'folder_variation')
  // someone's first fork, stopped with nothing changed: no fork stays
  const empty = await refine(정하윤, {}, { stopped: true })
  assert.match(empty.msg.content.text, /내 fork 를 남기지 않았어요/)
  assert.equal(await SF.forkOf(folder, 정하윤.id), null)
})

test('SFL-U-04 메인으로 돌아가면 안내가 없고, 다시 쓰면 돌아온다 · 남의 fork 는 403', skipDb, async () => {
  const fork = await SF.forkOf(folder, 윤가람.id)
  assert.ok((await withLang('ko', () => SF.turnNote(윤가람))).forks.some((f) => f.id === fork.id))
  const off = await call(윤가람, 'POST', `/folders/${folder.slug}/skill/fork/use`, { use: false })
  assert.equal(off.status, 200)
  assert.equal((await SF.turnNote(윤가람)).text, '', 'fork 안내 없음')
  assert.equal((await SF.myFork(folder, 윤가람)).use, false)
  const cands = (await call(한도윤, 'GET', `/folders/${folder.slug}/skill/candidates`)).body.candidates
  assert.ok(cands.some((c) => c.id === fork.id), 'fork 는 후보로 남는다')
  const other = await call(정하윤, 'POST', `/folders/${folder.slug}/skill/fork/use`, { use: false, variation: fork.id })
  assert.equal(other.status, 403)
  assert.equal((await call(윤가람, 'POST', `/folders/${folder.slug}/skill/fork/use`, { use: true })).status, 200)
  assert.match((await withLang('ko', () => SF.turnNote(윤가람))).text, /folder_read 도구로 읽으세요 — folder ".+", line "my-fork"/)
})

test('SFL-U-12 내 fork 는 인계하지 않는다(409)', skipDb, async () => {
  const fork = await SF.forkOf(folder, 윤가람.id)
  await assert.rejects(handover(folder, fork, 윤가람, { to: { id: 정하윤.id }, next: '이어서 해 주세요' }), (e) => e.status === 409 && e.code === 'fork_no_handover')
  assert.equal((await SF.forkOf(folder, 윤가람.id)).id, fork.id)
})

test('SFL-U-05 메인이 바뀌면 fork 가 따라가고, 겹치면 알린다(같은 메인 판에 한 번)', skipDb, async () => {
  // main moves on a file the fork did not touch (양식.md) — a merge of someone's variation
  const v = await S.createVariation(folder, { title: '양식 고침', kind: 'person', holder: { type: 'user', id: 한도윤.id, name: '한도윤' }, createdBy: 한도윤.id })
  const dir = path.join(ROOT, 'wt-form')
  await G.git(folder.repo_path, ['worktree', 'add', '-q', dir, v.branch])
  await fsp.writeFile(path.join(dir, '양식.md'), '양식 v2\n줄 둘\n')
  await G.commitAll(dir, '양식 v2', { name: '한도윤', email: 한도윤.email })
  await G.git(folder.repo_path, ['worktree', 'remove', '--force', dir])
  await S.setStatus(v, 'ready')
  const merged = await M.start(folder, 한도윤, [v.id])
  assert.equal(merged.status, 'done')
  const fork = await SF.forkOf(folder, 윤가람.id)
  assert.equal(await onBranch(fork, '양식.md'), '양식 v2\n줄 둘\n', 'fork 가 메인을 받았다')
  assert.match(await onBranch(fork, 'SKILL.md'), /천 원 단위/, '자기 고침은 그대로')
  // main and the fork change the same line: the fork stays, marked, its person hears it once
  await fsp.writeFile(path.join(folder.repo_path, '예시.md'), '예시 견적서 — 메인에서 고침\n')
  await S.commitMain(folder, { name: '한도윤', email: 한도윤.email }, '예시 고침')
  const headBefore = await G.head(folder.repo_path, `refs/heads/${fork.branch}`)
  const a = await SF.syncMain(folder, await S.variationById(fork.id))
  const b = await SF.syncMain(folder, await S.variationById(fork.id))
  assert.deepEqual(a.conflict, ['예시.md'])
  assert.deepEqual(b.conflict, ['예시.md'])
  assert.equal(await G.head(folder.repo_path, `refs/heads/${fork.branch}`), headBefore, 'fork 는 그대로')
  const heard = (await notes(윤가람)).filter((n) => /겹치는 곳/.test(n.title))
  assert.equal(heard.length, 1, '같은 메인 판에 한 번')
  const c = (await call(한도윤, 'GET', `/folders/${folder.slug}/skill/candidates`)).body.candidates.find((x) => x.id === fork.id)
  assert.deepEqual(c.behind.files, ['예시.md'], '후보에 「메인과 겹침」')
})

test('SFL-U-05b 작업본이 펼쳐진 동안(다듬기 실행 중)에는 메인을 합치지 않고, 실행이 끝나면 합친다 — 변형의 자리 · 임대 안에서', skipDb, async () => {
  // (the overlap of SFL-U-05 settled first: 윤가람's fork takes main's 예시 so main can come in cleanly)
  const t = await threadOf(윤가람)
  const fix = await W.startChatWork({ user: 윤가람, folder, text: '예시 맞추기', threadId: t })
  await fsp.writeFile(path.join(S.runCheckoutDir(fix.room, folder), '예시.md'), await main('예시.md'))
  await W.finishChatWork({ user: 윤가람, folder, v: fix.v, threadId: t, room: fix.room, seeded: null, run: fix.run, fork: fix.fork })
  await new Promise((r) => setTimeout(r, 300))
  // a run holds the fork's working copy; main moves meanwhile
  const run = await W.startChatWork({ user: 윤가람, folder, text: '다듬어', threadId: t })
  await fsp.writeFile(path.join(folder.repo_path, '부록.md'), '부록 v1\n')
  await S.commitMain(folder, { name: '한도윤', email: 한도윤.email }, '부록')
  const fork = await S.variationById(run.v.id)
  const head = await G.head(folder.repo_path, `refs/heads/${fork.branch}`)
  const busy = await SF.syncMain(folder, { ...fork, worktree_path: null })
  assert.equal(busy.skipped, 'busy', '펼쳐진 작업본 아래에서 가지를 옮기지 않는다(미리 읽은 행이 비어 있어도 자리를 다시 본다)')
  assert.equal(await G.head(folder.repo_path, `refs/heads/${fork.branch}`), head)
  // the run ends: main comes in after it
  await W.finishChatWork({ user: 윤가람, folder, v: run.v, threadId: t, room: run.room, seeded: null, run: run.run, fork: run.fork })
  await SF.syncMain(folder, await S.variationById(fork.id))
  assert.equal(await onBranch(fork, '부록.md'), '부록 v1\n', '실행이 끝난 뒤 메인이 들어왔다')
})

test('SFL-U-06 옛 변형 · 원래 폴더에서 온 반영 요청도 같은 목록에', skipDb, async () => {
  const old = await S.createVariation(folder, { title: '옛 고침', kind: 'chat', holder: { type: 'user', id: 정하윤.id, name: '정하윤' }, createdBy: 정하윤.id, source: { label: '정하윤 님의 채팅 요청' } })
  const fromFolder = await S.createVariation(folder, { title: '원본 폴더 바뀜', kind: 'person', holder: { type: 'user', id: 한도윤.id, name: '한도윤' }, createdBy: 한도윤.id,
    source: { from: { slug: 'src', name: '원본', dir: '' }, candidate: 'source' } })
  for (const [v, file] of [[old, '옛.md'], [fromFolder, '원본.md']]) {
    const dir = path.join(ROOT, `wt-${v.id.slice(0, 6)}`)
    await G.git(folder.repo_path, ['worktree', 'add', '-q', dir, v.branch])
    await fsp.writeFile(path.join(dir, file), '내용\n')
    await G.commitAll(dir, file, { name: 'x', email: 'x@skillfork.test' })
    await G.git(folder.repo_path, ['worktree', 'remove', '--force', dir])
    await S.setStatus(v, 'ready')
    await SK.requestMerge(folder, await S.variationById(v.id), v.holder_id === 정하윤.id ? 정하윤 : 한도윤)
  }
  const list = (await call(윤가람, 'GET', `/folders/${folder.slug}/skill/candidates`)).body.candidates
  assert.equal(list.find((c) => c.id === old.id)?.kind, 'old')
  assert.equal(list.find((c) => c.id === fromFolder.id)?.kind, 'folder')
  const mineFork = await SF.forkOf(folder, 윤가람.id)
  assert.equal(list.find((c) => c.id === mineFork.id)?.kind, 'fork')
  assert.equal((await S.variationById(old.id)).status, 'ready', '옛 변형은 그대로')
  // (the author's own candidate has no reviewer: process-gpt's trigger would tell the author about their own request)
  const [pr] = await q(`select reviewer_id from resource_pull_requests where id=$1`, [(await S.variationById(fromFolder.id)).source.pr_id])
  assert.equal(pr.reviewer_id, null)
})

test('SFL-U-08 반영 권한이 없으면 403, 후보의 바뀐 파일이 아니면 400', skipDb, async () => {
  const fork = await SF.forkOf(folder, 윤가람.id)
  const no = await call(정하윤, 'POST', `/folders/${folder.slug}/merge`, { ids: [fork.id], picks: { [fork.id]: ['SKILL.md'] } })
  assert.equal(no.status, 403)
  const bad = await call(한도윤, 'POST', `/folders/${folder.slug}/merge`, { ids: [fork.id], picks: { [fork.id]: ['양식.md'] } })
  assert.equal(bad.status, 400)
  assert.equal(bad.body.code, 'pick_not_changed')
  assert.match(bad.body.error, /후보의 바뀐 파일이 아니에요/)
})

test('F-SFL-05(서버) 파일 하나만 골라 반영 — 그 파일만 메인에, 나머지는 후보, 작업자에게 「반영됐어요(파일 1개)」', skipDb, async () => {
  const fork = await SF.forkOf(folder, 윤가람.id)
  // (the overlap on 예시.md is settled first: the fork takes main's 예시 back so only SKILL.md · 메모.md stay)
  const before = (await SF.candidateFiles(folder, fork)).map((f) => f.path).sort()
  assert.ok(before.includes('SKILL.md'))
  const r = await call(한도윤, 'POST', `/folders/${folder.slug}/merge`, { ids: [fork.id], picks: { [fork.id]: ['SKILL.md'] } })
  assert.equal(r.status, 200, JSON.stringify(r.body))
  assert.equal(r.body.status, 'done')
  assert.match(await main('SKILL.md'), /천 원 단위에서 올림/, '고른 파일이 메인에')
  assert.equal(await main('메모.md'), null, '고르지 않은 파일은 메인에 없다')
  const after = await S.variationById(fork.id)
  assert.ok(['ready', 'conflicted'].includes(after.status), '후보는 닫히지 않는다')
  const left = (await SF.candidateFiles(folder, after)).map((f) => f.path)
  assert.ok(!left.includes('SKILL.md') && left.includes('메모.md'), `남은 파일 ${left}`)
  const heard = (await notes(윤가람)).filter((n) => /반영됐어요/.test(n.title)).at(-1)
  assert.match(heard.title, /파일 1개/)
  assert.match(heard.description, /나머지 \d+개는 후보로 남아요/)
  const refs = await G.git(folder.repo_path, ['for-each-ref', 'refs/picks/'], { check: false })
  assert.equal(refs.trim(), '', '고른 파일 커밋의 참조는 지운다')
})

test('SFL-U-09 · F-SFL-04(서버) 결과물: 요청 → 허락 → 보임 → 거둠 → 403, 검토자 아님 · 실행에 없는 카드 403', skipDb, async () => {
  const fork = await SF.forkOf(folder, 윤가람.id)
  const t = await threadOf(윤가람)
  const [ans] = await q(`insert into pro_messages (thread_id, role, kind, content) values ($1,'agent','text',$2) returning id`, [t, { text: '견적서를 썼어요: 볼트 1,234개 × 1,000원' }])
  const [card] = await q(`insert into pro_messages (thread_id, role, kind, content) values ($1,'agent','file',$2) returning id`, [t, { name: '견적서.md', url: 'https://example.invalid/견적서.md' }])
  const [stray] = await q(`insert into pro_messages (thread_id, role, kind, content) values ($1,'agent','file',$2) returning id`, [t, { name: '다른 대화.md', url: 'https://example.invalid/x.md' }])
  const [mail] = await q(`insert into pro_messages (thread_id, role, kind, content) values ($1,'agent','file',$2) returning id`, [t, { name: '메일 첨부.pdf', private: { key: 'k' } }])
  assert.equal(await SF.recordRun({ forkIds: [fork.id], user: 윤가람, threadId: t, msgId: ans.id, fileIds: [card.id, mail.id], status: 'done' }), 1)
  await SF.recordRun({ forkIds: [fork.id], user: 윤가람, threadId: t, msgId: null, fileIds: [], status: 'failed' })
  const list = `/folders/${folder.slug}/skill/candidates/${fork.id}/outputs`
  assert.equal((await call(한도윤, 'GET', list)).status, 403, '허락 전')
  const asked = await call(한도윤, 'POST', `${list}/ask`)
  assert.equal(asked.body.state, 'open')
  assert.ok((await notes(윤가람)).some((n) => /결과물을 보고 싶어 해요/.test(n.title)))
  const mine = (await call(윤가람, 'GET', `/folders/${folder.slug}/skill/candidates`)).body.candidates.find((c) => c.id === fork.id)
  assert.equal(mine.outputs.asks[0].name, '한도윤', '작업자의 후보에 요청 카드')
  assert.deepEqual(mine.runs, { n: 2, done: 1, failed: 1 })
  assert.equal((await call(정하윤, 'POST', `${list}/share`, { shared: true })).status, 403, '작업자만 허락')
  assert.equal((await call(윤가람, 'POST', `${list}/share`, { shared: true })).status, 200)
  const seen = await call(한도윤, 'GET', list)
  assert.equal(seen.status, 200)
  assert.match(seen.body.runs.find((x) => x.status === 'done').text, /견적서를 썼어요/)
  assert.deepEqual(seen.body.runs.find((x) => x.status === 'done').files.map((f) => f.name), ['견적서.md'], '비공개 카드는 빠진다')
  assert.equal((await call(정하윤, 'GET', list)).status, 403, '검토자가 아닌 팀원')
  assert.equal((await call(한도윤, 'GET', `${list}/files/${stray.id}`)).status, 403, '그 후보의 실행에 없는 카드')
  assert.equal((await call(한도윤, 'GET', `${list}/files/${mail.id}`)).status, 403, '비공개 카드')
  const opened = await call(한도윤, 'GET', `${list}/files/${card.id}`)
  assert.equal(opened.status, 200)
  assert.equal(opened.body.name, '견적서.md')
  assert.equal((await call(윤가람, 'POST', `${list}/share`, { shared: false })).status, 200)
  assert.equal((await call(한도윤, 'GET', list)).status, 403, '거둔 뒤')
})

test('SFL-U-14 폴더에 든 결과물 파일은 검토자 자신의 폴더 권한으로만 연다', skipDb, async () => {
  const fork = await SF.forkOf(folder, 윤가람.id)
  // a shared folder 윤가람 is in and 한도윤 is not; 정하윤 (an agent owner of the skill: a reviewer) is
  const f = await S.createFolder({ id: 윤가람.id, name: '윤가람', email: 윤가람.email }, { name: `견적 보관-${crypto.randomBytes(2).toString('hex')}` })
  await fsp.writeFile(path.join(f.repo_path, '견적서-최종.md'), '최종 견적서\n')
  await S.commitMain(f, { name: '윤가람', email: 윤가람.email }, '최종')
  const blob = (await G.lsTree(f.repo_path, 'main')).find((x) => x.path === '견적서-최종.md').sha
  const t = await threadOf(윤가람)
  const [card] = await q(`insert into pro_messages (thread_id, role, kind, content) values ($1,'agent','file',$2) returning id`, [t,
    { name: '견적서-최종.md', copyGone: { why: 'filed' }, filing: { filed: { slug: f.slug, name: f.name, blob, folderId: f.id } } }])
  await SF.recordRun({ forkIds: [fork.id], user: 윤가람, threadId: t, msgId: null, fileIds: [card.id], status: 'done' })
  await call(윤가람, 'POST', `/folders/${folder.slug}/skill/candidates/${fork.id}/outputs/share`, { shared: true })
  const list = await call(한도윤, 'GET', `/folders/${folder.slug}/skill/candidates/${fork.id}/outputs`)
  const file = list.body.runs.flatMap((r) => r.files).find((x) => x.id === card.id)
  assert.equal(file.locked, true, '이름만(폴더 권한 없음)')
  assert.equal((await call(한도윤, 'GET', `/folders/${folder.slug}/skill/candidates/${fork.id}/outputs/files/${card.id}`)).status, 403)
  // a reviewer who may see that folder opens it with their own access
  await q(`insert into pro_folder_members (folder_id, principal_type, principal_id, role, added_by) values ($1,'user',$2,'viewer',$3)`, [f.id, 한도윤.id, 윤가람.id])
  const ok = await call(한도윤, 'GET', `/folders/${folder.slug}/skill/candidates/${fork.id}/outputs/files/${card.id}`)
  assert.equal(ok.status, 200, JSON.stringify(ok.body))
  assert.equal(ok.body.fromFolder.slug, f.slug)
  await call(윤가람, 'POST', `/folders/${folder.slug}/skill/candidates/${fork.id}/outputs/share`, { shared: false })
})

test('SFL-U-15 「지금은 안 함」 뒤 다시 요청할 수 있고, 같은 날 두 번째 알림은 없다', skipDb, async () => {
  const fork = await SF.forkOf(folder, 윤가람.id)
  const list = `/folders/${folder.slug}/skill/candidates/${fork.id}/outputs`
  const before = (await notes(윤가람)).filter((n) => /보고 싶어 해요/.test(n.title)).length
  await call(한도윤, 'POST', `${list}/ask`)
  assert.equal((await call(윤가람, 'POST', `${list}/decline`)).status, 200)
  const c = (await call(한도윤, 'GET', `/folders/${folder.slug}/skill/candidates`)).body.candidates.find((x) => x.id === fork.id)
  assert.equal(c.outputs.asked.state, 'declined')
  assert.equal((await call(한도윤, 'GET', list)).status, 403)
  const again = await call(한도윤, 'POST', `${list}/ask`)
  assert.equal(again.body.state, 'open')
  assert.equal(again.body.notified, false, '같은 날 두 번째 알림 없음')
  assert.equal((await notes(윤가람)).filter((n) => /보고 싶어 해요/.test(n.title)).length, before, '이 회차에서 새 알림 없음(앞 시험이 오늘 이미 알림)')
})

test('SFL-U-16 묻는 카드는 한 번만 · 다른 사람은 404 · 쓸 수 없게 된 스킬은 409', skipDb, async () => {
  const t = await threadOf(윤가람)
  const [said] = await q(`insert into pro_messages (thread_id, role, kind, content) values ($1,'user','text',$2) returning id`, [t, { text: '이 견적서 스킬은 단가를 올려야겠네' }])
  const mk = async (skill) => (await q(`insert into pro_messages (thread_id, role, kind, content) values ($1,'agent','skill_fork_ask',$2) returning id`,
    [t, { skill, folder: folder.slug, said: said.id, by: 윤가람.id, forkAsk: { state: 'pending' } }]))[0].id
  const a = await mk(SKILL)
  assert.equal((await call(정하윤, 'POST', `/folders/skills/fork-ask/${a}`, { answer: 'no' })).status, 404)
  assert.equal((await call(윤가람, 'POST', `/folders/skills/fork-ask/${a}`, { answer: 'no' })).status, 200)
  const twice = await call(윤가람, 'POST', `/folders/skills/fork-ask/${a}`, { answer: 'no' })
  assert.equal(twice.status, 409)
  assert.equal(twice.body.code, 'answered')
  const gone = await mk('없는-스킬')
  const g = await call(윤가람, 'POST', `/folders/skills/fork-ask/${gone}`, { answer: 'yes' })
  assert.equal(g.status, 409)
  assert.equal(g.body.code, 'skill_gone')
  const [still] = await q(`select content from pro_messages where id=$1`, [gone])
  assert.equal(still.content.forkAsk.state, 'pending', '거절된 「담기」는 카드를 닫지 않는다')
})

test('SFL-U-17 남의 fork 는 버릴 수 없다(403) · 주인이 버리면 요청이 닫히고 실행 기록이 지워진다', skipDb, async () => {
  const fork = await SF.forkOf(folder, 윤가람.id)
  const pr = (await S.variationById(fork.id)).source.pr_id
  for (const u of [정하윤, 한도윤]) assert.equal((await call(u, 'POST', `/folders/${folder.slug}/variations/${fork.id}/discard`)).status, 403)
  assert.equal((await S.variationById(fork.id)).status !== 'discarded', true)
  const r = await call(윤가람, 'POST', `/folders/${folder.slug}/variations/${fork.id}/discard`)
  assert.equal(r.status, 200, JSON.stringify(r.body))
  const [row] = await q(`select status from resource_pull_requests where id=$1`, [pr])
  assert.equal(row.status, 'CLOSED')
  assert.equal((await q(`select count(*)::int as n from pro_skill_fork_runs where variation_id=$1`, [fork.id]))[0].n, 0)
  assert.equal(await SF.forkOf(folder, 윤가람.id), null)
})

test('SFL-U-07 모두 반영되면 fork 가 정리된다', skipDb, async () => {
  await refine(윤가람, { '규칙.md': '반올림 규칙\n' })
  const fork = await SF.forkOf(folder, 윤가람.id)
  await SF.recordRun({ forkIds: [fork.id], user: 윤가람, status: 'done' })
  const r = await M.start(folder, 한도윤, [fork.id])
  assert.equal(r.status, 'done')
  const after = await S.variationById(fork.id)
  assert.equal(after.status, 'merged')
  const [pr] = await q(`select status from resource_pull_requests where id=$1`, [after.source.pr_id])
  assert.equal(pr.status, 'MERGED')
  assert.equal((await q(`select count(*)::int as n from pro_skill_fork_runs where variation_id=$1`, [fork.id]))[0].n, 0)
  assert.equal((await SF.turnNote(윤가람)).text, '', '다음 턴은 메인')
  assert.ok((await notes(윤가람)).some((n) => /내 fork 가 반영됐어요$/.test(n.title)))
})

test('SFL-U-13 fork 기능이 꺼진 서버(git 공급자 모드)는 지금 길 — 실행마다 변형', skipDb, async () => {
  await q(`insert into tenant_git_config (tenant_id, provider, base_url, username, token) values ($1,'gitea','http://127.0.0.1:9','x','x')`, [TENANT])
  SF.forgetReady()
  try {
    assert.equal(await SF.ready(), false)
    const a = await refine(정하윤, { 'a.md': 'a\n' })
    const b = await refine(정하윤, { 'b.md': 'b\n' })
    assert.notEqual(a.msg.content.variation, b.msg.content.variation, '실행마다 새 변형')
    assert.equal((await S.variationById(a.msg.content.variation)).kind, 'chat')
    assert.ok(a.msg.content.requested?.pr, '작성자가 아니면 반영 요청')
    assert.equal(await SF.forkOf(folder, 정하윤.id), null)
    assert.deepEqual(await SF.inUse(윤가람), [], 'fork 안내 없음')
  } finally {
    await q(`delete from tenant_git_config where tenant_id=$1`, [TENANT])
    SF.forgetReady()
  }
})
