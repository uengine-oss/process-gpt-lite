// 단계의 파일 초안 — PowerPoint · 영상을 쓰는 이, 단계가 열릴 때 저절로 쓰는 초안, 보기용 건 · 회사 자료 · 통계 (change company-process-examples).
// 실제 DB(로컬 Supabase, 이 시험만의 회사). 모델과 파일 저장소는 시험 안의 대역이고, 파일은 진짜로 만들어 연다(zip · ffprobe).
//   CPE-D-01 발표자료: 앞 단계의 값이 파일 안에 있다 · 없는 값은 [확인 필요] · 모델이 못 쓰면 값만 옮기고 그렇게 말한다 · 특수 글자
//   CPE-D-02 저절로 쓰기: auto 를 적은 단계만 · 여러 서버가 함께 봐도 한 번 · 실패는 세 번까지, 대화에 쌓이지 않는다
//   CPE-D-03 영상: 요청은 바로 답하고 「쓰는 중」 · 둘째는 409 · 파일은 재생할 수 있고 길이가 있다 · ffmpeg 이 없으면 webm 과 그 말
//   CPE-D-04 앞 단계의 주소는 규칙을 지나야 열린다 · 다른 곳으로 보내는 주소도 막힌다
//   CPE-D-08 쓰는 동안 사람이 넣은 파일은 거절하고(409), 쓰기 직전에 넣은 파일은 덮지 않는다
//   CPE-D-07 시간을 넘긴 녹화는 브라우저를 닫는다
//   CPE-S-01 보기용 건과 회사 자료: 고객은 고객 테이블의 행 · 단계 · 금액 · 회차 · 주마다의 결정 · 보기용 건 치우기
// Run: node --test --test-concurrency=1 --experimental-test-module-mocks test/company-examples-drafts.integration.test.js
import test, { after, before, mock } from 'node:test'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import fs from 'node:fs/promises'
import http from 'node:http'
import os from 'node:os'
import path from 'node:path'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import JSZip from 'jszip'

const TENANT = `cpd-test-${crypto.randomBytes(3).toString('hex')}`
delete process.env.PRO_TENANT_FROM_HEADER
Object.assign(process.env, {
  DOTENV_CONFIG_QUIET: 'true', PRO_BACKGROUND: '0', PRO_ONTOLOGY_WORKER: '0', PRO_TENANT_ID: TENANT, PRO_TENANT_HOSTS: '', PRO_ONTOLOGY_BOLT_URL: '', PRO_ONTO_ENGINE: 'map', PRO_STEP_UI: 'off',
  PRO_CONTEXT_ROUTER_URL: '', PRO_JUDGE_URL: '', PRO_JUDGE_LLM: '0', PRO_MINER_URL: '', PRO_LLM_BASE_URL: 'https://llm.fake.example/v1', PRO_LLM_API_KEY: 'test', PRO_LLM_KEYS: 'off',
  PRO_LLM_MODEL: 'fake', PRO_LLM_FAST_MODEL: 'fake', PRO_DEEPAGENTS_URL: 'http://127.0.0.1:9', PRO_DRAFT_VIDEO_SPEED: '0.3',
})
const { fakeGraph } = await import('./fixtures/fakeGraph.mjs')
const G = await fakeGraph(mock)
const { q, pool } = await import('../lib/supa.js')
const X = await import('../lib/examples/company/index.js')
const I = await import('../lib/examples/company/install.js')
const W = await import('../lib/boards/work.js')
await import('../lib/drafts/index.js')
const A = await import('../lib/drafts/auto.js')
const S = await import('../lib/sor/index.js')
const OB = await import('../lib/sor/outbox.js')
const { dropHome } = await import('./fixtures/sor.mjs')
G.seed(TENANT, { tasks: [], processes: [], next: [], roles: [] })
const up = await q('select 1').then(() => true, () => false)
const LIMIT = { timeout: 240_000, skip: up ? false : 'no database' }
const has = (bin) => promisify(execFile)(bin, ['-version']).then(() => true, () => false)
const [ffmpeg, ffprobe] = await Promise.all([has('ffmpeg'), has('ffprobe')])

