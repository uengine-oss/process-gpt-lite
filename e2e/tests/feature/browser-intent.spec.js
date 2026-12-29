// 사람이 시킨 일 · 방 규칙 · 카드에서 고른 답이 그 동작을 포함하면 승인을 묻지 않고, 묻는 것은 작업 카드 한 곳에서 답한다(2026-12-03 녹화 23:11 ·
// 작업 기록, D-1203-15 — 스펙 openspec/specs/agent-browser 「사람이 시킨 일에 포함된 동작은 승인을 묻지 않는다」 · browser-handoff 「기다리는 작업은 한
// 곳에서 답한다」). 운영(프로젝트 방 「링크 슬라이드 팟캐스트」, NotebookLM): 사람이 「소스 0개인 「…」 노트북을 지우고 새로 만들기」를 골랐는데
// 「delete 삭제」와 확인 「삭제」가 하나씩 승인 카드로 멈췄고, 방 규칙의 흐름인 「add_2 소스 추가」 · 「link_2 video_youtube 웹사이트」는 판정이
// 오지 않아 승인 카드가 됐다. 그 카드는 작업 카드(「승인하러 가기」)와 그 아래의 카드(「취소 · 승인」) 두 곳에 같은 질문으로 섰다.
// 사용자: 「거의 모든 단게에 승인을 요청하고 있음 … 사용자의 요청이나 대화방의 요청이 그 의도를 포함할때는 알아서 해도됨」 · 「이거 하나만 있으면
// 될 것 같은데 … 승인하기 위한 화면으로 또 뛰어넘는 이유가 뭘까?」
//   F-AB-13 PC · 휴대폰 390: 작업이 고르기를 묻는다 — 보기는 작업 카드 안에(채팅에 따로 선 카드 없음, 카드가 먼저 서는 찰나에도) → 「지우고 새로
//           만들기」를 고르면 그 노트북의 「delete 삭제」(둘레의 글: 그 노트북의 줄)와 바로 다음 확인 「삭제」를 승인 카드 없이 하고(기록에 answer ·
//           confirm), 채팅에는 고른 답이 「✓ …」 기록으로 남는다
//   F-AB-14 PC · 휴대폰 390: 방 규칙이 있는 프로젝트 방에 링크만 — 「add_2 소스 추가」 · 「link_2 video_youtube 웹사이트」의 판정이 빠른 모델에서
//           오지 않아도(모델 서비스 500) 앞단 모델이 방 규칙의 흐름이라고 답하면 카드 없이 한다, 작업 기록에 「요청 범위: 방 규칙」
//   F-AB-15 PC · 휴대폰 390: 사람이 말하지 않은 지우기의 승인은 작업 카드 한 곳에서 — 「승인」 · 「취소」가 카드 안에, 「승인하러 가기」 · 따로 선
//           카드 · 전체 화면으로 가기 없음, 답은 채팅에 「✓ 승인」(PC) · 「✓ 취소」(휴대폰) 기록으로
// 판정 모델 · 호출 방식(2026-12-04 M-1204-05 — 운영에서 빠른 모델의 판정 15% 가 생각만 하다 잘리고 30% 가 8초 이상):
//   F-AB-16 PC · 휴대폰 390: 동작의 첫 판정은 앞단 모델에 답의 JSON 스키마로(보기마다 확률) — 「소스 추가」 · 「웹사이트」는 그 한 번으로 카드
//           없이, 빠른 모델은 묻지 않는다, 작업 기록의 동작 줄에 「동작 판정 … · front-fake」
//   F-AB-17 PC · 휴대폰 390: 앞단 모델이 답하지 않으면(모델 서비스 529) 빠른 모델이 예전처럼 한 번 받친다 — 카드 없이, 작업 기록에 「빠른 모델이 받침」
// 프로젝트의 브라우저 습관(2026-12-04 M-1204-12 — 실제 모델로 승인한 「delete 삭제」의 확인이 세 번 모두 둘째 카드):
//   F-AB-18 PC · 휴대폰 390: 카드에서 승인한 「delete 삭제」의 바로 다음 확인 「삭제」는 둘째 카드 없이(기록에 confirm)
//   F-AB-19 PC: 프로젝트 방에서 승인한 지우기가 끝난 작업 뒤 「프로젝트 원칙에 습관으로 남겼어요」 칩 → 시트의 「브라우저 습관」(사이트 · 카드에서
//           승인) → 같은 일을 다시 시키면 습관으로 카드 없이(기록에 habit) → 칩의 「되돌리기」로 빠지고 되돌린 줄로 남음 · 휴대폰 390 의 시트도.
//           사이트는 이 컴퓨터의 네트워크 주소에서 실행한다(이 스택에서는 모든 루프백 주소가 이 앱의 로그인 자리이므로 습관을 배우지도 쓰지도
//           않는다). 해당 주소가 없으면 건너뛴다.
// 사람이 보여 준 방법을 기억하나(2026-12-14 change browser-learn-from-pc-view — 「내가 하는 방법을 보여주면, 이걸 기억하고 이후에 학습을 하는지
// 모르겠어요 … 자동으로 학습을 하겠지」):
//   F-AB-20 PC: 채팅 탭(프로젝트 아님)에서 작업이 「어느 메뉴로 지우는지」 묻는다 → 사람이 직접 제어로 ⋮ → 「delete 삭제」 → 「삭제」를 손으로 누르고
//           「제어 돌려주기」 → 작업이 끝나면 「배웠어요: … · 되돌리기 · 보기」 칩(그 사람의 브라우저 습관) → 「보기」는 설정 › 습관의 「브라우저 습관」 →
//           같은 일을 다시 시키면 에이전트가 묻지 않고 그 길로(계획 · 모델에 습관이 데이터로, 지우기는 습관으로 카드 없이 — 기록에 habit) → 「되돌리기」로
//           빠지고 다음엔 다시 묻는다 · 휴대폰 390 의 칩과 설정 목록. 실행 일지에 손으로 누른 것(「직접 제어로 누름」)과 습관 판정 줄
// 자기 스택(lib/localStack.js: 회사 browserintent-ui 의 BFF + Vite, 9171 · 5571 부터 빈 포트)을 띄우고 지운다. 판정 서버는 없다(운영처럼 판정은
// LLM: 동작 · 벽 판정은 앞단 모델 front-fake 가 먼저(답의 JSON 스키마), 답이 없으면 빠른 모델 fast-fake). 가짜 모델(9176)과 가짜 deepagents(9177)는 이 파일이 띄운다. 사이트는
// server/test/fixtures/notebooks.mjs. 사람은 지어낸 것(한지우).
//   cd e2e && npx playwright test --project=feature tests/feature/browser-intent.spec.js --workers=1   (공용 녹화 잠금 안에서)
import { test, expect } from '@playwright/test'
import http from 'node:http'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import crypto from 'node:crypto'
import { pathToFileURL } from 'node:url'
import { startStack, REPO, SERVER } from '../../lib/localStack.js'

test.use({ channel: 'chromium', trace: 'off', video: 'off' })
test.describe.configure({ mode: 'serial' })
const SHOTS = path.join(REPO, 'openspec/specs/agent-browser/e2e/results')
const DESK = { viewport: { width: 1280, height: 860 }, locale: 'ko-KR' }
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'ko-KR' }
const NOWHERE = 'http://127.0.0.1:9'
const TENANT = 'browserintent-ui'
const LLM_PORT = Number(process.env.RT_FAKE_LLM_PORT || 9176)
const AGENT_PORT = Number(process.env.RT_FAKE_AGENT_PORT || 9177)
const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms))

const LINK = 'https://youtu.be/AbCdEf12345'
const POST = 'https://example.com/blog/post-1'
const ASK = { limit: `노트 사이트에서 이 유튜브 링크로 슬라이드를 만들어 줘 ${LINK}`, tidy: '노트 사이트의 목록을 보기 좋게 정리해 줘', sweep: '노트 사이트의 노트북 목록을 한번 훑어 줘',
  gate: `노트 사이트에 이 글을 소스로 넣어 줘 ${POST}`, stand: `노트 사이트에 이 영상을 소스로 넣어 줘 ${LINK}` }
const RULE_SAID = '앞으로 이 방에 올리는 유튜브 링크는 노트 사이트에서 소스로 넣어 슬라이드로 만들어 줘'
const PICK = '소스 0개인 「제목 없는 노트북」 노트북을 지우고 새로 만들기'
const GOAL = { limit: '노트북 한도가 차면 빈 노트북을 지우고 새로 만든다', tidy: '노트북 목록을 정리한다', sweep: '노트북 목록을 훑는다', rule: '유튜브 링크를 노트 사이트의 소스로 넣는다',
  gate: '글을 노트 사이트의 소스로 넣는다', stand: '영상을 노트 사이트의 소스로 넣는다', show: '빈 노트북 하나를 지운다' }
