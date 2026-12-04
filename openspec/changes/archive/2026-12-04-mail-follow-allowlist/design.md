# ADR: 메일 후속 작업 턴은 허용 목록으로 실행한다 — 그 일에 쓰는 도구 서버와 도구 이름(에이전트 서비스의 기본 도구 포함)만 붙이고, 허용 목록을 지원하지 않는 에이전트 서비스에는 보내지 않는다

- 상태: 채택 · 2026-12-04
- 결정 기록: 작업 보드 M-1204-18(사용자 결정 2026-12-04 「Lite PR #217 뒤 바로」)
- 스펙: `openspec/specs/mail-card-actions` 「메일 후속 작업 턴에는 그 일에 필요한 도구만 붙는다」 · 「후속 작업의 대화로 가는 턴에는 늘 그 일의 도구 목록이 붙는다」
- 앞선 ADR: `openspec/changes/archive/2026-12-04-mail-follow-tools/design.md`
- 에이전트 서비스: uengine-oss/process-gpt-deepagents#20(요청 metadata `allowed_tool_servers` · `allowed_tools`, `GET /mcp/common`의 `capabilities`)
- 설계 노트: `docs/mail-card-actions/design.md`(2026-12-04 허용 목록 절)
- PR: uengine-oss/process-gpt-lite#(병합 때 채움)

## Context

앞선 변경(M-1204-11)은 후속 작업 턴의 요청에 숨김 목록을 실었다. 숨김 목록은 목록에 적힌 이름만 빼는 방식이므로, 목록에 없는 도구는 그대로 붙는다. 또 에이전트 서비스는 숨김 목록을 도구 서버(MCP)의 도구에만 적용했다. 에이전트 서비스가 스스로 붙이는 기본 도구(웹 페이지 읽기 · 샌드박스의 파일과 명령 실행 · 할 일 목록 · 서브에이전트 · 사람에게 묻기)는 목록의 대상이 아니었다(앞선 ADR의 Non-Goals). 사람에게 묻는 도구는 숨김 목록에 넣어도 모델에 보였고, Lite는 그 도구가 시작된 뒤에야 턴을 멈췄다.

확인한 사실:

1. deepagents#20은 요청 metadata의 `allowed_tool_servers` · `allowed_tools`를 읽는다. 둘 중 하나라도 목록이면 그 턴의 도구는 허용한 서버의 도구와 이름으로 허용한 도구(기본 도구 포함)뿐이다. 빠진 쪽은 빈 목록으로 본다. 숨김 목록은 그 위에 적용되며 둘이 겹치면 숨김을 따른다. 기본 도구도 이름이 같으면 숨긴다. `task`를 쓸 수 없으면 서브에이전트를 넘기지 않는다. 목록마다 50개까지 읽고, 모르는 이름은 무시한다. 모델에 보이지 않는 도구를 모델이 호출하면 실행하지 않고 오류를 돌려준다.
2. deepagents#20의 `GET /mcp/common`은 `servers`와 함께 `capabilities`(읽는 키 네 개)와 `max_list_names`를 돌려준다. 이전 이미지는 `servers`만 돌려준다. 이 키를 모르는 서비스는 허용 목록을 무시하고 모든 도구를 붙인다.
3. Lite는 이미 후속 작업을 시작하기 전에 `/mcp/common`을 읽는다(앞선 ADR 결정 3).
4. 제안서 초안 · 견적서 초안의 프롬프트는 에이전트의 docx · xlsx 스킬로 문서를 만들게 한다. 이 스킬은 스킬 파일을 읽고(`read_file`) 스크립트를 실행한다(`execute`). 웹 페이지 읽기(`fetch_webpage`)는 본문을 8,000자에서 자르므로, 결과가 커서 파일로 넘겨지는 일이 없다.
5. deepagents의 `tool_start`는 도구가 실제로 실행될 때만 나온다. 에이전트 서비스가 막은 호출에는 `tool_start`가 없다.

## Goals / Non-Goals

**Goals:**
- 후속 작업 턴과 그 대화로 가는 다음 턴에는 그 일에 쓰는 도구만 붙는다. 도구 서버의 도구와 에이전트 서비스의 기본 도구 모두에 적용한다.
- Lite가 모르는 서버(서버 목록을 읽은 뒤 붙은 서버 등)도 허용 목록에 없으면 붙지 않는다.
- 허용 목록을 지원하지 않는 에이전트 서비스에는 후속 작업 턴을 보내지 않는다.
- 일마다 쓰는 도구 이름은 회사가 스킬에서 고칠 수 있다.

**Non-Goals:**
- 에이전트 서비스 샌드박스의 경계(회사마다 하나인 작업 공간)를 바꾸는 일.
- 후속 작업이 아닌 채팅 턴의 도구.

## Decisions

### 1. 허용 목록 = 그 일이 남기는 서버 + 그 일이 쓰는 도구 이름

`allowed_tool_servers`에는 `follow.tools.keep.<일>`을, `allowed_tools`에는 `follow.tools.allowTools.<일>`에서 `hideTools`와 사람에게 묻는 도구를 뺀 것을 넣는다. 두 키는 비어 있어도 늘 보낸다(빈 목록은 그 종류의 도구가 없다는 뜻이다). 표에 없는 일과 `allowTools`가 없는 회사 스킬에서는 이름으로 허용하는 도구가 없다(남기는 서버의 도구만 쓴다). 기본 표는 다음과 같다.

| 일 | `allowed_tool_servers` | `allowed_tools` |
|---|---|---|
| 이 회사 알아보기 | `pgpt-browser` | `fetch_webpage` · `write_todos` |
| 회의 잡기 · 검토해서 정리 | 없음 | `write_todos` |
| 제안서 초안 · 견적서 초안 | 없음 | `write_todos` · `ls` · `read_file` · `glob` · `grep` · `write_file` · `edit_file` · `execute` |
| 회사가 더한 일 | 없음 | 없음 |

`write_todos`는 모든 일에 둔다. 그 턴 안의 할 일 목록이라 턴 밖에 남는 것이 없다. 제안서 · 견적서에는 문서를 만드는 스킬이 쓰는 파일 도구와 `execute`를 둔다. 알아보기에는 웹 페이지 읽기를 둔다. 서브에이전트(`task`)와 사람에게 묻는 도구는 어느 일에도 두지 않는다.

**고르지 않은 안:** 제안서 · 견적서도 마크다운만 쓰게 하기(파일 · 명령 실행 없음) — 프롬프트와 스펙이 정한 docx · xlsx 문서를 만들 수 없다. 표 한 줄로 바꿀 수 있으므로, 문서 파일이 필요 없는 회사는 `allowTools`에서 빼면 된다.

### 2. 숨김 목록도 계속 보낸다

허용 목록과 함께 지금의 숨김 목록(회사 에이전트가 불러오는 서버에서 남기는 서버를 뺀 것, 쓰기 도구 이름, 단추로 시작한 턴의 사람에게 묻는 도구)을 그대로 보낸다. 에이전트 서비스는 둘 다 적용하고, 겹치면 숨김을 따른다. 따라서 허용 목록의 이름이 숨김 목록과 겹쳐도 숨겨진다. 숨김 목록은 Lite가 턴 중에 확인하는 기준이기도 하다(결정 4).

**고르지 않은 안:** 허용 목록만 보내기 — 결과는 같지만, 모든 요청에 붙는 회사 설정의 숨김 목록을 이 턴에서만 빼는 예외가 생긴다.

### 3. 에이전트 서비스가 허용 목록을 읽는다고 알리지 않으면 시작하지 않는다

`followTools`는 서버 이름과 함께 `/mcp/common`의 `capabilities`를 읽는다(`lib/agentTools.js serverNames`). `allowed_tool_servers` · `allowed_tools` 중 하나라도 없으면 503 `tools_unsupported`로 답하고 시작하지 않는다. 카드와 채팅에는 아무것도 남지 않는다. 그 대화로 가는 다음 턴도 보내지 않고, 같은 이유를 답으로 남긴다. 공통 목록 캐시(성공 1분 · 실패 10초)를 그대로 쓰므로, 새 이미지로 바뀐 뒤 1분 안에 다시 누르면 시작된다.

**고르지 않은 안:** 지원하지 않으면 숨김 목록만으로 시작하기 — 기본 도구가 그 턴에 그대로 붙는다. 다시 누르면 되는 작업이므로 시작하지 않는 쪽을 골랐다(앞선 ADR 결정 3과 같은 이유).

### 4. 턴 중 확인에 허용 목록도 쓴다

`hiddenRun`은 시작된 도구의 이름이 숨김 목록에 있거나 그 도구가 숨긴 서버의 도구일 때, 또는 허용 목록이 있는데 그 도구가 허용한 이름도 허용한 서버의 도구도 아닐 때 그 이름을 돌려준다. 후속 작업 턴은 그 자리에서 멈춘다. 에이전트 서비스가 허용 목록에 없는 도구를 실행하지 않으므로 이 확인은 두 번째 확인이다. 막힌 호출에는 `tool_start`가 없으므로(사실 5), 모델이 프롬프트에 나온 다른 도구를 부르려 했다는 이유만으로 턴이 멈추지는 않는다.

### 5. 그 대화로 가는 다음 턴에는 그 일의 허용 목록에 사람에게 묻는 도구를 더한다

`convTools`는 숨김 목록과 함께 허용 목록을 만든다. 사람이 보고 있는 턴이므로 사람에게 묻는 도구를 허용 목록에 더한다(숨김 목록에 넣지 않는 것은 앞선 결정과 같다). 턴을 보내는 쪽이 따로 허용 목록을 주면(`delegate({ hide: { allow } })`) 두 목록에 모두 있는 것만 쓴다(`bothAllow`).

## 그림

그림은 이 변경 이후의 코드를 기준으로 한다.

### 구조

```mermaid
classDiagram
  direction TB
  class rules["skills/mail-card-actions rules.json follow.tools"] {
    <<config>>
    keep: 일 key → 남기는 서버
    allowTools: 일 key → 쓰는 도구 이름
    hide: process-gpt-mcp
    hideTools: 쓰기 도구 이름 18개
  }
  class mailFollow["lib/mailFollow.js"] {
    <<module>>
    FOLLOW_TOOLS 기본값
    ALLOW_KEYS
    +turnTools(key, table, attached) servers, tools, keep, allow
    +followTools(key, F) 같은 것 또는 503
    +followTurnHide(t) hide
    +convTools(conv) servers, tools, allow
    +runFollow(user, session, actionId, key) run
  }
  class agentTools["lib/agentTools.js"] {
    <<module>>
    +serverNames(tenant) names, known, capabilities
    +attachedServers(tenant)
  }
  class agentMeta["lib/agentMeta.js"] {
    <<module>>
    +allowOf(extra) servers, tools 또는 null
    +bothAllow(a, b)
    +hiddenLists(extra) tools, servers, allow, over
    +agentMetadata(own, extra) metadata
    +hiddenRun(tool, connectors, lists) 이름 또는 빈 글
  }
  class delegate["lib/agent.js delegate"] {
    <<function>>
    hide: servers, tools, allow, conv
  }
  class deepagents["deepagents 에이전트 서비스"] {
    <<service>>
    GET /mcp/common: servers, capabilities, max_list_names
    POST /chat/stream: metadata allowed_* · hidden_*
  }
  mailFollow --> rules : 읽기
  mailFollow --> agentTools : 서버 이름 · capabilities
  agentTools --> deepagents : GET /mcp/common
  mailFollow --> agentMeta : hiddenLists
  mailFollow --> delegate : hide 넘기기
  delegate --> mailFollow : convTools
  delegate --> agentMeta : agentMetadata · hiddenRun
  delegate --> deepagents : POST /chat/stream
```

### 흐름

```mermaid
sequenceDiagram
  autonumber
  actor P as 사람
  participant R as runFollow
  participant T as followTools
  participant S as serverNames
  participant D as delegate
  participant M as agentMeta
  participant A as deepagents
  P->>R: POST /api/actions/:id/follow/:key
  R->>T: 일 key, follow.tools
  T->>S: 회사 행 + 공통 목록
  S->>A: GET /mcp/common
  A-->>S: servers, capabilities
  S-->>T: names, known, capabilities
  alt 읽지 못함
    T-->>P: 503 tools_unknown
  else allowed_tool_servers · allowed_tools 없음
    T-->>P: 503 tools_unsupported
  else 정함
    T-->>R: servers, tools, allow
    R->>R: followTurnHide — 사람에게 묻는 도구는 숨기고 허용 목록에서 뺌
    R->>D: hide(servers, tools, allow, conv)
    D->>M: agentMetadata(own, hide)
    M-->>D: hidden_* + allowed_tool_servers · allowed_tools
    D->>A: POST /chat/stream
    A->>A: 허용 목록에 있는 도구만, 숨김을 따름
    A-->>D: tool_start(실행된 도구만)
    D->>M: hiddenRun(tool, connectors, lists)
    alt 목록 밖의 도구
      D->>A: 멈춤
    end
    D-->>R: 답
  end
  Note over D,A: 그 대화로 가는 다음 턴: convTools → 같은 목록 + 허용 목록에 request_human_input
```

### 배포

deepagents 이미지(#20)를 먼저 운영에 올리고 롤아웃이 끝난 뒤 Lite 이미지를 올린다. 순서가 바뀌면 후속 작업 단추는 503 `tools_unsupported`로 답하고 시작하지 않는다. 새 설정 · SQL · 서비스는 없다.

## 여러 사용자 · 여러 대일 때

- 상태: 허용 목록은 요청마다 스킬 표를 바탕으로 만들고 저장하지 않는다. `capabilities`는 공통 목록과 같은 캐시(앱 서버마다, 성공 1분 · 실패 10초)를 쓴다. 앱 서버를 늘려도 각 서버가 같은 규칙으로 같은 목록을 만든다.
- 에이전트 서비스 롤아웃 중: 파드가 여럿이고 이미지가 섞여 있으면 `/mcp/common`에 답한 파드와 턴을 받는 파드가 다를 수 있다. 예전 파드가 받은 턴에는 허용 목록이 적용되지 않는다. 이때도 숨김 목록과 턴 중 확인(결정 4)은 그대로다. 운영 순서(deepagents 롤아웃이 끝난 뒤 Lite)를 지키면 이런 구간이 생기지 않는다.
- 상한 · 대기열 · 회사 수: 바뀌지 않는다.

## Risks / Trade-offs

- [제안서 · 견적서 턴에는 파일 도구와 명령 실행이 남는다] → 문서를 만드는 스킬에 필요하다. 문서 파일이 필요 없는 회사는 `allowTools`에서 뺀다.
- [회사 스킬에 `allowTools`가 없으면 기본 도구를 하나도 쓰지 못한다] → 결과는 글로만 남는다(웹 페이지 읽기 · 문서 파일 없음). 스킬 표에 한 줄을 더한다.
- [에이전트 서비스가 기본 도구 이름을 바꾸면] → 그 도구가 허용 목록에서 빠져 사용할 수 없게 된다. MF-U-02가 기본 표의 이름을 고정해 두므로, 이름이 바뀌면 표와 시험을 함께 고친다.
- [모델이 프롬프트에 나온 다른 도구(파일 도구 안내 등)를 부르려 한다] → 에이전트 서비스가 실행하지 않고 오류를 돌려주며, 모델은 다른 방법으로 이어 간다.

## 결과

- 후속 작업 턴의 요청에는 숨김 목록과 함께 그 일의 허용 목록이 실린다(MF-U-01 · MF-U-02 · MF-U-10 · MF-I-02 · F-MF-02). 에이전트 서비스가 허용 목록을 읽는다고 알리지 않으면 누른 자리에서 503 `tools_unsupported`로 답하고 아무것도 남기지 않는다(MF-U-03 · MF-U-12 · MF-I-03). 허용 목록 밖의 도구가 시작되면 턴을 멈춘다(MF-U-06 · MF-I-04). 그 대화로 가는 다음 턴에도 허용 목록이 붙고, 지원하지 않는 서비스에는 보내지 않는다(MF-U-13 · MF-I-06).
- 에이전트 서비스 쪽(deepagents#20): 실제 `build_agent`와 대본 모델로 허용한 도구만 모델에 보이고, 허용하지 않은 `write_file` 호출은 실행되지 않으며, 숨긴 `request_human_input`이 빠지는 것을 확인했다(`tests/test_request_allowlist.py`).
- 지켜볼 것: 시트의 `tools_unsupported` 응답, 서버 기록의 `[delegate] follow-up conversation … tools not settled`, deepagents 기록의 「이 요청에서 쓸 도구만: …」.