const people = [], on = []
let ADMIN, DIR
async function person(name, isAdmin = false) {
  const id = crypto.randomUUID(), email = `pro-cpd-${id.slice(0, 8)}@example.test`
  await q('insert into users (id, email, username, tenant_id, is_agent, is_admin) values ($1,$2,$3,$4,false,$5)', [id, email, name, TENANT, isAdmin])
  await q('insert into pro_profile (user_id, name, email) values ($1,$2,$3)', [id, name, email])
  await q('insert into pro_team_members (tenant_id, user_id, added_by) values ($1,$2,$2) on conflict do nothing', [TENANT, id])
  return { id, email, name }
}
before(async () => {
  if (!up) return
  DIR = await fs.mkdtemp(path.join(os.tmpdir(), 'cpe-drafts-'))
  await q('insert into tenants (id) values ($1) on conflict (id) do nothing', [TENANT])
  for (const n of ['윤가람', '정하윤', '한서윤', '도윤서', '오세린']) people.push(await person(n))
  ADMIN = await person('문관리', true)
  // (고객사 등록은 영업기회 관리와 함께 켜진다)
  for (const s of X.EXAMPLES.slice(0, 3)) on.push(await I.install(ADMIN, s.id, { roles: Object.fromEntries(s.roles.map((r, i) => [r.name, people[i].id])), samples: true, data: true }))
})
after(async () => {
  if (up) {
    const ids = [...people, ADMIN].map((x) => x.id)
    await q('delete from pro_messages where thread_id in (select id from pro_threads where user_id = any($1::uuid[]))', [ids]).catch(() => {})
    await q('delete from pro_threads where user_id = any($1::uuid[])', [ids]).catch(() => {})
    for (const t of ['todolist', 'bpm_proc_inst', 'form_def', 'proc_def', 'pro_role_assignments', 'pro_team_members', 'notifications', 'handover_events']) await q(`delete from ${t} where tenant_id=$1`, [TENANT]).catch(() => {})
    for (const c of await q(`select schema_name from pro_sor_connections where tenant_id=$1 and kind='inside'`, [TENANT]).catch(() => [])) await dropHome(pool, c.schema_name)
    for (const t of ['pro_sor_issues', 'pro_sor_outbox', 'pro_sor_queries', 'pro_sor_changes', 'pro_sor_packs', 'pro_sor_owners', 'pro_sor_processes', 'pro_sor_connections']) await q(`delete from ${t} where tenant_id=$1`, [TENANT]).catch(() => {})
    await q('delete from pro_profile where user_id = any($1::uuid[])', [ids]).catch(() => {})
    await q('delete from users where tenant_id=$1', [TENANT]).catch(() => {})
    await q('delete from tenants where id=$1', [TENANT]).catch(() => {})
    await fs.rm(DIR, { recursive: true, force: true })
  }
  await pool.end()
})
// where a draft goes: a folder of this test's; a model that answers what the test says
const kept = new Map()
const office = { publishBuffer: async (_, name, buf) => { const url = `http://files.example.test/pgpt-pro/${crypto.randomUUID()}/${encodeURIComponent(name)}`; kept.set(url, buf); return { name, url } } }
const OUTLINE = { title: '검사를 한 번에', subtitle: '가나정밀 <1라인> & 2라인', scenes: [{ title: '지금은 두 번 적어요', lines: ['검사하고 종이에 적은 뒤 다시 옮겨 적어요'] }, { title: '한 번에 남겨요', lines: ['사진과 시각이 함께 남아요', '금액은 [확인 필요]'] }], summary: '상담 내용을 바탕으로 썼어요.' }
const model = (answer) => ({ chatJson: async () => { if (!answer) throw new Error('down'); return answer } })
const at = async (spec, stepId) => (await q(`select t.id::text as id, t.proc_inst_id, t.user_id from todolist t where t.tenant_id=$1 and t.proc_def_id=$2 and t.activity_id=$3 and t.status::text='IN_PROGRESS' order by t.start_date limit 1`, [TENANT, spec.pid, stepId]))[0]
const holder = (spec, stepId) => people[spec.roles.findIndex((r) => r.name === X.stepBy(spec, stepId).role)]
const row = async (id) => (await q('select * from todolist where id=$1', [id]))[0]
const fileAt = async (spec, stepId, id) => (await row(id)).draft?.[X.formIdOf(spec, X.stepBy(spec, stepId))]?.[X.stepBy(spec, stepId).doc.key]
const [FACTORY, SALES, CS] = X.EXAMPLES
// a case of its own at a step: the sample's, moved there
async function caseAt(spec, stepId) {
  const from = await q(`select proc_inst_id from bpm_proc_inst where tenant_id=$1 and proc_def_id=$2 and status::text='RUNNING' order by start_date limit 1`, [TENANT, spec.pid])
  const inst = `${spec.pid}.${crypto.randomUUID()}`
  await q(`insert into bpm_proc_inst (proc_inst_id, proc_inst_name, proc_def_id, status, tenant_id, participants, current_activity_ids, role_bindings, variables_data, start_date, updated_at) select $1, proc_inst_name, proc_def_id, status, tenant_id, participants, array[$2], role_bindings, variables_data, start_date, now() from bpm_proc_inst where proc_inst_id=$3`, [inst, stepId, from[0].proc_inst_id])
  await q(`insert into todolist (id, tenant_id, user_id, proc_inst_id, root_proc_inst_id, proc_def_id, activity_id, activity_name, status, output, start_date, end_date, updated_at) select gen_random_uuid(), tenant_id, user_id, $1, $1, proc_def_id, activity_id, activity_name, status, output, start_date, end_date, now() from todolist where proc_inst_id=$2 and status::text='DONE' and activity_id = any($3)`, [inst, from[0].proc_inst_id, spec.steps.slice(0, spec.steps.findIndex((s) => s.id === stepId)).map((s) => s.id)])
  const [t] = await q(`insert into todolist (id, tenant_id, user_id, proc_inst_id, root_proc_inst_id, proc_def_id, activity_id, activity_name, status, start_date, updated_at) values (gen_random_uuid(),$1,$2,$3,$3,$4,$5,$6,'IN_PROGRESS',now() at time zone 'Asia/Seoul',now()) returning id::text as id`, [TENANT, holder(spec, stepId).id, inst, spec.pid, stepId, X.stepBy(spec, stepId).name])
  return { inst, id: t.id }
}
const wordsOf = async (buf) => { const z = await JSZip.loadAsync(buf), n = Object.keys(z.files).filter((f) => /^ppt\/slides\/slide\d+\.xml$/.test(f)); const all = await Promise.all(n.map((f) => z.file(f).async('string'))); return { n: n.length, all, text: all.map((x) => [...x.matchAll(/<a:t>([^<]*)<\/a:t>/g)].map((m) => m[1]).join('\n')).join('\n') } }

