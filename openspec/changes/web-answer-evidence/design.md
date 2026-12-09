# ADR: 웹 조사 답의 근거는 브라우저 에이전트가 고르고, 서버는 화면 일부를 잘라 출처를 붙이며, 답은 요약 · 항목 카드 · 참고 자료로 표시한다 · 물결표 하나는 범위 표시

- 상태: 제안 · 2026-12-09
- 결정 기록: 별도 기록 없음. 오케스트레이터가 위임한 판단은 아래 결정 1~7이다(카드 개수 · 사진 수 · 산출물에 넣지 않는 결정 포함 — proposal 「위임 판단」).
- 스펙: `openspec/specs/web-answer-evidence`(새 기능) 「브라우저 작업은 조사하면서 답에 쓸 근거를 남긴다」 · 「조사형 답은 요약 · 항목 카드 · 참고 자료로 보인다」 · 「출처는 실제로 연 페이지만이다」, `openspec/specs/markdown-rendering` 「물결표 하나는 범위 표시이고, 취소선은 물결표 두 개만이다」
- 설계 노트: 이 문서
- PR: uengine-oss/process-gpt-lite(초안, feat/web-answer-evidence)

## Context

**2026-12-09** 사용자 PC 화면 녹화(39초)와 「일반화하여 작업해야함.」: 운영 Lite 채팅에서 「YTN 뉴스퀘어 근처에 점심 먹을만한곳」을 물었다. 에이전트가 브라우저 작업으로 카카오맵을 읽었고(작업 카드에 가게 사진 · 메뉴가 보임), 「뉴스퀘어 근처 점심 추천」이라는 답은 글과 목록뿐이었다. 사용자: 「… 여기에서 스크랩한 이런 정보들, 메뉴들의 일부를 여기 좀 보여준다든지, 전체적으로 뭔가 요약을 하고 레퍼런스도 좀 있고 … 지금은 너무 평면적인 결과만 나왔거든.」 답에 포함된 「11~20시에만 열고, 걸어서 4~5분」에는 취소선이 적용되어 있었다.

코드에서 확인한 경로(예상과 다른 점은 굵게 표시):

- **답을 작성하는 주체는 브라우저가 아니다.** 녹화의 흐름(「새 주제 · … json 0.95」 → 작업 카드 「이 작업은 공개 페이지를 읽기만 해요」 → 「계획 4/4」 → 문서 카드)은 에이전트(deepagents)가 턴 도중 `browser_task`(MCP, `lib/agentBrowser.js`)를 호출하고 그 결과를 읽어 답을 작성하는 경로다. Lite가 직접 처리하는 브라우저 턴(`lib/agent.js` `startBrowserTurn` → `postBrowserResult`)도 있다. 두 경로 모두 결과는 **텍스트(summary · notes · page_text)뿐**이었다.
- **브라우저 에이전트는 이미 화면을 보고 있다.** 매 턴 화면 사진(JPEG)과 번호가 붙은 요소 목록을 받는다(`drive`). 가게 사진 · 메뉴판 · 평점은 모델이 본 화면에 있었지만, 남길 수 있는 곳은 `note`(글) 하나뿐이었다.
- **서버는 출처 주소를 안다.** 매 턴 `snap.url`을 읽는다. 하지만 어떤 페이지를 열었는지는 모아 두지 않았다.
- **물결표.** marked(GFM)는 `~글~`(하나)도 취소선으로 해석한다(`del` 토크나이저가 길이가 같은 물결표 쌍이면 하나든 둘이든 허용). 한 줄에 범위가 두 번 나오면 그 사이에 취소선이 적용된다. 렌더러는 `src/safeMarkdown.js`(답 · 문서 미리 보기 등 16곳) · `src/components/context/gradeKit.js`(공개 등급 화면) 두 곳이며, 메신저 · Home 알림은 Markdown을 렌더링하지 않는다(`noticeText`는 표시를 제거한 텍스트).

