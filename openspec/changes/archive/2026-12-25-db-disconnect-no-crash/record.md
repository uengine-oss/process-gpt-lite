# 기록 — db-disconnect-no-crash

## 원인

pg 연결 묶음은 연결의 `error` 이벤트를 쉬고 있는 동안에만 받는다. `pool.connect()`로 꺼낸 연결은 묶음이 리스너를 떼어 낸 상태로 넘겨진다. 서버에서 이렇게 연결을 꺼내 쥐는 곳은 33곳이다. 이 연결을 쥐고 있는 동안 데이터베이스가 연결을 끊으면 pg 클라이언트가 `error`를 낸다. 받을 곳이 없으니 Node가 서버 프로세스를 끝냈다. 대화방 알림 수신은 다시 연결하면서 옛 연결의 리스너를 모두 뗐다. 회사 그래프 설치는 따로 연 관리 연결에 리스너가 없었다. 두 곳도 같은 위험이 있었다.

## 고친 것

- `server/lib/dbGuard.js`: 공용 도우미다. `guardPool`은 연결 묶음이 새 연결을 만들 때(`connect` 이벤트) 평생 남는 `error` 리스너를 단다. `guardClient`는 따로 연 연결에 같은 리스너를 단다. 리스너는 연결마다 한 번 `[db] connection lost (<묶음>): <까닭>`을 서버 기록에 남긴다. 진행 중이던 질의는 그 요청의 오류로 끝난다. pg-pool은 질의할 수 없게 된 연결을 돌려받을 때 버리므로 다음 질의는 새 연결을 연다.
- 기본 묶음과 짧은 묶음(`lib/supa.js`), 잠금 묶음(`lib/projectMining.js`)을 `newPool`로 만든다. 회사 그래프 설치의 관리 연결(`lib/ontology/store.js`)과 대화방 알림 수신의 옛 연결(`lib/team/messenger.js`)에는 `guardClient`를 건다.
- 화면 문구와 오류 응답은 바꾸지 않았다. 팀 메신저 경로는 기존대로 500과 「처리하지 못했어요.」로 답한다.

## 확인

- 재현(고치기 전 코드): `PGL_TEST_PG_BIN=<PostgreSQL bin> node --test test/dbDisconnect.test.js` 결과는 3/3 실패다. DBX-U-01 · 02에서는 자식 프로세스가 `FATAL 57P01 terminating connection due to administrator command … Emitted 'error' event on Client instance`로 종료됐다. DBX-U-03은 보호 도우미가 없어 실패했다.
- 고친 뒤 DBX-U-01 · 02 · 03은 3/3 통과했다. 쥐고 있던 연결 다섯 개는 각각 오류로 끝났다. 트랜잭션 · 짧은 연결 · 잠금은 「Client has encountered a connection error and is not queryable」, 진행 중이던 질의 둘은 「terminating connection due to administrator command」였다. 다음 질의는 42를 돌려받았고, 묶음에 남은 연결은 살아 있는 한 개였다. 재시작 중의 질의는 `connect ENOENT …/.s.PGSQL.55432`로 실패했고 프로세스는 계속 살아 있었다.
- 실제 화면: `cd e2e && reclock.sh run dbx -- npx playwright test --project=feature tests/feature/db-disconnect.spec.js --workers=1` 결과는 F-DBX-01(PC 1280) · F-DBX-02(휴대폰 390 밤) 2/2 통과다. 끊는 곳은 이 시험의 BFF와 개발 DB 사이에 둔 자기 TCP 중계뿐이다. 공용 Supabase 컨테이너는 끄지 않았다. 저장 요청이 행 잠금을 기다리는 동안 연결을 모두 끊었다. 그 요청만 「처리하지 못했어요.」로 실패했고 방 이름은 바뀌지 않았다. `/api/config`는 계속 답했다. 서버 기록에는 `[db] connection lost`가 남았다. 다시 이은 뒤 같은 화면에서 저장하자 머리와 시스템 줄에 새 이름이 보였다. 새로 고친 뒤에도 같았고 페이지 오류는 없었다.
- 고치기 전 코드(origin/main 임시 작업 트리)에서 같은 시험을 돌렸다. F-DBX-01은 「서버가 살아 있음」(`expect(await bffUp()).toBe(true)`)에서 실패했다. `DBX_BEFORE=1`로는 서버가 `Unhandled 'error' event` / `Connection terminated unexpectedly`로 종료되고, 다시 이은 뒤에도 저장이 계속 실패하는 장면을 남겼다(`f-dbx-00-before-01a-cut.png` · `f-dbx-00-before-01b-restored.png` · `f-dbx-00-before-01-bff.txt`).
- 관련 회귀:
  - `projectMining.integration`(잠금 묶음, `--experimental-test-module-mocks`) 15/15
  - `roomRenameReactions.integration` · `roomInvite.integration` 11/11
  - `variationSeats.review6`(짧은 묶음) 9/9, 이를 포함한 `authEmailOf` · `roomReactions` 묶음 18/18
  - `projectRoom.integration` 1/2. 실패한 PM-I-23은 초대 안내 문구 단언이 맞지 않은 것으로, origin/main에서도 같은 실패가 난다.
