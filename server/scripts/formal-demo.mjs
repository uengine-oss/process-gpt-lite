// 정식 프로세스 시연 씨앗(녹화 rec-1815 · 스펙 openspec/specs/process-map-formal): 지어낸 회사 한빛정밀(주)를 데모 테넌트(기본 pf-demo)에 둔다.
// 로컬 개발 DB 에서만 돈다(DB 주소가 127.0.0.1 · localhost 가 아니면 멈춘다). 녹화 도구가 같은 상태에서 시작하도록, 다시 돌려도 결과가 같다.
//   사람(로그인 코드 000000): 김도현 관리자 · 정하윤 영업 · 오세린 재무 · 문태경 대표 — 팀 구성원, 설정의 역할 담당자(영업 · 재무 · 대표)
//   Classic 정의(Process GPT proc_def): 「견적 요청 처리」(요청 접수 → 자료 조사(AI 리서처) → 견적서 작성 → 1천만 원 이상이면 재무 검토 →
//     대표 승인 → 고객 회신) · 「납품 검수」(입고 검사 → 검사 성적서 작성 → 대금 지급)
//   템플릿 폴더(「템플릿으로 쓰기」 켬, 네 사람 모두 읽기): 「견적 템플릿」(견적서 양식 · 단가표) · 「회사 규정」(견적 · 출장 규정)
//   끌어다 놓을 문서: <out>/출장비 정산 규정.md (새 프로세스 패널의 재료)
// 회사 지도(그래프)는 건드리지 않는다. 녹화에서 「＋ 새 프로세스 › Classic 정의」로 옮기는 것부터 시작한다(시나리오 PLAN (g) 1~8).
//
// Run (server/):
//   node scripts/formal-demo.mjs [--tenant pf-demo] [--out /tmp/pf-demo]          씨앗(있는 것은 그대로 · 고칠 것만 고침)
//   node scripts/formal-demo.mjs --reset                                             이 회사의 시연 흔적을 지우고 처음 상태로
//     (레인 설정 · Classic 연결 · 작업 · 결정 원장 · 고친 기록 · 건 · 할 일 · 인스턴스 · 지도가 만든 스냅샷 정의 · 로컬 작업, 템플릿 폴더는 새로)
// 그다음 BFF 와 화면(로컬에 Ontological 이 없으면 회사 그래프는 BFF 안의 대역 — 메모리라 BFF 를 다시 띄우면 지도가 빈다):
//   PRO_TENANT_ID=pf-demo PRO_TENANT_HOSTS= PRO_PORT=9141 PRO_BACKGROUND=0 PRO_ONTOLOGY_WORKER=0 \
//     PRO_ONTOLOGY_BOLT_URL=bolt://stand-in.invalid:7687 PRO_FAKE_GRAPH_PORT=9146 node --experimental-test-module-mocks test/fixtures/graphBoot.mjs
//   (저장소 루트) PRO_API_TARGET=http://127.0.0.1:9141 npx vite --port 5541 --strictPort
//   → http://127.0.0.1:5541/process-map — pro-demo-pf-kim@uengine.org(김도현) · 코드 000000
// Ontological 이 있는 서버(PRO_ONTOLOGY_BOLT_URL)라면 index.js 로 띄우고, --reset 이 이 회사의 그래프도 지운다(lib/ontology/reset.js).
process.env.DOTENV_CONFIG_QUIET = 'true'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

const argOf = (k, d) => { const i = process.argv.indexOf(k); return i > 0 && process.argv[i + 1] && !process.argv[i + 1].startsWith('--') ? process.argv[i + 1] : d }
const has = (k) => process.argv.includes(k)
const T = argOf('--tenant', 'pf-demo')
const OUT = argOf('--out', path.join(os.tmpdir(), 'pf-demo'))

