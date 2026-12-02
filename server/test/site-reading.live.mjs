// 사이트 읽기를 실제 모델로 — test/site-reading-cases.json 의 사례마다 namedSites 를 불러 include · exclude · none 을 본다.
// 모델 키가 없으면 건너뛴다. 운영과 같은 스킬 폴더(skills/)를 쓴다.
//   cd server && node test/site-reading.live.mjs [반복 수]
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
const here = path.dirname(fileURLToPath(import.meta.url))
process.env.PRO_BROWSER_SKILLS_DIR ||= path.join(here, '..', '..', 'skills')
const { config } = await import('../config.js')
if (!config.llm?.apiKey) { console.log('SKIP — no model key'); process.exit(0) }
const AB = await import('../lib/agentBrowser.js')
const { cases } = JSON.parse(fs.readFileSync(path.join(here, 'site-reading-cases.json'), 'utf8'))
const N = Number(process.argv[2] || 1)
let bad = 0
const rows = []
for (const c of cases) {
  for (let i = 0; i < N; i++) {
    const fails = [], t0 = Date.now()
    const sites = await AB.namedSites(c.said, { failed: (k) => fails.push(k) })
    const ok = c.undecided ? null : c.none ? sites.length === 0 && !fails.length
      : (c.include || []).every((h) => sites.includes(h)) && !(c.exclude || []).some((h) => sites.includes(h)) && !fails.length
    if (ok === false) bad++
    rows.push({ ok, ms: Date.now() - t0, sites, fails, said: c.said })
    console.log(`${ok === null ? '·' : ok ? '✔' : '✖'} ${String(Date.now() - t0).padStart(5)}ms ${JSON.stringify(sites)}${fails.length ? ` (${fails.join(',')})` : ''}  ${c.said.slice(0, 40)}`)
  }
}
const judged = rows.filter((r) => r.ok !== null).length
console.log(`\n${judged - bad}/${judged} 맞음(결정 대기 ${rows.length - judged}개는 세지 않음) — 모델 ${config.llm.fastModel}${config.llm.frontModel !== config.llm.fastModel ? ` (둘째 시도 ${config.llm.frontModel})` : ''}`)
process.exit(bad ? 1 : 0)
