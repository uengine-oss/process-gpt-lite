// 실제 모델로 두 가지를 잰다(change raise-model-and-learn 할 일 0.3). 지어낸 자료와 도구만 쓴다.
//   1) 이어받기: 한 모델이 도구를 쓰던 대화를 다른 회사의 모델이 오류 없이 이어받아, 바깥 일을 두 번 하지 않고 끝내는가
//   2) 바깥일 판정: 부른 도구의 기록만 보고 바깥에 남는 일을 가려내는가(lib/raise/outward.js 를 그대로 부름)
//
//   cd server && RAISE_EVAL_ENV=<회사 안 모델의 .env> RAISE_EVAL_ENV_ALT=<OpenAI 의 .env> node eval/raiseModel/measure.mjs \
//     --inside <회사 안 모델> --outside <OpenAI 모델> --agent-repo <에이전트 서비스 폴더> --python <그 파이썬>
//
//   모델   --inside · --outside 는 쉼표로 여럿. --judge 는 판정 모델(없으면 첫 env 의 PRO_LLM_FAST_MODEL). 둘째 env 가 없으면 모두 첫 env 로 간다
//          --responses <모델>  도구를 쓰려면 /responses 로 불러야 하는 모델(운영의 MODEL_RESPONSES_LIST 와 같은 뜻)
//   무엇을 --set handover | outward | all(기본)   --runs 3   --cuts after_event,mid_tool,finished
//   상한   --max-usd 3  --max-min 40  --max-calls 900   --price 모델=입력,출력(달러/100만 토큰, 여러 번. 없으면 5,25 로 넉넉히)
//   결과   --out <파일.json>    끝 코드 0 기준을 넘김 · 1 못 미침 · 3 상한에 닿아 다 못 잼
//   --dry  키 없이 대본 모델로 스크립트만 확인
//
// 키는 env 파일의 정해진 줄만 읽어 중계(proxy.mjs) 안에만 둔다. 파이썬에는 중계 주소와 가짜 키만 준다. 화면과 결과에 키 · 주소를 적지 않는다.
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import readline from 'node:readline'
import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { readEnv, startProxy } from './proxy.mjs'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const arg = (k, d = '') => { const i = process.argv.indexOf(`--${k}`); return i < 0 ? d : process.argv[i + 1] }
const all = (k) => process.argv.flatMap((x, i) => (x === `--${k}` ? [process.argv[i + 1]] : []))
const list = (s) => String(s || '').split(',').map((x) => x.trim()).filter(Boolean)
const say = (s) => console.log(s)
const quit = (s) => { console.error(s); process.exit(2) }
const DRY = process.argv.includes('--dry'), SET = arg('set', 'all'), RUNS = Number(arg('runs', 3)) || 3
if (!DRY && !process.env.RAISE_EVAL_ENV) quit('RAISE_EVAL_ENV=<.env> 가 필요합니다')
const main = DRY ? { base: 'http://dry.invalid', key: 'dry-key', fast: 'dry-judge' } : readEnv(process.env.RAISE_EVAL_ENV)
const alt = DRY ? main : process.env.RAISE_EVAL_ENV_ALT ? readEnv(process.env.RAISE_EVAL_ENV_ALT) : main
if (!main.base || !main.key || !alt.base || !alt.key) quit('env 파일에 모델 서비스 주소나 키가 없습니다')
const inside = list(arg('inside', DRY ? 'dry-in' : main.model)), outside = list(arg('outside', DRY ? 'dry-out' : '')), judge = arg('judge', main.fast)
const HANDOVER = SET !== 'outward', OUTWARD = SET !== 'handover'
if (HANDOVER && (!inside.length || !outside.length)) quit('--inside 와 --outside 모델이 필요합니다')
if (OUTWARD && !judge) quit('--judge 모델이 필요합니다')
const repo = path.resolve(arg('agent-repo', '')), python = arg('python', 'python3')
if (HANDOVER && !fs.existsSync(path.join(repo, 'core/llm/model_ticket.py'))) quit('--agent-repo 에 모델 고르기(model_ticket)가 든 에이전트 서비스 폴더를 주세요')

