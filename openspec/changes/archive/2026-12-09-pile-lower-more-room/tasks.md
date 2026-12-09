# 작업 — pile-lower-more-room

바로 구현하는 change다(계획 검토용이 아니다). 스펙 델타와 design.md는 구현을 마친 뒤 실제 구현에 맞춰 작성했다. 완료한 항목에 표시했다.

## 1. 지금 모습 확인

- [x] 1.1 #249(`openspec/changes/archive/2026-12-09-composer-plus-menu`)의 design · record에서 높이 측정과 묶음 배치 규칙(PR #119 검토 — `boxTop + 12 + 38 + 10`)을 읽었다.
- [x] 1.2 수정 전 코드(origin/main 5804c1e를 꺼낸 작업 트리, `PLR_BEFORE=1`)에서 새 시험을 실행해 휴대폰 390 · 360의 프로젝트 방 · 채팅에서 대화 높이와 묶음 위치를 측정했다(`plr-00-before-*`).
- [x] 1.3 열린 PR #248 · #250 · #251은 묶음 · 입력창 파일을 수정하지 않는다. 겹치는 곳은 `CHANGELOG.md` · `e2e/README.md`(같은 위치에 추가한 글)뿐이다.

## 2. 구현(스펙 `chat-artifacts` 「좁으면 입력창을 가리지 않는 더미」)

- [x] 2.1 `src/artifactScope.js` `pilePlace`: 알림이 없으면 입력 상자 바로 위(10px)에 놓고, 상자 위에 다른 요소가 있으면 그 위로 한 줄 공간(36px)까지 확보한다. 알림은 표시될 때만 피한다. 상자 바로 위 한 줄이 끝날 위치를 나타내는 `clear`를 반환한다.
- [x] 2.2 `src/components/ChatColumn.vue`: 상자 바로 위 한 줄의 높이(`foot.row`)를 측정하고, `asideClear`로 받은 값을 `--pile-clear`로 설정한다.
- [x] 2.3 `src/components/Composer.vue`: `.agentrow`의 오른쪽 여백을 `max(6px, var(--pile-clear, 0px))`로 설정한다 — 받아쓰기 · 진행 알약은 묶음 왼쪽에서 끝난다.
- [x] 2.4 `src/components/ArtifactStack.vue`: 자체 폭(묶음 · 그 아래 이름 중 넓은 쪽)을 `width`로 알린다. `src/views/MainView.vue`: 그 폭과 `foot.row`를 `pilePlace`에 넘기고 `pileClearAt`을 `ChatColumn`에 전달한다.

## 3. 시험

- [x] 3.1 단위 시험 `server/test/chatArtifacts.test.js` AS-U-05 · 05b(새 값) · PLR-U-01~05(알림 없음 · 진행 알약과 받아쓰기 줄 · 알림 · 상자 위 다른 요소와 자판 · 넓은 화면 유지).
- [x] 3.2 Playwright `e2e/tests/feature/pile-lower-more-room.spec.js` F-PLR-01~07(자체 스택, 가짜 모델 · 가짜 deepagents · 가짜 음성 인식). 수정 전 코드에서 높이 시나리오가 실패하는 것을 확인했다.
- [x] 3.3 관련 시험: chat-artifacts(F-AS-06은 새 위치에 맞게 수정) · stack-plan-share-menu · compact-composer · composer-plus-menu · answer-share-project F-CP-04.
- [x] 3.4 `npx vite build`
- [x] 3.5 화면 사진을 직접 열어 확인했다(휴대폰 390 · 360, 밤 테마, 답변 작성 중 · 알림 · 받아쓰기 · 자판, PC 1280 · 1100).

## 4. 문서

- [x] 4.1 스펙 델타 `chat-artifacts`(수정) — `openspec validate pile-lower-more-room --strict`
- [x] 4.2 design.md(새 배치 규칙 · 전후 높이 표 · 위임 판단 비교 · Mermaid 클래스 · 시퀀스, `check_mermaid.mjs`)
- [x] 4.3 카탈로그 §158, CHANGELOG
- [x] 4.4 한국어 문장 윤문(codex astra)

## 5. 영상

- [x] 5.1 데모(가나정밀 · 윤가람): 휴대폰 프로젝트 방에서 수정 전 · 후 대화 높이 비교, 알림이 뜰 때 묶음이 비키는 모습 — https://youtu.be/wf1wxn0CHpY (0:55)
- [x] 5.2 구현 설명: 문제 → 원인(알림 한 줄 공간) → 새 배치 규칙 → 구성 → 전후 높이 → 시험 — https://youtu.be/3V-cKB6atEg (2:49)
