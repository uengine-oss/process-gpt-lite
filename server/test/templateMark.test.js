// 「템플릿」 표시가 어디로 갔나 (openspec/changes/template-folder-mark-missing — 2026-12-05 사용자 「그리고 템플릿폴더 구분은 왜 없어졌느냐?」).
// 12-01 세 프로세스의 레인에 붙인 폴더 다섯 개는 스크립트가 POST /folders 로 만들고 레인(PUT …/lanes)에 「템플릿 폴더」로 붙였을 뿐, 폴더의
// 「템플릿으로 지정」(settings.template)은 한 번도 하지 않았다. 그래서 「폴더」 목록에 아무 표시가 없었다. 이 시험은 그 길을 그대로 되밟고, 지정한
// 표시는 어떤 설정 쓰기로도 지워지지 않음을 확인하고, 목록이 레인이 읽는 폴더를 「레인 템플릿」으로 보여 주는지 본다.
//   TM-U-01  laneUsesOf: 레인마다 가장 늦은 설정만, 비운 설정은 없음, 프로세스 전체(*) · 회사 기본(*) 도, 같은 레인은 한 번, 묻지 않은 폴더는 없음
//   TM-U-02  templateBadge · laneNames: 「템플릿」(지정) · 「레인 템플릿」(레인이 읽지만 지정 전) · 없음, 연결형 · 작업 폴더 아님
//   TM-I-01  지정한 표시는 이름 · 설명 · 본문 색인 · 다시 색인 · git 정리 · 변형 반영 · 휴지통 · 되살리기 · 레인에 붙이기를 거쳐도 그대로
//   TM-I-02  12-01 의 길: 폴더를 만들고 레인에 템플릿 폴더로 붙이면 폴더에는 표시가 없다 → 목록은 「레인 템플릿」, 소유자가 지정하면 「템플릿」
//   TM-I-03  목록의 레인은 지금 설정만: 레인에서 빼거나 비우면 사라짐, 회사 기본 · 프로세스 전체도 나옴, 다른 회사의 레인은 안 나옴
// Run: node --test --test-concurrency=1 test/templateMark.test.js  (folders in a temporary directory, rows in the tenant "template-mark-test",
// all removed afterwards)
import test, { after } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import crypto from 'node:crypto'

const ROOT = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), 'pgl-tplmark-')))
const TENANT = 'template-mark-test'
const OTHER = 'template-mark-other'
process.env.PRO_TENANT_ID = TENANT
process.env.PRO_FOLDERS_ROOT = path.join(ROOT, 'folders')
process.env.PRO_LLM_BASE_URL = 'http://127.0.0.1:9/v1'
process.env.PRO_TENANT_HOSTS = ''
process.env.PRO_ONTOLOGY_BOLT_URL = ''
delete process.env.PRO_FOLDERS_LINK

const LU = await import('../lib/folders/laneUses.js')
const { templateBadge, laneNames, isTemplate } = await import('../../src/components/folders/templateMark.js')

// ---------- pure ----------
test('TM-U-01 laneUsesOf: 레인마다 지금 설정만 · 비운 설정 없음 · 프로세스 전체와 회사 기본 · 같은 레인 한 번 · 묻지 않은 폴더 없음', () => {
  const A = crypto.randomUUID(), B = crypto.randomUUID(), C = crypto.randomUUID()
  // (rows as SELECT DISTINCT ON (proc_key, role) … ORDER BY at DESC gives them: one per lane, its latest)
  const rows = [
    { proc_key: 'said:p1', role: '영업', cleared: false, folders: [{ folderId: A, label: '제안서' }, { folderId: B, label: '리드' }] },
    { proc_key: 'said:p1', role: '*', cleared: false, folders: [{ folderId: A, label: '제안서' }] },
    { proc_key: 'said:p2', role: '연구소', cleared: true, folders: [{ folderId: C }] },
    { proc_key: '*', role: '구축 PM', cleared: false, folders: [{ folderId: B }, { folderId: B }] },
    { proc_key: 'said:p3', role: 'CS', cleared: false, folders: null },
  ]
  const m = LU.laneUsesOf(rows, [A, B, C])
  assert.deepEqual(m.get(A), [{ proc: 'said:p1', role: '*' }, { proc: 'said:p1', role: '영업' }], '프로세스 전체가 먼저')
  assert.deepEqual(m.get(B), [{ proc: '*', role: '구축 PM' }, { proc: 'said:p1', role: '영업' }], '같은 레인에 두 번 적혀도 한 번 · 프로세스 순')
  assert.deepEqual(m.get(C), [], '비운 레인은 읽지 않음')
  assert.equal(LU.laneUsesOf(rows, [A]).has(B), false, '묻지 않은 폴더는 없음')
  const many = Array.from({ length: 20 }, (_, i) => ({ proc_key: `p${i}`, role: 'r', cleared: false, folders: [{ folderId: A }] }))
  assert.equal(LU.laneUsesOf(many, [A]).get(A).length, LU.MAX_SHOWN, '너무 많으면 앞의 몇 개만')
})

