# ADR: LiteLLM의 채팅 외 모델은 공통 Lite MCP 서버 `pgpt-models`로 에이전트에게 제공한다 — 첫 도구는 서버의 받아쓰기

- 상태: 채택 · 2026-12-03
- 결정 기록: 작업 M-1203-05(사용자 결정 「LiteLLM 모델 공통 도구」)
- 스펙: `openspec/specs/speech-to-text` 「채팅 에이전트는 첨부된 녹음 · 영상의 말을 서버의 받아쓰기로 옮긴다」 · 「녹음 · 영상을 붙이면 에이전트는 서버의 받아쓰기를 안내받는다」, `openspec/specs/agent-tools`, `openspec/specs/turn-plan` 「진행 메모는 사람의 주 언어로 쓰고, 「한 일」에는 저장소 주소 대신 파일 이름이 보인다」
- 설계 노트: `docs/speech-to-text/design.md` (2026-12-03 절)
- PR: uengine-oss/process-gpt-lite#201

## Context
2026-12-03 운영 환경에서 사람이 채팅에 짧은 통화 녹음을 첨부하고 받아써 달라고 했다. 에이전트(process-gpt deepagents)에게는 받아쓰기 도구가 없었다. 그래서 샌드박스에서 첨부 주소의 파일을 내려받고 음성 모델을 설치했다. 프로세스가 종료되자 다시 내려받았고, 20분이 지나도 계획의 1단계에 머물렀다(「실행하는 중 ×11」, 메모 「The model downloaded but the process seems to have died. Rerunning.」).

Lite 서버는 회의와 입력창 받아쓰기에서 이미 LiteLLM의 받아쓰기 모델(`gpt-4o-mini-transcribe` → 실패하면 `whisper-1`)을 쓴다. 운영 litellm-proxy의 서비스 키 허용 목록에는 두 모델이 모두 있다(process-gpt-k8s `docs/LLM_OPERATIONS_RUNBOOK.md`). 하지만 이 기능은 화면 API로만 제공되어 에이전트는 쓸 수 없었다. 사용자는 이렇게 말했다: 「우리 라이트 LLM 쪽에서 전체적으로 에이전트들한테 그런 모델들을 공급해주는 [인터페이스가] SDK 에 없어」. 그리고 「LiteLLM 모델 공통 도구」 안을 골랐다. 첫 도구는 받아쓰기이며, 음성 만들기(TTS) · 임베딩 · 이미지 생성도 같은 곳에 추가할 수 있게 한다.

## Goals / Non-Goals
**Goals:**
- 에이전트가 말을 글로 옮길 때는 샌드박스가 아니라 서버의 받아쓰기(LiteLLM)를 쓴다. 회사마다 따로 등록하지 않고 모든 회사의 에이전트에게 제공한다.
- 사람의 파일만 그 사람의 권한으로 읽는다. 주소로 대신 요청하는 통로(SSRF)가 되지 않게 한다.
- 운영 이미지에 없는 도구(ffmpeg)를 전제하지 않는다. 한계를 넘으면 설명 없이 시간을 초과하지 않고 이유와 할 일을 알려 준다.
- 앞으로 추가할 모델 종류(TTS · 임베딩 · 이미지)를 같은 서버 · 같은 인증 · 같은 설정 방식으로 넣을 수 있도록 한다.

**Non-Goals:**
- deepagents(SDK)에 모델 공급 인터페이스를 새로 만드는 것.
- 이번에 TTS · 임베딩 · 이미지 도구를 구현하는 것(추가할 자리만 둔다).
- 말한 사람 구분(화자 분리), 실시간 받아쓰기.

## Decisions
### 1. 채팅 외 모델은 기본 도구 서버 하나(`pgpt-models`, `/mcp/models`)로 제공한다
Lite 서버가 `/mcp/models`에서 MCP로 응답한다. 이름은 기본 도구 목록(`server/mcp/toolServers.js`)에서 가져오므로 로컬 허브 묶음, `/api/config`의 `agentTools.models`, 운영 점검 D-AT-models가 같은 이름을 참조한다. 운영에서는 process-gpt의 공통 MCP 목록(`COMMON_MCP_SERVERS`)에 한 줄을 추가하고, Docker 설치판에서는 `install/db/seed.sql`에 회사 항목으로 넣는다. 서버 안에서는 모델 종류마다 표에 한 줄(종류 · LiteLLM 경로 · 이를 가리키는 기존 설정 이름 · 준비 여부 · 도구 · 실행)을 둔다. 지금은 받아쓰기(`/audio/transcriptions`, `PRO_TRANSCRIBE_*`) 한 줄이다. 설정이 없어도 도구는 목록에 남는다. 그래야 에이전트가 모델을 직접 설치하는 대신, 「설정되어 있지 않다」는 답을 사람에게 그대로 전달한다.

