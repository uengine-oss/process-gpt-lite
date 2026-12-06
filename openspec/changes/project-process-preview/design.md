# ADR: 프로젝트의 사건에서 진행 흐름을 찾아 패널에 미리 보여 준다 — 원천은 어댑터로 모으고, 단계는 모델이 묶고, 순서는 기존 마이닝 코드로 정한다

- 상태: 제안 · 2026-12-07
- 결정 기록: D-1207-23(찾는 기준 · 위치) · D-1207-24(틀로 저장하는 첫 버전) — 위임 판단, process-gpt `docs/decisions/2026-12.md`
- 스펙: `openspec/specs/project-room` 「프로젝트에서 찾아낸 흐름 — 사건에서 진행 단계를 찾아 프로젝트 패널에 미리 보여 준다」 · 「찾아낸 흐름을 틀로 저장한다 — 주인만, 프로젝트마다 하나」(이 변경의 ADDED 델타)
- 설계 노트: 이 문서(별도 `docs/` 노트 없음)
- PR: uengine-oss/process-gpt-lite (브랜치 `feat/project-process-preview`, 초안)
- 작업 보드: change `project-process-preview`

## Context

- 12-07 휴대폰 녹화(1:55~2:35)에서 사용자가 한 말:
  - 「여기서 식별된 프로세스를 미리 좀 볼 수 있어도 좋고」
  - 「마이닝된 프로세스가 발견이 된다 같은 게 어딘가 나올 수 있겠지」
  - 「이 프로젝트 원칙과 이러한 주요 일정들이 어떻게 이제 맞물리고 핸드오버 한 그 관계가 여기에서 이제 식별이 돼서 … 이 프로젝트를 관리하는 어떤 하나의 틀처럼 프로세스로 잡힐 수 있다」
- Lite에는 회사 프로세스 지도, 메일 마이닝, 지도 건의 BPMN이 이미 있다. 하지만 한 프로젝트 안에서 일이 흘러간 모습은 어디에도 보이지 않는다.
- 프로젝트 방에는 이미 사건이 쌓이고 있다.
  - 마일스톤 칩(`content.milestoneChange`, 12-06).
  - 사람 구분선(`content.members`, 077).
  - 작업본 기록 `pro_project_forks`(078)와 「돌려보내기」 칩.
  - 프로젝트 폴더 변형의 「인계하기」 기록(`handover_events`, `source chat_handover`).
- 폴더 맡기기(`project-folder-view-handover`)는 사용자 피드백을 바탕으로 방식을 다시 정하는 중이다. 범위를 sparse로 할지, 전체 작업본에 범위 병합을 적용할지는 아직 정해지지 않았다. 이 변경에서는 해당 사건의 형식이 확정되었다고 보지 않는다.

## Goals / Non-Goals

**Goals:**
- 이미 쌓인 사건(마일스톤 · 참여 · 포크 · 인계)만으로 흐름을 찾아 프로젝트 패널에 보여 준다.
- 폴더 맡기기 원천은 나중에 연결한다. 연결할 때는 상태 이름 수준(「맡김 · 받음 · 돌려줌 · 반영 · 되돌림」)으로만 받는다.
- 「같은 단계인가」 · 「단계 이름」은 모델이 판단한다. 낱말 규칙은 쓰지 않는다.
- 순서와 넘김, 그림은 회사 지도와 같은 마이닝 코드(`lib/ontology/stats.js`, `lib/ontology/casebpmn.js`)로 만든다.
- 처음 찾았을 때 방에 한 번 알린다.
- 주인이 「틀로 저장」을 할 수 있다(첫 버전은 저장까지).
- SQL 없이 일반 Lite 배포에 포함한다.

**Non-Goals:**
- 폴더 맡기기 기능과 해당 사건 기록(→ `project-folder-view-handover`).
- 저장한 틀로 새 프로젝트를 시작하거나 회사 지도 후보로 올리는 일(다음 변경).
- 회사 전체 지도의 병합 규칙 변경.
- 프로젝트 원칙(`projectNote`)을 사건으로 집계하기. 원칙은 모델에 프로젝트의 목적으로만 전달한다.

