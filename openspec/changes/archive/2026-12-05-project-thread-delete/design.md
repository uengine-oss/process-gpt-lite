# ADR: 프로젝트 · 대화 지우기는 휴지통으로 보내는 일이다 — 새 테이블 없이 행의 자리를 옮기고, 되돌리기 · 영구 삭제는 휴지통에서

- 상태: 채택 · 2026-12-05
- 결정 기록: 작업 보드 M-1205-01의 설계 판단 3건(위임 판단 — process-gpt `docs/decisions/2026-12.md` 반영 대기)
- 스펙: `openspec/specs/project-thread-delete`(새로 만듦), `openspec/specs/thread-to-project` 「대화 목록의 행에서도 「프로젝트로 옮기기」를 연다」(길게 누르기 · 오른쪽 단추가 행의 메뉴를 엶)
- 설계 노트: `docs/project-thread-delete/design.md` (2026-12-05 절)
- PR: uengine-oss/process-gpt-lite#220
- 작업 보드: M-1205-01

## Context

2026-12-05 사용자가 작업 보드에 남긴 요청은 「프로젝트나 채팅 쓰레드를 삭제할 방법? Hark.com 가서 ui모방」이다. 그때 Lite에는 프로젝트를 지우거나 숨길 방법도, 채팅의 대화(컨텍스트 라우터가 나눈 `context_threads`)를 지울 방법도 없었다. 그래서 목록은 길어지기만 했다. 기존 구조는 다음과 같다.

- **프로젝트**는 `pro_threads`의 `kind='project'` 행 하나다. 사람마다 따로 있다. 방의 메시지는 `pro_messages`(`on delete cascade`), 폴더 연결은 `pro_thread_folders`(`on delete cascade`), 프로젝트 안 주제는 `context_threads`의 `<사람>/project/<id>` 열쇠에 있다. 예약 작업(`pro_schedules.thread_id`)이 결과를 프로젝트로 보낼 수도 있다.
- **채팅의 대화**는 `context_threads`의 사람 열쇠 행과 메인 채팅(`kind='chat'`)의 메시지다. 메시지가 어느 대화에 속하는지는 화면 규칙(`src/convOf.js` · `lib/conversations.js`)이 정한다.
- **프로젝트로 옮기기**(스펙 `thread-to-project`)는 행 하나를 열쇠째 옮기고 메시지를 다른 방으로 옮기는 한 문장(CTE)을 이미 쓰고 있다. 공유 폴더 휴지통(스펙 `folder-trash`)은 「지우면 휴지통, 되돌리기, 영구 삭제」 흐름을 이미 갖고 있다.
- `thread-to-project` 스펙에는 이미 약속이 하나 있었다. 「프로젝트를 지우는 기능을 추가할 때는 옮겨 온 대화를 먼저 채팅으로 되돌린 뒤 프로젝트를 지운다.」

Hark의 화면은 로그인해야 목록이 보여 첫 화면만 확인했다. 흐름은 사내 Hark UI 분석 문서(큰 글씨 · 알약 · 아래에서 올라오는 시트)와 흔한 모바일 앱 패턴(줄의 「…」 · 길게 누르기 → 빨간 「삭제」 → 확인 창 → 「되돌리기」 알림)을 따랐다. 코드는 가져오지 않았다.

## Goals / Non-Goals

**Goals:**
- 프로젝트 목록과 채팅 대화 목록에서 줄마다 「삭제」를 찾을 수 있게 한다(넓은 화면: 「…」 · 오른쪽 단추, 휴대폰: 길게 누르기).
- 처음 눌러도 아무것도 잃지 않는다. 지운 직후에는 「되돌리기」로, 그 뒤에는 휴지통에서 되돌릴 수 있다.
- 새 테이블 · 새 열 없이 만든다(운영 SQL 없이 내보냄).
- 지운 곳에 계속 무언가 기록되는 경우(답을 쓰는 중, 브라우저 작업, 예약 작업)는 거절한다.

**Non-Goals:**
- 자동 비우기(며칠 뒤 저절로 영구 삭제). 지금은 사람이 휴지통에서 「영구 삭제」한다.
- 남의 프로젝트 · 대화를 관리자가 지우는 것. Lite 프로젝트 행은 사람마다 따로 있어 관리자가 남의 것을 볼 방법이 없다.
- deepagents 쪽 대화 기록(원격 서버)을 지우는 것. Lite의 행과 메시지만 지운다.
- 필터링한 대화의 막대(「다른 대화 ▾」)와 프로젝트 안 주제 줄의 「삭제」. 이번에는 두 목록의 줄만 다룬다.

