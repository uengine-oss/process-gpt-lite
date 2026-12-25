# 기록 — process-board-map-bpmn

## 요청 · 첨부

- 2026-12-25 11:27 PO 채팅(화면 사진 — 지도 프로세스의 「보드」를 누르면 「이 프로세스에는 아직 정의가 없어요」) — 지도의 프로세스도 보드, 보드는 정의를 읽어 곧바로 그림(메타데이터 · 동기화 없음), 보드에서 칸반 ↔ BPMN(태스크마다 걸린 건 수 열지도 · 태스크를 누르면 그 건). 받아쓰기 · 해석은 proposal.md.
- 앞 change `lite/process-board-first-workitem-view`(#327) 기록의 「## 피드백」 11:28 줄에서 넘어온 요청.

## 피드백

- 2026-12-25 13:37 PO 화면 녹화(병합된 첫 판 — 보드에서 카드를 연 화면, 장면 f02 · f05) — 「보드에서 클릭해서 들어가면 이쪽 목록은 아까 이 보드의 같은 상태에 있는 목록들이 보드 부분만 딱 떨어져서 남고 … 보드 부분은 여기 왼쪽에 남고 여기 해당 스테이터스 보드 남고 우측에 여기 보이는게 어떨까」 · 글 「보드 쪽에서도 되돌아가기가 있어서 전체 칸반이 보여지고」
  - 처리: 보드에서 연 건은 왼쪽에 그 보드의 그 열만(같은 거르기 · 연 건 표시), 오른쪽에 업무 화면. 왼쪽의 다른 건을 누르면 오른쪽만 바뀐다. 「‹ 보드」 · 업무 화면 머리의 「‹」는 보드를 연 때 그대로(거르기 · 칸반이나 BPMN · 고른 단계) 돌려준다. BPMN 의 단계 목록에서 열었으면 왼쪽은 그 단계의 건이다. 등록된 정의 · 지도 프로세스 보드 모두, 끝난 건(「완료」 열)도 같다. 휴대폰은 목록 ↔ 업무 화면(업무 화면의 「‹」 → 그 열 목록 → 「‹ 보드」). 보드의 주소를 업무 화면 주소에 실어(`?from=` · `?step`/`?col`) 저장이 없다(design D7). F-PBM-05 · 06, MB-U-06, F-WI-09.

## 결정 · 번호

- 갈래 A(곧바로 구현 · 스펙 · 설계는 구현 뒤 역으로). PO 요청이라 proposal 승인 없음. 「확인할 것」은 상식적인 추천안으로 정해 design 「위임 판단」에 까닭과 함께 적었다.
- 가지는 origin/main fc48226a(#327 병합)에서 갈라짐.
- 결정은 design.md D1~D9(별도 D-MMDD-NN 없음). 앞 change 의 D12(지도 건은 업무 화면 대신 인스턴스 화면)를 D4 가 바꿈.
- 운영 SQL · 설정 없음(deploy.json 없음). 보드용 저장도 없다 — 등록된 정의의 보드도 첫 판부터 볼 때 정의 · 엔진 상태에서 읽었으므로 걷어 낼 보드 전용 저장이 없었다.
- 앞 change 의 시험 셋을 이 change 의 결정에 맞게 고쳤다: `e2e/tests/feature/process-board.spec.js` F-PB-01(지도의 「보드」 → 지도 프로세스 보드 · 옮겨 온 정의는 링크 — D3), `process-board-workitem.spec.js` F-WI-09(끝난 건 주소에 `?col=__done&from=` · 왼쪽 열 목록 — D7), `server/test/work.integration.test.js` WI-I-12(지도의 스냅샷 정의로 도는 건도 업무 화면 · 다시 진행 · 버림 없음 — D4).

## 확인할 것의 답

- ① 지금 단계: 건 줄(`pro_po_cases`)의 마지막 인스턴스의 `bpm_proc_inst.current_activity_ids` 를 그대로 읽는다(두 엔진 모두 `actId` — BPMN 요소 id 와 같음). 따로 셈하지 않는다(D1 · D2).
- ② 동작: 승인 · 질문 · 다시 시도 · 알리기 · 진행(잡아 둔 단계)은 지도 엔진에 닿는다. 피드백은 대화의 모델이 출력을 고치는 길(지도 작업자는 Classic 피드백을 읽지 않음). 버림 · 다시 진행은 지도 건에 없다(버림 409 `map`, 다시 진행은 엔진이 거절)(D4).
- ③ 응답 시간(개발 DB · 500건): 보드 74ms · 목록 38ms(관리자) · 184ms(500건 모두 내 차례). 처음 4.1초 · 3.2초였던 목록을 조인 · 물질화로 고침(D8).

## 한 일

- **지도 프로세스의 보드** `/boards/map/<프로세스>` · `GET /api/boards/map/:key`(`server/lib/boards/mapBoard.js` 새): 볼 때 `procGraph` + `unfold` 로 열(key = `actId`), 카드는 건 줄의 지금 인스턴스(두 엔진), 거르기 · 병목 · 프로젝트 · 잡아 둔 단계는 첫 판 규칙 그대로, 아무것도 쓰지 않음. 보드 목록에 지도 프로세스(지금 건을 시작하는 것 · 건이 있는 것)가 함께 오름. 옮겨 온 정의가 있으면 그 보드로 가는 링크.
- **지도의 「보드」** 단추는 늘 지도 프로세스의 보드로(D3).
- **칸반 ↔ BPMN**(두 종류 보드 모두): `BpmnView` 위에 단계마다 건 수 꼬리표 · 열지도 · 병목(`src/components/board/boardBpmn.js` 새), 단계를 누르면 옆 목록에 그 건(병렬 단계 · 머문 시간 · 담당), 그림에 없는 단계 · 「완료」는 아래 단추로. 보기 · 고른 단계 · 거르기는 주소에(`?view=bpmn&task=`).
- **지도 건의 업무 화면**: 카드 → 업무 화면, 탭 「지금」 · 앞 단계 산출물 · 「요청」, 단추는 지도 엔진이 받는 것만, 지도가 잡아 둔 단계는 「진행」(맡은 사람 · 관리자)(D4).
- **보드에서 연 건**(PO 녹화 13:37): 왼쪽 `BoardColumnList`(새) · 오른쪽 업무 화면 · 「‹ 보드」 · 휴대폰 목록 ↔ 업무 화면(`src/components/board/boardFrom.js` 새 — 주소 읽기 · 카드 주소)(D7).
- **목록의 「내 차례」 조인**(등록된 정의 · 지도 모두)(D8).
- **예제 정의에 BPMN XML**(`server/scripts/demoBpmn.mjs` 새, `salesBoardDemo` · `costReviewDemo`)(D9).
- 파일: 서버 `server/lib/boards/mapBoard.js`(새) · `rules.js` · `service.js` · `work.js` · `workRules.js` · `routes/boards.js` · `lib/ontology/mapengine.js`(`todoView` 단계 지시), 화면 `src/views/BoardView.vue` · `MainView.vue` · `ProcessMapView.vue` · `src/components/board/WorkPanel.vue` · `BoardColumnList.vue`(새) · `boardBpmn.js`(새) · `boardFrom.js`(새) · `ProjectProcesses.vue` · `src/components/InstanceHeader.vue`, 영어 사전 `src/i18n/ko-en.json`.

## 시험

- 단위 `server/test/board-map-bpmn.test.js` MB-U-01~06 + 함께 도는 `work-rules` · `boards-rules` · `i18n-dictionary` · `ontology-mapengine` · `ontology-procbpmn` — 49/49.
- 서버 · DB `server/test/board-map.integration.test.js` MB-I-01~06 + `work.integration` WI-I-01~12 + `boards.integration` PB-I-01~07 — 25/25(개발 DB · 그래프 대역 · 지도의 실제 경로). MB-I-06: `[MB-I-06] 500건 — 보드 74ms · 허브 38ms(관리자) · 184ms(내 차례 500건)`.
- 화면 Playwright `e2e/tests/feature/process-board-map-bpmn.spec.js` F-PBM-01~06 6/6(자기 스택 · 지도 엔진 · 그래프 대역), 함께 `process-board.spec.js` F-PB-01~06 · `process-board-workitem.spec.js` F-WI-01~09 — 21/21. 사진 `e2e/pbm01~pbm06-*.png`(PC 1280 밝게 · 영어, 휴대폰 390 어둡게).
- `vite build` 통과.
- 독립 검증(spec-check) 14:11 고칠 것 4 → 모두 고침:
  - A2-2: 지도에서 멈춘 건(멈추기)에 서버가 거절하는 「진행」이 보이던 것 → 단추 없이 「이 건은 멈춰 있어요 — … 「이어 가기」…」(`work.js` 가 `pro_case_runs.paused` 를 읽음). MB-I-04 에 멈추기 → 409 → 이어 가기를 더함.
  - A4-1: 휴대폰 경계를 left-list-width 와 같은 760px 로(스펙 델타).
  - B3-1: design 구조 그림을 classDiagram 으로.
  - B4-1: BPMN 에서 같은 단계를 다시 누르면 목록이 닫히게(`BoardView.onPick`). F-PBM-02 에 다시 누름 · ✕ 를 더함.
- 같은 검증의 ⚠️ 가운데 고친 것:
  - A1-2: 500건 안내를 「넘으면」으로(두 보드가 한 건 더 읽어 넘었는지 봄 — 등록된 정의의 보드도 같이). MB-I-06 에 500건 안내 없음 · 501건 안내를 더함.
  - B1-2: 옮겨 온 정의 찾기를 `service.linkedDefOf` 하나로 합치고 부르는 곳이 없어진 `GET /boards/for-map` · `boardForMap` 을 지움. 앞 시험 PB-I-06 을 그에 맞춤.
  - A1-1 · A1-3 · A2-3 · A3-2 · A4-2~4 · B3-2 · B3-4 · B4-2: 스펙 델타 · design · proposal 의 글로.
- 고친 뒤 다시 돌린 결과(14:40): 단위 49/49, DB 25/25(`[MB-I-06] 500건 — 보드 66ms · 허브 38ms(관리자) · 184ms(내 차례 500건)`), 화면 F-PBM-01~06 · F-PB-01~06 · F-WI-01~09 21/21, i18n 3/3, `vite build` 통과.
- 독립 검증 2회차(14:49) 고칠 것 3 → 모두 고침:
  - B3-1: record.md 의 목소리 복제 대상 이름을 뺌.
  - B4-1: 업무 화면에서 병렬 건의 다른 단계로 바꾸면 보드 주소가 사라지던 것 → `step` 만 바꿈. 같은 갈래로 「건 전체 보기 →」(`?col` · `?from`)와 버린 뒤의 이동(연 때의 보드)도 보드 주소를 이음(⚠️ B4-3). F-PBM-05 에 거른 보드의 병렬 건 · 건 전체 보기를 더함.
  - B4-2: `from` 을 점을 푼 경로로 검사(`/boards/../settings` · `%2e%2e` 거절, 찾는 말의 `//` 는 받음). MB-U-06 에 더함.
- 2회차를 고친 뒤 · 데모 녹화의 결함을 고친 뒤 마지막으로 돌린 결과(15:50): 단위 49/49, DB 25/25(`[MB-I-06] 500건 — 보드 66ms · 허브 35ms(관리자) · 183ms(내 차례 500건)`), 화면 F-PBM-01~06 · F-PB-01~06 · F-WI-01~09 21/21, `vite build` 통과. 검증 3회차(15:46) 통과.
- 앞 change 의 시험(F-PB · F-WI)이 보관된 change 의 옛 경로(`openspec/changes/process-board-first-workitem-view/e2e/` 등)에 사진을 다시 만든다. 이 PR 에는 넣지 않고 지웠다.

## 영상

- 구현 설명: https://youtu.be/hgPsk2uCaFU (한국어 · 3:17 · 일부 공개) — 문제 ①(지도의 「보드」 → 「아직 정의가 없어요」 · PO 요청 셋) · 문제 ②(13:37 녹화 상황, 슬라이드로 다시 그림) → 원인 → 구성도 → 볼 때 읽는 흐름 → 칸반 ↔ BPMN → 보드에서 연 건 → 지도 건의 단추 → 결정 · 독립 검증에서 고친 것 → 실제 화면(시험 사진 8장 확대 · 휴대폰은 가로 틀 안) → 시험 · 시험하지 않은 것 → PO 가 고를 것 다섯. 나레이션은 로컬 Qwen3-TTS(목소리 복제), 대역 없음(그림 · 시험 사진만). 원본 폴더 `pgpt-pro/demo/explain/`(`scripts/process-board-map-bpmn.json`).
- 데모(한국어 · PC 1280 + 휴대폰 390 어둡게를 가로 틀 안에 · 3:25 · 일부 공개): https://youtu.be/fySdM12aslc — 「프로세스」 탭 → 보드 목록의 지도 프로세스 「견적 요청 처리(가상)」 → 지도 보드(정의를 볼 때 읽은 열 · 병목 견적서 작성 3건) → 「BPMN」 열지도 · 단계를 눌러 그 건 · 다시 눌러 닫기 · 찾는 말 → 단계 목록에서 연 건 = 왼쪽 그 열 · 오른쪽 업무 화면 · 다른 건으로 바꾸기 · 「‹ 보드」 → 칸반에서 연 건 → 윤가람의 「견적서 작성」 승인 → 지도 엔진이 「고객 회신」으로 → 「영업 관리(가상)」 보드의 BPMN → 휴대폰 목록 ↔ 업무 화면 → 넣지 않은 것. 작업 트리 dd747b4b 를 빌드해 띄운 자체 스택(회사 `pbmb-demo`), 가상의 회사 「가나정밀」. 대역: 회사 프로세스 지도(그래프)만 메모리 대역에 지어낸 프로세스를 넣음, 언어 모델 없음. 화면 · BFF · 개발 DB · 지도 엔진은 실제. 원본 폴더 `pgpt-pro/demo/product/process-board-map-bpmn-demo-ko/`.
- 데모 녹화 중에 찾은 것:
  - ① 승인 뒤 다음 단계도 같은 사람의 차례인데 그 양식 · 「승인」이 「냈어요」 줄에 가려 보이지 않음 → 고침(그 줄은 낸 단계의 양식만 가림 — `WorkPanel` `sentHere`, F-PBM-03). 영상은 고치기 전에 찍었다.
  - ② 보드가 앱의 첫 화면이면 위 막대의 이름 동그라미가 「?」 → 고침(보드 화면도 다른 화면처럼 `/me` 를 읽음).
  - ③ 보드에서 카드를 열 때 0.4~0.6초 빈 화면(보드 → 건의 페이지로 화면이 바뀜) — 고치지 않음, 남은 일.
  - ④ 카드의 담당에 「업무 에이전트」가 함께 보임 — design Risks 에 있음.
- 제작 파일 삭제 · 2026-12-25 15:46 · 11곳 · 약 414MB(설명 영상의 diagrams · extra · scripts · narration · preview · out · segments, 슬라이드 캐시 4장, 올린 폴더 `process-board-map-bpmn-explain-ko`, 데모 폴더 `process-board-map-bpmn-demo-ko`, /tmp 녹화 · 빌드 사본)

## 검증
- 검증 · 2026-12-25 14:11 · 단계 A+B · 고칠 것 4 · 물을 것 0 → 곧바로 구현하는 change — 계획 검토 없이: 고칠 것은 구현자가 고치고, 물을 것은 오케스트레이터가 사용자에게 (verify.md)
- 검증 · 2026-12-25 14:49 · 단계 A+B · 고칠 것 3 · 물을 것 0 → 곧바로 구현하는 change — 계획 검토 없이: 고칠 것은 구현자가 고치고, 물을 것은 오케스트레이터가 사용자에게 (verify.md)
- 검증 · 2026-12-25 15:46 · 단계 A+B · 통과 (verify.md)

## 검수 요청

- 검수 요청 · 2026-12-25 15:51
