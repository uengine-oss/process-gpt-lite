# ADR: 「계획에 넣기」로 고른 말에 지금 할 일이 있는지는 열어 둔 문서와 방금 만든 결과물을 함께 읽는 두 번째 판정으로 정하고, 지금 할 일이면 원칙에 넣은 뒤 일을 한다

- 상태: 채택 · 2026-12-05 (사용자 지시 12-05 「계획 승인을 기다리지 않고 바로 구현」 — 아래 「정한 것」의 세 물음은 추천안대로 위임 결정)
- 스펙: `openspec/specs/room-rules` 「프로젝트 방의 말은 먼저 방 판정을 받는다」 · 「계획에 넣는 말은 규칙을 덮어쓰지 않는다」 · 「계획에 넣는 말이 지금 할 일도 시키면 원칙에 넣고 그 일을 한다」(새) · 「원칙에만 넣은 칩에서 바로 일을 시킨다」(새), `openspec/specs/turn-plan` 「에이전트의 질문에 답하면 멈춘 자리부터 일을 이어 간다」
- 설계 노트: `docs/room-rules/design.md` 「2026-12-05 문서를 띄워 둔 채 시킨 말」
- PR: uengine-oss/process-gpt-lite 브랜치 `feat/open-doc-request-is-task`
- 이어지는 결정: D-1129-05(에이전트의 질문에 답한 내용을 계획에 넣어도 작업은 이어 간다)를 질문의 답이 아닌 말로 넓힌다
- 함께 보는 변경: `open-doc-live-edit-selection`(열어 둔 문서를 그 자리에서 고치기 · 고른 부분 칩) — 이 변경은 그 일이 시작되게 하는 데까지다. 열린 문서를 만들고 넘기는 곳(`src/stores/app.js` `send()`, `server/lib/agent.js` `delegate`)은 고치지 않았다

## Context

2026-12-05 녹화(42초)에서 사람은 프로젝트 방에서 AI가 방금 만든 실라버스 문서(md)를 편집기에 띄워 둔 채(머리에 「대화와 연결됨」) 「각 실라버스에서 장비 없이 소프트웨어 만으로 (시뮬레이터) 할 수 있는 부분과 장비가 필수인 영역을 표시해줘」라고 보냈다. 방에는 「원칙에 넣었어요: 각 실라버스 항목마다 … 구분해 표시한다. · 되돌리기 · 원칙 보기」 칩만 남았다. 사람이 「작업해」라고 다시 말하자 그제야 계획 카드가 떴다. 사용자: 「원칙에 넣는걸 그냥 작업의 결과로 지금 생각하는 것 같아」 · 「내가 이걸 띄운 채로 있기 때문에 이 문서에 반영해라고 하는 그 상황을 얘가 인식해야 될텐데」.

코드를 읽고 재현(`PP-I-27` 의 고치기 전 동작)으로 확인한 원인:

1. 프로젝트 방의 메시지는 다른 처리보다 먼저 방 판정(`server/lib/roomRules.js` `readRoom`)을 받는다. 판정이 읽는 상태는 계획(목적 · 지킬 것) · 규칙 · 이 사람의 브라우저 작업 · 메시지 원문 · 첨부 파일이 있는지뿐이었다. 화면에 열어 둔 문서도, 이 방에 방금 올라온 결과물도 읽지 않았다. 「각 실라버스」가 무엇을 가리키는지 모르는 판정에게 이 말은 「실라버스를 만들 때 지킬 조건」으로 읽혔다.
2. 화면은 편집기에 열린 문서를 메시지와 함께 보낸다(`openDoc`). 서버는 그 문서를 턴의 맥락(`store.openDoc`)에 두지만, 쓰는 곳은 에이전트에게 넘길 때(`delegate` 의 열린 문서 안내)뿐이다. 턴이 에이전트에게 가지 않으면 열린 문서는 아무 데도 쓰이지 않는다.
3. 방 판정이 「계획에 넣기」를 고르면 `server/lib/agent.js` 의 갈래는 그 말을 원칙에 넣고, 구조적 신호(링크 · 파일 · 기다리는 에이전트 질문의 답 · 이 방의 브라우저 작업)가 없으면 `noAgentTurn` 으로 턴을 칩에서 끝냈다.
4. 「원칙에 넣는 것」과 「지금 일하는 것」은 앞단 계획에서는 서로 다른 축(`memory` · `steps`)이지만, 방 판정에서는 한 번의 고르기 안에서 서로를 밀어낸다. 원칙이면서 지금 할 일인 말은 둘 중 하나만 고를 수 있었다.

