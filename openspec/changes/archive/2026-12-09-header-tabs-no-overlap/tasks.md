# 작업 — header-tabs-no-overlap

계획 검토 단계 없이 바로 수정하는 change다. 수정 전 코드로 먼저 측정했고, 스펙 델타와 design.md는 구현을 마친 뒤 실제 구현에 맞춰 작성했다. 완료한 항목은 체크했다.

## 1. 측정 · 원인

- [x] 1.1 수정 전 코드(origin/main `a8b9f232`)에서 폭 760~1100px(20px 간격)과 768px × 한국어 · 영어 조건으로 탭 알약 · 탭 · 단추(Home · 메시지 · 검색 · 프로필)의 영역과 클릭한 지점이 가리키는 요소를 측정했다. 결과는 `openspec/specs/top-tabs/e2e/results/hto-measure-before.txt`(`.json`)와 `design.md` 측정 표에 있다.
- [x] 1.2 원인을 확인했다. 탭 알약은 채팅 영역 가운데에 절대 위치로 배치되며, 양옆 단추가 차지하는 공간을 고려하지 않는다. 「메시지」 단추가 그 위에 표시되어 겹친 부분의 클릭을 받는다. 겹침이 발생하는 폭은 한국어 761~864px, 영어 761~1046px이다.
- [x] 1.3 열린 PR 가운데 `TopBar` · `TeamLayer` · `MainView`를 수정하는 PR이 없음을 확인했다(`gh pr list` — #140 · #131 · #82 · #6).

## 2. 수정(스펙 `top-tabs` 「머리줄의 탭과 단추는 어느 폭에서도 겹치지 않는다」)

- [x] 2.1 `src/topBarFit.js`(새 파일): `segBounds` · `segRoom` · `segCenter` · `segPlace` — 가운데 배치 → 옆으로 이동 → 스크롤의 세 단계, 단추와의 간격 8px.
- [x] 2.2 `src/components/TopBar.vue`: 휴대폰보다 넓은 화면에서는 머리줄 · 오른쪽 묶음 · Home · 접힌 목록 단추 · 탭의 크기를 `ResizeObserver`로 측정하고, `--seg-from` · `--seg-to` · `--seg-w`와 `.fit` · `.scroll`을 적용한다. CSS `clamp()`로 중심 위치를 가용 공간 안으로 제한한다. 스크롤할 때는 휴대폰과 같은 흐림 효과를 적용하고 선택한 탭이 보이도록 이동한다.
- [x] 2.3 `src/views/MainView.vue`: 접힌 목록 단추(`.lbtn`)를 `provide('topBarAside')`로 전달한다.
- [x] 2.4 `src/appWindow.js` `rowOf`: 스크롤되는 탭 알약은 전체 폭을 측정한다(설치한 앱의 줄바꿈 판단은 유지).
- [x] 2.5 측정 결과를 바탕으로 겹침 해결 방식을 정했다. 가로 스크롤만 사용하고 오른쪽 단추는 아이콘으로 바꾸지 않는다(`design.md` 결정 2).
- [x] 2.6 F-LLT-03의 우회 처리(탭 왼쪽 끝 누르기)를 되돌렸다(`e2e/tests/feature/left-list-width.spec.js` `tapTab`).

## 3. 시험

- [x] 3.1 단위 시험 `server/test/topBarFit.test.js` HTO-U-01~07 — 7/7. `appWindow` · `leftListPlace` · `homeDockPlace` · `docLayout`도 함께 실행했다.
- [x] 3.2 Playwright `e2e/tests/feature/header-tabs.spec.js` F-HTO-00~07(자체 스택) — 수정 후 8/8. 수정 전 코드에서는 6건이 실패했다(`record.md`).
- [x] 3.3 관련 시험: left-list-width(F-LLT-03 되돌림) · top-tabs · home-dock-width · project-thread-delete · office-close-always-visible · compact-composer · stack-plan-share-menu(각각 자체 스택), app-window · doc-layout · home-dismiss · chat-thread-list · 스모크 화면(개발용과 같은 자체 스택) — 결과는 `record.md`.
- [x] 3.4 `vite build`
- [x] 3.5 스크린샷(768 · 800 · 900 · 1000 · 390 · 1280 · 영어 768 · 800 · 문서 옆 1000 · 야간 모드 800, 수정 전 768 · 800 · 영어 768)을 직접 열어 확인했다.

## 4. 문서

- [x] 4.1 스펙 델타 `top-tabs`(ADDED Requirement 1개, 시나리오 9개)
- [x] 4.2 design.md(ADR · 측정 표 · Mermaid 클래스 · 시퀀스)
- [x] 4.3 카탈로그 §150, CHANGELOG
- [x] 4.4 한국어 문서 윤문(codex astra)

## 5. 영상

- [x] 5.1 데모(가나정밀 · 윤가람, 이 작업 트리로 실행한 자체 스택): 가로 800에서 수정 전에는 「프로세스」를 누르면 메신저가 열림 → 수정 후에는 겹침 없이 「프로세스」가 열림, 세로 768 · 영어도 짧게 포함
- [x] 5.2 구현 설명: 문제(슬라이드) → 측정 표 → 수정 내용 → 시험 결과

## 6. 사람이 확인할 사항

- [ ] 6.1 실제 태블릿의 세로 · 가로 화면에서 「프로세스」를 누르면 프로세스 화면이 열리는지
- [ ] 6.2 영어 768 · 800에서 「Processes」가 잘려 보이는 가로 스크롤 방식이 괜찮은지, 아니면 해당 폭에서만 「Messages」 · 「Search」를 아이콘으로 바꿀지(`design.md` 결정 2의 B안)
- [ ] 6.3 한국어 768~880에서 탭 알약이 화면 가운데보다 왼쪽으로 치우친 배치가 괜찮은지
