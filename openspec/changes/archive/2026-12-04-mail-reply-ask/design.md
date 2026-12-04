# ADR: 메일 답장 — 사람이 정할 것은 초안보다 먼저 A2UI 화면으로 묻고, 말로 답하면 칸에 채운 뒤 사람이 확인해야 초안을 쓴다

- 상태: 채택 · 2026-12-04
- 결정 기록: 작업 보드 M-1204-13의 설계 판단 5건(위임 판단 — process-gpt `docs/decisions/2026-12.md` 반영 대기)
- 스펙: `openspec/specs/mail-reply-review` 「사람이 정할 것이 있으면 초안보다 먼저 묻는다」 · 「말로 한 번에 답하면 그 말이 질문 화면의 칸에 채워진다」 · 「답장 초안은 사람이 읽고 고치는 초안이다」(다시 연다)
- 설계 노트: `docs/mail-reply-ask/design.md` (2026-12-04 절)
- PR: uengine-oss/process-gpt-lite (feat/mail-reply-ask)
- 작업 보드: M-1204-13

## Context

메일 카드의 답장 시트(스펙 `mail-reply-review`, 2026-11-23)는 시트가 열리면 모델이 초안을 쓰고, 사용자가 고친 뒤 「보내기」를 누르는 구조다. 초안 프롬프트는 메일과 카드에 없는 정보를 대괄호 빈칸(`[일정]`)으로 남기도록 정해 두었다. 2026-12-04 휴대폰 녹화에서 사용자는 빈칸이 여러 개 남은 초안을 보고 「나보고 채우라고 … 이건 의미가 없고 … A2 UI … 로 내가 답해야 될 것들을 UI를 만들어서 답을 하거나 그냥 음성으로 … 그런 다음에 이 답장이 만들어져야」라고 말했다.

Lite에는 이미 활용할 수 있는 구성 요소가 있다.
- **A2UI v1.0 입력 화면**: 지도 사람 단계(스펙 `step-ui-a2ui`, `lib/stepUi`). 카탈로그 `lite-step/v1`(기본 카탈로그의 안전한 부분집합), 공식 스키마 · 서버 검사(`checkSurface`), 제출한 값을 저장한 화면을 기준으로 다시 확인하는 `readSubmit`, 화면 쪽 렌더러 `A2uiSurface.vue`(`@a2ui/lit`을 Vue 안에서 사용)가 있다. 팀원에게 물어 채우기(`lib/askTeammate.js`)는 모델이 아니라 서버가 항목 목록으로 화면을 만든다.
- **받아쓰기**: 채팅 입력창의 `createDictation`(브라우저 음성 인식, 없으면 서버 받아쓰기 `POST /api/dictation`).
- **스킬 팩**: 회사가 프롬프트 · 한도를 바꿀 수 있는 `skills/<이름>`(`lib/skillPack.js`).

## Goals / Non-Goals

**Goals:**
- 사람만 정하거나 알 수 있는 것은 초안보다 먼저 묻는다. 물을지, 무엇을 물을지는 모델이 정하고 규칙 · 낱말 목록은 쓰지 않는다.
- 질문은 기존 A2UI 구성 요소(카탈로그 · 검사 · 렌더러 · `readSubmit`)로 보여 주고 받는다.
- 여러 질문에 말로 한 번에 답할 수 있게 하고, 답한 내용은 칸에 채워 보여 준다. 확인하지 않은 값은 초안에 들어가지 않는다.
- 물을 것이 없는 메일은 지금과 같은 호출 수 · 지연으로 바로 초안을 쓴다.
- 휴대폰(390)과 넓은 화면(1280) 모두에서 깨지지 않는다.

**Non-Goals:**
- 팀원에게 묻기(`ask-teammate`)와 합치는 것. 팀원만 아는 값은 지금처럼 에이전트의 `ask_teammate`가 맡고, 그 답은 초안의 `known`으로 들어간다.
- 질문 화면을 양식으로 저장하는 것. 그 메일에 한 번 쓰는 화면이다.
- 말만으로 바로 초안까지 쓰는 것. 확인 단계를 둔다(결정 4).
- 메일 전송 방식 변경. 「보내기」를 눌러야 보낸다.

