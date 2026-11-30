// 레인의 에이전트 우선순위 · 템플릿 폴더가 데스크톱 CLI 단계에 닿는 길(lib/localAgents/steps.js · jobs.js · devices.js, 계약 lib/ontology/contracts.md —
// 녹화 rec-1815) — 실제 로컬 DB · 실제 폴더(git, 임시 폴더), 데스크톱 연결 없이(그 사람의 기기는 DB 의 caps 로만 안다). 모델 · 엔진 호출 없음.
//   LA-L-01 레인 목록(Claude Code → Codex → 업무 에이전트)과 Codex 만 깔린 기기: 단계는 Codex 로 줄을 서고, 건너뛴 까닭이 할 일에 남는다
//   LA-L-02 기기가 없으면 목록의 업무 에이전트가 바로 맡는다(로컬 일 없음) · 서버 쪽 다음 순위가 deepagents 면 그 작업자에게
//   LA-L-03 prepare: templates[] 는 건에 고정한 레인(프로세스 전체 + 그 단계 레인) 가운데 담당자가 지금 읽을 수 있는 폴더만 — 읽기만 하는 토큰 ·
//           프롬프트에 체크포인트(완료 기준 — 목록 하나; 목록 하나 전에 시작한 건의 단계는 checkpoints 와 done 을 합쳐) · 템플릿 자리
//           (caps.templates 를 말하는 데스크톱에만) · 작업 폴더에는 읽기 전용 참조 자리
//   LA-L-04 작업 토큰으로 템플릿 폴더 읽기(gitAccess): 받은 폴더만, 쓰기는 거절, 담당자가 그 폴더를 못 읽게 되면 거절, 실행이 끝나면(done ·
//           failed · cancelled) 거절(검토 C6)
//   LA-L-05 목록의 어느 것도 돌릴 수 없고 기다리지 않는 레인(검토 C4): 로컬 일 없이 그 레인의 담당자가 직접 — 업무 에이전트로 가지 않는다
//   LA-L-06 기다리는 레인: 데스크톱을 기다리고, 그래도 안 되면(서버 에이전트가 목록에 없으니) 담당자에게
//   LA-L-07 만든 파일(검토 R8 madeFiles): 이름 · 크기 · 작은 글 파일의 앞부분, 지운 파일 · 바이너리의 내용은 없음
//   LA-L-08 점뿐인 폴더 이름(검토 S1): 프롬프트가 말하는 자리는 .pgl-templates/template-<id>/
// Run: ~/.claude/tools/lite/reclock.sh run pf-a -- node --test --test-concurrency=1 --test-timeout=180000 test/localAgents-lanes.e2e.mjs
//      (회사 「pro-lal-…」 하나를 새로 만들어 쓰고 끝나면 지운다)
import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'

process.env.DOTENV_CONFIG_QUIET = 'true'
process.env.PRO_BACKGROUND = '0'
const TENANT = `pro-lal-${crypto.randomBytes(3).toString('hex')}`
const ROOT = await fs.mkdtemp(path.join(os.tmpdir(), 'pgl-lal-'))
Object.assign(process.env, { PRO_TENANT_ID: TENANT, PRO_TENANT_HOSTS: '', PRO_FOLDERS_ROOT: path.join(ROOT, 'folders'), PRO_ONTOLOGY_BOLT_URL: '', PRO_LLM_BASE_URL: 'http://127.0.0.1:9/v1', PRO_GIT_PUBLIC_URL: '',
  PRO_STEP_UI: 'off', PRO_ONTOLOGY_WORKER: '0' })
delete process.env.PRO_TENANT_FROM_HEADER

const { q, pool } = await import('../lib/supa.js')
const ST = await import('../lib/localAgents/steps.js')
const D = await import('../lib/localAgents/devices.js')
const S = await import('../lib/folders/service.js')
const LN = await import('../lib/ontology/lanes.js')
const { verifyToken } = await import('../lib/folders/gitHttp.js')

const person = (name) => ({ id: crypto.randomUUID(), name, email: `${crypto.randomBytes(3).toString('hex')}@${TENANT}.test` })
const boss = person('김도현')
const sales = person('정하윤')
const LIST = ['local:claude-code', 'local:codex', 'onto']
const F = {}
const ran = []
ST.runOnServer.fn = async (row, gate, owner) => { ran.push({ todo: String(row.id), gate, owner }) }