## Decisions

### 1. 원천마다 어댑터 하나 — 같은 형식으로 모으고, 폴더 맡기기는 연결할 자리만 둔다

`lib/projectFlow.js`는 원천마다 읽기 함수를 하나씩 두고, 모든 사건을 같은 형식 `{ source, state, at, actor?, to?, subject? }`로 바꾼다. 원천과 상태는 다음과 같다.

| 원천 | 읽는 곳 | 상태 |
| --- | --- | --- |
| milestone | 방의 마일스톤 칩 · 현재 목록에서 날짜가 지난 항목 | filled · added · changed · removed · passed |
| member | 방의 사람 구분선 | invited · joined · left |
| fork | `pro_project_forks`(없으면 빈 원천) · 「돌려보내기」 칩 | made · requested · returned · merged · discarded |
| handover | 프로젝트 폴더(`settings.project`)를 가리키는 `handover_events` | handed · finished |
| folder | `registerSource('folder', read)`로 연결하는 원천 | 「맡김 · 받음 · 돌려줌 · 반영 · 되돌림」(또는 영어 키) |

- 이 파일은 폴더 맡기기를 직접 읽지 않는다. 해당 변경에서 `registerSource('folder', ({ thread }) => [...])`로 원천을 연결한다. 이 파일은 사건의 `state`를 다섯 상태 이름 중 하나로만 받고, 알 수 없는 상태나 시각이 없는 사건은 버린다. 따라서 해당 기능이 sparse를 쓰든 전체 작업본 + 범위 병합을 쓰든, 상태 이름만 맞추면 이 파일은 바뀌지 않는다.
- 원천 하나가 실패하면(테이블 없음 또는 읽기 오류) 해당 원천만 비우고 나머지 원천으로 찾는다.
- 사람 이름은 모델에 보내지 않는다. 행위자는 역할로 바꾼다: 프로젝트 주인이면 주인, 그 밖의 사람이면 참여자, 사람이 없으면 AI, 날짜가 지난 일이면 일정.
- 대상 글에도 이름이 들어갈 수 있다(함께하는 사람이 수정한 칩 「○○ 님이 …」, 기본 이름을 쓰는 포크 「○○의 작업본」). 서버가 아는 이 프로젝트 사람들의 이름(주인 · 함께하는 사람의 프로필 이름, 사건의 행위자 이름)을 대상 글에서 그대로 찾아 역할로 바꾼 뒤 보낸다(`maskNames`, 두 글자 이상인 이름만). 뜻을 판단하는 규칙이 아니라 이미 아는 이름을 그대로 치환하는 것이다.
- 원천 쿼리는 현재 회사(`config.tenantId`)의 행만 읽는다. 같은 사람이 두 회사에서 같은 방을 쓰더라도 다른 회사의 포크 · 인계가 섞이지 않도록 하기 위해서다.

**선택하지 않은 안:**
- 모든 기능이 새 사건 테이블(`pro_project_events`)에 기록하도록 하기 — 운영 SQL이 필요하다. 각 기능의 기록 위치를 수정해야 하고, 이미 쌓인 사건도 다시 채워야 한다. 원천은 이미 모두 남아 있다.
- 폴더 맡기기 사건의 형식을 지금 정해 `handover_events`에서 읽기 — 해당 기능은 아직 재설계 중이다(조정자 지시).

### 2. 언제 찾나 — 사건 6개 이상 · 원천 2가지 이상, 이후에는 사건이 3개 늘 때마다(위임 판단 D-1207-23)

