# ADR: 브라우저 작업 카드의 소유 서버와 임대를 데이터베이스에 저장하고, 소유 서버가 사라지면 「끊김 — 다시 하기」로 정확히 표시한 뒤 사람이 누르면 카드에서 이어 간다

- 상태: 채택 · 2026-12-03
- 결정 기록: 작업 보드 M-1202-08 위임 판단
- 스펙: `openspec/specs/browser-handoff` 「서버가 다시 시작돼도 기다리던 작업 카드는 정직하게 「끊김」으로 보이고 「다시 하기」로 이어진다」
- 설계 노트: `docs/browser-handoff/design.md` (2026-12-03 「배포 재시작에 끊긴 작업」 절)
- PR: uengine-oss/process-gpt-lite#202 (독립 검토 12-03 반영: 아래 「독립 검토 반영」)

## Context
PR #195(같은 서비스의 범위는 브라우저 스킬의 호스트로)를 마치며 후속 수정 과제로 남긴 문제다. 당시 확인한 운영 작업 기록에서 브라우저 작업 9건 가운데 6건이 실패로 끝났고, 카드에서 사람의 응답을 기다리던 작업이 배포 재시작으로 끊긴 것이 원인으로 기록됐다. 운영 Lite는 서버 파드 하나를 `Recreate`로 다시 띄운다. main에 푸시할 때마다 1~4분 동안 502가 발생한다.

코드에서 확인한 원인은 다음과 같다.

1. 작업은 해당 작업을 실행하는 서버의 메모리에만 있다. 사람별 세션, 카드 응답 대기(Promise), 모델과의 대화, 지금까지 수행한 일이 모두 메모리에 있다. 프로세스가 종료되면 모두 사라진다.
2. 새 서버는 시작할 때 열린 작업 카드(진행 중 · 입력 필요 · 대기)를 모두 `failed`로 바꿨다. 이때 카드 내용을 병합하기만 해서 응답을 기다리던 당시의 `need` · `reason`이 남았다. 그래서 알약은 「승인 필요 · …」, 이유는 「카드에서 승인하면 이어서 해요」를 그대로 표시했고, 재시작 사실은 표시되지 않았다.
3. 물음 카드(고르기 · 승인 · 업로드 확인)는 `pending` 상태로 남아 있었다(보관함 카드만 만료). 「승인」을 누르면 서버가 카드를 `answered`로 바꾸고(✓ 승인) 기다리는 작업을 찾았지만, 해당 작업이 없어 아무 일도 일어나지 않았다.
4. 수행한 일(`did` · `notes`)은 작업이 끝날 때만 카드에 기록됐다. 그래서 카드의 「다시 시도」(채팅으로 「다시 시도해 줘: …」)가 이어 갈 작업을 찾을 때, 수행 내역이 있는 카드만 찾는 조건 때문에 그 카드를 찾지 못했다. 찾더라도 에이전트는 수행 내역을 전달받지 못했다.
5. 시작 시 일괄 변경은 서버가 한 대라는 가정에 기반했다. 서버가 둘이면 시작하는 서버가 다른 서버에서 실행 중인 작업까지 실패로 바꾼다.

## Goals / Non-Goals
**Goals:**
- 기다리던 작업이 끊기면 카드에 그 사실을 정확히 표시한다(「끊김」, 기다리던 물음, 「다시 하기」). 응답할 수 없는 물음 카드는 닫는다.
- 「다시 하기」 한 번으로 같은 카드에서 멈춘 지점부터 이어 간다. 에이전트는 수행한 일과 끊기기 전의 물음을 전달받는다.
- 상태는 공유 저장소(데이터베이스)에 둔다. 서버가 여러 대여도 다른 서버의 작업을 끊지 않는다.

**Non-Goals:**
- 브라우저 자체(페이지 · 로그인 · 모델과의 대화)를 프로세스 밖에 두고 재시작 후 그대로 이어 가는 것. 이는 작업 파드로 옮기는 다음 단계다(아래).
- 사이트 이름이 없는 말(「이 영상 올려줘」)을 사이트를 가리키는 말로 판단할지 정하는 것. 사용자 결정을 기다리고 있어 수정하지 않았다.
- 메모리에만 있는 카드(Process GPT 본판 채팅에서 시작한 작업, `noChat`). 재시작하면 지금처럼 사라진다.