**선택하지 않은 안:**
- 샌드박스에서 모델을 쓰게 두기 — 운영 사례에서는 20분 동안 내려받기와 재시작을 되풀이했다. 실행 파드의 CPU · 메모리 · 디스크를 쓰고, 대화마다 다시 내려받는다.
- 기능마다 서버 하나 두기(예: 공유 폴더 서버 `pgpt-folders`에 `transcribe_audio`) — 처음에는 이렇게 구현했다. 하지만 받아쓰기는 폴더의 기능이 아니다. 모델 종류가 늘 때마다 엉뚱한 서버에 붙거나, 공통 목록의 줄 · 점검 · 허브 등록이 기능마다 하나씩 늘어난다.
- deepagents(SDK)가 LiteLLM 모델을 직접 제공하게 하기 — 사용자가 말한 대로 그런 인터페이스가 SDK에 없다. 다른 저장소의 변경과 배포가 필요하고, 사람의 파일 권한(Lite의 저장소 · 폴더 규칙)은 Lite에만 있다.

### 2. 사람의 파일만 그 사람의 권한으로 읽고, 주소로 요청하지 않는다
도구를 호출할 때 사람의 토큰으로 신원을 확인한다. 주소는 이 배포의 저장소 객체 이름으로만 해석하고(서버의 저장소 주소와 office host가 제공하는 주소), 그 사람의 파일만 서버가 직접 읽는다. 그 사람의 파일은 공개 버킷의 `pgpt-pro/<그 사람>/…`와 비공개 버킷의 `mail/<회사>/<그 사람>/…`에 있다. 작업 공간 경로는 그 사람의 uploads만 받는다(채팅 첨부는 저장소 사본으로, 이 컴퓨터의 작업 공간은 링크를 따라간 실제 위치로 확인). 공유 폴더 파일은 폴더 서버의 규칙(구성원 · 참조 위치)을 그대로 쓴다.

**선택하지 않은 안:** 받은 주소에서 그대로 내려받기 — 같은 경로를 가진 다른 호스트나 내부 주소(169.254.169.254 등)로 서버가 대신 요청하게 된다(TA-U-02 · TA-M-03).

### 3. 형식은 파일 내용으로, 크기는 서버에 있는 도구에 맞춰, 시간은 MCP 읽기 시간 안에서
형식은 파일 서명으로 확인한다. ffmpeg가 있으면 소리만 16kHz 모노 WAV로 바꿔 10분(19MB, 서비스 한도 25MB 미만)씩 나눠 받아쓴다. 운영 서버 이미지에는 ffmpeg가 없으므로, 지원하는 형식이고 25MB 이하일 때만 그대로 보낸다. 그보다 크면 나누는 방법을 알려 준다. 호출 전체는 240초(deepagents의 streamable HTTP 읽기 시간 300초 안)로 제한한다. 대체 모델은 그 시간 안에서만 호출하고, 끝내지 못한 구간은 `missing`으로 알린다.

**선택하지 않은 안:** 운영 이미지에 ffmpeg를 넣기 — 이미지가 커지고, 운영 반영도 함께 해야 한다. 통화 녹음은 대부분 수 MB이므로 먼저 ffmpeg 없이 배포한다. 필요해지면 Dockerfile 한 줄로 활성화할 수 있다(코드는 이미 있다).

### 4. 에이전트에게는 구조로 알린다
첨부 종류가 소리 · 영상이면(올릴 때 파일 내용으로 확인한 종류) 메시지에 도구와 그 `file` 값을 적은 한 줄을 붙인다. 다만 `pgpt-models`가 그 턴의 회사에 연결되어 있을 때만 그렇게 하고(`/api/config`와 같은 기준으로 판단, 2초 안에 답이 없으면 연결되어 있지 않음), 아니면 아직 연결되어 있지 않다고 알리며 사람에게 가능한 방법을 안내하도록 한다. 공통 목록에 줄을 추가하기 전에 Lite가 배포되어도 없는 도구를 가리키지 않기 위해서다. 사람이 쓴 말의 뜻을 규칙으로 해석하지 않는다. 도구 설명에도 샌드박스에 음성 모델을 설치하지 말라고 적는다. 진행 메모는 사람이 주로 쓰는 언어로 쓰라는 지시를 그 언어로 붙인다(나중에 번역하지 않는다).

