// 관리자 「마이닝」 화면의 프로젝트 건과 원천 필터(change mining-admin-project-cases — 승인 요청 A-1207-08 「B. 관리자 마이닝 화면에도 프로젝트 건을
// 원천별로 함께 보입니다」). 서버 lib/mining/projectFlows.js(지도가 센 프로세스 + 그 셈이 읽은 사건 → 프로젝트 흐름) · 화면 src/components/mining/
// sources.js(원천 필터 · 한 목록 · 숫자). 모델 · DB · 그래프 없음(그래프 · 사건은 대역 함수).
//   MAP-U-01 지도의 사건 → 프로젝트 건: 원천이 project · project_handover 인 것만, 건마다 시간 순서, 같은 사람이 같은 일을 잇달아 하면 한 단계,
//            사람 · 그 사람의 에이전트 · 지도가 읽은 역할, 폴더 맡기기는 kind handover
//   MAP-U-02 건이 어느 프로세스인가: 단계의 60% 이상 · 두 단계 이상이 그 프로세스의 일, 더 많이 겹치는 쪽, 같으면 건이 많은 쪽, 없으면 null
//   MAP-U-03 지도의 프로세스 + 프로젝트 건 → 프로젝트 흐름: 프로젝트 건이 있는 프로세스만(메일 건은 세지 않음) · 사라진 것 · 루틴은 빼고 · 이름 · 설명 ·
//            제안 상태 · 「새로 발견」은 지도 그대로 · 가장 많은 순서 · 숫자(건 · 단계 기록 · 에이전트 몫)
//   MAP-U-04 단계 카드: 사람 · 에이전트, 지도가 읽은 역할, 그 일을 한 사람들, 몇 건에서
//   MAP-U-05 원천 필터: 처음엔 둘 다 · 사람마다 따로 · 망가진 값이나 빈 값은 둘 다 · 마지막 하나는 끌 수 없음 · 다시 읽어도 그대로(새로 고침)
//   MAP-U-06 한 목록과 숫자: 최신 순, 켠 원천만 보이고 숫자도 켠 원천만 · 원천마다의 수는 늘 · 프로젝트를 끄면 예전 화면(메일 추천 목록 그대로)과 같다
//   MAP-U-07 읽는 길: 지도의 프로세스(그래프)와 지도 셈의 사건을 모델에 묻지 않고(ask: false) 읽는다 · 「새로 발견」은 fresh.js 그대로 · 목록에는 건의
//            단계가 없고 하나를 열면 있다 · 없는 열쇠는 null · 회사 그래프가 없으면 빈 목록
//   MAP-U-08 보는 사람(12-09 PO 「관리자만 나오는건 아니다」): 메일 건은 관리자 · 그 메일함 주인에게 모두, 다른 구성원에게는 날짜 · 업무 범주 ·
//            단계 이름만(지도의 근거와 같은 규칙) · 등록된 프로세스의 실행도 같음 · 프로젝트 건은 그 프로젝트 주인에게만 단계와 사람 · 주인 찾기
// Run: cd server && node --test test/miningProjectFlows.test.js
import test from 'node:test'
import assert from 'node:assert/strict'
import { projectCases, placeOf, flowsOf, mainVariant, stepCards, projectFlows, projectFlow, PROJECT_SOURCES } from '../lib/mining/projectFlows.js'
import { SOURCES, sourcesKey, readSources, saveSources, toggleSource, rowsOf, shownRows, totals } from '../../src/components/mining/sources.js'

