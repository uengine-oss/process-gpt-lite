# 저장 구조 — 프로젝트 메타정보를 정규화한 테이블로

PO 피드백(2026-12-26 11:27): 프로젝트 메타정보를 채팅 메시지의 content 에 넣어 두면 안 된다. 정규화해서 Essence 메타모델을 참고한 구조로 저장하고, 설계안을 먼저 본다.

PO 가 승인했다(2026-12-26 「추천안으로 가자」): 원칙 · 마일스톤 · 목표를 한 번에 옮기고(고를 것 1 — 다), 프로젝트는 `pro_projects` 를 새로 두되 `pro_threads` 와 같은 id 로 1:1(고를 것 5 — 다), 나머지는 추천안(고른 것은 9절). 1:1 의 뜻은 「일종의 다형성」 — `pro_threads` 가 상위 타입, `pro_projects` 가 하위 타입이다(3.0).

**구현했다**(2026-12-26, 커밋 3c3ef4a7 · 3b90482f). 이 문서는 승인된 설계에 실제로 만든 것을 맞춘 것이다. 설계와 달라진 곳은 「만들며 달라진 것」(11절)에 모았다. 로컬 공용 DB 와 운영에는 아직 적용하지 않았다.

## 1. 바꾸기 전에는 어디에 저장했나 (설계할 때 코드에서 확인한 사실)

이 절의 파일 줄 번호는 바꾸기 전(첫 구현) 코드의 것이다.

| 항목 | 그때 있던 곳 | 근거 | 누가 넣었나 |
|---|---|---|---|
| 프로젝트 자체 | `pro_threads` 행(`kind='project'`). 열: 주인 `user_id`, `title`, `status` | `server/sql/001_pro.sql:9` | 전부터 |
| 프로젝트 원칙(목적 · 만들 것 · 쓰는 도구 · 지킬 것 · 정한 것 · 브라우저 습관) | `pro_messages` 행(`role='system'`, `kind='note'`)의 `content.projectNote` JSON 하나 | `server/lib/projectNote.js:11`, `:429`, `:441` | 전부터(11-27) |
| 마일스톤(이름 · 날짜 · 끝날 · 종류 · 완료 · 근거 · 고정) | 같은 꼴의 행, `content.projectMilestones.items[]` | `server/lib/projectMilestones.js:300`, `:310` | 전부터(12-06) |
| 마일스톤 알림 | `pro_agenda_items`(테이블). 마일스톤은 JSON 을 펼쳐 읽는 뷰 `pro_current_milestones` 로 잇는다 | `server/sql/089_milestone_reminders.sql:11`, `:22` | 전부터 |
| 목표 · KPI(기준 · 지금 · 목표값) | 같은 꼴의 행, `content.projectGoals.goals[]`, KPI 는 그 안의 `kpi` | `server/lib/projectGoals.js:5`, `:466`, `:490` | **이 change** |
| 줄(알파) · 단계 · 체크 포인트 · 체크 결과 · 근거 | `content.projectGoals.wires[].levels[].checks[]` | `server/lib/projectGoals.js:7` | **이 change** |
| 마일스톤별 목표 단계 | `content.projectGoals.targets` | `server/lib/projectGoals.js:9` | **이 change** |
| 바뀐 기록 | 위 세 가지 모두 「앞의 행 N개」가 기록이다. 행마다 `change` 가 들어 있다 | `projectMilestones.js:311`, `:589`, `projectGoals.js:508` | 전부터 + 이 change |
| 방의 알림 칩 | `pro_messages`(`kind='chip'`)의 `content.milestoneChange` · `content.goalsChange` — 기록 행의 id 를 가리킨다 | `projectGoals.js:678`, `:754` | 전부터 + 이 change |
| 함께하는 사람 | `pro_project_members`(테이블) | `server/sql/077_project_members.sql:20` | 전부터 |
| 프로젝트 ↔ 프로세스 건 | `pro_instance_projects`(테이블) | `server/sql/094_instance_projects.sql:9` | 전부터 |
| 단계 이름 표 · 프롬프트 | 스킬 파일 `skills/project-goals/rules.json` | — | **이 change** |
| 이 change 의 SQL | 그때의 `096_project_goals.sql` — 색인 하나뿐, 어디에도 적용하지 않았다. 지금은 아래 테이블로 다시 썼다 | `server/sql/096_project_goals.sql` | **이 change** |

PO 의 이해와 견주면:

- 맞다: 원칙 · 마일스톤 · 목표가 모두 메시지 테이블의 JSON 에 있다. 이 change 는 그 방식을 그대로 따라 목표를 더했다(내 판단이었고, 조사 04 에 「같은 방식으로 두면 따로 된 저장소가 생기지 않는다」고 적었다).
- 조금 다르다: 키 이름은 `content.milestone` 이 아니라 `content.projectMilestones` · `content.projectNote` · `content.projectGoals` 다. 채팅에 보이는 메시지가 아니라 화면에 안 보이는 `note` 행이다. 그래도 「구조 없는 JSON 이 메시지 테이블에 있다」는 점은 같다.
- 이미 테이블인 것: 사람, 프로세스 건 연결, 마일스톤 알림.
- 회사 단위에는 `pro_strategy_objectives`(관점 · 목표, KPI 는 JSON)가 따로 있다(`server/sql/024_agentic_bpm.sql:49`). 프로젝트와 이어져 있지 않다.

## 2. Essence 메타모델에서 가져올 것

Essence 는 「정의」(방법이 정해 둔 것)와 「실제」(이 프로젝트가 지금 어떤가)를 나눈다. 그대로 따른다.

| Essence | 가져오나 | 우리 이름 | 까닭 |
|---|---|---|---|
| Kernel · Practice (방법) | 가져옴 | 방법(method) | 줄 · 단계의 묶음에 판과 출처가 있어야 한다. 프랙티스 = 에이전트 스킬 |
| Area of Concern | 가져옴(열거형) | 관점 | 고객 · 해결책 · 일하는 방식 셋 |
| Alpha · Sub-alpha | 가져옴 | 줄(알파) | 핵심 이해관계자의 만족은 「이해관계자」의 하위 알파 |
| Alpha State | 가져옴 | 단계 | 순서가 있는 행 |
| Checkpoint | 가져옴 | 체크 포인트 | 정의의 일반 문장 + 프로젝트의 말로 쓴 문장 |
| Work Product | 일부 | 근거로 잇기만 | 산출물은 이미 폴더 · 파일로 있다. 「상세 수준」은 안 가져온다 — 쓰는 곳이 없다 |
| Activity · Activity Space | 안 가져옴 | — | 우리에게 활동은 대화의 턴과 프로세스 건이다. 정의를 따로 두면 아무도 채우지 않는다. 근거가 건 · 메시지를 가리키는 것으로 충분하다 |
| Competency | 안 가져옴 | — | 사람의 역량 등급은 인사 정보다. 이번 범위가 아니다 |
| Practice 가 알파를 올린다 | 가져옴 | 프로젝트가 쓴 스킬 | 어느 스킬을 어느 줄에 썼는지를 행으로 남긴다 |
| (Essence 에 없음) 목표 · KPI · 측정값 · 마일스톤 · 이해관계자 | 더함 | — | PO 가 요청한 것. Essence 는 마일스톤을 「알파마다 이르러야 할 상태」로만 본다 |

## 3. 테이블

