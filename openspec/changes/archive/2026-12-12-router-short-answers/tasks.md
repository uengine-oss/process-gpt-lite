# 작업 — router-short-answers

대시보드(PO) 요청이다. 기본 길 A 로 진행했다: 곧바로 구현하고, 스펙 델타 · design 은 구현 뒤에 썼다. 끝낸 항목은 체크한다. 시험 ID 옆 괄호는 그 시험이 검증하는 요구 · 시나리오다(스펙 `turn-plan` 델타).

## 1. 서버
- [x] 1.1 `server/lib/agent.js` — 라우터 도구 `reply(answer)`(목록 끝) · `ARG_EN.answer` · `routerToolOffered({reply})` · `replyOffered()`(`typedBy` + 넘긴 것 없음) · `routeTurn({reply})` 시스템 한 줄(파일이 있으면 없음) · `handleTurn` 의 reply 처리(빈 답 → 에이전트, `answeredHere` → `noAgentTurn` 「바로 답」, ack 자리에 답 · `content.front`)
- [x] 1.2 `server/lib/turnPlan.js` — 계획 JSON `talk` · `readPlan` · 보류 `held`(`sendPlan` · `snapshot`) · `answeredHere()` · `runFront` 의 `answered`
- [x] 1.3 `server/config.js` · `server/.env.example` — `PRO_ROUTER_REPLY`(기본 켬, off 면 reply · talk 보류 없음)
- [x] 1.4 화면은 바꾸지 않음(`turn.plan none` · 처리 주체 줄은 원래 있던 길)

## 2. 시험
- [x] 2.1 단위 `server/test/routerShortAnswers.test.js`
  - RSA-U-01 · 02(「파일을 함께 보낸 말은 바로 답하지 않는다」 · 주는 때 · 끄는 스위치 · 「영어 화면」)
  - RSA-U-03(「프로젝트 방에서는 원칙도 함께 읽는다」)
  - RSA-U-04 · 05 · 06(MODIFIED 「짧은 대화로 읽은 말의 계획은 처리 주체를 기다린다」 · 「바로 답한 짧은 대화에는 계획 줄이 없다」)
- [x] 2.2 통합 `server/test/routerShortAnswers.integration.test.js`(실제 DB · 대역 모델 · 대역 deepagents)
  - RSA-I-01(「인사에는 바로 답한다」) · RSA-I-02(「일을 시키는 짧은 말은 에이전트가 맡는다」)
  - RSA-I-03(「짧은 대화로 읽은 말의 계획은 처리 주체를 기다린다」) · RSA-I-04(「프로젝트 방에서는 원칙도 함께 읽는다」)
  - RSA-I-05 · 06(「판단이 빈 답을 주거나 늦다」) · RSA-I-07(「영어 화면」)
- [x] 2.3 Playwright `e2e/tests/feature/router-short-answers.spec.js`(휴대폰 390 밤 · PC 1280 밝은 · 영어, 사진 `e2e/results/`)
  - F-RSA-01(「인사에는 바로 답한다」) · F-RSA-02(「일을 시키는 짧은 말은 에이전트가 맡는다」)
  - F-RSA-03(「감사 인사에 앞의 대화와 맞게 답한다」 · 「바로 답한 짧은 대화에는 계획 줄이 없다」)
  - F-RSA-04(이 대화에 보이는 것에 대한 물음) · F-RSA-05(「영어 화면」)
- [x] 2.4 이웃 회귀: `turnPlan` · `myPcHandoff` · `hitlResume` · `planGuard` · `rules-only-when-meant` · `browser-queue-answers` 단위, `craftIntent` · `agentTurn` 통합
- [x] 2.5 실제 모델 판정 평가 `server/eval/shortAnswers/{cases.json,live.mjs}` — 사례 · 스크립트만 썼다. 실행은 오케스트레이터가 한다. 판정 기준은 잘못 답함 0 · 바로 답함 80% 이상이다. **기준에 못 미치면 병합하지 않거나 `PRO_ROUTER_REPLY=off` 로 내보낸다.**

## 3. 스펙 · 기록
- [x] 3.1 스펙 델타 `turn-plan`(ADDED 1 · MODIFIED 2) · design.md · spec-check
- [x] 3.2 CHANGELOG · e2e/README 180절
- [x] 3.3 영상 두 편(데모 Y_0Q2C5xaZI · 구현 설명 J3xQmyhKsyo, 일부 공개) → record.md 「## 영상」 · 제작 파일 지움
- [x] 3.4 PR #280 · 검수 요청
- [ ] 3.5 아카이브 때: `turn-plan` Purpose 의 「처리 방법 판단」 정의에 「짧은 대화에는 직접 답하기도 한다」를 더한다
