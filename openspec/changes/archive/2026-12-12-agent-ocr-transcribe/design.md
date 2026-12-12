# ADR: 그림으로 된 PDF 는 모델이 쪽을 직접 보게 하고, 받아쓰기 키 거절은 다시 부르지 않게 한다

- 상태: 채택 · 2026-12-12 (결함 수정, 요청자 PO — 곧바로 구현, 스펙 · 설계는 구현 뒤에 씀)
- 결정 기록: 사용자 결정 2026-12-12(오케스트레이터 전달) — 그림 PDF 쪽 읽기는 이번 change 에서 작업 파드로(결정 6). 그 밖의 「위임 판단」은 구현자가 정함
- 고치는 change: `lite/litellm-models-tool-server`(같은 문제 다시 — 녹음 받아쓰기 실패)
- 스펙: `chat-file-read` 「그림으로 된 PDF 는 쪽을 그림으로 읽어 쪽마다 글로 돌려준다」(추가) · 「이 대화방에 올라온 파일은 다시 첨부하지 않아도 에이전트가 읽는다」(수정), `folder-find-open` 「문서 본문을 읽는다」(수정 — 색인 본문은 비고 에이전트 읽기는 쪽 글), `speech-to-text` 「받아쓰기 서비스가 서버의 키를 받지 않으면 다시 부르지 말라고 알린다」(추가), `agent-page-view`(새 capability) 「에이전트는 작업 공간의 PDF 쪽과 그림 파일을 그림으로 직접 본다」
- 비교 보고서: `research/compare.md`(Claude Code 와 deepagents 하네스, 같은 자료)
- PR: uengine-oss/process-gpt-lite#279 · uengine-oss/process-gpt-deepagents#21(record.md 에 둘을 묶어 적음)

## Context
2026-12-12 운영(휴대폰): 프로젝트에서 「여기서 언급된 AI 광고 자판기 시스템을 설계해 봐」라고 맡겼다. 에이전트는 계획 1단계 「자료에서 AI 광고 자판기 내용 확인」에서 멈췄다.
1. 슬라이드 PDF 13쪽이 모두 그림이었다. 샌드박스 OCR 은 한국어를 읽지 못했고(「Input Node / … 14,000」 같은 조각), 에이전트는 「그림을 직접 보는 것도 이 환경에서는 안 돼요」라고 했다.
2. 오디오 오버뷰 m4a 받아쓰기가 http-401 로 두 번 실패했다.

사용자: 「claude 모델로는 충분히 되는데 … 하네스가 랭체인 deepagents 라 그런 걸까. claude code 로는 잘 됐었는데. 어떤 툴, 스킬이 부족한지 … 가능한 스킬로 해결」.

같은 자료(그림만 든 한국어 슬라이드 PDF, 한국어 m4a)로 견준 결과(`research/compare.md`):
- Claude Code 의 Read 는 PDF 쪽을 모델에 그대로 보여 준다. deepagents 의 `read_file`은 PDF 를 `file` 블록으로 만든다. OpenAI 호환 채팅 API 는 도구 결과의 `file` 블록을 받지 않아 위생 미들웨어(`ToolContentBlockSanitizerMiddleware`)가 이를 「텍스트로 읽을 수 없는 내용 … 깨졌을 수 있습니다」로 바꾼다. 샌드박스에서는 500KB 가 넘으면 블록조차 만들지 못한다. 묶여 있는 `pdf` 스킬은 스캔 PDF 를 pytesseract 로 OCR 하라고 한다. 모델이 갈 길은 OCR 뿐이었다.
- Lite 의 `chat_file_read` · `folder_read`는 그림은 회사 모델이 읽어 글로 주지만, 그림 PDF 는 「글을 찾지 못했어요」만 돌려준다.
- 받아쓰기 401 은 도구 코드가 아니다. 운영 `/lite/api/config`의 서버 자체 시험(도구 · MCP 를 거치지 않음)이 같은 `http-401`이고, 같은 서비스 키로 채팅 모델은 답한다. LiteLLM 의 받아쓰기 모델 설정(모델별 상류 OpenAI 키 · 서비스 키의 허용 모델) 문제다. 다만 도구 답이 「잠시 뒤 다시 해 보고」라 에이전트가 다시 불렀다.

