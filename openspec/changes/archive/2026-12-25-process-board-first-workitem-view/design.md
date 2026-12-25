# ADR: 「프로세스」 탭은 보드부터 · 카드 = 지금 단계 업무 화면(앞 단계 산출물 탭 + 승인 · 피드백 · 질문 · 버림) · 건은 프로젝트 하나에

- 상태: 제안 · 2026-12-25
- 결정 기록: 이 문서의 D1~D11(별도 D-MMDD-NN 없음 — PO 녹화 12-25 08:22 · 대시보드 피드백 12-25)
- 스펙: `openspec/specs/process-board` 「카드는 진행 상태만 보이고 누르면 기존 인스턴스 화면을 연다」(바뀜) 외 추가 7, `openspec/specs/top-tabs` 「「프로세스」 탭은 프로세스 보드 목록을 연다」(이름 · 내용 바뀜) 외 바뀜 2, `openspec/specs/left-list-width` 바뀜 1
- 설계 노트: 이 문서(따로 없음)
- PR: uengine-oss/process-gpt-lite (이 가지 `feat/process-board-first-workitem-view`)
- 작업 보드: change `process-board-first-workitem-view`

## Context

- PO 가 휴대폰으로 「프로세스」 탭 · 보드 · 인스턴스 화면을 6분 44초 동안 짚으며 검토했다(proposal 「요청」). 지적은 다섯이다: ① 탭을 누르면 지도가 먼저 나온다 — 지도는 마이닝 · 분석 때만 쓰니 보드가 먼저여야 한다 ② 보드 목록은 진행 중인 건이 많은 것부터 ③ 카드를 누르면 건 전체(인스턴스 화면)가 아니라 지금 단계에서 할 일(지시 · 완료 기준 · 에이전트 초안 · 승인)이 보여야 한다 ④ 녹화 속 건은 「비용 분석」 367일째인데 다음 「비용 초과 여부 확인」이 시작되지 않았다 — 왜인지 보이지 않는다 ⑤ 건들이 어느 프로젝트에 매달리는지 묶음이 있으면 좋겠다. 덧붙여 보드 카드에 Classic 변환기의 자리표시 「process.description」이 그대로 보이고, 인스턴스 화면이 열릴 때 3~4초 빈 화면이었다.
- 같은 날 PO 대시보드 피드백: 소프트웨어 공장 change 보드처럼 앞 단계 산출물은 탭으로, 승인 · 피드백 보내기 · 버림 · 질문하기 단추로.
- 이미 있던 것: 보드(process-kanban-sales-example — 엔진이 남긴 현재 단계 배열로 열을 정함), 인스턴스 화면(단계 · 양식 · 대화 · 「다시 시도」), 엔진 제출(completion `/complete`), Classic 에이전트 피드백(`todolist.feedback` · `FB_REQUESTED`)과 인스턴스 삭제(`is_deleted`), Lite 프로젝트(`pro_threads` kind project · 구성원).

## Goals / Non-Goals

**Goals:**
- 「프로세스」 탭 → 보드 목록(진행 많은 순) → 보드 → 카드 → 그 단계의 업무 화면까지 세 번 누름.
- 업무 화면에서 지시 · 초안 · 완료 기준 · 출력과 앞 단계 산출물을 탭으로 보고, 승인 · 피드백 · 질문 · 버림을 그 자리에서.
- 사람이 할 일이 없는 단계는 까닭(엔진의 칸만 읽음)과 할 수 있는 일(다시 진행 · 다시 시도 · 알리기).
- 건을 Lite 프로젝트 하나에 묶고 보드를 프로젝트로 거름.
- 실행 방식은 그대로 — 건을 움직이는 것은 엔진의 제출 · 다시 제출뿐(process-board 「보드는 실행 방식을 새로 만들지 않는다」).

**Non-Goals:**
- 앞 단계로 되돌리는 재작업(Classic `/rework-complete`) — 「PO 가 고를 것」 2.
- 프로젝트로 보는 권한 넓히기 — 「PO 가 고를 것」 1.
- Home 카드 · 알림의 열기 경로 바꾸기 · BriefCard · A2UI 단계 화면을 업무 화면에 넣기.
- 지도 건(지도에서 바로 도는 건 · 지도가 만든 스냅샷 정의로 도는 건)의 업무 화면 — 그 건은 지도의 「진행」으로 움직인다(D12). 지도 프로세스의 보드와 보드의 칸반 ↔ BPMN(단계마다 건수 열지도) 보기는 PO 12-25 피드백으로 후속 change `process-board-map-bpmn` 에서 한다.

## Decisions

갈래 A(곧바로 구현 · 설계는 구현에 맞춰 역으로). PO 녹화(12-25 08:22, 6:44)의 「안을 먼저 만들어 보고 자유롭게 구현해 보고 나한테 알려줘」와 12-20 「기본적인 상식으로 일단 쭉 진행해」에 따라, proposal 「확인할 것」을 상식적인 추천안으로 정하고 결정마다 까닭을 남긴다(아래 「위임 판단」). 같은 날 PO 피드백(대시보드 12-25 「소프트웨어 공장 UI 처럼 … 기존 단계의 산출물들이 탭으로 … 승인, 피드백보내기, 버림 … 질문 던지기」)으로 업무 화면의 배치를 탭 + 단추 줄로 다시 정했다(D8).

### 한눈에

```mermaid
flowchart LR
  tab["「프로세스」 탭"] --> hub["/boards — 보드 목록<br/>진행 중 많은 순 · 최근 움직임"]
  hub -->|작은 링크| map["/process-map 회사 프로세스 지도"]
  hub -->|작은 링크| list["/routines 진행 중인 건 목록"]
  hub --> board["/boards/&lt;정의&gt; — 칸반 · 병목 · 일괄 처리"]
  board -->|열린 카드| work["/routines/&lt;건&gt;/work?step=&lt;열&gt;<br/>지금 단계 업무 화면"]
  board -->|끝난 카드| inst["/routines/&lt;건&gt; 건 전체 화면"]
  work -->|「건 전체 보기 →」| inst
  inst -->|「지금 단계 업무 화면 →」| work
  proj["/projects/&lt;id&gt; 프로젝트"] -->|「프로세스 N건 → 보드」| boardp["/boards…?project=&lt;id&gt;"]
```

