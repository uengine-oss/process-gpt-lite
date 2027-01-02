// 프로젝트 목표 — 프로젝트 패널의 「목표」와 펼친 화면(change openspec/changes/project-goals-alignment, 스펙 project-goals; 서버 lib/projectGoals.js ·
// lib/skillFinder.js, 화면 ProjectGoals.vue · ProjectGoalsSheet.vue · goals/*).
//   F-PGO-01 빈 프로젝트: 「목표 정하기」 → 빈 보드 → 「대화와 문서로 초안 만들기」 → 질문 넷(미리 적힌 답 · 근거) → 「이렇게 이해했어요」에서 고침 → 「이대로 정하기」 → 패널 요약(PC 1280 · 밝은)
//   F-PGO-02 펼친 화면: 관점 셋 · 줄 일곱의 보드, AI 가 찾은 근거를 「확인」하면 단계 이름이 바뀜 · 「아니에요」는 그 제안을 거둠
//   F-PGO-03 직접 체크 · 체크 풀기 · 바뀐 기록의 되돌리기 · 목표 고치기
//   F-PGO-04 대화 한 번 뒤 방에 칩 「목표 · 확인할 것 …」 → 「목표 보기」 → 지금 값 확인 · 근거의 메시지로 감 · 「체크를 풀까요?」
//   F-PGO-05 함께하는 사람: 읽지만(메일에서 옮긴 구절은 빼고 「주인만 열 수 있어요」) 확인 · 고치기 · 바깥 찾기 없음, 서버도 403
//   F-PGO-06 멈춘 줄: 회사 스킬 「써 보기」(입력창에만) → 바깥에 보낼 말 확인 · 이름은 거절 · 고친 말만 나감 → 라이선스 없는 것은 못 가져옴 →
//            확인 대화상자(공개 범위는 구성원, 처음에는 나뿐) → 저장소의 파일만 가져옴
//   F-PGO-07 자판만으로: 더미 → 전체 보기 → 화살표 → 확인 → Escape, 초점이 돌아옴
//   F-PGO-08 휴대폰 390(밝은): 패널 · 카드 아래 펼침 · 옆으로 넘치지 않음
//   F-PGO-09 밤 테마(PC · 휴대폰): 글이 배경보다 또렷함
//   F-PGO-10 대화 뒤에 찾아 둔 초안: 「살펴보기」 → 보드에 채워져 보임 · 「비우고 직접 적기」 · 정하기 전에는 아무것도 정해지지 않음
//   F-PGO-11 영문판: 패널 · 펼친 화면에 한국어 화면 글자가 남지 않음
//   F-PGO-12 넓은 화면(1728×1117): 오른쪽 목록의 원칙과 마일스톤 사이 · 낮은 화면(1440×800)에서는 한 줄로 접혀 「3 갖춤 · 3 남음 · 1 멈춤」
//   F-PGO-13 만족시켜야 할 사람: 인터뷰가 역할만 남김(이름 없음) → 주인이 이름을 적고 · 더하고 · 뺌, 함께하는 사람은 읽기만
//   F-PGO-14 부르는 횟수를 넘으면 언제 다시 할 수 있는지 말함(바깥 찾기 · 인터뷰) · 근거의 메시지를 지우면 「근거가 지워졌어요」, 체크는 그대로
//   F-PGO-15 저장이 테이블이 되기 전에 만든 프로젝트: 막지 않음 — 보기만 하면 아무것도 쓰지 않고, 목표를 정하면 옛 원칙 · 마일스톤이 그대로 남음(PC · 390)
//   F-PGO-23 초안에서 말로 고치기(저장 전 아무것도 남지 않음) → 정하기 → 계획 고치기 → 되돌리기 · 방의 칩은 저장마다 하나(PC 밝은 · PC 어두운 · 휴대폰)
//   F-PGO-24 방에서 말로 고치기: 카드로 먼저 보이고 → 「저장」을 눌러야 바뀜(PC · 휴대폰)
//   F-PGO-26 저장된 것만 바로: 대화가 쌓였지만 목표도 마일스톤도 없는 프로젝트를 주인이 열어도 모델을 부르지 않음(0번) · 「찾고 있어요」 없음 · 누르면 빈 보드
//            (PC 밝은 · 어두운 · 휴대폰 390 · 펼친 휴대폰 밝은 · 어두운 · 영문)   (change goals-show-stored)
//   F-PGO-27 빈 보드에서 손으로 처음 정하기: 창을 닫아도 적던 것이 남고, 모델 없이 저장됨
//   F-PGO-28 「대화와 문서로 초안 만들기」는 보드에서 골라야 시작 · 적어 둔 목표와 확인할 것이 함께 감 · 보드로 돌아와도 적던 것이 남음
//   F-PGO-29 함께하는 사람: 정한 목표가 없다는 말만, 찾아 둔 초안은 알리지 않음
// 자기 스택(lib/localStack.js: 회사 project-goals-ui 의 BFF + Vite, 8790 · 5190 부터 빈 포트)을 띄우고 지운다.
// 대역(진짜가 아닌 것): 모델(질문 · 초안 · 제안 · 순위의 답을 이 파일이 정함) · 판정 서버 · deepagents · 바깥 스킬 목록과 SKILL.md(lib/goalsOutside.mjs) ·
// GitHub(server/test/fixtures/fakeGithub.mjs). 진짜: BFF · DB · Vite · 화면 · 폴더 가져오기(git). 사람 · 회사는 지어낸 이름이다.
//   cd e2e && ~/.claude/tools/lite/reclock.sh run goals-e2e -- env RT_WORKERS=1 npx playwright test --project=feature tests/feature/project-goals.spec.js
import { test, expect as expectAt } from '@playwright/test'
import http from 'node:http'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { startStack, REPO, freePort } from '../../lib/localStack.js'
import { rowIn, startGoalsAgent } from '../../lib/goalsAgent.js'
import { partOf } from '../../../server/test/fixtures/goalsModel.mjs'
import { startFakeGithub } from '../../../server/test/fixtures/fakeGithub.mjs'

