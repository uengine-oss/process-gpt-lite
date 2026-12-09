# ADR: 브라우저 작업으로 받은 파일의 이름은 내려받기를 누른 에이전트가 짓고, 사이트가 지정한 이름이 파일을 설명하는지는 모델이 판정한다 · 재생기의 「다운로드」는 카드 이름으로

- 상태: 제안 · 2026-12-09
- 결정 기록: 별도 기록 없음. 오케스트레이터가 위임한 판단은 아래 결정 1~6이다.
- 스펙: `openspec/specs/browser-handoff` 「작업이 받은 파일은 그 파일을 말해 주는 이름으로 올린다」, `openspec/specs/file-download` 「소리 · 영상 재생기의 「다운로드」도 카드에 보이는 이름으로 받는다」
- 설계 노트: 이 문서(2026-12-09 절)
- PR: uengine-oss/process-gpt-lite#247(초안)
- 관련 변경: `keep-file-name-on-edit`(#238 — 수정한 파일 · 새 버전은 원래 이름 유지, `Content-Disposition`)

## Context

**2026-12-09** 사용자 휴대폰 녹화(37초): 프로젝트 방에 「NotebookLM 슬라이드·팟캐스트 만들기」 작업으로 받은 파일 카드 두 장이 표시됐다. PDF 카드 이름은 「download.pdf」, 오디오 카드 이름은 「LLM 에이전트 시대의 그래프 엔지니어링 - Gemi…」(페이지 제목)였다. 오디오 재생기의 ⋮ › 「다운로드」로 받은 파일 이름은 UUID였다. 사용자는 NotebookLM 화면의 노트북 제목 · 스튜디오 항목을 펜으로 가리키며 「원래 여기에서 받았던 어떤 유니크한 명칭」을 유지해 달라고 했다.

코드로 확인한 처리 경로(예상과 다른 점은 굵게 표시):

- **받은 파일의 이름.** 작업 중 페이지에서 다운로드가 시작되면 드라이버가 브라우저의 파일 이름(`suggestedFilename`)을 전달하고, `keepDownloadFor`가 그 이름으로 카드를 만든다. 12-01에 추가한 규칙(`titledName`)은 **확장자가 없는 이름**(NotebookLM 오디오의 「download」)만 페이지 제목으로 바꾼다. 슬라이드는 사이트가 확장자가 있는 「download.pdf」를 제공하므로 이름이 그대로 유지됐다. 오디오 카드 이름이 「… - Gemini Notebook.m4a」였던 것은 이 규칙 때문이다(항목 이름이 아닌 탭 제목).
- **누른 에이전트는 무엇을 받는지 안다.** 브라우저 에이전트는 「다운로드」를 누르기 전에 해당 항목(「슬라이드 자료」 · 「오디오 오버뷰」)과 노트북 제목을 화면에서 읽는다. 그러나 `click` 도구에는 이 정보를 전달할 인자가 없었다.
- **재생기의 「다운로드」.** 채팅의 오디오 카드는 브라우저 기본 재생기(`<audio controls>`)를 사용하며, 주소는 저장소의 `…/att/<uuid>.m4a`다. 저장소는 `?download=`가 없는 요청에 `Content-Disposition`을 붙이지 않는다. 따라서 브라우저는 주소 끝의 파일명(`<uuid>.m4a`)을 저장할 파일 이름으로 사용했다. **카드의 「내려받기」 단추(#238 · `downloadName`)는 이미 카드 이름으로 파일을 받는다** — 누락된 부분은 브라우저 기본 재생기의 메뉴였다.

**재현.** 이 change의 Playwright `F-BDN-01~05`를 수정 전 코드(origin/main a8b9f232)에서 그대로 실행했다. 대역 노트 스튜디오에서 받은 두 카드의 이름은 `download.pdf`와 「가나정밀 공정 개선 노트 - 노트 스튜디오.m4a」(탭 제목)였고, 오디오 카드 재생기의 ⋮ › 「다운로드」로 받은 파일은 `9555bc68-….m4a`로 저장됐다 — 사용자 화면과 같은 결과다(record.md 「고치기 전 재현」).

## Goals / Non-Goals

**Goals:**
- 사이트가 일반적인 이름을 제공하더라도, 브라우저 작업으로 받은 파일 카드의 이름만 보고 어떤 파일인지 알 수 있다.
- 사이트가 이미 파일 고유의 이름을 제공하면 그 이름을 유지한다.
- 「일반 이름인가」 · 「무엇으로 지을까」는 모델이 판단한다. 코드는 사람의 말이나 이름의 의미를 정규식 · 낱말 목록으로 해석하지 않는다.
- 재생기의 「다운로드」 · 카드의 「내려받기」 모두 카드 이름으로 파일을 받는다(휴대폰 Chrome · PC).
- 이름이 같아도 덮어쓰지 않고 구분한다. 기존 카드는 변경하지 않는다.

**Non-Goals:**
- 사람이 직접 올린 파일의 이름 정책.
- NotebookLM 전용 처리. 에이전트가 화면에서 이름을 읽는 일반 규칙을 적용한다(NotebookLM 스킬에는 언제 `file_name`을 제공하는지 한 줄만 추가).
- 내 PC 브라우저(데스크톱 앱)가 보내는 이벤트 형식 변경 — 데스크톱 앱의 새 버전이 필요하다.

## Decisions

### 1. 이름은 누른 에이전트가 짓는다 — `click`의 `file_name`

- `click` 도구에 선택 인자 `file_name`을 추가한다. 설명: 클릭으로 파일을 내려받는 경우에만, 페이지에서 해당 항목에 사용하는 이름을 제공한다(문서 · 항목의 제목과 항목 종류, 페이지의 언어 그대로, 확장자 없이). 사이트가 내용을 설명하지 않는 이름(download.pdf)을 제공하면 사용자는 이 이름으로 파일을 받는다.
- 클릭 직전에 이름을 작업에 기록하고(`declare`), 이후 처음 도착하는 파일 하나에 사용한다(`take`). 2분(`NAMED_MS`)이 지나거나 다음에 이름을 지정한 클릭이 발생하면 이전 이름은 사용하지 않는다. 이름을 지정하지 않은 클릭은 앞서 기록한 이름을 지우지 않는다 — 「다운로드」 다음에 뜨는 확인 창의 「받기」처럼 두 번 눌러야 파일을 받는 사이트에서도 첫 클릭에 지정한 이름을 사용한다.
- 서버 브라우저에서 드라이버의 `download` 이벤트는 다운로드가 **시작될 때** 발생하므로, 지정한 이름과 파일은 클릭 순서대로 연결된다.
- **채택하지 않은 안.** (a) 파일을 받은 뒤 에이전트에게 이름을 다시 묻기(`name_file` 도구) — 카드가 먼저 「download.pdf」로 올라온 뒤 이름이 바뀌며, 마지막 클릭 뒤에는 이름을 물을 턴이 없다. (b) 항상 페이지 제목 사용 — 탭 제목으로는 항목을 구분할 수 없다(슬라이드와 오디오가 같은 이름).

### 2. 사이트가 지정한 이름이 파일을 설명하는지는 모델이 판정한다

- 에이전트가 지정한 이름과 사이트가 제공한 이름이 다르면 판정(`lib/judge.js` — 다른 읽기와 동일한 판정 서버 · 빠른 모델)을 요청한다. 입력은 작업 목표, 페이지 제목, 다운로드를 위해 클릭한 대상, 파일 형식(바이트)과 크기, 두 이름이다. 선택지는 `site` · `agent` 두 가지다.
- 사이트 이름의 판정 점수가 0.5(`SITE_BAR`) 이상이고 에이전트 이름의 점수보다 높을 때만 사이트 이름을 유지한다. 판정이 불확실하거나 판정 결과가 오지 않을 때(6초)는 에이전트의 이름을 사용한다 — 에이전트가 해당 파일을 위해 화면에서 읽은 이름이므로 의미가 있는 쪽이다.
- 두 이름이 같으면(한글 모아쓰기까지 고려) 판정을 요청하지 않는다. 에이전트가 이름을 지정하지 않은 클릭은 기존 방식대로 처리한다(사이트 이름 사용, 확장자가 없는 이름은 페이지 제목 사용).
- 실제 모델(회사 게이트웨이의 빠른 모델)로 측정한 10사례 × 3번: 30/30에서 기대한 쪽을 선택했으며, 중앙값은 1.2초 · 최대는 2.7초였다(`server/eval/downloadNames`).
- **채택하지 않은 안.** `download`, `untitled`, `file (1)` 같은 낱말 목록 · 정규식 — 이름은 사이트마다 다르며(「export.xlsx」 · 「audio.m4a」), 코드가 의미를 해석하는 것은 이 저장소의 원칙에 어긋난다.

### 3. 확장자는 바이트로, 같은 이름은 「(2)」로

- 에이전트가 지정한 이름에 붙일 확장자는 파일 앞부분의 형식 표시(`sniffExt`)로 결정한다. 알 수 없는 형식이면 사이트 이름의 확장자를 사용한다. 에이전트가 붙인 확장자가 해당 파일의 확장자와 일치하면 한 번만 붙인다. 제목 안의 점(「보고서 v1.2」)은 이름의 일부로 취급하고, 빗금은 폴더 구분자가 아닌 빈칸으로 바꾼다.
- 이름이 카드를 올릴 대화(다른 사람의 프로젝트 방이면 그 사람의 채팅 — `privateRoomOf`)의 파일 카드 이름 · 이 작업에서 이미 사용한 이름과 같으면 「<이름> (2).<확장자>」, 「(3)」 …으로 구분한다(`distinctName`, NFC로 비교). 저장소 키는 UUID이므로 원래도 바이트를 덮어쓰는 일은 없다. 이 처리는 사용자가 두 카드를 같은 파일로 오인하지 않도록 하기 위한 것이다.
- #238의 「같은 이름 = 새 판」(첨부를 수정한 결과)과는 다르게 처리한다. 브라우저로 받은 파일은 사람이 수정한 버전이 아니라 그때그때 사이트에서 받은 파일이므로, 같은 이름으로 묶으면 어떤 파일을 언제 받았는지 구분하기 어렵다(proposal의 「덮지 않고 구분」).

### 4. 재생기의 「다운로드」는 카드 이름으로 — 저장소가 해당 이름을 헤더에 담는 주소로 재생

- 채팅 카드(`MediaPreview`)와 보기 화면(`MediaViewer`)의 `<audio>` · `<video>`는 저장소 주소에 `?download=<카드 이름>`을 붙인 주소로 재생한다(`mediaAddress`). 저장소는 해당 요청에 `Content-Disposition: attachment; filename*=UTF-8''<이름>`을 붙이며, 브라우저 기본 재생기의 「다운로드」는 그 이름으로 파일을 저장한다. 인라인 재생은 이 헤더를 참조하지 않는다.
- 재생기의 `title` 속성은 사용하지 않는다 — 브라우저가 이 값을 저장할 파일 이름으로 사용하지 않는다(결정 5의 측정).
- 이 서버의 경로(메신저 공유 raw · 폴더 raw)는 이미 #238의 `contentDisposition`으로 이름을 전달하므로 주소를 바꾸지 않는다. 이미 `download`가 있는 주소 · 이름이 없는 카드도 그대로 유지한다.
- 카드가 가진 저장소 주소에 인자만 추가하며, 새 공개 주소는 만들지 않는다(스펙 file-download 「이미 보유한 주소로만」).
- 카드의 행을 변경하지 않으므로 이 변경 전에 들어온 오디오 카드에도 적용된다.

### 5. 브라우저가 실제로 무엇을 따르는지 측정하고 선택한다

- Playwright(Chromium)로 브라우저 기본 재생기의 ⋮ › 「다운로드」를 실제로 누르고(재생기의 그림자 DOM을 CDP로 찾아 마우스로 클릭하거나 터치로 탭) `download.suggestedFilename()`을 읽었다. 출처가 다른 저장소 형태의 주소(끝 `<uuid>.m4a`)에서 네 가지 경우를 비교했다.

| 재생 주소 | PC 1280(마우스) | 휴대폰 390(터치 흉내) |
|---|---|---|
| 그대로 | `<uuid>.m4a` | `<uuid>.m4a` |
| 그대로 + `title="<카드 이름>"` | `<uuid>.m4a` | `<uuid>.m4a` |
| `?download=<카드 이름>`(저장소가 `Content-Disposition`을 붙임) | 카드 이름 | 카드 이름 |
| 둘 다 | 카드 이름 | 카드 이름 |

- 따라서 헤더(`Content-Disposition`)를 사용한다. 주소 끝에 이름을 넣는 방식(proposal의 다른 안)은 저장소 키가 ASCII이므로 한글 이름을 담을 수 없다. 실제 기기의 Android Chrome · iOS Safari는 이 PC에서 측정하지 못했다(Chromium 모바일 에뮬레이션만 수행).

### 6. 휴대폰에서도 「 (2)」가 보이도록 — 카드 이름의 앞부분을 줄인다

- 휴대폰에서는 카드의 긴 이름 끝이 잘려 「… 슬라이드 자…」로 표시됐으며, 「 (2)」로 구분한 두 카드가 똑같아 보였다. 카드 이름이 「<앞부분> (n).<확장자>」 형식이면 앞부분만 줄여 「 (2).pdf」가 항상 보이도록 한다(`nameParts` — 이름의 형식만으로 분리). 「 (n)」이 없는 이름은 기존처럼 끝을 자른다(확장자는 카드 배지에 표시). 전체 이름은 `title`로 표시한다.

## 그림

### 구조

```mermaid
classDiagram
  class browser["server/lib/browser.js"] {
    <<module>>
    TOOLS click(i, file_name)
    doAct click: declare 후 누름
    keepDownload(userId, lane, file)
    keepDownloadFor(userId, task, file, named)
  }
  class downloadNames["server/lib/downloadNames.js"] {
    <<module>>
    NAMED_MS · SITE_BAR · JUDGE_MS
    declare(task, name, what)
    take(task) named
    agentName(raw, ext, siteExt) string
    nameDownload(site, named, title, data) name_by
  }
  class fileNames["server/lib/fileNames.js"] {
    <<module>>
    plainName · splitExt
    distinctName(name, taken) string
  }
  class fileSniff["server/lib/fileSniff.js"] {
    <<module>>
    sniffExt(bytes)
    nameByContent(name, bytes)
  }
  class judge["server/lib/judge.js"] {
    <<module>>
    judge(state, question, options)
  }
  class downloadPlan["src/downloadPlan.js"] {
    <<module>>
    downloadName(name, url, type)
    mediaAddress(url, name, type) string
    nameParts(name) head_tail
  }
  class players["MediaPreview.vue · MediaViewer.vue"] {
    <<component>>
    audio · video src = mediaAddress
  }
  class card["Message.vue 파일 카드"] {
    <<component>>
    긴 이름은 앞부분만 줄이고 꼬리 n.pdf 는 남김
  }
  class pro_messages {
    <<table>>
    kind = file
    content.name
    content.url
  }
  browser ..> downloadNames : declare · take · nameDownload
  browser ..> fileNames : distinctName
  browser ..> pro_messages : 같은 대화의 카드 이름 · 새 카드
  downloadNames ..> judge : 어느 이름이 그 파일을 말하나
  downloadNames ..> fileSniff : 바이트의 확장자
  downloadNames ..> fileNames : plainName · splitExt
  players ..> downloadPlan : mediaAddress
  card ..> downloadPlan : nameParts
```

### 흐름

```mermaid
sequenceDiagram
  autonumber
  actor P as 윤가람
  participant A as 에이전트 · 브라우저 에이전트(모델)
  participant L as Lite 서버
  participant B as 서버 브라우저
  participant N as 노트 스튜디오(사이트)
  participant J as 판정(모델)
  participant S as 저장소
  P->>A: 「슬라이드 자료랑 오디오 오버뷰를 받아 줘」
  A->>L: click(i=⋮) — 메뉴 열기
  A->>L: click(i=다운로드, file_name=「가나정밀 공정 개선 노트 - 슬라이드 자료」)
  L->>L: declare(task, file_name)
  L->>B: 누름
  B->>N: 받기
  N-->>B: download.pdf
  B-->>L: download 이벤트(이름 download.pdf, 바이트)
  L->>L: take(task) — 이 누름의 이름
  L->>J: 사이트 이름 「download.pdf」 · 에이전트 이름 「… - 슬라이드 자료.pdf」, 형식 pdf · 페이지 제목 · 누른 것
  J-->>L: site 0.03 · agent 0.97
  L->>L: 확장자는 바이트(pdf) · 같은 대화에 같은 이름? → (2)
  L->>S: att/<uuid>.pdf 에 저장(키는 ASCII)
  L-->>P: 카드 「가나정밀 공정 개선 노트 - 슬라이드 자료.pdf」
  P->>S: 오디오 카드 재생기 ⋮ › 「다운로드」(주소 …/<uuid>.m4a?download=<카드 이름>)
  S-->>P: 머리글 Content-Disposition — filename* 은 카드 이름
  Note over P: 저장된 이름 = 카드 이름(UUID 아님)
```

### 배포

배포 대상은 서버 · 화면 코드와 NotebookLM 스킬 문서뿐이다. 환경 변수 · k8s 값 · SQL은 변경하지 않는다.

## 사용자와 서버가 여러 개일 때

- 새로 유지하는 상태는 개별 작업의 메모리(`task.fileNamed` · `task.dlNames`)뿐이다. 작업은 한 서버에서 실행된다(브라우저 리스). 서버가 재시작되면 진행 중인 클릭에 지정된 이름은 사라지고, 해당 파일은 기존처럼 사이트 이름을 사용한다.
- 이름 중복을 확인하기 위해 카드를 기록하기 직전에 해당 대화의 파일 카드 이름(최신 2000개, 인덱스 `(thread_id, created_at)`)을 한 번 읽는다. 받은 파일 하나당 한 번이므로 부하는 작다. 두 작업이 같은 대화에 같은 순간 같은 이름을 기록하면 두 카드의 이름이 같아질 수 있다(드물게 발생하며, 카드는 둘 다 유지).
- 판정은 받은 파일 하나당 한 번만 요청하며(이름이 다를 때만), 대기 시간 상한은 6초다. 작업 종료 시 아직 이름을 정하고 있는 파일을 기다리는 시간을 2초에서 8초로 늘렸다(그 안에 완료되면 즉시 진행).

## Risks / Trade-offs

- **[내 PC 브라우저에서 큰 파일이 늦게 도착]** → 데스크톱 앱은 파일을 모두 받은 뒤 전송하므로, 그사이 에이전트가 다음 항목의 「다운로드」를 눌러 이름을 바꾸면 앞 파일에 뒤 파일의 이름이 적용될 수 있다. 판정은 파일 형식도 함께 읽으므로 「오디오 오버뷰」라는 이름의 PDF처럼 형식과 이름이 맞지 않으면 사이트 이름을 선택할 수 있다(이 경우 기존 이름 사용). 데스크톱 앱이 다운로드 시작 시각을 보내면 이름과 파일을 정확히 연결할 수 있다 — 다음 버전에서 처리.
- **[에이전트가 `file_name`을 제공하지 않음]** → 기존 이름을 그대로 사용한다(기존보다 나빠지지는 않음). 도구 설명과 NotebookLM 스킬에 이름을 제공해야 하는 시점을 명시한다.
- **[판정이 느림]** → 카드가 최대 6초 늦게 올라온다. 운영 환경의 빠른 모델은 1~3초가 걸렸다.
- **[`?download=` 주소의 재생]** → 인라인 재생은 `Content-Disposition`을 참조하지 않는다(Chromium · 모바일 에뮬레이션에서 확인). iOS Safari는 이 PC에서 확인하지 못했다 — 수동 확인 필요.
- **[카드 이름이 「 (2).pdf」 앞에서 잘림]** → 넓은 화면에서도 이름이 매우 길면 앞부분 끝에 「…」가 붙고 그 뒤에 「 (2).pdf」가 표시된다. 「 (n)」이 없는 이름은 변경하지 않는다.

## 결과

- **원인이 된 코드.** `click`에는 받을 파일을 설명할 인자가 없었고, `keepDownloadFor`는 확장자가 있는 사이트 이름을 그대로 사용했으며, 재생기는 헤더가 없는 저장소 주소(끝이 UUID)로 재생했다.
- **시험.** 단위 BDN-U-01~10, 실제 모델 판정 J-01~10(×3, 30/30), Playwright F-BDN-01~05 5/5(수정 전 코드에서는 5개 모두 실패 — record.md).
- **관찰할 것.** 운영 환경에서 실제 브라우저 에이전트가 「다운로드」를 누를 때 `file_name`을 제공하는지 확인한다(작업 기록 `download_name` 줄의 `by` · `judged`).
