# ADR: 채팅 「그래」로 한 지우기 승인도 기억하고, 그 승인이 있었던 작업 카드에서 거둔다

- 상태: 제안 · 2026-12-12
- 결정 기록: 사용자 결정 2026-12-12 「기억 + 거두기 링크」(#282 carry-on-not-stall 의 물을 것 1 — 안 C). 결정 번호 없음(채팅으로 받은 결정 — D-MMDD-NN 을 매기지 않음). 「지금 실행」의 예약 동의 범위(결정 4)는 검증 물을 것 1 — 닫힌 쪽으로 구현하고 오케스트레이터에 보고. 오케스트레이터 전달: 「A deletion approved by a chat 「그래」 also leaves the 「다음부터 묻지 않기」 memory, just like pressing the card … Pressing 「거두기」 removes only that memory.」
- 스펙: `openspec/specs/agent-browser` 「에이전트가 시작한 작업은 결제 · 보내기 · 게시 · 되돌릴 수 없는 일만 사람의 승인 카드를 거친다」 · 「되돌릴 수 없는 일은 처음 한 번만 묻는다 — 판단 차례와 승인 기억」, `openspec/specs/browser-handoff` 「기다리는 작업에 입력창으로 답한다」 · 「맥락이 정한 고르기는 묻지 않고 이어 간다」, `openspec/specs/turn-plan` 「메시지를 보내면 몇 초 안에 …」
- 설계 노트: 이 문서 · `research/carryon-eval-misses.md`(#282 실제 모델 평가의 빗나감 둘)
- PR: uengine-oss/process-gpt-lite (가지 `feat/chat-approval-memory`)
- 작업 보드: lite/chat-approval-memory(이 보드의 id 꼴 — M-… 번호 없음)

## Context

#282(carry-on-not-stall)는 「다음부터 묻지 않기」가 보이는 지우기 승인 카드(그 사람 자신의 항목 지우기)를 입력창의 동의로도 승인하게 했다. 다만 모델이 자유 문장을 읽은 결과가 오래 남는 권한이 되지 않도록 닫힌 쪽을 골랐다. 그래서 그 승인은 그 작업 안에서만 덮었고, 기억은 카드를 눌렀을 때만 남겼다. 사용자는 안 C를 골랐다. 채팅 동의도 카드처럼 기억하되, 결정 기록에 한 줄을 남기고 「거두기」를 보인다.

함께 받은 것: #282의 실제 모델 평가(`server/eval/carryOn/measure.mjs`, n=2)가 38/42로 끝났다. 맥락 고르기 CH-01 은 2/2 가 「묻기」였고, 계획 PL-03 은 사람이 시킨 확인 단계까지 2/2 빼 버렸다(`research/carryon-eval-misses.md`).

## Goals / Non-Goals

**Goals:**
- 채팅 동의로 승인한 지우기도 그 사람 × 사이트의 승인 기억을 남긴다. 기억 줄은 「채팅으로 승인」이라고 말한다.
- 그 승인이 있었던 작업 카드에 「채팅 「<말>」로 승인 — 다음부터 묻지 않음 · 거두기」 한 줄을 남기고, 「거두기」는 그 기억 하나만 지운다.
- 대상은 #282 그대로다. 그 사람 자신의 항목 지우기만 해당하고, 결제 · 보내기 · 게시 · 해지 · 계정 · 남의 것은 누름만 받는다.
- #282 평가의 빗나감 둘을 판정 쪽에서 고친다(스킬의 질문 · 계획의 표시). 사례의 기대는 바꾸지 않는다.

**Non-Goals:**
- 승인 카드의 체크 칸(「다음부터 묻지 않기」)을 입력창 답에 반영하기. 체크 칸은 화면에만 있고 서버는 모른다. 입력창 답은 카드의 기본값(켜짐)을 따른다(Risks).
- 예약 실행의 기억(그쪽 카드는 입력창으로 답할 수 없다 — 사람이 지켜보지 않는다).

## Decisions

### 1. 입력창 동의는 카드 누름과 같은 기억 길을 탄다 — 「채팅」 표시만 더한다

입력창의 동의가 「다음부터 묻지 않기」가 보인 카드를 승인하면, 카드 누름과 같은 기억 길로 간다. 그 기억(`pro_profile.browser_allows` 한 줄)에는 `via: 'chat'` 과 `id` 를 남긴다. 같은 작업 안의 줄(task.allows)도 같다. 별도의 기억 저장소를 만들지 않았으므로, 의도 판정이 기억을 읽는 방식(by_approval)도 그대로다.

**선택하지 않은 안:** 채팅 승인을 다른 갈래로 저장(예: 짧은 기한) — 사용자 결정은 「카드처럼」이었다. 기한은 거두기 링크가 대신한다.

### 2. 결정 기록 = 그 작업 카드의 한 줄, 거두기 = 기억 id 하나

기억을 남길 때 그 작업 카드에 줄을 단다(content.allowNotes: 사이트 · 사람이 쓴 말 40자까지 · 기억 id · 때). 화면은 「채팅 「그래」로 승인 — 다음부터 묻지 않음」과 「거두기」를 보인다. 「거두기」는 `DELETE /api/browser/allows/:id` 를 부른다. 서버는 다음을 한 번에 처리한다.
- 그 사람 · 이 회사의 그 id 한 줄을 지운다(한 문장, 같은 사이트의 다른 줄은 남김).
- 이 서버에서 도는 그 사람 작업의 같은 줄을 잊는다.
- 카드의 줄을 「거뒀어요」로 바꾼다. 그 사이트에 그 사람의 다른 기억 줄이 남았으면(카드로 승인한 줄 · 옛 줄 — 같은 문장이 돌려주는 `left`) 「다음 지우기는 다시 물어요」 대신 「다른 기억 N줄은 남아 있어요」라고 쓴다(검증 2회차 — 화면이 권한 상태와 다르게 말하지 않게).
- 그 기억이 이미 없으면 그 사람의 카드 줄에 `gone` 을 남겨 「이미 거둬졌어요」가 다시 열어도 그대로이게 한다. 그 id 가 다른 사람의 기억에 아직 있으면 아무것도 바꾸지 않고 403(프로젝트 방의 구성원 카드).

기억을 저장하지 못한 설치(SQL 081 전 · 프로필 없음)에서는 줄만 「이 작업 안에서만 묻지 않음」으로 남고, 거두기는 없다.

**선택하지 않은 안:**
- 방에 따로 채팅 메시지를 남기기 — 같은 일의 기록이 둘로 나뉜다. 작업 카드는 그 승인이 있었던 자리다.
- 설정의 「거두기」(사이트 전체)를 재사용 — 「그 기억만」이라는 결정과 다르다(같은 사이트에 카드로 남긴 다른 기억까지 지운다).

### 3. #282 평가의 빗나감은 판정 쪽에서 고친다

- CH-01(맥락 고르기): 기대(제목 없는 빈 노트북)는 PO 해석 그대로 맞다. 스킬 `carry-on` 의 질문을 고쳤다. 「누가 고를지 말하지 않고 골라서 이어 가자는 말」은 맡긴 것으로, 「잃는 것이 가장 적은 보기(비어 있거나 쓰이지 않은 것)」는 알맞은 보기로 읽게 했다. 「사람이 직접 고르겠다고 분명히 했을 때」만 묻는다. 낱말 대조는 없고, 회사가 고쳐 쓰는 스킬 글이다.
- PL-03(계획의 확인 단계): 기대(사람이 시킨 확인은 남는다)가 맞다. 한 표시(`asks`)에 「묻기만 함」과 「시키지 않음」 두 조건을 담았더니 실제 앞단 모델이 사람이 시킨 확인까지 묻기만 하는 단계로 표시했다. 그래서 두 사실을 따로 표시하게 나눴다(`asks` · `asked_for`). 서버는 `asks && !asked_for` 만 뺀다.

**선택하지 않은 안:** 사례의 기대를 바꾸기 — 두 기대 모두 요청 · 스펙과 맞는다.

### 4. 「지금 실행」에서 입력창으로 한 승인은 예약의 동의를 넓히지 않는다

카드 누름은 「지금 실행」(사람이 채팅에서 시킨 그 예약의 실행)에서 그 사람 × 호스트와 그 예약의 동의 두 곳에 기억을 남긴다(D-1210-01). 입력창의 「그래」는 그 사람 × 호스트에만 남긴다(`allowScopes(task, via)` — 동의받은 예약 실행: 예약만, 「지금 실행」: 카드면 둘 · 채팅이면 사람만, 그 밖: 사람만). 까닭은 둘이다.
- 모델이 읽은 말이 아무도 지켜보지 않는 예약 실행의 권한이 되지 않게 한다. 예약의 동의는 카드를 눌러야만 넓어진다.
- 작업 카드의 「거두기」(id 하나)가 그 기억을 다 거둔다. 예약의 동의에 id 없이 남기면, 카드는 「거뒀어요 · 다음 지우기는 다시 물어요」라고 보이는데 그 예약의 다음 실행은 묻지 않는다(검증 A2-1 · B2-1).

동의받은 예약 실행(사람 없음)의 카드는 입력창으로 답할 수 없다(`consentApproval` 은 typable 을 주지 않는다). 와도 남기지 않는다.

**선택하지 않은 안:** 카드 누름과 같이 예약의 동의에도 남기고, 「거두기」가 그 줄도 함께 거두기 — 예약의 동의 줄에 id 를 더해야 하고, 모델이 읽은 동의가 무인 실행으로 번진다. 사용자가 이쪽을 원하면 바꾼다(물을 것 1).

## 그림

### 구조

```mermaid
classDiagram
  class answerWaiting["lib/browser.js answerWaiting(approve)"] {
    answerMeta = {remember: true, via: 'chat', said}
  }
  class approveCase["lib/browser.js act approve"] {
    rememberNow · rememberVia
  }
  class effectGate["lib/browser.js effectGate"] {
    rememberAllow(task, {host, line, via})
    noteChatAllow(task, {host, kept, said})
  }
  class allows["lib/browserAllows.js"] {
    remember(userId, {host, line, task, via}) → {stored, id}
    revokeOne(userId, id) → {removed, host, line, task}
    list() lines[].via
  }
  class revoke["lib/browser.js revokeAllowById"] {
    revokeOne · forgetAllowLine · card allowNotes.revoked
  }
  class route["index.js DELETE /api/browser/allows/:id"]
  class card["TaskCard.vue allowNotes 줄 · 거두기"]
  answerWaiting --> approveCase
  approveCase --> effectGate
  effectGate --> allows
  card --> route
  route --> revoke
  revoke --> allows
```

### 흐름 — 채팅 동의 → 다음 작업 → 거두기

```mermaid
sequenceDiagram
  actor P as 사람
  participant A as agent.js
  participant B as browser.js(작업 A)
  participant M as browserAllows(DB)
  participant C as 작업 카드
  B-->>P: 승인 카드(「다음부터 묻지 않기」 보임)
  P->>A: 「그래」
  A->>B: answerWaiting(approve) — via chat
  B->>M: remember(via chat) → id
  B->>C: allowNotes 「채팅 「그래」로 승인 — 다음부터 묻지 않음 · 거두기」
  Note over B: 다음 작업 B — 같은 사이트 지우기: 의도 판정이 기억을 읽어 카드 없음
  P->>C: 거두기
  C->>M: DELETE /api/browser/allows/:id → 그 줄 하나
  M-->>C: 줄 「거뒀어요」(남은 줄 left 0 → 「다음 지우기는 다시 물어요」 · 1 이상 → 「다른 기억 N줄은 남아 있어요」)
  Note over B: 그다음 작업 — 다시 승인 카드
```

### 흐름 — 다른 길 1: 누름만 받는 카드

```mermaid
sequenceDiagram
  actor P as 사람
  participant A as agent.js
  participant B as browser.js
  B-->>P: 보내기 · 결제 · 계정 · 남의 것 카드(「다음부터 묻지 않기」 없음 · typable 아님)
  P->>A: 「그래」
  A-->>P: 승인 보기 없음 → 「작업 카드에서 눌러 주세요」
  Note over B,P: 카드는 그대로 기다림 · remember 를 부르지 않음 · 기억 · 줄 없음
```

### 흐름 — 다른 길 2: 저장할 곳이 없음 · 「지금 실행」 · 이미 사라진 기억

```mermaid
sequenceDiagram
  actor P as 사람
  participant B as browser.js
  participant M as browserAllows(DB)
  participant S as scheduleLogins(예약 동의)
  participant C as 작업 카드
  P->>B: 「그래」(내 항목 지우기 카드)
  alt SQL 081 전 · 프로필 없음
    B->>M: remember → stored false
    B->>C: 줄 「이 작업 안에서만 묻지 않음」(거두기 없음)
  else 「지금 실행」(scheduleRef)
    B->>M: remember(via chat) → id
    Note over B,S: allowScopes = [person] — 예약 동의에는 남기지 않음
    B->>C: 줄 「… 다음부터 묻지 않음 · 거두기」
  end
  P->>C: 거두기(그 기억이 설정에서 이미 사라짐)
  C->>M: DELETE /api/browser/allows/:id → 404
  C-->>P: 「이미 거둬졌어요」(오류 없음 · 카드에 gone 으로 남음)
```

배포 변화 없음(새 서비스 · SQL 없음 — 기억은 기존 `pro_profile.browser_allows`(SQL 081)에, 새 주소 `DELETE /api/browser/allows/:id` 하나).

## 여러 사용자 · 여러 대일 때

- 기억 · id · via 는 DB(`pro_profile.browser_allows`)에 있다. 어느 앱 서버의 거두기도 같은 결과다. 거두기는 한 문장으로 그 id 한 줄만 지운다(동시에 두 번 눌러도 하나는 0).
- 작업 카드의 줄은 메시지 행에 있다. 거두기는 그 사람의 방의 카드만 고친다.
- 「이 서버에서 도는 작업이 그 줄을 잊는다」는 사이트와 질문 줄이 같은 작업 줄을 모두 지운다. 같은 질문을 카드로 승인한 다른 작업의 줄도 지워질 수 있다(닫힌 쪽 — 그 작업은 다음 지우기를 다시 묻는다).
- 「이 서버에서 도는 작업이 그 줄을 잊는다」는 그 서버의 메모리다. 다른 앱 서버에서 이미 도는 작업은 끝날 때까지 그 줄을 가질 수 있다(기존 사이트 거두기와 같은 한계 — 그 작업에서 사람이 승인한 것).

## Risks / Trade-offs

- 사람이 카드의 체크 칸을 끈 채 입력창으로 「그래」라고 하면, 서버는 그 칸을 모르므로 기억한다. 줄과 「거두기」가 바로 그 자리에 보이므로 한 번에 되돌릴 수 있다.
- 판정이 동의를 잘못 읽으면 다음 작업까지 묻지 않는다. 사용자가 고른 대가다. 0.85 기준, 내 항목 지우기만, 줄 · 거두기로 줄인다.
- CH-01 · PL-03 고침은 실제 모델로 다시 재야 한다(오케스트레이터).
- 「지금 실행」의 채팅 승인은 예약의 동의에 남지 않으므로, 그 예약이 사람 없이 돌 때 첫 지우기는 한 번 더 묻는다(결정 4 — 사용자가 넓히기를 원하면 바꾼다).
- 프로젝트 방의 다른 구성원에게도 「거두기」가 보일 수 있다. 서버가 그 사람의 것만 지우고, 남의 기억이면 403 「다른 사람의 승인 기억이라 거둘 수 없어요」로 답하며 줄을 바꾸지 않는다.

## 결과

- 시험: 단위 CAM-U-01~06, 통합 CAM-I-01 · 02, 화면 F-CAM-01~03(PC 낮 · 밤 · 휴대폰 · 이미 사라진 기억 · 같은 사이트에 남은 기억). 결과는 record.md 「시험」.
