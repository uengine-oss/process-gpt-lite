# 할 일 — browser-stuck-handoff

곧바로 구현한 change(갈래 A)라 구현 뒤에 정리했다. 시험 ID 는 스펙 델타의 시나리오 · [브라우저 회귀 시험](../../../e2e/browser-stuck-handoff.md)과 같다.

## 0. 조사
- [x] 0.1 녹화(19:52 · 20:13 · 20:20, 사진은 비공개 보관)과 코드 대조 — 판정이 모델 답에만 달림 · 주소마다 한 번 · `shown` 을 읽지 않음 · `moved` 훅 · 고른 CLI 가 판정을 건너뜀 · 멈추기 경로의 차례 대기 · 기다림이 멈추기를 보지 않음 · 할 일 시간을 세는 곳 없음 — design.md Context
- [x] 0.2 모델의 판정 실패 유형(빈 답 finish length · 생각만 · 늦은 답 · 자신 없는 답)을 흉내 낸 모델로 재현 — BSH-U-01 · 02

## 1. 로그인 화면(갈래 1)
- [x] 1.1 `signInForm` — 계정 칸 + 비밀번호 칸(양식 표시 또는 요소 셋 안) — BSH-U-03
- [x] 1.2 `judgeWall`: 확실한 답은 그대로, 답 없음 · 자신 없음이면 로그인 폼을 `login_needed`(via structure, 판정 기록 `structure`) — BSH-U-01 · 02
- [x] 1.3 `wallOn`: 같은 주소라도 로그인 폼이 나타나거나 사라지면 다시 판정
- [x] 1.4 `signInStuck`: 로그인 폼에서 두 번 바뀌지 않거나 되풀이면 「같은 화면」 전에 로그인 흐름, 사이트마다 한 번 · 닫은 사이트는 묻지 않음 — BSH-U-04 · BSH-I-02
- [x] 1.5 내 PC 브라우저(진짜 데스크톱 앱)에서 보관함 요청 카드까지 모델 호출 없이 — BSH-I-01
- [x] 1.6 `browser-vault.test.js` 에 벽 판정 대역(이제 판정이 실패하면 구조가 보관함으로 가므로)

## 2. 「이 PC에서 보기」 뒤 「계속하기」(갈래 2)
- [x] 2.1 `browserRemote.js`: 데스크톱의 `shown` · `hidden` → 드라이버 `shown` · 훅
- [x] 2.2 `browser.js`: 기다리는 작업의 창이 보이면 카드 `pcShown`, 기다림이 끝나면 지움 · `moved` 훅은 기다리는 · 끝난 작업에 「이어서 하는 중」을 말하지 않음 — BSH-I-01(고치기 전 코드로 되돌리면 실패)
- [x] 2.3 PC 작업의 「같은 화면에서 멈춤」 문구 · 이어 갈 때 모델에 `HANDED_BACK` — BSH-I-03
- [x] 2.4 `TaskCard.vue`: 「계속하기」(→ `/api/browser/resume`), PC 로그인 카드의 「로그인 정보 저장」 — F-BSH-01 · 02
- [x] 2.5 `ko-en.json` 「계속하기」 — `i18n-dictionary` 3/3

## 3. 에이전트 실행의 멈추기(갈래 3)
- [x] 3.1 `agent.js stopTurns`: 바로 「멈추는 중」 · 바로 응답(`turnIds`) · deepagents 에 묻기는 뒤에서 한꺼번에 · `STOP_GRACE_MS` 1.5초 뒤 흐름 끊기
- [x] 3.2 `agentBrowser.js follow`: 기다리는 턴(`waiterOf`)을 알고, 멈추기 · 작업의 멈춤에 곧바로 깸 · 그 턴이 기다리던 작업도 `stopTasksOf` 로
- [x] 3.3 멈춘 턴의 `turn.end` 를 프로젝트 폴더 일 전에
- [x] 3.4 `turnPlan.js` stage `stopping` — 끝날 때까지 다른 단계로 덮이지 않음
- [x] 3.5 `ChatColumn.vue`: 「멈추는 중」을 그 턴들의 `turn.end` 까지(최대 15초)
- [x] 3.6 지연 측정 · 시험 — `turnStop.integration.test.js` · `agentBrowserStop.test.js`

## 4. 같은 할 일이 오래 갈 때(갈래 5)
- [x] 4.1 `turnPlan.js`: 할 일의 `since`(같은 글이면 이어 감) · 할 일이 없으면 계획 첫 단계 · `watchStep` → `turn.notice {longStep}` · `PRO_TURN_STEP_NOTICE_MS`
- [x] 4.2 `turnState.js` · `turnView.js` `longStepOf` · `overText`
- [x] 4.3 `TurnProgress.vue` 알림 줄 · 「멈추기」, `ChatColumn.vue` 알약 호박색 점
- [x] 4.4 시험 — `turnLongStep.test.js` · `turnLongStep.integration.test.js`

## 5. 「다시해봐」 — 내 PC 에이전트를 골라 둔 방(갈래 4)
- [x] 5.1 `agent.js taskWordsOf` · `readTaskWords`(기본 길과 같은 판정), `handleTurn({taskRead})` 가 다시 판정하지 않음
- [x] 5.2 `index.js` 메시지 보내기: 고른 CLI · 파일 없음 → `taskWordsOf`, 작업의 말이면 기본 길 — BQ-R-17i

## 6. 시험 · 문서 · 영상
- [x] 6.1 단위 `browser-stuck-handoff.test.js`(BSH-U-01~04), 데스크톱 앱 통합 `browser-stuck-handoff.local.test.js`(BSH-I-01~03), Playwright `browser-stuck-handoff.spec.js`
- [x] 6.2 스펙 델타(browser-handoff · local-agents · turn-plan · agent-browser) · design.md · [브라우저 회귀 시험](../../../e2e/browser-stuck-handoff.md) · `PRO_TURN_STEP_NOTICE_MS` 를 `server/.env.example` · `install/README.md` · `install/docker-compose.yml` 에
- [x] 6.3 회귀 — record.md 「시험 · 결과」
- [x] 6.4 구현 설명 · 데모 영상(record.md 「영상」)
- [x] 6.5 중단 신호 구독 누적 방지(AB-ST-05), 방 전환 시 멈추기 상태 초기화 및 서버 회귀 시험
