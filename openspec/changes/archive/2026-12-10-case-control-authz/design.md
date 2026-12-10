# ADR: 건을 다루는 동작의 권한 확인을 통일하고, 서버가 계산할 값은 서버에서 정한다

- 상태: 구현 완료(검수 대기) · 2026-12-10
- 결정 기록: D-1210-CCA(이 change의 proposal 「확인할 것 · 위임 판단」 — 채팅 요청이므로 별도 번호를 받지 않음)
- 스펙: `openspec/specs/map-case-view` 「인스턴스 화면에서 건을 다룬다」(수정) · 「건을 옮기거나 습관 물음에 답하는 것은 건을 맡은 사람이나 관리자만 한다」 · 「건을 시작하는 카드와 습관 답의 요청 내용 · 확률은 서버가 정한다」(추가), `openspec/specs/process-map-formal` 「채택 전 점검을 보고 「제안으로 / 자동으로」 정한다」(수정)
- 설계 노트: 이 문서
- PR: (초안 PR에서 채움)
- 작업 보드: 채팅 요청(2026-12-10)

## Context

회사 프로세스 지도에서 진행되는 건을 다루는 동작은 여러 가지다. 멈추기 · 이어 가기 · 이 단계로 되감기 · 기다리는 단계 정하기 · 맡는 사람 바꾸기에서는 서버가 「그 건을 맡은 사람(시작한 사람)이거나 관리자」인지 확인한다. 다른 일로 옮기기와 습관 물음(「지난번처럼 …로 넘길까요?」)에 답하기도 같은 건을 바꾸는 동작이므로, 같은 기준을 적용한다.

화면이 보낸 판정 · 계산 값을 사실로 간주하지 않는다. 서버가 계산하거나 다시 읽을 수 있는 값은 두 군데에 있다.
- 프로세스를 「자동」으로 올리는 요청의 채택 전 점검 결과(경고 수)와 프로세스 이름
- 진행할지 묻는 카드에서 건을 시작할 때의 요청 내용(제목 · 본문 · 보낸 사람 · 고객) · 사건 종류 · 시작 일 확률, 그리고 습관 답의 확률

## Goals / Non-Goals

**Goals:**
- 건을 바꾸는 모든 동작은 하나의 공통 확인(맡은 사람 · 관리자)을 거친다. 해당하지 않으면 403을 반환하고 아무것도 남기지 않는다.
- 결정 원장에 누가 · 어떤 근거로(맡은 사람 · 관리자) 옮겼는지 남긴다.
- 화면은 서버가 준 「다룰 수 있음」 값에 따라 단추를 감춘다. 기준은 서버다.
- 채택 전 점검은 요청이 어디서 왔든 서버가 직접 한다. 원장에는 서버가 센 경고 수와 그래프의 이름만 남긴다.
- 카드 시작 · 습관 답의 내용과 확률은 서버가 남긴 기록(카드 · 지도)에서 다시 읽는다.

**Non-Goals:**
- 「담당자」의 범위를 단계를 맡은 사람까지 넓히는 것(현재 기준 유지 — proposal 위임 판단).
- 이미 저장된 옛 건의 `entry_odds`를 고치는 것(옮기지 않는다).
- 메일 제공자에서 메일 원본을 다시 가져오는 것(아래 결정 3).
- 건 권한 · 서버가 계산할 값과 관계없는 다른 구조 개선(여러 대 준비 · DB 반영 절차 등).
- 같은 습관 물음에 두 번 답하는 경우의 처리(현재 방식 유지).

## Decisions

### 1. 멈추기 · 되감기의 권한 확인을 함께 쓰고, 판단 근거를 돌려준다

지도 실행 방식 모듈의 확인 함수(맡은 사람이면 `owner`, 관리자면 `admin`, 아니면 403)를 내보내 옮기기 · 습관 답에서도 쓴다. 확인은 경로 처리기뿐 아니라 동작을 수행하는 서버 함수 안에서 한다 — 다른 호출 경로가 생겨도 빠지지 않도록 한다. 옮기기에서는 꼭 해야 하는 단계를 지나치는지 묻기 전에 권한을 확인한다(단계를 지나치는지 확인할 때도 원장에 줄을 남길 수 있다). 습관 답에서는 답을 남기기 전에 확인한다. 받아들인 옮기기는 원장 `ontology.case.move`에 `as`(owner · admin)와 `via`(move · habit)를 남긴다. 기존 멈추기 · 되감기 · 단계 정하기의 원장 줄은 그대로 둔다. 맡는 사람 바꾸기(지도 엔진)에 따로 있던 같은 판단에도 이 함수를 쓴다(문구는 「바꿀 수 있어요」 그대로). 403 문구에는 영어도 둔다.

