# 설계 — 프로세스 보드: 프로세스별 칸반 · 신청 · 카드 대화 (예제: 영업 관리)

- 갈래 A(PO 요청 — 「그 설계부터 해보고 영업 프로세스를 예시로 한번 만들어보자」 · 「기본적인 상식으로 일단 쭉 진행해. 초안을 보고 수정할테니」).
  이 문서를 먼저 커밋하고 곧바로 구현했다. 구현한 뒤 실제 코드에 맞춰 고친 곳은 「구현 뒤 고친 것」 절에 적는다.
- 질문이 나온 곳은 상식적인 추천안으로 정했다. 정한 것마다 「까닭」과 「바꾸기 쉬운지」를 적었다(§3).

## 1. 한 줄 요약

「프로세스」 탭 안에 **프로세스 보드**를 둔다. 보드 하나가 회사의 업무 흐름 하나다(예: 영업 관리). 열은 단계, 카드는 건 하나다.
보드에서 **신청**(새 건 양식)을 내면 첫 단계에 카드가 생기고 담당이 정해진다. 카드를 열면 그 건의 **대화**(메시지 · 질문과 답 · 진행 알림 · 승인 요청과 결정)가
한 줄로 쌓인다. 질문은 판정 모델이 「AI 가 보드 안내 · 이 건의 기록으로 답할 것」인지 「사람(역할)에게 넘길 것」인지 고른다.
단계를 옮기면 관계된 사람에게 알림(Home · 종 · 휴대폰)이 간다. 영업 관리는 하드코드가 아니라 **템플릿 + 가상 예제 건**으로 들어 있어, 다른 회사도 같은 방식으로
자기 업무 흐름의 보드를 만든다.

## 2. 있는 것 — 조사 결과

### 2.1 Lite 에 이미 있는 것

| 기능 | 파일 · 스펙 | 이 기능과의 관계 |
|---|---|---|
| 정식 프로세스 정의 · 시작 · 단계 제출(Classic 엔진 위) | `server/lib/processes.js`(읽기: `listDefinitions` · `getDefinition` · `listInstances` · `getInstance` · `myTodos`), `server/lib/engine.js`(쓰기: `startProcess` · `submitTodo` → completion `POST /complete`), `server/routes/process.js` | **안 씀(연결은 후속)**. 엔진이 다음 단계를 정하는 BPMN 실행이다. 보드는 사람이 단계를 옮기는 건 관리라 소유를 나눈다(§4). |
| 인스턴스 화면 「루틴」 | `/routines/:instId`(MainView · `InstanceHeader.vue`), `RoutineList.vue`, 스펙 `phone-home-and-routine` · `map-case-view` | **넓혀 씀(입구)**. 루틴 목록 머리에 「프로세스 보드」 링크. 건 화면 모양(머리 · 단계 · 대화)을 카드 서랍이 따른다. |
| 인스턴스 대화 | `engine.instanceThread`(사람마다 인스턴스 대화 하나 — `pro_threads` kind 'process') | **안 씀**. 보드 카드의 대화는 관계된 사람 모두가 함께 보는 한 줄이다(§3 D4). |
| 업무 목록(할 일) · Home 카드 · 종 · 휴대폰 알림 | `server/lib/notify.js`(`notifyUser` · `listFor` · `act`), `src/components/NotificationCard.vue`, `server/lib/webpush.js` | **그대로 씀**. 보드 알림은 `notifyUser`(→ `notifications`, Classic 종 · Lite Home · 휴대폰 푸시가 함께 읽음). Home 카드가 `/boards/…` 주소를 열도록 한 줄 넓힘. |
| 팀 · 관리자 · 역할 담당 | `server/lib/team.js`(`isAdmin` · `listTeam` · `roleMap` · `pro_role_assignments`), `server/lib/team/access.js`(`isMember` · `requireMember`) | **그대로 씀**. 보드는 회사 팀원만, 관리자는 모든 보드를 고친다. 보드 역할에 사람이 없으면 같은 이름의 회사 전체 역할 담당(설정 › 팀 · 역할, `proc_def_id='*'`)을 쓴다. |
| 프로젝트 참여자 | `server/lib/projectMembers.js`(`pro_project_members`, 077) | **본보기만**. 초대 · 수락 모델은 보드에 과하다 — 보드 참여자는 관리자 · 보드 주인이 역할로 넣는다(§8). |
| 팀 메신저 대화방 | `server/lib/team/messenger.js`(Classic `chat_rooms` · `chats` 계승) | **안 씀**. 카드마다 방을 만들면 메신저 목록이 카드 수만큼 늘어난다(§13 고르지 않은 안). |
| 사람 단계 UI(A2UI) | `server/lib/stepUi`, 스펙 `step-ui-a2ui` | **안 씀**. 신청 양식은 보드에 저장한 칸 정의를 그린다(사람이 정한 양식 — 실행 때 생성하지 않음). |
| 프로세스 지도 · 지도 엔진 | `server/lib/ontology/*`, `mapengine.js`(Lite 가 단계를 진행하는 선례), `ProcessMapView.vue` | **입구만**. 지도 머리의 「진행 중인 프로세스」 옆에 「프로세스 보드」 링크. |
| 판정 · 스킬 | `server/lib/judge.js`(판정 서버 → 없으면 빠른 모델), `server/lib/skillPack.js`(회사 판 > 기본 판), `skills/quick-answer`(본보기) | **그대로 씀**. 질문 라우팅은 새 스킬 `skills/board-question`(기준 글 · 보기 · 프롬프트)을 판정 모델이 읽는다. |
| 실시간 | `server/lib/bus.js`(`emit`), `src/api.js`(`events` · `EVENT_TYPES`) | **그대로 씀**. 새 사건 이름 `board`. |
| 휴대폰 · 어두운 화면 · 영어 | `src/viewport.js`(`narrow`), `src/styles/base.css` 변수, `src/i18n/ko-en.json`(화면 한국어 → 영어 사전), 서버 `L()` | **그대로 씀**. |