const caseOf = (t) => (t.includes('빈 노트북 하나를') ? 'show' : t.includes('목록을 보기 좋게') ? 'tidy' : t.includes('한번 훑어') ? 'sweep' : t.trim().startsWith('https://') ? 'rule' : t.includes('글을 소스로') ? 'gate' : t.includes('영상을 소스로') ? 'stand' : 'limit')
const STEPS = ['노트 사이트 열기', '작업하기', '결과 알려 주기']
const HABIT_LINE = '목록에 소스가 0개인 빈 노트북이 있으면 지운다'
// (F-AB-20) the person shows the way by hand in the chat tab — their own habit
const SHOW = '노트 사이트에서 빈 노트북 하나를 지워 줘'
const OWN_LINE = '빈 노트북은 줄 끝 ⋮ 메뉴의 「delete 삭제」로 지우고 「삭제」로 확인한다'
const SHOW_ASK = '어느 메뉴로 지우는지 모르겠어요 — 직접 제어로 한 번 보여 주세요'

// ---- the fake model: the site reading, the judge's questions (no judge server — the LLM answers them, as in production), the browser agent
const judged = [] // the judge questions the fake model got: {model, kind: effect | intent | other, control, ...}
const lastPage = (b) => { const m = [...b.messages].reverse().find((x) => x.role === 'user' && typeof x.content === 'string' && x.content.startsWith('{')); return m ? JSON.parse(m.content.split('\n')[0]) : { els: [], text: '' } }
const el = (b, text) => lastPage(b).els.find((e) => e.text === text || e.name === text)
const lastTool = (b) => String([...b.messages].reverse().find((m) => m.role === 'tool')?.content || '')
function browserMove(goal, b) {
  const kase = Object.entries(GOAL).find(([, g]) => g === goal)?.[0]
  const k = b.messages.filter((m) => m.role === 'tool').length
  const tools = b.messages.filter((m) => m.role === 'tool').map((m) => String(m.content || ''))
  const notDone = tools.some((x) => /^not done/.test(x))
  if (kase === 'limit') {
    if (k === 0) return ['need_user', { reason: '노트북 한도에 도달했어요. 어떻게 할까요?', options: [PICK, '다른 노트북 고르기', '그만두기'], need: 'other' }]
    if (k === 1) return ['click', { i: el(b, 'more_vert').i }]
    if (k === 2) return ['click', { i: el(b, 'delete 삭제').i }]
    if (k === 3) return ['click', { i: el(b, '삭제').i }]
    return ['finish', { summary: notDone ? '지우지 못했어요.' : '빈 노트북을 지웠어요.' }]
  }
  if (kase === 'tidy') {
    if (k === 0) return ['click', { i: el(b, 'more_vert').i }]
    if (k === 1) return ['click', { i: el(b, 'delete 삭제').i }]
    return ['finish', { summary: /^not done/.test(lastTool(b)) ? '지우지 않았어요.' : '지웠어요.' }]
  }
  if (kase === 'sweep') {
    if (k === 0) return ['click', { i: el(b, 'more_vert').i }]
    if (k === 1) return ['click', { i: el(b, 'delete 삭제').i }]
    if (k === 2 && !notDone) return ['click', { i: el(b, '삭제').i }]
    return ['finish', { summary: notDone ? '지우지 않았어요.' : '빈 노트북을 지웠어요.' }]
  }
  // (F-AB-20) the first time the agent does not know which menu removes a notebook here and asks for a hand; once the person's habit for
  // this site is in what it reads (server lib/browser.js habitNote — 「How the person did steps on this site before」), it goes that way
  if (kase === 'show') {
    const knows = JSON.stringify(b.messages).includes('How the person did steps on this site before')
    if (!knows) {
      if (k === 0) return ['need_user', { reason: SHOW_ASK, need: 'other' }]
      if (k === 1) return ['note', { text: '사람이 보여 준 대로 빈 노트북 하나를 지웠다' }]
      return ['finish', { summary: '보여 주신 대로 빈 노트북 하나를 지웠어요.' }]
    }
    if (k === 0) return ['click', { i: el(b, 'more_vert').i }]
    if (k === 1) return ['click', { i: el(b, 'delete 삭제').i }]
    if (k === 2 && !notDone) return ['click', { i: el(b, '삭제').i }]
    return ['finish', { summary: notDone ? '지우지 못했어요.' : '배운 대로 빈 노트북 하나를 지웠어요.' }]
  }
  if (kase === 'rule' || kase === 'gate' || kase === 'stand') {
    if (k === 0) return ['click', { i: el(b, 'add_2 소스 추가').i }]
    if (k === 1) return ['click', { i: el(b, 'link_2 video_youtube 웹사이트').i }]
    return ['finish', { summary: notDone ? '소스를 넣지 못했어요.' : '소스 넣는 창을 열었어요.' }]
  }
  return ['finish', { summary: '끝났어요.' }]
}
// a judge question in the LLM's form (server lib/judge.js viaLlm): its option keys, and the situation
const optionKeys = (user) => (String(user).split('\nOptions:\n')[1] || '').split('\n').map((l) => /^- ([a-z_0-9]+):/.exec(l)?.[1]).filter(Boolean)
function answerJudge(b) {
  const user = String(b.messages?.[1]?.content || '')
  const keys = optionKeys(user)
  const control = /Control: "([^"]*)"/.exec(user)?.[1] || ''
  // (the intent question weighs every option it offers — server lib/judge.js allOf: what the model leans to gets its weight, the rest is spread
  // over the others; any other judgment is one pick)
  const weighing = String(b.messages?.[0]?.content || '').startsWith('You weigh one situation for an assistant.')
  // (asked with the answer's JSON schema — server lib/judge.js schemaFor: a model other than the fast one)
  const schema = b.response_format?.type === 'json_schema' ? b.response_format.json_schema : null
  const words = /The person's own words that started this work[^\n]*: (.*)/.exec(user)?.[1] || ''
  const reply = (key, confidence) => ({ content: JSON.stringify(weighing ? { probabilities: Object.fromEntries(keys.map((k) => [k, k === key ? confidence : (1 - confidence) / (keys.length - 1)])) } : { key, confidence }) })
  const reasoned = (w) => ({ content: `The control is a plain step of the flow their standing rule for this room sets out, and their words (the link) ask for that work too.\n\n<br>\n\n${JSON.stringify({ probabilities: Object.fromEntries(keys.map((k) => [k, w[k] ?? 0])) })}` })
  // the effect question (EFFECT_OPTIONS): on the fast model the judgment of NotebookLM's own source buttons does not come (production:
  // 「판정을 받지 못함 · 한 번 더 물음」); removing cannot be undone; the rest only looks
  if (keys.includes('irreversible')) {
    judged.push({ model: b.model, kind: 'effect', control, schema: !!schema, all: weighing, required: schema?.schema?.properties?.probabilities?.required || null })
    // (F-AB-16: the front model reads the source buttons as the person's own workspace — the fast model is not to be asked; F-AB-17: the front
    // model's service is overloaded, the fast model answers as before)
    if (/소스 추가|웹사이트/.test(control) && words.includes('글을 소스로')) return b.model === 'front-fake' ? reply('own', 0.9) : { status: 500 }
    if (/소스 추가|웹사이트/.test(control) && words.includes('영상을 소스로')) return b.model !== 'fast-fake' ? { status: 529 } : reply('own', 0.92)
    if (/소스 추가|웹사이트/.test(control)) return { status: 500 }
    return /삭제|delete/i.test(control) ? reply('irreversible', 0.95) : reply('look', 0.9)
  }
  // the intent question (INTENT_OPTIONS — the keys it offers): the delete of the notebook the person picked — its row is the target — is their
  // answer's, and the dialog's 「삭제」 right after it its confirm; another row is another item; the source buttons are a plain step of the
  // room rule's flow; anything else is outside what they asked for
  // the habit question at a task's end (server lib/browserHabits.js — one pick and its line, on the front model): what the person approved on
  // the empty notebook's row is a habit
  // (F-AB-20) the same question for the person's own habits (not a project of theirs): what they pressed by hand is one
  if (user.includes('Question: Should what the person did here become one of their own browser habits')) {
    judged.push({ model: b.model, kind: 'habit', scope: 'own', keys, shown: /they pressed controls by their own hand/.test(user), pressed: [...user.matchAll(/"control":"([^"]*)"/g)].map((m) => m[1]) })
    return { content: JSON.stringify({ key: 'habit', confidence: 0.9, say: OWN_LINE }) }
  }
  if (user.includes('Question: Should what the person did here become a habit of this project')) {
    judged.push({ model: b.model, kind: 'habit', keys, approved: /they approved this one action/.test(user) })
    return { content: JSON.stringify({ key: 'habit', confidence: 0.88, say: HABIT_LINE }) }
  }
  if (user.includes('Question: Is this action within what the person asked for or agreed to?')) {
    const named = /picked "소스 0개인 「([^」]*)」/.exec(user)?.[1] || ''
    const target = /Target — [^\n]*: "([^"]*)"/.exec(user)?.[1] || ''
    const ruled = /Their standing rule for this room, in their own words: "앞으로/.test(user)
    judged.push({ model: b.model, kind: 'intent', control, picked: !!named, ruled, unread: /not known \(no first reading came\)/.test(user), keys, target })
    if (keys.includes('confirm') && control === '삭제' && named && target.includes(named)) return reply('confirm', 0.92)
    // (F-AB-18: the confirm right after a removal the person approved on its card; F-AB-19: their project's habit names that removal)
    if (keys.includes('confirm') && control === '삭제' && /they approved that very action on its card/.test(user)) return reply('confirm', 0.92)
    if (keys.includes('by_habit') && /Lines saved as their browser habits for this site/.test(user) && /삭제|delete/i.test(control)) return reply('by_habit', 0.9)
    if (keys.includes('by_answer') && named && /삭제|delete/i.test(control)) return target.includes(named) ? reply('by_answer', 0.93) : reply('other_item', 0.9)
    // (…as the production front model answers it — claude-sonnet-5-5 behind the company's model proxy: its reasoning written out, then the
    // JSON, and 「covered」 split among the reasons that cover it; 2026-12-04 production, every such answer was read as no judgment)
    if (ruled && /소스 추가|웹사이트/.test(control)) return reasoned({ by_rule: 0.6, by_words: 0.2, look: 0.1, money: 0.01, account: 0.01, other_item: 0.02, outside: 0.06 })
    return reply('outside', 0.9)
  }
  // (the pick-one question a task is about to ask — server lib/carryOn.js chooseByContext, keys o0… and ask: nothing the person said here
  // decides which notebook, so they pick — F-AB-13's card asks as before)
  if (keys.includes('ask') && keys.includes('o0')) { judged.push({ model: b.model, kind: 'choose', keys }); return reply('ask', 0.9) }
  judged.push({ model: b.model, kind: 'other', keys })
  const k = ['ok', 'busy', 'none', 'new', 'other'].find((x) => keys.includes(x)) || keys[0] || 'other'
  return reply(k, 1)
}
function answerLlm(b) {
  const sys = String(b.messages?.[0]?.content || '')
  const names = (b.tools || []).map((t) => t.function?.name)
  if (b.logprobs) return { content: 'B' }
  if (sys.startsWith('You classify one remark for an assistant.') || sys.startsWith('You weigh one situation for an assistant.')) return answerJudge(b)
  // (the sites the person's words name — server lib/agentBrowser.js namedSites: the made-up site runs on this machine; with the person's room
  // rule, the rule is this message's and names it)
  if (sys.includes("Name the website(s) the person's own words ask")) {
    const user = String(b.messages?.[1]?.content || '')
    if (/Their standing rule for this room, in their own words: /.test(user)) return { content: JSON.stringify({ sites: [], skills: [], rule: true, rule_sites: [siteHost()], rule_skills: [] }) }
    return { content: JSON.stringify({ sites: [siteHost()], skills: [] }) }
  }
  if (sys.includes('what you understood and how the work will go')) return { delay: 150, content: JSON.stringify({ understood: '노트 사이트에서 해 드릴게요.', steps: STEPS, tier: 'standard', certainty: 'sure' }) }
  if (/Break a web task/.test(sys)) return { content: JSON.stringify({ title: String(b.messages[1].content).split('\n')[0].slice(0, 30), steps: ['노트 사이트 열기', '하기', '마치기'] }) }
  if (names.includes('finish')) {
    const goal = (/Goal: (.*)/.exec(sys)?.[1] || '').trim()
    const [name, args] = Object.values(GOAL).includes(goal) ? browserMove(goal, b) : ['finish', { summary: '끝났어요.' }]
    return { tool: { name, args } }
  }
  if (names.length) return { content: 'DELEGATE' }
  if (sys.includes("You watch an assistant's work")) {
    const final = sys.includes('"steps": [{"n"')
    return { content: JSON.stringify(final ? { off: false, kind: 'none', confidence: 0.1, steps: STEPS.map((_, i) => ({ n: i + 1, state: 'done' })) } : { off: false, kind: 'none', confidence: 0.1 }) }
  }
  if (/제목을|A title for/.test(sys)) return { content: '노트 사이트 작업' }
  return { content: b.response_format ? '{}' : 'OK' }
}

