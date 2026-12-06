# ADR: 레인이 읽는 템플릿 폴더를 목록에 「레인 템플릿」으로 보여 주고, 지정은 소유자에게 남긴다

- 상태: 제안 · 2026-12-06
- 결정 기록: 위임 판단 4건(아래 결정 1~4 — process-gpt `docs/decisions/2026-12.md` 반영 대기)
- 스펙: `openspec/specs/template-folders` 「프로세스 레인이 템플릿 폴더로 읽는 폴더는 지정 전이어도 「레인 템플릿」으로 보인다」 · 「지정한 「템플릿」 표시는 소유자가 풀 때까지 남는다」
- 설계 노트: 이 문서(작은 변경이라 `docs/` 설계 노트는 따로 두지 않음)
- PR: https://github.com/uengine-oss/process-gpt-lite/pull/225 (feat/template-folder-mark-missing)
- 작업 보드: 2026-12-05 채팅 요청 「그리고 템플릿폴더 구분은 왜 없어졌느냐?」

## Context

2026-12-05 23:04 사용자가 운영 「폴더」 목록 사진과 함께 물었다. 「그리고 템플릿폴더 구분은 왜 없어졌느냐?」 사진의 다섯 폴더 가운데 한 줄에만 「작업 폴더」 표시가 있고 「템플릿」 표시는 어디에도 없었다. 두 폴더의 최근 활동은 `…/templates/…` 파일 올리기였고, 한 폴더는 하루 전 「되살리기」였다.

조사한 것:

- 화면의 표시 조건(폴더가 지정됐고 관리형일 때 「템플릿」)과 목록 API(폴더 행 그대로)는 11-27 템플릿 v0(d3ba78ef) 그대로다. 코드에서 지운 흔적은 없다.
- 폴더 설정(`pro_folders.settings`)을 쓰는 곳은 모두 키를 더하거나 한 키만 빼는 방식이다(이름 · 설명 · 본문 색인, git 정리, 휴지통 · 되살리기, 작업 폴더, 내 PC 대화). 템플릿 지정을 지우는 길은 소유자의 「지정 풀기」뿐이다. 개발 DB 에서 지정한 폴더로 이 쓰기들을 모두 거쳐도 지정과 그 기록이 그대로였다(TM-I-01).
- 사진 속 「연구소 설계 리뷰」 · 「구축 · 유지보수 엔지니어링」 은 12-01 에 세 프로세스의 레인을 위해 만든 다섯 폴더 가운데 둘이다. 그날 세션 기록에 남은 설정 스크립트는 사용자의 로그인으로 `POST /folders` · 파일 올리기 · `PUT /ontology/processes/:proc/lanes` 만 불렀다. `PATCH /folders/:slug {template: true}` 는 부르지 않았다. 보고는 이 폴더들을 「템플릿 폴더 5개」라고 불렀다.
- Lite 에서 「템플릿 폴더」는 두 가지를 가리킨다. 하나는 폴더 자신의 지정(11-27, 「템플릿」 · 「템플릿으로 시작」)이다. 다른 하나는 레인의 템플릿 폴더(11-29, 그 레인의 에이전트가 읽기 전용으로 곁에 두는 폴더, `pro_lane_agents.folders`)다. 레인 시트는 지정한 폴더만 고르게 하지만, 레인 API 는 관리자가 읽을 수 있는 관리형 폴더면 무엇이든 받는다. 그래서 레인 설정에는 「템플릿 폴더」로 들어가 있지만 폴더 목록은 그 사실을 모르는 상태가 생겼다.

운영 데이터로 확인할 읽기 전용 SQL 은 PR 밖에 따로 두었다(폴더마다 settings 키 · 지정 여부 · 시각, 레인이 읽는 폴더, 레인 저장 기록). 지정/풀기는 기록(ledger)을 남기지 않으므로, 지웠다가 되살릴 이력은 애초에 없다.

## Goals / Non-Goals

