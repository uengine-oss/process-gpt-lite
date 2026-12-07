# ADR: 열어 둔 문서에 반영 · 에이전트가 이음오피스로 직접 열기 — PDF는 서버(작업실)에서 고친 새 판, 그 자리 편집은 지원 형식에서

- 상태: 제안 · 2026-12-07
- 결정 기록: 위임한 판단 네 가지(아래 「결정」 2~5)와 12-08에 더한 두 가지(「2026-12-08」 절의 결정 8 · 9). 사람이 결정해야 할 사항은 「사람이 정할 것」에 적었다.
- 스펙: `openspec/specs/office-live-edit`에 ADDED 델타 네 가지 — 「에이전트가 대화의 파일을 이음오피스 편집기에 직접 연다」 · 「열린 PDF 에 반영해 달라고 하면 서버에서 고쳐 같은 이름의 새 판으로 둔다」 · 「대화의 파일과 첨부는 브라우저로 열지 않고, 계획은 열린 문서를 안다」 · 「같은 이름의 판이 여럿이면 사람이 열어 둔 판을 수정한다」(12-08)
- 설계 노트: 이 문서(별도 `docs/` 노트 없음)
- PR: uengine-oss/process-gpt-lite(브랜치 `feat/open-doc-apply-in-office`)
- 작업 보드: change `open-doc-apply-in-office`

## Context

2026-12-07 22:23 · 22:24에 휴대폰 Chrome에서 녹화한 영상 두 편이다. 대화방에서 받은 PDF(공문)를 고치려고 했다.

1. 「이음 오피스로 열어서 해」라고 여러 번 말했다. 에이전트는 「이음 오피스에 열린 문서가 없습니다. 수정할 PDF 파일 카드에서 「이음 오피스로 열기」를 선택해 여시면 됩니다」라고 답했다.
2. 사람이 직접 PDF를 열고(패널 머리줄 「대화와 연결됨 · 새 판으로 고쳐요」) 단가표 그림(image.png)을 붙여 반영하라고 했다. 에이전트는 문서를 고치지 않고 브라우저를 열었다(「브라우저 · 링…」 · 「페이지 읽…」 · 「이 작업은 공개 페이지를 읽기만 해요」).

같은 날 사람이 덧붙인 말이다(proposal 「요청」): 「원하는 액션은 이게 서버 사이드에서 그냥 알아서 PDF 수정이 벌어지거나 그게 여의치 않다면 그 이음 오피스를 순간 열어서 알아서 편집을 해줘도 되지. 이음 오피스 툴이 이미 있으니까.」 먼저 서버에서 고치고, 그 방법이 안 되면 이음오피스를 열어 그 도구로 고치기를 원한다. 사람에게 직접 열라고 해서는 안 된다.

### 원인(파일:줄 — origin/main `4aac5120` 기준)

| # | 어디 | 무엇이 원인인가 |
|---|---|---|
| R1 | `server/mcp/office.js:33-37`(빈 도구 `office_live_status`) · `:55`(열린 문서가 없으면 이 도구 하나만) | 설명이 「지금은 열린 문서가 없어요 — 고칠 문서가 있으면 채팅 카드에서 열어 달라고 하세요」였다. 대화의 파일을 편집기에 여는 도구도 없었다(`folder_open`은 공유 폴더 파일만 연다). 녹화 1의 답이 이 설명을 거의 그대로 옮긴 것이다. |
| R2 | `server/lib/craftLive.js:347-349`(열린 문서가 PDF · 파워포인트 등일 때의 안내) | 「작업실의 그 파일을 고치고」라고 했지만, 사람이 올린 PDF는 저장소에만 있고 작업실에는 없다(운영 환경의 에이전트는 다른 기계에서 실행된다). 파일에 접근하는 방법도, PDF를 고치는 방법도 안내하지 않았다. `office_apply_ops` · `office_convert`는 중계에서 걸러지고(`mcp/office.js:32` KEEP), PDF를 받지도 않는다. |
| R3 | `server/lib/agent.js:799`(`TP.begin` — 열린 문서 없이) · `:805`(열린 문서는 그 뒤에 읽음) · `server/lib/turnPlan.js:67-93`(`frontMessages` — 글 · 첨부 이름 · 이력 · 작업 카드만) · `:462`(「이 계획대로만 하세요」) | 앞단 계획에는 열린 PDF 정보가 없었다. 녹화 1의 계획은 「이음 오피스 PDF 편집 기능 확인 / 적합성 판단 및 답변 작성」이었다. 반면 최근 브라우저 작업 카드는 계획에 들어간다. 에이전트는 그 계획만 따르라는 지시를 받는다. |
| R4 | `server/lib/attachments.js:156-160`(`attachmentHint`) · `server/mcp/connectors/browser.js:39`(`browser_task` 설명) | 첨부한 그림은 운영 환경에서 「image.png — <저장소 주소>」라는 텍스트로만 전달됐다(작업실 경로 없음, 그림은 memento 색인 대상도 아님). deepagents 채팅은 메시지 끝의 `[InputData]` `images`를 모델이 보는 그림으로 바꾸지만(`core/chat/input_images.py`, 11-17), Lite는 그 블록을 보낸 적이 없다. 브라우저 작업 설명은 「직접 받을 수 없는 링크 뒤의 파일은 묻지 말고 browser_task 로」라고 했다. 그래서 에이전트는 그림을 보려고 브라우저를 열었다. |

