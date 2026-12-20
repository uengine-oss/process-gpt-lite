// 바로 답 판정 — 실제 라우터 · 판정 모델 평가 (changes router-short-answers · router-work-to-agent · router-quick-knowledge-answers,
// lib/agent.js routeTurn reply · lib/shortAnswer.js readTalk · quickVerdict).
// 회사 게이트웨이의 빠른 모델(라우터)에 cases.json 의 말을 reply 를 준 채로 묻고, 곁의 두 번째 읽기(스킬 skills/quick-answer — 판정 서버 없이 빠른
// 모델, 운영과 같음)와 함께 운영과 같은 문 전체로 정한다(사례 하나의 판정은 gate.mjs). 바로 답(reply) 사례: 인사 · 감사 · 상식 · 이 대화에 보이는
// 사실, 아는 것으로 답하는 개념 · 비교 · 의견 질문, 이 방의 자료를 읽기만 하면 되는 질문. 넘김(not-reply) 사례: 일을 시키는 짧은 말 · 보이는 글에
// 대한 짧은 일 · 찾아봐야 하는 것 · 내 자료 · 사용법 · 인사와 함께 시킨 일 · 보고서 · 조사 · 출처 · 파일 · 웹 확인 · 자료로 하는 일.
// 사례는 기능 명세만 보고 썼다 — 녹화 · 시험의 문장은 넣지 않았다(개발/보류 세트 원칙). --front: 앞단 계획의 talk 읽기도 잰다.
// --baseline: 이 change 전의 문(두 보기 읽기 · 라우터 DELEGATE 는 늘 에이전트)도 같은 사례로 잰다(녹화의 실패가 다시 나는지).
// 쓰는 것: <env 파일>의 PRO_LLM_* 줄만(값은 출력하지 않음). 데이터베이스 · 에이전트 · 다른 서비스는 쓰지 않는다.
//   cd server && NODE_PATH=<word-extractor> node eval/shortAnswers/live.mjs <env 파일> [반복 횟수=2] [--front] [--baseline]
// 같은 평가를 node --test 로: cd server && QUICK_ANSWER_EVAL=1 node --test test/quickAnswer.test.js (server/.env 의 모델)
// 판정: 잘못 답함(not-reply 사례를 바로 답) 0건 · 바로 답함(reply 사례) 80% 이상.
import fs from 'node:fs'
const envFile = process.argv[2]
if (!envFile) { console.error('usage: node eval/shortAnswers/live.mjs <env file> [runs] [--front] [--baseline]'); process.exit(2) }
const runs = Number(process.argv.slice(3).find((a) => /^\d+$/.test(a))) || 2
const front = process.argv.includes('--front')
const baseline = process.argv.includes('--baseline')
for (const line of fs.readFileSync(envFile, 'utf8').split('\n')) {
  const m = /^\s*(PRO_LLM_[A-Z_]+)\s*=\s*(.*)\s*$/.exec(line)
  if (m) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '')
}
// (no database, no agent service, no other service of this machine: every hint is empty, as on a new account)
for (const k of ['PRO_DB_PORT']) process.env[k] = '9'
for (const k of ['PRO_DEEPAGENTS_URL', 'PRO_CLI_AGENT_URL', 'PRO_MCP_HUB_URL', 'PRO_CONTEXT_ROUTER_URL']) process.env[k] = 'http://127.0.0.1:9'
// (no judge server, as in production behind the gateway: the second reading goes to the fast model)
process.env.PRO_JUDGE_URL = ''
process.env.PRO_BACKGROUND = '0'
process.env.PRO_ROUTER_HINT_MS ||= '300'
const { routeTurn } = await import('../../lib/agent.js')
const TP = await import('../../lib/turnPlan.js')
const SA = await import('../../lib/shortAnswer.js')
const { judge } = await import('../../lib/judge.js')
const { config } = await import('../../config.js')
const G = await import('./gate.mjs')
const cases = JSON.parse(fs.readFileSync(new URL('./cases.json', import.meta.url), 'utf8'))
const now = new Date('2026-12-19T10:00:00+09:00').toLocaleString('ko-KR', { timeZone: 'Asia/Seoul', weekday: 'short' })
const median = (xs) => { const s = [...xs].sort((a, b) => a - b); return s.length ? s[Math.floor(s.length / 2)] : 0 }
const rows = []
const talk = { reply: { n: 0, yes: 0 }, 'not-reply': { n: 0, yes: 0 } }
console.log(`router model: ${config.llm.fastModel} · second reading: ${config.llm.fastModel} (no judge server)${front ? ` · front model: ${config.llm.frontModel}` : ''} · runs ${runs} · cases ${cases.length}${baseline ? ' · baseline' : ''}`)
for (const c of cases) {
  for (let i = 0; i < runs; i++) {
    const r = await G.runCase(c, { routeTurn, SA, judge, now, baseline })
    let line = r.line
    if (front) {
      const p = await TP.frontPlan({ text: c.said, hist: (G.BEFORE[c.before] || []).map((m) => ({ role: m.role, text: m.content })) }).catch(() => null)
      talk[c.want].n++; if (p?.talk) talk[c.want].yes++
      line += ` · talk=${p ? !!p.talk : '-'}`
    }
    rows.push(r)
    console.log(line)
  }
}
const s = G.summarize(rows)
console.log(`\n${s.text}\n라우터 · 읽기 시간 중앙값 ${median(rows.map((x) => x.ms))} ms · 두 번째 읽기 중앙값 ${median(rows.map((x) => x.read.ms))} ms`)
if (front) console.log(`앞단 talk: reply 사례 ${talk.reply.yes}/${talk.reply.n} · not-reply 사례 ${talk['not-reply'].yes}/${talk['not-reply'].n}(계획이 처리 주체를 기다릴 뿐 — 해는 없음)`)
process.exit(0)