test.describe.configure({ mode: 'serial' })
const expect = expectAt.configure({ timeout: 45_000 })   // (a busy Mac: one save took 15 s at load 57)
const SHOTS = path.join(REPO, 'openspec/specs/project-goals/e2e/results')
const DESK = { viewport: { width: 1280, height: 860 }, locale: 'ko-KR', timezoneId: 'Asia/Seoul' }
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'ko-KR', timezoneId: 'Asia/Seoul' }
// (a folding phone, opened: wider than a phone and lower than a tablet)
const FOLD = { ...PHONE, viewport: { width: 884, height: 664 } }
const NOWHERE = 'http://127.0.0.1:9'
const TENANT = 'project-goals-ui'
const PORTS = [Number(process.env.RT_API_FROM) || 8790, Number(process.env.RT_WEB_FROM) || 5190]
const TITLE = '스마트 공장 견적 자동화 시범'
const TODAY = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date())
const D = (n) => new Date(Date.parse(`${TODAY}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10)
const ago = (n) => new Date(Date.now() - n * 86400000).toISOString()
const [M1, M2] = ['b0000001', 'b0000002']

// ---- what the stand-in model says ----
const SAID = {
  goal: '견적 회신이 지금은 3일 걸려요. 시범이 끝나면 하루 안에 나가야 해요.',
  who: '결정은 구매팀장이 하고, 실제로 쓰는 사람은 영업팀과 생산팀이에요.',
  scope: '시범 범위는 자주 나가는 부품 3종으로 정했어요.',
}
const LEVELS = {
  opportunity: [['견적이 늦어 놓친 주문이 있다는 것을 확인했어요', '늦어지는 까닭을 셋으로 정리했어요'], ['자동으로 견적을 내는 방법이 필요하다고 구매팀이 말했어요', '지금 방식으로는 안 되는 까닭을 적었어요'],
    ['하루 빨라지면 얼마나 이득인지 숫자로 적었어요', '사내에 설명할 한 장 자료가 있어요'], ['비용이 정해졌어요', '시범 기간 안에 할 수 있다고 봤어요'], ['시범 부품의 견적이 하루 안에 나가요', '남은 문제를 모두 적었어요'], ['석 달 뒤에도 하루 안에 나가요', '놓친 주문이 줄었어요']],
  stakeholders: [['결정하는 사람이 구매팀장인 것을 확인했어요', '실제로 쓰는 팀을 모두 적었어요'], ['팀마다 대표를 정했어요', '대표가 하는 일을 알렸어요'], ['대표들이 매주 모여요', '대표들이 의견을 냈어요'],
    ['구매팀장이 시범 범위(부품 3종)에 동의했어요', '영업팀과 구매팀이 회신 기준을 같게 봐요', '구매팀장이 걱정하는 점마다 답을 정했어요'], ['구매팀장이 시작해도 좋다고 했어요', '영업팀이 시작해도 좋다고 했어요'], ['두 팀이 써 보고 계속 쓰겠다고 했어요', '구매팀장이 넓히기로 했어요']],
  requirements: [['바라는 것을 처음 적었어요', '누가 쓸지 적었어요'], ['시범 범위를 부품 3종으로 정했어요', '하지 않을 것을 적었어요'], ['서로 어긋나는 요구가 없어요', '순서를 정했어요'], ['구매팀이 이 요구면 된다고 했어요', '시험할 방법을 정했어요'], ['중요한 요구부터 만들고 있어요', '바뀐 요구를 적고 있어요'], ['요구를 모두 채웠어요', '구매팀이 확인했어요']],
  result: [['견적을 내는 흐름을 정했어요', '쓸 도구를 골랐어요'], ['부품 1종의 견적을 보여 줬어요', '의견을 받았어요'], ['부품 3종의 견적이 맞게 나와요', '사람이 고칠 수 있어요'], ['설명서가 있어요', '되돌리는 방법이 있어요'], ['두 팀이 날마다 써요', '문제가 생기면 알림이 와요']],
  work: [['맡은 사람을 정했어요', '언제 시작할지 정했어요'], ['할 일을 나눴어요', '돈과 시간을 받았어요'], ['첫 일을 시작했어요', '매주 살펴봐요'], ['막힌 일이 사흘 안에 풀려요', '일정이 지켜져요'], ['남은 일이 없어요', '결과를 넘겼어요'], ['배운 점을 적었어요', '자료를 정리했어요']],
  team: [['필요한 역할을 적었어요', '이끌 사람을 정했어요'], ['역할마다 사람이 있어요', '서로 하는 일을 알아요'], ['막히면 서로 물어요', '정한 것을 지켜요'], ['맡기지 않아도 스스로 해요', '일하는 법을 고쳐 가요'], ['맡은 일을 넘겼어요', '다음 일이 정해졌어요']],
  way: [['함께 지킬 원칙을 정했어요', '쓰는 도구를 정했어요'], ['회의와 기록하는 곳을 정했어요', '모두 도구에 들어왔어요'], ['정한 대로 일하고 있어요', '불편한 점을 모으고 있어요'], ['모두가 같은 방식으로 일해요', '방식을 한 번 고쳤어요'], ['말하지 않아도 그대로 해요', '다음 프로젝트에도 써요']],
}
const DRAFT = {
  goals: [
    { title: '견적 회신 시간을 3일에서 1일로 줄인다', wire: 'opportunity', milestone: 'k1', kpi: { name: '견적 회신 시간', unit: '일', base: 3, target: 1, now: 3 }, from: 'm1', quote: '시범이 끝나면 하루 안에 나가야 해요' },
    { title: '구매팀장이 시범 결과를 보고 넓힐지 정한다', wire: 'stakeholders', milestone: 'k2', kpi: null, from: 'm2', quote: '결정은 구매팀장이 하고' },
  ],
  wires: Object.fromEntries(Object.entries(LEVELS).map(([k, levels]) => [k, { about: '', levels }])),
  custom: null,
  stakeholders: [{ role: '구매팀장', name: '모델이 적은 이름', key: true, wants: '회신이 하루 안에 나가는 것' }, { role: '영업팀과 생산팀', wants: '계속 쓸 만한 것' }],
  targets: [{ milestone: 'k1', levels: { opportunity: 3, stakeholders: 4, requirements: 4, result: 3, work: 3, team: 3, way: 3 } }, { milestone: 'k2', levels: { opportunity: 5, stakeholders: 6, requirements: 6, result: 5, work: 5, team: 4, way: 4 } }],
  evidence: [
    { wire: 'stakeholders', level: 1, check: 1, from: 'm2', quote: '결정은 구매팀장이 하고', confidence: 0.95 }, { wire: 'stakeholders', level: 1, check: 2, from: 'm2', quote: '실제로 쓰는 사람은 영업팀과 생산팀이에요', confidence: 0.9 },
    { wire: 'requirements', level: 2, check: 1, from: 'm3', quote: '시범 범위는 자주 나가는 부품 3종으로 정했어요', confidence: 0.95 },
    { wire: 'opportunity', level: 1, check: 1, from: 'm1', quote: '견적 회신이 지금은 3일 걸려요', confidence: 0.7 },
  ],
}
const QUESTIONS = { questions: [
  { id: 'goal', text: '시범이 끝났을 때 무엇이 달라져 있으면 잘된 건가요? 무엇으로 알 수 있나요?', hint: '숫자가 있으면 함께 적어 주세요.', suggestion: '견적 회신이 3일에서 하루로 줄어요.', from: 'm1', quote: '시범이 끝나면 하루 안에 나가야 해요' },
  { id: 'decider', text: '누가 결정하고, 그분은 무엇을 보면 만족할까요?', hint: '', suggestion: '구매팀장이 정해요.', from: 'm2', quote: '결정은 구매팀장이 하고' },
  { id: 'milestone', text: '시범 운영을 시작하는 날까지 무엇이 되어 있어야 하나요?', hint: '', suggestion: '부품 3종의 견적이 맞게 나와야 해요.', from: null, quote: '' },
  { id: 'way', text: '팀은 어떻게 함께 일할까요?', hint: '역할이나 만나는 주기를 적어 주세요.', suggestion: '', from: null, quote: '' },
] }
// a project with principles is filled in first (project-goals-draft.spec.js tells that story); here only on the way to 「이대로 정하기」
const FIRST = { purpose: { text: '견적 회신을 하루 안에 끝낸다', from: 'plan', quote: '견적 회신을 하루 안에 끝낸다' },
  goals: DRAFT.goals.map((g) => ({ title: g.title, from: g.from, quote: g.quote, kpi: g.kpi, success: { text: '', from: null, quote: '', question: '무엇을 보면 알 수 있나요?' } })),
  asks: QUESTIONS.questions.slice(1).map((q) => ({ id: q.id, answer: '', from: null, quote: '', question: q.text, hint: q.hint })) }
const NEED = { need: '이득을 보여 줄 숫자와 사내에 설명할 자료가 없어요', query: 'one pager value proposition' }
const calls = { all: 0, interview: 0, draft: [], fill: 0, need: 0, rank: [], update: [], say: [] }
const fillFinds = new Set()      // project titles whose material holds goals
const idOf = (text, words) => text.split('\n').find((l) => l.includes(words))?.split(' · ')[0]
// (a draft is asked for in parts, each with the shape of its own: the whole one here, cut to it)
let whole = null
const part = (x, shape) => { whole = x; return partOf(x, shape.name, shape.schema) }
function goalsAnswer(sys, user, shape) {
  if (sys.includes('줄 하나의 단계마다')) return partOf(whole, shape.name, shape.schema)
  if (sys.includes('프로젝트 주인에게 물을 질문')) { calls.interview += 1; return QUESTIONS }
  if (sys.includes('목표가 자료에 분명히 나와 있는지')) { calls.fill += 1; return [...fillFinds].some((t) => user.includes(t)) ? part({ found: true, ...DRAFT, targets: [], evidence: [] }, shape) : { found: false } }
  if (sys.includes('사람에게 확인을 부탁할 것을')) {
    calls.update.push(user)
    const line = user.split('\n').find((l) => l.includes('1.8일'))
    const m = /\[(m\d+)/.exec(line || '')?.[1] || 'm1'
    return { checks: [{ id: idOf(user, '구매팀장이 걱정하는 점마다'), from: m, quote: '걱정하던 점에도 모두 답을 드렸어요', confidence: 0.9 }],
      kpis: [{ id: idOf(user, '견적 회신 시간('), now: 1.8, from: m, quote: '지난주 평균이 1.8일이었어요', confidence: 0.9 }],
      reopen: [{ id: idOf(user, '정한 것을 지켜요'), from: m, quote: '정한 회의는 지난주에 못 했어요', confidence: 0.8 }] }
  }
  // (said on the board: the first milestone wants one level less of the product)
  if (sys.startsWith('프로젝트의 목표 보드와 사람이 한 말을 읽고')) {
    const w = /^### (w\d+) "프로덕트/m.exec(user)?.[1], m = /^(m\d+) "시범 운영 시작"/m.exec(user)?.[1]
    calls.say.push(user)
    return { ops: [{ op: 'set_target', item: m, wire: w, level: 2, fields: [] }], asks: [], note: '시범 운영 시작을 프로덕트의 「보여 줄 수 있음」까지로 옮길게요.' }
  }
  if (sys.includes('도움이 될 스킬(일하는 법')) { calls.need += 1; return NEED }
  if (sys.includes('후보 스킬이 얼마나 맞는지')) {
    calls.rank.push(user)
    const ids = user.split('\n').filter((l) => /^\[s\d+\]$/.test(l)).map((l) => l.slice(1, -1))
    return { ranked: ids.map((id, i) => ({ id, fit: 0.9 - i * 0.1, why: user.includes('제안서 초안') && ids.length === 1 ? '한 장 자료와 이득 숫자를 함께 정리해요' : '' })) }
  }
  return null
}
function answerLlm(b) {
  calls.all += 1
  const texts = (b.messages || []).map((m) => (typeof m.content === 'string' ? m.content : ''))
  if (b.logprobs) {
    const pick = [...texts.join('\n').matchAll(/^([A-Z])\) /gm)].map((m) => m[1]).at(-1) || 'A'
    return { body: { choices: [{ message: { content: pick }, logprobs: { content: [{ token: pick, logprob: Math.log(0.9), top_logprobs: [{ token: pick, logprob: Math.log(0.9) }] }] } }] } }
  }
  const g = goalsAnswer(texts[0] || '', texts.slice(1).join('\n'), b.response_format?.json_schema)
  if (g) return { content: JSON.stringify(g) }
  // (the front step says the message holds something to keep: the goals are read again after the turn)
  if ((texts[0] || '').includes('what you understood and how the work will go')) return { content: JSON.stringify({ understood: '알려 주신 내용을 읽을게요.', steps: ['읽기'], tier: 'light', certainty: 'sure', memory: true, dates: false }) }
  // (the front router: a change of the board, said in the room)
  if (b.tools?.some((t) => t.function?.name === 'change_goals_board') && texts.at(-1)?.includes('프로덕트를 보여 줄 수 있으면'))
    return { body: { choices: [{ message: { role: 'assistant', content: null, tool_calls: [{ id: 'c1', type: 'function', function: { name: 'change_goals_board', arguments: JSON.stringify({ request: '시범 운영 시작은 프로덕트를 보여 줄 수 있으면 돼' }) } }] }, finish_reason: 'tool_calls' }] } }
  if (b.tools) return { content: 'DELEGATE' }
  return { content: b.response_format ? JSON.stringify({ add: [], change: [], remove: [], work: false, none: true }) : 'OK' }
}

// ---- the outside directory's skills and the GitHub they are in ----
const REPO_OUT = 'example-org/value-one-pager'
const SKILL_MD = '---\nname: value-one-pager\ndescription: Write a one-page value case\n---\n# One pager\n\n1. Name the problem.\n2. Put the numbers next to it.\n'
const OUTSIDE = {
  repos: [
    { name: 'value-one-pager', owner: { login: 'example-org' }, description: '이득을 숫자로 적어 한 장으로 정리해요 <img src=x onerror="window.__pwned=1">', license: { spdx_id: 'MIT' }, html_url: `https://github.com/${REPO_OUT}`, pushed_at: '2026-12-01T00:00:00Z', stargazers_count: 3 },
    { name: 'pitch-writer', owner: { login: 'someone' }, description: '설득하는 글을 써요', license: null, html_url: 'https://github.com/someone/pitch-writer', pushed_at: '2026-12-01T00:00:00Z', stargazers_count: 9000 },
    { name: 'deck-helper', owner: { login: 'third-org' }, description: '발표 자료를 만들어요', license: { spdx_id: 'AGPL-3.0' }, html_url: 'https://github.com/third-org/deck-helper', pushed_at: '2026-12-01T00:00:00Z', stargazers_count: 10 },
  ],
  raw: { [`/${REPO_OUT}/HEAD/SKILL.md`]: SKILL_MD },
}

const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms))
let servers = []
const listen = (srv) => new Promise((ok, no) => srv.once('error', no).listen(0, '127.0.0.1', () => { servers.push(srv); ok(srv.address().port) }))
const bodyOf = (req) => new Promise((ok) => { let raw = ''; req.on('data', (c) => { raw += c }); req.on('end', () => { try { ok(JSON.parse(raw)) } catch { ok({}) } }) })
let S, GH, HY, HR, PRJ, FOUND, TMP
const outLog = () => (fs.existsSync(path.join(TMP, 'out.log')) ? fs.readFileSync(path.join(TMP, 'out.log'), 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l)) : [])

