// 「스킬을 다듬으라는 말인가」 판정(lib/skillMention.js readSkillMention — 스킬 skills/skill-refine-request)을 실제 모델로 잰다(SFL-E-01). 사례(cases.json)
// 마다 실제 판정(lib/judge.js — 판정 서버 없이 빠른 모델)을 부르고 고른 것 · 확률 · 걸린 시간을 적는다. 사례는 기능 명세만 보고 썼다(녹화 ·
// 시험 문장 아님). 회사 · 사람 이름은 지어낸 것이다.
// 키는 SFL_EVAL_ENV 의 .env 에서 PRO_LLM_* 만 읽고 출력하지 않는다.
//   cd server && SFL_EVAL_ENV=<.env> node eval/skillRefine/measure.mjs [--n 1] [--out <file.json>]
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const args = process.argv.slice(2)
const N = args.includes('--n') && Number(args[args.indexOf('--n') + 1]) > 0 ? Number(args[args.indexOf('--n') + 1]) : 1
const OUT = args.includes('--out') ? args[args.indexOf('--out') + 1] : ''
if (process.env.SFL_EVAL_ENV) {
  const env = Object.fromEntries(fs.readFileSync(process.env.SFL_EVAL_ENV, 'utf8').split('\n')
    .filter((l) => /^PRO_LLM_(BASE_URL|API_KEY|MODEL|FAST_MODEL)=/.test(l))
    .map((l) => { const i = l.indexOf('='); return [l.slice(0, i), l.slice(i + 1).trim().replace(/^["']|["']$/g, '')] }))
  Object.assign(process.env, env)
}
// the LLM, not a judge server (production behind the gateway has none)
process.env.PRO_JUDGE_URL = ''
process.env.PRO_LLM_KEYS = 'off'
const SM = await import('../../lib/skillMention.js')
const { config } = await import('../../config.js')
const { readSkillDir, bundledDir } = await import('../../lib/skillPack.js')
const pack = readSkillDir(bundledDir(SM.SKILL_PACK))
// (the pack's bars; a longer wait per stage than a chat turn's so a slow answer is measured, not cut)
const rules = { ...pack.rules, timeoutMs: 15000, waitMs: 15000 }

const data = JSON.parse(fs.readFileSync(path.join(HERE, 'cases.json'), 'utf8'))
const rows = []
for (const c of data.cases) {
  for (let k = 0; k < N; k++) {
    const r = await SM.readSkillMention({ text: c.text, skills: data.skills, rules, prompts: pack.prompts })
    const ok = r.kind === c.kind && (c.kind === 'none' || r.skill === c.skill)
    rows.push({ id: c.id, group: c.group, run: k + 1, expect: `${c.kind}${c.skill ? ` ${c.skill}` : ''}`, got: `${r.kind}${r.skill ? ` ${r.skill}` : ''}`, p: r.p, via: r.via, ms: r.ms, error: r.error, ok })
    console.log(`${ok ? '✔' : '✖'} ${c.id}#${k + 1} [${c.group}] expect ${c.kind}${c.skill ? ` ${c.skill}` : ''} · got ${r.kind}${r.skill ? ` ${r.skill}` : ''} (${r.p}${r.error ? ` · ${r.error}` : ''}) · ${r.ms} ms`)
  }
}
const pass = rows.filter((r) => r.ok).length
const ms = rows.map((r) => r.ms || 0).sort((a, b) => a - b)
const pct = (x) => ms[Math.min(ms.length - 1, Math.floor(x * ms.length))]
const groups = [...new Set(rows.map((r) => r.group))].map((g) => { const x = rows.filter((r) => r.group === g); return { group: g, pass: x.filter((r) => r.ok).length, total: x.length } })
const refineMissed = rows.filter((r) => r.expect.startsWith('refine') && !r.got.startsWith('refine')).length
const noneAsRefine = rows.filter((r) => r.expect === 'none' && r.got.startsWith('refine')).length
const summary = { model: config.llm.fastModel, at: new Date().toISOString(), pass, total: rows.length, groups, refineMissed, noneAsRefine, median: pct(0.5), p95: pct(0.95) }
console.log(`\nmodel ${summary.model} · ${pass}/${rows.length} as expected · ${groups.map((g) => `${g.group} ${g.pass}/${g.total}`).join(' · ')} · refine missed ${refineMissed} · none taken as refine ${noneAsRefine} · median ${summary.median} ms · p95 ${summary.p95} ms`)
if (OUT) fs.writeFileSync(OUT, JSON.stringify({ ...summary, rows }, null, 1))