**재현.** 이 change의 Playwright `F-WAE-01~06`를 수정 전 코드(origin/main 5804c1ee 사본)에서 그대로 실행했다 — 답은 글뿐이었고 「11~20시 … 4~5분」 사이에 `<del>`이 적용됐다(record.md 「고치기 전 재현」).

## Goals / Non-Goals

**Goals:**
- 조사형 답 = 한눈에 보는 요약(답 글) + 항목 카드(사진 · 값 · 근거 한 줄 · 출처 링크) + 참고 자료(연 페이지). 맛집뿐 아니라 브라우저로 조사한 모든 답에 적용.
- 무엇을 남길지는 모델이 고른다. 서버 코드는 사람의 말이나 페이지의 뜻을 정규식 · 낱말로 해석하지 않는다.
- 출처는 실제로 연 페이지로 한정하고, 화면에 없던 값은 표시.
- 사진은 화면의 작은 일부만 담고 답 안에만 포함(산출물 아님). 크게 나온 얼굴 · 개인 연락처는 남기지 않도록 지시.
- 범위 표시 「~」는 글자 그대로, 취소선은 `~~`에만 적용.
- 근거 수집으로 늘어나는 시간 · 모델 호출 수를 측정한다.

**Non-Goals:**
- 브라우저를 쓰지 않은 답(모델 지식만 사용), 근거 카드를 PDF · 슬라이드로 내보내기(proposal 「범위 밖」).
- 사용자 PC의 브라우저(데스크톱 앱)에서 그림 자르기 — 데스크톱 새 버전이 필요하다(값 · 출처는 남김).
- deepagents 쪽 코드 변경 — 에이전트에게는 도구 결과의 안내(`evidence_note`)로 전달한다.

## Decisions

### 1. 근거는 브라우저 에이전트가 `keep_evidence`로 고른다 — 같은 페이지의 여러 항목을 한 번에 수집

- 도구: `keep_evidence({ items: [{ title, values: [{label, text}], note, i | box }] })`. 설명과 시스템 지시(`EVIDENCE_RULE`)는 「찾기 · 비교 · 추천 · 확인하는 목표라면 답이 기대는 몇 항목(6개까지)을 페이지가 보일 때 남겨라, 값은 페이지 그대로」라고만 안내한다. 조사에 해당하는지 · 무엇이 근거인지는 모델이 판단한다.
- 한 번의 호출에 여러 항목 수집: 한 턴에 도구 하나만 호출하는 규칙(`drive`)에서 항목마다 한 턴을 쓰면 식당 세 곳에 세 턴(화면 사진 · 모델 호출 세 번)이 필요하다. 같은 페이지의 항목은 한 번에 남긴다.
- 남긴 항목은 메모(`task.notes`)에도 한 줄씩 들어간다 — `note`를 따로 호출할 필요가 없고, 작업 요약 · 이어 하기(`earlierNote`)에서 그대로 사용한다.
- 새 항목을 추가한 호출만 진척으로 센다(`task.keptNew` — 기존 항목만 바꾸는 호출이 반복되면 같은 화면에서 다섯 번 머무르는 경우를 감지하는 규칙이 적용된다). 같은 페이지 · 같은 이름의 항목은 교체하고, 한 페이지에서 세 번까지 허용한다(`EVIDENCE.callsPerPage`) — 실제 모델 3회차에서 그림을 얻으려고 같은 페이지에서 `keep_evidence`를 18번 반복 호출한 것을 보고 추가했다. 실행 기록 「답의 근거 N개 남기기 (호스트)」 · 작업 기록의 `evidence` 줄.
- **채택하지 않은 안.** (a) 작업이 끝난 뒤 모델에게 따로 「무엇이 근거였나」 묻기 — 그때는 이미 해당 화면을 떠나 사진을 자를 수 없다. (b) 서버가 페이지 구조(카드 · 표)를 찾아 자동으로 자르기 — 무엇이 근거인지 코드가 정하게 되며, 구조가 사이트마다 다르다.