## Goals / Non-Goals

**Goals:**
- 지금 할 일을 시킨 말이 원칙 칩에서 끝나지 않는다. 원칙에 넣더라도 그 일은 같은 턴에서 시작된다.
- 판정이 「사람이 지금 무엇을 띄워 두었는지 · 이 방에 방금 무엇이 만들어졌는지」를 사실로 안다. 그러나 그 사실만으로 갈래를 정하지는 않는다.
- 판정이 틀려 원칙에만 들어갔을 때도 사람은 다시 말하지 않고 단추 하나로 일을 시킨다.
- 원칙 · 되돌리기 · 원칙 보기 흐름과 규칙(규칙 정하기 · 규칙 실행 · 작업에 지시) 흐름은 그대로 둔다.
- 말의 뜻은 모델이 판정한다. 질문 · 보기의 글은 스킬 `project-plan` 에 두고 회사마다 고쳐 쓴다(정규식 · 낱말 목록 · 시스템 프롬프트에 넣지 않음).

**Non-Goals:**
- 열어 둔 문서를 그 자리에서 고치는 품질과 고른 부분 칩은 `open-doc-live-edit-selection` 이 맡는다. 이 변경은 기존의 열린 문서 경로(에이전트에게 「이 메시지는 그 열린 문서에 대한 것」을 알리고 실시간 편집 도구를 주는 것)를 그대로 쓴다.
- 메인 채팅(프로젝트 밖)은 방 판정이 없어 이미 일로 간다.
- 「규칙 정하기」에는 지금 할 일 판정을 두지 않는다. 「규칙을 바꿀까요?」에 이미 「이번 작업에만 적용」이 있다.
- 방 판정 · 지금 할 일 판정의 모델을 바꾸지 않는다(같은 `judge()` — 판정 서버, 없으면 빠른 모델).

## Decisions

### 1. 방 판정은 열어 둔 문서와 방금 만든 결과물을 「사실」로 읽는다

`roomState` 에 두 줄을 더한다(있을 때만 — 없으면 전과 같은 상태). ① `docLine`: 화면이 메시지와 함께 보낸 열린 문서(`craftLive.openDocOf` 가 다듬은 것)의 이름과 편집기 종류, 이 대화와 연결해 둔 문서라는 것. ② `outputsLine`: `roomOutputs.judgeOutputs` 가 고른 이 방의 사흘 안 결과물 카드 세 개(새것부터)의 이름 · 종류 · 만든 곳 · 언제. 결과물은 에이전트가 받는 「[이 방의 최근 결과물]」과 같은 `roomFiles` 로 고른다(지금 답하는 메시지와 그 메시지의 파일은 빼고, 같은 자리의 파일은 하나로 센다). 이름은 밖에서 온 값이므로 `roomOutputs.clean` 으로 제어 문자를 없애고 「」를 평범한 따옴표로 바꾸고 길이를 줄인다. 무엇을 하라는 말은 넣지 않는다. 스킬의 「그 밖의 말」 보기 글에 「열어 둔 문서나 방금 만든 결과물을 지금 고치거나 더하라는 일 포함」을 더했다. 열린 문서는 요청에 실려 온 것만 쓰고, 서버 프로세스가 가진 실시간 연결 목록(`liveOpen`)은 판정 재료로 쓰지 않는다. 결과물은 계획 · 규칙과 나란히 읽는다(`agent.js` — `ensureNote` · `ruleOf` 와 같은 때 시작).

**선택하지 않은 안:**
- 열린 문서가 있으면 구조적으로 늘 일로 보내기 — 편집기를 띄워 둔 채 원칙만 말하는 일(「앞으로 차시마다 장비 목록을 적자」)도 흔하다. 그런 때 열린 문서가 고쳐지면 원치 않는 편집이 된다. 열린 문서는 판정이 읽는 사실이어야 하고, 판정을 대신하면 안 된다.
- 「표시해」 · 「반영해」 같은 낱말로 지금 할 일 가리기 — 사용자 규칙 위반이다(2026-11-21 「정규식, 하드코드 등은 배제」).
- 에이전트 자료와 같은 결과물 다섯 개 · 천 자를 그대로 넘기기 — 판정 상태가 길어진다. 판정에 필요한 것은 「무엇이 방금 있었나」이므로 이름 세 개로 줄인다.

