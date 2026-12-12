// 지식 · 스킬 · 업무 키트는 한 항목의 유형이다 (openspec/changes/knowledge-types — 스펙 knowledge-types, ADR design.md). 등록할 때 파일 구조로
// 유형을 정하고(화면 미리 보기 · 서버의 첫 내용이 같은 규칙), 사람은 미리 보기와 ⋯ › 「유형」에서 바꾼다. 「템플릿」이라고 부르던 것은 「업무 키트」다.
// 사용자(2026-12-10): 「세 가지 종류가 있는 거지 … 그 타입에 따라서 알아서 유형이 정해지는 거야」 · 「어차피 스킬이던 기존 폴더 ㅡ 지식이던 같은 방식으로
// 저장관리되는것리 아니었던가. 그냥 타입만 바뀌는 구조로 생각을 했다」.
//   F-KT-00 (고치기 전 코드, KT_BEFORE=1) 대역 GitHub 의 스킬 저장소를 「가져오기」 → 지식이 되고 「스킬이 포함된 지식입니다…」 띠가 다시 묻는다
//   F-KT-01 PC 1280: .claude 묶음 폴더를 지식 목록에 놓기 → 「업무 키트예요 — 에이전트 1 · 스킬 2」 · 「업무 키트」 선택 · 키트 안의 스킬은 체크 없음 →
//           올리면 「업무 키트」 띠와 「이 키트로 일 시작」, 묻는 띠 · 카드 없음, 「업무 키트」 탭에만
//   F-KT-02 스킬 폴더를 놓기 → 「스킬이에요 — 맨 위 SKILL.md(견적서-쓰기)」 · 「스킬로 등록」 · 이름 칸 없음 → 스킬 하나(내 스킬 · 비공개), 지식은 없음
//   F-KT-03 같은 키트 폴더 → 「스킬」은 고를 수 없음(「맨 위에 SKILL.md 가 있어야 스킬이 돼요」) → 「지식」으로 올리면 「지식」 탭, 하위 스킬 둘을 묻는 띠
//   F-KT-04 PC 1280 · 휴대폰 390(밝은 · 밤): GitHub 스킬 저장소를 「내용을 보고 정하기」 · 「GitHub 와 동기화」로 → 같은 항목이 스킬 「가나정밀-발표-템플릿」,
//           「스킬로 정했어요 — … · 공개 범위: 구성원 · GitHub 와 계속 맞춰요」, 동기화 띠 그대로, 「스킬」 탭에만, 다른 항목 · 묻는 띠 · 카드 없음
//   F-KT-05 실행 구성원 김서연: 키트 띠의 구성(에이전트 · 스킬 · 지침 · 참고 지식) → 「견적-검토」가 그 파일을 연다 → 「이 키트로 일 시작」 → 막대
//           「업무 키트 · 가나정밀 영업 키트 · 전용 작업 공간 · 바뀐 것 없음」, 휴대폰 390 · 밤 화면에서 띠가 넘치지 않음
//   F-KT-06 탭 「지식 · 스킬 · 업무 키트 · 휴지통」과 유형 표시 — PC 1280 · 영어 · 휴대폰 390(밝은 · 밤)
//   F-KT-07 정하윤의 이미 있는 지식 넷 → 「구조로 보면 업무 키트 1개 · 스킬 2개인 지식이 있어요 — 살펴보기」 → 하나씩 바꾸기 · 지식으로 두기, 편집자에게는 없음
//   F-KT-08 맨 위 SKILL.md 에 description 이 없으면 「스킬로 등록」 꺼짐 → 「지식」으로 올림 → 「이 지식은 스킬 구조예요 …」 띠가 까닭과 함께, 고친 뒤 스킬로
//   F-KT-09 「템플릿」 낱말이 화면에 남지 않는다: 키트 화면 · 작업 공간 막대 · 작업 공간 화면 · 「원본에 반영 요청」 시트 · 반영 요청 알림 · 채팅의 프로젝트
//           확인 카드 · 프로세스 레인 시트 · 시뮬레이션 — PC 1280 · 휴대폰 390 · 영어(「Work kit」 · 「Start work with this kit」)
//           (일을 시작해 반영 요청을 보내는 사람은 실행 구성원 김서연, 알림 · 채팅 카드 · 레인 시트를 보는 사람은 키트 소유자이자 관리자 정하윤이다 —
//           소유자 자신의 반영 요청에는 알림이 가지 않는다: server lib/folders/templates.js notifyOwners)
//   F-KT-10 정하윤의 지식 「가나정밀 견적 안내」(맨 위 SKILL.md)가 김서연의 대화에 붙어 있고 정하윤의 프로젝트가 그 지식에서 일한다 → 유형을 스킬로
//           바꾸기는 막히지 않고, 확인 창은 「이미 붙은 대화 · 프로젝트 … 그대로 이어지고 그대로 동작해요」 → 바뀐 뒤에도 김서연의 대화 칩과 프로젝트의
//           지식 막대가 그대로, 붙은 연결의 행도 그대로(사용자 12-12 「타입이 바뀐다고 그 본질이 바뀌는게 없어야 한다. 영향이 없어야 한다.」)
//           → 편집자 김서연은 지식일 때처럼 「올리기 ▾」 · 파일 올리기 · 대화에서 넣기를 한다(사용자 12-12 (나))
// 자기 스택(lib/localStack.js: 회사 knowledge-types 의 BFF + Vite, 회사 지도는 BFF 안의 대역 — RT_KT_PORTS=<BFF>,<Vite>,<GitHub 대역>,<그래프 문>,<모델 대역>
// 기본 8951,5351,8955,8957,59951 부터 빈 곳)를 띄우고 지운다. GitHub 은 대역(server/test/fixtures/fakeGithub.mjs — github.com 에 닿지 않음), 모델과
// deepagents 도 이 파일의 대역이다(판정은 정해 둔 답, 프로젝트 턴은 작업 공간의 양식만 고친다). 사람 · 회사는 지어낸 것(가나정밀 · 윤가람 · 정하윤 · 서하린 ·
// 김서연).
//   cd e2e && ~/.claude/tools/lite/reclock.sh run kt-e2e -- npx playwright test --project=feature tests/feature/knowledge-types.spec.js --workers=1
//   (고치기 전 코드: origin/main 작업 트리에 이 파일을 두고 KT_BEFORE=1 — F-KT-00 만)
import { test, expect as expectAt } from '@playwright/test'
import { execFileSync } from 'node:child_process'
import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import { startStack, waitFor, freePort, REPO } from '../../lib/localStack.js'
import { startFakeGithub, DEMO_TOKEN } from '../../../server/test/fixtures/fakeGithub.mjs'

test.use({ channel: 'chromium' })
test.describe.configure({ mode: 'serial' })
// (a busy machine answers slowly: a longer wait than the default 5 s, the same checks)
const expect = expectAt.configure({ timeout: 15_000 })
const BEFORE = process.env.KT_BEFORE === '1'
const TENANT = BEFORE ? 'knowledge-types-before' : 'knowledge-types'
const SHOTS = path.join(REPO, 'openspec/specs/knowledge-types/e2e/results')
const DESK = { viewport: { width: 1280, height: 860 } }
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }
const NOWHERE = 'http://127.0.0.1:9'
const [API_FROM, WEB_FROM, GH_FROM, GRAPH_FROM, FAKE_FROM] = String(process.env.RT_KT_PORTS || '8951,5351,8955,8957,59951').split(',').map(Number)
const { PGPT_ROOT } = await import(path.join(REPO, 'server/lib/paths.js'))
const WORKSPACE = path.join(PGPT_ROOT, 'services/deepagents/workspace', TENANT)
const INSTALLED = path.join(PGPT_ROOT, 'services/deepagents/skills', TENANT)

// ---- what is dropped, imported and seeded (지어낸 가나정밀의 것) ----
const KIT_DIR = {
  'CLAUDE.md': '# 가나정밀 영업 키트\n\n- 견적은 회사 양식으로 써요.\n',
  '.claude': {
    agents: { '견적-검토.md': '---\nname: 견적-검토\ndescription: 견적서의 단가와 납기를 검토해요\n---\n# 견적 검토\n\n1. 단가는 단가표와 맞춰요.\n' },
    skills: {
      '견적서-정리': { 'SKILL.md': '---\nname: 견적서-정리\ndescription: 가나정밀 견적서를 회사 양식으로 정리해요\n---\n# 견적서 정리\n' },
      '단가-조회': { 'SKILL.md': '---\nname: 단가-조회\ndescription: 품목 이름으로 단가표에서 단가를 찾아요\n---\n# 단가 조회\n' },
    },
  },
  '참고': { '단가표.xlsx': '품목,단가\n도면 검토,300000\n' },
}
const QUOTE_SKILL = {
  'SKILL.md': '---\nname: 견적서-쓰기\ndescription: 가나정밀 견적서를 회사 양식(양식.md)으로 써요\n---\n# 견적서 쓰기\n\n1. 고객 · 품목 · 수량을 확인해요.\n',
  '양식.md': '# 가나정밀 견적서\n\n| 품목 | 수량 | 단가 | 금액 |\n|---|---|---|---|\n',
}
const MEMO_FORM = '# 회의록 양식\n\n- 일시\n- 참석자\n- 결정\n'
const MEMO_NO_DESC = { 'SKILL.md': '---\nname: 회의록-정리\n---\n# 회의록 정리\n\n회의 메모를 회의록 양식으로 정리해요.\n', '양식.md': MEMO_FORM }
const MEMO_FIXED = '---\nname: 회의록-정리\ndescription: 회의 메모를 가나정밀 회의록 양식으로 정리해요\n---\n# 회의록 정리\n\n회의 메모를 회의록 양식으로 정리해요.\n'
// (GitHub repository names are ASCII: the knowledge's name is given in the sheet, the skill's name is its SKILL.md's)
const PITCH = 'https://github.com/gana-lab/gana-pitch-template'
const PITCH_NAME = '가나정밀-발표-템플릿'
const MSA = 'https://github.com/gana-lab/skill-slide-msaschool'
const OLD = '예시시 가람구 옛길로 5'
const NEW = '예시시 나래구 새길로 7, 3층'
const PROPOSAL_FORM = `# 제안서 양식\n\n- 제안사: 가나정밀\n- 주소: ${OLD}\n\n## 1. 회사 소개\n## 2. 제안 범위와 일정\n`
// a name people gave that keeps 「템플릿」, and the inner name TEMPLATE.md (스펙 knowledge-types 「바꾸지 않는 것」)
const KEEP = ['제안서 템플릿', 'TEMPLATE.md']

