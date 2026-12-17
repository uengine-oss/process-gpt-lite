# ADR: 서버의 데이터베이스 연결은 모두, 생긴 순간부터 끊김을 받는다

- 상태: 제안 · 2026-12-17
- 결정 기록: 없음 — 결함 수정(사용자 2026-12-17 채팅 「change 로 만들어 고칠 것」), 새 사용자 결정 없음
- 스펙: `openspec/specs/db-resilience` 「데이터베이스가 연결을 끊어도 Lite 서버는 계속 응답한다」 · 「끊긴 동안의 요청은 그 요청만 실패하고, 다시 이어지면 서버가 스스로 회복한다」
- 설계 노트: 이 문서에 포함
- PR: 검수 전, 미등록
- 작업 보드: lite/db-disconnect-no-crash

## Context
2026-12-17 lite/milestone-trip-reminders 영상을 녹화하던 중 개발 데이터베이스의 연결이 한꺼번에 끊겼다. 그 순간 Lite 서버(BFF)가 `Unhandled 'error' event`로 종료됐다. 그 서버를 쓰던 모든 사람의 세션도 함께 끊겼다.

원인은 pg 연결 묶음(pg-pool)이 연결의 `error` 이벤트를 **쉬고 있는 동안에만** 듣는다는 점이다. 서버는 묶음 전체에 `pool.on('error')`를 달아 두었다. 하지만 `pool.connect()`로 꺼낸 연결에서는 묶음이 자기 리스너를 떼어 낸다. 서버 코드에는 이렇게 연결을 꺼내 쥐는 곳이 서른 곳이 넘는다. 트랜잭션, 잠금, 공유 폴더 임대, 마일스톤 같은 곳이다. 연결을 쥐고 있는 동안 데이터베이스가 연결을 끊으면 pg 클라이언트가 `error`를 낸다. 이 이벤트는 질의가 진행 중이어도 나고, 연결이 닫힐 때(`Connection terminated unexpectedly`)도 난다. 듣는 곳이 없으면 Node는 프로세스를 끝낸다. 대화방 알림 수신이나 회사 그래프 설치처럼 묶음 밖에서 따로 연 연결도 마찬가지다. 알림 수신은 다시 연결할 때 리스너를 모두 떼고 연결을 닫았다. 그래서 닫히는 동안 `error`가 나면 받을 곳이 없었다.

재현(고치기 전 코드):
- 단위 시험: 시험이 직접 띄운 임시 PostgreSQL(소켓 전용)에서 `pg_terminate_backend`를 실행하면 자식 프로세스가 종료된다. 출력은 `FATAL 57P01 … Emitted 'error' event on Client instance`다. 빠른 재시작(`pg_ctl stop -m fast`)도 같다(DBX-U-01 · 02 실패).
- 실제 화면: 단체방 이름을 저장하는 요청이 행 잠금을 기다리는 동안 이 BFF와 DB 사이의 연결을 모두 끊었다. 서버가 `Connection terminated unexpectedly`로 종료됐다. 다시 이은 뒤에도 「저장」은 계속 실패했다(`f-dbx-00-before-*`).

## Goals / Non-Goals

**Goals:**
- 데이터베이스가 연결을 끊어도 서버 프로세스는 살아 있다. 어느 연결 묶음의 연결이든, 쉬고 있든 쥐고 있든, 따로 연 연결이든 같다.
- 끊긴 연결을 쓰던 요청만 실패한다. 다음 요청은 새 연결로 답한다. 데이터베이스가 돌아오면 재시작 없이 회복한다.
- 보호는 연결 하나하나의 코드에 맡기지 않고, 연결이 생기는 한 곳(공용 도우미)에서 건다. 그래야 앞으로 추가될 `pool.connect()`도 따로 손대지 않아도 보호된다.