- 사건이 너무 적으면 흐름이라고 부를 만한 것이 없다. 원천이 하나뿐이면(예: 마일스톤만) 「넘김」이 없어 지도처럼 보이지 않는다. 그래서 「6개 이상 · 2가지 이상」으로 정했다.
- 찾은 뒤에는 사건이 3개 늘 때마다 다시 찾는다. 대화 한 턴마다 모델을 호출하지 않기 위해서다.
- 찾는 시점은 두 가지다. 하나는 패널이 흐름을 읽을 때(`GET /threads/:id/flow`)이고, 다른 하나는 프로젝트 방의 턴이 끝난 뒤(`lib/agent.js` → `checkSoon`, 방마다 60초에 한 번만 확인)다. 둘 다 백그라운드에서 실행하며, 한 방에서는 한 번에 하나만 실행한다.
- 모델 호출이 실패하면(오류 · 잘린 답) 10분 동안 해당 방에서 다시 묻지 않는다. 모델이 답했지만 흐름을 찾지 못했다면(낮은 확신 · 부족한 단계 · 형식 불일치) 시간이 지나도 같은 사건으로는 다시 묻지 않고, 이후 사건이 3개 늘면 다시 묻는다.
- 사건은 최근 120개(`maxEvents`)만 모델에 보낸다. 다시 찾을지는 전체 사건 수와 흐름이 읽은 마지막 사건(`upTo`) 이후에 새로 생긴 사건 수로 판단한다. 따라서 사건이 120개를 넘은 프로젝트에서도 계속 다시 찾는다.
- 함께하는 사람이 패널을 열어도 찾는다. 다만 칩 · 단계 이름 · 그림의 레인은 프로젝트에 속하므로 주인의 언어로 만든다(`withLang(langOf(주인))`).
- 이 수치는 모두 스킬 `project-flow`의 `rules.json`(`minEvents` · `minSources` · `refreshEvents` · `checkSeconds` · `failMinutes`)에 있다. 회사가 바꿀 수 있다.

**선택하지 않은 안:** 사람이 「흐름 찾기」를 누를 때만 찾기 — 「발견이 된다 같은 게 어딘가 나올 수 있겠지」는 저절로 나타나기를 바라는 말이다.

### 3. 단계 묶기와 이름 짓기는 모델이, 순서 · 넘김 · 그림은 마이닝 코드가

- 모델(앞단 모델, 스킬 `project-flow` `prompts/steps.md`)은 번호가 붙은 사건 목록을 읽는다. 한 줄은 「번호 · 때 · 역할 · 무슨 일 · 대상」이다. 모델은 `{ name, steps: [{ name, events: [e1, …] }], confidence }`로 답한다.
- 서버는 답의 형식만 확인한다. 보여 준 번호만 받고, 한 사건은 한 단계에만 넣으며, 단계는 2~8개, 확신은 0.5 이상이어야 한다. 같은 이름의 단계는 하나로 합친다.
- 순서와 넘김은 사건의 시각을 기준으로 만든다. 사건을 단계로 바꾼 뒤 `toCases` → `graphOf`(회사 지도의 계산 방식과 같다)를 거쳐 단계별 최초 · 최종 시각, 가장 많이 수행한 역할, 단계 사이의 넘김 수를 얻는다. 같은 단계로 되돌아간 경로도 넘김으로 남는다.
- 그림은 지도 건의 BPMN과 같은 생성기(`createBpmnXml`)로 그린다. 역할마다 레인을 하나씩 두고, 시작 → 첫 단계, 마지막 단계 → 「지금」을 연결한다. 세로(좁은 칸)와 가로(「크게 보기」) 두 벌을 만든다.

**선택하지 않은 안:**
- 원천 · 상태를 그대로 단계로 쓰기(「마일스톤 더함」 → 「포크」 …) — 사람에게는 수행한 일이 아니라 시스템 사건 이름으로 보인다. 다음 프로젝트의 틀로 쓸 수도 없다.
- 단계 이름을 낱말 표로 정하기 — 규칙 금지(정규식 · 낱말 목록 없음). PF-U-07이 판단 코드에 낱말 목록이 없는지 확인한다.

### 4. 저장 위치는 방의 메시지 행 — SQL 없음