## Goals / Non-Goals
**Goals**
- 에이전트의 모델이 PDF 쪽과 그림 파일을 직접 본다(Claude Code 와 같은 경험). 어느 모델(OpenAI 호환 · Claude)에서도 요청이 거절되지 않는다.
- Lite 의 읽기 도구가 그림 PDF 에서 빈손으로 돌아오지 않는다. 에이전트가 어떤 모델이든 쪽 글을 받는다.
- OCR 은 마지막 수단. 스킬이 그 순서를 알려 준다.
- 받아쓰기 키 거절은 한 번에 알리고 다시 부르지 않는다. 운영에서 바꿀 값을 보고한다.

**Non-Goals**
- 하네스를 deepagents 에서 다른 것으로 바꾸기(proposal 범위 밖).
- 운영 LiteLLM · k8s 설정 변경(오케스트레이터가 함 — 바꿀 값은 record.md · `research/compare.md`).
- 녹음을 Claude 가 직접 듣게 하기(Claude 입력에 소리가 없다).
- 묶여 있는 `pdf` 스킬(anthropics-skills) 고치기 — 바깥 저장소의 스킬이라 그대로 두고, 우리 시스템 스킬이 순서를 정한다.

## Decisions

### 1. 쪽 그림은 도구 결과가 아니라 바로 뒤의 사용자 메시지로 (deepagents)
`core/chat/page_view.py`: `view_pages(file_path, pages)`가 쪽을 JPEG(긴 변 1568px — Claude 가 줄이지 않는 크기, 슬라이드 · A4 의 한글이 읽힘)로 그린다. 도구 결과(role tool)에는 글 한 줄만 두고, 쪽 그림은 `Command(update={"messages": [ToolMessage, HumanMessage]})`로 바로 뒤 사용자 메시지에 싣는다. deepagents 가 동영상 프레임을 싣는 방식(`read_file_media_result`)과 같고, 같은 표지를 달아 deepagents 의 거절 대체(모델 API 가 그림을 거절하면 글 안내로 바꿔 다시 보냄)도 그대로 받는다.

**선택하지 않은 안:**
- 도구 결과에 그림 블록을 싣기 — Claude 는 받지만 OpenAI 호환 API 는 role tool 의 그림을 거절한다. 운영은 12-07 · 12-08 에 기본 모델을 OpenAI ↔ Claude 로 바꿨다. 한 번 거절되면 그 메시지가 대화 상태에 남아 방이 계속 400 으로 실패한다(위생 미들웨어가 생긴 까닭).
- PDF 를 `file` 블록 그대로 모델에 보내기 — Claude 는 PDF 를 읽지만 OpenAI 호환 도구 결과는 받지 않는다. 쪽 수 · 해상도를 우리가 정할 수도 없다.
- 스킬만으로(execute 로 쪽을 PNG 로 굽고 read_file 로 열게) — 그림이 도구 결과로 가는 위 문제가 그대로이고, 500KB 한도에 걸린다. 스킬은 순서를 알려 주고, 그림을 옮기는 일은 하네스가 해야 한다.

### 2. `read_file`로 연 PDF · 그림도 같은 길 (deepagents `PageViewMiddleware`)
모델은 늘 `read_file`로 먼저 연다(운영 기록도 그랬다). `wrap_tool_call`이 `read_file`의 대상이 PDF · 그림이면 `view_pages`와 같은 결과를 돌려준다. 같은 미들웨어의 `wrap_model_call`은 쪽 그림 메시지를 그 도구 결과 묶음 뒤로 옮기고(한 응답에 도구를 여럿 부른 경우), 모델 요청에는 최근 20쪽의 그림만 싣는다(앞의 것은 「앞에서 보았다 — 다시 보려면 view_pages(…)」 글). 대화 상태는 바꾸지 않는다.

**선택하지 않은 안:** `read_file`은 두고 `view_pages`만 — 모델이 `read_file`의 안내를 보고 `view_pages`를 부르는 한 단계가 늘고, 안내를 놓치면 다시 OCR 로 간다.

### 3. Lite 의 읽기 도구는 그림 PDF 의 쪽을 회사 모델이 글로 옮긴다
`server/lib/pdfPages.js`(작업 파드에서 — 결정 6): `chat_file_read` · `folder_read`가 읽은 PDF 의 글이 쪽당 10글자 미만이면 poppler `pdftoppm`(서버 이미지에 `pdftotext`와 함께 있음)으로 쪽을 그려 회사 모델에 4쪽씩(쪽 머리 「[n쪽]」과 함께), 3묶음까지 동시에 묻는다. 그림을 읽는 방식(`LOOK`)과 같은 규칙이다. 결과는 글이라 에이전트의 모델과 무관하다. 한 번에 20쪽, 200초 안, 못 읽은 쪽은 `missing_pages`, 나머지는 `more`.

