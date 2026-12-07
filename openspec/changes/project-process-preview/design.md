# ADR: 프로젝트의 위임 · 자발적 포크 · 병합을 기존 마이닝의 재료로 — 사람 단계 기록 하나만 더한다

- 상태: 제안 · 2026-12-07(같은 날 두 번 피드백을 받아 범위를 다시 정함 — 아래 Context)
- 결정 기록: D-1207-23(포크의 일생을 기존 프로젝트 건에 사람 단계로) · D-1207-24(찾아낸 흐름은 기존 「프로세스」 탭의 「새로 발견」으로만) — 위임 판단, process-gpt `docs/decisions/2026-12.md`
- 스펙: `openspec/specs/project-room` 「프로젝트의 위임 · 자발적 포크 · 병합은 그 일을 한 사람의 단계로 마이닝 재료에 남는다」 · 「되풀이된 포크 흐름은 기존 「프로세스」 탭의 「새로 발견」 제안이 된다」(이 변경의 ADDED 델타)
- 설계 노트: 이 문서(별도 `docs/` 노트 없음)
- PR: uengine-oss/process-gpt-lite #233(브랜치 `feat/project-process-preview`)
- 작업 보드: change `project-process-preview`

## Context

- 2026-12-07 03:56 휴대폰 녹화(1:55~2:35): 「여기서 식별된 프로세스를 미리 좀 볼 수 있어도 좋고 … 위임의 그 흐름을 이제 분석해서 나중에 프로세스 마이닝을 할 수가 있겠지」.
- 첫 판은 프로젝트 카드에 「찾아낸 흐름」을 새로 만들었다(모델로 단계 묶기 · 흐름 저장 · 알림 칩 · 「틀로 저장」).
- 피드백 06:49 「기존에 존재하던 마이닝 기능과 추가될 부분을 명확히 해야함. 거의 추가될게 없어야 맞음」에 따라 둘째 판은 새 코드를 줄였다. 남은 것은 어댑터 · 칸 · 보내기 연결이었다.
- 피드백 08:20(proposal 원문): 프로젝트 안의 위임 · 자발적 포크 흐름은 **기존 「프로세스」 탭에서 마이닝 재료로** 들어가 「새롭게 식별된 프로세스」로 제안되면 된다. 이 change에서 만든 기능은 모두 버린다. 시험은 「위임과 자발적 포크를 통한 임무 수행 후 머지가 벌어진 상황과 그 수행자가 누군지를 바탕으로 알아서 마이닝에 추천되는지」를 본다.
- 조사 결과
  - 「프로세스」 탭(`/process-map`, 회사 프로세스 지도)은 관리자의 「다시 셈하기」 때 `handover_events`와 메일 기록을 읽는다. 되풀이되는 흐름을 「제안」 프로세스로 쓰고, 최근 14일 안에 제안이 된 것을 「새로 발견」으로 보인다.
  - 프로젝트에서 에이전트가 끝낸 단계는 이미 그 재료다(change `project-to-map`, 건 `project:<방 id>`). 포크한 사람의 하위 방에서 시킨 일도 같은 건에 그 사람의 에이전트 단계로 남는다.
  - 빠진 것은 **사람이 한 일**이다. 누가 맡겼고(위임), 누가 가져갔고(자발적 포크), 누가 병합을 요청했고, 누가 병합했는지(수락)는 어디에도 기록되지 않았다.

## 기존 마이닝 기능 · 이번에 더한 것

「이번 change에서 한 일」은 **그대로 씀** · **넓힘**(기존 함수가 받는 것을 늘림) · **연결만**(기존 흐름에 호출 한 줄) · **새로 만듦** · **쓰지 않음** 가운데 하나다.

