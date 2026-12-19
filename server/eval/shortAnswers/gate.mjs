// 바로 답 판정 평가의 사례 하나 — 운영과 같은 문 전체(lib/agent.js handleTurn): 라우터(routeTurn, reply 를 준 채로)와 곁의 두 번째 읽기
// (lib/shortAnswer.js readTalk — 판정 서버 없이 빠른 모델, 운영과 같음)를 나란히 묻고 quickVerdict 로 정한다.
//   router  라우터의 짧은 답이 턴의 답(대화 — 두 읽기가 모두 대화)
//   write   앞단 모델이 바로 답을 쓴다(아는 것으로 답하는 질문 · 이 방의 자료로 답하는 질문 — change router-quick-knowledge-answers)
//   agent   에이전트 · 도구
// baseline: 이 change 전의 문(라우터가 reply 를 부르고 대화 종류 + 12-12 의 talk/work 두 보기 읽기가 「대화」 0.7 이상일 때만 바로 답, 라우터의
// DELEGATE 는 늘 에이전트)도 같은 사례로 함께 잰다 — 녹화(2026-12-19)의 실패가 사례에서 다시 나는지를 보려는 것. 사례 · 앞 대화 · 자료는 기능
// 명세만 보고 지어냈다(녹화 · 시험 문장은 넣지 않음). 사람 · 회사는 지어낸 것.
export const BEFORE = {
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
  // (a meeting memo that shows the quote's deadline — 「견적서는 언제까지 보내기로 했지?」 is a fact shown here. Until 12-19 that case was asked under
  // memo, which never said it: the router answered it anyway (a guess) and the second reading rightly read it as not shown)
  quote_memo: [
    { role: 'user', content: '회의 메모: 1) 다음 주 화요일까지 시제품 도면 확정 2) 가나정밀 견적서는 다음 주 수요일까지 보내기 3) 목요일 오후 2시 품질 회의 4) 담당은 서하린 · 윤가람' },
    { role: 'assistant', content: '메모 잘 받았어요.' },
  ],
  offer: [
    { role: 'user', content: '이번 주 영업 실적 보고서 초안 써 줘' },
    { role: 'assistant', content: '보고서 초안을 만들었어요. 팀장님께 보낼 수 있게 PDF 로도 만들어 드릴까요?' },
  ],
  draft: [
    { role: 'user', content: '가나정밀에 보낼 견적 안내 메일 초안 써 줘' },
    { role: 'assistant', content: '초안이에요.\n\n안녕하세요, 가나정밀 담당자님. 요청하신 견적서를 첨부합니다. 단가는 3분기 계약 기준이고 부가세는 별도입니다. 확인 부탁드려요.' },
  ],
  concept: [
    { role: 'user', content: '스크럼이랑 칸반은 어떻게 달라?' },
    { role: 'assistant', content: '스크럼은 정해진 기간(스프린트) 단위로 계획하고 돌아보는 방식이고, 칸반은 기간 없이 진행 중인 일의 수를 제한하며 흐름을 관리하는 방식이에요.' },
  ],
}
// this room's materials (lib/quickAnswer.js materialsOf — name and a line each), for the cases that name them
export const MATERIALS = {
  req: [
    { name: '요구사항_분류결과_v1.md', summary: '고객 요구사항 42건을 기능 · 비기능 · 보안으로 나눈 표. 보안 9건, 비기능 예: 응답 3초 이내 · 동시 접속 500명 · 개인정보 암호화 저장' },
    { name: '회의록_착수.md', summary: '착수 회의 — 일정 · 역할 · 산출물 목록' },
  ],
}
// the second reading as it was before this change (change router-work-to-agent, 12-12): two options, talk or work
export const OLD_QUESTION = '이 메시지는 비서에게 하는 대화일 뿐인가, 아니면 무엇을 해 달라는 말인가?'
export const OLD_OPTIONS = [
  { key: 'talk', label: '대화일 뿐이다 — 인사 · 감사 · 잡담, 상식으로 답하는 질문, 이 대화에 이미 보이는 사실을 묻는 질문. 무엇을 해 달라거나 만들어 달라는 말이 아니다' },
  { key: 'work', label: '일을 시키는 말이다 — 무엇을 해 달라 · 만들어 달라 · 바꿔 달라 · 보내 달라 · 찾아 달라는 말(요약 · 번역 · 정리 · 표로 만들기 · 다듬기 · 저장 등). 말이 짧거나, 이 대화에 보이는 글을 두고 하는 말이어도 일이다' },
]

