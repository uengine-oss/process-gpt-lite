# ADR: 웹 조사 답의 근거는 브라우저 에이전트가 고르고, 서버는 화면 일부를 잘라 출처를 붙이며, 답은 요약 · 항목 카드 · 참고 자료로 그린다 · 물결표 하나는 범위 표시

- 상태: 제안 · 2026-12-09
- 결정 기록: 별도 기록 없음. 오케스트레이터가 위임한 판단은 아래 결정 1~7이다(카드 개수 · 사진 수 · 산출물에 넣지 않음 포함 — proposal 「위임 판단」).
- 스펙: `openspec/specs/web-answer-evidence`(새 기능) 「브라우저 작업은 조사하면서 답에 쓸 근거를 남긴다」 · 「조사형 답은 요약 · 항목 카드 · 참고 자료로 보인다」 · 「출처는 실제로 연 페이지만이다」, `openspec/specs/markdown-rendering` 「물결표 하나는 범위 표시이고, 취소선은 물결표 두 개만이다」
- 설계 노트: 이 문서
- PR: uengine-oss/process-gpt-lite(초안, feat/web-answer-evidence)

## Context

**2026-12-09** 사용자 PC 화면 녹화(39초)와 「일반화하여 작업해야함.」: 운영 Lite 채팅에서 「YTN 뉴스퀘어 근처에 점심 먹을만한곳」을 물었다. 에이전트가 브라우저 작업으로 카카오맵을 읽었고(작업 카드에 가게 사진 · 메뉴가 보임), 답 「뉴스퀘어 근처 점심 추천」은 글과 목록뿐이었다. 사용자: 「… 여기에서 스크랩한 이런 정보들, 메뉴들의 일부를 여기 좀 보여준다든지, 전체적으로 뭔가 요약을 하고 레퍼런스도 좀 있고 … 지금은 너무 평면적인 결과만 나왔거든.」 답 안의 「11~20시에만 열고, 걸어서 4~5분」은 취소선으로 그려져 있었다.

코드로 확인한 경로(예상과 다른 점은 굵게):

- **답을 쓰는 쪽은 브라우저가 아니다.** 녹화의 흐름(「새 주제 · … json 0.95」 → 작업 카드 「이 작업은 공개 페이지를 읽기만 해요」 → 「계획 4/4」 → 문서 카드)은 에이전트(deepagents)가 턴 도중 `browser_task`(MCP, `lib/agentBrowser.js`)를 부르고 그 결과를 읽어 답을 쓰는 경로다. Lite 가 직접 처리하는 브라우저 턴(`lib/agent.js` `startBrowserTurn` → `postBrowserResult`)도 있다. 두 경로 모두 결과는 **글자(summary · notes · page_text)뿐**이었다.
- **브라우저 에이전트는 화면을 이미 보고 있다.** 매 턴 화면 사진(JPEG)과 번호 붙은 요소 목록을 받는다(`drive`). 가게 사진 · 메뉴판 · 평점은 모델이 본 화면에 있었지만, 남길 자리는 `note`(글) 하나뿐이었다.
- **출처 주소는 서버가 안다.** 매 턴 `snap.url` 을 읽는다. 하지만 어떤 페이지를 열었는지 모아 두지 않았다.
- **물결표.** marked(GFM)는 `~글~`(하나)도 취소선으로 읽는다(`del` 토크나이저가 같은 길이의 물결표 짝이면 하나든 둘이든 받음). 한 줄에 범위가 두 번이면 그 사이가 지워진다. 렌더러는 `src/safeMarkdown.js`(답 · 문서 미리 보기 등 16곳) · `src/components/context/gradeKit.js`(공개 등급 화면) 두 곳이고, 메신저 · Home 알림은 Markdown 을 그리지 않는다(`noticeText` 는 표시를 걷어 낸 글자).

**재현.** 이 change 의 Playwright `F-WAE-01~06` 를 고치기 전 코드(origin/main 5804c1ee 사본)에서 그대로 돌렸다 — 답은 글뿐이고 「11~20시 … 4~5분」 사이가 `<del>` 이었다(record.md 「고치기 전 재현」).

## Goals / Non-Goals

