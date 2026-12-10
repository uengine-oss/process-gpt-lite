// 「스킬을 등록할까요?」 · 「폴더를 올릴까요?」 — a person's own CLI proposes a skill or a folder of their PC (lib/localAgents/pcTools.js,
// spec openspec/specs/local-agents 「채팅에서 내 PC 의 스킬 · 폴더를 등록 제안」 · champion-folders 「채팅으로 폴더 올리기 제안」), with fake
// desktop links (what a link is sent is recorded), the database and a stand-in deepagents (its skill upload — 회사 스킬):
//   PT-01 the run's tool token: signed, scoped (person · device · job), expires; forged · another kind · expired → nothing
//   PT-02 a chat run gets a token only on a desktop with the tools (0.2.8); an older one gets the note in its prompt and the picker says so
//   PT-03 the token works only while that chat run is on, on that device, for that person (revoked device · run over → 403)
//   PT-04 a skill's files are checked again here: paths, secret names, sure key shapes, SKILL.md, size, name taken; git's control files
//         (.gitignore · .gitattributes · .gitmodules) are left out, not refused; its run settings and its description are read here from the
//         SKILL.md that came (whatever the app said)
//   PT-05 the card: only its person sees it (404); 「등록」 needs the confirmation of what was shown; → a private skill of theirs (listed),
//         the staged files go; a second press 409
//   PT-06 「회사 스킬」 by the skill folder's own rule (its author may share it — not only an administrator), always confirmed once more
//         (409 company_confirm · with run settings 409 runs_confirm) → installed (deepagents)
//   PT-07 after an hour: expired — 409 on 「등록」, the staged files go; a registration that fails: failed, its files go, its message names no
//         place on the server
//   PT-08 a folder: only a desktop that can upload folders; 「올리기」 → the Lite folder (champion), the PC is asked (tools:upload with its own
//         pick id, never a path); its answer finishes the card — done, or (nothing went up) the folder goes and the card can be pressed again;
//         a pick the PC lost → failed; the PC off → 409
//   PT-09 the read-only lists; at most 10 proposals wait at once (429) — also when twelve come at once
//   PT-10 the sweep: expired, a press without an end for two hours, the files of whatever no longer waits and of what has no proposal
//   PT-11 pressed, then the PC came back on a new link before it answered: that press is over (the card can be pressed again); the PC said
//         the folder changed since it was shown: failed
// Run: node --test --test-concurrency=1 test/pcProposals.test.js  (the local database with sql/068; tenant "pctools-test")
import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import http from 'node:http'
import os from 'node:os'
import path from 'node:path'
import fsp from 'node:fs/promises'
import fs from 'node:fs'

const TENANT = 'pctools-test'
const ROOT = await fsp.mkdtemp(path.join(os.tmpdir(), 'pgl-pctools-'))
// a stand-in deepagents: the skill upload 「회사 스킬」 sends (folders/skills.js share)
const uploads = []
const dagents = http.createServer((req, res) => {
  const chunks = []
  req.on('data', (c) => chunks.push(c))
  req.on('end', () => { uploads.push({ url: req.url, bytes: Buffer.concat(chunks).length }); res.setHeader('content-type', 'application/json'); res.end('{}') })
})
await new Promise((r) => dagents.listen(0, '127.0.0.1', r))
// (the skills a person registers are kept under process-gpt's folders — PGPT_ROOT: a temporary one here; its secrets are read from the
// real checkout's .env as config.js would, into this process only)
{
  const repo = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..', '..')
  const real = [path.join(repo, 'backends', 'process-gpt'), path.join(os.homedir(), 'process-gpt')].find((p) => fs.existsSync(path.join(p, 'services')))
  const env = real && fs.existsSync(path.join(real, '.env')) ? (await import('dotenv')).parse(fs.readFileSync(path.join(real, '.env'))) : {}
  for (const [k, v] of Object.entries(env)) if (process.env[k] === undefined) process.env[k] = v
}
Object.assign(process.env, { PRO_TENANT_ID: TENANT, PRO_TENANT_HOSTS: '', PRO_FOLDERS_ROOT: path.join(ROOT, 'folders'), PGPT_ROOT: path.join(ROOT, 'pgpt'),
  PRO_LLM_BASE_URL: 'http://127.0.0.1:9/v1', PRO_DEEPAGENTS_URL: `http://127.0.0.1:${dagents.address().port}`, PRO_DESKTOP_LATEST: '0.2.8' })
await fsp.mkdir(path.join(ROOT, 'pgpt', 'services'), { recursive: true })
const { q, pool } = await import('../lib/supa.js')
const D = await import('../lib/localAgents/devices.js')
const H = await import('../lib/localAgents/hub.js')
const ST = await import('../lib/localAgents/steps.js')
const CH = await import('../lib/localAgents/chat.js')
const PT = await import('../lib/localAgents/pcTools.js')
const SK = await import('../lib/folders/skills.js')
const S = await import('../lib/folders/service.js')
const { withLang } = await import('../lib/lang.js')
const db = await q(`select 1 from pro_pc_proposals limit 1`).then(() => true).catch(() => false)
if (db) await q('insert into tenants (id) values ($1) on conflict do nothing', [TENANT])

