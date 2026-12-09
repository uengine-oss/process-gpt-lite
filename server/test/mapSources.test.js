// 「마이닝」을 회사 프로세스 지도에 흡수(change mining-admin-project-cases — 2026-12-09 PO 2차 검수 「마이닝은 기존 프로세스 지도 내에 있는 기능에
// 중복 … 거기에 흡수되어야지 별도 메뉴로 존재할 필요가 뭐가 있는지」, D-1209-03). 지도에 없던 것 하나 — 원천 필터(메일 · 프로젝트)와 켠 원천만 센
// 숫자 — 를 지도로 옮겼다: 서버 lib/ontology/procSources.js(지도의 프로세스 + 그 셈이 읽은 사건 → 프로세스마다 원천별 건 수) · 화면
// src/components/ontology/sourceFilter.js(켜고 끄기 · 기억 · 보이는 흐름 · 숫자). 모델 · DB · 그래프 없음(그래프 · 사건은 대역 함수).
//   MAP-U-01 사건의 원천: 프로젝트(project · project_handover) · 메일(지난 메일 읽기 mail_history, 메일 업무의 인계 기록 mail:<…> — 덩어리에 이어진
//            건도 원래 건으로) · 그 밖(채팅 인계 · 대화 기록)
//   MAP-U-02 지도의 사건 → 건: 「바로잡기」의 단계 읽기(conditions.js stepsOf) 그대로 — 시간 순 · 잇단 같은 일은 한 단계, 원천은 프로젝트 > 메일 > 그 밖
//   MAP-U-03 건이 어느 프로세스인가: 「바로잡기」의 건 고르기(refine.js caseSequences — rules.refine.minInside 이상 · 두 단계 이상) 그대로, 더 많이
//            겹치는 쪽, 같으면 건이 많은 쪽, 없으면 null · 문턱은 설정에서
//   MAP-U-04 프로세스마다 원천별 건 수와 합(필터 단추의 흐름 · 건): 사라진 것 · 루틴은 빼고, 어느 프로세스에도 들지 않는 건은 세지 않음
//   MAP-U-05 원천 필터의 기억: 처음엔 둘 다 · 사람마다 따로(map.sources.<id>) · 망가진 값 · 빈 값은 둘 다 · 마지막 하나는 끌 수 없음 · 다시 읽어도 그대로
//   MAP-U-06 보이는 흐름: 끈 원천의 건만 있는 흐름은 빠지고, 그 밖의 원천이 있거나 · 건이 없거나(말로 그린 것) · 원천을 모르는 흐름은 늘 보임 ·
//            숫자는 켠 원천만 · 둘 다 켜면 지도 그대로
//   MAP-U-07 읽는 길: 지도의 프로세스(그래프)와 지도 셈의 사건을 모델에 묻지 않고(ask: false) 읽고, 숫자만 내보낸다(건 id · 단계 · 사람 없음) ·
//            회사 그래프가 없으면 빈 숫자
//   MAP-U-08 옛 「마이닝」 알림 · 링크는 지도로: 새 추천의 알림 주소는 /process-map?suggestion=<id>
//   MAP-U-10 지도가 없는 설치(Ontological 없음 — 사용자 「설정하지 않는 경우는 어쩔 수 없이 Off」): 주기 찾기를 시작하지 않고, 찾기를 불러도 마이닝
//            서비스에 묻지 않으며 추천 · 알림을 만들지 않는다
//   MAP-U-09 읽는 양: 회사마다 마지막 셈을 열쇠로 잠깐 둔다 — 같은 셈이면 사건을 다시 읽지 않고(동시에 와도 한 번), 셈이 바뀌거나 시간이 지나면
//            다시 읽는다, 실패는 두지 않는다
// Run: cd server && node --test test/mapSources.test.js
import test from 'node:test'
import assert from 'node:assert/strict'
import { SOURCES, sourceOf, casesOf, placeOf, sourcesOf, processSources, CACHE_MS } from '../lib/ontology/procSources.js'
import { stepsOf } from '../lib/ontology/conditions.js'
import * as F from '../../src/components/ontology/sourceFilter.js'

