# ADR: 동의 한마디와 맥락이 정한 고르기에서 일이 멈추지 않는다

- 상태: 제안 · 2026-12-12
- 결정 기록: 없음(사용자 요청 「추측하여 이어서 목적에 맞게 수행하도록 하자」 · 위임 판단은 proposal 「확인할 것 · 위임 판단」)
- 스펙: `openspec/specs/browser-handoff` 「기다리는 작업에 입력창으로 답한다」 · 「작업에 주는 말은 그 작업으로 간다」 · 「맥락이 정한 고르기는 묻지 않고 이어 간다」(새), `openspec/specs/agent-browser` 「에이전트의 턴이 먼저 끝나면 결과가 에이전트에게 돌아간다」, `openspec/specs/turn-plan` 「메시지를 보내면 몇 초 안에 …」 · 「오래 조용할 때도 무엇을 하는지 보인다」
- 설계 노트: 이 문서 · 조사 `research/stall-points.md`
- PR: uengine-oss/process-gpt-lite (이 가지 `feat/carry-on-not-stall`)
- 작업 보드: lite/carry-on-not-stall

## Context

2026-12-12 휴대폰 캡처: 노트북 한도로 멈춘 NotebookLM 작업에 사람이 「삭제할 노트북 선택하자」 → Lite 「…말씀하신 대로 이어서 할게요」 → 사람 「그래」 → 계획 카드 「① 지울 노트북 선택 확인」 · 「요청을 읽는 중 8초」에서 멈췄다. 입력창 옆 작업 독은 주황(작업이 사람을 기다림)이었다.

조사(`research/stall-points.md`, 고치기 전 코드의 스냅숏에서 재현)에서 확인한 멈춤은 다음과 같다.
- 승인 카드를 기다리는 작업은 누름만 받도록 잠겨 있다. 입력창의 「그래」는 지시로만 붙고 카드는 8초 뒤에도 그대로였으며, 답은 「그 말대로 이어서 해요」였다(S1 · S2).
- 작업은 맥락이 정한 고르기(「어느 노트북을 지울까요?」)도 카드로 다시 물었다(S3).
- 앞단 계획은 사람이 이미 동의했는지 모른 채 「확인」 단계를 세우고, 에이전트는 계획대로 하라는 지시와 계획을 벗어나면 물으라는 약속을 받는다(S5).
- 작업이 있는 방의 앞단 판정은 차례로 돌며, 그동안 단계 줄은 「요청을 읽는 중」에 머문다. 판정 하나가 1.2초일 때 4.1초였다(S6).
- 에이전트가 시작한 작업에 입력창으로 답하면, 작업이 끝난 뒤 이어 하기가 「사람이 그 뒤에 썼다」로 막혔다. 다른 턴이 돌던 순간 끝난 작업은 이어 하기를 영영 잃었다(S7 · S8).

## Goals / Non-Goals

**Goals:**
- 사람이 이미 동의한 일과 맥락이 정한 고르기는 다시 묻지 않고 이어 간다.
- 정말 갈림길(되돌릴 수 없는 지우기 · 돈 · 바깥에 보내기)은 지금처럼 묻는다. 처음 하는 지우기는 한 번 묻고, 그 답은 입력창으로도 할 수 있다. 결제는 여전히 카드를 눌러야만 한다.
- 뜻은 모델(판정 · 계획 모델)이 읽는다. 낱말 · 정규식 규칙은 쓰지 않는다.
- 멈춘 것처럼 보이는 자리(「그 말대로 이어서 해요」인데 기다림, 「이어서 할게요」 뒤 침묵, 오래 같은 단계 줄)를 정직하게 말한다.

**Non-Goals:**
- NotebookLM 자체의 노트북 한도.
- 이어서 하는 작업의 카드를 채팅 아래로 옮기기(S4 — 기록 순서를 바꾸는 일이라 따로).
- 앞단 판정을 나란히 돌려 시간을 줄이기(S6의 나머지).
- 결제 · 계정 바꾸기 승인을 입력창으로 받기(2026-11-25 결정 그대로).

## Decisions

### 1. 승인 카드는 입력창의 동의 · 거절로도 답한다 — 결제가 될 수 있는 것만 빼고

