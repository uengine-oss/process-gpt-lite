// 프로젝트 계획의 도구는 사람이 말한 사이트 · 읽기만 하던 작업을 사람의 말로 이어 가면 다시 정한다 · 동작 판정의 둘째 시도 · 카드의 이름
// (2026-12-03 사용자 「노트북엘엠에서 구글 드라이브 문서 파일을 선택할때 미리보기를 쓸데없이 누르는것을 사용자한테 동의 받은 후 나중에
//  선택하고 있다. 가드레일에 걸려서 그런가?」 → 「승인된 프로젝트 계획에 노트북엘엠 사이트가 이미 있으므로 이것은 사용자가 언급한 사이트와
//  같지」 — 운영: 프로젝트 「링크 슬라이드 팟캐스트」에서 「다시해봐」가 읽기만 하던 작업을 사이트 없이 이어 받았고, 드라이브 파일 행을 누르는
//  동작의 판정이 두 번 다 오지 않아 「… 미리보기」을(를) 누를까요? 카드로 12분을 기다렸다)
//   PS-U-01 계획의 브라우저 스킬 → 그 스킬의 호스트(로그인 화면 호스트는 빼고 따로), 모르는 이름은 버림, 계획이 없거나 읽지 못하면 없음
//   PS-U-02 계획은 그 사람의 프로젝트 방의 것만(실제 행) — 다른 사람의 방 · 프로젝트가 아닌 방은 없음
//   PS-U-03 사이트를 말하지 않은 말 + 계획의 NotebookLM: NotebookLM 작업은 내 계정으로, 계획의 사이트에 머문다(「프로젝트 계획」) — 계획에
//           없는 Gemini 작업은 읽기만 · 말이 가리킨 사이트(YouTube)는 계획의 사이트와 함께, 머물지 않는다
//   PS-U-04 판단이 오지 않아도 계획의 작업은 카드 없이 · 계획에 없는 작업은 한 번 더 부르게 하고 그다음 시작 전 카드
//   PS-U-05 이어 가기(carrySites): 처음 말 + 지금 말로 다시 읽기 · 계획만 · 계획에 없는 작업 · 판단이 오지 않으면 카드 · 가드레일 차단 · 묻기 ·
//           말도 계획도 없으면 읽기만 · 다른 사람의 문서가 열리는 호스트
//   PS-U-06 카드의 이름은 누를 것의 첫 줄(파일 행 안의 「미리보기」가 아니다)
//   PS-U-07 동작 판정이 오지 않으면 다른 모델에 한 번(기본: 앞단 모델 → 빠른 모델, 2026-12-04 · 예전 방식: 빠른 모델 → 앞단 모델) — 그 답대로 · 앞단 모델이 빠른 모델과 같으면 모델을 따로 주지 않는다
//   PS-U-08 판정기(lib/judge.js): 모델을 주면 판정 서버를 거치지 않고 그 모델에
//   PS-U-09 방 규칙이 있는 방에서 이어 가기: 규칙의 말은 규칙으로 읽고(그 사람의 말로 섞지 않음), 규칙이 다른 사이트를 가리키는 작업은 다시
//           읽기만, 규칙의 작업은 규칙의 사이트에 머문다(독립 검토 — 처음 판은 규칙의 말을 사람의 말로 읽어 머물게 하지 않았다)
//   PS-U-10 카드의 처음 말: 카드에 남은 말(아무도 시키지 않은 작업은 빈 목록) · 예전 카드는 그 사람이 있었던 작업만 기록에서 찾는다
//   PS-U-11 계획을 적을 때 「사람:」 줄은 그 사람이 친 말만 — 루틴이 적은 말 · 넘겨받은 말은 맥락
// 데이터베이스가 없으면 DB 시험은 건너뜀. 시험 사용자는 무작위 id(로그인 계정 아님), 끝나면 지움. 이름은 지어낸 것(한서윤 · 도하람).
import test, { after } from 'node:test'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

const skillsDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ps-skills-'))
const skill = (name, label, hosts, more = '') => {
  fs.mkdirSync(path.join(skillsDir, name))
  fs.writeFileSync(path.join(skillsDir, name, 'SKILL.md'), `---\nname: ${name}\ndescription: 시험용 ${label}.\nmetadata:\n  runs_in: browser\n  label: ${label}\n  start_url: https://${hosts[0]}/\n  hosts: ${hosts.join(', ')}\n${more}---\n본문.\n`)
}
skill('notebooklm', 'NotebookLM', ['notebooklm.google.com', 'notebook.google.com'], '  sign_in: accounts.google.com\n')
skill('gemini', 'Gemini', ['gemini.google.com'], '  sign_in: accounts.google.com\n')
skill('youtube-studio', 'YouTube', ['studio.youtube.com', 'youtube.com'], '  sign_in: accounts.google.com\n')
skill('google-drive', 'Google 드라이브', ['drive.google.com', 'docs.google.com'], '  shared_content: docs.google.com\n  sign_in: accounts.google.com\n')
skill('google-sign-in', 'Google 로그인', ['accounts.google.com'])
process.env.PRO_BROWSER_SKILLS_DIR = skillsDir
process.env.SERVICE_ROLE_KEY ||= 'test-service-key'
process.env.ANON_KEY ||= 'test-anon-key'
process.env.PRO_BROWSER_HANDBACK = '0'

const { q, pool } = await import('../lib/supa.js')
const turns = await import('../lib/turns.js')
await import('../lib/agent.js')
const AB = await import('../lib/agentBrowser.js')
const BR = await import('../lib/browser.js')
const PN = await import('../lib/projectNote.js')
const J = await import('../lib/runJournal.js')
const { config } = await import('../config.js')
const { _resetBrowserSkills } = await import('../lib/browserSkills.js')
_resetBrowserSkills()

const up = await q('select 1').then(() => true, () => false)
const journal = up ? await q(`select to_regclass('pro_run_journal') is not null as ok`).then(([r]) => !!r?.ok, () => false) : false
const SEOYUN = crypto.randomUUID(), HARAM = crypto.randomUUID() // 한서윤 (the room's owner), 도하람 (someone else)
const NB = ['notebooklm.google.com', 'notebook.google.com']
const live = []
after(async () => {
  for (const t of live) t.finish()
  fs.rmSync(skillsDir, { recursive: true, force: true })
  if (up) {
    await q('delete from pro_messages where thread_id in (select id from pro_threads where user_id = any($1))', [[SEOYUN, HARAM]])
    await q('delete from pro_threads where user_id = any($1)', [[SEOYUN, HARAM]])
    if (journal) { await J.flush?.().catch(() => {}); await q('delete from pro_run_journal where user_id = any($1)', [[SEOYUN, HARAM]]).catch(() => {}) }
  }
  await pool.end()
})

test('PS-U-01 계획의 브라우저 스킬 → 그 스킬의 호스트 — 로그인 화면 스킬의 호스트는 사이트가 아니라 로그인 호스트로, 모르는 이름은 버린다', async () => {
  const p = await AB.planSitesOf('u', 't', { planOf: async () => ['notebooklm', 'google-sign-in', 'no-such-skill'] })
  assert.deepEqual(p.names, ['notebooklm', 'google-sign-in'])
  assert.deepEqual(p.sites, NB, '계획이 Google 로그인 스킬을 함께 적어도 accounts.google.com 은 일하는 사이트가 아니다')
  assert.deepEqual(p.signIns, ['accounts.google.com'])
  assert.deepEqual(await AB.planSitesOf('u', 't', { planOf: async () => [] }), { names: [], skills: [], sites: [], signIns: [] })
  // (읽지 못한 계획은 없는 것 — 작업은 예전처럼)
  assert.deepEqual((await AB.planSitesOf('u', 't', { planOf: async () => { throw new Error('db down') } })).sites, [])
  // (방이 없으면 묻지도 않는다)
  let asked = 0
  assert.deepEqual((await AB.planSitesOf('u', null, { planOf: async () => { asked++; return ['gemini'] } })).sites, [])
  assert.equal(asked, 0)
})

