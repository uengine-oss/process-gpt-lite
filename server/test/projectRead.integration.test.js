// 「목표 정하기」의 전체 읽기와 「다시 읽기」(change goals-board, 갈래 A) — 실제 DB · 실제 문서 파일, 모델은 가짜. 사람 · 회사 · 문서는 지어낸 것이다(eval/goalsStart/rooms.mjs).
//   GB-J-01 계약으로 시작한 프로젝트: 목적은 계획서의 결과 · 뒤쪽 표와 그림 속 일정의 과제와 날짜가 자리와 함께 · 계약은 「일」 줄의 앞 단계 · 다른 날짜는 둘 다 · 그대로 정할 수 있다
//   GB-J-02 문서 하나만 바꾸고 다시 읽으면 바뀐 조각만 모델에 간다 · 메시지가 지워지면 그 조각도 · 30일 안 쓴 것도 · 남의 기억은 쓰지 않는다
//   GB-J-03 못 보는 자료: 깨진 파일 · 모르는 형식 · 큰 파일 · 읽지 못한 그림이 이름과 까닭으로 · 나머지로 초안이 온다
//   GB-J-08 PDF: 그림이 있는 쪽만 번호로 읽고, 읽지 못한 쪽은 남긴다
//   GB-J-04 상한: 조각 · 문서 · 그림 · 시간 — 넘은 것은 limit 으로 남고 초안은 온다 · 다음에 다시 읽으면 남은 것만
//   GB-J-05 읽다가 멈춘 서버: 다른 서버가 읽은 조각을 다시 부르지 않고 잇는다
//   GB-J-06 정한 뒤의 다시 읽기: 정하기 전에는 409 · 새로 찾은 것만 · 빈 칸만 채우고 덮어쓰지 않는다 · 아무것도 저장하지 않는다 · 고른 것만 저장된다
//   GB-J-07 읽기의 답을 못 쓰게 내거나 에이전트의 모델이 답하지 않으면, 지어낸 초안이 아니라 까닭이 온다 · 읽은 것은 남아 다시 하면 이어서 한다
// 읽고 판단하는 것은 가짜 에이전트다(eval/goalsStart/fakeAgent.mjs — 진짜 도구를 부른다). 도구의 권한과 멈춤 · 이어 하기는 test/projectGoalAgent.integration.test.js
// Run: cd server && node --test --test-concurrency=1 --test-timeout=120000 test/projectRead.integration.test.js  (needs a database with 107)
import test, { after } from 'node:test'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import { execFileSync } from 'node:child_process'

const TENANT = `goalread-test-${crypto.randomBytes(3).toString('hex')}`
delete process.env.PRO_TENANT_FROM_HEADER
Object.assign(process.env, { PRO_BACKGROUND: '0', PRO_TENANT_ID: TENANT, PRO_TENANT_HOSTS: '', PRO_ONTOLOGY_BOLT_URL: '', PRO_CONTEXT_ROUTER_URL: '', PRO_LLM_BASE_URL: 'http://127.0.0.1:9/v1', PRO_LLM_API_KEY: 'test', PRO_LLM_KEYS: 'off' })
const { q, pool } = await import('../lib/supa.js')
const { partOf, breaks } = await import('./fixtures/goalsModel.mjs')
const { ROOMS, put, plan, pdf } = await import('../eval/goalsStart/rooms.mjs')
const { fakeAgent } = await import('../eval/goalsStart/fakeAgent.mjs')
const { readAnswer, mergeAnswer, placesOf, plannedLine, PICTURE_TEXT } = await import('../eval/goalsStart/fakeReader.mjs')
const poppler = (() => { try { execFileSync('pdftotext', ['-v'], { stdio: 'ignore' }); return true } catch { return false } })()
const RD = await import('../lib/projectRead.js'), PG = await import('../lib/projectGoals.js'), J = await import('../lib/projectGoalJobs.js'), PB = await import('../lib/projectBoard.js')
const skip = !(await q('select 1 from pro_project_read_chunks limit 1').then(() => true, () => false)) && 'no database'
const { rules: R } = await PG.goalsSkill(), K = R.read, was = { ...K }

