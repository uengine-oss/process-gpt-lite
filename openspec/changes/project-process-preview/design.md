# ADR: 기존 프로젝트 마이닝을 프로젝트 카드에서 미리 본다 — 새로 만드는 것은 어댑터와 카드의 칸 하나

- 상태: 제안 · 2026-12-07(같은 날 피드백을 받아 범위를 줄여 다시 작성)
- 결정 기록: D-1207-23(표시 기준 · 위치) · D-1207-24(「틀」은 기존 「프로세스 지도로 보내기」로) — 위임 판단, process-gpt `docs/decisions/2026-12.md`
- 스펙: `openspec/specs/project-room` 「프로젝트에서 찾아낸 흐름 — 이미 있는 프로젝트 마이닝과 프로젝트 사건을 패널에 미리 보여 준다」 · 「찾아낸 흐름을 이미 있는 「프로세스 지도로 보내기」로 넘긴다 — 주인만」(이 변경의 ADDED 델타)
- 설계 노트: 이 문서(별도 `docs/` 노트 없음)
- PR: uengine-oss/process-gpt-lite (브랜치 `feat/project-process-preview`, 초안)
- 작업 보드: change `project-process-preview`

## Context

- 2026-12-07 휴대폰 녹화(1:55~2:35)에서 사용자는 다음과 같이 말했다: 「여기서 식별된 프로세스를 미리 좀 볼 수 있어도 좋고 … 마이닝된 프로세스가 발견이 된다 같은 게 어딘가 나올 수 있겠지 … 이 프로젝트를 관리하는 어떤 하나의 틀처럼 프로세스로 잡힐 수 있다」.
- 첫 버전에서는 이 말을 새 기능으로 구현했다. 사건 수집, 새 스킬을 통한 모델의 단계 묶기, 방 메시지 행에 흐름 저장, 방의 알림 칩, 「틀로 저장」을 모두 새로 넣었다.
- 같은 날 피드백(proposal 「피드백(12-07)」): 「기존에 존재하던 마이닝 기능과 추가될 부분을 명확히 해야함. 거의 추가될게 없어야 맞음」.
- 조사해 보니 프로젝트 마이닝 기능은 이미 있었다(change `project-to-map`, 2026-12-04 보관).
  - 프로젝트에서 에이전트가 완료한 단계는 `handover_events`에 하나의 건(`project:<방 id>`)에 속한 사건으로 쌓인다.
  - 회사 지도는 이미 그 사건을 「프로젝트에서」 띠로 집계한다.
  - 프로젝트에서 「프로세스 지도로 보내」라고 하면 지도에 「제안」 프로세스가 생기고, 관리자가 채택하면 정식 프로세스가 된다.
- 따라서 이 change에서는 다음 두 가지만 한다.
  - 기존 프로젝트 마이닝의 건을 프로젝트 카드에서 미리 보여 준다. 이때 마일스톤 · 참여 · 포크 · 인계도 같은 입력 형식으로 함께 넣는다.
  - 「틀」로 남기는 방법은 단추 하나로 기존 「프로세스 지도로 보내기」에 연결한다.

## 기존 마이닝 기능 · 이번에 추가하는 것

「이번 change에서 하는 일」은 **그대로 씀**(기존 기능을 그대로 호출하거나 읽음) · **연결만**(기존 기능에 경로 · 단추만 연결) · **새로 만듦** · **쓰지 않음** 가운데 하나다.

