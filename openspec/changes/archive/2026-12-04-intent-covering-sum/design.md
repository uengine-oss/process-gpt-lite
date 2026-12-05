# ADR: 앞단 모델이 판단 과정을 글로 쓴 뒤 붙인 JSON을 읽고, 의도 판정은 사람이 시킨 쪽 근거의 합으로 판단한다

- 상태: 채택 · 2026-12-04
- 결정 기록: 작업 보드 M-1204-05 위임 판단
- 스펙: `openspec/specs/agent-browser` 「사람이 시킨 일에 포함된 동작은 승인을 묻지 않는다」 · 시나리오 「앞단 모델이 판단 과정을 글로 쓴 뒤 JSON으로 답한 「tablet」(2026-12-04 운영)」
- 설계 노트: `docs/agent-browser/design.md` (2026-12-04 절)
- PR: uengine-oss/process-gpt-lite#208
- 작업 보드: M-1204-05
- 변경하는 결정: `../2026-12-03-plan-sites-and-carry-on/design.md` 결정 7(카드 없이 진행하는 기준) · 결정 8(앞단 모델에 다시 묻는 판정의 답)

## Context

2026-12-03에 의도 판정을 배포했다(결정 7 · 8). 승인 카드가 필요한 동작은 카드를 띄우기 전에 사람이 시키거나 동의한 일에 포함되는지 앞단 모델에 묻고, 첫 판정이 오지 않은 동작도 앞단 모델에 의도를 묻는다.

다음 날 아침 운영(07:51) 프로젝트 방 「링크 슬라이드 팟캐스트」의 NotebookLM 작업이 슬라이드 맞춤 설정 창의 「tablet …」에서 「이 동작이 무엇을 하는지 확인하는 판단이 이번에 답하지 않아, 승인한 뒤에만 해요.」 카드를 띄우고 멈췄다. 앞선 작업 기록에도 「승인」이 여러 번 쌓여 있었다. 사용자: 「지금 작업중인 것에 보니 여전한데..」.

운영 LiteLLM 기록과 같은 질문을 가상 데이터로 운영 프록시에 다시 물어 확인한 사실:

1. 07:50~08:05 사이 빠른 모델(frentis-ai-model) 호출 다섯 번은 2,048 토큰을 생각하는 데 모두 쓰고 14~15초 만에 잘렸다. 그 뒤 앞단 모델(claude-sonnet-5-5)이 4초 안팎에 답했다(프롬프트 약 2,450 토큰 — 의도 판정).
2. 앞단 모델은 회사 모델 프록시 뒤에서 판단 과정을 답 안에 글로 쓰고 맨 끝에 JSON을 붙인다. 프록시가 `thinking`을 떼어 내기 때문이다. 같은 질문 다섯 번 모두 그랬다(넷은 `<br>`이나 빈 줄 뒤, 하나는 ```` ```json ```` 울타리 안). 서버는 답 전체를 JSON으로 읽었으므로 다섯 번 모두 판정 결과가 오지 않은 것(`not JSON`)으로 처리됐다. 판정이 오지 않은 동작을 앞단 모델에 다시 묻는 두 번째 시도도 같은 이유로 결과를 받지 못하고 있었다.
3. 답을 읽었더라도 기준을 넘지 못했다. 다섯 번 모두 「포함된다」는 하나의 판단을 근거별로 나눠 답했다(사람의 말 0.56~0.68 · 계획 0.15~0.2 · 보기만 0.05~0.1). 처음 기준은 보기 하나의 확률이 0.7 이상이어야 했다.

## Goals / Non-Goals

**Goals:**
- 앞단 모델이 글 뒤에 붙인 JSON을 판정으로 읽는다. 무엇이 답인지 알 수 없는 응답은 예전처럼 판정으로 인정하지 않는다.
- 사람이 시킨 쪽의 근거를 하나의 판단으로 보고, 근거별로 나뉜 답도 기준을 넘을 수 있게 한다.
- 포함되지 않는 쪽의 기준(돈 · 계정 · 앞서 거절 · 다른 항목 · 그 밖의 합 0.15 미만)은 그대로 둔다.

**Non-Goals:**
- 빠른 모델의 첫 판정이 잘리는 비율(이 시간대 약 3분의 1)과 예산 · 대기 시간. 운영 기록에서 의도 판정이 실제로 통과하는지(`decision: intent`) 먼저 확인한다.
- 모델 프록시의 설정(`claude_compat` 훅). 다른 서비스도 함께 쓴다.

## Decisions

### 1. JSON을 요청한 답은 그대로 → 울타리 하나 → 맨 끝의 JSON 순서로 읽는다

JSON을 요청한 답(`response_format json_object`)이 그대로 읽히면 그대로 쓴다. 그렇지 않으면 답 전체가 울타리 하나인 경우 그 안을 읽는다. 그것도 아니면 답 맨 끝의 JSON을 읽는다 — 끝의 울타리, 또는 첫 여는 괄호에서 답 끝까지 이어지는 객체 · 배열. 다음 답은 예전처럼 「JSON 이 아니다」로 본다.
- JSON 뒤에 다른 말이 이어지는 답
- 끝의 JSON 앞에 있는 글에 다른 울타리나 여는 괄호가 있는 답 — 앞의 것이 답인지, 뒤의 것이 페이지 내용을 옮긴 것인지 알 수 없다
- 토큰 한도에서 잘린 답(`finish_reason: length`) — 끝에서 읽히는 것은 잘린 답의 안쪽 조각이다. 울타리 하나만 벗긴다.

파싱은 한 번만 한다. 모든 JSON 호출(앞단 계획 · 폴더 색인 등)에 함께 적용된다. 검토 대상: `server/lib/jsonReply.js`, `server/lib/llm.js`.

**선택하지 않은 안:**
- 프롬프트를 더 강하게 쓰기: 질문에는 이미 「Answer JSON only」라고 적혀 있었고, 다섯 번 모두 글을 먼저 썼다.
- 답 어디에서든 JSON을 찾기(마지막 것이나 가장 큰 것): 독립 검토에서 JSON이 둘이면 마지막 것이 선택되고, 페이지 내용을 옮긴 울타리가 답으로 읽히는 사례를 찾았다. 깊게 중첩된 글에서는 처리도 느렸다.
- 프록시에서 생각을 되살리기: 프록시는 다른 서비스도 함께 쓰는 공유 설정이다. 읽는 쪽에서 처리하는 편이 변경 범위가 작다.

### 2. 의도 판정은 사람이 시킨 쪽 보기의 합으로 판단한다

보기 가운데 사람이 시킨 쪽(고른 답 · 그 확인 · 사람의 말 · 방 규칙 · 계획 · 보기만)은 「포함된다」는 하나의 판단을 근거별로 나눈 것이다. 그래서 그 합이 0.7 이상이고, 그 가운데 가장 큰 값이 0.4 이상이며, 포함되지 않는 쪽(돈 · 계정 · 앞서 거절 · 다른 항목 · 그 밖)의 합이 0.15 미만일 때 카드 없이 진행한다. 작업 기록에는 포함 판단에 가장 크게 기여한 근거(`covered_by`)와 함께 합(`covered_p`)을 남긴다. 검토 대상: `server/lib/browser.js`(의도 판정의 기준 · 기록), `src/components/RunJournal.vue`.

처음 기준(보기 하나 0.7)은 조율자가 위임받아 정한 것이었다. 운영 프록시에서 받은 실제 답 다섯 개로 확인했다. 넷은 진행한다(포함되는 쪽 0.86~0.90 · 그 밖 0.10~0.14). 「그 밖」을 0.15로 답한 하나(포함되지 않는 쪽 합 0.19)는 여전히 카드를 띄운다. 처음 기준과 처음 읽기 방식으로는 다섯 개 모두 카드를 띄웠다.

**선택하지 않은 안:**
- 보기 하나 0.7을 그대로 유지하기: 실제 답 다섯 개가 모두 카드를 띄웠다.
- 보기 하나의 기준을 낮추기(예: 0.55): 근거 하나에만 실린 낮은 확신도 통과한다. 근거별로 나뉜 답은 합으로 보는 편이 질문의 뜻(포함되는가)에 맞다.

### 3. 합 기준으로 생기는 빈틈을 막는다(독립 검토, 같은 날)

같은 날 독립 검토에서 합 기준과 끝의 JSON 읽기에 있는 빈틈 일곱 개를 찾았고 모두 고쳤다. 끝의 JSON 읽기에 관한 셋(잘린 답 · JSON이 둘인 답 · 깊게 중첩된 글의 느린 처리)은 결정 1에 들어 있다. 나머지 넷은 다음과 같다.

- 포함되는 쪽 근거에 낮은 확률을 분산한 답(말 .28 · 계획 .28 · 보기 .30)은 모델이 확신하지 못한 것이다. 질문은 모르면 확률을 분산하라고 한다. 가장 큰 근거가 0.4 이상이어야 한다(`INTENT_TOP_FLOOR`). 운영의 실제 답은 0.56~0.68이었다.
- 보기마다 따로 점수를 매긴 답(합 1.75)을 합으로 나누면 「그 밖 .25」가 0.143이 되어 한도를 통과한다. 합이 1.05를 넘는 답은 판정으로 인정하지 않는다(`not adding up`). 백분율(합 95~105)은 나눈다.
- 고른 답 .35 · 말 .40이면 「말」을 근거로 포함된 것으로 기록되어, 고른 답이 소진되지 않고 다음 동작에도 적용될 수 있었다. 고른 답 · 확인에 0.15 이상이 실렸거나 그것 없이는 기준에 못 미치면 고른 답을 근거로 포함된 것으로 기록하고 다 쓴 것으로 본다.
- 페이지에 관한 글이 페이지의 JSON으로 끝나면(「The page shows {…}」) 어느 보기에도 가중치가 없는 답이 「보기만」으로 읽혔다. 가중치가 없는 답은 판정으로 인정하지 않는다(`no option`).

**선택하지 않은 안:**
- 포함되지 않는 쪽 기준도 합 대신 보기 하나로 판단하기: 포함되지 않는 쪽은 어느 하나라도 걸리면 카드를 띄워야 한다. 합으로 판단하는 지금이 더 엄격하다.

## 그림

그림은 origin/main(PR #208 병합 뒤)의 코드를 기준으로 한다. 의도 판정의 호출 시점은 `../2026-12-03-plan-sites-and-carry-on/design.md`의 「흐름 — 동작 판정」에 있다.

### 구조

```mermaid
classDiagram
  direction TB
  class browser["lib/browser.js 의도 판정"] {
    <<module>>
    EFFECT_BAR 0.7
    EFFECT_ASK_LIMIT 0.15
    INTENT_TOP_FLOOR 0.4
    COVERING by_answer, confirm, by_words, by_rule, by_plan, look
    NOT_COVERED money, account, declined, other_item, outside
    +readIntent(input, intent, keys, model) read
    judgeAction(input, all) 가중치 없으면 no option
    +intentGoes(read, keys) bool
    +coveredBy(read, keys) answer, words, rule, plan, look
  }
  class judge["lib/judge.js"] {
    <<module>>
    ALL_SUM_MAX 1.05
    viaLlm(state, question, options, all) read
    +allOf(options, j) probabilities
    +failKind(e) not JSON, not every option, not adding up, no option
  }
  class llm["lib/llm.js"] {
    <<module>>
    +chat(messages, model, json) msg
    +chatJson(system, user, model) json
  }
  class jsonReply["lib/jsonReply.js"] {
    <<module>>
    +unfenceJson(text) 울타리 하나의 안
    +jsonAtEnd(text) 맨 끝의 JSON
    +jsonBody(text) 그대로 아니면 울타리, 끝
  }
  class journal["pro_run_journal kind=effect"] {
    <<table>>
    data.decision intent
    data.intent · intent_p
    data.covered_by · covered_p
    data.unread_why
  }
  class runJournalView["src/components/RunJournal.vue"] {
    <<component>>
    요청 범위 · 합 covered_p
  }
  browser --> judge : judge(all) 앞단 모델
  judge --> llm : chatJson
  llm --> jsonReply : json 을 요청한 답
  browser --> journal : 동작마다 한 줄
  runJournalView ..> journal : 읽는다
```

### 흐름

```mermaid
sequenceDiagram
  autonumber
  participant G as effectGate
  participant J as judge.viaLlm(all)
  participant L as llm.chat
  participant X as litellm-proxy
  participant C as claude-sonnet-5-5
  G->>J: readIntent — 보기마다 확률을 JSON 으로
  J->>L: chatJson(response_format json_object, 1,000 토큰)
  L->>X: /v1/chat/completions
  X->>C: claude_compat 훅 — thinking 을 떼어 냄
  C-->>X: 판단 과정을 글로 + 끝에 JSON
  X-->>L: 같은 답(content)
  alt 그대로 JSON
    Note over L: 그대로 쓴다
  else finish_reason length
    Note over L: 울타리 하나만 벗긴다(끝은 찾지 않음)
  else 그 밖
    Note over L: jsonBody — 울타리 하나, 아니면 jsonAtEnd<br/>끝 뒤에 말 · 앞 글의 다른 괄호 · 울타리는 null
  end
  alt 읽을 JSON 이 없음
    L-->>J: 오류 not JSON · cut off · empty answer
  else JSON
    L-->>J: probabilities
    Note over J: allOf — 보기가 빠지거나 모르는 키는 not every option<br/>합 1.05 초과(백분율 제외)는 not adding up<br/>합이 1 보다 크면 나누고, 작으면 그대로
  end
  J-->>G: read 또는 via error(why)
  opt 어느 보기에도 가중치가 없음
    Note over G,J: judgeAction — no option, 판정 아님
  end
  alt intentGoes
    Note over G,J: 포함되는 쪽 합 0.7 이상 · 가장 큰 것 0.4 이상<br/>포함되지 않는 쪽 합 0.15 미만<br/>decision intent — 카드 없이<br/>coveredBy 가 고른 답이면 다 쓴 것으로
  else 그 밖 · 판정 아님
    Note over G,J: 승인 카드 — 답이 없었으면<br/>「확인하는 판단이 이번에 답하지 않아…」
  end
  Note over G,J: 작업 기록 effect<br/>intent_p · covered_by · covered_p · unread_why
```

### 배포

배포 변화 없음. 의도 판정은 이미 Lite 서버 → litellm-proxy(`claude_compat` 훅) → claude-sonnet-5-5로 전달되고 있었다. 바뀐 것은 Lite 서버가 그 답을 읽는 방법과 기준이다. 새 설정 · 서비스 · SQL은 없다.

## 여러 사용자 · 여러 대일 때

- 답 읽기와 기준 적용은 호출 하나 안에서 끝난다. 새로 저장하는 상태는 없다. 서버가 몇 대든 같다.
- 모델 호출 수는 늘지 않는다. 기존 호출의 답을 읽게 됐을 뿐이다. 판정 결과를 받아 카드가 줄면 사람의 대기 시간과 카드 수가 줄어든다.
- 고른 답을 다 쓴 것으로 처리하는 일은 그 작업의 메모리에서 한다(결정 7과 같다). 다른 서버에서 「다시 하기」로 이어지면 고른 답은 없고, 사람의 말 · 규칙 · 계획만 근거로 삼는다.
- 답 읽기는 모든 JSON 호출에 적용되므로, 다른 호출(앞단 계획 · 폴더 색인 등)도 글 뒤의 JSON을 읽게 된다.

## Risks / Trade-offs

- [끝의 JSON이 답이 아니라 옮겨 적은 페이지 내용이다] → 앞의 글에 다른 여는 괄호 · 울타리가 있으면 읽지 않는다. 보기에 없는 키가 있거나 가중치가 없으면 판정으로 인정하지 않는다.
- [합 기준이 확률이 분산된 답을 통과시킨다] → 가장 큰 근거가 0.4 이상인지도 함께 본다. 포함되지 않는 쪽은 합 0.15 미만이라는 기준을 유지한다.
- [끝에 JSON이 아닌 말이 붙은 답] → 예전처럼 판정으로 인정하지 않고 카드를 띄운다(BI-U-26).
- [빠른 모델의 첫 판정이 자주 잘린다] → 그런 동작은 앞단 모델의 의도 판정(4~5초)으로 넘어가 대기 시간이 15초 + 4~5초가 된다. 이번에는 바꾸지 않고 운영 기록을 본다.
- [다른 JSON 호출이 글 뒤의 JSON을 답으로 쓴다] → 위와 같은 조건(끝 뒤에 말이 없고, 앞의 글에 다른 괄호가 없음)일 때만이다. JSON이 아니던 답이 JSON으로 읽히는 쪽으로만 바뀐다.

## 결과

- 실제 답 다섯 개 가운데 넷은 카드 없이 진행하고, 「그 밖」이 0.15인 하나는 카드를 띄운다.
- 시험: JF-U-08 · 09 · 10(`server/test/llm-json-fence.test.js`), BI-U-08 · 26 · 27(`server/test/browserIntent.test.js`), F-AB-14(가짜 앞단 모델도 글 + JSON), 카탈로그 §118.
- 지켜볼 것: 운영 작업 기록 `effect` 행의 `decision: intent` · `covered_by` · `covered_p`, 그리고 `unread_why`의 `not JSON`이 줄었는지.
