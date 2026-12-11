// Where the top bar's search button is, width by width (spec openspec/specs/top-tabs 「머리줄의 검색 단추는 어느 폭에서나 같은 돋보기 단추다」,
// change landscape-search-icon). 2026-12-11 검토자, a folding phone held sideways (CSS about 924px): 「검색은 세로모드로 볼때의 ㅡ 모바일에서 ㅡ
// 나오던 돋보기 버튼으로...」 — wider than a phone the bar had a 「검색」 word pill; a phone's was a round magnifier. One component now
// (components/SearchButton.vue): at the bar's left on a phone (src/viewport.js narrow — src/leftColumn.js isPhone), between 「메시지」 and the
// profile wider. The cases (server/test/landscape-search-icon-cases.json) are the ones the browser test walks too (F-LSI-02). No browser.
//   cd server && node --test test/landscapeSearchIcon.test.js
import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { isPhone, PHONE_W } from '../../src/leftColumn.js'

const { cases } = JSON.parse(fs.readFileSync(new URL('./landscape-search-icon-cases.json', import.meta.url), 'utf8'))

test('LSI-U-01 사례마다 자리 — 휴대폰 폭(≤ 760)은 머리줄 왼쪽, 그보다 넓으면 오른쪽(「메시지」와 프로필 사이)', () => {
  assert.ok(cases.length > 0)
  for (const c of cases) assert.equal(isPhone(c.w) ? 'left' : 'right', c.place, `${c.id}: ${c.w}px → ${c.place}`)
})

test('LSI-U-02 사례가 경계(760 · 761) · 사용자 상황(924) · 세로 휴대폰 · PC 를 모두 덮는다', () => {
  const ws = cases.map((c) => c.w)
  for (const w of [390, PHONE_W, PHONE_W + 1, 924, 1280]) assert.ok(ws.includes(w), `${w}px 사례`)
  assert.ok(cases.some((c) => c.touch) && cases.some((c) => !c.touch), '터치 · 마우스 둘 다')
  assert.equal(new Set(cases.map((c) => c.id)).size, cases.length, 'id 가 겹치지 않음')
})
