# ADR: 브라우저 작업은 이번 턴의 산출물을 같은 후보 · 같은 승인 경로로 고르고, 파일 고르기는 따로 취소한다

- 상태: 채택 · 2026-12-25 (구현 뒤 역으로 씀 — 곧바로 구현하는 change)
- 결정 기록: 없음 — 작업 보드의 위임 판단(PO 요청 「내용보고 구현」, 2026-12-22, 고치는 change `lite/generated-report-handoff`)
- 스펙: `openspec/specs/browser-handoff` 「이 대화의 파일을 사이트에 올린다」 · 「기다리는 작업은 한 곳에서 답한다」 · 「문서에 적힌 웹 주소를 서버에서 읽는다」(바꿈), 「파일 선택을 취소할 수 있다」(새로) · `openspec/specs/mobile-push` 「알림 버튼으로 바로 답한다」(까닭 문장만)
- 설계 노트: 없음(이 문서가 설계 기록)
- PR: uengine-oss/process-gpt-lite — 가지 `feat/browser-current-output-picker`
- 작업 보드: change `lite/browser-current-output-picker`

## Context

- 대화의 파일 카드는 에이전트의 답이 끝난 뒤에 게시된다. 에이전트가 이름으로 파일을 줄 때는 진행 중인 턴이 쓴 파일(`turn.made`)도 찾았지만, 작업이 시작할 때의 판정과 `pick_file` 은 게시된 카드만 봤다. 2026-12-22 녹화(00:12~01:38, 02:20~03:30)에서 방금 만든 보고서는 열 수 있어도 업로드 선택 목록에 없었다. 합성 데이터로 같은 현상을 재현했다.
- 파일 선택에는 취소가 없었고, 짧은 화면에서는 목록 아래의 단추에 닿기 어려웠다. 12-23 첫 녹화에서는, 작업이 기다리는 동안 실제 채팅은 질문을 작업 카드가 그 자리에서 받는다는 점이 드러났다(12-03 「한 곳에서 답하기」). 그 자리 답에는 보기와 「확인」뿐이어서 채팅 카드에 넣은 취소가 실제 흐름에 보이지 않았다.
- 12-25 독립 검증이 두 결함을 찾았다.
  - 이어 하기: 작업 카드에는 파일의 자리만 남고 에이전트 스트림의 사본 주소는 남지 않는다(`keptFiles`). 그래서 작업 공간이 다른 기계에 있는 운영에서는 이어 간 작업이 이번 파일을 올릴 수 없었다. 턴이 끝나 카드가 게시된 뒤에도 그 카드를 다시 고를 수 없었다.
  - 폴더 승인: 폴더 묶음 승인은 카드 · 폴더 파일만 받았다. 그래서 드라이브 폴더 화면에서 이번 산출물을 고르면 폴더 결정 대신 더 넓은 허가가 생겼다.
- 같은 문제를 다루는 이웃 change `lite/generated-report-handoff`(가지 `feat/generated-report-handoff`, 아직 병합 전 — change 폴더도 그 가지에 있다)는 기존 보고서 카드를 대화방 저장본으로 여는 일을 맡는다. 두 change 가 같은 복사 함수(`server/lib/browser.js` 의 작업 공간 밖 사본 읽기)를 고친다. 합친 결과는 「결과」에 적는다.

## Goals / Non-Goals

**Goals:**
- 사람이 지켜보는 턴에서 에이전트가 시작한 작업이 그 턴의 새 산출물을 기존 후보와 같은 방법(판정 모델 · 「파일 고르기」)으로 고른다.
- 새 파일의 사본을 얻을 수 없을 때 같은 자리의 지난 저장본을 대신 올리지 않는다.
- 같은 이름의 새 판과 지난 판을 자동으로 확정하지 않고, 사람이 구별해 고른다.
- 파일 고르기를 채팅 카드 · 작업 카드 · 크게 보기 · 휴대폰 어디서나 취소할 수 있고, 취소로는 첨부나 전송 허가가 생기지 않는다.
- 이어 가는 작업도 이번 산출물을 받고, 폴더 화면에서 고른 이번 산출물도 폴더 승인을 거친다.

