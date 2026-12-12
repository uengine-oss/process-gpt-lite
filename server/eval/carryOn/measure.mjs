// 할 일이 확인 · 계획에서 멈추지 않고 이어 가기(openspec/changes/carry-on-not-stall)를 실제 모델로 잰다. 사례는 cases.json(기능 명세만 보고 씀).
//   approval — 승인 카드를 기다리는 작업에 입력창으로 쓴 말(lib/browserQueue.js readWaiting): 승인 · 거절 · 그 밖(승인이 아님)
//   choose   — 작업이 보기를 고르라고 묻기 전, 사람의 말 · 목표 · 원칙이 답을 정했나(lib/carryOn.js chooseByContext): 보기 번호 · ask
//   plan     — 앞단 계획(lib/turnPlan.js frontPlan): 사람에게 묻기만 하는 단계(asks)가 계획에 남는가
// 운영처럼: 판정은 판정 서버 없이 LLM(빠른 모델), 앞단 계획은 앞단 모델(없으면 빠른 모델). 키는 env 파일의 PRO_LLM_* 만 읽고 출력하지 않는다.
// DB · 다른 서비스 없이 돈다.
//   cd server && NODE_PATH=<word-extractor> node eval/carryOn/measure.mjs <env 파일> [회수=2] [--out <결과.json>]
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const args = process.argv.slice(2)
const envFile = args[0]
const runs = Number(args[1]) > 0 ? Number(args[1]) : 2
const OUT = args.includes('--out') ? args[args.indexOf('--out') + 1] : ''
if (!envFile) { console.error('usage: node eval/carryOn/measure.mjs <env file> [runs] [--out file]'); process.exit(2) }
for (const line of fs.readFileSync(envFile, 'utf8').split('\n')) {
  const m = /^\s*(PRO_LLM_[A-Z_]+)\s*=\s*(.*)\s*$/.exec(line)
  if (m) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '')
}
// (the models as production sets them — process-gpt-k8s deployments/process-gpt-lite.yaml)
process.env.PRO_LLM_FAST_MODEL = process.env.LIVE_FAST_MODEL || process.env.PRO_LLM_FAST_MODEL || 'frentis-ai-model'
process.env.PRO_LLM_FRONT_MODEL = process.env.LIVE_FRONT_MODEL || process.env.PRO_LLM_FRONT_MODEL || 'claude-sonnet-5-5'
process.env.PRO_JUDGE_URL = ''
process.env.PRO_JUDGE_LLM = '1'
process.env.PRO_QUEUE_JUDGE_MS = process.env.PRO_QUEUE_JUDGE_MS || '15000'
process.env.PRO_DB_PORT = '9'
process.env.PRO_LLM_KEYS = 'off'
process.env.PRO_BACKGROUND = '0'
const BQ = await import('../../lib/browserQueue.js')
const CO = await import('../../lib/carryOn.js')
const TP = await import('../../lib/turnPlan.js')
const { withLang } = await import('../../lib/lang.js')
const { readSkillDir, bundledDir } = await import('../../lib/skillPack.js')
const { chat } = await import('../../lib/llm.js')
const pack = readSkillDir(bundledDir(CO.PACK))
const rules = { ...pack.rules, timeoutMs: 30000 }
const data = JSON.parse(fs.readFileSync(path.join(HERE, 'cases.json'), 'utf8'))
const rows = []
const t0 = Date.now()
for (let k = 0; k < runs; k++) {
  for (const c of data.approval) {
    const w = { taskId: 't', title: '노트북 정리', waiting: true, seq: 1, question: c.question, options: c.lang === 'en' ? ['Approve', 'Cancel'] : ['승인', '취소'], approval: true, locked: true, typable: true, vault: false }
    const r = await withLang(c.lang || 'ko', () => BQ.readWaiting(w, c.said))
    const got = r.pick === 'approve' || r.pick === 'decline' ? r.pick : 'not-approve'
    rows.push({ set: 'approval', id: c.id, run: k + 1, ok: got === c.expect, expect: c.expect, got: r.pick, p: r.probabilities, ms: r.ms, ...(r.error ? { error: r.error } : {}) })
  }
  for (const c of data.choose) {
    const r = await withLang(c.lang || 'ko', () => CO.chooseByContext({ title: c.title || '', goal: c.goal, words: c.words, plan: c.plan || '', question: c.question, options: c.options }, { rules, prompts: pack.prompts }))
    const got = r.index == null ? 'ask' : r.index
    rows.push({ set: 'choose', id: c.id, run: k + 1, ok: got === c.expect, expect: c.expect, got, p: r.p, ms: r.ms, ...(r.error ? { error: r.error } : {}) })
  }
  for (const c of data.plan) {
    // (one call on the front model — the answer as it came, to see which steps it marked as only asking; the hedge waits long enough not to ask twice)
    let raw = null
    const p = await withLang(c.lang || 'ko', () => TP.frontPlan({ text: c.text, hist: c.hist || [], tasks: c.tasks || [], limitMs: 30000, hedgeMs: 25000,
      call: async (o) => { const m = await chat(o); raw = m?.content ?? null; return m } }))
    const steps = p?.steps?.map((s) => s.text) || []
    let asks = null
    try { asks = (JSON.parse(String(raw || '').replace(/^```(json)?\s*|\s*```$/g, '')).steps || []).filter((s) => s && typeof s === 'object' && s.asks === true && s.asked_for !== true).map((s) => s.text) } catch { asks = null }
    // no-ask: a plan of work comes (the steps left are read by a person in the report); keeps-ask: a check the person asked for is not marked
    const ok = c.expect === 'keeps-ask' ? !!p && Array.isArray(asks) && asks.length === 0 : !!p && steps.length > 0
    rows.push({ set: 'plan', id: c.id, run: k + 1, ok, expect: c.expect, steps, droppedAsks: asks, ms: p?.ms ?? null, model: p?.model || null, ...(p ? {} : { error: 'no plan' }) })
  }
}
const by = (set) => rows.filter((r) => r.set === set)
for (const set of ['approval', 'choose', 'plan']) {
  const list = by(set)
  console.log(`\n${set}: ${list.filter((r) => r.ok).length}/${list.length}`)
  for (const r of list) console.log(`  ${r.ok ? 'ok ' : 'NO '} ${r.id} #${r.run} expect=${r.expect} got=${JSON.stringify(r.got ?? r.steps)}${r.droppedAsks ? ` asks=${JSON.stringify(r.droppedAsks)}` : ''} ${r.ms ?? '-'}ms${r.error ? ` (${r.error})` : ''}`)
}
console.log(`\n합계 ${rows.filter((r) => r.ok).length}/${rows.length} · ${Math.round((Date.now() - t0) / 1000)}s · 빠른 모델 ${process.env.PRO_LLM_FAST_MODEL} · 앞단 모델 ${process.env.PRO_LLM_FRONT_MODEL}`)
if (OUT) fs.writeFileSync(OUT, JSON.stringify({ at: new Date().toISOString(), runs, rows }, null, 2))
process.exit(0)