**Goals:**
- 조사형 답 = 한눈 요약(답 글) + 항목 카드(사진 · 값 · 근거 한 줄 · 출처 링크) + 참고 자료(연 페이지). 맛집만이 아니라 브라우저로 조사한 답 모두.
- 무엇을 남길지는 모델이 고른다. 서버 코드는 사람 말이나 페이지의 뜻을 정규식 · 낱말로 읽지 않는다.
- 출처는 실제로 연 페이지만, 화면에 없던 값은 표시.
- 사진은 화면의 작은 일부, 답 안에만(산출물 아님). 큰 얼굴 · 개인 연락처는 남기지 않게.
- 범위 표시 「~」는 글자 그대로, 취소선은 `~~` 만.
- 근거 모으기가 늘리는 시간 · 모델 호출을 잰다.

**Non-Goals:**
- 브라우저를 쓰지 않은 답(모델 지식만), 근거 카드를 PDF · 슬라이드로 내보내기(proposal 「범위 밖」).
- 사람 PC 의 브라우저(데스크톱 앱)에서 그림 자르기 — 데스크톱 새 판이 필요하다(값 · 출처는 남김).
- deepagents 쪽 코드 변경 — 에이전트에게는 도구 결과의 안내(`evidence_note`)로 알린다.

## Decisions

### 1. 근거는 브라우저 에이전트가 `keep_evidence` 로 고른다 — 한 번에 같은 페이지의 여러 항목

- 도구: `keep_evidence({ items: [{ title, values: [{label, text}], note, i | box }] })`. 설명과 시스템 지시(`EVIDENCE_RULE`)는 「찾기 · 비교 · 추천 · 확인하는 목표라면 답이 기대는 몇 항목(6개까지)을 페이지가 보일 때 남겨라, 값은 페이지 그대로」라고만 말한다. 조사인지 · 무엇이 근거인지는 모델 판단이다.
- 한 호출에 여러 항목: 한 턴에 도구 하나라는 규칙(`drive`)에서, 항목마다 한 턴을 쓰면 식당 세 곳에 세 턴(화면 사진 · 모델 호출 세 번)이 든다. 같은 페이지의 항목은 한 번에 남긴다.
- 남긴 항목은 메모(`task.notes`)에도 한 줄씩 들어간다 — `note` 를 따로 부를 필요가 없고, 작업 요약 · 이어 하기(`earlierNote`)가 그대로 쓴다.
- 새 항목을 더한 호출만 진척으로 센다(`task.keptNew` — 바꾸기만 한 호출이 거듭되면 같은 화면에서 다섯 번 멈추는 규칙이 본다). 같은 페이지 · 같은 이름은 바꾸기, 한 페이지에서 세 번까지(`EVIDENCE.callsPerPage`) — 실제 모델 3회차에서 그림을 얻으려고 같은 페이지에서 `keep_evidence` 를 18번 거듭 부른 것을 보고 더했다. 실행 기록 「답의 근거 N개 남기기 (호스트)」 · 작업 기록 `evidence` 줄.
- **채택하지 않은 안.** (a) 작업이 끝난 뒤 따로 모델에게 「무엇이 근거였나」 묻기 — 그때는 화면이 이미 지나가 사진을 자를 수 없다. (b) 서버가 페이지 구조(카드 · 표)를 찾아 자동으로 자르기 — 무엇이 근거인지를 코드가 정하게 되고, 사이트마다 다르다.

### 2. 자르기는 서버가 한다 — 요소의 상자 또는 화면 사진의 비율, 크기 상한

