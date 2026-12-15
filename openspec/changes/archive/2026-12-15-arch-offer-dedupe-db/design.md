# ADR: 「프로젝트로 시작」 카드 중복 방지를 서버 메모리에서 DB 로 — 부분 고유 색인 셋 + insert … on conflict do nothing

- 상태: 채택 · 2026-12-13
- 결정 기록: 없음 — 아키텍처 점검 V-43(규칙 C4 「정확성에 필요한 상태는 공유 저장소에」)을 PO 가 채택(조사 R-1213-06), 작업 보드의 위임 판단 「동작은 그대로(한 서버일 때와 같은 결과) — 자리만 공유 저장소로」 · 「moveOffering · mailOffering 도 같은 방식으로」. 요청자가 PO 라 proposal 승인 없이 곧바로 구현했다(길 A). 스펙 델타와 이 문서는 구현 뒤 실제 코드에 맞춰 썼다.
- 스펙: `openspec/specs/chat-to-project` 「파일 묶음 · 메일 · 대화마다 열린 카드는 서버가 여러 대여도 하나다」(ADDED) · 「고른 파일로 시작하는 카드는 파일을 사본으로 담는다」(MODIFIED), `openspec/specs/file-multi-select` 「고른 파일로 새 프로젝트를 시작한다」(MODIFIED — 「한 서버 안에서는」 문장)
- 설계 노트: 이 문서 · 운영 SQL `server/sql/087_offer_once.sql`(확인 질의 `server/sql/verify/087_offer_once.sql`, deploy.json)
- PR: uengine-oss/process-gpt-lite#286 (가지 `feat/arch-offer-dedupe-db`)
- 작업 보드: lite/arch-offer-dedupe-db

## Context

고른 파일 · 받은 메일 · 대화 하나(「새 프로젝트로」)로 「프로젝트로 시작」 확인 카드(`pro_messages` kind `project_offer`)를 만들 때, 같은 것으로는 열린 카드(offered · making)가 하나만 있어야 한다. 두 번 누르거나 두 화면에서 눌러도 같은 카드가 돌아와야 한다(스펙 `chat-to-project` · `mail-card-actions` · `thread-to-project`).

바꾸기 전 `server/lib/chatProject.js` `offer()` 는 이 일을 두 겹으로 했다.
1. DB 조회 — `openOfferForFiles` · `openOfferForMail` · `openMoveOffer` 가 열린 카드를 찾으면 그것을 돌려준다.
2. 「지금 쓰는 중」 — 모듈 수준 `Map` 셋(`filesOffering` · `mailOffering` · `moveOffering`)에 쓰는 중인 약속(Promise)을 넣어, 조회와 카드 쓰기 사이(모델이 카드 글을 쓰는 몇 초)에 들어온 두 번째 요청이 같은 약속을 기다리게 했다.

2번은 서버 프로세스마다 따로다. 서버가 두 대면 두 요청이 각자 「열린 카드 없음」을 보고 각자 카드를 쓴다. 새 시험 OD-I-02~04(두 프로세스)를 바꾸기 전 코드로 돌리면 세 경우 모두 카드가 두 장 생겼다(`evidence/before-two-servers.txt`). 운영은 k3s 위 여러 대가 될 수 있고, 설계 원칙(`openspec/config.yaml` 「상태는 공유 저장소」)은 정확성에 필요한 상태를 한 프로세스 메모리에 두지 않는 것이다.

