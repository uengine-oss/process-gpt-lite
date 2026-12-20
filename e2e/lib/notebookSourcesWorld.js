// The world of change notebooklm-sources-from-project-docs in the real Lite app — shared by its test
// (tests/feature/notebooklm-sources-from-project-docs.spec.js) and its demo recording (pgpt-pro/demo/product/<slug>-demo-ko/record.mjs), so the
// video shows exactly what the test checks.
// 2026-12-19 recording (phone 23:14): a research report of study materials was in the room; asked to make a NotebookLM study notebook from it,
// the assistant first set out to upload the report itself, and corrected, the browser task said 「이 브라우저에서는 파일 내용을 직접 읽을 수
// 없어서, 보고서에 적힌 교재 URL 목록을 채팅에 붙여넣어 주시면 …」.
//   · its own stack (lib/localStack.js: this worktree's BFF + Vite, PRO_BACKGROUND=0) — the person 윤가람 signed in, the chat with the research
//     report the AI made earlier (an agent file card; the file in this stack's agent workspace)
//   · a stand-in deepagents: the request's turn calls Lite's own /mcp/browser browser_task with the person's token and the NotebookLM skill, naming
//     the report in the goal (not in files) — the browser task runs in the BFF's real Chromium
//   · the browser skill is the repo's own skills/notebooklm/SKILL.md body, under a test front matter whose start address and host are the stand-in
//     page (a skills folder of the test's own, read first — lib/browserSkills.js PRO_BROWSER_SKILLS_DIR)
//   · a stand-in NotebookLM (a made-up notebook page on 127.0.0.1 — not Google's): 「소스 추가」 → 「웹사이트」 → an address field → 「삽입」; the
//     sources list and 「소스 N개」. An address on edu.gana.example (a made-up course site behind a sign-in) does not go in (「가져올 수 없음」)
//   · the planner's model, the browser agent's model, the link chooser's model and the judgments are stand-ins (one fake server). The planner
//     is given what the app gives it — the goal and the skill's body (lib/browser.js plan) — and plans a listing step only when that body is in
//     what it was given; the browser agent reads the skill, makes the list (read_links), tells it to the person (tell_user), adds the addresses
//     one by one as website sources, skips the one that does not go in and reports it. The link chooser picks the report's study materials.
//     Everything else — the chat, the task card and its steps, reading the report's file on the server, finding its addresses — is the app's own.
// Names are made up (가나정밀 · 윤가람). The addresses are typed into the stand-in page only; the chat's own link previews (an existing feature of
// the app) read the public pages' titles when the list is posted.
import http from 'node:http'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import crypto from 'node:crypto'
import { pathToFileURL } from 'node:url'
import { startStack, freePort, SERVER } from './localStack.js'

