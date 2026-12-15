# ADR: 「내 PC」의 CLI 는 브라우저 작업의 모델 자리에 앉아 기존 관문을 그대로 거친다 — 도구는 앱의 MCP 서버, 설정은 `--mcp-config`

- 상태: 채택 · 2026-12-14
- 결정 기록: 작업 보드의 위임 판단(요청자 PO · 채팅 요청 2026-12-14 20:30 — proposal 「위임 판단」)
- 스펙:
  - `openspec/specs/local-agents` 「「내 PC」의 CLI 는 앱의 브라우저를 MCP 도구로 쓴다」(추가)
  - `openspec/specs/local-agents` 「채팅에서 내 PC의 스킬 · 폴더 등록 제안」(수정)
  - `openspec/specs/agent-browser` 「「내 PC」의 CLI 가 모는 브라우저 작업은 에이전트가 시작한 작업과 같은 관문을 거친다」(추가)
- 설계 노트: `docs/local-agents/design.md` §13.7
- PR: uengine-oss/process-gpt-lite — 검수 요청 때 기록(record.md)
- 작업 보드: change `local-agent-browser-mcp`

## Context

2026-12-14 20:23 녹화에서 사용자는 Lite 데스크톱 앱의 「Claude Code · 내 PC」에게 「다시해봐」를 보냈다. 앞서 「기본」 에이전트가 앱 브라우저로 하던 구매 작업이었다. Claude Code 는 앱 설정 파일 · `pgl-browser-…` 프로필 폴더 · 디버그 포트를 찾다가 「이 대화에는 브라우저를 조작할 도구가 연결되어 있지 않아요」로 답했다. 사용자 말: 「이 일렉트론이 MCP 로 이 브라우저를 접근하는 뭔가를 전달해 주고, 클로드 코드가 열리는 그 공간에 MCP 설정을 … 넣어가지고」.

있던 것은 둘이다.
- 앱이 채팅 실행의 CLI 에 주는 MCP 서버 `process_gpt_lite`(데스크톱 0.2.8)가 있다. 스킬 · 폴더 등록 제안 다섯 도구이고, 브라우저는 없다. 설정은 `--mcp-config` 로 준다.
- 서버의 브라우저 작업 루프가 있다. 작업의 모델에게 다음 동작을 묻고, 동작마다 사이트 규칙 · 동작 판정 · 승인 카드 · 보관함 · 실시간 화면을 거친다. 실제 브라우저는 그 사람의 PC 앱 브라우저일 수도 있고 서버 Chromium 일 수도 있다(그 PC 의 「브라우저 작업」 설정 own · all · off).

실제 Claude Code 2.1.341 로 재 본 것(시험 폴더 · 임시 `CLAUDE_CONFIG_DIR`)은 다음과 같다.

| 방법 | 대화형 CLI(PTY) | `-p` |
| --- | --- | --- |
| 작업 폴더 `.mcp.json`(신뢰한 폴더) | 「New MCP server found in this project: process_gpt_lite … ❯ Continue without using this MCP server」 — **기본 선택이 쓰지 않기**, 터미널에서 멈춤 | 묻지 않고 연결(source project) |
| 신뢰하지 않은 폴더 | 신뢰 창에 「Trusting this folder loads .mcp.json here or above (MCP servers)」 | — |
| `--mcp-config` | 묻지 않음 · 연결(source dynamic) · 브라우저 도구 열한 개가 보임 | 연결 |

## Goals / Non-Goals

**Goals**
- 「내 PC」의 Claude Code · Codex 가 그 사람의 브라우저(로그인 · 보관함 · 실시간 카드)를 한 동작씩 쓴다.
- 결제 · 보내기 · 공유 · 게시 · 지우기는 같은 카드로 묻는다. 보관함 값은 CLI 에 가지 않는다. PC 설정과 내부망 금지는 그대로다.
- 사람이 보고 넘겨받는다(「이 PC에서 보기」 · 「직접 제어」 · 「멈추기」).

**Non-Goals**
- 새 브라우저 드라이버, CLI 에 브라우저(포트 · 디버거 · 프로필)를 여는 일.
- 서버에서 도는 Claude Code 의 브라우저, 실행 화면(대화 탭 · 입력창 · 터미널 속도 — `lite/local-agent-run-view`).
- 구매 관문(사라는 말인지 보는 기존 정규식)을 모델 판정으로 바꾸는 일 — 범위 밖(Risks).