// ---------- the database ----------
async function room(userId, kind = 'project') {
  if (kind === 'project') {
    const p = await (await import('../lib/projectStore.js')).createProject({ userId, title: '링크 슬라이드 팟캐스트' })
    await q('update pro_threads set conversation_id=$2 where id=$1', [p.id, `conv-ps-${crypto.randomUUID()}`])
    return p.id
  }
  const [t] = await q(`insert into pro_threads(user_id,kind,title,conversation_id) values ($1,$2,'링크 슬라이드 팟캐스트',$3) returning id`, [userId, kind, `conv-ps-${crypto.randomUUID()}`])
  return t.id
}
function liveTurn(userId, threadId, conv, said) {
  const t = turns.enqueue({ userId, threadId, conv })
  Object.assign(t, { agent: true, fromUser: true, started: true, said })
  live.push(t)
  return t
}
const runs = []
const run = (args) => { const id = crypto.randomUUID(); runs.push(args); args.onCard(id); return Promise.resolve({ state: 'done', summary: '', notes: [], taskId: id }) }
const journalOf = async (rec) => (journal ? (await J.read({ userId: rec.userId, taskId: rec.id })).find((r) => r.kind === 'browser_task')?.data || null : null)
const reads = (sites) => async () => sites
const plans = (names) => async () => names

test('PS-U-02 계획은 그 사람의 프로젝트 방의 것만 — 도구 가운데 브라우저 스킬, 다른 사람의 방 · 프로젝트가 아닌 방은 없음', { skip: !up }, async () => {
  const tid = await room(SEOYUN)
  await PN.saveNote(SEOYUN, tid, { intent: '링크로 팟캐스트를 만드는 방', tools: [{ name: 'NotebookLM', kind: 'browser_skill', ref: 'notebooklm', how: '소스로 넣고 오디오를 만든다' },
    { name: '사내 메신저', kind: 'service', ref: '' }] }, { editedBy: 'assistant' })
  assert.deepEqual(await AB.planSkillsOf(SEOYUN, tid), ['notebooklm'])
  assert.deepEqual((await AB.planSitesOf(SEOYUN, tid)).sites, NB)
  assert.deepEqual(await AB.planSkillsOf(HARAM, tid), [], '다른 사람의 방')
  const plain = await room(SEOYUN, 'chat')
  await q(`insert into pro_messages(thread_id, role, kind, content) values ($1,'system','note',$2)`, [plain, JSON.stringify({ projectNote: { v: 1, tools: [{ name: 'Gemini', kind: 'browser_skill', ref: 'gemini' }] } })])
  assert.deepEqual(await AB.planSkillsOf(SEOYUN, plain), [], '프로젝트가 아닌 방')
})

test('PS-U-03 사이트를 말하지 않은 말 + 계획의 NotebookLM: 그 작업은 내 계정으로 계획의 사이트에서, 계획에 없는 작업은 읽기만 · 말이 가리킨 사이트는 계획과 함께', { skip: !up }, async () => {
  const tid = await room(SEOYUN)
  const conv = `conv-ps3-${crypto.randomUUID()}`
  await q('update pro_threads set conversation_id=$2 where id=$1', [tid, `${conv}-own`])
  liveTurn(SEOYUN, tid, conv, '다시 만들어 줘')
  const user = { id: SEOYUN, email: '', name: '한서윤' }
  // NotebookLM 작업: 계획이 준 사이트 — 내 브라우저 · 내 로그인, 계획의 사이트와 로그인 호스트에 머문다
  const rec = await AB.startTask({ user, conv, goal: '노트북에서 오디오를 다시 만든다', skill: 'notebooklm' }, { run, sitesOf: reads([]), planOf: plans(['notebooklm', 'google-sign-in']) })
  const a = runs.at(-1)
  assert.deepEqual({ attended: rec.attended, own: a.own, unattended: a.unattended, sites: a.sites, confined: a.confined, by: a.confinedBy, said: a.said, plan: rec.plan },
    { attended: true, own: true, unattended: false, sites: NB, confined: [...NB, 'accounts.google.com'], by: 'plan', said: ['다시 만들어 줘'], plan: ['notebooklm', 'google-sign-in'] })
  assert.doesNotMatch(a.goal, /읽기만 하세요/)
  assert.deepEqual(a.saidOwn, ['다시 만들어 줘'], '카드에 남는 것은 그 사람의 말')
  const d = await journalOf(rec)
  if (journal) assert.deepEqual({ plan: d?.plan_sites, from: d?.sites_from }, { plan: 2, from: 'plan' })
  AB._tasks.delete(rec.id)
  // 계획에 없는 Gemini 작업(판단은 왔다): 읽기만 — 이유는 「프로젝트 계획」
  const r2 = await AB.startTask({ user, conv, goal: '제미나이에서 조사를 찾는다', skill: 'gemini' }, { run, sitesOf: reads([]), planOf: plans(['notebooklm']) })
  assert.deepEqual({ attended: r2.attended, why: r2.readOnlyWhy, unattended: runs.at(-1).unattended },
    { attended: false, why: "the project's plan names other sites than this task's, and the person's words name none", unattended: true })
  assert.match(AB.resultShape({ ...r2, result: { state: 'done' } }).note, /room's rule or the project's plan/)
  AB._tasks.delete(r2.id)
  // 말이 YouTube 를 가리키면: 그 사이트와 계획의 사이트 모두 — 머물지 않는다(말이 사이트를 준 턴)
  const r3 = await AB.startTask({ user, conv, goal: '영상을 올린다', skill: 'youtube-studio' }, { run, sitesOf: reads(['studio.youtube.com', 'youtube.com']), planOf: plans(['notebooklm']) })
  assert.deepEqual({ attended: r3.attended, sites: runs.at(-1).sites, confined: runs.at(-1).confined ?? null, by: runs.at(-1).confinedBy ?? null },
    { attended: true, sites: ['studio.youtube.com', 'youtube.com', ...NB], confined: null, by: null })
  AB._tasks.delete(r3.id)
  // 계획이 없는 방은 예전 그대로(말이 사이트를 말하지 않으면 읽기만)
  const r4 = await AB.startTask({ user, conv, goal: '노트북에서 오디오를 다시 만든다', skill: 'notebooklm' }, { run, sitesOf: reads([]), planOf: plans([]) })
  assert.deepEqual({ attended: r4.attended, why: r4.readOnlyWhy }, { attended: false, why: "the person's words name no site" })
  AB._tasks.delete(r4.id)
})

