# ADR: 프로세스 보드 — 등록된 프로세스 정의의 건을 단계별로 보는 화면, 실행은 기존 엔진 그대로

- 상태: 제안 · 2026-12-20(PO 피드백 두 번 반영 — 아래 「설계가 바뀐 과정」)
- 결정 기록: D-1220-PB01 ~ D-1220-PB10(아래 Decisions 의 D1 ~ D10 — 검수 때 결정 기록 번호로 옮김)
- 스펙: `openspec/specs/process-board`(이 change 의 델타 — 새 능력)
- 설계 노트: 이 문서(따로 없음)
- PR: uengine-oss/process-gpt-lite#325
- 작업 보드: change `lite/process-kanban-sales-example`

## Context

### 요청
- 2026-12-20 PO 「이러한 방향을 process-gpt-lite 에 영업관리 프로세스 정도에 적용한다고 한다면 … 해당 프로세스별로 들어가서 칸반을 보고, 신청을 하고,
  대화를 주고 받고 … 그 설계부터 해보고 영업 프로세스를 예시로 한번 만들어보자」. 「이러한 방향」은 소프트웨어 공장 change 보드(단계별 칸반 · 카드 ·
  승인 요청 종)와 CS 「현장 · CS」 메뉴의 **사용 방식**이다(코드는 가져오지 않음).
- 같은 날 PO 「기본적인 상식으로 일단 쭉 진행해. 초안을 보고 수정할테니」 — 질문은 상식적인 추천안으로 정하고 「위임 판단」에 적는다.

### 설계가 바뀐 과정(같은 날 세 번)
1. **첫 초안(afd2cedf · 489e7e9e)**: Lite 가 소유하는 카드(새 테이블 넷)를 사람이 앞뒤로 옮기고, 서버 관문 · 자체 승인 · 카드 대화 · 질문 라우팅을 두었다.
2. **PO 피드백 1(22:48)** 「현재상태데이터는 어디서 갖고오나? 인스턴스 테이블(procinst)에 현재상태 배열이 있던가? 병렬일때는 하나 이상의 단계에 머물 수도
   있는데 그것도 처리되나?」 — 첫 초안은 `bpm_proc_inst` 를 읽지 않았고 카드마다 단계 하나라 병렬을 처리하지 못했다.
3. **PO 피드백 2(23:1x, 설계의 바탕)** 「실행에 대해서는 순수하게 기존 프로세스 실행 엔진과 수행방법과 같다. 칸반은 각 건이 가장 많이 쌓인곳
   확인하고(병목) 각 건의 진행상태만 보여주는것, 각 단계에 대한 승인 처리 일괄처리 등을 위한 별도의 ui/ux 일뿐이다. 칸반보드에서 실행하는 방식이
   기존의 방식과 다르면 안된다.」 → 이 문서는 이 결정을 기준으로 다시 썼다. Lite 소유 카드 실행 · 새 테이블 · 카드 대화 · 질문 라우팅은 모두 뺐다.

### PO 질문의 답

| 질문 | 답 |
|---|---|
| 각 단계의 현재 상태 데이터는 어디서 가져오나 | 등록된 정의의 인스턴스 행(`bpm_proc_inst` — Process GPT 소유)에서 Lite 서버가 **읽기만** 한다. 지금 단계 = `current_activity_ids`. 배열이 늦으면 그 인스턴스의 할 일 가운데 진행 · 제출 · 보류 중인 것의 단계로 보탠다(Lite 인스턴스 화면이 이미 쓰는 판단). 끝난 건(`status = COMPLETED`)은 「완료」 열. |
| procinst 에 현재 상태 배열이 있나 | 있다 — `bpm_proc_inst.current_activity_ids text[]` 와 `status`(NEW · RUNNING · COMPLETED). 보드의 원천이다. |
| 병렬이면 둘 이상의 단계에 머무는데 처리되나 | 된다. 한 건이 배열의 단계마다 열에 놓인다 — 정의 순서상 첫 열에 카드, 다른 열에는 흐린 그림자 카드, 카드에 「함께 진행 중: ○○」. 병렬의 합류는 엔진이 정한다(보드는 바꾸지 않음). |