async function project(title, texts) {
  const [{ id }] = await S.q(`with t as (insert into pro_threads(user_id,kind,title) values ($1,'project',$2) returning id, kind) insert into pro_projects(id,kind,tenant_id) select id, kind, $3 from t returning id`, [HY.id, title, TENANT])
  const ids = []
  for (const text of texts) ids.push((await S.q(`insert into pro_messages(thread_id,role,kind,content,created_at) values ($1,'user','text',$2,clock_timestamp()) returning id`, [id, { text }]))[0].id)
  for (const [key, name, date] of [[M1, '시범 운영 시작', D(17)], [M2, '넓힐지 정하는 보고', D(62)]]) await S.q(`insert into pro_project_milestones(tenant_id, project_id, legacy_key, title, starts_on, kind, pinned, created_by_kind) values ($1,$2,$3,$4,$5,'due',true,'person')`, [TENANT, id, key, name, date])
  await S.q('update pro_projects set milestones_ready_at = now(), milestones_read_up_to = $2 where id=$1', [id, ids.at(-1) || null])
  return id
}
test.beforeAll(async ({ browser }) => {
  test.setTimeout(420_000)
  fs.mkdirSync(SHOTS, { recursive: true })
  TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'pgl-goals-'))
  fs.writeFileSync(path.join(TMP, 'outside.json'), JSON.stringify(OUTSIDE))
  const judgePort = await listen(http.createServer(async (req, res) => {
    const b = await bodyOf(req)
    const keys = (b.options || []).map((o) => o.key)
    res.writeHead(200, { 'content-type': 'application/json' })
    // (nothing special in any message: with the last key as it comes, the skill judge would send the turn to refine the company's skill)
    res.end(JSON.stringify({ probabilities: { [keys.find((k) => ['none', 'other'].includes(k)) || keys.at(-1) || 'other']: 1 }, model: 'fake' }))
  }))
  const llmPort = await listen(http.createServer(async (req, res) => {
    const r = answerLlm(await bodyOf(req))
    res.writeHead(200, { 'content-type': 'application/json' })
    res.end(JSON.stringify(r.body || { choices: [{ message: { role: 'assistant', content: r.content }, finish_reason: 'stop' }] }))
  }))
  // (the reading and the draft: the skill's steps through the real tools — what it hands in is FIRST and DRAFT)
  const agent = await startGoalsAgent({ before: () => { calls.all += 1 }, tools: () => `http://127.0.0.1:${S.apiPort}/mcp/folders`, other: () => '알려 주셔서 고마워요. 정리해 둘게요.', quotes: () => Object.values(SAID).flatMap((t) => t.split(/(?<=\.) /)),
    first: () => { calls.interview += 1; return FIRST }, frame: (text) => { calls.draft.push(text); return DRAFT }, line: (row) => rowIn(DRAFT, row) })
  servers.push(agent.server)
  GH = await startFakeGithub({ port: freePort(8975, 10) })
  GH.repo(REPO_OUT, { description: 'a sample skill', files: { 'README.md': '# value-one-pager\n', LICENSE: 'MIT License\n', 'SKILL.md': SKILL_MD, 'template.md': '# 한 장 자료\n' } })
  S = await startStack({ tenant: TENANT, apiFrom: PORTS[0], webFrom: PORTS[1], env: {
    PRO_LLM_BASE_URL: `http://127.0.0.1:${llmPort}/v1`, PRO_LLM_API_KEY: 'fake', PRO_LLM_KEYS: 'off',
    PRO_LLM_MODEL: 'main-fake', PRO_LLM_FAST_MODEL: 'fast-fake', PRO_LLM_FRONT_MODEL: 'front-fake', PRO_LLM_ODDS_MODEL: 'fast-fake',
    PRO_DEEPAGENTS_URL: agent.url, PRO_CONTEXT_ROUTER_URL: '', PRO_COMPLETION_URL: NOWHERE, PRO_MCP_HUB_URL: NOWHERE,
    PRO_JUDGE_URL: `http://127.0.0.1:${judgePort}/judge`, PRO_JUDGE_LLM: '0', PRO_EMBED_URL: '', PRO_TZ: 'Asia/Seoul',
    PRO_FOLDERS_GITHUB_STANDIN: GH.url, PRO_GOALS_OUTSIDE: '1',
    NODE_OPTIONS: `--import=${path.join(REPO, 'e2e/lib/goalsOutside.mjs')}`, GOALS_OUTSIDE_FILE: path.join(TMP, 'outside.json'), GOALS_OUTSIDE_LOG: path.join(TMP, 'out.log'),
  } })
  if (S.apiPort > 8799 || S.webPort > 5199) throw new Error(`no free port in 8790~8799 · 5190~5199 (got ${S.apiPort} · ${S.webPort})`)
  HY = await S.person(`pro-rt-pgo-${TENANT}-owner@uengine.org`, '정하윤')
  HR = await S.person(`pro-rt-pgo-${TENANT}-member@uengine.org`, '한서준')
  for (const p of [HY, HR]) { await S.join(p); await S.api(p.token, '/me/lang', { method: 'PUT', body: { lang: 'ko' } }) }
  await S.skill('proposal-draft', '---\nname: proposal-draft\ndescription: 제안서 초안 — 한 장 자료와 이득 숫자를 정리해요\n---\n# 제안서 초안\n')
  await S.q(`update pro_folders set description='제안서 초안 — 한 장 자료와 이득 숫자를 정리해요' where tenant_id=$1`, [TENANT])
  await S.q(`insert into pro_skill_visibility (tenant_id, skill_name, visibility, author_id) values ($1,'proposal-draft','tenant',$2)`, [TENANT, HY.id])
  PRJ = await project(TITLE, Object.values(SAID))
  await S.q(`insert into pro_project_members (thread_id, user_id, state, invited_by, tenant_id) values ($1,$2,'accepted',$3,$4)`, [PRJ, HR.id, HY.id, TENANT])
  const w = await open(browser, HY, DESK)
  await w.goto('/chat', { timeout: 300_000 })
  await w.locator('[data-test="chat-composer"]').first().waitFor({ timeout: 300_000 }).catch(() => {})
  await w.context().close()
})
test.afterAll(async () => {
  for (const s of servers) await new Promise((ok) => s.close(ok))
  servers = []
  if (S) {
    fs.mkdirSync(path.join(REPO, 'e2e/reports'), { recursive: true })
    fs.writeFileSync(path.join(REPO, 'e2e/reports', `bff-${TENANT}.log`), S.logs.join(''))
    for (const t of ['pro_project_members', 'pro_project_call_log']) await S.q(`delete from ${t} where tenant_id=$1`, [TENANT]).catch(() => {})
    for (const p of [HY, HR].filter(Boolean)) {
      await S.q('delete from pro_messages where thread_id in (select id from pro_threads where user_id=$1)', [p.id]).catch(() => {})
      for (const t of ['pro_threads', 'pro_actions', 'pro_profile']) await S.q(`delete from ${t} where user_id=$1`, [p.id]).catch(() => {})
      await S.q(`delete from context_threads where tenant_id=$1 and (user_id=$2 or user_id like $3)`, [TENANT, p.id, `${p.id}/%`]).catch(() => {})
    }
    for (const t of ['notifications', 'pro_skill_visibility', 'pro_team_members', 'users']) await S.q(`delete from ${t} where tenant_id = any($1)`, [[TENANT, `${TENANT}-2`]]).catch(() => {})
    await S.stop()
  }
  if (GH) { await GH.close(); fs.rmSync(GH.root, { recursive: true, force: true }) }
  if (TMP) fs.rmSync(TMP, { recursive: true, force: true })
})

async function open(browser, who, opts, { theme = 'light', lang = 'ko' } = {}) {
  const ctx = await browser.newContext({ ...opts, baseURL: S.web })
  await ctx.addInitScript(([s, th, l]) => {
    if (window.top !== window) return
    localStorage.setItem('pgpt-pro-session', s)
    localStorage.setItem('pgpt-pro-theme', th)
    localStorage.setItem('pgl-lang', l)
    localStorage.setItem('pgl-install', JSON.stringify({ never: true }))
  }, [JSON.stringify(who.session), theme, lang])
  const p = await ctx.newPage()
  p.errors = []
  p.on('pageerror', (e) => p.errors.push(String(e?.message || e)))
  return p
}
const T = (p, name) => p.locator(`[data-test="${name}"]`)
const calm = (p) => p.evaluate(() => Promise.race([Promise.all(document.getAnimations().filter((a) => a.effect?.getComputedTiming?.().iterations !== Infinity).map((a) => a.finished.catch(() => {}))), new Promise((ok) => setTimeout(ok, 1500))]))
const shot = async (p, name) => { await calm(p); await p.waitForTimeout(250); await p.screenshot({ path: path.join(SHOTS, `${name}.png`), timeout: 60_000 }) }
const noSideScroll = async (p) => expect(await p.evaluate(() => document.scrollingElement.scrollWidth)).toBeLessThanOrEqual(await p.evaluate(() => window.innerWidth) + 1)
// the panel's group: in the right column's list, or in the pile's box
async function panel(p, id = PRJ) {
  await p.goto(`/projects/${id}`)
  await p.locator('[data-test="pile"], [data-testid="artifact-list"]').first().waitFor({ timeout: 90_000 })
  if (await p.locator('[data-testid="artifact-list"]').count()) { const g = p.locator('[data-testid="artifact-list"] [data-test="project-goals"]'); await g.waitFor({ timeout: 20_000 }); return g }
  if ((await T(p, 'pile').getAttribute('aria-expanded')) !== 'true') await T(p, 'pile').click({ force: true })
  const g = p.locator('[data-test="pile-box"] [data-test="project-goals"]')
  await g.waitFor({ timeout: 20_000 })
  return g
}
// 「목표 정하기」 → the board, and there 「대화와 문서로 초안 만들기」
const askDraft = async (p, g, press = (x) => x.click()) => { await press(g.locator('[data-test="goals-start"]')); await expect(T(p, 'project-board')).toBeVisible(); await press(T(p, 'goals-make-draft')) }
// the owner says something in the room, and the turn ends
async function turn(p, id, words) {
  await p.goto(`/projects/${id}`)
  const box = p.locator('[data-test="chat-composer"] textarea').last()
  await box.fill(words); await box.press('Enter')
}
async function sheet(p, id = PRJ) { const g = await panel(p, id); await g.locator('[data-test="goals-open"]').click(); await expect(T(p, 'project-board')).toBeVisible(); return T(p, 'goals-sheet') }
// what is kept, as its owner reads it (goals: none while there is only a draft)
const stored = async (id = PRJ) => { const g = await S.api(HY.token, `/threads/${id}/goals`); return { ...g, goals: g.goals || [] } }
const wire = (g, key) => g.wires.find((w) => w.key === key)
// (a row of the board: its level is data-level; a card of it is opened by its number, and what it asks for is under it)
const wrow = (p, title) => p.locator('[data-test="project-board"] [data-row]').filter({ has: p.locator('[data-test="board-row"] b', { hasText: new RegExp(`^${title}$`) }) })
const card = async (p, title, n) => { const c = wrow(p, title).locator('[data-test="board-card"]').nth(n - 1); if ((await c.getAttribute('aria-expanded')) !== 'true') await c.click(); await expect(T(p, 'board-level')).toBeVisible() }
const chk = (p, text) => T(p, 'board-check').filter({ hasText: text })
const skillsOf = async (p, title) => { const b = T(p, 'goals-skills-row').filter({ hasText: new RegExp(`^${title}$`) }); if ((await b.getAttribute('aria-pressed')) !== 'true') await b.click() }
// the project some weeks on, put into the database directly: levels reached and when (the days a wire stood still cannot be waited for here)
// mail: one more check found in the mail the project started from
const FROM_MAIL = '납기는 1월 말까지로 부탁드려요'
// (what was judged and measured is only ever added to: to start over, the row it hangs on goes, with all of it, and comes back as it was)
async function anew(table, ids) {
  const rows = (await S.q(`select to_jsonb(t) as r from ${table} t where id = any($1::uuid[])`, [ids])).map((x) => x.r)
  await S.q(`delete from ${table} where id = any($1::uuid[])`, [ids])
  await S.q(`insert into ${table} select * from jsonb_populate_recordset(null::${table}, $1::jsonb)`, [JSON.stringify(rows)])
}
async function weeksOn({ mail = false } = {}) {
  const g = await stored()
  const [m2] = await S.q(`select id from pro_messages where thread_id=$1 and content->>'text'=$2`, [PRJ, SAID.who])
  const reach = { opportunity: 2, stakeholders: 3, requirements: 4, result: 2, work: 3, team: 3, way: 2 }
  const agree = wire(g, 'stakeholders').levels[3].checks
  const evidence = async (o, quote) => (await S.q(`insert into pro_project_evidence(tenant_id, project_id, source_kind, message_id, mail_owner, mail_id, quote) values ($1,$2,$3,$4,$5,$6,$7) returning id`, [TENANT, PRJ, o.mail ? 'mail' : 'message', o.message || null, o.mail ? HY.id : null, o.mail || null, quote]))[0].id
  const judged = async (c, kind, at, evidenceId = null) => S.q(`insert into pro_project_check_events(tenant_id, checkpoint_id, kind, by_kind, by_user, evidence_id, at) values ($1,$2,$3,$4,$5,$6,$7)`, [TENANT, c.id, kind, kind === 'proposed' ? 'assistant' : 'person', kind === 'proposed' ? null : HY.id, evidenceId, at])
  for (const w of g.wires) {
    const at = ago(w.key === 'opportunity' ? 9 : 2), all = w.levels.flatMap((l) => l.checks).map((c) => c.id)
    await anew('pro_project_checkpoints', all)
    await S.q('update pro_project_checkpoints set created_at=$2 where id = any($1::uuid[])', [all, at])
    for (const c of w.levels.slice(0, reach[w.key]).flatMap((l) => l.checks)) await judged(c, 'checked', at)
  }
  await judged(agree[0], 'confirmed', ago(2), await evidence({ message: m2.id }, '결정은 구매팀장이 하고'))
  await judged(agree[1], 'proposed', ago(2), await evidence({ message: m2.id }, '실제로 쓰는 사람은 영업팀과 생산팀이에요'))
  if (mail) await judged(agree[2], 'proposed', ago(2), await evidence({ mail: '99999999-2222-4333-8444-555555555555' }, FROM_MAIL))
  const [k] = await S.q('select id from pro_project_kpis where goal_id=$1 and removed_at is null', [g.goals[0].id])
  await anew('pro_project_kpis', [k.id])
  await S.q(`insert into pro_project_kpi_measures(tenant_id, kpi_id, value, measured_on, state, by_kind, by_user) values ($1,$2,2.2,$3,'confirmed','person',$4)`, [TENANT, k.id, TODAY, HY.id])
}
// WCAG 2 contrast: the text's colour against the ground it lies on
const lum = (c) => { const l = c.map((v) => { const x = v / 255; return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4 }); return 0.2126 * l[0] + 0.7152 * l[1] + 0.0722 * l[2] }
async function inkOn(p, loc) {
  // (as it stays: not while the sheet is still coming in)
  await loc.waitFor(); await loc.scrollIntoViewIfNeeded(); await calm(p)
  const m = (await loc.evaluate((e) => getComputedStyle(e).color)).match(/\d+(\.\d+)?/g).map(Number)
  const png = await p.screenshot({ clip: await loc.boundingBox() })
  const probe = await p.context().newPage()
  try {
    const bg = await probe.evaluate(async (b64) => {
      const img = new Image(); img.src = `data:image/png;base64,${b64}`; await img.decode()
      const c = document.createElement('canvas'); c.width = img.width; c.height = img.height
      const x = c.getContext('2d'); x.drawImage(img, 0, 0)
      // (its corner: the ground the words lie on)
      return [...x.getImageData(1, 1, 1, 1).data].slice(0, 3)
    }, png.toString('base64'))
    const a = m[3] ?? 1, ink = m.slice(0, 3).map((v, i) => v * a + bg[i] * (1 - a))
    const [x, y] = [lum(ink), lum(bg)]
    return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05)
  } finally { await probe.close() }
}
async function tabTo(p, sel, max = 60) {
  for (let i = 0; i < max; i++) { await p.keyboard.press('Tab'); if (await p.evaluate((s) => !!document.activeElement?.matches(s), sel)) return }
  throw new Error(`Tab never reached ${sel}`)
}

