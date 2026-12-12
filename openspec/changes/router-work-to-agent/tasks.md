# 작업 — router-work-to-agent

채팅(PO) 요청 · 결함 수정이다. 기본 길 A 로 진행했다: 곧바로 구현하고, 스펙 델타 · design 은 구현 뒤에 썼다. 고치는 change 는 `lite/router-short-answers`(#280)다. 시험 ID 옆 괄호는 그 시험이 검증하는 요구 · 시나리오다(스펙 `turn-plan` 델타).

## 1. 서버
- [x] 1.1 `server/lib/shortAnswer.js`(새로 만듦) — REPLY_KINDS · TALK_BAR(0.7) · TALK_MS(6초) · 두 번째 읽기 readTalk(judge — 판정 서버, 없으면 빠른 모델) · replyVerdict
- [x] 1.2 `server/lib/agent.js` — reply 도구 kind 먼저(대화 다섯 + work) · 설명 · answer 설명 · 시스템 한 줄, handleTurn 에서 두 번째 읽기를 라우터와 나란히, replyVerdict 로 막히면 에이전트(라우터의 글은 쓰지 않음)
- [x] 1.3 `server/lib/turnPlan.js` — 앞단 계획의 talk 정의(보이는 글에 대한 일은 talk 아님)

## 2. 시험
- [x] 2.1 단위 `server/test/routerWorkToAgent.test.js` RWA-U-01~04(「처리 방법 판단이 스스로 일이라고 밝힌다」 · 「두 번째 읽기를 얻지 못한다」 · 계약 · talk 정의), #280 단위의 계약 단언 갱신
- [x] 2.2 통합 `server/test/routerWorkToAgent.integration.test.js` RWA-I-01~05(「보이는 글을 두고 하는 짧은 일은 에이전트가 맡는다」 · 여러 말 · 「스스로 일이라고 밝힌다」 · 「보이는 사실을 묻는 말은 바로 답한다」 · 「두 번째 읽기를 얻지 못한다」), #280 통합의 대역(kind · 판정) 갱신
- [x] 2.3 Playwright `e2e/tests/feature/router-short-answers.spec.js` F-RWA-01 · 02(휴대폰 390 밤 · PC 1280) + F-RSA-01~05 회귀, 사진 `e2e/results/`
- [x] 2.4 이웃 회귀: turnPlan · myPcHandoff · hitlResume · planGuard · rules-only-when-meant 단위, routerShortAnswers · craftIntent 통합
- [x] 2.5 실제 모델 평가 `server/eval/shortAnswers` — 사례 15 추가(보이는 글에 대한 짧은 일 12 · 보이는 사실 물음 3), 문 전체로 판정 · 라우터 혼자의 수 따로. 실행은 오케스트레이터(`cd server && NODE_PATH=<word-extractor> node eval/shortAnswers/live.mjs <env 파일> 2 --front`), 기준 잘못 답함 0 · 바로 답함 80% 이상

## 3. 스펙 · 기록
- [x] 3.1 스펙 델타 `turn-plan`(MODIFIED 2) · design.md · spec-check
- [x] 3.2 CHANGELOG · e2e/README 182절
- [x] 3.3 영상 두 편(데모 4EElvO-pZnU · 구현 설명 SRmLvWf9KnM, 일부 공개) → record.md 「## 영상」 · 제작 파일 지움
- [x] 3.4 PR #283 · 검수 요청
