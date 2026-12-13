// LUT-E-01 (change llm-usage-tags) — run by test/llm-usage-tags.litellm.sh, which starts a LiteLLM v1.82.3 of its own. Lite's own code
// (lib/llm.js, lib/usage.js, lib/lang.js asUser, lib/agentMeta.js) calls it the ways the server does — a person's request, a project
// room's turn, mail checking, a scheduled run, the company's own work, in two companies — through a virtual key, as production does.
// Then what LiteLLM kept is read back: per tag (GET /tag/daily/activity and LiteLLM_DailyTagSpend), per person (the user:<id> tags — the
// person is a tag, never LiteLLM's end user: 2026-12-13 사용자 결정), per call (LiteLLM_SpendLogs.request_tags, end_user left empty).
// Ids and companies are made up (가나 · 한울).
import assert from 'node:assert/strict'
import http from 'node:http'
import { execFileSync, execFile } from 'node:child_process'
import { promisify } from 'node:util'
import fs from 'node:fs'

const BASE = process.env.LUT_LITELLM_URL, MASTER = process.env.LUT_MASTER, DB = process.env.LUT_DB
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const PEOPLE = { yoon: '8f0c2a8e-3b1d-4c55-9a7e-1f2d3c4b5a6e', han: '2b7d4e10-6a3c-4f8e-b1d2-7c9e0a1f3b5d', seo: 'c4e1a9b2-0d3f-4e6a-8b7c-5d2e1f0a9b8c' }
const ROOM = '0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d'

// the model behind LiteLLM: answers like an OpenAI-compatible server, with token counts (what LiteLLM prices)
const upstream = http.createServer((req, res) => {
  let body = ''
  req.on('data', (d) => { body += d })
  req.on('end', () => {
    const b = JSON.parse(body || '{}')
    const words = JSON.stringify(b.messages || '').length
    res.writeHead(200, { 'Content-Type': 'application/json' })
    res.end(JSON.stringify({ id: `chatcmpl-${Date.now()}`, object: 'chat.completion', created: Math.floor(Date.now() / 1000), model: 'demo-sonnet',
      choices: [{ index: 0, message: { role: 'assistant', content: '{"ok":true}' }, finish_reason: 'stop' }],
      usage: { prompt_tokens: 200 + words, completion_tokens: 40, total_tokens: 240 + words } }))
  })
})
await new Promise((r) => upstream.listen(Number(process.env.LUT_UPSTREAM_PORT), '0.0.0.0', r))

async function admin(path, body) {
  const res = await fetch(`${BASE}${path}`, { method: body ? 'POST' : 'GET', headers: { Authorization: `Bearer ${MASTER}`, 'Content-Type': 'application/json' }, body: body && JSON.stringify(body) })
  const j = await res.json()
  assert.ok(res.ok, `${path} ${res.status} ${JSON.stringify(j).slice(0, 300)}`)
  return j
}
// Lite's key: a virtual key, as PRO_LLM_API_KEY is in production (PRO_LLM_KEYS off)
const { key } = await admin('/key/generate', { key_alias: 'lite-server', models: ['demo-sonnet'] })
process.env.PRO_LLM_API_KEY = key
process.env.PRO_TENANT_FROM_HEADER = '1' // two companies on one server, as behind the ProcessGPT gateway
const { chat } = await import('../lib/llm.js')
const U = await import('../lib/usage.js')
const { asUser, rememberLang } = await import('../lib/lang.js')
const { withTenant } = await import('../lib/tenant.js')
const { agentMetadata } = await import('../lib/agentMeta.js')
for (const id of Object.values(PEOPLE)) rememberLang(id, 'ko')
const ask = (what) => chat({ messages: [{ role: 'user', content: what }], maxTokens: 50 })

const steps = []
const step = async (name, fn) => { await fn(); steps.push(name); console.log(`✓ ${name}`) }
// 1. a person's chat request (index.js auth: the feature of the path)
await step('가나 · 윤가람의 채팅 요청 2번', () => withTenant('gana', () => U.withUsage({ userId: PEOPLE.yoon, feature: U.featureOf('/api/threads/t1/messages') },
  async () => { await ask('이번 주 견적 요청을 정리해 줘'); await ask('표로 다시') })))
