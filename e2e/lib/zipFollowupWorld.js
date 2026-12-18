// The world of change browser-downloaded-file-followup in the real Lite app — shared by its test (tests/feature/browser-downloaded-file-followup.spec.js)
// and its demo recording (pgpt-pro/demo/product/browser-downloaded-file-followup-demo-ko/record.mjs), so the video shows exactly what the test checks.
// 2026-12-15 recording: 「AI가 아까 다운로드받아 놓은 Windows용 Claude Code ZIP을 구글 드라이브에 올리라고 했는데 반대로 드라이브에 이미 있는
// 파일을 고르라고 합니다. 정정해도 같은 목록이 나옵니다.」
//   · its own stack (lib/localStack.js: this worktree's BFF + Vite, PRO_BACKGROUND=0) — the person 윤가람 signed in, the chat with six lecture
//     files they attached earlier (real attachments in this stack's storage)
//   · a stand-in deepagents: the request's turn downloads the ZIP into its workspace (a file_artifact of the live turn, as the real agent's
//     sandbox does), then calls Lite's own /mcp/browser browser_task with the person's token — the browser task runs in the BFF's real Chromium
//   · a stand-in Drive (a made-up folder page on 127.0.0.1 — not Google Drive): a file field; what is attached goes to this test server only
//   · the browser agent's model and the judgments are stand-ins (one fake server): the browser agent picks the file with pick_file and
//     attaches it; the file judgment is unsure at first, and after the correction leans to the ZIP; the words typed while the card waits are
//     read as steering for that task. Everything else — the chat, the task card, the file card, the picker, the correction — is the app's own.
// Names are made up (가나정밀 · 윤가람). Nothing leaves this machine.
import http from 'node:http'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import crypto from 'node:crypto'
import { pathToFileURL } from 'node:url'
import { startStack, freePort, SERVER } from './localStack.js'

export const ZIP = 'ClaudeCode-Windows.zip'
export const DOCS = ['Day 1 강의자료.pdf', 'Day 2 강의자료.pdf', 'Day 3 강의자료.pdf', 'Day 1 강의자료.pptx', 'Day 2 강의자료.pptx', 'Day 3 강의자료.pptx']
export const ASK = '윈도우용 Claude Code 설치 ZIP을 받아서 구글 드라이브 교육 자료 폴더에 올려 줘'
export const FIX = '강의자료 말고 방금 받은 윈도우용 ZIP을 올려 줘'
export const GOAL = '드라이브 「교육 자료」 폴더에 이번에 받은 설치 파일 올리기'
export const TITLE = '드라이브 교육 자료 폴더에 올리기'
const STEPS = ['윈도우용 설치 ZIP 받기', '드라이브 교육 자료 폴더에 올리기', '결과 알려 주기']
const NOWHERE = 'http://127.0.0.1:9'
const FINAL = ['done', 'failed', 'needs_review', 'cancelled']
const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms))
const bodyOf = (req, raw = false) => new Promise((ok) => { const parts = []; req.on('data', (c) => parts.push(c)); req.on('end', () => { const b = Buffer.concat(parts); if (raw) return ok(b); try { ok(JSON.parse(b.toString())) } catch { ok({}) } }) })

// ---- what the stand-ins saw and did (the test reads it) ----
export const seen = { judge: [], moves: [], agent: [], uploads: [] }

// a small real ZIP (an installer's read-me and a script — made up) and the lecture files (PDF pages printed by the test's browser, PPTX bytes)
async function zipBytes() {
  const { makeZip } = await import(pathToFileURL(path.join(SERVER, 'test/fixtures/zipMake.mjs')).href)
  return makeZip([{ name: 'ClaudeCode-Windows/README.txt', data: '설치 안내(시험용으로 지어낸 파일)\n1. 압축을 풉니다.\n2. install.ps1 을 실행합니다.\n' },
    { name: 'ClaudeCode-Windows/install.ps1', data: 'Write-Host "test installer — made up"\n' }])
}