before(async () => {
  await (await import('../lib/tenant.js')).ensureTenantRow(TENANT)
  for (const p of [boss, sales]) {
    await q(`insert into users (id, username, email, tenant_id, is_admin) values ($1,$2,$3,$4,$5)`, [p.id, p.name, p.email, TENANT, p === boss])
    await q(`insert into pro_profile (user_id, name, email) values ($1,$2,$3) on conflict (user_id) do nothing`, [p.id, p.name, p.email])
  }
  F.quote = await S.createFolder(boss, { name: `견적 템플릿 ${crypto.randomBytes(2).toString('hex')}`, description: '견적서 양식' })
  F.rules = await S.createFolder(boss, { name: `회사 규정 ${crypto.randomBytes(2).toString('hex')}`, description: '규정' })
  F.other = await S.createFolder(boss, { name: `재무 양식 ${crypto.randomBytes(2).toString('hex')}`, description: '재무 레인의 것' })
  for (const f of [F.quote, F.other]) await S.setMember(f, boss, { type: 'user', id: sales.id, role: 'viewer' })
  await S.upload(F.quote, boss, '견적서 양식.md', Buffer.from('# 견적서\n| 품목 | 단가 |\n'))
})
after(async () => {
  for (const t of ['pro_local_jobs', 'pro_local_devices', 'pro_case_steps', 'todolist', 'bpm_proc_inst', 'pro_po_cases', 'pro_folder_ref_events', 'pro_folder_refs', 'pro_folders', 'users'])
    await q(`delete from ${t} where tenant_id=$1`, [TENANT]).catch((e) => console.warn('cleanup', t, e.message))
  await q(`delete from pro_messages where thread_id in (select id from pro_threads where user_id = any($1::uuid[]))`, [[boss.id, sales.id]]).catch(() => {})
  await q(`delete from pro_threads where user_id = any($1::uuid[])`, [[boss.id, sales.id]]).catch(() => {})
  await q(`delete from pro_profile where email like $1`, [`%@${TENANT}.test`]).catch(() => {})
  await q('delete from tenants where id=$1', [TENANT]).catch((e) => console.warn('cleanup tenants', e.message))
  await pool.end()
  await fs.rm(ROOT, { recursive: true, force: true })
})

// a map case whose 영업 step is a draft on 정하윤's desktop by the lane (as mapengine.js createItem writes it), the case's lanes kept
async function caseWithStep({ lanes, local, subject = '달빛커피 견적', bindings = null }) {
  const inst = `onto-map.${crypto.randomUUID()}`
  const [c] = await q(`insert into pro_po_cases (tenant_id, bundle, entry_task, started_by, trigger, engine, instances, lanes, bindings) values ($1,'process:견적 요청 처리','견적서 작성',$2,$3,'map',$4,$5,$6) returning id::text as id`,
    [TENANT, boss.id, { kind: 'manual', subject }, [inst], lanes ? JSON.stringify(lanes) : null, bindings ? JSON.stringify(bindings) : null])
  await q(`insert into bpm_proc_inst (proc_inst_id, proc_inst_name, proc_def_id, tenant_id, status, participants) values ($1,$2,null,$3,'RUNNING',$4)`, [inst, subject, TENANT, [boss.id, sales.id]])
  const [t] = await q(`insert into todolist (id, tenant_id, user_id, proc_inst_id, root_proc_inst_id, activity_id, activity_name, status, agent_mode, agent_orch, agent_config)
                       values (gen_random_uuid(), $1, $2, $3, $3, 't_quote', '견적서 작성', 'IN_PROGRESS', 'DRAFT', 'pgpt-pro-local', $4) returning *`, [TENANT, sales.id, inst, { local }])
  const act = { id: 't_quote', name: '견적서 작성', role: '영업', description: '고객 요청으로 견적서를 쓴다', instruction: '', skills: [], checkpoints: ['품목마다 단가'],
    done: ['고객사 이름과 담당자가 적혀 있다', '합계가 품목 금액의 합과 같다'], agentMode: 'draft', orchestration: 'pgpt-pro-local', localAgent: local,
    lane: { role: '영업', mode: 'draft', agents: LIST, from: 'process' } }
  await q(`insert into pro_case_steps (tenant_id, case_id, proc_inst_id, todo_id, task, kind, mode, state, act) values ($1,$2,$3,$4,'견적서 작성','draft','hotl','planned',$5)`, [TENANT, c.id, inst, t.id, act])
  return { caseId: c.id, inst, row: t }
}
const laneSettings = (extra = {}) => LN.stepPlan({ runner: 'person' }, { mode: 'draft', agents: LIST, waitMinutes: 30, folders: [], from: 'process', ...extra }).local