| 항목 | 기존 위치(파일 · 함수 · 스펙) | 이번 change에서 한 일 |
|---|---|---|
| 에이전트가 한 일 — 본 방 · 작업본의 하위 방 | `server/lib/projectMining.js` `recordTurn` ← `lib/agent.js`(`shouldRecord`). 스펙 `handover-recording` | **그대로 씀** — 포크한 사람의 하위 방 턴도 그 사람의 에이전트 단계로 이미 남는다 |
| 기록 함수 | `projectMining.writeEvents` · `rowOf`(건의 잠금 · 같은 일 한 번 · 허용된 출처) | **넓힘** — 사람이 한 단계도 받는다(`agent.person`: 양쪽 다 그 사람, 에이전트 아님, 역할 칸 비움), 사건마다 제 사람(`ev.who`) |
| 포크 만들기 · 병합 요청 · 병합 | `server/lib/projectForks.js` `create` · `request` · `afterMerge`(병합 · 충돌 해결 뒤 병합 모두). 스펙 `project-room` 포크 | **연결만** — 끝에 `recordForkSoon(...)` 한 줄씩(뒤에서, 실패해도 포크는 그대로) |
| 포크의 일생 → 단계 | 없음 | **새로 만듦**(작게) — `forkEvents`(순수) · `askedOf`(맡긴 말과 그 사람) · `personOf` · `recordFork` · `recordForkSoon` · `fixLabels`(정해 둔 이름 넷을 이름 맞추기 표에) |
| 지도의 사건 읽기 | `server/lib/ontology/build.js` `loadEvents` — 프로젝트 행의 수행자(`<id>:<by>`) · 역할(`rolesOfPeople` — 회사 역할 `pro_role_assignments`, 없으면 이름) | **넓힘(두 곳, 독립 검토)** — 수행자의 `:<by>`는 에이전트 행에만 붙인다(사람 단계는 그 사람 id 하나 — 회사의 다른 기록 · `membersOf`와 같은 id). 역할은 주인인 역할, 없으면 구성원인 역할(`pro_role_members`, `membersOf`가 읽는 것과 같은 표)로 읽는다 — 구성원이 자기 이름을 역할로 갖지 않는다 |
| 일 이름 맞추기 | `server/lib/ontology/names.js` `resolveLabels` · 그 표 `pro_onto_labels`(같은 글은 한 번만 모델에 묻는다) | **그대로 씀** — 정해 둔 이름 넷은 기록할 때 표에 그 이름 그대로(`how: same`, 이미 있으면 그대로) 넣어 두어 모델이 묻지 않는다(「작업 맡기기」를 「작업 가져가기」에 합치는 일이 없다) |
| 지도 셈 | `build.js` `rebuild` → `stateAt`(`clusterCases`, 건 2개 이상) → `nameProcess`(모델이 이름) → `writeState`(`status:'suggested'`) | **그대로 씀** |
| 「다시 셈하기」 | `POST /api/ontology/build`(관리자) ← `views/ProcessMapView.vue` | **그대로 씀** |
| 「새로 발견」 | `server/lib/ontology/fresh.js` `markFresh` · `src/components/ontology/fresh.js` · 지도 머리의 「새로 발견 N ›」 · 칩 표시 | **그대로 씀** |
| 채택 · 근거 | 지도의 「채택」 · `ontology/evidence.js`(주인에게만 그 단계가 답한 말) | **그대로 씀** — 포크 단계의 표시에 맡긴 말 · 포크 지점의 id가 있어 주인은 근거에서 맡긴 말을 본다 |
| 관리자용 「마이닝」 화면 `/mining`(튜토리얼 마이닝 장 「따라 하기 3」) | `server/lib/mining/service.js` — 메일 건만, 프로젝트 건은 2026-12-04부터 뺀다 | **쓰지 않음** — 이번 흐름은 「프로세스」 탭으로 나온다(사람이 정할 것: proposal) |
| 말로 「프로세스 지도로 보내」 | `projectMining.sendByWords` | **그대로**(손대지 않음) |
| 시험용 회사 그래프 대역 | `server/test/fixtures/fakeGraph.mjs` · `graphBoot.mjs` | **넓힘(시험만)** — 지도 셈이 쓰는 문장(UNWIND 행의 값 · 이름표 없는 끝 · 두 노드 잇기 · `IN` · `MERGE`)을 받는다, 스택은 `PRO_FAKE_GRAPH_VALID_READS=1`로 유효 시각 읽기 |