const FLOW = ['작업 맡기기', '작업 가져가기', '단가표 확인', '견적서 초안 작성', '병합 요청', '병합']
const t0 = Date.parse('2026-12-07T01:00:00Z')
const at = (m) => new Date(t0 + m * 60_000).toISOString()
// one project round as the map reads it (build.js loadEvents): the owner hands over, the person takes it on, their agent works, they ask, the owner merges
const person = (id, name) => ({ id, name, agent: false })
const agentOf = (id, name) => ({ id: `${id}:${id}`, name: `${name}님의 에이전트`, agent: true })
function round(caseId, start, { owner = ['u-seo', '한서윤', '영업 팀장'], taker = ['u-taeo', '문태오', '견적 담당'], source = 'project' } = {}) {
  const [oid, oname, orole] = owner
  const [tid, tname, trole] = taker
  const ev = (k, task, actor, role) => ({ case: caseId, task, at: at(start + k), who: actor.id, role, source, actor })
  return [ev(0, '작업 맡기기', person(oid, oname), orole), ev(1, '작업 가져가기', person(tid, tname), trole), ev(2, '단가표 확인', agentOf(tid, tname), '에이전트'),
    ev(3, '견적서 초안 작성', agentOf(tid, tname), '에이전트'), ev(4, '병합 요청', person(tid, tname), trole), ev(5, '병합', person(oid, oname), orole)]
}
const mailCase = (caseId, start) => ['견적 요청 접수', '견적서 작성', '고객 회신'].map((task, k) => ({ case: caseId, task, at: at(start + k), who: 'a@x', role: '영업', source: 'mail_history', actor: null }))
const PROC = { key: 'process:abc', name: '견적 작업 맡기기 · 병합', summary: '주인이 맡긴 견적 작업을 참여자가 하고 병합해요.', status: 'suggested', kind: 'flow', tasks: FLOW, cases: 3, fresh: true }
const MAILPROC = { key: 'process:mail', name: '견적 회신', status: 'suggested', kind: 'flow', tasks: ['견적 요청 접수', '견적서 작성', '고객 회신'], cases: 5 }

test('MAP-U-01 지도의 사건 → 프로젝트 건: 프로젝트 원천만 · 시간 순 · 같은 사람의 같은 일은 한 단계 · 사람과 그 사람의 에이전트 · 폴더 맡기기', () => {
  assert.deepEqual(PROJECT_SOURCES, ['project', 'project_handover'])
  const evs = [...round('project:p1', 0), ...mailCase('mail:1', 0),
    { case: 'handover:h1', task: '폴더 맡기기', at: at(30), who: 'u-seo', role: '영업 팀장', source: 'project_handover', actor: person('u-seo', '한서윤') },
    { case: 'handover:h1', task: '맡은 폴더 받기', at: at(31), who: 'u-taeo', role: '견적 담당', source: 'project_handover', actor: person('u-taeo', '문태오') },
    // the same request again by the same person, right after: one step of two records
    { case: 'project:p1', task: '병합 요청', at: at(4.5), who: 'u-taeo', role: '견적 담당', source: 'project', actor: person('u-taeo', '문태오') },
    { case: 'project:p1', task: '', at: at(7), source: 'project' }, { case: '', task: 'x', at: at(7), source: 'project' }]
  const cs = projectCases(evs.reverse())
  assert.deepEqual(cs.map((c) => [c.case_id, c.kind]), [['handover:h1', 'handover'], ['project:p1', 'project']], '최신 건이 먼저 · 메일 건은 없음')
  const p1 = cs.find((c) => c.case_id === 'project:p1')
  assert.deepEqual(p1.steps.map((s) => s.activity), FLOW)
  assert.deepEqual(p1.steps.map((s) => [s.who, s.agent, s.role]), [['한서윤', false, '영업 팀장'], ['문태오', false, '견적 담당'], ['문태오님의 에이전트', true, '에이전트'],
    ['문태오님의 에이전트', true, '에이전트'], ['문태오', false, '견적 담당'], ['한서윤', false, '영업 팀장']])
  assert.equal(p1.steps[4].records, 2, '잇달아 한 같은 요청은 한 단계(기록 둘)')
  assert.equal(p1.events, 7)
  assert.equal(p1.first, at(0))
  assert.equal(p1.last, at(5))
  assert.deepEqual(projectCases(), [])
})

test('MAP-U-02 건이 어느 프로세스인가: 단계 대부분이 그 프로세스의 일(60% · 두 단계 이상), 더 많이 겹치는 쪽, 같으면 건이 많은 쪽', () => {
  const [c] = projectCases(round('project:p1', 0))
  assert.equal(placeOf(c, [MAILPROC, PROC]), 'process:abc')
  // a process holding only some of the case's steps (3 of 6 = 50%): not this one
  assert.equal(placeOf(c, [{ key: 'process:half', tasks: FLOW.slice(0, 3), cases: 9 }]), null)
  assert.equal(placeOf(c, [{ key: 'process:most', tasks: FLOW.slice(0, 4), cases: 1 }]), 'process:most', '4/6 ≥ 60%')
  // the closer one, then the one with more cases
  assert.equal(placeOf(c, [{ key: 'process:most', tasks: FLOW.slice(0, 4), cases: 9 }, { key: 'process:all', tasks: FLOW, cases: 1 }]), 'process:all')
  assert.equal(placeOf(c, [{ key: 'process:a', tasks: FLOW, cases: 1 }, { key: 'process:b', tasks: [...FLOW, '고객 회신'], cases: 4 }]), 'process:b')
  // one step inside is not a flow
  assert.equal(placeOf({ steps: [{ activity: '병합' }] }, [PROC]), null)
  assert.equal(placeOf({ steps: [] }, [PROC]), null)
  assert.equal(placeOf(c, []), null)
})