test('F-PGO-01 빈 프로젝트: 질문 → 이해한 것 → 정하기 → 패널 요약', async ({ browser }) => {
  const p = await open(browser, HY, DESK)
  const g = await panel(p)
  await expect(g).toHaveAttribute('data-empty', '1')
  await expect(g.locator('[data-test="goals-empty"]')).toBeVisible()
  await shot(p, 'f-pgo-01-empty')
  await askDraft(p, g)
  await expect(T(p, 'goals-question-text')).toHaveText(QUESTIONS.questions[0].text)
  await expect(T(p, 'goals-answer')).toHaveValue(QUESTIONS.questions[0].suggestion)
  await expect(T(p, 'goals-evidence')).toContainText('시범이 끝나면 하루 안에 나가야 해요')
  await expect(T(p, 'goals-answer')).toBeFocused()
  await shot(p, 'f-pgo-01-question')
  await T(p, 'goals-next-q').click()
  await T(p, 'goals-answer').fill('구매팀장이 정해요. 두 팀이 계속 쓰겠다고 하면 만족해요.')
  await T(p, 'goals-next-q').click()
  await T(p, 'goals-next-q').click()
  await expect(T(p, 'goals-question-text')).toHaveText(QUESTIONS.questions[3].text)
  await T(p, 'goals-skip').click()
  await expect(T(p, 'goals-interview-body')).toHaveAttribute('data-at', 'recap')
  // what the model was given: the person's own words, and the one skipped as skipped
  expect(calls.draft.at(-1)).toContain('두 팀이 계속 쓰겠다고 하면 만족해요')
  expect(calls.draft.at(-1)).toContain('건너뜀')
  await expect(T(p, 'recap-goal')).toHaveCount(2)
  // the board itself, before anything is kept: what was found is only to confirm, so no level is reached by it
  await expect(T(p, 'project-board')).toBeVisible()
  await expect(p.locator('[data-test="project-board"] [data-row]')).toHaveCount(7)
  await expect(p.locator('[data-test="project-board"] [data-row]:not([data-level="0"])')).toHaveCount(0)
  await card(p, '이해관계자', 1)
  await expect(chk(p, '결정하는 사람이')).toHaveAttribute('data-state', 'proposed')
  await expect(chk(p, '결정하는 사람이').locator('[data-test="board-source"]')).toContainText('결정은 구매팀장이 하고')
  await T(p, 'board-level-close').click()
  await expect(T(p, 'recap-found')).toContainText('근거를 찾은 체크 4개는 정한 뒤 「확인할 것」으로 보여요')
  await shot(p, 'f-pgo-01-recap')
  // nothing is kept yet
  expect((await stored()).goals).toEqual([])
  await T(p, 'recap-goal-edit').first().click()
  await T(p, 'goal-form-title').fill('견적 회신을 하루 안에 한다')
  await T(p, 'goal-form-save').click()
  await expect(T(p, 'recap-goal').first()).toContainText('견적 회신을 하루 안에 한다')
  await T(p, 'goals-keep').click()
  await expect(T(p, 'goals-interview')).toHaveCount(0)
  await expect(T(p, 'project-board')).toBeVisible()
  const saved = await stored()
  expect(saved.goals.map((x) => [x.title, x.by, x.milestone])).toEqual([['견적 회신을 하루 안에 한다', 'person', M1], ['구매팀장이 시범 결과를 보고 넓힐지 정한다', 'assistant', M2]])
  const [set] = await S.q(`select detail from pro_project_changes where project_id=$1 and kind='set'`, [PRJ])
  expect(set.detail.interview).toHaveLength(3)
  // the AI's evidence is only a proposal: no level is reached by itself
  expect(saved.wires.flatMap((w) => w.levels).flatMap((l) => l.checks).filter((c) => c.state === 'done')).toEqual([])
  await T(p, 'goals-sheet-close').click()
  const g2 = await panel(p)
  await expect(g2.locator('[data-test="goals-count"]')).toHaveText('2')
  await expect(g2.locator('[data-test="goals-next"]')).toContainText('시범 운영 시작')
  await expect(g2.locator('[data-test="goals-counts"]')).toHaveText('7개 남음')
  await expect(g2.locator('[data-test="goals-asks"]')).toContainText('확인할 것 4개')
  expect(await g2.innerText()).not.toMatch(/\d\s*%/)
  await shot(p, 'f-pgo-01-panel')
  await g2.locator('[data-test="goals-toggle"]').click()
  await expect(g2.locator('[data-test="goals-summary"]')).toHaveText('7 남음')
  await g2.locator('[data-test="goals-toggle"]').click()
  expect(p.errors).toEqual([])
})

test('F-PGO-02 보드에서 AI 가 찾은 근거를 확인하면 단계 이름이 바뀐다', async ({ browser }) => {
  const p = await open(browser, HY, DESK)
  await sheet(p)
  await expect(p.locator('[data-test="project-board"] [data-row]')).toHaveCount(7)
  for (const v of ['고객', '솔루션', '일하는 방식']) await expect(T(p, 'project-board').getByText(v, { exact: true })).toBeVisible()
  const st = wrow(p, '이해관계자')
  await card(p, '이해관계자', 1)
  await expect(st).toHaveAttribute('data-level', '0')
  await expect(T(p, 'board-confirm')).toHaveCount(2)
  await expect(chk(p, '결정하는 사람이').locator('[data-test="board-source"]')).toContainText('결정은 구매팀장이 하고')
  await chk(p, '결정하는 사람이').locator('[data-test="board-confirm"]').click()
  await expect(chk(p, '결정하는 사람이')).toHaveAttribute('data-state', 'done')
  await expect(st).toHaveAttribute('data-level', '0')
  await chk(p, '실제로 쓰는 팀').locator('[data-test="board-confirm"]').click()
  await expect(st).toHaveAttribute('data-level', '1')
  await expect(st.locator('[data-test="board-row"]')).toContainText('1단계 · 누구인지 앎')
  await expect(T(p, 'goals-said')).toContainText('누구인지 앎')
  await shot(p, 'f-pgo-02-leveled')
  // turned down: the proposal goes, and what it was read from is remembered so that it is not proposed again
  await card(p, '기회', 1)
  await chk(p, '놓친 주문이 있다는 것을').locator('[data-test="board-reject"]').click()
  await expect(chk(p, '놓친 주문이 있다는 것을')).toHaveAttribute('data-state', 'open')
  const c = wire(await stored(), 'opportunity').levels[0].checks[0]
  expect((await S.q('select kind from pro_project_check_events where checkpoint_id=$1 order by at', [c.id])).map((x) => x.kind)).toEqual(['proposed', 'rejected'])
  expect(c.evidence).toBeUndefined()
  expect(p.errors).toEqual([])
})

test('F-PGO-03 직접 체크 · 체크 풀기 · 되돌리기 · 목표 고치기', async ({ browser }) => {
  const p = await open(browser, HY, DESK)
  await sheet(p)
  const r = wrow(p, '일')
  await card(p, '일', 1)
  await chk(p, '맡은 사람을').locator('[data-test="board-done"]').click()
  await expect(chk(p, '맡은 사람을')).toHaveAttribute('data-state', 'done')
  await expect(chk(p, '맡은 사람을')).toContainText(`${HY.name} 님이 확인`)
  await chk(p, '언제 시작할지').locator('[data-test="board-done"]').click()
  await expect(r).toHaveAttribute('data-level', '1')
  // one taken back brings the row down again
  await chk(p, '언제 시작할지').locator('[data-test="board-uncheck"]').click()
  await expect(r).toHaveAttribute('data-level', '0')
  await T(p, 'goals-history').locator('summary').click()
  const first = T(p, 'goals-history-item').first()
  await expect(first).toContainText('체크를 풀었어요')
  await first.locator('[data-test="goals-revert"]').click()
  await expect(r).toHaveAttribute('data-level', '1')
  await expect(T(p, 'goals-history-item').first()).toContainText('되돌렸어요')
  await T(p, 'goals-history').scrollIntoViewIfNeeded()
  await shot(p, 'f-pgo-03-history')
  // a goal's numbers by hand: they are the person's now
  await T(p, 'goal-edit').first().click()
  await T(p, 'goal-form-now').fill('2.5')
  await shot(p, 'f-pgo-03-goal-form')
  await T(p, 'goal-form-save').click()
  await expect(T(p, 'goal').first()).toContainText('2.5일')
  await T(p, 'goal-add').click()
  await T(p, 'goal-form-title').fill('두 팀이 같은 화면에서 견적을 본다')
  await T(p, 'goal-form-save').click()
  await expect(T(p, 'goal')).toHaveCount(3)
  // changed somewhere else meanwhile: said, and the new state is on the screen
  await T(p, 'goal-edit').last().click()
  const g = await stored()
  await p.route('**/api/threads/*/goals', (r) => (r.request().method() === 'GET' ? r.abort() : r.continue()))
  await S.api(HY.token, `/threads/${PRJ}/goals/checks/${wire(g, 'way').levels[0].checks[0].id}`, { method: 'POST', body: { action: 'check' } })
  await p.waitForTimeout(1000)
  await p.unroute('**/api/threads/*/goals')
  await T(p, 'goal-form-remove').click()
  await expect(T(p, 'goals-error')).toContainText('그사이 목표가 바뀌어서 새로 불러왔어요')
  expect((await stored()).goals).toHaveLength(3)
  await T(p, 'goal-form-remove').click()
  await expect.poll(async () => (await stored()).goals.length).toBe(2)
  await expect(T(p, 'goal')).toHaveCount(2)
  expect(p.errors).toEqual([])
})