## Decisions

### 1. CLI 가 브라우저 작업의 「모델 자리」에 앉는다(조종사)
브라우저 작업 루프는 그대로 두고, 루프가 다음 동작을 묻는 한 곳에서만 갈라진다. 그 작업에 조종사가 등록되어 있으면 모델 대신 조종사에게 묻는다.
- 루프가 모델에게 주던 것을 그대로 CLI 의 호출에 돌려준다. 앞 동작의 결과 · 읽은 페이지(요소 번호) · 힌트 · 그림이다.
- CLI 의 다음 호출은 모델의 답처럼 동작 하나가 되어 루프로 들어간다.
- 루프의 나머지는 바뀌지 않는다. 사이트 정하기 · 동작 판정 · 구매 관문 · 승인 카드 · 보관함 · 「이 PC에서 보기」 · 「직접 제어」 · 실시간 프레임 · PC/서버 선택 · 내부망 금지가 그대로다.

조종사가 맞추는 것은 기다림뿐이다.

| 상태 | 뜻 |
| --- | --- |
| parked | 루프가 다음 동작을 기다림 |
| inflight | 넘긴 동작의 결과를 기다리는 CLI 호출 |
| queued | 루프가 바쁠 때(판정 · 사람에게 묻는 중) 온 동작 |
| busy | 앞 동작이 아직인데 새 동작이 옴 → 하지 않고 「browser_look 으로 기다리세요」 |
| over | 작업이 끝남 → 기다리던 호출 모두 그 끝을 받음 |

**고르지 않은 안**

| 안 | 고르지 않은 까닭 |
| --- | --- |
| CDP(디버그 포트)를 CLI 에 직접 연다 — 녹화에서 Claude Code 가 찾던 것 | 브라우저 전체가 열린다(모든 로그인 · 쿠키 · 다른 탭). 카드 · 보관함 · 사이트 규칙 · 내부망 금지를 모두 건너뛴다. 이 PC 에 포트를 열지 않는다는 링크 원칙에도 어긋난다. |
| Playwright MCP 를 따로 띄운다 | 새 드라이버 · 새 프로필이라 로그인 · 볼트가 없다. 관문도, 채팅의 작업 카드도, 「직접 제어」도 없다. |
| 목표 하나를 서버에 넘기는 도구 하나(`browser_task` 위임) | 서버 에이전트에는 이미 있다. 다만 CLI 는 페이지를 보지 못하고 서버 모델 비용이 따로 든다. 사용자가 바란 것은 「Claude Code 가 브라우저를 쓰는 것」이다. |
| 앱(Electron)이 도구를 PC 브라우저 host 에 직접 잇는다 | 관문(판정 모델 · 회사 설정 · 카드 · 볼트의 사이트 확인)이 서버에 있다. 앱에 다시 만들면 규칙이 둘이 된다. 서버 브라우저(PC 앱이 꺼졌거나 「쓰지 않음」)도 쓸 수 없다. |