**Non-Goals:**
- 끊긴 요청을 서버가 다시 시도하는 일. 사람이 같은 동작을 다시 한다.
- 화면의 오류 문구를 바꾸는 일. 각 경로의 기존 오류 응답을 그대로 쓴다.
- 데이터베이스에 닿지 못할 때의 연결 시간 제한이나 연결 묶음 크기를 바꾸는 일.
- 처리되지 않은 예외 전체를 삼키는 프로세스 수준의 처리기(`uncaughtException`)를 두는 일.

## Decisions

### 1. 연결 묶음이 새 연결을 만들 때 그 연결에 평생 남는 `error` 리스너를 하나 단다
공용 도우미(검토 대상 `server/lib/dbGuard.js`)를 둔다. `guardPool`은 연결 묶음의 `connect` 이벤트에서 각 연결에 리스너를 하나 단다. pg-pool은 새 연결을 누구에게 건네기 전에 `connect`를 알린다. 이 리스너는 연결을 쥐고 있는 동안에도 떨어지지 않는다. 연결 하나에 처음 한 번만 서버 기록에 `[db] connection lost (<묶음 이름>): <까닭>`을 남긴다. 진행 중이던 질의는 pg가 그 질의의 오류로 끝내므로 그 요청만 실패한다. 쥔 쪽이 연결을 돌려주면 pg-pool은 더 이상 질의할 수 없는 연결(`_queryable` 거짓)을 묶음에 넣지 않고 버린다. 그래서 다음 질의는 새 연결을 연다. 서버의 세 연결 묶음은 모두 이 도우미로 만든다. 대상은 기본 묶음, 공유 폴더 임대의 짧은 묶음, 프로젝트 기록 잠금 묶음이다. 묶음 자체의 `error`(쉬던 연결이 끊김)는 연결의 리스너가 이미 기록했으므로 조용히 받는다.

**선택하지 않은 안:** `pool.connect()`를 쓰는 서른여 곳마다 `c.on('error')`를 달거나 `withClient(fn)`으로 바꾸는 방법 — 고칠 곳이 많아 빠뜨리기 쉽다. 진행 중인 다른 change(예: 마일스톤의 `pool.connect()`)와도 계속 겹친다. 새 코드가 다시 같은 실수를 할 수 있다. 연결이 생기는 곳에서 막으면 호출하는 쪽을 바꾸지 않아도 된다.

**선택하지 않은 안:** `process.on('uncaughtException')`으로 모두 삼키는 방법 — 다른 원인의 진짜 결함까지 가린다. 예외가 난 뒤의 프로세스 상태도 보장할 수 없다. 서버에는 이미 `unhandledRejection` 기록이 있다. 이벤트를 받을 곳을 마련하는 것이 원인에 맞는 처리다.

### 2. 묶음 밖에서 따로 연 연결도 같은 도우미로 보호한다
`guardClient`는 연결 하나에 같은 리스너를 단다. 여러 번 불러도 리스너는 하나다. 리스너를 모두 뗀 뒤 다시 불러도 다시 단다. 회사 그래프 설치의 관리 연결에 이 보호를 건다. 대화방 실시간 알림 수신에는 다시 연결하려고 옛 연결의 리스너를 뗀 직후에 건다. 닫히는 동안 나는 `error`가 서버를 끝내지 않게 하기 위해서다.

**선택하지 않은 안:** 알림 수신이 리스너를 떼지 않게 바꾸는 방법 — 옛 연결의 `end` · `notification`이 다시 연결하는 흐름을 두 번 부르게 된다. 떼는 흐름은 두고 `error` 받을 곳만 남긴다.

### 3. 화면과 응답은 기존 규칙 그대로 둔다
끊긴 요청은 각 경로의 기존 오류 응답을 그대로 쓴다. 팀 메신저 경로는 500과 「처리하지 못했어요.」로 답한다. 화면은 같은 자리에 그 문구를 띄우고 열린 창과 입력을 그대로 둔다. 한 트랜잭션으로 묶인 쓰기는 커밋 전에 끊겼으므로 쓰려던 내용이 남지 않는다. 다시 누르면 새 연결로 처리된다. 트랜잭션 없이 여러 번 쓰는 경로는 끊기기 전에 끝난 쓰기가 남을 수 있다. 이 동작은 이번 변경 전과 같으며, 스펙도 그 경우를 보장하지 않는다고 적는다. 화면에서 확인한 경로는 팀 메신저의 대화방 이름 저장(트랜잭션 · 행 잠금)이다.