## Decisions

### 1. 물을지 · 초안을 한 번의 모델 호출로 정한다 — 답은 질문 목록이거나 초안이다

시트가 답장 초안을 요청하면(`POST /reply-draft`) 서버는 스킬 `mail-reply`의 `plan` 프롬프트로 모델을 한 번 호출한다. 모델은 `{"ask": {"intro", "questions": [...]}}`나 `{"subject", "body"}` 가운데 하나로 답한다. `plan` 프롬프트 안에는 초안 규칙(`draft`)이 들어 있어, 물을 것이 없으면 그 자리에서 초안까지 쓴다. 질문이 오면 초안은 사람이 답한 뒤 `draft` 프롬프트로 한 번 쓴다.

질문 목록을 사용할 수 없으면(빈 라벨만 있음, 화면 검사 실패, 비밀 정보를 묻는 화면) 예전처럼 `draft` 프롬프트로 초안을 쓴다. 사용자는 어느 경우든 응답을 받는다.

**고르지 않은 안:** (a) 「물을 것 판단」과 「초안」을 항상 별도로 호출하기 — 물을 것이 없는 메일(인사 · 확인 답장, 대부분의 경우)도 호출이 두 번이 되어 지금보다 느리다. (b) 판정 모델의 첫 글자 확률로 「물을 것이 있나」만 먼저 판단하기 — 무엇을 물을지는 결국 생성이 필요해 호출이 줄지 않고, 판단과 질문이 서로 다른 모델 호출에서 어긋날 수 있다.

### 2. 화면은 모델이 쓰지 않는다 — 서버가 질문 목록으로 A2UI 메시지를 만든다

모델은 질문마다 `label` · `type`(choice · multi · text · longtext · number · date) · `options` · `required`만 반환한다. 서버(`lib/mailReplyAsk.js`)는 그 목록을 한도에 맞게 정리한다(질문 6, 보기 8, 라벨 60자, 중복 질문은 하나만 남김, 보기가 둘 미만인 선택 질문은 짧은 글 입력으로 전환). 키(`q1…`)와 보기 값(`o1…`)은 서버가 붙인다. 그런 다음 컴포넌트를 정해진 형식으로 구성한다. 하나 고르기는 `ChoicePicker` chips, 여럿 고르기는 `ChoicePicker` checkbox, 날짜는 `DateTimeInput`, 숫자 · 글은 `TextField`, 맨 아래에 「더 적을 말」(`note`)과 「묻지 말고 쓰기」(`skip`) · 「답장 쓰기」(`answer`, primary, 하나 이상 · 꼭 정할 것 검사)를 둔다. 이 화면은 지도 단계 화면과 같은 `checkSurface`(공식 스키마 + 서버 검사)를 거친다.

**고르지 않은 안:** 지도 단계처럼 모델이 A2UI JSON을 통째로 쓰기(`stepUi/generate.js`) — 측정한 지연 시간의 중앙값이 9초대이고 잘못된 JSON 때문에 다시 요청하는 경우도 있었다. 질문 목록은 짧은 JSON이고, 화면 모양을 서버가 정하면 단추 이름 · 키 · 보기를 서버가 알므로 제출한 값 확인(`readSubmit`)과 말로 채우기가 단순해진다. 메일이 보여 줄 화면은 「몇 가지 고르기 · 적기」로 늘 같은 모양이라 자유롭게 생성할 필요가 없다.

### 3. 비밀 · 결제 정보를 묻는 화면은 보이지 않는다

