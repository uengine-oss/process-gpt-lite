// 열어 둔 문서에서 바로 고치기 · 고른 부분을 칩으로 AI 에 전달 (2026-12-05 화면 녹화 — 채팅 옆 편집기에 강의 계획 .md 를 「대화와 연결됨」으로 열어 둔
// 채 일을 시켰더니 결과가 별도 판 카드로 오고 열린 편집 화면은 그대로였다(답: 「열려 있는 편집 화면에는 바로 반영되지 않을 수 있어요」). 참고 자료
// 목록의 두 항목을 골라 「이 부분도 링크를 걸어줘」 했더니 칩도 없고 AI 에도 가지 않아, 방금 만든 표를 고쳤다). 스펙 openspec/specs/office-live-edit,
// 변경 openspec/changes/open-doc-live-edit-selection.
//   F-OA-11 마크다운을 열어 둔 채 「주차별 계획에 6주차 회고를 더해 줘」 → 에이전트가 라이브 MCP 로 그 목록을 고침 → 열린 편집기에 바로(고친 곳 잠깐
//           노랗게), 같은 이름의 작업실 파일은 새 카드가 되지 않음, 새 판 띠 없음
//   F-OA-12 목록 두 항목을 끌어 고르면 칩 「@5. 참고 자료 · 목록 2항목 "…"」 → 「이 부분도 링크를 걸어줘」 → 턴에 그 블록 · 고른 글 → 두 항목에만 링크
//   F-OA-13 엑셀에서 범위를 고르면 칩 「@Sheet1!B2:C3 "…"」(시트 · 범위 · 값), 보내면 턴에 cells · sheet
//   F-OA-14 AI 가 읽은 뒤 사람이 그 목록을 고치면 AI 의 고침은 들어가지 않고(에이전트에 「그 사이 사람이 문서를 고쳐서」), 다시 읽고 고치면 들어감 —
//           사람의 글은 그대로. 사람이 다른 문단을 쓰는 동안에는 AI 의 고침이 바로 들어감
//   F-OA-15 사람이 쓴 뒤 AI 가 고치면, 편집기의 되돌리기(⌘Z) 한 번에 AI 의 고침만 되돌아감(사람의 글은 남음) → 저장하면 카드가 그 판을 가리킴
//   F-OA-16 바로 고칠 수 없는 형식(.txt): 머리줄 「대화와 연결됨 · 새 판으로 고쳐요」, 에이전트 안내는 「새 판으로」, 턴의 같은 이름 카드 → 띠 「AI가 이
//           문서의 새 판을 만들었어요」 → 저장 안 한 고침이 있으면 「저장하고 바꾸기 · 내 고침 버리고 바꾸기 · 취소」 → 바꾸면 새 판이 열림
//   F-OA-17 390px 휴대폰(밝은 · 밤): 마크다운에서 고르면 문서 위 다이얼에 같은 칩, 화면 밖으로 넘치지 않음 — 다이얼 안내도 형식대로(.txt 는 새 판)
//   F-OA-18 같은 문서를 두 탭에 열고 한 탭에서 보내면 그 탭의 편집기만 고침(턴에 여는 번호 opening)
//   F-OA-19 머리줄: .md · .xlsx 는 「대화와 연결됨」, .txt 는 「대화와 연결됨 · 새 판으로 고쳐요」
// 실제 이음오피스 편집기(office-host 를 이 시험이 따로 띄움 — RT_OFFICE_HOST_DIR, lib/officeHost.js; 마크다운 라이브 세션이 든 빌드),
// 자기 스택(lib/localStack.js: 테넌트 open-doc-live, 8960~ · 5360~), 가짜 deepagents 겸 가짜 맥락 라우터(이 파일 — 실제 Lite 의
// /mcp/ieumoffice-live-editor 를 사용자 토큰으로 부름). 모델 없음. 사람 이름은 지어낸 것이다(한서윤).
//   RT_OFFICE_HOST_DIR=/path/to/process-gpt-office-host  cd e2e && npx playwright test --project=feature tests/feature/open-doc-live-edit.spec.js
//   RT_ODL_PORTS=<BFF>,<Vite>,<office host>,<fakes> — where this run's servers start (default 8960,5360,5400,8965)
import { test, expect } from '@playwright/test'
import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import { startStack, freePort, waitFor, REPO, SERVER } from '../../lib/localStack.js'
import { startOfficeHost, officeHostDir } from '../../lib/officeHost.js'
import { XLSX, MIME } from '../../lib/seed.js'

