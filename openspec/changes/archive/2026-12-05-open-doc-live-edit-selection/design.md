# ADR: 열린 마크다운도 편집기 안에서 고치고, 고른 부분 · 여는 번호를 메시지에 실어 보낸다

- 상태: 제안 · 2026-12-05
- 결정 기록: 위임 판단 7건(아래 결정 1~7 — process-gpt `docs/decisions/2026-12.md` 반영 대기)
- 스펙: `openspec/specs/office-live-edit` 「문서에서 선택한 부분이 채팅 입력창에 칩으로 표시된다」 · 「열린 마크다운 문서도 그 편집기 안에서 바로 고친다」 · 「사람이 고치는 중에도 AI 고침은 그 자리를 확인한 뒤 들어간다」 · 「머리줄은 AI 가 이 문서를 그 자리에서 고칠 수 있는지 그대로 알린다」 · 「바로 고칠 수 없으면 새 판으로 고치고, 열린 편집기에서 그 판으로 바꿀 수 있다」 · 「같은 문서가 여러 곳에 열려 있으면 요청을 보낸 화면의 편집기만 고친다」
- 설계 노트: `docs/office-live-edit/design.md` (2026-12-05 절)
- PR: uengine-oss/process-gpt-lite (feat/open-doc-live-edit-selection) · uengine-oss/process-gpt-office-host (feat/markdown-live-selection)
- 작업 보드: 2026-12-05 화면 녹화(채팅 방)

## Context

2026-12-05 화면 녹화(93초). 사람이 채팅 옆 편집기에 강의 계획 문서(.md)를 열어 두었고, 머리줄에는 「대화와 연결됨」(풍선 「대화창에 적은 수정안이 이 문서에 바로 적용돼요」)이 떠 있었다.

1. 일을 시키자 결과가 같은 이름의 새 파일 카드로 왔다. 열린 편집기는 처음 판을 그대로 보여 줬다. 답에는 「열려 있는 편집 화면에는 바로 반영되지 않을 수 있어요. 문서를 다시 열어 확인한 뒤 저장해 주세요」라는 말이 붙었다.
2. 참고 자료 목록의 두 항목을 골라 「이 부분도 링크를 걸어줘」라고 했다. 입력창에 칩이 뜨지 않았고 턴에도 고른 부분이 실리지 않았다. 에이전트는 「이 부분」을 바로 앞 턴에 만든 표로 알아들었다.

코드에서 확인한 원인:

- 열린 화면을 고치는 실시간 세션(office-host 의 office_live_*)은 워드 · 엑셀 · 한글에만 있었다. 마크다운 편집기에는 편집기 안 AI 가 쓰는 연산(블록 목차 · 블록 바꾸기 · 글 바꾸기 · 링크 · 목록 · 표)이 있지만 바깥에 열려 있지 않았다.
- 마크다운 턴의 안내는 「이 형식은 열린 화면을 고치는 도구가 없으니 읽고 답하라」였다. 같은 턴의 작업 폴더 안내는 「고칠 파일을 그 자리에서 고치라」였다. 에이전트는 작업실의 사본을 고쳤고, 그 파일이 턴의 결과물 카드가 됐다. 답의 문장은 제품 문구가 아니다. 엇갈린 두 안내 사이에서 모델이 스스로 붙인 말이다.
- 머리줄은 형식과 상관없이 「바로 적용돼요」라고 약속했다.
- 편집기 페이지는 워드에서만 고른 부분을 Lite 에 알렸다.
- 턴이 고칠 문서는 「이 사람의 가장 최근 라이브 연결」이었다. 같은 파일을 PC 와 휴대폰에 열어 두면 어느 쪽을 고칠지 정해지지 않았다.

## Goals / Non-Goals