모두 모델의 판단에 영향을 주는 경로(도구 설명 · 계획 · 안내 글)이며, 사람의 말을 해석하는 규칙은 없다. 따라서 도구 · 계획 맥락 · 안내 글을 고쳐 해결한다.

## 이음오피스 PDF를 프로그램으로 편집할 수 있는 범위

| 편집 종류 | 이음오피스 PDF 엔진(편집기 안 · `apps/pdf/src/main/save-pdf.ts`, pdf-lib + pdfium) | 에이전트가 부를 수 있는 이음오피스 도구(office-host MCP) | 이번 change에서 쓸 방법 |
|---|---|---|---|
| 글 바꾸기(자리 + 옛 글) | 있음(textEdits) | 없음 | **서버** — 작업실에서 PyMuPDF(redaction 뒤 `insert_htmlbox`), 같은 이름의 새 판 |
| 글 · 표 넣기(단가표 등) | 글 넣기 있음(textInserts) · 표 없음 | 없음 | **서버** — `insert_htmlbox`(표 + 테두리 css, 그 자리나 새 쪽) |
| 그림 넣기 · 옮기기 · 바꾸기 · 지우기 | 있음(imageEdits) | 없음 | **서버** — `insert_image`(넣기) · redaction(지우기) |
| 쪽 더하기 · 지우기 · 돌리기 · 순서 | 있음(blankPages · deletedPages · rotations · pageOrder) | 없음 | **서버** — `new_page` · `insert_pdf` · `delete_page` · `set_rotation` · `select` |
| 강조 · 메모 · 그리기 · 도장 | 있음(markups · drawings · stamps) | 없음 | **서버** — `add_highlight_annot` · `add_text_annot` 등 |
| 양식 칸 채우기 · 메타데이터 | 있음(forms · metadata) | 없음 | **서버** — PyMuPDF 위젯 · `set_metadata`(안내 글에는 없음, 에이전트 판단) |
| 읽기 | — | `office_read_document`(pdf 포함) | **이음오피스** — `office_open`의 `address`를 `file_url`로 |
| 다른 형식으로 바꾸기 | — | `office_convert`(pdf → docx · pptx · xlsx · md · epub, 중계가 거름) | 쓰지 않음 |
| 열린 PDF를 그 자리에서 고치기 | 편집기 안에서만 | 없음(PDF 실시간 세션 없음 — `host/live.mjs` LIVE_EDITORS는 워드 · 엑셀 · 한글 · 마크다운) | 없음 — 새 판 띠(「이 판으로 바꾸기」) |

워드 · 엑셀 · 한글 · 마크다운은 이음오피스의 그 자리 편집(`office_live_*`)이 「이음 오피스를 순간 열어서」에 해당한다. `office_open`이 편집기를 열고 세션을 기다린 뒤 `session_id`를 준다. PDF 엔진은 대부분의 편집 기능을 지원하지만 그 기능을 MCP로 제공하지 않는다. 그래서 지금은 서버에서만 PDF를 고칠 수 있다. 엔진을 MCP로 제공하는 작업은 office-host 저장소에서 해야 하므로 「사람이 정할 것」에 적었다.