- 흐름은 `pro_messages`의 `role system`, `kind note` 행에 있는 `content.projectFlow`에 저장한다. 가장 최근 행이 현재 흐름이며, 행은 최대 5개(`keepRows`)까지 남긴다.
- 틀은 `content.projectFlowTemplate` 행에 저장한다. 프로젝트마다 하나만 두고, 다시 저장하면 이전 행을 지운다.
- `note` 행은 채팅 목록과 대화 옮기기에서 이미 건너뛴다. 마일스톤(`projectMilestones`) · 원칙(`projectNote`)과 같은 방식이다.

### 5. 위치는 「마일스톤」 아래, 「사람」 위(위임 판단 D-1207-23)

- 녹화에서 사용자는 마일스톤을 보며 「여기 마일스톤 잘 들어왔네 … 이런 흐름으로」라고 말했다. 일정과 흐름이 맞물리는지를 함께 확인하는 자리다. 그래서 마일스톤 바로 아래에 두었다.
- 넓은 화면에서는 오른쪽 목록(`ArtifactList.vue`)에, 좁은 화면에서는 입력창 옆 상자(`ArtifactStack.vue`)에 둔다. 마일스톤과 같은 규칙이다.
- 단계는 알약 모양으로 차례로 배치하고, 화면이 좁으면 줄을 바꾼다. 「흐름도」를 누르면 BPMN을 펼친다(기본은 접힘). 처음부터 그림을 펼치면 휴대폰의 상자가 너무 길어진다.

### 6. 처음 찾았을 때만 방에 칩 표시

- 처음 찾으면 방에 「이 프로젝트의 진행 흐름을 찾았어요: 단계 → 단계 …」 칩(`content.projectFlowFound`)을 남긴다. 다시 찾을 때는 이 칩이 방에 있는지 확인하고, 있으면 추가하지 않는다(서버 메모리가 아니라 방의 기록으로 판단).
- 칩의 「흐름 보기」는 마일스톤 칩의 「마일스톤 보기」와 같은 경로(`app.milestonesFocus`, `part: 'flow'`)를 쓴다. 휴대폰에서는 상자를 열고, 해당 칸이 보이는 위치로 이동한 뒤 칸이 잠깐 밝아진다.
- 찾을 때마다 방에 `projectFlow` 알림을 보낸다. 열려 있는 패널은 새로 고치지 않아도 흐름을 다시 읽는다.

### 7. 「틀로 저장」 첫 버전 — 주인만, 프로젝트마다 하나, 목록 API까지(위임 판단 D-1207-24)

- 틀은 「이 프로젝트를 관리하는 틀」이다. 따라서 프로젝트 주인만 저장한다(서버 403 `not_owner`).
- 이 변경에서는 틀에 단계 · 넘김 · BPMN · 출처(프로젝트 · 흐름 행)를 저장하고, 주인의 틀 목록 API(`GET /project-flow/templates`)를 둔다. 새 프로젝트를 만들 때 틀을 고르거나 회사 지도 후보로 올리는 기능은 다음 변경에서 이 목록을 바탕으로 만든다.

**선택하지 않은 안:** 처음부터 회사 지도 후보로 올리기 — 범위 밖인 회사 지도의 병합 규칙을 수정해야 한다. 프로젝트 하나의 흐름은 표본이 하나뿐이다.

## 그림

### 클래스