test('MAP-U-03 지도의 프로세스 + 프로젝트 건 → 프로젝트 흐름: 프로젝트 건이 있는 것만 · 지도의 이름 · 상태 · 「새로 발견」 그대로 · 숫자', () => {
  const evs = [...round('project:p1', 0), ...round('project:p2', 60, { taker: ['u-haram', '윤하람', '설계 담당'] }), ...round('project:p3', 120), ...mailCase('mail:1', 0), ...mailCase('mail:2', 30)]
  // a mail case that also fits the project process: not the project side's
  const mixed = { ...PROC, tasks: [...FLOW, '견적 요청 접수', '견적서 작성', '고객 회신'] }
  const gone = { ...PROC, key: 'process:gone', status: 'gone', cases: 99 }
  const routine = { ...PROC, key: 'process:routine', kind: 'routine', cases: 99 }
  const flows = flowsOf([MAILPROC, gone, routine, mixed], projectCases(evs))
  assert.equal(flows.length, 1, '프로젝트 건이 든 프로세스 하나 — 메일만인 프로세스 · 사라진 것 · 루틴은 없음')
  const [f] = flows
  assert.deepEqual({ key: f.key, source: f.source, name: f.name, summary: f.summary, status: f.status, fresh: f.fresh },
    { key: 'process:abc', source: 'project', name: '견적 작업 맡기기 · 병합', summary: PROC.summary, status: 'suggested', fresh: true })
  assert.deepEqual(f.steps, FLOW, '가장 많은 순서')
  assert.equal(f.case_count, 3, '프로젝트 건만(메일 건 둘은 세지 않음)')
  assert.deepEqual(f.cases.map((c) => c.case_id), ['project:p3', 'project:p2', 'project:p1'])
  assert.equal(f.step_count, 18)
  assert.equal(Math.round(f.agent_share * 100), 33)
  assert.equal(f.first_seen, at(0))
  assert.equal(f.last_seen, at(125))
  // newest first among flows; a process with no name takes its first step
  const other = { key: 'process:x', status: 'adopted', tasks: ['폴더 맡기기', '맡은 폴더 받기', '맡은 폴더 반영'], cases: 1 }
  const ho = ['폴더 맡기기', '맡은 폴더 받기', '맡은 폴더 반영'].map((task, k) => ({ case: 'handover:h1', task, at: at(500 + k), role: '견적 담당', source: 'project_handover', actor: person('u-taeo', '문태오') }))
  const two = flowsOf([PROC, other], projectCases([...evs, ...ho]))
  assert.deepEqual(two.map((x) => [x.key, x.name, x.status, x.fresh]), [['process:x', '폴더 맡기기', 'adopted', false], ['process:abc', PROC.name, 'suggested', true]])
  assert.deepEqual(mainVariant([]), [])
  assert.deepEqual(flowsOf([], []), [])
})

test('MAP-U-04 단계 카드: 사람 · 에이전트, 지도가 읽은 역할, 그 일을 한 사람들, 몇 건에서', () => {
  const cs = projectCases([...round('project:p1', 0), ...round('project:p2', 60, { taker: ['u-haram', '윤하람', '설계 담당'] }), ...round('project:p3', 120)])
  const cards = stepCards(cs, FLOW)
  assert.deepEqual(cards.map((c) => [c.activity, c.kind, c.cases, c.total, c.role]), [
    ['작업 맡기기', 'human', 3, 3, '영업 팀장'], ['작업 가져가기', 'human', 3, 3, '견적 담당'], ['단가표 확인', 'agent', 3, 3, '에이전트'],
    ['견적서 초안 작성', 'agent', 3, 3, '에이전트'], ['병합 요청', 'human', 3, 3, '견적 담당'], ['병합', 'human', 3, 3, '영업 팀장']])
  assert.deepEqual(cards[1].performers, ['문태오', '윤하람'], '가져간 사람들 — 역할은 많이 한 쪽(견적 담당)')
  assert.deepEqual(cards[2].performers, ['문태오님의 에이전트', '윤하람님의 에이전트'])
  assert.deepEqual([cards[0].tools, cards[0].skills], [[], []])
})

