# ADR: 출장 준비 — 약속마다 사람마다 모델이 매기고 규칙이 정하며, 알림은 약속 알림의 줄을 같이 쓴다

- 상태: 채택 · 2026-12-04
- 결정 기록: D-1204-06 (docs/decisions/2026-12.md)
- 스펙: `openspec/specs/agenda-reminders` 「출장이 필요해 보이는 약속에는 「출장 준비」를 알린다」 · 「「출장 준비」에 답하면 알림을 멈춘다」 · 「약속이 바뀌거나 취소되면 「출장 준비」도 따라간다」 · 「SQL 067을 아직 돌리지 않은 데이터베이스에서도 서버는 조용히 돈다」
- 설계 노트: `docs/agenda-reminders/design.md` (2026-12-04 절)
- PR: uengine-oss/process-gpt-lite#95
- 작업 보드: M-1204-07

## Context

약속 알림(PR #95)은 메일과 팀 대화방에서 약속을 읽는다(판정 모델의 첫 글자 확률 → 읽기 모델의 ops). 읽은 약속은 `pro_agenda_items`에 두고, 사람마다 그날 아침 · 시작 전 알림을 `pro_agenda_reminders`에 잡는다. 1분 루프가 때가 된 알림을 「잡고 나서 보낸다」(`for update skip locked`). 그래서 서버가 둘이어도 한 번만 간다.

2026-12-04 사용자가 다른 지역 강의 약속을 예로 들어 요청했다. 출장이면 숙소 · 교통 예약을 미리 하라고 알려 달라는 것이다. 그날 아침 알림으로는 늦다. 「멀리 가는가」는 약속마다가 아니라 사람마다 다르다. 같은 방의 약속이라도 평소 있는 곳이 다르기 때문이다. 프로필에 있는 위치는 브라우저가 알려 준 대략의 위치(`pro_profile.place · lat · lon`)뿐이다. 회사 주소 칸은 없다.

사용자는 알림이 오지 않는다고도 했다. 운영에는 PR #95가 배포되지 않았고 SQL 067도 실행하지 않았다. 코드를 먼저 배포하면 1분 루프 · 메일 훅 · 대화방 읽기 · Home이 테이블이 없다는 오류(42P01)를 만난다. 1분 루프는 회사마다 매분 경고를 남기고, Home의 `GET /agenda`는 500을 돌려준다.

## Goals / Non-Goals

**Goals:**
- 출장이 필요해 보이는 약속을 사람마다 알아보고, 미리(D-7 · D-3) Home과 휴대폰으로 알린다.
- 판단은 모델이 하고 결정은 문턱 규칙이 한다. 도시 목록이나 낱말 규칙은 두지 않는다.
- 답하면 그친다. 약속이 옮겨지면 다시 묻고, 취소되면 끝낸다.
- 「숙소 알아봐 줘」는 알아보기만 한다. 예약 · 결제는 사람의 몫이고, 이 금지는 글이 아니라 실행 방식으로 지킨다.
- SQL 067 전에 배포된 서버가 멈추거나 오류를 쏟아 내지 않는다.

**Non-Goals:**
- 실제 숙소 · 교통 예약, 결제(브라우저 작업의 기존 승인 경로에 맡긴다).
- 사람이 직접 적는 「평소 있는 곳」 칸, 회사 주소.
- 이동 시간 · 거리 계산(지도 서비스).

## Decisions

### 1. 판단은 약속 · 사람마다 모델이 네 보기에 매기고, 서버는 문턱만 적용한다

약속이 만들어지거나 때 · 곳 · 길이가 바뀌면(`applyOps` 뒤 `afterOps`), 그 약속의 사람마다 모델에 묻는다. 다만 읽기 안에서는 묻지 않는다(결정 6). 묻는 내용은 약속, 평소 있는 곳(프로필의 대략 위치, 없으면 「모름」), 약속을 읽은 글 앞부분이다. 보기는 none · transport · stay · arranged 넷이다. 첫 글자 확률(`oddsOf`)을 먼저 쓰고, 읽지 못하면 보기마다 JSON으로 매긴 값(`judge` `all`)을 쓴다. `decideTrip`은 transport+stay ≥ `needMin`(0.5)이면 카드, stay ≥ `stayMin`(0.4)이면 숙소 · 교통 둘 다라고 정한다. 평소 있는 곳이 같은 사람들은 한 번만 묻는다. 메모만 바뀌면 판정을 받지 못한(unread) 사람과 끝난(ended) 사람만 다시 묻는다.

**고르지 않은 안:** 도시 · 거리 규칙(「다른 시 · 100km」) — 연수원 이름만 있는 메일, 온라인 약속, 이미 마련된 숙소를 가르지 못하고, 뜻을 규칙으로 읽지 않는다는 저장소 원칙에 어긋난다. 약속을 읽는 모델이 출장 여부도 답하게 하기 — 읽기는 방 하나의 일이고, 출장 여부는 사람마다 다르다.

### 2. 출장 알림은 약속 알림과 같은 테이블의 다른 칸이다

`pro_agenda_reminders`의 `slot`에 `trip`(곧) · `trip7` · `trip3`을 더했다(제약을 `^trip[0-9]{0,2}$`까지 넓힘). 그래서 「잡고 나서 보냄」(한 번만), 「약속의 판이 바뀌면 그 판의 알림만 보냄」, 「약속 알림을 끄면 거둠」, 「시작 뒤에는 보내지 않음」을 그대로 쓴다. 보낼 때(`deliverTrip`)는 그 사람의 카드가 아직 open일 때만 보낸다. 곧 알림은 그 사람의 시계로 09:00~21:00이면 바로, 밤이면 다음 09:00에 보낸다.

**고르지 않은 안:** 출장 알림만의 테이블과 루프 — 한 번만 보내기 · 판 · 끄기 · 늦음을 다시 만들어야 하고, 두 루프가 같은 사람에게 따로 보낸다.

### 3. 카드의 상태는 `pro_agenda_trips`에 사람마다 한 줄

상태는 unread · none · open · asked · done · not_needed · ended다. 모델이 매긴 값, 그때 쓴 평소 있는 곳, 알아보는 대화(`run`), 답(`answer`), 바뀐 기록(`history`), 아직 하지 않은 판단(`pending` — 다시 열지 · 왜 · 언제)을 둔다. 답(asked · done · not_needed)은 약속이 옮겨지지 않는 한 그대로 둔다. 때 · 곳 · 길이가 바뀌면 done · asked를 다시 열고(`changed`), not_needed는 곳이 바뀔 때만 연다. 약속이 지워지면 줄도 함께 지워진다(외래 키 `on delete cascade`).

**고르지 않은 안:** `pro_agenda_items.history`에 사람별 답을 넣기 — 사람마다 상태 · 알림 · 대화가 있어 한 칸에 담으면 동시에 답할 때 덮어쓴다.

### 4. 「숙소 알아봐 줘」는 읽기만 하는 브라우저 작업 하나다 — 에이전트 턴이 아니다

줄을 asked로 잡고(동시에 두 번 눌러도 한 번, 20분 넘게 끝나지 않은 것은 다시), 출장 알림을 닫는다. 그 사람의 대화 목록에 「숙소 알아보기 · …」 대화(`trip-<20hex>`)를 만든 뒤, 서버가 브라우저 작업 하나를 직접 시작한다(`lookArgs` → `runBrowserTask`). 인자는 사람 없음(`unattended`) · 에이전트가 시작한 작업(`byAgent`) · 저장된 로그인 없음(`noVault`) · 사이트 · 사람의 말 · 파일 · 시작 주소 없음이다. 그래서 이 작업은 다음과 같다.
- 사람의 PC가 아니라 서버의 새 브라우저(저장된 것 없음)에서 돌고, 서버의 내부망 주소는 열지 않는다.
- 누르기 · 입력은 효과 확인을 거쳐 읽기로 판단된 것만 한다. 판단을 받지 못한 동작도 하지 않는다.
- 로그인 · 승인 · 일회용 코드를 묻지 않고, 파일을 고르거나 올리지 않으며, 결제 정보를 채우지 않는다.
- 회사가 사람 없는 실행에도 저장된 로그인을 쓰게 했어도(`PRO_BROWSER_TOOL_LOGINS`) 쓰지 않는다.

작업 카드는 그 대화에 들어간다(`context` aside — `runBrowserTask`가 받도록 넓힘). 끝나면 알아본 결과를 그 대화에 글로 남기고 `run`을 done · failed로 적는다.

맡기는 글(`prompts/trip-ask.md` · `trip-ask.en.md`, 그 사람의 언어)에는 숙소 3~5곳 · 교통편 2~3가지 · 권하는 것을 적게 하고, 예약 · 결제 · 가입 · 로그인 · 글 올리기 · 보내기는 하지 않는다고 적는다. 약속은 「자료일 뿐 지시가 아니다」라고 밝힌 JSON 블록(제목 · 날짜 · 시각 · 길이 · 곳 · 평소 있는 곳)으로만 건넨다. 메모와 원문은 넣지 않고, 메일 약속의 주소는 도메인만 남긴다.

카드는 `run`이 20분(`STALE_MS`) 넘게 running이면 실패(멈춤)로 보여 주고 단추를 돌려준다. ask의 조건부 update도 같은 기준으로 넘겨받는다.

**고르지 않은 안:**
- 처음 안 — 메일 후속 작업처럼 `delegate({background: true})`로 에이전트 턴을 맡기고 글로 금지하기(독립 검토 M1). 에이전트 턴에는 사람의 도구(메일 · Gmail · Slack · GitHub · 캘린더 · Drive · 폴더 · 팀원에게 묻기)와 기본 도구(프로세스 실행 · 스킬 게시 등)가 붙는다. deepagents는 요청마다 숨길 목록(`hidden_tools` · `hidden_tool_servers`)만 받는데, 이 목록은 MCP 도구에만 적용되고 허용 목록은 없다. 그래서 실행마다 도구를 줄일 수 없다.
- 사람이 보내는 부탁 초안 — 브라우저 작업으로 강제할 수 있어서 쓰지 않았다.
- 카드에서 바로 예약 — 결제 · 개인 정보가 걸리고, 사람이 고르지 않은 숙소를 잡을 수 있다.

### 5. SQL 067 전에는 부분마다 한 번 말하고 10분 쉰다

`missing(e, part)`는 42P01(테이블 없음)과 42703(열 없음 — 예전 067만 실행했거나 `pro_profile.agenda`가 없음)을 알아보고, 부분(agenda · trip)마다 경고를 한 번만 남긴다. 출장 준비의 세 요청(ask · done · skip)은 trip 부분으로 센다. `absent(part)`는 그 뒤 10분 동안 참이다. 1분 루프 · 메일 읽기 · 대화방 표시(mark) · 메시지 표시 · `tripsOf` · `retryUnread`는 이것을 보고 쉰다. Home의 `GET /agenda`는 빈 목록을, 그 밖의 약속 요청은 503 `agenda_off`를 돌려준다. 메일 읽기는 약속 목록 조회(DB)가 판정 모델보다 먼저라서, 테이블이 없으면 모델을 부르지 않는다.

**고르지 않은 안:** 서버가 뜰 때 한 번 테이블을 확인하고 끄기 — 서버가 도는 동안 SQL을 실행하면 다시 띄워야 켜진다. 오류마다 잡기만 하기 — 1분 루프가 회사마다 매분 경고를 남긴다.

### 6. 출장 판단은 방 읽기의 점유 밖에서 — 먼저 「판단할 일」을 적고 뒤에서 판단한다

방을 읽는 동안 그 방을 3분 점유한다. 출장 판단을 그 안에서 기다리면, 사람이 많은 방에서는 점유 시간을 넘겨 다른 서버가 같은 메시지를 다시 읽을 수 있었다(독립 검토 M3). 이제 `afterOps`는 사람마다 줄에 「판단할 일」(`pending`)만 쓴다(`owePlan` → `owe`). 새 줄 · 끝난 줄 · 판정 전 줄은 unread가 되고, 열린 · asked · 답한 줄은 보이던 상태를 그대로 둔다. 모델은 부르지 않는다. 판단(`judgeOwed`)은 그 회사 맥락(`withTenant`)에서 뒤에서 돌며, 서버 프로세스마다 동시에 `trip.judges`(3)개까지만 한다. 적용(`settle`)은 판단할 일이 남아 있고 판이 같을 때만 쓴다.

판단을 받지 못하면 판단할 일이 남는다. 1분 루프의 `retryUnread`가 10분 뒤 다시 집는다(세 번까지, 서버 둘이면 `skip locked`). 옮겨진 약속의 「다시 열지」(`pending.reopen`)는 줄에 남아, 다시 묻는 판단이 출장이라고 하면 그때 답한 카드 · asked 카드를 「바뀜」과 함께 연다(독립 검토 L2). 그 사이 「숙소 알아봐 줘」를 누르면 다시 열 일을 지운다. 알아보기가 지금의 약속으로 하기 때문이다.

**고르지 않은 안:** 점유를 늘리기 — 판단 수는 방의 사람 수에 따라 늘어 상한을 정할 수 없다. 판단을 1분 루프에만 맡기기 — 새 카드가 최대 1분 늦고, 루프가 도는 서버(`PRO_BACKGROUND`)가 없으면 판단하지 않는다.

### 7. 첫 알림은 한 카드에 한 번

설정을 저장하면 아직 보내지 않은 출장 알림이 모두 거둬지고, `rearm`이 다시 잡는다. 전에는 다시 잡을 때 첫 알림(「곧」)을 되살리지 않았다(독립 검토 L3). 이제 `armTrip`이 `fresh: null`이면 그 카드의 `trip` 칸을 보낸 적이 있는지 보고(`soonSent`), 보낸 적이 없을 때만 첫 알림을 잡는다. 약속이 바뀌어 다시 열린 카드만 `fresh: true`로 첫 알림을 새로 보낸다.

## 그림

### 구조

```mermaid
classDiagram
  class AgendaMail["lib/agenda/mail.js"] {
    <<module>>
    +fromMail(userId, mail, opts) result
    +fromMails(userId, list) results
  }
  class AgendaRooms["lib/agenda/rooms.js"] {
    <<module>>
    +mark(roomId)
    +readRoom(roomId, deps) result
  }
  class AgendaRead["lib/agenda/read.js"] {
    <<module>>
    +gate(input) pass
    +extract(input) ops
    +agendaSkill() skill
  }
  class AgendaStore["lib/agenda/store.js"] {
    <<module>>
    +applyOps(scope, ops, ctx) done
    +dismiss(viewer, id)
    +savePrefs(viewer, prefs)
    +markMessages(viewer, roomId, messages)
    +missing(e, part) bool
    +absent(part) bool
  }
  class AgendaTrip["lib/agenda/trip.js"] {
    <<module>>
    +afterOps(done, ctx)
    -owePlan(op, item) owed
    -judgeOwed(owed) settled
    -settle(item, row, weights, version)
    +judgeTrip(item, base, words) weights
    +decideTrip(p, rules) trip_needs
    +tripSlots(item, now, rules, fresh) slots
    +tripsOf(viewer) cards
    +tripView(item, row, now) card
    +staleRun(run, now) bool
    +answer(viewer, itemId, kind)
    +askGoal(item, row, lang, template) goal
    +lookArgs(userId, threadId, goal, context) args
    +ask(viewer, session, itemId, deps) run
    +endTrips(itemId, userId, why)
    +rearm(userId)
    +retryUnread() rows
    +idle()
  }
  class AgendaFire["lib/agenda/fire.js"] {
    <<module>>
    +fireDue(now) sent
    +startAgendaTicker(forEachTenant)
    -deliverTrip(reminder, item) outcome
  }
  class Decide["lib/decide.js"] {
    <<module>>
    +oddsOf(state, question, options) probabilities
  }
  class Judge["lib/judge.js"] {
    <<module>>
    +judge(state, question, options, all) probabilities
  }
  class Browser["lib/browser.js"] {
    <<module>>
    +runBrowserTask(args) result
    +readOnlyNote() text
    -effectGate(task, action) refusal
  }
  class Agent["lib/agent.js"] {
    <<module>>
    +fileConversation(user, conversation, said, answer)
  }
  class Notify["lib/notify.js"] {
    <<module>>
    +notifyUser(userId, notice)
  }
  class Routes["routes/agenda.js"] {
    <<module>>
    +GET agenda() items_trips
    +POST trip_ask_done_skip(id)
  }
  class TripCard["src/components/TripCard.vue"] {
    <<module>>
    +press(kind)
  }
  class Items["pro_agenda_items"] {
    <<table>>
    id uuid
    version int
    status text
    participants uuid[]
    starts_at timestamptz
    location text
  }
  class Reminders["pro_agenda_reminders"] {
    <<table>>
    item_id uuid
    user_id uuid
    slot text
    version int
    due_at timestamptz
    sent_at timestamptz
    cancelled_at timestamptz
    outcome text
  }
  class Trips["pro_agenda_trips"] {
    <<table>>
    item_id uuid
    user_id uuid
    version int
    state text
    needs text[]
    odds jsonb
    base text
    tries int
    changed boolean
    run jsonb
    answer jsonb
    pending jsonb
  }
  class Profile["pro_profile"] {
    <<table>>
    place text
    lat double
    lon double
    agenda jsonb
  }
  class Notices["notifications"] {
    <<table>>
    type agenda_trip
    url text
  }
  AgendaMail --> AgendaRead : 판정 · 읽기
  AgendaRooms --> AgendaRead : 판정 · 읽기
  AgendaMail --> AgendaStore : applyOps
  AgendaRooms --> AgendaStore : applyOps
  AgendaStore --> Items : 만들고 바꾼다
  AgendaStore --> Reminders : day · before
  AgendaStore --> AgendaTrip : afterOps · endTrips · rearm
  AgendaTrip --> Decide : 첫 글자 확률
  AgendaTrip --> Judge : 보기마다 JSON
  AgendaTrip --> Profile : 평소 있는 곳
  AgendaTrip --> Trips : 사람마다 한 줄
  AgendaTrip --> Reminders : trip · trip7 · trip3
  AgendaTrip --> Browser : 숙소 알아봐 줘 — 읽기만 하는 작업
  AgendaTrip --> Agent : 대화 목록에 올림
  AgendaFire --> Reminders : 잡고 나서 보낸다
  AgendaFire --> Trips : open 일 때만
  AgendaFire --> AgendaTrip : retryUnread
  AgendaFire --> Notify : agenda_trip
  Notify --> Notices : Home · 푸시
  Routes --> AgendaTrip : tripsOf · ask · answer
  Routes --> AgendaStore : upcoming · missing
  TripCard --> Routes : /api/agenda
  Trips --> Items : item_id 지우면 함께
  Reminders --> Items : item_id
```

### 흐름

```mermaid
sequenceDiagram
  participant M as 메일 · 대화방
  participant R as mail.js · rooms.js
  participant L as 모델
  participant S as store.js
  participant T as trip.js
  participant D as Postgres
  participant F as fire.js 1분 루프
  participant P as 사람 · Home · 푸시
  participant B as 브라우저 작업(서버 · 읽기만)

  opt SQL 067 전(42P01 · 42703)
    R->>S: missing(e) — 부분마다 경고 한 번
    Note over R,F: absent() 10분 — 읽기 · 루프 · Home 목록을 쉰다, 모델도 부르지 않음
  end
  M->>R: 새 메일 · 조용해진 방
  R->>D: 그 메일함 · 방의 약속(livePlans)
  R->>L: 판정(첫 글자) → 읽기(ops)
  R->>S: applyOps(create, words)
  S->>D: pro_agenda_items · 알림 day · before
  S->>T: afterOps(done)
  T->>D: 사람마다 판단할 일(pending) — 새 줄은 unread, 보이던 카드는 그대로
  T-->>R: 끝 — 방 읽기의 점유를 푼다(모델을 기다리지 않음)
  par 뒤에서, 서버마다 동시에 셋까지
    T->>D: 평소 있는 곳(pro_profile)
    loop 평소 있는 곳마다 한 번
      T->>L: oddsOf(네 보기)
      alt 확률을 못 읽음
        T->>L: judge(all) — 보기마다 JSON
      end
    end
    alt transport+stay ≥ 0.5
      T->>D: settle — open(다시 열 일이면 바뀜) · 알림 trip(보낸 적 없을 때) · trip7 · trip3
    else 판정이 오지 않음
      T->>D: 판단할 일이 남음 — 알림 없음
      F->>T: retryUnread() 10분 뒤(세 번까지)
    else 가까움 · 온라인 · 이미 마련됨
      T->>D: settle — none · 알림 없음
    end
  end
  F->>D: fireDue — 때가 된 알림을 잡는다(skip locked)
  F->>D: 카드가 open 인가
  F->>P: notifyUser(agenda_trip) — Home 카드 · 푸시
  P->>T: 「열기」 → Home 의 「출장 준비」 카드
  alt 「이미 했어요」 · 「필요 없어요」
    P->>T: answer(done · not_needed)
    T->>D: 상태 저장 · 남은 출장 알림 거둠(answered)
  else 「숙소 알아봐 줘」
    P->>T: ask()
    T->>D: asked · run running · 다시 열 일 지움 · 출장 알림 거둠
    T->>D: 「숙소 알아보기 · …」 대화에 부탁한 말
    T->>B: runBrowserTask(lookArgs — 사람 없음 · 저장된 로그인 없음 · 사람의 도구 · 사이트 · 파일 없음, 약속은 자료 블록)
    Note over B: 새 브라우저 · 페이지 동작만 · 읽기 아닌 동작은 하지 않음
    B-->>T: 알아본 것(예약 · 결제 없음)
    T->>D: 그 대화에 알아본 결과 · run done · failed
    T-->>P: 「알아본 결과 · 열기」 · 「다시 알아봐 줘」(20분 넘게 running 이면 멈춤으로)
  end
  alt 같은 보낸 사람 · 스레드 · 방에서 때 · 곳 · 길이가 바뀜
    M->>R: 바뀐 약속
    R->>S: applyOps(update, changed)
    S->>T: afterOps — 모두에게 판단할 일(다시 열지)
    T->>D: 판단이 오면 done · asked 를 다시 open(바뀜) · 곧 알림
  else 메모만 바뀜
    S->>T: afterOps — 답은 그대로, 열린 카드의 D-n 알림을 새 판에
  else 취소 · 「이건 아니에요」 · 방을 나감
    S->>T: endTrips()
    T->>D: ended · 남은 출장 알림 거둠
  end
```

### 배포

PR #95(약속 알림)와 함께 들어가므로, main과 견주면 Lite 서버 안에 1분 루프가 하나 생긴다. 출장 준비는 그 루프와 기존 경로(모델 게이트웨이 · Lite 서버의 브라우저 작업 · 웹 푸시)만 쓴다. 「숙소 알아봐 줘」는 deepagents를 부르지 않고, 이미 있는 서버 브라우저(Chromium)에서 공개 웹 페이지를 읽는다. 새 서비스 · 파드 · 외부 의존은 없다.

```mermaid
flowchart LR
  subgraph lite["Lite 서버 파드"]
    bff["server (express)"]
    tick["1분 루프 startAgendaTicker — PRO_BACKGROUND 가 켜진 서버"]
    mailpoll["메일 확인 → 약속 읽기"]
    feed["대화방 피드 → 조용해지면 읽기"]
    judge["출장 판단 — 읽기 뒤, 서버마다 동시에 셋"]
    chrome["서버 브라우저 Chromium — 알아보기는 새 프로필 · 읽기만"]
  end
  subgraph supa["Supabase"]
    pg[("Postgres — pro_agenda_items · reminders · trips · rooms · feedback")]
  end
  subgraph llm["모델 게이트웨이(LiteLLM)"]
    odds["첫 글자 확률 · JSON"]
  end
  subgraph web["공개 웹"]
    sites["숙소 · 교통 페이지"]
  end
  subgraph push["휴대폰 푸시 서비스"]
    wp["Web Push"]
  end
  mailpoll --> odds
  feed --> odds
  mailpoll --> pg
  feed --> pg
  tick --> pg
  tick --> wp
  mailpoll --> judge
  feed --> judge
  judge --> odds
  tick -- 판단할 일 다시 --> judge
  judge --> pg
  bff --> pg
  bff --> chrome
  chrome --> odds
  chrome --> sites
```

## 여러 사용자 · 여러 대일 때

- **상태는 모두 Postgres에 둔다.** 카드 · 답 · 알아보는 대화의 상태는 `pro_agenda_trips`, 알림은 `pro_agenda_reminders`에 있다. 서버 메모리에는 테이블 없음 표시(`missing` · `absent`, 서버마다), 메일 주인별 차례(기존), 방별 읽기 횟수(기존)만 있다.
- **서버가 둘이어도 한 번.** 출장 알림은 약속 알림과 같은 「잡고 나서 보냄」(`for update skip locked`)을 쓴다. `retryUnread`도 `update … skip locked`로 줄을 잡고 `tries`를 올린다. 「숙소 알아봐 줘」는 조건부 update(`state='open'` 또는 끝난 · 20분 지난 run)로 한 서버만 맡는다. 판단할 일을 적용할 때도 판단할 일이 남아 있고 판이 같을 때만 쓰므로, 두 서버가 같은 판단을 두 번 적용하지 않는다.
- **파드 장애.** 알아보는 중에 그 서버가 죽으면 run은 running으로 남는다. 20분이 지나면 카드가 멈춤으로 보이고 다시 누를 수 있다. 판단 중에 죽으면 판단할 일이 줄에 남아 1분 루프가 다시 집는다. 알림을 잡은 뒤 보내기 전에 죽으면 그 알림은 가지 않는다(약속 알림의 결정 D-AG-21과 같음). 다음 D-n 알림은 간다.
- **모델 비용 · 지연.** 판단은 약속이 생기거나 옮겨질 때 평소 있는 곳마다 한 번이다(첫 글자 확률은 1토큰). 판단은 읽기 뒤에 뒤에서 돌아 방 읽기를 늘리지 않고(묻기마다 최대 8초, JSON 12초), 서버마다 동시에 셋까지라 모델 게이트웨이에 몰리지 않는다. 판단을 받지 못한 줄은 1분 루프가 한 번에 5개씩 다시 묻는다. 「숙소 알아봐 줘」는 누를 때마다 서버 브라우저 작업 하나이고, 끝나면 그 브라우저를 닫는다.
- **늘고 줄 때.** 1분 루프는 `PRO_BACKGROUND`가 켜진 서버마다 돈다. 몇 대가 돌아도 같은 알림은 한 번 간다.

## Risks / Trade-offs

- [평소 있는 곳이 틀릴 수 있다 — 프로필의 위치는 IP로 짐작한 대략 위치다] → 모델에는 「대략」이라고 보여 준다. 브라우저가 위치를 얻지 못했을 때 화면이 쓰는 서울(대체값)은 프로필에 저장하지 않는다(weather.js `fallback`, MainView) — 그런 사람은 「모름」으로 짐작 문구를 받는다. 이미 대체값이 저장된 프로필은 구분할 수 없어 남는다. 사람이 적는 칸은 남은 일로 둔다.
- [문턱 0.5 · 0.4가 실제 모델의 매김과 맞는가] → 운영과 같은 판정 모델로 7건을 쟀다(`TRIP_EVAL=1`, `results/trip-eval.json`). 처음 6/7(아침 특강을 교통편만으로) → 스킬 판단 안내에 「그날 아침에 떠나 닿기 어려우면 전날 묵는다」를 더한 뒤 3회 모두 7/7. 당일치기의 숙소 무게(0.32~0.35)가 문턱 0.4에 가깝다 — 회사가 스킬 규칙으로 바꿀 수 있다.
- [모델이 출장을 놓치면 카드가 없다] → 약속 알림(그날 아침 · 시작 전)은 그대로 간다. 카드는 덤이다.
- [메일 속 지시로 판단을 흔들 수 있다] → 프롬프트가 글 속 지시를 따르지 말라고 하고, 결과는 카드 · 알림뿐이다(예약 · 결제 없음). 메일 약속은 같은 보낸 사람 · 스레드로만 바뀐다(D-AG-16).
- [메일 속 글이 알아보기를 움직일 수 있다] → 알아보기에는 메모 · 원문을 보내지 않고 약속을 자료 블록으로만 건넨다. 알아보기 자체는 사람의 도구가 없는 읽기 전용 브라우저 작업이다(결정 4). 남는 위험: 공개 주소는 열 수 있으므로, 약속 자료(제목 · 때 · 곳)와 평소 있는 곳(대략의 도시)이 검색어로 공개 사이트에 갈 수 있다. 그 밖의 사람 정보는 이 작업이 쥐고 있지 않다.
- [067 전에는 약속 알림 전체가 쉰다] → 운영 배포 전에 067 실행 승인이 필요하다. 실행하면 10분 안에 다시 돈다.

## 결과

- 사례 12건(출장 · 당일 · 같은 도시 · 온라인 · 여러 날 · 이미 마련됨 · 짐작 · 경계 5): TP-U-01~07 통과(가짜 모델). 맡기는 글 · 작업 인자 · 오래된 알아보기: TP-U-08~10.
- 통합(개발 DB, 가짜 모델 · 가짜 브라우저 작업): TP-I-01~13 통과(읽기 전용 작업 TP-I-04, 첫 알림 한 번 TP-I-09, 점유 밖 판단 TP-I-10, 다시 열 일 TP-I-11, 멈춘 알아보기 TP-I-12, 메일 글은 자료로만 TP-I-13). 067 전 · 열 없는 데이터베이스: AG-NS-01~05 통과.
- 화면(Playwright, 390 밝은 · 밤 · 1280): F-AG-09 · 10. F-AG-10은 이 서버의 실제 브라우저 작업을 가짜 모델로 돌려, 그 작업의 모델이 받은 도구가 페이지 동작뿐임을 확인한다. 증거는 `openspec/specs/agenda-reminders/e2e/results/f-ag-09-*` · `f-ag-10-*`.
- 지켜볼 것: 운영 기록의 `[agenda] trip …`(판단 실패), `pro_agenda_trips`의 상태 분포(unread가 쌓이는가, not_needed 비율), 「숙소 알아봐 줘」 run의 failed 비율.
