# ADR: 짧은 대화는 앞단 라우터가 바로 답한다 — 라우터 도구 reply · 계획 카드 없음 · 애매하면 에이전트

- 상태: 구현 · 2026-12-12. 기본 길 A(곧바로 구현, 스펙 · 설계는 구현 뒤에 씀)로 진행했다. 요청자는 PO 라서 proposal 승인은 필요 없다.
- 결정 기록: 위임 판단(오케스트레이터 전달 12-12 — 「앞단 답에도 방의 맥락(최근 대화 · 원칙)은 보이게」). 사용자 결정은 proposal 「요청」 그대로다. 나머지는 이 문서의 위임 판단이다.
- 스펙: `turn-plan` — ADDED 1 「짧은 대화는 처리 방법 판단이 바로 답하고 끝낸다」, MODIFIED 2 「메시지를 보내면 몇 초 안에 이해한 내용과 할 일 순서를 보여 준다」(짧은 대화로 읽은 말의 계획은 처리 주체를 기다린다) · 「완료된 답 위에 계획이 남고, 각 단계의 결과가 보인다」(계획 없이 끝난 턴에는 줄이 없다)
- 설계 노트: 이 문서
- PR: uengine-oss/process-gpt-lite#NNN
- 작업 보드: lite/router-short-answers
- 배포 변화 없음(SQL · k8s 없음). 새 설정 `PRO_ROUTER_REPLY` 는 기본 켬이라 운영 설정을 바꾸지 않아도 된다.

## Context

2026-12-12 휴대폰 캡처: 채팅에 「안녕?」을 보냈더니 메시지 아래에 에이전트의 계획 카드가 떴다. 카드에는 「안녕하다는 인사를 받았고, 아직 요청한 작업은 없어서 무엇을 도와드릴지 확인하려는 상황이에요.」, 처리 주체 「에이전트」, 단계 「인사에 짧게 답하기 · 원하는 작업이 무엇인지 확인하기」, 「에이전트가 준비하는 중 7초」가 있었다. 사용자는 「짧은 이러한 질문에는 기본 라우터에서 간단히 답하고 끝내도됨. 딥에이전트까지 갈게 아닌」이라고 했다.

조사한 지금 모습:
- 채팅 한 턴(`server/lib/agent.js` `handleTurn`)은 여러 지름길(습관 · 방 판정 · 지식 고치기 · 연결 서비스 · 문서 요청 등)을 지나 앞단 라우터 `routeTurn` 에 닿는다. 라우터는 빠른 모델(`PRO_LLM_FAST_MODEL`) 한 번 호출로, 도구(예약 · 알림 · 브라우저 작업 · 패널 기록 · 프로세스 · 메일 · 내 PC …)를 부르거나 `DELEGATE` 한 낱말로 답한다. 시스템 글은 「특정 도구가 필요할 때만 도구를 호출하고, 그 외 질문·문서작성·분석·업무 처리는 도구 없이 "DELEGATE" 한 단어만 답해」였다. 그래서 인사도 DELEGATE → deepagents 로 갔다.
- 라우터 모델은 이미 이 대화의 최근 메시지 8개, 최근 작업 카드 5개, 프로젝트 방이면 프로젝트 원칙(데이터 블록)을 읽는다. 사람에게 「한국어 해요체로 짧고 따뜻하게 답해」라는 페르소나도 있다.
- 메시지가 저장되면 앞단 계획 호출(`server/lib/turnPlan.js` `frontPlan`, 앞단 모델)이 라우터와 나란히 돈다. 계획이 오면 카드에 바로 보인다(`turn.plan`). 라우터가 처리 주체를 정하면 카드의 처리 주체 줄이 바뀐다. 계획 호출은 보통 2초 안팎에 오고, 라우터는 지름길 판정과 힌트 수집을 지난 뒤에야 불린다. 그래서 계획 카드가 라우터의 결정보다 먼저 보인다.
- 화면은 `turn.plan {none: true}` 를 「계획 없는 턴」으로 이미 처리한다(`src/turnState.js`). 이 길은 질문에 답해 이어 가는 턴(`resume`)이 쓰던 것이다. 계획이 없으면 카드는 600ms 가 지나야 「요청을 읽는 중」 · 현재 단계만 보인다(`src/turnView.js` `cardView`).
- 규칙(메모리 lite-skill-routing, 2026-11-21 사용자 지시): 사람 말의 뜻을 정규식 · 낱말 목록 · 길이로 정하지 않는다. 모델이 읽거나 구조화 필드로 받는다.
- Process GPT 본판(`process-gpt/services` 의 completion · context-router · deepagents · frontend)에는 앞단이 짧은 대화에 바로 답하는 길이 없다(12-12 코드 검색). 그래서 계승할 구현이 없다.