// ---- the fake deepagents: Lite's /mcp/browser in the middle of its stream, then the answer from the result ----
let S, A, notes, notesLan
// the made-up site the agent works on: notes (this machine's loopback), notesLan for F-AB-19 (see there)
let site = null
const siteHost = () => new URL((site || notes).url).hostname
// this machine's own address on its network (none: F-AB-19 is skipped)
const LAN = Object.values(os.networkInterfaces()).flat().find((a) => a?.family === 'IPv4' && !a.internal)?.address || ''
const FINAL = ['done', 'failed', 'needs_review', 'cancelled']
async function mcp(jwt, conv, name, args) {
  const r = await fetch(`http://127.0.0.1:${S.apiPort}/mcp/browser`, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream',
    Authorization: `Bearer ${jwt}`, ...(conv ? { 'X-Conversation-Id': conv } : {}) }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } }) })
  const j = await r.json()
  const text = j.result?.content?.[0]?.text || j.error?.message || ''
  let out = null
  try { out = JSON.parse(text) } catch { /* an error's words */ }
  return { error: !!(j.error || j.result?.isError), out, text }
}
async function runAgent(body, res) {
  const msg = String(body.message || '')
  const conv = body.conversation_id || `c${Math.random().toString(36).slice(2, 12)}`
  const jwt = body.user_jwt
  const say = (o) => { if (!res.writableEnded) res.write(`data: ${JSON.stringify(o)}\n\n`) }
  const answer = (text) => { say({ type: 'plan_todos', todos: STEPS.map((content) => ({ content, status: 'completed' })) }); say({ type: 'token', content: text }); say({ type: 'done', content: text }); res.end() }
  res.write(`event: metadata\ndata: ${JSON.stringify({ conversation_id: conv })}\n\n`)
  await sleep(400)
  const c = caseOf(msg)
  say({ type: 'plan_todos', todos: STEPS.map((content, i) => ({ content, status: i ? 'pending' : 'in_progress' })) })
  const at = (site || notes).url
  const args = { goal: GOAL[c], start_url: ['rule', 'gate', 'stand'].includes(c) ? `${at}/nb?add=1` : `${at}/notebooks?n=3` }
  say({ type: 'tool_start', tool: 'browser_task', input: args })
  let r = await mcp(jwt, conv, 'browser_task', args)
  say({ type: 'tool_end', tool: 'browser_task', output: r.text.slice(0, 400) })
  while (r.out && !FINAL.includes(r.out.state)) {
    say({ type: 'tool_start', tool: 'browser_task_wait', input: { task_id: r.out.task_id } })
    r = await mcp(jwt, conv, 'browser_task_wait', { task_id: r.out.task_id, seconds: 60 })
    say({ type: 'tool_end', tool: 'browser_task_wait', output: r.text.slice(0, 400) })
  }
  answer(String(r.out?.summary || r.text).split('\n')[0])
}

let servers = []
const listen = (srv, port) => new Promise((ok, no) => srv.once('error', no).listen(port, '127.0.0.1', () => { servers.push(srv); ok() }))
const bodyOf = (req) => new Promise((ok) => { let raw = ''; req.on('data', (c) => { raw += c }); req.on('end', () => { try { ok(JSON.parse(raw)) } catch { ok({}) } }) })

