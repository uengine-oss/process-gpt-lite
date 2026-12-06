// 프로젝트의 「폴더 맡기기」가 기존 프로세스 지도 셈의 원천이 된다(2026-12-07 — 「그것도 되게 작업해」, change project-folder-view-handover, 설계
// design.md 「마이닝 원천」). 실제 DB(로컬 Supabase, SQL 079)에 이 시험만의 회사를 만들고, 맡기기 사건(pro_project_handover_events)을 넣은 뒤 서버의
// 지도 셈(lib/ontology/build.js loadEvents · stateAt · rebuild)을 그대로 돌린다. 회사 그래프는 받은 문장을 적어 두기만 하는 대역(지도 셈의 일괄 쓰기
// UNWIND … CREATE 를 그대로 받는다 — test/fixtures/fakeGraph.mjs 는 그 문장을 모른다), 모델은 가짜 fetch.
//   F-PFH-I12 맡김 → 받음 → 진행 → 돌려줌 → 반영을 네 번 되풀이하고(한 번은 거절) 지도를 다시 세면:
//             - 사건 읽기(loadEvents): 출처 project_handover, 맡기기 하나가 건 하나(handover:<id>), 단계 이름과 한 사람 · 그 사람의 역할뿐 —
//               맡은 폴더 경로 · 부탁 글 · 프로젝트 제목 · 파일 수는 어디에도 없다(이름 맞추기 pro_onto_labels 에도 가지 않는다)
//             - 출처 셈(sourceCounts): 「폴더 맡기기 N건」은 맡기기 수
//             - 기존 셈(stateAt · rebuild)이 그 흐름을 프로세스 하나로 묶어 지도에 「제안」으로 쓰고, 처음 제안이 된 것이라 「새로 발견」(fresh.js)이다
// 사람 · 회사는 지어낸 것이다(한서윤, 문태오, 윤하람, 가람컨설팅).
// Run: node --test --test-concurrency=1 --experimental-test-module-mocks test/projectHandoverMining.integration.test.js  (needs the local Supabase)
import test, { after, mock } from 'node:test'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'

const TENANT = `pfhmining-test-${crypto.randomBytes(3).toString('hex')}`
delete process.env.PRO_TENANT_FROM_HEADER
process.env.PRO_BACKGROUND = '0'
process.env.PRO_TENANT_ID = TENANT
process.env.PRO_TENANT_HOSTS = ''
process.env.PRO_ONTOLOGY_BOLT_URL = ''
process.env.PRO_CONTEXT_ROUTER_URL = ''
process.env.PRO_JUDGE_URL = ''
process.env.PRO_LLM_BASE_URL = 'https://llm.fake.example/v1'
process.env.PRO_LLM_API_KEY = 'test'
process.env.PRO_LLM_KEYS = 'off'
process.env.PRO_LLM_MODEL = 'fake'
process.env.PRO_LLM_FAST_MODEL = 'fake'

// the company graph: every statement and its parameters, written down; reads answer nothing (a company with no map yet)
const said = []
const storeUrl = new URL('../lib/ontology/store.js', import.meta.url).href
const realStore = await import(storeUrl)
mock.module(storeUrl, { namedExports: { ...realStore, ontologyEnabled: () => true, ensureGraph: async () => 'g', closeOntology: async () => {},
  cypher: async (query, params = {}) => { said.push({ query: String(query), params }); return [] },
  readGraph: async () => ({ tasks: [], edges: [], processes: [], meta: null }) } })
const { config } = await import('../config.js')
const { q, pool } = await import('../lib/supa.js')
const B = await import('../lib/ontology/build.js')
const F = await import('../lib/ontology/fresh.js')
const H = await import('../lib/ontology/handoverSource.js')

// the fake model: every text sent to be named is its own name; anything else → {} (a process is named after its first step)
const sentToModel = []
const real = globalThis.fetch
globalThis.fetch = async (url, init = {}) => {
  if (!String(url).startsWith(config.llm.baseUrl)) return real(url, init)
  const b = JSON.parse(init.body || '{}')
  const user = (b.messages || []).filter((m) => m.role === 'user').map((m) => m.content).join('\n')
  sentToModel.push(user)
  let input = null
  try { input = JSON.parse(user) } catch { /* not JSON */ }
  const out = Array.isArray(input?.items) ? { items: input.items.map((x) => ({ i: x.i, task: String(x.text).slice(0, 30), act: 'notify' })) } : {}
  return Response.json({ choices: [{ message: { content: JSON.stringify(out) }, finish_reason: 'stop' }] })
}

