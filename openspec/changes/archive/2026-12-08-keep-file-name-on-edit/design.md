# ADR: 첨부를 주소로 전달할 때 이름, 주소, 저장 위치를 함께 알리고, 저장소 키가 이름인 결과는 원래 파일 이름으로 올린다

- 상태: 제안 · 2026-12-08
- 결정 기록: 별도 기록 없음. 오케스트레이터가 맡긴 판단은 아래 결정 1~4다.
- 스펙: `openspec/specs/chat-artifacts` 「첨부를 주소로 건넬 때 이름 · 주소 · 받을 자리를 짝으로 알린다」 · 「첨부를 고친 결과 · 새 판의 카드는 원래 파일 이름이다」, `openspec/specs/file-download` 「서버가 붙이는 Content-Disposition 은 ASCII 이름과 RFC 5987 이름을 함께 싣는다」
- 설계 노트: 이 문서(2026-12-08 절)
- PR: uengine-oss/process-gpt-lite#238
- 작업 보드: change `keep-file-name-on-edit`

## Context

**2026-12-08** 사용자 화면(운영, 휴대폰): PDF 공문을 첨부해 「반영 공문」을 요청했더니 결과 카드가 「1896fd42-2365-4… 눌러서 바로 편집」으로 표시됐고, 내려받은 파일도 `1896fd42-….pdf`였다.

코드로 확인한 처리 경로(예상과 다른 점은 굵게 표시):

- **첨부 저장.** `saveAttachment`(`server/lib/attachments.js`)는 바이트를 `pgpt-pro/<사람>/att/<uuid>.<확장자>`(ASCII 키)에 저장하고, 이름은 카드에만 싣는다. 작업 공간이 이 서버에 있으면(로컬 개발) `/workspace/uploads/<사람>/<uuid>/<이름>`에도 저장하고 경로를 전달한다. 운영 클러스터에서는 작업 공간이 에이전트 파드에 있어 경로가 없으므로 **주소로** 전달한다.
- **채팅 턴은 맥락 라우터를 거친다.** 라우터를 거치는 턴은 첨부를 메모리에 색인하지 않고 주소로만 전달한다. 따라서 운영의 PDF 첨부는 항상 `(첨부 파일: 가나정밀 납품 공문.pdf — https://…/att/<uuid>.pdf)` 한 줄로 전달됐다.
- **예상과 다른 점 1: 이름은 이미 함께 전달됐다.** 기존 안내도 `이름 — 주소` 형식으로 이름을 실었다. 빠진 것은 **어디에, 어떤 이름으로 저장할지**였다. 에이전트는 주소를 받아 주소 끝의 이름(`<uuid>.pdf`)으로 내려받고, 수정본도 그 이름으로 저장했다.
- **카드 이름.** 턴이 끝나면 deepagents의 `file_artifact`(기록한 경로, 이후 저장한 사본의 주소)로 카드를 만들고, `publish()`가 경로 끝의 이름을 카드 이름으로 쓴다. 내려받을 때는 카드 이름으로 저장한다(`downloadName` 및 이음오피스 헤더의 `props.name`). 따라서 UUID 이름이 카드와 내려받은 파일에까지 그대로 이어졌다.
- **ArtCraft.** `craftWork.js prepareArgs`는 해당 사용자의 저장소 주소를 `/workspace/uploads/<사람>/files/<키 이름>`에 내려받았다(예상과 같음).
- **예상과 다른 점 2: 저장소의 `?download=`는 이미 `filename*`를 보낸다.** Supabase 저장소가 받는 이름은 올바르게 전달됐다. 이 서버가 직접 붙이는 `Content-Disposition`(폴더 raw, 작업본 zip, 메신저 공유 raw, 메일 첨부)에는 `filename*`만 있고, `encodeURIComponent`를 사용해 `' ( ) *`가 이스케이프되지 않은 채 남았다.