test('LA-L-01 레인 목록 · Codex 만 깔린 기기: Codex 로 줄을 서고 건너뛴 까닭이 남는다', async () => {
  const { token, device } = await D.issue(sales, { name: '정하윤의 맥', platform: 'darwin' })
  assert.ok(token)
  await q(`update pro_local_devices set caps=$2, prefs=$3 where id=$1`, [device.id, D.capsOf({ clis: { codex: { installed: true, version: '0.9' } } }), D.prefsOf({ enabled: true })])
  const { row } = await caseWithStep({ local: laneSettings() })
  const job = await ST.take(row, { gate: { act: 'run' } })
  assert.equal(job?.agent, 'codex')
  assert.equal(job.state, 'queued', '연결된 데스크톱이 없고 30분 기다리기라 줄에 선다')
  assert.equal(job.offline, 'wait')
  assert.equal(job.wait_minutes, 30)
  assert.equal(job.server_agent, 'onto')
  const [t] = await q(`select agent_config from todolist where id=$1`, [row.id])
  assert.equal(t.agent_config.local_pick.agent, 'local:codex')
  assert.deepEqual(t.agent_config.local_pick.tried, [{ agent: 'local:claude-code', why: 'not_installed' }])
  assert.equal(t.agent_config.local.agent, 'codex')
  assert.deepEqual(t.agent_config.local.agents, LIST)
  // the device revoked: no desktop at all
  await D.revoke(sales, device.id)
})

test('LA-L-02 기기가 없으면 업무 에이전트가 바로 · 다음 순위가 deepagents 면 그 작업자에게', async () => {
  const { row } = await caseWithStep({ local: laneSettings({ waitMinutes: null }) })
  ran.length = 0
  assert.equal(await ST.take(row, { gate: { act: 'run' } }), null)
  assert.equal(ran.length, 1, '업무 에이전트가 맡았다')
  assert.equal(ran[0].owner, sales.id)
  assert.equal((await q(`select count(*)::int as n from pro_local_jobs where todo_id=$1`, [String(row.id)]))[0].n, 0, '로컬 일은 없다')
  const [t] = await q(`select agent_config, agent_orch::text as orch from todolist where id=$1`, [row.id])
  assert.deepEqual(t.agent_config.local_pick.tried.map((x) => x.why), ['no_device', 'no_device'])
  assert.equal(t.agent_config.local_delegated.to, 'onto')
  assert.equal(t.agent_config.local, undefined)
  // Claude Code → deepagents: deepagents' own worker takes the item
  const two = await caseWithStep({ local: LN.stepPlan({ runner: 'person' }, { mode: 'complete', agents: ['local:claude-code', 'deepagents'], from: 'process' }).local })
  ran.length = 0
  assert.equal(await ST.take(two.row, { gate: { act: 'run' } }), null)
  assert.equal(ran.length, 0)
  const [t2] = await q(`select agent_orch::text as orch, draft_status::text as ds, consumer from todolist where id=$1`, [two.row.id])
  assert.deepEqual([t2.orch, t2.ds, t2.consumer], ['deepagents', null, null])
})

