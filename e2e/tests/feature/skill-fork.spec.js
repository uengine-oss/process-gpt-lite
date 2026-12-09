// 스킬의 「내 fork」 — 작업 중에 다듬으면 그 사람의 fork 에 담기고, 다음 실행은 fork 를 쓰고, 메인에는 개선 후보로 모여 파일 단위로 반영하고,
// 결과물은 작업자가 허락할 때만 (스펙 openspec/specs/skill-lifecycle — 변경 openspec/changes/skill-fork-lifecycle, 서버 lib/folders/skillForks.js ·
// lib/skillMention.js). 지어낸 가나정밀의 윤가람(작업자) · 한도윤(「견적서-쓰기」 스킬의 작성자) · 정하윤(같은 회사의 다른 사람).
//   F-SFL-01 윤가람이 견적 일을 하다 「견적서 쓰기 스킬 단가 반올림을 이렇게 다듬어」 → 내 fork 가 생기고 「내 fork 에 담았어요」 카드 · 메인 그대로
//   F-SFL-02 다음 견적에서 내 fork 가 쓰인다(에이전트가 folder_read · line my-fork 로 읽음) → fork 실행 · 정하윤의 턴은 메인
//   F-SFL-03 한도윤의 「개선 후보」에 오른다(요약 · 바뀐 파일 · 실행 2 · 끝남 1 · 실패 1) · 알림은 한 번
//   F-SFL-04 결과물 보기 요청 → 윤가람이 「함께 보이기」 → 한도윤에게 결과물이 보인다 → 거두면 403
//   F-SFL-05 파일 하나만 골라 반영 → 메인에 그 파일만 · 나머지는 후보 · 윤가람에게 「반영됐어요(파일 1개)」
//   F-SFL-06 지나가며 한 언급에는 묻는 카드 → 「담기」 → 내 fork 에 담김
//   사진: PC 1280 · 휴대폰 390 · 밤(openspec/specs/skill-lifecycle/e2e/results)
// 자기 스택(lib/localStack.js: 회사 skill-fork-web 의 BFF 8991 + Vite 5391; RT_SFL_API_PORT · RT_SFL_WEB_PORT)을 띄우고 지운다. 가짜 모델과 가짜
// deepagents 는 이 파일이 59991 한 곳에 띄운다 — 판정(스킬을 다듬으라는 말인가)은 이 시험의 문장에 맞춰 답하는 가짜이고, 가짜 deepagents 는
// 메시지의 user_jwt 로 BFF 의 폴더 도구(/mcp/folders)를 실제로 불러 내 fork 를 읽고, 다듬기 실행에서는 작업 폴더에 쓰고 저장소의 방에 올린다.
//   cd e2e && RT_WORKERS=1 npx playwright test --project=feature tests/feature/skill-fork.spec.js
import { test, expect } from '@playwright/test'
import { execFileSync } from 'node:child_process'
import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import { startStack, REPO } from '../../lib/localStack.js'

test.describe.configure({ mode: 'serial' })
const SHOTS = path.join(REPO, 'openspec/specs/skill-lifecycle/e2e/results')
const DESK = { viewport: { width: 1280, height: 860 }, locale: 'ko-KR' }
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'ko-KR' }
const TENANT = 'skill-fork-web'
const API_PORT = Number(process.env.RT_SFL_API_PORT || 8991)
const WEB_PORT = Number(process.env.RT_SFL_WEB_PORT || 5391)
const FAKE_PORT = Number(process.env.RT_SFL_FAKE_PORT || 59991)
const NOWHERE = 'http://127.0.0.1:9'
const busy = (p) => { try { execFileSync('lsof', ['-nP', `-iTCP:${p}`, '-sTCP:LISTEN'], { stdio: 'ignore' }); return true } catch { return false } }
const { PGPT_ROOT } = await import(path.join(REPO, 'server/lib/paths.js'))
const WORKSPACE = path.join(PGPT_ROOT, 'services/deepagents/workspace', TENANT)
const SKILL = '견적서-쓰기'
const MAIN_MD = `---\nname: ${SKILL}\ndescription: 견적 요청으로 품목 · 수량 · 단가를 견적서로 쓴다\n---\n# 견적서 쓰기\n\n1. 품목 · 수량 · 단가를 표로 쓴다.\n2. 단가는 원 단위 그대로 쓴다.\n3. 부가세는 별도로 적는다.\n`
const REFINE = '견적서 쓰기 스킬 단가 반올림을 이렇게 다듬어: 단가는 천 원 단위에서 올림'
const NEXT = '다음 견적서 써 줘: 볼트 1,234개 단가 812원'
const FAIL = '다음 견적서도 써 줘: 와셔 500개 단가 95원'
const OTHER = '견적서 써 줘: 너트 10개 단가 300원'
const MENTION = '이 견적서 스킬은 예시를 표 아래에 두어야겠네. 일단 이번 견적서 마무리해 줘'