## 그림

그림은 origin/main의 코드를 기준으로 한다. 같은 날 검토에서 동시 호출 상한(사람별 2 · 서버별 6, `PRO_TRANSCRIBE_FILE_PER_USER` · `PRO_TRANSCRIBE_FILE_AT_ONCE`, 넘으면 「잠시 뒤 다시」)이 추가됐다. 아래 「여러 사용자 · 여러 대일 때」의 「동시 호출 수의 상한은 따로 두지 않았다」는 그 이전의 내용이다.

### 구조

```mermaid
classDiagram
  direction TB
  class toolServers["mcp/toolServers.js"] {
    <<module>>
    LITE_TOOL_SERVERS
    key models, path models, server pgpt-models
  }
  class models["mcp/models.js"] {
    <<module>>
    MODEL_KINDS
    +mountModels(app) POST /mcp/models
    +callTool(user, name, args) result
    +publicError(e, tool) error
  }
  class ModelKind {
    <<type>>
    kind
    endpoint
    settings
    ready()
    tool
    run(user, args)
  }
  class transcription["transcription"] {
    <<ModelKind>>
    endpoint /audio/transcriptions
    tool transcribe_audio
    settings PRO_TRANSCRIBE 설정 넷
  }
  class speechFile["lib/speechFile.js"] {
    <<module>>
    +transcribeAudio(user, args) words
    +readSource(user, file) buf
    +ownObject(user, o) bool
    +transcribeFile(user, src) words
    +splitParts(ff, buf, fmt) parts
    API_BYTES 25MB
    +limits() 호출 240초, 조각 10분
  }
  class transcribe["lib/meetings/transcribe.js"] {
    <<module>>
    +transcribe(buf, model) text
    +transcribeConfigured() bool
    gpt-4o-mini-transcribe 다음 whisper-1
  }
  class tokens["lib/agentTokens.js"] {
    <<module>>
    +mcpUser(jwt) user
  }
  class agentTools["lib/agentTools.js"] {
    <<module>>
    +toolState(models, tenant) wired, not_wired, unknown
  }
  class attachments["lib/attachments.js"] {
    <<module>>
    +speechFiles(files) files
    +speechHint(files, state) line
  }
  class agent["lib/agent.js"] {
    <<module>>
    채팅 턴
  }
  toolServers ..> models : 경로 models 는 pgpt-models
  models --> ModelKind : 종류마다 한 줄
  ModelKind <|.. transcription
  models --> tokens : 사람의 토큰
  transcription --> speechFile : run
  speechFile --> transcribe : 조각마다
  agent --> agentTools : toolState 2초
  agent --> attachments : speechHint(state)
```

### 흐름

```mermaid
sequenceDiagram
  autonumber
  participant P as 사람
  participant L as Lite 서버 (agent.js)
  participant D as deepagents
  participant MS as Lite 서버 /mcp/models
  participant ST as Supabase Storage
  participant LL as LiteLLM /audio/transcriptions
  P->>L: 채팅 + 녹음 첨부
  Note over L: toolState(models)<br/>그 회사에 pgpt-models 가 붙어 있나(2초)
  alt wired
    L->>D: 메시지 + 「transcribe_audio 에 이 file 값을 그대로」
  else not_wired
    L->>D: 메시지 + 「아직 연결되지 않음, 샌드박스에 모델을 설치하지 말 것」
  end
  D->>MS: tools/call transcribe_audio (Bearer 사람의 JWT)
  alt JWT 없음 · 만료
    MS-->>D: 401 또는 unauthorized
  else 받아쓰기 설정이 없음(키 없음)
    MS-->>D: 설정되어 있지 않다 — 사람에게 그대로 전한다
  else 사람별 2 · 서버별 6 을 넘음
    MS-->>D: 잠시 뒤 다시(busy)
  else 그 사람의 파일이 아님 · 다른 호스트의 주소
    MS-->>D: 거절(읽지 않음)
  else 그 사람의 파일
    MS->>ST: 크기 먼저, 그다음 내용(ownObject)
    alt ffmpeg 없음, 25MB 넘음
      MS-->>D: too_large + 나누는 방법
    else 읽을 수 있음
      loop 조각(ffmpeg 가 있으면 10분 WAV, 없으면 파일 하나), 둘씩
        MS->>LL: gpt-4o-mini-transcribe
        opt 실패하고 시간이 남음
          MS->>LL: whisper-1
        end
      end
      MS-->>D: text · duration_s · model, 못 끝낸 구간은 missing
    end
  end
  D-->>P: 받아쓴 글, 또는 까닭과 할 일
```