**Goals:**
- 「폴더」 목록에서 템플릿으로 쓰이는 폴더를 알아볼 수 있다. 소유자가 지정한 템플릿과, 레인이 읽기만 하는 폴더를 구분한다.
- 레인이 읽지만 지정되지 않은 폴더의 소유자는 그 자리에서 까닭을 보고 한 번에 지정할 수 있다.
- 지정한 표시는 어떤 설정 쓰기로도 사라지지 않음을 시험으로 고정한다.

**Non-Goals:**
- 레인에 붙였다고 폴더를 저절로 지정하지 않는다(다른 사람의 폴더를 묻지 않고 바꾸지 않는다).
- 레인 API 가 지정하지 않은 폴더를 받는 규칙(11-29 계약 — 관리자가 읽을 수 있는 관리형 폴더)은 바꾸지 않는다.
- 운영 데이터를 고치지 않는다. 다섯 폴더는 소유자가 새 띠에서 지정한다.
- 목록의 「템플릿만」 거르기, `TEMPLATE.md` 가 있는 폴더를 지정하라고 권하기는 이번에 하지 않는다.

## Decisions

### 결정 1: 레인이 읽는 폴더는 「레인 템플릿」이라는 다른 표시로 보여 준다
「템플릿」과 같은 보라에 테두리만 있는 「레인 템플릿」을 붙인다. 풍선 글에 어느 레인이 읽는지와 「아직 「템플릿으로 지정」 전이에요」를 적는다.
- 고르지 않은 안: 레인이 읽으면 그냥 「템플릿」으로 보이기 — 그 폴더를 열면 「템플릿으로 시작」이 없고 띠도 없어 화면끼리 말이 어긋난다.
- 고르지 않은 안: 목록에 아무것도 더하지 않고 까닭만 답하기 — 같은 질문이 다시 나온다(레인 설정과 목록이 서로 모르는 상태가 그대로).

### 결정 2: 지정은 소유자의 손으로, 폴더 화면의 띠에서 한 번에
「레인 템플릿」 폴더의 화면에 띠를 두고, 소유자에게만 「템플릿으로 지정」 단추를 보인다(머리의 같은 단추는 띠가 있을 때 감춘다). 다른 구성원에게는 「지정은 폴더 소유자가 해요」를 보인다.
- 고르지 않은 안: 레인에 붙일 때 저절로 지정 — 레인은 관리자가 정하고 폴더는 소유자의 것이다. 지정하면 「템플릿으로 시작」 · 채팅의 템플릿 추천에도 나오므로, 묻지 않고 바꾸지 않는다.
- 고르지 않은 안: 레인 API 가 지정하지 않은 폴더를 거절 — 레인 계약(11-29)과 그 시험을 바꾸는 일이고, 이미 붙은 운영 레인과는 상관이 없다. 표시로 어긋남이 보이면 충분하다.

### 결정 3: 목록에는 레인의 「지금 설정」만, 한 번의 질의로
레인 표는 이력 표(저장마다 한 줄)다. 목록을 그릴 때 회사의 레인마다 가장 늦은 줄 하나만 읽고(비운 줄은 없음), 목록에 나온 폴더의 id 와 맞춘다. 폴더 수와 상관없이 질의 한 번이다. 순서는 데이터베이스 정렬과 상관없이 프로세스 → 프로세스 전체 → 역할 이름으로 정한다.
- 고르지 않은 안: 폴더 행에 「레인이 읽음」을 따로 적기(레인 저장 때 폴더 설정도 쓰기) — 두 곳이 어긋날 수 있고, 레인을 비우거나 다른 관리자가 바꿀 때마다 맞춰야 한다.

### 결정 4: 프로세스 이름은 폴더 화면에서만, 빨리 안 오면 역할만
목록은 역할만 적는다(풍선 글). 폴더 화면은 회사 지도에서 프로세스 이름을 한 번 읽어(1.5초 안) 「「<프로세스>」 연구 · 구축 PM」으로 적고, 지도가 꺼져 있거나 늦으면 역할만 적는다.
- 고르지 않은 안: 목록에서도 이름 읽기 — 목록을 열 때마다 지도에 묻게 되고, 지도가 느리면 목록이 늦는다.

