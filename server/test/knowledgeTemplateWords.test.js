// 「템플릿」을 「업무 키트」로 (openspec/changes/knowledge-types · 스펙 knowledge-types 「「템플릿」이라고 부르던 것은 모두 「업무 키트」라고 부른다」).
// 사용자 결정 2026-12-10: 이번 변경에서 모두 바꾼다.
// KT-U-03: KNW-U-01(knowledgeNaming.test.js)과 같은 추출기(sourceWords.js — @babel/parser · @vue/compiler-sfc 로 웹 화면 · 서버 · 데스크톱 앱의
// 문자열 · 템플릿 문자열 · Vue 화면 글 · 속성 값, 주석은 빼고, 그리고 기본 스킬 문서의 줄)로 「템플릿」이 남은 글을 모아, 고정 목록
// (fixtures/knowledge-template-words.json — 글마다 그대로 둔 까닭)과 같은지 본다. 남아도 되는 것: 사람이 지은 이름(지식 「제안서 템플릿」 ·
// 「견적 템플릿」, 문서 「회의록 템플릿」), 다른 뜻(문서 양식 · docfill · office · hwpx 템플릿, macOS 「템플릿 이미지」), 안쪽 이름(TEMPLATE.md ·
// template 필드 · 작업 공간 가지 var/t/… · 작업 폴더 안 참조 경로 「템플릿/<이름>」), 사용자 원문 인용. 폴더 템플릿 뜻이면 「업무 키트」로 고친다
// (「레인 키트」 · 「키트 파일」 · 「이 키트로 일 시작」 — 스펙의 대응표). 새 「템플릿」 글이 생기거나 목록의 글이 사라지면 실패하고 차이를 보인다.
// 같은 시험에서 KNW-U-01의 「폴더」 고정 목록에 「이번에 그대로 두는 이름」 까닭이 남지 않았는지도 본다.
//   cd server && node --test test/knowledgeTemplateWords.test.js
//   TPL_WRITE=1 node --test test/knowledgeTemplateWords.test.js    (지금 소스로 목록을 다시 쓴다 — 새 글의 까닭은 「?」: 손으로 채운다)
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { ROOT, READY, checkFixture } from './sourceWords.js'

const FIXTURE = path.join(ROOT, 'server/test/fixtures/knowledge-template-words.json')
const FOLDER_FIXTURE = path.join(ROOT, 'server/test/fixtures/knowledge-folder-words.json')

test('KT-U-03 남은 「템플릿」은 그대로 두기로 한 것뿐이다(문서 이름 · 다른 뜻 · 안쪽 이름 · 사용자 원문 인용)', { skip: !READY && 'no @babel/parser · @vue/compiler-sfc in the root node_modules (npm install at the repository root)' }, () => {
  checkFixture(assert, { word: '템플릿', fixture: FIXTURE, write: process.env.TPL_WRITE === '1',
    hint: '새 「템플릿」 글이 생겼거나 목록의 글이 사라졌어요 — 폴더 템플릿 뜻이면 「업무 키트」로 고치고, 문서 이름 · 다른 뜻 · 안쪽 이름 · 사용자 원문 인용이면 fixtures/knowledge-template-words.json 에 까닭과 함께 넣으세요(TPL_WRITE=1)' })
})

test('KT-U-03 KNW-U-01의 「폴더」 고정 목록에는 「이번에 그대로 두는 이름」 까닭이 없다', () => {
  const fixed = JSON.parse(fs.readFileSync(FOLDER_FIXTURE, 'utf8'))
  const old = (s) => String(s).startsWith('이번에 그대로 두는 이름')
  assert.deepEqual(fixed.reasons.filter(old), [], '「이번에 그대로 두는 이름」 까닭이 아직 목록의 까닭에 있어요')
  assert.deepEqual(fixed.words.filter((w) => old(w.why)).map((w) => `${w.text.slice(0, 80)} — ${w.files.join(', ')}`), [],
    '「이번에 그대로 두는 이름」 까닭의 「폴더」 글이 남았어요 — 업무 키트 뜻이면 「업무 키트」로 고치고, 진짜 폴더면 까닭을 바꾸세요')
})