### D1 「프로세스」 탭 = 보드 목록
- 탭은 늘 `/boards`(TopBar `go('routine')`). 지도는 보드 머리의 작은 링크 「프로세스 지도 →」(Ontological 을 쓰는 회사만 — `me.ontology !== false`), 그 옆에 「진행 중인 건 목록 →」(`/routines`, 지도 없는 회사의 옛 기본이던 목록).
- 까닭: 녹화 0:00~0:39 「얘가 디폴트가 아니고 … 역전이 돼야 돼」. Ontological 이 없는 회사도 보드는 정의만 있으면 보이니 갈래를 둘 까닭이 없다.
- 고르지 않은 안: 회사마다 기본 탭을 설정으로 — 설정을 늘릴 근거가 없다([[settings-to-manuals]]).

### D2 보드 목록 순서 — 진행 중 많은 순 → 최근 움직임 → 정의 순서
- 서버 `listBoards` 가 정의마다 진행 중 · 내 차례 · 건수 · `last`(진행 중인 건의 가장 최근 `updated_at`)를 세고 `rules.hubOrder` 로 정렬. 카드에 「최근 움직임 N 전」.
- 세는 건은 그 사람이 보는 건(INVOLVED — 인스턴스 화면 규칙)이라 사람마다 순서가 다를 수 있다(관리자는 회사 전체).
- 고르지 않은 안: 최근 움직임 먼저 — 녹화 「진행 중인 건들이 많은 것 위주로」.

### D3 「process.description」은 설명이 아니다
- Classic BPMN 변환기는 `definition.description` 에 자리표시 `'process.description'` 을 늘 쓰고 실제 글은 `shortDescription`(글 또는 `{text}`)에 둔다. `processes.describe(column, def)` 가 열 설명 → 정의 설명 → shortDescription 순으로 고르고 자리표시는 빈 것으로 본다. 보드 목록 · 정의 읽기 모두 이것을 쓴다.
- 고르지 않은 안: Classic 변환기가 자리표시를 쓰지 않게 고치기 — 본판(process-gpt) 쪽 변경이고 이미 저장된 정의에는 자리표시가 그대로 남는다.

### D4 지금 단계 업무 화면 — 경로 · 데이터 · 제출
- 경로 `/routines/<건>/work?step=<열>` — MainView 안에서 그 건의 대화(인스턴스 화면의 것과 같은 방)를 아래에 두고, 머리 자리에 `WorkPanel`(InstanceHeader 대신). 지도에서 바로 도는 건은 건 전체 화면으로 돌린다.
- 고르지 않은 안: 보드 안의 새 상세 창 + 새 대화 — process-board 「보드는 새 상세 화면이나 새 대화를 두지 않는다」. 그 건의 대화 · 인스턴스 데이터를 그대로 쓰면 「건 전체 보기」로 곧바로 넘어가고 대화 기록도 하나다.
- 한 번의 읽기 `GET /api/work/<건>?step=` → `{instance, work}`. `instance` 는 인스턴스 화면이 읽는 꼴 그대로(대화 · 「건 전체 보기」가 곧바로 열림), `work` 는 그 단계:

| 칸 | 어디서 |
|---|---|
| step(이름 · 역할 · 설명 · 지시) | 정의(`getDefinition` steps — instruction 을 새로 내보냄) |
| 어느 단계 | 고른 열 → 내 차례 단계 → 첫 현재 단계(`pickStep`, 병렬은 단계 알약으로 바꿈) |
| todoId · state(mine · view · closed · map) | 가장 최근 할 일(`newestTodo`) · `isMyStep`(인스턴스 화면 · Home 카드와 같음) |
| draft · values · checkpoints · 판단 | `todolist.draft` 를 양식 칸만(`draftOf`), 체크포인트는 정의의 것, 에이전트 판단은 `checkResultOf`(TodoCard 와 같음) |
| history(앞 단계 산출물) | 그 건의 낸 할 일마다 하나 — 다시 돈 단계는 마지막 것, 최근 것부터, 양식의 칸 이름 · 순서(`historyOf`) |
| reason · actions | `explain` · `actionsFor`(D5) |
| feedback · agentWrites · drafting | `todolist.feedback` · `agent_mode` · `draft_status`(D8) |
| project · linkedElsewhere | `pro_instance_projects`(D7) |
| canDiscard | 관리자 또는 지금 그 건의 단계를 맡은 사람(D8) |

- 제출(승인)은 인스턴스 화면의 것 그대로: `POST /api/todos/:id/submit` → `engine.submitTodo` → completion `/complete`(task_id) → 엔진이 다음 단계로. 체크포인트는 TodoCard 처럼 모두 체크해야 내고(`uncheckedOf` · `withChecked` → `checkpointsChecked`), 서버는 막지 않는다(Classic 과 같음).
- 결정 단추: 양식에 고르기 칸이 있으면 그 보기(예: 승인 · 다시 분석 — 보드 일괄 처리와 같은 `choicesOf`)가 단추가 되고 그 칸은 양식에서 숨긴다. 없으면 「승인」 하나. 단추의 뜻은 양식이 정한다 — 화면이 보기의 낱말을 읽어 「승인」을 고르지 않는다([[no-regex-hardcode-use-skills]]).

```mermaid
sequenceDiagram
  participant P as 사람(휴대폰)
  participant W as WorkPanel
  participant B as BFF /api
  participant E as completion(엔진)
  P->>W: 보드 카드
  W->>B: GET /work/<건>?step=a_review
  B-->>W: instance + work(지시 · 초안 · 탭 · 체크포인트 · 양식)
  P->>W: 탭으로 앞 단계 산출물 검토 · 체크 · 고치기
  P->>W: 「승인」
  W->>B: POST /todos/<할 일>/submit {values + checkpointsChecked}
  B->>E: /complete (task_id)
  E-->>B: 다음 단계(팀 공유)
  W->>B: GET /work/<건> (다시 읽기)
```