test('F-PGO-04 대화 뒤의 칩 → 지금 값 확인 · 근거로 가기 · 체크를 풀까요', async ({ browser }) => {
  await weeksOn()
  const p = await open(browser, HY, DESK)
  await p.goto(`/projects/${PRJ}`)
  const box = p.locator('[data-test="chat-composer"] textarea').last()
  await box.fill('지난주 평균이 1.8일이었어요. 구매팀장이 걱정하던 점에도 모두 답을 드렸어요. 다만 정한 회의는 지난주에 못 했어요.')
  await box.press('Enter')
  await expect.poll(() => calls.update.length, { timeout: 60_000, message: '대화가 끝난 뒤 목표를 다시 읽는다' }).toBe(1)
  const chip = p.getByTestId('goals-change').last()
  await expect(chip).toBeVisible({ timeout: 60_000 })
  await expect(chip.getByTestId('goals-change-text')).toContainText('목표 · 확인할 것 3개')
  await expect(chip.getByTestId('goals-change-undo')).toBeVisible()
  await shot(p, 'f-pgo-04-chip')
  await chip.getByTestId('goals-change-open').click()
  await expect(T(p, 'project-board')).toBeVisible()
  const k = T(p, 'goal-kpi-ask')
  await expect(k).toContainText('지금은 1.8일인가요?')
  await k.locator('[data-test="goal-kpi-confirm"]').click()
  await expect(k).toHaveCount(0)
  await expect(T(p, 'goal').first()).toContainText('1.8일')
  // a check that may hold no more: kept or taken off — the owner's word
  await card(p, '팀', 3)
  await expect(chk(p, '정한 것을 지켜요'), '한 번만 보인다').toHaveCount(1)
  await expect(chk(p, '정한 것을 지켜요')).toContainText('이제는 아닐 수도 있어요')
  await shot(p, 'f-pgo-04-reopen')
  await T(p, 'board-reopen').click()
  await expect(wrow(p, '팀')).toHaveAttribute('data-level', '2')
  // where it was said: the room, at that message
  await card(p, '이해관계자', 4)
  await chk(p, '구매팀장이 걱정하는 점마다').locator('[data-test="board-source-go"]').click()
  await expect(T(p, 'goals-sheet')).toHaveCount(0)
  await expect(p.getByText('지난주 평균이 1.8일이었어요', { exact: false }).last()).toBeInViewport()
  expect(p.errors).toEqual([])
})

test('F-PGO-05 함께하는 사람은 읽기만', async ({ browser }) => {
  await weeksOn({ mail: true })
  const p = await open(browser, HR, DESK)
  const g = await panel(p)
  await expect(g).toHaveAttribute('data-owner', '0')
  await expect(g.locator('[data-test="goals-asks"]')).toContainText('주인이 확인해요')
  await g.locator('[data-test="goals-open"]').click()
  await card(p, '이해관계자', 4)
  await expect(chk(p, '영업팀과 구매팀이')).toContainText('주인이 확인해요')
  // words from the mail are its owner's: said whose, never shown — what was said in the room is quoted as ever
  await expect(chk(p, '구매팀장이 걱정하는 점마다').locator('[data-test="board-source-shut"]')).toHaveText('메일에서 찾았어요. 주인만 열 수 있어요.')
  await expect(chk(p, '영업팀과 구매팀이').locator('[data-test="board-source"]')).toBeVisible()
  await expect(T(p, 'goals-sheet')).not.toContainText(FROM_MAIL)
  expect(JSON.stringify(await S.api(HR.token, `/threads/${PRJ}/goals`))).not.toContain(FROM_MAIL)
  expect(JSON.stringify(await S.api(HY.token, `/threads/${PRJ}/goals`))).toContain(FROM_MAIL)
  await expect(T(p, 'board-my-part')).toContainText('읽기만 할 수 있어요')
  for (const x of ['board-confirm', 'board-reject', 'board-done', 'board-uncheck', 'board-plan', 'board-say', 'board-planner', 'goal-edit', 'goal-add', 'goals-revert']) await expect(T(p, x), x).toHaveCount(0)
  await shot(p, 'f-pgo-05-member')
  const c = wire(await stored(), 'stakeholders').levels[3].checks[1]
  const e = await S.api(HR.token, `/threads/${PRJ}/goals/checks/${c.id}`, { method: 'POST', body: { action: 'confirm' } }).catch((x) => x)
  expect(e.status).toBe(403)
  await skillsOf(p, '기회')
  await T(p, 'goal-skills-find').click()
  await expect(T(p, 'goal-skill')).toHaveCount(1)
  await expect(T(p, 'goal-outside')).toHaveCount(0)
  expect(p.errors).toEqual([])
})

