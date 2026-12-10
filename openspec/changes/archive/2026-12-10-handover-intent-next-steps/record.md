# 기록 — handover-intent-next-steps

## 요청

- 2026-12-10 10:33 · 채팅 · 원문은 proposal.md 「요청」. 오케스트레이터가 지금은 없다고 확인한 뒤, 사용자가 「세 곳 모두 한 번에」(프로젝트 맡기기 · 폴더 인계 · 공유 메모)를 골랐다(오케스트레이터 설명 — 사용자 원문 아님).

## 진행

- 2026-12-10 · 조사: 오케스트레이터 조사(origin/main aea5e41f — 넘기는 흐름 12가지 · 메시지 저장 · 재사용 부품 11가지)를 확인하고 보강했다. 보강한 것:
  - 폴더 인계 방은 사람이 한 명뿐이라 Lite 메신저 목록(사람 둘 이상)에 보이지 않는다. 사람 받는 사람의 알림은 변형 화면을 연다.
  - 팀 어시스트는 공유 줄(kind share)을 다른 사람 줄과 똑같이 읽는다. 공유 줄 하나에 제안 행 하나(`chat_uuid` 유일)다.
  - 결정 원장(`pro_policy_decisions`)은 사실에 원문을 담지 않는다는 규칙이 이미 있다(SQL 024 주석). 온톨로지도 같은 원장에 `allow · executed` 줄을 쓴다.
- 2026-12-10 · 고치기 전 동작: 맡기기 카드에는 「부탁 · 「…」」와 「받기 · 거절」만 있다(`openspec/specs/project-room/e2e/results/f-pfh-e02-card-390.png`, 이 변경 전 코드로 찍은 사진). 받은 뒤 열리는 하위 방은 비어 있다. 부탁 글은 받는 사람이 말을 걸 때 턴의 자료로만 읽힌다. 폴더 인계(사람)는 브리핑 · 알림에 글을 그대로 둔다. 공유 메모는 낱말 규칙과 판정을 통과할 때만 팀 어시스트의 8가지 고정 종류 카드가 뜬다.
- 2026-12-10 · 스펙 델타(`specs/handover-intent/spec.md`) · design.md 초안 · tasks.md 를 쓰고, proposal 에 Capabilities · Impact · 범위 밖 · 위임 판단을 더했다.
- 검증 · 2026-12-10 10:51 · 단계 A+B · 고칠 것 3 · 물을 것 0 → 채팅 요청이라 계획 검토 없이 — 구현자가 고치고, 물을 것은 채팅으로 (verify.md)
- 2026-12-10 · 1차 검증 고칠 것 3을 문서에 반영(범위 · 권한 · 비용은 바뀌지 않음):
  - A1-1 공유는 받는 사람마다 따로 읽는다(그 사람의 대화방 줄 · 이름 · 언어). 하나하나가 상한에 든다.
  - B2-1 `work: 'Handover'` 제안 행은 상태와 상관없이 받는 사람에게만 보이고, 실시간 알림 · 진행 줄도 받는 사람에게만 간다. 결과 줄은 지금처럼 방 사람 모두의 것.
  - B1-2 하위 방 카드는 이미 있는 비공개 카드 구조(`private.owner`)로 저장해 실시간 전달 · 다시 읽기 양쪽에서 서버가 뺀다. `privateOwnerOf` 가 키 없이 owner 만 있어도 주인을 알아보게 넓힌다.
  - ⚠️ 정리: 끝난 · 남의 것이 된 일의 「네」는 409(하위 방 닫힘 · 변형 반영/버림/다시 넘어감 · 공유 모두 거둠), 「물어보기」의 1:1 방은 없으면 만들고 팀원이 아니면 409, 상한은 읽은 횟수(원장 줄 — 카드 없는 읽기도 까닭과 함께)로 사람별 · 회사별(`maxPerHourCompany`), 공유 경로의 메모리 상한은 믿지 않음, SQL 081 은 열린 가지가 써서 082, 답 경로의 확인 순서.
