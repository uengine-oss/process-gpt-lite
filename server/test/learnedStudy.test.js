// 사례에서 다시 쓰기 · 통합 판단 · 회귀 관문 — 데이터베이스와 실제 모델 없이 (change learn-from-raised-model, spec learned-ways LW-38~52).
// 모델은 지어낸 작은 세계로 대신한다: 부탁마다 종류(kind)와 되어야 할 조건(needs)이 있고, 방식의 글에 [조건]이 있으면 그 조건을 해낸다.
// 그래서 「새 사례만 보고 다시 쓰는 모델」처럼 나쁜 모델을 넣어도 앞선 것이 지켜지는지를 코드의 규칙만으로 확인한다.
import test from 'node:test'
import assert from 'node:assert/strict'
import * as ST from '../lib/learned/study.js'

const tags = (s) => [...new Set([...String(s).matchAll(/\[([^\]\s]+)\]/g)].map((m) => m[1]))]
// job.request 는 「<종류> 일: [조건] [조건]」 꼴
const jobOf = (kind, needs) => ({ request: `${kind} 일: ${needs.map((x) => `[${x}]`).join(' ')}`, tools: ['read_file'], steps: [] })
const kindOf = (s) => /([가-힣]+) 일/.exec(String(s))?.[1]
function world(over = {}) {
  const w = { calls: [], prompts: [], ...over }
  w.ask = async (sys, user) => {
    const is = (x) => sys.startsWith(x), put = (k) => { w.calls.push(k); w.prompts.push({ k, sys, user }) }
    if (is('You turn one finished job')) { put('case'); const r = /Request: (.*)/.exec(user)[1]; return { situation: `${kindOf(r)} 일을 ${tags(r).join(' ')} 하게 해 달라`, must: tags(r).map((x) => `[${x}] 한다`), steps: tags(r).map((x) => `[${x}]`), stuck: [] } }
    if (is('You check a reusable')) { put('screen'); return { left: [] } }
    if (is('You look after one person')) { put('decide'); return w.decide ? w.decide(user, w) : judge(user) }
    if (is('You narrow a long list')) { put('near'); return { near: w.near?.(user) || [] } }
    if (is('A higher model finished a job')) { put('write'); return w.write ? w.write(user, sys, w) : writer(user) }
    if (is('You are about to do a job')) { put('try'); return { steps: [...tags(user.split('REQUEST:')[0]).map((x) => `[${x}]`), '끝'] } }
    if (is('You check a plan')) { put('mark'); const [c, p] = user.split('PLAN:'); return { ok: c.split('\n').filter((l) => /^\d+\./.test(l)).map((l) => tags(l).every((t) => tags(p).includes(t))) } }
    if (is('You choose which way')) { put('pick'); const ways = [...user.split('REQUESTS:')[0].matchAll(/- (W\d+) "[^"]*": (.*)/g)]; return { open: user.split('REQUESTS:')[1].trim().split('\n').map((l) => ways.find((x) => kindOf(x[2]) === kindOf(l) && !tags(x[2]).some((t) => t.startsWith('빼고-')))?.[1] || null) } }
    if (is('Two ways of working')) { put('tie'); return w.tie ? w.tie(user) : { do: 'none', why: '따로 두면 돼요' } }
    throw new Error(`unknown prompt: ${sys.slice(0, 60)}`)
  }
  return w
}
// 종류가 같은 방식이 있으면 더하고, 없으면 새로
const judge = (user) => { const k = kindOf(user.split('CASE:')[1]); const hit = [...user.matchAll(/- (W\d+) "[^"]*": (.*)/g)].find((x) => kindOf(x[2]) === k); return hit ? { do: 'add', to: [hit[1]], alike: [], why: '같은 일' } : { do: 'new', to: [], alike: [], why: '처음 보는 일' } }
const form = (kind, needs) => ({ name: `${kind} 방식`, when: `${kind} 일을 할 때`, steps: ['연다', ...needs.map((x) => `[${x}]`)], tools: [], check: [], stuck: [] })
const writer = (user) => form(kindOf(/Request: (.*)/.exec(user)[1]), tags(user.replace(/NEIGHBOUR.*/, '')))
const greedy = (user) => form(kindOf(/Request: (.*)/.exec(user)[1]), tags(/Request: (.*)/.exec(user)[1])) // 새 사례만 보고 통째로 다시 쓰는 모델
const blank = () => ({ ways: [], company: [], habits: [], processes: [], apart: [] })
let n = 0
// 사람이 나온 초안을 늘 저장한다고 보고 저장소를 흉내 낸다(cases.js · ways.js 가 하는 일)
async function learn(have, w, kind, needs, used = { kind: 'new' }) {
  const r = await ST.study({ job: jobOf(kind, needs), known: {}, have, used, read: async () => have.companyText, name: (s) => String(s).replace(/ /g, '-') }, { ask: w.ask })
  const c = { id: `c${++n}`, ...r.fresh, hidden: false }
  if (r.out === 'ready') {
    let way = have.ways.find((x) => x.skill === r.skill)
    if (!way) have.ways.push(way = { skill: r.skill, cases: [] })
    Object.assign(way, { description: r.fields.description, body: r.fields.body })
    way.cases.push(c, ...have.apart.filter((x) => r.alike.includes(x.id)))
    have.apart = have.apart.filter((x) => !r.alike.includes(x.id))
  } else if (r.why === 'enough') { const x = have.ways.find((y) => y.skill === r.skill); if (x.cases.filter((y) => y.hidden).length < 4) x.cases.push({ ...c, hidden: true }) } else have.apart.push(c)
  return r
}
// 저장된 모든 사례가 지금 글로 되는가
const allHold = (have) => have.ways.every((w) => w.cases.every((c) => tags(c.must.join(' ')).every((t) => tags(w.body).includes(t))))

test('LW-38 (가) 어긋나는 사례가 차례로 와도 앞선 것이 살아 있다', async () => {
  const have = blank(), w = world()
  await learn(have, w, '정산', ['합계', '반올림'])
  for (const need of [['버림'], ['세금-따로'], ['합계', '두-벌']]) { const r = await learn(have, w, '정산', need); assert.equal(r.out, 'ready'); assert.ok(allHold(have)) }
  assert.equal(have.ways.length, 1)
  assert.deepEqual(['합계', '반올림', '버림', '세금-따로', '두-벌'].filter((t) => !tags(have.ways[0].body).includes(t)), [])
})
test('LW-39 (가 · 라) 새 사례만 보고 통째로 다시 쓰는 모델이어도 앞선 방식의 글은 덮이지 않는다', async () => {
  const have = blank(), good = world()
  await learn(have, good, '정산', ['합계', '반올림'])
  await learn(have, good, '정산', ['세금-따로'])
  const before = structuredClone(have.ways[0]), bad = world({ write: greedy })
  const r = await learn(have, bad, '정산', ['버림'])
  assert.equal(r.out, 'skip')
  assert.equal(r.why, 'broken')
  assert.ok(r.checked.broken.length)
  assert.deepEqual([have.ways[0].body, have.ways[0].description, have.ways.length], [before.body, before.description, 1])
  assert.equal(have.apart.length, 1, '사례는 따로 남는다')
  // 두 번째로 쓸 때는 무엇이 나빠졌는지 듣는다
  assert.match(bad.prompts.filter((p) => p.k === 'write')[1].sys, /An earlier case got worse: .*\[(합계|반올림|세금-따로)\]/)
})
test('LW-40 고쳐서 안 되면 옆 방식으로 나누고, 앞선 방식은 그대로다', async () => {
  const have = blank()
  await learn(have, world(), '정산', ['합계'])
  const before = have.ways[0].body
  const w = world({ write: (user) => (user.includes('NEIGHBOUR') ? { ...form('해외정산', ['환율']) } : greedy(user)) })
  // (나뉜 방식의 사례도 새 설명으로 골라져야 한다)
  const pickAll = w.ask
  w.ask = async (sys, user) => { const r = await pickAll(sys, user); if (sys.startsWith('You choose which way')) { const ref = /- (W\d+) "해외정산-방식"/.exec(user)?.[1]; if (ref) r.open = r.open.map((x, i) => (user.split('REQUESTS:')[1].trim().split('\n')[i].includes('환율') ? ref : x)) } return r }
  const r = await learn(have, w, '정산', ['환율'])
  assert.deepEqual([r.out, r.kind, r.skill, r.decided.split.from], ['ready', 'new', '해외정산-방식', '정산-방식'])
  assert.equal(have.ways[0].body, before)
})
test('LW-41 (나) 비슷한 일 서른 건이 와도 방식은 하나이고, 이미 되는 일에는 글을 쓰지 않는다', async () => {
  const have = blank(), w = world(), needs = ['합계', '반올림', '머리글', '겹침']
  for (let i = 0; i < 30; i++) await learn(have, w, '정산', [needs[i % 4]])
  for (let i = 0; i < 10; i++) await learn(have, w, '번역', [['말투', '용어'][i % 2]])
  assert.deepEqual(have.ways.map((x) => x.skill), ['정산-방식', '번역-방식'])
  assert.equal(w.calls.filter((c) => c === 'write').length, 6)
  assert.ok(have.ways.every((x) => x.cases.length <= ST.LIMITS.cases + 4))
  assert.ok(allHold(have))
})
test('LW-42 방식이 가득 차면 새로 만들지 않는다. 새로 만들려 해도 목록에서 이미 골라지면 다시 판단한다', async () => {
  const have = blank()
  have.ways = Array.from({ length: ST.LIMITS.live }, (_, i) => ({ skill: `w${i}`, description: `딴${'가나다라마바사아자차카타파하거너더러머버'[i]} 일을 할 때`, body: 'x', cases: [] }))
  const w = world({ decide: (user, x) => { x.sys = user; return { do: 'none', to: [], alike: [], why: '' } } })
  const r = await learn(have, w, '정산', ['합계'])
  assert.deepEqual([r.out, r.why], ['skip', 'full'])
  assert.ok(!w.prompts.find((p) => p.k === 'decide').sys.includes('new —'))
  const h2 = blank()
  await learn(h2, world(), '정산', ['합계'])
  const w2 = world({ decide: (user) => (user.includes('would open the way') ? judge(user) : { do: 'new', to: [], alike: [], why: '' }) })
  assert.equal((await learn(h2, w2, '정산', ['반올림'])).kind, 'again')
  assert.equal(h2.ways.length, 1)
})
test('LW-43 숨긴 사례는 쓰는 모델에 보이지 않고, 나빠지면 몇 건인지만 듣는다', async () => {
  const have = blank(), w = world()
  for (const x of ['가가', '나나', '다다', '라라', '마마']) await learn(have, w, '정산', [x])
  const cases = have.ways[0].cases, hidden = ST.holdBack(cases).filter((c) => c.hidden)
  assert.equal(hidden.length, 2)
  // 숨긴 사례의 조건만 잃어버리는 모델
  const lose = tags(hidden[0].must.join(' '))[0]
  const bad = world({ write: (user) => form('정산', tags(user).filter((t) => t !== lose)) })
  const r = await learn(have, bad, '정산', ['바바'])
  assert.equal(r.out, 'skip')
  for (const p of bad.prompts.filter((x) => x.k === 'write')) {
    const shown = p.user.split('EARLIER CASES')[1] || ''
    for (const c of hidden) assert.ok(!shown.includes(c.situation))
    assert.ok(!p.sys.includes(lose))
  }
  assert.match(bad.prompts.filter((x) => x.k === 'write')[1].sys, /1 case\(s\) you were not shown got worse/)
})
test('LW-44 설명이 넓어져 다른 방식의 일을 빼앗으면 반영하지 않는다', async () => {
  const have = blank()
  await learn(have, world(), '번역', ['말투'])
  // 새 방식의 설명이 「번역 일」까지 자기 것이라고 한다. 고르는 모델은 새 방식을 먼저 본다
  const w = world({ write: (user) => ({ ...form('정산', tags(user)), when: '번역 일과 정산 일을 할 때' }) })
  const base = w.ask
  w.ask = async (sys, user) => { if (sys.startsWith('You choose') && user.includes('번역 일과 정산')) { const ref = /- (W\d+) "정산-방식"/.exec(user)[1]; return { open: user.split('REQUESTS:')[1].trim().split('\n').map(() => ref) } } return base(sys, user) }
  const r = await learn(have, w, '정산', ['합계'])
  assert.deepEqual([r.out, r.why, r.checked.broken[0].kind], ['skip', 'broken', 'open'])
  assert.equal(have.ways.length, 1)
})
test('LW-45 습관이나 프로세스에 이미 있으면 만들지 않는다. 회사 스킬은 글을 바꾸지 않고 내 fork 에 보탤 것만 낸다', async () => {
  const have = { ...blank(), habits: [{ name: '정산 뒤 팀에 알림', description: '표를 만들면' }], processes: [{ id: 'p1', name: '비용 정산', description: '' }] }
  const w = world({ decide: () => ({ do: 'none', to: ['P1'], alike: [], why: '회사 프로세스에 있어요' }) })
  const r = await learn(have, w, '정산', ['합계'])
  assert.deepEqual([r.out, r.why, r.decided.to], ['skip', 'none', [{ type: 'process', name: '비용 정산', id: 'p1' }]])
  assert.ok(!w.calls.includes('write'))
  const h2 = { ...blank(), company: [{ skill: '회사-정산', description: '정산 일을 할 때' }], companyText: '1. [합계]' }
  const w2 = world({ decide: () => ({ do: 'add', to: ['C1'], alike: [], why: '' }), write: () => form('정산', ['반올림']) })
  const f = await learn(h2, w2, '정산', ['반올림'], { kind: 'fork', skill: '회사-정산' })
  assert.deepEqual([f.out, f.kind, f.skill], ['ready', 'fork', '회사-정산'])
  assert.equal(h2.companyText, '1. [합계]')
})
test('LW-46 긴 목록은 나눠 읽어 좁히고, 못 읽은 수를 남긴다', async () => {
  const have = { ...blank(), company: Array.from({ length: 300 }, (_, i) => ({ skill: `s${i}`, description: '' })) }
  let seen = ''
  const w = world({ near: (user) => (user.includes('C200 ') ? ['C200', 'C999'] : []), decide: (user) => { seen = user; return { do: 'none', to: ['C200'], alike: [], why: '' } } })
  const r = await learn(have, w, '정산', ['합계'])
  assert.deepEqual([w.calls.filter((c) => c === 'near').length, r.decided.unseen, r.decided.to[0].skill], [4, 60, 's199'])
  assert.ok(!seen.includes('C100 '))
})
test('LW-47 따로 둔 사례가 같은 일로 다시 오면 함께 일반화한다', async () => {
  const have = blank()
  await learn(have, world({ decide: () => ({ do: 'none', to: [], alike: [], why: '한 번뿐인 일' }) }), '정산', ['합계'])
  assert.equal(have.apart.length, 1)
  const r = await learn(have, world({ decide: () => ({ do: 'new', to: [], alike: ['K1'], why: '' }) }), '정산', ['반올림'])
  assert.deepEqual([r.out, r.alike.length, have.apart.length, have.ways[0].cases.length], ['ready', 1, 0, 2])
  assert.ok(allHold(have))
})
test('LW-67 따로 둔 사례가 많아도 한 방식의 글은 여덟 건까지에서 쓰고 나머지는 따로 남는다. 회사 스킬은 최근 여덟 건으로 확인한다', async () => {
  const have = blank()
  have.apart = Array.from({ length: 12 }, (_, i) => ({ id: `k${i}`, situation: '정산 일', must: [`[조건${i}] 한다`], solved: { steps: [`[조건${i}]`], stuck: [] }, hidden: false }))
  const r = await learn(have, world({ decide: () => ({ do: 'new', to: [], alike: have.apart.map((_, i) => `K${i + 1}`), why: '' }), write: () => form('정산', ['합계', 5, 6, 7, 8, 9, 10, 11].map((x) => (x === '합계' ? x : `조건${x}`))) }), '정산', ['합계'])
  assert.equal(r.out, 'ready', JSON.stringify(r))
  assert.deepEqual([r.alike.length, have.ways[0].cases.length, have.apart.length], [7, 8, 5])
  const co = { ...blank(), company: [{ skill: '회사-정산', description: '정산 일을 할 때' }], companyText: '연다', ofCompany: Array.from({ length: 30 }, (_, i) => ({ id: `f${i}`, skill: '회사-정산', situation: '정산 일', must: ['연다'], solved: {}, hidden: false })) }
  const w = world({ decide: () => ({ do: 'add', to: ['C1'], alike: [], why: '' }) }), f = await learn(co, w, '정산', ['합계'], { kind: 'fork', skill: '회사-정산' })
  assert.deepEqual([f.out, f.kind], ['ready', 'fork'], JSON.stringify(f))
  assert.ok(f.calls < 50, String(f.calls))
})
test('LW-48 한 번에 부르는 모델 호출은 상한을 넘지 않고, 넘기 전에 멈추면 아무것도 바뀌지 않는다', async () => {
  const have = blank(), w = world()
  for (const x of ['가가', '나나', '다다', '라라']) await learn(have, w, '정산', [x])
  let calls = 0
  const at = ST.LIMITS.calls, was = have.ways[0].body
  ST.LIMITS.calls = 12
  try {
    const x = world(), r = await learn(have, { ask: (...a) => { calls++; return x.ask(...a) } }, '정산', ['마마'])
    assert.deepEqual([r.out, r.why, r.calls, calls], ['skip', 'over', 12, 12])
  } finally { ST.LIMITS.calls = at }
  assert.equal(have.ways[0].body, was)
  // 가장 많이 드는 길(사례 열둘 · 두 번 쓰고 나눔)도 상한 안에서 끝난다
  const big = blank()
  big.ways = [{ skill: '정산-방식', description: '정산 일을 할 때', body: '[합계]', cases: Array.from({ length: 11 }, (_, i) => ({ id: `b${i}`, situation: '정산 일', must: ['[합계] 한다'], solved: {}, hidden: i > 6 })) }]
  const bw = world({ write: (user, sys) => form('정산', sys.includes('not good enough') ? ['버림'] : ['버림']) })
  const r = await learn(big, bw, '정산', ['버림'])
  assert.ok(r.why === 'broken' && r.calls <= at, `${r.why} ${r.calls}`)
})
test('LW-49 앞선 사례가 모두 지워진 방식은 확인할 것이 없어 글을 바꾸지 않는다', async () => {
  const have = blank()
  await learn(have, world(), '정산', ['합계'])
  have.ways[0].cases = []
  const was = have.ways[0].body, w = world({ write: greedy })
  const r = await learn(have, w, '정산', ['반올림'])
  assert.equal(have.ways[0].body, was)
  assert.ok(r.why === 'broken' || r.decided.split.why === 'untested')
})
test('LW-50 회귀에서 도구를 주지 않는다: 모델 호출에 도구가 없고, 실행이 아니라 말하게 한다', async () => {
  const have = blank(), w = world(), opts = []
  const ask = (s, u, o) => { opts.push(o); return w.ask(s, u, o) }
  await learn(have, { ask }, '메일', ['보내기'])
  assert.ok(opts.every((o) => !o?.tools))
  assert.ok(w.prompts.filter((p) => p.k === 'try').every((p) => p.sys.includes('Do not do it')))
})
test('LW-58 사례에 고객 내용이 남으면 사례도 방식도 만들지 않는다', async () => {
  const w = world(), ask = (s, u, o) => (s.startsWith('You check a reusable') ? Promise.resolve({ left: [{ text: '새벽별물산', why: 'customer' }] }) : w.ask(s, u, o))
  await assert.rejects(learn(blank(), { ask }, '정산', ['합계']), { learn: 'case' })
})

const two = () => { const c = (id, k, t) => ({ id, situation: `${k} 일을 해 달라`, must: [`[${t}] 한다`], solved: {} }); return [{ skill: '모으기', description: '모으기 일을 할 때', body: '[합계]', cases: [c('a1', '모으기', '합계')] }, { skill: '그리기', description: '그리기 일을 할 때', body: '[그림]', cases: [c('b1', '그리기', '그림')] }, { skill: '번역', description: '번역 일을 할 때', body: '[말투]', cases: [c('d1', '번역', '말투')] }] }
const GUIDE = { do: 'link', why: '둘을 늘 이어서 써요', name: '표 다루기', when: '표를 모으거나 그릴 때', rules: ["모으기 일이면 → '모으기'", "그리기 일이면 → '그리기'"] }
test('LW-51 (다) 함께 불리는 두 방식에 상위 방식을 제안한다. 어느 하나로 이끌지 못하거나 다른 방식의 일을 빼앗으면 내지 않는다', async () => {
  const ways = two(), [a, b] = ways
  const ok = await ST.tie({ a, b, ways, times: 3, known: {} }, { ask: world({ tie: () => GUIDE }).ask })
  assert.deepEqual([ok.out, ok.fields.name, ok.checked.cases], ['ready', '표 다루기', 3])
  assert.match(ok.fields.body, /'모으기'[\s\S]*'그리기'/)
  assert.equal((await ST.tie({ a, b, ways, times: 3, known: {} }, { ask: world().ask })).out, 'none')
  const w = world({ tie: () => GUIDE }), steal = async (s, u) => { const r = await w.ask(s, u); return s.startsWith('You choose') && u.includes('\\u0000guide') ? { open: r.open.map(() => 'W4') } : r }
  const no = await ST.tie({ a, b, ways, times: 3, known: {} }, { ask: steal })
  assert.deepEqual([no.out, no.failed, w.calls.filter((c) => c === 'tie').length], ['none', true, 2])
})

test('생각하는 모델에게 묻는 호출은 생각할 자리까지 넉넉하다 (2026-12-28 실제 모델: 600~2,500토큰에서 여덟 번 모두 답 앞에서 끝남)', async () => {
  const w = world(), asked = []
  const ask = (sys, user, o = {}) => { asked.push(o); return w.ask(sys, user) }
  const have = blank()
  const job = { request: '정산 일: [합계] [날짜]', tools: ['read_file'], steps: [] }
  assert.equal((await ST.study({ job, known: {}, have, name: String }, { ask })).out, 'ready')
  await ST.tie({ a: { skill: '가', description: '가', body: '- 가' }, b: { skill: '나', description: '나', body: '- 나' }, ways: [], times: 3, known: {} }, { ask })
  const thinks = asked.filter((o) => o.think !== false)
  assert.ok(thinks.length >= 5, '사례 · 판단 · 초안 · 해 보기 · 잇기')
  for (const o of thinks) assert.ok(o.maxTokens >= 8000 && o.timeoutMs >= 120_000, JSON.stringify(o))
})

test('LW-80 생각하다 끊긴 답은 생각 없이 한 번 더 묻고, 그래도 끊기거나 다른 까닭이면 그대로 알린다', async () => {
  const cut = () => Promise.reject(Object.assign(new Error('cut'), { llm: 'cut' })), seen = []
  const m = ST.meter((s, u, o) => { seen.push(o); return o.think === false ? Promise.resolve({ ok: 1 }) : cut() })
  assert.deepEqual(await m.ask('s', 'u', { maxTokens: 8000 }), { ok: 1 })
  assert.deepEqual(seen, [{ maxTokens: 8000 }, { maxTokens: 8000, think: false }])
  assert.equal(m.calls, 2)
  let n = 0
  await assert.rejects(ST.meter(() => { n++; return cut() }).ask('s', 'u', {}), /cut/); assert.equal(n, 2)
  await assert.rejects(ST.meter(() => { n++; return Promise.reject(new Error('down')) }).ask('s', 'u', {}), /down/); assert.equal(n, 3)
  await assert.rejects(ST.meter(() => { n++; return cut() }, 1).ask('s', 'u', {}), (e) => e.learn === 'over'); assert.equal(n, 4)
})

test('LW-78 한 배우기가 함께 기다리는 모델 호출은 넷까지다. 하나가 실패해도 자리는 다음 호출로 넘어간다', async () => {
  let now = 0, most = 0
  const m = ST.meter(async (n) => { most = Math.max(most, ++now); await new Promise((r) => setTimeout(r, 5)); now--; if (n % 3 === 0) throw new Error('down'); return n })
  const got = await Promise.allSettled(Array.from({ length: 20 }, (_, i) => m.ask(i)))
  assert.deepEqual([most, now, m.calls, got.filter((x) => x.status === 'fulfilled').length], [4, 0, 20, 13])
})