test('F-PGO-06 멈춘 줄: 회사 스킬 → 바깥에 보낼 말 확인 → 후보 → 가져오기 확인', async ({ browser }) => {
  test.setTimeout(180_000)
  const p = await open(browser, HY, DESK)
  const g = await panel(p)
  const stuck = g.locator('[data-test="goals-row"][data-status="stuck"]')
  await expect(stuck).toHaveCount(1)
  await expect(stuck).toContainText('기회')
  await expect(g.locator('[data-test="goals-counts"]')).toHaveText('3개 갖춤 · 3개 남음 · 1개 멈춤')
  await shot(p, 'f-pgo-06-panel-stuck')
  await stuck.click()
  await expect(T(p, 'goals-skills-row').filter({ hasText: /^기회$/ })).toHaveAttribute('aria-pressed', 'true')
  await T(p, 'goal-skills-find').click()
  await expect(T(p, 'goal-need')).toHaveText(NEED.need)
  await expect(T(p, 'goal-skill')).toContainText('한 장 자료와 이득 숫자를 함께 정리해요')
  expect(outLog(), '누르기 전에는 밖으로 나간 것이 없다').toEqual([])
  await shot(p, 'f-pgo-06-company')
  // the words: shown, changeable; a name of this project does not go out
  await T(p, 'goal-outside').click()
  await expect(T(p, 'goal-words-input')).toHaveValue(NEED.query)
  await expect(T(p, 'goal-words-input')).toBeFocused()
  await shot(p, 'f-pgo-06-words')
  await T(p, 'goal-words-input').fill(`${TITLE} one pager`)
  await T(p, 'goal-words-send').click()
  await expect(T(p, 'goal-skills-error')).toContainText('회사 밖으로 보내지 않아요')
  expect(outLog()).toEqual([])
  await T(p, 'goal-words-input').fill('one pager value case')
  await T(p, 'goal-words-send').click()
  await expect(T(p, 'goal-sent')).toHaveText('one pager value case')
  const went = outLog()
  expect(went[0]).toEqual({ url: 'https://api.github.com/search/repositories?per_page=20&q=one%20pager%20value%20case%20topic%3Aagent-skills', method: 'GET', headers: ['Accept', 'User-Agent'], body: null })
  expect(went.slice(1).map((x) => x.url)).toEqual(['https://raw.githubusercontent.com/example-org/value-one-pager/HEAD/SKILL.md'])
  const cand = (name) => T(p, 'goal-outside-skill').filter({ has: p.locator('b', { hasText: new RegExp(`^${name}$`) }) })
  await expect(T(p, 'goal-outside-skill')).toHaveCount(3)
  // a stranger's markup is only text
  await expect(cand('value-one-pager')).toContainText('<img src=x')
  expect(await p.evaluate(() => window.__pwned)).toBeUndefined()
  // no licence: not brought in, only opened on GitHub
  await expect(cand('pitch-writer')).toHaveAttribute('data-importable', '0')
  await expect(cand('pitch-writer').locator('[data-test="goal-import"]')).toHaveCount(0)
  await expect(cand('pitch-writer').locator('[data-test="goal-outside-blocked"]')).toHaveText('라이선스 표시가 없어서 가져올 수 없어요')
  await expect(cand('pitch-writer').locator('[data-test="goal-open-github"]')).toHaveAttribute('href', 'https://github.com/someone/pitch-writer')
  await expect(cand('deck-helper').locator('[data-test="goal-outside-blocked"]')).toContainText('확인이 필요해요')
  await T(p, 'goal-outside-warn').scrollIntoViewIfNeeded()
  await shot(p, 'f-pgo-06-results')
  // the confirmation: Escape closes only it, and nothing was brought in
  await cand('value-one-pager').locator('[data-test="goal-import"]').click()
  await expect(T(p, 'goal-import-sheet')).toContainText('MIT')
  await expect(T(p, 'goal-import-sheet')).toContainText('공개 범위는 「구성원」이고, 처음 구성원은 나뿐이에요')
  await shot(p, 'f-pgo-06-import-confirm')
  await p.keyboard.press('Escape')
  await expect(T(p, 'goal-import-sheet')).toHaveCount(0)
  await expect(T(p, 'goals-sheet')).toBeVisible()
  const got = () => S.q(`select * from pro_folders where tenant_id=$1 and settings->'origin' is not null`, [TENANT])
  expect(await got()).toHaveLength(0)
  await cand('value-one-pager').locator('[data-test="goal-import"]').click()
  await T(p, 'goal-import-ok').click()
  await expect(T(p, 'goal-import-done')).toBeVisible({ timeout: 60_000 })
  await shot(p, 'f-pgo-06-imported')
  const [f] = await got()
  expect(f.settings.origin).toMatchObject({ full: REPO_OUT, state: 'done' })
  const names = fs.readdirSync(f.repo_path).filter((x) => x !== '.git').sort()
  expect(names).toEqual(['LICENSE', 'README.md', 'SKILL.md', 'template.md'])
  // what the dialog said: a skill open to its members, who are its importer alone — nobody else can open it
  expect([f.kind, f.settings.skill_audience]).toEqual(['skill', 'members'])
  expect((await S.q('select principal_id, role from pro_folder_members where folder_id=$1', [f.id]))).toEqual([{ principal_id: HY.id, role: 'owner' }])
  expect((await S.api(HR.token, `/folders/${f.slug}`).catch((x) => x)).status).toBe(403)
  await T(p, 'goal-import-done').click()
  await expect(p).toHaveURL(new RegExp(`/folders/${f.slug}$`))
  // a member added sees it (the dialog's other half), and gone again for the tests after this one
  await S.api(HY.token, `/folders/${f.slug}/members`, { method: 'POST', body: { id: HR.id, role: 'runner' } })
  await S.api(HR.token, `/folders/${f.slug}`)   // (throws when refused)
  await S.q(`delete from pro_folder_members where folder_id=$1 and principal_id=$2`, [f.id, HR.id])
  // 「써 보기」: into the composer, not sent
  const n = async () => (await S.q(`select count(*)::int as n from pro_messages where thread_id=$1 and role='user'`, [PRJ]))[0].n
  const before = await n()
  await sheet(p)
  await skillsOf(p, '기회')
  await T(p, 'goal-skills-find').click()
  // (the one just brought in is a skill of this person's now: offered beside the company's)
  await expect(T(p, 'goal-skill')).toHaveCount(2)
  await p.locator('[data-test="goal-skill"][data-name="proposal-draft"] [data-test="goal-skill-use"]').click()
  await expect(T(p, 'goals-sheet')).toHaveCount(0)
  await expect(p.locator('[data-test="chat-composer"] textarea').last()).toHaveValue(new RegExp(`proposal-draft.*${NEED.need}`))
  expect(await n()).toBe(before)
  // both are written on the wire they were put to use on: the one from outside with where it is from and its licence
  await sheet(p)
  await expect(T(p, 'goal-practice')).toHaveCount(2)
  const out = p.locator('[data-test="goal-practice"][data-origin="outside"]')
  await expect(out.locator('[data-test="goal-practice-source"]')).toHaveAttribute('href', /^https:\/\/github\.com\//)
  await expect(out.locator('[data-test="goal-practice-license"]')).toContainText('MIT')
  await expect(p.locator('[data-test="goal-practice"][data-origin="company"]')).toContainText('proposal-draft')
  await T(p, 'goal-practices').scrollIntoViewIfNeeded()
  await shot(p, 'f-pgo-06-used')
  expect(p.errors).toEqual([])
})

test('F-PGO-07 자판만으로 열고 · 옮기고 · 확인하고 · 닫는다', async ({ browser }) => {
  await weeksOn()
  const p = await open(browser, HY, DESK)
  const g = await panel(p)
  await g.locator('[data-test="goals-toggle"]').focus()
  await tabTo(p, '[data-test="goals-open"]')
  await p.keyboard.press('Enter')
  await expect(T(p, 'project-board')).toBeVisible()
  expect(await p.evaluate(() => !!document.activeElement.closest('[data-test="goals-sheet"]'))).toBe(true)
  const at = (title, n) => wrow(p, title).locator('[data-cell]').nth(n)
  await tabTo(p, '[data-cell]')
  await p.keyboard.press('Home')
  await expect(at('기회', 0)).toBeFocused()
  await p.keyboard.press('ArrowDown')
  await expect(at('이해관계자', 0)).toBeFocused()
  for (let i = 0; i < 4; i++) await p.keyboard.press('ArrowRight')
  await expect(at('이해관계자', 4)).toBeFocused()
  await p.keyboard.press('Enter')
  await expect(at('이해관계자', 4)).toHaveAttribute('aria-expanded', 'true')
  await shot(p, 'f-pgo-07-focus')
  await tabTo(p, '[data-test="board-confirm"]')
  await p.keyboard.press('Enter')
  await expect(chk(p, '영업팀과 구매팀이')).toHaveAttribute('data-state', 'done')
  // the focus stays in the sheet, whatever button went away
  await p.keyboard.press('Tab')
  expect(await p.evaluate(() => !!document.activeElement.closest('[data-test="goals-sheet"]'))).toBe(true)
  // the open card first, then the sheet
  await p.keyboard.press('Escape')
  await expect(T(p, 'board-level')).toHaveCount(0)
  await expect(T(p, 'goals-sheet')).toBeVisible()
  await p.keyboard.press('Escape')
  await expect(T(p, 'goals-sheet')).toHaveCount(0)
  await expect.poll(() => p.evaluate(() => document.activeElement?.dataset?.test || '')).toMatch(/^(goals-open|pile)$/)
  expect(p.errors).toEqual([])
})

test('F-PGO-08 휴대폰 390(밝은): 패널 · 카드 아래 펼침 · 넘치지 않음', async ({ browser }) => {
  await weeksOn()
  const p = await open(browser, HY, PHONE)
  const g = await panel(p)
  await expect(g).toHaveAttribute('data-place', 'pile')
  await noSideScroll(p)
  await shot(p, 'f-pgo-08-phone-panel')
  await g.locator('[data-test="goals-open"]').click()
  await expect(T(p, 'project-board')).toBeVisible()
  await noSideScroll(p)
  await shot(p, 'f-pgo-08-phone-board')
  await card(p, '이해관계자', 4)
  const d = await T(p, 'board-level').boundingBox(), r = await wrow(p, '이해관계자').boundingBox()
  expect(d.y).toBeGreaterThanOrEqual(r.y + r.height - 1)
  expect(d.x + d.width).toBeLessThanOrEqual(390.5)
  await shot(p, 'f-pgo-08-phone-detail')
  await chk(p, '영업팀과 구매팀이').locator('[data-test="board-confirm"]').click()
  await expect(chk(p, '영업팀과 구매팀이')).toHaveAttribute('data-state', 'done')
  await skillsOf(p, '기회')
  await T(p, 'goal-skills-find').click()
  await T(p, 'goal-outside').click()
  await noSideScroll(p)
  await expect(T(p, 'goal-words-send')).toBeInViewport({ ratio: 1 })
  await shot(p, 'f-pgo-08-phone-words')
  expect(p.errors).toEqual([])
})

test('F-PGO-09 밤 테마: 글이 또렷하다', async ({ browser }) => {
  await weeksOn()
  const p = await open(browser, HY, DESK, { theme: 'dark' })
  const g = await panel(p)
  expect(await inkOn(p, g.locator('[data-test="goals-counts"]'))).toBeGreaterThan(4.5)
  await shot(p, 'f-pgo-09-night-panel')
  await g.locator('[data-test="goals-open"]').click()
  await card(p, '기회', 1)
  for (const x of [wrow(p, '기회').locator('.nw').first(), T(p, 'board-check-words').first(), T(p, 'goal-stakeholders').locator('small').first()]) expect(await inkOn(p, x)).toBeGreaterThan(4.5)
  await shot(p, 'f-pgo-09-night-sheet')
  const m = await open(browser, HY, PHONE, { theme: 'dark' })
  await sheet(m)
  await card(m, '이해관계자', 1)
  expect(await inkOn(m, T(m, 'board-check-words').first())).toBeGreaterThan(4.5)
  await shot(m, 'f-pgo-09-night-phone')
  expect([...p.errors, ...m.errors]).toEqual([])
})

test('F-PGO-10 대화에서 찾은 초안은 사람이 정하기 전까지 초안이다', async ({ browser }) => {
  fillFinds.add('견적 화면 고치기')
  FOUND = await project('견적 화면 고치기', Object.values(SAID))
  const p = await open(browser, HY, DESK)
  // (found after a turn, behind: opening the project does not look for it)
  await turn(p, FOUND, '오늘 회의에서 나온 이야기를 정리해 줘')
  await expect.poll(async () => (await stored(FOUND)).draft?.goals.length || 0).toBe(2)
  const g = await panel(p, FOUND)
  await expect(g.locator('[data-test="goals-draft"]')).toContainText('아직 정하지 않은 목표 초안이 있어요')
  await shot(p, 'f-pgo-10-found')
  const kept = await stored(FOUND)
  expect([kept.goals.length, kept.draft.goals.length]).toEqual([0, 2])
  const before = calls.all
  await g.locator('[data-test="goals-draft"]').click()
  await expect(T(p, 'recap-goal')).toHaveCount(2)
  await expect(T(p, 'goals-not-set')).toContainText('아직 정하지 않은 초안')
  // the draft is on the board itself, every line of it
  await card(p, '이해관계자', 1)
  await expect(chk(p, '결정하는 사람이')).toHaveCount(1)
  await T(p, 'board-level-close').click()
  await shot(p, 'f-pgo-10-board')
  // put away for an empty one — and there again when it is opened anew
  await T(p, 'goals-clear').click()
  await expect(T(p, 'recap-goal')).toHaveCount(0)
  await expect(T(p, 'goals-keep')).toBeDisabled()
  await card(p, '이해관계자', 1)
  await expect(T(p, 'board-check')).toHaveCount(0)
  await T(p, 'board-level-close').click()
  expect(calls.all).toBe(before)
  await p.keyboard.press('Escape')
  expect((await stored(FOUND)).goals).toHaveLength(0)
  const g2 = await panel(p, FOUND)
  await g2.locator('[data-test="goals-draft"]').click()
  await expect(T(p, 'recap-goal')).toHaveCount(2)
  await T(p, 'goals-keep').click()
  await expect(T(p, 'goals-interview')).toHaveCount(0)
  await expect(T(p, 'project-board')).toBeVisible()
  expect((await stored(FOUND)).goals).toHaveLength(2)
  expect(p.errors).toEqual([])
})

test('F-PGO-11 영문판: 화면 글자가 영어다', async ({ browser }) => {
  await weeksOn()
  const p = await open(browser, HY, DESK, { lang: 'en' })
  await S.api(HY.token, '/me/lang', { method: 'PUT', body: { lang: 'en' } })
  try {
    const g = await panel(p)
    await expect(g.locator('[data-test="goals-counts"]')).toHaveText('3 reached · 3 to go · 1 stuck')
    await g.locator('[data-test="goals-open"]').click()
    await card(p, 'Stakeholders', 4)
    await expect(wrow(p, 'Stakeholders').locator('[data-test="board-row"]')).toContainText('Level 3 · Involved')
    // (a row's name is never broken inside a word)
    const broken = await p.locator('[data-test="board-row"] b').evaluateAll((els) => els.filter((e) => e.scrollWidth > e.clientWidth + 1 || e.getBoundingClientRect().height > 24 * e.textContent.trim().split(/\s+/).length).map((e) => e.textContent))
    expect(broken).toEqual([])
    await shot(p, 'f-pgo-11-english')
    // what is left in Korean is the project's own words (data-no-i18n), not the app's
    const left = await T(p, 'goals-sheet').evaluate((el) => {
      const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT), out = []
      while (w.nextNode()) { const n = w.currentNode; if (/[가-힣]/.test(n.data) && !n.parentElement.closest('[data-no-i18n]')) out.push(n.data.trim()) }
      return out
    })
    expect(left).toEqual([])
  } finally { await S.api(HY.token, '/me/lang', { method: 'PUT', body: { lang: 'ko' } }) }
  expect(p.errors).toEqual([])
})

test('F-PGO-12 넓은 화면의 오른쪽 목록: 원칙과 마일스톤 사이 · 낮으면 접혀 한 줄 요약', async ({ browser }) => {
  await weeksOn()
  const p = await open(browser, HY, { ...DESK, viewport: { width: 1728, height: 1117 } })
  const g = await panel(p)
  await expect(g).toHaveAttribute('data-place', 'list')
  await expect(g.locator('[data-test="goals-row"]')).toHaveCount(4)
  const y = async (sel) => (await p.locator(`[data-testid="artifact-list"] ${sel}`).boundingBox()).y
  expect(await y('[data-testid="principles-toggle"]')).toBeLessThan(await y('[data-test="goals-toggle"]'))
  expect(await y('[data-test="goals-toggle"]')).toBeLessThan(await y('[data-test="milestones-toggle"]'))
  const a = await p.locator('[data-testid="artifact-list"]').boundingBox()
  for (const r of await g.locator('[data-test="goals-row"]').all()) { const b = await r.boundingBox(); expect(b.x + b.width).toBeLessThanOrEqual(a.x + a.width + 0.5) }
  await shot(p, 'f-pgo-12-list-1728')
  const q = await open(browser, HY, { ...DESK, viewport: { width: 1440, height: 800 } })
  const g2 = await panel(q)
  await g2.locator('[data-test="goals-toggle"]').click()
  await expect(g2.locator('[data-test="goals-summary"]')).toHaveText('3 갖춤 · 3 남음 · 1 멈춤')
  await shot(q, 'f-pgo-12-list-folded-1440')
  expect([...p.errors, ...q.errors]).toEqual([])
})