**선택하지 않은 안:** 연결 끊김을 503과 「데이터베이스에 잠시 닿지 못했어요」로 바꾸는 방법 — 모든 경로의 오류 처리를 손봐야 한다. 이번 결함(서버 종료) 범위 밖이다.

## 그림

### 구조

```mermaid
classDiagram
  class dbGuard["lib/dbGuard.js"] {
    <<module>>
    +guardClient(client, name) client
    +guardPool(pool, name) pool
    +newPool(opts, name) pool
  }
  class supa["lib/supa.js"] {
    <<module>>
    +pool : newPool(config.db, 'pool')
    +quickPool : newPool(.., 'quick')
    +q(text, params)
    +qQuick(text, params)
  }
  class projectMining["lib/projectMining.js"] {
    <<module>>
    -lockPool : newPool(.., 'locks')
    +inLock(key, fn)
  }
  class store["lib/ontology/store.js"] {
    <<module>>
    -installGraph / dropGraph : guardClient(new pg.Client(admin))
  }
  class messenger["lib/team/messenger.js"] {
    <<module>>
    +startRoomFeed() : LISTEN pro_chats, 다시 연결
  }
  class callers["pool.connect() 를 쓰는 곳 30여 곳"] {
    <<modules>>
    트랜잭션 · 잠금 · 임대 · 마일스톤
  }
  supa --> dbGuard : 묶음을 만든다
  projectMining --> dbGuard : 묶음을 만든다
  store --> dbGuard : 관리 연결 보호
  messenger --> dbGuard : 옛 연결 보호
  callers --> supa : pool.connect() · q()
```

### 흐름

```mermaid
sequenceDiagram
  participant P as 사람(화면)
  participant S as Lite 서버(라우트)
  participant G as 연결 묶음(guardPool)
  participant C as 연결(pg Client)
  participant D as 데이터베이스
  G->>C: 새 연결 — connect 이벤트에서 guardClient(평생 error 리스너)
  P->>S: PUT /api/team/rooms/:id/name
  S->>G: pool.connect()
  G-->>S: C (묶음은 쉬는 동안 리스너를 뗌 — 우리 리스너는 남음)
  S->>C: begin · update chat_rooms …
  C->>D: (행 잠금을 기다림)
  alt 데이터베이스가 연결을 끊음(재시작 · 종료 · 네트워크)
    D--xC: FATAL 57P01 / 연결 닫힘
    C->>C: error 이벤트 → [db] connection lost (pool) 한 줄
    C-->>S: 진행 중 질의 오류(그 요청만)
    S->>C: rollback (질의 불가 — 무시)
    S->>G: release() — 질의할 수 없는 연결은 버림
    S-->>P: 500 「처리하지 못했어요.」(창 · 입력 그대로)
    Note over S: 서버 프로세스는 살아 있음 — 다른 요청 · /api/config 계속
    P->>S: (다시 이어진 뒤) 저장 다시
    S->>G: pool.connect()
    G->>C: 새 연결(guardClient)
    C->>D: begin · update · commit
    S-->>P: 200 — 머리에 새 이름
  else 고치기 전(리스너 없음)
    D--xC: 연결 닫힘
    C->>S: error 이벤트 — 듣는 곳 없음
    Note over S: Unhandled 'error' event → 프로세스 종료, 모든 사람의 세션이 끊김
  end
```

배포 변화 없음 — 새 서비스, 파드, 환경 변수가 없다. 서버 이미지 안의 코드만 바뀐다. 작업 파드(PDF 페이지 읽기)도 같은 연결 묶음 코드를 쓰므로 함께 보호된다.