```mermaid
classDiagram
  class ProjectFlowJs {
    +SOURCES
    +STATES
    +FOLDER_STATES
    +registerSource(source, read)
    +eventsOf(thread)
    +collect(lists, ownerId)
    +enough(events)
    +stepsFromModel(answer, events)
    +flowOf(events, steps)
    +bpmnOf(flow)
    +discover(thread, events)
    +findOnce(thread, events)
    +readFor(userId, threadId)
    +checkSoon(threadId)
    +saveTemplate(userId, threadId, body)
    +templatesOf(userId)
  }
  class SourceAdapter {
    <<interface>>
    +read(thread) events
  }
  class MilestoneSource
  class MemberSource
  class ForkSource
  class HandoverSource
  class FolderSource {
    <<plugged later>>
  }
  class StatsJs {
    +toCases(events)
    +graphOf(cases)
  }
  class CaseBpmnJs {
    +createBpmnXml(model, horizontal)
  }
  class FlowSkill {
    rules.json
    prompts/steps.md
  }
  class ProjectFlowRoutes {
    GET threads/:id/flow
    POST threads/:id/flow/template
    GET project-flow/templates
  }
  class ProjectFlowVue {
    steps
    flow-open
    flow-save
  }
  class MessageVue {
    flow-chip
  }
  SourceAdapter <|.. MilestoneSource
  SourceAdapter <|.. MemberSource
  SourceAdapter <|.. ForkSource
  SourceAdapter <|.. HandoverSource
  SourceAdapter <|.. FolderSource
  ProjectFlowJs --> SourceAdapter : eventsOf
  ProjectFlowJs --> StatsJs : order and handoffs
  ProjectFlowJs --> CaseBpmnJs : diagram
  ProjectFlowJs --> FlowSkill : prompt and limits
  ProjectFlowRoutes --> ProjectFlowJs
  ProjectFlowVue --> ProjectFlowRoutes
  MessageVue --> ProjectFlowVue : 흐름 보기
```

### 시퀀스 — 패널을 열 때 찾기

```mermaid
sequenceDiagram
  participant P as 패널 ProjectFlow.vue
  participant R as BFF routes/projectFlow.js
  participant F as lib/projectFlow.js
  participant S as 원천 어댑터
  participant M as 앞단 모델
  participant DB as pro_messages
  P->>R: GET /threads/:id/flow
  R->>F: readFor(user, thread)
  F->>F: projectFor — 주인 · 함께하는 사람만(그 밖 404)
  F->>S: 원천마다 읽기(실패한 원천은 빈 채)
  S-->>F: 사건 {source, state, at, actor}
  F->>F: collect — 때 순서 · 번호 · 역할
  alt 사건이 모자람
    F-->>P: state few, need N
  else 충분하고 새 사건이 3개 이상
    F--)M: 번호 · 때 · 역할 · 무슨 일(이름 없음)
    F-->>P: state finding(앞의 흐름이 있으면 found + finding)
    M--)F: steps, events, confidence
    F->>F: 형식 확인 → toCases · graphOf → BPMN
    F->>DB: projectFlow note 행(5개까지)
    F->>DB: 처음이면 projectFlowFound 칩
    F--)P: 방에 projectFlow 소식
    P->>R: 다시 읽기
    R-->>P: state found, steps, xml
  end
```

### 시퀀스 — 턴이 끝난 뒤 확인하기와 틀로 저장하기

```mermaid
sequenceDiagram
  participant A as lib/agent.js 턴
  participant F as lib/projectFlow.js
  participant O as 주인 화면
  participant DB as pro_messages
  A->>F: checkSoon(thread) — 턴이 끝나면(done · asked)
  F->>F: 60초 안에 본 방 · 찾는 중 · 쉬는 중이면 끝
  F->>F: 사건이 새로 3개 이상이면 findOnce(뒤에서)
  O->>F: POST /threads/:id/flow/template
  F->>F: 주인 아님 403 · 흐름 없음 409
  F->>DB: projectFlowTemplate 행(프로젝트마다 하나)
  F->>DB: 「이 흐름을 틀로 저장했어요」 칩
  F-->>O: template id · name
```

## 위험 · 결과

