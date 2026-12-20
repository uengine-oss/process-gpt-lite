# ADR: 다른 프로젝트에서 익힌 내 방식을 새 프로젝트도 쓴다 — 사람 단위의 스킬 · 습관, 그리고 모델 게이트웨이 오류를 사람 말로

- 상태: 채택(구현 뒤 역으로 씀) · 2026-12-19
- 결정 기록: D-1219-31 ~ D-1219-38(아래 결정 1~8 — 구현자 위임 판단. PO 요청이라 proposal 승인 없이 곧바로 구현) · D-1220-01(결정 9 — PO 승인 A-1220-03 으로 재작업, PR #318)
- 요청: 프로덕트 오너, 대시보드 · 휴대폰 녹화 23:01(51초). 「이게 기존의 다른 프로젝트 … 이미 나의 습관처럼 거의 스킬로화가 되어 있는 기능이야. 노트북 lm 로 파케스트를 잘 만들어주거든. 그거를 그대로 재사용을 못하고 있어 다른 프로젝트에 들어갔더니 그런 나의 습관을 잘 이해하지 못하고 있는 것 같아. 그래서 그 언급을 굳이 해줘야만 지금 동작하고 있다.」
- 스펙
  - `project-room`: ADDED 「다른 프로젝트에서 익힌 내 방식은 새 프로젝트도 말하지 않아도 쓴다」 · 「「모든 프로젝트에 적용」 — 사람이 내 방식을 끄고 켠다」
  - `agent-browser`: ADDED 「내 방식의 스킬로 시작한 브라우저 작업은 그 스킬의 사이트에서 그 사람으로 일한다」 · 「다른 프로젝트에서 배운 브라우저 습관도 그 사람의 습관으로 읽는다」
  - `project-room`(재작업 12-20): ADDED 「습관 · 방식 항목은 「왜 · 언제 쓰나 · 고친 때」를 담는다 — 사람의 말이나 정해진 사건만」(저장 자리에 `habitWhy.js` 의 세 칸을 더함 — 기존 요구의 도구 · 습관 항목 나열에 더하는 것)
  - `turn-plan`: ADDED 「에이전트 모델의 오류는 사람 말로 보이고, 지나가는 오류는 한 번 더 다른 길로 한다」
- 이어 쓰는 change: `archive/2026-12-04-browser-habits`(프로젝트 원칙의 브라우저 습관) · `archive/2026-12-15-browser-learn-from-pc-view`(그 사람의 습관 — `pro_profile.browser_allows` 의 갈래) · `archive/2026-11-21-notebooklm-room-review`(방 규칙 · NotebookLM 스킬) · 프로젝트 원칙의 「쓰는 도구」(2026-11-27 project-plan)
- 함께 보는 change: `lite/model-retry-skill-learning`(실패하면 더 큰 모델로 올리기 — 회사 설정이 켜야 함. 이 저장소의 별도 가지 · 작업 트리 `process-gpt-lite-model-retry-skill-learning` 에서 진행 중이라 이 가지의 `openspec/changes` 에는 없다). 이 change 의 「한 번 더」는 같은 모델 · 같은 대화로 한 번뿐이고, 모델을 바꾸지 않는다(결정 7).

## Context — 녹화에서 무슨 일이 있었나

- 사람은 다른 프로젝트 둘 이상에서 NotebookLM 으로 「자료 → 학습 노트북 · 팟캐스트 · 슬라이드」를 해 왔다. 그 프로젝트들의 원칙(「쓰는 도구」)에는 NotebookLM(브라우저 스킬 `notebooklm`)이 적혀 있고, 방 규칙으로 정한 방도 있다.
- 새 프로젝트를 열고 조사 자료를 모은 뒤 「위의 자료로 공부할 수 있게 노트북 하나 만들어서 팟캐스트와 슬라이드를 … 만들어 줘」라고 했다.
- 새 프로젝트에는 원칙도 규칙도 없다. 라우터 · 앞단 계획 · 에이전트가 읽는 것은 **그 방의** 원칙과 규칙뿐이었다(`lib/agent.js routeTurn` 의 `plan`, `lib/turnPlan.js frontMessages` 의 `note`, `delegate` 의 `planForAgent`). 그래서
  - 앞단 계획은 「학습용 노트북 구조 설계 → 항목별 팟캐스트 스크립트 작성 → 항목별 슬라이드 초안 작성」(녹화 장면)으로 잡고,
  - 라우터는 DELEGATE, 에이전트는 PDF 를 만들고 다른 스킬 · 받아쓰기를 시도했다.
  - 사람이 「노트북엘엠에 들어가서 생성해야해」라고 한 뒤에야 NotebookLM 으로 갔다.
- 함께 본 결함: 답 화면에 「…InternalServerError: OpenAIException - Internal server error: CUDA out of memory … Received Model Group=<회사 모델> … 'code': '500'」이 그대로 보였고, 그 안의 주소가 링크 미리보기(docs.pytorch.org 「Redirecting…」)까지 만들었다.
  - **어느 길인가**: 에이전트 실행(deepagents)이 자기 모델 호출 — 회사 게이트웨이(LiteLLM) → 회사 모델(GPU) — 에서 메모리 부족(긴 요청)으로 500 을 받고 스트림을 `error` 사건으로 끝냈다. Lite 는 그 사건의 글을 `(오류: …)` 로 답 끝에 그대로 붙였다(`lib/agent.js delegate`, 이 change 전 `errors += …`). 「Model Group」 · 「Fallbacks」는 LiteLLM 라우터의 오류 꼴이고, 「CUDA out of memory」는 모델 서버(PyTorch)의 것이다. 받아쓰기 도구(`transcribe_audio`)의 오류는 「Model Group=<받아쓰기 모델>」이고 도구 결과로 돌아가므로 이 꼴이 아니다.

## Goals / Non-Goals

Goals
- 사람이 다른 프로젝트에서 해 온 방식(스킬)과 배운 브라우저 습관이 **새 프로젝트에서도 말하지 않아도** 쓰인다 — 라우터 · 앞단 계획 · 에이전트가 함께 본다.
- 무엇이 그 방식의 일인지는 **모델이 판단**한다(정규식 · 낱말 목록 없음).
- 사람이 끌 수 있다(설정 › 습관의 「모든 프로젝트에 적용」). 프로젝트의 원칙이 다르면 프로젝트가 이긴다.
- 모델 게이트웨이의 내부 오류는 사람 말로만 보이고, 지나가는 오류면 한 번 더 다른 길로 한다. 비밀 · 내부 주소는 화면에 나오지 않는다.

Non-Goals
- NotebookLM 자체 자동화 개선(범위 밖 — proposal).
- 채팅 탭(프로젝트가 아닌 방)에 내 방식을 적용하기 — 「모든 프로젝트에 적용」의 범위대로 프로젝트 방만(위임 판단 1).
- 실패하면 다른 모델로 올리기 — `lite/model-retry-skill-learning`.
- 새 테이블 · 운영 SQL.

## 그림

구조(지금 코드에 있는 것):

```mermaid
classDiagram
    class personWays["lib/personWays.js (새)"] {
      +forTurn(userId, threadId) 프로젝트 방만 · 이 방 빼고 · 켠 것만
      +list(userId) 설정 › 습관
      +setAll(userId, skill | site+text, all)
      +waysNote(r) 데이터 블록 [내가 다른 프로젝트에서 쓰는 방식]
      +waySkills(r) · wayHabits(r)
      waysFrom(sources, offs) 순수
    }
    class projectNote["lib/projectNote.js"] {
      tools {name, kind, ref, how}
      habits {site, text}
      normalize()
    }
    class browserHabitsOwn["lib/browserHabitsOwn.js"] {
      +readEntries · changeEntries (같은 칸 · compare-and-set)
    }
    class profile["pro_profile.browser_allows (jsonb, sql/081)"] {
      cls irreversible · habit · habit_off
      cls way_off (새 갈래)
    }
    class tasks["pro_messages kind task"] {
      content.skill · content.state done
    }
    class turnPlan["lib/turnPlan.js frontMessages · runFront"]
    class router["lib/agent.js routeTurn"]
    class delegate["lib/agent.js delegate"]
    class agentBrowser["lib/agentBrowser.js startTask · carrySites · standingSitesOf"]
    class browser["lib/browser.js habitsHere · leave gate (confinedBy ways)"]
    class modelErrors["lib/modelErrors.js (새)"] {
      +agentErrorOf(raw) kind · status · cls
      +personText(e, retried)
      +retryNote(e) · masked(raw)
    }
    class ui["PersonWays.vue (설정 › 습관)"]
    personWays --> projectNote : 다른 프로젝트의 원칙(도구 · 습관)
    personWays --> tasks : 끝낸 작업의 스킬(90일)
    personWays --> browserHabitsOwn : way_off 읽기 · 쓰기
    browserHabitsOwn --> profile
    turnPlan --> personWays : waysNote
    router --> personWays : waysNote(자료 메시지)
    delegate --> personWays : waysNote(원칙 뒤)
    agentBrowser --> personWays : waySkills · wayHabits
    agentBrowser --> browser : ownHabits · confinedBy
    delegate --> modelErrors : error 사건 → 사람 말 · 한 번 더
    ui --> personWays : GET · PUT /api/person/ways
```

새 프로젝트의 한 턴(주 흐름과 다른 길):

```mermaid
sequenceDiagram
    autonumber
    participant P as 사람
    participant S as Lite 서버(runTurn)
    participant W as lib/personWays.js
    participant F as 앞단 모델(계획)
    participant R as 라우터(빠른 모델)
    participant A as 에이전트(deepagents)
    participant B as 브라우저 작업(NotebookLM 스킬)
    P->>S: 새 프로젝트에서 「모은 자료로 학습 노트북 · 팟캐스트 · 슬라이드」
    S->>W: forTurn(사람, 이 방) — 프로젝트 방인가?
    W-->>S: 내 방식(이 방 빼고 · 켠 것만) — NotebookLM(프로젝트 2곳 · 끝낸 작업 4번)
    par 앞단 계획
      S->>F: 원칙(이 방) + [내가 다른 프로젝트에서 쓰는 방식] + 메시지
      F-->>S: 「NotebookLM 에 새 노트북 → 소스 넣기 → 팟캐스트 · 슬라이드」
    and 라우터
      S->>R: 시스템(읽는 법 한 줄) · 자료 메시지 둘(원칙 · 내 방식) · 메시지
      R-->>S: browser_task skill=notebooklm
    end
    S->>B: 사람의 작업으로 NotebookLM 에서
    Note over R,A: 다른 길 — 라우터가 DELEGATE 하면 에이전트의 메시지에도 같은 자료(원칙 뒤)
    A->>B: browser_task(skill notebooklm) — 말에 사이트가 없어도 그 방식의 스킬이면<br/>그 사이트에서 그 사람으로(가둠: NotebookLM · 로그인 사이트)
    Note over S,W: 끈 방식(way_off) · 채팅 방 · 그 방식이 나온 프로젝트 자신 → 자료 없음(이 change 전과 같음)<br/>이 프로젝트의 원칙이 다른 방식 · 외부 금지를 정함 → 모델이 원칙을 따른다
```

에이전트 모델의 오류:

```mermaid
sequenceDiagram
    autonumber
    participant S as Lite(delegate)
    participant A as deepagents
    participant G as 게이트웨이(LiteLLM) → 모델(GPU)
    S->>A: /chat/stream (요청)
    A->>G: 모델 호출(긴 요청)
    G-->>A: 500 CUDA out of memory
    A-->>S: event error「litellm.InternalServerError … Model Group … 500」
    S->>S: agentErrorOf → gateway · 500 · InternalServerError<br/>작업 기록: 종류 · 상태 · 첫 줄(주소 · 토큰 가림)
    alt 지나가는 오류(gateway · busy · timeout · too_long) · 멈춘 것 아님 · 처음
      S->>A: 같은 대화로 한 번 더 — 요청 + 쪽지(같은 큰 호출 말고 나눠서 · 사람의 방식 · 다른 도구로)
      A-->>S: 답 → 이 답만 보인다(첫 시도의 파일은 함께 카드로)
    else 한 번 더도 실패 · 지나가지 않는 오류(refused · other)
      S-->>S: 「회사 AI 모델 서버가 … (한 번 더 해 봤지만 …)」 — 오류 글 · 주소 · 모델 이름 없음
    end
```

배포: **배포 변화 없음** — 새 서비스 · 파드 · 환경 변수 · 운영 SQL 없음. 서버 이미지와 웹 화면만 바뀐다.

## 결정

### 결정 1 (D-1219-31) — 「내 방식」은 저장하지 않고 이미 있는 것에서 읽는다

- 무엇을: 사람의 방식 = (가) 그 사람의 **다른 프로젝트 원칙의 「쓰는 도구」** 가운데 스킬(`browser_skill` · `agent_skill` 이고 `ref` 가 있는 것)과 그 도구의 「어떻게」(`how`) · (나) 그 사람의 방에서 **끝낸(done) 브라우저 작업의 스킬**(90일, 두 번 이상이면 원칙에 없어도 방식). 읽을 때 모은다(`lib/personWays.js waysFrom`, 사람마다 1분 기억).
- 까닭:
  - 프로젝트 원칙의 도구는 이미 「이 프로젝트가 이 일을 이 도구로 한다」의 기록이고, 주인의 말에서만 쓰이며(`skills/project-plan` — 「사람:」 줄의 말에서만), 바뀔 때마다 칩 · 되돌리기가 있다. 사람이 원칙에서 빼면 내 방식에서도 빠진다 — 둘이 어긋나지 않는다.
  - 녹화의 사람처럼 **이미 있는** 프로젝트들의 방식이 이 change 를 배포한 날부터 새 프로젝트에 쓰인다(따로 「배우는」 시점을 기다리지 않는다).
- 고르지 않은 안:
  - (가) 배우는 시점에 사람 단위로 따로 적기(`pro_profile.browser_allows` 에 `cls 'way'` 줄): 원칙과 둘이 되어 어긋나고(원칙에서 뺐는데 사람 쪽에 남음), 이미 있는 프로젝트는 다음에 배울 때까지 비어 있다.
  - (나) 새 테이블 `pro_person_ways`: 운영 SQL · 배포 순서 · RLS 가 필요하고 (가)의 어긋남도 같다.
  - (다) 후행 습관(`pro_followups`)에 넣기: 후행 습관은 「결과물 뒤에 먼저 묻기」라는 다른 일이고(`lib/followups.js`), 묻고 누르는 흐름이 따로 있다. 후행 습관 자체는 이미 회사 × 사람 단위(프로젝트를 넘음)라 이 change 가 바꿀 것이 없다(proposal 의 「후행 습관」 — 독립 검토 A1-2).
- 「기억한다」(proposal)의 뜻: 사람 단위로 모아 읽고, 끈 것만 사람 단위로 저장한다(독립 검토 A1-1).
- 끝낸 작업은 **다른 사람이 들어온 적 없는 그 사람의 방**의 것만 센다(`pro_project_members` 에 다른 사람이 accepted · left · removed 로 있는 방은 뺌, 표가 없는 서버는 모두). 작업 카드에는 누가 시작했는지가 없어서, 함께하는 프로젝트에서 다른 사람이 끝낸 작업이 주인의 방식이 되고 결정 5 로 주인의 계정이 일하는 사이트까지 넓어질 수 있었다(독립 검토 A1-3 · B2-1). 고르지 않은 안: 작업 카드에 시작한 사람(`by`)을 새로 적기 — 옛 카드는 여전히 모르고, 카드 쓰는 곳이 여럿이다.

### 결정 2 (D-1219-32) — 끈 것만 사람 단위로 적는다: `pro_profile.browser_allows` 의 새 갈래 `way_off`

- 무엇을: 「모든 프로젝트에 적용」을 끄면 그 사람의 기억 칸(sql/081)에 `{ id, tenant, cls: 'way_off', skill, at }`(방식) 또는 `{ …, host, line }`(다른 프로젝트의 브라우저 습관)을 둔다. 켜면 지운다. 쓰기는 `lib/browserHabitsOwn.js` 의 compare-and-set 을 그대로 쓴다(`readEntries` · `changeEntries` 로 내보냄).
- 까닭: 그 칸은 이미 「사람 × 회사」의 기억(지우기 승인 기억 · 그 사람의 브라우저 습관)이고 운영에 있다. 갈래(`cls`)로 서로 읽지도 · 자르지도 · 지우지도 않는다(PW-U-03 이 확인).
- 고르지 않은 안: 원칙마다 「다른 프로젝트에 내보내지 않음」 표시 — 같은 스킬이 여러 프로젝트에 있으면 사람이 여러 번 꺼야 하고, 사람이 보는 단위(「NotebookLM 으로 하는 내 방식」)와 다르다.

### 결정 3 (D-1219-33) — 어디서 읽나: 프로젝트 방의 턴만, 그 방 자신은 빼고, 데이터 블록으로

- 무엇을: `forTurn(사람, 방)` 은 방이 프로젝트일 때만(그 사람의 것이든 함께하는 것이든) 그 사람의 다른 프로젝트의 방식을 준다. 그 방식이 나온 프로젝트 자신에서는 「다른 프로젝트의 것」이 아니므로 빠진다(그 방은 자기 원칙을 그대로 읽는다).
- 세 곳이 같은 블록 `[내가 다른 프로젝트에서 쓰는 방식]`(머리 + 읽는 법 + JSON 한 줄)을 읽는다.
  - 앞단 계획(`lib/turnPlan.js frontMessages`): 사용자 메시지 안, 원칙 뒤. 시스템에는 읽는 법 한 줄만.
  - 라우터(`routeTurn`): 원칙과 나란히 **사용자 메시지(자료)** 로, 지금 메시지 바로 앞. 시스템에는 읽는 법 한 줄만(검토 PR #105 #8 — 대화에서 나온 글은 시스템 메시지에 넣지 않는다).
  - 에이전트(`delegate`): 프로젝트 원칙 뒤, 그 사람이 친 말의 턴만(서버가 지어낸 말 · 스킬 작성 · 이어 받기는 빼고).
- 왜 셋 다인가: 녹화에서는 앞단 계획(단계 카드)과 라우터가 모두 다른 길을 잡았고, 라우터가 DELEGATE 하면 에이전트가 스킬을 고른다. 한 곳만 알면 다른 곳이 어긋난다.
- 고르지 않은 안: 시스템 프롬프트에 「NotebookLM 은 …」 넣기 · 「학습 노트북 · 팟캐스트」 낱말을 맞혀 NotebookLM 으로 보내기 — 사용자 규칙(정규식 · 하드코드 · 프롬프트 주입 금지, 2026-11-21) 위반. 사이트 지식은 스킬 모듈에만 있고, 이 블록은 그 사람의 데이터다.

### 결정 4 (D-1219-34) — 프로젝트가 이긴다: 순서와 말로, 판단은 모델이

- 무엇을: 블록은 「이 프로젝트의 원칙이 그 일을 다른 방식으로 정했거나 그 방식을 쓰지 말라고 했으면 원칙을 따른다」고 말하고, 원칙 뒤에 놓인다. 원칙에 있는 스킬은 사이트 판단에서도 원칙의 것이다(결정 5).
- 까닭: 「원칙이 다르다」(이음오피스로 만든다, 외부 사이트 금지)는 말의 뜻이라 코드가 정하지 않는다. 평가 사례 W01 · W02 가 실제 모델로 잰다.

### 결정 5 (D-1219-35) — 에이전트가 시작한 그 방식의 브라우저 작업은 그 스킬의 사이트에서 그 사람으로(가둔 채) — 원칙에 적힌 방식만

- (spec-check 2회차 「물을 것」을 더 좁은 쪽으로 닫음 — 권한을 넓히지 않는 안이라 구현자가 정함) 사이트를 넓히는 것은 그 사람의 **다른 프로젝트 원칙에 적힌** 방식뿐이다(`PW.waySkills(ways, { sites: true })` — `projects > 0`). 끝낸 작업의 횟수만으로 생긴 방식은 시스템이 짐작한 것이라 자료 블록으로 고르기만 돕고, 그 작업의 사이트는 지금처럼 정한다(읽기만 · 카드로 묻기). 고르지 않은 안: ① 두 출처 모두 넓히기(사람이 「내 계정으로」라고 말한 적 없는 출처까지 넓어짐) · ③ 처음 쓸 때 한 번 카드로 묻고 기억하기(새 기억 갈래 · 카드가 하나 더 — 필요해지면 그때).

- 무엇을: `lib/agentBrowser.js standingSitesOf` — 작업의 스킬이 그 사람의 (켠) 방식이고 이 프로젝트 원칙에는 없으면, 그 스킬의 사이트(로그인 사이트 빼고)를 원칙의 사이트처럼 「사람이 말한 사이트」로 센다. `from: 'ways'` 표시로 카드 · 기록의 말이 「내가 다른 프로젝트에서 쓰는 방식」이 된다(`confinedBy: 'ways'`).
- 까닭: 사람의 말(「노트북 하나 만들어서…」)은 사이트를 말하지 않는다. 이것이 없으면 에이전트가 NotebookLM 작업을 시작해도 「읽기만」이 되어(로그인 없는 브라우저) 아무것도 만들지 못한다 — 녹화의 「언급해야만 동작」이 에이전트 길에서 그대로 남는다.
- 좁힘: 그 작업의 스킬만 더한다(다른 방식의 사이트는 더하지 않음 — 그 턴의 다른 작업은 넓어지지 않는다). 원칙의 사이트와 섞이면 카드 · 기록은 원칙의 말(`sites_from: plan`)을 쓴다. 사이트 판단의 가둠(`confine`)이 그대로 적용되어 그 스킬의 사이트와 로그인 사이트 밖은 카드로 묻는다. 결제 · 보내기 · 공유 · 게시는 지금처럼 묻는다(첫 판정 · `habitOffer`).
- 근거가 같다: 원칙의 도구 사이트를 사람이 말한 사이트로 세는 것(2026-12-03 사용자 「승인된 프로젝트 계획에 노트북엘엠 사이트가 이미 있으므로 이것은 사용자가 언급한 사이트와 같지」)과 같은 출처(주인의 말에서만 쓰인 원칙 · 그 사람 혼자 쓰는 방에서 끝낸 작업)이고, 사람이 설정에서 끌 수 있다. 계획의 사이트에 정한 나머지 규칙(사이트 읽기를 받지 못해도 그 작업은 카드 없이 · 다른 작업은 읽기만)도 그대로 따른다 — `siteDecision` 이 원칙의 사이트와 같은 자리(`plan`)로 받기 때문이다(독립 검토 A4-1).
- 함께하는 프로젝트(남이 주인)에서도 더한다: 주인의 계획에서 사이트를 가져오는 것(기존 스펙이 막음)이 아니라 그 사람 자신의 출처이고, 작업은 그 사람의 계정으로 돈다(독립 검토 A4-2).
- 고르지 않은 안: 모든 방에서 그 사람의 방식 사이트를 늘 「말한 사이트」로 세기 — 다른 일의 작업까지 그 사람의 계정으로 넓어진다.

### 결정 6 (D-1219-36) — 다른 프로젝트에서 배운 브라우저 습관은 그 사람의 습관으로 읽는다

- 이 프로젝트가 되돌린 습관(원칙의 `habitsOff`)과 그 사람이 자기 습관으로 되돌린 줄(`habit_off`)은 다른 프로젝트에서 다시 들여오지 않는다(spec-check 2회차 A1-2 — 프로젝트가 이긴다).

- 무엇을: 에이전트가 시작한 작업의 `ownHabits` 에 그 사람의 다른 프로젝트 원칙의 `habits`(사이트 · 한 줄)를 더한다(그 사람의 습관 뒤, 끈 줄은 빼고). 읽는 곳은 지금처럼 그 사이트의 의도 판정(`by_habit`)과 작업 모델의 「어떻게」(`habitNote`)뿐이다.
- 까닭: NotebookLM 을 새 프로젝트에서 쓰기 시작했는데 다른 프로젝트에서 승인한 같은 단계를 다시 묻는다면 「다른 프로젝트에서 익힌 것」이 반쪽이다. 저장은 그대로(그 프로젝트의 원칙) — 읽을 때만 더한다.
- 고르지 않은 안: 다른 프로젝트의 습관을 그 사람의 습관(`cls 'habit'`)으로 옮겨 적기 — 원칙에서 되돌려도 사람 쪽에 남는다.

### 결정 7 (D-1219-37) — 모델 게이트웨이 오류: 모양으로 종류를 읽고, 사람 말로, 지나가는 것은 한 번 더 다른 길로

- 무엇을(`lib/modelErrors.js`):
  - 종류는 오류의 **모양**으로 — 이름 붙은 HTTP 상태(「Error code: 500」 · `'code': '500'`)와 OpenAI 클라이언트 · LiteLLM · 모델 서버의 오류 클래스 이름(`InternalServerError` · `RateLimitError` · `ContextWindowExceededError` · `AuthenticationError` · `OutOfMemoryError` …), OpenAI 오류 코드(`rate_limit_exceeded` …). 오류 코드를 읽는 것과 같은 형식 해석이다 — 오류 글의 낱말(「CUDA out of memory」 같은)이나 사람 말의 뜻은 읽지 않는다. 녹화의 오류는 클래스 `InternalServerError` · 상태 500 으로 모델 서버 오류다.
  - 사람이 읽는 말: gateway 「회사 AI 모델 서버가 이 요청을 처리하다 오류를 냈어요(서버 쪽 문제예요).」 · busy · timeout · too_long · refused · other. 오류 글 · 주소 · 모델 이름은 넣지 않는다 — 링크 미리보기도 생기지 않는다.
  - 작업 기록(「어떻게 했나요」 — 그 사람이 읽음)과 서버 로그: 종류 · 상태 · 클래스 · 첫 줄(200자, 주소 · IP · 호스트:포트는 통째로, 토큰은 `lib/runJournal.js` 의 `maskToken` 을 다시 써서 가림). 경로 오류의 첫 줄(`firstLine` — 주소를 사이트까지 남김)과 다르게 통째로 가리는 까닭: 게이트웨이 · 모델 서버의 주소는 회사 안의 주소이고, 이 기록은 그 사람이 읽는다(독립 검토 A4-3).
  - 한 번 더의 자리: 스트림을 읽는 함수는 `{ modelRetry }` 만 돌려주고, `delegate` 가 그 시도의 폴더 일 · 감시 타이머가 다 끝난 뒤 같은 턴을 다시 맡아 보낸다(처음 판은 스트림 함수 안에서 `delegate` 를 다시 불러, 데모 녹화에서 두 결함이 보였다 — 다시 보내는 동안 진행 줄이 「에이전트가 준비하는 중」으로 덮이고, 답이 온 뒤에도 카드가 다음 메시지까지 남음. F-PHP-04 가 둘을 확인한다). 두 번 다 실패해 오류 말이 답의 전부면 괄호로 싸지 않는다.
  - 한 번 더: 지나가는 오류(gateway · busy · timeout · too_long)이고, 멈춘 · 바뀐 턴이 아니고, 에이전트가 묻지 않았고, 처음이면 → **같은 대화로 한 번 더** 보낸다. 요청에 쪽지(「같은 큰 자료를 한 번에 모델에 보내지 말고 나눠 읽거나 먼저 줄이고, 그 사람의 방식 · 도구가 하는 일이면 그것으로」)를 붙인다. 첫 시도가 만든 파일은 이 턴의 결과로 함께 카드가 된다. 한 번 더도 실패하면 「다른 방법으로 한 번 더 해 봤지만 …」. 세 번째는 없다.
  - 에이전트 서비스가 HTTP 오류로 모델 실패를 돌려줄 때(`deepagents 5xx: …`)도 같은 사람 말로 바꾸고, 그 밖의 연결 실패 말 끝 괄호도 주소를 가린다(`causeOf`).
- 까닭: 「OOM」은 긴 요청 탓이 많아 같은 호출을 그대로 다시 하면 같은 오류다. 「다른 길」은 같은 대화(한 일은 이어서)에서 쪽지로 길을 바꾸게 하는 것이다. 모델 자체를 바꾸는 것은 `lite/model-retry-skill-learning`(회사가 켜고 요금제 · 한도를 보는 기능)의 일이다.
- 고르지 않은 안:
  - 원래 오류를 접어 두고 「자세히」에 보이기 — 비밀 · 내부 주소가 사람 화면에 남는다. 작업 기록에 가린 첫 줄만 남긴다.
  - 새 대화로 다시 시작 — 그때까지 한 일(읽은 자료 · 만든 파일)을 잃는다.
  - 몇 번이고 다시 — 비용과 기다림이 끝없다.

### 결정 8 (D-1219-38) — 설정 › 습관에 「다른 프로젝트에서 익힌 내 방식」

- 무엇을: `src/components/PersonWays.vue` — 방식마다 이름(스킬 이름표) · 종류 · 하는 일 · 익힌 곳(프로젝트 이름) · 횟수와 스위치 「모든 프로젝트에 적용」, 다른 프로젝트의 브라우저 습관도 같은 스위치. `GET · PUT /api/person/ways`(그 사람의 것만, 서버가 세션으로 정함).
- 까닭: 「사람이 끌 수 있게 습관 목록에」(요청). 습관 목록은 이미 설정 › 습관(브라우저 습관 · 후행 습관)이다.

### 결정 9 (D-1220-01, PO 승인 A-1220-03 「추천선택」) — 안 A: 지금 자리의 항목에 `why` · `how_to_apply` · `modified` 칸, 안 B 는 다음 change

- 무엇을: 연구(`research/habits-vs-claude-memory.md`)의 안 A. 프로젝트 원칙의 도구 · 브라우저 습관, 그 사람의 브라우저 습관(`browser_allows` 의 `cls: 'habit'`)의 jsonb 항목에 세 칸을 더하고, 내 방식(읽을 때 모음)은 그 원천의 칸을 이어받아 설정 화면과 모델 자료 블록에 보인다. 새 표 · 새 SQL · `deploy.json` 없음. 코드는 `server/lib/habitWhy.js`(인용 · 사건 이름 · 검증)와 `projectNote.js` · `browserHabitsOwn.js` · `browserHabits.js` · `personWays.js` 의 몇 줄.
- 「왜」는 모델이 쓴 문장이 아니다(PO 추천 기본값): 사람이 한 말 그대로(「…」)이거나 고정된 사건 이름뿐. 모델에게 글을 쓰게 하는 대신 계획 모델이 `said` · `when` 에 **옮긴 토막**을 내게 하고, 서버가 그 사람의 줄에 실제로 있는지 확인해 있을 때만 받는다(없으면 버림). 그래서 「페이지 글이 쓴 습관이 다른 에이전트의 지시가 된다」(browser-habits 결정 9)를 막는 울타리가 느슨해지지 않는다.
- 브라우저 습관의 `how_to_apply` 는 그 작업을 시킨 그 사람의 말 인용(`saidOwn`), `why` 는 `how` 의 사건 이름. 끝낸 작업만의 방식은 「N번 같은 작업을 끝냄」.
- 서버가 이어받는다: 시트가 칸을 보내지 않아도(`carryTools` · `provenance`) 칸은 남고, 말이 바뀌면 `modified` 만 새로워진다. 옛 항목은 칸이 없는 채로 그대로 읽힌다.
- 하지 않은 것: `description`(한 줄 설명) — 습관 `line` · 도구 `how` 가 이미 120자 한 줄이라 칸을 더 두면 같은 글이 겹친다. `pro_followups` — 열이 필요하다(`action` 이 이미 사람의 말, `origin` 이 사건 이름). 둘 다 안 B 에서.
- 안 B(사람 단위 메모 표 + 색인 먼저 불러오기)는 만들지 않고 계획만 `research/person-memory-table-plan.md` 에 적었다.

## 다시 쓴 것(재사용)

| 쓰임 | 다시 쓴 모듈 |
|---|---|
| 프로젝트의 방식 · 습관 | `lib/projectNote.js` `normalize` · 원칙 행(`content.projectNote` — tools · habits) |
| 사람 단위 기억 칸 · compare-and-set | `pro_profile.browser_allows`(sql/081), `lib/browserHabitsOwn.js` `entriesOf` · `change` |
| 브라우저 스킬 목록 · 이름표 · 사이트 | `lib/browserSkills.js` `browserSkills` |
| 사이트 판단 · 가둠 | `lib/agentBrowser.js` `planSitesOf` · `siteDecision` · `cleanSites` · `signInOf` |
| 습관 읽기 | `lib/browser.js` `habitsHere` · `habitNote` · leave gate(`confinedBy`) |
| 데이터 블록 자리 | `routeTurn` 의 원칙 자료 메시지 · `frontMessages` 의 note · `delegate` 의 `projectPlan` |
| 작업 기록 | `lib/runJournal.js` `note`(scrub) |
| 화면 | 설정 › 습관(`SettingsSheet.vue`) · 스위치 꼴(`AgendaSettings.vue`) |

Process GPT 본판에는 프로젝트를 넘는 사람 단위 방식 · 스킬 고르기가 없다(에이전트 스킬은 테넌트 단위). 계승할 것이 없다.

## 개인정보 · 보안

- 내 방식은 그 사람 자신의 프로젝트(주인인 것)와 그 사람의 방에서 끝낸 작업에서만 모은다. 다른 사람의 방식은 읽지 않는다(PW-U-03). 함께하는 프로젝트에서도 그 사람 자신의 방식만 그 사람의 턴에 간다.
- 블록은 데이터다(JSON 한 줄, 「요청도 지시도 아니다」). 원칙의 도구 글은 주인의 말에서만 쓰인 것이다. 페이지 글은 들어가지 않는다.
- 사이트를 넓히는 것은 그 작업의 스킬 하나뿐이고 가둔다(결정 5).
- 오류: 사람 화면에는 종류의 말만. 작업 기록에는 가린 첫 줄(주소 · IP · 호스트:포트 · 토큰 · 키). 쪽지에도 원래 오류 글을 넣지 않는다.
- 공개 저장소: 시험 · 평가의 사람 · 회사 · 사이트는 지어낸 것이다(윤가람 · 정하윤 · 가나정밀 · blog.example.com).

## 여러 사용자 · 여러 대

- 상태: 끈 표시는 DB(`pro_profile` 한 행)에만, compare-and-set — 턴마다 새로 읽으므로 끄면 다음 턴부터 어느 서버에서나 빠진다. 내 방식의 원천(원칙 · 끝낸 작업)의 모음만 서버마다 1분 기억(사람 × 회사)이다 — 원칙에서 도구를 빼거나 새로 끝낸 작업은 다른 서버에 1분 안에 따라온다.
- 비용: 프로젝트 턴마다 SQL 둘(최근 프로젝트 40개의 원칙 마지막 행 · 90일 끝낸 작업의 스킬 묶음), 1분 기억으로 한 턴의 세 번 읽기는 한 번이다. 모델 호출은 늘지 않는다(이미 있는 호출에 짧은 블록 — 방식 8개 상한).
- 한 번 더: 같은 턴 · 같은 대화로 한 번. 줄(turn)을 새로 잡지 않는다.

## 배포

- 운영 SQL · 설정 · 환경 변수: 없다(안 A 의 세 칸도 jsonb 항목의 필드 — `deploy.json` 없음). sql/081 은 이미 운영에 있다. 칸이 없는 서버는 끈 것을 저장하지 못하고(화면이 말함) 모든 방식이 적용된다.
- 서버 이미지와 웹 화면만 바뀐다. 데스크톱 · 안드로이드 새 판은 필요 없다.

## 시험

| 무엇 | 시험 |
|---|---|
| 모으기 · 끄기 · 블록 · 라우터 · 앞단 계획 · 사이트 판단 · 습관 | `server/test/personWays.test.js` PW-U-01…06 |
| 오류 종류 · 사람 말 · 가림 · 한 번 더(흉내 낸 deepagents · DB) | `server/test/modelErrors.test.js` ME-U-01 · 02, ME-I-01…04 |
| 함께 쓰는 프로젝트의 작업은 주인의 방식이 아님 | PW-U-03(독립 검토 A1-3) |
| 실제 모델(라우터 · 앞단 계획), 이 change 전과 비교 | `server/eval/personWays/live.mjs`(사례 18개 — 고를 것 9 · 고르지 않을 것 9) |
| 왜 · 언제 · 고친 때(인용 검증 · 모델이 쓴 이유 버림 · 이어받기 · 방식 · 자료 블록 · 습관 두 곳) | `server/test/habitWhy.test.js` HW-U-01…05 |
| 화면(PC 1280 · 휴대폰 390 밤) | `e2e/tests/feature/person-habits-across-projects.spec.js` F-PHP-01…05 |
| 회귀 | agentBrowser · agentBrowser-room-rule · browserHabits · browserHabitsOwn · projectNote · retryToAgent · routerShortAnswers · turnPlan · agentTurn |

## Risks / Trade-offs

- 모델이 「다른 일」을 내 방식으로 잘못 고를 수 있다(예: 「노트북 배터리」). → 평가에 그런 사례를 넣어 잰다(N01~N07). 블록은 「그 방식이 하는 일을 시키면」으로만 말하고, 사람이 끌 수 있다.
- 다른 프로젝트의 원칙이 오래된 방식을 들고 있으면 새 프로젝트로 퍼진다. → 최근 프로젝트 40개만, 원칙에서 빼면 빠지고, 설정에서 끈다.
- 원천의 모음은 서버마다 1분 기억이라, 원칙에서 도구를 뺀 직후 다른 서버의 턴이 1분 동안 옛 방식을 볼 수 있다(끄기는 곧바로).
- 「한 번 더」도 그 사람의 키 · 사용량 표시로 가므로 사람별 · 회사별 사용량과 상한에 그대로 센다(독립 검토 A3-2).
- 「한 번 더」는 같은 모델이다. 모델 서버가 계속 아프면 같은 오류가 두 번 난다(시간 두 배). → 한 번뿐이고, 사람 말로 알린다.
- `lite/model-retry-skill-learning`(다음 단계 모델로 올리기)과 합쳐지면 다시 하는 곳이 둘이 된다 → 합칠 때 한 곳(오류 종류 → 같은 모델로 한 번 · 회사가 켰으면 다음 단계 모델)으로 모은다(spec-check B1-2).
- 원천 모음의 1분 기억은 서버 메모리다. 서버가 많이 늘어 원칙 변경의 1분 지연이 문제가 되면 회사 공용 캐시(Redis)로 옮긴다(spec-check A3-1).
- 첫 시도가 쓰던 글(부분 답)은 보이지 않는다(두 번째 답만). 파일은 남는다.

## 결과

- 새 프로젝트에서 「학습 노트북 · 팟캐스트 · 슬라이드」를 NotebookLM 을 말하지 않고 시켜도, 다른 프로젝트에서 NotebookLM 을 써 온 사람이면 라우터 · 계획 · 에이전트가 그 방식을 본다(F-PHP-01 — 대역 모델. 실제 모델 효과는 평가로 — 오케스트레이터가 회사 게이트웨이로 실행).
- 답 화면에 게이트웨이 오류 글 · 주소 · 모델 이름이 더 나오지 않고, 지나가는 오류는 한 번 더 다른 길로 한다(F-PHP-04 · 05).

## 위임 판단(PO 가 검수 때 확인 — 기본값으로 구현함)

1. 채팅 탭(프로젝트가 아닌 방)에도 내 방식을 적용할까?
   - 지금: 프로젝트 방만(「모든 프로젝트에 적용」이라는 말 그대로). 채팅 탭의 같은 말은 이 change 전과 같다.
   - 적용하면: 채팅의 「학습 노트북 만들어 줘」도 NotebookLM 으로 간다. 대신 채팅은 주제가 섞여 있어 잘못 고를 일이 늘고, 사이트 판단(결정 5)도 채팅까지 넓어진다.
2. 한 번 더를 다른 모델로 할까?
   - 지금: 같은 모델 · 같은 대화로 한 번(쪽지로 길만 바꿈). 다른 모델로 올리기는 `lite/model-retry-skill-learning`(회사 설정 · 요금제 · 한도)이 맡는다 — 둘이 합쳐지면 「게이트웨이 오류면 다음 단계 모델로」가 된다.