// ---- the model stand-in: the skill-calls reading (none), the front plan, the router (DELEGATE), odds (the last option), names ----
function answerLlm(b) {
  const all = (b.messages || []).map((m) => (typeof m.content === 'string' ? m.content : '')).join('\n')
  const sys = String(b.messages?.[0]?.content || '')
  if (b.logprobs) {
    const options = [...all.matchAll(/^([A-Z])\) (.+)$/gm)].map((m) => m[1])
    const pick = options.at(-1) || 'A'
    return { choices: [{ message: { content: pick }, logprobs: { content: [{ token: pick, logprob: Math.log(0.9), top_logprobs: [{ token: pick, logprob: Math.log(0.9) }, { token: options[0] || 'B', logprob: Math.log(0.05) }] }] } }] }
  }
  let content = b.response_format ? '{}' : 'OK'
  if (sys.startsWith('You read one agent skill')) content = JSON.stringify({ calls: [] })
  else if (/known_tasks/.test(all)) content = JSON.stringify({ items: [] })
  else if (sys.includes('what you understood and how the work will go')) content = JSON.stringify({ understood: '업무 키트의 양식을 이 프로젝트의 작업 공간에서 고칠게요.', steps: ['양식 읽기', '작업 공간에 쓰기'], tier: 'light', certainty: 'sure' })
  else if (b.tools) content = 'DELEGATE'
  else if (/제목을|A title for/.test(sys)) content = '가나정밀 3분기 제안'
  return { id: 'x', object: 'chat.completion', created: 0, model: b.model || 'stand-in', choices: [{ index: 0, message: { role: 'assistant', content }, finish_reason: 'stop' }], usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 } }
}
// ---- the deepagents stand-in: a project turn fixes the kit's form in the project's own workspace (as template-folders.spec.js does) ----
const agent = { bodies: [] }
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
  res.write(`event: metadata\ndata: ${JSON.stringify({ conversation_id: body.conversation_id || `kt-${Date.now().toString(36)}` })}\n\n`)
  const msg = String(body.message || '')
  const container = /(\/workspace\/\.bpmn\/[^\s'"]+\/folders\/[^\s'")]+)/.exec(msg)?.[1]
  const local = container && path.join(WORKSPACE, container.slice('/workspace/'.length))
  let answer = '알겠어요.'
  if (local && /주소/.test(msg.split('\n')[0])) {
    const p = path.join(local, '제안서 양식.md')
    if (fs.existsSync(p)) fs.writeFileSync(p, fs.readFileSync(p, 'utf8').replace(OLD, NEW))
    answer = '양식의 회사 주소를 새 주소로 고쳤어요.'
  }
  if (local) await uploadRoom(container, local)
  say({ type: 'token', content: answer })
  say({ type: 'done', content: answer })
  res.end()
}
function stub(req, res, raw) {
  let body = {}
  try { body = JSON.parse(raw || '{}') } catch { /* not json */ }
  if (/\/chat\/completions$/.test(req.url)) {
    const out = answerLlm(body)
    if (!body.stream) { res.writeHead(200, { 'content-type': 'application/json' }); return res.end(JSON.stringify(out)) }
    res.writeHead(200, { 'content-type': 'text/event-stream' })
    res.write(`data: ${JSON.stringify({ id: 'x', object: 'chat.completion.chunk', choices: [{ index: 0, delta: { role: 'assistant', content: out.choices[0].message.content }, finish_reason: null }] })}\n\n`)
    res.write(`data: ${JSON.stringify({ id: 'x', object: 'chat.completion.chunk', choices: [{ index: 0, delta: {}, finish_reason: 'stop' }] })}\n\ndata: [DONE]\n\n`)
    return res.end()
  }
  if (req.url.startsWith('/chat/stream')) {
    agent.bodies.push(body)
    res.writeHead(200, { 'content-type': 'text/event-stream' })
    return runAgent(body, res).catch((e) => { console.warn('[fake agent]', e.message); res.end() })
  }
  res.writeHead(200, { 'content-type': 'application/json' })
  res.end(req.url.startsWith('/chat/stop') ? '{"stopped":false}' : '[]')
}

// in the page: a FileSystemEntry tree as the browser hands a dropped folder over (folder-drop.spec.js's fake)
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
  window.__dropFolder = (selector, name, spec) => {
    const root = entryOf(name, spec, '')
    const dt = { types: ['Files'], dropEffect: 'none', effectAllowed: 'all', files: [new File([''], name)], items: [{ kind: 'file', type: '', webkitGetAsEntry: () => root, getAsFile: () => null }] }
    const el = document.querySelector(selector)
    for (const t of ['dragenter', 'dragover', 'drop']) { const ev = new Event(t, { bubbles: true, cancelable: true }); Object.defineProperty(ev, 'dataTransfer', { value: dt }); el.dispatchEvent(ev) }
    return true
  }
})()`

let S, GH, fake
let A, B, C, D           // 윤가람 · 정하윤 · 서하린 · 김서연
let KIT, QUOTE, PITCH_SLUG
const enc = encodeURIComponent
const busy = (p) => { try { execFileSync('lsof', ['-nP', `-iTCP:${p}`, '-sTCP:LISTEN'], { stdio: 'ignore' }); return true } catch { return false } }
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
const folderRow = async (id) => (await S.q('select * from pro_folders where id=$1', [id]))[0]
const bySlug = async (slug) => (await S.q('select * from pro_folders where tenant_id=$1 and slug=$2', [TENANT, slug]))[0]
const ownedBy = async (who) => (await S.q(`select f.id, f.name, f.kind from pro_folders f join pro_folder_members m on m.folder_id=f.id and m.principal_type='user' and m.role='owner'
                                          where f.tenant_id=$1 and m.principal_id=$2 and not (coalesce(f.settings, '{}'::jsonb) ? 'project')`, [TENANT, String(who.id)]))
const asked = async (slug) => Number((await S.q(`select count(*)::int n from pro_messages where kind='skill_offer' and content->>'folder' = $1`, [slug]))[0].n)
// a knowledge with these files (its owner's API), indexed
async function knowledge(who, name, files, description = '') {
  const f = await S.api(who.token, '/folders', { method: 'POST', body: { name, description } })
  for (const [p, body] of Object.entries(files)) await upload(who, f.slug, p, body)
  await indexed(f.id, Object.keys(files).length)
  return f
}
const indexed = (id, n) => waitFor(async () => Number((await S.q('select count(*)::int n from pro_folder_files where folder_id=$1', [id]))[0].n) >= n, 60_000, `index of ${id}`)
const member = (owner, f, who, role) => S.api(owner.token, `/folders/${f.slug}/members`, { method: 'POST', body: { type: 'user', id: who.id, role } })
const trash = (who, slug) => S.api(who.token, `/folders/${slug}/trash`, { method: 'POST', body: {} })
// everything of the test company, in any table that has a tenant_id (several passes: foreign keys) — and what is kept per person
async function cleanTenant() {
  for (const u of await S.q('select id::text as id from users where tenant_id=$1', [TENANT]).catch(() => [])) {
    await S.q('delete from pro_messages where thread_id in (select id from pro_threads where user_id=$1)', [u.id]).catch(() => {})
    await S.q('delete from pro_thread_folders where thread_id in (select id from pro_threads where user_id=$1)', [u.id]).catch(() => {})
    await S.q('delete from pro_threads where user_id=$1', [u.id]).catch(() => {})
    await S.q('delete from pro_actions where user_id=$1', [u.id]).catch(() => {})
    await S.q('delete from pro_vault_items where user_id=$1', [u.id]).catch(() => {})
  }
  const tables = (await S.q(`select c.table_name as t from information_schema.columns c join information_schema.tables t on t.table_name=c.table_name and t.table_schema=c.table_schema
                             where c.column_name='tenant_id' and c.table_schema='public' and t.table_type='BASE TABLE'`)).map((r) => r.t).filter((t) => t !== 'tenants')
  for (let pass = 0; pass < 3; pass++) for (const t of tables) await S.q(`delete from "${t}" where tenant_id=$1`, [TENANT]).catch(() => {})
  await S.q(`delete from storage.objects where bucket_id='files' and starts_with(name, $1)`, [`skills/${TENANT}/`]).catch(() => {})
  await S.q('delete from tenants where id=$1', [TENANT]).catch(() => {})
  for (const d of [WORKSPACE, INSTALLED]) fs.rmSync(d, { recursive: true, force: true })
}

test.beforeAll(async () => {
  test.setTimeout(300_000)
  fs.mkdirSync(SHOTS, { recursive: true })
  const fakePort = freePort(FAKE_FROM, 10)
  if (!fakePort || busy(fakePort)) throw new Error('no free port for the model stand-in')
  fake = await new Promise((ok, no) => {
    const srv = http.createServer((req, res) => { let b = ''; req.on('data', (c) => { b += c }); req.on('end', () => stub(req, res, b)) })
    srv.once('error', no).listen(fakePort, '127.0.0.1', () => ok(srv))
  })
  GH = await startFakeGithub({ port: freePort(GH_FROM, 10) })
  GH.repo('gana-lab/gana-pitch-template', { description: '가나정밀 발표 자료를 회사 양식으로 만드는 스킬', writers: [DEMO_TOKEN], files: {
    'SKILL.md': `---\nname: ${PITCH_NAME}\ndescription: 가나정밀 발표 자료를 회사 슬라이드 양식으로 만들어요\n---\n# 가나정밀 발표\n\n1. 표지 · 목차 · 본문 · 맺음 순서로 써요.\n`,
    '양식/표지.md': '# 표지\n\n- 제목\n- 발표자\n',
  } })
  GH.repo('gana-lab/skill-slide-msaschool', { description: 'MSA 교육 슬라이드를 만드는 스킬', writers: [DEMO_TOKEN], files: {
    'SKILL.md': '---\nname: skill-slide-msaschool\ndescription: MSA 교육 슬라이드를 학교 양식으로 만들어요\n---\n# 슬라이드 만들기\n',
    '양식/표지.md': '# 표지\n',
  } })
  S = await startStack({ tenant: TENANT, apiFrom: API_FROM, webFrom: WEB_FROM, graph: !BEFORE, graphPort: GRAPH_FROM, env: {
    PRO_LLM_BASE_URL: `http://127.0.0.1:${fakePort}/v1`, PRO_LLM_API_KEY: 'fake', PRO_LLM_KEYS: 'off',
    PRO_LLM_MODEL: 'main-fake', PRO_LLM_FAST_MODEL: 'fast-fake', PRO_LLM_FRONT_MODEL: 'front-fake', PRO_LLM_ODDS_MODEL: 'fast-fake',
    PRO_DEEPAGENTS_URL: `http://127.0.0.1:${fakePort}`, PRO_CONTEXT_ROUTER_URL: NOWHERE, PRO_COMPLETION_URL: NOWHERE, PRO_JUDGE_URL: NOWHERE, PRO_JUDGE_LLM: '0',
    PRO_EMBED_URL: '', PRO_MEMENTO_URL: NOWHERE, PRO_MCP_HUB_URL: NOWHERE, PRO_FOLDERS_GITHUB_STANDIN: GH.url } })
  console.log(`[knowledge-types] BFF ${S.apiPort} · web ${S.webPort} · GitHub stand-in ${GH.url}`)
  await cleanTenant()
  await S.q('insert into tenants (id) values ($1) on conflict (id) do nothing', [TENANT])
  A = await S.person('pro-rt-kt-a@uengine.org', '윤가람')
  B = await S.person('pro-rt-kt-b@uengine.org', '정하윤')
  C = await S.person('pro-rt-kt-c@uengine.org', '서하린')
  D = await S.person('pro-rt-kt-d@uengine.org', '김서연')
  for (const p of [A, B, C, D]) await S.join(p)
  // 정하윤 is the company's administrator (lane settings are an administrator's)
  await S.q('update users set is_admin=true where id=$1', [B.id])
  // their GitHub connections (Settings › 연결 › GitHub — a token in their vault) may push to the stand-in's repositories: sync is offered
  for (const p of [A, B]) await S.api(p.token, '/connectors/github/token', { method: 'POST', body: { token: DEMO_TOKEN } })
})
test.afterAll(async () => {
  if (S) {
    fs.mkdirSync(path.join(REPO, 'e2e/reports'), { recursive: true })
    fs.writeFileSync(path.join(REPO, 'e2e/reports', `bff-${TENANT}.log`), S.logs.join(''))
    await cleanTenant().catch((e) => console.warn('[knowledge-types] clean', e.message))
    await S.stop()
  }
  if (fake) await new Promise((ok) => fake.close(ok))
  if (GH) { await GH.close(); fs.rmSync(GH.root, { recursive: true, force: true }) }
})

