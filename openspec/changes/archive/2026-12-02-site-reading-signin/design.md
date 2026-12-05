# ADR: 사이트 읽기 결과가 오지 않아도 로그인되지 않은 빈 브라우저에서 읽기만 하지 않는다

- 상태: 채택 · 2026-12-02
- 결정 기록: D-1202-16
- 스펙: `openspec/specs/agent-browser` 「에이전트가 시작한 작업은 사람이 말한 사이트를 정해 둔다」 · 시나리오 「사이트 읽기 결과가 두 번 다 오지 않은 날」
- 설계 노트: `docs/agent-browser/design.md` (2026-12-02 절 · 독립 검토 반영 · 확인 검토 반영)
- PR: uengine-oss/process-gpt-lite#193

## Context

에이전트가 시작한 브라우저 작업은 그 턴에 사람이 쓴 말이 가리키는 사이트에서만 사람의 계정(저장된 로그인)으로 일한다. 그 밖의 작업은 서버의 임시 브라우저에서 공개 페이지를 읽기만 한다. 임시 브라우저에는 쿠키도 저장된 로그인도 없다. 사람의 말이 어느 사이트를 가리키는지는 빠른 모델이 한 번 읽고 판단한다(운영: `frentis-ai-model`, 회사 게이트웨이, 먼저 생각하고 답하는 모델).

2026-12-02 운영 중 사람이 「재미나이 구글 닷컴에 들어가면 … 노트북 LLM에다가 넣어가지고 팟캐스트를 하나 만들어줘」라고 보낸 턴에서 이 읽기 결과가 두 번 다 오지 않았다(`timeout` · `cut off` — 같은 시점에 방 판정도 10.4초 걸렸다). 작업은 읽기만 하도록 바뀌어 Gemini의 로그인 화면에서 끝났다. 사람은 이를 「구글 로그인이 전체적으로 안 된다」로 받아들였다. 작업 기록을 확인하니 구글 로그인은 PC(데스크톱 앱의 사람별 세션)와 서버(사람별 브라우저 프로필) 모두 유지되고 있었다.

같은 말을 실제 빠른 모델에 3회씩 물었다. 생각하며 답하면 1~4초 안에 gemini.google.com과 NotebookLM을 올바르게 읽었다. 생각을 끄면 0.3초로 빨라졌지만 gemini.google.com을 놓쳤다.

## Goals / Non-Goals

**Goals:**
- 사람이 있는 턴에서 판단이 한 번 실패해도, 사람이 시킨 일이 로그인되지 않은 빈 브라우저에서 헛돌지 않게 한다.
- 「사람의 말이 가리킨 사이트에서만 그 사람의 계정으로」라는 경계는 약화하지 않는다. 에이전트가 읽은 페이지가 에이전트를 유도해 사람의 계정으로 다른 곳에서 일하게 할 수 없어야 한다.

**Non-Goals:**
- 「사이트가 없다」고 읽힌 말을 사람의 계정으로 하는 일로 바꾸지 않는다(D-1202-04).
- 방 판정(같은 빠른 모델, 12초)의 실패는 다루지 않는다.

## Decisions

### 1. 두 번째 읽기는 다른 서비스의 모델에 묻는다

두 번째 사이트 읽기는 앞단 모델(`PRO_LLM_FRONT_MODEL`, 운영 claude-sonnet-5-5)이 빠른 모델과 다르면 그 모델에 묻는다. 빠른 모델이 한곳(회사 게이트웨이)에서 제공되면, 그곳이 느린 동안 같은 모델에 두 번 묻는 것은 같은 실패를 두 번 기다리는 일이다. 검토 대상: `server/lib/agentBrowser.js` 사이트 읽기.

**선택하지 않은 안:**
- 생각 끄기(`think: false`) — 열 배 빠르지만 받아쓴 이름(「재미나이」)에서 사이트를 놓쳤다(측정).
- 대기 시간을 더 늘리기 — 에이전트의 MCP 읽기 제한(300초)과 사람의 대기 시간이 함께 늘고, 게이트웨이가 느린 동안에는 여전히 실패한다.

### 2. 그래도 결과를 받지 못하면 시작 전에 사람에게 한 번 묻는다

같은 턴에서 다시 결과를 받지 못했고 작업에 시작 주소나 브라우저 스킬이 있으면, 읽기 전용으로 작업을 시작하지 않는다. 시작하기 전에 작업 카드에서 「… 내 계정(로그인한 브라우저)으로 <사이트> 에서 일해도 될까요?」라고 묻는다. 이때 회사 가드레일 「내 계정으로 하는 작업 — 묻기」에서 쓰던 것과 같은 시작 전 카드를 쓴다. 검토 대상: `server/lib/agentBrowser.js` 작업 시작, `server/lib/browser.js` 시작 전 카드.