test.use({ channel: 'chromium' })
test.describe.configure({ mode: 'serial' })
const TENANT = 'open-doc-live'
const SHOTS = path.join(REPO, 'openspec/specs/office-live-edit/e2e/results')
const [API_FROM, WEB_FROM, HOST_FROM, FAKE_FROM] = (process.env.RT_ODL_PORTS || '8960,5360,5400,8965').split(',').map(Number)
const DESK = { viewport: { width: 1440, height: 900 }, locale: 'ko-KR' }
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'ko-KR' }
const MD = '강의계획서.md'
const SYLLABUS = [
  '# 강의 계획서', '', '이 강의는 다섯 주 동안 진행한다.', '',
  '## 3. 주차별 계획', '', '- 1주차: 문제 정의', '- 2주차: 자료 조사', '- 3주차: 설계', '- 4주차: 구현', '- 5주차: 발표', '',
  '## 4. 장비 구분', '', '| 구분 | 장비 |', '| --- | --- |', '| 실습 | 노트북 |', '| 발표 | 프로젝터 |', '',
  '## 5. 참고 자료', '', '- 공식 문서 안내서', '- 온라인 강의 A', '- 온라인 강의 B', '',
].join('\n')
const WEEKS = ['1주차: 문제 정의', '2주차: 자료 조사', '3주차: 설계', '4주차: 구현', '5주차: 발표']
const TXT = '회의메모.txt'
let S, host, fake, SY

// ---- the fake deepagents and context router ----
const { PGPT_ROOT } = await import(path.join(SERVER, 'lib/paths.js'))
const workspace = () => path.join(PGPT_ROOT, 'services/deepagents/workspace', TENANT)
const agent = { bodies: [], calls: [], mode: 'insert', read: null, gate: null }
const deferred = () => { let ok; const p = new Promise((r) => { ok = r }); p.ok = ok; return p }
const textOf = (r) => (r?.content || []).filter((c) => c.type === 'text').map((c) => c.text).join('\n')
async function mcp(jwt, name, args = {}) {
  const r = await fetch(`http://127.0.0.1:${S.apiPort}/mcp/ieumoffice-live-editor`, {
    method: 'POST', headers: { Authorization: `Bearer ${jwt}`, 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } }),
  })
  const t = await r.text()
  let b
  try { b = JSON.parse(t) } catch { b = JSON.parse(/^data: (.*)$/m.exec(t)[1]) }
  const result = b.result || { isError: true, content: [{ type: 'text', text: JSON.stringify(b.error) }] }
  agent.calls.push({ name, args, result })
  return result
}
// what the chat sent about the selection (src/docSelection.js mentionContext): the JSON after the chip's label
const selectionIn = (message) => {
  const line = String(message).split('\n').find((l) => l.includes('골라 둔 부분이에요'))
  return line ? JSON.parse(line.slice(line.indexOf('= {') + 2, line.lastIndexOf('})') + 1)) : null
}
// the session this message is about: the opening the hint names (the page it came from), else the file's
const sessionFor = async (jwt, message, file) => {
  const opening = /opening 이 '([\w-]+)' 인 세션/.exec(message)?.[1] || null
  let doc = null
  await waitFor(async () => {
    const docs = JSON.parse(textOf(await mcp(jwt, 'office_live_documents')) || '{}').documents || []
    doc = docs.find((d) => d.ready && d.file_name === file && (!opening || d.opening === opening))
    return !!doc
  }, 30000, 'open document')
  return { doc, opening }
}
// the outline's block number of the first block after a heading (office-host page-live.mjs: "N | kind | preview")
const blockAfter = (outline, heading) => {
  const lines = String(outline).split('\n').map((l) => /^(\d+) \| (\S+) \| (.*)$/.exec(l)).filter(Boolean)
  const h = lines.findIndex((m) => m[3].includes(heading))
  return Number(lines[h + 1][1])
}
const sse = (res, obj, ev) => res.write(`${ev ? `event: ${ev}\n` : ''}data: ${JSON.stringify(obj)}\n\n`)
// a file in the agent's workroom, told as deepagents tells one (file_artifact) — the same file name as the open one
function workroomFile(res, conv, name, body) {
  const at = path.join(workspace(), '.bpmn', conv, name)
  fs.mkdirSync(path.dirname(at), { recursive: true })
  fs.writeFileSync(at, body)
  sse(res, { type: 'file_artifact', name, path: `/workspace/.bpmn/${conv}/${name}`, ext: name.split('.').pop() })
}
const LIST_AFTER = ['- 1주차: 문제 정의', '- 2주차: 자료 조사', '- 3주차: 설계', '- 4주차: 구현', '- 5주차: 발표', '- 6주차: 회고'].join('\n')
async function agentTurn(body, res) {
  const conv = body.conversation_id || `conv-${Date.now()}`
  sse(res, { conversation_id: conv }, 'metadata')
  const jwt = body.user_jwt
  const keep = setInterval(() => res.write(': waiting\n\n'), 2000)
  const say = (t) => sse(res, { type: 'token', content: t })
  try {
    if (agent.mode === 'version') {
      // a format the agent does not edit in place: the same file, a new version in its workroom (as its hint says)
      workroomFile(res, conv, TXT, '회의 메모\n\n- 다음 회의: 금요일 10시\n- 담당: 한서윤\n')
      say(`'${TXT}' 의 새 판을 만들었어요. 열린 편집기에서 「이 판으로 바꾸기」로 볼 수 있어요.`)
      return
    }
    if (agent.mode === 'cells') { say('고른 범위를 확인했어요.'); return }
    const { doc } = await sessionFor(jwt, body.message, MD)
    const read = async () => JSON.parse(textOf(await mcp(jwt, 'office_live_read', { session_id: doc.session_id })))
    const apply = async (ops) => mcp(jwt, 'office_live_apply_ops', { session_id: doc.session_id, ops })
    if (agent.mode === 'insert') {
      const r = await read()
      const list = blockAfter(r.text, '3. 주차별 계획')
      await apply([{ op: 'replaceBlocks', target: { start: list, end: list }, markdown: LIST_AFTER }])
      // (the agent also wrote its workroom copy of the same file — what made the new card in the recording)
      workroomFile(res, conv, MD, `${SYLLABUS}\n- 6주차: 회고\n`)
      say('주차별 계획에 6주차 회고를 더했어요.')
      return
    }
    if (agent.mode === 'link') {
      const sel = selectionIn(body.message)
      await read()
      const target = { start: sel.blockIndex, end: sel.blockEnd ?? sel.blockIndex }
      const r = await apply([
        { op: 'setLink', target, find: '온라인 강의 A', href: 'https://example.com/a' },
        { op: 'setLink', target, find: '온라인 강의 B', href: 'https://example.com/b' },
      ])
      say(r.isError ? `링크를 걸지 못했어요: ${textOf(r)}` : '고르신 두 항목에 링크를 걸었어요.')
      return
    }
    if (agent.mode === 'stale') {
      // read, then the person types (the test, released by agent.read); then the edit by the number it read
      const r = await read()
      const refs = blockAfter(r.text, '5. 참고 자료')
      agent.read?.ok(refs)
      await agent.gate
      const ops = [{ op: 'setLink', target: { start: refs, end: refs }, find: '온라인 강의 A', href: 'https://example.com/a' }]
      let out = await apply(ops)
      if (out.isError) {
        // as its hint says: read again, the current numbers
        const again = await read()
        const now = blockAfter(again.text, '5. 참고 자료')
        out = await apply([{ ...ops[0], target: { start: now, end: now } }])
      }
      say(out.isError ? '고치지 못했어요.' : '온라인 강의 A 에 링크를 걸었어요.')
      return
    }
    if (agent.mode === 'tab') {
      const r = await read()
      const list = blockAfter(r.text, '3. 주차별 계획')
      await apply([{ op: 'replaceBlocks', target: { start: list, end: list }, markdown: LIST_AFTER }])
      say('이 탭의 문서에 6주차를 더했어요.')
      return
    }
  } catch (e) {
    say(`(가짜 에이전트 오류: ${e.message})`)
  } finally { clearInterval(keep); res.end() }
}
function startFake(port) {
  const srv = http.createServer((req, res) => {
    let raw = ''
    req.on('data', (c) => { raw += c })
    req.on('end', async () => {
      if (!req.url.endsWith('/chat/stream')) { res.writeHead(200, { 'content-type': 'application/json' }); return res.end(req.url.endsWith('/chat/stop') ? '{"stopped":false}' : '{}') }
      let body = {}
      try { body = JSON.parse(raw) } catch { /* not json */ }
      res.writeHead(200, { 'content-type': 'text/event-stream' })
      // (the router, when asked: the conversation the chat named stays)
      if (body.metadata?.auto_route) {
        const conv = body.conversation_id || 'conv-new'
        sse(res, { conversation_id: conv, routing: { action: 'continue', conversation_id: conv, context: { title: '강의 계획서' } } }, 'metadata')
        agent.bodies.push(body)
        return agentTurn({ ...body, conversation_id: conv }, res)
      }
      agent.bodies.push(body)
      return agentTurn(body, res)
    })
  })
  return new Promise((ok, no) => srv.once('error', no).listen(port, '127.0.0.1', () => ok(srv)))
}