const users = []
async function person(name, { admin = false } = {}) {
  const u = { id: crypto.randomUUID(), name, email: `${crypto.randomBytes(3).toString('hex')}@pctools.test` }
  users.push(u.id)
  await q(`insert into pro_profile (user_id, name, email) values ($1,$2,$3) on conflict (user_id) do update set name=$2`, [u.id, name, u.email])
  await q(`insert into users (id, email, username, tenant_id, is_admin) values ($1,$2,$3,$4,$5)`, [u.id, u.email, name, TENANT, admin])
  return u
}
// a desktop as the hub sees it (what it is sent is recorded)
async function desktop(user, { tools = true, folders = true } = {}) {
  const { token, device } = await D.issue(user, { name: `${user.name}의 맥`, platform: 'darwin', appVersion: tools ? '0.2.8' : '0.2.7' })
  const got = []
  const transport = { send: (t) => got.push(JSON.parse(t)), close: (code) => got.push({ type: 'closed', code }) }
  const link = await H.open(transport, { type: 'hello', token, device: { name: `${user.name}의 맥`, appVersion: tools ? '0.2.8' : '0.2.7' },
    caps: { clis: { 'claude-code': { installed: true, version: '2.1.331' } }, maxJobs: 2, terminal: true, conversation: true, chat: true, leaveOffSettings: true, folders,
      ...(tools ? { liteTools: true, liteFolders: folders } : {}) }, prefs: { enabled: true }, active: [] })
  assert.ok(!link.error, link.error)
  return { link, got, device, token, jobs: () => got.filter((m) => m.type === 'job').map((m) => m.job) }
}
const threadOf = async (user) => (await q(`insert into pro_threads (user_id, kind, title) values ($1,'chat','채팅') returning *`, [user.id]))[0]
// a chat message to his Claude Code: the run goes to his desktop (offered) → {job (the row), payload (what the desktop got), ctx}
async function chatRun(user, pc, thread = null) {
  const t = thread || await threadOf(user)
  const r = await CH.send({ user, thread: t, text: '내 PC 의 스킬을 등록해 줘', agent: 'claude-code' })
  const [job] = await q('select * from pro_local_jobs where id=$1', [r.jobId])
  const payload = pc.jobs().find((j) => j.id === job.id)
  return { job, payload, thread: t }
}
const ctxOf = async (payload) => withLang('ko', async () => PT.access(PT.verifyToken(payload.tools.token)))
const b64 = (s) => Buffer.from(s).toString('base64')
const SKILL_MD = (name, extra = '') => `---\nname: ${name}\ndescription: 견적서를 회사 양식으로 쓰는 법\n${extra}---\n# ${name}\n견적서는 부가세를 따로 적어요.\n`
const skillBody = (name, { extra = '', files = [] } = {}) => ({ name, description: '견적서를 회사 양식으로 쓰는 법', scope: 'mine', source: { where: 'claude', label: name },
  files: [{ path: 'SKILL.md', data: b64(SKILL_MD(name, extra)) }, { path: 'templates/견적서.md', data: b64('| 품목 | 금액 |\n') }, ...files],
  summary: { excluded: [{ group: 'secret', count: 1, samples: ['.env'] }], flagged: 0, runs: [] } })
const cardOf = async (id) => (await q(`select * from pro_messages where kind='pc_proposal' and content->'pc'->>'id'=$1`, [id]))[0]
const staged = (id) => path.join(ROOT, 'folders', TENANT, '.pc-proposals', id)
const code = async (p) => { try { await p; return 200 } catch (e) { return `${e.status}${e.code ? ` ${e.code}` : ''}` } }

before(async () => { if (!db) return; ST.wire(); CH.wireChat() })
after(async () => {
  if (db) {
    for (const t of ['pro_pc_proposals', 'pro_local_jobs', 'pro_local_devices', 'pro_chat_agents', 'pro_folders', 'pro_skill_visibility']) await q(`delete from ${t} where tenant_id=$1`, [TENANT]).catch(() => {})
    await q(`delete from pro_folder_sources where tenant_id=$1`, [TENANT]).catch(() => {})
    for (const u of users) {
      await q(`delete from pro_messages where thread_id in (select id from pro_threads where user_id=$1)`, [u]).catch(() => {})
      await q(`delete from pro_thread_folders where user_id=$1`, [u]).catch(() => {})
      await q(`delete from pro_threads where user_id=$1`, [u]).catch(() => {})
      await q(`delete from pro_profile where user_id=$1`, [u]).catch(() => {})
      await q(`delete from users where id=$1`, [u]).catch(() => {})
    }
  }
  H.reset()
  dagents.close()
  await pool.end()
  await fsp.rm(ROOT, { recursive: true, force: true })
})

test('PT-01 실행의 도구 토큰: 서명 · 범위(사람 · 기기 · 일) · 만료 — 위조 · 다른 종류 · 지난 것은 없는 것', () => {
  const [u, d, j] = [crypto.randomUUID(), crypto.randomUUID(), crypto.randomUUID()]
  const t = PT.mintToken({ tenant: TENANT, user: u, device: d, job: j })
  assert.match(t, /^plt1\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/)
  const c = PT.verifyToken(t)
  assert.deepEqual([c.tenant, c.user, c.device, c.job, c.scope], [TENANT, u, d, j, 'pc-tools'])
  const [, body, sig] = t.split('.')
  const forged = Buffer.from(JSON.stringify({ ...c, user: crypto.randomUUID() })).toString('base64url')
  assert.equal(PT.verifyToken(`plt1.${forged}.${sig}`), null, 'another person in the body')
  assert.equal(PT.verifyToken(`pgf1.${body}.${sig}`), null, 'another kind of token')
  assert.equal(PT.verifyToken(PT.mintToken({ tenant: TENANT, user: u, device: d, job: j, now: Date.now() - 2 * 3600_000 })), null, 'past its time')
  assert.ok(PT.verifyToken(t, { now: Date.now() + 89 * 60_000 }) && !PT.verifyToken(t, { now: Date.now() + 91 * 60_000 }), '90 minutes')
  assert.throws(() => PT.mintToken({ user: 'x', device: d, job: j }))
})

