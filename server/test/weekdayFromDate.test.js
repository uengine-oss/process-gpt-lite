// 요일은 날짜로 계산(change weekday-from-date — 스펙 openspec/changes/weekday-from-date/specs/date-weekday · project-room) — DB · 모델 없이.
// 2026-12-11 요청: 「요일이 질못됨. 입력단계에서 잘못 입력되었더라도 날짜기준으로 정확한 요일계산필요」.
//   WD-U-01 영어 화면의 날짜 글(src/i18n/translate.js): 원문에 적힌 요일 대신 날짜로 계산한 요일 · 연도가 없으면 가장 가까운 해
//   WD-U-02 마일스톤 칸 · 칩의 날짜(서버 · 화면)는 날짜로 계산한 요일 — 서버의 요일 계산은 lib/dayCalendar.js 한 곳(다시 내보내기)
//   WD-U-03 날짜를 읽는 모델의 입력에 달력: 약속 알림(그 사람의 시간대로 오늘 · 3주 목록 · 달 단위가 같은 날) · 메일 일정 · 대신 답 · 맡기기 의도 ·
//           그 밖의 호출(원칙 · 시작 카드 · 메일 답장 · 단계 초안 · 문서 채우기 · 단계 화면 · 브라우저 작업)은 달력을 넣는다(소스)
//   WD-U-04 스킬 weekday-calendar: 범위(-3 → 0 · 100 → 24 · 글자 → 기본값), turns false 면 에이전트 턴에 없음, 스킬을 못 읽으면 기본값
//   WD-U-05 마일스톤의 「글에 적힌 요일」: 모델의 0~6 만 받고, 날짜와 다를 때만 남김 · 칩 끝 알림(조사 · 영어 · 가장 이른 항목 · 시작날 먼저) ·
//           패널에서 날짜를 고치면 지움 · 이름만 고치면 그대로 · 되돌리기는 그대로 돌림 · 패널 · 되돌리기 칩에는 알림 없음 · 열린 줄의 글(화면)
//   WD-U-06 글에서 날짜 · 요일을 찾는 정규식이 없다(dayCalendar · 마일스톤) · 프롬프트는 스킬 파일에 한국어 · 영어로
//   cd server && node --test test/weekdayFromDate.test.js
import test, { after } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'

process.env.PRO_JUDGE_URL = 'http://127.0.0.1:9/judge'
process.env.PRO_JUDGE_LLM = '0'
process.env.PRO_TZ = 'Asia/Seoul'
const DC = await import('../lib/dayCalendar.js')
const M = await import('../lib/projectMilestones.js')
const E = await import('../lib/calendarEvent.js')
const AR = await import('../lib/agenda/read.js')
const UI = await import('../../src/milestones.js')
const TR = await import('../../src/i18n/translate.js')
const { withLang } = await import('../lib/lang.js')
const { pool } = await import('../lib/supa.js')
after(async () => { await pool.end().catch(() => {}) })

// 2026-12-11 (Fri) 12:00 in Seoul
const NOW = Date.parse('2026-12-11T03:00:00Z')
const src = (p) => fs.readFileSync(new URL(p, import.meta.url), 'utf8')

test('WD-U-01 영어 화면의 날짜 글: 원문의 요일이 아니라 날짜로 계산한 요일', () => {
  const t = TR.create({})
  assert.equal(t.tr('2026년 12월 18일 (목)'), 'Fri, Dec 18, 2026')
  assert.equal(t.tr('2026년 12월 18일 (금)'), 'Fri, Dec 18, 2026', '맞게 적힌 것은 그대로')
  assert.equal(t.tr('2027년 3월 18일 (월)'), 'Thu, Mar 18, 2027')
  // (no year: the nearest such day to today — this test runs near any day; the weekday is one of that day's in last · this · next year)
  const near = t.tr('12월 18일 (목) 오후 3:00')
  assert.match(near, /^(Thu|Fri|Sat), Dec 18, 3:00 PM$/, near)
  const y = new Date().getFullYear()
  const cands = [y - 1, y, y + 1].map((x) => `${x}-12-18`)
  const nearest = cands.reduce((a, b) => (Math.abs(Date.parse(b) - Date.now()) < Math.abs(Date.parse(a) - Date.now()) ? b : a))
  assert.equal(near, `${UI.weekday(nearest, true)}, Dec 18, 3:00 PM`)
  assert.equal(t.tr('12월 18일'), 'Dec 18', '요일이 없으면 붙이지 않는다')
  assert.equal(t.tr('2월 30일 (화)'), 'Feb 30', '없는 날이면 요일 없이')
})