- 검증 · 2026-12-10 11:16 · 단계 A+B · 고칠 것 3 · 물을 것 0 → 채팅 요청이라 계획 검토 없이 — 구현자가 고치고, 물을 것은 채팅으로 (verify.md)
- 2026-12-10 · 2차 검증(고칠 것 3 · 물을 것 0)을 문서에 반영: A1-3 팀 어시스트는 「이 판정이 읽는 공유 줄」(`POST /team/share` 가 메모와 함께 쓰고 `pgpt.context.intent = 'handover'` 를 붙인 줄)만 건너뛴다 — 대화방에 산출물을 붙여 보낸 말은 지금처럼 읽는다. B2-1 팀 어시스트의 기존 시작/아니요 경로는 Handover 행을 409 로 거절하고, `runAs` 는 Handover 행이면 진행 줄을 받는 사람에게만 보내고 답 경로가 만든 지시를 쓴다. B3-2 스킬 문서(SKILL.md)를 스펙과 같게.
- 2026-12-10 · 구현: SQL 082(+ verify · deploy.json) · 판정 모듈 `server/lib/handoverIntent.js` · 스킬 `skills/handover-intent` · 답 경로 `routes/handoverIntents.js` · 세 곳 연결(`projectHandovers.js` accept · `folders/handover.js` 사람 받는 사람 + `workAsReceiver` · `routes/team.js` 공유) · 팀 어시스트(`assist.js` — Handover 행 보기 · 알림 · 건너뛰기 · 409, `teamAssist.js runAs` task) · 비공개 카드(`privateStore.js` owner 만으로) · 변형 상세의 `handoverIntent` · 화면 `HandoverIntentCard.vue`(Message · RoomMessage · VariationView) · 한영 사전 17줄 + 패턴 3. 개발 DB 에 SQL 082 를 적용했다(열 하나 더하기, 두 번 돌려도 안전).
- 2026-12-10 · 시험: 단위 HIN-U-01~12 12/12 · 통합 HIN-I-01 · 01b · 02 · 03 · 04 5/5 · Playwright F-HIN-01~08 8/8(사진 18장 — `openspec/specs/handover-intent/e2e/results/`, 직접 열어 확인: 카드 · 고치기 입력 칸 · 물어봤어요 · 끝났어요 · 결과와 바뀐 파일, 넘침 없음). 이웃 회귀(프로젝트 맡기기 · 포크 · 마이닝 · 공유 · followups · turnPlan · 폴더 인계 · 변형 자리 · 메일 첨부 · 스킬 fork · 템플릿 등 26개 파일) 341건 중 339 통과. 실패 2건은 이 변경과 무관하다 — `mailAttachments.integration` 「정리된 메일 …」은 공용 개발 DB 에 남은 「급여대장」 폴더 때문에 origin/main 에서도 409, `projectHandoverMining.integration` 은 `--experimental-test-module-mocks` 없이 돌린 탓(붙이면 통과). `browser-queue-answers` 의 BQ-R-14i 는 origin/main 에서도 60초 시간 초과로 실패하고 그 파일이 10분 걸려 따로 비교했다.
- 2026-12-10 · Playwright 중 찾아 고친 것: 시험의 가짜 deepagents 가 하위 방 턴의 지시(방의 앞 말이 함께 감)를 프로젝트 첫 턴으로 잘못 읽었다 — 시험 쪽 대역의 규칙을 고쳤다(제품 코드 아님). 하위 방 턴이 맡은 폴더 밖에 쓴 파일은 「담지 않음」으로 제품이 바르게 막았다.
- 2026-12-10 · 커밋 099f99fc · 초안 PR #265.
- 2026-12-10 · 실제 모델 평가(HIN-E-01, 가상 사례 22건) — 오케스트레이터 실행 대기. 명령: `cd /Users/uengine/uengine-platform/process-gpt-lite-handover-intent-next-steps/server && NODE_PATH=/private/tmp/claude-501/s/590119941416/scratchpad/wx/node_modules HIN_EVAL_ENV=/Users/uengine/uengine-platform/pgpt-pro/server/.env node eval/handoverIntent/measure.mjs --out /private/tmp/claude-501/s/590119941416/scratchpad/req-1210-intent/hin-eval.json`
- 검증 · 2026-12-10 13:20 · 단계 A+B · 고칠 것 1 · 물을 것 0 → 채팅 요청이라 계획 검토 없이 — 구현자가 고치고, 물을 것은 채팅으로 (verify.md)
- 2026-12-10 · 구현 뒤 검증(3차, 고칠 것 1 · 물을 것 0): 프로젝트에서 나간 받는 사람의 「네」를 스펙은 409 · 404 둘로 말했다 → 404 하나로 맞췄다(그 방을 볼 수 없음 — `project-room` 「프로젝트 구성원이 아니면 404」와 같은 규칙). 스펙 두 요구 · design 결정 2 확인 순서 · 통합 시험 HIN-I-01b(나간 뒤 「아니요」 · 「네」 404)를 고쳤다.
- 검증 · 2026-12-10 13:48 · 단계 A+B · 통과 (verify.md)