**선택하지 않은 안:** 경로 처리기에서만 확인 — 같은 일을 하는 다른 경로(채팅 도구 등)가 생기면 확인이 빠진다. 단계를 맡은 사람도 허용 — 멈추기 · 되감기와 기준이 달라진다(proposal 위임 판단에 따라 현재 기준 유지).

### 2. 화면은 서버가 계산한 `controls.mine`에 따라 감춘다

건 조회 응답에 `controls.mine`(같은 확인의 결과)을 싣는다. 진행 보기(`/run`)는 이미 같은 값을 쓴다(이제 같은 함수로 계산). 「다른 일로 옮기기」와 맡는 사람 「바꾸기」(서버가 이미 같은 확인을 한다)는 인스턴스 화면의 「이 건 다루기」와 회사 지도의 건 패널 모두에서 이 값이 참일 때만 보인다. 습관 물음 카드 · 진행할지 묻는 카드는 건을 시작한 사람의 채팅에만 있으므로 화면은 그대로 두고, 서버의 403을 카드의 오류 줄에 표시한다.

**선택하지 않은 안:** 화면에서 시작한 사람의 id와 내 id를 비교 — 관리자 판단이 화면에도 생겨 규칙이 두 곳에 놓인다.

### 3. 카드 시작의 내용 · 확률은 서버가 작성한 카드에서 다시 읽는다

진행할지 묻는 카드는 서버가 사건(메일 · 채팅 요청 · 파일 · 타이머)을 읽을 때 남긴 메시지다. 화면은 그 내용을 바꿀 수 없다. 「진행」을 받으면 카드를 잡은 뒤(기존 조건부 잡기), 그 카드 내용에서 제목 · 본문 · 보낸 사람 · 고객 · 종류 · 파일 이름과 선택한 프로세스의 판정(후보 · 확률)을 읽는다. 사람이 선택한 시작 일이 후보에 있으면 해당 확률을 쓰고, 없으면 확률을 두지 않는다. 카드가 묻지 않은 프로세스면 400을 반환한다(잡은 카드는 놓는다). `messageId` 가 있는데 자기 카드가 아니면(없는 카드 · 남의 카드) 404 이고 건을 만들지 않는다 — 그 카드의 요청은 그 사람의 것이 아니고, 요청 없이 시작하면 빈 건이 된다. `messageId` 가 없으면 「직접 시작」으로 처리하고, 확률 없이 사람이 적은 글만 남긴다. 「진행」 뒤 카드에 남기는 선택 결과도 서버 값이다.

**선택하지 않은 안:** 메일 제공자에서 원본을 다시 가져오기 — 메일 본문은 서버에 따로 저장하지 않고 제공자 호출 비용이 들며, 채팅 · 파일 · 타이머 카드에는 원본이 없다(카드는 서버가 읽은 원본의 기록이다). 판정을 다시 실행하기 — 모델 호출이 늘고, 카드에 표시된 확률과 달라질 수 있다.

### 4. 습관 답의 확률은 그 건의 지도에서 다시 읽는다

습관 물음을 만들 때와 같은 방식으로 읽어(그 건이 마지막으로 끝낸 일 → 지도의 나가는 길), 「어느 일을 마친 뒤」와 선택한 일의 비율을 정한다. 길이 없으면 0이다. 화면은 선택한 일과 수락 여부만 보낸다. 이 값은 「물을지」를 조정하는 보정(calibrate)에서 읽는다.

「네」는 같은 읽기의 나가는 길 가운데 하나로만 옮긴다. 그 밖의 일은 409 이고 아무것도 남기지 않는다 — 다른 일로 가는 것은 꼭 하는 단계 확인을 거치는 「다른 일로 옮기기」다(물음이 나온 뒤 건이 옮겨졌으면 그때의 물음은 더 이상 맞지 않는다). 끝낸 일이 없으면 「어느 일 뒤」는 빈 값이고, 확률은 0이다. 이전에는 답에 물음을 제시할 때의 화면 값이 남았으므로, 보정이 읽는 값의 기준이 「답하는 때의 지도」로 바뀐다(물음과 답 사이에 지도가 거의 바뀌지 않으므로 대개 같은 값이다).

**선택하지 않은 안:** 물음 카드에 남긴 확률을 읽기 — 카드가 나온 뒤 건이 옮겨졌다면 답하는 시점의 값이 아니다. 답하는 시점의 지도가 답에 맞는다.

