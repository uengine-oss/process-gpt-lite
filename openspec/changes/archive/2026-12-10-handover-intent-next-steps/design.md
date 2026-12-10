# ADR: 넘겨받은 일은 받는 순간 판정 하나(스킬 `handover-intent`)가 준 사람의 글을 읽고, 그 자리의 기존 카드 구조(하위 방은 방 카드, 1:1 대화방 · 인계는 `pro_room_suggestions`)로 「이렇게 할까요?」를 띄우며, 「네」는 그 자리의 지금 실행 길을 받는 사람 계정으로 쓴다

- 상태: 채택 · 2026-12-10 — 채팅 요청(받은 곳: 채팅)이라 계획 검토 없이 초안 → 독립 검증(1 · 2차, 고칠 것 3 + 3 을 문서에 반영, 물을 것 0) → 구현 → 다시 검증으로 갔다. 아래는 구현한 그대로다.
- 결정 기록: D-1210-NN (위임 판단 — proposal 「확인할 것 · 위임 판단」)
- 스펙: `openspec/specs/handover-intent` (새 능력 — 이 변경의 `specs/handover-intent/spec.md`)
- 설계 노트: 이 문서
- PR: uengine-oss/process-gpt-lite#265 (가지 `feat/handover-intent-next-steps`)
- 작업 보드: change `handover-intent-next-steps`

## Context

2026-12-10 origin/main(aea5e41f)에서 사람이 사람에게 일을 넘기는 세 곳을 확인했다(proposal 「Why」 표의 근거).

- **프로젝트 폴더 맡기기**: 부탁 한 줄(선택, 200자)은 맡기기 행에만 있고, 사건 기록에는 일부러 넣지 않는다. 사건은 회사 프로세스 지도의 원천인데, 지도에는 단계 이름 · 시각 · 수행자만 가야 하기 때문이다(`project-room` 「맡기기의 단계와 사건이 프로젝트 안에 남는다」). 받기를 누르면 작업본과 하위 방이 생기고, 하위 방이 바로 열린다. 하위 방은 비어 있다. 부탁 글은 하위 방 턴의 자료로 들어가지만, 받는 사람이 말을 걸어야만 읽힌다.
- **폴더 변형 인계(사람이 받음)**: 「다음에 할 일」(필수)과 「지금까지 한 일」은 인계 방(`chat_rooms`, 참여자는 받는 사람 한 명)의 브리핑, 업무 항목, 공유 인계 기록(`handover_events`), 알림 「[업무 인계] …」에 들어간다. 메신저 목록은 사람이 둘 이상인 방만 보여 주므로 인계 방은 Lite 에 보이지 않는다. 알림은 변형 화면을 연다. 에이전트가 받으면 그 글로 바로 일한다(검토 대상: `server/lib/folders/handover.js`).
- **공유 + 메모**: 메모는 1:1 대화방의 공유 줄 본문과 받는 사람 작업 대화의 한 줄에 들어간다. 팀 어시스트는 방의 모든 사람 줄을 지켜본다. 낱말 규칙(부탁 낱말 · 일 낱말)을 통과하고, 판정 모델이 「부탁」(0.7 이상)과 8가지 종류 가운데 하나(0.5 이상)를 고르면 「이 일을 도와드릴까요? · <틀에 맞춘 제목>」 카드를 만든다. 카드는 `pro_room_suggestions` 에 저장되고, 공유 줄 하나에 한 장(`chat_uuid` 유일)이다. 「시작」은 받는 사람의 에이전트가 방의 최근 줄과 공유 사본으로 일하고, 결과를 방에 올리는 길이다(검토 대상: `server/lib/team/assist.js`, `server/routes/teamAssist.js`).

이미 있는 비슷한 부품(먼저 계승할 것):

