## Why

메일 시트의 에이전트 작업(이 회사 알아보기 · 회의 잡기 · 제안서 초안 · 견적서 초안 · 검토해서 정리)은 단추로 시작해 사람이 지켜보지 않는 동안 실행된다. 앞선 변경(M-1204-11)은 이 턴에 그 일에 필요한 도구 서버만 남기도록 요청에 숨김 목록을 실었다. 숨김 목록은 목록에 적힌 것만 빼므로, 에이전트 서비스가 스스로 붙이는 기본 도구(웹 페이지 읽기 · 파일 · 명령 실행 · 서브에이전트 · 사람에게 묻기)와 목록에 없는 서버는 그 턴에 그대로 남았다. 에이전트 서비스(deepagents#20)가 요청마다 「이것만 쓴다」는 허용 목록을 읽게 되었으므로, 후속 작업 턴에서 그 허용 목록을 쓰게 한다(작업 보드 M-1204-18).

## What Changes

- 후속 작업 턴의 요청에 허용 목록을 싣는다. `allowed_tool_servers`에는 그 일이 남기는 서버를, `allowed_tools`에는 스킬 규칙의 새 칸 `follow.tools.allowTools.<일>`에 적은 도구 이름(에이전트 서비스의 기본 도구 포함)을 넣는다. 기본값은 알아보기에 `fetch_webpage` · `write_todos`, 회의 잡기 · 검토에 `write_todos`, 제안서 · 견적서에 `write_todos`와 파일 도구 · `execute`(docx · xlsx 스킬)다. 숨김 목록은 지금처럼 함께 보낸다.
- 에이전트 서비스가 허용 목록을 읽는다고 알리지 않으면(`GET /mcp/common`의 `capabilities`) 후속 작업을 시작하지 않고, 누른 자리에서 503 `tools_unsupported`와 이유를 보여 준다. 그 대화로 가는 다음 턴도 보내지 않는다.
- 그 대화로 가는 다음 턴에는 그 일의 허용 목록에 사람에게 묻는 도구를 더한다. 턴을 보내는 쪽이 따로 허용 목록을 주면 두 목록에 모두 있는 것만 쓴다.
- 턴 중 확인에서도 허용 목록 밖의 도구가 시작되면 턴을 멈춘다.

## Capabilities

### New Capabilities
- 없음

### Modified Capabilities
- `mail-card-actions`: 「메일 후속 작업 턴에는 그 일에 필요한 도구만 붙는다」에 허용 목록 · 쓰는 도구 이름 표 · `tools_unsupported`를, 「후속 작업의 대화로 가는 턴에는 늘 그 일의 도구 목록이 붙는다」에 다음 턴의 허용 목록과 이를 지원하지 않는 서비스에 관한 내용을 더했다. 스펙은 이 변경의 PR에서 main 스펙에 직접 반영했다.

## Impact

- 서버: 후속 작업 도구 목록(`lib/mailFollow.js`), 에이전트 요청 metadata와 턴 중 확인(`lib/agentMeta.js`), 공통 목록의 `capabilities` 읽기(`lib/agentTools.js`), 대화 목록 합치기(`lib/agent.js delegate`).
- 스킬: `skills/mail-card-actions`의 `rules.json`(`follow.tools.allowTools`)과 `SKILL.md`.
- 화면: 바뀌지 않는다. 에이전트 서비스가 허용 목록을 지원하지 않으면 시트의 줄에 서버가 준 이유가 보인다.
- 운영: deepagents 이미지(#20)를 먼저 올리고, 롤아웃이 끝난 뒤 Lite 이미지를 올린다. 새 설정 · SQL은 없다.
