// 습관 · 방식 항목의 why · how_to_apply · modified (change person-habits-across-projects, 승인 A-1220-03 「추천선택」 — 안 A).
// 칸은 모델이 쓴 문장이 아니다: 그 사람이 한 말 그대로(「…」, 그 사람의 줄에 실제로 있는 글만) 아니면 정해진 사건 이름.
//   HW-U-01 lib/habitWhy.js — 인용 · 사건 이름 · 모델이 준 인용은 그 사람의 줄에 있을 때만
//   HW-U-02 계획의 도구 — 모델의 답: 인용(said · when)만 받고(검증), 모델이 쓴 why 는 버리고, 도구가 그대로면 이전 칸 · modified 를 이어받는다
//   HW-U-03 내 방식 — 원칙 도구의 why · when · modified 가 방식과 습관으로 오고, 끝낸 작업만으로 생긴 방식은 사건 이름, 자료 블록에 짧게
//   HW-U-04 (DB) draftNote 한 바퀴 — 사람의 줄에 없는 인용은 버려지고, 있는 인용은 도구에 붙는다 · 시트 저장 뒤에도 남는다
//   HW-U-05 (DB) 그 사람의 습관 · 프로젝트 습관 — 사건 이름과 사람의 말을 담고 목록에 돌려준다
//   cd server && node --test test/habitWhy.test.js
import test, { after } from 'node:test'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'

const HW = await import('../lib/habitWhy.js')
const N = await import('../lib/projectNote.js')
const PW = await import('../lib/personWays.js')
const OH = await import('../lib/browserHabitsOwn.js')
const { q, pool } = await import('../lib/supa.js')
const { config } = await import('../config.js')
const db = await q('select browser_allows from pro_profile limit 1').then(() => true).catch(() => false)
const live = { skip: !db && '로컬 Supabase 가 없다' }
const T = config.tenantId
const made = { threads: [], users: [] }
after(async () => {
  for (const id of made.threads) await q('delete from pro_threads where id=$1', [id]).catch(() => {})
  if (made.users.length) {
    await q('delete from pro_profile where user_id = any($1)', [made.users]).catch(() => {})
    await q('delete from users where id = any($1)', [made.users]).catch(() => {})
  }
  await pool.end()
})

test('HW-U-01 인용 · 사건 이름 · 모델이 준 인용은 그 사람의 줄에 있을 때만', () => {
  assert.equal(HW.quote('  노트북 lm 로   파케스트를 만들어 줘 '), '「노트북 lm 로 파케스트를 만들어 줘」')
  assert.equal(HW.quote('「이미 싼 글」'), '「이미 싼 글」', '겹쳐 싸지 않는다')
  assert.equal(HW.quote(''), '')
  assert.ok(HW.quote('가'.repeat(500)).length <= HW.WHY_MAX)
  assert.equal(HW.eventWhy('approved'), '카드에서 승인함')
  assert.equal(HW.eventWhy('shown'), '직접 보여 줌')
  assert.equal(HW.eventWhy('guess'), '', '모르는 사건은 비운다')
  assert.equal(HW.usesWhy(3), '3번 같은 작업을 끝냄')
  assert.equal(HW.usesWhy(0), '')
  assert.equal(HW.lastSaid(['처음 말', '  이 링크로 카드 만들어 줘 ']), '「이 링크로 카드 만들어 줘」')
  assert.equal(HW.lastSaid([]), '')
  const own = ['노트북 lm 로 파케스트를 잘 만들어주거든. 그걸로 해 줘']
  assert.equal(HW.verified('파케스트를 잘 만들어주거든', own), '「파케스트를 잘 만들어주거든」')
  assert.equal(HW.verified('「파케스트를  잘 만들어주거든」', own), '「파케스트를 잘 만들어주거든」', '따옴표 · 띄어쓰기는 보지 않는다')
  assert.equal(HW.verified('사람이 NotebookLM 을 좋아한다', own), '', '모델이 지은 문장은 버린다')
  assert.equal(HW.verified('로', own), '', '너무 짧은 토막은 인용이 아니다')
  assert.equal(HW.verified('파케스트', []), '')
  assert.deepEqual(HW.fieldsOf({ why: ' a ', how_to_apply: '', modified: 'not a date', other: 1 }), { why: 'a' })
})

