# `pro_threads` 는 무엇을 담는 테이블인가

**대화방 목록**이다. 한 행이 방 하나이고, 프로젝트는 그중 `kind='project'` 인 방이다. 프로젝트 전용 테이블은 없다.

## 1. 지금의 구조

```mermaid
erDiagram
  pro_threads ||--o{ pro_messages : "방의 대화"
  pro_threads ||--o{ pro_project_members : "함께하는 사람"
  pro_threads ||--o| pro_thread_folders : "작업 폴더"
  pro_threads ||--o{ pro_instance_projects : "묶인 프로세스 건"
  pro_threads ||--o{ pro_project_forks : "작업본"
  pro_threads ||--o{ pro_project_handovers : "폴더 맡기기"
  pro_threads ||--o| pro_drive_syncs : "드라이브 동기화"
  pro_threads {
    uuid id PK
    uuid user_id "주인"
    text kind "방의 종류"
    text title "방 이름 = 프로젝트 이름"
    text status "AI 상태. working, needs_input, 빈 값"
    text conversation_id "에이전트 쪽 대화 번호"
    text ref "process 방이면 프로세스 건 번호"
    text share_ref "공유로 생긴 방의 출처"
    timestamptz created_at
    timestamptz updated_at
  }
  pro_messages {
    uuid id PK
    uuid thread_id FK
    text role "user, agent, system"
    text kind "text, file, task, note 등"
    jsonb content "내용. 원칙, 마일스톤, 목표가 지금 여기 있다"
    timestamptz created_at
  }
  pro_project_members {
    uuid thread_id FK
    uuid user_id
    text tenant_id
    text state "invited, accepted 등"
  }
  pro_thread_folders {
    uuid thread_id FK
    uuid folder_id FK
    text mode "project, ref"
  }
  pro_instance_projects {
    text tenant_id
    text proc_inst_id
    uuid thread_id FK
  }
```

이 밖에 방 규칙(`pro_room_rules`), 맡기기 사건(`pro_project_handover_events`), ERP 처리(`pro_erp_sagas`)도 이 테이블을 가리킨다.

### 방의 종류 (`kind`)

| 값 | 무엇 |
|---|---|
| `chat` | 일반 채팅 |
| `project` | 프로젝트 방 |
| `process` | 프로세스 건 하나의 방(`ref` 에 건 번호) |
| `team` | 팀 대화를 돕는 방 |
| `files` | 팀에 올린 파일을 담는 방(목록에 보이는 대화가 아님) |
| `trash` | 휴지통에 넣은 대화를 담는 방 |
| `project_trash` | 휴지통에 넣은 프로젝트 |

### 프로젝트로서 없는 것

회사(`tenant_id`), 목적, 기간, 진행 상태. `status` 는 AI 가 일하는 중인지를 나타낼 뿐 프로젝트의 상태가 아니다.

## 2. 제안: 프로젝트 테이블을 따로 두고 방과 1:1 로 잇기

```mermaid
erDiagram
  pro_threads ||--o| pro_projects : "하위 타입 — 같은 id, kind 가 project · project_trash 일 때만"
  pro_threads ||--o{ pro_messages : "대화만"
  pro_projects ||--o{ pro_project_principles : "원칙"
  pro_projects ||--o{ pro_project_milestones : "마일스톤"
  pro_projects ||--o{ pro_project_goals : "목표"
  pro_projects ||--o{ pro_project_alphas : "Essence 알파"
  pro_projects ||--o{ pro_project_stakeholders : "이해관계자"
  pro_projects {
    uuid id PK "pro_threads.id 와 같은 값"
    text kind "project · project_trash 만 (check, 복합 FK)"
    text tenant_id "회사"
    text purpose "목적"
    text lifecycle "active, done, stopped"
    date starts_on
    date ends_on
  }
```

- `pro_projects.id` 는 방의 id 와 같은 값이다. 지금 방을 가리키는 구성원 · 폴더 · 프로세스 건 연결은 고치지 않는다.
- 새 메타정보 테이블은 방이 아니라 `pro_projects` 를 가리킨다.
- 이름과 주인은 `pro_threads` 에만 둔다. 두 곳에 적으면 맞춰야 한다.


## 3. 상위 타입과 하위 타입 (PO 12-26)

`pro_threads` 는 모든 방의 공통(id · 주인 · 종류 · 이름 · 시각)을 가진 상위 타입이고 `pro_projects` 는 프로젝트 방만의 속성을 가진 하위 타입이다. 하위 타입마다 테이블 하나, 같은 기본 키. `pro_threads` 에 `unique(id, kind)`, `pro_projects` 에 `kind` 와 check · 복합 FK(on update cascade)를 두어 프로젝트가 아닌 방에는 행이 붙지 못한다. 자세한 것은 `data-model.md` 3.0.