## 영상

- 데모(대역 — 모델과 deepagents는 모의 구현, 화면 · 서버 · 개발 DB · 프로젝트 폴더(git) · 카드 저장 · 답 경로 · 결정 원장은 실제): https://youtu.be/NCbD3FRMZAQ (2:25, 일부 공개). 윤가람이 폴더 메뉴 「이 폴더 맡기기」에서 부탁 한 줄과 함께 「견적/2026」을 정하윤에게 맡긴다. 정하윤이 방 카드의 「받기」를 누르면 하위 방에 「이렇게 할까요?」(윤가람 님이 넘긴 일 · 금요일까지 · 작년 단가 · 단계 3개)가 뜬다. 「네, 시작」을 누르면 단계를 담은 줄, 에이전트의 답 「견적서 초안을 표로 만들었어요.」, 카드 「시작했어요」가 표시된다. 같은 프로젝트의 한도윤이 그 하위 방을 열면 단계와 결과만 보이고 카드는 없다. 휴대폰 390에서는 메모 「저번에 말한 그거 정리 부탁해요」와 함께 회의록을 공유받으면 1:1 대화방에 「먼저 물어볼까요?」가 뜬다. 「도와드릴까요?」는 표시되지 않으며, 「물어보기」를 누르면 정하윤의 질문이 올라간다. 마지막에는 공유 폴더 변형 인계의 카드에서 「네, 시작」을 누른 뒤 끝났어요와 3장_요약.md가 표시되는 흐름을 보여 준다.
- 구현 설명: https://youtu.be/4WZJufbTVXU (3:27, 일부 공개). 문제(세 곳을 정리한 표 · 고치기 전 맡기기 카드 사진 `f-pfh-e02-card-390.png`), 원인, 구성도(`diagrams/handover-intent-ko-1-arch.html`)와 카드 저장 확대 화면, 판단 순서(`-2-decide`), 답 경로와 실행 경로(`-3-answer`)를 차례로 설명한다. 이어서 새로 정한 것(design 결정 1~7)을 정리한 표와 독립 검토(1 · 2차)에서 고친 것 6가지를 정리한 표, 실제 화면(F-HIN-01 · 02 · 04 · 05 · 07 사진)을 보여 준다. 시험(이 기록의 숫자)과 시험하지 않은 것(실제 모델 정확도 HIN-E-01 · SQL 082가 없는 서버)을 설명한 뒤 마무리한다. 대역 없이 그림과 시험 사진만 사용했다.
- 원본 폴더: `pgpt-pro/demo/product/handover-intent-demo-ko/` · `pgpt-pro/demo/explain/`(slug `handover-intent-ko`, 업로드 폴더 `pgpt-pro/demo/product/handover-intent-explain-ko/`) — 업로드한 뒤 삭제한다(아래 줄).
- 스펙 증거: `openspec/specs/handover-intent/e2e/results/handover-intent-demo-ko-frame-01~07.webp`(맡기기 창 · 하위 방 카드 · 시작했어요와 단계 줄 · 한도윤 화면(카드 없음) · 휴대폰 「먼저 물어볼까요?」 · 질문이 올라간 1:1 대화방 · 변형의 끝났어요와 바뀐 파일). 화면 시험 사진 `f-hin-*.png` 18장은 이번에 다시 찍지 않았다.
- 데모 판 2(rec/run.json): Lite `5ab1b1fd` · 포트 9181/5581 · 대역 9186 · 판정 읽기 3번(프로젝트 · 공유 · 폴더) · 원장 `handover.intent` 3줄(프로젝트 executed · 공유 decided와 물어봄 · 폴더 executed), 원장에 준 사람의 글과 파일 이름 없음 · 한도윤 화면의 카드 0 · 페이지 오류 0 · 삭제 후 남은 행 0. 대역 규칙은 시험 F-HIN의 answerLlm · runAgent(READS · FIRST · WORK)를 그대로 가져왔다. 앞단 계획은 해당 턴의 단계를 그대로 돌려주고, 계획 지킴이는 「벗어나지 않음 · 모두 했음」으로 답하도록 추가했다. 실제 모델의 정확도는 평가 HIN-E-01로 따로 측정한다.
- 녹화에서 찾은 제품 결함은 없다. 녹화 도구에서는 휴대폰 세션의 /chat이 처음 뜨는 12.5초 동안 화면을 그리지 않아 영상이 마크보다 짧았다. 이에 마크 `phone:open`을 영상 길이에 맞춰 수동으로 수정했다. 참고로 시험 사진 `f-hin-01-yes-1280.png` · `f-hin-02-started-390-dark.png`의 「계획 0/1 · 확인 못 함」은 시험 대역이 계획 지킴이에 답하지 않아 표시된 것으로, 제품 결함은 아니다. 데모 대역은 답하므로 「계획 3/3」으로 표시된다. 따라서 구현 설명의 실제 화면에는 `f-hin-01-yes-1280.png` 대신 「고치기」 사진(`f-hin-02-edit-390-dark.png`)을 사용했다.

