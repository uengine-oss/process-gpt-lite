# 기록 — case-control-authz

## 바꾼 것

- **건을 다루는 동작의 권한 확인을 통일했다.** 다른 일로 옮기기와 습관 물음(「지난번처럼 …로 넘길까요?」)에 답하기도 멈추기 · 이어 가기 · 되감기 · 단계 정하기와 같은 확인을 거친다. 확인 기준은 「건을 맡은 사람(시작한 사람)이거나 관리자」다. 해당하지 않으면 403이고, 건 · 할 일 · 답 · 결정 원장에 아무것도 남지 않는다. 옮기기에서는 꼭 하는 단계를 지나치는지 묻기 전에 권한부터 확인한다. 맡는 사람 바꾸기에서 따로 하던 같은 판단에도 이 확인을 쓴다. 403 문구에는 영어도 포함된다.
- **결정 원장**: 수락된 옮기기는 `ontology.case.move`에 수행한 사람(user_id)과 권한 근거(`as`: owner · admin), 경로(`via`: move · habit)를 남긴다. 기존 멈추기 · 되감기 · 단계 정하기의 원장 줄은 그대로 두었다.
- **화면**: 건을 읽는 응답에 `controls.mine`이 있다. 인스턴스 화면의 「이 건 다루기」와 회사 지도의 건 패널은 이 값이 참일 때만 「다른 일로 옮기기」와 맡는 사람 「바꾸기」를 표시한다. 서버의 확인 결과가 기준이다.
- **카드에서 시작한 건**: 요청 내용(제목 · 본문 · 보낸 사람 · 고객), 종류, 파일 이름, 시작 일 확률을 서버가 해당 카드(서버가 사건을 읽을 때 남긴 기록)에서 다시 읽는다. 화면은 선택한 프로세스 · 시작 일 · 맡을 사람만 보낸다. 카드에서 묻지 않은 프로세스면 400을 반환하고 카드는 다시 묻는다. `messageId` 가 있는데 자기 카드가 아니면(없는 · 남의 카드) 404 이고 건을 만들지 않는다. `messageId` 없이 시작하면 「직접 시작」으로 처리하고, 확률은 남기지 않는다. 카드에 남기는 선택 결과도 서버 값이다.
- **습관 답**: 화면은 선택한 일과 수락 여부만 보낸다. 「어느 일 뒤」와 비율은 서버가 해당 건의 지도에서 읽는다. 지도에 없는 길이면 0, 끝낸 일이 없으면 빈 값이다. 「네」는 지도에서 그 건이 마친 일 다음으로 가는 길로만 옮기고, 그 밖의 일은 409 다(다른 일로 가려면 꼭 하는 단계 확인을 거치는 「다른 일로 옮기기」). 맡는 사람 바꾸기의 403 문구에도 영어를 더했다.
- **채택 전 점검**: 「자동」으로 올리는 요청이면 확인 칸(`ack`)의 유무와 관계없이 서버가 점검한다. 확인 칸이 없고 경고가 있으면 409 `check: 'refresh'`(「… 화면을 새로 고친 뒤 채택 전 점검을 보고 다시 채택해 주세요.」, 영어 포함)로 응답한다. 원장에는 서버가 집계한 경고 수와 회사 그래프의 이름을 남긴다. 화면이 보낸 이름 · 경고 수는 남기지 않는다. 사람이 적은 까닭은 그대로 남긴다. 점검이 오류로 끝나면 503 이고 단계는 그대로다(점검 없이 받아들이지 않는다 — 흐름이 없는 루틴 · 없는 프로세스만 점검 없이 단계 바꾸기가 답한다).