test('CPE-D-01 발표자료에 앞 단계의 값이 그대로 있고, 없는 값은 [확인 필요] 다', LIMIT, async () => {
  const c = await caseAt(SALES, 'a_propose'), me = holder(SALES, 'a_propose')
  const w = (await W.workOf(me, c.inst)).work
  assert.deepEqual([w.doc.format, w.doc.state, w.doc.writes], ['pptx', 'none', true])
  const r = await W.writeDocument(me, c.id, {}, { office, llm: model(OUTLINE) })
  assert.match(r.file.name, /\.pptx$/)
  const buf = kept.get(r.file.url), d = await wordsOf(buf)
  assert.equal(d.n, 1 + 2 + Math.ceil(new Set(SALES.steps.slice(0, 2).flatMap((s) => s.fields.map((f) => f.key))).size / 9))
  const lead = (await q(`select output from todolist where proc_inst_id=$1 and activity_id='a_lead'`, [c.inst]))[0].output[X.formIdOf(SALES, SALES.steps[0])]
  for (const v of [lead.customer.name, lead.deal_name, lead.product, lead.amount.toLocaleString('ko-KR'), lead.expected_on]) assert.ok(d.text.includes(v), v)
  assert.ok(d.text.includes('[확인 필요]')); assert.ok(d.text.includes('가나정밀 &lt;1라인&gt; &amp; 2라인')); assert.ok(!d.text.includes('{{'))
  assert.equal((await W.workOf(me, c.inst)).work.doc.show, 'editor')
  // every slide is named once in the package
  const z = await JSZip.loadAsync(buf), types = await z.file('[Content_Types].xml').async('string'), pres = await z.file('ppt/presentation.xml').async('string')
  assert.equal((types.match(/presentationml\.slide\+xml/g) || []).length, d.n); assert.equal((pres.match(/<p:sldId /g) || []).length, d.n)
  // the model is down: a first draft carries the values and says so; a rewrite is refused and the file stays
  const c2 = await caseAt(SALES, 'a_propose')
  const plain = await W.writeDocument(me, c2.id, {}, { office, llm: model(null) })
  assert.match(plain.note, /모델에 닿지 못해/); assert.ok((await wordsOf(kept.get(plain.file.url))).text.includes(lead.customer.name))
  await assert.rejects(W.writeDocument(me, c2.id, { ask: '첫 장을 짧게' }, { office, llm: model(null) }), (e) => e.code === 'model' || /쓰지 못했어요|문서/.test(e.message))
  assert.equal((await fileAt(SALES, 'a_propose', c2.id)).url, plain.file.url)
})