- **찾는 중 · 대기 중 상태는 서버 메모리에 저장.** 한 방에서 한 번에 하나만 찾도록 하고, 실패 후 대기 상태를 서버 메모리에 둔다(`lib/projectMilestones.js`와 같은 방식, Lite는 복제본 하나). 서버가 다시 시작되면 대기 시간이 사라질 수 있다. 그래도 사건이 3개 늘어야 다시 찾으므로 모델 호출이 크게 늘지는 않는다.
- **서버가 모르는 이름.** 대상 글 속 이름은 이 프로젝트 사람들의 프로필 이름과 사건의 행위자 이름만 바꾼다. 사람이 마일스톤 이름이나 포크 이름에 직접 적은 다른 사람의 이름(프로젝트 밖의 사람)은 그대로 전달된다. 방의 대화가 이미 모델에 전달되는 것과 같은 수준이며, 프롬프트는 단계 이름에 사람 이름을 넣지 말라고 지시한다.
- **폴더 맡기기 원천은 아직 없다.** `registerSource`로 연결할 자리와 상태 이름 다섯 개만 정했다. 해당 변경에서 다른 상태(예: 「범위 병합」)를 추가하면 `FOLDER_STATES`와 라벨도 함께 늘려야 한다.
- **틀은 아직 쓰이지 않는다.** 저장과 목록 기능까지만 있다. 다음 변경 전까지는 「저장했어요」 외에 눈에 보이는 쓰임이 없다.
- **모델 비용.** 프로젝트마다 사건이 3개 늘 때 앞단 모델을 한 번 호출한다(사건 120개까지, 응답 2000 토큰까지).

## 확인

- 단위 PF-U-01~07, 통합 PF-I-01~06(개발 DB, 가짜 모델), Playwright F-PFV-01~08(PC 1280 · 휴대폰 390, 낮 · 밤).
- 독립 검토(권한 · 범위)에서 나온 사항은 아래 「검토」에 적는다.

## 검토

독립 검토(권한 · 범위 · 모델에 전달되는 자료, 2026-12-07)에서 다음을 확인했다.
- 주인과 초대를 수락한 함께하는 사람만 읽을 수 있다(초대만 받은 사람 · 나간 사람 · 팀에서 빠진 사람 · 프로젝트가 아닌 방 · 잘못된 번호는 404).
- 주인만 틀로 저장할 수 있다. 틀 목록에는 자기 프로젝트의 틀만 나온다.
- 모델의 답은 형식만 확인한다. 그림 생성기는 글을 이스케이프한다.

다음 문제를 발견했고 모두 고쳤다.
1. 기본 이름을 쓰는 포크(「○○의 작업본」)를 통해 사람 이름이 모델에 전달됐다. → `maskNames`로 프로젝트 사람의 이름을 역할로 바꾼다(PF-U-09 · PF-I-07).
2. 사건이 120개를 넘으면 다시 찾지 않았다. → 전체 수(`total`)와 `upTo` 이후의 새 사건 수로 판단한다(PF-U-08).
3. 모델이 「흐름 없음」으로 답해도 10분마다 같은 사건으로 다시 물었다. → 같은 사건이면 묻지 않고, 사건이 3개 늘면 다시 묻는다(PF-I-04).
4. 저장이나 알림 전송이 실패하면 처리되지 않은 거부가 남았다. → 찾기 과정 전체의 오류를 잡아 대기 상태로 전환한다.
5. 두 기기에서 동시에 틀로 저장하면 틀이 하나도 남지 않을 수 있었다. → 새 행보다 앞선 행만 지운다.
6. 함께하는 사람이 찾기를 시작하면 칩과 그림이 그 사람의 언어로 만들어졌다. → 주인의 언어로 만든다(PF-I-07).
7. 포크 · 인계 쿼리에 회사 범위 조건이 없었다. → `tenant_id`를 추가했다.
8. 주인이 사람을 내보낸 일을 그 사람의 「나감」으로 집계했다. → 주인의 일로 집계한다(PF-I-07).
9. 휴대폰에서 칩의 「흐름 보기」를 누르면 상자가 막 열린 시점에 칸이 아직 없어 스크롤하지 못할 때가 있었다. → 첫 읽기가 끝날 때까지 기다린 뒤 스크롤한다.

사소한 문제도 고쳤다.
- 「사건 N개에서 찾았어요」에는 흐름이 읽은 사건 수를 표시한다.
- 이름에서 제어 문자 · 방향 표시 문자를 제거한다.
- 대기 중인 방 목록에 상한을 둔다.
- 규칙의 `nameMax`를 사용한다.
- 프로젝트 이름 · 목적도 「자료일 뿐」 안에 넣는다.
- `keepRows`는 1 이상으로 설정한다.