async function open(browser, who, opts, { theme = 'light', lang = 'ko' } = {}) {
  await S.api(who.token, '/me/lang', { method: 'PUT', body: { lang } }).catch(() => {})
  const ctx = await browser.newContext({ ...opts, baseURL: S.web, locale: lang === 'en' ? 'en-US' : 'ko-KR' })
  await ctx.addInitScript(([s, th, lg]) => {
    if (window.top !== window) return
    localStorage.setItem('pgpt-pro-session', s)
    localStorage.setItem('pgpt-pro-theme', th)
    localStorage.setItem('pgl-lang', lg)
    localStorage.setItem('pgl-install', JSON.stringify({ never: true }))
  }, [JSON.stringify(who.session), theme, lang])
  await ctx.addInitScript(FAKE_DROP)
  const p = await ctx.newPage()
  p.errors = []
  p.on('pageerror', (e) => p.errors.push(String(e?.message || e)))
  // (the page starts dark and takes its theme once the sky has its place — wait for it after each goto)
  const go = p.goto.bind(p)
  p.goto = async (u, o) => { const r = await go(u, o); await expect(p.locator('html')).toHaveAttribute('data-theme', theme, { timeout: 20_000 }); return r }
  return p
}
const calm = (p) => p.evaluate(() => Promise.race([
  Promise.all(document.getAnimations().filter((a) => a.effect?.getComputedTiming?.().iterations !== Infinity).map((a) => a.finished.catch(() => {}))),
  new Promise((ok) => setTimeout(ok, 2000)),
]))
const shot = async (p, name) => { await calm(p); await p.waitForTimeout(250); await p.screenshot({ path: path.join(SHOTS, `${name}.png`) }) }
const noSideways = async (p, where = '') => expect(await p.evaluate(() => Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) - window.innerWidth), `sideways ${where}`).toBeLessThanOrEqual(1)
const inside = async (loc, width, where = '') => { const b = await loc.boundingBox(); expect(b, where).toBeTruthy(); expect(b.x, where).toBeGreaterThanOrEqual(-0.5); expect(b.x + b.width, where).toBeLessThanOrEqual(width + 0.5) }
const dropOn = async (p, selector, name, spec) => { await p.locator(selector).first().waitFor(); return p.evaluate(([sel, n, sp]) => window.__dropFolder(sel, n, sp), [selector, name, spec]) }
const slugOf = (p) => decodeURIComponent(new URL(p.url()).pathname.split('/').pop())
const row = (p, slug) => p.locator(`[data-test="folder-row"][data-slug="${slug}"]`)
const skillRowIn = (p, name) => p.locator('.grid .row.sk:not(.th)').filter({ has: p.locator('b', { hasText: new RegExp(`^${name}$`) }) })
const sheetOf = (p) => p.locator('[data-test="drop-sheet"][data-mode="new"]')
const box = (p) => p.locator('.composer textarea').first()
// 「템플릿」 left in a place's words, with the names that keep it taken out (a name people gave · an inner name)
async function noTemplateWord(loc, { en = false, where = '' } = {}) {
  let t = await loc.innerText()
  for (const k of KEEP) t = t.split(k).join('')
  expect(t, `「템플릿」 ${where}`).not.toContain('템플릿')
  if (en) expect(t, `"template" ${where}`).not.toMatch(/template/i)
}
// a new item's page follows its index by itself — main ahead of what the index read (index_state.head) keeps it reading (FolderDetail
// indexBehind): the band comes without a reload (12-12: before, it came only after one)
async function followIndex(p, loc, what) {
  await expect(loc, `${what} — 새로 고침 없이`).toBeVisible({ timeout: 30_000 })
}
async function newSheet(p) {
  await p.goto('/folders')
  await p.locator('[data-test="folder-new"]').click()
  await expect(p.locator('[data-test="folder-new-github"]')).toBeVisible()
}