test('CPE-D-02 단계가 열리면 저절로 쓴다 — 함께 봐도 한 번, 실패는 세 번까지', LIMIT, async () => {
  // (the steps already open began long ago)
  await q(`update todolist set start_date = now() - interval '30 days' where tenant_id=$1 and status::text='IN_PROGRESS'`, [TENANT])
  const c = await caseAt(SALES, 'a_propose'), none = await caseAt(CS, 'a_confirm')
  let n = 0
  const deps = { office, llm: { chatJson: async () => { n++; await new Promise((ok) => setTimeout(ok, 200)); return OUTLINE } } }
  await Promise.all([A.tick(deps), A.tick(deps), A.tick(deps)])
  assert.equal(n, 1); assert.match((await fileAt(SALES, 'a_propose', c.id)).name, /\.pptx$/)
  assert.equal((await row(none.id)).draft, null, 'auto 가 아닌 단계는 사람이 누른다')
  assert.equal(await A.tick(deps), 0)
  const bad = await caseAt(SALES, 'a_quote'), word = { office, llm: { chatJson: async () => { throw new Error('down') } } }
  const thread = async () => (await q(`select count(*)::int as n from pro_messages m join pro_threads t on t.id=m.thread_id where t.user_id=$1`, [holder(SALES, 'a_quote').id]))[0].n
  const was = await thread()
  for (let i = 0; i < 5; i++) { await A.tick(word); await q(`update todolist set agent_config = jsonb_set(agent_config, '{auto_draft,next}', to_jsonb(now())) where id=$1 and agent_config ? 'auto_draft'`, [bad.id]) }
  const t = await row(bad.id)
  assert.deepEqual([t.agent_config.auto_draft.tries, t.lease_until, t.draft], [3, null, null]); assert.equal(await thread(), was)
  assert.equal((await W.workOf(holder(SALES, 'a_quote'), bad.inst)).work.doc.state, 'none')
})