// ---- the fake model: the front plan, the router (DELEGATE), odds (the last option), the change card, and the skill reading ----
// (the skill reading is this file's double: it answers by the sentences above — the product reads the words with a model)
function judgeAnswer(user) {
  const keys = [...user.matchAll(/^- ([a-z0-9_]+): /gm)].map((m) => m[1])
  const said = user.split('\n').slice(user.split('\n').findIndex((l) => /이번 메시지|This message/.test(l)) + 1).join('\n')
  if (keys.includes('s0') && keys.includes('none')) {
    const about = [REFINE, MENTION].some((t) => said.includes(t))
    const k = about ? keys[1 + [...user.matchAll(/^- (s\d+): (.+)$/gm)].findIndex((m) => m[2].startsWith(SKILL))] : 'none'
    return { key: k, confidence: 0.93 }
  }
  if (keys.includes('refine')) return { key: said.includes(MENTION) ? 'mention' : 'refine', confidence: 0.9 }
  return { key: keys.includes('other') ? 'other' : keys.at(-1), confidence: 0.8 }
}
function answerLlm(b) {
  const all = (b.messages || []).map((m) => (typeof m.content === 'string' ? m.content : '')).join('\n')
  const sys = String(b.messages?.[0]?.content || '')
  const user = String(b.messages?.at(-1)?.content || '')
  if (b.logprobs) {
    const options = [...all.matchAll(/^([A-Z])\) (.+)$/gm)].map((m) => m[1])
    const pick = options.at(-1) || 'A'
    return { choices: [{ message: { content: pick }, logprobs: { content: [{ token: pick, logprob: Math.log(0.9), top_logprobs: [{ token: pick, logprob: Math.log(0.9) }, { token: options[0] || 'B', logprob: Math.log(0.05) }] }] } }] }
  }
  let content = b.response_format ? '{}' : 'OK'
  if (/You classify one remark/.test(sys)) content = JSON.stringify(judgeAnswer(user))
  else if (sys.includes('what you understood and how the work will go')) content = JSON.stringify({ understood: '견적서를 쓸게요.', steps: ['견적서 쓰기'], tier: 'light', certainty: 'sure' })
  else if (sys.includes('공유 폴더의 변형이 기준본(main)에서 무엇을 바꿨는지')) content = JSON.stringify({ title: '단가 천 원 단위 올림', summary: '단가를 천 원 단위에서 올림하고 예시를 그에 맞춰 바꾸게 돼요.', files: {} })
  else if (b.tools) content = 'DELEGATE'
  else if (/제목을|A title for/.test(sys)) content = '견적서'
  return { choices: [{ message: { role: 'assistant', content }, finish_reason: 'stop' }] }
}

