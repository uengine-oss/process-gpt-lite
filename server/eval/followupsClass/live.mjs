// 후행 습관의 뜻 판단 평가 — 「앞으로 …」(상시 지시)인지, 이어서 한 말이 어느 결과물에 대한 것인지(change followups-doc-code-gaps,
// lib/followups.js isRuleSaid · pickClass). 예전에는 낱말 정규식이 정했고(RULE_WORDS · CLASSES[].word), 지금은 모델이 읽는다(lib/judge.js).
// 사례(cases.json)는 지어낸 말이다 — split: dev(문구 · 기준을 다듬을 때 보는 것) · held(다 정한 뒤 한 번만 보는 것).
// 쓰는 것: <env 파일>의 PRO_LLM_* 줄만(값은 출력하지 않음). 데이터베이스 · 다른 서비스는 쓰지 않는다. 출력은 점수와 틀린 사례 번호뿐이다.
//   cd server && node eval/followupsClass/live.mjs <env 파일> [반복 횟수=2]
// 판정(하한): 규칙 읽기 90% 이상(규칙이 아닌데 규칙이라 한 것 0건), 종류 고르기 85% 이상 — dev · held 각각.
import fs from 'node:fs'
const envFile = process.argv[2]
if (!envFile) { console.error('usage: node eval/followupsClass/live.mjs <env file> [runs]'); process.exit(2) }
const runs = Number(process.argv.slice(3).find((a) => /^\d+$/.test(a))) || 2
for (const line of fs.readFileSync(envFile, 'utf8').split('\n')) {
  const m = /^\s*(PRO_LLM_[A-Z_]+)\s*=\s*(.*)\s*$/.exec(line)
  if (m) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '')
}
process.env.PRO_DB_PORT = '9'
for (const k of ['PRO_DEEPAGENTS_URL', 'PRO_CLI_AGENT_URL', 'PRO_MCP_HUB_URL', 'PRO_CONTEXT_ROUTER_URL']) process.env[k] = 'http://127.0.0.1:9'
// (no judge server, as in production behind the gateway: the fast model reads)
process.env.PRO_JUDGE_URL = ''
const F = await import('../../lib/followups.js')
const { config } = await import('../../config.js')
const cases = JSON.parse(fs.readFileSync(new URL('./cases.json', import.meta.url), 'utf8'))

// the old way, for the same cases (no model): the words that decided before this change
const OLD_RULE = /앞으로|앞으론|다음\s*(부터|번|에도)|담부터|담부턴|이제부터|매번|항상|늘\s|언제나|마다|기억|잊지\s*말|from now on|whenever|every time|always|remember/i
const OLD_WORD = { slides: /슬라이드|피피티|ppt|발표\s*자료|deck|slide/i, doc: /문서|워드|한글|보고서|document|word/i, sheet: /엑셀|시트|표\b|excel|sheet/i,
  pdf: /pdf/i, audio: /오디오|팟캐스트|음성|audio|podcast/i, image: /그림|이미지|사진|image|picture/i, video: /영상|동영상|video/i }
const oldPick = (classes, text) => classes.find((c) => OLD_WORD[c].test(text)) || classes[0]

const ids = { rule: [], class: [] }
const score = {}
const bump = (split, kind, ok, base) => { const s = (score[`${split}/${kind}`] ||= { n: 0, ok: 0, base: 0, falseRule: 0 }); s.n++; if (ok) s.ok++; if (base) s.base++ }
console.log(`model: ${config.llm.fastModel} · runs ${runs} · cases ${cases.length}`)
for (const c of cases) {
  for (let i = 0; i < runs; i++) {
    if (c.kind === 'rule') {
      const got = await F.isRuleSaid(c.text)
      bump(c.split, 'rule', got === c.want, OLD_RULE.test(c.text) === c.want)
      if (got && !c.want) score[`${c.split}/rule`].falseRule++
      if (got !== c.want) ids.rule.push(`${c.id}(${c.split})`)
    } else {
      const got = await F.pickClass(c.classes, c.text)
      bump(c.split, 'class', got === c.want, oldPick(c.classes, c.text) === c.want)
      if (got !== c.want) ids.class.push(`${c.id}(${c.split})`)
    }
  }
}
const pct = (a, b) => `${Math.round((100 * a) / (b || 1))}%`
let bad = 0
for (const [k, s] of Object.entries(score).sort()) {
  const floor = k.endsWith('rule') ? 0.9 : 0.85
  const pass = s.ok / s.n >= floor && !(k.endsWith('rule') && s.falseRule)
  if (!pass) bad++
  console.log(`${k.padEnd(12)} 모델 ${pct(s.ok, s.n).padStart(4)} (${s.ok}/${s.n}) · 예전 낱말 방식 ${pct(s.base, s.n).padStart(4)}${k.endsWith('rule') ? ` · 규칙이 아닌데 규칙으로 읽음 ${s.falseRule}건` : ''} · ${pass ? '통과' : '미달'}`)
}
if (ids.rule.length) console.log(`틀린 규칙 사례: ${[...new Set(ids.rule)].join(' ')}`)
if (ids.class.length) console.log(`틀린 종류 사례: ${[...new Set(ids.class)].join(' ')}`)
console.log(bad ? `하한 미달 ${bad}곳` : '하한 통과')
process.exit(0)