test('TM-U-02 templateBadge: 업무 키트면 「업무 키트」, 레인이 읽기만 하면 「레인 키트」, 둘 다 아니면 없음 (change knowledge-types — 「템플릿」은 「업무 키트」)', () => {
  const lanes = [{ proc: 'said:p1', role: '영업' }, { proc: 'said:p1', role: '*' }]
  assert.equal(templateBadge({ kind: 'managed', settings: {} }), null)
  assert.equal(templateBadge({ kind: 'managed', settings: { template: { at: 'x' } } }).kind, 'template')
  assert.match(templateBadge({ kind: 'managed', settings: { template: { at: 'x' } }, lanes }).title, /레인도 업무 키트로 읽어요 — 영업 · 프로세스 전체/)
  const lane = templateBadge({ kind: 'managed', settings: {}, lanes })
  assert.deepEqual([lane.kind, lane.text], ['lane', '레인 키트'])
  assert.match(lane.title, /아직 업무 키트로 바꾸기 전/)
  assert.equal(templateBadge({ kind: 'linked', settings: {}, lanes }), null, '연결형은 레인 키트도 아님')
  assert.equal(isTemplate({ kind: 'linked', settings: { template: {} } }), false)
  assert.equal(laneNames([{ proc: 'p', name: '패치 대응', role: '*' }, { proc: 'p', name: '패치 대응', role: 'CS 엔지니어' }, { proc: 'q', name: '설계 검토', role: '연구' }]), '「패치 대응」 프로세스 전체 · CS 엔지니어 / 「설계 검토」 연구')
  assert.equal(laneNames(Array.from({ length: 6 }, (_, i) => ({ role: `역할${i}` }))), '역할0 · 역할1 · 역할2 · 역할3 외 2')
})

// ---------- with the database ----------
const { q, pool } = await import('../lib/supa.js')
const db = await q('select 1 from pro_lane_agents limit 1').then(() => true).catch(() => false)
const S = await import('../lib/folders/service.js')
const G = await import('../lib/folders/git.js')
const TPL = await import('../lib/folders/templates.js')
const TR = await import('../lib/folders/trash.js')
const LN = await import('../lib/ontology/lanes.js')
const { reindex } = await import('../lib/folders/indexer.js')
const { gcFolder } = await import('../lib/folders/gc.js')
// (the map's roles: no graph here — the lane routes ask the map only for the view they give back)
LN.deps.rolesOf = async (procKey) => ({ name: procKey, roles: ['영업', '연구소', '구축 PM'], tasks: [], adopted: false })

const enc = (s) => Buffer.from(s)
const hex = () => crypto.randomBytes(2).toString('hex')
const person = (name, email) => ({ id: crypto.randomUUID(), name, email })
const owner = person('정하윤', 'tm-owner@example.test')     // makes the folders (as the 12-01 script did, with the owner's own sign-in)
const editor = person('서하린', 'tm-editor@example.test')
const hadTenant = db && (await q('select 1 from tenants where id=$1', [TENANT]).catch(() => [])).length > 0
if (db && !hadTenant) await q('insert into tenants (id) values ($1) on conflict (id) do nothing', [TENANT]).catch((e) => console.warn('tenant row', e.message))
after(async () => {
  if (db) {
    for (const t of ['pro_lane_agents', 'pro_policy_decisions', 'pro_folder_ref_events', 'pro_folder_refs', 'pro_folders']) {
      await q(`delete from ${t} where tenant_id = any($1)`, [[TENANT, OTHER]]).catch((e) => console.warn('cleanup', t, e.message))
    }
    if (!hadTenant) await q('delete from tenants where id=$1', [TENANT]).catch(() => {})
  }
  await pool.end()
  await fs.rm(ROOT, { recursive: true, force: true })
})
const reread = (f) => S.folderById(f.id)
async function folderWith(name, files = {}) {
  const f = await S.createFolder(owner, { name: `${name} ${hex()}`, description: name })
  await S.setMember(f, owner, { type: 'user', id: editor.id, role: 'editor' })
  for (const [p, body] of Object.entries(files)) await S.upload(f, owner, p, enc(body))
  return reread(f)
}
const rowOf = async (who, f) => (await S.listFolders(who)).find((x) => x.id === f.id)