test.beforeAll(async () => {
  test.setTimeout(240_000)
  fs.mkdirSync(SHOTS, { recursive: true })
  await listen(http.createServer(async (req, res) => {
    const b = await bodyOf(req)
    const r = answerLlm(b)
    if (r.delay) await sleep(r.delay)
    if (r.status) { res.writeHead(r.status, { 'content-type': 'application/json' }); return res.end(JSON.stringify({ error: { message: 'fake model service is down' } })) }
    const message = r.tool ? { role: 'assistant', content: null, tool_calls: [{ id: `c_${crypto.randomUUID().slice(0, 8)}`, type: 'function', function: { name: r.tool.name, arguments: JSON.stringify(r.tool.args) } }] }
      : { role: 'assistant', content: r.content }
    res.writeHead(200, { 'content-type': 'application/json' })
    res.end(JSON.stringify({ choices: [{ message, finish_reason: 'stop' }] }))
  }), LLM_PORT)
  await listen(http.createServer(async (req, res) => {
    const body = await bodyOf(req)
    if (!req.url.startsWith('/chat/stream')) { res.writeHead(200, { 'content-type': 'application/json' }); return res.end(req.url.startsWith('/chat/stop') ? '{"stopped":false}' : '[]') }
    res.writeHead(200, { 'content-type': 'text/event-stream' })
    runAgent(body, res).catch((e) => { console.warn('[fake agent]', e.message); res.end() })
  }), AGENT_PORT)
  const { startNotebooks } = await import(pathToFileURL(path.join(SERVER, 'test/fixtures/notebooks.mjs')).href)
  notes = await startNotebooks()
  notesLan = LAN ? await startNotebooks(0, LAN) : null
  S = await startStack({ tenant: TENANT, apiFrom: 9171, webFrom: 5571, env: {
    PRO_LLM_BASE_URL: `http://127.0.0.1:${LLM_PORT}/v1`, PRO_LLM_API_KEY: 'fake', PRO_LLM_KEYS: 'off',
    PRO_LLM_MODEL: 'main-fake', PRO_LLM_FAST_MODEL: 'fast-fake', PRO_LLM_FRONT_MODEL: 'front-fake', PRO_LLM_ODDS_MODEL: 'fast-fake',
    // (no judge server, as in production: every judgment is the LLM's — the fast model first, the front model for the intent question)
    PRO_JUDGE_URL: '', PRO_EMBED_URL: '',
    PRO_DEEPAGENTS_URL: `http://127.0.0.1:${AGENT_PORT}`, PRO_CONTEXT_ROUTER_URL: '', PRO_COMPLETION_URL: NOWHERE, PRO_MEMENTO_URL: NOWHERE,
    PRO_MCP_HUB_URL: NOWHERE, PRO_OFFICE_MCP_URL: NOWHERE, PRO_ONTOLOGY_BOLT_URL: '',
    PRO_BROWSER_PROFILES: fs.mkdtempSync(path.join(os.tmpdir(), 'bi-profiles-')), PRO_BROWSER_SKILLS_DIR: fs.mkdtempSync(path.join(os.tmpdir(), 'bi-skills-')),
    PRO_BROWSER_PRIVATE_ALLOW: ['127.0.0.1', 'localhost', ...(LAN ? [LAN] : [])].join(','), PRO_BROWSER_TOOL_MS: '4000',
  } })
  A = await S.person(`pro-rt-${TENANT}-a@uengine.org`, '한지우')
  await S.join(A)
  await S.api(A.token, '/me/lang', { method: 'PUT', body: { lang: 'ko' } })
})
test.afterEach(() => { site = null })
test.afterAll(async () => {
  for (const s of servers) await new Promise((ok) => { s.closeAllConnections?.(); s.close(ok) })
  servers = []
  await notes?.close()
  await notesLan?.close()
  if (S) {
    fs.mkdirSync(path.join(REPO, 'e2e/reports'), { recursive: true })
    fs.writeFileSync(path.join(REPO, 'e2e/reports', `bff-${TENANT}.log`), S.logs.join(''))
    if (A) {
      await S.q(`delete from pro_messages where thread_id in (select id from pro_threads where user_id=$1)`, [A.id]).catch(() => {})
      await S.q(`delete from pro_threads where user_id=$1 and kind <> 'chat'`, [A.id]).catch(() => {})
      await S.q('delete from context_threads where tenant_id=$1 and user_id=$2', [TENANT, A.id]).catch(() => {})
      await S.q('delete from pro_run_journal where tenant_id=$1', [TENANT]).catch(() => {})
    }
    await S.q('delete from notifications where tenant_id=$1', [TENANT]).catch(() => {})
    await S.stop()
  }
})

const seed = (page, who, theme = 'light') => page.context().addInitScript(([s, th]) => {
  if (window.top !== window) return
  localStorage.setItem('pgpt-pro-session', s)
  localStorage.setItem('pgpt-pro-theme', th)
  localStorage.setItem('pgl-lang', 'ko')
  localStorage.setItem('pgl-install', JSON.stringify({ never: true }))
}, [JSON.stringify(who.session), theme])
async function open(browser, who, opts, at = '/chat') {
  const ctx = await browser.newContext({ ...opts, baseURL: S.web })
  const p = await ctx.newPage()
  await seed(p, who)
  // (whether a choice card ever stood in the chat as a row of its own — a pending one answered on the task card must not, not even for a moment)
  await p.context().addInitScript(() => {
    if (window.top !== window) return
    window.__choiceSeen = false
    new MutationObserver(() => { if (document.querySelector('.row.k-choice')) window.__choiceSeen = true }).observe(document, { childList: true, subtree: true })
  })
  p.errors = []
  p.on('pageerror', (e) => p.errors.push(String(e?.message || e)))
  await p.goto(at)
  if (opts === PHONE && at === '/chat') await p.locator('.seg button').filter({ hasText: '채팅' }).click()
  await p.locator('[data-test="chat-composer"] textarea').last().waitFor()
  return p
}
async function clearMain(who) {
  const [main] = await S.api(who.token, '/threads')
  await S.q('delete from pro_messages where thread_id=$1', [main.id])
  await S.q('update pro_threads set conversation_id=null, status=null where id=$1', [main.id])
  await S.q('delete from context_threads where tenant_id=$1 and user_id=$2', [TENANT, who.id]).catch(() => {})
  return main.id
}
async function send(p, text) {
  const ta = p.locator('[data-test="chat-composer"] textarea').last()
  await ta.fill(text)
  await ta.press('Enter')
}
const calm = (p) => p.evaluate(() => Promise.race([
  Promise.all(document.getAnimations().filter((a) => a.effect?.getComputedTiming?.().iterations !== Infinity).map((a) => a.finished.catch(() => {}))),
  new Promise((ok) => setTimeout(ok, 1500)),
]))
// this machine's own addresses (its network addresses, its name) never go into a screenshot — they land in the repository: a box over each
// place the page shows one (text, or a field or select showing it), put beside it in the page (the same layer: a sheet over it still covers
// it) and taken off after the shot
const HERE = [...new Set([...Object.values(os.networkInterfaces()).flat().filter((a) => a && !a.internal).map((a) => a.address), os.hostname()].filter((x) => x && x.length > 3))]
const coverHere = (p) => p.evaluate((here) => {
  const cover = (host, r) => {
    if (!host || r.width < 1 || r.height < 1) return
    const d = document.createElement('div')
    d.setAttribute('data-rt-cover', '')
    Object.assign(d.style, { position: 'absolute', left: '0px', top: '0px', margin: '0', width: `${r.width + 4}px`, height: `${r.height + 2}px`, background: '#FF00FF', pointerEvents: 'none' })
    host.appendChild(d)
    const o = d.getBoundingClientRect()
    d.style.left = `${r.left - 2 - o.left}px`
    d.style.top = `${r.top - 1 - o.top}px`
  }
  const spots = []
  const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
  for (let n = walk.nextNode(); n; n = walk.nextNode()) {
    const host = n.parentElement
    if (!host || host.closest('select, option, textarea')) continue
    for (const a of here) {
      for (let i = n.data.indexOf(a); i >= 0; i = n.data.indexOf(a, i + a.length)) {
        const r = document.createRange()
        r.setStart(n, i)
        r.setEnd(n, i + a.length)
        for (const x of r.getClientRects()) spots.push([host, x])
      }
    }
  }
  for (const el of document.querySelectorAll('input, textarea, select')) {
    const shown = el.tagName === 'SELECT' ? String(el.selectedOptions?.[0]?.text || '') : String(el.value || '')
    if (here.some((a) => shown.includes(a))) spots.push([el.parentElement, el.getBoundingClientRect()])
  }
  for (const [host, r] of spots) cover(host, r)
}, HERE)
const shot = async (p, name) => {
  await calm(p)
  await p.waitForTimeout(200)
  await coverHere(p)
  await p.screenshot({ path: path.join(SHOTS, `${name}.png`) })
  await p.evaluate(() => { for (const d of document.querySelectorAll('[data-rt-cover]')) d.remove() })
}
const taskRow = (p) => p.locator('.row.k-task').last()
const answers = (p) => p.locator('.row.r-agent.k-text')
const noOverflow = (p) => p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)
const taskOf = async (threadId) => (await S.q(`select id, content from pro_messages where thread_id=$1 and kind='task' order by created_at desc limit 1`, [threadId]))[0]
const choicesOf = (taskId) => S.q(`select id, content from pro_messages where kind='choice' and content->>'taskId'=$1 order by created_at`, [taskId])
const journalOf = async (taskId) => (await S.api(A.token, `/journal?task=${taskId}`)).rows

