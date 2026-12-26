# ADR: 옛 프로젝트의 회사는 지금 테넌트로 보고, 처음 고칠 때 기록을 만들고 옮긴다

- 상태: 제안 · 2026-12-26 (구현 뒤 실제대로 적음)
- 고치는 결정: change `project-goals-alignment` 의 「회사는 확실할 때만 정하고, 아니면 읽기만」
- 스펙: [project-record](specs/project-record/spec.md) · [project-goals](specs/project-goals/spec.md) · [project-room](specs/project-room/spec.md) · [agent-browser](specs/agent-browser/spec.md)
- 새 SQL · 설정: 없음

## Context

원칙 · 마일스톤 · 목표는 `pro_projects`(회사 `tenant_id` 필수)와 그 아래 테이블에 있다. 그 테이블이 생기기 전에 만든 프로젝트에는 행이 없다. 앞 change 는 행을 한 번 도는 스크립트만 만들게 했고, 그 전에는 409 `company_undecided` 로 막았다. 그래서 스크립트가 돌기 전에는 옛 프로젝트 모두가, 돈 뒤에도 주인이 여러 테넌트에 있는 프로젝트가 막힌다. PO: 「회사라함은 그냥 지금 테넌트인데...」

## Goals / Non-Goals

- 한다: 옛 프로젝트를 바로 고치게 한다. 옛 내용을 잃지 않는다. 다른 테넌트에 보이지 않는다.
- 하지 않는다: 프로젝트를 다른 테넌트로 옮기는 화면.

## 어떻게 되나

```mermaid
flowchart TD
  R[요청 · 지금 테넌트] --> A{권한이 있나}
  A -- 없음 --> X[404 · 403, 쓰지 않음]
  A -- 있음 --> B{pro_projects 행}
  B -- 지금 테넌트 --> W
  B -- 다른 테넌트 --> N[404]
  B -- 없음 --> C{주인이 지금 테넌트에 있고<br/>흔적이 없거나 지금 테넌트를 포함}
  C -- 아니오 --> N
  C -- 예, 보기 --> O[옛 행을 읽음 · 쓰지 않음]
  C -- 예, 고치기 --> T
  subgraph T[한 트랜잭션]
    L[방 잠금] --> I[행 만들기<br/>on conflict do nothing] --> H[행 잠금 · 다시 확인] --> M[원칙 · 마일스톤 옮기기] --> W[고치기]
  end
```

### 구조

```mermaid
classDiagram
  class projectStore { <<module>>
    standingOf(threadId)
    withProject(threadId, fn)
    addRow(run, thread, tenant)
    oursSql(t, tenant)
  }
  class projectNoteStore { <<module>>
    movePrinciples(tx)
  }
  class projectMilestoneStore { <<module>>
    moveOne(tx)
  }
  class projectGoals { <<module>>
    claimFill(threadId, ms)
  }
  class projectBackfill { <<module>>
    decideCompany()
    assignOne(tx, tenant)
  }
  class pro_threads { <<table>>
    id
    user_id
  }
  class pro_projects { <<table>>
    id
    tenant_id
    principles_ready_at
    milestones_ready_at
  }
  projectStore --> projectNoteStore : 처음 고칠 때
  projectStore --> projectMilestoneStore : 처음 고칠 때
  projectGoals --> projectStore : withProject
  projectBackfill --> projectStore : addRow
  projectStore --> pro_projects : 잠금 · 만들기
  pro_projects --> pro_threads : 같은 id
```

### 두 서버가 함께 처음 고칠 때

```mermaid
sequenceDiagram
  participant A as 서버 A
  participant D as Postgres
  participant B as 서버 B
  A->>D: 방 잠금(key share) · 행 만들기
  B->>D: 방 잠금(key share) · 행 만들기
  Note over D,B: B 는 A 가 끝나기를 기다린다
  A->>D: 원칙 · 마일스톤 옮기기 · 고치기
  alt A 가 성공
    A->>D: commit
    D-->>B: 행이 이미 있음 → 잠그고 회사를 다시 읽음
    alt 같은 테넌트
      B->>D: 이미 옮겼으므로 고치기만 · commit
    else 다른 테넌트
      B->>D: rollback → 404
    end
  else A 가 실패
    A->>D: rollback(행도 없음)
    D-->>B: B 가 만들고 옮기고 고친다
  end
```

배포 변화 없음.