### 2. 지금 할 일인지는 「계획에 넣기」 뒤의 두 번째 판정이 정한다

방 판정이 「계획에 넣기」를 골랐고 구조적 신호(링크 · 파일 · 기다리는 질문의 답 · 이 방의 브라우저 작업)가 없을 때만 `readNow` 를 묻는다. 질문은 「이 말은 지금 할 일도 시키는가」, 보기는 `now`(지금 그 일을 해 달라는 말 — 열어 둔 문서나 방금 만든 결과물에 지금 반영 · 표시 · 고치라는 말, 지금 무엇을 만들어 달라는 말)와 `keep`(앞으로 지킬 방법 · 조건 · 정한 것만)이다. 상태(`nowState`)는 계획 · 열린 문서 · 최근 결과물(없으면 「없음」 줄) · 메시지다. 글은 `skills/project-plan/rules.json` 의 `room.now`(한국어 · 영어). 기준은 0.7(`NOW_BAR`) — 그 보기가 0.7 이상이고 다른 보기보다 클 때만 따르고, 그 밖과 판정 실패는 `unsure` 다. 이 판정은 원칙에 넣는 일(`addFromMessage` — 원칙 문장을 다듬는 모델 호출)과 동시에 시작한다(`Promise.all`). 판정이 「지금」이 아니라고 답하는 즉시 턴을 「원칙에 넣기」로 표시해(`noAgentTurn`) 뒤 메시지가 원칙 저장을 기다리지 않게 한다 — 고치기 전과 같은 기다림이다.

**선택하지 않은 안:**
- 방 판정에 보기 하나(「원칙이면서 지금 할 일」)를 더하기 — 겹치는 두 보기가 확률을 나눠 둘 다 0.7 에 못 미쳐 「그 밖의 말」로 떨어질 수 있다. 모든 프로젝트 방의 보기 목록과 회사 판 · 기존 시나리오가 함께 바뀐다. 두 번째 판정은 「계획에 넣기」 중 일부에만 들고 기존 보기를 건드리지 않는다.
- 앞단 계획(계획 카드)의 `memory` · `steps` 를 쓰기 — 앞단 계획은 늘 단계를 지어 내므로 「지금 할 일이 없다」를 말하지 못하고, 기준이 있는 판정도 아니다.

### 3. 지금 할 일이면 원칙에 넣고, 그 말은 평소 길로 간다(정한 것 1)

`now` 이면 `noAgentTurn` 을 부르지 않고 `pick` 을 `'other'` 로 바꿔 평소 길(열린 문서가 있으면 `delegate` 로 바로, 없으면 라우터 → 에이전트)로 보낸다. 방의 규칙이 있어도 `run_rule` 로 보내지 않는다 — 열린 문서 · 결과물에 대한 일이지 규칙의 대상(새 링크 · 파일)이 아니다. 저장한 계획이 있으면 이 턴의 계획(`store.plan`)을 바꿔 에이전트가 방금 넣은 항목을 읽는다. `store.noteDone` 은 그대로 켜 두어 턴 뒤의 계획 고치기는 하지 않는다(이 턴이 이미 계획을 바꿨다). 원칙에 넣지 못해도 일은 간다 — 가득 찼으면 「가득 찼어요」 안내와 바꿀 항목 단추가 일보다 먼저 남고, 이미 있거나 · 저장에 실패했거나 · 방의 주인이 아니면 따로 말하지 않는다(「이미 원칙에 있어요」 · 「원칙에 넣지 못했어요」는 턴이 칩에서 끝날 때만).

**선택하지 않은 안:**
- 일만 하고 원칙은 턴 뒤의 계획 고치기에 맡기기 — 사람이 「앞으로도」의 뜻으로 한 말이 다음 고치기까지 원칙에 없고, 앞단 계획이 남길 말이 아니라고 하면 잃는다.
- 원칙에 넣고 일은 칩으로 묻기(「지금 이 문서에도 반영할까요?」) — 판정이 지금 할 일이라고 확신한 말에서 사람을 한 번 더 멈추게 한다.