### D5 멈춘 건 — 까닭과 할 수 있는 일
녹화 속 건: 보드엔 「비용 분석」 367일째, 인스턴스 화면엔 다음 「비용 초과 여부 확인」이 시작 안 됨. 그 단계의 할 일은 끝났는데(DONE) 엔진이 다음으로 옮기지 않은 것이다. 까닭은 엔진의 칸과 정의의 화살표로만 읽는다(`explain`).
- 끝난 할 일(DONE) · 오래된 제출(SUBMITTED, 10분 넘게)뿐 아니라 취소된 할 일(CANCELLED)이 마지막이고 열린 것이 없어도 「다음 단계로 넘어가지 못했어요」다. 다만 취소된 단계는 누가 일부러 멈춘 것이라 그 값을 엔진에 다시 넘기는 「다시 진행」은 두지 않고 「관리자에게 알리기」만 둔다(spec-check B4-2).

```mermaid
flowchart TD
  s{건이 끝났나} -->|예| closed[끝난 건]
  s -->|아니요| m{내가 낼 할 일인가} -->|예| mine[내 차례 — 업무 화면]
  m -->|아니요| t{그 단계의 할 일} -->|없음| nt{현재 단계 배열에 있나} -->|예| no_todo[할 일 없음] & nt -->|아니요| nr[아직 안 옴]
  t -->|지도가 잡아 둠| held[지도에서 「진행」 기다림]
  t -->|SUBMITTED 10분 안| sub[제출됨 — 엔진이 받는 중]
  t -->|DONE · 오래된 SUBMITTED| o{다른 열린 할 일} -->|있음| wait[함께 진행 중인 단계를 기다림]
  o -->|없음| na[다음으로 못 넘어감 ★녹화의 건]
  t -->|에이전트 단계| a{draft_status} -->|FAILED| af[에이전트 멈춤] 
  a -->|작업자가 잡음| ar[하는 중]
  a -->|아무도 안 잡음| aq[에이전트 기다림]
  t -->|사람 단계| others[다른 사람의 차례]
```

| 까닭 | 단추 | 누가 | 하는 일 |
|---|---|---|---|
| not_advanced | 「다시 진행」 | 관리자 · 그 단계의 사람 · 참여자 | 그 단계가 낸 값 그대로 엔진에 다시 제출(`engine.resubmitTodo` — completion `/complete` task_id) → 엔진이 다음부터 |
| agent_failed | 「다시 시도」 | 볼 수 있는 사람 | 기존 `POST /todos/:id/retry`(stepRetry — 인스턴스 화면의 것) |
| not_advanced · no_todo · agent_queued · agent_failed | 「관리자에게 알리기」 | 관리자가 아닌 사람 | 관리자마다 Home 카드(`notifyUser once` — 두 번 눌러도 한 번), 업무 화면으로 열림 |

- 「다시 진행」은 서버가 다시 읽어 지금도 not_advanced 일 때만 한다(409 `not_stuck`). 지도 건은 하지 않는다.
- 고르지 않은 안: 엔진 대신 Lite 가 다음 할 일을 직접 만들기 — 엔진의 갈림길 판단을 Lite 가 흉내 내게 된다. 다시 제출은 엔진이 원래 하는 일 그대로다.

### D6 인스턴스 화면이 3~4초 비던 것
- 서버: `getInstance` 가 단계의 양식을 하나씩 읽던 것을 한꺼번에(`Promise.all`), `/instances/:id` 의 폴더 · 로컬 실행 · 대화 방 읽기도 한꺼번에.
- 화면: 앱의 첫 읽기(boot)가 끝나기 전부터 「프로세스 여는 중…」(이전엔 `ready` 뒤에만), 링크로 열면 건 읽기를 boot 와 나란히 먼저 시작(`app.prefetch` — 열 때 그것을 받아 씀), 두 번째부터의 boot 는 바로 돌아오고 새로 읽기는 뒤에서.
- 고르지 않은 안: 건 화면만 따로 그리는 가벼운 길(boot 없이) — 같은 화면을 두 벌로 두게 되고 로그인 · 언어 · 테마 같은 boot 의 결과가 늦게 바뀐다.

### D7 건 ↔ 프로젝트 묶음
- Lite 테이블 `pro_instance_projects(tenant_id, proc_inst_id, thread_id → pro_threads on delete cascade, linked_by, how 'started'|'manual', linked_at)`, 키 `(tenant_id, proc_inst_id)` — **한 건은 한 프로젝트에만**. SQL `server/sql/094_instance_projects.sql`(+ verify). RLS 켬 · anon · authenticated 권한 없음(BFF 만).
- 묶이는 때: ① 프로젝트 방에서 시작(시작 카드의 메시지가 프로젝트 방에 있거나 `projectId` 를 줌 — `linkStarted`, 묶기 실패가 시작을 막지 않음) ② 업무 화면 「프로젝트에 묶기」(내가 들어가 있는 프로젝트만 — owner 또는 accepted member, `projectMembers.projectFor`). 풀기는 그 프로젝트 사람 또는 관리자.
- 거르기: `GET /boards?project=` · `GET /boards/:def?project=`(그 프로젝트 사람만 — 아니면 404 `no_project`). 보드에 「모든 프로젝트」 고르기, 프로젝트 화면 머리에 「프로세스 N건 · 진행 중 M건 → 보드」(정의 하나면 그 보드로).
- 프로젝트 이름은 그 프로젝트 사람에게만 보인다(카드 · 업무 화면). 묶었다고 건을 볼 수 있는 사람이 늘지 않는다 — 보는 규칙은 인스턴스 화면의 것 그대로(INVOLVED · canSeeInstance).
- 풀기와 **다른 프로젝트로 옮기기**는 모두 지금 묶인 프로젝트의 사람(또는 관리자)만 한다(403 `not_member`) — 다른 사람의 묶음을 자기 프로젝트로 덮어쓰지 못하게(spec-check B4-1).
- 이미 있던 「폴더 있는 프로젝트에서 시작한 건」 기록(`pro_thread_folders.instances` — 그 건의 에이전트 단계가 프로젝트 폴더의 변형에서 일하게 하는 작업 폴더 연결)과는 역할이 다르다: 그것은 「어디서 일하나」(폴더가 있는 프로젝트 · 시작 때만), 이것은 「어느 프로젝트의 건인가」(모든 프로젝트 · 손으로 바꿈). 시작 때는 둘 다 쓰고, 손으로 묶고 풀어도 작업 폴더 연결은 바꾸지 않는다 — 이미 돌고 있는 에이전트 단계의 작업 폴더를 중간에 옮기지 않기 위해서다. 그래서 그 기록을 다시 쓰지 않고 새 테이블을 두었다(폴더 없는 프로젝트 · 손으로 묶기 · 회사 키 · 한 건 한 프로젝트를 그 배열로는 나타낼 수 없다).
- 고르지 않은 안: Classic `bpm_proc_inst.project_id`(uuid) — Classic 의 프로젝트(별도 테이블)를 가리키는 칸이라 Lite 프로젝트(`pro_threads`)를 넣으면 Classic 화면이 깨질 수 있고, 엔진이 그 칸을 덮어쓸 수도 있다. 여러 프로젝트에 한 건 — 녹화는 「프로세스의 묶음이 어떤 프로젝트에 매달린다」(하나), 필요해지면 키만 바꾸면 된다.