**Goals:**
- 열린 .md 는 에이전트가 열린 편집기 안에서 고친다. 사람이 보는 앞에서 바뀌고, 편집기의 되돌리기로 되돌릴 수 있고, 저장은 사람이 한다.
- 마크다운 · 엑셀에서 고른 부분이 입력창 칩이 되고 다음 턴에 실린다(워드와 같은 길).
- 사람이 같은 문서를 고치는 중에도 막지 않는다. AI 의 고침이 사람이 방금 고친 블록을 덮어쓰지 않는다.
- 머리줄과 안내가 사실을 말한다. 바로 고칠 수 없는 형식은 「새 판으로 고쳐요」이고, 그 새 판이 오면 열린 편집기 위에서 바꿀 수 있다.
- 같은 문서가 여러 곳에 열려 있으면 메시지를 보낸 화면의 편집기를 고친다.

**Non-Goals:**
- 실시간 공동 편집(여러 사람이 한 편집기 상태를 나누는 것). 두 사람이 같은 폴더 파일을 열면 지금처럼 각자의 편집기이고, 저장이 겹치면 폴더 규칙을 따른다.
- 한글의 고른 부분 칩. 파워포인트 · PDF · HTML · 마인드맵 · .txt 를 바로 고치는 일.
- 편집기에서 저장한 판을 다음 턴의 작업실에 넣는 일(작업실 복원은 deepagents 쪽 변경이 필요하다. 남은 일로 둔다).
- 「열린 문서가 있을 때 한 말은 그 문서에 대한 작업」 판단(함께 도는 변경 open-doc-request-is-task 가 맡는다). 이 변경은 열린 문서 · 고른 부분 · 여는 번호를 턴 맥락에 넣는 길만 맡는다.

## Decisions

### 1. 마크다운 실시간 세션은 편집기 페이지가 편집기 자신의 연산으로 답한다

office-host 는 워드 · 엑셀의 편집기 안 MCP 브리지와 같은 통로(`<편집기>:mcp-command` → 결과)를 마크다운에도 연다. 명령에 답하는 것은 office-host 의 편집기 페이지 코드다. 빌드 단계에서 마크다운 편집기의 연산 모듈(블록 목차, 블록을 마크다운으로 읽기, 연산 검사 · 실행, 연산 설명서)을 페이지에 꺼내 쓴다. 한글 편집기를 꺼내는 방식과 같다. 연산은 편집기가 AI 패널에서 쓰는 그대로 실행된다. 그래서 고친 곳의 노란 표시와 되돌리기 기록도 편집기의 것이다. 이음오피스 포크의 소스는 바꾸지 않는다. 편집기 쪽 이름이 바뀌면 빌드가 실패해 바로 드러난다.

검토 대상: office-host `host/build-web.mjs` · `host/page-live.mjs` · `host/live.mjs` · `host/worker-mcp.mjs`.

**선택하지 않은 안:** 포크에 마크다운 MCP 브리지를 더한다 — 포크는 원본을 그대로 따라가는 원칙이 있고, 같은 일이 빌드 단계에서 된다. / 서버가 파일을 고쳐 편집기에 다시 불러오게 한다 — 사람의 저장 안 한 고침과 되돌리기 기록을 잃는다.

### 2. 사람이 쓰는 중에는 잠그지 않고, 번호로 가리킨 블록이 읽었을 때와 같은지만 본다

페이지는 에이전트가 문서를 읽을 때(그리고 고친 뒤) 최상위 블록마다 「종류 + 글」 지문을 남긴다. 번호로 블록을 가리키는 연산 묶음이 오면, 그 묶음이 가리키는 블록의 지문을 지금 문서와 비교한다. 다르면 아무것도 고치지 않는다. 에이전트에는 「그 사이 사람이 문서를 고쳐서 블록 N 이(가) 읽었을 때와 달라졌어요(읽었을 때: …, 지금: …)」 오류가 간다. 에이전트는 다시 읽고 지금 번호로 고친다. 거절해도 「읽었을 때」는 그대로 두므로, 읽지 않고 같은 묶음을 다시 보내면 또 거절된다. 사람이 위에 블록을 하나 넣어 번호가 밀린 경우도 같은 방식으로 걸린다. 읽은 적 없이 번호로 고치면 「먼저 읽으라」며 거절한다. 사람이 손대지 않은 블록의 고침은 사람이 다른 곳에 쓰는 동안에도 바로 들어간다. 지문의 글은 편집기 AI 가 보는 글(사람이 「AI 에게 숨기기」로 가린 곳은 표시만)로 만든다.