**Non-Goals:**
- 기존 보고서 카드 열기(`lite/generated-report-handoff`)를 다시 고치지 않는다.
- 실제 계정 로그인, 외부 서비스 업로드, 승인 범위 자체(누가 · 어디에 · 무엇을 묻는가)는 바꾸지 않는다.
- 사이트별 예외나 프롬프트 변경은 넣지 않는다. 이번 산출물을 쓰라는 문구를 스킬에 더하지 않는다.
- 「주소를 읽을 문서 고르기」의 후보 범위는 넓히지 않는다(결정 8).

## Decisions

### 1. 이번 턴의 산출물은 작업이 시작할 때 받아 두고, 게시된 카드와 같은 후보 목록으로 고른다

작업이 시작할 때 서버가 그 턴의 산출물 목록을 받아 작업에 둔다. 이 목록은 사람이 직접 보낸 턴, 멈추지 않은 턴, 새로 시작하는 작업일 때만 만든다. 업로드 자리 · 모아 두기만 한 파일 · 작업 공간 밖 경로는 빼고, 비공개로 넘겨받은 자료를 다룬 턴이면 통째로 뺀다. 시작할 때의 판정과 `pick_file` 은 같은 후보 함수를 쓴다. 이번 산출물을 앞에 두고 30개 상한을 지키며, 같은 작업 공간 자리의 예전 카드는 이번 산출물 하나로 합친다. 판정이 예전 파일만 그럴듯하다고 해도 이번 산출물은 카드 앞쪽에 두 개까지 남는다. 검토 대상은 `server/lib/browserFiles.js`(후보) · `server/lib/agentBrowser.js`(시작할 때 받기)다.

**선택하지 않은 안:** 스킬 · 프롬프트에 「방금 만든 파일을 써라」를 더하기 — 녹화 03:40 의 요청(사례 맞춤보다 공통 로직)과 어긋나고, 모델이 볼 수 없는 파일은 문구로 생기지 않는다. 턴 중간에 카드를 미리 게시하기 — 비공개 사본 · 스크립트를 거르는 검사가 턴 끝에 있어, 거르기 전의 파일이 카드(공개 사본)가 될 수 있다.

### 2. 이름이 같은 후보 가운데 이번 산출물이 있으면 자동 확정하지 않고, 표시 문구만 구별한다

판정이 가장 그럴듯하다고 한 후보와 이름이 같은 후보가 있고 그 가운데 하나가 이번 산출물이면, 판정 확률과 상관없이 묻는다. 카드의 보기는 「번호 · 출처 · 이름」으로 다르게 보이고, 올릴 때의 파일 이름은 그대로다. 판정 모델에도 출처가 「이번 작업」으로 간다.

**선택하지 않은 안:** 이름이 같으면 새 것을 고르기 — 이름 대조로 뜻을 정하는 일이고(판단 규칙: 뜻은 모델이), 사람이 일부러 지난 판을 원할 때 틀린 판을 올린다.

### 3. 새 파일의 사본은 작업 공간이나 그 턴의 스트림 사본에서만 얻는다

이번 산출물은 이 서버가 볼 수 있는 작업 공간의 파일, 아니면 그 턴의 에이전트 스트림이 알려 준 이 회사 저장소 주소에서만 복사한다. 둘 다 없으면 「턴이 끝나 저장되기 전」이라는 사유로 실패하고, 대화방 저장소의 같은 자리 저장본은 읽지 않는다.

**선택하지 않은 안:** 대화방 저장소의 같은 자리 저장본으로 대신하기 — 그 자리는 이전 턴의 바이트일 수 있다(녹화의 「지난 판이 올라가는」 위험).

### 4. 파일 고르기의 취소는 보기가 아닌 따로 된 답(`{ cancel: true }`)이다

서버는 카드 주인, 그 작업이 지금 기다리는 카드 번호, `pending` 상태를 확인한 뒤에만 카드를 닫는다(`dismissed` · `cancelled`). 작업에는 「다른 파일을 고르거나 다시 시도하지 말라」는 답이 간다. 늦게 온 취소는 다음 질문을 닫지 않는다(대기 함수를 갱신 전에 잡고, 갱신 뒤 같은 대기인지 다시 본다). 취소는 파일 선택만 끝낸다. 일반 승인이나 작업 전체의 취소에는 쓰지 않는다. 검토 대상은 `server/lib/fileChoice.js` · `server/index.js` 의 `POST /api/choices/:msgId` 다.

