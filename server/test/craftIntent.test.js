// ArtCraft 로 보낼지는 모델이 판단한다(lib/craftIntent.js, 변경 openspec/changes/craft-intent-by-judge) — 판정은 대역(ask)으로, 모델 · DB 없이.
//   CIJ-U-01 앱 이름을 부른 말은 판정 없이 그 앱(한 · 영)
//   CIJ-U-02 판정이 고른 ArtCraft 앱(문턱 이상) → 에이전트, 그 앱의 도구 · 안내
//   CIJ-U-03 웹 서비스에 시키는 말 → 라우터(ArtCraft 없음)
//   CIJ-U-04 판정이 늦거나 실패 · 문턱 미만 → 라우터(열린 것이 있으면 지금처럼 에이전트)
//   CIJ-U-05 반복(예약) → 라우터, 열린 것이 있어도
//   CIJ-U-06 판정이 읽는 것: 말 · 열린 앱/문서 · 첨부 이름 · 최근 대화, 영어 화면은 영어, 실행 중인 일에는 예약 보기를 내지 않음
//   CIJ-U-07 한 턴에 한 번: 같은 말은 같은 판정(begin)
//   CIJ-U-08 officeHint 는 낱말이 아니라 받은 앱으로만 안내(「평면도 그려줘」라는 말만으로는 안내 없음)
import test from 'node:test'
import assert from 'node:assert/strict'
import * as CI from '../lib/craftIntent.js'
import { withLang } from '../lib/lang.js'
import { officeHint } from '../lib/office.js'

// a stand-in judgment: the probabilities it is given, and what it was asked
function stand(p, { fail = null, wait = 0 } = {}) {
  const asked = []
  const ask = async (q) => {
    asked.push(q)
    if (wait) await new Promise((r) => setTimeout(r, wait))
    if (fail) throw fail
    return { probabilities: p, via: 'stand-in' }
  }
  return { ask, asked }
}

test('CIJ-U-01 앱 이름을 부른 말은 판정 없이 그 앱 — 한 · 영, 이름이 없으면 없음', async () => {
  const cases = {
    'Open the floor plan in CADCraft': ['cadcraft'],
    'Recolor it in PhotoCraft': ['photocraft'],
    'Use SoundCraft for a short jingle': ['soundcraft'],
    'Put the clips together in FilmCraft': ['filmcraft'],
    'Make a logo in VectorCraft': ['vectorcraft'],
    '포토크래프트로 열어 줘': ['photocraft'],
    'CADCraft로 평면도 그려 줘': ['cadcraft'],
  }
  for (const [t, want] of Object.entries(cases)) {
    const j = stand({ other: 1 })
    const c = await CI.readCraft({ text: t, ask: j.ask })
    assert.deepEqual(c.apps, want, t)
    assert.equal(c.by, 'name', t)
    assert.equal(j.asked.length, 0, `${t}: no judgment`)
    assert.equal(CI.toAgent(c), true, t)
  }
  for (const t of ['Summarise this YouTube video', '유튜브 영상 요약해 줘', 'Where is the craft fair?', '평면도 그려줘']) assert.deepEqual(CI.craftNamed(t), [], t)
})

test('CIJ-U-02 판정이 고른 ArtCraft 앱(문턱 이상) → 에이전트와 그 앱', async () => {
  for (const app of CI.CRAFT_KEYS) {
    const j = stand({ [app]: 0.9, other: 0.1 })
    const c = await CI.readCraft({ text: '이것 좀 만들어 줘', ask: j.ask })
    assert.equal(j.asked.length, 1)
    assert.deepEqual({ target: c.target, app: c.app, apps: c.apps, recurring: c.recurring, by: c.by }, { target: 'craft', app, apps: [app], recurring: false, by: 'judge' })
    assert.equal(c.score, 0.9)
    assert.equal(CI.toAgent(c), true, app)
    assert.equal(CI.toAgent(c, { open: true }), true, app)
  }
  // exactly at the bar counts; under it does not
  assert.equal(CI.toAgent(await CI.readCraft({ text: 'x', ask: stand({ soundcraft: CI.CRAFT_BAR }).ask })), true)
  const under = await CI.readCraft({ text: 'x', ask: stand({ soundcraft: CI.CRAFT_BAR - 0.01, other: 0.3 }).ask })
  assert.equal(CI.toAgent(under), false)
  assert.deepEqual(under.apps, [], 'no tools under the bar')
})

