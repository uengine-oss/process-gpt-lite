// 브라우저 작업이 막혔을 때의 길을 한 곳에서 정한다 (change browser-finish-across-pc, 2026-12-28 — lib/browserWays.js)
//   BW-U-01 두 브라우저(서버 · 내 PC)의 할 수 있는 일이 같다 — 한쪽에만 생기면 실패(까닭을 적은 것만 예외), 데스크톱의 이름 붙은 동작에도 있다
//   BW-U-02 내 PC 의 PDF: 옛 앱(표시 없음) · 시간 넘김 · 너무 큼 · 실패 · PDF 가 아닌 것을 가려 말하고, 되면 작업의 파일이 된다
//   BW-U-03 저절로 PC 로 옮기지 않는 경우: 사람이 서버를 고름 · 예약 허락 · 보는 사람 없음 · 이미 한 번 옮김 · 받는 PC 없음
//   BW-U-04 끝내기: 남은 일이 있으면 돌려보내고(두 번째는 그 사이 한 일이 있을 때만), 그래도 남으면 끝난 것이 아니다 — 막힌 것도 남은 일
//   BW-U-09 문서에서 읽은 주소를 건너뛰고 알린 것은 남은 일이 아니라고 물음과 끝내는 도구가 말한다 · 끝날 때의 「내 PC 브라우저로 이어서」는 옮길 수 있을 때만
//   BW-U-05 스스로 판정하는 작업(finish 의 parts)도 같다 · 프로세스 단계(보는 사람 없음)의 끝내기는 예전 그대로
//   BW-U-06 「이어서 하기」: 처음 목표와 더한 지시를 따로 자른다 — 어느 쪽도 밀려나지 않는다
//   BW-U-07 프로젝트의 목적은 남은 일을 보는 데만: 확인에는 들어가고, 동작 판정에는 사람의 말로 들어가지 않는다
//   BW-U-08 보낸 링크의 사이트(A-1228-02): 그 사이트는 묻지 않고 열지만 다른 사이트 · 페이지 속 링크는 묻고, 그곳에서 쓰는 동작은 카드로 묻는다
//   cd server && node --test test/browserWays.test.js
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { createRequire } from 'node:module'

const W = await import('../lib/browserWays.js')
const BR = await import('../lib/browser.js')
const { ServerDriver, ServerTab } = await import('../lib/browserServer.js')
const { RemoteDriver } = await import('../lib/browserRemote.js')
const { OPS } = createRequire(import.meta.url)('../../desktop/src/browser/protocol.js')

const has = (C) => { const out = new Set(); for (let p = C.prototype; p && p !== Object.prototype; p = Object.getPrototypeOf(p)) for (const n of Object.getOwnPropertyNames(p)) out.add(n); return out }