**선택하지 않은 안:** 보기 목록에 「취소」를 더하기 — 파일 이름이 「취소」인 파일과 구별할 수 없고, 승인 카드의 거절(`refusal`)과 섞인다.

### 5. 작업 카드가 그 자리에서 받는 답에도 같은 취소와 목록을 둔다

두 카드(채팅 카드 · 작업 카드)는 같은 함수로 답 본문을 만든다. 작업 카드의 파일 질문에도 「파일 목록 N」, 따로 스크롤되는 목록, 「확인」 옆의 「취소」를 둔다. 크게 보기는 창보다 길면 스크롤하고 닫기 단추를 고정한다. 휴대폰 홈의 「답하러 가기」는 기기 알림을 눌렀을 때처럼 홈을 닫고 작업 카드로 간다. 검토 대상은 `src/inlineAnswer.js` · `src/components/TaskCard.vue` 다.

**선택하지 않은 안:** 작업 카드 안에 채팅 카드를 그대로 끼우기 — 질문이 두 번 보이고, 작업 카드의 승인 · 선택 답과 모양이 어긋난다.

### 6. 이어 가는 작업은 카드에 남은 이번 파일을 그 턴이 게시한 카드로 바꿔 받는다

작업 카드(DB)에는 파일의 자리만 남는다. 이어 가는 작업(「다시 하기」 · 이어서 하기)은 그 파일을 이 사람의 방에서 찾는다. 이전 작업 카드보다 나중에 같은 자리로 게시된 에이전트의 카드를 찾아, 그 카드가 하나뿐일 때만 그 카드로 바꾼다. 그러면 다른 카드 파일처럼 그 카드의 사본(게시된 사본, 아니면 대화방 저장본)을 읽는다. 카드가 없거나 둘 이상이면(나중 턴이 같은 자리에 다시 게시) 바꾸지 않는다. 그렇게 남은 이번 파일은 어느 사이트에도 올리지 않는다. 이 서버가 작업 공간을 볼 수 있어 그 자리에 파일이 있어도 같다. 업로드 허가는 이번 파일을 「이 실행이 그 턴에서 받은 파일」일 때만 내준다. 같은 까닭으로 남은 이번 파일은 폴더 묶음의 함께 올릴 파일과 「주소를 읽을 문서」 후보에서도 빠지고, 문서 고르기도 그 자리의 다른 카드를 대신 읽지 않는다. 사람은 작업을 새로 시켜 지금 대화의 카드로 할 수 있다. 같은 자리의 예전 카드도 후보에 끼지 않는다. 검토 대상은 `server/lib/browserFiles.js` 의 이어 받기 · `server/lib/browser.js` 의 이어 하기 시작부다.

**선택하지 않은 안:** 카드로 바꾸지 못한 이번 파일을, 작업 공간이 보이는 서버에서는 그 자리에서 읽기 — 그 바이트는 나중 턴의 것이거나 그 턴이 카드로 내지 않은(비공개 검사로 빠진) 파일일 수 있다(12-25 재검증). 작업 카드에 스트림 서명 주소를 남기기 — 카드 내용은 화면으로 가고, 서명 주소는 만료되며, 카드에 남는 것은 「자리만」이라는 기존 규칙을 깬다. 같은 자리의 가장 새 카드로 바꾸기 — 이전 턴이나 나중 턴의 판일 수 있다. 대화방 저장본을 곧바로 읽기 — 어느 턴의 바이트인지 알 수 없다.

### 7. 폴더 화면에서 고른 이번 산출물도 폴더 승인을 거친다