```mermaid
erDiagram
  pro_threads ||--o{ pro_instance_projects : "kind=project"
  bpm_proc_inst ||--o| pro_instance_projects : "건 하나 = 프로젝트 하나"
  pro_instance_projects {
    text tenant_id PK
    text proc_inst_id PK
    uuid thread_id FK
    uuid linked_by
    text how "started | manual"
    timestamptz linked_at
  }
```

### D8 업무 화면 배치 = 앞 단계 산출물 탭 + 단추 줄(PO 피드백 12-25)
소프트웨어 공장 change 보드의 카드 자세히(`change-board/dashboard/app.js` — 「문서」 탭 `docsBox`: 줄 하나로 옆으로 넘기는 탭 · 밑줄, 「검수 · 피드백」 `actsBox`: Accept · 피드백 보내기(글 칸이 열림) · 보류 · 버림(확인 창), 「질문하기 — 답만 받아요 · 재작업 아님」 `cqBox`)를 본떴다.

- **탭**: 맨 앞 「지금 · <단계>」(지시 · 에이전트 초안 · 보낸 피드백 · 완료 기준 · 출력), 그 뒤로 앞 단계마다 탭 하나(최근 것부터 — 이 단계가 바로 읽는 것이 앞). 탭은 화살표 키로도 옮긴다. 「지금」 패널은 `v-show` 라 다른 탭을 보는 동안에도 쓰던 출력이 남는다. 스케치의 「Input files」 줄(이전 안의 입력 칩)은 탭으로 바뀌었다.
- **단추 줄**(탭 아래 — 어느 탭을 보든 같은 자리):

| 단추 | 하는 일 | 이미 있던 것 |
|---|---|---|
| 승인 / 단계의 보기(승인 · 다시 분석) | 출력을 내고 엔진이 다음으로 | 엔진 제출(D4) — 다시 분석처럼 되돌리는 보기는 정의의 갈림길이 되돌림(프로세스 자신의 재작업) |
| 피드백 보내기 | 글을 적어 출력을 다시 쓰게 함 | 이 단계를 엔진의 에이전트가 쓰면(agent_mode DRAFT · COMPLETE) **Classic 에이전트 피드백** — `todolist.feedback` 에 `{time, content, user_id}` 를 덧붙이고 `draft_status='FB_REQUESTED'`(process-gpt AgentMonitor 와 같음) → 에이전트 작업자가 다시 잡아(process-gpt-agent-sdk `fetch_pending_task`) 그 글을 「재작업 요청 — 피드백」으로 다시 씀(deepagents executor) → 다시 쓴 초안이 오면 화면이 출력에 채움. 에이전트가 없는 단계는 대화의 모델이 출력을 고침(아래 대화와 같은 `redraft`). 작업자가 지금 쓰는 중이면 409 `drafting`(두 작업자가 같이 잡지 않게) |
| 질문하기 | 답만 — 아무것도 바뀌지 않음 | 새로 만든 가장 작은 것: `POST /work/<건>/ask` — 모델이 단계(지시 · 체크포인트 · 까닭 · 담당) · 출력 · 앞 단계 산출물을 읽고 세 문장 안팎으로 답, 두 줄이 건의 대화에. 볼 수 있는 사람이면 누구나 |
| 버림 | 확인 창 · 까닭(선택) → 건을 멈추고 치움 | **Classic 인스턴스 삭제**(ProcessGPTBackend `deleteInstance` — `is_deleted` · `deleted_at`, Classic 휴지통에서 되살림) + Lite 가 옮긴 건을 멈출 때 쓰는 열린 할 일 취소(`enums.cancelSet`) — 에이전트가 버린 건을 계속 돌지 않고 Home 카드가 남지 않게. 관리자 또는 지금 그 건의 단계를 맡은 사람만, 끝난 건 · 지도 건은 아님 |