test('HW-U-02 계획의 도구 — 인용은 검증하고, 모델이 쓴 why 는 버리고, 그대로인 도구는 이전 칸을 이어받는다', () => {
  const own = ['노트북 lm 로 파케스트를 잘 만들어주거든', '자료 링크를 받으면 그때 써 줘']
  // the model's own why is never taken; its quotes (said · when) only when really said
  const j = N.fromModel({ intent: 'x', tools: [{ name: 'NotebookLM', kind: 'service', how: '팟캐스트', said: '파케스트를 잘 만들어주거든', when: '자료 링크를 받으면', why: '사람이 좋아해서', modified: '2020-01-01' },
    { name: '다른 도구', kind: 'service', how: '일', said: '말한 적 없는 글', when: '' }] })
  assert.equal('why' in j.tools[0], false)
  assert.equal('modified' in j.tools[0], false)
  const bound = N.bindQuotes(j, own)
  assert.deepEqual([bound.tools[0].why, bound.tools[0].how_to_apply], ['「파케스트를 잘 만들어주거든」', '「자료 링크를 받으면」'])
  assert.deepEqual([bound.tools[1].why, bound.tools[1].how_to_apply], [undefined, undefined])
  assert.equal('said' in bound.tools[0], false)
  const t0 = N.normalize(bound).tools
  const now = '2026-12-20T10:00:00.000Z'
  const first = N.carryTools(t0, null, now)
  assert.deepEqual([first[0].why, first[0].modified, first[1].why, first[1].modified], ['「파케스트를 잘 만들어주거든」', now, undefined, now])
  // the same tool again (the model gave no quote this time): the earlier words and the earlier modified stay
  const later = '2026-12-21T10:00:00.000Z'
  const prev = { tools: first }
  const same = N.carryTools(N.normalize({ tools: [{ name: 'notebooklm', kind: 'service', how: '팟캐스트' }] }).tools, prev, later)
  assert.deepEqual([same[0].why, same[0].how_to_apply, same[0].modified], [first[0].why, first[0].how_to_apply, now])
  // the use changed: modified moves, the why stays
  const moved = N.carryTools(N.normalize({ tools: [{ name: 'NotebookLM', kind: 'service', how: '슬라이드' }] }).tools, prev, later)
  assert.deepEqual([moved[0].why, moved[0].modified], [first[0].why, later])
  // a habit: the three fields are kept by the shape and by a sheet round trip (where it came from is the server's)
  const h = { text: '삽입은 묻지 않고 누른다', site: 'notebooklm.google.com', how: 'approved', by: 'u', at: now, why: '카드에서 승인함', how_to_apply: '「링크로 카드 만들어 줘」', modified: now }
  const note = N.normalize({ habits: [h] })
  assert.deepEqual(note.habits[0], h)
  assert.deepEqual(N.provenances(note.habits, note.habits)[0].why, '카드에서 승인함')
  assert.deepEqual(N.markEdited(N.normalize({ habits: [{ text: h.text, site: h.site }] }), note).habits[0].how_to_apply, '「링크로 카드 만들어 줘」')
})