## Goals / Non-Goals

**Goals:**
- 도구 · 자료 · 여러 단계가 필요 없는 짧은 대화는 라우터가 그 자리에서 짧게 답하고 턴을 끝낸다. 에이전트는 부르지 않고 계획 카드도 보이지 않는다.
- 판단은 모델이 뜻으로 한다. 애매하면 지금처럼 에이전트로 보낸다.
- 앞단의 답도 방 맥락(최근 대화 · 원칙)을 보고 쓴다.

**Non-Goals:**
- 라우터 모델 바꾸기(proposal 범위 밖).
- 팀 대화방의 @AI(`lib/team/aiHelp.js`)는 바꾸지 않는다. 다른 입구다.
- 앞단 답을 에이전트가 이어받는 「더 자세히」 단추는 만들지 않는다. 사람이 다시 물으면 된다.

## Decisions

### 1. 판단 자리 = 라우터의 도구 `reply`
라우터 도구 목록 끝에 `reply(answer)` 를 더한다. 설명(영어, 다른 도구와 같은 꼴)은 이렇게 쓴다. 「메시지가 대화일 뿐일 때 — 인사 · 감사 · 잡담 · 상식으로 답하는 간단한 질문 · 여기 보이는 메시지와 작업 카드로 이미 답이 나오는 이 대화에 대한 물음 — 직접 답하라. 그 답이 턴 전체다. 찾아봐야 하는 것(웹 · 뉴스 · 시세 · 날씨 · 지금의 사실), 그 사람의 메일 · 일정 · 파일 · 지식 · 프로젝트 · 앱 · 연결 서비스, 이 서비스의 사용법, 해야 할 일이나 만들고 · 바꾸고 · 보내고 · 남길 것(말이 아무리 짧아도), 확실하지 않은 것은 아니다 — 그때는 DELEGATE」. 시스템 글에는 reply 를 줄 때만 한 줄을 붙인다: 「단, 도구 · 자료 · 여러 단계 없이 이 자리에서 답이 끝나는 짧은 대화 … 는 DELEGATE 대신 reply 로 짧게 답해. 일을 시키는 말이면 아무리 짧아도, 확실하지 않으면 DELEGATE.」 원래 줄은 그대로 둔다.
- 왜: 라우터는 이미 이 턴의 「누가 처리하나」를 정하는 모델이고, 답할 맥락도 다 읽는다. 도구 하나로 구조화된 답(`answer`)을 받으면 자유 글을 해석할 필요가 없다. 도구를 부르지 않은 글은 지금처럼 DELEGATE 로 읽힌다.
- 고르지 않은 안:
  - (a) 앞단 계획 호출이 답까지 쓰기. 앞단 모델(Sonnet 급)이 더 똑똑하지만, 처리 주체를 정하는 곳이 둘로 갈린다. 라우터가 도구로 읽을 말(예약 · 알림)을 계획 호출이 먼저 「대화」로 끝낼 수 있다. proposal 도 「앞단 라우터가」라고 했다.
  - (b) 판정 서버(`oddsOf`)로 「대화인가」를 따로 묻기. 호출이 하나 더 늘어 짧은 답이 느려진다. 라우터가 이미 같은 말을 읽고 있다.
  - (c) 낱말 · 길이 규칙(「안녕」 · 5자 이하). 사용자 규칙 위반이고, 「이거 PDF 로」 같은 짧은 일을 놓친다.