| 하는 일 | 자리 |
|---|---|
| 우리 프로젝트인지(흔적 · 주인) | `projectStore.js` `tracesSql` · `oursSql` · `standingOf` |
| 행 만들기 · 옮기기 · 고치기 | `projectStore.js` `addRow` · `withProject` |
| 옛 원칙 · 마일스톤 옮기기 | 있던 `projectNoteStore.movePrinciples` · `projectMilestoneStore.moveOne` 를 그대로 |
| 한꺼번에 옮기기 | 있던 스크립트. 행 만들기는 같은 `addRow` 를 쓴다 |

새 모듈과 새 라이브러리는 없다. 옮기는 규칙이 둘로 갈라지지 않도록 스크립트와 서버가 같은 함수를 쓴다.

## 결정

1. **서버가 켜질 때나 열 때가 아니라, 권한이 있는 사람이 처음 고칠 때 만든다.** 열 때 만들면 여러 테넌트에 있는 주인이 잘못된 테넌트에서 한 번 열어 본 것만으로 회사가 정해진다.
2. **흔적이 이긴다.** 흔적이 다른 테넌트만 가리키면 지금 테넌트에서는 404 다. 흔적이 여럿이고 지금 테넌트가 있으면 지금 테넌트다. 흔적이 여럿인데 지금 테넌트가 없어도 404 다.
3. **주인이 지금 테넌트에 없으면 만들지 않는다.** 흔적이 주인이 속하지 않은 테넌트만 가리키면 어느 테넌트에서도 고칠 수 없다. 이런 프로젝트는 관리자가 `project-assign-tenant.mjs` 로 정한다.
4. **어느 것을 먼저 고쳐도 원칙과 마일스톤을 함께 옮긴다.** 하나만 옮긴 상태를 남기지 않는다. 행만 있고 옮기지 않은 프로젝트(스크립트가 중간에 멈춘 경우)도 같은 길이다.
5. **주인의 턴 뒤에 AI 가 채우고 고치는 것도 주인의 고치기다.** 그 턴은 주인이 지금 테넌트에서 말한 것이다. 열어 보기만 할 때는 AI 가 채우지 않는다. 목표를 찾을 때는 한 서버만 읽도록 행에 표시를 해야 하므로 모델에게 묻기 전에 행을 만든다. 모델이 실패해도 행은 남지만 있던 내용은 그대로다.
6. **읽는 길 모두 같은 규칙이다.** 화면뿐 아니라 대화가 읽는 원칙, 내 프로젝트의 원칙 목록도 다른 테넌트의 옛 프로젝트를 내놓지 않는다.
7. **`canAdd: true` 는 답에 남긴다.** 새로 고치지 않은 탭의 옛 화면이 이 값으로 「더하기」를 그린다.

## 여러 사용자 · 여러 서버

- 잠금은 방(`pro_threads` FOR KEY SHARE) 다음 프로젝트(`pro_projects` FOR NO KEY UPDATE) 순서로, 휴지통과 같다. 서로 물리지 않는다.
- 행이 없을 때는 잠글 것이 없다. 두 서버가 함께 `insert … on conflict do nothing` 을 하면 뒤의 것은 앞의 트랜잭션이 끝나기를 기다린다. 그 뒤 행을 잠그고 회사를 다시 읽는다. 앞의 것이 다른 테넌트의 것으로 만들었으면 404 다.
- 옮기기는 행의 잠금 안에서 `principles_ready_at` · `milestones_ready_at` 이 빌 때만 한다. 그래서 한 번이다.
- 서버 메모리에 기억하는 것은 없다.

## 한 번 도는 이전 작업과의 관계

꼭 돌려야 하는 것은 아니게 되었다. 아무도 고치지 않은 프로젝트까지 옮기고 옛 메시지 행을 지울 준비를 할 때 쓴다. 앞 · 뒤 · 같은 때에 돌아도 된다.

## 위험

- 여러 테넌트에 있는 주인이 엉뚱한 테넌트에서 먼저 고치면 그 테넌트의 것으로 굳는다. 흔적이 없는 프로젝트에만 생긴다. 화면에는 옮기는 길이 없다.
- 첫 고치기 한 번은 옮기는 시간만큼 더 걸린다.

## 고르지 않은 것

- **이전 작업만 서둘러 돌린다**: 주인이 여러 테넌트에 있는 프로젝트가 계속 막힌다.
- **서버가 켜질 때 모두 옮긴다**: 서버가 여러 대면 함께 돌고, 지금 테넌트를 알 수 없다.
- **회사를 고르는 화면**: PO 의 뜻과 다르다. 프로젝트를 다른 테넌트로 옮기는 화면은 범위 밖이다.

## 되돌리기

코드만 앞 판으로 돌리면 된다. 그 사이 만들어진 행은 앞 판도 그대로 읽는다. 아직 고치지 않은 옛 프로젝트는 다시 막힌다.