- 영역: `i`(번호 붙은 요소 — 화면으로 스크롤 후 `boundingBox`) 또는 `box`(그 턴의 화면 사진에 대한 비율 [왼쪽, 위, 너비, 높이]; 1.5보다 큰 수는 픽셀로 읽음). 사진 · 메뉴판 · 표처럼 번호가 없는 것은 `box`.
- `clipOf`(순수 함수): 화면에 걸친 부분이 8px 미만이면 없음 → 6px 여백 → 320×160 보다 작으면 가운데를 중심으로 둘레까지 키움(실제 모델 1회차의 44×28 · 312×29 그림은 아무것도 말하지 못했다 · 위키백과의 글자 링크는 높이 17px) → 화면 안으로 자름 → 너비 960 · 높이 420 상한(넓으면 가운데, 길면 위쪽 — 카드의 사진과 이름이 위에 있음) → 화면 넓이의 40% 상한. 너비 상한 960 은 표의 한 줄(왼쪽 메뉴 이름 · 오른쪽 값)이 잘리지 않게 고른 값이다(처음 560 으로 하니 메뉴판의 이름과 값이 둘 다 잘렸다).
- 한 번에 여러 항목이면 `box` 항목을 먼저 자른다 — `i` 항목은 요소를 화면으로 스크롤하므로, 그 뒤에는 화면 사진의 비율이 맞지 않는다.
- `ServerDriver.clipShot`(이 서버의 Chromium): `page.screenshot({ clip, type: 'jpeg', quality: 62 })` — 비밀번호 칸은 모델 사진과 같이 칠한다. 90KB 를 넘으면 품질 42 로 한 번 더, 그래도 넘으면 그림 없이.
- 사람 PC 의 브라우저(`RemoteDriver`)는 `clipShot` 이 없다 → 그림 없이 값 · 출처만 남기고 모델에게 그렇다고 알린다. 녹화의 운영 작업은 「공개 페이지를 읽기만」 하는 에이전트 작업이라 서버 브라우저에서 돈다.

### 3. 출처 · 값 확인은 서버가 — 글자 대조만

- 항목의 출처 = 남길 때 화면의 페이지(`shown(url)` — 토큰은 가림, 제목). 모델은 주소를 주지 않는다.
- 참고 자료 = 매 턴 읽은 페이지(`WE.visit` — http · https, 같은 주소 한 번, 20개까지)에서 근거가 나온 페이지를 앞에, 나머지를 연 순서대로 8개(`sourcesOf`).
- 값 확인 `seenOn`: 그 페이지의 글(모델이 읽은 스냅숏 글 — 화면의 틀(iframe) 글 포함 — 과 페이지 전체의 `innerText`, 입력 칸의 값은 빼고)에 같은 글자가 있는가 — NFKC · 소문자 · 공백 제거 후 포함. 뜻을 읽지 않는다(「도보 4분」을 「걸어서 4분」으로 바꿔 쓴 것도 「없음」이다). 없으면 지우지 않고 `seen: false` → 카드에 「출처에 없음」, 에이전트에게 「(not found on the page)」 · 사실로 쓰지 말라는 안내.
- **판단 기준(「근거 없음」 표시 또는 빼기).** 빼지 않고 표시한다: 그림 속에만 있는 값(메뉴판이 그림인 가게)이 글에서 안 보일 수 있고, 사람이 그림과 대조해 판단할 수 있다. 빼면 그 근거 자체가 사라진다.

### 4. 답 모양 — 답 글은 요약, 근거는 메시지의 `content.evidence`

- 결과 → 에이전트: `resultShape` 에 `evidence`(그림 없이: id · 이름 · 「라벨: 값」 · note · source · picture), `sources`, `evidence_note`(「카드가 이름 · 값 · 그림 · 링크를 보여 준다. 답은 짧은 요약부터, 값 · 주소를 다시 늘어놓지 말 것, 출처에 없는 값은 사실처럼 말하지 말 것」). Process GPT 본판 채팅에서 부른 작업(`classic`)에는 붙이지 않는다(Lite 답이 없음).
- 결과 → 답: 에이전트 턴의 최종 메시지에 `evidence = { items, sources }` 를 붙인다(`AB.evidenceOfTurn`). 대상은 그 턴이 시작한 작업, 또는 같은 대화에서 턴 시작 뒤 결과를 받은 작업(이어 하기 · `browser_task_wait`). 한 작업은 답 하나에만(`evidenceShown`). 묻는 답 · 멈춘 답 · 대체된 답에는 붙이지 않는다. Lite 의 브라우저 턴 결과(`postBrowserResult`)에도 붙인다.
- 화면 `EvidenceCards.vue`: 답 글 아래 「근거 · N개 · M곳에서」 → 카드(그림 버튼 → `MediaViewer` — blob 주소, 이름 · 값 · 「출처에 없음」 · note · 출처 링크) → 「참고 자료」. 글자만(HTML 없음), 링크는 `safeHref` 를 지난 웹 주소만, 새 탭. 카드가 있으면 그 답의 링크 미리보기는 그리지 않는다(출처와 겹침). 문서 카드 답은 카드 아래에.
- 근거가 없으면 `evidence` 를 붙이지 않는다 — 참고 자료만 있는 답도 만들지 않는다(NotebookLM 에 파일을 올린 작업에 「참고 자료」가 붙지 않게).
- **위임 판단 — 카드 개수 · 사진.** 작업 하나 6개, 답 하나 8개(작업 둘 이상), 항목당 사진 1장, 답 하나의 사진 합 약 480KB(base64; 넘으면 뒤 항목은 그림 없이). 작업 카드에 이미 마지막 화면 `shot` 을 base64 로 두는 것과 같은 방식 — 별도 저장소 · 접근 확인 경로 없이 그 메시지를 볼 수 있는 사람만 본다.
- **위임 판단 — 산출물에 넣지 않음.** 그림은 답 메시지 안에만. 파일 카드 · 산출물 목록 · 폴더로 가지 않는다(산출물 목록이 사진으로 넘치지 않게).