폴더 묶음 승인의 대상에 이번 산출물을 넣는다. 이번 산출물은 에이전트 스트림 사본을 가질 수 있는 유일한 파일이고, 그 사본은 결정 3 의 검사를 그대로 받는다. 전송 직전의 「아직 접근할 수 있는가」 확인은, 카드 대신 「이 실행이 그 턴에서 받은 파일인가」로 한다. 이어 가는 작업에 카드 없이 남은 이번 파일은 여기서 거절된다. 그래서 폴더 화면의 「파일 고르기」는 사이트 전체 허가를 만들지 않고, 폴더 주소와 파일 이름을 보여 주는 같은 폴더 승인을 거친다. 검토 대상은 `server/lib/browserUploadBatch.js` 다.

**선택하지 않은 안:** 폴더 화면에서 이번 산출물을 아예 거절하기 — 사람이 그 폴더에 새 보고서를 올리라고 한 일이 막힌다. 고른 순간의 사이트 허가를 그대로 두기 — 폴더 승인이 정한 범위(그 폴더 · 그 파일)를 넘는다.

### 8. 「주소를 읽을 문서 고르기」에는 게시 전 산출물을 따로 넣지 않는다(위임 판단)

문서 링크를 읽는 길은 작업의 파일과 게시된 파일을 본다. 이번 산출물은 작업의 파일이 되었을 때만 함께 읽는다. 에이전트가 이름으로 준 파일, 파일 고르기로 고른 파일이 그렇다. 이 대화의 파일 범위(채팅 · 산출물 카드 · 연결 폴더 · 공유)는 바뀌지 않는다. 문서 고르기 카드의 「취소」는 파일 고르기와 같은 답(다시 고르지 말라)을 작업에 주고, 채팅으로 다른 말을 했을 때의 「사람이 문서를 고르지 않았다」와 구별된다.

**선택하지 않은 안:** 문서 고르기 후보에도 이번 산출물을 더하기 — 보고서의 링크를 각각 소스로 넣는 길은 `lite/generated-report-handoff` 가 기존 절차로 맡는다. 두 change 가 같은 판단을 따로 바꾸지 않는다.

## 그림

### 구조

```mermaid
classDiagram
  class agentBrowser["lib/agentBrowser.js"] {
    <<module>>
    +startTask(user, goal) currentOutputs
  }
  class browserFiles["lib/browserFiles.js"] {
    <<module>>
    +currentOutputs(turn) candidates
    +pickCandidates(posted, outputs, held) candidates
    +offerFiles(list, r) offer
    +filePick(probabilities, list) pick
    +pickedTaskFile(c) taskFile
    +settledOutputs(user, threadId, files, since) files
    +fileCandidates(user, threadId) candidates
  }
  class browser["lib/browser.js"] {
    <<module>>
    +runBrowserTaskNow(args) result
    +pickFile(s, task, want) answer
    +uploadAllowed(s, task, f) yes
    +localCopy(f, userId) file
    +keptFiles(files) placesOnly
    +fileChoiceWait(userId, taskId, cardId) respond
  }
  class batch["lib/browserUploadBatch.js"] {
    <<module>>
    +eligible(f) bool
    +accessible(task, f) bool
    +folderUpload(s, task, f) scope
  }
  class fileChoice["lib/fileChoice.js"] {
    <<module>>
    +fileReply(content, body) reply
    +fileWait(task, cardId) resolve
    FILE_CANCELLED
  }
  class choices["POST /api/choices/:msgId"] {
    <<service>>
  }
  class Task["task (server memory)"] {
    files
    currentOutputs
    liveFiles
    uploadOk
  }
  class Messages["pro_messages"] {
    <<table>>
    kind task: content.files
    kind file: content.path
    kind choice: content.files, state
  }
  class inline["src/inlineAnswer.js"] {
    <<module>>
    +choiceBody(content, value, cancel) body
  }
  agentBrowser --> browserFiles : currentOutputs
  browser --> browserFiles : pickCandidates · settledOutputs
  browser --> batch : folderUpload · accessible
  browser --> Task : holds
  browser --> Messages : task card keeps keptFiles
  browserFiles --> Messages : file cards
  choices --> fileChoice : fileReply
  choices --> browser : fileChoiceWait
  inline --> choices : cancel or value
```

### 흐름 — 고르기와 취소

