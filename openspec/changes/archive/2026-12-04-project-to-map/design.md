# 프로젝트에서 한 일 → 프로세스 지도 — 설계

상태: 채택 · 결정 기록: D-1204-04 · 스펙: `openspec/specs/handover-recording` 「프로젝트에서 한 일도 단계로 남긴다」, `openspec/specs/mining-suggestion` 「새로 찾은 프로세스는 「새로 발견」으로 보인다」 · 「프로젝트에서 말로 프로세스 지도에 보낸다」 · 설계 노트: `docs/process-map/design.md` 2026-12-04 · PR: PR_MINING · 작업 보드: M-1204-04

## Context

회사 프로세스 지도(Lite `lib/ontology/`)는 메일 이력(`pro_mail_history`)과 인계 기록(`handover_events`)을 읽어 반복되는 흐름을 찾는다. 찾은 흐름은 회사 그래프(Ontological)에 제안 단계의 프로세스로 둔다. 관리자가 채택하면 메일 · 대화 · 파일이 그 프로세스와 짝지어지고 시작 카드가 나온다. `handover_events` 는 Process GPT와 함께 쓴다.

프로젝트 방에서 에이전트와 한 일은 이 재료에 들어가지 않았다. 앞단 계획(`lib/turnPlan.js`)에는 모델이 적은 요청(`understood`)과 끝낸 단계가 있었지만, 답이 끝나면 그대로 사라졌다. 지도에서도 새로 찾은 프로세스를 알아볼 표시가 없었다.

`handover_events` 는 Process GPT의 기록기 · 마이너(process-miner `app/eventlog.py`)와 함께 쓰는 표다. Lite는 이 표의 구조를 바꾸지 않는다(sql/033).

- 출처 CHECK는 `chat_handover` · `agent_delegation` · `todolist` 만 받는다.
- `(from_room_id, to_user_id, trigger_message_uuid)` 에는 조건 없는 유일 색인이 있다.
- 마이너의 `pick_label` 은 `agent_delegation` 이면 정규화 · 다음 라벨만 활동으로 쓴다.
- 이 표는 회사 사람 누구나 읽을 수 있다. 이 표에서 만드는 기록도 마찬가지다. 이름 맞춘 기록(`pro_onto_labels`), 일의 「다른 이름」, 분기 조건의 예, 건 이어 묶기가 그렇다.

반면 프로젝트 대화는 그 주인만 본다(`pro_threads.user_id`). 대화의 메시지(`pro_messages`)에는 요청 문장 · 프로젝트 제목 · 고객 이름 · 파일 이름이 있다.

## Goals / Non-Goals

**Goals**
- 프로젝트에서 사람이 직접 시킨 일이 끝나면, 끝낸 단계를 지도의 재료로 남긴다. 남길지는 말의 뜻이 아니라 턴의 모양(계획 · 도구 · 파일)으로 가린다.
- 함께 쓰는 표에는 일반적인 단계 이름만 남긴다. 요청 문장 · 제목 · 고객 · 사람 이름 · 파일 이름은 프로젝트의 메시지에만 있다.
- 지도에 새로 찾은 프로세스를 「새로 발견」으로 보인다. 사람마다 열어 본 것은 다시 표시하지 않는다.
- 찾는 것이 늦으면 프로젝트에서 말로 지도에 보낸다. 관리자의 「적용」이 아니라 누구나 할 수 있는 제안이다.
- 한 사람이 보낸 흐름은 관리자가 채택하기 전에는 아무것도 하지 않는다.
- 한 건 안의 차례는 답의 차례다. 하루 한도는 동시에 보내도 지켜진다.
- Process GPT와 함께 쓰는 표와 마이너를 바꾸지 않는다.

**Non-Goals**
- `handover_events` 의 CHECK · 색인 변경(SQL 078).
- 단계 이름을 낱말 규칙으로 분류하는 것. 이름은 계획에 모델이 쓴 것이다. 회사의 일 이름으로 맞추는 것은 지도의 이름 맞추기(`names.js resolveLabels`)가 한다. 이 건만의 낱말을 가리는 것은 뜻 읽기가 아니라 회사 데이터의 이름과 견주는 점검이다.
- 프로젝트마다 마이닝에서 빼기를 고르는 설정. 알려진 빈틈으로 남긴다.
- 「본 것」을 여러 기기에서 맞추기.
- 기록할 때 지도를 다시 셈하기. 숫자는 다음 셈(build)에서 바뀐다.

## Decisions

**D1 프로젝트 하나 = 건 하나, 단계는 그 사람의 에이전트.** 건 id는 `project:<thread id>` 다. 한 턴은 끝낸 단계만 남긴다. 단계는 그 사람의 에이전트(`deepagents`, 「X님의 에이전트」)가 한 것이고, 보낸 쪽과 받는 쪽 모두 그 에이전트다. 단계에는 시각이 없으므로 턴의 구간 안에 고르게 놓는다.