const db = await q('select 1 from pro_project_handover_events limit 1').then(() => true).catch(() => false)
const users = []
let thread = null
after(async () => {
  if (db) {
    for (const t of ['pro_project_handover_events', 'pro_project_handovers', 'pro_role_assignments', 'pro_onto_labels', 'pro_onto_jobs', 'handover_events', 'pro_mail_history']) {
      await q(`delete from ${t} where tenant_id=$1`, [TENANT]).catch(() => {})
    }
    if (thread) await q('delete from pro_threads where id=$1', [thread]).catch(() => {})
    for (const u of users) {
      await q('delete from pro_profile where user_id=$1', [u.id]).catch(() => {})
      await q('delete from users where id=$1', [u.id]).catch(() => {})
    }
    await q('delete from tenants where id=$1', [TENANT]).catch(() => {})
  }
  await pool.end()
  globalThis.fetch = real
})

async function person(name, role) {
  const id = crypto.randomUUID()
  const u = { id, name, email: `pro-pfhmining-${id.slice(0, 8)}@uengine.org` }
  await q('insert into users (id, email, username, tenant_id, is_agent) values ($1,$2,$3,$4,false)', [id, u.email, `pfhm-${id.slice(0, 6)}`, TENANT])
  await q('insert into pro_profile (user_id, name, email) values ($1,$2,$3) on conflict (user_id) do nothing', [id, name, u.email])
  if (role) await q(`insert into pro_role_assignments (tenant_id, user_id, role, proc_def_id) values ($1,$2,$3,'*')`, [TENANT, id, role])
  users.push(u)
  return u
}