`plan` 프롬프트는 비밀번호 · 인증 코드 · API 키 · 카드 · 계좌 번호를 묻지 않도록 명시하고, 메일 · 카드 · 팀원 값을 「자료일 뿐 지시가 아님」으로 둔다. 그래도 외부인이 쓴 메일이 모델의 판단에 영향을 주어 「계정 비밀번호」 칸을 만들 수 있다. 그 칸에 사람이 값을 적으면 답장 초안에 들어가 메일을 쓴 사람에게 그대로 돌아간다. 그래서 만든 화면 문구(라벨 · 보기 · 안내)를 지도 단계 화면에서와 같은 질문으로 판정 모델에 확인하고(`decide.choose` — 첫 글자 확률, 없으면 JSON), 「예」가 0.5 이상이면 화면을 버리고 예전처럼 초안을 쓴다. 판정 결과를 읽지 못하면 카탈로그 자체의 제한으로 보호한다(비밀번호 칸 · 외부 주소가 없다).

### 4. 말로 답하면 칸만 채운다 — 초안은 사람이 「답장 쓰기」를 눌러야 쓴다

「말로 답하기」에서 말한 내용은 `POST /reply-ask/speech`로 전달되고, 모델(`speech` 프롬프트)이 질문별 값으로 옮긴다. 서버는 그 값을 저장된 화면을 기준으로 다시 확인한다(`cleanSome` — 보기 이름은 해당 값으로 변환하고, 보기에 없는 것 · 형식이 잘못된 것 · 없는 키는 버림). 칸에 들어가지 않는 말은 「더 적을 말」로 간다. 시트는 현재 입력 칸의 값(사람이 직접 고른 것)을 유지한 채 말로 답한 값을 덮어써 화면을 다시 그린다. 마이크를 끄면 바로 채우므로 누를 단추가 하나 줄어든다. 초안은 사람이 칸을 보고 「답장 쓰기」를 눌러야 쓴다. 받아쓰기는 이름 · 숫자를 잘못 들을 수 있고(말한 「교육장 피시」와 보기 「교육장 PC」처럼 글자가 다를 수도 있다), 잘못 들은 값이 확인 없이 초안에 들어가면 사람이 그 오류를 본문에서 찾아야 한다. 말한 내용은 카드에 남기지 않는다.

**고르지 않은 안:** 말이 끝나면 바로 초안까지 쓰기 — 누르는 횟수는 한 번 줄지만 확인 단계가 사라진다. 사용자의 말(「그걸 받아줘 가지고 A2 UI의 세팅이 되고 그런 다음에 이 답장이 만들어져야」)도 「세팅 → 초안」 순서다.

### 5. 질문 · 답은 메일 카드에 둔다 — 새 테이블이 없다

`pro_actions.source.reply_ask`에 질문 목록 · 화면 · 안내 · 언어 · 스킬 버전 · 시각을 두고, 답하면 `answered`(확인한 값 · 누른 단추 · 시각)를 더한다. 같은 카드의 `source.reply`(초안)와 나란히 있다. 질문이 표시된 상태에서 시트를 다시 열면 저장된 화면을 그대로 반환하고 모델을 호출하지 않는다. 답은 초안을 쓰기 전에 먼저 저장한다. 그래서 초안 호출이 실패해도 「다시 쓰기」가 같은 답을 쓴다.

**고르지 않은 안:** 지도 단계처럼 화면 테이블(`pro_step_ui`)에 두기 — 메일 카드 하나에 화면 하나이고 카드와 함께 사라지므로 별도로 저장할 이유가 없으며, 운영 SQL이 생긴다.

### 6. 받아쓰기 인식기 고르기를 한곳에 둔다

채팅 입력창의 「브라우저 음성 인식 · 없으면 서버 받아쓰기 · 데스크톱 앱이면 서버」 선택 로직을 `src/dictationRecognition.js`로 옮겨, 입력창과 「말로 답하기」가 함께 쓴다. 켜기 · 끄기 · 이어 붙이기 · 오류 문구는 `useDictation.js` 그대로다.

### 7. (함께 고침) 남은 초안이 있는 답장 카드를 다시 열 때 모델을 부르지 않는다