// 2. a turn in a project room (lib/agent.js runTurn: its own context, the project set once the room is known) — and the agent it hands on to
let meta = null
await step('가나 · 윤가람의 프로젝트 방 턴', () => withTenant('gana', () => U.withUsage({ userId: PEOPLE.yoon, feature: 'chat' }, () => U.withUsage({}, async () => {
  U.setUsage({ project: ROOM })
  await ask('프로젝트 계획에 맞춰 다음 단계')
  meta = agentMetadata({ client: 'pgpt-pro' })
}))))
// 3. mail checking (lib/mail.js pollInTenant: asUser(…, jobOf('mail_poll'))), for two people
await step('가나 · 한지수 · 서도윤의 메일 확인', () => withTenant('gana', async () => {
  for (const p of [PEOPLE.han, PEOPLE.seo]) await asUser(p, () => ask('새 메일 3통 분류'), U.jobOf('mail_poll'))
}))
// 4. a scheduled run (lib/missions.js inScheduleTenant)
await step('한울 · 한지수의 예약 작업', () => withTenant('hanul', () => asUser(PEOPLE.han, async () => { await ask('매일 아침 뉴스 요약'); await ask('요약을 텔레그램 글로') }, U.jobOf('schedule_run'))))
// 5. the company's own work, no one's (index.js: asJob at the worker's start)
await step('한울 · 폴더 색인(회사의 일)', () => withTenant('hanul', () => U.asJob('folder_index', () => ask('문서 카드 만들기'))))
// 6. what never becomes a label: an address as a person, words as a feature
await step('주소 · 낱말은 꼬리표가 되지 않음', () => withTenant('gana', () => U.withUsage({ userId: 'kim@corp.com', feature: '메일 확인' }, () => ask('x'))))
fs.writeFileSync(process.env.LUT_META_OUT || '/tmp/lut-agent-meta.json', JSON.stringify(meta))

// 7. deepagents: its own model, with the labels Lite handed it (metadata.llm_tags → core/llm/usage_tags.py)
if (process.env.DEEPAGENTS) {
  const py = `${process.env.DEEPAGENTS_PY || 'python3'}`
  // (not execFileSync: the stand-in upstream answering LiteLLM lives in this process's event loop)
  const { stdout: out } = await promisify(execFile)(py, ['-c', `
import json, os, sys
sys.path.insert(0, os.environ['DEEPAGENTS'])
from core.llm.usage_tags import labels_from_metadata, set_llm_labels
from core.llm.model import _build_model
set_llm_labels(labels_from_metadata(json.load(open(os.environ['META']))))
m = _build_model()
print(m.invoke('에이전트가 프로젝트 일을 이어서').content)
`], { env: { ...process.env, META: process.env.LUT_META_OUT || '/tmp/lut-agent-meta.json', LLM_PROXY_URL: `${BASE}/v1`, LLM_PROXY_API_KEY: key, LLM_MODEL: 'demo-sonnet', LLM_USE_RESPONSES_API: '' }, encoding: 'utf8' })
  assert.match(out, /ok/)
  steps.push('deepagents 의 모델 호출(프로젝트 방 턴이 넘긴 꼬리표)')
  console.log('✓ deepagents 의 모델 호출(프로젝트 방 턴이 넘긴 꼬리표)')
}

// LiteLLM writes its spend and daily tables every proxy_batch_write_at (2 s here)
await sleep(9000)
const sql = (s) => execFileSync('docker', ['exec', DB, 'psql', '-U', 'litellm', '-d', 'litellm', '-At', '-F', '\t', '-c', s], { encoding: 'utf8' }).trim()
const rows = (s) => sql(s).split('\n').filter(Boolean).map((l) => l.split('\t'))

console.log('\n── 꼬리표별 (LiteLLM_DailyTagSpend — 관리 화면 Usage › Tag 와 같은 표)')
const byTag = rows(`select tag, sum(api_requests)::int, sum(prompt_tokens + completion_tokens)::int, round(sum(spend)::numeric, 6)
  from "LiteLLM_DailyTagSpend" where tag not like 'User-Agent%' group by tag order by tag`)