### 2. 작업은 「에이전트가 시작한 작업」이고, 호출자는 그 실행의 대화와 사람이 직접 친 말이다
에이전트 작업 시작을 그대로 쓰고, 호출자만 바꿔 끼운다. 서버 에이전트의 턴 대신 그 실행의 대화와 사람이 그 실행에 직접 친 말이 호출자다. 서버 작업은 최근 메시지 하나를 보지만 PC 실행은 이어 쓴 말을 반영하기 위해 최근 셋을 본다. 터미널 입력은 세지 않는다.
- 직접 친 말(`typed`)만 센다. 파일만 보낸 메시지의 채움 문구 · 넘긴 목표 · 방의 부분은 빼고, 30분 안의 마지막 셋이다.
- 실행에는 서버 턴의 메시지 표시가 없으므로 작업 시작 전에 실행 행에 임의의 보호 표식(`chat.browserGuard`)을 먼저 쓴다. 이때 DB에서 반환한 멈춤 시각으로 오래된 요청도 거른다. 이미 표식이 남아 있으면 사람이 한 말을 목표와 호출자 모두에서 제외하고 공개 페이지만 읽는다. DB 자체에 접근할 수 없으면 시작하지 않는다.
- 시작을 거절하면 소유 표식만 해제한다. 정상 종료 시에는 시작 시각을 요청 사용 경계로 저장하고 소유 표식을 해제한다. 같은 필드 `chat.browserStoppedAt`을 요청 경계로 사용하며 더 최근 값만 남긴다. 취소 때는 더 최근의 `chat.browserStoppedAt` 저장과 표식 해제를 한 쿼리로 처리하고 결과를 기다린 뒤 CLI에 멈춤을 알린다. 저장 실패나 서버 중단으로 표식이 남으면 재시작과 새 입력 이후에도 그 실행은 계속 읽기 전용이다. 권한이 필요하면 새 실행을 시작한다. 메모리만 쓰면 재시작 때 예전 권한이 살아날 수 있어 채택하지 않았다.
- 사이트 읽기와 「사람이 말한 동작」 판정은 그 말만 읽는다. CLI 가 쓴 「하려는 일」은 사이트를 정하지 않는다.

작업 목표는 「Claude Code · 내 PC — <하려는 일>」 다음에 사람의 말을 붙인 것이다. 구매 관문은 서버 에이전트의 작업처럼 목표로 「살 것이 있는가」를 보고, 묻지 않고 살지는 사람의 말로만 본다. 결과는 셋이다.
- 목표도 말도 사라고 하지 않았다 → 누르지 않는다.
- CLI 만 사라고 썼다 → 카드로 묻는다.
- 사람이 사라고 했다 → 동작 판정(결제)이 카드로 묻는다.

**고르지 않은 안**
- CLI 의 「하려는 일」을 사람의 말로 센다 — CLI 가 쓴 글로 사이트와 「사람이 말한 동작」이 정해진다. 에이전트가 쓴 목표는 근거가 아니라는 기존 원칙에 어긋난다.
- 실행의 모든 메시지(`text`)를 센다 — CLI 에게 준 첨부 주소 · 넘긴 목표 · Lite 의 채움 문구가 사람의 말이 된다(독립 검토 A4-1).

### 3. 도구는 기존 MCP 서버에 더하고, 설정은 `--mcp-config` 로 준다
같은 `process_gpt_lite` 에 열한 도구를 더하고 기존 길(`--mcp-config <상태 폴더>/mcp.json` · Codex `-c mcp_servers.…`)을 쓴다. 근거는 Context 의 실측이다.

**고르지 않은 안 — 작업 폴더 `.mcp.json`(사용자 제안)**
- 대화형 CLI 가 MCP 승인 창에서 멈추고, 기본 선택이 쓰지 않기다.
- 작업 폴더는 그 사람의 서버 폴더(git)와 이어져 있다. 실행마다 바뀌는 열쇠 경로가 든 파일이 폴더에 섞인다.
- 사람이 그 폴더에서 직접 연 Claude Code 도 그 서버를 찾는다. 그때 열쇠는 닫혀 있다.

### 4. 브라우저 도구는 그것을 줄 수 있는 앱의 실행에만 — 서버도 확인한다
- 앱은 hello 에 `caps.liteBrowser` 를 알린다. 서버는 그 값을 지킨다 — 전에는 caps 의 허용 목록이 그 값을 버렸다. 구현 중 찾은 결함이다.
- 서버는 그 실행의 도구 정보에 `browser: true` 를 넣는다. 앱은 토큰과 그 값이 둘 다 있을 때만 MCP 서버에 브라우저 도구와 안내문을 내놓는다.
- 서버의 브라우저 경로도 그 실행의 기기가 `liteBrowser` 를 알렸는지 다시 본다. 아니면 403 `no_browser` — 권한은 앱만 믿지 않는다.
- 이전 판 서버(경로 없음 404)에는 「아직 앱 브라우저 도구를 모르는 판이에요」로 답한다.

**고르지 않은 안** — 모든 앱에 도구를 준다. 이전 판 앱은 서버의 새 경로를 모르므로 도구가 실패만 한다.