test('F-PGO-13 만족시켜야 할 사람: 이름은 주인이 적는다', async ({ browser }) => {
  await weeksOn()
  const p = await open(browser, HY, DESK)
  await sheet(p)
  const who = (role) => T(p, 'stakeholder').filter({ hasText: role })
  await expect(T(p, 'stakeholder')).toHaveCount(2)
  await expect(who('구매팀장').locator('[data-test="stakeholder-is-key"]')).toHaveText('핵심')
  // what the model called this person was never kept
  expect(JSON.stringify(await stored())).not.toContain('모델이 적은 이름')
  await who('구매팀장').locator('[data-test="stakeholder-edit"]').click()
  await T(p, 'stakeholder-name').fill('윤가람')
  await T(p, 'stakeholder-form').scrollIntoViewIfNeeded()
  await shot(p, 'f-pgo-13-form')
  await T(p, 'stakeholder-save').click()
  await expect(who('구매팀장')).toContainText('윤가람')
  await T(p, 'stakeholder-add').click()
  await T(p, 'stakeholder-role').fill('현장 담당')
  await T(p, 'stakeholder-save').click()
  await expect(T(p, 'stakeholder')).toHaveCount(3)
  await T(p, 'goal-stakeholders').scrollIntoViewIfNeeded()
  await shot(p, 'f-pgo-13-stakeholders')
  await who('현장 담당').locator('[data-test="stakeholder-edit"]').click()
  await T(p, 'stakeholder-remove').click()
  await expect(T(p, 'stakeholder')).toHaveCount(2)
  const m = await open(browser, HR, PHONE)
  await sheet(m)
  await expect(T(m, 'stakeholder')).toHaveCount(2)
  await expect(T(m, 'stakeholder-edit')).toHaveCount(0)
  await expect(T(m, 'stakeholder-add')).toHaveCount(0)
  await noSideScroll(m)
  expect([...p.errors, ...m.errors]).toEqual([])
})

test('F-PGO-14 횟수를 넘으면 언제 다시 할 수 있는지 · 지워진 근거', async ({ browser }) => {
  await weeksOn()
  const used = (kind) => S.q(`insert into pro_project_call_log(tenant_id, user_id, kind, at) select $1, $2, $3, now() - interval '20 minutes' from generate_series(1, 10)`, [TENANT, HY.id, kind])
  const p = await open(browser, HY, DESK)
  await sheet(p)
  await skillsOf(p, '기회')
  await T(p, 'goal-skills-find').click()
  await T(p, 'goal-outside').click()
  await used('outside')
  const before = outLog().length
  await T(p, 'goal-words-send').click()
  await expect(T(p, 'goal-skills-error')).toHaveText('한 시간에 10번까지 할 수 있어요. 40분 뒤에 다시 해 주세요.')
  expect(outLog()).toHaveLength(before)
  await T(p, 'goal-skills-error').scrollIntoViewIfNeeded()
  await shot(p, 'f-pgo-14-limit')
  const other = await project('한도 확인', [])
  await used('interview')
  const q = await open(browser, HY, DESK)
  const g = await panel(q, other)
  await askDraft(q, g)
  await expect(T(q, 'goals-fail')).toContainText('한 시간에 10번까지 할 수 있어요. 40분 뒤에')
  // where it was said is deleted: the confirmed check stands and says so
  await S.q(`delete from pro_messages where thread_id=$1 and content->>'text'=$2`, [PRJ, SAID.who])
  await sheet(p)
  await card(p, '이해관계자', 4)
  await expect(chk(p, '시범 범위(부품 3종)에 동의')).toHaveAttribute('data-state', 'done')
  await expect(chk(p, '시범 범위(부품 3종)에 동의')).toContainText('근거가 지워졌어요')
  await expect(T(p, 'goals-sheet')).not.toContainText('결정은 구매팀장이 하고')
  await shot(p, 'f-pgo-14-gone')
  expect([...p.errors, ...q.errors]).toEqual([])
})

// a project as it was before the tables: its room and the old rows only, its owner in two companies (the backfill cannot tell whose it is)
async function oldProject(title) {
  await S.q('insert into tenants(id) values ($1) on conflict do nothing', [`${TENANT}-2`])
  await S.q('insert into users(id,email,username,tenant_id) values ($1,$2,$3,$4) on conflict do nothing', [HY.id, HY.email, HY.name, `${TENANT}-2`])
  const [{ id }] = await S.q(`insert into pro_threads(user_id,kind,title) values ($1,'project',$2) returning id`, [HY.id, title])
  for (const text of Object.values(SAID)) await S.q(`insert into pro_messages(thread_id,role,kind,content,created_at) values ($1,'user','text',$2,clock_timestamp())`, [id, { text }])
  const change = (text) => ({ kind: 'add', by: 'person', at: ago(3), text, added: {}, removed: {} })
  const items = [{ id: M1, title: '시범 운영 시작', date: D(17), kind: 'due', by: 'person', pinned: true }, { id: M2, title: '넓힐지 정하는 보고', date: D(62), kind: 'due', by: 'assistant' }]
  for (const c of [{ projectNote: { v: 1, intent: '견적 회신을 하루 안에 끝낸다', constraints: [{ text: '단가는 원가 아래로 내리지 않는다', pinned: true }], change: change('원칙에 넣었어요: 단가는 원가 아래로 내리지 않는다') } },
    { projectMilestones: { v: 1, items, change: { ...change('마일스톤에 넣었어요: 시범 운영 시작 외 1개'), added: items, removed: [], changed: [] } } }]) await S.q(`insert into pro_messages(thread_id,role,kind,content) values ($1,'system','note',$2)`, [id, c])
  return id
}
const rowsOf = async (id) => (await S.q('select tenant_id, principles_ready_at is not null as principles, milestones_ready_at is not null as milestones from pro_projects where id=$1', [id]))
for (const [name, size, title] of [['pc', DESK, '예전 견적 프로젝트'], ['phone', PHONE, '예전 견적 프로젝트(휴대폰)']]) {
  test(`F-PGO-15 예전에 만든 프로젝트에서도 바로 목표를 정한다 · 옛 원칙과 마일스톤은 그대로 (${name})`, async ({ browser }) => {
    // (F-PGO-14 used up this person's hour)
    await S.q('delete from pro_project_call_log where tenant_id=$1', [TENANT])
    const id = await oldProject(title)
    const p = await open(browser, HY, size)
    const same = async (when) => {
      const box = T(p, 'pile-box')
      await expect(box.getByText('시범 운영 시작').first(), when).toBeVisible()
      await expect(box.getByText('넓힐지 정하는 보고').first(), when).toBeVisible()
      await expect(p.locator('[data-test="milestone-add-btn"]').first(), when).toBeVisible()
      await expect(p.getByText('회사를 정해야'), when).toHaveCount(0)
    }
    const g = await panel(p, id)
    await same('보기')
    await noSideScroll(p)
    await shot(p, `f-pgo-15-${name}-before`)
    await T(p, 'pile-plan').click()
    await expect(T(p, 'plan-view')).toContainText('단가는 원가 아래로 내리지 않는다')
    await expect(T(p, 'pile-plan-edit')).toHaveText('고치기 · 바뀐 기록')
    expect(await rowsOf(id), '보기만 해서는 아무것도 쓰지 않는다').toEqual([])
    await panel(p, id)
    await askDraft(p, g)
    await expect(T(p, 'first-goal')).toHaveCount(2)
    await expect(T(p, 'first-purpose-text')).toHaveValue('견적 회신을 하루 안에 끝낸다')
    await T(p, 'goals-make').click()
    await expect(T(p, 'recap-goal')).toHaveCount(2)
    await T(p, 'goals-keep').click()
    await expect(T(p, 'goals-interview')).toHaveCount(0)
    await expect(T(p, 'project-board')).toBeVisible()
    expect(await rowsOf(id)).toEqual([{ tenant_id: TENANT, principles: true, milestones: true }])
    await T(p, 'goals-sheet-close').click()
    const g2 = await panel(p, id)
    await expect(g2.locator('[data-test="goals-count"]')).toHaveText('2')
    await expect(g2.locator('[data-test="goals-next"]')).toContainText('시범 운영 시작')
    await same('정한 뒤')
    await noSideScroll(p)
    await shot(p, `f-pgo-15-${name}-after`)
    await T(p, 'pile-plan').click()
    await expect(T(p, 'plan-view')).toContainText('견적 회신을 하루 안에 끝낸다')
    await expect(T(p, 'plan-view')).toContainText('단가는 원가 아래로 내리지 않는다')
    await shot(p, `f-pgo-15-${name}-plan`)
    expect((await stored(id)).goals.map((x) => x.milestone)).toEqual([M1, M2])
    expect(p.errors).toEqual([])
  })
}

for (const [name, view, theme] of [['pc', DESK, 'light'], ['night', DESK, 'dark'], ['phone', PHONE, 'light']]) test(`F-PGO-23 초안을 말로 고쳐 정하고 · 계획을 고치고 · 되돌린다 (${name})`, async ({ browser }) => {
  await S.q('delete from pro_project_call_log where tenant_id=$1', [TENANT])
  const id = await project(`새 시범 ${name}`, Object.values(SAID)), p = await open(browser, HY, view, { theme })
  const pic = (n) => shot(p, `f-pgo-23-${name}-${n}`), press = (x) => (name === 'phone' ? x.tap() : x.click())
  await askDraft(p, await panel(p, id), press)
  for (let i = 0; i < 3; i++) await press(T(p, 'goals-next-q'))
  await press(T(p, 'goals-skip'))
  await expect(T(p, 'project-board')).toBeVisible()
  await pic('1-draft')
  // said while it is still a draft: shown on it, kept nowhere
  const n = calls.say.length
  await T(p, 'board-say-text').fill('시범 운영 시작은 프로덕트를 보여 줄 수 있으면 돼')
  await press(T(p, 'board-say-send'))
  await expect(T(p, 'board-say-note')).toContainText('보여 줄 수 있음')
  expect(calls.say.length).toBe(n + 1)
  await expect(T(p, 'board-changes-open')).toBeVisible()
  expect((await stored(id)).goals).toEqual([])
  await noSideScroll(p)
  await pic('2-said')
  await press(T(p, 'goals-keep'))
  await expect(T(p, 'goals-interview')).toHaveCount(0)
  await expect(T(p, 'project-board')).toBeVisible()
  const board = () => S.api(HY.token, `/threads/${id}/board`), target = async () => { const b = await board(), w = b.wires.find((x) => x.key === 'result'); return Object.values(b.targets).map((t) => t[w.id]) }
  expect((await target())[0]).toBe(2)
  await pic('3-set')
  // the plan, by hand
  await press(T(p, 'board-plan').first())
  await card(p, '일', 1)
  await press(chk(p, '맡은 사람을').locator('[data-test="board-check-edit"]'))
  await T(p, 'board-check-text').fill('맡은 사람과 대신할 사람을 정했어요')
  await press(T(p, 'board-check-done'))
  await expect(chk(p, '대신할 사람')).toHaveCount(1)
  await pic('4-plan')
  await press(T(p, 'board-save'))
  await expect(T(p, 'board-save')).toHaveCount(0)
  const words = async () => JSON.stringify((await board()).wires)
  expect(await words()).toContain('대신할 사람')
  // … and taken back
  await press(T(p, 'goals-history').locator('summary'))
  await press(T(p, 'goals-history-item').first().locator('[data-test="goals-revert"]'))
  await expect.poll(words).not.toContain('대신할 사람')
  await expect(T(p, 'goals-history-item').first()).toContainText('되돌렸어요')
  await T(p, 'goals-history').scrollIntoViewIfNeeded()
  await noSideScroll(p)
  await pic('5-undone')
  expect(p.errors).toEqual([])
})