**재현.** 로컬에서는 작업 공간을 공유하므로 재현되지 않는다. 시험에서는 `PGPT_ROOT`를 `services/`가 없는 시험 폴더로 지정해(같은 `.env`) 운영과 같은 처리 경로를 강제한다. 수정 전 코드(origin/main 426d0eb1)에서 KN-I-01의 카드 이름은 `01606b41-….pdf`, KN-I-03은 `[<uuid>.pdf, <uuid>_반영.pdf, <uuid>.pdf]`, KN-I-05는 `/workspace/uploads/<사람>/files/<uuid>.pdf`였다.

## Goals / Non-Goals

**Goals:**
- 첨부의 수정 결과와 새 판은 카드와 내려받은 파일 모두 원래 이름을 쓴다(같은 이름 = 새 판).
- 에이전트가 작업 공간에 첨부를 내려받을 때 원래 이름으로 저장한다.
- 에이전트가 안내를 따르지 않아도(주소 끝의 이름으로 받아도) 카드 이름은 원래 이름을 쓴다 — 기계적인 패턴만 확인하는 최종 안전장치.
- 이 서버가 붙이는 `Content-Disposition`은 어떤 이름이든 깨지지 않는다.

**Non-Goals:**
- 사용자가 처음부터 새로 만들도록 요청한 파일의 이름(에이전트가 정함).
- 저장소 키 변경(ASCII UUID 유지 — 저장소는 한글 키를 받지 않는다).
- 사용자 요청이나 에이전트 답변의 뜻을 해석해 이름을 정하는 것.
- deepagents 측 수정(다른 저장소). 이 서버가 전달하는 글과 받는 카드만 바꾼다.

## Decisions

### 1. 이름, 주소, 저장 위치는 한 줄에 함께 표시하고 이름 규칙은 한 단락으로 안내

- **형식.** `가나정밀 납품 공문.pdf — 주소 https://…/att/<uuid>.pdf → 받을 자리 "/workspace/uploads/<사람>/<uuid>/가나정밀 납품 공문.pdf"`. 저장 위치는 작업 공간을 공유할 때 `saveAttachment`가 쓰는 위치와 같으므로, 두 처리 경로에서 에이전트가 보는 경로도 같다. 이름이 같은 첨부 둘은 업로드 id 폴더로 구분한다.
- **규칙 단락.** 이름, 주소, 저장 위치를 하나라도 표시한 턴에만 붙인다: 주소 끝의 이름은 저장소 키이며 파일 이름이 아니므로, 지정된 위치에 원래 이름으로 내려받는다. 수정 결과와 새 판도 원래 이름(형식을 바꾸면 확장자만 변경)으로 이 대화의 산출물 폴더에 저장한다.
- **그대로 두는 것.** 주소 끝의 이름이 원래 이름과 같은 첨부, 경로로 전달한 첨부, 색인된 지식 문서(주소만 덧붙임).
- **채택하지 않은 안.** (a) 저장소 키에 원래 이름 넣기 — 저장소가 한글 키를 받지 않고 기존 키 전체와도 맞지 않는다. (b) deepagents가 `files`로 받도록 하기 — 라우터를 거치는 턴에는 주소만 전달되며, 다른 저장소를 수정해야 한다. (c) 서명 주소의 `?download=<이름>` 전달하기 — 주소 끝의 이름으로 저장하는 도구가 많아 효과가 불확실하다.

### 2. 최종 안전장치: 결과 이름에 이 대화의 저장소 키 UUID가 있으면 원래 파일 이름으로 변경

