// 브라우저 작업이 받은 파일의 이름 판정(lib/downloadNames.js nameDownload)을 실제 모델로 잰다 — 사이트가 준 이름이 그 파일을 말해 주는가,
// 아니면 내려받기를 누른 에이전트가 화면에서 읽은 이름인가. 사례(cases.json)마다 실제 판정(lib/judge.js — 판정 서버 없이 빠른 모델)을 부르고
// 고른 쪽 · 확률 · 걸린 시간을 적는다. 회사와 사람 이름은 지어낸 것이다(가나정밀 · 윤가람).
// 키는 DN_EVAL_ENV 의 .env 에서 PRO_LLM_* 만 읽고 출력하지 않는다.
//   cd server && DN_EVAL_ENV=<.env> node eval/downloadNames/measure.mjs [--n 3] [--out <file.json>]
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const args = process.argv.slice(2)
const N = Number(args[args.indexOf('--n') + 1]) > 0 && args.includes('--n') ? Number(args[args.indexOf('--n') + 1]) : 1
const OUT = args.includes('--out') ? args[args.indexOf('--out') + 1] : ''
if (process.env.DN_EVAL_ENV) {
  const env = Object.fromEntries(fs.readFileSync(process.env.DN_EVAL_ENV, 'utf8').split('\n')
    .filter((l) => /^PRO_LLM_(BASE_URL|API_KEY|MODEL|FAST_MODEL)=/.test(l))
    .map((l) => { const i = l.indexOf('='); return [l.slice(0, i), l.slice(i + 1).trim().replace(/^["']|["']$/g, '')] }))
  Object.assign(process.env, env)
}
// the LLM, not a judge server (production behind the gateway has none)
process.env.PRO_JUDGE_URL = ''
process.env.PRO_LLM_KEYS = 'off'
const { nameDownload } = await import('../../lib/downloadNames.js')
const { config } = await import('../../config.js')

const BYTES = {
  pdf: Buffer.from('%PDF-1.4\n%%EOF\n', 'latin1'),
  m4a: Buffer.concat([Buffer.from([0, 0, 0, 0x20]), Buffer.from('ftypM4A '), Buffer.alloc(24)]),
  png: Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  xlsx: Buffer.from('no signature here'),
}
const cases = JSON.parse(fs.readFileSync(path.join(HERE, 'cases.json'), 'utf8'))
const rows = []
for (const c of cases) {
  for (let k = 0; k < N; k++) {
    const r = await nameDownload({ site: c.site, named: { name: c.agent, what: c.what, at: Date.now() }, title: '노트 스튜디오', data: BYTES[c.data],
      known: (e) => ['pdf', 'm4a', 'png', 'xlsx'].includes(e), goal: '사이트에서 만든 자료를 파일로 받아 온다' })
    const ok = r.by === c.expect && !r.judged?.error
    rows.push({ id: c.id, run: k + 1, expect: c.expect, by: r.by, name: r.name, site: r.judged?.site, agent: r.judged?.agent, error: r.judged?.error, ms: r.judged?.ms, ok })
    console.log(`${ok ? '✔' : '✖'} ${c.id}#${k + 1} expect ${c.expect} · got ${r.by}${r.judged?.error ? ` (no judgment: ${r.judged.error})` : ` (site ${r.judged?.site} · agent ${r.judged?.agent})`} · ${r.judged?.ms} ms → ${r.name}`)
  }
}
const pass = rows.filter((r) => r.ok).length
const ms = rows.map((r) => r.ms || 0).sort((a, b) => a - b)
console.log(`\nmodel ${config.llm.fastModel} · ${pass}/${rows.length} as expected · median ${ms[Math.floor(ms.length / 2)]} ms · max ${ms.at(-1)} ms`)
if (OUT) fs.writeFileSync(OUT, JSON.stringify({ model: config.llm.fastModel, at: new Date().toISOString(), pass, total: rows.length, rows }, null, 1))
