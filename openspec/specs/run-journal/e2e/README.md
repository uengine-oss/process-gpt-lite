# 시험과 증거 — 작업 기록

## 서버 (실제 로컬 DB, SQL 072 적용)

```bash
cd server
node --test --test-concurrency=1 test/runJournal.test.js                       # RJ-U-01~07 · AT-U-01~04
node --test --test-concurrency=1 --test-name-pattern "AB-I-(01|30) " test/agentBrowser.integration.test.js   # AB-I-30
node --test test/planGuard.test.js                                             # PG-U-07 (확인 못 함)
```

`AB-I-30`은 실제 Supabase 세션, 실제 Chromium, 시험이 띄운 「스튜디오」 사이트, Lite의 MCP 경로와 `routes/journal.js`를 쓴다. deepagents와 모델만 시험 안의 대역이다. 이 파일은 중간에 top-level await가 있어(`AB-I-` 뒤쪽 시험이 늦게 등록된다) 이름으로 하나만 고르면 정리 훅이 먼저 돌아 DB 풀이 닫힌다. 그래서 `AB-I-01`과 함께 돌린다.

| 스펙 시나리오 | 시험 |
|---|---|
| 노트북 목록에서 같은 동작을 되풀이하다 멈춘다 | AB-I-30(작업의 시작 · 동작마다 단계별 시간 · 끝, 에이전트의 `browser_task`, 도구 호출 `call`), RJ-U-03(되풀이 · 끝 행의 순서와 주인) |
| 서버가 다시 시작된다 | RJ-U-03(모아 둔 행을 `flush`로 쓴 뒤 읽기) — 멈출 때 쓰기는 `index.js` SIGTERM · SIGINT(코드 확인) |
| 보관함의 로그인을 쓴다 | RJ-U-01(토큰 모양 · 비밀 이름의 값은 가림, 긴 글은 자름), AB-I-30(기록 어디에도 토큰이 없다) |
| 진행 확인 도구가 결과 없이 끝난다 | AB-I-30(`tool_unanswered`: browser_task_wait) |
| 넘긴 토큰에 몇 분밖에 남지 않았다 | AB-I-30(에이전트 `start`의 `token_left_s`), RJ-U-02 |
| 7분짜리 실행 도중 토큰이 만료된다 | AT-U-01, AB-I-30(인증 서버가 거절하는 토큰으로 browser_task · browser_task_wait가 그 사람의 것으로 처리, `handed_token` 행) |
| 턴이 끝난 뒤의 호출 | AT-U-01, AB-I-30(GRACE 뒤 401) |
| 넘긴 적 없는 토큰 | AB-I-30(401 「invalid or expired user JWT」), AT-U-01(기록에 행 없음), AT-U-02 |
| 넘긴 토큰으로 다른 대화를 댄다 | AT-U-04(다른 대화 → 거절 · `refused_token` 행은 실행의 대화로, 대화를 대지 않는 경로는 받음), AT-U-03(사람 정보 없이 만료 → 거절 기록) |
| (도구 결과 · 동작 결과 · 답은 모양만) | RJ-U-06(메일 본문 · 코드 없음, 실패 첫 줄 · 주소는 사이트까지) |
| 다른 사람의 작업 기록을 묻는다 | AB-I-30(다른 사람의 토큰으로 `task=` · `thread=` → 빈 목록), RJ-U-03 |
| 카드에서 기록을 복사한다 | F-RJ-01~07(Playwright, `e2e/tests/feature/run-journal.spec.js` — 읽을 수 있는 줄 · 복사 · 빈 기록 · 휴대폰 390 · 실행 중 덧붙임 · 결과 메시지 안 · 영어 화면) |
| 테이블이 아직 없는 운영 | `runJournal.js` flush의 42P01 처리(코드 확인) — 운영 SQL 적용 전 배포에서 확인한다 |
| PC 쪽에서 명령이 끝나지 않는다 · 서버와의 연결이 끊겼다 다시 이어진다 | LOG-01~06(`desktop/test/logFile.test.js`) |
| (턴 계획) 단계의 결과를 판단하는 모델이 답하지 못한다 | PG-U-07, F-PG-04 |
| 관리자가 시작한 건이 데이터베이스 오류로 실패한다 · 관리자가 아닌 사람 · 관리자가 경로 오류 기록을 읽는다 · SQL 073을 적용하기 전의 데이터베이스 | RE-U-01(관리자에게만 admin_detail 제공, 확인에 실패하거나 확인 시간이 2초를 넘어도 오류를 던지지 않고 곧바로 응답함) · RE-U-02(작업 기록 한 행 — 경로 · err_code · 첫 줄, 주소는 사이트까지만 남김, 사용자가 없는 요청은 기록하지 않음) · RE-U-03(데이터베이스가 거절하는 행 — 073 적용 전의 route 행과 같은 처리 경로: 해당 행만 버리고 같은 묶음의 다른 행은 기록하며 다음 쓰기는 기다리지 않음, 데이터베이스가 받지 않는 글자는 빼고 기록함) · RE-U-04(`?source=route` — 관리자에게는 200과 회사 구성원 모두의 행(사람마다 이름), 관리자가 아닌 사람에게는 403, 작업 조건과 함께 사용하면 400) · `test/ontology-declines.integration.test.js`(경로 묶음이 그대로 동작) |
| (카드에서 고른 보기) | RJ-U-07(카드 · 채팅에서 고른 보기는 그대로, 제시하지 않은 보기와 직접 쓴 답은 글자 수만) |