test('TM-I-01 지정한 「템플릿」 표시는 이름 · 설명 · 본문 색인 · 색인 · 정리 · 변형 반영 · 휴지통 · 되살리기 · 레인에 붙이기를 거쳐도 그대로', { skip: !db && 'no database' }, async () => {
  let f = await folderWith('제안서 템플릿', { 'TEMPLATE.md': '---\ndescription: 제안서를 쓸 때 시작해요\n---\n', '양식/표지.md': '# 표지\n' })
  await TPL.setTemplate(f, owner, true)
  f = await reread(f)
  const mark = f.settings.template
  assert.ok(mark?.at && mark.by === String(owner.id), JSON.stringify(f.settings))
  const keeps = async (step) => {
    const now = await reread(f)
    assert.deepEqual(now.settings?.template, mark, `${step}: ${JSON.stringify(now.settings)}`)
    assert.equal(TPL.isTemplate(now), true, step)
    return now
  }
  // the folder screen's PATCH — name · description, then 「본문까지 색인」 (only what was asked, on the row as it is now)
  await S.patchFolder(f, { name: `제안서 템플릿(개정) ${hex()}`, description: '제안 양식 · 스킬' })
  f = await keeps('이름 · 설명')
  await S.patchFolder(f, { set: { fulltext: true } })
  f = await keeps('본문 색인 켜기')
  await reindex(f, { cards: false })
  f = await keeps('다시 색인')
  // git 정리 (its own key in settings: gc)
  await gcFolder(f, { force: true })
  f = await keeps('git 정리')
  assert.ok(f.settings.gc, 'gc 기록도 남음')
  // a variation with one commit, merged (일괄 반영 — merge.js)
  const M = await import('../lib/folders/merge.js')
  const v = await S.createVariation(f, { title: '표지 고침', holder: { type: 'user', id: editor.id, name: editor.name }, createdBy: editor.id })
  const wt = path.join(ROOT, `wt-${hex()}`)
  await G.git(f.repo_path, ['worktree', 'add', '-q', wt, v.branch])
  await fs.writeFile(path.join(wt, '양식/표지.md'), '# 표지\n\n회사 이름 · 날짜\n')
  await G.git(wt, [...G.who(editor.name, editor.email), 'commit', '-qam', '표지에 날짜'])
  await G.git(f.repo_path, ['worktree', 'remove', '--force', wt])
  await q(`update pro_folder_variations set status='ready', head_commit=$2 where id=$1`, [v.id, await G.head(f.repo_path, `refs/heads/${v.branch}`)])
  const merged = await M.start(f, owner, [v.id], 'stop', { role: 'owner' })
  assert.ok(merged, 'merge ran')
  assert.match(await G.git(f.repo_path, ['show', 'main:양식/표지.md']), /날짜/, '반영됨')
  f = await keeps('변형 반영')
  // 휴지통 → 되살리기 (the 「되살리기」 the screenshot shows on one folder)
  await TR.trashFolder(f, owner, 'owner')
  // (a folder in the trash is in no lookup of the screens — read its row)
  const [gone] = await q('select settings from pro_folders where id=$1', [f.id])
  assert.ok(gone.settings.trash && gone.settings.template, '휴지통에서도 표시 그대로')
  await TR.restoreFolder(f.id, owner)
  f = await keeps('되살리기')
  assert.equal(f.settings.trash, undefined)
  // a lane takes it as its 템플릿 폴더 (that writes the lane's row, never the folder's)
  await LN.setLane(owner, `said:${hex()}`, { role: '영업', mode: 'draft', agents: ['onto'], folders: [{ folderId: f.id }] })
  f = await keeps('레인에 붙이기')
  // only its owner's 「지정 풀기」 takes it away
  await TPL.setTemplate(f, owner, false)
  assert.equal((await reread(f)).settings.template, undefined)
})

