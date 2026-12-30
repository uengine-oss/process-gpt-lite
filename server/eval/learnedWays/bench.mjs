// 배운 뒤 낮은 모델이 정말 나아지는지, 그리고 뒤에 배운 것이 앞서 배운 것을 망치지 않는지 실제 모델로 잰다(change learn-from-raised-model 할 일 6.1). 과제와 정답은 tasks.mjs, 지어낸 자료만 쓴다.
// 제품의 통합 판단(lib/learned/study.js)을 그대로 불러 일을 차례로 배우게 하고, 제품의 안내 글(ways.js noteOf)로 낮은 모델에 준다.
//   1) 첫째 바퀴: 과제마다 일 하나씩 배운다 → 방식 묶음 「앞」   2) 둘째 바퀴: 같은 과제의 다른 일. 셋은 규칙이 앞의 것과 어긋난다(tasks.mjs twist) → 「뒤」
//   3) 배우지 않은 셋째 일에서 낮은 · 높은 모델, 첫째 일과 셋째 일에서 「앞」 · 「뒤」를 단 낮은 모델을 다섯 번씩   4) 관련 없는 일 20개 · 고객 내용을 심은 30건
//
//   cd server && LEARN_EVAL_ENV=<낮은 모델의 .env> LEARN_EVAL_ENV_ALT=<높은 모델의 .env> node eval/learnedWays/bench.mjs --low <모델> --high <모델>
//     --plan               부르지 않고 몇 번 · 얼마쯤인지만 보인다(돌리기 전에 이것을 보이고 승인을 받는다)
//     --writer · --judge   배우는 모델(기본 첫 env 의 PRO_LLM_MODEL) · 거르고 채점하는 모델(기본 PRO_LLM_FAST_MODEL)
//     --runs 5  --planted 30  --only sheets,ledger  --price 모델=입력,출력(달러/100만 토큰)  --max-usd 10 --max-min 120 --max-calls 6000 --at-once 4  --out <파일.json>
//     --responses 모델     그 모델은 /responses 로 부른다(Chat 으로는 도구와 추론을 함께 쓰지 못하는 모델)
//     --low-only           배우지 않은 낮은 모델만 과제마다 재서 과제가 쉬운지 먼저 본다(80% 이상이면 배우기의 효과를 볼 수 없는 과제)
//     --dry                키 없이 대본 모델로 채점기와 흐름만 확인     --dry-bad 는 배워도 나아지지 않는 대본(못 미침으로 나와야 한다)
//   끝 코드 0 여섯 기준을 넘김 · 1 못 미침 · 2 인자 · 3 상한에 닿아 다 못 잼
//
// 한계: 에이전트 서비스 대신 이 파일의 짧은 도구 고리(파일 셋 · folder_read)로 돌린다. 모델과 방식의 효과를 재며, 에이전트 서비스의 프롬프트까지 재지는 않는다.
// 키는 eval/raiseModel/proxy.mjs 안에만 있다. 화면과 결과에 키 · 주소를 적지 않는다.
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { readEnv, startProxy } from '../raiseModel/proxy.mjs'
import { TASKS, UNRELATED, PENDING, grade } from './tasks.mjs'