// ---- the stand-in Drive: one folder page with a file field ----
function driveSite() {
  const uploads = seen.uploads
  const page = () => `<!doctype html><html lang="ko"><head><meta charset="utf-8"><title>교육 자료 - 드라이브</title>
<style>body{margin:0;font-family:'Apple SD Gothic Neo',sans-serif;background:#f8fafd;color:#1f1f1f}
header{display:flex;align-items:center;gap:12px;padding:14px 24px;background:#fff;border-bottom:1px solid #e3e6ea;font-size:20px}
header b{color:#1a73e8}.crumb{padding:18px 24px 6px;font-size:18px}.crumb span{color:#5f6368}
.up{margin:10px 24px;padding:14px 16px;border:1px dashed #9aa5b1;border-radius:12px;background:#fff;font-size:15px}
table{margin:8px 24px;border-collapse:collapse;width:calc(100% - 48px);background:#fff;border-radius:12px;overflow:hidden}
td{padding:11px 16px;border-top:1px solid #eef0f3;font-size:15px}.new td{background:#e8f0fe;font-weight:600}</style></head>
<body><header><b>드라이브</b> 가나정밀 교육팀 (시험용 사이트)</header>
<div class="crumb"><span>내 드라이브 ›</span> 교육 자료</div>
<label class="up">파일 올리기 <input id="file" type="file" aria-label="올릴 파일"></label>
<table id="list"><tr><td>교육 일정표.xlsx</td><td>2026. 12. 1.</td></tr><tr><td>수강생 명단.xlsx</td><td>2026. 12. 1.</td></tr>
${uploads.map((u) => `<tr class="new"><td>${u.name}</td><td>방금 올림</td></tr>`).join('')}</table>
<script>document.getElementById('file').addEventListener('change', async (e) => {
  const f = e.target.files[0]; if (!f) return
  await fetch('/upload', { method: 'POST', headers: { 'x-name': encodeURIComponent(f.name) }, body: f })
  const tr = document.createElement('tr'); tr.className = 'new'; tr.innerHTML = '<td></td><td>방금 올림</td>'; tr.firstChild.textContent = f.name
  document.getElementById('list').appendChild(tr); document.title = '교육 자료 - 드라이브 · ' + f.name + ' 올림'
})</script></body></html>`
  return http.createServer(async (req, res) => {
    if (req.method === 'POST' && req.url === '/upload') {
      const b = await bodyOf(req, true)
      uploads.push({ name: decodeURIComponent(String(req.headers['x-name'] || '')), size: b.length, sha: crypto.createHash('sha256').update(b).digest('hex') })
      res.writeHead(200, { 'content-type': 'application/json' }); return res.end('{"ok":true}')
    }
    if (req.url === '/' || req.url.startsWith('/drive')) { res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); return res.end(page()) }
    res.writeHead(404); res.end()
  })
}