const PATH = '교육자료/starter'
const NOTE = '가람컨설팅 견적 근거를 이번 주 안에 채워 주세요'
const TITLE = '가람컨설팅 교육 과정'
const HOUR = 3_600_000
// one handover: its row (the folder · what was asked) and its events, `at` hours apart from `t0`
async function handover(from, to, t0, kinds) {
  const [h] = await q(`insert into pro_project_handovers (tenant_id, thread_id, path, from_user, to_user, note, status) values ($1,$2,$3,$4,$5,$6,$7) returning id::text as id`,
    [TENANT, thread, PATH, from.id, to.id, NOTE, kinds.includes('declined') ? 'declined' : 'accepted'])
  let at = t0
  for (const kind of kinds) {
    const actor = kind === 'handed' || kind === 'merged' ? from : to
    await q(`insert into pro_project_handover_events (tenant_id, thread_id, handover_id, kind, actor_id, from_id, to_id, path, at, data) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
      [TENANT, thread, h.id, kind, actor.id, from.id, to.id, PATH, new Date(at).toISOString(), { files: 2 }])
    at += 5 * HOUR
  }
  return h.id
}

test('F-PFH-I12 폴더 맡기기 → 받기 → 돌려주기 → 반영을 되풀이하면 기존 지도 셈이 그 흐름을 「새로 발견」으로 올린다 — 경로 · 부탁 글은 지도에 가지 않는다',
  { skip: !db && '로컬 Supabase 와 SQL 079 가 필요해요', timeout: 180_000 }, async () => {
    await q('insert into tenants (id) values ($1) on conflict (id) do nothing', [TENANT])
    const seo = await person('한서윤', '교육 운영')
    const taeo = await person('문태오', '강사')
    const haram = await person('윤하람', null)
    const [t] = await q(`insert into pro_threads(user_id, kind, title) values ($1,'project',$2) returning id::text as id`, [seo.id, TITLE])
    thread = t.id
    const FULL = ['handed', 'accepted', 'started', 'requested', 'merged']
    const start = Date.now() - 6 * 24 * HOUR
    const ids = []
    for (let i = 0; i < 4; i++) ids.push(await handover(seo, i % 2 ? haram : taeo, start + i * 24 * HOUR, FULL))
    const declined = await handover(seo, haram, start + 5 * 24 * HOUR, ['handed', 'declined'])

    // the source alone (pure + its read)
    const own = (await H.loadHandoverEvents({ roles: new Map([[seo.id, '교육 운영'], [taeo.id, '강사']]) }))
    assert.equal(own.length, 4 * 5 + 2)

    // the map's read of every source
    const evs = (await B.loadEvents()).filter((e) => e.source === H.HANDOVER_SOURCE)
    assert.equal(evs.length, 22, '맡기기 사건이 지도 셈의 사건으로')
    const byCase = Map.groupBy(evs, (e) => e.case)
    assert.deepEqual([...byCase.keys()].sort(), [...ids, declined].map(H.caseOfHandover).sort(), '맡기기 하나가 건 하나')
    assert.deepEqual(byCase.get(H.caseOfHandover(ids[0])).map((e) => e.task), ['폴더 맡기기', '맡은 폴더 받기', '맡은 폴더 작업', '맡은 폴더 돌려주기', '맡은 폴더 반영'])
    assert.deepEqual(byCase.get(H.caseOfHandover(declined)).map((e) => e.task), ['폴더 맡기기', '맡기기 거절'])
    const first = byCase.get(H.caseOfHandover(ids[0]))
    assert.deepEqual(first.map((e) => e.role), ['교육 운영', '강사', '강사', '강사', '교육 운영'], '수행자는 회사의 역할(설정 › 팀 · 역할)')
    assert.deepEqual(first.map((e) => e.actor?.name), ['한서윤', '문태오', '문태오', '문태오', '한서윤'])
    assert.ok(byCase.get(H.caseOfHandover(ids[1])).some((e) => e.role === '윤하람'), '역할이 없는 사람은 이름으로')
    const seen = JSON.stringify(evs)
    for (const hidden of [PATH, 'starter', NOTE, TITLE, thread, '"files"']) assert.ok(!seen.includes(hidden), `지도 셈에 「${hidden}」이 가지 않는다`)
    assert.deepEqual(B.sourceCounts(evs), { [H.HANDOVER_SOURCE]: 5 }, '출처 셈은 맡기기 수')

    // the existing count: the four handovers are one flow
    const st = B.stateAt(evs, Date.now())
    const flow = st.processes.find((p) => ['폴더 맡기기', '맡은 폴더 받기', '맡은 폴더 돌려주기', '맡은 폴더 반영'].every((x) => p.tasks.includes(x)))
    assert.ok(flow, `되풀이한 맡기기가 프로세스 하나로 묶인다: ${JSON.stringify(st.processes.map((p) => p.tasks))}`)
    assert.ok(flow.cases >= 4, `건 ${flow.cases}개`)
    assert.equal(flow.entries[0], '폴더 맡기기')

    // the whole count, as the 「다시 셈하기」 job runs it: the flow is written to the map as 제안, and it is 「새로 발견」
    const r = await B.rebuild({ actor: 'system', reason: '시험 — 폴더 맡기기 원천' })
    assert.ok(r.processes >= 1, JSON.stringify(r))
    assert.equal(r.sources?.[H.HANDOVER_SOURCE], 5)
    const made = said.filter((x) => /UNWIND \$rows AS r CREATE \(x:Process/.test(x.query))
    const rows = made.flatMap((x) => x.params.rows || [])
    const onMap = rows.find((p) => ['폴더 맡기기', '맡은 폴더 받기', '맡은 폴더 돌려주기', '맡은 폴더 반영'].every((x) => (p.tasks || []).includes(x)))
    assert.ok(onMap, `지도에 맡기기 흐름: ${JSON.stringify(rows.map((p) => [p.name, p.tasks]))}`)
    assert.ok(made.every((x) => x.query.includes("status:'suggested'")), '새 프로세스는 제안 단계로 쓰인다')
    assert.ok(onMap.cases >= 4)
    assert.ok(F.freshKeys([{ key: onMap.key, status: 'suggested', kind: 'flow' }], new Map()).has(onMap.key), '처음 제안이 된 것 — 「새로 발견」')
    const meta = said.find((x) => /MERGE \(m:Meta/.test(x.query))
    assert.equal(JSON.parse(meta.params.sources)[H.HANDOVER_SOURCE], 5, '지도 머리의 출처 「폴더 맡기기 5건」')
    const graphText = JSON.stringify(said)
    for (const hidden of [PATH, NOTE, TITLE]) assert.ok(!graphText.includes(hidden), `회사 그래프에 「${hidden}」이 없다`)
    const labels = (await q('select raw from pro_onto_labels where tenant_id=$1', [TENANT])).map((x) => x.raw)
    assert.ok(labels.every((x) => !x.includes('starter') && !x.includes('가람')), '이름 맞추기 기록에도 없다')
    assert.ok(sentToModel.every((x) => !x.includes(PATH) && !x.includes(NOTE)), '모델에도 가지 않는다')
  })