test('PS-U-04 판단이 오지 않아도 계획의 작업은 카드 없이 · 계획에 없는 작업은 한 번 더 부르게 하고 그다음 시작 전 카드(계획이 그 작업을 읽기만으로 두지 않는다)', { skip: !up }, async () => {
  const tid = await room(SEOYUN)
  const conv = `conv-ps4-${crypto.randomUUID()}`
  await q('update pro_threads set conversation_id=$2 where id=$1', [tid, `${conv}-own`])
  const user = { id: SEOYUN, email: '', name: '한서윤' }
  const unread = async (said, o) => { o.failed('timeout'); o.unread(); return [] }
  liveTurn(SEOYUN, tid, conv, '재미나이 구글 닷컴에 들어가면 내가 조사한 내용이 있어. 그걸 노트북 LLM 에 넣어 팟캐스트를 만들어 줘')
  const rec = await AB.startTask({ user, conv, goal: '노트북에서 팟캐스트를 만든다', skill: 'notebooklm' }, { run, sitesOf: unread, planOf: plans(['notebooklm']) })
  assert.deepEqual({ attended: rec.attended, askFirst: runs.at(-1).askFirst, by: runs.at(-1).confinedBy }, { attended: true, askFirst: undefined, by: 'plan' })
  AB._tasks.delete(rec.id)
  // Gemini: the first time in the turn nothing starts (call again) — then the card that asks first, on Gemini's hosts
  await assert.rejects(AB.startTask({ user, conv, goal: '제미나이에서 조사를 찾는다', skill: 'gemini' }, { run, sitesOf: unread, planOf: plans(['notebooklm']) }), (e) => e.status === 503 && e.retry === true)
  const r2 = await AB.startTask({ user, conv, goal: '제미나이에서 조사를 찾는다', skill: 'gemini' }, { run, sitesOf: unread, planOf: plans(['notebooklm']), guardOf: async () => 'auto' })
  const a = runs.at(-1)
  assert.deepEqual({ attended: r2.attended, sites: a.sites, confined: a.confined, by: a.confinedBy }, { attended: true, sites: ['gemini.google.com'], confined: ['gemini.google.com', 'accounts.google.com'], by: 'approval' })
  assert.match(a.askFirst, /^어느 사이트에서 일할지 말씀을 읽는 판단이 이번에 오지 않았어요\. 에이전트가 시작한 이 작업이 내 계정\(로그인한 브라우저\)으로 gemini\.google\.com 에서 일해도 될까요\?/)
  AB._tasks.delete(r2.id)
})