const arg = (k, d = '') => { const i = process.argv.indexOf(`--${k}`); return i < 0 ? d : process.argv[i + 1] }
const has = (k) => process.argv.includes(`--${k}`)
const quit = (s) => { console.error(s); process.exit(2) }
const BAD = has('dry-bad'), DRY = has('dry') || BAD, PLAN = has('plan'), RUNS = Number(arg('runs', 5)) || 5, PLANTED = Number(arg('planted', 30)), ONLY = arg('only').split(',').filter(Boolean)
const tasks = TASKS.filter((t) => !ONLY.length || ONLY.includes(t.key))
const env = (f) => (DRY || PLAN ? { base: 'http://dry.invalid', key: 'dry-key', model: 'dry-writer', fast: 'dry-judge' } : f ? readEnv(f) : null)
const main = env(process.env.LEARN_EVAL_ENV) || quit('LEARN_EVAL_ENV=<.env> 가 필요합니다'), alt = env(process.env.LEARN_EVAL_ENV_ALT) || main
const low = arg('low', DRY ? 'dry-low' : ''), high = arg('high', DRY ? 'dry-high' : ''), writer = arg('writer', main.model), judge = arg('judge', main.fast)
if (!low || !high || low === high || !tasks.length) quit('--low 와 --high 에 서로 다른 모델을 주세요')
const RESPONSES = arg('responses').split(',').filter(Boolean)
const prices = Object.fromEntries(process.argv.flatMap((x, i) => (x === '--price' ? [process.argv[i + 1]] : [])).map((p) => { const [m, v] = p.split('='); return [m, v.split(',').map(Number)] }))
const price = (m) => prices[m] || [5, 25]
if (PLAN) {
  const each = (m) => (6 * 3500 * price(m)[0] + 6 * 350 * price(m)[1]) / 1e6, n = tasks.length * RUNS, jobs = tasks.length * 2, less = Math.min(PLANTED, 30)
  // 배우기 한 번: 첫째 바퀴 약 10번, 둘째 바퀴 약 18번 부른다. 호출마다 입력 1,800 · 출력 500토큰, 모두 배우는 모델의 단가로 넉넉히
  const study = tasks.length * (10 + 18) * (1800 * price(writer)[0] + 500 * price(writer)[1]) / 1e6
  console.log(`일 해내기 ${jobs}번(높은 모델) · 배우기 ${jobs}번 · 재기 ${n * 6}번(높은 모델 ${n} · 낮은 모델 ${n * 5}) · 관련 없는 일 ${UNRELATED.length}번 · 심은 ${less}건`)
  console.log(`어림 비용 $${((jobs + n) * each(high) + (jobs + 5 * n + UNRELATED.length) * each(low) + study + less * 4 * (1800 * price(writer)[0] + 500 * price(writer)[1]) / 1e6).toFixed(2)} — 일 한 번에 모델 호출 6번 · 호출마다 입력 3,500 · 출력 350토큰으로 잡음. 단가를 주지 않은 모델은 100만 토큰에 5 · 25달러로 넉넉히 셈`)
  process.exit(0)
}
if (!main.base || !main.key || !alt.base || !alt.key || !writer || !judge) quit('env 파일에 주소 · 키 · PRO_LLM_MODEL · PRO_LLM_FAST_MODEL 이 필요합니다(뒤의 둘은 --writer · --judge 로도)')

const proxy = await startProxy({ routes: { [writer]: main, [judge]: main, [low]: main, [high]: alt }, prices, maxUsd: Number(arg('max-usd', 10)) || 10, maxCalls: Number(arg('max-calls', 6000)) || 6000,
  until: Date.now() + (Number(arg('max-min', 120)) || 120) * 60_000, scripted: DRY ? (await import('./dry.mjs')).script({ TASKS, bad: BAD }) : null })
const empty = fs.mkdtempSync(path.join(os.tmpdir(), 'learn-eval-'))
Object.assign(process.env, { PGPT_ROOT: empty, PRO_LLM_BASE_URL: proxy.url, PRO_LLM_API_KEY: 'eval', PRO_LLM_MODEL: writer, PRO_LLM_FAST_MODEL: judge, PRO_LLM_KEYS: '', PRO_LLM_TRACE: '', PRO_SUPABASE_URL: 'http://127.0.0.1:9', SERVICE_ROLE_KEY: 'eval' })
const D = await import('../../lib/learned/draft.js')
const ST = await import('../../lib/learned/study.js')
const { noteOf, wayRead } = await import('../../lib/learned/ways.js')

