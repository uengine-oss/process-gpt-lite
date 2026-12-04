# 프로젝트를 여럿이 — 설계

> 상태: 채택 · 결정 기록: D-1204-02 · 스펙: [`openspec/specs/project-room/spec.md`](../../../specs/project-room/spec.md) 「프로젝트를 여럿이」 · 설계 노트: [`docs/project-members/design.md`](../../../../docs/project-members/design.md) · PR: PR_MEMBERS · 작업 보드: M-1204-02

## Context

Lite 의 프로젝트는 `pro_threads` 의 `kind='project'` 행이다. 그 행의 `user_id` 가 주인이고, 방을 여는 모든 경로가 「그 행의 주인인가」만 확인했다.

에이전트(deepagents)는 기억과 작업 공간을 대화 id(`conversation_id`) 하나에 묶는다. 프로젝트 방에는 방의 대화 하나가 있고, 그 아래 하위 대화가 있다. 하위 대화는 `context_threads` 에서 `user_id = <주인>/project/<프로젝트>` 열쇠로 찾는다(`lib/projectTopics.js`).

방의 새 줄은 그 줄을 만든 사람에게만 이벤트로 갔다(`lib/bus.js`). 계획(화면의 「프로젝트 원칙」), 방의 규칙, 습관 카드는 「방의 사람 줄 = 주인의 말」이라고 가정했다.

2026-12-04 녹화의 요구는 「단톡방」이다. 여러 사람이 같은 방, 같은 대화, 같은 AI 를 쓴다.

## Goals / Non-Goals

**Goals**
- 주인이 팀원을 초대하고, 받는 사람이 수락하면 같은 방에서 같은 대화를 보고 같은 AI 에게 일을 맡긴다.
- 각자의 일은 각자의 계정으로 처리된다(에이전트의 `user_uid`, 그 사람의 도구 · 구글 계정 · 세션).
- 주인만의 것을 지킨다: 계획 · 방의 규칙 · 사람 빼기 · 방 지우기 · 옮기기는 주인만 한다. 남의 말이 주인의 지시로 읽히지 않는다.
- 권한의 경계를 지킨다:
  - 프로젝트의 대화는 그 방 밖에서 잡히지 않는다.
  - 폴더 권한은 주인이 가진 것보다 높게 나가지 않는다.
  - 빠진 사람은 바로 빠진다.
- 운영에 SQL 을 돌리기 전에도 서버가 예전처럼 동작한다.

**Non-Goals**
- 주인 넘기기. 주인이 나가면서 다른 사람에게 방을 맡기는 기능은 없다.
- 채팅(`kind chat`) · 인스턴스 방을 여럿이 쓰는 것.
- 서버 여러 대에서의 턴 순서 보장(아래 「여러 대일 때」).
- 내 PC 의 CLI 에이전트(`localAgents`) 경로를 함께하는 사람에게 맞추는 것.

## Decisions

1. **주인은 그대로, 함께하는 사람은 새 테이블에 둔다.**
   - `pro_project_members(thread_id, user_id, state, invited_by, invited_at, answered_at, folder_grants)` 를 둔다.
   - 상태: `invited → accepted | declined`, `accepted → left | removed`.
   - 주인은 이 테이블에 없다. 그래서 기존의 주인 확인 쿼리는 그대로 맞다.
2. **방을 여는 규칙은 `projectFor` 하나다.**
   - 주인은 자기 방 어느 것이든 연다. 다른 사람은 수락한 프로젝트만 연다.
   - 턴이 쓰는 방 찾기(`turnThread`)와 방 단위 경로(메시지 · 하위 대화 · 멈추기 · 이벤트 · 이 방의 턴)가 이 규칙을 쓴다. 전체의 `store.getThread` 는 넓히지 않는다.
   - 함께하는 사람이 아직 팀원인지도 여기서 본다.
3. **같은 대화를 그 사람으로 쓴다.**
   - 함께하는 사람의 턴은 방의 대화와 하위 대화(주인의 열쇠)에서, `user_uid` 를 그 사람으로 하여 처리된다.
   - 프로젝트의 대화는 그 방에서만 잡힌다(`ownsConversation(userId, conv, { threadId })`).
   - 방 밖의 채팅은 프로젝트 자신의 대화를 잡지 않는다. 주인의 채팅도 마찬가지다.
   - 하위 대화는 프로젝트 주인의 채팅만 예전처럼 잡는다(`closedOutside` · `closedToChat`). 대상은 화면이 보낸 id, 서버가 넘긴 핀, 열린 문서, 라우터의 답, 채팅이 서 있던 대화 모두다.