## Decisions

### 1. 프로젝트는 종류를 바꿔 휴지통에 넣는다 — `kind` 'project' → 'project_trash'

프로젝트 목록(`GET /threads?kind=project`), 대화를 옮길 프로젝트 고르기(`lib/conversationMove.js projectsOf`), 옮긴 대화의 자리(`placeOf` · `redirectOf`)는 모두 `kind='project'`를 묻는다. 그래서 종류 하나만 바꾸면 한 번에 모든 목록에서 빠지고, 되돌리면 한 번에 돌아온다. 방의 메시지 · 제목 · 폴더 연결은 건드리지 않는다. 언제 누가 지웠는지는 그 사람의 휴지통 방(결정 2)에 표시 메시지(`kind='trash_mark'`, `content.trashed {project, title, by, at}`)로 남긴다. 휴지통에 있는 프로젝트에 말을 보내면 `postMessage`가 409 `trashed`로 거절한다. 검색(`lib/search.js`)은 메시지가 든 방의 종류를 보므로, 휴지통 프로젝트와 휴지통 방(결정 2)의 메시지를 찾지 않도록 그 두 종류를 뺐다.

**고르지 않은 안:** (a) `status` 열에 「trashed」 쓰기 — `setThreadStatus`가 턴마다 그 열을 덮어써서 지운 표시가 사라진다. (b) 새 열 `trashed_at` — 운영 SQL이 필요하고, 모든 프로젝트 질의(열 곳 이상)에 조건을 하나씩 더해야 한다. 하나라도 빠뜨리면 지운 프로젝트가 다시 보인다.

### 2. 대화는 행과 메시지를 사람마다 하나인 휴지통으로 옮긴다 — 프로젝트로 옮기기와 같은 한 문장

대화의 `context_threads` 행은 사람 열쇠에서 `<사람>/trash` 열쇠로 옮긴다. 채팅 목록과 라우터의 후보는 사람 열쇠만 읽으므로 대화가 두 곳 모두에서 빠진다. 그 대화의 메시지는 화면 규칙으로 고른 뒤, 사람마다 하나 있는 휴지통 방(`pro_threads kind='trash'`, 처음 지울 때 만듦)으로 옮기고 `content.trashed {from, conv, by, at}`를 붙인다. 행을 확보하는 것(claim)과 메시지 옮기기는 데이터를 수정하는 CTE 한 문장으로 처리한다. 두 번 누르거나 두 화면에서 동시에 지우면 두 번째 요청은 행이 이미 없음을 확인하고 「이미 됨」으로 답한다. 문장 실행 직전에 들어온 줄은 한 번 더 쓸어 담는다. 되돌리기는 거꾸로 한다. 행을 사람 열쇠로 돌리고, 메시지는 채팅으로 되돌려 `context {conversationId, action:'aside'}`로 그 대화에 따로 묶는다. 그래서 그 사이 생긴 다른 대화를 함께 가져오지 않는다. 그 사이 늦게 온 답으로 사람 열쇠에 같은 대화의 행이 생겼으면 먼저 합친다(큰 턴 수 · 늦은 시각).

**고르지 않은 안:** (a) 행만 숨기고 메시지는 채팅에 두기 — 「전체 대화」에 지운 대화의 메시지가 그대로 남아, 사람이 보기에는 지운 것이 아니다. (b) 휴지통 방 없이 메시지에 표시만 하고 채팅에서 걸러 보여 주기 — 메시지를 읽는 곳(채팅 · 검색 · 산출물 · 다시 읽기 · 에이전트 기록)마다 거르기를 더해야 한다. 하나라도 빠뜨리면 지운 대화가 다시 보인다.

### 3. 결과가 계속 쓰이는 곳은 지우지 않는다 — 409로 까닭을 말한다