### 2.2 Process GPT Classic(vue3, 읽기만)

`/Users/uengine/process-gpt/services/frontend/src` 를 읽었다(고치지 않음).

- 칸반은 있다. 다만 카드가 **할 일(todolist 행)** 이고 열이 할 일 상태(TODO · IN_PROGRESS · PENDING · DONE)다.
  - 화면: `components/apps/todolist/KanbanBoard.vue` → `KanbanColumn.vue` → `KanbanColumnCard.vue`, 열 정의 `KanbanColumnConfig.vue`.
  - 쓰는 곳: 내 할 일(`/todolist`) · 인스턴스 하나의 todo 탭(`InstanceCard.vue`) · 프로젝트(`ProjectCard.vue`).
  - 옮기면 `backend.putWorkItem(taskId, {status})` 가 `todolist.status` 를 쓴다. 완료 → 진행은 재작업(`reWorkItem`, `rework_count`)이다.
- **프로세스 정의 하나의 인스턴스들을 단계 열로 보는 칸반은 없다.** 인스턴스 목록(`ProcessInstanceList.vue` · `InstanceListPage.vue`)은 상태로 거른 목록이다.
- 새 건 시작은 `ProcessGPTExecute.vue` → `backend.start()` → `/completion/complete`(`process_definition_id` · `form_values` · `role_mappings` · `answer`)다.
- 인스턴스 대화는 둘이 섞여 있다. 업무 기록 대화(`chats` id = 인스턴스 id)와 사람끼리 방(`chat_rooms` id = `<인스턴스>_chat`)이다.
- 상태 어휘: `todo_status`(NEW · TODO · IN_PROGRESS · SUBMITTED · PENDING · DONE · CANCELLED), `process_status`(NEW · RUNNING · COMPLETED),
  상태 전이 기록 `todolist_status_history`(덧붙이기만).

**계승 매핑**

| 개념 | Classic | 이 기능 |
|---|---|---|
| 칸반 화면 모양(열 머리 · 건수 · 카드 · 끌어 옮기기) | `KanbanBoard/Column/ColumnCard` | **본뜸**(코드는 가져오지 않음 — Lite 는 Vue 화면이 따로다). 휴대폰은 끌기 대신 「단계 옮기기」 단추(Classic 도 휴대폰은 끌기 불가). |
| 옮기기 = 상태 한 칸 쓰기 + 전이 기록 | `putWorkItem` + `todolist_status_history` | **같은 생각**: 카드의 `stage` 를 바꾸고 `moved` 사건을 덧붙인다(한 트랜잭션). |
| 새 건 시작 양식 | `ProcessGPTExecute` → `start()` | **같은 생각**: 신청 양식 값 → 서버가 검증 → 건 생성. 엔진 호출은 없다. |
| 건마다 대화 | `chats`(id = 인스턴스) | **대체**: 카드 사건 한 줄(`pro_board_events`). 질문 · 답 · 승인을 종류로 구분해야 해서(§6). |
| 알림 | `notifications`(트리거가 할 일 담당에게) | **그대로**: `notifyUser` 로 같은 테이블에 쓴다(Lite 의 기존 경로). |

### 2.3 소프트웨어 공장 보드 대시보드 — 사용 방식만(코드는 가져오지 않음)

`change-board/dashboard/`(app.js · index.html)와 CS 도메인의 「현장 · CS」 사진(`cs-*.png`)에서 가져온 **사용 방식**:

- 단계마다 열. 열 머리에 색 점 · 이름 · 건수 · 한 줄 설명. 빈 열은 좁게.
- 카드에는 키(번호) · 제목 · 상대 시각 · 작은 표(승인 기다림 · 답 기다림 · 담당)만. 나머지는 자세히 보기(오른쪽 서랍, 휴대폰은 전체 화면).
- 보드 위 숫자(승인 기다림 · 답 기다림 · 내 건 · 오늘 바뀐 것) — 누르면 그 조건으로 거름.
- 「새 요청」 서랍. 보내면 첫 열에 카드가 생김.
- 자세히 보기는 위에서 아래로: 단계 · 걸린 승인 요청 · 요청 원문(신청 값) · 정보 · 행동 · 사건 기록.
- 행동 단추에 결과를 말하는 부제, 권한이 없으면 숨기지 않고 까닭 한 줄.
- 승인 요청 카드는 무엇을 · 왜 · 승인/반려 · 의견. 차례(역할)가 아니면 「… 역할이 승인해요」.
- 질문은 질문 카드(Q)로 쌓이고, 답은 근거와 함께.
- 좁은 화면은 열 단위로 옆으로 넘김(scroll-snap).

### 2.4 결론 — 없는 것

「프로세스 하나에 들어가 그 건들을 단계 열로 한눈에 보고, 그 자리에서 신청하고, 카드에서 묻고 답하고 승인받고 옮기는」 화면과 그 뒤의 서버 규칙이 없다.
이번 change 가 이것을 만든다.

## 3. 정한 것 — 까닭 · 바꾸기 쉬운지

