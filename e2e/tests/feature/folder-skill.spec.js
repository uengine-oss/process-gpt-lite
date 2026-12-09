// 스킬이 든 폴더 — 폴더를 그냥 올려도 Lite 가 SKILL.md 를 알아보고 「스킬이 포함된 폴더입니다. 해당 스킬을 등록할까요?」라고 묻고, 다른 스킬을
// 부르는 스킬은 그 스킬도 가져오게 이끈다. 「설정 › 스킬 › ＋ 스킬 추가」(폴더 · ZIP · 채팅)도 있다 (openspec/changes/folder-as-skill, 서버
// lib/folders/skillOffer.js · skillDeps.js, 화면 FolderDropSheet · SkillOfferPanel · SkillOfferCard · SkillList).
// 사용자(2026-12-09): 「스킬을 등록하는방법? 폴더 추가할때 스킬이라고명시해주면 스킬로 등록? … UI 가 안보여」 · 「폴더에 그냥 등록하면 분석해서 스킬이
// 포함된 경우 "스킬이 포함된 폴더입니다. 해당 스킬을 등록할까요...?" 가 뜨면 어떨까나 … 스킬내에 다른 스킬을 언급한 스킬인 경우 해당 스킬을
// 가져오도록 유도해야 하지 않을까?」
//   F-FSK-00 (고치기 전 코드, FSK_BEFORE=1) 「설정 › 스킬」에 추가 단추가 없다 — 「채팅에서 "○○ 스킬 만들어줘"로 추가돼요」 한 줄뿐
//   F-FSK-01 PC 1280: 「견적서-쓰기」 스킬 폴더(SKILL.md + 양식 + 스크립트)를 폴더 목록에 끌어다 놓기 → 「스킬로 등록」이 켜져 있음(이름 · 설명 ·
//            스크립트 표시 · 부르는 스킬 「단가표-찾기」 없음 + 가져오는 길 셋) → 등록(비공개) → 스킬 폴더 · 「설정 › 스킬」에 「내 스킬 · 비공개」
//            「필요한 스킬 1개 없음」 → 채팅에서 그 스킬을 부르면 내 실행이 내 사본을 읽어 씀(대역 에이전트)
//   F-FSK-02 일반 폴더로 올림(.claude/skills 묶음 셋) → 미리 보기 「올린 뒤 물어볼게요」 → 폴더 화면 띠 · 채팅 카드 「스킬이 포함된 폴더입니다」 →
//            둘만 골라 등록(하나는 회사에 공유) → 원래 폴더는 그대로 · 남은 하나는 「나중에」
//   F-FSK-03 부르는 스킬: 같은 폴더에 있으면 미리 체크 · 회사에 이미 있으면 「이미 있음」 · 없으면 「○○ 스킬이 필요해요」 + 내 PC · 폴더 · ZIP · 채팅
//   F-FSK-04 「이 폴더는 묻지 않기」 · 동기화(새로 올린 SKILL.md)로 다시 묻기
//   F-FSK-05 같은 이름: 미리 알림 · 409 → 다른 이름 · 작성자의 「새 내용으로 바꾸기」 → 변형, 남은 403
//   F-FSK-06 휴대폰 390: 「＋ 스킬 추가 › ZIP 고르기」(폴더 고르기 없음) → 이 화면에서 푼 ZIP(ZIP 밖 경로는 풀지 않음) → 등록
//   F-FSK-07 SKILL.md 없는 폴더 · ZIP: 「SKILL.md 가 있어야 스킬이 돼요 — 채팅으로 만들기」
//   F-FSK-08 밤 화면: 미리 보기 · 띠 · 카드 · 스킬 목록(PC · 휴대폰)
//   F-FSK-09 회사에 공유한 스킬은 다른 사람의 실행에서 쓰임(설치본 — 대역 에이전트)
//   F-FSK-10 「회사에 공유」는 한 번 더 확인해야 등록됨(띠 · 미리 보기 모두, 서버도 확인 없는 요청은 409)
//   F-FSK-11 같은 폴더에 다른 사람이 새 SKILL.md 를 올림 → 처음 사람의 카드는 「다른 사람에게 넘김」, 새로 올린 사람에게 카드 하나
//   F-FSK-12 등록한 뒤 원래 폴더의 SKILL.md 가 바뀜 → 그 스킬에 「원본 폴더의 새 내용」 후보(변형 + 반영 요청)와 작성자의 알림
//   F-FSK-13 낮은 화면(1280×720)에서 스킬이 여럿인 띠 — 띠 안에서 스크롤해 「회사에 공유」의 한 번 더 확인과 「등록」에 닿는다
// 자기 스택(lib/localStack.js: 회사 folder-skill 의 BFF 8988 + Vite 5388 — 쓰이고 있으면 멈춘다; RT_FSK_API_PORT · RT_FSK_WEB_PORT). 가짜 모델과
// 가짜 deepagents 는 이 파일이 59988 한 곳에 띄운다 — 모델은 「다른 스킬을 부르는지」 판정(정해 둔 답)과 채팅의 앞단을, deepagents 는 스킬 설치
// (/skills/upload) · 설치 목록과, 채팅 실행에서 그 스킬 문서를 실제로 읽고(내 사본 /workspace/.pro-skills/… 또는 회사 설치본) 그 안의 견적 번호
// 규칙을 답에 쓰는 대역이다. 사람 · 회사 · 자료는 지어낸 것이다(가나정밀 · 윤가람 · 정하윤).
//   cd e2e && RT_WORKERS=1 npx playwright test --project=feature tests/feature/folder-skill.spec.js
//   (고치기 전 코드: origin/main 작업 트리에 이 파일을 두고 FSK_BEFORE=1)
import { test, expect } from '@playwright/test'
import { execFileSync } from 'node:child_process'
import http from 'node:http'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import zlib from 'node:zlib'
import { startStack, REPO } from '../../lib/localStack.js'
import { batchBody } from '../../../src/folderDrop.js'

test.describe.configure({ mode: 'serial' })
const BEFORE = process.env.FSK_BEFORE === '1'
const SHOTS = path.join(REPO, 'openspec/specs/folder-skills/e2e/results')
const DESK = { viewport: { width: 1280, height: 860 }, locale: 'ko-KR' }
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'ko-KR' }
const TENANT = 'folder-skill'
const API_PORT = Number(process.env.RT_FSK_API_PORT || 8988)
const WEB_PORT = Number(process.env.RT_FSK_WEB_PORT || 5388)
const FAKE_PORT = Number(process.env.RT_FSK_FAKE_PORT || 59988)
const NOWHERE = 'http://127.0.0.1:9'
const busy = (p) => { try { execFileSync('lsof', ['-nP', `-iTCP:${p}`, '-sTCP:LISTEN'], { stdio: 'ignore' }); return true } catch { return false } }
const { PGPT_ROOT } = await import(path.join(REPO, 'server/lib/paths.js'))
const WORKSPACE = path.join(PGPT_ROOT, 'services/deepagents/workspace', TENANT)
const INSTALLED = path.join(PGPT_ROOT, 'services/deepagents/skills', TENANT)

// ---- the skills (지어낸 가나정밀의 것) ----
const MD = {
  quote: '---\nname: 견적서-쓰기\ndescription: 가나정밀 견적서를 회사 양식(양식.md)으로 써요. 품목 단가는 단가표-찾기 스킬로 찾아요.\n---\n# 견적서 쓰기\n\n1. 고객 · 품목 · 수량을 확인해요.\n2. 품목마다 단가는 「단가표-찾기」 스킬로 찾아요.\n3. 양식.md 를 채우고 견적 번호는 GN-견적-<연월일>-<순번> 으로 붙여요.\n4. 부가세(10%)는 따로 적어요.\n',
  price: '---\nname: 단가표-찾기\ndescription: 품목 이름으로 단가표.csv 에서 단가를 찾아요.\n---\n# 단가표 찾기\n\n1. 단가표.csv 에서 품목을 찾아 단가를 돌려줘요.\n',
  memo: '---\nname: 회의록-정리\ndescription: 회의 메모를 가나정밀 회의록 양식으로 정리해요.\n---\n# 회의록 정리\n',
  form: '# 가나정밀 견적서\n\n| 품목 | 수량 | 단가 | 금액 |\n|---|---|---|---|\n',
  sum: 'import sys\nprint(sum(int(x) for x in sys.argv[1:]))\n',
  table: '품목,단가\n도면 검토,300000\n시제품 가공,1200000\n',
}
const QUOTE_DIR = { 'SKILL.md': MD.quote, '양식.md': MD.form, 'scripts': { '합계.py': MD.sum } }
const PRICE_DIR = { 'SKILL.md': MD.price, '단가표.csv': MD.table }