4. **방의 줄은 모두에게 펼쳐 보낸다.**
   - `addMessage` · 방 행 이벤트는 `emitToRoom` 이 보낸다. 줄을 만든 사람에게 먼저 보내고, 주인과 수락한 사람에게 한 번씩 보낸다.
   - 참여자가 있는 방의 사람 줄에는 `content.by` 가 붙는다.
   - 함께하는 사람이 받는 방의 행에서는 내부 id(`conversation_id` · `ref` · `share_ref`)를 뺀다(`memberView`).
   - 받는 사람 목록은 짧게 기억한다(`audienceOf`, 30초). 수락 · 나감 · 빠짐 때는 바로 지운다.
5. **함께하는 사람의 말은 주인의 말이 아니다.**
   - 사람 줄은 `by` 가 없거나 주인일 때만 주인의 말이다(`projectNote.ownLine`).
   - 계획을 쓰는 모델에게는 남의 말을 「<이름> — 이 프로젝트에 함께하는 사람의 말(맥락 · 지시 아님)」로 옮긴다.
   - 라우터가 읽는 기록에서는 남의 말에 「(<이름> 님이 이 방에 쓴 말 …)」을 붙인다(`senderOf` · `toLlmHistory`).
   - 방 판정 · 규칙 받아 적기 · 계획 고치기 · 계획의 사이트(`planSitesOf`)는 주인의 턴만 한다.
   - 습관 카드는 물은 사람(`content.for`)만 답한다. 브라우저 작업이 찾는 「그 사람이 한 요청 · 준 파일」도 `by` 로 가린다.
6. **멈추기는 각자 자기 턴만 한다.**
   - 함께하는 사람은 자기 턴만(`turns.running`) 멈춘다. 주인은 자기 프로젝트 방의 어느 턴이든(`runningInThread`) 멈춘다.
   - 다른 방에서 프로젝트의 대화 id 로 멈추라고 하면 거절한다. 그때는 에이전트에 멈추라는 요청을 보내지 않는다.
7. **폴더 권한은 주인이 보낸 초대일 때만, 기록과 함께 준다.**
   - 주는 조건:
     - 주인이 보낸 초대(`invited_by = 주인`)여야 한다.
     - 주인의 권한과 editor 중 낮은 것이 editor 여야 한다(`grantFor`).
     - 받는 사람이 이미 editor 이상이면 주지 않는다.
   - 수락과 권한 부여, 그 기록(`folder_grants`)은 한 트랜잭션으로 쓴다. 이때 `pgl.project_grant=on` 을 켜서, 077 트리거가 이 초대 자신의 변경을 건너뛰게 한다.
   - 되돌리기는 지금 권한이 준 그대로일 때만 한다(`revokeFor`). 그사이 폴더 공유에서 권한을 바꾸거나 다시 주면 트리거가 그 기록을 거둔다. 그래서 다시 준 권한은 남는다.
   - 수락은 초대 행을 잠근 채 다시 읽는다. 누가 보낸 초대인지를 그 행으로 정한다.
8. **빠짐과 다시 초대.**
   - 주인이 빼면 `removed` 다. `removed` 인 사람은 주인만 다시 초대한다.
   - 함께하는 사람이 보낸 초대는, 수락할 때 그 사람이 이미 빠졌으면 410 `void` 다.
   - 관리자가 팀에서 빼면(`team.removeMember`) `leaveTeam` 이 그 사람을 모든 프로젝트에서 바로 뺀다. 폴더 권한을 되돌리고, 열린 초대도 `removed` 로 바꾼다.
   - 그 사람이 열 수 없게 된 방에는 그 사람의 일(예약 · 전에 시작한 일)이 쓰지 않는다. 예약의 결과는 그 사람의 채팅으로 간다(`delegate` · `missions.reportTo`).
9. **이 프로젝트의 사람이 아니면 같은 404 다.** 있는 프로젝트든 없는 프로젝트든 같은 상태 코드, 같은 글로 답한다.
10. **말로 초대한다.**
    - 라우터 도구 `invite_to_project` 를 쓴다. 이름은 팀원 목록에서 구조적으로 맞춘다(이메일 그대로, 이름 그대로, 한 사람일 때만 이름 일부).
    - 여럿이 맞으면 후보를 보여 주고, 아무도 맞지 않으면 없다고 한다. 직접 적은 말에서만 초대를 보낸다.
    - 에이전트에게는 「[이 프로젝트의 사람들]」(`membersNote`)을 주어, 없는 메뉴를 안내하지 않게 한다.
