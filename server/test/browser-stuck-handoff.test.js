// 로그인 화면은 모델 답만이 아니라 페이지 구조로도 안다(change browser-stuck-handoff — 2026-12-14 녹화: 회사 게이트웨이 모델(Gateway)을 쓰는
// Lite 데스크톱 앱에서 가나정밀 로그인 화면이 볼트를 열지 못하고 「화면 내리기」 다섯 번 끝에 「같은 화면에서 멈춤」). 판정 모델의 실제 실패 모양
// (생각에 토큰을 다 써서 빈 답 · finish_reason length, 생각만 쓴 글, 제때 오지 않는 답, 자신 없는 답)을 흉내 낸 OpenAI 호환 서버로 —
// 네트워크 · DB · 브라우저 없이.
//   BSH-U-01 로그인 폼(계정 칸 + 비밀번호 칸): 판정이 답하지 않으면(빈 답 · 생각만 · 시간 넘김) 구조로 로그인 벽 — via 'structure'
//   BSH-U-02 자신 없는 답(0.7 미만)도 같다 — 확실한 「진행 가능」(ok) · 다른 벽은 판정 그대로
//   BSH-U-03 로그인 폼이 아닌 것: 비밀번호 칸만(PIN · 비밀번호 다시 확인), 계정 칸만(첫 단계 · 뉴스레터), 멀리 떨어진 검색 칸 — 판정에 맡긴다
//   BSH-U-04 로그인 폼에서 화면이 두 번 바뀌지 않으면 로그인 흐름 — 「같은 화면」(다섯 번)보다 먼저(SIGNIN_STALE < STUCK_TURNS)
//   (드라이브 루프 안의 흐름 — 보관함 카드 · 보관함 입력 · 「이 PC에서 보기」 뒤 「계속하기」 — 은 browser-local.test.js 의 BSH-I-* 가 진짜
//   데스크톱 앱 브라우저로 본다)
//   cd server && node --test test/browser-stuck-handoff.test.js
import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import http from 'node:http'

// what the judge model answers next: a function of the request body → { content, finish, delay }
let answer = () => ({ content: '' })
const seen = []
const server = http.createServer((req, res) => {
  let body = ''
  req.on('data', (d) => { body += d })
  req.on('end', async () => {
    const b = JSON.parse(body)
    seen.push(b)
    const a = answer(b)
    if (a.delay) await new Promise((r) => setTimeout(r, a.delay))
    if (res.destroyed) return
    res.writeHead(200, { 'Content-Type': 'application/json' })
    res.end(JSON.stringify({ choices: [{ message: { role: 'assistant', content: a.content }, finish_reason: a.finish || 'stop' }] }))
  })
})
// Gateway failures as production saw them (lib/browser.js gateModel's note: 15% of its judgments spent all 2,048 tokens thinking and gave
// no answer, 30% took 8 s or more)
const GATEWAY = {
  empty: () => ({ content: '', finish: 'length' }),
  thinking: () => ({ content: '<think>The page shows a sign-in form with an e-mail field and a password field. The task is to buy a box of water, so the agent', finish: 'length' }),
  late: () => ({ content: '{"key":"login_needed","confidence":0.95}', delay: 1500 }),
  unsure: () => ({ content: '{"key":"login_needed","confidence":0.55}' }),
  sureOk: () => ({ content: '{"key":"ok","confidence":0.92}' }),
  sureCheck: () => ({ content: '{"key":"human_check","confidence":0.9}' }),
}
let BR
before(async () => {
  await new Promise((r) => server.listen(0, '127.0.0.1', r))
  Object.assign(process.env, {
    PRO_LLM_BASE_URL: `http://127.0.0.1:${server.address().port}/v1`, PRO_LLM_API_KEY: 'test', PRO_LLM_FAST_MODEL: 'gateway', PRO_LLM_FRONT_MODEL: '',
    // (no judge server: straight to the model, as a desktop's server with the company gateway alone) · a short wait for the late answer
    PRO_JUDGE_URL: '', PRO_JUDGE_LLM_TIMEOUT_MS: '600',
  })
  BR = await import('../lib/browser.js')
})
after(() => server.close())

// shop's sign-in page, as the agent's look gives it (made up: the e-mail field, the password, the button — no values)
const shop = (extra = {}) => ({
  url: 'https://login.gana.example/login/login.pang?rtnUrl=https%3A%2F%2Fwww.gana.example%2F', title: '가나정밀', site: '가나정밀',
  text: '가나정밀 로그인 아이디(이메일) 비밀번호 자동로그인 아이디(이메일)/비밀번호 찾기 로그인 회원가입',
  els: [
    { i: 0, tag: 'a', text: '가나정밀' },
    { i: 1, tag: 'input', type: 'email', name: '아이디(이메일)', text: '' },
    { i: 2, tag: 'input', type: 'password', name: '비밀번호', text: '', secret: true },
    { i: 3, tag: 'input', type: 'checkbox', name: '자동로그인', text: '' },
    { i: 4, tag: 'button', text: '로그인' },
    { i: 5, tag: 'a', text: '회원가입' },
  ],
  fields: { password: true, signIn: true },
  ...extra,
})
const task = () => ({ goal: '가나정밀에서 1.5L 12개 박스 바로 구매까지 진행', stats: { wall_checks: [] }, secrets: new Set() })