### 2. reply 를 주는 때 = 그 사람이 직접 친 말 + 함께 넘긴 것 없음(`replyOffered`)
구조 조건만 본다(뜻은 보지 않음). 「그 사람이 직접 친 말」은 기존 `typedBy(store)` 를 그대로 쓴다. 지어낸 말(composed) · 습관 · 되돌림(handback) · 루틴(auto) · 다시 보내기(again) · 카드 선택(accepted)이면 null 이다. 그 위에 파일 · 페이지 맥락 · 가리킨 자료(`context`)가 없어야 한다는 조건만 더한다. `routeTurn` 은 파일 수(`attachments`)가 있으면 reply 를 빼서 한 번 더 막는다. `PRO_ROUTER_REPLY=off`(기본 켬)면 주지 않는다.
- 왜: 함께 넘긴 자료는 읽어야 할 재료다. 서버가 지어낸 말은 넘겨받은 일이지 대화가 아니다.

### 3. 계획 카드 — `answeredHere` 와 `talk` 보류
- 라우터가 reply 를 부르면 `TP.answeredHere(turn, {kind: 'reply', label: '바로 답'})` 이 먼저 돈다. 앞단 계획 호출을 멈추고, 이미 받은 계획을 버리고, `turn.plan {none: true, handler}` 를 보낸다. 그 뒤로 오는 계획은 보이지 않는다(`runFront` 가 `answered` 를 보고 돌아감). 답 메시지에는 계획이 남지 않는다(`saved()` 는 계획이 없으면 빈 값).
- 앞단 계획 호출의 JSON 에 `talk: true|false` 를 더한다. 「일을 시키지 않는 대화일 뿐(인사 · 감사 · 잡담 · 찾아볼 것 없이 한두 문장으로 답하는 간단한 질문)」이면 true 다. talk 계획은 처리 주체가 정해질 때까지 화면에 보내지 않는다(`sendPlan` 의 `held` · 스냅샷도 `reading`). 라우터가 답하면 끝까지 안 보이고, 다른 처리 주체로 가면 `TP.handler` 가 그때 처리 주체와 함께 보낸다.
- 왜: 앞단 계획(약 2초)이 라우터의 결정보다 먼저 오는 것이 보통이다. 보류가 없으면 「인사에 짧게 답하기 · 원하는 작업이 무엇인지 확인하기」가 1~2초 보였다가 답과 함께 사라진다. 캡처의 그 카드가 한 번 더 보이는 셈이다.
- 고르지 않은 안: 모든 계획을 라우터 뒤로 미루기. 링크 · 문서 요청처럼 계획 카드가 가장 쓸모 있는 턴까지 라우터 시간(수 초)만큼 늦어진다(스펙 「4초 안에」와 맞지 않음). talk 는 보여 주는 때만 정한다. 누가 처리할지는 늘 라우터가 정한다. 두 모델이 다르게 읽어도 잃는 것은 계획이 조금 늦게 보이는 것뿐이다.

### 4. 답과 그 표지
`args.answer` 를 다듬어 기존 ack 자리에 넣는다. 그래서 대화 맥락 꼬리표(`ackTag` — 하위 대화 · 홈 채팅 대화)가 그대로 붙고, POST 스트림(`onDelta`)으로도 간다. 내용에 `front: true` 를 남긴다(로그 · 시험용, 화면은 읽지 않음). 빈 답(공백뿐)은 형식 검사로 걸러 에이전트에게 넘긴다. 처리 주체 줄은 「바로 답」 · 「Answered here」, `kind: 'reply'` 이다.

