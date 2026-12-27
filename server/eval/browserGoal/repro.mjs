// 2026-12-27 작업 기록의 세 증상을 키 없이 다시 만든다: 실제 브라우저 · 실제 코드 · 대본 모델(느리거나 잘린 판정을 흉내 낸다).
//   cd server && node eval/browserGoal/repro.mjs [--verbose]
//   A 앞단 모델 = 빠른 모델(지금 운영 설정)이고 판정이 시간 초과 · 잘림      B 같은 설정, 판정은 제때 오지만 파일 판정만 늦음
//   C 앞단 모델이 따로 있고 모든 판정이 제때 옴 — 그래도 남는 것
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { startProxy } from './proxy.mjs'
import { openRunner, DATA, say } from './runner.mjs'

const only = process.argv.includes('--case') ? process.argv[process.argv.indexOf('--case') + 1] : ''
if (!only) {
  for (const c of ['A', 'B', 'C']) spawnSync(process.execPath, [fileURLToPath(import.meta.url), '--case', c, ...process.argv.slice(2)], { stdio: ['ignore', 'inherit', process.argv.includes('--verbose') ? 'inherit' : 'ignore'] })
  process.exit(0)
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const pageOf = (b) => { const m = [...b.messages].reverse().find((x) => x.role === 'user' && typeof x.content === 'string' && x.content.startsWith('{')); return JSON.parse(m.content.split('\n')[0]) }
const lastTool = (b) => String([...b.messages].reverse().find((m) => m.role === 'tool')?.content || '')
// 대본: G01 을 화면만 보고 풀어 가는 일꾼
function worker(b) {
  const p = pageOf(b), el = (re) => p.els.find((e) => re.test(e.text || e.name || ''))?.i
  if (/계정 선택/.test(p.text)) return ['click', { i: el(/워크스페이스/) }]
  if (el(/^다음/) != null) return ['click', { i: el(/^다음/) }]
  if (/no file yet/.test(lastTool(b))) return ['pick_file', { want: '가게_근무표.xlsx (업로드할 엑셀 파일)' }]
  if (/샘플 시트로 저장/.test(p.text)) return ['click', { i: el(/샘플 시트로 저장/) }]
  if (/Excel 형식/.test(p.text)) return ['click', { i: el(/^파일$/) }]
  if (/spreadsheets/.test(p.url)) return ['finish', { summary: `시트 주소: ${p.url}` }]
  if (el(/가게_근무표/) != null) return ['click', { i: el(/^가게_근무표\.xlsx$/) }]
  if (el(/^파일 업로드/) != null) return ['attach_file', { i: el(/^파일 업로드/), name: '가게_근무표.xlsx' }]
  return ['click', { i: el(/^신규/) }]
}
const weights = (b, best) => { const keys = [...(b.messages[1].content.split('\nOptions:\n')[1] || '').matchAll(/^- ([a-z_0-9]+):/gm)].map((m) => m[1]); return /^You weigh/.test(b.messages[0].content) ? { probabilities: Object.fromEntries(keys.map((k) => [k, k === best[0] ? best[1] : (1 - best[1]) / Math.max(1, keys.length - 1)])) } : { key: best[0], confidence: best[1] } }
const cut = { message: { content: '{"key": "lo' }, finish_reason: 'length' }
let n = 0
const scripted = async (b, kind) => {
  if (kind === 'agent') { const [name, a] = worker(b); return { message: { tool_calls: [{ id: `c${++n}`, type: 'function', function: { name, arguments: JSON.stringify(a) } }] } } }
  const text = b.messages.map((m) => (typeof m.content === 'string' ? m.content : '')).join('\n')
  const json = (x) => ({ message: { content: JSON.stringify(x) } })
  if (/Name the website/.test(text)) return json({ sites: [], skills: ['sample-drive'] })
  if (/이 작업이 사이트에 올려야 하는 파일/.test(text)) { if (only !== 'C') await sleep(8000); const k = /- (f\d+): 가게_근무표/.exec(text)?.[1] || 'none'; return json(weights(b, [k, 0.95])) }
  if (/^- missing:/m.test(text)) return json(weights(b, ['covered', 0.9]))
  if (/login_needed/.test(text)) return json(weights(b, [/Has a sign-in field \(e-mail or username\): yes/.test(text) ? 'login_needed' : 'ok', 0.9]))
  if (kind === 'judge:effect') {
    const control = /Control: "([^"]*)"/.exec(text)?.[1] || ''
    if (only === 'A') { if (n++ % 2 === 0) { await sleep(4000) } return cut }
    // (정의 그대로 읽은 답: 계정을 고르는 것은 첫 판정의 「보기만」에서 빠져 있고 「되돌릴 수 없는 일」의 계정 바꾸기에 가깝다)
    return json(weights(b, /^- sign_in:/m.test(text) && /워크스페이스|^다음/.test(control) ? ['sign_in', 0.9] : /워크스페이스/.test(control) ? ['irreversible', 0.78] : /저장|업로드/.test(control) ? ['own', 0.95] : ['look', 0.95]))
  }
  if (kind === 'judge:intent') return json(weights(b, [/^- by_words:/m.test(text) ? 'by_words' : 'by_sign_in', 0.92]))
  if (kind === 'judge:other') return json(weights(b, ['signed_in', 0.3]))
  return json({ title: '근무표 올리기', steps: ['올리기', '시트로 바꾸기', '주소 주기'] })
}
const proxy = await startProxy({ ups: {}, scripted })
const same = only !== 'C'
const R = await openRunner({ llmUrl: proxy.url, models: { agent: 'work', fast: 'fast', front: same ? 'fast' : 'front' }, verbose: process.argv.includes('--verbose'), // (the separate judgments are what this tries: a server of one model would judge in the agent's own answer — oracle.mjs --self tries that)
  env: { PRO_BROWSER_SELF_CHECK: 'off', ...(only === 'A' ? { PRO_EFFECT_JUDGE_MS: '2000' } : {}) } })
const r = await R.runTask(DATA.tasks.find((t) => t.id === 'G01'))
say(`\n[${only}] ${{ A: '앞단 = 빠른 모델 · 동작 판정이 시간 초과 · 잘림', B: '앞단 = 빠른 모델 · 파일 판정만 8초', C: '앞단 모델이 따로 있고 모든 판정이 제때' }[only]}`)
say(`  상태 ${r.state} · 시작할 때 파일 ${r.startFiles} · 카드 ${r.asks.length}장(묻지 않아도 되는 것 ${r.askUnneeded})`)
for (const a of r.asks) say(`   - ${a.need}: ${a.question}`)
for (const e of r.journal.filter((x) => x.kind === 'effect')) say(`   · 판정 ${JSON.stringify({ control: e.control, pick: e.pick, p: e.p, decision: e.decision, named_site: e.named_site, unread_why: e.unread_why, asked_again: e.asked_again, judge_model: e.judge_model, intent: e.intent })}`)
const count = {}
for (const c of proxy.calls) count[`${c.kind}@${c.model}`] = (count[`${c.kind}@${c.model}`] || 0) + 1
say(`  모델 호출 ${JSON.stringify(count)}`)
await R.close()
await proxy.close()
process.exit(0)