## Decisions
### 1. 카드의 소유 서버와 임대 — 상태는 데이터베이스에
열린 작업 카드에 `held {by, at}`를 둔다. `by`는 서버 프로세스의 이름(호스트 · pid · 임의 값)이고, `at`은 그 서버가 마지막으로 소유 상태를 알린 시각이다. 이 시각은 데이터베이스 시계를 기준으로 기록한다. 서버는 30초마다(`PRO_BROWSER_BEAT_MS`) 자신이 소유한 카드의 `held`를 갱신하고, 지난 알림 이후 바뀐 수행 내역(`did` · `notes` · 진행 수)만 함께 기록한다. 소유한 카드 전체를 하나의 문장으로 갱신하며, 몇 초 안에 응답이 없으면 중단하는 연결(`qQuick`)을 사용한다. 이때 화면 이벤트는 보내지 않는다. 새 카드는 올리는 즉시, 이어 가는 카드는 다시 가져올 때 데이터베이스 시계를 기준으로 `held`를 기록한다. 작업이 사람의 응답을 기다리기 시작할 때도 수행한 일과 페이지 주소를 카드에 기록한다. 카드 내용(`content`)에 저장하므로 새 SQL은 필요 없다.

**선택하지 않은 안:** 별도의 임대 테이블을 두는 것 — 현재 사용하는 곳은 작업 카드 하나뿐이고, 카드 상태와 임대가 한 행에 있어야 「열린 카드 · 끊긴 서버」를 한 번에 조회할 수 있다. 운영 SQL을 적용하는 단계도 하나 늘어난다.

### 2. 끊긴 작업을 찾는 세 가지 방법
- 종료 신호(SIGTERM · SIGINT, 배포)를 받은 서버는 자신이 소유한 작업부터 멈추고, 그다음 수행 내역을 읽어 카드를 즉시 끊긴 상태로 바꾼 뒤 종료한다. 기존의 3초 대기 시간 안에 처리하며, 작업 기록은 알림 정리와 함께 쓴다.
- 신호 없이 종료된 서버(OOM · SIGKILL)는 다음 서버가 시작할 때 찾는다. 임대 시간(90초, `PRO_BROWSER_LEASE_MS`)이 지났거나 소유 서버가 기록돼 있지 않은 열린 카드를 끊는다.
- 시작할 때 다른 서버가 아직 소유하고 있던 카드는 해당 카드만 알림 간격마다 다시 확인한다(기본 키로 찾는다). 해당 서버의 알림이 멈추면 임대가 만료된 뒤 끊는다. 시작 시 정리 작업이 실패하면(데이터베이스 복구 중) 한 번 성공할 때까지 간격을 늘려 가며 재시도한다.
- 카드 끊기는 정리 작업이 확인한 상태가 그대로 유지될 때만 수행한다. 소유 서버가 같고, 데이터베이스 시계를 기준으로 여전히 임대 시간을 넘겨 알림이 없는 경우에만 같은 `UPDATE` 안에서 끊는다. 그사이 소유 서버가 다시 알렸거나 다른 서버가 카드를 가져갔다면 끊지 않는다.
- 소유 서버는 알림을 보내거나 카드에 내용을 쓸 때 카드가 더 이상 열려 있지 않거나 자신의 소유가 아니면(`held.by`가 다름) 해당 작업과 브라우저를 즉시 멈추고, 그 카드에 아무것도 더 쓰지 않는다(채팅 · 방 상태 포함). 이 서버가 소유한 카드에 대한 쓰기는 모두 `held.by = 이 서버`일 때만 반영된다.

**선택하지 않은 안:** 모든 열린 카드를 30초마다 훑는 정기 정리 — `pro_messages`에 `kind`나 상태 색인이 없어 매번 표 전체를 읽는다. 새 색인 SQL이 필요하다. 쿠버네티스는 종료된 파드 대신 항상 새 파드를 띄우므로, 시작 시 정리와 재확인으로 충분하다.

