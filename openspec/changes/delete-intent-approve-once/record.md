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

## 승인

- 2026-12-10T07:58:32+09:00 · proposal · PO · 검토자
- 2026-12-10 · 검증 1차 반영(고칠 것 2): agent-browser 「에이전트가 시작한 작업은 결제 · 보내기 · 게시 · 되돌릴 수 없는 일만 …」 MODIFIED(동의 실행의 바닥 · 「승인은 기억하지 않는다」 · SLC-U-14), 「지금 실행」은 라우터 모델만(낱말 규칙 `wantsRunNow` 걷어 냄 — 조건부 문구 삭제). ⚠️ 반영: 앞단 모델 없으면 체크 없음, 서버가 remember 확인, 줄 상한 6, 여러 대 한계, 다시 하기 작업의 기억, 습관과 겹침, 예전 예약 판정 실패 때 다시 판단, 스펙의 내부 필드 이름 걷기, scheduled-login-consent 「동의는 …」 MODIFIED(할 일 글 · 승인 기억 · 기억 거두기 주소), 설정 목록 시나리오(DIA-U-17 · 18).
- 검증 · 2026-12-10 08:01 · 단계 A+B · 고칠 것 2 · 물을 것 1 → 채팅 요청이라 계획 검토 없이 — 구현자가 고치고, 물을 것은 채팅으로 (verify.md)
- 2026-12-10 · 검증 2차 반영(고칠 것 2): proposal · tasks 의 「지금 실행」을 라우터 모델만으로, 다른 갈래 「차단」 때 승인에서 온 보기만(DIA-U-19). ⚠️ 해지 · 구독 취소도 기억 갈래임을 적음.
- 검증 · 2026-12-10 08:04 · 단계 A+B · 고칠 것 1 · 물을 것 1 → 채팅 요청이라 계획 검토 없이 — 구현자가 고치고, 물을 것은 채팅으로 (verify.md)
- 2026-12-10 · 검증 3차(08:04 · 고칠 것 1 · 물을 것 1) 반영: 승인한 곳마다 기억 범위(채팅 → 사람 × 호스트, 지금 실행 → 사람 × 호스트 + 그 예약, 동의받은 예약 실행 → 그 예약만 읽고 남김), DIA-U-05 를 승인한 곳마다 나눔. 물을 것 1(회사가 직접 정한 「묻기」)은 1~3차 모두 같은 질문 — 사람의 답을 기다리며 구현하지 않고 멈춤.

## 사람이 확인할 것

- (검증 물을 것 1) 회사 관리자가 「지우기 · 되돌릴 수 없는 일」을 직접 「묻기」로 정했는데 사람이 「다음부터 묻지 않기」로 한 번 승인하면 그 뒤로 묻지 않아도 되는가 — 안 A 처음 한 번만(지금 초안 · 건너뛸 때 결정 원장 한 줄) · 안 B 직접 정한 「묻기」는 언제나 묻기(습관과 같은 기준) · 안 C 가드레일 새 항목 「지우기 승인 기억 허용」(기본 허용).