test('PS-U-05 이어 가기: 읽기만 하던 작업을 사람의 말로 이어 가면 처음 말 + 지금 말과 계획으로 다시 정한다', async () => {
  const ORIG = '재미나이 구글 닷컴에 들어가면 내가 조사한 내용이 있어. 그걸 노트북 LLM 에 넣어 팟캐스트를 만들어 줘'
  const seen = []
  const sitesOf = (sites, unread = false) => async (said, o) => { seen.push(said); if (unread) { o.unread(); return [] } return sites }
  const guard = (mode) => async () => mode
  const noRule = async () => null
  // (a) 다시 읽으니 두 사이트: 그 둘과 계획 — 내 계정으로, 머물지 않는다
  let c = await AB.carrySites({ userId: 'u', threadId: 't', said: [ORIG], words: ['다시해봐'], skill: 'gemini' },
    { sitesOf: sitesOf(['gemini.google.com', ...NB]), planOf: plans(['notebooklm']), guardOf: guard('auto'), ruleOf: noRule })
  assert.equal(seen.at(-1), `${ORIG}\n다시해봐`, '처음 말과 지금 말을 함께 읽는다')
  assert.deepEqual({ act: c.act, sites: c.sites, said: c.said, own: c.saidOwn, confined: c.confined ?? null, askFirst: c.askFirst ?? null },
    { act: true, sites: ['gemini.google.com', ...NB], said: [`${ORIG}\n다시해봐`], own: [ORIG, '다시해봐'], confined: null, askFirst: null })
  // (b) 말이 사이트를 말하지 않고 계획만: 계획의 작업은 내 계정으로, 계획의 사이트에 머문다
  c = await AB.carrySites({ userId: 'u', threadId: 't', said: ['링크 넣어 줘'], words: ['다시해봐'], skill: 'notebooklm' }, { sitesOf: sitesOf([]), planOf: plans(['notebooklm']), guardOf: guard('auto'), ruleOf: noRule })
  assert.deepEqual({ act: c.act, sites: c.sites, confined: c.confined, by: c.confinedBy }, { act: true, sites: NB, confined: [...NB, 'accounts.google.com'], by: 'plan' })
  // (c) …계획에 없는 작업은 읽기만
  c = await AB.carrySites({ userId: 'u', threadId: 't', said: ['링크 넣어 줘'], words: ['다시해봐'], skill: 'gemini' }, { sitesOf: sitesOf([]), planOf: plans(['notebooklm']), guardOf: guard('auto'), ruleOf: noRule })
  assert.deepEqual({ act: c.act, why: c.readOnlyWhy }, { act: false, why: "the project's plan names other sites than this task's, and the person's words name none" })
  // (d) 판단이 오지 않고 계획에 없는 작업: 시작 전 카드(그 스킬의 사이트, 승인하면 거기에 머문다)
  c = await AB.carrySites({ userId: 'u', threadId: 't', said: [ORIG], words: ['다시해봐'], skill: 'gemini', startUrl: 'https://gemini.google.com/app' }, { sitesOf: sitesOf([], true), planOf: plans(['notebooklm']), guardOf: guard('auto'), ruleOf: noRule })
  assert.deepEqual({ act: c.act, sites: c.sites, confined: c.confined, by: c.confinedBy, unread: c.unread }, { act: true, sites: ['gemini.google.com'], confined: ['gemini.google.com', 'accounts.google.com'], by: 'approval', unread: true })
  assert.match(c.askFirst, /^어느 사이트에서 일할지 말씀을 읽는 판단이 이번에 오지 않았어요/)
  assert.equal(typeof c.onAsked, 'function')
  // (e) 회사 가드레일이 막으면 읽기만 · (f) 묻기면 시작 전에 한 번 묻는다
  c = await AB.carrySites({ userId: 'u', threadId: 't', said: [ORIG], words: ['다시해봐'], skill: 'gemini' }, { sitesOf: sitesOf(['gemini.google.com']), planOf: plans([]), guardOf: guard('deny'), ruleOf: noRule })
  assert.deepEqual({ act: c.act, why: c.readOnlyWhy, noVault: c.noVault }, { act: false, why: "the company's guardrail does not let a task the agent started work as the person (their signed-in browser)", noVault: true })
  c = await AB.carrySites({ userId: 'u', threadId: 't', said: [ORIG], words: ['다시해봐'], skill: 'gemini' }, { sitesOf: sitesOf(['gemini.google.com']), planOf: plans([]), guardOf: guard('ask'), ruleOf: noRule })
  assert.match(c.askFirst, /회사 가드레일이 이런 작업을 시작하기 전에 묻게 해 두었어요/)
  // (g) 말도 계획도 사이트가 없으면: 읽기만, 이유는 그대로
  c = await AB.carrySites({ userId: 'u', threadId: 't', said: ['아무 데서나 찾아 줘'], words: ['다시해봐'] }, { sitesOf: sitesOf([]), planOf: plans([]), guardOf: guard('auto'), ruleOf: noRule })
  assert.deepEqual({ act: c.act, why: c.readOnlyWhy }, { act: false, why: "the person's words name no site" })
  // (h) 다른 사람의 문서가 열리는 호스트(드라이브 스킬의 shared_content): 그곳에는 파일을 카드 없이 올리지 않는다(uploadSites)
  c = await AB.carrySites({ userId: 'u', threadId: 't', said: ['드라이브에 올려 줘'], words: ['다시해봐'], skill: 'google-drive' }, { sitesOf: sitesOf(['drive.google.com', 'docs.google.com']), planOf: plans([]), guardOf: guard('auto'), ruleOf: noRule })
  assert.deepEqual({ upload: c.uploadSites, shared: c.sharedHosts }, { upload: ['drive.google.com'], shared: ['docs.google.com'] })
})