| 항목 | 기존 위치(파일 · 함수 · 스펙) | 이번 change에서 하는 일 |
|---|---|---|
| **사건 수집** — 프로젝트에서 에이전트가 한 일 | `server/lib/projectMining.js` `recordTurn` · `writeEvents` → `handover_events`(건 `project:<방 id>`, `caseOfProject`). 스펙 `handover-recording` 「프로젝트에서 한 일도 단계로 남긴다」 | **그대로 씀** — 해당 건의 행을 읽기만 한다 |
| 사건 수집 — 마일스톤 | `server/lib/projectMilestones.js` `historyOf`(변경 기록) · `rowOf`(현재 목록). 스펙 `project-room` 마일스톤 | **그대로 씀** — 어댑터가 읽는다 |
| 사건 수집 — 참여 | `server/lib/projectMembers.js` `roomLine`(방의 사람 구분선 `content.members`) · `pro_project_members`(077) | **그대로 씀** — 어댑터가 구분선을 읽는다 |
| 사건 수집 — 포크 · 병합 | `server/lib/projectForks.js` · `pro_project_forks`(078) | **그대로 씀** — 어댑터가 읽는다(078이 없으면 빈 원천으로 처리) |
| 사건 수집 — 프로젝트 폴더의 인계 | `server/lib/folders/handover.js` → `handover_events`(`chat_handover`). 스펙 `handover-recording` | **그대로 씀** — 어댑터가 읽는다 |
| 사건 수집 — 폴더 맡기기 | `project-folder-view-handover`(방식을 다시 정하는 중) | **새로 만듦** — 연결할 자리(`registerSource('folder', …)`)만 마련한다. 상태 이름 「맡김 · 받음 · 돌려줌 · 반영 · 되돌림」만 받는다 |
| 프로젝트 사건 → 마이닝 입력 형식 | 없음. 회사 지도의 `server/lib/ontology/build.js` `loadEvents`는 `handover_events` · 메일 기록만 읽는다 | **새로 만듦** — 어댑터 `eventsOf` · `eventsFrom`: `{ case, task, at, role, source }` |
| 일 이름 맞추기 | `server/lib/ontology/names.js` `resolveLabels` · `hashOf`, 캐시 `pro_onto_labels` | **그대로 씀** — 이미 맞춘 이름만 같은 해시로 읽는다(모델 호출 없음). 맞춘 적이 없으면 기록된 단계 이름을 그대로 사용 |
| **흐름 찾기(마이닝)** — 사건 → 건 → 그래프 | `server/lib/ontology/stats.js` `toCases` · `graphOf` | **그대로 씀** |
| 흐름 찾기 — 여러 건을 한 건으로 묶기 | `server/lib/ontology/streams.js`(`caseCatalog` · `linkCases`). 스펙 `mail-mining-correlation` | **쓰지 않음** — 프로젝트는 처음부터 한 건이다(`caseCatalog`도 프로젝트 행을 제외한다) |
| 흐름 찾기 — 단계를 묶고 이름을 짓는 모델 | 회사 지도 `names.js`(`name-labels.md`), 지도로 보낼 때 `server/lib/ontology/editmap.js` `planEdit` | **쓰지 않음** — 첫 버전의 새 스킬 `project-flow`를 삭제했다. 모델은 지도로 보낼 때 기존 `planEdit`만 호출한다 |
| **지도와 BPMN 보기** — 그림 생성 | `server/lib/ontology/casebpmn.js` `caseBpmn`(지도 건 화면 `GET /ontology/cases/:id/flow`와 같은 생성기) | **그대로 씀** — 그래프를 해당 생성기가 읽는 뷰 형식(`{ proc, tasks, edges }`)으로 전달하는 몇 줄만 추가 |
| BPMN 표시 화면 | `src/components/BpmnView.vue`(「크게 보기」 포함) | **그대로 씀** |
| 회사 지도 화면 · 「새로 발견」 | `src/components/ontology/*`, `server/lib/ontology/fresh.js`. 스펙 `mining-suggestion` 「새로 찾은 프로세스는 「새로 발견」으로 보인다」 | **그대로 씀** — 지도로 보낸 뒤 그곳에서 본다 |
| 병목 · VSM · CPM · what-if | `server/lib/improve/*`, `server/lib/ontology/flowload.js` `flowView` · `whatIfView`. 스펙 `process-map-formal` | **쓰지 않음** — 한 건의 흐름이므로 통계가 의미 없다. 지도로 보낸 뒤 지도에서 본다 |
| **알림** — 지도로 보냈음을 알리는 카드 | `sendByWords`가 남기는 `onto-edit` 카드(`src/components/ontology/OntoEditCard.vue`) | **그대로 씀** — 첫 버전의 「흐름을 찾았어요」 · 「틀로 저장했어요」 칩을 삭제했다 |
| 알림 — 관리자에게 「반복되는 흐름을 찾았어요」 | `server/lib/mining/service.js` `notifyAdmins` | **쓰지 않음** — 회사 메일 마이닝의 알림이다 |
| **틀로 저장** — 프로젝트의 일을 회사 프로세스로 전환 | `projectMining.js` `sendByWords` → `editmap.js` `proposeNew`(「제안」) → 채택 `POST /ontology/processes/status`. 스펙 `mining-suggestion` 「프로젝트에서 말로 프로세스 지도에 보낸다」 · `process-map-formal` | **연결만** — 패널 단추 「프로세스 지도로 보내기」 → 경로 `POST /threads/:id/flow/send` → 같은 함수. 첫 버전의 `projectFlowTemplate` 행 · 틀 목록 API를 삭제했다 |
| 템플릿 폴더로 새 프로젝트 시작 | `server/lib/folders/templates.js` `startProject`, `POST /folders/:slug/start-project` | **쓰지 않음** — 지도 프로세스의 레인이 템플릿 폴더를 정하는 경로가 이미 있다 |
| 프로젝트 카드의 칸 | `src/components/ArtifactList.vue` · `ArtifactStack.vue`(마일스톤 · 사람 칸) | **새로 만듦** — `src/components/ProjectFlow.vue` 한 칸(마일스톤 아래, 사람 위) |
| 읽기 경로 | — | **새로 만듦** — `GET /threads/:id/flow[?bpmn=1]`(주인과 함께하는 사람: `projectMembers.js` `projectFor`) |
| 저장 | — | **없음** — 읽을 때마다 집계한다. 테이블 · 메시지 행 · SQL이 없다 |