기다리는 작업의 판정에, 입력창으로 답할 수 있는 승인 카드면 「동의」 · 「거절」 보기를 더한다. 동의가 0.85 이상이고 거절보다 높으면 카드의 「승인」을, 거절이 0.85 이상이고 동의보다 높으면 「취소」를 누른 것과 같다. 카드에는 「채팅으로 답함」이 보이고, 「다음부터 묻지 않기」는 카드에 보이던 그대로(기본은 켜짐) 따른다. 입력창으로 답할 수 있는지는 말이 아니라 구조로 정한다. 결제 카드를 고른 작업, 사려는 일을 시킨 작업, 동작 판정의 갈래가 결제 · 계정이거나 그 무게가 기준을 넘는 동작, 방금 승인한 결제가 있으면 누름만 받는다. 보관함 · 로그인 · 사람 확인도 누름만 받는다. 기준을 0.85로 둔 것은 그 승인이 되돌릴 수 없는 일을 진행시키기 때문이다. 답(0.7)보다 높게 잡았다.

**선택하지 않은 안:**
- 잠근 그대로 두고 「카드에서 눌러 주세요」만 답하기 — 캡처의 사람은 이미 「그래」로 답했다. 다시 누르게 하는 것은 다시 묻는 것이다(proposal 위임 판단).
- 모든 승인을 입력창으로 받기 — 2026-11-25 혼동한 판정이 결제를 승인한 일이 있어, 결제 · 계정은 그 결정을 그대로 둔다.
- 「그래」 같은 말을 낱말 목록으로 알아보기 — 원칙 위반이다(규칙 · 정규식 금지).

### 2. 누름만 받는 카드에 준 말에는 「카드에서 눌러 주세요」라고 답한다

지시로 전한 말이 잠긴 대기에 닿으면, 작업은 그 말을 카드가 눌린 뒤에 읽는다. 답 문구를 「그 말대로 이어서 해요」에서 「…카드에서 누르는 답을 기다리고 있어요 — 작업 카드에서 눌러 주세요」로 바꾼다.

**선택하지 않은 안:** 잠긴 대기에서는 지시를 받지 않기 — 받은 말을 버리게 되고(카드가 눌린 뒤 읽을 수 있는 말), 사람은 왜 아무 일도 없는지 모른다.

### 3. 고르기를 묻기 전에, 사람의 말 · 목표 · 원칙이 정했는지 판정한다(스킬 `carry-on`)

작업이 보기 고르기를 부르면 카드를 띄우기 전에 판정에 묻는다. 보기는 보기마다 「그것을 고른다」와 「사람이 직접 골라야 한다」다. 한 보기가 기준(0.7) 이상이고 「직접」보다 높으면 카드 없이 그 보기로 작업에 돌려주고, 작업 카드에 「맥락으로 골랐어요 · <보기>」를 남긴다. 판정은 고르기만 정한다. 그 보기는 사람이 고른 것으로 치지 않는다. 그래서 지우기의 의도 판정에서 「사람이 고른 것」 근거가 되지 않고, 처음 하는 지우기는 승인 카드로 한 번 묻는다. 질문 · 기준 · 기다림(6초) · 켜고 끄기는 스킬 묶음 `skills/carry-on`에 두어 회사가 고쳐 쓴다(같은 방식: `skill-refine-request`, `handover-intent`).

**선택하지 않은 안:**
- 브라우저 모델의 도구 설명에 「맥락으로 고르라」를 넣기 — 프롬프트 땜질이고, 모델마다 지키는 정도가 다르며, 측정 · 회사별 조정이 안 된다.
- 고른 보기를 사람의 고르기로 기록하기 — 지우기의 허락을 모델의 고르기가 대신하게 된다(처음 한 번 묻기를 건너뜀).

### 4. 앞단 계획은 「묻기만 하는 단계」를 표시하고, 서버가 뺀다

앞단 계획의 단계는 `{"text", "asks"}`다. `asks`는 사람이 묻게 해 달라고 하지 않았는데 사람에게 묻거나 확인 · 선택을 기다리기만 하는 단계다. 서버는 그런 단계를 카드와 에이전트에게 가는 계획에서 뺀다. 계획 모델이 이미 내는 `memory` · `dates`처럼 모델이 표시하고 구조로 처리한다. 정말 물어야 하는 것은 그 동작의 승인 카드와 에이전트의 질문(`request_human_input`)이 묻는다.

**선택하지 않은 안:**
- 「동의 뒤에는 확인 단계를 세우지 마라」를 계획 지시에 넣기 — 지시 문장으로 행동을 맞추는 땜질이다. 표시 필드는 평가(`server/eval/carryOn` PL-01~04)로 잴 수 있다.
- 동의 한마디에는 계획을 보내지 않기 — 「그래」만으로는 동의인지 알 수 없다. 이것도 결국 모델의 판단이라 별도 호출이 늘어난다.