## 여러 사용자 · 여러 대일 때
- 상태를 새로 두지 않는다. 보호는 각 서버 프로세스의 연결 객체에 붙은 리스너뿐이다. 서버를 몇 대로 늘려도 각 서버가 자기 연결을 스스로 정리하고, 서버 사이에 조정할 것이 없다.
- 데이터베이스가 재시작하면 모든 서버 · 작업 파드의 연결이 동시에 끊긴다. 각 프로세스는 살아남는다. 끊긴 순간 진행 중이던 요청만 실패하고, 다시 시작하면 각자 새 연결을 연다. 새 연결의 수는 각 묶음의 상한(기본 묶음 10, 짧은 묶음 3, 잠금 묶음 `PRO_LOCK_POOL_MAX` 4)을 넘지 않는다. 그래서 재시작 직후 데이터베이스에 붙는 연결 수는 끊기기 전과 같은 범위다.
- 서버 기록은 끊긴 연결마다 한 줄이다. 서버 한 대가 재시작 한 번에 남기는 줄은 그 순간 가진 연결 수(최대 17줄 안팎)다.
- 다른 사람의 요청은 끊긴 순간 그 연결을 쓰지 않았다면 영향이 없다. 데이터베이스가 돌아오지 않은 동안은 데이터베이스가 필요한 요청이 모두 실패한다. 그래도 프로세스와 세션(로그인)은 유지된다.

## Risks / Trade-offs
- 데이터베이스가 오래 돌아오지 않으면 요청마다 연결 시도가 실패한다. 기본 묶음에는 연결 시간 제한이 없으므로 응답할 수 없는 주소(패킷이 버려지는 경우)라면 요청이 오래 기다릴 수 있다. 이번 범위 밖이며 기존 동작과 같다.
- 리스너가 기록만 하고 다시 던지지 않으므로 쥐고 있던 쪽은 다음 질의에서야 끊긴 것을 안다. 진행 중이던 질의는 바로 오류가 된다. 쉬는 사이(질의 사이)에 끊기면 다음 질의가 「Client has encountered a connection error and is not queryable」로 바로 실패한다. 오래 매달리지 않는다.
- pg-pool이 질의할 수 없는 연결을 돌려받을 때 버리는 동작(`_queryable`)은 pg-pool 3.x의 내부 필드에 기댄다. pg를 올릴 때 DBX-U-01의 「다음 질의는 새 연결」과 「묶음에 남은 연결 수」 검사가 이 동작이 바뀌었는지 잡는다. 그래서 pg · pg-pool을 올릴 때는 `server/test/dbDisconnect.test.js`를 반드시 돌린다(회귀 카탈로그 194에도 적음).
- 서버 기록 줄에는 `error` 이벤트의 오류 문구만 200자까지 남긴다. 연결된 뒤에 나는 이벤트의 문구는 pg가 만든 것(「Connection terminated unexpectedly」 · 「read ECONNRESET」)이거나 데이터베이스가 보낸 것(「terminating connection due to administrator command」 등)이다. 이 문구에는 접속 설정(주소 · 계정 · 비밀번호)이 들어가지 않는다. 접속 실패(`connect ECONNREFUSED <주소>`)는 이벤트가 아니라 그 요청의 오류로 돌아가므로 이 줄에 남지 않는다.

## 결과
- 단위: DBX-U-01 · 02 · 03 3/3 통과. 고치기 전 코드에서는 3/3 실패했다(DBX-U-01 · 02는 프로세스 종료, 03은 보호 도우미 없음).
- 실제 화면(Playwright, 자기 스택, 이 BFF와 DB 사이의 자기 TCP 중계만 끊음): F-DBX-01(PC 1280) · F-DBX-02(휴대폰 390 밤) 통과. 고치기 전 코드(origin/main)에서는 F-DBX-01이 「서버가 살아 있음」에서 실패했다. 사진은 `openspec/specs/db-resilience/e2e/results/`에 있다.
- 공용 Supabase 데이터베이스는 끄지 않았다. 끊는 시험은 시험 전용 임시 PostgreSQL이나 이 시험의 BFF 연결만 대상으로 했다.