### 4. 원칙에만 넣은 칩에는 대상이 있을 때 「지금 반영하기」를 둔다(정한 것 3)

`keep` · `unsure` 이면 고치기 전처럼 칩에서 끝나고 에이전트는 부르지 않는다. 이때 대상(그 말을 보낼 때 열린 문서, 또는 사흘 안 결과물 — 구조적 조건)이 있고 칩이 생겼으면 `projectNote.offerApply` 가 칩에 `planChange.apply = {state: 'offered', said: 메시지 id, doc}` 를 적는다(`doc` 은 이름 · 편집기 · 카드 id · 주소 — 주소의 query 와 fragment 는 뺀다). 화면(`Message.vue`)은 그 칩에 「지금 반영하기」를 보이고, 누르면 `app.applyPlan` 이 `POST /api/threads/:id/note/apply {chipId, openDoc}` 을 보낸다(`openDoc` 은 누를 때 편집기에 열린 문서 — `send()` 와 같은 방식으로 따로 만든다). 서버(`server/index.js`, 「규칙을 바꿀까요?」의 `rule/confirm` 옆)는 `claimApply` 로 칩을 한 번 차지하고, 그 메시지 원문을 `runTurn({again: true, fresh: true, openDoc})` 으로 돌린다. `again` 은 메시지를 다시 올리지 않고 방 판정 · 습관 · 브라우저 작업 판정을 거치지 않는다. `fresh` 는 「이미 한 요청」 확인을 건너뛴다(사람이 단추로 직접 시킨 일이다). 대상 문서는 누를 때 열린 문서, 없으면 칩에 적어 둔 그때의 문서다. 둘 다 없으면 에이전트는 「[이 방의 최근 결과물]」을 받는다.

**선택하지 않은 안:**
- `onceTurn`(「이번 작업에만 적용」의 함수) 재사용 — 먼저 이 방의 브라우저 작업에 그 말을 건네려 한다. 열린 문서 · 결과물에 대한 일이 작업 지시로 새어 나갈 수 있어 `runTurn` 을 바로 부른다.
- 판정이 불확실하면 기본값으로 일하기 — 앞으로 지킬 것만 말한 문장에도 에이전트가 열린 문서를 고칠 수 있다.
- 모든 원칙 칩에 단추 두기 — 대상이 없는 방(「앞으로 답은 짧게」)에서는 누를 이유가 없는 단추가 된다.

### 5. 칩의 상태는 칩 메시지 행에 두고, 「한 번만」은 조건부 갱신으로 지킨다

`claimApply` 는 방의 주인인지(아니면 404) 본 뒤 `content->'planChange'->'apply'->>'state' = 'offered'` 인 행만 `applied`(와 `at`)로 바꾸는 갱신 한 번으로 칩을 차지한다. 바뀐 행이 없으면 이미 `applied` 면 409 「이미 반영을 시작했어요.」, 아니면 404 다. 메시지 원문을 찾지 못하면 되돌리고 404. 턴이 시작되지 못하면(`runTurn` 이 거부) `releaseApply` 가 `offered` 로 되돌린다. 바뀐 칩은 매번 `emit('message')` 로 화면에 가므로, 다른 기기 · 다시 연 화면도 같은 행을 읽는다. 「되돌리기」(`undoChange`)는 `planChange.undone` 만 바꾸므로 `apply` 는 그대로다 — 되돌린 칩에서도 누를 수 있다. SQL 마이그레이션은 없다.

**선택하지 않은 안:** 서버 메모리에 「누른 칩」 표시 — 앱 서버가 여럿이면 두 서버가 각각 한 번씩 턴을 시작한다.

### 6. 작업 기록과 회사 판

방 판정의 작업 기록 행(`pro_run_journal`, `agent` · `room`)에 `doc`(열린 문서가 있었나) · `outputs`(결과물 개수)를 더하고, 지금 할 일 판정은 행 `room_now`(`pick` · `p` · `via` · `ms` · `doc` · `outputs` · 판정 실패면 `unread`)로 남긴다. 이름과 메시지 글은 남기지 않는다. 작업 기록 화면(`RunJournal.vue`)은 「방 판정 · plan · 연 문서 있음 · 최근 결과물 2」 · 「지금 할 일 판정 · now · 원칙에 넣고 일을 이어 감」으로 읽는다. 회사의 `project-plan` 스킬 판은 고치기 전에는 `room` 이 있으면 그것만 썼다. 이제 `roomTexts` 가 질문 · 보기를 키마다 기본 판으로 채운다(회사가 고친 글은 그대로) — 이 변경 전에 복사한 회사 판에서도 `room.now` 를 빈 글로 묻지 않는다.