// ---- the model: it reads by the made-up projects' fixed form; what it was asked, by the name of the answer's shape ----
const KPI = { name: '', unit: '', base: null, target: null, now: null, direction: 'up' }, CHECK = (w, i) => `${w.ko} ${i + 1}단계 확인`
const WHOLE = { goals: [{ id: 'g1', wire: 'result', milestone: '', kpi: KPI }], wires: Object.fromEntries(R.wires.map((w) => [w.key, { about: `${w.ko}의 뜻`, sources: [], levels: w.levels.ko.map((_, i) => [CHECK(w, i)]) }])), custom: null, stakeholders: [], targets: [], evidence: [] }
const model = { seen: [], answer: null }
const firstOf = (text) => { const at = (re) => { const m = re.exec(text); return { from: m?.[1] || '', quote: m?.[2] || '' } }
  const contract = at(/^\[(c[\d.]+)\] 대화: (.*도장은.*)$/m), aim = at(/^\[(c[\d.]+)\] [^:]*: (감사에 필요한.*)$/m)
  // (a model that takes the contract for the purpose, whatever it was told)
  return { purpose: { text: '용역 계약을 맺는다', ...contract, question: '' }, goals: [{ title: '계약서에 도장을 찍는다', ...contract, success: { text: '', from: '', quote: '', question: '' }, kpi: KPI }, { title: '품질 기록을 10분 안에 찾는다', ...aim, success: { text: '', from: '', quote: '', question: '무엇을 보나요?' }, kpi: KPI }].filter((g) => g.from), asks: [{ id: 'decider', answer: '', from: '', quote: '', question: '누가 정하나요?', hint: '' }] } }
const call = async (_sys, text, { schema: s } = {}) => {
  const label = s?.name.replace('goals_', '') || 'read'
  model.seen.push({ label, text })
  const own = await model.answer?.(label, text)
  if (own) return own
  const x = label === 'read' ? readAnswer(text) : label === 'merge' ? mergeAnswer(text) : label === 'start' ? firstOf(text) : label === 'new' ? { same: [], place: [] }
    : label === 'frame' ? { ...partOf(WHOLE, s.name, s.schema), ...(s.schema.properties.steps ? { steps: placesOf(s.schema) } : {}) } : plannedLine(text, s.schema, partOf(WHOLE, s.name, s.schema))
  if (label !== 'frame') assert.equal(breaks(x, s.schema), '', label)
  return x
}
const count = (label) => model.seen.filter((c) => c.label === label).length
const users = []
after(async () => {
  await J._test.idle()
  if (!skip) {
    for (const u of users) {
      await q('delete from pro_messages where thread_id in (select id from pro_threads where user_id=$1)', [u.id])
      for (const t of ['pro_threads', 'pro_team_members', 'users']) await q(`delete from ${t} where ${t === 'users' ? 'id' : 'user_id'}=$1`, [u.id])
    }
    assert.equal((await q('select count(*)::int as n from pro_project_read_chunks where tenant_id=$1', [TENANT]))[0].n, 0, '프로젝트를 지우면 읽은 기억도 사라진다')
    await q('delete from pro_project_call_log where tenant_id=$1', [TENANT])
    await q('delete from tenants where id=$1', [TENANT]).catch(() => {})
  }
  await pool.end()
})
async function setup(name = 'contract', change = () => {}) {
  const u = { id: crypto.randomUUID() }
  users.push(u)
  await (await import('../lib/tenant.js')).ensureTenantRow(TENANT).catch(() => {})
  await q('insert into users (id, email, username, tenant_id) values ($1,$2,$3,$4)', [u.id, `pro-gr-${u.id.slice(0, 8)}@lite.example`, '정하윤', TENANT])
  await q('insert into pro_team_members (tenant_id, user_id, added_by) values ($1,$2,$2) on conflict do nothing', [TENANT, u.id])
  const room = await ROOMS[name]()
  await change(room)
  const at = await put({ q, userId: u.id }, room), looks = []
  Object.assign(K, was); Object.assign(model, { seen: [], answer: null })
  J._test.set({ call, agent: fakeAgent(call), deps: { bytes: at.bytes, look: async () => { looks.push(1); return PICTURE_TEXT } } })
  return { u, room, looks, tid: at.threadId, cards: at.cards, bytes: at.bytes }
}
async function over({ u, tid }) { for (let i = 0; i < 1200; i++) { const { job } = await J.read(u.id, tid); if (['done', 'failed'].includes(job?.status)) { await J._test.idle(); return job } await new Promise((ok) => { setTimeout(ok, 15) }) } throw new Error('not over') }
const go = async (x, body = { kind: 'start', fresh: true }) => { model.seen = []; await J.enqueue(x.u.id, x.tid, body); return over(x) }
const draftOf = (r) => ({ kind: 'draft', purpose: r.purpose.text, goals: r.goals.map((g) => ({ ...g, success: g.success.text })), answers: [] })
const chunks = (tid) => q('select source, fp, found, message_ids, used_at from pro_project_read_chunks where project_id=$1 order by created_at', [tid])