**선택하지 않은 안:** 편집기 자체의 「문서가 바뀌었으면 거절」 규칙 — 문서 어디든 한 글자만 바뀌어도 거절하므로, 사람이 계속 쓰는 동안 AI 가 한 번도 고치지 못한다. / 편집 잠금 — 사람을 막는다. / 공동 편집(CRDT) — 범위 밖이다.

### 3. AI 의 고침 한 번은 사람의 입력과 섞이지 않는 되돌리기 단위다

연산 묶음을 실행하기 전과 후에 편집기의 되돌리기 기록을 닫는다. 그래서 AI 의 고침은 바로 앞뒤에 사람이 친 글과 같은 되돌리기 단계로 묶이지 않는다. ⌘Z 는 AI 의 고침만 되돌리고, 사람의 글은 남는다. 한 묶음이 떨어진 여러 곳을 고치면 편집기의 되돌리기 규칙에 따라 여러 단계가 될 수 있다. 저장은 사람이 한다. 마크다운에 대한 office_live_save 는 거절한다. 저장하면 지금의 카드 규칙대로 카드가 저장한 판을 가리키고, 앞 판은 판 기록에 남는다.

**선택하지 않은 안:** 묶음 전체를 한 트랜잭션으로 — 편집기의 연산 실행기가 연산마다 따로 반영하므로 바깥에서 묶을 수 없다.

### 4. 고른 부분과 열린 문서는 메시지에 실어 보낸다(서버는 들고 있지 않다)

편집기 페이지가 마크다운 · 엑셀의 고른 부분도 바뀔 때마다 알린다. 마크다운은 블록 범위, 가장 가까운 제목, 종류(목록 n항목 · 표 n · r행 c열 · 문단 · 블록 n개), 고른 글이다. 엑셀은 시트 · 범위 · 값(편집기의 스프레드시트 API, 없으면 이름 상자)이다. 스프레드시트 API 도 결정 1처럼 빌드 단계에서 페이지에 꺼낸다(편집기의 개발용 시험 훅에 기대지 않는다). 열 전체나 시트 전체를 골라도 값은 앞의 40행 · 20열만 읽는다. 시트는 늘 놓인 칸이 있으므로(열 때 A1), 셀 하나는 사람이 표를 누르거나 키를 쓴 뒤에만 알린다. 여러 칸의 범위는 바로 알린다. 칩은 워드와 같은 길로 다음 메시지의 맥락(JSON)에 실린다. 메시지의 열린 문서(`openDoc`)에는 이 화면의 「여는 번호」(`opening`)가 하나 더 실린다. 서버는 「지금 고른 것」이나 「지금 연 화면」을 메모리에 두지 않는다. 그래서 메시지를 받는 Lite 서버가 여럿이어도 같다.

**선택하지 않은 안:** 서버가 사람별 「지금 선택」을 들고 있는다 — 파드가 여럿이면 다른 파드가 모르고, 메시지와 선택의 순서가 어긋날 수 있다.

### 5. 턴이 고칠 편집기는 메시지를 보낸 화면의 것이다

Lite 화면은 편집기를 열 때 여는 번호를 편집기 주소에 넣는다. office-host 는 그 번호를 세션과 함께 열린 문서 목록(office_live_documents)에 싣는다. 턴은 메시지의 열린 문서를 먼저 쓴다. 같은 파일의 라이브 연결이 있으면 둘을 합친다. 메시지에 열린 문서가 없을 때만 가장 최근 라이브 연결을 쓴다. 에이전트 안내에는 「opening 이 '<번호>' 인 세션이 이 메시지를 보낸 화면」이라는 줄이 간다. 검수의 전후 읽기도 같은 세션을 고른다.

**선택하지 않은 안:** 가장 최근 라이브 연결 — PC 와 휴대폰에 같은 파일이 열려 있으면 나중에 연 쪽이 고쳐진다.