const probe = async (buf, ext) => { const f = path.join(DIR, `${crypto.randomUUID()}.${ext}`); await fs.writeFile(f, buf); const { stdout } = await promisify(execFile)('ffprobe', ['-v', 'error', '-show_entries', 'stream=codec_name,width:format=duration', '-of', 'json', f]); return JSON.parse(stdout) }
const until = async (fn, ms = 90_000) => { const t0 = Date.now(); for (;;) { const v = await fn(); if (v) return v; if (Date.now() - t0 > ms) assert.fail('끝나지 않는다'); await new Promise((ok) => setTimeout(ok, 300)) } }
test('CPE-D-03 영상은 뒤에서 쓰고, 그동안 「쓰는 중」이며, 재생할 수 있다', { ...LIMIT, skip: LIMIT.skip || (ffprobe ? false : 'no ffprobe') }, async () => {
  const c = await caseAt(FACTORY, 'a_review'), me = holder(FACTORY, 'a_review'), deps = { office, llm: model(OUTLINE) }
  const t0 = Date.now(), r = await W.writeDocument(me, c.id, {}, deps)
  assert.equal(r.state, 'drafting'); assert.ok(Date.now() - t0 < 5000)
  assert.equal((await W.workOf(me, c.inst)).work.doc.state, 'drafting')
  await assert.rejects(W.writeDocument(me, c.id, {}, deps), (e) => e.code === 'drafting')
  const file = await until(() => fileAt(FACTORY, 'a_review', c.id))
  assert.match(file.name, ffmpeg ? /\.mp4$/ : /\.webm$/)
  const p = await probe(kept.get(file.url), ffmpeg ? 'mp4' : 'webm')
  assert.equal(p.streams[0].width, 1280); assert.ok(Number(p.format.duration) > 1, p.format.duration)
  await until(async () => (await row(c.id)).lease_until === null)
  assert.deepEqual([(await W.workOf(me, c.inst)).work.doc.state, (await W.workOf(me, c.inst)).work.doc.show], ['ready', 'video'])
  // no converter: a WebM, said in the note
  process.env.PRO_FFMPEG = 'off'
  try {
    const V = await import('../lib/drafts/video.js'), todo = await row(c.id)
    const out = await V.writeVideo({ todo, step: { name: '검수', label: '데모 영상', owner: me.id, chatJson: async () => OUTLINE, publish: office.publishBuffer } })
    assert.match(out.name, /\.webm$/); assert.match(out.summary, /WebM/); assert.equal((await probe(kept.get(out.url), 'webm')).streams[0].width, 1280)
  } finally { delete process.env.PRO_FFMPEG }
})

test('CPE-D-07 시간을 넘긴 녹화는 브라우저를 닫고 끝나며, 다음 녹화는 그대로 된다', LIMIT, async () => {
  const V = await import('../lib/drafts/video.js'), dir = await fs.mkdtemp(path.join(DIR, 'rec-')), t0 = Date.now()
  const long = { ...OUTLINE, scenes: Array.from({ length: 60 }, () => OUTLINE.scenes[0]) }
  await assert.rejects(V.record({ outline: long, foot: '' }, dir, 1500), /took too long/)
  assert.ok(Date.now() - t0 < 20_000)
  assert.ok((await fs.stat((await V.record({ outline: OUTLINE, foot: '' }, dir)).file)).size > 0)
})

test('CPE-D-05 오래 쓰는 동안 자리를 이어 잡고, 자리를 잃은 초안은 남기지 않는다', LIMIT, async () => {
  const D = await import('../lib/boards/deliverable.js'), me = holder(FACTORY, 'a_review'), was = D.writerOf('mp4')
  let go
  const slow = Object.assign(async () => { await new Promise((ok) => { go = ok }); return { url: 'https://files.example.test/a.mp4', name: 'a.mp4' } }, { background: true })
  D.registerWriter('mp4', slow)
  try {
    const c = await caseAt(FACTORY, 'a_review')
    const until0 = async () => { await W.writeDocument(me, c.id, {}, { office, llm: model(OUTLINE), beatMs: 200 }); return until(async () => go && (await row(c.id)).lease_until) }
    const first = await until0()
    await until(async () => new Date((await row(c.id)).lease_until) > new Date(first))
    // another writing took the step meanwhile: this one's file is not kept, and the other's hold is not let go
    await q(`update todolist set lease_until = now() + interval '1 hour' where id::text=$1`, [c.id])
    go(); await new Promise((ok) => setTimeout(ok, 1200))
    const r = await row(c.id)
    assert.ok(r.lease_until); assert.ok(!JSON.stringify(r.draft || {}).includes('a.mp4'))
  } finally { D.registerWriter('mp4', was) }
})