### 5. 이어 하기: 그 작업에 간 말은 세지 않고, 다른 턴이 돌면 끝난 뒤 한 번 더 본다

사람 메시지가 그 작업의 답 · 승인 · 거절 · 지시로 처리되면 그 메시지에 `content.toTask = <작업 id>`를 남긴다. 이어 하기의 「그 뒤에 쓴 말」 세기는 그 작업에 간 말을 빼고 센다. 작업이 끝날 때 그 방에 다른 턴이 돌면 그 턴들이 끝나기를 기다린다(최대 15분, `PRO_HANDBACK_BUSY_MS`). 그 뒤 같은 조건으로 한 번 더 본다.

**선택하지 않은 안:** 「그 뒤에 쓴 말」 조건을 없애기 — 사람이 그사이 다른 일을 시켰는데 에이전트가 끼어들게 된다.

### 6. 정직한 단계 줄 · 이어 가기 실패의 한 줄

작업이 있는 방에서 말이 작업에 하는 말이 아니라고 읽히면, 단계 줄을 「어떻게 할지 정하는 중」으로 바꾼다. 이어 가기가 예외로 시작하지 못하면 채팅에 「작업을 이어서 하지 못했어요 …」를 남긴다.

**선택하지 않은 안:** 단계 줄에 판정마다 다른 글을 보이기 — 사람에게 내부 단계가 늘어날 뿐이다. 「요청을 읽는 중」이 끝없이 머무는 것만 없앤다.

## 그림

### 구조

```mermaid
classDiagram
  class agent["lib/agent.js handleTurn"] {
    <<module>>
    readWaiting · readResume (task words first)
    answerWaiting(approve) · steerBrowser
    markToTask(msgId, taskId)
    TP.stage routing
  }
  class BQ["lib/browserQueue.js"] {
    <<module>>
    typedApproval(w)
    waitOptions(w) approve · decline
    waitPick(p, w) APPROVE_BAR 0.85
    approvedText · declinedText · heldText
  }
  class browser["lib/browser.js"] {
    <<module>>
    waitForUser asking.typable · remember
    act approve: typable by card · goal · gate class
    act need_user: CO.chooseByContext
    answerWaiting(approve)
  }
  class CO["lib/carryOn.js"] {
    <<module>>
    chooseByContext(goal, words, plan, question, options)
    choosePick(p, n, minPick)
  }
  class pack["skills/carry-on"] {
    <<skill pack>>
    rules.json minPick · timeoutMs · enabled
    prompts/choose.md · choose-en.md
  }
  class AB["lib/agentBrowser.js handback"] {
    <<module>>
    wrote since: not content.toTask = rec.id
    busy: wait turns.done, then once more
  }
  class TP["lib/turnPlan.js"] {
    <<module>>
    frontMessages steps {text, asks}
    readPlan drops asks
  }
  class judge["lib/judge.js"] {
    <<module>>
    judge(state, question, options)
  }
  agent --> BQ
  agent --> browser
  agent --> TP
  BQ --> judge
  browser --> CO
  CO --> judge
  CO --> pack
  browser ..> AB : task ended
  AB --> agent : runTurn(handback)
```

### 흐름 — 캡처의 경우

```mermaid
sequenceDiagram
  actor P as 사람
  participant A as agent.js handleTurn
  participant Q as browserQueue (판정)
  participant B as browser.js 작업
  participant C as carryOn (판정)
  P->>A: 「삭제할 노트북 선택하자」
  A->>Q: readResume(멈춘 작업)
  Q-->>A: more (0.86)
  A-->>P: 「…말씀하신 대로 이어서 할게요」
  A->>B: goOn(resume, 지시)
  B->>C: need_user「어느 노트북을 지울까요?」 전에 chooseByContext
  C-->>B: o0 (0.84) — 카드 없음
  B-->>P: 작업 카드 「맥락으로 골랐어요 · 제목 없는 노트북」
  B-->>P: 승인 카드 「「제목 없는 노트북」을 삭제할까요?」(처음 한 번)
  P->>A: 「그래」
  A->>Q: readWaiting(승인 · typable)
  Q-->>A: approve (0.9)
  A->>B: answerWaiting(approve) → 카드 「승인 · 채팅으로 답함」
  A-->>P: 「…승인 카드에 「승인」으로 답했어요. 이어서 해요.」
  B->>B: 삭제 → 끝까지
```