```mermaid
sequenceDiagram
  participant P as 사람(작업 카드)
  participant API as POST /api/choices
  participant T as 작업(browser.js)
  participant J as 판정 모델
  T->>T: pickCandidates(게시된 카드, 이번 산출물, 작업의 파일)
  T->>J: 어느 파일인가(출처 「이번 작업」)
  alt 확실한 하나, 같은 이름 없음
    J-->>T: pick
    T->>T: 작업의 파일로
  else 확실하지 않음 또는 이번 산출물과 같은 이름
    T->>P: 파일 고르기(번호 · 출처, 「확인」 · 「취소」)
    alt 고름
      P->>API: value
      API->>T: 고른 파일
    else 취소
      P->>API: cancel true
      API->>API: 주인 · 기다리는 카드 · pending 확인
      API->>T: FILE_CANCELLED(다시 고르지 않음)
    else 늦은 답 · 이미 닫힘
      API-->>P: 409
    end
  end
```

### 흐름 — 이어 하기와 폴더 화면

```mermaid
sequenceDiagram
  participant P as 사람
  participant T as 이어 간 작업(browser.js)
  participant DB as pro_messages
  participant W as 사본(작업 공간 · 대화방 저장소)
  P->>T: 다시 하기(이전 작업 카드)
  T->>DB: 이전 카드의 files(자리만, turn 파일)
  T->>DB: 같은 자리, 이전 카드 뒤의 에이전트 카드
  alt 카드 하나
    T->>T: 그 카드로 바꿈
    T->>W: 그 카드의 사본
    W-->>T: 바이트 → 페이지에 올림
  else 없음 · 둘 이상
    T->>T: 그대로 둠(예전 카드로 바꾸지 않음)
    T-->>P: 사유(그 턴의 파일 카드 없음), 올리지 않음
  end
  Note over T: 폴더 화면에서 고른 이번 산출물
  T->>T: folderUpload(폴더 주소 · 파일 이름)
  alt 사람이 그 폴더에 올리라고 했음
    T->>T: 그 폴더 · 그 파일만 허가
  else 그 밖
    T->>P: 폴더 승인 카드(승인 · 취소)
  end
```

### 배포

배포 변화 없음. 새 서비스 · 작업자 · 외부 의존 · 환경 설정이 없고, 같은 Lite 서버와 같은 테이블(`pro_messages`)을 쓴다.

## 여러 사용자 · 여러 대일 때

- **상태를 두는 곳**: 이번 산출물 목록과 「이 실행이 그 턴에서 받은 파일」은 작업을 돌리는 서버의 메모리(작업)에만 있다. 작업 카드(DB)에는 파일의 자리만 남는다. 브라우저 작업은 이미 한 서버가 카드를 쥐고(held · 임대, `lib/browserLease.js`) 돌리므로, 한 작업의 메모리를 두 서버가 나누어 갖지 않는다.
- **서버가 바뀔 때**: 재시작이나 다른 서버의 「다시 하기」로 작업이 옮겨 가면 메모리 목록은 사라진다. 이어 가는 작업은 DB 에서 그 턴의 카드를 다시 찾는다(결정 6). 스트림 서명 주소는 서버를 건너가지 않는다. 그 카드가 아직 없으면 올리지 않는다.
- **답을 받는 곳**: 카드의 답(고르기 · 취소)은 그 작업이 기다리는 서버에서만 받는다. 다른 서버로 간 답은 카드를 닫고 「다시 하기」를 안내한다(기존 규칙, 이 change 는 바꾸지 않음). 카드 상태는 DB 의 조건부 갱신(`pending` 일 때만)으로 바꾸어, 두 기기에서 동시에 눌러도 한 번만 처리한다.
- **상한**: 후보 30개, 카드 보기 6개, 이어 받기 조회 100행이 한 번의 비용을 제한한다. 사람 · 회사별 작업 수와 줄은 기존 브라우저 작업 상한을 따른다(새 자원 없음).
- **늘릴 때**: Lite 서버를 늘리면 사람의 요청을 작업을 쥔 서버로 넘기는 길이 필요하다. 이는 이 change 와 상관없이 기존 브라우저 작업 전체의 과제이고, 이 change 가 서버 메모리에 새로 두는 것(이번 산출물 목록)은 그 작업이 살아 있는 동안만 쓴다.

## Risks / Trade-offs