### 5. 사진 · 개인정보

- 모델 지시: 도구 설명에 「사람의 얼굴이 크게 나온 부분, 개인 연락처(개인 전화번호 · 메일 주소)가 든 부분은 남기지 말 것」.
- 서버 상한: 화면 넓이의 40%, 960×420, 90KB — 페이지 전체 사진이 남지 않는다. 비밀번호 칸은 칠한다.
- 남의 사이트 사진은 작은 미리 보기로, 출처 링크와 함께만 보인다.

### 6. 물결표 — 취소선은 `~~` 만

- `src/markdownCjk.js` 에 `doubleTildeOnly`(marked 의 `del` 토크나이저 덮기): `~~` 로 시작하면 `false`(marked 자신의 규칙이 읽음), 아니면 `undefined`(취소선 아님 → 글자 규칙이 물결표를 그대로). `installCjkMarkdown` 이 함께 넣으므로 `safeMarkdown` 의 두 인스턴스와 전역 marked 에 들어가고, `gradeKit.js` 의 인스턴스에도 넣었다.
- 메신저(`RoomMessage.vue`)와 Home 알림(`noticeText`)은 Markdown 을 그리지 않는다 — 바꿀 것이 없다.

### 7. 시간 · 비용과 끄기

- 근거 모으기는 동작을 더한다(한 호출에 같은 페이지의 여러 항목 — 결정 1). 실제 모델로 같은 조사를 켬 · 끔 두 번 재서 record.md 에 적었다(F-WAE-07).
- `PRO_BROWSER_EVIDENCE=0` 이면 도구를 주지 않는다(`toolsOf(task)`) — 모델 비용이 문제가 되면 운영에서 끌 수 있다.

## 구성

```mermaid
classDiagram
  class WebEvidence["lib/webEvidence.js"] {
    EVIDENCE · PIC
    cleanItem(x)
    clipOf(rect, box, view)
    seenOn(value, pageText)
    visit(pages, page)
    sourcesOf(pages, items)
    toAgent(items) · AGENT_NOTE()
    forAnswer(results)
  }
  class Browser["lib/browser.js"] {
    TOOLS keep_evidence · toolsOf(task)
    drive() — task.pages
    keepEvidence(s, task, a)
    runBrowserTaskNow() — result.evidence · sources
  }
  class PageDriver["lib/browserServer.js PageDriver"] {
    clipShot(i, box) JPEG
  }
  class AgentBrowser["lib/agentBrowser.js"] {
    resultShape(rec) evidence · evidence_note
    markDelivered(rec) deliveredAt
    evidenceOfTurn(userId, turn, conv, since)
  }
  class Agent["lib/agent.js"] {
    delegate() 최종 답 content.evidence
    postBrowserResult(r) content.evidence
  }
  class EvidenceCards["src/components/EvidenceCards.vue"] {
    카드 · 사진 보기 · 참고 자료
  }
  class Markdown["src/markdownCjk.js"] {
    doubleTildeOnly
    installCjkMarkdown()
  }
  Browser --> WebEvidence
  Browser --> PageDriver : clipShot
  PageDriver --> WebEvidence : clipOf
  AgentBrowser --> WebEvidence
  Agent --> AgentBrowser : evidenceOfTurn
  Agent --> WebEvidence : forAnswer
  EvidenceCards ..> Agent : message.content.evidence
  Markdown <.. EvidenceCards : (답 글은 safeMarkdown)
```

## 흐름

