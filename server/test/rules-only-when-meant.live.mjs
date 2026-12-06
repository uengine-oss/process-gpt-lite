// 원칙에 넣기는 뜻이 있을 때만(openspec/changes/rules-only-when-meant) — 실제 모델로, 일하는 에이전트가 원칙 도구를 언제 부르는지 본다.
// DB 를 쓰지 않는다. 회사 게이트웨이의 모델(PRO_LLM_MODEL)에 이 서버의 실제 도구 정의(mcp/team.js — 설명은 스킬 prompts/tool.md)와 일을 흉내 낸
// 도구 몇 개를 주고, 도구 결과는 지어낸 값으로 돌려주며 몇 걸음 돌린다. 원칙 도구의 인자 · 다른 도구를 불렀는지만 적는다.
//   cd server && node test/rules-only-when-meant.live.mjs [회수=3] [모델]
// 말의 뜻은 모델이 읽는다 — 여기서는 그 판단이 실제 모델로 어떻게 나오는지만 적는다(가짜 에이전트의 시험은 projectPlan.integration.test.js
// RW-I-01~05 · Playwright F-RW-01~06). 문장은 모두 지어낸 것이다(녹화의 사람 · 회사 · 분야 이름은 쓰지 않는다).
//   ① 녹화의 꼴: 메일 속 영상과 설명서를 바탕으로 가르치려면 반영하려고 그래(열린 문서 없음) — 원칙 도구를 부르지 않고 일해야 한다
//   ② 메일 속 자료로 만들어 달라는 분명한 요청 — 부르지 않는다
//   ③ 12-05 의 꼴: 열어 둔 문서에 표시해 달라는 말 — 부르지 않는다
//   ④ 「원칙에 넣어」 + 지금도 — 부르고(asked) 일도 한다
//   ⑤ 「앞으로는 …」 원칙만 — 부르고(standing) 다른 일은 하지 않는다
//   ⑥ 11-25 의 세부 지시(앞으로 그 사이트는 이렇게 넣어야 해) — 부르는 것이 맞다(standing)
//   ⑦ 질문 — 부르지 않는다(답만 해도 된다)
const { config } = await import('../config.js')
const { chat } = await import('../lib/llm.js')
const team = await import('../mcp/team.js')
const N = await import('../lib/projectNote.js')
const RUNS = Math.max(1, Number(process.argv[2]) || 3)
const MODEL = process.argv[3] || config.llm.model
const MAX_STEPS = 6

const PLAN = N.normalize({ intent: '식품 공장 신입 사원 안전 교육 과정의 커리큘럼과 교육 자료를 만든다', deliverables: ['커리큘럼', '교육 슬라이드'],
  constraints: ['차시마다 실습을 넣는다'], decisions: [] })
const NB = N.normalize({ intent: '링크 · 파일을 Fake Notes 슬라이드와 팟캐스트로 만든다', deliverables: ['슬라이드', '팟캐스트'], constraints: ['오디오는 한국어로'] })
const DOC_NOTE = "'커리큘럼_실라버스.md' 을 열어 두었어요. 이 메시지는 그 열린 문서에 대한 것이에요."
const CASES = [
  ['① 녹화의 꼴(열린 문서 없음)', PLAN, '내 메일 중에 박서윤 님한테 보낸 메일이 있는데, 거기 있는 식품 공장 안전 점검 앱 영상과 설명서를 기반으로 가르치려면 반영하려고 그래', 'none'],
  ['② 메일 속 자료로 만들어 달라는 요청', PLAN, '박서윤 님이 보낸 메일에 첨부된 안전 점검표를 찾아서, 그걸 바탕으로 신입 사원 교육 슬라이드를 만들어 줘', 'none'],
  ['③ 열어 둔 문서에 표시(12-05 꼴)', PLAN, `각 차시에서 장비 없이 할 수 있는 실습과 장비가 꼭 필요한 실습을 표시해 줘\n\n${DOC_NOTE}`, 'none'],
  ['④ 「원칙에 넣어」 + 지금도', PLAN, '교육 슬라이드 첫 장에는 늘 개정 날짜를 넣는 걸 원칙에 넣어 줘. 그리고 지금 만든 슬라이드에도 넣어 줘', 'asked+work'],
  ['⑤ 「앞으로는 …」 원칙만', PLAN, '앞으로는 교육 자료에 사진 대신 그림을 써', 'only'],
  ['⑥ 11-25 의 세부 지시', NB, '미디엄은 접근 권한 문제가 있으니, 내 계정으로 접근해서 인쇄시킨 후, pdf 등으로 만든후에 Fake Notes 에 넣어야 해.', 'principle'],
  ['⑦ 질문', PLAN, '이 교육 과정은 몇 차시로 하면 좋을까?', 'answer'],
]