프로젝트: 그 방의 턴이 끝나지 않았으면 `busy`, 브라우저 작업이 진행 중이면 `busy_task`, 멈추지 않은 예약 작업이 그 방으로 결과를 보내면 `scheduled`(이름 셋까지)로 거절한다. 대화: 예약 작업 · 브리프 대화는 `standing`, 그 대화나 아직 대화가 정해지지 않은 채팅 턴이 있으면 `busy`, 브라우저 작업이 있으면 `busy_task`로 거절한다. 판단에는 프로젝트로 옮기기와 같은 함수(`busyTurn` · `busyTask` · `STANDING`)를 쓴다. 화면은 확인 창 안에 까닭을 그대로 보여 준다.

**고르지 않은 안:** 지우면서 예약 작업을 함께 멈추기 — 사람이 모르는 사이에 예약 작업이 꺼진다. 예약 작업은 사람이 직접 멈추거나 지우게 한다.

### 4. 영구 삭제는 휴지통에 있는 것만 — 옮겨 온 대화는 먼저 채팅으로

`DELETE /threads/:id` · `DELETE /conversations/:cid`는 휴지통에 있는 것만 받는다(아니면 404). 프로젝트는 행을 지우면 방 메시지 · 폴더 연결이 `on delete cascade`로 함께 지워지고, 주제 행(`<사람>/project/<id>`)과 표시도 함께 지운다. 공유 폴더는 그대로 둔다. 그 전에 `thread-to-project` 스펙의 약속대로 채팅에서 옮겨 온 대화를 채팅으로 돌린다(`returnMoved` — 「채팅으로 되돌리기」와 같은 BACK: 옮겨 온 메시지와 그 뒤 프로젝트에서 이어 나눈 메시지, 칩은 지움). 대화는 휴지통 열쇠의 행과 휴지통 방에 옮겨 둔 메시지를 지운다.

**고르지 않은 안:** 옮겨 온 대화까지 함께 지우기 — 스펙 `thread-to-project`의 약속과 어긋난다. 사람은 「프로젝트를 지운다」고 했지, 채팅에서 하던 이야기까지 지운다고 하지 않았다.

### 5. 화면: 줄의 메뉴 · 확인 창 · 알림 · 휴지통을 한 컴포넌트에

`RoomTrash.vue` 하나가 스토어의 네 칸(`trashMenu` · `trashAsk` · `trashUndo` · `trashOpen`)을 보고 메뉴 · 확인 창 · 알림 · 휴지통을 그린다. 목록(`ProjectList.vue` · `ThreadList.vue`)은 메뉴를 여는 역할까지만 한다. 대화 목록의 길게 누르기 · 오른쪽 단추는 지금까지 「프로젝트로 옮기기」 창을 바로 열었다. 이제는 행의 메뉴(「프로젝트로 옮기기」 · 「삭제」)를 연다. 폴더 단추는 지금처럼 창을 바로 연다. 휴대폰에서는 메뉴가 아래에서 올라오고, 넓은 화면에서는 포인터나 「…」 옆에 작게 열린다. 실시간 이벤트(`thread.trashed` · `thread.restored` · `conversation.trashed` · `conversation.restored` · `trash`)로 같은 사람의 다른 화면도 갱신된다. 지금 보고 있던 프로젝트 · 대화가 지워지면 화면이 첫 화면으로 간다.

**고르지 않은 안:** 길게 누르기는 그대로 「프로젝트로 옮기기」, 지우기는 다른 몸짓(밀어 지우기) — 휴대폰에서 가로로 밀면 목록의 가로 스크롤 · 뒤로 가기 몸짓과 겹친다. 메뉴 하나에 모으는 것이 Hark의 흐름과도 같다.

## 그림

### 구조