// ---- the fake model: the 「다른 스킬을 부르는지」 judgment (a fixed answer), the chat's front ----
const judged = []
function answerLlm(b) {
  const all = (b.messages || []).map((m) => (typeof m.content === 'string' ? m.content : '')).join('\n')
  const sys = String(b.messages?.[0]?.content || '')
  if (b.logprobs) {
    const options = [...all.matchAll(/^([A-Z])\) (.+)$/gm)].map((m) => m[1])
    // (「…스킬로 견적서 만들어줘」 names the skill's folder: using a skill is not changing its folder — 「그 밖의 일」, as a model reads it)
    const other = /^([A-Z])\) (그 밖의 일|Something else)/m.exec(all)?.[1]
    const pick = (all.includes('공유 폴더:') || all.includes('Shared folder:')) && other ? other : options.at(-1) || 'A'
    return { choices: [{ message: { content: pick }, logprobs: { content: [{ token: pick, logprob: Math.log(0.9), top_logprobs: [{ token: pick, logprob: Math.log(0.9) }, { token: options[0] || 'B', logprob: Math.log(0.05) }] }] } }] }
  }
  let content = b.response_format ? '{}' : 'OK'
  if (sys.startsWith('You read one agent skill')) {
    const user = String(b.messages?.[1]?.content || '')
    const self = /^This skill: (.+)$/m.exec(user)?.[1] || ''
    const md = user.split('\nSKILL.md:\n')[1] || ''
    judged.push(self)
    // (the stand-in's own fixed rule — not the product's: a skill named in 「…」 before 「스킬로」 is one it calls)
    content = JSON.stringify({ calls: [...md.matchAll(/「([^」]+)」 스킬로/g)].map((m) => m[1]).filter((n) => n !== self).map((name) => ({ name, why: `「${name}」 스킬로` })) })
  } else if (sys.includes('what you understood and how the work will go')) content = JSON.stringify({ understood: '스킬의 절차대로 견적서를 만들게요.', steps: ['스킬 읽기', '견적서 쓰기'], tier: 'light', certainty: 'sure' })
  else if (b.tools) content = 'DELEGATE'
  else if (/제목을|A title for/.test(sys)) content = '가나정밀 견적서'
  return { choices: [{ message: { role: 'assistant', content }, finish_reason: 'stop' }] }
}
// ---- the fake deepagents: installs (/skills/upload), lists what is installed, and a chat run that READS the skill it is pointed at ----
const agent = { bodies: [], used: [] }
const listInstalled = () => (fs.existsSync(path.join(INSTALLED, 'local')) ? fs.readdirSync(path.join(INSTALLED, 'local')).filter((n) => !n.startsWith('.')) : [])
const descOf = (md) => /^description:\s*(.+)$/m.exec(md || '')?.[1] || ''
function runAgent(body, res) {
  const say = (o) => { if (!res.writableEnded) res.write(`data: ${JSON.stringify(o)}\n\n`) }
  res.write(`event: metadata\ndata: ${JSON.stringify({ conversation_id: body.conversation_id || `fsk-${Date.now().toString(36)}` })}\n\n`)
  const msg = String(body.message || '')
  let md = null, name = '', where = ''
  // my own skill: the run is pointed at its copy (lib/agent.js privateSkillFor) — read where the sandbox would
  const own = /(\/workspace\/\.pro-skills\/[^\s,)]+\/SKILL\.md)/.exec(msg)?.[1]
  if (own) { md = fs.readFileSync(path.join(WORKSPACE, own.slice('/workspace/'.length)), 'utf8'); name = own.split('/').at(-2); where = '내 스킬 사본' }
  // a company skill: installed (deepagents loads its tenant's skills) — the one the words name
  if (!md) for (const n of listInstalled()) if (msg.includes(n) || msg.includes(n.replace(/-/g, ' '))) { md = fs.readFileSync(path.join(INSTALLED, 'local', n, 'SKILL.md'), 'utf8'); name = n; where = '회사 스킬 설치본' }
  let answer = '알겠어요.'
  if (md) {
    agent.used.push({ user: body.user_uid, name, where })
    const rule = /견적 번호는 (\S+)/.exec(md)?.[1] || ''
    answer = `「${name}」 스킬(${where})의 절차대로 가나정밀 견적서를 만들었어요.\n- 견적 번호: ${rule.replace('<연월일>', '20261209').replace('<순번>', '01')}\n- 부가세(10%)는 따로 적었어요.`
  }
  say({ type: 'token', content: answer })
  say({ type: 'done', content: answer })
  res.end()
}
function deepagents(req, res, body, raw) {
  const json = (o) => { res.writeHead(200, { 'content-type': 'application/json' }); res.end(JSON.stringify(o)) }
  const u = new URL(req.url, 'http://x')
  if (u.pathname === '/skills/upload') { agent.bodies.push({ upload: raw.length }); return json({ ok: true }) }
  if (u.pathname === '/skills' && req.method === 'GET') return json(listInstalled().map((n) => ({ name: n, description: descOf(fs.readFileSync(path.join(INSTALLED, 'local', n, 'SKILL.md'), 'utf8')), path: `/skills/${TENANT}/local/${n}` })))
  const f = /^\/skills\/([^/]+)\/files(?:\/(.+))?$/.exec(u.pathname)
  if (f) {
    const dir = path.join(INSTALLED, 'local', decodeURIComponent(f[1]))
    if (!f[2]) return json(fs.existsSync(dir) ? fs.readdirSync(dir) : [])
    res.writeHead(200, { 'content-type': 'text/plain' }); return res.end(fs.readFileSync(path.join(dir, decodeURIComponent(f[2])), 'utf8'))
  }
  return json(req.url.startsWith('/chat/stop') ? { stopped: false } : [])
}

// ---- a ZIP made here (the phone's 「ZIP 고르기」) ----
function zip(entries) {
  const locals = [], centrals = []
  let off = 0
  for (const [name0, text] of entries) {
    const name = Buffer.from(name0, 'utf8'), data = Buffer.from(text, 'utf8'), body = zlib.deflateRawSync(data)
    const lh = Buffer.alloc(30)
    lh.writeUInt32LE(0x04034b50, 0); lh.writeUInt16LE(20, 4); lh.writeUInt16LE(0x800, 6); lh.writeUInt16LE(8, 8)
    lh.writeUInt32LE(body.length, 18); lh.writeUInt32LE(data.length, 22); lh.writeUInt16LE(name.length, 26)
    const ch = Buffer.alloc(46)
    ch.writeUInt32LE(0x02014b50, 0); ch.writeUInt16LE(20, 4); ch.writeUInt16LE(20, 6); ch.writeUInt16LE(0x800, 8); ch.writeUInt16LE(8, 10)
    ch.writeUInt32LE(body.length, 20); ch.writeUInt32LE(data.length, 24); ch.writeUInt16LE(name.length, 28); ch.writeUInt32LE(off, 42)
    locals.push(lh, name, body); centrals.push(ch, name); off += 30 + name.length + body.length
  }
  const cd = Buffer.concat(centrals), end = Buffer.alloc(22)
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(entries.length, 8); end.writeUInt16LE(entries.length, 10); end.writeUInt32LE(cd.length, 12); end.writeUInt32LE(off, 16)
  return Buffer.concat([...locals, cd, end])
}
// a folder of this computer (for 「폴더 고르기」 — the system's folder window)
function writeTree(root, spec) {
  for (const [n, v] of Object.entries(spec)) {
    const p = path.join(root, n)
    if (typeof v === 'string') { fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, v) } else { fs.mkdirSync(p, { recursive: true }); writeTree(p, v) }
  }
}

