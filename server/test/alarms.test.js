// 강력 알람 (lib/alarms.js): a routine's alarm level — kept as pro_schedules.state.alarm, chosen by a model reading the person's words
// (the skill alarm-level), never by word lists. No model here: the judge is a fake handed in.
//   cd server && node --test test/alarms.test.js
import test from 'node:test'
import assert from 'node:assert/strict'
import * as A from '../lib/alarms.js'
import { readSkillDir, bundledDir } from '../lib/skillPack.js'
import { withLang } from '../lib/lang.js'

const pack = { ...readSkillDir(bundledDir('alarm-level')), name: 'alarm-level', source: 'bundled' }
const s = { id: 's-1', name: '삼성전자 급락 감시', prompt: '삼성전자 주가를 보고 5% 넘게 떨어졌으면 알려 주세요' }
const fakeJudge = (probabilities, seen = []) => async (input) => { seen.push(input); return { probabilities, via: 'fake' } }
const on = () => true

test('LEVELS · alarmOf: 아주 긴급(strong · urgent) · 참고(info) · 그 밖은 보통 — 알림 등급으로도(urgencyOfRoutine)', () => {
  assert.deepEqual(A.LEVELS, ['urgent', 'normal', 'info', 'strong'])
  assert.equal(A.alarmOf({ state: { alarm: 'strong' } }), 'strong')
  assert.equal(A.alarmOf({ state: { alarm: 'urgent' } }), 'strong')
  assert.equal(A.alarmOf({ state: { alarm: 'info' } }), 'info')
  assert.equal(A.urgencyOfRoutine({ state: { alarm: 'strong' } }), 'urgent')
  assert.equal(A.urgencyOfRoutine({ state: { alarm: 'info' } }), 'info')
  assert.equal(A.urgencyOfRoutine({ state: {} }), 'normal')
  assert.equal(A.alarmOf({ state: { alarm: 'loud' } }), 'normal')
  assert.equal(A.alarmOf({ state: {} }), 'normal')
  assert.equal(A.alarmOf({ state: null }), 'normal')
  assert.equal(A.alarmOf(null), 'normal')
})

test('setAlarm: 내 루틴만, 아주 긴급(urgent · strong)은 state.alarm = strong, 참고는 info, 보통은 지운다 · 다른 값은 400', async () => {
  const calls = []
  const query = async (sql, params) => { calls.push({ sql, params }); return /^update/.test(sql) && params[1] === 'me' && params[0] !== 'p-1' ? [{ id: params[0] }] : /^select/.test(sql) && params[0] === 'p-1' ? [{ process_id: 'vacation' }] : [] }
  assert.equal(await A.setAlarm('me', 's-1', 'strong', { query }), 'strong')
  assert.match(calls[0].sql, /set state = coalesce\(state,'\{\}'::jsonb\) \|\| jsonb_build_object\('alarm',\$3::text\)/)
  assert.match(calls[0].sql, /where id=\$1 and user_id=\$2 and process_id is null/)
  assert.deepEqual(calls[0].params, ['s-1', 'me', 'strong'])
  assert.equal(await A.setAlarm('me', 's-1', 'urgent', { query }), 'urgent')
  assert.deepEqual(calls[1].params, ['s-1', 'me', 'strong'], 'urgent is kept as the older strong')
  assert.equal(await A.setAlarm('me', 's-1', 'info', { query }), 'info')
  assert.deepEqual(calls[2].params, ['s-1', 'me', 'info'])
  assert.equal(await A.setAlarm('me', 's-1', 'normal', { query }), 'normal')
  assert.match(calls[3].sql, /- 'alarm'/)
  // another person's routine: nothing changed, null
  assert.equal(await A.setAlarm('other', 's-1', 'strong', { query }), null)
  await assert.rejects(A.setAlarm('me', 's-1', 'loud', { query }), (e) => e.status === 400)
  assert.equal(calls.length, 6, 'a bad level never reaches the database (another\'s routine: the update, then the look for a process)')
  // a process's schedule: no level of its own — 400 (change notification-urgency-levels feedback rework)
  await assert.rejects(A.setAlarm('me', 'p-1', 'urgent', { query }), (e) => e.status === 400)
})