test('F-KT-00 고치기 전 — GitHub 스킬 저장소가 지식이 되고, 등록할지 다시 묻는다', async ({ browser }) => {
  test.skip(!BEFORE, '고치기 전 코드(origin/main)에서만 — KT_BEFORE=1')
  const p = await open(browser, A, DESK)
  await p.goto('/folders')
  await p.getByRole('button', { name: '새 지식', exact: true }).first().click()
  await p.locator('[data-test="folder-new-github"]').fill(PITCH)
  await expect(p.locator('[data-test="folder-gh-card"]')).toContainText('gana-lab/gana-pitch-template', { timeout: 20_000 })
  await p.locator('form.box input.fld').first().fill(PITCH_NAME)
  // (「가져오기」 — 한 번 가져오기, no type to choose before this change)
  if (await p.locator('[data-test="folder-gh-mode-snapshot"]').count()) await p.locator('[data-test="folder-gh-mode-snapshot"]').click()
  await expect(p.locator('[data-test="folder-gh-type"]')).toHaveCount(0)
  await expect(p.locator('[data-test="folder-new-submit"]')).toHaveText('가져오기')
  await shot(p, 'f-kt-00-before-sheet-1280')
  await p.locator('[data-test="folder-new-submit"]').click()
  await p.waitForURL(/\/folders\/[^/?#]+$/, { timeout: 20_000 })
  await expect(p.locator('[data-test="folder-origin"]')).toHaveAttribute('data-state', 'done', { timeout: 60_000 })
  const band = p.locator('[data-test="folder-skill-offer"]')
  await expect(band).toContainText('스킬이 포함된 지식입니다. 해당 스킬을 등록할까요?', { timeout: 60_000 })
  await expect(band).toContainText(PITCH_NAME)
  const f = await bySlug(slugOf(p))
  expect(f.kind).toBe('managed')
  await shot(p, 'f-kt-00-before-band-1280')
  await p.context().close()
})

test('F-KT-01 PC 1280 — .claude 묶음 폴더를 놓으면 업무 키트로 올라간다', async ({ browser }) => {
  test.skip(BEFORE)
  const p = await open(browser, A, DESK)
  await p.goto('/folders')
  await dropOn(p, '[data-test="folder-list"]', '가나정밀 영업 키트', KIT_DIR)
  const sheet = sheetOf(p)
  await expect(sheet).toBeVisible()
  await expect(sheet.locator('[data-test="type-evidence"]')).toHaveText('업무 키트예요 — 에이전트 1 · 스킬 2')
  await expect(sheet.locator('[data-test="type-pick-kit"]')).toHaveAttribute('aria-checked', 'true')
  for (const t of ['knowledge', 'skill']) await expect(sheet.locator(`[data-test="type-pick-${t}"]`)).toHaveAttribute('aria-checked', 'false')
  await expect(sheet.locator('[data-test="drop-kit-skills"]')).toHaveText('키트 안의 스킬 2개 — 이 키트로 일할 때 쓰여요')
  await expect(sheet.locator('[data-test="drop-skill"]')).toHaveCount(2)
  await expect(sheet.locator('[data-test="drop-skill-check"]:checked')).toHaveCount(0)
  await expect(sheet.locator('[data-test="drop-name"]')).toHaveValue('가나정밀 영업 키트')
  await expect(sheet.locator('[data-test="drop-go"]')).toHaveText('만들고 올리기')
  await shot(p, 'f-kt-01-drop-sheet-1280')
  await sheet.locator('[data-test="drop-go"]').click()
  await p.waitForURL(/\/folders\/[^/?#]+$/, { timeout: 30_000 })
  const slug = slugOf(p)
  KIT = await bySlug(slug)
  // the kit's band and 「이 키트로 일 시작」 — never the 「스킬이 포함된 지식입니다」 band
  const band = p.locator('[data-test="folder-template"]')
  await expect(band).toBeVisible({ timeout: 20_000 })
  await expect(p.locator('h1 [data-test="folder-template-badge"]')).toHaveText('업무 키트')
  await expect(band.locator('b').first()).toHaveText('업무 키트')
  await expect(p.locator('[data-test="folder-template-start"]')).toHaveText('이 키트로 일 시작')
  // its composition comes from the index (the agent assets): once indexed, the band says 에이전트 · 스킬 · 지침 · 참고 지식
  await waitFor(async () => (await call(A, 'GET', `/folders/${enc(slug)}/kit`)).body?.length >= 4, 60_000, 'kit index')
  await followIndex(p, band.locator('[data-test="folder-kit-group"][data-group="agents"]'), '업무 키트 띠의 구성(에이전트 · 스킬 · 지침)')
  await expect(band.locator('[data-test="folder-kit-group"][data-group="agents"]')).toHaveText('에이전트 1 · 견적-검토')
  await expect(band.locator('[data-test="folder-kit-group"][data-group="skills"]')).toContainText('스킬 2')
  await expect(band.locator('[data-test="folder-kit-group"][data-group="guides"]')).toHaveText('지침 1 · CLAUDE.md')
  await expect(band.locator('[data-test="folder-kit-group"][data-group="refs"]')).toHaveText('참고 지식 · 파일 1개')
  await p.waitForTimeout(2500)
  await expect(p.locator('[data-test="folder-skill-offer"]')).toHaveCount(0)
  await shot(p, 'f-kt-01-kit-1280')
  // a kit from the start (registered as its owner chose it), nothing asked in 윤가람's chat
  expect(KIT.settings.template).toMatchObject({ by: String(A.id), auto: true })
  expect(await asked(slug)).toBe(0)
  expect(Number((await S.q(`select count(*)::int n from pro_messages m join pro_threads t on t.id=m.thread_id where t.user_id=$1 and m.kind='skill_offer'`, [A.id]))[0].n)).toBe(0)
  // the list: in 「업무 키트」, not in 「지식」
  await p.goto('/folders?tab=kits')
  const r = row(p, slug)
  await expect(r).toBeVisible({ timeout: 20_000 })
  await expect(r.locator('[data-test="folder-template-badge"]')).toHaveText('업무 키트')
  await expect(r.locator('[data-test="folder-kit-composition"]')).toHaveText('에이전트 1 · 스킬 2 · 지침 1')
  await shot(p, 'f-kt-01-kits-tab-1280')
  await p.goto('/folders')
  await expect(p.locator('[data-test="folder-list"] .grid, [data-test="folder-list"] .first').first()).toBeVisible({ timeout: 20_000 })
  await expect(row(p, slug)).toHaveCount(0)
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-KT-02 스킬 폴더를 놓으면 스킬 항목 하나만 생긴다', async ({ browser }) => {
  test.skip(BEFORE)
  const before = (await ownedBy(A)).length
  const p = await open(browser, A, DESK)
  await p.goto('/folders')
  await dropOn(p, '[data-test="folder-list"]', '견적서-쓰기', QUOTE_SKILL)
  const sheet = sheetOf(p)
  await expect(sheet.locator('[data-test="type-evidence"]')).toHaveText('스킬이에요 — 맨 위 SKILL.md(견적서-쓰기)')
  await expect(sheet.locator('[data-test="type-pick-skill"]')).toHaveAttribute('aria-checked', 'true')
  await expect(sheet.locator('[data-test="drop-go"]')).toHaveText('스킬로 등록')
  await expect(sheet.locator('[data-test="drop-name"]')).toHaveCount(0)
  await expect(sheet.locator('[data-test="drop-skill"][data-name="견적서-쓰기"] [data-test="drop-skill-check"]')).toBeChecked()
  await shot(p, 'f-kt-02-drop-sheet-1280')
  await sheet.locator('[data-test="drop-go"]').click()
  await p.waitForURL(/\/folders\/[^/?#]+$/, { timeout: 30_000 })
  const slug = slugOf(p)
  QUOTE = await bySlug(slug)
  expect(QUOTE.kind).toBe('skill')
  expect(QUOTE.settings.skill_name).toBe('견적서-쓰기')
  // its screen: 내 스킬 · 비공개
  const aud = p.locator('h1 [data-test="folder-skill-audience"]')
  await expect(aud).toHaveAttribute('data-audience', 'private', { timeout: 20_000 })
  await expect(aud).toHaveText('내 스킬')
  await expect(p.locator('[data-test="skill-audience-private"]')).toHaveAttribute('aria-checked', 'true')
  // the band is a band, not a 26 px pill: its words, the 「비공개 · 구성원」 choice and 「전사에 공유」 all in it (12-12 — the pill style `.ask` of a
  // reference slot's request button had caught the band's class too)
  const shareBand = p.locator('[data-test="skill-share-band"]')
  expect((await shareBand.boundingBox()).height).toBeGreaterThan(40)
  for (const b of ['skill-audience-private', 'skill-audience-members']) {
    const r = await p.locator(`[data-test="${b}"]`).boundingBox(), o = await shareBand.boundingBox()
    expect(r.y).toBeGreaterThanOrEqual(o.y); expect(r.y + r.height).toBeLessThanOrEqual(o.y + o.height + 1)
  }
  await expect(p.locator('[data-test="folder-file"][data-file="SKILL.md"]')).toBeVisible({ timeout: 20_000 })
  await shot(p, 'f-kt-02-skill-1280')
  const [vis] = await S.q('select visibility from pro_skill_visibility where tenant_id=$1 and skill_name=$2', [TENANT, '견적서-쓰기'])
  expect(vis.visibility).toBe('private')
  // one item only — no knowledge of that name beside it
  expect((await ownedBy(A)).length).toBe(before + 1)
  expect((await S.q(`select 1 from pro_folders where tenant_id=$1 and kind='managed' and name like '견적서-쓰기%'`, [TENANT])).length).toBe(0)
  await p.goto('/folders?tab=skills')
  const sr = skillRowIn(p, '견적서-쓰기')
  await expect(sr).toBeVisible({ timeout: 20_000 })
  await expect(sr.locator('[data-test="skill-audience"]')).toHaveText('내 스킬')
  await shot(p, 'f-kt-02-skills-tab-1280')
  await p.goto('/folders')
  await expect(row(p, KIT.slug)).toHaveCount(0)
  await expect(p.locator('[data-test="folder-row"]').filter({ hasText: '견적서-쓰기' })).toHaveCount(0)
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-KT-03 사람이 유형을 바꾼다 — 「스킬」은 고를 수 없고, 「지식」으로 올리면 하위 스킬을 묻는다', async ({ browser }) => {
  test.skip(BEFORE)
  const p = await open(browser, A, DESK)
  await p.goto('/folders')
  await dropOn(p, '[data-test="folder-list"]', '가나정밀 영업 키트', KIT_DIR)
  const sheet = sheetOf(p)
  await expect(sheet.locator('[data-test="type-pick-kit"]')).toHaveAttribute('aria-checked', 'true')
  await expect(sheet.locator('[data-test="type-pick-skill"]')).toBeDisabled()
  await expect(sheet.locator('[data-test="type-pick-noskill"]')).toHaveText('맨 위에 SKILL.md 가 있어야 스킬이 돼요')
  await shot(p, 'f-kt-03-drop-sheet-1280')
  await sheet.locator('[data-test="type-pick-knowledge"]').click()
  await expect(sheet.locator('[data-test="type-pick-knowledge"]')).toHaveAttribute('aria-checked', 'true')
  // (what it is by its structure is still said; the person chose otherwise)
  await expect(sheet.locator('[data-test="type-evidence"]')).toHaveText('업무 키트예요 — 에이전트 1 · 스킬 2')
  await expect(sheet.locator('[data-test="drop-kit-skills"]')).toHaveCount(0)
  await expect(sheet.locator('[data-test="drop-skill-note"]')).toContainText('체크하지 않은 2개는 올린 뒤 등록할지 물어볼게요')
  // (knowledge names are one per company: F-KT-01's kit has this one)
  await sheet.locator('[data-test="drop-name"]').fill('가나정밀 영업 자료')
  await expect(sheet.locator('[data-test="drop-go"]')).toHaveText('만들고 올리기')
  await shot(p, 'f-kt-03-knowledge-picked-1280')
  await sheet.locator('[data-test="drop-go"]').click()
  await p.waitForURL(/\/folders\/[^/?#]+$/, { timeout: 30_000 })
  const slug = slugOf(p)
  const f = await bySlug(slug)
  expect(f.kind).toBe('managed')
  expect(f.settings.template).toBeUndefined()
  // the server asks once the new item's files are indexed (lib/folders/skillOffer.js noticeAdded)
  await waitFor(async () => { const o = (await call(A, 'GET', `/folders/${enc(slug)}/skill-offer`)).body; return o.ask && o.skills.length === 2 }, 60_000, 'asked about two skills')
  const band = p.locator('[data-test="folder-skill-offer"]')
  await followIndex(p, band, '「스킬이 포함된 지식입니다」 띠')
  await expect(band).toContainText('스킬이 포함된 지식입니다. 해당 스킬을 등록할까요?', { timeout: 30_000 })
  await expect(band.locator('[data-test="skill-offer-item"]')).toHaveCount(2)
  for (const n of ['견적서-정리', '단가-조회']) await expect(band.locator(`[data-test="skill-offer-item"][data-name="${n}"]`)).toBeVisible()
  await expect(p.locator('[data-test="folder-template"]')).toHaveCount(0)
  await shot(p, 'f-kt-03-band-1280')
  await p.goto('/folders')
  await expect(row(p, slug)).toBeVisible({ timeout: 20_000 })
  await p.goto('/folders?tab=kits')
  await expect(row(p, KIT.slug)).toBeVisible({ timeout: 20_000 })
  await expect(row(p, slug)).toHaveCount(0)
  expect(p.errors).toEqual([])
  await p.context().close()
  // (to the trash: F-KT-06 reads 윤가람's 「지식」 tab as it is)
  await trash(A, slug)
})

test('F-KT-04 PC 1280 · 휴대폰 390 — GitHub 스킬 저장소가 바로 스킬이 된다', async ({ browser }) => {
  test.skip(BEFORE)
  test.setTimeout(300_000)
  const before = (await ownedBy(A)).length
  const p = await open(browser, A, DESK)
  await newSheet(p)
  await p.locator('[data-test="folder-new-github"]').fill(PITCH)
  await expect(p.locator('[data-test="folder-gh-card"]')).toContainText('gana-lab/gana-pitch-template', { timeout: 20_000 })
  await p.locator('form.box input.fld').first().fill(PITCH_NAME)
  // 「유형 — 내용을 보고 정하기」 is chosen; 「GitHub 와 동기화」 (my connection may push to it)
  await expect(p.locator('[data-test="folder-gh-type-auto"]')).toHaveAttribute('aria-checked', 'true')
  await expect(p.locator('[data-test="folder-gh-type-auto"]')).toContainText('내용을 보고 정하기')
  await expect(p.locator('[data-test="folder-gh-type-knowledge"]')).toHaveAttribute('aria-checked', 'false')
  await expect(p.locator('[data-test="folder-gh-mode-sync"]')).toHaveAttribute('aria-checked', 'true')
  await shot(p, 'f-kt-04-github-sheet-1280')
  await p.locator('[data-test="folder-new-submit"]').click()
  await p.waitForURL(/\/folders\/[^/?#]+$/, { timeout: 20_000 })
  PITCH_SLUG = slugOf(p)
  const id = (await bySlug(PITCH_SLUG)).id
  // the same item's screen turns into the skill's, and says so once
  const typed = p.locator('[data-test="folder-typed"]')
  await expect(typed).toHaveAttribute('data-kind', 'skill', { timeout: 90_000 })
  await expect(typed).toContainText(`스킬로 정했어요 — ${PITCH_NAME} · 공개 범위: 구성원 · GitHub 와 계속 맞춰요`)
  await expect(p.locator('h1 [data-test="folder-skill-audience"]')).toHaveAttribute('data-audience', 'members')
  await expect(p.locator('h1 [data-test="folder-skill-audience"]')).toHaveText('구성원 공개')
  // the GitHub sync band as it was (받기 · 올리기)
  await expect(p.locator('[data-test="folder-sync"]')).toBeVisible()
  await expect(p.locator('[data-test="folder-sync-pull"]')).toBeVisible()
  await expect(p.locator('[data-test="folder-sync-push"]')).toBeVisible()
  await p.waitForTimeout(2000)
  await expect(p.locator('[data-test="folder-skill-offer"]')).toHaveCount(0)
  await shot(p, 'f-kt-04-skill-1280')
  const f = await folderRow(id)
  expect([f.slug, f.kind, f.settings.skill_name, f.settings.skill_audience, f.settings.origin?.mode]).toEqual([PITCH_SLUG, 'skill', PITCH_NAME, 'members', 'sync'])
  expect((await S.q('select count(*)::int n from pro_skill_visibility where tenant_id=$1 and skill_name=$2', [TENANT, PITCH_NAME]))[0].n).toBe(1)
  expect(await asked(PITCH_SLUG)).toBe(0)
  expect((await ownedBy(A)).length).toBe(before + 1)
  // 「스킬」 탭 — not 「지식」
  await p.goto('/folders?tab=skills')
  const sr = skillRowIn(p, PITCH_NAME)
  await expect(sr).toBeVisible({ timeout: 20_000 })
  await expect(sr.locator('[data-test="skill-audience"]')).toHaveText('구성원 공개')
  await shot(p, 'f-kt-04-skills-tab-1280')
  await p.goto('/folders')
  await expect(p.locator('[data-test="folder-list"] .grid, [data-test="folder-list"] .first').first()).toBeVisible({ timeout: 20_000 })
  await expect(row(p, PITCH_SLUG)).toHaveCount(0)
  expect(p.errors).toEqual([])
  await p.context().close()
  // the phone, light and dark: the same screen, nothing sideways
  for (const theme of ['light', 'dark']) {
    const m = await open(browser, A, PHONE, { theme })
    await m.goto(`/folders/${enc(PITCH_SLUG)}`)
    const t = m.locator('[data-test="folder-typed"]')
    await expect(t).toHaveAttribute('data-kind', 'skill', { timeout: 20_000 })
    await expect(m.locator('[data-test="folder-sync"]')).toBeVisible()
    await noSideways(m, `skill ${theme}`)
    await inside(t, 390, `typed band ${theme}`)
    await inside(m.locator('[data-test="folder-sync"]'), 390, `sync band ${theme}`)
    await shot(m, `f-kt-04-skill-390${theme === 'dark' ? '-dark' : ''}`)
    expect(m.errors).toEqual([])
    await m.context().close()
  }
})

test('F-KT-05 키트 화면에서 구성을 보고 일을 시작한다 — 실행 구성원 김서연', async ({ browser }) => {
  test.skip(BEFORE)
  test.setTimeout(300_000)
  await member(A, KIT, D, 'runner')
  const p = await open(browser, D, DESK)
  await p.goto(`/folders/${enc(KIT.slug)}`)
  const band = p.locator('[data-test="folder-template"]')
  await expect(band).toBeVisible({ timeout: 20_000 })
  const group = (g) => band.locator(`[data-test="folder-kit-group"][data-group="${g}"]`)
  await expect(group('agents')).toHaveText('에이전트 1 · 견적-검토', { timeout: 30_000 })
  await expect(group('skills')).toContainText('스킬 2')
  for (const n of ['견적서-정리', '단가-조회']) await expect(group('skills').locator('[data-test="folder-kit-item"]').filter({ hasText: n })).toHaveCount(1)
  await expect(group('guides')).toHaveText('지침 1 · CLAUDE.md')
  await expect(group('refs')).toHaveText('참고 지식 · 파일 1개')
  await expect(p.locator('[data-test="folder-template-start"]')).toHaveText('이 키트로 일 시작')
  // (a runner: no type change here)
  await expect(p.locator('[data-test="folder-template-off"]')).toHaveCount(0)
  await shot(p, 'f-kt-05-kit-band-1280')
  // 「견적-검토」 opens .claude/agents/견적-검토.md
  await group('agents').locator('[data-test="folder-kit-item"]').click()
  await expect(p.locator('.sheet .hd .ttl small').filter({ hasText: '.claude/agents/견적-검토.md' })).toBeVisible({ timeout: 20_000 })
  await shot(p, 'f-kt-05-agent-file-1280')
  await p.locator('.sheet .hd button[title="닫기"]').first().click()
  // 「이 키트로 일 시작」 → 「가나정밀 2분기 견적」 → 「시작」
  await p.locator('[data-test="folder-template-start"]').click()
  await p.locator('[data-test="folder-template-name"] input').fill('가나정밀 2분기 견적')
  await p.locator('[data-test="folder-template-go"]').click()
  await expect(p).toHaveURL(/\/projects\/[0-9a-f-]{36}$/, { timeout: 30_000 })
  const bar = p.locator('[data-test="project-workspace-bar"]')
  await expect(bar).toContainText('업무 키트', { timeout: 20_000 })
  await expect(bar).toContainText('가나정밀 영업 키트')
  await expect(bar).toContainText('전용 작업 공간 · 바뀐 것 없음')
  await shot(p, 'f-kt-05-project-1280')
  expect(p.errors).toEqual([])
  await p.context().close()
  // the phone, light and dark: the band stays on the screen
  for (const theme of ['light', 'dark']) {
    const m = await open(browser, D, PHONE, { theme })
    await m.goto(`/folders/${enc(KIT.slug)}`)
    const b = m.locator('[data-test="folder-template"]')
    await expect(b.locator('[data-test="folder-kit-groups"]')).toBeVisible({ timeout: 30_000 })
    await noSideways(m, `kit ${theme}`)
    await inside(b, 390, `kit band ${theme}`)
    await inside(m.locator('[data-test="folder-template-start"]'), 390, `start ${theme}`)
    await shot(m, `f-kt-05-kit-band-390${theme === 'dark' ? '-dark' : ''}`)
    expect(m.errors).toEqual([])
    await m.context().close()
  }
})

test('F-KT-06 탭 순서와 유형 표시 — PC 1280 · 휴대폰 390 · 밤 화면 · 영어', async ({ browser }) => {
  test.skip(BEFORE)
  test.setTimeout(300_000)
  const notes = await knowledge(A, '회의록 모음', { '2026-12/1주차.md': '# 1주차 회의\n\n- 견적 양식 정리\n' }, '주간 회의록')
  const p = await open(browser, A, DESK)
  await p.goto('/folders')
  const tabs = p.locator('.tabs .seg').first().locator('button')
  await expect(tabs).toHaveText(['지식', '스킬', '업무 키트', '휴지통'])
  await expect(p.locator('[data-test="folder-tab-knowledge"]')).toHaveClass(/\bon\b/)
  await expect(row(p, notes.slug)).toBeVisible({ timeout: 20_000 })
  await expect(p.locator('[data-test="folder-row"]')).toHaveCount(1)
  await expect(p.locator('[data-test="folder-type-suggest"]')).toHaveCount(0)
  await shot(p, 'f-kt-06-knowledge-tab-1280')
  await p.locator('[data-test="folder-tab-kits"]').click()
  await expect(p).toHaveURL(/\?tab=kits$/)
  await expect(row(p, KIT.slug)).toBeVisible({ timeout: 20_000 })
  await expect(p.locator('[data-test="folder-row"]')).toHaveCount(1)
  await expect(row(p, KIT.slug).locator('[data-test="folder-template-badge"]')).toHaveText('업무 키트')
  await expect(row(p, KIT.slug).locator('[data-test="folder-kit-composition"]')).toHaveText('에이전트 1 · 스킬 2 · 지침 1')
  await shot(p, 'f-kt-06-kits-tab-1280')
  await p.locator('[data-test="folder-tab-skills"]').click()
  await expect(p).toHaveURL(/\?tab=skills$/)
  await expect(skillRowIn(p, '견적서-쓰기')).toBeVisible({ timeout: 20_000 })
  await shot(p, 'f-kt-06-skills-tab-1280')
  expect(p.errors).toEqual([])
  await p.context().close()
  // English: Knowledge · Skills · Work Kits · Trash
  const e = await open(browser, A, DESK, { lang: 'en' })
  await e.goto('/folders?tab=kits')
  await expect(row(e, KIT.slug)).toBeVisible({ timeout: 20_000 })
  await expect(e.locator('.tabs .seg').first().locator('button')).toHaveText(['Knowledge', 'Skills', 'Work Kits', 'Trash'], { timeout: 20_000 })
  await shot(e, 'f-kt-06-tabs-1280-en')
  expect(e.errors).toEqual([])
  await e.context().close()
  // the phone, light and dark: the tab row inside the screen, nothing sideways
  for (const theme of ['light', 'dark']) {
    const m = await open(browser, A, PHONE, { theme })
    await m.goto('/folders?tab=kits')
    await expect(row(m, KIT.slug)).toBeVisible({ timeout: 20_000 })
    const seg = m.locator('.tabs .seg').first()
    await inside(seg, 390, `tabs ${theme}`)
    for (const id of ['knowledge', 'skills', 'kits', 'trash']) await inside(m.locator(`[data-test="folder-tab-${id}"]`), 390, `${id} ${theme}`)
    await noSideways(m, `kits tab ${theme}`)
    await shot(m, `f-kt-06-tabs-390${theme === 'dark' ? '-dark' : ''}`)
    expect(m.errors).toEqual([])
    await m.context().close()
  }
  // (to the trash: 정하윤's 「회의록 모음」 in F-KT-07 takes the name — knowledge names are one per company)
  await trash(A, notes.slug)
})

test('F-KT-07 이미 있는 지식을 살펴보고 하나씩 바꾼다 — 편집자에게는 안내 줄이 없다', async ({ browser }) => {
  test.skip(BEFORE)
  test.setTimeout(300_000)
  // 정하윤's four knowledges as they were before this change (서하린 their editor)
  const sales = await knowledge(B, '영업 제안 키트', {
    'README.md': '# 영업 제안 키트\n',
    '.claude/agents/제안-검토.md': '---\nname: 제안-검토\ndescription: 제안서를 검토해요\n---\n# 제안 검토\n',
    '.claude/skills/제안서-쓰기/SKILL.md': '---\nname: 제안서-쓰기\ndescription: 제안서를 회사 양식으로 써요\n---\n# 제안서 쓰기\n',
    '.claude/skills/단가-찾기/SKILL.md': '---\nname: 단가-찾기\ndescription: 단가표에서 단가를 찾아요\n---\n# 단가 찾기\n',
  })
  const memo = await knowledge(B, '회의록-정리', { 'SKILL.md': MEMO_FIXED, '양식.md': MEMO_FORM })
  const notes = await knowledge(B, '회의록 모음', { '2026-12/1주차.md': '# 1주차 회의\n' })
  // 「skill-slide-msaschool」: taken from GitHub (synced) before this change — no type decided, none kept
  const gh = await S.api(B.token, '/folders/github', { method: 'POST', body: { url: MSA, name: 'skill-slide-msaschool', description: 'MSA 교육 슬라이드', mode: 'sync', type: 'knowledge' } })
  await waitFor(async () => (await folderRow(gh.id))?.settings?.origin?.state === 'done', 60_000, 'msaschool import')
  await indexed(gh.id, 2)
  await S.q(`update pro_folders set settings = settings - 'type_kept' - 'type_auto' where id=$1`, [gh.id])
  for (const f of [sales, memo, notes, gh]) await member(B, f, C, 'editor')
  // (the index found the agent assets: the list's suggestion reads them)
  await waitFor(async () => {
    const l = (await call(B, 'GET', '/folders')).body
    return ['kit', 'skill', 'skill'].join() === [sales, gh, memo].map((f) => l.find((x) => x.slug === f.slug)?.suggest || '-').join()
  }, 60_000, 'suggestions')
  // 서하린 (editor of all four): no line for her
  const c = await open(browser, C, DESK)
  await c.goto('/folders')
  await expect(row(c, sales.slug)).toBeVisible({ timeout: 20_000 })
  await c.waitForTimeout(1500)
  await expect(c.locator('[data-test="folder-type-suggest"]')).toHaveCount(0)
  await shot(c, 'f-kt-07-editor-1280')
  expect((await call(C, 'GET', '/folders')).body.filter((f) => f.suggest).length).toBe(0)
  await c.context().close()
  // 정하윤: 「구조로 보면 업무 키트 1개 · 스킬 2개인 지식이 있어요 — 살펴보기」
  const p = await open(browser, B, DESK)
  await p.goto('/folders')
  const line = p.locator('[data-test="folder-type-suggest"]')
  await expect(line).toContainText('구조로 보면 업무 키트 1개 · 스킬 2개인 지식이 있어요', { timeout: 20_000 })
  await expect(line.locator('[data-test="folder-type-suggest-open"]')).toHaveText('살펴보기')
  await shot(p, 'f-kt-07-suggest-1280')
  await line.locator('[data-test="folder-type-suggest-open"]').click()
  const review = p.locator('[data-test="folder-type-review"]')
  const rv = (f) => review.locator(`[data-test="folder-type-review-row"][data-slug="${f.slug}"]`)
  await expect(review.locator('[data-test="folder-type-review-row"]')).toHaveCount(3)
  await expect(rv(sales)).toHaveAttribute('data-suggest', 'kit')
  await expect(rv(sales).locator('[data-test="folder-type-review-why"]')).toHaveText('.claude 에 에이전트 1 · 스킬 2')
  for (const f of [gh, memo]) {
    await expect(rv(f)).toHaveAttribute('data-suggest', 'skill')
    await expect(rv(f).locator('[data-test="folder-type-review-why"]')).toHaveText('맨 위 SKILL.md')
  }
  await expect(rv(notes)).toHaveCount(0)
  await shot(p, 'f-kt-07-review-1280')
  await rv(sales).locator('[data-test="folder-type-review-kit"]').click()
  await expect(rv(sales)).toHaveCount(0, { timeout: 20_000 })
  await rv(gh).locator('[data-test="folder-type-review-skill"]').click()
  await expect(rv(gh)).toHaveCount(0, { timeout: 30_000 })
  await rv(memo).locator('[data-test="folder-type-review-keep"]').click()
  // the last one done: the sheet and the line go
  await expect(review).toHaveCount(0, { timeout: 20_000 })
  await expect(line).toHaveCount(0)
  await shot(p, 'f-kt-07-after-1280')
  // 영업 제안 키트 → 「업무 키트」 · skill-slide-msaschool → 「스킬」, the same item (its GitHub sync band as it was)
  expect((await folderRow(sales.id)).settings.template?.by).toBe(String(B.id))
  const s = await folderRow(gh.id)
  expect([s.slug, s.kind, s.settings.skill_name, s.settings.origin?.mode]).toEqual([gh.slug, 'skill', 'skill-slide-msaschool', 'sync'])
  expect((await folderRow(memo.id)).settings.type_kept?.by).toBe(String(B.id))
  await p.goto('/folders?tab=kits')
  await expect(row(p, sales.slug)).toBeVisible({ timeout: 20_000 })
  await p.goto('/folders?tab=skills')
  await expect(skillRowIn(p, 'skill-slide-msaschool')).toBeVisible({ timeout: 20_000 })
  await p.goto(`/folders/${enc(gh.slug)}`)
  await expect(p.locator('h1 [data-test="folder-skill-audience"]')).toHaveAttribute('data-audience', 'members', { timeout: 20_000 })
  await expect(p.locator('[data-test="folder-sync"]')).toBeVisible()
  await shot(p, 'f-kt-07-skill-sync-1280')
  // opened again: 회의록-정리 is not suggested any more (nor its band)
  await p.goto('/folders')
  await expect(row(p, memo.slug)).toBeVisible({ timeout: 20_000 })
  await p.waitForTimeout(1500)
  await expect(line).toHaveCount(0)
  expect((await call(B, 'GET', '/folders')).body.find((f) => f.slug === memo.slug).suggest ?? null).toBe(null)
  await p.goto(`/folders/${enc(memo.slug)}`)
  await expect(p.locator('[data-test="folder-file"][data-file="SKILL.md"]')).toBeVisible({ timeout: 20_000 })
  await expect(p.locator('[data-test="folder-type-offer"]')).toHaveCount(0)
  expect(p.errors).toEqual([])
  await p.context().close()
  // (to the trash: 윤가람's 「회의록-정리」 in F-KT-08 takes the name)
  for (const f of [memo, notes]) await trash(B, f.slug)
})

test('F-KT-08 맨 위 SKILL.md 에 description 이 없으면 스킬로 만들지 않는다 — 지식으로 올리고, 고친 뒤 바꾼다', async ({ browser }) => {
  test.skip(BEFORE)
  test.setTimeout(300_000)
  const p = await open(browser, A, DESK)
  await p.goto('/folders')
  await dropOn(p, '[data-test="folder-list"]', '회의록-정리', MEMO_NO_DESC)
  const sheet = sheetOf(p)
  await expect(sheet.locator('[data-test="type-evidence"]')).toHaveText('스킬이에요 — 맨 위 SKILL.md(회의록-정리)')
  await expect(sheet.locator('[data-test="type-pick-skill"]')).toHaveAttribute('aria-checked', 'true')
  await expect(sheet.locator('[data-test="drop-skill-problem"][data-problem="no_description"]')).toHaveText('front matter 에 description 이 없어요 — 에이전트가 언제 쓸지 알 수 없어요')
  await expect(sheet.locator('[data-test="drop-skill-fix"]')).toHaveText('SKILL.md 를 고친 뒤 다시 놓거나, 지식으로 올릴 수 있어요')
  await expect(sheet.locator('[data-test="drop-go"]')).toHaveText('스킬로 등록')
  await expect(sheet.locator('[data-test="drop-go"]')).toBeDisabled()
  await shot(p, 'f-kt-08-drop-sheet-1280')
  await sheet.locator('[data-test="type-pick-knowledge"]').click()
  await expect(sheet.locator('[data-test="drop-name"]')).toHaveValue('회의록-정리')
  await expect(sheet.locator('[data-test="drop-go"]')).toBeEnabled()
  await sheet.locator('[data-test="drop-go"]').click()
  await p.waitForURL(/\/folders\/[^/?#]+$/, { timeout: 30_000 })
  const slug = slugOf(p)
  const id = (await bySlug(slug)).id
  expect((await folderRow(id)).kind).toBe('managed')
  // its owner: 「이 지식은 스킬 구조예요 — 유형을 스킬로 바꿀까요?」 with why it cannot yet
  const offer = p.locator('[data-test="folder-type-offer"]')
  await expect(offer).toHaveAttribute('data-owner', '1', { timeout: 30_000 })
  await expect(offer).toContainText('이 지식은 스킬 구조예요 — 유형을 스킬로 바꿀까요?')
  await expect(offer).toHaveAttribute('data-problem', 'no_description')
  await expect(offer.locator('[data-test="folder-type-offer-problem"]')).toContainText('description')
  await expect(offer.locator('[data-test="folder-type-offer-go"]')).toBeDisabled()
  await shot(p, 'f-kt-08-offer-band-1280')
  // fixed (a description in its front matter) → it can be changed: the same item becomes the skill
  await upload(A, slug, 'SKILL.md', MEMO_FIXED)
  await waitFor(async () => { const o = (await call(A, 'GET', `/folders/${enc(slug)}`)).body.typeOffer; return o && !o.problem }, 60_000, 'offer without a problem')
  await p.reload()
  await expect(offer.locator('[data-test="folder-type-offer-problem"]')).toHaveCount(0, { timeout: 20_000 })
  await expect(offer.locator('[data-test="folder-type-offer-go"]')).toBeEnabled()
  await offer.locator('[data-test="folder-type-offer-go"]').click()
  const dlg = p.locator('[data-test="type-change"][data-action="skill"]')
  await expect(dlg).toBeVisible()
  await expect(dlg.locator('[data-test="type-change-lines"]')).toContainText('공개 범위는 「구성원」이에요')
  await shot(p, 'f-kt-08-type-change-1280')
  await dlg.locator('[data-test="type-change-ok"]').click()
  await expect(dlg).toHaveCount(0, { timeout: 30_000 })
  await expect(p.locator('h1 [data-test="folder-skill-audience"]')).toHaveAttribute('data-audience', 'members', { timeout: 20_000 })
  await shot(p, 'f-kt-08-skill-1280')
  const f = await folderRow(id)
  expect([f.slug, f.kind, f.settings.skill_name]).toEqual([slug, 'skill', '회의록-정리'])
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-KT-09 「템플릿」 낱말이 화면에 남지 않는다 — PC 1280 · 휴대폰 390 · 영어', async ({ browser }) => {
  test.skip(BEFORE)
  test.setTimeout(600_000)
  // 정하윤's kit 「제안서 템플릿」 (김서연 runs it), a process whose 영업 lane reads it
  const tpl = await knowledge(B, '제안서 템플릿', {
    '제안서 양식.md': PROPOSAL_FORM,
    'TEMPLATE.md': '---\ndescription: 제안서를 쓸 때 시작하는 업무 키트예요\noutputs: 산출물/\n---\n# 제안서\n',
    '.claude/skills/proposal-writer/SKILL.md': '---\nname: proposal-writer\ndescription: 제안서 양식으로 제안서 초안을 써요\n---\n1. 양식의 순서대로 써요.\n',
  }, '제안서를 쓸 때 시작해요')
  await S.api(B.token, `/folders/${tpl.slug}`, { method: 'PATCH', body: { template: true } })
  await member(B, tpl, D, 'runner')
  const { QUOTE_DEF } = await import(path.join(REPO, 'server/test/fixtures/classicQuote.mjs'))
  await S.q(`insert into proc_def (id, name, definition, tenant_id, type, isdeleted, saved_at) values ($1,$2,$3,$4,'bpmn',false, now() - interval '30 days')`, ['kt_quote', '견적 요청 처리', QUOTE_DEF(), TENANT])
  for (const [role, who] of [['영업', B], ['재무', D], ['대표', B]]) await S.q(`insert into pro_role_assignments (tenant_id, proc_def_id, role, user_id) values ($1,'*',$2,$3)`, [TENANT, role, who.id])
  const job = await S.api(B.token, '/ontology/classic/apply', { method: 'POST', body: { ids: ['kt_quote'] } })
  const j = await waitFor(async () => { const x = await S.api(B.token, `/ontology/jobs/${job.job}`); return x.status !== 'running' ? x : null }, 90_000, 'classic apply')
  expect(j.status, JSON.stringify(j)).toBe('done')
  const KEY = j.detail.results[0].proc
  await S.api(B.token, `/ontology/processes/${enc(KEY)}/lanes`, { method: 'PUT', body: { role: '영업', scope: 'process', mode: 'draft', agents: ['onto'], folders: [{ folderId: tpl.id }] } })

  // ---- 김서연 (PC 1280): the kit's screen → 「이 키트로 일 시작」 → the workspace bar · its screen · 「원본에 반영 요청」 ----
  const d = await open(browser, D, DESK)
  await d.goto(`/folders/${enc(tpl.slug)}`)
  const band = d.locator('[data-test="folder-template"]')
  await expect(band).toBeVisible({ timeout: 20_000 })
  await expect(d.locator('h1 [data-test="folder-template-badge"]')).toHaveText('업무 키트')
  await expect(d.locator('[data-test="folder-template-start"]')).toHaveText('이 키트로 일 시작')
  await noTemplateWord(band, { where: 'kit band' })
  await noTemplateWord(d.locator('h1'), { where: 'kit title' })
  await shot(d, 'f-kt-09-kit-1280')
  await d.locator('[data-test="folder-template-start"]').click()
  await d.locator('[data-test="folder-template-name"] input').fill('가나정밀 3분기 제안')
  await d.locator('[data-test="folder-template-go"]').click()
  await expect(d).toHaveURL(/\/projects\/[0-9a-f-]{36}$/, { timeout: 30_000 })
  const project = d.url().split('/').pop()
  const bar = d.locator('[data-test="project-workspace-bar"]')
  await expect(bar).toContainText('업무 키트', { timeout: 20_000 })
  await expect(bar).toContainText('전용 작업 공간 · 바뀐 것 없음')
  // a turn fixes the kit's form in this project's workspace (the deepagents stand-in)
  await box(d).fill('양식의 회사 주소가 옛 주소예요. 새 주소로 고쳐 줘')
  await box(d).press('Enter')
  await expect(d.locator('.row.r-agent').filter({ hasText: '양식의 회사 주소를 새 주소로 고쳤어요' }).first()).toBeVisible({ timeout: 90_000 })
  await expect(bar).toContainText(/전용 작업 공간 · 바뀐 것 \d+건/, { timeout: 30_000 })
  await noTemplateWord(bar, { where: 'workspace bar' })
  await expect(bar.locator('[data-test="project-propose"]')).toHaveAttribute('title', '업무 키트에서 온 파일 중 고친 것만 원본에 보내요')
  await shot(d, 'f-kt-09-workspace-bar-1280')
  // the workspace's own screen: 「업무 키트 「제안서 템플릿」의 …」 · 「키트 파일」
  await bar.locator('[data-test="project-workspace-open"]').click()
  const ws = d.locator('[data-test="variation-workspace"]')
  await expect(ws).toContainText('업무 키트 「제안서 템플릿」', { timeout: 20_000 })
  await expect(d.locator('[data-test="variation-file-kind"]').first()).toHaveText('키트 파일')
  await noTemplateWord(ws, { where: 'workspace note' })
  await noTemplateWord(d.locator('.cols aside.side'), { where: 'workspace files' })
  await shot(d, 'f-kt-09-workspace-1280')
  // 「원본에 반영 요청」 sheet
  await d.goto(`/projects/${project}`)
  await d.locator('[data-test="project-propose"]').click()
  const ps = d.locator('[data-test="propose-sheet"]')
  await expect(ps.locator('[data-test="propose-file"]')).toHaveAttribute('data-file', '제안서 양식.md', { timeout: 20_000 })
  await noTemplateWord(ps, { where: 'propose sheet' })
  await ps.locator('textarea').fill('회사 주소가 옛 주소라 새 주소로 바꿨어요')
  await shot(d, 'f-kt-09-propose-1280')
  await ps.locator('[data-test="propose-send"]').click()
  await expect(ps).toHaveCount(0, { timeout: 20_000 })
  expect(d.errors).toEqual([])
  await d.context().close()

  // ---- 정하윤 (PC 1280): the merge request's notice · the chat's project card · the lane sheet · the simulation ----
  const [n] = await S.q(`select title from notifications where tenant_id=$1 and user_id=$2 and type='folder_request'`, [TENANT, B.id])
  expect(n.title).toBe('김서연님이 업무 키트 「제안서 템플릿」에 반영을 요청했어요')
  // (the chat's 「프로젝트로 시작」 card, as the server leaves it — one offered with its kit pick, one made from the kit)
  const th = (await S.q(`select id from pro_threads where user_id=$1 and kind='chat' order by created_at limit 1`, [B.id]))[0]?.id
    || (await S.q(`insert into pro_threads(user_id, kind, title) values ($1, 'chat', '채팅') returning id`, [B.id]))[0].id
  const cards = [
    { state: 'offered', title: '가나정밀 4분기 제안', intent: '4분기 제안서 초안을 만든다', background: '채팅에서 이야기한 제안 준비', deliverables: ['제안서 초안'],
      templates: [{ slug: tpl.slug, name: '제안서 템플릿', why: '제안서 양식과 제안서를 쓰는 스킬이 있어요' }] },
    { state: 'made', title: '가나정밀 3분기 제안', template: { slug: tpl.slug, name: '제안서 템플릿' }, project: { id: project, title: '가나정밀 3분기 제안' } },
  ]
  let t0 = Date.now() - 60_000
  for (const content of cards) await S.q(`insert into pro_messages(thread_id, role, kind, content, created_at) values ($1, 'agent', 'project_offer', $2, to_timestamp($3/1000.0))`, [th, content, t0 += 1000])
  const p = await open(browser, B, DESK)
  await p.goto('/chat')
  const notice = p.locator('[data-test="notice-card"]').filter({ hasText: '김서연님이 업무 키트' })
  await expect(notice).toBeVisible({ timeout: 30_000 })
  await noTemplateWord(notice, { where: 'notice' })
  await shot(p, 'f-kt-09-notice-1280')
  const offered = p.locator('[data-test="project-offer"][data-state="offered"]').first()
  await expect(offered.locator('[data-test="offer-templates"]')).toContainText('업무 키트 추천', { timeout: 30_000 })
  await expect(offered.locator('[data-test="offer-template"] .tag')).toHaveText('업무 키트')
  await expect(offered.locator('[data-test="offer-template-none"]')).toContainText('업무 키트 없이 시작해요')
  await noTemplateWord(offered, { where: 'offer card' })
  const made = p.locator('[data-test="project-offer"][data-state="made"]')
  await expect(made.locator('[data-test="offer-started-from"]')).toHaveText('업무 키트 「제안서 템플릿」으로 시작해요')
  await noTemplateWord(made, { where: 'made card' })
  await offered.scrollIntoViewIfNeeded()
  await shot(p, 'f-kt-09-offer-card-1280')
  // the process's 영업 lane: 「키트 1」 on its badge, 「이 레인의 업무 키트」 in its sheet
  await p.goto(`/process-map?proc=${enc(KEY)}&view=bpmn`)
  await expect(p.locator('.bpmn[data-ready="1"]')).toBeVisible({ timeout: 30_000 })
  const laneId = await p.locator('[data-testid=bpmn-lane][data-role="영업"]').getAttribute('data-element-id')
  const badge = p.locator(`[data-testid=bpmn-badge][data-element="${laneId}"]:visible`).first()
  await expect(badge).toContainText('키트 1')
  await noTemplateWord(badge, { where: 'lane badge' })
  await badge.click()
  const lane = p.locator('[data-testid=onto-lane-sheet][data-role="영업"]')
  await expect(lane).toBeVisible()
  await expect(lane.getByTestId('onto-lane-folders')).toContainText('제안서 템플릿')
  await expect(lane).toContainText('이 레인의 업무 키트')
  await expect(lane).toContainText('프로세스 전체 업무 키트')
  await expect(lane.getByTestId('onto-lane-folder-add')).toHaveText('＋ 업무 키트')
  await noTemplateWord(lane, { where: 'lane sheet' })
  await shot(p, 'f-kt-09-lane-sheet-1280')
  // the simulation: the step of the 영업 lane says 「업무 키트 · 제안서 템플릿」
  await p.reload()
  await expect(p.locator('.bpmn[data-ready="1"]')).toBeVisible({ timeout: 30_000 })
  await p.getByTestId('onto-bpmn-sim').click()
  const sim = p.locator('[data-testid=onto-sim-panel][data-mode=sim]')
  await expect(sim).toBeVisible()
  await sim.getByTestId('onto-sim-amount').fill('500')
  const answered = p.waitForResponse((r) => r.url().includes('/simulate') && r.request().method() === 'POST')
  await sim.getByTestId('onto-sim-run').click()
  await answered
  await sim.locator('[data-testid=onto-sim-step][data-task="견적서 작성"]').click()
  const det = sim.getByTestId('onto-sim-detail')
  await expect(det.locator('.dh b')).toHaveText('견적서 작성')
  await expect(det.locator('dt').filter({ hasText: /^업무 키트$/ })).toHaveCount(1)
  await expect(det).toContainText('제안서 템플릿')
  await noTemplateWord(sim, { where: 'simulation' })
  await shot(p, 'f-kt-09-simulation-1280')
  expect(p.errors).toEqual([])
  await p.context().close()

  // ---- English (1280): 「Work kit」 · 「Start work with this kit」, no "Template" ----
  const e = await open(browser, B, DESK, { lang: 'en' })
  await e.goto(`/folders/${enc(tpl.slug)}`)
  const eb = e.locator('[data-test="folder-template"]')
  await expect(e.locator('[data-test="folder-template-start"]')).toHaveText('Start work with this kit', { timeout: 20_000 })
  await expect(e.locator('h1 [data-test="folder-template-badge"]')).toHaveText('Work kit')
  await noTemplateWord(eb, { en: true, where: 'kit band (en)' })
  await noTemplateWord(e.locator('h1'), { en: true, where: 'kit title (en)' })
  await shot(e, 'f-kt-09-kit-1280-en')
  await e.context().close()
  const de = await open(browser, D, DESK, { lang: 'en' })
  await de.goto(`/projects/${project}`)
  const ebar = de.locator('[data-test="project-workspace-bar"]')
  await expect(ebar).toContainText('Work kit', { timeout: 20_000 })
  await noTemplateWord(ebar, { en: true, where: 'workspace bar (en)' })
  await shot(de, 'f-kt-09-workspace-bar-1280-en')
  await de.context().close()

  // ---- the phone (390): the bar and the sheet on the screen, the same words ----
  for (const theme of ['light', 'dark']) {
    const m = await open(browser, D, PHONE, { theme })
    await m.goto(`/projects/${project}`)
    const mb = m.locator('[data-test="project-workspace-bar"]')
    await expect(mb).toContainText('업무 키트', { timeout: 20_000 })
    await noSideways(m, `project ${theme}`)
    await inside(mb, 390, `bar ${theme}`)
    await noTemplateWord(mb, { where: `bar 390 ${theme}` })
    await shot(m, `f-kt-09-workspace-bar-390${theme === 'dark' ? '-dark' : ''}`)
    await mb.locator('[data-test="project-propose"]').click()
    const sb = m.locator('[data-test="propose-sheet"] .box')
    await expect(sb).toBeVisible()
    await inside(sb, 390, `propose ${theme}`)
    await noTemplateWord(m.locator('[data-test="propose-sheet"]'), { where: `propose 390 ${theme}` })
    await shot(m, `f-kt-09-propose-390${theme === 'dark' ? '-dark' : ''}`)
    expect(m.errors).toEqual([])
    await m.context().close()
  }
})

test('F-KT-10 대화 · 프로젝트에 붙어 있어도 유형이 바뀌고, 붙은 것은 그대로 동작한다 — PC 1280 · 휴대폰 390', async ({ browser }) => {
  test.skip(BEFORE)
  test.setTimeout(300_000)
  const NAME = '가나정밀 견적 안내'
  const SK_NAME = '견적-안내'
  const f = await knowledge(B, NAME, {
    'SKILL.md': `---\nname: ${SK_NAME}\ndescription: 가나정밀 견적 요청에 회사 양식으로 답해요\n---\n# 견적 안내\n\n1. 양식.md 를 따라요.\n`,
    '양식.md': '# 견적 안내 양식\n\n- 품목\n- 납기\n',
  })
  await member(B, f, D, 'editor')
  // 김서연's chat refers to it; 정하윤's project 「가나정밀 3분기 견적」 works in it
  const [main] = await S.api(D.token, '/threads')
  await S.api(D.token, `/threads/${main.id}/folder`, { method: 'POST', body: { folder: f.slug } })
  const pj = await S.api(B.token, '/threads', { method: 'POST', body: { folder: f.slug, text: '가나정밀 3분기 견적' } })
  const links = () => S.q('select thread_id::text, folder_id::text, mode from pro_thread_folders where folder_id=$1 order by thread_id', [f.id])
  const before = await links()
  expect(before.map((l) => l.mode).sort()).toEqual(['project', 'ref'])
  // 정하윤 changes its type from the item's band — nothing stands in the way, and the dialog says what stays
  const p = await open(browser, B, DESK)
  await p.goto(`/folders/${f.slug}`)
  const offer = p.locator('[data-test="folder-type-offer"]')
  await expect(offer).toHaveAttribute('data-owner', '1', { timeout: 30_000 })
  await expect(offer.locator('[data-test="folder-type-offer-problem"]')).toHaveCount(0)
  await offer.locator('[data-test="folder-type-offer-go"]').click()
  const dlg = p.locator('[data-test="type-change"][data-action="skill"]')
  await expect(dlg).toBeVisible()
  await expect(dlg.locator('[data-test="type-change-lines"]')).toContainText('이미 붙은 대화 · 프로젝트 · 회의 자료, 이 지식을 읽는 참조 자리 · 프로세스 레인, 열린 작업본은 그대로 이어지고 그대로 동작해요')
  await shot(p, 'f-kt-10-type-change-1280')
  await dlg.locator('[data-test="type-change-ok"]').click()
  await expect(dlg).toHaveCount(0, { timeout: 30_000 })
  await expect(p.locator('h1 [data-test="folder-skill-audience"]')).toHaveAttribute('data-audience', 'members', { timeout: 20_000 })
  await shot(p, 'f-kt-10-skill-1280')
  const row = await folderRow(f.id)
  expect([row.slug, row.kind, row.settings.skill_name]).toEqual([f.slug, 'skill', SK_NAME])
  // nothing that used it was detached or re-pointed
  expect(await links()).toEqual(before)
  // the project still works in it — its room's knowledge bar, as before
  await p.goto(`/projects/${pj.id}`)
  const bar = p.locator('[data-testid="project-folder-bar"]')
  await expect(bar).toContainText(NAME, { timeout: 20_000 })
  await shot(p, 'f-kt-10-project-1280')
  expect(p.errors).toEqual([])
  await p.context().close()
  // 김서연's chat still has it attached — the chip, on the PC and on a phone
  const d = await open(browser, D, DESK)
  await d.goto('/chat')
  await expect(d.locator('[data-testid="chat-folder-chip"]')).toContainText(NAME, { timeout: 20_000 })
  await shot(d, 'f-kt-10-chat-chip-1280')
  expect(d.errors).toEqual([])
  await d.context().close()
  const m = await open(browser, D, PHONE)
  await m.goto('/chat')
  await expect(m.locator('[data-testid="chat-folder-chip"]')).toContainText(NAME, { timeout: 20_000 })
  await noSideways(m, 'chat chip 390')
  await shot(m, 'f-kt-10-chat-chip-390')
  expect(m.errors).toEqual([])
  await m.context().close()
  // and she still reads its files
  expect((await call(D, 'GET', `/folders/${enc(f.slug)}/file?path=${encodeURIComponent('양식.md')}`)).status).toBe(200)
  // 김서연 (editor) writes it as she did when it was knowledge (user 12-12 (나)): the page's 「올리기 ▾」 and drop zone, a file uploaded, and a
  // file put into it from a chat (another knowledge's file) — all 2xx
  const e = await open(browser, D, DESK)
  await e.goto(`/folders/${f.slug}`)
  await expect(e.locator('[data-test="folder-add-menu"]')).toBeVisible({ timeout: 20_000 })
  await expect(e.locator('[data-test="folder-drop-hint"]')).toBeVisible()
  await upload(D, f.slug, '김서연 메모.md', '# 납기 메모\n')
  const notes = await knowledge(D, '김서연 참고', { '납기.md': '# 납기\n' })
  const put = await call(D, 'POST', `/folders/${enc(f.slug)}/drop`, { items: [{ src: 'folder', slug: notes.slug, path: '납기.md' }] })
  expect(put.status).toBe(200)
  expect(put.body.items.map((x) => x.ok)).toEqual([true])
  await e.reload()
  await expect(e.locator('[data-test="folder-file"][data-file="김서연 메모.md"]')).toBeVisible({ timeout: 20_000 })
  await expect(e.locator('[data-test="folder-file"][data-file="납기.md"]')).toBeVisible()
  await shot(e, 'f-kt-10-editor-upload-1280')
  expect(e.errors).toEqual([])
  await e.context().close()
  expect((await folderRow(f.id)).kind).toBe('skill')
})
