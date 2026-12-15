// 새 프로젝트의 「작업할 지식」에 스킬 · 업무 키트도 — 유형 아이콘 · 유형 고르기 (openspec/changes/project-start-pick-types — src/projectPick.js,
// src/components/folders/FolderAttach.vue). Pure: the knowledge list (GET /folders) and the skills list (GET /folders/skills) become one list
// with each row's type and icon, and 「전체 · 지식 · 스킬 · 업무 키트」 narrows it. 사람 · 회사는 지어낸 것이다(가나정밀).
//   PSP-U-01 세 유형이 한 목록에 — 지식(연결형은 연결 아이콘) · 스킬 · 업무 키트, 유형 차례(지식 → 스킬 → 업무 키트)와 각 목록의 차례 그대로
//   PSP-U-02 볼 수 있는 항목만 — 지식은 참조로 읽기만 하니 보기 권한도, 업무 키트는 시작할 수 있는 역할(실행 이상), 스킬은 내 것 · 전사 공유 ·
//            실행 이상 구성원(구성원 공개 · 지식에서 온 스킬)
//   PSP-U-03 유형 고르기 — 전체 · 지식 · 스킬 · 업무 키트, 유형별 개수
//   PSP-U-04 칩의 말 — 업무 키트 「· 바탕」 · 지식 · 스킬 「· 참조」, 스킬의 공개 범위 말
//   PSP-U-07 고르기 — 업무 키트는 하나만(다른 키트는 바꿈 · 같은 키트는 뺌), 지식 · 스킬은 여러 개(누를 때마다 넣고 뺌), 보내는 모양 {kit, refs}
//   PSP-U-05 아이콘은 한 곳의 것 — 유형 고르기(TypePick)와 같은 TYPE_ICON, 지식 목록의 아이콘(폴더 · 에이전트)과 같음
//   PSP-U-06 채팅의 「지식 붙이기」는 그대로 — 스킬은 묻지 않고, 보기 권한 지식도 보인다
// Run: node --test test/projectStartPick.test.js
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { pickRows, rowsOfType, typeCounts, chipWord, audienceWord, skillMayWork, PICK_TYPES, CAN_VARY, togglePick, isPicked, pickCount, picksBody, noPicks } from '../../src/projectPick.js'
import { TYPE_ICON } from '../../src/knowledgeType.js'

const KIT = { template: { by: 'u1', at: '2026-12-12' } }
const FOLDERS = [
  { id: 'f1', slug: 'quote-guide', name: '가나정밀 견적 안내', kind: 'managed', role: 'owner', settings: {} },
  { id: 'f2', slug: 'sales-kit', name: '가나정밀 영업 키트', kind: 'managed', role: 'runner', settings: KIT },
  { id: 'f3', slug: 'docs-repo', name: '설계 문서 저장소', kind: 'linked', role: 'editor', settings: {} },
  { id: 'f4', slug: 'read-only', name: '읽기만 하는 지식', kind: 'managed', role: 'viewer', settings: {} },
  { id: 'f5', slug: 'viewer-kit', name: '보기만 하는 키트', kind: 'managed', role: 'viewer', settings: KIT },
  // (a lane reads it as its kit, its owner never made it one: a knowledge — 「레인 키트」 is no type)
  { id: 'f6', slug: 'lane-read', name: '레인이 읽는 지식', kind: 'managed', role: 'editor', settings: {}, lanes: [{ proc: 'p', role: '구축 PM' }] },
]
const SKILLS = [
  { name: '견적서-쓰기', visibility: 'private', audience: 'private', mine: true, folder: { slug: 'skill-quote', live: 0 } },
  { name: '회사-발표', visibility: 'tenant', audience: 'tenant', mine: false, folder: null },
  { name: '회의록-정리', visibility: 'private', audience: 'members', member: true, role: 'runner', mine: false, folder: { slug: 'meeting-notes', live: 1 } },
  { name: '보기만-스킬', visibility: 'private', audience: 'members', member: true, role: 'viewer', mine: false, folder: { slug: 'viewer-skill' } },
  { name: '비공개-구성원', visibility: 'private', audience: 'private', member: true, role: 'editor', mine: false, folder: { slug: 'private-member' } },
  { name: '지식에서-온-스킬', visibility: 'private', audience: 'private', member: true, role: 'editor', fromKnowledge: true, mine: false, folder: { slug: 'from-knowledge' } },
]