test('CPE-D-08 쓰는 중에는 파일을 넣지 못하고, 쓰기 직전에 넣은 파일은 덮지 않는다', LIMIT, async () => {
  const c = await caseAt(SALES, 'a_propose'), me = holder(SALES, 'a_propose')
  const mine = { uploaded: true, url: (await import('../config.js')).config.supabaseUrl + `/storage/v1/object/public/files/${TENANT}/pgpt-pro/${me.id}/${crypto.randomUUID()}.pptx`, name: '내 제안서.pptx' }
  let go, on
  const began = new Promise((ok) => { on = ok }), slow = { chatJson: async () => { on(); await new Promise((ok) => { go = ok }); return OUTLINE } }
  const writing = W.writeDocument(me, c.id, { quiet: true }, { office, llm: slow })
  await began
  await assert.rejects(W.keepDocument(me, c.id, mine), (e) => e.status === 409 && e.code === 'drafting')
  go(); const { file } = await writing
  assert.equal((await fileAt(SALES, 'a_propose', c.id)).url, file.url)
  await W.keepDocument(me, c.id, mine)
  assert.equal((await fileAt(SALES, 'a_propose', c.id)).name, mine.name)
  // two at once: whichever was first, the person's file is never lost under a draft
  const c2 = await caseAt(SALES, 'a_propose')
  const [d, k] = await Promise.allSettled([W.writeDocument(me, c2.id, { quiet: true }, { office, llm: model(OUTLINE) }), W.keepDocument(me, c2.id, mine)])
  const last = await fileAt(SALES, 'a_propose', c2.id)
  if (k.status === 'fulfilled') assert.equal(last.url, mine.url)
  else assert.deepEqual([k.reason.code, d.status], ['drafting', 'fulfilled'])
  // the turn picked two steps; while it writes the first, the person puts a file into the second
  await q(`update todolist set start_date = now() - interval '30 days' where tenant_id=$1 and status::text='IN_PROGRESS'`, [TENANT])
  const a = await caseAt(SALES, 'a_propose'), b = await caseAt(SALES, 'a_propose')
  let put = null, n = 0
  const llm = { chatJson: async () => { n++; if (!put) { const [other] = await q(`select id::text as id from todolist where id::text = any($1) and lease_until is null`, [[a.id, b.id]]); put = other.id; await W.keepDocument(me, put, mine) } return OUTLINE } }
  await A.tick({ office, llm }, false)
  assert.equal(n, 1); assert.equal((await fileAt(SALES, 'a_propose', put)).url, mine.url)
})

test('CPE-D-06 저절로 쓰기는 영상과 문서를 따로 본다', LIMIT, async () => {
  const A = await import('../lib/drafts/auto.js')
  await caseAt(FACTORY, 'a_review'); await caseAt(FACTORY, 'a_plan')
  const quick = await A.due(50, false), slow = await A.due(50, true), all = await A.due(50)
  assert.ok(quick.length && slow.length); assert.equal(quick.length + slow.length, all.length)
  assert.equal(quick.filter((x) => slow.some((y) => y.id === x.id)).length, 0)
})