test('PS-U-06 카드의 이름은 누를 것의 첫 줄 — 파일 행 안의 「선택 안함 · 미리보기」가 아니다', async () => {
  assert.equal(BR.controlLabel('데이터브릭스 하우스레이크에서 SQL 로 정보를 꺼내는 방법. 스키마를 선언하는...\n\t\n선택 안함\n\t\n미리보기'), '데이터브릭스 하우스레이크에서 SQL 로 정보를 꺼내는 방법. 스키마를 선언하는...')
  assert.equal(BR.controlLabel('분기 보고서.pdf\n\t\n선택 안함\n\t\n미리보기'), '분기 보고서.pdf …')
  assert.equal(BR.controlLabel('  동영상 업로드  '), '동영상 업로드')
  assert.equal(BR.controlLabel('가'.repeat(100)), `${'가'.repeat(79)}…`)
  assert.equal(BR.controlLabel(''), '')
  // the card itself: the first line, never 「미리보기」
  const cards = []
  const task = { id: 't', byAgent: true, unattended: false, said: ['노트북에 드라이브 문서를 소스로 넣어 줘'], sites: [], stats: {}, notes: [], lastSnap: { title: 'NotebookLM', text: '소스 추가 Google Drive' } }
  const ask = async () => ({ probabilities: { send: 0.8 }, via: 'test' })
  const out = await BR.effectGate(null, task, { kind: 'press', control: '분기 보고서.pdf\n\t\n선택 안함\n\t\n미리보기', host: 'notebooklm.google.com', url: 'https://notebooklm.google.com/notebook/x' },
    { ask, approve: async (x) => { cards.push(x); return 'the user declined: do not do it' }, policy: {} })
  assert.match(out, /^not done/)
  assert.match(cards[0], /notebooklm\.google\.com에서 「분기 보고서\.pdf …」을\(를\) 누를까요\?/)
  assert.doesNotMatch(cards[0], /미리보기/)
})

