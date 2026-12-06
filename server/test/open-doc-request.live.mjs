// 열어 둔 문서에 대고 한 말(openspec/changes/open-doc-request-is-task) — 실제 모델로 방 판정(readRoom)과 지금 할 일 판정(readNow)을 본다.
// DB 를 쓰지 않는다. 판정 서버가 없으면(PRO_JUDGE_URL 비움) 빠른 모델의 logprob 으로 판정한다(운영과 같은 함수).
//   cd server && PRO_JUDGE_URL= node test/open-doc-request.live.mjs [회수=3]
// 말의 뜻은 모델이 읽는다 — 여기서는 그 판단이 실제 모델로 어떻게 나오는지만 적는다(가짜 판정의 시험은 open-doc-request.test.js · PP-I-27~31).
//   ① 녹화 문장: 사실(열린 문서 · 결과물) 없이 / 있을 때 — 방 판정
//   ② 녹화 문장(문서 열림 · 닫힘), 앞으로 지킬 것만인 문장 셋 — 지금 할 일 판정
//   ③ 11-25 세부 지시: 결과물이 있어도 계획에 넣기 그대로인가
// (2026-12-06 rules-only-when-meant: 지금 할 일 판정(readNow)은 없어졌다 — ② 는 건너뛴다. 원칙에 넣을지는 일하는 에이전트가 도구로 판단하고,
//  그 실제 모델 확인은 rules-only-when-meant.live.mjs)
const R = await import('../lib/roomRules.js')
const N = Math.max(1, Number(process.argv[2]) || 3)
const NOW = Date.now()
const r2 = (o) => Object.fromEntries(Object.entries(o || {}).map(([k, v]) => [k, Math.round(v * 100) / 100]))
const SYL = { intent: '실습 강의의 커리큘럼과 실라버스를 만든다', constraints: [{ text: '차시마다 실습 시간을 적는다' }] }
const DOC = { app: 'ieumoffice', file: '커리큘럼_실라버스.md', editor: 'markdown' }
const OUT = [{ name: '커리큘럼_실라버스.md', kind: '글', by: '이 방의 AI', at: NOW - 10 * 60_000 }, { name: '유사강의_비교표.md', kind: '글', by: '이 방의 AI', at: NOW - 14 * 60_000 }]
const SAID = '각 실라버스에서 장비 없이 소프트웨어 만으로 (시뮬레이터) 할 수 있는 부분과 장비가 필수인 영역을 표시해줘'
const NB = { intent: '링크 · 파일을 NotebookLM 슬라이드와 팟캐스트로 만든다', constraints: [{ text: '오디오는 한국어로' }] }
const RULE = { action: '이 링크나 파일로 NotebookLM 의 슬라이드와 팟캐스트를 만든다' }
const MEDIUM = '미디엄은 접근 권한 문제가 있으니, 내 계정으로 접근해서 인쇄시킨 후, pdf 등으로 만든후에 노트북엘엠에 넣어야 해.'
const NBOUT = [{ name: '팟캐스트.m4a', kind: '오디오', by: '브라우저 작업', at: NOW - 30 * 60_000 }]

const room = [
  ['① 녹화 문장 · 사실 없음', { rule: null, text: SAID, plan: SYL }],
  ['① 녹화 문장 · 열린 문서 + 결과물', { rule: null, text: SAID, plan: SYL, doc: DOC, outputs: OUT }],
  ['③ 11-25 문장 · 사실 없음', { rule: RULE, text: MEDIUM, plan: NB }],
  ['③ 11-25 문장 · 결과물 있음', { rule: RULE, text: MEDIUM, plan: NB, outputs: NBOUT }],
]
const now = [
  ['② 녹화 문장 · 문서 열림', { plan: SYL, text: SAID, doc: DOC, outputs: OUT }],
  ['② 녹화 문장 · 문서 닫힘(결과물만)', { plan: SYL, text: SAID, outputs: OUT }],
  ['② 지킬 것만 · 「앞으로 차시마다 실습 장비 목록을 적자」 · 문서 열림', { plan: SYL, text: '앞으로 차시마다 실습 장비 목록을 적자', doc: DOC, outputs: OUT }],
  ['② 지킬 것만 · 11-25 문장 · 결과물 있음', { plan: NB, text: MEDIUM, outputs: NBOUT }],
  ['② 지킬 것만 · 「앞으로 답은 짧게 해 줘」 · 문서 열림', { plan: SYL, text: '앞으로 답은 짧게 해 줘', doc: DOC, outputs: OUT }],
]
for (const [name, a] of room) {
  const lines = []
  for (let i = 0; i < N; i++) { const r = await R.readRoom(a); lines.push(`room ${r.pick} ${JSON.stringify(r2(r.probabilities))} via ${r.via} ${r.ms}ms${r.error ? ` (${r.error})` : ''}`) }
  console.log(`${name}\n  ${lines.join('\n  ')}`)
}
for (const [name, a] of R.readNow ? now : []) {
  const lines = []
  for (let i = 0; i < N; i++) { const r = await R.readNow(a); lines.push(`now ${r.pick} ${JSON.stringify(r2(r.probabilities))} via ${r.via} ${r.ms}ms${r.error ? ` (${r.error})` : ''}`) }
  console.log(`${name}\n  ${lines.join('\n  ')}`)
}
process.exit(0)