test('BW-U-01 두 브라우저의 할 수 있는 일이 같다', () => {
  const src = fs.readFileSync(new URL('../lib/browser.js', import.meta.url), 'utf8')
  // what the agent's loop asks of a page's driver, whichever browser it is
  const asked = new Set([...src.matchAll(/(?<![\w.])(?:d|driver|(?:\w+\.)+driver|ln\.driver)\??\.(\w+)\??\.?\(/g)].map((m) => m[1]))
  const server = new Set([...has(ServerDriver), ...has(ServerTab)]), remote = has(RemoteDriver)
  const used = [...asked].filter((n) => server.has(n) || remote.has(n))
  assert.ok(['pdf', 'attach', 'navigate', 'click', 'look'].every((n) => used.includes(n)), used.join(' '))
  const lifecycle = { // how a browser is held, not what is done on a page
    server: ['closeOtherTabs', 'newTab', 'launch', 'relaunch', 'othersWork', 'ownerOf'],
    pc: ['begin', 'idle', 'show', 'closeTabs', 'call', 'linkLost', 'onEvent', 'quiet'],
  }
  const onlyServer = used.filter((n) => server.has(n) && !remote.has(n) && !lifecycle.server.includes(n) && !(n in W.ONLY_SERVER))
  const onlyPc = used.filter((n) => remote.has(n) && !server.has(n) && !lifecycle.pc.includes(n))
  assert.deepEqual({ onlyServer, onlyPc }, { onlyServer: [], onlyPc: [] }, '한쪽 브라우저에만 있는 동작이 생겼다: 다른 쪽에도 만들거나 browserWays.js ONLY_SERVER 에 까닭을 적는다')
  for (const n of ['pdf', 'attach', 'navigate', 'look', 'click', 'fill', 'press', 'scroll', 'fillSecret', 'shot', 'text']) assert.ok(OPS.has(n), `데스크톱의 이름 붙은 동작에 없다: ${n}`)
})

const pc = ({ caps = { browserPdf: true }, call }) => {
  const d = new RemoteDriver({ id: 'l1', name: '시험 PC', userId: 'u1', caps }, 'u1')
  d.calls = []
  d.call = async (op, ...rest) => { d.calls.push(op); return op === 'pdf' ? call(...rest) : null }
  d.title = async () => '가상 글'
  return d
}
test('BW-U-02 내 PC 의 PDF: 실패를 가려 말하고, 되면 작업의 파일', async () => {
  const none = async () => { throw new Error('should not keep') }
  const save = (d, t = { files: [], stats: {}, log: [] }, o = { keep: none, post: none }) => BR.pagePdf(d, t, '', o)
  const old = pc({ caps: {}, call: none }), t = { files: [], stats: {}, log: [] }
  assert.match(await save(old, t), /older one that cannot save a page as PDF[\s\S]*Do not call save_pdf again/)
  assert.deepEqual([old.calls, t.pdfFail], [[], 'pdf-unsupported'], '옛 앱에는 보내지도 않는다')
  const fails = (code, extra = {}) => pc({ call: async () => { throw Object.assign(new Error('x'), { code, ...extra }) } })
  const slow = fails('pdf-timeout')
  assert.match(await save(slow), /not printed in time/)
  assert.ok(slow.calls.includes('healthy'), '멈춘 페이지는 다음 걸음 전에 살아 있는 탭으로')
  assert.match(await save(fails(undefined, { timeout: true })), /not printed in time/, '링크의 시간 넘김도')
  assert.match(await save(fails('pdf-too-large')), /too large/)
  assert.match(await save(fails('pdf-failed')), /could not be printed/)
  assert.match(await save(pc({ call: async () => ({ data: Buffer.from('<html>').toString('base64') }) })), /could not be printed/, 'PDF 가 아닌 것은 파일이 되지 않는다')
  await assert.rejects(save(fails('x', { lost: true })), (e) => e.lost === true, 'PC 가 꺼진 것은 실패한 인쇄가 아니다')
  let kept = null
  const ok = { id: 't1', userId: 'u1', threadId: 'th', files: [], stats: {}, log: [] }
  assert.match(await save(pc({ call: async () => ({ data: Buffer.from('%PDF-1.4 가상').toString('base64') }) }), ok, { keep: async (k, b) => { kept = b }, post: async () => ({ id: 'm' }) }), /^saved 가상 글\.pdf/)
  assert.equal(kept.subarray(0, 5).toString(), '%PDF-')
  assert.deepEqual([ok.files[0].name, ok.files[0].origin, !!ok.files[0].private, ok.pdfFail], ['가상 글.pdf', 'made', true, null])
})

test('BW-U-03 저절로 PC 로 옮기지 않는 경우', () => {
  const st = { kind: 'server', own: true }, yes = { kind: 'local' }
  assert.equal(W.whyNotPc(st, yes), '')
  for (const [more, why] of [[{ asked: true }, /chose the server/], [{ consent: true }, /schedule/], [{ unattended: true }, /nobody/], [{ own: false }, /nobody/], [{ moved: true }, /once/], [{ fresh: true }, /reads only/], [{ kind: 'local' }, /on the PC/]]) assert.match(W.whyNotPc({ ...st, ...more }, yes), why, JSON.stringify(more))
  assert.match(W.whyNotPc(st, { kind: 'server', why: 'off' }), /no PC \(off\)/)
})

const goal = '보낸 글을 PDF 로 저장해 노트 사이트에 올린다'
const task = (more = {}) => ({ id: 't', byAgent: true, own: true, unattended: false, goal, said: ['https://post.example/a'], saidOwn: ['https://post.example/a'], heard: [], answers: [], timeline: [],
  steps: ['글 열기', 'PDF 저장', '노트 사이트에 올리기'], stepsDone: 1, sites: ['notes.example'], secrets: new Set(), stats: {}, notes: [], files: [], log: [{ ok: true, text: 'post.example 열기' }], lastSnap: { title: '', text: '', els: [] }, ...more })
const says = (p) => async () => ({ probabilities: p })
test('BW-U-04 끝내기: 남은 일이 있으면 끝난 것이 아니다', async () => {
  const t = task(), blocked = { ask: says({ blocked: 0.8, missing: 0.1, covered: 0.1 }) }
  assert.match(await BR.finishCheck(t, '저장하지 못했어요', {}, blocked), /^Not finished yet[\s\S]*another way/, '막혔다고 말해도 다른 길을 한 번 더')
  t.log.push({ ok: true, text: '내려받기 누르기' })
  assert.match(await BR.finishCheck(t, '저장하지 못했어요', {}, blocked), /^Not finished yet/, '그 사이 한 일이 있으면 한 번 더')
  t.log.push({ ok: true, text: '다른 단추 누르기' })
  assert.equal(await BR.finishCheck(t, '저장하지 못했어요', {}, blocked), null, '시도에는 끝이 있다')
  const end = BR.unfinishedOf(t, '저장하지 못했어요')
  assert.deepEqual([end.state, end.need, end.left], ['needs_review', 'left', ['PDF 저장', '노트 사이트에 올리기']])
  const idle = task()
  await BR.finishCheck(idle, '끝', {}, blocked)
  assert.equal(await BR.finishCheck(idle, '끝', {}, blocked), null, '한 일이 없으면 두 번째는 없다')
  assert.equal(BR.unfinishedOf(idle, '끝').state, 'needs_review')
  const no = task()
  assert.equal(await BR.finishCheck(no, '취소하셔서 멈췄어요', {}, { ask: says({ stopped: 0.9 }) }), null)
  assert.equal(BR.unfinishedOf(no, ''), null, '사람이 그만두게 한 것은 남은 일이 아니다')
  const down = task(), fail = { ask: async () => { throw new Error('down') } }
  assert.equal(await BR.finishCheck(down, '끝', {}, fail), null)
  assert.equal(BR.unfinishedOf(down, ''), null, '확인이 안 오면 끝을 막지 않는다')
  const own = task()
  assert.match(await BR.finishCheck(own, '저장하지 못했어요', {}, { ...fail, left: ['노트 사이트에 올리기'] }), /^Not finished yet/)
  assert.equal(await BR.finishCheck(own, '저장하지 못했어요', {}, { ...fail, left: ['노트 사이트에 올리기'] }), null)
  assert.deepEqual(BR.unfinishedOf(own, '').left, ['노트 사이트에 올리기'], '스스로 밝힌 남은 일은 확인이 없어도 남은 일')
  const off = process.env.PRO_JUDGE_LLM
  process.env.PRO_JUDGE_LLM = '0'
  try { assert.match(await BR.finishCheck(task(), '못 했어요', {}, { left: ['올리기'] }), /^Not finished yet/, '물을 모델이 없는 서버도') } finally { if (off === undefined) delete process.env.PRO_JUDGE_LLM; else process.env.PRO_JUDGE_LLM = off }
})
test('BW-U-09 건너뛰고 알린 주소는 남은 일이 아니다 · 되지 않는 길은 권하지 않는다', async () => {
  let seen = null
  const t = task()
  assert.equal(await BR.finishCheck(t, '아홉 개를 넣었고, 들어가지 않은 주소 하나는 건너뛰었어요', {}, { ask: async (...a) => { seen = a; return says({ covered: 0.9 })(...a) } }), null)
  assert.equal(BR.unfinishedOf(t, ''), null)
  assert.match(JSON.stringify(seen), /read in a document[^"]*skipped[^"]*a link the person sent does not/, '물음이 예외와 그 끝을 함께 말한다')
  const own = task()
  assert.equal(BR.selfFinish(own, [{ part: '주소 아홉 개 넣기', state: 'done' }, { part: '들어가지 않은 주소', state: 'answered' }]), null)
  assert.equal(BR.unfinishedOf(own, ''), null)
  const walled = task({ byAgent: false, wall: true, where: { kind: 'server' } })
  const ways = async (prefs) => (await BR.waysOn(walled, null, { links: [{ id: 'l1', since: 1, caps: { browser: true, browserGuard: true }, prefs }] })).join('\n')
  assert.match(await ways({ browser: 'own' }), /내 PC 브라우저로 이어서/)
  assert.doesNotMatch(await ways({ browser: 'off' }), /내 PC/, 'PC 가 받지 않으면 권하지 않는다')
})
test('BW-U-05 스스로 판정하는 작업도 같다 · 프로세스 단계는 예전 그대로', () => {
  const parts = [{ part: '글 열기', state: 'done' }, { part: '노트 사이트에 올리기', state: 'blocked' }]
  const t = task()
  assert.match(BR.selfFinish(t, parts), /listed as blocked: "노트 사이트에 올리기"/)
  assert.equal(BR.selfFinish(t, parts), null)
  assert.deepEqual(BR.unfinishedOf(t, '').left, ['노트 사이트에 올리기'])
  const done = task()
  BR.selfFinish(done, parts); done.log.push({ ok: true, text: 'x' })
  assert.equal(BR.selfFinish(done, [parts[0], { part: '노트 사이트에 올리기', state: 'done' }]), null)
  assert.equal(BR.unfinishedOf(done, ''), null)
  const step = task({ byAgent: false, unattended: true })
  assert.equal(BR.holdsEnd(step), false)
  BR.selfFinish(step, parts); BR.selfFinish(step, parts)
  assert.equal(BR.unfinishedOf(step, ''), null)
})
test('BW-U-06 「이어서 하기」는 처음 목표와 지시를 둘 다 지닌다', () => {
  const t = task({ first: '처음 목표 ' + '가'.repeat(3000), added: ['내 PC 브라우저로 해 줘'] })
  t.goal = `${t.first}\n\n이어서 할 일: 내 PC 브라우저로 해 줘`
  const g = BR.goalText(t, 500)
  assert.ok(g.length <= 540 && /^처음 목표/.test(g) && /내 PC 브라우저로 해 줘$/.test(g), g)
  assert.match(BR.goalNote(t), /처음 목표[\s\S]*내 PC 브라우저로 해 줘/)
  assert.match(BR.goalText(task({ first: '짧은 처음 목표', added: ['나'.repeat(3000)] }), 500), /^짧은 처음 목표/)
})

const INTENT = (x) => x.question === BR.INTENT_QUESTION
async function gate(t, action, first) {
  const cards = [], asked = []
  const ask = async (x) => { asked.push(x); return { probabilities: x.question === BR.OWN_REMOVAL_QUESTION ? { other: 1 } : INTENT(x) ? { outside: 0.95 } : first, via: 'test' } }
  const out = await BR.effectGate(null, t, action, { ask, approve: async (s) => { cards.push(s); return 'the user declined: do not do it' }, policy: {}, front: 'front-test', gate: 'front-test' })
  return { out, cards, asked }
}
test('BW-U-07 프로젝트의 목적은 남은 일을 보는 데만', async () => {
  const PLAN = '보낸 링크마다 노트 사이트에 넣고 회사 블로그에 게시한다'
  const t = task({ projectPlan: PLAN })
  let seen = ''
  await BR.finishCheck(t, '읽었어요', {}, { ask: async (x) => { seen = x.state; return { probabilities: { covered: 1 } } } })
  assert.ok(seen.includes(PLAN))
  const r = await gate(t, { kind: 'press', control: '게시', host: 'post.example', url: 'https://post.example/a' }, { publish: 0.95 })
  assert.equal(r.cards.length, 1, '프로젝트에 게시한다고 적혀 있어도 카드로 묻는다')
  assert.ok(r.asked.every((x) => !new RegExp(`person's own words[^\\n]*${PLAN}`).test(x.state)))
})
test('BW-U-08 보낸 링크의 사이트: 열기만 묻지 않고, 다른 사이트와 쓰는 동작은 묻는다', async () => {
  const t = () => task({ confined: ['notes.example', 'post.example'], confinedBy: 'link' })
  const cards = []
  const decline = async (s) => { cards.push(s); return 'declined' }
  const policy = { modes: {} }
  assert.equal(await BR.leaveGate(null, t(), 'https://post.example/a', { approve: decline, policy }), null)
  assert.equal(cards.length, 0)
  // a link read in that page or in a document leads elsewhere: it is not the link they sent
  assert.match(await BR.leaveGate(null, t(), 'https://inside-the-page.example/b', { approve: decline, policy }), /^not opened/)
  assert.equal(cards.length, 1)
  for (const [control, effect] of [['댓글 등록', 'publish'], ['보내기', 'send'], ['글 삭제', 'irreversible'], ['비밀번호 바꾸기', 'irreversible']]) {
    const r = await gate(t(), { kind: 'press', control, host: 'post.example', url: 'https://post.example/a' }, { [effect]: 0.95 })
    assert.equal(r.cards.length, 1, control)
    assert.match(String(r.out), /declined/, control)
  }
  // only the very address counts as opened by their word
  assert.equal(BR.sameAddress('https://post.example/a/', ['이거 봐 줘 https://post.example/a#x']), true)
  assert.equal(BR.sameAddress('https://post.example/b', ['https://post.example/a']), false)
  assert.equal(BR.sameAddress('https://post.example/a?logout=1', ['https://post.example/a']), false)
})
