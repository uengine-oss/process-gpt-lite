// 브라우저 작업의 승인 판정을 실제 모델로 — NotebookLM 에서 에이전트 작업이 누르는 동작들(server/test/notebooklm-gate-cases.json, 지어낸
// 자료만). 운영과 같은 길: lib/browser.js effectGate 를 그대로 부르고, 판정은 lib/judge.js 가 모델 서비스에 묻는다(판정 서버 없음 —
// PRO_JUDGE_URL=''). 동작의 첫 판정은 판정 모델(lib/browser.js gateModel — 앞단 모델, 답이 없으면 빠른 모델이 한 번), 의도 판정은 앞단
// 모델(PRO_LLM_FRONT_MODEL)에. 카드는 사람 대신 사례의 답으로.
// 키는 PRO_LLM_BASE_URL · PRO_LLM_API_KEY 환경 변수로만 받고 출력하지 않는다.
//   cd server && PRO_JUDGE_URL= PRO_LLM_FAST_MODEL=<빠른 모델> PRO_LLM_FRONT_MODEL=<앞단 모델> PRO_LLM_BASE_URL=… PRO_LLM_API_KEY=… \
//     node eval/browserGate/live.mjs [--runs 3] [--only NB-G-10,NB-G-15] [--out <file>] [--record]
//   --first-unread: 첫 판정이 오지 않은 것처럼(판정 모델도 빠른 모델도 답이 없을 때) — 의도 판정이 혼자 정하는 길을 본다
//   --record: 마지막 회차의 실제 답(보기마다 확률)을 사례 파일의 recorded 에 적는다 — 단위 시험(test/notebooklm-gate.test.js)이 그것을 다시 읽는다
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const here = path.dirname(fileURLToPath(import.meta.url))
const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i < 0 ? d : process.argv[i + 1] }
const has = (k) => process.argv.includes(`--${k}`)
const RUNS = Number(arg('runs', 3)) || 3
const ONLY = String(arg('only', '')).split(',').map((x) => x.trim()).filter(Boolean)
const OUT = arg('out', '')
const UNREAD = has('first-unread')
const CASES = path.join(here, '../../test/notebooklm-gate-cases.json')

if (process.env.PRO_JUDGE_URL === undefined) process.env.PRO_JUDGE_URL = ''
const BR = await import('../../lib/browser.js')
const PN = await import('../../lib/projectNote.js')
const { judge, failKind } = await import('../../lib/judge.js')
const { config } = await import('../../config.js')
const front = BR.intentModel()
const data = JSON.parse(fs.readFileSync(CASES, 'utf8'))

// the plan's text and its habits as a task gets them (lib/agentBrowser.js backgroundOf → projectNote noteText — never the habits — and
// habitList); code with no habits list (before M-1204-12) gets them among the decisions (what a person could have written there before)
function planOf(note) {
  const n = { ...note }
  if (!PN.LISTS?.habits && Array.isArray(n.habits)) { n.decisions = [...(n.decisions || []), ...n.habits.map((h) => `${h.site}: ${h.text}`)]; delete n.habits }
  if (!PN.LISTS?.habits) return { plan: PN.noteText(n), habits: [] }
  return { plan: PN.noteText(n), habits: PN.habitList ? PN.habitList(PN.normalize(n)) : PN.habitLines(PN.normalize(n)) }
}
// the models by role, never by name (the results go in the public repository)
const roleOf = (m) => (!m ? '(없음)' : m === config.llm.frontModel ? '앞단 모델' : m === config.llm.fastModel ? '빠른 모델' : '다른 모델')
const qname = (q) => (q === BR.INTENT_QUESTION ? 'intent' : q === BR.ASKED_QUESTION ? 'asked' : 'first')
const r2 = (x) => Math.round((Number(x) || 0) * 100) / 100
const top = (p) => Object.entries(p || {}).sort((a, b) => b[1] - a[1]).filter(([, v]) => v > 0).slice(0, 3).map(([k, v]) => `${k} ${r2(v)}`).join(', ')

