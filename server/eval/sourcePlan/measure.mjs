// 브라우저 작업의 계획이 맡은 스킬의 본문을 읽고 일의 꼴에 맞는 단계를 넣는가 — 변경 notebooklm-sources-from-project-docs(2026-12-20 PO 피드백:
// 「노트북엘엠에 소스로 넣을때부터 본뮨 내용의 링크를 쪼개어 하나씩 넣을 목록화를 그 사이에 한번 해줬어야하는 단계로 인식했느냐」 ·
// 「스킬화를 통하여 … 관련한 유형의 작업을 위한 스킬 찾기를 우선하는 기본적인 틀」).
//   plans: 사례마다 실제 계획(lib/browser.js plan — 그 작업이 맡은 스킬의 본문을 읽는다)을 부르고, 나온 단계를 판정 모델(lib/judge.js)이
//          읽어 어느 꼴인지 고른다 — doc_links(문서 속 링크를 목록으로 만든 뒤 하나씩 넣음) · upload_doc(문서 파일 자체를 올림) ·
//          given_link(작업이 준 링크 · 영상 주소를 넣음) · none(그 밖의 일). doc_links 사례는 넣기 전에 목록을 사람에게 알리는지도 따로 센다.
//          사례는 두 벌: cases.dev.json(스킬을 쓰는 동안 본 것) · cases.holdout.json(기능 명세만 보고 따로 쓴 것 — 스킬을 고치는 동안 보지 않는다).
//   asks:  사람에게 하려는 질문이 「문서에 있을 수 있는 내용을 붙여 넣어 달라」인지(asksForContent).
// 문서 · 회사 이름은 지어낸 것이다. 키는 SP_EVAL_ENV 의 .env 에서 PRO_LLM_* 만 읽고 출력하지 않는다.
//   cd server && SP_EVAL_ENV=<.env> node eval/sourcePlan/measure.mjs [--set dev|holdout|all] [--n 3] [--only plans|asks] [--out <file.json>]
//     --body with|without|both   the skill's body in the plan (with — as the app does; without — the goal alone, as before this change;
//                                both — each case both ways, for how long the plan takes and what shape it has with and without the body)
//     --effort low · --max-tokens N   the plan call asked otherwise than the app asks it (the app: effort low · 1,500 tokens — PLAN_CALL)
// A case that does not come out as expected says why: no plan (the planner's error — 30 s is the app's limit, STEP.planMs), an empty plan,
// or the grader's own error (its 15 s) — a grader that did not answer is not the plan's failure.
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const args = process.argv.slice(2)
const opt = (k) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : '' }
const N = Number(opt('--n')) > 0 ? Number(opt('--n')) : 1
const SET = opt('--set') || 'holdout'
const ONLY = opt('--only')
const OUT = opt('--out')
const BODY = opt('--body') || 'with'
const EFFORT = opt('--effort')
const MAX_TOKENS = Number(opt('--max-tokens')) || 0
if (process.env.SP_EVAL_ENV) {
  const env = Object.fromEntries(fs.readFileSync(process.env.SP_EVAL_ENV, 'utf8').split('\n')
    .filter((l) => /^PRO_LLM_(BASE_URL|API_KEY|MODEL|FAST_MODEL)=/.test(l))
    .map((l) => { const i = l.indexOf('='); return [l.slice(0, i), l.slice(i + 1).trim().replace(/^["']|["']$/g, '')] }))
  Object.assign(process.env, env)
}
// the LLM, not a judge server (production behind the gateway has none)
process.env.PRO_JUDGE_URL = ''
process.env.PRO_LLM_KEYS = 'off'
const B = await import('../../lib/browser.js')
const { browserSkill } = await import('../../lib/browserSkills.js')
const FL = await import('../../lib/fileLinks.js')
const { judge } = await import('../../lib/judge.js')
const { chat } = await import('../../lib/llm.js')
// the plan call as the app makes it, or with a cure being measured (effort · max tokens) — the app's own call is not changed here
const planAsk = (o) => chat({ ...o, ...(EFFORT ? { effort: EFFORT } : {}), ...(MAX_TOKENS ? { maxTokens: MAX_TOKENS } : {}) })
const { config } = await import('../../config.js')

const KIND_OPTIONS = [
  { key: 'doc_links', label: 'The steps first make a list of the web links inside a document (a file), then add those links to the site one at a time' },
  { key: 'upload_doc', label: 'The steps upload the document (the file) itself to the site' },
  { key: 'given_link', label: 'The steps put on the site a link or video address the task itself gives' },
  { key: 'none', label: 'None of these: the steps do other work' },
]
const SHOW_OPTIONS = [
  { key: 'yes', label: 'Yes: before adding them, a step tells the person (or shows them) the list of what will go in' },
  { key: 'no', label: 'No: no step tells the person the list before adding' },
]
const pick = (p) => Object.entries(p || {}).sort((a, b) => b[1] - a[1])[0]?.[0] || ''
const median = (xs) => { const s = [...xs].sort((a, b) => a - b); return s[Math.floor(s.length / 2)] ?? 0 }
const rows = []

if (ONLY !== 'asks') {
  const sets = SET === 'all' ? ['dev', 'holdout'] : [SET]
  for (const set of sets) {
    const { cases } = JSON.parse(fs.readFileSync(path.join(HERE, `cases.${set}.json`), 'utf8'))
    for (const c of cases) {
      const sk = c.skill ? browserSkill(c.skill) : null
      if (c.skill && !sk) throw new Error(`no browser skill ${c.skill}`)
      for (const body of BODY === 'both' ? ['with', 'without'] : [BODY]) {
      for (let k = 0; k < N; k++) {
        const t0 = Date.now()
        let p = null, error = ''
        // (without: the skill given an empty body — the plan reads the goal alone, as before this change)
        try { p = await B.plan(c.goal, '', '', sk, { ask: planAsk, ...(body === 'without' ? { body: '' } : {}) }) } catch (e) { error = e.message }
        const planMs = Date.now() - t0
        const steps = Array.isArray(p?.steps) ? p.steps.map(String) : []
        const state = `Task: ${c.goal}\nPlanned steps:\n${steps.map((x, i) => `${i + 1}. ${x}`).join('\n')}`
        const kind = steps.length ? await judge({ state, question: 'What do these steps do with the material the task names?', options: KIND_OPTIONS, timeoutMs: 15000 }).catch((e) => ({ error: e.message })) : null
        const got = pick(kind?.probabilities)
        const show = got === 'doc_links' ? pick((await judge({ state, question: 'Do the steps tell the person the list before adding it?', options: SHOW_OPTIONS, timeoutMs: 15000 }).catch(() => null))?.probabilities) : ''
        const why = error ? `no plan: ${error}` : !steps.length ? 'empty plan (no steps)' : kind?.error ? `grader gave no answer: ${kind.error}` : !got ? 'grader picked nothing' : ''
        const ok = !error && got === c.expect
        rows.push({ kind: 'plans', set, body, id: c.id, run: k + 1, ok, expect: c.expect, got, show, steps, error: error || kind?.error || '', why, planMs, ms: Date.now() - t0 })
        console.log(`${ok ? '✔' : '✖'} ${set}/${c.id}#${k + 1}${BODY === 'both' ? ` [body ${body}]` : ''} ${c.skill || '(no skill)'} · expect ${c.expect} · got ${got || '-'}${show ? ` · shows the list: ${show}` : ''}${why ? ` · ${why}` : ''} · plan ${planMs} ms · ${Date.now() - t0} ms`)
        // (and a plan of the right shape that does not tell the person the list: its steps, to see where that step went)
        if (!ok || show === 'no' || process.env.SP_STEPS) console.log(`    steps: ${steps.join(' → ').slice(0, 400) || '(none)'}`)
      }
      }
    }
  }
}
if (ONLY !== 'plans') {
  const { cases } = JSON.parse(fs.readFileSync(path.join(HERE, 'asks.json'), 'utf8'))
  for (const c of cases) {
    for (let k = 0; k < N; k++) {
      const t0 = Date.now()
      let seen = null
      const yes = await FL.asksForContent(c.reason, { ask: async (o) => { seen = await judge(o).catch((e) => ({ error: e.message })); return seen } })
      const ok = yes === c.expect && !seen?.error
      rows.push({ kind: 'asks', id: c.id, run: k + 1, ok, expect: c.expect, got: yes, p: seen?.probabilities || null, error: seen?.error || '', ms: Date.now() - t0 })
      console.log(`${ok ? '✔' : '✖'} asks/${c.id}#${k + 1} expect ${c.expect} · got ${yes}${seen?.error ? ` (no judgment: ${seen.error})` : ''} · ${Date.now() - t0} ms`)
    }
  }
}
const pct = (xs, q) => { const t = [...xs].sort((a, b) => a - b); return t[Math.min(t.length - 1, Math.floor(t.length * q))] ?? 0 }
for (const [kind, set] of [['plans', 'dev'], ['plans', 'holdout'], ['asks', null]]) {
  for (const body of kind === 'plans' ? ['with', 'without'] : [null]) {
    const rs = rows.filter((r) => r.kind === kind && (!set || r.set === set) && (!body || r.body === body))
    if (!rs.length) continue
    const shows = rs.filter((r) => r.got === 'doc_links')
    const plans = rs.map((r) => r.planMs).filter(Boolean)
    const timeouts = rs.filter((r) => /timeout|aborted/i.test(r.why || '') && /^no plan/.test(r.why || '')).length
    const graders = rs.filter((r) => /^grader/.test(r.why || '')).length
    console.log(`\n${kind}${set ? `/${set}` : ''}${body ? ` [body ${body}]` : ''}: ${rs.filter((r) => r.ok).length}/${rs.length} as expected · median ${median(rs.map((r) => r.ms))} ms${plans.length ? ` · plan median ${median(plans)} · p90 ${pct(plans, 0.9)} · max ${Math.max(...plans)} ms · plan timeouts ${timeouts}` : ''}${graders ? ` · grader misses ${graders}` : ''}${shows.length ? ` · list told to the person ${shows.filter((r) => r.show === 'yes').length}/${shows.length}` : ''}`)
  }
}
console.log(`models: plan ${config.llm.model}${EFFORT ? ` (effort ${EFFORT})` : ''}${MAX_TOKENS ? ` (max tokens ${MAX_TOKENS})` : ''} · judge ${config.llm.fastModel}`)
if (OUT) fs.writeFileSync(OUT, JSON.stringify({ model: config.llm.model, judge: config.llm.fastModel, at: new Date().toISOString(), rows }, null, 1))