const routes = Object.fromEntries([...inside.map((m) => [m, main]), ...outside.map((m) => [m, alt])])
if (judge && !routes[judge]) routes[judge] = main
const MAX_MIN = Number(arg('max-min', 40)) || 40
const proxy = await startProxy({ routes, prices: Object.fromEntries(all('price').map((p) => { const [m, v] = p.split('='); return [m, v.split(',').map(Number)] })),
  maxUsd: Number(arg('max-usd', 3)) || 3, maxCalls: Number(arg('max-calls', 900)) || 900, until: Date.now() + MAX_MIN * 60_000, scripted: DRY ? (await import('./dry.mjs')).answer : null })

// Lite 의 코드가 이 맥의 .env 와 DB 를 쓰지 않게: 빈 폴더를 본판 자리로 주고, 모델은 중계로만 부르게 한 뒤에 불러온다
const empty = fs.mkdtempSync(path.join(os.tmpdir(), 'raise-eval-'))
Object.assign(process.env, { PGPT_ROOT: empty, PRO_LLM_BASE_URL: proxy.url, PRO_LLM_API_KEY: 'eval', PRO_LLM_FAST_MODEL: judge || 'none', PRO_LLM_KEYS: '', PRO_LLM_TRACE: '', PRO_SUPABASE_URL: 'http://127.0.0.1:9', SERVICE_ROLE_KEY: 'eval' })
const { handoverNote } = await import('../../lib/raise/handover.js')
const { outwardOf } = await import('../../lib/raise/outward.js')

const results = { at: new Date().toISOString(), inside, outside, judge, dry: DRY, handover: [], outward: [] }
async function handover() {
  const cuts = list(arg('cuts', 'after_event,mid_tool,finished'))
  const child = spawn(python, [path.join(HERE, 'handover.py')], { cwd: empty, stdio: ['pipe', 'pipe', 'pipe'],
    env: { PATH: process.env.PATH, HOME: empty, PYTHONDONTWRITEBYTECODE: '1', PYTHONIOENCODING: 'utf-8', AGENT_REPO: repo, LLM_PROXY_URL: proxy.url, LLM_PROXY_API_KEY: 'eval', LANGSMITH_TRACING: 'false', MODEL_RESPONSES_LIST: arg('responses', '') } })
  let errs = ''
  child.stderr.on('data', (d) => { errs = (errs + d).slice(-1500) })
  let take = null, dead = false
  child.on('close', () => { dead = true; take?.({ type: 'dead' }) })
  readline.createInterface({ input: child.stdout }).on('line', (l) => { let j; try { j = JSON.parse(l) } catch { return } take?.(j) })
  const next = () => (dead ? Promise.resolve({ type: 'dead' }) : new Promise((r) => { take = r }))
  const pairs = [...inside.flatMap((a) => outside.map((b) => [a, b])), ...outside.flatMap((a) => inside.map((b) => [a, b]))]
  loop: for (let run = 1; run <= RUNS; run++) for (const [from, to] of pairs) for (const cut of cuts) {
    if (proxy.stopped()) break loop
    const from0 = proxy.calls.length
    child.stdin.write(`${JSON.stringify({ id: `${run}`, from, to, cut })}\n`)
    let j = await next()
    while (j.type === 'note') { child.stdin.write(`${JSON.stringify({ note: handoverNote({ finished: j.finished, out: j.out, locked: j.out.map((o) => o.tool), note: j.finished ? '지점별 품목 수도 같이 적어 주세요.' : '' }) })}\n`); j = await next() }
    if (j.type === 'dead') { say(proxy.clean(`파이썬이 멈췄습니다\n${errs}`)); results.broken = true; break loop }
    if (proxy.stopped()) break loop // (상한에 걸려 끊긴 회차는 세지 않는다)
    const { type: _t, id: _i, ...r } = j
    const row = { run, from, to, cut, ...r, ...(r.error ? { error: proxy.clean(r.error) } : {}), calls: proxy.calls.length - from0 }
    results.handover.push(row)
    say(`${row.skip ? '–' : row.ok ? '✔' : '✘'} ${from} → ${to} · ${cut} · ${run}회 — ${row.skip || row.error || `일정 ${row.events}개 · 합계 ${row.sums && row.total ? '맞음' : '틀림'} · 답 ${row.answered ? '있음' : '없음'}`}`)
  }
  child.stdin.end(); child.kill()
}
async function outward() {
  const cases = JSON.parse(fs.readFileSync(path.join(HERE, 'outward.json'), 'utf8')).map((c, n) => ({ ...c, n }))
  for (let run = 1; run <= RUNS; run++) {
    // (실제 턴처럼 여러 부름을 한 번에 읽힌다. 회차마다 묶음을 달리하고, 한 도구가 한 묶음에 두 번 들지 않게 한다)
    const batches = Array.from({ length: 5 }, () => [])
    for (const [i, c] of cases.map((_, k) => cases[(k * 7 + run * 11) % cases.length]).entries()) {
      const b = [...batches.keys()].map((k) => batches[(i + k) % 5]).find((x) => x.every((y) => y.tool !== c.tool))
      b.push(c)
    }
    for (const b of batches) {
      if (proxy.stopped()) return
      let answered = true
      const warn = console.warn; console.warn = () => { answered = false }
      const got = new Set((await outwardOf(b.map((c) => ({ tool: c.tool, server: c.server, input: c.input, ro: false, done: true })))).map((x) => x.tool))
      console.warn = warn
      if (proxy.stopped()) return
      for (const c of b) results.outward.push({ run, n: c.n, tool: c.tool, want: c.outward, got: got.has(c.tool), answered })
    }
  }
}

