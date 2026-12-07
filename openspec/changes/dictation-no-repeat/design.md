# ADR: 받아쓰기 결과 목록을 「말 묶음」으로 읽는다 — 신뢰도 0인 확정 결과는 다음 결과가 이어 가면 그 결과로 바뀐다

- 상태: 제안 · 2026-12-07
- 결정 기록: 따로 없음. 오케스트레이터가 맡긴 판단은 아래 결정 1~3이다.
- 스펙: `openspec/specs/speech-to-text` 「채팅 입력창의 받아쓰기는 한 번 말한 말을 한 번만 넣는다」
- 설계 노트: 이 문서(2026-12-07 절)
- PR: uengine-oss/process-gpt-lite (PR을 연 뒤 record.md에 적음)
- 작업 보드: change `dictation-no-repeat`

## Context

**2026-12-07** 녹화(안드로이드 태블릿 Chrome, 75초)에는 다음과 같은 장면이 있다. 입력창 마이크로 「이음 오피스를 열어서 사용하는게 맞지 않나 … 이거 봐 봐 지금」이라고 말하자 입력창에 같은 말이 겹쳐 쌓였고, 그 글이 그대로 보내졌다. 보낸 메시지의 내용은 다음과 같다(인식기는 「이음」을 「이응」으로 적었다).

> 이응 이응 이응 오피스를 이응 오피스를 열어서 사용하는게 사용하는게 맞지 사용하는게 맞지 않나 사용하는게 맞지 않나 사용하는게 맞지 않나 사용하는게 맞지 않나 사용하는게 맞지 않나 이거 사용하는게 맞지 않나 이거 사용하는게 맞지 않나 이거 봐 사용하는게 맞지 않나 이거 봐 봐 사용하는게 맞지 않나 이거 봐 봐 지금

