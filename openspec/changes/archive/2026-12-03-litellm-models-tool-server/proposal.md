## Why

2026-12-03 운영에서 사람이 채팅에 통화 녹음을 첨부하고 받아써 달라고 했다. 에이전트에게는 받아쓰기 도구가 없어 샌드박스에 음성 모델을 내려받아 설치했고, 20분이 지나도 계획의 1단계에 머물렀다. Lite 서버는 이미 LiteLLM의 받아쓰기 모델을 회의 · 입력창에서 쓰고 있었지만 에이전트는 쓸 수 없었다. 사용자는 「LiteLLM 모델 공통 도구」를 골랐다.

## What Changes

- Lite 서버가 `/mcp/models`에서 MCP 도구 서버 `pgpt-models`로 응답한다. 모델 종류마다 표에 한 줄을 두고, 첫 줄은 받아쓰기(`transcribe_audio`, LiteLLM `/audio/transcriptions`, `PRO_TRANSCRIBE_*`)다.
- 도구는 사람의 토큰으로 신원을 확인하고, 그 사람의 저장소 객체만 읽는다. 주소로 대신 요청하지 않는다.
- ffmpeg가 없는 서버에서는 지원하는 형식이고 25MB 이하일 때만 그대로 보내며, 그보다 크면 나누는 방법을 알려 준다. 호출 전체는 240초 이내로 제한한다.
- 녹음 · 영상을 첨부한 메시지에는 그 회사에 `pgpt-models`가 연결되어 있으면 도구와 `file` 값을 적은 한 줄을, 아니면 아직 연결되지 않았다는 한 줄을 붙인다.
- 운영은 process-gpt-k8s의 `COMMON_MCP_SERVERS`에 한 줄, Docker 설치판은 `install/db/seed.sql`의 회사 항목.

## Capabilities

### New Capabilities
- 없음

### Modified Capabilities
- `speech-to-text`: 「채팅 에이전트는 첨부된 녹음 · 영상의 말을 서버의 받아쓰기로 옮긴다」 · 「녹음 · 영상을 붙이면 에이전트는 서버의 받아쓰기를 안내받는다」
- `agent-tools`: 기본 도구 서버 `pgpt-models`
- `turn-plan`: 「진행 메모는 사람의 주 언어로 쓰고, 「한 일」에는 저장소 주소 대신 파일 이름이 보인다」

스펙은 PR #201에서 main 스펙에 직접 반영했다.

## Impact

- 서버: 새 MCP 경로 `/mcp/models`, 받아쓰기 모듈, 첨부 안내 한 줄.
- 운영: 공통 MCP 목록에 한 줄(process-gpt-k8s). 서비스 키 허용 목록에 받아쓰기 모델 둘이 있어야 한다.