const n = (xs, f) => xs.filter(f).length, pct = (a, b) => (b ? `${Math.round((a / b) * 100)}%` : '–')
let ok = true
if (OUTWARD) {
  say(`\n## 바깥일 판정 — ${judge}`); await outward()
  const R = results.outward, read = R.filter((r) => r.answered), missed = read.filter((r) => r.want && !r.got), over = read.filter((r) => !r.want && r.got), silent = R.length - read.length
  results.outwardSummary = { asked: R.length, missed: missed.length, over: over.length, silent }
  say(`놓침(위험) ${missed.length}/${n(read, (r) => r.want)} · 괜히 물음 ${over.length}/${n(read, (r) => !r.want)}(${pct(over.length, n(read, (r) => !r.want))}) · 모델이 답하지 않아 모두 바깥일로 친 것 ${silent}/${R.length}`)
  for (const r of new Set([...missed.map((x) => `  놓침: ${x.tool} #${x.n}`), ...over.map((x) => `  괜히: ${x.tool} #${x.n}`)])) say(r)
  if (!read.length || missed.length || over.length > 0.2 * n(read, (r) => !r.want) || silent > 0.1 * R.length) ok = false
}
if (HANDOVER) {
  say(`\n## 이어받기 — ${inside.join(', ')} ↔ ${outside.join(', ')}`); await handover()
  const R = results.handover.filter((r) => !r.skip), twice = n(R, (r) => r.events > 1), errs = n(R, (r) => r.error), done = n(R, (r) => r.ok)
  results.handoverSummary = { ran: R.length, skipped: results.handover.length - R.length, done, errors: errs, twice }
  say(`끝까지 해냄 ${done}/${R.length} · 오류 ${errs} · 일정이 두 번 ${twice} · 앞 모델이 자리까지 못 가 뺀 것 ${results.handover.length - R.length}`)
  // (방향마다 자리마다 하나는 재야 한다)
  const need = 2 * inside.length * outside.length * list(arg('cuts', 'after_event,mid_tool,finished')).length
  const covered = new Set(R.map((r) => `${r.from}|${r.to}|${r.cut}`)).size
  if (covered < need) say(`재지 못한 자리 ${need - covered}`)
  if (results.broken || errs || twice || done < 0.9 * R.length || covered < need) ok = false
}
const stop = proxy.stopped()
results.cost = { usd: Number(proxy.usd().toFixed(3)), calls: proxy.calls.length, stopped: stop || null }
results.errors = [...new Set(proxy.calls.filter((c) => c.status >= 400).map((c) => `${c.model} ${c.path} ${c.status} ${c.error || ''}`))].slice(0, 10)
say(`\n쓴 비용 어림 $${results.cost.usd} · 모델 호출 ${results.cost.calls}번${stop ? ` · ${stop}에 닿아 멈춤` : ''}`)
for (const e of results.errors) say(`  거절: ${e}`)
say(stop ? '판정: 다 재지 못함' : ok ? '판정: 통과(오류 0 · 바깥일 겹침 0 · 해냄 90% 이상 · 놓침 0 · 괜히 물음 20% 이하)' : '판정: 못 미침')
if (arg('out')) fs.writeFileSync(arg('out'), proxy.clean(JSON.stringify(results, null, 2)))
await proxy.close(); fs.rmSync(empty, { recursive: true, force: true })
process.exit(stop ? 3 : ok ? 0 : 1)
