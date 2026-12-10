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

- 2026-12-10 · 영상 갈래가 실제 모델로 녹화하며 찾은 결함 둘(「## 영상」 1 · 2)을 고침 — 영상(데모 · 설명)은 고치기 전에 찍은 것이고, 설명 영상의 결함 장면은 「찾은 것」으로 남는다:
  1. 의도 판정 · 「내 항목 지우기인가」 판정에 따로 토큰 한도와 기다림(`PRO_INTENT_MAX_TOKENS` 1,900 · 2,047 이하, `PRO_INTENT_JUDGE_MS` 15초 — `server/.env.example`). 프록시가 낮은 노력으로 돌리는 2,048 아래로 둔다. 다른 판정의 한도(`PRO_JUDGE_OTHER_MAX_TOKENS` 1,000)는 그대로.
  2. 의도 · 기억으로 카드 없이 한 지우기의 바로 다음 누름에도 「확인」 보기(`approvedOnCard` covered) — 확인 창마다 카드가 뜨던 것. DIA-U-21.
  - 실제 모델(앞단 claude-sonnet-5-5 · 빠른 frentis-ai-model, 회사 게이트웨이)로 확인: `server/eval/deleteOnce/live.mjs` 2회 — 카드 없이 가야 할 것 19/20(남은 1회는 기억 0.85 에도 카드 — 안전한 쪽), 카드가 떠야 할 것 6/6(`openspec/specs/agent-browser/e2e/results/dia-live-real-model-1210.txt`). 확인할 때 DB 없이 돌리면 회사 정책을 읽지 못해 모든 항목을 회사가 직접 정한 「묻기」로 보는 것(닫힌 쪽 — 의도 판정이 열리지 않음)을 보고, 시험 스크립트는 회사 기본 정책을 넘긴다.
  - 관찰 3(실제 모델은 「…백업한 뒤 정리한다」를 지우기로 읽음)은 결함이 아니다 — 범주 · 뜻은 모델이 판단한다. F-DIA-01 의 「정리」 전제는 시험용 판정의 것이라고 e2e 파일에 적었다.

- 2026-12-10 · 고친 뒤 다시: 단위(이웃 포함) 151/151, e2e F-DIA-01~05 5/5, NotebookLM 기록 사례 NB-G-15 실제 모델 6/6 · 다시 기록(`openspec/specs/agent-browser/e2e/results/notebooklm-gate-live-1210-nbg15.txt`).

## 승인

- 2026-12-10T07:58:32+09:00 · proposal · PO · 검토자

## 결정

- 2026-12-10 · (검증 물을 것 1) 사용자가 안 A 를 골랐다 — 사용자가 고른 안(오케스트레이터 설명): 「관리자가 직접 묻기로 정했어도 한 번 승인하면 기억함, 원장에 한 줄, 언제나 묻게 하려면 차단」. 사용자 원문 인용이 아니다. 스펙 · design · 결정 기록 D-1210-01 을 안 A 로 맞췄다(건너뛸 때 결정 원장 한 줄, 가드레일 화면 안내 한 줄).
- 검증 · 2026-12-10 08:17 · 단계 A+B · 통과 (verify.md)
- 검증 · 2026-12-10 08:41 · 단계 A+B · 고칠 것 1 · 물을 것 0 → 채팅 요청이라 계획 검토 없이 — 구현자가 고치고, 물을 것은 채팅으로 (verify.md)
- 검증 · 2026-12-10 08:47 · 단계 A+B · 통과 (verify.md)

## 영상

- 다시 찍지 않음 · 2026-12-10 10:33 · 사용자가 고른 안(오케스트레이터 설명 — 「그대로 두기」): 데모 · 설명 영상은 마지막 결함 둘(의도 판정 빈 답 · 확인 창 다시 카드)을 고치기 전에 찍었고, 설명 영상에는 그 결함이 「찾은 것」으로 나온다. 고친 동작은 시험 · 기록(dia-live-real-model-1210.txt · notebooklm-gate-live-1210-nbg15.txt)으로 확인했다.
- 데모(대역 — 노트 서비스 notes.localhost(확인 창 켬)는 시험용 대역 사이트이며, 에이전트 서버(deepagents) · 브라우저를 움직이는 모델 · 판정(첫 판정 · 의도 판정 · 「내 항목 지우기」)은 e2e F-DIA-01~03 과 같은 시험용 대역이다. 화면 · 서버(이 작업 트리의 BFF, 빌드본을 vite preview 로 실행) · 개발 DB · 서버 브라우저 · 보관함은 실제다): https://youtu.be/p90NZXzcvVw (1:36, 일부 공개). 윤가람(가나정밀, 지어낸 사람)이 「매월 1일 … 2개월 넘은 노트 정리해 줘」 예약을 만들고 동의 카드(할 일 줄)를 허락한다 → 예약 실행 중 첫 지우기에만 카드 표시(「이 예약에서는 지우기를 다음부터 묻지 않기」 켬) → 승인 한 번으로 확인 창 · 다음 노트까지 처리 완료(카드 1장) → 다음 달 실행은 카드 0장 → 설정 › 예약된 작업 「기억 거두기」 → 다시 실행하면 첫 지우기에서 다시 묻는다 → 「백업하고 지워 줘」 예약은 카드 0장 → 채팅 「노트 서비스에서 2개월 넘은 노트 지워 줘」도 카드 0장.
- 구현 설명: https://youtu.be/0TCnxePTiqM (2:24, 일부 공개). 문제(F-DIA-00 고치기 전 기록 · 사용자 원문, 슬라이드) → 원인 여섯 가지 → 구성도(effectGate · intentOf · browserAllows · scheduleLogins · agentBrowser · agent.js · 화면) → 판단 순서 · 기억 범위 · 거두는 곳 → 새로 정한 것 · 설계와 달라진 것 표 → 실제 화면(F-DIA-01 · 05 사진 확대) → 시험 결과 · 시험하지 않은 것 → 실제 앞단 모델로 다시 확인한 결함 둘 → 맺음.
- 원본 폴더: `pgpt-pro/demo/product/delete-once-demo-ko/` · `pgpt-pro/demo/explain/`(slug `delete-once`) · `pgpt-pro/demo/product/delete-once-explain-ko/` — 올린 뒤 지웠다(아래 줄).
- 스펙 증거: `openspec/specs/agent-browser/e2e/results/delete-once-demo-ko-frame-01~05.webp`(첫 지우기 카드 · 승인 한 번으로 완료 · 다음 달 실행 카드 없음 · 설정의 기억된 승인 · 채팅 「지워 줘」), 화면 시험 사진 `dia-0*-*.png`(F-DIA-00~05, PC 1280 · 휴대폰 390 밤 — 다시 돌리지 않고 12-10 결과를 직접 열어 봤다. 휴대폰 카드 사진에서는 카드 첫 줄이 위 메뉴에 조금 가려져 있다).
- 데모 판(최종 5판 rec/run.json): 첫 실행 카드 1장 · 지운 노트 n2 · n3 / 다음 달 실행 0장 / 거둔 뒤 실행은 두 번 물음(화면 밖에서 취소) · 지운 노트 없음 / 「백업하고 지워 줘」 0장 · 남은 노트 「주간 회의 메모」 / 채팅 0장, 화면 오류 0. 계정 pro-rt-delete-once-a@uengine.org · 회사 del-once-demo — 녹화가 끝난 뒤 예약 · 메시지 · 대화 · 보관함 · browser_allows · 알림 행을 지웠다(e2e afterAll 과 같게, 사용자 행은 남김).
- 녹화 중 찾은 결함 — 고치지 않고 보고한다. 1~4판에서는 회사 게이트웨이의 실제 모델(운영과 같게 앞단 claude-sonnet-5-5 · 빠른 frentis-ai-model, 기본값)로 판정했다:
  1. 의도 판정이 답변 한도에 걸려 잘린다. 할 일에 지우기가 없는 예약(「…백업한다」)의 첫 지우기와, 기억으로 처리할 둘째 노트의 의도 질문이 `finish_reason: length`(1,000 토큰을 생각에 다 쓰고 빈 답)로 끝났다 — 같은 질문을 다시 물어도 3/3. 판정이 오지 않으면 닫힌 쪽(카드)으로 가므로, 「다음부터 묻지 않기」로 승인해도 둘째 노트에서 카드가 다시 떴다(2 · 3판). 답변 한도를 1,900 토큰으로 올리면 답하지만(by_approval 0.85 · outside 0.90), 1,163~1,555 토큰 · 7~9.1초가 걸려 대기 한도인 8초(`PRO_GATE_JUDGE_MS`)도 넘는다(`server/lib/judge.js` OTHER_TOKENS 1000, `server/lib/browser.js` intentMs).
  2. 기억으로 넘은 지우기의 사이트 확인 창에서 카드가 다시 뜬다. 「확인」(`confirm`) 보기는 카드에서 승인한 직후(`approvedOnCard`)에만 주어진다. 그래서 기억(by_approval)으로 진행한 둘째 노트 「삭제」 뒤의 「「견적 비교(8월)」 노트를 영구적으로 삭제할까요?」에는 보기가 by_approval · outside 뿐이고, 실제 모델은 outside 0.80(temperature 0, 다시 물어도 같음)으로 판정해 카드를 띄웠다(4판 — 판정 한도를 1,900 토큰 · 15초로 올린 판). e2e 의 시험용 판정은 확인 창에 by_approval 0.9 를 주어 이 경로를 검증하지 못했다. 확인 창이 있는 사이트(NotebookLM 포함)에서는 다음 달 실행에서도 노트마다 확인 창 카드가 뜰 수 있다.
  3. (관찰) 실제 모델은 할 일 「…백업한 뒤 정리한다」를 지우기를 지시한 것으로 읽었다(by_schedule 0.90~0.95, 1판). 그 예약은 처음부터 묻지 않는다 — F-DIA-01 의 전제(「정리」는 지우기를 말하지 않음)는 시험용 판정에서만 맞다.
  그래서 최종 데모는 e2e 와 같은 시험용 판정으로 찍었다(나레이션 첫 절 · 설명란에 밝힘).
- 제작 파일 삭제 · 2026-12-10 09:39 · 지운 곳 11곳(데모 · 설명 업로드 폴더, explain 의 diagrams · extra · narration · preview · out · scripts, 업로드 화면 사진, 녹화용 빌드, 녹화 기록 · 판정 기록) · 약 156 MB

## 영상 요청

- 영상 · 2026-12-10 08:51 · 만드는 중 · 에이전트가 녹화
- 검증 · 2026-12-10 10:13 · 단계 A+B · 통과 (verify.md)

## 검수 요청

- 검수 요청 · 2026-12-10 10:15