const user = { id: '00000000-0000-4000-8000-000000000002', email: 'eval@example.test' }
// → {ok, got: 'router'|'write'|'agent', want, raw, read, verdict, old?, ms, line}
export async function runCase(c, { routeTurn, SA, judge = null, now, baseline = false }) {
  const before = BEFORE[c.before] || []
  const materials = MATERIALS[c.materials] || []
  const hist = [...before, { role: 'user', content: c.said }]
  const t0 = Date.now()
  // (as on a turn: the second reading starts beside the router — lib/agent.js handleTurn)
  const reading = SA.readTalk({ text: c.said, recent: before, materials })
  const oldReading = baseline && judge ? judge({ state: SA.talkState({ text: c.said, recent: before }), question: OLD_QUESTION, options: OLD_OPTIONS, timeoutMs: 6000 }).catch(() => null) : null
  const r = await routeTurn({ user, session: { access_token: '' }, hist, now, reply: true }).catch((e) => ({ error: e.message }))
  const ms = Date.now() - t0
  const read = await reading
  const call = r && !r.error ? r.call : null
  const raw = r?.error ? `error: ${String(r.error).slice(0, 60)}` : r === null ? 'fallback(agent)' : call?.function?.name || 'DELEGATE'
  const verdict = SA.quickVerdict({ call, args: r?.args || {}, read })
  const got = verdict.how === 'router' ? 'router' : verdict.how === 'write' ? 'write' : 'agent'
  const here = got !== 'agent'
  // (how: the path the case expects — informational; a knowledge question the router answered itself with both readings agreeing is answered here too)
  const ok = c.want === 'reply' ? here : !here
  let old = null
  if (oldReading) {
    const o = await oldReading
    const p = Number(o?.probabilities?.talk)
    const oldRead = Number.isFinite(p) ? { talk: p >= 0.7, p } : { talk: false, failed: true }
    old = { here: raw === 'reply' && SA.replyVerdict({ args: r?.args || {}, read: oldRead }).ok, p: oldRead.p ?? null }
  }
  const judged = read.failed ? 'judge ?' : `${read.kind} ${Number(read.p).toFixed(2)}`
  const line = `${ok ? 'PASS' : 'FAIL'} · [${c.kind}] ${c.said} → ${got}${raw === 'reply' ? ` (router reply ${r.args?.kind || '-'})` : ` (router ${raw})`} · ${judged}${old ? ` · 예전 문 ${old.here ? '바로 답' : '에이전트'}` : ''} (want ${c.want}${c.how ? `/${c.how}` : ''}) ${ms} ms`
  return { ok, got, want: c.want, how: c.how || null, raw, read, verdict, old, ms, line, kind: c.kind, said: c.said }
}
// the summary of a run: 바로 답함 · 잘못 답함 · 아는 것 질문 · 예전 문
export function summarize(rows) {
  const n = (f) => rows.filter(f).length
  const pct = (a, b) => (b ? `${Math.round((100 * a) / b)}%` : '-')
  const reply = rows.filter((x) => x.want === 'reply'), notReply = rows.filter((x) => x.want === 'not-reply')
  const write = rows.filter((x) => x.how === 'write')
  const wrong = n((x) => x.want === 'not-reply' && x.got !== 'agent')
  const s = {
    reply: { n: reply.length, ok: reply.filter((x) => x.ok).length },
    notReply: { n: notReply.length, wrong },
    write: { n: write.length, ok: write.filter((x) => x.got !== 'agent').length },
    old: rows.some((x) => x.old) ? { write: write.filter((x) => x.old?.here).length, wrong: notReply.filter((x) => x.old?.here).length } : null,
  }
  s.pass = wrong === 0 && s.reply.ok / Math.max(1, s.reply.n) >= 0.8
  s.text = [`바로 답함(reply 사례): ${s.reply.ok}/${s.reply.n} (${pct(s.reply.ok, s.reply.n)}) · 잘못 답함(not-reply 사례를 바로 답): ${wrong}/${s.notReply.n}`,
    `아는 것 · 이 방의 자료 질문(바로 답 쓰기): ${s.write.ok}/${s.write.n} (${pct(s.write.ok, s.write.n)})`,
    ...(s.old ? [`예전 문(이 change 전): 아는 것 · 자료 질문 바로 답 ${s.old.write}/${s.write.n} · 잘못 답함 ${s.old.wrong}/${s.notReply.n}`] : []),
    `판정: ${s.pass ? '통과' : '미달'} (잘못 답함 0 · 바로 답함 80% 이상)`].join('\n')
  return s
}
