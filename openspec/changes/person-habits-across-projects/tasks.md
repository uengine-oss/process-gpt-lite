## 1. 내 방식(사람 단위 스킬 · 습관)

- [x] 1.1 `server/lib/personWays.js` — 다른 프로젝트 원칙의 스킬 도구 · 끝낸 작업의 스킬 · 다른 프로젝트의 브라우저 습관을 읽을 때 모음(사람마다 1분), 프로젝트 방만 · 이 방 빼고 · 끈 것 빼고(`forTurn`), 데이터 블록(`waysNote`)
- [x] 1.2 끈 표시 `pro_profile.browser_allows` 갈래 `way_off` — `lib/browserHabitsOwn.js` 의 `readEntries` · `changeEntries`(compare-and-set) 재사용, 새 SQL 없음
- [x] 1.3 앞단 계획(`lib/turnPlan.js frontMessages` · `projectPlanOf`)에 블록과 읽는 법 한 줄
- [x] 1.4 라우터(`lib/agent.js routeTurn`) — 블록은 원칙과 나란히 자료 메시지로, 시스템에는 읽는 법 한 줄
- [x] 1.5 에이전트 메시지(`delegate`) — 원칙 뒤에 블록(그 사람이 친 말의 턴만)
- [x] 1.6 에이전트가 시작한 그 방식의 브라우저 작업 — 그 스킬의 사이트를 사람이 말한 사이트로(가둠, `confinedBy: 'ways'`, `standingSitesOf` · `carrySites`), 떠나기 카드의 말(`lib/browser.js`)
- [x] 1.7 다른 프로젝트의 브라우저 습관을 그 사람의 습관(`ownHabits`)으로
- [x] 1.8 설정 › 습관 「다른 프로젝트에서 익힌 내 방식」(`src/components/PersonWays.vue`) · `GET · PUT /api/person/ways` · 영어 사전

## 2. 모델 게이트웨이 오류

- [x] 2.1 `server/lib/modelErrors.js` — 모양(상태 · 오류 클래스)으로 종류, 사람 말, 가린 첫 줄, 쪽지
- [x] 2.2 `delegate` — `error` 사건을 사람 말로, 작업 기록에 종류 · 상태 · 가린 첫 줄, 지나가는 오류는 같은 대화로 한 번 더(첫 시도의 파일은 함께), `causeOf` 주소 가림

## 3. 시험

- [x] 3.1 단위 `server/test/personWays.test.js` PW-U-01…06
- [x] 3.2 단위 · 통합 `server/test/modelErrors.test.js` ME-U-01 · 02, ME-I-01…04
- [x] 3.3 실제 모델 평가 사례 · 실행기 `server/eval/personWays/`(cases.json · gate.mjs · live.mjs) — 실행은 오케스트레이터가 회사 게이트웨이로(이 change 전과 비교 `--baseline`)
- [x] 3.4 Playwright `e2e/tests/feature/person-habits-across-projects.spec.js` F-PHP-01…05(대역 모델 · NotebookLM 대역 사이트)
- [x] 3.5 회귀 — agentBrowser · agentBrowser-room-rule · browserHabits(Own) · projectNote · retryToAgent · routerShortAnswers · turnPlan · agentTurn

## 4. 스펙 · 설계 · 영상

- [x] 4.1 스펙 델타(project-room · agent-browser · turn-plan) · design.md
- [x] 4.2 spec-check
- [x] 4.3 영상 두 편(데모 · 구현 설명) · record.md 「## 영상」 — 녹화가 찾은 결함 둘은 고치고 F-PHP-04 에 단언
- [x] 4.4 PR #318 · 검수 요청
