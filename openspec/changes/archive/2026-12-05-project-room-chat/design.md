# 프로젝트 대화방 · 사람 목록은 「산출물 · 원칙」 안에 — 설계

> 상태: 채택 · 결정 기록: D-1204-02(재작업 1 — 아래 결정 2 · 5는 위임 판단) · 스펙: [`openspec/specs/project-room/spec.md`](../../../specs/project-room/spec.md) 「프로젝트 대화방」 · 「프로젝트의 사람들은 「산출물 · 원칙」 안에」 · 설계 노트: [`docs/project-members/design.md`](../../../../docs/project-members/design.md) 2026-12-05 절 · PR: uengine-oss/process-gpt-lite#216 · 작업 보드: M-1204-02

## Context

PR #216으로 프로젝트를 여럿이 쓸 수 있게 됐다. 주인과 수락한 사람은 같은 프로젝트 방에서 같은 AI에게 일을 맡긴다(`pro_project_members`, `lib/projectMembers.js`). 이 방은 사람과 AI가 일하는 곳이다. 사람들끼리 이야기하려면 메신저에서 단체방을 따로 만들어야 했다. 그 단체방은 프로젝트와 연결되어 있지 않았다: 프로젝트에 사람이 들어와도 단체방에는 없고, 나가도 단체방에 남았다.

메신저는 이미 Process GPT의 `chat_rooms` · `chats`를 계승해 쓰고 있다(`lib/team/messenger.js`): 1:1(`context.pgpt.kind = 'direct'`) · 단체방(`'group'`), 참여자는 `chat_rooms.participants`, 읽음은 `pro_chat_reads`, 실시간 전달은 `pushRow` · 방 피드(`pro_chats` 알림)를 사용한다. 반응 · 「@AI」 · 회의 · 파일 공유 · 받아쓰기도 이 방을 기반으로 동작한다.

검토자의 말: 「메신저를 프로젝트가 선택된 상태에서 누르면 프로젝트 대화방탭이 있어서 단톡이 가능한」 · 「참여자 목록은 산출물.원칙 아이콘 내에 같이 보이는게 좋겠고」.

## Goals / Non-Goals

**Goals**
- 프로젝트가 화면에 있을 때 메신저에 그 프로젝트의 단체방이 표시되고, 바로 열린다.
- 그 방의 사람은 언제나 프로젝트의 사람(주인 · 수락한 사람)과 같다. 들어오면 방에도 들어오고, 빠지면 방에서도 빠진다.
- 메신저의 기능(읽음 · 반응 · @AI · 회의 · 파일)을 새로 만들지 않고 그대로 쓴다.
- 사람 목록 · 초대 · 안내 문구를 「산출물 · 원칙」 상자 안으로 옮기고, 초대 · 수락 · 말로 초대는 그대로 동작하게 한다.

**Non-Goals**
- 프로젝트 방(AI와 일하는 곳)과 메신저 대화방을 하나로 합치기.
- 초대만 받은 사람(수락 전)을 대화방에 넣기.
- 대화방에 사람이 들어오거나 나갈 때 방 안에 시스템 메시지를 남기기(프로젝트 방에는 이미 「… 님이 참여했어요」가 남는다).

## Decisions

1. **프로젝트 대화방은 메신저의 대화방 하나다 — 새 테이블 없이 `chat_rooms`의 `context.pgpt`에 프로젝트를 기록한다.**
   - `context.pgpt = {kind: 'project', project: <pro_threads id>, assist: true}`, 이름은 프로젝트 제목이다. 메신저의 모든 기능이 이 방에서 그대로 동작한다. Process GPT 화면에서도 같은 방이 열린다.
   - 프로젝트 하나에 방 하나: 회사 · 종류 · 프로젝트로 찾고, 방 생성과 참여자 맞추기는 프로젝트마다 advisory lock(`pg_advisory_xact_lock`)을 건 하나의 트랜잭션에서 처리한다. 서버 여러 대가 동시에 참여자를 맞춰도 방은 하나다(PM-I-23).
   - **고르지 않은 안:** `pro_project_rooms(thread_id, room_id)` 연결 테이블 — 운영 SQL이 하나 더 생기고(077이 막 적용됐다), `chat_rooms` 행과 연결 행이 어긋날 수 있다. `chat_rooms.context`는 이미 메신저가 종류(`direct_key` 등)를 기록하는 곳이다.
   - **고르지 않은 안:** 프로젝트 방(`pro_messages`)을 메신저 탭에 그대로 보여 주기 — AI 턴 · 계획 카드 · 브라우저 작업이 섞인 방이라 「단톡」이 아니고, 메신저의 읽음 · 반응 · 회의를 다시 만들어야 한다.