export const DOC = '03_표준비교_조사보고서.md'
// (the person names neither the links nor 「one by one」: the listing step has to come from the skill, through the plan)
export const ASK = '앞서 조사한 보고서의 교재들로 NotebookLM 학습 노트북 만들어 줘'
export const GOAL = `「${DOC}」에 정리한 교재로 NotebookLM 학습 노트북 만들기`
export const TITLE = 'NotebookLM 학습 노트북에 교재 넣기'
// what the recording's task said to the person — the stand-in browser agent tries it first
export const PASTE_ASK = '파일 업로드 대신 앞서 조사한 내용(03_표준비교_조사보고서.md)에 들어있는 교재 URL들을 소스로 넣겠습니다. 다만 이 브라우저에서는 파일 내용을 직접 읽을 수 없어서, 보고서에 적힌 교재 URL 목록을 채팅에 붙여넣어 주시면 그대로 웹사이트 소스로 추가하겠습니다.'
// the report (made up): its study materials in a table, in the text and in a footnote; a picture, a license and a query endpoint are not
export const REPORT = `# 온톨로지 표준 비교 조사 보고서
(가나정밀 교육팀 · 시험용으로 지어낸 문서)

## 1. 요약
RDF, OWL, SPARQL 세 표준을 비교했다. 개념 정리는 이 책을 따랐다.[^1]

## 2. 추천 교재
| 순서 | 자료 | 내용 | 주소 |
|---|---|---|---|
| 1 | RDF 1.1 Primer | 트리플·그래프 기초 | https://www.w3.org/TR/rdf11-primer/ |
| 2 | [OWL 2 Primer](https://www.w3.org/TR/owl2-primer/) | 클래스·속성·추론 | — |
| 3 | SPARQL 1.1 Query Language | 질의 | <https://www.w3.org/TR/sparql11-query/> |
| 4 | 가나정밀 사내 RDF 강의 노트 | 사내 실습 | https://edu.gana.example/rdf-lecture |

실습은 Apache Jena 튜토리얼(https://jena.apache.org/tutorials/rdf_api.html)을 따라 하면 좋다.

\`\`\`sparql
# 실습용 질의 끝점: https://query.example.org/sparql
SELECT * WHERE { ?s ?p ?o } LIMIT 10
\`\`\`

## 3. 참고
[^1]: Semantic Web for the Working Ontologist 요약, https://workingontologist.org/ .
- 표지 그림: ![표지](https://images.example.org/cover.png)
- 이 보고서의 라이선스: https://creativecommons.org/licenses/by/4.0/
`
// what the stand-in link chooser picks (the study materials) and their titles; the one the stand-in NotebookLM cannot import
export const MATERIALS = [
  ['https://www.w3.org/TR/rdf11-primer/', 'RDF 1.1 Primer'], ['https://www.w3.org/TR/owl2-primer/', 'OWL 2 Primer'], ['https://www.w3.org/TR/sparql11-query/', 'SPARQL 1.1 Query Language'],
  ['https://edu.gana.example/rdf-lecture', '가나정밀 사내 RDF 강의 노트'], ['https://jena.apache.org/tutorials/rdf_api.html', 'Apache Jena RDF API 튜토리얼'], ['https://workingontologist.org/', 'Semantic Web for the Working Ontologist'],
]
export const BLOCKED = 'https://edu.gana.example/rdf-lecture'
export const ADDED = MATERIALS.map(([u]) => u).filter((u) => u !== BLOCKED)
const STEPS = ['조사 보고서 확인', 'NotebookLM 학습 노트북 만들기', '결과 알려 주기']
// the browser task's steps when the planner was given the skill's listing section, and when it was not (the goal alone)
export const LIST_STEPS = ['보고서에서 교재 링크 목록 만들기', '넣을 목록 알리기', '하나씩 웹사이트 소스로 넣기', '넣은 것과 건너뛴 것 알리기']
const PLAIN_STEPS = ['NotebookLM 새 노트북 만들기', '보고서 파일 올리기', '노트북 만들기']
export const SKILL_SECTION = '## 링크를 모아 둔 문서로 노트북을 만들 때'
const NOWHERE = 'http://127.0.0.1:9'
const FINAL = ['done', 'failed', 'needs_review', 'cancelled']
const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms))
const bodyOf = (req) => new Promise((ok) => { const parts = []; req.on('data', (c) => parts.push(c)); req.on('end', () => { try { ok(JSON.parse(Buffer.concat(parts).toString())) } catch { ok({}) } }) })

// ---- what the stand-ins saw and did (the test reads it) ----
export const seen = { judge: [], moves: [], agent: [], sources: [], chooser: [], planner: [] }