- [이어 받은 카드의 사본이 대화방 저장본이면, 그 자리를 나중 턴이 덮어썼을 수 있다] → 같은 자리에 카드가 둘 이상이면 바꾸지 않는다. 카드 하나일 때도 저장본은 다른 카드 파일과 같은 규칙으로 읽는다(기존 규칙과 같은 위험, 이 change 가 넓히지 않음).
- [원래 턴이 그 자리의 카드를 내지 않았고(비공개 검사 · 스크립트로 빠짐) 나중 턴이 같은 자리에 카드 하나를 게시했으면, 이어 간 작업이 나중 턴의 카드를 받는다] → 카드에는 어느 턴의 것인지 표시가 없어 지금은 「작업 카드 뒤 그 자리의 카드 하나」로만 가린다. 그 카드도 이 사람의 방에서 기존 검사를 거쳐 게시된 그 자리의 파일이라 권한 밖 파일은 아니다. 카드에 턴 표시를 두는 일은 카드 게시(`lib/agent.js`)를 바꾸는 별도 일로 남긴다. 이어 가기를 여러 번 거치면 기준 시각이 바로 앞 작업 카드의 시각이라, 그 사이 나중 턴이 게시한 카드 하나를 받을 수도 있다(같은 별도 일에서 처음 받은 작업의 시각을 함께 남기면 닫힌다).
- [비공개 자료를 다룬 턴의 산출물은 게시 전에 고를 수 없다] → 턴이 끝나 기존 검사를 거친 카드로 고를 수 있고, 에이전트가 이름으로 준 파일은 기존 이름 찾기를 따른다. 사람에게는 카드가 게시된 뒤에 보인다.
- [취소 뒤 에이전트가 다시 `pick_file` 을 부를 수 있다] → 작업에는 「다시 고르지 말라」는 답이 가고, 같은 카드는 닫혀 다시 답할 수 없다. 모델이 무시하면 새 카드가 뜨고 사람이 다시 취소할 수 있다(파일은 사람이 고르기 전에는 올라가지 않음).
- [`lite/generated-report-handoff` 와 같은 복사 함수를 고친다] → 두 가지를 합친 임시 트리에서 충돌 풀이와 시험을 확인했다(「결과」). 먼저 병합되는 쪽 뒤에 다른 쪽이 main 을 합칠 때 같은 풀이를 쓴다.

## 결과

- 이번 산출물: 시작할 때 판정 · `pick_file` 모두 새 보고서를 보이고, 같은 이름이면 번호 · 출처로 묻는다(`server/test/current-output-picker.test.js`).
- 취소: 채팅 카드 · 작업 카드 · 크게 보기 · 휴대폰 홈에서 같은 `{ cancel: true }`(`server/test/file-choice-cancel.test.js`, 화면 시험 `e2e/inline_ui.py` · `e2e/choice_ui.py`, 실제 스택 녹화 `e2e/rework-1223/real-stack/run.json`).
- 이어 하기(12-25): 작업 공간이 없는 서버에서도 그 턴의 카드로 이어 받아 저장본을 읽는다. 카드가 없거나 나중 턴이 다시 게시했으면 바꾸지 않는다(`current-output-picker.test.js`). 실제 DB · Chromium 에서 「다시 하기」 길로 이어 간 작업이 그 카드의 파일을 시험용 노트북에 올린다(`server/test/current-output-resume.test.js` CO-R-01). 카드를 못 찾았거나 나중 턴이 다시 게시했으면, 작업 공간에 그 자리의 파일이 있어도 올리지 않는다(CO-R-02 · 03, `current-output-picker.test.js`).
- 폴더 승인(12-25): 드라이브 폴더 화면에서 고른 이번 산출물은 폴더 승인 카드를 거치고, 승인해도 같은 사이트의 다른 화면에는 올리지 않는다(`current-output-picker.test.js`).
- `lite/generated-report-handoff` 와 합친 재확인: record.md 「## 재작업 · 2026-12-25」.
- 지켜볼 것: 운영 기록의 `[browser] files for …` · `pick_file` 줄에서 이번 산출물 후보 수, 이어 하기에서 이번 파일이 그대로 남은(카드를 못 찾은) 경우.