| # | 정한 것 | 까닭 | 바꾸기 |
|---|---|---|---|
| D1 | 보드는 **Lite 가 소유하는 단계형 업무(건 관리)** 다. Classic 의 정식 실행(BPMN · completion)을 거치지 않는다. | 영업 파이프라인 · 접수 처리는 사람이 단계를 앞뒤로 옮기고 어느 단계에서든 「실패」로 닫는다. BPMN 엔진은 할 일을 제출해야만 다음으로 가고, 다음 단계는 엔진(모델)이 정한다. 시험 · 시연도 completion 없이 끝까지 돌아야 한다. | 중간. 단계에 정식 프로세스를 잇는 길(단계에 들어가면 정식 프로세스 시작)은 후속으로 열어 둠 — 보드 정의에 칸을 더하면 된다(§15). |
| D2 | 열 = 단계, 카드 = 건. 카드는 **앞뒤 어디로든 옮긴다**. 서버가 막는 것은 넷뿐: 권한 · 승인 관문 · 들어가려면 채워야 하는 칸 · 「실패」의 까닭. | 칸반은 자유롭게 옮기는 것이 기본(공장 보드 · CRM). 규칙은 꼭 필요한 것만 서버에(C1). | 쉬움. 단계 정의(JSON)의 `approval` · `requires` · `kind` 로 정한다. |
| D3 | 신청 = 보드의 **신청 양식**(칸 정의 JSON). 서버가 다시 검증(필수 · 숫자 · 고르기 목록)하고 첫 단계에 카드를 만든다. 담당은 첫 단계의 **책임 역할을 가진 사람 가운데 열린 건이 가장 적은 사람**(같으면 먼저 넣은 사람). | 사람이 매번 배정하지 않아도 일이 굴러간다. 부하가 고르게. | 쉬움. 배정 규칙은 `lib/boards/rules.js` 한 함수. |
| D4 | 카드 대화는 **카드마다 하나, 관계된 사람 모두가 함께 본다**(사건 한 줄: 메시지 · 질문 · 답 · 승인 요청 · 결정 · 이동 · 배정 · 신청). | 공장 보드처럼 카드 = 공용 기록. 루틴의 「사람마다 인스턴스 대화」는 개인 AI 대화라 목적이 다르다. | 중간(데이터 모양). |
| D5 | **질문은 판정 모델이 가른다**(스킬 `board-question`): 「AI 가 보드 안내 · 이 건의 기록으로 답할 것」이면 AI 가 근거와 함께 답하고, 「사람이 정하거나 확인할 것」이면 판정 모델이 고른 **역할**의 사람에게 넘긴다. 판정 · 답을 못 받으면 **카드 담당**에게 넘긴다. AI 답이 마음에 안 들면 「사람에게 묻기」로 다시 넘긴다. | 공장 대시보드의 AI CTO(묻고 답 받기) + CS 질문 칸(근거 달린 답). 뜻은 모델이(U1), 기준은 회사가 고치는 스킬 글로. | 쉬움. 스킬 글 · 문턱(`rules.json`)을 회사 판으로 덮어쓴다. |
| D6 | **승인 관문**: 단계 정의에 `approval: {role}` 이 있으면 그 단계로 옮기기 전에 그 역할의 승인이 있어야 한다. 「승인 요청」을 내면 그 역할의 사람에게 알림이 가고, 승인하면 **같은 트랜잭션에서** 카드가 그 단계로 옮겨진다. 반려하면 까닭이 대화에 남는다. 승인 요청은 카드마다 한 번에 하나. | 공장 보드의 승인 요청 종. 견적 → 계약 같은 「되돌리기 어려운」 단계에만. | 쉬움(단계 JSON). |
| D7 | 알림은 기존 `notifyUser` 로(Home · 종 · 휴대폰). 종류 `board`, 주소 `/boards/<보드>?card=<카드>`. 받는 사람은 §9 표. 하는 사람 자신에게는 보내지 않는다. | 새 알림 경로를 만들지 않는다(재사용). | 쉬움. |
| D8 | 권한은 **회사 팀원 + 보드 참여자(역할) + 관리자 · 보드 주인**(§8 표). 보드마다 「누가 보나(참여자만 / 팀 모두)」 · 「누가 신청하나(팀 모두 / 참여자만)」를 고른다. 참여자만 보는 보드에서도 **신청한 사람은 자기 건을 본다**. | 영업 정보는 영업팀만 보되, 리드는 누구나 넣는다. CS 「현장」의 「올리기는 누구나 · 처리는 담당」과 같은 결. | 쉬움(보드 설정 두 칸). |
| D9 | 영업 관리는 **템플릿**(`server/lib/boards/templates/sales.json`, 한 · 영) + **가상 예제 건**(같은 파일의 `examples`, 모두 「(가상)」). 「＋ 새 보드」에서 템플릿을 고르고 「예제 건 넣기」를 켜면 들어간다. 빈 보드도 만들 수 있다. | 영업 전용 코드가 아니다 — 템플릿을 하나 더 두면 다른 업무(구매 요청 · CS 접수)도 같은 기능. | 쉬움(파일 추가). |
| D10 | 화면은 「프로세스」 탭 안: `/boards`(보드 목록) · `/boards/:id`(칸반) · 카드 서랍(`?card=`). 입구는 지도 머리 · 루틴 목록 머리의 「프로세스 보드」 링크. 탭은 늘리지 않는다. | 「프로세스마다 들어가서」 — 프로세스 탭 안이 맞다. 탭 순서는 사용자가 정한 것(11-28). | 쉬움. |
| D11 | 데이터는 새 테이블 넷(`095_process_boards.sql`): 보드 · 보드 참여자 · 카드 · 카드 사건. RLS 켜고 정책 없음(BFF 만). Classic 테이블에는 `notifications` 만, 기존 경로로 쓴다. | 헌법 C6 · C8 · C10. | 어려움(스키마) — 그래서 칸은 JSON(단계 · 양식 · 역할)으로 넉넉히. |
| D12 | 한 동작 = 한 API = 한 트랜잭션. 공용 도우미 `tx()` 를 `server/lib/supa.js` 에 처음 둔다(모듈마다 만들지 않음 — C3). 알림 행도 같은 트랜잭션 안에서 쓴다(`notifyUser(…, { query })`). 모델 호출은 트랜잭션 밖. | C3. | 쉬움. |
| D13 | 카드 번호는 보드마다 `<접두> -<번호>`(예: `영업-12`). 보드 행의 `next_no` 를 한 문장으로 올려 받는다. | 공장 보드의 키. 여러 대 서버에서도 겹치지 않게(C4). | 쉬움. |
| D14 | 휴대폰(≤ 640)은 열을 화면 폭(− 여백)으로 놓고 옆으로 넘긴다(scroll-snap). 끌어 옮기기는 넓은 화면만, 휴대폰은 카드 서랍의 「단계 옮기기」. 어두운 화면 · 영어 사전 지원. | 공장 보드 · Classic 과 같은 결. | 쉬움. |

## 4. 소유 주체 — Classic 과의 경계(헌법 C8)

```mermaid
flowchart LR
  subgraph Lite["Lite 정식 서버 /api (Node)"]
    B["프로세스 보드<br/>lib/boards/*"]
    N["notifyUser<br/>lib/notify.js"]
    J["판정 · 스킬<br/>lib/judge.js · skills/board-question"]
  end
  subgraph Own["Lite 소유 테이블 (095)"]
    T1[(pro_boards)]
    T2[(pro_board_members)]
    T3[(pro_board_cards)]
    T4[(pro_board_events)]
  end
  subgraph Classic["Classic 소유 (바꾸지 않음)"]
    C1[(notifications)]
    C2[(proc_def · bpm_proc_inst · todolist)]
    C3["completion 엔진"]
  end
  B --> T1 & T2 & T3 & T4
  B --> N --> C1
  B --> J
  B -. 쓰지 않음 .-> C2
  B -. 부르지 않음 .-> C3
```