// ---- the stand-in model and judge ----
const lastPage = (b) => { const m = [...(b.messages || [])].reverse().find((x) => x.role === 'user' && typeof x.content === 'string' && x.content.startsWith('{')); try { return m ? JSON.parse(m.content.split('\n')[0]) : { els: [] } } catch { return { els: [] } } }
const toolsSaid = (b) => (b.messages || []).filter((m) => m.role === 'tool').map((m) => String(m.content || ''))
// the browser agent on the stand-in Drive: pick the file (pick_file — the app asks the person when it has to), attach it to the field, wait
// for the folder to list it, finish
function browserMove(b) {
  const said = toolsSaid(b)
  const last = said.at(-1) || ''
  const field = lastPage(b).els.find((e) => e.type === 'file')
  let move
  if (!said.length) move = ['pick_file', { want: '드라이브 교육 자료 폴더에 올릴 파일' }]
  else if (last.startsWith('picked')) move = ['attach_file', { i: field?.i, name: /picked "([^"]+)"/.exec(last)?.[1] || ZIP }]
  else if (last.startsWith('attached')) move = ['wait_for_page', { minutes: 0.2, until_text: '방금 올림' }]
  else if (said.some((t) => t.startsWith('attached'))) move = ['finish', { summary: `교육 자료 폴더에 ${ZIP}을(를) 올렸어요.` }]
  else move = ['finish', { summary: `올리지 못했어요: ${last.slice(0, 160)}` }]
  seen.moves.push(move[0])
  return move
}
function judgeOf(keys, state = '', options = []) {
  const kind = keys.includes('steer') && keys.includes('replace') ? 'active' : keys.includes('none') && keys.some((k) => /^f\d+$/.test(k)) ? 'file'
    : keys.includes('named') && keys.includes('not') ? 'upload' : keys.includes('login_needed') ? 'wall' : keys.includes('idle') ? 'busy' : keys.includes('irreversible') ? 'effect' : 'other'
  seen.judge.push({ kind, state: String(state).slice(0, 400), keys })
  if (kind === 'active') return state.includes(FIX) ? { steer: 0.92, other: 0.08 } : { other: 1 }
  if (kind === 'file') {
    // unsure among the conversation's files at first (the card asks); after the correction the words name the ZIP
    const zip = options.find((o) => String(o.label || '').includes(ZIP))?.key
    return state.includes('ZIP') && zip ? { [zip]: 0.94, none: 0.06 } : { none: 1 }
  }
  if (kind === 'upload') return { not: 1 }
  if (kind === 'wall') return { ok: 1 }
  if (kind === 'busy') return { idle: 0.95, busy: 0.05 }
  if (kind === 'effect') return { look: 0.9 }
  if (keys.includes('none')) return { none: 1 }
  if (keys.includes('new')) return { new: 1 }
  return { other: 1 }
}
function answerLlm(b) {
  const sys = String(b.messages?.[0]?.content || '')
  const names = (b.tools || []).map((t) => t.function?.name)
  if (b.logprobs) return { content: 'B' }
  if (sys.includes("Name the website(s) the person's own words ask")) return { content: JSON.stringify({ sites: ['127.0.0.1'], skills: [] }) }
  if (sys.includes('what you understood and how the work will go')) return { content: JSON.stringify({ understood: '설치 ZIP을 받아 드라이브 교육 자료 폴더에 올릴게요.', steps: STEPS, tier: 'standard', certainty: 'sure' }) }
  if (/Break a web task/.test(sys)) return { content: JSON.stringify({ title: TITLE, steps: ['폴더 열기', '올릴 파일 고르기', '올리기'] }) }
  if (names.includes('finish')) {
    if (b.tool_choice?.function?.name === 'finish') return { tool: { name: 'finish', args: { summary: '끝났어요.' } } }
    const [name, args] = browserMove(b)
    return { tool: { name, args } }
  }
  if (names.length) return { content: 'DELEGATE' }
  // (the plan's watch while it works, and at the end how each step went)
  if (sys.includes("You watch an assistant's work")) return { content: JSON.stringify({ off: false, step: 0, kind: 'none', what: '', question: '', options: [], confidence: 0.1,
    ...(sys.includes('"steps": [{"n"') ? { steps: STEPS.map((_, i) => ({ n: i + 1, state: 'done', why: '' })) } : {}) }) }
  if (/제목을|A title for/.test(sys)) return { content: '교육 자료 올리기' }
  return { content: b.response_format ? '{}' : 'OK' }
}