| 부품 | 하는 일 | 이 변경에서 |
|---|---|---|
| 앞단 계획(`turnPlan` frontMessages · readPlan) | 사람의 메시지 → `{understood, steps 2~4, certainty}`, 형식만 검사 | 결과의 모양 · 읽는 규칙(형식만 검사, 단계 2~4개, 일의 이름으로 쓰기)을 그대로 쓴다. 프롬프트는 「남이 넘긴 일을 받는 사람 입장에서」로 새로 쓴다(결정 1) |
| 「…할까요?」 카드(`followups`, 방 카드 kind `followup`) | `content.state` · `content.for`(물은 사람만 답함), 답 경로 → 턴 시작 | 프로젝트 하위 방의 카드는 같은 모양의 방 카드(kind `intent`)다(결정 2) |
| 제안 카드(`team/assist` · `pro_room_suggestions` · `routes/teamAssist.js runAs`) | 받는 사람 목록 · 상태(open → running → done/failed) · 닫은 사람 · 먼저 누른 한 번 · 받는 사람 계정 실행 | 1:1 대화방(공유)과 인계 방(폴더)의 카드는 이 행이다. 열 하나(`intent`)만 더한다(결정 2) |
| 판정 스킬 팩(`skillPack`) | 프롬프트 · 값을 Lite 와 함께 오는 스킬에 두고, 회사가 고쳐 쓴다 | `skills/handover-intent` (결정 1) |
| 결정 원장(`pro_policy_decisions`, 온톨로지 `ledger`) | 판단과 그 결과를 원문 없이 남긴다 | 행위 종류 `handover.intent`(결정 6) |
| 방의 비공개 카드(`store.js` fanout · roomRows, `privateStore.js` privateOwnerOf · privateSeenBy) | 프로젝트 방에서 한 사람의 카드를 실시간 전달과 다시 읽기 양쪽에서 그 사람에게만 | 하위 방 카드를 받는 사람의 비공개 카드로 저장한다. 지금은 저장소 키가 있는 파일 카드만 주인을 알아보므로, `private.owner` 만 있어도 주인으로 보게 넓힌다(결정 2) |
| 에이전트 받는 사람의 인계 실행(`folders/handover.js runReceiver`) | 변형 작업본에서 deepagents 를 돌리고 결과를 변형에 담는다 | 폴더 「네」가 같은 길을 받는 사람 계정으로 쓴다(결정 4) |

## Goals / Non-Goals

**Goals:**
- 세 곳에서 받는 순간 준 사람의 글을 한 번 읽고, 받는 사람에게 「이렇게 할까요?」(알아들은 것 · 단계) 또는 「먼저 물어볼까요?」(물어볼 것) 카드를 한 장 띄운다.
- 「네 · 고치기 · 아니요 · 물어보기」를 세 곳이 같은 뜻으로 받는다. 「네」 · 「고치기」는 그 자리의 지금 실행 길로 받는 사람 계정에서 시작한다.
- 공유 메모에서 팀 어시스트 카드와 겹치지 않는다.
- 해석과 답을 원문 없이 결정 원장에 남긴다.

**Non-Goals:**
- 넘기기 · 받기 · 거절 · 사건 규칙을 바꾸는 일.
- 프로세스 지도 마이닝에 새 원천을 더하는 일. 원장에 읽을 수 있게 남기기만 한다.
- 팀 어시스트가 다른 방 메시지에 쓰는 낱말 규칙을 걷어 내는 일.
- 프로젝트 초대 · 알림 도구 · 업무 항목 · 메일 · 폴더 링크 공유 · 에이전트 받는 사람.

## Decisions

### 1. 판정 하나: 앞단 계획의 모양을 계승하되, 「남이 넘긴 일」을 읽는 프롬프트를 스킬 `handover-intent` 에 둔다

세 곳 모두 같은 함수가 같은 입력 모양으로 모델을 한 번 부른다. 입력은 넘긴 곳 · 준 사람과 받는 사람 · 준 사람의 글(받는 사람이 본 그대로, `textChars` 자까지) · 자료의 개요 · 받는 사람이 볼 수 있는 최근 몇 줄 · 오늘 날짜다. 자료의 개요는 프로젝트 제목, 맡은 폴더 경로와 그 안의 파일 이름 `maxFiles` 개, 변형의 폴더 · 제목, 공유한 파일 이름이다. 출력은 `{request, understood, steps, certainty, ask}` 다. 읽는 쪽은 앞단 계획의 `readPlan` 처럼 형식만 검사한다. `understood` 가 비었거나 JSON 이 아니면 카드를 띄우지 않는다. 단계는 앞 `maxSteps` 개만 쓰고 하나에 120자까지 자른다. 확신 값은 정한 셋 가운데 하나만 받는다. 뜻(부탁인지, 무엇을 할지, 애매한지)은 모두 모델이 정한다. 코드는 글의 낱말을 보지 않는다.