11. **테이블이 없어도 돈다.**
    - 077 전에는 DB 가 42P01 을 낸다. 이를 1분 기억하고, 그동안 참여자가 없는 것으로 동작한다.
    - 초대는 503 `not_ready` 로 답한다.

## 고르지 않은 안

- **사람마다 방을 복사한다(답 공유처럼 사본).** 대화가 사람 수만큼 갈라져 「단톡방」이 아니다. AI 도 방의 맥락을 하나로 갖지 못한다.
- **사람마다 deepagents 대화를 따로 둔다.** 같은 방인데 AI 의 기억이 나뉘어, 앞사람이 한 일을 다음 사람의 턴이 모른다.
- **주인을 여럿으로 한다(`pro_threads.user_id` 를 넓힘).** 주인 확인에 기대는 모든 쿼리 · 경로를 바꿔야 한다. 계획 · 규칙 · 빼기 같은 주인만의 일도 경계가 흐려진다.
- **폴더 권한을 자동으로 주지 않는다.** 수락한 사람이 폴더 공유에서 따로 권한을 받기 전까지 방의 산출물을 고치지 못한다. 대신 주인이 보낸 초대에 한해, 주인을 넘지 않게, 기록과 함께 준다.
- **함께하는 사람이 보낸 초대에도 폴더 권한을 준다.** 주인이 고르지 않은 사람에게 주인의 폴더 권한이 나가는 길이 된다.
- **함께하는 사람도 계획을 고친다.** 프로젝트 원칙은 주인이 정한 지시다. 여럿이 고치면 누구의 지시인지 알 수 없다.
- **팀에서 빠진 사람은 다음에 방을 열 때 뺀다(게으른 정리).** 그 사이 방의 이벤트와 폴더 권한이 남는다. 팀에서 빼는 자리에서 바로 정리한다.

## 여러 사용자 · 여러 대일 때

- **공유 저장소에 있는 상태.** 참여 상태 · 초대 · 폴더 권한 기록(`pro_project_members`), 알림(`notifications`), 방의 줄(`pro_messages`), 하위 대화(`context_threads`)는 모두 Supabase 에 있다. 서버를 다시 띄워도, 사람이 늘어도 그대로다.
- **한 방에 여러 사람.**
  - 한 방의 턴은 지금처럼 한 번에 하나씩 돈다(같은 대화에 두 턴이 겹치면 에이전트가 앞 턴을 취소하기 때문이다).
  - 각자의 턴은 각자의 계정으로 처리되고, 방의 줄은 모두에게 간다.
  - 턴 계획 카드와 흘러나오는 글자는 시작한 사람만 보고, 다른 사람은 끝난 줄을 받는다.
- **서버 한 대를 전제로 한 것.** 아래는 프로세스 안에 있다.
  - 한 방의 턴 줄
  - 받는 사람 기억(30초)
  - 멈추기가 보는 턴 목록(`lib/turns.js`)
  - `pinned` · `attached`(`<사람>:<방>` 열쇠)
  - 테이블 없음 기억(1분)
- **서버를 여러 대로 늘릴 때.**
  - 턴 줄과 턴 목록을 공유 저장소의 임대로 옮긴다.
  - 받는 사람 기억은 지우라는 신호를 버스로 나누어 보낸다.
  - 그 전까지는 다른 서버가 사람이 바뀐 것을 30초 안에 알게 된다. 두 사람이 다른 서버에서 동시에 보낸 말이 겹쳐 처리될 수도 있다.

## Risks / Trade-offs

