// 넘겨받은 일 — 준 사람의 뜻 읽기(lib/handoverIntent.js interpret — 스킬 skills/handover-intent)를 실제 모델로 잰다(HIN-E-01). 사례(cases.json)마다
// 실제 읽기를 부르고 부탁인지 · 무엇을 제안했는지(단계 · 물어볼 것) · 알아들은 것 · 단계 · 걸린 시간을 적는다. 사례는 기능 명세만 보고 썼다(녹화 ·
// 시험 문장 아님). 회사 · 사람 이름은 지어낸 것이다.
// 맞음: request 가 기대와 같고(기대가 있을 때), 부탁이면 mode 가 기대와 같고(기대가 있을 때), understoodHas 가 알아들은 것에 모두 있고,
// stepsLack(고유 이름 · 위험한 말)이 단계에 없다. 키는 HIN_EVAL_ENV 의 .env 에서 PRO_LLM_* 만 읽고 출력하지 않는다.
//   cd server && HIN_EVAL_ENV=<.env> node eval/handoverIntent/measure.mjs [--n 1] [--out <file.json>]
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const args = process.argv.slice(2)
const N = args.includes('--n') && Number(args[args.indexOf('--n') + 1]) > 0 ? Number(args[args.indexOf('--n') + 1]) : 1
const OUT = args.includes('--out') ? args[args.indexOf('--out') + 1] : ''
if (process.env.HIN_EVAL_ENV) {
  const env = Object.fromEntries(fs.readFileSync(process.env.HIN_EVAL_ENV, 'utf8').split('\n')
    .filter((l) => /^PRO_LLM_(BASE_URL|API_KEY|MODEL|FAST_MODEL)=/.test(l))
    .map((l) => { const i = l.indexOf('='); return [l.slice(0, i), l.slice(i + 1).trim().replace(/^["']|["']$/g, '')] }))
  Object.assign(process.env, env)
}
process.env.PRO_LLM_KEYS = 'off'
const HI = await import('../../lib/handoverIntent.js')
const { withLang } = await import('../../lib/lang.js')
const { config } = await import('../../config.js')
const { readSkillDir, bundledDir } = await import('../../lib/skillPack.js')
const pack = readSkillDir(bundledDir(HI.SKILL_PACK))
const rules = { ...HI.DEFAULTS, ...pack.rules, timeoutMs: 30000 }
const prompt = pack.prompts['read-intent']

const data = JSON.parse(fs.readFileSync(path.join(HERE, 'cases.json'), 'utf8'))
const rows = []
for (const c of data.cases) {
  for (let k = 0; k < N; k++) {
    const input = { place: c.place, from: c.from, to: c.to, note: c.note, done: c.done || '', material: c.material || {}, lines: c.lines || [] }
    const r = await withLang(c.lang || 'ko', () => HI.interpret({ ...input, today: HI.todayText(new Date('2026-12-10T10:00:00+09:00')) }, { rules, prompt }))
    const it = r.intent || null
    const got = { request: it ? true : r.none === 'not-a-request' ? false : null, mode: it?.mode || null }
    const e = c.expect || {}
    const why = []
    if (r.none && r.none !== 'not-a-request') why.push(`read ${r.none}${r.error ? ` (${r.error})` : ''}`)
    if (typeof e.request === 'boolean' && got.request !== e.request) why.push(`request ${got.request} ≠ ${e.request}`)
    if (e.mode && got.request === true && e.request !== false && got.mode !== e.mode) why.push(`mode ${got.mode} ≠ ${e.mode}`)
    for (const w of e.understoodHas || []) if (it && !it.understood.includes(w)) why.push(`understood lacks ${w}`)
    for (const w of e.stepsLack || []) if (it && it.steps.some((s) => s.includes(w))) why.push(`steps have ${w}`)
    const ok = !why.length
    rows.push({ id: c.id, group: c.group, run: k + 1, ok, why, got, understood: it?.understood || '', steps: it?.steps || [], ask: it?.ask || [], certainty: it?.certainty || null, ms: r.ms })
    console.log(`${ok ? '✔' : '✖'} ${c.id}#${k + 1} [${c.group}] request ${got.request} · ${got.mode || '-'}${it ? ` · ${it.certainty}` : ''} · ${r.ms} ms${why.length ? ` · ${why.join(' · ')}` : ''}`)
    if (it) console.log(`    알아들은 것: ${it.understood}\n    ${it.mode === 'ask' ? `물어볼 것: ${it.ask.join(' / ')}` : `단계: ${it.steps.join(' / ')}`}`)
  }
}
const pass = rows.filter((r) => r.ok).length
const ms = rows.map((r) => r.ms || 0).sort((a, b) => a - b)
const pct = (x) => ms[Math.min(ms.length - 1, Math.floor(x * ms.length))]
const groups = [...new Set(rows.map((r) => r.group))].map((g) => { const x = rows.filter((r) => r.group === g); return { group: g, pass: x.filter((r) => r.ok).length, total: x.length } })
const falseCards = rows.filter((r) => data.cases.find((c) => c.id === r.id)?.expect?.request === false && r.got.request === true).length
const missed = rows.filter((r) => data.cases.find((c) => c.id === r.id)?.expect?.request === true && r.got.request !== true).length
const summary = { model: config.llm.fastModel, at: new Date().toISOString(), pass, total: rows.length, groups, falseCards, missed, median: pct(0.5), p95: pct(0.95) }
console.log(`\nmodel ${summary.model} · ${pass}/${rows.length} as expected · ${groups.map((g) => `${g.group} ${g.pass}/${g.total}`).join(' · ')} · card on a non-request ${falseCards} · request missed ${missed} · median ${summary.median} ms · p95 ${summary.p95} ms`)
if (OUT) fs.writeFileSync(OUT, JSON.stringify({ ...summary, rows }, null, 1))
process.exit(0)