### 6. 머리줄과 안내는 사실을 말하고, 새 판은 화면이 알린다

바로 고치는 형식(워드 · 엑셀 · 한글 · 마크다운 .md)은 화면과 서버가 같은 목록을 쓴다(단위 시험이 둘을 비교한다). 그 밖의 형식은 머리줄이 「대화와 연결됨 · 새 판으로 고쳐요」(점은 속이 빈 원)이고, 휴대폰 · 최대화 화면의 다이얼 안내도 「보내면 AI가 문서의 새 판을 만들어요」다. 에이전트 안내는 「같은 이름의 파일을 새 판으로 고치라」고 한다. 그 턴의 같은 이름 파일 카드가 오면, 열린 편집기 위에 「AI가 이 문서의 새 판을 만들었어요 · 이 판으로 바꾸기 · 닫기」 띠가 뜬다. 바꿀 때 저장 안 한 고침이 있으면 「저장하고 바꾸기 · 내 고침 버리고 바꾸기 · 취소」를 묻는다. 같은 파일인지는 지금 대화의 에이전트 파일 카드 이름으로 정한다(문서를 열 때 이미 있던 카드는 새 판이 아니다).

**선택하지 않은 안:** 에이전트의 답에 맡긴다 — 녹화의 「반영되지 않을 수 있어요」가 그렇게 나왔다.

### 7. 열린 문서를 편집기에서 고친 턴은 같은 이름의 작업실 파일을 새 카드로 올리지 않는다

에이전트 안내와 작업 폴더 안내에 「열린 문서는 작업실의 사본이 아니라 편집기에서 고치라」는 줄을 넣는다. 그래도 같은 이름의 작업실 파일이 생기면, 편집기에서 고친 턴이면(편집기가 확인한 고침이 하나라도 있으면) 그 파일을 결과물 카드로 올리지 않는다. 편집기에서 고치지 못한 턴(연결이 끊긴 마크다운, 바로 고칠 수 없는 형식)은 카드를 올리고 결정 6 의 띠가 알린다.

**선택하지 않은 안:** 이름이 같으면 늘 막는다 — 편집기에서 고치지 못한 턴의 결과가 사라진다.

## 그림

### 구조

```mermaid
classDiagram
  class OfficeEditorFrame["src/components/OfficeEditorFrame.vue"] {
    <<component>>
    +opening prop
    +inPlace badge
    emit selection · mention
  }
  class OfficeSheet["src/components/OfficeSheet.vue"] {
    <<component>>
    +newVersion band
    +useVersion()
  }
  class EditorKinds["src/editorKinds.js"] {
    <<module>>
    +LIVE_EDIT
    +liveEditable(name)
  }
  class OpenDocVersion["src/openDocVersion.js"] {
    <<module>>
    +versionIds(messages, name)
    +newVersionOf(messages, doc, known)
  }
  class DocSelection["src/docSelection.js"] {
    <<module>>
    +docSelectionOf(sel, file)
    +mentionContext(mentions)
  }
  class AppStore["src/stores/app.js"] {
    <<store>>
    +officeDoc.opening
    +send() openDoc
  }
  class CraftLive["server/lib/craftLive.js"] {
    <<module>>
    +LIVE_EDIT
    +openDocOf(x)
    +openForTurn(message, live)
    +liveHint(open)
    +sameDocName(a, b)
  }
  class Agent["server/lib/agent.js"] {
    <<module>>
    delegate: live, folderNote, file cards
  }
  class WorkFolder["server/lib/workFolder.js"] {
    <<module>>
    +besideOpenDoc(note, file)
  }
  class OfficeMcp["server/mcp/office.js"] {
    <<module>>
    office_live_* 중계 · editOutcome
  }
  class PageLive["office-host host/page-live.mjs"] {
    <<module>>
    +markdownSelection(ed)
    +sheetsSelection()
    +markdownLiveBridge(ipc)
    +blockPrints(doc)
    +staleBlock(ops, seen, now)
  }
  class HostLive["office-host host/live.mjs"] {
    <<module>>
    LIVE_EDITORS + markdown
    +sessionsOf(user) opening
  }
  class WorkerMcp["office-host host/worker-mcp.mjs"] {
    <<module>>
    office_live_read · office_live_apply_ops
  }
  class MdAgent["window.__ieumMarkdownAgent"] {
    <<build-web exposeMarkdownAgent>>
    buildDocContext · executeTool · runOps · validateOps · buildOpsGuide
  }
  OfficeSheet --> OfficeEditorFrame : opening · 새 판 띠
  OfficeSheet --> OpenDocVersion
  OfficeEditorFrame --> EditorKinds : 머리줄
  OfficeEditorFrame --> PageLive : iframe(opening, assistant=parent)
  PageLive --> OfficeEditorFrame : selection · mention
  OfficeSheet --> AppStore : setDocSel
  AppStore --> DocSelection : 칩 · mentionContext
  AppStore --> Agent : 메시지(text, context, openDoc+opening)
  Agent --> CraftLive : openForTurn · liveHint
  Agent --> WorkFolder : besideOpenDoc
  OfficeMcp --> WorkerMcp : 사용자 토큰으로 중계
  WorkerMcp --> HostLive : runLive · markdown mcp-command
  HostLive --> PageLive : 편집기 페이지
  PageLive --> MdAgent : 연산 실행
```

