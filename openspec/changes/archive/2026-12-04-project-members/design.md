# 프로젝트를 여럿이 — 설계

> 상태: 채택 · 결정 기록: D-1204-02 · 스펙: [`openspec/specs/project-room/spec.md`](../../../specs/project-room/spec.md) 「프로젝트를 여럿이」 · 설계 노트: [`docs/project-members/design.md`](../../../../docs/project-members/design.md) · PR: [#216](https://github.com/uengine-oss/process-gpt-lite/pull/216) · 작업 보드: M-1204-02

## Context

Lite의 프로젝트는 `pro_threads`의 `kind='project'` 행이다. 해당 행의 `user_id`가 주인이며, 방을 여는 모든 경로는 「그 행의 주인인가」만 확인했다.

에이전트(deepagents)는 기억과 작업 공간을 대화 id(`conversation_id`) 하나에 묶는다. 프로젝트 방에는 방의 대화 하나가 있고, 그 아래에 하위 대화가 있다. 하위 대화는 `context_threads`에서 `user_id = <주인>/project/<프로젝트>` 키로 찾는다(`lib/projectTopics.js`).

방의 새 메시지는 작성자에게만 이벤트로 전달되었다(`lib/bus.js`). 계획(화면의 「프로젝트 원칙」), 방의 규칙, 습관 카드는 「방의 사람 줄 = 주인의 말」이라고 가정했다.

2026-12-04 녹화의 요구사항은 「단톡방」이다. 여러 사람이 같은 방, 같은 대화, 같은 AI를 사용한다.

## Goals / Non-Goals

**Goals**
- 주인이 팀원을 초대하고, 받는 사람이 수락하면 같은 방에서 같은 대화를 보고 같은 AI에게 일을 맡긴다.
- 각자의 작업은 각자의 계정으로 처리된다(에이전트의 `user_uid`, 그 사람의 도구 · 구글 계정 · 세션).
- 주인만의 권한을 지킨다: 계획 · 방의 규칙 · 사람 내보내기 · 방 삭제 · 이동은 주인만 한다. 다른 사람의 말이 주인의 지시로 해석되지 않는다.
- 권한의 경계를 지킨다:
  - 프로젝트의 대화는 해당 방 밖에서 접근할 수 없다.
  - 폴더 권한은 주인이 가진 권한보다 높게 부여하지 않는다.
  - 제외된 사람은 즉시 반영한다.
- 운영 환경에서 SQL을 실행하기 전에도 서버가 예전처럼 동작한다.

**Non-Goals**
- 주인 넘기기. 주인이 나가면서 다른 사람에게 방을 맡기는 기능은 없다.
- 채팅(`kind chat`) · 인스턴스 방을 여럿이 쓰는 것.
- 서버 여러 대에서의 턴 순서 보장(아래 「여러 대일 때」).
- 내 PC의 CLI 에이전트(`localAgents`) 경로를 함께하는 사람에게 맞추는 것.

## Decisions

1. **주인은 그대로 두고, 함께하는 사람은 새 테이블에 저장한다.**
   - `pro_project_members(thread_id, user_id, state, invited_by, invited_at, answered_at, folder_grants, tenant_id)`를 둔다.
   - 상태: `invited → accepted | declined`, `accepted → left | removed`.
   - 주인은 이 테이블에 저장하지 않는다. 따라서 기존의 주인 확인 쿼리는 그대로 유효하다.
2. **방 접근 규칙은 `projectFor`로 통일한다.**
   - 주인은 자기 방 모두를 열 수 있다. 다른 사람은 수락한 프로젝트만 열 수 있다.
   - 턴이 사용하는 방 찾기(`turnThread`)와 방 단위 경로(메시지 · 하위 대화 · 멈추기 · 이벤트 · 이 방의 턴)가 이 규칙을 사용한다. 공통 `store.getThread`의 범위는 넓히지 않는다.
   - 함께하는 사람이 아직 팀원인지도 여기서 확인한다.
3. **같은 대화를 그 사람의 계정으로 사용한다.**
   - 함께하는 사람의 턴은 방의 대화와 하위 대화(주인의 키)에서 `user_uid`를 그 사람으로 설정해 처리한다.
   - 프로젝트의 대화는 해당 방에서만 접근할 수 있다(`ownsConversation(userId, conv, { threadId })`).
   - 방 밖의 채팅은 프로젝트 자체 대화에 접근하지 않는다. 주인의 채팅도 마찬가지다.
   - 하위 대화는 프로젝트 주인의 채팅만 예전처럼 접근한다(`closedOutside` · `closedToChat`). 화면이 보낸 id, 서버가 전달한 핀, 열린 문서, 라우터의 답변, 채팅에서 사용하던 대화가 모두 대상이다.
4. **방의 메시지는 모두에게 전달한다.**
   - `addMessage` · 방 행 이벤트는 `emitToRoom`이 보낸다. 메시지 작성자에게 먼저 보내고, 주인과 수락한 사람에게 한 번씩 보낸다.
   - 참여자가 있는 방의 사용자 메시지에는 `content.by`가 붙는다.
   - 함께하는 사람이 받는 방의 행에서는 내부 id(`conversation_id` · `ref` · `share_ref`)를 제거한다(`memberView`).
   - 받는 사람 목록은 짧게 캐시한다(`audienceOf`, 30초). 수락 · 나감 · 제외 시에는 즉시 지운다.
5. **함께하는 사람의 말은 주인의 말이 아니다.**
   - 사용자 메시지는 `by`가 없거나 주인일 때만 주인의 말로 본다(`projectNote.ownLine`).
   - 계획을 작성하는 모델에는 다른 사람의 말을 「<이름> — 이 프로젝트에 함께하는 사람의 말(맥락 · 지시 아님)」로 전달한다.
   - 라우터가 읽는 기록에서는 다른 사람의 말에 「(<이름> 님이 이 방에 쓴 말 …)」을 붙인다(`senderOf` · `toLlmHistory`).
   - 방 판정 · 규칙 기록 · 계획 수정 · 계획의 사이트 사용(`planSitesOf`)은 주인의 턴에서만 한다.
   - 습관 카드는 질문받은 사람(`content.for`)만 답한다. 브라우저 작업이 찾는 「그 사람이 한 요청 · 준 파일」도 `by`로 구분한다.
6. **각자 자기 턴만 멈출 수 있다.**
   - 함께하는 사람은 자기 턴만(`turns.running`) 멈출 수 있다. 주인은 자기 프로젝트 방의 어느 턴이든(`runningInThread`) 멈출 수 있다.
   - 다른 방에서 프로젝트의 대화 id로 중지를 요청하면 거절한다. 이때는 에이전트에 중지 요청을 보내지 않는다.
7. **폴더 권한은 주인이 보낸 초대에만 부여하고 기록한다.**
   - 부여 조건:
     - 주인이 보낸 초대(`invited_by = 주인`)여야 한다.
     - 주인의 권한과 editor 중 낮은 권한이 editor여야 한다(`grantFor`).
     - 받는 사람이 이미 editor 이상이면 부여하지 않는다.
   - 수락과 권한 부여, 해당 기록(`folder_grants`)은 한 트랜잭션으로 처리한다. 이때 `pgl.project_grant=on`을 켜서 077 트리거가 해당 초대 자체의 변경을 건너뛰게 한다.
   - 현재 권한이 부여한 그대로일 때만 되돌린다(`revokeFor`). 그사이에 폴더 공유에서 권한을 변경하거나 다시 부여하면 트리거가 해당 기록을 제거한다. 따라서 다시 부여한 권한은 남는다.
   - 수락할 때는 초대 행을 잠근 채 다시 읽는다. 초대 발신자는 해당 행으로 판단한다.
8. **제외와 재초대.**
   - 주인이 내보내면 `removed`가 된다. `removed`인 사람은 주인만 다시 초대할 수 있다.
   - 함께하는 사람이 보낸 초대는 수락 시점에 초대한 사람이 이미 제외되었으면 410 `void`를 반환한다.
   - 관리자가 팀에서 내보내면(`team.removeMember`) `leaveTeam`이 그 사람을 모든 프로젝트에서 즉시 제외한다. 폴더 권한을 되돌리고, 열린 초대도 `removed`로 바꾼다. 그 사람이 주인인 프로젝트는 더 이상 여럿이 쓰지 않고(결정 15), 그 사람이 보낸 열린 초대는 무효가 된다. 사람 · 방마다 해당 행을 잠근 하나의 트랜잭션으로 처리하고, 실패하면 한 번 더 시도한 뒤 관리자의 요청에 503을 반환한다.
   - 그 사람이 열 수 없게 된 방에는 그 사람의 작업(예약 · 이전에 시작한 작업)이 내용을 기록하지 않는다. 예약 결과는 그 사람의 채팅으로 전달된다(`delegate` · `missions.reportTo`).
9. **이 프로젝트의 사람이 아니면 동일한 404를 반환한다.** 존재하는 프로젝트든 없는 프로젝트든 같은 상태 코드, 같은 문구로 답한다.
10. **말로 초대한다.**
    - 라우터 도구 `invite_to_project`를 사용한다. 이름은 팀원 목록과 구조적으로 대조한다(이메일 전체 일치, 이름 전체 일치, 한 사람일 때만 이름 일부 일치).
    - 일치하는 사람이 여럿이면 후보를 보여 주고, 아무도 없으면 없다고 안내한다. 직접 적은 말에서만 초대를 보낸다.
    - 에이전트에는 「[이 프로젝트의 사람들]」(`membersNote`)을 전달해 없는 메뉴를 안내하지 않게 한다.
11. **테이블이 없어도 동작한다.**
    - 077 적용 전에는 DB가 42P01을 반환한다. 이를 1분간 캐시하고, 그동안 참여자가 없는 것으로 동작한다.
    - 초대에는 503 `not_ready`로 답한다.
12. **함께하는 사람의 턴은 자기 폴더 권한으로만 프로젝트 폴더를 쓴다.**
    - `threadFolders.folderOpenTo`가 「내 PC」 실행(`localAgents/chat.js folderFor`)과 같은 규칙으로 판단한다: 프로젝트의 변형은 editor 이상, 참고 폴더는 viewer 이상이어야 하고, 다른 회사의 폴더는 쓰지 않는다.
    - 템플릿으로 만든 프로젝트의 작업 공간은 주인의 것이므로 함께하는 사람의 턴에서는 쓰지도 새로 만들지도 않는다(위임 판단 — 더 안전한 쪽).
    - 프로젝트 폴더(작업용 연결)가 그 사람에게 열려 있지 않으면 턴을 에이전트에게 보내지 않고 방에 이유를 한 줄 남긴다(`closedTo` · `closedTurnText`, 결정 19). 참고 폴더만 연결된 방에서는 턴을 보내되 에이전트에게 그 폴더가 이 사람에게 열려 있지 않다고 전한다(`closedFolderNote`). 주인의 턴은 예전과 같다.
13. **비공개 카드는 그 사람의 것이다.**
    - 비공개 카드(메일 · Gmail 첨부, 그 편집본, 브라우저 작업이 인쇄한 페이지)에는 그 사람이 적힌다(`private.owner`, 없으면 저장 키의 사람 — `privateStore.privateOwnerOf`).
    - 열기 · 저장(`fileCards.cardFor`)은 그 사람만 그 방에 있는 동안 할 수 있다. 사람이 적히지 않은 카드는 예전처럼 방 주인의 것이다.
    - 주인이 아닌 사람의 비공개 카드는 함께 보는 방에 올리지 않고 그 사람의 채팅에 올린다(`store.privateRoomOf`). 방에 있는 다른 사람의 비공개 카드는 메시지 목록 · 실시간 이벤트 · 파일 고르기 · 방의 산출물에서 제외된다.
14. **방 사람 모두가 보는 것을 알린다(위임 판단).**
    - 함께하는 사람의 턴도 자기 메일 · 드라이브 · 브라우저를 그대로 쓰고, 그 턴이 방에 가져온 내용(답변 · 요약 · 산출물)은 방 사람 모두가 본다.
    - 이를 초대 카드(수락 전)와 방의 사람들 아래(PC · 휴대폰)에 「누가 맡겼든 AI가 이 방에 가져온 내용은, 각자의 메일 · 드라이브 · 브라우저 작업에서 가져온 것도 방 사람 모두가 봐요.」라는 문구로 알린다. 각자의 비공개 카드는 결정 13에 따라 그 사람에게만 둔다.
15. **에이전트의 질문은 물은 사람만 답한다.**
    - 질문 메시지에 물은 사람(`content.ask.by`)을 적는다. `hitlResume.pendingAsk` · `askCard` · `anyWaiting`은 메시지를 보낸 사람이 그 사람일 때만 질문의 답으로 본다. 물은 사람을 기록하기 전의 질문은 방 주인의 것이다.
    - 질문 뒤에 그 대화에 들어온 말 가운데 물은 사람의 말만 질문을 끝낸다. 다른 사람의 말이 끼어들어도 질문은 물은 사람을 기다린다. 그 대화에 AI의 더 새로운 답이 나오면(누구의 턴이든) 질문은 지난 질문이 된다.
16. **주인이 팀에서 빠지면 그 방은 더 이상 여럿이 쓰지 않는다.**
    - `projectFor`에서 함께하는 사람을 처리하는 경로는 그 사람과 주인이 모두 팀원인지 확인한다(확인에 실패하면 접근을 허용하지 않는다). 주인이 빠졌으면 함께하던 사람과 초대받은 사람을 모두 `removed`로 바꾸고 폴더 권한을 되돌린다(`ownerOffTeam`). 주인은 자기 방을 혼자 쓴다(위임 판단 — 방을 얼려 두지 않는다).
    - 팀원이 아닌 주인은 초대할 수 없다. 수락할 때 `inviterStillIn`은 같은 트랜잭션에서 주인과 초대한 사람을 다시 확인한다.
17. **회사(테넌트)마다 따로 둔다.**
    - 초대할 때 요청의 테넌트를 `tenant_id`에 적고, 행을 읽고 쓰는 모든 곳에서 이 테넌트의 행만 다룬다. 수락으로 부여하는 폴더 권한은 이 테넌트의 폴더에만 준다.
    - `tenant_id`는 비울 수 없고(테넌트가 없는 이전 초안의 행은 077이 지운다), 키는 `(thread_id, user_id, tenant_id)`다. 다른 테넌트의 행이 있어도 이 테넌트의 초대 · 수락을 막지 않는다(위임 판단 — 초대할 때 따로 알리는 것보다 단순하다). anon · authenticated 역할의 권한은 모두 회수한다.
18. **빠진 사람의 턴은 멈추고 아무것도 쓰지 않는다.**
    - 나가거나 제외되는 순간 그 사람의 진행 중 · 대기 중인 턴을 멈추고(`turns.dropPerson` → 에이전트의 중지 요청), `turn.gone`인 턴은 방에 아무것도 쓰지 않는다. 턴 시작 시 · 대기 후 · 브라우저 작업 결과나 습관 카드를 쓰기 전에도 방을 다시 확인한다.
    - 내보내기를 다른 서버가 처리했으면 이 서버의 턴은 그 사실을 모른다. 그래서 마지막 답을 쓰기 직전에(실패 경로와 정상 경로 모두) 방을 다시 읽는다(`agent.js goneNow`).
    - 그 사람의 브라우저 작업도 멈추고 방에 쓰지 않는다(결정 22).

19. **권한 없는 사람의 턴은 보내지 않고, 작업 사본을 넣기 전에 해당 경로를 비운다.**
    - deepagents는 대화의 작업 공간을 턴마다 저장소(`skills/<테넌트>/<대화>/…`)에 올리고 다음 턴에 복원한다. 주인의 턴이 꺼낸 작업 사본(`…/folders/<slug>`)도 방의 대화에 남는다. 그래서 「꺼내지 않는다」만으로는 권한 없는 사람의 턴이 그 파일을 보지 않는다고 보장할 수 없다.
    - `delegate`는 함께하는 사람의 턴이면 `threadFolders.closedTo`로 프로젝트 폴더가 그 사람에게 열려 있는지 확인한다. 열려 있지 않거나 확인하지 못하면 에이전트에게 보내지 않고 방에 이유를 한 줄 남긴다. 방의 모든 대화(하위 대화 포함)에 똑같이 적용한다. 별도의 대화 하나를 쓰고 폴더 작업이 없는 제한된 작업(`fillDocTurn`)은 예외다.
    - `prepareProjectWork`는 작업 사본을 넣기 전에 저장소의 해당 경로를 비운다(`roomStore.clearRoomDir`). 앞선 턴이 그 경로에 남긴 파일이 다음 턴의 결과(`pullRoomChanges`)로 변형에 들어가지 않는다. 방 대화 전체는 지우지 않는다.
    - 위임 판단: 그 사람의 턴을 다른 대화에서 실행하는 대신 보내지 않는다. 다른 대화에서 실행하면 방의 AI 기억이 둘로 나뉜다(결정 3).
20. **동료에게 묻기 · 가드레일 카드는 그 카드를 받은 사람의 것이다.**
    - 동료에게 묻기 카드(`askTeammate.ownCard`)는 `content.ask.owner`에 적힌 사람의 것이고, 가드레일 변경 카드(`guardrailChat.cardOf`)는 `content.guardrail.by`(`offer`가 적는다)에 적힌 사람의 것이다. 사람이 적히지 않은 예전 카드는 방 주인의 것이다.
    - 그 사람이 방 주인이 아니면 현재 그 방을 열 수 있어야 한다(`projectFor`). 방 주인이라도 다른 사람의 카드에는 404를 반환한다. 동료의 답을 카드에 채울 때(`returned`) · 문서를 채울 때(`fillDoc`)도 같은 기준을 적용한다. 카드가 바뀌면 방 사람 모두에게 전달한다(`emitToRoom`).
21. **턴이 읽는 방의 산출물은 그 턴을 맡긴 사람이 볼 수 있는 것만 남긴다.**
    - `roomOutputs.roomMessages(threadId, owner, viewer)`는 `privateSeenBy`로 viewer가 볼 수 없는 비공개 카드를 뺀다. 라우터의 방 사실(`projectTopics.routeProject`)과 에이전트의 산출물 안내(`outputsNoteFor`)는 이 턴을 맡긴 사람을 viewer로 넘긴다.
22. **함께하는 사람의 브라우저 작업은 그 사람이 방에 들어갈 수 있을 때만 내용을 쓰고, 그 사람만의 카드는 그 사람의 채팅으로 보낸다.**
    - `browser.js`의 모든 방 쓰기(새 줄 · 카드 변경 · 방 상태)는 `whenReached`를 거친다. 이미 확인한 값을 바로 사용해 쓰기 순서가 바뀌지 않게 하고, 5초마다 백그라운드에서 `projectFor`를 다시 읽는다. 처음 한 번은 모두 읽을 때까지 기다린다. 읽지 못하면 이미 확인한 값을 유지하고, 확인한 값이 없으면 닫힌 것으로 본다. 빠진 것을 알게 되면 그 방에서 하던 그 사람의 작업을 멈춘다(`cancelIn`).
    - 이 서버에서 빠지면 `projectMembers.stopTheirs`가 `browser.leftRoomNow`를 호출해 즉시 닫힌 것으로 기록하고 작업을 멈춘다.
    - 보관함이 저장한 값을 담은 카드, 사이트에서 받은 파일, 로그인 · 보관함 값 · 승인 · 사람 확인 · 파일 고르기를 묻는 카드, 인쇄한 페이지는 `addOwn` → `store.privateRoomOf`로 보낸다(방 주인이 아니면 그 사람의 채팅).
    - 위임 판단: 작업 카드, 진행 줄, 작업이 알리는 말(`tell_user`), 결과는 방에 둔다. 대신 결정 14의 안내에 「브라우저 작업」을 더했다.
23. **그 밖의 「그 사람의 것」.**
    - Gmail 첨부는 턴의 방을 알 수 없을 때도 방이 아니라 그 사람의 채팅에 올린다(`gmailFiles`).
    - 메일 보내기 카드는 카드가 있는 방에 그 사람이 직접 업로드한 파일도 첨부할 수 있다(`mailOut.filesNow` · `ownUpload`).

## 채택하지 않은 안

- **사람마다 방을 복사한다(답변 공유처럼 사본 생성).** 대화가 사람 수만큼 나뉘어 「단톡방」이 아니게 된다. AI도 방의 맥락을 하나로 유지하지 못한다.
- **사람마다 deepagents 대화를 따로 둔다.** 같은 방인데 AI의 기억이 나뉘어, 앞사람이 한 일을 다음 사람의 턴이 알 수 없다.
- **주인을 여러 명으로 둔다(`pro_threads.user_id` 확장).** 주인 확인에 의존하는 모든 쿼리 · 경로를 변경해야 한다. 계획 · 규칙 · 내보내기 같은 주인만의 작업도 권한 경계가 흐려진다.
- **폴더 권한을 자동으로 부여하지 않는다.** 수락한 사람이 폴더 공유에서 별도로 권한을 받기 전까지 방의 산출물을 수정할 수 없다. 대신 주인이 보낸 초대에 한해, 주인의 권한을 넘지 않도록 기록과 함께 부여한다.
- **함께하는 사람이 보낸 초대에도 폴더 권한을 부여한다.** 주인이 선택하지 않은 사람에게 주인의 폴더 권한이 부여될 수 있다.
- **함께하는 사람도 계획을 수정한다.** 프로젝트 원칙은 주인이 정한 지시다. 여럿이 수정하면 누구의 지시인지 알 수 없다.
- **팀에서 제외된 사람은 다음에 방을 열 때 제외한다(지연 정리).** 그사이에 방의 이벤트와 폴더 권한이 남는다. 팀에서 내보내는 시점에 즉시 정리한다.
- **사람마다 옆 대화를 둔다(개인 도구로 가져온 내용은 그 사람의 옆 대화에만).** 「이 자체가 하나의 단톡방」이라는 요구와 맞지 않고, 같은 AI의 기억이 사람마다 나뉘어 방의 맥락이 끊긴다. 대신 무엇이 모두에게 보이는지 알린다(결정 14).
- **함께하는 사람의 턴에서는 개인 도구(메일 · 드라이브 · 브라우저)를 막는다.** 함께하는 사람이 자기 메일의 견적서로 일을 시키는 기본 흐름이 사라진다. 막아도 사람이 직접 붙여 넣으면 똑같이 모두가 본다 — 막는 것보다 알리는 것이 정직하다.
- **주인이 팀에서 빠진 방을 얼려 둔다.** 아무도 관리하지 않는 공유 상태와 폴더 권한이 남는다. 사람들을 빼고 주인 혼자 쓰는 방으로 돌린다(결정 16).
- **폴더 권한이 없는 사람의 턴은 그 사람만의 다른 대화에서 실행한다.** 방의 AI 기억이 둘로 나뉘고, 폴더 없이 한 일이 방의 대화와 어긋난다. 보내지 않고 이유를 알린다(결정 19).
- **함께하는 사람의 브라우저 작업은 진행 상황까지 모두 그 사람의 채팅에 둔다.** 방에서 맡긴 일의 진행 상황이 방에서 사라진다. 그 사람만의 카드만 옮기고 나머지는 알린다(결정 22).

## 여러 사용자 · 여러 서버일 때

- **공유 저장소에 저장되는 상태.** 참여 상태 · 초대 · 폴더 권한 기록(`pro_project_members`), 알림(`notifications`), 방의 메시지(`pro_messages`), 하위 대화(`context_threads`)는 모두 Supabase에 있다. 서버를 재시작하거나 사람이 늘어도 그대로 유지된다.
- **한 방에 여러 사람.**
  - 한 방의 턴은 지금처럼 한 번에 하나씩 실행된다(같은 대화에 두 턴이 겹치면 에이전트가 앞 턴을 취소하기 때문이다).
  - 각자의 턴은 각자의 계정으로 처리되고, 방의 메시지는 모두에게 전달된다.
  - 턴 계획 카드와 실시간으로 출력되는 글자는 시작한 사람만 보고, 다른 사람은 완성된 메시지를 받는다.
- **서버 한 대를 전제로 하는 항목.** 아래 항목은 프로세스 내부에 있다.
  - 한 방의 턴 대기열
  - 받는 사람 캐시(30초)
  - 멈추기에서 확인하는 턴 목록(`lib/turns.js`)
  - `pinned` · `attached`(`<사람>:<방>` 키)
  - 테이블 없음 캐시(1분)
- **서버를 여러 대로 늘릴 때.**
  - 턴 대기열과 턴 목록을 공유 저장소의 임대 방식으로 옮긴다.
  - 받는 사람 캐시의 삭제 신호를 버스로 전달한다.
  - 그전까지는 다른 서버에 구성원 변경이 30초 안에 반영된다. 두 사람이 다른 서버에서 동시에 보낸 말이 겹쳐 처리될 수도 있다.
- **다른 서버에서 빠졌을 때.** 그 서버의 턴은 끝까지 실행되지만(에이전트 실행은 멈추지 않는다) 마지막 답을 쓰기 전에 방을 다시 읽어 답을 쓰지 않는다(결정 18). 브라우저 작업은 늦어도 5초 안에 다시 읽은 뒤 더 쓰지 않고 멈춘다(결정 22). 저장소의 작업 사본 경로는 비우지만, deepagents 파드가 자기 디스크에 남긴 작업 공간은 Lite가 지울 수 없다. 권한 없는 사람의 턴은 아예 보내지 않으므로 그 턴이 이를 읽을 일은 없다.

## Risks / Trade-offs

- **함께하면 지난 대화도 보인다.** 늦게 들어온 사람도 앞의 이야기와 산출물을 본다. 의도한 동작이다. 초대 시트와 초대 카드에서 이를 안내한다. 채팅의 대화를 함께 쓰는 프로젝트로 옮길 때도 함께하는 사람들을 이름으로 알리고 확인을 받는다.
- **함께하는 사람의 턴은 그 사람의 도구로 처리되고, 폴더에서는 그 사람 자신의 권한으로 작업한다(결정 12).** 주인의 폴더에 함께하는 사람의 변경 사항이 반영된다. 이를 막으려는 주인은 폴더 공유에서 해당 사람의 권한을 낮추면 된다 — 다음 턴부터 그 권한으로 판단한다. 이렇게 변경한 권한은 나갈 때 되돌리지 않는다(결정 7).
- **AI의 답변은 그 사람의 메일 내용을 인용할 수 있다.** 함께하는 사람이 자기 메일을 읽게 하여 답을 받으면 그 답은 방 사람 모두가 본다. 이를 막지 않고 초대 카드와 방에서 알린다(결정 14). 원본 파일(비공개 카드)은 그 사람에게만 둔다(결정 13).
- **폴더를 휴지통에 넣었다가 복원하면 기록이 사라진다.** 복원된 구성원 행은 초대로 부여한 권한으로 기록되지 않는다. 이후 그 사람이 제외되어도 권한은 남는다. 복원은 폴더 측 작업으로 본다.
- **메일 보내기 제안 카드는 시작한 사람의 화면에 바로 표시된다.** 다른 사람은 방을 다시 열면 볼 수 있다.
- **함께하는 사람의 턴은 방 판정 · 규칙 기록을 하지 않는다.** 그 사람이 「앞으로 이 방에서는 …」이라고 해도 규칙이 되지 않고, 일회성 작업으로 처리된다.
- **서버 한 대 전제.** 위 「여러 대일 때」를 참고한다.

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
    +roomRows(threadId, viewerId)
    +privateRoomOf(userId, threadId) threadId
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
    +dropPerson(userId, threadId) int
    +running(userId, threadId, conv)
    +runningInThread(threadId, conv)
    +unsettled(userId, threadId)
  }
  class projectNote {
    <<module>>
    +ownLine(message, owner) bool
  }
  class threadFolders {
    <<module>>
    +prepareProjectWork(user, thread) Work
    +folderOpenTo(user, thread, link) bool
    +closedTo(user, thread) Closed
    +closedTurnText(closed, who) string
    +closedFolderNote(link) string
  }
  class hitlResume {
    <<module>>
    +askResume(parts, conv, by) Ask
    +pendingAsk(threadId, conv, except, by) Ask
    +askCard(threadId, cardId, except, by) Ask
  }
  class privateStore {
    <<module>>
    +privateOwnerOf(content) userId
    +privateSeenBy(content, userId) bool
  }
  class fileCards {
    <<module>>
    +cardFor(user, msgId) Message
    +openFileCard(user, msgId)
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
    tenant_id text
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
  agent --> threadFolders : closedTo · 그 사람의 폴더 권한
  threadFolders --> roomStore : clearRoomDir · pushRoomDir
  askTeammate ..> projectMembers : projectFor(카드의 사람)
  guardrailChat ..> projectMembers : projectFor(카드의 사람)
  browser ..> projectMembers : projectFor(쓰기 전)
  projectMembers --> browser : leftRoomNow
  roomOutputs --> privateStore : privateSeenBy(턴의 사람)
  agent --> hitlResume : 물은 사람만 이어 감
  threadFolders --> pro_folder_members : 역할 읽기
  fileCards --> privateStore : 카드의 사람
  fileCards ..> projectMembers : projectFor
  store --> privateStore : 남의 비공개 카드는 보내지 않음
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
  participant TF as lib/folders/threadFolders.js
  participant HR as lib/hitlResume.js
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
    PM->>DB: begin · pgl.project_grant=on · 초대 행 for update(이 회사의 행)
    alt 주인이 팀에서 빠졌거나 초대한 사람이 더는 함께하지 않음(같은 트랜잭션에서 확인)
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
  A->>TF: closedTo(문태오, 방)
  TF->>TF: folderOpenTo — 문태오 자신의 폴더 권한
  alt 프로젝트 폴더가 열려 있지 않음(확인하지 못해도)
    TF-->>A: 폴더 이름 · 템플릿 여부
    A->>DB: 방에 「… 권한이 없어서 AI에게 이 일을 맡기지 않았어요」
    A-->>O: emitToRoom 으로 같은 줄
    Note over A,DA: 에이전트에게 보내지 않고 이 턴은 끝
  else editor 이상(템플릿 작업 공간은 아님)
    A->>TF: prepareProjectWork(문태오, 방)
    TF->>DB: clearRoomDir — 저장소의 작업 사본 경로를 먼저 비움
    TF->>DB: pushRoomDir — 꺼낸 작업 사본만 넣음
    TF-->>A: 작업 폴더
  end
  A->>DA: /chat/stream (user_uid 문태오, conversation_id 방의 대화)
  DA-->>A: 질문(request_human_input)
  A->>DB: 질문 카드(ask.by 문태오)
  A-->>O: 같은 질문 카드(답 단추 없음)
  O->>A: 그 카드의 답 단추로 보냄(answers)
  A->>HR: askCard(by 한서윤)
  HR-->>A: 물은 사람이 아님 → 없음
  A->>DA: /chat/stream (새 요청, run_state 없음)
  M->>A: 같은 대화로 답함
  A->>HR: pendingAsk(by 문태오)
  HR-->>A: 문태오가 물은 질문
  A->>DA: /chat/stream (run_state · human_response_answer)
  DA-->>A: 답
  A-->>O: 같은 답
  A-->>M: 같은 답
  M->>A: 자기 채팅에서 프로젝트의 대화 id 로 보냄
  A->>A: ownsConversation(threadId 채팅) → closedOutside → 거절
  A-->>M: 그 대화는 잡지 않고 채팅의 대화에서 답함
```

### 배포

배포 방식 변경 없음. 같은 BFF 서버와 같은 Supabase를 사용한다. 변경 대상은 서버 이미지와 `server/sql/077_project_members.sql`(멱등: 테이블 · 색인 · 트리거, 상태 확인 제약 재생성, 테넌트가 없는 행 삭제와 테넌트별 키, anon · authenticated 권한 회수)뿐이다.

## 결과

- 구현:
  - 서버: `lib/projectMembers.js` · `lib/projectAudience.js` · `routes/projectMembers.js`, 그리고 `agent.js` · `store.js` · `ownConversations.js` · `turns.js` · `projectNote.js` · `followups.js` · `agentBrowser.js` · `conversationMove.js` · `missions.js` · `team.js` · `notify.js`의 해당 부분.
  - 화면: `ProjectMembers.vue` · `ProjectInviteSheet.vue` 등.
- 독립 검토를 세 번 거쳐 접근 범위를 좁혔다. 대화에는 해당 방에서만 접근하고, 멈추기는 자기 턴에만 허용하며, 폴더 권한은 주인이 보낸 초대에만 부여하도록 수정했다. 발언자 구분, 프로젝트에서 제외하기 · 팀에서 내보내기도 수정했다. 세 번째 검토 뒤에는 함께하는 사람의 턴이 자기 폴더 권한으로만 폴더를 쓰게 하고, 비공개 카드 · 에이전트의 질문을 그 사람의 것으로 처리하도록 바로잡았으며, 주인이 팀에서 빠진 방 · 회사(테넌트)별 행 · 빠진 사람의 턴 처리도 바로잡았다(결정 12~18). 네 번째 확인 검토 뒤에는 권한 없는 사람의 턴을 보내지 않고 작업 사본을 넣기 전에 해당 경로를 비우게 했으며, 사람별 카드 · 브라우저 작업 · 질문 · 방의 산출물도 그 사람을 기준으로 처리하도록 바로잡았다(결정 19~23). 자세한 내용은 설계 노트의 「독립 검토 뒤 수정한 사항」 · 「두 번째 검토 뒤 수정한 사항」 · 「세 번째 검토 뒤 수정한 사항」 · 「네 번째 검토(확인 검토) 뒤 수정한 사항」에 있다.
- 시험:
  - 단위 PM-U-01…08
  - 통합(로컬 Supabase) PM-I-01…22
  - Gmail 첨부 GA-10 · 질문 HR-U-02
  - Playwright F-PM-01…07
  - 회귀 카탈로그 `e2e/README.md` §119
- 운영에 필요한 사항: SQL 077을 한 번 실행한다. 새 환경 변수는 없다.