const PFLOW = ['작업 맡기기', '작업 가져가기', '도면 확인', '견적서 초안 작성', '병합 요청', '병합']
const MFLOW = ['견적 요청 메일 접수', '부품 도면 검토', '부품 견적서 작성', '견적 회신']
const t0 = Date.parse('2026-12-07T01:00:00Z')
const at = (m) => new Date(t0 + m * 60_000).toISOString()
const evs = (caseId, tasks, start, source, extra = {}) => tasks.map((task, k) => ({ case: caseId, task, at: at(start + k), who: 'u', role: '담당', source, ...extra }))
// a case's steps as 「바로잡기」 reads them (conditions.js stepsOf)
const S = (tasks) => tasks.map((task, k) => ({ task, recs: [{ ref: null, owner: null, at: at(k), said: '', role: '' }] }))
const PROC = { key: 'process:proj', name: '견적 작업 맡기기 · 병합', status: 'suggested', kind: 'flow', tasks: PFLOW, cases: 3 }
const MAILP = { key: 'process:mail', name: '견적 요청 메일 접수 흐름', status: 'suggested', kind: 'flow', tasks: MFLOW, cases: 5 }

test('MAP-U-01 사건의 원천: 프로젝트 · 메일(지난 메일 · 메일 업무의 인계 기록) · 그 밖', () => {
  assert.deepEqual(SOURCES, ['mail', 'project'])
  assert.equal(sourceOf({ source: 'project', case: 'project:1' }), 'project')
  assert.equal(sourceOf({ source: 'project_handover', case: 'handover:1' }), 'project')
  assert.equal(sourceOf({ source: 'mail_history', case: 'thread-9' }), 'mail')
  assert.equal(sourceOf({ source: 'chat_handover', case: 'mail:m-1' }), 'mail', '메일 업무의 인계 기록(lib/mining/recorder.js caseOf)')
  assert.equal(sourceOf({ source: 'agent_delegation', case: 'mail:t2:m-1' }), 'mail')
  assert.equal(sourceOf({ source: 'chat_handover', case: 'chunk:7', thread: 'mail:m-2' }), 'mail', '덩어리에 이어진 건은 원래 건으로')
  assert.equal(sourceOf({ source: 'chat_handover', case: 'room-1' }), 'other')
  assert.equal(sourceOf({ source: 'chat_export', case: 'chat:1' }), 'other')
  assert.equal(sourceOf(null), 'other')
})

test('MAP-U-02 지도의 사건 → 건: 시간 순 · 잇단 같은 일은 한 단계 · 원천은 프로젝트 > 메일 > 그 밖', () => {
  const list = casesOf([
    ...evs('project:p1', PFLOW, 0, 'project').reverse(),
    ...evs('mail:m1', [MFLOW[0], MFLOW[0], ...MFLOW.slice(1)], 0, 'chat_handover'),
    // a project case whose agent did mail work too is the project's
    ...evs('project:p2', ['작업 맡기기', '견적 요청 메일 접수'], 0, 'project'), ...evs('project:p2', ['견적 회신'], 5, 'mail_history'),
    ...evs('room-1', ['물어보기', '답하기'], 0, 'chat_handover'),
    { case: 'x', task: '', at: at(0) }, { case: '', task: 'y', at: at(0) },
  ])
  const by = Object.fromEntries(list.map((c) => [c.id, c]))
  assert.deepEqual(Object.keys(by).sort(), ['mail:m1', 'project:p1', 'project:p2', 'room-1'])
  assert.deepEqual(by['project:p1'].source, 'project')
  assert.deepEqual(by['project:p1'].steps.map((x) => x.task), PFLOW)
  assert.deepEqual(by['mail:m1'].source, 'mail')
  assert.deepEqual(by['mail:m1'].steps.map((x) => x.task), MFLOW)
  assert.equal(by['mail:m1'].steps[0].recs.length, 2, '잇단 같은 일은 한 단계(기록 둘)')
  // the same steps 「바로잡기」 reads
  const ev = [...evs('mail:m1', [MFLOW[0], MFLOW[0], ...MFLOW.slice(1)], 0, 'chat_handover')]
  assert.deepEqual(casesOf(ev)[0].steps, stepsOf(ev).get('mail:m1'))
  assert.equal(by['project:p2'].source, 'project')
  assert.equal(by['room-1'].source, 'other')
})

