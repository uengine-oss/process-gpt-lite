# 기록
- 검증 · 2026-12-13 05:58 · 단계 A+B · 고칠 것 2 · 물을 것 0 → 곧바로 구현하는 change — 계획 검토 없이: 고칠 것은 구현자가 고치고, 물을 것은 오케스트레이터가 사용자에게 (verify.md)
- 검증 · 2026-12-13 06:02 · 단계 A+B · 통과 (verify.md)
- 검증 · 2026-12-13 06:04 · 단계 A+B · 통과 (verify.md)

## 운영 반영(Accept 때)
- 운영 SQL: `server/sql/087_offer_once.sql` — 겹친 열린 카드 정리(만드는 중 → 가장 새것만 남기고 `declined` · `closed: duplicate`) + `pro_messages` 부분 고유 색인 셋(`if not exists`, 여러 번 돌려도 됨). 확인 질의 `server/sql/verify/087_offer_once.sql`(읽기만 · 빠지면 raise exception). `deploy.json` prod_sql. 개발 DB(:54322)에만 적용했다(적용 전 확인 질의 실패 → 적용 뒤 통과 · 두 번째 실행은 바뀌는 것 없음). 운영에서는 돌리지 않았다.
- 배포 순서: SQL 이 먼저 나가고 새 코드가 뒤따른다. 그 사이 예전 코드에서 동시 두 번째 카드는 500(23505)일 수 있다(design Risks).

## 시험
2026-12-13, 이 작업 트리, 개발 DB, BFF 는 `NODE_PATH=…/process-gpt-lite-mailatt/server/node_modules`.
- 새 시험 `server/test/offerOnce.integration.test.js` 6/6 — OD-U-01 · OD-I-01 · OD-I-02~04(서버 두 대 = 두 프로세스 `test/fixtures/offerServer.mjs`, 실제 라우트 셋, 가짜 모델이 두 글 요청을 다 올 때까지 붙잡음) · OD-I-05(임시 테이블에서 087 두 번). 바꾸기 전 코드로 OD-I-02~04 는 3/3 실패(카드 두 장 — `evidence/before-two-servers.txt`), 바꾼 뒤 3/3 통과(`evidence/after-two-servers.txt`).
- 회귀(origin/main 병합 뒤): 17개 파일 155개 중 153 통과. 실패 2 는 origin/main 깨끗한 작업 트리에서도 같다 — CP-U-30(「만들기」 이어받기 1.5초 시계, 맥 부하 load 150 에서 오락가락), projectForkMining(`mock.module` 플래그). 병합 전 7개 파일 74개 중 73(PMS-I-01 — origin/main 도 같음). `evidence/regression.txt`.
- spec-check(구현 뒤): 05:58 고칠 것 2(design 의 classDiagram · 「배포 변화 없음」, 요구 본문의 파일 경로) → 고침(+ file-multi-select MODIFIED · sequence 의 alt · 여러 대 절 · 결과 절) → 06:02 통과 → proposal Capabilities 에 file-multi-select → 06:04 통과.
- origin/main(d5fca4cf, knowledge-types) 병합 뒤 다시: offerOnce · mailProject · conversationMove · answerShareProject 54/54 통과. 병합 충돌은 e2e/README 절 번호뿐(main 의 186 그대로 · 이 change 는 188 — 187 은 다른 작업 트리 둘이 씀). 이 change 가 고치는 요구 두 개는 main 에서 바뀌지 않았다(MODIFIED 원문 그대로).
- 남은 같은 규칙(C4) 자리: 카드 수 한도 `offered` Map · 파일 사본 자리 `going` Set — 이 change 범위 밖, 아키텍처 점검 장부에 따로 올릴 것(design Risks).

## 영상
- 데모: https://youtu.be/kcdBK9SVchI (일부 공개, 1:11) — 한 녹화 화면에 두 창을 나란히 띄웠다. 두 창은 같은 윤가람(가나정밀, 지어낸 사람) 계정의 같은 채팅을 보여 준다. 왼쪽은 서버 A(Lite BFF :9061), 오른쪽은 서버 B(:9071)에 연결되어 있으며, 같은 개발 DB를 쓴다. 두 창에서 같은 파일 「교육과정_초안.md」의 「프로젝트로 시작」을 동시에 누르면 두 창에 동일한 카드 하나가 나타난다(카드 ab549d3a). 데이터베이스의 열린 카드도 1장이고, 서버 B 기록에는 kept= 줄이 남는다. 다시 눌러도 모델을 호출하지 않고 같은 카드가 나온다. 녹화 스크립트는 카드 id 일치 · 열린 카드 1장 · 모델 글 요청 2건 · kept 줄 · 다시 누름 0건을 확인하며, 하나라도 어긋나면 해당 녹화를 버린다.
  - 대역: 카드 글을 쓰는 모델은 고정 JSON을 반환하는 대역이다. 두 서버가 같은 순간에 카드를 쓰도록, 글 요청 둘이 모두 올 때까지 응답을 대기시켰다(최대 8초). 이 사실은 나레이션 첫 절과 영상 설명에 밝혔다. Lite 서버 두 대(이 작업 트리의 server/index.js, e2e/lib/localStack.js), 화면(vite build 후 vite preview 두 개), 개발 DB는 실제다.
- 구현 설명: https://youtu.be/rMSGsY6anlg (일부 공개, 3:32) — 문제(V-43 · 규칙 C4) · 원인(변경 전 흐름) · 변경 전 서버 두 대 시험 · 구성도 · 색인 셋 · 변경 후 흐름 · 결정한 사항과 선택하지 않은 안, 독립 검토에서 수정한 사항 · 운영 SQL 087 · 실제 화면(데모 장면) · 시험 결과와 시험하지 않은 항목을 다룬다.
- 데모 장면 사진: `openspec/changes/arch-offer-dedupe-db/e2e/results/offer-once-demo-ko-frame-01~06.webp`(두 창의 파일 · 두 창의 메뉴 · 두 창의 같은 카드 · 카드 번호 · DB 1장과 kept 기록 · 다시 눌러도 같은 카드). 화면 · 문구를 바꾸지 않은 change이므로, 별도 화면 시험 없이 데모 장면 사진만 남겼다(카드 화면은 F-FMS-09 · F-CP 그대로).
- 제작 파일 삭제 · 2026-12-13 06:37 · 18곳 · 104 MB (pgpt-pro/demo/product/offer-once-demo-ko · offer-once-explain-ko, demo/explain 의 narration · preview · scripts · diagrams · extra · out 의 offer-once-ko, scratch /tmp/od-narr · /tmp/od-mmd — 녹화용 /tmp/od-rec 은 녹화 스크립트가 지움)
- 검증 · 2026-12-13 06:46 · 단계 A+B · 통과 (verify.md)

## 검수 요청

- 검수 요청 · 2026-12-13 06:48