**D2 남기는 턴은 구조로 가린다(`shouldRecord`).** 다음을 모두 만족하는 턴만 남긴다.
- 프로젝트 대화이고, 사람의 말(`tc.said`)이 있다.
- 루틴(`auto`)이 아니다.
- 서버가 지은 말(`composed` — 팀원 메시지 이어받기 · 모은 갈래 · 동료 질문의 답)이 아니다.
- 넘겨받은 브라우저 결과(`handback`)가 아니다.
- 습관의 일(`habitId` · `accepted`)이 아니다.
- 멈춤 · 배경 · 조용한 턴 · 구분선 · 스킬 모드가 아니다.

일했는지(`didWork`)는 끝낸 단계가 하나 이상이고, 도구를 불렀거나 파일을 만들었는지로 본다. 앞단이 가볍다고 본 턴은 파일을 만든 때만 일이다. 끝 점검(`settlePlan`)이 계획을 정한 뒤에 읽고, 답은 기다리지 않는다(`recordTurnSoon`).

**D3 함께 쓰는 표에, 표를 바꾸지 않고.** 실행 중에 CHECK 정의(`pg_get_constraintdef`)를 읽는다(`sourceAllowed`). `project` 를 받으면 그 출처로 쓴다. 받지 않으면 `agent_delegation` 으로 쓰고, `artifact_refs` 첫 칸에 표시를 둔다. 쓰는 중 23514가 나면 그 행부터 표시 방식으로 다시 쓴다. Lite의 지도 셈(`build.loadEvents`) · 근거 · 이름 맞추기는 출처나 표시로 프로젝트 행을 알아본다(`isProjectRow` · `PROJECT_ROW_SQL`).

**D4 함께 쓰는 표에는 단계 이름만.** 행의 값은 다음과 같다.
- 세 라벨(activity · next · norm)은 모두 단계 이름이다. `is_explicit` 는 false, `instruction` 은 null이다.
- 까닭은 「프로젝트에서 한 일」뿐이다.
- 표시에는 id만 둔다: `{type:'origin', origin:'project', thread, msg(답), said(사람의 메시지), kind:'step', step}`.
- 파일은 형식(확장자)만 남긴다: `{type:'file', origin:'project', kind}`(`fileRef`). 파일 이름에는 고객 이름이 들어가곤 한다. 지도는 형식에서 결과물 종류를 읽는다(`build.js kinds`).

요청 줄은 없다. 사람이 한 요청 문장은 프로젝트의 메시지에만 있다. 마이너는 단계 이름만 활동으로 쓴다. `build.js` 는 프로젝트 행도 다른 부탁처럼 받는 쪽을 단계의 사람으로 읽는다(어느 쪽이든 에이전트다).

**D5 이 건만의 낱말은 데이터로 가린다.** `privateWordsOf` 가 기록할 때마다 그 회사의 데이터에서 낱말을 읽는다.
- 대상: 프로젝트 제목, 회사 사람의 이름(`pro_profile.name`, 없으면 주소가 아닌 `users.username`), 메일 마이닝이 찾은 고객(`pro_mining_cases.customer`). 이 가운데 두 글자 이상인 낱말이다.
- 회사가 이미 일 이름(`pro_onto_labels.task`, 습관 제외)에 쓰는 낱말은 뺀다. 「계약서 작성」이 있으면 「계약」은 회사의 낱말이다.
- `scrubSteps` 는 단계 이름에서 그 낱말이 든 말을 뺀다(「가람컨설팅에 계약서 발송」 → 「계약서 발송」). 남는 낱말이 없으면 그 단계는 쓰지 않는다.
- 남은 단계는 제 번호를 지킨다. 그 턴의 파일 형식은 쓰는 마지막 단계에 붙는다.

모델에게도 이른다. 프로젝트의 앞단 계획(`turnPlan.frontMessages`, 프로젝트일 때만)에 한 줄을 둔다: 단계는 회사가 되풀이하는 일의 이름으로 짓고, 고객 · 회사 · 사람 이름, 프로젝트 제목, 날짜 · 금액은 「알아들은 말」에 둔다.

**D6 답마다 한 번, 답의 차례대로.**
- trigger 는 `<답 id>:<번호>`(단계는 1부터)다. 「그래도 새로 하기」로 같은 메시지를 다시 돌린 답은 따로 남는다.
- 한 턴은 그 방의 앞 답(`pro_messages` 에서 계획이 있는 에이전트 메시지) 뒤에서 시작하고 이 답에서 끝난다(`retime`). 턴의 구간이 겹치지 않으므로, 끝 점검이 먼저 끝난 나중 턴이 먼저 쓰여도 앞 턴은 그 앞에 놓인다.
- `writeEvents` 는 건마다의 잠금(`inLock('project-mining:<tenant>:<case>')` — 트랜잭션 안의 `pg_advisory_xact_lock`) 안에서 세 가지를 한다: 이 답이 이미 쓰였는지 보고, 앞 행에서 대기 시간을 재고, 쓴다. 유일 색인이 마지막 방어이고, 23505가 나면 거기서 멈춘다.