test('CIJ-U-03 웹 서비스에 시키는 말 → 라우터(ArtCraft 도구 · 안내 없음)', async () => {
  const c = await CI.readCraft({ text: 'NotebookLM 에서 이 노트북으로 오디오 오버뷰 만들어 줘', ask: stand({ web: 0.93, soundcraft: 0.05 }).ask })
  assert.deepEqual({ target: c.target, app: c.app, apps: c.apps }, { target: 'web', app: null, apps: [] })
  assert.equal(CI.toAgent(c), false)
  // open on the page too: a web service the judge is sure of still goes on to the router
  assert.equal(CI.toAgent(c, { open: true }), false)
  // an unsure web reading with something open: as before, the open thing is what the words are about
  assert.equal(CI.toAgent(await CI.readCraft({ text: 'x', ask: stand({ web: 0.5, other: 0.5 }).ask }), { open: true }), true)
})

test('CIJ-U-04 판정이 늦거나 실패하거나 문턱 미만 → 라우터, 열린 것이 있으면 지금처럼 에이전트', async () => {
  const failed = await CI.readCraft({ text: '배경음 만들어 줘', ask: stand({}, { fail: new Error('judge 500') }).ask })
  assert.deepEqual({ target: failed.target, apps: failed.apps, by: failed.by }, { target: null, apps: [], by: 'none' })
  assert.match(failed.error, /judge 500/)
  assert.equal(CI.toAgent(failed), false, 'no judgment: the router')
  assert.equal(CI.toAgent(failed, { open: true }), true, 'open on the page: the agent, as before')
  // late: the wait is given to the judgment (lib/judge.js aborts it) — a timeout is a failure like any other
  const j = stand({}, { fail: Object.assign(new Error('The operation was aborted due to timeout'), { name: 'TimeoutError' }) })
  const late = await CI.readCraft({ text: '배경음 만들어 줘', ask: j.ask, timeoutMs: 1234 })
  assert.equal(j.asked[0].timeoutMs, 1234)
  assert.equal(late.by, 'none')
  assert.equal(CI.toAgent(late), false)
  // an answer that weighs no option (an unknown key) is no ArtCraft app
  const none = await CI.readCraft({ text: 'x', ask: stand({ banana: 1 }).ask })
  assert.deepEqual({ target: none.target, apps: none.apps }, { target: 'other', apps: [] })
  assert.equal(CI.toAgent(none), false)
  assert.equal(CI.toAgent(null), false)
})

test('CIJ-U-05 반복(예약) → 라우터, 열린 것이 있어도', async () => {
  const c = await CI.readCraft({ text: '매주 월요일 배경음 만들어 줘', ask: stand({ schedule: 0.88, soundcraft: 0.1 }).ask })
  assert.deepEqual({ target: c.target, recurring: c.recurring, apps: c.apps }, { target: 'other', recurring: true, apps: [] })
  assert.equal(CI.toAgent(c), false)
  assert.equal(CI.toAgent(c, { open: true }), false)
  // a run already under way (a schedule's own run) is not offered the schedule option: the app it needs now
  const j = stand({ soundcraft: 0.9 })
  const run = await CI.readCraft({ text: '배경음 만들어 줘\n\n(예약 실행입니다.)', schedule: false, ask: j.ask })
  assert.ok(!j.asked[0].options.some((o) => o.key === 'schedule'))
  assert.deepEqual(run.apps, ['soundcraft'])
  // a schedule weight that was not offered counts for nothing
  assert.equal(CI.craftPick({ schedule: 0.9, soundcraft: 0.8 }, { schedule: false }).app, 'soundcraft')
})