바꾼 파일: `server/lib/ontology/runmode.js`(`controlOf` · `mayControl` 내보냄, 진행 보기의 `mine`), `server/lib/ontology/run.js`(`moveByPerson` · `answerHabit` · `habitAnswerOf` · `habitReading`), `server/lib/ontology/entryCard.js`(`requestFromCard`), `server/lib/ontology/mapengine.js`(맡는 사람 바꾸기의 확인), `server/routes/ontology.js`(건 시작 · 옮기기 · 습관 답 · 건 응답 · 채택), `server/lib/ontology/contracts.md`, `src/components/ontology/OntoCaseMove.vue` · `OntoCasePanel.vue` · `OntoCaseManage.vue` · `OntoHabitCard.vue` · `OntoEntryCard.vue`, 시험 `server/test/case-control-authz.test.js` · `server/test/case-control-authz.integration.test.js` · `e2e/tests/feature/case-control-authz.spec.js`, 확인 칸 없이 「자동」으로 올리던 시험 · 스크립트(`server/test/ontology-classic.e2e.mjs` CI-13 · `ontology-run` · `ontology-triggers` · `ontology-mapengine` · `ontology-edgecond` e2e, `server/scripts/check-formal-graph.mjs` · `runmode-lecture.mjs`, `e2e/tests/feature/process-ontology.spec.js` F-PO-13), `CHANGELOG.md`, `e2e/README.md` §165, `openspec/specs/map-case-view/e2e/README.md`.

## 시험 · 결과

2026-12-10, 이 작업 트리에서 확인했다. 결과 파일과 사진은 `openspec/specs/map-case-view/e2e/results/`에 있다(`case-control-authz.txt` · `f-cca-*.png`).

- 단위 `case-control-authz.test.js` 5/5 — CCA-U-01(카드에서 읽기) · 02(여러 프로세스 · 후보 밖은 확률 없음) · 03(카드에 없는 프로세스 400) · 04(종류 · 길이) · 05(습관 답의 값).
- 통합 `case-control-authz.integration.test.js` 4/4(실제 DB · 실제 경로 · 지도 엔진, 그래프 대역) — CCA-I-01(옮기기 403 · 200 · 원장 근거 · `controls.mine`) · 02(습관 답 403 · 서버 값 70% · 없는 길 0 · 지도에 없는 길로 「네」 409) · 03(카드 값 · 400 · 직접 시작 · 남의 카드) · 04(채택 409 refresh · 서버 수 · 그래프 이름).
- 화면 F-CCA-01~03 3/3(자기 스택). 사진은 직접 열어 확인했다: `f-cca-01-member-1280.png` · `f-cca-01-member-390-dark.png`(맡는 사람만 보이고 「바꾸기」 · 「다른 일로 옮기기」 · 「멈추기」는 없으며, 자기 단계 입력은 그대로), `f-cca-02-owner-390.png` · `f-cca-02-owner-move-1280.png` · `f-cca-02-owner-moved-1280.png`(옮기기 → 「「견적서 작성」으로 옮겼어요.」), `f-cca-03-panel-member-1280.png` · `f-cca-03-panel-owner-1280.png`(지도의 건 패널). 가로 넘침은 없다.
- 수정 전 코드(origin/main aea5e41f)에서는 같은 시험이 실패했다: 단위 0/5, 통합 0/4, F-CCA-01. 실패 출력은 공개 저장소에 두지 않는다.
- 인접 기능 회귀: 단위 `ontology-*` · `map-case-view` · `routeErrors` · `entrypoint` 349/350. 실패한 `ontology-evidence` 1건(「근거: 주인은 제목 · 원문을 …」)은 origin/main에서도 동일하게 실패한다. 통합 `ontology-declines` · `mapSources` · `mailFlow` 27/27, `ontology-classic.e2e.mjs` 19/19(CI-13은 확인 칸 없는 요청 → 409 refresh로 수정), `check-formal-graph --fake` 15/15 묶음(adopt 7/7). 화면 `onto-suggest-decline` F-OD-01~07 7/7, `map-case-view` F-CV 9/9(자기 스택 — 첫 실행에서 F-CV-03이 개발 Vite의 첫 이동 시 빈 화면으로 한 번 실패했고, 다시 실행해 통과), `process-formal` F-PO-24~31 13/13(채택 F-PO-28a · 28 포함 — F-PO-32는 이 작업 트리의 `desktop`에 `js-yaml`이 없어 실패했고, serial 실행이라 이후 6건은 실행되지 않음). `npx vite build` 통과, `openspec validate case-control-authz --strict` 통과.
- 구현 뒤 검증(spec-check)에서 고친 것: `process-map-formal` 본 스펙 「알려 둘 한계」의 「확인 정보 없이 보낸 요청은 바로 처리한다」를 바뀐 요구에 맞게 고쳤다(델타로는 바꿀 수 없는 절). 습관 「네」를 지도의 나가는 길로 묶고, 채택 흐름 그림을 design 에 더했다. 2차 검증 뒤: 점검 오류는 503 으로 닫히게 했고, 자기 카드가 아닌 `messageId` 의 「진행」은 404 로 건을 만들지 않게 했다(기존 시험 OD-I-06 의 기대도 404 로 맞춤). 습관 답 흐름 그림을 더했다.
- 시험하지 않은 것: 채택 전 점검이 오류로 끝나는 경우(503 — 대역에서 점검을 깨뜨릴 방법이 없어 코드로만 확인), 실제 회사 그래프(Ontological)에서의 옮기기 · 채택(그래프 대역으로 대신함), 지도 엔진이 아닌 「프로세스 정의로」 엔진의 옮기기(같은 확인 함수를 거치지만 Classic 엔진이 없어 실행하지 않음). jy-mail · ax-demo 데이터가 필요한 e2e 스크립트(`ontology-run` · `ontology-triggers` · `ontology-mapengine` · `ontology-edgecond`)는 수정만 하고 실행하지 않았다.