**D7 프로젝트 대화는 주인의 것.**
- 그래프 이력의 까닭은 「프로젝트에서 보냄」이다. 장부 · 고친 기록의 말은 사람이 적은 말에서 이 건만의 낱말을 뺀 것이다. 프로젝트 제목은 넣지 않는다.
- 일의 근거(`evidence.handoverItem`)는 프로젝트 줄을 출처 「프로젝트」로 따로 센다(프로젝트 수). 주인인지는 `'project:' || pro_threads.id = case_id` 이고 `user_id = 나` 인지로 본다.
- 주인에게는 단계 · 사람과, 그 단계가 답한 요청 문장(`requestOf`)을 보여 준다. 요청 문장은 `projectRequests` 가 표시의 `msg` · `said` 로 프로젝트의 메시지에서 읽는다. 그 메시지가 그 사람의 프로젝트 방 것이고 그 행의 건과 같을 때만이다. 다른 사람에게는 날짜 · 출처만 간다.
- 다음 셋에서는 프로젝트 행을 뺀다.
  - 메일의 일 이름을 먼저 맞추는 채팅 인계 기록(`history.js`).
  - 건 이어 묶기의 목록(`streams.caseCatalog`). 프로젝트는 그 자체로 한 건이다.
  - 메일 마이닝이 패턴의 메일 건 비율을 셀 때(`mining/service.js`).
- 지도의 「프로젝트 N건」은 덩어리로 바뀐 건도 그 프로젝트(`e.thread || e.case`)로 센다.

**D8 「새로 발견」은 그래프의 유효 시각으로.** 지금 제안이고 14일 전 유효 시각에는 제안이 아니던 프로세스에 `fresh` 를 붙인다(`fresh.markFresh`, 루틴 제외). 셈과 `createSaid` 가 노드에 찍는 유효 시각을 그대로 쓰므로 새로 저장할 것이 없다. 열어 봤는지는 그 사람의 기기에 둔다(`localStorage` `onto.seen.<user id>`, 300개). 지도는 계정을 안 뒤에 목록을 읽는다(`readSeenOf`). 그 전에 연 것은 계정을 알게 되면 그 목록에 쓴다.

**D9 말로 보내기는 제안 넣기.**
- 라우터 도구 `send_to_process_map` 은 프로젝트 대화에서만 준다(`routerToolOffered`, `routeTurn` 의 `inProject`). 메인 대화의 「지도에 넣어」는 지금처럼 `process` 의 create · edit_map 이다. 직접 적은 말인지는 `guardrailChat.ownWords` 로 본다.
- 모델에게 프로젝트 제목을 주지 않는다. 재료(`projectTurns` · `materialOf`)는 그 방의 메시지를 다시 읽은 「요청 n · 끝낸 단계」다. 이름은 「이 프로젝트」이고, 이 건만의 낱말을 뺀 가장 최근 60줄이다. 사람의 말도 그 낱말을 빼고, 이름 · 설명 · 단계를 회사의 일 이름처럼 쓰라는 한 줄을 붙인다(`wordsOf`).
- 계획은 기존 말로 그리기의 것(`planEdit`, 프롬프트 `edit-map`, 재료 kind `project`)이다. 새 프로세스의 이름 · 설명 · 시작 · 단계 · 역할에 그 낱말이 있으면(`planLeaks`) 지도에 넣지 않고, 카드에 그 낱말을 보여 준다.
- `proposeNew` 는 같은 `planOps` 로 다시 점검하고 같은 `createSaid` 로 만든다. 키는 `said:project-<sha1(tenant|thread)>` 로 고정해, 프로젝트 하나에 프로세스 하나다. 띠는 `project`(「프로젝트에서」)다.
- 같은 방에서 잇달아 보내면, 앞의 것이 끝날 때까지 다음 것은 한 줄 안내로 끝난다.

**D10 채택 전에는 움직이지 않는다.** `events.inertProcess` 는 띠가 `project` 이고 단계가 제안인 것이다.
- 짝짓기 후보 `candidatesOf`(메일 · 대화 · 파일의 `routeEvent`, `mailFlow`)와 타이머 제안 카드(`timers.fireTimer`)가 그것을 건너뛴다.
- `run.startCase` 는 어디서 부르든 그것과 관찰 단계의 프로세스를 409로 거절한다(`events.notStartable`). 카드의 「진행」도, 경로를 바로 불러도 마찬가지다.
- 채팅의 「보기」 · 「목록」은 `events.listableOf` 를 쓴다. 보낸 제안도 지도에 있는 프로세스이기 때문이다. 채팅에서 그것을 시작하려 하면 까닭 한 줄과 「지도에서 보기」가 나온다. `candidatesOf` 는 `listableOf` 에서 움직이지 않는 것을 뺀 것이다.
- 관리자가 채택하면(`POST /ontology/processes/status`) 후보가 된다. 채택한 뒤 다시 제안으로 내리면 다시 움직이지 않는다.