test('BSH-U-01 로그인 폼 · 판정이 답하지 않음(빈 답 · 생각만 · 시간 넘김) → 구조로 로그인 벽', async () => {
  for (const how of ['empty', 'thinking', 'late']) {
    answer = GATEWAY[how]
    const t = task()
    const wall = await BR.judgeWall(shop(), t)
    assert.deepEqual(wall && { need: wall.need, site: wall.site, key: wall.key, via: wall.via }, { need: 'login', site: 'login.gana.example', key: 'login_needed', via: 'structure' }, how)
    assert.equal(t.stats.wall_checks.length, 1)
    assert.equal(t.stats.wall_checks[0].structure, true, `${how}: 판정 기록에 구조로 정했다고 남는다`)
    assert.equal(t.stats.wall_checks[0].p, 0)
  }
  // (the model was asked first, every time: the structure is what follows when no sure answer came)
  assert.ok(seen.length >= 3)
})

test('BSH-U-02 자신 없는 답은 구조로, 확실한 답은 판정 그대로(ok → 벽 아님 · 사람 확인 → captcha)', async () => {
  answer = GATEWAY.unsure
  assert.equal((await BR.judgeWall(shop(), task()))?.via, 'structure', '0.55 < 0.7')
  answer = GATEWAY.sureOk
  assert.equal(await BR.judgeWall(shop(), task()), null, '확실한 「진행 가능」은 판정대로(같은 화면이 되풀이되면 그때 로그인 흐름 — signInStuck)')
  answer = GATEWAY.sureCheck
  const w = await BR.judgeWall(shop(), task())
  assert.deepEqual([w?.need, w?.via], ['captcha', undefined])
  // a task with no sign-in walls to look for (needs without login_needed): nothing by structure
  answer = GATEWAY.empty
  assert.equal(await BR.judgeWall(shop(), task(), { refused: 'blocked' }), null)
})

test('BSH-U-03 로그인 폼이 아닌 화면은 구조로 정하지 않는다 — 판정이 답하지 않으면 예전처럼 에이전트가 진행', async () => {
  answer = GATEWAY.empty
  const only = (els, fields) => shop({ els, fields, text: '' })
  // a password field alone (a PIN, the password asked again before a change)
  const pin = only([{ i: 0, tag: 'input', type: 'password', text: '', secret: true }, { i: 1, tag: 'button', text: '확인' }], { password: true, signIn: false })
  // the account field alone (a first step that asks the e-mail · a newsletter box)
  const first = only([{ i: 0, tag: 'input', type: 'email', text: '' }, { i: 1, tag: 'button', text: '다음' }], { password: false, signIn: true })
  // a search box at the top, the password asked again far below it
  const far = only([{ i: 0, tag: 'input', type: 'text', name: '검색', text: '' }, ...[1, 2, 3, 4, 5].map((i) => ({ i, tag: 'a', text: `메뉴 ${i}` })),
    { i: 6, tag: 'input', type: 'password', text: '', secret: true }, { i: 7, tag: 'button', text: '확인' }], { password: true, signIn: false })
  for (const [name, snap] of [['pin', pin], ['first', first], ['far', far]]) {
    assert.equal(BR.signInForm(snap), false, name)
    assert.equal(await BR.judgeWall(snap, task()), null, name)
  }
  // an ID field marked by nothing, right before the password (Portal's id · pw): a sign-in form
  const portal = only([{ i: 0, tag: 'input', type: 'text', name: '아이디', text: '' }, { i: 1, tag: 'button', text: '지우기' }, { i: 2, tag: 'input', type: 'password', text: '', secret: true }, { i: 3, tag: 'button', text: '로그인' }], { password: true, signIn: false })
  assert.equal(BR.signInForm(portal), true)
  assert.equal(BR.signInForm(shop()), true)
  assert.equal(BR.signInForm(null), false)
})

test('BSH-U-04 로그인 폼에서 두 번 바뀌지 않으면 로그인 흐름 — 「같은 화면」(다섯 번)보다 먼저', () => {
  assert.equal(BR.SIGNIN_STALE, 2)
  assert.ok(BR.SIGNIN_STALE < BR.STUCK_TURNS)
})