### 5. 터미널은 두 번 묻지 않는다 — 승인은 카드가 묻는다
Claude Code 허용 목록에 브라우저 도구를 넣는다. 위험한 동작은 작업 카드가 묻는다(사기 · 결제 · 보내기 · 공유 · 게시 · 지우기 · 사람이 말하지 않은 곳에 쓰기). 그 PC 의 「권한 확인」이 「매번 묻기」면 사람의 선택을 따른다 — 읽기(`browser_look`)만 허용하고, 나머지는 Claude Code 가 동작마다 묻는다.

**고르지 않은 안** — 허용 목록에서 빼기. 같은 동작을 터미널과 카드에서 두 번 승인하게 된다. 휴대폰에서는 터미널 승인이 불편하다.

### 6. 그림은 Claude Code 에만, 기본은 열기 · 보기에만
MCP 결과에 그림 내용(JPEG)을 붙인다. Claude Code 는 `[text, image, text]` 로 모델에 넘긴다(실측). Codex 는 도구 결과를 글로 넘기므로 앱이 뺀다. 다른 동작은 `screenshot: true` 일 때만 붙인다 — 맥락을 아끼기 위해서다.

### 7. 끝 · 기다림 · 메모리
- 한 실행에 작업 하나다. 끝나는 때는 넷이다.
  - `browser_done`
  - 브라우저 카드 또는 실행 카드의 「멈추기」. 실행 카드에서는 소유권 확인과 Esc 전송에 성공한 뒤 `steps.interruptNow`가 `pcBrowser.interrupt`를 호출한다. 실행과 사용자에 맞는 작업만 기존 `browser.cancel`로 취소한다. 카드 생성 중이면 식별자를 받는 즉시 취소한다. 승인 대기 중에는 해당 승인을 무효화하고 세션은 유지한다. 단순히 CLI만 멈추면 나중에 승인이 실행될 수 있어 제외했다.
  - 실행이 끝남 — 다음 CLI 동작을 기다릴 때 실행 상태를 본다. 이미 승인 대기 중이면 카드 응답을 처리한 뒤 확인한다. 쉬는 시간은 마지막 호출 기준이다.
  - CLI 가 5분 동안 쓰지 않음.
- 기다리는 시간은 층마다 다르다.
  - 서버의 호출 하나: 최대 240초.
  - 앱 → 서버 HTTP: 270초.
  - MCP → 앱: 10분.
- 카드에서 사람이 늦으면 호출은 「묻는 중 — browser_look 으로 기다리세요」로 돌아온다.
- 끝난 작업은 다음 호출에 한 번 알린다. 그 호출이 오지 않아도 10분 뒤 메모리에서 지운다. 그림은 끝날 때 버린다(독립 검토 A3-2).

### 8. CLI 가 모는 작업에는 계획을 만들지 않고, 「정직」 검사를 하지 않는다
작업 시작 때의 계획(모델 호출)을 건너뛴다 — 다음 동작은 CLI 가 고른다. 아무 동작 없이 끝난 작업을 「아무 동작도 하지 못한 채」로 바꾸는 검사는 작업 모델의 거짓 끝을 막는 장치다. CLI 가 읽기만 하고 요약한 것은 정당한 끝이라 하지 않는다.

## 그림

### 구조