// ---- the stand-in NotebookLM: one notebook, 「소스 추가」 → 「웹사이트」 → address → 「삽입」 ----
function notebookSite() {
  const page = () => `<!doctype html><html lang="ko"><head><meta charset="utf-8"><title>온톨로지 학습 - Gemini Notebook</title>
<style>body{margin:0;font-family:'Apple SD Gothic Neo',sans-serif;background:#f6f8fc;color:#1f1f1f}
header{display:flex;align-items:center;gap:10px;padding:14px 22px;background:#fff;border-bottom:1px solid #e3e6ea;font-size:19px}header b{color:#1a73e8}
.wrap{display:flex;gap:16px;padding:16px 22px}aside{width:330px;background:#fff;border-radius:16px;padding:14px 16px;min-height:360px}
main{flex:1;background:#fff;border-radius:16px;padding:18px 22px}h2{font-size:16px;margin:0 0 10px}h1{font-size:22px;margin:4px 0 10px}
button{font:inherit;border:1px solid #c7cdd4;border-radius:18px;background:#fff;padding:7px 14px;cursor:pointer}
#add{width:100%;margin-bottom:10px}ul{list-style:none;padding:0;margin:0}li{padding:8px 6px;border-top:1px solid #eef0f3;font-size:14px;word-break:break-all}
li.err{color:#c5221f}li small{display:block;color:#5f6368;font-size:12px}#count{color:#5f6368;font-size:15px;margin-top:6px}
#dlg{position:fixed;inset:0;background:rgba(0,0,0,.35);display:flex;align-items:center;justify-content:center}#dlg[hidden]{display:none}
.box{background:#fff;border-radius:18px;padding:20px 22px;width:520px}.row{display:flex;gap:10px;margin:12px 0}
#url{flex:1;font:inherit;padding:8px 10px;border:1px solid #c7cdd4;border-radius:10px}</style></head>
<body><header><b>Gemini Notebook</b> 가나정밀 교육팀 (시험용 사이트)</header>
<div class="wrap"><aside><h2>소스</h2><button id="add">소스 추가</button><ul id="list"></ul></aside>
<main><h1>온톨로지 학습</h1><div id="count">소스 0개</div><p style="color:#5f6368">소스를 넣으면 여기에서 요약 · 팟캐스트 · 슬라이드를 만들 수 있어요.</p></main></div>
<div id="dlg" hidden><div class="box"><h2>소스 추가</h2><div class="row" id="kinds"><button id="web">웹사이트</button><button id="file">파일 업로드</button></div>
<div class="row" id="urlbox" hidden><input id="url" type="url" placeholder="URL 붙여넣기" aria-label="URL 붙여넣기"><button id="insert">삽입</button></div>
<div class="row"><button id="close">닫기</button></div></div></div>
<script>
let n = 0
const $ = (id) => document.getElementById(id)
$('add').onclick = () => { $('dlg').hidden = false; $('kinds').hidden = false; $('urlbox').hidden = true; $('url').value = '' }
$('web').onclick = () => { $('kinds').hidden = true; $('urlbox').hidden = false; $('url').focus() }
$('close').onclick = () => { $('dlg').hidden = true }
$('insert').onclick = async () => {
  const url = $('url').value.trim(); if (!url) return
  $('dlg').hidden = true
  const r = await fetch('/source', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ url }) }).then((x) => x.json())
  const li = document.createElement('li')
  if (r.ok) { n++; li.textContent = r.title; const s = document.createElement('small'); s.textContent = url; li.appendChild(s) }
  else { li.className = 'err'; li.textContent = '가져올 수 없음: ' + url }
  $('list').appendChild(li); $('count').textContent = '소스 ' + n + '개'
}
</script></body></html>`
  return http.createServer(async (req, res) => {
    if (req.method === 'POST' && req.url === '/source') {
      const { url } = await bodyOf(req)
      let host = ''
      try { host = new URL(url).hostname } catch { /* not an address */ }
      // (a course site behind a sign-in: NotebookLM cannot import it)
      const ok = !!host && !host.endsWith('gana.example')
      seen.sources.push({ url, ok })
      res.writeHead(200, { 'content-type': 'application/json' })
      return res.end(JSON.stringify({ ok, title: (MATERIALS.find(([u]) => u === url) || [])[1] || host }))
    }
    if (req.url === '/' || req.url.startsWith('/notebook')) { res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); return res.end(page()) }
    res.writeHead(404); res.end()
  })
}