- 보드 · 카드 · 사건의 규칙(단계 전이 · 승인 · 배정 · 권한)은 **Lite 가 정한다**(`server/lib/boards`).
- Classic 의 `proc_def` · `bpm_proc_inst` · `todolist` 에는 **쓰지 않는다.** completion 도 부르지 않는다.
- `notifications`(Classic 소유)에는 Lite 가 이미 쓰는 경로(`notifyUser`)로만 쓴다 — 계승 매핑 「그대로」.
  Classic 의 종 · 휴대폰 푸시가 같은 행을 읽는다. 새 열 · 트리거는 없다.
- 겹침: 「건」이라는 말이 둘이 된다. 화면에서는 「보드 카드(건)」와 「프로세스 인스턴스(루틴)」로 나누어 부른다.
  보드 = 사람이 단계를 옮기는 건 관리, 정식 프로세스 = 엔진이 흐름을 정하는 실행. 둘을 잇는 것은 후속(§15).

## 5. 구조

```mermaid
flowchart TB
  subgraph Screen["화면 (Vue)"]
    BV["BoardView.vue<br/>/boards · /boards/:id"]
    BL["보드 목록 · ＋ 새 보드(템플릿)"]
    KB["칸반: 열 = 단계, 카드 = 건"]
    RS["신청 서랍 RequestSheet"]
    CD["카드 서랍 CardDrawer<br/>신청 값 · 대화 · 질문 · 승인 · 옮기기"]
    NC["Home 알림 카드<br/>NotificationCard"]
  end
  subgraph Api["routes/boards.js"]
    A1["GET /boards · POST /boards"]
    A2["GET /boards/:id (보드 + 카드)"]
    A3["POST /boards/:id/cards (신청)"]
    A4["GET /boards/cards/:card (자세히 + 사건)"]
    A5["POST /boards/cards/:card/move"]
    A6["POST /boards/cards/:card/events<br/>(메시지 · 질문 · 승인 요청)"]
    A7["POST /boards/events/:ev/decide<br/>(승인 · 반려) · /answer"]
    A8["PUT /boards/:id/members"]
  end
  subgraph Lib["server/lib/boards"]
    R["rules.js — 순수 규칙<br/>양식 검증 · 권한 · 전이 · 배정 · 받는 사람"]
    S["service.js — DB · 트랜잭션"]
    Q["question.js — 판정 · AI 답"]
    TP["templates/sales.json"]
  end
  BL --> A1
  KB --> A2
  RS --> A3
  CD --> A4 & A5 & A6 & A7
  A1 & A2 & A3 & A4 & A5 & A6 & A7 & A8 --> S
  S --> R
  A6 --> Q
  S --> TP
  S -- emit board --> Screen
  S -- notifyUser --> NC
```

## 6. 흐름 — 신청 → 카드 → 대화 · 질문 → 승인 → 단계 이동 → 알림

```mermaid
sequenceDiagram
  autonumber
  actor R as 신청한 사람(팀원)
  actor S as 영업 담당
  actor M as 영업 팀장(승인)
  participant API as Lite /api (boards)
  participant DB as Postgres (pro_board_*)
  participant AI as 판정 모델 · 스킬 board-question
  R->>API: POST /boards/:id/cards {신청 값}
  API->>API: 양식 검증 · 신청 권한
  API->>DB: tx: next_no 올림 · 카드(첫 단계, 담당 배정) · 사건 created · 알림 행
  API-->>S: 알림 「새 신청 · 영업-12 …」 (Home · 종 · 휴대폰)
  S->>API: POST …/events {kind: question, 「할인 몇 %까지 돼요?」}
  API->>DB: 사건 question(열림)
  API-->>S: 바로 응답(질문이 보임 · 「AI 가 읽는 중」)
  API->>AI: 판정: ai(안내 · 기록으로 답) / person
  alt AI 가 답할 것
    AI-->>API: 답 + 근거(안내의 어느 줄)
    API->>DB: 사건 answer(by AI) · 질문 닫힘
  else 사람에게
    AI-->>API: 역할(예: 영업 팀장)
    API->>DB: 질문에 넘긴 역할 기록
    API-->>M: 알림 「질문 · 영업-12 …」
    M->>API: POST /boards/events/:q/answer
  end
  S->>API: POST …/move {to: 계약}
  API-->>S: 409 needs_approval(관문: 영업 팀장)
  S->>API: POST …/events {kind: approval_request, to: 계약, 글}
  API-->>M: 알림 「승인 요청 · 영업-12 → 계약」
  M->>API: POST /boards/events/:ap/decide {approve}
  API->>DB: tx: 결정 사건 · 카드 stage=계약 · moved 사건 · 알림 행
  API-->>S: 알림 「승인됨 · 계약으로 옮겼어요」
  API-->>R: 알림 「영업-12 이(가) 계약 단계로」
```

## 7. 데이터