test('GB-J-01 계약으로 시작한 프로젝트', { skip }, async () => {
  const x = await setup(), j = await go(x), r = j.result
  assert.equal(j.status, 'done', JSON.stringify(j.error))
  assert.deepEqual([r.purpose.evidence.name, r.purpose.evidence.kind, r.purpose.text.includes('10분')], ['추진계획서.docx', 'file', true], '모델이 계약을 골라도, 합칠 때 가른 것이 이긴다')
  assert.deepEqual(r.goals.map((g) => g.title), ['품질 기록을 10분 안에 찾는다'], '준비하는 일은 목표가 아니다')
  assert.deepEqual([r.read.messages, r.read.files, r.read.reused, r.unread, r.parts], [22, 4, 0, [], undefined])
  assert.equal(r.read.chunks, count('read'))
  assert.deepEqual(r.conflicts.map((c) => [c.title, c.dates.map((d) => [d.due, d.from.name]).sort()]), [['모의 감사를 한다', [['2027-04-16', '추진계획서.docx'], ['2027-04-23', '착수회의록.md']]]])
  const start = model.seen.find((c) => c.label === 'start').text
  assert.ok(start.includes('준비하는 일(목적이 아니라') && start.includes('사용자 교육') && !start.includes('가온식품 쪽에 보낼 용역 계약서 초안을 만들어 줘. 발주처 양식에 맞춰서. ['), '첫 화면은 정리한 것을 보고 쓴다')
  // on to the board
  const d = await go(x, draftOf(r)), { ops } = d.result
  assert.deepEqual([d.status, count('read'), d.result.missing, d.result.unplaced, d.result.parts, d.input.first.parts], ['done', 0, [], [], undefined, undefined], '다시 읽지 않는다')
  const add = (t) => ops.find((o) => o.op === 'add_check' && o.text.startsWith(t))
  assert.deepEqual(ops.filter((o) => o.op === 'add_initiative').map((o) => o.title), ['원료 입고 기록 전산화', '공정 점검표 전산화', '온도 이상 알림', '감사 보고서 자동 작성'])
  const table = add('태블릿 입력 화면을 만든다'), pic = add('사용자 교육'), seal = add('가온식품 쪽에 보낼')
  assert.deepEqual([table.starts, table.due, table.assignee.text, table.from.name, table.from.place, table.initiative], ['2027-02-08', '2027-03-05', '개발사', '추진계획서.docx', '표 1', 'new:i2'], '뒤쪽 표')
  assert.deepEqual([pic.starts, pic.due, pic.from.name, pic.from.place], ['2027-04-26', '2027-05-07', '일정.pptx', '2쪽 그림'], '그림 속 일정')
  assert.deepEqual([seal.wire, seal.level, !!seal.found], ['work', 1, true], '계약은 「일」 줄의 앞 단계')
  assert.ok(!('due' in add('모의 감사를 한다')) && add('모의 감사를 한다').text.includes('2027-04-16') && add('모의 감사를 한다').text.includes('2027-04-23'), '다른 날짜는 고르지 않고 둘 다')
  assert.ok(x.room.tasks.every((t) => t.also || ops.some((o) => o.op === 'add_check' && o.due === t.due)), '과제의 날짜가 모두 보드에 있다')
  // as it is, it can be set
  await PG.put(x.u.id, x.tid, { doc: { goals: d.result.draft.goals.map((g) => ({ ...g, wire: null })), stakeholders: [] }, board: { ops }, baseId: null, purpose: r.purpose.text })
  const b = await PB.readFor(x.u.id, x.tid), at = b.wires.flatMap((w) => w.levels.flatMap((l) => l.checks))
  assert.deepEqual([b.initiatives.length, b.wires.find((w) => w.key === 'work').level, at.find((c) => c.text === table.text).from.place], [4, 0, '표 1'])
})

