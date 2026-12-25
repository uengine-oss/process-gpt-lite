# ADR: 지도의 프로세스도 보드(정의를 볼 때 읽음 · 저장 없음) · 칸반 ↔ BPMN 열지도 · 지도 건의 업무 화면 · 보드에서 연 건은 왼쪽에 그 열

- 상태: 제안 · 2026-12-25
- 결정 기록: 이 문서의 D1~D9(별도 D-MMDD-NN 없음). 근거는 PO 채팅 12-25 11:27, PO 녹화 12-25 13:37 피드백
- 스펙: `openspec/specs/process-board` — 바뀜 2(「프로세스 보드는 등록된 프로세스 정의 하나의…」 · 「카드는 진행 상태만 보이고…」), 더함 4(지도의 프로세스도 보드 · 칸반 ↔ BPMN · 지도 건의 업무 화면 · 보드에서 연 건)
- 앞 change: `process-board-first-workitem-view`(#327, 병합됨). 그 D12 를 이 문서 D4 가 바꾼다
- PR: uengine-oss/process-gpt-lite (가지 `feat/process-board-map-bpmn`)

## Context

- 첫 판의 보드는 Process GPT(Classic) 정의만 다뤘다. 지도에서 프로세스를 고르고 「보드」를 누르면 두 갈래였다. 옮겨 온 정의가 있으면 그 정의의 보드로 갔다. 없으면 「이 프로세스에는 아직 정의가 없어요」 화면이 떴다. 그래서 회사 프로세스 지도에서 도는 일은 보드에 보이지 않았다(proposal 화면 사진).
- PO 요구는 넷이다.
  - ① 지도의 프로세스도 보드가 있어야 한다.
  - ② 보드는 만드는 것이 아니다. 정의를 읽어 곧바로 그리는 화면이고, 보드용 메타데이터 · 동기화가 없어야 한다.
  - ③ 보드에서 칸반과 BPMN 을 오간다. BPMN 에서는 태스크마다 몇 건이 걸려 있는지 열지도로 보이고, 태스크를 누르면 그 건들이 보인다.
  - ④ 같은 날 녹화(13:37): 보드에서 카드를 열면 왼쪽 목록이 진행 중인 건 전체로 바뀐다. 그러지 말고 그 보드의 같은 상태(열)만 남기고 오른쪽에 업무 화면을 보인다. 되돌아가기로 칸반 전체가 보여야 한다.
- 이미 있던 것은 다음과 같다.
  - 지도 프로세스 읽기: `run.js` 의 `procGraph`(다듬은 흐름 포함) · `unfold`(BFS 펼침) · `actId`(단계 → BPMN 요소 id).
  - 지도 프로세스의 BPMN: `procbpmn.processBpmn` — `GET /ontology/processes/:proc/bpmn`, 저장 없음.
  - 지도 건 줄 `pro_po_cases`: 엔진 두 가지 `map` · `bpm`, 인스턴스 배열, 요청 값.
  - 지도 엔진 제출: `engine.submitTodo` → `mapengine`.
  - 지도의 「진행」: `runmode.decide`.
  - 첫 판의 보드 규칙: `rules.js` 의 `columnsOf` · `cardOf` · `bottleneck` · `filterCards`.
  - 업무 화면: `work.js` · `WorkPanel`.
  - BPMN 그림: `BpmnView` — markers · heat · badges · pickable.

## Goals / Non-Goals

**Goals:**
- 지도 프로세스의 보드를 그 정의를 볼 때 읽어서 그린다. 정의 · 양식 · 연결 · 보드 행 · 그래프 어디에도 쓰지 않는다.
- 등록된 정의와 지도 프로세스의 보드 모두 칸반 ↔ BPMN 을 오간다. BPMN 에서는 단계마다 건 수 · 열지도 · 병목을 보이고, 단계를 누르면 그 건, 건을 누르면 업무 화면이 열린다. 보기 · 고른 단계 · 거르기는 그대로 남는다.
- 지도 건도 카드에서 업무 화면이 열린다. 단추는 지도 엔진이 받는 동작만 둔다.
- 보드에서 연 건은 왼쪽에 그 열, 오른쪽에 업무 화면을 둔다. 「‹ 보드」를 누르면 보드가 연 때 그대로 돌아온다.
- 건 수백 개에서도 보드 · 목록이 1초 안에 읽힌다.

**Non-Goals:**
- 지도 정의 편집 · 프로세스 다듬기 화면.
- 지도 건의 A2UI 단계 화면을 업무 화면에 넣는 일 — 남은 일.
- 지도 프로세스 보드의 「＋ 신청」 · 일괄 처리 — D2 · PO 가 고를 것 2.
- 운영 데이터 구조 바꾸기. 이 change 에는 SQL 이 없다.

## Decisions

### 한눈에

| # | 결정 | 버린 길 |
|---|---|---|
| D1 | 지도 프로세스의 보드 = 볼 때 `procGraph` + `unfold` 로 열을 만든다(열 key = `actId` = BPMN 요소 id). 저장은 없다 | 지도 프로세스마다 보드용 스냅샷 정의 · 열 메타데이터를 만들어 맞추기 |
| D2 | 카드 = `pro_po_cases` 의 지금 인스턴스(마지막). 두 엔진 모두 해당하고, 프로젝트는 첫 인스턴스로 묶는다. 「＋ 신청」 · 일괄 처리는 없다 | 첫 인스턴스로 읽기 · 지도 보드에 신청 양식 두기 |
| D3 | 지도의 「보드」 = 그 지도 프로세스의 보드. 옮겨 온 정의의 보드는 링크로 둔다 | 옮겨 온 정의가 있으면 그 정의의 보드로 곧바로 보내기(첫 판) |
| D4 | 지도 건도 업무 화면을 연다(앞 change D12 를 바꿈). 단추는 지도 엔진이 받는 동작만 둔다 | 인스턴스 화면으로 돌려보내기 유지 · 버림 · 다시 진행을 Classic 처럼 두기 |
| D5 | BPMN 보기 = `BpmnView` 를 다시 쓴다. 건 수는 화면이 거른 카드에서 센다(`boardBpmn.js`) | 개선 분석의 `HeatBpmn` · 건 수 API 따로 두기 |
| D6 | 보기 · 고른 단계 · 거르기는 주소에 둔다(`?view=bpmn&task=`) | 화면 안 상태로 두기 |
| D7 | 보드에서 연 건 = 주소에 보드 주소와 열을 붙인다(`?from=` · `?step`/`?col`). 왼쪽은 `BoardColumnList`, 휴대폰은 `?list=1` | 보드 화면 안에 업무 화면 띄우기 · 서버에 「마지막 보드」 저장 · 진행 중인 건 목록을 열로 거르기 |
| D8 | 목록의 「내 차례」 = 할 일 표를 한 번 훑는 조인(물질화한 두 부분) | 건마다 EXISTS 로 보기 |
| D9 | 예제 정의(salesBoardDemo · costReviewDemo)에 설계기가 저장했을 BPMN XML 을 넣는다 | 보드가 정의 JSON 에서 BPMN 을 그려 주기 |

### D1 지도 프로세스의 보드 — 정의를 볼 때 읽는다, 저장 없음

- `GET /api/boards/map/:key` 는 `mapBoard.getMapBoard` 가 처리한다.
  - `mapDefinition` 은 `procGraph(key)` 로 지도가 지금 가진 그 프로세스를 읽는다. 사람이 다듬었으면 다듬은 흐름이고, 이것이 건이 도는 흐름이다.
  - 시작마다 `unfold(view, entry, theta).nodes` 로 펼친다. 주 시작이 먼저다. 이 펼침은 그 프로세스의 BPMN 보기(`procbpmn.viewAndEntry`)와 같다.
  - `rules.mapColumnsOf(walks, tasks, { idOf: actId, extra: stepsAt(rows) })` 로 열을 만든다. 펼친 순서 · 중복 없음 · 역할 · 에이전트 단계를 따르고, 지금 건이 가 있지만 정의에 없는 단계는 「완료」 앞에(offMap) 둔다. 스냅샷의 `intake` 는 빠진다.
- 열 key 는 `actId(단계)` 다. 이 값은 두 엔진의 `activity_id` 와 같다. 지도 엔진 건의 `todolist.activity_id` 도, 스냅샷 정의의 활동 id 도 `actId` 다. 지도 BPMN 의 요소 id 도 같다. 그래서 칸반 열 · BPMN 요소 · 건의 현재 단계 배열이 한 key 로 이어진다(MB-U-05).
- 보드 목록(`listBoards`)에는 `mapBoards` 가 더해진다. 지도의 `Process` 노드를 한 번 읽고, 그 가운데 지금 건을 시작하는 것(`events.listableOf` — 자동 · 제안)과 건이 있는 것을 남긴다.
- 아무것도 쓰지 않는다. MB-I-03 이 정의 · 양식 · 연결 행 수와 그래프 쓰기 수를 읽기 전과 비교하고, F-PBM-01 도 같은 확인을 한다.
- **버린 길**:
  - (a) 지도 프로세스마다 보드용 스냅샷 정의(`proc_def onto_…`)를 만들어 Classic 보드로 보이는 길. 정의와 그 동기화가 생기는데, PO 가 바로 이것을 하지 말라고 했다. 또 지도 엔진(`map`)의 건에는 정의가 아예 없다.
  - (b) 보드용 열 메타데이터 표를 두는 길. 지도가 다듬어질 때마다 맞춰야 하고, 어긋나면 열과 건이 따로 논다.

### D2 카드 — 건이 지금 도는 인스턴스, 두 엔진 모두

- 건 줄(`pro_po_cases`)의 `instances[cardinality]` 가 지금 도는 인스턴스다. 스냅샷 엔진(`bpm`)은 옮기기 · 되감기를 할 때 옛 인스턴스를 닫고 새 인스턴스를 뒤에 붙인다. 지도 엔진(`map`)은 인스턴스가 하나이고 `current_activity_ids` 를 열린 할 일로 맞춘다. 어느 쪽이든 「지금 단계」는 그 인스턴스의 `current_activity_ids` 다(확인할 것 ①의 답). 카드는 첫 판의 `cardOf` 를 그대로 쓴다.
- 건 줄이 끝났거나 일찍 멈춘 건은 인스턴스가 무엇이라 하든 「완료」로 본다(`mapCaseInst`).
- 프로젝트 묶음은 건의 첫 인스턴스에 건다(`projectKeyOf`). 옮겨도 그대로 남고, 업무 화면의 「프로젝트에 묶기」도 첫 인스턴스로 묶는다(MB-I-05).
- 「＋ 신청」 · 일괄 처리는 없다. 지도 건은 시작 카드(대화 · 메일 · 파일 — `events.js`)로 시작하고, 지도 단계의 양식(「<단계> 결과」)에는 함께 낼 고르기가 없다. 보드 머리에 「새 건은 대화 · 메일의 시작 카드로 시작해요」를 보인다.
- **버린 길**:
  - 첫 인스턴스로 읽는 길. 옮긴 건이 옛 단계 열에 남는다.
  - 지도 보드에 신청 양식을 두는 길. 시작 카드의 판단(어느 프로세스 · 어느 시작)과 두 갈래가 된다 — PO 가 고를 것 2.

### D3 지도의 「보드」 = 지도 프로세스의 보드, 옮겨 온 정의는 링크로

- 첫 판에서는 지도의 「보드」가 옮겨 온 정의의 보드로 갔다(`boardForMap` · `GET /boards/for-map`). 이제는 늘 `/boards/map/<프로세스>` 로 간다. 그래서 부르는 곳이 없어진 그 경로를 지우고, 옮겨 온 정의 찾기는 `service.linkedDefOf` 하나로 합쳤다(검증 B1-2). 옮겨 온 정의가 있으면(`pro_def_links`, 스냅샷이 아닌 것) 그 보드에 「옮겨 온 Process GPT 정의 「<이름>」의 보드 →」 링크를 둔다. 그 정의가 Process GPT 엔진에서 아직 돌리는 건은 그 링크로 본다(F-PB-01).
- **버린 길**: 옮겨 온 정의가 있으면 그 정의의 보드로 곧바로 보내는 길(첫 판 그대로). 지도로 옮긴 뒤 지도에서 도는 건이 보드에 보이지 않는다.

### D4 지도 건도 업무 화면을 연다 — 지도 엔진이 받는 동작만 (앞 change D12 를 바꿈)

앞 change D12 는 「지도가 돌리는 건은 업무 화면을 열지 않고 인스턴스 화면으로 돌려보낸다」였다. 그때는 지도 프로세스의 보드가 없어서, 지도 건이 업무 화면에 올 길이 주소 하나뿐이었다. 이제 지도 보드의 카드가 그 길이 되었으므로 업무 화면을 연다. 동작마다 지도 엔진에 실제로 닿는지를 확인하고(확인할 것 ②), 닿는 것만 둔다.

| 동작 | 지도 건 | 근거 |
|---|---|---|
| 승인 | 있음 — 기존 `POST /todos/:id/submit` → `engine.submitTodo` → `mapengine`(지도가 다음 단계를 정함) | MB-I-04 · F-PBM-03(지도 엔진이 「고객 회신」으로 옮김) |
| 질문하기 | 있음 — 같음(모델이 답만) | 첫 판 그대로 |
| 피드백 보내기 | 있음 — 대화의 모델이 출력을 고친다 | 지도 작업자는 `todolist.feedback` 을 읽지 않는다. 그래서 Classic 의 `FB_REQUESTED` 길로는 닿지 않는다(`agentWrites` 끔) |
| 진행 | 지도가 잡아 둔 단계에서, 건을 맡은 사람 · 관리자에게 — `POST /ontology/steps/:id {action:'go'}`(지도의 「진행」 그대로) | `runmode.decide` 가 `mayControl` 과 `waiting` 을 확인한다. 맡을 사람이 없으면(`unbound`) 안내만 한다. 누가 지도에서 건을 멈췄으면(`pro_case_runs.paused`) 지도가 「진행」을 409 로 거절하므로 단추를 두지 않고 「이어 가기」를 안내한다(검증 A2-2 · MB-I-04) |
| 다시 시도 · 알리기 | 있음 — 같음 | |
| 다시 진행 | 없음 | `resubmitTodo` 가 지도 건을 거절한다. 지도는 자기 쓸기로 다시 잇는다 |
| 버림 | 없음 — 409 `map` | `is_deleted` 로 지우면 `pro_po_cases` 줄과 어긋난다. 지도 건은 지도에서 멈춘다 |

- 탭에 「요청」을 더한다(`requestTab`). 지도 건에는 요청 접수 단계가 없어서, 건 줄의 요청(제목 · 내용 · 고객 · 보낸 사람)을 맨 끝 탭으로 둔다. 지도 단계의 지시는 `todoView.step.instruction` 이다.
- 건 줄이 없는 스냅샷 인스턴스(`onto_…` 이지만 건 줄이 없음 — WI-I-12)도 지도 건으로 본다. 다시 진행 · 버림이 없고, 보드는 없다(`board: null`).
- 인스턴스 화면의 「지금 단계 업무 화면 →」은 진행 중인 건이면 지도 건에도 보인다. 그래서 첫 판의 `snap` 숨김을 걷어 냈다.
- **버린 길**:
  - (a) D12 유지(인스턴스 화면으로 돌려보내기). PO 요구 「카드 → 그 단계 업무 화면」이 지도 보드에서만 어긋난다.
  - (b) 버림을 Classic 처럼 `is_deleted` 로 하는 길. 건 줄 · 지도의 지켜보기와 어긋난다.
  - (c) 피드백을 `FB_REQUESTED` 로 보내는 길. 아무도 집지 않아 「쓰는 중」에 멈춘다.

### D5 BPMN 보기 — `BpmnView` 를 다시 쓰고, 건 수는 화면이 거른 카드에서 센다

- 그림: 등록된 정의는 `BpmnView :def-id` 를 쓴다(그 정의의 저장된 BPMN). 지도 프로세스는 `GET /ontology/processes/:proc/bpmn` 의 XML 을 쓴다(저장 없음 — 그 프로세스의 BPMN 보기와 같은 생성기). 요소 id 가 열 key 와 같으므로 따로 맞출 것이 없다.
- 칠하기: `boardBpmn.js` 의 `boardOnBpmn(columns, cards, {bottleneck, picked})` 가 칠할 값을 돌려준다.
  - 건 수는 열마다 화면의 카드(서버가 거른 것)를 센다. 병렬 건은 두 단계 모두에 센다. 칸반의 열에 보이는 카드 수와 같다(MB-U-03). 열 머리의 평균 · 가장 오래 · 병목은 첫 판처럼 거르기 전의 건으로 센다(`stats` · `bottleneck`) — 거른 몇 건으로 병목이 바뀌지 않게.
  - 병목은 `fl-bott` · v 1 이고 꼬리표는 「병목 · N건」이다.
  - 나머지는 `min(0.79, n/max)` 로 진하기 `fl-heat1~3` 을 정한다. 0건은 `fl-calm` 이고 꼬리표가 없다.
  - 요소에 `data-count` 와 제목(「<단계> · 진행 중 N건」)을 단다.
- 단계를 누르면(`pickable` → `columnOfPick`) 옆 목록에 그 열의 건이 나온다. 같은 단계를 다시 누르면 목록이 닫힌다(아래 단추 · ✕ 와 같음 — 검증 B4-1). 레인 · 화살표는 목록을 그대로 둔다. 그림에 없는 단계(`offDiagram`)와 「완료」는 목록 아래 단추로 고른다.
- **버린 길**:
  - (a) 개선 분석의 `HeatBpmn`. `/improve` 의 권한 아래에 있고, `xml` 을 받지 않으며, 터치가 없고, 꼬리표로만 고를 수 있다.
  - (b) 서버가 단계별 건 수 API 를 따로 두는 길. 칸반과 수가 어긋날 수 있고, 거르기를 두 번 구현해야 한다.

### D6 보기 · 고른 단계 · 거르기는 주소에

- `?view=bpmn` 과 `?task=<열>` 을 거르기(`stage · status · owner · q · project`)와 같은 물음에 둔다. 바꿀 때는 `router.replace` 로 물음만 바꾼다. 보드는 화면에 그대로 있고 다시 읽기만 한다.
- **버린 길**: 화면 안 상태로 두는 길. 다시 열거나 업무 화면에서 돌아오면 사라진다.

### D7 보드에서 연 건 — 왼쪽에 그 열, 오른쪽에 업무 화면 (PO 녹화 12-25 13:37)

- 카드를 열 때(`BoardView.openInst` → `boardFrom.cardPage`) 주소에 보드의 주소와 열을 붙인다. 열린 건은 `/routines/<건>/work?step=<열>&from=<보드의 fullPath>`, 끝난 건은 `/routines/<건>?col=<열>&from=…` 이다. 보드의 fullPath 에는 프로세스 · 거르기 · 보기 · 고른 단계가 다 들어 있다.
- `MainView` 는 `boardFromOf(route.query)` 가 이 앱의 보드 주소를 돌려줄 때만 왼쪽에 `RoutineList` 대신 `BoardColumnList` 를 둔다.
- `BoardColumnList` 는 그 보드를 보드와 같은 API · 같은 거르기로 읽는다(`from.api` — 거르기만, 보기 · 단계는 뺌). 그리고 그 열의 건을 보드와 같은 규칙으로 고른다(「완료」 열은 끝난 건, 그 밖은 열린 건). BPMN 의 단계 목록에서 열었으면 그 단계가 곧 그 열이다.
  - 지금 연 건에 표시를 한다(`data-current` · `aria-current`).
  - 다른 건을 누르면 같은 `from` 으로 그 건의 주소로 간다. 오른쪽만 바뀐다.
  - 엔진이 건을 옮기면(`process` 사건 · 30초) 다시 읽는다.
- 되돌아가기: 왼쪽 「‹ 보드」와 업무 화면 머리의 「‹」(PC)는 `from.to` 로 간다. 거르기 · 칸반이나 BPMN · 고른 단계가 연 때 그대로다.
- 휴대폰: 업무 화면의 「‹」는 `?list=1` 을 더해 그 열의 목록을 페이지 전체로 보인다. 이때 `MainView` 는 대화 칸을 감춘다. 목록에서 건을 누르면 `list` 없이 그 건으로 가고, 목록의 「‹ 보드」는 보드로 간다.
- 받는 주소는 이 앱의 보드 하나뿐이다. 경로(물음 앞)에 `//` · `\` 가 있거나, 점(`..` · `%2e%2e`)을 푼 경로가 `/boards/<정의>` · `/boards/map/<프로세스>` 가 아니면 받지 않는다(MB-U-06 — 검증 2회차 B4-2). 찾는 말의 글자는 보지 않는다. 링크 너머로 아무것도 새지 않는다.
- 업무 화면 안에서 가는 길도 보드 주소를 잇는다(검증 2회차 B4-1 · B4-3). 병렬 건의 다른 단계로 바꾸면 `step` 만 바뀌어 왼쪽이 그 단계의 열이 된다. 「건 전체 보기 →」는 `?col=<그 단계>&from=` 을 붙인다. 버린 뒤에는 연 때의 보드로 간다.
- 낸 뒤의 줄: 「「승인」으로 냈어요」는 건이 다음 단계로 가도 남는다(앞 change F-WI-05). 그 줄이 가리는 것은 낸 그 단계의 양식 · 단추뿐이다. 다음 단계도 같은 사람의 차례면(지도의 「견적서 작성」 → 「고객 회신」) 그 양식과 「승인」이 보인다. 데모 녹화에서 찾은 결함이다(F-PBM-03).
- **버린 길**:
  - (a) 보드 화면(`BoardView`) 안에 업무 화면(`WorkPanel`)을 띄우는 길. 업무 화면의 아래쪽(그 건의 대화 — 출력 고치기 · 질문)은 `MainView` 의 대화 칸에 있다. 둘로 나뉘거나 대화 칸을 다시 만들어야 한다.
  - (b) 서버나 기기에 「마지막으로 본 보드」를 저장하는 길. 탭 · 기기마다 어긋나고, 보드용 저장이 생긴다(D1 의 원칙).
  - (c) 진행 중인 건 목록(`RoutineList`)을 그 열로 거르는 길. 보드의 열 판단(현재 단계 배열 · 병렬 · 지도 건의 지금 인스턴스)과 다른 목록이 된다.

### D8 목록의 「내 차례」 — 할 일 표를 한 번 훑는 조인

- 처음에는 건마다 EXISTS(할 일)를 봤다. 그러다 MB-I-06(500건)에서 목록이 4.1초 걸렸다. 등록된 정의 쪽(Classic `mine`)도 같은 모양이어서 함께 조인으로 바꿨다(1974ms → 17ms).
- 지도 쪽에는 함정이 하나 더 있었다. 건의 지금 인스턴스가 식(`instances[cardinality]`)이다. 그래서 막 많이 들어온 뒤처럼 통계가 맞지 않으면, 계획기가 건마다 할 일 표 전체를 한 번씩 읽었다(3.2초).
  - 고친 방법: 「이 사람의 열린 할 일」과 「열린 건의 지금 인스턴스」를 각각 한 번 읽는 물질화한 두 부분(`with … as materialized`)으로 나눈 뒤 맞췄다.
  - 결과: 500건에서 보드 74ms, 목록 38ms(관리자), 500건 모두가 내 차례인 사람은 184ms(확인할 것 ③의 답).
- `pro_case_steps.todo_id = t.id` 는 형 변환 없이 비교해 색인을 쓴다.

### D9 예제 정의에 BPMN XML

- 시연 · 시험 예제(`salesBoardDemo` · `costReviewDemo`)는 설계기가 저장하는 JSON(활동 · 갈림길 · 사건 · 흐름)으로 쓰여 있었다. 그런데 `bpmn` 은 비어 있어서 BPMN 보기가 그릴 것이 없었다. 그래서 `scripts/demoBpmn.mjs` 가 같은 JSON 에서 지도와 같은 생성기(`casebpmn.createBpmnXml` — 왼쪽 → 오른쪽, 역할마다 레인)로 XML 을 만들어 넣는다. 제품은 이것을 부르지 않는다. 실제 Process GPT 정의는 설계기가 XML 을 저장한다.
- **버린 길**: 보드가 정의 JSON 에서 BPMN 을 그려 주는 길. 사람이 설계기에서 그린 배치를 무시하게 된다.

## 재사용한 것(새로 만들지 않음)

- 지도: `run.procGraph` · `unfold` · `actId`, `procbpmn.processBpmn`(지도 BPMN), `events.listableOf`, `mapengine`(제출 · `todoView`), `runmode.decide`(진행), `casebpmn.createBpmnXml`(예제 XML).
- 보드: `rules.cardOf` · `bottleneck` · `filterCards` · `columnsOf`, `service.heldOf` · `BOARD_MAX`, `projects.js`, `processes.INVOLVED`(보는 규칙).
- 화면: `BpmnView`(markers · heat · badges · attrs · pickable), `WorkPanel`, 보드 카드의 모양 · `boardApi` 의 `span` · `columnColor` · `nameOf`.

## 여러 사용자 · 여러 대일 때

- 상태가 없다. 보드 · BPMN · 왼쪽 목록은 모두 볼 때 공유 저장소(DB · 회사 그래프)에서 읽는다. 「돌아갈 보드」는 주소에만 있다. 서버 여러 대가 같은 답을 낸다.
- 무거운 일이 없다. 읽기 몇 번(그래프 한 번 · SQL 서너 번)이고, 500건에서도 100ms 안팎이다.
- 다시 읽는 주기: 연 보드와 왼쪽 열 목록은 엔진이 건을 옮길 때(`process` 사건 — 0.8초 모아서)와 화면이 보이는 동안 30초마다 보드를 한 번 읽는다. 한 사람이 보드 하나를 열어 두면 30초에 한 번, 500건 상한 안의 읽기다. 측정값(보드 74ms · 목록 38ms)은 개발 DB 에서 한 사람이 읽은 것이고, 여러 사람이 함께 열 때는 운영에서 `/api/boards*` 응답 시간을 지켜본다(검증 A3-2 · B3-4).
- 500건 상한: 첫 판과 같이 500건을 넘으면 최근 500건만 읽는다. 한 건을 더 읽어 「넘었는지」만 보고, 꼭 500건이면 안내하지 않는다(process-board 「보이는 건과 회사 경계는…」의 「넘으면」 — 등록된 정의의 보드도 같이 고침, 검증 A1-2 · MB-I-06).

## 그림

### 구조

```mermaid
classDiagram
  class BoardView {
    <<view>>
    칸반 | BPMN (?view=bpmn&task=)
    openInst(card, col) → cardPage
    onPick(pick) → 그 단계 여닫기
  }
  class boardBpmn {
    <<module · 새로 만듦>>
    countsOf(columns, cards)
    boardOnBpmn(columns, cards, bottleneck, picked)
    offDiagram(columns, drawn)
    columnOfPick(columns, pick)
  }
  class boardFrom {
    <<module · 새로 만듦>>
    boardFromOf(query) → to · api · filters · view · task | null
    cardPage(card, colKey, from)
  }
  class BoardColumnList {
    <<component · 새로 만듦>>
    왼쪽: 그 보드의 그 열 · 연 건 표시 · ‹ 보드
  }
  class MainView {
    <<view · 고침>>
    boardFrom → BoardColumnList | RoutineList
    ?list=1 (휴대폰 목록)
  }
  class WorkPanel {
    <<component · 고침>>
    「‹」 → from.to | ?list=1 | 지도 보드
    진행 단추 · 멈춘 건 안내
  }
  class BpmnView { <<component>> markers · heat · badges · pickable }
  class mapBoard {
    <<service · 새로 만듦>>
    mapBoards(user) 목록
    getMapBoard(user, key, filters)
    mapDefinition(key) → procGraph + unfold
    casesOf(key) → 건 줄 ⋈ 지금 인스턴스
    mapCaseOf(inst) · projectKeyOf(inst)
  }
  class service {
    <<service · 고침>>
    listBoards(user) (정의 + 지도)
    getBoard(user, defId, filters)
    linkedDefOf(key) · heldOf(todoIds) · cardOf · BOARD_MAX
  }
  class rules {
    <<module · 고침>>
    mapColumnsOf · stepsAt · mapCaseInst
    columnsOf · bottleneck · filterCards
  }
  class work {
    <<service · 고침>>
    workOf(user, inst) — 지도 건 · 진행 · 멈춤
  }
  class workRules {
    <<module · 고침>>
    actionsFor(code, map, release) · requestTab · mapStepsOf
  }
  class run { <<module>> procGraph · unfold · actId }
  class procbpmn { <<module>> processBpmn }
  class runmode { <<module>> decide · resumeCase · controlOf }
  class pro_po_cases { <<table>> bundle · engine · instances[] · request · status }
  class bpm_proc_inst { <<table>> current_activity_ids }
  class todolist { <<table>> activity_id · user_id · status }
  class pro_case_steps { <<table>> state · hold_item · why }
  class pro_case_runs { <<table>> paused }
  class pro_def_links { <<table>> proc_key → proc_def_id }

  BoardView --> boardBpmn
  BoardView --> BpmnView
  BoardView --> boardFrom
  MainView --> BoardColumnList
  MainView --> WorkPanel
  BoardColumnList --> boardFrom
  WorkPanel --> boardFrom
  BoardView ..> service : GET /boards/:def
  BoardView ..> mapBoard : GET /boards/map/:key
  BoardColumnList ..> mapBoard : 같은 API · 같은 거르기
  BoardView ..> procbpmn : GET /ontology/processes/:proc/bpmn
  WorkPanel ..> work : GET /work/:inst
  WorkPanel ..> runmode : POST /ontology/steps/:id go
  mapBoard --> run
  mapBoard --> rules
  mapBoard --> service
  mapBoard --> pro_po_cases
  mapBoard --> bpm_proc_inst
  mapBoard --> todolist
  service --> pro_def_links
  service --> pro_case_steps
  work --> workRules
  work --> mapBoard
  work --> pro_case_runs
  work --> runmode
```

- 화면은 `BoardView`(보드)와 `MainView`(건의 페이지 — 왼쪽 목록 + 오른쪽 업무 화면)로 나뉜다. 둘은 주소(`?from` · `?step`/`?col`)로만 이어진다.
- 서버의 새 모듈은 `mapBoard` 하나다. 보드 규칙(`rules`) · 카드(`cardOf`) · 잡아 둔 단계(`heldOf`) · 옮겨 온 정의(`linkedDefOf`)는 등록된 정의의 보드와 함께 쓴다.


### 흐름 — 지도 프로세스의 보드를 볼 때(아무것도 쓰지 않음)

```mermaid
sequenceDiagram
  participant P as 사람(브라우저)
  participant B as BFF mapBoard
  participant G as 회사 그래프
  participant D as DB
  P->>B: GET /api/boards/map/p:quote?q=…
  B->>G: procGraph(p:quote) — 다듬은 흐름
  G-->>B: tasks · edges · entries
  B->>B: unfold(주 시작 먼저) → 열(key = actId)
  B->>D: 건 줄 ⋈ 지금 인스턴스(instances[마지막]) · 보는 규칙
  D-->>B: 건 · 현재 단계 배열
  B->>D: 그 인스턴스들의 할 일 · 잡아 둔 단계
  B-->>P: columns · cards · stats · bottleneck · map.linked
  Note over B,D: 쓰는 것 없음 (MB-I-03 · F-PBM-01)
  alt 지도 연결 안 됨
    B-->>P: 503 no_map
  else 없는 프로세스 / 루틴
    B-->>P: 404 not_found / 400 routine
  end
```

### 흐름 — 보드에서 연 건 · 다른 건 · 되돌아가기

```mermaid
sequenceDiagram
  participant P as 사람
  participant BV as BoardView
  participant MV as MainView
  participant L as BoardColumnList
  participant W as WorkPanel
  P->>BV: 카드 「마루식품 견적」(견적서 작성, ?q=견적)
  BV->>MV: /routines/onto-map.1/work?step=t_…&from=/boards/map/…?q=견적
  MV->>L: 왼쪽(from 이 이 앱의 보드 주소일 때만)
  L->>L: GET /api/boards/map/…?q=견적 → 그 열의 건 2 · 지금 건 표시
  MV->>W: 오른쪽 업무 화면(GET /api/work/onto-map.1?step=…)
  P->>L: 「라온전자 견적」
  L->>MV: /routines/onto-map.2/work?step=t_…&from=(같음)
  Note over L: 왼쪽은 그대로 · 표시만 옮김
  alt PC
    P->>L: 「‹ 보드」 (또는 업무 화면의 「‹」)
    L->>BV: from 그대로 → 칸반 · 찾는 말 「견적」
  else 휴대폰
    P->>W: 「‹」
    W->>MV: ?list=1 → 목록만(대화 칸 감춤)
    P->>L: 「‹ 보드」 → 보드
  end
  alt from 이 다른 주소(//다른 사이트 · /settings)
    MV->>MV: 붙은 것 없음 — 예전 진행 중인 건 목록
  end
```

### 배포

배포 변화 없음.

- SQL 없음 · 설정 없음. Lite BFF 와 화면만 바뀐다. 운영에 지도(Ontological)가 없는 회사는 보드 목록에 지도 프로세스가 오르지 않는다(`ontologyEnabled` 꺼짐 → 빈 목록, 보드 주소는 503 `no_map`).

## 시험

- 단위 `server/test/board-map-bpmn.test.js` MB-U-01~06 — 열 · 지금 단계 · 건 수 · 열지도 · 지도 건 단추 · 같은 요소 id · 보드에서 연 건의 주소.
- DB `server/test/board-map.integration.test.js` MB-I-01~06 — 실제 DB · 그래프 대역 · 지도의 실제 경로(시작 · 옮기기 · 진행). 목록 · 보드 · 저장 없음 · 업무 화면 · 프로젝트 · 500건을 본다. 앞 change 의 `work.integration` WI-I-12 를 D4 로 바꿨다.
- 화면 `e2e/tests/feature/process-board-map-bpmn.spec.js` F-PBM-01~06 — 자기 스택 · 지도 엔진 · 그래프 대역. 앞 change 의 `process-board` F-PB-01(D3)과 `process-board-workitem` F-WI-09(D7 의 주소)를 바꿨다.

## 결과

- 달라진 것: 지도 프로세스에도 보드가 생겼다(보드 목록 · 지도의 「보드」). 두 종류 보드에 「칸반 | BPMN」이 있고, 지도 건도 보드에서 업무 화면으로 열린다. 보드에서 연 건은 왼쪽에 그 열이 보인다. 보드용 저장은 없다.
- 시험: MB-U-01~06 · MB-I-01~06 · F-PBM-01~06, 바꾼 앞 시험 F-PB-01 · F-WI-09 · WI-I-12 · PB-I-06.
- 측정: MB-I-06 이 500건의 보드 · 목록 시간을 시험 기록에 남긴다(`[MB-I-06] 500건 — 보드 …ms · 허브 …ms`).
- 지켜볼 것: 운영의 `/api/boards` · `/api/boards/map/*` 응답 시간(여러 사람이 함께 열 때), 지도 건의 업무 화면에서 승인 뒤 지도가 다음 단계를 여는 데 걸리는 시간(작업 기록 `ontology.run.*`).

## Risks / Trade-offs

- **지도가 그리는 것은 주 시작 하나다.** 다른 시작에서만 닿는 단계는 그림에 없다. 그래서 「그림에 없는 단계」 단추로만 고른다.
- **말로 만든 프로세스(`said:`)의 흐름은 사람이 말한 길뿐이다.** 말한 길이 없으면 첫 단계와 「완료」만 열이 된다(F-PB-01 의 그래프 대역). 지도의 BPMN 보기와 같은 결과다.
- **지도 건의 업무 화면에는 A2UI 단계 화면이 없다.** 그 단계를 내는 화면은 결과 칸 하나다. A2UI 화면은 건 전체 화면 · 채팅 카드에서 낸다 — 남은 일.
- **지도 엔진 건에는 「다음 단계」 미리 보기가 없다.** 그래서 멈춤 까닭은 「다음 단계」라고만 말한다. 지도의 다음은 그때 판단하기 때문이다.
- **카드의 담당에 지도 엔진이 할 일에 함께 적는 「업무 에이전트」 계정이 보인다.** 할 일의 `user_id` 를 그대로 읽는 첫 판의 규칙이다.
- **휴대폰에서 끝난 건의 화면(인스턴스 화면)에는 열 목록으로 가는 단추가 없다.** 브라우저의 뒤로 가기로 보드에 돌아간다(업무 화면은 「‹」로 목록).
- **주소가 길어진다.** 보드 주소가 통째로 `from` 에 실린다. 거르기 넷과 보기가 들어도 수백 자 안이다.

## 위임 판단(상식적인 추천안으로 정함 — 되돌리기 쉬움)

- 지도의 「보드」를 늘 지도 프로세스의 보드로 한다(D3, 첫 판의 「옮겨 온 정의로 곧바로」를 바꿈).
- 지도 건 업무 화면의 단추는 지도 엔진에 닿는 것만 둔다. 피드백은 대화의 모델로 하고, 버림 · 다시 진행은 없다(D4).
- BPMN 그림은 `BpmnView` 로 그린다(D5). 꼬리표 「N건」의 모양 · 색은 지도의 「병목 보기」와 같다.
- 휴대폰은 목록 ↔ 업무 화면으로 둔다. 업무 화면의 「‹」는 열 목록으로 간다(D7).

## PO 가 고를 것

1. 지도의 「보드」를 누르면 지도 프로세스의 보드가 먼저 열리고(옮겨 온 정의의 보드는 링크), 첫 판처럼 정의의 보드로 바로 가지 않는다. 이대로 둘지(D3).
2. 지도 프로세스의 보드에 「＋ 신청」 · 일괄 처리를 두지 않았다. 지도 건은 시작 카드로 시작한다(D2).
3. 지도 건의 「피드백 보내기」는 대화의 모델이 출력을 고치는 길이다(지도에는 Classic 에이전트 작업자가 없음). 지도 건에는 「버림」 · 「다시 진행」이 없다(D4).
4. BPMN 보기는 지도 BPMN 과 같은 `BpmnView` 로 그렸다(개선 분석의 `HeatBpmn` 아님 — D5).
5. 휴대폰에서 보드에서 연 건의 「‹」는 그 열의 목록으로, 목록의 「‹ 보드」는 보드로 간다(D7). 끝난 건 화면에는 목록 단추가 없다.
