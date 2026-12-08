# 작업 — project-panel-files-room

바로 구현하는 변경이다(계획 검토 단계가 아니다). 스펙 변경분과 design.md는 구현한 내용에 맞춰 썼다. 끝낸 항목은 표시한다.

## 1. 확인

- [x] 1.1 패널 구조 확인 — `ArtifactList.vue`는 세로 flex 상자이고 산출물 줄만 `flex: 1`, 세 칸은 `flex: none`. 묶음 상자(`ArtifactStack.vue`)는 상자 전체가 스크롤된다
- [x] 1.2 접힘을 기억하는 기존 방식 확인 — `readFolded · saveFolded`(`pgl-artifact-list`), `readView · saveView`(`pgl-artifact-view`) → 같은 방식으로 `src/panelFolds.js`
- [x] 1.3 목록이 나오는 폭 확인 — 왼쪽 칸 420 + 목록 300 + 채팅 592 = 1312px. 1280×800은 묶음 상자라서 높이는 1440 · 1728 폭에서 잰다(design 「짐작과 다른 점 1」)
- [x] 1.4 「사람」 안내 중 하나는 `project-room` 스펙 문구임을 확인 → 문구는 그대로 두고 ⓘ로 접음, 스펙 수정(design 결정 5)
- [x] 1.5 고치기 전 코드(origin/main `09ad5da1`)에서 같은 방을 쟀다 — 1440×800에서 0줄(화면 대역 BFF, `ppf-standin-before-1440x800.png`)
- [x] 1.6 고치기 전 코드에서 Playwright F-PPF-01 실패 기록 — origin/main `09ad5da1` 작업 트리에서 1440×800 0줄 · 1440×900 2줄 · 1728×1117 6줄(`project-panel-files-room-before.txt`)

## 2. 구현

- [x] 2.1 `src/panelFolds.js` — 기본값 · 저장 · 머리 누르기 · 「크게 보기」 · 높이 규칙(`autoFolds`)을 순수 함수로
- [x] 2.2 `stores/app.js` — `panelFolds` · `panelAuto`, `setPanelFold` · `toggleBigFiles` · `setPanelNotes`
- [x] 2.3 `ArtifactList.vue` — 원칙 머리(접으면 목적 한 줄), 「크게 보기」(`aria-pressed`), 높이 재기(`ResizeObserver` · 창 크기 · 방 바뀜)
- [x] 2.4 `ProjectMilestones.vue` — 머리(접으면 다음 날짜), 「더하기」는 펼쳤을 때만, 「마일스톤 보기」는 접힌 칸을 펼침
- [x] 2.5 `ProjectMembers.vue` — 머리(접으면 얼굴 요약, 「대화방」은 아이콘만, 「초대」 그대로), ⓘ로 안내 접기
- [x] 2.6 `Icon.vue` `info`, 영문 사전 새 문구 4개
- [x] 2.7 화면 대역으로 확인 — 머리가 두 줄로 나뉘고 얼굴이 반만 보이는 문제를 찾아 고침(사람 머리가 「사\n람」으로 줄이 나뉘던 것, 셋째 얼굴이 반만 보이던 것)

## 3. 시험 · 스펙 · 기록

- [x] 3.1 단위 PPF-U-01~07(`server/test/panelFolds.test.js`, 7/7), `i18n-dictionary` · `chatArtifacts` 함께 20/20
- [x] 3.2 Playwright F-PPF-01~09 작성(`e2e/tests/feature/project-panel-files-room.spec.js`)
- [x] 3.3 Playwright F-PPF-01~09 실행 · 사진(1440×800 · 1728×1117 · 밤 · 1280 묶음 상자 · 휴대폰 390) — 9/9. 처음 실행의 F-PPF-09 실패(5줄)는 규칙대로의 결과라 시험 기대값과 스펙 시나리오를 고침
- [x] 3.4 관련 묶음 회귀 시험 — F-PM 9/9 · F-PFH 13/13 · F-PMS 10/10 · F-ME 7/7 · F-SPL-01~03 · 05~07 9/9(F-SPL-04 · 08은 main 에서도 실패). `project-members.spec.js` · `project-folder-handover.spec.js`는 사람 칸을 펼친 채 시작하게 고침
- [x] 3.5 `npx vite build` 통과
- [x] 3.6 스펙 변경분 `chat-artifacts`(추가 1) · `project-room`(수정 1), `openspec validate --strict` 통과
- [x] 3.7 design.md(높이별 줄 수 표, 고른 방식 · 고르지 않은 방식, 구조 · 흐름 그림 — `check_mermaid` 2/2), CHANGELOG, e2e/README §149
- [x] 3.8 데모 영상 https://youtu.be/JSyFOBvIj4E (1:04) · 구현 설명 https://youtu.be/_E6y_vFTUuE (2:54), 일부 공개 → record.md 「## 영상」, 제작 파일은 올린 뒤 지움
