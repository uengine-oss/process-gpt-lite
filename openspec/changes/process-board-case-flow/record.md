# 기록 — process-board-case-flow

## 요청 · 첨부

- 2026-12-25 22:11 PO 화면 녹화(22:02 · 6분 25초, 말로 지적) — 지도 프로세스의 보드에서 건 하나를 접수에서 다음 단계까지 밟아 봄. 받아쓰기 · 해석 · 첨부는 proposal.md. 녹화의 프로세스 이름과 얼굴은 저장소에 옮기지 않음.

## 결정 · 번호

- 갈래 A(곧바로 구현 · 스펙 · 설계는 구현 뒤 역으로). PO 요청이라 proposal 승인 없음. 「확인할 것」은 추천안으로 정해 design 「위임 판단」 · 「PO 가 고를 것」에 적음.
- 가지는 origin/main 559ad1e3 에서 갈라짐.
- 결정은 design.md D1~D7(별도 D-MMDD-NN 없음). 앞 change `process-board-map-bpmn` 의 D2(지도 보드에 「＋ 신청」 없음)를 D1 이, D4 의 「진행」을 D3 이 바꿈.
- 운영 SQL · 설정 없음(deploy.json 없음).

## 확인할 것의 답

- ① 갈림에 거부할 길이 없을 때: 「거부」를 더하고 까닭을 받아 건을 끝냄(design D3 · PO 가 고를 것 1).
- ② 이름 문제가 옛 데이터 때문인지: **실제 빈틈**. origin/main 코드의 새 건으로 재현함. 시작 문장으로 이름이 지어진 뒤 접수 내용을 내도 이름이 그대로였고, 이름 짓기 호출은 시작 때 한 번뿐이었음. 이제 첫 단계를 내면 그 내용으로 다시 지음. 예전에 시작한 건의 이름은 바뀌지 않음(범위 밖).

## 한 일

- **신규**: 모든 보드의 「＋ 신규」 — 정의 · 지도의 있는 시작을 부르고 건을 엶. 못 하면 꺼진 단추와 까닭.
- **접수**: 첫 단계의 출력이 요청 내용으로 채워져 열림.
- **결정**: 지도에서 바로 도는 건의 갈림길 단계에 길마다 단추. 고른 길로 감. 거부는 까닭 필수. 「단계 시작」과 가름. 방금 낸 사람의 다음 단계는 묻지 않음.
- **따라가기**: 단계를 넘기면 주소와 왼쪽 열이 그 건을 따라감.
- **찾아가기**: 보드 목록의 찾기 · 종류 탭, 보드의 「‹」는 온 곳으로. 지도 프로세스는 예전부터 목록에 있었으나 진행 중인 건이 많은 순서라 아래에 묻혀 있었음.
- **이름**: 첫 단계를 낸 내용으로 다시 지음. 사람이 붙인 이름은 그대로.
- **실행 카드**: 끝난 다른 단계의 로컬 실행은 한 줄로 접힘.
- 파일: 서버 `server/lib/ontology/decision.js`(새) · `mapengine.js` · `runmode.js` · `run.js`, `server/lib/boards/mapBoard.js` · `service.js` · `work.js` · `workRules.js` · `projects.js`, `server/lib/engine.js`, `server/routes/process.js` · `ontology.js`. 화면 `src/components/board/stepRuns.js`(새) · `WorkPanel.vue` · `BoardColumnList.vue` · `RequestSheet.vue` · `ProjectProcesses.vue` · `boardFrom.js`, `src/components/ChatColumn.vue`, `src/views/BoardView.vue` · `MainView.vue` · `ProcessMapView.vue`, `src/i18n/ko-en.json`.

## 시험

@@TEST@@

## 영상

## 검증

## 검수 요청
- 검증 · 2026-12-25 22:42 · 단계 A+B · 고칠 것 2 · 물을 것 1 → 곧바로 구현하는 change — 계획 검토 없이: 고칠 것은 구현자가 고치고, 물을 것은 오케스트레이터가 사용자에게 (verify.md)
- 검증 · 2026-12-25 22:50 · 단계 A+B · 고칠 것 1 · 물을 것 1 → 곧바로 구현하는 change — 계획 검토 없이: 고칠 것은 구현자가 고치고, 물을 것은 오케스트레이터가 사용자에게 (verify.md)