### 삭제한 코드(첫 버전에서)

- 스킬 `skills/project-flow/`(SKILL.md · rules.json · prompts/steps.md · steps-en.md, 82줄): 모델이 단계를 묶고 이름을 짓던 프롬프트.
- `server/lib/projectFlow.js`에서 삭제한 것(440줄 → 223줄):
  - 모델 호출과 응답 확인: `discover` · `stepsFromModel` · `eventLine` · `maskNames`.
  - 흐름 저장: 방 메시지 행 `content.projectFlow`(`saveFlow` · `flowRow` · `keepRows`).
  - 탐색 중 · 대기 중 상태: `finding` · `failedUntil` · `declined` · `looked` · `findOnce` · `checkSoon`, 그리고 `server/lib/agent.js`의 턴 이후 호출.
  - 알림 칩: `announceOnce`, `src/components/Message.vue`의 흐름 칩과 「흐름 보기」, `src/stores/app.js`의 `showProjectFlow`, `src/components/ProjectMilestones.vue`의 초점 분기.
  - 「틀로 저장」: `saveTemplate` · `templatesOf`, 경로 `POST /threads/:id/flow/template` · `GET /project-flow/templates`.
  - 자체 BPMN 모델 생성 `bpmnOf`(현재는 `caseBpmn`).
  - 실시간 알림 `projectFlow`(`src/api.js`의 이벤트 종류, `app.js`의 `flowTick`).
- 영어 사전의 칩 · 탐색 중 · 틀 관련 문구 7개.

### 남긴 새 코드