```mermaid
classDiagram
  class ToolDesk {
    <<module>>
    open(stateDir, token, browser, agent)
    call(key, tool, args)
    browserCall(run, tool, args)
    runs: key → jobId · token · browser · pictures
  }
  class McpServer {
    <<module>>
    toolsOf(conf)
    tools/call → text + image
  }
  class CliSession {
    <<module>>
    allowedTools(tools, permission)
    --mcp-config · settings.permissions.allow
  }
  class pcTools {
    <<module>>
    forRun(job, link) → token · browser
    access(claims) → user · device · job
  }
  class pcBrowser {
    <<module>>
    call(ctx, body)
    start(ctx, args)
    runWords(job)
    browserAllowed(ctx)
    runs: jobId → pilot · rec · taskId
  }
  class Pilot {
    next(messages)
    act(name, args)
    pending()
    end(summary)
    settle(result)
  }
  class agentBrowser {
    <<module>>
    startTask(input, run, callerOf)
    PENDING_MS
  }
  class browser {
    <<module>>
    runBrowserTask()
    askModel()
    pilotTask(id, pilot)
    effectGate() · purchaseGate()
    honest()
  }
  class pro_local_devices {
    <<table>>
    caps.liteTools
    caps.liteBrowser
  }
  class pro_local_jobs {
    <<table>>
    state
    chat.messages[typed · filler · at]
    chat.browserGuard
    chat.browserStoppedAt
  }
  McpServer --> ToolDesk : 로컬 소켓 + 실행 열쇠
  CliSession --> McpServer : --mcp-config
  ToolDesk --> pcTools : POST /tools/browser (도구 토큰)
  pcTools --> pcBrowser : withRun(access)
  class steps {
    interruptNow()
  }
  steps --> pcBrowser : interruptNow → interrupt
  pcBrowser --> browser : cancel
  pcBrowser --> Pilot : 실행마다 하나
  pcBrowser --> agentBrowser : startTask(callerOf)
  agentBrowser --> browser : runBrowserTask
  browser --> Pilot : askModel → next()
  pcBrowser ..> pro_local_devices : liteBrowser 확인
  pcBrowser ..> pro_local_jobs : 사람의 말 · 실행 상태
```

### 흐름

```mermaid
sequenceDiagram
  autonumber
  participant P as 사람(채팅)
  participant CLI as Claude Code · 내 PC
  participant APP as 앱 MCP 서버 · ToolDesk
  participant S as Lite 서버 /tools/browser
  participant DB as 실행 행
  participant PL as 조종사
  participant BT as 브라우저 작업 루프
  P->>CLI: 「가상 상점에서 최근 주문 번호 확인해 줘」
  CLI->>APP: browser_open {url, purpose}
  APP->>S: 도구 토큰
  S->>S: 기기 연결 · 실행 진행 중 · liteBrowser
  alt 실행이 끝남 · 위조 토큰 · 브라우저 없는 앱
    S-->>CLI: 403 · 401 · 403 no_browser
  else 호출 가능
    S->>DB: browserGuard 선기록 및 browserStoppedAt 조회
    DB-->>S: 표시가 이미 있으면 읽기 전용, 없으면 멈춘 뒤의 말만 사용
  end
  alt 유효한 말이 사이트를 말함
    S->>BT: startTask(호출자 = 실행의 대화 · 사람의 말) + 조종사
    BT->>PL: askModel → next(페이지)
    PL-->>CLI: 페이지(요소 번호) + 그림
    Note over P,BT: 채팅에 작업 카드 — 실시간 화면 · 이 PC에서 보기 · 직접 제어
  else 사이트가 없거나 보호 표시가 남음
    S-->>CLI: 「This browser task only reads public pages …」 + 페이지
  end
  CLI->>S: browser_click {i}(「공유하기」)
  S->>PL: act(click)
  PL->>BT: 모델의 답(동작 하나)
  BT->>BT: 동작 판정 — 보내기
  BT-->>P: 「…「공유하기」을(를) 누를까요?」 승인 · 취소
  opt 호출의 기다림(240초)이 먼저 끝남
    S-->>CLI: 「카드에서 묻는 중 — browser_look 으로 기다리세요」
    CLI->>S: browser_look
  end
  alt 작업 카드 또는 실행 카드에서 멈춤
    opt 실행 카드에서 멈춤
      P->>S: steps.interruptNow (소유자 확인)
      S->>CLI: Esc (세션 유지)
    end
    S->>BT: 작업 취소 및 대기 중인 승인 무효화
    S->>DB: browserStoppedAt 저장과 browserGuard 해제
    DB-->>S: 성공 또는 실패 (실패 시 표시 유지)
    S-->>CLI: 멈춤 결과
  else 공유만 취소 또는 승인
    alt 사람이 「취소」
      BT->>PL: next(… declined)
      PL-->>CLI: Result: not pressed … declined
    else 사람이 「승인」
      BT->>BT: 누름
      PL-->>CLI: 누른 뒤의 페이지
    end
    alt CLI 가 browser_done
      CLI->>S: browser_done {summary}
      BT-->>P: 카드 끝 — 결과 = CLI 의 요약
    else 5분 동안 호출 없음 · 실행이 끝남
      PL->>BT: finish(「한동안 쓰지 않아 …」 · 「실행이 끝나 …」)
    end
    S->>DB: 작업 시작 시각을 요청 경계로 저장하고 browserGuard 해제
  end
```