**D11 제안 넣기의 문(`proposeGate`)과 한도.**
- 그 키의 프로세스가 관리자가 내린(`gone`) 것이면 409다(관리자에게 물어보라).
- 채택 · 관찰 단계면 409다(지도에서 말로 고치라).
- 프로젝트에서 보내기는 한 사람이 24시간에 `PROJECT_SENDS_PER_DAY`(5)번까지다. 다시 보내기도 센다. 넘으면 429다.
- 수는 이미 쓰는 장부(`pro_policy_decisions` — `ontology.edit`, `facts.from='project'`, `op new_process`)로 센다(`sentToday`).
- `proposeNew` 는 사람마다의 잠금(`inLock('project-send:<tenant>:<user>')`) 안에서 세고, 넣고, 장부에 남긴다. 그래서 두 프로젝트에서 동시에 보내도 함께 한도를 넘지 못한다. 잠금을 15초 안에 얻지 못하면 503이다.
- 문구는 모두 `L()` 로 영어도 낸다.

**D12 카드는 실제로 나오는 곳을 말한다.** 넣은 직후 `fresh.freshKey` 로 「새로 발견」에 나오는지 보고 카드에 `fresh` 를 둔다. 화면은 `fresh` 이고 이 기기에서 아직 열지 않았을 때만 「새로 발견에서 보기」라고 하고, 아니면 「지도에서 보기」라고 한다.

## 고르지 않은 안

- **SQL 078로 CHECK에 `project` 를 더한다.** 함께 쓰는 표의 조건을 Lite가 바꾸게 되고, 마이너가 모르는 출처가 생긴다. 078이 들어오면 코드가 그것을 읽어 그대로 쓴다(D3).
- **요청 줄을 `chat_handover` · `is_explicit true` 로 쓴다.** 첫 구현이 그랬다. 마이너는 그 출처의 activity_label 을 사람이 적은 다음 단계로 믿어, 문장을 활동 이름으로 썼다(첫 검토).
- **요청 줄을 남기되, 문장은 `instruction` 에 두고 라벨은 비운다.** 첫 검토 뒤의 안이다. 마이너는 피하지만, 문장이 회사 사람 누구나 읽는 표에 남고 그 표를 읽는 기록으로 퍼진다(두 번째 검토). 주인의 근거는 표시의 id로 프로젝트의 메시지에서 읽으면 된다(D7).
- **단계 이름을 모델에게만 맡긴다.** 프롬프트 한 줄은 지키지 않을 수 있다. 회사 데이터에 있는 이름은 데이터로 견주어 가린다(D5).
- **이 건만의 낱말을 「…」 같은 표시로 바꾼다.** 표시가 지도의 일 이름에 남아, 같은 일이 건마다 다른 이름이 된다. 그 낱말이 든 말을 빼는 편이 회사의 일 이름에 가깝다.
- **보낸 제안도 바로 짝짓기 후보로 둔다.** 말로 그린 관리자의 제안과 같게 하는 안이다. 그러면 한 사람의 프로젝트 흐름이 관리자가 보기 전에 동료의 시작 카드가 된다(첫 검토).
- **보낸 수를 새 테이블로 센다.** 장부에 이미 같은 줄이 있어서 새 SQL이 필요 없다. 동시에 보내는 경우는 사람마다의 DB 잠금으로 막는다.
- **잠금을 서버 메모리에 둔다.** 서버가 여럿이면 지켜지지 않는다. DB의 트랜잭션 잠금은 어느 서버에서나 같고, 트랜잭션이 끝나면 저절로 풀린다.
- **「본 것」을 서버 테이블에 둔다.** 그러면 기기마다 한 번씩 더 보이는 일은 없지만, 테이블 · SQL · API가 필요하다. 표시는 14일만 보이고, 지도의 다른 화면 상태도 기기에 둔다.
- **trigger 를 사람의 메시지로 한다.** 첫 구현이 그랬다. 「그래도 새로 하기」의 새 답이 앞 답과 같은 trigger 가 되어 남지 않았다.
- **단계 이름을 낱말로 분류한다.** 지시대로 쓰지 않았다(사람 말의 뜻은 모델 판단).

## 그림

모듈 · 테이블 · 그래프와 그 관계. 요청 문장 · 제목 · 파일 이름 같은 이 건만의 글은 주인의 `pro_messages` · `pro_threads` 에만 있다. 함께 쓰는 `handover_events` 에는 단계 이름과 id만 간다.