이름은 모두 `pro_` 로 시작한다. SQL 은 `server/sql/096_project_goals.sql`(테이블 22개 · 뷰 2개, 더하기만 하고 여러 번 돌려도 된다). `tenant_id text not null` 이 모든 테이블에 있다. 예외는 `pro_project_backfill_issues` 하나다 — 회사를 정하지 못한 프로젝트의 목록이라 적을 회사가 없다. 아래에서 `project_id` 는 `pro_projects.id` 다(3.0).

```mermaid
erDiagram
  pro_threads ||--o| pro_projects : "하위 타입"
  pro_methods ||--o{ pro_alpha_defs : "가짐"
  pro_alpha_defs ||--o{ pro_alpha_defs : "하위 알파"
  pro_alpha_defs ||--o{ pro_alpha_state_defs : "단계"
  pro_alpha_state_defs ||--o{ pro_checkpoint_defs : "일반 체크"

  pro_projects ||--o{ pro_project_alphas : "프로젝트의 줄"
  pro_alpha_defs ||--o{ pro_project_alphas : "어느 정의"
  pro_project_alphas ||--o{ pro_project_alpha_states : "단계"
  pro_project_alpha_states ||--o{ pro_project_checkpoints : "이 프로젝트의 체크"
  pro_project_checkpoints ||--o{ pro_project_check_events : "판정 기록"
  pro_project_evidence ||--o{ pro_project_check_events : "근거"

  pro_projects ||--o{ pro_project_milestones : ""
  pro_project_milestones ||--o{ pro_project_milestone_targets : ""
  pro_project_alpha_states ||--o{ pro_project_milestone_targets : "그날까지 이를 단계"

  pro_projects ||--o{ pro_project_goals : ""
  pro_project_alphas ||--o{ pro_project_goals : "어느 줄의 목표"
  pro_project_milestones ||--o{ pro_project_goals : "언제까지"
  pro_project_goals ||--o| pro_project_kpis : "지표"
  pro_project_kpis ||--o{ pro_project_kpi_measures : "측정값"
  pro_project_evidence ||--o{ pro_project_kpi_measures : "근거"

  pro_projects ||--o{ pro_project_stakeholders : ""
  pro_project_stakeholders ||--o| pro_project_alphas : "만족의 줄"
  pro_projects ||--o{ pro_project_practices : "쓴 스킬"
  pro_project_alphas ||--o{ pro_project_practices : "어느 줄에"
  pro_projects ||--o{ pro_project_changes : "바뀐 기록"
  pro_messages ||--o{ pro_project_evidence : "가리킴"
```

### 3.0 상위 타입과 하위 타입 — `pro_threads` 와 `pro_projects`

`pro_threads` 는 모든 방의 공통(id · 주인 · 종류 · 이름 · 시각)을 가진 **상위 타입**이고, `pro_projects` 는 종류가 프로젝트인 방만의 속성을 가진 **하위 타입**이다. 하위 타입마다 테이블 하나, 같은 기본 키를 쓴다.

```mermaid
erDiagram
  pro_threads ||--o| pro_projects : "하위 타입 (같은 id, kind 가 project · project_trash 일 때만)"
  pro_threads ||--o{ pro_messages : "대화"
  pro_projects ||--o{ pro_project_principles : ""
  pro_projects ||--o{ pro_project_tools : ""
  pro_projects ||--o{ pro_project_milestones : ""
  pro_projects ||--o{ pro_project_goals : ""
  pro_projects ||--o{ pro_project_alphas : ""
  pro_projects ||--o{ pro_project_stakeholders : ""
  pro_projects ||--o{ pro_project_changes : ""
  pro_threads {
    uuid id PK
    uuid user_id "주인 (공통)"
    text kind "종류 (공통) — unique(id, kind)"
    text title "이름 (공통)"
  }
  pro_projects {
    uuid id PK "pro_threads.id 와 같은 값"
    text kind "project · project_trash 만 (check)"
    text tenant_id "회사"
    text purpose "목적"
    boolean purpose_pinned
  }
```

**`pro_projects`**

| 필드 | 타입 | 필수 | 값 |
|---|---|---|---|
| id | uuid PK | ○ | `pro_threads.id` 와 같은 값 |
| kind | text | ○ | `project` · `project_trash` 만(check). (id, kind) → `pro_threads(id, kind)` 복합 FK, `on update cascade on delete cascade` |
| tenant_id | text | ○ | 이 프로젝트의 회사 |
| purpose | text | | 목적(지금의 `intent`, 200자) |
| purpose_pinned | boolean | ○ | 사람이 정함 |
| read_up_to · milestones_read_up_to · goals_read_up_to | uuid | | 원칙 · 마일스톤 · 목표를 고치는 모델이 저마다 읽은 마지막 메시지 |
| principles_ready_at · milestones_ready_at · goals_ready_at | timestamptz | | 그 부분의 원본이 테이블로 넘어온 때. 비어 있으면 원칙 · 마일스톤은 옛 `note` 행을 읽는다. 목표는 한 번 찾아보았거나 정한 때다 |
| goals_fill_until | timestamptz | | 어느 서버가 목표 초안을 찾는 중인 동안의 기한. 두 서버가 같은 방을 함께 읽지 않게 한다 |
| created_at | timestamptz | ○ | |

- **DB 가 막는 것**: `pro_threads` 에 `unique(id, kind)` 를 더하고 복합 FK 를 건다. 프로젝트가 아닌 방에는 `pro_projects` 행을 붙일 수 없고(check), 프로젝트 방의 종류를 `chat` 등으로 바꾸면 cascade 가 check 에 걸려 실패한다.
- **휴지통**: `lib/roomTrash.js:114`, `:136` 이 `kind` 를 `project` ↔ `project_trash` 로 바꾼다. `on update cascade` 가 `pro_projects.kind` 를 따라 바꾸므로 코드는 그대로다. 같은 트랜잭션에서 `pro_projects` 행 하나에 잠금이 더 걸릴 뿐이다.
- **더 단순한 안(고르지 않음)**: `pro_projects` 에 `kind` 없이 id FK 만 두기. 프로젝트가 아닌 방에 행이 붙는 것을 DB 가 막지 못해 고르지 않았다.
- **공통 속성은 `pro_threads` 에만**(이름 · 주인 · 시각), 프로젝트 속성은 `pro_projects` 에만 둔다. 같은 값을 두 곳에 적지 않는다.
- **다른 종류도 같은 방식으로** 뒤에 하위 테이블을 둘 수 있다. 예: `process` 방의 `ref`(프로세스 건 번호), 공유로 생긴 방의 `share_ref`. 이번에는 옮기지 않는다.

**프로젝트 방에 행이 빠지지 않게**

- 프로젝트를 만드는 자리는 다섯이다: `server/index.js`, `lib/chatProject.js`, `lib/team/shares.js`, `lib/folders/templates.js`, `routes/team.js`. 모두 함수 하나(`lib/projectStore.js` 의 `createProject`)를 부른다. 이 함수는 한 문장(CTE)으로 `pro_threads` 와 `pro_projects` 를 함께 넣는다. 회사는 그 요청의 회사(`config.tenantId`)다.
- 코드 시험(PST-U-01 · PST-U-02)이 `insert into pro_threads` 에 `'project'` 를 직접 쓰는 곳이 그 함수 밖에 없는지 본다.
- 점검 스크립트(`server/scripts/project-orphans.mjs`)가 「프로젝트 방인데 `pro_projects` 행이 없는 것」을 센다. 시험과 배포 뒤 확인에 쓴다. 확인 질의(`server/sql/verify/096…`)는 빠진 것이 있으면 실패할 뿐 결과 표를 내지 않는다(배포 도구가 행 없는 결과만 통과로 본다).
- DB 트리거로 강제하지 않는다: 배포 때 SQL 이 먼저 적용되고 옛 서버가 잠깐 도는 동안 프로젝트 만들기가 실패하게 되기 때문이다.