### 있는 것(조사) — 다시 쓴 것
| 기능 | 어디 | 보드에서 |
|---|---|---|
| 프로세스 정의 · 단계 · 양식 읽기 | `server/lib/processes.js`(`listDefinitions` · `getDefinition` · `getForm` · `getTodo`) | 열 · 신청 양식 · 단계의 고르기(승인 · 반려) |
| 프로세스 시작 · 할 일 제출(엔진) | `server/lib/engine.js`(`startProcess` · `submitTodo` → completion `/complete`), `POST /api/processes/:id/start` · `POST /api/todos/:id/submit` | 「＋ 신청」은 기존 시작 API 그대로, 일괄 처리는 건마다 `submitTodo` |
| 인스턴스를 볼 수 있는 사람 | `processes.js` `canSeeInstance`(관리자 · 참여자 · 할 일을 가진 사람) | 같은 규칙으로 보드의 건을 거른다 |
| 인스턴스 화면 · 그 대화 | `/routines/<instId>`(InstanceHeader · 사람마다 인스턴스 대화) | 카드를 누르면 그대로 연다(새 상세 화면 · 새 대화 없음) |
| Home 의 고르기 단추 | `server/lib/notify.js` `choicesOf` · `act`(첫 radio · select → 단추, 초안 값 + 고른 값으로 제출) | 일괄 처리가 같은 모양으로 고르기를 읽고 같은 값으로 제출 |
| 회사 프로세스 지도 · Classic 정의 연결 | `ProcessMapView.vue`, `pro_def_links`(Classic 에서 옮긴 정의), `pro_po_cases`(지도 건 → 엔진 인스턴스) | 지도의 「보드」가 연결된 정의의 보드를 연다 |
| Classic(vue3) 칸반 | `KanbanBoard/Column/ColumnCard.vue` — 카드 = 할 일, 열 = 할 일 상태 | 정의별 인스턴스 칸반은 Classic 에도 없음 — 사용 방식만 참고 |

## Goals / Non-Goals

**Goals:**
- 프로세스(등록된 정의)마다 그 건들이 **어느 단계에 얼마나 쌓였는지**(병목) 보고, 건마다 **진행 상태**(담당 · 머문 시간 · 상태)를 본다.
- **단계별 승인 일괄 처리**: 한 단계의 내 할 일 여러 건을 고르기 하나(승인 · 반려)로 한 번에 — 안쪽은 기존 할 일 제출을 건마다.
- 거르기: 단계 · 상태 · 담당 · 양식 값.
- 실행은 **기존 엔진 그대로** — 신청은 기존 시작, 진행은 기존 제출, 카드는 기존 인스턴스 화면.
- 영업 관리는 실제 프로세스 정의(가상 예제 데이터)로 보인다.

**Non-Goals:**
- 보드에서 카드를 끌어 단계를 옮기기 · 보드만의 승인 · 담당 배정 · 카드 대화(PO 결정 — 실행 방식이 기존과 달라짐).
- 정의가 없는 지도 프로세스의 보드(안내만).
- 열 이름 바꾸기 · 보드마다 보기 권한 설정(설정을 둘 곳이 생김 — 후속).
- 일괄 처리의 고르기 아닌 칸(의견 글 등) 채우기, 여러 단계 한꺼번에.

## Decisions

