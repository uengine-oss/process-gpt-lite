// 그림만 든 PDF 를 쪽마다 글로 — 실제 모델로 잰다(change agent-ocr-transcribe · AOT-EV-01). chat_file_read · folder_read 가 쓰는 그대로
// (lib/pdfPages.js readPdfPages: pdftoppm 으로 쪽을 그려 회사 모델 PRO_LLM_MODEL 에 4쪽씩) 읽고, 쪽마다
//   - 글자 오류율(CER, 글자 · 숫자만 — lib/meetings/transcribe.js charErrorRate)이 0.15 이하인지
//   - 꼭 있어야 할 말(cases.json must — 숫자 · 이름)이 모두 있는지
// 를 본다. 쪽 머리 [n쪽] 사이의 글을 그 쪽의 글로 나눈다(모델에게 그 머리를 그대로 쓰라고 했다 — 머리를 찾는 것이지 뜻을 판단하지 않는다).
// 기준: 쪽의 90% 이상이 둘 다 맞음. 키는 AOT_EVAL_ENV 의 .env 에서 PRO_LLM_* 만 읽고 출력하지 않는다. poppler(pdftoppm · pdftotext · pdfinfo) 필요.
//   cd server && AOT_EVAL_ENV=<.env> node eval/pdfPages/measure.mjs [--n 3] [--out <file.json>]
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const args = process.argv.slice(2)
const arg = (k) => (args.includes(k) ? args[args.indexOf(k) + 1] : '')
const N = Number(arg('--n')) > 0 ? Number(arg('--n')) : 1
const OUT = arg('--out')
if (process.env.AOT_EVAL_ENV) {
  const env = Object.fromEntries(fs.readFileSync(process.env.AOT_EVAL_ENV, 'utf8').split('\n')
    .filter((l) => /^PRO_LLM_(BASE_URL|API_KEY|MODEL)=/.test(l))
    .map((l) => { const i = l.indexOf('='); return [l.slice(0, i), l.slice(i + 1).trim().replace(/^["']|["']$/g, '')] }))
  Object.assign(process.env, env)
}
process.env.PRO_LLM_KEYS = 'off'
const { config } = await import('../../config.js')
const { readPdfPages } = await import('../../lib/pdfPages.js')
const { extract } = await import('../../lib/folders/indexer.js')
const { charErrorRate } = await import('../../lib/meetings/transcribe.js')
const { withLang } = await import('../../lib/lang.js')

const data = JSON.parse(fs.readFileSync(path.join(HERE, 'cases.json'), 'utf8'))
// the text under each [n쪽] header the model was asked to write as given
function byPage(text) {
  const out = {}
  let at = null
  for (const line of String(text || '').split('\n')) {
    const t = line.trim()
    if (t.startsWith('[') && t.endsWith('쪽]') && Number.isInteger(Number(t.slice(1, -2)))) { at = Number(t.slice(1, -2)); out[at] = ''; continue }
    if (at != null) out[at] += `${line}\n`
  }
  return out
}

const rows = []
console.log(`model ${config.llm.model} · ${N} run(s)`)
for (let run = 1; run <= N; run++) {
  for (const f of data.files) {
    const buf = fs.readFileSync(path.join(HERE, '../../fixtures/pages', f.file))
    const got = await extract(f.file, buf)
    const t0 = Date.now()
    const r = await withLang('ko', () => readPdfPages(buf, { total: got.pages || 1, why: '슬라이드 내용 확인' }))
    const pages = byPage(r.text)
    for (const [n, want] of Object.entries(f.pages)) {
      const seen = pages[n] || ''
      const cer = charErrorRate(want, seen)
      const missing = (f.must[n] || []).filter((w) => !seen.includes(w))
      const ok = cer <= 0.15 && !missing.length
      rows.push({ run, file: f.file, page: Number(n), cer: Math.round(cer * 1000) / 1000, missing, ok, ms: Date.now() - t0 })
      console.log(`${ok ? 'ok  ' : 'FAIL'} run ${run} ${f.file} p${n} cer=${cer.toFixed(3)}${missing.length ? ` missing=${missing.join(',')}` : ''}`)
    }
  }
}
const pass = rows.filter((x) => x.ok).length / Math.max(1, rows.length)
console.log(`\n쪽 ${rows.length}개 중 ${rows.filter((x) => x.ok).length}개 맞음 (${Math.round(pass * 100)}%) — 기준 90%: ${pass >= 0.9 ? '통과' : '미달'}`)
if (OUT) fs.writeFileSync(OUT, JSON.stringify({ model: config.llm.model, at: new Date().toISOString(), pass, rows }, null, 1))
process.exit(pass >= 0.9 ? 0 : 1)