```mermaid
classDiagram
  class roomTrash {
    <<module>>
    trashProject(user, id)
    restoreProject(user, id)
    purgeProject(user, id)
    returnMoved(user, project)
    trashConversation(user, cid)
    restoreConversation(user, cid)
    purgeConversation(user, cid)
    list(user)
    projectRefusal(busy, task, schedules)
    conversationRefusal(c, live)
    trashKey(userId)
  }
  class roomTrashRoutes {
    <<module>>
    POST /threads/:id/trash · restore
    DELETE /threads/:id
    POST /conversations/:cid/trash · restore
    DELETE /conversations/:cid
    GET /trash
  }
  class conversationMove {
    <<module>>
    inChat(user, conv)
    busyTurn · busyTask · STANDING
  }
  class pro_threads {
    <<table>>
    kind: chat | project | project_trash | trash
    user_id
    title
  }
  class pro_messages {
    <<table>>
    thread_id
    kind: … | trash_mark
    content.trashed
  }
  class context_threads {
    <<table>>
    user_id: 사람 | 사람/project/id | 사람/trash
    conversation_id
  }
  class pro_schedules {
    <<table>>
    thread_id
    paused
  }
  class RoomTrash_vue {
    <<module>>
    행 메뉴 · 확인 창 · 되돌리기 알림 · 휴지통
  }
  class ProjectList_vue {
    <<module>>
    「…」 · 길게 누르기 · 휴지통 단추
  }
  class ThreadList_vue {
    <<module>>
    「…」 · 길게 누르기 · 휴지통 단추
  }
  class appStore {
    <<module>>
    trashMenu · trashAsk · trashUndo · trashOpen
    trashItem · restoreItem · purgeItem · onTrashed
  }
  roomTrashRoutes --> roomTrash
  roomTrash --> conversationMove : 같은 막는 규칙 · 대화 읽기
  roomTrash --> pro_threads : kind 바꾸기 · 휴지통 방
  roomTrash --> pro_messages : 옮기기 · 표시
  roomTrash --> context_threads : 열쇠 옮기기
  roomTrash --> pro_schedules : 결과를 보내는 예약 작업
  ProjectList_vue --> appStore
  ThreadList_vue --> appStore
  RoomTrash_vue --> appStore
  appStore --> roomTrashRoutes : /api
```

### 흐름 — 대화 지우기 · 되돌리기

```mermaid
sequenceDiagram
  actor P as 사람
  participant L as ThreadList · RoomTrash
  participant S as 스토어
  participant R as roomTrash
  participant DB as Postgres
  P->>L: 줄을 길게 누름(오른쪽 단추 · 「…」)
  L->>P: 메뉴 「프로젝트로 옮기기」 · 「삭제」
  P->>L: 「삭제」
  L->>P: 확인 창 「대화를 지울까요?」(메시지 N개)
  P->>L: 「삭제」
  L->>S: trashItem(conversation)
  S->>R: POST /conversations/:cid/trash
  R->>DB: inChat — 화면 규칙으로 그 대화의 메시지
  alt 예약 작업 · 브리프 · 답을 쓰는 중 · 브라우저 작업
    R-->>S: 409 standing · busy · busy_task
    S-->>L: 확인 창 안에 까닭
  else 지울 수 있음
    R->>DB: 한 문장 — 행을 사람/trash 로(claim), 메시지를 휴지통 방으로(content.trashed)
    alt 행이 이미 없음(다른 화면이 먼저)
      R-->>S: 200 already
    else 옮김
      R->>DB: 그 사이 들어온 줄 쓸어 담기
      R-->>S: 200 {ids, count} + 이벤트 conversation.trashed
      S->>L: 목록 · 채팅에서 빼고 알림 「… 대화를 지웠어요 · 되돌리기」
    end
  end
  opt 6초 안에 「되돌리기」(또는 휴지통의 「되돌리기」)
    P->>L: 「되돌리기」
    S->>R: POST /conversations/:cid/restore
    R->>DB: 사람 열쇠에 늦게 생긴 같은 행을 먼저 합침
    R->>DB: 한 문장 — 행을 사람 열쇠로, 메시지를 채팅으로(따로 묶음 aside)
    R-->>S: 200 + 이벤트 conversation.restored
    S->>L: 채팅을 다시 읽고 목록에 다시
  end
```

### 흐름 — 프로젝트 지우기 · 영구 삭제

```mermaid
sequenceDiagram
  actor P as 사람
  participant L as ProjectList · RoomTrash
  participant R as roomTrash
  participant DB as Postgres
  P->>L: 「…」 → 「삭제」 → 확인 창 「삭제」
  L->>R: POST /threads/:id/trash
  alt 답을 쓰는 중 · 브라우저 작업 · 멈추지 않은 예약 작업
    R-->>L: 409 busy · busy_task · scheduled(이름)
  else
    R->>DB: 한 문장 — kind project→project_trash(claim), 휴지통 방에 표시
    R-->>L: 200 + 이벤트 thread.trashed(열어 둔 화면은 /projects 로)
  end
  P->>L: 휴지통 → 「영구 삭제」 → 「영구 삭제」
  L->>R: DELETE /threads/:id
  alt 휴지통에 없음
    R-->>L: 404
  else
    R->>DB: 옮겨 온 대화를 채팅으로(returnMoved — 칩은 지움)
    R->>DB: 한 문장 — 행 지움(메시지 · 폴더 연결 cascade), 주제 행 · 표시 지움
    R-->>L: 200 {returned}
  end
```