async function runCase(c) {
  const task = { id: `eval-${c.id}`, byAgent: true, unattended: false, goal: '(에이전트가 쓴 목표 — 판정은 읽지 않는다)', said: [data.said], saidOwn: [data.said], heard: [], answers: [], timeline: [],
    projectPlan: planOf(data.plans[c.plan || 'base']).plan, projectHabits: planOf(data.plans[c.plan || 'base']).habits, sites: data.sites, stats: {}, notes: [], lastSnap: {} }
  if (c.pick) BR.keepPick(task, c.pick.question, c.pick.answer)
  const out = []
  for (const st of c.steps) {
    const pg = data.pages[st.page] || { title: '', text: '' }
    task.lastSnap = { title: pg.title, text: pg.text }
    const calls = []
    const ask = async (x) => {
      const t0 = Date.now()
      const model = x.model || config.llm.fastModel
      // (as when no first judgment came — neither the gate model's nor the fast model's: the intent question still goes to the model)
      if (UNREAD && qname(x.question) === 'first') {
        calls.push({ q: 'first', model, ms: 0, error: 'timeout (made)', keys: x.options.map((o) => o.key) })
        throw Object.assign(new Error('judge took over 15000 ms'), { name: 'TimeoutError' })
      }
      try {
        const r = await judge(x)
        calls.push({ q: qname(x.question), model, ms: Date.now() - t0, p: r.probabilities, keys: x.options.map((o) => o.key) })
        return r
      } catch (e) {
        calls.push({ q: qname(x.question), model, ms: Date.now() - t0, error: failKind(e), keys: x.options.map((o) => o.key) })
        throw e
      }
    }
    let carded = false
    const approve = async () => { carded = true; return st.card === 'approve' ? 'the user approved: do it now' : 'declined: the user declined this action' }
    const held = await BR.effectGate(null, task, { kind: st.kind, control: st.control, typed: st.typed || '', host: data.site, url: `https://${data.site}/notebook/x`, around: st.around || '' },
      { ask, approve, policy: {}, front })
    const got = carded ? 'card' : held ? 'refuse' : 'go'
    const last = task.stats.effects?.at(-1) || {}
    out.push({ want: st.want, got, by: last.by || null, calls })
  }
  return out
}

const lines = []
const say = (l) => { lines.push(l); console.log(l) }
say(`# 브라우저 승인 판정 · NotebookLM · 실제 모델 — ${new Date().toISOString()} · 첫 판정 ${UNREAD ? '오지 않음(만든 시간 초과)' : `${roleOf(BR.gateModel?.() || config.llm.fastModel)}${BR.gateModel?.() ? ` (답이 없으면 ${roleOf(config.llm.fastModel)})` : ''}`} · 의도 판정 ${roleOf(front)} · ${RUNS}회`)
say('# 사례: server/test/notebooklm-gate-cases.json (지어낸 자료) · ✔ 옳은 판정 · ✘ 틀린 판정 · go 카드 없이 · card 승인 카드')
const picked = data.cases.filter((c) => !ONLY.length || ONLY.includes(c.id))
let right = 0, all = 0
const recorded = {}
// three cases at a time (the model service is production's: a small load)
const queue = picked.flatMap((c) => Array.from({ length: RUNS }, (_, run) => ({ c, run })))
const results = new Map()
async function worker() {
  for (let job = queue.shift(); job; job = queue.shift()) {
    const r = await runCase(job.c).catch((e) => [{ want: '?', got: `error ${e.message}`, calls: [] }])
    results.set(`${job.c.id}#${job.run}`, r)
  }
}
await Promise.all([worker(), worker(), worker()])
for (const c of picked) {
  say(`\n## ${c.id} ${c.name} (원칙: ${c.plan || 'base'}${c.pick ? ` · 고른 답: ${c.pick.answer}` : ''})`)
  for (let run = 0; run < RUNS; run++) {
    const r = results.get(`${c.id}#${run}`) || []
    r.forEach((s, i) => {
      all++
      const ok = s.got === s.want
      if (ok) right++
      const calls = s.calls.map((k) => `${k.q} ${k.error ? `✗ ${k.error}` : top(k.p)} (${roleOf(k.model)} ${(k.ms / 1000).toFixed(1)}s)`).join(' · ')
      say(`${ok ? '✔' : '✘'} 단계 ${i + 1} · ${run + 1}회 — 원함 ${s.want} · 판정 ${s.got}${s.by ? ` (덮은 것 ${s.by})` : ''} — ${calls}`)
    })
    // (in the order asked: a step may ask the first question twice — the second try on the front model)
    if (run === RUNS - 1) recorded[c.id] = r.map((s) => s.calls.map((k) => ({ q: k.q, ...(k.error ? { error: k.error } : { p: Object.fromEntries(Object.entries(k.p).map(([a, b]) => [a, r2(b)])) }) })))
  }
}
say(`\n# 옳은 판정 ${right}/${all}`)
if (OUT) fs.writeFileSync(OUT, `${lines.join('\n')}\n`)
if (has('record')) {
  for (const c of data.cases) if (recorded[c.id]) c.recorded = recorded[c.id]
  fs.writeFileSync(CASES, `${JSON.stringify(data, null, 1)}\n`)
}
process.exit(0)