### 3. 끊긴 카드는 정확히 표시하고, 사람이 누르면 이어 간다
끊긴 카드는 `failed` · `need: restart`가 된다. 이유는 「서버가 다시 시작되면서 이 작업이 끊겼어요. 「다시 하기」를 누르면 멈춘 자리부터 이어서 해요.」로 바꾸고, 응답을 기다리던 당시의 오래된 줄은 지운다. `interrupted {by, was, need, question}`에는 무엇을 하다가 끊겼는지 남긴다. 해당 작업에 남아 있는 물음 카드는 닫고(`expired` · `cutOff`), 방의 「입력 필요」 상태와 알림은 종료하며, 작업 기록에 `interrupted` 줄을 남긴다. 응답을 기다리지 않는 물음 카드에 답이 오면 409로 거절한다. 「다시 하기」(`POST /api/browser/again`)는 카드의 요청을 한 번만 받아(`resumedAt`) 같은 카드에서 작업을 이어 간다. 요청을 받는 순간 확인과 동일한 문장에서 카드를 가져온다(`queued`, `held`는 요청을 받은 서버, 데이터베이스 시계 기준). 따라서 그 서버가 작업을 시작하기 전에 사라져도 다음 정리 작업이 카드를 다시 끊는다. 살아 있는 서버에서 이어 가기를 시작하지 못하면 카드를 즉시 되돌린다(`interrupted.by: again`). 에이전트는 수행한 일 · 메모 · 마지막 페이지와 「끊기기 전에 이 물음을 기다렸고, 답은 오지 않았다 — 짐작하지 말고 필요하면 다시 물어라」를 전달받는다. 또한 수행 내역에 끊기기 직전의 마지막 동작이 빠졌을 수 있으므로, 무언가를 보내거나 올리거나 사거나 만드는 동작을 다시 하기 전에 페이지에서 먼저 확인하라는 안내를 사람의 언어로 전달받는다.

**선택하지 않은 안:** 재시작한 서버가 자동으로 이어 가기 — 기다리던 작업은 사람의 응답을 기다리던 작업이다. 자동으로 이어 가도 결국 같은 물음을 다시 묻는다. 그사이 사람의 계정으로 같은 동작(새 노트북 만들기 같은 되돌릴 수 없는 일)을 다시 할 수 있다. 배포 때마다 그만둔 작업까지 브라우저와 모델을 다시 사용한다. 이어 갈 서버 하나를 정하는 소유권 문제도 생긴다. 사람이 「다시 하기」를 누르면 이 문제가 모두 사라진다. 한 번만 누르면 된다.

**선택하지 않은 안:** 기다리던 물음 카드를 재시작한 서버가 그대로 받아 이어 가기 — 물음의 맥락(어느 동작을 승인하려던 것인지, 업로드할 파일, 판정 결과)은 메모리에만 있었다. 같은 카드에서 「승인」을 받아도 무엇을 승인한 것인지 복원할 수 없다.

## 그림

### 구조

```mermaid
classDiagram
  direction TB
  class index["server/index.js"] {
    <<module>>
    SIGTERM · SIGINT 에 3초
    repeatEvery(beatMs, beat)
    시작할 때 startSweep()
    POST /api/browser/again
  }
  class browser["lib/browser.js"] {
    <<module>>
    sessions 사람별 브라우저 · 카드 대기
    holding · lost
    +beat() n
    +interruptHeld(flush) ids
    +heldTasks() Map
    updateHeld(userId, id, content) m
    lose(id, why)
  }
  class browserLease["lib/browserLease.js"] {
    <<module>>
    SERVER_ID 호스트:pid:임의 값
    LIMITS() 박동 30초, 임대 90초
    OPEN running, needs_input, queued
    +hold(id) bool
    +verdict(content) over, mine, held, gone
    +interruptPatch(content, by) patch
    +interruptRows(rows, mine, run) ids
    +sweep(ids, tenant) interrupted, watching
    +startSweep(tenant) first, stop
    +again(userId, taskId, resume) status
  }
  class agent["lib/agent.js"] {
    <<module>>
    +resumeTask(user, threadId, id, claim)
  }
  class taskCard["pro_messages kind=task"] {
    <<table>>
    content.state
    content.held by, at, run
    content.did · notes · progress
    content.need restart
    content.interrupted by, was, question
    content.resumedAt
  }
  class askCard["pro_messages kind=choice, vault"] {
    <<table>>
    content.taskId
    content.state pending 에서 expired
    content.cutOff
  }
  class threads["pro_threads"] {
    <<table>>
    status needs_input, working
  }
  index --> browser : 박동 · 멈출 때 interruptHeld
  index --> browserLease : startSweep · again
  browser --> browserLease : interruptRows(by stop)
  browser --> taskCard : held.by = 이 서버일 때만
  browserLease --> taskCard : 같은 UPDATE 확인 뒤 끊기
  browserLease --> askCard : 닫는다
  browserLease --> threads : 방 상태
  browserLease ..> agent : again 의 resume
```