| 파일 | 줄 수 | 내용 |
|---|---|---|
| `server/lib/projectFlow.js` | 223 | 어댑터(원천 6가지 → 마이닝 입력 형식), 기존 집계 · 그림 기능을 호출하는 `flowOf`, 읽기 `readFor`, 보내기 연결 `sendToMap` |
| `server/routes/projectFlow.js` | 16 | 경로 두 개 |
| `src/components/ProjectFlow.vue` | 124 | 카드의 칸(단계 · 「흐름도」 · 「프로세스 지도로 보내기」) |
| `server/index.js` · `src/stores/app.js` · `ArtifactList.vue` · `ArtifactStack.vue` | 3 · 4 · 3 · 3 | 경로 연결 · 읽기 / 보내기 호출 · 칸 배치 |
| `src/i18n/ko-en.json` | 15 | 칸의 영어 문구 |

새 테이블 · 새 엔진 · 새 BPMN 그리기 기능 · 새 스킬 · 새 모델 호출은 없다.

## Goals / Non-Goals

**Goals**
- 이미 쌓이는 프로젝트 마이닝의 건과 프로젝트 사건(마일스톤 · 참여 · 포크 · 인계 · 폴더 맡기기)을 같은 입력 형식으로 모아, 회사 지도의 집계와 그림 기능으로 프로젝트 카드에 미리 보여 준다.
- 주인이 해당 흐름을 기존 「프로세스 지도로 보내기」로 회사 지도에 넘길 수 있게 한다.
- 폴더 맡기기 원천이 없어도 동작하고, 형식이 정해지면 상태 이름 다섯 개만으로 연결되게 한다.

**Non-Goals**
- 새 마이닝 엔진 · 새 저장소 · 새 알림.
- 프로젝트 사건을 회사 지도의 사건 기록(`handover_events`)에 새로 쓰는 일. 지도는 지금처럼 에이전트가 한 일만 집계한다.
- 저장한 틀로 새 프로젝트를 시작하는 일(기존 템플릿 폴더 · 지도 레인의 역할).
- 폴더 맡기기 기능 자체(`project-folder-view-handover`).

## Decisions

### 1. 마이닝 사건은 기존 건 `project:<방 id>`에서 읽고, 나머지 프로젝트 사건은 어댑터로 같은 형식으로 변환한다

- 에이전트가 프로젝트에서 완료한 단계는 `projectMining.js`가 이미 기록한다. 이 change에서는 해당 행을 `caseOfProject(방 id)`로 읽기만 한다. 역할은 AI다.
- 그 밖의 원천은 원천별 어댑터 하나가 `{ state, at, actor }` 형식으로 읽고, `eventsFrom`이 마이닝 입력 형식인 `{ case, task, at, role, source }`로 바꾼다. `task`는 상태 이름(「사람 초대」 · 「병합」 등)이다.
  - 마일스톤: `historyOf`의 변경 기록(fill · update는 AI, add · say · remove는 주인)과 현재 목록에서 프로젝트 시작 이후 날짜가 지난 항목(일정).
  - 참여: 방의 사람 구분선. 초대는 초대한 사람, 참여 · 나감은 해당 사람, 내보냄은 주인, 팀에서 빠짐은 해당 사람의 일이다. `pro_project_members`는 마지막 상태만 남기므로(나가면 수락 시각을 덮어씀) 사용하지 않았다.
  - 포크: `pro_project_forks`의 생성 · 병합 요청 · 병합 · 폐기.
  - 인계: 프로젝트 폴더(`pro_folders.settings.project`)를 가리키는 `chat_handover` 행.
  - 폴더 맡기기: `registerSource('folder', read)`로 연결할 자리만 있다. 상태 이름 다섯 개(또는 해당 영어 키) 이외의 값은 버린다.
- 원천 하나가 실패하거나 목록이 아닌 값을 반환하면 해당 원천만 비우고 나머지로 집계한다.
- 이 사건들은 미리 보기에만 사용하고 어디에도 기록하지 않는다.

### 2. 표시 기준 — 사건 6개 이상 · 원천 2가지 이상(위임 판단 D-1207-23, 피드백 이후 수정)