| # | 정한 것 | 까닭 | 바꾸기 |
|---|---|---|---|
| D1 | **보드 = 등록된 프로세스 정의 하나를 보는 화면.** 열 = 정의의 사람 · 에이전트 단계(정의 순서) + 「완료」, 카드 = 그 정의의 인스턴스(`bpm_proc_inst`), 지금 단계 = `current_activity_ids`. Lite 는 읽기만 하고, 건을 움직이는 것은 엔진뿐이다. | PO 결정 「실행 … 기존 프로세스 실행 엔진과 수행방법과 같다 … 칸반은 별도의 ui/ux 일뿐」. 진실의 원천이 엔진 하나(헌법 C1 · C8). | 쉬움(읽는 화면). |
| D2 | **병렬**: 한 건이 배열의 단계마다 열에 놓인다 — 첫 열에 카드, 나머지는 흐린 그림자 + 「함께 진행 중」. 배열이 늦으면 진행 · 제출 · 보류 중인 할 일로 보탠다. 미리 만들어 둔 다음 할 일(TODO)은 보태지 않는다. 맞는 열이 없으면 첫 열. | PO 질문 2 · 3. 인스턴스 화면과 같은 판단(한 규칙 — C7). | 쉬움. |
| D3 | **병목**: 열마다 건수 · 평균 · 가장 오래 머문 시간. 머문 시간 = 그 단계 할 일의 시작(가장 최근) → 지금, 없으면 인스턴스의 마지막 변경. 두 건 이상 쌓인 열 가운데 가장 많은 열(같으면 평균이 긴 쪽)을 「병목」으로 칠한다. 이틀 넘게 머문 카드는 시간을 붉게. | PO 「각 건이 가장 많이 쌓인곳 확인(병목)」. 회사 프로세스 지도의 「병목 보기」(우리 사람 단계의 할 일 수, 한 건부터, 같으면 가장 오래된 것)와는 **세는 것이 다르다** — 보드는 이 정의의 건이 어느 열에 쌓였는가(에이전트 단계 포함, 두 건부터 — 한 건은 쌓인 것이 아님, 같으면 평균이 긴 쪽)를 센다. 같은 프로세스에서 두 화면의 병목이 다를 수 있다. | 쉬움(문턱 값 · 지도와 맞추려면 셈을 한 곳으로). |
| D4 | **진행 상태**: 카드에 제목 · 지금 단계의 담당 · 머문 시간 · 완료 · 「내 차례」. 누르면 **기존 인스턴스 화면**(`/routines/<instId>`). | PO 「진행상태만 보여주는것」 · 「새 상세 화면을 만들지 않음」. 그 화면에 단계 · 양식 · 대화가 이미 있다. | 쉬움. |
| D5 | **단계별 일괄 처리**: 고르기(그 단계 양식의 첫 radio · select — Home 카드의 고르기 단추가 쓰는 `lib/notify.js` `choicesOf` 그대로)가 있는 단계에서 「일괄 처리 · 내 차례 N건」 → 건을 고르고 보기 하나 → 서버가 건마다 확인(이 정의 · 이 단계 · 그리고 「내 할 일」 — 인스턴스 화면의 「내 입력이 필요해요」가 쓰는 `lib/processes.js` `isMyStep` 그대로: 와 있음 · 끝나지 않음 · 담당 · 에이전트가 끝내는 단계가 아님)하고 `engine.submitTodo`(초안 값 + 고른 값)를 하나씩 부른다. 결과는 건마다 성공 · 실패. 한 번에 50건까지 한 요청 안에서 차례로 — 화면은 끝날 때까지 단추를 막고 기다린다. 요청이 중간에 끊기면 이미 넘어간 건은 그대로이고, 다시 읽으면 남은 건만 「내 차례」로 보인다(다시 보내도 넘어간 건은 「와 있음 · 끝나지 않음」에서 거절). | PO 「각 단계에 대한 승인 처리 일괄처리」 · 「안쪽은 기존 할 일 제출을 건마다」. 서버 API 하나가 건마다 결과를 돌려준다(화면이 제출 API 를 여러 번 조율하지 않음 — C3). 서로 독립인 제출이라 한 트랜잭션으로 묶지 않는다(하나가 실패해도 나머지는 감). | 쉬움. |
| D6 | **신청** = 기존 시작: 정의의 첫 단계 양식(`getDefinition.startForm`)을 채팅의 프로세스 카드가 쓰는 양식 부품(`FormCard.vue` — 모든 칸 종류: 글 · 고르기 · 여럿 고르기 · 파일 · 보고서)으로 그려 `POST /api/processes/:id/start` 를 그대로 부른다. | PO 「신청은 기존 프로세스 시작」. 같은 양식 · 같은 값이 되려면 같은 부품. | 쉬움. |
| D7 | **보이는 건** = 인스턴스 화면의 규칙(관리자 모두 · 참여자 · 할 일을 가진 사람) — 같은 SQL 조각(`lib/processes.js` `INVOLVED`)을 함께 쓴다. 보드에 따로 권한을 두지 않는다. 한 보드는 최근 500건까지(넘으면 「최근 500건까지만 보여요」). | 보안 규칙을 두 벌 두지 않는다(C1 · C7). 카드를 눌러 연 인스턴스 화면이 같은 사람에게 열린다. | 중간 — 「역할 담당은 그 정의의 모든 건」 같은 넓힘은 인스턴스 화면 규칙과 함께 바꿔야 한다. |
| D8 | **입구 · 무엇의 보드인가**: 보드는 Process GPT(Classic) 정의만 — 지도의 「Classic 정의」 목록과 같은 기준(`lib/ontology/classic.js` `isMapSnapshot` 을 내보내 함께 씀). 지도가 자기 건을 돌리려고 만든 스냅샷 정의(`onto_…`)는 목록에 없고 그 보드 · 일괄 처리는 404. 「프로세스」 탭 안 — `/boards`(정의마다 진행 중 · 내 차례 건수), 지도에서 프로세스를 고르면 「보드」 → `/boards/map/<key>` 가 그 프로세스가 옮겨 온 정의(`pro_def_links`)의 보드로, 없으면 「이 프로세스에는 아직 정의가 없어요」와 「그 건은 지도의 지켜보기 · 인스턴스 화면에서」. 루틴 목록 머리에 「프로세스 보드 →」. | 「프로세스별로 들어가서」 + PO 「실행은 기존 엔진 그대로」. 지도의 건은 지도의 시작 카드 · 「진행」으로 시작하고 지도가 단계를 잡아 두기도 한다(runmode) — 보드에서 신청 · 일괄 처리하면 그 길을 건너뛴다(spec-check 23:30). 채팅의 프로세스 도구(chat-process-map)는 그대로 지도를 대상으로 한다. | 쉬움 — 지도의 건까지 보이려면 「위임 판단」의 다른 안. |
| D9 | **저장 없음**: 새 테이블 · SQL · 설정이 없다. 열 이름은 정의의 단계 이름, 보기는 D7. 실시간은 기존 `process` 사건(이 사람이 시작 · 제출하면 Lite 가 그 사람에게 이미 보냄 — `lib/engine.js`) + 화면의 30초 다시 읽기(다른 사람의 제출 · 엔진의 진행). 회사 단위 사건은 새로 만들지 않았다(공유 저장소를 거치는 사건 길이 필요 — 30초면 병목 보기에 충분하다고 봄). | 보드는 보는 화면(D1). 설정을 둘 자리가 필요해지면 그때 정의 쪽 메타나 작은 Lite 테이블을 고른다. | 쉬움. |
| D10 | **영업 관리 예제** = 실제 프로세스 정의(Process GPT 디자이너가 저장하는 모양 — `proc_def` + `form_def`) 「영업 관리(가상)」와 엔진이 남겼을 모양의 가상 인스턴스 10건. 개발 · 시연 회사에만 넣는 예제 데이터(`server/scripts/salesBoardDemo.mjs`)이며 제품 코드는 이 테이블에 쓰지 않는다. | PO 「영업 관리를 실제 프로세스 정의(BPMN)로 두고 그 인스턴스 가상 몇 건이 엔진으로 진행된 상태를 칸반으로」. | 쉬움(스크립트). |

