# 기록 — chat-approval-memory

## 요청

- 2026-12-12 22:16 · 채팅 · 사용자 결정(#282 물을 것 1 — 안 C 「기억 + 거두기 링크」) · 원문은 proposal.md. 유형: 개선. 갈래 A.
- 2026-12-12 · 오케스트레이터 추가 요청: #282 실제 모델 평가 38/42 의 빗나감 둘(CH-01 · PL-03)을 이 change 에서 — 판정 · 스킬을 고치거나 사례의 기대가 틀렸으면 사례를 고치고 까닭을 말하기.

## 진행

- 2026-12-12 · 구현: 입력창 동의 승인도 기억(via chat · id) · 작업 카드의 줄 · 거두기(`DELETE /api/browser/allows/:id` — 그 기억 하나) · 설정 목록에 「채팅으로 승인」 · 한영 사전. #282 의 「그 작업 안에서만」(rememberInTask)은 걷어 냄.
- 2026-12-12 · #282 평가: CH-01 · PL-03 모두 기대가 맞아 판정 쪽을 고침 — 스킬 `carry-on` 질문 · 계획의 `asks` / `asked_for`(`research/carryon-eval-misses.md`).
- 2026-12-12 · 스펙 델타(agent-browser MODIFIED 2, browser-handoff MODIFIED 2, turn-plan MODIFIED 1) · design.md · `openspec validate --strict` 통과.

## 시험

사진: `openspec/specs/agent-browser/e2e/results/cam*.png`(PC 1280 낮 · 밤, 휴대폰 390 — 직접 열어 봄).
- 단위 `server/test/chatApprovalMemory.test.js` CAM-U-01~05 5/5, 이웃(carryOn · delete-intent · browserIntent · notebooklm-gate · i18n-dictionary · turnPlan(단위 · 통합) · hitlResume · browser-queue-review · scheduleLogins) 함께 147/147.
- 통합 `server/test/chat-approval-memory.test.js` CAM-I-01 · 02 2/2, `carry-on.test.js` CO 5/5(개발 DB · 실제 Chromium · 가짜 판정 · 가짜 앞단 모델).
- 화면 `e2e/tests/feature/chat-approval-memory.spec.js` F-CAM-01 · 02 2/2(자체 스택 8985~ · 5385~).
- 실제 모델 평가: 돌리지 않음 — 아래 명령.

## 승인

## 결정

- (사용자 결정 2026-12-12, 오케스트레이터 전달) 안 C: 채팅 동의도 카드처럼 기억, 결정 기록(작업 카드)에 한 줄 · 거두기(그 기억만), 대상은 내 항목 지우기만.