test('LA-L-03 prepare: 읽을 수 있는 템플릿 폴더만 · 읽기만 하는 토큰 · 프롬프트 · 작업 폴더의 참조 자리', async () => {
  const lanes = { at: new Date().toISOString(), processFolders: [{ folderId: F.rules.id, label: '회사 규정' }],
    roles: { 영업: { mode: 'draft', agents: LIST, waitMinutes: 30, folders: [{ folderId: F.quote.id, label: '견적 템플릿' }], from: 'process' },
      재무: { mode: 'complete', agents: ['onto'], folders: [{ folderId: F.other.id, label: '재무 양식' }], from: 'company' } } }
  const { inst, row } = await caseWithStep({ lanes, local: laneSettings() })
  const [job] = await q(`insert into pro_local_jobs (tenant_id, user_id, todo_id, proc_inst_id, activity_name, agent, mode, state, person_name, device_id)
                         values ($1,$2,$3,$4,'견적서 작성','claude-code','draft','offered','정하윤',$5) returning *`, [TENANT, sales.id, String(row.id), inst, crypto.randomUUID()])
  const link = { id: job.device_id, caps: { templates: true } }
  const p = await ST.prepare(job, link)
  // 회사 규정 (the whole process's) is not 정하윤's to read; 재무 양식 is another lane's
  assert.deepEqual(p.templates.map((t) => [t.folderId, t.label, t.readOnly, t.base, t.path]), [[F.quote.id, '견적 템플릿', true, F.quote.default_branch || 'main', `/api/local-git/${F.quote.id}.git`]])
  const claims = verifyToken(p.templates[0].token)
  assert.equal(claims.folder, F.quote.id)
  assert.equal(claims.push, '', '읽기만')
  assert.deepEqual([claims.scope, claims.device, claims.job], ['device', job.device_id, job.id])
  // the prompt: the checkpoints — one block, the step's checkpoints then its old done (a case started before the one list) — and where the
  // templates are
  assert.match(p.prompt, /\[체크포인트\(완료 기준\)\][^\n]*\n- 품목마다 단가\n- 고객사 이름과 담당자가 적혀 있다\n- 합계가 품목 금액의 합과 같다/)
  assert.doesNotMatch(p.prompt, /\[완료 기준\]|\[점검 항목\]/, '두 칸이 아니라 하나')
  assert.match(p.prompt, /\[템플릿 폴더\][^\n]*「견적 템플릿」\(\.pgl-templates\/견적 템플릿\/\)/)
  // an older desktop (no caps.templates): the folders go along, the prompt does not name a place it will not have
  const old = await ST.prepare(job, { id: job.device_id, caps: {} })
  assert.equal(old.templates.length, 1)
  assert.doesNotMatch(old.prompt, /템플릿 폴더/)
  // the work folder made for the case (its owner's — 김도현, who reads them all) has the case's template folders as read-only reference slots
  // (the work folder holds every lane's; a desktop run gets its own lane's and the process's — above)
  const W = await (await import('../lib/mailWork.js')).workFolderOf(inst)
  assert.equal(String(W.created_by), boss.id)
  assert.deepEqual((W.settings.work.templates || []).map((x) => [x.label, x.state, x.slot || x.why]),
    [['회사 규정', 'ok', '템플릿/회사 규정'], ['견적 템플릿', 'ok', '템플릿/견적 템플릿'], ['재무 양식', 'ok', '템플릿/재무 양식']])
  // a case without kept lanes: none
  const none = await caseWithStep({ lanes: null, local: laneSettings() })
  assert.deepEqual(await ST.templatesFor({ ...job, proc_inst_id: none.inst }, { role: '영업' }), [])
  test.job = job
  test.sentTemplates = p.templates
})

test('LA-L-04 작업 토큰으로 템플릿 폴더 읽기: 받은 폴더만 · 쓰기 거절 · 권한이 사라지면 거절', async () => {
  const { token, device } = await D.issue(sales, { name: '정하윤의 다른 맥', platform: 'darwin' })
  assert.ok(token)
  const job = test.job
  await q(`update pro_local_jobs set device_id=$2, sent_templates=$3, folder_id=$4 where id=$1`, [job.id, device.id, JSON.stringify(test.sentTemplates.map((t) => ({ folderId: t.folderId, label: t.label }))), crypto.randomUUID()])
  const claims = (folder) => ({ tenant: TENANT, folder, device: device.id, job: job.id, scope: 'device', push: '' })
  assert.equal(await D.gitAccess(claims(F.quote.id)), null, '받은 템플릿 폴더는 읽는다')
  assert.equal(await D.gitAccess(claims(F.quote.id), { push: true }), 'a template folder is read only')
  assert.equal(await D.gitAccess(claims(F.rules.id)), 'this job does not use that folder', '받지 않은 폴더')
  // 정하윤 no longer a member of 견적 템플릿: refused on the next read
  await q(`delete from pro_folder_members where folder_id=$1 and principal_id=$2`, [F.quote.id, sales.id])
  assert.equal(await D.gitAccess(claims(F.quote.id)), 'this folder is not shared with you')
  // and prepare no longer sends it
  assert.deepEqual((await ST.templatesFor(job, { role: '영업' })).map((t) => t.folderId), [])
  // a job that is over reads nothing — done and failed too (its own work folder it still may: a finished run's branch is fetched back)
  await S.setMember(F.quote, boss, { type: 'user', id: sales.id, role: 'viewer' })
  for (const state of ['running', 'offered']) {
    await q(`update pro_local_jobs set state=$2 where id=$1`, [job.id, state])
    assert.equal(await D.gitAccess(claims(F.quote.id)), null, state)
  }
  for (const state of ['done', 'failed', 'cancelled', 'delegated', 'queued']) {
    await q(`update pro_local_jobs set state=$2 where id=$1`, [job.id, state])
    assert.equal(await D.gitAccess(claims(F.quote.id)), 'this job is over', state)
  }
})