// a localStorage stand-in
const store = () => { const m = new Map(); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), m } }

test('MAP-U-05 원천 필터: 처음엔 둘 다 · 사람마다 따로 · 망가진 값 · 빈 값은 둘 다 · 마지막 하나는 끌 수 없음 · 다시 읽어도 그대로', () => {
  assert.deepEqual(SOURCES, ['mail', 'project'])
  const ls = store()
  assert.deepEqual([...readSources(ls, 'u-seo')], ['mail', 'project'], '처음엔 둘 다')
  // turn the project off: kept for this person only, read back the same after a reload
  let on = toggleSource(readSources(ls, 'u-seo'), 'project')
  assert.deepEqual([...on], ['mail'])
  saveSources(ls, 'u-seo', on)
  assert.equal(ls.m.get(sourcesKey('u-seo')), '["mail"]')
  assert.deepEqual([...readSources(ls, 'u-seo')], ['mail'], '새로 고쳐도 그대로')
  assert.deepEqual([...readSources(ls, 'u-taeo')], ['mail', 'project'], '다른 사람은 따로')
  // the last one on stays on
  assert.deepEqual([...toggleSource(on, 'mail')], ['mail'])
  on = toggleSource(on, 'project')
  assert.deepEqual([...on].sort(), ['mail', 'project'])
  assert.deepEqual([...toggleSource(on, 'chat')].sort(), ['mail', 'project'], '없는 원천은 그대로')
  // a broken value, an empty list, unknown sources: both
  ls.setItem(sourcesKey('u-x'), '{oops')
  assert.deepEqual([...readSources(ls, 'u-x')], ['mail', 'project'])
  ls.setItem(sourcesKey('u-x'), '[]')
  assert.deepEqual([...readSources(ls, 'u-x')], ['mail', 'project'])
  ls.setItem(sourcesKey('u-x'), '["chat"]')
  assert.deepEqual([...readSources(ls, 'u-x')], ['mail', 'project'])
  // no storage (a private window): both, and saving does not throw
  assert.deepEqual([...readSources(null, 'u-x')], ['mail', 'project'])
  assert.doesNotThrow(() => saveSources({ setItem() { throw new Error('quota') } }, 'u-x', new Set(['mail'])))
  assert.equal(sourcesKey(''), 'mining.sources.anon')
})

test('MAP-U-06 한 목록과 숫자: 최신 순 · 켠 원천만 · 숫자도 켠 원천만 · 프로젝트를 끄면 예전 화면(메일 추천 목록)과 같다', () => {
  // GET /mining/suggestions (newest first, as the server orders it) · GET /mining/project-flows
  const mail = [
    { id: 'm2', name: '행사 견적', status: 'suggested', steps: ['요청 메일', '견적서 작성'], case_count: 5, proposal_count: 2, created_at: '2026-12-08T09:00:00Z' },
    { id: 'm1', name: '매장 설계', status: 'registered', steps: ['요청 메일', '평면도'], case_count: '4', proposal_count: null, created_at: '2026-12-01T09:00:00Z' },
  ]
  const project = [{ key: 'process:abc', name: '견적 작업 맡기기 · 병합', status: 'suggested', steps: FLOW, case_count: 3, fresh: true, last_seen: '2026-12-07T03:00:00Z' }]
  const rows = rowsOf(mail, project)
  assert.deepEqual(rows.map((r) => [r.source, r.id, r.to]), [['mail', 'm2', '/mining/m2'], ['project', 'process:abc', '/mining/project/process%3Aabc'], ['mail', 'm1', '/mining/m1']])
  assert.deepEqual(rows.map((r) => [r.case_count, r.proposal_count, r.fresh]), [[5, 2, false], [3, 0, true], [4, 0, false]])
  const both = new Set(SOURCES)
  assert.deepEqual(totals(rows, both), { mail: { groups: 2, cases: 9 }, project: { groups: 1, cases: 3 }, shown: { groups: 3, cases: 12 } })
  // the project off: the rows and numbers are the mail list's, as before this change
  const mailOnly = new Set(['mail'])
  assert.deepEqual(shownRows(rows, mailOnly).map((r) => [r.id, r.name, r.status, r.steps, r.case_count]),
    mail.map((x) => [x.id, x.name, x.status, x.steps, Number(x.case_count)]))
  assert.deepEqual(totals(rows, mailOnly).shown, { groups: 2, cases: 9 })
  assert.deepEqual(totals(rows, mailOnly).project, { groups: 1, cases: 3 }, '필터 단추의 수는 꺼도 보인다')
  assert.deepEqual(shownRows(rows, new Set(['project'])).map((r) => r.id), ['process:abc'])
  assert.deepEqual(totals(rows, new Set(['project'])).shown, { groups: 1, cases: 3 })
  // nothing on either side
  assert.deepEqual(totals(rowsOf(), both), { mail: { groups: 0, cases: 0 }, project: { groups: 0, cases: 0 }, shown: { groups: 0, cases: 0 } })
  // rows of the same moment keep each source's order
  const same = rowsOf([{ id: 'a', created_at: '2026-12-01T00:00:00Z' }, { id: 'b', created_at: '2026-12-01T00:00:00Z' }])
  assert.deepEqual(same.map((r) => r.id), ['a', 'b'])
})