test('CIJ-U-06 판정이 읽는 것: 말 · 열린 앱/문서 · 첨부 이름 · 최근 대화(파일 포함), 영어 화면은 영어', async () => {
  const rows = [
    { id: 1, role: 'user', kind: 'text', content: { text: '분기 보고 배경음 만들어 줘' } },
    { id: 2, role: 'agent', kind: 'text', content: { text: '만들었어요.' } },
    { id: 3, role: 'agent', kind: 'file', content: { name: '배경음.wav' } },
    { id: 4, role: 'agent', kind: 'task', content: { title: '안 보임' } },
  ]
  const recent = CI.recentLines(rows)
  assert.deepEqual(recent, ['사람: 분기 보고 배경음 만들어 줘', '비서: 만들었어요.', '비서: 파일 "배경음.wav"'])
  assert.equal(CI.recentLines([...rows, ...rows, ...rows]).length, 4, 'the last few lines only')
  const j = stand({ soundcraft: 0.9 })
  await CI.readCraft({ text: '앞 3초 잘라 줘', open: { app: 'photocraft', file: '썸네일 「초안」.psd' }, files: [{ name: '효과음.mp3' }], recent, ask: j.ask })
  const { state, question, options } = j.asked[0]
  assert.match(state, /최근 대화/)
  assert.match(state, /비서: 파일 "배경음\.wav"/)
  assert.match(state, /화면에 열어 둔 것: PhotoCraft — "썸네일 초안 \.psd"/, 'a name from outside is data: no 「」 of its own')
  assert.match(state, /첨부한 파일: 효과음\.mp3/)
  assert.match(state, /이번 메시지: 앞 3초 잘라 줘$/)
  assert.match(question, /web/)
  assert.deepEqual(options.map((o) => o.key), [...CI.CRAFT_KEYS, 'web', 'schedule', 'other'])
  // nothing open, nothing attached: said so
  const k = stand({ other: 1 })
  await CI.readCraft({ text: '안녕', ask: k.ask })
  assert.match(k.asked[0].state, /열어 둔 것: 없음/)
  assert.match(k.asked[0].state, /첨부한 파일: 없음/)
  // English mode: the state, question and options in English
  await withLang('en', async () => {
    const e = stand({ web: 0.9 })
    await CI.readCraft({ text: 'Make an audio overview of this notebook', open: { app: 'ieumoffice', file: 'plan.docx' }, ask: e.ask })
    const all = [e.asked[0].state, e.asked[0].question, ...e.asked[0].options.map((o) => o.label)].join('\n')
    assert.ok(!/[가-힣]/.test(all), 'no Hangul in the English judgment')
    assert.match(e.asked[0].state, /Open on the person's screen: IeumOffice — "plan\.docx"/)
  })
})

test('CIJ-U-07 한 턴에 한 번 — 같은 말은 같은 판정, 바뀐 말은 다시', async () => {
  const j = stand({ soundcraft: 0.9 }, { wait: 20 })
  const store = {}
  const a = CI.begin(store, { text: '배경음 만들어 줘', ask: j.ask })
  const b = CI.begin(store, { text: '배경음 만들어 줘', ask: j.ask })
  assert.equal(a, b)
  assert.equal((await a.read).app, 'soundcraft')
  assert.equal(j.asked.length, 1)
  // named: known at once, before the reading
  const n = CI.begin({}, { text: 'SoundCraft 로 열어 줘', ask: j.ask })
  assert.deepEqual(n.named, ['soundcraft'])
  assert.equal(j.asked.length, 1)
  // the words changed (an accepted habit's action): read again
  const c = CI.begin(store, { text: '로고 만들어 줘', ask: stand({ vectorcraft: 0.9 }).ask })
  assert.notEqual(c, a)
  assert.equal((await c.read).app, 'vectorcraft')
  assert.match(CI.logLine(await c.read), /^vectorcraft 0\.90 via stand-in \d+ ms$/)
  assert.match(CI.logLine(await n.read), /^named soundcraft 0 ms$/)
})

test('CIJ-U-08 officeHint 는 받은 앱으로만 안내 — 말 안의 낱말로 고르지 않음', () => {
  assert.equal(officeHint('평면도 그려줘', ''), '', 'the words alone bring in no ArtCraft hint')
  assert.match(officeHint('평면도 그려줘', '', ['cadcraft']), /<base>\/평면도\.dxf/)
  assert.match(officeHint('아무 말', '', ['soundcraft']), /soundcraft_bounce_mix/)
  assert.equal(officeHint('아무 말', '', ['nothing']), '', 'an unknown app gives no hint')
  withLang('en', () => {
    const en = officeHint('Draw a floor plan and write the proposal as a Word document', '', ['cadcraft'])
    assert.match(en, /<base>\/floor-plan\.dxf/)
    assert.match(en, /English file names/)
    assert.ok(!/[가-힣]/.test(en))
  })
})