### 흐름 — 끊기

```mermaid
sequenceDiagram
  autonumber
  participant A as 옛 서버 프로세스
  participant DB as Supabase pro_messages
  participant B as 새 서버 프로세스
  participant P as 사람 (작업 카드)
  loop 30초마다(PRO_BROWSER_BEAT_MS)
    A->>DB: beat — held.at = now(), 바뀐 did · notes · progress만
    opt 남의 카드 · 닫힌 카드
      Note over A: lose — 작업과 브라우저를 멈추고<br/>그 카드에 더 쓰지 않는다
    end
  end
  alt 종료 신호(SIGTERM · SIGINT, 배포)
    Note over A: 자기 작업부터 멈춘다(lose stop)
    A->>DB: 수행 내역을 담아 interruptRows(by stop) — 3초 안
  else 신호 없이 끝남(OOM · SIGKILL)
    Note over A: 아무것도 쓰지 못한다
  end
  B->>DB: 시작할 때 sweep — 열린 카드 + 데이터베이스 시계
  alt gone — 임대(90초)가 지났거나 소유자가 없음
    B->>DB: interruptRows — 같은 UPDATE 에서 소유자 · 임대를 다시 확인
    Note over DB: failed · need restart<br/>물음 카드 expired · cutOff<br/>방 상태 · 작업 기록
    B-->>P: 「끊김 · 제목」, 기다리던 물음, 「다시 하기」
  else held — 다른 서버가 임대 안에 있음
    loop 그 카드가 끝나거나 끊길 때까지 30초마다
      B->>DB: sweep(ids) — 주 키로 그 카드만
    end
  else sweep 실패(데이터베이스 복구 중)
    Note over B: 5초 · 15초 · 60초 · 300초 뒤 다시(retrying)
  end
  opt 닫힌 물음 카드에 늦게 온 답
    P->>B: 고르기 · 승인
    B-->>P: 409 「더 이상 기다리지 않아요」
  end
```

### 흐름 — 다시 하기

```mermaid
sequenceDiagram
  autonumber
  participant P as 사람
  participant S as 요청을 받은 서버
  participant DB as Supabase pro_messages
  participant AG as agent.resumeTask
  participant BR as browser (이 서버의 브라우저)
  P->>S: POST /api/browser/again (taskId)
  S->>DB: again — failed · need restart · resumedAt 없음이면<br/>queued · resumedAt · held(by S, at now(), run 표)
  alt 바뀐 행이 없음(이미 눌렀음 · 다른 기기)
    S-->>P: 409
  else 가져감
    S->>AG: resumeTask(claim)
    AG->>BR: 같은 카드에서 — 수행한 일 · 메모 · 마지막 페이지<br/>+ 끊기기 전의 물음 + 보내기 · 올리기 전에 페이지에서 확인
    alt 이어 가서 끝남
      BR->>DB: 결과(held.by = S 일 때만)
    else 시작하지 못함
      S->>DB: release — held.run 이 그 표일 때만 interruptRows(by again)
      S-->>P: 「이어서 하려던 작업을 시작하지 못했어요 — 다시 하기」
    else S 가 사라짐
      Note over DB: 임대가 지나면 다음 sweep 이 다시 끊는다
    end
  end
```

### 배포

실행 위치는 그대로(Lite 서버 파드 안의 Chromium)지만 상태를 저장하는 곳이 바뀌었다. 작업의 소유 정보와 수행 내역이 데이터베이스의 카드에 남고, 설정 셋이 추가됐다. 운영은 Lite 서버 파드 하나를 `Recreate`로 다시 띄운다.

```mermaid
flowchart TB
  subgraph user["사람의 브라우저"]
    ui["Lite 화면<br/>작업 카드 · 다시 하기"]
  end
  subgraph k8s["Lite 서버 Deployment process-gpt-lite-server — replicas 1, Recreate"]
    subgraph old["옛 파드 · 프로세스 A"]
      a["Node 서버 + Chromium<br/>작업은 메모리에"]
    end
    subgraph new["새 파드 · 프로세스 B"]
      b["Node 서버 + Chromium<br/>시작할 때 startSweep"]
    end
  end
  subgraph supa["Supabase"]
    pg[("Postgres<br/>pro_messages task · choice · vault<br/>pro_threads")]
  end
  env["설정<br/>PRO_BROWSER_BEAT_MS=30000<br/>PRO_BROWSER_LEASE_MS=90000<br/>PRO_BROWSER_SWEEP=1(개발 · 시험 서버)"]
  a -->|"박동 30초 · 멈출 때 끊기"| pg
  b -->|"sweep · again"| pg
  ui -->|"POST /api/browser/again"| b
  env -.-> b
```