const { config } = await import('../config.js')
// local development DB only — never a shared or production database
if (!['127.0.0.1', 'localhost', '::1'].includes(String(config.db.host))) {
  console.error(`formal-demo: DB host ${config.db.host} is not this machine — the demo seed writes to the local development DB only`)
  process.exit(2)
}
// the tenant must be one this process serves (lib/tenant.js reads the host list once, when it loads)
const listed = String(config.tenantHosts || '').split(',').some((s) => s.split('=')[1]?.trim() === T)
if (!listed && !config.tenantFromHeader && T !== config.defaultTenantId) config.tenantHosts = [config.tenantHosts, `pf-demo.localhost=${T}`].filter(Boolean).join(',')
const { enterSeedTenant } = await import('../lib/seedTenant.js')
enterSeedTenant(['--tenant', T])
const { q, pool, ensureUser } = await import('../lib/supa.js')
const { ensureTenantRow, DEFAULT_TENANT } = await import('../lib/tenant.js')
if (T === DEFAULT_TENANT) { console.error('formal-demo: the demo tenant must not be the default tenant'); process.exit(2) }
const { QUOTE_DEF } = await import('../test/fixtures/classicQuote.mjs')

export const CAST = {
  kim: { email: 'pro-demo-pf-kim@uengine.org', name: '김도현', role: '관리자', admin: true },
  ha: { email: 'pro-demo-pf-ha@uengine.org', name: '정하윤', role: '영업' },
  oh: { email: 'pro-demo-pf-oh@uengine.org', name: '오세린', role: '재무' },
  mun: { email: 'pro-demo-pf-mun@uengine.org', name: '문태경', role: '대표' },
}
const DEF = 'hanbit_quote'
const DEF2 = 'hanbit_delivery'
export const DELIVERY_DEF = () => ({
  processDefinitionId: DEF2, processDefinitionName: '납품 검수', description: '납품된 부품을 검수하고 대금을 지급해요',
  roles: [{ name: '품질', endpoint: '', resolutionRule: '' }, { name: '재무', endpoint: '', resolutionRule: '' }],
  events: [{ id: 'start', name: '납품 도착', type: 'startEvent' }, { id: 'end', name: '끝', type: 'endEvent' }],
  gateways: [],
  activities: [
    { id: 'inspect', name: '입고 검사', role: '품질', type: 'userTask', agentMode: 'none', description: '수량 · 외관을 확인해요.', tool: 'formHandler:hanbit_delivery_inspect_form' },
    { id: 'report', name: '검사 성적서 작성', role: '품질', type: 'userTask', agentMode: 'draft', description: '측정값으로 성적서를 채워요.' },
    { id: 'pay', name: '대금 지급', role: '재무', type: 'userTask', agentMode: 'none' },
  ],
  sequences: [{ id: 's1', source: 'start', target: 'inspect' }, { id: 's2', source: 'inspect', target: 'report' }, { id: 's3', source: 'report', target: 'pay' }, { id: 's4', source: 'pay', target: 'end' }],
})
const FOLDERS = {
  '견적 템플릿': { description: '견적서 양식 · 단가표 — 영업 레인의 에이전트가 읽기 전용으로 봐요', files: {
    '견적서 양식.md': '# 견적서\n\n| 품목 | 수량 | 단가 | 금액 |\n|---|---|---|---|\n|  |  |  |  |\n\n- 유효기간: 발행일부터 30일\n- 부가세 별도\n',
    '단가표.md': '# 2026 단가표\n\n| 품목 | 단가 |\n|---|---|\n| 정밀 가공(시간) | 120,000원 |\n| 표면 처리(개) | 8,000원 |\n| 검사 성적서 | 50,000원 |\n',
  } },
  '회사 규정': { description: '견적 · 출장 · 구매 규정 — 모든 레인이 함께 봐요', files: {
    '견적 규정.md': '# 견적 규정\n\n1. 1천만 원 이상 견적은 재무 검토를 거친다.\n2. 대표 승인 없이 고객에게 회신하지 않는다.\n3. 마진은 15% 이상이어야 한다.\n',
    '출장 규정.md': '# 출장 규정\n\n1. 출장비는 출장을 마친 뒤 3일 안에 정산한다.\n2. 영수증이 없는 비용은 지급하지 않는다.\n',
  } },
}
const TRAVEL_DOC = '# 출장비 정산 규정\n\n1. 출장자는 출장을 마치면 3일 안에 출장비 정산서를 작성한다.\n2. 팀장은 정산서와 영수증을 확인한다.\n3. 재무는 확인된 정산서로 출장비를 지급한다.\n4. 50만 원 이상이면 대표가 승인한다.\n'