// ---- the stand-in deepagents: the ZIP into its workspace (this turn's file), then Lite's /mcp/browser ----
// pace: how slowly the stand-in agent works (a recording shows its download; the test runs at 1)
export async function startWorld({ tenant, apiFrom, webFrom, fakeFrom, email = `pro-rt-${tenant}-a@uengine.org`, pace = 1 } = {}) {
  const { PGPT_ROOT } = await import(pathToFileURL(path.join(SERVER, 'lib/paths.js')).href)
  const ZIP_BYTES = await zipBytes()
  const dir = `bdff-${crypto.randomBytes(3).toString('hex')}`
  const rel = `/workspace/${dir}/${ZIP}`
  const host = path.join(PGPT_ROOT, 'services/deepagents/workspace', tenant, dir, ZIP)
  const servers = []
  const listen = (srv, from) => new Promise((ok, no) => { const port = freePort(from, 20); srv.once('error', no).listen(port, '127.0.0.1', () => { servers.push(srv); ok(port) }) })
  let S
  async function mcp(jwt, conv, name, args) {
    const r = await fetch(`http://127.0.0.1:${S.apiPort}/mcp/browser`, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream',
      Authorization: `Bearer ${jwt}`, ...(conv ? { 'X-Conversation-Id': conv } : {}) }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } }) })
    const j = await r.json()
    const text = j.result?.content?.[0]?.text || j.error?.message || ''
    let out = null
    try { out = JSON.parse(text) } catch { /* an error's words */ }
    return { error: !!(j.error || j.result?.isError), out, text }
  }
  let driveUrl = ''
  async function runAgent(body, res) {
    const msg = String(body.message || '')
    const conv = body.conversation_id || `c${Math.random().toString(36).slice(2, 12)}`
    const say = (o) => { if (!res.writableEnded) res.write(`data: ${JSON.stringify(o)}\n\n`) }
    const todos = (st) => say({ type: 'plan_todos', todos: STEPS.map((content, i) => ({ content, status: st[i] })) })
    const answer = (text) => { todos(['completed', 'completed', 'completed']); say({ type: 'token', content: text }); say({ type: 'done', content: text }); res.end() }
    res.write(`event: metadata\ndata: ${JSON.stringify({ conversation_id: conv })}\n\n`)
    seen.agent.push({ conv, msg: msg.slice(0, 200) })
    if (!msg.includes(ASK)) return answer('네, 알겠어요.')
    todos(['in_progress', 'pending', 'pending'])
    await sleep(900 * pace)
    const url = 'https://downloads.example.test/claude-code/windows/latest.zip'
    say({ type: 'tool_start', tool: 'execute', input: { command: `curl -L -o ${dir}/${ZIP} ${url}` } })
    await sleep(1500 * pace)
    fs.mkdirSync(path.dirname(host), { recursive: true })
    fs.writeFileSync(host, ZIP_BYTES)
    say({ type: 'tool_end', tool: 'execute', output: `saved ${ZIP} (${ZIP_BYTES.length} bytes)` })
    say({ type: 'file_artifact', name: ZIP, path: rel, ext: 'zip' })
    todos(['completed', 'in_progress', 'pending'])
    say({ type: 'token', content: `${ZIP}을(를) 받았어요. 이제 드라이브 교육 자료 폴더에 올릴게요.` })
    await sleep(800 * (pace - 1))
    const args = { goal: GOAL, start_url: driveUrl }
    say({ type: 'tool_start', tool: 'browser_task', input: args })
    let r = await mcp(body.user_jwt, conv, 'browser_task', args)
    seen.agent.push({ conv, started: r.out?.state || r.text.slice(0, 200) })
    while (r.out && !FINAL.includes(r.out.state) && !res.writableEnded) {
      await sleep(1500)
      r = await mcp(body.user_jwt, conv, 'browser_task_wait', { task_id: r.out.task_id, seconds: 30 })
    }
    seen.agent.push({ conv, ended: r.out?.state || r.text.slice(0, 200) })
    say({ type: 'tool_end', tool: 'browser_task', output: JSON.stringify(r.out || { error: r.text }) })
    answer(r.out?.state === 'done' ? `드라이브 교육 자료 폴더에 ${ZIP}을(를) 올렸어요. 강의자료 여섯 개는 그대로 두었어요.` : `올리지 못했어요. ${String(r.out?.summary || r.text).slice(0, 200)}`)
  }

  const llmPort = await listen(http.createServer(async (req, res) => {
    const b = await bodyOf(req)
    if (req.url.startsWith('/judge')) {
      res.writeHead(200, { 'content-type': 'application/json' })
      return res.end(JSON.stringify({ probabilities: judgeOf((b.options || []).map((o) => o.key), String(b.state || ''), b.options || []), model: 'fake' }))
    }
    if (!req.url.includes('/chat/completions')) { res.writeHead(404); return res.end() }
    const r = answerLlm(b)
    const message = r.tool ? { role: 'assistant', content: null, tool_calls: [{ id: `c_${crypto.randomUUID().slice(0, 8)}`, type: 'function', function: { name: r.tool.name, arguments: JSON.stringify(r.tool.args) } }] }
      : { role: 'assistant', content: r.content }
    res.writeHead(200, { 'content-type': 'application/json' })
    res.end(JSON.stringify({ choices: [{ message, finish_reason: 'stop' }] }))
  }), fakeFrom)
  const agentPort = await listen(http.createServer(async (req, res) => {
    const body = await bodyOf(req)
    if (!req.url.startsWith('/chat/stream')) { res.writeHead(200, { 'content-type': 'application/json' }); return res.end(req.url.startsWith('/chat/stop') ? '{"stopped":false}' : '[]') }
    res.writeHead(200, { 'content-type': 'text/event-stream' })
    runAgent(body, res).catch((e) => { console.warn('[fake agent]', e.message); res.end() })
  }), llmPort + 1)
  const drivePort = await listen(driveSite(), agentPort + 1)
  driveUrl = `http://127.0.0.1:${drivePort}/drive/folders/edu`

  S = await startStack({ tenant, apiFrom, webFrom, env: {
    PRO_LLM_BASE_URL: `http://127.0.0.1:${llmPort}/v1`, PRO_LLM_API_KEY: 'fake', PRO_LLM_KEYS: 'off',
    PRO_LLM_MODEL: 'main-fake', PRO_LLM_FAST_MODEL: 'fast-fake', PRO_LLM_FRONT_MODEL: 'front-fake', PRO_LLM_ODDS_MODEL: 'fast-fake',
    PRO_JUDGE_URL: `http://127.0.0.1:${llmPort}/judge`, PRO_JUDGE_LLM: '0', PRO_EMBED_URL: '',
    PRO_DEEPAGENTS_URL: `http://127.0.0.1:${agentPort}`, PRO_CONTEXT_ROUTER_URL: '', PRO_COMPLETION_URL: NOWHERE, PRO_MEMENTO_URL: NOWHERE,
    PRO_MCP_HUB_URL: NOWHERE, PRO_OFFICE_MCP_URL: NOWHERE, PRO_ONTOLOGY_BOLT_URL: '',
    PRO_BROWSER_PROFILES: fs.mkdtempSync(path.join(os.tmpdir(), 'bdff-profiles-')), PRO_BROWSER_SKILLS_DIR: fs.mkdtempSync(path.join(os.tmpdir(), 'bdff-skills-')),
    PRO_BROWSER_PRIVATE_ALLOW: '127.0.0.1,localhost', PRO_BROWSER_TOOL_MS: '4000',
  } })
  const P = await S.person(email, '윤가람')
  await S.join(P)
  await S.api(P.token, '/me/lang', { method: 'PUT', body: { lang: 'ko' } })
  const [main] = await S.api(P.token, '/threads')
  await S.q('delete from pro_messages where thread_id=$1', [main.id])
  await S.q('update pro_threads set conversation_id=null, status=null where id=$1', [main.id])

  // the six lecture files the person attached earlier in this chat (stored as attachments through the app's own upload)
  async function seedDocs(pdf) {
    const at = (min) => new Date(Date.now() - min * 60000).toISOString()
    await S.q(`insert into pro_messages(thread_id, role, kind, content, created_at) values ($1,'user','text',$2,$3)`, [main.id, { text: '다음 주 교육에 쓸 강의자료예요. 받아 두세요.' }, at(42)])
    for (const [i, name] of DOCS.entries()) {
      const isPdf = name.endsWith('.pdf')
      const r = await fetch(`http://127.0.0.1:${S.apiPort}/api/attachments`, { method: 'POST', headers: { Authorization: `Bearer ${P.token}`, 'x-file-name': encodeURIComponent(name),
        'Content-Type': isPdf ? 'application/pdf' : 'application/vnd.openxmlformats-officedocument.presentationml.presentation' }, body: isPdf ? pdf(name) : Buffer.from(`PK made-up slides ${name}`) })
      const f = await r.json()
      if (!r.ok) throw new Error(`attachment ${name}: ${JSON.stringify(f)}`)
      await S.q(`insert into pro_messages(thread_id, role, kind, content, created_at) values ($1,'user','file',$2,$3)`, [main.id, { name: f.name, url: f.url, ...(f.path ? { path: f.path } : {}), size: f.size, type: f.type, attached: true }, at(41.9 - i * 0.01)])
    }
    await S.q(`insert into pro_messages(thread_id, role, kind, content, created_at) values ($1,'agent','text',$2,$3)`, [main.id, { text: '강의자료 여섯 개를 받아 두었어요. 필요할 때 말씀해 주세요.' }, at(41.5)])
  }

  return {
    S, P, thread: main, driveUrl, zipBytes: ZIP_BYTES, zipPath: rel, seedDocs,
    async stop() {
      try {
        await S.q('delete from pro_messages where thread_id in (select id from pro_threads where user_id=$1)', [P.id]).catch(() => {})
        const { admin } = await import(pathToFileURL(path.join(SERVER, 'lib/supa.js')).href)
        for (const d of [`pgpt-pro/${P.id}/att`, `pgpt-pro/${P.id}`]) {
          const l = await admin.storage.from('files').list(d, { limit: 1000 }).catch(() => ({ data: [] }))
          const keys = (l.data || []).filter((o) => o.id).map((o) => `${d}/${o.name}`)
          if (keys.length) await admin.storage.from('files').remove(keys).catch(() => {})
        }
        await S.q('delete from notifications where tenant_id=$1', [tenant]).catch(() => {})
        await S.q('delete from pro_threads where user_id=$1', [P.id]).catch(() => {})
      } finally {
        fs.rmSync(path.dirname(host), { recursive: true, force: true })
        await S.stop()
        for (const s of servers) { s.closeAllConnections?.(); s.close() }
      }
    },
  }
}