- 승인하면 그 작업은 시작 주소의 호스트, 스킬의 사이트, 스킬이 명시한 로그인 호스트에만 머문다. 다른 호스트로 가려면 회사 설정과 상관없이 항상 카드로 묻는다.
- 승인은 사람의 말이 그 사이트를 가리켰다는 뜻이 아니다. 그곳에서 그 사람의 계정으로 일해도 된다는 허락이다. 그래서 「사람의 말이 가리킨 사이트」(파일을 카드 없이 올리는 곳, 말로 시킨 동작을 카드 없이 하는 곳)는 스킬이 명시한 사이트로 한정한다. 이 서버가 정해 둔 곳이며, 그 사람의 계정 안에 있는 작업 공간이다. 에이전트가 고른 시작 주소는 여기에 넣지 않는다. 그곳에는 파일을 하나씩 카드를 거쳐 올리고, 말로 시킨 동작도 묻고, 시작 주소 자체도 판정한다(독립 검토 1차 — 페이지에 유도된 에이전트가 시작 주소로 계약서를 올리는 경로).
- 「취소」를 누르면 아무것도 열지 않는다. 그 턴(기록으로 찾은 요청이면 그 요청)에서 다시 호출한 작업은 카드 없이 읽기만 한다. 중단되거나 답이 없는 경우는 거절로 보지 않는다(확인 검토).
- 승인한 사실은 작업 카드에 남긴다. 승인하지 않은 카드에서 「이어서」 · 「다시 시도」로 이어 가면 다시 묻는다(확인 검토 — 가드레일 「묻기」에도 있던 빈틈).
- 회사 가드레일이 「내 계정으로 하는 작업」을 막으면 묻지 않고 읽기만 한다. 「기록」이면 승인할 때 결정 원장에 남긴다.

**선택하지 않은 안:**
- 예전처럼 읽기만 하기 — 로그인이 필요한 사이트에서는 쓸모가 없다. 사람은 이를 로그인 고장으로 받아들였다.
- 승인한 사이트를 「말이 가리킨 사이트」로 넘기기(처음 구현) — 카드에서 안내한 범위보다 더 넓게 허용됐다(독립 검토).
- 사이트가 없다고 읽힌 말에도 카드 띄우기 — 아침의 결정(D-1202-04)과 어긋나고, 링크만 보낸 경우에 거절하면 가능했던 읽기마저 할 수 없게 된다. 스킬 없이 받은 링크만 여는 작업은 카드 없이 읽기만 한다.

## 그림

