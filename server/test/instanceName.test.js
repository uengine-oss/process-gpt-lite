// 건 이름 — Lite 는 이름을 짓지 않고, 아직 기계적인 이름이면 id 대신 「<프로세스> · <시작 시각>」을 보인다 (change instance-name-ai,
// lib/instanceName.js). 기계적인지는 뜻을 규칙으로 따지지 않고 이 건에 대해 아는 값(정의 이름 · 정의 id · 인스턴스 id · 그 uuid)과
// 같은지로만 본다 — completion 의 needs_instance_name 과 같은 비교. 지도 건은 completion 의 이름 짓기 단계(POST /generate-name)를 부른다.
//   IN-U-01 기계적인 이름(비었음 · 정의 이름 · 정의 id · 인스턴스 id · uuid · 옛 「<정의>_<uuid>」 · 정의 이름이 바뀐 뒤의 같은 꼴)
//   IN-U-02 뜻 있는 이름은 그대로 · 다른 건의 uuid 는 상관없음 · 정의의 이름 형식이 id 를 넣게 했으면 그대로
//   IN-U-03 화면 이름: 「<프로세스> · 12월 25일 14:05」(한국 시각) · 영어 「<process> · Dec 25, 14:05」 · 시각도 없으면 프로세스 이름 · id 는 절대 안 보임
//   IN-U-04 이름 짓기 단계 부르기: kind instance · language · 프로세스 이름 · 요청 값 — AI 가 지은 것(generated)만, 못 지음 · 오류 · 옛 응답은 null
//   IN-U-05 지도 건 이름 넣기: 자리 표시 이름일 때만 바꿈 · 빈 요청은 부르지 않음 · 같은 이름은 그대로
//   IN-U-06 engine.js 는 이름을 바꾸지 않는다 — 한글 정규식 · 첫 짧은 값 고르기가 없고 시작 때 이름 언어만 넘긴다
//   IN-U-07 건 대화방 제목: 이름이 생기면 자리 표시로 붙인 제목(기계적 · 「프로세스 · 시각」 두 언어 · 부른 쪽이 넣은 것)만 그 이름으로 · 사람이 붙인 제목은 그대로
//   IN-U-08 지도 건 이름 짓기는 한 서버에서 한꺼번에 넷까지 — 넘으면 자리 표시 그대로 · 제목 없는 지도 건의 자리 표시는 「프로세스 · 시작 시각」
//   cd server && node --test test/instanceName.test.js
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { withLang } from '../lib/lang.js'
import { idSuffix, isMechanicalName, instanceLabel, labelOf, startLabel, nameByEngine, nameInstance, retitleThreads } from '../lib/instanceName.js'
import { instNameOf } from '../lib/ontology/mapengine.js'

const UUID = '5beb2108-6ee5-4d73-a0c9-1f501f3bd42f'
const INST = `sales_activity_process.${UUID}`
const DEF = { id: 'sales_activity_process', name: '영업활동 프로세스' }
const known = { instId: INST, defId: DEF.id, procName: DEF.name }
// 2026-12-25 14:05 서울 (엔진이 남기는 벽시계 시각 — lib/supa.js engineTime 이 +09:00 으로 읽는다)
const AT = new Date('2026-12-25T14:05:00+09:00')

test('IN-U-01 기계적인 이름 — 이 건에 대해 아는 값과 같거나 이 건의 uuid 를 품었다', () => {
  assert.equal(idSuffix(INST), UUID)
  assert.equal(idSuffix('new'), '')
  for (const n of [null, '', '  ', DEF.name, DEF.id, INST, UUID, `${DEF.name}_${UUID}`, `영업활동_프로세스_${UUID}`]) {
    assert.equal(isMechanicalName(n, known), true, String(n))
  }
})

test('IN-U-02 뜻 있는 이름은 그대로 — 다른 건의 uuid · 정의의 이름 형식', () => {
  assert.equal(isMechanicalName('영업활동 프로세스 · 가나정밀 MES 도입', known), false)
  assert.equal(isMechanicalName('Sales activity · Gana Precision', known), false)
  assert.equal(isMechanicalName(`영업활동 프로세스_${UUID}`, { ...known, instId: `${DEF.id}.00000000-0000-4000-8000-000000000000` }), false)
  assert.equal(isMechanicalName(`QT-${UUID}`, { ...known, pattern: 'QT-<%=instance.instanceId%>' }), false)
  assert.equal(isMechanicalName(DEF.name, { ...known, pattern: 'QT-<%=instance.instanceId%>' }), true)
})

