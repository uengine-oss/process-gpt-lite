// 사람이 「지식」이라고 해도 「폴더」라고 해도 같은 것으로 알아듣는다 (스펙 knowledge-naming, change folders-to-knowledge).
// 사용자 2026-12-10: 「폴더」라는 이름을 「지식」으로. 사용자가 고른 안(오케스트레이터 설명): 판단을 바로 내리던 2곳(이름으로 가리킨 지식 ·
// 패널 앱 둘 지식)은 판정 모델이 고르고, 판정 앞의 후보 확인(붙여 둔 지식의 「…에 … 만들어」)은 같은 식에 「지식」도 받는다.
// 판정 모델은 대역(judges.judge)이다 — 후보 목록 · 기준 · 실패 길만 본다. 실제 모델의 정확도는 eval/knowledgeNaming(KNW-E-01 · 02).
// DB · 모델 없이.
//   cd server && node --test test/knowledgeGates.test.js
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'

const { namedFolder, nameOverlap, NAMED } = await import('../lib/folders/work.js')
const { asksChange } = await import('../lib/folders/threadFolders.js')
const { chooseTarget, PICK } = await import('../lib/panelApps/service.js')

const F = [
  { id: 'f1', slug: 'sales-guide', name: '영업 안내 자료', description: '고객 안내문 · 공지문' },
  { id: 'f2', slug: 'sales-minutes', name: '영업 회의록' },
  { id: 'f3', slug: 'quotes', name: '견적 자료' },
]
// a judge stand-in: remembers what it was asked and answers `pick` (an option label's 「name」 or 'none') with `p`
function fakeJudge(pick, p = 0.9) {
  const asked = []
  const judge = async ({ state, question, options, timeoutMs }) => {
    asked.push({ state, question, options, timeoutMs })
    const o = options.find((x) => x.label.startsWith(`「${pick}」`)) || options.find((x) => x.key === pick) || options.at(-1)
    return { probabilities: Object.fromEntries(options.map((x) => [x.key, x.key === o.key ? p : 0])) }
  }
  return { judge, asked }
}
const RULES = { min: 0.7, max: 12, timeoutMs: 5000 }
const Q = '위 「사람의 말」이 아래 지식 가운데 하나를 가리킵니까?'

test('KNW-U-02 이름으로 가리킨 지식은 판정 모델이 고른다 — 후보는 이름 낱말이 겹치는 것만, 「가리키지 않음」과 함께', async () => {
  for (const said of ['영업 안내 지식의 공지문 고쳐줘', '영업 안내 폴더의 공지문 고쳐줘']) {
    const j = fakeJudge('영업 안내 자료')
    const f = await namedFolder(said, F, { judges: { judge: j.judge }, rules: RULES, question: Q })
    assert.equal(f?.id, 'f1', said)
    assert.equal(j.asked.length, 1)
    const labels = j.asked[0].options.map((o) => o.label)
    // 「영업」이 겹치는 둘 · 「가리키지 않음」 — 「견적 자료」는 후보가 아니다
    assert.equal(labels.length, 3)
    assert.ok(labels[0].startsWith('「영업 안내 자료」 — 고객 안내문'), labels[0])
    assert.ok(labels[1].startsWith('「영업 회의록」'), labels[1])
    assert.match(labels[2], /^가리키지 않음/)
    assert.ok(!labels.some((l) => l.includes('견적 자료')))
    assert.ok(j.asked[0].state.includes(said))
    assert.equal(j.asked[0].timeoutMs, 5000)
  }
})

test('KNW-U-02 가리키지 않음 · 기준 아래 · 판정 실패 → 이름으로 가리킨 지식 없음(일반 대화로)', async () => {
  assert.equal(await namedFolder('영업 안내 지식 고쳐줘', F, { judges: { judge: fakeJudge('none').judge }, rules: RULES, question: Q }), null)
  assert.equal(await namedFolder('영업 안내 지식 고쳐줘', F, { judges: { judge: fakeJudge('영업 안내 자료', 0.6).judge }, rules: RULES, question: Q }), null)
  const boom = async () => { throw new Error('judge 503') }
  assert.equal(await namedFolder('영업 안내 지식 고쳐줘', F, { judges: { judge: boom }, rules: RULES, question: Q }), null)
})

test('KNW-U-02 이름이 겹치는 지식이 없으면 판정 모델에 묻지 않는다', async () => {
  const j = fakeJudge('영업 안내 자료')
  assert.equal(await namedFolder('점심 메뉴 고쳐줘', F, { judges: { judge: j.judge }, rules: RULES, question: Q }), null)
  assert.equal(j.asked.length, 0)
})

test('후보 좁히기: 이름 전체 · slug 가 먼저, 조사가 붙은 낱말도 겹침, 상한', () => {
  assert.deepEqual(nameOverlap('견적 자료를 고쳐줘', F).map((f) => f.id), ['f3', 'f1'])
  assert.deepEqual(nameOverlap('sales-minutes 고쳐줘', F).map((f) => f.id), ['f2'])
  assert.deepEqual(nameOverlap('자료 고쳐줘', F, 1).map((f) => f.id).length, 1)
  assert.equal(NAMED.min, 0.7)
})