### 흐름 — 다른 길

```mermaid
sequenceDiagram
  actor P as 사람
  participant A as agent.js
  participant Q as browserQueue
  participant B as browser.js
  participant H as agentBrowser handback
  P->>A: 「그래」(결제 승인 카드가 기다림)
  A->>Q: readWaiting(typable=false)
  Q-->>A: steer — 승인 보기 없음
  A->>B: steer (카드가 눌린 뒤 읽음)
  A-->>P: 「…작업 카드에서 눌러 주세요」 — 카드는 그대로
  Note over Q,A: 동의가 0.85 미만이면 카드는 그대로, 말은 예전 길
  B->>H: 에이전트가 시작한 작업이 끝남
  H->>H: 그 뒤 사람 말 = toTask 가 이 작업인 것 빼고 센다
  alt 다른 턴이 도는 중
    H->>H: 그 턴들 done 까지(≤15분) 기다린 뒤 한 번 더
  end
  H->>A: runTurn(handback)
```

배포 변화 없음(새 서비스 · 파드 · 외부 의존 없음, 새 환경 변수 `PRO_QUEUE_APPROVE_BAR` · `PRO_HANDBACK_BUSY_MS`는 기본값으로 돈다).

## 여러 사용자 · 여러 대일 때

- 승인 카드 · 작업 상태: 작업을 돌리는 서버의 메모리(작업은 그 사람의 브라우저를 쥔 서버에서 돈다 — 기존 임대 · 「다시 하기」 설계 그대로). 입력창의 답은 그 사람의 메시지를 받은 서버에서 판정되고, 그 서버에 작업이 없으면 답하지 못하고 예전 길(지시 · 그 밖)로 간다. 지금은 한 대로 운영하고, 늘릴 때는 기존 「작업에 답하기」와 같은 경로(주인 서버로 넘기기)를 탄다 — 이 change 가 새로 만드는 한계는 없다.
- `content.toTask`: 메시지 행(DB)에 있다. 어느 서버의 이어 하기도 같은 결과를 읽는다.
- 이어 하기 기다림: 작업을 돌린 서버의 메모리에서 기다린다. 그 서버가 다시 시작되면 그 이어 하기는 없다(결과는 카드에 남음 — 스펙에 적음). 여러 대에서도 이어 하기는 그 작업의 서버만 한다.
- 판정: 맥락이 정한 고르기는 고르기 카드마다 한 번(최대 6초), 승인 답은 기다리는 작업이 있을 때의 판정에 보기 둘이 늘 뿐이다. 사람별 상한은 기존 판정 · 작업 상한 그대로다.

## Risks / Trade-offs

- 판정이 동의를 잘못 읽으면 지우기가 진행된다. 0.85 기준, 반대보다 높아야 함, 결제 · 계정 제외, 카드의 「다음부터 묻지 않기」 그대로, 「채팅으로 답함」 표시로 줄인다. 실제 모델 평가 AP-01~10 으로 잰다.
- 맥락으로 고른 보기가 사람의 뜻과 다를 수 있다. 고른 것은 작업 카드에 보이고, 되돌릴 수 없는 일은 승인 카드가 따로 묻는다. 회사는 스킬의 `enabled` · `minPick`으로 조정한다.
- 계획 모델이 `asks`를 너무 많이 표시하면 계획 단계가 줄어든다. 사람이 요청한 확인은 남는지(PL-03)를 평가로 본다.
- router-short-answers(같은 날 열린 change)가 「그래」 같은 짧은 말을 앞단 라우터가 바로 답하게 하면, 작업에 하는 말 판정이 먼저 도는 지금 순서(작업 판정 → 방 판정 → 라우터)를 지켜야 한다. 두 change 를 합칠 때 확인한다.

## 결과

- 고치기 전(`research/before.txt`): 「그래」 → 지시로만 붙고 승인 카드 8초 뒤에도 기다림, 지울 노트북 보기 카드, 결제 카드에도 「그 말대로 이어서 해요」, 이어 하기 `wrote` · `busy` 로 멈춤.
- 고친 뒤(`research/after.txt`, 시험 CO-I-01~04 · CO-P-01 · CO-U-01~09 · F-CO-01~03): 위 흐름대로 끝까지 간다. 결과는 record.md 「시험」.
