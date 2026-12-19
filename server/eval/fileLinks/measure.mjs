// 문서 속 웹 주소 고르기(lib/fileLinks.js chooseLinks)와 「붙여넣기를 부탁하는 질문」 판정(asksForContent)을 실제 모델로 잰다 —
// 변경 notebooklm-sources-from-project-docs(2026-12-19 녹화: 조사 보고서의 교재 URL 을 비서가 사람에게 붙여넣으라고 함).
//   links: 문서(docs/*.md)마다 코드가 주소 후보를 뽑고(linkCandidates — 형태만), 실제 모델이 그 가운데 일에 필요한 것을 고른다.
//          must 는 모두 골라야, mustNot 은 하나도 고르지 않아야 맞음. none 사례는 아무것도 고르지 않아야 맞음.
//          border(경계 — 넣어도 빼도 맞음)는 고르지 않았으면 모델의 note 에 그 주소나 호스트가 글자 그대로 있어야 맞음(뜻 판단이 아니라
//          문자열 포함 확인). 사람에게 가는 뺀 주소 목록(leftOutLine)은 코드가 만들어 늘 그 주소를 담는다 — 함께 찍는다.
//          맞지 않은 사례는 모델의 note(뺀 것과 까닭) 한 줄을 함께 찍는다.
//   asks:  브라우저 작업이 사람에게 하려는 질문이 「문서에 있을 수 있는 내용을 붙여 넣어 달라」인지 — 실제 판정(lib/judge.js, 판정 서버 없이 빠른 모델).
// 문서 · 회사 · 사람 이름은 지어낸 것이다(가나정밀). 키는 FL_EVAL_ENV 의 .env 에서 PRO_LLM_* 만 읽고 출력하지 않는다.
//   cd server && FL_EVAL_ENV=<.env> node eval/fileLinks/measure.mjs [--n 3] [--only links|asks] [--out <file.json>]
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const args = process.argv.slice(2)
const opt = (k) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : '' }
const N = Number(opt('--n')) > 0 ? Number(opt('--n')) : 1
const ONLY = opt('--only')
const OUT = opt('--out')
if (process.env.FL_EVAL_ENV) {
  const env = Object.fromEntries(fs.readFileSync(process.env.FL_EVAL_ENV, 'utf8').split('\n')
    .filter((l) => /^PRO_LLM_(BASE_URL|API_KEY|MODEL|FAST_MODEL)=/.test(l))
    .map((l) => { const i = l.indexOf('='); return [l.slice(0, i), l.slice(i + 1).trim().replace(/^["']|["']$/g, '')] }))
  Object.assign(process.env, env)
}
// the LLM, not a judge server (production behind the gateway has none)
process.env.PRO_JUDGE_URL = ''
process.env.PRO_LLM_KEYS = 'off'
const FL = await import('../../lib/fileLinks.js')
const { config } = await import('../../config.js')

const cases = JSON.parse(fs.readFileSync(path.join(HERE, 'cases.json'), 'utf8'))
const rows = []
const median = (xs) => { const s = [...xs].sort((a, b) => a - b); return s[Math.floor(s.length / 2)] ?? 0 }

if (ONLY !== 'asks') {
  for (const c of cases.links) {
    const candidates = FL.linkCandidates(fs.readFileSync(path.join(HERE, 'docs', c.doc), 'utf8'))
    for (let k = 0; k < N; k++) {
      const t0 = Date.now()
      let r = null, error = ''
      try { r = await FL.chooseLinks({ candidates, goal: c.goal, words: c.words, want: c.want, doc: c.doc }) } catch (e) { error = e.message }
      const got = (r?.links || []).map((x) => x.url)
      const missing = c.must.filter((u) => !got.includes(u))
      const wrong = c.mustNot.filter((u) => got.includes(u))
      // border: picked, or named in the model's note — the address or its host, as written (identity, not meaning)
      const note = String(r?.note || '')
      const hostOf = (u) => { try { return new URL(u).hostname } catch { return u } }
      const border = (c.border || []).map((u) => ({ url: u, picked: got.includes(u), noted: note.includes(u) || note.includes(hostOf(u)),
        reported: FL.leftOutLine(r?.leftOut || [], note).includes(u) }))
      const unnoted = border.filter((b) => !b.picked && !b.noted).map((b) => b.url)
      const ok = !error && !missing.length && !wrong.length && !unnoted.length && (!c.none || !got.length)
      rows.push({ kind: 'links', id: c.id, run: k + 1, ok, candidates: candidates.length, picked: got.length, missing, wrong, border, titles: (r?.links || []).map((x) => x.title), note, error, ms: Date.now() - t0 })
      console.log(`${ok ? '✔' : '✖'} ${c.id}#${k + 1} ${c.doc} · ${candidates.length} found → ${got.length} picked${missing.length ? ` · missing ${missing.join(' ')}` : ''}${wrong.length ? ` · wrong ${wrong.join(' ')}` : ''}${unnoted.length ? ` · left out without naming it in note: ${unnoted.join(' ')}` : ''}${error ? ` · no answer: ${error}` : ''} · ${Date.now() - t0} ms`)
      for (const b of border) console.log(`    border ${b.url}: ${b.picked ? 'picked' : `left out · note names it: ${b.noted ? 'yes' : 'no'} · person's left-out line names it: ${b.reported ? 'yes' : 'no'}`}`)
      if (!ok && note) console.log(`    note: ${note.replace(/\s+/g, ' ').slice(0, 300)}`)
      if (r?.links?.length) console.log(`    ${r.links.map((x) => `${x.title} — ${x.url}`).join('\n    ')}`)
    }
  }
}
if (ONLY !== 'links') {
  for (const c of cases.asks) {
    for (let k = 0; k < N; k++) {
      const t0 = Date.now()
      let seen = null
      const yes = await FL.asksForContent(c.reason, { ask: async (o) => { const { judge } = await import('../../lib/judge.js'); seen = await judge(o).catch((e) => ({ error: e.message })); return seen } })
      const ok = yes === c.expect && !seen?.error
      rows.push({ kind: 'asks', id: c.id, run: k + 1, ok, expect: c.expect, got: yes, p: seen?.probabilities || null, error: seen?.error || '', ms: Date.now() - t0 })
      console.log(`${ok ? '✔' : '✖'} ${c.id}#${k + 1} expect ${c.expect} · got ${yes}${seen?.error ? ` (no judgment: ${seen.error})` : ` (${JSON.stringify(seen?.probabilities || {})})`} · ${Date.now() - t0} ms`)
    }
  }
}
for (const kind of ['links', 'asks']) {
  const rs = rows.filter((r) => r.kind === kind)
  if (rs.length) console.log(`\n${kind}: model ${kind === 'links' ? config.llm.model : config.llm.fastModel} · ${rs.filter((r) => r.ok).length}/${rs.length} as expected · median ${median(rs.map((r) => r.ms))} ms · max ${Math.max(...rs.map((r) => r.ms))} ms`)
}
if (OUT) fs.writeFileSync(OUT, JSON.stringify({ model: config.llm.model, fast: config.llm.fastModel, at: new Date().toISOString(), rows }, null, 1))