모델 호출은 빠른 모델 하나, JSON 스키마(엄격)다. 회사 게이트웨이 뒤에서는 Claude 의 구조화 출력이 된다(`llm.js chat` schema). 기다리는 시간은 스킬의 `timeoutMs`(기본 15초)다. 넘기기 응답을 기다리게 하지 않으므로 앞단 계획(4초)보다 길게 둔다. 카드는 받는 사람의 언어로 쓴다. 단계는 일의 이름으로 쓰게 한다(사람 · 회사 · 날짜 · 금액은 「알아들은 것」으로). 이것은 프로젝트 방 앞단 계획의 규칙과 같다. 원장에 단계를 남겨도 사례가 새지 않게 하기 위해서다(결정 6).

검토 대상: 새 `server/lib/handoverIntent.js`, `skills/handover-intent/`(SKILL.md · rules.json · prompts/read-intent.md).

**선택하지 않은 안:** 앞단 계획(`frontPlan`)을 그대로 부르기 — 그 프롬프트는 「사람이 자기 비서에게 보낸 말」을 읽는다. 「다른 사람이 나에게 넘긴 일인지」(`request`), 「준 사람에게 물어볼 것」(`ask`)이 없고, 4초 제한과 tier · memory 같은 턴 전용 값이 섞여 있다. 팀 어시스트의 판정(부탁인가 → 8가지 종류)을 넓히기 — 확률로 보기 하나를 고르는 방식이라 단계와 물어볼 것을 만들 수 없다.

### 2. 카드는 그 자리의 기존 구조로 저장한다 — 하위 방은 방 카드, 1:1 대화방과 인계 방은 `pro_room_suggestions`

- **프로젝트 하위 방**: 「…할까요?」 카드처럼 방 메시지 카드(kind `intent`)다. `content.for`(받는 사람) · `content.state`(open → started · declined) · `content.conv`(하위 방)를 둔다. 그리고 `content.private.owner` 를 받는 사람으로 두어 **이미 있는 비공개 카드 구조**를 탄다. 프로젝트 방의 실시간 전달(`fanout`)과 다시 읽기(`roomRows`)가 받는 사람이 아닌 사람에게서 이 카드를 뺀다. 지금 `privateOwnerOf` 는 저장소 키(`private.key`)가 있는 파일 카드만 주인을 알아보므로, 키 없이 `private.owner`(사람 id)만 있어도 그 사람을 주인으로 보게 넓힌다. 키가 있는 카드의 동작은 그대로다. 두 번째 필터나 화면 감추기를 새로 만들지 않는다. 에이전트의 대화 기록에는 들어가지 않는다(대화 기록은 text · doc · followup 만 읽는다).
- **1:1 대화방(공유) · 인계 방(폴더)**: 팀 어시스트 제안 행에 `work: 'Handover'` 와 `intent`(넘긴 곳 · 준 사람 · 알아들은 것 · 단계 · 확신 · 물어볼 것 · 물어봤는지 · 고쳤는지 · 원장 id, 폴더는 폴더 · 변형 id)를 담는다. 받는 사람 목록(`audience`), 닫은 사람(`dismissed`), 상태(open → running → done/failed), 먼저 누른 한 번(조건부 update), 실시간 알림(`team` · `assist`), 목록 API 를 그대로 쓴다. 다만 `work: 'Handover'` 행은 상태와 상관없이 받는 사람에게만 보인다. 팀 어시스트 카드는 시작한 뒤(running · done · failed) 방 사람 모두에게 보이지만, 이 행은 `view` 가 받는 사람이 아닌 사람에게 늘 숨긴다. 만들 때 · 바뀔 때의 실시간 알림과 「작업하는 중」 상태 줄(`assist-status`)도 받는 사람에게만 보낸다. 결과 줄(「에이전트에게 맡겼어요 · …」 · 에이전트 답 · 결과 파일 공유)은 지금처럼 방 사람 모두의 것이다. 공유 줄 하나에 행 하나(`chat_uuid` 유일)라서, 받는 사람마다 한 장이 데이터베이스로 지켜진다. 인계 방의 행은 브리핑 줄(`chats`)에 매단다.

SQL `082_handover_intents.sql` 은 `alter table pro_room_suggestions add column if not exists intent jsonb` 하나다(회의가 `anchor_uuid` · `meeting_id` 를 더한 것과 같은 방법, 두 번 돌려도 안전). 이 열이 없는 서버는 처음 쓸 때 한 번 물어 알고(`42703`, 5분 뒤 다시 물음), 공유 · 인계 카드를 띄우지 않는다. 프로젝트 카드는 열이 필요 없다.