**기존 프로젝트의 회사 정하기**(운영의 `pro_threads` 에는 회사 값이 없다)

이관 스크립트가 아래 차례로 **확실할 때만** 정한다.
1. 흔적을 먼저 본다: 함께하는 사람 행(`pro_project_members.tenant_id`), 묶인 건(`pro_instance_projects.tenant_id`), 작업 폴더(`pro_folders.tenant_id`). 모두 한 회사를 가리키고, 주인이 그 회사에 있으면(또는 주인이 어느 회사에도 없으면) 그 회사다.
2. 흔적이 없고 주인이 속한 회사가 하나뿐이면(`users`) 그 회사다.
3. 그 밖에는 **정하지 않는다**. 그 프로젝트는 `pro_projects` 행 없이 남기고 목록(`pro_project_backfill_issues` — project_id · 까닭 · 후보 회사들 · 찾은 때)에 적는다. 까닭은 넷이다.
   - `owner_many_no_trace` — 주인이 여러 회사에 있고 흔적이 없다
   - `owner_none_no_trace` — 주인이 어느 회사에도 없고 흔적도 없다
   - `traces_differ` — 흔적이 서로 다른 회사를 가리킨다
   - `traces_elsewhere` — 흔적이 주인이 속하지 않은 회사를 가리킨다

승인된 설계는 주인의 회사를 먼저 보았다. 구현은 흔적을 먼저 본다. 주인의 회사가 하나여도 흔적이 다른 회사를 가리키면 정하지 않으므로 더 조심스럽다.

정하지 못한 프로젝트는:
- 지금처럼 주인에게 보인다(사라지지 않는다). 새로 다른 회사에 보이게 되지 않는다 — 보이는 범위를 바꾸지 않는다.
- 원칙 · 마일스톤은 옛 `note` 행에서 **읽기만** 한다(대화가 원칙을 읽는 길이 끊기지 않게). 고치려 하면 409 `company_undecided` 와 「이 프로젝트의 회사를 정해야 고칠 수 있어요」라고 답한다. 목표는 정할 수 없고, 모델도 부르지 않는다.
- 사람이 회사를 정해 주는 스크립트(`project-assign-tenant.mjs <project> <tenant>`)를 돌리면 그때 행을 만든다. 그 회사가 있고 주인이 거기 속해 있어야 한다. 이미 정한 회사는 바꾸지 않는다. 짐작으로 채우지 않는다.

### 3.1 정의 (방법이 정해 둔 것)

**`pro_methods`** — 줄 · 단계의 묶음 한 판.

| 필드 | 타입 | 필수 | 값 |
|---|---|---|---|
| id | uuid PK | ○ | |
| tenant_id | text | ○ | 회사. 기본판은 `'*'` |
| key | text | ○ | 예: `essence-kernel` |
| kind | text | ○ | `kernel` · `practice` |
| title | text | ○ | |
| version | int | ○ | 고치면 새 판(행)을 만든다. 쓰이는 판은 지우지 않는다 |
| skill_name | text | | `practice` 일 때 그 에이전트 스킬의 이름 |
| source | text | ○ | `bundled` · `company` |
| seed | text | | 이 판을 만든 단계 표의 지문. 같은 표로 다시 심으면 새 판을 만들지 않는다 |
| created_at | timestamptz | ○ | |

유일: (tenant_id, key, version).

기본판은 스킬 `project-goals` 의 단계 표에서 심는다. 회사가 그 표를 고쳐 쓰면 그 회사의 새 판(`company`)이 생긴다. 앞의 판은 그대로 있고, 진행 중인 프로젝트는 시작할 때의 판을 계속 쓴다.

**`pro_alpha_defs`** — 줄(알파)의 정의.

| 필드 | 타입 | 필수 | 값 |
|---|---|---|---|
| id | uuid PK | ○ | |
| tenant_id | text | ○ | |
| method_id | uuid FK → pro_methods | ○ | |
| key | text | ○ | `opportunity` · `stakeholders` · `requirements` · `result` · `work` · `team` · `way` 또는 프랙티스가 더한 것 |
| area | text | ○ | `customer` · `solution` · `endeavor` |
| parent_id | uuid FK → pro_alpha_defs | | 하위 알파일 때 |
| title_ko · title_en | text | ○ | |
| ord | int | ○ | 보이는 순서 |

유일: (method_id, key).

**`pro_alpha_state_defs`** — 단계의 정의. 필드: id, tenant_id, alpha_def_id FK(필수), ord int(필수, 1부터), name_ko · name_en(필수). 유일: (alpha_def_id, ord).

**`pro_checkpoint_defs`** — 단계의 일반 체크 문장(프로젝트의 말로 다시 쓰기 전의 바탕). 필드: id, tenant_id, state_def_id FK(필수), ord, text_ko · text_en. 유일: (state_def_id, ord). **테이블만 있고 아직 채우거나 읽는 코드가 없다**(11절).

### 3.2 실제 (이 프로젝트의 값)

**`pro_project_alphas`** — 이 프로젝트가 가진 줄.

| 필드 | 타입 | 필수 | 값 |
|---|---|---|---|
| id | uuid PK | ○ | |
| tenant_id | text | ○ | |
| project_id | uuid FK → pro_projects on delete cascade | ○ | |
| alpha_def_id | uuid FK → pro_alpha_defs | | 프로젝트가 따로 더한 줄이면 비움 |
| parent_id | uuid FK → pro_project_alphas | | 하위 줄(핵심 이해관계자의 만족 등) |
| area | text | ○ | `customer` · `solution` · `endeavor` |
| title | text | ○ | |
| about | text | | 무엇의 줄인지 한 줄 |
| ord | int | ○ | |
| created_by_kind | text | ○ | `assistant` · `person` |
| created_by | uuid | | 사람일 때 |
| created_at | timestamptz | ○ | |

유일: (project_id, alpha_def_id) — 정의가 있는 줄은 프로젝트에 하나.

**`pro_project_alpha_states`** — 그 줄의 단계. 정의가 있으면 그것을 가리키고 이름을 옮겨 적는다(정의의 판이 바뀌어도 진행 중인 프로젝트는 흔들리지 않게). 필드: id, tenant_id, project_alpha_id FK(필수), state_def_id FK(선택), ord int(필수), name text(필수). 유일: (project_alpha_id, ord).

**`pro_project_checkpoints`** — 이 프로젝트의 말로 쓴 체크 포인트.

| 필드 | 타입 | 필수 | 값 |
|---|---|---|---|
| id | uuid PK | ○ | |
| tenant_id | text | ○ | |
| project_alpha_state_id | uuid FK | ○ | |
| checkpoint_def_id | uuid FK → pro_checkpoint_defs | | 어느 일반 문장에서 왔는지 |
| ord | int | ○ | |
| text | text | ○ | |
| written_by_kind | text | ○ | `assistant` · `person` |
| created_at | timestamptz | ○ | 판정이 하나도 없는 줄의 「멈춤」 날수를 여기서부터 센다 |
| retired_at | timestamptz | | 뺀 체크. 지우지 않는다(기록이 가리킴) |