- 사건이 너무 적거나 원천이 한 가지뿐이면(예: 마일스톤만) 단계 간 전환이 없어 흐름처럼 보이지 않는다. 이때는 「사건이 N개 더 쌓이면 흐름을 보여 드려요」라고 안내한다.
- 첫 버전의 「사건 3개가 늘 때마다 다시 찾기」 · 10분 대기는 모델 비용 때문이었다. 모델을 호출하지 않으므로 삭제했다. 읽을 때마다 집계한다.
- 최근 사건 120개(`MAX_EVENTS`)만 집계한다. 그림(XML)은 「흐름도」를 펼칠 때만 보낸다(`?bpmn=1`).

### 3. 집계와 그림은 회사 지도 기능을 그대로 사용

- `toCases` → `graphOf`: 연속된 같은 일은 한 단계가 되고, 단계의 역할은 해당 단계에서 가장 많이 나온 역할이다. 단계는 프로젝트에서 처음 나타난 순서로 표시된다.
- 그림은 지도 건 화면의 `caseBpmn`이 만든다. 그래프를 지도 프로세스의 뷰 형식(`tasks`의 역할 = 레인, `edges`의 비율 = 갈림길)으로 넘길 뿐이다. 반복된 부분(예: 병합 요청이 두 번)은 갈림길로 그려진다. 시작은 「프로젝트 시작」이다.
- 마이닝의 끝 표시(`__end__`)와 이름이 같은 단계는 버린다. 그림이 그곳에서 끝나 버리기 때문이다.

### 4. 위치는 「마일스톤」 아래, 「사람」 위(위임 판단 D-1207-23)

- 일정을 본 다음 그 일정이 실제로 어떻게 진행됐는지 보고, 그다음 누가 함께하는지 본다.
- PC에서는 오른쪽 열의 목록(`ArtifactList.vue`), 휴대폰에서는 입력창 옆 상자(`ArtifactStack.vue`)에 표시한다.
- 프로젝트에 변화가 생기면 칸의 내용을 다시 읽는다. 마일스톤 · 사람 · 포크 알림과 방의 메시지 수를 확인하고 1.5초 뒤에 한 번 읽는다.

### 5. 「틀」은 기존 「프로세스 지도로 보내기」로(위임 판단 D-1207-24, 피드백 이후 수정)

- 녹화의 「이 프로젝트를 관리하는 틀처럼 프로세스로 잡힐 수 있다」는 기존 기능이 맡는다. 프로젝트에서 「프로세스 지도로 보내」라고 하면 지도에 「제안」 프로세스가 생기고, 관리자가 채택하면 정식 프로세스가 된다(`sendByWords` → `proposeNew` → 채택).
- 패널의 「프로세스 지도로 보내기」는 해당 함수를 호출하기만 한다. 말로 보낼 때와 마찬가지로 주인만 실행할 수 있다(함께하는 사람은 403 `not_owner`).
- 결과는 해당 기능의 카드(`onto-edit`)로 방에 남는다. 회사 지도가 연결되지 않은 곳에서는 해당 함수가 연결되지 않았다고 응답한다.
- `sendByWords`는 에이전트가 완료한 일만 보낸다. 따라서 에이전트가 한 일이 없는 프로젝트에는 단추를 표시하지 않는다.

## 그림

### 클래스