**선택하지 않은 안:**
- Lite 가 PDF 를 그대로 모델의 `file` 입력으로 보내기 — 한 번의 호출로 끝나지만 회사 모델(LiteLLM 뒤)이 PDF 입력을 받는지에 달려 있다(frentis 등은 받지 않음). 그림 입력은 그림 읽기에서 이미 쓰고 있다.
- Lite 는 손대지 않고 deepagents 만 — 운영 기록의 첫걸음은 Lite 도구였고 「글을 찾지 못했어요」가 OCR 로 가는 출발점이었다. 프로젝트 지식 · 대화방 파일은 Lite 가 가지고 있다.
- 쪽마다 한 번씩 묻기 — 13쪽이면 13번이다. 4쪽씩이면 4번.

### 4. 받아쓰기 키 거절은 `key_refused` · `retry: false`
시도한 모든 모델(첫 모델, 대체 모델)이 401 · 403 이면 키 거절로 본다. 한쪽이라도 시간 초과 · 5xx 면 지금처럼 `failed`다(일시적일 수 있음). 답에 `retry: false`를 싣고(`publicError`가 넘김), 도구 설명 · 스킬에 「retry: false 면 다시 부르지 마라」를 적는다.

**선택하지 않은 안:** 서버 자체 시험 결과(`/api/config transcribe`)가 `http-401`이면 부르기 전에 바로 거절 — 시험은 1분 · 10분 간격이라 키를 고친 직후에도 거절할 수 있다. 실제 호출은 206ms 안에 401 로 끝나므로 아낄 것이 없다.

### 5. 스킬 `media-reading` (deepagents 시스템 스킬, 모든 회사)
그림 PDF · 사진 · 녹음을 읽을 때의 순서: 글 꺼내기 → 비면 `view_pages`(20쪽씩, 읽은 것은 쪽 번호와 메모) → OCR 은 마지막(한국어 데이터부터) · 녹음은 `transcribe_audio`, `retry: false`면 다시 부르지 않고 사람에게 전한 뒤 할 수 있는 일은 계속. 묶여 있는 `pdf` 스킬의 「OCR on scanned PDFs」보다 먼저 이 스킬이 고르도록 설명에 「OCR · 음성 모델 설치 전에 반드시」를 적었다.

### 6. 그림 PDF 쪽 읽기는 작업 파드의 일거리다 (사용자 결정 2026-12-12)
처음 구현은 앱 서버 파드에서 쪽을 그리고 모델을 불렀다(받아쓰기와 같은 자리). spec-check 가 헌법(문서 변환 · 오래 걸리는 일은 앱 서버 밖, 사람별 · 회사별 · 전체 상한과 줄)에 비춰 물었고, 사용자는 「이번 change 에서 작업 파드로 — 상태는 공유 저장소, 무거운 일은 KEDA 작업 파드 + 웜 풀, 임대」를 골랐다.

- **일거리**(`server/lib/pdfPageJobs.js`, 운영 SQL `server/sql/086_pdf_page_jobs.sql`): 앱 서버는 PDF 사본을 비공개 저장소(`jobs/pdf-pages/<회사>/<id>.pdf`)에 두고 `pro_pdf_page_jobs`에 queued 행을 넣은 뒤, 그 행을 0.5초마다 보며 200초까지 기다린다. 끝나지 않으면 `pending`과 「다시 부르면 결과를」 — 같은 읽기(사람 · 파일 내용 · 쪽 범위의 해시)는 한 일거리이고, 끝난 결과는 30분 동안 다시 쓴다.
- **작업 파드**(`server/workers/pdfPages.js` — 서버와 같은 이미지, HTTP 없음): `for update skip locked`로 한 번에 하나씩 집고(전체 claim 잠금 `pg_advisory_xact_lock` 안에서 회사의 running 수를 세어 회사 상한을 지킴), 임대 90초를 잡아 30초마다 늘린다. 그 사람의 회사 · 언어로(`asUser` · `withLang`) `readPdfPages`를 돌려 결과를 행에 쓰고 PDF 사본을 지운다. 임대가 끝난 running 은 한 번 더 집고, 두 번 끝나면 sweep 이 `lease`로 실패시킨다. 30분 동안 아무도 집지 않은 queued 는 `no-worker`.
- **늘고 줄기**: KEDA ScaledObject 의 postgresql 트리거가 열린 일거리(queued + running)를 세어 작업 파드를 1~5개로 맞춘다(최소 1 — 웜 풀, 파드당 2개). 매니페스트는 `k8s/process-gpt-lite-pdf-worker.yaml`(오케스트레이터가 process-gpt-k8s 초안 PR 로).
- **상한과 줄**: 한 사람 2개(줄 + 진행 중) · 줄 전체 50개는 넣을 때 바로 `busy`(30초), 회사 4개는 집을 때(넘는 것은 줄에서 기다림), 파드 하나 2개는 지킴이(`lib/slots.js` — 받아쓰기와 같은 모듈).
- **앱 서버와 한 대 설치**: 운영 앱 서버는 `PRO_PDF_PAGES_WORKER=off`로 집지 않는다. Docker 설치 · 개발 서버 · 시험 스택은 기본 on 이라 서버 프로세스가 같은 일거리를 집는다 — 코드 길은 하나다.

