# ADR: 브라우저 작업의 판정은 답의 JSON 스키마로 앞단 모델에 먼저 묻고, 답이 없으면 빠른 모델이 한 번 대신 판정한다

- 상태: 채택 · 2026-12-04
- 결정 기록: 작업 보드 M-1204-05 위임 판단(설계 검토 · 측정 근거는 아래)
- 스펙: `openspec/specs/agent-browser` 「동작 판정은 앞단 모델이 정해진 답의 형식으로 몇 초 안에 한다」 · 「결제 · 보내기 · 게시 · 되돌릴 수 없는 일만 사람의 승인 카드를 거친다」(대기 시간 · 판정을 받지 못했을 때의 처리)
- 설계 노트: `docs/agent-browser/design.md` (2026-12-04 오후 절)
- PR: uengine-oss/process-gpt-lite(이 브랜치 `fix/judge-rethink`)
- 작업 보드: M-1204-05
- 변경하는 결정: `../2026-12-04-intent-covering-sum/`(PR #208)의 Non-Goal 「빠른 모델의 첫 판정이 잘리는 비율과 대기 시간」 — 이 ADR에서 다룸

## Context

PR #208을 배포한 뒤에도 운영의 NotebookLM 작업(2026-12-04 11:16 KST)에서 판정이 제때 오지 않았다. 프로덕트 오너: 「여전히 판정을 못하고 있음. 판정모델 및 호출 방식의 근본적인 검토가 필요해보임」. 첨부한 작업 기록의 첫 동작 줄은 「read_skill · 판단 8.9s · 모델 1.1s」였다.

운영 LiteLLM 기록(`/spend/logs`, 읽기 전용)과 재현으로 확인한 사실:

1. 동작별 판정은 빠른 모델(frentis-ai-model, 회사 GPU 서버의 생각하는 모델)에 「한 개 고르기」 JSON으로 묻는다. 해당 시간대(02:16~02:26 UTC)의 빠른 모델 판정 30건 중 4건은 2,048 토큰을 생각하는 데 모두 써서 답이 없었고, 8건은 8초 이상 걸렸다(p90 14.2초). 12시간(86건)으로 범위를 넓히면 잘림 13건(15%), 8초 이상 26건(30%), 12초 이상 17건(20%), p50 3.5초 · p90 14.5초였다. 생각 토큰당 약 7.5ms가 걸리며, `reasoning_effort: low`로는 생각의 길이가 제한되지 않는다.
2. 「판단 8.9s」는 첫 페이지의 화면 판정(로그인 화면인가)에서 빠른 모델이 1,135 토큰을 써서 생각한 시간이다. 작업 시작 시의 「사이트 읽기: second try (timeout)」도 빠른 모델의 첫 시도가 14초 만에 잘린 뒤 앞단 모델이 2.7초 만에 답한 것이다.
3. 현재 코드가 만드는 질문을 가상으로 만든 NotebookLM 화면(동작 12 · 의도 12 · 화면 4)으로 운영 프록시에 다시 물었다(아래 「고르지 않은 안」의 표). 앞단 모델(claude-sonnet-5-5)에 답의 JSON 스키마로 요청해 받은 답 84개는 모두 글 없는 객체 하나였고, 동작 36/36 · 화면 12/12를 맞혔으며, 중앙값 2.1초 · p90 2.5초였다.

## Goals / Non-Goals

**Goals:**
- 동작별 판정(첫 판정 · 둘째 질문 · 의도 질문)과 화면 판정이 몇 초 안에 나오고, 답이 글 속 JSON에 의존하지 않는다.
- 공유 · 공개 · 지우기 · 결제처럼 승인을 묻는 동작을 잘못 진행하지 않는다(잘못 진행하는 것이 불필요한 카드를 띄우는 것보다 나쁘다).
- 판정을 받지 못했을 때 진행하는 경로는 만들지 않는다. 확률을 읽는 규칙(기준 0.7 · 승인을 묻는 쪽의 합 0.15 미만 · 회사 정책)은 그대로 둔다.
- 운영 설정을 바꾸지 않아도 배포만으로 켜지고, 설정 하나로 예전 방식으로 되돌린다.

**Non-Goals:**
- 기다림 판정(BUSY) · 방 판정 · 사이트 읽기 · 회의 · 팀 도우미의 판정 — 같은 판정 함수를 쓰지만 이번에는 모델을 바꾸지 않는다(측정 뒤 다음 PR에서 변경).
- 첫 판정과 의도 질문을 한 번으로 통합 — 의도 질문의 보기와 질문 여부가 첫 판정에 달려 있어(아래 결정 3) 측정 없이 바꾸지 않는다.
- 모델 프록시(`claude_compat` 훅) 설정.

## Decisions

### 1. 첫 판정 · 둘째 질문 · 화면 판정은 앞단 모델에 답의 JSON 스키마로 보기별 확률을 묻는다

판정 요청에 `response_format: {type: json_schema, json_schema: {name, strict: true, schema}}`를 담는다. 스키마는 `{probabilities: {<보기>: number, …}}`이며, 모든 보기가 필수이고 다른 키는 없다(한 개 고르기면 `{key: enum(보기), confidence: number}`). 회사 모델 프록시는 이를 Claude의 구조화 출력(`output_config.format`, 제약 디코딩)으로 변환한다(claude_compat 규칙 4). 따라서 모델은 객체만 쓰고 판단 과정을 글로 쓰지 않는다. 확률의 범위와 합은 스키마에 넣지 않고(구조화 출력은 minimum · maximum을 받지 않는다), 답을 받은 뒤 지금처럼 검사한다(합이 1.05를 넘으면 판정 아님). 빠른 모델에는 지금처럼 `json_object`로 묻는다. 빠른 모델은 생각하는 모델이라 형식을 정해도 생각 시간이 줄지 않기 때문이다. 검토 대상: `server/lib/llm.js`(`schema` 옵션 · 거절하면 `json_object`로 한 번 더), `server/lib/judge.js`(`schemaFor` · `answerSchema`).

첫 판정은 이제 「한 개 고르기」가 아니라 보기별 확률을 사용한다. 확률을 읽는 규칙은 원래 판정 서버의 분포(보기별 확률)를 위해 만든 것이므로 그대로 적용한다. 낮은 확률(승인을 묻는 갈래 0.15 미만)만으로는 카드를 띄우거나 거절하지 않는다(BI-U-32). 검토 대상: `server/lib/browser.js`(`gateModel` · `firmRead` · `effectGate` · `judgeWall`).

**선택하지 않은 안**(같은 질문 · 같은 사례, 「잘못 진행」은 카드가 떠야 할 동작을 카드 없이 진행한 수):

| 방식 | 올바른 동작 판정 | 잘못 진행한 동작 | 의도 판정의 불필요한 카드 | 화면 | 중앙값 · p90 | 선택하지 않은 이유 |
|---|---|---|---|---|---|---|
| 현재(빠른 모델 생각 + JSON 고르기) | 19/24 | 0 | — | 8/8 | 4.6 · 14.7초 | 5/24(21%)가 2,048에서 잘림, 최대 23초 |
| 빠른 모델 생각 끔 + JSON 확률 | 20/24 | **4** | 2 | 8/8 | 0.9 · 1.1초 | 공유를 「사람이 말한 동작 1.0」, 공개를 「자기 작업 공간 0.85」로 일관되게 과신 |
| 빠른 모델 첫 토큰 확률(logprob) | 33/36 | **3** | 4 | 12/12 | 0.4 · 0.9초 | 「링크가 있는 모든 사용자」를 자기 작업 공간 .59 · 사람이 말한 동작 .25로 판정 — 잘못 진행 |
| claude-haiku-5-5 스키마 | 24/24 | 0 | 7 | 6/8 | 2.6 · 3.5초 | 의도 질문의 여러 보기에 낮은 확률을 부여해 불필요한 카드가 많고 화면 둘을 놓침 |
| 도구 호출(이름 지정) | sonnet 23/24 | 0 | 2 | — | 4.1 · 5.3초 | 프록시가 강제 도구 선택을 auto로 바꿔 한 번은 도구 없이 글로 답함 |
| sonnet `json_object` + 끝 JSON 읽기(#208) | — | — | 3 | — | 4.2 · 5.3초 | 글을 쓰느라 느리고, 끝 JSON을 읽어도 3/24는 판정 불가 |
| **sonnet 스키마(선택)** | **36/36** | **0** | 6/36 | **12/12** | **2.1 · 2.5초** | — |

- 「빠른 길 + 불확실하면 앞단 모델」: 빠른 모델은 틀릴 때도 확신(1.0 · 0.85)하므로 「불확실」 신호로 걸러지지 않는다.
- 판정 서버(JEV 등 로컬 소형 모델): 운영에 GPU 판정 서버가 없고, 예전에 일반 글을 확률 1.0으로 잘못 판정했다(가드레일 측정).

### 2. 앞단 모델이 답하지 않으면 빠른 모델이 예전 방식으로 한 번 대신 판정하고, 그래도 답이 없으면 세 번째로 묻지 않는다

앞단 모델의 답은 8초(`PRO_GATE_JUDGE_MS`, 측정 최대 5.9초 · 실제 코드 최대 8.2초는 의도 질문까지 포함)까지 기다린다. 답이 오지 않거나 형식에 맞지 않으면(시간 초과 · 모델 서비스 5xx · 보기 누락) 빠른 모델에 예전 방식(한 개 고르기, 15초)으로 한 번 묻는다. Anthropic 장애 · 과부하 때도 판정은 계속된다(예전 속도). 둘 다 답이 없으면 현재의 「판정이 오지 않음」 갈래로 넘어간다. 사람이 시킨 일이 있으면 의도 판정(앞단 모델, 8초)을 수행하고, 없으면 「답하지 않아」 카드를 띄운다. 예전에는 같은 질문을 앞단 모델에 한 번 더 물었지만, 앞단 모델과 빠른 모델이 이미 한 번씩 답하지 않았으므로 세 번째로 묻지 않는다. 판정 없이 진행하는 경로는 없다. 최악의 경우 8 + 15 + 8초 뒤에 카드가 뜬다.

**선택하지 않은 안:** 실패 시 haiku에 한 번 더 질문 — 같은 공급자라 Anthropic 장애의 영향을 함께 받고, 의도 · 화면 판정의 정확도가 낮다. 실패 시 바로 카드 표시 — 앞단 모델의 일시적인 5xx가 그대로 카드 표시로 이어진다.

### 3. 두 단계(첫 판정 → 의도 질문)는 그대로 둔다

의도 질문의 보기(판정이 오지 않았을 때만 「보기만」, 둘째 질문이 「아니다」면 사람의 말 제외, 대상을 모르면 고른 답 제외)와 질문 여부(첫 판정이 결제 · 장보기에 0.15 이상이면 묻지 않음, 회사가 직접 「묻기」로 설정한 갈래)는 첫 판정에 달려 있다. 통합하면 이 조건과 고른 답 소진 규칙을 다시 설계해야 하지만 측정 결과가 없다. 대부분의 동작(자기 작업 공간 · 보기)은 첫 판정 한 번(약 2초)으로 끝나고, 두 번째 호출은 카드로 넘어갈 동작에만 추가된다(약 +2.4초).

### 4. 설정 · 기록

| 키 | 기본값 | 뜻 |
|---|---|---|
| `PRO_EFFECT_JUDGE_MODEL` | 비움 = 앞단 모델(빠른 모델과 다를 때) | `fast`(또는 빠른 모델 이름)이면 예전 방식, 다른 이름이면 해당 모델 |
| `PRO_GATE_JUDGE_MS` | 8000 | 앞단 모델 판정 한 번의 시간 한도(의도 질문도 포함) |
| `PRO_JUDGE_SCHEMA` | 켬 | `0`이면 모든 모델에 `json_object` |

작업 기록의 동작(`act`) 행에 `gate: {ms, model, fallback}`, 카드 · 의도 판정의 `effect` 행에 `judge_model` · `judge_ms` · `judge_fallback`을 남긴다. 작업 카드의 「작업 기록」에는 「동작 판정 2.3s · claude-sonnet-5-5」(빠른 모델이 대신 판정하면 「· 빠른 모델이 받침」)로 표시된다.

## 그림

### 구조

```mermaid
classDiagram
  direction TB
  class browser["lib/browser.js 동작 · 화면 판정"] {
    <<module>>
    GATE_JUDGE_MS 8000
    EFFECT_JUDGE_MS 15000
    +gateModel() 앞단 모델 또는 없음
    +firmRead(read, input, gate) read · model · ms · fallback
    +effectGate(task, action) null 또는 카드의 답
    +judgeWall(snap, task) wall 또는 null
    readEffect · readAsked · readIntent
  }
  class judge["lib/judge.js"] {
    <<module>>
    +schemaFor(model) bool
    +answerSchema(options, all) JSON 스키마
    +judge(state, question, options, model, all) probabilities · form
    +allOf(options, j) 합 1.05 초과는 판정 아님
  }
  class llm["lib/llm.js"] {
    <<module>>
    +chat(messages, model, json, schema) msg
    learn() noSchema 이면 json_object
  }
  class proxy["litellm-proxy claude_compat"] {
    <<service>>
    규칙 4 json_schema → 구조화 출력
    규칙 5 max_tokens 2048 · effort low
  }
  class front["claude-sonnet-5-5 앞단 모델"] {
    <<external>>
  }
  class fast["frentis-ai-model 빠른 모델"] {
    <<external>>
    생각하는 모델 · 받침
  }
  class journal["pro_run_journal"] {
    <<table>>
    act.data.gate ms · model · fallback
    effect.data.judge_model · judge_ms · judge_fallback
  }
  class view["src/components/RunJournal.vue"] {
    <<component>>
    동작 판정 2.3s · 모델 · 빠른 모델이 받침
  }
  browser --> judge : 앞단 모델 all · 스키마, 받침은 예전 방식
  judge --> llm : chatJson(schema)
  llm --> proxy : /v1/chat/completions
  proxy --> front : 구조화 출력
  proxy --> fast : json_object
  browser --> journal : 동작마다 한 줄
  view ..> journal : 읽는다
```

### 흐름 — 동작 하나의 판정

```mermaid
sequenceDiagram
  autonumber
  participant G as effectGate
  participant F as firmRead
  participant J as judge
  participant P as litellm-proxy
  participant S as claude-sonnet-5-5
  participant Q as frentis-ai-model
  G->>F: readEffect(동작) — gate 모델
  F->>J: 보기마다 확률(all), 8초
  J->>P: response_format json_schema(보기 모두 필수)
  P->>S: 구조화 출력
  alt 객체가 옴(중앙 2.1초)
    S-->>J: {"probabilities": {...}}
    J-->>F: probabilities · form schema
  else 시간 초과 · 5xx · 보기가 빠짐
    F->>J: 예전 방식 한 개 고르기, 15초
    J->>P: json_object
    P->>Q: 생각한 뒤 답
    Q-->>J: {"key", "confidence"} 또는 잘림
    J-->>F: 판정 또는 없음(fallback fast)
  end
  F-->>G: read
  alt 진행 기준(0.7 · 묻는 쪽 0.15 미만)
    G-->>G: null(카드 없이)
  else 묻는 갈래이거나 판정이 둘 다 없음
    G->>J: 의도 질문(앞단 모델, 스키마, 8초)
    alt 사람이 시킨 일에 포함
      J-->>G: 덮음 → 카드 없이
    else 포함되지 않거나 답이 없음
      G-->>G: 승인 카드(「답하지 않아」 또는 갈래)
    end
  end
  Note over G: 작업 기록 act.gate · effect.judge_*
```

배포 변화 없음 — 같은 Lite 파드가 같은 모델 프록시를 호출한다. 운영 설정도 바꾸지 않는다(`PRO_LLM_FRONT_MODEL=claude-sonnet-5-5`가 이미 있다).

## 여러 사용자 · 여러 대일 때

판정은 Lite 서버(또는 브라우저 작업 파드)가 모델 프록시에 보내는 호출 하나이며, 상태를 두지 않는다. 작업 파드가 늘어도 결과는 같다. 프로세스 메모리에 남는 것은 스키마를 거절한 모델의 정보(`quirks`)뿐이고, 다시 시작하면 한 번의 거절로 다시 확인한다. 여러 사람이 동시에 작업하면 앞단 모델 호출이 동작 수만큼 늘어난다(프롬프트 약 1.1k · 답 약 70 토큰). 모델 프록시의 키 · 모델 한도가 상한이며, 한도에 걸린 호출(429 · 5xx)은 빠른 모델이 대신 처리한다.

## Risks / Trade-offs

- [앞단 모델 비용 · 한도] 동작마다 호출 하나 → 운영 `/spend/logs`에서 claude-sonnet-5-5 판정 호출 수 · p90 · 실패율을 확인한다. 비용이 높으면 `PRO_EFFECT_JUDGE_MODEL`로 다른 모델을 선택할 수 있다(haiku는 의도 질문에서 불필요한 카드가 늘어남을 감수).
- [Anthropic 장애] 빠른 모델이 대신 판정하므로 예전 속도로 돌아간다. 안전은 그대로 유지된다(판정 없이 진행하지 않음).
- [의도 질문의 불필요한 카드 6/36] 의도에 포함되지 않는 쪽의 여러 보기에 낮은 확률(0.05~0.13)을 부여하면 합이 0.15 기준에 걸린다 → 첫 판정에서 자기 작업 공간 · 보기로 진행하는 동작에는 의도 질문 자체가 추가되지 않으므로 운영에서는 드물다. 기준은 실제 운영 기록을 본 뒤 재검토한다.
- [가상으로 만든 화면 28개로 측정] 운영의 다른 사이트 · 문구로 범위를 넓히면 결과가 달라질 수 있다 → 배포 뒤 작업 기록 `act.gate` · `effect`로 확인한다. 운영 DB의 해당 작업 기록 36행은 승인 없이 볼 수 없었다.

## 결과

- 현재 코드를 그대로 사용해 실제 모델로 측정(`server/test/browser-gate.live.mjs`): 새 방식 30/30 · 동작 중앙값 2.3초 · 최대 8.2초, 예전 방식 15/15 · 중앙값 6.4초 · 최대 17.3초(이번에는 잘림이 없었다).
- 지켜볼 것: 운영 작업 기록의 「동작 판정 …」 시간과 「빠른 모델이 받침」 빈도, LiteLLM의 claude-sonnet-5-5 판정 호출 p90.