2. **방의 사람 = 프로젝트의 사람. 사람이 바뀔 때마다, 그리고 방을 열 때마다 맞춘다(위임 판단).**
   - 사람: 주인과 이 회사 팀원인 수락한 사람(`projectAudience.MEMBERS_SQL` — 방의 새 메시지를 받는 사람과 같은 규칙). 주인이 팀에서 빠지면 주인 혼자만 남는다.
   - `projectMembers.tellRoom`(초대 · 수락 · 거절 · 나가기 · 빼기 · 팀에서 빠짐 · 주인이 팀에서 빠짐 등 사람이 바뀌는 모든 곳에서 이미 호출)이 `projectRoom.sync`를 호출한다. 메신저의 「프로젝트 대화방」 탭이 방을 조회할 때(`GET /threads/:id/room`)도 참여자를 맞춘다.
   - 맞추기: 들어온 사람은 Process GPT 형식의 참여자로 뒤에 추가하고, 나간 사람은 빼며, 에이전트 · System 줄은 그대로 둔다(PM-U-09). 이름은 프로젝트 제목으로 변경. 변경 사항이 있으면 방의 사람들에게 `team` `room` 이벤트를, 빠진 사람에게는 `gone`을 보낸다.
   - 언제 만드나: 주인 외에 한 사람이 수락했을 때. 혼자인 프로젝트에는 만들지 않는다(빈 방이 메신저 목록을 채우지 않도록). 모두 나가면 방에는 주인 혼자 남고 목록에서는 보이지 않는다(메신저 목록에는 두 사람 이상인 방만 표시). 다시 들어오면 같은 방으로 들어오며 지난 대화도 보인다 — 프로젝트 방에 늦게 들어온 사람이 지난 대화를 보는 것과 같다.
   - **고르지 않은 안:** 탭을 열 때만 맞추기 — 빠진 사람이 탭을 열지 않으면 계속 방에 남아 새 메시지를 받는다.
   - **고르지 않은 안:** 수락 전인 사람(초대만 받은 사람)도 넣기 — 수락 전에는 프로젝트를 열 수 없는데 대화방에서는 이야기가 오가게 된다.

3. **메신저는 프로젝트 대화방을 열 때 프로젝트 접근 권한도 확인한다.**
   - `messenger.memberThread`는 참여자인지 확인한 뒤, 종류가 `project`이면 `projectMembers.projectFor`로 그 프로젝트를 열 수 있는지 확인한다. 참여자 맞추기가 실패했거나 변경 사항이 아직 전달되지 않은 서버에서도 프로젝트에서 빠진 사람은 대화방을 읽거나 쓰지 못한다(PM-I-23 — 참여자 칸에 다시 넣어도 404).
   - 목록(`listThreads`)에서는 이 확인을 하지 않는다 — 새 메시지마다 다시 읽는 목록이라 비용이 크다. 참여자를 맞추기 전에는 잠깐 목록에 남을 수 있지만 열 수 없다.