### 흐름

```mermaid
sequenceDiagram
  participant P as 사람(편집기 화면)
  participant W as Lite 화면
  participant S as Lite 서버
  participant A as 에이전트(deepagents)
  participant H as office-host
  participant E as 편집기 페이지(마크다운)
  P->>E: 목록 두 항목을 끌어 고른다
  E-->>W: selection {editor: markdown, blockIndex, heading, text}
  W-->>P: 칩 「@5. 참고 자료 · 목록 2항목 "…"」
  P->>W: 「이 부분도 링크를 걸어줘」 보내기
  W->>S: 메시지(context: 고른 부분 JSON, openDoc: file · editor · opening)
  S->>A: 턴(열린 문서 안내 + opening 줄 + 작업 폴더 줄의 「열린 문서는 편집기에서」)
  A->>H: office_live_documents
  H-->>A: 세션 목록(opening 포함)
  A->>H: office_live_read(session)
  H->>E: read_document
  E-->>H: 블록 목차 + 연산 설명서(지문을 남긴다)
  A->>H: office_live_apply_ops(setLink × 2, target = 고른 블록)
  H->>E: apply_ops
  alt 가리킨 블록이 읽었을 때와 같다
    E->>E: 되돌리기 기록 닫기 → 연산 실행 → 닫기, 노란 표시
    E-->>H: {ok, mutated, applied}
    H-->>A: 결과
    A-->>S: 답
    S-->>W: 답(같은 이름 작업실 파일은 카드로 올리지 않음)
  else 그 사이 사람이 그 블록을 고쳤다
    E-->>H: 오류 「그 사이 사람이 문서를 고쳐서 블록 N …」
    H-->>A: 오류(고치지 않음)
    A->>H: office_live_read → 지금 번호로 다시 apply_ops
  end
```

```mermaid
sequenceDiagram
  participant P as 사람
  participant W as Lite 화면(OfficeSheet)
  participant S as Lite 서버
  participant A as 에이전트
  Note over W: .txt · .pptx 등 — 머리줄 「대화와 연결됨 · 새 판으로 고쳐요」
  P->>W: 고쳐 달라는 메시지
  W->>S: 메시지(openDoc)
  S->>A: 안내 「같은 이름의 파일을 새 판으로 고쳐 두세요」
  A-->>S: 작업실의 같은 이름 파일(file_artifact)
  S-->>W: 같은 이름의 새 파일 카드
  W-->>P: 띠 「AI가 이 문서의 새 판을 만들었어요 · 이 판으로 바꾸기 · 닫기」
  P->>W: 이 판으로 바꾸기
  alt 저장 안 한 고침이 있다
    W-->>P: 「저장하고 바꾸기 · 내 고침 버리고 바꾸기 · 취소」
  end
  W-->>P: 편집기가 새 판을 연다
```