test('PSP-U-01 세 유형이 한 목록에 — 유형 · 아이콘, 지식 → 스킬 → 업무 키트, 각 목록의 차례 그대로', () => {
  const rows = pickRows(FOLDERS, SKILLS)
  assert.deepEqual(rows.map((r) => [r.type, r.name]), [
    ['knowledge', '가나정밀 견적 안내'], ['knowledge', '설계 문서 저장소'], ['knowledge', '읽기만 하는 지식'], ['knowledge', '레인이 읽는 지식'],
    ['skill', '견적서-쓰기'], ['skill', '회사-발표'], ['skill', '회의록-정리'], ['skill', '지식에서-온-스킬'],
    ['kit', '가나정밀 영업 키트'],
  ])
  const by = Object.fromEntries(rows.map((r) => [r.name, r]))
  assert.equal(by['가나정밀 견적 안내'].icon, 'folder')
  assert.equal(by['설계 문서 저장소'].icon, 'link', '연결형 지식은 연결 아이콘(지식 목록과 같음)')
  assert.ok(by['설계 문서 저장소'].linked)
  assert.equal(by['견적서-쓰기'].icon, 'agent')
  assert.equal(by['가나정밀 영업 키트'].icon, 'branch')
  // a skill row: its item's slug, or none yet (an installed skill no one opened — made when picked)
  assert.equal(by['견적서-쓰기'].slug, 'skill-quote')
  assert.equal(by['회사-발표'].slug, null)
  assert.equal(by['회사-발표'].skillName, '회사-발표')
  assert.equal(by['견적서-쓰기'].id, null, '스킬 목록에는 id 가 없다 — 주소(slug)로 연결')
  // keys are unique across types (a skill named like a knowledge item is still its own row)
  const same = pickRows([{ id: 'x', slug: 'x', name: '같은-이름', role: 'owner', settings: {} }], [{ name: '같은-이름', visibility: 'tenant', folder: null }])
  assert.equal(new Set(same.map((r) => r.key)).size, 2)
})

test('PSP-U-02 볼 수 있는 항목만 — 지식은 보기 권한도(읽기만), 업무 키트는 시작할 수 있는 역할, 스킬은 쓸 수 있는 사람', () => {
  assert.deepEqual(CAN_VARY, ['owner', 'editor', 'runner'])
  const names = pickRows(FOLDERS, SKILLS).map((r) => r.name)
  for (const hidden of ['보기만 하는 키트', '보기만-스킬', '비공개-구성원']) assert.ok(!names.includes(hidden), hidden)
  assert.ok(names.includes('읽기만 하는 지식'), '지식은 참조로 읽기만 — 보기 권한이면 고를 수 있다')
  assert.ok(skillMayWork({ name: 'a', mine: true }))
  assert.ok(skillMayWork({ name: 'a', visibility: 'tenant' }))
  assert.ok(skillMayWork({ name: 'a', member: true, role: 'runner', audience: 'members' }))
  assert.ok(!skillMayWork({ name: 'a', member: true, role: 'viewer', audience: 'members' }), '보기 권한 구성원은 실행하지 못한다')
  assert.ok(!skillMayWork({ name: 'a', member: true, role: 'owner', audience: 'private' }), '비공개로 바뀐 스킬의 구성원은 쓰지 못한다')
  assert.ok(skillMayWork({ name: 'a', member: true, role: 'editor', audience: 'private', fromKnowledge: true }), '지식에서 온 스킬은 지식일 때처럼')
  assert.ok(!skillMayWork({ name: 'a' }))
  assert.ok(!skillMayWork(null))
  assert.deepEqual(pickRows(null, null), [])
})

test('PSP-U-03 유형 고르기 — 전체 · 지식 · 스킬 · 업무 키트, 유형별 개수', () => {
  assert.deepEqual(PICK_TYPES.map((t) => [t.v, t.label]), [['all', '전체'], ['knowledge', '지식'], ['skill', '스킬'], ['kit', '업무 키트']])
  const rows = pickRows(FOLDERS, SKILLS)
  assert.equal(rowsOfType(rows, 'all').length, rows.length)
  assert.ok(rowsOfType(rows, 'skill').every((r) => r.type === 'skill'))
  assert.deepEqual(rowsOfType(rows, 'kit').map((r) => r.name), ['가나정밀 영업 키트'])
  assert.deepEqual(rowsOfType(rows, 'knowledge').map((r) => r.name), ['가나정밀 견적 안내', '설계 문서 저장소', '읽기만 하는 지식', '레인이 읽는 지식'])
  assert.deepEqual(typeCounts(rows), { all: 9, knowledge: 4, skill: 4, kit: 1 })
  assert.deepEqual(typeCounts([]), { all: 0, knowledge: 0, skill: 0, kit: 0 })
})

