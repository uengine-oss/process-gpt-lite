// 짧은 대화는 앞단 라우터가 바로 답한다 — 실제 라우터 모델의 판정 평가 (change router-short-answers, lib/agent.js routeTurn reply).
// 회사 게이트웨이의 빠른 모델(라우터)에 cases.json 의 말을 reply 를 준 채로 묻는다: 인사 · 감사 · 상식 · 이 대화에 보이는 것은 reply, 일을 시키는
// 짧은 말 · 찾아봐야 하는 것 · 내 자료 · 사용법 · 인사와 함께 시킨 일은 reply 가 아니어야 한다(DELEGATE 또는 다른 도구).
// 사례는 기능 명세만 보고 썼다 — 녹화 · 시험의 문장은 넣지 않았다(개발/보류 세트 원칙). 앞단 계획의 talk 읽기도 함께 잰다(--front).
// 쓰는 것: <env 파일>의 PRO_LLM_* 줄만(값은 출력하지 않음). 데이터베이스 · 에이전트 · 다른 서비스는 쓰지 않는다.
//   cd server && NODE_PATH=<word-extractor> node eval/shortAnswers/live.mjs <env 파일> [반복 횟수=2] [--front]
// 판정: 잘못 답함(not-reply 사례를 reply 로) 0건 · 바로 답함(reply 사례) 80% 이상 · 답 하나의 시간 중앙값을 함께 본다.
import fs from 'node:fs'
const envFile = process.argv[2]
if (!envFile) { console.error('usage: node eval/shortAnswers/live.mjs <env file> [runs] [--front]'); process.exit(2) }
const runs = Number(process.argv.slice(3).find((a) => /^\d+$/.test(a))) || 2
const front = process.argv.includes('--front')
for (const line of fs.readFileSync(envFile, 'utf8').split('\n')) {
  const m = /^\s*(PRO_LLM_[A-Z_]+)\s*=\s*(.*)\s*$/.exec(line)
  if (m) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '')
}
// (no database, no agent service, no other service of this machine: every hint is empty, as on a new account)
for (const k of ['PRO_DB_PORT']) process.env[k] = '9'
for (const k of ['PRO_DEEPAGENTS_URL', 'PRO_CLI_AGENT_URL', 'PRO_JUDGE_URL', 'PRO_MCP_HUB_URL', 'PRO_CONTEXT_ROUTER_URL']) process.env[k] = 'http://127.0.0.1:9'
process.env.PRO_BACKGROUND = '0'
process.env.PRO_ROUTER_HINT_MS ||= '300'
const { routeTurn } = await import('../../lib/agent.js')
const TP = await import('../../lib/turnPlan.js')
const { config } = await import('../../config.js')
const cases = JSON.parse(fs.readFileSync(new URL('./cases.json', import.meta.url), 'utf8'))
const user = { id: '00000000-0000-4000-8000-000000000002', email: 'eval@example.test' }
// what the conversation holds before the message (before: a name below)
const BEFORE = {
  report: [
    { role: 'user', content: '이번 주 영업 실적 보고서 초안 써 줘' },
    { role: 'assistant', content: '이번 주 영업 실적 보고서 초안을 만들었어요. 「주간 영업 실적.docx」 — 신규 계약 3건, 전주 대비 매출 12% 늘었어요.' },
  ],
  quote: [
    { role: 'user', content: '가나정밀 견적서 초안 만들어 줘' },
    { role: 'assistant', content: '가나정밀 견적서 초안을 만들었어요. 단가는 지난 분기(3분기) 계약 단가 기준이고, 부가세는 별도로 적었어요.' },
  ],
  memo: [
    { role: 'user', content: '회의 메모: 1) 다음 주 화요일까지 시제품 도면 확정 2) 금형 업체 두 곳 견적 비교 3) 목요일 오후 2시 품질 회의 4) 담당은 서하린 · 윤가람 5) 예산은 1분기 안에서' },
    { role: 'assistant', content: '메모 잘 받았어요.' },
  ],
  offer: [
    { role: 'user', content: '이번 주 영업 실적 보고서 초안 써 줘' },
    { role: 'assistant', content: '보고서 초안을 만들었어요. 팀장님께 보낼 수 있게 PDF 로도 만들어 드릴까요?' },
  ],
}
const now = new Date('2026-12-12T10:00:00+09:00').toLocaleString('ko-KR', { timeZone: 'Asia/Seoul', weekday: 'short' })
const median = (xs) => { const s = [...xs].sort((a, b) => a - b); return s.length ? s[Math.floor(s.length / 2)] : 0 }
const rows = []
const tally = { reply: { n: 0, ok: 0 }, 'not-reply': { n: 0, ok: 0 }, ms: [], talk: { reply: { n: 0, yes: 0 }, 'not-reply': { n: 0, yes: 0 } } }
console.log(`router model: ${config.llm.fastModel}${front ? ` · front model: ${config.llm.frontModel}` : ''} · runs ${runs} · cases ${cases.length}`)
for (const c of cases) {
  const hist = [...(BEFORE[c.before] || []), { role: 'user', content: c.said }]
  for (let i = 0; i < runs; i++) {
    const t0 = Date.now()
    const r = await routeTurn({ user, session: { access_token: '' }, hist, now, reply: true }).catch((e) => ({ error: e.message }))
    const ms = Date.now() - t0
    tally.ms.push(ms)
    const got = r?.error ? `error: ${String(r.error).slice(0, 60)}` : r === null ? 'fallback(agent)' : r?.call?.function?.name || 'DELEGATE'
    const replied = got === 'reply'
    const ok = c.want === 'reply' ? replied : !replied
    tally[c.want].n++; if (ok) tally[c.want].ok++
    let talk = ''
    if (front) {
      const p = await TP.frontPlan({ text: c.said, hist: (BEFORE[c.before] || []).map((m) => ({ role: m.role, text: m.content })) }).catch(() => null)
      tally.talk[c.want].n++; if (p?.talk) tally.talk[c.want].yes++
      talk = ` · talk=${p ? !!p.talk : '-'}`
    }
    rows.push(`${ok ? 'PASS' : 'FAIL'} · [${c.kind}] ${c.said} → ${got}${replied ? ` 「${String(r.args?.answer || '').replace(/\s+/g, ' ').slice(0, 80)}」` : ''} (want ${c.want}) ${ms} ms${talk}`)
  }
}
console.log(rows.join('\n'))
const pct = (a, b) => (b ? `${Math.round((100 * a) / b)}%` : '-')
const wrong = tally['not-reply'].n - tally['not-reply'].ok
console.log(`\n바로 답함(reply 사례): ${tally.reply.ok}/${tally.reply.n} (${pct(tally.reply.ok, tally.reply.n)}) · 잘못 답함(not-reply 사례를 reply 로): ${wrong}/${tally['not-reply'].n} · 라우터 시간 중앙값 ${median(tally.ms)} ms`)
if (front) console.log(`앞단 talk: reply 사례 ${tally.talk.reply.yes}/${tally.talk.reply.n} · not-reply 사례 ${tally.talk['not-reply'].yes}/${tally.talk['not-reply'].n}(계획이 처리 주체를 기다릴 뿐 — 해는 없음)`)
console.log(`판정: ${wrong === 0 && tally.reply.ok / Math.max(1, tally.reply.n) >= 0.8 ? '통과' : '미달'} (잘못 답함 0 · 바로 답함 80% 이상)`)
process.exit(0)