test('MAP-U-07 읽는 길: 지도의 프로세스와 지도 셈의 사건을 모델에 묻지 않고 · 「새로 발견」은 fresh.js 그대로 · 목록엔 건 없이 · 하나를 열면 건과 단계', async () => {
  const calls = { load: [], read: [], fresh: 0 }
  const deps = {
    read: async (cy) => { calls.read.push(cy); return [MAILPROC, { ...PROC, fresh: undefined }].map((b) => ({ b })) },
    fresh: async (procs, { read }) => { calls.fresh++; assert.equal(typeof read, 'function'); return procs.map((p) => (p.key === PROC.key ? { ...p, fresh: true } : p)) },
    load: async (opts) => { calls.load.push(opts); return [...round('project:p1', 0), ...round('project:p2', 60), ...mailCase('mail:1', 0)] },
  }
  const list = await projectFlows(deps)
  assert.deepEqual(calls.load, [{ ask: false }], '지도 셈의 사건을 — 이미 맞춘 이름만, 모델에 묻지 않고')
  assert.deepEqual(calls.read, ['MATCH (b:Process) RETURN b'])
  assert.equal(calls.fresh, 1)
  assert.equal(list.length, 1)
  assert.equal(list[0].fresh, true)
  assert.equal(list[0].cases, undefined, '목록에는 건의 단계가 없다')
  assert.equal(list[0].case_count, 2)
  const one = await projectFlow('process:abc', deps)
  assert.deepEqual(one.cases.map((c) => [c.case_id, c.kind, c.minutes, c.steps.length]), [['project:p2', 'project', 5, 6], ['project:p1', 'project', 5, 6]])
  assert.deepEqual(one.cards.map((c) => c.activity), FLOW)
  assert.equal(await projectFlow('process:none', deps), null)
  assert.equal(await projectFlow('', deps), null)
  // a 「새로 발견」 that cannot be read: the flows as the map has them
  const quiet = await projectFlows({ ...deps, fresh: async () => { throw new Error('valid time read failed') } })
  assert.equal(quiet.length, 1)
  assert.equal(quiet[0].fresh, false)
  // no company graph (Ontological not connected, nothing read): no project flows
  const was = process.env.PRO_ONTOLOGY_BOLT_URL
  process.env.PRO_ONTOLOGY_BOLT_URL = ''
  try {
    assert.deepEqual(await projectFlows({ load: deps.load }), [])
    assert.equal(await projectFlow('process:abc', { load: deps.load }), null)
  } finally { if (was === undefined) delete process.env.PRO_ONTOLOGY_BOLT_URL; else process.env.PRO_ONTOLOGY_BOLT_URL = was }
})