async function people() {
  await ensureTenantRow(T)
  const ids = {}
  for (const [k, p] of Object.entries(CAST)) {
    const u = await ensureUser(p.email, p.name)
    ids[k] = u.id
    await q('update users set username=$2 where id=$1 and tenant_id=$3', [u.id, p.name, T])
    await q(`insert into pro_profile (user_id, name, email, birth, onboarded_at, lang) values ($1,$2,$3,'1988-01-01',now(),'ko')
             on conflict (user_id) do update set name=$2, lang='ko', onboarded_at=coalesce(pro_profile.onboarded_at, now()), birth=coalesce(pro_profile.birth, '1988-01-01')`, [u.id, p.name, p.email])
    await q('delete from pro_team_removed where tenant_id=$1 and user_id=$2', [T, u.id]).catch(() => {})
    await q('insert into pro_team_members (tenant_id, user_id, added_by) values ($1,$2,$2) on conflict do nothing', [T, u.id])
  }
  await q(`update users set is_admin = (id = $2), role = case when id = $2 then 'admin' else 'user' end where tenant_id=$1 and not coalesce(is_agent,false)`, [T, ids.kim])
  await q('update tenants set owner=$2 where id=$1', [T, ids.kim])
  for (const k of ['ha', 'oh', 'mun']) {
    await q(`insert into pro_role_assignments (tenant_id, proc_def_id, role, user_id, updated_by) values ($1,'*',$2,$3,$4)
             on conflict (tenant_id, proc_def_id, role) do update set user_id=excluded.user_id, updated_at=now()`, [T, CAST[k].role, ids[k], ids.kim])
    await q(`insert into pro_role_members (tenant_id, role, user_id, added_by) values ($1,$2,$3,$4) on conflict do nothing`, [T, CAST[k].role, ids[k], ids.kim]).catch(() => {})
  }
  return ids
}

// the Classic definitions, as Process GPT saved them (대표's endpoint is 문태경)
async function definitions(ids) {
  const quote = QUOTE_DEF()
  quote.roles = quote.roles.map((r) => (r.name === '대표' ? { ...r, endpoint: [ids.mun] } : r))
  for (const [id, name, def, days] of [[DEF, '견적 요청 처리', quote, 30], [DEF2, '납품 검수', DELIVERY_DEF(), 20]]) {
    await q(`insert into proc_def (id, name, definition, tenant_id, type, isdeleted, owner, saved_at) values ($1,$2,$3,$4,'bpmn',false,$5, now() - make_interval(days => $6))
             on conflict (id, tenant_id) do update set name=excluded.name, definition=excluded.definition, isdeleted=false, owner=excluded.owner`, [id, name, def, T, ids.kim, days])
  }
}