```mermaid
erDiagram
  pro_boards ||--o{ pro_board_members : "참여자(역할)"
  pro_boards ||--o{ pro_board_cards : "카드"
  pro_board_cards ||--o{ pro_board_events : "대화 · 기록"
  pro_board_events ||--o{ pro_board_events : "답 · 결정(reply_to)"
  pro_boards {
    uuid id PK
    text tenant_id
    text name
    text description
    text prefix "카드 번호 앞말(영업)"
    jsonb stages "[{key,name,hint,kind,role,approval,requires,fields}]"
    jsonb form "[{key,label,type,required,options,hint}]"
    jsonb roles "[{key,name,hint}]"
    jsonb settings "{visibility, requesters, title}"
    text guide "보드 안내 — AI 가 답할 때 읽음"
    text template "sales 등"
    uuid owner_id
    int next_no
    timestamptz archived_at
  }
  pro_board_members {
    uuid board_id FK
    uuid user_id
    text role "역할 키"
    text tenant_id
  }
  pro_board_cards {
    uuid id PK
    uuid board_id FK
    int no "보드 안 번호"
    text title
    jsonb fields "신청 값 + 단계 칸"
    text stage "단계 키"
    uuid owner_id "담당"
    uuid requester_id "신청한 사람"
    timestamptz stage_at
    timestamptz closed_at
  }
  pro_board_events {
    uuid id PK
    uuid card_id FK
    text kind "created|moved|message|question|answer|approval_request|decision|assigned|edited"
    text actor_kind "person|ai|system"
    uuid actor_id
    text body
    jsonb data
    text state "질문 open|answered · 승인 pending|approved|rejected|withdrawn"
    uuid reply_to
  }
```

- 상태 어휘(C7): 사건 종류 · 상태 · 단계 종류(`open` · `won` · `lost`) · 칸 종류는 `server/lib/boards/rules.js` 상수가 원본이다. SQL 의 CHECK 는 같은 값이며 시험이 둘을 대조한다.
- 한 카드에 열린 승인 요청은 하나(부분 고유 색인 `state='pending' and kind='approval_request'`) — 두 번 눌러도, 두 서버가 동시에 받아도 하나만.
- 카드 번호: `update pro_boards set next_no = next_no + 1 … returning next_no - 1` 한 문장(C4).

## 8. 권한

`팀원` = 회사 팀(`pro_team_members`). 보드는 팀원만 연다(`requireMember`). `참여자` = 보드에 역할이 있는 사람. `주인` = 보드를 만든 사람. `관리자` = 회사 관리자(`isAdmin`).

| 동작 | 관리자 · 주인 | 참여자 | 그 밖의 팀원 | 신청한 사람(참여자 아님) |
|---|---|---|---|---|
| 보드 목록에서 보기 | ✓ | ✓ | 보기 「팀 모두」면 ✓, 「참여자만」이면 신청 단추만 보이는 카드로 | ✓(내 건만 보이는 보드로) |
| 카드 보기 · 대화 읽기 | ✓ | ✓ | 「팀 모두」면 ✓ | 자기 건만 ✓ |
| 신청(새 건) | ✓ | ✓ | 「신청: 팀 모두」면 ✓ | — |
| 메시지 · 질문 쓰기 | ✓ | ✓ | 볼 수 있는 카드면 ✓ | 자기 건 ✓ |
| 단계 옮기기 | ✓ | 카드 담당 · 지금 단계나 갈 단계의 책임 역할 | ✗ | ✗ |
| 승인 요청 내기 | ✓ | 옮길 수 있는 사람 | ✗ | ✗ |
| 승인 · 반려 | 관리자 ✓(주인은 그 역할일 때만) | 관문 역할을 가진 사람 | ✗ | ✗ |
| 질문에 답하기 | ✓ | ✓ | 볼 수 있는 카드면 ✓ | 자기 건 ✓ |
| 담당 바꾸기 · 카드 칸 고치기 | ✓ | 카드 담당 · 지금 단계 책임 역할 | ✗ | ✗ |
| 보드 설정 · 참여자 | ✓ | ✗ | ✗ | ✗ |

- 서버가 모든 동작에서 다시 본다(C1). 화면의 단추 비활성은 사전 확인일 뿐이고, 할 수 없으면 까닭 한 줄을 보인다.
- 볼 수 없는 카드는 404(있는지도 알리지 않음).

## 9. 알림 받는 사람