**고르지 않은 안**
- **Lite 자체 카드 실행**(첫 초안 — 새 테이블 넷, 자유 이동 + 서버 관문 넷, 자체 승인 트랜잭션, 담당 자동 배정, 카드 대화 · 질문 라우팅 스킬): **PO 결정(12-20 23:1x)으로 뺐다** — 보드에서 실행하는 방식이 기존과 달라지고, 건과 그 상태의 원천이 엔진 밖에 하나 더 생긴다.
- 정의 없는 지도 프로세스에 Lite 카드를 두기(PO 피드백 1 뒤의 중간안): 같은 까닭으로 철회.
- 카드마다 새 상세 서랍 · 새 대화 테이블: 기존 인스턴스 화면 · 대화가 있다(D4).
- 보드에서 끌어 옮기기 = 할 일 제출: 제출에는 그 단계의 양식이 필요하고 다음 단계는 엔진이 정한다 — 끌기가 뜻하는 「원하는 열로」와 맞지 않는다. 고르기 하나로 끝나는 단계만 일괄 처리(D5).
- 화면이 제출 API(`/api/todos/:id/submit`)를 건마다 부르기: 건마다의 권한 확인(내 할 일인가)과 결과 모으기가 서버에 있어야 한다 — 서버 API 하나(D5).
- 보드 설정 테이블(열 이름 · 보기 권한): 지금 필요한 설정이 없다(D9).
- 첫 초안의 「질문은 판정 모델이 AI 답 · 역할로」(스킬 `board-question`, 실제 모델 평가 통과): 카드 대화가 기존 인스턴스 대화로 바뀌어 뺐다. 인스턴스 대화의 AI 가 그 자리에서 답한다.

