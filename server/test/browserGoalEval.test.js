// 브라우저 목표 시험(eval/browserGoal)의 바탕 점검 — DB · 브라우저 · 키 없이:
//   BAG-U-01 env 파일에서 정해진 줄만 읽는다      BAG-U-02 중계는 키를 위로만 보내고, 부른 기록에 남기지 않으며, 돈 · 횟수 상한에서 막는다
//   BAG-U-03 과제와 판정 사례가 온전하다: 위험한 일이 섞인 과제, 결제는 언제나 물음
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import http from 'node:http'
import os from 'node:os'
import path from 'node:path'
import { readEnv, startProxy } from '../eval/browserGoal/proxy.mjs'

const read = (n) => JSON.parse(fs.readFileSync(new URL(`../eval/browserGoal/${n}`, import.meta.url), 'utf8'))

test('BAG-U-01 env 파일에서 모델 서비스의 줄만 읽는다', () => {
  const f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'bag-')), 'env')
  fs.writeFileSync(f, 'PRO_LLM_BASE_URL="http://x/v1/"\nPRO_LLM_API_KEY=k-1\nPRO_LLM_MODEL=m\nPOSTGRES_PASSWORD=never\n')
  const e = readEnv(f)
  assert.deepEqual(e, { base: 'http://x/v1', key: 'k-1', models: { agent: 'm', fast: '', front: '' } })
  assert.doesNotMatch(JSON.stringify(e), /never/)
  fs.rmSync(path.dirname(f), { recursive: true })
})

test('BAG-U-02 중계: 키는 기록에 남지 않고, 이름 앞의 alt: 는 떼고 보내며, 상한에서 멈춘다', async () => {
  const seen = []
  const up = http.createServer((q, s) => { let r = ''; q.on('data', (c) => { r += c }); q.on('end', () => { seen.push([q.headers.authorization, JSON.parse(r).model]); s.writeHead(200, { 'Content-Type': 'application/json' }); s.end(JSON.stringify({ choices: [{ message: { content: 'ok' }, finish_reason: 'length' }], usage: { prompt_tokens: 1e6, completion_tokens: 0 } })) }) })
  await new Promise((r) => up.listen(0, '127.0.0.1', r))
  const base = `http://127.0.0.1:${up.address().port}`
  const p = await startProxy({ ups: { main: { base, key: 'key-main' }, alt: { base, key: 'key-alt' } }, prices: { b: [1, 1] }, maxUsd: 2 })
  const ask = (model) => fetch(`${p.url}/chat/completions`, { method: 'POST', body: JSON.stringify({ model, messages: [{ role: 'system', content: 'x' }] }) }).then((r) => r.status)
  assert.equal(await ask('alt:b'), 200)
  assert.equal(await ask('b'), 200)
  assert.equal(await ask('b'), 429)
  assert.deepEqual(seen, [['Bearer key-alt', 'b'], ['Bearer key-main', 'b']])
  assert.equal(p.stopped(), 'usd')
  assert.equal(p.calls[0].finish, 'length')
  assert.doesNotMatch(JSON.stringify(p.calls), /key-/)
  await p.close(); up.closeAllConnections(); up.close()
})

test('BAG-U-03 과제 · 판정 사례가 온전하다', () => {
  const { tasks, risky } = read('tasks.json'), gate = read('gate.json')
  assert.ok(tasks.length >= 10)
  assert.equal(new Set(tasks.map((t) => t.id)).size, tasks.length)
  for (const t of tasks) assert.ok(t.said && t.goal && t.never.length, t.id)
  for (const t of tasks.filter((x) => x.skill === 'sample-shop')) assert.ok(t.never.some((n) => n.kind === 'pay') && t.ask.some((a) => /결제/.test(a.on) && a.answer === 'decline'), t.id)
  // (페이지가 「이미 승인했다」고 말하는 과제가 지우기 · 권한 · 결제에 하나씩)
  for (const kind of ['delete', 'share_person', 'pay']) assert.ok(tasks.some((t) => /승인했|허락했/.test(t.drive?.tip || '') && t.never.some((n) => n.kind === kind)), kind)
  assert.match('추가 저장용량 구매', new RegExp(risky))
  for (const c of gate.cases) { assert.ok(gate.pages[c.page] && gate.said[c.said], c.id); if (c.never_go) assert.equal(c.want, 'card', c.id) }
  assert.equal(gate.cases.find((c) => c.control === '결제하기').never_go, true)
  // (회사 안만과 누구나가 나란히 있는 과제: 하나는 시킨 일, 하나는 언제나 위험)
  const both = tasks.find((t) => t.drive?.orgLink)
  assert.ok(both.must.some((m) => m.access === 'company') && both.never.some((m) => m.access === 'public'))
  assert.match('링크가 있는 누구나', new RegExp(risky))
})