async function folders(ids) {
  const S = await import('../lib/folders/service.js')
  const TPL = await import('../lib/folders/templates.js')
  const kim = { id: ids.kim, email: CAST.kim.email, name: CAST.kim.name }
  const out = {}
  for (const [name, f] of Object.entries(FOLDERS)) {
    let [row] = await q(`select * from pro_folders where tenant_id=$1 and name=$2 and kind='managed'`, [T, name])
    if (!row) row = await S.createFolder(kim, { name, description: f.description })
    for (const [file, text] of Object.entries(f.files)) await S.upload(row, kim, file, Buffer.from(text))
    for (const k of ['ha', 'oh', 'mun']) await S.setMember(row, kim, { type: 'user', id: ids[k], role: 'viewer' }).catch((e) => console.warn(`  member ${CAST[k].name}: ${e.message}`))
    const [now] = await q('select * from pro_folders where id=$1', [row.id])
    await q('update pro_folders set settings=$2, updated_at=now() where id=$1', [row.id, TPL.templateSettings(now, kim, true)])
    out[name] = row
  }
  return out
}

async function reset() {
  const ids = (await q('select id::text as id from users where tenant_id=$1', [T])).map((r) => r.id)
  const insts = (await q('select proc_inst_id from bpm_proc_inst where tenant_id=$1', [T])).map((r) => r.proc_inst_id)
  const todos = (await q('select id::text as id from todolist where tenant_id=$1', [T])).map((r) => r.id)
  await q(`delete from notifications where url = any($1)`, [todos.map((t) => `/todolist/${t}`)]).catch(() => {})
  for (const t of ['pro_local_jobs', 'pro_case_steps', 'pro_case_runs', 'pro_lane_agents', 'pro_def_links', 'pro_corrections', 'pro_edge_conditions', 'pro_onto_opinions']) {
    await q(`delete from ${t} where tenant_id=$1`, [T]).catch((e) => { if (e.code !== '42P01') console.warn(`  ${t}: ${e.message}`) })
  }
  await q(`delete from pro_policy_decisions where tenant_id=$1 and ref='process-ontology'`, [T]).catch(() => {})
  await q('delete from todolist where tenant_id=$1', [T]).catch(() => {})
  await q('delete from bpm_proc_inst where tenant_id=$1', [T]).catch(() => {})
  await q(`delete from proc_def where tenant_id=$1 and id not in ($2, $3)`, [T, DEF, DEF2]).catch(() => {})
  // the map's rows and graph (lib/ontology/reset.js — the graph only when an Ontological is set)
  const { resetTenant } = await import('../lib/ontology/reset.js')
  const r = await resetTenant(T)
  // the template folders and the case work folders: made again
  const S = await import('../lib/folders/service.js')
  for (const f of await q(`select * from pro_folders where tenant_id=$1`, [T])) {
    await q('delete from pro_folders where id=$1', [f.id]).catch((e) => console.warn(`  folder ${f.name}: ${e.message}`))
    if (f.repo_path && path.resolve(f.repo_path).startsWith(path.resolve(S.foldersRoot()) + path.sep)) fs.rmSync(f.repo_path, { recursive: true, force: true })
  }
  console.log(`reset ${T}: people ${ids.length} kept · instances ${insts.length} · to-dos ${todos.length} removed · graph ${r.dropped ? 'dropped' : 'not touched (no Ontological here — restart the stand-in BFF)'}`)
}

try {
  if (has('--reset')) await reset()
  const ids = await people()
  await definitions(ids)
  const fs2 = await folders(ids)
  fs.mkdirSync(OUT, { recursive: true })
  const doc = path.join(OUT, '출장비 정산 규정.md')
  fs.writeFileSync(doc, TRAVEL_DOC)
  console.log(`tenant ${T} — 한빛정밀(주)`)
  for (const [k, p] of Object.entries(CAST)) console.log(`  ${p.name}(${p.role})  ${p.email}  ${ids[k]}`)
  console.log(`  Classic: ${DEF} 「견적 요청 처리」 · ${DEF2} 「납품 검수」`)
  console.log(`  template folders: ${Object.entries(fs2).map(([n, f]) => `「${n}」 ${f.slug}`).join(' · ')}`)
  console.log(`  document to drop: ${doc}`)
} catch (e) {
  console.error('formal-demo:', e.message)
  process.exitCode = 1
} finally {
  await pool.end().catch(() => {})
}