Lite 에는 Redis 일거리 줄이 없다. 여러 서버가 함께 나누는 일은 Postgres 행 + `for update skip locked` + 임대 + claim 잠금으로 해 왔고(`lib/driveSyncWorker.js` · `lib/agenda/fire.js`), 플랫폼의 작업 파드는 KEDA 의 postgresql 트리거로 늘린다(process-gpt-k8s `keda/keda-scaled-objects.yaml` — 브라우저 작업). 그 둘을 그대로 다시 썼다.

**선택하지 않은 안:**
- 앱 서버에서 그대로(처음 구현) — 헌법의 작업 파드 원칙과 회사별 상한 · 줄이 없다(사용자가 고르지 않음).
- Redis 줄을 새로 — Lite 에 없는 의존(운영 · Docker 설치 모두 새 서비스)을 들이고, 상태가 DB 와 둘로 나뉜다. Postgres 행이면 KEDA 가 바로 센다.
- 앱 서버가 결과를 스트림으로 — MCP 도구 답은 한 번에 가는 글이라 기다림(폴링)과 「다시 부르면」으로 충분하다.

## 재사용한 것
- deepagents: `read_file_media_result` 표지와 그 처리(도구 결과 뒤로 옮김 · 거절 대체), `core/skills/tools.py`의 샌드박스(`_current_sandbox`) · `_in_workspace_scope`, PyMuPDF(이미 의존성), `validate_path`.
- Lite: `chatFileRead.js`의 그림 읽기 규칙(LOOK) · 한도, `folders/indexer.js extract`(pdftotext · pdfinfo), `llm.js chat`, `lib/meetings/transcribe.js`의 실패 코드(`http-<상태>`) · `charErrorRate`(평가), `mcp/models.js publicError`.
- 동시 실행 상한: 받아쓰기에 있던 것을 `lib/slots.js` 로 꺼내 두 도구가 함께 쓴다(두 번째 구현을 만들지 않음). `routes/folders.js` 의 올리기 상한은 열쇠(폴더 하나에 하나)가 더 있어 그대로 두었다.
- 일거리 · 작업 파드: `lib/driveSyncWorker.js`의 행 집기(`for update skip locked` · 임대 · claim 잠금), `lib/privateStore.js`(비공개 버킷), `lib/lang.js asUser`(그 사람의 회사 · 언어 · 키), process-gpt-k8s 의 KEDA postgresql 트리거와 TriggerAuthentication `supabase-postgres-auth`.

## 그림

### 구조