### 5. 실패 · 애매
- 라우터가 DELEGATE · 도구 없음 · 빈 답이면 에이전트가 맡는다.
- 라우터 오류 · 6초 초과는 기존 요구 「처리 방법 판단이 실패하거나 늦어도 요청은 에이전트가 맡는다」를 따른다. 시간 초과 때 다시 묻는 판정(`toolWanted`)의 「도구가 필요한가」는 그대로다. 짧은 대화는 「agent」 쪽이라 다시 묻지 않고 에이전트로 간다. 애매하면 에이전트라는 원칙과 맞는다.

### 6. 끄는 스위치 `PRO_ROUTER_REPLY`
기본은 켬이다. 끄면 reply 를 주지 않고, 앞단 계획의 talk 보류도 하지 않는다(`held` 가 설정을 본다). 그러면 지금처럼 도구가 필요 없는 말은 모두 에이전트로 간다. 다른 앞단 기능(`PRO_FRONT_PLAN` · `PRO_PLAN_GUARD`)처럼 라우터가 잘못 답할 때 코드 배포 없이 되돌릴 길이다. `server/.env.example` 에 적었다.

### 7. 맥락(위임 판단: 앞단 답에도 방 맥락)
새로 모으는 것은 없다. 라우터가 이미 읽는 최근 메시지 8개(공유 프로젝트에서는 남의 말에 이름표), 최근 작업 카드, 프로젝트 원칙 블록을 그대로 쓴다. 시험 RSA-U-03 · RSA-I-04 · F-RSA-03 이 이것들이 라우터 호출에 실리는지 본다.

## 구조

```mermaid
classDiagram
  class agent_js["server/lib/agent.js"] {
    <<module>>
    ROUTER_TOOLS + reply(answer)
    ARG_EN.answer
    routerToolOffered(appHint, scenarios, inProject, pc, reply)
    replyOffered(store, files, context, on) bool
    typedBy(store)
    routeTurn(..., reply) call or null
    handleTurn() reply → answeredHere → noAgentTurn → ack
  }
  class turnPlan_js["server/lib/turnPlan.js"] {
    <<module>>
    frontMessages() JSON + talk
    readPlan() talk
    held(view) talk and no handler and routerReply
    sendPlan(view)
    snapshot() reading while held
    handler(turn, h) sends a held plan
    answeredHere(turn, h) none
  }
  class TurnView {
    plan
    handler
    planState
    answered
    front AbortController
  }
  class config_js["server/config.js"] {
    <<module>>
    llm.routerReply ← PRO_ROUTER_REPLY
  }
  class screen["src/turnState.js · TurnPlanCard.vue"] {
    <<module>>
    turn.plan none → planState off
  }
  agent_js --> turnPlan_js : answeredHere · handler
  agent_js --> config_js : routerReply
  turnPlan_js --> config_js : routerReply
  turnPlan_js *-- TurnView : views Map
  turnPlan_js ..> screen : turn.plan 이벤트
```

## 흐름

```mermaid
sequenceDiagram
  autonumber
  participant P as 사람(채팅)
  participant B as BFF handleTurn
  participant F as 앞단 계획(turnPlan)
  participant R as 앞단 라우터(routeTurn)
  participant A as 딥에이전트
  P->>B: 「안녕?」
  B->>F: begin — 계획 호출(나란히)
  F-->>B: 계획 {talk: true}
  Note over F: talk → 처리 주체가 정해질 때까지 화면에 안 보냄
  B->>R: 최근 대화 8개 · 작업 카드 · 원칙 + reply 도구
  alt 짧은 대화
    R-->>B: reply(answer)
    B->>F: answeredHere — 계획 버림 · turn.plan none 「바로 답」
    B-->>P: 답 한 줄(content.front) · 턴 끝
  else 일 · 찾아볼 것 · 애매
    R-->>B: DELEGATE
    B->>F: handler 「에이전트」 → 보류한 계획을 보냄
    B->>A: 메시지 + 계획
    A-->>P: 답
  end
```