### 2. 자르기는 서버가 수행한다 — 요소의 상자 또는 화면 사진의 비율, 크기 상한

- 영역: `i`(번호가 붙은 요소 — 화면에 보이도록 스크롤한 뒤 `boundingBox`) 또는 `box`(해당 턴의 화면 사진에 대한 비율 [왼쪽, 위, 너비, 높이]; 1.5보다 큰 수는 픽셀로 해석). 사진 · 메뉴판 · 표처럼 번호가 없는 항목은 `box` 사용.
- `clipOf`(순수 함수): 화면에 걸친 부분이 8px 미만이면 없음 → 6px 여백 → 320×160보다 작으면 중심을 기준으로 주변까지 확대(실제 모델 1회차의 44×28 · 312×29 그림은 정보를 전혀 전달하지 못했다 · 위키백과의 텍스트 링크는 높이 17px) → 화면 안으로 자름 → 너비 960 · 높이 420 상한(넓으면 가운데, 길면 위쪽 — 카드의 사진과 이름이 위에 있음) → 화면 면적의 40% 상한. 너비 상한 960은 표의 한 줄(왼쪽 메뉴 이름 · 오른쪽 값)이 잘리지 않도록 정한 값이다(처음 560으로 설정하니 메뉴판의 이름과 값이 둘 다 잘렸다).
- 한 번에 여러 항목을 수집하면 `box` 항목을 먼저 자른다 — `i` 항목은 요소가 화면에 보이도록 스크롤하므로, 이후에는 화면 사진의 비율이 맞지 않는다.
- `ServerDriver.clipShot`(이 서버의 Chromium): `page.screenshot({ clip, type: 'jpeg', quality: 62 })` — 비밀번호 칸은 모델에 제공하는 사진과 같은 방식으로 칠한다. 90KB를 넘으면 품질 42로 한 번 더 시도하고, 그래도 넘으면 그림 없이 저장.
- 사용자 PC의 브라우저(`RemoteDriver`)에는 `clipShot`이 없다 → 그림 없이 값 · 출처만 남기고 모델에게 그 사실을 알린다. 녹화된 운영 작업은 「공개 페이지를 읽기만」 하는 에이전트 작업이므로 서버 브라우저에서 실행된다.

### 3. 출처 · 값 확인은 서버가 수행 — 글자만 대조

- 항목의 출처 = 항목을 남길 때 화면에 있던 페이지(`shown(url)` — 토큰은 가림, 제목). 모델은 주소를 전달하지 않는다.
- 참고 자료 = 매 턴 읽은 페이지(`WE.visit` — http · https, 같은 주소는 한 번, 20개까지) 중 근거가 나온 페이지를 먼저 배치하고, 나머지는 연 순서대로 최대 8개 표시(`sourcesOf`).
- 값 확인 `seenOn`: 해당 페이지의 글(모델이 읽은 스냅숏 글 — 화면의 틀(iframe) 글 포함 — 과 페이지 전체의 `innerText`, 입력 칸의 값은 제외)에 같은 글자가 있는지 확인 — NFKC · 소문자 변환 · 공백 제거 후 포함 여부 확인. 뜻은 해석하지 않는다(「도보 4분」을 「걸어서 4분」으로 바꿔 쓴 것도 「없음」이다). 없으면 지우지 않고 `seen: false` → 카드에 「출처에 없음」 표시, 에이전트에게 「(not found on the page)」 · 사실로 쓰지 말라는 안내 전달.
- **판단 기준(「근거 없음」 표시 또는 제외).** 제외하지 않고 표시한다: 그림 속에만 있는 값(메뉴판이 그림인 가게)은 글에서 찾지 못할 수 있고, 사람이 그림과 대조해 판단할 수 있다. 제외하면 근거 자체가 사라진다.