test('GB-J-02 바뀐 조각만 다시 읽는다', { skip }, async () => {
  const x = await setup(), n = (await go(x)).result.read.chunks
  assert.equal((await chunks(x.tid)).length, n + 1, '조각들과 그림')
  let j = await go(x)
  assert.deepEqual([count('read'), count('merge'), j.result.read.reused, x.looks.length], [0, 1, n, 1], '바뀐 것이 없으면 읽지 않는다')
  x.room.files.find((f) => f.name === '추진계획서.docx').buf = await plan([['원료 입고 기록 전산화', '입고 때 적는 항목을 정한다', '품질보증팀', '2027-01-13', '2027-01-26']])
  j = await go(x)
  assert.ok(count('read') === 1 && model.seen[0].text.includes('2027-01-26') && j.result.read.reused === j.result.read.chunks - 1, `${count('read')}`)
  assert.ok(!JSON.stringify(await chunks(x.tid)).includes('2027-03-05'), '바뀌기 전의 조각은 남지 않는다')
  // a message deleted: what was read with it goes, and it is not told any more
  const [m] = await q(`delete from pro_messages where thread_id=$1 and content->>'text' like '%도장은%' returning id::text`, [x.tid])
  await J._test.sweep()
  assert.ok(!(await chunks(x.tid)).some((c) => c.message_ids.includes(m.id)) && !JSON.stringify(await chunks(x.tid)).includes('도장은'))
  j = await go(x)
  assert.ok(count('read') === 1 && !JSON.stringify(j.result).includes('도장은'))
  // someone else's reading is not used, and what no one used for a month goes
  await q(`update pro_project_read_chunks set user_id=$2 where project_id=$1`, [x.tid, crypto.randomUUID()])
  await go(x)
  assert.ok(count('read') > 5)
  await q(`update pro_project_read_chunks set used_at = now() - interval '31 days' where project_id=$1`, [x.tid])
  await J._test.sweep()
  assert.equal((await chunks(x.tid)).length, 0)
})

test('GB-J-03 볼 수 없는 자료는 이름과 까닭으로', { skip }, async () => {
  const x = await setup('contract', (room) => { room.files.push({ name: '깨진.docx', buf: Buffer.from('zip 이 아니다') }, { name: '영상.mp4', buf: Buffer.alloc(9) }, { name: '큰것.pdf', buf: Buffer.alloc(9) }, { name: '사라진.docx', buf: null, size: 1 }) ; room.files.at(-1).buf = Object.assign(Buffer.alloc(1), {}) })
  await q(`update pro_messages set content = content || '{"size": 99000000}' where id=$1`, [x.cards['큰것.pdf']])
  x.room.files.at(-1).buf = null
  J._test.set({ call, agent: fakeAgent(call), deps: { bytes: x.bytes, look: async () => { throw new Error('no picture') } } })
  const j = await go(x)
  assert.equal(j.status, 'done')
  assert.deepEqual(j.result.unread.map((u) => [u.name, u.why, u.place || '']).sort(), [['깨진.docx', 'open', ''], ['사라진.docx', 'open', ''], ['영상.mp4', 'kind', ''], ['일정.pptx', 'picture', '2쪽 그림'], ['큰것.pdf', 'limit', '']].sort())
  assert.equal(j.result.goals.length, 1, '나머지로 초안이 온다')
})

test('GB-J-08 PDF 의 그림 쪽', { skip: skip || (!poppler && 'poppler 가 없다') }, async () => {
  const x = await setup('license', (room) => { room.files = [{ name: '일정.pdf', buf: pdf([{ text: 'Words only' }, { text: 'Schedule', picture: true }, { text: 'Another', picture: true }]) }] }), asked = []
  let busy = 0
  const pdfPages = async (buf, o) => { assert.ok(Buffer.isBuffer(buf)); asked.push(o.pages); if (!busy++) throw Object.assign(new Error('busy'), { code: 'busy' }); return { read_pages: [2], text: `[2쪽]\n${PICTURE_TEXT}` } }
  J._test.set({ call, agent: fakeAgent(call), deps: { bytes: x.bytes, pdfPages } })
  const was = RD.WAIT.ms; RD.WAIT.ms = 5
  let j
  try { j = await go(x) } finally { RD.WAIT.ms = was }
  assert.deepEqual([asked, j.result.unread], [['2,3', '2,3'], [{ name: '일정.pdf', why: 'picture', place: '3쪽' }]], '그림이 있는 쪽만 · 자리가 없으면 기다렸다가')
  const d = await go(x, draftOf({ ...j.result, goals: [{ title: '일정을 지킨다', success: { text: '' } }] })), at = d.result.ops.find((o) => o.text?.startsWith('사용자 교육'))
  assert.deepEqual([at.due, at.from.name, at.from.place], ['2027-05-07', '일정.pdf', '2쪽'])
})