test('WD-U-02 마일스톤 칸 · 칩 · 일정 글의 요일은 날짜로 계산 — 서버의 계산은 dayCalendar 한 곳', () => {
  assert.equal(DC.weekdayIndex('2026-12-18'), 5)
  assert.equal(DC.weekdayIndex('2026-02-30'), null)
  assert.equal(DC.weekdayName('2026-12-18', false), '금')
  assert.equal(DC.weekdayName('2026-12-20', true), 'Sun')
  assert.equal(DC.dayWithWeekday('2026-12-18', false), '2026-12-18(금)')
  assert.equal(DC.dayWithWeekday('2026-12-18', true), '2026-12-18 (Fri)')
  // the server's labels (re-exported) and the screen's
  assert.equal(M.weekday('2026-12-18'), '금')
  assert.equal(M.dayOf(NOW), '2026-12-11')
  assert.equal(M.spanLabel({ date: '2026-12-18', end: '2026-12-20' }, { now: '2026-12-11', en: false }), '12. 18.(금) ~ 12. 20.(일)')
  assert.equal(M.spanLabel({ date: '2026-12-21', end: '2026-12-23' }, { now: '2026-12-11', en: true }), 'Dec 21 (Mon) ~ Dec 23 (Wed)')
  assert.equal(UI.dayLabel('2026-12-18', { today: '2026-12-11' }), '12. 18.(금)')
  assert.equal(UI.endLabel({ date: '2026-12-18', end: '2026-12-20' }, { today: '2026-12-11' }), '~ 20.(일)')
  assert.equal(E.whenText({ date: '2026-12-18', start: '15:00' }), '12월 18일 (금) 오후 3:00')
  assert.equal(E.whenText({ date: '2026-12-18', start: null }, 'en'), 'Fri, Dec 18 (all day)')
  // no second computation left in the modules that had their own
  for (const f of ['../lib/projectMilestones.js', '../lib/calendarEvent.js', '../lib/agenda/read.js', '../lib/agenda/store.js', '../lib/agenda/trip.js']) {
    const s = src(f)
    assert.ok(!s.includes("'일월화수목금토'") && !s.includes("['일', '월', '화', '수', '목', '금', '토']"), `${f}: 요일 표가 남아 있지 않다`)
  }
})