## 여러 사용자 · 여러 대일 때
- 상태: 카드의 `held`와 수행 내역은 데이터베이스에 있다. 어느 서버든 「다시 하기」를 받으면 그 카드에서 이어 간다. 작업은 그 요청을 받은 서버의 브라우저에서 실행된다.
- 소유: 소유 서버가 알림을 보낸 시각(데이터베이스 시계 기준)을 기준으로 임대를 판단한다. 실행 중인 다른 서버의 카드는 끊지 않는다(BL-D-01). 정리 작업이 읽은 뒤 소유 서버가 다시 알린 카드도 끊지 않는다(BL-D-05). 임대가 만료되어 끊긴 카드나 다른 서버가 가져간 카드의 작업은 원래 서버에서 다음 알림이나 쓰기 시점에 멈춘다(BR-I-02 · 03). 따라서 한 카드의 작업은 한 서버에서만 실행된다. 다만 원래 서버가 이를 감지하기 전까지(최대 한 번의 알림 간격) 해당 브라우저가 수행한 동작은 카드에 남지 않을 수 있다. 개발 · 시험 서버(`PRO_BACKGROUND=0`)는 `PRO_BROWSER_SWEEP=1`일 때만 자기 회사 사용자의 카드만 정리한다(BL-D-04).
- 서버가 한 대라는 가정이 아직 남은 곳: 카드의 답(고르기 · 승인 · 직접 제어 돌려주기)은 그 요청을 받은 서버의 메모리에서 기다리는 작업을 찾는다. 서버가 여럿이고 요청이 다른 서버로 가면, 그 물음 카드는 이제 409(「더 이상 기다리지 않아요」)로 응답하고 닫힌다. 다만 작업은 소유 서버에서 그대로 기다린다. 시작할 때 방 상태를 일괄적으로 지우는 일도 그대로다. 서버 수를 늘릴 때는 다음 단계가 필요하다. 사용자별로 연결되는 서버(고정 라우팅)를 두거나, 답을 데이터베이스에 넣고 소유 서버가 그 답을 가져가게 한다(LISTEN/NOTIFY 또는 짧은 폴링).
- 다음 단계(설계 원칙): 브라우저를 작업 파드로 옮긴다(KEDA로 확장 · 축소하며, 웜 풀 · 임대로 소유와 인계 처리). 그러면 BFF를 배포해도 브라우저 작업이 끊기지 않는다. 이 ADR의 `held`는 그때 작업 파드가 소유하는 임대로 그대로 쓴다.

## Risks / Trade-offs
- [데이터베이스가 90초 넘게 응답하지 않아 살아 있는 서버의 알림이 끊김] → 해당 카드는 다른 서버의 다음 정리 작업에서 「끊김」 상태가 될 수 있다. 그러면 소유 서버의 작업은 다음 알림이나 쓰기 시점에 멈추고 카드를 덮어쓰지 않는다. 사람은 「다시 하기」로 이어 간다. 서버 한 대로 운영하는 환경에서는 다른 정리 작업이 없다.
- [이어 가는 작업이 끊기기 전에 수행한 동작을 다시 함] → 종료 신호를 받으면 작업부터 멈춘 뒤 수행 내역을 읽는다. 신호 없이 종료되면 수행 내역은 마지막 알림 시점의 기록이다. 따라서 에이전트에게 수행 내역이 완전하다고 말하지 않고, 마지막 동작이 빠졌을 수 있으니 보내기 · 올리기 · 구매 · 만들기를 다시 하기 전에 페이지에서 확인하라고 안내한다. 개별 동작의 멱등성은 보장하지 않는다. 따라서 자동으로 이어 가지 않고 사람이 누를 때만 이어 간다.
- [알림 쓰기 부하] → 서버가 소유한 카드 전체를 30초에 한 번, 하나의 문장에서 기본 키를 기준으로 갱신한다. 바뀐 수행 내역만 쓰고 카드 전체(이전 화면 사진 포함)를 다시 쓰지 않는다. 동시에 소유하는 작업 수는 브라우저 상한(사람별 · 서버별)의 제한을 받는다.
- [시작 시 정리의 표 전체 읽기] → 기존의 시작 시 초기화와 마찬가지로 한 번만 수행한다. 이어지는 재확인은 기본 키로 조회한다.