화면은 카드 컴포넌트 하나(`HandoverIntentCard.vue`)를 세 곳(`Message.vue` · `team/RoomMessage.vue` · `folders/VariationView.vue`)에서 같은 보기 모양으로 그린다. 답은 경로 하나(`POST /api/handover-intents/:id/answer`)로 받는다. 서버는 id 로 제안 행(work Handover)을 먼저 찾고, 없으면 방 카드(kind intent)를 찾는다. 확인 순서는 다음과 같다. (1) 그 방을 볼 수 있는가(아니면 404) (2) 받는 사람인가(아니면 403) (3) 넘긴 일이 아직 받는 사람의 것인가(하위 방이 열려 있는가 — 프로젝트에서 나간 받는 사람은 (1)에서 404 · 변형이 반영 · 버림이 아니고 받는 사람이 그 변형을 가진 사람이며 폴더의 실행 권한이 있는가 · 공유가 모두 거둬지지 않았는가 — 아니면 409) (4) 카드 상태를 조건부로 바꾸기(이미 답했으면 409) (5) 실행.

SQL 번호: 081 은 열린 가지 `feat/delete-intent-approve-once` 가 쓰고 있어 082 를 쓴다(origin 의 열린 가지들을 확인).

**선택하지 않은 안:** 새 테이블 하나(`pro_handover_intents`)에 세 곳을 모으기 — 상태 · 받는 사람 · 먼저 누른 한 번 · 실시간 알림 · 목록을 `pro_room_suggestions` 와 방 카드에서 다시 만들어야 한다. 메신저 화면 · 팀 스토어에 새 수신 길도 필요하다. 모두를 방 메시지 카드로 — 1:1 대화방 · 인계 방은 Lite 방(`pro_threads`)이 아니어서 방 메시지가 없다. `pro_room_suggestions` 의 `room_id` 를 하위 방에 쓰기 — `chat_rooms` 를 가리키는 외래 키라서 하위 방(Lite 방의 대화)을 담을 수 없다.

### 3. 공유 메모에서는 이 카드가 팀 어시스트 카드를 대신한다

팀 어시스트의 방 지켜보기는 **이 판정이 읽는 공유 줄**을 읽지 않는다. 그 줄은 산출물 공유 창의 「공유」(`POST /team/share`)가 메모와 함께 1:1 대화방에 쓴 줄이고, 그 경로가 줄을 쓸 때 `pgpt.context.intent = 'handover'` 표시를 붙인다(이 카드를 저장할 수 있는 서버에서만). 팀 어시스트는 이 표시(구조)만 보고 건너뛴다. 그래서 대화방에 산출물을 붙여 보낸 말(`routes/team.js` 의 다른 길이 쓰는 kind share — 그룹 방 포함)은 지금처럼 팀 어시스트가 읽는다(2차 검증 A1-3). 표시된 줄은 낱말 규칙과 판정을 거치지 않는다. 브리프가 「공유 메모의 낱말 규칙 문턱도 이 change 가 대신하면 걷어 낸다」고 한 부분이 이것이다. 카드 저장소가 같고(결정 2) 공유 줄 하나에 행 하나이므로, 어느 쪽이 먼저 오더라도 두 장이 생기지 않는다. 다만 이 열이 없는 서버(결정 2)에서는 표시를 붙이지 않으므로, 팀 어시스트가 예전처럼 공유 메모를 읽는다. 폴더 링크 공유(`fileref`)와 다른 방 메시지는 바뀌지 않는다.

Handover 행은 이 카드의 답 경로로만 답한다. 팀 어시스트의 기존 경로(`/team/suggestions/:id/start` · `dismiss`)는 그 행을 409 로 거절한다. 그 경로로 시작하면 넘긴 일이 아직 받는 사람의 것인지 확인하는 409 검사, 원장 결과, 단계가 모두 빠지기 때문이다(2차 검증 B2-1). 답 경로는 팀 어시스트의 시작(`start` — 먼저 누른 한 번 · 상태 · 알림)과 닫기(`dismiss`)를 그 행에 허락하는 인자를 주고 부른다. 공유의 「네」가 쓰는 `runAs` 는 Handover 행일 때 두 가지가 다르다. 진행 줄(`assist-status`)은 받는 사람에게만 보낸다. 에이전트에게 주는 지시는 틀에 맞춘 제목 대신 답 경로가 만든 지시(알아들은 것 · 단계 · 방의 최근 줄 · 받은 파일)를 쓴다. 방에 남는 「에이전트에게 맡겼어요 · …」 줄과 결과는 지금과 같다.