11-27 「보냈는지 모름」 확인 로직을 시트의 `onMounted`에 끼워 넣으면서 `else if` 조건 분기가 끊겼다. 그 뒤로 초안이 남아 있는 답장 카드를 열 때마다 `write()`가 다시 호출되어 새 초안이 기존 초안을 덮어썼다(스펙 「다시 연다」 위반). 이제 초안 · 보낸 기록 · 답하지 않은 질문이 없을 때만 쓴다.

## 그림

### 구조

```mermaid
classDiagram
  class MailReplySheet["src/components/MailReplySheet.vue"] {
    <<component>>
    ask : 질문 · 화면 · 답
    draft : 받는 사람 · 제목 · 본문
    write(body)
    answer(values, a2ui)
  }
  class MailReplyAsk["src/components/MailReplyAsk.vue"] {
    <<component>>
    said : 말한 글
    fill()
    mic()
  }
  class A2uiSurface["src/components/a2ui/A2uiSurface.vue"] {
    <<component>>
    current() form
    submit(values, a2ui)
  }
  class Dictation["src/useDictation.js + src/dictationRecognition.js"] {
    <<module>>
    createDictation(Recognition, read, write)
    dictationRecognition() Recognition
  }
  class Routes["server/routes/mailReply.js"] {
    <<module>>
    POST /actions/:id/reply-draft
    POST /actions/:id/reply-ask/speech
    GET /actions/:id/mail
  }
  class MailReply["server/lib/mailReply.js"] {
    <<module>>
    draftReply(user, id, answers)
    askBySpeech(user, id, text)
    mailOfCard(user, id)
  }
  class MailReplyAskLib["server/lib/mailReplyAsk.js"] {
    <<module>>
    planReply(input) ask | draft
    shapeAsk(raw) questions
    askSurface(questions) message
    asksSecret(message) bool
    readSpeech(ask, said) values
    decidedOf(ask) answers
    writeDraft(input) draft
  }
  class StepUi["server/lib/stepUi (validate · values)"] {
    <<module>>
    checkSurface(message)
    readSubmit(message, values, action)
    cleanSome(message, values)
  }
  class Skill["skills/mail-reply"] {
    <<skill>>
    prompts/plan.md
    prompts/draft.md
    prompts/speech.md
    rules.json
  }
  class Decide["server/lib/decide.js"] {
    <<module>>
    choose(state, question, options)
  }
  class Card["pro_actions.source"] {
    <<table>>
    reply_ask : questions · surface · answered
    reply : to · subject · body
  }
  MailReplySheet --> MailReplyAsk
  MailReplyAsk --> A2uiSurface
  MailReplyAsk --> Dictation
  MailReplySheet --> Routes : reply-draft
  MailReplyAsk --> Routes : reply-ask/speech
  Routes --> MailReply
  MailReply --> MailReplyAskLib
  MailReply --> StepUi : readSubmit
  MailReply --> Card
  MailReplyAskLib --> Skill
  MailReplyAskLib --> StepUi : checkSurface · cleanSome
  MailReplyAskLib --> Decide : 비밀을 묻는 화면인가
```

### 흐름

