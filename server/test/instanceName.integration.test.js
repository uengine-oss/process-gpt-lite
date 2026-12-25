// 건 이름 — 실제 DB 위의 보드 · 업무 화면 · 목록 · 시작 · 지도 건 (change instance-name-ai, lib/instanceName.js). 엔진은 대역
// (e2e/lib/fakeCompletion.js — 개발 DB 에는 이 회사의 엔진이 없다: 시작 때 정의 이름을 자리 표시로 넣고, 이름 짓기 단계로 이름을 바꾼다),
// 회사 그래프는 메모리 대역(test/fixtures/fakeGraph.mjs). 예제는 「영업 관리(가상)」(server/scripts/salesBoardDemo.mjs) — 옛 엔진이 남긴
// 이름(「<정의 이름>_<uuid>」 · 정의 이름 그대로)을 몇 건에 덮어써 둔다.
//   IN-I-01 보드 카드: 옛 「<정의>_<uuid>」 · 정의 이름 그대로인 건은 「영업 관리(가상) · <시작 시각>」, 뜻 있는 이름은 그대로 · 어느 카드에도 uuid 없음
//   IN-I-02 업무 화면(display_name) · 인스턴스 목록 · 내 할 일 · 할 일 한 건(instName)도 같은 이름
//   IN-I-03 시작(lib/engine.js startProcess): /complete 에 name_language(ko · en) — Lite 는 이름을 바꾸지 않고 엔진의 이름을 읽는다
//   IN-I-04 지도에서 바로 도는 건: completion 의 이름 짓기 단계(/generate-name, kind instance · 사람의 언어 · 요청 값)가 지은 이름으로 바뀜 ·
//           단계가 이름을 못 지으면(generated false) 자리 표시 「<프로세스> · <제목>」 그대로 · 요청 제목으로 붙였던 대화방 제목도 그 이름으로 ·
//           보낸 사람 주소는 보내지 않음
//   IN-I-05 BPM 건의 대화방: 이름이 없을 때 「<프로세스> · <시작 시각>」으로 만들고, 엔진이 이름을 지으면 그 이름으로 — 사람이 붙인 제목은 그대로
//   IN-I-06 지도 건의 끝남 알림: 요청 제목이나 「건」이 아니라 화면 이름(엔진이 지은 이름 · 제목 없는 건은 「<프로세스> · <시작 시각>」),
//           받는 사람(시작한 사람)의 저장된 언어로 — 「완료 · …」 / 「Done · …」
// 데이터베이스가 없으면 건너뜀. 시험 회사 inm-it-<무작위>, 사람 · 회사는 지어낸 것. 끝나면 지움.
//   cd server && NODE_PATH=<word-extractor 가 든 node_modules> node --test --test-concurrency=1 --experimental-test-module-mocks test/instanceName.integration.test.js
import test, { after, mock } from 'node:test'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import http from 'node:http'

const TENANT = `inm-it-${crypto.randomBytes(3).toString('hex')}`
Object.assign(process.env, {
  DOTENV_CONFIG_QUIET: 'true', PRO_TENANT_ID: TENANT, PRO_TENANT_HOSTS: '', PRO_BACKGROUND: '0', PRO_ONTOLOGY_WORKER: '0', PRO_ONTOLOGY_BOLT_URL: '',
  PRO_ONTO_ENGINE: 'map', PRO_JUDGE_URL: '', PRO_JUDGE_LLM: '0', PRO_CONTEXT_ROUTER_URL: '', PRO_MINER_URL: '', PRO_LLM_BASE_URL: 'https://llm.fake.example/v1',
  PRO_LLM_API_KEY: 'test', PRO_LLM_KEYS: 'off', PRO_DEEPAGENTS_URL: 'http://127.0.0.1:9',
})
delete process.env.PRO_TENANT_FROM_HEADER

const { fakeGraph } = await import('./fixtures/fakeGraph.mjs')
const G = await fakeGraph(mock)
const { config } = await import('../config.js')
const { q, pool } = await import('../lib/supa.js')
const { withLang } = await import('../lib/lang.js')
const up = await q('select 1').then(() => true, () => false)
const skip = up ? false : 'no database'
const SD = await import('../scripts/salesBoardDemo.mjs')
const { startFakeCompletion } = await import('../../e2e/lib/fakeCompletion.js')
const B = await import('../lib/boards/service.js')
const W = await import('../lib/boards/work.js')
const P = await import('../lib/processes.js')
const E = await import('../lib/engine.js')
const M = await import('../lib/ontology/mapengine.js')

