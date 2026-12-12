# 기록 — chat-approval-memory

## 요청

- 2026-12-12 22:16 · 채팅 · 사용자 결정(#282 물을 것 1 — 안 C 「기억 + 거두기 링크」) · 원문은 proposal.md. 유형: 개선. 갈래 A.
- 2026-12-12 · 오케스트레이터 추가 요청: #282 실제 모델 평가 38/42 의 빗나감 둘(CH-01 · PL-03)을 이 change 에서 — 판정 · 스킬을 고치거나 사례의 기대가 틀렸으면 사례를 고치고 까닭을 말하기.

## 진행

- 2026-12-12 · 구현: 입력창 동의 승인도 기억(via chat · id) · 작업 카드의 줄 · 거두기(`DELETE /api/browser/allows/:id` — 그 기억 하나) · 설정 목록에 「채팅으로 승인」 · 한영 사전. #282 의 「그 작업 안에서만」(rememberInTask)은 걷어 냄.
- 2026-12-12 · #282 평가: CH-01 · PL-03 모두 기대가 맞아 판정 쪽을 고침 — 스킬 `carry-on` 질문 · 계획의 `asks` / `asked_for`(`research/carryon-eval-misses.md`).
- 2026-12-12 · 스펙 델타(agent-browser MODIFIED 2, browser-handoff MODIFIED 2, turn-plan MODIFIED 1) · design.md · `openspec validate --strict` 통과.
- 2026-12-12 · 검증 1회차 고칠 것 3 · 경고를 고침: 델타에 남았던 옛 시나리오 둘(「기억은 남지 않아」 · 「줄이 생기지 않고」)을 새 요구에 맞춤 · 체크 칸 문구(「입력창의 답은 체크 칸과 상관없이 켜짐」) · 주소 · 거두기 줄에 `DELETE /api/browser/allows/:id` 와 작업 카드의 줄 · proposal What Changes(작업 카드 · CH-01 · PL-03) · 「지금 실행」의 채팅 승인은 예약의 동의에 남기지 않음(`allowScopes`, 물을 것 1 — 닫힌 쪽, design 결정 4) · 이미 사라진 기억의 거두기는 「이미 거둬졌어요」(404 — F-CAM-03) · design 「다른 길」 그림 둘로 · 머리말 결정 번호 없음.

- 2026-12-12 · 검증 2회차 고칠 것 1: 거둔 뒤의 줄이 실제 상태를 말하게 — 같은 사이트에 남은 기억 줄 수(`left`)에 따라 「다음 지우기는 다시 물어요」 / 「다른 기억 N줄은 남아 있어요」, 이미 사라진 기억은 카드에 `gone` 으로 남김, 다른 사람의 기억은 403 · 그대로.

## 시험

사진: `openspec/specs/agent-browser/e2e/results/cam*.png`(PC 1280 낮 · 밤, 휴대폰 390, 이미 사라진 기억 · 같은 사이트에 남은 기억 — 직접 열어 봄).
- 단위 `server/test/chatApprovalMemory.test.js` CAM-U-01~06 6/6, 이웃(carryOn · delete-intent · browserIntent · notebooklm-gate · i18n-dictionary · turnPlan(단위 · 통합) · hitlResume · browser-queue-review · scheduleLogins) 함께 148/148(검증 4회차 통과 뒤).
- 통합 `server/test/chat-approval-memory.test.js` CAM-I-01 · 02 2/2, `carry-on.test.js` CO 5/5(개발 DB · 실제 Chromium · 가짜 판정 · 가짜 앞단 모델).
- 회귀(Chromium) `browser-queue-answers` · `browser-parallel-tabs` 39/39 — BQ-R-14i 는 origin/main 에서도 실패해 뺌(이 change 와 무관).
- 화면 `e2e/tests/feature/chat-approval-memory.spec.js` F-CAM-01~03 3/3(자체 스택 8985~ · 5385~).
- 실제 모델 평가: 돌리지 않음(오케스트레이터) — `cd server && NODE_PATH=<word-extractor> node eval/carryOn/measure.mjs <env 파일> 2` (#282 의 CH-01 · PL-03 고친 뒤 다시, `research/carryon-eval-misses.md`). 이 change 의 새 평가 스크립트는 없음(채팅 승인의 기억은 판정을 새로 더하지 않음).

## 영상

- 데모(1:14 · 일부 공개 · uEngine): https://youtu.be/znXUVAR8TEk — 「그래」로 승인 → 작업 카드의 한 줄 → 다음 작업은 묻지 않음 → 거두기 → 다시 묻는다. 판정 · 앞단 모델과 브라우저의 손놀림은 시험 대역, 노트북 사이트는 시험용(나레이션 첫 단락 · 설명란). 장면: `openspec/specs/agent-browser/e2e/results/chat-approval-memory-demo-ko-frame-01~04.webp`
- 구현 설명(2:29 · 일부 공개 · uEngine): https://youtu.be/UcZc4suwCpc — 결정 · 구조 · 화면 · 「지금 실행」의 예약 동의 · #282 평가 빗나감 둘 · 시험
- 영상은 검증 2회차 전에 찍었다: 거둔 뒤의 줄 「거뒀어요 · 다음 지우기는 다시 물어요」는 같은 사이트에 남은 기억이 없는 경우(영상 그대로 맞음). 남은 줄이 있을 때의 문구 · 「이미 거둬졌어요」 · 남의 기억 403 은 시험 F-CAM-03 · CAM-U-03 사진으로.
- 제작 파일 삭제 · 2026-12-12 22:59 · 9곳 · 80.8MB

## 승인

## 결정

- (사용자 결정 2026-12-12, 오케스트레이터 전달) 안 C: 채팅 동의도 카드처럼 기억, 결정 기록(작업 카드)에 한 줄 · 거두기(그 기억만), 대상은 내 항목 지우기만.
- 검증 · 2026-12-12 22:31 · 단계 A+B · 고칠 것 3 · 물을 것 1 → 곧바로 구현하는 change — 계획 검토 없이: 고칠 것은 구현자가 고치고, 물을 것은 오케스트레이터가 사용자에게 (verify.md)
- 검증 · 2026-12-12 22:44 · 단계 A+B · 고칠 것 1 · 물을 것 0 → 곧바로 구현하는 change — 계획 검토 없이: 고칠 것은 구현자가 고치고, 물을 것은 오케스트레이터가 사용자에게 (verify.md)
- 검증 · 2026-12-12 22:55 · 단계 A+B · 고칠 것 1 · 물을 것 0 → 곧바로 구현하는 change — 계획 검토 없이: 고칠 것은 구현자가 고치고, 물을 것은 오케스트레이터가 사용자에게 (verify.md)
- 검증 · 2026-12-12 22:57 · 단계 A+B · 통과 (verify.md)

## 검수 요청

- 검수 요청 · 2026-12-12 23:09

## 실제 모델 평가(오케스트레이터가 돌림)

- 결과 · 2026-12-12 23:11 · `eval/carryOn/measure.mjs` n=2 · 빠른 모델 frentis-ai-model · 앞단 claude-sonnet-5-5: **42/42 통과**. 병합된 #282 판은 38/42(CH-01 · PL-03 각 2회 실패) — 이 change 의 choose 스킬 고침과 asks/asked_for 나눔으로 풀림.