- 제작 파일 삭제 · 2026-12-10 13:46 · 지운 곳 14곳 · 약 236MB
  - 삭제한 곳은 34개 경로다. 데모 폴더 `pgpt-pro/demo/product/handover-intent-demo-ko/`(녹화 · 편집 조각 · 나레이션 · 완성 영상 · 프레임 · record.mjs · sections.json · cut.json · upload.json), 설명 영상 업로드 폴더 `pgpt-pro/demo/product/handover-intent-explain-ko/`, `pgpt-pro/demo/explain/`의 `diagrams/handover-intent-ko-*.html` 3개 · `extra/handover-intent-ko-*.png` 10개 · `narration/handover-intent-ko/` · `preview/handover-intent-ko/` · `out/00-handover-intent-ko.*` 4개 · `out/segments/handover-intent-ko/` · `scripts/handover-intent-ko.json`, 업로드 단계 사진 `chapters/capture/yt/product-handover-intent-*-ko-*.png` 6개, scratchpad의 녹화용 빌드 `hin-rec-dist` · 첫 번째 녹화 `hin-rec-take1` · 나레이션 초안과 확인용 프레임 `hin-nar` · 녹화 기록 2개를 삭제했다. 녹화용 폴더 사본 `hin-rec-root-*`는 녹화 스크립트가 매번 삭제했다. 두 영상은 업로드 후 oEmbed 200으로 열리는 것을 확인하고, 링크를 커밋 · push(c323f1c1)한 다음 삭제했다.
  - git이 추적하는 시험 사진 · 데모 장면 사진(webp 7장) · record.md, 공용 도구(explain.py · lib/)와 공용 node_modules는 남겼다.

## 검수 요청

- 검수 요청 · 2026-12-10 13:51