**선택하지 않은 안:** 두 카드를 하나로 합치기(팀 어시스트 판정 결과를 이 카드에 넣음) — 같은 글을 모델이 두 번 읽는다. 8가지 종류 제목은 단계와 겹친다. 둘 다 띄우기 — 브리프가 금지했다(「두 장이 뜨지 않도록」).

### 4. 폴더 인계의 카드는 변형 화면에 두고, 「네」는 에이전트 받는 사람과 같은 실행 길을 받는 사람 계정으로 쓴다

인계 방은 Lite 에 보이지 않고 알림은 변형 화면을 연다. 그래서 카드는 변형 화면 위쪽에 둔다. 저장은 인계 방의 제안 행이다(결정 2). 변형 상세 응답(`GET /folders/:slug/variations/:vid`)에 그 사람에게 열린 카드(`handoverIntent`)를 붙인다. 화면은 실시간 알림을 팀 스토어로 받는다(방 id 가 인계 방). 「네」는 에이전트가 인계를 받을 때의 실행(`runReceiver`)과 같은 길이다. 차이는 세 가지다. 받는 사람의 계정(사람의 jwt · 이름)으로 실행하고, 지시에 단계를 붙이며, 업무 항목은 「진행 중」으로만 바꾼다(끝냄은 사람이 정한다). 작업본 자리 규칙(`seats`)은 그대로다. 다른 곳이 작업본을 가지고 있으면 시작이 실패로 끝나고, 카드에 「다시 시도」가 보인다.

**선택하지 않은 안:** 받는 사람의 메인 채팅에 카드 — 채팅의 에이전트는 변형 작업본을 알지 못한다. 인계 방을 메신저에 보이게 하기 — 한 사람 방을 메신저 목록에 넣는 것은 다른 기능(Process GPT 의 에이전트 방)까지 바꾼다.

### 5. 「물어보기」는 세 곳 모두 준 사람과의 1:1 대화방에 받는 사람의 말로

질문 앞에 어느 일에 대한 것인지(「<맡은 폴더>/ 맡기기에 대해」 · 「<폴더> · <변형> 인계에 대해」 · 「<파일 이름> 공유에 대해」)를 붙인다. 공유는 그 대화방이 공유가 온 바로 그 방이다. 1:1 대화방이 아직 없으면 메신저의 지금 방식(`directThread`)으로 만든다. 준 사람이 더 이상 팀원이 아니면 메신저가 보내기를 거절하므로, 그 까닭을 409 로 돌려준다. 같은 카드에서 한 번만 보낸다(카드의 `asked` 를 조건부로 쓰고, 보내기가 실패하면 되돌린다). 보낸 뒤에도 카드는 열려 있다.

**선택하지 않은 안:** 프로젝트 방에 올리기 — 프로젝트 사람 모두가 보고, 폴더 · 공유에는 그런 방이 없다. 알림만 보내기 — 준 사람이 답할 자리가 없다.

### 6. 결정 원장(`pro_policy_decisions`)에 `handover.intent` 한 줄 — 원문 없이, 단계는 일의 이름으로

모델이 읽을 때마다 줄 하나를 쓴다(결정 allow · 상태 decided · ref `handover-intent:<넘긴 곳>:<id>:<받는 사람>`). 카드를 띄우지 않은 읽기는 사실에 `card: false` 와 까닭(not-a-request · form · error)을 담는다. 그 사람은 받는 사람이다. 사실(`facts`)에는 넘긴 곳 · 넘긴 일 id · 준 사람 · 받는 사람 · 확신 · 단계 수와 단계(일의 이름) · 물어볼 것의 수 · 모델 · 걸린 시간을 담는다. 답하면 그 줄의 상태와 결과를 바꾼다. 「네」 · 「고치기」는 executed, 「아니요」는 rejected 로 하고, 결과에 답 · 걸린 시간 · 첫 단계 또는 고친 단계 수를 담는다. 「물어보기」는 결과에 물어본 수만 더하고 상태는 그대로 둔다. 준 사람의 글, 고쳐 쓴 단계의 글, 파일 이름, 질문의 글은 넣지 않는다. 맡기기 사건에서 부탁 글을 뺀 것과 같은 까닭이다. 원장은 관리자와 그 사람이 「결정 원장」 화면에서 보고, 마이닝 재료가 될 수 있기 때문이다.