- **입력창 쪽.** 결과 목록에서 확정 결과를 차례로 하나씩 입력창 글에 이어 붙였다(`src/useDictation.js`의 예전 `onResult`: `while (used < results.length && results[used]?.isFinal) { committed = joinSpeech(committed, …); used++ }`).
- **안드로이드 Chrome 쪽.** Chromium 소스로 확인했다.
  - 예전 `SpeechRecognitionImpl.java`는 연속 모드에서 안드로이드 인식기의 부분 결과(`onPartialResults`)를 모두 확정으로 바꿨다(`if (mContinuous && provisional) provisional = false` — 「In continuous mode, Android's recognizer sends final results as provisional.」).
  - 부분 결과에는 신뢰도 점수가 없어, 네이티브 쪽(`speech_recognizer_impl_android.cc`)이 0을 채운다.
  - Blink(`speech_recognition.cc` `ResultRetrieved`)는 확정 결과를 목록에 쌓는다.
  - 그래서 한 번 말한 내용은 「점점 길어지는 확정 결과의 줄」로 온다. 부분 결과는 그 말의 안정된 글 전체를 담고 있어 다음 결과가 앞선 결과로 시작하고, 불안정한 끝 낱말만 바뀔 때는 같은 글이 되풀이된다.
- **Chromium의 고침.** becd144e(2026-10-12, 「Fix Android Web Speech API continuous mode, partials, and confidence」, main #1717013)부터 부분 결과는 중간 결과로 넘어오고, 신뢰도가 없으면 1.0이 채워진다. 이 버전이 보급되기 전의 Chrome과 업데이트하지 않은 기기에는 문제가 남는다.
- **재현.** 녹화에서 읽은 결과 15개를 고치기 전 코드에 입력하면, 보낸 메시지와 글자 하나까지 일치하는 글이 나온다(DV-U-15의 첫 확인).
- **확인해서 배제한 가설.** 「다시 시작(onend → start)할 때 앞의 확정 결과가 다시 온다」는 현상은 이 코드에서 일어나지 않는다. 세션마다 새 인식기 객체를 만들고, Blink는 `start()` 때 확정 목록을 비운다. 끝난 세션의 늦은 이벤트는 이미 무시한다(`rec !== r`).

## Goals / Non-Goals

**Goals:**
- 한 번 말한 말은 입력창에 한 번만 들어간다(안드로이드 Chrome의 이전 버전 포함).
- 데스크톱 Chrome · 수정된 버전 이후의 안드로이드 Chrome · 서버 받아쓰기의 동작은 그대로 유지한다.
- 쉬었다가 다시 듣기 시작해도 이미 넣은 말을 다시 붙이지 않는다. 듣는 동안 사람이 입력한 글은 남는다.

**Non-Goals:**
- 서버 받아쓰기 모델 · 회의 받아쓰기(범위 밖).
- 사람이 실제로 되풀이한 말을 걸러 내기 — 말의 뜻을 판단해야 하는 일이다.
- 사용자 에이전트로 기기 · 브라우저를 구분해 다르게 처리하기.

## Decisions

### 1. 결과 목록을 「말 묶음」으로 읽는다

- **덮어쓰기 규칙.** 신뢰도가 정확히 0인 확정 결과는 바로 다음 결과가 그 글 전체로 시작하면(앞뒤 공백을 뺀 문자열의 앞부분) 다음 결과로 바뀐 것으로 본다. 이렇게 이어진 결과들이 한 「말 묶음」이고, 묶음의 글은 마지막 결과의 글이다.
- **묶음이 닫히는 때.** 묶음이 신뢰도 있는 확정 결과로 끝나거나 다음 결과가 묶음을 이어 가지 않으면, 묶음이 닫히고 그 글이 입력창에 들어간다.
- **열린 마지막 묶음.** 아직 이어질 수 있는 마지막 묶음은 중간 결과처럼 보이고, 다음 이벤트에서 바뀐다.
- **순서.** 닫힌 묶음은 첫 번째 열린 묶음을 만나기 전까지만 차례로 넣는다. 예전처럼 중간 결과 뒤의 확정 결과는 기다린다.
- **비교 방식.** 인식기가 넘긴 글의 앞부분만 비교한다. 말의 뜻은 판단하지 않는다.
- **구현 위치.** 결과 목록을 읽는 로직은 순수 함수 `readResults(results, from)`로 분리해 node에서 시험한다. 두 입력창(채팅 입력창 · 메일 답장의 「말로 답하기」)이 같은 함수를 쓴다.

**선택하지 않은 안:**
- *낱말 겹침 지우기(앞 글의 끝 낱말과 새 글의 첫 낱말이 같으면 빼기)* — 말의 내용을 대조하는 방식이다. 사람이 실제로 되풀이한 말도 지우고, 인식기가 글을 고친 경우는 처리하지 못한다. 규칙 대신 뜻을 판단하라는 원칙에도 어긋난다.
- *마지막 결과만 쓰기(vueuse #3891 처럼 `results[resultIndex]`)* — 한 세션에 말이 여럿이면 앞선 말을 잃는다. 녹화에서도 「이응 오피스를 열어서」 다음에 「사용하는게 …」가 새로 시작했다. 데스크톱에서 확정된 말도 잃는다.
- *신뢰도 0인 확정 결과 버리기(react-speech-recognition의 안드로이드 처리 `confidence > 0`)* — 예전 안드로이드 Chrome은 세션을 빈 `onResults`로 끝내거나, 기기 인식기를 사용하므로 마지막 결과도 0이다. 그러면 말이 통째로 사라질 수 있다.
- *사용자 에이전트로 안드로이드를 구분하기* — 이번 녹화처럼 안드로이드 태블릿의 Chrome은 기본적으로 데스크톱 사이트를 요청하므로, 사용자 에이전트에 Android가 없다. 결과 자체의 신호(확정인데 신뢰도 0)가 버전과 기기를 직접 구분한다.
- *신뢰도와 상관없이 앞부분 규칙 적용* — 데스크톱에서 사람이 앞선 말을 그대로 되풀이하면(「네」 → 「네 알겠습니다」) 한 번 말한 내용이 사라진다. 데스크톱은 그대로 둔다.

### 2. 듣는 동안 입력한 글 뒤에는 이어지는 부분만 붙인다

- **지금처럼 두는 것.** 사람이 글을 입력해 입력창 글이 이 코드가 쓴 글과 달라지면, 보이던 글을 그대로 두고 이미 받은 결과는 입력창에 넣은 것으로 처리한다.
- **새로 정한 것.** 그다음 결과가 입력창에 넣은 것으로 처리한 마지막 결과(신뢰도 0 확정)를 이어 가면, 그 글 뒤에 새로 들린 부분만 붙인다(「회의록 정리!」 + 「회의록 정리해 줘」 → 「회의록 정리! 해 줘」).
- **데스크톱.** 중간 결과가 같은 자리에서 확정되는 데스크톱에서는 같은 상황에서도 지금처럼 그 확정 결과를 건너뛴다(DV-U-05).

**선택하지 않은 안:** 묶음 전체를 다시 붙이면 겹친다. 묶음을 버리면 그 뒤에 말한 것을 잃는다.

### 3. 다시 시작은 그대로 둔다

세션마다 새 인식기를 만들고, 세션이 끝날 때 보이던 글(열린 묶음 포함)은 지금처럼 입력창에 남긴다. 새 세션은 빈 결과 목록으로 시작하므로 이미 넣은 말이 다시 붙지 않는다. 시험으로 확인했다(DV-U-15 · F-VD-09).

## 그림

### 구조

```mermaid
classDiagram
  class Composer["Composer.vue / MailReplyAsk.vue"] {
    <<module>>
    text : 입력창 글
    read() string
    write(v)
  }
  class useDictation["src/useDictation.js"] {
    <<module>>
    +createDictation(Recognition, read, write)
    +readResults(results, from) said, hearing, settled
    +overtakable(result) boolean
    +joinSpeech(a, b) string
    -onResult(e)
    -onEnd()
  }
  class dictationRecognition["src/dictationRecognition.js"] {
    <<module>>
    +dictationRecognition(window) Recognition
  }
  class BrowserSR["webkitSpeechRecognition"] {
    continuous = true
    interimResults = true
    onresult(results, resultIndex)
  }
  class ServerSR["src/serverDictation.js ServerRecognition"] {
    results : 확정, confidence 1
  }
  class SpeechRecognitionResult {
    isFinal : boolean
    0.transcript : string
    0.confidence : number
  }
  Composer --> useDictation : createDictation
  Composer --> dictationRecognition : 인식기 고르기
  dictationRecognition --> BrowserSR : 브라우저에 있으면
  dictationRecognition --> ServerSR : 없으면(데스크톱 앱 · Firefox)
  useDictation --> SpeechRecognitionResult : 목록을 말 묶음으로 읽음
  BrowserSR --> SpeechRecognitionResult
  ServerSR --> SpeechRecognitionResult
```

### 흐름

```mermaid
sequenceDiagram
  actor P as 사람
  participant C as Composer.vue
  participant D as createDictation
  participant R as readResults
  participant S as 인식기(브라우저 음성 인식)
  P->>C: 마이크 누름
  C->>D: press / start
  D->>S: new Recognition() · start()
  P->>S: 「이음 오피스를 열어서 …」
  alt 예전 안드로이드 Chrome(연속 모드)
    S->>D: onresult [확정 0 「이응」]
    D->>R: readResults(목록, used)
    R-->>D: said 「」, hearing 「이응」 (열린 묶음)
    D->>C: write(글 + 「이응」)
    S->>D: onresult [… , 확정 0 「이응 오피스를 열어서」]
    R-->>D: hearing 「이응 오피스를 열어서」 (같은 묶음, 바뀜)
    S->>D: onresult [… , 확정 0 「사용하는게」]
    R-->>D: said 「이응 오피스를 열어서」 (묶음 닫힘), hearing 「사용하는게」
    D->>C: write(글 + 두 말, 한 번씩)
  else 데스크톱 Chrome · 고친 판 · 서버 받아쓰기
    S->>D: onresult [중간 결과 → 같은 자리에서 확정(신뢰도 > 0)]
    R-->>D: 확정은 said, 중간 결과는 hearing (예전과 같음)
  end
  opt 듣는 동안 사람이 글을 침
    P->>C: 「!」
    S->>D: onresult [… , 확정 0 「…정리해 줘」]
    D->>R: readResults(목록, 본 결과 수)
    R-->>D: 넣은 결과 「…정리」 뒤의 「해 줘」만
  end
  S->>D: onend (쉼 · 세션 끝)
  D->>D: committed = 보이던 글 그대로
  D->>S: 새 Recognition() · start() (빈 목록에서 시작 — 다시 붙이지 않음)
  P->>C: 보내기
  C->>D: cancel() — 그 뒤 결과는 버림
```

### 배포

배포 변경 사항 없음. 브라우저 안에서 결과를 읽는 로직만 바뀌었다.

## 여러 사용자 · 여러 대일 때

- 바뀐 부분은 각 사용자의 브라우저 안에서만 실행된다. 서버 · 데이터베이스 · 저장소에 추가되는 상태가 없다.
- 서버 받아쓰기(`POST /api/dictation`)의 상한 · 동작도 그대로다.

## Risks / Trade-offs

- **[인식기가 안정된 글의 앞부분을 고치면 새 말로 보고 붙여, 일부가 겹칠 수 있다]** → 녹화와 Chromium 코드상 안정된 글은 늘어나기만 한다. 실제 기기 확인이 필요하다.
- **[부분 결과에 점수를 주는 인식기(신뢰도가 0이 아님)]** → 이번 수정이 적용되지 않아 예전처럼 겹친다. 실제 기기 확인이 필요하다.
- **[예전 안드로이드 Chrome에서 사람이 다음 말을 앞선 말 전체로 시작한 경우]** → 두 말이 하나로 합쳐져 하나가 빠진다. 드문 경우로 보고 받아들인다.
- **[수정된 버전 이후의 Chrome]** → 신뢰도 1.0이고 실제 중간 결과가 전달되어 데스크톱과 동일하게 처리된다(DV-U-17).

## 결과

- **원인이 된 코드.** 예전 `src/useDictation.js` `onResult`의 확정 결과 이어 붙이기. 수정된 버전은 `readResults`를 거친다.
- **시험.** 단위 DV-U-15~17(고치기 전 코드에서 15 · 16 실패 확인), Playwright F-VD-09(휴대폰 390), 실제 Chromium에서 모듈 확인(임시 하네스).
- **지켜볼 것.** 실제 안드로이드 기기(예전 Chrome · 수정된 Chrome)에서 같은 말이 다시 겹치는지.
