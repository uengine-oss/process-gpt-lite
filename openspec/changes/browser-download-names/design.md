# ADR: 브라우저 작업이 받은 파일의 이름은 내려받기를 누른 에이전트가 짓고, 사이트 이름이 그 파일을 말해 주는지는 모델이 판정한다 · 재생기의 「다운로드」는 카드 이름으로

- 상태: 제안 · 2026-12-09
- 결정 기록: 따로 없음. 오케스트레이터가 맡긴 판단은 아래 결정 1~6이다.
- 스펙: `openspec/specs/browser-handoff` 「작업이 받은 파일은 그 파일을 말해 주는 이름으로 올린다」, `openspec/specs/file-download` 「소리 · 영상 재생기의 「다운로드」도 카드에 보이는 이름으로 받는다」
- 설계 노트: 이 문서(2026-12-09 절)
- PR: uengine-oss/process-gpt-lite#(초안)
- 같은 결: `keep-file-name-on-edit`(#238 — 고친 파일 · 새 판은 원래 이름, `Content-Disposition`)

## Context

**2026-12-09** 사용자 휴대폰 녹화(37초): 프로젝트 방에서 「NotebookLM 슬라이드·팟캐스트 만들기」 작업이 받은 파일 카드 두 장. PDF 카드 이름은 「download.pdf」, 오디오 카드는 「LLM 에이전트 시대의 그래프 엔지니어링 - Gemi…」(페이지 제목). 오디오 재생기의 ⋮ › 「다운로드」로 받은 파일 이름은 UUID. 사용자는 NotebookLM 화면의 노트북 제목 · 스튜디오 항목을 펜으로 가리키며 「원래 여기에서 받았던 어떤 유니크한 명칭」을 지켜 달라고 했다.

코드로 확인한 처리 경로(짐작과 다른 점은 굵게):

- **받은 파일의 이름.** 작업 중 페이지가 내려받으면 드라이버가 브라우저의 이름(`suggestedFilename`)을 넘기고, `keepDownloadFor` 가 그 이름으로 카드를 만든다. 12-01 에 넣은 규칙(`titledName`)은 **확장자가 없는 이름**(NotebookLM 오디오의 「download」)만 페이지 제목으로 바꾼다. 슬라이드는 사이트가 「download.pdf」를 주어 확장자가 있으므로 그대로 남았다. 오디오 카드가 「… - Gemini Notebook.m4a」였던 것은 이 규칙 때문이다(항목 이름이 아니라 탭 제목).
- **누른 에이전트는 무엇을 받는지 안다.** 브라우저 에이전트는 「다운로드」를 누르기 전에 그 항목(「슬라이드 자료」 · 「오디오 오버뷰」)과 노트북 제목을 화면에서 읽고 있다. 그러나 `click` 도구에는 그것을 말할 자리가 없었다.
- **재생기의 「다운로드」.** 채팅의 오디오 카드는 브라우저 자체 재생기(`<audio controls>`)이고 주소는 저장소의 `…/att/<uuid>.m4a` 다. 저장소는 `?download=` 가 없는 요청에 `Content-Disposition` 을 붙이지 않는다. 그래서 브라우저는 주소 끝(`<uuid>.m4a`)을 파일 이름으로 썼다. **카드의 「내려받기」 단추(#238 · `downloadName`)는 이미 카드 이름으로 받는다** — 빠진 곳은 브라우저 자체 재생기의 메뉴였다.

**재현.** 이 change 의 Playwright `F-BDN-01~05` 를 고치기 전 코드(origin/main a8b9f232)에 그대로 돌렸다. 대역 노트 스튜디오에서 받은 두 카드는 `download.pdf` 와 「가나정밀 공정 개선 노트 - 노트 스튜디오.m4a」(탭 제목)였고, 오디오 카드 재생기의 ⋮ › 「다운로드」는 `9555bc68-….m4a` 로 저장됐다 — 사용자 화면과 같다(record.md 「고치기 전 재현」).

## Goals / Non-Goals

**Goals:**
- 브라우저 작업이 받은 파일 카드는 사람이 이름만 보고 무슨 파일인지 안다 — 사이트가 일반 이름으로 넘겨도.
- 사이트가 이미 그 파일만의 이름을 주면 그 이름을 지킨다.
- 「일반 이름인가」 · 「무엇으로 지을까」는 모델이 정한다. 코드는 사람의 말이나 이름의 뜻을 정규식 · 낱말 목록으로 읽지 않는다.
- 재생기의 「다운로드」 · 카드의 「내려받기」 모두 카드 이름으로 받는다(휴대폰 Chrome · PC).
- 같은 이름은 덮지 않고 구분한다. 이미 들어온 카드는 바꾸지 않는다.

**Non-Goals:**
- 사람이 직접 올린 파일의 이름 정책.
- NotebookLM 전용 처리. 에이전트가 화면에서 이름을 읽는 일반 규칙이다(NotebookLM 스킬에는 언제 `file_name` 을 주는지 한 줄만 더함).
- 내 PC 브라우저(데스크톱 앱)가 보내는 이벤트 형식 변경 — 데스크톱 앱 새 판이 필요하다.

## Decisions

### 1. 이름은 누른 에이전트가 짓는다 — `click` 의 `file_name`

- `click` 도구에 선택 인자 `file_name` 을 더한다. 설명: 이 누름이 파일을 내려받을 때만, 이 페이지가 그 항목을 부르는 이름(문서 · 항목의 제목과 항목 종류, 페이지의 언어 그대로, 확장자 없이). 사이트가 내용을 말해 주지 않는 이름(download.pdf)으로 넘기면 사람은 이 이름으로 받는다.
- 누르기 직전에 작업에 적어 두고(`declare`), 그 뒤 처음 오는 파일 하나가 가져간다(`take`). 2분(`NAMED_MS`)이 지나거나 다음에 이름을 준 누름이 오면 쓰이지 않는다. 이름을 주지 않은 누름은 앞의 말을 지우지 않는다 — 「다운로드」 다음에 뜨는 확인 창의 「받기」처럼 두 번 눌러야 받는 사이트도 첫 누름의 이름을 쓴다.
- 서버 브라우저에서 드라이버의 `download` 이벤트는 받기가 **시작될 때** 오므로, 말과 파일의 짝은 누른 순서 그대로다.
- **채택하지 않은 안.** (a) 받은 뒤에 에이전트에게 이름을 다시 묻기(`name_file` 도구) — 카드가 먼저 「download.pdf」로 올라왔다가 바뀌고, 마지막 누름 뒤에는 물을 턴이 없다. (b) 항상 페이지 제목 — 탭 제목은 항목을 가리지 못한다(슬라이드와 오디오가 같은 이름).

### 2. 사이트 이름이 그 파일을 말해 주는지는 모델이 판정한다

- 에이전트의 이름과 사이트의 이름이 다르면 판정(`lib/judge.js` — 다른 읽기들과 같은 판정 서버 · 빠른 모델)에 묻는다. 읽는 것: 작업 목표, 페이지 제목, 내려받으려고 누른 것, 파일 형식(바이트)과 크기, 두 이름. 보기는 `site` · `agent` 둘.
- 사이트 이름은 판정이 0.5(`SITE_BAR`) 이상 그리고 에이전트 이름보다 크게 줄 때만 남긴다. 망설이는 판정 · 판정이 오지 않을 때(6초)는 에이전트의 이름 — 에이전트가 이 파일을 위해 화면에서 읽은 이름이라 뜻이 있는 쪽이다.
- 두 이름이 같으면(한글 모아 쓰기까지) 묻지 않는다. 에이전트가 이름을 주지 않은 누름은 지금 그대로(사이트 이름, 확장자 없는 이름은 페이지 제목).
- 실제 모델(회사 게이트웨이의 빠른 모델)로 잰 10사례 × 3번: 30/30 기대한 쪽, 중앙값 1.2초 · 최대 2.7초(`server/eval/downloadNames`).
- **채택하지 않은 안.** `download`, `untitled`, `file (1)` 같은 낱말 목록 · 정규식 — 사이트마다 다르고(「export.xlsx」 · 「audio.m4a」), 뜻을 코드가 읽는 것은 이 저장소의 원칙에 어긋난다.

### 3. 확장자는 바이트로, 같은 이름은 「(2)」로

- 에이전트의 이름 뒤 확장자는 파일 앞부분의 형식 표시(`sniffExt`)가 보여 주는 것, 모르는 형식이면 사이트 이름의 확장자. 에이전트가 붙인 확장자가 그 파일의 것이면 한 번만 붙인다. 제목 안의 점(「보고서 v1.2」)은 이름이고, 빗금은 폴더가 아니라 빈칸이다.
- 카드가 올라갈 대화(다른 사람의 프로젝트 방이면 그 사람의 채팅 — `privateRoomOf`)의 파일 카드 이름 · 이 작업이 이미 쓴 이름과 같으면 「<이름> (2).<확장자>」, 「(3)」 …(`distinctName`, NFC 로 비교). 저장소 키는 UUID 라 바이트가 덮이는 일은 원래 없고, 이것은 사람이 두 카드를 하나로 읽지 않게 하는 것이다.
- #238 의 「같은 이름 = 새 판」(첨부를 고친 결과)과 다르게 간다: 브라우저가 받은 파일은 사람이 고친 판이 아니라 그때그때 사이트에서 받은 것이라, 같은 이름으로 묶으면 무엇이 언제 받은 것인지 가리기 어렵다(proposal 의 「덮지 않고 구분」).

### 4. 재생기의 「다운로드」는 카드 이름으로 — 저장소가 그 이름을 머리글에 싣는 주소로 재생

- 채팅 카드(`MediaPreview`)와 보기 화면(`MediaViewer`)의 `<audio>` · `<video>` 는 저장소 주소에 `?download=<카드 이름>` 을 붙인 주소로 재생한다(`mediaAddress`). 저장소는 그 요청에 `Content-Disposition: attachment; filename*=UTF-8''<이름>` 을 붙이고, 브라우저 자체 재생기의 「다운로드」는 그 이름으로 저장한다. 그 자리 재생은 이 머리글을 읽지 않는다.
- 재생기의 `title` 속성은 쓰지 않는다 — 브라우저가 저장 이름으로 쓰지 않는다(결정 5의 측정).
- 이 서버의 경로(메신저 공유 raw · 폴더 raw)는 이미 #238 의 `contentDisposition` 으로 이름을 싣는다 — 주소를 바꾸지 않는다. 이미 `download` 가 있는 주소 · 이름 없는 카드도 그대로.
- 주소는 카드가 가진 저장소 주소 그대로에 인자만 더한 것이다 — 새 공개 주소를 만들지 않는다(스펙 file-download 「이미 보유한 주소로만」).
- 카드의 행을 바꾸지 않으므로 이 변경 전에 들어온 오디오 카드에도 적용된다.

### 5. 브라우저가 실제로 무엇을 따르는지 재고 고른다

- Playwright(Chromium)로 브라우저 자체 재생기의 ⋮ › 「다운로드」를 실제로 누르고(재생기의 그림자 DOM 을 CDP 로 찾아 마우스로 누르거나 터치로 탭) `download.suggestedFilename()` 을 읽었다. 다른 출처의 저장소 꼴 주소(끝 `<uuid>.m4a`)에 네 가지를 견주었다.

| 재생 주소 | PC 1280(마우스) | 휴대폰 390(터치 흉내) |
|---|---|---|
| 그대로 | `<uuid>.m4a` | `<uuid>.m4a` |
| 그대로 + `title="<카드 이름>"` | `<uuid>.m4a` | `<uuid>.m4a` |
| `?download=<카드 이름>`(저장소가 `Content-Disposition` 을 붙임) | 카드 이름 | 카드 이름 |
| 둘 다 | 카드 이름 | 카드 이름 |

- 그래서 머리글(`Content-Disposition`)로 간다. 주소 끝에 이름을 싣는 길(proposal 의 다른 안)은 저장소 키가 ASCII 라 한글 이름을 실을 수 없다. 실기기 Android Chrome · iOS Safari 는 이 PC 에서 재지 못했다(Chromium 모바일 흉내만).

### 6. 휴대폰에서도 「 (2)」가 보이게 — 카드 이름의 앞부분을 자른다

- 휴대폰의 카드는 긴 이름의 끝을 잘라 「… 슬라이드 자…」로 보였고, 「 (2)」로 가른 두 카드가 똑같아 보였다. 카드 이름이 「<앞부분> (n).<확장자>」 꼴이면 앞부분만 줄이고 「 (2).pdf」는 늘 보인다(`nameParts` — 이름의 꼴로만 나눈다). 「 (n)」이 없는 이름은 예전처럼 끝을 자른다(확장자는 카드의 배지가 말함). 이름 전체는 `title` 로 보인다.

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

배포할 것은 서버 · 화면 코드와 NotebookLM 스킬 글뿐이다. 환경 변수 · k8s 값 · SQL 은 바뀌지 않는다.

## 사용자와 서버가 여러 개일 때

- 새로 지니는 상태는 작업 하나의 메모리(`task.fileNamed` · `task.dlNames`)뿐이다. 작업은 한 서버에서 돈다(브라우저 리스). 서버가 다시 뜨면 진행 중이던 누름의 이름은 잃고, 그 파일은 예전처럼 사이트 이름을 쓴다.
- 같은 이름 확인은 카드를 쓰기 직전에 그 대화의 파일 카드 이름(최신 2000개, 인덱스 `(thread_id, created_at)`)을 한 번 읽는다. 받은 파일 하나에 한 번이라 부하는 작다. 두 작업이 같은 대화에 같은 순간 같은 이름을 쓰면 둘 다 같은 이름이 될 수 있다(드묾, 카드는 둘 다 남음).
- 판정은 받은 파일 하나에 한 번(이름이 다를 때만), 6초 상한. 작업이 끝날 때 아직 이름을 정하는 파일을 기다리는 시간을 2초에서 8초로 늘렸다(그 안에 끝나면 바로 넘어감).

## Risks / Trade-offs

- **[내 PC 브라우저에서 큰 파일이 늦게 도착]** → 데스크톱 앱은 파일을 다 받은 뒤에 보내므로, 그 사이 에이전트가 다음 항목의 「다운로드」를 눌러 이름을 바꾸면 앞 파일이 뒤 이름을 가져갈 수 있다. 판정은 파일 형식을 함께 읽어 「오디오 오버뷰」라는 이름의 PDF 같은 어긋남에서는 사이트 이름을 고를 수 있다(그러면 예전 이름). 데스크톱 앱이 받기 시작 시각을 보내면 짝을 정확히 맞출 수 있다 — 다음 판.
- **[에이전트가 `file_name` 을 주지 않음]** → 예전 이름 그대로(나빠지지는 않음). 도구 설명과 NotebookLM 스킬이 언제 주는지 말한다.
- **[판정이 느림]** → 카드가 최대 6초 늦게 올라온다. 운영 빠른 모델은 1~3초였다.
- **[`?download=` 주소의 재생]** → 그 자리 재생은 `Content-Disposition` 을 읽지 않는다(Chromium · 휴대폰 흉내에서 확인). iOS Safari 는 이 PC 에서 확인하지 못했다 — 사람이 확인할 것.
- **[카드 이름이 「 (2).pdf」 앞에서 잘림]** → 넓은 화면에서도 아주 긴 이름이면 앞부분 끝에 「…」가 붙고 「 (2).pdf」가 따라온다. 「 (n)」이 없는 이름은 바뀌지 않는다.

## 결과

- **원인이 된 코드.** `click` 에 받는 파일을 말할 자리가 없었고, `keepDownloadFor` 는 확장자 있는 사이트 이름을 그대로 썼으며, 재생기는 머리글 없는 저장소 주소(끝이 UUID)로 재생했다.
- **시험.** 단위 BDN-U-01~10, 실제 모델 판정 J-01~10(×3, 30/30), Playwright F-BDN-01~05 5/5(고치기 전 코드에서 5개 모두 실패 — record.md).
- **관찰할 것.** 운영에서 실제 브라우저 에이전트가 「다운로드」를 누를 때 `file_name` 을 주는지(작업 기록 `download_name` 줄의 `by` · `judged`).