const real = globalThis.fetch
globalThis.fetch = async (url, init = {}) => {
  if (String(url).startsWith(config.llm.baseUrl)) return Response.json({ choices: [{ message: { content: '{}' }, finish_reason: 'stop' }] })
  return real(url, init)
}

const stamp = crypto.randomBytes(3).toString('hex')
const made = { users: [] }
async function person(name, key, { isAdmin = false } = {}) {
  await q('insert into tenants (id) values ($1) on conflict (id) do nothing', [TENANT])
  const id = crypto.randomUUID()
  const email = `pro-inm-${key}-${stamp}@uengine.org`
  await q('insert into users (id, email, username, tenant_id, is_agent, is_admin) values ($1,$2,$3,$4,false,$5)', [id, email, `inm-${key}-${stamp}`, TENANT, isAdmin])
  await q('insert into pro_profile (user_id, name, email) values ($1,$2,$3)', [id, name, email])
  await q('insert into pro_team_members (tenant_id, user_id, added_by) values ($1,$2,$2) on conflict do nothing', [TENANT, id])
  made.users.push(id)
  return { id, email, name }
}
const T = (lang, fn) => withLang(lang, fn)
const labelRe = /^영업 관리\(가상\) · \d+월 \d+일 \d\d:\d\d$/
let FC, HAYUN, GARAM, CASES

async function setup() {
  if (FC) return
  HAYUN = await person('정하윤', 'hayun', { isAdmin: true })
  GARAM = await person('윤가람', 'garam')
  for (const [role, p] of [['영업 담당', GARAM], ['프리세일즈', HAYUN], ['보안 담당', HAYUN], ['영업 팀장', HAYUN]]) {
    await q(`insert into pro_role_assignments(tenant_id,proc_def_id,role,user_id,updated_by) values ($1,'*',$2,$3,$3) on conflict (tenant_id,proc_def_id,role) do update set user_id=excluded.user_id`, [TENANT, role, p.id])
  }
  await SD.seedSalesDefinition(q, TENANT)
  CASES = await SD.seedSalesInstances(q, TENANT, { sales: GARAM.id, presales: HAYUN.id, security: HAYUN.id, lead: HAYUN.id })
  // what the old engine left: 「<정의 이름>_<uuid>」 (before completion's naming step, 2026-07) and the definition's own name (never named)
  const [a, b] = CASES
  await q('update bpm_proc_inst set proc_inst_name=$2 where proc_inst_id=$1', [a.inst, `${SD.DEFINITION.processDefinitionName}_${a.inst.split('.').pop()}`])
  await q('update bpm_proc_inst set proc_inst_name=$2 where proc_inst_id=$1', [b.inst, SD.DEFINITION.processDefinitionName])
  FC = await startFakeCompletion({ q })
  config.completionUrl = FC.url
}

after(async () => {
  globalThis.fetch = real
  if (FC) await FC.close()
  if (!up) return
  await SD.removeSales(q, TENANT).catch(() => {})
  const cases = await q('select id::text as id, instances from pro_po_cases where tenant_id=$1', [TENANT]).catch(() => [])
  for (const c of cases) {
    await q('delete from pro_case_steps where case_id=$1', [c.id]).catch(() => {})
    for (const i of c.instances || []) {
      await q('delete from todolist where proc_inst_id=$1', [i]).catch(() => {})
      await q('delete from bpm_proc_inst where proc_inst_id=$1', [i]).catch(() => {})
    }
  }
  await q('delete from bpm_proc_inst where tenant_id=$1', [TENANT]).catch(() => {})
  await q('delete from todolist where tenant_id=$1', [TENANT]).catch(() => {})
  for (const tbl of ['pro_po_cases', 'pro_role_assignments', 'pro_team_members', 'pro_case_lanes', 'pro_policy_decisions', 'notifications', 'form_def', 'proc_def']) {
    await q(`delete from ${tbl} where tenant_id=$1`, [TENANT]).catch(() => {})
  }
  for (const id of made.users) {
    await q('delete from pro_messages where thread_id in (select id from pro_threads where user_id=$1)', [id]).catch(() => {})
    await q('delete from pro_threads where user_id=$1', [id]).catch(() => {})
    await q('delete from pro_profile where user_id=$1', [id]).catch(() => {})
    await q('delete from users where id=$1', [id]).catch(() => {})
  }
  await q('delete from tenants where id=$1', [TENANT]).catch(() => {})
  await pool.end()
})