test('GB-J-04 상한에 걸린 것은 남기고, 초안은 온다', { skip }, async () => {
  const x = await setup(), { endMs } = R.agent
  Object.assign(K, { chunks: 3, pictures: 0 })
  let j = await go(x)
  assert.deepEqual([j.status, count('read'), j.result.read.chunks], ['done', 3, 3])
  const left = j.result.unread
  assert.ok(left.every((u) => u.why === 'limit') && left.some((u) => u.name === '일정.pptx' && u.place === '2쪽 그림') && left.some((u) => u.name === '대화' || u.name === '추진계획서.docx'), JSON.stringify(left))
  Object.assign(K, was)
  j = await go(x)
  assert.deepEqual([j.result.read.reused, j.result.unread], [3, []], '읽지 못한 것만 이어 읽는다')
  Object.assign(K, { files: 2 })
  assert.deepEqual((await go(x)).result.unread.map((u) => [u.name, u.why]).sort(), [['용역계약서_초안.docx', 'limit'], ['추진계획서.docx', 'limit']].sort(), '새 문서부터')
  await q('delete from pro_project_read_chunks where project_id=$1', [x.tid])
  Object.assign(K, was); R.agent.endMs = R.agent.totalMs
  j = await go(x)
  R.agent.endMs = endMs
  assert.deepEqual([count('read'), j.error.code], [0, 'timeout'], '읽을 시간이 없었으면 빈 화면을 만들지 않는다')
})

test('GB-J-05 읽다가 멈춘 서버의 일을 잇는다', { skip }, async () => {
  const x = await setup()
  let frees = [], hold = true
  model.answer = (label) => (label === 'read' && hold && count('read') > 4 ? new Promise((ok) => { frees.push(ok) }).then(() => null) : null)
  await J.enqueue(x.u.id, x.tid, { kind: 'start' })
  for (let i = 0; i < 300 && frees.length < 4; i++) await new Promise((ok) => { setTimeout(ok, 15) })
  const kept = (await chunks(x.tid)).filter((c) => Array.isArray(c.found)).length, before = model.seen.map((c) => c.text)
  assert.equal(kept, 4)
  await q(`update pro_project_goal_jobs set worker='gone', lease_until=now() - interval '1 second' where project_id=$1`, [x.tid])
  hold = false
  model.seen = []
  await J.tick()
  let j
  for (let i = 0; i < 600; i++) { ({ job: j } = await J.read(x.u.id, x.tid)); if (['done', 'failed'].includes(j.status)) break; await new Promise((ok) => { setTimeout(ok, 15) }) }
  assert.deepEqual([j.status, j.result.read.reused], ['done', kept])
  assert.ok(model.seen.filter((c) => c.label === 'read').every((c) => !before.slice(0, 4).includes(c.text)), '읽은 조각은 다시 부르지 않는다')
  frees.forEach((f) => f()); await J._test.idle()
  // stopped after the parts were put together: not put together again
  await q(`update pro_project_goal_jobs set status='running', finished_at=null, worker='gone', attempts=1, lease_until=now() - interval '1 second', result=jsonb_build_object('parts', (result->'parts') || '{"sorted":true,"read":{"messages":1,"files":1,"chunks":1,"reused":0},"unread":[]}') where project_id=$1`, [x.tid])
  model.seen = []
  await J.tick(); await J._test.idle()
  assert.deepEqual([(await over(x)).status, model.seen.map((c) => c.label)], ['done', ['start']])
})