**선택하지 않은 안:** 맡기기 사건에 kind 를 더하기 — 프로젝트에만 있고, 마이닝 원천의 단계 이름 표를 바꿔야 한다. 공유 인계 기록(`handover_events`) — 회사 누구나 읽고 원문(instruction) 칸이 있다.

### 7. 언제 · 얼마나 읽나

받기 · 인계 · 공유가 끝난 뒤 응답과 따로 읽는다(기다리지 않음). 프로젝트는 받기에서 작업본이 처음 만들어진 경우만 읽는다. 다시 누른 받기는 읽지 않는다. 공유는 받는 사람마다 따로 읽는다. 받는 사람마다 1:1 대화방(최근 줄)과 이름 · 언어가 다르기 때문이다. 한 번만 읽고 여럿에게 나눠 주면 한 사람의 대화가 다른 사람의 카드에 실린다(1차 검증 A1-1). 읽기 전에 세 가지를 본다. 스킬이 꺼졌으면(`enabled: false`) 읽지 않는다. 글이 비었으면 모델을 부르지 않는다. 상한에 걸렸으면 읽지 않는다. 상한은 모델이 읽은 횟수로 센다. 읽을 때마다 원장에 한 줄을 쓰므로(카드를 띄우지 않은 읽기도 까닭과 함께 — 결정 6), 지난 한 시간의 `handover.intent` 줄을 준 사람별(`maxPerHour`, 기본 40)과 회사 전체(`maxPerHourCompany`, 기본 400)로 센다. 원장 줄의 사람 칸은 받는 사람이라 기존 사람별 색인을 쓰지 못한다. 대신 회사 · 시각 색인(`pro_policy_decisions_tenant`)으로 한 시간 범위를 좁힌 뒤 준 사람(`facts.from`)을 센다.

## 그림

### 구조

```mermaid
classDiagram
  class HandoverIntent["lib/handoverIntent.js"] {
    <<module>>
    +messagesOf(input) messages
    +readIntent(content) intent
    +interpret(input) intent
    +afterAccept(user, thread, handover, fork)
    +afterFolderHandover(input)
    +afterShare(me, sent, note, files)
    +forVariation(user, vid) view
    +answer(user, session, id, choice, steps, runners)
    +intentView(intent) view
    +mayRead(fromId, note, rules) why
    +ledgerRead(read) id
    +ledgerAnswer(id, choice, result)
  }
  class AnswerRoute["routes/handoverIntents.js"] {
    POST /handover-intents/:id/answer
  }
  class Card["HandoverIntentCard.vue"] {
    <<component>>
    Message.vue · team/RoomMessage.vue · folders/VariationView.vue
  }
  class Private["lib/privateStore.js"] {
    +privateOwnerOf(content) owner
    +privateSeenBy(content, userId)
  }
  class Pack["skills/handover-intent"] {
    <<skill>>
    rules.json
    prompts/read-intent.md
  }
  class Handovers["lib/projectHandovers.js"] {
    +accept(user, threadId, hid)
  }
  class FolderHandover["lib/folders/handover.js"] {
    +handover(folder, v, from, opts)
    +workAsReceiver(s, ctx) note
    -runReceiver(input, as, steps, understood)
  }
  class ShareRoute["routes/team.js"] {
    POST /team/share
  }
  class Assist["lib/team/assist.js"] {
    +watchRooms()
    +offer(row, intent)
    +start(me, id, run, handover)
    +dismiss(me, id, handover)
    +view(viewerId, s)
    +broadcast(s)
    +intentReady()
  }
  class RunAs["routes/teamAssist.js"] {
    +runAs(me, session, task)
  }
  class Agent["lib/agent.js"] {
    +runTurn(args)
  }
  class Suggestions["pro_room_suggestions"] {
    <<table>>
    work 'Handover'
    intent jsonb
    audience uuid[]
    state
  }
  class Messages["pro_messages"] {
    <<table>>
    kind 'intent'
    content.for · state · conv
  }
  class Ledger["pro_policy_decisions"] {
    <<table>>
    action_kind 'handover.intent'
    facts · result
  }
  Handovers --> HandoverIntent : 받기 뒤
  FolderHandover --> HandoverIntent : 사람이 받는 인계 뒤
  ShareRoute --> HandoverIntent : 공유 뒤
  HandoverIntent --> Pack : 프롬프트 · 값
  HandoverIntent --> Messages : 하위 방 카드(private.owner)
  Messages ..> Private : 실시간 전달 · 다시 읽기에서 받는 사람만
  HandoverIntent --> Assist : 제안 행(intent)
  Assist --> Suggestions
  HandoverIntent --> Ledger : 해석 · 답
  HandoverIntent --> Agent : 프로젝트 「네」
  HandoverIntent --> RunAs : 공유 「네」
  HandoverIntent --> FolderHandover : 폴더 「네」(workAsReceiver)
  AnswerRoute --> HandoverIntent : answer + 실행 길(runTurn · runAs · workAsReceiver)
  Card --> AnswerRoute : 네 · 고치기 · 아니요 · 물어보기
```

