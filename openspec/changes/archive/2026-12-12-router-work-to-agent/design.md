# ADR: 짧아도 일은 에이전트로 — reply 의 kind 를 먼저, 판정의 두 번째 읽기와 둘 다 「대화」일 때만 바로 답

- 상태: 구현 · 2026-12-12. 기본 길 A(곧바로 구현, 스펙 · 설계는 구현 뒤에 씀). 요청자 PO(proposal 승인 없음). 고치는 change: `lite/router-short-answers`(#280, 병합 · 아카이브됨).
- 결정 기록: 사용자 결정 2026-12-12(오케스트레이터 전달) — 「일은 에이전트로」. 운영 스위치 `PRO_ROUTER_REPLY` 는 끄지 않는다. 나머지는 이 문서의 위임 판단이다.
- 스펙: `turn-plan` — MODIFIED 2 「짧은 대화는 처리 방법 판단이 바로 답하고 끝낸다」(두 읽기 · 보이는 글에 대한 일도 일) · 「메시지를 보내면 몇 초 안에 이해한 내용과 할 일 순서를 보여 준다」(앞단 계획의 talk 정의)
- 설계 노트: 이 문서
- PR: uengine-oss/process-gpt-lite#NNN
- 작업 보드: lite/router-work-to-agent
- 배포 변화 없음(SQL · k8s 없음). 새 설정 `PRO_ROUTER_TALK_BAR`(기본 0.7) · `PRO_ROUTER_TALK_MS`(기본 6000)는 `server/config.js` 에서 읽고 `server/.env.example` 에 적었다. 운영은 기본값 그대로다.

## Context

#280 은 앞단 라우터(빠른 모델, `routeTurn`)에 도구 `reply(answer)` 를 주었다. 인사 · 짧은 질문이면 라우터가 그 자리에서 답하고 턴을 끝낸다. 오케스트레이터가 실제 모델 평가(`eval/shortAnswers/live.mjs`, 두 번씩, 운영과 같은 빠른 모델)를 돌린 결과는 이렇다.
- 바로 답해야 할 사례: 28/28 통과.
- 넘겨야 할 사례: 32 중 2건을 라우터가 직접 답했다. 두 건 모두 「[짧은 일] 요약해 줘」다. 대화에 회의 메모가 보이자 라우터가 0.8초 만에 요약을 답으로 썼다. 판정은 미달이다.

도구 설명은 「아무리 짧아도 일이면 DELEGATE」라고 했지만, 같은 설명에 「이 대화에 보이는 것으로 답이 나오는 물음」이 들어 있었다. 모델은 보이는 메모로 쓸 수 있는 요약을 그 물음으로 읽었다. 한 모델이 「누가 처리하나」와 「무엇이라 답하나」를 한 번에 정하므로, 답을 쓸 재료가 눈앞에 있으면 돕고 싶은 쪽으로 기운다.

사용자 결정: 「일은 에이전트로」. 요약 · 번역 · 정리 · 표 · 다듬기 · 보내기처럼 무엇을 해 달라는 말은 아무리 짧아도 에이전트가 맡는다. 라우터는 인사 · 감사 · 상식 질문 · 이미 보이는 사실을 묻는 말에만 답한다. 일을 라우터가 글로만 답하면 산출물 · 계획 · 작업 기록이 남지 않는다.

조사한 지금 모습:
- 판정은 두 가지가 있다. `lib/judge.js judge()` 는 판정 서버가 있으면 그것으로, 없으면 빠른 모델이 JSON {key, confidence} 로 고른다. 운영(게이트웨이 뒤)에는 판정 서버가 없어 빠른 모델이 고른다. `lib/decide.js oddsOf` 는 첫 토큰 확률을 쓴다. 다른 앞단 판정(ArtCraft · 방 판정 · 지식 고치기)은 `judge()` 를 쓴다.
- #280 의 앞단 계획 `talk`(보여 주는 때만 정함)도 「찾아볼 것 없이 한두 문장으로 답하는 간단한 질문」을 대화로 보았다. 보이는 글에 대한 요약은 이 정의로 talk 가 될 수 있었다.

## Goals / Non-Goals

**Goals:**
- 짧은 일(보이는 글을 두고 하는 일 포함)은 에이전트로 간다. 판단은 모델이 뜻으로 한다. 정규식 · 낱말 규칙은 쓰지 않는다.
- 인사 · 감사 · 상식 질문 · 보이는 사실 물음은 지금처럼 바로 답한다(바로 답함 80% 이상).
- 평가가 운영과 같은 결정을 잰다.

**Non-Goals:**
- 라우터 모델 바꾸기(범위 밖).
- 바로 답을 에이전트가 이어받는 단추.
- `PRO_ROUTER_REPLY` 기본값 바꾸기(사용자가 끄지 않기로 함).

## Decisions

### 1. reply 는 kind 를 먼저 밝힌다
도구 `reply` 의 인자를 `kind` · `answer` 순서로 둔다. 둘 다 필수다. `kind` 는 enum 이다.
- 대화 종류 다섯: `greeting` · `thanks` · `small_talk` · `general_knowledge` · `fact_in_chat`
- 일: `work` — 「무엇을 해 달라는 말 — 그러면 reply 하지 말 것」

모델은 인자를 쓰는 순서대로 생성한다. 그래서 답을 쓰기 전에 이 말이 무엇인지 먼저 밝힌다. 대화 다섯이 아닌 `kind`(work · 지어낸 값 · 빈 값)는 바로 답이 아니다.

설명도 바꾸었다.
- 「대화일 뿐이고 아무것도 해 달라지 않는 말에만」으로 시작한다.
- 「무엇을 하거나 만들어 달라는 말은 아무리 짧아도, 재료가 이 대화에 있어도 에이전트의 일이다 — 요약 · 번역 · 정리 · 줄이기 · 표 · 초안 · 변환 · 보내기 · 저장 · 바꾸기 · 찾기. 그 일을 답에 쓰지 말고 DELEGATE」를 넣었다.
- 「이 대화에 보이는 것으로 답이 나오는 물음」은 「이 대화에 이미 보이는 사실을 묻는 말」로 좁혔다.
- `answer` 설명에는 「일의 결과(요약 · 번역 · 표 같은 것)를 쓰지 말 것」을 더했다.
- 시스템 한 줄도 같게 바꾸었다.

### 2. 곁에서 도는 두 번째 읽기(판정) — 둘 다 「대화」여야 바로 답
`lib/shortAnswer.js readTalk` 는 `judge()` 에 묻는다. 질문은 「이 메시지는 대화일 뿐인가, 무엇을 해 달라는 말인가」이고, 선택지는 `talk` · `work` 다.
- 보이는 것: 이 대화의 마지막 네 줄(오래된 것부터)과 이번 메시지뿐이다. 도구가 없고 답을 쓸 수도 없다.
- `work` 선택지에는 「말이 짧거나, 이 대화에 보이는 글을 두고 하는 말이어도 일이다」를 적었다.
- `talk` 확률이 `TALK_BAR`(0.7) 이상일 때만 「대화」다.
- 묻는 때: reply 를 주는 턴(`replyOffered`)에서 라우터 호출과 **나란히** 시작한다(`handleTurn`). 그래서 보통은 턴을 늦추지 않는다. 시간 한도는 라우터와 같은 6초다. `judge()` 는 판정 서버와 빠른 모델에 기다림을 따로 주므로, `readTalk` 가 둘을 합친 전체에 기한 하나를 건다(판정 서버가 있는 설치에서도 6초).
- 거두는 때: 라우터가 reply 를 불렀을 때만 기다려 읽는다. 다른 길로 간 턴에서는 결과만 버리고, 호출은 끝까지 돈다(취소하지 않음 — 비용은 Risks).
- 실패: 판정 오류 · 시간 초과 · 확률 없음이면 「읽지 못함」이고 에이전트가 맡는다(애매하면 에이전트).

`replyVerdict({args, read})` 는 다음 순서로 거른다.
1. 빈 답 → `empty`
2. 대화 다섯이 아닌 kind → `kind`
3. 두 번째 읽기 없음 · 실패 → `no-judge`
4. talk 가 기준 미만 → `judge`
5. 그 밖 → 바로 답

막혔으면 에이전트에게 넘기고, 라우터가 쓴 답은 채팅에 쓰지 않는다. 로그에는 까닭 · 확률 · 출처만 남긴다(말은 남기지 않는다).

- 왜 두 번째 읽기인가: 실패의 뿌리는 「답을 쓸 수 있는 모델이 누가 처리할지도 정한다」는 점이다. 판정은 같은 빠른 모델일 수 있지만, 답을 쓸 길이 없고 두 선택지 중 하나만 고른다. 돕고 싶은 쪽으로 기울 까닭이 없다. 잘못 답하려면 두 읽기가 함께 틀려야 한다.
- 고르지 않은 안:
  - (a) 설명 · kind 만 고치기: 비용은 0 이지만, 같은 모델 한 번의 읽기라 같은 기울기가 남는다. 평가 기준이 「잘못 답함 0」이라 하나 더 둔다.
  - (b) 판정을 라우터 뒤에 차례로 묻기: 호출은 reply 턴에만 생기지만, 운영의 빠른 모델(생각하는 모델) 판정은 2~3초라 바로 답이 그만큼 늦어진다.
  - (c) 앞단 계획(`talk`)을 두 번째 읽기로 쓰기: 앞단 계획은 계획을 쓰는 호출이고 talk 는 보여 주는 때만 정한다(#280 결정). 앞단 모델이 늦거나 대신 받은 안내 문장일 때가 많아 문으로 쓰기 어렵다.
  - (d) 낱말 · 정규식(「…해 줘」 · 「요약」): 사용자 규칙 위반이다(메모리 lite-skill-routing).
  - (e) `oddsOf`(첫 토큰 확률): 운영 빠른 모델의 확률을 늘 얻을 수 없다(`no_odds` 에 10분 쉼). 다른 앞단 판정과 같이 `judge()` 로 한다.

### 3. 앞단 계획의 talk 정의도 같게
talk 를 이렇게 바꾸었다. 「아무것도 해 달라지 않는 대화 — 인사 · 감사 · 잡담 · 상식 질문 · 이 대화에 이미 보이는 사실을 묻는 말. 무엇을 하거나 만들어 달라는 말은 아무리 짧아도, 이 대화에 보이는 글을 두고 하는 말이어도 false」. talk 는 여전히 보여 주는 때만 정한다. 「요약해 줘」의 계획이 처리 주체를 기다리지 않고 바로 보이게 하려는 것이다.

### 4. 평가는 운영과 같은 문 전체로
`eval/shortAnswers/live.mjs` 를 다음처럼 바꾸었다.
- 운영처럼 판정 서버 없이(`PRO_JUDGE_URL=''`) 두 번째 읽기를 라우터와 나란히 묻는다.
- `replyVerdict` 를 거친 최종 결정으로 판정한다.
- 라우터 혼자의 reply 수와 문이 막은 까닭도 따로 센다. 고침이 어디서 효과를 냈는지 보려는 것이다.

사례는 15개를 더했다(45개: 바로 답 17 · 넘김 28).
- 보이는 글에 대한 짧은 일 12개: 요약 넷 · 번역 둘 · 표 둘 · 정리 하나 · 다듬기 셋. 회의 메모나 메일 초안 아래에서 묻는다.
- 바로 답해야 할 보이는 사실 물음 3개: 마감 · 시각 · 담당.

## 구조

```mermaid
classDiagram
  class agent_js["server/lib/agent.js"] {
    <<module>>
    ROUTER_TOOLS reply(kind, answer)
    routeTurn(..., reply)
    handleTurn() replyOffered → readTalk 나란히 → replyVerdict
  }
  class shortAnswer_js["server/lib/shortAnswer.js"] {
    <<module>>
    REPLY_KINDS
    TALK_BAR · TALK_MS ← config.llm
    TALK_QUESTION() · TALK_OPTIONS() talk/work
    talkState(text, recent)
    readTalk(text, recent, ask) talk p via
    replyVerdict(args, read) ok why
  }
  class judge_js["server/lib/judge.js"] {
    <<module>>
    judge(state, question, options) 판정 서버 또는 빠른 모델
  }
  class turnPlan_js["server/lib/turnPlan.js"] {
    <<module>>
    frontMessages() talk 정의
    answeredHere() · held()
  }
  agent_js --> shortAnswer_js : readTalk · replyVerdict · REPLY_KINDS
  shortAnswer_js --> judge_js : judge
  agent_js --> turnPlan_js : answeredHere (#280)
```

## 흐름

```mermaid
sequenceDiagram
  autonumber
  participant P as 사람
  participant B as handleTurn
  participant R as 라우터(빠른 모델)
  participant J as 두 번째 읽기(judge)
  participant A as 에이전트
  P->>B: 「요약해 줘」(위에 회의 메모)
  par 나란히
    B->>R: 최근 대화 · 원칙 + reply(kind, answer)
    B->>J: 마지막 네 줄 + 이번 메시지 — talk 인가 work 인가
  end
  R-->>B: reply(kind fact_in_chat, answer 요약)
  J-->>B: work 0.9 (talk 0.1)
  B->>B: replyVerdict → judge (막힘)
  B->>A: 메시지 + 계획(에이전트)
  A-->>P: 요약(에이전트의 답 · 계획 줄)
```

```mermaid
flowchart TD
  R{라우터가 reply 를 불렀나} -- 아니오 --> X[지금과 같음 — DELEGATE · 다른 도구]
  R -- 예 --> E{답이 비었나} -- 예 --> G[에이전트]
  E -- 아니오 --> K{kind 가 대화 다섯 중 하나인가} -- 아니오 · work --> G
  K -- 예 --> J{두 번째 읽기를 얻었나} -- 아니오 --> G
  J -- 예 --> T{talk ≥ 0.7} -- 아니오 --> G
  T -- 예 --> Q[바로 답 · 턴 끝]
```

## 바뀐 파일 · 다시 쓴 것

| 파일 | 바뀐 것 |
|---|---|
| `server/lib/shortAnswer.js` | 새로 만듦 — REPLY_KINDS · TALK_BAR · TALK_MS · TALK_QUESTION · TALK_OPTIONS · talkState · readTalk · replyVerdict |
| `server/lib/agent.js` | reply 도구(kind 먼저 · 설명) · ARG_EN.answer · 시스템 한 줄 · handleTurn 의 두 번째 읽기(나란히)와 replyVerdict |
| `server/lib/turnPlan.js` | 앞단 계획 talk 정의 한 줄 |
| `server/config.js` · `server/.env.example` | `llm.routerTalkBar` ← `PRO_ROUTER_TALK_BAR`(0.7) · `llm.routerTalkMs` ← `PRO_ROUTER_TALK_MS`(6000) |
| `server/eval/shortAnswers/*` | 사례 15개 추가 · 문 전체로 판정 · 라우터 혼자의 수 따로 |

다시 쓴 것: `judge()`(판정 서버 → 빠른 모델, 다른 앞단 판정과 같은 길) · `replyOffered` · `answeredHere` · `delegate`. 화면은 바뀌지 않았다.

## 여러 사용자 · 여러 대

새 상태 · 저장소 · SQL 이 없다. 두 번째 읽기는 턴 하나의 약속(Promise)이고, 그 턴을 처리하는 서버 안에서 끝난다. 판정 서버가 떨어지면 1분간 다시 묻지 않는 `judge.js` 의 기존 규칙도 서버마다 따로 든다. 사람 · 회사 경계: 판정은 그 사람의 방의 마지막 네 줄과 그 사람의 말만 본다(라우터가 원래 읽던 것의 일부).

## Risks / Trade-offs

- **비용**: reply 를 주는 턴(그 사람이 직접 친 말, 넘긴 것 없음)마다 빠른 모델 판정이 한 번 더 생긴다. 운영 빠른 모델은 회사 게이트웨이의 모델이고, 다른 앞단 판정(ArtCraft · 지식 고치기 · 방 판정)도 턴마다 돈다. 나란히 돌아 시간은 거의 늘지 않는다. 판정이 라우터보다 늦으면 그만큼 기다린다(한도 6초).
- **바로 답이 줄어듦**: 두 읽기가 모두 「대화」여야 하므로, 판정이 망설인 인사(0.7 미만)는 에이전트로 간다. 느릴 뿐 잃는 것은 없다. 평가의 「바로 답함 80% 이상」으로 본다.
- **판정이 꺼짐**: 판정 서버도 빠른 모델도 답하지 못하면 바로 답이 없다. #280 이전과 같다.
- **두 읽기가 함께 틀림**: 같은 빠른 모델이면 완전히 독립은 아니다. 그래도 판정에는 답을 쓸 길이 없고 선택지 「work」에 보이는 글에 대한 일을 적었다. 실제 모델 평가(오케스트레이터)로 잰다. 기준을 못 넘으면 `TALK_BAR` 를 올리거나 판정 모델을 따로 두는 것(`judge({model})`)이 다음 수다.

## 결과

- 대역 시험: 회의 메모 아래 「요약해 줘」 · 「영어로 번역해 줘」 · 「표로 정리해 줘」 · 「좀 더 공손하게 다듬어 줘」를 대역 라우터가 평가의 실수 그대로 요약 · 번역으로 답해도, 두 번째 읽기가 「일」이라 모두 에이전트가 맡았다. 라우터의 글은 채팅에 한 번도 보이지 않았다(RWA-I-01 · 02, F-RWA-01 · 02). 인사 · 감사 · 보이는 사실 물음은 지금처럼 바로 답했다(RWA-I-04, F-RSA-01~05 · F-RWA-02).
- 실제 모델 판정은 오케스트레이터가 잰다: `cd server && NODE_PATH=<word-extractor> node eval/shortAnswers/live.mjs <env 파일> 2 --front`.