- 화면 증거: `openspec/specs/db-resilience/e2e/results/`의 `f-dbx-01a-cut` · `01b-restored` · `01c-reload` · `02a-cut` · `02b-restored` · `00-before-*`
- 시험하지 않은 것: 운영의 Supabase(풀러 Supavisor) 앞에서 일어나는 재시작, 응답 없는 주소(패킷 버림)에서 연결 시간 제한이 없는 기본 묶음의 대기. 후자는 범위 밖이다.
- 검증 · 2026-12-17 19:53 · 단계 A+B · 통과 (verify.md)
- 검증 · 2026-12-17 19:55 · 단계 A+B · 통과 (verify.md)

## main 병합 뒤 확인(2026-12-17)

- origin/main(ce0ee2d3 — #298 등)을 이 가지에 합쳤다. e2e/README.md 회귀 카탈로그에서 main의 194(안드로이드 상시 상황인식)와 번호가 겹쳐, 이 change의 항목을 196으로 옮겼다. design.md의 참조도 함께 고쳤다.
- 병합한 코드에 새 `pg.Pool` · `pg.Client`가 없음을 확인했다. 다시 돌린 결과는 DBX-U-01~03 3/3, F-DBX-01 · 02 2/2이고, spec-check도 다시 통과했다.

## 영상

- 데모: https://youtu.be/pDdUClX1H30 (1분 36초) · 실제 Lite 화면(팀 메신저)에서 같은 장면을 두 서버로 보여 준다. 고치기 전(origin/main) 서버는 단체방 이름을 저장하는 순간 이 서버의 DB 연결을 모두 끊으면 `Unhandled 'error' event`로 종료되고, 다시 이어도 저장이 계속 실패한다. 고친 서버는 그 요청만 「처리하지 못했어요.」로 끝나고 같은 PID로 살아 있으며, 기록에 `[db] connection lost (pool)`가 남는다. 다시 이으면 같은 화면에서 저장되고, 같은 방을 열어 둔 김서연 화면에도 새로 고침 없이 새 이름이 들어온다. 새로 고친 뒤에도 그대로다.
- 구현 설명: https://youtu.be/xfOFehiBeLU (2분 52초) · 문제(슬라이드) · 원인(쉬는 연결만 듣는 pg 묶음, 꺼내 쥔 33곳) · 재현 기록 · 구성도(dbGuard · 묶음 셋 · 따로 연 연결 둘) · 흐름 · 새로 정한 것과 고르지 않은 안 · 실제 화면(F-DBX 사진) · 시험과 시험하지 않은 것.
- 대역: 없음. 모델과 에이전트는 쓰지 않았다. 끊는 곳은 각 서버와 개발 DB 사이에 둔 자기 TCP 중계(`e2e/lib/dbSwitch.js`)이며, 공용 DB는 끄지 않았다. 저장 요청이 연결을 꺼내 쥔 순간을 만들려고, 녹화 스크립트가 따로 연결해 그 방의 행을 잠깐 잠갔다(시험과 같은 방법). 왼쪽 아래 상태판은 녹화용으로 얹었으며 실제 값(서버 프로세스 · 중계 연결 수 · 요청 응답 · 서버 기록)을 보여 준다.
- 나레이션: 로컬 Qwen3-TTS(안치윤 복제), 글은 codex astra로 다듬었다. 화면은 가로 1920×1080이다.
- 계정: `pro-rt-db-disconnect-no-crash-{a,b,c}@uengine.org`, 테넌트 `dbx-demo` · `dbx-demo-before`. 녹화가 끝난 뒤 모두 지웠다(남은 행 0).
- 장면 사진: `openspec/specs/db-resilience/e2e/results/db-disconnect-no-crash-demo-ko-frame-01~05.webp`
- 원본 폴더: `pgpt-pro/demo/product/db-disconnect-no-crash-demo-ko/` · `pgpt-pro/demo/explain/`(slug `db-disconnect-no-crash-ko`)
- 제작 파일 삭제 · 2026-12-17 20:28 · 8곳 · 약 117MB(데모 폴더 · 설명 narration · preview · diagrams · extra · out · scripts · 녹화용 빌드 사본)

## 검수 요청

- 검수 요청 · 2026-12-17 20:28
- 검증 · 2026-12-17 21:06 · 단계 A+B · 통과 (verify.md)

## 피드백

- 2026-12-25T08:29:12+09:00 — 지금 그러면 노드js 서버는 supabase 연결방식을  postgres db 직접연결로 처리하고 있나?