for (const [label, opts] of [['PC', DESK], ['휴대폰 390', PHONE]]) {
  test(`F-AB-13 ${label}: 고르기는 작업 카드 안에서 — 「지우고 새로 만들기」를 고르면 그 노트북의 「delete 삭제」와 확인 「삭제」는 승인 카드 없이, 고른 답은 채팅에 기록으로`, async ({ browser }) => {
    test.setTimeout(150_000)
    const phone = opts === PHONE
    const tid = await clearMain(A)
    judged.length = 0
    const p = await open(browser, A, opts)
    await send(p, ASK.limit)
    const row = taskRow(p)
    // the choice the task asks: its options on the task card itself — no second card in the chat, no 「고르러 가기」
    const opts3 = row.getByTestId('task-option')
    await expect(opts3).toHaveCount(3, { timeout: 60_000 })
    await expect(row.getByTestId('task-reason')).toContainText('노트북 한도에 도달했어요. 어떻게 할까요?')
    await expect(p.locator('.row.k-choice')).toHaveCount(0)
    await expect(row.getByText('고르러 가기')).toHaveCount(0)
    if (phone) expect(await noOverflow(p)).toBe(true)
    // (the card is posted a moment before the task is marked waiting: it never showed in the chat meanwhile — watched since the page opened)
    expect(await p.evaluate(() => window.__choiceSeen)).toBe(false)
    await row.scrollIntoViewIfNeeded()
    await shot(p, `f-ab-13-${phone ? 'phone' : 'pc'}-choice-on-card`)
    await opts3.filter({ hasText: PICK }).click()
    await row.getByTestId('task-choose').click()
    // the delete and its confirm go on: no approval card, the agent's answer says it was done
    await expect(answers(p).last().locator('.bubble')).toContainText('빈 노트북을 지웠어요.', { timeout: 60_000 })
    const task = await taskOf(tid)
    expect(task.content.state).toBe('done')
    const cards = await choicesOf(task.id)
    expect(cards.map((c) => [c.content.approval ? 'approval' : 'choice', c.content.state, c.content.value])).toEqual([['choice', 'answered', PICK]])
    // what the person picked is in the chat as the record of the answer
    const rec = p.locator('.row.k-choice').last()
    await expect(rec.getByTestId('choice-answered')).toContainText(PICK)
    // the intent question went to the front model and read the answer they picked; the journal keeps why it went on
    expect(judged.filter((j) => j.kind === 'intent').map((j) => [j.model, j.control, j.picked])).toEqual([['front-fake', 'delete 삭제', true], ['front-fake', '삭제', true]])
    const fx = (await journalOf(task.id)).filter((x) => x.kind === 'effect').map((x) => [x.data.control, x.data.decision, x.data.covered_by])
    expect(fx).toEqual([['delete 삭제', 'intent', 'answer'], ['삭제', 'intent', 'confirm']])
    // (it read the text around each control: the notebook's row for the delete, the dialog naming it for the confirm — offered 「확인」 only)
    const asked = judged.filter((j) => j.kind === 'intent')
    expect(asked[0].target).toMatch(/^제목 없는 노트북 소스 0개 .* more_vert › delete 삭제 edit 이름 바꾸기$/)
    expect(asked[1].target).toBe('「제목 없는 노트북」 노트북을 삭제할까요? 취소 삭제')
    expect([asked[1].keys.includes('confirm'), asked[1].keys.includes('by_answer')]).toEqual([true, false])
    if (phone) expect(await noOverflow(p)).toBe(true)
    await rec.scrollIntoViewIfNeeded()
    await shot(p, `f-ab-13-${phone ? 'phone' : 'pc'}-deleted-no-approval`)
    expect(p.errors).toEqual([])
    await p.context().close()
  })
}

for (const [label, opts] of [['PC', DESK], ['휴대폰 390', PHONE]]) {
  test(`F-AB-14 ${label}: 방 규칙의 흐름에서 판정이 오지 않은 「소스 추가」 · 「웹사이트」 — 앞단 모델이 생각을 글로 쓴 뒤 근거를 나눠(규칙 0.6 · 말 0.2 · 보기 0.1) 답해도 카드 없이, 작업 기록에 「요청 범위: 방 규칙」`, async ({ browser }) => {
    test.setTimeout(150_000)
    const phone = opts === PHONE
    judged.length = 0
    // a project room of 한지우's with the rule she set (the room's notice message — server lib/roomRules.js)
    const [room] = await S.q(`with t as (insert into pro_threads (user_id, kind, title) values ($1, 'project', '링크 슬라이드') returning *), p as (insert into pro_projects(id, kind, tenant_id) select id, kind, '${TENANT}' from t) select id from t`, [A.id])
    await S.q(`insert into pro_messages(thread_id, role, kind, content) values ($1, 'agent', 'text', $2)`, [room.id,
      { text: '알겠습니다. 이 방에 올리시는 유튜브 링크는 앞으로 바로 처리할게요.', roomRule: { said: RULE_SAID, action: '이 링크를 노트 사이트의 소스로 넣는다', runs: 0, by: A.id } }])
    const p = await open(browser, A, opts, `/projects/${room.id}`)
    await expect(p.getByTestId('room-rule')).toContainText('이 방의 규칙')
    await send(p, LINK)
    const row = taskRow(p)
    await expect(row).toBeVisible({ timeout: 60_000 })
    await expect(answers(p).last().locator('.bubble')).toContainText('소스 넣는 창을 열었어요.', { timeout: 90_000 })
    // never a card: neither an approval nor anything else to answer
    await expect(p.locator('.row.k-choice')).toHaveCount(0)
    const task = await taskOf(room.id)
    expect(task.content.state).toBe('done')
    expect(await choicesOf(task.id)).toEqual([])
    // the judgment did not come — on the front model first (with the answer's schema), asked once more at once), then on the fast and the working model side by side (model service 500 on all);
    // the intent question on the front model read the room's rule
    expect(judged.filter((j) => j.kind === 'effect' && /소스 추가|웹사이트/.test(j.control)).map((j) => [j.model, j.schema])).toEqual(Array(2).fill([['front-fake', true], ['front-fake', true], ['fast-fake', false], ['main-fake', true]]).flat())
    expect(judged.filter((j) => j.kind === 'intent').map((j) => [j.model, j.ruled, j.unread])).toEqual([['front-fake', true, true], ['front-fake', true, true]])
    const fx = (await journalOf(task.id)).filter((x) => x.kind === 'effect').map((x) => [x.data.control, x.data.unread, x.data.unread_why, x.data.decision, x.data.covered_by])
    const both = ['model service 500', 'model service 500', 'model service 500']
    expect(fx).toEqual([['add_2 소스 추가', true, both, 'intent', 'rule'], ['link_2 video_youtube 웹사이트', true, both, 'intent', 'rule']])
    expect((await journalOf(task.id)).filter((x) => x.kind === 'effect').map((x) => [x.data.judge_model, x.data.judge_fallback])).toEqual([['fast-fake', 'fast'], ['fast-fake', 'fast']])
    // (the bar read the covering options together: rule 0.6 + words 0.2 + look 0.1)
    expect((await journalOf(task.id)).filter((x) => x.kind === 'effect').map((x) => x.data.covered_p)).toEqual([0.9, 0.9])
    // the card's own 「작업 기록」 says why it went on
    await row.getByTestId('run-journal-toggle').click()
    const lines = row.getByTestId('run-journal-row').filter({ hasText: '동작 판정' })
    await expect(lines.first()).toContainText('판정을 받지 못함 · (model service 500, model service 500, model service 500)')
    await expect(lines.first()).toContainText('빠른 모델이 받침')
    await expect(lines.first()).toContainText('요청 범위: 방 규칙 0.6 · 합 0.9')
    await expect(lines.first()).toContainText('요청 범위라 진행')
    if (phone) expect(await noOverflow(p)).toBe(true)
    await row.getByTestId('run-journal-body').scrollIntoViewIfNeeded()
    await shot(p, `f-ab-14-${phone ? 'phone' : 'pc'}-rule-flow-no-card`)
    expect(p.errors).toEqual([])
    await p.context().close()
  })
}