**`pro_project_check_events`** — 체크의 판정 기록. 더하기만 한다. 지금 상태는 체크마다 가장 새 행이다.

| 필드 | 타입 | 필수 | 값 |
|---|---|---|---|
| id | uuid PK | ○ | |
| tenant_id | text | ○ | |
| checkpoint_id | uuid FK | ○ | |
| kind | text | ○ | `proposed`(AI 가 됐다고 제안) · `confirmed`(주인이 확인) · `rejected`(아니라고 함) · `checked`(근거 없이 직접) · `unchecked`(풂) · `reopen_proposed`(AI 가 더는 아니라고 제안) |
| by_kind | text | ○ | `assistant` · `person` |
| by_user | uuid | | 사람일 때 |
| evidence_id | uuid FK → pro_project_evidence on delete set null | | `proposed` · `reopen_proposed` 는 넣을 때 필수. 근거가 지워지면 비고, 화면은 「근거가 지워졌어요」 |
| confidence | numeric(3,2) | | 모델이 말한 확신(0~1). AI 의 제안에만 있고 화면에는 내보내지 않는다 |
| at | timestamptz | ○ | |

**`pro_project_evidence`** — 근거. 원문을 복사하지 않고 가리킨다.

| 필드 | 타입 | 필수 | 값 |
|---|---|---|---|
| id | uuid PK | ○ | |
| tenant_id | text | ○ | |
| project_id | uuid FK | ○ | |
| source_kind | text | ○ | `message` · `mail` · `file` · `instance` |
| message_id | uuid FK → pro_messages on delete cascade | | `message` 일 때. 메시지가 지워지면 근거 행(인용 포함)도 함께 지워진다 |
| mail_owner · mail_id | uuid · text | | `mail` 일 때 |
| file_ref | text | | `file` 일 때 — 폴더의 경로 |
| proc_inst_id | text | | `instance` 일 때. FK 없음(Classic 의 표) |
| quote | text | | 인용 한 줄(160자). 메시지가 지워지면 함께 지워진다 |
| at | timestamptz | ○ | |

체크 제약: source_kind 에 맞는 열 하나만 채운다. 지금 쓰는 것은 `message` 와 `mail`(프로젝트를 시작한 메일) 둘이다. `file` · `instance` 는 자리만 있다.

**`pro_project_milestones`** — 마일스톤. 지금 JSON 의 항목이 행이 된다.

| 필드 | 타입 | 필수 | 값 |
|---|---|---|---|
| id | uuid PK | ○ | |
| tenant_id | text | ○ | |
| project_id | uuid FK | ○ | |
| legacy_key | text | | 옮겨 온 항목의 옛 id(8자). 알림(`pro_agenda_items.source`)이 이것으로 이어져 있다. 화면과 API 가 쓰는 마일스톤의 id 는 `legacy_key` 가 있으면 그것, 없으면 `id` 다. 프로젝트 안에서 유일 |
| title | text | ○ | |
| starts_on | date | ○ | |
| ends_on | date | | 기간일 때. `ends_on > starts_on` |
| kind | text | ○ | `due` · `event` |
| done_at | timestamptz | | 끝낸 때 |
| pinned | boolean | ○ | 사람이 정함 |
| created_by_kind | text | ○ | `assistant` · `person` |
| created_by | uuid | | |
| evidence_id | uuid FK | | 그 날짜를 말한 곳 |
| confidence | numeric(3,2) | | |
| created_at | timestamptz | ○ | |
| removed_at | timestamptz | | 뺀 것(되돌릴 수 있게) |

유일: (project_id, starts_on, lower(title)) where removed_at is null.

**`pro_project_milestone_targets`** — 그날까지 줄마다 이르러야 할 단계. 필드: tenant_id, milestone_id FK, project_alpha_id FK, project_alpha_state_id FK(모두 필수). PK: (milestone_id, project_alpha_id).

**`pro_project_goals`** — 목표.

| 필드 | 타입 | 필수 | 값 |
|---|---|---|---|
| id | uuid PK | ○ | |
| tenant_id | text | ○ | |
| project_id | uuid FK | ○ | |
| title | text | ○ | |
| project_alpha_id | uuid FK | | 어느 줄의 목표인지 |
| milestone_id | uuid FK → pro_project_milestones | | 언제까지 |
| state | text | ○ | `draft`(AI 가 찾은 초안) · `active` · `achieved` · `partial` · `missed` · `dropped` |
| ord | int | ○ | |
| created_by_kind | text | ○ | `assistant` · `person` · `interview` |
| created_by | uuid | | |
| evidence_id | uuid FK | | |
| created_at · closed_at | timestamptz | ○ · | |

**`pro_project_kpis`** — 목표의 지표. 필드: id, tenant_id, goal_id FK(필수, 빼지 않은 것 가운데 유일 — 목표 하나에 지표 하나. 여럿이 필요해지면 유일 인덱스만 푼다), name(필수), unit, direction(`up` · `down`, 필수), base_value numeric, base_on date, target_value numeric(비어도 됨 — 목표값을 아직 모르는 지표가 있다), target_on date, removed_at(뺀 때). `base_on` · `target_on` 은 아직 적지 않는다. 지표를 빼면 `removed_at` 만 적고, 되돌리면 같은 행이 측정값과 함께 돌아온다.

**`pro_project_kpi_measures`** — 측정값. 한 줄이 한 번의 값이다. 필드: id, tenant_id, kpi_id FK(필수), value numeric(필수), measured_on date(필수), state(`proposed` · `confirmed` · `rejected`, 필수), by_kind, by_user, evidence_id FK, of_id FK → pro_project_kpi_measures(이 행이 답하는 행, 한 행에 답은 하나), at. 더하기만 한다: 제안은 `proposed` 행이고, 확인 · 거절은 그 제안을 `of_id` 로 가리키는 새 행이다. 직접 적은 값은 `confirmed` 행이다. 「지금 값」은 가장 새 `confirmed` 행이고(그것을 가리키는 `rejected` 가 있으면 비운 것), 기다리는 제안은 뒤의 어느 행도 가리키지 않는 `proposed` 행이다. 이 테이블과 `pro_project_check_events` 는 DB 의 트리거(`pro_project_append_only`)도 고치기 · 지우기를 막는다. 프로젝트를 아주 지울 때 함께 지워지는 것과, 근거가 지워져 `evidence_id` 가 비는 것만 지나간다.

**`pro_project_stakeholders`** — 이해관계자. 함께하는 사람(`pro_project_members`)과 다르다 — 방에 없는 사람도 있다.

| 필드 | 타입 | 필수 | 값 |
|---|---|---|---|
| id | uuid PK | ○ | |
| tenant_id | text | ○ | |
| project_id | uuid FK | ○ | |
| role | text | ○ | 「구매팀장」 같은 역할 |
| name | text | | 사람이 적었을 때만 |
| user_id | uuid | | 회사 구성원이면 |
| is_key | boolean | ○ | 핵심 결정권자 |
| wants | text | | 바라는 것 한 줄 |
| project_alpha_id | uuid FK | | 이 사람의 만족을 보는 하위 줄 |
| removed_at | timestamptz | | 뺀 때. 행은 지우지 않고, 되돌리면 같은 행이 돌아온다 |