const SALES_BOUND = () => [{ role: '영업', userId: sales.id, name: sales.name, from: 'settings' }]
test('LA-L-05 목록의 어느 것도 돌릴 수 없고 기다리지 않으면: 로컬 일 없이 레인의 담당자가 직접', async () => {
  const LIST2 = ['local:claude-code', 'local:codex']
  const { row } = await caseWithStep({ local: LN.stepPlan({ runner: 'person' }, { mode: 'draft', agents: LIST2, waitMinutes: null, folders: [], from: 'process' }).local, bindings: SALES_BOUND() })
  ran.length = 0
  assert.equal(await ST.take(row, { gate: { act: 'run' } }), null)
  assert.equal(ran.length, 0, '업무 에이전트(목록에 없음)로 가지 않는다')
  assert.equal((await q(`select count(*)::int as n from pro_local_jobs where todo_id=$1`, [String(row.id)]))[0].n, 0, '로컬 일은 없다')
  const [t] = await q(`select user_id, agent_mode::text as mode, draft_status::text as ds, draft, agent_config from todolist where id=$1`, [row.id])
  // (정하윤's desktop from LA-L-04 has neither CLI)
  assert.deepEqual(t.agent_config.local_pick.tried.map((x) => x.agent), LIST2)
  assert.ok(t.agent_config.local_pick.tried.every((x) => ['no_device', 'not_installed'].includes(x.why)))
  assert.equal(t.agent_config.local_pick.then, 'person')
  assert.deepEqual([t.mode, t.ds], ['DRAFT', 'COMPLETED'], '에이전트 몫은 끝 — 다시 집히지 않는다')
  assert.equal(t.draft.t_quote_form.noAgent.why, 'no_agent')
  assert.deepEqual(t.draft.t_quote_form.noAgent.tried.map((x) => x.agent), LIST2)
  assert.ok(t.user_id.split(',').includes(sales.id))
  assert.deepEqual([t.agent_config.to_person.userId, t.agent_config.to_person.from], [sales.id, 'settings'])
  const [st] = await q(`select kind from pro_case_steps where todo_id=$1`, [row.id])
  assert.equal(st.kind, 'draft')
  // the person hears of it — here they are the one the agent worked for (the step's owner): the instance's conversation says so, and no
  // second card goes to their main thread (검토 2회차, as finishStep does)
  const msgs = await q(`select m.kind, m.content from pro_messages m join pro_threads th on th.id=m.thread_id where th.user_id=$1`, [sales.id])
  assert.ok(!msgs.some((m) => m.kind === 'todo' && m.content?.todoId === String(row.id)), '주인에게는 메인 대화에 카드를 따로 두지 않음')
  assert.ok(msgs.some((m) => m.kind === 'text' && String(m.content?.draftOf) === String(row.id)), '인스턴스 대화가 말함')
  // handed to someone else than the owner (the lane's person is another): the step's card on their main thread
  const { row: row2 } = await caseWithStep({ local: LN.stepPlan({ runner: 'person' }, { mode: 'draft', agents: LIST2, waitMinutes: null, folders: [], from: 'process' }).local, bindings: SALES_BOUND() })
  await (await import('../lib/ontology/run.js')).handToPerson(row2, { owner: boss.id, why: 'no_agent', tried: [] })
  const card = await q(`select m.content->>'todoId' as todo from pro_messages m join pro_threads th on th.id=m.thread_id where th.user_id=$1 and m.kind='todo'`, [sales.id])
  assert.ok(card.some((c) => c.todo === String(row2.id)), '주인이 아닌 담당자에게는 카드')
})

