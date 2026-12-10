# 작업 — case-control-authz

채팅으로 받은 결함 수정이다(계획 검토 단계 없음). 순서: 초안(스펙 델타 · design) → spec-check → 구현 → 다시 검증. 끝낸 항목은 체크한다.

## 1. 확인

- [x] 1.1 건을 바꾸는 동작마다 서버의 권한 확인을 대조 — 멈추기 · 이어 가기 · 되감기 · 단계 정하기 · 맡는 사람 바꾸기는 「맡은 사람 · 관리자」, 옮기기 · 습관 답은 같은 확인을 거치도록 맞출 곳
- [x] 1.2 서버가 계산하거나 다시 읽을 수 있는 값 — 채택 전 점검의 경고 수 · 이름, 카드에서 시작한 건의 요청 내용 · 종류 · 확률, 습관 답의 확률 · 「어느 일 뒤」
- [x] 1.3 카드(onto-entry)의 내용을 쓰는 곳은 서버뿐인지 — 사건을 읽을 때(메일 · 채팅 요청 · 파일 · 타이머)와 「진행」 · 「아니요」 뒤의 상태만 (design 결정 3)
- [x] 1.4 고치기 전 코드에서 같은 시험이 실패하는 것을 기록 — 통합 CCA-I-01~04 0/4, 단위 CCA-U-01~05 0/5, 화면 F-CCA-01

## 2. 서버

- [x] 2.1 확인 하나(`controlOf` → owner · admin · null, `mayControl` → 근거 또는 403, 문구 한 · 영) — 진행 보기의 `controls.mine` 과 맡는 사람 바꾸기도 같은 함수
- [x] 2.2 옮기기: 확인 → 꼭 하는 단계 묻기 → 옮기기 → 원장 `ontology.case.move` `{ as, via: 'move' }` (스펙 「건을 옮기거나 습관 물음에 답하는 것은 …」)
- [x] 2.3 습관 답: 확인 → 서버가 읽은 「어느 일 뒤」 · 비율(없으면 0, 끝낸 일 없으면 빈 값) → 답 → 「네」면 옮기기와 원장 `via: 'habit'` · 「네」는 지도의 나가는 길로만(아니면 409, 아무것도 남지 않음)
- [x] 2.4 건 응답에 `controls.mine`
- [x] 2.5 카드에서 시작: 카드의 요청 내용 · 종류 · 파일 이름 · 판정 확률(후보 밖이면 없음), 카드가 묻지 않은 프로세스 400(잡은 카드는 놓음), 남의 카드 · 없는 카드 404(건 없음), 카드 없이는 「직접 시작」 · 확률 없음, 카드에 남는 고른 결과도 서버 값
- [x] 2.6 채택: 확인 칸이 없어도 점검 — 경고가 있으면 409 `check: 'refresh'`(한 · 영), 점검 오류는 503(단계 그대로), 원장에는 서버의 경고 수 · 그래프의 이름
- [x] 2.7 API 계약 문서 `server/lib/ontology/contracts.md`(채택 · 건 다루기)

## 3. 화면

- [x] 3.1 「다른 일로 옮기기」는 `controls.mine` 일 때만 — 인스턴스 화면 「이 건 다루기」 · 회사 지도의 건 패널
- [x] 3.2 습관 카드는 고른 일 · 수락만 보냄, 진행할지 묻는 카드는 고른 프로세스 · 시작 일 · 맡을 사람만 보냄
- [x] 3.3 `npx vite build` 통과

## 4. 시험

- [x] 4.1 단위 `server/test/case-control-authz.test.js` CCA-U-01~05 (카드에서 읽기 · 여러 프로세스 · 400 · 종류와 길이 · 습관 답의 값)
- [x] 4.2 통합 `server/test/case-control-authz.integration.test.js` CCA-I-01~04 (실제 DB · 실제 경로 · 지도 엔진, 그래프는 메모리 대역) — 403 · 200 · 원장 근거 · controls.mine, 습관 답 403 · 서버 값, 카드 값 · 400 · 직접 시작, 채택 409 refresh · 서버 수 · 그래프 이름
- [x] 4.3 Playwright F-CCA-01~03 (자기 스택) — 맡지 않은 참여자 PC 1280 · 휴대폰 390 밤(단추 없음 · 서버 403), 맡은 사람 PC 1280 · 휴대폰 390(옮기기 동작 · 원장), 지도 건 패널
- [x] 4.4 확인 칸 없이 「자동」으로 올리던 시험 · 스크립트를 점검 → 확인 순서로 — `ontology-classic.e2e.mjs` CI-13, `scripts/check-formal-graph.mjs`, `scripts/runmode-lecture.mjs`, `ontology-run` · `ontology-triggers` · `ontology-mapengine` · `ontology-edgecond` e2e, `process-ontology.spec.js` F-PO-13 정리
- [x] 4.5 이웃 회귀 — 단위 `ontology-*` · `map-case-view` · `routeErrors`, 통합 `ontology-declines` · `mapSources` · `mailFlow`, `ontology-classic.e2e.mjs`, `check-formal-graph --fake`, 화면 `map-case-view` · `onto-suggest-decline` · `process-formal` F-PO-27 · 28

## 5. 스펙 · 문서

- [x] 5.1 스펙 델타 `map-case-view` 「인스턴스 화면에서 건을 다룬다」(수정) · 두 요구 추가, `process-map-formal` 「채택 전 점검을 보고 …」(수정) · 본 스펙 「알려 둘 한계」의 채택 줄(델타로 못 바꾸는 절이라 이 PR 에서 직접)
- [x] 5.2 design.md(결정 다섯 · 구조 그림 · 흐름 그림 넷(옮기기 · 카드 시작 · 채택 · 습관 답) · 배포 변화 없음)
- [x] 5.3 CHANGELOG 한 줄, e2e/README §165, `openspec/specs/map-case-view/e2e/README.md`
- [x] 5.4 `openspec validate case-control-authz --strict`, spec-check 다시

## 6. 영상 · 마무리

- [x] 6.1 구현 설명 영상(1:11) 만듦 — 그림 셋 · 시험 사진 · 나레이션. [ ] 일부 공개 업로드(이 세션의 권한 확인에서 거절 — 업로드만 남음)
- [ ] 6.2 업로드 뒤 record.md 「## 영상」 링크 · 제작 파일 지우기
- [x] 6.3 PR ready → review-request.sh