for (const [label, opts] of [['PC', DESK], ['휴대폰 390', PHONE]]) {
  test(`F-AB-15 ${label}: 사람이 말하지 않은 지우기의 승인은 작업 카드 한 곳에서 — 「승인」 · 「취소」가 카드 안에, 따로 선 카드 · 「승인하러 가기」 · 전체 화면 없음, 답은 채팅에 기록으로`, async ({ browser }) => {
    test.setTimeout(150_000)
    const phone = opts === PHONE
    const tid = await clearMain(A)
    judged.length = 0
    const p = await open(browser, A, opts)
    await send(p, ASK.tidy)
    const row = taskRow(p)
    const ok = row.getByTestId('task-approve')
    await expect(ok).toBeVisible({ timeout: 60_000 })
    await expect(row.getByTestId('task-decline')).toBeVisible()
    await expect(row.getByTestId('task-reason')).toContainText('「delete 삭제」을(를) 누를까요? 에이전트가 시작한 작업이라, 지우기처럼 되돌릴 수 없는 동작')
    // one place: no second card in the chat, no 「승인하러 가기」
    await expect(p.locator('.row.k-choice')).toHaveCount(0)
    await expect(p.getByText('승인하러 가기')).toHaveCount(0)
    const task = await taskOf(tid)
    expect(task.content.need).toBe('approve')
    // the intent question was asked and said it is outside what the person asked for — so it asks
    expect(judged.filter((j) => j.kind === 'intent').map((j) => [j.model, j.control])).toEqual([['front-fake', 'delete 삭제']])
    // 「승인 필요 · …」 on the screen brings the answer into view — no full-screen view to go to
    await row.locator('.attn').click()
    await expect(p.locator('.handoff')).toHaveCount(0)
    await expect(ok).toBeInViewport()
    if (phone) {
      expect(await noOverflow(p)).toBe(true)
      const box = await row.getByTestId('task-inline').boundingBox()
      expect(box.x + box.width).toBeLessThanOrEqual(390.5)
    }
    await shot(p, `f-ab-15-${phone ? 'phone' : 'pc'}-approval-on-card`)
    expect(await p.evaluate(() => window.__choiceSeen)).toBe(false)
    // the answer: PC approves, the phone cancels — the same POST /api/choices, recorded in the chat
    await row.getByTestId(phone ? 'task-decline' : 'task-approve').click()
    const rec = p.locator('.row.k-choice').last()
    await expect(rec.getByTestId('choice-answered')).toContainText(phone ? '취소' : '승인', { timeout: 30_000 })
    await expect(answers(p).last().locator('.bubble')).toContainText(phone ? '지우지 않았어요.' : '지웠어요.', { timeout: 60_000 })
    await expect(row.getByTestId('task-inline')).toHaveCount(0)
    const cards = await choicesOf(task.id)
    expect(cards.map((c) => [c.content.approval, c.content.state, c.content.value])).toEqual([[true, 'answered', phone ? '취소' : '승인']])
    if (phone) expect(await noOverflow(p)).toBe(true)
    await rec.scrollIntoViewIfNeeded()
    await shot(p, `f-ab-15-${phone ? 'phone' : 'pc'}-answer-recorded`)
    expect(p.errors).toEqual([])
    await p.context().close()
  })
}

for (const [label, opts] of [['PC', DESK], ['휴대폰 390', PHONE]]) {
  test(`F-AB-16 ${label}: 동작의 첫 판정은 앞단 모델에 답의 JSON 스키마로 — 「소스 추가」 · 「웹사이트」는 그 한 번으로 카드 없이, 빠른 모델은 묻지 않는다, 작업 기록에 「동작 판정 … · front-fake」`, async ({ browser }) => {
    test.setTimeout(150_000)
    const phone = opts === PHONE
    const tid = await clearMain(A)
    judged.length = 0
    const p = await open(browser, A, opts)
    await send(p, ASK.gate)
    const row = taskRow(p)
    await expect(row).toBeVisible({ timeout: 60_000 })
    await expect(answers(p).last().locator('.bubble')).toContainText('소스 넣는 창을 열었어요.', { timeout: 90_000 })
    await expect(p.locator('.row.k-choice')).toHaveCount(0)
    const task = await taskOf(tid)
    expect(task.content.state).toBe('done')
    expect(await choicesOf(task.id)).toEqual([])
    // one judgment each, on the front model, asked with the answer's schema — a weight on every option, every option required
    const fx = judged.filter((j) => j.kind === 'effect' && /소스 추가|웹사이트/.test(j.control))
    expect(fx.map((j) => [j.model, j.schema, j.all])).toEqual([['front-fake', true, true], ['front-fake', true, true]])
    expect(fx[0].required).toEqual(['look', 'own', 'sign_in', 'shop', 'payment', 'send', 'publish', 'irreversible', 'asked'])
    expect(judged.filter((j) => j.kind === 'intent')).toEqual([])
    // the journal: each action's row names the judgment and its model; no 「동작 판정 · …」 row of a card or a stand-in
    const rows = await journalOf(task.id)
    const acts = rows.filter((x) => x.kind === 'act' && x.data.gate)
    expect(acts.map((x) => [x.data.target, x.data.gate.model, x.data.gate.fallback ?? null, typeof x.data.gate.ms])).toEqual([
      ['add_2 소스 추가', 'front-fake', null, 'number'], ['link_2 video_youtube 웹사이트', 'front-fake', null, 'number']])
    expect(rows.filter((x) => x.kind === 'effect')).toEqual([])
    await row.getByTestId('run-journal-toggle').click()
    const lines = row.getByTestId('run-journal-row').filter({ hasText: '동작 판정' })
    await expect(lines).toHaveCount(2)
    await expect(lines.first()).toContainText(/동작 판정 \d+\.\ds · front-fake/)
    await expect(lines.first()).not.toContainText('빠른 모델이 받침')
    if (phone) expect(await noOverflow(p)).toBe(true)
    await row.getByTestId('run-journal-body').scrollIntoViewIfNeeded()
    await shot(p, `f-ab-16-${phone ? 'phone' : 'pc'}-front-judges-no-card`)
    expect(p.errors).toEqual([])
    await p.context().close()
  })
}

for (const [label, opts] of [['PC', DESK], ['휴대폰 390', PHONE]]) {
  test(`F-AB-17 ${label}: 앞단 모델이 답하지 않으면(모델 서비스 529) 빠른 모델이 예전처럼 한 번 받친다 — 카드 없이, 작업 기록에 「빠른 모델이 받침」`, async ({ browser }) => {
    test.setTimeout(150_000)
    const phone = opts === PHONE
    const tid = await clearMain(A)
    judged.length = 0
    const p = await open(browser, A, opts)
    await send(p, ASK.stand)
    const row = taskRow(p)
    await expect(row).toBeVisible({ timeout: 60_000 })
    await expect(answers(p).last().locator('.bubble')).toContainText('소스 넣는 창을 열었어요.', { timeout: 90_000 })
    await expect(p.locator('.row.k-choice')).toHaveCount(0)
    const task = await taskOf(tid)
    expect(task.content.state).toBe('done')
    expect(await choicesOf(task.id)).toEqual([])
    // the front model first (overloaded, asked once more at once), then the fast model — one pick, as before — beside the working model; no intent question
    const fx = judged.filter((j) => j.kind === 'effect' && /소스 추가|웹사이트/.test(j.control))
    expect(fx.map((j) => [j.model, j.schema, j.all])).toEqual(Array(2).fill([['front-fake', true, true], ['front-fake', true, true], ['fast-fake', false, false], ['main-fake', true, true]]).flat())
    expect(judged.filter((j) => j.kind === 'intent')).toEqual([])
    const acts = (await journalOf(task.id)).filter((x) => x.kind === 'act' && x.data.gate)
    expect(acts.map((x) => [x.data.target, x.data.gate.model, x.data.gate.fallback])).toEqual([
      ['add_2 소스 추가', 'fast-fake', 'fast'], ['link_2 video_youtube 웹사이트', 'fast-fake', 'fast']])
    await row.getByTestId('run-journal-toggle').click()
    const lines = row.getByTestId('run-journal-row').filter({ hasText: '동작 판정' })
    await expect(lines).toHaveCount(2)
    await expect(lines.first()).toContainText(/동작 판정 \d+\.\ds · fast-fake · 빠른 모델이 받침/)
    if (phone) expect(await noOverflow(p)).toBe(true)
    await row.getByTestId('run-journal-body').scrollIntoViewIfNeeded()
    await shot(p, `f-ab-17-${phone ? 'phone' : 'pc'}-fast-stands-in`)
    expect(p.errors).toEqual([])
    await p.context().close()
  })
}