### 버린 코드(둘째 판에서)

되돌리는 커밋 `5db371cc`(force-push · rebase 없음)으로 제품 코드를 main과 같게 했다.

- 서버: `server/lib/projectFlow.js`(어댑터) · `server/routes/projectFlow.js`(경로) · `server/index.js`의 연결.
- 화면: `src/components/ProjectFlow.vue`(「찾아낸 흐름」 칸) · `ArtifactList.vue` · `ArtifactStack.vue`의 자리 · `src/stores/app.js`의 상태 · `i18n` 영어 사전 항목.
- 시험: `server/test/projectFlow*.test.js` · `e2e/tests/feature/project-flow.spec.js` · 결과 사진 `f-pfv-*.png`(옛 판).

### 원천 구분 · 폴더 맡기기가 붙을 자리

- 한 프로젝트 건의 행은 표시(`artifact_refs`의 `{type:'origin', origin:'project', …}`)의 `kind`로 원천을 가른다.
  - `step`: 턴의 에이전트 단계(`recordTurn`), 트리거 `<답 id>:<단계>`.
  - `fork`: 포크의 단계(`recordFork`), 트리거 `fork:<포크 id>:<단계>`(요청 · 병합은 `fork:<포크 id>:<시각>:<단계>`), 표시에 `fork`(포크 id) · `by`(한 사람).
- 폴더 맡기기(`project-folder-view-handover`)는 그 change 안에서 붙인다. 원 사건(경로 · 사람 · 메모)은 프로젝트 전용 테이블(SQL 079)에 두고, 공용 `handover_events`에는 추천에 필요한 만큼만 남긴다. 같은 기록 함수에 사람 단계(`personOf` · `ev.who`)로 넘기고, 표시는 **다른 `kind`**(예: `handover`)와 다른 트리거 접두어로 하면 이 change의 행과 겹치지 않는다.

## Goals / Non-Goals

**Goals**
- 프로젝트 안의 위임 · 자발적 포크 · 작업 · 병합 요청 · 병합이, 그 일을 한 사람과 함께 기존 마이닝 재료가 된다.
- 여러 프로젝트에서 되풀이되면 기존 「프로세스」 탭의 「다시 셈하기」가 그것을 「새로 발견」 제안으로 내놓는다. 단계의 담당은 실제로 한 사람들의 역할이다.
- 공용 테이블에는 정해 둔 단계 이름 · 사람 · 시각 · id만 남는다.

**Non-Goals**
- 프로젝트 안의 별도 미리 보기 · 새 화면 · 새 경로 · 새 테이블.
- 지도의 묶기 · 이름 짓기 · 띠 규칙 변경.
- 관리자용 「마이닝」 화면이 프로젝트 건을 다루게 하는 일.
- 폴더 맡기기 사건의 연결(다른 change).

## Decisions

### 1. 포크의 일생은 기존 프로젝트 건에 사람 단계로 남긴다(위임 판단 D-1207-23)

- 같은 건(`project:<방 id>`)에 쓰므로, 맡김 → 가져감 → 작업본에서 AI가 한 일 → 병합 요청 → 병합이 한 건의 차례가 된다. 지도는 이 차례를 그대로 흐름으로 셈한다.
- 단계는 넷으로 정해 둔다: 「작업 맡기기」 · 「작업 가져가기」 · 「병합 요청」 · 「병합」. 이름이 고정이라 이 건만의 낱말(고객 · 제목 · 파일 이름)이 들어갈 자리가 없다. 모델이 이름을 짓지 않으므로 이름 읽기(`namedTexts`)도 필요 없다.
- 「작업 맡기기」는 **다른 사람이 해 달라고 한 말에서** 포크했을 때만 남긴다. 그 말이 사람의 말(글 · 문서)이면 그 사람이 맡긴 사람이다. AI 답이면 그 답이 답한 말을 한 사람이다. 답한 말은 그 턴이 남긴 표시의 `said`로 찾고, 없으면 그 답과 같은 대화(`conv`) 안에서 앞선 사람의 말로 찾는다. 그사이 다른 대화에 끼어든 말은 고르지 않는다. 칩 · 파일 카드에서 포크하면 맡김은 없다. 자기 말에서, 또는 메시지 없이 「포크하기」를 누른 포크는 「작업 가져가기」만 남는다(자발적).
- 시각: 맡김은 그 말의 시각, 가져감은 포크를 만든 시각(맡김보다 앞이면 바로 뒤로), 요청 · 병합은 그때의 시각.
- 요청을 거두고 다시 요청하거나 일부 병합 뒤 다시 병합하면 한 단계가 더 남는다(되풀이도 흐름이다). 같은 요청 · 병합은 트리거로 한 번만 남는다.