```mermaid
classDiagram
  direction LR
  class ProjectFlowVue["ProjectFlow.vue (새로 만듦)"] {
    load(bpmn)
    sendToMap()
  }
  class Routes["routes/projectFlow.js (새로 만듦)"] {
    GET /threads/:id/flow
    POST /threads/:id/flow/send
  }
  class Adapter["lib/projectFlow.js (새로 만듦)"] {
    eventsOf(thread)
    eventsFrom(lists)
    registerSource(folder, read)
    flowOf(events, bpmn)
    readFor(userId, threadId)
    sendToMap(user, threadId)
  }
  class ProjectMining["lib/projectMining.js (그대로)"] {
    caseOfProject(threadId)
    recordTurn()
    sendByWords()
  }
  class Stats["ontology/stats.js (그대로)"] {
    toCases(events)
    graphOf(cases)
  }
  class CaseBpmn["ontology/casebpmn.js (그대로)"] {
    caseBpmn(view)
  }
  class Names["ontology/names.js (그대로)"] {
    hashOf(raw)
  }
  class Milestones["projectMilestones.js (그대로)"] {
    historyOf(threadId)
    rowOf(owner, threadId)
  }
  class Members["projectMembers.js (그대로)"] {
    projectFor(userId, threadId)
    roomLine()
  }
  class BpmnView["BpmnView.vue (그대로)"]
  class FolderHandover["project-folder-view-handover (방식 재검토 중)"]
  ProjectFlowVue --> Routes
  ProjectFlowVue --> BpmnView
  Routes --> Adapter
  Adapter --> ProjectMining : 프로젝트 건의 행을 읽음
  Adapter --> Names : pro_onto_labels
  Adapter --> Milestones
  Adapter --> Members
  Adapter --> Stats
  Adapter --> CaseBpmn
  FolderHandover ..> Adapter : 상태 이름 다섯으로 붙음
```

### 시퀀스 — 패널을 열 때

```mermaid
sequenceDiagram
  autonumber
  participant V as ProjectFlow.vue
  participant R as GET /threads/:id/flow
  participant F as lib/projectFlow.js
  participant M as projectMembers.projectFor
  participant DB as handover_events · pro_messages · pro_project_forks · pro_onto_labels
  participant S as stats.js
  participant C as casebpmn.js
  V->>R: 패널이 열림 · 프로젝트가 움직임(1.5초 뒤)
  R->>F: readFor(사용자, 방)
  F->>M: 주인이나 함께하는 사람인가
  M-->>F: 아니면 404
  F->>DB: 원천마다 읽기(에이전트의 일 · 마일스톤 · 사람 구분선 · 포크 · 인계)
  F->>F: eventsFrom → { case, task, at, role, source }, 최근 120개
  alt 사건 6개 미만 · 원천 1가지
    F-->>V: few · 몇 개 더
  else 충분함
    F->>S: toCases → graphOf
    opt 「흐름도」가 열림(?bpmn=1)
      F->>C: caseBpmn(그래프의 보기 꼴)
    end
    F-->>V: found · 단계(이름 · 역할) · 그림 · canSend
  end
```

### 시퀀스 — 「프로세스 지도로 보내기」

```mermaid
sequenceDiagram
  autonumber
  participant V as ProjectFlow.vue
  participant R as POST /threads/:id/flow/send
  participant F as lib/projectFlow.js
  participant P as projectMining.sendByWords(이미 있음)
  participant E as editmap.planEdit · proposeNew(이미 있음)
  participant Room as 프로젝트 방
  V->>R: 주인이 누름
  R->>F: sendToMap(사용자, 방)
  F->>F: 주인이 아니면 403 not_owner
  F->>P: sendByWords(주인, 방, own)
  P->>Room: onto-edit 카드(보내는 중)
  P->>E: 프로젝트에서 한 일 → 제안 프로세스
  E-->>P: 지도에 「제안」(띠 「프로젝트에서」)
  P->>Room: 카드 갱신(보냄 · 「새로 발견」에서 보기 / 실패 까닭)
  F-->>V: ok · 「보낸 결과는 대화방의 카드에 나와요」
```

## 위험 · 결과