### 배포

```mermaid
flowchart LR
  subgraph PC["그 사람의 PC — 데스크톱 앱"]
    CLI["Claude Code / Codex<br/>(PTY)"] -- stdio --> MCP["MCP 서버<br/>process_gpt_lite"]
    MCP -- "로컬 소켓 + 실행 열쇠" --> TD["ToolDesk"]
    HOST["앱 브라우저<br/>browser/host.js"]
  end
  subgraph SV["Lite 서버"]
    R["/api/local-agents/tools/browser"] --> PB["조종사"]
    PB --> LOOP["브라우저 작업 루프<br/>관문 · 카드 · 볼트"]
    LOOP --> ROUTE{"PC 설정<br/>own · all · off"}
    ROUTE -- local --> LINK["데스크톱 링크"]
    ROUTE -- server --> CHR["서버 Chromium"]
  end
  subgraph DB["Supabase"]
    T1["pro_local_devices · pro_local_jobs · pro_messages"]
  end
  TD -- "HTTPS + 도구 토큰" --> R
  LINK --> HOST
  PB --> T1
  LOOP -- "작업 카드 · 실시간 화면" --> WEB["채팅(웹 · 휴대폰 · 앱)"]
```

새 서비스 · 파드 · 외부 의존은 없다. 새 경로 하나(`POST /api/local-agents/tools/browser`)와 앱의 MCP 서버 도구가 더해진다.

## 여러 사용자 · 여러 대일 때

- **상태**: 조종사는 실행마다 하나이고, 작업과 데스크톱 링크가 있는 서버 프로세스의 메모리에 있다. 에이전트가 시작한 다른 작업 · 링크와 같은 가정이다(`docs/local-agents/design.md` 「서버 한 대 기준」). 끝난 것은 10분 안에 지운다.
- **상한과 줄**: 한 사람의 에이전트 작업 상한(기본 2)과 브라우저 작업 줄(PC 브라우저는 한 번에 하나)을 그대로 따른다. 줄에 서면 호출은 그렇게 답한다. 쉬기 5분으로 브라우저를 오래 잡지 않는다. 계획 모델을 부르지 않으므로 서버 모델 비용은 동작 판정뿐이다.
- **여러 대**: 지금 운영은 Lite 한 대(k3s)다. 늘리면 설계 원칙(D-1129-07)대로 그 사람(링크)의 주인 서버를 공유 저장소 임대로 정하고, `/tools/browser` 호출을 그 서버로 보낸다. 이번에는 만들지 않는다.
- **서버가 다시 시작되면**: 조종사와 작업 연결이 사라진다. CLI 의 다음 호출은 「먼저 browser_open」을 받는다. 끊긴 작업 카드는 기존 임대 정리대로 「끊김」으로 끝난다.

## Risks / Trade-offs

- [구매 관문이 사람 말의 뜻을 정규식으로 읽는다 — 기존 부채, 이 change 가 새 호출자에게도 씀] → 새 규칙은 더하지 않았다. 사기 전 확인은 여전히 사람의 말로만 정하고, 결제는 언제나 카드로 묻는다. 모델 판정으로 바꾸면 기존 사용자에게도 추가 판정 비용과 동작 변화가 생겨 이번 범위에서 제외한다.
- [같은 사용자로 도는 다른 프로그램이 실행 열쇠(MCP 설정 0600)를 읽으면 그 실행의 브라우저를 몰 수 있다] → 할 수 있는 것은 그 실행 동안 카드 관문을 거치는 동작뿐이다. 실행이 끝나면 열쇠와 토큰이 닫힌다. 스킬 제안 도구와 같은 경계다(§13.4).
- [끊긴 CLI 작업 카드의 「다시 시도」는 서버의 브라우저 모델이 몬다(에이전트 작업의 다시 하기)] → 같은 관문을 거치므로 안전하다. CLI 가 다시 몰려면 CLI 에게 다시 말하면 된다.
- [`browser.js` 를 다른 가지도 고친다(learn-from-pc-view: 계획 줄 · stuck-handoff)] → 이 change 의 변경은 4곳 · 약 15줄이다. 계획 줄은 병합 때 조종사 갈래를 남기고 그쪽 인자를 따른다.
- 실제 CLI 바이너리와 MCP 연결 시험에는 로컬 각본 모델을 사용했다. 외부 모델 조합은 검증하지 않았다.