## 그림

### 구조

```mermaid
classDiagram
  direction LR
  class page["src/stores/app.js · Message.vue"] {
    <<component>>
    send() openDoc
    applyPlan(threadId, chipId)
    plan-change 칩 · 지금 반영하기
  }
  class route["server/index.js"] {
    <<service>>
    POST /api/threads/:id/messages
    POST /api/threads/:id/note/apply
  }
  class agent["lib/agent.js"] {
    <<module>>
    +runTurn(text, openDoc, again, fresh)
    handleTurn 방 판정 · 계획에 넣기 갈래
    +delegate(text) 열린 문서 안내
  }
  class roomRules["lib/roomRules.js"] {
    <<module>>
    RULE_BAR 0.7 · NOW_BAR 0.7
    +readRoom(rule, text, files, tasks, plan, doc, outputs)
    +roomState() · docLine() · outputsLine()
    +readNow(plan, text, doc, outputs)
    +nowPick(probabilities)
  }
  class judge["lib/judge.js"] {
    <<module>>
    +judge(state, question, options) probabilities
  }
  class projectNote["lib/projectNote.js"] {
    <<module>>
    +roomTexts(sk) 키마다 기본 판
    +addFromMessage(text, fromId) chip
    +offerApply(chipId, said, doc)
    +claimApply(chipId) chip · said · doc
    +releaseApply(chipId)
    +undoChange(chipId)
  }
  class outputs["lib/roomOutputs.js"] {
    <<module>>
    +judgeOutputs(threadId, userId, except) 세 개
    +roomFiles(messages, except)
    +clean(s, n)
  }
  class craftLive["lib/craftLive.js"] {
    <<module>>
    +openDocOf(x) 화면이 보낸 문서
  }
  class skill["skills/project-plan/rules.json"] {
    <<skill>>
    room.question · room.options
    room.now question · now · keep
  }
  class messages["pro_messages"] {
    <<table>>
    kind chip
    content.planChange.apply state · said · doc · at
  }
  class journal["pro_run_journal"] {
    <<table>>
    agent room data doc · outputs
    agent room_now data pick · p · via · ms
  }
  page --> route : 메시지 · 지금 반영하기
  route --> agent : runTurn
  route --> projectNote : claimApply · releaseApply
  route --> craftLive : openDocOf
  agent --> craftLive : openDocOf
  agent --> outputs : judgeOutputs
  agent --> roomRules : readRoom · readNow
  roomRules --> judge
  roomRules --> outputs : clean · ago
  roomRules ..> projectNote : roomTexts
  projectNote ..> skill : 질문 · 보기 글
  agent --> projectNote : addFromMessage · offerApply
  projectNote --> messages : 칩
  agent --> journal : room · room_now
```

### 흐름 — 문서를 띄워 둔 채 보낸 말

```mermaid
sequenceDiagram
  autonumber
  participant P as 화면
  participant T as handleTurn
  participant O as judgeOutputs
  participant R as readRoom
  participant N as addFromMessage
  participant W as readNow
  participant D as delegate
  P->>T: 메시지 + openDoc
  par 계획 · 규칙과 나란히
    T->>O: 이 방의 결과물
    O-->>T: 새것부터 세 개
  end
  T->>R: 계획 · 규칙 · 메시지 · 열린 문서 · 결과물
  R-->>T: pick
  Note over T: 작업 기록 room 행 doc · outputs
  alt 그 밖의 말
    T->>D: 평소 길, 열린 문서가 대상
  else 계획에 넣기 · 링크 · 파일 · 질문의 답
    T->>N: 원칙에 넣기
    T->>D: 고치기 전과 같이 이어 감
  else 계획에 넣기 · 그 밖
    par 동시에
      T->>N: 원칙에 넣기
    and
      T->>W: 지금 할 일도 시키나
    end
    W-->>T: now · keep · unsure
    N-->>T: 칩 · 가득 참 · 이미 있음 · 실패
    Note over T: 작업 기록 room_now 행
    alt now
      T->>D: 그 말 + 새 계획, 열린 문서가 대상
      D-->>P: 계획 카드 · 문서 편집 · 답
    else keep 또는 unsure
      T->>N: offerApply, 대상이 있을 때만
      T-->>P: 칩, 대상이 있으면 지금 반영하기
    end
  end
```

