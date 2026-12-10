# 작업 — delete-intent-approve-once

## 0. 검증 · 기록
- [x] 0.1 조사(trace) · proposal Capabilities · Impact · 스펙 델타(MODIFIED agent-browser · scheduled-login-consent · guardrails · scheduled-task-run-and-telegram, ADDED 셋) · design 초안
- [x] 0.2 `spec-check.sh` 1~4차(고칠 것 반영 · 물을 것 1 → 사용자가 고른 안 A) — 4차 통과
- [x] 0.3 고치기 전 코드에서 「노트마다 카드」 · 「확인 창 이중 카드」 기록(F-DIA-00)
- [x] 0.4 결정 기록 D-1210-01(process-gpt 결정 기록 가지)

## 1. 판단 차례 · 의도 보기 (agent-browser 「사람이 시킨 일에 포함된 동작…」 · 「되돌릴 수 없는 일은 처음 한 번만 묻는다」)
- [x] 1.1 의도 보기 `by_schedule` · `by_approval`, 범주 말 · 다른 항목 글, 덮는 쪽 · 기록(`covered_by`)
- [x] 1.2 의도 판정의 수준(전부 · 승인에서 온 것만) — 회사 직접 「묻기」 · 「사람이 시킨 동작」 묻기 · 사이트 밖 · 동의 실행의 지우기 쪽 동작만
- [x] 1.3 `consentFloor` 가 바닥 표시를 회사 것만 넘기기 — 확인 창 이중 카드 수정
- [x] 1.4 모델의 `approve`(에이전트 작업) · 첫 지시 · 예약 허락 안내 글

## 2. 승인 기억
- [x] 2.1 `lib/browserAllows.js`(사람 × 회사 × 호스트 × 지우기 — pro_profile.browser_allows, SQL 081) · 주소
- [x] 2.2 예약 기억(`state.login.allow`) · 기억 거두기 주소 · 동의 카드의 할 일(`work`)
- [x] 2.3 승인 카드의 「다음부터 묻지 않기」(TaskCard · ChoiceCard) · `POST /api/choices/:id {remember}` · 작업 줄(`task.allows`)
- [x] 2.4 설정: 예약 동의 칸의 할 일 · 기억된 승인 · 거두기, 브라우저 작업의 지우기 승인 기억 목록 · 작업 기록 「기억된 승인」 · 한영 사전

## 3. 예전 예약 · 지금 실행
- [x] 3.1 동의 없는 예약의 다음 실행에 동의 카드 한 번(`state.loginChecked`) · 읽기만 한 까닭의 길(`readOnlyHow`, 한 · 영)
- [x] 3.2 「지금 실행」 낱말 규칙 `wantsRunNow` 걷어 내기 — 라우터 모델만 · 11-21 문장 라우터 평가(실제 모델) · 떨어지면 도구 설명 · 힌트 고치기 · 11-21 회귀 시험

## 4. 시험 · 스펙 · 기록 · 영상
- [x] 4.1 단위 DIA-U-01~16 · 이웃 시험(agent-browser · browser-intent · browser-habits · guardrails · scheduled-login-consent · vault-wall · agenda · schedules) · `vite build`
- [x] 4.2 통합: 대역 노트 서비스(확인 창) — 첫 카드 → 나머지 · 다음 달 묻지 않음
- [x] 4.3 e2e F-DIA-00~05(PC 1280 · 휴대폰 390 · 밤) · 사진 · e2e/README §164 · CHANGELOG
- [x] 4.4 spec-check 2차(구현에 맞춘 스펙 · design) · `openspec validate --strict`
- [x] 4.5 데모 · 구현 설명 영상 · record.md 「영상」 · 초안 PR → 준비 → 검수 요청
