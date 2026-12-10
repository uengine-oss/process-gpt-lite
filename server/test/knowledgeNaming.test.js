// 「폴더」를 「지식」으로 (openspec/changes/folders-to-knowledge · 스펙 knowledge-naming 「화면과 안내에서 공유 폴더는 「지식」이라고 부른다」).
// 사용자 2026-12-10: 「폴더라는 표현을 일괄 지식으로 바꾸자」 — 다시 물었을 때 직접 적은 답 「지식」.
// KNW-U-01: 웹 화면 · 서버 · 데스크톱 앱의 한국어 글(번역 글 추출기 scripts/i18n-extract.py 와 같은 파서: @babel/parser · @vue/compiler-sfc —
// 문자열 · 템플릿 문자열(${…} 은 {}) · Vue 화면 글 · 속성 값, 주석은 빼고)과 기본 스킬 문서(skills/**/*.md · *.json)의 줄 가운데 「폴더」가 남은 것이
// 고정 목록(fixtures/knowledge-folder-words.json — 글마다 그대로 둔 까닭)과 같다. 새 「폴더」 글이 생기거나 목록의 글이 사라지면 실패하고 차이를
// 보인다. 목록을 고칠 때는 그 글이 진짜 폴더(디렉터리) 뜻인지, 예시 데이터 · 예전 이름 표기 · 사용자 원문 인용인지 판단해 까닭과 함께 적는다 —
// 공유 폴더 뜻이면 「지식」으로, 템플릿 · 프로세스 폴더 뜻이면 「업무 키트」로 고친다(change knowledge-types: 「이번에 그대로 두는 이름」 까닭은
// 업무 키트 이름 바꾸기와 함께 없어졌다 — 「챔피언 폴더」는 내 PC 에서 올리는 진짜 폴더). 추출기는 KT-U-03(knowledgeTemplateWords.test.js)과 같다
// (sourceWords.js).
//   cd server && node --test test/knowledgeNaming.test.js
//   KNW_WRITE=1 node --test test/knowledgeNaming.test.js    (지금 소스로 목록을 다시 쓴다 — 새 글의 까닭은 「?」: 손으로 채운다)
import test from 'node:test'
import assert from 'node:assert/strict'
import path from 'node:path'
import { ROOT, READY, sourceWords, checkFixture } from './sourceWords.js'

const FIXTURE = path.join(ROOT, 'server/test/fixtures/knowledge-folder-words.json')
const WORD = '폴더'

// → Map(text → Set(files)): every Korean text with 「폴더」 in the sources and the default skills
export const folderWords = () => sourceWords(WORD)

test('KNW-U-01 남은 「폴더」는 그대로 두기로 한 것뿐이다(진짜 폴더 · 예시 데이터 · 예전 이름 표기 · 사용자 원문 인용)', { skip: !READY && 'no @babel/parser · @vue/compiler-sfc in the root node_modules (npm install at the repository root)' }, () => {
  checkFixture(assert, { word: WORD, fixture: FIXTURE, write: process.env.KNW_WRITE === '1',
    hint: '새 「폴더」 글이 생겼거나 목록의 글이 사라졌어요 — 공유 폴더 뜻이면 「지식」으로 고치고, 진짜 폴더면 fixtures/knowledge-folder-words.json 에 까닭과 함께 넣으세요(KNW_WRITE=1)' })
})