for (const [name, view, theme] of [['pc', DESK, 'light'], ['phone', PHONE, 'dark']]) test(`F-PGO-24 방에서 말로 고치면 카드로 먼저 보이고, 저장을 눌러야 바뀐다 (${name})`, async ({ browser }) => {
  const id = await project(`방에서 고치기 ${name}`, Object.values(SAID))
  const { wires } = JSON.parse(fs.readFileSync(path.join(REPO, 'skills/project-goals/rules.json'), 'utf8')), k = (w, n) => `${w.key.slice(0, 5)}-${n}`
  const rows = wires.map((w) => ({ id: k(w, 0), key: w.key, title: w.ko, levels: w.levels.ko.map((name, n) => ({ id: k(w, n + 1), name, checks: LEVELS[w.key][n].map((text) => ({ text, state: 'open', by: 'assistant' })) })) }))
  await S.api(HY.token, `/threads/${id}/goals`, { method: 'PUT', body: { baseId: null, doc: { goals: [{ title: '견적 회신을 하루 안에 한다', wire: rows.find((w) => w.key === 'result').id }], wires: rows, targets: {}, stakeholders: [] } } })
  const board = () => S.api(HY.token, `/threads/${id}/board`), level = (b) => b.targets[b.milestones[0].id]?.[b.wires.find((w) => w.key === 'result').id]
  const p = await open(browser, HY, view, { theme })
  await p.goto(`/projects/${id}`)
  const box = p.locator('[data-test="chat-composer"] textarea').last()
  await box.fill('시범 운영 시작은 프로덕트를 보여 줄 수 있으면 돼')
  await box.press('Enter')
  const c = T(p, 'board-card').last()
  await expect(c).toHaveAttribute('data-state', 'pending', { timeout: 60_000 })
  await expect(T(p, 'board-card-lines').last()).toContainText('보여 줄 수 있음')
  expect(level(await board())).not.toBe(2)
  await noSideScroll(p)
  await shot(p, `f-pgo-24-${name}-card`)
  await c.locator('[data-test="board-card-save"]').click()
  await expect(c).toHaveAttribute('data-state', 'saved')
  const b = await board()
  expect(level(b), JSON.stringify([b.targets, b.milestones])).toBe(2)
  await shot(p, `f-pgo-24-${name}-saved`)
  expect(p.errors).toEqual([])
})

// ---- 저장된 것만 바로 보이고, 목표 정하기는 보드부터 (change goals-show-stored) ----
// a project with its talk and nothing kept of it: no goals, no milestones (as one from before they were found by themselves)
async function unread(title, texts = Object.values(SAID)) {
  const id = await project(title, texts)
  await S.q('delete from pro_project_milestones where project_id=$1', [id])
  await S.q('update pro_projects set milestones_ready_at = null, milestones_read_up_to = null where id=$1', [id])
  return id
}
const kept = async (id) => (await S.q('select goals_ready_at, goals_read_up_to, goals_fill_until, milestones_ready_at, (select count(*)::int from pro_project_goal_jobs j where j.project_id = p.id) as jobs, (select count(*)::int from pro_project_changes c where c.project_id = p.id) as changes from pro_projects p where id=$1', [id]))[0]
const NOTHING = { goals_ready_at: null, goals_read_up_to: null, goals_fill_until: null, milestones_ready_at: null, jobs: 0, changes: 0 }
for (const [name, view, theme, lang] of [['pc', DESK, 'light'], ['night', DESK, 'dark'], ['phone', PHONE, 'light'], ['phone-night', PHONE, 'dark'], ['fold', FOLD, 'light'], ['fold-night', FOLD, 'dark'], ['en', DESK, 'light', 'en']]) test(`F-PGO-26 열어도 읽지 않고 저장된 것만 바로 보인다 · 누르면 빈 보드가 뜬다 (${name})`, async ({ browser }) => {
  const id = await unread(lang ? 'Quote pilot' : '견적 자동화 시범'), p = await open(browser, HY, view, { theme, lang }), press = (x) => (view.hasTouch ? x.tap() : x.click())
  if (lang) await S.api(HY.token, '/me/lang', { method: 'PUT', body: { lang } })
  try {
    const before = calls.all, g = await panel(p, id)
    await expect(g.locator('[data-test="goals-empty"]')).toBeVisible()
    await expect(p.locator('[data-test="milestones-empty"]:visible')).toHaveCount(1)
    if (!lang) await expect(g.locator('[data-test="goals-empty"]')).toContainText('아직 정한 목표가 없어요')
    await noSideScroll(p)
    await shot(p, `f-pgo-26-${name}-panel`)
    await press(g.locator('[data-test="goals-start"]'))
    await expect(T(p, 'project-board')).toBeVisible()
    await expect(p.locator('[data-test="project-board"] [data-row]')).toHaveCount(7)
    await expect(T(p, 'goals-wait')).toHaveCount(0)
    await expect(T(p, 'goals-question')).toHaveCount(0)
    await expect(T(p, 'goals-keep')).toBeDisabled()
    await noSideScroll(p)
    await shot(p, `f-pgo-26-${name}-board`)
    // (long enough for a reading begun behind to have asked)
    await p.waitForTimeout(2500)
    await expect(p.getByText('찾고 있어요')).toHaveCount(0)
    expect(calls.all, '여는 것만으로 모델을 부르지 않는다').toBe(before)
    expect(await kept(id), '읽기를 시작하지도 않는다').toEqual(NOTHING)
    if (lang) {
      const left = await T(p, 'goals-interview').evaluate((root) => { const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT), out = []; while (w.nextNode()) if (/[가-힣]/.test(w.currentNode.data)) out.push(w.currentNode.data.trim()); return out })
      expect(left).toEqual([])
    }
    if (theme === 'dark') for (const x of ['goals-not-set', 'goals-fill-note']) expect(await inkOn(p, T(p, x))).toBeGreaterThan(4.5)
    expect(p.errors).toEqual([])
  } finally { if (lang) await S.api(HY.token, '/me/lang', { method: 'PUT', body: { lang: 'ko' } }) }
})

for (const [name, view] of [['pc', DESK], ['phone', PHONE]]) test(`F-PGO-27 빈 보드에 손으로 적어 처음 정한다 · 모델은 부르지 않는다 (${name})`, async ({ browser }) => {
  const id = await project(`손으로 정하는 시범 ${name}`, Object.values(SAID)), p = await open(browser, HY, view), press = (x) => (view.hasTouch ? x.tap() : x.click()), before = calls.all
  await press((await panel(p, id)).locator('[data-test="goals-start"]'))
  await expect(T(p, 'project-board')).toBeVisible()
  await press(T(p, 'recap-goal-add'))
  await T(p, 'goal-form-title').fill('견적 회신을 하루 안에 한다')
  await press(T(p, 'goal-form-save'))
  await expect(T(p, 'recap-goal')).toHaveCount(1)
  await card(p, '일', 1)
  await press(T(p, 'board-check-add'))
  await T(p, 'board-check-text').fill('시범을 맡을 사람을 정했어요')
  await press(T(p, 'board-check-form').locator('button[type="submit"]'))
  await expect(chk(p, '시범을 맡을 사람을')).toHaveCount(1)
  await press(T(p, 'board-level-close'))
  await shot(p, `f-pgo-27-${name}-written`)
  // closed with it unsaved: nothing is kept in the project, and it is all there when the board is opened again
  await press(T(p, 'goals-interview-close'))
  await expect(T(p, 'goals-interview')).toHaveCount(0)
  expect((await stored(id)).goals).toEqual([])
  if (!(await p.locator('[data-test="goals-start"]:visible').count())) await T(p, 'pile').click({ force: true })
  await press(p.locator('[data-test="goals-start"]:visible').first())
  await expect(T(p, 'recap-goal')).toHaveCount(1)
  await card(p, '일', 1)
  await expect(chk(p, '시범을 맡을 사람을')).toHaveCount(1)
  await press(T(p, 'goals-keep'))
  await expect(T(p, 'goals-interview')).toHaveCount(0)
  await expect(T(p, 'project-board')).toBeVisible()
  const s = await stored(id)
  expect(s.goals.map((x) => [x.title, x.by])).toEqual([['견적 회신을 하루 안에 한다', 'person']])
  expect(wire(s, 'work').levels[0].checks.map((c) => [c.text, c.by])).toEqual([['시범을 맡을 사람을 정했어요', 'person']])
  expect(wire(s, 'team').levels.every((l) => l.checks.length === 1), '적지 않은 줄에는 기본 확인할 것').toBe(true)
  expect(calls.all).toBe(before)
  await shot(p, `f-pgo-27-${name}-set`)
  expect(p.errors).toEqual([])
})

test('F-PGO-28 초안 만들기는 보드에서 골라야 시작하고, 적어 둔 것이 함께 간다', async ({ browser }) => {
  await S.q('delete from pro_project_call_log where tenant_id=$1', [TENANT])
  const id = await project('초안을 부탁하는 시범', Object.values(SAID)), p = await open(browser, HY, DESK)
  await (await panel(p, id)).locator('[data-test="goals-start"]').click()
  await expect(T(p, 'project-board')).toBeVisible()
  await T(p, 'recap-goal-add').click()
  await T(p, 'goal-form-title').fill('새 견적 방식을 두 팀에 알린다')
  await T(p, 'goal-form-save').click()
  await card(p, '팀', 1)
  await T(p, 'board-check-add').click()
  await T(p, 'board-check-text').fill('두 팀의 담당을 적었어요')
  await T(p, 'board-check-form').locator('button[type="submit"]').click()
  const before = calls.all
  await T(p, 'goals-make-draft').click()
  // (three messages and nothing else: it begins with the questions, and the goal they wrote answers the one about the goals)
  await expect(T(p, 'goals-question')).toBeVisible()
  expect(calls.all).toBeGreaterThan(before)
  await expect(T(p, 'goals-answer')).toHaveValue('새 견적 방식을 두 팀에 알린다')
  await shot(p, 'f-pgo-28-carried')
  // back on the board: as it was left
  await T(p, 'goals-to-board').click()
  await expect(T(p, 'recap-goal')).toHaveCount(1)
  await card(p, '팀', 1)
  await expect(chk(p, '두 팀의 담당을')).toHaveCount(1)
  await T(p, 'goals-make-draft').click()
  await expect(T(p, 'goals-question')).toBeVisible()
  for (let i = 0; i < 3; i++) await T(p, 'goals-next-q').click()
  await T(p, 'goals-skip').click()
  await expect(T(p, 'project-board')).toBeVisible()
  await card(p, '팀', 1)
  await expect(chk(p, '두 팀의 담당을')).toHaveCount(1)
  await expect(chk(p, '필요한 역할을 적었어요')).toHaveCount(1)
  await shot(p, 'f-pgo-28-draft')
  expect((await stored(id)).goals).toEqual([])
  expect(p.errors).toEqual([])
})

test('F-PGO-29 함께하는 사람에게는 정한 목표가 없다는 말만 보이고, 찾아 둔 초안은 알리지 않는다', async ({ browser }) => {
  fillFinds.add('함께 보는 시범')
  const id = await project('함께 보는 시범', Object.values(SAID)), o = await open(browser, HY, DESK)
  await S.q(`insert into pro_project_members (thread_id, user_id, state, invited_by, tenant_id) values ($1,$2,'accepted',$3,$4)`, [id, HR.id, HY.id, TENANT])
  await turn(o, id, '오늘 회의에서 나온 이야기를 정리해 줘')
  await expect.poll(async () => (await stored(id)).draft?.goals.length || 0, { timeout: 60_000 }).toBe(2)
  const p = await open(browser, HR, DESK), before = calls.all, g = await panel(p, id)
  await expect(g.locator('[data-test="goals-empty"]')).toHaveText('아직 정한 목표가 없어요. 주인이 정하면 여기에 보여요.')
  for (const x of ['goals-draft', 'goals-start']) await expect(g.locator(`[data-test="${x}"]`)).toHaveCount(0)
  expect((await S.api(HR.token, `/threads/${id}/goals`)).draft).toBeUndefined()
  expect(calls.all).toBe(before)
  expect(p.errors).toEqual([])
})