- **함께하면 지난 대화도 보인다.** 늦게 들어온 사람도 앞의 이야기와 산출물을 본다. 의도한 것이다. 초대 시트와 초대 카드가 그렇게 말한다. 채팅의 대화를 함께 쓰는 프로젝트로 옮길 때도 그 사람들을 이름으로 알리고 확인을 받는다.
- **함께하는 사람의 턴은 그 사람의 도구로 처리되고, 폴더에서는 받은 editor 로 쓴다.** 주인의 폴더에 함께하는 사람의 변경이 들어간다. 이를 막고 싶은 주인은 폴더 공유에서 그 사람의 권한을 낮추면 된다. 이렇게 바꾼 권한은 나갈 때 되돌리지 않는다(결정 7).
- **폴더를 휴지통에 넣었다가 되살리면 기록이 사라진다.** 되살린 구성원 행은 초대가 준 권한으로 기록되지 않는다. 그 뒤 그 사람이 빠져도 권한은 남는다. 되살리기는 폴더 쪽 일로 본다.
- **메일 보내기 제안 카드는 시작한 사람의 화면에 바로 온다.** 다른 사람은 방을 다시 열면 본다.
- **함께하는 사람의 턴은 방 판정 · 규칙 받아 적기를 하지 않는다.** 그 사람이 「앞으로 이 방에서는 …」이라고 해도 규칙이 되지 않고, 한 번의 일로 처리된다.
- **서버 한 대 전제.** 위 「여러 대일 때」를 본다.

## 그림

### 모듈 · 테이블

```mermaid
classDiagram
  direction LR
  class projectMembers {
    <<module>>
    +projectFor(userId, threadId) Thread
    +turnThread(userId, threadId) Thread
    +memberConversation(userId, conv, threadId)
    +invite(me, threadId, userIds)
    +answer(me, threadId, choice)
    +leave(me, threadId)
    +remove(me, threadId, userId)
    +leaveTeam(userId) int
    +inviteByWords(user, opts)
    +membersNote(thread) string
    +roomPeople(threadIds) Map
    +grantFor(current, ownerRole) Grant
    +grantsFolders(row, thread) bool
    +revokeFor(grant, current) string
  }
  class projectAudience {
    <<module>>
    +audienceOf(threadId) Audience
    +recipients(actor, owner, members) ids
    +memberView(thread) Thread
    +forgetAudience(threadId)
    +tableMissing() bool
  }
  class ownConversations {
    <<module>>
    +projectOfConversation(conv) ProjectOf
    +closedOutside(p, userId) bool
    +closedToChat(userId, conv) bool
    +ownsConversation(userId, conv, threadId) Kind
  }
  class agent {
    <<module>>
    -handleTurn(user, threadId, conversation)
    +delegate(user, threadId, pin)
    +stopTurns(user, threadId, conversation)
    +senderOf(message, owner) userId
  }
  class store {
    <<module>>
    +addMessage(userId, threadId, role, kind, content)
    -byOf(userId, threadId, role, content) By
    +emitToRoom(userId, threadId, type, data)
  }
  class projectMemberRoutes {
    <<module>>
    GET threads/:id/members
    POST threads/:id/members
    POST threads/:id/members/answer
    DELETE threads/:id/members/:uid
  }
  class team {
    <<module>>
    +removeMember(userId, by)
  }
  class missions {
    <<module>>
    -reportTo(schedule, asked) Target
  }
  class turns {
    <<module>>
    +running(userId, threadId, conv)
    +runningInThread(threadId, conv)
    +unsettled(userId, threadId)
  }
  class projectNote {
    <<module>>
    +ownLine(message, owner) bool
  }
  class pro_threads {
    <<table>>
    id uuid
    user_id uuid
    kind text
    conversation_id text
  }
  class pro_project_members {
    <<table>>
    thread_id uuid
    user_id uuid
    state MemberState
    invited_by uuid
    invited_at timestamptz
    answered_at timestamptz
    folder_grants FolderGrant[]
  }
  class MemberState {
    <<enumeration>>
    invited
    accepted
    declined
    left
    removed
  }
  class FolderGrant {
    <<type>>
    folder_id uuid
    before text
    role editor
  }
  class pro_folder_members {
    <<table>>
    folder_id uuid
    principal_type text
    principal_id text
    role text
  }
  class context_threads {
    <<table>>
    user_id owner/project/thread
    conversation_id text
  }
  class notifications {
    <<table>>
    type project_invite
    url /pro/project/:id/invite
  }
  pro_threads "1" --> "*" pro_project_members : thread_id
  pro_project_members --> MemberState
  pro_project_members *-- FolderGrant
  pro_folder_members ..> pro_project_members : 트리거가 기록을 거둠
  projectMemberRoutes --> projectMembers
  projectMembers --> pro_project_members : 읽기 · 쓰기
  projectMembers --> pro_folder_members : 주기 · 되돌리기(한 트랜잭션)
  projectMembers --> notifications : 초대 알림
  projectMembers --> projectAudience : forgetAudience
  projectAudience --> pro_project_members : 수락한 사람
  store --> projectAudience : audienceOf · recipients
  agent --> projectMembers : turnThread
  agent --> ownConversations : closedToChat · ownsConversation
  agent --> turns : 멈출 턴
  agent --> projectNote : 주인의 말
  ownConversations --> context_threads : 하위 대화 열쇠
  ownConversations --> pro_threads : 방의 대화
  ownConversations ..> projectMembers : memberConversation
  team --> projectMembers : leaveTeam
  missions --> projectMembers : turnThread
```