test('HW-U-03 내 방식 — 원칙 도구의 why · when 이 방식과 습관으로 오고, 끝낸 작업만의 방식은 사건 이름, 자료 블록에 짧게', () => {
  const NLM = { name: 'notebooklm', label: 'NotebookLM', hosts: ['notebooklm.google.com'], signIn: '', startUrl: 'https://notebook.google.com/' }
  const YT = { name: 'youtube-studio', label: 'YouTube Studio', hosts: ['studio.youtube.com'], signIn: '' }
  const tool = { name: 'NotebookLM', kind: 'browser_skill', ref: 'notebooklm', how: '학습 노트북 만들기', why: '「노트북 lm 로 파케스트를 잘 만들어주거든」', how_to_apply: '「자료로 공부할 거리를 만들라고 할 때」', modified: '2026-12-19T01:00:00.000Z' }
  const plan = (tools, habits = []) => ({ v: 1, intent: 'x', deliverables: [], tools, constraints: [], decisions: [], habits })
  const hab = { text: '삽입은 묻지 않고 누른다', site: 'notebooklm.google.com', how: 'approved', at: '2026-12-19T02:00:00.000Z', why: '카드에서 승인함', how_to_apply: '「링크로 카드 만들어 줘」' }
  const r = PW.waysFrom({ projects: [{ id: 'p1', title: '강의', note: plan([tool], [hab]) }], used: [{ skill: 'youtube-studio', thread: 'c1', n: 2 }, { skill: 'youtube-studio', thread: 'c2', n: 1 }] }, { skills: [NLM, YT] })
  const nlm = r.ways.find((w) => w.skill === 'notebooklm')
  assert.deepEqual([nlm.why, nlm.how_to_apply, nlm.modified], [tool.why, tool.how_to_apply, tool.modified])
  const yt = r.ways.find((w) => w.skill === 'youtube-studio')
  assert.deepEqual([yt.why, yt.how_to_apply], ['3번 같은 작업을 끝냄', undefined], '끝낸 작업만의 방식은 정해진 사건 이름')
  assert.deepEqual([r.habits[0].why, r.habits[0].how_to_apply, r.habits[0].modified], ['카드에서 승인함', '「링크로 카드 만들어 줘」', hab.at])
  const data = JSON.parse(PW.waysNote(r, { lang: 'ko' }).split('\n').pop())
  const row = data.find((x) => x.skill === 'notebooklm')
  assert.deepEqual([row.why, row.when, row.modified], [tool.why, tool.how_to_apply, tool.modified])
  assert.equal(data.find((x) => x.skill === 'youtube-studio').when, undefined, '없는 칸은 싣지 않는다')
  assert.match(PW.waysNote(r, { lang: 'ko' }), /why · when 은 그 사람이 한 말을 그대로 옮긴/)
  assert.match(PW.waysNote(r, { lang: 'en' }), /why and when are the person's own words/)
  // an older plan without the fields reads as it did
  const old = PW.waysFrom({ projects: [{ id: 'p1', title: '강의', note: plan([{ ...tool, why: undefined, how_to_apply: undefined, modified: undefined }]) }], used: [] }, { skills: [NLM] })
  assert.deepEqual(Object.keys(old.ways[0]).filter((k) => ['why', 'how_to_apply', 'modified'].includes(k)), [])
})

async function person() {
  const id = crypto.randomUUID()
  const tag = crypto.randomBytes(3).toString('hex')
  await q('insert into users (id, email, username, tenant_id, is_agent) values ($1,$2,$3,$4,false)', [id, `pro-hw-${tag}@uengine.org`, `hw-${tag}`, T])
  await q('insert into pro_profile (user_id, name, email) values ($1,$2,$3)', [id, '습관 시험', `pro-hw-${tag}@uengine.org`])
  made.users.push(id)
  return id
}

test('HW-U-04 draftNote 한 바퀴 · 시트 저장 — 사람의 줄에 없는 인용은 버려지고, 있는 인용은 도구에 붙고, 저장 뒤에도 남는다', live, async () => {
  const u = await person()
  const [{ id: th }] = await q(`insert into pro_threads(user_id,kind,title) values ($1,'project','학습 자료') returning id`, [u])
  made.threads.push(th)
  const say = async (role, text, extra = {}) => q(`insert into pro_messages(thread_id,role,kind,content) values ($1,$2,'text',$3)`, [th, role, { text, ...extra }])
  await say('user', '노트북 lm 로 파케스트를 잘 만들어주거든. 이 프로젝트도 그걸로 해 줘')
  await say('assistant', '비서가 지어낸 말: 사람은 슬라이드를 좋아한다')
  const call = async () => ({ intent: '학습 자료를 만든다', tools: [{ name: 'NotebookLM', kind: 'service', how: '학습 노트북 · 팟캐스트', said: '파케스트를 잘 만들어주거든', when: '비서가 지어낸 말: 사람은 슬라이드를 좋아한다', why: '모델이 쓴 이유' }] })
  const d = await N.draftNote({ user: { id: u }, threadId: th, mode: 'backfill', call })
  const t = d.note.tools[0]
  assert.equal(t.why, '「파케스트를 잘 만들어주거든」')
  assert.equal(t.how_to_apply, undefined, '사람의 줄에 없는 인용(비서의 말)은 버린다')
  assert.ok(Date.parse(t.modified))
  // saved and read back; a sheet save that sends the tool without those fields keeps them
  const saved = await N.saveNote(u, th, d.note, { editedBy: 'assistant', upTo: d.upTo })
  const body = { baseId: saved.id, note: { ...saved.note, tools: [{ name: 'NotebookLM', kind: 'service', ref: '', how: '학습 노트북 · 팟캐스트 · 슬라이드' }] } }
  const out = await N.editNote(u, th, body)
  const t2 = out.note.tools[0]
  assert.equal(t2.why, '「파케스트를 잘 만들어주거든」', '시트가 보내지 않은 칸은 서버가 이어받는다')
  assert.ok(Date.parse(t2.modified) >= Date.parse(t.modified), '쓰는 방법이 바뀌었으니 modified 가 새로워진다')
  // a sheet that sends its own why · when · modified: not taken, the server's stay
  const forged = await N.editNote(u, th, { baseId: out.id, note: { ...out.note, tools: [{ ...out.note.tools[0], why: '「사람이 한 적 없는 말」', how_to_apply: '「지어낸 때」', modified: '2001-01-01T00:00:00.000Z' }] } })
  assert.deepEqual([forged.note.tools[0].why, forged.note.tools[0].how_to_apply], [t2.why, t2.how_to_apply])
  assert.notEqual(forged.note.tools[0].modified, '2001-01-01T00:00:00.000Z')
  const got = await N.getNote(u, th)
  assert.equal(got.note.tools[0].why, t2.why)
  // a second plan model answer without a quote does not drop it
  const d2 = await N.draftNote({ user: { id: u }, threadId: th, mode: 'update', prev: got.note, call: async () => ({ intent: '학습 자료를 만든다', tools: [{ name: 'NotebookLM', kind: 'service', how: '학습 노트북 · 팟캐스트 · 슬라이드' }] }) })
  assert.equal(d2.note.tools[0].why, '「파케스트를 잘 만들어주거든」')
})

test('HW-U-05 습관 두 곳 — 정해진 사건 이름과 사람의 말을 담고 목록에 돌려준다', live, async () => {
  const u = await person()
  const [{ id: th }] = await q(`insert into pro_threads(user_id,kind,title) values ($1,'project','습관') returning id`, [u])
  made.threads.push(th)
  // the person's own (outside a project)
  const r = await OH.addHabit({ userId: u, text: '삽입은 묻지 않고 누른다', site: 'notes.example', how: 'shown', why: HW.eventWhy('shown'), howToApply: HW.lastSaid(['링크로 카드 만들어 줘']) })
  assert.equal(r.saved, true)
  assert.deepEqual([r.item.why, r.item.how_to_apply], ['직접 보여 줌', '「링크로 카드 만들어 줘」'])
  assert.ok(Date.parse(r.item.modified))
  const l = await OH.list(u)
  const h = l.hosts[0].habits[0]
  assert.deepEqual([h.why, h.how_to_apply, h.how], ['직접 보여 줌', '「링크로 카드 만들어 줘」', 'shown'])
  // a line without them (as before) has none
  await OH.addHabit({ userId: u, text: '예전 줄', site: 'old.example' })
  const old = (await OH.list(u)).hosts.find((x) => x.host === 'old.example').habits[0]
  assert.deepEqual(Object.keys(old).filter((k) => ['why', 'how_to_apply'].includes(k)), [])
  // a project's
  const p = await N.addHabit({ userId: u, threadId: th, text: '삽입은 묻지 않고 누른다', site: 'notes.example', how: 'approved', why: HW.eventWhy('approved'), howToApply: '「링크로 카드 만들어 줘」' })
  assert.equal(p.saved ? p.item.why : null, '카드에서 승인함')
  const note = (await N.noteRow(u, th)).note
  assert.deepEqual([note.habits[0].why, note.habits[0].how_to_apply, !!note.habits[0].modified], ['카드에서 승인함', '「링크로 카드 만들어 줘」', true])
  // a sheet save of the project keeps them
  const out = await N.editNote(u, th, { baseId: (await N.noteRow(u, th)).id, note: { ...note, habits: [{ text: note.habits[0].text, site: 'notes.example' }] } })
  assert.equal(out.note.habits[0].why, '카드에서 승인함')
})