test('CPE-D-04 앞 단계의 주소는 브라우저의 주소 규칙을 지날 때만 열린다', LIMIT, async () => {
  const V = await import('../lib/drafts/video.js')
  for (const u of ['http://127.0.0.1:1/', 'http://localhost/', 'http://10.0.0.1/', 'http://169.254.169.254/x', 'file:///tmp/x', 'http://a:b@example.com/', '주소 없음', 'http://mailpit:8025/']) assert.equal((await V.demoAddress(u)).url, null, u)
  assert.deepEqual(await V.demoAddress(''), { url: null })
  // an allowed page that sends the browser on to one that is not: that request never arrives
  const seen = []
  const inner = http.createServer((req, res) => { seen.push(req.url); res.end('inside') }); await new Promise((ok) => inner.listen(0, '127.0.0.1', ok))
  const outer = http.createServer((req, res) => { seen.push(`outer${req.url}`); if (req.url === '/go') { res.writeHead(302, { location: `http://127.0.0.1:${inner.address().port}/secret` }); return res.end() } res.setHeader('content-type', 'text/html'); res.end(`<h1>화면</h1><img src="http://127.0.0.1:${inner.address().port}/img">`) }); await new Promise((ok) => outer.listen(0, '127.0.0.1', ok))
  const origin = `http://127.0.0.1:${outer.address().port}`
  process.env.PRO_BROWSER_PRIVATE_ALLOW = origin
  try {
    for (const [p, ok] of [['/', true], ['/go', false]]) {
      const c = await caseAt(FACTORY, 'a_review')
      await q(`update todolist set output = jsonb_set(output, array[$2::text,'demo_url'], to_jsonb($3::text)) where proc_inst_id=$1 and activity_id='a_build'`, [c.inst, X.formIdOf(FACTORY, X.stepBy(FACTORY, 'a_build')), origin + p])
      const out = await V.writeVideo({ todo: await row(c.id), step: { name: '검수', label: '데모 영상', owner: 'x', chatJson: async () => OUTLINE, publish: office.publishBuffer } })
      assert.equal(/열리지 않아/.test(out.summary), !ok, out.summary)
    }
  } finally { delete process.env.PRO_BROWSER_PRIVATE_ALLOW; inner.close(); outer.close() }
  assert.ok(seen.includes('outer/')); assert.deepEqual(seen.filter((x) => !x.startsWith('outer')), [])
})