**`pro_project_practices`** — 이 프로젝트가 어느 줄에 어느 스킬을 썼나. 필드: id, tenant_id, project_id FK, project_alpha_id FK, skill_name(필수), origin(`company` · `outside`), source_url, source_commit, license, adopted_by, adopted_at. 「써 보기」와 「가져오기」 때 적힌다. 줄을 펼치면 「이 줄에 쓴 스킬」에 이름 · 회사/바깥 · 출처 · 라이선스가 보인다. 바뀐 기록에는 남지 않고, 적지 못하면 서버 기록에 경고가 남는다.

**`pro_project_changes`** — 바뀐 기록 한 줄(되돌리기의 단위).

| 필드 | 타입 | 필수 | 값 |
|---|---|---|---|
| id | uuid PK | ○ | |
| tenant_id | text | ○ | |
| project_id | uuid FK | ○ | |
| subject | text | ○ | `goals` · `milestones` · `alphas` · `stakeholders` · `principles` |
| kind | text | ○ | `set` · `edit` · `propose` · `confirm` · `revert` … |
| by_kind · by_user | text · uuid | ○ · | |
| summary | text | ○ | 사람이 읽는 한 줄 |
| from_message_id | uuid FK → pro_messages on delete set null | | 그 말을 한 메시지 |
| reverts_id | uuid FK → pro_project_changes | | 무엇을 되돌렸는지 |
| detail | jsonb | | 바뀌기 전 · 뒤의 값 |
| at | timestamptz | ○ | |

`legacy_row_id uuid` — 옮겨 온 기록이면 옛 `note` 행의 id(옛 칩이 글을 찾을 수 있게). `reverts_id` 는 유일하다. 그래서 한 변경은 한 번만 되돌려진다.

**기록은 지우지 않는다.** 화면의 목록은 최근 것만 보이지만(목표 · 마일스톤 20줄, 원칙 21줄), 되돌리기는 20개에 묶이지 않는다. 되돌리지 못하는 것은 옮겨 온 옛 기록과 되돌리기 자체다. 목표를 처음 정한 기록은 가장 새것일 때만 되돌린다.

**인터뷰의 답**은 목표를 정한 기록(`subject=goals`, `kind=set`)의 `detail.interview` 에 있다. 건너뛴 질문은 없다.

**JSON 을 남기는 곳은 `detail` 하나다.** 되돌리려면 바뀌기 전 값이 필요한데, 대상(목표 · 마일스톤 · 체크)마다 꼴이 다르고 조회 조건으로 쓰지 않는다. 원본이 아니라 기록이다.

### 3.4 프로젝트 원칙

지금 `content.projectNote` 의 항목이 가는 곳:

| 지금(JSON) | 가는 곳 | Essence 로 보면 |
|---|---|---|
| `intent` · `intentPinned` | `pro_projects.purpose` · `purpose_pinned` | 기회 · 요구의 한 줄 요약 |
| `deliverables[]` (만들 것) | `pro_project_principles` kind `deliverable` | 작업 산출물의 이름 |
| `constraints[]` (지킬 것) | 〃 kind `constraint` | 일하는 법의 약속 |
| `decisions[]` (정한 것) | 〃 kind `decision` | 일하는 법의 약속 |
| `habits[]` (브라우저 습관) | 〃 kind `habit` (+ `site` · `how`) | 프랙티스에서 배운 것 |
| `habitsOff[]` (사람이 뺀 습관 — 다시 넣지 않음) | 〃 kind `habit`, `removed_at` 이 있고 `removed_by_kind='person'` | — |
| `tools[]` (쓰는 도구) | `pro_project_tools` | 프랙티스 · 자원 |
| `upTo` | `pro_projects.read_up_to` | — |
| 앞의 행들(바뀐 기록) | `pro_project_changes` subject `principles` | — |

**`pro_project_principles`**

| 필드 | 타입 | 필수 | 값 |
|---|---|---|---|
| id | uuid PK | ○ | |
| tenant_id | text | ○ | |
| project_id | uuid FK → pro_projects on delete cascade | ○ | |
| kind | text | ○ | `deliverable` · `constraint` · `decision` · `habit` |
| text | text | ○ | |
| ord | int | ○ | 보이는 순서 |
| pinned | boolean | ○ | 사람이 정함 — 모델이 손대지 않는다 |
| site | text | | `habit` 일 때 그 사이트 |
| how | text | | `habit` 일 때 `approved` · `shown` |
| task | text | | `habit` 일 때 어느 일에서 |
| by_kind · by_user | text · uuid | ○ · | `assistant` · `person` |
| from_message_id | uuid FK → pro_messages on delete set null | | 인용은 저장하지 않고 읽을 때 메시지에서 가져온다 |
| why · applies_when | text | | 왜 그런지 · 언제 지키는지 한 줄. 전부터 있던 값이다 |
| created_at · modified_at | timestamptz | ○ · | 만든 때 · 고친 때 |
| removed_at · removed_by_kind | timestamptz · text | | 뺀 것. 지우지 않는다(되돌리기 · 「다시 넣지 않음」) |

**`pro_project_tools`** — 필드: id, tenant_id, project_id FK, name(필수), kind(`browser_skill` · `connector` · `service` · `app` · `agent_skill` 등 지금의 목록), ref(등록된 이름), how, why, applies_when, pinned, ord, modified_at, removed_at. `kind` 는 비어도 된다.

한도(만들 것 5 · 지킬 것 6 · 정한 것 6 · 도구 8 · 글자 수)는 지금처럼 서버가 쓰기 전에 본다.

**모든 대화가 원칙을 읽는 길**

읽기 · 쓰기는 `lib/projectNote.js` 한 곳으로 모여 있었다. 테이블과 주고받는 일은 `lib/projectNoteStore.js` 가 맡고, 밖으로는 전과 같은 꼴의 계획 객체를 준다. 그래서 아래 읽는 쪽은 꼴을 바꾸지 않았다.

| 읽는 곳 | 무엇에 쓰나 | 회귀 시험 |
|---|---|---|
| `lib/agent.js` | 에이전트에게 가는 메시지 머리, 턴 뒤 고치기, 원칙 도구 | `projectPlan.integration`, `projectNote.test` |
| `lib/turnPlan.js` · `lib/roomRules.js` | 앞단 계획 · 방 판정이 읽는 상태 | `turnPlan*`, `roomRules*` |
| `lib/chatProject.js` | 프로젝트를 만들 때 첫 원칙 | `chatProject*` |
| `lib/browser.js` · `lib/agentBrowser.js` · `lib/browserHabits.js` | 브라우저 작업의 배경 · 습관 | `browser-*`, `browserHabits*` |
| `lib/localAgents/chat.js` | 로컬 에이전트의 배경 | `localAgents*` |
| `lib/chatFileRead.js` · `lib/pdfPageJobs.js` · `lib/ontology/declines.js` | 파일 읽기 · 거절 판단의 배경 | 각 모듈 시험 |
| `lib/projectMilestones.js` · `lib/projectGoals.js` | 채우기 · 인터뷰의 자료(목적) | 마일스톤 · 목표 통합 시험 |
| 화면 `ProjectNote.vue` · `ProjectPlanView.vue` | 시트 · 읽기 | Playwright 원칙 시나리오 |

