// 말로 고치기(lib/projectBoardSay.js plan — 스킬 project-goals 의 board-say)를 실제 모델로 잰다 (change goals-board, tasks 4.4). 사례는 cases.json,
// 채점은 score.mjs. DB 는 쓰지 않고, 아무것도 저장하지 않는다. 키는 BOARD_SAY_ENV 의 .env 에서 PRO_LLM_* 만 읽고 출력하지 않는다.
//   cd server && BOARD_SAY_ENV=<.env> node eval/boardSay/measure.mjs [--n 1] [--max 60] [--only <사례,묶음>] [--out <file.json>]
//   가짜 모델로: node eval/boardSay/measure.mjs --model fake (모두 맞아야 함) · --model wrong (모두 틀려야 함)
// --max: 모델에 보내는 요청의 상한. 다시 부르는 것까지 센다. 닿으면 멈추고, 재지 못한 사례를 적는다.
// 끝 코드: 0 — 맞은 비율이 --pass(기본 0.9) 이상이고 바꾸지 말아야 할 때 바꾼 것이 없음 · 1 — 그보다 낮음 · 2 — 다 재지 못함
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

const args = process.argv.slice(2), arg = (k, d) => (args.includes(k) ? args[args.indexOf(k) + 1] : d), num = (k, d) => (Number(arg(k, d)) > 0 ? Number(arg(k, d)) : d)
const N = Math.floor(num('--n', 1)), MAX = Math.floor(num('--max', 60)), PASS = num('--pass', 0.9), KIND = arg('--model', 'real'), ONLY = arg('--only', '').split(',').filter(Boolean), OUT = arg('--out', '')
const LLM = /^PRO_LLM_[A-Z_]+=/
for (const k of Object.keys(process.env)) if (/^PRO_LLM_/.test(k) && (process.env.BOARD_SAY_ENV || KIND !== 'real')) delete process.env[k]
if (KIND === 'real' && process.env.BOARD_SAY_ENV) {
  for (const l of fs.readFileSync(process.env.BOARD_SAY_ENV, 'utf8').split('\n').filter((x) => LLM.test(x))) { const i = l.indexOf('='); process.env[l.slice(0, i)] = l.slice(i + 1).trim().replace(/^["']|["']$/g, '') }
}
// (config.js looks for other .env files under this one: an empty folder has none)
const none = fs.mkdtempSync(path.join(os.tmpdir(), 'board-say-'))
Object.assign(process.env, { PGPT_ROOT: none, PRO_LLM_KEYS: 'off', PRO_BACKGROUND: '0',
  // (no database is reached, whatever the shell has set)
  PRO_DB_HOST: '127.0.0.1', PRO_DB_PORT: '9', PRO_SUPABASE_URL: 'http://127.0.0.1:9', SUPABASE_URL: 'http://127.0.0.1:9', SERVICE_ROLE_KEY: 'none', ANON_KEY: 'none', JWT_SECRET: 'none' })

// every request that leaves here is counted, and none beyond the limit
let calls = 0
const send = globalThis.fetch
globalThis.fetch = (...a) => {
  if (calls >= MAX || KIND !== 'real') throw Object.assign(new Error('the call limit is reached'), { name: 'CallLimit' })
  calls += 1
  return send(...a)
}
const { plan, material, SCHEMA } = await import('../../lib/projectBoardSay.js')
const { chatJson } = await import('../../lib/llm.js')
const { withLang } = await import('../../lib/lang.js')
const { config } = await import('../../config.js')
const { readSkillDir, bundledDir } = await import('../../lib/skillPack.js')
const { CASES, boardFor, judge, answerFor } = await import('./score.mjs')
fs.rmSync(none, { recursive: true, force: true })
const sk = readSkillDir(bundledDir('project-goals'))
const model = KIND === 'real' ? sk.rules.model || config.llm.frontModel : KIND

// wrong: a sure answer for another case — what the scoring must refuse
const wrongFor = (c) => (c.expect.ops ? { ask: true } : { ops: [{ op: 'set_target', milestone: 'ms-demo', wire: 'way', level: 1 }] })
const cases = CASES.filter((c) => !ONLY.length || ONLY.includes(c.id) || ONLY.includes(c.group)), rows = [], left = []
if (cases.length * N > MAX) console.log(`${cases.length * N} answers wanted, ${MAX} calls allowed: raise --max to measure them all`)
for (const c of cases) for (let k = 1; k <= N; k++) {
  const id = `${c.id}#${k}`
  if (KIND === 'real' && calls >= MAX) { left.push(id); continue }
  const board = boardFor(c.board), owner = c.owner !== false, t0 = Date.now()
  const call = KIND === 'real' ? chatJson : async () => answerFor(KIND === 'fake' ? c.expect : wrongFor(c), material(board, { owner }).refs)
  let answer = null, error = ''
  try { answer = await withLang(c.lang || 'ko', () => plan({ board, text: c.text, sk, call, owner })) } catch (e) { error = `${e.name}: ${String(e.message).slice(0, 160)}` }
  if (error && calls >= MAX && /call limit|CallLimit/.test(error)) { left.push(id); continue }
  const why = error ? [`failed ${error}`] : judge(c, board, answer), ms = Date.now() - t0
  rows.push({ id, group: c.group, text: c.text, ok: !why.length, why, changedWrongly: !!answer?.ops.length && !c.expect.ops, ms, answer })
  console.log(`${why.length ? '✖' : '✔'} ${id} [${c.group}] ${ms} ms · ${c.text}${why.length ? `\n    ${why.join('\n    ')}` : ''}${answer?.note ? `\n    답: ${answer.note}` : ''}${answer?.asks ? `\n    물음: ${answer.asks.map((a) => `${a.text} (${a.options.join(' | ')})`).join(' / ')}` : ''}`)
}
const pass = rows.filter((r) => r.ok).length, wrongly = rows.filter((r) => r.changedWrongly).length, ms = rows.map((r) => r.ms).sort((a, b) => a - b), at = (x) => ms[Math.min(ms.length - 1, Math.floor(x * ms.length))] ?? 0
const groups = [...new Set(rows.map((r) => r.group))].map((g) => { const x = rows.filter((r) => r.group === g); return `${g} ${x.filter((r) => r.ok).length}/${x.length}` })
console.log(`\nmodel ${model} · ${pass}/${rows.length} right · ${groups.join(' · ')} · changed when it should not ${wrongly} · not measured ${left.length} · calls ${calls}/${MAX} · median ${at(0.5)} ms · p95 ${at(0.95)} ms`)
if (left.length) console.log(`not measured: ${left.join(', ')}`)
if (OUT) fs.writeFileSync(OUT, JSON.stringify({ model, at: new Date().toISOString(), pass, total: rows.length, changedWrongly: wrongly, left, calls, schema: SCHEMA.name, rows }, null, 1))
process.exit(left.length || !rows.length ? 2 : pass / rows.length >= PASS && !wrongly ? 0 : 1)
