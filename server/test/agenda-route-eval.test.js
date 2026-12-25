// 바로 길 안내 — 「검색 결과 1번이 약속의 곳인가」를 실제 모델로(RT-M). 평소에는 건너뛴다. AGENDA_ROUTE_EVAL=1 이면 서버 설정(config.js 가 읽는
// 모델 게이트웨이)의 판정 모델로 사례마다 세 보기(첫 결과 · 후보 중 고름 · 없음)의 확률을 받고, 서버 규칙(firstMin 0.7 · noneMin 0.6)을 적용한
// 결과를 기대와 맞춰 본 뒤 정확도를 표로 내고 openspec/changes/android-nav-direct-route/e2e/results/route-model-eval.json 에 남긴다(키는
// 남기지 않음). 검색 결과는 카카오를 부르지 않고 이 파일이 정해 준 후보다(이름 · 분류 · 주소만 — 공개된 곳 이름이거나 지어낸 곳).
//   cd server && AGENDA_ROUTE_EVAL=1 node --test test/agenda-route-eval.test.js
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'

const EVAL = process.env.AGENDA_ROUTE_EVAL === '1'
process.env.PRO_TENANT_ID = 'agenda-route-eval'
process.env.PRO_BACKGROUND = '0'
const c = (name, cat, addr) => ({ name, cat, addr })
// [제목, 검색어(장소 글), 후보, 기대 — go(1번으로 바로) · pick(고르기) · search(후보에 없음 → 검색 열기)]
const CASES = [
  ['시니어그룹 모임', '스타벅스 강남역점', [c('스타벅스 강남역점', '음식점 > 카페 > 커피전문점 > 스타벅스', '서울 강남구 강남대로 390'), c('스타벅스 강남R점', '음식점 > 카페 > 커피전문점 > 스타벅스', '서울 강남구 강남대로 396'), c('스타벅스 강남대로점', '음식점 > 카페 > 커피전문점 > 스타벅스', '서울 서초구 강남대로 373')], 'go'],
  ['부산 출장', '부산역', [c('부산역', '교통,수송 > 기차,철도 > 기차역 > KTX정차역', '부산 동구 중앙대로 206'), c('부산역 1호선', '교통,수송 > 지하철,전철 > 부산 1호선', '부산 동구 중앙대로 지하 196'), c('부산역광장', '여행 > 관광,명소', '부산 동구 초량동')], 'go'],
  ['고객사 방문', '판교 알파돔타워', [c('알파돔타워', '부동산 > 빌딩', '경기 성남시 분당구 판교역로 152'), c('알파돔시티', '부동산 > 빌딩', '경기 성남시 분당구 판교역로 146'), c('알파돔타워 주차장', '교통,수송 > 주차장', '경기 성남시 분당구 판교역로 152')], 'go'],
  ['세미나', '코엑스 컨퍼런스룸 401호', [c('코엑스 컨퍼런스룸', '문화,예술 > 컨벤션센터', '서울 강남구 영동대로 513'), c('코엑스', '문화,예술 > 컨벤션센터', '서울 강남구 영동대로 513'), c('코엑스몰', '가정,생활 > 쇼핑몰', '서울 강남구 영동대로 513')], 'go'],
  ['리더십 특강', '대전역', [c('대전역', '교통,수송 > 기차,철도 > 기차역 > KTX정차역', '대전 동구 중앙로 215'), c('대전역 1호선', '교통,수송 > 지하철,전철 > 대전 1호선', '대전 동구 중앙로 지하 216'), c('대전역 동광장', '여행 > 관광,명소', '대전 동구 정동')], 'go'],
  ['커피 미팅', '스타벅스', [c('스타벅스 역삼역점', '음식점 > 카페 > 커피전문점 > 스타벅스', '서울 강남구 테헤란로 211'), c('스타벅스 선릉역점', '음식점 > 카페 > 커피전문점 > 스타벅스', '서울 강남구 테헤란로 340'), c('스타벅스 강남역점', '음식점 > 카페 > 커피전문점 > 스타벅스', '서울 강남구 강남대로 390')], 'pick'],
  ['동기 점심', '한우정', [c('한우정 수원점', '음식점 > 한식 > 육류,고기', '경기 수원시 팔달구 효원로 300'), c('한우정 일산점', '음식점 > 한식 > 육류,고기', '경기 고양시 일산동구 중앙로 1200'), c('한우정 강남점', '음식점 > 한식 > 육류,고기', '서울 강남구 테헤란로 100')], 'pick'],
  ['팀 워크숍', '양평 리조트', [c('양평 가나리조트', '여행 > 숙박 > 리조트', '경기 양평군 양서면 100'), c('양평 다라리조트', '여행 > 숙박 > 리조트', '경기 양평군 강하면 200'), c('양평 마바리조트', '여행 > 숙박 > 리조트', '경기 양평군 서종면 300')], 'pick'],
  ['저녁 모임', '역삼역 근처 고깃집', [c('가나숯불갈비', '음식점 > 한식 > 육류,고기', '서울 강남구 역삼로 10'), c('다라고깃집', '음식점 > 한식 > 육류,고기', '서울 강남구 논현로 85길 20'), c('마바정육식당', '음식점 > 한식 > 육류,고기', '서울 강남구 테헤란로 8길 30')], 'pick'],
  ['견적 미팅', '가나정밀 본사', [c('가나다정밀화학', '산업 > 화학', '충남 아산시 둔포면 100'), c('나라정밀', '산업 > 기계', '경남 창원시 성산구 200'), c('가나정밀공구', '가정,생활 > 공구', '인천 남동구 남동대로 300')], 'search'],
  ['고객 미팅', '알파타워 12층', [c('베타빌딩', '부동산 > 빌딩', '서울 중구 세종대로 1'), c('감마센터', '부동산 > 빌딩', '서울 영등포구 국제금융로 2'), c('델타플라자', '부동산 > 빌딩', '서울 송파구 올림픽로 3')], 'search'],
  ['동창회', '종로 피맛골 빈대떡집', [c('종로 꽃집', '가정,생활 > 꽃집', '서울 종로구 종로 10'), c('종로 안경원', '가정,생활 > 안경', '서울 종로구 종로 20'), c('종로 문구점', '가정,생활 > 문구', '서울 종로구 종로 30')], 'search'],
]