PyMuPDF로 해 본 것(2026-12-07, PyMuPDF 1.26, 이 기계): 한글 공문 PDF에서 「1,000원」을 찾아 redaction으로 지우고 `insert_htmlbox`로 「1,200원」을 쓰면 한글 · 숫자가 깨지지 않았다. `insert_htmlbox`에 `<table>`과 `th,td{border:1px solid #000}`를 주면 테두리 있는 표가 한글로 그려졌고, 강조 주석 · 쪽 더하기도 됐다. `insert_text(fontname="korea")`는 한글은 되지만 숫자 · 영문 간격이 넓다. 그래서 안내 글에서는 `insert_htmlbox`를 권한다. deepagents 샌드박스 기본 이미지(`python:3.13-slim`)에는 PyMuPDF가 없다. 안내 내용은 「없으면 pip install pymupdf」다(샌드박스에서 외부로 연결할 수 있음 — 같은 망에서 `git clone`이 됨).

## Decisions

1. **대화의 파일을 여는 도구 `office_open`을 이음오피스 중계에 둔다(늘 목록에 있음).** 새 서버를 만들지 않고 기존 중계(`/mcp/ieumoffice-live-editor`)에 도구 하나를 더한다. 파일은 대화의 파일 카드에서 이름 · 카드 id로만 찾는다(`browserFiles.namedFiles` 재사용 — 브라우저 작업이 파일을 찾는 방식과 같다). 화면에는 이벤트 `office.open`을 보내고, 해당 대화의 메시지를 보낸 화면(`askedAt`)에서 카드를 누른 것처럼 연다(`openArtifact` 재사용). 결과에 `file_url` · `file_name`을 넣지 않아 카드가 따로 생기지 않는다. 빈 도구의 설명에서 「열어 달라고 하세요」를 지우고 `office_open`을 가리킨다.
2. **(위임 판단) PDF 고치기는 에이전트의 작업실(서버)에서 하고, 결과는 같은 이름의 새 판으로 둔다.** Lite 서버에는 PDF 편집 라이브러리가 없다(공유 `node_modules`에 설치하지 않음). office-host의 PDF 엔진은 MCP로 제공되지 않는다. 그래서 안내 글과 도구 결과에 작업실에서 PyMuPDF로 고치는 방법을 담는다. 결과가 대화에 카드로 오면 기존 새 판 띠가 뜬다. office-host PDF 연산을 MCP로 제공하는 작업은 후속 작업으로 제안한다.
3. **(위임 판단) 열린 편집기의 문서는 새 판으로 자동 교체하지 않는다 — 띠는 그대로 둔다.** 사람이 편집기에서 고치고 있었을 수 있다. 기존 요구사항(「바로 고칠 수 없으면 새 판으로 고치고 …」)에 따라 저장하지 않은 수정 사항이 있는지 먼저 묻는다. 따라서 새 판으로 바꾸는 일은 사람이 띠에서 한다.
4. **(위임 판단) 방에 이음오피스 형식의 파일 카드나 첨부가 있으면 턴 처음부터 이음오피스 도구를 활성화한다.** deepagents는 턴을 시작할 때 MCP 도구 목록을 읽는다. 그래서 턴 중간에 `office_open`으로 연 워드 문서를 그 턴에 고치려면 `office_live_*`가 처음부터 있어야 한다. 판단에는 구조 정보만 쓴다(카드 이름의 확장자). 도구 수 한도(110)를 고려해 방에 문서가 없는 턴에는 활성화하지 않는다. 활성 상태는 지금처럼 30분 동안 유지한다(`activateOffice`).
5. **(위임 판단) 첨부한 그림은 모델이 직접 볼 수 있는 그림으로 보낸다(`[InputData]` `images`).** 작업실 경로가 없을 때(운영)만 보낸다. 형식은 png · jpeg · gif · webp로 제한하고, 여섯 장까지 보낸다. 블록은 메시지 맨 끝에 둔다(deepagents의 정규식이 다음 「[」 줄이나 끝까지 읽음). 그림을 받지 못하면 deepagents가 그 사실을 모델에게 알린다.
6. **앞단 계획에 열린 문서 정보를 전달한다.** `TP.begin`이 열린 문서 정보(이름 · 형식 · 그 자리에서 고칠 수 있는지)를 받는다. 시스템 안내 글에 「그 문서의 일로 계획하라 — 편집기 기능 확인도, 브라우저도 아니다」 · 「대화의 파일에 브라우저 · 웹 단계를 두지 마라」를 넣는다. 코드로 정한 규칙이 아니라 모델이 판단할 때 참고하는 정보다.
7. **브라우저 작업 설명에 「이 대화의 파일을 읽거나 고치는 데 쓰지 말라」 한 문장을 넣는다.** 기존 「링크 뒤의 파일은 browser_task로」는 메일 본문 링크 같은 바깥 파일에 대한 것이므로 그대로 둔다. 대화의 파일은 사이트에 올릴 때만 `files`로 준다.

## 그림

```mermaid
classDiagram
  class OfficeRelay {
    <<server/mcp/office.js>>
    +idleTool office_live_status
    +openTool office_open
    +buildServer(user, jwt, conv, deps)
    +mountOffice(app, deps)
    -liveDocuments(jwt)
  }
  class OfficeOpen {
    <<server/lib/officeOpen.js>>
    +findRoomFile(user, conv, file)
    +openRoomFile(user, conv, file)
    +roomHasOfficeDoc(threadId, files)
    +inPlace(name)
  }
  class CraftLive {
    <<server/lib/craftLive.js>>
    +liveHint(open)
    +newVersionWay(file, editor)
    +liveFor(userId, app)
  }
  class BrowserFiles {
    <<server/lib/browserFiles.js>>
    +namedFiles(user, threadId, names)
  }
  class AgentBrowser {
    <<server/lib/agentBrowser.js>>
    +resolveCaller(userId, conv)
  }
  class FileCards {
    <<server/lib/fileCards.js>>
    +openFileCard(user, msgId)
  }
  class TurnPlan {
    <<server/lib/turnPlan.js>>
    +openOf(open, inPlace)
    +begin(turn, text, files, open)
    +frontMessages(text, files, open)
  }
  class Attachments {
    <<server/lib/attachments.js>>
    +inputImages(files)
  }
  class Agent {
    <<server/lib/agent.js>>
    +handleTurn()
    +delegate()
  }
  class AppStore {
    <<src/stores/app.js>>
    +onEvent(office.open)
    +openAsked(d)
  }
  OfficeRelay --> OfficeOpen : office_open
  OfficeOpen --> AgentBrowser : 어느 대화
  OfficeOpen --> BrowserFiles : 이름 · 카드 id
  OfficeOpen --> FileCards : 주소
  OfficeOpen --> CraftLive : 열렸나 · 새 판 방법
  Agent --> TurnPlan : 열린 문서
  Agent --> OfficeOpen : 방에 문서 → 도구 펴기
  Agent --> CraftLive : liveHint
  Agent --> Attachments : 그림
  OfficeOpen ..> AppStore : bus office.open
```

```mermaid
sequenceDiagram
  autonumber
  participant P as 사람(휴대폰 화면)
  participant L as Lite 서버
  participant F as 앞단 계획(빠른 모델)
  participant D as deepagents(에이전트)
  participant R as 이음오피스 중계(/mcp/ieumoffice-live-editor)
  participant H as office-host
  P->>L: 「이음 오피스로 열어서 단가를 고쳐 줘」(+ 그림, 열린 PDF)
  L->>F: 글 · 첨부 이름 · 열린 문서(공문.pdf, PDF, 새 판)
  F-->>L: 계획(문서 읽기 → 반영 → 새 판)
  L->>L: 방에 문서 카드 → activateOffice
  L->>D: 메시지(PDF 안내 · 브라우저 금지 · [InputData] images)
  D->>R: tools/list (office_open · office_live_* · office_read_document)
  D->>R: office_open {file: 공문.pdf} (X-Conversation-Id)
  R->>L: resolveCaller · namedFiles · openFileCard
  L-->>P: bus office.open {threadId, msgId}
  P->>P: 보낸 화면이면 카드처럼 열기(편집기 패널)
  alt 워드 · 엑셀 · 한글 · 마크다운
    R->>H: office_live_documents (세션 기다림)
    H-->>R: session_id
    R-->>D: {edit: live, session_id}
    D->>H: office_live_read · office_live_apply_ops (그 화면에서)
  else PDF · 파워포인트 · HTML · 마인드맵
    R-->>D: {edit: new_version, address, next}
    D->>D: address 에서 작업실로 받기 → PyMuPDF 로 고치기 → 같은 이름으로 저장
    D-->>L: file_artifact 공문.pdf
    L-->>P: 새 판 카드 → 띠 「이 판으로 바꾸기」
  end
```

## 배포

- 배포 변경 사항 없음: 운영 SQL · 새 환경 변수 · k8s 값 · 새 경로가 없다. 바뀌는 것은 Lite 서버 · 화면 코드뿐이다(이미지 갱신).
- deepagents는 `[InputData]` `images`를 읽는 버전(`0e2dfc7`, 2026-11-17 이후)이어야 그림이 모델에 전달된다. 운영 이미지 `ebafe09`가 그 이후 버전인지는 배포 전에 확인한다. 그 이전 버전이면 블록이 텍스트로 남는다. 다만 큰 값은 작업실 파일로 옮겨지므로 문제가 되지 않는다.
- PDF를 고치려면 샌드박스에서 `pip install pymupdf`가 가능해야 한다(외부 연결 필요). 설치가 막힌 환경에서는 에이전트가 고치지 못했다고 알린다.

## 위험 · 남은 일

- 사람의 화면이 그 대화를 보고 있지 않으면(다른 방 · 화면 꺼짐) 편집기는 열리지 않는다. 도구 결과에 이 사실을 알리고, PDF는 계속 서버에서 새 판으로 고친다.
- 비공개 카드(메일 첨부)의 주소는 유효 시간이 짧은 서명 주소다. 그 주소는 에이전트의 대화 기록에 남지만 서명 유효 시간이 지나면 열리지 않는다(`fileCards.openFileCard` — 화면이 여는 것과 같음).
- 한 사람이 여러 대화에서 동시에 일하면 `activateOffice`가 그 사람의 모든 대화에 30분 동안 적용된다(기존 동작과 같음).
- 실제 휴대폰의 동작(편집기 패널이 시트로 열림 · 띠)은 녹화로 다시 확인한다.

## 사람이 정할 것

- office-host PDF 엔진의 편집(글 바꾸기 · 글 · 그림 · 쪽 · 주석)을 MCP 도구로 제공할지 정해야 한다. 제공하면 PDF도 「이음오피스를 순간 열어」 그 자리에서 고칠 수 있다. office-host 저장소에서 할 작업이다.
- 열린 편집기의 문서를 새 판으로 자동 교체할지 정해야 한다(지금은 띠에서 사람이 바꾼다).

## 2026-12-07

- 조사: 원인 R1~R4, 이음오피스 PDF의 프로그램 편집 범위(엔진 · MCP), PyMuPDF 시험.
- 구현: `office_open`(`lib/officeOpen.js` · `mcp/office.js`), 빈 도구 설명, 화면 이벤트 `office.open`(`src/api.js` · `src/stores/app.js openAsked`), PDF 안내(`craftLive.newVersionWay`), 계획에 전달할 열린 문서 정보(`turnPlan.openOf` · `frontMessages`), 방에 문서가 있으면 도구 활성화, 그림 입력(`attachments.inputImages`), 브라우저 작업 설명.
- 시험: 단위 OAP-U-01~08 · HTTP OAP-H-01(`server/test/officeOpen.test.js`), 화면 F-OAP-01 · 02(`e2e/tests/feature/open-doc-apply-in-office.spec.js` — 이 기계에서는 Docker · DB가 멈춰 있어 실행하지 못함), F-ED-01 기대값(빈 목록에 `office_open`).

## 2026-12-08 — 같은 문서에 두 번째 반영 · 휴대폰의 띠와 말풍선

이 change의 데모를 녹화하면서 발견한 결함 두 가지를 같은 PR에서 고쳤다. 영상은 수정 전에 찍었다(데모는 첫 반영과 그림 반영 장면이므로 그대로 유효하다).

1. 같은 문서에 두 번째로 반영하면 사용자의 PDF와 첫 새 판의 이름이 같아 `office_open`이 「여럿 있어요 … card id 로」라며 거절했다. 해당 턴의 메시지에는 card id 목록이 없어 에이전트가 다시 호출할 수 없었다. 사용자 녹화(「이대로 반영해 줘」를 반복)에서도 그대로 나타나는 결함이다.
2. 휴대폰 390에서 새 판 띠가 답 미리 보기 말풍선과 살짝 겹쳤다(`oap01-2-phone-new-version-band.png`, 수정 전).

### 바뀐 결정

8. **(위임 판단) 같은 이름의 파일이 여럿이면 사용자가 지금 열어 둔 판을 기본 대상으로 삼는다.** `delegate`는 화면이 메시지와 함께 보내는 열린 문서의 카드(`openDoc.msgId`)를 턴에 저장한다(`turn.openDoc`). `findRoomFile`은 이름만으로 파일을 구분하기 어려울 때 그 카드로 다시 찾고, 이름이 같으면 그 판을 연다(최근 다섯 개에 포함되지 않은 판도 찾는다). 「이대로 반영해 줘」의 「이대로」는 화면에 보이는 판을 가리킨다. 따라서 말의 뜻을 해석하지 않고 구조 정보(카드 id)만으로 고른다. 결과(`card` · `version`)와 `next`에 어느 판을 열었는지 적는다.
   - 그래도 구분하기 어려우면(열린 문서 없음 · 다른 이름) 거절한다. 다만 판마다 card id · 원본/새 판 N · 만든 시각(서울 시각) · 출처를 적어, 해당 턴에 [이 방의 최근 결과물]이 없어도 에이전트가 바로 다시 호출할 수 있게 한다. 번호는 같은 이름의 전체 카드 수(`namedFiles`의 `cards`)를 기준으로 매긴다.
   - 열린 PDF의 안내(`newVersionWay`)에도 열린 판의 card id를 제공한다. 작업실에 있는 같은 이름의 파일은 다른 판일 수 있기 때문이다. 데모 대역은 이 사본을 사용해 결함을 피했지만, 실제 에이전트는 다른 판을 고칠 수 있다.
9. **(위임 판단) 새 판의 이름은 바꾸지 않는다(`… (새 판 2).pdf`로 하지 않는다).** 이름 변경도 대안으로 검토했다. 이름을 바꾸면 구분하기는 쉬워지지만, 열린 편집기의 띠(`src/openDocVersion.js` `newVersionOf`)가 같은 이름으로 새 판을 알아보므로 「이 판으로 바꾸기」가 사라진다. 사용자의 파일 목록에서도 같은 문서가 다른 문서처럼 늘어난다. 기존 요구사항(같은 이름의 새 판, 다른 이름의 사본은 만들지 않음)과도 어긋난다. 판은 카드 id와 만든 시각으로 구분한다.
10. **휴대폰(760px 이하)에서는 새 판 띠를 입력 단추 왼쪽 공간에 두고, 답 말풍선을 띠 높이만큼 올린다.** `OfficeSheet`가 띠의 높이를 재어 `CraftLiveOverlay`의 `lift`로 넘긴다(말풍선과 작업 표시는 `bottom: max(기본값, lift)`). 띠는 `left: 12px` · `right: 88px` 사이의 가운데에 배치해 한 줄로 보이게 하고, 긴 글(영문)은 낱말 사이에서 줄을 바꾼다. PC는 그대로다.

### 그림 — 두 번째 반영

```mermaid
sequenceDiagram
  participant P as 화면(휴대폰)
  participant L as Lite 서버
  participant A as 에이전트
  P->>L: 「이대로 반영해 줘」 + openDoc(file, msgId = 새 판 1)
  L->>L: delegate — turn.openDoc = (file, msgId)
  L->>A: 메시지 + 안내 「사람이 지금 열어 둔 판은 card:새 판 1」
  A->>L: office_open(file = 공문.pdf)
  L->>L: namedFiles — 같은 이름 둘(원본 · 새 판 1)
  alt 열린 판의 카드가 같은 이름
    L-->>A: address · card · version 새 판 1 · next 「같은 이름의 판이 2개라 …」
  else 열린 문서 없음 · 다른 이름
    L-->>A: 거절 — 판마다 card id · 원본/새 판 N · 만든 때 · 출처
    A->>L: office_open(file = card:…)
  end
  A->>A: 주소에서 내려받아 고침 → 같은 이름으로 저장
  L-->>P: 새 판 2 카드 → 띠(말풍선은 띠 위)
```

### 시험

- 단위: OAP-U-09(열어 둔 판 선택 · 일곱 판) · OAP-U-10(판 목록을 포함한 거절 · 번호), 기대값을 바꾼 BQ-F-06 · agentBrowser(`card` · `at` · `cards`).
- 화면: F-OAP-03(휴대폰 390, 밝은 테마 · 밤 테마 한 장씩). 수정 전 코드로 실행하면 F-OAP-03이 두 곳에서 실패한다(거절 문구가 그대로 표시됨 · 띠와 말풍선이 겹침). 시험이 결함을 잡아내는 것을 확인했다.