### 2. 역할은 쓰지 않고 회사 역할에 맡긴다

- 사람 단계의 `to_role`은 비운다. 지도의 `loadEvents`가 셈할 때 그 사람의 회사 역할(설정 › 팀 · 역할)을 읽는다. 역할의 주인(`pro_role_assignments`)이면 그 역할, 아니면 구성원인 역할(`pro_role_members`)이다. 둘 다 없으면 지금처럼 이름이 역할 자리에 선다.
- 기록할 때 역할을 적어 두지 않는 까닭: 역할은 회사가 설정에서 고치는 것이고, 지도는 셈할 때마다 지금의 역할로 읽는다(Process GPT의 다른 기록과 같은 방식).
- 수행자는 그 사람 id 하나다. 프로젝트 행의 `:<by>` 꼬리는 모든 사람의 에이전트가 같은 id(`deepagents`)라서 붙이던 것이므로 에이전트 행에만 붙인다.
- 에이전트 단계는 지금처럼 역할 「에이전트」, 수행자는 그 사람의 에이전트(`deepagents:<사람 id>`)다.

### 3. 기록은 포크를 붙잡지 않는다

- `recordForkSoon`은 뒤에서 돌고, 실패하면(DB가 잠시 없음 · 잠금을 못 얻음) 한 번 더 시도한다(`recordTurnSoon`과 같은 방식). 포크 · 요청 · 병합의 응답은 기록을 기다리지 않는다.
- 맡긴 말 · 사람 이름을 읽지 못하면 아무것도 쓰지 않고 실패로 돌린다. 그래야 다시 시도할 때 맡김이 빠지거나 이름 없이 남지 않는다(가져가기가 먼저 쓰이면 같은 트리거라 맡김을 다시 더할 수 없다). 이름 맞추기 표에 넣는 일은 실패해도 기록을 막지 않는다(그때는 지도가 지금처럼 모델에 묻는다).
- 같은 포크를 두 번 기록해도 트리거로 한 벌만 남는다(건의 잠금 안).

### 4. 찾아낸 흐름은 기존 「프로세스」 탭으로만(위임 판단 D-1207-24)

- 사용자가 말한 「기존 프로세스 탭에서 … 새롭게 식별된 프로세스로 제안」은 회사 프로세스 지도의 「새로 발견」이다. 관리자가 「다시 셈하기」를 누르면 나온다. 지도는 「제안」으로 두고, 채택은 관리자가 한다.
- 관리자용 「마이닝」 화면(`/mining`)은 메일 건만 추천한다(프로젝트 건은 2026-12-04에 일부러 뺐다). 이 화면에 넣을지는 사람이 정할 일로 남긴다.

## 그림

### 클래스