## 그림

### 구조

```mermaid
classDiagram
  class FolderList["src/components/folders/FolderList.vue"] {
    <<module>>
    행마다 templateBadge(f)
    「템플릿」 · 「레인 템플릿」
  }
  class FolderDetail["src/components/folders/FolderDetail.vue"] {
    <<module>>
    laneUse — 「레인 템플릿」 띠
    toggleTemplate()
  }
  class TemplateMark["src/components/folders/templateMark.js"] {
    <<module>>
    isTemplate(f)
    laneNames(lanes)
    templateBadge(f)
  }
  class OntoLaneSheet["src/components/ontology/OntoLaneSheet.vue"] {
    <<module>>
    고르기 안내 「템플릿으로 지정」
  }
  class FoldersRoute["server/routes/folders.js"] {
    <<service>>
    GET /folders
    GET /folders/:slug → lanes
    PATCH /folders/:slug — template
  }
  class Service["server/lib/folders/service.js"] {
    <<module>>
    listFolders(user) → f.lanes
    patchFolder()
  }
  class LaneUses["server/lib/folders/laneUses.js"] {
    <<module>>
    laneUsesOf(rows, ids)
    laneUses(ids)
    withProcessNames(uses)
  }
  class Templates["server/lib/folders/templates.js"] {
    <<module>>
    setTemplate() · templateSettings()
  }
  class Lanes["server/lib/ontology/lanes.js"] {
    <<module>>
    setLane() — 이력 한 줄
  }
  class Store["server/lib/ontology/store.js"] {
    <<module>>
    cypher() — 회사 지도
  }
  class pro_folders {
    <<table>>
    settings.template — by · at
  }
  class pro_lane_agents {
    <<table>>
    proc_key · role · cleared · folders · at
  }
  FolderList --> TemplateMark
  FolderDetail --> TemplateMark
  FolderList --> FoldersRoute
  FolderDetail --> FoldersRoute
  FoldersRoute --> Service
  FoldersRoute --> LaneUses
  FoldersRoute --> Templates
  Service --> LaneUses
  LaneUses --> pro_lane_agents : 레인마다 가장 늦은 줄
  LaneUses --> Store : 프로세스 이름(폴더 화면만)
  Templates --> pro_folders : settings.template 만
  Lanes --> pro_lane_agents : 저장마다 한 줄
  OntoLaneSheet --> Lanes
```

### 흐름 — 12-01 의 길, 목록, 소유자의 지정

```mermaid
sequenceDiagram
  autonumber
  actor Admin as 관리자(12-01 설정 스크립트)
  actor Owner as 소유자
  actor Member as 다른 구성원
  participant UI as 폴더 화면
  participant API as BFF /api
  participant LU as laneUses
  participant DB as Postgres
  participant Map as 회사 지도
  Admin->>API: POST /folders (+ 파일 올리기)
  API->>DB: insert pro_folders (settings 에 template 없음)
  Admin->>API: PUT /ontology/processes/:proc/lanes {folders:[id]}
  API->>DB: insert pro_lane_agents (이력 한 줄)
  Note over DB: 폴더는 지정되지 않은 채 — 「템플릿」 표시 없음(원인)
  Owner->>UI: 「폴더」 목록
  UI->>API: GET /folders
  API->>DB: 내 폴더들
  API->>LU: laneUses(목록의 id)
  LU->>DB: 레인마다 가장 늦은 줄(비운 줄 빼고)
  LU-->>API: id → [{proc, role}]
  API-->>UI: 폴더마다 lanes
  UI-->>Owner: 지정함 「템플릿」 · 레인만 「레인 템플릿」 · 나머지 표시 없음
  Owner->>UI: 「레인 템플릿」 폴더 열기
  UI->>API: GET /folders/:slug
  API->>LU: laneUses([id]) → withProcessNames
  alt 지도가 1.5초 안에 답함
    LU->>Map: MATCH (b:Process) RETURN b.key, b.name
    Map-->>LU: 이름
  else 지도가 꺼져 있거나 늦음
    LU-->>API: 이름 없이(역할만)
  end
  API-->>UI: lanes [{proc, name, role}]
  UI-->>Owner: 띠 「레인 템플릿 · … 「프로세스」 역할」 + 「템플릿으로 지정」
  Owner->>UI: 「템플릿으로 지정」
  UI->>API: PATCH /folders/:slug {template:true}
  API->>DB: settings = settings || {template:{by, at}} (휴지통의 폴더면 404)
  UI-->>Owner: 「템플릿」 띠 + 「프로세스 레인도 템플릿 폴더로 읽어요」 + 「템플릿으로 시작」
  opt 소유자가 아닌 구성원
    Member->>UI: 같은 폴더 열기
    UI-->>Member: 띠 「지정은 폴더 소유자가 해요」(단추 없음)
    Member->>API: PATCH /folders/:slug {template:true}
    API-->>Member: 403
  end
```