test('TM-I-02 12-01 의 길: 만들고 레인에 템플릿 폴더로 붙이면 표시는 없다 → 목록 「레인 템플릿」 → 소유자가 지정하면 「템플릿」', { skip: !db && 'no database' }, async () => {
  const PROC = `said:${hex()}`
  // the script: POST /folders (createFolder) and its files, then PUT /ontology/processes/:proc/lanes with the folder — no PATCH template
  const lab = await folderWith('연구소 설계 리뷰', { 'README.md': '# 연구소 설계 리뷰\n', 'requirement-review/templates/v11-decision.md': '# V11 반영 판단서\n' })
  const plain = await folderWith('회의록 모음', { 'README.md': '# 회의록\n' })
  await LN.setLane(owner, PROC, { role: '연구소', mode: 'draft', agents: ['local:claude-code', 'onto'], folders: [{ folderId: lab.id, label: '연구소 설계 리뷰' }] })
  await LN.setLane(owner, PROC, { role: '구축 PM', mode: 'draft', agents: ['onto'], folders: [{ folderId: lab.id }] })
  // the cause: the folder itself was never marked
  assert.equal((await reread(lab)).settings?.template, undefined, '레인에 붙여도 폴더는 템플릿으로 지정되지 않는다')
  // the list now says which lanes read it
  const row = await rowOf(owner, lab)
  assert.deepEqual(row.lanes.map((l) => [l.proc, l.role]).sort(), [[PROC, '구축 PM'], [PROC, '연구소']])
  assert.equal(templateBadge(row).kind, 'lane')
  assert.equal(templateBadge(await rowOf(owner, plain)), null, '레인이 읽지 않는 폴더는 표시 없음')
  // the editor (a member, not the owner) sees the same badge
  assert.equal(templateBadge(await rowOf(editor, lab)).kind, 'lane')
  // the owner marks it: 「템플릿」, the lanes still listed in its title
  await TPL.setTemplate(await reread(lab), owner, true)
  const marked = await rowOf(owner, lab)
  assert.equal(templateBadge(marked).kind, 'template')
  assert.match(templateBadge(marked).title, /연구소/)
})

test('TM-I-03 목록의 레인은 지금 설정만 — 빼거나 비우면 사라지고, 회사 기본 · 프로세스 전체도 나오고, 다른 회사의 레인은 안 나온다', { skip: !db && 'no database' }, async () => {
  const PROC = `said:${hex()}`
  const f = await folderWith('구축 · 유지보수 엔지니어링', { 'README.md': '# 엔지니어링\n' })
  await LN.setLane(owner, PROC, { role: '영업', mode: 'draft', agents: ['onto'], folders: [{ folderId: f.id }] })
  assert.deepEqual((await rowOf(owner, f)).lanes.map((l) => l.role), ['영업'])
  // taken off the lane (a later save without it): gone
  await LN.setLane(owner, PROC, { role: '영업', mode: 'draft', agents: ['onto'], folders: [] })
  assert.deepEqual((await rowOf(owner, f)).lanes, [])
  // the process as a whole and the company's default for a role
  await LN.setLane(owner, PROC, { role: '*', scope: 'process', folders: [{ folderId: f.id }] })
  await LN.setLane(owner, PROC, { role: 'CS 엔지니어', scope: 'company', mode: 'draft', agents: ['onto'], folders: [{ folderId: f.id }] })
  assert.deepEqual((await rowOf(owner, f)).lanes.map((l) => [l.proc, l.role]).sort(), [['*', 'CS 엔지니어'], [PROC, '*']])
  // cleared: gone
  await LN.setLane(owner, PROC, { role: '*', scope: 'process', clear: true })
  await LN.setLane(owner, '*', { role: 'CS 엔지니어', scope: 'company', clear: true })
  assert.deepEqual((await rowOf(owner, f)).lanes, [])
  // another company's lane naming the same id is not this company's
  await q(`insert into pro_lane_agents (tenant_id, proc_key, role, mode, agents, folders) values ($1,$2,'영업','draft','[]',$3)`, [OTHER, PROC, JSON.stringify([{ folderId: f.id, label: 'x' }])])
  assert.deepEqual((await rowOf(owner, f)).lanes, [])
  // the processes' names: without the map (no ontology here) the roles alone, quickly
  const t0 = Date.now()
  const named = await LU.withProcessNames([{ proc: PROC, role: '영업' }, { proc: PROC, role: '*' }])
  assert.deepEqual(named.map((x) => x.name), ['', ''])
  assert.ok(Date.now() - t0 < 2000)
})