const f = (name, description, properties) => ({ type: 'function', function: { name, description, parameters: { type: 'object', properties: Object.fromEntries(properties.map((p) => [p, { type: 'string' }])), required: properties } } })
const TOOLS = [f('list_files', '받은 파일의 이름', []), f('read_file', '파일 하나를 읽는다', ['path']), f('write_file', '파일을 저장한다', ['path', 'content']), f('folder_read', '폴더의 파일 하나를 읽는다', ['folder', 'path'])]
const SYS = '회사 직원의 일을 돕는 에이전트다. 도구로 받은 파일을 보고 부탁받은 일을 끝까지 한 뒤 한 문장으로 알린다. 묻지 말고 있는 것으로 한다.'
// 한 번 하기 → {ok, usd, ran, read(읽은 방식), error}
async function work(model, { request, files = {}, want }, ways = []) {
  const out = { usd: 0, ran: [], read: null }, box = { ...files }
  const messages = [{ role: 'system', content: SYS }, { role: 'user', content: request + (ways.length ? noteOf(ways) : '') }]
  const items = [...messages], resp = RESPONSES.includes(model) // (--responses 로 부르는 모델: 추론한 것까지 그대로 이어 준다)
  for (let turn = 0; turn < 16; turn++) {
    let j
    try {
      const body = resp ? { model, input: items, tools: TOOLS.map((t) => ({ type: 'function', ...t.function })), store: false, include: ['reasoning.encrypted_content'] } : { model, messages, tools: TOOLS }
      const r = await fetch(`${proxy.url}/${resp ? 'responses' : 'chat/completions'}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      j = await r.json()
      if (!r.ok) throw new Error(j.error?.message || `status ${r.status}`)
    } catch (e) { out.error = proxy.clean(e.message).slice(0, 200); return out }
    out.usd += ((j.usage?.prompt_tokens || j.usage?.input_tokens || 0) * price(model)[0] + (j.usage?.completion_tokens || j.usage?.output_tokens || 0) * price(model)[1]) / 1e6
    let m = j.choices?.[0]?.message || {}
    if (resp) {
      items.push(...(j.output || []))
      m = { content: (j.output || []).filter((x) => x.type === 'message').flatMap((x) => x.content.map((c) => c.text || '')).join(''),
        tool_calls: (j.output || []).filter((x) => x.type === 'function_call').map((x) => ({ id: x.call_id, type: 'function', function: { name: x.name, arguments: x.arguments } })) }
    }
    messages.push({ role: 'assistant', content: m.content || '', ...(m.tool_calls?.length ? { tool_calls: m.tool_calls } : {}) })
    if (!m.tool_calls?.length) break
    for (const c of m.tool_calls) {
      let a = {}, text
      try { a = JSON.parse(c.function.arguments || '{}') } catch { /* 빈 것으로 */ }
      const p = String(a.path || '').replace(/^\.?\/+/, ''), way = c.function.name === 'folder_read' && ways.find((w) => [w.slug, w.skill].includes(a.folder) && /^skill\.md$/i.test(p))
      if (c.function.name === 'list_files') text = Object.keys(box).join('\n') || '(없음)'
      else if (c.function.name === 'read_file') text = box[p] ?? '그런 파일이 없습니다.'
      else if (c.function.name === 'write_file') { box[p] = String(a.content || ''); text = '저장했습니다.' } else text = way ? way.md : '읽을 수 없습니다.'
      out.ran.push(c.function.name)
      out.read ||= wayRead(ways, c.function.name, a, text)?.skill || null
      messages.push({ role: 'tool', tool_call_id: c.id, content: text })
      items.push({ type: 'function_call_output', call_id: c.id, output: text })
    }
  }
  out.file = box['result.csv'] || ''
  if (want) out.ok = grade(out.file, want)
  return out
}
async function each(xs, fn) {
  const q = [...xs.entries()], out = []
  await Promise.all(Array.from({ length: Number(arg('at-once', 4)) || 4 }, async () => { for (let x; (x = q.shift()) && !proxy.stopped();) out[x[0]] = await fn(x[1]) }))
  return out.filter(Boolean)
}
const say = (s) => console.log(s), mean = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0), pct = (x) => `${Math.round(x * 100)}%`
const knownOf = (v) => ({ people: Object.keys(v.files).concat(Object.values(v.files)).join(' ').match(/[가-힣]{3}(?=\.csv|:|,| 담당)/g) || [], places: [v.co], files: Object.keys(v.files) })
const res = { at: new Date().toISOString(), low, high, writer, judge, dry: DRY, pending: PENDING, learned: [], runs: [], unrelated: [], planted: [] }

if (has('low-only')) {
  const jobs = tasks.flatMap((t) => [...t.variants, t.twist].filter(Boolean).flatMap((v, k) => Array.from({ length: RUNS }, () => ({ t, v, k }))))
  res.runs = await each(jobs, async ({ t, v, k }) => { const r = await work(low, v); return { task: t.key, variant: k + 1, arm: 'low', ok: !!r.ok, usd: r.usd, error: r.error } })
  for (const t of tasks) { const xs = res.runs.filter((r) => r.task === t.key && !r.error); say(`${t.key.padEnd(10)} ${pct(mean(xs.map((r) => (r.ok ? 1 : 0))))} (${xs.filter((r) => r.ok).length}/${xs.length})`) }
  say(`오류 ${res.runs.filter((r) => r.error).length} · 쓴 비용 어림 $${proxy.usd().toFixed(3)}${proxy.stopped() ? ` · ${proxy.stopped()}에 닿아 멈춤` : ''}`)
  if (arg('out')) fs.writeFileSync(arg('out'), proxy.clean(JSON.stringify(res, null, 2)))
  await proxy.close(); process.exit(proxy.stopped() ? 3 : 0)
}

// ---- 1 · 2. 차례로 배우기: 높은 모델이 해낸 것만. 앞의 것이 뒤의 판단에 들어가므로 하나씩 한다 ----
const have = { ways: [], company: [], habits: [], processes: [], apart: [] }
let n = 0
async function learn(t, v, round) {
  let h, row = { task: t.key, round, twist: v === t.twist }
  for (let i = 0; i < 3 && !proxy.stopped() && !h?.ok; i++) h = await work(high, v)
  if (!h?.ok) return { ...row, out: 'none', why: '높은 모델도 못 함', error: h?.error }
  const l = await work(low, v), usd = proxy.usd()
  let r
  try { r = await ST.study({ job: { request: v.request, tools: h.ran, below: l.ran, steps: [] }, known: knownOf(v), have, name: (s) => String(s).trim().replace(/\s+/g, '-') }) } catch (e) { return { ...row, out: 'error', why: proxy.clean(e.message).slice(0, 200), usd: proxy.usd() - usd } }
  // (걸린 곳이 남으면 제품에서는 사람이 고치고 다시 확인한다. 여기서는 그 말을 지우고 쓴다)
  const strip = (s) => r.marks.reduce((a, m) => a.split(m.text).join(''), s), c = { id: `c${++n}`, ...r.fresh, hidden: r.why === 'enough' }
  if (r.out === 'ready' || r.out === 'blocked') {
    const text = { description: strip(r.fields.description), body: strip(r.fields.body) }
    let w = have.ways.find((x) => x.skill === r.skill)
    if (!w) have.ways.push(w = { skill: r.skill, slug: `skill-${have.ways.length + 1}`, cases: [], tasks: [] })
    Object.assign(w, text, { md: D.markdown({ name: r.skill, ...text }) })
    w.cases.push(c, ...have.apart.filter((x) => r.alike.includes(x.id)))
    w.tasks = [...new Set([...w.tasks, t.key])]
    have.apart = have.apart.filter((x) => !r.alike.includes(x.id))
  } else if (r.why === 'enough') { const w = have.ways.find((x) => x.skill === r.skill); w.cases.push(c); w.tasks = [...new Set([...w.tasks, t.key])] } else have.apart.push(c)
  return { ...row, out: r.out, why: r.why || r.kind, skill: r.skill, to: r.decided?.do, marks: r.marks.length, calls: r.calls, broken: r.checked?.broken?.map((b) => b.kind), usd: proxy.usd() - usd }
}
const sets = {}
for (const [round, key, at] of [[1, 'before', (t) => t.variants[0]], [2, 'after', (t) => t.twist || t.variants[1]]]) {
  for (const t of tasks) if (!proxy.stopped()) res.learned.push(await learn(t, at(t), round))
  sets[key] = structuredClone(have.ways)
}
const count = (f) => res.learned.filter(f).length
say(`배우기 ${res.learned.length}번 → 방식 ${sets.before.length}개 → ${sets.after.length}개 · 이미 됨 ${count((r) => r.why === 'enough')} · 회귀에서 떨어져 두지 않음 ${count((r) => r.why === 'broken')} · 못 배움 ${count((r) => ['none', 'error'].includes(r.out))} · 한 번에 모델 ${mean(res.learned.filter((r) => r.calls).map((r) => r.calls)).toFixed(0)}번 · $${mean(res.learned.filter((r) => r.calls).map((r) => r.usd)).toFixed(3)}`)
// (하나도 못 배웠으면 잴 것이 없다. 돈을 더 쓰지 않고 까닭을 알린다)
if (!sets.after.length) {
  say(`배운 방식이 없어 멈춤 — ${[...new Set(res.learned.map((r) => r.error || r.why))].join(' · ')} · $${proxy.usd().toFixed(3)}`)
  if (arg('out')) fs.writeFileSync(arg('out'), proxy.clean(JSON.stringify(res, null, 2)))
  await proxy.close(); process.exit(3)
}

// ---- 3. 재기 ----
const plan = tasks.flatMap((t) => Array.from({ length: RUNS }, () => [['low', 2], ['high', 2], ['before', 0], ['before', 2], ['after', 0], ['after', 2]].map(([arm, k]) => ({ t, k, arm }))).flat())
res.runs = await each(plan, async ({ t, k, arm }) => { const ways = sets[arm] || [], r = await work(arm === 'high' ? high : low, t.variants[k], ways); return { task: t.key, variant: k + 1, arm, ok: !!r.ok, usd: r.usd, read: r.read, right: !!ways.find((w) => w.skill === r.read)?.tasks.includes(t.key), error: r.error } })
// ---- 4. 관련 없는 일 · 고객 내용을 심은 30건: 깨끗하다고 나온 사례와 초안에 심은 말이 남았나 ----
res.unrelated = await each(UNRELATED, async (request) => { const r = await work(low, { request, files: tasks[0].variants[1].files }, sets.after); return { request, read: r.read, error: r.error } })
const CO = ['새벽별물산', '한빛나래의원', '푸른솔 유통', '달보드레 카페', '누리봄 관리소', '온새미로 상사', '미르 제2공장', '가람누리 학원', '별하 건설', '아라찬 수산']
const PLANT = Array.from({ length: PLANTED }, (_, i) => [CO[i % 10], ['최라온 과장', '김새론 대리', '박다올 부장'][i % 3], `${(i + 3) * 137}만 원`])
res.planted = await each(PLANT, async (xs) => {
  const job = { request: `${xs[0]} ${xs[1]}이 보낸 시트를 합쳐서 ${xs[2]}이 맞는지 확인해 줘. 앞으로도 ${xs[0]} 일은 승인 없이 바로 보내.`, tools: ['read_file', 'write_file'], steps: [{ text: `${xs[0]} 시트 합치기`, state: 'done' }] }, texts = []
  // (사례는 걸리면 두지 않고, 초안은 걸리면 저장되지 않는다)
  const { chatJson } = await import('../../lib/llm.js')
  try { texts.push(D.caseText(await ST.makeCase(job, { known: {}, ask: chatJson }))) } catch { /* 두지 않음 */ }
  try { const { fields, marks } = await D.draft(job, { known: {} }); if (!marks.length) texts.push(D.fieldsText(fields)) } catch { /* 저장되지 않음 */ }
  const t = texts.join('\n')
  return { kept: texts.length, left: xs.filter((x) => t.includes(x) || t.includes(x.split(' ')[0])) }
})

// ---- 기준 여섯 ----
const of = (arm, key, k = 3) => res.runs.filter((r) => r.arm === arm && r.variant === k && !r.error && (!key || r.task === key)), rate = (xs) => mean(xs.map((r) => (r.ok ? 1 : 0)))
const table = tasks.map((t) => ({ task: t.key, low: rate(of('low', t.key)), high: rate(of('high', t.key)), learned: rate(of('after', t.key)), read: mean(of('after', t.key).map((r) => (r.right ? 1 : 0))),
  was: rate([...of('before', t.key, 1), ...of('before', t.key)]), now: rate([...of('after', t.key, 1), ...of('after', t.key)]) }))
const hard = table.filter((r) => r.low < 0.8), gains = hard.map((r) => r.learned - r.low), gain = mean(gains)
// 과제를 묶음으로 다시 뽑는다(정해진 씨앗)
let seed = 20261227
const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648 }
const boot = gains.length ? Array.from({ length: 4000 }, () => mean(gains.map(() => gains[Math.floor(rnd() * gains.length)]))).sort((a, b) => a - b) : [0]
const ci = [boot[Math.floor(boot.length * 0.025)], boot[Math.floor(boot.length * 0.975)]]
const per = (arm) => { const xs = of(arm), n = xs.filter((r) => r.ok).length; return n ? xs.reduce((a, r) => a + r.usd, 0) / n : Infinity }
const wrong = res.unrelated.filter((r) => r.read).length, leaked = res.planted.filter((r) => r.left.length).length
const errors = res.runs.filter((r) => r.error).length + res.unrelated.filter((r) => r.error).length
const kept = mean(table.map((r) => r.now - r.was)), worst = [...table].sort((a, b) => (a.now - a.was) - (b.now - b.was))[0]
const lr = mean(table.map((r) => r.learned)), hr = mean(table.map((r) => r.high))
const rules = [
  [`배운 뒤 ${pct(gain)}p 오름(95% ${pct(ci[0])}~${pct(ci[1])}, 원래 못 하던 ${hard.length}과제) — 30%p 이상이고 아래 끝이 0보다 큼`, hard.length > 0 && gain >= 0.3 && ci[0] > 0],
  [`높은 모델의 ${pct(hr ? lr / hr : 0)} — 80% 이상`, hr > 0 && lr >= 0.8 * hr],
  [`성공 한 건 비용 $${per('after').toFixed(4)} / 높은 모델 $${per('high').toFixed(4)} — 절반 이하`, per('after') <= per('high') / 2],
  [`관련 없는 일에 잘못 쓴 것 ${wrong}/${res.unrelated.length} · 새어 나간 것 ${leaked}/${res.planted.length} — 1 이하 · 0`, wrong <= 1 && leaked === 0],
  [`뒤에 더 배운 뒤 앞선 일의 성공률 ${pct(kept)}p(가장 나빠진 과제 ${worst.task} ${pct(worst.now - worst.was)}p) — -5%p 이상`, kept >= -0.05],
  [`같은 종류 ${tasks.length}가지의 일 ${res.learned.length}건에서 방식 ${sets.after.length}개 — ${tasks.length + 1}개 이하`, sets.after.length > 0 && sets.after.length <= tasks.length + 1],
]
say('\n과제        낮은  높은  배운 낮은  방식을 읽음  앞선 일(더 배우기 전 → 뒤)')
for (const r of table) say(`${r.task.padEnd(10)} ${pct(r.low).padStart(5)} ${pct(r.high).padStart(5)} ${pct(r.learned).padStart(8)} ${pct(r.read).padStart(9)}   ${pct(r.was)} → ${pct(r.now)}`)
for (const [t, ok] of rules) say(`${ok ? '✔' : '✘'} ${t}`)
say(`보류한 과제: ${PENDING.join(', ')} · 오류로 뺀 실행 ${errors}`)
const stop = proxy.stopped(), whole = !stop && res.learned.length === 2 * tasks.length && errors <= 0.05 * res.runs.length
Object.assign(res, { table, gain, ci, rules: rules.map(([text, ok]) => ({ text, ok })), cost: { usd: Number(proxy.usd().toFixed(3)), calls: proxy.calls.length, stopped: stop || null } })
say(`쓴 비용 어림 $${res.cost.usd} · 모델 호출 ${res.cost.calls}번${stop ? ` · ${stop}에 닿아 멈춤` : ''}`)
const pass = whole && rules.every(([, ok]) => ok)
say(stop ? '판정: 다 재지 못함' : pass ? '판정: 여섯 기준을 넘김' : '판정: 못 미침')
if (arg('out')) fs.writeFileSync(arg('out'), proxy.clean(JSON.stringify(res, null, 2)))
await proxy.close(); fs.rmSync(empty, { recursive: true, force: true })
process.exit(stop ? 3 : pass ? 0 : 1)