### 흐름

```mermaid
sequenceDiagram
  participant G as 준 사람
  participant S as Lite 서버
  participant M as 모델(빠른 모델)
  participant R as 받는 사람
  participant A as 받는 사람의 에이전트
  G->>S: 맡기기 · 인계 · 공유(글과 함께)
  R->>S: 받기(프로젝트) / 알림 열기(폴더) / 대화방(공유)
  S-->>R: 지금과 같은 응답(기다리지 않음)
  S->>S: 꺼짐 · 상한 · 빈 글 확인
  alt 꺼짐 · 상한 · 빈 글
    S-->>S: 카드 없음(서버 기록 한 줄)
  else 읽기
    S->>M: 글 + 자료 개요 + 최근 줄(스킬 프롬프트)
    alt 실패 · 늦음 · 부탁 아님
      M-->>S: 오류 / request false
      S-->>S: 카드 없음
    else 해석
      M-->>S: understood · steps · certainty · ask
      S->>S: 카드 저장(방 카드 또는 제안 행) + 원장 한 줄
      S-->>R: 「이렇게 할까요?」 또는 「먼저 물어볼까요?」
    end
  end
  alt 네 · 고치기
    R->>S: answer(yes | edit, steps)
    S->>S: 조건부로 한 번만(open → started/running)
    S->>A: 받는 사람 계정으로 그 자리의 실행 길
    A-->>R: 하위 방 턴 / 변형에 담김 / 대화방에 답
    S->>S: 원장 결과(executed)
  else 아니요
    R->>S: answer(no)
    S->>S: 카드 닫기 · 원장 rejected
  else 물어보기
    R->>S: answer(ask)
    S->>G: 1:1 대화방에 받는 사람의 질문
    S->>S: asked 표시 · 원장 결과에 물어본 수
  end
```

### 배포

배포 변화 없음. 판정은 앱 서버의 모델 호출 하나다. 「네」 뒤의 실행은 기존 길(턴 줄 · deepagents · 작업본 자리)이다. 새 서비스 · 파드 · 환경 변수는 없고, SQL 082 가 하나 더해진다.

## 여러 사용자 · 여러 대일 때

- **상태를 두는 곳**: 카드(방 카드 · 제안 행) · 원장 모두 데이터베이스다. 서버 메모리에는 스킬 팩 캐시(30초)와 SQL 082 유무(5분)만 있다. 어느 서버가 답을 받아도 같다.
- **한 번만**: 프로젝트 카드는 받기의 조건부 갱신(작업본을 붙인 한 번)을 지난 뒤에만 만든다. 공유 · 인계는 `chat_uuid` 유일 제약이 지킨다. 「네」 · 「고치기」는 상태를 조건부로 바꾸는 한 번(방 카드: `state = open` 일 때만, 제안 행: `state in (open, failed)` 일 때만)이고, 두 번째는 409다. 「물어보기」도 `asked` 가 비었을 때만 쓴다.
- **상한**: 읽기는 준 사람마다 한 시간 `maxPerHour`(기본 40), 회사 전체 한 시간 `maxPerHourCompany`(기본 400)이고, 원장의 읽기 줄(DB)로 센다. 공유 경로의 기존 보내기 상한(`team/access.js` rateLimit)은 서버 메모리라서 여러 대이면 대마다 따로 센다. 그래서 읽기의 상한은 이 DB 상한만 믿는다. 「네」 뒤의 실행은 각 자리의 상한을 따른다. 하위 방은 한 번에 한 턴(줄 서기와 「앞 요청이 끝나길 기다리는 중」)이고, 작업본은 자리 하나이며, 에이전트 호출은 기존 상한을 따른다.
- **서버가 죽을 때**: 읽는 도중이면 카드가 없다. 넘긴 일은 이미 끝났고, 다시 읽지 않는다. 실행 도중이면 지금 실행 길과 같다. 제안 행은 running 으로 남고, 팀 어시스트 카드와 같은 한계를 가진다.
- **늘고 줄 때**: 새 일하는 곳이 없으므로 앱 서버를 늘려도 바뀌는 것이 없다.