test('PS-U-07 동작 판정이 오지 않으면 다른 모델에 한 번 — 기본은 앞단 모델이 먼저 · 빠른 모델이 받침(2026-12-04), 예전 방식(PRO_EFFECT_JUDGE_MODEL=fast)은 둘째 시도가 앞단 모델에 · 앞단 모델이 빠른 모델과 같으면 일하는 모델이 판정한다', async () => {
  const saved = process.env.PRO_LLM_FRONT_MODEL
  try {
    process.env.PRO_LLM_FRONT_MODEL = 'front-model-test'
    const asked = []
    const ask = async (x) => { asked.push(x.model || '(judge)'); if (asked.length === 1) throw new Error('judge took over 15000 ms'); return { probabilities: { look: 0.9 }, via: 'llm' } }
    const task = { id: 't', byAgent: true, unattended: false, said: ['노트북에 넣어 줘'], sites: NB, stats: {}, notes: [], lastSnap: { title: 'NotebookLM', text: '' } }
    const cards = []
    assert.equal(await BR.effectGate(null, task, { kind: 'press', control: '파일 행', host: 'notebooklm.google.com', url: 'https://notebooklm.google.com/' }, { ask, approve: async (x) => { cards.push(x); return 'approved: do it now' }, policy: {} }), null)
    assert.deepEqual({ asked, cards: cards.length }, { asked: ['front-model-test', 'front-model-test'], cards: 0 }, '앞단 모델이 먼저, 바로 실패하면 같은 모델에 한 번 더(browser-late-menu-flicker)')
    // (the way before 2026-12-04 — PRO_EFFECT_JUDGE_MODEL=fast: the fast model first, the front model for the second try)
    process.env.PRO_EFFECT_JUDGE_MODEL = 'fast'
    asked.length = 0
    assert.equal(await BR.effectGate(null, { ...task, effectOk: null, stats: {} }, { kind: 'press', control: '셋째 행', host: 'notebooklm.google.com', url: 'https://notebooklm.google.com/' }, { ask, approve: async () => 'approved: do it now', policy: {} }), null)
    assert.deepEqual(asked, ['(judge)', 'front-model-test'])
    delete process.env.PRO_EFFECT_JUDGE_MODEL
    // (the front model is the fast one: the model that does the work judges — never off because two roles have one name; 2026-12-27)
    process.env.PRO_LLM_FRONT_MODEL = config.llm.fastModel
    asked.length = 0
    await BR.effectGate(null, { ...task, effectOk: null, stats: {} }, { kind: 'press', control: '다른 행', host: 'notebooklm.google.com', url: 'https://notebooklm.google.com/' }, { ask, approve: async () => 'approved: do it now', policy: {} })
    assert.deepEqual(asked, [config.llm.model, config.llm.model])
  } finally { delete process.env.PRO_EFFECT_JUDGE_MODEL; if (saved === undefined) delete process.env.PRO_LLM_FRONT_MODEL; else process.env.PRO_LLM_FRONT_MODEL = saved }
})

test('PS-U-08 판정기: 모델을 주면 판정 서버를 거치지 않고 그 모델에 묻는다', async () => {
  const JG = await import('../lib/judge.js')
  // (no LLM key here: a stand-in key — the call never leaves this process, fetch is replaced below)
  const savedKey = config.llm.apiKey
  if (!savedKey) config.llm.apiKey = 'test-key'
  assert.ok(JG.judgeLlm(), 'the LLM path is on (PRO_JUDGE_LLM is not 0 here)')
  const realFetch = globalThis.fetch
  const hits = []
  globalThis.fetch = async (url, init) => {
    hits.push(String(url))
    const body = JSON.parse(init?.body || '{}')
    if (String(url).includes('/judge')) return new Response(JSON.stringify({ probabilities: { a: 1 } }), { status: 200 })
    return new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify({ key: 'b', confidence: 0.9 }) } }], model: body.model }), { status: 200, headers: { 'content-type': 'application/json' } })
  }
  try {
    const r = await JG.judge({ state: 's', question: 'q', options: [{ key: 'a', label: 'A' }, { key: 'b', label: 'B' }], model: 'front-model-test' })
    assert.equal(r.model, 'front-model-test')
    assert.equal(r.via, 'llm')
    assert.ok(!hits.some((u) => u.includes('/judge')), '판정 서버는 묻지 않는다')
  } finally { globalThis.fetch = realFetch; config.llm.apiKey = savedKey }
})

