// 길 안내 — 장소 판단을 실제 모델로(PL-M). 평소에는 건너뛴다. AGENDA_PLACE_EVAL=1 이면 서버 설정(config.js 가 읽는 모델 게이트웨이)의 판정 모델로
// 사례마다 세 보기의 확률을 받고, 서버 규칙(goMin · noneMin 0.6)을 적용한 결과를 기대와 맞춰 본 뒤 정확도를 표로 내고
// openspec/changes/android-context-app-links/e2e/results/place-model-eval.json 에 남긴다(키 · 주소는 남기지 않음). 곳은 지어낸 약속의 것.
//   cd server && AGENDA_PLACE_EVAL=1 node --test test/agenda-place-eval.test.js
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'

const EVAL = process.env.AGENDA_PLACE_EVAL === '1'
process.env.PRO_TENANT_ID = 'agenda-place-eval'
process.env.PRO_BACKGROUND = '0'
const CASES = [
  ['시니어그룹 모임', '강남역 스타벅스', '', 'go'],
  ['리더십 특강', '대전 가람연수원 대강당', '', 'go'],
  ['12월 정기 모임', '강남역 11번 출구 앞 한우정', '', 'go'],
  ['고객사 방문', '판교 알파돔타워 3층', '', 'go'],
  ['부산 출장', '부산역', '', 'go'],
  ['주간 회의', 'Zoom', 'https://zoom.example/j/1', 'none'],
  ['파트너 미팅', '온라인(구글 밋)', 'https://meet.example/abc', 'none'],
  ['견적 통화', '전화', '', 'none'],
  ['견적 리뷰', '3층 회의실', '', 'ask'],
  ['분기 리뷰', '본사 7층 대회의실', '', 'ask'],
  ['저녁', '거기', '', 'ask'],
  ['동기 모임', '늘 가던 곳', '', 'ask'],
]

test('PL-M 장소 판단 — 실제 모델', { skip: EVAL ? false : 'AGENDA_PLACE_EVAL=1 이면 실제 모델로 돈다' }, async () => {
  const P = await import('../lib/agenda/place.js')
  const { agendaSkill } = await import('../lib/agenda/read.js')
  const sk = await agendaSkill()
  const rules = P.placeRules(sk)
  const rows = []
  for (const [title, location, link, expect] of CASES) {
    const j = await P.judgePlace({ title, location, link }, { skill: sk })
    const got = j ? P.decidePlace(j.p, rules) : null
    rows.push({ title, location, link: !!link, expect, got, p: j?.p || null, by: j?.by || null, model: j?.model || null })
  }
  const ok = rows.filter((r) => r.got === r.expect).length
  const summary = { at: new Date().toISOString(), cases: rows.length, correct: ok, accuracy: +(ok / rows.length).toFixed(3), answered: rows.filter((r) => r.got).length, rows }
  console.table(rows.map((r) => ({ location: r.location, expect: r.expect, got: r.got, go: r.p?.go, none: r.p?.none, unclear: r.p?.unclear, by: r.by })))
  fs.writeFileSync(new URL('../../openspec/changes/android-context-app-links/e2e/results/place-model-eval.json', import.meta.url), JSON.stringify(summary, null, 2) + '\n')
  assert.ok(summary.answered > 0, 'the model answered nothing (no gateway configured?)')
})