```mermaid
classDiagram
  direction LR
  class agent["lib/agent.js"] {
    <<module>>
    +routeTurn(inProject)
    +routerToolOffered(appHint, scenarios, inProject)
    -mapProcessesForChat() listableOf
    -mapProcessTurn(start) refuses notStartable
    -settlePlan(user, threadId, msg)
  }
  class turnPlan["lib/turnPlan.js"] {
    <<module>>
    +frontMessages(project) step names as company work
  }
  class projectMining["lib/projectMining.js"] {
    <<module>>
    +ORIGIN = project
    +shouldRecord(kind, msg, tc, ended, background, silent, divider, mode) bool
    +recordTurn(user, threadId, msg, saidId, files, settled) int
    +turnEvents(said, answer, files) steps
    +fileRef(f) kind
    +requestOf(said, answer) sentence
    +privateWordsOf(title) words
    +privateWords(title, people, customers, vocabulary) words
    +withoutPrivate(text, words) text
    +scrubSteps(events, words) steps
    +retime(events, after) events
    +rowOf(ev, ctx) row
    +triggerOf(ev) answerId_n
    +inLock(key, fn) pg_advisory_xact_lock
    +writeEvents(threadId, events, agent) int
    +isProjectRow(r) bool
    +PROJECT_ROW_SQL(h) sql
    +projectTurns(rows, words) turns
    +materialOf(turns, max) material
    +planLeaks(args, words) words
    +sendByWords(user, threadId, said, own) card
    +ROUTER_TOOL send_to_process_map
    -sending Set
  }
  class editmap["lib/ontology/editmap.js"] {
    <<module>>
    +planEdit(user, words, materials) plan
    +proposeNew(me, ops, words, key, band, reason, from) applied
    +proposeGate(was, from, sent)
    +sentToday(me) int
    +PROJECT_SENDS_PER_DAY = 5
    -createSaid(me, args, key, band)
  }
  class events["lib/ontology/events.js"] {
    <<module>>
    +inertProcess(b) bool
    +notStartable(b) why
    +listableOf(processes) processes
    +candidatesOf(processes) processes
  }
  class run["lib/ontology/run.js"] {
    <<module>>
    +startCase(me, procKey) 409 when notStartable
  }
  class timers["lib/ontology/timers.js"] {
    <<module>>
    +fireTimer(s)
  }
  class build["lib/ontology/build.js"] {
    <<module>>
    +loadEvents(until) events
    +sourceCounts(events) sources
    -kinds(artifact_refs) file kind
  }
  class streams["lib/ontology/streams.js"] {
    <<module>>
    +caseCatalog() without project rows
  }
  class history["lib/ontology/history.js"] {
    <<module>>
    -chat names without project rows
  }
  class miningService["lib/mining/service.js"] {
    <<module>>
    -mail ratio without project cases
  }
  class freshServer["lib/ontology/fresh.js"] {
    <<module>>
    +FRESH_DAYS = 14
    +markFresh(processes, now) processes
    +freshKey(key) bool
  }
  class evidence["lib/ontology/evidence.js"] {
    <<module>>
    +taskEvidence(me, key, limit, before)
    +projectRequests(me, rows) rows with request
    +handoverItem(r) item
  }
  class handover_events {
    <<table>>
    +case_id project_threadId
    +source agent_delegation or project
    +is_explicit false
    +activity_label step name
    +next_activity_label step name
    +norm_activity_label step name
    +instruction null
    +reason neutral
    +artifact_refs origin ids and file kind
    +trigger_message_uuid answerId_n
    +occurred_at
  }
  class pro_messages {
    <<table>>
    +id
    +thread_id
    +role user or agent
    +content text and plan
    +created_at
  }
  class pro_threads {
    <<table>>
    +id
    +user_id
    +kind project
    +title
  }
  class pro_onto_labels {
    <<table>>
    +task company work names
  }
  class pro_mining_cases {
    <<table>>
    +customer
  }
  class users {
    <<table>>
    +username
  }
  class pro_profile {
    <<table>>
    +name
  }
  class pro_policy_decisions {
    <<table>>
    +action_kind ontology.edit
    +facts from op again
    +created_at
  }
  class Process["Process (회사 그래프)"] {
    <<graph>>
    +key said_project_sha1
    +status suggested adopted paused gone
    +band project
  }
  class miner["process-miner eventlog.py"] {
    <<external>>
    +pick_label(row)
  }
  class freshClient["components/ontology/fresh.js"] {
    <<module>>
    +readSeen(storage, userId) Set
    +markSeen(storage, userId, keys)
    +isNew(p, seen) bool
  }
  class ProcessMapView["ProcessMapView.vue"] {
    <<vue>>
    -readSeenOf(uid)
  }
  class OntoEditCard["OntoEditCard.vue"] {
    <<vue>>
    -listed = fresh and not seen
    -failed shows why
  }
  class OntoEvidence["OntoEvidence.vue"] {
    <<vue>>
    -hidden rows say owner only
  }

  note for pro_messages "요청 문장 · 파일 이름은 여기에만 (주인의 프로젝트 방)"
  note for handover_events "회사 공용: 단계 이름 · id · 파일 형식만"

  agent --> projectMining : shouldRecord, recordTurnSoon, sendByWords
  agent ..> projectMining : ROUTER_TOOL only when inProject
  agent --> turnPlan : project front plan
  agent --> events : listableOf, notStartable
  projectMining --> pro_messages : said, answer, previous answer, project turns
  projectMining --> pro_threads : title, only for privateWordsOf
  projectMining --> pro_onto_labels : vocabulary
  projectMining --> pro_mining_cases : customers
  projectMining --> users : people
  projectMining --> pro_profile : people
  projectMining --> handover_events : writeEvents INSERT step rows in case lock
  projectMining --> editmap : planEdit, proposeNew
  projectMining --> freshServer : freshKey
  editmap ..> projectMining : inLock per person
  editmap --> pro_policy_decisions : ledger, sentToday
  editmap --> Process : createSaid suggested, band project
  events ..> Process : candidatesOf skips inertProcess
  run --> events : notStartable 409
  timers ..> Process : no start card when inert
  build --> handover_events : loadEvents, isProjectRow
  build --> Process : found processes
  streams ..> handover_events : skips PROJECT_ROW_SQL
  history ..> handover_events : skips PROJECT_ROW_SQL
  miningService ..> projectMining : isProjectCase
  freshServer --> Process : status at validAt
  evidence --> handover_events : handoverItem
  evidence --> pro_threads : owner check
  evidence --> pro_messages : projectRequests, owner only
  miner ..> handover_events : norm and next only for agent_delegation
  ProcessMapView --> freshClient
  OntoEditCard --> freshClient
  OntoEvidence --> evidence : GET evidence
```