배포 변화 없음(새 서비스 · 파드 · 환경 설정 없음, 새 테이블 · 열 없음 — 기존 `pro_lane_agents` · `pro_folders.settings` 를 읽기만 더함).

## 여러 사용자 · 여러 대일 때

- 상태는 모두 데이터베이스에 있다(폴더 지정은 `pro_folders.settings`, 레인은 `pro_lane_agents`). 서버 메모리에 두는 것이 없어 앱 서버가 여러 대여도 같은 답을 낸다.
- 목록 한 번에 레인 질의 한 번(회사의 레인 수만큼의 줄)을 더한다. 레인은 회사당 프로세스 × 역할 수라 작다. 폴더 하나에 적는 레인은 12개까지다.
- 폴더 화면의 프로세스 이름은 회사 지도에 한 번 묻고 1.5초를 넘기면 기다리지 않는다. 지도가 느리거나 꺼져도 폴더 화면은 늦지 않는다.
- 레인은 회사(tenant)로 거른다. 다른 회사의 레인 줄이 같은 폴더 id 를 적어도 표시가 생기지 않는다(TM-I-03).
- 지정 쓰기는 지금 행에 키를 더하는 한 문장이다. 그사이 다른 요청이 쓴 설정(휴지통 표시 등)을 덮지 않는다(11-30 이후 그대로).

## Risks / Trade-offs

- 「레인 템플릿」이라는 낱말이 새로 생긴다. 레인 시트의 「이 레인의 템플릿 폴더」와 같은 말에서 왔고, 띠가 뜻을 풀어 준다.
- 레인 API 는 여전히 지정하지 않은 폴더를 받는다. 이제 목록에서 보이므로 어긋남이 숨지 않는다. 나중에 막으려면 레인 계약을 바꾸는 별도 변경으로 한다.
- 지정/풀기의 기록이 없다. 「누가 언제 풀었나」를 물으면 답할 자료가 없다. 필요하면 결정 기록(ledger)에 한 줄을 남기는 별도 변경으로 한다.

## 결과

- 「폴더」 목록에서 지정한 템플릿(「템플릿」)과 레인이 읽기만 하는 폴더(「레인 템플릿」)가 보인다. 소유자는 그 폴더 화면에서 한 번에 지정한다.
- 시험: 서버 TM-U-01 · 02 · TM-I-01…03(5/5), Playwright F-TM-01…03(3/3, PC · 휴대폰 밝은 · 밤).
- 운영 확인: 읽기 전용 SQL 1개(PR 밖) — 실행은 사용자 승인 뒤.
- 영상: 데모 https://youtu.be/P7lcSAexA6g (2:11) · 구현 설명 https://youtu.be/6MUr73C7XFI (2:38)