### 흐름 — 「지금 반영하기」

```mermaid
sequenceDiagram
  autonumber
  participant P as 화면
  participant A as POST note/apply
  participant N as claimApply
  participant M as pro_messages
  participant T as runTurn again
  participant D as delegate
  P->>A: chipId + 지금 열린 openDoc
  A->>N: 칩 차지
  N->>M: 주인인가
  alt 주인이 아님
    N-->>A: 404
    A-->>P: 404
  else 주인
    N->>M: apply.state offered 를 applied 로
    alt 바뀐 행 없음
      N-->>A: 409 또는 404
      A-->>P: 409 이미 반영을 시작했어요
    else 바뀜
      N-->>A: 칩 · 메시지 원문 · 그때의 문서
      A-->>P: 200, 칩은 반영을 시작했어요
      A->>T: 원문, 지금 열린 문서 또는 그때의 문서
      T->>D: 방 판정 없이 한 번의 요청
      opt 턴을 시작하지 못함
        A->>M: releaseApply, offered 로 되돌림
      end
    end
  end
```

배포 변화 없음 — 같은 Lite 서버가 같은 판정(판정 서버 또는 빠른 모델)과 같은 에이전트 서비스를 부른다. SQL · 환경 설정 · k8s 값도 더하지 않는다.

## 여러 사용자 · 여러 대일 때

- **상태를 두는 곳**: 열린 문서는 각 메시지 요청 · 단추 요청에 실려 온다. 화면이 보낸 것만 판정 재료로 쓰고, 앱 서버 프로세스가 가진 실시간 연결 목록은 쓰지 않는다. 그래서 요청이 어느 서버에 닿아도 판정이 같다. 결과물 · 계획 · 칩의 「지금 반영하기」 상태는 모두 데이터베이스(`pro_messages`)에 있다. 이 변경은 서버 메모리에 새 상태를 두지 않는다.
- **소유와 한 번만**: 「지금 반영하기」는 칩 행의 조건부 갱신으로 소유를 정한다. 두 서버에 동시에 닿은 두 번의 누름 중 하나만 턴을 시작하고, 다른 하나는 409를 받는다(`PP-I-30` 동시 두 번). 누를 수 있는 사람은 계획과 같이 방의 주인뿐이다.
- **상한과 줄**: 판정 호출은 「계획에 넣기」 중 구조적 신호가 없는 말에만 하나 는다. 판정 서버 · 모델 프록시의 한도가 상한이고, 한도에 걸려 답이 없으면 `unsure` — 원칙 칩과 「지금 반영하기」로 끝난다(일을 잘못 시작하지 않는다). 시작되는 일은 메시지 하나와 같은 에이전트 턴이다. 이 방의 다른 턴과 같은 줄(`turns.enqueue`)에 서고, 에이전트 서비스의 사람별 · 회사별 한도도 지금과 같다.
- **서버 장애**: 「반영을 시작했어요」로 바뀐 뒤 턴이 돌기 전에 서버가 죽으면 그 일은 시작되지 않고 단추는 눌린 채로 남는다. 지금 모든 턴과 같은 한계이고, 사람은 다시 말하면 된다(위험에 적음).
- **늘고 줄 때**: 앱 서버를 늘려도 바뀌는 것이 없다. 작업 파드는 이 변경과 관계없다.

## Risks / Trade-offs