### 4. 답 형식 — 답 글은 요약, 근거는 메시지의 `content.evidence`

- 결과 → 에이전트: `resultShape`에 `evidence`(그림 없이: id · 이름 · 「라벨: 값」 · note · source · picture), `sources`, `evidence_note`(「카드가 이름 · 값 · 그림 · 링크를 보여 준다. 답은 짧은 요약부터, 값 · 주소를 다시 늘어놓지 말 것, 출처에 없는 값은 사실처럼 말하지 말 것」). Process GPT 본판 채팅에서 호출한 작업(`classic`)에는 붙이지 않는다(Lite 답이 없음).
- 결과 → 답: 에이전트 턴의 최종 메시지에 `evidence = { items, sources }`를 붙인다(`AB.evidenceOfTurn`). 대상은 해당 턴이 시작한 작업, 또는 같은 대화에서 턴 시작 후 결과를 받은 작업(이어 하기 · `browser_task_wait`)이다. 한 작업의 근거는 답 하나에만 표시한다(`evidenceShown`). 질문하는 답 · 중단된 답 · 대체된 답에는 붙이지 않는다. Lite의 브라우저 턴 결과(`postBrowserResult`)에도 붙인다.
- 화면 `EvidenceCards.vue`: 답 글 아래 「근거 · N개 · M곳에서」 → 카드(그림 버튼 → `MediaViewer` — blob 주소, 이름 · 값 · 「출처에 없음」 · note · 출처 링크) → 「참고 자료」. 텍스트만 표시(HTML 없음), 링크는 `safeHref`를 통과한 웹 주소만 새 탭으로 열기. 카드가 있으면 해당 답의 링크 미리 보기는 표시하지 않는다(출처와 중복). 문서 카드로 표시되는 답은 문서 카드 아래에 배치.
- 근거가 없으면 `evidence`를 붙이지 않는다 — 참고 자료만 있는 답도 만들지 않는다(NotebookLM에 파일을 올린 작업에 「참고 자료」가 붙지 않도록).
- **위임 판단 — 카드 개수 · 사진.** 작업 하나당 6개, 답 하나당 8개(작업 둘 이상), 항목당 사진 1장, 답 하나에 포함되는 사진은 합계 약 480KB(base64; 넘으면 이후 항목은 그림 없이 표시). 작업 카드에 이미 마지막 화면 `shot`을 base64로 저장하는 것과 같은 방식 — 별도 저장소 · 접근 확인 경로 없이 해당 메시지를 볼 수 있는 사람만 열람.
- **위임 판단 — 산출물에 넣지 않음.** 그림은 답 메시지 안에만 포함. 파일 카드 · 산출물 목록 · 폴더에는 저장하지 않는다(산출물 목록이 사진으로 넘치지 않도록).

### 5. 사진 · 개인정보

- 모델 지시: 도구 설명에 「사람의 얼굴이 크게 나온 부분, 개인 연락처(개인 전화번호 · 메일 주소)가 든 부분은 남기지 말 것」 명시.
- 서버 상한: 화면 면적의 40%, 960×420, 90KB — 페이지 전체 사진은 남지 않는다. 비밀번호 칸은 칠한다.
- 다른 사이트의 사진은 작은 미리 보기로 출처 링크와 함께만 표시된다.

### 6. 물결표 — 취소선은 `~~`에만 적용

- `src/markdownCjk.js`에 `doubleTildeOnly` 추가(marked의 `del` 토크나이저 재정의): `~~`로 시작하면 `false`(marked의 자체 규칙으로 해석), 아니면 `undefined`(취소선 아님 → 텍스트 규칙이 물결표를 그대로 처리). `installCjkMarkdown`이 함께 등록하므로 `safeMarkdown`의 두 인스턴스와 전역 marked에 적용되며, `gradeKit.js`의 인스턴스에도 추가했다.
- 메신저(`RoomMessage.vue`)와 Home 알림(`noticeText`)은 Markdown을 렌더링하지 않는다 — 변경할 것이 없다.