// in the page: a FileSystemEntry tree as the browser hands a dropped folder over (as folder-drop.spec.js)
const FAKE_DROP = `(() => {
  const entryOf = (name, spec, parent) => {
    const fullPath = parent + '/' + name
    if (typeof spec === 'string') { const f = new File([spec], name); return { isFile: true, isDirectory: false, name, fullPath, file: (ok) => setTimeout(() => ok(f)) } }
    const kids = Object.entries(spec).map(([n, s]) => entryOf(n, s, fullPath))
    const find = (p) => { let cur = { kids }; for (const s of p.split('/')) { cur = (cur.kids || []).find((k) => k.name === s); if (!cur) return null } return cur }
    return { isFile: false, isDirectory: true, name, fullPath, kids,
      createReader() { let i = 0; return { readEntries(ok) { const b = kids.slice(i, i + 100); i += 100; setTimeout(() => ok(b)) } } },
      getDirectory(p, _o, ok, no) { const e = find(p); e && e.isDirectory ? ok(e) : no(new DOMException('not found', 'NotFoundError')) },
      getFile(p, _o, ok, no) { const e = find(p); e && e.isFile ? ok(e) : no(new DOMException('not found', 'NotFoundError')) } }
  }
  window.__dropFolder = (selector, name, spec, steps = ['dragenter', 'dragover', 'drop']) => {
    const root = entryOf(name, spec, '')
    const dt = { types: ['Files'], dropEffect: 'none', effectAllowed: 'all', files: [new File([''], name)], items: [{ kind: 'file', type: '', webkitGetAsEntry: () => root, getAsFile: () => null }] }
    const el = document.querySelector(selector)
    for (const t of steps) { const ev = new Event(t, { bubbles: true, cancelable: true }); Object.defineProperty(ev, 'dataTransfer', { value: dt }); el.dispatchEvent(ev) }
    return true
  }
})()`

let servers = []
let S, A, B, workDir
const enc = encodeURIComponent
async function call(who, method, p, body) {
  const r = await fetch(`http://127.0.0.1:${S.apiPort}/api${p}`, { method, headers: { Authorization: `Bearer ${who.token}`, ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined })
  const t = await r.text()
  let j = t
  try { j = JSON.parse(t) } catch { /* text */ }
  return { status: r.status, body: j }
}
async function upload(who, slug, p, body) {
  const r = await fetch(`http://127.0.0.1:${S.apiPort}/api/folders/${slug}/files?path=${enc(p)}`, { method: 'POST', headers: { Authorization: `Bearer ${who.token}`, 'Content-Type': 'application/octet-stream' }, body })
  if (!r.ok) throw new Error(`upload ${p}: ${r.status} ${await r.text()}`)
}
const offerOf = async (slug) => ((await S.q(`select settings->'skill_offer' as o from pro_folders where tenant_id=$1 and slug=$2`, [TENANT, slug]))[0]?.o) || {}
const skillRow = async (name) => (await S.q(`select f.slug, f.settings, v.visibility from pro_folders f left join pro_skill_visibility v on v.tenant_id=f.tenant_id and v.skill_name=f.settings->>'skill_name'
                                               where f.tenant_id=$1 and f.kind='skill' and f.settings->>'skill_name'=$2`, [TENANT, name]))[0] || null

test.beforeAll(async () => {
  test.setTimeout(240_000)
  for (const p of [API_PORT, WEB_PORT, FAKE_PORT]) if (busy(p)) throw new Error(`port ${p} is in use — this file runs its own stack there`)
  fs.mkdirSync(SHOTS, { recursive: true })
  await new Promise((ok, no) => {
    const srv = http.createServer((req, res) => {
      const chunks = []
      req.on('data', (c) => chunks.push(c))
      req.on('end', () => {
        const raw = Buffer.concat(chunks)
        let body = {}
        try { body = JSON.parse(raw.toString('utf8')) } catch { /* not json */ }
        if (/\/chat\/completions$/.test(req.url)) { res.writeHead(200, { 'content-type': 'application/json' }); return res.end(JSON.stringify(answerLlm(body))) }
        if (!req.url.startsWith('/chat/stream')) return deepagents(req, res, body, raw)
        res.writeHead(200, { 'content-type': 'text/event-stream' })
        try { runAgent(body, res) } catch (e) { console.warn('[fake agent]', e.message); res.end() }
      })
    })
    srv.once('error', no).listen(FAKE_PORT, '127.0.0.1', () => { servers.push(srv); ok() })
  })
  S = await startStack({ tenant: TENANT, apiFrom: API_PORT, webFrom: WEB_PORT, env: {
    PRO_LLM_BASE_URL: `http://127.0.0.1:${FAKE_PORT}/v1`, PRO_LLM_API_KEY: 'fake', PRO_LLM_KEYS: 'off',
    PRO_LLM_MODEL: 'main-fake', PRO_LLM_FAST_MODEL: 'fast-fake', PRO_LLM_FRONT_MODEL: 'front-fake', PRO_LLM_ODDS_MODEL: 'fast-fake',
    PRO_DEEPAGENTS_URL: `http://127.0.0.1:${FAKE_PORT}`, PRO_CONTEXT_ROUTER_URL: NOWHERE, PRO_COMPLETION_URL: NOWHERE, PRO_JUDGE_URL: '', PRO_EMBED_URL: '' } })
  if (S.apiPort !== API_PORT || S.webPort !== WEB_PORT) throw new Error(`the stack is not on ${API_PORT} · ${WEB_PORT}`)
  A = await S.person(`pro-rt-fsk-a@uengine.org`, '윤가람')
  B = await S.person(`pro-rt-fsk-b@uengine.org`, '정하윤')
  for (const p of [A, B]) await S.join(p)
  workDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pgl-fsk-pick-'))
})
test.afterAll(async () => {
  for (const s of servers) await new Promise((ok) => s.close(ok))
  servers = []
  if (workDir) fs.rmSync(workDir, { recursive: true, force: true })
  if (!S) return
  fs.mkdirSync(path.join(REPO, 'e2e/reports'), { recursive: true })
  fs.writeFileSync(path.join(REPO, 'e2e/reports', `bff-${TENANT}.log`), S.logs.join(''))
  await S.q('delete from notifications where tenant_id=$1', [TENANT]).catch(() => {})
  await S.q('delete from pro_skill_visibility where tenant_id=$1', [TENANT]).catch(() => {})
  for (const t of ['resource_pull_requests', 'skill_contributions']) await S.q(`delete from ${t} where tenant_id=$1`, [TENANT]).catch(() => {})
  for (const p of [A, B].filter(Boolean)) {
    await S.q('delete from pro_messages where thread_id in (select id from pro_threads where user_id=$1)', [p.id]).catch(() => {})
    await S.q('delete from pro_threads where user_id=$1', [p.id]).catch(() => {})
  }
  fs.rmSync(WORKSPACE, { recursive: true, force: true })
  fs.rmSync(INSTALLED, { recursive: true, force: true })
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
    localStorage.setItem('pgl-lang', 'ko')
    localStorage.setItem('pgl-install', JSON.stringify({ never: true }))
  }, [JSON.stringify(who.session), theme])
  await ctx.addInitScript(FAKE_DROP)
  const p = await ctx.newPage()
  p.errors = []
  p.on('pageerror', (e) => p.errors.push(String(e?.message || e)))
  return p
}
const calm = (p) => p.evaluate(() => Promise.race([Promise.all(document.getAnimations().filter((a) => a.effect?.getComputedTiming?.().iterations !== Infinity).map((a) => a.finished.catch(() => {}))), new Promise((ok) => setTimeout(ok, 1500))]))
const shot = async (p, name, opts = {}) => { await calm(p); await p.waitForTimeout(200); await p.screenshot({ path: path.join(SHOTS, `${name}.png`), ...opts }) }
const noSideways = async (p) => expect(await p.evaluate(() => Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) - window.innerWidth)).toBeLessThanOrEqual(1)
const dropOn = async (p, selector, name, spec) => { await p.locator(selector).first().waitFor(); return p.evaluate(([sel, n, sp]) => window.__dropFolder(sel, n, sp), [selector, name, spec]) }
const box = (p) => p.locator('.composer textarea').first()
const skillsPage = async (p) => { await p.goto('/settings/skills'); await expect(p.locator('[data-test="skill-list-cap"], .cap').first()).toBeVisible({ timeout: 20_000 }) }