바로잡음: 승인된 설계는 `routes/team.js` 가 공유로 생긴 프로젝트에 원칙을 옮긴다고 적었다. 사실이 아니다. `routes/team.js`(결과 모으기)와 `lib/team/shares.js`(공유로 시작)는 프로젝트를 만들 뿐 원칙을 옮기지 않는다. 그래서 둘은 `createProject` 만 부른다.

### 3.5 호출 상한

**`pro_project_call_log`** — 바깥 찾기와 비싼 모델 호출을 사람별 · 회사별로 세는 행(독립 검증 A3-1). 필드: id, tenant_id, user_id, kind(`outside` · `interview` · `draft` · `skills`), at. 하루 지난 행은 쓸 때 지운다. 여러 서버가 같은 행을 센다.

| 무엇 | 사람마다 | 회사마다 |
|---|---|---|
| 바깥에서 찾기 | 1시간 10번 | 하루 40번 |
| 질문 만들기 · 초안 만들기(합쳐서) | 1시간 10번 | — |
| 회사 스킬 찾기 | 1시간 30번 | — |

넘으면 429 `limit` 과 언제 다시 할 수 있는지를 답한다. 수는 스킬 `project-goals` 의 `rules.json` 에 있다. 세지 못하면(DB 오류 · 한도 없음) 503 `uncounted` 이고 아무것도 보내지 않는다. 부르기 전에 세므로 실패한 것도 한 번이다.

### 3.3 계산해서 보는 것 (저장하지 않음)

- 줄의 지금 단계: 아래부터 이어서 모든 체크의 가장 새 판정이 `confirmed` · `checked` 인 단계의 수. 체크가 하나도 없는 단계는 이른 것으로 치지 않는다. 서버의 순수 함수와 뷰 `pro_project_alpha_now` 가 같은 규칙이다(PST-I-08). 지금 제품 코드는 함수를 쓰고, 뷰는 시험 · 점검 · 뒤의 조회를 위한 것이다.
- 다음 마일스톤까지 갖춤 · 남음 · 멈춤: 위 뷰와 `pro_project_milestone_targets` 를 견줌.
- 「보드는 정의에서 바로 그린다」에 맞춰 단계 번호나 개수를 따로 적어 두지 않는다. 적어 두면 맞추는 일이 생긴다(고를 것 3).

## 4. 채팅 메시지와의 관계

- 원본은 위 테이블 한 곳이다. 원칙 · 마일스톤 · 목표를 `pro_messages` 의 `note` 행에 더는 쓰지 않는다.
- 방의 칩은 알리기만 한다: `content.projectChange = { changeId }`. 칩의 글 · 되돌리기 가능 여부는 `pro_project_changes` 에서 읽는다(`GET /api/threads/:id/project-changes?ids=…`). 옛 칩(`planChange` · `milestoneChange`)은 글만 보이고 되돌리기가 없다.
- 근거는 메시지를 가리킨다(`message_id`). 메시지가 지워지면 근거 행과 인용도 함께 지워진다(PO 12-26). 확인된 판정은 남고 「근거가 지워졌어요」로 보인다. 휴지통에 있는 동안은 지워진 것이 아니다.

## 5. 기존 것과 잇기

- **프로젝트**: `project_id` → `pro_projects.id` → `pro_threads.id`(방을 아주 지우면 함께 지워짐).
- **사람**: 권한은 지금처럼 `pro_threads.user_id`(주인)와 `pro_project_members`.
- **프로세스 건**: `pro_instance_projects` 로 이미 이어져 있다. 근거가 건을 가리킬 때는 `proc_inst_id` 를 글자로 둔다.
- **Classic 과의 경계**: Lite 는 `pro_*` 만 만들고 쓴다. `bpm_proc_inst` · `todolist` 등 Classic 의 표에는 열을 더하지 않고 FK 도 걸지 않는다.
- **마일스톤 알림**: 뷰 `pro_current_milestones` 를 같은 열 그대로 다시 만들었다. 프로젝트마다 `milestones_ready_at` 이 있으면 테이블을, 없으면(아직 옮기지 않았거나 회사를 정하지 못함) 가장 새 옛 `note` 행을 읽는다. 그래서 SQL 만 적용되고 아직 옮기지 않은 동안에도 알림이 끊기지 않는다. 항목의 id 는 `legacy_key`, 없으면 `id` 다.
- **회사 전략 목표**(`pro_strategy_objectives`): 이번에는 잇지 않는다. 뒤에 `pro_project_goals.objective_id` 를 더하면 된다.
- **스킬 파일**: 프롬프트와 한도는 스킬에 남는다. 단계 이름 표는 `pro_methods` 의 판을 만드는 씨앗으로만 쓴다(고를 것 2).

## 6. 테넌트 격리 · 권한

- 모든 행에 `tenant_id`. 자식 행의 `tenant_id` 는 부모와 같아야 한다(쓰기 함수에서 확인하고, 통합 시험으로 지킨다).
- RLS 를 켜고 정책은 두지 않는다. `anon` · `authenticated` 의 권한을 모두 거둔다. 서버(BFF)만 읽고 쓴다 — `pro_instance_projects` 와 같은 방식이다.
- 읽기: 주인 + 수락한 사람. 바꾸기: 주인. 지금과 같다.

## 7. 이관과 되돌리기

| 대상 | 운영에 있는 데이터 | 이관 |
|---|---|---|
| 목표 · 줄 · 체크 | 없음(이 change 는 병합되지 않았다) | 없음. 코드만 새 테이블로 바꾼다 |
| 마일스톤 | 있음 | 프로젝트마다 가장 새 `projectMilestones` 행의 항목을 `pro_project_milestones` 로. 옛 id 는 `legacy_key` 에. 앞의 행들의 `change` 는 `pro_project_changes` 로 |
| 원칙 | 있음 | 프로젝트마다 가장 새 `projectNote` 행을 3.4 의 표대로. 앞의 행들의 `change` 는 `pro_project_changes` 로 |
| 프로젝트 행 | — | `pro_projects` 를 3.0 의 규칙으로 채운다. 회사를 정하지 못한 것은 목록으로 |

- 여러 번 돌려도 같은 결과다(이미 옮긴 것은 건너뜀).
- **처음 고칠 때도 옮긴다**: 아직 옮기지 않은 프로젝트를 누가 고치면, 그 고침과 같은 트랜잭션에서 먼저 옮기고 고친다. 읽기만 할 때는 아무것도 쓰지 않는다. 목표를 처음 쓰면 마일스톤도 함께 옮긴다(목표가 마일스톤을 FK 로 가리키므로).
- 옛 `note` 행은 바로 지우지 않고 읽기 전용으로 남긴다(고를 것 6). 두 곳에 함께 쓰지 않는다.
- 옮기기 전의 변경에 달린 옛 칩과 옮겨 온 기록의 「되돌리기」는 없다(가리키던 행이 원본이 아니게 된다). 글은 그대로 보인다.
- 로컬 공용 Supabase 의 기존 데이터에는 이관을 돌리지 않았다. 시험은 따로 띄운 Postgres 에서 했다.
- 운영 적용은 Accept 뒤 배포 절차로만 한다.

### 스크립트