test('MAP-U-03 건이 어느 프로세스인가: 60% 이상 · 두 단계 이상, 더 많이 겹치는 쪽, 같으면 건이 많은 쪽', () => {
  assert.equal(placeOf(S(PFLOW), [MAILP, PROC]), PROC.key)
  assert.equal(placeOf(S(MFLOW), [MAILP, PROC]), MAILP.key)
  assert.equal(placeOf(S(['작업 맡기기', '병합', '딴 일']), [PROC]), PROC.key, '3 중 2 = 67%')
  assert.equal(placeOf(S(['작업 맡기기', '딴 일', '또 딴 일']), [PROC]), null, '한 단계만')
  assert.equal(placeOf(S(['작업 맡기기', '병합', '딴 일', '또 딴 일']), [PROC]), null, '50%')
  assert.equal(placeOf(S(['작업 맡기기', '병합', '딴 일', '또 딴 일']), [PROC], { minInside: 0.5 }), PROC.key, '문턱은 설정(rules.refine.minInside)에서')
  assert.equal(placeOf([], [PROC]), null)
  const twin = { ...PROC, key: 'process:twin', cases: 9 }
  assert.equal(placeOf(S(PFLOW), [PROC, twin]), 'process:twin', '같으면 건이 많은 쪽')
  const half = { key: 'process:half', status: 'suggested', kind: 'flow', tasks: PFLOW.slice(0, 4), cases: 99 }
  assert.equal(placeOf(S(PFLOW), [half, PROC]), PROC.key, '더 많이 겹치는 쪽')
})

test('MAP-U-04 프로세스마다 원천별 건 수와 합: 사라진 것 · 루틴은 빼고, 들지 않는 건은 세지 않음', () => {
  const cases = [
    ...[1, 2, 3].map((i) => ({ id: `project:p${i}`, source: 'project', steps: S(PFLOW) })),
    ...[1, 2, 3, 4, 5].map((i) => ({ id: `mail:m${i}`, source: 'mail', steps: S(MFLOW) })),
    { id: 'room-1', source: 'other', steps: S(MFLOW.slice(0, 3)) },
    { id: 'mail:lost', source: 'mail', steps: S(['아무 일', '다른 일']) },
  ]
  const gone = { ...PROC, key: 'process:gone', status: 'gone' }
  const routine = { ...MAILP, key: 'routine:1', kind: 'routine' }
  const r = sourcesOf([PROC, MAILP, gone, routine], cases)
  assert.deepEqual(r.processes, { 'process:proj': { mail: 0, project: 3, other: 0 }, 'process:mail': { mail: 5, project: 0, other: 1 } })
  assert.deepEqual(r.totals, { mail: { flows: 1, cases: 5 }, project: { flows: 1, cases: 3 } })
  assert.deepEqual(sourcesOf([], cases), { processes: {}, totals: { mail: { flows: 0, cases: 0 }, project: { flows: 0, cases: 0 } } })
})

test('MAP-U-05 원천 필터의 기억: 둘 다 · 사람마다 · 망가진 값은 둘 다 · 마지막 하나는 켜 둠 · 다시 읽어도 그대로', () => {
  const box = new Map()
  const storage = { getItem: (k) => (box.has(k) ? box.get(k) : null), setItem: (k, v) => box.set(k, String(v)) }
  assert.deepEqual(F.SOURCES, ['mail', 'project'])
  assert.equal(F.sourcesKey('u1'), 'map.sources.u1')
  assert.deepEqual([...F.readSources(storage, 'u1')], ['mail', 'project'], '처음엔 둘 다')
  let on = F.toggleSource(F.readSources(storage, 'u1'), 'project')
  assert.deepEqual([...on], ['mail'])
  F.saveSources(storage, 'u1', on)
  assert.deepEqual([...F.readSources(storage, 'u1')], ['mail'], '새로 고쳐도 그대로')
  assert.deepEqual([...F.readSources(storage, 'u2')], ['mail', 'project'], '사람마다 따로')
  assert.deepEqual([...F.toggleSource(on, 'mail')], ['mail'], '마지막 하나는 끌 수 없다')
  assert.deepEqual([...F.toggleSource(on, 'nope')], ['mail'])
  on = F.toggleSource(on, 'project')
  assert.deepEqual([...on].sort(), ['mail', 'project'])
  box.set('map.sources.u3', '{broken'); box.set('map.sources.u4', '[]'); box.set('map.sources.u5', '["nope"]')
  for (const u of ['u3', 'u4', 'u5']) assert.deepEqual([...F.readSources(storage, u)], ['mail', 'project'])
  // a private window (no storage, or a storage that throws): both, and no error
  assert.deepEqual([...F.readSources(null, 'u1')], ['mail', 'project'])
  assert.doesNotThrow(() => F.saveSources({ setItem: () => { throw new Error('quota') } }, 'u1', on))
})