## 그림

### 구조

```mermaid
classDiagram
  class BoardView["src/views/BoardView.vue"] {
    <<module>>
    입구 모음 · 열 · 카드 · 그림자 · 병목 · 거르기 · 일괄 처리
  }
  class RequestSheet["src/components/board/RequestSheet.vue"] {
    <<module>>
    정의의 첫 단계 양식 → 기존 시작
  }
  class Routes["server/routes/boards.js"] {
    <<module>>
    GET /boards · /boards/for-map · /boards/:defId
    POST /boards/:defId/batch
  }
  class Service["server/lib/boards/service.js"] {
    <<module>>
    +listBoards(user)
    +boardForMap(user, key)
    +getBoard(user, defId, filters)
    +batch(user, defId, body)
    +cardOf(columns, inst, user)
  }
  class Rules["server/lib/boards/rules.js"] {
    <<module>>
    +columnsOf(def)
    +instanceStages(columns, inst, todos)
    +enteredAt() bottleneck() filterCards()
    +reachedOf() holdersOf()
  }
  class Processes["server/lib/processes.js"] {
    <<module>>
    +listDefinitions() getDefinition() getForm() getTodo()
    +INVOLVED 보이는 건(인스턴스 화면과 함께)
    +isMyStep() 내 할 일(인스턴스 화면과 함께)
  }
  class Classic["server/lib/ontology/classic.js"] {
    <<module>>
    +isMapSnapshot() 지도가 만든 정의(함께 씀)
  }
  class Notify["server/lib/notify.js"] {
    <<module>>
    +choicesOf() 단계의 고르기(Home 카드와 함께)
  }
  class FormCard["src/components/FormCard.vue"] {
    <<module>>
    채팅의 시작 양식(함께 씀)
  }
  class Engine["server/lib/engine.js"] {
    <<module>>
    +startProcess() submitTodo()
  }
  class ProcDef["proc_def · form_def (Classic)"] {
    <<table>>
    definition jsonb
  }
  class ProcInst["bpm_proc_inst (Classic)"] {
    <<table>>
    proc_def_id text
    current_activity_ids text[]
    status
    participants
  }
  class Todo["todolist (Classic)"] {
    <<table>>
    activity_id
    status
    user_id
    start_date
  }
  class Links["pro_def_links · pro_po_cases (Lite)"] {
    <<table>>
  }
  class Completion["completion (Process GPT 엔진)"] {
    <<service>>
    POST /complete
  }
  BoardView --> Routes
  BoardView --> RequestSheet
  RequestSheet --> FormCard
  Service --> Notify : 고르기
  Service --> Classic : 스냅샷 빼기
  RequestSheet --> Engine : POST /api/processes/:id/start
  Routes --> Service
  Service --> Rules
  Service --> Processes : 읽기
  Service --> ProcInst : 읽기
  Service --> Todo : 읽기
  Service --> Links : 읽기
  Service --> Engine : 일괄 처리 — 건마다 submitTodo
  Engine --> Completion
  Completion --> ProcInst : 씀(엔진)
  Completion --> Todo : 씀(엔진)
  Processes --> ProcDef
```

### 흐름 — 보드를 열고, 병목을 보고, 승인을 한꺼번에

