# ADR: 채팅 「그래」로 한 지우기 승인도 기억하고, 그 승인이 있었던 작업 카드에서 거둔다

- 상태: 제안 · 2026-12-12
- 결정 기록: 사용자 결정 2026-12-12 「기억 + 거두기 링크」(#282 carry-on-not-stall 의 물을 것 1 — 안 C). 오케스트레이터 전달: 「A deletion approved by a chat 「그래」 also leaves the 「다음부터 묻지 않기」 memory, just like pressing the card … Pressing 「거두기」 removes only that memory.」
- 스펙: `openspec/specs/agent-browser` 「에이전트가 시작한 작업은 결제 · 보내기 · 게시 · 되돌릴 수 없는 일만 사람의 승인 카드를 거친다」 · 「되돌릴 수 없는 일은 처음 한 번만 묻는다 — 판단 차례와 승인 기억」, `openspec/specs/browser-handoff` 「기다리는 작업에 입력창으로 답한다」 · 「맥락이 정한 고르기는 묻지 않고 이어 간다」, `openspec/specs/turn-plan` 「메시지를 보내면 몇 초 안에 …」
- 설계 노트: 이 문서 · `research/carryon-eval-misses.md`(#282 실제 모델 평가의 빗나감 둘)
- PR: uengine-oss/process-gpt-lite (가지 `feat/chat-approval-memory`)
- 작업 보드: lite/chat-approval-memory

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
- 카드의 줄을 「거뒀어요」로 바꾼다.

기억을 저장하지 못한 설치(SQL 081 전 · 프로필 없음)에서는 줄만 「이 작업 안에서만 묻지 않음」으로 남고, 거두기는 없다.

**선택하지 않은 안:**
- 방에 따로 채팅 메시지를 남기기 — 같은 일의 기록이 둘로 나뉜다. 작업 카드는 그 승인이 있었던 자리다.
- 설정의 「거두기」(사이트 전체)를 재사용 — 「그 기억만」이라는 결정과 다르다(같은 사이트에 카드로 남긴 다른 기억까지 지운다).

### 3. #282 평가의 빗나감은 판정 쪽에서 고친다

- CH-01(맥락 고르기): 기대(제목 없는 빈 노트북)는 PO 해석 그대로 맞다. 스킬 `carry-on` 의 질문을 고쳤다. 「누가 고를지 말하지 않고 골라서 이어 가자는 말」은 맡긴 것으로, 「잃는 것이 가장 적은 보기(비어 있거나 쓰이지 않은 것)」는 알맞은 보기로 읽게 했다. 「사람이 직접 고르겠다고 분명히 했을 때」만 묻는다. 낱말 대조는 없고, 회사가 고쳐 쓰는 스킬 글이다.
- PL-03(계획의 확인 단계): 기대(사람이 시킨 확인은 남는다)가 맞다. 한 표시(`asks`)에 「묻기만 함」과 「시키지 않음」 두 조건을 담았더니 실제 앞단 모델이 사람이 시킨 확인까지 묻기만 하는 단계로 표시했다. 그래서 두 사실을 따로 표시하게 나눴다(`asks` · `asked_for`). 서버는 `asks && !asked_for` 만 뺀다.

**선택하지 않은 안:** 사례의 기대를 바꾸기 — 두 기대 모두 요청 · 스펙과 맞는다.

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
  M-->>C: 줄 「거뒀어요」
  Note over B: 그다음 작업 — 다시 승인 카드
```

### 흐름 — 다른 길

```mermaid
sequenceDiagram
  actor P as 사람
  participant B as browser.js
  participant M as browserAllows
  B-->>P: 보내기 · 결제 · 계정 · 남의 것 카드(「다음부터 묻지 않기」 없음)
  P->>B: 「그래」 — 승인 보기 없음 → 「작업 카드에서 눌러 주세요」, 기억 없음
  B->>M: (저장할 곳 없음) remember → stored false
  B-->>P: 카드 줄 「이 작업 안에서만 묻지 않음」(거두기 없음)
```

배포 변화 없음(새 서비스 · SQL 없음 — 기억은 기존 `pro_profile.browser_allows`(SQL 081)에, 새 주소 `DELETE /api/browser/allows/:id` 하나).

## 여러 사용자 · 여러 대일 때

- 기억 · id · via 는 DB(`pro_profile.browser_allows`)에 있다. 어느 앱 서버의 거두기도 같은 결과다. 거두기는 한 문장으로 그 id 한 줄만 지운다(동시에 두 번 눌러도 하나는 0).
- 작업 카드의 줄은 메시지 행에 있다. 거두기는 그 사람의 방의 카드만 고친다.
- 「이 서버에서 도는 작업이 그 줄을 잊는다」는 그 서버의 메모리다. 다른 앱 서버에서 이미 도는 작업은 끝날 때까지 그 줄을 가질 수 있다(기존 사이트 거두기와 같은 한계 — 그 작업에서 사람이 승인한 것).

## Risks / Trade-offs

- 사람이 카드의 체크 칸을 끈 채 입력창으로 「그래」라고 하면, 서버는 그 칸을 모르므로 기억한다. 줄과 「거두기」가 바로 그 자리에 보이므로 한 번에 되돌릴 수 있다.
- 판정이 동의를 잘못 읽으면 다음 작업까지 묻지 않는다. 사용자가 고른 대가다. 0.85 기준, 내 항목 지우기만, 줄 · 거두기로 줄인다.
- CH-01 · PL-03 고침은 실제 모델로 다시 재야 한다(오케스트레이터).

## 결과

- 시험: 단위 CAM-U-01~05, 통합 CAM-I-01 · 02, 화면 F-CAM-01 · 02(PC 낮 · 밤 · 휴대폰). 결과는 record.md 「시험」.
