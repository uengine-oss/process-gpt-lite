# ADR: 업무 원장은 DB 의 덧붙이기만 하는 이벤트가 원본이고, 표(Supabase) · 엑셀은 거기서 만든 투영이다

- 상태: 구현함(초안 PR #333) · 2026-12-26
- 결정 기록: D-1226-01
- 스펙: `openspec/specs/process-record`(이 변경이 더함)
- 통합 설계: `openspec/changes/process-board-case-flow/integrated-design.md`(가지 `feat/process-board-case-flow`, PR #332) 4절 R1~R8 · 5절 계약 I1~I3 · 8절 PO 가 고를 것 5~8. 이 문서는 그 가운데 원장의 몫을 구현한 대로 적는다
- 앞선 결정: 패널 앱(panel-cards · 이벤트형 패널 앱 · 행 단위 권한), 보드는 정의에서 바로 그린다(process-board-map-bpmn)

## Context

- 단계의 결과는 건마다 `todolist.output[formId]` 에 흩어져 있다. 끝내는 곳도 여럿이다: completion(다른 저장소의 Python 엔진), 지도 엔진(Lite), 에이전트 작업자, Process GPT 본판 화면. Lite 안의 훅 하나로는 다 잡지 못한다.
- 패널 앱이 **실제로** 보장하는 것(코드로 확인):
  - 엑셀 단계: 지식 폴더의 xlsx 가 원본. 행 버전으로 충돌을 거절한다. 쓰기 줄은 **한 서버의 메모리**에만 있다. 열을 숨길 수 없다.
  - DB 단계: `panel_data.app_*` 표 + RLS + 열 권한 + 가린 보기(view). 여러 대에서 안전하다. **고침의 이력은 남지 않는다.**
  - 이벤트형 앱: 사람이 넣는 기록만 있다. 바깥에서 온 일의 「한 번만」 · 순서 · 고침 충돌 · 다시 만들기가 없다.

## Goals / Non-Goals

- Goals: 옮겨 적지 않아도 쌓이는 기록 · 다시 만들 수 있는 상태 · 여러 서버와 여러 사람이 함께 써도 잃지 않는 고침 · 프로세스마다의 통계.
- Non-Goals: 보드의 원천이 되는 것 · 다른 회사 시스템과의 동기화 · 함께 쓰는 표를 바꾸는 것 · 예제 세 가지(company-process-examples) · 업무 기록을 통째로 없애기와 이벤트의 보관 기한(지금은 멈추기와 값 지우기만).

## 구조

```mermaid
flowchart LR
  subgraph 원본["함께 쓰는 표 (읽기만)"]
    T[todolist.output]
    P[bpm_proc_inst · pro_po_cases]
    D[proc_def · form_def · 회사 지도]
  end
  subgraph 원장["pro_record_* (SQL 095)"]
    S[접수표 sources]
    E[(이벤트 events<br/>덧붙이기만)]
    V[(값 event_data<br/>지울 수 있음)]
    O[지금 상태 objects · issues · cases]
    M[연결 판 mappings]
  end
  T --> C[따라잡기 catchup.js]
  P --> C
  D --> MP[연결 제안 mapping.js]
  MP -->|사람이 확인| M
  M --> C
  S <--> C
  C --> E
  C --> V
  E --> F[접기 fold.js]
  V --> F
  F --> O
  O --> X[표 panel_data.app_*]
  O --> Y[엑셀 사본 sheet.js]
  O --> ST[통계 stats.js]
  E --> ST
  Y -->|저장| G[세 값 견주기 merge.js] --> E
```

```mermaid
classDiagram
  class pro_records {
    proc_kind
    proc_key
    store
    visibility
    mapping_version
    folded_seq
    lease_until
  }
  class pro_record_mappings {
    version
    mapping
    steps
    confirmed_by
  }
  class pro_record_sources {
    todo_id
    src_at
    fp
    mapping_version
  }
  class pro_record_events {
    seq
    key
    kind
    at
    actor
    case_id
    step_id
    rev
  }
  class pro_record_event_data {
    object_id
    vals
    base
    bad
  }
  class pro_record_objects {
    type
    vals
    meta
    cases
    active
  }
  class pro_record_issues {
    key
    kind
    detail
  }
  class pro_record_sheets {
    seq
    sha
    lease_until
  }
  class pro_panel_apps {
    record_id
    record_type
    tier
  }
  pro_records "1" --> "*" pro_record_mappings : 판
  pro_records "1" --> "*" pro_record_sources : 읽은 단계
  pro_records "1" --> "*" pro_record_events : 덧붙이기만
  pro_record_events "1" --> "*" pro_record_event_data : 값 · 지울 수 있음
  pro_records "1" --> "*" pro_record_objects : 접은 상태
  pro_records "1" --> "*" pro_record_issues : 확인할 것
  pro_records "1" --> "*" pro_panel_apps : 표 · 엑셀
  pro_panel_apps "1" --> "0..1" pro_record_sheets : 담은 순번
```

## 순서 — 단계가 끝나고, 그사이 사람이 시트를 저장한다

```mermaid
sequenceDiagram
  participant W as 엔진(어디든)
  participant DB
  participant A as 서버 가
  participant B as 서버 나
  actor U as 사람
  U->>B: 엑셀로 열기 (순번 41 의 시트)
  W->>DB: 단계 끝남 (todolist)
  A->>DB: 맡기 (skip locked + 기한)
  A->>DB: 한 묶음: 기록 줄 잠금 → 접수표 · 이벤트 42 · 상태 · 표
  alt 묶음 도중에 서버 가가 죽음
    DB-->>DB: 아무것도 남지 않음
    B->>DB: 기한이 지나 맡고 같은 단계를 한 번 반영
  end
  U->>B: 저장 (바탕 41)
  alt 머리글이나 _id 가 바뀐 시트
    B-->>U: 받지 않음 · 다시 열기
  else 읽을 수 있는 시트
    B->>DB: 기록 줄 잠금 → 41 의 값 · 지금 값 · 보낸 값을 칸마다 견줌
    B->>DB: 이벤트 43 (나만 고친 칸) · 44 (겹친 칸 · 사라진 줄 → 확인할 것)
    B-->>U: N칸 반영 · M칸 확인 필요 + 새 시트
  end
```

## 배치

```mermaid
flowchart TB
  subgraph L["Lite 서버 여러 대 (같은 코드)"]
    A1[요청 처리]
    A2[따라잡기 5초마다]
  end
  L --> PG[(Supabase Postgres<br/>이벤트 · 상태 · 맡은 기한)]
  L --> FS[(지식 폴더 공유 저장소<br/>엑셀 사본)]
  L --> OF[이음오피스 편집기]
```

서버의 메모리에는 아무것도 두지 않는다. 새 서비스 · 큐 · 배포 설정은 없다.

## 결정

| | 결정 | 물리친 것 |
|---|---|---|
| R1 | 이벤트는 저장소와 상관없이 DB. 봉투(`pro_record_events`)와 값(`pro_record_event_data`)을 나눔. key 는 기록 안에서 하나. 쓰는 모든 일이 `pro_records` 줄을 잠가 저장 순서 = 순번. 고치기 · 지우기는 트리거가 막음 | 엑셀을 고르면 이벤트도 엑셀에(여러 서버에서 순서를 지킬 수 없음) · 순번만 두고 잠그지 않기(늦게 저장된 앞 순번을 놓침) |
| R2 | 접수표와 견주는 따라잡기. `updated_at` 표식 + 10분마다 넓게 다시 봄. 빈손이면 간격을 20초~10분으로 늘림(본 시간의 60배) | 엔진마다 훅(다른 저장소의 엔진을 놓침) · 함께 쓰는 표의 트리거(모든 회사의 쓰기에 부담) · 메시지 큐(운영할 것이 늘어남) |
| R3 | 연결은 정의의 key 로만. 꾸러미 → 모델 → 기본 연결의 순서로 제안하고 사람이 확인하면 판 번호. 같은 대상은 정한 항목이 똑같을 때만. 비슷함은 글자 겹침(0.6)으로 **후보만** 고름 | 이름의 뜻으로 저절로 잇기 · 비슷하면 합치기(되돌리기 어려움) |
| R4 | 파일은 버려도 되는 사본. 순번을 DB(`pro_record_sheets`)와 숨긴 시트에. 쓰는 이는 DB 의 기한으로 하나. 임시 파일 → 이름 바꾸기 | 파일이 원본 · 서버 메모리의 쓰기 줄 |
| R5 | 칸마다 세 값 견주기. 바탕은 그 순번까지 접은 값(`objectsAt`). 줄이 사라진 것은 「뺄까요?」로 | 파일 전체 409 · 마지막 저장이 이김 |
| R6 | 행의 범위는 SQL 함수 `panel_data.record_objects` 하나를 가린 보기(view)와 서버가 같이 씀. 표 자체는 RLS 를 켜고 정책도 권한도 두지 않음(정책을 만들면 Supabase 가 로그인 · 저장소 표를 그 거래가 끝날 때까지 배타로 잠근다 — 행을 다 옮길 때까지 회사 전체의 로그인이 선다). 민감 여부는 사람이 정하고 정하지 않으면 민감. 패널 앱의 길은 `appFor` 한 곳에서 막음 | 항목 이름으로 민감 여부 짐작 · 화면에서만 감추기 |
| R7 | 값 줄만 지우고 「값을 지움」 이벤트를 남김. 우리가 올려 둔 시트 사본도 지움. 지워지지 않는 곳은 화면이 말함 | 이벤트 통째로 지우기(다시 만든 상태가 달라짐) |
| R8 | 볼 때 셈함. 공통 다섯 + 항목의 종류로 제안한 것. 민감한 숫자는 기록 3개 · 건 3건부터(볼 수 없는 기록이 섞이면 그것만 세어도), 적은 묶음이 있으면 그 통계 모두 가림, 기간을 고르면 가림. 민감한 항목으로 나눈 것은 그 항목을 모두 볼 수 있는 사람만 | 집계 표를 따로 쌓기(연결이 바뀌면 틀어짐) |

계약: I1 단계의 값은 정의의 key(모르는 key 는 확인할 것) · I2 항목의 key 는 `sources.js outputKey` 가 #332 의 `stepUi/fields.js` 와 같은 규칙 · I3 `records.installPack(procKey, pack)` 과 `records.linkFor(procKey)`(`{id, state, store, title, url}` 또는 `null`).

## 여러 사용자 · 여러 서버

- 기록 하나에는 한 번에 한 묶음만 쓴다. 다른 기록은 서로 기다리지 않는다.
- 맡은 서버가 죽으면 기한이 지나 다른 서버가 잇고, key 덕분에 두 번 반영되지 않는다.
- 연결을 확인할 때는 판 번호를 견줘 먼저 확인한 사람의 것을 덮지 않는다.
- 상한: 업무 대상 4 · 항목 40 · 통계 20(넘으면 거절) · 한 묶음에 단계 200개 · 화면 한 쪽 100줄 · 확인할 것 500개. 목록은 볼 수 있는 줄을 서버가 다 읽은 뒤 쪽을 나눈다 — 한 기록이 수만 줄이 되면 DB 에서 나누도록 고쳐야 한다.
- 설정은 `PRO_RECORDS_TICK_MS` 하나(기본 5000 · 0 은 끔, `server/.env.example`).

## 재사용한 것

패널 앱(`pro_panel_apps` · `panel_data.app_*` · RLS · 가린 보기 · 홈 카드 · 저장한 시트 받기 `fetchSaved`), `OfficeEditorFrame`, 지식 폴더와 그 이력, `lib/enums.js` 의 취소 · 상태 규칙, `team.canAssign` · `isAdmin`, 보드의 `mapBoards`. 표와 이력 화면은 새로 썼다: `PanelAppCard` 는 홈의 작은 카드라 이력 · 확인할 것 · 건 잇기를 담을 자리가 없다.

「프로세스 개선」(`lib/improve/analyze.js`)도 단계 시간과 갈래를 셈하지만 쓰지 않았다. 그쪽은 등록된 정의의 인스턴스만 읽고, 단계 시간을 앞 단계가 끝난 때부터 잰다(기다린 시간 포함). 여기는 두 엔진의 건을 함께 셈하고, 보는 사람의 범위와 지운 값을 따르며, 일이 온 때부터 잰다. 그래서 같은 프로세스라도 두 화면의 단계 시간이 다를 수 있다. 화면의 설명에 무엇부터 무엇까지인지 적었다.

## 통합 설계와 다른 점

- **입구**: 주소 `/records` 로 연다. 보드에서 들어오는 링크는 예제 change(company-process-examples)가 `records.linkFor`(I3)로 붙이기로 정했다. 이 change 는 링크를 더하지 않는다.

- 표(`panel_data.app_*`)에 사람이 바로 쓰는 길은 거뒀다. 고침은 모두 서버가 이벤트로 받는다. 초안의 「직접 고침 잡기」 트리거는 필요 없어 뺐다.
- 「팀 전체」로 넓히는 것은 관리자나 정의에 적힌 담당자만 한다. 담당자가 비어 있는 정의는 누구나 `canAssign` 이라, 그것만으로는 모두에게 보이게 할 수 없게 했다.
- 지식 폴더에서 엑셀 파일을 바로 고치면 새 줄은 받고, 고친 칸은 모두 「확인할 것」으로 간다. 누가 고쳤는지와 무엇을 보고 고쳤는지를 알 수 없어서다.
- 이미 켠 업무 대상의 「건마다 하나 ↔ 여러 건이 함께 씀」은 바꿀 수 없다.
- `src/components/TopBar.vue` 한 줄을 고쳤다: `/records` 에서 위 탭의 「프로세스」가 켜진다.

## Risks

- **따라잡기의 값**: `todolist` 에 `proc_def_id` 색인이 없어 한 번 볼 때 표를 차례로 읽는다. 로컬에서 표 1,000줄에 약 1.2ms(20만 줄 0.24초, 60만 줄 0.8초). 간격을 본 시간에 맞춰 늘리지만, 크게 자라면 색인을 더하는 결정이 필요하다.
- **민감한 숫자에서 보이는 것**: 함께하지 않은 기록이 섞인 사람은 민감한 항목의 값 하나하나와 그 항목으로 나눈 통계를 보지 못하고, 기준(기록 3개 · 건 3건)을 넘은 전체 기간의 합계 · 평균은 본다. 그래서 합계가 시간이 지나며 바뀌는 것과, 같은 숫자를 다른 항목으로 나눈 합계는 볼 수 있다. 값과 이어질 수 있는 합계도 보이지 않아야 하는 항목이면 통계에서 뺀다(「연결」). 통합 설계 R8 의 「3건 이상」보다 좁힌 이 기준을 그대로 두기로 정했다(2026-12-26).
- **연 시트의 사본**: 편집기가 읽을 사본을 하나 만든다. 민감한 항목은 들어 있지 않다. 하루 지난 사본은 다음에 열 때와 따라잡기가 정의를 살필 때, 모든 사본은 값을 지울 때 치운다. 못 치우면 화면이 말한다.
- 시트를 저장하면 파일을 새로 만들어, 사람이 준 색 · 열 너비 같은 서식은 남지 않는다.
- 날짜와 시각 항목은 날짜만 남긴다.
- 알려진 한계: 영어 화면에서도 항목 · 통계의 제목은 업무 기록을 켠 사람의 말 그대로다(켤 때 만든 이름을 저장한다).

## PO 가 고를 것

통합 설계 8절 5~8 을 그대로 따른다. 이 구현의 기본값: 저장소 데이터베이스 · 보는 범위 「함께한 사람만」 · 이미 끝난 단계도 가져옴 · 민감한 숫자는 3건부터.

## Migration

- SQL `server/sql/095_process_records.sql`(더하기만, 여러 번 돌려도 됨) · 확인 `server/sql/verify/095_process_records.sql`. 돌리지 않은 회사에서는 업무 기록만 「준비 중」이고 나머지는 그대로다.
- 되돌리기: 앱만 앞 판으로 돌리면 된다. 표는 남아도 쓰이지 않는다.

## 결과

- 좋은 점: 엔진을 고치지 않고 모든 끝난 단계가 쌓인다. 표 · 엑셀 · 통계가 틀어지면 다시 만든다. 충돌이 조용히 사라지지 않는다.
- 치르는 값: 표 10개가 늘고, 앱 서버마다 주기적으로 `todolist` 를 읽는다. 한 번에 1초를 넘기 시작하거나 회사 하나의 기록이 수십 개가 되면 작업 파드로 옮긴다(맡기가 DB 에 있어 자리만 바꾸면 된다). 값이 산출물과 기록 두 곳에 있어 지우기도 두 곳에서 해야 한다.