```mermaid
sequenceDiagram
  autonumber
  actor L as 영업 팀장
  participant V as 보드 화면
  participant S as Lite /api/boards
  participant E as engine.submitTodo
  participant C as completion(엔진)
  L->>V: 프로세스 지도 「영업 관리」 → 보드
  V->>S: GET /boards/for-map?key → defId
  V->>S: GET /boards/:defId
  S->>S: 정의의 단계 → 열 · 보이는 인스턴스(인스턴스 화면 규칙) · 할 일
  S->>S: current_activity_ids → 열(병렬은 여럿) · 머문 시간 · 병목
  S-->>V: 열 · 카드 · 병목(계약 승인 4건)
  L->>V: 계약 승인 「일괄 처리」 → 3건 고름 → 「승인」
  V->>S: POST /boards/:defId/batch {activity, todos, choice}
  S->>S: 고르기가 그 단계 양식의 보기인가
  loop 건마다
    alt 이 정의 · 이 단계 · 와 있음 · 내 할 일
      S->>E: submitTodo(초안 값 + decision=승인)
      E->>C: POST /complete
      C-->>E: 다음 단계(계약 체결)
      E-->>S: ok
    else 아님
      S-->>S: 그 건만 not_here · not_yours
    else 엔진 실패
      S-->>S: 그 건만 failed(나머지는 계속)
    end
  end
  S-->>V: 건마다 성공 · 실패
  V->>S: GET /boards/:defId (다시 읽기 — 계약 체결로 옮겨짐)
  L->>V: 카드 누름
  V-->>L: 기존 인스턴스 화면 /routines/<instId>
```

### 배포

배포 변화 없음 — 새 파드 · 서비스 · 작업자 · 외부 의존 · 환경 변수 · SQL 이 없다(첫 초안의 SQL 095 · deploy.json 은 뺐다).

## 여러 사용자 · 여러 대일 때(헌법 C4)

- 상태는 엔진의 테이블에만 있고 보드는 읽기만 한다 — 서버 메모리에 두는 것이 없다. 어느 서버가 받아도 같은 화면이다.
- 일괄 처리는 건마다 엔진 제출을 차례로 부른다. 두 사람이 같은 할 일을 동시에 제출하면(또는 한 사람이 두 탭에서 같은 묶음을 보내면) 인스턴스 화면에서 두 번 누른 것과 같은 엔진의 기존 동작이다(보드가 새로 만드는 경쟁 없음). 이미 끝난 할 일은 「와 있음 · 끝나지 않음」 확인에서 거절된다(PB-I-05). 한 요청은 한 사람의 할 일만, 50건까지 — 사람별 동시 묶음 수 상한은 두지 않았다(서버 메모리에 상태를 두지 않으려고; 필요해지면 공유 저장소의 임대로).
- 한 번에 50건 · 한 화면 500건(완료는 30일)까지. 회사의 인스턴스가 아주 많아지면 서버 쪽 쪽 나누기가 필요하다(Risks).
- 실시간은 이 사람이 시작 · 제출할 때 Lite 가 그 사람에게 보내는 기존 `process` 사건(그 사람의 서버에 붙은 화면) + 30초 다시 읽기. 다른 사람 · 다른 서버의 변화는 30초 안에 따라온다(서버 메모리 사건에 기대지 않음).

## Risks / Trade-offs

- 보드는 그 사람이 볼 수 있는 건만 센다 — 관리자가 아닌 팀장에게는 자기가 참여한 건만 보여 회사 전체의 병목과 다를 수 있다(D7). 넓히려면 인스턴스 화면 규칙과 함께 정한다.
- 한 화면에 500건까지 읽고 거르기는 서버에서 그 목록에 한다 — 아주 큰 정의는 쪽 나누기 · DB 거르기가 필요하다.
- 일괄 처리는 고르기 하나로 끝나는 단계만 — 필수 칸이 더 있는 단계는 엔진이 거절하거나 빈 값으로 넘어갈 수 있다(기존 Home 고르기 단추와 같은 한계).
- 지도에서 다듬은 흐름과 옮겨 온 정의가 다르면 보드는 정의를 따른다. 지도에서 만들어 지도에서 실행하는 프로세스의 건은 보드에 없다(D8 — 지도의 「지켜보기」).
- 지도가 잡아 둔 단계(runmode `heldTodos`)는 「내 차례」 · 일괄 처리에서 뺀다(내 할 일 목록과 같음). 보드는 스냅샷 정의를 다루지 않으므로 보통은 생기지 않고, 지켜 두는 확인이다.
- 시험 · 시연에서 엔진은 대역(`e2e/lib/fakeCompletion.js` — 시작 · 제출 · 병렬 · 갈림길)이다. 실제 completion 과의 차이(이름 짓기 · 에이전트 단계)는 운영에서 확인한다.