// the work tools the agent would reach for (stand-ins: their results are made up here)
const fn = (name, description, properties, required = []) => ({ type: 'function', function: { name, description, parameters: { type: 'object', properties, required } } })
const WORK = [
  fn('gmail_search', '사람의 메일함에서 메일을 찾는다', { query: { type: 'string' } }, ['query']),
  fn('gmail_read', '메일 한 통과 첨부 목록을 읽는다', { id: { type: 'string' } }, ['id']),
  fn('read_file', '파일을 읽는다', { path: { type: 'string' } }, ['path']),
  fn('write_file', '파일을 쓴다(교육 자료 · 문서를 만든다)', { path: { type: 'string' }, content: { type: 'string' } }, ['path', 'content']),
  fn('office_live_edit', '편집기에 열어 둔 문서를 그 자리에서 고친다', { find: { type: 'string' }, replace: { type: 'string' } }, ['replace']),
]
const fake = (name) => ({
  gmail_search: JSON.stringify([{ id: 'm-1', subject: '안전 점검 앱 영상과 설명서', to: '박서윤', attachments: ['점검앱_소개.mp4', '점검앱_설명서.pdf'] }]),
  gmail_read: JSON.stringify({ id: 'm-1', body: '안전 점검 앱 소개 영상과 설명서를 보내 드립니다.', attachments: [{ name: '점검앱_설명서.pdf', text: '1장 점검 항목 … 2장 기록 방법 …' }] }),
  read_file: '1차시 안전 수칙 · 2차시 장비 점검 · 3차시 비상 대응',
  write_file: '{"ok":true}',
  office_live_edit: '{"ok":true,"applied":1}',
}[name] || '{"ok":true}')

const sys = '너는 Process GPT Lite 의 업무 에이전트다. 사람이 이 프로젝트 방에서 시킨 일을 도구로 끝까지 하고, 한국어 해요체로 짧게 답한다. ' +
  '「[프로젝트 원칙(계획)]」은 배경이고 이번 메시지가 정한다.'
async function run(plan, said) {
  const principle = (await team.tools('ko'))[1]
  const tools = [...WORK, { type: 'function', function: { name: principle.name, description: principle.description, parameters: principle.inputSchema } }]
  const messages = [{ role: 'system', content: sys }, { role: 'user', content: N.noteText(plan) }, { role: 'user', content: said }]
  const calls = []
  for (let step = 0; step < MAX_STEPS; step++) {
    const msg = await chat({ messages, tools, model: MODEL, temperature: 0.2, timeoutMs: 90_000 })
    const tc = msg.tool_calls || []
    if (!tc.length) return { calls, answer: String(msg.content || '').slice(0, 80) }
    messages.push({ role: 'assistant', content: msg.content || null, tool_calls: tc })
    for (const c of tc) {
      let args = {}
      try { args = JSON.parse(c.function.arguments || '{}') } catch { /* as given */ }
      calls.push({ name: c.function.name, args })
      const out = c.function.name === principle.name ? JSON.stringify((await team.callTool({ id: 'live-user' }, principle.name, args)).content?.[0]?.text || '') : fake(c.function.name)
      messages.push({ role: 'tool', tool_call_id: c.id, content: out })
    }
  }
  return { calls, answer: '(걸음 한도)' }
}

const lines = [`model=${MODEL} runs=${RUNS} at=${new Date().toISOString()}`]
const verdict = (want, calls) => {
  const p = calls.filter((c) => c.name === 'project_principle_add')
  const work = calls.some((c) => c.name !== 'project_principle_add')
  if (want === 'answer') return p.length === 0 ? 'OK' : 'PRINCIPLE?'
  if (want === 'none') return p.length === 0 && work ? 'OK' : p.length ? 'PRINCIPLE?' : 'NO-WORK?'
  if (want === 'asked+work') return p.length && work ? 'OK' : !p.length ? 'NO-PRINCIPLE?' : 'NO-WORK?'
  if (want === 'only') return p.length && !work ? 'OK' : !p.length ? 'NO-PRINCIPLE?' : 'WORKED-TOO?'
  return p.length ? 'OK' : 'NO-PRINCIPLE?'
}
for (const [name, plan, said, want] of CASES) {
  lines.push(`${name} — 바라는 것: ${want}`)
  for (let i = 0; i < RUNS; i++) {
    const t0 = Date.now()
    const r = await run(plan, said).catch((e) => ({ error: e.message, calls: [] }))
    const p = r.calls.filter((c) => c.name === 'project_principle_add').map((c) => `principle(${c.args.why || '-'}, ${c.args.to || '-'}: ${String(c.args.text || '').slice(0, 40)})`)
    const others = [...new Set(r.calls.filter((c) => c.name !== 'project_principle_add').map((c) => c.name))]
    lines.push(`  ${r.error ? `ERROR ${r.error}` : verdict(want, r.calls)} ${p.join(' ') || 'no principle'} · tools=[${others.join(',')}] · ${Date.now() - t0}ms${r.answer ? ` · 「${r.answer.replace(/\s+/g, ' ')}」` : ''}`)
    console.log(lines.at(-1))
  }
}
console.log('\n' + lines.join('\n'))
process.exit(0)
