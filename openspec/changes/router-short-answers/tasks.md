# 작업 — router-short-answers

대시보드(PO) 요청이다. 기본 길 A 로 진행했다: 곧바로 구현하고, 스펙 델타 · design 은 구현 뒤에 썼다. 끝낸 항목은 체크한다.

## 1. 서버
- [x] 1.1 `server/lib/agent.js` — 라우터 도구 `reply(answer)`(목록 끝) · `ARG_EN.answer` · `routerToolOffered({reply})` · `replyOffered()`(직접 친 말 · 넘긴 것 없음) · `routeTurn({reply})` 시스템 한 줄(파일이 있으면 없음) · `handleTurn` 의 reply 처리(빈 답 → 에이전트, `answeredHere` → `noAgentTurn` 「바로 답」, ack 자리에 답 · `content.front`)
- [x] 1.2 `server/lib/turnPlan.js` — 계획 JSON `talk` · `readPlan` · 보류 `held`(`sendPlan` · `snapshot`) · `answeredHere()` · `runFront` 의 `answered`
- [x] 1.3 화면은 바꾸지 않음(`turn.plan none` · 처리 주체 줄은 원래 있던 길)

## 2. 시험
- [x] 2.1 단위 `server/test/routerShortAnswers.test.js` RSA-U-01~06
- [x] 2.2 통합 `server/test/routerShortAnswers.integration.test.js` RSA-I-01~07(실제 DB · 대역 모델 · 대역 deepagents)
- [x] 2.3 Playwright `e2e/tests/feature/router-short-answers.spec.js` F-RSA-01~05(휴대폰 390 밤 · PC 1280 밝은 · 영어) · 사진 `e2e/results/`
- [x] 2.4 이웃 회귀: `turnPlan` · `myPcHandoff` · `hitlResume` · `planGuard` · `rules-only-when-meant` · `browser-queue-answers` 단위, `craftIntent` · `agentTurn` 통합
- [x] 2.5 실제 모델 판정 평가 `server/eval/shortAnswers/{cases.json,live.mjs}` — 사례 · 스크립트만, 실행은 오케스트레이터

## 3. 스펙 · 기록
- [x] 3.1 스펙 델타 `turn-plan`(ADDED 1 · MODIFIED 1) · design.md · spec-check
- [x] 3.2 CHANGELOG · e2e/README 180절
- [ ] 3.3 영상 두 편(데모 · 구현 설명, 일부 공개) → record.md 「## 영상」 · 제작 파일 지움
- [ ] 3.4 PR · 검수 요청