test('LA-L-06 기다리는 레인: 데스크톱을 기다리고, 그래도 안 되면 담당자에게(서버 에이전트가 목록에 없음)', async () => {
  const LIST2 = ['local:openhands', 'local:codex']
  // 정하윤's desktop has Codex but local runs are off on it: the wait is on Codex (it may run once they are back on)
  const { device } = await D.issue(sales, { name: '정하윤의 맥(끔)', platform: 'darwin' })
  await q(`update pro_local_devices set caps=$2, prefs=$3 where id=$1`, [device.id, D.capsOf({ clis: { codex: { installed: true } } }), D.prefsOf({ enabled: false })])
  const { row } = await caseWithStep({ local: LN.stepPlan({ runner: 'person' }, { mode: 'complete', agents: LIST2, waitMinutes: 20, folders: [], from: 'process' }).local, bindings: SALES_BOUND() })
  ran.length = 0
  const job = await ST.take(row, { gate: { act: 'run' } })
  assert.deepEqual([job?.state, job?.agent, job?.offline, job?.wait_minutes, job?.server_agent], ['queued', 'codex', 'wait', 20, 'person'])
  const [t] = await q(`select agent_config from todolist where id=$1`, [row.id])
  assert.equal(t.agent_config.local_pick.then, 'wait')
  assert.match(ST.stateText(job), /담당자에게 맡겨요/)
  // the wait runs out (jobs.js sweep → delegate): the person, not the business agent
  const [over] = await q(`update pro_local_jobs set state='delegated', why='timeout' where id=$1 returning *`, [job.id])
  await ST.delegate(over)
  assert.equal(ran.length, 0)
  const [t2] = await q(`select agent_mode::text as mode, draft_status::text as ds, draft, agent_config from todolist where id=$1`, [row.id])
  assert.deepEqual([t2.mode, t2.ds, t2.draft.t_quote_form.noAgent.why, t2.agent_config.local_delegated.to], ['DRAFT', 'COMPLETED', 'timeout', 'person'])
  assert.match(ST.stateText(over), /담당자가 직접/)
  await D.revoke(sales, device.id)
})

test('LA-L-07 만든 파일: 이름 · 크기 · 작은 글 파일의 앞부분', async () => {
  const f = await S.folderById(F.quote.id)
  await S.upload(f, boss, '그림.png', Buffer.from([0x89, 0x50, 0x4e, 0x47, 0, 0, 0, 1]))
  const ref = f.default_branch || 'main'
  const made = await ST.madeFiles(f.repo_path, ref, ['견적서 양식.md', '그림.png', '지운 파일.txt', '견적서 양식.md'])
  assert.deepEqual(made.map((x) => [x.name, x.size > 0, x.excerpt ?? null]), [['견적서 양식.md', true, '# 견적서\n| 품목 | 단가 |'], ['그림.png', true, null]])
  assert.deepEqual(await ST.madeFiles(f.repo_path, ref, []), [])
})

test('LA-L-08 점뿐인 폴더 이름: 프롬프트가 말하는 자리는 template-<id>', async () => {
  const lanes = { at: new Date().toISOString(), processFolders: [], roles: { 영업: { mode: 'draft', agents: LIST, waitMinutes: null, folders: [{ folderId: F.quote.id, label: '. ..' }], from: 'process' } } }
  const { inst, row } = await caseWithStep({ lanes, local: laneSettings() })
  const [job] = await q(`insert into pro_local_jobs (tenant_id, user_id, todo_id, proc_inst_id, activity_name, agent, mode, state, person_name, device_id)
                         values ($1,$2,$3,$4,'견적서 작성','claude-code','draft','offered','정하윤',$5) returning *`, [TENANT, sales.id, String(row.id), inst, crypto.randomUUID()])
  const p = await ST.prepare(job, { id: job.device_id, caps: { templates: true } })
  assert.equal(p.templates[0].label, '. ..')
  assert.ok(p.prompt.includes(`(.pgl-templates/template-${F.quote.id.replace(/-/g, '').slice(0, 8)}/)`), p.prompt)
  assert.ok(!p.prompt.includes('.pgl-templates/../'))
  assert.ok(!/\(\.pgl-templates\/\.\.\/\)/.test(p.prompt))
})