```mermaid
flowchart TD
  M[그 사람이 직접 친 말] --> S{파일 · 페이지 맥락 · 지어낸 말<br/>습관 · 되돌림 · 루틴 · 다시 보내기?}
  S -- 있음 --> N[reply 없이 라우터 — 지금과 같음]
  S -- 없음 --> O[reply 를 준 라우터]
  O --> D{모델의 읽기}
  D -- reply + 답 --> Q[바로 답 · 턴 끝]
  D -- reply + 빈 답 --> G[에이전트]
  D -- DELEGATE · 오류 · 6초 넘김 --> G
  D -- 다른 도구 --> T[그 도구 · 지금과 같음]
```

## 바뀐 파일 · 다시 쓴 것

| 파일 | 바뀐 것 |
|---|---|
| `server/lib/agent.js` | 도구 `reply`(ROUTER_TOOLS 끝) · `ARG_EN.answer` · `routerToolOffered({reply})` · `replyOffered()` · `routeTurn({reply})` 의 한 줄 · `handleTurn` 의 reply 처리(약 15줄) |
| `server/lib/turnPlan.js` | 계획 JSON `talk` · `readPlan` · `held` 보류(`sendPlan` · `snapshot`) · `answeredHere()` · `runFront` 의 `answered` |
| `server/config.js` · `server/.env.example` | `llm.routerReply` ← `PRO_ROUTER_REPLY`(기본 켬) |
| 화면(`src/`) | 바꾸지 않음 — `turn.plan none` · 처리 주체 줄은 이미 있던 길 |

다시 쓴 것: `routeTurn` · 도구 목록 · `routerToolOffered`(내 PC 와 같은 꼴) · `noAgentTurn` · `checkpoint` · ack 자리 · `ackTag` · `TP.handler` · `turn.plan none`(`resume` 이 쓰던 화면 길) · `toolWanted` 시간 초과 처리.

## 여러 사용자 · 여러 대

- 새 저장소 · SQL 이 없다. 새 설정은 `PRO_ROUTER_REPLY` 하나(기본 켬)다. 운영 SQL 이 없어 `deploy.json` 도 없다.
- 상태는 턴 하나의 메모리 뷰(`views` Map)뿐이다. `held` 와 `answered` 도 여기에 붙는다. 이 뷰는 원래 그 턴을 처리하는 서버의 것이다. 지금 Lite 는 앱 서버 한 대로 돈다(기존 한계 — `GET /api/threads/:id/turn` 스냅샷과 `turn.*` 이벤트가 그 서버의 메모리에서 나온다). 앱 서버를 늘리면 다른 서버로 간 새로고침은 진행 중 턴을 못 본다. 그 한계는 계획 카드 전체의 것이고, 이 change 가 더하는 상태는 그 뷰 안의 깃발 두 개뿐이다. 늘릴 때는 턴 뷰를 공유 저장소(또는 턴을 가진 서버로 보내기)로 옮기는 일이 계획 카드 전체에 필요하다.
- 사람 · 회사 경계: 라우터는 원래 읽던 맥락(그 사람의 방 · 공유 프로젝트의 이름표 · 원칙)만 읽는다. 새로 읽는 자료는 없다.

## Risks / Trade-offs

- **일을 대화로 잘못 읽음**: 그 일은 하지 않고 짧은 답만 남는다. 사람이 다시 말하면 된다. 막는 것은 세 가지다. 도구 설명의 「해야 할 일이면 아무리 짧아도 · 확실하지 않으면 DELEGATE」, 구조 조건(파일 · 맥락 · 지어낸 말은 아예 길이 없음), 끄는 스위치. 실제 모델 평가(잘못 답함 0 이 기준)는 오케스트레이터가 돌린다. 기준에 못 미치면 병합하지 않거나 `PRO_ROUTER_REPLY=off` 로 내보낸다.
- **대화를 일로 읽음**(지금과 같음): 에이전트가 맡는다. 느릴 뿐 잃는 것은 없다.
- **앞단 계획과 라우터가 다르게 읽음**: talk 는 보여 주는 때만 정한다. talk 인데 라우터가 에이전트로 보내면 계획이 라우터 시간만큼 늦게 보인다. talk 가 아닌데 라우터가 답하면 계획이 잠깐 보였다가 답과 함께 사라진다(answeredHere).
- **라우터의 답 품질**: 라우터는 빠른 모델이다. 깊은 지식 질문에는 짧은 답이 모자랄 수 있다. 「상식으로 답하는 간단한 질문」으로 범위를 좁혔고, 모델 바꾸기는 범위 밖이다.