// ---- the fake deepagents ----
const agent = { bodies: [], reads: [] }
async function mcp(jwt, name, args) {
  const r = await fetch(`http://127.0.0.1:${S.apiPort}/mcp/folders`, { method: 'POST', headers: { Authorization: `Bearer ${jwt}`, 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } }) })
  const t = await r.text()
  let j
  try { j = JSON.parse(t) } catch { j = JSON.parse(/^data: (.*)$/m.exec(t)[1]) }
  return (j.result?.content || []).map((c) => c.text).join('\n')
}
const SAFE = /^[A-Za-z0-9_/!\-.*'() &$@=;:+,?]*$/
const seg = (s) => (SAFE.test(s) && !s.startsWith('__u8__') ? s : `__u8__${Buffer.from(s, 'utf8').toString('base64url')}`)
const seedKey = (rel) => (rel.includes('/') ? `__u8__${Buffer.from(rel, 'utf8').toString('base64url')}` : seg(rel))
const walk = (root, sub = '') => fs.readdirSync(path.join(root, sub), { withFileTypes: true }).flatMap((e) => (e.name === '.git' ? [] : e.isDirectory() ? walk(root, sub ? `${sub}/${e.name}` : e.name) : [sub ? `${sub}/${e.name}` : e.name]))
let admin
async function uploadRoom(container, local) {
  admin ||= (await import(path.join(REPO, 'server/lib/supa.js'))).admin
  const m = /^\/workspace\/\.bpmn\/([^/]+)\/(.*)$/.exec(container)
  const prefix = `skills/${TENANT}/${m[1]}/${m[2].split('/').map(seg).join('/')}`
  for (const rel of walk(local)) await admin.storage.from('files').upload(`${prefix}/${seedKey(rel)}`, fs.readFileSync(path.join(local, rel)), { upsert: true, contentType: 'application/octet-stream' })
}
async function runAgent(body, res) {
  const say = (o) => { if (!res.writableEnded) res.write(`data: ${JSON.stringify(o)}\n\n`) }
  const conv = body.conversation_id || `sfl-${Date.now().toString(36)}`
  res.write(`event: metadata\ndata: ${JSON.stringify({ conversation_id: conv })}\n\n`)
  const msg = String(body.message || '')
  const first = msg.split('\n')[0]
  const container = /(\/workspace\/\.bpmn\/[^\s'"]+\/folders\/[^\s'")]+)/.exec(msg)?.[1]
  let answer = '알겠어요.'
  if (container && /내 fork\(변형/.test(msg)) {
    // a refinement run on the person's fork: SKILL.md (and, the second time, 예시.md) in its working folder
    const local = path.join(WORKSPACE, container.slice('/workspace/'.length))
    const md = fs.readFileSync(path.join(local, 'SKILL.md'), 'utf8')
    if (first.includes(REFINE)) {
      fs.writeFileSync(path.join(local, 'SKILL.md'), md.replace('2. 단가는 원 단위 그대로 쓴다.', '2. 단가는 천 원 단위에서 올림해 쓴다(812원 → 1,000원).'))
      fs.writeFileSync(path.join(local, '예시.md'), '# 예시\n\n| 품목 | 수량 | 단가 |\n|---|---|---|\n| 볼트 | 1,234 | 1,000 |\n')
      answer = '내 fork 에 단가 천 원 단위 올림 규칙과 예시를 담았어요. 원본(메인)은 반영 전까지 그대로예요.'
    } else {
      fs.writeFileSync(path.join(local, '예시.md'), '# 예시\n\n| 품목 | 수량 | 단가 |\n|---|---|---|\n| 볼트 | 1,234 | 1,000 |\n\n표 아래에 예시를 둔다.\n')
      answer = '내 fork 에 예시 위치를 담았어요.'
    }
    await uploadRoom(container, local)
  } else if (/\[내 fork\]/.test(msg)) {
    // a turn of the person's: the skill is followed from their fork (the note says how to read it)
    const slug = /folder "([^"]+)", line "my-fork"/.exec(msg)[1]
    const args = { folder: slug, path: 'SKILL.md', line: 'my-fork' }
    say({ type: 'tool_start', tool: 'folder_read', input: args })
    const out = JSON.parse(await mcp(body.user_jwt, 'folder_read', args))
    agent.reads.push({ user: body.user_uid, text: out.text || '', error: out.error || null })
    say({ type: 'tool_end', tool: 'folder_read', output: JSON.stringify(out) })
    if (first.includes(FAIL)) { say({ type: 'error', error: '단가표 서버에 닿지 못했어요' }); res.end(); return }
    if (first.includes(MENTION)) { say({ type: 'token', content: '이번 견적서를 마무리했어요.' }); say({ type: 'done', content: '이번 견적서를 마무리했어요.' }); res.end(); return }
    const rule = /천 원 단위에서 올림/.test(out.text || '')
    const file = `/workspace/.bpmn/${conv}/가나정밀 견적서.md`
    const local = path.join(WORKSPACE, '.bpmn', conv)
    fs.mkdirSync(local, { recursive: true })
    const doc = `# 견적서 — 가나정밀\n\n| 품목 | 수량 | 단가 | 금액 |\n|---|---|---|---|\n| 볼트 | 1,234 | ${rule ? '1,000' : '812'} | ${rule ? '1,234,000' : '1,002,008'} |\n`
    fs.writeFileSync(path.join(local, '가나정밀 견적서.md'), doc)
    say({ type: 'file_artifact', op: 'create', path: file, name: '가나정밀 견적서.md', ext: '.md', content: doc })
    answer = rule ? '견적서를 썼어요: 볼트 1,234개 × 1,000원(천 원 단위 올림) = 1,234,000원.' : '견적서를 썼어요.'
  } else if (first.includes(OTHER)) answer = '견적서를 썼어요: 너트 10개 × 300원.'
  else if (first.includes(MENTION)) answer = '이번 견적서를 마무리했어요.'
  say({ type: 'token', content: answer })
  say({ type: 'done', content: answer })
  res.end()
}

let servers = []
let S, A, B, C, FOLDER
async function call(who, method, p, body) {
  const r = await fetch(`http://127.0.0.1:${S.apiPort}/api${p}`, { method, headers: { Authorization: `Bearer ${who.token}`, ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined })
  const t = await r.text()
  let j = t
  try { j = JSON.parse(t) } catch { /* text */ }
  return { status: r.status, body: j }
}
const mainFile = (rel) => { try { return execFileSync('git', ['show', `main:${rel}`], { cwd: FOLDER.repo_path, encoding: 'utf8' }) } catch { return null } }
const forkOf = async (who) => (await S.q(`select * from pro_folder_variations where folder_id=$1 and holder_id=$2 and source->>'skill_fork'='true' and status in ('open','ready','conflicted')`, [FOLDER.id, who.id]))[0] || null

test.beforeAll(async () => {
  test.setTimeout(240_000)
  for (const p of [API_PORT, WEB_PORT, FAKE_PORT]) if (busy(p)) throw new Error(`port ${p} is in use — this file runs its own stack there`)
  fs.mkdirSync(SHOTS, { recursive: true })
  await new Promise((ok, no) => {
    const srv = http.createServer((req, res) => {
      let b = ''
      req.on('data', (c) => { b += c })
      req.on('end', () => {
        let body = {}
        try { body = JSON.parse(b) } catch { /* not json */ }
        if (/\/chat\/completions$/.test(req.url)) { res.writeHead(200, { 'content-type': 'application/json' }); return res.end(JSON.stringify(answerLlm(body))) }
        if (!req.url.startsWith('/chat/stream')) { res.writeHead(200, { 'content-type': 'application/json' }); return res.end(req.url.startsWith('/chat/stop') ? '{"stopped":false}' : '[]') }
        agent.bodies.push(body)
        res.writeHead(200, { 'content-type': 'text/event-stream' })
        runAgent(body, res).catch((e) => { console.warn('[fake agent]', e.message); res.end() })
      })
    })
    srv.once('error', no).listen(FAKE_PORT, '127.0.0.1', () => { servers.push(srv); ok() })
  })
  S = await startStack({ tenant: TENANT, apiFrom: API_PORT, webFrom: WEB_PORT, env: {
    PRO_LLM_BASE_URL: `http://127.0.0.1:${FAKE_PORT}/v1`, PRO_LLM_API_KEY: 'fake', PRO_LLM_KEYS: 'off',
    PRO_LLM_MODEL: 'main-fake', PRO_LLM_FAST_MODEL: 'fast-fake', PRO_LLM_FRONT_MODEL: 'front-fake', PRO_LLM_ODDS_MODEL: 'fast-fake',
    PRO_DEEPAGENTS_URL: `http://127.0.0.1:${FAKE_PORT}`, PRO_CONTEXT_ROUTER_URL: NOWHERE, PRO_COMPLETION_URL: NOWHERE, PRO_JUDGE_URL: NOWHERE, PRO_EMBED_URL: '' } })
  if (S.apiPort !== API_PORT || S.webPort !== WEB_PORT) throw new Error(`the stack is not on ${API_PORT} · ${WEB_PORT}`)
  A = await S.person(`pro-rt-${TENANT}-a@uengine.org`, '한도윤')   // the skill's author
  B = await S.person(`pro-rt-${TENANT}-b@uengine.org`, '윤가람')   // refines it at work
  C = await S.person(`pro-rt-${TENANT}-c@uengine.org`, '정하윤')   // uses the shared skill as it is
  for (const p of [A, B, C]) await S.join(p)
  FOLDER = await S.skill(SKILL, MAIN_MD)
  await S.q(`insert into pro_skill_visibility (tenant_id, skill_name, visibility, author_id, folder_id) values ($1,$2,'tenant',$3,$4) on conflict (tenant_id, skill_name) do update set author_id=$3, visibility='tenant'`, [TENANT, SKILL, A.id, FOLDER.id])
  await S.q(`insert into pro_folder_members (folder_id, principal_type, principal_id, role, added_by) values ($1,'user',$2,'owner',$3) on conflict do nothing`, [FOLDER.id, String(A.id), A.id])
})
test.afterAll(async () => {
  for (const s of servers) await new Promise((ok) => s.close(ok))
  servers = []
  if (!S) return
  fs.mkdirSync(path.join(REPO, 'e2e/reports'), { recursive: true })
  fs.writeFileSync(path.join(REPO, 'e2e/reports', `bff-${TENANT}.log`), S.logs.join(''))
  await S.q('delete from pro_skill_fork_runs where tenant_id=$1', [TENANT]).catch(() => {})
  await S.q('delete from resource_pull_requests where tenant_id=$1', [TENANT]).catch(() => {})
  await S.q('delete from skill_contributions where tenant_id=$1', [TENANT]).catch(() => {})
  await S.q('delete from pro_skill_visibility where tenant_id=$1', [TENANT]).catch(() => {})
  await S.q('delete from notifications where tenant_id=$1', [TENANT]).catch(() => {})
  for (const p of [A, B, C].filter(Boolean)) {
    await S.q('delete from pro_messages where thread_id in (select id from pro_threads where user_id=$1)', [p.id]).catch(() => {})
    await S.q(`delete from pro_threads where user_id=$1`, [p.id]).catch(() => {})
  }
  await S.q(`delete from storage.objects where bucket_id='files' and starts_with(name, $1)`, [`skills/${TENANT}/`]).catch(() => {})
  fs.rmSync(WORKSPACE, { recursive: true, force: true })
  await S.q('delete from pro_team_members where tenant_id=$1', [TENANT]).catch(() => {})
  await S.q('delete from users where tenant_id=$1', [TENANT]).catch(() => {})
  await S.stop()
})

async function open(browser, who, opts, { theme = 'light' } = {}) {
  const ctx = await browser.newContext({ ...opts, baseURL: S.web })
  await ctx.addInitScript(([s, th]) => {
    if (window.top !== window) return
    localStorage.setItem('pgpt-pro-session', s)
    localStorage.setItem('pgpt-pro-theme', th)
    localStorage.setItem('pgl-install', JSON.stringify({ never: true }))
  }, [JSON.stringify(who.session), theme])
  const p = await ctx.newPage()
  p.errors = []
  p.on('pageerror', (e) => p.errors.push(String(e?.message || e)))
  return p
}
const calm = (p) => p.evaluate(() => Promise.race([Promise.all(document.getAnimations().filter((a) => a.effect?.getComputedTiming?.().iterations !== Infinity).map((a) => a.finished.catch(() => {}))), new Promise((ok) => setTimeout(ok, 1500))]))
const shot = async (p, name) => { await calm(p); await p.waitForTimeout(150); await p.screenshot({ path: path.join(SHOTS, `${name}.png`) }) }
const box = (p) => p.locator('.composer textarea').first()
const sendChat = async (p, text) => { await box(p).waitFor({ timeout: 20000 }); await box(p).fill(text); await box(p).press('Enter') }
const toCandidates = async (p) => { await p.goto(`/folders/${FOLDER.slug}?tab=candidates`); await p.locator('[data-test="skill-candidates"]').waitFor({ timeout: 20000 }) }
const noSideScroll = async (p) => expect(await p.evaluate(() => document.scrollingElement.scrollWidth)).toBeLessThanOrEqual(await p.evaluate(() => window.innerWidth) + 1)

test('F-SFL-01 작업 중에 「… 스킬 … 다듬어」 → 윤가람의 내 fork 가 생기고 「내 fork 에 담았어요」 · 메인은 그대로', async ({ browser }) => {
  test.setTimeout(180_000)
  const p = await open(browser, B, DESK)
  await p.goto('/chat')
  await sendChat(p, REFINE)
  const card = p.locator('[data-test="skill-fork-card"]').last()
  await expect(card).toContainText(`'${SKILL}' 스킬의 내 fork 에 담았어요`, { timeout: 120000 })
  await expect(card).toContainText('SKILL.md')
  await expect(card).toContainText('다음 실행부터 내 fork 를 써요')
  const fork = await forkOf(B)
  expect(fork, '윤가람의 fork').toBeTruthy()
  expect(mainFile('SKILL.md')).toContain('단가는 원 단위 그대로 쓴다', '메인은 그대로')
  await shot(p, 'f-sfl-01-fork-card-1280')
  // the band on the skill's screen
  await p.goto(`/folders/${FOLDER.slug}`)
  await expect(p.locator('[data-test="fork-band"]')).toContainText('내 fork 사용 중')
  await shot(p, 'f-sfl-01-fork-band-1280')
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-SFL-02 다음 견적에서 내 fork 가 쓰인다(작성자도 구성원도 아닌 runner) · 정하윤의 턴은 메인', async ({ browser }) => {
  test.setTimeout(180_000)
  const p = await open(browser, B, DESK)
  await p.goto('/chat')
  await sendChat(p, NEXT)
  await expect(p.locator('.row.r-agent').filter({ hasText: '1,234,000원' }).last()).toBeVisible({ timeout: 120000 })
  const read = agent.reads.find((r) => /천 원 단위에서 올림/.test(r.text))
  expect(read, '에이전트가 fork 의 SKILL.md 를 읽었다').toBeTruthy()
  const fork = await forkOf(B)
  await expect.poll(async () => (await S.q(`select status from pro_skill_fork_runs where variation_id=$1`, [fork.id])).map((r) => r.status).join(','), { timeout: 15000 }).toBe('done')
  await shot(p, 'f-sfl-02-fork-run-1280')
  // a failed run of the fork (the agent's error): counted as failed
  await sendChat(p, FAIL)
  await expect.poll(async () => (await S.q(`select status from pro_skill_fork_runs where variation_id=$1 order by created_at`, [fork.id])).map((r) => r.status).join(','), { timeout: 120000 }).toBe('done,failed')
  await p.context().close()
  // 정하윤 — the same shared skill: no fork note, main
  const n = agent.bodies.length
  const q = await open(browser, C, DESK)
  await q.goto('/chat')
  await sendChat(q, OTHER)
  await expect(q.locator('.row.r-agent').filter({ hasText: '너트 10개' }).last()).toBeVisible({ timeout: 120000 })
  expect(agent.bodies.slice(n).some((b) => /\[내 fork\]/.test(String(b.message || '')))).toBe(false)
  await q.context().close()
})

test('F-SFL-03 한도윤의 「개선 후보」 — 윤가람 · 내 fork · 바뀐 파일 · 실행 2 · 끝남 1 · 실패 1, 알림은 한 번', async ({ browser }) => {
  const p = await open(browser, A, DESK)
  await toCandidates(p)
  const c = p.locator('[data-test="candidate"]').filter({ hasText: '윤가람' }).first()
  await expect(c).toContainText('내 fork')
  await expect(c).toContainText('SKILL.md')
  await expect(c).toContainText('예시.md')
  await expect(c.locator('[data-test="candidate-runs"]')).toHaveText('실행 2 · 끝남 1 · 실패 1')
  const told = await S.q(`select count(*)::int as n from notifications where user_id=$1 and type='merge_request'`, [A.id])
  expect(told[0].n).toBe(1)
  await shot(p, 'f-sfl-03-candidates-1280')
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-SFL-04 결과물 보기 요청 → 「함께 보이기」 → 결과물이 보인다 → 거두면 403', async ({ browser }) => {
  test.setTimeout(120_000)
  const owner = await open(browser, A, DESK)
  await toCandidates(owner)
  const cand = owner.locator('[data-test="candidate"]').filter({ hasText: '윤가람' }).first()
  await cand.locator('[data-test="outputs-ask"]').click()
  await expect(cand.locator('[data-test="outputs-asked"]')).toBeVisible()
  const worker = await open(browser, B, DESK)
  await toCandidates(worker)
  const mine = worker.locator('[data-test="candidate"]').filter({ hasText: '윤가람' }).first()
  await expect(mine.locator('[data-test="outputs-ask-card"]')).toContainText('한도윤 님이 결과물을 보고 싶어 해요')
  await shot(worker, 'f-sfl-04-ask-card-1280')
  await mine.locator('[data-test="outputs-share"]').click()
  await expect(mine.locator('[data-test="outputs-toggle"]')).toBeChecked()
  await toCandidates(owner)
  await owner.locator('[data-test="candidate"]').filter({ hasText: '윤가람' }).first().locator('[data-test="outputs-open"]').click()
  const sheet = owner.locator('[data-test="outputs-sheet"]')
  await expect(sheet).toContainText('천 원 단위 올림')
  await expect(sheet).toContainText('가나정밀 견적서.md')
  await shot(owner, 'f-sfl-04-outputs-1280')
  // taken back: hidden at once
  await toCandidates(worker)
  await worker.locator('[data-test="candidate"]').filter({ hasText: '윤가람' }).first().locator('[data-test="outputs-toggle"]').click()
  const fork = await forkOf(B)
  await expect.poll(async () => (await call(A, 'GET', `/folders/${FOLDER.slug}/skill/candidates/${fork.id}/outputs`)).status, { timeout: 10000 }).toBe(403)
  expect((await call(C, 'GET', `/folders/${FOLDER.slug}/skill/candidates/${fork.id}/outputs`)).status).toBe(403)
  expect(owner.errors).toEqual([])
  await owner.context().close(); await worker.context().close()
})

test('F-SFL-05 파일 하나만 골라 반영 → 메인에 그 파일만, 나머지는 후보, 윤가람에게 「반영됐어요(파일 1개)」', async ({ browser }) => {
  test.setTimeout(120_000)
  const p = await open(browser, A, DESK)
  await toCandidates(p)
  const c = p.locator('[data-test="candidate"]').filter({ hasText: '윤가람' }).first()
  await c.locator('input[data-file="SKILL.md"]').check()
  await shot(p, 'f-sfl-05-pick-1280')
  await p.locator('[data-test="candidates-merge"]').click()
  await expect(p.locator('[data-test="merge-picks"]')).toContainText('고른 파일 1개: SKILL.md')
  await p.getByRole('button', { name: '반영 시작' }).click()
  await expect(p.getByText('고른 파일만 들어갔어요')).toBeVisible({ timeout: 60000 })
  await shot(p, 'f-sfl-05-merged-1280')
  expect(mainFile('SKILL.md')).toContain('천 원 단위에서 올림')
  expect(mainFile('예시.md')).toBeNull()
  const fork = await forkOf(B)
  const left = await call(A, 'GET', `/folders/${FOLDER.slug}/skill/candidates`)
  expect(left.body.candidates.find((x) => x.id === fork.id).files.map((f) => f.path)).toEqual(['예시.md'])
  const heard = await S.q(`select title, description from notifications where user_id=$1 and type='skill_fork' order by time_stamp desc limit 1`, [B.id])
  expect(heard[0].title).toContain('반영됐어요(파일 1개)')
  expect(heard[0].description).toContain('나머지 1개는 후보로 남아요')
  await p.context().close()
})

test('F-SFL-06 지나가며 한 언급에는 묻는 카드 → 「담기」 → 내 fork 에 담김', async ({ browser }) => {
  test.setTimeout(180_000)
  const p = await open(browser, B, DESK)
  await p.goto('/chat')
  const fork = await forkOf(B)
  const head0 = fork.head_commit
  await sendChat(p, MENTION)
  const ask = p.locator('[data-test="skill-fork-ask"]').last()
  await expect(ask).toContainText(`'${SKILL}' 스킬의 내 fork 에 담을까요?`, { timeout: 120000 })
  await expect(p.locator('.row.r-agent').filter({ hasText: '이번 견적서를 마무리했어요' }).last()).toBeVisible({ timeout: 120000 })
  expect((await forkOf(B)).head_commit, '아직 fork 에 담기지 않았다').toBe(head0)
  await shot(p, 'f-sfl-06-ask-1280')
  await ask.locator('[data-test="fork-ask-yes"]').click()
  await expect(ask.locator('[data-test="fork-ask-done"]')).toBeVisible()
  await expect(p.locator('[data-test="skill-fork-card"]').last()).toContainText('예시.md', { timeout: 120000 })
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-SFL-07 휴대폰 390 · 밤 — 개선 후보 · 내 fork 띠 · 묻는 카드가 넘치지 않는다', async ({ browser }) => {
  const owner = await open(browser, A, PHONE, { theme: 'dark' })
  await toCandidates(owner)
  await noSideScroll(owner)
  await shot(owner, 'f-sfl-07-candidates-390-dark')
  await owner.context().close()
  const worker = await open(browser, B, PHONE, { theme: 'dark' })
  await worker.goto(`/folders/${FOLDER.slug}`)
  await expect(worker.locator('[data-test="fork-band"]')).toBeVisible({ timeout: 20000 })
  await noSideScroll(worker)
  await shot(worker, 'f-sfl-07-fork-band-390-dark')
  await worker.goto('/chat')
  // (a phone opens on Home: the chat is its own tab)
  await worker.getByRole('button', { name: '채팅', exact: true }).first().click()
  await expect(worker.locator('[data-test="skill-fork-ask"]').last()).toBeVisible({ timeout: 20000 })
  await worker.locator('[data-test="skill-fork-ask"]').last().scrollIntoViewIfNeeded()
  await shot(worker, 'f-sfl-07-chat-390-dark')
  const desk = await open(browser, A, DESK, { theme: 'dark' })
  await toCandidates(desk)
  await shot(desk, 'f-sfl-07-candidates-1280-dark')
  await desk.context().close()
  await worker.context().close()
})
