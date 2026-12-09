// 스킬을 다듬으라는 말인가 (lib/skillMention.js — spec skill-lifecycle 「스킬을 다듬으라는 말인지는 모델이 판단한다」): two stages read by the model,
// never a list of words. The judgment is a fake here (what it was shown is kept); no database.
//   SFL-U-10 판정 결과에 따라 갈린다 — refine 0.9 · mention 0.85 · none · refine 0.5(문턱 아래) · 시간 초과 · 목록 밖 스킬 · 꺼짐
//   cd server && node --test test/skillMention.test.js
import test from 'node:test'
import assert from 'node:assert/strict'
const SM = await import('../lib/skillMention.js')

const SKILLS = [{ name: '견적서-쓰기', description: '견적 요청으로 견적서를 쓴다' }, { name: '견적-검토', description: '남이 쓴 견적서를 검토한다' }]
const RULES = { enabled: true, maxSkills: 24, textChars: 1500, minSkill: 0.6, minKind: 0.7, timeoutMs: 4000, waitMs: 6000 }
// stage 1 answers `pick` (a skill key s0/s1 or none) with p1, stage 2 answers `kind` with p2
function fake({ pick = 's0', p1 = 0.92, kind = 'refine', p2 = 0.9, fail = null } = {}) {
  const seen = []
  const ask = async ({ state, question, options, timeoutMs }) => {
    seen.push({ state, question, options: options.map((o) => o.key), timeoutMs })
    if (fail) throw fail
    const keys = options.map((o) => o.key)
    if (keys.includes('none')) return { probabilities: Object.fromEntries(keys.map((k) => [k, k === pick ? p1 : 0])), via: 'llm' }
    return { probabilities: Object.fromEntries(keys.map((k) => [k, k === kind ? p2 : 0])), via: 'llm' }
  }
  return { ask, seen }
}
const read = (text, f, rules = RULES) => SM.readSkillMention({ text, skills: SKILLS, ask: f.ask, rules })

test('SFL-U-10 다듬기 0.9 → refine · 그 스킬', async () => {
  const f = fake({ pick: 's0', kind: 'refine', p2: 0.9 })
  const r = await read('견적서 쓰기 스킬 단가 반올림을 이렇게 다듬어', f)
  assert.deepEqual([r.kind, r.skill, r.by], ['refine', '견적서-쓰기', 'judge'])
  assert.equal(f.seen.length, 2, '두 단계')
  assert.deepEqual(f.seen[0].options, ['none', 's0', 's1'], '1단계 보기: none + 스킬마다 하나')
  assert.match(f.seen[0].state, /견적서-쓰기 — 견적 요청으로/, '이름 · 설명을 읽는다')
  assert.match(f.seen[0].state, /다듬어/, '그 말을 자료로 읽는다')
  assert.deepEqual(f.seen[1].options, ['other', 'mention', 'refine'])
  assert.equal(f.seen[0].timeoutMs, 4000)
})

test('SFL-U-10 언급 0.85 → mention', async () => {
  const r = await read('이 견적서 스킬은 단가를 천 원 단위로 올려야겠네. 일단 이번 견적서 마무리해 줘', fake({ pick: 's0', kind: 'mention', p2: 0.85 }))
  assert.deepEqual([r.kind, r.skill], ['mention', '견적서-쓰기'])
})

test('SFL-U-10 관계없음 → none, 2단계는 묻지 않는다', async () => {
  const f = fake({ pick: 'none', p1: 0.95 })
  const r = await read('내일 오후 3시에 회의 잡아 줘', f)
  assert.deepEqual([r.kind, r.skill], ['none', null])
  assert.equal(f.seen.length, 1)
})

test('SFL-U-10 문턱 아래(다듬기 0.5 · 스킬 고르기 0.5) → none', async () => {
  assert.equal((await read('견적서 스킬 좀…', fake({ pick: 's0', kind: 'refine', p2: 0.5 }))).kind, 'none')
  assert.equal((await read('견적서 스킬 좀…', fake({ pick: 's0', p1: 0.5 }))).kind, 'none')
})

test('SFL-U-10 시간 초과 · 모델 오류 → none(묻지 않음)', async () => {
  const r = await read('견적서 쓰기 스킬 다듬어', fake({ fail: Object.assign(new Error('took over 4000 ms'), { name: 'TimeoutError' }) }))
  assert.equal(r.kind, 'none')
  assert.equal(r.by, 'none')
  assert.ok(r.error)
})

test('SFL-U-10 판정이 목록 밖 스킬을 고르면 판정이 없는 것', async () => {
  const r = await read('뭔가 다듬어', fake({ pick: 's7', p1: 0.99 }))
  assert.deepEqual([r.kind, r.skill], ['none', null])
})

test('SFL-U-10 회사가 끄면(enabled false) 묻지 않는다 · 스킬이 없으면 묻지 않는다', async () => {
  const f = fake()
  assert.equal((await read('견적서 쓰기 스킬 다듬어', f, { ...RULES, enabled: false })).by, 'off')
  assert.equal(f.seen.length, 0)
  assert.equal((await SM.readSkillMention({ text: '다듬어', skills: [], ask: f.ask, rules: RULES })).kind, 'none')
})

test('늦은 판정은 기다리지 않는다(waitMs) · 스킬 목록 상한 · 내 fork 가 있는 스킬이 먼저', async () => {
  const slow = { read: new Promise((r) => setTimeout(() => r({ kind: 'refine', skill: 'x' }), 300)) }
  const r = await SM.settle(slow, 50)
  assert.equal(r.kind, 'none')
  assert.equal(r.error, 'late')
  const list = Array.from({ length: 30 }, (_, i) => ({ name: `s${i}` }))
  const picked = SM.pickSkills(list, { forks: ['s29'], max: 24 })
  assert.equal(picked.length, 24)
  assert.equal(picked[0].name, 's29')
  assert.equal(SM.headAndTail('a'.repeat(3000), 1500).length < 1600, true)
})