test('MAP-U-06 보이는 흐름: 끈 원천의 건만 있는 흐름은 빠지고, 그 밖 · 건 없음 · 모르는 흐름은 늘 보임 · 숫자는 켠 원천만', () => {
  const by = { 'p:proj': { mail: 0, project: 3, other: 0 }, 'p:mail': { mail: 5, project: 0, other: 0 }, 'p:mix': { mail: 2, project: 1, other: 0 },
    'p:chat': { mail: 1, project: 0, other: 4 }, 'p:none': { mail: 0, project: 0, other: 0 } }
  const procs = ['p:proj', 'p:mail', 'p:mix', 'p:chat', 'p:none', 'p:said'].map((key) => ({ key }))
  const keys = (on) => F.shownProcs(procs, by, new Set(on)).map((p) => p.key)
  assert.deepEqual(keys(['mail', 'project']), procs.map((p) => p.key), '둘 다 켜면 지도 그대로')
  assert.deepEqual(keys(['mail']), ['p:mail', 'p:mix', 'p:chat', 'p:none', 'p:said'], '프로젝트를 끄면 프로젝트에서만 나온 흐름이 빠진다')
  assert.deepEqual(keys(['project']), ['p:proj', 'p:mix', 'p:chat', 'p:none', 'p:said'], '그 밖의 원천이 있는 흐름은 늘 보인다')
  const totals = { mail: { flows: 4, cases: 8 }, project: { flows: 2, cases: 4 } }
  assert.deepEqual(F.filterTotals(totals, by, new Set(['mail', 'project'])),
    { mail: { flows: 4, cases: 8 }, project: { flows: 2, cases: 4 }, shown: { flows: 4, cases: 12 } })
  assert.deepEqual(F.filterTotals(totals, by, new Set(['mail'])).shown, { flows: 3, cases: 8 })
  assert.deepEqual(F.filterTotals(totals, by, new Set(['project'])).shown, { flows: 2, cases: 4 })
  assert.deepEqual(F.filterTotals({}, {}, new Set(['mail'])), { mail: { flows: 0, cases: 0 }, project: { flows: 0, cases: 0 }, shown: { flows: 0, cases: 0 } })
})

test('MAP-U-07 읽는 길: 지도의 프로세스와 지도 셈의 사건을 모델에 묻지 않고 읽고, 숫자만 내보낸다', async () => {
  const calls = { load: [], read: [] }
  const deps = {
    read: async (cy) => { calls.read.push(cy); return [PROC, MAILP].map((b) => ({ b })) },
    load: async (opts) => {
      calls.load.push(opts)
      return [...evs('project:p1', PFLOW, 0, 'project'), ...evs('project:p2', PFLOW, 60, 'project'),
        ...evs('mail:m1', MFLOW, 0, 'chat_handover', { actor: { name: '정하윤' }, said: '거래처 1 · 설비 부품 견적 요청 1' }), ...evs('mail:m2', MFLOW, 30, 'mail_history')]
    },
  }
  const r = await processSources({ ...deps, rules: { minInside: 0.6 } })
  assert.deepEqual(calls.load, [{ ask: false }], '지도 셈의 사건을 — 이미 맞춘 이름만, 모델에 묻지 않고')
  assert.deepEqual(calls.read, ['MATCH (b:Process) RETURN b'])
  assert.deepEqual(r, { processes: { 'process:proj': { mail: 0, project: 2, other: 0 }, 'process:mail': { mail: 2, project: 0, other: 0 } },
    totals: { mail: { flows: 1, cases: 2 }, project: { flows: 1, cases: 2 } } })
  const text = JSON.stringify(r)
  for (const leak of ['mail:m1', 'project:p1', '정하윤', '거래처', '견적 요청 메일 접수']) assert.ok(!text.includes(leak), `숫자뿐 — ${leak} 없음`)
  // no company graph (Ontological not connected, nothing read): zeros
  const was = process.env.PRO_ONTOLOGY_BOLT_URL
  process.env.PRO_ONTOLOGY_BOLT_URL = ''
  try {
    assert.deepEqual(await processSources({ load: deps.load }), { processes: {}, totals: { mail: { flows: 0, cases: 0 }, project: { flows: 0, cases: 0 } } })
  } finally { if (was === undefined) delete process.env.PRO_ONTOLOGY_BOLT_URL; else process.env.PRO_ONTOLOGY_BOLT_URL = was }
})