## 결과

- 「안녕?」 · 「고마워!」 · 이 대화에 대한 짧은 물음은 라우터 한 번(대역 시험에서 0.7초 + 서버 앞 단계)으로 답이 오고, 계획 카드 · 「에이전트」 · 에이전트 실행이 없다(F-RSA-01 · 03 · 04).
- 일을 시키는 짧은 말은 지금처럼 계획 카드와 에이전트로 간다(F-RSA-02 · RSA-I-02).
- 비용: 짧은 대화는 deepagents 실행(세션 · 모델 · 도구)을 통째로 건너뛴다. 라우터 출력은 한두 문장 늘지만 상한(1,500 토큰)은 그대로다. 앞단 계획 호출은 그대로 돈다(talk 필드 하나 늘어남). 라우터가 답하는 순간 그 호출을 멈춘다.
- 스펙 `turn-plan` Purpose 의 「처리 방법 판단」 정의(「에이전트에게 맡길지, 다른 도구로 바로 처리할지 결정하는 모델 호출」)에 「짧은 대화에는 직접 답하기도 한다」를 아카이브할 때 더한다.

## 헌법 · 규칙

- 사람 말의 뜻은 모델이 읽는다. 코드에 남은 조건은 구조뿐이다(직접 친 말인가, 파일 · 맥락이 있는가, 빈 답인가). 정규식 · 낱말 목록 · 길이 규칙은 없다.
- 공개 저장소: 시험 · 평가의 사람 · 회사는 지어낸 것이다(윤가람 · 서하린 · 가나정밀 · Mira Song).
- 평가 사례는 기능 명세만 보고 썼다. 캡처 · 시험의 문장(「안녕?」 · 「이거 PDF 로」)은 평가 세트에 넣지 않았다.

## 시험

- 단위 `server/test/routerShortAnswers.test.js` RSA-U-01~06: 주는 때, 도구 · 한 줄 · 영어, 맥락이 라우터 호출에 실림, talk 읽기, 보류(에이전트로 가면 보임 · 답하면 끝까지 안 보임 · 스냅샷), answeredHere(늦은 계획 · 답에 계획 없음).
- 통합 `server/test/routerShortAnswers.integration.test.js` RSA-I-01~07: 실제 DB · 대역 모델 · 대역 deepagents 로 runTurn 을 끝까지 돈다. 「안녕?」 → 답 한 줄 · 에이전트 0, 「이거 PDF 로」 → 에이전트, talk 인데 DELEGATE → 계획은 「에이전트」와 함께, 프로젝트 방 맥락, 빈 답 · 늦음 · 오류 → 에이전트, 영어.
- Playwright `e2e/tests/feature/router-short-answers.spec.js` F-RSA-01~05: 휴대폰 390(밤) · PC 1280(밝은) · 영어. 40ms 마다 화면을 보아 계획 단계 · 이해한 문장 · 「에이전트」가 한 번도 안 보였는지 확인한다. 사진은 `e2e/results/`.
- 실제 모델 평가(이 change 에서는 돌리지 않음, 오케스트레이터가 돌림): `cd server && NODE_PATH=<word-extractor> node eval/shortAnswers/live.mjs <env 파일> 2 --front`. 사례 30개(reply 14 · not-reply 16)다. 판정 기준은 잘못 답함 0 · 바로 답함 80% 이상이다. 앞단 talk 읽기도 함께 잰다.