- 아래 대화는 그대로: 내 차례이고 양식이 있으면 대화창의 말은 출력 고치기(`redraft`, 「출력을 어떻게 고칠지 에이전트에게 말하기」), 아니면 그 건에 대해 묻기(인스턴스 화면 대화와 같음).
- 휴대폰에서 단추는 두 칸씩(바뀐 change 보드와 같음), PC 에서는 넓이에 맞춰 한 줄로 늘어서고 칸이 모자라면 다음 줄로 넘긴다(보기가 둘인 단계는 단추가 다섯이라 1280 화면의 업무 칸에서 두 줄 — 단추마다 작은 설명 글이 있어 좁히지 않음).
- 승인 뒤 「「승인」으로 냈어요 · 보드로 →」는 단추 줄 위에 남는다 — 엔진이 다음 단계를 열어 화면이 다시 읽혀(5초 · `process` 알림) 내 차례가 아니게 되어도. 처음에는 출력 칸 안에 있어 다시 읽히자마자 사라졌다(시연 녹화가 찾음 — F-WI-05).
- 고르지 않은 안: ① 오른쪽 아이콘 패널 · 펼친 목록(proposal 원안의 산출물 배치) — PO 피드백이 탭으로 바꿈. ② 피드백을 언제나 Lite 모델로 다시 쓰기 — 에이전트가 쓰는 단계의 초안은 엔진의 작업자가 쓰므로, Classic 의 피드백 길을 따라야 두 쪽이 같은 초안을 다투지 않는다. ③ 버림을 Lite 만의 「숨김」 칸으로 — Classic 목록 · 휴지통과 어긋난다.

```mermaid
flowchart TB
  subgraph WP[WorkPanel]
    H[머리: 단계 이름 · 역할 · 담당 · N째 · 건 전체 보기 · 프로젝트]
    T["탭: ●지금 · 담당자 확인 | 비용 분석 | 비용 수집 | 점검 요청"]
    N["지금: 지시 · 에이전트 초안 · 보낸 피드백 · 완료 기준 · 출력(양식)"]
    X["앞 단계: 그 단계가 낸 값(칸 이름 · 파일)"]
    A["단추 줄: [승인|다시 분석] [피드백 보내기] [질문하기] [버림]"]
  end
  C[아래: 그 건의 대화 — 내 차례면 출력 고치기]
  H --> T --> N & X --> A --> C
```

```mermaid
sequenceDiagram
  participant P as 사람
  participant W as WorkPanel
  participant B as BFF
  participant DB as todolist
  participant AG as 에이전트 작업자(deepagents)
  P->>W: 피드백 보내기 「절감 방안을 금액과 함께」
  W->>B: POST /work/todos/<id>/feedback
  B->>DB: feedback ‖ {time, content, user_id}, draft_status=FB_REQUESTED
  B-->>W: via agent
  W-->>P: 「에이전트가 초안을 쓰는 중」 (단추 잠김)
  AG->>DB: fetch_pending_task (FB_REQUESTED) → 다시 씀 → draft · COMPLETED
  W->>B: GET /work/<건> (5초마다)
  B-->>W: drafting=false, 새 초안
  W-->>P: 「다시 쓴 초안을 출력에 채웠어요」
```

### D9 버린 건은 읽기만(spec-check A2-1)
- 버린 건(`is_deleted`)을 주소 · 뒤로 가기로 다시 열면 업무 화면은 「버린 건이에요 — N 전에 버렸어요」와 앞 단계 탭만 보이고 단추(다시 진행 · 알리기 · 버림)는 없다. 서버도 다시 진행 · 피드백 · 출력 고치기 · 알리기 · 다시 버림 · 프로젝트 묶기를 409 `discarded` 로 거절한다 — 취소된 할 일이 「다음으로 못 넘어감」으로 읽혀 엔진에 다시 넘어가지 않게. 질문하기는 읽기라 그대로 된다.
- 되살리기는 Classic 휴지통의 몫이다(Lite 에는 두지 않음).

### D10 병렬 건의 단추는 그 할 일의 단계로(spec-check B4-2)
- 피드백 · 출력 고치기 · 다시 진행은 요청한 할 일의 단계로 다시 읽어 판단하고, 알리기는 화면이 보던 단계를 함께 보낸다. 한 사람이 병렬 두 단계를 다 맡아도 둘째 단계에서 `not_yours` 가 나지 않는다.

### D11 사람이 내는 제출은 서버가 맡은 사람인지 본다(spec-check B4-1)
- 업무 화면의 승인은 인스턴스 화면 · 채팅 카드와 같은 `POST /api/todos/<할 일>/submit` 이다. 지도 건의 단계는 원래 맡은 사람만 냈지만(입력 화면 갈래의 assertAssignee), 정의 건은 화면이 단추를 감출 뿐 서버가 보지 않았다. 이 경로에 「그 할 일의 user_id 에 이 사람(id · 이메일)이 있는가」와 「버린 건이 아닌가」를 더했다(403 · 409 `discarded`). 엔진을 직접 부르는 서버 안의 길(지도의 단계 규칙 · 구매 시나리오 · Home 카드의 고르기 · 보드 일괄 처리 — 저마다 이미 그 사람의 할 일인지 보거나 대신 내는 주체가 정해져 있음)은 바꾸지 않았다.
- 고르지 않은 안: `engine.submitTodo` 안에서 막기 — 단계 규칙처럼 「누구를 대신해」 내는 서버 안의 길까지 막힌다.

### D12 지도가 돌리는 건은 업무 화면을 열지 않는다(spec-check 3회차 B4-1)
- 지도에서 바로 도는 건(`onto-map.…` — 정의 없음)뿐 아니라 지도가 만든 스냅샷 정의(`onto_…`, `classic.js isMapSnapshot`)로 도는 건도 지도 건으로 본다. 업무 화면은 인스턴스 화면으로 돌아가고, 인스턴스 화면에 「지금 단계 업무 화면 →」을 두지 않으며, 서버는 버림을 409 `map` 으로, 다시 제출(`engine.resubmitTodo`)을 409 로 거절한다. 그 건은 지도의 옮기기 · 되감기가 새 스냅샷으로 잇기 때문에, Lite 가 같은 값을 엔진에 다시 넘기거나 Classic 처럼 지우면 지도의 건(`pro_po_cases`)과 어긋난다.
- 보드는 지금처럼 저장한 것이 없다: 열은 볼 때마다 정의의 단계(`columnsOf`), 카드는 엔진의 칸(`current_activity_ids` · 할 일)이다. 보드만의 메타데이터 · 동기화는 없고, 이 change 가 더한 테이블은 건 ↔ 프로젝트 묶음(094) 하나다. 지도 프로세스도 같은 방식(지도의 정의를 읽어 곧바로 열 · 카드)으로 보드를 갖는 것과 칸반 ↔ BPMN 전환은 후속 change `process-board-map-bpmn`(PO 12-25 피드백 — 「운영에 반영해」로 이 change 는 지금 범위로 반영).
- 고르지 않은 안: 스냅샷 건에도 업무 화면을 열고 승인 · 피드백만 두기 — 지도 건의 「다시 진행」 · 「버림」이 지도의 건 상태와 어긋나는 것을 이 change 에서 맞출 수 없다. 지도 엔진에 맞춘 업무 화면은 후속 change 에서 지도의 정의 · 엔진 상태로 함께 정한다.