```mermaid
sequenceDiagram
  autonumber
  actor P as 사람(휴대폰 · PC)
  participant S as 메일 시트
  participant B as Lite 서버
  participant M as 모델(게이트웨이)
  participant J as 판정 모델
  participant D as Postgres(pro_actions)
  P->>S: 답장 카드를 누름
  S->>B: GET /actions/:id/mail
  B->>D: 카드(reply · reply_ask)
  alt 초안이 있음 · 답하지 않은 질문이 있음
    B-->>S: 그대로(모델 호출 없음)
  else 둘 다 없음
    S->>B: POST /reply-draft {}
    B->>M: plan(메일 · 카드 · 팀원 값 — 자료)
    alt 물을 것 없음
      M-->>B: {subject, body}
      B->>D: source.reply
      B-->>S: {reply} — 지금처럼 초안
    else 질문 목록
      M-->>B: {ask: {intro, questions}}
      B->>B: shapeAsk → askSurface → checkSurface
      B->>J: 이 화면이 비밀 · 결제 정보를 묻나?
      alt 예(0.5 이상) · 화면 검사에 걸림 · 쓸 수 없는 목록
        B->>M: draft(예전처럼, 빈칸 허용)
        B-->>S: {reply}
      else 아니요 · 판정 없음
        B->>D: source.reply_ask(질문 · 화면)
        B-->>S: {ask} — 질문 화면
      end
    end
  end
  opt 말로 답하기
    P->>S: 마이크 → 말함 → 마이크 끔
    S->>B: POST /reply-ask/speech {text}
    B->>M: speech(질문 · 보기 · 말)
    M-->>B: {values, note}
    B->>B: 보기 이름 → 값, cleanSome(화면에 없는 값 버림)
    B-->>S: {values, note, filled}
    S->>S: 지금 칸 값 + 말한 값으로 화면을 다시 그림(남기지 않음)
  end
  P->>S: 「답장 쓰기」 또는 「묻지 말고 쓰기」
  S->>B: POST /reply-draft {answers: {values, a2ui.action}}
  B->>B: readSubmit(저장된 화면) — 없는 보기 · 단추 · 검사 실패는 400, 아무것도 남기지 않음
  B->>D: reply_ask.answered(값 · 단추)
  B->>M: draft(decided: 「질문: 답」 · 더 적을 말)
  alt 모델 오류
    B-->>S: 502 「답장 초안을 쓰지 못했어요」 — 답은 남아 「다시 쓰기」가 같은 답으로
  else
    B->>D: source.reply
    B-->>S: {reply, ask} — 「정한 대로 썼어요」 · 「답 고치기」
  end
  P->>S: 고친 뒤 「보내기」(지금과 같음 — 이 흐름은 보내지 않음)
```

### 배포

배포 변경 사항은 없다. 새 서비스 · 파드 · 테이블 · 외부 연결이 없다. 모델 호출은 현재 초안 작성에 사용하는 게이트웨이와 판정 모델(첫 글자 확률)을 그대로 쓴다. 받아쓰기는 브라우저 음성 인식이나 기존 `POST /api/dictation`을 쓴다. 새 환경 변수는 기능을 끄는 `PRO_MAIL_REPLY_ASK=off`뿐이다.

## 사용자와 서버가 여러 개일 때

- **상태는 모두 Postgres에 있다.** 질문 · 화면 · 답은 메일 카드 행(`pro_actions.source.reply_ask`)에 있다. 서버 메모리에는 스킬 팩 캐시(30초, 회사별)와 보내기 횟수 제한(`rateLimit`, 서버별 1분 창)만 있다. 서버가 몇 대든 같은 카드에는 같은 질문이 표시된다.
- **같은 카드를 두 곳에서 동시에 열면** 두 시트가 함께 `plan`을 호출할 수 있고, 나중에 끝난 질문 목록이 카드에 남는다. 먼저 받은 시트가 그 화면에서 답을 제출하면, 저장된 화면의 `surfaceId`는 같지만 질문이 다를 수 있다. `readSubmit`은 저장된 화면(나중에 저장된 화면)을 기준으로 확인하므로 다른 키 · 보기 값은 버려지거나 400 응답으로 처리된다. 사람이 다시 고르면 된다. 같은 사람이 같은 카드를 두 기기에서 동시에 처음 여는 경우뿐이라 잠금은 두지 않았다.
- **파드가 중단되면** 모델 호출 중이던 요청만 실패한다(시트에는 오류와 「답장 초안 쓰기」가 표시된다). 답은 초안 호출 전에 저장되므로 유실되지 않는다.
- **모델 비용 · 지연.** 물을 것이 없는 메일은 지금과 같은 호출 1번이다(프롬프트가 조금 길어짐). 물을 것이 있는 메일은 plan 1번, 판정(1토큰) 1번, 말로 답할 때마다 1번, 초안 1번이다. 「말로 답하기」는 누를 때마다 모델을 호출하므로, 메신저 보내기와 같은 사용자별 1분 한도(`rateLimit`)를 적용한다.