test('CPE-S-01 보기용 건에서 회사 자료와 통계가 나온다 · 치우면 빠진다', LIMIT, async () => {
  await q('delete from todolist where tenant_id=$1 and proc_inst_id not like $2', [TENANT, '%.sample-%']); await q('delete from bpm_proc_inst where tenant_id=$1 and proc_inst_id not like $2', [TENANT, '%.sample-%'])
  const { SAMPLES } = await import('../lib/examples/company/samples.js')
  assert.deepEqual(on.map((r) => [!!r.data, r.dataWhy, (r.also || []).map((x) => x.name)]), [[true, undefined, []], [true, undefined, ['고객사 등록']], [true, undefined, []]])
  const settle = async () => { for (const p of await q('select id from pro_sor_processes where tenant_id=$1', [TENANT])) await OB.drain(p.id, { deep: true }) }
  await settle()
  assert.deepEqual(await q(`select kind, detail from pro_sor_issues where tenant_id=$1 and state='open'`, [TENANT]), [])
  const own = async (who, s) => { const out = new Map(); for (const x of await S.stats.saved(who, { kind: 'def', key: s.pid })) { const r = await S.stats.run(who, null, x.plan); out.set(x.name, Object.fromEntries(r.rows.map((g) => [g.labels.join('/'), Number(g.values[0])]))) } return out }
  // the team lead is in every case
  const sales = await own(people[1], SALES)
  assert.deepEqual(sales.get('영업 단계별 수와 금액'), { 수금: 74000000, '협상 · 견적': 18000000, 제안: 32000000, 실주: 25000000, '(비어 있음)': 0 })
  assert.deepEqual(sales.get('고객별 금액'), { 가나정밀: 74000000, 나래기계: 32000000, 라온테크: 25000000, 다온소재: 18000000, 마루산업: 0 })
  assert.deepEqual([sales.get('진행 중인 기회 금액'), sales.get('계약 금액 합계'), sales.get('받은 금액 합계'), sales.get('입금 상태별 청구 금액'), sales.get('실주 유형')], [{ '': 50000000 }, { '': 74000000 }, { '': 22200000 }, { 받음: 22200000 }, { '예산 없음': 1 }])
  const fac = await own(people[1], FACTORY)
  assert.deepEqual([fac.get('검수 결과별 횟수'), fac.get('피드백으로 다시 만든 요청'), fac.get('반영한 요청 — 유형별')], [{ 승인: 2, 피드백: 1 }, { '재고 목록 엑셀로 내려받기': 1 }, { '기능 추가': 1, '결함 수정': 1 }])
  assert.equal(Object.values(fac.get('주마다 검수 결과')).reduce((a, b) => a + b, 0), 3)
  const cs = await own(people[0], CS)
  assert.deepEqual([cs.get('고객별 문의 수'), cs.get('해결 여부'), cs.get('현장에서 실패해 다시 열린 문의')], [{ 가나정밀: 1, 나래기계: 1, 다온소재: 1, 라온테크: 1 }, { 해결: 2, '(비어 있음)': 2 }, { '검사 화면이 멈춰요': 1 }])
  // customers cleared first: one that a deal or a ticket still points to stays, and it says how many
  const REG = X.exampleOf('customer-register'), count = async (t) => (await S.rows.list(ADMIN, null, t)).rows.length
  assert.deepEqual(await I.clearSamples(ADMIN, REG.id), { ok: true, cleared: 0, left: 5 }); assert.equal(await count('t-customer'), 5)
  assert.deepEqual(await I.clearSamples(ADMIN, SALES.id), { ok: true, cleared: SAMPLES[SALES.id].length, left: 0 })
  await settle()
  assert.deepEqual([await count('t-deal'), await count('t-payment'), await count('t-ticket')], [0, 0, 4])
  // nothing points to them any more: the same press takes them away now
  await I.clearSamples(ADMIN, CS.id); assert.deepEqual(await I.clearSamples(ADMIN, REG.id), { ok: true, cleared: 5, left: 0 }); assert.equal(await count('t-customer'), 0)
  await assert.rejects(I.clearSamples(people[0], SALES.id), (e) => e.status === 403)
})

test('CPE-S-02 고객 테이블의 이름이 이미 쓰이면 프로세스는 켜지고, 회사 자료를 켜지 않은 까닭을 말한다', LIMIT, async () => {
  await q(`delete from pro_sor_owners where tenant_id=$1`, [TENANT]); const conn = await S.db.home()
  for (const t of ['pro_sor_issues', 'pro_sor_outbox', 'pro_sor_queries', 'pro_sor_changes', 'pro_sor_packs', 'pro_sor_processes', 'pro_sor_connections']) await q(`delete from ${t} where tenant_id=$1`, [TENANT])
  await dropHome(pool, conn.schema_name)
  await q(`update proc_def set isdeleted=true where tenant_id=$1`, [TENANT])
  const { ensureHome } = await import('../lib/sor/provision.js'), home = await ensureHome(ADMIN), ops = [{ op: 'add_table', id: 'x-1', name: 'our_customers', label: '고객', see: 'team', columns: [{ id: 'x-2', name: 'name', label: '이름', kind: 'text' }] }]
  await S.apply(ADMIN, { connection: null, ops, token: (await S.preview(ADMIN, { connection: null, ops })).token }); assert.ok(home)
  const r = await I.install(ADMIN, SALES.id, { roles: Object.fromEntries(SALES.roles.map((x, i) => [x.name, people[i].id])), samples: true, data: true })
  assert.equal(r.data, null); assert.match(r.dataWhy, /고객사 등록.*영업기회 관리/s)
  assert.equal((await q(`select count(*)::int as n from proc_def where tenant_id=$1 and not isdeleted`, [TENANT]))[0].n, 2)
})