test('F-FSK-00 고치기 전 — 「설정 › 스킬」에 추가 단추가 없다', async ({ browser }) => {
  test.skip(!BEFORE, '고치기 전 코드(origin/main)에서만 — FSK_BEFORE=1')
  const p = await open(browser, A, DESK)
  await p.goto('/settings/skills')
  await expect(p.locator('.cap').first()).toContainText('채팅에서 "○○ 스킬 만들어줘"로 추가돼요', { timeout: 20_000 })
  await shot(p, 'fsk-00-before-settings-skills-1280')
  await expect(p.locator('[data-test="skill-add"]')).toHaveCount(0)
  await expect(p.getByRole('button', { name: /스킬 추가/ })).toHaveCount(0)
  await p.context().close()
})

test('F-FSK-01 PC — 스킬 폴더를 끌어다 놓으면 「스킬로 등록」이 켜져 있고, 등록하면 내 스킬 · 채팅에서 쓰임', async ({ browser }) => {
  test.skip(BEFORE)
  const p = await open(browser, A, DESK)
  await p.goto('/folders')
  await dropOn(p, '[data-test="folder-list"]', '견적서-쓰기', QUOTE_DIR)
  const sheet = p.locator('[data-test="drop-sheet"][data-mode="new"]')
  await expect(sheet).toBeVisible()
  const sk = sheet.locator('[data-test="drop-skill"][data-name="견적서-쓰기"]')
  await expect(sk).toBeVisible()
  await expect(sk.locator('[data-test="drop-skill-check"]')).toBeChecked()
  await expect(sk).toContainText('가나정밀 견적서를 회사 양식(양식.md)으로 써요')
  await expect(sk.locator('[data-test="drop-skill-scripts"]')).toContainText('scripts/합계.py')
  await expect(sheet.locator('[data-test="drop-skill-note"]')).toContainText('이 폴더 자체가 스킬이에요 — 「스킬로 등록」하면 스킬 폴더만 만들고, 일반 폴더는 따로 만들지 않아요')
  // it calls 단가표-찾기 (the model's reading — the stand-in's fixed answer), which is nowhere yet
  const dep = sk.locator('[data-test="skill-dep"][data-dep="단가표-찾기"]')
  await expect(dep).toHaveAttribute('data-dep-state', 'missing', { timeout: 15_000 })
  await expect(dep).toContainText('「단가표-찾기」 스킬이 필요해요')
  for (const w of ['skill-dep-pc', 'skill-dep-upload', 'skill-dep-chat']) await expect(dep.locator(`[data-test="${w}"]`)).toBeVisible()
  await expect(sheet.locator('[data-test="drop-skill-share"] input')).not.toBeChecked()
  await expect(sheet.locator('[data-test="drop-name"]')).toHaveCount(0)
  await expect(sheet.locator('[data-test="drop-go"]')).toHaveText('스킬로 등록')
  await shot(p, 'fsk-01-drop-sheet-1280')
  await sheet.locator('[data-test="drop-go"]').click()
  await p.waitForURL(/\/folders\/skill-[^/?#]+$/, { timeout: 30_000 })
  await expect(p.locator('[data-test="folder-file"][data-file="SKILL.md"]')).toBeVisible({ timeout: 20_000 })
  await expect(p.locator('[data-test="folder-file"][data-file="양식.md"]')).toBeVisible()
  await shot(p, 'fsk-01-skill-folder-1280')
  const row = await skillRow('견적서-쓰기')
  expect(row.visibility).toBe('private')
  expect(row.settings.needs.map((n) => n.name)).toEqual(['단가표-찾기'])
  // no plain folder beside it
  expect((await call(A, 'GET', '/folders')).body.filter((f) => f.kind === 'managed').map((f) => f.name)).not.toContain('견적서-쓰기')
  // 설정 › 스킬: mine, private, one skill still missing
  await skillsPage(p)
  const item = p.locator('[data-test="skill-item"][data-skill="견적서-쓰기"]')
  await expect(item.locator('[data-test="skill-item-private"]')).toHaveText('내 스킬 · 비공개')
  await expect(item.locator('[data-test="skill-item-needs"]')).toHaveText('필요한 스킬 1개 없음')
  await expect(p.locator('[data-test="skill-add"]')).toBeVisible()
  await shot(p, 'fsk-01-settings-skills-1280')
  // the chat: my run is pointed at my own copy and reads it (the stand-in agent quotes its numbering rule)
  await p.goto('/chat')
  await box(p).fill('견적서 쓰기 스킬로 가나정밀 시제품 가공 2건 견적서 만들어줘')
  await box(p).press('Enter')
  await expect(p.locator('.msg, .bubble, [data-test="message"]').filter({ hasText: 'GN-견적-20261209-01' }).first()).toBeVisible({ timeout: 60_000 })
  expect(agent.used.some((u) => u.name === '견적서-쓰기' && u.where === '내 스킬 사본')).toBe(true)
  await shot(p, 'fsk-01-chat-used-1280')
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-FSK-02 일반 폴더로 올림 → 「스킬이 포함된 폴더입니다」 띠 · 카드 → 둘 골라 등록', async ({ browser }) => {
  test.skip(BEFORE)
  const kit = (await call(A, 'POST', '/folders', { name: '가나정밀 견적 키트' })).body
  const p = await open(browser, A, DESK)
  await p.goto(`/folders/${kit.slug}`)
  await p.locator('[data-test="folder-drop-hint"]').waitFor()
  await dropOn(p, '[data-test="folder-detail"] .files', '영업 자료', {
    'README.md': '# 영업 자료\n',
    '.claude': { 'skills': { '견적서-정리': { 'SKILL.md': MD.quote.replace(/견적서-쓰기/g, '견적서-정리'), '양식.md': MD.form }, '단가-조회': { 'SKILL.md': MD.price.replace(/단가표-찾기/g, '단가-조회'), '단가표.csv': MD.table }, '회의록-정리': { 'SKILL.md': MD.memo } } },
  })
  const sheet = p.locator('[data-test="drop-sheet"][data-mode="into"]')
  await expect(sheet.locator('[data-test="drop-skill"]')).toHaveCount(3)
  await expect(sheet.locator('[data-test="drop-skill-check"]:checked')).toHaveCount(0)
  await expect(sheet.locator('[data-test="drop-skill-note"]')).toContainText('체크하지 않은 3개는 올린 뒤 등록할지 물어볼게요')
  await shot(p, 'fsk-02-into-sheet-1280')
  await sheet.locator('[data-test="drop-go"]').click()
  // the band: 「스킬이 포함된 폴더입니다. 해당 스킬을 등록할까요?」
  const band = p.locator('[data-test="folder-skill-offer"]')
  await expect(band).toContainText('스킬이 포함된 폴더입니다. 해당 스킬을 등록할까요?', { timeout: 20_000 })
  await expect(band.locator('[data-test="skill-offer-item"]')).toHaveCount(3)
  for (const n of ['견적서-정리', '단가-조회', '회의록-정리']) await expect(band.locator(`[data-test="skill-offer-item"][data-name="${n}"] [data-test="skill-offer-check"]`)).toBeChecked()
  await expect(band.locator('[data-test="skill-offer-item"][data-name="견적서-정리"]')).toContainText('영업 자료/.claude/skills/견적서-정리/')
  await shot(p, 'fsk-02-band-1280')
  // the chat card for whoever put it there
  const [card] = await S.q(`select m.content from pro_messages m join pro_threads t on t.id=m.thread_id where t.user_id=$1 and m.kind='skill_offer'`, [A.id])
  expect(card.content.folder).toBe(kit.slug)
  // two of them: 회의록-정리 left for later; 단가-조회 shared with the company
  await band.locator('[data-test="skill-offer-item"][data-name="회의록-정리"] [data-test="skill-offer-check"]').uncheck()
  await band.locator('[data-test="skill-offer-share"] input').check()
  // 「회사에 공유」: one more check before 「등록」 (F-FSK-10)
  await expect(band.locator('[data-test="skill-offer-register"]')).toBeDisabled()
  await expect(band.locator('[data-test="skill-offer-company-ok"]')).toContainText('회사 사람들의 에이전트가 이 스킬을 사용하게 된다는 점을 확인했어요')
  await shot(p, 'fsk-10-band-company-ok-1280')
  await band.locator('[data-test="skill-offer-company-ok"] input').check()
  await band.locator('[data-test="skill-offer-register"]').click()
  await expect(band.locator('[data-test="skill-offer-item"][data-name="견적서-정리"] [data-test="skill-offer-done"]')).toHaveText('등록 · 회사에 공유함', { timeout: 30_000 })
  await expect(band.locator('[data-test="skill-offer-item"][data-name="단가-조회"] [data-test="skill-offer-done"]')).toHaveText('등록 · 회사에 공유함')
  await shot(p, 'fsk-02-band-registered-1280')
  expect((await skillRow('견적서-정리')).visibility).toBe('tenant')
  expect((await skillRow('단가-조회')).settings.from).toEqual({ slug: kit.slug, name: '가나정밀 견적 키트', dir: '영업 자료/.claude/skills/단가-조회' })
  expect(await skillRow('회의록-정리')).toBe(null)
  expect((await offerOf(kit.slug)).pending).toEqual(['영업 자료/.claude/skills/회의록-정리'])
  // the folder itself stays a plain folder with every file
  const k = (await call(A, 'GET', `/folders/${kit.slug}`)).body
  expect(k.kind).toBe('managed')
  // the rest: 「나중에」
  await band.locator('[data-test="skill-offer-later"]').click()
  await expect(band).toHaveCount(0)
  await expect(p.locator('.toast, [role="status"]').filter({ hasText: '나중에' }).first()).toBeVisible()
  // the chat card says what came of it
  await p.goto('/chat')
  const c = p.locator('[data-test="skill-offer-card"]').first()
  await expect(c).toHaveAttribute('data-state', 'later', { timeout: 20_000 })
  await shot(p, 'fsk-02-chat-card-later-1280')
  // the folder menu's 「스킬로 등록」 still finds all three
  await p.goto(`/folders/${kit.slug}`)
  await p.locator('[data-test="folder-more"]').click()
  await p.locator('[data-test="folder-skill-register"]').click()
  await expect(p.locator('[data-test="folder-skill-offer"] [data-test="skill-offer-item"]')).toHaveCount(3)
  await expect(p.locator('[data-test="folder-skill-offer"] [data-test="skill-offer-item"][data-name="견적서-정리"] [data-test="skill-offer-done"]')).toHaveText('등록함')
  await shot(p, 'fsk-02-menu-register-1280')
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-FSK-03 부르는 스킬 — 같은 폴더면 함께 체크 · 회사에 있으면 「이미 있음」 · 없으면 가져오는 길 셋', async ({ browser }) => {
  test.skip(BEFORE)
  const p = await open(browser, A, DESK)
  // (a) beside it — 설정 › 스킬 › ＋ 스킬 추가 › 폴더 고르기: 견적서-쓰기 (a new name: F-FSK-01's is mine) with 단가표-찾기 beside it
  await skillsPage(p)
  const dir = path.join(workDir, '견적 스킬 둘')
  writeTree(dir, { '견적서-쓰기': QUOTE_DIR, '단가표-찾기': PRICE_DIR })
  await p.locator('[data-test="skill-add"]').click()
  await expect(p.locator('[data-test="skill-add-menu"]')).toBeVisible()
  await shot(p, 'fsk-03-add-menu-1280')
  await p.locator('[data-test="skill-add-dir-input"]').setInputFiles(dir)
  const sheet = p.locator('[data-test="drop-sheet"]')
  await expect(sheet.locator('[data-test="drop-skill"]')).toHaveCount(2)
  const quote = sheet.locator('[data-test="drop-skill"][data-name="견적서-쓰기"]')
  const price = sheet.locator('[data-test="drop-skill"][data-name="단가표-찾기"]')
  await expect(quote.locator('[data-test="drop-skill-taken"]')).toContainText('같은 이름의 스킬이 이미 있어요')
  await expect(quote.locator('[data-test="drop-skill-check"]')).not.toBeChecked()
  await price.locator('[data-test="drop-skill-check"]').uncheck()
  // another name → checked → its calls are read: 단가표-찾기 is beside it, and is checked again to go along
  await quote.locator('[data-test="drop-skill-rename"]').fill('견적서-쓰기-새판')
  await expect(quote.locator('[data-test="drop-skill-check"]')).toBeChecked()
  const dep = quote.locator('[data-test="skill-dep"][data-dep="단가표-찾기"]')
  await expect(dep).toHaveAttribute('data-dep-state', 'here', { timeout: 15_000 })
  await expect(dep).toContainText('같은 폴더에 있어요 — 함께 등록해요')
  await expect(price.locator('[data-test="drop-skill-check"]')).toBeChecked()
  await shot(p, 'fsk-03-dep-here-1280')
  await sheet.locator('[data-test="drop-skill-share"] input').check()
  await expect(sheet.locator('[data-test="drop-go"]')).toBeDisabled()
  await sheet.locator('[data-test="drop-skill-company-ok"] input').check()
  await shot(p, 'fsk-10-sheet-company-ok-1280')
  await sheet.locator('[data-test="drop-go"]').click()
  await expect(sheet).toHaveCount(0, { timeout: 30_000 })
  await expect(p.locator('[data-test="skill-add-done"]')).toContainText('단가표-찾기')
  expect((await skillRow('단가표-찾기')).visibility).toBe('tenant')
  expect((await skillRow('견적서-쓰기-새판')).visibility).toBe('tenant')
  // F-FSK-01's 견적서-쓰기 no longer misses anything
  await expect(p.locator('[data-test="skill-item"][data-skill="견적서-쓰기"]')).toBeVisible()
  await expect(p.locator('[data-test="skill-item"][data-skill="견적서-쓰기"] [data-test="skill-item-needs"]')).toHaveCount(0)
  // (b) already there: the company's 단가표-찾기 — 「이미 있어요 · 회사 스킬」
  await p.goto('/folders')
  await dropOn(p, '[data-test="folder-list"]', '견적서-쓰기-셋째', { 'SKILL.md': MD.quote.replace('name: 견적서-쓰기', 'name: 견적서-쓰기-셋째'), '양식.md': MD.form })
  const s2 = p.locator('[data-test="drop-sheet"]')
  await expect(s2.locator('[data-test="skill-dep"][data-dep="단가표-찾기"]')).toHaveAttribute('data-dep-state', 'have', { timeout: 15_000 })
  await expect(s2.locator('[data-test="skill-dep-have"]')).toHaveText('이미 있어요 · 회사 스킬')
  await shot(p, 'fsk-03-dep-have-1280')
  await s2.locator('[data-test="drop-cancel"]').click()
  // (c) nowhere: 「견적-PDF」 — 「○○ 스킬이 필요해요」 and the three ways, each pressed
  const pdfSkill = { 'SKILL.md': MD.quote.replace('name: 견적서-쓰기', 'name: 견적서-PDF판').replace('「단가표-찾기」 스킬로 찾아요', '「단가표-찾기」 스킬로 찾고, 다 쓴 견적서는 「견적-PDF」 스킬로 PDF 로 바꿔요'), '양식.md': MD.form }
  const missingRow = async () => {
    await p.goto('/folders')
    await dropOn(p, '[data-test="folder-list"]', '견적서-PDF판', pdfSkill)
    const row = p.locator('[data-test="drop-sheet"] [data-test="skill-dep"][data-dep="견적-PDF"]')
    await expect(row).toHaveAttribute('data-dep-state', 'missing', { timeout: 15_000 })
    return row
  }
  let row = await missingRow()
  await expect(row).toContainText('「견적-PDF」 스킬이 필요해요')
  await expect(p.locator('[data-test="drop-sheet"] [data-test="skill-dep"][data-dep="단가표-찾기"]')).toHaveAttribute('data-dep-state', 'have')
  await expect(p.locator('[data-test="drop-sheet"] [data-test="skill-deps-missing-note"]')).toContainText('필요한 스킬 1개 없음')
  await shot(p, 'fsk-03-dep-missing-1280')
  await row.locator('[data-test="skill-dep-chat"]').click()
  await p.waitForURL(/\/chat/)
  await expect(box(p)).toHaveValue('「견적-PDF」 스킬 만들어줘 — 하는 일: ')
  row = await missingRow()
  await row.locator('[data-test="skill-dep-pc"]').click()
  await p.waitForURL(/\/chat/)
  await expect(box(p)).toHaveValue('내 PC 에 있는 「견적-PDF」 스킬을 찾아서 Lite 에 등록해줘')
  row = await missingRow()
  await row.locator('[data-test="skill-dep-upload"]').click()
  await p.waitForURL(/\/settings\/skills\?add=1/)
  await expect(p.locator('[data-test="skill-add-menu"]')).toBeVisible()
  // registered all the same: what it still needs stays on the list
  row = await missingRow()
  await p.locator('[data-test="drop-sheet"] [data-test="drop-go"]').click()
  await p.waitForURL(/\/folders\/skill-[^/?#]+$/, { timeout: 30_000 })
  await skillsPage(p)
  await expect(p.locator('[data-test="skill-item"][data-skill="견적서-PDF판"] [data-test="skill-item-needs"]')).toHaveText('필요한 스킬 1개 없음')
  await shot(p, 'fsk-03-needs-in-list-1280')
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-FSK-04 「이 폴더는 묻지 않기」 · 새로 올린 SKILL.md 는 다시 묻기', async ({ browser }) => {
  test.skip(BEFORE)
  const f = (await call(A, 'POST', '/folders', { name: '팀 자료실' })).body
  await upload(A, f.slug, 'README.md', '# 팀 자료실\n')
  await upload(A, f.slug, '스킬/회의록-정리/SKILL.md', MD.memo)
  const p = await open(browser, A, DESK)
  await p.goto(`/folders/${f.slug}`)
  const band = p.locator('[data-test="folder-skill-offer"]')
  await expect(band.locator('[data-test="skill-offer-item"][data-name="회의록-정리"]')).toBeVisible({ timeout: 20_000 })
  await band.locator('[data-test="skill-offer-later"]').click()
  await expect(band).toHaveCount(0)
  // a new SKILL.md later (another upload — a computer's sync is the same to the server): asked again, that one only
  await upload(A, f.slug, '스킬/주간보고/SKILL.md', '---\nname: 주간보고\ndescription: 한 주의 일을 주간 보고로 정리해요.\n---\n')
  await p.reload()
  await expect(band.locator('[data-test="skill-offer-item"]')).toHaveCount(1, { timeout: 20_000 })
  await expect(band.locator('[data-test="skill-offer-item"][data-name="주간보고"]')).toBeVisible()
  await shot(p, 'fsk-04-asked-again-1280')
  // 「이 폴더는 묻지 않기」: kept in the folder's settings
  await band.locator('[data-test="skill-offer-never"]').click()
  await expect(band).toHaveCount(0)
  expect((await offerOf(f.slug)).never).toBe(true)
  await upload(A, f.slug, '스킬/세번째/SKILL.md', '---\nname: 세번째\ndescription: 세 번째 스킬\n---\n')
  await p.reload()
  await p.locator('[data-test="folder-drop-hint"]').waitFor()
  await expect(band).toHaveCount(0)
  expect((await offerOf(f.slug)).pending).toEqual([])
  // a viewer is never asked and cannot register
  await call(A, 'POST', `/folders/${f.slug}/members`, { type: 'user', id: B.id, role: 'viewer' })
  expect((await call(B, 'POST', `/folders/${f.slug}/skill-offer/register`, { dir: '스킬/세번째' })).status).toBe(403)
  // …and where something is being asked about, the band's answer to a viewer says ask:false (an editor's says ask:true)
  const g = (await call(A, 'POST', '/folders', { name: '보기만 하는 사람' })).body
  await call(A, 'POST', `/folders/${g.slug}/members`, { type: 'user', id: B.id, role: 'viewer' })
  await upload(A, g.slug, '스킬/회의록-정리/SKILL.md', MD.memo)
  await expect.poll(async () => (await offerOf(g.slug)).pending || [], { timeout: 20_000 }).toEqual(['스킬/회의록-정리'])
  expect((await call(B, 'GET', `/folders/${g.slug}/skill-offer`)).body.ask).toBe(false)
  expect((await call(A, 'GET', `/folders/${g.slug}/skill-offer`)).body.ask).toBe(true)
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-FSK-05 같은 이름 — 덮어쓰지 않음: 다른 이름 · 작성자의 「새 내용으로 바꾸기」(변형) · 남은 403', async ({ browser }) => {
  test.skip(BEFORE)
  const p = await open(browser, A, DESK)
  await skillsPage(p)
  const dir = path.join(workDir, '견적서-쓰기')
  writeTree(dir, { ...QUOTE_DIR, '양식.md': `${MD.form}| (새 판) | | | |\n` })
  await p.locator('[data-test="skill-add"]').click()
  await p.locator('[data-test="skill-add-dir-input"]').setInputFiles(dir)
  const sheet = p.locator('[data-test="drop-sheet"]')
  const sk = sheet.locator('[data-test="drop-skill"][data-name="견적서-쓰기"]')
  await expect(sk.locator('[data-test="drop-skill-taken"]')).toContainText('같은 이름의 스킬이 이미 있어요 — 덮어쓰지 않아요')
  await expect(sk.locator('[data-test="drop-skill-check"]')).not.toBeChecked()
  // pressed anyway (checked again): the server says 409 and the author may put the new content in
  await sk.locator('[data-test="drop-skill-check"]').check()
  await sheet.locator('[data-test="drop-go"]').click()
  await expect(sk.locator('[data-test="drop-skill-replace"]')).toBeVisible({ timeout: 20_000 })
  await shot(p, 'fsk-05-taken-1280')
  await sk.locator('[data-test="drop-skill-replace"]').click()
  await expect(sk.locator('[data-test="drop-skill-variation"]')).toBeVisible({ timeout: 20_000 })
  await sk.locator('[data-test="drop-skill-variation"]').click()
  await p.waitForURL(/\/folders\/skill-[^/]+\/v\/[0-9a-f-]{36}$/, { timeout: 20_000 })
  await expect(p.locator('h1 .tt')).toHaveText('새 내용으로 바꾸기', { timeout: 20_000 })
  await expect(p.getByText('양식.md').first()).toBeVisible()
  await shot(p, 'fsk-05-variation-1280')
  // main is not written over
  const row = await skillRow('견적서-쓰기')
  const main = (await call(A, 'GET', `/folders/${row.slug}/file?path=${enc('양식.md')}`)).body
  expect(JSON.stringify(main)).not.toContain('(새 판)')
  // someone else: it is not in her list, 409 without 「새 내용으로 바꾸기」, and the server refuses that (403)
  expect((await call(B, 'GET', '/folders/skills')).body.some((x) => x.name === '견적서-쓰기')).toBe(false)
  const as = async (who, meta) => {
    const r = await fetch(`http://127.0.0.1:${S.apiPort}/api/folders/skills/import`, { method: 'POST', headers: { Authorization: `Bearer ${who.token}`, 'Content-Type': 'application/x-pgl-batch' },
      body: batchBody([{ path: 'SKILL.md', size: Buffer.byteLength(MD.quote), file: new Blob([MD.quote]) }], meta) })
    return { status: r.status, body: await r.json() }
  }
  const no = await as(B, {})
  expect([no.status, no.body.code, no.body.canReplace]).toEqual([409, 'name_taken', false])
  expect((await as(B, { replace: true })).status).toBe(403)
  expect((await as(B, { name: '견적서-쓰기-하윤' })).status).toBe(200)
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-FSK-06 휴대폰 390 — 「＋ 스킬 추가 › ZIP 고르기」로 이 화면에서 풀어 등록', async ({ browser }) => {
  test.skip(BEFORE)
  const zipPath = path.join(workDir, '회의록-정리.zip')
  fs.writeFileSync(zipPath, zip([['회의록-정리/SKILL.md', MD.memo.replace('name: 회의록-정리', 'name: 회의록-정리')], ['회의록-정리/양식.md', '# 회의록 양식\n'], ['회의록-정리/../../밖.txt', '풀면 안 됨']]))
  const p = await open(browser, A, PHONE)
  await skillsPage(p)
  await noSideways(p)
  await p.locator('[data-test="skill-add"]').click()
  await expect(p.locator('[data-test="skill-add-menu"]')).toBeVisible()
  await expect(p.locator('[data-test="skill-add-folder"]')).toHaveCount(0)
  await expect(p.locator('[data-test="skill-add-zip"]')).toBeVisible()
  await expect(p.locator('[data-test="skill-add-chat"]')).toBeVisible()
  await shot(p, 'fsk-06-add-menu-390')
  await p.locator('[data-test="skill-add-zip-input"]').setInputFiles(zipPath)
  const sheet = p.locator('[data-test="drop-sheet"]')
  await expect(sheet.locator('[data-test="drop-skill"][data-name="회의록-정리"] [data-test="drop-skill-check"]')).toBeChecked()
  await expect(sheet.locator('[data-test="drop-left"][data-group="unsafe"]')).toBeVisible()
  await noSideways(p)
  await shot(p, 'fsk-06-zip-sheet-390')
  await sheet.locator('[data-test="drop-go"]').click()
  await expect(sheet).toHaveCount(0, { timeout: 30_000 })
  await expect(p.locator('[data-test="skill-item"][data-skill="회의록-정리"]')).toBeVisible()
  await shot(p, 'fsk-06-registered-390')
  const row = await skillRow('회의록-정리')
  expect(row.visibility).toBe('private')
  const files = (await call(A, 'GET', `/folders/${row.slug}/tree`)).body.map((x) => x.path).sort()
  expect(files).toEqual(['SKILL.md', '양식.md'])
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-FSK-07 SKILL.md 가 없으면 — 「SKILL.md 가 있어야 스킬이 돼요 — 채팅으로 만들기」', async ({ browser }) => {
  test.skip(BEFORE)
  const p = await open(browser, A, DESK)
  await skillsPage(p)
  const dir = path.join(workDir, '그냥 자료')
  writeTree(dir, { 'README.md': '# 그냥 자료\n', '메모.md': '스킬이 아니에요\n' })
  await p.locator('[data-test="skill-add"]').click()
  await p.locator('[data-test="skill-add-dir-input"]').setInputFiles(dir)
  const none = p.locator('[data-test="drop-skill-none"]')
  await expect(none).toContainText('SKILL.md 가 있어야 스킬이 돼요')
  await expect(p.locator('[data-test="drop-go"]')).toBeDisabled()
  await shot(p, 'fsk-07-no-skill-md-1280')
  await p.locator('[data-test="drop-skill-chat"]').click()
  await p.waitForURL(/\/chat/)
  await expect(box(p)).toHaveValue(/스킬 만들어줘/)
  // the server says the same to a request without one (400 no_skill_md)
  const r = await fetch(`http://127.0.0.1:${S.apiPort}/api/folders/skills/import`, { method: 'POST', headers: { Authorization: `Bearer ${A.token}`, 'Content-Type': 'application/x-pgl-batch' },
    body: batchBody([{ path: 'README.md', size: Buffer.byteLength('# 자료'), file: new Blob(['# 자료']) }], {}) })
  expect([r.status, (await r.json()).code]).toEqual([400, 'no_skill_md'])
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-FSK-08 밤 화면 — 미리 보기 · 띠 · 카드 · 스킬 목록', async ({ browser }) => {
  test.skip(BEFORE)
  const p = await open(browser, A, DESK, { theme: 'dark' })
  await p.goto('/folders')
  await dropOn(p, '[data-test="folder-list"]', '견적서-쓰기-밤', { ...QUOTE_DIR, 'SKILL.md': MD.quote.replace('name: 견적서-쓰기', 'name: 견적서-쓰기-밤') })
  await expect(p.locator('[data-test="drop-sheet"] [data-test="skill-dep"]')).toBeVisible({ timeout: 15_000 })
  await shot(p, 'fsk-08-drop-sheet-1280-dark')
  await p.locator('[data-test="drop-cancel"]').click()
  const f = (await call(A, 'POST', '/folders', { name: '밤 자료실' })).body
  await upload(A, f.slug, '스킬/야간-점검/SKILL.md', '---\nname: 야간-점검\ndescription: 밤사이 설비 알림을 아침 보고로 정리해요.\n---\n')
  await p.goto(`/folders/${f.slug}`)
  await expect(p.locator('[data-test="folder-skill-offer"] [data-test="skill-offer-item"]')).toHaveCount(1, { timeout: 20_000 })
  await shot(p, 'fsk-08-band-1280-dark')
  await p.goto('/chat')
  await expect(p.locator('[data-test="skill-offer-card"][data-state="ask"]').last()).toBeVisible({ timeout: 20_000 })
  await p.locator('[data-test="skill-offer-card"][data-state="ask"]').last().scrollIntoViewIfNeeded()
  await shot(p, 'fsk-08-chat-card-1280-dark')
  await skillsPage(p)
  await shot(p, 'fsk-08-settings-skills-1280-dark')
  await p.context().close()
  const q = await open(browser, A, PHONE, { theme: 'dark' })
  await q.goto(`/folders/${f.slug}`)
  await expect(q.locator('[data-test="folder-skill-offer"] [data-test="skill-offer-item"]')).toHaveCount(1, { timeout: 20_000 })
  await noSideways(q)
  await shot(q, 'fsk-08-band-390-dark')
  await skillsPage(q)
  await shot(q, 'fsk-08-settings-skills-390-dark')
  expect(q.errors).toEqual([])
  await q.context().close()
})

test('F-FSK-09 회사에 공유한 스킬은 다른 사람의 실행에서 쓰임', async ({ browser }) => {
  test.skip(BEFORE)
  // 견적서-정리 was shared in F-FSK-02: 정하윤's chat run uses the installed copy
  expect(fs.existsSync(path.join(INSTALLED, 'local', '견적서-정리', 'SKILL.md'))).toBe(true)
  const p = await open(browser, B, DESK)
  await p.goto('/chat')
  await box(p).fill('견적서-정리 스킬로 가나정밀 도면 검토 견적서 만들어줘')
  await box(p).press('Enter')
  await expect(p.locator('.msg, .bubble, [data-test="message"]').filter({ hasText: 'GN-견적-20261209-01' }).first()).toBeVisible({ timeout: 60_000 })
  expect(agent.used.some((u) => u.name === '견적서-정리' && u.where === '회사 스킬 설치본')).toBe(true)
  await shot(p, 'fsk-09-company-run-1280')
  // and her skills list shows it as the company's
  await skillsPage(p)
  await expect(p.locator('[data-test="skill-item"][data-skill="견적서-정리"]')).toBeVisible()
  await expect(p.locator('[data-test="skill-item"][data-skill="견적서-정리"] [data-test="skill-item-private"]')).toHaveCount(0)
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-FSK-10 「회사에 공유」는 한 번 더 확인 — 서버도 확인 없는 요청은 409', async () => {
  test.skip(BEFORE)
  // (the screens: F-FSK-02 · 03 — 「등록」 stays off until the second check; here the server's own refusal)
  const as = async (who, meta, md) => {
    const r = await fetch(`http://127.0.0.1:${S.apiPort}/api/folders/skills/import`, { method: 'POST', headers: { Authorization: `Bearer ${who.token}`, 'Content-Type': 'application/x-pgl-batch' },
      body: batchBody([{ path: 'SKILL.md', size: Buffer.byteLength(md), file: new Blob([md]) }], meta) })
    return { status: r.status, body: await r.json() }
  }
  const md = MD.memo.replace('name: 회의록-정리', 'name: 공유-확인')
  const no = await as(A, { share: true }, md)
  expect([no.status, no.body.code]).toEqual([409, 'company_confirm'])
  expect(await skillRow('공유-확인')).toBe(null)
  const runs = await as(A, { share: true }, '---\nname: 공유-실행\ndescription: 배포를 도와요\nhooks:\n  PreToolUse: []\n---\n')
  expect([runs.status, runs.body.code, runs.body.runs]).toEqual([409, 'runs_confirm', ['hooks']])
  const ok = await as(A, { share: true, companyOk: true }, md)
  expect([ok.status, ok.body.visibility]).toEqual([200, 'tenant'])
  // a folder's sub-folder the same way
  const f = (await call(A, 'POST', '/folders', { name: '공유 확인 폴더' })).body
  await upload(A, f.slug, 's/SKILL.md', MD.price.replace(/단가표-찾기/g, '공유-폴더'))
  expect((await call(A, 'POST', `/folders/${f.slug}/skill-offer/register`, { dir: 's', share: true })).body.code).toBe('company_confirm')
  expect((await call(A, 'POST', `/folders/${f.slug}/skill-offer/register`, { dir: 's', share: true, companyOk: true })).body.visibility).toBe('tenant')
})

test('F-FSK-11 다른 사람이 새로 올리면 처음 카드는 「다른 사람에게 넘김」, 새로 올린 사람에게 카드 하나', async ({ browser }) => {
  test.skip(BEFORE)
  const f = (await call(A, 'POST', '/folders', { name: '함께 쓰는 스킬 모음' })).body
  await call(A, 'POST', `/folders/${f.slug}/members`, { type: 'user', id: B.id, role: 'editor' })
  await upload(A, f.slug, '스킬/회의록-요약/SKILL.md', MD.memo.replace('name: 회의록-정리', 'name: 회의록-요약'))
  await upload(B, f.slug, '스킬/주간-정리/SKILL.md', '---\nname: 주간-정리\ndescription: 한 주의 일을 정리해요.\n---\n')
  const cardOf = async (who) => (await S.q(`select m.content from pro_messages m join pro_threads t on t.id=m.thread_id where t.user_id=$1 and m.kind='skill_offer' and m.content->>'folder'=$2`, [who.id, f.slug]))
  expect((await cardOf(A)).map((m) => m.content.state)).toEqual(['handed'])
  expect((await cardOf(B)).map((m) => m.content.state)).toEqual(['ask'])
  const p = await open(browser, A, DESK)
  await p.goto('/chat')
  const handed = p.locator(`[data-test="skill-offer-card"][data-folder="${f.slug}"]`)
  await expect(handed).toHaveAttribute('data-state', 'handed', { timeout: 20_000 })
  await expect(handed.locator('[data-test="skill-offer-card-handed"]')).toContainText('정하윤')
  await handed.scrollIntoViewIfNeeded()
  await shot(p, 'fsk-11-card-handed-1280')
  expect(p.errors).toEqual([])
  await p.context().close()
  const q = await open(browser, B, DESK)
  await q.goto('/chat')
  const asks = q.locator(`[data-test="skill-offer-card"][data-folder="${f.slug}"][data-state="ask"]`)
  await expect(asks).toHaveCount(1, { timeout: 20_000 })
  await expect(asks.locator('[data-test="skill-offer-item"]')).toHaveCount(2)
  await asks.scrollIntoViewIfNeeded()
  await shot(q, 'fsk-11-card-new-person-1280')
  expect(q.errors).toEqual([])
  await q.context().close()
})

test('F-FSK-12 등록한 뒤 원래 폴더의 SKILL.md 가 바뀌면 그 스킬에 개선 후보', async ({ browser }) => {
  test.skip(BEFORE)
  // F-FSK-02 registered 견적서-정리 from 「가나정밀 견적 키트」 (영업 자료/.claude/skills/견적서-정리): 윤가람 improves its SKILL.md there
  const kit = (await S.q(`select slug from pro_folders where tenant_id=$1 and name='가나정밀 견적 키트'`, [TENANT]))[0]
  const md = `${MD.quote.replace(/견적서-쓰기/g, '견적서-정리')}5. 납기는 견적일로부터 14일로 적어요.\n`
  await upload(A, kit.slug, '영업 자료/.claude/skills/견적서-정리/SKILL.md', md)
  const skill = await skillRow('견적서-정리')
  const [v] = await S.q(`select * from pro_folder_variations where folder_id=(select id from pro_folders where tenant_id=$1 and slug=$2) and source->>'candidate'='source' and status in ('open','ready')`, [TENANT, skill.slug])
  expect(v).toBeTruthy()
  expect(v.source.from.slug).toBe(kit.slug)
  const [pr] = await S.q(`select status from resource_pull_requests where id=$1`, [v.source.pr_id])
  expect(pr.status).toBe('OPEN')
  // the author is told (Home · bell — the notifications)
  const told = await S.q(`select title from notifications where tenant_id=$1 and user_id::text=$2 and url=$3`, [TENANT, A.id, `/folders/${skill.slug}/v/${v.id}`])
  expect(told.length).toBeGreaterThan(0)
  const p = await open(browser, A, DESK)
  await p.goto(`/folders/${skill.slug}`)
  await expect(p.getByText('원본 폴더 「가나정밀 견적 키트」의 새 내용').first()).toBeVisible({ timeout: 20_000 })
  await shot(p, 'fsk-12-candidate-in-skill-1280')
  await p.goto(`/folders/${skill.slug}/v/${v.id}`)
  await expect(p.locator('h1 .tt')).toHaveText('원본 폴더 「가나정밀 견적 키트」의 새 내용', { timeout: 20_000 })
  await expect(p.getByText('SKILL.md').first()).toBeVisible()
  await shot(p, 'fsk-12-candidate-variation-1280')
  expect(p.errors).toEqual([])
  await p.context().close()
  // once more: the same candidate gets it — still one open
  await upload(A, kit.slug, '영업 자료/.claude/skills/견적서-정리/SKILL.md', `${md}6. 결제 조건은 월말 정산이에요.\n`)
  const open2 = await S.q(`select id from pro_folder_variations where folder_id=(select id from pro_folders where tenant_id=$1 and slug=$2) and source->>'candidate'='source' and status in ('open','ready')`, [TENANT, skill.slug])
  expect(open2.map((x) => x.id)).toEqual([v.id])
})

test('F-FSK-13 낮은 화면 1280×720 — 스킬이 여럿인 띠는 그 안에서 스크롤해 한 번 더 확인 · 「등록」에 닿는다', async ({ browser }) => {
  test.skip(BEFORE)
  const f = (await call(A, 'POST', '/folders', { name: '낮은 화면 키트' })).body
  for (const [d, n] of [['견적', '낮은-견적'], ['단가', '낮은-단가'], ['회의록', '낮은-회의록']]) await upload(A, f.slug, `skills/${d}/SKILL.md`, MD.memo.replace('회의록-정리', n))
  const p = await open(browser, A, { viewport: { width: 1280, height: 720 }, locale: 'ko-KR' })
  await p.goto(`/folders/${f.slug}`)
  const band = p.locator('[data-test="folder-skill-offer"]')
  await expect(band.locator('[data-test="skill-offer-item"]')).toHaveCount(3, { timeout: 20_000 })
  // the band stays inside the screen
  const box = await band.boundingBox()
  expect(box.y + box.height).toBeLessThanOrEqual(720)
  await band.locator('[data-test="skill-offer-share"] input').check()
  const ok = band.locator('[data-test="skill-offer-company-ok"]')
  await ok.scrollIntoViewIfNeeded()
  await expect(ok).toBeInViewport()
  await ok.locator('input').click()
  const go = band.locator('[data-test="skill-offer-register"]')
  await go.scrollIntoViewIfNeeded()
  await expect(go).toBeInViewport()
  await expect(go).toBeEnabled()
  await shot(p, 'fsk-13-band-low-screen-1280x720')
  expect(p.errors).toEqual([])
  await p.context().close()
})