서버가 켜질 때 저절로 도는 것은 없다. 모두 사람이 `server` 폴더에서 `node scripts/<이름>` 으로 돌린다. 개수만 출력하고, 실패하면 1로 끝난다. 데이터를 바꾸는 스크립트는 `--dry-run` 으로 먼저 볼 수 있고(끝에 모두 되돌림), 프로젝트를 다루는 것은 `--project <id>` 로 하나만 할 수 있다.

| 스크립트 | 하는 일 |
|---|---|
| `project-seed-methods.mjs [--tenant <id>]` | 줄 · 단계의 기본판(또는 회사판)을 심는다. 안 돌려도 처음 쓸 때 심긴다 |
| `project-backfill.mjs` | 기존 프로젝트에 회사를 정해 `pro_projects` 행을 만든다. 못 정하면 목록에 적는다 |
| `project-assign-tenant.mjs <project> <tenant>` | 목록에 남은 프로젝트의 회사를 사람이 정한다. 그 뒤 옮기기 둘을 `--project` 로 돌린다 |
| `project-move-principles.mjs` · `project-move-milestones.mjs` | 옛 행의 원칙 · 마일스톤을 테이블로 옮긴다 |
| `project-orphans.mjs` | 확인 질의를 돌리고, 행이 없는 프로젝트 방을 직접 센다. 행도 없고 목록에도 없는 프로젝트가 있으면 1로 끝난다 |
| `project-export-principles.mjs` · `project-export-milestones.mjs` | 되돌릴 때: 테이블의 지금 값을 옛 꼴의 행 하나로 내보낸다. 마일스톤 알림의 연결도 맞춘다 |
| `project-purge-principles.mjs` · `project-purge-milestone-notes.mjs` | 옛 행을 지운다. 옮긴 지 30일이 지났고 빠짐없이 옮겨졌을 때만 지운다 |

### 배포 차례

1. SQL 096 적용(더하기만 하므로 옛 서버가 도는 동안에도 된다) → 확인 질의 `server/sql/verify/096_project_goals.sql`
2. 새 서버 배포
3. `project-seed-methods` → `project-backfill` → `project-move-principles` → `project-move-milestones`
4. `project-orphans`(빠진 것 0 확인). 목록에 남은 것은 사람이 `project-assign-tenant`

2와 4 사이에도 화면은 동작한다. 행이 없는 기존 프로젝트는 그동안 읽기만 된다. 그래서 3을 바로 이어서 돌린다.

### 되돌리기

1. 새 서버를 멈춘다.
2. 내보내기 스크립트 둘을 돌린다.
3. 옛 서버를 올린다.

옛 서버에는 목표가 없으므로 목표는 내보내지 않는다. 테이블에는 그대로 남는다. 내보낸 뒤 새 서버로 돌아오면 다시 옮기면 된다.

### 옛 행 지우기

- 저절로 돌지 않는다. 옮긴 지 30일 뒤 사람이 승인하고 돌린다.
- 먼저 `--dry-run` 과 확인 질의를 본다. 원칙의 질의는 스크립트 머리말에 있고, 「옮겼다고 적혔는데 기록이 없는 옛 행」이 0이어야 한다. 마일스톤 스크립트는 확인 질의의 결과를 지우기 앞뒤로 출력한다.
- 옮긴 뒤에 옛 서버가 쓴 행이 있으면 그 프로젝트는 지우지 않고 수만 알린다.

### 알고 있는 한계

- 옮긴 프로젝트에 옛 서버가 뒤늦게 쓴 원칙 · 마일스톤은 새 서버가 읽지 않는다. 그래서 옛 서버를 모두 내린 뒤 옮기기를 돌린다.
- 원칙 · 도구의 `why` · `applies_when` 은 어느 메시지에서 온 글인지 이어져 있지 않다. 그 메시지를 지워도 남는다.
- 바깥 찾기의 상한은 시도를 센다. 실패했거나 앞의 결과를 다시 보인 것도 한 번이다.
- 모델이 실패한 뒤 쉬는 10분은 서버마다 따로 센다. 서버가 여럿이면 서버 수만큼 다시 부를 수 있다.

## 8. 예시 (지어낸 프로젝트)

가나정밀의 「스마트 공장 견적 자동화 시범」.

`pro_project_stakeholders`

| role | name | is_key | wants | 만족의 줄 |
|---|---|---|---|---|
| 구매팀장 | (비움) | true | 견적이 하루 안에 오고 틀리지 않는다 | 구매팀장의 만족 |
| 영업팀 | (비움) | false | 회신 기준이 구매팀과 같다 | — |

`pro_project_alphas` (일부)

| area | title | 정의 | parent |
|---|---|---|---|
| customer | 기회 | opportunity | — |
| customer | 이해관계자 | stakeholders | — |
| customer | 구매팀장의 만족 | (없음) | 이해관계자 |
| solution | 결과물 | result | — |

`pro_project_alpha_states` · `pro_project_checkpoints` (기회)

| ord | 단계 | 체크 포인트 |
|---|---|---|
| 2 | 해결책이 필요함 | 견적이 늦어 놓친 주문이 있다는 것을 확인했어요 |
| 3 | 가치를 확인함 | 하루 빨라지면 얼마나 이득인지 숫자로 적었어요 |
| 3 | 가치를 확인함 | 사내에 설명할 한 장 자료가 있어요 |

`pro_project_check_events`

| 체크 | kind | by | 근거 | at |
|---|---|---|---|---|
| 견적이 늦어 놓친 주문이… | proposed | assistant | 메시지 「지난달 두 건을 놓쳤어요」 | 12-20 10:02 |
| 견적이 늦어 놓친 주문이… | confirmed | 윤가람 | 〃 | 12-20 10:05 |
| 하루 빨라지면 얼마나… | (행 없음 = 아직) | | | |

→ 기회의 지금 단계는 2 「해결책이 필요함」(계산).

`pro_project_milestones` · `pro_project_milestone_targets`

| title | starts_on | kind | 기회 | 이해관계자 | 결과물 |
|---|---|---|---|---|---|
| 시범 운영 시작 | 2027-01-12 | event | 3 가치를 확인함 | 4 뜻이 맞음 | 3 쓸 수 있음 |
| 넓힐지 정하는 보고 | 2027-02-26 | due | 4 해 볼 만함 | 5 내보내도 좋다고 함 | 4 내보낼 준비 됨 |

`pro_project_goals` · `pro_project_kpis` · `pro_project_kpi_measures`

| 목표 | 줄 | 마일스톤 | 지표 | 기준 | 목표값 | 측정값 |
|---|---|---|---|---|---|---|
| 견적 회신을 하루 안에 한다 | 결과물 | 시범 운영 시작 | 견적 회신 시간(일, 낮을수록) | 3 (12-01) | 1 | 2.2 (12-15, 확인) · 1.8 (12-22, 제안) |
| 구매팀장이 시범 결과를 보고 넓힐지 정한다 | 구매팀장의 만족 | 넓힐지 정하는 보고 | — | | | |

`pro_project_practices`

| 줄 | skill_name | origin | license |
|---|---|---|---|
| 기회 | proposal-draft | company | — |

방의 칩: `content.projectChange = { changeId: … }` → 「목표 · 확인할 것 1개」.

## 9. 고를 것

**1. 이번에 어디까지 테이블로 옮기나**