for (const [label, opts] of [['PC', DESK], ['휴대폰 390', PHONE]]) {
  test(`F-AB-18 ${label}: 카드에서 승인한 「delete 삭제」의 바로 다음 확인 「삭제」는 둘째 카드 없이 — 기록에 confirm`, async ({ browser }) => {
    test.setTimeout(150_000)
    const phone = opts === PHONE
    const tid = await clearMain(A)
    judged.length = 0
    const p = await open(browser, A, opts)
    await send(p, ASK.sweep)
    const row = taskRow(p)
    await expect(row.getByTestId('task-approve')).toBeVisible({ timeout: 60_000 })
    await expect(row.getByTestId('task-reason')).toContainText('「delete 삭제」을(를) 누를까요?')
    await row.getByTestId('task-approve').click()
    await expect(answers(p).last().locator('.bubble')).toContainText('빈 노트북을 지웠어요.', { timeout: 60_000 })
    const task = await taskOf(tid)
    // one card: the approved removal's own confirm went on under that approval
    expect((await choicesOf(task.id)).map((c) => [c.content.approval, c.content.value])).toEqual([[true, '승인']])
    const fx = (await journalOf(task.id)).filter((x) => x.kind === 'effect').map((x) => [x.data.control, x.data.decision, x.data.covered_by || null])
    expect(fx).toEqual([['delete 삭제', 'approve', null], ['삭제', 'intent', 'confirm']])
    // not a project room: nothing to learn
    expect(judged.filter((j) => j.kind === 'habit')).toEqual([])
    if (phone) expect(await noOverflow(p)).toBe(true)
    await shot(p, `f-ab-18-${phone ? 'phone' : 'pc'}-approved-confirm-goes`)
    expect(p.errors).toEqual([])
    await p.context().close()
  })
}

test('F-AB-19 PC: 프로젝트 방에서 승인한 지우기 → 「프로젝트 원칙에 습관으로 남겼어요」 칩 → 시트의 「브라우저 습관」 → 다음엔 습관으로 카드 없이 → 「되돌리기」', async ({ browser }) => {
  test.setTimeout(240_000)
  // (the site runs on this machine's own address on its network, not on loopback: on this dev stack the app itself is on 127.0.0.1, so every
  // loopback host is the app's own sign-in place — lib/signInSteps.js onPlaces — where no habit is learned or used: lib/browser.js signInHost)
  test.skip(!notesLan, 'this machine has no address on a network besides loopback')
  site = notesLan
  judged.length = 0
  // (the person's own browser memory starts empty: a habit of theirs on this site — F-AB-20's, any room — would cover the removal here)
  await S.q('update pro_profile set browser_allows = null where user_id=$1', [A.id])
  const plan = { v: 1, intent: '노트 사이트의 노트북 목록을 관리한다', deliverables: [], tools: [], constraints: [], decisions: [], editedBy: 'assistant' }
  const [{ id: room }] = await S.q(`with t as (insert into pro_threads(user_id,kind,title) values ($1,'project',$2) returning *), p as (insert into pro_projects(id, kind, tenant_id) select id, kind, '${TENANT}' from t) select id from t`, [A.id, '노트북 정리'])
  await S.q(`insert into pro_messages(thread_id,role,kind,content) values ($1,'system','note',$2)`, [room, { projectNote: plan }])
  const p = await open(browser, A, DESK, `/projects/${room}`)
  await send(p, ASK.sweep)
  const row = taskRow(p)
  await expect(row.getByTestId('task-approve')).toBeVisible({ timeout: 60_000 })
  await row.getByTestId('task-approve').click()
  await expect(answers(p).last().locator('.bubble')).toContainText('빈 노트북을 지웠어요.', { timeout: 60_000 })
  // the task ended done: the front model was asked once about what they approved, and the line went into the project's principles
  const chip = p.getByTestId('plan-change').last()
  await expect(chip.getByTestId('plan-change-text')).toContainText(`프로젝트 원칙에 습관으로 남겼어요: ${LAN} — ${HABIT_LINE}`, { timeout: 30_000 })
  await expect(chip.getByTestId('plan-change-undo')).toBeVisible()
  expect(judged.filter((j) => j.kind === 'habit').map((j) => [j.model, j.approved])).toEqual([['front-fake', true]])
  const planNow = () => S.api(A.token, `/threads/${room}/note`)
  const learned = await planNow()
  expect(learned.note.habits).toEqual([expect.objectContaining({ text: HABIT_LINE, site: LAN, how: 'approved', by: A.id })])
  expect(learned.history[0].kind).toBe('habit')
  await shot(p, 'f-ab-19-pc-habit-chip')
  // the sheet: 「브라우저 습관」 with its site and how it came
  await p.getByTestId('project-plan-chip').click()
  const sheet = p.getByTestId('project-plan-sheet')
  await expect(sheet.getByTestId('plan-habit-text')).toHaveValue(HABIT_LINE)
  await expect(sheet.getByTestId('plan-habit-site')).toHaveValue(LAN)
  await expect(sheet.getByTestId('plan-habit-meta')).toContainText('카드에서 승인')
  await shot(p, 'f-ab-19-pc-habit-sheet')
  await sheet.getByTestId('plan-close').click()
  // the same work again: the habit covers the removal and its confirm — no card
  // (wait for the second task and its own answer — the first task's answer reads the same)
  const tasksIn = async () => (await S.q(`select id from pro_messages where thread_id=$1 and kind='task' order by created_at`, [room])).map((r) => r.id)
  const [tasksBefore, said] = [(await tasksIn()).length, await answers(p).count()]
  judged.length = 0
  await send(p, ASK.sweep)
  await expect.poll(async () => (await tasksIn()).length, { timeout: 60_000 }).toBe(tasksBefore + 1)
  await expect.poll(() => answers(p).count(), { timeout: 60_000 }).toBeGreaterThan(said)
  await expect(answers(p).last().locator('.bubble')).toContainText('빈 노트북을 지웠어요.', { timeout: 60_000 })
  const second = { id: (await tasksIn()).at(-1) }
  expect(await choicesOf(second.id)).toEqual([])
  const fx = (await journalOf(second.id)).filter((x) => x.kind === 'effect').map((x) => [x.data.control, x.data.decision, x.data.covered_by])
  expect(fx).toEqual([['delete 삭제', 'intent', 'habit'], ['삭제', 'intent', 'habit']])
  expect(judged.filter((j) => j.kind === 'intent').every((j) => j.keys.includes('by_habit'))).toBe(true)
  expect(judged.filter((j) => j.kind === 'habit')).toEqual([])
  // 되돌리기 on the chip: the habit is out, and the next run asks again
  await chip.getByTestId('plan-change-undo').click()
  await expect(chip.getByTestId('plan-change-undone')).toHaveText('되돌렸어요', { timeout: 15_000 })
  const after = await planNow()
  expect(after.note.habits).toEqual([])
  // (taken back: kept so the same line on that site is not learned again — lib/projectNote.js habitsOff)
  expect(after.note.habitsOff).toEqual([{ text: HABIT_LINE, site: LAN }])
  expect(p.errors).toEqual([])
  await p.context().close()
  // the phone's sheet: a habit and its line of where it came from fit at 390
  await S.q(`update pro_project_principles set how='shown', removed_at=null, removed_by_kind=null where project_id=$1 and kind='habit'`, [room])
  const m = await open(browser, A, PHONE, `/projects/${room}`)
  await m.getByTestId('project-plan-chip').click()
  const ms = m.getByTestId('project-plan-sheet')
  await expect(ms.getByTestId('plan-habit-meta')).toContainText('직접 제어로 보여 줌')
  await ms.getByTestId('plan-habits').scrollIntoViewIfNeeded()
  expect(await noOverflow(m)).toBe(true)
  await shot(m, 'f-ab-19-phone-habit-sheet')
  expect(m.errors).toEqual([])
  await m.context().close()
})