### 5. 채택 전 점검은 요청마다 서버가 하고, 확인 칸이 없는 요청에 경고가 있으면 「새로 고쳐 주세요」

「자동」으로 올리는 요청이면 확인 칸(`ack`)이 있든 없든 서버가 같은 점검을 실행한다. 확인 칸이 없고 경고가 있으면 409 `check: 'refresh'`를 반환한다(현재 화면은 늘 확인 칸을 보낸다 — 이전 화면 · 스크립트만 해당). 경고가 없으면 받아들인다. 점검이 오류로 끝나면 503 이고 단계는 그대로다(닫힌 쪽으로 실패 — 따라갈 흐름이 없는 루틴 · 없는 프로세스만 점검 없이 단계 바꾸기가 답한다). 원장에는 서버가 센 경고 수와 그래프의 이름을 남긴다. 화면이 보낸 경고 수는 「점검 뒤 늘었나」를 비교하는 데만 쓴다. 까닭은 사람이 적은 글이므로 그대로 남긴다.

**선택하지 않은 안:** 확인 칸이 없는 요청을 모두 400으로 처리 — 경고가 없는 프로세스까지 막는다. 기존 경로 유지 — 점검 없이 채택하는 경로가 남는다.

## 그림

### 구조

```mermaid
classDiagram
  class OntologyRoutes["routes/ontology.js"] {
    <<routes>>
    POST /ontology/cases
    POST /ontology/cases/:id/move
    POST /ontology/cases/:id/habit
    GET /ontology/cases/:id
    POST /ontology/processes/status
  }
  class Run["lib/ontology/run.js"] {
    <<module>>
    +moveByPerson(me, id, task, reason, confirm)
    +answerHabit(me, caseId, to, accepted)
    +startCase(me, values)
    +habitFor(caseId)
  }
  class RunMode["lib/ontology/runmode.js"] {
    <<module>>
    +controlOf(me, c) owner|admin|null
    +mayControl(me, c) owner|admin
  }
  class EntryCard["lib/ontology/entryCard.js"] {
    <<module>>
    +claimStart(me, messageId)
    +ownCard(me, id)
    +requestFromCard(content, proc, entry)
  }
  class StepRule["lib/ontology/steprule.js"] {
    <<module>>
    +guardMove(me, caseId, task, confirm, reason)
  }
  class Ledger["pro_policy_decisions"] {
    <<table>>
    user_id
    action_kind
    facts jsonb
  }
  class Cases["pro_po_cases"] {
    <<table>>
    started_by
    trigger
    request
    entry_odds
  }
  class Answers["pro_onto_answers"] {
    <<table>>
    from_task
    to_task
    p
  }
  class Card["pro_messages (onto-entry)"] {
    <<table>>
    content.mail
    content.choice
  }
  OntologyRoutes --> Run
  OntologyRoutes --> EntryCard
  Run --> RunMode : 같은 확인
  Run --> StepRule : 확인 뒤에
  Run --> Ledger : as · via
  Run --> Cases
  Run --> Answers : 서버의 p
  EntryCard --> Card : 다시 읽음
```

### 흐름

```mermaid
sequenceDiagram
  participant P as 사람(화면)
  participant R as routes/ontology.js
  participant Run as run.js
  participant M as runmode.js
  participant G as steprule.js
  P->>R: POST /cases/:id/move {task, reason, confirm}
  R->>Run: moveByPerson
  Run->>M: mayControl(me, c)
  alt 맡은 사람도 관리자도 아님
    M-->>P: 403 (아무것도 남기지 않음)
  else owner · admin
    Run->>G: guardMove
    alt 꼭 하는 단계를 지나침 · 확인 없음
      G-->>P: {confirm, required}
    else
      Run->>Run: moveCase
      Run->>Run: ledger ontology.case.move {as, via:'move'}
      Run-->>P: 200
    end
  end
```

```mermaid
sequenceDiagram
  participant P as 사람(화면)
  participant R as routes/ontology.js
  participant E as entryCard.js
  participant Run as run.js
  P->>R: POST /cases {proc, entry, messageId, picks}
  R->>E: claimStart(me, messageId)
  alt 시작했거나 거절했거나 시작하는 중
    E-->>P: 409 + 지금 카드
  else 자기 카드를 잡음
    R->>E: requestFromCard(카드 내용, proc, entry)
    alt 카드가 묻지 않은 프로세스
      R->>E: releaseStart
      R-->>P: 400
    else
      R->>Run: startCase(카드의 내용 · 종류 · 판정 확률)
      R-->>P: 200 (카드에 서버의 고른 결과)
    end
  else messageId 가 있는데 자기 카드가 아님(없는 카드 · 남의 카드)
    R-->>P: 404 (건 없음)
  else messageId 없음
    R->>Run: startCase(kind manual, 확률 없음, 사람이 적은 글)
  end
```