## 운영

배포 · 설정 변경은 없다. 배포 중 열려 있던 이전 화면에서 「자동」으로 올리면 409 「… 화면을 새로 고친 뒤 …」가 나올 수 있다. 화면을 새로 고치면 된다.

## 검증
- 검증 · 2026-12-10 09:03 · 단계 A+B · 고칠 것 1 · 물을 것 0 → 채팅 요청이라 계획 검토 없이 — 구현자가 고치고, 물을 것은 채팅으로 (verify.md)
- 검증 · 2026-12-10 09:38 · 단계 A+B · 고칠 것 1 · 물을 것 0 → 채팅 요청이라 계획 검토 없이 — 구현자가 고치고, 물을 것은 채팅으로 (verify.md)
- 검증 · 2026-12-10 09:42 · 단계 A+B · 고칠 것 2 · 물을 것 0 → 채팅 요청이라 계획 검토 없이 — 구현자가 고치고, 물을 것은 채팅으로 (verify.md)
- 검증 · 2026-12-10 09:59 · 단계 A+B · 통과 (verify.md)

## 영상

- 구현 설명: https://youtu.be/U-Mv9pXpbhg (1:11, 일부 공개). 무엇이 달랐나 → 확인 함수 하나로 맞춤(옮기기 · 습관 답 · 맡는 사람 바꾸기) → 서버가 다시 읽는 값(카드 · 지도 · 채택 점검) → 화면에서 단추가 보이는 사람 → 시험 결과. 악용 장면은 넣지 않았다.
- 데모 영상은 만들지 않았다 — 권한 확인을 맞추는 변경이라 화면 변화가 「단추가 맡은 사람에게만 보임」 하나뿐이고, 시험 사진(`f-cca-*.png`)과 설명 영상의 화면 장면으로 대신한다.
- 업로드: 에이전트의 업로드가 권한 확인에서 거절돼 멈췄고, 사용자가 고른 안(오케스트레이터 설명 — 「제가 올리도록 허락」, 2026-12-10 채팅)대로 오케스트레이터가 올렸다.
- 원본 폴더: `pgpt-pro/demo/explain/`(slug `case-control-authz-ko`) · `pgpt-pro/demo/product/case-control-authz-explain-ko/` — 올린 뒤 지웠다(아래 줄).
- 제작 파일 삭제 · 2026-12-10 10:31 · 지운 곳 7곳 · 12 MB

## 영상 요청

- 영상 · 2026-12-10 10:10 · 못 만듦 · 구현 설명 영상(1:11)은 만들었고 업로드 단계가 이 세션의 권한 확인에서 거절됨 — 업로드만 남음

## 검수 요청

- 검수 요청 · 2026-12-10 10:32