test('MAP-U-08 보는 사람: 메일 건은 관리자 · 그 메일함 주인에게 모두, 다른 구성원에게 날짜 · 단계 이름만 / 프로젝트 건은 그 프로젝트 주인에게만 단계와 사람', async () => {
  const { caseFor, runFor } = await import('../lib/mining/service.js')
  const { caseView, ownersOf, projectFlow: one } = await import('../lib/mining/projectFlows.js')
  const mail = { case_id: 'm:1', user_id: 'u-seo', mail_id: 'mid', customer: '거래처', subject: '비공개 제목', files: ['견적.xlsx'], demo: false, category: '견적',
    created_at: '2026-12-07T00:00:00Z', minutes: 30, missing: [], steps: [{ activity: '견적 요청 메일 접수', who: '한서윤', agent: false, at: 't', files: ['견적.xlsx'] }] }
  // the admin and the mailbox's owner: everything (the owner's id is not sent)
  for (const v of [{ id: 'u-admin', admin: true }, { id: 'u-seo', admin: false }, null]) {
    const c = caseFor(mail, v)
    assert.equal(c.subject, '비공개 제목')
    assert.equal(c.user_id, undefined)
    assert.ok(!c.hidden)
  }
  assert.equal(caseFor(mail, { id: 'u-seo', admin: false }).mine, true)
  // another member: the date, how long, the category and the steps' names — no customer, subject, files, mail, people, case id
  const h = caseFor(mail, { id: 'u-taeo', admin: false })
  assert.deepEqual(h, { case_id: null, created_at: mail.created_at, minutes: 30, demo: false, category: '견적', customer: null, subject: null, files: [],
    steps: [{ activity: '견적 요청 메일 접수', agent: false, at: 't', who: null, files: [] }], missing: [], hidden: true, mine: false })
  // a registered process's runs: the mail to its owner and the admin
  const run = { proc_inst_id: 'p1', user_id: 'u-seo', mail: { customer: '거래처', subject: '비공개' }, status: 'RUNNING' }
  assert.deepEqual(runFor(run, { id: 'u-taeo', admin: false }), { proc_inst_id: 'p1', mail: null, status: 'RUNNING', hidden: true })
  assert.equal(runFor(run, { id: 'u-seo', admin: false }).mail.subject, '비공개')
  assert.equal(runFor(run, { id: 'u-x', admin: true }).mail.subject, '비공개')
  // a project case: the owner sees it all, anyone else (an admin too — as the map's evidence) the date, how long and how many steps
  const pc = { case_id: 'project:t1', kind: 'project', first: 'a', last: 'b', minutes: 35, events: 6, steps: [{ activity: '작업 맡기기', who: '한서윤' }, { activity: '병합', who: '한서윤' }] }
  assert.deepEqual(caseView(pc, true), { ...pc, mine: true })
  assert.deepEqual(caseView(pc, false), { case_id: null, kind: 'project', first: 'a', last: 'b', minutes: 35, events: 6, step_count: 2, steps: [], hidden: true, mine: false })
  // the owners: a project's thread owner, a folder handover's project owner; ids that are not uuids are not looked up
  const asked = []
  const read = async (sql, params) => { asked.push(params[0]); return sql.includes('pro_project_handovers') ? [{ id: '22222222-2222-4222-8222-222222222222', owner: 'u-haram' }] : [{ id: '11111111-1111-4111-8111-111111111111', owner: 'u-seo' }] }
  const own = await ownersOf(['project:11111111-1111-4111-8111-111111111111', 'handover:22222222-2222-4222-8222-222222222222', 'project:not-a-uuid'], read)
  assert.deepEqual([...own], [['project:11111111-1111-4111-8111-111111111111', 'u-seo'], ['handover:22222222-2222-4222-8222-222222222222', 'u-haram']])
  assert.deepEqual(asked, [['11111111-1111-4111-8111-111111111111'], ['22222222-2222-4222-8222-222222222222']])
  // projectFlow with a viewer: the cases as that viewer sees them; without one (the server's own use) all of them
  const deps = {
    read: async () => [{ b: { ...PROC } }],
    fresh: async (procs) => procs,
    load: async () => [...round('project:p1', 0), ...round('project:p2', 60)],
  }
  const asOwner = await one('process:abc', { ...deps, viewer: { id: 'u-seo' }, owners: async () => new Map([['project:p1', 'u-seo'], ['project:p2', 'u-other']]) })
  assert.deepEqual(asOwner.cases.map((c) => [c.case_id, c.hidden || false, c.steps.length]), [[null, true, 0], ['project:p1', false, 6]])
  const all = await one('process:abc', deps)
  assert.ok(all.cases.every((c) => !c.hidden && c.steps.length === 6))
})
