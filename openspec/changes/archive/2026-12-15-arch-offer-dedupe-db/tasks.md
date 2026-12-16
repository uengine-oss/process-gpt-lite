## 1. 시험 먼저(바꾸기 전 코드로 실패 확인)

- [x] 1.1 서버 두 대 시험 틀: `server/test/fixtures/offerServer.mjs`(실제 라우트 셋 · 헤더 로그인 대역) 두 프로세스 + 두 서버의 글 요청을 붙잡는 가짜 모델
- [x] 1.2 OD-I-02 파일 묶음 · OD-I-03 메일 · OD-I-04 대화 — 바꾸기 전 코드에서 셋 다 카드 두 장(`evidence/before-two-servers.txt`)

## 2. 운영 SQL

- [x] 2.1 `server/sql/087_offer_once.sql` — 겹친 열린 카드 정리(만드는 중 → 가장 새것만 남기고 닫음) + 부분 고유 색인 셋(`if not exists`)
- [x] 2.2 확인 질의 `server/sql/verify/087_offer_once.sql`(읽기만 · 빠지면 raise exception) — 적용 전 실패 · 적용 뒤 통과
- [x] 2.3 개발 DB(:54322)에 적용 · 두 번 돌려도 바뀌는 것 없음 · `deploy.json` prod_sql

## 3. 구현

- [x] 3.1 `lib/store.js` `addMessage(…, { once })` — insert … on conflict do nothing, 막히면 once(그 방)의 카드, 세 번까지
- [x] 3.2 `lib/answerShare.js` `addInto` 옵션 넘기기
- [x] 3.3 `lib/chatProject.js` — `filesOffering` · `mailOffering` · `moveOffering` 없앰, 세 갈래를 `openOf` 하나로, 진 쪽 로그 `kept=`

## 4. 시험 · 회귀

- [x] 4.1 OD-U-01 색인과 찾는 질의가 같음 · Map 없음, OD-I-01 데이터베이스가 거절 · `once`, OD-I-05 겹친 카드 정리(임시 테이블에서 두 번)
- [x] 4.2 회귀: answerShareProject · conversationMove · conversations · fileSend · mailProject · projectMilestones · weekdayFromDate 외(`evidence/regression.txt`)

## 5. 문서 · 영상 · 검수

- [x] 5.1 스펙 델타 `chat-to-project`(ADDED 1 · MODIFIED 1) · `design.md`
- [x] 5.2 spec-check
- [x] 5.3 데모 · 구현 설명 영상(일부 공개) · record.md 「영상」
- [x] 5.4 PR · 검수 요청