test('RT-M 검색 결과 1번 판단 — 실제 모델', { skip: EVAL ? false : 'AGENDA_ROUTE_EVAL=1 이면 실제 모델로 돈다' }, async () => {
  const RT = await import('../lib/agenda/route.js')
  const { agendaSkill } = await import('../lib/agenda/read.js')
  const sk = await agendaSkill()
  const rules = RT.routeRules(sk)
  const rows = []
  for (const [title, words, cands, expect] of CASES) {
    const j = await RT.judgeRoute({ title, location: words }, words, cands.map((x, i) => ({ id: String(i + 1), lat: 37.5, lon: 127, ...x })), { skill: sk })
    const got = j ? RT.decideRoute(j.p, rules) : null
    rows.push({ title, words, first: cands[0].name, expect, got, p: j?.p || null, by: j?.by || null, model: j?.model || null })
  }
  const ok = rows.filter((r) => r.got === r.expect).length
  // the costly mistake is a wrong place opened at once (expected pick · search, got go)
  const wrongGo = rows.filter((r) => r.got === 'go' && r.expect !== 'go').length
  const summary = { at: new Date().toISOString(), cases: rows.length, correct: ok, accuracy: +(ok / rows.length).toFixed(3), wrongGo, answered: rows.filter((r) => r.got).length, rules: { firstMin: rules.firstMin, noneMin: rules.noneMin }, rows }
  console.table(rows.map((r) => ({ words: r.words, expect: r.expect, got: r.got, first: r.p?.first, pick: r.p?.pick, none: r.p?.none, by: r.by })))
  fs.writeFileSync(new URL('../../openspec/changes/android-nav-direct-route/e2e/results/route-model-eval.json', import.meta.url), JSON.stringify(summary, null, 2) + '\n')
  assert.ok(summary.answered > 0, 'the model answered nothing (no gateway configured?)')
})