// ---- the page ----
async function page(browser, who, opts = DESK, { theme = 'light' } = {}) {
  const ctx = await browser.newContext({ ...opts, baseURL: S.web })
  await ctx.addInitScript(([s, th]) => {
    if (window.top !== window) return
    localStorage.setItem('pgpt-pro-session', s)
    localStorage.setItem('pgpt-pro-theme', th)
  }, [JSON.stringify(who.session), theme])
  const p = await ctx.newPage()
  p.errors = []
  p.on('pageerror', (e) => p.errors.push(String(e?.message || e)))
  return p
}
const shot = async (p, name) => { await p.waitForTimeout(500); await p.screenshot({ path: path.join(SHOTS, `${name}.png`) }) }
const frame = (p) => p.frameLocator('.oef iframe.frm')
const pm = (p) => frame(p).locator('.ProseMirror').first()
const chip = (p) => p.locator('[data-test=doc-selection-chip]').first()
const badge = (p) => p.locator('.oef [data-testid=oef-live]')
const box = (p) => p.locator('.center .composer textarea').first()
const li = (p, text) => pm(p).locator('li', { hasText: text }).first()
// the open editor's own document (the tiptap editor on its root): its markdown-free words, per top-level block
const blocksOf = (p) => pm(p).evaluate((el) => { const out = []; el.editor.state.doc.forEach((n) => out.push(`${n.type.name}|${n.textContent}`)); return out })