test('스킬 alarm-level: 기준 · 질문 · 보기 세 개가 들어 있고, 판정 입력에 사람의 말과 루틴이 붙는다', () => {
  assert.ok(pack.prompts.judge.length > 200)
  for (const k of ['question', 'option-strong', 'option-ask', 'option-normal', 'option-info']) assert.ok(pack.prompts[k], k)
  assert.equal(pack.rules.strongMin, 0.7)
  assert.equal(pack.rules.infoMin, 0.7)
  const input = A.judgeInput({ text: '삼성전자가 5% 넘게 떨어지면 알려줘', name: s.name, prompt: s.prompt, lang: 'ko' }, pack)
  assert.deepEqual(input.options.map((o) => o.key), ['strong', 'ask', 'normal', 'info'])
  assert.ok(input.options.every((o) => o.label && o.label !== o.key))
  assert.ok(input.state.startsWith(pack.prompts.judge.slice(0, 40)))
  assert.match(input.state, /사람이 한 말: «삼성전자가 5% 넘게 떨어지면 알려줘»/)
  assert.match(input.state, /루틴 이름: «삼성전자 급락 감시»/)
  assert.equal(input.question, pack.prompts.question)
})

test('levelOf: strong ≥ 0.7 → 강력, strong+ask ≥ 0.6 → 묻기, 그 밖 → 보통', () => {
  assert.equal(A.levelOf({ strong: 0.9, ask: 0, normal: 0 }).level, 'strong')
  assert.equal(A.levelOf({ strong: 0, ask: 0.8, normal: 0 }).level, 'ask')
  assert.equal(A.levelOf({ strong: 0.5, ask: 0.2, normal: 0.3 }).level, 'ask')
  assert.equal(A.levelOf({ strong: 0, ask: 0.5, normal: 0 }).level, 'normal')
  assert.equal(A.levelOf({ strong: 0, ask: 0, normal: 0.95 }).level, 'normal')
  assert.equal(A.levelOf(null).level, 'normal')
  assert.equal(A.levelOf({ strong: 'x' }).level, 'normal')
  // 참고 (info): when it alone holds infoMin — strong first
  assert.equal(A.levelOf({ info: 0.85, normal: 0.1 }).level, 'info')
  assert.equal(A.levelOf({ info: 0.5, normal: 0.5 }).level, 'normal')
  assert.equal(A.levelOf({ strong: 0.75, info: 0.75 }).level, 'strong')
  assert.equal(A.levelOf({ info: 0.6 }, { ...A.DEFAULTS, infoMin: 0.5 }).level, 'info')
})

test('decideAlarm: 판정 모델이 고른 대로 — strong · ask · normal', async () => {
  const seen = []
  const d = await A.decideAlarm({ text: '받을 때까지 울려줘', name: s.name, prompt: s.prompt }, { judgeFn: fakeJudge({ strong: 0.92, ask: 0, normal: 0 }, seen), available: on, pack })
  assert.deepEqual(d, { level: 'strong', p: 0.92, via: 'fake' })
  assert.equal(seen[0].options.length, 4)
  assert.equal((await A.decideAlarm({ text: '알림은 필요 없고 목록에 기록만 남겨 줘' }, { judgeFn: fakeJudge({ strong: 0, ask: 0, normal: 0.05, info: 0.9 }), available: on, pack })).level, 'info')
  assert.equal(seen[0].timeoutMs, 8000)
  assert.equal((await A.decideAlarm({ text: '삼성전자가 5% 넘게 떨어지면 알려줘' }, { judgeFn: fakeJudge({ strong: 0, ask: 0.85, normal: 0 }), available: on, pack })).level, 'ask')
  assert.equal((await A.decideAlarm({ text: '매일 아침 날씨 알려줘' }, { judgeFn: fakeJudge({ strong: 0, ask: 0, normal: 0.9 }), available: on, pack })).level, 'normal')
})

