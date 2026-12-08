# 작업 — office-close-always-visible

즉시 구현하는 change다(계획 검토 아님). 스펙 델타와 design.md는 구현을 마친 뒤 실제 구현에 맞춰 작성했다. 완료한 항목은 체크했다.

## 1. 원인

- [x] 1.1 사용자 화면 사진(태블릿, 채팅 옆 PDF)과 코드를 대조함 — 머리줄 칸이 모두 `flex: none`이고 창은 `overflow: hidden`이라 끝의 닫기가 잘림. 폭이 줄어드는 칸은 이름뿐이라 이름 폭이 0이 됨
- [x] 1.2 고정 폭 구간(`@container` 520 · 640 · 800 · 960 · 1000)에서 640~960 사이에 저장 배지 짧은 글 · 긴 대화 배지 · 「최대화 · 전체 화면」 글자가 함께 나와 넘치는 것을 확인(BF-U-02 — 고치기 전 칸 너비 합 > 머리줄)
- [x] 1.3 같은 구조의 다른 창을 점검함 — `CraftEditorFrame.vue`도 같은 결함(`@media 520`뿐). `MediaViewer.vue`는 이름이 줄어드는 칸이라 해당하지 않음

## 2. 고침(스펙 「문서 창 머리줄은 어떤 폭에서도 닫기와 이름을 보여 준다」 · 「ArtCraft 창의 머리줄도 …」)

- [x] 2.1 폭을 줄이는 판단 로직을 순수 함수 `src/barFit.js`(`fitBar` · `BAR_STEPS` · `nameLeast`)로 분리
- [x] 2.2 실제 너비 측정 `src/useBarFit.js` — 표시 형태마다 클래스를 바꿔 너비를 재고, ResizeObserver · MutationObserver · 글꼴 로드 시 다시 측정. 그린 뒤에도 넘치면 한 번 더 좁힘
- [x] 2.3 「더 보기(⋯)」 메뉴 `src/components/BarMenu.vue` — 줄 높이 44px, 바깥 누르기 · Esc · 편집기로 초점이 갈 때 닫힘, ↑ ↓ Home End
- [x] 2.4 `OfficeEditorFrame.vue` 머리줄 — 각 칸에 `data-fit` · 표시 형태 클래스, 배지 짧은 글(대화 연결 「연결됨 · 새 판으로 · AI 수정 중」, 연결 「다시 연결 중 · 연결 안 됨」), 최대화 · 전체 화면 아이콘(`Icon.vue`에 `fullscreen` · `fullscreen-exit` 추가), 닫기 · ⋯ sticky, 예전 고정 폭 규칙 삭제
- [x] 2.5 `CraftEditorFrame.vue` 머리줄 — 같은 방식(앱 이름 배지 숨김, 「저장 안 됨」 짧은 글 · 점, 어두운 메뉴)
- [x] 2.6 영문 화면 사전(`src/i18n/ko-en.json`)에 새 문구 3개 추가

## 3. 시험

- [x] 3.1 단위 `server/test/barFit.test.js` BF-U-01~09(사용자 화면의 실제 너비 · 줄이는 순서 · 좁아질수록 더 줄임 · 건너뛰는 단계 · ⋯ 너비 · 맞지 않을 때 · 이름 최소 폭 · 표시 형태 목록)
- [x] 3.2 Playwright `e2e/tests/feature/office-close-always-visible.spec.js` F-OC-01~09(실제 이음오피스 PDF 편집기 1건 + 시험용 편집기, 폭 8가지 × 배지 조합)
- [x] 3.3 관련 기존 시험 다시 실행 — chat-doc-save F-CS-01 · 02 · 05 · 06 · 07 · 08, file-download F-FD 전체
- [x] 3.4 `vite build` · 사전 단위 시험(i18n-dictionary)
- [x] 3.5 화면 사진(PC 1280 · 태블릿 1000 · 휴대폰 390 · 밤 테마 · 메뉴 · CADCraft)을 직접 열어 확인
- [x] 3.6 main(003ea2b7, #237) 합친 뒤 다시 실행 — F-OAP-02 실패(대화 배지 글에 짧은 글이 섞임)로 새 짧은 글을 `data-short` + `::after`로 옮기고(`translate.js` 속성 목록에 더함) F-OC · F-OAP · F-FD · F-CS 다시 통과

## 4. 문서

- [x] 4.1 스펙 델타 `office-live-edit` · `craft-apps`(`openspec validate office-close-always-visible`)
- [x] 4.2 design.md(ADR · Mermaid 클래스 · 시퀀스, `check_mermaid.mjs` 2/2)
- [x] 4.3 카탈로그 §144, CHANGELOG
- [x] 4.4 한국어 문서 윤문(codex astra)

## 5. 영상

- [ ] 5.1 데모(가나정밀 · 윤가람, 태블릿 폭에서 닫기 · 이름 → 좁히면 ⋯로 접힘 → 닫기)
- [ ] 5.2 구현 설명(문제를 다시 그린 슬라이드 → 원인 → 줄이는 순서 → 시험 결과)

## 6. 사람이 확인할 것

- [ ] 6.1 실제 태블릿(가로 화면, 채팅 옆 PDF)에서 닫기 · 이름이 보이고 닫히는지
- [ ] 6.2 저장 배지를 단추 글자보다 늦게 점으로 줄인 순서(브리프의 순서와 다름 — design.md 결정 2)가 맞는지