test('기본 판 스킬의 named 규칙 · 질문(회사가 고쳐 쓰는 곳)', () => {
  const rules = JSON.parse(fs.readFileSync(new URL('../../skills/folder-edit-request/rules.json', import.meta.url), 'utf8'))
  assert.deepEqual(rules.named, { min: 0.7, max: 12, timeoutMs: 8000 })
  const q = fs.readFileSync(new URL('../../skills/folder-edit-request/prompts/which-knowledge.md', import.meta.url), 'utf8')
  assert.match(q, /예전 이름은 「폴더」/)
  assert.match(q, /가리키지 않음/)
  // (the customer-name trap — KNW-E-02 first run: 「…quote drafts for Moonlight Coffee. Please write a draft reply mail.」 picked the knowledge 「Moonlight
  // Coffee Store 2」 at 0.85 — the question says a customer's or company's name alone is not the knowledge, with an example of its own)
  assert.match(q, /고객 · 회사 · 가게 · 사람 · 일의 이름과 같거나 겹쳐도/)
})

test('KNW-U-03 「지식에 … 만들어」도 붙여 둔 지식의 고치기 요청 후보다', () => {
  assert.equal(asksChange('지식에 회의록 만들어 줘'), true)
  assert.equal(asksChange('폴더에 회의록 만들어 줘'), true)
  assert.equal(asksChange('회의록 만들어서 지식에 저장해 줘'), true)
  assert.equal(asksChange('Create the minutes in this knowledge'), true)
  assert.equal(asksChange('이 지식 내용으로 보고서 작성해 줘'), false)
})

const P = [
  { id: 'p1', slug: 'leave', name: '휴가 관리' },
  { id: 'p2', slug: 'sales', name: '영업 자료' },
]
test('KNW-U-05 패널 앱을 둘 지식: 판정 모델이 고르고, 도구 인자는 편집할 수 있는 것만 판정 없이', async () => {
  const j = fakeJudge('휴가 관리')
  assert.equal((await chooseTarget(P, { text: '휴가 관리 지식에 휴가 일수 패널 만들어 줘', title: '휴가 일수', judges: { judge: j.judge } }))?.id, 'p1')
  assert.equal(j.asked.length, 1)
  assert.match(j.asked[0].options.at(-1).label, /^새로 만들기/)
  assert.equal(j.asked[0].timeoutMs, PICK.timeoutMs)
  // the tool argument / the screen's field: that one, with no judgment
  const k = fakeJudge('none')
  assert.equal((await chooseTarget(P, { text: '휴가 일수 패널', title: '휴가 일수', folder: '휴가 관리', judges: { judge: k.judge } }))?.id, 'p1')
  assert.equal((await chooseTarget(P, { text: '휴가 일수 패널', title: '휴가 일수', folder: 'sales', judges: { judge: k.judge } }))?.id, 'p2')
  assert.equal(k.asked.length, 0)
  // a name the person may not edit (not in rows): not used — goes on to the judgment; 「새로 만들기」 → null (a new knowledge)
  assert.equal(await chooseTarget(P, { text: '휴가 일수 패널', title: '휴가 일수', folder: '남의 지식', judges: { judge: k.judge } }), null)
})

test('KNW-U-05 새로 만들기 · 기준 아래 · 판정 실패 · 겹치는 이름 없음 → 새 지식(null)', async () => {
  assert.equal(await chooseTarget(P, { text: '휴가 관리 지식에 휴가 일수 패널', title: '휴가 일수', judges: { judge: fakeJudge('new').judge } }), null)
  assert.equal(await chooseTarget(P, { text: '휴가 관리 지식에 휴가 일수 패널', title: '휴가 일수', judges: { judge: fakeJudge('휴가 관리', 0.5).judge } }), null)
  assert.equal(await chooseTarget(P, { text: '휴가 관리 지식에 휴가 일수 패널', title: '휴가 일수', judges: { judge: async () => { throw new Error('timeout') } } }), null)
  const j = fakeJudge('휴가 관리')
  assert.equal(await chooseTarget(P, { text: '출장비 정산 패널 만들어 줘', title: '출장비 정산', judges: { judge: j.judge } }), null)
  assert.equal(j.asked.length, 0)
})

test('KNW-U-04 옛 기록도 영어 화면에서는 새 이름이다', async () => {
  const dict = JSON.parse(fs.readFileSync(new URL('../../src/i18n/ko-en.json', import.meta.url), 'utf8'))
  const { create } = await import('../../src/i18n/translate.js')
  const t = create(dict)
  const old = "윤가람 님이 '견적 자료' 폴더의 변형 '단가 고침' 을(를) 넘겼어요."
  const now = "윤가람 님이 '견적 자료' 지식의 변형 '단가 고침' 을(를) 넘겼어요."
  assert.equal(t.tr(old), "윤가람 handed over the variation '단가 고침' in the '견적 자료' knowledge.")
  assert.equal(t.tr(now), t.tr(old))
  // the screen's own names
  assert.equal(t.tr('지식'), 'Knowledge')
  assert.equal(t.tr('새 지식'), 'New knowledge')
  assert.equal(t.tr('스킬이 포함된 지식입니다. 해당 스킬을 등록할까요?'), 'This knowledge holds skills. Register them?')
  assert.equal(t.tr('구성원·지식 관리'), 'Manage members and knowledge')
  // a real folder keeps its English
  assert.equal(t.tr('내 PC 폴더 올리기'), dict.exact['내 PC 폴더 올리기'])
  assert.match(dict.exact['내 PC 폴더 올리기'], /folder/i)
})