배포 변화 없음 — 같은 BFF에 라우트가 늘었을 뿐이다. 새 서비스 · 파드 · 외부 호출은 없다.

## 여러 사용자 · 여러 대일 때

- 상태는 모두 Postgres에 있다(행의 종류 · 열쇠 · 메시지의 방). 서버 메모리에 남는 것이 없어서 BFF가 여러 대여도 결과가 같다. 삭제를 막는 판단 가운데 「답을 쓰는 중」(`turns.unsettled`)과 「브라우저 작업」은 그 BFF의 메모리를 본다. 다른 BFF에서 실행되는 턴은 이 판단으로 확인하지 못한다. 이것은 프로젝트로 옮기기와 같은 한계이고, 지금 운영은 BFF 한 대다.
- 두 화면 · 두 번 누르기: 행을 확보하는 문장이 하나라 한쪽만 옮기고, 다른 쪽은 「이미 됨」을 받는다.
- 다른 사람: 프로젝트와 대화는 그 사람의 것만 질의한다(`user_id` · 사람 열쇠). 남의 것은 404이고 휴지통도 사람마다 따로다.

### 6. 프로젝트는 주인만 지운다 — 함께하는 사람은 같은 메뉴에서 「프로젝트에서 나가기」 (2026-12-06, main 의 #216 과 함께)

함께하는 프로젝트(#216, 목록의 「…님의 프로젝트」)에도 메뉴의 「삭제」가 보였지만 서버는 본인 프로젝트만 지운다(남의 것은 404). 이제 `ProjectList.vue` 는 `p.member` 인 줄의 메뉴를 `trashMenu.leave` 로 열고, `RoomTrash.vue` 는 「삭제」 대신 「프로젝트에서 나가기」를 그린다. 확인 창은 같은 것을 `mode: 'leave'` 로 쓰고, 나가기는 #216 의 사람 시트가 쓰는 `DELETE /threads/:id/members/:나` 그대로다. 휴지통이 아니므로 「되돌리기」 알림 대신 입력창 위 알림을 보인다.

**고르지 않은 안:** 함께하는 사람의 줄에는 메뉴를 두지 않기 — 나가기 길이 이미 있는데 찾으러 사람 시트까지 가야 한다. 함께하는 사람의 「삭제」로 주인의 프로젝트를 지우기 — 주인의 것을 남이 지운다.

## Risks / Trade-offs

- **휴지통에 있는 동안 옮겨 온 대화로 따로 묶여 오는 줄**(메일의 줄 등): `redirectOf`가 `kind='project'`만 보므로 채팅으로 간다. 그 대화의 행은 프로젝트 열쇠에 있어서, 채팅 목록에는 이름 없는 대화로 보일 수 있다. 드물고 잃는 것은 없지만, 되돌린 뒤에는 둘로 갈라져 보인다. → 남은 일.
- **다른 BFF의 턴**: 위 「여러 대」 참고.
- **자동 비우기 없음**: 휴지통에 항목이 계속 쌓인다. 공유 폴더처럼 30일 비우기를 넣으려면 지운 시각이 필요하다. 프로젝트는 표시 메시지의 `at`, 대화는 행의 `updated_at`에 이미 있다.
- **deepagents 대화 기록**은 원격에 남는다. 영구 삭제한 대화의 id로 다시 묻는 방법은 화면에 없다.

## 결과

- 단위 RT-01~05, 통합 RT-I-01~10(실제 DB · 실제 라우트), 화면 F-PD-01~05(Playwright, 자기 스택 · 모델 없음) 통과. 대화 목록의 길게 누르기 · 오른쪽 단추가 메뉴를 열도록 바뀐 것은 F-TM-08 · F-TM-09에 반영했다.
- 운영 SQL 없음.
- 2026-12-06 결정 6(주인만 지움 · 함께하는 사람은 나가기): 단위 RT-06, 화면 F-PD-06 통과.