## 재사용한 것(새로 만들지 않음)
- 엔진 시작 · 제출 · 다시 시도: `engine.submitTodo` · `startProcess` · `stepRetry`(그대로), 다시 제출만 `engine.resubmitTodo`(제출과 같은 completion 호출).
- 누구의 할 일 · 누가 보나: `isMyStep` · `canSeeInstance` · 보드 INVOLVED.
- 양식 · 고르기 · 체크포인트: `FormCard`(`bare` 만 더함 — 바닥 단추 없이, Enter 로 내지 않음) · `choicesOf` · `OntoCheckpoints` · `formal.js` 체크 함수들.
- 산출물 열기: `artifacts.js inApp/openOutput` · `DownloadButton`.
- 알림: `notifyUser(once)`. 대화: `store.addMessage`. 프로젝트 사람: `projectMembers`.
- Classic: 에이전트 피드백(`todolist.feedback` · `FB_REQUESTED`), 인스턴스 삭제(`is_deleted`) — 칸 · 값을 그대로 쓴다.
- 쓰지 않은 Classic 것: `/rework-complete`(앞 단계 재작업 — 아래 「남은 것」).

## 여러 사용자 · 여러 대([[design-principle-scale-out]])
- 상태는 모두 공유 DB(`todolist` · `bpm_proc_inst` · `pro_instance_projects` · `pro_messages` · `notifications`). BFF 메모리에는 「테이블 없음」 60초 기억(`projects.js`)과 엔진 감시 타이머(기존 `watchInstance`)뿐 — 어느 BFF 가 받아도 같다.
- 「다시 진행」 · 피드백은 서버가 다시 읽어 상태를 확인한 뒤 한다(두 사람이 같이 눌러도 엔진 제출은 completion 이 task_id 로 받는다 — 같은 단계를 두 번 내도 Classic 과 같은 동작). 피드백은 `status not in (DONE, SUBMITTED, CANCELLED)` 조건의 UPDATE 한 문장.
- 피드백의 UPDATE 는 「끝나지 않았고 · 작업자가 잡지 않았고 · 피드백이 기다리지 않을 때」만 바꾼다 — 두 사람이 같이 눌러도 한 번만 `FB_REQUESTED` 가 되고 나머지는 409 `drafting`.
- 무거운 일 없음(모델 한 번 — 출력 고치기 · 질문하기, 90 · 60초 제한, 답 길이 상한). 사람별 · 회사별 호출 상한은 따로 두지 않았다: 대화창의 한 턴과 같은 무게이고 같은 회사 게이트웨이(LiteLLM)의 상한 · 비용 관리를 그대로 받는다. 상한에 걸리거나 모델에 닿지 못하면 502 `model` 과 「잠시 뒤 다시」를 대화와 화면에 보인다. 늘릴 때(회사별 하루 한도 등)는 `/api/work/*/ask` · `redraft` 앞에 기존 QuotaGate 를 붙이면 된다.
- 버림은 한 문장(한 트랜잭션): 건에 `is_deleted` 를 적는 것과 열린 할 일 취소가 같이 되거나 둘 다 안 된다. 이미 버린 건이면 아무것도 바꾸지 않고 409 `discarded` — 두 사람이 같이 버려도 한 번.
- 프로젝트 옮기기 · 풀기는 서버가 확인한 묶음이 그대로일 때만 쓴다(`pro_instance_projects` 의 조건부 쓰기). 그사이 다른 사람이 바꿨으면 409 `moved` 「다시 열어 보세요」 — 나중 사람이 먼저 사람의 묶음을 덮지 않는다.
- 질문 · 피드백 · 버린 까닭이 남는 「건의 대화」는 그 사람의 대화다(인스턴스 화면 대화와 같음 — 사람마다 따로). 버린 사실 자체는 건(`is_deleted`)에 남아 모두에게 보인다.

## 그림

### 구조

```mermaid
classDiagram
  class BoardView["src/views/BoardView.vue"] {
    <<view>>
    hub · board · ?project=
  }
  class WorkPanel["src/components/board/WorkPanel.vue"] {
    <<component>>
    tabs(지금 + history)
    decide(option) · sendFeedback · sendAsk · discard · act(resend|retry|notify) · setProject
  }
  class MainView["src/views/MainView.vue"] {
    <<view>>
    /routines/:instId/work → WorkPanel + 그 건의 대화
  }
  class Routes["server/routes/boards.js"] {
    <<routes>>
    GET /work/:instId
    POST /work/todos/:id/(resend|redraft|feedback)
    POST /work/:instId/(ask|discard|notify)
    PUT /work/:instId/project
  }
  class Work["server/lib/boards/work.js"] {
    <<module>>
    workOf(user, instId, asked)
    resend · notifyStuck · setProject
    redraft · feedback · ask · discard
  }
  class WorkRules["server/lib/boards/workRules.js"] {
    <<rules>>
    pickStep · newestTodo · explain · actionsFor
    draftOf · historyOf · feedbackOf · canDiscard
  }
  class Projects["server/lib/boards/projects.js"] {
    <<module>>
    myProjects · linksOf · setLink · linkStarted
  }
  class Service["server/lib/boards/service.js"] {
    <<module>>
    listBoards(project) · getBoard(project)
  }
  class Engine["server/lib/engine.js"] {
    <<module>>
    submitTodo · resubmitTodo · instanceThread
  }
  class Processes["server/lib/processes.js"] {
    <<module>>
    canSeeInstance · getInstance · getTodo · isMyStep · describe
  }
  class Todolist["todolist"] {
    <<table>>
    status · draft · draft_status · feedback jsonb · agent_mode
  }
  class ProcInst["bpm_proc_inst"] {
    <<table>>
    current_activity_ids · is_deleted · deleted_at
  }
  class InstProj["pro_instance_projects"] {
    <<table 094>>
    tenant_id · proc_inst_id PK
    thread_id → pro_threads
    how started|manual
  }
  BoardView --> Routes : /boards · 카드 → /routines/:id/work
  MainView --> WorkPanel
  WorkPanel --> Routes
  Routes --> Work
  Work --> WorkRules
  Work --> Projects
  Work --> Processes
  Work --> Engine : 승인은 /todos/:id/submit(기존)
  Service --> Projects
  Work --> Todolist : feedback · FB_REQUESTED · cancelSet
  Work --> ProcInst : is_deleted
  Projects --> InstProj
```

