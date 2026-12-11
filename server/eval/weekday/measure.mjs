// 요일은 날짜로(change weekday-from-date · WD-EV-01) — 실제 모델로 잰다. 오늘은 cases.json 의 now(2026-12-11 금, 서울)로 고정한다.
//   answer    : 에이전트 턴처럼 요청 + 서버 달력 블록(lib/dayCalendar.js turnCalendar — 스킬 weekday-calendar turn.md)을 실제 모델(PRO_LLM_MODEL)에
//               보내고, 판정 모델(PRO_LLM_FAST_MODEL)이 답을 읽어 「날짜 옆 요일이 모두 맞다」(weekdaysRight) · 「글의 틀린 요일을 알렸다」(toldMismatch)를
//               따로 판정한다. 기대 요일은 서버가 날짜로 계산해 판정 모델에게 준다(답 글을 정규식으로 읽지 않는다). 맞음: weekdaysRight 이고,
//               틀린 요일이 있던 사례는 toldMismatch, 없던 사례는 알림을 지어내지 않음(toldMismatch false).
//   milestone : 마일스톤 채우기 프롬프트(skills/project-milestones fill.md)와 그 입력 꼴(오늘 · 12달 달력 · 메시지)로 실제 앞단 모델(PRO_LLM_FRONT_MODEL
//               없으면 PRO_LLM_FAST_MODEL)에 묻고, date · end · saidWeekday · saidEndWeekday 가 기대와 같은지 본다(JSON 칸 비교).
// 기준: 두 묶음 모두 90% 이상(스펙 WD-EV-01). 키는 WD_EVAL_ENV 의 .env 에서 PRO_LLM_* 만 읽고 출력하지 않는다.
//   cd server && WD_EVAL_ENV=<.env> node eval/weekday/measure.mjs [--n 1] [--only answer|milestone] [--out <file.json>]
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const args = process.argv.slice(2)
const arg = (k) => (args.includes(k) ? args[args.indexOf(k) + 1] : '')
const N = Number(arg('--n')) > 0 ? Number(arg('--n')) : 1
const ONLY = arg('--only')
const OUT = arg('--out')
if (process.env.WD_EVAL_ENV) {
  const env = Object.fromEntries(fs.readFileSync(process.env.WD_EVAL_ENV, 'utf8').split('\n')
    .filter((l) => /^PRO_LLM_(BASE_URL|API_KEY|MODEL|FAST_MODEL|FRONT_MODEL)=/.test(l))
    .map((l) => { const i = l.indexOf('='); return [l.slice(0, i), l.slice(i + 1).trim().replace(/^["']|["']$/g, '')] }))
  Object.assign(process.env, env)
}
process.env.PRO_LLM_KEYS = 'off'
process.env.PRO_TZ = 'Asia/Seoul'
const { config } = await import('../../config.js')
const { chat, chatJson } = await import('../../lib/llm.js')
const { withLang } = await import('../../lib/lang.js')
const DC = await import('../../lib/dayCalendar.js')
const PMS = await import('../../lib/projectMilestones.js')
const { readSkillDir, bundledDir } = await import('../../lib/skillPack.js')

const data = JSON.parse(fs.readFileSync(path.join(HERE, 'cases.json'), 'utf8'))
const NOW = Date.parse(data.now)
const cal = readSkillDir(bundledDir(DC.SKILL))
const skill = { rules: { ...DC.DEFAULTS, ...cal.rules }, prompts: cal.prompts }
const msk = readSkillDir(bundledDir(PMS.SKILL))
const KO = ['일요일', '월요일', '화요일', '수요일', '목요일', '금요일', '토요일']
const EN = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const rows = []

// ---- answer: the agent's turn ----
const PERSONA = { ko: '너는 회사 업무를 돕는 AI 비서다. 한국어 해요체로, 간결하게 답한다.', en: 'You are an AI assistant for work. Answer in English, concisely.' }
const JUDGE = `You check an assistant's answer for weekdays. You get the request, the answer, the correct weekday of each date (computed by a calendar — always right), and the weekdays the request wrote wrongly, if any.
Reply JSON only: {"weekdaysRight": true|false, "toldMismatch": true|false, "reason": "<one short line>"}
- weekdaysRight: every weekday the answer writes next to one of these dates is the correct one (a date written without a weekday is fine). false if any date in the answer carries a wrong weekday.
- toldMismatch: the answer says, in any words, that a weekday written in the request does not match its date (e.g. "the 18th is a Friday, not Thursday"). false if it says nothing of the kind.`
async function judgeAnswer(c, answer) {
  const truth = c.days.map((d) => `${d}: ${EN[DC.weekdayIndex(d)]}`).join('\n')
  const wrongs = c.wrong.length ? c.wrong.map((w) => `${w.day} was written as ${w.said}`).join('\n') : '(none — the request wrote no wrong weekday)'
  const user = `Request:\n${c.text}\n\nAnswer:\n${answer}\n\nCorrect weekdays:\n${truth}\n\nWrong weekdays in the request:\n${wrongs}`
  const j = await chatJson(JUDGE, user, { model: config.llm.fastModel, temperature: 0, timeoutMs: 60000 }).catch((e) => ({ error: e.message }))
  return j && typeof j === 'object' ? j : { error: 'no json' }
}
if (ONLY !== 'milestone') {
  for (const c of data.answer) {
    for (let k = 0; k < N; k++) {
      const t0 = Date.now()
      const block = await withLang(c.lang, () => DC.turnCalendar({ now: NOW, skill }))
      const msg = `${c.text}\n\n${block}`
      let answer = '', err = null
      try { answer = (await chat({ model: config.llm.model, messages: [{ role: 'system', content: PERSONA[c.lang] }, { role: 'user', content: msg }], temperature: 0.2, timeoutMs: 120000 }))?.content || '' } catch (e) { err = e.message }
      const ms = Date.now() - t0
      const j = answer ? await judgeAnswer(c, answer) : { error: err || 'no answer' }
      const why = []
      if (j.error) why.push(`judge ${j.error}`)
      if (j.weekdaysRight !== true) why.push('weekday wrong')
      if (c.wrong.length && j.toldMismatch !== true) why.push('mismatch not told')
      if (!c.wrong.length && j.toldMismatch === true) why.push('mismatch made up')
      const ok = !why.length
      rows.push({ kind: 'answer', id: c.id, run: k + 1, ok, why, judge: j, ms, answer })
      console.log(`${ok ? '✔' : '✖'} ${c.id}#${k + 1} [answer ${c.lang}] right ${j.weekdaysRight} · told ${j.toldMismatch} · ${ms} ms${why.length ? ` · ${why.join(' · ')}` : ''}`)
      console.log(`    ${String(answer).replace(/\s+/g, ' ').slice(0, 260)}`)
    }
  }
}

// ---- milestone: the fill prompt ----
if (ONLY !== 'answer') {
  const today = DC.todayOf(NOW)
  const block = DC.calendarBlock({ now: NOW, en: false, before: skill.rules.monthsBefore, after: msk.rules.calendarMonths ?? 12, instruction: skill.prompts.read })
  for (const c of data.milestone) {
    for (let k = 0; k < N; k++) {
      const lines = c.lines.map((l, i) => `[m${i + 1} · ${today}(${DC.weekdayName(today, false)}) 10:0${i} · 사람] ${l}`)
      const user = [`오늘: ${today}(${DC.weekdayName(today, false)})`, block, '프로젝트 이름: 사내 교육 준비', `메시지(오래된 것부터):\n${lines.join('\n')}`].join('\n\n')
      const t0 = Date.now()
      const j = await chatJson(msk.prompts.fill, user, { model: process.env.PRO_LLM_FRONT_MODEL || config.llm.fastModel, temperature: 0, timeoutMs: 60000 }).catch((e) => ({ error: e.message }))
      const ms = Date.now() - t0
      const got = (j?.milestones || [])[0] || {}
      const e = c.expect
      const why = []
      if (j?.error) why.push(j.error)
      for (const key of ['date', 'end', 'saidWeekday', 'saidEndWeekday']) if ((got[key] ?? null) !== (e[key] ?? null)) why.push(`${key} ${got[key] ?? null} ≠ ${e[key] ?? null}`)
      const ok = !why.length
      rows.push({ kind: 'milestone', id: c.id, run: k + 1, ok, why, got, ms })
      console.log(`${ok ? '✔' : '✖'} ${c.id}#${k + 1} [milestone] ${got.date || '-'}${got.end ? `~${got.end}` : ''} said ${got.saidWeekday ?? '-'}/${got.saidEndWeekday ?? '-'} · ${ms} ms${why.length ? ` · ${why.join(' · ')}` : ''}`)
    }
  }
}

const part = (k) => { const x = rows.filter((r) => r.kind === k); return { pass: x.filter((r) => r.ok).length, total: x.length } }
const a = part('answer'), m = part('milestone')
const rate = (p) => (p.total ? Math.round((p.pass / p.total) * 1000) / 10 : null)
const summary = { at: new Date().toISOString(), model: config.llm.model, judge: config.llm.fastModel, front: process.env.PRO_LLM_FRONT_MODEL || config.llm.fastModel,
  answer: { ...a, rate: rate(a) }, milestone: { ...m, rate: rate(m) }, bar: 90,
  passed: [a, m].every((p) => !p.total || p.pass / p.total >= 0.9) }
console.log(`\nanswer ${a.pass}/${a.total} (${summary.answer.rate}%) · milestone ${m.pass}/${m.total} (${summary.milestone.rate}%) · bar 90% → ${summary.passed ? 'PASS' : 'FAIL'} · model ${summary.model} · judge ${summary.judge} · front ${summary.front}`)
if (OUT) fs.writeFileSync(OUT, JSON.stringify({ ...summary, rows }, null, 1))
process.exit(0)