test('IN-U-03 화면 이름 — 이름이 아직 없으면 「<프로세스> · <시작 시각>」, id 는 보이지 않는다', () => {
  withLang('ko', () => {
    assert.equal(startLabel(AT), '12월 25일 14:05')
    assert.equal(instanceLabel({ name: `${DEF.name}_${UUID}`, ...known, startedAt: AT }), '영업활동 프로세스 · 12월 25일 14:05')
    assert.equal(instanceLabel({ name: DEF.name, ...known, startedAt: AT }), '영업활동 프로세스 · 12월 25일 14:05')
    assert.equal(instanceLabel({ name: '영업활동 프로세스 · 가나정밀 MES 도입', ...known, startedAt: AT }), '영업활동 프로세스 · 가나정밀 MES 도입')
    assert.equal(instanceLabel({ name: '', ...known, startedAt: null }), '영업활동 프로세스')
    assert.equal(instanceLabel({ name: INST, instId: INST, startedAt: AT }), '건 · 12월 25일 14:05')
    // an instance row with its definition (the board · the work screen · the lists)
    const row = { proc_inst_id: INST, proc_inst_name: `${DEF.name}_${UUID}`, proc_def_id: DEF.id, start_date: AT }
    assert.equal(labelOf(row, DEF), '영업활동 프로세스 · 12월 25일 14:05')
    assert.equal(labelOf({ ...row, def_name: DEF.name }), '영업활동 프로세스 · 12월 25일 14:05')
    assert.ok(!labelOf(row, DEF).includes(UUID))
    // the definition's name pattern, joined onto the row (lists · notifications)
    const qt = { proc_inst_id: INST, proc_inst_name: `QT-${UUID}`, proc_def_id: DEF.id, start_date: AT, def_name: DEF.name }
    assert.equal(labelOf({ ...qt, name_pattern: 'QT-<%=instance.instanceId%>' }), `QT-${UUID}`)
    assert.equal(labelOf(qt), '영업활동 프로세스 · 12월 25일 14:05')
  })
  withLang('en', () => {
    assert.equal(startLabel(AT), 'Dec 25, 14:05')
    assert.equal(instanceLabel({ name: 'Sales activity', instId: `sales.${UUID}`, defId: 'sales', procName: 'Sales activity', startedAt: AT }), 'Sales activity · Dec 25, 14:05')
    assert.equal(instanceLabel({ name: '', instId: INST, startedAt: AT }), 'Case · Dec 25, 14:05')
  })
})

const reply = (o, status = 200) => async (url, init) => { reply.last = { url: String(url), body: JSON.parse(init.body), headers: init.headers }; return new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json' } }) }

test('IN-U-04 이름 짓기 단계 부르기 — AI 가 지은 이름만', async () => {
  const got = await withLang('en', () => nameByEngine({ procName: 'Quote request', source: { subject: '40 molds' } }, { fetch: reply({ name: 'Quote request · 40 molds for Gana', generated: true }) }))
  assert.equal(got, 'Quote request · 40 molds for Gana')
  assert.match(reply.last.url, /\/generate-name$/)
  assert.deepEqual(reply.last.body, { kind: 'instance', source: { subject: '40 molds' }, process_name: 'Quote request', language: 'en' })
  assert.equal(await nameByEngine({ procName: '견적', source: { a: 1 } }, { fetch: reply({ name: '견적 · {"a": 1}', generated: false }) }), null)
  assert.equal(await nameByEngine({ procName: '견적', source: { a: 1 } }, { fetch: reply({ name: '견적 · 옛 응답' }) }), null) // completion before the flag
  assert.equal(await nameByEngine({ procName: '견적', source: { a: 1 } }, { fetch: reply({ detail: 'x' }, 500) }), null)
  assert.equal(await nameByEngine({ procName: '견적', source: { a: 1 } }, { fetch: async () => { throw new Error('ECONNREFUSED') } }), null)
  // Korean is the default
  await withLang('ko', () => nameByEngine({ procName: '견적', source: { a: 1 } }, { fetch: reply({ name: 'x', generated: true }) }))
  assert.equal(reply.last.body.language, 'ko')
})

test('IN-U-05 지도 건 이름 넣기 — 자리 표시 이름일 때만', async () => {
  const sql = []
  const q = async (text, params) => { sql.push({ text, params }); return /^update bpm_proc_inst/.test(text) && params[2] === '견적 요청 처리 · 교육장 인테리어' ? [{ proc_inst_id: params[0], proc_inst_name: params[1] }] : [] }
  const fetchOk = reply({ name: '견적 요청 처리 · 교육장 30석 인테리어', generated: true })
  const named = await nameInstance({ instId: 'onto-map.x', provisional: '견적 요청 처리 · 교육장 인테리어', procName: '견적 요청 처리', source: { subject: '교육장 인테리어', body: '', customer: null } }, { q, fetch: fetchOk })
  assert.equal(named, '견적 요청 처리 · 교육장 30석 인테리어')
  assert.deepEqual(reply.last.body.source, { subject: '교육장 인테리어' }) // 빈 값은 보내지 않는다
  assert.match(sql[0].text, /proc_inst_name is not distinct from \$3/)
  // the name changed meanwhile → nothing updated
  assert.equal(await nameInstance({ instId: 'onto-map.x', provisional: '다른 이름', procName: '견적 요청 처리', source: { subject: 'a' } }, { q, fetch: fetchOk }), null)
  // nothing to name from → not even asked
  let asked = false
  assert.equal(await nameInstance({ instId: 'onto-map.x', provisional: 'p', procName: 'p', source: { subject: '', body: ' ' } }, { q, fetch: async () => { asked = true } }), null)
  assert.equal(asked, false)
  // the step's name is the provisional one → nothing to do
  const n0 = sql.length
  assert.equal(await nameInstance({ instId: 'onto-map.x', provisional: '견적 · a', procName: '견적', source: { subject: 'a' } }, { q, fetch: reply({ name: '견적 · a', generated: true }) }), null)
  assert.equal(sql.length, n0)
})

test('IN-U-06 engine.js 는 이름을 바꾸지 않는다 — 시작 때 이름 언어만 넘긴다', () => {
  const src = fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), '../lib/engine.js'), 'utf8')
  assert.doesNotMatch(src, /HANGUL|englishName|keepEnglishName/)
  assert.doesNotMatch(src, /update bpm_proc_inst set proc_inst_name/)
  assert.match(src, /name_language: lang\(\)/)
})