- [지금 할 일 판정이 앞으로 지킬 것만인 말을 지금 할 일로 읽어 열린 문서를 고침] → 기준 0.7 을 지킨다. 개발 게이트웨이의 빠른 모델로 잰 「앞으로 지킬 것만」 문장 셋(차시마다 장비 목록 · 11-25 세부 지시 · 답은 짧게)은 3회씩 모두 keep 0.82~0.95, now 0 이었다(`openspec/specs/room-rules/e2e/results/open-doc-request-live-1205.txt`). 운영 판정 서버로는 배포 뒤 작업 기록으로 본다. 오판이 보이면 보기 글을 고친다(스킬). 고친 문서는 편집기 · 문서의 판에서 되돌린다.
- [판정이 지금 할 일을 앞으로 지킬 것만으로 읽음] → 「지금 반영하기」로 한 번에 시킨다. 작업 기록에서 `room_now` 분포와 단추를 누른 비율을 오판 지표로 본다.
- [파일 이름으로 판정을 흔드는 글] → 이름은 자료 줄에만 넣는다(제어 문자 제거 · 「」 바꿈 · 길이 제한 — `PP-U-17`). 질문 · 보기는 스킬의 고정 글이다. 판정이 흔들려도 결과는 두 갈래(일 · 칩) 중 하나이고, 권한이 넓어지지 않는다.
- [「계획에 넣기」 턴의 지연] → 두 번째 판정을 원칙 저장(모델)과 나란히 하고, 「지금」이 아니면 그 즉시 턴을 「원칙에 넣기」로 표시한다. 고치기 전보다 판정 한 번(판정 서버 수 ms ~ 빠른 모델 1초 안팎)만큼 뒤 메시지의 기다림이 늘 수 있다.
- [회사 판 스킬의 옛 글] → 키마다 기본 판으로 채운다(`PP-U-20`). 회사가 `room.now` 를 고치면 회사 글이 먼저다.
- [함께 진행하는 `open-doc-live-edit-selection` 과 같은 파일을 고침] → 이 변경이 고친 곳: `server/lib/agent.js` 의 방 판정 · 계획에 넣기 갈래, `src/stores/app.js` 의 새 함수 `applyPlan`(`send()` 는 그대로), `src/components/Message.vue` 의 원칙 칩, `server/index.js` 의 새 경로. 열린 문서를 만들고 에이전트에게 넘기는 곳(`send()` 의 `openDoc`, `delegate` 의 `live` · `liveHint`)은 고치지 않았다. 병합 순서에 따라 나중 PR 이 main 을 합친다.

## 결과

- 시험: 단위 `server/test/open-doc-request.test.js`(PP-U-17~21), 통합 `server/test/projectPlan.integration.test.js`(PP-I-27~31 — 실제 DB · 실제 턴, 판정 · 모델 · 에이전트는 가짜), Playwright `e2e/tests/feature/project-plan.spec.js`(F-PP-11~14 — 자기 스택, PC · 휴대폰 390 밝은 · 밤). 회귀 카탈로그 `e2e/README.md` §127. 결과 수는 tasks.md · PR 본문.
- 실제 모델(개발 게이트웨이의 빠른 모델, 판정 서버 없이, 3회씩): 녹화 문장의 방 판정은 사실 없이 other 0.72, 열린 문서 · 결과물과 함께 other 0.95 — 사실이 판정을 더 또렷하게 한다. 지금 할 일 판정은 녹화 문장(열림 · 닫힘) now 0.92~0.95, 지킬 것만 셋 keep 0.82~0.95. 11-25 세부 지시는 결과물이 있어도 plan 0.82 그대로.
- 지켜볼 것: 작업 기록 `room` 행의 `doc` · `outputs`, `room_now` 의 `pick` 분포와 걸린 시간, 「지금 반영하기」를 누른 비율, 녹화 문장의 실제 모델 판정(문서 열림 · 닫힘)과 「앞으로 지킬 것만」 문장 세트의 오판 수.

### 정한 것(위임 — 사용자 지시 12-05 「바로 구현」)

| # | 물음 | 선택지 | 정한 것 |
|---|---|---|---|
| 1 | 원칙이면서 지금 할 일인 말 | (A) 원칙에 넣고 바로 일한다 · (B) 일만 하고 원칙은 턴 뒤 계획 고치기에 맡긴다 · (C) 원칙에 넣고 일은 칩으로 묻는다 | (A) — 사람의 말을 잃지 않고, 잘못 넣었으면 되돌리기 한 번 |
| 2 | 열어 둔 문서의 취급 | (A) 판정의 재료(사실)로만 읽고 모델이 정한다 · (B) 열린 문서가 있으면 늘 일로 보낸다 | (A) — 원칙만 말할 때 문서를 고치는 위험이 없다 |
| 3 | 「지금 반영하기」 단추 | (A) 원칙에만 넣은 칩에 대상(열린 문서 · 사흘 안 결과물)이 있을 때만 · (B) 원칙에만 넣은 칩마다 · (C) 두지 않는다 | (A) |