- **판단.** 턴의 결과 파일 중 이름에 UUID가 포함된 파일이 있을 때만, 이 방의 파일 카드(오래된 것부터, 최대 500)와 이번 턴의 첨부로 `UUID → 이름` 표를 만든다(`roomFileNames`). 결과 이름에서 확장자를 제외한 부분의 UUID가 표에 있으면 그 부분을 원래 이름의 확장자 제외 부분으로 바꾸고, 확장자는 결과 파일의 것을 쓴다(`keepName`: `<uuid>.pdf` → 「가나정밀 납품 공문.pdf」, `<uuid>_반영.pdf` → 「가나정밀 납품 공문_반영.pdf」, `.pdf`를 `.docx`로 만들면 「가나정밀 납품 공문.docx」).
- **기계적인 패턴만 확인.** 저장소 키와 그 키를 가진 카드의 대응 관계만 본다. 사용자 요청이나 에이전트 답변은 읽지 않는다. 표에 없는 UUID는 그대로 둔다(다른 방의 첨부, 임의의 UUID).
- **이름이 키인 기존 카드.** 수정 전에 만들어진 `<uuid>.pdf` 카드는 해당 키에 연결된 이름을 몇 단계(최대 3) 따라가며 찾는다. 자기 키를 이름으로 가진 카드는 표에 넣지 않는다.
- **적용 위치.** `publish()` 이후, 카드를 기록하기 직전(`server/lib/agent.js`). 바이트와 주소는 건드리지 않고 카드 이름만 바꾼다.
- **채택하지 않은 안.** 바이트 해시로 대응 파일 찾기 — 수정본은 바이트가 달라 일치하는 파일이 없다.

### 3. ArtCraft 도구의 저장소 주소도 카드 이름으로 저장

- `prepareArgs`는 주소 끝이 UUID이면 해당 주소의 파일 카드 이름을 찾아(`content->>'url'`, 1시간 메모리 캐시) `/workspace/uploads/<사람>/<id>/<이름>`에 내려받는다. 카드가 없으면 기존처럼 `files/<키 이름>`을 쓴다. 경로가 작업 루트 밖으로 나가지 않는지 다시 확인한다(`inRoot`).

### 4. Content-Disposition 처리를 한 곳으로 통합

- `contentDisposition(name, {inline})`: `attachment; filename="<ASCII>"; filename*=UTF-8''<attr-char 이스케이프>`(RFC 6266 부록 D 순서). 이 서버의 네 경로(폴더 raw 두 곳, 작업본 zip, 메신저 공유 raw, 메일 첨부)가 같은 함수를 쓴다.

## 그림

### 구조

```mermaid
classDiagram
  class fileNames["server/lib/fileNames.js"] {
    <<module>>
    UUID
    plainName(raw, max) string
    storageIdOf(urlOrKey) string
    uploadOf(urlOrKey) person_upload
    uploadPath(person, upload, name) string
    storageNames(entries) Map
    keepName(name, names) string
    contentDisposition(name, inline) string
    roomFileNames(threadId, extra) Map
  }
  class attachments["server/lib/attachments.js"] {
    <<module>>
    saveAttachment(user, name, type, bytes)
    indexForRoom(files)
    attachmentHint(files, lang) string
  }
  class agent["server/lib/agent.js"] {
    <<module>>
    runTurn()
    카드 쓰기 직전 keepName
  }
  class craftWork["server/lib/craftWork.js"] {
    <<module>>
    prepareArgs(args, io)
    cardNameOf(url)
  }
  class routes["routes: folders · team · mailAttachments"] {
    <<module>>
    raw · zip 내려보내기
  }
  class pro_messages {
    <<table>>
    thread_id
    kind = file
    content.name
    content.url
  }
  attachments ..> fileNames : uploadPath · plainName
  agent ..> fileNames : UUID · keepName · roomFileNames
  craftWork ..> fileNames : storageIdOf · uploadPath
  routes ..> fileNames : contentDisposition
  fileNames ..> pro_messages : 방의 파일 카드 읽기
  craftWork ..> pro_messages : 주소의 카드 이름
```

### 흐름