test('IN-U-07 건 대화방 제목 — 이름이 생기면 자리 표시 제목만 그 이름으로', async () => {
  const rooms = [
    { id: 'r1', title: '영업활동 프로세스 · 12월 25일 14:05' }, // made while the case had no name (Korean screen)
    { id: 'r2', title: '영업활동 프로세스 · Dec 25, 14:05' },  // … an English screen
    { id: 'r3', title: `영업활동 프로세스_${UUID}` },           // the old engine's name
    { id: 'r4', title: '가나정밀 미팅 메모' },                   // a person named it
    { id: 'r5', title: 'MES 도입 문의' },                        // the mail's subject, put there by the caller (stale)
  ]
  const sql = []
  let now = new Map(rooms.map((r) => [r.id, r.title])) // the titles as they are when the update runs
  // the update's condition, as the database applies it: only a room whose title is still the one read
  const q = async (text, params) => {
    sql.push({ text, params })
    if (/^select/.test(text.trim())) return rooms
    return params[0].filter((id, k) => now.get(id) === params[1][k]).map((id) => ({ id }))
  }
  const inst = { proc_inst_id: INST, proc_inst_name: '영업활동 프로세스 · 가나정밀 MES 도입', proc_def_id: DEF.id, start_date: AT }
  const n = await retitleThreads(inst, DEF, { stale: ['MES 도입 문의'] }, { q })
  assert.equal(n, 4)
  const upd = sql.find((x) => /^update pro_threads/.test(x.text.trim()))
  assert.deepEqual(upd.params, [['r1', 'r2', 'r3', 'r5'], rooms.filter((r) => r.id !== 'r4').map((r) => r.title), inst.proc_inst_name])
  assert.match(upd.text, /is not distinct from w\.old/)
  // a title given between the read and the write (a person renamed r2 meanwhile) is not overwritten
  now = new Map([...now, ['r2', '윤가람 메모']])
  assert.equal(await retitleThreads(inst, DEF, { stale: ['MES 도입 문의'] }, { q }), 3)
  // no meaningful name yet → nothing is read or written
  sql.length = 0
  assert.equal(await retitleThreads({ ...inst, proc_inst_name: DEF.name }, DEF, {}, { q }), 0)
  assert.equal(sql.length, 0)
})

test('IN-U-08 지도 건 이름 짓기 상한 · 제목 없는 지도 건', async () => {
  let release
  const gate = new Promise((ok) => { release = ok })
  const slow = async () => { await gate; return new Response(JSON.stringify({ name: '견적 · 지음', generated: true }), { status: 200 }) }
  const q = async () => []
  const run = (i) => nameInstance({ instId: `onto-map.${i}`, provisional: 'p', procName: '견적', source: { subject: `s${i}` } }, { q, fetch: slow, atOnce: 2 })
  const a = run(1), b = run(2)
  assert.equal(await run(3), null) // past the cap: not even asked — the provisional name stays
  release()
  await Promise.all([a, b])
  // a request without a subject: the process and when it started
  withLang('ko', () => assert.equal(instNameOf('견적 요청 처리', '', AT), '견적 요청 처리 · 12월 25일 14:05'))
  assert.equal(instNameOf('견적 요청 처리', '교육장', AT), '견적 요청 처리 · 교육장')
})