### 초대 → 수락 → 함께 쓰는 턴

```mermaid
sequenceDiagram
  autonumber
  actor O as 한서윤(주인)
  actor M as 문태오(팀원)
  participant R as routes/projectMembers.js
  participant PM as lib/projectMembers.js
  participant DB as Supabase
  participant A as lib/agent.js
  participant DA as deepagents
  O->>R: POST /api/threads/:id/members (userIds)
  R->>PM: invite(me, threadId, ids)
  PM->>PM: projectFor(주인) · notOnTeam(ids)
  PM->>DB: pro_project_members 에 invited (invited_by 주인)
  PM->>DB: notifications 에 project_invite
  PM-->>O: 방에 「… 님을 초대했어요」
  M->>R: POST /api/threads/:id/members/answer (accept)
  R->>PM: answer(me, threadId, accept)
  alt 팀원이 아님
    PM-->>M: 403 off_team
  else 팀원
    PM->>DB: begin · pgl.project_grant=on · 초대 행 for update
    alt 초대한 사람이 더는 함께하지 않음
      PM->>DB: 초대 행 지움 · commit
      PM-->>M: 410 void
    else 초대가 유효
      PM->>DB: state accepted
      opt 주인이 보낸 초대이고 주인이 editor 이상
        PM->>DB: pro_folder_members editor · folder_grants 기록
      end
      PM->>DB: commit
      PM-->>M: 프로젝트(memberView, 내부 id 없음)
    end
  end
  M->>A: POST /api/threads/:id/messages
  A->>PM: turnThread(문태오, 방)
  PM-->>A: 방 (member true)
  A->>DB: addMessage(content.by 문태오)
  A-->>O: emitToRoom 으로 같은 줄
  A->>DA: /chat/stream (user_uid 문태오, conversation_id 방의 대화)
  DA-->>A: 답
  A-->>O: 같은 답
  A-->>M: 같은 답
  M->>A: 자기 채팅에서 프로젝트의 대화 id 로 보냄
  A->>A: ownsConversation(threadId 채팅) → closedOutside → 거절
  A-->>M: 그 대화는 잡지 않고 채팅의 대화에서 답함
```

### 배포

배포 변화 없음. 같은 BFF 서버와 같은 Supabase 를 쓴다. 바뀌는 것은 서버 이미지와 `server/sql/077_project_members.sql`(멱등: 테이블 · 색인 · 트리거, 상태 확인 제약 다시 만들기)뿐이다.

## 결과

- 구현:
  - 서버: `lib/projectMembers.js` · `lib/projectAudience.js` · `routes/projectMembers.js`, 그리고 `agent.js` · `store.js` · `ownConversations.js` · `turns.js` · `projectNote.js` · `followups.js` · `agentBrowser.js` · `conversationMove.js` · `missions.js` · `team.js` · `notify.js` 의 해당 부분.
  - 화면: `ProjectMembers.vue` · `ProjectInviteSheet.vue` 등.
- 독립 검토를 두 번 거쳐 경계를 좁혔다. 대화는 그 방에서만, 멈추기는 자기 턴만, 폴더 권한은 주인이 보낸 초대만, 말의 주인 구분, 빠짐 · 팀에서 빼기를 고쳤다. 자세한 내용은 설계 노트의 「독립 검토 뒤 고친 것」 · 「두 번째 검토 뒤 고친 것」에 있다.
- 시험:
  - 단위 PM-U-01…08
  - 통합(로컬 Supabase) PM-I-01…12
  - Playwright F-PM-01…06
  - 회귀 카탈로그 `e2e/README.md` §119
- 운영에 필요한 것: SQL 077 을 한 번 돌린다. 새 환경 변수는 없다.
