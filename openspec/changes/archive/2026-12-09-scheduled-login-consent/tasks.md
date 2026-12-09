# 작업 — scheduled-login-consent

## 0. 검증 · 기록

- [x] 0.1 proposal 의 Capabilities · Impact · 위임 판단, 스펙 델타(새 능력 `scheduled-login-consent`, MODIFIED `agent-browser` · `scheduled-task-run-and-telegram` · `guardrails`), design 초안
- [x] 0.2 `spec-check.sh` 1차 — 고칠 것 2 · 물을 것 1 → 계획 검토로 멈춤
- [x] 0.2a 1차 반영: browser-handoff · agent-browser MODIFIED, 사용자 (다), 오케스트레이터 B3-3, ⚠️ 정리
- [x] 0.2b `spec-check.sh` 2차~6차 — 통과(12-09 22:11), 계획 승인(12-10) 뒤 구현
- [x] 0.3 고치기 전 코드에서 「지금 실행도 읽기 전용」을 기록(F-SLC-00 — `slc-00-before.txt` · `slc-00-before-chat-1280.png` · `slc-00-before-browser.jpg`)

## 1. 동의 저장 · 판정 · 카드 (요구 「…한 번 묻는다」 · 「동의는 그 예약 …에만 붙고」)

- [x] 1.1 스킬 팩 `skills/schedule-login`(기준 · 질문 · 보기 · rules.json) — SLC-U-01 · 02
- [x] 1.2 동의 모듈: 상태(`state.login`) 읽기 · 묻기 · 답 · 허락하기 · 거두기 · 무효 · 다시 묻기(조건부 갱신), 만료 계산, 할 일 지문, 바깥 상한, 회사 범위 목록 — SLC-U-03~09 · 19 · 29
- [x] 1.2a 「묻기」 회사: 카드의 정책 줄 · `guard`, 허락마다 결정 원장 한 줄, 정책 뒤 「묻기」면 다시 묻기 — SLC-U-25 · 26, F-SLC-06
- [x] 1.3 예약을 만든 뒤 묻기(프롬프트 · 스킬 예약, 기다리지 않음), 막혔을 때 안내 칩
- [x] 1.4 주소 `GET /api/schedule-logins` · `POST /api/schedules/:id/login` · `POST /api/schedules/:id/login/revoke`(주인만 · 409 answered · 409 capped)

## 2. 사람 있음 판정 (요구 「사람이 있을 때만 …」 · 「지금 한 번 실행한다」)

- [x] 2.1 채팅의 지금 실행이 그 사람의 메시지(`by`)를 예약 실행에 싣기 — 라우터 모델이 `run_schedule_now` 를 고르고 직접 쓴 말일 때만(낱말 규칙 길은 싣지 않음), 프롬프트 예약 턴 · 스킬 예약 실행 모두 — SLC-U-28
- [x] 2.2 브라우저 작업: `by` 가 있으면 사람의 요청 갈래, 예약의 사이트를 정해 둔 사이트로 — SLC-U-22 · 23

## 3. 동의받은 예약 실행 (요구 「동의가 있는 예약 실행은 …」 · 「되돌릴 수 없는 일은 …」 · 「로그인이 풀렸거나 …」 · 「바깥 상한」)

- [x] 3.1 예약 실행의 브라우저 작업이 동의를 찾고, 서버 프로필 · 보관함 · 서버만 · 동의한 사이트(여럿)에 머물기 · 카드 표시 · 대화(aside) — SLC-U-10~13 · 24, SLC-I-01
- [x] 3.2 동작 판정의 동의 모드(항목 바닥 묻기 · 말 없음 · 의도 판정 없음), 승인 카드 기한 · 알림 · 건너뜀 — SLC-U-14~16, SLC-I-02
- [x] 3.3 로그인 벽 · 로그인 여럿 · 일회용 코드 · 비밀번호 거부에서 멈추고 한 번 알리기 — SLC-U-17 · 18 · 27
- [x] 3.4 가드레일 차단 · 기록, 실행 기록의 `consent` — SLC-U-20 · 21
- [x] 3.5 에이전트가 받는 결과의 안내 · 새 `read_only_why`

## 4. 화면

- [x] 4.1 채팅 칩 `loginAsk`(허락 · 안 함 · 답한 뒤 · 다른 기기 갱신), 작업 카드의 동의 표시 · 승인 카드 기한
- [x] 4.2 설정 › 예약된 작업: 행 표시 · 「내 계정 로그인」 칸(거두기 · 허락하기 · 막은 까닭), 한영 사전, 휴대폰 390 · 밤 테마
- [x] 4.3 `vite build`

## 5. 시험 · 문서

- [x] 5.1 단위 SLC-U-01~33(`server/test/scheduleLogins.test.js` 외)
- [x] 5.2 통합 SLC-I-01~03(`server/test/scheduleLogins.browser.e2e.mjs`): 개발 DB · 실제 Chromium · 대역 「노트 서비스」(로그인 필요)에서 예약 → 동의 → 예약 실행이 보관함 로그인으로 들어가고, 삭제는 승인을 기다린다
- [x] 5.3 Playwright F-SLC-01~06(가나정밀 윤가람 · 대역 노트 서비스, 390 · 1280 · 밤 · 영어 화면), 이웃 시험(agent-browser · browser-intent · vault-wall · guardrails · 예약/루틴 · agenda)
- [x] 5.4 `.env.example` · `install/README.md` 표 · `install/docker-compose.yml`
- [x] 5.5 design.md 를 구현에 맞추고 「결과」, record.md, CHANGELOG 한 줄, `e2e/README.md` §162, `openspec validate --strict`, 다시 `spec-check.sh`
- [x] 5.6 설명 · 데모 영상(대역 사이트임을 밝힘), 데모 계정 행 정리
- 후속 후보(이 변경 밖 — 체크하지 않음): 낱말 규칙 `wantsRunNow` 지름길을 걷어 내고 라우터 판단으로 맞추기(2026-11-21 회귀 시험 · 라우터 평가와 함께)