```mermaid
classDiagram
  class projectForks {
    +create(user, threadId, from) fork
    +request(user, threadId, fid) fork
    +merge(user, threadId, fid) fork
    -afterMerge(...)
  }
  class projectMining {
    +recordTurn(user, threadId, msg) n
    +recordFork(what, thread, fork, user, at) n
    +recordForkSoon(what, args)
    +forkEvents(what, fork, asked, handBy, takeBy, by, at) events
    +askedOf(thread, fromId) asked
    +personOf(id) who
    +fixLabels(events)
    +agentOf(user) who
    +writeEvents(threadId, events, who) n
    +rowOf(ev, caseId, agent, by) row
  }
  class handover_events {
    case_id = project:thread
    from_user_id, from_is_agent
    to_role
    activity_label
    artifact_refs: origin mark kind step or fork
    trigger_message_uuid
  }
  class build {
    +loadEvents() events
    +stateAt(events) processes
    +rebuild() result
  }
  class fresh {
    +markFresh(processes) processes
  }
  class ProcessMapView {
    다시 셈하기
    새로 발견 N
  }
  projectForks ..> projectMining : recordForkSoon (새 연결)
  projectMining --> handover_events : writeEvents
  build --> handover_events : loadEvents
  build ..> fresh
  ProcessMapView ..> build : POST /ontology/build
  ProcessMapView ..> fresh : GET /ontology/map
```

### 시퀀스 — 맡김 → 포크 → 작업 → 병합이 「새로 발견」이 되기까지

```mermaid
sequenceDiagram
  actor Owner as 주인(영업 팀장)
  actor Member as 참여자(견적 담당)
  participant Forks as projectForks
  participant PM as projectMining
  participant HE as handover_events
  participant Agent as agent.js(턴)
  participant Map as 지도 셈(build.js)
  participant View as 「프로세스」 탭
  Owner->>Forks: 방에 「견적서 초안은 … 맡아 주세요」
  Member->>Forks: 그 말에서 포크(create)
  Forks-->>PM: recordForkSoon('take')
  PM->>HE: 작업 맡기기(주인) · 작업 가져가기(참여자)
  Member->>Agent: 하위 방 「견적서 만들어 줘」
  Agent-->>PM: recordTurnSoon(기존)
  PM->>HE: 참여자의 에이전트 단계들
  Member->>Forks: 병합 요청(request)
  Forks-->>PM: recordForkSoon('request')
  PM->>HE: 병합 요청(참여자)
  Owner->>Forks: 병합(merge)
  Forks-->>PM: recordForkSoon('merge')
  PM->>HE: 병합(주인)
  Note over Owner,HE: 여러 프로젝트에서 되풀이
  Owner->>View: 「다시 셈하기」(관리자)
  View->>Map: POST /ontology/build
  Map->>HE: loadEvents(수행자 · 회사 역할)
  Map->>Map: stateAt · clusterCases(건 2개 이상) · 이름(모델)
  Map-->>View: 제안 프로세스(status suggested)
  View->>View: markFresh → 「새로 발견 1 ›」
```

## 위험 · 결과

- 공용 테이블에 사람 이름이 더 남는다(누가 맡기고 가져가고 병합했는지). 지금도 에이전트 단계에 「<이름>님의 에이전트」가 남고, Process GPT의 인계 기록도 사람 이름을 담는다. 그래서 같은 수준으로 보았다. 글(제목 · 맡긴 말 · 작업본 이름 · 파일)은 남기지 않는다.
- 포크 단계가 많은 회사에서는 지도에 「작업 가져가기」 · 「병합」 같은 공통 단계가 여러 프로세스에 걸쳐 보일 수 있다. 지도는 이미 공통 단계를 여러 프로세스에 걸쳐 보이는 방식으로 그린다(건이 가장 많은 쪽 색).
- 둘째 판의 칸과 보내기 단추는 없어졌다. 프로젝트 안에서 흐름을 바로 보려면 「프로세스」 탭으로 가야 한다(피드백대로).
- 「작업 맡기기」의 시각은 맡긴 말의 시각이다. 며칠 지난 말에서 포크하면 그사이 같은 건의 다른 일이 맡김과 가져가기 사이에 든다. 실제로 일어난 차례이므로 그대로 둔다. 기다린 시간도 지도의 단계 사이 시간으로 보인다.
- 병합 요청 · 병합의 시각은 앱 서버의 시계(`requested_at` · `merged_at`)이고, 메시지 · 포크 · 에이전트 단계는 DB 시계다. 두 시계가 많이 어긋나면 차례가 바뀔 수 있다. 같은 호스트에서는 문제가 되지 않아 고치지 않았다.
- 정해 둔 이름은 사람의 화면 언어로 쓴다(영어 화면이면 「Take on work」). 한 회사에서 두 언어를 섞어 쓰면 같은 단계가 두 이름이 된다.
- 역할 읽기를 넓힌 것(구성원)은 프로젝트 행만이 아니라 Process GPT의 인계 행에도 적용된다. 구성원이지만 주인은 아닌 사람의 단계가 이름 대신 그 역할로 읽힌다. 지도의 사람 목록(`membersOf`)과 맞추는 고침이다.