for (const [t, n, tok, usd] of byTag) console.log(`${t.padEnd(52)} ${String(n).padStart(3)}회 ${String(tok).padStart(6)} 토큰  $${usd}`)
const tag = Object.fromEntries(byTag.map(([t, n, tok, usd]) => [t, { n: +n, tok: +tok, usd: +usd }]))
const expect = { 'feature:chat': 3, 'feature:mail': 2, 'feature:mission': 2, 'feature:knowledge': 1, 'feature:other': 1, 'job:mail_poll': 2, 'job:schedule_run': 2,
  'job:folder_index': 1, [`project:${ROOM}`]: 1, 'tenant:gana': 6, 'tenant:hanul': 3,
  // per person: the user: tags — the company's own work and the address that is no person id are user:system
  [`user:${PEOPLE.yoon}`]: 3, [`user:${PEOPLE.han}`]: 3, [`user:${PEOPLE.seo}`]: 1, 'user:system': 2 }
if (process.env.DEEPAGENTS) { expect['feature:chat'] += 1; expect[`project:${ROOM}`] += 1; expect['tenant:gana'] += 1; expect[`user:${PEOPLE.yoon}`] += 1 }
for (const [t, n] of Object.entries(expect)) {
  assert.equal(tag[t]?.n, n, `${t}: ${tag[t]?.n} calls (want ${n})`)
  assert.ok(tag[t].tok > 0 && tag[t].usd > 0, `${t} has tokens and spend`)
}

console.log('\n── 관리 API GET /tag/daily/activity?tags=job:mail_poll,job:schedule_run')
const act = await admin(`/tag/daily/activity?tags=job:mail_poll,job:schedule_run&start_date=${new Date(Date.now() - 864e5).toISOString().slice(0, 10)}&end_date=${new Date(Date.now() + 864e5).toISOString().slice(0, 10)}`)
const tagsInApi = {}
for (const d of act.results || []) for (const [t, v] of Object.entries(d.breakdown?.entities || d.breakdown?.tags || {})) tagsInApi[t] = (tagsInApi[t] || 0) + (v.metrics?.api_requests || 0)
console.log(JSON.stringify({ total: act.metadata?.total_api_requests, spend: act.metadata?.total_spend, by: tagsInApi }))
assert.equal(act.metadata?.total_api_requests, 4)

console.log('\n── 묶어 보기: 회사 가나 안에서 기능별 (LiteLLM_SpendLogs.request_tags)')
const ganaByFeature = rows(`select t, count(*), sum(total_tokens)::int, round(sum(spend)::numeric, 6) from "LiteLLM_SpendLogs" s, jsonb_array_elements_text(s.request_tags) t
  where s.request_tags ? 'tenant:gana' and t like 'feature:%' group by t order by t`)
for (const r of ganaByFeature) console.log(`${r[0].padEnd(20)} ${r[1]}회 ${r[2]} 토큰 $${r[3]}`)
console.log('\n── 사람별 (user: 꼬리표 — LiteLLM_DailyTagSpend)')
for (const [t, n, tok, usd] of byTag.filter(([t]) => t.startsWith('user:'))) console.log(`${t.padEnd(46)} ${n}회 ${tok} 토큰 $${usd}`)
// LiteLLM's end user is never named: every call's end_user stays empty, nothing per end user is kept
const endUsers = rows(`select coalesce(nullif(end_user, ''), '-'), count(*) from "LiteLLM_SpendLogs" group by 1`)
console.log(`end_user: ${JSON.stringify(endUsers)}`)
assert.deepEqual(endUsers.map(([u]) => u), ['-'], 'end_user 는 모두 비어 있다')
assert.equal(+sql(`select count(*) from "LiteLLM_DailyEndUserSpend"`), 0)

// nothing but ids and fixed words reached LiteLLM
const all = sql(`select string_agg(request_tags::text, ' ') from "LiteLLM_SpendLogs"`)
assert.doesNotMatch(all, /@|kim|corp|메일 확인|견적|윤가람/)
console.log('\n── 사용 기록 한 줄(프로젝트 방 턴)')
console.log(sql(`select request_tags::text from "LiteLLM_SpendLogs" where request_tags ? 'project:${ROOM}' order by "startTime" limit 1`))
console.log(`\nLUT-E-01 통과 — ${steps.length}단계`)
upstream.close()
process.exit(0)