```mermaid
classDiagram
  direction TB
  class page_view["deepagents core/chat/page_view.py"] {
    <<module>>
    +view_pages(file_path, pages) Command
    +render_pages(data, path, pages) Rendered
    +page_command(r) ToolMessage + HumanMessage
    +keep_recent_pages(messages) messages
    +place_after_tool_results(messages) messages
    MAX_PAGES 20, KEEP_PAGES 20, LONG_SIDE 1568
  }
  class PageViewMiddleware {
    <<middleware>>
    +wrap_tool_call() read_file 의 PDF · 그림
    +wrap_model_call() 위치 · 최근 20쪽
  }
  class Sanitizer["ToolContentBlockSanitizerMiddleware"] {
    PDF file 블록 → view_pages 안내
  }
  class skill["system-skills media-reading"] {
    <<SKILL.md>>
  }
  class pdfPages["Lite lib/pdfPages.js"] {
    <<module>>
    +picturePdf(text, pages) bool
    +pickPages(spec, total) pages
    +readPdfPages(buf, total, pages, why) text
    PDF_PAGES max 20, perAsk 4, atOnce 3, callMs 200s
  }
  class pdfPageJobs["Lite lib/pdfPageJobs.js"] {
    <<module>>
    +readPdfPagesQueued(buf, total, pages, why, who) text or pending
    +enqueue() job · busy
    +claim(tenants) job
    +runJob(job) done or failed
    +sweep()
    +startPdfPageWorker()
  }
  class worker["Lite workers/pdfPages.js"] {
    <<work pod entry>>
    KEDA 1~5, 파드당 2
  }
  class jobs["pro_pdf_page_jobs (sql/086)"] {
    <<table>>
    queued, running, done, failed
    lease_until, attempts, result
  }
  class chatFileRead["Lite lib/chatFileRead.js"] {
    +readChatFile(user, name, why, pages)
  }
  class folders["Lite mcp/folders.js"] {
    folder_read(folder, path, pages)
    +pdfPagesOf(buf, o)
  }
  class speechFile["Lite lib/speechFile.js"] {
    +keyRefused(code, first) bool
    key_refused · retry false
  }
  page_view <-- PageViewMiddleware
  PageViewMiddleware ..> Sanitizer : 앞에 둔다
  skill ..> page_view : view_pages 를 가리킴
  chatFileRead --> pdfPageJobs : 그림 PDF
  folders --> pdfPageJobs : 그림 PDF
  pdfPageJobs --> jobs : 넣기 · 기다리기 · 집기
  worker --> pdfPageJobs : 작업 파드
  pdfPageJobs --> pdfPages : runJob
```

### 흐름 — 그림 PDF

```mermaid
sequenceDiagram
  autonumber
  participant M as 에이전트의 모델
  participant D as deepagents
  participant SB as 샌드박스 /workspace
  participant L as Lite 앱 서버 pgpt-folders
  participant Q as pro_pdf_page_jobs
  participant W as 작업 파드
  participant CM as 회사 모델(LiteLLM)
  M->>L: chat_file_read(name, why, pages?)
  L->>L: pdftotext — 쪽당 10글자 미만?
  alt 그림 PDF
    L->>Q: 일거리 넣기(사람 줄 · 줄 전체 넘으면 busy) + PDF 사본(비공개 버킷)
    W->>Q: for update skip locked 로 집기(회사 상한) · 임대 90초
    W->>W: pdftoppm 쪽 JPEG 1568
    loop 4쪽씩, 3묶음 동시
      W->>CM: [n쪽] + 그림들 (LOOK, 그 사람의 회사 · 언어)
      CM-->>W: 쪽마다 옮긴 글
    end
    W->>Q: done + 결과, 사본 지움
    L->>Q: 0.5초마다 보기(200초까지)
    L-->>M: text · read_pages · more · missing_pages (200초 넘으면 pending — 다시 부르면 남은 결과)
  else 글 있음
    L-->>M: 추출한 글
  end
  opt 작업 공간에 받은 PDF · 그림
    M->>D: read_file 또는 view_pages(path, pages)
    D->>SB: download_files(path)
    D->>D: PyMuPDF 쪽 JPEG 1568, 20쪽까지
    D-->>M: 도구 결과(글) + 사용자 메시지(쪽 그림)
  end
```

### 흐름 — 받아쓰기 키 거절

```mermaid
sequenceDiagram
  autonumber
  participant M as 에이전트의 모델
  participant MS as Lite /mcp/models
  participant LL as LiteLLM /audio/transcriptions
  M->>MS: transcribe_audio(file)
  MS->>LL: gpt-4o-mini-transcribe
  LL-->>MS: 401
  MS->>LL: whisper-1
  LL-->>MS: 401
  MS-->>M: isError · key_refused · retry false · 「다시 불러도 같아요 — 관리자가 키를」
  Note over M: 다시 부르지 않음 — 사람에게 전하고 자료(PDF)로 계속
```

### 배포