### 흐름 — 승인 · 피드백과 실패 길

```mermaid
sequenceDiagram
  participant P as 사람
  participant W as WorkPanel
  participant B as BFF
  participant E as completion(엔진)
  participant AG as 에이전트 작업자
  P->>W: 「「승인」으로 내기」
  alt 완료 기준이 덜 체크됨
    W-->>P: 「완료 기준을 모두 체크해야 낼 수 있어요.」(내지 않음)
  else 다 체크
    W->>B: POST /todos/<할 일>/submit
    alt 엔진이 받음
      B->>E: /complete
      E-->>B: 다음 단계
      B-->>W: ok → 다시 읽기
    else 엔진에 닿지 못함 · 거절
      B-->>W: 오류 — 「제출하지 못했어요」, 값은 화면에 그대로
    end
  end
  P->>W: 「피드백 보내기」
  W->>B: POST /work/todos/<할 일>/feedback
  alt 남의 할 일 · 끝난 할 일 · 버린 건
    B-->>W: 403 not_yours · 409 discarded
  else 에이전트가 쓰는 중 · 같이 누름
    B-->>W: 409 drafting
  else 에이전트 단계
    B->>B: feedback ‖ {time, content, user_id} · FB_REQUESTED
    AG->>B: (DB) 다시 잡아 다시 씀 → draft
    W->>B: 5초마다 GET /work/<건>
    B-->>W: drafting=false · 새 초안 → 출력에 채움
  else 에이전트 없는 단계
    B->>B: 모델(redraft) — 실패면 502 model
    B-->>W: 고친 값 → 출력에 채움
  end
```

### 흐름 — 멈춘 건 · 버림

```mermaid
sequenceDiagram
  participant P as 사람
  participant W as WorkPanel
  participant B as BFF
  participant E as completion(엔진)
  W->>B: GET /work/<건>?step=a_analyze
  B-->>W: reason not_advanced · actions [resend] 또는 [notify]
  alt 「다시 진행」(관리자 · 참여자)
    W->>B: POST /work/todos/<할 일>/resend
    B->>B: 다시 읽기 — 아직 not_advanced?
    alt 그대로 멈춤
      B->>E: /complete(같은 값)
      E-->>B: 다음 단계
    else 그 사이 움직임 · 버린 건
      B-->>W: 409 not_stuck · discarded
    end
  else 「관리자에게 알리기」
    W->>B: POST /work/<건>/notify {step}
    B-->>W: 관리자 N명(한 번만)
  end
  P->>W: 「버림」 → 확인 · 까닭
  W->>B: POST /work/<건>/discard
  alt 관리자 · 그 단계를 맡은 사람
    B->>B: 한 문장 — is_deleted(아직 아닌 것만) + 열린 할 일 취소, 그다음 알림 읽음
    B-->>W: ok → 보드로
  else 아님 · 끝난 건
    B-->>W: 403 not_allowed
  else 지도 건 · 이미 버림
    B-->>W: 409 map · discarded
  end
```

### 배포

배포 변화 없음 — 새 서비스 · 파드 · 작업자 · 환경 설정이 없다. 운영 SQL `094_instance_projects`(테이블 하나 · RLS · BFF 만)가 하나 더해진다(deploy.json — Accept 가 적용). 피드백을 다시 쓰는 것은 이미 운영 중인 에이전트 작업자(deepagents — Classic 과 같은 `FB_REQUESTED` 길)다.

## 시험
- 단위 `server/test/work-rules.test.js` WR-U-01~09, 보드 `boards-rules.test.js` PB-U-01~06.
- 서버 · DB `server/test/work.integration.test.js` WI-I-01~12(엔진 · 모델 대역), `boards.integration.test.js` PB-I-01~07.
- 화면 `e2e/tests/feature/process-board-workitem.spec.js` F-WI-01~09, `process-board.spec.js` F-PB-04 를 새 흐름으로. 사진 `e2e/`.