test('WD-U-03 날짜를 읽는 모델의 입력에 달력 — 약속 알림은 그 사람의 시간대로 오늘 · 3주 목록 · 달 단위가 같은 날', async () => {
  // a calendar block: today, the months, Mondays marked, the instruction
  const block = DC.calendarBlock({ now: NOW, tz: 'Asia/Seoul', en: false, before: 1, after: 3, instruction: '날짜를 따른다' })
  const lines = block.split('\n')
  assert.equal(lines[0], '[달력 — 서버가 날짜로 계산한 요일(회사 시간대)]')
  assert.equal(lines[1], '오늘: 2026-12-11(금) · Asia/Seoul')
  assert.ok(lines.some((l) => l.startsWith('2026-11 | 1(일) / 2(월) 3(화)')), '지난달')
  const dec = lines.find((l) => l.startsWith('2026-12 | '))
  assert.ok(dec.includes('/ 14(월) 15(화) 16(수) 17(목) 18(금) 19(토) 20(일) / 21(월)'), dec)
  assert.ok(lines.some((l) => l.startsWith('2027-03 | 1(월)')), '3달 뒤까지')
  assert.ok(!lines.some((l) => l.startsWith('2027-04')), '4달 뒤는 없다')
  assert.equal(lines.at(-1), '날짜를 따른다')
  assert.ok(DC.calendarBlock({ now: NOW, en: true }).includes('2026-12 | 1(Tue) 2(Wed)'), '영어')
  // the agenda's input: today, the 3-week list and the months in the person's zone (2026-12-11 03:00 UTC is still the 10th in New York)
  const ny = AR.inputFor({ where: 'mail', now: new Date(NOW), tz: 'America/New_York', mail: { from: 'a', subject: 's', date: new Date(NOW), text: 't' } })
  assert.equal(ny.input.today, '2026-12-10 (목)')
  assert.ok(ny.input.calendar[0].startsWith('2026-12-10 (목)'), '3주 목록도 그 사람의 오늘')
  assert.ok(ny.input.months.some((l) => l.startsWith('2026-12 | ') && l.includes('10(목)')), '달 단위')
  assert.ok(ny.input.months[0].startsWith('2026-11'), '지난달부터(기본)')
  const seoul = AR.inputFor({ where: 'mail', now: new Date(NOW), tz: 'Asia/Seoul', mail: { from: 'a', subject: 's', date: new Date(NOW), text: 't' }, calendar: { monthsBefore: 0, monthsAfter: 1 } })
  assert.equal(seoul.input.today, '2026-12-11 (금)')
  assert.deepEqual(seoul.input.months.map((l) => l.slice(0, 7)), ['2026-12', '2027-01'], '스킬 범위')
  // the mail event reading: months in the person's zone, in the input it sends
  const MC = await import('../lib/mailCard.js')
  let sent = null
  await MC.readEvent({ card: { verb: 'Calendar', text: '교육 일정', prompt: '' }, mail: { from: 'x', subject: '교육 안내', date: new Date(NOW), text: '12월 18일(목) 오후 2시' }, tz: 'Asia/Seoul', now: new Date(NOW) },
    { skill: { rules: { textChars: 6000, defaultDurationMin: 60 }, prompts: { 'read-event': 'P' }, version: 't' }, json: async (sys, user) => { sent = JSON.parse(user); return { title: '교육', date: '2026-12-18', start: '14:00' } } })
  assert.ok(sent.months.some((l) => l.includes('18(Fri)')), '메일 일정 입력의 달력')
  assert.equal(sent.today, '2026-12-11 (Fri)')
  // the away reply's composer gets the calendar beside the chosen material
  const AP = await import('../lib/awayReply/pipeline.js')
  const seen = []
  const chat = async ({ messages }) => { seen.push(messages.at(-1).content); return seen.length === 1 ? { content: JSON.stringify({ decision: 'answer', confidence: 0.95, usable_ids: ['f1'], grounded: true, reason: 'ok' }) } : { content: '교육은 12월 18일(금)이에요.' } }
  const r = await AP.answer({ owner: '정하윤', question: '교육 언제예요?', kept: [{ ref: 'r1', source: 'note', text: '교육 12월 18일(목)', kind: 'note' }], prompts: { judge: 'J', compose: 'C' },
    chat, model: 'm', calendar: block, deadline: Date.now() + 10000 })
  assert.equal(r.final, 'answer')
  assert.equal(JSON.parse(seen[1]).calendar, block, '답 쓰기 입력에 달력')
  // the handover intent's message carries it
  const HI = await import('../lib/handoverIntent.js')
  const msgs = HI.messagesOf({ place: 'project', from: 'a', to: 'b', note: '18일(목)까지 초안', today: '2026년 12월 11일 금요일', calendar: block }, { prompt: 'P' })
  assert.ok(msgs[1].content.includes('2026-12 | 1(화)'), '맡기기 의도 입력에 달력')
  // the other calls put it in their input (each needs the database or a run — read from the source)
  for (const [f, what] of [['../lib/projectNote.js', '원칙'], ['../lib/chatProject.js', '시작 카드'], ['../lib/mailReply.js', '메일 답장'], ['../lib/ontology/run.js', '단계 초안'],
    ['../lib/ontology/stepdoc.js', '문서 채우기'], ['../lib/stepUi/index.js', '단계 화면'], ['../lib/browser.js', '브라우저 작업'], ['../lib/projectMilestones.js', '마일스톤'],
    ['../lib/handoverIntent.js', '맡기기 의도'], ['../lib/awayReply/service.js', '대신 답']]) {
    assert.ok(/DC\.readCalendar(Safe)?\(/.test(src(f)), `${what}: 달력을 넣는다`)
  }
  assert.ok(/DC\.calendarSkill\(\)/.test(src('../lib/agenda/rooms.js')) && /DC\.calendarSkill\(\)/.test(src('../lib/agenda/mail.js')), '약속 알림: 회사 스킬의 범위')
})

test('WD-U-04 스킬 weekday-calendar: 범위 · turns · 못 읽으면 기본값', async () => {
  const months = (o) => DC.monthLines({ now: NOW, tz: 'Asia/Seoul', en: false, ...o }).map((l) => l.slice(0, 7))
  assert.deepEqual(months({ before: 1, after: 1 }), ['2026-11', '2026-12', '2027-01'], 'monthsAfter 1 → 지난달 · 이번 달 · 다음 달')
  assert.deepEqual(months({ before: 0, after: -3 }), ['2026-12'], '음수 → 0')
  assert.equal(months({ before: 0, after: 100 }).length, 25, '100 → 24달 뒤까지')
  assert.equal(months({ before: 99, after: 0 }).length, 13, '지난 달 수는 12까지')
  assert.equal(months({ before: 'abc', after: null }).length, 1 + DC.DEFAULTS.monthsBefore + DC.DEFAULTS.monthsAfter, '숫자가 아니면 기본값')
  assert.equal(DC.clampMonths('2', 24, 3), 2)
  // the bundled skill: rules and the four prompts
  const sk = await DC.calendarSkill()
  assert.deepEqual([sk.rules.turns, sk.rules.monthsBefore, sk.rules.monthsAfter, sk.rules.browserMonthsAfter], [true, 1, 3, 1])
  for (const p of ['turn', 'turn-en', 'read', 'read-en']) assert.ok(sk.prompts[p]?.length > 40, p)
  const turn = await withLang('ko', () => DC.turnCalendar({ now: NOW, skill: sk }))
  assert.ok(turn.includes('오늘: 2026-12-11(금)') && turn.includes(sk.prompts.turn), '턴의 달력 + 지시')
  const turnEn = await withLang('en', () => DC.turnCalendar({ now: NOW, skill: sk }))
  assert.ok(turnEn.includes('Today: 2026-12-11 (Fri)') && turnEn.includes(sk.prompts['turn-en']), '영어')
  assert.equal(await DC.turnCalendar({ now: NOW, skill: { rules: { ...sk.rules, turns: false }, prompts: sk.prompts } }), '', 'turns false')
  const narrow = await DC.turnCalendar({ now: NOW, skill: { rules: { ...sk.rules, monthsAfter: 1 }, prompts: sk.prompts } })
  assert.deepEqual(narrow.split('\n').filter((l) => /^\d{4}-\d{2} \| /.test(l)).map((l) => l.slice(0, 7)), ['2026-11', '2026-12', '2027-01'])
  // the browser's: this month and the next; the reading's instruction
  const br = await DC.readCalendar({ now: NOW, skill: sk, use: 'browser', en: true })
  assert.deepEqual(br.split('\n').filter((l) => /^\d{4}-\d{2} \| /.test(l)).map((l) => l.slice(0, 7)), ['2026-12', '2027-01'])
  assert.ok(br.endsWith(sk.prompts['read-en']))
  // a skill that cannot be read: today and the months, no instruction
  const bare = DC.calendarBlock({ now: NOW, en: false, instruction: '' })
  assert.ok(!bare.includes('따른다') && bare.includes('오늘: 2026-12-11(금)'))
})

test('WD-U-05 마일스톤의 「글에 적힌 요일」: 다를 때만 남기고, 칩 끝에서 알린다', () => {
  // the model's numbers: an integer 0–6 only
  assert.equal(DC.saidMismatch('2026-12-18', 4), 4)
  assert.equal(DC.saidMismatch('2026-12-18', 5), null, '맞으면 없음')
  for (const bad of [null, undefined, '', 7, -1, 4.5, 'thu', '목']) assert.equal(DC.saidMismatch('2026-12-18', bad), null, String(bad))
  const j = { milestones: [{ title: '1차 교육', date: '2026-12-18', end: '2026-12-20', kind: 'event', confidence: 0.9, saidWeekday: 4, saidEndWeekday: 6 },
    { title: '2차 교육', date: '2026-12-21', end: '2026-12-23', kind: 'event', confidence: 0.9, saidWeekday: '화', saidEndWeekday: 3 }] }
  const ops = M.opsFromModel(j)
  assert.deepEqual([ops.add[0].saidWeekday, ops.add[0].saidEndWeekday], [4, 6])
  assert.equal(ops.add[1].saidWeekday, undefined, '숫자가 아니면 버림')
  assert.equal(ops.add[1].saidEndWeekday, 3)
  const list = M.applyOps(M.emptyList(), ops)
  const one = list.items.find((x) => x.title === '1차 교육'), two = list.items.find((x) => x.title === '2차 교육')
  assert.deepEqual(one.said, { weekday: 4, endWeekday: 6 }, '시작날 · 끝날 모두 어긋남')
  assert.equal(two.said, undefined, '23일은 수요일 — 맞으면 남기지 않음')
  // the chip: the earliest item with one, its first day first
  const d = M.diff(null, list)
  const fill = withLang('ko', () => M.changeText(d, { kind: 'fill', now: '2026-12-11' }))
  assert.equal(fill, '마일스톤을 채웠어요: 12. 18.(금) ~ 12. 20.(일) 1차 교육 외 1개 · 글에는 (목)으로 적혀 있었지만 12. 18.은 (금)이에요')
  const en = withLang('en', () => M.changeText(d, { kind: 'fill', now: '2026-12-11' }))
  assert.ok(en.endsWith(' · The text said (Thu), but Dec 18 is a (Fri)'), en)
  // only the last day off: that one, 로 after a vowel
  const endOnly = M.applyOps(M.emptyList(), { add: [{ title: '2차', date: '2026-12-21', end: '2026-12-23', saidWeekday: 1, saidEndWeekday: 4 }] })
  assert.ok(withLang('ko', () => M.changeText(M.diff(null, endOnly), { kind: 'update', now: '2026-12-11' })).endsWith(' · 글에는 (목)으로 적혀 있었지만 12. 23.은 (수)이에요'))
  const tue = M.applyOps(M.emptyList(), { add: [{ title: '2차', date: '2026-12-21', saidWeekday: 2 }] })
  assert.equal(withLang('ko', () => M.changeText(M.diff(null, tue), { kind: 'say', now: '2026-12-11' })), '마일스톤에 넣었어요: 12. 21.(월) 2차 · 글에는 (화)로 적혀 있었지만 12. 21.은 (월)이에요')
  // a year that is not this one
  const far = M.applyOps(M.emptyList(), { add: [{ title: '오픈', date: '2027-03-18', saidWeekday: 3 }] })
  assert.ok(withLang('ko', () => M.changeText(M.diff(null, far), { kind: 'update', now: '2026-12-11' })).endsWith('글에는 (수)로 적혀 있었지만 2027. 3. 18.은 (목)이에요'))
  // no note on the panel's own changes, removals or undos
  assert.ok(!withLang('ko', () => M.changeText(d, { kind: 'add', now: '2026-12-11' })).includes('글에는'))
  // the panel: days moved — gone; only the name — kept
  const renamed = M.applyOps(list, { change: [{ id: one.id, title: '1차 바이브 교육', date: one.date, end: one.end }] }, { person: true })
  assert.deepEqual(renamed.items.find((x) => x.id === one.id).said, { weekday: 4, endWeekday: 6 }, '이름만 고치면 그대로')
  const moved = M.applyOps(list, { change: [{ id: one.id, date: '2026-12-19', end: '2026-12-20' }] }, { person: true })
  const mv = moved.items.find((x) => x.id === one.id)
  assert.equal(mv.said, undefined, '패널에서 날짜를 고치면 지움')
  const md = M.diff(list, moved)
  assert.ok(!withLang('ko', () => M.changeText(md, { kind: 'edit', now: '2026-12-11' })).includes('글에는'), '고친 칩에는 없음')
  // the model moves it with a new source's weekday
  const remodel = M.applyOps(list, { change: [{ id: one.id, date: '2026-12-25', end: null, saidWeekday: 4 }] })
  assert.deepEqual(remodel.items.find((x) => x.id === one.id).said, { weekday: 4 })
  // undo: the item as it was, its written weekday too
  const back = M.undoOn(moved, M.changeOf(md, { kind: 'edit', by: 'person' }))
  assert.deepEqual(back.items.find((x) => x.id === one.id).said, { weekday: 4, endWeekday: 6 })
  // kept through the stored list (normalize) and shown on the opened row (the screen)
  const stored = M.normalize(JSON.parse(JSON.stringify(list)))
  assert.deepEqual(stored.items.find((x) => x.title === '1차 교육').said, { weekday: 4, endWeekday: 6 })
  assert.deepEqual(M.normalize({ items: [{ title: 'x', date: '2026-12-18', said: { weekday: 5 } }] }).items[0].said, undefined, '맞는 요일은 저장해도 남지 않음')
  assert.equal(UI.saidNote(one, { today: '2026-12-11' }), '글에는 (목)으로 적혀 있었어요 — 12. 18.은 (금)')
  assert.equal(UI.saidNote({ date: '2026-12-21', said: { weekday: 2 } }, { today: '2026-12-11' }), '글에는 (화)로 적혀 있었어요 — 12. 21.은 (월)')
  assert.equal(UI.saidNote({ date: '2026-12-18', end: '2026-12-20', said: { endWeekday: 6 } }, { today: '2026-12-11', en: true }), 'The text said (Sat) — Dec 20 is a (Sun)')
  assert.equal(UI.saidNote({ date: '2026-12-18' }), '')
})

test('WD-U-06 글에서 날짜 · 요일을 찾는 정규식이 없고, 프롬프트는 스킬 파일에 한국어 · 영어로', () => {
  for (const f of ['../lib/dayCalendar.js', '../lib/projectMilestones.js']) {
    const s = src(f)
    const patterns = [...s.matchAll(/\/\^?\(?[^/\n]{2,}\/[gimsuy]*\.(?:test|exec)|\/\^[^/\n]+\$\/[gimsuy]*/g)].map((m) => m[0])
    for (const p of patterns) assert.ok(!/[가-힣]/.test(p), `${f}: 낱말을 맞히는 정규식 ${p}`)
  }
  const dir = new URL('../../skills/weekday-calendar/', import.meta.url)
  assert.ok(fs.existsSync(new URL('SKILL.md', dir)) && fs.existsSync(new URL('rules.json', dir)))
  for (const p of ['turn', 'turn-en', 'read', 'read-en']) assert.ok(fs.readFileSync(new URL(`prompts/${p}.md`, dir), 'utf8').trim().length > 40, p)
  for (const p of ['fill', 'fill-en', 'update', 'update-en', 'say', 'say-en']) {
    const t = fs.readFileSync(new URL(`../../skills/project-milestones/prompts/${p}.md`, import.meta.url), 'utf8')
    assert.ok(t.includes('saidWeekday') && t.includes('saidEndWeekday'), `${p}: 적힌 요일 칸`)
  }
  assert.equal(JSON.parse(fs.readFileSync(new URL('../../skills/project-milestones/rules.json', import.meta.url), 'utf8')).calendarMonths, 12)
})