test('decideAlarm: 판정 모델이 없거나 오류 · 엉뚱한 답이면 보통(조용히)', async () => {
  let asked = 0
  const none = await A.decideAlarm({ text: '받을 때까지 울려줘' }, { judgeFn: async () => { asked++; return {} }, available: () => false, pack })
  assert.deepEqual(none, { level: 'normal', p: 0, via: 'none' })
  assert.equal(asked, 0)
  const warn = console.warn; console.warn = () => {}
  try {
    const err = await A.decideAlarm({ text: '받을 때까지 울려줘' }, { judgeFn: async () => { throw new Error('judge 503') }, available: on, pack })
    assert.deepEqual(err, { level: 'normal', p: 0, via: 'error' })
  } finally { console.warn = warn }
  assert.equal((await A.decideAlarm({ text: 'x' }, { judgeFn: async () => null, available: on, pack })).level, 'normal')
})

test('afterSchedule: 강력이면 저장하고 칩, 묻기면 두 단추 칩, 보통이면 아무것도 없다', async () => {
  const run = async (level, { setOk = true, lang = 'ko' } = {}) => {
    const sets = [], adds = []
    const r = await withLang(lang, () => A.afterSchedule({ userId: 'me', threadId: 't-1', s, text: '…' }, {
      decide: async () => ({ level, p: 0.9, via: 'fake' }),
      set: async (...a) => { sets.push(a); return setOk ? 'strong' : null },
      add: async (...a) => { adds.push(a) },
    }))
    return { r, sets, adds }
  }
  const strong = await run('strong')
  assert.deepEqual(strong.sets, [['me', 's-1', 'strong']])
  assert.equal(strong.adds.length, 1)
  assert.deepEqual(strong.adds[0].slice(0, 4), ['me', 't-1', 'agent', 'chip'])
  assert.deepEqual(strong.adds[0][4], { icon: 'bell', text: '강력 알람 · 받을 때까지 울려요 · 삼성전자 급락 감시', scheduleId: 's-1', alarm: 'strong' })
  assert.equal(strong.r.level, 'strong')

  const ask = await run('ask')
  assert.equal(ask.sets.length, 0, 'asking changes nothing until the person picks')
  assert.deepEqual(ask.adds[0][4], { icon: 'bell', text: '이 알림, 받을 때까지 울리는 강력 알람으로 할까요? · 삼성전자 급락 감시', scheduleId: 's-1', alarmAsk: true })

  const normal = await run('normal')
  assert.equal(normal.sets.length + normal.adds.length, 0)
  assert.equal(normal.r.chip, null)

  // the routine was gone before it could be set: nothing said
  const gone = await run('strong', { setOk: false })
  assert.equal(gone.adds.length, 0)
  assert.equal(gone.r.level, 'normal')

  // English mode
  const en = await run('ask', { lang: 'en' })
  assert.match(en.adds[0][4].text, /^Make this a strong alarm that rings until you tap Got it\? · /)
  const enStrong = await run('strong', { lang: 'en' })
  assert.match(enStrong.adds[0][4].text, /^Strong alarm · rings until you tap Got it · /)
})

test('웹 푸시: alarm_strong 은 만질 때까지 화면에 남고(requireInteraction) 제 태그 pgl-alarm-<id>, 다른 알림은 그대로', async () => {
  const { pushPayloads } = await import('../lib/notify.js')
  const rows = [
    { id: 'n1', type: 'alarm_strong', title: '삼성전자 급락 감시', description: '5.2% 떨어졌어요', url: '/chat/c/x', to_user: 'u1' },
    { id: 'n2', type: 'mission', title: '아침 뉴스', description: '오늘의 요약', url: '/chat/c/y', to_user: 'u1' },
  ]
  const [alarm, plain] = await pushPayloads('u1', ['u1'], rows)
  assert.deepEqual(alarm, { id: 'n1', type: 'alarm_strong', title: '강력 알람 · 삼성전자 급락 감시', body: '5.2% 떨어졌어요', url: '/chat/c/x', instId: null,
    tag: 'pgl-alarm-n1', renotify: true, requireInteraction: true })
  assert.equal(plain.requireInteraction, undefined)
  assert.equal(plain.tag, undefined)
  const [en] = await withLang('en', () => pushPayloads('u1', ['u1'], rows.slice(0, 1)))
  assert.equal(en.title, 'Strong alarm · 삼성전자 급락 감시')
})