- **읽을 때마다 집계한다.** 패널을 열거나 방에 변화가 생길 때 원천 다섯 곳을 읽는다. 최근 120개만 집계하고 그림은 펼칠 때만 만들므로, 많아도 수십 ms가 걸린다(통합 시험 기준).
- **인계 원천의 쿼리.** 회사의 `chat_handover` 행을 프로젝트 폴더와 대조한다. 행이 아주 많은 회사에서는 느려질 수 있다. 이때는 `pro_thread_folders`에서 폴더를 먼저 골라 조회 범위를 좁힌다.
- **일 이름.** 회사 지도가 아직 맞추지 않은 이름은 기록된 단계 이름 그대로 보인다. 지도를 다시 집계하면 맞춘 이름으로 바뀐다.
- **함께하는 사람에게 보이는 내용.** 마일스톤이 언제 바뀌었는지(종류와 시각)는 함께하는 사람에게도 단계로 보인다. 마일스톤 칸에서는 해당 기록을 주인에게만 보여 주지만, 여기서는 누가 무엇을 했는지가 아니라 단계 이름과 역할만 보여 주므로 그대로 두었다.
- **폴더 맡기기.** 해당 기능의 형식이 정해지면 상태 이름 다섯 개로 `registerSource`에 연결한다. 그전에는 나머지 원천만으로 동작한다.

## 확인

- 단위 PF-U-01~06, 통합 PF-I-01~05(개발 DB, 모델 호출 없음), Playwright F-PFV-01~08(PC 1280 · 휴대폰 390, 낮 · 밤).
- 독립 검토는 두 번 진행했다. 아래 「검토」에 기록한다.

## 검토

### 피드백 이전 버전(첫 버전)의 검토 — 9건

첫 버전의 독립 검토에서 9건을 찾아 수정했다. 그중 7건은 피드백 이후 삭제한 코드(모델에 보내는 글, 다시 찾기, 대기, 저장, 칩, 틀)에 있던 내용이므로 코드와 함께 없어졌다. 나머지 2건의 수정 사항은 현재 코드에도 그대로 남아 있다.
- 포크 · 인계 쿼리에 회사 범위(`tenant_id`)를 지정한다.
- 주인이 사람을 내보낸 일은 주인의 일로 집계한다.

### 피드백 이후 버전의 검토 — 7건, 모두 수정

1. 사건 수에 상한이 없고 읽을 때마다 그림(XML 두 벌)을 보냈다(사건 3000개에서 1.2초 · 2.4MB). → 최근 120개만 집계한다. 그림은 「흐름도」를 펼칠 때만 보낸다(PF-I-01 · PF-U-05).
2. 참여를 `pro_project_members`의 마지막 상태에서 읽어, 나간 사람의 참여 기록이 사라지고 거절한 초대가 「나감」으로 보일 수 있었다. → 방의 사람 구분선을 읽는다(PF-I-05).
3. 에이전트가 한 일이 없는 프로젝트에도 「프로세스 지도로 보내기」가 보였다(보내면 「보낼 일이 없어요」). → 에이전트가 한 일이 있을 때만 표시한다(PF-I-05).
4. `__end__`라는 이름의 단계 때문에 그림이 그곳에서 끝났다. → 해당 이름은 버린다(PF-U-05).
5. 일 이름을 `resolveLabels`(시도 0번)로 읽으면서 회사 전체 이름 목록을 매번 읽었다. → `pro_onto_labels`를 같은 해시로 바로 읽는다.
6. 연결한 원천이 목록이 아닌 값을 반환하면 읽기 전체에서 500이 발생했다. → 해당 원천만 비운다(PF-U-05).
7. 다른 프로젝트로 이동할 때 이전 프로젝트의 흐름이 잠깐 보이고, 늦게 도착한 응답이 새 응답을 덮어쓸 수 있었다. → 이동하면 비우고, 마지막 요청의 응답만 사용한다.

확인한 내용: 주인과 참여를 수락한 함께하는 사람만 읽을 수 있다(그 밖은 404). 보내기는 주인만 할 수 있다(403). 모든 쿼리는 회사 범위로 제한된다. 반복 · 같은 이름 · 단계 600개에서도 그림 생성이 멈추거나 실패하지 않는다. 칸은 반복 요청을 하지 않는다.