test('PS-U-09 방 규칙이 있는 방에서 이어 가기: 규칙의 말은 규칙으로 읽고, 규칙이 다른 사이트를 가리키는 작업은 다시 읽기만, 규칙의 작업은 규칙의 사이트에 머문다', async () => {
  const LINK = 'https://docs.google.com/document/d/abc123/edit'
  const RULE = { id: 'r1', said: '앞으로 이 방에 올리는 링크는 NotebookLM 으로 슬라이드 만들어 줘', skill: 'notebooklm', by: 'u' }
  const seen = []
  // (the reading as namedSites gives it: the rule is this message's, its skill named — told apart from this message's own sites)
  const reading = async (said, o) => { seen.push({ said, rule: o.rule }); o.applies?.([], ['drive.google.com', 'docs.google.com']); return ['drive.google.com', 'docs.google.com'] }
  const opts = { sitesOf: reading, planOf: plans([]), guardOf: async () => 'auto', ruleOf: async () => RULE }
  // a Drive task (the link's own service — not the person's site: the rule is this message's and the link is its object)
  let c = await AB.carrySites({ userId: 'u', threadId: 't', said: [LINK], words: ['다시해봐'], skill: 'google-drive' }, opts)
  assert.equal(seen[0].said, `${LINK}\n다시해봐`, '그 사람의 말에 규칙의 말이 섞이지 않는다')
  assert.equal(seen[0].rule.said, RULE.said, '규칙의 말은 규칙으로')
  assert.deepEqual({ act: c.act, why: c.readOnlyWhy }, { act: false, why: "the room's rule names another site than this task's" })
  // the rule's own task: as the person, confined to the rule's sites and the sign-in host
  c = await AB.carrySites({ userId: 'u', threadId: 't', said: [LINK], words: ['다시해봐'], skill: 'notebooklm' }, opts)
  assert.deepEqual({ act: c.act, sites: c.sites, confined: c.confined, by: c.confinedBy ?? '' }, { act: true, sites: NB, confined: [...NB, 'accounts.google.com'], by: '' })
  assert.deepEqual(c.said, [`${LINK}\n다시해봐`, RULE.said], '작업이 따르는 말에는 규칙의 말도(시작할 때처럼)')
  assert.deepEqual(c.saidOwn, [LINK, '다시해봐'], '카드에는 그 사람의 말만')
  // a rule set by someone else does not count
  c = await AB.carrySites({ userId: 'u', threadId: 't', said: [LINK], words: ['다시해봐'], skill: 'notebooklm' }, { ...opts, ruleOf: async () => ({ ...RULE, by: 'other' }) })
  assert.equal(seen.at(-1).rule, undefined)
})

test('PS-U-10 카드의 처음 말 — 카드에 남은 말, 아무도 시키지 않은 작업은 빈 목록, 예전 카드는 그 사람이 있었던 작업만 기록에서', { skip: !up }, async () => {
  const tid = await room(SEOYUN)
  const typed = async (text, more = {}) => (await q(`insert into pro_messages(thread_id, role, kind, content) values ($1,'user','text',$2) returning id`, [tid, JSON.stringify({ text, typed: true, ...more })]))[0].id
  const card = async (content) => (await q(`insert into pro_messages(thread_id, role, kind, content) values ($1,'agent','task',$2) returning id, thread_id, content`, [tid, JSON.stringify({ title: '카드', goal: '카드', state: 'done', byAgent: true, sites: [], ...content })]))[0]
  await typed('노트북LM 에 이 PDF 넣어서 슬라이드 만들어 줘')
  // a new card nobody's words started (a composed turn, a routine): [] — never the person's last message
  assert.deepEqual(await BR.cardWords(SEOYUN, await card({ readOnly: true, readOnlyWhy: 'composed', said: [] })), [])
  // an older card (no words kept) a composed turn started: none either
  assert.deepEqual(await BR.cardWords(SEOYUN, await card({ readOnly: true, readOnlyWhy: 'composed' })), [])
  // an older card the person was there for: their typed message just before it
  assert.deepEqual(await BR.cardWords(SEOYUN, await card({ readOnly: true, readOnlyWhy: "no reading of the person's words came (asked twice)" })), ['노트북LM 에 이 PDF 넣어서 슬라이드 만들어 줘'])
  // kept on the card: those words
  assert.deepEqual(await BR.cardWords(SEOYUN, await card({ said: ['카드에 남은 말'] })), ['카드에 남은 말'])
})

test('PS-U-11 계획을 적을 때 「사람:」 줄은 그 사람의 말만 — Lite 가 지은 말 · 루틴이 적은 말 · 넘겨받은 말은 맥락', () => {
  const row = (content) => ({ role: 'user', kind: 'text', content: { text: 'x', ...content } })
  assert.equal(PN.ownLine(row({ typed: true })), true)
  assert.equal(PN.ownLine(row({})), true, '표시가 생기기 전의 그 사람의 말')
  for (const more of [{ composed: true }, { fromHabit: true }, { handback: true }]) assert.equal(PN.ownLine(row(more)), false, JSON.stringify(more))
  assert.equal(PN.ownLine({ role: 'agent', content: { text: 'x' } }), false)
})