// the person's main chat: a request, an answer in 「강의 계획서」, the document's card
async function seed(who, { name = MD, mime = 'text/markdown', body = SYLLABUS, conv = 'conv-syllabus' } = {}) {
  const main = (await S.api(who.token, '/threads'))[0]
  await S.q('delete from pro_messages where thread_id=$1', [main.id])
  await S.q('update pro_threads set conversation_id=null, status=null where id=$1', [main.id])
  const r = await fetch(`http://127.0.0.1:${S.apiPort}/api/attachments`, { method: 'POST', headers: { Authorization: `Bearer ${who.token}`, 'Content-Type': mime, 'X-File-Name': encodeURIComponent(name) }, body })
  expect(r.status).toBe(200)
  const up = await r.json()
  let t = Date.now() - 10_000
  const add = (role, kind, content) => S.q(`insert into pro_messages(thread_id, role, kind, content, created_at) values ($1,$2,$3,$4, to_timestamp($5/1000.0)) returning id`, [main.id, role, kind, content, t += 1000])
  await add('user', 'text', { text: '강의 계획서를 만들어 줘' })
  await add('agent', 'text', { text: '강의 계획서를 만들었어요.', context: { title: '강의 계획서', action: 'new', conversationId: conv } })
  const [card] = await add('agent', 'file', { name, url: up.url })
  return { main, card: card.id, url: up.url }
}
async function openDoc(p, name = MD, { phone = false } = {}) {
  await p.goto('/chat')
  if (phone) await p.locator('header.top .seg button', { hasText: '채팅' }).click()
  await p.locator('button.file', { hasText: name }).first().click()
  await expect(p.locator('.oef iframe.frm')).toHaveAttribute('src', /assistant=parent/)
  await expect(badge(p)).toBeVisible({ timeout: 60_000 })
}
// select from the first letter of one text to the last letter of another, the way a person drags (a phone: a tap, then Shift+←)
async function drag(p, fromText, toText) {
  const r = await pm(p).evaluate((root, [a, b]) => {
    const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
    let s = null, e = null
    for (let n = w.nextNode(); n; n = w.nextNode()) {
      if (!s && n.data.includes(a)) s = { n, o: n.data.indexOf(a) }
      if (n.data.includes(b)) e = { n, o: n.data.indexOf(b) + b.length }
    }
    // (below the fold in a long document: bring it to the middle first, as a person scrolls to it)
    s.n.parentElement.scrollIntoView({ block: 'center' })
    const one = (x, o, end) => { const rg = document.createRange(); rg.setStart(x, o); rg.setEnd(x, o); const rc = rg.getClientRects()[0] || x.parentElement.getBoundingClientRect(); return { x: end ? rc.right - 1 : rc.left + 1, y: rc.top + rc.height / 2 } }
    return { a: one(s.n, s.o, false), b: one(e.n, e.o, true) }
  }, [fromText, toText])
  const off = await p.locator('.oef iframe.frm').boundingBox()
  await p.mouse.move(off.x + r.a.x, off.y + r.a.y)
  await p.mouse.down()
  await p.mouse.move(off.x + (r.a.x + r.b.x) / 2, off.y + (r.a.y + r.b.y) / 2, { steps: 4 })
  await p.mouse.move(off.x + r.b.x, off.y + r.b.y, { steps: 4 })
  await p.mouse.up()
}
// type at the end of a block's words, as a person does (a click there, then keys)
async function typeAtEnd(p, text, words) {
  const at = await pm(p).evaluate((root, t) => {
    const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
    for (let n = w.nextNode(); n; n = w.nextNode()) {
      if (n.data.includes(t)) { n.parentElement.scrollIntoView({ block: 'center' }); const rg = document.createRange(); const o = n.data.indexOf(t) + t.length; rg.setStart(n, o); rg.setEnd(n, o); const rc = rg.getClientRects()[0]; return { x: rc.right + 1, y: rc.top + rc.height / 2 } }
    }
    return null
  }, text)
  const off = await p.locator('.oef iframe.frm').boundingBox()
  await p.mouse.click(off.x + at.x, off.y + at.y)
  await p.keyboard.press('End')
  await p.keyboard.type(words, { delay: 20 })
}
const cards = (p, name) => p.locator('.row.r-agent button.file', { hasText: name })

test.beforeAll(async () => {
  test.setTimeout(240_000)
  test.skip(!officeHostDir(), '빌드된 office-host 가 없음 (RT_OFFICE_HOST_DIR — 그 저장소 README §9)')
  fs.mkdirSync(SHOTS, { recursive: true })
  host = await startOfficeHost({ from: HOST_FROM })
  const fp = freePort(FAKE_FROM, 4)
  fake = await startFake(fp)
  S = await startStack({ tenant: TENANT, apiFrom: API_FROM, webFrom: WEB_FROM, officeTarget: host.url,
    env: { PRO_OFFICE_HOST_URL: host.url, PRO_DEEPAGENTS_URL: `http://127.0.0.1:${fp}`, PRO_CONTEXT_ROUTER_URL: `http://127.0.0.1:${fp}`, PRO_COMPLETION_URL: 'http://127.0.0.1:9', PRO_STREAM_IDLE_MS: '120000' } })
  SY = await S.person('pro-rt-open-doc-live-sy@uengine.org', '한서윤')
  await S.join(SY)
})
test.afterAll(async () => {
  if (S) {
    await S.q(`delete from pro_messages where thread_id in (select id from pro_threads where user_id=$1)`, [SY?.id]).catch(() => {})
    await S.q(`delete from context_threads where user_id=$1`, [SY?.id]).catch(() => {})
    await S.stop()
  }
  await new Promise((ok) => (fake ? fake.close(ok) : ok()))
  await host?.stop()
  fs.rmSync(workspace(), { recursive: true, force: true })
})
const fresh = (mode) => { agent.mode = mode; agent.bodies.length = 0; agent.calls.length = 0; agent.read = null; agent.gate = null }