세 흐름이 있다.
1. 프로젝트의 턴이 단계 이름만 남겨 「새로 발견」으로 보이기까지.
2. 말로 보낸 프로세스가 관리자의 채택까지 움직이지 않는 길(낱말 거절 · 409 · 429 포함).
3. 주인만 요청 문장을 보는 근거.

```mermaid
sequenceDiagram
  autonumber
  actor P as 한서윤(프로젝트 주인)
  participant A as agent.js
  participant PM as projectMining.js
  participant D as 회사 데이터(사람 · 고객 · 일 이름)
  participant MS as pro_messages(주인의 방)
  participant HE as handover_events(회사 공용)
  participant MI as process-miner
  participant B as build.js(지도 셈)
  participant G as 회사 그래프
  participant MV as ProcessMapView
  participant E as editmap.js
  participant L as pro_policy_decisions
  participant EV as evidence.js
  actor AD as 관리자

  rect rgb(238, 245, 255)
  Note over P,MV: 1 프로젝트에서 한 일 → 단계 이름만 → 「새로 발견」
  P->>A: 프로젝트 방에서 요청(문장은 pro_messages 에만 남음)
  A->>A: 앞단 계획(turnPlan — 단계는 회사의 일 이름으로) · 답 · settlePlan
  A->>PM: shouldRecord(kind, msg, tc, …)
  alt 프로젝트 아님 · 루틴 · composed · handback · 습관 · 멈춤 · 조용한 턴 · 스킬
    PM-->>A: false — 남기지 않음
  else 사람이 직접 한 요청
    A->>PM: recordTurnSoon(settled) — 답은 기다리지 않음
    PM->>MS: 사람의 메시지 · 이 답(계획)
    PM->>PM: turnEvents — 일한 턴의 끝낸 단계만, 파일은 형식만
    PM->>D: privateWordsOf(제목) — 제목 · 사람 · 고객 낱말, 일 이름 낱말은 뺌
    PM->>PM: scrubSteps — 그 낱말이 든 말을 빼고, 빈 단계는 버림
    PM->>MS: 그 방의 앞 답 시각
    PM->>PM: retime — 앞 답 뒤에서 이 답까지
    PM->>PM: inLock(project-mining 건) — pg_advisory_xact_lock
    PM->>HE: 이 답의 trigger(answerId:n)가 있나 · 앞 행
    PM->>HE: INSERT 단계 줄(세 라벨 = 단계 이름, instruction 없음, 표시는 id 만)
  end
  MI->>HE: pick_label — agent_delegation 은 norm · next(단계 이름)
  B->>HE: loadEvents — isProjectRow 는 출처 project, 받는 쪽은 에이전트
  B->>G: 같은 흐름의 건이 둘 이상이면 제안 프로세스
  MV->>G: 지도 · markFresh(지금 제안, 14일 전엔 아님)
  MV-->>P: 칩 「새로 발견」 · 머리 「새로 발견 N」(이 기기에서 안 연 것)
  end

  rect rgb(255, 246, 234)
  Note over P,AD: 2 말로 지도에 보내기 → 제안(움직이지 않음) → 관리자 채택
  P->>A: 「이 프로젝트 내용을 프로세스 지도로 보내」
  Note over A: send_to_process_map 은 프로젝트 대화에서만(routerToolOffered)
  A->>PM: sendByWords(own = 직접 적은 말)
  PM->>D: privateWordsOf(제목)
  PM->>MS: 그 방의 메시지
  PM->>PM: projectTurns · materialOf — 이름은 「이 프로젝트」, 낱말 뺀 요청 · 단계, 최근 60줄
  alt 같은 방에서 보내는 중
    PM-->>P: 「보내는 중이에요」 한 줄
  else 처음 보냄
    PM->>E: planEdit(낱말 뺀 말 + 규칙 한 줄, 재료 kind project) — 제목은 주지 않음
    E-->>PM: ops — new_process, 이름은 모델이 지음
    PM->>PM: planLeaks(이름 · 설명 · 시작 · 단계 · 역할)
    alt 이 건만의 낱말이 있음
      PM-->>P: 카드 failed — 그 낱말을 보여 주고 지도에 넣지 않음
    else 낱말 없음
      PM->>E: proposeNew(band project, from project, 까닭 「프로젝트에서 보냄」)
      E->>PM: inLock(project-send 그 사람) — 15초 안에 못 얻으면 503
      E->>G: 그 키의 Process → was
      E->>L: sentToday — 24시간 안에 보낸 수(다시 보내기 포함)
      E->>E: proposeGate(was, from, sent)
      alt was 가 gone
        E-->>PM: 409 관리자가 지도에서 내렸어요 — 관리자에게
      else was 가 adopted · paused
        E-->>PM: 409 이미 채택 · 관찰 단계
      else sent 가 5 이상
        E-->>PM: 429 하루 5번까지
      else 통과
        E->>G: createSaid — status suggested · band project
        E->>L: ledger ontology.edit(낱말 뺀 말, 제목 없음), 그 뒤 잠금이 풀림
        E-->>PM: applied
        PM->>G: freshKey — 14일 전에도 제안이었나
      end
      PM-->>P: 카드 applied(「새로 발견에서 보기」 또는 「지도에서 보기」) 또는 failed(까닭)
    end
  end
  Note over G: inertProcess — candidatesOf · fireTimer 가 건너뜀, startCase 는 409, 채팅 보기 · 목록에는 나옴
  AD->>G: POST /ontology/processes/status — adopted
  Note over G: 채택 뒤에는 짝짓기 후보가 되고 시작할 수 있음
  end

  rect rgb(240, 250, 240)
  Note over P,EV: 3 일의 근거 — 요청 문장은 주인에게만, 프로젝트의 메시지에서
  P->>EV: 그 일의 근거 보기
  EV->>HE: 그 일의 행 · mine(pro_threads.user_id 가 나인 프로젝트의 건)
  EV->>MS: projectRequests — 표시의 msg · said, 내 프로젝트 방이고 같은 건일 때만
  EV-->>P: 단계 · 사람 · 그 단계가 답한 요청 문장
  Note over EV: 다른 사람에게는 날짜 · 출처 「프로젝트」만(hidden)
  end
```

