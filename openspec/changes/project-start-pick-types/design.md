# ADR: 새 프로젝트의 「작업할 지식」은 지식 · 스킬 · 업무 키트를 한 목록으로 — 유형 아이콘 · 유형 고르기, 고른 것은 같은 연결

- 상태: 구현 · 2026-12-13
- 요청: 2026-12-13 05:53 대시보드(PO — proposal 승인 없이 곧바로 구현), 태블릿 가로 녹화 31초 `Screen_Recording_20261213_054844_Chrome.mp4`
- 스펙: `openspec/specs/knowledge-types` 「새 프로젝트의 「작업할 지식」에서 지식 · 스킬 · 업무 키트를 고른다」(추가) · 「지식 목록의 탭은 「지식 · 스킬 · 업무 키트 · 휴지통」 순서이고, 유형이 보인다」(유형 표시 한 줄 수정)
- 앞선 change: `knowledge-types`(PR #271 — 지식 · 스킬 · 업무 키트는 한 항목의 유형, 「유형이 바뀌어도 영향 없음」). 이 change 는 그 위에서 만들었다.
- 작업 보드: change `lite/project-start-pick-types`

## Context

**요청(받아쓰기).** 「이렇게 프로젝트를 시작할 때 지식을 고르기가 나오는데 여기에 지금 보면 지식 유형만 나와있어요 · 지식 뿐만 아니라 스킬도 고를 수가 있고 · 워크키트도 선택을 할 수 있어야 돼요 · 여기에 뭐 이렇게 아이콘이 있든지 선택 버튼이 있든지」. 녹화는 태블릿 가로 화면의 새 프로젝트 → 「지식 고르기」 목록이다.

**지금 코드.**

- `src/components/folders/FolderAttach.vue` — 새 프로젝트의 「이 프로젝트가 작업할 지식」과 채팅의 「지식 붙이기」가 같은 목록이다. 목록은 `GET /folders`(`S.listFolders`)뿐이고, 이 응답은 `kind <> 'skill'` 이라 스킬이 없다. 업무 키트(`settings.template`)는 이미 들어 있고 「업무 키트」 작은 글자가 붙지만, 줄마다 같은 폴더 아이콘이다. 새 프로젝트에서는 `CAN_VARY`(소유자 · 편집 · 실행) 역할만 남긴다.
- `src/stores/app.js` `newProject` — 고른 것의 `id` 를 `POST /api/threads {folder}` 로 보낸다.
- `server/index.js` `POST /api/threads` → `TF.projectFolder`(항목 확인, 거절이면 프로젝트를 만들지 않음) → 방을 만든 뒤 `TF.linkProject`(`pro_thread_folders` mode `project`, 업무 키트면 `TPL.makeWorkspace` 로 전용 작업 공간).
- `server/lib/folders/threadFolders.js` `folderFrom` — `kind='skill'` 이면서 지식에서 온 것이 아니면(처음부터 스킬로 만든 항목) 「스킬은 붙일 수 없어요.」 400. 프로젝트의 항목과 채팅의 붙이기가 이 함수를 같이 쓴다.
- 「스킬」 탭(`FolderList.vue`)은 `GET /folders/skills`(`SK.listSkills`) — 설치 스킬 · 회사 공유 · 내 비공개 · 내가 구성원인 스킬 항목. 설치 스킬 가운데 아무도 열지 않은 것은 항목이 없다(`folder: null`). 처음 열 때 `POST /folders/skills/:name/open` → `ensureSkillFolder` 가 항목을 만든다.
- 유형 아이콘: 놓기 미리 보기의 유형 고르기(`TypePick.vue`)가 지식 `folder` · 스킬 `agent` · 업무 키트 `branch` 를 쓰고, 「스킬」 탭 줄도 `agent`(보라)다.

## Goals / Non-Goals

**Goals:**
- 「작업할 지식」에 세 유형이 한 목록으로, 줄마다 유형 아이콘, 위에 「전체 · 지식 · 스킬 · 업무 키트」 고르기.
- 고른 스킬 · 업무 키트는 지식과 같은 연결(`linkProject`)로 붙는다. 업무 키트는 그 프로젝트의 일하는 방식(기존 「이 키트로 일 시작」의 전용 작업 공간).
- 권한은 지금과 같다 — 지금 볼 수 있고 지금 쓸 수 있는 항목만. 서버도 같은 규칙을 확인한다.
- 태블릿 가로 · 휴대폰 · PC, 밝은 · 밤 화면, 영어 화면.

**Non-Goals:**
- 프로젝트를 만든 뒤 연결을 바꾸는 화면(proposal 범위 밖).
- 채팅의 「지식 붙이기」에 스킬을 넣는 일. 지금 규칙(처음부터 스킬인 항목은 붙이지 않음)을 그대로 둔다.
- 「내 PC」 실행(로컬 CLI)이 스킬 프로젝트에서 받는 안내. 그쪽 안내는 바꾸지 않았다(아래 「남은 것」).

## Decisions

### 1. 목록은 화면이 두 목록을 합친다 — `src/projectPick.js` (위임 판단)

`pickRows(folders, skills)` 가 `GET /folders`(지식 · 업무 키트)와 `GET /folders/skills`(스킬)를 줄 목록 하나로 만든다. 줄마다 `type`(knowledge · skill · kit) · `icon` · 이름 · 주소 · 역할(또는 공개 범위). 차례는 탭 차례(지식 → 스킬 → 업무 키트), 유형 안에서는 각 목록의 차례 그대로다. 「업무 키트인가」는 지식 목록과 같은 `isKit`(`templateMark.js`)로 정한다 — 레인이 읽기만 하는 「레인 키트」는 지식이다. 유형 고르기(`rowsOfType`) · 개수(`typeCounts`) · 칩의 말(`chipWord`) · 공개 범위 말(`audienceWord`)도 이 파일에 있다. 화면 없는 순수 함수라 서버 시험(PSP-U)이 그대로 부른다.

두 GET 은 목록을 열 때 동시에 보낸다. 스킬 목록을 읽지 못하면(오류) 빈 목록으로 두고 지식은 그대로 보인다.

고르지 않은 안:
- 서버에 「프로젝트 후보」 GET 하나를 새로 둔다 — 지식 목록 · 스킬 목록의 질의와 권한 계산을 한 번 더 쓰게 된다(재사용 원칙). 두 목록이 이미 지금의 권한대로 걸러져 있어, 화면은 그 위에서 「쓸 수 있는가」만 더 거르면 된다.

### 2. 권한 — 화면은 지금 보이는 것 가운데 쓸 수 있는 것만, 서버는 지금 규칙 그대로 (위임 판단)

- 지식 · 업무 키트: 지금처럼 `CAN_VARY` 역할만.
- 스킬(`skillMayWork`): 내 스킬 · 회사 공유 · 구성원(`member`)이면서 역할이 `CAN_VARY` 이고 공개 범위가 「구성원」이거나 지식에서 온 스킬. 이를 위해 `listSkills` 의 구성원 줄에 그 사람의 역할(`role`)과 `fromKnowledge` 를 실었다(다른 줄 · 다른 필드는 그대로).
- 서버(`folderFrom(..., { project: true })`): 지금처럼 `S.access(need 'runner')`. 처음부터 스킬로 만든 항목이면 `SK.runAccess` 도 본다 — 작성자 · 회사 공유 · 담당자 · 「구성원 공개」의 실행 이상 구성원. 이는 그 스킬의 「내 fork」(사람별 변형)를 만들 수 있는 사람과 같은 판단이다. 프로젝트 변형도 사람별 변형이라 같은 문을 쓴다. 그 밖이면 403 「이 스킬은 쓸 수 없어요.」.
- 지식에서 온 스킬은 `knowledge-types` 가 정한 대로 지식일 때처럼(역할만) 둔다. 이 change 에서 그쪽 문을 좁히거나 넓히지 않았다.

화면이 숨기는 쪽이 서버보다 좁을 수 있다(예: 「비공개」로 둔 지식에서 온 스킬의 구성원 — 서버는 역할로 받지만, 화면은 「구성원 공개」나 지식에서 온 것이어야 보인다 → 지식에서 온 것이므로 보인다. 담당자는 비공개 스킬을 「스킬」 탭에서도 보지 못하므로 여기서도 보지 못한다). 화면이 서버보다 넓은 경우는 없다 — 시험 PSP-I-01 · 03 · F-PSP-02 · 03.

### 3. 같은 연결 — 처음부터 스킬인 항목도 새 프로젝트의 항목으로, 채팅 붙이기는 그대로

`folderFrom` 의 400 을 「새 프로젝트의 항목이 아닐 때만」으로 좁혔다. 새 프로젝트는 지식과 똑같이 `linkProject` → 첫 턴의 `ensureProjectVariation` → `prepareProjectWork`(작업 폴더에 그 변형) → `finishProjectWork`(바뀐 것을 변형에 커밋) → 프로젝트 위 「반영」(변형 화면)을 탄다. 새 함수 · 새 테이블 · 새 연결 방식이 없다.

- 반영은 스킬의 규칙대로다. 변형 화면의 반영이 `kind='skill'` 이면 `SK.canMerge` 를 확인하고(작성자 · 담당자, 지식에서 온 스킬은 편집 이상), 반영 뒤 `afterMerge` 가 실행용 사본을 맞춘다. 반영 권한이 없는 사람의 프로젝트 변형은 제안(반영 요청)으로 남는다 — 지금 남의 스킬에 변형을 낸 것과 같다.
- 프로젝트 변형은 `source.project` 이고 `skill_fork` 가 아니다. 그래서 「한 사람에 fork 하나」 같은 fork 규칙과 섞이지 않는다.
- 채팅의 「지식 붙이기」(`attach`)는 그대로 400 이다. 처음부터 스킬인 항목의 main 은 반영 권한이 있는 사람만 바로 쓰는 규칙이라, 채팅의 짧은 변형 흐름(`work.js` — 스킬이면 fork)과 붙이기의 참고 읽기를 섞는 일은 이번 범위가 아니다.

고르지 않은 안: 스킬을 고르면 프로젝트 자체 지식을 만들고 스킬은 참고(ref)로 붙인다 — 연결이 둘이 되어 「같은 항목 · 같은 연결」(knowledge-types)과 어긋나고, proposal 의 「지식과 같은 방식으로 연결」과도 다르다.

### 4. 아직 항목이 없는 설치 스킬은 고를 때 항목을 만든다 (위임 판단)

설치 스킬 가운데 아무도 열지 않은 것(`folder: null`)을 누르면 화면이 `F.openSkill(name)`(= 「스킬」 탭에서 그 스킬을 열 때와 같은 `POST /folders/skills/:name/open` → `ensureSkillFolder`)으로 항목을 만든 뒤, 그 주소를 칩에 둔다. `newProject` 는 `id` 가 없으면 주소(slug)를 `folder` 로 보낸다(`folderFrom` 은 둘 다 받는다). 그 줄에는 잠깐 「여는 중…」이 보이고 목록은 눌리지 않는다. `ensureSkillFolder` 는 이름으로 먼저 찾으므로 두 번 골라도 항목은 하나다(PSP-I-04).

고르지 않은 안: 프로젝트를 만들 때 서버가 이름으로 항목을 만든다 — `POST /api/threads` 에 스킬 이름이라는 세 번째 입력과 그 권한 확인이 더 생긴다. 고른 뒤 프로젝트를 만들지 않으면 항목만 남지만, 그것은 「스킬」 탭에서 한 번 열어 본 것과 같은 상태다.

### 5. 업무 키트는 기존 「이 키트로 일 시작」 연결 그대로

업무 키트 줄은 이미 지식 목록에 있었고 `linkProject` 가 `TPL.isTemplate` 이면 `TPL.makeWorkspace` 로 전용 작업 공간을 만든다. 이번에 바꾼 것은 줄 아이콘 · 칩(`type: 'kit'`)뿐이다. 그 프로젝트의 턴은 `workspaceNote` 로 「업무 키트의 양식 · 스킬(.claude/skills) · 안내(TEMPLATE.md)를 따라 일하세요」를 받는다 — proposal 의 「업무 키트는 그 프로젝트의 일하는 방식」.

### 6. 스킬 프로젝트의 턴에 SKILL.md 안내 한 줄 (위임 판단)

스킬은 「일하는 방법」이므로, 그 프로젝트의 턴이 SKILL.md 를 먼저 읽고 그 방법대로 일하게 지식 안내 뒤에 한 줄(`skillNote`)을 더한다. 스킬 파일은 사람이 스킬 자체를 고쳐 달라고 할 때만 고치라고 적어, 프로젝트의 일이 스킬을 흐트러뜨리지 않게 한다. 판단은 항목의 `kind`(구조)로만 한다 — 사람의 말을 읽는 규칙이 아니다. 지식에서 온 스킬도 같은 안내를 받는다(유형이 같으면 같은 안내). 연결 · 변형 · 반영은 그대로라 「유형이 바뀌어도 영향 없음」의 「쓰던 것은 그대로 동작한다」를 바꾸지 않는다.

고르지 않은 안:
- 안내 없음 — 에이전트가 맨 위 SKILL.md 를 우연히 읽을 때만 스킬로 쓰인다.
- 결과물 폴더를 정해 준다(키트의 `산출물/` 처럼) — 스킬에는 TEMPLATE.md 같은 결과물 자리 약속이 없다. 정하면 스킬 저장소에 새 폴더 규칙이 생긴다.

### 7. 아이콘은 한 곳 — `TYPE_ICON`

`src/knowledgeType.js` 에 `TYPE_ICON = { knowledge: 'folder', skill: 'agent', kit: 'branch' }` 를 두고 `TypePick.vue`(지역 상수를 없앰)와 `FolderAttach.vue` 가 같이 읽는다. 색은 지식 목록 · 유형 고르기와 같다(지식 #e2a93b · 연결형 #4a5f9a · 스킬 #7b5cd6 · 업무 키트 #6b4fc8). 유형 고르기 단추에도 같은 작은 아이콘을 둔다. 채팅의 「지식 붙이기」도 같은 줄 그림을 쓰므로 지식 · 업무 키트 줄에 아이콘이 더해진다(유형 고르기 · 스킬은 없음).

### 8. 프로젝트 지식 막대의 「스킬」 표시

연결 페이로드(`payloadOf`)에 항목이 스킬이면 `skill: true` 를 싣고, `ProjectFolderBar` 가 에이전트 아이콘과 「스킬」 표시(업무 키트 막대의 「업무 키트」와 같은 모양)를 보인다. 어느 유형에서 일하는지 막대에서 알 수 있다.

## 여러 사용자 · 여러 대

- 새 상태가 없다. 목록은 두 GET 의 결과를 화면에서 합치고, 권한은 매 요청 DB(구성원 · 공개 범위 · 담당자)로 확인한다(`runAccess` 는 캐시하지 않음).
- 항목 만들기(`ensureSkillFolder`)와 연결(`linkProject` 의 upsert)은 지금 코드 그대로라, 두 사람이 같은 설치 스킬을 동시에 골라도 지금 「스킬」 탭에서 동시에 여는 것과 같다.
- 무거운 일이 늘지 않는다 — 목록을 열 때 GET 하나(`/folders/skills`)가 더해질 뿐이다.

## 그림

```mermaid
flowchart LR
  subgraph 화면[새 프로젝트 · FolderAttach]
    A["GET /folders<br/>(지식 · 업무 키트)"] --> M[pickRows<br/>src/projectPick.js]
    B["GET /folders/skills<br/>(스킬 · 구성원 역할)"] --> M
    M --> T{"유형 고르기<br/>전체 · 지식 · 스킬 · 업무 키트"}
    T --> R[줄: 유형 아이콘 · 이름 · 역할/공개 범위]
    R -->|스킬, 항목 없음| O["POST /folders/skills/:name/open<br/>ensureSkillFolder"]
    R --> C[칩: 유형 아이콘 · 「이 스킬로 작업」 등]
    O --> C
  end
  C -->|"POST /api/threads {folder: id | slug}"| P["TF.projectFolder<br/>folderFrom(project) — access(runner)<br/>+ 처음부터 스킬이면 runAccess"]
  P --> L["TF.linkProject<br/>pro_thread_folders mode project"]
  L -->|업무 키트| W[TPL.makeWorkspace<br/>전용 작업 공간]
  L -->|지식 · 스킬| V[첫 턴: ensureProjectVariation<br/>프로젝트 변형]
  V --> N["prepareProjectWork 안내<br/>+ skillNote(스킬이면)"]
  N --> F[finishProjectWork → 변형에 커밋]
  F --> MG["「반영」 — 스킬이면 canMerge · afterMerge"]
```

```mermaid
sequenceDiagram
  participant 김서연 as 김서연(화면)
  participant BFF
  participant DB
  김서연->>BFF: GET /folders · GET /folders/skills
  BFF->>DB: 구성원 · 공개 범위 (역할 포함)
  BFF-->>김서연: 지식 · 업무 키트 / 스킬(role, fromKnowledge)
  Note over 김서연: pickRows — 쓸 수 있는 것만
  김서연->>BFF: POST /api/threads {folder: 회의록-정리}
  BFF->>DB: access(runner) · (처음부터 스킬이면) runAccess
  alt 쓸 수 없음
    BFF-->>김서연: 403 — 프로젝트 없음
  else 쓸 수 있음
    BFF->>DB: 프로젝트 · pro_thread_folders(project)
    BFF-->>김서연: 프로젝트(지식 막대 「스킬」)
  end
```

## 재사용한 것

- `S.listFolders` · `SK.listSkills`(구성원 줄에 역할만 더함) · `templateMark.isKit` · `knowledgeType.js`(아이콘 표 추가) · `FolderList` 의 공개 범위 말.
- `TF.projectFolder` · `folderFrom` · `linkProject` · `ensureProjectVariation` · `prepareProjectWork` · `finishProjectWork` · `payloadOf` — 새 연결 없음.
- `SK.runAccess`(fork 와 같은 판단) · `SK.ensureSkillFolder`(「스킬」 탭의 열기) · `TPL.makeWorkspace`(이 키트로 일 시작).

## 남은 것 · 위험

- 「내 PC」 실행(로컬 CLI)의 프로젝트 안내에는 SKILL.md 한 줄이 없다. 맨 위 SKILL.md 는 작업 폴더에 그대로 있어 CLI 가 읽을 수 있지만 먼저 읽으라는 말은 없다. 필요하면 후속으로 같은 `skillNote` 를 그쪽 안내에 붙인다.
- 스킬 프로젝트의 결과물도 프로젝트 변형에 쌓이므로, 반영 화면에서는 결과물과 스킬 파일의 변경이 함께 보인다. 반영은 반영 권한이 있는 사람이 차이를 보고 한다. 결과물을 스킬 밖에 따로 두는 일(예: 프로젝트 자체 지식에 결과물)은 연결이 둘이 되므로 이번에는 하지 않았고, 필요하면 후속 change 로 정한다.