test('F-OA-11 · F-OA-19 마크다운을 열어 둔 채 시키면 열린 편집기 안에서 바로 고친다 — 같은 이름의 작업실 파일은 새 카드가 되지 않는다', async ({ browser }) => {
  fresh('insert')
  await seed(SY)
  const p = await page(browser, SY)
  await openDoc(p)
  // the badge says what is true for a .md: the agent edits it here
  await expect(badge(p)).toHaveText('대화와 연결됨')
  await expect(badge(p)).toHaveAttribute('data-inplace', '1')
  await expect(li(p, '5주차: 발표')).toBeVisible({ timeout: 60_000 })
  await shot(p, 'oa11-1-md-open-linked')
  await box(p).fill('주차별 계획에 6주차 회고를 더해 줘')
  await box(p).press('Enter')
  await expect.poll(() => agent.bodies.length, { timeout: 30_000 }).toBe(1)
  const b = agent.bodies[0]
  // the turn: the open document, edited in its editor with the markdown editor's ops — never its workroom copy
  expect(b.message).toContain(`이음오피스 마크다운 편집기에서 '${MD}' 을 열어 두었어요`)
  expect(b.message).toContain('office_live_apply_ops 에 그 설명서의 연산을 보내세요')
  expect(b.message).toContain('작업실(작업 폴더)에 같은 이름의 파일이 있어도 그 사본을 고치거나 새로 쓰지 마세요')
  expect(b.message).not.toContain('이 형식은 열린 화면을 직접 고치는 도구가 없어요')
  expect(b.message).toMatch(/opening 이 '[\w-]+' 인 세션이 이 메시지를 보낸 화면이에요/)
  // the outline the agent read, and its edit applied by the editor itself
  // (the agent reads once the page's session is listed — a moment after the turn starts)
  await expect.poll(() => agent.calls.find((c) => c.name === 'office_live_read')?.result, { timeout: 30_000 }).toBeTruthy()
  const read = agent.calls.find((c) => c.name === 'office_live_read')
  expect(textOf(read.result)).toContain('| bulletList | 1주차: 문제 정의')
  expect(textOf(read.result)).toContain('- replaceBlocks {target: target, markdown: string}')
  await expect.poll(() => agent.calls.find((c) => c.name === 'office_live_apply_ops')?.result, { timeout: 30_000 }).toBeTruthy()
  const applied = agent.calls.find((c) => c.name === 'office_live_apply_ops')
  expect(applied.result.isError, textOf(applied.result)).toBeFalsy()
  expect(JSON.parse(textOf(applied.result))).toMatchObject({ ok: true, mutated: true, applied: 1 })
  // on screen at once, in the same list, washed yellow for a moment
  await expect(li(p, '6주차: 회고')).toBeVisible({ timeout: 15_000 })
  expect(await pm(p).locator('ul').first().locator('li').count()).toBe(6)
  await expect(pm(p).locator('.ai-changed').first()).toBeVisible()
  await shot(p, 'oa11-2-md-edited-in-place')
  // the answer, and no new card of the same file (its workroom copy is not a new version) — nor a 「새 판」 band
  await expect(p.locator('.row.r-agent .bubble.agent').filter({ hasText: '6주차 회고를 더했어요' })).toBeVisible({ timeout: 30_000 })
  await p.waitForTimeout(1500)
  await expect(cards(p, MD)).toHaveCount(1)
  await expect(p.locator('[data-test=doc-new-version]')).toHaveCount(0)
  expect(S.logs.join('')).toContain('not attached (the open document — edited in its editor)')
  // the wash goes after a few seconds (the editor's own)
  await expect(pm(p).locator('.ai-changed')).toHaveCount(0, { timeout: 15_000 })
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-OA-12 목록 두 항목을 고르면 칩, 「이 부분도 링크를 걸어줘」 → 턴에 그 블록 · 고른 글 → 두 항목에만 링크', async ({ browser }) => {
  fresh('link')
  await seed(SY)
  const p = await page(browser, SY)
  await openDoc(p)
  await expect(li(p, '온라인 강의 B')).toBeVisible({ timeout: 60_000 })
  await expect(chip(p)).toHaveCount(0)
  await drag(p, '온라인 강의 A', '온라인 강의 B')
  await expect(chip(p)).toBeVisible({ timeout: 10_000 })
  await expect(chip(p)).toHaveAttribute('data-kind', 'list')
  await expect(chip(p)).toContainText('@5. 참고 자료 · 목록 2항목 "온라인 강의 A 온라인 강의 B"')
  await shot(p, 'oa12-1-md-selection-chip')
  await box(p).fill('이 부분도 링크를 걸어줘')
  await box(p).press('Enter')
  await expect(p.locator('.row.r-user .bubble.user').last()).toHaveText('@5. 참고 자료 · 목록 2항목 "온라인 강의 A 온라인 강의 B" 이 부분도 링크를 걸어줘')
  await expect(chip(p)).toHaveCount(0)
  await expect.poll(() => agent.bodies.length, { timeout: 30_000 }).toBe(1)
  const sel = selectionIn(agent.bodies[0].message)
  expect(sel).toMatchObject({ editor: 'markdown', where: 'list', heading: '5. 참고 자료', text: '온라인 강의 A 온라인 강의 B', file: MD, blockIndex: 7, blockEnd: 7 })
  expect(agent.bodies[0].message).toContain('"이 부분" · "여기" 는 앞 턴의 결과물이 아니라 그 골라 둔 부분이에요')
  // the two items linked in the open editor; the first item and the table left alone
  await expect(pm(p).locator('li a[href="https://example.com/a"]')).toHaveText('온라인 강의 A', { timeout: 15_000 })
  await expect(pm(p).locator('li a[href="https://example.com/b"]')).toHaveText('온라인 강의 B')
  await expect(li(p, '공식 문서 안내서').locator('a')).toHaveCount(0)
  await expect(pm(p).locator('table a')).toHaveCount(0)
  await expect(p.locator('.row.r-agent .bubble.agent').filter({ hasText: '두 항목에 링크를 걸었어요' })).toBeVisible({ timeout: 30_000 })
  await shot(p, 'oa12-2-md-links-in-place')
  // the neighbouring way, 「@ 가리키기」, works on a .md too: a click on the table points at it
  await p.locator('.oef .tb', { hasText: '가리키기' }).click()
  await pm(p).locator('table td').nth(3).click()
  await expect(p.locator('.center .composer .mention:not(.sel)').first()).toContainText('@표 1', { timeout: 10_000 })
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-OA-14 AI 가 읽은 뒤 사람이 그 목록을 고치면 그 고침은 들어가지 않고, 다시 읽고 고치면 들어간다 — 다른 문단을 쓰는 동안에는 바로 들어간다', async ({ browser }) => {
  await seed(SY)
  const p = await page(browser, SY)
  await openDoc(p)
  await expect(li(p, '온라인 강의 B')).toBeVisible({ timeout: 60_000 })
  // 1) the person changes the very list the agent read, between its read and its edit
  fresh('stale')
  agent.read = deferred(); agent.gate = deferred()
  await box(p).fill('온라인 강의 A 에 링크를 걸어줘')
  await box(p).press('Enter')
  await agent.read
  await typeAtEnd(p, '공식 문서 안내서', ' (개정판)')
  await expect(li(p, '공식 문서 안내서 (개정판)')).toBeVisible()
  agent.gate.ok()
  await expect.poll(() => agent.calls.filter((c) => c.name === 'office_live_apply_ops').length, { timeout: 30_000 }).toBe(2)
  const [first, second] = agent.calls.filter((c) => c.name === 'office_live_apply_ops')
  expect(first.result.isError).toBe(true)
  expect(textOf(first.result)).toContain('그 사이 사람이 문서를 고쳐서 블록 7 이(가) 읽었을 때와 달라졌어요')
  expect(textOf(first.result)).toContain('고치지 않았어요')
  expect(second.result.isError, textOf(second.result)).toBeFalsy()
  // the person's words kept, the agent's link in
  await expect(pm(p).locator('li a[href="https://example.com/a"]')).toHaveText('온라인 강의 A', { timeout: 15_000 })
  await expect(li(p, '공식 문서 안내서 (개정판)')).toBeVisible()
  await shot(p, 'oa14-1-person-edit-kept-agent-reread')
  // 2) the person writes in another paragraph meanwhile: the agent's edit lands at once
  fresh('stale')
  agent.read = deferred(); agent.gate = deferred()
  await box(p).fill('온라인 강의 A 링크를 다시 확인해 줘')
  await box(p).press('Enter')
  await agent.read
  await typeAtEnd(p, '다섯 주 동안 진행한다.', ' 매주 화요일.')
  agent.gate.ok()
  await expect.poll(() => agent.calls.filter((c) => c.name === 'office_live_apply_ops').length, { timeout: 30_000 }).toBe(1)
  const only = agent.calls.find((c) => c.name === 'office_live_apply_ops')
  expect(only.result.isError, textOf(only.result)).toBeFalsy()
  await expect(pm(p).locator('p', { hasText: '매주 화요일.' })).toBeVisible()
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-OA-15 AI 의 고침은 편집기의 되돌리기 한 번에 그것만 되돌아가고(사람의 글은 남음), 저장하면 카드가 그 판을 가리킨다', async ({ browser }) => {
  fresh('insert')
  const { card, url } = await seed(SY)
  const p = await page(browser, SY)
  await openDoc(p)
  await expect(li(p, '5주차: 발표')).toBeVisible({ timeout: 60_000 })
  // the person writes first
  await typeAtEnd(p, '다섯 주 동안 진행한다.', ' 출석은 매주 확인한다.')
  await p.waitForTimeout(800)
  await box(p).fill('주차별 계획에 6주차 회고를 더해 줘')
  await box(p).press('Enter')
  await expect(li(p, '6주차: 회고')).toBeVisible({ timeout: 30_000 })
  // ⌘Z in the editor: the agent's change goes, the person's sentence stays
  await pm(p).click({ position: { x: 5, y: 5 } })
  await p.keyboard.press('ControlOrMeta+z')
  await expect(li(p, '6주차: 회고')).toHaveCount(0, { timeout: 5000 })
  await expect(pm(p).locator('p', { hasText: '출석은 매주 확인한다.' })).toBeVisible()
  expect((await blocksOf(p)).find((b) => b.startsWith('bulletList|1주차'))).toBe(`bulletList|${WEEKS.join('')}`)
  // ⌘⇧Z brings it back
  await p.keyboard.press('ControlOrMeta+Shift+z')
  await expect(li(p, '6주차: 회고')).toBeVisible({ timeout: 5000 })
  await shot(p, 'oa15-1-undo-redo-agent-edit')
  // saving keeps it as the card's version (the person's sentence and the agent's week): the card moves to the edited copy, the first one
  // in its versions
  await p.keyboard.press('ControlOrMeta+s')
  await expect.poll(async () => (await S.q('select content from pro_messages where id=$1', [card]))[0].content.url, { timeout: 30_000 }).not.toBe(url)
  const [{ content }] = await S.q('select content from pro_messages where id=$1', [card])
  expect(content.versions).toContain(url)
  const saved = await (await fetch(content.url)).text()
  expect(saved).toContain('출석은 매주 확인한다.')
  expect(saved).toMatch(/6주차: 회고/)
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-OA-16 · F-OA-19 바로 고칠 수 없는 형식(.txt): 머리줄이 그대로 말하고, 턴의 새 판은 띠로 — 저장 안 한 고침이 있으면 물은 뒤 바꾼다', async ({ browser }) => {
  fresh('version')
  await seed(SY, { name: TXT, mime: 'text/plain', body: '회의 메모\n\n- 다음 회의: 미정\n' })
  const p = await page(browser, SY)
  await openDoc(p, TXT)
  await expect(badge(p)).toHaveText('대화와 연결됨 · 새 판으로 고쳐요')
  await expect(badge(p)).toHaveAttribute('data-inplace', '0')
  await expect(frame(p).locator('.cm-content')).toContainText('다음 회의: 미정', { timeout: 60_000 })
  await shot(p, 'oa16-1-txt-badge-new-version')
  await box(p).fill('다음 회의를 금요일 10시로 적어 줘')
  await box(p).press('Enter')
  await expect.poll(() => agent.bodies.length, { timeout: 30_000 }).toBe(1)
  const msg = agent.bodies[0].message
  expect(msg).toContain('이 형식은 열린 화면을 바로 고치는 도구가 없어요')
  expect(msg).toContain('같은 이름의 파일을 새 판으로 고쳐 두세요')
  expect(msg).not.toContain('무엇을 바꿀지 알려 주세요')
  // the new version's card, and the band on the open editor
  await expect(cards(p, TXT)).toHaveCount(2, { timeout: 30_000 })
  const band = p.locator('[data-test=doc-new-version]')
  await expect(band).toBeVisible({ timeout: 10_000 })
  await expect(band).toContainText('AI가 이 문서의 새 판을 만들었어요')
  // the person had typed meanwhile: switching asks first
  await frame(p).locator('.cm-content').click()
  await p.keyboard.press('ControlOrMeta+End')
  await p.keyboard.type('\n- 메모: 장소 확인')
  await shot(p, 'oa16-2-new-version-band')
  await p.locator('[data-test=doc-new-version-use]').click()
  const ask = p.getByRole('alertdialog', { name: '저장하지 않은 내용이 있어요' })
  await expect(ask).toBeVisible({ timeout: 10_000 })
  await expect(ask.getByRole('button', { name: '저장하고 바꾸기' })).toBeVisible()
  await expect(ask.getByRole('button', { name: '내 고침 버리고 바꾸기' })).toBeVisible()
  await shot(p, 'oa16-3-switch-asks')
  await ask.getByRole('button', { name: '내 고침 버리고 바꾸기' }).click()
  await expect(frame(p).locator('.cm-content')).toContainText('다음 회의: 금요일 10시', { timeout: 60_000 })
  await expect(band).toHaveCount(0)
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-OA-13 · F-OA-19 엑셀에서 범위를 고르면 칩(시트 · 범위 · 값), 보내면 턴에 cells · sheet — 머리줄은 「대화와 연결됨」', async ({ browser }) => {
  fresh('cells')
  const book = await XLSX([['구분', '1월', '2월'], ['매출', 120, 130], ['비용', 80, 90]])
  await seed(SY, { name: '예산.xlsx', mime: MIME.xlsx, body: book })
  const p = await page(browser, SY)
  await openDoc(p, '예산.xlsx')
  await expect(badge(p)).toHaveText('대화와 연결됨')
  // the range as the sheet's own API activates it (a canvas grid — what a drag ends in); the page tells it from there
  const ed = await waitFor(() => p.frames().find((f) => f.url().includes('/office/sheets/')), 30000, 'sheets frame')
  await waitFor(() => ed.evaluate(() => !!window.__ieumSheetsUniver?.()?.getActiveWorkbook?.()), 60000, 'workbook')
  // the cell a sheet opens on (A1) is not something the person picked: no chip until they select
  await p.waitForTimeout(2500)
  await expect(chip(p)).toHaveCount(0)
  await ed.evaluate(() => window.__ieumSheetsUniver().getActiveWorkbook().getActiveSheet().getRange('B2:C3').activate())
  await expect(chip(p)).toBeVisible({ timeout: 10_000 })
  await expect(chip(p)).toHaveAttribute('data-kind', 'range')
  await expect(chip(p)).toContainText('@Sheet1!B2:C3 "120 130 / 80 90"')
  await shot(p, 'oa13-1-sheet-range-chip')
  await box(p).fill('이 범위의 합계를 알려 줘')
  await box(p).press('Enter')
  await expect.poll(() => agent.bodies.length, { timeout: 30_000 }).toBe(1)
  expect(selectionIn(agent.bodies[0].message)).toMatchObject({ editor: 'sheets', where: 'range', cells: 'B2:C3', sheet: 'Sheet1', text: '120 130 / 80 90', file: '예산.xlsx' })
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-OA-18 같은 문서를 두 탭에 열고 한 탭에서 보내면 그 탭의 편집기만 고친다', async ({ browser }) => {
  fresh('tab')
  await seed(SY)
  const a = await page(browser, SY)
  await openDoc(a)
  await expect(li(a, '5주차: 발표')).toBeVisible({ timeout: 60_000 })
  const b = await page(browser, SY)
  await openDoc(b)
  await expect(li(b, '5주차: 발표')).toBeVisible({ timeout: 60_000 })
  await box(b).fill('주차별 계획에 6주차 회고를 더해 줘')
  await box(b).press('Enter')
  await expect(li(b, '6주차: 회고')).toBeVisible({ timeout: 30_000 })
  // the other tab, the same file: as it was
  await a.waitForTimeout(1500)
  await expect(li(a, '6주차: 회고')).toHaveCount(0)
  const opening = /opening 이 '([\w-]+)' 인 세션/.exec(agent.bodies[0].message)?.[1]
  expect(opening).toBeTruthy()
  expect(await b.locator('.oef iframe.frm').getAttribute('src')).toContain(`opening=${opening}`)
  expect(await a.locator('.oef iframe.frm').getAttribute('src')).not.toContain(`opening=${opening}`)
  await shot(b, 'oa18-1-sending-tab-edited')
  await shot(a, 'oa18-2-other-tab-unchanged')
  expect([...a.errors, ...b.errors]).toEqual([])
  await a.context().close(); await b.context().close()
})

