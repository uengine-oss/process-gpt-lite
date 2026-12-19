# 작업 — router-quick-knowledge-answers

대시보드(PO) 요청이고 「같은 문제 다시」(고치는 change `lite/router-short-answers`)다. 기본 길 A 로 진행했다: 곧바로 구현하고, 스펙 델타 · design 은 구현 뒤에 썼다. 시험 ID 옆 괄호는 그 시험이 검증하는 요구 · 시나리오다(스펙 `turn-plan` 델타).

## 1. 경계 — 스킬
- [x] 1.1 `skills/quick-answer/` — SKILL.md(기준 글: 바로 답 셋 · 일 · 애매하면 일 · 판정표 · 쓰기 · 남기는 것) · rules.json(minHere 0.7 · readMs 6000 · 보기 ko/en · 쓰기 한도) · prompts/read · answer(-en)
- [x] 1.2 `server/lib/shortAnswer.js` — 스킬로 읽기(talk · knowledge · room(자료가 있을 때만) · work, 자료 목록, 세 보기의 합 · kind), `quickVerdict` · `readLine`, 문턱 · 기다림은 스킬(설정이 앞섬 — `server/config.js` · `.env.example`)

## 2. 바로 답 쓰기 · 「더 깊게」
- [x] 2.1 `server/lib/quickAnswer.js` — 이 방의 자료(`materialsOf` · `materialTexts`, 읽을 수 있는 사람만), `writeQuick`(앞단 모델 · 흘려 보냄 · 한도), `quickContent` · `takeDeeper`(한 번 · 방에 알림) · `deeperText`
- [x] 2.2 `server/lib/agent.js` — 곁의 읽기에 자료 목록, 라우터 뒤 `quickVerdict` → `quickTurn`(answeredHere → 쓰기 → noAgentTurn → 답), 한 글자도 못 쓰면 에이전트, `deeper` 는 차지하면 곧바로 에이전트(fresh)
- [x] 2.3 `server/lib/llm.js chatStream` — maxTokens · temperature · effort · finish
- [x] 2.4 `server/lib/turnPlan.js` — 앞단 계획 talk 정의(아는 것 · 자료 질문도 처리 주체를 기다림)
- [x] 2.5 `server/index.js` — POST messages `deeper`, 화면 `src/components/Message.vue`(단추 · 맡겼어요) · `src/stores/app.js`(send deeper) · `src/i18n/ko-en.json`

## 3. 시험
- [x] 3.1 단위 `server/test/quickAnswer.test.js` QKA-U-01~09(스킬 · 읽기 · quickVerdict · 쓰기 메시지 · writeQuick · 이 방의 자료 · 서버 한도 · 「더 깊게」 · chatStream)
- [x] 3.2 통합 `server/test/quickAnswer.integration.test.js` QKA-I-01~12(「개념 · 비교 질문에 곧바로 답한다」 · 「보고서 · 출처를 원하면 일이다」 · 「더 깊게 조사해 달라고 누른다」 · 「이 방의 자료를 읽기만 하면 되는 질문에 곧바로 답한다」 · 「바로 답 쓰기가 실패한다」 · 「대화인데 처리 방법 판단이 맡긴다고 답한다」 · 「처리 방법 판단이 도구를 고른다」 · 「영어 화면」 · 「처리 방법 판단이 늦지만 아는 것으로 답할 질문이다」 · 「바로 답을 쓰다 끊긴다」 · 「바로 답을 쓰는 동안 멈춘다」 · 「자료의 글을 하나도 읽지 못한다」 · 「이 앱의 사용법을 묻는 말은 에이전트가 맡는다」)
- [x] 3.3 회귀: routerShortAnswers · routerWorkToAgent(단위 · 통합, 바뀐 계약의 단언 갱신) · turnPlan · routerFallback 단위, 이웃 통합(turnPlan · agentTurn · hitlResume · craftIntent · projectPlan · turnStop …)
- [x] 3.4 Playwright `e2e/tests/feature/router-quick-knowledge.spec.js` F-QKA-01~05(휴대폰 390 밤 · PC 1280 밝은 · 프로젝트 방 · 영어), 사진 `e2e/results/`
- [x] 3.5 판정 사례 `server/eval/shortAnswers/cases.json` +36(아는 것 13 · 진짜 일 11 · 이 방의 자료 4 · 1회차 뒤 이 앱 사용법 4 · 회사 사실 1 · 일반 도구 대조군 2 · 보이지 않는 사실 1), `gate.mjs`(운영과 같은 문 · 예전 문 나란히), `live.mjs --baseline`
- [x] 3.6 실제 모델 평가(1회차 12-19 미달 — 잘못 답함 2/82 → service 보기 · 사례 고침, 2회차 12-19 통과 — 바로 답함 68/68 · 잘못 답함 0/94 · 아는 것 · 자료 34/34) — 오케스트레이터가 회사 게이트웨이로: `cd server && NODE_PATH=<word-extractor> QUICK_ANSWER_EVAL=1 QUICK_ANSWER_EVAL_RUNS=2 node --test test/quickAnswer.test.js` (기준 잘못 답함 0 · 바로 답함 80% 이상)

## 4. 스펙 · 기록
- [x] 4.1 스펙 델타 `turn-plan`(ADDED 1 · MODIFIED 3) · design.md · spec-check
- [x] 4.2 영상 두 편 → record.md 「## 영상」(데모 PyTCKj4cG3E · 구현 설명 7q2JK1AdI3Q, 일부 공개 · 제작 파일 지움)
- [x] 4.3 PR #316 · 검수 요청