test('GB-J-06 정한 뒤의 다시 읽기', { skip }, async () => {
  const x = await setup()
  await assert.rejects(J.enqueue(x.u.id, x.tid, { kind: 'reread' }), (e) => e.status === 409 && e.code === 'not_set')
  const { result: r } = await go(x), { result: d } = await go(x, draftOf(r))
  // (set without what the picture says, and one date by the person's own hand)
  const ops = d.ops.filter((o) => o.from?.name !== '일정.pptx').map((o) => (o.text === '야간조가 시험한다' ? { ...o, due: '2027-03-31' } : o.text === '알림 규칙을 만든다' ? { ...o, starts: null, due: null, assignee: null } : o))
  await PG.put(x.u.id, x.tid, { doc: { goals: d.draft.goals.map((g) => ({ ...g, wire: null })), stakeholders: [] }, board: { ops }, baseId: null })
  const before = await PB.readFor(x.u.id, x.tid)
  // the model finds each thing on the board by its words, and gives the rest a place
  model.answer = (label, text) => {
    if (label !== 'new') return null
    const on = [...text.matchAll(/([ab]\d+) (?:· )?([^/\n·]+?)(?: · [^/\n]*| \(날짜가[^)]*\))?(?= \/|\n|$)/g)].map((m) => [m[1], m[2].trim()]), items = [...text.slice(text.indexOf('다시 읽어 찾은 것')).matchAll(/^- ([isp]\d+) · ([^·\n—]+)/gm)].map((m) => [m[1], m[2].trim()])
    const same = items.flatMap(([item, t]) => { const m = on.find(([, y]) => y === t || y.startsWith(t.slice(0, 20))); return m ? [{ item, as: m[0] }] : [] })
    return { same, place: items.filter(([i]) => i[0] === 's' && !same.some((s) => s.item === i)).map(([item]) => ({ item, wire: 'w4', level: 5 })) }
  }
  const j = await go(x, { kind: 'reread' }), out = j.result
  assert.deepEqual([j.kind, j.status, out.mode, out.rev, count('read'), out.read.reused === out.read.chunks], ['reread', 'done', 'reread', before.rev, 0, true])
  assert.deepEqual(out.ops.map((o) => [o.op, o.text || '', o.due || '']).sort(), [['add_check', '2공장 확대 적용', '2027-06-04'], ['add_check', '사용자 교육', '2027-05-07'], ['add_check', '통합 시험', '2027-04-23'], ['edit_check', '', '2027-03-19']].sort(), '새로 찾은 것과 비어 있던 칸만')
  assert.deepEqual(out.conflicts.find((c) => c.title === '야간조가 시험한다'), { title: '야간조가 시험한다', id: out.conflicts.find((c) => c.title === '야간조가 시험한다').id, now: { starts: '2027-03-08', due: '2027-03-31' }, dates: [{ starts: '2027-03-08', due: '2027-03-26', from: out.conflicts.find((c) => c.title === '야간조가 시험한다').dates[0].from }] }, '다른 날짜는 알리기만 한다')
  assert.equal((await PB.readFor(x.u.id, x.tid)).rev, before.rev, '아무것도 저장하지 않는다')
  const pick = out.ops.filter((o) => o.text === '사용자 교육')
  const b = await PB.save(x.u.id, x.tid, { rev: out.rev, ops: pick }), all = b.wires.flatMap((w) => w.levels.flatMap((l) => l.checks.map((c) => c.text)))
  assert.deepEqual([all.includes('사용자 교육'), all.includes('통합 시험')], [true, false], '고른 것만')
  // it is not taken for a first screen
  assert.equal((await J.enqueue(x.u.id, x.tid, { kind: 'reread' })).job.kind, 'reread')
  await over(x)
})

test('GB-J-07 읽기의 답을 쓸 수 없을 때', { skip }, async () => {
  const x = await setup()
  model.answer = (label) => (label === 'read' ? { found: 'x' } : null)
  let j = await go(x)
  assert.deepEqual([j.status, j.error.code, (await chunks(x.tid)).filter((c) => Array.isArray(c.found)).length], ['failed', 'unread', 0], '읽은 것이 없는데 초안을 지어내지 않는다')
  model.answer = (label) => { if (label === 'read' && count('read') > 6) throw Object.assign(new Error('down'), { llm: 'refused', http: 500 }); return null }
  j = await go(x)
  const kept = (await chunks(x.tid)).filter((c) => Array.isArray(c.found)).length
  assert.deepEqual([j.status, j.error.code, count('start'), kept > 0, j.progress.chunk > 0], ['failed', 'agent', 0, true, true], '어디까지 읽었는지 남긴다')
  model.answer = null
  j = await go(x)
  assert.deepEqual([j.status, j.result.read.reused, j.result.unread], ['done', kept, []], '다시 하면 이어서')
})