## 결과

- 「내 PC」 CLI 의 브라우저 일은 채팅의 작업 카드로 보인다. 위험한 동작은 같은 카드로 묻고, 보관함 값은 CLI 에 가지 않는다.
- 지켜볼 것은 셋이다.
  - 서버 로그 `[pc-browser] <CLI> run … opened <host> → task … attended | read only (<까닭>)`.
  - 작업 카드의 읽기만 까닭.
  - 403 `no_browser` · `job_over` 의 빈도.
- 시험:

| 시험 | 내용 |
| --- | --- |
| `server/test/pcBrowser.test.js` PB-U-01 ~ 14 | 관찰 · 조종사 차례 · 쉬기/실행 끝 · 사람의 말(typed · 채움 · 30분) · `call()` · 인자 거르기 · `liteBrowser` · 구매 관문 · 서버 확인 403 · 줄/상한 · 메모리 정리 · 카드 생성 전 동시 조회와 시작 거절 · 멈춘 시각의 경계 · 저장 응답 순서 |
| `server/test/pcBrowser.integration.test.js` PB-I-01 ~ 07 | 실제 DB · Chromium · 대역 판정. 공유 카드 → 취소, 말에 없는 주문 거절, 다시 주문 승인, 보관함 값이 어떤 답에도 없음, 실행 끝 403, 읽기만, 위조 토큰, 쉬기, 취소 직전 실행 정보로 다시 열기 · 저장 실패 후 재개 · 실행 카드 멈추기 · 정상 종료 뒤 재개 |
| `desktop/test/browserTools.test.js` DB-01 ~ 04 | 도구 목록 · 그림 · 토큰 없음/Codex/404 · 허용 목록 · `--mcp-config`(작업 폴더에 `.mcp.json` 없음) · runner → `tools.browser` · hello caps |
| `server/test/pcProposals.e2e.mjs` | 실제 BFF · runner · 대역 CLI — 도구 열여섯 개 · `caps.liteBrowser` |
| `e2e/tests/feature/pc-browser.spec.js` F-PCB-01 ~ 02 | 실시간 화면 카드 → 「공유하기」 카드 → 「취소」 → 누르지 않음 → 끝, 휴대폰 밝게 · 어둡게 |

### 검수 시 구분할 요청의 범위

- 기존 CLI 도구 선택 원칙을 유지한다. 구매 여부를 확인하는 기존 정규식은 브라우저 동작 단계의 알려진 예외다. 새로 구매 의사를 추론하거나 승인 요건을 완화하는 규칙은 추가하지 않는다. 기존 판정을 모델로 바꾸면 다른 작업의 비용과 동작도 달라지므로 이번 작업에서 제외했다.
- 같은 PC 실행에서 사이트와 행동을 나누어 보낼 수 있어 아직 쓰지 않은 직접 입력의 마지막 세 건을 함께 읽는다(PB-U-04). 작업을 마치면 시작 시각까지의 요청을 소진한다. 실행 도중의 새 입력은 다음 작업에 남긴다(PB-I-07). 사람이 멈춘 경우에는 멈춘 시각까지 모두 소진한다. 저장 실패 시 같은 실행은 계속 읽기만 한다(PB-I-04~06). 이미 수행한 전송 지시를 다시 사용할 위험이 있어 정상 완료한 작업의 지시를 다음 작업까지 보존하는 안은 채택하지 않았다.
- 페이지 글과 선택한 그림은 해당 PC 실행의 CLI에 반환되며 그 CLI가 사용하는 모델의 입력이 될 수 있다. 페이지 자체에는 업무 자료가 포함될 수 있다. 보관함 값 마스킹과 페이지 전체 비식별화는 구분한다. 별도 회사 설정은 도입하지 않는다. 기존 PC 도구와 동작 정책을 유지하며, 새로운 조직 정책은 모든 PC 도구의 자료 처리 범위와 함께 별도 검토해야 한다.