test('IN-I-01 보드 카드 — 옛 uuid 이름 · 정의 이름 그대로는 「프로세스 · 시작 시각」, 뜻 있는 이름은 그대로', { skip }, async () => {
  await setup()
  const board = await T('ko', () => B.getBoard(HAYUN, SD.PID))
  const byId = new Map(board.cards.map((c) => [c.id, c]))
  const [a, b, c] = CASES
  assert.match(byId.get(a.inst).title, labelRe)
  assert.match(byId.get(b.inst).title, labelRe)
  assert.equal(byId.get(c.inst).title, c.name)
  for (const card of board.cards) assert.ok(!card.title.includes(card.id.split('.').pop()), `uuid in ${card.title}`)
  // two cases with no name yet are still told apart by when they started
  assert.notEqual(byId.get(a.inst).title, byId.get(b.inst).title)
})

test('IN-I-02 업무 화면 · 목록 · 할 일도 같은 이름', { skip }, async () => {
  await setup()
  const [a] = CASES
  const label = (await T('ko', () => B.getBoard(HAYUN, SD.PID))).cards.find((x) => x.id === a.inst).title
  const { instance } = await T('ko', () => W.workOf(HAYUN, a.inst))
  assert.equal(instance.inst.display_name, label)
  assert.equal(instance.inst.proc_inst_name, `${SD.DEFINITION.processDefinitionName}_${a.inst.split('.').pop()}`) // the row itself is untouched
  const list = await T('ko', () => P.listInstances({ userEmail: HAYUN.email, userId: HAYUN.id, limit: 50 }))
  assert.equal(list.find((x) => x.proc_inst_id === a.inst).display_name, label)
  const todos = await T('ko', () => P.myTodos(GARAM))
  const mine = todos.find((t) => t.proc_inst_id === a.inst)
  assert.ok(mine, 'GARAM holds the legacy case\'s step')
  assert.equal(mine.display_name, label)
  assert.equal((await T('ko', () => P.getTodo(mine.id))).instName, label)
})

test('IN-I-03 시작 — 이름 언어를 넘기고, 이름은 엔진이 짓는다', { skip }, async () => {
  await setup()
  const values = { company: '자람소프트(가상)', contact: '담당자(가상)', product: 'Process GPT Lite', size: 900, need: 'MES 연동 문의' }
  const ko = await T('ko', () => E.startProcess({ me: GARAM, defId: SD.PID, values }))
  assert.equal(FC.calls.at(-1).name_language, 'ko')
  assert.equal(FC.names.at(-1).language, 'ko')
  assert.equal(ko.instName, '영업 관리(가상) · 자람소프트(가상) 담당자(가상)') // the stand-in naming step's name, read back
  const en = await T('en', () => E.startProcess({ me: GARAM, defId: SD.PID, values: { company: 'Jaram Soft', contact: 'Lee', product: 'Process GPT Lite' } }))
  assert.equal(FC.calls.at(-1).name_language, 'en')
  assert.equal(FC.names.at(-1).language, 'en')
  const [row] = await q('select proc_inst_name, variables_data from bpm_proc_inst where proc_inst_id=$1', [en.instId])
  assert.equal(row.proc_inst_name, en.instName)
  assert.deepEqual(row.variables_data, [{ key: '__name_language', name: '이름 언어', value: 'en' }])
  // Lite leaves the engine's name alone (no Hangul rewrite): a moment later it is the same
  await new Promise((r) => setTimeout(r, 300))
  assert.equal((await q('select proc_inst_name from bpm_proc_inst where proc_inst_id=$1', [ko.instId]))[0].proc_inst_name, ko.instName)
})