배포 변화 없음: 새 서비스 · 파드 · SQL · 환경 변수가 없다. 기록 · 보내기 · 근거는 지금의 Lite 서버(BFF) 안에서 돈다. 잠금은 이미 쓰는 Postgres의 트랜잭션 잠금이고, 「본 것」은 브라우저의 `localStorage` 에 있다. 회사 그래프 · `handover_events` · `pro_messages` · `pro_policy_decisions` 는 이미 쓰는 저장소이고, Process GPT 마이너도 그대로다.

## 여러 사용자 · 여러 대일 때

- 상태는 모두 공유 저장소에 있다. 행은 `handover_events`, 보낸 수는 장부(`pro_policy_decisions`), 프로세스는 회사 그래프에 있다. 어느 서버가 턴을 맡아도 같은 결과다.
- 한 건에 쓰는 것은 건마다의 DB 잠금(`project-mining:<tenant>:<case>`) 안에서 한 번에 하나다.
  - 같은 답을 두 서버가 동시에 남기면, 뒤의 것은 이미 쓴 것을 보고 아무것도 하지 않는다. 유일 색인(`uq_handover_events_agent_delegation`)이 마지막 방어다.
  - 차례는 답의 시각으로 정해지므로, 어느 턴이 먼저 쓰이든 같다.
- 하루 한도는 사람마다의 DB 잠금(`project-send:<tenant>:<user>`) 안에서 세고 넣는다. 한 사람이 여러 프로젝트 · 여러 서버에서 동시에 보내도 함께 넘지 못한다.
- 잠금은 트랜잭션 잠금이라 서버가 죽어도 연결이 끊기면 풀린다. 15초 안에 못 얻으면 기록은 경고만 남기고, 보내기는 카드에 다시 해 달라고 한다(503).
- 잇달아 보내기를 막는 표시(`sending`)는 서버 프로세스의 메모리에 있다. 서버가 여럿이면 같은 프로젝트에서 두 곳이 동시에 계획까지 갈 수 있다. 그래도 키가 프로젝트마다 하나라 프로세스는 하나이고, 둘 다 한도에 센다.
- 「본 것」은 기기마다 따로다. 여러 기기를 쓰는 사람에게는 기기마다 한 번씩 「새로 발견」이 보인다.
- 기록은 답을 기다리지 않고 뒤에서 돈다(`recordTurnSoon`). 기록 한 번에 회사 데이터의 이름을 세 번 읽는다(사람 · 고객 · 일 이름). 무거운 일(모델 호출)은 말로 보내기의 계획 한 번뿐이고, 그것도 사람이 직접 말한 때만이다.

