// 늦게 뜨는 메뉴 · 승인 판단 한 번 더(change browser-late-menu-flicker, 스펙 browser-handoff 「늦게 뜨는 메뉴를 기다렸다가 고른다」):
// 실제 Chromium, 지어낸 사이트(test/fixtures/lateMenu.mjs — 「도구 → 더보기 → Deep Research」가 300~1500 ms 늦게 뜬다), 대본대로 움직이는 모델.
// 2026-12-20 Gemini 녹화: 눌러서 목록을 연 직후(0.5초) 화면을 읽어 「Deep Research」가 없다고 보고 포기했다.
//   - 모델은 화면에 있는 것만 보고 고른다(대본: 항목이 보이면 누르고, 안 보이면 못 찾았다고 끝낸다 — 예전 동작이 하던 판단 그대로)
//   - 300 · 800 · 1500 ms 늦게 뜨는 항목을 모두 고른다 / 끝내 안 뜨는 사이트는 길게 붙들지 않고 못 찾았다고 끝낸다
//   - 시스템 프롬프트에 「못 찾았다고 하기 전에 다시 읽고 · 다시 열고 · 스크롤 · 더보기」가 있다
import test, { before, after } from 'node:test'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import http from 'node:http'
import path from 'node:path'
import fs from 'node:fs'
import { startLateMenu } from './fixtures/lateMenu.mjs'
process.env.PRO_BROWSER_PRIVATE_ALLOW ??= '127.0.0.1,localhost'

const scripts = {}
const bodies = []
const snapOf = (body) => {
  const last = [...body.messages].reverse().find((m) => m.role === 'user' && typeof m.content === 'string' && m.content.startsWith('{'))
  return JSON.parse(last.content.split('\n')[0])
}
const idOf = (body, text) => snapOf(body).els.find((e) => e.text === text)?.i
const llm = http.createServer((req, res) => {
  let raw = ''
  req.on('data', (c) => { raw += c })
  req.on('end', () => {
    const body = JSON.parse(raw)
    bodies.push(body)
    let message
    if (body.logprobs) message = { role: 'assistant', content: 'A' }
    else if (body.response_format) message = { role: 'assistant', content: JSON.stringify({ title: '메뉴 작업', steps: ['도구 열기', '더보기', 'Deep Research 고르기'] }) }
    else {
      const goal = /Goal: (.*)/.exec(body.messages[0].content)?.[1] || ''
      const s = scripts[goal]
      const move = s.moves[Math.min(s.i++, s.moves.length - 1)]
      const [name, given] = typeof move === 'function' ? move(body) : move
      // (one model for the work and its judgments: finish says itself how each part of the goal stands — lib/browserSelfCheck.js)
      const args = name === 'finish' ? { parts: [{ part: goal, state: 'done' }], ...given } : given
      message = { role: 'assistant', content: null, tool_calls: [{ id: 'call_' + crypto.randomUUID().slice(0, 8), type: 'function', function: { name, arguments: JSON.stringify(args) } }] }
    }
    res.writeHead(200, { 'Content-Type': 'application/json' })
    res.end(JSON.stringify({ choices: [{ message }] }))
  })
})
await new Promise((r) => llm.listen(0, '127.0.0.1', r))
process.env.PRO_LLM_BASE_URL = `http://127.0.0.1:${llm.address().port}`
process.env.PRO_LLM_API_KEY = 'test'
process.env.PRO_JUDGE_URL = ''

const browser = await import('../lib/browser.js')
const { q, pool } = await import('../lib/supa.js')

const user = crypto.randomUUID()
let site, threadId
before(async () => {
  site = await startLateMenu()
  ;[{ id: threadId }] = await q(`insert into pro_threads(user_id,kind,title) values ($1,'project','late menu test') returning id`, [user])
})
after(async () => {
  await browser.close(user)
  await site.close()
  llm.close()
  await q('delete from pro_threads where user_id=$1', [user])
  await pool.end()
  fs.rmSync(path.join(browser.PROFILES, user), { recursive: true, force: true })
})

// the model's script: 도구 → 더보기 → (Deep Research on the screen? press it : say it is not there) → (chosen? done : failed)
const menuScript = () => [
  (b) => ['click', { i: idOf(b, '도구') }],
  (b) => ['click', { i: idOf(b, '더보기') }],
  (b) => { const i = idOf(b, 'Deep Research'); return i != null ? ['click', { i }] : ['finish', { summary: 'NOT FOUND: Deep Research is not in the menu' }] },
  (b) => ['finish', { summary: /선택됨: Deep Research/.test(snapOf(b).text) ? 'CHOSEN' : 'NOT CHOSEN' }],
]
const run = (goal, query) => {
  scripts[goal] = { i: 0, moves: menuScript() }
  return browser.runBrowserTask({ userId: user, threadId, goal, startUrl: `${site.url}${query}`, files: [] })
}

for (const ms of [300, 800, 1500]) {
  test(`목록을 연 뒤 ${ms} ms 늦게 뜨는 「Deep Research」를 기다렸다가 고른다`, async () => {
    const r = await run(`늦게 뜨는 메뉴 ${ms}`, `?ms=${ms}`)
    assert.equal(r.state, 'done', JSON.stringify(r))
    assert.match(r.summary, /CHOSEN/, `${ms} ms 늦은 항목을 못 골랐다: ${r.summary}`)
    assert.ok((r.stats.settles || 0) >= 2, '누른 뒤 화면이 자리 잡길 기다리지 않았다')
    assert.ok(r.stats.settles_opened >= 1, '목록이 열린 것을 알아보지 못했다')
  })
}

test('끝내 뜨지 않는 항목은 길게 붙들지 않는다 — 못 찾았다고 끝난다(한도 안에서)', async () => {
  const t0 = Date.now()
  const r = await run('끝내 안 뜨는 메뉴', '?never=1')
  assert.equal(r.state, 'done', JSON.stringify(r))
  assert.match(r.summary, /NOT FOUND/)
  assert.ok(Date.now() - t0 < 20000, `${Date.now() - t0} ms`)
})

test('시스템 프롬프트: 목록에 없다고 포기하기 전에 다시 읽고 · 다시 열고 · 스크롤 · 「더보기」를 본다 (사이트 이름 · 낱말 목록 없음)', () => {
  const sys = bodies.find((b) => !b.response_format && !b.logprobs)?.messages[0].content || ''
  assert.match(sys, /do not conclude it is missing or give up/)
  assert.match(sys, /look at the page again once, open the menu again or scroll inside it/)
  const rule = sys.split('\n').find((l) => /do not conclude it is missing/.test(l)) || ''
  assert.doesNotMatch(rule, /Gemini|Deep Research|google/i, '사이트 이름을 규칙에 넣지 않는다')
})
