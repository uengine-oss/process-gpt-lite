# 기록 — delete-intent-approve-once

## 요청

- 2026-12-10 07:41 · 채팅 · 원문은 proposal.md 「요청」. 유형: 결함 수정(scheduled-login-consent 의 같은 문제 다시).

## 조사

12-10 origin/main(9b805aa0) 기준(파일:줄은 그 판).
- 처음(말에 삭제 없음): 묻는다 — `browser.js` keyModes irreversible=ask(1367) → effectDecision approve(1381) → 카드(3843).
- 같은 작업의 다음 삭제: 묻는다 — 승인은 그 동작 + 바로 다음 확인 하나(approvedOnCard 1092–1097, closePicks 1153–1158).
- 의도 분명(「…지워 줘」): 대개 묻지 않는다(asked → auto, by_words 1030). 범주 말은 other_item(1026) 카드, 회사 직접 묻기(1331), 모델 자체 approve(2129)는 예외.
- 습관: 프로젝트 방 · 사람 있는 작업에만(1033 · 1135 · 1213 · 3766–3781).
- 예약 · 동의 있음: 언제나 묻는다 — consentFloor(3593–3598) explicit, 사람 말 없음(3691), 의도 없음(3699), 기한 카드 12h(3607–3630).
- 예약 · 동의 없음(#257 이전): 읽기 전용 — scheduleLogins.js:316 none, 다시 묻기는 expired · changed · policy 뿐(291–325).
- 지금 실행: wantsRunNow(agent.js:1171–1175, scheduleIntent.js:9–22) 길은 by 없음 → 사람이 없는 실행.
- 결함: 동의 실행의 확인 창 이중 카드(3597 → 1331 → 3766), 모델 자체 approve(2129, 4152–4173, agentBrowser.js:271–272).
- 운영 앞단 모델: process-gpt-k8s `deployments/process-gpt-lite.yaml` PRO_LLM_FRONT_MODEL=claude-sonnet-5-5(fast frentis-ai-model).

## 겹침 · 병합 순서

- SQL 은 081 을 쓴다(작업 트리 skill-fork-lifecycle 이 080). e2e 카탈로그는 §164(§163 artifact-popup-taller).

## 진행

- 2026-12-10 · 조사 · 스펙 델타(MODIFIED agent-browser · scheduled-login-consent(이름 바꿈 1) · guardrails · scheduled-task-run-and-telegram, ADDED agent-browser 2 · scheduled-login-consent 1) · design 초안 · tasks. `openspec validate --strict` 통과.
- 검증 · 2026-12-10 07:56 · 단계 A+B · 고칠 것 2 · 물을 것 1 → 채팅 요청이라 계획 검토 없이 — 구현자가 고치고, 물을 것은 채팅으로 (verify.md)
- 2026-12-10 · 검증 1차 반영(고칠 것 2): agent-browser 「에이전트가 시작한 작업은 결제 · 보내기 · 게시 · 되돌릴 수 없는 일만 …」 MODIFIED(동의 실행의 바닥 · 「승인은 기억하지 않는다」 · SLC-U-14), 「지금 실행」은 라우터 모델만(낱말 규칙 `wantsRunNow` 걷어 냄 — 조건부 문구 삭제). ⚠️ 반영: 앞단 모델 없으면 체크 없음, 서버가 remember 확인, 줄 상한 6, 여러 대 한계, 다시 하기 작업의 기억, 습관과 겹침, 예전 예약 판정 실패 때 다시 판단, 스펙의 내부 필드 이름 걷기, scheduled-login-consent 「동의는 …」 MODIFIED(할 일 글 · 승인 기억 · 기억 거두기 주소), 설정 목록 시나리오(DIA-U-17 · 18).
- 검증 · 2026-12-10 08:01 · 단계 A+B · 고칠 것 2 · 물을 것 1 → 채팅 요청이라 계획 검토 없이 — 구현자가 고치고, 물을 것은 채팅으로 (verify.md)
- 2026-12-10 · 검증 2차 반영(고칠 것 2): proposal · tasks 의 「지금 실행」을 라우터 모델만으로, 다른 갈래 「차단」 때 승인에서 온 보기만(DIA-U-19). ⚠️ 해지 · 구독 취소도 기억 갈래임을 적음.
- 검증 · 2026-12-10 08:04 · 단계 A+B · 고칠 것 1 · 물을 것 1 → 채팅 요청이라 계획 검토 없이 — 구현자가 고치고, 물을 것은 채팅으로 (verify.md)
- 2026-12-10 · 검증 3차(08:04 · 고칠 것 1 · 물을 것 1) 반영: 승인한 곳마다 기억 범위(채팅 → 사람 × 호스트, 지금 실행 → 사람 × 호스트 + 그 예약, 동의받은 예약 실행 → 그 예약만 읽고 남김), DIA-U-05 를 승인한 곳마다 나눔. 물을 것 1(회사가 직접 정한 「묻기」)은 1~3차 모두 같은 질문 — 사람의 답을 기다리며 구현하지 않고 멈춤.
- 2026-12-10 · 사용자가 안 A 를 고름(오케스트레이터 설명) → 스펙 · design · 결정 기록 맞춤. 결정 기록 가지 `docs/decisions-1210-delete-intent` push · process-gpt 초안 PR #46.
- 검증 · 2026-12-10 · 4차 통과(구현 전).
- 2026-12-10 · 고치기 전 기록(F-DIA-00, 구현 전 코드의 스냅숏 작업 트리에서): 동의받은 예약 실행 「노트 백업 삭제」(할 일에 「지운다」) — 노트 2개에 승인 카드 4장(삭제 · 확인 창 「삭제」마다), 의도 판정 0번. `openspec/specs/agent-browser/e2e/results/dia-00-before.txt` · `dia-00-before-first-card-1280.png` · `dia-00-before-confirm-card-1280.png`.
- 2026-12-10 · 구현: 판단 차례(의도 보기 `by_schedule` · `by_approval`, 수준 전부/승인에서 온 것만), 동의 실행 바닥이 회사의 직접 「묻기」만 넘김(확인 창 이중 카드), 모델 approve(에이전트 작업은 카드 없이 `BY_GATE`), 승인 기억(같은 작업 · 예약 동의 · 사람 × 회사 × 호스트 — `lib/browserAllows.js` · SQL 081), 카드의 「다음부터 묻지 않기」(서버가 띄운 카드에서만 듣기), 회사 직접 「묻기」를 기억으로 넘을 때 결정 원장 한 줄, 예전 예약 다음 실행에 동의 카드(`askLater`) · 읽기만 한 까닭에 설정 길(`readOnlyHow` · `read_only_how`), 낱말 규칙 `wantsRunNow` 걷어 냄, 설정 · 작업 기록 · 가드레일 안내 · 한영 사전.
- 2026-12-10 · 라우터 평가(실제 빠른 모델 · 문장마다 2번): 26/26 — `openspec/specs/scheduled-task-run-and-telegram/e2e/results/router-run-now-1210.txt`. 1차 24/26 은 「이 스크립트 먼저 실행해 봐」가 가리킬 스크립트가 대화에 없던 사례였다(도구 설명만 고쳐서는 그대로, 사례를 실제처럼 고쳐 통과).
- 2026-12-10 · 단위: `server/test/delete-intent.test.js` DIA-U-01~19 · DIA-I-01 18/18. 이웃(scheduleLogins · browserIntent · browserHabits · guardrails · notebooklm-gate · mobile-review-1121 · agentBrowser-room-rule) 128/128 — 바뀐 기대(의도 보기 둘 · intentOf 필드 둘 · 범위 문구 · 11-21 낱말 규칙 시험을 라우터 평가로) 반영.

- 검증 · 구현 뒤 5차(08:41) 고칠 것 1(승인 기억은 내 항목 지우기에만 — 해지 · 계정 카드에 체크가 붙을 수 있었다) → 「다음부터 묻지 않기」 앞에 앞단 모델의 「내 항목 지우기인가」 판정(`readOwnRemoval`, 0.7 · 0.15, 오지 않으면 체크 없음)과 승인 기억 보기에 「해지 · 구독 끝내기는 아님」을 더함(DIA-U-20). 6차(08:47) 통과.
- 2026-12-10 · 시험(사진은 `openspec/specs/agent-browser/e2e/results/dia-*`):
  - 단위 `server/test/delete-intent.test.js` DIA-U-01~20 · DIA-I-01 19/19, 이웃(scheduleLogins · browserIntent · browserHabits · guardrails · notebooklm-gate · mobile-review-1121 · agentBrowser-room-rule · i18n-dictionary) 150/150. 바뀐 기대: 의도 보기 둘 · intentOf 필드 둘 · 범위 문구 · 11-21 낱말 규칙 시험을 라우터 평가로 · 시험의 가짜 판정이 「내 항목 지우기인가」 질문을 세지 않게.
  - e2e F-DIA-01~05 5/5(대역 노트 서비스 확인 창 켬 · 가짜 판정 · 가짜 deepagents) — F-DIA-01: 첫 실행 카드 1장(「이 예약에서는 지우기를 다음부터 묻지 않기」) → 오래된 노트 둘 지움 · 확인 창 카드 없음, 다음 달 실행 카드 0장, 「기억 거두기」 뒤 실행은 다시 묻고 거절하면 지우지 않음. F-DIA-02 할 일이 시키는 지우기 카드 0장 · 3일 된 노트 남음. F-DIA-03 채팅 「2개월 넘은 노트 지워 줘」 카드 0장. F-DIA-04 예전 예약 읽기만 + 설정 길 + 동의 카드 한 번(두 번째 실행에도 1장). F-DIA-05 「노트 정리 지금 바로 실행해 봐」 사람이 있는 실행(기한 없는 카드) · 사람 기억 설정 목록 · 거두기. 테스트 자체의 결함 셋(휴대폰의 대화 주소는 「채팅」 탭부터 · 다른 체크아웃의 보관함 키 · 응답 모양)을 고친 뒤 통과.
  - `vite build` 통과. 라우터 평가 26/26.

## 승인

- 2026-12-10T07:58:32+09:00 · proposal · PO · 검토자

## 결정

- 2026-12-10 · (검증 물을 것 1) 사용자가 안 A 를 골랐다 — 사용자가 고른 안(오케스트레이터 설명): 「관리자가 직접 묻기로 정했어도 한 번 승인하면 기억함, 원장에 한 줄, 언제나 묻게 하려면 차단」. 사용자 원문 인용이 아니다. 스펙 · design · 결정 기록 D-1210-01 을 안 A 로 맞췄다(건너뛸 때 결정 원장 한 줄, 가드레일 화면 안내 한 줄).
- 검증 · 2026-12-10 08:17 · 단계 A+B · 통과 (verify.md)
- 검증 · 2026-12-10 08:41 · 단계 A+B · 고칠 것 1 · 물을 것 0 → 채팅 요청이라 계획 검토 없이 — 구현자가 고치고, 물을 것은 채팅으로 (verify.md)
- 검증 · 2026-12-10 08:47 · 단계 A+B · 통과 (verify.md)