4. **사람은 프로젝트를 통해 들어온다 — 대화방의 「초대」는 프로젝트 초대, 이름은 프로젝트 이름.**
   - 메신저의 단체방 초대(`invite`)와 이름 바꾸기(`rename`)는 종류가 `project`이면 400으로 거절한다. 화면의 「초대」는 프로젝트의 사람 선택 화면(`ProjectInviteSheet`)을 연다. 대화방 설정에서는 이름이 프로젝트를 따른다고 안내한다.
   - 목록의 이름은 현재 프로젝트 제목으로 읽는다(프로젝트 이름을 바꾸면 바로 반영). 방 행의 이름은 다음에 참여자를 맞출 때 반영된다.
   - **고르지 않은 안:** 메신저에서 사람을 추가하면 프로젝트에도 추가하기 — 수락 없이 프로젝트와 폴더 권한이 생긴다(#216 결정 7의 수락 · 기록과 어긋남).

5. **탭은 화면에 프로젝트가 있을 때만 표시하고, 방이 있을 때만 자동으로 연다(위임 판단).**
   - 「프로젝트 대화방」 칩은 프로젝트 방(하위 주제 포함)이 화면에 있을 때 맨 앞에 있다. 프로젝트를 떠나면 사라지고 「전체」로 돌아간다(`src/projectRoomTab.js`, PM-U-10).
   - 위쪽의 「메시지」(방을 고르지 않고 연다)는 그 프로젝트에 방이 있으면 이 칩을 선택한 상태로 방을 연다. 혼자 쓰는 프로젝트에서는 예전처럼 연다 — 빈 탭으로 열지 않는다. 알림 · 공유 카드처럼 방을 골라 열면 그 방으로 이동한다.
   - 휴대폰에는 위쪽에 「메시지」 단추가 없으므로, 「산출물 · 원칙」 › 「사람」의 「대화방」을 누르면 같은 탭이 열린다.

6. **사람 목록은 「산출물 · 원칙」 상자 안에 — 프로젝트 방에는 파일이 없어도 상자가 있다.**
   - `ProjectMembers.vue`를 방 위의 줄에서 상자 안의 「사람」 영역으로 바꿨다: 얼굴 다섯 + 「+N」, 이름 · 「수락 전 N」, 「초대」, (수락한 사람이 있으면) 「대화방」, 방 사람 모두가 볼 수 있는 내용에 대한 안내. 넓은 화면에서는 오른쪽 목록(`ArtifactList`), 좁은 화면에서는 더미를 펼친 상자(`ArtifactStack`)에 표시.
   - 파일이 없는 프로젝트 방에도 상자가 있어야 사람을 찾을 수 있다: `artifactLayout`에 `room`을 추가해 프로젝트 방이면 파일 수와 상관없이 목록 · 더미를 표시한다. 파일이 없으면 더미 이름은 「원칙 · 사람」이다(PM-U-11). 문서를 열면 예전처럼 문서를 우선 표시한다.
   - 에이전트 안내(`membersNote`)와 말로 초대하기에 실패했을 때의 안내에서 「프로젝트 위의 「초대」」를 「프로젝트 방에서 「산출물 · 원칙」을 펼치면 나오는 「사람」의 「초대」」로 바꾸고, 사람끼리 이야기하는 곳(「프로젝트 대화방」)을 추가했다.
   - **고르지 않은 안:** 방 위의 얼굴 줄을 남기고 상자에도 표시하기 — 검토자는 상자 안을 원했고, 같은 목록이 두 곳에 있으면 휴대폰에서 방 위 공간이 좁아진다.

## 사용자와 서버가 여럿일 때

- **상태는 공유 저장소에.** 대화방 행(`chat_rooms`), 메시지(`chats`), 읽음(`pro_chat_reads`), 프로젝트의 사람(`pro_project_members`)은 모두 Supabase에 있다. 서버 메모리에 두는 것은 없다.
- **한 프로젝트, 한 방.** 방 생성과 참여자 맞추기는 프로젝트마다 advisory lock을 건 트랜잭션에서 처리하므로, 서버 여러 대가 동시에 수락 · 나가기를 처리해도 방은 하나이고 참여자는 최종 상태로 맞춰진다.
- **다른 서버에서 사람이 바뀔 때.** 참여자 맞추기는 사람을 변경한 서버에서 이루어진다. 실시간 이벤트(`team` `room`)는 그 서버의 연결로만 전달되므로, 다른 서버에 연결된 화면은 다음에 목록을 읽을 때 갱신된다. 접근은 결정 3에 따라 차단한다.
- **사람이 많을 때.** 메신저 단체방에는 인원 한도가 없다. 참여자를 맞출 때는 변경된 사람만 `users`에서 읽는다.

## Risks / Trade-offs

- [참여자 맞추기에 실패하면 대화방 참여자가 잠깐 어긋난다] → 실패 시 경고만 남기고 프로젝트 작업(수락 · 나가기)은 그대로 완료한다. 다음에 사람이 바뀌거나 탭을 열 때 다시 맞춘다. 그동안 빠진 사람은 결정 3에 따라 방을 열 수 없다.
- [프로젝트 방의 「참여했어요」는 대화방에 없다] → 대화방의 사람 목록(머리 · 목록)에서 확인할 수 있다. 대화방에 시스템 메시지를 쓰면 Process GPT의 채팅 트리거가 사람마다 홈 카드를 만든다.
- [대화방의 「@AI」는 메신저의 AI다] → 프로젝트의 AI(같은 대화 · 원칙)에게 일을 맡기는 곳은 프로젝트 방이다. 탭 안내 글과 스펙에 둘이 다르다고 명시했다.
- [파일이 없는 프로젝트 방에도 더미가 있다] → 넓은 화면에서는 오른쪽 목록이 공간을 차지한다. 사람 · 원칙을 언제나 찾을 수 있게 하려는 것이다.

## 그림

### 모듈 · 테이블

```mermaid
classDiagram
  direction LR
  class projectRoom {
    <<module>>
    +sync(threadId, create) Synced
    +roomFor(me, threadId) RoomView
    +peopleOf(thread) ids
    +plan(participants, want, split) Plan
    +roomName(thread) string
  }
  class projectMembers {
    <<module>>
    +projectFor(userId, threadId) Thread
    +invite(me, threadId, userIds)
    +answer(me, threadId, choice)
    +leave(me, threadId)
    +remove(me, threadId, userId)
    +leaveTeam(userId)
    -tellRoom(threadId, type, data)
    +membersNote(thread) string
  }
  class projectAudience {
    <<module>>
    +MEMBERS_SQL
    +audienceOf(threadId) Audience
  }
  class messenger {
    <<module>>
    +memberThread(me, roomId) Room
    +listThreads(me) Room[]
    +messages(me, roomId)
    +post(me, roomId, msg)
    +invite(me, roomId, ids)
    +rename(me, roomId, name)
    +users(ids)
    +participant(user)
  }
  class projectMemberRoutes {
    <<module>>
    GET threads/:id/members
    GET threads/:id/room
  }
  class chat_rooms {
    <<table>>
    id
    participants jsonb
    name
    context.pgpt.kind = project
    context.pgpt.project
    tenant_id
  }
  class pro_project_members {
    <<table>>
    thread_id
    user_id
    state
    tenant_id
  }
  class projectRoomTab {
    <<module>>
    +projectOnScreen(app) id
    +chipsFor(chips, projectId)
    +filterFor(filter, projectId)
    +opensProject(threadId, projectId, room) bool
  }
  class teamStore {
    <<module>>
    +openMessenger(threadId)
    +openProjectRoom(projectId)
    +loadProjectRoom(projectId)
  }
  class ProjectMembersVue {
    <<component>>
    faces · 초대 · 대화방
  }
  class ArtifactBox {
    <<component>>
    ArtifactList · ArtifactStack
  }
  projectMembers --> projectRoom : tellRoom → sync
  projectRoom --> projectAudience : MEMBERS_SQL
  projectRoom --> messenger : users · participant · membersOf
  projectRoom --> chat_rooms : lock · insert · update
  projectRoom --> pro_project_members : read
  messenger --> projectMembers : memberThread(kind project) → projectFor
  projectMemberRoutes --> projectRoom : roomFor
  teamStore --> projectMemberRoutes : GET room
  teamStore --> projectRoomTab
  ArtifactBox --> ProjectMembersVue
  ProjectMembersVue --> teamStore : 대화방 → openProjectRoom
```

### 수락하면 대화방이 생기고, 빠지면 대화방에서도 빠진다

```mermaid
sequenceDiagram
  autonumber
  participant T as 문태오(화면)
  participant API as Lite BFF
  participant PM as projectMembers
  participant PR as projectRoom
  participant DB as Supabase
  participant S as 한서윤(화면)
  T->>API: POST /threads/:id/members/answer {accept}
  API->>PM: answer(문태오, 프로젝트, accept)
  PM->>DB: pro_project_members → accepted (폴더 권한과 한 트랜잭션)
  PM->>PR: tellRoom → sync(프로젝트)
  PR->>DB: MEMBERS_SQL → [한서윤, 문태오]
  PR->>DB: begin · advisory lock(프로젝트) · select chat_rooms for update
  alt 방이 없고 두 사람 이상
    PR->>DB: insert chat_rooms {kind project, project, 이름 = 제목}
  else 방이 있다
    PR->>DB: update participants (들어온 사람 +, 나간 사람 −, 에이전트 그대로)
  end
  PR->>DB: commit
  PR-->>S: team room {members}
  PR-->>T: team room {members}
  Note over PR,DB: sync 가 실패하면 경고만 — 수락은 그대로, 다음 변경 · 탭 열기에서 다시 맞춘다
  T->>API: DELETE /threads/:id/members/:me (나가기)
  API->>PM: leave → tellRoom → sync
  PR->>DB: update participants (문태오 −)
  PR-->>T: team room {gone}
  T->>API: GET /team/threads/:room/messages
  API->>DB: memberThread: 참여자? → projectFor(문태오, 프로젝트)
  DB-->>API: 프로젝트에서 빠짐
  API-->>T: 404 (참여자 칸에 남아 있어도)
```

### 프로젝트에서 「메시지」를 누르면

```mermaid
sequenceDiagram
  autonumber
  participant U as 한서윤(프로젝트 방)
  participant ST as team store
  participant API as Lite BFF
  participant PR as projectRoom
  U->>ST: openMessenger() — 방을 고르지 않음
  ST->>ST: projectOnScreen(app) → 프로젝트 id
  ST->>API: GET /threads/:id/room
  API->>PR: roomFor(한서윤, 프로젝트) — projectFor 확인 · sync
  alt 방이 있다(두 사람 이상)
    PR-->>ST: {room: {id, title, members}}
    ST->>ST: filter = project · openThread(room)
  else 혼자인 프로젝트
    PR-->>ST: {room: null}
    ST->>ST: 예전처럼(칩은 있고, 고르면 「사람 초대」)
  else 이 프로젝트의 사람이 아니다
    API-->>ST: 404 → 예전처럼
  end
```

### 배포

배포 변경 없음 — 같은 Lite 서버 이미지 안의 모듈과 화면이며, 새 서비스 · 환경 변수 · 매니페스트 · 운영 SQL은 없다.

## 결과

- 프로젝트 방에서 「메시지」를 누르면 그 프로젝트 사람들의 단체방이 열리고, 사람이 들어오거나 나가면 대화방도 그에 맞춰 바뀐다(F-PM-08 · F-PM-09 · PM-I-23 · PM-I-24).
- 사람 목록 · 초대 · 안내는 「산출물 · 원칙」 상자 안에 있고, 파일이 없는 프로젝트 방에도 상자가 있다(F-PM-01 · F-PM-04 · F-PM-07 · PM-U-11).
- 지켜볼 것: 참여자 맞추기 실패 경고(`[project-room] sync`)가 운영 기록에 나오는지, 대화방 목록에 잠깐 남는 방이 있는지.