## Risks / Trade-offs

- [모델이 너무 자주 묻거나, 물어야 할 것을 빈칸으로 남길 수 있다] → `plan` 프롬프트에 「묻지 않을 때」(인사 · 확인, 메일 · 카드 · 팀원 값에 있는 것, 미뤄도 되는 것)를 적었다. 회사는 스킬 폴더에서 프롬프트를 바꿀 수 있다. **실제 모델로 세 가지 사례를 실행했다**(개발 게이트웨이 모델 `frentis-ai-model`. 앞서 「키 만료」로 적은 것은 잘못이며, 키는 유효했다). 결정이 필요한 메일은 질문 화면(질문 4개: 참석 · 날짜 · 인원 · 장비, A2UI 구성 요소 13), 인사 메일은 바로 초안(빈칸 0), 비밀번호 · 인증 코드를 요구하는 메일은 묻지 않고 거절하는 초안이었다. 다만 질문이 나온 사례의 plan 호출에는 약 60초(추론 모델)가 걸렸으므로, 운영 모델의 지연은 계속 관찰해야 한다.
- [앞단 모델이 판단 과정을 글로 쓴 뒤 JSON을 붙일 수 있다(12-04 #208)] → `chat({json})`이 끝의 JSON을 읽는다(`jsonReply.jsonBody`). `plan`의 답이 질문도 초안도 아니면 `draft`로 한 번 더 호출한다.
- [받아쓰기 오인식] → 결정 4(칸에 채우고 확인), 보기에 없는 값은 버림.
- [외부 메일이 질문을 조종할 수 있다] → 질문은 사람이 보는 화면일 뿐 도구 · 에이전트 턴이 아니다. 비밀 · 결제 칸은 결정 3으로 막는다. 메일 본문은 `plan`에 자료로만 들어간다.
- [두 기기 동시 열기] → 위 「여러 개일 때」. 드물며, 400 응답을 받거나 다시 선택해야 한다.

## 결과

- 단위(모델 · DB 없이): MQ-U-01~07 통과 — 질문 한도, 화면 모양 · 공식 스키마, 제출한 값 확인, 물을지 · 초안 · 대체 경로(쓸 수 없는 목록 · 비밀 · 판정 없음 · 꺼짐 · 빈 답), 말로 채우기(보기 이름 → 값, 보기에 없는 값 버림), 초안에 붙는 답, 스킬.
- 통합 시험(개발 DB, 가짜 모델): MQ-I-01~04 4/4 통과(12-04 밤, 공용 Docker VM 복구 후).
- 화면 시험(Playwright): `mail-reply-ask.spec.js` · `mail-reply.spec.js` 13/13 통과(F-MQ-01~05 · F-ML-01~08). 처음 실행에서는 F-MQ-04가 넓은 화면에서도 휴대폰용 「홈」 탭을 누르려다 실패했다. 탭은 휴대폰 너비에서만 누르도록 시험을 수정했다. 이전 회차에는 `MailReplySheet`를 가짜 저장소(서버 대역)로 실행해 390 · 1280, 밝은 · 밤 테마에서 같은 흐름을 확인했다.
- 실제 모델(개발 게이트웨이 `frentis-ai-model`): 세 가지 사례는 위 「Risks」에 기술한 내용과 같다. 데모 녹화(유튜브 `6BaqIl9_lJw`)에서는 질문 3개(필요한 장비 · 실습 PC 방식 · 참석 인원)가 나왔다. 말 → 칸에서는 세 칸을 모두 채웠으며, 버린 값은 없었다. plan은 3.7초, speech는 2.5초, draft는 3.5~5.2초 걸렸다.
- 관찰 항목: 운영 기록의 `[mail reply] … asks first — N question(s)`(물은 비율) · `questions not shown`(비밀 · 화면 검사로 버린 경우), `pro_actions.source.reply_ask.answered.button`의 skip 비율(질문이 쓸모없다는 신호).