## 결과
- 배포로 끊긴 작업 카드는 「끊김 · <제목>」, 기다리던 물음, 「다시 하기」를 표시한다. 물음 카드는 닫히고, 늦게 온 답은 409로 거절한다(F-BK-02). 「다시 하기」로 이어 가서 끝까지 진행한다(F-BK-03). 배포 신호를 받은 서버는 스스로 끊는다(F-BK-04).
- 지켜볼 것: 운영 작업 기록에서 `interrupted` 줄(`by: stop` · `restart`)의 수, 그 뒤 「다시 하기」로 이어 간 작업(`start` 줄의 `resumed`)의 최종 상태.

## 독립 검토 반영 (2026-12-03)
- 중간 1 — 끊기와 박동의 경합: 정리 작업의 `UPDATE`가 상태만 확인했기 때문에, 오래된 `held.at`을 읽은 정리 작업이 방금 알림을 보낸 서버의 카드를 끊을 수 있었다. 그 뒤 소유 서버의 박동은 아무 작업도 수행하지 않았고, 메모리의 작업은 계속 실행되며 카드를 덮어썼다. 그사이 다른 서버의 「다시 하기」가 두 번째 실행을 시작할 수 있었다. 이제 카드를 끊을 때 확인했던 소유 서버와 데이터베이스 시계 기준의 임대를 같은 `UPDATE`에서 다시 확인한다. 박동과 쓰기는 `held.by = 이 서버`일 때만 반영하고, 그렇지 않으면 해당 작업을 멈춘다(`lose`). 박동은 몇 초 안에 응답이 없으면 중단하는 연결로 보낸다.
- 중간 2 — 「다시 하기」가 멈춘 카드: `resumedAt`만 기록하고 상태를 그대로 두었기 때문에, 이어 가기를 시작하기 전에 서버가 종료되면 단추가 409만 반환하는 카드가 남았다. 이제 같은 문장에서 카드를 가져오고(`queued` · `held` · `resumedAt`), 사라진 서버의 카드는 정리 작업이 다시 끊으며, 이어 가기를 시작하지 못하면 카드를 되돌린다.
- 중간 3 — 수행 내역이 완전하다는 가정: 종료 신호를 받으면 작업부터 멈춘 뒤 수행 내역을 읽는다. 이어 가는 에이전트에게는 마지막 동작이 빠졌을 수 있다고 사람의 언어로 알린다.
- 낮음: 새 카드 · 이어 가는 카드의 `held`는 데이터베이스 시계를 기준으로 기록한다. 작업 기록은 알림 정리와 함께 쓴다. 시작 시 정리 작업이 실패하면 재시도한다. 박동은 바뀐 내용만 기록하고, 이어 갈 때 이전 화면 사진(`shot`)을 지운다. 영어 이유 문구와 닫힌 물음의 단추 이름을 「Do it again」으로 맞춘다. 카드를 끊을 때 방 상태는 남은 작업에 맞추며, 이를 화면에 알린다(`thread`).
- 확인 검토(같은 날): 「다시 하기」는 누를 때마다 고유한 표식(`held.run`)을 카드에 쓰고, 그 표식을 가진 이어 가기만 이미 가져온 카드를 받는다. 채팅의 「다시 시도」는 이미 가져온 카드를 받지 않고 채팅에도 아무 말도 남기지 않는다. 이어 가기를 시작하지 못해 되돌릴 때는 같은 `UPDATE`에서 그 표식을 확인하므로, 카드를 이미 가져온 다른 실행을 끊지 않는다. 종료를 기록 중인 작업은 박동이 건드리지 않는다. 시작할 때 보관함 요청 정리가 실패해도 시작은 계속하고, 정리는 나중에 다시 한다(BL-D-08 · BR-I-04).
- 시험: BL-U-07, BL-D-05…07, BR-I-01(`again` 경로 · 멈춘 뒤 읽기 · 안내 문구)…03, F-BK-02(응답을 기다리지 않는 작업의 열린 물음 카드)