### 배포

실행 위치가 바뀌었다. 에이전트(deepagents)가 Lite 서버의 새 MCP 경로를 호출하고, Lite 서버가 LiteLLM의 받아쓰기 경로를 호출한다. 운영은 process-gpt-k8s의 공통 MCP 목록(`COMMON_MCP_SERVERS`)에 `pgpt-models` 한 줄을 추가한다. Docker 설치판에서는 `install/db/seed.sql`의 회사 항목에 둔다.

```mermaid
flowchart TB
  subgraph user["사람의 브라우저"]
    ui["Lite 화면<br/>채팅 + 녹음 첨부"]
  end
  subgraph lite["Lite 서버 파드 process-gpt-lite-server"]
    chat["agent.js<br/>첨부 안내 한 줄"]
    mcp["/mcp/models<br/>mcp/models.js"]
    sf["speechFile.js<br/>임시 폴더 pro-speech-, ffmpeg 없음"]
  end
  subgraph da["deepagents 파드 process-gpt-deepagents"]
    agent["에이전트<br/>COMMON_MCP_SERVERS 의 pgpt-models"]
  end
  subgraph supa["Supabase"]
    store[("Storage<br/>files: pgpt-pro/사람/…<br/>비공개: mail/회사/사람/…")]
  end
  subgraph llm["litellm-proxy 파드"]
    proxy["/audio/transcriptions<br/>서비스 키 허용 목록"]
  end
  subgraph ext["외부 모델 서비스"]
    stt["gpt-4o-mini-transcribe<br/>whisper-1"]
  end
  ui --> chat
  chat -->|"① 메시지 + file 값"| agent
  chat -.->|"GET /mcp/common, 2초"| agent
  agent -->|"② MCP, Bearer 사람의 JWT"| mcp
  mcp --> sf
  sf -->|"③ 그 사람의 객체만"| store
  sf -->|"④ PRO_TRANSCRIBE_BASE_URL"| proxy
  proxy --> stt
```

## 여러 사용자 · 여러 대일 때
- 상태를 두지 않는다. 각 호출은 저장소에서 읽고, 나눈 조각은 해당 파드의 임시 폴더(`pro-speech-`, 끝나면 지우고 남은 것은 주기적으로 정리)에만 둔다. 어느 Lite 파드가 받아도 같다.
- 한 호출은 조각을 두 개씩 받아쓴다. 동시 호출 수의 상한은 따로 두지 않았다. LiteLLM 쪽의 한도와 재시도에 맡긴다. 많은 사람이 긴 녹음을 동시에 보내면 Lite 파드의 메모리 사용량(조각 2 × 19MB와 원본)과 LiteLLM 요청이 늘어난다. 그때는 사람별 · 파드별 상한(대기열)을 추가하거나, 무거운 작업을 작업 파드로 옮긴다.
- 파드가 호출 도중 종료되면 그 호출은 실패로 끝나고, 에이전트가 다시 호출한다. 남은 임시 폴더는 다음 정리 때 지운다.

## Risks / Trade-offs
- [운영 서비스 키가 이 모델을 허용하지 않음] → 도구는 `http-401` 코드로 답한다. `/api/config`의 `transcribe`와 D-STT가 같은 설정을 점검한다.
- [공통 목록의 줄이 빠짐] → 에이전트는 도구를 보지 못한다. D-AT-models가 「missing tenant MCP registration」으로 실패한다.
- [ffmpeg가 없는 서버에서 긴 녹음 처리] → 이유와 나누는 방법을 알려 준다(설명 없이 실패하지 않음). 대신 사람이 나눠 올려야 한다.
- [모델 종류가 늘면서 한 서버가 커짐] → 표의 한 줄 = 한 종류. 종류마다 준비 여부와 설정 이름을 따로 둔다.

## 결과
에이전트는 녹음 · 영상을 서버의 받아쓰기로 옮기고, 실패하면 이유를 말한다. 지켜볼 것: 운영 반영 뒤 `[speech]` 로그의 조각 수 · 소요 시간 · 실패 코드, `[mcp] models.transcribe_audio` 호출 수, D-AT-models, 샌드박스의 모델 설치 흔적(「실행하는 중」의 반복)이 사라졌는지.