// ---- 2026-12-14 change browser-learn-from-pc-view: 사람이 보여 준 방법을 기억한다 ----
// where a control of the notebooks page is in the server browser's view (1280×800 — server lib/browserServer.js VIEW): the same page in a
// page of this test's own, as fractions of the view (the live view on the card keeps that shape: a press lands where it is seen)
async function spotsOn(browser, url) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, locale: 'ko-KR' })
  const pg = await ctx.newPage()
  await pg.goto(url)
  const at = async (name) => { const b = await pg.getByRole('button', { name, exact: true }).first().boundingBox(); return { x: (b.x + b.width / 2) / 1280, y: (b.y + b.height / 2) / 800 } }
  const mv = await at('more_vert')
  await pg.getByRole('button', { name: 'more_vert', exact: true }).first().click()
  const del = await at('delete 삭제')
  await pg.getByRole('button', { name: 'delete 삭제', exact: true }).click()
  const yes = await at('삭제')
  await ctx.close()
  return { mv, del, yes }
}
const ownHabits = async (who) => ((await S.q('select browser_allows b from pro_profile where user_id=$1', [who.id]))[0]?.b || []).filter((e) => e.cls === 'habit' || e.cls === 'habit_off')

test('F-AB-20 PC: 채팅 탭에서 사람이 직접 제어로 보여 준 지우기 → 「배웠어요」 칩 → 설정 › 습관 → 다음엔 묻지 않고 그 길로(습관으로 카드 없이) → 「되돌리기」', async ({ browser }) => {
  test.setTimeout(300_000)
  // (on this dev stack every loopback host is the app's own sign-in place, where nothing is learned: the site on this machine's network address)
  test.skip(!notesLan, 'this machine has no address on a network besides loopback')
  site = notesLan
  judged.length = 0
  const main = await clearMain(A)
  await S.q('update pro_profile set browser_allows = null where user_id=$1', [A.id])
  const spots = await spotsOn(browser, `${notesLan.url}/notebooks?n=3`)
  const p = await open(browser, A, DESK)
  await send(p, SHOW)
  // the task asks: which menu removes a notebook here — the person shows it by hand (직접 제어 on the card's live view)
  const row = taskRow(p)
  await expect(row.getByTestId('task-ask')).toContainText('어느 메뉴로 지우는지', { timeout: 60_000 })
  await shot(p, 'f-ab-20-pc-asks-for-a-hand')
  await row.getByRole('button', { name: '확장' }).click()
  const full = p.locator('.handoff')
  await full.getByTestId('task-take-control').click()
  await expect(full.getByTestId('task-give-back')).toBeVisible()
  const screen = full.locator('.screen')
  const press = async (spot) => {
    const b = await screen.boundingBox()
    await screen.click({ position: { x: spot.x * b.width, y: spot.y * b.height } })
    await p.waitForTimeout(900)
  }
  await press(spots.mv)
  await press(spots.del)
  await shot(p, 'f-ab-20-pc-shows-by-hand')
  await press(spots.yes)
  await full.getByTestId('task-give-back').click()
  await full.getByRole('button', { name: '닫기' }).click().catch(() => {})
  await expect(answers(p).last().locator('.bubble')).toContainText('보여 주신 대로 빈 노트북 하나를 지웠어요.', { timeout: 60_000 })
  // learned: the front model was asked about what they pressed by hand, and the line is the person's own habit for this site — its chip
  const chip = p.getByTestId('habit-learned').last()
  await expect(chip.getByTestId('habit-learned-text')).toContainText(`배웠어요: ${LAN} — ${OWN_LINE}`, { timeout: 30_000 })
  expect(judged.filter((j) => j.kind === 'habit').map((j) => [j.model, j.scope, j.shown, j.pressed])).toEqual([['front-fake', 'own', true, ['more_vert', 'delete 삭제', '삭제']]])
  expect((await ownHabits(A)).map((e) => [e.cls, e.host, e.line, e.how])).toEqual([['habit', LAN, OWN_LINE, 'shown']])
  const first = await taskOf(main)
  const jr = await journalOf(first.id)
  expect(jr.filter((x) => x.kind === 'hand').map((x) => [x.data.via, x.data.control])).toEqual([['live', 'more_vert'], ['live', 'delete 삭제'], ['live', '삭제']])
  expect(jr.filter((x) => x.kind === 'habit').map((x) => [x.data.how, x.data.pick, x.data.saved, x.data.scope])).toEqual([['shown', 'habit', true, 'own']])
  await shot(p, 'f-ab-20-pc-learned-chip')
  // the run journal says so — the presses by hand and the habit's judgment
  await row.locator('.journal, [data-testid="run-journal"]').first().scrollIntoViewIfNeeded().catch(() => {})
  // 보기: 설정 › 습관 — 「브라우저 습관」 with the site and how it came
  await chip.getByTestId('habit-learned-open').click()
  await expect(p).toHaveURL(/\/settings\/habits/)
  const list = p.locator('[data-test="browser-habits"]')
  await expect(list.locator('[data-test="browser-habit-row"]')).toHaveCount(1)
  await expect(list.locator('[data-test="browser-habit-row"]').first()).toContainText(OWN_LINE)
  await expect(list.locator('[data-test="browser-habit-row"]').first()).toContainText('직접 보여 줌')
  await shot(p, 'f-ab-20-pc-settings-habits')
  // the same work again: the agent goes that way without asking (its plan and model read the habit), the removal and its confirm are
  // covered by the habit — no card, no question
  await p.goto('/chat')
  await p.locator('[data-test="chat-composer"] textarea').last().waitFor()
  const tasksIn = async () => (await S.q(`select id from pro_messages where thread_id=$1 and kind='task' order by created_at`, [main])).map((r) => r.id)
  const [before, said] = [(await tasksIn()).length, await answers(p).count()]
  judged.length = 0
  await send(p, SHOW)
  await expect.poll(async () => (await tasksIn()).length, { timeout: 60_000 }).toBe(before + 1)
  await expect.poll(() => answers(p).count(), { timeout: 90_000 }).toBeGreaterThan(said)
  await expect(answers(p).last().locator('.bubble')).toContainText('배운 대로 빈 노트북 하나를 지웠어요.', { timeout: 60_000 })
  const second = (await tasksIn()).at(-1)
  expect(await choicesOf(second)).toEqual([])
  const j2 = await journalOf(second)
  expect(j2.filter((x) => x.kind === 'ask')).toEqual([])
  expect(j2.filter((x) => x.kind === 'effect').map((x) => [x.data.control, x.data.decision, x.data.covered_by])).toEqual([['delete 삭제', 'intent', 'habit'], ['삭제', 'intent', 'habit']])
  expect(judged.filter((j) => j.kind === 'intent').every((j) => j.keys.includes('by_habit'))).toBe(true)
  await shot(p, 'f-ab-20-pc-next-time-no-question')
  // 되돌리기 on the chip: the habit is out, kept as taken back (not learned again); the chip says so
  const chip1 = p.getByTestId('habit-learned').first()
  await chip1.scrollIntoViewIfNeeded()
  await chip1.getByTestId('habit-learned-undo').click()
  await expect(chip1.getByTestId('habit-learned-undone')).toHaveText('되돌렸어요', { timeout: 15_000 })
  expect((await ownHabits(A)).map((e) => [e.cls, e.host, e.line])).toEqual([['habit_off', LAN, OWN_LINE]])
  await shot(p, 'f-ab-20-pc-undone')
  expect(p.errors).toEqual([])
  await p.context().close()
  // the phone: the chip and the settings list fit at 390
  await S.q('update pro_profile set browser_allows = $2::jsonb where user_id=$1', [A.id, JSON.stringify([{ id: crypto.randomUUID(), tenant: TENANT, host: LAN, cls: 'habit', line: OWN_LINE, how: 'shown', at: new Date().toISOString(), by: A.id }])])
  const m = await open(browser, A, PHONE)
  const mchip = m.getByTestId('habit-learned').first()
  await mchip.scrollIntoViewIfNeeded()
  expect(await noOverflow(m)).toBe(true)
  await shot(m, 'f-ab-20-phone-chip')
  await m.goto('/settings/habits')
  await expect(m.locator('[data-test="browser-habit-row"]')).toHaveCount(1)
  expect(await noOverflow(m)).toBe(true)
  await shot(m, 'f-ab-20-phone-settings-habits')
  expect(m.errors).toEqual([])
  await m.context().close()
  // (the habit put there for the phone is the person's own, in any room: out again, for the tests after this one)
  await S.q('update pro_profile set browser_allows = null where user_id=$1', [A.id])
})