## Risks / Trade-offs

- [모델이 부탁이 아닌 글에 카드를 띄움 · 부탁을 놓침] → 실제 모델 평가(가상 사례 20건 안팎: 분명함 · 짧음 · 애매함 · 부탁 아님 · 영어 · 글 안의 지시)로 맞음 수 · 지연을 재고 record.md 에 남긴다. 기준은 스킬 프롬프트라 회사가 고칠 수 있다.
- [공유 메모의 팀 어시스트 카드가 사라짐] → 이 카드가 같은 자리에서 더 많은 것(단계 · 물어볼 것 · 고치기)을 준다. SQL 이 없는 서버에서는 예전 카드가 남는다.
- [「네」의 실행이 무거움] → 새 실행 길을 만들지 않고, 각 자리의 지금 상한을 그대로 탄다.
- [단계 글이 원장에 남음] → 일의 이름으로만 쓰게 하고(프롬프트), 받는 사람이 고친 글은 남기지 않는다.
- [비공개 카드 구조를 넓힘(`private.owner` 만으로)] → 키가 있는 카드는 그대로이고, 키 없이 owner 만 둔 카드는 지금 없다(저장소 검색). 단위 시험으로 두 경우를 함께 지킨다.

## 결과

- 세 곳에서 받는 순간 카드 한 장: 하위 방(받는 사람의 비공개 방 카드), 변형 화면(인계 방의 제안 행), 1:1 대화방의 공유 줄 아래(팀 어시스트 자리). 다른 참여자 · 준 사람의 화면에는 카드가 없다(F-HIN-01 · 04 · 07, HIN-I-01 · 02 · 03).
- 「네」 · 「고치기」 · 「아니요」 · 「물어보기」가 세 곳에서 같은 뜻으로 동작한다. 두 번 · 동시에 눌러도 시작은 한 번(409)이다. 끝났거나 남의 것이 된 일(닫힌 하위 방 · 버린 · 다시 넘어간 변형)은 409 다(HIN-I-01b · 03).
- 공유 메모에는 「도와드릴까요?」가 뜨지 않는다. 표시 없는 공유 줄은 지금처럼 팀 어시스트가 읽는다(HIN-I-02, F-HIN-04).
- 원장 `handover.intent` 는 읽을 때마다 한 줄(카드 없는 읽기는 까닭과 함께)이고, 답의 결과가 더해진다. 준 사람의 글 · 고친 단계의 글 · 파일 이름은 없다(HIN-I-01 · HIN-U-05 · 06).
- 시험: 단위 HIN-U-01~12, 통합 HIN-I-01~04, Playwright F-HIN-01~08(PC 1280 · 휴대폰 390 · 밤, 사진 `openspec/specs/handover-intent/e2e/results/`). 이웃 회귀와 그 결과는 record.md 에 있다.
- 지켜볼 것: 실제 모델의 판정(부탁인지 · 단계 · 물어볼 것)의 정확도와 지연 — 평가 세트 HIN-E-01(가상 사례 22건) 의 측정값은 record.md 에 남긴다. 운영의 원장 줄(카드 없는 읽기의 까닭 비율)도 본다.
- 하지 않은 것: SQL 082 가 없는 서버의 동작은 공용 개발 DB 에서 열을 뺄 수 없어 시험하지 않았다(열 확인 경로만 코드에 있다). 프로세스 지도 마이닝에 이 원장을 새 원천으로 더하는 일은 후속 후보로 남긴다.