## 확인

- 단위 `server/test/projectMining.test.js` MN-U-39 · 40 · 41(포크의 일생 → 사건, 사람 단계의 행, 사건마다 제 사람, 맡긴 말 찾기 · 읽기 실패 · 정해 둔 이름).
- 통합 `server/test/projectForkMining.integration.test.js` PFM-I-01~06: 실제 포크 경로 → 기록 → `loadEvents` → `rebuild`(시험용 그래프) → 제안 · 「새로 발견」 · 단계의 역할 · 수행자, 역할의 구성원 · 충돌을 풀고 병합.
- Playwright `e2e/tests/feature/project-process-preview.spec.js` F-PFV-01~03: 세 프로젝트에서 맡김 → 포크 → 하위 방의 AI 일 → 병합 요청 → 병합(실제 경로 · 가짜 모델 · 가짜 deepagents) → 관리자의 「다시 셈하기」 → 「새로 발견」(PC 1280 · 휴대폰 390 밤).
- 기존: `projectMining.integration` 15/15 · `projectForks.integration` 16/16.

## 검토

2026-12-07 독립 검토(새 에이전트에게 코드만 주고 결론은 주지 않음): 중간 3건 · 낮음 6건, 높음 없음.

| # | 지적 | 고친 것 |
|---|---|---|
| M1 | 사람 단계의 수행자가 `<id>:<id>`가 되어, 같은 사람이 지도에 둘로 보이고 역할의 사람 수가 두 배가 된다 | `build.js` `loadEvents` — `:<by>`는 에이전트 행에만(PFM-I-02 · 06) |
| M2 | 역할의 주인이 아닌 구성원은 자기 이름이 역할이 된다(그래프에 사람 이름의 역할) | `build.js` `rolesOfPeople` — 주인 역할, 없으면 구성원 역할(PFM-I-06) |
| M3 | AI 답에서 포크하면, 그 턴 사이에 다른 사람이 쓴 말을 맡긴 말로 잘못 고를 수 있다 | `askedOf` — 그 턴의 표시 `said` → 같은 대화 안의 앞선 말(MN-U-41) |
| L1 | 지도의 이름 맞추기(모델)가 정해 둔 이름을 합치거나 바꿀 수 있다 | `fixLabels` — 이름 표에 그 이름 그대로(MN-U-41 · PFM-I-06) |
| L2 | 맡긴 말 · 이름을 읽다 잠시 실패하면 맡김이 영영 빠지거나 이름 없이 남는다 | 읽기 실패는 던져서 기록하지 않고 다시 시도(MN-U-41) |
| L3 | 맡김의 시각이 맡긴 말의 시각이라 그사이 다른 일이 끼어든다 | 그대로(실제 차례) — 「위험 · 결과」 |
| L4 | 서버는 어떤 메시지에서도 포크를 받아, 칩에서 포크하면 맡긴 사람을 잘못 고른다 | `askedOf` — 사람의 말 · AI 답(글 · 문서)만, 그 밖은 맡김 없음(MN-U-41) |
| L5 | 요청 · 병합 시각은 앱 서버 시계, 나머지는 DB 시계 | 그대로 — 「위험 · 결과」 |
| L6 | 충돌 해결 뒤 병합 · 구성원 시험 없음, `project-fork-thread` 화면 시험이 `handover_events`를 남김 | PFM-I-06 더함, 화면 시험 · `projectForks.integration`의 정리에 `handover_events` · 정해 둔 이름 |