const PROC = `p:inm-quote-${stamp}`
const NAME = '견적 요청 처리'
const TASKS = ['요청 검토', '견적서 작성', '고객 회신']
const waitName = async (instId, not, ms = 8000) => {
  const t = Date.now()
  for (;;) {
    const [r] = await q('select proc_inst_name from bpm_proc_inst where proc_inst_id=$1', [instId])
    if (r && r.proc_inst_name !== not) return r.proc_inst_name
    if (Date.now() - t > ms) return r?.proc_inst_name
    await new Promise((ok) => setTimeout(ok, 100))
  }
}

test('IN-I-04 지도 건 — completion 의 이름 짓기 단계로, 못 지으면 자리 표시 그대로', { skip, timeout: 120_000 }, async () => {
  await setup()
  G.seed(TENANT, {
    tasks: TASKS.map((key) => ({ key, role: '영업', n: 10 })),
    processes: [{ key: PROC, name: NAME, tasks: TASKS, entries: ['요청 검토'], status: 'suggested', cases: 10 }],
    next: [{ from: '요청 검토', to: '견적서 작성', p: 1, n: 10 }, { from: '견적서 작성', to: '고객 회신', p: 1, n: 10 }, { from: '고객 회신', to: '__end__', p: 1, n: 10 }],
  })
  const before = FC.names.length
  const one = await T('ko', () => M.startMapCase(GARAM, { procKey: PROC, entry: '요청 검토', subject: '교육장 인테리어 견적', body: '3층 교육장 30석', customer: '가람디자인(가상)' }))
  assert.equal(one.instName, `${NAME} · 교육장 인테리어 견적`) // the provisional name, made at once
  const named = await waitName(one.instId, one.instName)
  assert.equal(named, `${NAME} · 교육장 인테리어 견적 3층 교육장 30석`)
  const ask = FC.names[before]
  assert.equal(ask.kind, 'instance')
  assert.equal(ask.language, 'ko')
  assert.equal(ask.process_name, NAME)
  assert.deepEqual(ask.source, { subject: '교육장 인테리어 견적', body: '3층 교육장 30석', customer: '가람디자인(가상)' })
  // the case's room, titled with the request's subject when it started, takes the name
  assert.equal((await q(`select title from pro_threads where kind='process' and ref=$1`, [one.instId]))[0]?.title, named)
  // a sender without a display name: the customer is the address itself — not sent to the naming step
  const bare = await T('ko', () => M.startMapCase(GARAM, { procKey: PROC, entry: '요청 검토', subject: '전시장 조명 견적', from: 'buyer@gana.example', customer: 'buyer@gana.example' }))
  await waitName(bare.instId, bare.instName)
  assert.deepEqual(FC.names.at(-1).source, { subject: '전시장 조명 견적' })
  // English: the person's language goes with it
  const en = await T('en', () => M.startMapCase(GARAM, { procKey: PROC, entry: '요청 검토', subject: 'Showroom fit-out quote', body: '2nd floor, 12 desks' }))
  await waitName(en.instId, en.instName)
  assert.equal(FC.names.at(-1).language, 'en')
  // the naming step cannot name it (no model — generated false): the provisional name stays
  const down = http.createServer((req, res) => { res.writeHead(200, { 'content-type': 'application/json' }); res.end(JSON.stringify({ name: '견적 요청 처리 · {"subject": "x"', generated: false })) })
  await new Promise((ok) => down.listen(0, '127.0.0.1', ok))
  config.completionUrl = `http://127.0.0.1:${down.address().port}`
  try {
    const kept = await T('ko', () => M.startMapCase(GARAM, { procKey: PROC, entry: '요청 검토', subject: '회의실 칸막이' }))
    await new Promise((r) => setTimeout(r, 800))
    assert.equal((await q('select proc_inst_name from bpm_proc_inst where proc_inst_id=$1', [kept.instId]))[0].proc_inst_name, `${NAME} · 회의실 칸막이`)
  } finally { config.completionUrl = FC.url; down.close() }
})

