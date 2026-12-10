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