```mermaid
sequenceDiagram
  autonumber
  actor P as 윤가람
  participant L as Lite 서버
  participant S as 저장소
  participant R as 맥락 라우터 · deepagents
  P->>L: 「가나정밀 납품 공문.pdf」 첨부 + 「이 공문에 단가 반영해 줘」
  L->>S: att/<uuid>.pdf 에 저장 (키는 ASCII)
  L->>L: 첨부 카드 {name: 가나정밀 납품 공문.pdf, url}
  L->>R: 턴 글: 이름 — 주소 … → 받을 자리 "/workspace/uploads/<사람>/<uuid>/가나정밀 납품 공문.pdf" + 이름 규칙
  R->>S: 주소로 받기
  alt 안내를 따름
    R->>R: 받을 자리에 원래 이름으로 → 고친 판을 같은 이름으로 산출물 폴더에
  else 주소 끝 이름으로 받음 (12-08 운영)
    R->>R: <uuid>.pdf 로 받아 그 이름으로 고친 판
  end
  R-->>L: file_artifact(경로) · file_artifact(경로, 저장한 사본 주소)
  L->>L: publish → 카드 이름 = 경로 끝 이름
  L->>L: 이름에 UUID? → roomFileNames(방 카드 + 첨부) → keepName
  L-->>P: 결과 카드 「가나정밀 납품 공문.pdf」
  P->>L: 카드 열기 → 「내려받기」
  L-->>P: 「가나정밀 납품 공문.pdf」 (고친 판의 바이트)
```

### 배포

배포 관련 변경 사항은 없다. 환경 변수, k8s 값, SQL은 바뀌지 않으며 서버 코드만 바뀐다.

## 사용자와 서버가 여러 개일 때

- 새로 유지하는 상태는 없다. 이름 표는 턴마다 해당 방의 카드로 만들며(인덱스 `(thread_id, created_at)` 범위, 최대 500행), 결과 이름에 UUID가 있을 때만 카드를 읽는다.
- `cardNameOf`의 캐시는 서버 한 대의 메모리에 둔다(1시간, 2000개를 넘으면 비움). 서버가 여러 대여도 잘못된 결과는 없다. 카드 이름은 바뀌지 않으며, 카드가 없으면 기존 위치를 쓴다.
- `content->>'url'` 조회에는 인덱스가 없다. ArtCraft 도구에 저장소 주소를 전달할 때만(드묾) 한 번 읽는다. 조회가 늘어나면 인덱스를 검토한다.

## Risks / Trade-offs

- **[에이전트가 안내를 따르지 않고 전혀 다른 이름을 지음]** → 이름에 키가 없으면 안전장치가 처리하지 못한다. 에이전트가 정한 이름은 그대로 둔다(Non-Goal).
- **[같은 방에 원래 이름이 같은 첨부 둘]** → 저장 위치는 id 폴더로 구분하며, 카드 이름은 같다(사용자가 붙인 이름 유지).
- **[#237의 같은 이름 버전 선택]** → 이 변경으로 결과가 원래 이름을 쓰면 #237의 「새 판」 띠가 첨부의 수정 결과에도 붙는다(의도한 동작).
- **[ASCII 대체 이름이 어색함]** → 「가나정밀 납품 공문(최종) '24.pdf」의 ASCII 이름은 `() '24.pdf`다. 최신 브라우저는 `filename*`를 쓴다.

## 결과

- **원인이 된 코드.** 기존 `attachmentHint`(저장 위치 없음), `publish()`가 경로 끝의 이름을 그대로 쓰는 카드, `prepareArgs`의 `files/<키 이름>`.
- **시험.** 단위 KN-U-01~06, HTTP 통합 KN-I-01~05(실제 DB와 저장소, 라우터와 deepagents 대역 — 수정 전 코드에서 01 · 02 · 03 · 05 실패), Playwright F-KN-01~05(수정 전 코드에서 F-KN-01 실패).
- **관찰할 사항.** 운영에서 실제 에이전트가 저장 위치 안내를 따르는지 확인한다(따르지 않아도 안전장치가 카드 이름을 맞춘다).