test('IN-I-05 BPM 건의 대화방 — 자리 표시 제목은 엔진의 이름으로, 사람이 붙인 제목은 그대로', { skip }, async () => {
  await setup()
  const N = await import('../lib/instanceName.js')
  const [a] = CASES
  const th = await T('ko', () => E.instanceThread(HAYUN.id, a.inst))
  assert.match((await q('select title from pro_threads where id=$1', [th]))[0].title, labelRe)
  const [mine] = await q(`insert into pro_threads(user_id,kind,title,ref) values ($1,'process','가나정밀 미팅 메모',$2) returning id`, [GARAM.id, a.inst])
  // the engine names the case (completion's naming step, from the next hand-in)
  const name = '영업 관리(가상) · 가나정밀 MES 도입'
  await q('update bpm_proc_inst set proc_inst_name=$2 where proc_inst_id=$1', [a.inst, name])
  const { instance } = await T('ko', () => W.workOf(HAYUN, a.inst))
  assert.equal(instance.inst.display_name, name)
  // (opening the work screen retitles the rooms already, not waited for — a second pass finds nothing left to do)
  await new Promise((r) => setTimeout(r, 300))
  assert.equal(await N.retitleThreads(instance.inst, instance.def), 0)
  assert.equal((await q('select title from pro_threads where id=$1', [th]))[0].title, name)
  assert.equal((await q('select title from pro_threads where id=$1', [mine.id]))[0].title, '가나정밀 미팅 메모')
})

// every open step of the case handed in, one after another, until the map says the case is done (its notice is in the starter's chat)
async function runToEnd(instId) {
  for (let n = 0; n < 6; n++) {
    const [t] = await q(`select id::text as id from todolist where proc_inst_id=$1 and status::text not in ('DONE','CANCELLED') order by start_date desc nulls last limit 1`, [instId])
    if (!t) return
    await M.finishItem(t.id, {})
  }
}
const doneChip = async (userId, instId) => (await q(`select m.content->>'text' as text from pro_messages m join pro_threads th on th.id=m.thread_id
  where th.user_id=$1 and m.kind='chip' and m.content->>'instId'=$2 and m.content->>'icon'='check'`, [userId, instId])).map((r) => r.text)

test('IN-I-06 지도 건의 끝남 알림 — 화면 이름, 받는 사람의 언어로', { skip, timeout: 120_000 }, async () => {
  await setup()
  G.seed(TENANT, {
    tasks: TASKS.map((key) => ({ key, role: '영업', n: 10 })),
    processes: [{ key: PROC, name: NAME, tasks: TASKS, entries: ['요청 검토'], status: 'suggested', cases: 10 }],
    next: [{ from: '요청 검토', to: '견적서 작성', p: 1, n: 10 }, { from: '견적서 작성', to: '고객 회신', p: 1, n: 10 }, { from: '고객 회신', to: '__end__', p: 1, n: 10 }],
  })
  // a request with a subject: the engine's name (not the subject alone)
  const one = await T('ko', () => M.startMapCase(GARAM, { procKey: PROC, entry: '요청 검토', subject: '세미나실 의자 견적', body: '의자 40개' }))
  const named = await waitName(one.instId, one.instName)
  assert.notEqual(named, one.instName)
  await runToEnd(one.instId)
  assert.equal((await q('select status from pro_po_cases where $1 = any(instances)', [one.instId]))[0].status, 'done')
  assert.deepEqual(await doneChip(GARAM.id, one.instId), [`완료 · ${named}`])
  // no subject: 「<프로세스> · <시작 시각>」 (never 「완료 · 건」)
  const bare = await T('ko', () => M.startMapCase(GARAM, { procKey: PROC, entry: '요청 검토' }))
  assert.match(bare.instName, /^견적 요청 처리 · \d+월 \d+일 \d\d:\d\d$/)
  await runToEnd(bare.instId)
  assert.deepEqual(await doneChip(GARAM.id, bare.instId), [`완료 · ${bare.instName}`])
  // the starter reads English (their saved language — the step that ends the case is no request of theirs)
  const { saveLang } = await import('../lib/lang.js')
  await saveLang(HAYUN.id, 'en')
  const en = await T('en', () => M.startMapCase(HAYUN, { procKey: PROC, entry: '요청 검토' }))
  assert.match(en.instName, /^견적 요청 처리 · [A-Z][a-z]{2} \d+, \d\d:\d\d$/)
  await T('ko', () => runToEnd(en.instId)) // handed in on a Korean screen: the notice is still the starter's English
  assert.deepEqual(await doneChip(HAYUN.id, en.instId), [`Done · ${en.instName}`])
})