| 안 | 좋은 점 | 나쁜 점 |
|---|---|---|
| (가) 목표 쪽만. 마일스톤 · 원칙은 다음에 | 가장 작다. 운영 데이터 이관이 없다 | 목표 → 마일스톤 FK 를 걸 수 없어 글자 id 로 이어야 한다. PO 가 짚은 마일스톤이 그대로 남는다 |
| (나) 목표 + 마일스톤. 원칙은 바로 다음 change | 목표 · 목표 단계가 마일스톤과 FK 로 이어진다. 이관은 마일스톤 하나라 시험하기 쉽다 | 마일스톤 코드(읽기 · 쓰기 · 알림 뷰)를 고쳐야 한다. 원칙은 한동안 JSON |
| **(다) 목표 + 마일스톤 + 원칙 모두 — PO 가 고름** | 한 번에 끝난다 | 원칙은 모든 대화가 먼저 읽는 것이라 고칠 곳이 넓다. change 가 커져 검수가 어렵다 → 3.4 의 회귀 시험으로 지킨다 |

**2. 정의(줄 · 단계 표)를 어디에 두나**

| 안 | 좋은 점 | 나쁜 점 |
|---|---|---|
| **(가) DB 테이블. 스킬 파일은 기본판의 씨앗** (추천) | Essence 처럼 정의와 실제가 FK 로 이어진다. 회사가 화면에서 고칠 수 있다. 프랙티스(스킬)가 줄을 더할 수 있다 | 기본판을 넣는 절차와 판 관리가 생긴다 |
| (나) 스킬 파일에만. 프로젝트 행에 이름을 옮겨 적음 | 단순하다 | 정의가 구조로 남지 않는다. PO 가 말한 메타모델과 멀다 |

**3. 줄의 지금 단계를 저장하나**

| 안 | 좋은 점 | 나쁜 점 |
|---|---|---|
| **(가) 저장하지 않고 판정 기록에서 계산** (추천) | 어긋날 수 없다. 「정의에서 바로 그린다」와 같다 | 읽을 때 계산한다(프로젝트 하나에 체크 수십 개라 가볍다) |
| (나) 줄에 단계 열을 두고 함께 고침 | 읽기가 단순하다 | 두 곳을 맞춰야 한다 |

**4. 바뀐 기록**

| 안 | 좋은 점 | 나쁜 점 |
|---|---|---|
| **(가) 판정 · 측정값은 더하기만 하는 행, 그 밖의 고침은 `pro_project_changes`** (추천) | 누가 언제 무엇을 근거로 했는지가 행으로 남는다. 「원장 = 이벤트」 방향과 같다 | 테이블이 둘 더 있다 |
| (나) 모든 변경을 기록 테이블 하나에 JSON 으로 | 테이블이 적다 | 판정과 측정값이 다시 JSON 에 들어간다 |

**5. 프로젝트의 정체**

| 안 | 좋은 점 | 나쁜 점 |
|---|---|---|
| (가) 지금처럼 `pro_threads` 의 행 | 이관이 없다. 권한 · 사람 · 건 연결이 그대로다 | 프로젝트가 「대화방」에 묶여 있다 |
| (나) `pro_projects` 를 새로 두고 방과 1:1, 기존 연결도 모두 옮김 | 방 없는 프로젝트, 방 여럿인 프로젝트가 가능해진다 | 모든 프로젝트 코드와 테이블을 고쳐야 한다. 이 change 의 범위를 넘는다 |
| **(다) `pro_projects` 를 하위 타입으로 — 같은 id, 기존 연결은 그대로, 새 메타정보만 `pro_projects` 를 가리킴 — PO 가 고름** | 프로젝트만의 속성(회사 · 목적)이 제자리를 갖는다. 구성원 · 폴더 · 건 연결을 고치지 않는다. DB 가 종류를 지킨다 | 기존 프로젝트의 회사를 정해야 한다(정하지 못하면 목록으로). 만드는 자리 다섯을 한 함수로 모아야 한다 |

**6. 옮긴 뒤 옛 `note` 행**

| 안 | 좋은 점 | 나쁜 점 |
|---|---|---|
| **(가) 30일 읽기 전용으로 두었다가 지움** (추천) | 문제가 생기면 옛 코드로 바로 돌아갈 수 있다 | 한 달 동안 옛 행이 남는다(쓰지는 않는다) |
| (나) 옮기자마자 지움 | 원본이 처음부터 한 곳뿐이다 | 되돌리려면 내보내기 스크립트에만 기댄다 |

**7. 이해관계자의 이름**

| 안 | 좋은 점 | 나쁜 점 |
|---|---|---|
| **(가) 역할은 필수, 이름은 사람이 적었을 때만** (추천) | 바깥 사람의 이름을 AI 가 대화에서 뽑아 저장하지 않는다 | 화면에 역할만 보일 수 있다 |
| (나) AI 가 이름도 채움 | 누구인지 바로 보인다 | 개인 정보가 본인 모르게 쌓인다 |

## 10. 구현 차례 (승인됨)

1. SQL `096` 을 위 테이블 · 뷰 · RLS 로 다시 씀, 확인 질의 — 함
2. `createProject` 와 만드는 자리 다섯, 빠진 행 점검 — 함
3. 원칙 · 마일스톤 · 목표의 읽기 · 쓰기 · 기록 · 되돌리기를 테이블로. 방의 칩은 `changeId` 만 — 함
4. 옮기기 · 내보내기 · 옛 행 지우기 · 회사 정하기 스크립트 — 함(시험 DB 에서만 돌림)
5. 호출 상한(3.5) — 함
6. 스펙 델타 · design 을 실제에 맞춤 — 함. 다시 독립 검증, 영상 두 편 다시 — 아직

## 11. 만들며 달라진 것

| 승인된 설계 | 실제 | 까닭 · 남은 일 |
|---|---|---|
| 회사는 주인의 회사부터 본다 | 흔적부터 보고, 어긋나면 정하지 않는다 | 다른 회사에 보일 위험을 줄임(3.0) |
| 일반 체크 문장 `pro_checkpoint_defs` | 테이블만 있다. 심지도 읽지도 않고, `checkpoint_def_id` 는 늘 비어 있다 | 체크 문장은 모델이 프로젝트마다 쓴다. 일반 문장의 원본이 아직 없다 |
| 프랙티스 판(`kind=practice`, `skill_name`), 하위 알파의 정의(`parent_id`) | 자리만 있다 | 스킬이 줄을 더하는 기능이 아직 없다 |
| 측정값은 더하기만(고를 것 4) | 설계대로. 확인 · 거절 · 비우기도 새 행(`of_id`)이고, 뺀 지표는 `removed_at` 만 적는다. DB 의 트리거가 고치기 · 지우기를 막는다 | 처음 구현은 있던 행을 고쳤다. 2026-12-26 에 바로잡았다 |
| 이해관계자 | 빼면 `removed_at` 을 적고, 되돌리면 같은 행이 돌아온다 | 처음 구현은 행을 지웠다. 2026-12-26 에 바로잡았다 |
| 되돌리기 = 앞의 20개 | 20개에 묶이지 않는다 | 기록을 지우지 않으므로 |
| — | `*_ready_at` · `*_read_up_to` · `goals_fill_until` · `seed` · `created_at` · `why` · `applies_when` · `modified_at` 열 | 옮기는 동안의 읽기, 서버끼리의 차례, 전부터 있던 값을 잃지 않기 위해 |
