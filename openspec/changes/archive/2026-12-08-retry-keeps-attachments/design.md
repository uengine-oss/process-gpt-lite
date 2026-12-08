# ADR: 방에 올라온 파일은 서버가 읽어 준다(chat_file_read) — 파일 위치 규칙을 실제에 맞게 쓰고, 라우터가 답하지 못한 턴의 대화도 남긴다

- 상태: 제안 · 2026-12-07
- 스펙: `openspec/specs/chat-file-read`(새 기능 — 「이 대화방에 올라온 파일은 다시 첨부하지 않아도 에이전트가 읽는다」 · 「파일 위치 규칙은 첨부가 실제로 있는 곳을 가리킨다」), `openspec/specs/chat-thread-list` 「라우터가 답하지 못해 바로 간 턴의 대화도 라우터의 후보로 남는다」(이 변경의 ADDED 델타)
- 변경: `openspec/changes/retry-keeps-attachments`(브랜치 `feat/retry-keeps-attachments`)
- PR: uengine-oss/process-gpt-lite #236
- 카탈로그: `e2e/README.md` §141

## 2026-12-07

### Context

- 운영 기록(휴대폰, 12-07 22:14 녹화): 사람이 대화방에 공문 PDF와 단가표 그림(`image.png`)을 올리고 「이 공문을 첨부한 … 단가로 맞춰」라고 맡겼다. 해당 턴들은 모델 측 오류(크레딧 부족 400)로 끝났다. 운영 모델을 바꾼 뒤(k8s #17) 같은 말로 다시 맡기자 두 가지 일이 일어났다.
  - 메시지 위에 「↳ 새 주제 · … · logprob 0.89」가 붙었다. 대화 분류가 같은 일의 재시도를 새 주제로 나눴다.
  - 에이전트는 「현재 대화에는 image.png와 PDF 카드가 보이지만, 지정된 업로드 경로에서 파일 내용이 열리지 않습니다 … 어떤 방식으로 진행할까요?」라고 답했다. 사람은 「뭐 찾고 있어 이 파일을」이라고 되물었다.
- 사람이 바라는 것: 바로 위에 보이는 첨부를 다시 달라고 하지 않고 그대로 써서 일을 해내는 것.

### 원인(코드)

1. **운영에서는 첨부가 에이전트 작업 공간에 놓이지 않는다.** `server/lib/attachments.js`의 `saveAttachment`는 첨부를 저장소(`files` 버킷, `pgpt-pro/<사람>/att/<id>.<ext>`)에 올린다. 에이전트 작업 공간이 이 서버의 디스크에 있을 때만(`workspaceHostPath('/workspace')`, 로컬 · Docker) `/workspace/uploads/<사람>/<id>/<이름>`에 쓴다. 에이전트가 별도로 실행되는 운영 환경에서는 쓰지 않는다.
2. **첨부는 해당 첨부를 포함한 턴에만 전달된다.** `server/lib/agent.js`의 요청(`request`)은 이번 턴의 첨부(`uploads`)를 `attachmentHint`(주소 또는 해당 대화의 지식 문서 — `indexForRoom`)와 `files`로만 보낸다. 앞선 턴의 첨부는 해당 대화의 에이전트 기록 안에만 있다.
3. **다른 대화로 넘어간 턴은 이름과 card만 받는다.** `server/lib/roomOutputs.js`의 「[이 방의 최근 결과물]」은 이름 · 종류 · 출처 · card만 담은 자료다. 주소는 의도적으로 넣지 않는다.
4. **파일 위치 규칙이 파일이 없는 곳을 가리켰다.** `server/lib/provenance.js`의 `workspaceHint`는 늘 「참고 자료는 … `/workspace/uploads/<사람>/` 아래」라고 안내했다. 운영에서는 그곳에 아무것도 없다. 그래서 에이전트는 카드를 보고도 「지정된 업로드 경로에서 … 열리지 않습니다」라고 답했다.
5. **실패한 턴의 대화는 라우터의 후보로 남지 않았다.** 판단 모델이 실패하는 동안(라우터 5xx) `openTurn`은 턴을 에이전트로 바로 보냈다(`thread.conversation_id`, 없으면 새 id). 라우터를 거치지 않아 `context_threads`의 행(최근 요청 · 답)이 갱신되지 않았고, 사용자 메시지에도 대화 표시가 없었다. 판단 모델을 바꾼 뒤 보낸 재시도에서는 해당 요청과 첨부가 있던 대화를 후보에서 볼 수 없어 새 주제로 넘어갔다.

### 결정

1. **방의 파일을 읽는 도구 `chat_file_read`를 `pgpt-folders`에 둔다**(`server/lib/chatFileRead.js`, `server/mcp/folders.js`). `pgpt-folders`는 이미 운영 에이전트에 사람의 토큰과 `X-Conversation-Id`로 연결되어 있으므로 배포를 바꿀 필요가 없다. 파일은 `browserFiles.js`의 `namedFiles`(이름 · card · 경로 — 식별자로만 사용)로 방 전체에서 찾는다. 대화는 `chatFolders.js`의 `caller`로 정하되, 읽기 전용 옵션(`read`)으로 「사람이 지켜보는 답」 조건만 제외한다. 다른 사람의 대화는 지금처럼 거절한다.
2. **바이트는 서버가 보관한 사본에서 읽는다.** `browser.js`의 `localCopy`(저장 키 · 비공개 저장소 · 폴더 권한)를 그대로 쓴다. 주소를 가져오거나 브라우저 작업을 사용하지 않는다. 도구 설명에 「사람에게 다시 올려 달라고 하기 전에 먼저 이 도구로」 · 「파일 주소를 브라우저 작업이나 직접 내려받기로 열지 마세요」를 넣는다(행동 안내는 도구 설명에 넣고, 「[이 방의 최근 결과물]」은 자료로만 둔다).
3. **결과는 글로만 돌려준다.** 문서는 `folders/indexer.js`의 `extract` · `google.js`의 `textAnswer`로 추출한 본문을 돌려준다(`drive_read` · `folder_read`와 같은 상한). 그림은 회사 모델(`llm.js`의 `chat`, 운영 `PRO_LLM_MODEL`)이 그림에 보이는 글 · 숫자 · 표를 옮긴 글을 돌려준다. 녹음 · 영상은 `transcribe_audio`에 전달할 값을 돌려준다. MCP 그림 블록을 쓰지 않는 이유: 운영 에이전트는 Responses API로 실행되는 모델이라 도구 결과 속 그림을 받을 수 있는지 확인되지 않았다. 글은 어느 모델이든 받는다. 그림의 종류는 이름이 아니라 첫 바이트로 판별한다.
4. **파일 위치 규칙을 실제에 맞게 쓴다.** `workspaceHint(user, conv, { uploadsHere, readTool })`. `uploadsHere`는 `saveAttachment`와 같은 기준(`workspaceHostPath('/workspace')`)으로 판단하고, `readTool`은 `agentTools.toolState('folders')`가 `not_wired`가 아닌지를 나타낸다(1분 캐시, 2초 안에 답이 없으면 `unknown` — 이름을 언급한다).
5. **라우터가 답하지 못해 바로 넘어간 턴의 대화도 남긴다.** `openTurn`이 라우터 대신 에이전트로 보낸 턴(`askedRouter && !routed`)은 답이 끝난 뒤 해당 대화를 `touchContext`로 남긴다. 이때 기존 행의 제목은 덮어쓰지 않는다(`contextUpsert({ keepTitle: true })`). 해당 턴의 메시지에는 에이전트가 알려 준 대화 id를, 없으면 보낸 요청의 대화 id(`sentConv`)를 `conv`로 표시한다. 판단에는 구조적 신호(라우터의 답 유무)만 사용하고, 메시지의 낱말은 읽지 않는다.
6. **바꾸지 않는 것.** 「[이 방의 최근 결과물]」의 머리말 · 줄(자료일 뿐, 주소 없음)과 이번 턴 첨부의 `attachmentHint`(편집 · 받아쓰기 흐름에서 해당 값을 사용)는 그대로 둔다.

### 대화 분류 모델 재비교(context-router-eval, 114건 · 바쁜 조건 포함)

운영 LiteLLM에서 같은 자료로 다시 실행했다. 「잘못 둔 것」은 다른 대화로 잘못 연결한 것(wrong_continue), 「잘못 가른 것」은 이어야 할 것을 새 주제로 나눈 것(wrong_new)이다. 묶기 점수는 쌍 F1이다.

| 모델 · 방식 | 조건 | 맞음 | 잘못 둔 것 | 잘못 가른 것 | p50 / p90 (ms) | 묶기 쌍 F1 |
|---|---|---|---|---|---|---|
| sonnet(json, 이전 기준) | 기본 / 바쁨 | 0.956 / 0.947 | 0 / 0 | 0 / 0 | 1626 / 2856 · 1702 / 3167 | 0.910 / 0.853 |
| frentis-ai-model(logprob,json — 현재 운영) | 기본 / 바쁨 | 0.921 / 0.877 | 7 / 10 | 1 / 2 | 468 / 775 · 525 / 849 | 0.853 / 0.867 |
| gpt-5.6-luna(json, 기본 추론) | 기본 / 바쁨 | 0.939 / 0.886 | 6 / 11 | 1 / 1 | 2220 / 2762 · 2170 / 2822 | 0.858 / 0.838 |
| gpt-5.6-luna(json, `reasoning_effort: none`) | 기본 / 바쁨 | 0.947 / 0.895 | 5 / 9 | 1 / 3 | 1377 / 1744 · 1294 / 1562 | 0.922 / 0.882 |

- 짝지은 비교(정답 여부가 다른 문항만 집계): frentis 대 luna(none)는 2 : 7(p=0.18)로 유의하지 않다. sonnet 대 frentis는 14 : 2(p=0.004)다.
- luna를 기본 추론으로 쓰면 판단 호출의 `max_tokens` 200을 추론에 모두 써서 빈 답이 나온 경우가 조건마다 한 번씩 있었다(추론 토큰 최대 200). luna는 `top_logprobs`를 5개까지만 받으므로 logprob 방식을 쓸 수 없고, `temperature: 0`도 거부한다(라우터의 `_ChatLLM`이 제외하고 다시 호출한다). 제목 호출(`max_tokens` 80, json)은 frentis를 그대로 쓴다.
- **결정: 분류 모델은 바꾸지 않는다(k8s 변경 없음).** luna(none)는 정답 점수가 2~3점 높지만 유의하지 않다. 지연은 세 배(p50 0.47초 → 1.38초)다. 이번 사고에 해당하는 「잘못 가른 것」은 바쁜 조건에서 오히려 늘었다(2 → 3). 첨부를 열지 못하는 문제는 분류와 상관없이 결정 1~5로 해결된다. 재시도가 다른 주제로 나뉘는 문제는 결정 5로 후보 자료를 채워 줄인다. Claude를 다시 쓸 수 있게 되면 sonnet(json)으로 돌아가는 것이 가장 낫다.

### 그림

```mermaid
classDiagram
  class FoldersMcp {
    +callTool(user, name, args, ctx)
    chat_file_read
    folder_put
    folder_read
  }
  class ChatFileRead {
    +readChatFile(user, args, ctx, deps)
    +imageType(buf)
    +READ_LIMITS
    +LOOK(why)
  }
  class ChatFolders {
    +callerOf(user, ctx, deps, read)
    +ownRoomPath(c, room)
    +putFiles(user, args, ctx, deps)
  }
  class BrowserFiles {
    +fileCandidates(user, threadId, all)
    +namedFiles(user, threadId, names, list, turn)
    +asTaskFile(c)
  }
  class Browser {
    +localCopy(f, userId)
  }
  class Provenance {
    +workspaceHint(user, conv, uploadsHere, readTool)
  }
  class Agent {
    +straightConv(askedRouter, routedNow, conv, kind)
    +contextUpsert(keepTitle)
    -touchContext(user, routing, text, answer, keepTitle)
  }
  FoldersMcp --> ChatFileRead : chat_file_read
  ChatFileRead --> ChatFolders : 대화 정하기(read)
  ChatFileRead --> BrowserFiles : 방의 파일 · 식별자로 찾기
  ChatFileRead --> Browser : 보관된 사본 읽기
  ChatFileRead ..> Indexer : 문서 본문
  ChatFileRead ..> Llm : 그림을 글로
  Agent --> Provenance : 파일 위치 규칙
  Agent ..> AgentTools : toolState('folders')
```

```mermaid
sequenceDiagram
  autonumber
  actor P as 사람
  participant L as Lite 서버(agent.js)
  participant R as context-router
  participant A as 에이전트(deepagents)
  participant F as pgpt-folders(chat_file_read)
  participant S as 저장소(files 버킷)
  participant M as 회사 모델
  P->>L: 공문.pdf · image.png 첨부 + 「단가 맞춰」
  L->>R: 라우팅 요청
  R-->>L: 5xx(판단 모델 오류)
  L->>A: 바로 보냄(sentConv = 대화 X)
  A-->>L: 오류가 담긴 답
  L->>L: 대화 X 를 context_threads 에 남김(제목 유지) · 메시지에 conv X
  P->>L: 「다시 해 줘」
  L->>R: 라우팅(후보: 대화 X — 최근 요청 · 올라온 파일)
  R->>A: 대화 Y(새 주제)로 간 경우
  Note over L,A: 파일 위치 규칙: 첨부는 작업 공간에 없다 → chat_file_read
  A->>F: chat_file_read(name: image.png, X-Conversation-Id: Y)
  F->>L: 대화 Y → 이 사람의 방(caller, read)
  F->>S: 카드의 저장 키로 사본 읽기(주소를 가져오지 않음)
  F->>M: 그림 → 글(표)
  M-->>F: 표를 옮긴 글
  F-->>A: {kind: image, text}
  A-->>P: 그 내용으로 답(다시 올려 달라고 하지 않음)
```

### 배포

- 배포 변경 없음: SQL · 환경 변수 · k8s 변경이 없다. `pgpt-folders`는 운영 에이전트 설정(`process-gpt-deepagents-config.yaml`)에 사람의 토큰과 `X-Conversation-Id`로 이미 연결되어 있다. 새 도구는 Lite 서버를 배포하면 목록에 나온다.
- 그림을 읽는 모델은 Lite의 기본 모델(운영 `PRO_LLM_MODEL` = frentis-ai-model)이다. 사용자 메시지 속 그림을 읽을 수 있음은 운영 게이트웨이에서 확인했다.

### 시험

- 단위 `server/test/chatFileRead.test.js` CR-U-01~08(모델 · DB 없음), `server/test/routerFallback.test.js` RF-U-08 · 09
- 통합 `server/test/chatFileRead.integration.test.js` CR-I-01~04(로컬 Supabase — CR-I-04는 DB 없이)
- 화면 `e2e/tests/feature/chat-file-read.spec.js` F-CFR-01 · 02(자체 스택 · 가짜 모델 · 가짜 에이전트)

### 남은 일

- 이번 턴 첨부의 `attachmentHint`에는 여전히 첨부 주소가 담긴다. 편집 · 받아쓰기 도구가 해당 값을 쓰기 때문이다. 이 값도 `chat_file_read`의 card로 바꿀지는 따로 정한다.
- 스캔한 PDF(글이 없는 PDF)는 `no_text`로 끝난다. 각 쪽을 그림으로 바꿔 모델로 읽는 일은 다음 단계다.
- 5MB가 넘는 그림은 축소해서 읽지 않고 알리기만 한다(서버에 그림 축소 도구가 없다).
- 열린 문서를 에이전트가 수정하는 일(이음오피스 편집기)은 다른 change에서 다룬다.