답으로 시작한 카드(「프로젝트로 시작」 on an answer · 말로)는 이미 DB 에 있다. 답의 행에 표지(`content.offering` — `claimOffer` · `AS.waitFor`)를 한 문장으로 걸어 다른 요청이 기다린다(PR #118 리뷰 2). 이번 셋에는 표지를 걸 행이 없다(파일 묶음 · 대화는 행이 아니고, 메일 카드 행 `pro_actions` 는 메일 분류가 쓰는 행이다).

## Goals / Non-Goals

**Goals:**
- 서버 메모리 Map 셋을 없애고, 같은 방 · 같은 묶음 열쇠의 열린 카드가 하나라는 것을 데이터베이스가 지킨다(서버가 몇 대든).
- 서버 한 대일 때의 결과는 지금과 같다: 다시 누르면 같은 카드, 동시에 눌러도 카드 하나이고 두 응답이 같은 카드, 만들거나 닫은 뒤 다시 누르면 새 카드.
- 운영 SQL 은 여러 번 돌려도 되고, 이미 겹친 행이 있어도 실패하지 않는다.

**Non-Goals:**
- 카드의 화면 · 문구(proposal 범위 밖).
- 답으로 시작한 카드의 점유(이미 DB 표지).
- 카드 수 한도(`offered` — 1분에 몇 장, 역시 서버 메모리)와 파일 사본 넣기 자리(`lib/fileSend.js` `going`). 같은 규칙 C4 의 다른 자리라 이 change 에서는 고치지 않고 「Risks」에 적는다.

## Decisions

### 1. 점유는 부분 고유 색인 + insert … on conflict do nothing 한 문장

카드 쓰기를 `insert … on conflict do nothing returning *` 로 한다(`lib/store.js` `addMessage(…, { once })`). 같은 방 · 같은 열쇠의 열린 카드가 이미 있으면 데이터베이스가 넣지 않고, 쓴 쪽은 그 카드를 읽어 돌려준다. 동시에 두 문장이 와도 고유 색인이 하나만 받는다. 모델이 글을 쓰는 동안 데이터베이스 연결을 잡고 있지 않는다.

**선택하지 않은 안:**
- advisory lock 을 모델 호출 동안 잡기 — 두 번째 요청이 기다렸다가 첫 카드를 받으므로 모델을 한 번만 부르지만, 카드마다 연결 하나를 몇 초~20초 잡는다. 「트랜잭션이 advisory lock 을 잡은 채 같은 풀로 일을 하면 열 명에서 서버가 멈췄다」(PR #118 리뷰 2, `lib/answerShare.js` 주석)는 전례가 있다. 쓰기 직전에만 잠깐 잡는 advisory lock 은 색인과 효과가 같고, 다시 조회하는 문장이 하나 더 든다.
- 답 카드처럼 다른 행에 표지 걸기 — 파일 묶음 · 대화에는 표지를 걸 행이 없다.
- 「쓰는 중」 자리표 카드를 먼저 넣기 — 대화 목록 · 화면에 보인다(화면은 범위 밖).
- 따로 점유 테이블 — 브리프가 정한 두 방법(색인 · advisory lock) 밖이고, 카드와 점유가 따로 놀 수 있다.

### 2. 색인 셋 — 열쇠와 조건은 열린 카드를 찾는 질의와 같다

| 색인 | 열쇠 | 조건(모두 `kind = 'project_offer'` · `state in ('offered','making')`) | 찾는 질의 |
|---|---|---|---|
| `pro_messages_offer_files_open` | `(thread_id, content->'source'->>'filesKey')` | `via = 'files'` | `openOfferForFiles` |
| `pro_messages_offer_mail_open` | `(thread_id, content->'source'->'mail'->>'actionId')` | `via = 'mail'` | `openOfferForMail` |
| `pro_messages_offer_move_open` | `(thread_id, content->'move'->>'conversationId')` | `content ? 'move'` | `openMoveOffer` |

- 셋으로 나눈 까닭: 찾는 질의 셋과 하나씩 맞물려 읽기 쉽고, 확인 질의 · 시험(OD-U-01)이 둘이 어긋나지 않았는지 본다. 하나의 식(`coalesce('files:'||…, 'mail:'||…)`)으로 묶으면 조건이 길어지고 찾는 질의와 모양이 달라진다.
- `via` 조건이 필요한 까닭: 답으로 시작한 카드(`via` 'button' · 'words')도 대화에서 찾은 메일을 `source.mail` 로 담는다. 그것까지 메일 열쇠로 묶으면 같은 메일이 출처인 답 카드와 메일 카드가 서로 막는다(개발 DB 에 실제로 그런 행이 있다).
- 닫힌 카드(made · declined)와 다른 방은 색인 밖이다. 만든 뒤 다시 누르면 새 카드가 생기는 지금 동작 그대로다. 열쇠가 null 인 카드는 고유 색인에서 서로 겹치지 않는다(null 은 같지 않음).
- `on conflict` 에 대상을 적지 않는다(`do nothing` 만). 이 문장을 쓰는 곳은 이 세 갈래뿐이고, 기본 키는 `gen_random_uuid()` 라 겹치지 않는다. 대상을 적으려면 색인마다 조건을 문장에 다시 써야 한다.

### 3. 진 쪽이 받는 카드 — 그 카드가 실제로 들어간 방에서 찾는다

`addMessage` 는 곁들인(aside) 줄을, 그 대화가 프로젝트로 옮겨졌으면 그 프로젝트 방으로 보낸다(`conversationMove.redirectOf`). 그래서 진 쪽은 `once(넣으려던 방)` 으로 찾는다. `once` 가 아무것도 못 찾으면(그 사이 닫혔다) 다시 넣어 본다. 세 번까지 하고, 그래도 안 되면 409 `busy`(「카드를 준비하고 있어요. 잠시 후 다시 해 주세요.」 — 답 카드의 세 번 실패와 같은 말). 실제로는 생기지 않는다. 진 쪽 서버는 `[chat-project] offer … kept=<id>: an open card of the same got in first` 를 남긴다.

### 4. 이미 겹친 열린 카드 — 하나만 남기고 닫은 뒤 색인을 만든다

예전 코드가 서버 두 대에서 같은 열쇠의 열린 카드를 두 장 만들었을 수 있다. 그대로 색인을 만들면 `create unique index` 가 실패한다. 087 은 색인 앞에 갈래마다 `update` 를 하나씩 둔다.
- 같은 방 · 같은 열쇠의 열린 카드 가운데 하나만 남긴다. 「만들기」가 돌고 있는 것(making)을 먼저 남기고, 없으면 가장 새것(서버가 열린 카드로 돌려주던 것 — `order by created_at desc`)을 남긴다.
- 나머지는 지우지 않고 닫는다: `state 'declined'` · `making_id null` · `closed 'duplicate'`. 대화의 기록은 그대로이고, 화면은 「닫은 카드」로 보인다(`ProjectOfferCard.vue` 는 `closed` 가 'moved' 일 때만 따로 그린다).
- 겹친 것이 없으면 아무것도 바꾸지 않는다. 여러 번 돌려도 같다(OD-I-05 가 같은 파일을 임시 테이블에서 두 번 돌려 본다).
- 정리와 색인 사이에 예전 서버가 새로 겹친 카드를 쓰면 색인이 실패할 수 있다(창은 아주 짧다). 그때는 같은 파일을 한 번 더 돌린다.

### 5. 동작은 그대로 — 달라진 것은 동시 두 요청의 모델 호출뿐

| 경우 | 바꾸기 전(서버 한 대) | 바꾼 뒤 |
|---|---|---|
| 열린 카드가 있을 때 다시 누름 | 그 카드(모델 안 부름) | 같음 |
| 동시에 두 번(한 서버) | 카드 하나, 두 응답 같은 카드, 모델 한 번 | 카드 하나, 두 응답 같은 카드, **모델 두 번**(진 쪽 글은 버림) |
| 동시에 두 번(서버 두 대) | **카드 두 장** | 카드 하나, 두 응답 같은 카드, 모델 두 번 |
| 만들거나 닫은 뒤 다시 누름 | 새 카드 | 같음 |

- 진 쪽도 모델을 부르므로 카드 수 한도(`PRO_PROJECT_OFFERS_PER_MIN`, 기본 1분 8장)를 한 장 더 쓴다. 한도 끝에서 동시에 두 번 누르면 두 번째가 429 일 수 있다(예전에는 첫 요청을 기다렸다). 두 화면에서 같은 순간에 누르는 드문 경우라 받아들인다.
- 첫 요청이 실패하면(모델 오류는 카드가 그대로 생기고, 한도 · 대화 없음은 그 요청만) 두 번째 요청은 제 결과를 받는다. 예전에는 같은 약속을 기다려 같은 실패를 받았다.

### 재사용한 모듈
- 열린 카드 찾기 `openOfferForFiles` · `openOfferForMail` · `openMoveOffer` 를 그대로 쓰고, 색인을 그 모양에 맞췄다.
- `lib/store.js` `addMessage`(곁들인 줄 옮기기 · 보낸 사람 · 알림)에 `once` 하나만 더했다. `lib/answerShare.js` `addInto` 는 옵션을 넘긴다.
- 부분 고유 색인으로 「살아 있는 것은 하나」를 지키는 방법은 `085_share_links.sql`(`pro_share_links_live`)과 같다.

## 그림

구조 — 바뀐 모듈과 테이블(「고침」 · 「새로 만듦」).

```mermaid
classDiagram
  class chatProject {
    <<module>>
    offer(user, files|mail|move) 고침
    openOfferForFiles(threadId, key)
    openOfferForMail(threadId, actionId)
    openMoveOffer(threadId, conv)
    draftCard(claim, openOf) 고침
  }
  class store {
    <<module>>
    addMessage(userId, threadId, role, kind, content, once) 고침
  }
  class answerShare {
    <<module>>
    addInto(userId, threadId, role, kind, content, opts) 고침
  }
  class pro_messages {
    <<table>>
    id uuid
    thread_id uuid
    kind text
    content jsonb
  }
  class offer_files_open {
    <<index 새로 만듦>>
    unique (thread_id, source.filesKey)
    where via=files and state in offered,making
  }
  class offer_mail_open {
    <<index 새로 만듦>>
    unique (thread_id, source.mail.actionId)
    where via=mail and state in offered,making
  }
  class offer_move_open {
    <<index 새로 만듦>>
    unique (thread_id, move.conversationId)
    where content ? move and state in offered,making
  }
  chatProject --> answerShare : addInto(once)
  answerShare --> store : addMessage(once)
  store --> pro_messages : insert … on conflict do nothing
  chatProject --> pro_messages : 열린 카드 찾기
  pro_messages *-- offer_files_open
  pro_messages *-- offer_mail_open
  pro_messages *-- offer_move_open
```

흐름 — 서버 두 대가 같은 묶음으로 동시에(주 흐름과 다른 길).

```mermaid
sequenceDiagram
  participant A as 서버 A
  participant B as 서버 B
  participant M as 모델
  participant D as DB pro_messages
  A->>D: 열린 카드? (openOfferForFiles)
  B->>D: 열린 카드?
  alt 열린 카드가 있음
    D-->>A: 카드 X
    Note over A: 모델을 부르지 않고 카드 X
  else 없음
    D-->>A: 없음
    D-->>B: 없음
    A->>M: 카드 글
    B->>M: 카드 글
    M-->>A: 글
    M-->>B: 글
    A->>D: insert … on conflict do nothing
    D-->>A: 카드 X (들어감 · 알림)
    B->>D: insert … on conflict do nothing
    D-->>B: 아무것도 (색인이 막음)
    B->>D: 열린 카드? (once — 넣으려던 방)
    alt 찾음
      D-->>B: 카드 X
      Note over B: 로그 kept=X · 두 응답 모두 카드 X
    else 그사이 닫힘(실제로는 생기지 않음)
      B->>D: 다시 넣기(세 번까지)
      Note over B: 그래도 못 받으면 409 busy
    end
  end
```

배포 변화 없음 — 서비스 · 파드 · 외부 의존 · 환경 설정은 그대로이고, 운영 Supabase 에 색인 셋(운영 SQL 087)만 더한다.

## 여러 사용자 · 여러 대일 때

- 상태를 두는 곳: 데이터베이스 한 곳(`pro_messages` 의 부분 고유 색인)뿐이다. 서버를 늘리거나 줄여도 바뀌는 것이 없다.
- 파드 장애: 서버가 카드를 쓰는 도중에 죽어도 남는 표지가 없다(넣지 못한 카드는 없는 카드). 예전 Map 처럼 그 서버와 함께 사라져 다른 서버가 모르는 상태가 없다. 만드는 중(making)에 멈춘 카드는 지금처럼 2분 뒤 이어받는다(바뀌지 않음).
- 소유 · 임대: 필요 없다 — 한 문장 점유라 붙잡는 것이 없다. 모델이 글을 쓰는 동안 데이터베이스 연결을 잡지 않는다.
- 상한: 카드 수 한도(1분에 몇 장)는 그대로 서버마다 센다(아래 Risks). 색인 확인은 `project_offer` 의 열린 카드에만 걸려 다른 메시지 쓰기에는 비용이 없다.
- 회사(테넌트): 방 id 가 회사마다 다르므로 열쇠에 회사를 넣지 않는다.

## Risks / Trade-offs

- [진 쪽의 모델 호출 — 동시 두 요청이면 모델을 두 번 부르고, 카드 수 한도를 한 장 더 쓴다(한도 끝이면 두 번째가 429 일 수 있음)] → 두 화면이 같은 순간에 누르는 드문 경우라 받아들인다. 대신 연결을 잡지 않는다(결정 1 · 5).
- [배포 순서 — 운영 SQL 을 먼저 돌리고(Accept 때 수집기, 병합 전) 새 코드가 나간다. 그 사이 예전 코드는 평범한 insert 라 동시 두 번째 카드가 색인에 막혀 500(23505)이 날 수 있다(예전에는 카드 두 장)] → 배포가 끝나면 사라진다. 사이가 짧다.
- [색인 만드는 동안 — `concurrently` 없이 만든다(SQL 편집기가 한 묶음으로 돌림). 만드는 동안 `pro_messages` 쓰기가 잠깐 기다린다] → 조건이 좁아 색인은 작다. 표 전체를 한 번 읽는 시간만큼이다.
- [정리와 색인 사이 — 정리를 마친 뒤 색인을 만들기 전에 예전 서버가 새로 겹친 카드를 쓰면 색인이 실패한다] → 같은 파일을 한 번 더 돌린다(여러 번 돌려도 된다).
- [만드는 중인 카드가 둘 — 087 정리에서 같은 열쇠의 making 카드가 둘이면 하나(더 오래된 것)를 닫는다. 그 카드의 「만들기」는 다음 단계에서 자기 표지를 잃어 409 `taken` 으로 끝나고, 이미 만든 프로젝트는 지금의 이어받기 규칙처럼 버린다] → 예전 코드에서 두 서버가 같은 묶음의 카드 둘을 만들고 둘 다 동시에 「만들기」를 누른 경우에만 생긴다.
- [대화 옮기기 · 방 휴지통 — 대화를 다른 방으로 옮기는 문장은 카드도 함께 옮긴다. 옮겨 가는 방에 같은 열쇠의 열린 카드가 이미 있으면 그 문장이 색인에 걸린다] → 파일 묶음 열쇠는 그 방에서 고른 메시지의 id 이고, 메일 카드와 「새 프로젝트로」 카드는 채팅에만 생기며 「새 프로젝트로」 카드는 옮길 때 닫힌다. 그래서 실제로는 생기지 않는다고 보았다(시험하지 않음). 생기면 그 옮기기가 실패로 끝나고(아무것도 옮겨지지 않음) 로그에 23505 가 남는다.
- [같은 규칙의 다른 자리 — 카드 수 한도 `offered` Map(1분 몇 장)과 파일 사본 자리 `going` Set 은 여전히 서버 메모리다. 서버가 늘면 한도가 대수만큼 느슨해진다] → 정확성(겹친 카드)이 아니라 비용 한도라 이번 범위에서 뺐다. 아키텍처 점검 장부에 따로 올리도록 보고한다.

## Migration Plan

1. 개발 DB 에 087 적용 → 확인 질의 통과(적용 전에는 `raise exception`) → 다시 돌려도 바뀌는 것 없음(확인함).
2. Accept 때 수집기가 deploy.json 의 운영 SQL 087 을 돌리고 확인 질의를 본다(병합 전).
3. 병합 · 배포. 되돌릴 때는 코드만 되돌려도 된다(색인은 예전 코드에서도 맞는 상태를 지킨다 — 위 「배포 순서」의 500 만 생김). 색인을 없애려면 `drop index if exists pro_messages_offer_files_open, pro_messages_offer_mail_open, pro_messages_offer_move_open`.

## 결과

- 달라진 것: 서버 두 대가 같은 묶음 · 메일 · 대화로 동시에 「프로젝트로 시작」을 받아도 카드는 하나이고 두 응답이 같은 카드다(바꾸기 전에는 두 장 — `evidence/before-two-servers.txt`). 서버 한 대일 때 사람이 보는 결과는 같다.
- 시험 `server/test/offerOnce.integration.test.js`
  - OD-U-01 색인의 열쇠 · 조건과 찾는 질의가 같다 · `chatProject.js` 에 `…Offering` 이 없다.
  - OD-I-01 색인 셋(확인 질의) · 같은 방 같은 열쇠 두 번째 열린 카드는 23505 · 닫힌 카드 · 다른 방 · 다른 종류(답 카드)는 들어감 · `addMessage once` 는 먼저 들어간 카드를 돌려주고 아무것도 쓰지 않음 · `once` 가 못 찾으면 세 번 뒤 null.
  - OD-I-02~04 **서버 두 대(두 프로세스 — `test/fixtures/offerServer.mjs`, 실제 라우트)**, 가짜 모델이 두 서버의 글 요청을 둘 다 올 때까지 붙잡아 둘 다 「열린 카드 없음」을 지난 상태에서 같은 파일 묶음 · 같은 메일 · 같은 대화로 동시에 → 카드 하나, 두 응답 같은 카드, 한 대는 `kept=` 를 남김, 다시 누르면 같은 카드(모델 안 부름).
  - OD-I-05 087 을 임시 테이블(같은 이름 — 세션의 pg_temp 가 먼저)에 두 번: 겹친 열린 카드 정리(만드는 중 → 가장 새것), 다른 방 · 닫힌 카드 · 답 카드는 그대로, 색인 셋, 두 번째는 바뀌는 것 없음.
- 회귀: `answerShareProject.integration` · `conversationMove.integration` · `conversations` · `fileSend` · `mailProject.integration` · `projectMilestones.integration` · `weekdayFromDate` 외(`evidence/regression.txt`). PMS-I-01 하나는 origin/main 에서도 같게 실패한다(이 변경과 무관).
- 시험하지 않은 것: 409 `busy`(먼저 들어간 카드가 세 번 다 그사이 닫힘 — 저장 단계의 null 까지만 OD-I-01), 대화 옮기기가 색인에 걸리는 경우(위 Risks), 운영 DB 에서의 색인 만들기 시간.
- 지켜볼 것: 운영 로그의 `[chat-project] offer … kept=`(동시 요청이 실제로 얼마나 있나), 23505 가 대화 옮기기 · 방 휴지통에서 나오는지.