```mermaid
flowchart TB
  subgraph lite["Lite 앱 서버 파드 (PRO_PDF_PAGES_WORKER=off)"]
    cfr["chat_file_read · folder_read<br/>일거리 넣고 기다림"]
    mm["/mcp/models transcribe_audio"]
  end
  subgraph wp["작업 파드 process-gpt-lite-pdf-worker (KEDA 1~5)"]
    pp["workers/pdfPages.js → lib/pdfPages.js<br/>poppler pdftoppm(같은 이미지)"]
  end
  subgraph db["공유 저장소"]
    jq[("pro_pdf_page_jobs")]
    pv2[("비공개 버킷 jobs/pdf-pages")]
  end
  keda["KEDA postgresql 트리거<br/>queued + running"]
  subgraph da["deepagents 파드 · 대화별 실행 파드"]
    pv["view_pages · PageViewMiddleware<br/>PyMuPDF(이미 의존성)"]
    sk["시스템 스킬 media-reading"]
  end
  subgraph sbx["샌드박스(docker)"]
    ws[("/workspace")]
  end
  subgraph llm["litellm-proxy"]
    chat["채팅 모델(그림 입력)"]
    stt["gpt-4o-mini-transcribe · whisper-1<br/>(운영 설정: 모델별 OpenAI 키 · 서비스 키 허용 목록)"]
  end
  cfr --> jq
  cfr --> pv2
  pp --> jq
  pp --> pv2
  pp --> chat
  keda -.-> jq
  keda -.-> wp
  mm --> stt
  pv --> ws
```

## 여러 사용자 · 여러 대일 때
- 상태는 공유 저장소에만: 일거리 · 결과는 `pro_pdf_page_jobs`, PDF 사본은 비공개 버킷. 어느 앱 서버가 넣고 어느 작업 파드가 집어도 같고, 작업 파드의 임시 폴더(`pro-pdfpages-`)는 끝나면 지운다. 파드가 사라지면 임대가 끝난 뒤 다른 파드가 다시 집는다(결정 6). deepagents 는 그 실행의 샌드박스에서 읽고 메모리에서 그린다.
- 비용 · 부하: 한 일거리에 회사 모델 최대 5번(20쪽 ÷ 4), 동시 3번. 글이 거의 없는 PDF 에서만 한다. 한 사람 2개 · 줄 전체 50개(넣을 때 busy), 회사 4개(집을 때 — 줄에서 기다림), 작업 파드 하나 2개(지킴이), 작업 파드 1~5개(KEDA) — 그래서 전체로는 많아야 10개가 동시에 읽는다. 같은 읽기는 한 일거리이고 결과를 30분 다시 쓴다.
- deepagents 의 쪽 그림은 대화 상태(체크포인트)에 남는다(20쪽 ≈ 1~2MB). 모델 요청에는 최근 20쪽만 간다. 체크포인트가 커지면 deepagents 의 `offload_binary_content`(지금 꺼짐)를 켠다.

## Risks / Trade-offs
- [작업 파드가 하나도 없음(배포 순서)] 앱 서버를 off 로 바꾸기 전에 작업 파드가 떠 있어야 한다. 없으면 일거리는 30분 뒤 `no-worker`로 끝나고 답은 「글을 찾지 못했어요」 + `view_pages` 안내다. 작업 파드 없이 Lite 이미지만 나가면 앱 서버(기본 on)가 집는다.
- [KEDA 가 없는 클러스터] ScaledObject 없이 replicas 1 로 둔다(웜 풀 1, 늘리기는 손으로) — 매니페스트 파일에 적었다.
- [쪽당 10글자 기준] 글이 아주 적은 진짜 글 PDF(서명 한 줄 등)도 그림으로 읽는다 → 모델 호출이 한 번 늘 뿐 결과는 맞다.
- [회사 모델이 그림을 읽지 못함(frentis 등)] Lite 의 쪽 읽기는 빈손 → 지금처럼 `no_text`와 `view_pages` 안내. deepagents 쪽은 에이전트의 모델에 달려 있다(운영 Claude Opus 5.5 는 읽는다).
- [모델 API 가 사용자 메시지의 그림도 거절] deepagents 의 거절 대체가 글 안내로 바꿔 다시 보낸다.
- [받아쓰기 운영 설정] 코드로 고칠 수 없다 — 운영 값을 바꿔야 녹음이 받아써진다(record.md 「운영 반영」).

## 결과
에이전트는 그림 PDF 의 쪽을 직접 보거나(작업 공간), Lite 도구에서 쪽 글을 받는다. 받아쓰기 키 거절은 한 번에 알리고 다시 부르지 않는다. 지켜볼 것: `[pdf-pages]` 로그(쪽 수 · 호출 수 · 시간), deepagents `[page-view]` 로그, `transcribe_audio`의 `key_refused` 수, 운영 `/lite/api/config transcribe.ok`, 샌드박스의 `tesseract` 설치 흔적이 사라지는지.