| 사건 | 받는 사람(하는 사람 자신은 뺌) | 제목(예) |
|---|---|---|
| 신청 | 담당(배정된 사람) — 없으면 첫 단계 책임 역할의 사람 모두 | 새 신청 · 영업-12 가나정밀(가상) · Process GPT Lite |
| 단계 이동 | 담당 · 신청한 사람 · 그 카드에서 말한 사람 · 새 단계 책임 역할 | 영업-12 → 견적 |
| 메시지 | 담당 · 신청한 사람 · 그 카드에서 말한 사람 | 영업-12 · 정하윤: … |
| 질문(사람에게) | 넘긴 역할의 사람(없으면 담당) | 질문 · 영업-12 · … |
| 답 | 물은 사람 | 답 · 영업-12 · … |
| 승인 요청 | 관문 역할의 사람 | 승인 요청 · 영업-12 → 계약 |
| 승인 · 반려 | 요청한 사람 · 담당 | 승인됨 · 영업-12 → 계약 / 반려 · … |
| 담당 바뀜 | 새 담당 | 담당이 되었어요 · 영업-12 |

## 10. 질문 라우팅 — 스킬 `board-question`

- `skills/board-question/`: `SKILL.md`(기준 글) · `rules.json`(보기 · 문턱 · 길이) · `prompts/read.md`(판정 질문) · `prompts/answer.md`(AI 답 쓰기) · `prompts/route.md`(넘길 역할 고르기) · 영어 판.
  서버는 `skillPack('board-question')` 으로 읽는다 — 회사 판이 있으면 그것.
- 판정 1(`judge`): 보기 `ai`(보드 안내와 이 건의 기록만 읽으면 답이 나온다) · `person`(사람이 정하거나 확인해야 한다 — 결정 · 약속 · 할인 승인 · 이 건 밖의 사실).
  `ai` 확률이 `minAi`(0.7) 이상이면 AI 가 답한다.
- AI 답(`chat` JSON): `{found, answer, basis}`. `found=false` 면(안내 · 기록에 없음) 사람에게 넘긴다. 답 사건에 근거(안내의 줄 · 기록의 사건)를 남긴다.
- 판정 2(`judge`): 넘길 역할 — 보기 = 보드의 역할(이름 · 한 줄 설명) + `owner`(카드 담당). 0.5 이상이면 그 역할, 아니면 담당.
- 모델이 없거나 판정이 실패하면 담당에게 넘긴다(평소 길). 사람 말을 정규식 · 낱말로 읽지 않는다(U1).
- 모델 호출은 질문을 저장한 뒤 트랜잭션 밖에서 한다. 질문 사건의 `data.routing` 에 진행을 적어 두고(`reading` → `ai` / `person`), 서버가 중간에 내려가
  `reading` 으로 2분 넘게 남은 질문은 다음에 그 카드를 열 때 담당에게 넘긴다(상태는 DB — C4).

## 11. 영업 관리 예제(템플릿 `sales`)

- 단계(열): 리드(lead) → 상담 · 요구 파악(discovery) → 제안 · 데모(proposal) → 견적(quote) → 계약(contract, **승인 관문: 영업 팀장**) → 인도 · 종결(won, 닫힘)
  · 실패(lost, 닫힘 — **까닭 필수**). 견적 단계로 들어가려면 「견적 금액」, 계약은 「계약 예정일」이 있어야 한다.
- 역할: 영업 담당(sales — 리드 · 상담 · 제안 · 견적 · 인도 책임), 영업 팀장(lead — 계약 승인 · 할인 판단), 프리세일즈(presales — 제안 · 데모 책임).
- 신청 양식: 회사명* · 담당자 이름* · 연락처(이메일) · 관심 제품*(고르기) · 예상 규모(만 원, 숫자) · 알게 된 경로(고르기) · 요청 내용(긴 글). 제목 = 「회사명 · 관심 제품」.
- 보드 안내(AI 가 읽음): 할인 한도(팀장 승인 없이 10%까지), 견적 유효 기간(30일), 데모 준비 기간, 계약서 양식 위치 — 모두 지어낸 규칙이며 「(가상)」.
- 보기: 「참여자만」, 신청: 「팀 모두」(누구나 리드를 넣고, 넣은 사람은 자기 건을 본다).
- 예제 건(가상) 6개: 단계마다 고르게(가나정밀(가상) · 다온물류(가상) · 라온식품(가상) · 마루건설(가상) · 바다전자(가상) · 사랑의원(가상)).
  카드의 회사 · 사람 이름은 모두 지어낸 것이다.

## 12. 휴대폰 · 어두운 화면 · 영어

- 390 폭: 보드 머리 두 줄(이름 · 숫자 줄), 열은 `calc(100vw - 48px)` 폭으로 옆으로 넘김(scroll-snap), 카드 서랍 · 신청 서랍은 전체 화면.
  끌어 옮기기는 없고 서랍의 「단계 옮기기」 고르기.