```mermaid
sequenceDiagram
  autonumber
  participant P as 사람(윤가람)
  participant L as Lite 서버(agent.js)
  participant D as 에이전트(deepagents)
  participant AB as agentBrowser.js
  participant B as 브라우저 에이전트(browser.js)
  participant C as Chromium(PageDriver)
  P->>L: 「사무실 근처 점심 추천해 줘」
  L->>D: /chat/stream
  D->>AB: browser_task(goal, start_url)
  AB->>B: runBrowserTask
  loop 매 턴
    B->>C: look() · shot()
    B->>B: WE.visit(task.pages, 페이지)
    B->>B: 모델이 도구 하나를 고름
  end
  B->>C: keep_evidence → clipShot(i | box)
  C-->>B: JPEG(화면 일부)
  B->>B: seenOn(값, 페이지 글) · 출처 = 지금 페이지
  B-->>AB: result { summary, notes, evidence(그림), sources }
  AB-->>D: resultShape — evidence(그림 없이) · evidence_note
  AB->>AB: markDelivered → deliveredAt
  D-->>L: 답 글(짧은 요약)
  L->>AB: evidenceOfTurn(사람, 턴, 대화, 시작 시각)
  AB-->>L: { items(그림), sources }
  L->>P: 메시지 { text, evidence }
  P->>P: EvidenceCards — 요약 · 카드 · 참고 자료
```

## 설계와 달라진 것 · 새로 정한 것

| 처음 생각 | 구현 | 까닭 |
|---|---|---|
| 그림 너비 상한 560 | 960 | 메뉴판 같은 표의 줄이 가운데만 남아 이름 · 값이 둘 다 잘렸다 |
| 항목마다 도구 한 번 | 한 번에 같은 페이지의 여러 항목 | 식당 세 곳에 턴 세 번(사진 · 모델 호출) → 한 번 |
| 근거 없는 값은 빼기 | 남기고 「출처에 없음」 | 그림 속 값은 글에서 안 보일 수 있고, 사람이 대조할 수 있다 |
| 근거가 없어도 참고 자료 | 근거가 있을 때만 | 파일을 올린 작업 · 읽기 하나만 한 작업에 「참고 자료」는 군더더기 |
| 사진은 저장소(비공개 버킷) | 답 메시지 안(base64) | 작업 카드의 `shot` 과 같은 방식, 접근 확인 경로가 따로 필요 없다 |
| 작은 요소는 그림 없음(24px 미만) | 8px 미만만 없음, 작은 것은 둘레까지 320×160 | 실제 모델이 고른 요소(링크 · 제목)가 대부분 17~29px — 그림이 안 나오거나 한 줄짜리였다 |
| 같은 항목을 다시 남기면 하나 더 | 같은 페이지 · 같은 이름은 바꾸기, 한 페이지 세 번까지 | 실제 모델이 「출처에 없음」 · 「그림 없음」을 고치려고 같은 항목을 3번, 18번 거듭 남겼다 |
| 그림 영역은 선택 | 선택이되, 화면이 보여 주면 `i` 나 `box` 를 주라고 설명 | 2회차에서 항목 4개 모두 그림 없이 남겼다 |

## Risks / Trade-offs

- **턴 · 비용 증가** → 한 호출에 여러 항목, 6개 상한, 끄기 스위치. 실측은 record.md.
- **메시지 크기**(그림 base64) → 그림 한 장 90KB, 답 하나 480KB 상한. 히스토리를 모델에 보낼 때는 글(`text`)만 쓴다.
- **모델이 근거를 남기지 않음** → 지금처럼 글 답(회귀 없음). 실제 모델 1회 측정에서 남겼다(F-WAE-07).
- **화면이 바뀐 뒤의 `box`** → 같은 턴의 사진 기준이고 그 사이 페이지를 움직이지 않으므로 맞다. `i` 는 요소를 화면으로 스크롤한다.
- **PC 브라우저** → 그림 없음(값 · 출처는 있음). 데스크톱 연산 추가는 다음 일.

## 확인하지 않은 것

- 운영의 실제 deepagents 가 `evidence_note` 대로 짧은 요약을 쓰는지(로컬은 대역 에이전트).
- 카카오맵처럼 지도가 캔버스인 실제 사이트에서 `box` 자르기의 정확도(위키백과 1회만 실측).
- 사람 PC 브라우저(데스크톱 앱)로 도는 작업.