test('PSP-U-04 칩의 말 · 스킬의 공개 범위 말', () => {
  assert.equal(chipWord({ type: 'kit' }), '· 바탕')
  assert.equal(chipWord({ type: 'skill' }), '· 참조')
  assert.equal(chipWord({ type: 'knowledge' }), '· 참조')
  assert.equal(chipWord(null), '')
  assert.equal(audienceWord({ audience: 'tenant' }), '전사 공유')
  assert.equal(audienceWord({ audience: 'members' }), '구성원 공개')
  assert.equal(audienceWord({ audience: 'private', mine: true }), '내 스킬')
  assert.equal(audienceWord({ audience: 'private' }), '비공개 — 작성자만 실행', '「스킬」 탭과 같은 말')
  assert.equal(audienceWord({ visibility: 'tenant' }), '전사 공유')
})

test('PSP-U-05 아이콘은 한 곳의 것 — 유형 고르기 · 지식 목록과 같은 아이콘', () => {
  assert.deepEqual(TYPE_ICON, { knowledge: 'folder', skill: 'agent', kit: 'branch' })
  const read = (p) => fs.readFileSync(new URL(`../../src/components/folders/${p}`, import.meta.url), 'utf8')
  // (TypePick reads the same map — no second one)
  assert.match(read('TypePick.vue'), /TYPE_ICON\[judged\.type\]/)
  assert.doesNotMatch(read('TypePick.vue'), /const ICON =/)
  // (the list's 지식 · 스킬 rows: folder · agent)
  const list = read('FolderList.vue')
  assert.match(list, /class="fic folder skill"><FIcon name="agent"/)
  assert.match(list, /FIcon :name="f\.kind === 'linked' \? 'link' : 'folder'"/)
  // (the picker draws each row's type icon and the type pick)
  const picker = read('FolderAttach.vue')
  for (const t of ['picker-types', 'picker-type-${t.v}', 'picker-row', 'TYPE_ICON[t.v]', 'r.icon']) assert.ok(picker.includes(t), t)
})

test('PSP-U-06 채팅의 「지식 붙이기」는 그대로 — 스킬 없음, 보기 권한 지식도', () => {
  const rows = pickRows(FOLDERS, null, { roles: null })
  assert.equal(rows.filter((r) => r.type === 'skill').length, 0)
  assert.ok(rows.some((r) => r.name === '읽기만 하는 지식'))
  assert.ok(rows.every((r) => r.folder), '붙일 때는 목록의 항목 그대로')
})

test('PSP-U-07 고르기 — 업무 키트는 하나만, 지식 · 스킬은 여러 개, 보내는 모양', () => {
  const rows = pickRows(FOLDERS, SKILLS)
  const by = Object.fromEntries(rows.map((r) => [r.name, r]))
  const kit2 = { key: 'f:k2', type: 'kit', id: 'k2', slug: 'kit-2', name: '두 번째 키트' }
  let p = noPicks()
  assert.equal(pickCount(p), 0)
  assert.deepEqual(picksBody(p), {}, '고른 것이 없으면 아무것도 보내지 않는다')
  p = togglePick(p, by['가나정밀 영업 키트'])
  p = togglePick(p, by['가나정밀 견적 안내'])
  p = togglePick(p, by['견적서-쓰기'])
  // (an installed skill with no item yet is opened when picked — the row has its address then: FolderAttach pick)
  p = togglePick(p, { ...by['회사-발표'], slug: 'skill-pitch' })
  assert.equal(p.kit.name, '가나정밀 영업 키트')
  assert.deepEqual(p.refs.map((x) => x.name), ['가나정밀 견적 안내', '견적서-쓰기', '회사-발표'])
  assert.equal(pickCount(p), 4)
  // another kit takes the kit's place — one only
  p = togglePick(p, kit2)
  assert.equal(p.kit.name, '두 번째 키트')
  assert.ok(!isPicked(p, by['가나정밀 영업 키트']))
  // the same kit again: off
  p = togglePick(p, kit2)
  assert.equal(p.kit, null)
  // a reference again: off, the others stay
  p = togglePick(p, by['견적서-쓰기'])
  assert.deepEqual(p.refs.map((x) => x.name), ['가나정밀 견적 안내', '회사-발표'])
  assert.ok(isPicked(p, by['회사-발표']))
  // sent: each by its id, or its address when the list had none (a skill's item)
  p = togglePick(p, by['가나정밀 영업 키트'])
  assert.deepEqual(picksBody(p), { kit: 'f2', refs: ['f1', 'skill-pitch'] })
})