- 어두운 화면: `base.css` 변수만 쓴다(`--text-*` · `--field-bg` · `--regular-solid-bg` · `--hairline`). 단계 색은 테두리 · 점에만.
- 영어: 화면 글은 `ko-en.json` 에 이 기능의 키만 더한다. 서버 글은 `L()`. 템플릿은 한 · 영 두 판(만들 때의 화면 언어로).
  보드 · 카드의 사람이 쓴 글은 번역하지 않는다(`data-no-i18n`).

## 13. 여러 사용자 · 여러 대(헌법 C4)

- 진실은 DB 한 곳. 서버 메모리에 두는 것은 없다(질문 판정의 진행도 사건 행에).
- 동시에 같은 카드를 옮기면: `update … where id=$1 and stage=$from` 으로 앞 상태를 확인하고, 이미 바뀌었으면 409 `stale`(화면은 다시 읽음).
- 승인 요청 중복: 부분 고유 색인. 승인과 이동은 한 트랜잭션.
- 실시간 `emit` 은 이 서버에 붙은 화면에만 간다(기존 `bus.js` 와 같은 한계). 다른 서버에 붙은 화면은 알림 행(`feedOnce`)과 화면의 30초 다시 읽기로 따라온다.

## 14. 고르지 않은 안

| 안 | 고르지 않은 까닭 |
|---|---|
| B1. Classic 정의의 인스턴스를 카드로(열 = 정의의 활동, 이동 = 할 일 제출) | 옮기기가 「지금 단계 제출」 하나뿐이고 다음 단계는 엔진이 정한다(뒤로 · 「실패」로 옮길 수 없음). 신청 · 진행이 completion · 폴링 · 모델에 걸려 시험이 흔들린다. 영업 템플릿을 넣으려면 `proc_def` · `form_def` 에 써야 한다(C8). 다만 **읽기 보드**(정의의 인스턴스를 활동별로 보기)는 값싸므로 후속 후보(§15). |
| B2. 카드마다 팀 메신저 방(`chat_rooms`) | 메신저 목록이 카드 수만큼 늘고, 질문 · 답 · 승인을 종류로 나눌 수 없다. 방 참여자 관리가 보드 권한과 두 벌이 된다. |
| B3. 루틴의 사람마다 인스턴스 대화(`instanceThread`) | 같은 카드를 보는 사람끼리 말이 보이지 않는다. |
| B4. 프로세스 지도 엔진(mapengine)으로 실행 | 회사 그래프(Ontological)가 있어야 하고, 지도에서 찾은 흐름을 따른다 — 사람이 정한 단계의 보드와 목적이 다르다. |
| B5. 질문 분류를 낱말 규칙(「할인」이면 팀장) | 헌법 U1 위반. 회사마다 기준이 달라 스킬 글로 고치게 했다. |

## 15. 시험 계획

- 단위(`server/test/boards-rules.test.js`): 양식 검증 · 제목 만들기 · 권한 표 · 전이 규칙(관문 · 필수 칸 · 실패 까닭 · 닫힌 카드) · 배정 · 받는 사람 · 상태 어휘와 SQL CHECK 대조 · 템플릿 모양.
- 서버(`server/test/boards.integration.test.js`, 개발 DB · 시험 회사): 신청 → 카드 · 번호 · 알림 행, 옮기기 409(관문 · 필수 칸 · stale), 승인 → 이동 한 트랜잭션,
  볼 수 없는 카드 404, 질문 라우팅(가짜 판정: ai · person · 모델 없음 → 담당).
- 화면(Playwright `e2e/tests/feature/process-board.spec.js`, 자기 스택 · 가짜 모델):
  F-PB-01 보드 만들기(템플릿 · 예제) → 칸반(1280 밝게) · F-PB-02 신청 → 카드 생김 · 담당 알림 · F-PB-03 카드 대화 · 질문(AI 답 · 사람에게) ·
  F-PB-04 승인 요청 → 승인 → 계약으로 이동 → 다른 사용자 Home 알림 · F-PB-05 휴대폰 390 어둡게(칸반 · 서랍 · 옮기기) · F-PB-06 권한(참여자 아님 → 자기 건만).
  사진은 이 change 의 `e2e/` 에 1280 · 390, 밝게 · 어둡게.
- 실제 모델 평가(질문 라우팅 정확도): 평가 묶음 `server/eval/boardQuestion/cases.json` 과 명령만 준비하고, 실행은 오케스트레이터가 한다.

## 16. 남은 것 · 후속(이 change 밖)

- 단계에 정식 프로세스 잇기(단계에 들어가면 Classic 정의 시작 · 끝나면 다음 단계로), Classic 정의의 **읽기 보드**.
- 보드 편집 화면(단계 · 양식 · 역할을 화면에서 고치기) — 이번에는 템플릿 · 빈 보드 + API(`PUT /boards/:id`)까지.
- 카드 기한 · 늦음 표시, 보드 숫자의 기간 거르기, 내보내기.
- 카드 대화의 파일 첨부(지금은 글만).