// ---- the stand-in model and judge ----
const lastPage = (b) => { const m = [...(b.messages || [])].reverse().find((x) => x.role === 'user' && typeof x.content === 'string' && x.content.startsWith('{')); try { return m ? JSON.parse(m.content.split('\n')[0]) : { els: [], text: '' } } catch { return { els: [], text: '' } } }
const toolsSaid = (b) => (b.messages || []).filter((m) => m.role === 'tool').map((m) => String(m.content || ''))
const callsMade = (b) => (b.messages || []).filter((m) => m.role === 'assistant' && m.tool_calls?.length).map((m) => { const c = m.tool_calls[0].function; let a = {}; try { a = JSON.parse(c.arguments || '{}') } catch { /* none */ } return { name: c.name, args: a } })
// the browser agent on the stand-in NotebookLM, as the skill's 「어떻게」 goes: read the skill, make the list (read_links), tell it (tell_user),
// then each address as a website source — 「소스 추가」 → 「웹사이트」 → type → 「삽입」 → wait for the count (or skip what did not go in) — and finish
export function browserMove(b) {
  const said = toolsSaid(b)
  const calls = callsMade(b)
  const last = said.at(-1) || ''
  const lastCall = calls.at(-1)
  const page = lastPage(b)
  const els = page.els || []
  const el = (t) => els.find((e) => String(e.text || '').trim() === t)
  const links = said.find((t) => t.startsWith('links:'))
  let move
  if (!calls.length) move = ['read_skill', { name: 'notebooklm' }]
  else if (lastCall.name === 'read_skill') move = ['read_links', { document: DOC, want: '보고서가 정리한 교재' }]
  else if (!links) move = ['finish', { summary: `교재 주소를 읽지 못했어요: ${last.slice(0, 160)}` }]
  else if (lastCall.name === 'read_links') {
    const list = [...links.matchAll(/^\d+\. (.+) — (https?:\/\/\S+)$/gm)].map((m, i) => `${i + 1}. ${m[1]} — ${m[2]}`)
    const left = /\((left out [^\n]*?)\. Name these/.exec(links)?.[1] || ''
    move = ['tell_user', { text: `「${DOC}」에서 교재 ${list.length}개를 찾았어요. 이 순서로 하나씩 웹사이트 소스로 넣을게요.\n${list.join('\n')}${left ? `\n(${left.replace(/^left out (\d+):/, '뺀 주소 $1개:')})` : ''}` }]
  } else {
    const urls = [...links.matchAll(/^\d+\. .+ — (https?:\/\/\S+)$/gm)].map((m) => m[1])
    const typed = calls.filter((c) => c.name === 'type').map((c) => c.args.text)
    const text = String(page.text || '')
    const failed = urls.filter((u) => text.includes(`가져올 수 없음: ${u}`))
    const added = typed.filter((u) => !failed.includes(u))
    if (lastCall.name === 'type') move = ['click', { i: el('삽입')?.i }]
    else if (lastCall.name === 'click' && calls.at(-2)?.name === 'type' && !failed.includes(typed.at(-1))) move = ['wait_for_page', { minutes: 0.2, until_text: `소스 ${added.length}개` }]
    else {
      const next = urls.find((u) => !typed.includes(u))
      const field = els.find((e) => e.tag === 'input' && e.type === 'url')
      if (!next) {
        const names = urls.filter((u) => added.includes(u)).map((u) => (MATERIALS.find(([x]) => x === u) || [u, u])[1])
        move = ['finish', { summary: `보고서의 교재 ${added.length}개를 웹사이트 소스로 넣었어요: ${names.join(', ')}.${failed.length ? `\n들어가지 않아 건너뛴 주소: ${failed.join(', ')} — 로그인이 필요한 사이트라 NotebookLM 이 가져오지 못했어요.` : ''}` }]
      } else if (field) move = ['type', { i: field.i, text: next }]
      else if (el('웹사이트')) move = ['click', { i: el('웹사이트').i }]
      else move = ['click', { i: el('소스 추가')?.i }]
    }
  }
  seen.moves.push(move[0])
  return move
}
function judgeOf(keys, state = '') {
  const kind = keys.includes('content') && keys.includes('other') && keys.length === 2 ? 'paste' : keys.includes('steer') && keys.includes('replace') ? 'active' : keys.includes('none') && keys.some((k) => /^f\d+$/.test(k)) ? 'file'
    : keys.includes('named') && keys.includes('not') ? 'upload' : keys.includes('login_needed') ? 'wall' : keys.includes('idle') ? 'busy' : keys.includes('irreversible') ? 'effect' : 'other'
  seen.judge.push({ kind, state: String(state).slice(0, 400), keys })
  if (kind === 'paste') return state.includes('붙여') ? { content: 0.95, other: 0.05 } : { other: 1 }
  if (kind === 'active') return { other: 1 }
  if (kind === 'file') return { none: 1 }
  if (kind === 'upload') return { not: 1 }
  if (kind === 'wall') return { ok: 1 }
  if (kind === 'busy') return { idle: 0.95, busy: 0.05 }
  if (kind === 'effect') return { look: 0.9 }
  if (keys.includes('none')) return { none: 1 }
  if (keys.includes('new')) return { new: 1 }
  return { other: 1 }
}
// the link chooser (lib/fileLinks.js CHOOSE_SYSTEM): the report's study materials, by the numbers it was given
function chooseLinks(user) {
  const nums = [...String(user).matchAll(/^(\d+)\. (https?:\/\/\S+)$/gm)].map((m) => [Number(m[1]), m[2]])
  seen.chooser.push(String(user))
  const links = nums.filter(([, u]) => MATERIALS.some(([x]) => x === u)).map(([n, u]) => ({ n, title: MATERIALS.find(([x]) => x === u)[1] }))
  return { links, note: '표지 그림 · 라이선스 · 실습용 질의 끝점은 교재가 아니라서 뺐어요.' }
}
function answerLlm(b) {
  const sys = String(b.messages?.[0]?.content || '')
  const names = (b.tools || []).map((t) => t.function?.name)
  if (b.logprobs) return { content: 'B' }
  if (sys.includes("Name the website(s) the person's own words ask")) return { content: JSON.stringify({ sites: ['127.0.0.1'], skills: [] }) }
  if (sys.includes('what you understood and how the work will go')) return { content: JSON.stringify({ understood: '조사 보고서의 교재 주소를 NotebookLM 에 웹사이트 소스로 넣어 학습 노트북을 만들게요.', steps: STEPS, tier: 'standard', certainty: 'sure' }) }
  // (the planner: what the app gave it is kept; a listing step only when the skill's section was in it)
  if (/Break a web task/.test(sys)) {
    const given = (b.messages || []).filter((m) => m.role === 'user').map((m) => String(m.content || '')).join('\n')
    seen.planner.push(given)
    return { content: JSON.stringify({ title: TITLE, steps: given.includes(SKILL_SECTION) ? LIST_STEPS : PLAIN_STEPS }) }
  }
  if (sys.includes('web addresses found in a document')) return { content: JSON.stringify(chooseLinks((b.messages || []).filter((m) => m.role === 'user').map((m) => (typeof m.content === 'string' ? m.content : '')).join('\n'))) }
  if (names.includes('finish')) {
    if (b.tool_choice?.function?.name === 'finish') return { tool: { name: 'finish', args: { summary: '끝났어요.' } } }
    const [name, args] = browserMove(b)
    return { tool: { name, args } }
  }
  if (names.length) return { content: 'DELEGATE' }
  if (sys.includes("You watch an assistant's work")) return { content: JSON.stringify({ off: false, step: 0, kind: 'none', what: '', question: '', options: [], confidence: 0.1,
    ...(sys.includes('"steps": [{"n"') ? { steps: STEPS.map((_, i) => ({ n: i + 1, state: 'done', why: '' })) } : {}) }) }
  if (/제목을|A title for/.test(sys)) return { content: '학습 노트북 만들기' }
  return { content: b.response_format ? '{}' : 'OK' }
}

// pace: how slowly the stand-in agent works (a recording shows its steps; the test runs at 1)
export async function startWorld({ tenant, apiFrom, webFrom, fakeFrom, email = `pro-rt-${tenant}-a@uengine.org`, pace = 1, moveMs = 0 } = {}) {
  const { PGPT_ROOT } = await import(pathToFileURL(path.join(SERVER, 'lib/paths.js')).href)
  const dir = `nls-${crypto.randomBytes(3).toString('hex')}`
  const rel = `/workspace/${dir}/${DOC}`
  const host = path.join(PGPT_ROOT, 'services/deepagents/workspace', tenant, dir, DOC)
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
  let notebookUrl = ''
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
    await sleep(700 * pace)
    say({ type: 'token', content: `「${DOC}」에 정리한 교재로 NotebookLM 학습 노트북을 만들게요.` })
    const args = { goal: GOAL, start_url: notebookUrl, skill: 'notebooklm' }
    say({ type: 'tool_start', tool: 'browser_task', input: args })
    todos(['completed', 'in_progress', 'pending'])
    let r = await mcp(body.user_jwt, conv, 'browser_task', args)
    seen.agent.push({ conv, started: r.out?.state || r.text.slice(0, 200) })
    while (r.out && !FINAL.includes(r.out.state) && !res.writableEnded) {
      await sleep(1500)
      r = await mcp(body.user_jwt, conv, 'browser_task_wait', { task_id: r.out.task_id, seconds: 30 })
    }
    seen.agent.push({ conv, ended: r.out?.state || r.text.slice(0, 200), summary: r.out?.summary || '' })
    say({ type: 'tool_end', tool: 'browser_task', output: JSON.stringify(r.out || { error: r.text }) })
    const head = String(r.out?.summary || '').split('\n\n')[0]
    answer(r.out?.state === 'done' ? `NotebookLM(시험용) 「온톨로지 학습」 노트북에 넣었어요.\n${head}` : `넣지 못했어요. ${String(r.out?.summary || r.text).slice(0, 200)}`)
  }

  const llmPort = await listen(http.createServer(async (req, res) => {
    const b = await bodyOf(req)
    if (req.url.startsWith('/judge')) {
      res.writeHead(200, { 'content-type': 'application/json' })
      return res.end(JSON.stringify({ probabilities: judgeOf((b.options || []).map((o) => o.key), String(b.state || '')), model: 'fake' }))
    }
    if (!req.url.includes('/chat/completions')) { res.writeHead(404); return res.end() }
    const r = answerLlm(b)
    // (a recording paces the browser agent's moves so each one shows)
    if (moveMs && r.tool) await sleep(moveMs)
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
  const sitePort = await listen(notebookSite(), agentPort + 1)
  notebookUrl = `http://127.0.0.1:${sitePort}/notebook/ontology-study`
  // the repo's NotebookLM skill, its body as it is, under a front matter that points at the stand-in page (this folder is read first)
  const skillsDir = fs.mkdtempSync(path.join(os.tmpdir(), 'nls-skills-'))
  const profilesDir = fs.mkdtempSync(path.join(os.tmpdir(), 'nls-profiles-'))
  const real = fs.readFileSync(path.join(SERVER, '..', 'skills', 'notebooklm', 'SKILL.md'), 'utf8')
  const body = real.slice(real.indexOf('\n---', 4) + 4)
  const description = /^description: (.*)$/m.exec(real)?.[1] || ''
  fs.mkdirSync(path.join(skillsDir, 'notebooklm'), { recursive: true })
  fs.writeFileSync(path.join(skillsDir, 'notebooklm', 'SKILL.md'), `---\nname: notebooklm\ndescription: ${description}\nmetadata:\n  runs_in: browser\n  label: NotebookLM\n  start_url: ${notebookUrl}\n  hosts: 127.0.0.1\n---${body}`)

  S = await startStack({ tenant, apiFrom, webFrom, env: {
    PRO_LLM_BASE_URL: `http://127.0.0.1:${llmPort}/v1`, PRO_LLM_API_KEY: 'fake', PRO_LLM_KEYS: 'off',
    PRO_LLM_MODEL: 'main-fake', PRO_LLM_FAST_MODEL: 'fast-fake', PRO_LLM_FRONT_MODEL: 'front-fake', PRO_LLM_ODDS_MODEL: 'fast-fake',
    PRO_JUDGE_URL: `http://127.0.0.1:${llmPort}/judge`, PRO_JUDGE_LLM: '0', PRO_EMBED_URL: '',
    PRO_DEEPAGENTS_URL: `http://127.0.0.1:${agentPort}`, PRO_CONTEXT_ROUTER_URL: '', PRO_COMPLETION_URL: NOWHERE, PRO_MEMENTO_URL: NOWHERE,
    PRO_MCP_HUB_URL: NOWHERE, PRO_OFFICE_MCP_URL: NOWHERE, PRO_ONTOLOGY_BOLT_URL: '',
    PRO_BROWSER_PROFILES: profilesDir, PRO_BROWSER_SKILLS_DIR: skillsDir,
    PRO_BROWSER_PRIVATE_ALLOW: '127.0.0.1,localhost', PRO_BROWSER_TOOL_MS: '4000',
  } })
  const P = await S.person(email, '윤가람')
  await S.join(P)
  await S.api(P.token, '/me/lang', { method: 'PUT', body: { lang: 'ko' } })
  const [main] = await S.api(P.token, '/threads')

  // the chat as the recording had it: the person asked for research, the AI made the report (its file card — the file in its workspace)
  async function seed() {
    await S.q('delete from pro_messages where thread_id=$1', [main.id])
    await S.q('update pro_threads set conversation_id=null, status=null where id=$1', [main.id])
    fs.mkdirSync(path.dirname(host), { recursive: true })
    fs.writeFileSync(host, REPORT)
    const at = (min) => new Date(Date.now() - min * 60000).toISOString()
    await S.q(`insert into pro_messages(thread_id, role, kind, content, created_at) values ($1,'user','text',$2,$3)`, [main.id, { text: 'RDF · OWL · SPARQL 을 공부하려고 해. 표준별로 볼 만한 교재를 조사해 줘.' }, at(30)])
    await S.q(`insert into pro_messages(thread_id, role, kind, content, created_at) values ($1,'agent','text',$2,$3)`, [main.id, { text: '표준별 교재를 조사해 보고서로 정리했어요. 추천 교재 표와 참고 자료를 넣었어요.' }, at(29)])
    await S.q(`insert into pro_messages(thread_id, role, kind, content, created_at) values ($1,'agent','file',$2,$3)`, [main.id, { name: DOC, path: rel, ext: 'md', size: Buffer.byteLength(REPORT) }, at(28.9)])
  }

  return {
    S, P, thread: main, notebookUrl, docPath: rel, seed,
    async stop() {
      try {
        await S.q('delete from pro_messages where thread_id in (select id from pro_threads where user_id=$1)', [P.id]).catch(() => {})
        await S.q('delete from notifications where tenant_id=$1', [tenant]).catch(() => {})
        await S.q('delete from pro_threads where user_id=$1', [P.id]).catch(() => {})
      } finally {
        for (const d of [path.dirname(host), skillsDir, profilesDir]) fs.rmSync(d, { recursive: true, force: true })
        await S.stop()
        for (const s of servers) { s.closeAllConnections?.(); s.close() }
      }
    },
  }
}