test('MAP-U-08 옛 「마이닝」 알림 · 링크는 지도로: 새 추천의 알림 주소', async () => {
  const { suggestionUrl } = await import('../lib/mining/service.js')
  assert.equal(suggestionUrl('8b0f'), '/process-map?suggestion=8b0f')
  assert.equal(suggestionUrl('a b'), '/process-map?suggestion=a%20b')
})

test('MAP-U-09 읽는 양: 회사마다 마지막 셈을 열쇠로 잠깐 둔다 — 같은 셈이면 다시 읽지 않고, 셈이 바뀌거나 시간이 지나면 다시, 실패는 두지 않는다', async () => {
  let loads = 0
  let build = '2026-12-09T10:00:00.000Z'
  let t = 1_000_000
  let fail = false
  const store = new Map()
  const deps = {
    store, now: () => t, rules: { minInside: 0.6 }, version: async () => build,
    read: async () => [PROC].map((b) => ({ b })),
    load: async () => { loads++; await new Promise((ok) => setTimeout(ok, 5)); if (fail) throw new Error('db down'); return evs('project:p1', PFLOW, 0, 'project') },
  }
  const [a, b] = await Promise.all([processSources(deps), processSources(deps)])
  assert.equal(loads, 1, '동시에 와도 한 번만 읽는다')
  assert.deepEqual(a, b)
  assert.equal(a.totals.project.cases, 1)
  await processSources(deps)
  assert.equal(loads, 1, '같은 셈 동안은 다시 읽지 않는다')
  build = '2026-12-09T11:00:00.000Z'
  await processSources(deps)
  assert.equal(loads, 2, '지도를 다시 세면 다시 읽는다')
  t += CACHE_MS + 1
  await processSources(deps)
  assert.equal(loads, 3, '시간이 지나면 다시 읽는다')
  build = '2026-12-09T12:00:00.000Z'
  fail = true
  await assert.rejects(processSources(deps), /db down/)
  fail = false
  await processSources(deps)
  assert.equal(loads, 5, '실패는 두지 않는다 — 다음에 다시 읽는다')
  assert.equal(store.size, 1, '회사마다 하나')
})

test('MAP-U-10 지도가 없는 설치: 주기 찾기를 시작하지 않고, 찾기를 불러도 마이닝 서비스에 묻지 않는다(추천 · 알림 없음)', async () => {
  const was = process.env.PRO_ONTOLOGY_BOLT_URL
  const realFetch = globalThis.fetch
  let asked = 0
  globalThis.fetch = async (...a) => { asked++; return realFetch(...a) }
  try {
    const M = await import('../lib/mining/service.js')
    const R = await import('../routes/mining.js')
    process.env.PRO_ONTOLOGY_BOLT_URL = ''
    assert.equal(M.minerEnabled(), true, '마이닝 서비스는 설정돼 있다')
    assert.equal(M.scanOn(), false, '지도가 없으면 꺼짐')
    assert.deepEqual(await M.scan(), [], '찾기를 불러도 아무것도 만들지 않는다')
    assert.equal(asked, 0, '마이닝 서비스에 묻지 않는다')
    assert.equal(R.startMiningScan(), false, '주기 찾기를 시작하지 않는다')
    process.env.PRO_ONTOLOGY_BOLT_URL = 'bolt://127.0.0.1:9'
    assert.equal(M.scanOn(), true, '지도가 있으면 켜짐')
  } finally {
    globalThis.fetch = realFetch
    if (was === undefined) delete process.env.PRO_ONTOLOGY_BOLT_URL; else process.env.PRO_ONTOLOGY_BOLT_URL = was
  }
})