그림은 origin/main의 코드를 기준으로 한다. 첫 읽기에서 결과가 없을 때 같은 호출을 한 번 더 하게 하는 503은 이 결정 전(PR #187)부터 있었다. 이 결정 뒤에 추가된 프로젝트 계획 · 방 규칙의 사이트도 같은 `siteDecision`을 거친다 — `../2026-12-03-plan-sites-and-carry-on/design.md`.

### 구조

```mermaid
classDiagram
  direction LR
  class agentBrowser["lib/agentBrowser.js"] {
    <<module>>
    +startTask(user, conv, goal, startUrl, skill) rec
    +siteDecision(said, rule, plan, sk, startUrl) decision
    +namedSites(said, skills, waits) hosts
    +readWaits() 12s, 20s
    +unreadOf(userId, turn, request) n
    +declinedOf(userId, turn, request) bool
  }
  class turnMemory["진행 중인 턴 · 요청별 표"] {
    <<memory>>
    turn.sitesUnread
    turn.asPersonDeclined
    unreadSeen 2시간
    declinedSeen 2시간
  }
  class llm["lib/llm.js"] {
    <<module>>
    +chatJson(system, user, model, timeoutMs) json
  }
  class models["config.llm"] {
    <<config>>
    fastModel PRO_LLM_FAST_MODEL
    frontModel PRO_LLM_FRONT_MODEL
  }
  class browser["lib/browser.js"] {
    <<module>>
    +runBrowserTaskNow(args) result
    +act(task, approve, summary) answer
    +leaveGate(s, task, url) answer
    +effectGate(s, task, action) answer
  }
  class taskCard["pro_messages kind=task"] {
    <<table>>
    content.askFirst
    content.askedOk
    content.sites
    content.confined
    content.confinedBy
    content.readOnly
    content.readOnlyWhy
  }
  class journal["lib/runJournal.js"] {
    <<module>>
    +note(kind, data)
  }
  agentBrowser --> llm : 사이트 읽기 두 번
  llm ..> models : 1번째 fastModel, 2번째 frontModel
  agentBrowser --> turnMemory : 읽지 못한 횟수 · 거절
  agentBrowser --> browser : askFirst · confined · sites
  browser --> taskCard : 카드에 묻고 askedOk 를 남긴다
  agentBrowser --> journal : browser_task_unread · asks_first
```

### 흐름

```mermaid
sequenceDiagram
  autonumber
  participant A as 에이전트 (deepagents)
  participant AB as Lite 서버 agentBrowser.startTask
  participant F as 빠른 모델 (LiteLLM)
  participant M as 앞단 모델 (LiteLLM)
  participant B as browser.runBrowserTaskNow
  participant P as 사람 (작업 카드)
  A->>AB: 브라우저 작업 시작(goal, startUrl, skill)
  AB->>F: namedSites 첫 읽기(12초)
  alt 답이 옴
    F-->>AB: sites · skills
  else timeout · cut off
    AB->>M: 같은 질문, 다른 서비스(20초)
    M-->>AB: sites · skills, 또는 답 없음(unread)
  end
  alt 사람의 말이 가리킨 사이트가 있음
    AB->>B: 그 사람의 브라우저, sites 에 머묾
  else unread, 이 턴의 첫 번째
    AB-->>A: 503 retry — 사람에게 묻지 말고 같은 호출을 한 번 더
  else unread, 다시 불렀고 시작 주소나 스킬이 있음, 이 턴에 거절한 적 없음
    AB->>B: askFirst, confined = 시작 호스트 + 스킬 호스트 + 로그인 호스트
    B->>P: 「내 계정으로 이 사이트에서 일해도 될까요?」
    alt 승인
      P-->>B: 승인
      Note over B: askedOk = true<br/>머무는 곳 밖은 늘 카드(leaveGate)
    else 취소
      P-->>B: 취소
      B-->>AB: onAsked(false) → 그 턴의 다음 작업은 카드 없이 읽기만
    end
  else 말이 사이트를 가리키지 않음 · 스킬 없는 사람의 링크 · 거절한 턴
    AB->>B: 빈 브라우저에서 읽기만(readOnlyWhy)
  end
```

### 배포

배포 변화 없음. 두 번째 읽기에 쓰는 앞단 모델(`PRO_LLM_FRONT_MODEL`, 운영 claude-sonnet-5-5)은 앞단 계획이 이미 쓰던 설정이며, 같은 LiteLLM 프록시를 거친다. 새 서비스 · 파드 · 설정은 없다.

## 여러 사용자 · 여러 대일 때

- 「거절한 턴」 표시는 진행 중인 턴(서버 메모리)에 둔다. 기록으로 찾은 요청이면 서버 메모리의 요청별 표(2시간)에 둔다. Lite 서버는 현재 한 대(Recreate)이므로 이것으로 충분하다. 다시 시작하면 표시가 사라져 같은 메시지에서 한 번 더 묻는다(피해 없음). 서버를 늘릴 때는 턴의 소유(임대)와 함께 이 표시도 공유 저장소로 옮긴다.
- 승인 여부(`askedOk`)와 질문한 내용은 작업 카드(데이터베이스의 메시지)에 남는다. 어느 서버가 작업을 이어 가도 같은 판단을 한다.
- 두 번째 읽기는 다른 서비스를 이용하므로, 한 게이트웨이가 느릴 때 모든 사람의 작업이 함께 읽기 전용으로 바뀌는 일이 줄어든다. 앞단 모델은 사람마다 같은 상한(사람별 진행 중 작업 수) 안에서 호출된다.

## Risks / Trade-offs

- [앞단 모델도 실패한다] → 카드로 묻는다. 묻는 동안 작업은 멈춰 있고, 사람이 한 번 눌러야 한다.
- [승인 뒤 시작 주소에서 입력하거나 올릴 때마다 카드가 뜬다] → 스킬의 사이트에서는 카드 없이 진행한다. 시작 주소에서만 묻는 것은 의도한 비용이다.
- [스킬의 사이트가 셋보다 많으면 일부가 잘린다] → 현재 스킬(NotebookLM 둘)에는 해당하지 않는다. 그런 스킬이 생기면 다른 사이트 카드로 묻는다.

## 결과

- 사이트 읽기 결과가 두 번 다 오지 않은 턴은 작업 기록에 `browser_task_unread`가 남고, 카드로 물은 작업에는 `asks_first: no reading`이 남는다. 운영에서 그 빈도와 앞단 모델의 읽기(`sites_read: second try`)를 지켜본다.
- 시험: 서버 단위 · 통합(실제 Chromium AB-I-32), Playwright F-AB-08(PC 승인 · 휴대폰 취소). 카탈로그 §106.