test('PT-02 도구가 있는 데스크톱(0.2.8)의 채팅 실행에만 토큰 — 옛 앱은 프롬프트에 안내, 고르기에 「올리면」', { skip: !db }, async () => {
  const a = await person('윤태호')
  const pc = await desktop(a)
  const { payload } = await chatRun(a, pc)
  assert.ok(payload.tools?.token, 'a tool token in the job')
  assert.equal(payload.tools.skillBatch, true, 'a skill may come as one batch (skill-size-no-limit)')
  assert.equal(PT.verifyToken(payload.tools.token).device, pc.device.id)
  assert.doesNotMatch(payload.prompt, /0\.2\.8 이상/)
  await H.gone(pc.link)
  const b = await person('서하린')
  const old = await desktop(b, { tools: false })
  const r2 = await chatRun(b, old)
  assert.equal(r2.payload.tools, undefined, 'no token for an app without the tools')
  assert.match(r2.payload.prompt, /0\.2\.8 이상으로 업데이트하면/, 'its CLI is told what to say when asked')
  assert.match(r2.payload.prompt, /processgptlite\.html#desktop/)
  const av = await CH.availability(b)
  const cc = av.agents.find((x) => x.id === 'claude-code')
  assert.equal(cc.available, true)
  assert.equal(cc.update, true)
  assert.match(cc.note, /0\.2\.8 이상으로 업데이트하면/)
  await H.gone(old.link)
})

test('PT-03 토큰은 그 사람 · 그 기기 · 켜져 있는 그 채팅 실행에만 — 연결 끊은 기기 · 끝난 실행은 403', { skip: !db }, async () => {
  const a = await person('김서연')
  const pc = await desktop(a)
  const { job, payload } = await chatRun(a, pc)
  const ctx = await ctxOf(payload)
  assert.equal(ctx.user.id, a.id)
  assert.equal(ctx.user.name, '김서연')
  assert.equal(ctx.job.id, job.id)
  await q(`update pro_local_jobs set state='done' where id=$1`, [job.id])
  assert.equal(await code(ctxOf(payload)), '403 job_over')
  await q(`update pro_local_jobs set state='running' where id=$1`, [job.id])
  await D.revoke(a, pc.device.id)
  assert.equal(await code(ctxOf(payload)), '403 device')
  await H.gone(pc.link)
})

let mine // {a, pc, run, ctx}
test('PT-04 스킬의 파일은 서버가 다시 본다 — 경로 · 비밀 이름 · 확실한 열쇠 · git 제어 파일 · SKILL.md · 크기 · 같은 이름, 실행 설정은 서버가 읽는다', { skip: !db }, async () => {
  const a = await person('정하윤')
  const pc = await desktop(a)
  const run = await chatRun(a, pc)
  const ctx = await ctxOf(run.payload)
  const propose = (body) => withLang('ko', () => PT.proposeSkill(ctx, body))
  for (const p of ['../밖.md', '/etc/passwd', 'a/../../b', '.git/config', 'a\\b.md', 'x//y.md']) assert.equal(await code(propose(skillBody('견적-규칙', { files: [{ path: p, data: b64('x') }] }))), '400 bad_path', p)
  assert.equal(await code(propose(skillBody('견적-규칙', { files: [{ path: '.env', data: b64('A=1') }] }))), '422 refused', 'a secret by its name')
  assert.equal(await code(propose(skillBody('견적-규칙', { files: [{ path: 'notes.md', data: b64(`token: ghp_${'a1B2'.repeat(9)}`) }] }))), '422 refused', 'a key of a sure shape')
  assert.equal(await code(propose({ ...skillBody('견적-규칙'), files: [{ path: 'README.md', data: b64('# x') }] })), '400 no_skill_md')
  // (no limit of a skill's own — one upload's: made small here, the files over it are refused — skill-size-no-limit)
  const SEC = await import('../lib/folders/secrets.js')
  const was = SEC.BATCH.uploadFiles
  SEC.BATCH.uploadFiles = 300
  try { assert.equal(await code(propose({ ...skillBody('견적-규칙'), files: Array.from({ length: 301 }, (_, i) => ({ path: `f${i}.md`, data: b64('x') })) })), '413 too_many') } finally { SEC.BATCH.uploadFiles = was }
  assert.equal(await code(propose(skillBody('../x'))), '400 bad_name')
  // a skill already there by that name
  await q(`insert into pro_skill_visibility (tenant_id, skill_name, visibility, author_id) values ($1,'있는-스킬','private',$2)`, [TENANT, a.id])
  assert.equal(await code(propose(skillBody('있는-스킬'))), '409 name_taken')
  // a good one, whose front matter runs things although the app said none
  const out = await propose({ ...skillBody('견적-규칙', { extra: 'allowed-tools: Bash\nhooks:\n  PreToolUse: []\n',
    files: [{ path: '.gitignore', data: b64('node_modules/\n') }, { path: 'templates/.gitattributes', data: b64('* text=auto\n') }, { path: '.gitmodules', data: b64('[submodule]') },
      // (a name Windows and a Mac read as .lfsconfig: case aside, trailing dots and spaces dropped)
      { path: 'docs/.LFSCONFIG. ', data: b64('[lfs]\n\turl = https://example.test/lfs\n') }] }),
  description: '앱이 보낸 다른 설명' })
  assert.equal(out.name, '견적-규칙')
  assert.equal(out.expiresInMinutes, 60)
  const [row] = await q('select * from pro_pc_proposals where id=$1', [out.id])
  assert.deepEqual(row.summary.runs.sort(), ['allowed-tools', 'hooks'], 'read here')
  assert.equal(row.summary.files, 2, 'git\'s control files left out')
  const st = row.summary.excluded.find((g) => g.group === 'structure')
  assert.equal(st.count, 4)
  assert.deepEqual(st.samples.sort(), ['.gitignore', '.gitmodules', 'docs/.LFSCONFIG. ', 'templates/.gitattributes'])
  assert.ok(!fs.existsSync(path.join(staged(out.id), '.gitignore')))
  assert.equal(row.description, '견적서를 회사 양식으로 쓰는 법', 'from the SKILL.md that came, not the app\'s words')
  assert.equal(row.summary.source.where, 'claude')
  assert.ok(fs.existsSync(path.join(staged(out.id), 'templates', '견적서.md')), 'its files wait in a place of the server')
  const card = await cardOf(out.id)
  assert.equal(card.thread_id, run.thread.id, 'in the chat of the run')
  assert.equal(card.role, 'agent')
  assert.equal(card.content.owner, a.id)
  assert.equal(card.content.text, '스킬을 등록할까요? · 견적-규칙')
  mine = { a, pc, run, ctx, id: out.id }
})

test('PT-05 카드: 그 사람만 본다 · 보인 그대로의 확인 · 「등록」 → 그 사람의 스킬(목록에), 기다리던 파일은 지움 · 두 번 누르면 409', { skip: !db }, async () => {
  const { a, id } = mine
  const b = await person('김서연')
  assert.equal(await code(PT.view(b, id)), '404', 'someone else')
  assert.equal(await code(PT.register(b, id, { confirm: 'x' })), '404')
  const v = await withLang('ko', () => PT.view(a, id))
  assert.equal(v.state, 'pending')
  assert.equal(v.kind, 'skill')
  assert.equal(v.options.company, true, 'not an administrator, yet the author of what she registers — 「전사에 공유」 is the author\'s')
  assert.deepEqual(v.runs.sort(), ['allowed-tools', 'hooks'])
  assert.ok(v.confirm)
  assert.equal(await code(withLang('ko', () => PT.register(a, id, { confirm: `${Date.now()}.forged` }))), '409 stale')
  const done = await withLang('ko', () => PT.register(a, id, { scope: 'mine', confirm: v.confirm }))
  assert.equal(done.state, 'done')
  assert.equal(done.result.visibility, 'private')
  assert.equal(done.result.name, '견적-규칙')
  const vis = await SK.visibility('견적-규칙')
  assert.equal(vis.visibility, 'private')
  assert.equal(String(vis.author_id), a.id)
  const listed = await SK.listSkills(a)
  assert.ok(listed.some((s) => s.name === '견적-규칙' && s.mine), 'in their skills')
  assert.ok(!(await SK.listSkills(b)).some((s) => s.name === '견적-규칙'), 'not in anyone else\'s')
  const f = await SK.skillFolder('견적-규칙')
  assert.match(fs.readFileSync(path.join(f.repo_path, 'templates', '견적서.md'), 'utf8'), /품목/)
  assert.ok(!fs.existsSync(staged(id)), 'the waiting files are gone')
  assert.equal((await cardOf(id)).content.pc.state, 'done')
  assert.equal(await code(withLang('ko', () => PT.register(a, id, { confirm: v.confirm }))), '409 closed', 'a second press')
})

test('PT-06 「회사 스킬」은 스킬 폴더의 「전사에 공유」와 같은 규칙(작성자 — 관리자가 아니어도) · 실행 설정이 있으면 한 번 더 확인 → 회사에 설치', { skip: !db }, async () => {
  const boss = await person('한서윤')
  const pc = await desktop(boss)
  const run = await chatRun(boss, pc)
  const ctx = await ctxOf(run.payload)
  const out = await withLang('ko', () => PT.proposeSkill(ctx, skillBody('회의록-정리', { extra: 'hooks:\n  Stop: []\n' })))
  const v = await withLang('ko', () => PT.view(boss, out.id))
  assert.equal(v.options.company, true)
  assert.equal(await code(withLang('ko', () => PT.register(boss, out.id, { scope: 'company', confirm: v.confirm }))), '409 runs_confirm')
  const before = uploads.length
  const done = await withLang('ko', () => PT.register(boss, out.id, { scope: 'company', companyOk: true, confirm: v.confirm, jwt: 'jwt-of-the-person' }))
  assert.equal(done.result.visibility, 'tenant')
  assert.equal(uploads.length, before + 1, 'deepagents got the skill')
  assert.match(uploads.at(-1).url, /\/skills\/upload/)
  assert.equal((await SK.visibility('회의록-정리')).visibility, 'tenant')
  // without run settings: 「회사 스킬」 is confirmed once more all the same
  const out2 = await withLang('ko', () => PT.proposeSkill(ctx, skillBody('주간-보고')))
  const v2 = await withLang('ko', () => PT.view(boss, out2.id))
  assert.equal(await code(withLang('ko', () => PT.register(boss, out2.id, { scope: 'company', confirm: v2.confirm }))), '409 company_confirm')
  assert.equal((await withLang('ko', () => PT.register(boss, out2.id, { scope: 'company', companyOk: true, confirm: v2.confirm, jwt: 'jwt' }))).result.visibility, 'tenant')
  await H.gone(pc.link)
})

test('PT-07 한 시간이 지나면 끝 — 「등록」은 409 expired, 기다리던 파일은 지움', { skip: !db }, async () => {
  const { a, ctx } = mine
  const out = await withLang('ko', () => PT.proposeSkill(ctx, skillBody('지난-스킬')))
  const v = await withLang('ko', () => PT.view(a, out.id))
  await q(`update pro_pc_proposals set expires_at = now() - interval '1 minute' where id=$1`, [out.id])
  assert.equal((await withLang('ko', () => PT.view(a, out.id))).state, 'expired')
  assert.equal(await code(withLang('ko', () => PT.register(a, out.id, { confirm: v.confirm }))), '409 expired')
  assert.ok(!fs.existsSync(staged(out.id)))
  assert.equal((await cardOf(out.id)).content.pc.state, 'expired')
  // 「그만두기」
  const out2 = await withLang('ko', () => PT.proposeSkill(ctx, skillBody('그만둔-스킬')))
  assert.equal((await withLang('ko', () => PT.drop(a, out2.id))).state, 'dropped')
  assert.ok(!fs.existsSync(staged(out2.id)))
  // a registration that fails (its files made unreadable here — a file where the folder was): failed, the files go, no server place said
  const out3 = await withLang('ko', () => PT.proposeSkill(ctx, skillBody('깨진-스킬')))
  const v3 = await withLang('ko', () => PT.view(a, out3.id))
  fs.rmSync(staged(out3.id), { recursive: true, force: true })
  fs.writeFileSync(staged(out3.id), 'not a folder')
  let said = ''
  try { await withLang('ko', () => PT.register(a, out3.id, { confirm: v3.confirm })) } catch (e) { said = e.message }
  assert.match(said, /스킬을 등록하지 못했어요/)
  assert.ok(!said.includes(ROOT) && !said.includes('/private/') && !said.includes('/var/folders'), `no place on the server: ${said}`)
  assert.equal((await withLang('ko', () => PT.view(a, out3.id))).state, 'failed')
  assert.ok(!fs.existsSync(staged(out3.id)), 'its files are gone')
  assert.equal(await SK.visibility('깨진-스킬'), null, 'its name is free again')
})

test('PT-08 폴더: 미리 보기만 오고(경로 없음) 「올리기」 → 챔피언 폴더 · 그 PC 가 자기 pick 으로 올림 → 끝 · 아무것도 안 올라가면 폴더는 지우고 다시 누를 수 있게', { skip: !db }, async () => {
  const a = await person('오지민')
  const noFolders = await desktop(a, { folders: false })
  let run = await chatRun(a, noFolders)
  const preview = { files: 3, bytes: 2048, top: [{ path: 'docs/', files: 2, bytes: 1500 }, { path: 'README.md', files: 1, bytes: 548 }],
    excluded: [{ group: 'secret', count: 1, samples: ['.env'] }, { group: 'nonsense', count: 9 }], flagged: [{ path: 'conf.sh', line: 3, reason: 'env_assignment', level: 'check' }],
    kit: [{ platform: 'claude', type: 'skill', path: '.claude/skills/x/SKILL.md', name: 'x', description: '', runs: false }], warnings: ['own_git', 'weird'] }
  assert.equal(await code(withLang('ko', async () => PT.proposeFolder(await ctxOf(run.payload), { pickId: crypto.randomUUID(), label: '영업 키트', preview }))), '409 folders_off')
  await H.gone(noFolders.link)
  const pc = await desktop(a)
  run = await chatRun(a, pc)
  const ctx = await ctxOf(run.payload)
  const pickId = crypto.randomUUID()
  assert.equal(await code(withLang('ko', () => PT.proposeFolder(ctx, { pickId, label: '영업 키트', preview: { ...preview, warnings: ['too_big'] } }))), '413 too_big')
  assert.equal(await code(withLang('ko', () => PT.proposeFolder(ctx, { pickId, label: '빈 폴더', preview: { files: 0, warnings: ['empty'] } }))), '400 empty')
  const out = await withLang('ko', () => PT.proposeFolder(ctx, { pickId, label: '영업 키트', preview }))
  const [row] = await q('select * from pro_pc_proposals where id=$1', [out.id])
  assert.equal(row.pick_id, pickId)
  assert.deepEqual(row.summary.preview.excluded.map((g) => g.group), ['secret'], 'only the known groups')
  assert.deepEqual(row.summary.preview.warnings, ['own_git'])
  assert.ok(!JSON.stringify(row.summary).includes('/Users/'), 'no path of the PC')
  assert.equal((await cardOf(out.id)).content.text, '폴더를 올릴까요? · 영업 키트')
  let v = await withLang('ko', () => PT.view(a, out.id))
  assert.equal(v.pcOnline, true)
  assert.equal(v.preview.kit.length, 1)
  // 「올리기」: the folder is made, the PC is asked with its own pick
  v = await withLang('ko', () => PT.upload(a, out.id, { confirm: v.confirm }))
  assert.equal(v.state, 'working')
  const ask = pc.got.filter((m) => m.type === 'tools:upload').at(-1)
  assert.deepEqual(Object.keys(ask).sort(), ['folderId', 'folderName', 'pickId', 'proposalId', 'type'], 'ids and a name — never a path')
  assert.equal(ask.pickId, pickId)
  assert.equal(ask.folderName, '영업 키트')
  const f = await S.folderById(ask.folderId)
  assert.ok(f.settings.champion, 'made as the page makes a champion folder')
  // nothing went up (the PC said why): the empty folder goes, the card can be pressed again
  await H.receive(pc.link, { type: 'tools:uploaded', proposalId: out.id, ok: false, why: 'offline' })
  v = await withLang('ko', () => PT.view(a, out.id))
  assert.equal(v.state, 'pending')
  assert.equal(v.error, 'offline')
  assert.equal(await S.folderById(ask.folderId).catch(() => null), null, 'the empty folder went away')
  // again — this time it went up
  v = await withLang('ko', () => PT.upload(a, out.id, { confirm: v.confirm, name: '영업 키트 2026' }))
  const ask2 = pc.got.filter((m) => m.type === 'tools:upload').at(-1)
  assert.equal(ask2.folderName, '영업 키트 2026')
  // (someone else's link saying so changes nothing)
  const other = await desktop(await person('남궁민'))
  await H.receive(other.link, { type: 'tools:uploaded', proposalId: out.id, ok: true })
  assert.equal((await withLang('ko', () => PT.view(a, out.id))).state, 'working')
  await H.receive(pc.link, { type: 'tools:uploaded', proposalId: out.id, ok: true, pushed: { files: 3, bytes: 2048 } })
  v = await withLang('ko', () => PT.view(a, out.id))
  assert.equal(v.state, 'done')
  assert.equal(v.result.slug, (await S.folderById(ask2.folderId)).slug)
  assert.equal(v.result.pushed.files, 3)
  assert.equal((await cardOf(out.id)).content.pc.state, 'done')
  // a pick the PC no longer has (it restarted): failed, a new proposal is needed
  const out2 = await withLang('ko', () => PT.proposeFolder(ctx, { pickId: crypto.randomUUID(), label: '견적 양식', preview }))
  let v2 = await withLang('ko', () => PT.view(a, out2.id))
  await withLang('ko', () => PT.upload(a, out2.id, { confirm: v2.confirm }))
  await H.receive(pc.link, { type: 'tools:uploaded', proposalId: out2.id, ok: false, why: 'no_pick' })
  v2 = await withLang('ko', () => PT.view(a, out2.id))
  assert.equal(v2.state, 'failed')
  // the PC off: 「올리기」 waits for it
  const out3 = await withLang('ko', () => PT.proposeFolder(ctx, { pickId: crypto.randomUUID(), label: '회의 자료', preview }))
  const v3 = await withLang('ko', () => PT.view(a, out3.id))
  await H.gone(pc.link)
  assert.equal((await withLang('ko', () => PT.view(a, out3.id))).pcOnline, false)
  assert.equal(await code(withLang('ko', () => PT.upload(a, out3.id, { confirm: v3.confirm }))), '409 pc_offline')
  await H.gone(other.link)
})

test('PT-09 읽기만 하는 목록 · 기다리는 제안은 한 번에 10개까지(429)', { skip: !db }, async () => {
  const a = await person('윤가온')
  const pc = await desktop(a)
  const run = await chatRun(a, pc)
  const ctx = await ctxOf(run.payload)
  await S.createFolder({ ...a }, { name: `윤가온의 자료 ${crypto.randomBytes(2).toString('hex')}` })
  const folders = await PT.myFolders(ctx)
  assert.ok(folders.folders.some((f) => f.name.startsWith('윤가온의 자료') && f.role === 'owner'))
  const skills = await PT.mySkills(ctx)
  assert.ok(Array.isArray(skills.skills))
  // (twelve at once: the count and the insert go one after another for a person — ten come, two are refused)
  const all = await Promise.all(Array.from({ length: 12 }, (_, i) => code(withLang('ko', () => PT.proposeSkill(ctx, skillBody(`많은-스킬-${i}`))))))
  assert.equal(all.filter((c) => c === 200).length, 10, all.join(' '))
  assert.equal(all.filter((c) => c === '429 too_many_pending').length, 2)
  assert.equal(await code(withLang('ko', () => PT.proposeSkill(ctx, skillBody('열세-번째')))), '429 too_many_pending')
  await H.gone(pc.link)
})

test('PT-10 청소: 한 시간 지난 제안 · 두 시간 넘게 끝나지 않은 누름 · 더는 기다리지 않는 제안의 파일 · 제안이 없는 파일', { skip: !db }, async () => {
  const a = await person('류하은')
  const pc = await desktop(a)
  const run = await chatRun(a, pc)
  const ctx = await ctxOf(run.payload)
  const live = await withLang('ko', () => PT.proposeSkill(ctx, skillBody('살아-있는-스킬')))
  const old = await withLang('ko', () => PT.proposeSkill(ctx, skillBody('지난-제안')))
  await q(`update pro_pc_proposals set expires_at = now() - interval '5 minutes' where id=$1`, [old.id])
  const stuck = await withLang('ko', () => PT.proposeSkill(ctx, skillBody('멈춘-누름')))
  await q(`update pro_pc_proposals set state='working', decided_at = now() - interval '3 hours' where id=$1`, [stuck.id])
  const orphan = crypto.randomUUID()
  fs.mkdirSync(staged(orphan), { recursive: true })
  fs.writeFileSync(path.join(staged(orphan), 'SKILL.md'), 'x')
  await PT.sweepAll()
  const st = async (id) => (await q('select state from pro_pc_proposals where id=$1', [id]))[0].state
  assert.equal(await st(old.id), 'expired')
  assert.equal(await st(stuck.id), 'failed')
  assert.equal(await st(live.id), 'pending')
  assert.ok(!fs.existsSync(staged(old.id)))
  assert.ok(!fs.existsSync(staged(stuck.id)))
  assert.ok(!fs.existsSync(staged(orphan)), 'files with no proposal')
  assert.ok(fs.existsSync(staged(live.id)), 'a waiting one keeps its files')
  await H.gone(pc.link)
})

test('PT-11 누른 뒤 PC 가 새 연결로 돌아오면 그 누름은 끝(다시 누를 수 있음) · PC 가 「그사이 바뀌었다」고 하면 실패로 끝', { skip: !db }, async () => {
  const a = await person('문서준')
  let pc = await desktop(a)
  const run = await chatRun(a, pc)
  const ctx = await ctxOf(run.payload)
  const preview = { files: 1, bytes: 10, top: [{ path: 'a.md', files: 1, bytes: 10 }], excluded: [], flagged: [], kit: [], warnings: [] }
  const out = await withLang('ko', () => PT.proposeFolder(ctx, { pickId: crypto.randomUUID(), label: '자료', preview }))
  let v = await withLang('ko', () => PT.view(a, out.id))
  v = await withLang('ko', () => PT.upload(a, out.id, { confirm: v.confirm }))
  assert.equal(v.state, 'working')
  const ask = pc.got.filter((m) => m.type === 'tools:upload').at(-1)
  // its link drops and a new one comes (the same device) before it answered
  await new Promise((r) => setTimeout(r, 20))
  const again = await H.open({ send: () => {}, close: () => {} }, { type: 'hello', token: pc.token, device: { name: 'x' },
    caps: { clis: { 'claude-code': { installed: true } }, chat: true, folders: true, liteTools: true, liteFolders: true }, prefs: {}, active: [] })
  assert.ok(!again.error)
  v = await withLang('ko', () => PT.view(a, out.id))
  assert.equal(v.state, 'pending', 'that press is over')
  assert.equal(v.error, 'pc_offline')
  assert.equal(await S.folderById(ask.folderId).catch(() => null), null, 'the empty folder went away')
  // pressed again; the PC says the folder changed since it was shown
  v = await withLang('ko', () => PT.upload(a, out.id, { confirm: v.confirm }))
  await H.receive(again, { type: 'tools:uploaded', proposalId: out.id, ok: false, why: 'changed' })
  v = await withLang('ko', () => PT.view(a, out.id))
  assert.equal(v.state, 'failed')
  assert.equal(v.error, 'changed')
  await H.gone(again)
})

test('PT-12 청소가 쓰고 있는 제안의 파일을 지우지 않는다 — 쉬지 않고 도는 청소 곁에서 아홉 제안이 모두 파일과 함께', { skip: !db }, async () => {
  const a = await person('백도하')
  const pc = await desktop(a)
  const run = await chatRun(a, pc)
  const ctx = await ctxOf(run.payload)
  let stop = false
  let rounds = 0
  const sweeping = (async () => { while (!stop) { await PT.sweepAll(); rounds++ } })()
  const outs = []
  try {
    const many = Array.from({ length: 6 }, (_, i) => ({ path: `양식/${i}.md`, data: b64(`# 양식 ${i}\n${'x'.repeat(2000)}\n`) }))
    for (let i = 0; i < 9; i++) outs.push(await withLang('ko', () => PT.proposeSkill(ctx, skillBody(`청소-곁-${i}`, { files: many }))))
  } finally { stop = true; await sweeping }
  assert.ok(rounds > 9, `the cleanup ran alongside (${rounds})`)
  for (const o of outs) {
    assert.ok(fs.existsSync(path.join(staged(o.id), 'SKILL.md')), `${o.name}: its SKILL.md`)
    assert.equal(fs.readdirSync(path.join(staged(o.id), '양식')).length, 6, `${o.name}: every file`)
    assert.equal((await q('select state from pro_pc_proposals where id=$1', [o.id]))[0].state, 'pending')
  }
  await q(`update pro_pc_proposals set state='dropped' where user_id=$1`, [a.id])
  await H.gone(pc.link)
})

test('PT-13 「올리기」에서 공유 폴더를 만들지 못하면 카드에는 까닭의 코드만(서버의 경로 없음) — 다시 누를 수 있다', { skip: !db }, async () => {
  const a = await person('서예린')
  const pc = await desktop(a)
  const run = await chatRun(a, pc)
  const ctx = await ctxOf(run.payload)
  const preview = { files: 1, bytes: 10, top: [{ path: 'a.md', files: 1, bytes: 10 }], excluded: [], flagged: [], kit: [], warnings: [] }
  const out = await withLang('ko', () => PT.proposeFolder(ctx, { pickId: crypto.randomUUID(), label: '만들지 못할 폴더', preview }))
  let v = await withLang('ko', () => PT.view(a, out.id))
  // (the company's folders' place is a file for a moment: making a folder there fails with the server's own path in its message)
  const place = path.join(ROOT, 'folders', TENANT)
  fs.renameSync(place, `${place}-잠시`)
  fs.writeFileSync(place, 'x')
  let thrown
  try { await withLang('ko', () => PT.upload(a, out.id, { confirm: v.confirm })) } catch (e) { thrown = e } finally { fs.rmSync(place, { force: true }); fs.renameSync(`${place}-잠시`, place) }
  assert.equal(thrown?.status, 500)
  assert.equal(thrown.code, 'create_failed')
  assert.ok(!thrown.message.includes(ROOT), 'no path of the server in what is said')
  const [row] = await q('select * from pro_pc_proposals where id=$1', [out.id])
  assert.equal(row.state, 'pending', 'it can be pressed again')
  assert.equal(row.error, 'create_failed')
  const card = await cardOf(out.id)
  assert.equal(card.content.pc.error, 'create_failed')
  assert.ok(!JSON.stringify(card.content).includes(ROOT))
  v = await withLang('ko', () => PT.view(a, out.id))
  assert.equal(v.error, 'create_failed')
  await H.gone(pc.link)
})

// ---------- openspec/changes/skill-size-no-limit — no limit of a skill's own; a batch from a newer desktop; the waiting proposals' bytes ----------
const BIG = await import('./fixtures/bigSkill.mjs')
const { batchBody } = await import('../../src/folderDrop.js')
// the tool routes as the BFF mounts them (ahead of any body parser), on a port of their own
async function toolServer() {
  const express = (await import('express')).default
  const { pcToolRoutes } = await import('../routes/pcProposals.js')
  const app = express()
  app.use('/api/local-agents/tools', pcToolRoutes())
  const srv = await new Promise((ok) => { const x = app.listen(0, '127.0.0.1', () => ok(x)) })
  return { base: `http://127.0.0.1:${srv.address().port}/api/local-agents/tools`, close: () => new Promise((ok) => srv.close(ok)) }
}
const batchOf = async (tree, meta) => Buffer.from(await batchBody(Object.entries(tree).map(([p, b]) => ({ path: p, size: b.length, file: new Blob([b]) })), meta).arrayBuffer())
const metaOf = (name) => ({ name, description: '앱이 보낸 설명', scope: 'mine', source: { where: 'claude', label: name }, summary: { excluded: [], flagged: 0, runs: [] } })

test('PT-14 · LA-PP-12 14 MB · 500개 스킬 — 새 앱의 묶음(폴더 올리기 형식)으로 제안 → 카드 → 「등록」, 한 번 올리기 한도를 넘는 묶음은 413', { skip: !db }, async () => {
  const a = await person('정하윤')
  const pc = await desktop(a)
  const run = await chatRun(a, pc)
  const ts = await toolServer()
  try {
    const post = async (body, type = 'application/x-pgl-batch') => {
      const r = await fetch(`${ts.base}/skills/propose`, { method: 'POST', headers: { Authorization: `Bearer ${run.payload.tools.token}`, 'Content-Type': type, 'X-PGL-Lang': 'ko' }, body })
      return { status: r.status, body: await r.json() }
    }
    const deck = BIG.bigSkill()
    const r = await post(await batchOf(deck, metaOf('가나정밀-발표-템플릿')))
    assert.equal(r.status, 200, JSON.stringify(r.body))
    const [row] = await q('select * from pro_pc_proposals where id=$1', [r.body.id])
    assert.equal(row.summary.files, 25)
    assert.equal(row.summary.bytes, BIG.treeBytes(deck))
    assert.equal(row.description, '가나정밀 발표 자료를 회사 템플릿(보라 표지 · 가나 산스 글꼴 · 표와 큰 화면 사진)으로 만들어요. 「가나정밀 발표」 · 「회사 템플릿 슬라이드」에 써요.', 'from the SKILL.md that came')
    const card = await cardOf(r.body.id)
    assert.equal(card.content.pc.files, 25)
    const v = await withLang('ko', () => PT.view(a, r.body.id))
    const done = await withLang('ko', () => PT.register(a, r.body.id, { scope: 'mine', confirm: v.confirm }))
    assert.equal(done.state, 'done')
    const f = await SK.skillFolder('가나정밀-발표-템플릿')
    assert.deepEqual(BIG.fingerprintsOf(f.repo_path), BIG.fingerprints(deck), 'every file, byte for byte')
    // 500 files
    const many = BIG.bigSkill({ name: '가나정밀-오백', files: 500, bytes: 15 * 1024 * 1024 })
    const r2 = await post(await batchOf(many, metaOf('가나정밀-오백')))
    assert.equal(r2.status, 200, JSON.stringify(r2.body))
    assert.equal((await q('select summary from pro_pc_proposals where id=$1', [r2.body.id]))[0].summary.files, 500)
    await withLang('ko', () => PT.drop(a, r2.body.id))
    // over one upload's limits (made small here): 413 with what one upload carries, the rest not read
    const SEC = await import('../lib/folders/secrets.js')
    const was = { ...SEC.BATCH }
    SEC.BATCH.uploadFiles = 100
    try {
      const over = await post(await batchOf(many, metaOf('가나정밀-오백-2')))
      assert.equal(over.status, 413)
      assert.equal(over.body.code, 'too_many')
      assert.match(over.body.error, /한 번에 올릴 수 있는 한도\(파일 100개 · 200 MB\)를 넘어 스킬로 등록할 수 없어요/)
    } finally { Object.assign(SEC.BATCH, was) }
    // an older desktop's JSON still goes (16 MB at most)
    const j = await post(JSON.stringify(skillBody('견적-제이슨')), 'application/json')
    assert.equal(j.status, 200, JSON.stringify(j.body))
    await withLang('ko', () => PT.drop(a, j.body.id))
  } finally { await ts.close() }
})

test('PT-15 · LA-PP-13 기다리는 스킬 제안은 모두 합쳐 한 번 올리기 한도까지 — 넘으면 본문을 읽기 전에 413 pending_too_big, 정리하면 다시 · 동시에 둘은 차례대로', { skip: !db }, async () => {
  const a = await person('정하윤')
  const pc = await desktop(a)
  const run = await chatRun(a, pc)
  const ctx = await ctxOf(run.payload)
  const SEC = await import('../lib/folders/secrets.js')
  const was = { ...SEC.BATCH }
  SEC.BATCH.uploadBytes = 20 * 1024 * 1024   // (made small: 20 MB in all)
  const ts = await toolServer()
  try {
    const deck = BIG.bigSkill()               // 14 MB
    const first = await withLang('ko', () => PT.proposeSkill(ctx, metaOf('가나정밀-발표-기다림'), Object.entries(deck).map(([p, buf]) => ({ path: p, buf }))))
    // 14 MB waits for the card: a 10 MB one more is over — told before its body is read (its Content-Length)
    let read = 0
    const body = new ReadableStream({ pull(c) { read++; if (read > 2) return c.close(); c.enqueue(new Uint8Array(5 * 1024 * 1024)) } })
    const r = await fetch(`${ts.base}/skills/propose`, { method: 'POST', duplex: 'half', body,
      headers: { Authorization: `Bearer ${run.payload.tools.token}`, 'Content-Type': 'application/x-pgl-batch', 'Content-Length': String(10 * 1024 * 1024), 'X-PGL-Lang': 'ko' } }).catch((e) => ({ status: 'cut', e }))
    if (r.status !== 'cut') {
      assert.equal(r.status, 413)
      const j = await r.json()
      assert.equal(j.code, 'pending_too_big')
      assert.match(j.error, /확인을 기다리는 스킬 제안이 모두 합쳐 20 MB를 넘어요 — 사용자에게 채팅의 카드에서 등록하거나 그만두게 한 뒤 다시 요청해 주세요/)
    }
    assert.equal(await code(withLang('ko', () => PT.holdRoom(ctx, 10 * 1024 * 1024))), '413 pending_too_big')
    // what is still on its way here counts too (this server's)
    const held = await withLang('ko', () => PT.holdRoom(ctx, 5 * 1024 * 1024))
    assert.equal(await code(withLang('ko', () => PT.holdRoom(ctx, 2 * 1024 * 1024))), '413 pending_too_big', '14 + 5 + 2 > 20')
    held.release()
    // the card dropped: room again
    await withLang('ko', () => PT.drop(a, first.id))
    const room = await withLang('ko', () => PT.holdRoom(ctx, 10 * 1024 * 1024))
    room.release()
    // two at once: one after the other, as before (not refused)
    const two = await Promise.all(['가나-하나', '가나-둘'].map((n) => withLang('ko', () => PT.proposeSkill(ctx, skillBody(n)))))
    assert.deepEqual(two.map((x) => x.state), ['pending', 'pending'])
  } finally { Object.assign(SEC.BATCH, was); await ts.close() }
})