## Risks / Trade-offs

- 모델이 지은 단계 이름은 지도의 일 이름으로 모두에게 보인다(메일에서 찾은 일과 같다). 이 건만의 낱말은 회사 데이터에 있는 이름(제목 · 사람 · 메일 마이닝의 고객)으로만 가린다. 데이터에 없는 고객 이름이나 줄임말은 모델이 이른 대로 하는지에 기댄다. 프로젝트마다 마이닝에서 빼는 선택은 없다.
- 회사의 일 이름이 아직 없으면 제목의 낱말은 모두 가려진다. 그래서 처음 몇 건의 단계 이름이 짧아지거나 빠질 수 있다. 일 이름이 쌓이면 회사의 낱말은 풀린다.
- 낱말이 든 말은 통째로 뺀다(「가람컨설팅에」). 그래서 남은 이름의 조사가 어색할 수 있다. 지도의 이름 맞추기가 회사의 일 이름으로 다시 맞춘다.
- 잠금 하나는 쓰는 동안 DB 연결 하나를 잡는다. 기록은 짧지만, 보내기의 잠금은 그래프 쓰기가 끝날 때까지 잡는다. 동시에 보내는 사람이 많으면 연결 풀을 더 쓴다.
- 단계의 시각은 턴의 구간을 나눈 근사값이다. 단계별 대기 시간은 실제 값이 아니고, 턴 사이의 시간만 실제 값이다.
- 「채택 전엔 움직이지 않음」은 띠(`band project`)로 가린다. 관리자가 띠를 바꾸는 길은 없다. 채택 뒤 다시 제안으로 내리면 다시 움직이지 않는데, 관리자는 그것을 화면에서 따로 알 수 없다.
- 표가 `project` 를 받지 않는 지금은 Process GPT 쪽에서 프로젝트 단계가 보통의 위임 행으로 보인다. 그쪽 셈에 섞이는 것은 단계 이름뿐이다.
- 지도 숫자(출처 수 · 건 수)는 다음 셈에서 바뀐다. 프로젝트 하나뿐이면 흐름이 찾아지지 않으므로, 바로 보려면 말로 보내기를 써야 한다.
- 개발 기기에는 Ontological이 없다. 그래서 그래프 쪽은 메모리 대역(`fakeGraph`, 유효 시각 읽기)으로만 확인했다. 실제 라우터 모델의 도구 선택도 배포 뒤에 확인한다.

## 결과

- 구현: `feat/project-projmining`(main #208 위). 독립 검토를 두 번 받고 모두 반영했다.
- 시험: 단위 MN-U-01…24(24/24). 통합 MN-I-01…10(10/10, 개발 DB · 그래프 대역 · 가짜 모델 — 모델이 이름에 「가람컨설팅」을 넣으면 거절, 두 프로젝트에서 동시에 보내기, 주인의 근거, 답의 차례 · 같은 답 두 번). 화면 F-PJM-01 · 02(2/2, PC · 휴대폰 390).
- 회귀(파일 전체): ontology-editmap 16 · ontology-events 8 · ontology-stats 14 · ontology-streams 6 · ontology-candidates 3 · ontology-structure 8 · ontology-mapengine 20 · ontology-classic 13 · ontology-runmode 16 · mining-shape 18 · mining-admin 11 · mailFlow.integration 12 · agentTurn.integration 11 · chatProcessMap 4 · turnPlan 23 · agentTools 18 · i18n-dictionary 3 — 모두 통과.
- 이 변경 전에도 실패하던 것이 둘 있다.
  - `ontology-evidence` 의 메일 제목 시험 하나: ax-demo 자료에 그 일의 메일이 없다.
  - `process-run-fixes` 의 에이전트 연결 시험 하나: 시험의 가짜 응답에 `text` 가 없다.
- `mining/service.js` 의 비율 셈에서 프로젝트 건을 빼는 것은 코드 읽기로 확인했다.
- 스펙 · 카탈로그: `handover-recording` · `mining-suggestion` 의 요건과 시나리오, `e2e/README.md` §120, 증거 사진 `openspec/specs/mining-suggestion/e2e/results/pjm0*.png`.
- 운영에서 확인할 것:
  - 실제 라우터 모델이 「이 프로젝트 내용을 프로세스 지도로 보내」에 `send_to_process_map` 을 고르는가.
  - 실제 Ontological에 제안 프로세스가 생기고, 지도에 「새로 발견」이 보이는가.
  - 동료의 메일에 그 프로세스의 시작 카드가 나오지 않는가.
  - 실제 프로젝트의 단계 이름에 고객 · 사람 이름이 남지 않는가.
