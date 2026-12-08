# 작업 — header-tabs-no-overlap

바로 고치는 change다(계획을 검토하는 단계는 없다). 고치기 전 코드로 먼저 측정했고, 스펙 델타와 design.md는 구현을 마친 뒤 실제 구현에 맞춰 썼다. 끝난 항목에는 표시했다.

## 1. 측정 · 원인

- [x] 1.1 고치기 전 코드(origin/main `a8b9f232`)에서 폭 760~1100px(20px 간격)과 768px × 한국어 · 영어로 탭 알약 · 탭 · 단추(Home · 메시지 · 검색 · 프로필)의 상자와 누른 점이 무엇을 가리키는지 쟀다. 결과는 `openspec/specs/top-tabs/e2e/results/hto-measure-before.txt`(`.json`)와 `design.md` 측정 표에 있다.
- [x] 1.2 원인을 찾았다. 탭 알약은 채팅 칸 가운데에 절대 위치로 놓이고 양옆 단추의 자리를 모른다. 「메시지」 단추가 위에 그려져 겹친 부분의 누름을 가져간다. 겹치는 폭은 한국어 761~864px, 영어 761~1046px이다.
- [x] 1.3 열린 PR 가운데 `TopBar` · `TeamLayer` · `MainView`를 만지는 것이 없음을 확인했다(`gh pr list` — #140 · #131 · #82 · #6).

## 2. 고침(스펙 `top-tabs` 「머리줄의 탭과 단추는 어느 폭에서도 겹치지 않는다」)

- [x] 2.1 `src/topBarFit.js`(새 파일): `segBounds` · `segRoom` · `segCenter` · `segPlace` — 가운데 → 비킴 → 스크롤의 세 단계, 단추와의 간격 8px.
- [x] 2.2 `src/components/TopBar.vue`: 휴대폰보다 넓으면 머리줄 · 오른쪽 묶음 · Home · 접힌 목록 단추 · 탭의 크기를 `ResizeObserver`로 재고, `--seg-from` · `--seg-to` · `--seg-w`와 `.fit` · `.scroll`을 단다. CSS `clamp()`로 가운데를 공간 안으로 묶는다. 스크롤일 때는 휴대폰과 같은 흐림을 쓰고 고른 탭을 끌어온다.
- [x] 2.3 `src/views/MainView.vue`: 접힌 목록 단추(`.lbtn`)를 `provide('topBarAside')`로 넘긴다.
- [x] 2.4 `src/appWindow.js` `rowOf`: 스크롤되는 탭 알약은 전체 폭으로 잰다(설치한 앱의 줄 내림 판단은 그대로).
- [x] 2.5 겹침을 푸는 방식을 측정으로 골랐다. 가로 스크롤만 쓰고 오른쪽 단추를 아이콘으로 바꾸지 않는다(`design.md` 결정 2).
- [x] 2.6 F-LLT-03의 우회(탭 왼쪽 끝 누르기)를 되돌렸다(`e2e/tests/feature/left-list-width.spec.js` `tapTab`).

## 3. 시험

- [x] 3.1 단위 `server/test/topBarFit.test.js` HTO-U-01~07 — 7/7. `appWindow` · `leftListPlace` · `homeDockPlace` · `docLayout`도 함께 돌렸다.
- [x] 3.2 Playwright `e2e/tests/feature/header-tabs.spec.js` F-HTO-00~07(자체 스택) — 고친 뒤 8/8. 고치기 전 코드에서는 6건이 실패했다(`record.md`).
- [x] 3.3 이웃 시험: left-list-width(F-LLT-03 되돌림) · top-tabs · home-dock-width · project-thread-delete · office-close-always-visible · compact-composer · stack-plan-share-menu(각자 자체 스택), app-window · doc-layout · home-dismiss · chat-thread-list · 스모크 화면(개발용과 같은 자체 스택) — 결과는 `record.md`.
- [x] 3.4 `vite build`
- [x] 3.5 사진(768 · 800 · 900 · 1000 · 390 · 1280 · 영어 768 · 800 · 문서 옆 1000 · 밤 800, 고치기 전 768 · 800 · 영어 768)을 직접 열어 보았다.

## 4. 문서

- [x] 4.1 스펙 델타 `top-tabs`(ADDED Requirement 1개, 시나리오 9개)
- [x] 4.2 design.md(ADR · 측정 표 · Mermaid 클래스 · 시퀀스)
- [x] 4.3 카탈로그 §150, CHANGELOG
- [x] 4.4 한국어 문서 윤문(codex astra)

## 5. 영상

- [ ] 5.1 데모(가나정밀 · 윤가람, 이 작업 트리로 띄운 자체 스택): 가로 800에서 고치기 전 「프로세스」를 누르면 메신저가 열림 → 고친 뒤 겹치지 않고 「프로세스」가 열림, 세로 768 · 영어도 짧게
- [ ] 5.2 구현 설명: 문제(슬라이드) → 측정 표 → 고친 것 → 시험 결과

## 6. 사람이 확인할 것

- [ ] 6.1 실제 세로 · 가로 태블릿에서 「프로세스」를 누르면 프로세스 화면이 열리는지
- [ ] 6.2 영어 768 · 800에서 「Processes」가 잘려 보이는 가로 스크롤이 괜찮은지, 아니면 그 폭에서만 「Messages」 · 「Search」를 아이콘으로 바꿀지(`design.md` 결정 2의 B안)
- [ ] 6.3 한국어 768~880에서 탭 알약이 화면 가운데에서 왼쪽으로 비켜 있는 모양이 괜찮은지