### 7. 시간 · 비용과 끄기

- 근거 수집에는 추가 동작이 필요하다(한 번의 호출에 같은 페이지의 여러 항목 수집 — 결정 1). 실제 모델로 같은 조사를 켬 · 끔 상태에서 두 번 측정해 record.md에 기록했다(F-WAE-07).
- `PRO_BROWSER_EVIDENCE=0`이면 도구를 제공하지 않는다(`toolsOf(task)`) — 모델 비용이 문제가 되면 운영에서 끌 수 있다.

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

## 설계에서 달라진 점 · 새로 정한 사항

| 초기 구상 | 구현 | 이유 |
|---|---|---|
| 그림 너비 상한 560 | 960 | 메뉴판 같은 표의 행에서 가운데만 남아 이름 · 값이 둘 다 잘렸다 |
| 항목마다 도구 한 번 호출 | 한 번에 같은 페이지의 여러 항목 수집 | 식당 세 곳에 턴 세 번(사진 · 모델 호출) → 한 번 |
| 근거 없는 값은 제외 | 남기고 「출처에 없음」 표시 | 그림 속 값은 글에서 찾지 못할 수 있고, 사람이 대조할 수 있다 |
| 근거가 없어도 참고 자료 표시 | 근거가 있을 때만 표시 | 파일을 올린 작업 · 읽기만 한 번 수행한 작업에는 「참고 자료」가 군더더기 |
| 사진은 저장소(비공개 버킷)에 저장 | 답 메시지 안에 포함(base64) | 작업 카드의 `shot`과 같은 방식으로, 별도의 접근 확인 경로가 필요 없다 |
| 작은 요소는 그림 없음(24px 미만) | 8px 미만만 제외, 작은 요소는 주변을 포함해 320×160으로 확대 | 실제 모델이 고른 요소(링크 · 제목)가 대부분 17~29px여서 그림이 없거나 한 줄짜리였다 |
| 같은 항목을 다시 남기면 하나 추가 | 같은 페이지 · 같은 이름은 교체, 한 페이지에서 세 번까지 | 실제 모델이 「출처에 없음」 · 「그림 없음」을 해결하려고 같은 항목을 3번, 18번 반복해서 남겼다 |
| 그림 영역은 선택 사항 | 선택 사항이지만, 화면에 보이면 `i`나 `box`를 지정하도록 설명 | 2회차에서 항목 4개를 모두 그림 없이 남겼다 |

## Risks / Trade-offs

- **턴 · 비용 증가** → 한 번의 호출에 여러 항목 수집, 6개 상한, 끄기 스위치. 실측 결과는 record.md.
- **메시지 크기**(그림 base64) → 그림 한 장당 90KB, 답 하나당 480KB 상한. 대화 기록을 모델에 보낼 때는 글(`text`)만 사용한다.
- **모델이 근거를 남기지 않음** → 지금처럼 글로만 답변(회귀 없음). 실제 모델 1회 측정에서는 근거를 남겼다(F-WAE-07).
- **화면이 바뀐 뒤의 `box`** → 같은 턴의 사진을 기준으로 하며, 그 사이에 페이지를 움직이지 않으므로 위치가 맞다. `i`는 요소가 화면에 보이도록 스크롤한다.
- **PC 브라우저** → 그림 없음(값 · 출처는 있음). 데스크톱 연산 추가는 후속 작업.

## 확인하지 않은 사항

- 운영의 실제 deepagents가 `evidence_note`에 따라 짧은 요약을 작성하는지(로컬은 대역 에이전트).
- 카카오맵처럼 지도를 캔버스로 표시하는 실제 사이트에서 `box` 자르기의 정확도(위키백과에서 1회만 실측).
- 사용자 PC의 브라우저(데스크톱 앱)에서 실행되는 작업.