### 배포

배포 변화 없음. 새 서비스 · 파드 · 환경 변수가 없다. Lite 서버 · 웹과 office-host 이미지(편집기 페이지 번들)만 바뀐다. Lite 의 `backends/office-host` 서브모듈은 office-host 변경이 병합된 뒤 올린다.

## 여러 사용자 · 여러 대일 때

- **고른 부분 · 열린 문서 · 여는 번호:** 메시지에 실려 온다. Lite 서버는 들고 있지 않으므로, 메시지를 받는 Lite 파드가 어느 것이든 결과가 같다. 이전에는 턴이 고칠 문서를 그 파드의 라이브 연결 표(메모리)에서 먼저 찾았다. 이제 메시지의 열린 문서가 먼저다. 그래서 라이브 연결이 다른 파드에 붙어 있어도 같은 문서를 고친다.
- **「읽었을 때」 지문:** 사람의 브라우저(편집기 페이지)에 있다. 그 페이지가 닫히면 세션도 끝난다. 서버에는 남지 않는다.
- **office-host 세션:** 지금처럼 office-host 한 대의 메모리에 있다(편집기 페이지의 웹소켓이 붙은 곳). 세션은 사용자(토큰의 subject)별로 나뉘므로, 다른 사람의 편집기는 목록에 나오지 않는다. 두 사람이 같은 폴더 파일을 열어도 AI 의 고침은 요청한 사람의 편집기에만 들어간다. office-host 를 여러 대로 늘리려면 MCP 호출을 그 세션의 웹소켓이 붙은 대로 보내야 한다(세션 → 파드 임대). 이것은 이 변경 전부터 있던 한계이고, 이 변경으로 달라지지 않는다.
- **상한:** 새 자원을 쓰지 않는다. 마크다운 세션은 사람이 이미 연 편집기 페이지에서 돈다.

## Risks / Trade-offs

- [편집기의 연산 모듈 이름이 바뀐다] → 빌드가 실패해 바로 드러난다(빌드 단계의 이름 검사).
- [한 묶음이 떨어진 여러 곳을 고치면 되돌리기가 여러 단계] → 사람의 입력과는 섞이지 않는다. 묶음을 한 단계로 만들려면 편집기 쪽 변경이 필요하다.
- [검수의 전후 읽기도 「읽었을 때」 지문을 새로 남긴다] → 검수 읽기는 턴 앞뒤에만 있어 에이전트의 읽기와 고침 사이에 끼지 않는다. 두 턴이 한 문서에 겹치면 지문이 앞 턴의 것일 수 있다.
- [사람이 고른 「선택」 대상(target "selection")으로 고치면 사람이 지금 고른 곳이 바뀐다] → 안내가 번호로만 고치게 한다. 지문 검사는 번호로 가리킨 블록에만 걸린다.
- [같은 파일인지 이름으로 정한다] → 같은 대화에 같은 이름의 다른 문서가 있으면 띠가 잘못 뜰 수 있다. 띠는 바꾸기 전에 묻고, 「닫기」로 치울 수 있다.
- [편집기에서 저장한 판이 다음 턴의 작업실에 들어가지 않는다] → 문서를 닫은 뒤 같은 파일을 다시 고치면 에이전트는 작업실의 옛 사본에서 시작할 수 있다. deepagents 의 작업실 복원과 함께 다음 변경에서 다룬다.

## 결과

- 시험: office-host `host/page-live-markdown.test.mjs`(선택 · 지문 · 범위 값 9건), Lite `server/test/openDocLive.test.js`(OA-U-10~16), Playwright `e2e/tests/feature/open-doc-live-edit.spec.js`(F-OA-11~19, 카탈로그 §128).
- 지켜볼 것: 서버 기록의 `not attached (the open document — edited in its editor)`(같은 이름 사본이 막힌 턴), 에이전트 도구 결과의 「그 사이 사람이 문서를 고쳐서」(사람과 겹친 고침).