```mermaid
sequenceDiagram
  participant P as 관리자(화면 · 스크립트)
  participant R as routes/ontology.js
  participant C as adoptWarnings(simulateProcess)
  participant L as review.js ledger
  P->>R: POST /processes/status {status: adopted, ack?, warnings?, name?, reason?}
  R->>C: 점검(요청마다)
  alt 점검을 하지 못함(서버 오류)
    R-->>P: 503 (단계 그대로 — 점검 없이 받아들이지 않음)
  else 경고 있음 · ack 칸 없음
    R-->>P: 409 {check: refresh, warnings}
  else 경고 있음 · ack 가 true 아님
    R-->>P: 409 {check: ack, warnings}
  else 화면이 본 수 < 서버의 수
    R-->>P: 409 {check: stale, warnings}
  else 받아들임(경고 없음 또는 확인함)
    R->>R: 그래프 SET status · RETURN name
    R->>L: ontology.promote (서버의 경고 수 · 그래프 이름 · 사람이 적은 까닭)
    R-->>P: 200
  end
```

```mermaid
sequenceDiagram
  participant P as 사람(습관 카드)
  participant R as routes/ontology.js
  participant Run as run.js answerHabit
  participant M as runmode.js
  P->>R: POST /cases/:id/habit {to, accepted}
  R->>Run: answerHabit
  Run->>Run: habitReading(마친 일 · 지도의 나가는 길)
  Run->>M: mayControl(me, c)
  alt 맡은 사람도 관리자도 아님
    M-->>P: 403 (답 · 옮기기 없음)
  else 「네」인데 to 가 나가는 길이 아님
    Run-->>P: 409 (「다른 일로 옮기기」로)
  else
    Run->>Run: pro_onto_answers (from · p 는 서버의 읽기)
    opt 「네」
      Run->>Run: moveCase · ledger ontology.case.move {as, via:'habit'}
    end
    Run-->>P: 200
  end
```

### 배포

배포 변경 사항 없음.

## 여러 사용자 · 여러 대일 때

새 상태를 두지 않는다. 확인에 쓰는 값(건을 시작한 사람 · 관리자 여부 · 카드 내용 · 지도)은 모두 요청마다 DB와 회사 그래프에서 읽는다. 앱 서버를 늘려도 결과는 같다. 카드 잡기는 기존 조건부 UPDATE 하나를 그대로 쓴다.

## Risks / Trade-offs

- [확인 칸 없이 「자동」으로 올리던 스크립트 · 시험이 409를 받는다] → 시험을 점검 · 확인 순서로 수정한다(경고 수를 409 응답에서 읽어 다시 보냄).
- [배포 사이에 이전 화면이 남아 있으면 채택 시 409 반환] → 현재 화면은 확인 칸을 늘 보내므로 새로 고치면 된다. 안내 문구도 이를 알린다.
- [옛 건의 시작 일 확률은 그대로] → 새 건부터 서버 값만 남는다.
- [건을 맡지 않은 단계 담당자는 옮길 수 없다] → 현재 멈추기 · 되감기와 같은 기준이다. 범위를 넓히려면 따로 정한다.
- [열린 change `edge-step-condition`도 옮기기의 꼭 하는 단계 확인을 바꾼다] → 먼저 병합되는 쪽에 맞추되, 순서(권한 확인 → 꼭 하는 단계 확인)는 지킨다.

## 결과

- 건을 바꾸는 모든 동작은 `controlOf`/`mayControl` 하나를 거친다(멈추기 · 이어 가기 · 되감기 · 단계 정하기 · 맡는 사람 바꾸기 · 옮기기 · 습관 답, 진행 보기와 건 응답의 `controls.mine`).
- 시험: 단위 CCA-U-01~05, 통합 CCA-I-01~04(실제 DB · 경로 · 지도 엔진), 화면 F-CCA-01~03 — 결과와 사진은 `openspec/specs/map-case-view/e2e/results/`에 있다. 물음을 제시할 때와 답할 때의 확률이 다른 경우(화면 99% · 서버 70%)는 CCA-I-02에서 확인한다.
- 지켜볼 것: 원장 `ontology.case.move`의 `as`가 admin인 줄(관리자가 남의 건을 옮긴 일), 운영 중 채택 409 `refresh`가 발생하는지(이전 화면이 남아 있는 경우).
- 상태: 구현 완료(검수 대기).