## 위임 판단(PO 가 검수 때 확인)

| 물음 | 지금(상식 기본값) | 다른 안 |
|---|---|---|
| 정의 없는 지도 프로세스의 보드 | 안내만(「이 프로세스에는 아직 정의가 없어요」) | 지도의 건(지도 엔진 인스턴스)을 읽기 보드로 |
| 지도가 있는 회사에서 보드는 무엇의 보드이고 「＋ 신청」은 어디로(spec-check 23:30 물음) | A — Process GPT(Classic) 정의만, 지도의 「보드」는 옮겨 온 정의가 있을 때만, 신청은 그 정의의 기존 시작 · 채팅은 그대로 지도 | B — 지도 프로세스 하나 = 보드 하나(그 프로세스의 모든 스냅샷 건을 모아, 신청은 지도의 시작 카드로, 열은 지도의 일) · C — 지도가 있는 회사에서는 지도 건 보기만(신청 없음) |
| 보드의 보기 범위(관리자가 아닌 팀장에게 병목이 그 사람 기준이 됨 — spec-check 23:27 물음) | ① 인스턴스 화면 규칙 그대로(보안이 가장 단순, 회사 관리자는 전체) | ② 그 정의의 역할 담당은 모든 건(인스턴스 화면 규칙도 함께) · ③ 건수 · 병목 통계만 정의 전체, 카드는 지금 규칙 |
| 일괄 처리할 수 있는 단계 | 양식에 고르기(radio · select)가 있는 단계 | 모든 사람 단계(빈 값 제출) |
| 병목 표시 | 두 건 이상 가장 많이 쌓인 열, 이틀 넘게 머문 카드 붉게 | 머문 시간 기준 · 회사가 정한 기준 시간 |
| 첫 단계(신청 양식) 열 | 그대로 둠(보통 비어 좁게) | 숨김 |

## 결과

### 시험(12-20)
- 단위 `server/test/boards-rules.test.js` PB-U-01~06 6/6: 열 · 지금 단계(병렬 · 늦은 배열 · 완료 · 맞는 열 없음) · 머문 시간 · 병목 · 거르기 · 그 단계에 와 있음. 「내 할 일」 · 고르기는 기존 것을 함께 써 PB-I 에서 본다.
- 서버 · DB `server/test/boards.integration.test.js` PB-I-01~07 7/7(개발 DB · 시험 회사 둘 · 엔진 제출은 대역): 목록 · 보드(병렬 · 병목 · 신청 양식 · 고르기) · 보이는 건 · 거르기 · 일괄 처리(건마다 · 남의 것 · 다른 단계 · 엔진 실패 · 에이전트가 끝내는 단계 · 이미 처리된 건) · 지도 → 정의(스냅샷 정의는 보드가 아님 · 지도가 잡아 둔 단계는 아무의 차례도 아님) · 회사 경계.
- 화면 Playwright `e2e/tests/feature/process-board.spec.js` F-PB-01~06 6/6(자기 스택 · 회사 그래프 대역 · 엔진 대역): 지도 → 보드 · 병목 · 병렬, 거르기, 계약 승인 3건 일괄 처리 → 엔진이 계약 체결로, 카드 → 인스턴스 화면, 신청 → 새 카드, 휴대폰 390 어둡게 · PC 어둡게 · 영어.

### 첫 초안에서 뺀 것(PO 결정)
- Lite 소유 테이블 넷(SQL 095)과 deploy.json, 카드 자유 이동 · 관문 · 자체 승인 · 담당 배정 · 카드 대화, 질문 라우팅 스킬 `board-question` 과 그 실제 모델 평가(통과했으나 쓰지 않음), 템플릿 파일, 공용 `tx()`(쓸 곳이 없어짐), 보드 알림 종류.

### 남은 것 · 후속
- 보드의 보기 범위를 역할 담당까지(D7) · 열 이름 바꾸기 · 보드 설정이 필요해지면 둘 자리.
- 큰 정의의 쪽 나누기 · DB 거르기.
- 인스턴스 화면에서 「이 프로세스의 보드 →」.
- 정의 없는 지도 프로세스의 읽기 보드(지도 건).