## Risks · 남은 것
- 「다시 진행」은 completion 이 할 일의 담당(user_id)을 누른 사람으로 바꿀 수 있다(completion 이 email 로 user_info 를 씀) — 기록에는 그 사람이 낸 것으로 남는다. 엔진이 멈춘 까닭이 갈림길 조건이면 다시 제출해도 같은 곳에서 멈출 수 있다(그때는 「관리자에게 알리기」).
- 피드백 → 에이전트가 다시 쓰는 것은 실제 에이전트 작업자(deepagents)가 해야 한다 — 개발 맥 · 시험에는 없어 작업자 대역(시험이 draft 를 쓴다)으로 확인했다. 운영에서는 실제 작업자가 `FB_REQUESTED` 를 잡는다(Classic 과 같은 길).
- 앞 단계 재작업(그 단계로 되돌려 다시 하게 하기)은 이 change 에 넣지 않았다. Classic `/rework-complete` 는 끝난 단계마다 새 할 일을 만들지만, 지금 열린 내 단계와 겹치는 동작 · 새 할 일에 피드백을 싣는 때(작업자가 먼저 잡으면 글 없이 돈다)를 이 화면에서 안전하게 맞출 수 없다. 프로세스가 되돌림을 정의한 곳(예: 「다시 분석」 보기)은 그 보기 단추가 되돌린다.
- 「관리자에게 알리기」는 같은 건 · 단계에 한 번이다(`notifyUser(once)` — 같은 주소의 알림이 있으면 쓰지 않음). 풀렸다가 같은 단계에서 다시 멈추면 「이미 알렸어요」가 나온다 — 그 알림 카드가 Home 에 그대로 있으면 충분하다고 보았고, 관리자가 카드를 지운 뒤 다시 멈춘 경우는 아직 새로 알리지 않는다.
- 버림 뒤 Classic 휴지통에서 되살리면 건은 돌아오지만 취소한 할 일은 그대로다(다시 진행이 필요).
- Home 카드 · 알림은 아직 건 전체 화면(`/routines/<건>`)을 연다(새 「멈춘 건」 알림만 업무 화면). BriefCard · A2UI 단계 화면은 업무 화면에 아직 없다(그런 단계는 「건 전체 보기」에서). Android 앱의 `APP_ROUTES` 에 `boards` 가 없다(앱 안 링크 열기).

## 위임 판단(proposal 「확인할 것」 — 상식적인 추천안으로 정함)

| 물음 | 정한 것 | 까닭 |
|---|---|---|
| 사람이 할 일이 없는 단계(녹화의 367일 건) | 까닭 카드(엔진 칸 · 정의 화살표로 읽은 11가지) + 「다시 진행」(관리자 · 참여자) · 「다시 시도」(멈춘 에이전트) · 「관리자에게 알리기」 | 엔진이 원래 하는 다시 제출이 가장 작은 되살리기. 볼 사람과 고칠 사람을 나눔 |
| 결정 단추 | 단계 양식의 고르기 보기(없으면 「승인」) + 피드백 보내기 · 질문하기 · 버림(PO 피드백) | 반려 · 되돌리기는 정의가 보기로 가진 것만 — 화면이 뜻을 지어내지 않음 |
| 산출물 배치 | 앞 단계 산출물 = 탭(PO 피드백이 「오른쪽 아이콘 패널 · 펼친 목록」을 대신함). 건 전체의 산출물 더미는 「건 전체 보기」에 그대로 | PO 12-25 피드백 「탭으로 열려서 쉽게 검토」 |
| 프로젝트 묶음 크기 | 이 change 에서 끝까지(테이블 · 시작 때 묶기 · 손으로 묶기 · 보드/목록 거르기 · 프로젝트 화면 칩). 나눌 필요 없었음 | 데이터는 테이블 하나 · 읽기 셋 |
| 한 건 = 프로젝트 몇 개 | 하나 | 녹화 「인스턴스들의 묶음이 어떤 프로젝트에」 |
| 묶으면 볼 수 있는 사람이 느나 | 늘지 않음(이름도 그 프로젝트 사람에게만) | 보는 규칙을 바꾸는 것은 되돌리기 어려움 — **PO 가 정할 것**으로 남김 |
| 버림은 누가 | 관리자 · 지금 그 건의 단계를 맡은 사람 | change 보드의 「버림은 PO 만」을 프로세스 건의 맡은 사람으로 |
| 탭 순서 | 지금 단계 먼저, 앞 단계는 최근 것부터 | 이 단계가 바로 읽는 것이 앞 |
| 「「프로세스」 탭에서 지도를 연다」고 쓴 다른 스펙(mining-suggestion · project-room 의 시나리오 여럿) | 그 스펙들을 하나하나 고치지 않고, top-tabs 의 바뀐 요구에 「그 말은 이제 탭 → 「프로세스 지도 →」로 연 지도」라는 한 줄을 두어 잇는다. 그 시나리오를 돌리는 화면 시험(F-PFV-02 · F-MAP-05 · F-PO-18 · 22)은 새 길로 고쳤다 | 화면의 동작은 그대로이고 여는 길만 한 번 더 누르는 것이라, 긴 요구 여럿을 통째로 옮겨 쓰면 바뀐 것이 묻힌다 |
| 지도 없는 회사의 안내 한 줄 | 진행 중인 일 목록에 그대로(보드 목록에는 지도 링크가 없을 뿐) | 지도가 없는 회사에게 보드는 지도와 무관하게 쓸모가 있다 |

## PO 가 고를 것
1. 프로젝트에 묶인 건을 그 프로젝트 사람이 모두 볼 수 있게 할지(지금은 아님 — 보는 규칙은 인스턴스 화면 그대로).
2. 앞 단계 재작업(Classic `/rework-complete`)을 업무 화면에 둘지 — 둔다면 지금 열린 단계를 어떻게 할지(취소 · 그대로).
3. Home 카드 · 알림도 업무 화면으로 열지.

## 결과

- 「프로세스」 탭 → `/boards`(지도 · 목록은 링크), 진행 많은 순 · 「최근 움직임」, 자리표시 설명 없음.
- 보드 카드 → 지금 단계 업무 화면: 탭(지금 + 앞 단계 산출물) · 단추 줄(승인 · 피드백 보내기 · 질문하기 · 버림) · 멈춘 까닭과 다시 진행 · 다시 시도 · 알리기, 아래는 그 건의 대화.
- 건 ↔ 프로젝트 하나(094) · 시작 때 · 손으로 · 거르기 · 프로젝트 화면 칩. 나누지 않고 이 change 에서 끝냄.
- 시험: 단위 WR-U-01~09, 서버 · DB WI-I-01~12(버린 건 · 병렬 · 옮기기 포함), 화면 F-WI-01~09 · F-PB-01~06, 탭 기본이 바뀐 기존 화면 시험(F-NAV-01 · 02 · 04, F-HTO, F-HD-02, F-LLT-02 · 03, F-PO-18 · 22, F-MAP-05, F-PFV-02)을 새 흐름으로 고침. 사람이 내는 제출의 서버 확인(D11)을 WI-I-09 · 11 에서.