test('F-OA-17 · F-OA-19 390px 휴대폰(밝은 · 밤): 마크다운에서 고르면 문서 위 다이얼에 같은 칩, 화면 밖으로 넘치지 않음 — 다이얼 안내도 형식대로', async ({ browser }) => {
  await seed(SY)
  for (const theme of ['light', 'dark']) {
    const p = await page(browser, SY, PHONE, { theme })
    await openDoc(p, MD, { phone: true })
    await expect(li(p, '온라인 강의 B')).toBeVisible({ timeout: 60_000 })
    // a phone: the selection set as a long press and its handles leave it (the editor's own selection)
    await pm(p).evaluate((el) => {
      const ed = el.editor
      let from = -1, to = -1
      ed.state.doc.descendants((n, pos) => { if (n.isText && n.text.includes('온라인 강의 A') && from < 0) from = pos + n.text.indexOf('온라인 강의 A'); if (n.isText && n.text.includes('온라인 강의 B')) to = pos + n.text.indexOf('온라인 강의 B') + '온라인 강의 B'.length })
      ed.commands.setTextSelection({ from, to })
    })
    await p.locator('.clo .dial').click()
    const c = p.locator('.clo .band [data-test=doc-selection-chip]')
    await expect(c).toContainText('5. 참고 자료 · 목록 2항목', { timeout: 10_000 })
    // (F-OA-19) a .md is edited in the open editor: the dial says so
    await expect(p.locator('.clo .band .hint')).toContainText('보내면 문서 화면에 바로 적용돼요')
    expect(await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true)
    const bb = await c.boundingBox()
    expect(bb.x).toBeGreaterThanOrEqual(0)
    expect(bb.x + bb.width).toBeLessThanOrEqual(390.5)
    await shot(p, `oa17-${theme}-phone-dial-md-chip`)
    expect(p.errors).toEqual([])
    await p.context().close()
  }
  // (F-OA-19) a .txt is not: the dial does not promise 「바로 적용돼요」
  await seed(SY, { name: TXT, mime: 'text/plain', body: '회의 메모\n\n- 다음 회의: 미정\n' })
  const p = await page(browser, SY, PHONE)
  await openDoc(p, TXT, { phone: true })
  await expect(badge(p)).toHaveAttribute('data-inplace', '0')
  await p.locator('.clo .dial').click()
  await expect(p.locator('.clo .band .hint')).toHaveText('보내면 AI가 문서의 새 판을 만들어요 · Esc 로 접기')
  await shot(p, 'oa17-txt-phone-dial-new-version')
  expect(p.errors).toEqual([])
  await p.context().close()
})
