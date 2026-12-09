// 「다른 스킬을 부르는지」 판정(lib/folders/skillDeps.js depsOf)을 실제 모델로 잰다 — 사례(cases.json)마다 SKILL.md 와 후보 이름을 주고, 고른
// 이름이 기대와 같은지(이름은 - _ 공백 · 대소문자 무시), 걸린 시간을 적는다. 사례는 기능 명세(proposal)만 보고 썼다. 회사 이름은 지어낸 것이다.
// 키는 FSK_EVAL_ENV 의 .env 에서 PRO_LLM_* 만 읽고 출력하지 않는다.
//   cd server && FSK_EVAL_ENV=<.env> node eval/skillDeps/measure.mjs [--n 3] [--out <file.json>] [--only C-01,N-01]
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const args = process.argv.slice(2)
const opt = (k) => (args.includes(k) ? args[args.indexOf(k) + 1] : '')
const N = Number(opt('--n')) > 0 ? Number(opt('--n')) : 1
const OUT = opt('--out')
const ONLY = opt('--only') ? new Set(opt('--only').split(',')) : null
if (process.env.FSK_EVAL_ENV) {
  const env = Object.fromEntries(fs.readFileSync(process.env.FSK_EVAL_ENV, 'utf8').split('\n')
    .filter((l) => /^PRO_LLM_(BASE_URL|API_KEY|MODEL|FAST_MODEL)=/.test(l))
    .map((l) => { const i = l.indexOf('='); return [l.slice(0, i), l.slice(i + 1).trim().replace(/^["']|["']$/g, '')] }))
  Object.assign(process.env, env)
}
process.env.PRO_LLM_KEYS = 'off'
const { depsOf } = await import('../../lib/folders/skillDeps.js')
const { norm } = await import('../../lib/folders/skillOffer.js')
const { config } = await import('../../config.js')

const all = JSON.parse(fs.readFileSync(path.join(HERE, 'cases.json'), 'utf8'))
const cases = all.cases.filter((c) => !ONLY || ONLY.has(c.id))
const have = all.candidates.map((c) => ({ name: c.name, visibility: 'tenant', description: c.description }))
const rows = []
for (const c of cases) {
  for (let k = 0; k < N; k++) {
    const r = await depsOf({ md: c.md, self: c.self, here: [], have })
    const got = r.calls.map((x) => x.name)
    const want = new Set(c.expect.map(norm))
    const gotSet = new Set(got.map(norm))
    const ok = r.state === 'ok' && want.size === gotSet.size && [...want].every((x) => gotSet.has(x))
    rows.push({ id: c.id, kind: c.kind, run: k + 1, expect: c.expect, got, states: r.calls.map((x) => x.state), state: r.state, ms: r.ms ?? null, error: r.error || null, ok,
      tp: [...gotSet].filter((x) => want.has(x)).length, fp: [...gotSet].filter((x) => !want.has(x)).length, fn: [...want].filter((x) => !gotSet.has(x)).length })
    console.log(`${ok ? '✔' : '✖'} ${c.id}#${k + 1} (${c.kind}) expect [${c.expect.join(', ')}] · got [${got.join(', ')}]${r.state !== 'ok' ? ` (확인 못 함: ${r.error})` : ''} · ${r.ms ?? '-'} ms`)
  }
}
const pass = rows.filter((r) => r.ok).length
const sum = (k) => rows.reduce((a, r) => a + r[k], 0)
const precision = sum('tp') / Math.max(1, sum('tp') + sum('fp'))
const recall = sum('tp') / Math.max(1, sum('tp') + sum('fn'))
const ms = rows.map((r) => r.ms || 0).sort((a, b) => a - b)
const med = ms[Math.floor(ms.length / 2)]
const p90 = ms[Math.min(ms.length - 1, Math.floor(ms.length * 0.9))]
console.log(`\nmodel ${config.llm.fastModel} · ${cases.length} cases × ${N} · ${pass}/${rows.length} exact · precision ${precision.toFixed(2)} · recall ${recall.toFixed(2)} · unknown ${rows.filter((r) => r.state !== 'ok').length} · median ${med} ms · p90 ${p90} ms · max ${ms.at(-1)} ms`)
if (OUT) fs.writeFileSync(OUT, JSON.stringify({ model: config.llm.fastModel, at: new Date().toISOString(), cases: cases.length, runs: N, pass, total: rows.length, precision, recall, medianMs: med, p90Ms: p90, maxMs: ms.at(-1), rows }, null, 1))
